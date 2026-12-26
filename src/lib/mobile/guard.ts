// guard.ts — ด่านสิทธิ์รายข้อของ route `/api/mobile/**` (HOTFIX 2026-10-01 · Item 4)
// 🔴 `requireMobile` ตอบแค่ "เป็นสมาชิกของร้านนี้" — ประตูเว็บของเรื่องเดียวกันเช็กสิทธิ์รายข้อด้วย `assertCan` เสมอ
//    (เช่น `ai.chat.send` ที่ lib/ai/actions.ts · `systems.system.create` ที่ lib/actions/systems.ts) ⇒ แอปต้องใช้กติกาเดียวกัน
//    ไม่งั้นพนักงานที่ไม่มีสิทธิ์ทำผ่านแอปได้สิ่งที่เว็บห้าม · ตัดสินด้วย `evaluate` ตัวเดียวกับ `assertCan` (OWNER/MANAGER ผ่าน · STAFF ตามคีย์)
import { evaluate, type AccessQuery } from "@/lib/core/rbac";
import type { MobileAuth } from "./auth";
import { ownAiEnabled, OWN_AI_OFF_CODE } from "@/lib/core/own-ai"; // H1 ◂
import { aiMemberActor, type AiMemberActor } from "@/lib/ai/actor";

/** ผ่าน = `null` · ไม่ผ่าน = 403 `{ error: "forbidden" }` (รูปเดียวกับ `mobileError` ของ requireMobile) */
export function mobileDenied(g: MobileAuth, q: AccessQuery): Response | null {
  const ok = evaluate(
    {
      role: g.membership.role,
      unitAccess: g.membership.unitAccess as string[],
      permissions: g.membership.permissions as Record<string, unknown>,
    },
    q,
  );
  return ok ? null : Response.json({ error: "forbidden" }, { status: 403 });
}

/**
 * H2-R2 ▸ ข้อความเฉพาะแอป: ผู้เรียกเส้นเหล่านี้ตอนปิดคือแอปรุ่นที่ยังไม่ได้ซ่อนจอเลขา (รุ่นใหม่ไม่เรียก) ⇒ บอกให้อัปเดต ·
 *   รหัสสถานะ/รหัส error คงเดิมทุกเส้น (แอปรุ่นนั้นพึ่งอยู่) · เว็บใช้ OWN_AI_OFF_TH ของ core ตามเดิม
 */
const APP_OFF_TH = "ส่วนนี้ปิดใช้งานแล้ว — กรุณาอัปเดตแอปเลขาเป็นรุ่นล่าสุด";

/**
 * H1 ▸ เส้นที่ต้องใช้ AI ของเราเอง (สร้าง/ส่ง/ลองใหม่ของห้องเลขาและแชท AI · ค่าตั้งของฟังก์ชัน AI): สวิตช์ปิด = 503 `{ error: "ai_disabled", message }` · เปิด = `null`
 *   เรียกหลังด่านตัวตน/สิทธิ์ และก่อนนับเพดาน/จองกุญแจ/เขียนอะไร ◂
 */
export function ownAiOff(): Response | null {
  return ownAiEnabled() ? null : Response.json({ error: OWN_AI_OFF_CODE, message: APP_OFF_TH }, { status: 503 });
}
/** H1-R1 ▸ ทาง "อ่าน" ค่าตั้งของฟังก์ชัน AI: 403 ไม่ใช่ 5xx (แอปรุ่นที่ใช้อยู่ซ่อนเฉพาะส่วน AI เมื่อได้ 403 · 5xx = จอตั้งค่าขึ้น error ทั้งจอ) ◂ */
export function ownAiOffRead(): Response | null {
  return ownAiEnabled() ? null : Response.json({ error: OWN_AI_OFF_CODE, message: APP_OFF_TH }, { status: 403 });
}
/** H1 ▸ แบบ fail-soft ของเส้นแชทลูกค้า (ร่างคำตอบ/แปล — สัญญาเดิมของเส้น: ปฏิเสธ = 200 `{ ok:false, reason }` แอปซ่อนการ์ด) ◂ */
export function ownAiOffSoft(): Response | null {
  return ownAiEnabled() ? null : Response.json({ ok: false, error: OWN_AI_OFF_CODE, reason: APP_OFF_TH });
}

/** ประตูเว็บของผู้ช่วย AI ทุกตัว (ส่ง/อ่านแชท/ข้อเสนอ/แผน) ใช้คีย์นี้ */
export const AI_CHAT: AccessQuery = { module: "ai", action: "ai.chat.send" };
/** ประตูเว็บ "เพิ่มระบบ" (lib/actions/systems.ts addSystemAction) — การประกอบระบบจากพิมพ์เขียว DNA สร้างระบบ/สาขาเหมือนกัน */
export const SYSTEM_CREATE: AccessQuery = { module: "systems", action: "systems.system.create" };

/**
 * CRM C5.5-G2 ▸ ctx ของประตูแชท AI ในแอป = ร้าน (X-Tenant-Id ที่ requireMobile ตรวจแล้ว) + ผู้ใช้ของโทเค็น (ผู้ดู/ผู้กระทำ)
 *   — บทสนทนา/ข้อเสนอ/แผนที่ลิสต์ อ่าน หรือแตะได้ = ของเขาเท่านั้น (ดู lib/ai/conversation-owner.ts) ◂
 */
export function mobileAiCtx(g: MobileAuth): { tenantId: string; actor: AiMemberActor } {
  return { tenantId: g.ctx.tenantId, actor: aiMemberActor(g.ctx.tenantId, g.user.id, g.membership) };
}
