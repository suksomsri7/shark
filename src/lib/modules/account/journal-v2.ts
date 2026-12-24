// journal-v2.ts — สมุดรายวัน V2 (WO 6.2 · DESIGN-SPEC-V2 §11.2 · เฟรม g16-journal.png)
//
// ของเดิมที่ "ห้ามเขียนใหม่" และไฟล์นี้แค่ห่อ:
//   gl.postManualJV  — validate Σdebit = Σcredit + ≥2 บรรทัด + งวดเปิด + เลขรัน + idempotencyKey
//   gl.reverseEntry  — กลับรายการ (immutable · ซ้ำไม่เบิ้ล · งวดปิดเลื่อนไปงวดเปิดถัดไป)
// ที่เพิ่มในนี้: query ฝั่ง server ของหน้ารายการ (แท็บ/ตัวกรอง/ค้นหา/หน้า) + ธง ⚑ ต้องตรวจ
//
// 🔴 ใช้ `tenantDb(ctx)` ไม่ใช่ `prisma` ตรง ๆ — fitness F5.1 นับไฟล์ในโมดูลที่ import prisma (baseline 45 · ratchet ลงอย่างเดียว)

import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ข้อความตามสวิตช์ AI ของเราเอง ◂
import { tenantDb } from "@/lib/core/db";
import type { AccountJournalBook, AccountLedgerType, Prisma } from "@prisma/client";
import { ledgerRunning, type LedgerRunningRow } from "./coa";
import { postManualJV, reverseEntry, DORM_DEPOSIT_REF_TYPE, DORM_EXCESS_REF_TYPE } from "./gl"; // SVC D.2 F7 ◂
import { checkNotLocked } from "./policy"; // §9.3 ล็อกข้อมูลก่อนวันที่
import { safeReason } from "./errors";
import { filedLedgerIdsInTx, decide } from "./filed-guard";
import { legalWarning, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { accountNow } from "./clock";
import { bookRuleFrom, loadBookLegal } from "./legal-values";
import { bkkYmdOf, jvContentWarnings, jvLateWarnings, type JvEntityKind, type JvLateRules } from "./jv-rules";

export type JournalCtx = { tenantId: string; systemId: string };
import { clampSearch } from "./search-input";
import { ciContains } from "@/lib/core/ci-equals"; // CRM C5.5-fix8 ▸ คำค้นไม่มี wildcard รั่ว ◂

// ─────────────────── ป้ายไทย (แหล่งเดียว — UI + ข้อสอบใช้ตัวนี้) ───────────────────

/** แท็บตาม `book` ตาม §11.2 / g16: ทั้งหมด · ซื้อ · ขาย · จ่าย · รับ · ทั่วไป (ลำดับตามเฟรม) */
export const JOURNAL_TABS = [
  { key: "ALL", label: "ทั้งหมด", book: null },
  { key: "PURCHASES", label: "ซื้อ", book: "PURCHASES" },
  { key: "SALES", label: "ขาย", book: "SALES" },
  { key: "PAYMENTS", label: "จ่าย", book: "PAYMENTS" },
  { key: "RECEIPTS", label: "รับ", book: "RECEIPTS" },
  { key: "GENERAL", label: "ทั่วไป", book: "GENERAL" },
] as const satisfies readonly { key: string; label: string; book: AccountJournalBook | null }[];
import { accountDocHref } from "./doc-links";
import { isPayrollEntry, maskedJournalLine, PAYROLL_MASK_LABEL, payrollMatcher } from "./payroll-mask"; // audit 1214 A2 (มติข้อ 12) ◂

export type JournalTabKey = (typeof JOURNAL_TABS)[number]["key"];

export const BOOK_LABEL: Record<AccountJournalBook, string> = {
  SALES: "ขาย",
  PURCHASES: "ซื้อ",
  RECEIPTS: "รับ",
  PAYMENTS: "จ่าย",
  GENERAL: "ทั่วไป",
};

export const JOURNAL_TYPE_LABEL: Record<string, string> = {
  DOC: "เอกสาร",
  PAYMENT: "ชำระเงิน",
  ADJUST: "ปรับปรุง",
  REVERSAL: "กลับรายการ",
  DEPRECIATION: "ค่าเสื่อม",
  OPENING: "ยอดยกมา",
};

/** แปลง key ของแท็บ → book (null = ทุกเล่ม) · ค่าที่ไม่รู้จัก = ทุกเล่ม (กัน query string มั่ว) */
export function bookOfTab(tab: string | undefined): AccountJournalBook | null {
  const t = JOURNAL_TABS.find((x) => x.key === tab);
  return (t?.book ?? null) as AccountJournalBook | null;
}

export const JOURNAL_PAGE_SIZE = 20;

// ─────────────────── ป้ายชื่อ "อ้างอิงเอกสาร" (คอลัมน์ที่ 5 ของ g16) ───────────────────

/** refType ที่ลิงก์ออกไปหน้าเอกสารได้จริง → path segment ของหน้ารายละเอียด */
export type JournalRefLink = { label: string; href: string | null };

// ─────────────────── 1) หน้ารายการ (server-side ทั้งหมด) ───────────────────

export type JournalListRow = {
  id: string;
  docNo: string;
  date: Date;
  /** WO B4 additive — งวดบัญชีที่ใบนี้ถูกบันทึกจริง ("YYYY-MM") · ไม่ใช่เดือนของ `date` เสมอไป */
  periodKey: string;
  book: AccountJournalBook;
  bookLabel: string;
  journal: string;
  memo: string | null;
  status: "POSTED" | "REVERSED";
  needsReview: boolean;
  flagNote: string | null;
  source: "AUTO" | "MANUAL";
  /** ผู้บันทึก — ชื่อผู้ใช้ · null = ระบบลงให้ (แสดง "ระบบ") */
  postedByName: string | null;
  /** WO B4 additive — id ของผู้บันทึก (REST ส่ง `createdBy{id,name}`) */
  postedById: string | null;
  /** อ้างอิงเอกสาร: ป้าย + ลิงก์ (null = ไม่มีปลายทางให้คลิก) */
  ref: JournalRefLink | null;
  // ── WO B4 (REST) additive: อ้างอิงแบบ "ข้อมูลดิบ" — หน้าจอใช้ `ref` (มี href) · API ใช้ 3 ช่องนี้
  //    (ห้ามส่ง href ออก API — เป็น path ของหน้าจอเรา ไม่ใช่ทรัพยากรของผู้เรียก)
  refType: string | null;
  refId: string | null;
  /** เลขที่เอกสารต้นทาง (เฉพาะ refType = AccountDocument) */
  refDocNo: string | null;
  /** ใบนี้ถูกกลับรายการไปแล้ว */
  reversed: boolean;
  /** ใบนี้เป็น "ขากลับ" ของใบอื่น */
  isReversal: boolean;
  totalDebit: number;
  totalCredit: number;
  lines: JournalLineRow[];
  /** audit 1214 A2 ▸ ใบสำคัญเงินเดือนที่ผู้ดูไม่มีสิทธิ์ดูรายละเอียด — บรรทัดรวมเป็นบรรทัดเดียว · คำอธิบายเป็นป้ายจำกัดสิทธิ์ */
  payrollMasked?: boolean;
};

/** audit 1214 A2 ▸ ใบสำคัญเงินเดือน → บรรทัดเดียว (ยอดรวมใบเท่าเดิม) · คำอธิบาย/ธงหมายเหตุ = ป้าย */
function maskPayrollRow<R extends JournalListRow>(r: R): R {
  return { ...r, memo: PAYROLL_MASK_LABEL, flagNote: r.flagNote ? PAYROLL_MASK_LABEL : null, lines: [maskedJournalLine(r.id, r.totalDebit, r.totalCredit)], payrollMasked: true };
}

export type JournalLineRow = {
  id: string;
  /** WO B4 additive — REST ส่ง `account{id,code,name}` (หน้าจอใช้แค่ code/name) */
  accountId: string;
  code: string;
  name: string;
  note: string | null;
  contactName: string | null;
  debit: number;
  credit: number;
  /** บัญชีพัก 9999 — ตาราง g16 ติด ⚠ ท้ายชื่อบัญชี */
  suspense: boolean;
};

export type JournalListResult = {
  rows: JournalListRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  /** ตัวนับต่อแท็บ (ภายใต้ตัวกรองวันที่/ค้นหา/⚑ เดียวกัน — แต่ไม่รวมตัวกรอง book) */
  tabCounts: Record<string, number>;
  /** แถวสรุปท้ายตาราง (ทั้งชุดผลลัพธ์ ไม่ใช่แค่หน้านี้) */
  sumDebit: number;
  sumCredit: number;
};

export type JournalListInput = {
  book?: string;
  /** วันที่เริ่ม (YYYY-MM-DD เวลาไทย) */
  from?: string;
  /** วันที่สิ้นสุด (YYYY-MM-DD เวลาไทย · รวมทั้งวัน) */
  to?: string;
  /** ค้นหาเลขที่ JV / คำอธิบาย */
  q?: string;
  /** true = เฉพาะรายการที่ติดธง ⚑ ต้องตรวจ */
  needsReview?: boolean;
  page?: number;
  pageSize?: number;
  /** audit 1214 A2 ▸ ผู้ดูมี hr.payroll.read — ไม่ส่ง/false = ใบสำคัญเงินเดือนเหลือบรรทัดเดียว (payroll-mask.ts) */
  showPayroll?: boolean;
};

const TZ = "Asia/Bangkok";

/** "YYYY-MM-DD" (เวลาไทย) → Date ที่เที่ยงคืนของวันนั้นตามเวลาไทย */
export function bkkDayStart(dayKey: string): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, -7, 0, 0));
}
/** ขอบบนแบบ exclusive: เที่ยงคืนของวันถัดไป (ใช้ `date < cutoff` — รายการทั้งวันสุดท้ายต้องนับครบ) */
export function bkkDayEndExclusive(dayKey: string): Date {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1, -7, 0, 0));
}
// ── ช่วงวันที่แบบสำเร็จรูป (g16: "ช่วงวันที่: เดือนนี้ ▾") ────────────────────────────
// 🔴 ทุกตัวเป็น **ช่วงเต็มงวด** (1 → วันสุดท้ายของงวด) ไม่ใช่ "ถึงวันนี้" — สมุดรายวันเป็นรายการตามวันที่เอกสาร
//    ถ้าตัดที่ "วันนี้" ใบที่ลงวันที่ล่วงหน้าในเดือนเดียวกันจะหายไปเงียบ ๆ (ตัวนับแท็บก็เพี้ยนตาม)
// 🔴 คิดจากสตริงปฏิทินไทย (`en-CA` + TZ) ล้วน — ห้ามใช้ getMonth()/getDay() ของ Date ตรง ๆ (กับดักวันไทยบน UTC)
export const JOURNAL_RANGE_PRESETS = [
  { key: "this_month", label: "เดือนนี้" },
  { key: "last_month", label: "เดือนก่อน" },
  { key: "this_quarter", label: "ไตรมาสนี้" },
  { key: "this_year", label: "ปีนี้" },
] as const;

export type JournalRangeKey = (typeof JOURNAL_RANGE_PRESETS)[number]["key"];

const pad2 = (n: number) => String(n).padStart(2, "0");
/** วันสุดท้ายของเดือน (m = 1–12) — `Date.UTC(y, m, 0)` = "วันที่ 0 ของเดือนถัดไป" = วันสุดท้ายของเดือน m */
const lastDayOfMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function journalRangeOf(key: JournalRangeKey, now: Date): { from: string; to: string } {
  const today = now.toLocaleDateString("en-CA", { timeZone: TZ }); // yyyy-mm-dd ตามเวลาไทย
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  const span = (y1: number, m1: number, y2: number, m2: number) => ({
    from: `${y1}-${pad2(m1)}-01`,
    to: `${y2}-${pad2(m2)}-${pad2(lastDayOfMonth(y2, m2))}`,
  });
  switch (key) {
    case "last_month": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      return span(py, pm, py, pm);
    }
    case "this_quarter": {
      const q1 = Math.floor((m - 1) / 3) * 3 + 1;
      return span(y, q1, y, q1 + 2);
    }
    case "this_year":
      return span(y, 1, y, 12);
    default:
      return span(y, m, y, m);
  }
}

/** ช่วง from/to ที่ได้มา ตรงกับ preset ตัวไหน — ไม่ตรงสักตัว = "custom" (โชว์ช่องวันที่ 2 ช่อง) */
export function journalRangeKeyOf(from: string, to: string, now: Date): JournalRangeKey | "custom" {
  for (const p of JOURNAL_RANGE_PRESETS) {
    const r = journalRangeOf(p.key, now);
    if (r.from === from && r.to === to) return p.key;
  }
  return "custom";
}

/** CRM C5.4-N ▸ คำค้นที่หน้าตาเป็นเลขที่ใบสำคัญเต็ม (เช่น `SV-2026-10-1234`) — ถ้ามีรายการเลขนี้จริง ค้นแบบตรงตัว
 *  (เลขไม่รีเซ็ตรายเดือนแล้ว ⇒ พอเลยหลัก 9999 การค้นแบบ "มีคำนี้อยู่" จะเจอ `…-12345` ปนมาด้วย) ◂ */
const FULL_JOURNAL_NO = /^(SV|PV|RV|PY|JV)-\d{4}-\d{2}-\d{4,}$/i;

function whereOf(ctx: JournalCtx, input: JournalListInput, withBook: boolean, exactDocNo = false): Prisma.AccountJournalEntryWhereInput {
  const book = withBook ? bookOfTab(input.book) : null;
  const q = clampSearch(input.q);
  return {
    systemId: ctx.systemId,
    ...(book ? { book } : {}),
    ...(input.needsReview ? { needsReview: true } : {}),
    ...(input.from || input.to
      ? {
          date: {
            ...(input.from ? { gte: bkkDayStart(input.from) } : {}),
            ...(input.to ? { lt: bkkDayEndExclusive(input.to) } : {}),
          },
        }
      : {}),
    ...(q && exactDocNo
      ? { docNo: q }
      : q
      ? {
          OR: [
            { docNo: ciContains(q) },
            { memo: ciContains(q) },
          ],
        }
      : {}),
  };
}

/**
 * รายการสมุดรายวันแบบแบ่งหน้า — กรอง/เรียง/นับ **ฝั่ง server ทั้งหมด** (ห้าม take 500 มากรองในหน้า)
 * รวมทุกสถานะ (POSTED + REVERSED) เหมือน reports.ts — ใบที่ถูกกลับรายการยังต้องเห็นคู่กับขากลับ
 */
export async function listJournalPaged(ctx: JournalCtx, input: JournalListInput = {}): Promise<JournalListResult> {
  const db = tenantDb(ctx);
  const pageSize = Math.min(Math.max(1, input.pageSize ?? JOURNAL_PAGE_SIZE), 200);
  const page = Math.max(1, input.page ?? 1);
  const q = clampSearch(input.q);
  const exact =
    FULL_JOURNAL_NO.test(q) &&
    !!(await db.accountJournalEntry.findFirst({ where: { systemId: ctx.systemId, docNo: q }, select: { id: true } }));
  const where = whereOf(ctx, input, true, exact);
  const whereNoBook = whereOf(ctx, input, false, exact);

  // 🔴 WO 9.3 (งบ query): เดิมมี `count({ where })` อีก 1 คำสั่ง — แต่ groupBy ด้านล่างนับ "ต่อเล่ม"
  //    ภายใต้ตัวกรองชุดเดียวกัน (ต่างแค่ไม่ใส่ book) และ `book` เป็นคอลัมน์บังคับ (ไม่มี null)
  //    ⇒ total = ยอดของเล่มที่กรอง (หรือผลรวมทุกเล่มเมื่อดูแท็บ "ทั้งหมด") หาได้จาก groupBy ตรง ๆ
  const [grouped, entries, sums] = await Promise.all([
    db.accountJournalEntry.groupBy({ by: ["book"], where: whereNoBook, _count: { _all: true } }),
    db.accountJournalEntry.findMany({
      where,
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        docNo: true,
        date: true,
        periodKey: true,
        book: true,
        journal: true,
        memo: true,
        status: true,
        needsReview: true,
        flagNote: true,
        source: true,
        postedById: true,
        refType: true,
        refId: true,
        idempotencyKey: true, // audit 1214 A2 ▸ จับ JV มือของระบบเงินเดือน ◂
        reversalOfId: true,
        reversedBy: { select: { id: true } },
        lines: {
          select: {
            id: true,
            debit: true,
            credit: true,
            note: true,
            contactId: true,
            accountId: true,
            account: { select: { code: true, name: true } },
          },
        },
      },
    }),
    db.accountJournalLine.aggregate({ where: { systemId: ctx.systemId, entry: where }, _sum: { debit: true, credit: true } }),
  ]);

  const tabCounts: Record<string, number> = { ALL: 0 };
  for (const g of grouped) {
    tabCounts[g.book] = g._count._all;
    tabCounts.ALL += g._count._all;
  }
  for (const t of JOURNAL_TABS) tabCounts[t.key] ??= 0;
  const bookFilter = bookOfTab(input.book);
  const total = bookFilter ? (tabCounts[bookFilter] ?? 0) : tabCounts.ALL;

  // ป้าย/ลิงก์ของคอลัมน์ "อ้างอิงเอกสาร" + ชื่อผู้บันทึก + ชื่อผู้ติดต่อ — โหลดเป็นชุด (กัน N+1)
  const docIds = entries.filter((e) => e.refType === "AccountDocument" && e.refId).map((e) => e.refId!);
  const userIds = [...new Set(entries.map((e) => e.postedById).filter((x): x is string => !!x))];
  const contactIds = [
    ...new Set(entries.flatMap((e) => e.lines.map((l) => l.contactId)).filter((x): x is string => !!x)),
  ];
  // 🔴 WO 9.3: **คงด่าน `ids.length ?` ไว้ตามเดิม** — ข้ามคิวรีเมื่อไม่มี id ให้หา คือของดีต่อประสิทธิภาพ
  //    (เคยมีรอบหนึ่งที่แก้ให้ "ยิงเสมอด้วย id ปลอม" เพื่อให้ตัวนับของด่าน N+1 เท่ากันเป๊ะ — นั่นคือการ
  //    ทำให้ของจริงแย่ลงเพื่อเอาใจข้อสอบ ⇒ แก้ที่ข้อสอบแทน: `qc-acc-v2-perf` P3 เทียบ pageSize 50 กับ 100
  //    ซึ่งชุด id ไม่ว่างทั้งคู่ ⇒ จับ "คิวรีต่อแถว" ได้จริงโดยไม่ลงโทษด่านที่ข้ามคิวรีเปล่า)
  const [docs, users, contacts] = await Promise.all([
    docIds.length
      ? db.accountDocument.findMany({ where: { id: { in: docIds } }, select: { id: true, docNo: true, docType: true } })
      : Promise.resolve([]),
    userIds.length
      ? db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : Promise.resolve([]),
    contactIds.length
      ? db.accountContact.findMany({ where: { id: { in: contactIds } }, select: { id: true, name: true } })
      : Promise.resolve([]),
  ]);
  const docById = new Map(docs.map((d) => [d.id, d]));
  const userById = new Map(users.map((u) => [u.id, u.name]));
  const contactById = new Map(contacts.map((c) => [c.id, c.name]));

  const isPay = input.showPayroll ? () => false : await payrollMatcher(ctx.tenantId, entries); // audit 1214 RV3 (M1) ▸ + รอบจ่ายที่ผูกใบ/ใบกลับรายการ ◂
  const rows: JournalListRow[] = entries.map((e) => {
    const row = listRowOf(e);
    return isPay(e) ? maskPayrollRow(row) : row;
  });
  function listRowOf(e: (typeof entries)[number]): JournalListRow {
    const doc = e.refId ? docById.get(e.refId) : undefined;
    const ref: JournalRefLink | null = doc
      ? { label: doc.docNo ?? "(ยังไม่มีเลขที่)", href: accountDocHref("", doc.docType, doc.id) } // UR8: path สัมพัทธ์จากตัวสร้างกลาง
      : e.refType === "PosSale" && e.refId
        ? { label: `PosSale-${e.refId.slice(-8)}`, href: null }
        : null;
    return {
      id: e.id,
      docNo: e.docNo,
      date: e.date,
      periodKey: e.periodKey,
      book: e.book,
      bookLabel: BOOK_LABEL[e.book],
      journal: e.journal,
      memo: e.memo,
      status: e.status,
      needsReview: e.needsReview,
      flagNote: e.flagNote,
      source: e.source,
      postedByName: e.postedById ? (userById.get(e.postedById) ?? null) : null,
      postedById: e.postedById,
      ref,
      refType: e.refType,
      refId: e.refId,
      refDocNo: doc?.docNo ?? null,
      reversed: !!e.reversedBy,
      isReversal: !!e.reversalOfId,
      totalDebit: e.lines.reduce((s, l) => s + l.debit, 0),
      totalCredit: e.lines.reduce((s, l) => s + l.credit, 0),
      lines: e.lines.map((l) => ({
        id: l.id,
        accountId: l.accountId,
        code: l.account.code,
        name: l.account.name,
        note: l.note,
        contactName: l.contactId ? (contactById.get(l.contactId) ?? null) : null,
        debit: l.debit,
        credit: l.credit,
        suspense: l.account.code === "9999",
      })),
    };
  }

  return {
    rows,
    total,
    page,
    pageSize,
    pageCount: Math.max(1, Math.ceil(total / pageSize)),
    tabCounts,
    sumDebit: sums._sum.debit ?? 0,
    sumCredit: sums._sum.credit ?? 0,
  };
}

// ─────────────────── 2) JV มือ (modal g16-journal-modal.png) ───────────────────

export type ManualJvLineInput = {
  accountId: string;
  /** สตางค์ (จำนวนเต็ม) */
  debit: number;
  credit: number;
  contactId?: string | null;
  note?: string | null;
};

export type ManualJvInput = {
  /** "YYYY-MM-DD" เวลาไทย */
  dateKey: string;
  book?: AccountJournalBook;
  memo?: string | null;
  lines: ManualJvLineInput[];
  postedById?: string;
  /** ไฟล์แนบที่อัปโหลดไว้แล้ว (AccountAttachment.id) — ผูกเข้ากับ JV หลังสร้างสำเร็จ */
  attachmentIds?: string[];
  /** audit 1214 S-L1 ▸ คีย์ของการกดบันทึกครั้งนี้ (ฟอร์มสุ่มให้ตอนเปิด) — ส่งซ้ำ (กดสองครั้ง/เน็ตสะดุดแล้วส่งใหม่) = ได้ใบเดิม ไม่ลงซ้ำ */
  submitKey?: string | null;
  /** ACC T4.1 ▸ อนุมัติพร้อมบันทึก — ผู้อนุมัติ (ผู้ใช้/คีย์ API) · ไม่ส่ง = ยังไม่อนุมัติ (อนุมัติทีหลังที่ approveJournalEntry) ◂ */
  approvedById?: string | null;
};

export type ManualJvResult =
  | {
      ok: true;
      entryId: string;
      docNo: string;
      /** ACC T1.9 ▸ คำเตือนแจ้งให้ทราบ (JV แตะบัญชีภาษี) · T4.1 ▸ ลงช้า · ไม่มีเอกสารประกอบ · ยังไม่อนุมัติ · คำอธิบาย (ยืนยันแล้ว) ◂ */
      warnings: LegalWarning[];
      approved: boolean;
      /** audit 1214 S-L1 ▸ คีย์กดบันทึกเดิม = ใบเดิม (ไม่ได้ลงใหม่) */
      duplicate?: boolean;
    }
  | { ok: false; reason: string };

/** ACC T4.1 ▸ ข้อความธงของ "บันทึกร่าง" — อนุมัติแล้วระบบปลดธงนี้ให้ (ธงที่คนติดเองด้วยเหตุผลอื่นไม่แตะ) ◂ */
export const JV_DRAFT_FLAG_NOTE = "ร่าง — รอตรวจสอบก่อนปิดงวด";

/** ACC T4.1 ▸ ค่ากฎลงรายการช้าของสมุด ณ วันที่ + ประเภทผู้ประกอบการ + สถานะ VAT (คิวรี 2 ครั้ง) ◂ */
export async function jvRulesOf(ctx: JournalCtx, date: Date): Promise<{ rules: JvLateRules; entityKind: JvEntityKind; vatRegistered: boolean }> {
  const [legal, settings] = await Promise.all([
    loadBookLegal(ctx),
    tenantDb(ctx).accountSettings.findFirst({ where: { systemId: ctx.systemId }, select: { vatRegistered: true } }),
  ]);
  const j = bookRuleFrom(legal, "JOURNAL_ENTRY_DAYS", date);
  const l = bookRuleFrom(legal, "LEDGER_POST_DAYS_AFTER_MONTH", date);
  const c = bookRuleFrom(legal, "CASH_REPORT_WORKING_DAYS", date);
  return {
    rules: {
      journalDays: j.value,
      journalSource: j.row?.source,
      ledgerDays: l.value,
      ledgerSource: l.row?.source,
      cashWorkingDays: c.value,
      cashSource: c.row?.source,
    },
    entityKind: legal.entityKind,
    vatRegistered: settings?.vatRegistered ?? false,
  };
}

/** ผลรวมเดบิต/เครดิตของบรรทัดที่ "มีค่า" — ใช้ทั้งฝั่ง client (แถบสมดุล) และฝั่ง server */
export function jvTotals(lines: ManualJvLineInput[]): { debit: number; credit: number; balanced: boolean } {
  const used = lines.filter((l) => (l.debit || 0) !== 0 || (l.credit || 0) !== 0);
  const debit = used.reduce((s, l) => s + (l.debit || 0), 0);
  const credit = used.reduce((s, l) => s + (l.credit || 0), 0);
  return { debit, credit, balanced: debit === credit && debit > 0 && used.length >= 2 };
}

/** ตรวจอินพุตแบบไม่แตะ DB (ใช้ซ้ำได้ทั้ง client และข้อสอบ) — คืนข้อความไทยข้อแรกที่ผิด · null = ผ่าน */
export function validateManualJv(input: ManualJvInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.dateKey ?? "")) return "กรุณาระบุวันที่ให้ถูกต้อง";
  const used = input.lines.filter((l) => l.accountId && ((l.debit || 0) !== 0 || (l.credit || 0) !== 0));
  if (used.length < 2) return "ต้องมีบรรทัดรายการอย่างน้อย 2 บรรทัด";
  for (const l of used) {
    if (!l.accountId) return "ทุกบรรทัดต้องเลือกบัญชี";
    if ((l.debit || 0) < 0 || (l.credit || 0) < 0) return "จำนวนเงินติดลบไม่ได้";
    if ((l.debit || 0) > 0 && (l.credit || 0) > 0) return "บรรทัดเดียวลงทั้งเดบิตและเครดิตไม่ได้";
  }
  const t = jvTotals(used);
  if (t.debit !== t.credit) return "ยังไม่สมดุล — เดบิตรวมต้องเท่ากับเครดิตรวม";
  if (t.debit === 0) return "จำนวนเงินต้องมากกว่า 0";
  return null;
}

/**
 * สร้าง JV ด้วยมือ — ห่อ `gl.postManualJV` (ตัวนั้นเป็นคนตัดสินสมดุล/งวดปิด/เลขรัน)
 * เพิ่มด่านที่ gl ไม่รู้: บัญชีต้องอยู่ในร้านนี้ · ยังไม่ถูกปิดใช้งาน · ผู้ติดต่อต้องอยู่ในร้านนี้ (กัน IDOR)
 * คืน `{ok:false, reason}` เป็นภาษาไทยแทนการโยน — หน้าเรียกเอาไปแสดงในกล่องเดิมได้เลย
 */
/**
 * audit 1214 รอบ 2 (C7) — ใบสำคัญมือที่บันทึกด้วยคีย์ส่งฟอร์มนี้แล้ว (null = ยังไม่มี/คีย์ผิดรูป)
 *   หน้าฟอร์มเรียก **ก่อนอัปโหลดไฟล์แนบ** — กดซ้ำไม่อัปโหลดไฟล์ซ้ำ (ไม่มีไฟล์กำพร้าในคลัง) · คีย์เดียวกับ createManualEntry
 */
export async function manualEntryBySubmitKey(ctx: JournalCtx, submitKey: string | null | undefined): Promise<{ id: string; docNo: string } | null> {
  if (typeof submitKey !== "string" || !/^[A-Za-z0-9_-]{8,64}$/.test(submitKey)) return null;
  return tenantDb(ctx).accountJournalEntry.findFirst({ where: { idempotencyKey: `AccountManualJV#jv-${submitKey}#MANUAL` }, select: { id: true, docNo: true } });
}

export async function createManualEntry(ctx: JournalCtx, input: ManualJvInput): Promise<ManualJvResult> {
  const invalid = validateManualJv(input);
  if (invalid) return { ok: false, reason: invalid };

  const db = tenantDb(ctx);
  // audit 1214 S-L1 ▸ กดบันทึกซ้ำด้วยคีย์เดิม = คืนใบเดิม (คีย์ entry = AccountManualJV#jv-<คีย์>#MANUAL · unique (tenantId, idempotencyKey)) ◂
  const submitKey = typeof input.submitKey === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(input.submitKey) ? input.submitKey : null;
  const jvRef = submitKey ? { refType: "AccountManualJV", refId: `jv-${submitKey}`, event: "MANUAL" } : undefined;
  const existingBySubmit = async () =>
    jvRef ? await db.accountJournalEntry.findFirst({ where: { idempotencyKey: `${jvRef.refType}#${jvRef.refId}#${jvRef.event}` }, select: { id: true, docNo: true, approvedAt: true } }) : null;
  const prior = await existingBySubmit();
  if (prior) return { ok: true, entryId: prior.id, docNo: prior.docNo, warnings: [], approved: !!prior.approvedAt, duplicate: true };
  // §9.3 ล็อกข้อมูลก่อนวันที่ — ตรวจก่อนทำอย่างอื่น (ด่านจริงอยู่ที่ gl.commitEntry แต่ตรงนี้ตอบเร็วกว่า
  // และได้ข้อความเดียวกันเป๊ะ เพราะใช้ฟังก์ชันเดียวกัน)
  const lockCheck = await checkNotLocked(ctx, input.dateKey);
  if (!lockCheck.ok) return lockCheck;
  const used = input.lines.filter((l) => l.accountId && ((l.debit || 0) !== 0 || (l.credit || 0) !== 0));

  const accountIds = [...new Set(used.map((l) => l.accountId))];
  const accounts = await db.accountLedger.findMany({
    where: { id: { in: accountIds } },
    select: { id: true, code: true, name: true, archivedAt: true },
  });
  if (accounts.length !== accountIds.length) return { ok: false, reason: "มีบรรทัดที่เลือกบัญชีนอกผังบัญชีของร้านนี้" };
  const archived = accounts.find((a) => a.archivedAt);
  if (archived) return { ok: false, reason: `บัญชี ${archived.code} ${archived.name} ถูกปิดใช้งานแล้ว` };

  const contactIds = [...new Set(used.map((l) => l.contactId).filter((x): x is string => !!x))];
  if (contactIds.length) {
    const n = await db.accountContact.count({ where: { id: { in: contactIds } } });
    if (n !== contactIds.length) return { ok: false, reason: "มีบรรทัดที่เลือกผู้ติดต่อนอกร้านนี้" };
  }

  // ACC T4.1 ▸ คำอธิบายว่าง = คำเตือนต้องกดยืนยัน (ข้อ 5 · ข้อ 11 [V]) — ด่านก่อนเขียน (โยนในบริบทการยืนยัน · ยังไม่ได้เขียนอะไร) ◂
  const content = jvContentWarnings({ memo: input.memo, hasSupportingDoc: (input.attachmentIds?.length ?? 0) > 0, approved: !!input.approvedById });
  // งวดปิดแล้ว = ความถูกต้องของข้อมูล (ปฏิเสธ) — ตอบก่อนถามยืนยันคำเตือน (ข้อความเดียวกับ gl.assertPeriodOpen) · ถามเฉพาะเมื่อมีคำเตือนต้องยืนยัน
  if (content.some((w) => w.ack)) {
    const pk = input.dateKey.slice(0, 7);
    const per = await db.accountPeriod.findFirst({ where: { systemId: ctx.systemId, periodKey: pk }, select: { status: true } });
    if (per?.status === "CLOSED") return { ok: false, reason: `งวด ${pk} ปิดแล้ว — โพสต์บัญชีไม่ได้` };
  }
  const recordAck = decide(content.filter((w) => w.ack));

  // เที่ยงวันเวลาไทย — กันวันเหลื่อมตอนแปลง TZ (แบบเดียวกับ gl.firstDayNextMonth)
  const [y, m, d] = input.dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 5, 0, 0));

  let entryId: string;
  try {
    const r = await postManualJV(ctx, {
      date,
      memo: input.memo?.trim() || undefined,
      book: input.book ?? "GENERAL",
      postedById: input.postedById,
      ...(jvRef ? { ref: jvRef } : {}),
      lines: used.map((l) => ({
        accountId: l.accountId,
        debit: l.debit || 0,
        credit: l.credit || 0,
        contactId: l.contactId ?? undefined,
        note: l.note?.trim() || undefined,
      })),
    });
    entryId = r.entryId;
  } catch (e) {
    // S-L1 ▸ สองคำขอคีย์เดียวกันแข่งกัน: ฝั่งที่ชน unique = คืนใบของฝั่งที่ชนะ
    const won = (e as { code?: string })?.code === "P2002" ? await existingBySubmit() : null;
    if (won) return { ok: true, entryId: won.id, docNo: won.docNo, warnings: [], approved: !!won.approvedAt, duplicate: true };
    return { ok: false, reason: safeReason(e, "บันทึกสมุดรายวันไม่สำเร็จ") };
  }

  if (input.attachmentIds?.length) {
    // audit 1214 S2-A (R4 ต่ำ 3) ▸ ยึดได้เฉพาะไฟล์ของสมุดนี้ที่ยังไม่ผูกกับรายการอื่น (เดิมย้ายไฟล์แนบของ JV/เอกสารอื่นมาได้) ◂
    await db.accountAttachment.updateMany({
      where: { id: { in: input.attachmentIds }, systemId: ctx.systemId, documentId: null, OR: [{ refType: null }, { refId: null }] },
      data: { refType: "AccountJournalEntry", refId: entryId },
    });
  }

  // ACC T4.1 ▸ อนุมัติพร้อมบันทึก (ผู้อนุมัติ + เวลา) · บันทึกผู้ยืนยันคำเตือนคำอธิบายว่าง ◂
  const recordedAt = accountNow();
  if (input.approvedById) {
    await db.accountJournalEntry.update({ where: { id: entryId }, data: { approvedById: input.approvedById, approvedAt: recordedAt } });
  }
  if (recordAck) await recordAck(db as unknown as Prisma.TransactionClient, ctx, { op: "account.journal.adjust", targetType: "AccountJournalEntry", targetId: entryId });

  const created = await db.accountJournalEntry.findFirst({ where: { id: entryId }, select: { docNo: true } });
  // ACC T1.9 ▸ JV มือแตะบัญชีภาษี (ตาม mapping) = รายการปรับปรุงมือ — แจ้งให้ทราบ (ไม่บล็อก · ไม่ต้องยืนยัน) ◂
  const tax = await filedLedgerIdsInTx(db as unknown as Prisma.TransactionClient, ctx.systemId);
  const taxIds = new Set(Object.entries(tax).filter(([k]) => k !== "WHT_PAYABLE").map(([, v]) => v));
  const touched = accounts.filter((a) => taxIds.has(a.id));
  const warnings = touched.length ? [legalWarning("MANUAL_JV_VAT_ACCOUNT", { accounts: touched.map((a) => `${a.code} ${a.name}`).join(", ") })] : [];
  // ACC T4.1 ▸ ลงรายการช้า (ตามประเภทผู้ประกอบการ · ค่าจากตาราง "สมุดบัญชี") + เนื้อหา (คำอธิบาย · เอกสารประกอบ · ผู้อนุมัติ) ◂
  const r = await jvRulesOf(ctx, date);
  warnings.push(...jvLateWarnings({ dateYmd: input.dateKey, recordedYmd: bkkYmdOf(recordedAt), ...r }), ...content);
  return { ok: true, entryId, docNo: created?.docNo ?? "", warnings, approved: !!input.approvedById };
}

// ─────────────────── ACC T4.1 ▸ อนุมัติ JV มือ ───────────────────

export type ApproveResult = { ok: true; entryId: string; docNo: string; approvedAt: Date; flagCleared: boolean } | { ok: false; reason: string };

/**
 * อนุมัติใบสำคัญที่บันทึกด้วยมือ — เก็บผู้อนุมัติ + เวลา (ข้อ 11 [V]) · ใบที่ติดธง "ร่าง" ของฟอร์ม = ปลดธงให้
 * ใบที่ระบบลงอัตโนมัติ (มีเอกสารต้นทาง) · ใบที่ถูกกลับรายการ · ใบที่อนุมัติแล้ว = ปฏิเสธ (ไม่ใช่เหตุผลกฎหมาย — สถานะของข้อมูล)
 */
export async function approveJournalEntry(ctx: JournalCtx, entryId: string, approverId: string): Promise<ApproveResult> {
  const db = tenantDb(ctx);
  const e = await db.accountJournalEntry.findFirst({
    where: { id: entryId },
    select: { id: true, docNo: true, source: true, status: true, approvedAt: true, needsReview: true, flagNote: true },
  });
  if (!e) return { ok: false, reason: "ไม่พบใบสำคัญนี้" };
  if (e.source !== "MANUAL") return { ok: false, reason: `${e.docNo} เป็นรายการที่ระบบลงให้จากเอกสารต้นทาง — อนุมัติที่เอกสารต้นทาง ไม่ใช่ที่สมุดรายวัน` };
  if (e.status === "REVERSED") return { ok: false, reason: `${e.docNo} ถูกกลับรายการแล้ว — อนุมัติไม่ได้` };
  if (e.approvedAt) return { ok: false, reason: `${e.docNo} อนุมัติไปแล้ว` };
  const at = accountNow();
  const clear = e.needsReview && e.flagNote === JV_DRAFT_FLAG_NOTE;
  await db.accountJournalEntry.update({
    where: { id: e.id },
    data: { approvedById: approverId, approvedAt: at, ...(clear ? { needsReview: false, flagNote: null } : {}) },
  });
  return { ok: true, entryId: e.id, docNo: e.docNo, approvedAt: at, flagCleared: clear };
}

/**
 * ACC T4.1 ▸ คำเตือนของใบสำคัญ 1 ใบ (หน้ารายละเอียด · REST journal.get ไม่เรียก — งบคิวรีคงเดิม)
 *   JV มือ: คำอธิบาย · เอกสารประกอบ · ผู้อนุมัติ · ลงช้า (วันที่รายการ เทียบ วันที่บันทึกจริง createdAt) · ระบบลงให้ = ไม่มี
 */
export async function journalEntryLegal(ctx: JournalCtx, e: Pick<JournalEntryDetail, "source" | "memo" | "date" | "createdAt" | "approvedAt" | "attachments" | "refType">): Promise<LegalWarning[]> {
  if (e.source !== "MANUAL") return [];
  const r = await jvRulesOf(ctx, e.date);
  return [
    ...jvContentWarnings({ memo: e.memo, hasSupportingDoc: e.attachments.length > 0 || e.refType === "AccountDocument", approved: !!e.approvedAt, saved: true }),
    ...jvLateWarnings({ dateYmd: bkkYmdOf(e.date), recordedYmd: bkkYmdOf(e.createdAt), ...r }),
  ];
}

/**
 * เลขที่ใบสำคัญของ entry หลายใบพร้อมกัน (WO D2) — ผู้เรียกที่ได้ `entryId` มาจากงานเบื้องหลัง
 * (ค่าเสื่อมรายเดือน · จำหน่ายสินทรัพย์) ต้องตอบผู้ใช้เป็น "เลขที่ใบสำคัญ" ไม่ใช่ id ภายใน
 * ⇒ ดึงเป็นชุดเดียว ไม่ใช่ยิง `journalEntryDetail` ทีละใบ (สินทรัพย์ 100 ตัว = 100 รอบ)
 */
export async function journalNumbersOf(ctx: JournalCtx, entryIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(entryIds.filter((x) => !!x))];
  if (ids.length === 0) return new Map();
  const rows = await tenantDb(ctx).accountJournalEntry.findMany({
    where: { id: { in: ids } },
    select: { id: true, docNo: true },
  });
  return new Map(rows.map((r) => [r.id, r.docNo]));
}

// ─────────────────── 3) กลับรายการ (§11.2) ───────────────────

export type ReverseResult = { ok: true; entryId: string; docNo: string } | { ok: false; reason: string };

/** กลับรายการใบสำคัญ — ห่อ `gl.reverseEntry` + ด่านความเป็นเจ้าของ (entry ต้องอยู่ในร้านนี้) */
export async function reverseJournalEntry(ctx: JournalCtx, entryId: string, reason: string): Promise<ReverseResult> {
  const db = tenantDb(ctx);
  const e = await db.accountJournalEntry.findFirst({
    where: { id: entryId },
    select: { id: true, status: true, docNo: true, date: true, refType: true, refId: true, source: true },
  });
  if (!e) return { ok: false, reason: "ไม่พบใบสำคัญนี้" };
  // audit 1214 S-M1 ▸ ใบที่ระบบลงให้ (เอกสาร · การรับ/จ่ายเงิน · POS · ค่าเสื่อม ฯลฯ) ผูกกับแถวต้นทาง — กลับที่สมุดอย่างเดียว
  //   = เอกสารยังออก/ยังรับเงินอยู่แต่ GL หายไป ⇒ ต้องยกเลิกที่ต้นทาง (ยกเลิกเอกสาร/ยกเลิกการชำระ) ซึ่งกลับใบสำคัญให้เอง ◂
  //   audit 1214 R9 ▸ กติกาต่อที่มา (ตาราง ledger/wo-notes/AUDIT-1214-FINDINGS.md "R9"): ค่าเสื่อมราคา (AUTO) ไม่มีทางยกเลิกที่ต้นทาง ⇒ กลับที่นี่ได้
  //   โดยถอยทะเบียนค่าเสื่อมพร้อมกัน (reverseDepreciationEntryInTx) · ใบมือที่ผูกแถวต้นทาง: ตั้งพักรายได้ = ยกเลิกที่หน้ารายได้รับล่วงหน้า ·
  //   ปรับบิล POS = ถอยที่ POS · แถว statement = กลับที่นี่ได้และแถวกลับเป็น "ยังไม่จับคู่" ในธุรกรรมเดียว · โอนระหว่างช่องทาง = กลับที่นี่ (ไม่มีทางอื่น) ◂
  const block = journalReverseBlockOf(e);
  if (block) return { ok: false, reason: `${e.docNo} ${block}` };
  // HR H3.7 ▸ fix r1 F3 (มติผู้คุมงาน — แบบเดียวกับหอพักด้านล่าง): ใบสำคัญที่ระบบเงินเดือนลง (ตั้งค้างจ่าย/จ่าย/กลับรายการ · JV รุ่น 1 ที่มีคีย์รอบ) กลับที่สมุดรายวันไม่ได้ — ถอยที่หน้าเงินเดือน (กลับรายการรอบจ่าย) ◂
  // audit 1214 RV3 (M1) ▸ JV รุ่น 1 ไม่มีคีย์ที่รอบจ่ายผูกไว้ + ใบกลับรายการของใบเงินเดือน = ใบเงินเดือนเช่นกัน ◂
  const eKey = e.refType === "AccountManualJV" ? await db.accountJournalEntry.findFirst({ where: { id: e.id }, select: { idempotencyKey: true, reversalOfId: true, book: true } }) : null;
  if (e.refType === "hr-payroll" || (e.refType === "AccountManualJV" && (await payrollMatcher(ctx.tenantId, [{ ...e, ...eKey }]))({ ...e, ...eKey }))) return { ok: false, reason: `${e.docNo} เป็นรายการบัญชีเงินเดือนที่ระบบเงินเดือนลงไว้ — กลับรายการที่สมุดรายวันไม่ได้ ให้กลับรายการรอบจ่ายที่หน้าเงินเดือน (HR › เงินเดือน) เพื่อให้รอบจ่ายกับบัญชีตรงกัน` }; // HR H3.7 ◂
  if (e.status === "REVERSED") return { ok: false, reason: `${e.docNo} ถูกกลับรายการไปแล้ว` };
  // SVC D.2 F7 ▸ ใบสำคัญของหอพัก (เงินประกันผู้เช่า · รับเงินเกินบิล) ผูกกับแถวรับชำระ/ยอดถือของสัญญา — กลับรายการตรงนี้จะทำให้เอกสารกับบัญชีไม่ตรงกัน
  //   ⇒ ปฏิเสธ ให้ถอยที่ระบบหอ (reverseSecurityDepositSettlement) · refType อื่นทั้งหมดเหมือนเดิม ◂
  if (e.refType === DORM_DEPOSIT_REF_TYPE || e.refType === DORM_EXCESS_REF_TYPE)
    return { ok: false, reason: `${e.docNo} เป็นรายการเงินของหอพัก (เงินประกันผู้เช่า/รับเงินเกินบิล) — กลับรายการที่สมุดรายวันไม่ได้ ให้ถอยที่ระบบหอพัก (ถอยการปิดเงินประกัน) เพื่อให้เอกสารกับบัญชีตรงกัน` };
  // §9.3: กลับรายการใบที่ลงวันที่ในช่วงล็อกไม่ได้
  // 🔴 ด่านใน gl.commitEntry จับไม่ได้ เพราะ reverseEntry เลื่อนวันไปงวดเปิดถัดไป (resolveOpenDate)
  const lockCheck = await checkNotLocked(ctx, e.date);
  if (!lockCheck.ok) return lockCheck;
  const note = reason.trim();
  if (note.length < 3) return { ok: false, reason: "กรุณาระบุเหตุผลในการกลับรายการ" };
  try {
    // audit 1214 R9 ▸ ที่มาที่มีแถวต้นทาง (ค่าเสื่อม · แถว statement) ถอยแถวนั้นในธุรกรรมเดียวกับการกลับรายการ — สมุดกับทะเบียน/หน้ากระทบยอดตรงกันเสมอ ◂
    const r = await db.$transaction(async (txRaw) => {
      const tx = txRaw as unknown as Prisma.TransactionClient;
      if (e.refType === DEPRECIATION_REF) await reverseDepreciationEntryInTx(ctx, tx, e);
      await reverseAssetDisposalInTx(ctx, tx, e); // audit 1214 รอบ 2 (C1) ▸ ใบขาย/ตัดจำหน่ายสินทรัพย์ ⇒ ถอยการจำหน่ายในทะเบียน ◂
      if (e.refType === "AccountBankStatementLine") await releaseStatementLineInTx(ctx, tx, e);
      const rr = await reverseEntry(ctx, entryId, note, tx as never);
      // audit 1214 B2 (R2 ต่ำ) ▸ ข้ามการกลับรายการ (แข่งกัน/สถานะเปลี่ยน) ⇒ โยนเพื่อย้อนทั้งธุรกรรม — เดิมคืน skipped แล้ว commit
      //   การลบแถวค่าเสื่อม/ถอยการจำหน่าย/ปล่อยแถว statement ไปแล้วทั้งที่ใบสำคัญยังมีผล (ทะเบียนกับ GL ไม่ตรงกัน) ◂
      if ("skipped" in rr) throw new JournalReverseSkipped();
      return rr;
    }).catch((x: unknown) => (x instanceof JournalReverseSkipped ? ({ skipped: true } as const) : Promise.reject(x)));
    if ("skipped" in r) return { ok: false, reason: "ใบสำคัญนี้กลับรายการไม่ได้ (สถานะไม่ใช่บันทึกแล้ว)" };
    const created = await db.accountJournalEntry.findFirst({ where: { id: r.entryId }, select: { docNo: true } });
    return { ok: true, entryId: r.entryId, docNo: created?.docNo ?? "" };
  } catch (err) {
    // WO 9.4 — err อาจเป็น Prisma/ระบบภายนอกดิบ ๆ (ไม่ใช่ Error ไทยที่เราโยนเอง) ⇒ กรองก่อนโชว์ผู้ใช้
    return { ok: false, reason: safeReason(err, "กลับรายการไม่สำเร็จ — ลองใหม่อีกครั้ง") };
  }
}

const DEPRECIATION_REF = "AccountDepreciation";
class JournalReverseSkipped extends Error {}
const ASSET_DISPOSAL_REF_TYPE = "AccountFixedAssetDisposal"; // = asset.ts ASSET_DISPOSAL_REF (ไม่ import กันวงจร)

/**
 * audit 1214 R9 — ใบสำคัญนี้ "กลับรายการที่สมุดรายวัน" ได้ไหม (ตามที่มา) — คืนเหตุผลไทย (ขึ้นต้นหลังเลขที่ใบ) · null = ได้
 *   ใช้ทั้งตัวกลับรายการและหน้ารายละเอียดใบสำคัญ (ซ่อนปุ่ม) · ตารางกติกา: ledger/wo-notes/AUDIT-1214-FINDINGS.md ส่วน R9
 */
export function journalReverseBlockOf(e: { source: string; refType: string | null }): string | null {
  if (e.refType === DEPRECIATION_REF) return null; // AUTO แต่ไม่มีทางยกเลิกที่ต้นทาง — กลับที่นี่พร้อมถอยทะเบียนค่าเสื่อม
  // audit 1214 REL §5 (HR H3.7 S4.29) ▸ ใบเงินเดือน (ตั้งค้างจ่าย/จ่าย = AUTO) ต้องได้คำแนะนำ "กลับที่หน้าเงินเดือน" — เดิมด่าน source ด้านล่างตอบก่อน
  //   ("ยกเลิกเอกสารหรือการชำระ" ซึ่งไม่มีในเงินเดือน) · ชุดใบที่ถูกปฏิเสธเท่าเดิม เปลี่ยนแค่ข้อความ ◂
  if (e.refType === "hr-payroll") return "เป็นรายการบัญชีเงินเดือนที่ระบบเงินเดือนลงไว้ — กลับรายการที่สมุดรายวันไม่ได้ ให้กลับรายการรอบจ่ายที่หน้าเงินเดือน (HR › เงินเดือน) เพื่อให้รอบจ่ายกับบัญชีตรงกัน";
  if (e.source !== "MANUAL") return "เป็นใบสำคัญที่ระบบลงให้จากเอกสารหรือการรับ/จ่ายเงิน — กลับรายการที่สมุดรายวันไม่ได้ ให้ยกเลิกที่ต้นทาง (ยกเลิกเอกสารหรือยกเลิกการชำระ) ระบบจะกลับใบสำคัญให้เอง";
  if (e.refType === "AccountDeferral") return "เป็นรายการของตารางรายได้รับล่วงหน้า — กลับรายการที่สมุดรายวันไม่ได้ ให้ยกเลิกที่หน้า รายงาน › รายได้รับล่วงหน้า (ระบบกลับทุกใบของตารางนั้นและหยุดรับรู้งวดถัดไป)";
  if (e.refType === "PosSale") return "เป็นรายการปรับบัญชีของบิลหน้าร้าน (POS) — กลับรายการที่สมุดรายวันไม่ได้ ให้ยกเลิก/คืนบิลที่ระบบหน้าร้าน";
  if (e.refType === "hr-payroll") return "เป็นรายการบัญชีเงินเดือนที่ระบบเงินเดือนลงไว้ — กลับรายการที่สมุดรายวันไม่ได้ ให้กลับรายการรอบจ่ายที่หน้าเงินเดือน (HR › เงินเดือน) เพื่อให้รอบจ่ายกับบัญชีตรงกัน";
  if (e.refType === DORM_DEPOSIT_REF_TYPE || e.refType === DORM_EXCESS_REF_TYPE) return "เป็นรายการเงินของหอพัก (เงินประกันผู้เช่า/รับเงินเกินบิล) — กลับรายการที่สมุดรายวันไม่ได้ ให้ถอยที่ระบบหอพัก (ถอยการปิดเงินประกัน) เพื่อให้เอกสารกับบัญชีตรงกัน";
  return null;
}

/**
 * audit 1214 R9 — ถอยค่าเสื่อม 1 งวดของสินทรัพย์ 1 ตัว (ทางยกเลิกที่ต้นทางของค่าเสื่อม — ไม่มีปุ่มอื่น): ลบแถวทะเบียนงวดนั้น (คิดใหม่ได้ด้วย
 *   "คิดค่าเสื่อม" รอบหน้า — คีย์ JV งวดใหม่ไม่ชนเพราะ postDepreciation เช็คคีย์แล้วคืนใบเดิม ⇒ ต้องเป็นงวดล่าสุดเท่านั้น) · สถานะ "ค่าเสื่อมครบ" กลับเป็นใช้งาน ·
 *   ปฏิเสธ: ไม่ใช่งวดล่าสุดของสินทรัพย์ (งวดหลังคิดจากยอดสะสมนี้) · สินทรัพย์ขาย/ตัดจำหน่ายแล้ว
 */
async function reverseDepreciationEntryInTx(ctx: JournalCtx, tx: Prisma.TransactionClient, e: { id: string; docNo: string; refId: string | null }): Promise<void> {
  const dep = await tx.accountDepreciation.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, entryId: e.id }, select: { id: true, assetId: true, periodKey: true } });
  if (!dep) throw new Error(`${e.docNo}: ไม่พบงวดค่าเสื่อมของใบสำคัญนี้ในทะเบียนสินทรัพย์ — กลับรายการไม่ได้`);
  await tx.$queryRaw`SELECT "id" FROM "AccountFixedAsset" WHERE "id" = ${dep.assetId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
  const asset = await tx.accountFixedAsset.findFirst({ where: { id: dep.assetId, systemId: ctx.systemId }, select: { status: true, code: true } });
  if (!asset) throw new Error(`${e.docNo}: ไม่พบสินทรัพย์ของค่าเสื่อมงวดนี้`);
  if (asset.status === "DISPOSED" || asset.status === "WRITTEN_OFF")
    throw new Error(`สินทรัพย์ ${asset.code} ขาย/ตัดจำหน่ายแล้ว — กลับค่าเสื่อมของสินทรัพย์นี้ไม่ได้`);
  const later = await tx.accountDepreciation.count({ where: { assetId: dep.assetId, periodKey: { gt: dep.periodKey } } });
  if (later > 0) throw new Error(`ค่าเสื่อมงวด ${dep.periodKey} ของ ${asset.code} มีงวดหลังจากนี้แล้ว — กลับได้เฉพาะงวดล่าสุด (กลับงวดหลังก่อน)`);
  await tx.accountDepreciation.delete({ where: { id: dep.id } });
  if (asset.status === "FULLY_DEPRECIATED") await tx.accountFixedAsset.update({ where: { id: dep.assetId }, data: { status: "ACTIVE" } });
}

/**
 * audit 1214 รอบ 2 (C1) — กลับใบสำคัญขาย/ตัดจำหน่ายสินทรัพย์ที่สมุด ⇒ สินทรัพย์กลับเป็น "ใช้งาน"/"ค่าเสื่อมครบ" (ล้างวันที่/วิธี/เงินที่จำหน่าย) ในธุรกรรมเดียว
 *   ทะเบียนกับสมุดตรงกันเสมอ (เดิม: สมุดกลับแล้วแต่ทะเบียนยัง "ขายแล้ว" และขายซ้ำ/คิดค่าเสื่อมต่อไม่ได้)
 *   ใบใหม่ผูก refType AccountFixedAssetDisposal (refId = สินทรัพย์) · ใบเก่า (ก่อนรอบ 2) เป็น JV มือ refId สุ่ม ⇒ จับจากบันทึก "ขายสินทรัพย์ <รหัส> " /
 *   "ตัดจำหน่ายสินทรัพย์ <รหัส> " + สินทรัพย์รหัสนั้นจำหน่ายในวันเดียวกับใบ — ไม่ตรงทั้งหมด = ไม่แตะทะเบียน (JV มือทั่วไป)
 *   ปฏิเสธ: สินทรัพย์ไม่ได้อยู่ในสถานะจำหน่ายแล้ว (ถอยไปแล้ว) · ใบนี้ไม่ใช่การจำหน่ายครั้งล่าสุดของสินทรัพย์
 */
async function reverseAssetDisposalInTx(ctx: JournalCtx, tx: Prisma.TransactionClient, e: { id: string; docNo: string; refType: string | null; refId: string | null; source: string; date: Date }): Promise<void> {
  if (e.source !== "MANUAL") return;
  let assetId: string | null = null;
  if (e.refType === ASSET_DISPOSAL_REF_TYPE) assetId = e.refId;
  else if (e.refType === "AccountManualJV") {
    const row = await tx.accountJournalEntry.findFirst({ where: { id: e.id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { memo: true } });
    const m = /^(?:ขายสินทรัพย์|ตัดจำหน่ายสินทรัพย์) (\S+) /.exec(row?.memo ?? "");
    if (m) {
      const a = await tx.accountFixedAsset.findFirst({ where: { systemId: ctx.systemId, code: m[1], status: { in: ["DISPOSED", "WRITTEN_OFF"] } }, select: { id: true, disposedAt: true } });
      if (a?.disposedAt && bkkYmdOf(a.disposedAt) === bkkYmdOf(e.date)) assetId = a.id;
    }
  }
  if (!assetId) return;
  await tx.$queryRaw`SELECT "id" FROM "AccountFixedAsset" WHERE "id" = ${assetId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
  const asset = await tx.accountFixedAsset.findFirst({ where: { id: assetId, systemId: ctx.systemId }, select: { id: true, code: true, status: true, cost: true, salvageValue: true } });
  if (!asset) throw new Error(`${e.docNo}: ไม่พบสินทรัพย์ของใบจำหน่ายนี้`);
  if (asset.status !== "DISPOSED" && asset.status !== "WRITTEN_OFF") throw new Error(`สินทรัพย์ ${asset.code} ไม่ได้อยู่ในสถานะจำหน่ายแล้ว — ใบนี้ถูกถอยไปแล้วหรือไม่ใช่การจำหน่ายล่าสุด`);
  if (e.refType === ASSET_DISPOSAL_REF_TYPE) {
    const newer = await tx.accountJournalEntry.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, refType: ASSET_DISPOSAL_REF_TYPE, refId: asset.id, status: "POSTED", reversalOfId: null, id: { not: e.id }, createdAt: { gt: (await tx.accountJournalEntry.findFirst({ where: { id: e.id }, select: { createdAt: true } }))?.createdAt ?? new Date(0) } }, select: { docNo: true } });
    if (newer) throw new Error(`${e.docNo} ไม่ใช่การจำหน่ายครั้งล่าสุดของ ${asset.code} (ล่าสุดคือ ${newer.docNo})`);
  }
  const dep = await tx.accountDepreciation.aggregate({ where: { assetId: asset.id }, _sum: { amount: true } });
  const full = asset.cost - (dep._sum.amount ?? 0) <= asset.salvageValue;
  await tx.accountFixedAsset.update({ where: { id: asset.id }, data: { status: full ? "FULLY_DEPRECIATED" : "ACTIVE", disposedAt: null, disposalMethod: null, disposalAmount: null } });
}

/** audit 1214 R9 — กลับใบสำคัญที่สร้างจากแถว statement ⇒ แถวกลับเป็น "ยังไม่จับคู่" (จับคู่/ข้าม/สร้างใหม่ได้) · เดือนที่ยืนยันกระทบยอดแล้ว = ปฏิเสธ */
async function releaseStatementLineInTx(ctx: JournalCtx, tx: Prisma.TransactionClient, e: { id: string; docNo: string; refId: string | null }): Promise<void> {
  if (!e.refId) return;
  const line = await tx.accountBankStatementLine.findFirst({ where: { id: e.refId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, createdEntryId: true, statement: { select: { confirmedAt: true } } } });
  if (!line || line.createdEntryId !== e.id) return;
  if (line.statement.confirmedAt) throw new Error(`${e.docNo} สร้างจากรายการเดินบัญชีของเดือนที่ยืนยันกระทบยอดแล้ว — เปิดกลับการกระทบยอดเดือนนั้นก่อน แล้วค่อยกลับรายการ`);
  await tx.accountJournalLine.updateMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, entryId: e.id, reconciledStatementLineId: line.id }, data: { reconciledAt: null, reconciledStatementLineId: null } });
  await tx.accountBankStatementLine.updateMany({ where: { id: line.id, tenantId: ctx.tenantId, systemId: ctx.systemId }, data: { status: "UNMATCHED", createdEntryId: null, matchedLineId: null, matchedEntryId: null, matchedAt: null } });
}

// ─────────────────── 4) ธง ⚑ ต้องตรวจ ───────────────────

export type FlagResult = { ok: true; needsReview: boolean } | { ok: false; reason: string };

/**
 * ติด/ปลดธง "⚑ ต้องตรวจ" ของใบสำคัญ (§11.2)
 * ⚠️ ธงนี้เป็น **ด่านปิดงวด** (closePeriod ปฏิเสธเมื่อยังมีใบติดธงในงวด) — ไม่ใช่แค่ป้ายสวยงาม
 */
export async function toggleNeedsReview(ctx: JournalCtx, entryId: string, note?: string | null): Promise<FlagResult> {
  const db = tenantDb(ctx);
  const e = await db.accountJournalEntry.findFirst({ where: { id: entryId }, select: { id: true, needsReview: true } });
  if (!e) return { ok: false, reason: "ไม่พบใบสำคัญนี้" };
  const next = !e.needsReview;
  await db.accountJournalEntry.update({
    where: { id: e.id },
    data: { needsReview: next, flagNote: next ? (note?.trim() || null) : null },
  });
  return { ok: true, needsReview: next };
}

// ─────────────────── 5) รายละเอียดใบสำคัญ (drill-down ชั้นที่ 3) ───────────────────

export type JournalEntryDetail = JournalListRow & {
  periodKey: string;
  /** ใบที่ถูกกลับ (ถ้าใบนี้เป็นขากลับ) */
  reversalOf: { id: string; docNo: string } | null;
  /** ใบขากลับ (ถ้าใบนี้ถูกกลับไปแล้ว) */
  reversedBy: { id: string; docNo: string } | null;
  attachments: { id: string; fileName: string; fileUrl: string; mimeType: string; sizeBytes: number }[];
  /** ACC T4.1 ▸ วันที่บันทึกจริง · ผู้อนุมัติ ◂ */
  createdAt: Date;
  approvedAt: Date | null;
  approvedById: string | null;
  approvedByName: string | null;
};

export async function journalEntryDetail(ctx: JournalCtx, entryId: string, opts: { showPayroll?: boolean } = {}): Promise<JournalEntryDetail | null> {
  const db = tenantDb(ctx);
  const e = await db.accountJournalEntry.findFirst({
    where: { id: entryId },
    select: {
      id: true,
      docNo: true,
      date: true,
      periodKey: true,
      book: true,
      journal: true,
      memo: true,
      status: true,
      needsReview: true,
      flagNote: true,
      source: true,
      postedById: true,
      approvedById: true,
      approvedAt: true,
      createdAt: true,
      refType: true,
      refId: true,
      idempotencyKey: true, // audit 1214 A2 ◂
      reversalOfId: true,
      reversalOf: { select: { id: true, docNo: true } },
      reversedBy: { select: { id: true, docNo: true } },
      lines: {
        select: {
          id: true,
          debit: true,
          credit: true,
          note: true,
          contactId: true,
          accountId: true,
          account: { select: { code: true, name: true } },
        },
      },
    },
  });
  if (!e) return null;

  // ACC T4.1 ▸ ผู้บันทึก + ผู้อนุมัติในคิวรีเดียว (จำนวนคิวรีเท่าเดิม) ◂
  const userIds = [e.postedById, e.approvedById].filter((x): x is string => !!x);
  const [doc, users, contacts, attachments] = await Promise.all([
    e.refType === "AccountDocument" && e.refId
      ? db.accountDocument.findFirst({ where: { id: e.refId }, select: { id: true, docNo: true, docType: true } })
      : Promise.resolve(null),
    userIds.length
      ? db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
      : Promise.resolve([] as { id: string; name: string | null }[]),
    db.accountContact.findMany({
      where: { id: { in: e.lines.map((l) => l.contactId).filter((x): x is string => !!x) } },
      select: { id: true, name: true },
    }),
    db.accountAttachment.findMany({
      where: { refType: "AccountJournalEntry", refId: e.id },
      select: { id: true, fileName: true, fileUrl: true, mimeType: true, sizeBytes: true },
    }),
  ]);
  const contactById = new Map(contacts.map((c) => [c.id, c.name]));
  const user = e.postedById ? (users.find((u) => u.id === e.postedById) ?? null) : null;
  const approver = e.approvedById ? (users.find((u) => u.id === e.approvedById) ?? null) : null;

  const detail: JournalEntryDetail = {
    id: e.id,
    docNo: e.docNo,
    date: e.date,
    periodKey: e.periodKey,
    book: e.book,
    bookLabel: BOOK_LABEL[e.book],
    journal: e.journal,
    memo: e.memo,
    status: e.status,
    needsReview: e.needsReview,
    flagNote: e.flagNote,
    source: e.source,
    postedByName: user?.name ?? null,
    postedById: e.postedById,
    ref: doc ? { label: doc.docNo ?? "(ยังไม่มีเลขที่)", href: accountDocHref("", doc.docType, doc.id) } : null, // UR8
    refType: e.refType,
    refId: e.refId,
    refDocNo: doc?.docNo ?? null,
    reversed: !!e.reversedBy,
    isReversal: !!e.reversalOfId,
    reversalOf: e.reversalOf ?? null,
    reversedBy: e.reversedBy ?? null,
    totalDebit: e.lines.reduce((s, l) => s + l.debit, 0),
    totalCredit: e.lines.reduce((s, l) => s + l.credit, 0),
    lines: e.lines.map((l) => ({
      id: l.id,
      accountId: l.accountId,
      code: l.account.code,
      name: l.account.name,
      note: l.note,
      contactName: l.contactId ? (contactById.get(l.contactId) ?? null) : null,
      debit: l.debit,
      credit: l.credit,
      suspense: l.account.code === "9999",
    })),
    attachments,
    createdAt: e.createdAt,
    approvedAt: e.approvedAt,
    approvedById: e.approvedById,
    approvedByName: e.approvedById ? (approver?.name ?? (ownAiEnabled() ? "คีย์ API / ผู้ช่วย AI" : "คีย์ API / AI ภายนอก")) : null,
  };
  // audit 1214 A2 ▸ ใบสำคัญเงินเดือน + ผู้ดูไม่มี hr.payroll.read = บรรทัดเดียว · ไม่มีไฟล์แนบ (อาจเป็นสลิป) ◂
  return !opts.showPayroll && (await payrollMatcher(ctx.tenantId, [e]))(e) ? { ...maskPayrollRow(detail), attachments: [] } : detail; // audit 1214 RV3 (M1) ◂
}

// ─────────────────── 6) บัญชีแยกประเภท (General Ledger) ───────────────────
//
// WO B4: หน้า `/account/ledger` และ `GET /reports/general-ledger` ต้องได้ตัวเลขชุดเดียวกันเป๊ะ
// ⇒ มี "ประตูเดียว" คือฟังก์ชันนี้: resolve บัญชี (scope ร้าน) + เรียกคิวรียอดสะสมตัวเดิม
//   (`coa.ledgerRunning` — เจ้าของคิวรีตั้งแต่ WO 6.1 รอบ 2 · ข้อสอบ qc-acc-v2-coa T15 คุมอยู่)
//   ห้ามเขียนคิวรียอดสะสมชุดที่ 2 ที่ไหนอีก — สองสูตรวันหนึ่งจะเดินคนละทางแล้วไม่มีใครรู้ว่าอันไหนถูก
//
// 🔴 บัญชีถูก resolve ผ่าน `tenantDb` (มี tenantId ใน SQL) ⇒ id ของร้านอื่น = ไม่พบ → ก้อนว่าง
//    (ผู้เรียก REST แปลง "account = null" เป็น 404 · หน้าจอแปลงเป็น "เลือกบัญชี")

export type GeneralLedgerAccount = { id: string; code: string; name: string; type: AccountLedgerType };

export type GeneralLedger = {
  /** null = ไม่ได้เลือกบัญชี หรือบัญชีไม่ใช่ของร้านนี้ */
  account: GeneralLedgerAccount | null;
  from: Date;
  to: Date;
  opening: number;
  rows: LedgerRunningRow[];
  movementDebit: number;
  movementCredit: number;
  closing: number;
};

export async function generalLedger(
  ctx: JournalCtx,
  input: { accountId: string; from: Date; to: Date; showPayroll?: boolean },
): Promise<GeneralLedger> {
  const empty = {
    account: null,
    from: input.from,
    to: input.to,
    opening: 0,
    rows: [],
    movementDebit: 0,
    movementCredit: 0,
    closing: 0,
  } satisfies GeneralLedger;

  const accountId = (input.accountId ?? "").trim();
  if (!accountId) return empty;
  const account = await tenantDb(ctx).accountLedger.findFirst({
    where: { id: accountId },
    select: { id: true, code: true, name: true, type: true },
  });
  if (!account) return empty;

  const run = await ledgerRunning(ctx, account.id, { from: input.from, to: input.to });
  // audit 1214 A2 ▸ บรรทัดจากใบสำคัญเงินเดือน: ยอดคงไว้ (ยอดสะสม = งบทดลอง) · คำอธิบาย = ป้ายจำกัดสิทธิ์ (ผู้ดูไม่มี hr.payroll.read) ◂
  if (!input.showPayroll) {
    const jvIds = [...new Set(run.rows.filter((r) => r.refType === "AccountManualJV").map((r) => r.entryId))];
    const keyed = jvIds.length ? await tenantDb(ctx).accountJournalEntry.findMany({ where: { id: { in: jvIds } }, select: { id: true, refType: true, idempotencyKey: true, reversalOfId: true, book: true } }) : [];
    const keyOf = new Map(keyed.map((k) => [k.id, k]));
    const isPay = await payrollMatcher(ctx.tenantId, keyed); // audit 1214 RV3 (M1) ▸ + รอบจ่ายที่ผูกใบ/ใบกลับรายการ ◂
    run.rows = run.rows.map((r) => {
      const k = keyOf.get(r.entryId);
      return (k ? isPay(k) : isPayrollEntry({ refType: r.refType })) ? { ...r, memo: PAYROLL_MASK_LABEL } : r;
    });
  }
  return { account, from: input.from, to: input.to, ...run };
}

/** บัญชีที่เลือกได้ในบรรทัด JV (ไม่รวมบัญชีที่ปิดใช้งาน) */
export async function jvAccountOptions(ctx: JournalCtx): Promise<{ id: string; code: string; name: string }[]> {
  const db = tenantDb(ctx);
  const [rows, archivedChannels] = await Promise.all([
    db.accountLedger.findMany({ where: { archivedAt: null }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true } }),
    // audit 1214 (R2 "อื่น") — บัญชีย่อยของช่องทางการเงินที่ปิดใช้งานแล้ว ยังเลือกได้ (ปรับปรุงย้อนหลัง) แต่ต้องมีป้ายบอก
    db.accountFinance.findMany({ where: { archivedAt: { not: null }, ledgerAccountId: { not: null } }, select: { ledgerAccountId: true } }),
  ]);
  const retired = new Set(archivedChannels.map((f) => f.ledgerAccountId));
  return rows.map((r) => (retired.has(r.id) && !r.name.includes("เลิกใช้") ? { ...r, name: `${r.name} (เลิกใช้)` } : r));
}

/** ผู้ติดต่อสำหรับช่อง "ผู้ติดต่อ" ในบรรทัด JV (ไม่บังคับเลือก — g16 แสดง "—") */
export async function jvContactOptions(ctx: JournalCtx): Promise<{ id: string; name: string }[]> {
  return tenantDb(ctx).accountContact.findMany({
    where: { archivedAt: null },
    orderBy: { name: "asc" },
    take: 500,
    select: { id: true, name: true },
  });
}
