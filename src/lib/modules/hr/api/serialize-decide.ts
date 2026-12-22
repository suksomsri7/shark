// serialize-decide.ts — คำตอบของ op ตัดสิน/ลงมือแทน (ใบ HRAPI-3) — ช่องต่อช่อง ห้าม spread แถวของบริการ
//   ไม่มี: ชื่อคน (คีย์อ่านรายชื่อที่ employees.*) · เหตุผล/หมายเหตุ · จำนวนเงิน · พิกัด/อุปกรณ์
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const intOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export type DecisionOut = { id: string; status: string };
export const serializeDecision = (id: string, status: unknown): DecisionOut => ({ id, status: text(status) });

/** OT: settled = คิดค่าแรงแล้วในทันที · false = รอปิดผลลงเวลาของวันนั้น (ตัวรายชั่วโมงทำต่อ) */
export const serializeOtDecision = (id: string, status: unknown, settled: unknown) => ({ id, status: text(status), settled: settled === true });

export type WarningOut = { rule: string; employeeId: string; day: string | null; weekStart: string | null; valueMin: number | null; limitMin: number | null };
export function serializeRosterWarning(raw: unknown): WarningOut {
  const r = obj(raw);
  return { rule: text(r.rule), employeeId: text(r.employeeId), day: text(r.day) || null, weekStart: text(r.weekStart) || null, valueMin: intOrNull(r.valueMin), limitMin: intOrNull(r.limitMin) };
}
export const serializeSwapDecision = (id: string, status: unknown, warnings: readonly unknown[]) => ({ id, status: text(status), warnings: warnings.map(serializeRosterWarning) });

/** ผลต่อรายการของการตัดสินเป็นชุด — `n` = ลำดับที่ส่งมา/ลำดับบนการ์ด (เริ่ม 1) */
export type BatchRow = { n: number; type: string; id: string; ok: boolean; status: string | null; code: string | null; message: string | null };
export type BatchOut = { decision: string; done: number; failed: number; partial: boolean; results: BatchRow[] };
export function serializeBatch(decision: string, rows: readonly BatchRow[]): BatchOut {
  const done = rows.filter((r) => r.ok).length;
  return {
    decision,
    done,
    failed: rows.length - done,
    partial: done > 0 && done < rows.length,
    results: rows.map((r) => ({ n: r.n, type: r.type, id: r.id, ok: r.ok, status: r.status, code: r.code, message: r.message })),
  };
}

export const serializePublish = (input: { from: string; to: string; unitId?: string }, published: unknown) => ({ from: input.from, to: input.to, unitId: input.unitId ?? null, published: intOrNull(published) ?? 0 });

export function serializeClockFor(raw: unknown) {
  const r = obj(raw);
  return { attendanceId: text(r.attendanceId), employeeId: text(r.employeeId), kind: text(r.kind), at: r.at instanceof Date ? r.at.toISOString() : null, deduped: r.deduped === true };
}
export function serializeRecompute(raw: unknown) {
  const r = obj(raw);
  return { dayId: text(r.id), changed: r.changed === true, removed: r.voided === true, version: intOrNull(r.version) };
}
