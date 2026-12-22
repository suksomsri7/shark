// serialize-write.ts — คำตอบของ op เขียนงานประจำวัน (ใบ HRAPI-2) · กติกาเดียวกับ serialize.ts: สร้างทีละช่องจากรายชื่อที่อนุญาต ไม่ส่งแถวดิบ
//   ไม่มีเหตุผล/หมายเหตุที่ส่งเข้ามา (R3) · คำเตือนตารางกะ = รหัสกติกา + วัน/นาที + รหัสพนักงาน ไม่มีชื่อ
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** เพดานคำเตือนต่อคำตอบ (คัดลอกทั้งสัปดาห์) — จำนวนเต็มอยู่ที่ warningCount */
const WARN_CAP = 100;

export type RosterWarningOut = { rule: string; employeeId: string; day: string | null; weekStart: string | null; valueMin: number | null; limitMin: number | null };
export function serializeRosterWarning(raw: unknown): RosterWarningOut {
  const w = obj(raw);
  return { rule: String(w.rule ?? ""), employeeId: String(w.employeeId ?? ""), day: str(w.day), weekStart: str(w.weekStart), valueMin: num(w.valueMin), limitMin: num(w.limitMin) };
}
/**
 * เพิ่ม/ย้ายกะ — `published` เป็นเท็จเสมอจนกว่าจะเผยแพร่รอบใหม่ แต่แถวที่เคยประกาศ (`liveNow: true`) พนักงานเห็นค่าใหม่และตัวตัดสินเวลาใช้ค่าใหม่ทันที
 *   warnings null = ตรวจกติกาไม่ได้ (งานเขียนสำเร็จแล้ว) · leaveChecked false = คีย์นี้ไม่มีสิทธิ์อ่านใบลา จึงไม่มีคำเตือนเรื่องลา (ค่านี้ขึ้นกับ scope ไม่ใช่กับพนักงาน)
 */
export const serializeEntryWrite = (id: string, warnings: readonly unknown[] | null, o: { liveNow: boolean; leaveChecked: boolean }) => ({ id, published: false, liveNow: o.liveNow, leaveChecked: o.leaveChecked, warnings: warnings ? warnings.map(serializeRosterWarning) : null });
export const serializeEntryRemoved = (id: string, wasLive: boolean) => ({ id, deleted: true, wasLive });
/** เพดานรหัสแถวต่อคำตอบ (สร้าง/คัดลอก) */
const ID_CAP = 2000;

/** สร้างจากแม่แบบ / คัดลอกสัปดาห์ — จำนวนที่ข้ามแยกตามรหัสเหตุ */
export function serializeRosterBulk(raw: unknown) {
  const r = obj(raw);
  const skippedBy: Record<string, number> = {};
  for (const s of arr(r.skipped)) {
    const code = String(obj(s).reason ?? "OTHER");
    skippedBy[code] = (skippedBy[code] ?? 0) + 1;
  }
  const ids = arr(r.ids).map(String);
  return { created: num(r.created) ?? 0, skipped: arr(r.skipped).length, skippedBy, entryIds: ids.slice(0, ID_CAP), entryIdsTruncated: ids.length > ID_CAP };
}
export function serializeRosterCopy(raw: unknown, leaveChecked: boolean) {
  const w = arr(obj(raw).warnings);
  return { ...serializeRosterBulk(raw), leaveChecked, warningCount: w.length, warnings: w.slice(0, WARN_CAP).map(serializeRosterWarning) };
}

export const serializeRequestFiled = (raw: unknown) => ({ id: String(obj(raw).id ?? ""), status: str(obj(raw).status) ?? "PENDING" });
export const serializeOtFiled = (raw: unknown) => ({ id: String(obj(raw).id ?? ""), status: "PENDING", timing: str(obj(raw).timing), warnWeek: obj(raw).warnWeek === true });
export const serializeCancelled = (id: string) => ({ id, status: "CANCELLED" });
export const serializeTaskSet = (id: string, employeeId: unknown, done: boolean) => ({ id, employeeId: String(employeeId ?? ""), done });
export const serializeChecklistStarted = (raw: unknown, kind: string) => ({ employeeId: String(obj(raw).employeeId ?? ""), kind, created: num(obj(raw).created) ?? 0 });
