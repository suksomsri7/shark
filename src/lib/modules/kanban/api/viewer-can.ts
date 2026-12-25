// api/viewer-can.ts — "ผู้เรียกคนนี้กดได้จริงไหม" ที่คำตอบอ่านแนบไปให้จอแอป/ผู้ช่วยภายนอก (K3b)
//
// ค่าจริง = สองชั้นของคำสั่งนั้นพร้อมกัน: (1) สิทธิ์ของผู้เรียก ณ ทางที่เขาเข้ามา (2) บทบาทในบอร์ด
// 🔴 ไม่พิมพ์คีย์สิทธิ์ซ้ำที่นี่: อ่านจาก `op.action` ของ op ตัวจริง + ตารางประตูแอป ⇒ เปลี่ยนสิทธิ์ของ op เมื่อไร ค่านี้เปลี่ยนตาม
// 🔴 เป็นคำบอกให้ซ่อนปุ่มเท่านั้น ไม่ใช่ด่าน — ทุกคำสั่งยังตรวจเองทุกครั้ง (ข้อสอบ NK3B-2.3 เทียบกับผลจริงทุกคู่)

import { actorCanOp, type ApiActor } from "@/lib/api/actor";
import { evaluate } from "@/lib/core/rbac";
import { hasBoardRole, type BoardRole } from "../access";
import { KANBAN_APP_ACCESS } from "./app-access";
import type { ApiOp } from "./op";

/**
 * ชั้นที่ 1 — ผู้เรียกผ่านด่านสิทธิ์ของ op นี้ไหม
 * คนในแอป = สิทธิ์ของปุ่มเว็บตามตาราง (`can`) · คนผ่านผู้ช่วย = สิทธิ์ของคนนั้นตอนกดยืนยัน (ตัวอ่านของผู้ช่วยถูกตัดเหลือสิทธิ์อ่าน จึงถาม `actor.can` ไม่ได้) · คีย์ = scope
 */
export function callerMay(actor: ApiActor, op: Pick<ApiOp, "id" | "action" | "altActions">): boolean {
  if (actor.kind !== "user") return actorCanOp(actor, op);
  const rule = actor.via === "app" ? KANBAN_APP_ACCESS.open[op.id] : undefined;
  if (actor.via === "app" && !rule) return false;
  const keys = rule?.can ?? [op.action, ...(op.altActions ?? [])];
  return keys.some((action) => evaluate(actor.membership, { module: "kanban", action }));
}

/** เครื่องมือที่เรียกผ่านคีย์ API: ชั้นนี้ไม่เห็น scope ของคีย์ ⇒ ตอบ `null` (ไม่รู้) ไม่ใช่ `false` ที่ทำให้ผู้ช่วยเข้าใจว่าทำไม่ได้ */
export const callerUnknown = (actor: ApiActor): boolean => actor.kind === "assistant";

/**
 * 🔴 สวิตช์เดียวของปุ่มในจอตั้งค่าบอร์ด/สมาชิก/ป้ายของแอป (มติผู้คุม K3i) — ปิด = `boards.get.viewerCan` ไม่มี 5 ช่อง
 *   `setVisibility` `setUnit` `manageMembers` `editLabel` `deleteLabel` ⇒ แอปที่ออกไปแล้วซ่อนปุ่มเอง (เปิดเมื่อช่องเป็น `true` เท่านั้น)
 * ไม่ใช่ด่านสิทธิ์: คำสั่งที่ประตูแอปเปิดอยู่และตรวจครบทุกครั้งไม่ว่าสวิตช์อยู่ตรงไหน
 * เปิด: เปลี่ยนเป็น `true` หลังลองแอปกับเซิร์ฟเวอร์จริงบน QC แล้ว + แก้ข้อสอบ NK3I-5.0 (จงใจให้แดง กันเปิดโดยไม่ตั้งใจ) · เป็น object เพื่อให้ข้อสอบลองทั้งสองสถานะ
 */
export const BOARD_SETTINGS_BUTTONS = { on: false };

/** ชั้นที่ 2 — แก้ของในบอร์ดได้ */
export const isEditor = (role: BoardRole | undefined): boolean => hasBoardRole(role ?? null, "EDITOR");

/**
 * มาทางเครื่องมือของผู้ช่วย/แอปภายนอก (K3c) — ผ่านคีย์ = kind `assistant` · ในนามคน = kind `user` ที่ไม่ได้มาจากประตูแอป (ดู `ApiActor.via`)
 * จอแอป (`via: "app"`) และ REST (kind `apikey`) = ไม่ใช่
 */
export const viaAssistant = (actor: ApiActor): boolean => actor.kind === "assistant" || (actor.kind === "user" && actor.via !== "app");
