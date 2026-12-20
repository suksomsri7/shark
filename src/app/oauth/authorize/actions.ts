"use server";

// การตัดสินบนหน้าความยินยอม (/oauth/authorize) ของ OAuth ของ Leka MCP — อนุญาต / ไม่อนุญาต
//   ต้องล็อกอิน (requireAuth) · ตรวจคำขอซ้ำทั้งชุดจากค่าที่ส่งมา (ค่าในฟอร์มแก้ได้ — ไม่เชื่อ) · ร้านที่เลือกต้องเป็นสมาชิก + มีสิทธิ์ใช้ผู้ช่วย (ai.chat.send)
//   CSRF: server action ของ Next ตรวจ Origin ตรง Host อยู่แล้ว · หน้านี้ฝังใน iframe ไม่ได้ (proxy: frame-ancestors 'none' + X-Frame-Options DENY)
//   อนุญาต ⇒ redirect ไป redirect_uri ที่ตรวจแล้วพร้อม code/state/iss · ไม่อนุญาต ⇒ error=access_denied
//   รอบแก้ 20 ธ.ค.:
//     A8 ▸ ผูกการกดกับ "บัญชีที่หน้าแสดง" (uid ซ่อนในฟอร์ม) — บัญชีใน session เปลี่ยนระหว่างเปิดหน้ากับกด ⇒ ไม่ออกรหัส ให้โหลดหน้าใหม่
//     B1 ▸ ระบบที่เลือก (skills) — server ตัดให้เหลือเฉพาะที่คนนี้ใช้ได้จริง (authorize.decideAuthorization → skill-choice.sanitizeSkillChoice)
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/core/context";
import { decideAuthorization, readAuthorizeParams } from "@/lib/oauth/authorize";
import { skillChoicesFor, type SkillChoices } from "@/lib/oauth/skill-choice";

async function requestIp(): Promise<string | null> {
  try {
    const h = await headers();
    return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  } catch {
    return null;
  }
}

export type ConsentState = { error: string | null; sessionChanged?: boolean };

export async function decideAuthorizeAction(_prev: ConsentState, fd: FormData): Promise<ConsentState> {
  const auth = await requireAuth();
  if (String(fd.get("uid") ?? "") !== auth.user.id) {
    return { error: "บัญชีที่เข้าสู่ระบบเปลี่ยนไปหลังเปิดหน้านี้ — โหลดหน้านี้ใหม่ ตรวจชื่อบัญชีอีกครั้ง แล้วค่อยตัดสิน", sessionChanged: true };
  }
  const allow = String(fd.get("decision") ?? "") === "allow";
  const tenantId = String(fd.get("tenantId") ?? "");
  if (allow && !auth.memberships.some((m) => m.tenantId === tenantId)) return { error: "เลือกร้านที่จะเชื่อมก่อน" };
  const skills = fd.get("skills_v") === "1" ? fd.getAll("skills").map(String) : null;
  const ip = await requestIp();
  const r = await decideAuthorization(readAuthorizeParams(fd), { userId: auth.user.id, tenantId, allow, readOnly: String(fd.get("readOnly") ?? "") === "1", skills, ip });
  if ("url" in r) redirect(r.url);
  return { error: `${r.display.title} — ${r.display.detail}` };
}

/** B1 ▸ ระบบที่เลือกได้ของร้านที่เพิ่งเลือก (เปลี่ยนร้านบนหน้า = โหลดรายการใหม่) · ไม่ใช่สมาชิก/ใช้ผู้ช่วยไม่ได้ = null */
export async function skillChoicesAction(tenantId: string): Promise<SkillChoices | null> {
  const auth = await requireAuth();
  if (typeof tenantId !== "string" || !auth.memberships.some((m) => m.tenantId === tenantId)) return null;
  return skillChoicesFor(auth.user.id, tenantId);
}
