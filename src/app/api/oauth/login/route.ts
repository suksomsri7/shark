// GET /api/oauth/login?next=/oauth/authorize?... — คนที่ยังไม่ล็อกอินบนหน้าอนุญาต: จำ "คำขออนุญาตเดิมทั้งก้อน" ไว้ในคุกกี้สั้น ๆ แล้วไปหน้าเข้าสู่ระบบ
//   หลังล็อกอิน (OTP · magic link · Google/LINE/Facebook) ทุกทางเรียก consumeLoginReturn() แล้วกลับมาที่คำขอเดิม
//   🔴 ไม่มี open redirect: รับเฉพาะ path ที่ขึ้นต้น /oauth/authorize? (ตรวจทั้งตอนตั้งและตอนใช้ — src/lib/oauth/return-to.ts)
import { NextResponse } from "next/server";
import { secureCookies } from "@/lib/env";
import { LOGIN_RETURN_COOKIE, LOGIN_RETURN_TTL_SEC, safeReturnPath } from "@/lib/oauth/return-to";

export const dynamic = "force-dynamic";
export function GET(req: Request): Response {
  const next = safeReturnPath(new URL(req.url).searchParams.get("next"));
  const res = new NextResponse(null, { status: 303, headers: { location: "/login", "cache-control": "no-store" } });
  if (next) {
    res.cookies.set(LOGIN_RETURN_COOKIE, next, { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/", maxAge: LOGIN_RETURN_TTL_SEC });
  }
  return res;
}
