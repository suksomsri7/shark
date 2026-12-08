import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { bookLocaleOf } from "@/lib/platform/trips-public-core";
import { EMBED_HEADER, bookEmbedCandidate, bookEmbedOf } from "@/lib/platform/trips-embed-pass";

// Next 16: `proxy` แทน `middleware` (ดู AGENTS.md)
// หน้าที่ Stage A: resolve tenant จาก custom domain / subdomain → header ให้ app อ่าน
// + วาง security headers พื้นฐาน (SECURITY §8 ขยายต่อภายหลัง)
//
// ⚠️ ห้ามแตะ DB ที่นี่ — ตัดสินใจ WO-0025 (Custom Domain):
//   อ่าน node_modules/next/dist/docs/.../proxy.md แล้ว: Next 16 proxy default = Node.js runtime
//   *แต่* docs กำชับชัด "you should not attempt relying on shared modules or globals" และ
//   "Proxy is not intended for slow data fetching" → การ import prisma singleton + query DB ใน proxy
//   ผิดคำแนะนำ Next โดยตรง. ยิ่งกว่านั้น adapter จริงคือ PrismaPg (pg/TCP ดู core/db.ts) ซึ่ง
//   รันบน edge ไม่ได้ และ shark.in.th deploy บน Vercel (proxy runtime = platform-specific).
//   นอกจากนี้หน้าร้าน /s/<slug> ยังไม่ถูกสร้าง → ยังไม่มีปลายทางให้ rewrite.
//   → DEFER: คง proxy ให้ edge-safe (แค่ set header) — ตรรกะ host→tenant อยู่ที่ service แล้ว
//     (`resolveTenantByHost` ใน src/lib/domain/service.ts) ทดสอบผ่าน oracle เรียกได้จากชั้น app (Node RSC)
//
// TODO(WO-0025 ต่อ): เมื่อหน้าร้าน /s/<slug> พร้อม ให้ map host→ร้าน ด้วยหนึ่งใน 2 ทาง —
//   (ก) ชั้น app (RSC, Node เต็ม DB) อ่าน header `x-shark-host` แล้วเรียก resolveTenantByHost() เอง
//   (ข) หรือสลับ core/db.ts เป็น @prisma/adapter-neon (serverless HTTP) + ยืนยัน Node runtime บน Vercel
//       ก่อน ค่อยย้าย rewrite ไป /s/<slug> มาที่ proxy นี้

const ROOT_HOSTS = new Set(["shark.in.th", "www.shark.in.th", "localhost"]);

// 14 พ.ย. 2569 (เจ้าของสั่ง "การเปิดทางเว็บ url ระงับไปก่อน"): หลังบ้านร้าน `/app/*` เปิดได้เฉพาะจากแอป SHARK HUB
//   (WebView ส่ง UA "SharkApp") · เบราว์เซอร์ทั่วไป ⇒ rewrite ไปหน้า /use-app (บอกให้ใช้แอป) — URL เดิมคงอยู่ เปิดคืนได้ทันที
//   ทำงานเฉพาะ production บน Vercel (QC/preview/local ไม่กระทบ) · เปิดคืนโดยไม่ต้อง deploy: ตั้ง env WEB_APP_BROWSER_OPEN=1
//   ⚠️ เป็นการกั้นทางเข้าเชิงผลิตภัณฑ์ ไม่ใช่ความปลอดภัย (UA ปลอมได้) — สิทธิ์จริงยังตรวจที่ชั้น app เหมือนเดิม
function browserBlockedFromApp(request: NextRequest): boolean {
  if (process.env.VERCEL_ENV !== "production" || process.env.WEB_APP_BROWSER_OPEN === "1") return false;
  const path = request.nextUrl.pathname;
  if (path !== "/app" && !path.startsWith("/app/")) return false;
  return !(request.headers.get("user-agent") ?? "").includes("SharkApp");
}

// TRIPS W1.5a ▸ หน้าจองสาธารณะ `/book/*`: ส่งภาษาของหน้าให้ root layout ทางหัวคำขอภายใน `x-shark-book-locale` (<html lang> + ไม่ห่อข้อความแอป)
//   ค่าคิดแบบเดียวกับหน้า (bookLocaleOf · `lang` ซ้ำ ⇒ null เหมือน parseBookQuery) · หัวที่ลูกค้าส่งมาเองถูกลบทุกทางออก (ต่างจาก x-shark-host)
//   ไม่ใช่ /book และไม่มีหัวขาเข้า ⇒ null ⇒ ทางเดิมทุกบรรทัด (NextResponse.next() / rewrite เดิม · ไม่มีหัว x-middleware-* เพิ่ม) ◂
//   TRIPS W3.1 ▸ หัว `x-shark-book-embed` (origin ของผู้ฝังที่บัตรผ่าน) ใช้กติกาเดียวกัน: หัวขาเข้าถูกลบทุกทาง (รวมกิ่ง rewrite/เส้นไม่ใช่ /book · N7) · ใส่เฉพาะเมื่อ embed ผ่าน ◂
function bookRequestHeaders(request: NextRequest, embedOrigin: string | null = null): Headers | null {
  const book = /^\/book(\/|$)/.test(request.nextUrl.pathname);
  if (!book && !request.headers.has("x-shark-book-locale") && !request.headers.has(EMBED_HEADER)) return null;
  const headers = new Headers(request.headers);
  headers.delete("x-shark-book-locale");
  headers.delete(EMBED_HEADER);
  if (book) {
    const all = request.nextUrl.searchParams.getAll("lang");
    headers.set("x-shark-book-locale", bookLocaleOf(all.length === 1 ? all[0] : null, request.headers.get("accept-language")));
    if (embedOrigin) headers.set(EMBED_HEADER, embedOrigin);
  }
  return headers;
}

export function proxy(request: NextRequest): NextResponse | Promise<NextResponse> {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  // TRIPS W3.1 ▸ สาขาเดียว: หน้าจอง `/book/<slug>(/|$)` ที่โหลดใน iframe + มีคุกกี้บัตรฝังของ slug นั้น ⇒ ตรวจลายเซ็น (Web Crypto · async · ไม่แตะฐาน — คง WO-0025)
  //   ผ่าน ⇒ ไม่ส่ง X-Frame-Options + `Content-Security-Policy: frame-ancestors <origin>` + หัวภายในให้ layout (+ เซ็นบัตรใหม่แบบเลื่อน J4) · ไม่ผ่าน/ล้ม ⇒ ทางเดิม (DENY)
  //   อย่างอื่นทุกกรณี (ไม่ใช่ iframe · ไม่มีคุกกี้ · backoffice · my?do=) ⇒ คืน NextResponse แบบ sync ทางเดิมทุกตัวอักษร (ผู้เรียก sync ไม่พัง · มติรอบ 2 MAJOR-1) ◂
  const cand = host === "backoffice.shark.in.th" ? null : bookEmbedCandidate({ pathname: request.nextUrl.pathname, hasDo: request.nextUrl.searchParams.has("do"), dest: request.headers.get("sec-fetch-dest"), cookie: (name) => request.cookies.get(name)?.value });
  if (cand) return bookEmbedOf(cand, process.env.SESSION_SECRET, Math.floor(Date.now() / 1000)).then((embed) => respond(request, host, embed), () => respond(request, host, null));
  return respond(request, host, null);
}

function respond(request: NextRequest, host: string, embed: { origin: string; setCookie: string | null } | null): NextResponse {
  const bookHeaders = bookRequestHeaders(request, embed ? embed.origin : null);
  const res = bookHeaders ? NextResponse.next({ request: { headers: bookHeaders } }) : NextResponse.next();
  if (embed?.setCookie) res.headers.append("Set-Cookie", embed.setCookie);
  // CRM C2.6 ▸ ฟอร์มสาธารณะ `/f/<token>` ต้องฝังใน iframe บนเว็บของร้านได้ (โค้ดฝังของหน้า `/crm/settings/forms`)
  //   ⇒ เส้นทางนี้ **เท่านั้น** ที่ไม่ส่ง `X-Frame-Options: DENY` · เส้นอื่นทั้งระบบ (รวม `/app/*`) ยัง DENY เหมือนเดิม
  //   (มติผู้คุมงาน 24 ก.ย. ข้อ 10 · ข้อสอบ C2.6-S6.8 + C2.6W-S6.5 ให้เบราว์เซอร์จริงเป็นผู้ตัดสิน) ◂
  const framable = /^\/f(\/|$)/.test(request.nextUrl.pathname);
  // SEC S3a.5 ▸ ใบเสนอราคาสาธารณะ `/doc/<token>`: token อยู่ใน URL ⇒ ห้ามส่งต่อผ่าน Referer (no-referrer) + ห้ามจัดทำดัชนี ◂
  const publicDoc = /^\/doc\//.test(request.nextUrl.pathname);

  // แยก backoffice
  if (host === "backoffice.shark.in.th") {
    res.headers.set("x-shark-surface", "backoffice");
    return applySecurity(res, framable, publicDoc);
  }

  // custom domain / subdomain ของร้าน → ส่ง host ให้ชั้น app resolve เป็น tenant (อ่าน header นี้)
  // (ดูหมายเหตุ DEFER ด้านบน — ชั้น app เรียก resolveTenantByHost() เอง ไม่ทำ DB ใน proxy)
  if (!ROOT_HOSTS.has(host) && host !== "backoffice.shark.in.th" && !host.endsWith(".vercel.app")) {
    res.headers.set("x-shark-host", host);
  }
  res.headers.set("x-shark-surface", "app");
  if (browserBlockedFromApp(request)) {
    const url = request.nextUrl.clone();
    url.pathname = "/use-app";
    url.search = "";
    return applySecurity(bookHeaders ? NextResponse.rewrite(url, { request: { headers: bookHeaders } }) : NextResponse.rewrite(url), framable, publicDoc);
  }
  return applySecurity(res, framable, publicDoc, embed ? embed.origin : null);
}

function applySecurity(res: NextResponse, framable = false, publicDoc = false, embedOrigin: string | null = null) {
  if (embedOrigin) res.headers.set("Content-Security-Policy", `frame-ancestors ${embedOrigin}`);
  else if (!framable) res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", publicDoc ? "no-referrer" : "strict-origin-when-cross-origin");
  if (publicDoc) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  // WO-0043: บังคับ HTTPS 2 ปี + รวม subdomain · ปิดสิทธิ์อุปกรณ์ที่แอปไม่ใช้
  res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  // POS P4.3 ▸ CD-P43-1 — เปิดกล้องเฉพาะ origin เดียวกัน (ปุ่มสแกนบาร์โค้ดของหน้าขาย ScanCameraDialog ใช้ getUserMedia({video}))
  //   ไมค์/ตำแหน่งยังปิดตาม WO-0043 ◂
  res.headers.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=()");
  return res;
}

export const config = {
  // ข้าม static/image/asset — กัน proxy บล็อก CSS/JS
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
