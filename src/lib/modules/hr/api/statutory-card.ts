// statutory-card.ts — ของร่วมของ op ไฟล์โอน · แบบยื่น · 50 ทวิ · หนังสือรับรองเงินเดือน (ใบ HRAPI-9): ด่านของคน · คำปฏิเสธของบริการ → HTTP · บรรทัดบนการ์ดยืนยัน
//   การ์ดบอกสิ่งที่หน้าจอบอกก่อนกดปุ่มเดียวกัน (ใครไม่อยู่ในไฟล์ · คำเตือน · ยังไม่ทดสอบกับธนาคาร/กรม) — คนกดยืนยันไม่ได้เห็นหน้าจอ
import { createHash } from "node:crypto";
import type { ApiActor } from "@/lib/api/actor";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import thMessages from "@/messages/th/common.json";
import { bankGateOf } from "../bank-files/service";
import { dayLabel, periodLabel } from "../period-label";
import type { HrOpMeta, HrTargetCtx, HrViewer } from "./access";
import { hrExpected } from "./actor";
import { bahtTh, typed, type HrCardLine } from "./card";
import { hrForbidden, hrNotFound, hrResultRefusal, RESULT_CODE_HINT } from "./http-errors";

export const STATUTORY_TEST = "qc-hr-api-9";
/** ด่านของส่วนไฟล์โอน/แบบยื่น/หนังสือรับรอง (bankGateOf): เจ้าของร้าน หรือ อ่าน+จ่ายเงินเดือนที่ให้ชัด และดูแลทุกสาขา — บริการอ่าน Membership ซ้ำเองทุกตัว */
export const STATUTORY_WRITER = { personKeys: ["hr.payroll.pay"], personGate: (v: HrViewer): boolean => bankGateOf(v) } as const satisfies Partial<HrOpMeta>;
/** ปุ่มที่หน้าจอมีให้เจ้าของร้านเท่านั้น: ยกเลิกใบ · บัญชีต้นทาง · ข้อมูลผู้จ่ายเงิน */
export const OWNER_WRITER = { personKeys: ["hr.payroll.pay"], personGate: (v: HrViewer): boolean => v.role === "OWNER" && bankGateOf(v) } as const satisfies Partial<HrOpMeta>;

// ── คำปฏิเสธของบริการ ──
const CONFLICT: ReadonlySet<string> = new Set(["STALE", "STATUS", "CHANGED", "EXPIRED", "FORMAT_OFF", "VOIDED", "CERT_EXISTS", "CERT_CHANGED", "NOT_FINAL", "NOT_PAID", "NOT_DECIDABLE"]);
const FORBIDDEN: ReadonlySet<string> = new Set(["PROFILE_OWNER", "VOID_OWNER", "CERT_VOID_OWNER", "OWN"]);
type Fail = { ok: false; code: string; reason: string };
/** บริการชุดนี้ปฏิเสธก่อนเขียน หรือย้อนทั้งธุรกรรมเสมอ ⇒ ติดธง nothingWritten ทุกตัว · "NO" (ไม่พบ/ระบบอื่น/ร้านอื่น/ไม่มีสิทธิ์) = 404 เดียว */
export function statutoryRefusal(r: Fail): ApiError {
  if (r.code === "NO") return hrNotFound();
  if (FORBIDDEN.has(r.code)) return hrForbidden(r.reason, "The payroll screen does not allow this for the acting person. See message_th.");
  if (CONFLICT.has(r.code)) return nothingWritten(new ApiError(409, "state_conflict", r.reason, "The record is not in a state that allows this. See message_th and hint.", `${RESULT_CODE_HINT}${r.code}`));
  return nothingWritten(hrResultRefusal(r));
}
export function assertDone<T extends { ok: true }>(r: T | Fail): asserts r is T {
  if (!r.ok) throw statutoryRefusal(r);
}
export const refuse = (code: string, reason: string): never => {
  throw statutoryRefusal({ ok: false, code, reason });
};

/** ข้อมูลที่คนเห็นบนการ์ด (`basis`) ต้องตรงกับตอนนี้ — ใช้กับค่าตั้งที่บริการไม่มีตัวเทียบในธุรกรรม (บันทึกทับแถวเดียว) */
export function assertSeen(actor: ApiActor, digestNow: string): void {
  if (hrExpected(actor).digest !== digestNow) refuse("STALE", "ข้อมูลเปลี่ยนไปหลังเสนอรายการนี้ ระบบจึงยังไม่ได้บันทึก — เสนอใหม่อีกครั้ง");
}
/** ลายนิ้วมือที่คนเห็น → ส่งให้บริการเทียบในธุรกรรมเดียวกับการเขียน */
export const seenDigest = (actor: ApiActor): string => String(hrExpected(actor).digest);
export const fingerprint = (v: unknown): string => createHash("sha256").update(JSON.stringify(v)).digest("hex");

/** ข้อความที่คืนผู้กระทำคนนี้มีชื่อพนักงานได้ไหม — คีย์ต้องถือสิทธิ์อ่านรายชื่อ (กติกาเดียวกับ `say` ของสะพาน) · คน = ผ่านด่านหน้าจอมาแล้ว */
export const seesNames = (actor: ApiActor): boolean => actor.kind !== "apikey" || actor.can("hr.employee.read");
/** เรียงตามลำดับสำคัญของรหัส (ไม่อยู่ในรายการ = ท้าย) — ข้อความยาวถูกตัดจากท้าย จึงต้องเอาเรื่องเงินขึ้นก่อน */
export const byWeight = <X,>(rows: readonly X[], code: (x: X) => string, order: readonly string[]): X[] => {
  const at = (x: X) => (order.includes(code(x)) ? order.indexOf(code(x)) : order.length);
  return [...rows].sort((a, b) => at(a) - at(b));
};
/** ไฟล์ที่ยังดาวน์โหลดได้ (ยังไม่หมดอายุ) · บริการคืนไม่เกิน 50 แถวล่าสุด */
export const liveFiles = (items: readonly { expiresAt: string }[]): number => items.filter((f) => Date.parse(f.expiresAt) > Date.now()).length;

// ── แถวที่การ์ดต้องรู้ ──
const dbOf = (c: HrTargetCtx) => tenantDb(c.ctx);
export const runRow = (c: HrTargetCtx, runId: string) => dbOf(c).hrPayrollRun.findFirst({ where: { id: runId }, select: { id: true, periodKey: true, status: true, payDate: true } });
/** ชื่อพนักงานสำหรับหัว/บรรทัดการ์ด = «ชื่อ» (คนพิมพ์เอง) · ไม่พบ = null */
export const employeeName = async (c: HrTargetCtx, id: string): Promise<string | null> => {
  const e = await dbOf(c).hrEmployee.findFirst({ where: { id }, select: { name: true } });
  return e ? (typed(e.name) ?? "ไม่มีชื่อ") : null;
};

// ── ข้อความ (ป้ายชุดเดียวกับหน้าจอ) ──
export const TH = { bank: thMessages.hr.bank, filing: thMessages.hr.filing, cert: thMessages.hr.salaryCert };
export const periodTh = (key: string): string => (/^\d{4}$/.test(key) ? `ปี ${Number(key) + 543}` : periodLabel(key, "th"));
export const yearTh = (y: number): string => `${y + 543} (ค.ศ. ${y})`;
/** "YYYY-MM-DD" หรือเวลา → "25 พ.ย. 2569" (วันไทย) */
export const dayTh = (day: string | Date): string => dayLabel(day, "th");
/** บรรทัดที่ไม่ใช่ช่องของ input (ผลที่ตามมา/คำเตือน) */
export const note = (th: string): HrCardLine => ({ f: [], th });
const MORE = "… (ดูครบที่หน้าเงินเดือน)";
/**
 * จัดกลุ่มตามเหตุ → "เหตุ n คน (ชื่อ, ชื่อ และอีก k คน) · …" ไม่เกิน `max` ตัว — การ์ดยาวได้ 1,500 ตัว ร้านที่ขาดข้อมูลหลายคนต้องยังเสนอได้
 *   ยาวเกิน = ลดจำนวนชื่อก่อน (6 → 3 → 1 → 0) จำนวนคนของทุกเหตุยังอยู่ · ยังเกินอีก = ตัดท้ายพร้อมบอก (ผู้เรียกเรียงเรื่องเงินไว้ก่อน) · name null = เรื่องของทั้งไฟล์
 *   `satang` = เงินของคนนั้น ⇒ ทุกเหตุบอกยอดรวมด้วย · `names: false` = ไม่บอกชื่อเลย (ผู้เรียกไม่มีสิทธิ์อ่านรายชื่อ) · `keepAll` = ไม่ตัดท้าย (เหตุมีจำนวนจำกัด)
 */
export type GroupRow = { cause: string; name: string | null; satang?: number };
export function groupedTh(rows: readonly GroupRow[], max: number, o: { names?: boolean; keepAll?: boolean } = {}): string {
  const by = new Map<string, string[]>();
  const sum = new Map<string, number>();
  for (const r of rows) {
    by.set(r.cause, [...(by.get(r.cause) ?? []), ...(r.name === null ? [] : [typed(r.name) ?? "ไม่ทราบชื่อ"])]);
    if (r.satang !== undefined) sum.set(r.cause, (sum.get(r.cause) ?? 0) + r.satang);
  }
  const text = (shown: number): string =>
    [...by].map(([cause, names]) => (names.length ? `${cause} ${names.length} คน${sum.has(cause) ? ` ${bahtTh(sum.get(cause))}` : ""}${shown ? ` (${names.slice(0, shown).join(", ")}${names.length > shown ? ` และอีก ${names.length - shown} คน` : ""})` : ""}` : cause)).join(" · ");
  for (const n of o.names === false ? [0] : [6, 3, 1, 0]) if (Array.from(text(n)).length <= max) return text(n);
  if (o.keepAll) return text(0);
  return `${Array.from(text(0)).slice(0, max - Array.from(MORE).length).join("")}${MORE}`;
}
export const PERSONAL_FILE = "ไฟล์มีข้อมูลส่วนบุคคลของพนักงาน — ดาวน์โหลดได้ที่หน้าเงินเดือน หรือด้วยคีย์ที่เจ้าของร้านอนุญาตให้อ่านไฟล์";
