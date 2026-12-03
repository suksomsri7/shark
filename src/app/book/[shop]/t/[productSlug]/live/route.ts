// /book/[shop]/t/[productSlug]/live — endpoint ที่ว่างสดของหน้าสินค้า (RUN TRIPS W1.5b · ใบ ledger/trips-briefs/W1.5.md §3.2)
// GET อย่างเดียว · ผู้ใช้คือใครอ่านจากหัวของ request (ตัวเดียวกับหน้า · มติรอบ 8) · query จาก URL ของ request · ตัดสินทั้งหมดที่ loadBookLive
// คำตอบมีแค่ {v, sig, pick, next} / {v, code} / {v, code, retryAfterSec} — ไม่สะท้อนพารามิเตอร์ · ไม่มี id/ตัวเลขที่นั่ง · ไม่ตั้งคุกกี้ · ไม่ log
import type { NextRequest } from "next/server";
import { bookRequestFromHeaders, loadBookLive } from "@/lib/platform/trips-public";
import { BOOK_LIVE_POLL_SEC } from "@/lib/platform/trips-public-core";

const HEADERS = { "Cache-Control": "private, no-store, max-age=0", "X-Robots-Tag": "noindex", "Content-Type": "application/json; charset=utf-8" };

function reply(status: number, body: Record<string, unknown>, extra?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...extra } });
}

export async function GET(request: NextRequest, ctx: { params: Promise<{ shop: string; productSlug: string }> }): Promise<Response> {
  const { shop, productSlug } = await ctx.params;
  const req = bookRequestFromHeaders((name) => request.headers.get(name));
  const sp = request.nextUrl.searchParams;
  const one = (k: string): string | null => (sp.getAll(k).length === 1 ? sp.get(k) : null);
  const r = await loadBookLive({ shop, productSlug, query: { m: one("m"), d: one("d"), t: one("t"), lang: one("lang") }, clientKey: req.clientKey, acceptLanguage: req.acceptLanguage });
  if (r.ok) return reply(200, { v: 1, sig: r.sig, pick: r.pick, next: BOOK_LIVE_POLL_SEC });
  if (r.code === "NOT_FOUND") return reply(404, { v: 1, code: "NOT_FOUND" });
  return reply(429, { v: 1, code: "RATE_LIMITED", retryAfterSec: r.retryAfterSec }, { "Retry-After": String(r.retryAfterSec) });
}
