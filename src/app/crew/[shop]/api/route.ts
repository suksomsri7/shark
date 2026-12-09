// ─────────────────────────────────────────────────────────────
// /crew/[shop]/api — ทางเดียวของหน้าลิงก์ทีมงาน (RUN TRIPS T1.5 รอบ b · ใบ §5 · มติผู้คุม รอบ 1 MINOR 9 · รอบ 2 ข้อ 2 · รอบ 5 MN-7)
//   POST { op: "redeem", token }            — โทเค็นจาก fragment (#k=) ในตัวคำขอ (ไม่อยู่ใน URL) → คุกกี้ httpOnly ต่อลิงก์ path /crew/<ร้าน> (platform/trips-crew)
//   POST { op: "roster" | "checkin" | "report", ... } ?c=<ป้ายคุกกี้> — อ่านคุกกี้ทุกตัวที่ขึ้นต้น CREW_COOKIE_PREFIX แล้วส่งตัวของลิงก์ที่หน้าเปิด
// 🔴 ไม่มีโทเค็นใน path/query/log/คำตอบ · ทุกคำตอบ no-store + Referrer-Policy no-referrer + noindex · จำกัดอัตราอยู่ในบริการ (ต่อเครื่อง + ต่อลิงก์ · ล่ม ⇒ ปิด)
// 🔴 clientKey มาจาก bookRequestFromHeaders เท่านั้น · ลิงก์ใช้ไม่ได้ (401/410) ⇒ ลบคุกกี้ของลิงก์นั้น · ไม่ใช้คุกกี้ /app · ไม่มีทางปิดทริป/แก้ไม่มาในไฟล์นี้
// ─────────────────────────────────────────────────────────────
import { NextResponse, type NextRequest } from "next/server";
import { CREW_COOKIE_PREFIX, loadCrewRoster, redeemCrewLink, submitCrewCheckins, submitCrewReport } from "@/lib/platform/trips-crew";
import { bookRequestFromHeaders } from "@/lib/platform/trips-public";

const BODY_MAX = 64 * 1024;
const SEL_RE = /^[0-9a-f]{12}$/;
const BASE_HEADERS = { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex, nofollow" } as const;
type Fail = { ok: false; code: string; message?: string; details?: Record<string, unknown>; retryAfterSec?: number; headers?: Record<string, string> };

const statusOf = (code: string) => (code === "UNAUTHORIZED" ? 401 : code === "LINK_GONE" ? 410 : code === "RATE_LIMITED" ? 429 : code === "VALIDATION" ? 400 : code === "FORBIDDEN" ? 403 : code === "NOT_FOUND" ? 404 : code === "BUSY" ? 503 : 409);
function json(body: unknown, status = 200, extra?: Record<string, string>): NextResponse {
  return NextResponse.json(body, { status, headers: { ...BASE_HEADERS, ...(extra ?? {}) } });
}
function failRes(f: Fail, cookiePath: string, cookieName: string | null): NextResponse {
  const reason = typeof f.details?.reason === "string" ? f.details.reason : null;
  const res = json({ ok: false, code: f.code, reason, message: f.message ?? null }, statusOf(f.code), { ...(f.headers ?? {}), ...(f.retryAfterSec ? { "Retry-After": String(f.retryAfterSec) } : {}) });
  // NIT-6 (a2) ▸ ลิงก์ใช้ไม่ได้แล้ว ⇒ ลบคุกกี้ของลิงก์นั้น ◂
  if (cookieName && (f.code === "UNAUTHORIZED" || f.code === "LINK_GONE")) res.cookies.set(cookieName, "", { httpOnly: true, secure: true, sameSite: "lax", path: cookiePath, expires: new Date(0) });
  return res;
}
const localeOf = (req: NextRequest): "th" | "en" => {
  const c = req.cookies.get("LOCALE")?.value;
  if (c === "en" || c === "th") return c;
  return /^en\b/i.test(req.headers.get("accept-language") ?? "") ? "en" : "th";
};

/** มติรอบ 7 ข้อ 9 ▸ มีหัว Origin ⇒ ต้องตรง origin ของคำขอ (host ที่หน้าเปิด · หลัง proxy ใช้ x-forwarded-host) · ไม่มีหัว ⇒ ผ่าน (เบราว์เซอร์เก่า/ไม่ใช่เบราว์เซอร์ — ยังต้องมีคุกกี้/โทเค็น) */
function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (origin === null) return true;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? req.nextUrl.host;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
/** มติรอบ 7 ข้อ 9 ▸ อ่านตัวคำขอแบบนับไบต์ — เกินเพดานตัดทิ้งทันที (ไม่อ่านทั้งก้อนก่อนวัด · ครอบคำขอที่ไม่มี content-length) */
async function readCapped(req: NextRequest, cap: number): Promise<string | null> {
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.byteLength;
    if (n > cap) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  const all = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(all);
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ shop: string }> }) {
  const { shop } = await ctx.params;
  const cookiePath = `/crew/${encodeURIComponent(shop)}`;
  if (!sameOrigin(req)) return json({ ok: false, code: "FORBIDDEN", reason: "CROSS_ORIGIN" }, 403);
  const len = Number(req.headers.get("content-length") ?? "0");
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "") || !(len <= BODY_MAX)) return json({ ok: false, code: "VALIDATION" }, len > BODY_MAX ? 413 : 400);
  let body: Record<string, unknown>;
  try {
    const text = await readCapped(req, BODY_MAX);
    if (text === null) return json({ ok: false, code: "VALIDATION" }, 413);
    const v = JSON.parse(text) as unknown;
    body = typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return json({ ok: false, code: "VALIDATION" }, 400);
  }
  const { clientKey } = bookRequestFromHeaders((n) => req.headers.get(n), "POST");
  const locale = localeOf(req);
  const opts = { locale };

  if (body.op === "redeem") {
    const r = await redeemCrewLink({ shop, token: body.token, clientKey }, opts);
    if (!r.ok) return failRes(r, cookiePath, null);
    const res = json({ ok: true, sel: r.cookie.name.slice(CREW_COOKIE_PREFIX.length) }, 200, r.headers);
    res.cookies.set(r.cookie.name, r.cookie.value, { httpOnly: true, secure: true, sameSite: "lax", path: r.cookie.path, expires: r.cookie.expires });
    return res;
  }

  // คุกกี้ของลิงก์ที่หน้าเปิด (MN-7: ไกด์ถือได้หลายลิงก์ของร้านเดียวกัน)
  const sel = req.nextUrl.searchParams.get("c");
  const all = req.cookies.getAll().filter((c) => c.name.startsWith(CREW_COOKIE_PREFIX) && SEL_RE.test(c.name.slice(CREW_COOKIE_PREFIX.length)));
  const picked = sel && SEL_RE.test(sel) ? all.find((c) => c.name === `${CREW_COOKIE_PREFIX}${sel}`) : all.length === 1 ? all[0] : undefined;
  // มติรอบ 7 ข้อ 8 ▸ ไม่มี ?c= และเครื่องถือหลายลิงก์ของร้านนี้ ⇒ ไม่เดา — บอกให้เปิดจากลิงก์เต็มของร้าน
  if (!picked && !(sel && SEL_RE.test(sel)) && all.length > 1) return json({ ok: false, code: "UNAUTHORIZED", reason: "MULTI_LINK", message: null }, 401);
  const session = picked?.value ?? "";
  const cookieName = picked?.name ?? null;

  if (body.op === "roster") {
    const r = await loadCrewRoster({ shop, session, clientKey }, opts);
    if (!r.ok) return failRes(r, cookiePath, cookieName);
    if (r.vm.role !== "GUIDE") return json({ ok: false, code: "FORBIDDEN", reason: "DRIVER_CANNOT_CHECKIN" }, 403, r.headers); // คนขับ = รอบ c
    return json({ ok: true, vm: r.vm }, 200, r.headers);
  }
  if (body.op === "checkin") {
    const r = await submitCrewCheckins({ shop, session, clientKey, events: body.events }, opts);
    if (!r.ok) return failRes(r, cookiePath, cookieName);
    return json({ ok: true, results: r.results, departureClosed: r.departureClosed }, 200, r.headers);
  }
  if (body.op === "report") {
    const r = await submitCrewReport({ shop, session, clientKey, incident: body.incident, equipment: body.equipment }, opts);
    if (!r.ok) return failRes(r, cookiePath, cookieName);
    return json({ ok: true, value: r.value }, 200, r.headers);
  }
  return json({ ok: false, code: "VALIDATION" }, 400);
}
