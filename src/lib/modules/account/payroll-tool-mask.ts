// payroll-tool-mask.ts — ผลของเครื่องมือบัญชีสำหรับแอปภายนอกที่คนเชื่อมไว้โดยไม่ได้ติ๊กหัวข้อเงินเดือน (HRAPI-INT-3 · X1)
//   ตัวอ่านของสมุดบัญชีมีหลายสิบตัว (รายการเดินบัญชี · รายงานเงินสด · กระทบยอด · รายงานการแก้ไข · ผลตรวจสมุด · คิวรอตรวจ …) ⇒ ตัดที่ทางออกเดียวของเครื่องมือ
//   ไม่ใช่ทีละตัวอ่าน — ตัวอ่านใหม่ถูกคุมเอง · ใบสำคัญไหนเป็นเงินเดือน = payrollMatcher ตัวเดียวกับสมุดรายวัน
//   แถวที่เอ่ยถึงใบเงินเดือน (รหัสใบ · เลขที่ใบ · refType): ข้อความ = ป้ายจำกัดสิทธิ์ · ตัวเลขทุกช่อง = null · รหัสรอบจ่าย = null
//   ที่ยังอยู่โดยตั้งใจ: ยอดคงเหลือ/ยอดรวมของบัญชีและงบ (ข้อมูลบัญชีระดับร้าน — บอกไว้ในข้อความความยินยอมของหัวข้อบัญชี)
import { tenantDb } from "@/lib/core/db";
import { PAYROLL_MASK_LABEL, payrollMatcher } from "./payroll-mask";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
/** คำอธิบายที่ตัวลงบัญชีเงินเดือนเขียน (gl.ts PAYROLL_GL_TEXT · payroll.ts รุ่น 1) — ตัวกันชั้นที่สองเมื่อแถวไม่บอกเลขที่ใบ */
const PAY_MEMO = /เงินเดือน\s*งวด/;
/** ช่องข้อความที่บอกแค่ "ใบไหน เมื่อไร ใครทำ" — นอกนั้นในแถวเงินเดือนเป็นป้ายทั้งหมด (ช่องใหม่ = ปิดไว้ก่อน) */
const KEEP = /^(id|key|ref|entryId|journalId|journalNo|docNo|lineId|journalLineId|matchedLineId|date|at|period|periodKey|book|bookLabel|status|source|kind|category|checkId|severity|action|actionLabel|actorType|actorId|actorName|targetType|targetId|tool)$/;
const DROP = /^(refType|refId|refDocNo)$/;

function tokensOf(v: unknown, out: Set<string>): Set<string> {
  if (typeof v === "string") { if (v.length <= 300) for (const t of v.split(/[\s·←→,;:()[\]"«»]+/)) if (t.length >= 4 && t.length <= 60 && /\d/.test(t)) out.add(t); }
  else if (Array.isArray(v)) for (const x of v) tokensOf(x, out);
  else if (isObj(v)) for (const x of Object.values(v)) tokensOf(x, out);
  return out;
}

/** รหัส + เลขที่ของใบสำคัญเงินเดือน ในบรรดาที่ผลนี้เอ่ยถึง */
async function payrollEntriesIn(ctx: { tenantId: string; systemId: string }, value: unknown): Promise<ReadonlySet<string>> {
  const all = [...tokensOf(value, new Set())];
  const hit = new Set<string>();
  for (let i = 0; i < all.length; i += 5000) {
    const part = all.slice(i, i + 5000);
    const rows = await tenantDb(ctx).accountJournalEntry.findMany({
      where: { systemId: ctx.systemId, refType: { in: ["hr-payroll", "AccountManualJV"] }, OR: [{ id: { in: part } }, { docNo: { in: part } }] },
      select: { id: true, docNo: true, refType: true, idempotencyKey: true, reversalOfId: true, book: true },
    });
    const isPay = await payrollMatcher(ctx.tenantId, rows);
    for (const r of rows) if (isPay(r)) hit.add(r.id).add(r.docNo);
  }
  return hit;
}

function mask(v: unknown, pay: ReadonlySet<string>): unknown {
  const tells = (s: unknown): boolean => typeof s === "string" && (PAY_MEMO.test(s) || (s.length <= 300 && s.split(/[\s·←→,;:()[\]"«»]+/).some((t) => pay.has(t))));
  const row = (o: Obj): boolean => o.refType === "hr-payroll" || Object.values(o).some((x) => tells(x) || (isObj(x) && (tells(x.id) || tells(x.label))));
  const closed = (x: unknown, key: string): unknown => {
    if (typeof x === "number" || typeof x === "bigint" || DROP.test(key)) return null;
    if (typeof x === "string") return x === "" || KEEP.test(key) ? x : PAYROLL_MASK_LABEL;
    if (Array.isArray(x)) return x.map((y) => closed(y, key));
    if (isObj(x) && /^(ref|source|document)$/.test(key)) return null; // { type, id } ของรอบจ่าย
    return isObj(x) ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, closed(y, k)])) : x;
  };
  const walk = (x: unknown): unknown => {
    if (typeof x === "string") return PAY_MEMO.test(x) ? PAYROLL_MASK_LABEL : x;
    if (Array.isArray(x)) return x.map(walk);
    if (!isObj(x)) return x;
    if (row(x)) return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, closed(y, k)]));
    return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, walk(y)]));
  };
  return walk(v);
}

/** ผลของ op อ่าน → ผลที่แอปซึ่งไม่ได้รับอนุญาตเรื่องเงินเดือนเห็นได้ */
export async function withoutPayroll<T>(ctx: { tenantId: string; systemId: string }, value: T): Promise<T> {
  return mask(value, await payrollEntriesIn(ctx, value)) as T;
}

const leavesOf = (v: unknown): string[] =>
  typeof v === "string" ? (v && v.length <= 300 ? [v] : []) : Array.isArray(v) ? v.flatMap(leavesOf) : isObj(v) ? Object.values(v).flatMap(leavesOf) : [];

/**
 * H2-R3c ▸ ข้อความของข้อเสนอ (สรุป · หัว · ข้อผิดพลาดที่บอกยอด) → ที่แอปซึ่งไม่ได้รับอนุญาตเรื่องเงินเดือนเห็นได้
 *   หัวอย่างเดียวบอกไม่ได้ว่าเป็นใบเงินเดือน (ไม่มีเลขใบ) ⇒ ตัดสินจาก `refs` (รหัสที่ส่งมา + แถว statement ที่รหัสนั้นชี้: คำอธิบาย/ใบที่ผูก) และทุกบรรทัดของข้อความ
 *   รวมเป็นแถวเดียวกัน — ตัวใดตัวหนึ่งเป็นเงินเดือน = ปิดทุกข้อความใน `shown` ◂
 */
export async function proposalWithoutPayroll<T extends Record<string, string>>(ctx: { tenantId: string; systemId: string }, refs: unknown, shown: T): Promise<T> {
  const ids = leavesOf(refs);
  const lines = ids.length
    ? await tenantDb(ctx).accountBankStatementLine.findMany({ where: { systemId: ctx.systemId, id: { in: ids } }, select: { description: true, matchedEntryId: true, suggestedEntryId: true } })
    : [];
  const clues = [...ids, ...lines.flatMap((l) => leavesOf(l)), ...Object.values(shown).flatMap((t) => t.split("\n"))];
  const masked = (await withoutPayroll(ctx, { ...Object.fromEntries(clues.map((t, i) => [`clue${i}`, t])), ...shown })) as Record<string, string>;
  return Object.fromEntries(Object.keys(shown).map((k) => [k, masked[k]])) as T;
}
