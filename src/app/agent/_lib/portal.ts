// ตัวช่วยฝั่งเซิร์ฟเวอร์ของจอพอร์ทัลมือถือ (RUN TRIPS A2.1 รอบ b) — ไม่แตะฐาน · ไม่อ่านคุกกี้ (ด่านอยู่ใน agentPage/requireAgentShop และบริการ portal*)
import { portalCatalog } from "@/lib/platform/agent-auth";
import { withAgentToken, type AgentReq } from "@/lib/platform/agent-web";

const KEY_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-";
/**
 * คีย์ฟอร์มจองแทนลูกค้า (มติ A2.1 รอบ 3 ข้อ 5): สุ่มที่เซิร์ฟเวอร์ตอนเรนเดอร์ฟอร์ม · 22 ตัว [A-Za-z0-9_-] (รูปที่บริการรับ)
 * อยู่ใน URL (?k=) ของหน้าฟอร์ม: กดซ้ำ/รีเฟรช/ย้อนกลับ/สองแท็บของ URL เดิม ⇒ คีย์เดิม ⇒ บริการคืนผลเดิม (ไม่จองซ้ำ) · แตะรอบจากหน้าที่ว่าง/"จองรายการใหม่" = URL ไม่มี k = คีย์ใหม่
 */
export function newFormKey(): string {
  const bytes = new Uint8Array(22);
  globalThis.crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += KEY_ALPHABET[b & 63];
  return s;
}

/** รูปคีย์ฟอร์มใน URL (?k=) — ตรงกับที่บริการรับ (22 ตัว [A-Za-z0-9_-]) · อื่น ⇒ หน้าออกคีย์ใหม่ */
export const FORM_KEY_URL_RE = /^[A-Za-z0-9_-]{22}$/;

/** id จาก URL (รูปที่บริการรับ · อื่น ⇒ null ให้หน้าใช้ notFound เดียวกัน) */
export const idOf = (v: unknown): string | null => (typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v) ? v : null);
/** ค่าเดียวจาก searchParams */
export const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** สินค้าจากแค็ตตาล็อกของบัญชี (หน้าละ 20 · วนตาม cursor ≤ 10 หน้า) — ไม่พบ ⇒ null (ไม่ใช่สินค้าที่บัญชีขายได้) */
export async function catalogItemOf(req: AgentReq, slug: string, productId: string): Promise<{ ok: true; item: CatalogItem | null } | { ok: false; code: string; retryAfterSec?: number }> {
  let cursor: string | undefined;
  for (let i = 0; i < 10; i++) {
    const r = await withAgentToken(req, (t) => portalCatalog(t, cursor ? { shopSlug: slug, cursor } : { shopSlug: slug }));
    if (!r.ok) return { ok: false, code: r.code, ...(typeof r.retryAfterSec === "number" ? { retryAfterSec: r.retryAfterSec } : {}) };
    const hit = r.items.find((x) => x.productId === productId);
    if (hit) return { ok: true, item: hit };
    if (!r.nextCursor) break;
    cursor = r.nextCursor;
  }
  return { ok: true, item: null };
}
export type CatalogItem = { productId: string; title: { th: string; en: string }; productType: string; requestFirst: boolean };
export const titleIn = (title: { th: string; en: string }, locale: string): string => (locale === "en" && title.en ? title.en : title.th || title.en);
