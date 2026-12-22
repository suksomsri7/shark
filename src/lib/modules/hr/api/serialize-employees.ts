// serialize-employees.ts — คำตอบของ op เขียนทะเบียน/วงจรพนักงาน + รายการคีย์ API (ใบ HRAPI-4 · กติกาเดียวกับ serialize.ts: สร้างทีละช่อง ห้าม spread)
//   คำตอบของงานเขียน = รหัส + สิ่งที่เกิดขึ้น เท่านั้น — ไม่ส่งข้อมูลพนักงานกลับ (scope เขียนไม่ได้แปลว่าอ่านทะเบียนได้ · อ่านใช้ employees.get)
type Row = Record<string, unknown>;
const obj = (v: unknown): Row => (v && typeof v === "object" && !Array.isArray(v) ? (v as Row) : {});
const str = (v: unknown): string => (v === null || v === undefined ? "" : String(v));
const strOrNull = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const yes = (v: unknown): boolean => v === true;

export const serializeEmployeeCreated = (raw: unknown) => ({ employeeId: str(obj(raw).employeeId), unitId: strOrNull(obj(raw).unitId) });
export const serializeEmployeeUpdated = (employeeId: string, fields: readonly string[]) => ({ employeeId, updated: [...fields] });
/** `endDateStillSet: true` = วันสิ้นสุดเดิมยังอยู่ ⇒ ไม่อยู่ในรอบจ่าย ไม่ถูกตัดสินเวลา จัดกะ/ลาไม่ได้ จนกว่าจะล้าง */
export const serializeRestored = (raw: unknown, endDateStillSet: boolean) => ({ employeeId: str(obj(raw).employeeId), active: true, clockCodeCleared: yes(obj(raw).pinCleared), endDateStillSet });
export const serializeScheduleSaved = (employeeId: string, daysSet: number) => ({ employeeId, daysSet });
export function serializeOffboarded(raw: unknown) {
  const r = obj(raw);
  const c = obj(r.cancelled);
  return { employeeId: str(r.employeeId), clockCodeCleared: yes(r.pinRevoked), accessRevoked: yes(r.accessRevoked), accessKept: yes(r.accessKept), cancelled: { leaves: num(c.leaves), swaps: num(c.swaps), rosterDays: num(c.roster) } };
}
export const serializeNoteAdded = (raw: unknown, kind: string, visibleToEmployee: boolean) => ({ noteId: str(obj(raw).noteId), employeeId: str(obj(raw).employeeId), kind, visibleToEmployee });
export const serializeProbationPassed = (employeeId: string) => ({ employeeId, employmentStatus: "ACTIVE" });
export const serializeUnlinked = (employeeId: string, ended: unknown) => ({ employeeId, unlinked: num(ended) > 0 });

/** คีย์ API ตามการ์ดหน้าตั้งค่า — ไม่มีตัวคีย์ ต้นคีย์ (prefix) แฮช ผู้ออก หรือรายการ scope */
export function serializeApiKey(raw: unknown, now: number) {
  const r = obj(raw);
  const expired = !!r.expiresAt && Date.parse(str(r.expiresAt)) <= now;
  return {
    id: str(r.id),
    name: str(r.name),
    bundle: str(r.bundle),
    canUsePayData: yes(r.pay),
    status: r.revokedAt ? "REVOKED" : expired ? "EXPIRED" : "ACTIVE",
    createdAt: strOrNull(r.createdAt),
    lastUsedAt: strOrNull(r.lastUsedAt),
    expiresAt: strOrNull(r.expiresAt),
    revokedAt: strOrNull(r.revokedAt),
  };
}
export const serializeKeyRevoked = (id: string) => ({ id, status: "REVOKED" });
