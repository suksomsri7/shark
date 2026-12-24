// op-kind-match.ts — ข้อเสนอ/ขั้นของแผนที่มาจากทะเบียน op เก็บ `payload.opId` คู่กับ `kind` = `<โมดูล>.<opId>` (H2-R2 M5 · pure)
//   ป้ายงาน · สิทธิ์คนกด · การถามสองชั้น ตัดสินจาก `kind` แต่ตัวลงมืออ่าน `opId` ⇒ สองค่านี้ต้องเป็นคำสั่งเดียวกัน ตรวจทั้งตอนสร้างและตอนลงมือ
export const OP_KIND_MISMATCH_TH = "คำสั่งของรายการนี้ไม่ตรงกับชื่องานบนการ์ด จึงทำให้ไม่ได้ — ให้เสนอใหม่อีกครั้ง";

const OP_MODULES = ["account", "kanban", "member", "crm", "pos", "hr"];

/** ข้อความไทยเมื่อ `opId` ไม่ตรงกับ `kind` · null = ตรง หรือไม่ใช่งานจากทะเบียน op */
export function opKindProblem(kind: unknown, payload: unknown): string | null {
  const p = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as Record<string, unknown>) : {};
  if (p.opId === undefined || typeof kind !== "string") return null;
  const dot = kind.indexOf(".");
  if (dot < 0 || !OP_MODULES.includes(kind.slice(0, dot))) return null;
  return p.opId === kind.slice(dot + 1) ? null : OP_KIND_MISMATCH_TH;
}
