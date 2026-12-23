// http-errors.ts — คำปฏิเสธของตัวอ่าน/บริการของ HR → รหัส REST ของ `/api/v1/hr` (ใบ H4.8 · brief R5 · แบบ pos/api/http-errors.ts)
//
// กติกา (R5):
//   ตัวอ่านคืน null / "NO" / ระบบอื่น / ร้านอื่น / id ที่ไม่มี ⇒ 404 not_found **ไบต์เดียวกันทุกกรณี** (ไม่บอกว่ามีข้อมูลอยู่)
//   ค่าที่ส่งมาใช้ไม่ได้ ⇒ 422 · สถานะไม่เปิดให้ทำ ⇒ 409 state_conflict · ใบลาซ้อน ⇒ 409 duplicate
//   message_th = ข้อความไทยคงที่ของตัวอ่าน/บริการเดิม (เขียนให้เจ้าของร้านอ่านอยู่แล้ว) · message_en = ASCII ของตารางนี้
// 🔴 คำปฏิเสธที่เกิดก่อนเขียนทุกอย่างติดธง nothingWritten (ปล่อยการจองกันซ้ำ — ลองใหม่ด้วยคีย์เดิมได้)
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { LEAVE_TEXT } from "../leave";
import type { HrOpMeta } from "./access";

const NOT_FOUND_TH = "ไม่พบข้อมูลนี้ในระบบงานบุคคล หรือคีย์นี้ไม่มีสิทธิ์ดู";
const NOT_FOUND_EN = "Not found in this HR system, or not available to this key.";

const KEY_SCOPE_TH = "คีย์นี้ไม่มีสิทธิ์ทำรายการนี้ในระบบงานบุคคล";
const PERSON_TH: Readonly<Record<string, string>> = {
  [NOT_FOUND_TH]: "ไม่พบข้อมูลนี้ในระบบงานบุคคล หรือบัญชีของคุณไม่มีสิทธิ์ดู",
  [KEY_SCOPE_TH]: "บัญชีของคุณไม่มีสิทธิ์ทำรายการนี้ในระบบงานบุคคล — ขอสิทธิ์จากเจ้าของร้าน",
};
/** HRAPI-FINAL-FIX (L5) ▸ คำปฏิเสธที่เขียนไว้สำหรับคีย์ API → คำของ "คน" (ในแอป · แอปที่คนเชื่อม · คนกดยืนยัน) — ข้อความอื่น = null */
export const hrPersonWording = (messageTh: string): string | null => PERSON_TH[messageTh] ?? null;

/** 404 เดียวของทุก op — สร้างใหม่ทุกครั้ง (ธง nothingWritten ผูกกับ object) */
export const hrNotFound = (): ApiError => nothingWritten(new ApiError(404, "not_found", NOT_FOUND_TH, NOT_FOUND_EN));

/** scope ที่ handler ตรวจซ้ำ (ชนิดรายงาน · hr.leave.decide ของการยื่นแทน) — รูปเดียวกับด่านของแกน */
export const hrScopeMissing = (scope: string): ApiError =>
  nothingWritten(new ApiError(403, "scope_missing", KEY_SCOPE_TH, "This API key does not have the scope required for this operation.", `ต้องการสิทธิ์ ${scope}`));

/** ปฏิเสธตามกติกาของ HR ที่ scope แก้ไม่ได้ (ใบลาของเจ้าของร้าน · ของผู้ออกคีย์เอง) */
export const hrForbidden = (th: string, en: string): ApiError => nothingWritten(new ApiError(403, "forbidden", th, en));

/** คนที่กด/ถามไม่มีสิทธิ์ของปุ่มนี้บนหน้าจอ (HRAPI-0) */
export const hrPersonForbidden = (): ApiError =>
  hrForbidden("บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ในระบบงานบุคคล — ขอสิทธิ์จากเจ้าของร้าน", "This person does not have the right to do this in the HR system.");

/**
 * HRAPI-0 · มติ R1 — ด่านช่องทางที่เดียวของทุก op (dispatch.ts เรียกก่อนอ่านเนื้อคำขอ · defineHrOp เรียกซ้ำก่อน handler) · null = ผ่าน
 *   คีย์ + ของตัวพนักงานเอง = person_required · คีย์ยิง REST ตรงกับ op ที่ต้องมีคนยืนยัน / คีย์เขียนผ่านเครื่องมือเอง = human_confirmation_required
 */
export function hrChannelRefusal(op: { kind: string; tool?: { name: string }; hr: Pick<HrOpMeta, "channel" | "person"> }, who: { key: boolean; assistant?: boolean; via: "rest" | "tool" }): ApiError | null {
  if (who.assistant && op.kind !== "read") return needsHuman(op.tool); // รอบแก้ F1: ผู้ช่วยอ่านได้อย่างเดียว ไม่ว่าเข้ามาทางไหน
  if (!who.key) return null;
  if (op.hr.person) return nothingWritten(new ApiError(403, "person_required", "รายการนี้เป็นของพนักงานแต่ละคน ต้องทำด้วยบัญชีของตัวเองในแอป คีย์ API ทำแทนไม่ได้", "This belongs to an individual employee and needs that person's own account. API keys cannot do it."));
  if (op.hr.channel === "tool" || (who.via === "tool" && op.kind !== "read")) return needsHuman(op.tool);
  return null;
}
const needsHuman = (tool?: { name: string }): ApiError =>
  nothingWritten(
    new ApiError(403, "human_confirmation_required", "รายการนี้ต้องมีคนในร้านกดยืนยันในแอปก่อนเสมอ — คีย์ API สั่งตรงไม่ได้ ให้เสนอผ่านเครื่องมือ MCP แทน", "A person in the shop must confirm this in the app. API keys cannot run it directly; propose it with the MCP tool named in hint.", tool ? `ใช้เครื่องมือ ${tool.name} (MCP /api/v1/mcp)` : undefined),
  );

/** HRAPI-24-FIX ▸ op `rest+tool` ที่ "ข้อมูลแถวนี้/ช่องนี้" มีผลกับค่าจ้าง: คีย์ยิง REST ตรง = 403 รหัสเดียวกับ op tier 3 (`why` = ประโยคที่บอกเหตุ) ◂ */
export const hrConfirmFirst = (tool: string, whyTh: string, whyEn: string): ApiError =>
  nothingWritten(new ApiError(403, "human_confirmation_required", `${whyTh} จึงต้องมีคนในร้านกดยืนยันในแอป — คีย์ API ทำเองไม่ได้ ให้เสนอผ่านเครื่องมือ MCP แทน`, `${whyEn} A person in the shop must confirm it in the app; propose it with the MCP tool named in hint.`, `ใช้เครื่องมือ ${tool} (MCP /api/v1/mcp)`));

/** บัญชีนี้ไม่ได้ผูกกับพนักงานที่ยังทำงานอยู่ในระบบนี้ (op ของตัวพนักงานเอง) */
export const hrNotLinked = (): ApiError => hrForbidden("บัญชีนี้ยังไม่ได้ผูกกับพนักงานในระบบงานบุคคลนี้ — ให้ผู้ดูแลผูกบัญชีก่อน", "This account is not linked to a working employee of this HR system.");

/** ขึ้นต้นของ hint ที่เป็นรหัสให้โปรแกรมอ่าน (ไม่ขึ้นการ์ดของคน) */
export const RESULT_CODE_HINT = "code=";
const CONFLICT = /(STALE|ALREADY|DUPLICATE|OVERLAP|LOCKED|CLOSED|CHANGED|CONFLICT|POSTED|NOT_DRAFT|NOT_APPROVED|NOT_FINAL|BAD_STATUS|IN_RUN|IN_APPROVAL|DECIDED|BOUND|LATER_RUN|SELF_DECISION|SAME_PERSON|OWN_PAY|RECOMPUTE)/;
/**
 * รอบแก้ B4 — บริการคืน `{ ok: false, code?, reason?/note?/message? }` แทนการโยน ⇒ คำปฏิเสธ ไม่ใช่สำเร็จ:
 *   สถานะ/ชนกัน = 409 state_conflict · อื่น ๆ = 422 unprocessable · NOT_FOUND = 404 เดียวกับ id ที่ไม่มี · FORBIDDEN = 403
 *   รหัสของบริการอยู่ใน `hint` = "code=<CODE>" (แกนไม่ส่ง details ของงานเขียนออกทาง REST) · **ไม่ติดธง nothingWritten** (บริการบางตัวเขียนบางส่วนก่อนปฏิเสธ) — รู้แน่ว่าไม่ได้เขียน ให้ op โยนเอง
 */
export function hrResultRefusal(r: Readonly<Record<string, unknown>>): ApiError {
  const code = typeof r.code === "string" && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(r.code) ? r.code : "REFUSED";
  if (/^NOT_FOUND/.test(code)) return hrNotFound();
  const th = [r.reason, r.note, r.message].find((x): x is string => typeof x === "string" && /[\u0e00-\u0e7f]/.test(x))?.slice(0, 500) ?? "ระบบงานบุคคลไม่รับรายการนี้ — เปิดหน้าจอของงานนี้เพื่อดูสาเหตุ";
  const hint = `${RESULT_CODE_HINT}${code}`;
  if (/^(FORBIDDEN|PERMISSION_DENIED)$/.test(code)) return new ApiError(403, "forbidden", th, "The HR system does not allow this for the acting person. See hint.", hint);
  return CONFLICT.test(code.toUpperCase())
    ? new ApiError(409, "state_conflict", th, "The record is not in a state that allows this. See message_th and hint.", hint)
    : new ApiError(422, "unprocessable", th, "The HR system refused this. See message_th and hint.", hint);
}

/** ค่าที่ส่งมาใช้ไม่ได้ (ตรวจใน handler — คู่กับ 422 validation ของ zod) */
export const hrValidation = (th: string, en: string, path: string): ApiError => nothingWritten(new ApiError(422, "validation", th, en, undefined, [{ path, message: th }]));

/** ตัวอ่านปฏิเสธด้วยข้อความไทยคงที่ (ช่วงวันเกิน · ข้อมูลมากเกิน) ⇒ 422 unprocessable */
export const hrUnprocessable = (th: string): ApiError => nothingWritten(new ApiError(422, "unprocessable", th, "The HR system cannot answer this request as asked. See message_th."));

/** สถานะไม่เปิดให้ทำ (สลิปที่ยังไม่ออก/ถูกถอน · ข้อมูลสลิปไม่ครบ) ⇒ 409 state_conflict */
export const hrStateConflict = (th: string): ApiError => nothingWritten(new ApiError(409, "state_conflict", th, "The record is not in a state that allows this. See message_th."));

/** คำปฏิเสธของ `requestLeave` (HrLeaveRequestError — ข้อความไทยคงที่ ไม่มีชื่อคน) → HTTP · ใบซ้อน = 409 duplicate · อื่น ๆ = 422 */
export function leaveRefusalHttp(message: string): ApiError {
  if (message === LEAVE_TEXT.overlap) return nothingWritten(new ApiError(409, "duplicate", message, "A pending or approved leave already covers these days."));
  return nothingWritten(new ApiError(422, "unprocessable", message, "The HR system refused this leave request. See message_th."));
}
