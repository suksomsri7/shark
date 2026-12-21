import { forfeitKeyPrefix } from "./deposit-outcome";
import { recomputeDepositOutcomeInTx } from "./deposit-outcome-db"; // ACC T3 (A2/A3) ◂
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/core/db";
import type {
  Prisma,
  AccountJournalBook,
  AccountJournalType,
  AccountEntrySource,
} from "@prisma/client";
import { seedChartOfAccounts, ledgerAdoptableForKey, ledgerKeyDefaults } from "./coa";
import { accountNow } from "./clock";
import { filedPeriodGuardInTx } from "./filed-guard";
import { isLockedDate, lockedMessage } from "./policy";
import { vatRateBpAt } from "./legal-values";
import { kindFromTiming, rawVatByKind, splitByKind, type KindSplit, type LineKind } from "./tax-point-shared";
import { bucketOf, docDefaultStatus, lineStatusOf, parseInputVatSettings, type InputVatSettings, type VatBucket } from "./input-vat-shared";
import { DOC_SETTINGS_KEY } from "./settings-schema";

// ─────────────────────────────────────────────────────────────
// gl.ts — Posting engine (double-entry) — QC5 Gate A
// หัวใจ correctness: ทุก AccountJournalEntry ต้อง Σdebit == Σcredit เป๊ะ
// อ้าง §7.10 (posting rules) + QC5-A2 (VAT รอ 2205/2210 → 2200 ตอนออกใบกำกับ)
//        + QC5-A4 (ส่วนลด net default · มัดจำ gross รวม VAT)
// เงิน Int สตางค์ล้วน · idempotent ต่อ (refType, refId, event)
// เจ้าของไฟล์ = GL-Core agent · Sales-GateA import ฟังก์ชันเหล่านี้ไปใช้
// ─────────────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

/** audit 1214 H-03 — ข้อความ JV ไม่สมดุลที่ผู้ใช้อ่านได้ (บาท ไม่ใช่สตางค์ดิบ · ไม่มี Σ) — ข้อความนี้ไหลถึงจอผ่าน safeReason */
export function jvUnbalancedMessage(drSatang: number, crSatang: number): string {
  const baht = (v: number) => (Number.isFinite(v) ? (v / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "ไม่ทราบ");
  return `รายการบัญชีไม่สมดุล — เดบิตรวม ${baht(drSatang)} บาท ไม่เท่ากับเครดิตรวม ${baht(crSatang)} บาท`;
}

export type GlCtx = { tenantId: string; systemId: string };

// เล่มบัญชี → prefix เลขที่ใบสำคัญ (docNo ต้อง unique ต่อ systemId)
const BOOK_PREFIX: Record<AccountJournalBook, string> = {
  SALES: "SV",
  PURCHASES: "PV",
  RECEIPTS: "RV",
  PAYMENTS: "PY",
  GENERAL: "JV",
};

// ─────────────────── ตัวช่วยเวลา/งวด (TZ ไทย) ───────────────────

function bkkPeriod(date: Date): { periodKey: string; year: string; month: string } {
  // "2026-07-11" ตามเวลาไทย → periodKey "2026-07"
  const s = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return { periodKey: s.slice(0, 7), year: s.slice(0, 4), month: s.slice(5, 7) };
}

async function withTx<T>(tx: Tx | undefined, fn: (db: Db) => Promise<T>): Promise<T> {
  // audit 1214 R8 ▸ ผู้เรียกที่ส่ง client หลัก (prisma) มาแทนธุรกรรม = ไม่มีธุรกรรม ⇒ เปิดให้ (ล็อกงวด/ล็อกแถวต้องอยู่ได้ทั้งการลงบัญชี) ◂
  if (tx && (tx as unknown) !== prisma) return fn(tx);
  return prisma.$transaction(fn);
}

// ─────────────────── mapping resolver ───────────────────

async function resolveLine(
  ctx: GlCtx,
  key: string,
  docType: string | undefined,
  db: Db,
): Promise<{ accountId: string; needsReview: boolean }> {
  // resolve: DOC:{docType} override → key กลาง → 9999 SUSPENSE (+needsReview)
  if (docType) {
    const over = await db.accountMapping.findFirst({
      where: { systemId: ctx.systemId, key: `DOC:${docType}` },
      select: { accountId: true },
    });
    if (over) return { accountId: over.accountId, needsReview: false };
  }
  const m = await db.accountMapping.findFirst({
    where: { systemId: ctx.systemId, key },
    select: { accountId: true },
  });
  if (m) return { accountId: m.accountId, needsReview: false };

  const susp = await db.accountMapping.findFirst({
    where: { systemId: ctx.systemId, key: "SUSPENSE" },
    select: { accountId: true },
  });
  if (susp) return { accountId: susp.accountId, needsReview: true };

  const ledger = await db.accountLedger.findFirst({
    where: { systemId: ctx.systemId, code: "9999" },
    select: { id: true },
  });
  if (!ledger)
    throw new Error("ยังไม่ได้ seed ผังบัญชี — เรียก ensureAccounting() ก่อนโพสต์");
  return { accountId: ledger.id, needsReview: true };
}

export async function resolveMapping(
  ctx: GlCtx,
  key: string,
  docType?: string,
  tx?: Tx,
): Promise<string> {
  const { accountId } = await resolveLine(ctx, key, docType, tx ?? prisma);
  return accountId;
}

// บัญชีเงิน (finance account → GL ledger) สำหรับบรรทัดเงินเข้า/ออก
async function financeLedgerId(
  ctx: GlCtx,
  financeAccountId: string | null | undefined,
  channel: string | null | undefined,
  db: Db,
  isPayable = false,
): Promise<string> {
  // M6: ชำระด้วยเช็ค → พักที่เช็ครอเรียกเก็บ (ยังไม่ขึ้นเงินธนาคาร) จน clearCheque ย้ายเข้า/ออก 1010
  //     รับ (IN) → 1040 เช็ครับรอนำฝาก · จ่าย (OUT) → 2300 เช็คจ่ายรอเรียกเก็บ
  if (channel === "CHEQUE") {
    return (await resolveLine(ctx, isPayable ? "CHEQUE_PAYABLE" : "CHEQUE_IN_TRANSIT", undefined, db)).accountId;
  }
  if (financeAccountId) {
    const fa = await db.accountFinance.findFirst({
      where: { id: financeAccountId, systemId: ctx.systemId },
      select: { ledgerAccountId: true, type: true },
    });
    if (fa?.ledgerAccountId) return fa.ledgerAccountId;
    if (fa) return (await resolveLine(ctx, fa.type === "CASH" ? "CASH" : "BANK", undefined, db)).accountId;
  }
  const key = channel === "CASH" ? "CASH" : "BANK";
  return (await resolveLine(ctx, key, undefined, db)).accountId;
}

// ─────────────────── ตัวสร้าง entry (สะสมบรรทัด + assert balance) ───────────────────

type Line = {
  accountId: string;
  debit: number;
  credit: number;
  note?: string;
  contactId?: string;
  /** ACC T6.7 ▸ มิติโครงการ/ศูนย์ต้นทุน (ใส่ตอนสร้างบรรทัดเท่านั้น) ◂ */
  dim?: LineDim;
};
/** ACC T6.7 ▸ มิติของบรรทัดสมุดรายวัน */
export type LineDim = { projectCode?: string | null; costCentreCode?: string | null };

class Book {
  lines: Line[] = [];
  needsReview = false;
  constructor(private ctx: GlCtx, private db: Db) {}

  async id(key: string, docType?: string): Promise<string> {
    const r = await resolveLine(this.ctx, key, docType, this.db);
    if (r.needsReview) this.needsReview = true;
    return r.accountId;
  }

  /** ACC T6.7 ▸ มิติของเอกสาร — ใส่ให้ทุกบรรทัดที่ไม่ได้ระบุมิติเอง ◂ */
  docDim?: LineDim;

  dr(accountId: string, amount: number, note?: string, contactId?: string, dim?: LineDim): void {
    if (amount === 0) return;
    if (amount < 0) return this.cr(accountId, -amount, note, contactId, dim);
    this.lines.push({ accountId, debit: amount, credit: 0, note, contactId, dim });
  }

  cr(accountId: string, amount: number, note?: string, contactId?: string, dim?: LineDim): void {
    if (amount === 0) return;
    if (amount < 0) return this.dr(accountId, -amount, note, contactId, dim);
    this.lines.push({ accountId, debit: 0, credit: amount, note, contactId, dim });
  }
}

type CommitOpts = {
  book: AccountJournalBook;
  journal: AccountJournalType;
  date: Date;
  refType: string;
  refId: string;
  event: string; // ส่วนหนึ่งของ idempotencyKey
  memo?: string;
  reversalOfId?: string;
  source?: AccountEntrySource; // default AUTO · JV มือ = MANUAL
  postedById?: string;
};

/**
 * audit 1214 S-L4 — ล็อกงวดระหว่าง "ลงบัญชี" กับ "ปิดงวด" (advisory lock ระดับธุรกรรม ต่อ สมุด+งวด · ไม่ต้องมีแถว AccountPeriod)
 * ลงบัญชี = ล็อกแบบแชร์ (ลงพร้อมกันได้ไม่รอกัน) · ปิดงวด = ล็อกแบบเดี่ยว ⇒ ปิดงวดรอให้รายการที่กำลังลง commit ก่อนแล้วจึงตรวจ
 * (บัญชีพัก/ธงต้องตรวจเห็นรายการนั้น) · รายการที่มาหลังปิดรอแล้วเห็น CLOSED → ปฏิเสธ · เดิมปิดงวดได้ทั้งที่มีรายการกำลังลงเข้างวดนั้น
 */
const periodLockKey = (systemId: string, periodKey: string) => `acc-period:${systemId}:${periodKey}`;
async function lockPeriodShared(systemId: string, periodKey: string, db: Db): Promise<void> {
  await db.$queryRaw`SELECT pg_advisory_xact_lock_shared(hashtextextended(${periodLockKey(systemId, periodKey)}, 0))::text AS l`;
}
async function lockPeriodExclusive(systemId: string, periodKey: string, db: Db): Promise<void> {
  await db.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${periodLockKey(systemId, periodKey)}, 0))::text AS l`;
}

async function assertPeriodOpen(ctx: GlCtx, periodKey: string, db: Db) {
  await lockPeriodShared(ctx.systemId, periodKey, db); // S-L4 ◂
  const period = await db.accountPeriod.findFirst({
    where: { systemId: ctx.systemId, periodKey },
    select: { status: true },
  });
  if (period?.status === "CLOSED")
    throw new Error(`งวด ${periodKey} ปิดแล้ว — โพสต์บัญชีไม่ได้`);
}

/**
 * WO 8.2 (§9.3) — ด่าน "ล็อกข้อมูลก่อนวันที่"
 * 🔴 อยู่ตรงนี้เพราะ `commitEntry` คือคอขวดเดียวที่ทุกฟังก์ชัน post / reverse ผ่าน
 *    ⇒ ปิดที่นี่ที่เดียว = ครอบการโพสต์บัญชีทั้งโมดูล (เอกสาร · ชำระเงิน · เช็ค · สินทรัพย์ · คลัง · POS · เงินเดือน)
 *    อ่านผ่าน `db` ตัวเดียวกับที่กำลังโพสต์ ⇒ อยู่ใน transaction เดียวกัน เห็นค่าที่เพิ่งบันทึกเสมอ
 *    ตรรกะตัดสิน (isLockedDate/lockedMessage) เป็นฟังก์ชันบริสุทธิ์ใน policy.ts — ข้อสอบเรียกตรงได้
 */
async function assertNotLockedGl(ctx: GlCtx, date: Date, db: Db) {
  const s = await db.accountSettings.findFirst({
    where: { systemId: ctx.systemId },
    select: { lockBeforeDate: true },
  });
  const lock = s?.lockBeforeDate ?? null;
  if (lock && isLockedDate(lock, date)) throw new Error(lockedMessage(lock));
}

// วันแรกของเดือนถัดไป (เวลาไทย → เที่ยงวันกัน TZ เพี้ยน)
function firstDayNextMonth(periodKey: string): Date {
  const [y, m] = periodKey.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return new Date(`${ny}-${String(nm).padStart(2, "0")}-01T05:00:00.000Z`); // 12:00 ICT
}

// Gate C ledger-M10: ถ้า date ตกงวดปิด → เลื่อนไปวันแรกของงวดเปิดถัดไป (งวดที่ยังไม่สร้าง = เปิด)
async function resolveOpenDate(ctx: GlCtx, date: Date, db: Db): Promise<Date> {
  let d = date;
  for (let i = 0; i < 36; i++) {
    const { periodKey } = bkkPeriod(d);
    const period = await db.accountPeriod.findFirst({
      where: { systemId: ctx.systemId, periodKey },
      select: { status: true },
    });
    if (period?.status !== "CLOSED") return d;
    d = firstDayNextMonth(periodKey);
  }
  throw new Error("ไม่พบงวดเปิดสำหรับลงรายการกลับ (ปิดต่อเนื่องเกิน 36 งวด)");
}

async function commitEntry(ctx: GlCtx, o: CommitOpts, book: Book, db: Db): Promise<{ id: string }> {
  // audit 1214 R8 ▸ ล็อกงวด (S-L4) เป็นล็อกระดับธุรกรรม — ถ้าได้ client หลัก (ไม่ใช่ธุรกรรม) ล็อกจะหลุดทันทีหลังคำสั่งเดียว
  //   และหัว/บรรทัดถูกเขียนแยกคำสั่ง ⇒ ห่อธุรกรรมให้เองเสมอ (ผู้เรียกทุกตัวในโมดูลส่ง tx/withTx อยู่แล้ว — ตัวนี้กันทางใหม่ที่ลืม) ◂
  if (db === prisma) return prisma.$transaction((tx) => commitEntry(ctx, o, book, tx));
  const lines = book.lines.filter((l) => !(l.debit === 0 && l.credit === 0));
  if (lines.length === 0)
    throw new Error(`ไม่มีบรรทัดบัญชีสำหรับ ${o.refType}/${o.refId}/${o.event}`);
  let dr = 0;
  let cr = 0;
  for (const l of lines) {
    if (l.debit < 0 || l.credit < 0)
      throw new Error(`บรรทัดบัญชีติดลบ (${o.refType}/${o.refId})`);
    if (l.debit > 0 && l.credit > 0)
      throw new Error(`บรรทัดบัญชี debit และ credit พร้อมกัน (${o.refType}/${o.refId})`);
    dr += l.debit;
    cr += l.credit;
  }
  // ⚠️ หัวใจ double-entry — Σdebit ต้องเท่ากับ Σcredit เป๊ะ
  if (dr !== cr) {
    // audit 1214 H-03 — ข้อความไหลถึงจอ (safeReason ผ่านเพราะเป็นไทย) ⇒ ตัวเลขเป็นบาท ไม่มี Σ/สตางค์ดิบ/ref ภายใน · รายละเอียดลง log
    console.error(`[gl] unbalanced entry Σdebit ${dr} ≠ Σcredit ${cr} (${o.refType}/${o.refId}/${o.event})`);
    throw new Error(`ลง${jvUnbalancedMessage(dr, cr)}`);
  }

  const { periodKey } = bkkPeriod(o.date);
  await assertPeriodOpen(ctx, periodKey, db);
  await assertNotLockedGl(ctx, o.date, db);
  // ACC T1.7 ▸ เดือนที่ยื่น ภ.พ.30/ภ.ง.ด. แล้ว = คำเตือน+ยืนยัน (ไม่บล็อก · ต่างจากงวดปิดข้างบน) — filed-guard.ts ◂
  const recordFiledAck = await filedPeriodGuardInTx(db as Tx, ctx, { periodKey, refType: o.refType, refId: o.refId, memo: o.memo ?? null, lines });

  const docNo = await allocateJournalNo(ctx, o.book, o.date, db as Tx);
  const idempotencyKey = `${o.refType}#${o.refId}#${o.event}`;

  const entry = await db.accountJournalEntry.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      docNo,
      book: o.book,
      journal: o.journal,
      date: o.date,
      periodKey,
      refType: o.refType,
      refId: o.refId,
      memo: o.memo ?? null,
      source: o.source ?? "AUTO",
      postedById: o.postedById ?? null,
      needsReview: book.needsReview,
      idempotencyKey,
      reversalOfId: o.reversalOfId ?? null,
      lines: {
        create: lines.map((l) => ({
          tenantId: ctx.tenantId,
          systemId: ctx.systemId,
          accountId: l.accountId,
          debit: l.debit,
          credit: l.credit,
          contactId: l.contactId ?? null,
          note: l.note ?? null,
          projectCode: (l.dim ?? book.docDim)?.projectCode ?? null, // ACC T6.7 ◂
          costCentreCode: (l.dim ?? book.docDim)?.costCentreCode ?? null,
        })),
      },
    },
    select: { id: true },
  });
  if (recordFiledAck) await recordFiledAck(entry.id);
  return entry;
}

// POS HF-FU ▸ z fix2 (hunter H2): คีย์ JV เป็น unique ทั้งร้าน (@@unique([tenantId, idempotencyKey])) — คีย์ PosSale#… ที่อยู่ในสมุดอื่นของร้านแล้ว (POS ถูกย้ายไปผูกสมุดใหม่)
//   = ข้าม {skipped, reason:"other-book"} แทนการชน P2002 ทุกรอบลองใหม่ (คิวคืนเงินจบ FAILED) · ไม่ย้าย/ไม่ลงซ้ำข้ามสมุด ◂
async function postedInOtherBook(ctx: GlCtx, idempotencyKey: string, db: Db): Promise<boolean> {
  const e = await db.accountJournalEntry.findFirst({ where: { tenantId: ctx.tenantId, idempotencyKey, NOT: { systemId: ctx.systemId } }, select: { id: true } });
  return !!e;
}

async function alreadyPosted(ctx: GlCtx, idempotencyKey: string, db: Db): Promise<boolean> {
  const e = await db.accountJournalEntry.findFirst({
    where: { systemId: ctx.systemId, idempotencyKey },
    select: { id: true },
  });
  return !!e;
}

// ─────────────────── เลขที่ใบสำคัญ ───────────────────

// CRM C5.4-N ▸ (owner decision P20 (a)) เลขที่ใบสำคัญ = SEQUENCE ของ Postgres ต่อ (ระบบ, เล่ม) — migration
//   20261104000001_account_journal_no_sequence (account_alloc_journal_no / account_peek_journal_no / account_jno_ensure_system)
//   · nextval ไม่รอใคร ไม่ชนกัน ไม่ถือล็อก ⇒ ธุรกรรมเงินที่ลงบัญชีพร้อมกันไม่ล้มด้วย P2002 อีก (เดิม count+1: hunter R11-2 80 % ล้ม)
//   · ธุรกรรมที่ย้อนกลับ = เลขหาย 1 ตัว (ยอมรับตาม P20 — เลขเอกสารภาษี/ใบเสร็จ ยังต่อเนื่องไม่มีหายที่ doc-numbering.ts)
//   · เลข n วิ่งต่อเนื่องต่อเล่ม **ไม่รีเซ็ตรายเดือน** (owner Q1 pending, default taken) — ตัดสินที่ journalNoParts ที่เดียว
//   · round 2 (review M1): จัดสรรแบบ "หาเลขว่าง" — เลขที่มีในตารางแล้ว (โค้ดเก่า count+1 ช่วง migrate→deploy · นำเข้า · กู้คืน ·
//     sequence ที่ถูกสร้างใหม่) ถูกข้าม และ sequence ถูกเลื่อนขึ้นเหนือเลขสูงสุดของเล่ม (เดินหน้าอย่างเดียว) — แคชเชียร์ไม่เห็น P2002
//   · round 2: sequence ถูกสร้างตอนตั้งค่าระบบ (autocommit, ensureJournalSequences) ก่อนธุรกรรมเงินใด ๆ — สร้างในธุรกรรมเป็นทางสำรองเท่านั้น ◂

/** ส่วนประกอบของรูปแบบที่แสดง `<SV|PV|RV|PY|JV>-<yyyy>-<mm>-<n เติม 0 ให้ครบ 4 หลัก>` · yyyy-mm = งวดไทยของรายการ (= periodKey)
 *  🔴 ถ้าเจ้าของตอบ Q1 ว่า "ต้องรีเซ็ตรายเดือน" แก้ที่นี่ + ตัวจัดสรร (ลำดับต่อเดือน) — ผู้อ่านทุกตัวถือเลขเป็นข้อความทึบ
 *  (SQL account_jno_pad ทำ padStart แบบเดียวกันเพื่อตรวจ "เลขนี้มีในตารางแล้วหรือยัง" — width ส่งจากที่นี่) */
function journalNoParts(book: AccountJournalBook, date: Date): { prefix: string; width: number } {
  const { year, month } = bkkPeriod(date);
  return { prefix: `${BOOK_PREFIX[book] ?? "JV"}-${year}-${month}-`, width: 4 };
}
function journalNoDisplay(book: AccountJournalBook, date: Date, n: bigint | number): string {
  const { prefix, width } = journalNoParts(book, date);
  return `${prefix}${String(n).padStart(width, "0")}`;
}

/** ข้อความไทยเมื่อออกเลขที่ใบสำคัญไม่ได้ (ไม่ใช่ "บันทึกชำระไม่สำเร็จ" แบบกว้าง ๆ — ผู้ใช้/แอดมินต้องรู้ว่าติดที่ตัวนับเลข) */
export const JOURNAL_NO_UNAVAILABLE =
  "ออกเลขที่ใบสำคัญไม่ได้ — ตัวนับเลขที่ใบสำคัญของระบบบัญชีนี้ใช้งานไม่ได้ ยังไม่มีอะไรถูกบันทึก กรุณาแจ้งผู้ดูแลระบบ";
export const JOURNAL_NO_NO_PRIVILEGE =
  "ออกเลขที่ใบสำคัญไม่ได้ — ฐานข้อมูลไม่อนุญาตให้สร้างตัวนับเลขที่ใบสำคัญของระบบบัญชีนี้ ยังไม่มีอะไรถูกบันทึก กรุณาแจ้งผู้ดูแลระบบ";

/** รหัสข้อผิดพลาด Postgres ของคำสั่ง raw (Prisma P2010 / driver adapter) — undefined ถ้าไม่ใช่ข้อผิดพลาดจากฐานข้อมูล */
function pgCodeOf(e: unknown): string | undefined {
  const x = e as {
    meta?: { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown; code?: unknown } } };
    cause?: { originalCode?: unknown; code?: unknown };
    message?: unknown;
  } | null;
  const c =
    x?.meta?.code ??
    x?.meta?.driverAdapterError?.cause?.originalCode ??
    x?.meta?.driverAdapterError?.cause?.code ??
    x?.cause?.originalCode ??
    (typeof x?.cause?.code === "string" && /^[0-9A-Z]{5}$/.test(x.cause.code) ? x.cause.code : undefined);
  if (typeof c === "string" && /^[0-9A-Z]{5}$/.test(c)) return c;
  const m = /Code: `([0-9A-Z]{5})`/.exec(String(x?.message ?? ""));
  return m?.[1];
}

/** จัดสรรเลขที่ใบสำคัญ (กินเลข) — เรียกได้เฉพาะตอนจะ insert รายการจริง (commitEntry / reverseFor / reverseEntry)
 *  account_alloc_journal_no = nextval ที่ข้ามเลขที่มีในตารางแล้ว (M1) · NULL ไม่มีวันถูกจัดรูปเป็น "…-null" (n1)
 *  ข้อผิดพลาดของตัวนับ (สิทธิ์ 42501 · วัตถุผิดชนิด · หาเลขว่างไม่ได้) → ข้อความไทยชัดเจน + log สาเหตุ · อย่างอื่น (เช่น ธุรกรรมหมดเวลา) โยนต่อเดิม */
export async function allocateJournalNo(
  ctx: GlCtx,
  book: string,
  date: Date,
  tx?: Tx,
): Promise<string> {
  const db: Db = tx ?? prisma;
  const b = book as AccountJournalBook;
  const { prefix, width } = journalNoParts(b, date);
  let rows: { n: bigint | number | null }[];
  try {
    rows = (await db.$queryRawUnsafe(
      `SELECT account_alloc_journal_no($1, $2, $3, $4::int) AS n`,
      ctx.systemId,
      b,
      prefix,
      width,
    )) as { n: bigint | number | null }[];
  } catch (e) {
    const code = pgCodeOf(e);
    const msg = String((e as { message?: unknown })?.message ?? e);
    const sequenceProblem =
      code === "42501" || // insufficient privilege (CREATE on schema / USAGE on sequence)
      code === "42809" || // wrong object type (a non-sequence relation holds the name)
      code === "P0001" || // account_alloc_journal_no: no free number after its bounded attempts
      code === "2200H" || // sequence limit reached
      code === "42883" || // function missing (migration not applied)
      /account_alloc_journal_no|account_jno_|acc_jno_/.test(msg);
    if (!sequenceProblem) throw e;
    console.error("[account/gl] journal number allocation failed", { systemId: ctx.systemId, book: b, code, message: msg.slice(0, 500) });
    throw new Error(code === "42501" ? JOURNAL_NO_NO_PRIVILEGE : JOURNAL_NO_UNAVAILABLE);
  }
  const n = rows?.[0]?.n;
  if (n == null || !(Number(n) > 0)) {
    console.error("[account/gl] journal number allocation returned no number", { systemId: ctx.systemId, book: b, n: String(n) });
    throw new Error(JOURNAL_NO_UNAVAILABLE);
  }
  return journalNoDisplay(b, date, n);
}

// CRM C5.4-N round 2 ▸ สร้าง sequence ทั้ง 5 เล่มของระบบตอนตั้งค่า (autocommit · ก่อนเปิดธุรกรรมเงินใด ๆ)
//   เรียกจาก: loadAccountSystem (ทุกหน้า/แอ็กชันบัญชี) · REST บัญชี (requireAccountApi) · saveSettings · ensureAccounting ที่ไม่มี tx
//   จำต่อโปรเซส (Set) ⇒ ไม่เกิน 1 คำสั่งต่อระบบต่อ instance · ล้มไม่ขวางการทำงาน (log) — ธุรกรรมแรกยังสร้างเองได้ (ทางสำรอง) ◂
const journalSequencesReady = new Set<string>();
export async function ensureJournalSequences(systemId: string): Promise<void> {
  if (!systemId || journalSequencesReady.has(systemId)) return;
  try {
    await prisma.$queryRawUnsafe(`SELECT account_jno_ensure_system($1) AS c`, systemId);
    journalSequencesReady.add(systemId);
  } catch (e) {
    console.error("[account/gl] journal sequences not created at setup — the first posting will try inside its transaction", {
      systemId,
      code: pgCodeOf(e),
      message: String((e as { message?: unknown })?.message ?? e).slice(0, 300),
    });
  }
}

/** เลขที่ใบสำคัญ "ถัดไป" แบบดูอย่างเดียว (หน้าบัญชีรายวัน · กล่องสร้าง JV) — ไม่กินเลข ไม่สร้างอะไร
 *  ค่าที่ได้เป็น "คาดว่าจะได้": มีคนลงบัญชีเล่มเดียวกันก่อน เลขจริงจะขยับ (จงใจ · เหมือน peekDocNo ของเอกสาร) */
export async function peekJournalNo(ctx: GlCtx, book: string, date: Date): Promise<string> {
  const b = book as AccountJournalBook;
  const rows = (await prisma.$queryRawUnsafe(
    `SELECT account_peek_journal_no($1, $2) AS n`,
    ctx.systemId,
    b,
  )) as { n: bigint | number }[];
  return journalNoDisplay(b, date, rows[0].n);
}

// ─────────────────── setup ───────────────────

/** seed ผังบัญชี + ประกันงวดปัจจุบัน OPEN (idempotent) — เรียกก่อนโพสต์ทุกครั้งได้ */
export async function ensureAccounting(ctx: GlCtx, tx?: Tx): Promise<void> {
  await withTx(tx, async (db) => {
    await seedChartOfAccounts(ctx, db as Tx);
    // T0.3d: "งวดปัจจุบัน" ตามนาฬิกาบัญชี (ร้านจริง = เวลาจริง · สคริปต์ QC ที่ตรึง = ณ วันที่ของชุดข้อมูล)
    const { periodKey } = bkkPeriod(accountNow());
    const existing = await db.accountPeriod.findFirst({
      where: { systemId: ctx.systemId, periodKey },
      select: { id: true },
    });
    if (!existing) {
      await db.accountPeriod.create({
        data: { tenantId: ctx.tenantId, systemId: ctx.systemId, periodKey, status: "OPEN" },
      });
    }
  });
  if (!tx) await ensureJournalSequences(ctx.systemId); // CRM C5.4-N r2 ▸ ตั้งค่าแบบ autocommit เท่านั้น — ในธุรกรรมเงินไม่สร้าง ◂
}

// ─────────────────── ตัวช่วยยอดเงิน/VAT ───────────────────

type SaleDoc = {
  id: string;
  /** ACC T4.2 ▸ ผู้ติดต่อของเอกสาร — ติดบนบรรทัดลูกหนี้/เจ้าหนี้ (บัญชีย่อยรายตัวจาก GL) ◂ */
  contactId?: string | null;
  docType: string;
  direction: string;
  status: string;
  subTotal: number;
  discountAmount: number;
  vatAmount: number;
  grandTotal: number;
  depositDeducted: number;
  vatMode: string;
  vatTiming: string;
  taxPointBasis: string | null;
  issueDate: Date;
  sourceDocId: string | null;
  /** ACC T1.4/T1.5 — ฝั่งซื้อ */
  inputVatStatus?: string | null;
  inputVatClaimDate?: Date | null;
  /** ACC T2.4 — ใบลดหนี้ของเงินมัดจำ (DepositRefund / DepositForfeit) ลงบัญชีที่ postDepositSettlement */
  refType?: string | null;
  /** ACC T6.7 ▸ มิติของเอกสาร ◂ */
  projectCode?: string | null;
  costCentreCode?: string | null;
};

/** ACC T6.7 ▸ มิติที่มีผลของบรรทัด (บรรทัดว่าง = ตามเอกสาร) · ไม่มีทั้งคู่ = undefined */
function effDim(doc: { projectCode?: string | null; costCentreCode?: string | null }, l?: { projectCode?: string | null; costCentreCode?: string | null }): LineDim | undefined {
  const projectCode = l?.projectCode ?? doc.projectCode ?? null;
  const costCentreCode = l?.costCentreCode ?? doc.costCentreCode ?? null;
  return projectCode || costCentreCode ? { projectCode, costCentreCode } : undefined;
}

/** ACC T6.7 ▸ แบ่งยอด (เช่นรายได้สุทธิ) ตามมิติของบรรทัด — น้ำหนัก = ฐานบรรทัด · largest remainder (ผลรวมเป๊ะ) */
function splitByDim(total: number, doc: { projectCode?: string | null; costCentreCode?: string | null }, lines: { amount: number; projectCode: string | null; costCentreCode: string | null }[]): { dim: LineDim | undefined; amount: number }[] {
  if (!lines.length) return [{ dim: effDim(doc), amount: total }];
  const keyOf = (d: LineDim | undefined) => `${d?.projectCode ?? ""}|${d?.costCentreCode ?? ""}`;
  const groups = new Map<string, { dim: LineDim | undefined; w: number }>();
  for (const l of lines) {
    const d = effDim(doc, l);
    const g = groups.get(keyOf(d)) ?? { dim: d, w: 0 };
    g.w += Math.max(0, l.amount);
    groups.set(keyOf(d), g);
  }
  const arr = [...groups.values()];
  if (arr.length === 1) return [{ dim: arr[0]!.dim, amount: total }];
  const parts = splitByWeight(total, arr.map((g) => g.w));
  return arr.map((g, i) => ({ dim: g.dim, amount: parts[i] ?? 0 }));
}

/** ACC T0.2 ▸ อัตรา VAT = ตารางค่ากฎหมายของสมุด ณ วันที่เอกสาร (เดิม: คอลัมน์ AccountSettings.vatRateBp ?? 700) ◂ */
async function settingsOf(ctx: GlCtx, db: Db, at: Date): Promise<{ vatRegistered: boolean; vatRateBp: number }> {
  const s = await db.accountSettings.findFirst({
    where: { systemId: ctx.systemId },
    select: { vatRegistered: true },
  });
  return { vatRegistered: s?.vatRegistered ?? true, vatRateBp: await vatRateBpAt(ctx, at, db as never) }; // audit 1214 REL §5 ▸ อ่านค่ากฎหมายใน tx เดียวกัน (d.8 A-2) ◂
}

// อัตรา VAT ที่ใช้จริงกับเอกสาร (0 เมื่อไม่จด VAT / vatMode NONE)
function effectiveRate(doc: SaleDoc, vatRegistered: boolean, vatRateBp: number): number {
  if (!vatRegistered || doc.vatMode === "NONE") return 0;
  return vatRateBp / 10000;
}

// โหลดบรรทัดเอกสาร (สำหรับ Dr ราย line + override หมวดบัญชี ฝั่งซื้อ/สินทรัพย์)
// vatRateBp ต้องมาด้วย เพราะโหมด "ราคารวม VAT" ต้องถอด VAT ตามอัตราของแต่ละบรรทัด
async function loadDocLines(
  ctx: GlCtx,
  docId: string,
  db: Db,
): Promise<{ accountId: string | null; amount: number; vatRateBp: number; inputVatStatus: string | null; inputVatReason: string | null; projectCode: string | null; costCentreCode: string | null }[]> {
  return db.accountDocumentLine.findMany({
    where: { documentId: docId, systemId: ctx.systemId },
    orderBy: { sortOrder: "asc" },
    select: { accountId: true, amount: true, vatRateBp: true, inputVatStatus: true, inputVatReason: true, projectCode: true, costCentreCode: true },
  });
}

// ─────────────────── ACC T1.4 ภาษีซื้อตามสถานะ (เคลม / รอใบกำกับ / เคลมไม่ได้) ───────────────────
// design note: ledger/wo-notes/T1.4.md §5 · T1.5.md §5

/** ค่าตั้งภาษีซื้อของสมุด (docConfig.docSettings.inputVat) */
async function inputVatSettingsOf(ctx: GlCtx, db: Db): Promise<InputVatSettings> {
  const s = await db.accountSettings.findFirst({ where: { systemId: ctx.systemId }, select: { docConfig: true } });
  const root = (s?.docConfig ?? {}) as Record<string, unknown>;
  const ds = (root[DOC_SETTINGS_KEY] ?? {}) as Record<string, unknown>;
  return parseInputVatSettings(ds.inputVat);
}

type PurchaseLine = { accountId: string | null; amount: number; vatRateBp: number; inputVatStatus: string | null; inputVatReason: string | null };
type PurchaseDocVat = { inputVatStatus?: string | null; vatMode: string; vatTiming?: string | null; taxPointBasis?: string | null; status?: string };

/** ใบนี้ใช้สถานะภาษีซื้อแบบ T1.4 ไหม (ใบเก่า = เส้นทางเดิมเป๊ะ) */
function hasExplicitInputVat(doc: PurchaseDocVat, lines: PurchaseLine[]): boolean {
  return !!doc.inputVatStatus || lines.some((l) => !!l.inputVatStatus);
}

/** แบ่ง VAT ของใบ (สตางค์) ลงบรรทัดตาม ฐานสุทธิ × อัตราของบรรทัด (largest remainder · Σ = vatTotal เป๊ะ) */
function vatPartsByLine(vatTotal: number, lines: PurchaseLine[], bases: number[]): number[] {
  if (vatTotal === 0 || lines.length === 0) return lines.map(() => 0);
  const w = lines.map((l, i) => Math.max(0, bases[i] ?? 0) * Math.max(0, l.vatRateBp));
  const useW = w.some((x) => x > 0) ? w : bases.map((b) => Math.max(0, b));
  return splitByWeight(vatTotal, useW);
}

/** ถังบัญชีต่อบรรทัด */
function lineBuckets(doc: PurchaseDocVat, lines: PurchaseLine[]): VatBucket[] {
  const d = docDefaultStatus(doc);
  return lines.map((l) => bucketOf(lineStatusOf(l, d), l.inputVatReason));
}

/** บัญชีของถัง (ภาษีซื้อไม่ขอคืน 2 ชนิด · TAX §ก4 (6 ทวิ)) */
async function bucketLedger(b: Book, bucket: VatBucket, docType: string): Promise<string> {
  if (bucket === "CLAIM") return b.id("VAT_INPUT");
  if (bucket === "PENDING") return b.id("VAT_INPUT_UNDUE");
  if (bucket === "NC_DEDUCTIBLE") return b.id("VAT_INPUT_NONCLAIM", docType);
  return b.id("VAT_INPUT_NONCLAIM_DISALLOWED", docType);
}

const BUCKETS: VatBucket[] = ["CLAIM", "PENDING", "NC_DEDUCTIBLE", "NC_DISALLOWED"];

/**
 * น้ำหนัก VAT ต่อถัง "ปัจจุบัน" ของใบซื้อต้นทาง (ใช้แบ่ง VAT ของใบลด/เพิ่มหนี้รับ · T1.5 §5)
 *   ส่วนที่รอใบกำกับ: PTX รับแล้ว = เคลม · PTX เคลมไม่ได้ = ไม่ขอคืนตามเหตุ · ยังรอ = รอ
 *   null = ไม่มีต้นทาง/ต้นทางไม่ใช่ใบซื้อ ⇒ ผู้เรียกใช้ 1150 แบบเดิม
 */
export async function sourcePurchaseVatWeights(ctx: GlCtx, sourceId: string, db: Db): Promise<Record<VatBucket, number> | null> {
  const src = await db.accountDocument.findFirst({
    where: { id: sourceId, systemId: ctx.systemId },
    select: { id: true, docType: true, status: true, vatMode: true, vatTiming: true, taxPointBasis: true, inputVatStatus: true, vatAmount: true, subTotal: true, depositDeducted: true, issueDate: true },
  });
  if (!src || !["PURCHASE", "EXPENSE", "ASSET_PURCHASE"].includes(src.docType) || src.vatAmount <= 0) return null;
  const lines = await loadDocLines(ctx, src.id, db);
  const { vatRegistered, vatRateBp } = await settingsOf(ctx, db, src.issueDate);
  const rate = !vatRegistered || src.vatMode === "NONE" ? 0 : vatRateBp / 10000;
  const bases = splitByWeight(src.subTotal, lines.map((l) => lineNetBase(l, rate, src.vatMode)));
  const parts = vatPartsByLine(src.vatAmount, lines, bases);
  const buckets = lineBuckets(src, lines);
  const out: Record<VatBucket, number> = { CLAIM: 0, PENDING: 0, NC_DEDUCTIBLE: 0, NC_DISALLOWED: 0 };
  parts.forEach((v, i) => (out[buckets[i]!] += v));
  if (out.PENDING > 0) {
    const ptx = await db.accountDocument.findFirst({
      where: { systemId: ctx.systemId, docType: "PURCHASE_TAX_INVOICE", sourceDocId: src.id, status: { in: ["RECEIVED", "AWAITING_RECEIVE"] } },
      orderBy: { createdAt: "desc" },
      select: { status: true, inputVatStatus: true, lines: { select: { inputVatReason: true }, take: 1 } },
    });
    if (ptx?.status === "RECEIVED") {
      const to = ptx.inputVatStatus === "NO_CLAIM" ? bucketOf("NO_CLAIM", ptx.lines[0]?.inputVatReason) : "CLAIM";
      out[to] += out.PENDING;
      out.PENDING = 0;
    }
  }
  return out;
}

/** แบ่งยอดตามน้ำหนักถัง (largest remainder) */
function splitBuckets(total: number, w: Record<VatBucket, number>): Record<VatBucket, number> {
  const parts = splitByWeight(total, BUCKETS.map((k) => Math.max(0, w[k])));
  return Object.fromEntries(BUCKETS.map((k, i) => [k, parts[i] ?? 0])) as Record<VatBucket, number>;
}

// แยกฐาน/VAT ของยอดมัดจำ (depositDeducted = gross รวม VAT — QC5-A4)
function depositSplit(depositGross: number, rate: number): { base: number; vat: number } {
  if (depositGross <= 0 || rate <= 0) return { base: depositGross, vat: 0 };
  const base = Math.round(depositGross / (1 + rate));
  return { base, vat: depositGross - base };
}

// ฐานสุทธิ (ก่อน VAT) ของบรรทัดฝั่งซื้อ/ค่าใช้จ่าย
// โหมด EXCLUDE/NONE: amount = ฐานอยู่แล้ว · โหมด INCLUDE: amount รวม VAT แล้ว → ต้องถอดออกก่อนลงต้นทุน
// ใช้ depositSplit (ตัวถอด VAT ออกจากยอด gross ตัวเดียวกับที่ใช้กับมัดจำ) — ไม่มีสูตร VAT ซ้ำในไฟล์นี้
// อัตราต่อบรรทัด: vatRateBp ≤ 0 = ยกเว้น/0% (ตรงกับ service.lineRate)
function lineNetBase(
  l: { amount: number; vatRateBp: number },
  docRate: number,
  vatMode: string,
): number {
  if (vatMode !== "INCLUDE" || docRate <= 0) return l.amount;
  const rate = l.vatRateBp > 0 ? l.vatRateBp / 10000 : 0;
  return rate > 0 ? depositSplit(l.amount, rate).base : l.amount;
}

// กระจาย total ลงแต่ละบรรทัดตามน้ำหนัก (largest remainder) — Σ ที่ได้ตรงกับ total เป๊ะเสมอ
// ใช้ผูกยอดเดบิตราย line เข้ากับ doc.subTotal ที่ service.computeTotals คำนวณไว้แล้ว
// (ตรรกะเดียวกับ service.allocateProportional แต่ import ขึ้นไปไม่ได้ — service เป็นชั้นบนของ gl จะเป็นวงจร)
function splitByWeight(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (sumW === total) return weights.slice(); // ตรงอยู่แล้ว (โหมดราคาแยก VAT) → ไม่แตะการปัดเศษเลย
  if (sumW <= 0 || total <= 0) {
    const out = weights.map(() => 0);
    out[0] = total;
    return out;
  }
  const raw = weights.map((w) => (total * w) / sumW);
  const out = raw.map((r) => Math.floor(r));
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; rem > 0; k++, rem--) out[order[k % order.length].i] += 1;
  return out;
}

// ─────────────────── ACC T1.2 · VAT ขายที่พักต่อชนิดบรรทัด ───────────────────

/** แบ่งยอด VAT ที่พักของใบแจ้งหนี้เป็นสินค้า/บริการ ตาม VAT ต่อบรรทัด (ผลรวม = total เป๊ะ) */
async function invoiceParkSplit(
  ctx: GlCtx,
  db: Db,
  doc: { id: string; vatMode: string; discountAmount: number; vatTiming: string; taxPointBasis: string | null; vatRounding?: string | null },
  total: number,
  vatRateBp: number,
): Promise<KindSplit> {
  const timing = doc.taxPointBasis ?? doc.vatTiming;
  const lines = await db.accountDocumentLine.findMany({
    where: { documentId: doc.id, systemId: ctx.systemId },
    orderBy: { sortOrder: "asc" },
    select: { amount: true, vatRateBp: true, lineKind: true },
  });
  const raw = rawVatByKind({ lines, vatMode: doc.vatMode, discountAmount: doc.discountAmount, vatRateBp, docTiming: timing, vatRounding: doc.vatRounding });
  return splitByKind(total, raw, kindFromTiming(timing));
}

export type ParkedVat = {
  /** VAT ที่ยังพัก (สตางค์) — สินค้า 2205 · บริการ 2210 */
  goods: number;
  service: number;
  /** VAT ที่พักตอนออกใบแจ้งหนี้ (ก่อนปล่อย) */
  goodsAtIssue: number;
  serviceAtIssue: number;
};

/**
 * ACC T1.2 ▸ VAT ขายที่ยังพักของใบแจ้งหนี้ — อ่านจาก GL จริง (ไม่เชื่อสถานะเอกสาร):
 *   Σ(เครดิต − เดบิต) ของบัญชีพักสินค้า (2205) / บริการ (2210) ใน JV ของตัวใบแจ้งหนี้ + ใบกำกับที่อ้างใบนั้น
 *   (รวมรายการกลับ — ใช้ refId เดียวกับต้นฉบับ ⇒ ยกเลิกแล้วหักล้างเป็นศูนย์เอง) · ใช้กับข้อมูลเก่าได้ทันที ◂
 */
export async function parkedVatOf(ctx: GlCtx, invoiceIds: readonly string[], tx?: Tx): Promise<Map<string, ParkedVat>> {
  const out = new Map<string, ParkedVat>();
  if (invoiceIds.length === 0) return out;
  return withTx(tx, async (db) => {
    const goodsAcc = (await resolveLine(ctx, "VAT_OUTPUT_PENDING_INVOICE", undefined, db)).accountId;
    const svcAcc = (await resolveLine(ctx, "VAT_OUTPUT_UNDUE", undefined, db)).accountId;
    const tis = await db.accountDocument.findMany({
      where: { systemId: ctx.systemId, docType: "TAX_INVOICE", sourceDocId: { in: [...invoiceIds] } },
      select: { id: true, sourceDocId: true },
    });
    const owner = new Map<string, string>();
    for (const id of invoiceIds) owner.set(id, id);
    for (const t of tis) if (t.sourceDocId) owner.set(t.id, t.sourceDocId);
    for (const id of invoiceIds) out.set(id, { goods: 0, service: 0, goodsAtIssue: 0, serviceAtIssue: 0 });
    const lines = await db.accountJournalLine.findMany({
      where: {
        systemId: ctx.systemId,
        accountId: { in: [goodsAcc, svcAcc] },
        entry: { refType: "AccountDocument", refId: { in: [...owner.keys()] } },
      },
      select: { accountId: true, debit: true, credit: true, entry: { select: { refId: true, reversalOfId: true, journal: true } } },
    });
    for (const l of lines) {
      const ivId = owner.get(l.entry.refId ?? "");
      if (!ivId) continue;
      const row = out.get(ivId)!;
      const net = l.credit - l.debit;
      if (l.accountId === goodsAcc) row.goods += net;
      else row.service += net;
      if (l.entry.refId === ivId && !l.entry.reversalOfId && l.entry.journal !== "REVERSAL") {
        if (l.accountId === goodsAcc) row.goodsAtIssue += l.credit;
        else row.serviceAtIssue += l.credit;
      }
    }
    return out;
  });
}

/**
 * ACC T1.5 — ภาษีซื้อที่ยังพักรอใบกำกับ (1155) ต่อใบซื้อต้นทาง จาก GL จริง:
 *   Σ(Dr−Cr) ของ VAT_INPUT_UNDUE ใน JV ของใบต้นทาง + ใบลด/เพิ่มหนี้รับที่อ้างใบนั้น + ใบกำกับภาษีซื้อของใบนั้น (รวมรายการกลับ)
 */
export async function pendingInputVatOf(ctx: GlCtx, sourceIds: readonly string[], tx?: Tx): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (sourceIds.length === 0) return out;
  return withTx(tx, async (db) => {
    const acc = (await resolveLine(ctx, "VAT_INPUT_UNDUE", undefined, db)).accountId;
    const kids = await db.accountDocument.findMany({
      where: { systemId: ctx.systemId, sourceDocId: { in: [...sourceIds] }, docType: { in: ["PURCHASE_TAX_INVOICE", "CREDIT_NOTE_RECEIVED", "DEBIT_NOTE_RECEIVED"] } },
      select: { id: true, sourceDocId: true },
    });
    const owner = new Map<string, string>();
    for (const id of sourceIds) {
      owner.set(id, id);
      out.set(id, 0);
    }
    for (const k of kids) if (k.sourceDocId) owner.set(k.id, k.sourceDocId);
    const lines = await db.accountJournalLine.findMany({
      where: { systemId: ctx.systemId, accountId: acc, entry: { refType: "AccountDocument", refId: { in: [...owner.keys()] } } },
      select: { debit: true, credit: true, entry: { select: { refId: true } } },
    });
    for (const l of lines) {
      const src = owner.get(l.entry.refId ?? "");
      if (src) out.set(src, (out.get(src) ?? 0) + l.debit - l.credit);
    }
    return out;
  });
}

/** ใบลด/เพิ่มหนี้รับ: ขาต้นทุน + ขา VAT ตามสถานะของใบเดิม (side CR = ใบลดหนี้ · DR = ใบเพิ่มหนี้) */
async function adjustPurchaseVat(
  ctx: GlCtx,
  db: Db,
  b: Book,
  doc: SaleDoc,
  rate: number,
  afterDiscount: number,
  side: "CR" | "DR",
  /** audit 1214 FIN (B2 5c) ▸ ใบลดหนี้ของเอกสารซื้อสินทรัพย์: ไม่ลงขาต้นทุนที่นี่ (ผู้เรียกลงที่บัญชีสินทรัพย์/ทะเบียน) ·
   *  ภาษีซื้อที่ขอคืนไม่ได้เข้าราคาทุนเสมอ (กระจกของ ASSET_PURCHASE — TFRS for NPAEs 10.5) · คืน = ยอดขาต้นทุน ◂ */
  asset?: { skipCost: true },
): Promise<number> {
  const post = (id: string, amt: number, note?: string) => (side === "CR" ? b.cr(id, amt, note) : b.dr(id, amt, note));
  const vat = rate > 0 ? doc.vatAmount : 0;
  const w = vat > 0 && doc.sourceDocId ? await sourcePurchaseVatWeights(ctx, doc.sourceDocId, db) : null;
  if (!w || BUCKETS.every((k) => w[k] <= 0)) {
    if (!asset) post(await b.id("PURCHASE_DEFAULT", doc.docType), afterDiscount);
    if (vat > 0) post(await b.id("VAT_INPUT"), vat);
    return afterDiscount;
  }
  const parts = splitBuckets(vat, w);
  const ivs = await inputVatSettingsOf(ctx, db);
  let cost = afterDiscount;
  for (const k of BUCKETS) {
    if (parts[k] === 0) continue;
    if ((k === "NC_DEDUCTIBLE" || k === "NC_DISALLOWED") && (asset || ivs.nonClaimPosting === "INTO_COST")) cost += parts[k];
    else post(await bucketLedger(b, k, doc.docType), parts[k], k === "CLAIM" || k === "PENDING" ? undefined : "ภาษีซื้อไม่ขอคืน");
  }
  if (!asset) post(await b.id("PURCHASE_DEFAULT", doc.docType), cost);
  return cost;
}

/** audit 1214 FIN (B2 5c) ▸ ทะเบียนสินทรัพย์: ชนิดการปรับจากใบลดหนี้ที่รับ ◂ */
export const ASSET_CN_RETURN = "RETURN";
export const ASSET_CN_REDUCTION = "COST_REDUCTION";

/**
 * audit 1214 FIN (B2 5c) ▸ ใบลดหนี้ที่รับ (CREDIT_NOTE_RECEIVED) อ้างเอกสารซื้อสินทรัพย์ — ขาต้นทุนลงที่ "บัญชีสินทรัพย์" ไม่ใช่ซื้อ/ค่าใช้จ่าย
 *   (เดิม Cr 5000 ซื้อสินค้า ⇒ 16xx ค้างราคาเต็ม · ค่าเสื่อมคิดจากราคาเดิม) และปรับทะเบียนในธุรกรรมเดียวกับใบสำคัญ:
 *   - ยังไม่ขึ้นทะเบียน: Cr บัญชีสินทรัพย์ของเอกสารต้นทาง (ขึ้นทะเบียนทีหลังด้วยราคาสุทธิ — listAssetSourceDocs หักใบลดหนี้ให้)
 *   - ขึ้นทะเบียนแล้ว · ลดบางส่วน: Cr บัญชีสินทรัพย์ของทะเบียน · ราคาทุนลด · ค่าเสื่อมงวดต่อไป = มูลค่าคงเหลือ ÷ งวดที่เหลือ
 *     (TFRS for NPAEs 10.29/10.35 "ทันทีเป็นต้นไป" โดยเทียบเคียง — ไม่ย้อนแก้ค่าเสื่อมที่ลงแล้ว) · มูลค่าตามบัญชีหลังลดต่ำกว่าซาก = ปฏิเสธ
 *   - ขึ้นทะเบียนแล้ว · ลดเต็มราคาทุน (คืนสินทรัพย์ทั้งหมด): เลิกรับรู้ (10.30 หยุดค่าเสื่อม · 10.41 กำไร/ขาดทุน = สิ่งตอบแทน − มูลค่าตามบัญชี)
 *     Dr ค่าเสื่อมสะสม · Cr ราคาทุน · ส่วนต่างเข้า 4900 · สถานะ DISPOSED วิธี RETURN
 *   - สินทรัพย์จำหน่าย/ตัดบัญชีไปแล้ว หรือมีค่าเสื่อมงวดหลังวันที่ใบลดหนี้ = ปฏิเสธ (ให้จัดการทะเบียนก่อน)
 *   ภาษีซื้อ = ทางเดิมของใบลดหนี้ (adjustPurchaseVat) · ยกเลิกใบลดหนี้ = `reverseAssetCreditNoteInTx` ◂
 */
async function postAssetCreditNote(ctx: GlCtx, db: Db, b: Book, doc: SaleDoc, srcId: string, rate: number, afterDiscount: number): Promise<void> {
  const reduce = await adjustPurchaseVat(ctx, db, b, doc, rate, afterDiscount, "CR", { skipCost: true });
  const asset = await db.accountFixedAsset.findFirst({ where: { systemId: ctx.systemId, sourceDocumentId: srcId }, select: { id: true } });
  if (!asset) {
    const srcLine = await db.accountDocumentLine.findFirst({ where: { documentId: srcId, systemId: ctx.systemId, accountId: { not: null } }, orderBy: { sortOrder: "asc" }, select: { accountId: true } });
    if (reduce > 0) b.cr(srcLine?.accountId ?? (await b.id("ASSET_DEFAULT", "ASSET_PURCHASE")), reduce, "ลดราคาทุนสินทรัพย์ (ใบลดหนี้)");
    return;
  }
  await db.$queryRaw`SELECT "id" FROM "AccountFixedAsset" WHERE "id" = ${asset.id} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
  const a = await db.accountFixedAsset.findFirst({ where: { id: asset.id, systemId: ctx.systemId } });
  if (!a) throw new Error("ไม่พบสินทรัพย์ในทะเบียน");
  if (a.status === "DISPOSED" || a.status === "WRITTEN_OFF")
    throw new Error(`สินทรัพย์ ${a.code} จำหน่าย/ตัดบัญชีไปแล้ว — ใบลดหนี้ของสินทรัพย์ที่ออกจากทะเบียนแล้วปรับราคาทุนไม่ได้ (ถอยการจำหน่ายก่อน หรือบันทึกผลต่างด้วยรายการปรับปรุงที่สมุดรายวัน)`);
  const prior = await db.accountFixedAssetAdjustment.findUnique({ where: { documentId: doc.id }, select: { id: true, reversedAt: true } });
  if (prior && !prior.reversedAt) throw new Error("ใบลดหนี้นี้ปรับทะเบียนสินทรัพย์ไปแล้ว");
  const bkk = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(doc.issueDate).slice(0, 7);
  const later = await db.accountDepreciation.findFirst({ where: { assetId: a.id, periodKey: { gt: bkk } }, orderBy: { periodKey: "desc" }, select: { periodKey: true } });
  if (later) throw new Error(`สินทรัพย์ ${a.code} มีค่าเสื่อมงวด ${later.periodKey} ซึ่งหลังวันที่ใบลดหนี้ — กลับรายการใบค่าเสื่อมงวดนั้นที่สมุดรายวันก่อน หรือลงวันที่ใบลดหนี้ในงวดล่าสุด`);
  const agg = await db.accountDepreciation.aggregate({ where: { assetId: a.id }, _sum: { amount: true } });
  const accum = agg._sum.amount ?? 0;
  if (reduce >= a.cost) {
    // คืนสินทรัพย์ทั้งหมด ⇒ เลิกรับรู้
    if (accum > 0) b.dr(a.accumAccountId, accum, "ล้างค่าเสื่อมสะสม (คืนสินทรัพย์)");
    b.cr(a.assetAccountId, a.cost, "ตัดราคาทุนสินทรัพย์ (คืนผู้ขาย)");
    const gain = reduce - (a.cost - accum);
    const gainId = await b.id("ASSET_DISPOSAL_GAIN");
    if (gain > 0) b.cr(gainId, gain, "กำไรจากการคืนสินทรัพย์");
    else if (gain < 0) b.dr(gainId, -gain, "ขาดทุนจากการคืนสินทรัพย์");
    await db.accountFixedAsset.update({ where: { id: a.id }, data: { status: "DISPOSED", disposedAt: doc.issueDate, disposalMethod: ASSET_CN_RETURN, disposalAmount: reduce } });
  } else {
    const newCost = a.cost - reduce;
    if (newCost - accum < a.salvageValue)
      throw new Error(`ยอดลดหนี้ ฿${(reduce / 100).toFixed(2)} ทำให้มูลค่าตามบัญชีของ ${a.code} ต่ำกว่ามูลค่าซาก — ตรวจยอด หรือปรับมูลค่าซากในทะเบียนก่อน`);
    if (reduce > 0) b.cr(a.assetAccountId, reduce, `ลดราคาทุนสินทรัพย์ ${a.code} (ใบลดหนี้)`);
    await db.accountFixedAsset.update({ where: { id: a.id }, data: { cost: newCost, originalCost: a.originalCost ?? a.cost } });
  }
  const data = { tenantId: ctx.tenantId, systemId: ctx.systemId, assetId: a.id, documentId: doc.id, kind: reduce >= a.cost ? ASSET_CN_RETURN : ASSET_CN_REDUCTION, amount: reduce, costBefore: a.cost, statusBefore: a.status, reversedAt: null };
  if (prior) await db.accountFixedAssetAdjustment.update({ where: { id: prior.id }, data });
  else await db.accountFixedAssetAdjustment.create({ data });
}

/**
 * audit 1214 FIN (B2 5c) ▸ ยกเลิกใบลดหนี้ที่รับซึ่งปรับทะเบียนสินทรัพย์ — ถอยทะเบียนในธุรกรรมเดียวกับการกลับรายการ (เรียกก่อน reverseFor)
 *   ลดบางส่วน: คืนราคาทุน (ค่าเสื่อมงวดต่อไปคิดตามมูลค่าคงเหลือ ÷ งวดที่เหลือ) · คืนทั้งหมด: กลับสถานะเดิม ล้างข้อมูลจำหน่าย
 *   สินทรัพย์ถูกจำหน่าย/คืนด้วยใบอื่นหลังจากนั้น = ปฏิเสธ (ถอยรายการหลังก่อน) ◂
 */
export async function reverseAssetCreditNoteInTx(ctx: GlCtx, db: Tx, documentId: string): Promise<void> {
  const adj = await db.accountFixedAssetAdjustment.findUnique({ where: { documentId } });
  if (!adj) {
    // ใบลดหนี้ที่ออกก่อนขึ้นทะเบียน (ทะเบียนตั้งราคาทุนสุทธิแล้ว) — ยกเลิกแล้ว 16xx กลับขึ้นแต่ทะเบียนไม่รู้ยอด ⇒ ปฏิเสธ
    const cn = await db.accountDocument.findFirst({ where: { id: documentId, systemId: ctx.systemId }, select: { sourceDocId: true } });
    const reg = cn?.sourceDocId ? await db.accountFixedAsset.findFirst({ where: { systemId: ctx.systemId, sourceDocumentId: cn.sourceDocId }, select: { code: true, assetAccountId: true } }) : null;
    // ใบลดหนี้ก่อน FIN (ขาต้นทุนลง 5000) ไม่แตะ 16xx ⇒ ยกเลิกได้ตามเดิม — ปฏิเสธเฉพาะใบที่ลดบัญชีสินทรัพย์ของทะเบียนจริง
    const hitsAsset = reg
      ? (await db.accountJournalLine.count({ where: { systemId: ctx.systemId, accountId: reg.assetAccountId, credit: { gt: 0 }, entry: { refType: "AccountDocument", refId: documentId, reversalOfId: null } } })) > 0
      : false;
    if (reg && hitsAsset) throw new Error(`ใบลดหนี้นี้ออกก่อนขึ้นทะเบียนสินทรัพย์ ${reg.code} (ทะเบียนใช้ราคาทุนสุทธิแล้ว) — ยกเลิกไม่ได้ ให้บันทึกใบเพิ่มหนี้ที่รับหรือปรับทะเบียนแทน`);
    return;
  }
  if (adj.reversedAt || adj.systemId !== ctx.systemId) return;
  await db.$queryRaw`SELECT "id" FROM "AccountFixedAsset" WHERE "id" = ${adj.assetId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
  const a = await db.accountFixedAsset.findFirst({ where: { id: adj.assetId, systemId: ctx.systemId } });
  if (!a) throw new Error("ไม่พบสินทรัพย์ในทะเบียนที่ใบลดหนี้นี้ปรับไว้");
  if (adj.kind === ASSET_CN_RETURN) {
    if (a.status !== "DISPOSED" || a.disposalMethod !== ASSET_CN_RETURN) throw new Error(`สถานะสินทรัพย์ ${a.code} เปลี่ยนไปแล้ว — ยกเลิกใบลดหนี้ที่คืนสินทรัพย์นี้ไม่ได้`);
    await db.accountFixedAsset.update({ where: { id: a.id }, data: { status: adj.statusBefore, disposedAt: null, disposalMethod: null, disposalAmount: null } });
  } else {
    if (a.status === "DISPOSED" || a.status === "WRITTEN_OFF") throw new Error(`สินทรัพย์ ${a.code} จำหน่าย/ตัดบัญชี/คืนไปแล้ว — ถอยรายการนั้นก่อน แล้วจึงยกเลิกใบลดหนี้`);
    const cost = a.cost + adj.amount;
    const deps = await db.accountDepreciation.count({ where: { assetId: a.id, createdAt: { gt: adj.createdAt } } });
    const agg = await db.accountDepreciation.aggregate({ where: { assetId: a.id }, _sum: { amount: true } });
    const full = (agg._sum.amount ?? 0) >= cost - a.salvageValue;
    await db.accountFixedAsset.update({
      where: { id: a.id },
      data: {
        cost,
        // กลับราคาเดิมและยังไม่เคยคิดค่าเสื่อมด้วยฐานใหม่ = เหมือนไม่เคยปรับ (สูตรเดิม) · ไม่งั้นคงทางเฉลี่ยตามงวดที่เหลือ
        originalCost: a.originalCost === cost && deps === 0 ? null : a.originalCost,
        status: a.status === "FULLY_DEPRECIATED" && !full ? "ACTIVE" : a.status,
      },
    });
  }
  await db.accountFixedAssetAdjustment.update({ where: { id: adj.id }, data: { reversedAt: new Date() } });
}

// ─────────────────── postDocument ───────────────────

export async function postDocument(
  ctx: GlCtx,
  docId: string,
  tx?: Tx,
  /** WO 1.4: เปลี่ยน "event" ของ idempotencyKey — ใช้ตอนโพสต์ใบมัดจำใหม่หลังยกเลิกการชำระ
   *  (คีย์เดิม `AccountDocument#id#ISSUE` ถูกใช้ไปแล้วและกลับรายการไปแล้ว ⇒ โพสต์ซ้ำต้องคีย์ใหม่) */
  postOpts?: { event?: string },
): Promise<{ entryId: string } | { skipped: true; reason: string }> {
  return withTx(tx, async (db) => {
    const doc = (await db.accountDocument.findFirst({
      where: { id: docId, systemId: ctx.systemId },
      select: {
        id: true,
        docType: true,
        direction: true,
        status: true,
        sourceDocId: true,
        subTotal: true,
        discountAmount: true,
        vatAmount: true,
        grandTotal: true,
        depositDeducted: true,
        vatMode: true,
        vatTiming: true,
        taxPointBasis: true,
        issueDate: true,
        inputVatStatus: true,
        inputVatClaimDate: true,
        refType: true, // ACC T2.4 ◂
        contactId: true, // ACC T4.2 ◂
        projectCode: true, // ACC T6.7 ◂
        costCentreCode: true,
      },
    })) as SaleDoc | null;
    if (!doc) throw new Error("ไม่พบเอกสาร");

    // docType ที่ไม่โพสต์ GL ที่ตัวมันเอง
    const NO_GL = new Set([
      "QUOTATION",
      // WO 1.7: เอกสาร "กลุ่ม" ทั้ง 2 ฝั่ง = ใบสรุปยอด ไม่ลง JV ที่ตัวเอง
      //   BN — ลูกหนี้ตั้งไว้ที่ใบแจ้งหนี้ลูกแล้ว (ลงซ้ำ = AR 2 เท่า)
      //   CP — เจ้าหนี้ตั้งไว้ที่บันทึกซื้อ/ค่าใช้จ่ายลูกแล้ว · JV เกิดตอนกระจายจ่ายให้ใบลูก (Dr 2100/Cr เงิน)
      "BILLING_NOTE",
      "COMBINED_PAYMENT",
      "TAX_INVOICE", // ใช้ postTaxInvoice
      "TAX_INVOICE_ABB",
      "PURCHASE_ORDER",
      "ASSET_PURCHASE_ORDER",
      "WHT_CERT",
      "GOODS_ISSUE",
      "GOODS_ISSUE_RETURN",
      "GOODS_RECEIPT", // ACC T6.11 ▸ ลงที่ issueGoodsReceipt (Dr สินค้า / Cr 2170) ◂
    ]);
    if (NO_GL.has(doc.docType)) return { skipped: true, reason: `docType ${doc.docType} ไม่โพสต์ GL` };

    const event = postOpts?.event ?? "ISSUE";
    if (await alreadyPosted(ctx, `AccountDocument#${docId}#${event}`, db))
      return { skipped: true, reason: "โพสต์แล้ว (idempotent)" };

    const { vatRegistered, vatRateBp } = await settingsOf(ctx, db, doc.issueDate);
    const rate = effectiveRate(doc, vatRegistered, vatRateBp);
    const afterDiscount = doc.subTotal - doc.discountAmount; // ฐานรายได้สุทธิ
    const dep = depositSplit(doc.depositDeducted, rate);
    const b = new Book(ctx, db);
    b.docDim = effDim(doc); // ACC T6.7 ▸ บรรทัดที่ไม่ระบุมิติ (ลูกหนี้ เจ้าหนี้ VAT) ได้มิติของเอกสาร ◂

    // F-09: แยกบัญชีรายได้ตามจุดรับรู้ภาษี — สินค้า (ON_ISSUE) → 4000 · บริการ (ON_PAYMENT) → 4030
    // (ไม่มีข้อมูลสินค้าราย line ในเอกสารทั่วไป → ใช้ tax point เป็นตัวชี้หมวดรายได้)
    const timing = doc.taxPointBasis ?? doc.vatTiming;
    const incomeKey = timing === "ON_PAYMENT" ? "INCOME_SERVICE" : "INCOME_GOODS";

    // ส่วนลด: default net (Cr รายได้ = สุทธิ) · use4800 → Cr รายได้ = gross + Dr 4800 (QC5-A4)
    const use4800 = false; // P1: ยังไม่มี field เปิดโหมด 4800 → net เสมอ (Gate B ต่อยอด)
    const creditIncome = async (incomeId: string) => {
      if (use4800 && doc.discountAmount > 0) {
        b.cr(incomeId, doc.subTotal);
        b.dr(await b.id("DISCOUNT_GIVEN"), doc.discountAmount);
      } else {
        // ACC T6.7 ▸ รายได้แยกตามมิติของบรรทัด (ใบไม่มีมิติ = บรรทัดเดียวเท่าเดิม) ◂
        for (const part of splitByDim(afterDiscount, doc, await loadDocLines(ctx, docId, db))) b.cr(incomeId, part.amount, undefined, undefined, part.dim);
      }
    };

    let book: AccountJournalBook = "SALES";
    let opts: CommitOpts;

    switch (doc.docType) {
      case "INVOICE": {
        // Dr 1100 AR · Dr 2110 (ฐานมัดจำ) · Cr รายได้ · Cr VAT รอ (2205 goods / 2210 service)
        // ACC T1.2 ▸ แยกตามชนิดบรรทัด (ม.78 สินค้า · ม.78/1 บริการ): VAT สินค้า → 2205 · VAT บริการ → 2210
        //   ยอดรวมพัก = vatAmount − VAT ส่วนมัดจำ (เท่าเดิม) · แบ่งตาม VAT ต่อบรรทัด (largest remainder · ผลรวมเป๊ะ)
        //   บรรทัดเดิมที่ไม่มีชนิด = ชนิดตามจุดรับรู้ของทั้งใบ ⇒ ใบเดิม JV เหมือนเดิมทุกสตางค์ ◂
        b.dr(await b.id("AR"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        if (dep.base > 0) b.dr(await b.id("DEPOSIT_RECEIVED"), dep.base, "หักมัดจำ");
        await creditIncome(await b.id(incomeKey, doc.docType));
        if (rate > 0) {
          const split = await invoiceParkSplit(ctx, db, doc, doc.vatAmount - dep.vat, vatRateBp);
          b.cr(await b.id("VAT_OUTPUT_PENDING_INVOICE"), split.goods);
          b.cr(await b.id("VAT_OUTPUT_UNDUE"), split.service);
        }
        book = "SALES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "ออกใบแจ้งหนี้" };
        break;
      }
      case "RECEIPT": {
        // ── WO 1.4 (รูรั่วเดิม): ใบเสร็จที่ "แปลงมาจากใบแจ้งหนี้" ไม่ใช่การขายสด ──
        //    รายได้/VAT/ลูกหนี้ ถูกตั้งไปแล้วตอนออก IV ⇒ ถ้าโพสต์ขายสดอีกใบ = รายได้ + VAT ขาย ซ้ำ 2 เท่า
        //    เงินที่รับจริงลงผ่าน `postPayment` ของใบแจ้งหนี้ (Dr เงิน/Dr 1160 · Cr 1100) แทน
        if (doc.sourceDocId) {
          const src = await db.accountDocument.findFirst({
            where: { id: doc.sourceDocId, systemId: ctx.systemId },
            select: { docType: true },
          });
          if (src?.docType === "INVOICE")
            return { skipped: true, reason: "ใบเสร็จของใบแจ้งหนี้ — บัญชีลงที่การรับชำระของใบแจ้งหนี้" };
        }
        // ขายสด: Dr เงิน (ตามการรับชำระจริงทุกครั้ง) · Dr 1160 WHT ที่ลูกค้าหัก · Dr ค่าธรรมเนียม
        //        · Cr รายได้ · Cr 2200 (ออกใบกำกับทันที)
        const pays = await db.accountDocumentPayment.findMany({
          where: { documentId: docId, systemId: ctx.systemId, voidedAt: null },
          orderBy: { paidAt: "asc" },
          select: { financeAccountId: true, channel: true, amount: true, whtAmountSatang: true, feeAmount: true },
        });
        const tieOff = pays.reduce((s, p) => s + p.amount + p.whtAmountSatang, 0);
        if (pays.length > 0 && tieOff === doc.grandTotal) {
          // มีรายการรับเงินครบยอด → เดบิตตามช่องทางจริงทีละครั้ง (g2: ธนาคาร 14,900 + เงินสด 9,301.87 + WHT 698.13)
          for (const p of pays) {
            const id = await financeLedgerId(ctx, p.financeAccountId, p.channel ?? "CASH", db);
            b.dr(id, p.amount - p.feeAmount);
            if (p.feeAmount > 0) b.dr(await b.id("PAYMENT_FEE"), p.feeAmount, "ค่าธรรมเนียม");
            if (p.whtAmountSatang > 0)
              b.dr(await b.id("WHT_ASSET"), p.whtAmountSatang, "ภาษีถูกหัก ณ ที่จ่าย");
          }
        } else {
          // F-07: ขายสด default เข้าเงินสด (1000) — เลือกช่องทาง/บัญชีเงินอื่นได้ผ่าน payment ที่ผูกใบเสร็จ
          const cashId = await financeLedgerId(ctx, pays[0]?.financeAccountId, pays[0]?.channel ?? "CASH", db);
          b.dr(cashId, doc.grandTotal);
        }
        if (dep.base > 0) b.dr(await b.id("DEPOSIT_RECEIVED"), dep.base, "หักมัดจำ");
        await creditIncome(await b.id(incomeKey, doc.docType));
        if (rate > 0) b.cr(await b.id("VAT_OUTPUT"), doc.vatAmount - dep.vat);
        book = "RECEIPTS";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "ใบเสร็จขายสด" };
        break;
      }
      case "DEPOSIT_RECEIPT": {
        // รับมัดจำ: Dr เงิน · Cr 2110 (ฐาน) · Cr 2200 (VAT เกิดตอนรับเงิน)
        // CRM C5.4-C ▸ round 11 · R10-4: รับครบด้วยรายการรับหลายช่องทาง (โอน + เช็ค) ⇒ ขาเงินต่อรายการรับ (บัญชีเงินของโอน · 1040 ของเช็ค)
        //   เหมือนใบเสร็จขายสด · เดิมลงก้อนเดียวที่บัญชีของรายการแรก (ธนาคารเกิน/1040 ติดลบหลังเช็คผ่าน) · JV ที่โพสต์ไปแล้วไม่ถูกแก้ ◂
        const pays = await db.accountDocumentPayment.findMany({
          where: { documentId: docId, systemId: ctx.systemId, voidedAt: null },
          orderBy: { paidAt: "asc" },
          select: { financeAccountId: true, channel: true, amount: true, whtAmountSatang: true, feeAmount: true, paidAt: true },
        });
        // ACC T2.6 ▸ ความรับผิดของเงินมัดจำเกิดเมื่อได้รับชำระ (ป.73/2541 ข้อ 2(3)(ข) · ม.78(1)(ข)) ⇒ JV (Cr 2200) ลงวันที่รับเงินครบ
        //   (งวดล่าสุด) — เดิมลงวันที่ออกใบรับมัดจำ ⇒ รับเงินคนละเดือนกับวันที่ใบ ภาษีเข้าผิดเดือน · ไม่มีงวด = วันที่ใบ (คงเดิม) ◂
        let depDate = doc.issueDate;
        if (pays.length > 0 && pays.reduce((s, p) => s + p.amount + p.whtAmountSatang, 0) === doc.grandTotal) {
          depDate = pays[pays.length - 1].paidAt;
          for (const p of pays) {
            b.dr(await financeLedgerId(ctx, p.financeAccountId, p.channel, db), p.amount - p.feeAmount);
            if (p.feeAmount > 0) b.dr(await b.id("PAYMENT_FEE"), p.feeAmount, "ค่าธรรมเนียม");
            if (p.whtAmountSatang > 0) b.dr(await b.id("WHT_ASSET"), p.whtAmountSatang, "ภาษีถูกหัก ณ ที่จ่าย");
          }
        } else {
          const cashId = await financeLedgerId(ctx, pays[0]?.financeAccountId, pays[0]?.channel, db);
          b.dr(cashId, doc.grandTotal);
        }
        b.cr(await b.id("DEPOSIT_RECEIVED"), doc.grandTotal - doc.vatAmount);
        if (rate > 0) b.cr(await b.id("VAT_OUTPUT"), doc.vatAmount);
        book = "RECEIPTS";
        opts = { book, journal: "DOC", date: depDate, refType: "AccountDocument", refId: docId, event, memo: "รับเงินมัดจำ" };
        break;
      }
      case "CREDIT_NOTE": {
        // ACC T2.4 ▸ ใบลดหนี้ของเงินมัดจำ (คืน/ริบ) ลงบัญชีที่ postDepositSettlement เท่านั้น — ห้ามโพสต์แบบใบลดหนี้ขาย (Dr รายได้/Cr ลูกหนี้) ◂
        if (doc.refType === "DepositRefund" || doc.refType === "DepositForfeit") return { skipped: true, reason: "ใบลดหนี้ของเงินมัดจำ — ลงบัญชีตอนคืน/ริบมัดจำ" };
        // Dr รายได้ + Dr 2200 · Cr 1100 AR
        b.dr(await b.id(incomeKey, doc.docType), afterDiscount);
        if (rate > 0) b.dr(await b.id("VAT_OUTPUT"), doc.vatAmount);
        b.cr(await b.id("AR"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        book = "SALES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "ใบลดหนี้" };
        break;
      }
      case "DEBIT_NOTE": {
        // Dr 1100 AR · Cr รายได้ + Cr 2200
        b.dr(await b.id("AR"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        await creditIncome(await b.id(incomeKey, doc.docType));
        if (rate > 0) b.cr(await b.id("VAT_OUTPUT"), doc.vatAmount);
        book = "SALES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "ใบเพิ่มหนี้" };
        break;
      }
      case "PURCHASE":
      case "EXPENSE": {
        // Dr ต้นทุน/ค่าใช้จ่าย (ราย line + override หมวด) · Dr 1150/1155 VAT ซื้อ · Cr 2100 เจ้าหนี้
        // ส่วนลดท้ายบิล → Cr 5800 ส่วนลดรับ (contra) เพื่อให้ Σ line = subTotal คงเดิม
        const expKey = doc.docType === "PURCHASE" ? "PURCHASE_DEFAULT" : "EXPENSE_DEFAULT";
        // VAT ซื้อยังไม่ได้ใบกำกับ (vatPurchaseMode AWAITING → vatTiming ON_PAYMENT) → พักที่ 1155
        // แล้วโอนเข้า 1150 ตอนรับใบกำกับจริง (เคส PURCHASE_TAX_INVOICE ด้านล่าง)
        const vatInKey =
          doc.status === "AWAITING_RECEIVE" || (doc.taxPointBasis ?? doc.vatTiming) === "ON_PAYMENT"
            ? "VAT_INPUT_UNDUE"
            : "VAT_INPUT";
        const lines = await loadDocLines(ctx, docId, db);
        if (hasExplicitInputVat(doc, lines)) {
          // ── ACC T1.4: VAT ต่อบรรทัดตามสถานะ — เคลม 1150 · รอใบกำกับ 1155 · เคลมไม่ได้ 6950/6960 หรือเข้าต้นทุนของบรรทัด ──
          const ivs = await inputVatSettingsOf(ctx, db);
          const bases = lines.map((l) => lineNetBase(l, rate, doc.vatMode));
          const drs = lines.length > 0 ? splitByWeight(doc.subTotal, bases) : [];
          const vatTotal = rate > 0 ? doc.vatAmount - dep.vat : 0;
          const parts = vatPartsByLine(vatTotal, lines, drs);
          const buckets = lineBuckets(doc, lines);
          const agg: Record<VatBucket, number> = { CLAIM: 0, PENDING: 0, NC_DEDUCTIBLE: 0, NC_DISALLOWED: 0 };
          for (let i = 0; i < lines.length; i++) {
            const nc = buckets[i] === "NC_DEDUCTIBLE" || buckets[i] === "NC_DISALLOWED";
            if (nc && ivs.nonClaimPosting === "INTO_COST") drs[i] = (drs[i] ?? 0) + (parts[i] ?? 0);
            else agg[buckets[i]!] += parts[i] ?? 0;
          }
          if (lines.length === 0) {
            b.dr(await b.id(expKey, doc.docType), doc.subTotal);
            agg[bucketOf(docDefaultStatus(doc), null)] += vatTotal;
          }
          for (let i = 0; i < lines.length; i++) b.dr(lines[i]!.accountId ?? (await b.id(expKey, doc.docType)), drs[i] ?? 0, undefined, undefined, effDim(doc, lines[i])); // ACC T6.7 ◂
          if (doc.discountAmount > 0) b.cr(await b.id("DISCOUNT_RECEIVED"), doc.discountAmount, "ส่วนลดรับ");
          for (const k of BUCKETS) if (agg[k] !== 0) b.dr(await bucketLedger(b, k, doc.docType), agg[k], k === "CLAIM" || k === "PENDING" ? undefined : "ภาษีซื้อไม่ขอคืน");
          if (dep.base > 0) b.cr(await b.id("DEPOSIT_PAID"), dep.base, "หักมัดจำจ่าย");
          b.cr(await b.id("AP"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
          book = "PURCHASES";
          opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "บันทึกซื้อ/ค่าใช้จ่าย" };
          break;
        }
        if (lines.length > 0) {
          // เดบิตต้นทุน/ค่าใช้จ่ายด้วย "ฐานสุทธิ" เสมอ — ตรงกับฝั่งขายที่ใช้ subTotal − discountAmount
          // โหมดราคารวม VAT: l.amount รวม VAT อยู่ → ถ้าเดบิตตรง ๆ Dr จะเกิน Cr เท่ากับ VAT (ออกเอกสารไม่ได้)
          // กระจาย doc.subTotal ตามน้ำหนักฐานสุทธิรายบรรทัด ⇒ Σ เดบิต = subTotal เป๊ะทุกโหมด
          const drs = splitByWeight(
            doc.subTotal,
            lines.map((l) => lineNetBase(l, rate, doc.vatMode)),
          );
          for (let i = 0; i < lines.length; i++)
            b.dr(lines[i].accountId ?? (await b.id(expKey, doc.docType)), drs[i], undefined, undefined, effDim(doc, lines[i])); // ACC T6.7 ◂
        } else {
          b.dr(await b.id(expKey, doc.docType), doc.subTotal);
        }
        if (doc.discountAmount > 0) b.cr(await b.id("DISCOUNT_RECEIVED"), doc.discountAmount, "ส่วนลดรับ");
        // WO 1.2 — หักเงินมัดจำจ่าย (DP): กระจกของฝั่งขาย (INVOICE Dr 2110 มัดจำรับ)
        //   grandTotal ที่เก็บไว้ = ยอดหลังหักมัดจำแล้ว ⇒ ต้อง Cr 1130 ด้วยฐานมัดจำ + ลด VAT ซื้อเท่าส่วน VAT ของมัดจำ
        //   (VAT ของมัดจำถูกเคลมไปแล้วตอนออกใบมัดจำ — เคลมซ้ำที่นี่ = ภาษีซื้อเกิน)
        if (rate > 0) b.dr(await b.id(vatInKey), doc.vatAmount - dep.vat);
        if (dep.base > 0) b.cr(await b.id("DEPOSIT_PAID"), dep.base, "หักมัดจำจ่าย");
        b.cr(await b.id("AP"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        book = "PURCHASES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "บันทึกซื้อ/ค่าใช้จ่าย" };
        break;
      }
      case "ASSET_PURCHASE": {
        // Dr 16xx สินทรัพย์ (ราคาสุทธิ) + Dr 1150 VAT ซื้อ · Cr 2100 เจ้าหนี้
        const lines = await loadDocLines(ctx, docId, db);
        const assetAcct = lines.find((l) => l.accountId)?.accountId ?? (await b.id("ASSET_DEFAULT", doc.docType));
        if (hasExplicitInputVat(doc, lines) && rate > 0) {
          // ACC T1.4: ส่วนที่เคลมไม่ได้เข้าราคาทุนสินทรัพย์เสมอ (TFRS NPAEs 10.5 — domain-accounting-books.md) · รอใบกำกับ = 1155
          const bases = splitByWeight(doc.subTotal, lines.map((l) => lineNetBase(l, rate, doc.vatMode)));
          const parts = vatPartsByLine(doc.vatAmount, lines, bases);
          const buckets = lineBuckets(doc, lines);
          let claim = 0, pending = 0, cost = 0;
          parts.forEach((v, i) => {
            if (buckets[i] === "CLAIM") claim += v;
            else if (buckets[i] === "PENDING") pending += v;
            else cost += v;
          });
          b.dr(assetAcct, afterDiscount + cost, "ราคาทุนสินทรัพย์");
          b.dr(await b.id("VAT_INPUT"), claim);
          b.dr(await b.id("VAT_INPUT_UNDUE"), pending);
          b.cr(await b.id("AP"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
          book = "PURCHASES";
          opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "ซื้อสินทรัพย์" };
          break;
        }
        b.dr(assetAcct, afterDiscount, "ราคาทุนสินทรัพย์");
        if (rate > 0) b.dr(await b.id("VAT_INPUT"), doc.vatAmount);
        b.cr(await b.id("AP"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        book = "PURCHASES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "ซื้อสินทรัพย์" };
        break;
      }
      case "PURCHASE_TAX_INVOICE": {
        // รับใบกำกับภาษีซื้อแล้ว → ย้าย 1155 (รอใบกำกับ) เข้า 1150 (เคลมได้)
        if (doc.vatAmount <= 0) return { skipped: true, reason: "ไม่มี VAT ให้ย้าย" };
        // ACC T1.5: ลงวันที่ลงภาษีซื้อ (เดือนที่รับใบจริง) — เดิม = วันที่สร้างรายการรอรับ
        const ptxDate = doc.inputVatClaimDate ?? doc.issueDate;
        if (doc.inputVatStatus === "NO_CLAIM") {
          // ACC T1.4 §7: ใบกำกับไม่มาแล้ว → ภาษีซื้อไม่ขอคืน (หรือเข้าค่าใช้จ่ายของใบต้นทางตามค่าตั้ง) / Cr 1155
          const ivs = await inputVatSettingsOf(ctx, db);
          const ptxLines = await loadDocLines(ctx, docId, db);
          const bucket = bucketOf("NO_CLAIM", ptxLines[0]?.inputVatReason);
          let acct = await bucketLedger(b, bucket, doc.docType);
          if (ivs.nonClaimPosting === "INTO_COST" && doc.sourceDocId) {
            const srcLine = await db.accountDocumentLine.findFirst({ where: { documentId: doc.sourceDocId, systemId: ctx.systemId, accountId: { not: null } }, orderBy: { sortOrder: "asc" }, select: { accountId: true } });
            acct = srcLine?.accountId ?? (await b.id("EXPENSE_DEFAULT", doc.docType));
          }
          b.dr(acct, doc.vatAmount, "ภาษีซื้อไม่ขอคืน");
          b.cr(await b.id("VAT_INPUT_UNDUE"), doc.vatAmount);
          book = "GENERAL";
          opts = { book, journal: "ADJUST", date: ptxDate, refType: "AccountDocument", refId: docId, event, memo: "ใบกำกับภาษีซื้อ — เคลมไม่ได้" };
          break;
        }
        b.dr(await b.id("VAT_INPUT"), doc.vatAmount);
        b.cr(await b.id("VAT_INPUT_UNDUE"), doc.vatAmount);
        book = "GENERAL";
        opts = { book, journal: "ADJUST", date: ptxDate, refType: "AccountDocument", refId: docId, event, memo: "รับใบกำกับภาษีซื้อ — รับรู้ภาษีซื้อ" };
        break;
      }
      case "DEPOSIT_PAYMENT": {
        // จ่ายเงินมัดจำให้ผู้ขาย: Dr 1130 มัดจำจ่าย (+1150 VAT) · Cr เงิน
        // CRM C5.4-C ▸ round 11 · R10-4 (ฝั่งจ่าย): จ่ายครบด้วยหลายรายการ ⇒ ขาเงินต่อรายการจ่าย (บัญชีเงิน / 2300 ของเช็ค) ◂
        const pays = await db.accountDocumentPayment.findMany({
          where: { documentId: docId, systemId: ctx.systemId, voidedAt: null },
          orderBy: { paidAt: "asc" },
          select: { financeAccountId: true, channel: true, amount: true, whtAmountSatang: true, feeAmount: true },
        });
        b.dr(await b.id("DEPOSIT_PAID"), doc.grandTotal - doc.vatAmount, "มัดจำจ่าย");
        if (rate > 0) b.dr(await b.id("VAT_INPUT"), doc.vatAmount);
        if (pays.length > 0 && pays.reduce((s, p) => s + p.amount + p.whtAmountSatang, 0) === doc.grandTotal) {
          for (const p of pays) {
            b.cr(await financeLedgerId(ctx, p.financeAccountId, p.channel, db, true), p.amount + p.feeAmount);
            if (p.feeAmount > 0) b.dr(await b.id("PAYMENT_FEE"), p.feeAmount, "ค่าธรรมเนียม");
            if (p.whtAmountSatang > 0) b.cr(await b.id("WHT_PAYABLE"), p.whtAmountSatang, "ภาษีหัก ณ ที่จ่ายค้างนำส่ง");
          }
        } else {
          const cashId = await financeLedgerId(ctx, pays[0]?.financeAccountId, pays[0]?.channel, db, true);
          b.cr(cashId, doc.grandTotal);
        }
        book = "PAYMENTS";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "จ่ายเงินมัดจำ" };
        break;
      }
      case "CREDIT_NOTE_RECEIVED": {
        // รับใบลดหนี้จากผู้ขาย: Dr 2100 เจ้าหนี้ · Cr ต้นทุน/ค่าใช้จ่าย + Cr 1150 (กลับภาษีซื้อ)
        b.dr(await b.id("AP"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        // ACC T1.5 §5: VAT ตามสถานะปัจจุบันของใบเดิม (เคลม 1150 · รอ 1155 · ไม่ขอคืน 6950/6960 หรือต้นทุน) · ไม่อ้างใบเดิม = 1150 (เดิม)
        // audit 1214 FIN (B2 5c) ▸ ใบเดิมเป็นเอกสารซื้อสินทรัพย์ ⇒ ขาต้นทุนลงบัญชีสินทรัพย์ + ปรับทะเบียน (postAssetCreditNote) ◂
        const cnSrc = doc.sourceDocId ? await db.accountDocument.findFirst({ where: { id: doc.sourceDocId, systemId: ctx.systemId }, select: { id: true, docType: true } }) : null;
        if (cnSrc?.docType === "ASSET_PURCHASE") await postAssetCreditNote(ctx, db, b, doc, cnSrc.id, rate, afterDiscount);
        else await adjustPurchaseVat(ctx, db, b, doc, rate, afterDiscount, "CR");
        book = "PURCHASES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "รับใบลดหนี้" };
        break;
      }
      case "DEBIT_NOTE_RECEIVED": {
        // รับใบเพิ่มหนี้จากผู้ขาย: Dr ต้นทุน/ค่าใช้จ่าย + Dr 1150 · Cr 2100 เจ้าหนี้
        await adjustPurchaseVat(ctx, db, b, doc, rate, afterDiscount, "DR");
        b.cr(await b.id("AP"), doc.grandTotal, undefined, doc.contactId ?? undefined); // ACC T4.2 ▸ ผู้ติดต่อบนบรรทัดลูกหนี้/เจ้าหนี้ ◂
        book = "PURCHASES";
        opts = { book, journal: "DOC", date: doc.issueDate, refType: "AccountDocument", refId: docId, event, memo: "รับใบเพิ่มหนี้" };
        break;
      }
      default:
        return { skipped: true, reason: `docType ${doc.docType} ยังไม่รองรับ` };
    }

    const entry = await commitEntry(ctx, opts, b, db);
    return { entryId: entry.id };
  });
}

// ─────────────────── postPayment (รับชำระ IV) ───────────────────

export async function postPayment(
  ctx: GlCtx,
  paymentId: string,
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const p = await db.accountDocumentPayment.findFirst({
      where: { id: paymentId, systemId: ctx.systemId },
      select: {
        id: true,
        documentId: true,
        paidAt: true,
        channel: true,
        financeAccountId: true,
        amount: true,
        whtAmountSatang: true,
        whtBorneSatang: true, // ACC T3.6 ◂
        feeAmount: true,
        voidedAt: true,
        fxGainLoss: true, // ACC T6.5 ◂
        document: { select: { direction: true, contactId: true, projectCode: true, costCentreCode: true } },
      },
    });
    if (!p) throw new Error("ไม่พบรายการชำระ");
    if (p.voidedAt) return { skipped: true };

    const event = "PAYMENT";
    if (await alreadyPosted(ctx, `AccountDocumentPayment#${paymentId}#${event}`, db))
      return { skipped: true };

    const isPayable = p.document?.direction === "IN"; // จ่ายให้ผู้ขาย (ฝั่งเจ้าหนี้)
    const contactId = p.document?.contactId ?? undefined;
    const b = new Book(ctx, db);
    if (p.document) b.docDim = effDim(p.document); // ACC T6.7 ◂
    // ACC T6.5 ▸ กำไร(+)/ขาดทุน(−) จากอัตราแลกเปลี่ยนที่เกิดขึ้นจริง — เงินที่เข้า/ออกจริง = ยอดหนี้ที่ตัด ± ผลต่าง ◂
    const fx = p.fxGainLoss ?? 0;
    const fxLeg = async () => {
      if (fx > 0) b.cr(await b.id("FX_GAIN"), fx, "กำไรจากอัตราแลกเปลี่ยน");
      else if (fx < 0) b.dr(await b.id("FX_LOSS"), -fx, "ขาดทุนจากอัตราแลกเปลี่ยน");
    };

    // ── channel หักมัดจำ/เครดิต (ไม่มีเงินสด) — ledger-M3 ──
    if (p.channel === "DEPOSIT_APPLY") {
      // ลูกค้า: Dr 2110 มัดจำรับ / Cr 1100 AR · ผู้ขาย: Dr 2100 AP / Cr 1130 มัดจำจ่าย
      if (isPayable) {
        b.dr(await b.id("AP"), p.amount, "หักมัดจำจ่าย", contactId);
        b.cr(await b.id("DEPOSIT_PAID"), p.amount, "หักมัดจำจ่าย", contactId);
      } else {
        b.dr(await b.id("DEPOSIT_RECEIVED"), p.amount, "หักมัดจำรับ", contactId);
        b.cr(await b.id("AR"), p.amount, "หักมัดจำรับ", contactId);
      }
    } else if (p.channel === "CREDIT_APPLY") {
      // หักเครดิต (ใบลดหนี้/จ่ายเกิน) กับหนี้อีกใบ — reclass ภายในบัญชีคุมยอด (คงยอด GL, subledger ตาม contact)
      if (isPayable) {
        b.dr(await b.id("AP"), p.amount, "หักเครดิตเจ้าหนี้", contactId);
        b.cr(await b.id("AP"), p.amount, "จากเครดิตคงเหลือ", contactId);
      } else {
        b.dr(await b.id("AR"), p.amount, "จากเครดิตคงเหลือ", contactId);
        b.cr(await b.id("AR"), p.amount, "หักเครดิตลูกหนี้", contactId);
      }
    } else if (p.channel === "BAD_DEBT") {
      // ACC T5.7 (เลน 2) ▸ ตัดหนี้สูญ — ไม่แตะบัญชีรายได้ (NPAEs 18.10 [V]) · ไม่มีเงินเข้า
      //   ① VAT บริการที่ยังพักใน "ภาษีขายยังไม่ถึงกำหนด" (ไม่ได้รับเงิน = ยังไม่ถึงจุดรับผิด) ส่วนของยอดที่ตัด: JV แยกที่อ้าง "ตัวใบ"
      //      (refType AccountDocument · event BADDEBT_VAT:<payment>) ⇒ parkedVatOf/รายงานภาษีขายค้างพักเห็นยอดลดเอง · ยกเลิก = reverseBadDebtVat
      //   ② ส่วนที่เหลือ: ใช้ค่าเผื่อหนี้สงสัยจะสูญคงเหลือ ณ วันที่ตัดก่อน แล้ว Dr หนี้สูญ · Cr ลูกหนี้ (ผู้ติดต่อ) ◂
      if (isPayable) throw new Error("ตัดหนี้สูญได้เฉพาะลูกหนี้ (เอกสารขาย)");
      const [docRow, parked] = await Promise.all([
        db.accountDocument.findFirst({ where: { id: p.documentId, systemId: ctx.systemId }, select: { grandTotal: true, paidTotal: true } }),
        parkedVatOf(ctx, [p.documentId], db as Tx),
      ]);
      const pv = parked.get(p.documentId);
      const left = Math.max(0, pv?.service ?? 0);
      // ใบปิดยอดด้วยรายการนี้ = ปล่อย VAT ที่ยังพักทั้งหมด (กันเศษปัด) · ไม่ปิด = ตามสัดส่วนยอดที่ตัดต่อยอดใบ (เหมือนตอนรับเงิน T1.2)
      const closes = !!docRow && docRow.paidTotal >= docRow.grandTotal;
      const vatShare = Math.min(p.amount, closes ? left : docRow && docRow.grandTotal > 0 ? Math.min(left, Math.round(((pv?.serviceAtIssue ?? 0) * p.amount) / docRow.grandTotal)) : 0);
      if (vatShare > 0 && !(await alreadyPosted(ctx, `AccountDocument#${p.documentId}#BADDEBT_VAT:${p.id}`, db))) {
        const v = new Book(ctx, db);
        v.dr(await v.id("VAT_OUTPUT_UNDUE"), vatShare, "ภาษีขายที่ยังไม่ถึงกำหนดของหนี้ที่ตัด", contactId);
        v.cr(await v.id("AR"), vatShare, "ตัดหนี้สูญ (ส่วนภาษีขายที่ยังไม่ถึงกำหนด)", contactId);
        await commitEntry(ctx, { book: "GENERAL", journal: "ADJUST", date: p.paidAt, refType: "AccountDocument", refId: p.documentId, event: `BADDEBT_VAT:${p.id}`, memo: "ตัดหนี้สูญ — ภาษีขายที่ยังไม่ถึงกำหนด" }, v, db);
      }
      const rest = p.amount - vatShare;
      if (rest > 0) {
        const allowanceId = await b.id("DOUBTFUL_ALLOWANCE");
        // audit 1214 R3 กลาง 5 ▸ ล็อกค่าเผื่อของสมุด (advisory ระดับธุรกรรม) — ตัดหนี้สูญสองรายการพร้อมกันอ่านยอดค่าเผื่อเดียวกันแล้วใช้ซ้ำ ◂
        await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acc-doubtful-allowance:${ctx.systemId}`}))`;
        // ยอดค่าเผื่อ ณ "สิ้นวัน" (เวลาไทย) ของวันที่ตัด — รายการวันเดียวกันนับครบไม่ว่าลงกี่โมง
        const allow = await db.accountJournalLine.aggregate({ where: { systemId: ctx.systemId, accountId: allowanceId, entry: { date: { lt: bkkDayEndExclusive(p.paidAt) } } }, _sum: { debit: true, credit: true } });
        // R3 กลาง 5 ▸ ตัดย้อนวัน: ค่าเผื่อที่รายการวันหลังใช้ไปแล้วห้ามใช้ซ้ำ ⇒ ไม่เกินยอดคงเหลือรวมทุกวันด้วย ◂
        const allowAll = await db.accountJournalLine.aggregate({ where: { systemId: ctx.systemId, accountId: allowanceId }, _sum: { debit: true, credit: true } });
        const allowBal = Math.min((allow._sum.credit ?? 0) - (allow._sum.debit ?? 0), (allowAll._sum.credit ?? 0) - (allowAll._sum.debit ?? 0));
        const useAllow = Math.min(Math.max(0, allowBal), rest);
        if (useAllow > 0) b.dr(allowanceId, useAllow, "ตัดหนี้สูญจากค่าเผื่อ", contactId);
        b.dr(await b.id("BAD_DEBT_EXPENSE"), rest - useAllow, "หนี้สูญ", contactId);
        b.cr(await b.id("AR"), rest, "ตัดหนี้สูญ", contactId);
      } else {
        return { skipped: true };
      }
    } else if (isPayable) {
      // จ่ายชำระเจ้าหนี้: Dr 2100 (amount+WHT) + Dr 6500 fee · Cr เงิน (amount+fee) · Cr 2130 WHT ค้างนำส่ง
      const cashId = await financeLedgerId(ctx, p.financeAccountId, p.channel, db, true);
      b.dr(await b.id("AP"), p.amount + p.whtAmountSatang, "จ่ายชำระ", contactId);
      if (p.feeAmount > 0) b.dr(await b.id("PAYMENT_FEE"), p.feeAmount, "ค่าธรรมเนียม");
      b.cr(cashId, p.amount + p.feeAmount - fx); // ACC T6.5 ▸ จ่ายบาทน้อยกว่าหนี้ = กำไร ◂
      await fxLeg();
      if (p.whtAmountSatang > 0) b.cr(await b.id("WHT_PAYABLE"), p.whtAmountSatang, "ภาษีหัก ณ ที่จ่ายค้างนำส่ง", contactId);
      // ACC T3.6 ▸ ออกภาษีให้: ภาษีที่ร้านออกแทนไม่ตัดหนี้ผู้ขาย — Dr 6970 ภาษีที่ออกแทน / Cr 2130 ค้างนำส่ง (แยกบัญชี: รายจ่ายต้องห้ามหรือไม่ยังไม่ยืนยัน [U]) ◂
      if (p.whtBorneSatang > 0) {
        b.dr(await b.id("WHT_BORNE"), p.whtBorneSatang, "ภาษีหัก ณ ที่จ่ายที่ออกแทนผู้รับ", contactId);
        b.cr(await b.id("WHT_PAYABLE"), p.whtBorneSatang, "ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ออกแทน)", contactId);
      }
    } else {
      // รับชำระลูกหนี้: Dr เงิน (amount−fee) + Dr 1160 WHT + Dr 6500 fee · Cr 1100 AR (amount+WHT)
      const cashId = await financeLedgerId(ctx, p.financeAccountId, p.channel, db);
      b.dr(cashId, p.amount - p.feeAmount + fx); // ACC T6.5 ▸ ได้บาทมากกว่าหนี้ = กำไร ◂
      await fxLeg();
      if (p.whtAmountSatang > 0) b.dr(await b.id("WHT_ASSET"), p.whtAmountSatang, "ภาษีถูกหัก ณ ที่จ่าย", contactId);
      if (p.feeAmount > 0) b.dr(await b.id("PAYMENT_FEE"), p.feeAmount, "ค่าธรรมเนียม");
      b.cr(await b.id("AR"), p.amount + p.whtAmountSatang, "รับชำระ", contactId);
    }

    const entry = await commitEntry(
      ctx,
      {
        book: p.channel === "BAD_DEBT" ? "GENERAL" : isPayable ? "PAYMENTS" : "RECEIPTS", // ACC T5.7 ▸ ตัดหนี้สูญ = สมุดทั่วไป ◂
        journal: p.channel === "BAD_DEBT" ? "ADJUST" : "PAYMENT",
        date: p.paidAt,
        refType: "AccountDocumentPayment",
        refId: paymentId,
        event,
        memo: p.channel === "BAD_DEBT" ? "ตัดหนี้สูญ" : isPayable ? "จ่ายชำระเงิน" : "รับชำระเงิน",
      },
      b,
      db,
    );
    // 🔴 WO 9.2 ข้อ 19 — เขียน entryId กลับที่แถว payment (พบตอน audit 5.5: คอลัมน์นี้เป็น null
    //    ทุกแถวมาตลอด ทั้งที่ schema มีไว้ ⇒ ผู้อ่านทุกคนต้องไล่หา JV จาก refType/refId เอง
    //    เช่น payment-request.ts:612 ที่ต้องเขียนหมายเหตุกำกับไว้ว่า "อย่าใช้ entryId")
    //    เขียนเพิ่มอย่างเดียว (additive) — ไม่มีใครอ่านค่านี้อยู่ ⇒ ไม่กระทบพฤติกรรมเดิม
    //    ⚠️ ไม่ unique: ใบวางบิล/รวมจ่าย 1 entry ผูกได้หลาย payment (Gate B-M4)
    await db.accountDocumentPayment.update({ where: { id: paymentId }, data: { entryId: entry.id } });
    return { entryId: entry.id };
  });
}

// ─────────────────── ACC T2.4 ▸ เงินมัดจำที่ออกใบกำกับแล้ว: คืน / ริบ (ใบลดหนี้ · JV ของตัวใบลดหนี้) ───────────────────
/**
 * คืนเงินมัดจำ (REFUND · ประกาศ VAT ฉ.82 ข้อ 2(2)): Dr 2110 ฐาน + Dr 2200 VAT / Cr เงินตามช่องทางที่รับมัดจำ (สัดส่วนต่อรายการรับ)
 * ริบมัดจำ + ใบลดหนี้ (FORFEIT_CN · ค่าตั้งร้าน [U]): Dr 2110 ฐาน + Dr 2200 VAT / Cr 4900 รายได้อื่น (ค่าเสียหาย ไม่มี VAT — ม.77/2)
 * ริบมัดจำไม่ออกใบลดหนี้ (FORFEIT_KEEP_VAT · ค่าเริ่ม [U]): Dr 2110 ฐาน / Cr 4900 — VAT คงอยู่ใน 2200 (refId = ใบรับมัดจำ · event FORFEIT)
 * ลงวันที่ที่ผู้ใช้เลือก (เดือนภาษีของใบลดหนี้ = เดือนที่ออก ม.82/10) · ด่านงวดปิด/เดือนที่ยื่นแล้วอยู่ใน commitEntry ◂
 */
/** ACC T3 (A3) ▸ event ของ JV ริบ (ไม่ออกใบลดหนี้) รอบนี้ = FORFEIT · หลังรายการริบถูกกลับ n ครั้ง = FORFEIT:R<n> */
async function forfeitEventOf(ctx: GlCtx, depositId: string, db: Db): Promise<string> {
  const rows = await db.accountJournalEntry.findMany({ where: { systemId: ctx.systemId, refType: "AccountDocument", refId: depositId, status: "REVERSED" }, select: { idempotencyKey: true } });
  const pre = forfeitKeyPrefix(depositId);
  const n = rows.filter((r) => r.idempotencyKey === pre || (r.idempotencyKey ?? "").startsWith(`${pre}:R`)).length;
  return n === 0 ? "FORFEIT" : `FORFEIT:R${n}`;
}

export async function postDepositSettlement(
  ctx: GlCtx,
  o: { mode: "REFUND" | "FORFEIT_CN" | "FORFEIT_KEEP_VAT"; refId: string; depositId: string; date: Date; base: number; vat: number; memo: string },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    // ACC T3 (A3) ▸ ริบซ้ำหลังกลับรายการริบครั้งก่อน: คีย์เดิมถูกใช้แล้ว ⇒ เดิม alreadyPosted ข้ามเงียบ (ใบเป็น "ริบแล้ว" แต่ไม่ลงบัญชี)
    //   ⇒ รอบที่ n หลังรายการริบถูกกลับ n ครั้ง ใช้ event "FORFEIT:R<n>" (แบบเดียวกับ depositRepostEvent ของการรับเงินมัดจำ) ◂
    const event = o.mode === "FORFEIT_KEEP_VAT" ? await forfeitEventOf(ctx, o.refId, db) : "ISSUE";
    if (await alreadyPosted(ctx, `AccountDocument#${o.refId}#${event}`, db)) return { skipped: true };
    const b = new Book(ctx, db);
    const gross = o.base + o.vat;
    b.dr(await b.id("DEPOSIT_RECEIVED"), o.base);
    if (o.mode !== "FORFEIT_KEEP_VAT" && o.vat > 0) b.dr(await b.id("VAT_OUTPUT"), o.vat);
    if (o.mode === "REFUND") {
      const pays = await db.accountDocumentPayment.findMany({
        where: { documentId: o.depositId, systemId: ctx.systemId, voidedAt: null },
        orderBy: [{ paidAt: "asc" }, { id: "asc" }],
        select: { financeAccountId: true, channel: true, amount: true },
      });
      if (pays.length === 0) {
        b.cr(await b.id("CASH"), gross);
      } else {
        const parts = splitByWeight(gross, pays.map((p) => p.amount));
        // เช็คที่รับมา = เงินเข้าธนาคารแล้วตอนคืน ⇒ คืนจากบัญชีธนาคาร (ไม่ใช่เช็ครอเรียกเก็บ)
        for (let i = 0; i < pays.length; i++) if ((parts[i] ?? 0) > 0) b.cr(await financeLedgerId(ctx, pays[i]!.financeAccountId, pays[i]!.channel === "CHEQUE" ? "TRANSFER" : pays[i]!.channel, db), parts[i]!);
      }
    } else {
      b.cr(await b.id("ASSET_DISPOSAL_GAIN"), o.mode === "FORFEIT_CN" ? gross : o.base);
    }
    const entry = await commitEntry(
      ctx,
      { book: o.mode === "FORFEIT_KEEP_VAT" ? "GENERAL" : "SALES", journal: o.mode === "FORFEIT_KEEP_VAT" ? "ADJUST" : "DOC", date: o.date, refType: "AccountDocument", refId: o.refId, event, memo: o.memo },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postTaxInvoice (ออกใบกำกับ → ย้าย VAT รอ → 2200) ───────────────────

export async function postTaxInvoice(
  ctx: GlCtx,
  taxInvoiceDocId: string,
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const doc = await db.accountDocument.findFirst({
      where: { id: taxInvoiceDocId, systemId: ctx.systemId },
      select: { id: true, vatAmount: true, vatTiming: true, taxPointBasis: true, issueDate: true, sourceDocId: true, projectCode: true, costCentreCode: true }, // ACC T6.7 ◂
    });
    if (!doc) throw new Error("ไม่พบใบกำกับภาษี");
    if (doc.vatAmount <= 0) return { skipped: true }; // ไม่มี VAT ให้ย้าย

    // F-01: ใบกำกับที่ออกจากใบเสร็จขายสด/ใบรับมัดจำ → VAT ลง 2200 ไปแล้วตอนรับเงิน
    //        ไม่มีอะไรพักใน 2205/2210 → ห้ามย้ายซ้ำ (นับ VAT ขายเกิน)
    if (doc.sourceDocId) {
      const src = await db.accountDocument.findFirst({
        where: { id: doc.sourceDocId, systemId: ctx.systemId },
        select: { docType: true },
      });
      if (src && (src.docType === "RECEIPT" || src.docType === "DEPOSIT_RECEIPT"))
        return { skipped: true };
    }

    const event = "TAX_INVOICE";
    if (await alreadyPosted(ctx, `AccountDocument#${taxInvoiceDocId}#${event}`, db))
      return { skipped: true };

    // QC5-A2: เดือนภาษี = จุดออกใบกำกับ → ย้าย VAT รอ (2205 goods / 2210 service) เข้า 2200
    const timing = doc.taxPointBasis ?? doc.vatTiming;
    const parkedKey = timing === "ON_PAYMENT" ? "VAT_OUTPUT_UNDUE" : "VAT_OUTPUT_PENDING_INVOICE";
    const b = new Book(ctx, db);
    b.docDim = effDim(doc); // ACC T6.7 ▸ ใบกำกับได้มิติของเอกสาร ◂
    // ACC T1.2 ▸ ใบกำกับของใบแจ้งหนี้: ปล่อยจากบัญชีพักตามชนิดบรรทัดของใบกำกับ (สินค้า 2205 · บริการ 2210)
    //   ใบที่ครอบทั้งสองชนิด = แบ่งตามยอดที่ยังพักของใบแจ้งหนี้ (ตรงยอดพอดี = ปล่อยหมดทั้งคู่) ◂
    const rel = await releaseSplitFor(ctx, db, doc, timing);
    if (rel) {
      b.dr(await b.id("VAT_OUTPUT_PENDING_INVOICE"), rel.goods);
      b.dr(await b.id("VAT_OUTPUT_UNDUE"), rel.service);
    } else {
      b.dr(await b.id(parkedKey), doc.vatAmount);
    }
    b.cr(await b.id("VAT_OUTPUT"), doc.vatAmount);

    const entry = await commitEntry(
      ctx,
      {
        book: "SALES",
        journal: "ADJUST",
        date: doc.issueDate,
        refType: "AccountDocument",
        refId: taxInvoiceDocId,
        event,
        memo: "ออกใบกำกับภาษี — รับรู้ภาษีขาย",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

/** ACC T1.2 ▸ ยอดปล่อยต่อชนิดของใบกำกับที่อ้างใบแจ้งหนี้ · null = ไม่ใช่ใบกำกับของใบแจ้งหนี้ (ใช้กติกาเดิม) */
async function releaseSplitFor(
  ctx: GlCtx,
  db: Db,
  ti: { id: string; vatAmount: number; sourceDocId: string | null },
  timing: string,
): Promise<KindSplit | null> {
  if (!ti.sourceDocId) return null;
  const src = await db.accountDocument.findFirst({ where: { id: ti.sourceDocId, systemId: ctx.systemId }, select: { docType: true } });
  if (src?.docType !== "INVOICE") return null;
  const lines = await db.accountDocumentLine.findMany({ where: { documentId: ti.id, systemId: ctx.systemId }, select: { lineKind: true } });
  const kinds = new Set<LineKind>(lines.map((l) => (l.lineKind === "GOODS" || l.lineKind === "SERVICE" ? l.lineKind : kindFromTiming(timing))));
  if (kinds.size === 0) kinds.add(kindFromTiming(timing));
  if (kinds.size === 1) return kinds.has("GOODS") ? { goods: ti.vatAmount, service: 0 } : { goods: 0, service: ti.vatAmount };
  const p = (await parkedVatOf(ctx, [ti.sourceDocId], db as Tx)).get(ti.sourceDocId)!;
  const g = Math.max(0, p.goods);
  const sv = Math.max(0, p.service);
  if (g + sv === ti.vatAmount) return { goods: g, service: sv };
  return splitByKind(ti.vatAmount, { goods: g, service: sv }, kindFromTiming(timing));
}

/**
 * WO 1.5 — รายการ JV (พร้อมบรรทัด Dr/Cr + ชื่อบัญชี) ของ "เอกสารเดียว" (หน้าเอกสาร V2 แท็บ "บัญชี")
 * รวมทั้ง entry ที่ผูกกับตัวเอกสารเอง (AccountDocument) และ entry ของการชำระเงินแต่ละครั้ง
 * (AccountDocumentPayment) — ไม่กรอง status เพื่อให้เห็น entry ที่ถูกกลับรายการ (REVERSED) ด้วย
 */
export async function listJournalEntriesForDocument(
  systemId: string,
  docId: string,
  paymentIds: string[],
) {
  return prisma.accountJournalEntry.findMany({
    where: {
      systemId,
      OR: [
        { refType: "AccountDocument", refId: docId },
        { refType: "AccountDocumentPayment", refId: { in: paymentIds.length ? paymentIds : ["__none__"] } },
      ],
    },
    include: { lines: { include: { account: true }, orderBy: { id: "asc" } } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
  });
}

// ─────────────────── reverseFor (VOID → กลับรายการทุก entry ของต้นทาง) ───────────────────

export async function reverseFor(
  ctx: GlCtx,
  refType: string,
  refId: string,
  reason: string,
  tx?: Tx,
): Promise<{ entryId: string }[]> {
  return withTx(tx, async (db) => {
    // 🐞 WO 4.2 — **ห้ามกลับรายการของรายการที่เป็น "การกลับรายการ" อยู่แล้ว**
    //   entry ที่ reverseFor สร้างขึ้น ใช้ refType/refId เดียวกับต้นฉบับ และสถานะเป็น POSTED
    //   ⇒ ถ้าเรียก reverseFor ซ้ำ (event void ถูก drain 2 รอบ / retry หลัง webhook ล้ม / lease หมดอายุ)
    //     รอบที่สองจะไปกลับรายการ "ตัวกลับรายการ" = โพสต์รายได้กลับเข้ามาใหม่เงียบ ๆ (เจอจริงด้วยข้อสอบ PL6.9)
    //   ตัวกรอง `reversalOfId: null` ทำให้เรียกซ้ำกี่ครั้งก็ได้ผลเท่าเดิม (ต้นฉบับถูกกลับไปแล้ว = REVERSED)
    const entries = await db.accountJournalEntry.findMany({
      where: { systemId: ctx.systemId, refType, refId, status: "POSTED", reversalOfId: null },
      include: { lines: true },
    });
    const out: { entryId: string }[] = [];
    // Gate C ledger-M10: void งวดปิด → reversal ลงงวดเปิดถัดไป (memo คงเหตุผลเดิม)
    // audit 1214 (ค้าง inputvat G2) ▸ "วันนี้" ของใบกลับรายการ = นาฬิกาบัญชี (accountNow) — เดิมเวลาเครื่อง ⇒ ใบกลับตกเดือนต่างจากใบที่บันทึกคู่กัน
    //   (รับใบกำกับ/ยกเลิกในวันเดียวกันได้คนละเดือนภาษีเมื่อตรึงนาฬิกา) · R2 ต่ำ: ตรวจวันที่ล็อกข้อมูลด้วย (เดิมข้าม) ◂
    const date = await resolveOpenDate(ctx, accountNow(), db);
    if (entries.length) await assertNotLockedGl(ctx, date, db);

    for (const e of entries) {
      const idempotencyKey = `${refType}#${refId}#REVERSAL:${e.id}`;
      const existing = await db.accountJournalEntry.findFirst({
        where: { systemId: ctx.systemId, idempotencyKey },
        select: { id: true },
      });
      if (existing) {
        out.push({ entryId: existing.id });
        continue;
      }

      const { periodKey } = bkkPeriod(date);
      await assertPeriodOpen(ctx, periodKey, db);
      const docNo = await allocateJournalNo(ctx, e.book, date, db as Tx);

      const rev = await db.accountJournalEntry.create({
        data: {
          tenantId: ctx.tenantId,
          systemId: ctx.systemId,
          docNo,
          book: e.book, // เล่มเดิม
          journal: "REVERSAL",
          date,
          periodKey,
          refType,
          refId,
          memo: `กลับรายการ: ${reason}`,
          source: "AUTO",
          reversalOfId: e.id,
          idempotencyKey,
          lines: {
            create: e.lines.map((l) => ({
              tenantId: ctx.tenantId,
              systemId: ctx.systemId,
              accountId: l.accountId,
              debit: l.credit, // สลับ dr/cr
              credit: l.debit,
              contactId: l.contactId,
              note: l.note,
              projectCode: l.projectCode, // ACC T6.7 ▸ กลับรายการได้มิติเดิม ◂
              costCentreCode: l.costCentreCode,
            })),
          },
        },
        select: { id: true },
      });
      await db.accountJournalEntry.update({ where: { id: e.id }, data: { status: "REVERSED" } });
      out.push({ entryId: rev.id });
    }
    return out;
  });
}

// ─────────────────── reverseEntry (กลับ 1 entry ตาม id — WO Wave2-K) ───────────────────

/**
 * กลับรายการ JV entry เดียวตาม id (immutable — สร้าง entry ตรงข้าม + mark REVERSED)
 * ใช้เมื่อ caller ถือ entryId ตรง ๆ (เช่น HrPayrollRun.journalEntryId) แทนการค้นด้วย refType/refId
 * mirror logic ของ reverseFor: สลับ dr/cr · idempotencyKey ต่อ entry (กลับซ้ำไม่เบิ้ล) · งวดปิด→เลื่อนงวดเปิด
 * ⚠️ ไม่แตะ entry เดิม (immutable ledger) — trial balance คงสมดุล (reversal สลับ dr/cr = สมดุลในตัว)
 */
export async function reverseEntry(
  ctx: GlCtx,
  entryId: string,
  reason: string,
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const e = await db.accountJournalEntry.findFirst({
      where: { id: entryId, systemId: ctx.systemId },
      include: { lines: true },
    });
    if (!e) throw new Error("ไม่พบรายการบัญชีที่จะกลับ");

    const idempotencyKey = `${e.refType}#${e.refId}#REVERSAL:${e.id}`;
    const existing = await db.accountJournalEntry.findFirst({
      where: { systemId: ctx.systemId, idempotencyKey },
      select: { id: true },
    });
    if (existing) return { entryId: existing.id };
    // entry ถูกกลับไปแล้ว (มี reversal อื่นชี้มา) หรือไม่ได้อยู่สถานะ POSTED → ไม่กลับซ้ำ
    if (e.status !== "POSTED") {
      const rev = await db.accountJournalEntry.findFirst({
        where: { systemId: ctx.systemId, reversalOfId: e.id },
        select: { id: true },
      });
      return rev ? { entryId: rev.id } : { skipped: true };
    }

    // Gate C ledger-M10: ถ้างวดของ entry เดิมปิดแล้ว → reversal ลงงวดเปิดถัดไป
    const date = await resolveOpenDate(ctx, accountNow(), db); // audit 1214 ▸ นาฬิกาบัญชี (ดู reverseFor) ◂
    await assertNotLockedGl(ctx, date, db); // audit 1214 R2 ต่ำ ▸ ใบกลับรายการเคารพวันที่ล็อกข้อมูล ◂
    const { periodKey } = bkkPeriod(date);
    await assertPeriodOpen(ctx, periodKey, db);
    const docNo = await allocateJournalNo(ctx, e.book, date, db as Tx);

    const created = await db.accountJournalEntry.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        docNo,
        book: e.book, // เล่มเดิม
        journal: "REVERSAL",
        date,
        periodKey,
        refType: e.refType,
        refId: e.refId,
        memo: `กลับรายการ: ${reason}`,
        source: "AUTO",
        reversalOfId: e.id,
        idempotencyKey,
        lines: {
          create: e.lines.map((l) => ({
            tenantId: ctx.tenantId,
            systemId: ctx.systemId,
            accountId: l.accountId,
            debit: l.credit, // สลับ dr/cr
            credit: l.debit,
            contactId: l.contactId,
            note: l.note,
            projectCode: l.projectCode, // ACC T6.7 ◂
            costCentreCode: l.costCentreCode,
          })),
        },
      },
      select: { id: true },
    });
    await db.accountJournalEntry.update({ where: { id: e.id }, data: { status: "REVERSED" } });
    // ACC T3 (A2/A3) ▸ กลับรายการ "ริบมัดจำ (ไม่ออกใบลดหนี้)" = ใบรับมัดจำกลับมาหักต่อ/คืน/ริบใหม่ได้ + ป้ายสถานะตามจริง ◂
    if (e.refType === "AccountDocument" && e.refId && e.idempotencyKey && (e.idempotencyKey === forfeitKeyPrefix(e.refId) || e.idempotencyKey.startsWith(`${forfeitKeyPrefix(e.refId)}:R`))) {
      await recomputeDepositOutcomeInTx(db as Tx, ctx.systemId, e.refId);
      await db.accountDocument.updateMany({ where: { id: e.refId, systemId: ctx.systemId, docType: "DEPOSIT_RECEIPT", status: "DEDUCTED" }, data: { status: "AWAITING_DEDUCT" } });
    }
    return { entryId: created.id };
  });
}

// ─────────────────── postManualJV (JV มือ — ADJUST) ───────────────────

/**
 * บันทึกบัญชีด้วยมือ (JV) — Σdebit ต้องเท่ากับ Σcredit (โยน error ถ้าไม่)
 * journal = ADJUST · source = MANUAL · เล่มเริ่มต้น GENERAL
 * account.journal.adjust (OWNER) — assert ที่ชั้น action
 */
export async function postManualJV(
  ctx: GlCtx,
  input: {
    date: Date;
    memo?: string;
    book?: AccountJournalBook;
    postedById?: string;
    lines: { accountId: string; debit: number; credit: number; contactId?: string; note?: string; projectCode?: string | null; costCentreCode?: string | null }[];
    /** T5-A (strict proof): ผูกที่มาตั้งแต่ตอนสร้าง (คีย์ = `${refType}#${refId}#${event}`) — แทนการแก้ refType/refId หลังลงบัญชี (ด่านฐานข้อมูลปฏิเสธ) */
    ref?: { refType: string; refId: string; event: string };
  },
  tx?: Tx,
): Promise<{ entryId: string }> {
  return withTx(tx, async (db) => {
    const lines = input.lines.filter((l) => (l.debit ?? 0) !== 0 || (l.credit ?? 0) !== 0);
    if (lines.length < 2) throw new Error("JV ต้องมีอย่างน้อย 2 บรรทัด");
    let dr = 0;
    let cr = 0;
    for (const l of lines) {
      if (l.debit < 0 || l.credit < 0) throw new Error("บรรทัด JV ติดลบไม่ได้");
      if (l.debit > 0 && l.credit > 0) throw new Error("บรรทัด JV ลง debit และ credit พร้อมกันไม่ได้");
      dr += l.debit;
      cr += l.credit;
    }
    if (dr !== cr) throw new Error(jvUnbalancedMessage(dr, cr));

    const b = new Book(ctx, db);
    for (const l of lines) {
      const dim = l.projectCode || l.costCentreCode ? { projectCode: l.projectCode ?? null, costCentreCode: l.costCentreCode ?? null } : undefined; // ACC T6.7 ◂
      if (l.debit > 0) b.dr(l.accountId, l.debit, l.note, l.contactId, dim);
      if (l.credit > 0) b.cr(l.accountId, l.credit, l.note, l.contactId, dim);
    }

    // refId unique ต่อ JV (idempotencyKey กันโพสต์ซ้ำจาก retry)
    const refId = randomUUID();
    const entry = await commitEntry(
      ctx,
      {
        book: input.book ?? "GENERAL",
        journal: "ADJUST",
        date: input.date,
        refType: input.ref?.refType ?? "AccountManualJV",
        refId: input.ref?.refId ?? refId,
        event: input.ref?.event ?? "MANUAL",
        memo: input.memo ?? "บันทึกบัญชีด้วยมือ",
        source: "MANUAL",
        postedById: input.postedById,
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postInventoryGl (perpetual inventory — WO Inventory→Account) ───────────────────

/**
 * โพสต์ต้นทุนสต็อกอัตโนมัติจาก InvMovement (perpetual inventory)
 * caller = inventory (ผ่าน account facade เท่านั้น — chokepoint inventory→account · F2.2)
 * บรรทัดเดียวคู่ Dr/Cr เท่ากันเป๊ะ (สมดุลในตัว) · value = |qtyDelta| × costSatang (valuation source เดียว)
 * เลือกบัญชี Dr/Cr ตามชนิด movement (caller ส่ง code มาตรง ๆ — resolve by code เหมือน postPayrollJV)
 * idempotent ต่อ (InvMovement, movementId, event) → รับ/ตัดซ้ำ key เดิม ไม่โพสต์ GL เบิ้ล
 * ensureAccounting ก่อน (seed ผัง + งวดปัจจุบัน OPEN) — ถ้าไม่มีระบบ ACCOUNT caller ข้ามก่อนถึงตรงนี้
 */
export async function postInventoryGl(
  ctx: GlCtx,
  o: {
    movementId: string;
    event: "RECEIVE" | "CONSUME";
    date: Date;
    drCode: string;
    crCode: string;
    amountSatang: number;
    memo?: string;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    if (o.amountSatang <= 0) return { skipped: true }; // มูลค่า 0 → ไม่มีอะไรให้ลง
    if (await alreadyPosted(ctx, `InvMovement#${o.movementId}#${o.event}`, db)) return { skipped: true };

    await ensureAccounting(ctx, db as Tx);
    const codes = [o.drCode, o.crCode];
    const ledgers = await db.accountLedger.findMany({
      where: { systemId: ctx.systemId, code: { in: codes } },
      select: { id: true, code: true },
    });
    const idByCode = new Map(ledgers.map((l) => [l.code, l.id]));
    const acctId = (code: string): string => {
      const id = idByCode.get(code);
      if (!id) throw new Error(`ไม่พบบัญชี ${code} ในผังบัญชี`);
      return id;
    };

    const b = new Book(ctx, db);
    b.dr(acctId(o.drCode), o.amountSatang);
    b.cr(acctId(o.crCode), o.amountSatang);

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "ADJUST",
        date: o.date,
        refType: "InvMovement",
        refId: o.movementId,
        event: o.event,
        memo: o.memo ?? "ต้นทุนสินค้าคงเหลือ (perpetual)",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postStockDocument (V2 · WO 4.3 §8.4) ───────────────────

/**
 * โพสต์บัญชีของเอกสารปรับปรุงสต็อก/ต้นทุน — ใบเบิก PRR · ใบส่งคืน RPR · ใบปรับต้นทุน CA
 *
 * ต่างจาก `postDocument` ตรงที่ยอดไม่ได้มาจาก subTotal/VAT ของเอกสาร แต่มาจาก **ต้นทุนจริง**
 * ที่โมดูลคลังคืนมาตอนตัด/คืนของ (`InvMovement.costSatang`) ⇒ ผู้เรียกส่ง `amountSatang` มาเอง
 *
 * บัญชี: ระบุเป็น "รหัสบัญชี" (`drCode`/`crCode`) ได้ตรง ๆ — ผู้ใช้เลือกบัญชี Dr เองในฟอร์ม (§8.4)
 *        ไม่ระบุ = ถอยไปใช้ mapping key (`drKey`/`crKey`) ตามปกติ
 * idempotent ต่อ (docId, event) · กลับรายการด้วย `reverseFor("AccountDocument", docId)` เหมือนเอกสารอื่น
 */
export async function postStockDocument(
  ctx: GlCtx,
  o: {
    docId: string;
    event: string; // "ISSUE" | "RETURN" | "COST_ADJUST" | "OPENING"
    date: Date;
    amountSatang: number; // > 0 เสมอ (ทิศทางกำหนดด้วย dr/cr)
    drCode?: string | null;
    crCode?: string | null;
    drKey?: string;
    crKey?: string;
    memo?: string;
    journal?: AccountJournalType;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true; reason: string }> {
  return withTx(tx, async (db) => {
    if (o.amountSatang <= 0) return { skipped: true, reason: "มูลค่า 0 — ไม่มีอะไรให้ลงบัญชี" };
    if (await alreadyPosted(ctx, `AccountDocument#${o.docId}#${o.event}`, db))
      return { skipped: true, reason: "โพสต์แล้ว (idempotent)" };

    await ensureAccounting(ctx, db as Tx);
    const b = new Book(ctx, db);
    const idOf = async (code: string | null | undefined, key: string): Promise<string> => {
      const c = (code ?? "").trim();
      if (c) {
        const led = await db.accountLedger.findFirst({
          where: { systemId: ctx.systemId, code: c, archivedAt: null },
          select: { id: true },
        });
        if (led) return led.id;
        // บัญชีที่ผู้ใช้เลือกหายไป (ถูกปิด/ลบ) — อย่าเงียบ ให้ลง key ปริยายแล้วตั้งธงให้คนมาตรวจ
        b.needsReview = true;
      }
      return b.id(key);
    };
    const drId = await idOf(o.drCode, o.drKey ?? "GOODS_ISSUE_EXPENSE");
    const crId = await idOf(o.crCode, o.crKey ?? "INVENTORY");
    b.dr(drId, o.amountSatang);
    b.cr(crId, o.amountSatang);

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: o.journal ?? "ADJUST",
        date: o.date,
        refType: "AccountDocument",
        refId: o.docId,
        event: o.event,
        memo: o.memo ?? "ปรับปรุงสินค้าคงเหลือ",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postChequeEntry (ทะเบียนเช็ค — R-B/M7) ───────────────────

/**
 * โพสต์ entry ของทะเบียนเช็ค — refType="AccountCheque" refId=chequeId event=REGISTER/CLEAR/BOUNCE/VOID
 * idempotent ต่อ (chequeId, event) + reverseFor("AccountCheque", chequeId) ได้ (แทน postManualJV+randomUUID)
 * บรรทัด AR/AP ใส่ contactId → subledger รายคู่ค้าตรง (M8)
 */
export async function postChequeEntry(
  ctx: GlCtx,
  o: {
    chequeId: string;
    // CRM C5.4-C round 11 · R10-5: RECEIPT_VOID = ยกเลิกใบเสร็จขายสดหลังเช็คเด้ง · round 12 · R11-3: PAYMENT_VOID:<paymentId> = ถอยงวดที่เช็คเคลียร์แล้ว
    event: "REGISTER" | "CLEAR" | "BOUNCE" | "VOID" | "RECEIPT_VOID" | `PAYMENT_VOID:${string}`;
    book: AccountJournalBook;
    date: Date;
    memo?: string;
    lines: { accountId: string; debit: number; credit: number; contactId?: string | null; note?: string }[];
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    if (await alreadyPosted(ctx, `AccountCheque#${o.chequeId}#${o.event}`, db)) return { skipped: true };
    const b = new Book(ctx, db);
    for (const l of o.lines) {
      if (l.debit > 0) b.dr(l.accountId, l.debit, l.note, l.contactId ?? undefined);
      if (l.credit > 0) b.cr(l.accountId, l.credit, l.note, l.contactId ?? undefined);
    }
    const entry = await commitEntry(
      ctx,
      { book: o.book, journal: "DOC", date: o.date, refType: "AccountCheque", refId: o.chequeId, event: o.event, memo: o.memo },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postDepreciation (ค่าเสื่อมรายเดือน) ───────────────────

/**
 * ลงค่าเสื่อม 1 งวด: Dr 6800 ค่าเสื่อม / Cr 16x9 ค่าเสื่อมสะสม
 * journal = DEPRECIATION · idempotent ต่อ (assetId, periodKey)
 * date = วันสุดท้ายของงวด (ให้ตกเดือนที่ถูกต้อง) · asset.ts เป็นผู้เรียก + ถือ AccountDepreciation row
 */
export async function postDepreciation(
  ctx: GlCtx,
  input: {
    assetId: string;
    periodKey: string;
    amount: number;
    expenseAccountId: string;
    accumAccountId: string;
  },
  tx?: Tx,
): Promise<{ entryId: string }> {
  return withTx(tx, async (db) => {
    const refId = `${input.assetId}:${input.periodKey}`;
    // audit 1214 R9 ▸ งวดที่เคยลงแล้วถูกกลับรายการ (ถอยค่าเสื่อมที่สมุดรายวัน) ⇒ คิดใหม่ได้ด้วยคีย์รอบใหม่ (DEPRECIATION:R<n>)
    //   — เดิมคีย์เดิมถูกใช้แล้ว = คืนใบที่กลับแล้ว (ทะเบียนบอกคิดแล้วแต่ GL ไม่มี) · ใบที่ยังมีผล = คืนใบนั้น (idempotent เหมือนเดิม) ◂
    const prior = await db.accountJournalEntry.findMany({
      where: { systemId: ctx.systemId, refType: "AccountDepreciation", refId, reversalOfId: null },
      select: { id: true, status: true },
    });
    const live = prior.find((p) => p.status === "POSTED");
    if (live) return { entryId: live.id };
    const depEvent = prior.length === 0 ? "DEPRECIATION" : `DEPRECIATION:R${prior.length}`;
    if (input.amount <= 0) throw new Error("ยอดค่าเสื่อมต้อง > 0");

    // วันสุดท้ายของงวด = (วันแรกเดือนถัดไป − 1 วัน)
    const nextFirst = firstDayNextMonth(input.periodKey);
    const date = new Date(nextFirst.getTime() - 24 * 60 * 60 * 1000);

    const b = new Book(ctx, db);
    b.dr(input.expenseAccountId, input.amount, "ค่าเสื่อมราคา");
    b.cr(input.accumAccountId, input.amount, "ค่าเสื่อมราคาสะสม");

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "DEPRECIATION",
        date,
        refType: "AccountDepreciation",
        refId,
        event: depEvent,
        memo: `ค่าเสื่อมราคางวด ${input.periodKey}`,
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postOpening (ยอดยกมา + บัญชีคู่ 3999) ───────────────────

/**
 * ยอดยกมา (Gate C ledger-M6): Dr/Cr ตาม lines · เศษที่ไม่สมดุล balance ด้วย 3999
 * journal = OPENING · idempotent ต่องวดของ date (1 งวด = 1 ชุดยอดยกมา)
 */
export async function postOpening(
  ctx: GlCtx,
  input: { date: Date; lines: { accountId: string; debit: number; credit: number }[] },
  tx?: Tx,
): Promise<{ entryId: string }> {
  return withTx(tx, async (db) => {
    const lines = input.lines.filter((l) => (l.debit ?? 0) !== 0 || (l.credit ?? 0) !== 0);
    if (lines.length === 0) throw new Error("ไม่มีบรรทัดยอดยกมา");

    const { periodKey: openPeriod } = bkkPeriod(input.date);
    if (await alreadyPosted(ctx, `AccountOpening#${openPeriod}#OPENING`, db))
      throw new Error(`มียอดยกมาของงวด ${openPeriod} แล้ว — ถ้าต้องแก้ ให้กลับรายการก่อน`);

    const b = new Book(ctx, db);
    let dr = 0;
    let cr = 0;
    for (const l of lines) {
      if (l.debit < 0 || l.credit < 0) throw new Error("บรรทัดยอดยกมาติดลบไม่ได้");
      b.dr(l.accountId, l.debit, "ยอดยกมา");
      b.cr(l.accountId, l.credit, "ยอดยกมา");
      dr += l.debit;
      cr += l.credit;
    }
    // บัญชีคู่ balance ด้วย 3999 (residual > 0 = debit เกิน → Cr 3999)
    const residual = dr - cr;
    if (residual !== 0) {
      const openId = await b.id("OPENING_BALANCE");
      if (residual > 0) b.cr(openId, residual, "บัญชีคู่เปิดบัญชี");
      else b.dr(openId, -residual, "บัญชีคู่เปิดบัญชี");
    }

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "OPENING",
        date: input.date,
        refType: "AccountOpening",
        refId: openPeriod,
        event: "OPENING",
        memo: `ยอดยกมา ${openPeriod}`,
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postFinanceOpening (WO 5.1 · §10.1 modal "ยอดยกมาหลายรายการ") ───────────────────

/**
 * ยอดยกมา "ต่อรายการ" ของช่องทางการเงิน (ต่างจาก `postOpening` ที่ idempotent ต่อ "งวดทั้งระบบ" —
 * ถ้าใช้ `postOpening` กับหลายช่องทาง/หลายรายการในเดือนเดียวกันจะชนกันเอง)
 * idempotent ต่อ (financeId, seq, version) — แก้ไขรายการ = caller ต้อง bump `version` เอง
 * แล้วเรียกด้วย version ใหม่ (ห้ามใช้ version เดิมซ้ำ เพราะ `alreadyPosted` เช็คแค่ "มีแถวไหม" ไม่สนสถานะ)
 * amountSatang บวก = เงินเข้าช่องทาง (Dr ช่องทาง / Cr 3999) · ติดลบ = ปรับลด (Dr 3999 / Cr ช่องทาง)
 */
export async function postFinanceOpening(
  ctx: GlCtx,
  o: {
    financeId: string;
    seq: number;
    version: number;
    accountId: string; // AccountFinance.ledgerAccountId
    date: Date;
    amountSatang: number;
    memo?: string;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    if (o.amountSatang === 0) return { skipped: true };
    const refId = `${o.financeId}:${o.seq}:v${o.version}`;
    if (await alreadyPosted(ctx, `AccountFinanceOpening#${refId}#OPEN`, db)) return { skipped: true };

    await ensureAccounting(ctx, db as Tx);
    const b = new Book(ctx, db);
    const counterId = await b.id("OPENING_BALANCE");
    const amt = Math.abs(o.amountSatang);
    if (o.amountSatang > 0) {
      b.dr(o.accountId, amt, "ยอดยกมา");
      b.cr(counterId, amt, "บัญชีคู่เปิดบัญชี");
    } else {
      b.cr(o.accountId, amt, "ยอดยกมา (ปรับลด)");
      b.dr(counterId, amt, "บัญชีคู่เปิดบัญชี");
    }

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "OPENING",
        date: o.date,
        refType: "AccountFinanceOpening",
        refId,
        event: "OPEN",
        memo: o.memo ?? "ยอดยกมาช่องทางการเงิน",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── postFinanceTransfer (WO 5.1 · §10.1 เมนู ⋮ "โอน") ───────────────────

/**
 * โอนเงินระหว่างช่องทาง — idempotent ต่อ transferId ที่ caller เป็นคนกำหนด (กันโพสต์ JV ซ้ำเมื่อ
 * request ซ้ำ — ต่างจาก `postManualJV` เดิมที่สุ่ม refId ใหม่ทุกครั้ง)
 * Dr ปลายทาง / Cr ต้นทาง เสมอ (amountSatang > 0)
 */
export async function postFinanceTransfer(
  ctx: GlCtx,
  o: {
    transferId: string;
    fromLedgerId: string;
    toLedgerId: string;
    amountSatang: number;
    date: Date;
    memo?: string;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    if (o.amountSatang <= 0) return { skipped: true };
    if (await alreadyPosted(ctx, `AccountFinanceTransfer#${o.transferId}#TRANSFER`, db)) return { skipped: true };

    await ensureAccounting(ctx, db as Tx);
    const b = new Book(ctx, db);
    b.dr(o.toLedgerId, o.amountSatang, "โอนเข้า");
    b.cr(o.fromLedgerId, o.amountSatang, "โอนออก");

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "ADJUST",
        date: o.date,
        refType: "AccountFinanceTransfer",
        refId: o.transferId,
        event: "TRANSFER",
        memo: o.memo ?? "โอนระหว่างช่องทางการเงิน",
        source: "MANUAL",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

/**
 * V2 (WO 5.3 · §10.2 · g10) — "สร้างรายการจากแถว statement" (ค่าธรรมเนียมธนาคาร / ดอกเบี้ยรับ / อื่น ๆ)
 * ค่าธรรมเนียม (เงินออก): Dr ค่าธรรมเนียมธนาคาร (6510) / Cr บัญชีเงินของช่องทาง
 * ดอกเบี้ยรับ (เงินเข้า): Dr บัญชีเงินของช่องทาง / Cr ดอกเบี้ยรับ (4910)
 * idempotent ต่อ "แถว statement" — กดซ้ำ/retry ไม่โพสต์ JV เบิ้ล (key = AccountBankStatementLine#<id>#RECONCILE)
 * caller = reconcile.ts เท่านั้น (ห้ามโพสต์เองนอก gl.ts — กติกาเจ้าของไฟล์)
 */
export async function postBankReconcileEntry(
  ctx: GlCtx,
  o: {
    statementLineId: string;
    /** บัญชี GL ของช่องทางการเงิน (AccountFinance.ledgerAccountId) */
    financeLedgerId: string;
    /** บัญชีคู่ (6510 ค่าธรรมเนียม · 4910 ดอกเบี้ยรับ · หรือบัญชีที่ผู้ใช้เลือก) */
    counterLedgerId: string;
    /** + = เงินเข้าช่องทาง (Dr เงิน) · − = เงินออกจากช่องทาง (Cr เงิน) */
    amountSatang: number;
    date: Date;
    memo?: string;
    note?: string;
    postedById?: string;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const amount = Math.abs(Math.round(o.amountSatang));
    if (amount === 0) return { skipped: true };
    if (o.financeLedgerId === o.counterLedgerId) throw new Error("บัญชีคู่ต้องไม่ใช่บัญชีเงินของช่องทางเดียวกัน");
    const event = "RECONCILE";
    if (await alreadyPosted(ctx, `AccountBankStatementLine#${o.statementLineId}#${event}`, db)) return { skipped: true };

    await ensureAccounting(ctx, db as Tx);
    const b = new Book(ctx, db);
    if (o.amountSatang > 0) {
      b.dr(o.financeLedgerId, amount, o.note);
      b.cr(o.counterLedgerId, amount, o.note);
    } else {
      b.dr(o.counterLedgerId, amount, o.note);
      b.cr(o.financeLedgerId, amount, o.note);
    }

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "ADJUST",
        date: o.date,
        refType: "AccountBankStatementLine",
        refId: o.statementLineId,
        event,
        memo: o.memo ?? "รายการจากรายการเดินบัญชีธนาคาร",
        source: "MANUAL",
        postedById: o.postedById,
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── ปิด/เปิดงวด ───────────────────

/**
 * ปิดงวด (Gate C): pre-close = suspense 9999 สะสม (ถึงสิ้นงวด) = 0 + ไม่มี entry needsReview ในงวด
 * → set AccountPeriod CLOSED (สร้าง row ถ้ายังไม่มี)
 */
export async function closePeriod(
  ctx: GlCtx,
  periodKey: string,
  /** ผู้ปิดงวด · `null` = ไม่ใช่คน (คีย์ API ปิดผ่าน REST — ตัวจริงอยู่ใน AuditLog) */
  userId: string | null,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    return await closePeriodTx(ctx, periodKey, userId);
  } catch (e) {
    // audit 1214 R8 ▸ รอล็อกงวดนานเกิน (มีรายการกำลังลงเข้างวดนี้นาน/ค้าง) = ผลปกติ ไม่ใช่ข้อผิดพลาดดิบ ◂
    if (isPeriodLockTimeout(e)) return { ok: false, reason: CLOSE_PERIOD_BUSY_MSG };
    throw e;
  }
}

/** audit 1214 R8 */
export const CLOSE_PERIOD_BUSY_MSG = "มีรายการกำลังลงบัญชีเข้างวดนี้อยู่ — รอสักครู่แล้วกดปิดงวดอีกครั้ง (ระบบรอได้ไม่เกิน 20 วินาที)";
/** audit 1214 R8 ▸ เพดานรอล็อกงวดของการปิดงวด (lock_timeout ของ Postgres) · ธุรกรรมทั้งก้อน = ใหญ่กว่าเพดานนี้ (ตรวจ/ปิดหลังได้ล็อกยังมีเวลา) */
export const CLOSE_PERIOD_LOCK_WAIT_MS = 20_000;
function isPeriodLockTimeout(e: unknown): boolean {
  const any = e as { code?: unknown; meta?: { code?: unknown }; message?: unknown } | null;
  const msg = `${any?.message ?? ""} ${(e as { cause?: { message?: unknown } } | null)?.cause?.message ?? ""}`;
  return any?.code === "P2028" || any?.meta?.code === "55P03" || /55P03|lock timeout|canceling statement due to lock timeout/i.test(msg);
}

async function closePeriodTx(ctx: GlCtx, periodKey: string, userId: string | null): Promise<{ ok: boolean; reason?: string }> {
  return prisma.$transaction(async (db) => {
    // audit 1214 S-L4 ▸ รอรายการที่กำลังลงเข้างวดนี้ให้ commit ก่อน แล้วจึงตรวจ (ด่านเดียวกับ commitEntry) ◂
    //   R8 ▸ เพดานรอล็อกชัดเจน (lock_timeout · SET LOCAL หมดอายุพร้อมธุรกรรม) + timeout ของธุรกรรมใหญ่กว่า (เดิมค่าเริ่ม 5 วิ ⇒ P2028 ดิบ) ◂
    await db.$queryRaw`SELECT set_config('lock_timeout', ${`${CLOSE_PERIOD_LOCK_WAIT_MS}ms`}, true) AS v`;
    await lockPeriodExclusive(ctx.systemId, periodKey, db);
    await db.$queryRaw`SELECT set_config('lock_timeout', ${"0"}, true) AS v`;
    // 1) suspense 9999 ต้องเคลียร์ (net สะสมถึงสิ้นงวด = 0)
    const suspense = await db.accountLedger.findFirst({
      where: { systemId: ctx.systemId, code: "9999" },
      select: { id: true },
    });
    if (suspense) {
      const agg = await db.accountJournalLine.aggregate({
        where: {
          systemId: ctx.systemId,
          accountId: suspense.id,
          entry: { status: "POSTED", periodKey: { lte: periodKey } },
        },
        _sum: { debit: true, credit: true },
      });
      const net = (agg._sum.debit ?? 0) - (agg._sum.credit ?? 0);
      if (net !== 0)
        return { ok: false, reason: `บัญชีพักรายการ (9999) ยังไม่เคลียร์: คงเหลือ ${net} สตางค์` };
    }

    // 2) ไม่มี entry ที่ต้องตรวจ (needsReview) ในงวดนี้
    const review = await db.accountJournalEntry.count({
      where: { systemId: ctx.systemId, periodKey, status: "POSTED", needsReview: true },
    });
    if (review > 0)
      return { ok: false, reason: `ยังมี ${review} รายการที่ต้องตรวจสอบ (needsReview) ในงวดนี้` };

    // 3) ปิดงวด
    await db.accountPeriod.upsert({
      where: { systemId_periodKey: { systemId: ctx.systemId, periodKey } },
      create: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        periodKey,
        status: "CLOSED",
        closedAt: new Date(),
        closedById: userId,
      },
      update: { status: "CLOSED", closedAt: new Date(), closedById: userId },
    });
    return { ok: true };
  }, { maxWait: 10_000, timeout: CLOSE_PERIOD_LOCK_WAIT_MS + 25_000 });
}

/**
 * เปิดงวดที่ปิดแล้ว (OWNER — assert ที่ชั้น action) + บันทึก reopenLog + audit (ที่ชั้น action)
 *
 * รับ `tx` เสริมได้ (WO D4 — REST `periods.reopen` ต้องยิง `account.period.reopened` ใน tx เดียวกับ
 * การเปิดงวด) · ไม่ส่งมา = เปิด transaction ของตัวเองเหมือนเดิมทุกประการ (ผู้เรียกเดิมไม่กระทบ)
 */
export async function reopenPeriod(
  ctx: GlCtx,
  periodKey: string,
  reason: string,
  /** ผู้เปิดงวด · `null` = คีย์ API (บันทึกลง reopenLog ตามจริง — ผู้ลงมือจริงอยู่ใน AuditLog) */
  userId: string | null,
  tx?: Tx,
): Promise<void> {
  const run = async (db: Tx) => {
    const period = await db.accountPeriod.findFirst({
      where: { systemId: ctx.systemId, periodKey },
      select: { id: true, reopenLog: true },
    });
    if (!period) throw new Error(`ไม่พบงวด ${periodKey}`);
    const log = Array.isArray(period.reopenLog) ? (period.reopenLog as unknown[]) : [];
    log.push({ at: new Date().toISOString(), by: userId, reason });
    await db.accountPeriod.update({
      where: { id: period.id },
      data: { status: "OPEN", closedAt: null, closedById: null, reopenLog: log as never },
    });
  };
  if (tx) {
    await run(tx);
    return;
  }
  await prisma.$transaction(run);
}

// ─────────────────── postExternalSale (ขายสดจากระบบภายนอก เช่น POS — WO-0002) ───────────────────

/**
 * โพสต์ยอดขายสดจากระบบต้นทางภายนอก (POS) → journal เดียว
 * Dr ราย drLine: CASH→1000 · BANK→1010 · DEPOSIT_RECEIVED→2110 (ใช้มัดจำรับ) · AR→1100 (ลงบิลลูกหนี้) · Cr 4000 (ฐานหลังถอด VAT) · Cr 2200 (VAT ถ้ามี)
 * ขายสด tax point ทันที (ไม่พัก 2205) — เหมือน RECEIPT
 * idempotent ต่อ (PosSale, refId, PAID) — drain/emit ซ้ำไม่เบิ้ล
 * ⚠️ facade (account/index) เป็นผู้คิดฐาน/VAT + สร้าง drLine แล้วส่งมา — โมดูลอื่นไม่รู้เลขบัญชี
 */
export async function postExternalSale(
  ctx: GlCtx,
  o: {
    refId: string;
    date: Date;
    baseSatang: number;
    vatSatang: number;
    /**
     * ส่วนของฐานที่เป็น "รายได้ค่าบริการ" (4030) — ที่เหลือเข้ารายได้ขายสินค้า (4000)
     * ไม่ระบุ = เข้ารายได้ขายสินค้าทั้งก้อน (พฤติกรรมเดิมของผู้เรียกที่ยังไม่ได้แยก)
     * ทำไมต้องแยก: ร้านบริการ (ตัดผม/นวด/คลินิก) ถ้าลงรวมเป็น "ขายสินค้า" งบกำไรขาดทุนผิดหมวด
     * และแยกยื่นภาษีไม่ได้ — ผังบัญชีมี 4030 อยู่แล้วแต่ POS ไม่เคยใช้
     */
    serviceBaseSatang?: number;
    // POS P2.1 ▸ contactId (ไม่บังคับ) = ผู้ติดต่อของแพลตฟอร์มบนบรรทัดลูกหนี้ (CD6) · ไม่ส่ง = บรรทัดเดิมทุกไบต์ ◂
    drLines: { key: "CASH" | "BANK" | "DEPOSIT_RECEIVED" | "AR"; amountSatang: number; contactId?: string | null }[];
    /** POS P2.9 ▸ R9: ขา Cr เพิ่ม (บัญชีที่ facade ตรวจแล้ว — ทิปรอจ่ายพนักงาน) · ไม่ส่ง = JV เดิมทุกไบต์ ◂ */
    crExtra?: { accountId: string; amountSatang: number; note?: string }[];
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true; reason?: "other-book" }> {
  return withTx(tx, async (db) => {
    const event = "PAID";
    if (await alreadyPosted(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true };
    if (await postedInOtherBook(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true, reason: "other-book" as const }; // POS HF-FU ▸ z fix2 (H2) ◂

    const b = new Book(ctx, db);
    for (const l of o.drLines) b.dr(await b.id(l.key), l.amountSatang, undefined, l.contactId ?? undefined);
    // แยกรายได้ 2 หมวดตามสัดส่วนจริงของบิล — ปัดให้สองก้อนรวมกันเท่า baseSatang เป๊ะ (งบต้องบาลานซ์)
    const svcBase = Math.min(Math.max(0, Math.round(o.serviceBaseSatang ?? 0)), o.baseSatang);
    const goodsBase = o.baseSatang - svcBase;
    if (goodsBase > 0) b.cr(await b.id("INCOME_GOODS"), goodsBase);
    if (svcBase > 0) b.cr(await b.id("INCOME_SERVICE"), svcBase);
    if (o.vatSatang > 0) b.cr(await b.id("VAT_OUTPUT"), o.vatSatang);
    for (const x of o.crExtra ?? []) b.cr(x.accountId, x.amountSatang, x.note); // POS P2.9 ▸ R9 ทิป ◂

    const entry = await commitEntry(
      ctx,
      {
        book: "SALES",
        journal: "DOC",
        date: o.date,
        refType: "PosSale",
        refId: o.refId,
        event,
        memo: "ขายสด POS",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

/**
 * ACC T4.7 (J7) ▸ เงินขาด/เกินจากการนับเงินปิดกะ → GL (skill domain-shark-accounting-cases §1.9 [U] — แนวปฏิบัติบัญชี)
 *   เกิน (variance > 0): Dr CASH / Cr CASH_OVER · ขาด (< 0): Dr CASH_SHORT / Cr CASH · ผูกกะ (refType PosShift / PosShiftRecount) ·
 *   ไม่หักกลบข้ามกะ (1 กะ = 1 ใบสำคัญ) · idempotent ต่อ (refType, refId, VARIANCE)
 */
export async function postCashVariance(
  ctx: GlCtx,
  o: { refType: "PosShift" | "PosShiftRecount"; refId: string; date: Date; varianceSatang: number; memo: string; postedById?: string | null; contactNote?: string },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    if (o.varianceSatang === 0) return { skipped: true as const };
    if (await alreadyPosted(ctx, `${o.refType}#${o.refId}#VARIANCE`, db)) return { skipped: true as const };
    const b = new Book(ctx, db);
    const cash = await b.id("CASH");
    if (o.varianceSatang > 0) {
      b.dr(cash, o.varianceSatang, o.contactNote);
      b.cr(await b.id("CASH_OVER"), o.varianceSatang, o.contactNote);
    } else {
      b.dr(await b.id("CASH_SHORT"), -o.varianceSatang, o.contactNote);
      b.cr(cash, -o.varianceSatang, o.contactNote);
    }
    const e = await commitEntry(ctx, { book: "GENERAL", journal: "ADJUST", date: o.date, refType: o.refType, refId: o.refId, event: "VARIANCE", memo: o.memo, ...(o.postedById ? { postedById: o.postedById } : {}) }, b, db);
    return { entryId: e.id };
  });
}

/** POS P2.9 ▸ R9 (มติ 7): บัญชีหนี้สินของสมุดนี้ที่ยังไม่ถูกเก็บ (บัญชีพักทิป) — อ่านอย่างเดียว · ไม่ใช่/ไม่พบ = null ◂ */
export async function liabilityLedgerOf(ctx: GlCtx, ledgerId: string): Promise<{ id: string } | null> {
  if (!ledgerId) return null;
  return prisma.accountLedger.findFirst({ where: { id: ledgerId, tenantId: ctx.tenantId, systemId: ctx.systemId, archivedAt: null, type: "LIABILITY" }, select: { id: true } });
}

/** POS P1.8 F8 ▸ บิล POS นี้ลง JV ขาย (PosSale#<refId>#PAID) แล้วหรือยัง — คีย์เดียวกับ postExternalSale (อ่านอย่างเดียว) ◂ */
export async function externalSalePosted(ctx: GlCtx, refId: string): Promise<boolean> {
  return alreadyPosted(ctx, `PosSale#${refId}#PAID`, prisma);
}

// POS P2.9b ▸ fix4 มติ 1 (R4 F2 / hunter N1): เครื่องหมาย "บิล POS นี้ไม่มี JV ขายเพราะทุกบรรทัดบัญชีเป็น 0" (zero entry · fix3 มติ 1) ◂
//   = แถว AuditLog action account.external.zeroEntry ต่อบิล (targetType PosSale · targetId = refId) — แถวเดียวต่อบิล (ล็อก advisory ต่อ refId + หาก่อนเขียน) ·
//   เขียนไม่สำเร็จ = โยน (ไม่กลืนแบบ writeAudit) ⇒ คิว pos.sale.paid ลองใหม่ — ประตูค่าคอมฯ ใช้แถวนี้แทน JV PAID ได้ จึงต้องมีจริงเสมอเมื่อคิวจบ
const ZERO_ENTRY_ACTION = "account.external.zeroEntry";
/** บิล POS นี้ถูกบันทึกเป็น zero entry แล้วหรือยัง (อ่านอย่างเดียว) */
// POS HF-FU ▸ z3 (มติ 9 strict): เครื่องหมายผูกสมุด (after.bookSystemId = สมุดที่เขียน) · อ่านเฉพาะของสมุดนี้ — ย้าย POS ไปผูกสมุดอื่นแล้วประตูค่าคอมฯ ของสมุดใหม่ไม่เปิดจาก
//   เครื่องหมายของสมุดเดิม · เครื่องหมายเก่าที่ไม่มีช่องนี้ (QC ก่อน HF-FU เท่านั้น) ไม่นับ ◂
export async function externalSaleZeroEntryRecorded(ctx: GlCtx, refId: string, db: Db = prisma): Promise<boolean> {
  const row = await db.auditLog.findFirst({ where: { tenantId: ctx.tenantId, action: ZERO_ENTRY_ACTION, targetType: "PosSale", targetId: refId, after: { path: ["bookSystemId"], equals: ctx.systemId } }, select: { id: true } });
  return !!row;
}
/** บันทึก zero entry ของบิล POS ครั้งเดียวต่อบิล — มีแล้ว = ไม่เขียนซ้ำ (คิวลองใหม่/ตัวรับคืนเงินเรียกซ้ำได้) · ล้ม = โยน */
export async function recordExternalSaleZeroEntry(ctx: GlCtx, refId: string, after: Record<string, unknown>): Promise<void> {
  await prisma.$transaction(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acc-zero-entry:${ctx.tenantId}:${refId}`}))`;
    if (await externalSaleZeroEntryRecorded(ctx, refId, db)) return;
    await db.auditLog.create({ data: { tenantId: ctx.tenantId, actorType: "SYSTEM", action: ZERO_ENTRY_ACTION, targetType: "PosSale", targetId: refId, after: { ...after, bookSystemId: ctx.systemId } as Prisma.InputJsonValue } }); // POS HF-FU ▸ z3 ◂
  });
}
// ◂ POS P2.9b fix4

// POS P1.8 ▸ คืนเงินหน้าร้าน (ใบคืน REFUND ของ POS) — กลับรายการตามสัดส่วน "เฉพาะส่วนที่คืน" ◂
//   Dr รายได้ขายสินค้า/ค่าบริการ (ฐาน) · Dr ภาษีขาย (VAT) · Cr เงินสด/ธนาคาร ตามวิธีคืน — ไม่แตะลูกหนี้ 1100
//   idempotent ต่อ (PosSale, refId = id ใบคืน, REFUNDED) · JV ของบิลเดิม **ไม่ถูกกลับรายการ** (ใบลดหนี้หักล้างแทน · CD6)
//   facade (account/index) เป็นผู้คิดฐาน/VAT + ทางเงิน แล้วส่งมา — โมดูลอื่นไม่รู้เลขบัญชี
export async function postExternalRefund(
  ctx: GlCtx,
  o: {
    refId: string;
    date: Date;
    baseSatang: number;
    vatSatang: number;
    serviceBaseSatang?: number;
    // POS P2.1 ▸ AR = แพลตฟอร์มคืนลูกค้า (ลดลูกหนี้แพลตฟอร์ม · R9) + contactId ของแพลตฟอร์ม · ไม่ส่ง = เดิม ◂
    // POS P2.9 ▸ DEPOSIT_RECEIVED = คืนเข้าบัตรของขวัญ/เครดิตร้าน (Cr 2110) ◂
    crLines: { key: "CASH" | "BANK" | "AR" | "DEPOSIT_RECEIVED"; amountSatang: number; contactId?: string | null }[];
    /** ACC T1.8 ▸ ขา Dr เพิ่ม (บัญชีที่ facade หาแล้ว — คืนเงินเก็บแทน) · ไม่ส่ง = JV เดิมทุกไบต์ ◂ */
    drExtra?: { accountId: string; amountSatang: number; note?: string }[];
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const event = "REFUNDED";
    if (await alreadyPosted(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true };

    const b = new Book(ctx, db);
    const svcBase = Math.min(Math.max(0, Math.round(o.serviceBaseSatang ?? 0)), o.baseSatang);
    const goodsBase = o.baseSatang - svcBase;
    if (goodsBase > 0) b.dr(await b.id("INCOME_GOODS"), goodsBase);
    if (svcBase > 0) b.dr(await b.id("INCOME_SERVICE"), svcBase);
    if (o.vatSatang > 0) b.dr(await b.id("VAT_OUTPUT"), o.vatSatang);
    for (const x of o.drExtra ?? []) b.dr(x.accountId, x.amountSatang, x.note); // ACC T1.8 ◂
    for (const l of o.crLines) b.cr(await b.id(l.key), l.amountSatang, undefined, l.contactId ?? undefined);

    const entry = await commitEntry(
      ctx,
      {
        book: "SALES",
        journal: "DOC",
        date: o.date,
        refType: "PosSale",
        refId: o.refId,
        event,
        memo: "คืนเงิน POS (ใบลดหนี้)",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ─────────────────── POS P2.9b ▸ มัดจำของ POS (รับเงิน / คืนเงินคงเหลือ) — มติ 1 3 5 · เพิ่มล้วน ◂ ───────────────────
// 🔴 owner line (POS-OWNER-PENDING P2.9b): VAT เกิดตอนรับเงินมัดจำ (O24 family) — เจ้าของบัญชียืนยันก่อนเปิดใช้จริง · ย้อนได้ตราบที่ยังไม่มีมัดจำจริงใน prod
/**
 * รับมัดจำที่ POS (ใบรับเงินมัดจำ = PosSale POS_DEPOSIT): Dr เงินตามช่องทาง · Cr 2110 มัดจำรับ (ฐาน) · Cr 2200 ภาษีขาย (VAT ตอนรับเงิน) — ไม่มีรายได้
 * คีย์ PosSale#<ใบรับ>#PAID (คีย์เดียวกับ postExternalSale ⇒ externalSalePosted/reverseFor ใช้ได้เหมือนบิล) · facade คิดฐาน/VAT + ช่องทางแล้วส่งมา
 */
export async function postExternalDepositReceipt(
  ctx: GlCtx,
  o: { refId: string; date: Date; baseSatang: number; vatSatang: number; drLines: { key: "CASH" | "BANK"; amountSatang: number }[] },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true; reason?: "other-book" }> {
  return withTx(tx, async (db) => {
    const event = "PAID";
    if (await alreadyPosted(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true };
    if (await postedInOtherBook(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true, reason: "other-book" as const }; // POS HF-FU ▸ z fix2 (H2) ◂
    const b = new Book(ctx, db);
    for (const l of o.drLines) b.dr(await b.id(l.key), l.amountSatang);
    if (o.baseSatang > 0) b.cr(await b.id("DEPOSIT_RECEIVED"), o.baseSatang);
    if (o.vatSatang > 0) b.cr(await b.id("VAT_OUTPUT"), o.vatSatang);
    const entry = await commitEntry(ctx, { book: "SALES", journal: "DOC", date: o.date, refType: "PosSale", refId: o.refId, event, memo: "รับเงินมัดจำ POS" }, b, db);
    return { entryId: entry.id };
  });
}
/**
 * คืนเงินมัดจำคงเหลือ (ใบคืน REFUND ของใบรับมัดจำ): Dr 2110 (ฐาน) · Dr 2200 (VAT ของส่วนที่คืน) · Cr เงินตามวิธีคืน
 * คีย์ PosSale#<ใบคืน>#REFUNDED (คีย์เดียวกับ postExternalRefund) · ไม่แตะรายได้
 */
export async function postExternalDepositRefund(
  ctx: GlCtx,
  o: { refId: string; date: Date; baseSatang: number; vatSatang: number; crLines: { key: "CASH" | "BANK"; amountSatang: number }[] },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const event = "REFUNDED";
    if (await alreadyPosted(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true };
    const b = new Book(ctx, db);
    if (o.baseSatang > 0) b.dr(await b.id("DEPOSIT_RECEIVED"), o.baseSatang);
    if (o.vatSatang > 0) b.dr(await b.id("VAT_OUTPUT"), o.vatSatang);
    for (const l of o.crLines) b.cr(await b.id(l.key), l.amountSatang);
    const entry = await commitEntry(ctx, { book: "SALES", journal: "DOC", date: o.date, refType: "PosSale", refId: o.refId, event, memo: "คืนเงินมัดจำ POS" }, b, db);
    return { entryId: entry.id };
  });
}
// ◂ POS P2.9b

// POS P2.1 ▸ ค่าคอมฯ ช่องทางขาย (แพลตฟอร์ม/ตัวแทน) — JV แยกจาก PAID (CD5: รายได้เต็ม + ค่าใช้จ่ายแยก) ◂
//   ปกติ (event COMMISSION · refId = บิล):  Dr ค่าใช้จ่าย (commission · สมุดไม่จด VAT = รวม VAT) + Dr ภาษีซื้อยังไม่ถึงกำหนด (VAT) / Cr ลูกหนี้แพลตฟอร์ม (PLATFORM) หรือเจ้าหนี้ (DIRECT)
//   กลับตามสัดส่วน (event COMMISSION_REFUNDED · refId = ใบคืน): ขากลับด้าน
//   เล่ม GENERAL · idempotent ต่อ PosSale#<refId>#<event> · void บิล = reverseFor(PosSale, บิล) กลับให้เองพร้อม PAID
//   facade (account/index) เป็นผู้เลือกคีย์ (§9 Q1 option A) + ผู้ติดต่อ แล้วส่งมา — โมดูลอื่นไม่รู้เลขบัญชี
export async function postExternalChannelCommission(
  ctx: GlCtx,
  o: {
    refId: string;
    date: Date;
    commissionSatang: number;
    commissionVatSatang: number;
    /** true = สมุดไม่จด VAT ⇒ VAT ค่าคอมฯ รวมเข้าค่าใช้จ่าย (ไม่มีบรรทัดภาษีซื้อ) */
    foldVat: boolean;
    keys: { expense: string; vatInput: string; counter: string };
    /** ผู้ติดต่อของช่องทาง บนบรรทัดลูกหนี้/เจ้าหนี้ (CD6) */
    contactId?: string | null;
    memo: string;
    reverse?: boolean;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true; reason?: "other-book" }> {
  return withTx(tx, async (db) => {
    const event = o.reverse ? "COMMISSION_REFUNDED" : "COMMISSION";
    if (await alreadyPosted(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true };
    if (await postedInOtherBook(ctx, `PosSale#${o.refId}#${event}`, db)) return { skipped: true, reason: "other-book" as const }; // POS HF-FU ▸ z fix2 (H2) ◂
    const c = Math.max(0, Math.round(o.commissionSatang));
    const v = Math.max(0, Math.round(o.commissionVatSatang));
    const expense = o.foldVat ? c + v : c;
    const vat = o.foldVat ? 0 : v;
    const b = new Book(ctx, db);
    const contact = o.contactId ?? undefined;
    if (!o.reverse) {
      b.dr(await b.id(o.keys.expense), expense);
      if (vat > 0) b.dr(await b.id(o.keys.vatInput), vat);
      b.cr(await b.id(o.keys.counter), c + v, undefined, contact);
    } else {
      b.dr(await b.id(o.keys.counter), c + v, undefined, contact);
      b.cr(await b.id(o.keys.expense), expense);
      if (vat > 0) b.cr(await b.id(o.keys.vatInput), vat);
    }
    const entry = await commitEntry(
      ctx,
      { book: "GENERAL", journal: "ADJUST", date: o.date, refType: "PosSale", refId: o.refId, event, memo: o.memo },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// POS P2.1 ▸ fix round 1 (รีวิว F1 F3) — ตัวอ่านของ JV บิล POS (อ่านอย่างเดียว · ไม่เขียนอะไร) ◂
/** JV ของบิล/ใบคืน POS คีย์ PosSale#<refId>#<event> มีแล้วหรือยัง (คีย์เดียวกับ postExternalSale / postExternalChannelCommission) */
export async function posSaleEntryPosted(ctx: GlCtx, refId: string, event: "PAID" | "COMMISSION" | "COMMISSION_REFUNDED"): Promise<boolean> {
  return alreadyPosted(ctx, `PosSale#${refId}#${event}`, prisma);
}

/** POS HF-FU2 ▸ ACC-1 (มติ 1): คีย์ PosSale#<refId>#<event> อยู่ในสมุดอื่นของร้านนี้ (POS ถูกย้ายไปผูกสมุดใหม่หลังลงบิล) — อ่านอย่างเดียว ◂ */
export async function posSaleEntryInOtherBook(ctx: GlCtx, refId: string, event: "PAID" | "COMMISSION" | "COMMISSION_REFUNDED"): Promise<boolean> {
  return postedInOtherBook(ctx, `PosSale#${refId}#${event}`, prisma);
}

/**
 * ผู้ติดต่อบนบรรทัดลูกหนี้ (คีย์ arKey) ฝั่ง Dr ของ JV ขาย PosSale#<saleRefId>#PAID — ไม่มี JV/ไม่มีผู้ติดต่อ/ไม่มีการจับคู่คีย์ = null
 * ใช้ให้การคืนเงิน/ค่าคอมฯ ลงลูกหนี้แพลตฟอร์ม "คนเดียวกับตอนขาย" แม้ช่องทางถูกเปลี่ยนชื่อภายหลัง (รีวิว F3)
 */
export async function posSalePaidContact(ctx: GlCtx, saleRefId: string, arKey: string): Promise<string | null> {
  const m = await prisma.accountMapping.findFirst({ where: { systemId: ctx.systemId, key: arKey }, select: { accountId: true } });
  if (!m) return null;
  const e = await prisma.accountJournalEntry.findFirst({
    where: { systemId: ctx.systemId, idempotencyKey: `PosSale#${saleRefId}#PAID` },
    select: { lines: { where: { accountId: m.accountId, debit: { gt: 0 }, contactId: { not: null } }, select: { contactId: true }, orderBy: { id: "asc" }, take: 1 } },
  });
  return e?.lines[0]?.contactId ?? null;
}

// ─────────────────── บัตรกำนัล (M2.6 · D3 · §9.4) ───────────────────
//
// 🔴 ทำไมขายบัตรกำนัลไม่ใช่ "รายได้": ร้านรับเงินไปแล้วแต่ยังไม่ได้ส่งมอบสินค้า/บริการ
//    ⇒ เป็น **หนี้สิน** (2110 เงินรับล่วงหน้า) จนกว่าลูกค้าจะเอาบัตรมาใช้ · ลงเป็นรายได้ตอนขาย
//    = ปั่นยอดขายและเสียภาษีก่อนเวลา (auditor ตีกลับ)
//   ขาย/เติมเงิน  → Dr เงินสด/ธนาคาร   · Cr 2110
//   ใช้บัตร      → Dr 2110            · Cr 4030 รายได้ค่าบริการ (รับรู้รายได้จริงตอนนี้)
//   หมดอายุ      → Dr 2110            · Cr 4900 รายได้อื่น (หนี้สินหมดภาระ)
// idempotent ต่อ (refType, refId, event) เหมือนทุกตัวในไฟล์นี้ · ผู้เรียกเดียว = account/index (facade)

/** ขาย/เติมเงินบัตรกำนัล → รับเงินล่วงหน้า (Dr ช่องทางเงิน · Cr 2110) */
export async function postGiftCardSale(
  ctx: GlCtx,
  o: {
    refType: string; // "GiftCard" (ขายใบใหม่) | "GiftCardTxn" (เติมเงิน)
    refId: string;
    date: Date;
    satang: number;
    drLines: { key: "CASH" | "BANK" | "DEPOSIT_RECEIVED" | "AR"; amountSatang: number }[];
    memo?: string;
    /** TAXOPT F1 ▸ บัตรแลกบริการที่ระบุ: ภาษีขายตอนขาย (CVI §8 [V]) ⇒ Cr 2110 = satang − vat · Cr ภาษีขาย vat · ไม่ส่ง/0 = เดิมทุกไบต์ ◂ */
    vatSatang?: number;
  },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const event = "GIFTCARD_SOLD";
    if (await alreadyPosted(ctx, `${o.refType}#${o.refId}#${event}`, db)) return { skipped: true };

    const vat = Math.max(0, Math.min(o.satang, Math.round(o.vatSatang ?? 0)));
    const b = new Book(ctx, db);
    for (const l of o.drLines) b.dr(await b.id(l.key), l.amountSatang);
    b.cr(await b.id("DEPOSIT_RECEIVED"), o.satang - vat);
    if (vat > 0) b.cr(await b.id("VAT_OUTPUT"), vat);

    const entry = await commitEntry(
      ctx,
      {
        book: "RECEIPTS",
        journal: "DOC",
        date: o.date,
        refType: o.refType,
        refId: o.refId,
        event,
        memo: o.memo ?? (vat > 0 ? "ขายบัตรแลกบริการ (รับเงินล่วงหน้า · ภาษีขายตอนขาย)" : "ขายบัตรกำนัล (รับเงินล่วงหน้า)"),
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// POS HF-GC ▸ ตัวอ่านของ JV ขาย/เติมบัตรกำนัล (อ่านอย่างเดียว · ไม่เขียนอะไร) — คีย์เดียวกับ postGiftCardSale ข้างบน ◂
/** id ของ JV `${refType}#${refId}#GIFTCARD_SOLD` ที่ลงไว้แล้ว — ไม่มี = null */
export async function giftCardSaleEntryId(ctx: GlCtx, refType: string, refId: string): Promise<string | null> {
  const e = await prisma.accountJournalEntry.findFirst({
    where: { systemId: ctx.systemId, idempotencyKey: `${refType}#${refId}#GIFTCARD_SOLD` },
    select: { id: true },
  });
  return e?.id ?? null;
}

/** ใช้บัตรกำนัลชำระค่าสินค้า/บริการ → รับรู้รายได้ (Dr 2110 · Cr 4030) */
export async function postGiftCardUse(
  ctx: GlCtx,
  o: { refId: string; date: Date; satang: number; memo?: string; /** TAXOPT F1 ▸ บัตรแลกบริการที่ระบุ: ส่วนภาษีที่ออกแล้วตอนขาย ⇒ Dr 2110 / Cr รายได้ = satang − ส่วนนี้ · ไม่มีภาษีขายตอนใช้ ◂ */ prepaidVatSatang?: number },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const event = "GIFTCARD_USED";
    if (await alreadyPosted(ctx, `GiftCardTxn#${o.refId}#${event}`, db)) return { skipped: true };
    // TAXOPT F1 ▸ บัตรแลกบริการที่ระบุ: การใช้ = ชำระบริการที่จ่ายล่วงหน้า (ภาษีขาย + ใบกำกับออกไปแล้วตอนขาย · CVI §8 [V]) ⇒ ไม่มี VAT ตอนใช้ ◂
    if (o.prepaidVatSatang !== undefined) {
      const net = o.satang - Math.max(0, Math.min(o.satang, o.prepaidVatSatang));
      const b = new Book(ctx, db);
      b.dr(await b.id("DEPOSIT_RECEIVED"), net);
      b.cr(await b.id("INCOME_SERVICE"), net);
      if (net === 0) return { skipped: true };
      const entry = await commitEntry(
        ctx,
        { book: "GENERAL", journal: "DOC", date: o.date, refType: "GiftCardTxn", refId: o.refId, event, memo: o.memo ?? "ใช้บัตรแลกบริการ (รับรู้รายได้ · ภาษีออกแล้วตอนขายบัตร)" },
        b,
        db,
      );
      return { entryId: entry.id };
    }

    // audit 1214 B2 ▸ ใช้บัตรนอก POS (REST giftcards.use) = VAT ตอนใช้ ฐานเต็มยอดที่ใช้ — กติกาเดียวกับแถวชำระ GIFT_CARD ของหน้าขาย (S2-B · P2.9 มติ 1)
    //   CVI §8 แถวสุดท้าย [U] ไม่มีข้อหารือ ⇒ เลือกทางที่ไม่ทำให้ภาษีขาด + DSC §3.5 (ขาย = หนี้สิน 2110 · ใช้ = รายได้) · เดิม Cr 4030 ทั้งก้อนไม่มี VAT
    //   สมุดไม่จด VAT = เดิม (ไม่มีภาษี) · ⚠️ ไม่มีเอกสารใบกำกับคู่ (ผู้เรียก REST ต้องออกจากระบบที่ขาย) — แจ้งเจ้าของ ◂
    const st = await db.accountSettings.findFirst({ where: { systemId: ctx.systemId }, select: { vatRegistered: true, vatRateBp: true } });
    const rate = st?.vatRegistered ? (st.vatRateBp ?? 0) : 0;
    const vat = rate > 0 ? Math.round((o.satang * rate) / (10_000 + rate)) : 0;
    const b = new Book(ctx, db);
    b.dr(await b.id("DEPOSIT_RECEIVED"), o.satang);
    b.cr(await b.id("INCOME_SERVICE"), o.satang - vat);
    if (vat > 0) b.cr(await b.id("VAT_OUTPUT"), vat);

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "DOC",
        date: o.date,
        refType: "GiftCardTxn",
        refId: o.refId,
        event,
        memo: o.memo ?? "ใช้บัตรกำนัล (รับรู้รายได้)",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

/** บัตรกำนัลหมดอายุทั้งที่ยังมียอดเหลือ → หนี้สินหมดภาระ (Dr 2110 · Cr 4900 รายได้อื่น) */
export async function postGiftCardExpire(
  ctx: GlCtx,
  o: { refId: string; date: Date; satang: number; memo?: string },
  tx?: Tx,
): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const event = "GIFTCARD_EXPIRED";
    if (await alreadyPosted(ctx, `GiftCardTxn#${o.refId}#${event}`, db)) return { skipped: true };

    const b = new Book(ctx, db);
    b.dr(await b.id("DEPOSIT_RECEIVED"), o.satang);
    b.cr(await b.id("ASSET_DISPOSAL_GAIN"), o.satang); // key กลางของ 4900 รายได้อื่น

    const entry = await commitEntry(
      ctx,
      {
        book: "GENERAL",
        journal: "DOC",
        date: o.date,
        refType: "GiftCardTxn",
        refId: o.refId,
        event,
        memo: o.memo ?? "บัตรกำนัลหมดอายุ (รายได้อื่น)",
      },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}

// ── Payroll posting (WO-0036) — facade ให้โมดูล hr เรียกผ่าน account/index เท่านั้น ──
// mapping ผังบัญชี (เหตุผลเพื่อ auditor):
//   6000 เงินเดือนและค่าแรง (EXPENSE) → Dr gross + Dr ปสส.นายจ้าง (ต้นทุนบุคลากร แยกบรรทัด)
//   1010 เงินฝากธนาคาร → Cr เงินเดือนสุทธิ · 2100 เจ้าหนี้ → Cr ปสส.ค้างนำส่ง (⚠️ ควรเพิ่ม 2140 เฉพาะในอนาคต)
//   2130 ภาษีหัก ณ ที่จ่ายค้างนำส่ง → Cr ภงด.1
// สมดุล: net = gross − ssoEmployee − wht → สองฝั่ง = gross + ssoEmployer
export type PayrollPostingInput = {
  payDate: Date;
  periodKey: string;
  grossSatang: number;
  ssoEmployeeSatang: number;
  ssoEmployerSatang: number;
  whtSatang: number;
  netSatang: number;
};

export async function postPayrollJV(
  ctx: GlCtx,
  input: PayrollPostingInput,
  tx?: Tx,
): Promise<{ entryId: string }> {
  return withTx(tx, async (db) => {
    await ensureAccounting(ctx, db as Tx);
    const codes = ["6000", "1010", "2100", "2130"];
    const ledgers = await db.accountLedger.findMany({
      where: { systemId: ctx.systemId, code: { in: codes } },
      select: { id: true, code: true },
    });
    const idByCode = new Map(ledgers.map((l) => [l.code, l.id]));
    const acctId = (code: string): string => {
      const id = idByCode.get(code);
      if (!id) throw new Error(`ไม่พบบัญชี ${code} ในผังบัญชี`);
      return id;
    };
    const ssoPayable = input.ssoEmployeeSatang + input.ssoEmployerSatang;
    return postManualJV(
      ctx,
      {
        date: input.payDate,
        book: "PAYMENTS",
        memo: `เงินเดือนงวด ${input.periodKey}`,
        lines: [
          { accountId: acctId("6000"), debit: input.grossSatang, credit: 0, note: "เงินเดือน" },
          { accountId: acctId("6000"), debit: input.ssoEmployerSatang, credit: 0, note: "เงินสมทบประกันสังคม (นายจ้าง)" },
          { accountId: acctId("1010"), debit: 0, credit: input.netSatang, note: "เงินเดือนสุทธิ (จ่ายผ่านธนาคาร)" },
          { accountId: acctId("2100"), debit: 0, credit: ssoPayable, note: "ประกันสังคมค้างนำส่ง (ลูกจ้าง+นายจ้าง)" },
          { accountId: acctId("2130"), debit: 0, credit: input.whtSatang, note: "ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภงด.1)" },
        ],
      },
      db as Tx,
    );
  });
}

// ═══════════════════ HR H3.7 ▸ payroll accounting v2 — accrual at finalize · payment at pay · strict mapping · posting key (additive) ═══════════════════
//   brief ledger/hr-briefs/hr-brief-H3.7.md · design ledger/wo-notes/hr-H3.7-design.md §2 (13-row template) §3 (default chart)
//   Every entry goes through commitEntry (balance · period · lockBeforeDate · key `hr-payroll#<runId>#accrual|pay`, unique per shop) —
//   no SUSPENSE fallback: a missing mapping refuses with a named key. Callers run these inside their own transaction (H3.4 final tx / pay tx).
export const PAYROLL_REF_TYPE = "hr-payroll";
export type PayrollAccrualAmounts = {
  salaryExpenseSatang: number; ssoEmployerSatang: number; refundSatang: number; receivableDamagesSatang: number; receivableOverpaySatang: number;
  /** fix r1 F5: refund of an OVERPAY claim (Dr the overpay-recovery account) · optional ⇒ 0 · `refundSatang` = refund of a DAMAGES (or unknown-class) claim */
  refundOverpaySatang?: number;
  netSatang: number; ssoPayableSatang: number; whtSatang: number; advanceRecoveredSatang: number; damagesRecoveredSatang: number; overpayRecoveredSatang: number;
};
export type PayrollAccountKey =
  | "PAYROLL_SALARY_EXPENSE" | "PAYROLL_SSO_EXPENSE" | "PAYROLL_SALARY_PAYABLE" | "PAYROLL_SSO_PAYABLE"
  | "PAYROLL_WHT_PAYABLE" | "PAYROLL_EMPLOYEE_RECEIVABLE" | "PAYROLL_DAMAGES_RECOVERY" | "PAYROLL_OVERPAY_RECOVERY";
/** default chart of the 8 payroll mapping keys (design §3) — created/mapped by ensurePayrollLedgersInTx, never added to coa CHART */
export const PAYROLL_ACCOUNTS: readonly { key: PayrollAccountKey; code: string; type: "EXPENSE" | "LIABILITY" | "ASSET" | "INCOME"; label: string; ledgerName: string; nameEn: string }[] = [
  { key: "PAYROLL_SALARY_EXPENSE", code: "6000", type: "EXPENSE", label: "เงินเดือนและค่าแรง", ledgerName: "เงินเดือนและค่าแรง", nameEn: "Salaries & Wages" },
  { key: "PAYROLL_SSO_EXPENSE", code: "6010", type: "EXPENSE", label: "เงินสมทบประกันสังคม (ส่วนนายจ้าง)", ledgerName: "เงินสมทบประกันสังคม (ส่วนนายจ้าง)", nameEn: "Social Security Contribution (Employer)" },
  { key: "PAYROLL_SALARY_PAYABLE", code: "2120", type: "LIABILITY", label: "เงินเดือนค้างจ่าย", ledgerName: "เงินเดือนค้างจ่าย", nameEn: "Accrued Salaries" },
  { key: "PAYROLL_SSO_PAYABLE", code: "2150", type: "LIABILITY", label: "เงินสมทบประกันสังคมค้างนำส่ง", ledgerName: "เงินสมทบประกันสังคมค้างนำส่ง", nameEn: "Social Security Payable" },
  { key: "PAYROLL_WHT_PAYABLE", code: "2130", type: "LIABILITY", label: "ภาษีเงินได้หัก ณ ที่จ่ายค้างนำส่ง (ภ.ง.ด.1)", ledgerName: "ภาษีหัก ณ ที่จ่ายค้างนำส่ง", nameEn: "Withholding Tax Payable" },
  { key: "PAYROLL_EMPLOYEE_RECEIVABLE", code: "1140", type: "ASSET", label: "ลูกหนี้พนักงาน/เงินทดรองจ่ายพนักงาน", ledgerName: "ลูกหนี้พนักงาน/เงินทดรองจ่ายพนักงาน", nameEn: "Employee Receivables / Advances" },
  { key: "PAYROLL_DAMAGES_RECOVERY", code: "4900", type: "INCOME", label: "รายได้จากการหักค่าเสียหาย/ค่าของจากพนักงาน", ledgerName: "รายได้อื่น / กำไรจากการจำหน่ายสินทรัพย์", nameEn: "Other Income / Disposal Gain" },
  { key: "PAYROLL_OVERPAY_RECOVERY", code: "6000", type: "EXPENSE", label: "รับคืนเงินเดือน/ค่าคอมฯ ที่จ่ายเกิน", ledgerName: "เงินเดือนและค่าแรง", nameEn: "Salaries & Wages" },
];
/** accrual template (design §2) — rows in this order · zero rows omitted · never netted */
const PAYROLL_TEMPLATE: readonly [PayrollAccountKey, "DR" | "CR", keyof PayrollAccrualAmounts, string][] = [
  ["PAYROLL_SALARY_EXPENSE", "DR", "salaryExpenseSatang", "เงินเดือนและค่าจ้าง"],
  ["PAYROLL_SSO_EXPENSE", "DR", "ssoEmployerSatang", "เงินสมทบประกันสังคม (นายจ้าง)"],
  ["PAYROLL_DAMAGES_RECOVERY", "DR", "refundSatang", "คืนเงินรายการหักให้พนักงาน"],
  ["PAYROLL_OVERPAY_RECOVERY", "DR", "refundOverpaySatang", "คืนเงินที่หักคืนเกินให้พนักงาน"], // fix r1 F5
  ["PAYROLL_EMPLOYEE_RECEIVABLE", "DR", "receivableDamagesSatang", "ลูกหนี้พนักงาน (ค่าเสียหายที่หักจากค่าจ้างงวดสุดท้ายไม่ได้)"],
  ["PAYROLL_EMPLOYEE_RECEIVABLE", "DR", "receivableOverpaySatang", "ลูกหนี้พนักงาน (เงินจ่ายเกินที่หักจากค่าจ้างงวดสุดท้ายไม่ได้)"],
  ["PAYROLL_SALARY_PAYABLE", "CR", "netSatang", "เงินเดือนค้างจ่าย (สุทธิ)"],
  ["PAYROLL_SSO_PAYABLE", "CR", "ssoPayableSatang", "เงินสมทบประกันสังคมค้างนำส่ง (ลูกจ้าง+นายจ้าง)"],
  ["PAYROLL_WHT_PAYABLE", "CR", "whtSatang", "ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภ.ง.ด.1)"],
  ["PAYROLL_EMPLOYEE_RECEIVABLE", "CR", "advanceRecoveredSatang", "หักคืนเงินเบิกล่วงหน้า"],
  ["PAYROLL_DAMAGES_RECOVERY", "CR", "damagesRecoveredSatang", "หักค่าเสียหาย/ค่าของจากค่าจ้าง"],
  ["PAYROLL_OVERPAY_RECOVERY", "CR", "overpayRecoveredSatang", "หักคืนเงินที่จ่ายเกิน"],
  ["PAYROLL_DAMAGES_RECOVERY", "CR", "receivableDamagesSatang", "รับรู้ลูกหนี้ค่าเสียหายของพนักงานที่ออก"],
  ["PAYROLL_OVERPAY_RECOVERY", "CR", "receivableOverpaySatang", "รับรู้ลูกหนี้เงินจ่ายเกินของพนักงานที่ออก"],
];
export const PAYROLL_GL_TEXT = {
  mappingMissing: `ยังไม่ได้ผูกบัญชี "{name}" สำหรับลงบัญชีเงินเดือน — ตั้งที่ บัญชี › ตั้งค่า › การลงบัญชีอัตโนมัติ (รหัสเริ่มต้น {code})`,
  otherBook: "รอบนี้ลงบัญชีไว้ในสมุดบัญชีเล่มอื่นแล้ว — ไม่ลงซ้ำ",
  payAccount: "เลือกบัญชีเงินที่ใช้จ่ายเงินเดือน (บัญชีธนาคารหรือเงินสดของสมุดบัญชีที่ลงรอบนี้)",
  accrualMemo: "ตั้งค้างจ่ายเงินเดือนงวด {p}",
  payMemo: "จ่ายเงินเดือนงวด {p}",
  badInput: "ข้อมูลรอบจ่ายสำหรับลงบัญชีไม่ถูกต้อง",
} as const;
export type PayrollPostCode = "MAPPING_CLASS" | "MAPPING_MISSING" | "PERIOD_CLOSED" | "PERIOD_LOCKED" | "OTHER_BOOK" | "PAY_ACCOUNT" | "BAD_INPUT";
export type PayrollPostResult = { ok: true; entryId: string | null; reused: boolean } | { ok: false; code: PayrollPostCode; text: string };

/** pure: the accrual rows of one run (design §2) */
export function payrollAccrualTemplate(amounts: PayrollAccrualAmounts): { key: PayrollAccountKey; side: "DR" | "CR"; amountSatang: number; note: string }[] {
  return PAYROLL_TEMPLATE.map(([key, side, field, note]) => ({ key, side, amountSatang: amounts[field] ?? 0, note })).filter((r) => r.amountSatang !== 0);
}

/** fix r1 F7 — class a payroll key may be mapped to (expense keys also accept COGS) */
export function payrollMappingTypeOk(key: string, ledgerType: string): boolean {
  const want = PAYROLL_ACCOUNTS.find((a) => a.key === key)?.type;
  if (!want) return true;
  return ledgerType === want || (want === "EXPENSE" && ledgerType === "COGS");
}
export const PAYROLL_MAPPING_TYPE_TEXT = "บัญชีที่เลือกไม่ใช่หมวดที่ใช้กับรายการเงินเดือนนี้ — เลือกบัญชีหมวด{type}";
const payrollFail = (code: PayrollPostCode, text: string): PayrollPostResult => ({ ok: false, code, text });
const payrollPeriodOk = (p: unknown): p is string => typeof p === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(p);
function payrollDayDate(day: unknown): Date | null {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(`${day}T05:00:00.000Z`); // 12:00 ICT — the BKK day is the given day
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === day ? d : null;
}
const payrollRunIdOk = (id: unknown): id is string => typeof id === "string" && id.length > 0 && id.length <= 128 && !id.includes("#");

/** key → ledger id, STRICT (mapping exists · target ledger of this book, not archived) — first missing in the given order ⇒ refusal naming it */
/** fix r2 (c) — Thai name of the ledger class a payroll key expects (fixed text; no account data) */
export const PAYROLL_CLASS_TH: Record<string, string> = { EXPENSE: "ค่าใช้จ่าย", LIABILITY: "หนี้สิน", ASSET: "สินทรัพย์", INCOME: "รายได้" };
export const PAYROLL_MAPPING_CLASS_TEXT = `บัญชีที่ผูกกับ "{name}" ไม่ใช่หมวดที่ถูกต้อง — ต้องเป็นบัญชีหมวด{class} แก้การผูกที่ บัญชี › ตั้งค่า › การลงบัญชีอัตโนมัติ`;
async function payrollLedgerIdsInTx(ctx: GlCtx, keys: readonly PayrollAccountKey[], tx: Tx): Promise<{ ok: true; ids: Map<string, string> } | { ok: false; text: string; code?: "MAPPING_CLASS" | "MAPPING_MISSING" }> {
  const uniq = [...new Set(keys)];
  const rows = await tx.accountMapping.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, key: { in: uniq } },
    select: { key: true, account: { select: { id: true, systemId: true, archivedAt: true, type: true } } },
  });
  const by = new Map(rows.map((r) => [r.key, r.account]));
  const ids = new Map<string, string>();
  for (const k of keys) {
    const a = by.get(k);
    if (!a || a.systemId !== ctx.systemId || a.archivedAt || !payrollMappingTypeOk(k, String(a.type))) { // fix r1 F7: a ledger of the wrong class counts as not mapped
      const def = PAYROLL_ACCOUNTS.find((x) => x.key === k)!;
      if (a && a.systemId === ctx.systemId && !a.archivedAt) return { ok: false, code: "MAPPING_CLASS", text: PAYROLL_MAPPING_CLASS_TEXT.replace("{name}", def.label).replace("{class}", PAYROLL_CLASS_TH[def.type] ?? def.type) }; // fix r2 (c): wrong class ≠ not mapped
      return { ok: false, code: "MAPPING_MISSING", text: PAYROLL_GL_TEXT.mappingMissing.replace("{name}", def.label).replace("{code}", def.code) };
    }
    ids.set(k, a.id);
  }
  return { ok: true, ids };
}

/** the same period / lock rules commitEntry enforces, read first so the caller gets a code + the existing texts (no shift — Q7) */
async function payrollPeriodGateInTx(ctx: GlCtx, date: Date, tx: Tx): Promise<PayrollPostResult | null> {
  const { periodKey } = bkkPeriod(date);
  const period = await tx.accountPeriod.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, periodKey }, select: { status: true } });
  if (period?.status === "CLOSED") return payrollFail("PERIOD_CLOSED", `งวด ${periodKey} ปิดแล้ว — โพสต์บัญชีไม่ได้`);
  const s = await tx.accountSettings.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { lockBeforeDate: true } });
  if (s?.lockBeforeDate && isLockedDate(s.lockBeforeDate, date)) return payrollFail("PERIOD_LOCKED", lockedMessage(s.lockBeforeDate));
  return null;
}

/** posting key already used in this shop: same book ⇒ reuse · another book ⇒ OTHER_BOOK (the key is unique per shop) */
async function payrollKeyInTx(ctx: GlCtx, runId: string, event: "accrual" | "pay", tx: Tx): Promise<PayrollPostResult | null> {
  const e = await tx.accountJournalEntry.findFirst({
    where: { tenantId: ctx.tenantId, idempotencyKey: `${PAYROLL_REF_TYPE}#${runId}#${event}` },
    select: { id: true, systemId: true },
  });
  if (!e) return null;
  return e.systemId === ctx.systemId ? { ok: true, entryId: e.id, reused: true } : payrollFail("OTHER_BOOK", PAYROLL_GL_TEXT.otherBook);
}

/**
 * Lazy ledgers + mappings of the 8 payroll keys in one book (dorm ensureTenantDepositLedgerInTx pattern) — call after ensureAccounting.
 * Per key: mapping exists ⇒ kept (owner's choice) · seeded/our ledger of that code (expected type · isSystem · not archived) ⇒ mapped ·
 * code free ⇒ ledger created (isSystem · OPERATING) then mapped · code held by the shop's own ledger, or by a ledger another key of a different
 * meaning is mapped to (coa ledgerAdoptableForKey · audit 1214 M1) ⇒ left unmapped (posting refuses MAPPING_MISSING).
 * createMany skipDuplicates + re-read ⇒ concurrent callers end with one row each.
 */
export async function ensurePayrollLedgersInTx(ctx: GlCtx, tx: Tx): Promise<{ mapped: string[]; created: string[]; unmapped: string[] }> {
  const out = { mapped: [] as string[], created: [] as string[], unmapped: [] as string[] };
  const have = new Set(
    (await tx.accountMapping.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, key: { in: PAYROLL_ACCOUNTS.map((a) => a.key) } }, select: { key: true } })).map((m) => m.key),
  );
  const defaults = ledgerKeyDefaults(PAYROLL_ACCOUNTS); // audit 1214 M1 ▸ ห้ามยึดบัญชีของผังบัญชี/ร้านที่รหัสชนแต่ความหมายต่าง ◂
  for (const acc of PAYROLL_ACCOUNTS) {
    if (have.has(acc.key)) continue;
    const read = () => tx.accountLedger.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, code: acc.code }, select: { id: true, name: true, type: true, isSystem: true, archivedAt: true } });
    let l = await read();
    if (!l) {
      const made = await tx.accountLedger.createMany({
        data: [{ tenantId: ctx.tenantId, systemId: ctx.systemId, code: acc.code, name: acc.ledgerName, nameEn: acc.nameEn, type: acc.type, cashflowActivity: "OPERATING", isSystem: true, description: "สร้างโดยระบบเงินเดือน (HR) สำหรับลงบัญชีเงินเดือน — รอผู้ตรวจบัญชียืนยันรหัส/ชื่อบัญชี" }],
        skipDuplicates: true,
      });
      if (made.count === 1) out.created.push(acc.code);
      l = await read();
    }
    const maps = l ? await tx.accountMapping.findMany({ where: { systemId: ctx.systemId, accountId: l.id }, select: { key: true, accountId: true } }) : [];
    if (l && ledgerAdoptableForKey(acc.key, { ...l, type: String(l.type) }, maps, defaults)) {
      await tx.accountMapping.createMany({ data: [{ tenantId: ctx.tenantId, systemId: ctx.systemId, key: acc.key, accountId: l.id }], skipDuplicates: true });
      have.add(acc.key);
      out.mapped.push(acc.key);
    } else out.unmapped.push(acc.key);
  }
  return out;
}

/** accrual entry of one payroll run — GENERAL/ADJUST · dated `day` (12:00 ICT) · key hr-payroll#<runId>#accrual · all-zero ⇒ entryId null */
export async function postPayrollAccrualJV(
  ctx: GlCtx,
  input: { runId: string; periodKey: string; day: string; amounts: PayrollAccrualAmounts; postedById?: string | null },
  tx: Tx,
): Promise<PayrollPostResult> {
  const date = payrollDayDate(input?.day);
  const amounts = input?.amounts;
  if (!payrollRunIdOk(input?.runId) || !payrollPeriodOk(input?.periodKey) || !date || !amounts) return payrollFail("BAD_INPUT", PAYROLL_GL_TEXT.badInput);
  for (const [, , f] of PAYROLL_TEMPLATE) if (!Number.isSafeInteger(amounts[f] ?? 0) || (amounts[f] ?? 0) < 0) return payrollFail("BAD_INPUT", PAYROLL_GL_TEXT.badInput);
  const hit = await payrollKeyInTx(ctx, input.runId, "accrual", tx);
  if (hit) return hit;
  const rows = payrollAccrualTemplate(amounts);
  if (rows.length === 0) return { ok: true, entryId: null, reused: false };
  const ids = await payrollLedgerIdsInTx(ctx, rows.map((r) => r.key), tx);
  if (!ids.ok) return payrollFail(ids.code ?? "MAPPING_MISSING", ids.text);
  const gate = await payrollPeriodGateInTx(ctx, date, tx);
  if (gate) return gate;
  const b = new Book(ctx, tx);
  for (const r of rows) (r.side === "DR" ? b.dr : b.cr).call(b, ids.ids.get(r.key)!, r.amountSatang, r.note);
  const e = await commitEntry(
    ctx,
    { book: "GENERAL", journal: "ADJUST", date, refType: PAYROLL_REF_TYPE, refId: input.runId, event: "accrual", memo: PAYROLL_GL_TEXT.accrualMemo.replace("{p}", input.periodKey), source: "AUTO", postedById: input.postedById ?? undefined },
    b,
    tx,
  );
  return { ok: true, entryId: e.id, reused: false };
}

/** pay entry — PAYMENTS/PAYMENT · Dr salaries payable / Cr the chosen money account of THIS book (not archived · useForPay) · net 0 ⇒ entryId null */
export async function postPayrollPayJV(
  ctx: GlCtx,
  input: { runId: string; periodKey: string; day: string; netSatang: number; financeAccountId: string | null; postedById?: string | null },
  tx: Tx,
): Promise<PayrollPostResult> {
  const date = payrollDayDate(input?.day);
  if (!payrollRunIdOk(input?.runId) || !payrollPeriodOk(input?.periodKey) || !date || !Number.isSafeInteger(input?.netSatang) || input.netSatang < 0) return payrollFail("BAD_INPUT", PAYROLL_GL_TEXT.badInput);
  const hit = await payrollKeyInTx(ctx, input.runId, "pay", tx);
  if (hit) return hit;
  if (input.netSatang === 0) return { ok: true, entryId: null, reused: false };
  const fa = typeof input.financeAccountId === "string" && input.financeAccountId
    ? await tx.accountFinance.findFirst({ where: { id: input.financeAccountId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { type: true, ledgerAccountId: true, archivedAt: true, useForPay: true } })
    : null;
  if (!fa || fa.archivedAt || !fa.useForPay) return payrollFail("PAY_ACCOUNT", PAYROLL_GL_TEXT.payAccount);
  let moneyLedger: string | null = null;
  if (fa.ledgerAccountId) {
    const l = await tx.accountLedger.findFirst({ where: { id: fa.ledgerAccountId, tenantId: ctx.tenantId, systemId: ctx.systemId, archivedAt: null }, select: { id: true } });
    moneyLedger = l?.id ?? null;
  } else {
    const m = await tx.accountMapping.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, key: fa.type === "CASH" ? "CASH" : "BANK" }, select: { account: { select: { id: true, systemId: true, archivedAt: true } } } });
    moneyLedger = m?.account && m.account.systemId === ctx.systemId && !m.account.archivedAt ? m.account.id : null; // never SUSPENSE
  }
  if (!moneyLedger) return payrollFail("PAY_ACCOUNT", PAYROLL_GL_TEXT.payAccount);
  const ids = await payrollLedgerIdsInTx(ctx, ["PAYROLL_SALARY_PAYABLE"], tx);
  if (!ids.ok) return payrollFail(ids.code ?? "MAPPING_MISSING", ids.text);
  const gate = await payrollPeriodGateInTx(ctx, date, tx);
  if (gate) return gate;
  const b = new Book(ctx, tx);
  b.dr(ids.ids.get("PAYROLL_SALARY_PAYABLE")!, input.netSatang, "จ่ายเงินเดือนค้างจ่าย (สุทธิ)");
  b.cr(moneyLedger, input.netSatang, "จ่ายเงินเดือนสุทธิ");
  const e = await commitEntry(
    ctx,
    { book: "PAYMENTS", journal: "PAYMENT", date, refType: PAYROLL_REF_TYPE, refId: input.runId, event: "pay", memo: PAYROLL_GL_TEXT.payMemo.replace("{p}", input.periodKey), source: "AUTO", postedById: input.postedById ?? undefined },
    b,
    tx,
  );
  return { ok: true, entryId: e.id, reused: false };
}

/** reverse a v2 run's entries in ITS book: pay first, then accrual (reverseEntry — mirror lines, its own key/date rule) */
export async function reversePayrollRunJV(ctx: GlCtx, runId: string, reason: string, tx: Tx): Promise<{ payEntryId: string | null; accrualEntryId: string | null; reversalEntryIds: string[] }> {
  const out = { payEntryId: null as string | null, accrualEntryId: null as string | null, reversalEntryIds: [] as string[] };
  for (const ev of ["pay", "accrual"] as const) {
    const e = await tx.accountJournalEntry.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, idempotencyKey: `${PAYROLL_REF_TYPE}#${runId}#${ev}` }, select: { id: true, status: true } });
    if (!e) continue;
    if (e.status !== "POSTED") throw Object.assign(new Error("PAYROLL_ENTRY_NOT_POSTED"), { code: "PAYROLL_ENTRY_NOT_POSTED" }); // fix r1 F3: reversed by someone else ⇒ refuse, never accept silently
    if (ev === "pay") out.payEntryId = e.id;
    else out.accrualEntryId = e.id;
    const rv = await reverseEntry(ctx, e.id, reason, tx);
    if ("entryId" in rv) out.reversalEntryIds.push(rv.entryId);
  }
  return out;
}

// audit 1214 REL §5 ▸ hr/** อ่านตารางบัญชีผ่านฟังก์ชันของบัญชีเท่านั้น (สัญญา HR H3.7 S1.4) — เดิม SQL ตรงใน hr/payroll.ts + hr/filings/service.ts ◂
type RawReader = { $queryRaw: Tx["$queryRaw"] };
/** สมุด (systemId) ที่ถือใบสำคัญนี้ของร้าน · ไม่พบ = null — reverseRun รุ่น 1 กลับ JV ที่สมุดที่ลงจริง (audit 1214 กลาง 18) */
export async function journalEntryBookOf(tenantId: string, entryId: string): Promise<string | null> {
  if (!tenantId || !entryId) return null;
  return (await prisma.$queryRaw<{ s: string }[]>`SELECT "systemId" AS "s" FROM "AccountJournalEntry" WHERE "id" = ${entryId} AND "tenantId" = ${tenantId}`)[0]?.s ?? null;
}
/** วันจ่ายจริงของรอบเงินเดือน = วันที่ของใบสำคัญจ่าย (refType hr-payroll · คีย์ …#pay · POSTED · ใบที่สร้างล่าสุด) ต่อ runId — ใน tx ของผู้เรียก
 *  (audit 1214 B2: ภ.ง.ด.1/1ก ตามวันจ่ายจริง) · รอบที่ไม่มีใบจ่าย = ไม่อยู่ใน Map */
/**
 * TAXOPT-REVIEW ข้อ 9 ▸ ลงรายการลงวันที่ `day` (YYYY-MM-DD) ในสมุดนี้ได้ไหม (อ่านอย่างเดียว · ด่านเดียวกับตอนลง: งวดปิด · ล็อกก่อนวันที่) —
 *   ให้ HR บอกล่วงหน้าก่อนกลับรายการรอบเดิม แทนการไปล้มตอนอนุมัติรอบใหม่ ◂
 */
export async function bookDayOpen(tenantId: string, bookId: string, day: string): Promise<{ ok: true } | { ok: false; reason: "PERIOD_CLOSED" | "PERIOD_LOCKED" }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { ok: true };
  const p = await prisma.accountPeriod.findFirst({ where: { tenantId, systemId: bookId, periodKey: day.slice(0, 7) }, select: { status: true } });
  if (p?.status === "CLOSED") return { ok: false, reason: "PERIOD_CLOSED" };
  const s = await prisma.accountSettings.findFirst({ where: { tenantId, systemId: bookId }, select: { lockBeforeDate: true } });
  if (s?.lockBeforeDate && isLockedDate(s.lockBeforeDate, new Date(`${day}T12:00:00+07:00`))) return { ok: false, reason: "PERIOD_LOCKED" };
  return { ok: true };
}

export async function payrollPayDatesInTx(tenantId: string, runIds: string[], tx: RawReader): Promise<Map<string, Date>> {
  const ids = [...new Set(runIds.filter(Boolean))];
  if (!tenantId || ids.length === 0) return new Map();
  const rows = await tx.$queryRaw<{ r: string; d: Date }[]>`
    SELECT DISTINCT ON (e."refId") e."refId" AS "r", e."date" AS "d"
    FROM "AccountJournalEntry" e
    WHERE e."tenantId" = ${tenantId} AND e."refType" = ${PAYROLL_REF_TYPE} AND e."refId" = ANY(${ids}::text[])
      AND e."status"::text = 'POSTED' AND e."idempotencyKey" LIKE '%#pay'
    ORDER BY e."refId", e."createdAt" DESC`;
  return new Map(rows.map((x) => [x.r, x.d]));
}

/** fix r1 F3 — state of a run's accrual / pay entry in its book (pay refuses unless the accrual is still POSTED) */
export async function payrollEntryStateInTx(ctx: GlCtx, runId: string, tx: Tx): Promise<{ accrual: string | null; pay: string | null }> {
  const st = async (ev: "accrual" | "pay") => (await tx.accountJournalEntry.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, idempotencyKey: `${PAYROLL_REF_TYPE}#${runId}#${ev}` }, select: { status: true } }))?.status ?? null;
  return { accrual: await st("accrual"), pay: await st("pay") };
}

/** money accounts of a book the owner may pick to pay salaries (not archived · useForPay) — settings + mark-paid dialog */
export async function payrollPayAccountsOf(tenantId: string, bookId: string): Promise<{ id: string; name: string; type: string }[]> {
  if (!tenantId || !bookId) return [];
  const rows = await prisma.accountFinance.findMany({
    where: { tenantId, systemId: bookId, archivedAt: null, useForPay: true },
    select: { id: true, name: true, type: true },
    orderBy: [{ type: "asc" }, { name: "asc" }],
  });
  return rows.map((r) => ({ id: r.id, name: r.name, type: String(r.type) }));
}

/** v1 one-step JV with a posting key (Q2 controller ruling — closes the v1 orphan: JV committed, then the link failed ⇒ the retry
 *  finds and links the same entry instead of posting a second one). Lines/book/refType identical to postPayrollJV (AccountManualJV ·
 *  PAYMENTS · 6000/6000/1010/2100/2130); refId = runId; event = HR_PAYROLL_V1:<figures> ⇒ the same figures reuse the entry, changed
 *  figures (draft recomputed after a failed link) post a new one and the stale unlinked entry of that run is reversed in the same tx. */
export async function postPayrollV1KeyedJV(ctx: GlCtx, runId: string, input: PayrollPostingInput, tx?: Tx): Promise<{ entryId: string }> {
  return withTx(tx, async (db) => {
    if (!payrollRunIdOk(runId)) throw new Error(PAYROLL_GL_TEXT.badInput);
    await ensureAccounting(ctx, db as Tx);
    const ledgers = await db.accountLedger.findMany({ where: { systemId: ctx.systemId, code: { in: ["6000", "1010", "2100", "2130"] } }, select: { id: true, code: true } });
    const idByCode = new Map(ledgers.map((l) => [l.code, l.id]));
    const acctId = (code: string): string => {
      const id = idByCode.get(code);
      if (!id) throw new Error(`ไม่พบบัญชี ${code} ในผังบัญชี`);
      return id;
    };
    const ssoPayable = input.ssoEmployeeSatang + input.ssoEmployerSatang;
    const raw = [
      { accountId: acctId("6000"), debit: input.grossSatang, credit: 0, note: "เงินเดือน" },
      { accountId: acctId("6000"), debit: input.ssoEmployerSatang, credit: 0, note: "เงินสมทบประกันสังคม (นายจ้าง)" },
      { accountId: acctId("1010"), debit: 0, credit: input.netSatang, note: "เงินเดือนสุทธิ (จ่ายผ่านธนาคาร)" },
      { accountId: acctId("2100"), debit: 0, credit: ssoPayable, note: "ประกันสังคมค้างนำส่ง (ลูกจ้าง+นายจ้าง)" },
      { accountId: acctId("2130"), debit: 0, credit: input.whtSatang, note: "ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภงด.1)" },
    ];
    // the same refusals as postManualJV (v1 behaviour kept: a negative total is refused, not flipped)
    const lines = raw.filter((l) => (l.debit ?? 0) !== 0 || (l.credit ?? 0) !== 0);
    if (lines.length < 2) throw new Error("JV ต้องมีอย่างน้อย 2 บรรทัด");
    let dr = 0;
    let cr = 0;
    for (const l of lines) {
      if (l.debit < 0 || l.credit < 0) throw new Error("บรรทัด JV ติดลบไม่ได้");
      dr += l.debit;
      cr += l.credit;
    }
    if (dr !== cr) throw new Error(jvUnbalancedMessage(dr, cr));
    const figures = `${input.periodKey}:${Number.isFinite(input.payDate?.getTime?.()) ? input.payDate.toISOString().slice(0, 10) : "-"}:${input.grossSatang}:${input.ssoEmployeeSatang}:${input.ssoEmployerSatang}:${input.whtSatang}:${input.netSatang}`;
    const prefix = `AccountManualJV#${runId}#HR_PAYROLL_V1:`;
    const mine = await db.accountJournalEntry.findMany({
      where: { tenantId: ctx.tenantId, refType: "AccountManualJV", refId: runId, idempotencyKey: { startsWith: prefix } },
      select: { id: true, systemId: true, status: true, reversalOfId: true, idempotencyKey: true },
      orderBy: { createdAt: "asc" },
    });
    let event = `HR_PAYROLL_V1:${figures}`;
    const live = (e: (typeof mine)[number]) => e.status === "POSTED" && !e.reversalOfId && !mine.some((x) => x.reversalOfId === e.id);
    const sameFigures = (k: string | null) => k === `${prefix}${figures}` || !!k?.startsWith(`${prefix}${figures}:`);
    const reuse = mine.find((e) => sameFigures(e.idempotencyKey) && e.systemId === ctx.systemId && live(e));
    for (const e of mine) {
      // a stale entry of this run that nothing links (the run is APPROVED with no journalEntryId while we post) ⇒ reverse it in its own book
      if (e.id !== reuse?.id && live(e)) await reverseEntry({ tenantId: ctx.tenantId, systemId: e.systemId }, e.id, "รายการเงินเดือนที่ลงไว้แต่ไม่ได้ผูกกับรอบจ่าย (ลงใหม่ตามตัวเลขปัจจุบัน)", db as Tx);
    }
    if (reuse) return { entryId: reuse.id };
    for (let n = 2; mine.some((e) => e.idempotencyKey === `AccountManualJV#${runId}#${event}`); n += 1) event = `HR_PAYROLL_V1:${figures}:${n}`;
    const b = new Book(ctx, db);
    for (const l of lines) {
      if (l.debit > 0) b.dr(l.accountId, l.debit, l.note);
      if (l.credit > 0) b.cr(l.accountId, l.credit, l.note);
    }
    const entry = await commitEntry(
      ctx,
      { book: "PAYMENTS", journal: "ADJUST", date: input.payDate, refType: "AccountManualJV", refId: runId, event, memo: `เงินเดือนงวด ${input.periodKey}`, source: "MANUAL" },
      b,
      db,
    );
    return { entryId: entry.id };
  });
}
// ◂ HR H3.7

// ═══════════════════ SVC D.2 ▸ หอพัก — ขาบัญชีของ facade หอ (เพิ่มล้วน · ไม่แตะฟังก์ชันเดิม) ═══════════════════
// ผู้เรียก = service.ts บล็อก "SVC D.2" (ในธุรกรรมของผู้เรียกเสมอ · ล็อกกันซ้ำถือไว้แล้ว) · ทุก JV ผ่าน commitEntry (สมดุล · งวด · ล็อกวันที่ · คีย์กันซ้ำทั้งร้าน)
//   · รับเงินเกินบิล  = refType DormPaymentExcess · refId = คีย์ของผู้เรียก · event DOC:<docId>  ⇒ Dr เงิน / Cr DEPOSIT_RECEIVED (2110 เงินรับล่วงหน้า)
//   · เงินประกันผู้เช่า = refType DormSecurityDeposit · refId = <unitId>:<leaseId> · event RECEIVE:<คีย์> / SETTLE:<คีย์>
//       ขาบัญชีประกันมี note = DORM_DEPOSIT_LEG_NOTE ไว้แสดงผลเท่านั้น — ยอดถือคิดจากคีย์ JV + สถานะ (dormDepositHeldByBook) ไม่ใช่จากข้อความ

export const DORM_DEPOSIT_REF_TYPE = "DormSecurityDeposit";
export const DORM_EXCESS_REF_TYPE = "DormPaymentExcess";
/** mapping key ของบัญชีเงินประกันผู้เช่า — ⚠️ J4 (ผู้ตรวจบัญชี) ยังไม่ยืนยันรหัส/ชื่อ · ไม่อยู่ในผังตั้งต้น (สร้าง lazy) */
export const TENANT_SECURITY_DEPOSIT_KEY = "TENANT_SECURITY_DEPOSIT";
export const DORM_DEPOSIT_LEG_NOTE = "เงินประกันผู้เช่า (หอพัก)";
const TENANT_DEPOSIT_CODES = ["2140", "2141", "2142", "2143", "2144", "2145", "2146", "2147", "2148", "2149"];
export type DormMoneyChannel = "CASH" | "TRANSFER" | "PROMPTPAY";

/** ข้อมูลบอกเหตุผลที่ระบบหอปฏิเสธจากชั้นบัญชี (ข้อความไทย) — ผู้เรียกแปลงเป็นโค้ดของ facade */
export class DormGlReject extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export const dormLeaseRef = (unitId: string, leaseId: string): string => `${unitId}:${leaseId}`;

/**
 * บัญชีเงินประกันผู้เช่าของสมุด (หนี้สิน) — มี mapping แล้วใช้ตาม mapping (ร้านย้ายได้) · ไม่มี = สร้างครั้งแรกที่ใช้ (lazy)
 *   รหัส 2140 · ถูกใช้แล้วโดยบัญชีที่ไม่ใช่ของเรา (ไม่มี mapping ชี้) ⇒ รหัสว่างตัวแรกใน 2141–2149 · ห้ามลงบัญชีของร้านที่ชนรหัส
 *   unique (systemId, code) / (systemId, key) ที่ฐาน + createMany skipDuplicates แล้วอ่านซ้ำ ⇒ พร้อมกันได้บัญชีเดียว
 */
export async function ensureTenantDepositLedgerInTx(ctx: GlCtx, tx: Tx): Promise<string> {
  const mapped = async () => (await tx.accountMapping.findFirst({ where: { systemId: ctx.systemId, key: TENANT_SECURITY_DEPOSIT_KEY }, select: { accountId: true } }))?.accountId ?? null;
  const hit = await mapped();
  if (hit) return hit;
  const taken = new Set(
    (await tx.accountLedger.findMany({ where: { systemId: ctx.systemId, code: { in: TENANT_DEPOSIT_CODES } }, select: { code: true } })).map((l) => l.code),
  );
  const code = TENANT_DEPOSIT_CODES.find((c) => !taken.has(c));
  if (!code)
    throw new DormGlReject("ACCOUNT_SETUP", "รหัสบัญชี 2140–2149 ถูกใช้ครบแล้ว — สร้างบัญชีเงินประกันผู้เช่า (หนี้สิน) ในผังบัญชีเอง แล้วผูกที่หน้าการลงบัญชีอัตโนมัติ");
  // พร้อมกัน (สองหน่วยในสมุดเดียว): createMany skipDuplicates รอ unique (systemId, code) / (systemId, key) ของอีกฝั่ง commit แล้วข้าม ⇒ อ่านซ้ำได้แถวเดียวกัน (ไม่ใช้ raw SQL)
  await tx.accountLedger.createMany({
    data: [{
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      code,
      name: "เงินประกันรับจากผู้เช่า",
      nameEn: "Tenant Security Deposits",
      type: "LIABILITY",
      cashflowActivity: "OPERATING",
      isSystem: true,
      description: "เงินประกันที่รับจากผู้เช่าหอพัก (หนี้สิน · คืนเมื่อย้ายออก หรือหักกับใบแจ้งหนี้ที่ค้าง) — รอตรวจ: รหัส/ชื่อบัญชีรอผู้ตรวจบัญชียืนยัน (J4)",
    }],
    skipDuplicates: true,
  });
  const ledger = await tx.accountLedger.findFirst({ where: { systemId: ctx.systemId, code }, select: { id: true, type: true, name: true } });
  // รหัสนี้กลายเป็นบัญชีของร้านระหว่างทาง (ไม่ใช่ของเรา) ⇒ ไม่ลงบัญชีของร้าน — ให้ลองใหม่ (รอบหน้าเลือกรหัสถัดไป)
  if (!ledger || ledger.type !== "LIABILITY" || ledger.name !== "เงินประกันรับจากผู้เช่า")
    throw new DormGlReject("ACCOUNT_SETUP", "ตั้งบัญชีเงินประกันผู้เช่าไม่สำเร็จเพราะรหัสบัญชีชนกัน — ลองใหม่อีกครั้ง");
  await tx.accountMapping.createMany({ data: [{ tenantId: ctx.tenantId, systemId: ctx.systemId, key: TENANT_SECURITY_DEPOSIT_KEY, accountId: ledger.id }], skipDuplicates: true });
  const final = await mapped();
  if (!final) throw new Error("ตั้ง mapping บัญชีเงินประกันผู้เช่าไม่สำเร็จ");
  return final;
}

async function entryRef(db: Tx, id: string): Promise<{ entryId: string; entryNo: string }> {
  const e = await db.accountJournalEntry.findUnique({ where: { id }, select: { id: true, docNo: true } });
  if (!e) throw new Error("ไม่พบใบสำคัญที่เพิ่งบันทึก");
  return { entryId: e.id, entryNo: e.docNo };
}

/** รับเงินเกินยอดคงค้างของใบแจ้งหนี้หอ: Dr เงิน (ช่องทางเดียวกับการรับชำระ) / Cr 2110 เงินรับล่วงหน้า — ไม่ใช่รายได้ ไม่ใช่เงินประกัน */
export async function postDormPaymentExcess(
  ctx: GlCtx,
  o: { key: string; docId: string; docNo: string | null; date: Date; amountSatang: number; channel: DormMoneyChannel; financeAccountId: string | null; contactId: string | null },
  tx: Tx,
): Promise<{ entryId: string; entryNo: string }> {
  const b = new Book(ctx, tx);
  b.dr(await financeLedgerId(ctx, o.financeAccountId, o.channel, tx), o.amountSatang, "รับเงินเกินยอดใบแจ้งหนี้");
  b.cr(await b.id("DEPOSIT_RECEIVED"), o.amountSatang, "เงินรับล่วงหน้า (รับเกินยอดใบแจ้งหนี้หอพัก)", o.contactId ?? undefined);
  const e = await commitEntry(
    ctx,
    { book: "RECEIPTS", journal: "PAYMENT", date: o.date, refType: DORM_EXCESS_REF_TYPE, refId: o.key, event: `DOC:${o.docId}`, memo: `รับเงินเกินยอดใบแจ้งหนี้ ${o.docNo ?? ""} — เก็บเป็นเงินรับล่วงหน้า`.trim() },
    b,
    tx,
  );
  return entryRef(tx, e.id);
}

/** รับเงินประกันผู้เช่า: Dr เงิน / Cr บัญชีเงินประกัน (หนี้สิน) — JV เดียว · ไม่มี VAT · ไม่มีรายได้ */
export async function postDormDepositReceive(
  ctx: GlCtx,
  o: { unitId: string; leaseId: string; key: string; date: Date; amountSatang: number; channel: DormMoneyChannel; financeAccountId: string | null; contactId: string | null; memo?: string | null },
  tx: Tx,
): Promise<{ entryId: string; entryNo: string }> {
  const depId = await ensureTenantDepositLedgerInTx(ctx, tx);
  const b = new Book(ctx, tx);
  b.dr(await financeLedgerId(ctx, o.financeAccountId, o.channel, tx), o.amountSatang, "รับเงินประกันผู้เช่า");
  b.cr(depId, o.amountSatang, DORM_DEPOSIT_LEG_NOTE, o.contactId ?? undefined);
  const e = await commitEntry(
    ctx,
    { book: "RECEIPTS", journal: "PAYMENT", date: o.date, refType: DORM_DEPOSIT_REF_TYPE, refId: dormLeaseRef(o.unitId, o.leaseId), event: `RECEIVE:${o.key}`, memo: o.memo?.trim() || "รับเงินประกันผู้เช่า (หอพัก)" },
    b,
    tx,
  );
  return entryRef(tx, e.id);
}

/**
 * ยอดเงินประกันที่ถือของสัญญา **ทุกสมุดของร้าน** แยกตาม สมุด → บัญชี (F4 · F8: ไม่ผูกกับข้อความ note)
 *   นับเฉพาะ JV หอที่ยังมีผล (status POSTED · ไม่ใช่ตัวกลับรายการ — JV ปิดที่ถูกถอยด้วย reverseSecurityDepositSettlement มี status REVERSED ⇒ ไม่นับทั้งคู่)
 *   ชนิดรายการดูจากคีย์ JV ตรงตัว (`DormSecurityDeposit#<unit>:<lease>#RECEIVE:<คีย์>` / `#SETTLE:<คีย์>`):
 *   รับ = + ขาเครดิต (ขาเดียวที่เครดิตคือบัญชีประกัน) · ปิด = − ขาเดบิต (ขาเดียวที่เดบิตคือบัญชีประกัน)
 *   contacts = ผู้ติดต่อบนขาประกันของ JV รับ ต่อสมุด (ผูกผู้เช่า — F3)
 */
export async function dormDepositHeldByBook(
  db: Db, tenantId: string, unitId: string, leaseId: string,
): Promise<Map<string, { byAccount: Map<string, number>; total: number; contacts: Set<string> }>> {
  const refId = dormLeaseRef(unitId, leaseId);
  const es = await db.accountJournalEntry.findMany({
    where: { tenantId, refType: DORM_DEPOSIT_REF_TYPE, refId, status: "POSTED", reversalOfId: null },
    select: { systemId: true, idempotencyKey: true, lines: { select: { accountId: true, debit: true, credit: true, contactId: true } } },
  });
  const recv = `${DORM_DEPOSIT_REF_TYPE}#${refId}#RECEIVE:`;
  const settle = `${DORM_DEPOSIT_REF_TYPE}#${refId}#SETTLE:`;
  const out = new Map<string, { byAccount: Map<string, number>; total: number; contacts: Set<string> }>();
  for (const e of es) {
    const k = e.idempotencyKey ?? "";
    const isRecv = k.startsWith(recv);
    if (!isRecv && !k.startsWith(settle)) continue;
    const book = out.get(e.systemId) ?? { byAccount: new Map<string, number>(), total: 0, contacts: new Set<string>() };
    for (const l of e.lines) {
      const v = isRecv ? l.credit : -l.debit;
      if (v === 0) continue;
      book.byAccount.set(l.accountId, (book.byAccount.get(l.accountId) ?? 0) + v);
      book.total += v;
      if (isRecv && l.contactId) book.contacts.add(l.contactId);
    }
    out.set(e.systemId, book);
  }
  return out;
}

/**
 * ปิดเงินประกัน = JV เดียว: Dr บัญชีประกัน (ยอดถือทั้งหมด ตามบัญชีที่ถือ) / Cr 1100 ต่อใบที่หัก (ผู้ติดต่อของใบ) / Cr เงิน (ส่วนที่คืน)
 *   ผู้เรียกคิดยอดใต้ล็อกสัญญา+ล็อกเอกสารแล้ว · Σheld = Σapplied + refund (commitEntry ตรวจสมดุลซ้ำ)
 */
export async function postDormDepositSettle(
  ctx: GlCtx,
  o: {
    unitId: string; leaseId: string; key: string; date: Date;
    held: { accountId: string; amountSatang: number }[];
    applied: { docNo: string | null; contactId: string | null; amountSatang: number }[];
    refundSatang: number; channel: DormMoneyChannel; financeAccountId: string | null; memo?: string | null;
  },
  tx: Tx,
): Promise<{ entryId: string; entryNo: string }> {
  const b = new Book(ctx, tx);
  for (const h of o.held) b.dr(h.accountId, h.amountSatang, DORM_DEPOSIT_LEG_NOTE);
  for (const a of o.applied) if (a.amountSatang > 0) b.cr(await b.id("AR"), a.amountSatang, `หักเงินประกันชำระใบแจ้งหนี้ ${a.docNo ?? ""}`.trim(), a.contactId ?? undefined);
  if (o.refundSatang > 0) b.cr(await financeLedgerId(ctx, o.financeAccountId, o.channel, tx), o.refundSatang, "คืนเงินประกันผู้เช่า");
  const e = await commitEntry(
    ctx,
    { book: "GENERAL", journal: "DOC", date: o.date, refType: DORM_DEPOSIT_REF_TYPE, refId: dormLeaseRef(o.unitId, o.leaseId), event: `SETTLE:${o.key}`, memo: o.memo?.trim() || "ปิดเงินประกันผู้เช่า (หัก + คืน รายการเดียว)" },
    b,
    tx,
  );
  return entryRef(tx, e.id);
}
// ◂ SVC D.2

// ═══════════════════ SVC D.13 ▸ ยอดเงินประกันถือหลายสัญญาในคำสั่งเดียว (อ่านอย่างเดียว · เพิ่มล้วน · หนี้ N+1 ของ D.5) ═══════════════════
//   กติกาเดียวกับ dormDepositHeldByBook ทุกข้อ (ทุกสมุดของร้าน · POSTED · ไม่ใช่ตัวกลับรายการ · ชนิดจากคีย์ JV ตรงตัว) — ต่างแค่ refId in [...]
export async function dormDepositHeldMany(tenantId: string, unitId: string, leaseIds: readonly string[], db: Db = prisma): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const ids = [...new Set(leaseIds)];
  if (!ids.length) return out;
  const byRef = new Map(ids.map((id) => [dormLeaseRef(unitId, id), id] as const));
  const es = await db.accountJournalEntry.findMany({
    where: { tenantId, refType: DORM_DEPOSIT_REF_TYPE, refId: { in: [...byRef.keys()] }, status: "POSTED", reversalOfId: null },
    select: { refId: true, idempotencyKey: true, lines: { select: { debit: true, credit: true } } },
  });
  for (const e of es) {
    const leaseId = e.refId ? byRef.get(e.refId) : undefined;
    if (!leaseId) continue;
    const k = e.idempotencyKey ?? "";
    const isRecv = k.startsWith(`${DORM_DEPOSIT_REF_TYPE}#${e.refId}#RECEIVE:`);
    if (!isRecv && !k.startsWith(`${DORM_DEPOSIT_REF_TYPE}#${e.refId}#SETTLE:`)) continue;
    let v = 0;
    for (const l of e.lines) v += isRecv ? l.credit : -l.debit;
    out.set(leaseId, (out.get(leaseId) ?? 0) + v);
  }
  return out;
}
// ◂ SVC D.13

// ─────────────────── ACC T5.7 (เลน 2) ▸ ค่าเผื่อหนี้สงสัยจะสูญ ───────────────────
/**
 * ตั้ง/ปรับค่าเผื่อหนี้สงสัยจะสูญ — delta > 0: Dr หนี้สงสัยจะสูญ / Cr ค่าเผื่อ · delta < 0: กลับข้าง (ลดค่าเผื่อ)
 *   ใบสำคัญ refType "AccountDoubtfulAllowance" (refId = คีย์ของการตั้งครั้งนั้น) · ไม่แก้แถวเดิม (ปรับครั้งใหม่ = ใบใหม่)
 */
export async function postDoubtfulAllowance(ctx: GlCtx, o: { key: string; date: Date; delta: number; memo?: string; postedById?: string }, tx?: Tx): Promise<{ entryId: string } | { skipped: true }> {
  if (o.delta === 0) return { skipped: true };
  return withTx(tx, async (db) => {
    if (await alreadyPosted(ctx, `AccountDoubtfulAllowance#${o.key}#ALLOWANCE`, db)) return { skipped: true };
    const b = new Book(ctx, db);
    b.dr(await b.id("DOUBTFUL_EXPENSE"), o.delta, "หนี้สงสัยจะสูญ");
    b.cr(await b.id("DOUBTFUL_ALLOWANCE"), o.delta, "ค่าเผื่อหนี้สงสัยจะสูญ");
    const entry = await commitEntry(ctx, { book: "GENERAL", journal: "ADJUST", date: o.date, refType: "AccountDoubtfulAllowance", refId: o.key, event: "ALLOWANCE", memo: o.memo ?? "ตั้งค่าเผื่อหนี้สงสัยจะสูญ", postedById: o.postedById }, b, db);
    return { entryId: entry.id };
  });
}

/** เที่ยงคืนต้นวันถัดไปตามเวลาไทยของวันที่ (ขอบบนแบบไม่รวม) */
export function bkkDayEndExclusive(d: Date): Date {
  const b = new Date(d.getTime() + 7 * 3_600_000);
  return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth(), b.getUTCDate() + 1) - 7 * 3_600_000);
}

/** ยอดค่าเผื่อหนี้สงสัยจะสูญคงเหลือ (เครดิต) ณ สิ้นวัน (เวลาไทย) ของวันที่ */
export async function doubtfulAllowanceBalance(ctx: GlCtx, at: Date, tx?: Tx): Promise<number> {
  const db = tx ?? prisma;
  const m = await db.accountMapping.findFirst({ where: { systemId: ctx.systemId, key: "DOUBTFUL_ALLOWANCE" }, select: { accountId: true } });
  if (!m) return 0;
  const a = await db.accountJournalLine.aggregate({ where: { systemId: ctx.systemId, accountId: m.accountId, entry: { date: { lt: bkkDayEndExclusive(at) } } }, _sum: { debit: true, credit: true } });
  return (a._sum.credit ?? 0) - (a._sum.debit ?? 0);
}

/** ACC T5.7 ▸ ยกเลิกการตัดหนี้สูญ: กลับ JV ส่วน VAT ที่พัก (ref ตัวใบ) ของรายการนั้น — JV ของรายการเองกลับด้วย reverseFor ตามเดิม */
export async function reverseBadDebtVat(ctx: GlCtx, documentId: string, paymentId: string, reason: string, tx?: Tx): Promise<void> {
  const db = tx ?? prisma;
  const e = await db.accountJournalEntry.findFirst({ where: { systemId: ctx.systemId, idempotencyKey: `AccountDocument#${documentId}#BADDEBT_VAT:${paymentId}` }, select: { id: true } });
  if (e) await reverseEntry(ctx, e.id, reason, tx);
}

/**
 * ACC T5c (เลน 2) ▸ หนี้สูญได้รับคืน — Dr เงิน (บัญชีที่รับจริง) / Cr หนี้สูญได้รับคืน (รายได้) · ไม่แตะลูกหนี้ (ใบเดิมปิดไปแล้วด้วยการตัดหนี้สูญ)
 *   ใบสำคัญ refType "AccountBadDebtRecovery" · ยกเลิก = reverseFor (กลับรายการ ไม่แก้แถว)
 */
export async function postBadDebtRecovery(ctx: GlCtx, recoveryId: string, tx?: Tx): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    const r = await db.accountBadDebtRecovery.findFirst({ where: { id: recoveryId, systemId: ctx.systemId }, select: { id: true, date: true, amount: true, channel: true, financeAccountId: true, voidedAt: true, document: { select: { contactId: true, docNo: true } } } });
    if (!r) throw new Error("ไม่พบรายการรับคืนหนี้สูญ");
    if (r.voidedAt) return { skipped: true };
    if (await alreadyPosted(ctx, `AccountBadDebtRecovery#${r.id}#RECOVERY`, db)) return { skipped: true };
    const b = new Book(ctx, db);
    const cashId = await financeLedgerId(ctx, r.financeAccountId, r.channel, db);
    b.dr(cashId, r.amount, "รับเงินหนี้สูญได้รับคืน");
    b.cr(await b.id("BAD_DEBT_RECOVERED"), r.amount, `หนี้สูญได้รับคืน ${r.document?.docNo ?? ""}`.trim(), r.document?.contactId ?? undefined);
    const entry = await commitEntry(ctx, { book: "RECEIPTS", journal: "PAYMENT", date: r.date, refType: "AccountBadDebtRecovery", refId: r.id, event: "RECOVERY", memo: "หนี้สูญได้รับคืน" }, b, db);
    await db.accountBadDebtRecovery.update({ where: { id: r.id }, data: { entryId: entry.id } });
    return { entryId: entry.id };
  });
}

/** ACC T5.7 ▸ ธุรกรรมของโมดูลบัญชีที่ต้องเขียนเอกสาร + ลงบัญชีพร้อมกัน (ผู้เรียกไม่ต้องลาก prisma ดิบ — fitness F5.1) */
export function runAccountTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}

// ─────────────────────────────── ACC T6.9 (เลน 2 · T6b) ▸ ตลาดออนไลน์ ───────────────────────────────

/** บัญชีที่ T6.9 ใช้ (สร้างในสมุดเมื่อใช้ครั้งแรก + ผูก mapping — ไม่เพิ่มในผังเริ่มต้นของทุกร้าน) */
export const MARKETPLACE_LEDGERS: Record<string, { code: string; name: string; nameEn: string; type: "ASSET" | "EXPENSE" }> = {
  MKT_CLEARING_SHOPEE: { code: "1141", name: "บัญชีพักแพลตฟอร์ม Shopee", nameEn: "Shopee Clearing", type: "ASSET" },
  MKT_CLEARING_LAZADA: { code: "1142", name: "บัญชีพักแพลตฟอร์ม Lazada", nameEn: "Lazada Clearing", type: "ASSET" },
  MKT_CLEARING_TIKTOK: { code: "1143", name: "บัญชีพักแพลตฟอร์ม TikTok Shop", nameEn: "TikTok Shop Clearing", type: "ASSET" },
  MKT_CLEARING_OTHER: { code: "1144", name: "บัญชีพักแพลตฟอร์มขายออนไลน์อื่น", nameEn: "Other Marketplace Clearing", type: "ASSET" },
  MKT_FEE: { code: "6520", name: "ค่าธรรมเนียม/คอมมิชชันแพลตฟอร์มขายออนไลน์", nameEn: "Marketplace Fees and Commission", type: "EXPENSE" },
  MKT_SHIPPING: { code: "6530", name: "ค่าขนส่งที่แพลตฟอร์มเรียกเก็บ", nameEn: "Marketplace Shipping Charges", type: "EXPENSE" },
};

async function ensureMappedLedger(ctx: GlCtx, db: Db, key: string): Promise<string> {
  const def = MARKETPLACE_LEDGERS[key];
  if (!def) throw new Error(`ไม่รู้จักบัญชี ${key}`);
  const m = await db.accountMapping.findFirst({ where: { systemId: ctx.systemId, key }, select: { accountId: true } });
  if (m) return m.accountId;
  const led =
    (await db.accountLedger.findFirst({ where: { systemId: ctx.systemId, code: def.code }, select: { id: true } })) ??
    (await db.accountLedger.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, code: def.code, name: def.name, nameEn: def.nameEn, type: def.type, isSystem: true }, select: { id: true } }));
  await db.accountMapping.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, key, accountId: led.id } });
  return led.id;
}

export type MarketplacePostInput = {
  importId: string;
  platform: "SHOPEE" | "LAZADA" | "TIKTOK" | "OTHER";
  date: Date;
  /** ยอดขายเต็มก่อนหักค่าธรรมเนียม หักส่วนลดของร้านแล้ว (รวม VAT ถ้าจด) */
  saleGross: number;
  outputVat: number;
  /** ค่าธรรมเนียม + คอมมิชชัน (รวม VAT) · ค่าขนส่ง (รวม VAT) */
  feeGross: number;
  shippingGross: number;
  /** ภาษีซื้อที่ลงได้ (มีใบกำกับของแพลตฟอร์มแล้วเท่านั้น · 0 = ไม่ลง) */
  feeInputVat: number;
  shippingInputVat: number;
  payout: number;
  bankLedgerId: string | null;
  memo: string;
  postedById?: string | null;
};

/** ลงบัญชีการนำเข้า 1 ไฟล์ = 1 ใบสำคัญ (idempotent ต่อ importId) — Dr พัก / Cr รายได้+ภาษีขาย · Dr ค่าธรรมเนียม(+ภาษีซื้อ) / Cr พัก · Dr ธนาคาร / Cr พัก */
export async function postMarketplaceSettlement(ctx: GlCtx, o: MarketplacePostInput, tx?: Tx): Promise<{ entryId: string } | { skipped: true }> {
  return withTx(tx, async (db) => {
    if (await alreadyPosted(ctx, `AccountMarketplaceImport#${o.importId}#POST`, db)) return { skipped: true as const };
    await ensureAccounting(ctx, db as Tx);
    const b = new Book(ctx, db);
    const clearing = await ensureMappedLedger(ctx, db, `MKT_CLEARING_${o.platform}`);
    const fee = await ensureMappedLedger(ctx, db, "MKT_FEE");
    const ship = await ensureMappedLedger(ctx, db, "MKT_SHIPPING");
    b.dr(clearing, o.saleGross, "ยอดขายผ่านแพลตฟอร์ม (เต็มก่อนหักค่าธรรมเนียม)");
    b.cr(await b.id("INCOME_GOODS"), o.saleGross - o.outputVat, "รายได้ขายผ่านแพลตฟอร์ม");
    if (o.outputVat) b.cr(await b.id("VAT_OUTPUT"), o.outputVat, "ภาษีขาย");
    if (o.feeGross) {
      b.dr(fee, o.feeGross - o.feeInputVat, "ค่าธรรมเนียม/คอมมิชชันแพลตฟอร์ม");
      if (o.feeInputVat) b.dr(await b.id("VAT_INPUT"), o.feeInputVat, "ภาษีซื้อค่าธรรมเนียมแพลตฟอร์ม (มีใบกำกับ)");
      b.cr(clearing, o.feeGross, "หักค่าธรรมเนียมจากยอดโอน");
    }
    if (o.shippingGross) {
      b.dr(ship, o.shippingGross - o.shippingInputVat, "ค่าขนส่งที่แพลตฟอร์มเรียกเก็บ");
      if (o.shippingInputVat) b.dr(await b.id("VAT_INPUT"), o.shippingInputVat, "ภาษีซื้อค่าขนส่ง (มีใบกำกับ)");
      b.cr(clearing, o.shippingGross, "หักค่าขนส่งจากยอดโอน");
    }
    if (o.payout && o.bankLedgerId) {
      b.dr(o.bankLedgerId, o.payout, "เงินโอนจากแพลตฟอร์ม");
      b.cr(clearing, o.payout, "เงินโอนจากแพลตฟอร์ม");
    }
    const e = await commitEntry(ctx, { book: "SALES", journal: "DOC", date: o.date, refType: "AccountMarketplaceImport", refId: o.importId, event: "POST", memo: o.memo, ...(o.postedById ? { postedById: o.postedById } : {}) }, b, db);
    return { entryId: e.id };
  });
}
