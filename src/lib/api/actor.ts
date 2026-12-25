// actor.ts — "ผู้กระทำ" ของ REST ทุกโมดูล เมื่อคนเรียกคือ **API key** ไม่ใช่คนที่ล็อกอิน
// (ยกมาจาก `modules/account/api/actor.ts` ตอน K1.15 — ของกลางของแพลตฟอร์ม ไม่ใช่ของบัญชี)
//
// ปัญหา: โมดูลตรวจสิทธิ์ผ่านฟังก์ชันของตัวเอง (`accountCan(auth, action)` / `canReadKanban(actor)`)
// ซึ่งรับ `auth` ของ session (user + Membership + Tenant) — REST ไม่มีสิ่งนั้น มีแค่ scope ที่ติดมากับคีย์
//
// ทางออก: แต่ละโมดูลแปลง scope ของคีย์เป็น "วิธีตัดสินสิทธิ์" ของตัวเอง แล้วผูกมาเป็นฟังก์ชัน `can()`
//   ⇒ แกนกลาง (run/require/dispatch) ไม่ต้องรู้จักทะเบียนสิทธิ์ของโมดูลไหนเลย
//   ⇒ โมดูลใหม่เสียบเข้ามาได้โดยไม่ต้องแก้แกน (บอร์ดงาน K1.15 เป็นรายที่สอง)
//
// 🔴 `can` ของแต่ละโมดูลต้องเดินผ่าน IMPLIES ชุดเดียวกับหน้าจอเสมอ ไม่งั้นคีย์ที่ถือ `account.doc.create`
//    จะอ่านเอกสารที่ตัวเองเพิ่งสร้างไม่ได้ (สิทธิ์หายเงียบ ๆ)

import type { ActorType } from "@prisma/client";
import type { MembershipCtx } from "@/lib/core/rbac";
import type { Prisma } from "@prisma/client";

/**
 * ใครเป็นคนสั่ง op นี้ (3 แบบ — ทางเดินโค้ดเดียวกันทั้งหมด):
 *   `apikey`    REST `/api/v1/<module>/*` (แอปภายนอกถือคีย์)
 *   `user`      คนในร้าน (สิทธิ์ = Membership ของคนกดจริง) — กดยืนยันข้อเสนอของผู้ช่วย AI หรือกดเองในแอป (แยกด้วย `via`)
 *   `assistant` ผู้ช่วย AI อ่านข้อมูลเอง (อ่านอย่างเดียวเสมอ — เขียนต้องผ่าน proposal ให้คนกด)
 */
export type ApiActorKind = "apikey" | "user" | "assistant";

export type ApiActor = {
  kind: ApiActorKind;
  tenantId: string;
  /** ระบบ (AppSystem) ที่คำขอนี้ทำงานอยู่ — resolve แล้วใน require.ts */
  systemId: string;
  /**
   * native B1 — ช่องทางของ kind `user`: `"app"` = คนที่ล็อกอินกดเองในแอป (`/api/mobile/v1/*` · app-gateway.ts)
   *   `"assistant"` (B2b) = ผู้ช่วย/MCP อ่านในนามคนนี้ (หรือด้วยคีย์นี้ — kind `apikey` ของ POS/HR ทางเครื่องมือ) — สิทธิ์เป็นของคน แต่ไม่ใช่คนกดเอง (`isAgentActor`)
   *   `"mcp-auto"` (B2d) = AI ที่เชื่อมไว้ทำทันทีในนามคนนี้ ไม่มีคนกด — ออกให้โดย `run.ts` เมื่อมีตั๋ว (`immediate-ticket.ts`) เท่านั้น
   * ไม่มีค่า = ยืนยันข้อเสนอของผู้ช่วย AI (พฤติกรรมเดิม) ⇒ ห้ามอ่าน kind `user` ว่า "มาจาก AI" โดยไม่ดูช่องนี้
   */
  via?: "app" | "assistant" | "mcp-auto";
  /**
   * B2d ▸ มากับ `mcp-auto` เท่านั้น: `recheckInTx` ต้องเรียกในธุรกรรมที่ลงมือก่อนเขียน (false = ห้ามเขียน) ·
   *   `ref` ต้องเขียนลงกับผลในธุรกรรมเดียวกัน ⇒ รู้ผลจริงได้แม้ล้มหลังเขียน (`ai/immediate-outcome.ts`) ◂
   */
  atOnce?: { ref: string; recheckInTx: (tx: Prisma.TransactionClient) => Promise<boolean> };
  /**
   * B2-R8 ▸ คนกดย้อนงานที่ AI ทำทันที (`ai/secretary/actions.ts`): รหัสลงประวัติ (ไม่นับเป็น "มีคนทำต่อ") + ตรวจซ้ำในธุรกรรมที่ย้อน · ไม่ให้สิทธิ์ใดเพิ่ม ◂
   */
  undo?: { ref: string; recheckInTx: (tx: Prisma.TransactionClient) => Promise<boolean> };
  /** 🔴 มีเฉพาะ kind `apikey` — โค้ดที่เขียน audit/กันซ้ำห้ามสมมติว่ามีเสมอ (ใช้ actorAuditId/actorRefId) */
  keyId?: string;
  /** มีเฉพาะ kind `user` — id ของคนที่กดยืนยัน (ผู้ช่วย AI ไม่มีตัวตนของตัวเอง) */
  userId?: string | null;
  /**
   * audit 1214 S2-A (S2-H1 · S4-M2) — "คนจริงเบื้องหลัง" ของคีย์ API = User.id ของผู้ออกคีย์ (`ApiKey.createdById`)
   *   null/ไม่มี = คีย์รุ่นเดิมที่ไม่รู้ผู้ออก · kind `user` ใช้ `userId` แทน (ดู `actorHumanId`)
   */
  createdById?: string | null;
  /**
   * 🔴 M2.10 — คำขอนี้มาจาก **ตัวลูกค้าเอง** (session ของหน้า `/m/*` ไม่ใช่คีย์ของร้าน)
   * มีค่าเมื่อโมดูลเปิด "เลนลูกค้า" ผ่าน `ApiModuleConfig.altAuth` เท่านั้น · โมดูลอื่นไม่มีวันเห็นค่านี้
   * ห้ามใช้แทน `userId`: ลูกค้าไม่ใช่ผู้ใช้ของร้าน (ไม่มี Membership · ไม่มีสิทธิ์ของพนักงานเลย)
   */
  customerId?: string | null;
  /** ชื่อผู้กระทำที่เขียนลง AuditLog ให้อ่านออกว่า "แอปไหน/ใครทำ" (คีย์ = ชื่อคีย์ที่เจ้าของร้านตั้ง) */
  keyName: string;
  scopes: string[];
  membership: MembershipCtx;
  /** โมดูลที่ actor นี้ทำงานอยู่ (`account` / `kanban`) — ใช้แยกที่มาในบันทึก/ข้อความ */
  module?: string;
  /** ตรวจสิทธิ์ตามทะเบียนสิทธิ์ของโมดูลนั้น (ผูกมาตอนสร้าง actor — แกนกลางเรียกอย่างเดียว) */
  can: (action: string) => boolean;
  /** ข้อความไทยเมื่อสิทธิ์ไม่พอ (ต่างกันตามโมดูล — "ในระบบบัญชี" / "ในบอร์ดงาน") */
  denyMessageTh?: string;
  /**
   * CRM C5.5-fix14 r3 (รีวิว RV14-2) — เฉพาะ kind `assistant`: **ผู้ถามตัวจริง** ในสายตาของโมดูลอื่น (การ์ด/ป้ายสมาชิก · CRM ที่ op ของโมดูลนี้อ่านข้ามไป)
   *   = รูปเดียวกับ `MemberActor` (คน = สมาชิกภาพของเขา · คีย์ = scope ของคีย์) · ไม่มี/null = ปิด (ไม่เห็นข้อมูลข้ามโมดูล)
   *   ไม่ใช้ตัดสินสิทธิ์ของ op เอง (นั่นคือ `membership`/`can` ที่ตัดเหลือชุดอ่านของผู้ช่วยแล้ว)
   */
  /** HRAPI-INT-3 (X1) ▸ ผู้ถามมาทางแอปที่ไม่ได้รับอนุญาตเรื่องการลา ⇒ ตัวอ่านที่คิดเรื่องลา (CRM ทดลองแจกลีด) ต้องไม่คิด ◂ */
  leaveHidden?: boolean;
  asker?: { userId: string; role: MembershipCtx["role"] | "CUSTOMER"; unitAccess: string[]; permissions: Record<string, unknown>; apiRole?: string; keyId?: string; customerId?: string; /** HRAPI-FINAL-FIX (B1) ▸ ผู้ถามมาทางแอปที่เชื่อมโดยไม่ได้ติ๊กหัวข้อเงินเดือน ⇒ รายการเงินเดือนในบัญชีปิดเหมือนคนไม่มี hr.payroll.read ◂ */ payHidden?: boolean } | null;
};

/** คำนำหน้ารหัสที่ผูกผลกับข้อเสนอที่ AI ทำทันที — ต่อด้วยรหัสข้อเสนอ */
export const AT_ONCE_REF = "mcp-auto:";
/** ป้ายช่องทางสำหรับ**อ่าน/จดร่องรอย** (ไม่ใช่การออกสิทธิ์ — ออกได้ที่ `run.ts` เมื่อมีตั๋วเท่านั้น) */
export const AT_ONCE_VIA = "mcp-auto" as const;
/** รหัสในประวัติของการย้อนที่ AI สั่ง — คนละคำนำหน้า ตัวหาหลักฐานของ "ทำ" ต้องไม่เจอการย้อน */
export const AT_ONCE_UNDO_REF = "mcp-auto-undo:";

/** ผู้ช่วย/MCP เป็นคนเรียก (ไม่มีคนกดคำสั่งนี้เอง) — native B2b */
export function isAgentActor(actor: ApiActor): boolean {
  return actor.kind === "assistant" || actor.via === "assistant" || actor.via === "mcp-auto";
}

/** id ที่ลง `AuditLog.actorId` — คีย์ = id คีย์ · คนกดยืนยัน = userId · ผู้ช่วยล้วน = null */
export function actorAuditId(actor: ApiActor): string | null {
  return actor.keyId ?? actor.userId ?? null;
}

/** id อ้างอิงที่ service เดิมต้องการเป็น string เสมอ (เช่น approvedById / คีย์กันซ้ำของการโอน) */
export function actorRefId(actor: ApiActor): string {
  return actor.keyId ?? actor.userId ?? "ai-assistant";
}

/**
 * native B1 — เจ้าของแถวกันซ้ำของคำขอนี้ (`ApiIdempotency.keyId`)
 *   คีย์ API/เลนลูกค้า = `keyId` เดิม · คนในแอป = `u:<userId>:<tenantId>` (คน × ร้าน)
 *   id ของ ApiKey เป็น cuid ไม่มี `:` และเลนลูกค้าขึ้นต้น `cs:`/`pub:`/`cp:` ⇒ ชนกันไม่ได้
 */
export function idempotencyOwnerOf(actor: ApiActor): string | null {
  if (actor.keyId) return actor.keyId;
  return actor.via === "app" && actor.userId ? `u:${actor.userId}:${actor.tenantId}` : null;
}

/**
 * audit 1214 S2-A (S2-H1 · S4-M2) — User.id ของ "คนจริง" ที่ต้องรับผิดชอบการกระทำนี้
 *   คนกดยืนยันข้อเสนอ AI = userId · คีย์ API = ผู้ออกคีย์ · ผู้ช่วยอ่านล้วน/คีย์รุ่นเดิมไม่รู้ผู้ออก = null
 *   ใช้ตัดสินสิ่งที่ผูกกับ "คน" (ยกระดับสิทธิ์ · ห้ามอนุมัติของตัวเอง · ผู้สร้างเอกสาร) — ห้ามแทนด้วยเจ้าของร้าน
 */
export function actorHumanId(actor: ApiActor): string | null {
  if (actor.kind === "user") return actor.userId ?? null;
  if (actor.kind === "apikey") return actor.createdById ?? null;
  return null;
}

/**
 * ช่องทางของคำสั่งนี้ที่ลงบันทึก (การยืนยันคำเตือนกฎหมาย · audit): คนกดเองในแอป = `app` · คีย์ API = `rest` · คนยืนยันข้อเสนอ = `ai-proposal`
 *   `names` = ค่าที่จุดเดิมเคยใช้ต่างจากนี้ (ห้ามเปลี่ยนค่าในแถวเก่า) — ช่องทางแอปเป็นค่าเดียวเสมอ
 */
export function actorVia(actor: ApiActor, names: { key?: string; proposal?: string } = {}): string {
  return actor.via ?? (actor.kind === "apikey" ? (names.key ?? "rest") : (names.proposal ?? "ai-proposal"));
}

/** ชนิดผู้กระทำใน AuditLog — คีย์ API = API_KEY · ที่เหลือคือคนในร้าน (ผู้ช่วยลงมือได้ต่อเมื่อมีคนกดยืนยัน) */
export function actorAuditType(actor: ApiActor): ActorType {
  return actor.kind === "apikey" ? "API_KEY" : "USER";
}

/** scope ของคีย์ → MembershipCtx ที่แคบที่สุด (STAFF + permission ตรงตัว ไม่มี wildcard) */
export function membershipFromScopes(scopes: string[]): MembershipCtx {
  return {
    role: "STAFF",
    unitAccess: [],
    permissions: Object.fromEntries(scopes.map((s) => [s, true])),
  };
}

/** ตรวจสิทธิ์ของ actor — ความหมายอยู่ที่ `can` ที่โมดูลผูกมา (แกนกลางไม่ตัดสินเอง) */
export function actorCan(actor: ApiActor, action: string): boolean {
  return actor.can(action);
}

/** audit 1214 S2-A — ผ่านด่านแรกของ op ไหม: `action` หรือคีย์ทางเลือก (`altActions`) ตัวใดตัวหนึ่ง */
export function actorCanOp(actor: ApiActor, op: { action: string; altActions?: readonly string[] }): boolean {
  return actor.can(op.action) || (op.altActions ?? []).some((a) => actor.can(a));
}
