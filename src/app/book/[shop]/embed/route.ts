// GET /book/[shop]/embed?o=<origin>&p=&mode=&lang=&a=&s=&d= — ทางเข้าของเฟรมฝัง (RUN TRIPS W3.1 · ใบ M3 + มติผู้คุมรอบ 1 J2 N5 N8)
// ไม่รู้ว่าใคร ⇒ ไม่ผ่าน → ร้าน (ไม่พบ ⇒ ถังเดา) → ด่านอ่าน → นโยบายฝังของหน่วย (bookFramePolicy) → embedOriginAllowed(o) — ทั้งหมดอยู่ใน openBookEmbed
// ผ่าน ⇒ คุกกี้บัตรฝัง `__Host-tep-<slug>` (2 ชม. · Secure HttpOnly SameSite=None Partitioned) + 303 ไป `/book/<slug ที่ resolve แล้ว>/…` (พารามิเตอร์ผ่าน parseBookQuery ใหม่ · ไม่สะท้อนดิบ)
// ไม่ผ่านด้วยเหตุใดก็ตาม ⇒ หน้าข้อความเดียวกันทุกไบต์ (ไม่มีข้อมูลร้าน · ไม่มีคุกกี้ · proxy ส่ง DENY ⇒ ฝังไม่ขึ้น ⇒ embed.js หมดเวลา 6 วิ แล้วแสดงลิงก์แท็บใหม่ · J2)
// 🔴 ทุกคำตอบ `private, no-store` (N5) · Location เป็น path สัมพัทธ์ที่สร้างเอง (ไม่มีทางชี้โดเมนอื่น)
import type { NextRequest } from "next/server";
import { bookRequestFromHeaders, openBookEmbed } from "@/lib/platform/trips-public";
import { parseBookQuery } from "@/lib/platform/trips-public-core";
import { embedPassSetCookie, embedTargetOf, issueEmbedPass } from "@/lib/platform/trips-embed-pass";

export const dynamic = "force-dynamic";

const NO_STORE = "private, no-store, max-age=0";
const BLOCKED_HTML =
  '<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SHARK</title></head>' +
  '<body style="margin:0;padding:24px;font-family:system-ui,sans-serif;color:#111"><p>ร้านยังไม่เปิดให้ฝังหน้าจองบนเว็บนี้</p><p lang="en">This shop has not enabled its booking page on this website.</p></body></html>';

function blocked(): Response {
  return new Response(BLOCKED_HTML, { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": NO_STORE, "X-Robots-Tag": "noindex" } });
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ shop: string }> }): Promise<Response> {
  try {
    const { shop } = await ctx.params;
    const sp = request.nextUrl.searchParams;
    const one = (k: string): string | null => (sp.getAll(k).length === 1 ? sp.get(k) : null);
    const origin = one("o");
    const req = bookRequestFromHeaders((name) => request.headers.get(name));
    const r = await openBookEmbed({ shop, product: one("p") ?? "", origin, clientKey: req.clientKey });
    if (!r.ok || origin === null) return blocked();
    const now = Math.floor(Date.now() / 1000);
    const pass = await issueEmbedPass(r.slug, origin, process.env.SESSION_SECRET, now);
    if (!pass) return blocked();
    const q = parseBookQuery({ lang: one("lang"), a: one("a"), s: one("s"), d: one("d") });
    const location = embedTargetOf(r.slug, r.productSlug, one("mode"), q);
    return new Response(null, { status: 303, headers: { Location: location, "Set-Cookie": embedPassSetCookie(r.slug, pass.value, pass.exp - now), "Cache-Control": NO_STORE, "X-Robots-Tag": "noindex" } });
  } catch {
    return blocked();
  }
}
