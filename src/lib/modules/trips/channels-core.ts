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
  let out = v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, EMBED_LABEL_MAX);
  // ไม่ตัดกลางอักขระคู่ (อีโมจิ ฯลฯ) — ครึ่งคู่ที่ค้างท้ายทิ้งไป (embed.js ไม่ตัดซ้ำเพราะยาว ≤ 40 แล้ว)
  if (/[\ud800-\udbff]$/.test(out)) out = out.slice(0, -1);
  return out.trim();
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

/** retryAfterSec ⇒ ส่วนของ "{wait}" (< 60 วิ ⇒ วินาที · < 60 นาที ⇒ นาที · ชั่วโมงลงตัว ⇒ ชั่วโมง · อื่น ⇒ ชั่วโมง+นาที) — ปัดขึ้นเป็นนาทีแล้วจึงแตกเป็นชั่วโมง (ไม่มี "60 นาที") */
export function waitPartsOf(sec: unknown): { unit: "s" | "m" | "h" | "hm"; s: number; m: number; h: number } {
  const n = typeof sec === "number" && Number.isFinite(sec) && sec > 0 ? Math.ceil(sec) : 1;
  if (n < 60) return { unit: "s", s: n, m: 0, h: 0 };
  const mins = Math.ceil(n / 60);
  if (mins < 60) return { unit: "m", s: 0, m: mins, h: 0 };
  const h = Math.floor(mins / 60), m = mins % 60;
  return m === 0 ? { unit: "h", s: 0, h, m: 0 } : { unit: "hm", s: 0, h, m };
}

/** TLD ภายใน/สงวน (ชุดเดียวกับ INTERNAL_TLDS ของ embed-domains-core — ข้อ R-? ของชุด w3.2b ตรึงให้ตรงกัน) */
export const SCREEN_INTERNAL_TLDS: readonly string[] = ["internal", "local", "test", "localhost", "invalid", "example", "home", "lan", "corp", "intranet", "onion", "arpa"];
/** ที่อยู่ที่ร้านพิมพ์ลงท้ายด้วย TLD ภายในไหม (ใช้แยกข้อความของ INVALID_HOST บนจอเท่านั้น · ไม่ใช่ด่าน) */
export function typedInternalTld(typed: unknown): boolean {
  if (typeof typed !== "string") return false;
  const host = typed.trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#:]/)[0]!.replace(/\.$/, "");
  const tld = host.slice(host.lastIndexOf(".") + 1);
  return host.includes(".") && SCREEN_INTERNAL_TLDS.includes(tld);
}
/** ช่องเพดานขอตรวจ: บริการตอบ TOO_SOON ทั้ง "เพิ่งตรวจ (< 60 วิ)" และ "ครบ 20 ครั้ง/ชม." — retryAfterSec > 60 = เพดานรายชั่วโมง */
export const CHECK_GAP_SEC = 60;
export type DomainErrKey = { key: string; wait?: number };
/** รหัสของบริการ ⇒ คีย์ข้อความบนจอ (channels.domains.err.*) — ไม่ใช้ message ของบริการ */
export function domainErrKeyOf(code: string, op: "add" | "check" | "remove", retryAfterSec: unknown, typed?: unknown): DomainErrKey {
  if (code === "TOO_SOON") {
    const w = typeof retryAfterSec === "number" ? retryAfterSec : 1;
    return { key: op === "add" ? "TOO_SOON_ADD" : w > CHECK_GAP_SEC ? "TOO_SOON_CHECK_HOURLY" : "TOO_SOON_CHECK", wait: w };
  }
  if (code === "INVALID_HOST" && op === "add" && typedInternalTld(typed)) return { key: "INTERNAL_TLD" };
  if (["INVALID_HOST", "PLATFORM_HOST", "CAP_REACHED", "PENDING_CAP", "NOT_FOUND", "FORBIDDEN"].includes(code)) return { key: code };
  return { key: "" };
}

// ═══════════════ IDN (punycode ⇒ ยูนิโค้ด สำหรับแสดงผลเท่านั้น · RFC 3492) ═══════════════
function punyDecode(input: string): string | null {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const out: number[] = [];
  let n = 128, i = 0, bias = 72;
  const b = input.lastIndexOf("-");
  for (let j = 0; j < (b > 0 ? b : 0); j++) {
    const c = input.charCodeAt(j);
    if (c >= 0x80) return null;
    out.push(c);
  }
  const adapt = (delta: number, num: number, first: boolean) => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / num);
    let k = 0;
    for (; delta > ((base - tMin) * tMax) >> 1; k += base) delta = Math.floor(delta / (base - tMin));
    return Math.floor(k + ((base - tMin + 1) * delta) / (delta + skew));
  };
  for (let idx = b > 0 ? b + 1 : 0; idx < input.length; ) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      if (idx >= input.length) return null;
      const c = input.charCodeAt(idx++);
      const d = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (d >= base) return null;
      i += d * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (d < t) break;
      w *= base - t;
      if (w > 0x7fffffff) return null;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
/** ชื่อเว็บสำหรับแสดง: มีป้าย xn-- ⇒ { unicode: "ร้าน.com", ascii } · ไม่มี/ถอดไม่ได้ ⇒ unicode = null */
export function hostDisplayOf(host: string): { unicode: string | null; ascii: string } {
  if (typeof host !== "string" || !/(^|\.)xn--/i.test(host)) return { unicode: null, ascii: host };
  const parts = host.split(".").map((l) => (l.toLowerCase().startsWith("xn--") ? punyDecode(l.slice(4)) : l));
  return parts.some((x) => x === null) ? { unicode: null, ascii: host } : { unicode: parts.join("."), ascii: host };
}
/** "ร้าน.com (xn--….com)" หรือชื่อเดิม */
export const hostTextOf = (host: string): string => { const d = hostDisplayOf(host); return d.unicode ? `${d.unicode} (${d.ascii})` : host; };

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

/** ส่วนหน้า www/apex ของกล่อง "ควรรู้" — ใช้โดเมนของหน่วยที่เป็น www.<x> หรือโดเมนเปล่า (2 ป้าย) เท่านั้น · ไม่มี ⇒ ตัวอย่าง (MINOR-8: subdomain อื่นไม่ใช้) */
export function wwwPairOf(hosts: readonly string[], example: string): { www: string; apex: string } {
  const ok = (x: string) => typeof x === "string" && (x.startsWith("www.") ? x.slice(4).split(".").length >= 2 : x.split(".").length === 2);
  const h = hosts.find(ok) ?? example;
  const apex = h.startsWith("www.") ? h.slice(4) : h;
  return { www: `www.${apex}`, apex };
}
