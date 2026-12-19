// ─────────────────────────────────────────────────────────────
// platform/agent-api.ts — HTTP ของ REST เอเจนซี่ `/api/v1/agent/{shop}/…` (อ่านอย่างเดียว) · RUN TRIPS A2.4 b
//   ใบ ledger/trips-briefs/A2.4-current.md §3 §4 §5 · สัญญา ledger/wo-notes/trips-A2.4b-oracle.md §3
//
// 🔴 ผู้เรียก = src/app/api/v1/agent/[shop]/[...path]/route.ts เท่านั้น · ดึงจาก platform/agent-auth ได้แค่ชื่อ agentApi* (ประตูคีย์ + จุดอ่าน)
// 🔴 ลำดับ: เมธอดนอก GET ⇒ 405 (มี/ไม่มีคีย์) → ประตูคีย์ (ไม่ผ่านทุกเหตุ ⇒ 401 unauthorized รูปเดียว · ทุก slug/ทุก path) →
//    path ไม่รู้จัก ⇒ 404 → พารามิเตอร์นอกรายการ/ซ้ำ ⇒ 400 → จุดอ่าน
// 🔴 ไม่อ่านคุกกี้ · ไม่มีหัว CORS · ซอง api/respond.ts (requestId = หัว X-Request-Id) · ไม่มี 500 กับอินพุตแปลก (ข้อผิดพลาดที่ไม่คาด ⇒ 503)
// ─────────────────────────────────────────────────────────────
import { fail, newRequestId, ok } from "@/lib/api/respond";
import { agentApiGate, agentApiRead, type AgentApiOp } from "@/lib/platform/agent-auth";
import { clientIpFromHeaders } from "@/lib/platform/trips-public-core";

export type AgentApiParams = { shop: string; path: string[] };
type Route = { op: AgentApiOp; allowed: readonly string[]; fixed: Record<string, string>; paged: boolean };

const NO_STORE = { "Cache-Control": "no-store" } as const;
const MAX_QUERY = 1_000;

/** path → จุดอ่าน (รายการคงที่ 5 จุด) · อื่น ⇒ null (404) */
function routeOf(path: readonly string[]): Route | null {
  const [a, b, c, ...more] = path;
  if (more.length) return null;
  if (a === "products" && b === undefined) return { op: "products", allowed: ["cursor"], fixed: {}, paged: true };
  if (a === "products" && typeof b === "string" && c === "availability") return { op: "availability", allowed: ["from", "to", "date"], fixed: { productId: b }, paged: false };
  if (a === "bookings" && b === undefined) return { op: "bookings", allowed: ["status", "from", "to", "cursor"], fixed: {}, paged: true };
  if (a === "bookings" && typeof b === "string" && c === undefined) return { op: "booking", allowed: [], fixed: { code: b }, paged: false };
  if (a === "media" && b === undefined) return { op: "media", allowed: ["productId"], fixed: {}, paged: false };
  return null;
}
/** query → อินพุต: เฉพาะชื่อในรายการ · ห้ามซ้ำ · ห้ามยาวเกิน — อื่น ⇒ null (400) */
function queryOf(url: URL, allowed: readonly string[]): Record<string, string> | null {
  if (url.search.length > MAX_QUERY) return null;
  const out: Record<string, string> = {};
  for (const [k, v] of url.searchParams) {
    if (!allowed.includes(k) || Object.prototype.hasOwnProperty.call(out, k)) return null;
    out[k] = v;
  }
  return out;
}

const unauthorized = (rid: string) =>
  fail(401, "unauthorized", "คีย์ API ไม่ถูกต้องหรือใช้ไม่ได้", "The API key is invalid or cannot be used", rid, { headers: { ...NO_STORE, "WWW-Authenticate": 'Bearer realm="shark"' } });
const notFound = (rid: string) => fail(404, "not_found", "ไม่พบรายการนี้", "Not found", rid, { headers: NO_STORE });
const invalid = (rid: string) => fail(400, "validation", "ข้อมูลในคำขอไม่ถูกต้อง", "The request parameters are invalid", rid, { headers: NO_STORE });
const limited = (rid: string, sec: number) =>
  fail(429, "rate_limited", "เรียกถี่เกินไป — ลองใหม่ภายหลัง", "Too many requests — try again later", rid, { headers: { ...NO_STORE, "Retry-After": String(Math.min(3600, Math.max(1, Math.ceil(sec)))) } });
const busy = (rid: string) => fail(503, "upstream_unavailable", "ระบบไม่ว่างชั่วคราว — ลองใหม่ภายหลัง", "Temporarily unavailable — try again later", rid, { headers: NO_STORE });

/** เมธอดนอก GET ⇒ 405 + Allow: GET (ไม่ดูคีย์ · ไม่แตะฐาน) */
export function agentApiMethodNotAllowed(): Response {
  return fail(405, "method_not_allowed", "รองรับเฉพาะ GET", "Only GET is supported", newRequestId(), { headers: { ...NO_STORE, Allow: "GET" } });
}

/** HEAD ⇒ 405 (ไม่รันประตู · ไม่กินถัง · ไม่แตะ lastUsedAt) */
export function agentApiHead(): Response {
  return new Response(null, { status: 405, headers: { ...NO_STORE, Allow: "GET" } });
}
/** OPTIONS ⇒ 204 + Allow: GET เท่านั้น (ไม่มีหัว CORS · ไม่รันประตู) */
export function agentApiOptions(): Response {
  return new Response(null, { status: 204, headers: { ...NO_STORE, Allow: "GET" } });
}

/** GET /api/v1/agent/{shop}/… */
export async function agentApiGet(req: Request, params: Promise<AgentApiParams>): Promise<Response> {
  const rid = newRequestId();
  try {
    const p = await params;
    const shop = typeof p?.shop === "string" ? p.shop : "";
    const path = Array.isArray(p?.path) ? p.path.filter((x): x is string => typeof x === "string") : [];
    // IP: ลำดับหัว/รูปมาตรฐานเดียวกับหน้าจองสาธารณะ (trips-public-core · ไม่เชื่อหัวที่อ่านไม่ได้) · ที่อยู่ของเครื่องเองนับได้นอก production เท่านั้น
    const ip = clientIpFromHeaders((n) => req.headers.get(n), { allowLoopback: process.env.NODE_ENV !== "production" });
    const g = await agentApiGate(req.headers.get("authorization"), shop, ip);
    if (!g.ok) return g.kind === "RATE_LIMITED" ? limited(rid, g.retryAfterSec) : g.kind === "BUSY" ? busy(rid) : unauthorized(rid);
    const r = routeOf(path);
    if (!r) return notFound(rid);
    const q = queryOf(new URL(req.url), r.allowed);
    if (!q) return invalid(rid);
    const out = await agentApiRead(g.gate, r.op, { ...q, ...r.fixed });
    if (!out.ok) {
      if (out.code === "NOT_FOUND") return notFound(rid);
      if (out.code === "VALIDATION") return invalid(rid);
      if (out.code === "RATE_LIMITED") return limited(rid, out.retryAfterSec ?? 60);
      return busy(rid);
    }
    return ok(out.data, rid, { ...(r.paged ? { extra: { nextCursor: out.nextCursor ?? null } } : {}), headers: NO_STORE });
  } catch {
    return busy(rid);
  }
}
