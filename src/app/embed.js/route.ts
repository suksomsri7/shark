// GET /embed.js — สคริปต์ฝังหน้าจองของร้านบนเว็บภายนอก (RUN TRIPS W3.1 · ใบ M1)
// 🔴 สตริงคงที่ไฟล์เดียว (platform/trips-embed-script) — ไม่อ่านฐาน ไม่อ่าน query/หัวคำขอ ⇒ ไบต์เดียวกันทุกคำขอ (เดาร้านไม่ได้) · URL คงที่ตลอด
import { EMBED_SCRIPT } from "@/lib/platform/trips-embed-script";

export const dynamic = "force-dynamic";

const HEADERS: Record<string, string> = {
  "Content-Type": "text/javascript; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
  "Cross-Origin-Resource-Policy": "cross-origin",
};

export function GET(): Response {
  return new Response(EMBED_SCRIPT, { status: 200, headers: new Headers(HEADERS) });
}
