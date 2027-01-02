// api/guards.ts — ด่านเสริมของชั้น REST ที่ใช้ร่วมกันหลายไฟล์ op (K2a-fix)
import { isAgentActor, type ApiActor } from "@/lib/api/actor";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { KanbanBoardArchivedError, KanbanNotFoundError } from "../access";
import { HrCheckFailedError } from "../hr-cards";
import { assertCardRole, keyIssuerSeesBoard } from "../members";
import { FieldChangedError } from "../content-version";
import { KANBAN_DENY_TH, kanbanCtxOf } from "./actor";

/**
 * ปุ่มเว็บบางปุ่มตรวจคีย์ชั้น 1 หลวมกว่างานที่ทำจริง (เช่น แถบเลือกหลายใบใช้ `kanban.card.update` ตัวเดียวแม้เก็บเข้าคลัง)
 * — คนจึงทำได้เท่าเว็บ แต่คีย์ API ที่เจ้าของร้านจงใจไม่ติ๊กสิทธิ์ไว้ ต้องไม่ได้สิทธิ์นั้นคืนมาทางอ้อม
 * ⇒ `op.action` คงเท่าเว็บ แล้วเรียกด่านนี้ใน handler: ขาดสิทธิ์ข้อใดข้อหนึ่ง = 403 ก่อนทำอะไรทั้งสิ้น
 */
export function assertKeyScope(actor: ApiActor, ...scopes: string[]): void {
  if (actor.kind !== "apikey") return;
  const missing = [...new Set(scopes)].filter((s) => !actor.can(s));
  if (missing.length === 0) return;
  throw new ApiError(403, "scope_missing", KANBAN_DENY_TH, "This API key does not have the scope required for this change.", `ต้องการสิทธิ์ ${missing.join(", ")}`);
}

/**
 * ผู้เรียกเห็นได้ไหมว่าใครอยู่ในบอร์ดนี้ (K4b · มติเจ้าของ 1 ม.ค. 2570) — คนในแอป/ในนามคน: สิทธิ์ของเขาเองตัดสินที่ service อยู่แล้ว
 * คีย์ API (และผู้ช่วยผ่านคีย์ ซึ่งไม่รู้คนออกคีย์): ต้องเป็นบอร์ดที่คนออกคีย์เปิดได้ตอนนี้ · การอ่านการ์ด/บอร์ดด้วยคีย์ยังเป็น D18
 */
export async function seesBoardMembers(actor: ApiActor, boardId: string): Promise<boolean> {
  return actor.kind === "user" || keyIssuerSeesBoard(kanbanCtxOf(actor), boardId);
}

/** ด่านของทุกคำสั่งสมาชิกบอร์ด — ไม่ผ่าน = คำตอบเดียวกับบอร์ดไม่มีจริง */
export async function assertSeesBoardMembers(actor: ApiActor, boardId: string): Promise<void> {
  if (!(await seesBoardMembers(actor, boardId))) throw new KanbanNotFoundError();
}

/**
 * "มีจริงแต่มองไม่เห็นบอร์ด" กับ "ไม่มีจริง" ต้องได้คำตอบเดียวกันทุกตัวอักษร (K2-COMMON ข้อ 3)
 * service เดิมใช้ข้อความคนละประโยค ("ไม่พบบอร์ดนี้" / "ไม่พบเทมเพลตนี้") ⇒ รวมเป็นประโยคเดียวต่อทรัพยากรที่ชั้น op
 */
export async function hideNotFound<T>(messageTh: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof KanbanNotFoundError) throw new KanbanNotFoundError(messageTh);
    throw e;
  }
}

/** ช่องข้อมูลถูกแก้หลังอ่าน (K3s) → 409 พร้อมค่าล่าสุดใน `details` · ยังไม่เขียนอะไร (`details` ของคำสั่งเขียนยังไม่ถึงผู้เรียก — ดู `boardOpenOrRetry`) */
export async function staleFieldOr409<T>(hintTh: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof FieldChangedError)) throw e;
    throw nothingWritten(new ApiError(409, "state_conflict", e.message, "Someone changed this field since you read it. Nothing was written. `details` holds the current values.", hintTh, Object.entries(e.latest).map(([path, message]) => ({ path, message }))));
  }
}

/** สร้างการ์ดลงบอร์ดในคลัง (K3c): service โยนก่อนเขียนทุกอย่าง ⇒ ติดธงไว้ — กู้บอร์ดแล้วส่งซ้ำด้วย Idempotency-Key เดิมต้องทำได้ ไม่ใช่ได้ 409 เก่า */
export async function boardOpenOrRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof KanbanBoardArchivedError)) throw e;
    // K3l: `details` บอกบอร์ดที่ต้องกู้ · ทางเขียนยังไม่ถึงผู้เรียก เพราะ `lib/api/idempotency.ts` ทิ้ง `details` (ขอฐานไว้ตั้งแต่ K3b)
    throw nothingWritten(new ApiError(409, "state_conflict", e.message, "This board is archived. Restore the board first.", undefined, e.boardId ? [{ path: "boardId", message: e.boardId }] : undefined));
  }
}

/** บันทึกบอร์ดเป็นแม่แบบ (K3x): ตัดสินการ์ดงานบุคคลไม่ได้ = 503 ยังไม่ได้บันทึก ส่งซ้ำด้วยคีย์เดิมได้ */
export async function hrCheckOrRetry<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof HrCheckFailedError)) throw e;
    throw nothingWritten(new ApiError(503, "upstream_unavailable", e.message, "The cards could not be checked right now, so the template was not saved. Send the same request again."));
  }
}

/**
 * การ์ดที่ผู้เรียกจะเขียน (K2c ก1 ก2) — ต้องเป็น EDITOR ของบอร์ดที่การ์ดอยู่ เท่า `assertCardRole` ใน server action
 * คีย์ API ผ่านเหมือนเดิม: scope เขียนตัวใดก็ได้ = EDITOR ทุกบอร์ด (D18) · การ์ดที่มองไม่เห็น = ไม่มีจริง
 */
export function assertCardEditor(actor: ApiActor, cardId: string): Promise<unknown> {
  return hideNotFound("ไม่พบการ์ดนี้", () => assertCardRole(kanbanCtxOf(actor), cardId, "EDITOR"));
}

/**
 * ผู้เรียกที่ไม่ใช่คีย์ และรู้ว่าเป็นคนไหน (K2b)
 * agent ที่อ่านในนามคน (`via: "assistant"` — `lib/ai/kanban-ops.ts` assistantActor) ไม่ใช่คนกดเอง ⇒ ไม่ผ่าน (native B2b)
 * — ใช้กับสิ่งที่คีย์ API ทำแทนไม่ได้ไม่ว่าจะติ๊กสิทธิ์อะไรไว้
 * ผ่านเฉพาะ kind `user` + มี `userId` + ไม่พ่วง `keyId` + ไม่ใช่ผู้ช่วย · REST สร้างผู้เรียกจาก `kanbanApiKeyActor` ทางเดียว (kind `apikey` เสมอ) จึงถูกปฏิเสธทุกคำขอ
 */
export function requirePerson(actor: ApiActor, code: "person_required" | "human_confirmation_required", th: string, en: string): string {
  if (actor.kind === "user" && actor.userId && !actor.keyId && !isAgentActor(actor)) return actor.userId;
  throw nothingWritten(new ApiError(403, code, th, en));
}
