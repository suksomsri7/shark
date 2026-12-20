"use server";

// การตัดสินบนหน้าความยินยอม (/oauth/authorize) ของ OAuth ของ Leka MCP — อนุญาต / ไม่อนุญาต
//   ต้องล็อกอิน (requireAuth) · ตรวจคำขอซ้ำทั้งชุดจากค่าที่ส่งมา (ค่าในฟอร์มแก้ได้ — ไม่เชื่อ) · ร้านที่เลือกต้องเป็นสมาชิก + มีสิทธิ์ใช้ผู้ช่วย (ai.chat.send)
//   CSRF: server action ของ Next ตรวจ Origin ตรง Host อยู่แล้ว · หน้านี้ฝังใน iframe ไม่ได้ (proxy: frame-ancestors 'none' + X-Frame-Options DENY)
//   อนุญาต ⇒ redirect ไป redirect_uri ที่ตรวจแล้วพร้อม code/state/iss · ไม่อนุญาต ⇒ error=access_denied
import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/core/context";
import { decideAuthorization, readAuthorizeParams } from "@/lib/oauth/authorize";

export type ConsentState = { error: string | null };

export async function decideAuthorizeAction(_prev: ConsentState, fd: FormData): Promise<ConsentState> {
  const auth = await requireAuth();
  const allow = String(fd.get("decision") ?? "") === "allow";
  const tenantId = String(fd.get("tenantId") ?? "");
  if (allow && !auth.memberships.some((m) => m.tenantId === tenantId)) return { error: "เลือกร้านที่จะเชื่อมก่อน" };
  const r = await decideAuthorization(readAuthorizeParams(fd), { userId: auth.user.id, tenantId, allow, readOnly: String(fd.get("readOnly") ?? "") === "1" });
  if ("url" in r) redirect(r.url);
  return { error: `${r.display.title} — ${r.display.detail}` };
}
