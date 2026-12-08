// GET /embed/[shop]?o=<origin>&p=&mode=&lang=&a=&s=&d= — ทางเข้าของเฟรมฝัง (RUN TRIPS W3.1 · ใบ M3 + มติผู้คุมรอบ 1 J2 N5 N8 + รอบ 2 ย้ายออกจาก /book · MINOR-3)
// 🔴 route บาง: ตรวจสิทธิ์ + ออกบัตรอยู่ที่ issueBookEmbed (platform · อ่านกุญแจ/นาฬิกาเอง) · route ไม่อ่าน env/นาฬิกา/ฐาน
//    ผ่าน ⇒ 303 ไป `/book/<slug ที่ resolve แล้ว>/…` (path สัมพัทธ์) + คุกกี้บัตร `__Host-tep-<slug>` · ไม่ผ่านด้วยเหตุใดก็ตาม ⇒ หน้าแจ้งเดียวกันทุกไบต์ (403)
//    ไม่อยู่ใต้ `/book/<slug>` ⇒ proxy ไม่วิ่งสาขาฝังกับคำตอบนี้ (ไม่มี Set-Cookie เซ็นใหม่ซ้อน · หน้า 403 ได้ X-Frame-Options DENY ตามปกติ — J2)
// 🔴 ทุกคำตอบ `private, no-store` (N5)
import type { NextRequest } from "next/server";
import { EMBED_BLOCKED_HTML, bookRequestFromHeaders, issueBookEmbed } from "@/lib/platform/trips-public";

export const dynamic = "force-dynamic";

const NO_STORE = "private, no-store, max-age=0";

function blocked(): Response {
  return new Response(EMBED_BLOCKED_HTML, { status: 403, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": NO_STORE, "X-Robots-Tag": "noindex" } });
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ shop: string }> }): Promise<Response> {
  try {
    const { shop } = await ctx.params;
    const sp = request.nextUrl.searchParams;
    const one = (k: string): string | null => (sp.getAll(k).length === 1 ? sp.get(k) : null);
    const req = bookRequestFromHeaders((name) => request.headers.get(name));
    const r = await issueBookEmbed({ shop, product: one("p") ?? "", origin: one("o"), clientKey: req.clientKey, mode: one("mode"), query: { lang: one("lang"), a: one("a"), s: one("s"), d: one("d") } });
    if (!r) return blocked();
    return new Response(null, { status: 303, headers: { Location: r.location, "Set-Cookie": r.setCookie, "Cache-Control": NO_STORE, "X-Robots-Tag": "noindex" } });
  } catch {
    return blocked();
  }
}
