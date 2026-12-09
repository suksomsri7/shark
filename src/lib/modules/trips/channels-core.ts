// ─────────────────────────────────────────────────────────────
// trips/channels-core.ts — ฟังก์ชันบริสุทธิ์ของจอ "หน้าจองและช่องทาง" · RUN TRIPS W3.2b (ภาพ 06b · มติรอบ 4)
// 🔴 pure ล้วน: ไม่ import ฐาน/บริการ — จอฝั่ง client และตัวโหลดฝั่งเซิร์ฟเวอร์ใช้ร่วม
// 🔴 embedSnippetOf: ค่า data-* ผ่านรูปเดียวกับ embed.js (SL slug · label ตัดช่องว่าง ≤ 40) แล้ว escape ทุกค่า — ป้าย/slug ฉีด HTML ไม่ได้
// ─────────────────────────────────────────────────────────────

/** รูป slug ที่ embed.js รับ (trips-embed-script.ts `SL`) */
export const EMBED_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
export const EMBED_LABEL_MAX = 40;
export const EMBED_MODES = ["button", "page", "calendar"] as const;
export type EmbedMode = (typeof EMBED_MODES)[number];
export const EMBED_LANGS = ["auto", "th", "en"] as const;
export type EmbedLang = (typeof EMBED_LANGS)[number];
/** ช่วงวันของการ์ด "เปิดดู" (มติรอบ 4 D5) */
export const CHANNEL_VIEW_DAYS = [7, 30, 90] as const;
export type ChannelViewDays = (typeof CHANNEL_VIEW_DAYS)[number];
export const isChannelViewDays = (v: unknown): v is ChannelViewDays => typeof v === "number" && (CHANNEL_VIEW_DAYS as readonly number[]).includes(v);

/** escape ค่าใน attribute ที่ครอบด้วย `"` */
export const escapeAttr = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/'/g, "&#39;");

/** ป้ายปุ่มแบบที่ embed.js จะใช้: ตัดอักขระควบคุม → ตัดช่องว่างหัวท้าย → ≤ 40 หน่วย (UTF-16 แบบ slice ของ embed.js) */
export function embedLabelOf(v: unknown): string {
  if (typeof v !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, EMBED_LABEL_MAX).trim();
}

export type EmbedSnippetInput = { scriptUrl: string | null; shop: string; product?: string | null; mode: EmbedMode; lang: EmbedLang; label?: string | null };
/**
 * โค้ดฝังที่ร้านคัดลอก (ใบ §3.1 · 06b ข้อ 5.5) — คืน null เมื่อทำโค้ดที่ใช้ได้ไม่ได้:
 * scriptUrl ไม่ใช่ URL เต็ม http(s) · shop/product ไม่ผ่านรูป slug · ปฏิทินที่ว่างไม่มีทริป · mode/lang ไม่รู้จัก
 * attribute: data-shop · data-mode · data-product (ถ้ามี) · data-lang (ไม่ใส่เมื่ออัตโนมัติ) · data-label (เฉพาะปุ่ม · ว่าง = ไม่ใส่)
 */
export function embedSnippetOf(i: EmbedSnippetInput): string | null {
  if (!i || typeof i.scriptUrl !== "string") return null;
  let src: string;
  try {
    const u = new URL(i.scriptUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    src = u.href;
  } catch {
    return null;
  }
  if (typeof i.shop !== "string" || !EMBED_SLUG_RE.test(i.shop)) return null;
  if (!(EMBED_MODES as readonly string[]).includes(i.mode) || !(EMBED_LANGS as readonly string[]).includes(i.lang)) return null;
  const product = typeof i.product === "string" && i.product.length > 0 ? i.product : null;
  if (product !== null && !EMBED_SLUG_RE.test(product)) return null;
  if (i.mode === "calendar" && product === null) return null;
  const attrs: [string, string][] = [["data-shop", i.shop], ["data-mode", i.mode]];
  if (product) attrs.push(["data-product", product]);
  if (i.lang !== "auto") attrs.push(["data-lang", i.lang]);
  const label = i.mode === "button" ? embedLabelOf(i.label) : "";
  if (label) attrs.push(["data-label", label]);
  return `<script src="${escapeAttr(src)}"\n${attrs.map(([k, v]) => `  ${k}="${escapeAttr(v)}"`).join("\n")}></script>`;
}

/** retryAfterSec ⇒ ส่วนของ "{wait}" (< 60 วิ ⇒ วินาที · < 60 นาที ⇒ นาที · อื่น ⇒ ชั่วโมง+นาที) */
export function waitPartsOf(sec: unknown): { unit: "s" | "m" | "hm"; s: number; m: number; h: number } {
  const n = typeof sec === "number" && Number.isFinite(sec) && sec > 0 ? Math.ceil(sec) : 1;
  if (n < 60) return { unit: "s", s: n, m: 0, h: 0 };
  if (n < 3600) return { unit: "m", s: 0, m: Math.ceil(n / 60), h: 0 };
  return { unit: "hm", s: 0, h: Math.floor(n / 3600), m: Math.ceil((n % 3600) / 60) };
}

/** ISO ⇒ วัน/เวลาตามเขตเวลาของร้าน (ตัวเลขล้วน · ผลเท่ากันทั้งเซิร์ฟเวอร์และเบราว์เซอร์) */
export function localPartsOf(iso: string | null, tz: string): { ymd: string; hm: string } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  } catch {
    parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  }
  const p = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
  const hh = p("hour") === "24" ? "00" : p("hour");
  return { ymd: `${p("year")}-${p("month")}-${p("day")}`, hm: `${hh}:${p("minute")}` };
}

/** ช่วง N วันล่าสุดถึง today (YYYY-MM-DD) — วันเริ่ม */
export function fromOfDays(today: string, days: ChannelViewDays): string {
  const ms = Date.parse(`${today}T00:00:00.000Z`);
  return new Date(ms - (days - 1) * 86_400_000).toISOString().slice(0, 10);
}

/** ส่วนหน้า www/apex ของกล่อง "ควรรู้" จากโดเมนแรกของหน่วย (ไม่มี ⇒ ตัวอย่าง) */
export function wwwPairOf(hosts: readonly string[], example: string): { www: string; apex: string } {
  const h = hosts.find((x) => typeof x === "string" && x.includes(".")) ?? example;
  const apex = h.startsWith("www.") ? h.slice(4) : h;
  return { www: `www.${apex}`, apex };
}
