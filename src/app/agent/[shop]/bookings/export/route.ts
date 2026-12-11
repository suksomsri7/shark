// GET /agent/[shop]/bookings/export — ไฟล์ CSV ของตารางการจองในพอร์ทัลจอใหญ่ (RUN TRIPS A2.3 รอบ a · §2.4 · SN-2 · MINOR 2)
// 🔴 ด่าน Host + no-store อยู่ใน agentRoute · ขอบเขต/บทบาท/ถังส่งออก/AuditLog อยู่ในบริการ portalExport (ร้านจาก path · ไม่รับรหัสบัญชีจากคำขอ)
// 🔴 sec-fetch-site มีค่าและไม่ใช่ same-origin ⇒ 403 ก่อนเรียกบริการ (ไม่มี audit) · ชื่อไฟล์ ASCII ไม่มีชื่อร้าน/โดเมน
import { portalExport } from "@/lib/platform/agent-auth";
import { agentRoute, withAgentToken } from "@/lib/platform/agent-web";

type ExportIn = Parameters<typeof portalExport>[1];
const QUERY_KEYS = Object.keys({ status: 1, from: 1, to: 1, q: 1, lang: 1 }); // คีย์ที่รับ (เขียนเป็นอ็อบเจ็กต์ — ข้อความคำว่า from ในเครื่องหมายคำพูดชนตัวอ่าน import ของ fitness F-AG1)
/** พารามิเตอร์ที่บริการรับ (ค่าว่างไม่ส่ง · คีย์อื่นทิ้ง) — บริการตรวจรูปแบบ strict เอง */
function queryOf(u: URL): Omit<ExportIn, "shopSlug"> {
  const p = u.searchParams;
  const out: Record<string, string> = {};
  for (const k of QUERY_KEYS) {
    const v = p.get(k);
    if (v !== null && v !== "") out[k] = v;
  }
  return out as Omit<ExportIn, "shopSlug">;
}
/** ร้านจาก path /agent/<ร้าน>/bookings/export (รูปเดียวกับ slug ของพอร์ทัล) */
function shopOf(pathname: string): string | null {
  const m = /^\/agent\/([A-Za-z0-9_-]{1,80})\/bookings\/export\/?$/.exec(pathname);
  return m ? m[1]! : null;
}
const STATUS_OF: Record<string, number> = { NOT_FOUND: 404, VALIDATION: 400, FORBIDDEN: 403, RATE_LIMITED: 429 };

export const GET = agentRoute(async (request, c) => {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return Response.json({ ok: false, code: "FORBIDDEN" }, { status: 403 });
  const u = new URL(request.url);
  const shop = shopOf(u.pathname);
  const req = c.agent;
  if (!req || !shop) return Response.json({ ok: false, code: "NOT_FOUND" }, { status: 404 });
  const input: ExportIn = { shopSlug: shop, ...queryOf(u) };
  const r = await withAgentToken(req, (t) => portalExport(t, input));
  if (!r.ok) {
    const status = STATUS_OF[r.code] ?? 503;
    const retry = r.code === "RATE_LIMITED" && typeof r.retryAfterSec === "number" ? { "retry-after": String(r.retryAfterSec) } : undefined;
    return Response.json({ ok: false, code: r.code }, { status, ...(retry ? { headers: retry } : {}) });
  }
  const headers: Record<string, string> = { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${r.filename}"` };
  if (r.truncated) headers["x-export-truncated"] = "1";
  return new Response(r.csv, { status: 200, headers });
});
