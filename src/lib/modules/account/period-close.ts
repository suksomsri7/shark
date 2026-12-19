// period-close.ts — ปิดงวดบัญชี V2 (WO 6.2 · DESIGN-SPEC-V2 §11.4)
//
// ของเดิมที่ห้ามเขียนใหม่: `gl.closePeriod` (ตัดสินจริงว่าปิดได้ไหม + upsert สถานะ) · `gl.reopenPeriod` ·
//                        `period-sweep.sweepAutoClosePeriods` (cron ปิดอัตโนมัติ — ไม่แตะ)
// ที่เพิ่มในนี้: **เช็กลิสต์ก่อนปิด** 4 ข้อที่คิดฝั่ง server แล้วแสดงบนหน้า (ผู้ใช้เห็นเหตุผลก่อนกดปุ่ม)
//
// ข้อบังคับ (blocking) vs ข้อเตือน (warning) — ตามใบสั่งงาน WO 6.2 / §9.3:
//   1) บัญชีพัก 9999 = 0                    → **บังคับ** (gl.closePeriod ปฏิเสธเองอยู่แล้ว)
//   2) ไม่มีใบสำคัญติดธง ⚑ ต้องตรวจ         → **บังคับ** (gl.closePeriod ปฏิเสธเองอยู่แล้ว)
//   3) กระทบยอดธนาคารครบทุกช่องทาง          → เตือน (ช่องทางที่ยังไม่นำเข้า statement = "ยังไม่นำเข้า")
//   4) ยื่น ภ.พ.30 ของงวดแล้ว               → เตือน
// 🔴 ข้อ 1–2 ที่นี่เป็นแค่ "กระจกสะท้อน" ของกติกาใน gl.closePeriod — ความจริงตัดสินที่ gl เสมอ
//    (ถ้าสองที่ไม่ตรงกัน gl ชนะ · ข้อสอบ qc-acc-v2-period-assets ตรวจว่าสองที่ให้คำตอบเดียวกัน)

import { FILING_AUDIT, filingSnapshot } from "./filing-history";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { safeReason } from "./errors";
import { isLockedPeriod, lockBeforeDateOf, lockedMessage } from "./policy"; // §9.3
import { closePeriod, reopenPeriod } from "./gl";
import { reconcileBlock, listReconcilableChannels } from "./reconcile";
import { emitPeriodReopened } from "./events";
import { fileVatReturn } from "./pp30-filing";
import type { Pp30ExcessChoice, Pp30Lines } from "./pp30-shared";
import type { LegalWarning } from "@/lib/core/settings/legal/warnings";

export type PeriodCtx = { tenantId: string; systemId: string };

export type ChecklistState = "PASS" | "FAIL" | "UNKNOWN";

export type ChecklistItem = {
  key: "SUSPENSE" | "NEEDS_REVIEW" | "POSTINGS" | "RECONCILE" | "VAT";
  label: string;
  /** true = ไม่ผ่านแล้วปิดงวดไม่ได้ · false = แค่เตือน */
  blocking: boolean;
  state: ChecklistState;
  /** ข้อความรายละเอียดไทย (เช่น "คงเหลือ 1,000.00 บาท" / "2 รายการ") */
  detail: string;
};

export type PeriodChecklist = {
  periodKey: string;
  items: ChecklistItem[];
  /** ปิดงวดได้ไหม = ทุกข้อ blocking ผ่านหมด */
  canClose: boolean;
  /** จำนวนข้อเตือนที่ยังไม่ผ่าน (ปิดได้แต่ควรรู้) */
  warnings: number;
};

const baht = (satang: number) =>
  (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ตรวจว่ารูปแบบเป็น "YYYY-MM" */
export function isPeriodKey(s: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

/**
 * เช็กลิสต์ก่อนปิดงวด (§11.4) — คิดสด ๆ จากข้อมูลจริง ไม่มีค่า hardcode
 * ⚠️ ข้อ 1 ใช้ `periodKey <= งวดนี้` (ยอด**สะสม**ถึงสิ้นงวด) ให้ตรงกับ gl.closePeriod เป๊ะ
 *    ถ้าเปลี่ยนเป็น "เฉพาะงวดนี้" หน้าจะบอกว่าปิดได้แต่ gl ปฏิเสธ = ผู้ใช้งง
 */
export async function periodChecklist(ctx: PeriodCtx, periodKey: string): Promise<PeriodChecklist> {
  const db = tenantDb(ctx);

  // ── ข้อ 1: บัญชีพัก 9999 ต้องเคลียร์ (ยอดสะสมถึงสิ้นงวด = 0)
  const suspense = await db.accountLedger.findFirst({ where: { code: "9999" }, select: { id: true } });
  let suspenseNet = 0;
  if (suspense) {
    const agg = await db.accountJournalLine.aggregate({
      where: { accountId: suspense.id, entry: { status: "POSTED", periodKey: { lte: periodKey } } },
      _sum: { debit: true, credit: true },
    });
    suspenseNet = (agg._sum.debit ?? 0) - (agg._sum.credit ?? 0);
  }

  // ── ข้อ 2: ไม่มีใบสำคัญติดธง ⚑ ในงวด
  const flagged = await db.accountJournalEntry.count({
    where: { periodKey, status: "POSTED", needsReview: true },
  });

  // ── ข้อ 3: กระทบยอดครบทุกช่องทางที่มี statement ของเดือนนั้น
  const channels = await listReconcilableChannels(ctx);
  const blocks = await Promise.all(channels.map((c) => reconcileBlock(ctx, c.id, periodKey)));
  const withStatement = blocks.filter((b) => b && b.statementBalanceSatang != null);
  const confirmed = withStatement.filter((b) => b!.confirmed).length;
  const notImported = channels.length - withStatement.length;

  // ── ข้อ 2.5 (audit 1214 B2 · R3 กลาง 9/10): รายการลงบัญชีจากระบบอื่นที่ค้าง/ล้ม ซึ่งเกิดก่อนสิ้นงวด — **บังคับ**
  //   ปิดงวดทั้งที่ยังค้าง = รายการนั้นตายเมื่อถูกประมวลผล (gl ปฏิเสธงวดที่ปิดแล้ว) และสมุดขาดรายการขายโดยไม่มีใครเห็น
  const { countBlockingPostings } = await import("./posting-queue");
  const postings = await countBlockingPostings(ctx, periodKey);

  // ── ข้อ 4: ยื่น ภ.พ.30 ของงวดแล้ว
  const vat = await db.accountVatFiling.findFirst({ where: { periodKey, unmarkedAt: null }, select: { filedAt: true } });

  const items: ChecklistItem[] = [
    {
      key: "SUSPENSE",
      label: "บัญชีพักรายการ (9999) เคลียร์แล้ว",
      blocking: true,
      state: suspenseNet === 0 ? "PASS" : "FAIL",
      // แสดงเป็นจำนวนบวก + บอกด้าน (เดบิต/เครดิต) — เลขติดลบบนหน้าจอทำให้ผู้ใช้ตีความผิดว่า "ติดลบ = ผิด 2 เท่า"
      detail:
        suspenseNet === 0
          ? "คงเหลือ 0.00 บาท"
          : `ยังคงเหลือ ${baht(Math.abs(suspenseNet))} บาท (ด้าน${suspenseNet > 0 ? "เดบิต" : "เครดิต"})`,
    },
    {
      key: "NEEDS_REVIEW",
      label: "ไม่มีใบสำคัญที่ต้องตรวจ (⚑)",
      blocking: true,
      state: flagged === 0 ? "PASS" : "FAIL",
      detail: flagged === 0 ? "ไม่มีรายการค้างตรวจ" : `ยังมี ${flagged} รายการรอตรวจ`,
    },
    {
      key: "POSTINGS",
      label: "รายการจากระบบอื่นลงบัญชีครบ (ไม่มีค้าง/ล้ม)",
      blocking: true,
      state: postings.count === 0 ? "PASS" : "FAIL",
      detail: postings.count === 0 ? "ไม่มีรายการค้าง" : `ยังค้าง ${postings.count} รายการ${postings.failed ? ` (ล้มถาวร ${postings.failed})` : ""} — ดู "รายการลงบัญชีที่ค้าง" แล้วกดลองใหม่`,
    },
    {
      key: "RECONCILE",
      label: "กระทบยอดธนาคารครบทุกช่องทาง",
      blocking: false,
      state:
        channels.length === 0
          ? "PASS"
          : notImported > 0
            ? "UNKNOWN"
            : confirmed === withStatement.length
              ? "PASS"
              : "FAIL",
      detail:
        channels.length === 0
          ? "ไม่มีช่องทางที่ต้องกระทบยอด"
          : notImported > 0
            ? `ยังไม่นำเข้า statement ${notImported} ช่องทาง · ยืนยันแล้ว ${confirmed}/${withStatement.length}`
            : `ยืนยันแล้ว ${confirmed}/${withStatement.length} ช่องทาง`,
    },
    {
      key: "VAT",
      label: "ยื่น ภ.พ.30 ของงวดแล้ว",
      blocking: false,
      state: vat ? "PASS" : "FAIL",
      detail: vat ? "ทำเครื่องหมายยื่นแล้ว" : "ยังไม่ได้ทำเครื่องหมายยื่น",
    },
  ];

  return {
    periodKey,
    items,
    canClose: items.every((i) => !i.blocking || i.state === "PASS"),
    warnings: items.filter((i) => !i.blocking && i.state !== "PASS").length,
  };
}

// ─────────────────── ตารางงวด (§11.4) ───────────────────

export type PeriodRow = {
  periodKey: string;
  /** ป้ายไทย เช่น "กันยายน 2026" */
  label: string;
  status: "OPEN" | "CLOSED";
  closedAt: Date | null;
  closedByName: string | null;
  /** WO B4 additive — id ของผู้ปิดงวด ("system-auto" = cron ปิดให้) · null = ยังไม่ปิด */
  closedById: string | null;
  reopenedAt: Date | null;
  reopenCount: number;
  /** งวดนี้มีใบสำคัญกี่ใบ (งวดว่าง = ปิดได้ทันที) */
  entryCount: number;
  /** งวดปัจจุบันตามเวลาไทย (ห้ามปิดงวดที่ยังไม่จบ — เตือนเฉย ๆ ไม่บล็อก) */
  isCurrent: boolean;
};

const TH_MONTH = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

export function periodLabel(periodKey: string): string {
  const [y, m] = periodKey.split("-").map(Number);
  return `${TH_MONTH[m - 1] ?? periodKey} ${y}`;
}

/** งวดปัจจุบันตามเวลาไทย ("YYYY-MM") */
export function currentPeriodKey(now: Date = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" }).slice(0, 7);
}

// ─────────────────── audit 1214 H-13 — แหล่งเดียวของ "รายการงวด" และ "งวดเริ่มต้น" ───────────────────
// ผู้ใช้: /periods · /month-close · /accountant · /finance/reconcile (เดิมแต่ละหน้าคิดเอง: ชุดเดือนไม่ตรงกัน
// และค่าเริ่มต้นต่างกัน 2026-11 กับ 2026-09)
//   รายการ  = ทุกเดือนต่อเนื่อง ตั้งแต่เดือนปัจจุบัน (เวลาไทย) ย้อนไปถึงเดือนเก่าสุดที่มีข้อมูล (แถวงวด/ใบสำคัญ)
//             และอย่างน้อย 12 เดือน · ใหม่ → เก่า · ไม่มีเดือนหาย (เดือนที่ไม่มีรายการ = เปิดอยู่ตามนิยาม gl)
//   ค่าเริ่ม = งวดที่ "ถึงคิวทำงาน": งวดเปิดล่าสุดก่อนเดือนปัจจุบันที่มีใบสำคัญ · ไม่มี ⇒ เดือนก่อนหน้า

function shiftPeriodKey(pk: string, delta: number): string {
  const [y, m] = pk.split("-").map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** เดือนต่อเนื่อง ใหม่→เก่า จาก max(ปัจจุบัน, เดือนข้อมูลล่าสุด) ถึง min(ข้อมูลเก่าสุด, ปัจจุบัน−(minMonths−1)) */
export function periodOptionKeys(dataKeys: readonly string[], cur: string, minMonths = 12): string[] {
  const valid = [...new Set([...dataKeys.filter(isPeriodKey), cur])].sort();
  const floor = shiftPeriodKey(cur, -(Math.max(1, minMonths) - 1));
  const start = valid[0]! < floor ? valid[0]! : floor;
  const end = valid[valid.length - 1]!;
  const out: string[] = [];
  for (let k = end; k >= start && out.length < 600; k = shiftPeriodKey(k, -1)) out.push(k);
  return out;
}

/** งวดเริ่มต้นของหน้าที่ทำงานรายงวด — `rows` จาก listPeriods (ใหม่→เก่า) */
export function defaultWorkPeriodKey(rows: readonly { periodKey: string; status: string; entryCount: number }[], cur: string): string {
  return rows.find((p) => p.periodKey < cur && p.status === "OPEN" && p.entryCount > 0)?.periodKey ?? shiftPeriodKey(cur, -1);
}

/**
 * ตารางงวดของหน้า §11.4 — งวดที่มีแถวใน AccountPeriod **บวก** งวดที่มีใบสำคัญแต่ยังไม่เคยสร้างแถว
 * (งวดที่ยังไม่มีแถว = เปิดอยู่ตามนิยามของ gl.assertPeriodOpen — ต้องเห็นในตารางด้วย ไม่งั้นปิดไม่ได้)
 */
export async function listPeriods(ctx: PeriodCtx, now: Date = new Date()): Promise<PeriodRow[]> {
  const db = tenantDb(ctx);
  const [rows, grouped] = await Promise.all([
    db.accountPeriod.findMany({ orderBy: { periodKey: "desc" } }),
    db.accountJournalEntry.groupBy({ by: ["periodKey"], _count: { _all: true } }),
  ]);
  const countByKey = new Map(grouped.map((g) => [g.periodKey, g._count._all]));
  const byKey = new Map(rows.map((r) => [r.periodKey, r]));
  const cur = currentPeriodKey(now);

  // audit 1214 H-13 — รายการงวด "ต่อเนื่อง" ไม่มีเดือนหาย (เดิมเฉพาะเดือนที่มีแถว/ใบสำคัญ ⇒ /periods ไม่มี ต.ค.–พ.ย.
  //   ขณะที่ /finance/reconcile มี) · แหล่งเดียวของทั้ง 4 หน้า: periodOptionKeys
  const keys = periodOptionKeys([...byKey.keys(), ...countByKey.keys()], cur);

  const userIds = [...new Set(rows.map((r) => r.closedById).filter((x): x is string => !!x))];
  const users = userIds.length
    ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true } })
    : [];
  const nameById = new Map(users.map((u) => [u.id, u.name]));

  return keys.map((periodKey) => {
    const r = byKey.get(periodKey);
    const log = Array.isArray(r?.reopenLog) ? (r!.reopenLog as unknown[]) : [];
    return {
      periodKey,
      label: periodLabel(periodKey),
      status: (r?.status ?? "OPEN") as "OPEN" | "CLOSED",
      closedAt: r?.closedAt ?? null,
      closedById: r?.closedById ?? null,
      // "system-auto" = cron ปิดให้ (period-sweep) — ไม่ใช่ id ของผู้ใช้จริง
      closedByName: r?.closedById
        ? r.closedById === "system-auto"
          ? "ระบบ (อัตโนมัติ)"
          : (nameById.get(r.closedById) ?? "—")
        : null,
      reopenedAt: r?.reopenedAt ?? null,
      reopenCount: log.length,
      entryCount: countByKey.get(periodKey) ?? 0,
      isCurrent: periodKey === cur,
    };
  });
}

// ─────────────────── ปิด / เปิดงวด ───────────────────

export type ClosePeriodResult = { ok: true; checklist: PeriodChecklist } | { ok: false; reason: string };

/**
 * ปิดงวด — เก็บ snapshot เช็กลิสต์ไว้ใน `AccountPeriod.checklist` เมื่อปิดสำเร็จ
 * (ผู้ตรวจสอบย้อนดูได้ว่าปิดตอนสถานะไหน · โดยเฉพาะข้อเตือนที่ยอมข้าม)
 * ⚠️ การตัดสินยังอยู่ที่ `gl.closePeriod` เหมือนเดิม — ที่นี่แค่ห่อและบันทึกเพิ่ม
 */
export async function closePeriodWithChecklist(
  ctx: PeriodCtx,
  periodKey: string,
  /** ผู้ปิดงวด · `null` = คีย์ API (WO D2 — `AccountPeriod.closedById` เป็น nullable อยู่แล้ว) */
  userId: string | null,
): Promise<ClosePeriodResult> {
  if (!isPeriodKey(periodKey)) return { ok: false, reason: "รูปแบบงวดไม่ถูกต้อง (ต้องเป็น YYYY-MM)" };
  const checklist = await periodChecklist(ctx, periodKey);
  if (!checklist.canClose) {
    const bad = checklist.items.find((i) => i.blocking && i.state !== "PASS");
    return { ok: false, reason: `ปิดงวดไม่ได้ — ${bad?.label}: ${bad?.detail}` };
  }
  const r = await closePeriod(ctx, periodKey, userId);
  if (!r.ok) return { ok: false, reason: r.reason ?? "ปิดงวดไม่สำเร็จ" };

  await tenantDb(ctx).accountPeriod.updateMany({
    where: { periodKey },
    data: { checklist: checklist.items as never },
  });
  // WO 8.3 (§9.5): แจ้งระบบภายนอกผ่าน webhook — idempotent ต่อ (systemId, งวด)
  //   import แบบ lazy: period-close ถูก import จาก service ทางอ้อมได้ ⇒ import หัวไฟล์เสี่ยงวงกลม
  const { emitAccountEvent } = await import("./service");
  await emitAccountEvent({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    type: "account.period.closed",
    idempotencyKey: `account.period.closed#${ctx.systemId}#${periodKey}`,
    payload: { periodKey, closedById: userId },
  });
  return { ok: true, checklist };
}

/** เปิดงวดที่ปิดแล้ว — ห่อ `gl.reopenPeriod` + ประทับ `reopenedAt` (สิทธิ์ `account.period.reopen` ตรวจที่ชั้น action) */
export async function reopenPeriodV2(
  ctx: PeriodCtx,
  periodKey: string,
  reason: string,
  /** ผู้เปิดงวด · `null` = คีย์ API (WO D2) */
  userId: string | null,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isPeriodKey(periodKey)) return { ok: false, reason: "รูปแบบงวดไม่ถูกต้อง (ต้องเป็น YYYY-MM)" };
  if (reason.trim().length < 3) return { ok: false, reason: "กรุณาระบุเหตุผลในการเปิดงวดใหม่" };
  // §9.3 ล็อกข้อมูลก่อนวันที่ — งวดที่จมอยู่ใต้วันล็อกทั้งงวด เปิดใหม่ไม่ได้
  // (เปิดได้ก็แก้อะไรไม่ได้อยู่ดี — บอกตรงนี้ดีกว่าให้ไปเจอตอนกดบันทึก)
  const lock = await lockBeforeDateOf(ctx);
  if (lock && isLockedPeriod(lock, periodKey)) return { ok: false, reason: lockedMessage(lock) };
  const at = new Date();
  try {
    // WO D4: ทั้ง reopenPeriod + reopenedAt + account.period.reopened อยู่ในธุรกรรมเดียวกัน
    // (`tenantDb(ctx).$transaction` — ไม่มี raw prisma import ในไฟล์นี้ ต้องผ่านตัวห่อ tenantDb)
    await tenantDb(ctx).$transaction(async (tx) => {
      // tenantDb().$transaction() ให้ client ที่ทำงานเหมือนกันทุกอย่างกับ Prisma.TransactionClient
      // แต่เป็นคนละชนิดเพราะเป็น extended client (เหตุผลเดียวกับ contact-merge.ts) — cast ที่นี่ที่เดียว
      const raw = tx as unknown as Prisma.TransactionClient;
      await reopenPeriod(ctx, periodKey, reason.trim(), userId, raw);
      await tx.accountPeriod.updateMany({ where: { periodKey }, data: { reopenedAt: at } });
      await emitPeriodReopened(raw, ctx, { periodKey, reason: reason.trim(), reopenedById: userId, at });
    });
  } catch (e) {
    return { ok: false, reason: safeReason(e, "เปิดงวดไม่สำเร็จ") };
  }
  return { ok: true };
}

// ─────────────────── ภ.พ.30 ยื่นแล้ว (เช็กลิสต์ข้อ 4) ───────────────────

/**
 * ทำเครื่องหมาย "ยื่น ภ.พ.30 ของงวดนี้แล้ว" — idempotent ต่อ (systemId, periodKey)
 * ACC T1.3 ▸ เก็บภาพทุกช่องจากสมุด (pp30-filing.fileVatReturn) · ยอดที่ผู้เรียกแจ้ง (salesVat/inputVat) ไม่บังคับ —
 *   เก็บในคอลัมน์เดิม · ไม่ตรงสมุด = คำเตือน PP30_DECLARED_DIFFERS (ไม่ปฏิเสธ) ◂
 */
export async function markVatFiled(
  ctx: PeriodCtx,
  input: { periodKey: string; salesVat?: number | null; inputVat?: number | null; userId: string | null; note?: string | null; excessChoice?: Pp30ExcessChoice | null; actorType?: "USER" | "PLATFORM_USER" | "SYSTEM" | "API_KEY" },
): Promise<({ ok: true; lines: Pp30Lines; warnings: LegalWarning[] }) | { ok: false; reason: string }> {
  if (!isPeriodKey(input.periodKey)) return { ok: false, reason: "รูปแบบงวดไม่ถูกต้อง (ต้องเป็น YYYY-MM)" };
  return fileVatReturn(ctx, {
    periodKey: input.periodKey,
    userId: input.userId,
    note: input.note ?? null,
    excessChoice: input.excessChoice ?? null,
    declared: { salesVat: input.salesVat ?? null, inputVat: input.inputVat ?? null },
    ...(input.actorType ? { actorType: input.actorType } : {}),
  });
}

/**
 * ยกเลิกเครื่องหมายยื่น ภ.พ.30 (สิทธิ์ระดับเจ้าของ — เหมือน `account.wht.unfile`)
 * ACC T1.7 ▸ ไม่ลบแถว: ตั้ง unmarkedAt/โดยใคร/เหตุผล · ตัวเลขที่ยื่นยังอ่านได้ · ประวัติใน AuditLog (filing-history.ts) ◂
 */
export async function unmarkVatFiled(
  ctx: PeriodCtx,
  periodKey: string,
  opts: { userId?: string | null; reason?: string | null; actorType?: "USER" | "PLATFORM_USER" | "SYSTEM" | "API_KEY" } = {},
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = tenantDb(ctx);
  const row = await db.accountVatFiling.findFirst({ where: { periodKey, unmarkedAt: null } });
  if (!row) return { ok: false, reason: "งวดนี้ยังไม่ได้ทำเครื่องหมายยื่น" };
  // ACC T1.3 ▸ มีแบบยื่นเพิ่มเติมแล้ว = ไม่ยกเลิก (ไม่ทิ้งแบบเพิ่มเติมลอย) ◂
  const adds = await db.accountVatAdditionalFiling.count({ where: { periodKey } });
  if (adds > 0) return { ok: false, reason: `งวด ${periodKey} มีแบบยื่นเพิ่มเติมแล้ว ${adds} ครั้ง — ยกเลิกเครื่องหมายยื่นไม่ได้` };
  const reason = (opts.reason ?? "").trim().slice(0, 500) || null;
  const at = new Date();
  await db.$transaction(async (tx) => {
    await tx.accountVatFiling.update({ where: { id: row.id }, data: { unmarkedAt: at, unmarkedById: opts.userId ?? null, unmarkReason: reason } });
    await tx.auditLog.create({
      data: {
        tenantId: ctx.tenantId,
        actorType: opts.actorType ?? "USER",
        actorId: opts.userId ?? null,
        action: FILING_AUDIT.vatUnmark,
        targetType: "AccountVatFiling",
        targetId: row.id,
        before: filingSnapshot(row) as object,
        after: { periodKey, reason, unmarkedAt: at.toISOString() } as object,
      },
    });
  });
  return { ok: true };
}

/** งวดที่ทำเครื่องหมายยื่น ภ.พ.30 แล้ว (ใช้ติดป้ายในหน้า ภ.พ.30) */
export async function listVatFilings(ctx: PeriodCtx) {
  return tenantDb(ctx).accountVatFiling.findMany({ where: { unmarkedAt: null }, orderBy: { periodKey: "desc" } });
}
