// ─────────────────────────────────────────────────────────────
// platform/trips-public-core.ts — ตัวช่วยบริสุทธิ์ของหน้าจองสาธารณะ `/book/[shop]` (RUN TRIPS W1.1a · ใบสั่ง ledger/trips-briefs/W1.1.md §3)
//
// 🔴 pure ล้วน: ไม่มี import ค่า · ไม่มี I/O · ไม่อ่าน env · ไม่อ่านนาฬิกา (วัน/เวลารับเข้ามาเป็นข้อความเสมอ) · คิดวันด้วย UTC ล้วน
// 🔴 เพดานอัตราของหน้าอ่าน/ถังเดา/ตัวนับ อยู่ในตารางค่าคงที่ของไฟล์นี้ **ที่เดียว** (มติ R3) — ไฟล์อื่นห้ามมีตัวเลขเพดาน
// 🔴 IP ที่อ่านไม่ได้ ⇒ null เสมอ — ไม่มีถังรวมของ "ไม่รู้ว่าใคร" (ผู้เรียกต้องปิดเมื่อได้ null)
// 🔴 ตัวอ่าน IP ของหน้าจอง (ลำดับหัว + รูปมาตรฐาน + ที่อยู่ของเครื่องเอง) และตัวตัดสิน "คำขอนี้นับเป็นการเปิดดูได้ไหม" อยู่ที่ไฟล์นี้ที่เดียว (มติ X2 · X6)
// ─────────────────────────────────────────────────────────────

export const BOOK_LOCALES = ["th", "en"] as const;
export type BookLocale = (typeof BOOK_LOCALES)[number];
export const BOOK_DAY_STATES = ["PAST", "NONE", "NOT_RUNNING", "CLOSED", "FULL", "LOW", "OPEN"] as const;
export type BookDayState = (typeof BOOK_DAY_STATES)[number];
/** ช่องทางของหน้าจองสาธารณะ (⊂ ช่องทางขายของ core/sellable — ไม่รวมแชท AI) */
export const BOOK_PUBLIC_CHANNELS = ["WEB", "LIFF", "EMBED"] as const;
export type BookPublicChannel = (typeof BOOK_PUBLIC_CHANNELS)[number];

// ═══════════════ ตารางเพดาน (ที่เดียว · R3) ═══════════════
/** เปิดหน้าของร้านที่มีจริง ต่อ (ร้าน, เครื่อง) */
export const BOOK_READ_LIMIT: { limit: number; windowMs: number } = { limit: 120, windowMs: 60_000 };
/** คำขอที่หาร้าน/สินค้าไม่เจอ ต่อเครื่อง (ถังเดียว ไม่แยกตามชื่อที่เดา) */
export const BOOK_MISS_LIMIT: { limit: number; windowMs: number } = { limit: 30, windowMs: 600_000 };
/** เครื่องหนึ่งนับเปิดดูได้กี่ครั้ง ต่อ (หน่วย · วันของร้าน · ช่องทาง · ลิงก์) */
export const BOOK_VIEW_PER_CLIENT_DAY = 1;
/** หน้าต่างของถังกันนับซ้ำ (กุญแจถังมีวันของร้านอยู่แล้ว — หน้าต่างนี้กันถังเก่าถูกนับต่อ) */
export const BOOK_VIEW_WINDOW_MS = 86_400_000;
/** เพดานตัวนับต่อแถวต่อวัน */
export const BOOK_STAT_ROW_CAP = 1_000_000;
/** จำนวนการ์ดสินค้าต่อหน้ารายการ */
export const BOOK_PRODUCT_CAP = 60;
/** ดูปฏิทินล่วงหน้าได้กี่เดือนนับจากเดือนนี้ */
export const BOOK_MONTHS_AHEAD = 12;
/** จำนวนหน่วยทัวร์ต่อร้านที่ตัวแก้ร้านอ่าน */
export const BOOK_UNIT_CAP = 20;
/** วินาทีที่บอกให้รอเมื่อด่านอัตราใช้ไม่ได้ */
export const BOOK_LIMITER_DOWN_RETRY_SEC = 60;
/** จำนวนโดเมนฝังสูงสุดที่ออกในนโยบาย */
export const BOOK_EMBED_DOMAIN_CAP = 20;
/** จำนวนรอบต่อวันที่แผงวันที่เลือกแสดง (วันเดียวหลายรอบ) */
export const BOOK_SLOT_CAP = 8;
/** รูปของรหัสใน `?a` `?s` */
export const BOOK_CODE_RE = /^[A-Za-z0-9_-]{1,32}$/;

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const pad2 = (n: number): string => String(n).padStart(2, "0");

// ═══════════════ ภาษา ═══════════════
const isBookLocale = (v: unknown): v is BookLocale => v === "th" || v === "en";

/**
 * ภาษาของหน้า: `lang` ที่เป็น th/en ตรงตัวชนะ · ไม่งั้นอ่าน Accept-Language (เรียง q มาก→น้อย คงลำดับเดิมเมื่อเท่ากัน · q=0 ทิ้ง)
 * แท็กแรกที่ภาษาหลักเป็น th/en ⇒ ภาษานั้น · มีหัวแต่ไม่มีทั้งคู่ ⇒ en · ไม่มีหัว ⇒ th
 */
export function bookLocaleOf(lang: unknown, acceptLanguage: unknown): BookLocale {
  if (isBookLocale(lang)) return lang;
  if (typeof acceptLanguage !== "string" || acceptLanguage.trim() === "") return "th";
  const tags: { primary: string; q: number; i: number }[] = [];
  acceptLanguage.split(",").forEach((part, i) => {
    const [rawTag, ...params] = part.split(";");
    const primary = (rawTag ?? "").trim().toLowerCase().split("-")[0] ?? "";
    if (!primary) return;
    let q = 1;
    for (const p of params) {
      const m = /^\s*q\s*=\s*([0-9.]+)\s*$/i.exec(p);
      if (m) q = Number(m[1]);
    }
    if (!Number.isFinite(q) || q <= 0) return;
    tags.push({ primary, q, i });
  });
  tags.sort((a, b) => b.q - a.q || a.i - b.i);
  for (const t of tags) if (isBookLocale(t.primary)) return t.primary;
  return "en";
}

// ═══════════════ IP ของเครื่อง ═══════════════
const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
function ipv4Of(s: string): string | null {
  const m = IPV4_RE.exec(s);
  if (!m) return null;
  const parts = [m[1], m[2], m[3], m[4]].map((x) => Number(x));
  if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return parts.join(".");
}
/** IPv6 (ไม่มีวงเล็บ/พอร์ต/zone) ⇒ 8 กลุ่มเป็นเลข · ผิดรูป ⇒ null · ท้ายเป็น IPv4 ได้ (::ffff:a.b.c.d) */
function ipv6Groups(s: string): number[] | null {
  if (!s.includes(":") || !/^[0-9a-f:.]+$/.test(s)) return null;
  let body = s;
  let tail: number[] = [];
  if (body.includes(".")) {
    const cut = body.lastIndexOf(":");
    const v4 = ipv4Of(body.slice(cut + 1));
    if (!v4) return null;
    const o = v4.split(".").map((x) => Number(x));
    tail = [(o[0] ?? 0) * 256 + (o[1] ?? 0), (o[2] ?? 0) * 256 + (o[3] ?? 0)];
    body = body.slice(0, cut + 1);
    // "…::" คงไว้ · "…x:" ตัด ":" ท้ายออก
    if (!body.endsWith("::")) body = body.slice(0, -1);
    if (body === "") return null;
  }
  const want = 8 - tail.length;
  const halves = body.split("::");
  if (halves.length > 2) return null;
  const parse = (part: string): number[] | null => {
    if (part === "") return [];
    const out: number[] = [];
    for (const g of part.split(":")) {
      if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
      out.push(Number.parseInt(g, 16));
    }
    return out;
  };
  const left = parse(halves[0] ?? "");
  if (!left) return null;
  if (halves.length === 1) return left.length === want ? [...left, ...tail] : null;
  const right = parse(halves[1] ?? "");
  if (!right) return null;
  const fill = want - left.length - right.length;
  if (fill < 1) return null;
  return [...left, ...Array.from({ length: fill }, () => 0), ...right, ...tail];
}

/**
 * IP ในรูปมาตรฐานของด่านอัตรา: IPv4 ⇒ รูปจุด · IPv4-mapped ⇒ IPv4 · IPv6 ⇒ รวมเป็น /64 (เครื่องเดียวสุ่มท้าย /64 ได้ไม่จำกัด)
 * ตัดช่องว่าง · `[..]:port` · `:port` ของ IPv4 · `%zone` · อื่น ๆ ทั้งหมด ⇒ null (ไม่มีค่า "ไม่รู้")
 */
export function canonicalClientIp(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim().toLowerCase();
  if (s === "" || s.length > 100 || s.includes(",")) return null;
  // รูปที่ฟังก์ชันนี้คืนเอง (…::/64) ต้องอ่านกลับได้ค่าเดิม — หน้าอ่าน IP จากหัวแล้วส่งต่อให้ตัวทำกุญแจ
  if (/^[0-9a-f:]+::\/64$/.test(s)) s = s.slice(0, -3);
  const br = /^\[([^\]]+)\](?::\d{1,5})?$/.exec(s);
  if (br) s = br[1] ?? "";
  else if (!s.includes("[") && !s.includes("]")) {
    const v4port = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/.exec(s);
    if (v4port) s = v4port[1] ?? "";
  } else return null;
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  const v4 = ipv4Of(s);
  if (v4) return v4;
  const g = ipv6Groups(s);
  if (!g) return null;
  if (g[0] === 0 && g[1] === 0 && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0xffff) {
    const hi = g[6] ?? 0;
    const lo = g[7] ?? 0;
    return `${Math.floor(hi / 256)}.${hi % 256}.${Math.floor(lo / 256)}.${lo % 256}`;
  }
  return `${g.slice(0, 4).map((n) => n.toString(16)).join(":")}::/64`;
}

/**
 * ลำดับหัว IP ของหน้าจอง — ลำดับเดียวกับตัวช่วยของแพลตฟอร์มที่หน้าสาธารณะอื่นใช้
 * (`PORTAL_IP_HEADERS` ใน platform/dorm-portal.ts · `hotelWebClientKey` ใน platform/hotel-web.ts): หัวที่ขอบระบบตั้งเองมาก่อนหัวที่ผู้ใช้ส่งต่อมาได้
 * 🔴 เงื่อนไขการ deploy: ขอบระบบต้อง **เขียนทับ** หัวทั้งสามตัวนี้ (ไม่ใช่ต่อท้าย) — ไม่งั้นผู้ใช้ปลอมหัวแล้วได้ถังใหม่ไม่จำกัด
 */
export const BOOK_IP_HEADERS = ["x-real-ip", "x-vercel-forwarded-for", "x-forwarded-for"] as const;

/** ที่อยู่ของเครื่องเซิร์ฟเวอร์เอง (รูปมาตรฐานของ canonicalClientIp): 127.0.0.0/8 · 0.0.0.0 · ::/64 (รวม ::1) — ไม่ใช่ที่อยู่ของผู้ใช้จริง */
export function isLoopbackClientIp(canonical: unknown): boolean {
  return typeof canonical === "string" && (/^127\./.test(canonical) || canonical === "0.0.0.0" || canonical === "0:0:0:0::/64");
}

/**
 * IP ของเครื่องจากหัวคำขอ — หัวแรกที่มีค่า (ตัวแรกก่อนจุลภาค) เป็นตัวตัดสิน
 * อ่านไม่ได้ ⇒ null ไม่ไล่หัวถัดไป · ไม่มีหัวใดเลย ⇒ null
 * ที่อยู่ของเครื่องเซิร์ฟเวอร์เอง (ไม่มีขอบระบบส่งหัว IP มา — เซิร์ฟเวอร์เติมที่อยู่ของ socket ให้) ⇒ null เว้นแต่ผู้เรียกอนุญาต (`allowLoopback` · ใช้นอก production เท่านั้น)
 */
export function clientIpFromHeaders(get: (name: string) => string | null | undefined, opts?: { allowLoopback?: boolean }): string | null {
  for (const name of BOOK_IP_HEADERS) {
    let v: unknown;
    try {
      v = get(name);
    } catch {
      return null;
    }
    if (typeof v !== "string" || v.trim() === "") continue;
    const ip = canonicalClientIp((v.split(",")[0] ?? "").trim());
    if (ip !== null && isLoopbackClientIp(ip) && opts?.allowLoopback !== true) return null;
    return ip;
  }
  return null;
}

// ═══════════════ คำขอนี้นับเป็น "เปิดดู" ได้ไหม (มติ X6 — ที่เดียว) ═══════════════
/** หัวที่เบราว์เซอร์/ตัวโหลดล่วงหน้าใช้บอกว่าไม่ใช่การเปิดดูของคน (ค่ามีคำว่า prefetch / prerender / preview) */
export const BOOK_PURPOSE_HEADERS = ["sec-purpose", "purpose", "x-purpose", "x-moz"] as const;
/** หัวที่มีอยู่ = คำขอโหลดล่วงหน้าของตัวนำทาง */
export const BOOK_PREFETCH_FLAG_HEADERS = ["next-router-prefetch", "next-router-segment-prefetch", "x-middleware-prefetch"] as const;
/** หัวที่มีอยู่ = คำขอมีเนื้อความ/เป็นคำสั่ง (ไม่ใช่การเปิดหน้าแบบ GET) — หน้าไม่ได้รับ method ตรง ๆ จึงอ่านจากหัวเหล่านี้ */
export const BOOK_BODY_HEADERS = ["content-type", "transfer-encoding", "next-action"] as const;
/** คำใน User-Agent ของบอต/ตัวทำภาพตัวอย่างลิงก์/ตัวเฝ้าระบบ (ตัวเล็ก · รายการสั้น ที่เดียว) */
export const BOOK_BOT_UA_MARKS = [
  "bot", "crawl", "spider", "slurp", "preview", "facebookexternalhit", "whatsapp", "telegram", "skype", "embedly", "headless", "lighthouse", "pingdom", "uptime", "monitor",
  "curl/", "wget/", "python-", "go-http-client", "okhttp", "axios/", "node-fetch", "scrapy", "httpclient",
] as const;

/**
 * นับเป็นการเปิดดูได้ไหม: เฉพาะ GET ของเบราว์เซอร์ที่คนเปิดเอง
 * ไม่นับ: method อื่น (ถ้ารู้) · คำขอที่มีเนื้อความ · โหลดล่วงหน้า (Sec-Purpose / Purpose / Next-Router-Prefetch) · บอต/ตัวทำภาพตัวอย่าง · ไม่มี User-Agent
 * อ่านหัวไม่ได้ ⇒ ไม่นับ (ตัวนับไม่ใช่ด่าน — พลาดทางไม่นับปลอดภัยกว่า)
 */
export function bookViewCountable(req: { method?: unknown; get: (name: string) => string | null | undefined }): boolean {
  try {
    if (req.method !== undefined && req.method !== null && String(req.method).toUpperCase() !== "GET") return false;
    const h = (name: string): string => {
      const v = req.get(name);
      return typeof v === "string" ? v.trim().toLowerCase() : "";
    };
    for (const name of BOOK_BODY_HEADERS) if (h(name) !== "") return false;
    const len = h("content-length");
    if (len !== "" && len !== "0") return false;
    for (const name of BOOK_PREFETCH_FLAG_HEADERS) if (h(name) !== "") return false;
    for (const name of BOOK_PURPOSE_HEADERS) if (/prefetch|prerender|preview/.test(h(name))) return false;
    const ua = h("user-agent");
    if (ua === "") return false;
    return !BOOK_BOT_UA_MARKS.some((m) => ua.includes(m));
  } catch {
    return false;
  }
}

// ═══════════════ พารามิเตอร์ของหน้า ═══════════════
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const YM_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
/** วันที่ YYYY-MM-DD ที่มีจริงในปฏิทิน */
export function isBookYmd(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = YMD_RE.exec(v);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const t = new Date(Date.UTC(y, mo - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d;
}
/** เดือน YYYY-MM (01–12) */
export function isBookMonth(v: unknown): v is string {
  return typeof v === "string" && YM_RE.test(v);
}

export type BookQuery = { lang: BookLocale | null; a: string | null; s: string | null; d: string | null; m: string | null };
/** อ่านพารามิเตอร์ของหน้า — ค่าต้องเป็นสตริงเดี่ยวและตรงรูป ไม่งั้น null · คีย์อื่นทิ้ง · ไม่ throw */
export function parseBookQuery(sp: unknown): BookQuery {
  const r: Record<string, unknown> = isRec(sp) ? sp : {};
  const str = (k: string): string | null => {
    let v: unknown;
    try {
      v = r[k];
    } catch {
      return null;
    }
    return typeof v === "string" ? v : null;
  };
  const lang = str("lang");
  const a = str("a");
  const s = str("s");
  const d = str("d");
  const m = str("m");
  return {
    lang: isBookLocale(lang) ? lang : null,
    a: a !== null && BOOK_CODE_RE.test(a) ? a : null,
    s: s !== null && BOOK_CODE_RE.test(s) ? s : null,
    d: isBookYmd(d) ? d : null,
    m: isBookMonth(m) ? m : null,
  };
}

/**
 * ตัวอ้างรอบในวันเดียวกัน (`?t=`) = ref สาธารณะของรอบ 12 ตัว a-z2-7 (HMAC มีกุญแจของ id รอบ · ผูกร้าน — W1.2a มติ W5)
 * ไม่ใช่ id ภายใน · ไม่อิงลำดับในวัน (รอบเพิ่ม/หายไม่ทำให้ตัวอ้างชี้รอบอื่น) · ผิดรูป ⇒ null (หน้าเลือกรอบแรกที่ขายได้แทน)
 * (slotTokensOf ข้างล่าง = รูปเดิม HHMM ของ W1.1 — ไม่ใช้เป็นตัวอ้างแล้ว)
 */
export const BOOK_SLOT_TOKEN_RE = /^[a-z2-7]{12}$/;
export function parseBookSlot(sp: unknown): string | null {
  if (!isRec(sp)) return null;
  let v: unknown;
  try {
    v = sp.t;
  } catch {
    return null;
  }
  return typeof v === "string" && BOOK_SLOT_TOKEN_RE.test(v) ? v : null;
}
/** ตัวอ้างรอบของทุกรอบในวันเดียว (เรียงเวลาออก) จากเวลาออก "HH:MM" — เวลาซ้ำได้ลำดับต่อท้าย · เวลาผิดรูป ⇒ null */
export function slotTokensOf(startTimes: readonly string[]): (string | null)[] {
  const seen = new Map<string, number>();
  return startTimes.map((hm) => {
    const m = /^(\d{2}):(\d{2})$/.exec(String(hm));
    if (!m) return null;
    const base = `${m[1]}${m[2]}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    const token = n === 1 ? base : `${base}-${n}`;
    return /^([01]\d|2[0-3])[0-5]\d(-[2-9])?$/.test(token) ? token : null;
  });
}

/** ลิงก์ของหน้าจอง — ส่วน path เข้ารหัส · query ลำดับตายตัว lang, a, s, m, d, t · ค่าว่างไม่ใส่ */
export function bookHref(shop: string, productSlug: string | null, q?: { lang?: string | null; a?: string | null; s?: string | null; m?: string | null; d?: string | null; t?: string | null }): string {
  const path = `/book/${encodeURIComponent(String(shop))}${productSlug === null || productSlug === undefined || productSlug === "" ? "" : `/t/${encodeURIComponent(String(productSlug))}`}`;
  const parts: string[] = [];
  for (const k of ["lang", "a", "s", "m", "d", "t"] as const) { // TRIPS A1.8a ▸ + s ◂
    const v = q?.[k];
    if (typeof v === "string" && v !== "") parts.push(`${k}=${encodeURIComponent(v)}`);
  }
  return parts.length ? `${path}?${parts.join("&")}` : path;
}

// ═══════════════ ปฏิทิน ═══════════════
const monthIndex = (month: string): number => Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1);
const monthOfIndex = (i: number): string => `${String(Math.floor(i / 12)).padStart(4, "0")}-${pad2((i % 12) + 1)}`;

/** ตารางเดือน: แถวสัปดาห์เริ่มวันอาทิตย์ 7 ช่อง · ช่องนอกเดือน = null · เดือนผิดรูป ⇒ null */
export function monthGrid(month: string): (string | null)[][] | null {
  if (!isBookMonth(month)) return null;
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = [];
  for (let i = 0; i < first; i++) cells.push(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${pad2(d)}`);
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** เดือนที่ดูได้: อยู่ในช่วง [เดือนของ today, +BOOK_MONTHS_AHEAD] ⇒ ค่านั้น · นอกช่วง/ผิดรูป ⇒ เดือนของ today */
export function clampMonth(month: unknown, today: string): string {
  const cur = String(today).slice(0, 7);
  if (!isBookMonth(month) || !isBookMonth(cur)) return cur;
  const i = monthIndex(month);
  const base = monthIndex(cur);
  return i >= base && i <= base + BOOK_MONTHS_AHEAD ? month : cur;
}

/** เดือนก่อน/ถัดไปที่ยังอยู่ในช่วงที่ดูได้ (นอกช่วง ⇒ null) */
export function monthNeighbours(month: string, today: string): { prev: string | null; next: string | null } {
  const cur = String(today).slice(0, 7);
  if (!isBookMonth(month) || !isBookMonth(cur)) return { prev: null, next: null };
  const i = monthIndex(month);
  const base = monthIndex(cur);
  return { prev: i - 1 >= base ? monthOfIndex(i - 1) : null, next: i + 1 <= base + BOOK_MONTHS_AHEAD ? monthOfIndex(i + 1) : null };
}

/** วันแรก–วันสุดท้ายของเดือน (ผิดรูป ⇒ null) */
export function monthRange(month: string): { from: string; to: string } | null {
  if (!isBookMonth(month)) return null;
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${pad2(days)}` };
}

export type BookSlotFacts = { status: string; publicLeft: number; saleBlock: string | null; showLeft: boolean };
const slotLeftOf = (s: BookSlotFacts): number => (Number.isFinite(s.publicLeft) && s.publicLeft > 0 ? Math.trunc(s.publicLeft) : 0);
/** รอบนี้ขายได้ตอนนี้ (บริการไม่กั้น และยังมีที่) */
export function slotSellable(s: BookSlotFacts): boolean {
  return s.saleBlock === null && slotLeftOf(s) > 0;
}
/**
 * สภาพของวัน (ตัวตัดสินเดียว — จอห้ามตัดสินเอง) · `slots` ต้องเรียงตามเวลาออก
 * ผ่านแล้ว · ไม่มีรอบ · มีรอบที่ขายได้และยังว่าง ⇒ **รอบที่ออกเร็วที่สุดที่ขายได้** (เหลือน้อย/ว่าง · เลขของรอบนั้นรอบเดียว — รอบเดียวกับที่หน้าเลือกให้เป็นปริยาย · มติ X4)
 * · มีรอบที่ขายได้แต่เต็ม หรือรอบที่ร้านปิดเป็น "เต็ม" ⇒ เต็ม (มติ X7) · ทุกรอบยกเลิก ⇒ ไม่ออกเดินทาง · ที่เหลือ ⇒ ปิดรับ
 */
export function dayCellOf(slots: readonly BookSlotFacts[], ymd: string, today: string): { state: BookDayState; left: number | null } {
  if (ymd < today) return { state: "PAST", left: null };
  if (!slots.length) return { state: "NONE", left: null };
  const first = slots.find(slotSellable);
  if (first) return { state: first.showLeft ? "LOW" : "OPEN", left: slotLeftOf(first) };
  if (slots.some((s) => s.saleBlock === null || s.status === "FULL")) return { state: "FULL", left: 0 };
  if (slots.every((s) => s.status === "CANCELLED")) return { state: "NOT_RUNNING", left: null };
  return { state: "CLOSED", left: null };
}
/** จำนวนรอบที่ขายได้ของวัน (ช่องปฏิทินบอกเมื่อมากกว่า 1) */
export function sellableCountOf(slots: readonly BookSlotFacts[]): number {
  return slots.filter(slotSellable).length;
}

/** วันนี้เป็นต้นไปที่มีรอบ (ทุกสภาพยกเว้น ผ่านแล้ว/ไม่มีรอบ) — แถบวันของจอมือถือแสดงเฉพาะวันแบบนี้ */
export function dayHasDeparture(state: BookDayState): boolean {
  return state !== "PAST" && state !== "NONE";
}

// ═══════════════ โดเมนฝัง ═══════════════
// รูปเดียวกับค่าตั้ง trips.public.embedDomains (เขียนซ้ำ — ไฟล์นี้ไม่ import ค่า)
const EMBED_DOMAIN_RE = /^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/;
/** โดเมนที่ผ่านรูป: ตัวเล็ก · ตัดซ้ำ · ไม่เกินเพดาน · ตัวที่ไม่ผ่านทิ้ง */
export function embedDomainsOf(domains: unknown): string[] {
  if (!Array.isArray(domains)) return [];
  const out: string[] = [];
  for (const d of domains) {
    if (typeof d !== "string") continue;
    const v = d.toLowerCase();
    if (!EMBED_DOMAIN_RE.test(v) || out.includes(v)) continue;
    out.push(v);
    if (out.length >= BOOK_EMBED_DOMAIN_CAP) break;
  }
  return out;
}
/** ค่า `frame-ancestors` ของหน่วย — ไม่มีโดเมนที่ผ่าน ⇒ 'none' */
export function frameAncestorsOf(domains: unknown): string {
  const list = embedDomainsOf(domains);
  return list.length ? `frame-ancestors ${list.map((d) => `https://${d}`).join(" ")}` : "frame-ancestors 'none'";
}
/** origin ที่ฝังได้: https · ไม่มีพอร์ต · host ตรงกับโดเมนในรายการตรงตัว */
export function embedOriginAllowed(origin: unknown, domains: unknown): boolean {
  if (typeof origin !== "string" || origin === "") return false;
  let u: URL;
  try {
    u = new URL(origin);
  } catch {
    return false;
  }
  if (u.origin !== origin.toLowerCase() || u.protocol !== "https:" || u.port !== "") return false;
  return embedDomainsOf(domains).includes(u.hostname);
}

// ═══════════════ ชนิดของ VM (ไม่มี id ภายในทุกชั้น) ═══════════════
/** ข้อความตามภาษา · fallback = ขออังกฤษแต่ร้านยังไม่แปล ⇒ แสดงไทย */
export type BookText = { text: string | null; fallback: boolean };
export type BookBrandVM = { slug: string; name: string; logoUrl: string | null; brandColor: string | null; brandFg: string | null };
export type BookShopVM = { shop: BookBrandVM; locale: BookLocale; products: { slug: string; title: BookText; summary: BookText }[]; total: number; shown: number; truncated: boolean };
/** departures = จำนวนรอบที่ขายได้ของวันนั้น (left = ที่ว่างของรอบที่ออกเร็วที่สุดในนั้น) */
export type BookDayVM = { date: string; day: number; state: BookDayState; left: number | null; selectable: boolean; selected: boolean; departures: number };
export type BookSlotState = "OPEN" | "LOW" | "FULL" | "CLOSED" | "NOT_RUNNING";
/**
 * รอบของวันที่เลือก · token = ตัวอ้างรอบใน `?t=` (null = กดเลือกไม่ได้) · selected = รอบที่หัวหน้า/ตารางราคา/ที่ว่างของหน้าอ้างถึง
 * from = ราคาเริ่มต้นต่อคนของรอบนั้นเอง (คนเดียว ประเภทคนแรกที่มีที่นั่ง — จากบริการราคา · null = ยังไม่มีราคา/รอบขายไม่ได้)
 */
export type BookSlotVM = {
  timeText: string;
  optionName: BookText;
  state: BookSlotState;
  left: number | null;
  capacity: number;
  guaranteed: boolean;
  cutoffLocal: string;
  token: string | null;
  selectable: boolean;
  selected: boolean;
  from: { code: string; unitSatang: number } | null;
};
export type BookVatNote = "INCLUDED" | "ADDED" | "NONE";
export type BookPriceVM = {
  currency: "THB";
  pax: { code: string; label: BookText; ageMin: number | null; ageMax: number | null; seat: boolean; unitSatang: number }[];
  fees: { name: BookText; paxCode: string | null; unitSatang: number; passThrough: boolean }[];
  extras: { name: BookText; note: BookText; basis: string; unitSatang: number }[];
  headline: { code: string; unitSatang: number } | null;
  /** ADDED = ร้านคิดภาษีเพิ่มจากราคาตั้ง — ทุกยอดใน VM นี้ **รวมภาษีแล้ว** (ยอดที่จ่ายจริงจากบริการราคา · มติ X11) */
  vatNote: BookVatNote;
  cancelLadder: { daysBefore: number; refundBp: number }[];
  /** มีราคากลุ่มเมื่อจองหลายคน (บริการราคาให้ราคาต่อคนต่างจากราคาคนเดียว) — ราคาใน VM นี้เป็นราคาคนเดียวเสมอ (มติ X3) */
  groupPricing: boolean;
};
export type BookProductVM = {
  shop: BookBrandVM;
  locale: BookLocale;
  product: { slug: string; title: BookText; summary: BookText; itinerary: BookText; includes: BookText; meeting: BookText };
  tz: { name: string; offsetMin: number };
  today: string;
  month: string;
  prevMonth: string | null;
  nextMonth: string | null;
  weeks: (BookDayVM | null)[][];
  requestedUnavailable: boolean;
  /** slots = รอบของวันนั้นเรียงเวลาออก (ไม่เกิน BOOK_SLOT_CAP · รอบที่ขายได้มาก่อนเมื่อเกิน) · moreSlots = รอบที่ไม่ได้แสดง · price = ของรอบที่ selected เท่านั้น */
  selected: null | { date: string; slots: BookSlotVM[]; moreSlots: number; price: BookPriceVM | null; priceError: string | null };
  /** ปุ่มจองออนไลน์ (W1.2): เปิดเมื่อรอบที่เลือกขายได้ + ร้านเปิดปุ่ม + สินค้าไม่ใช่ "ร้านยืนยันก่อน" · reason = เหตุที่ปิดซึ่งหน้าต้องบอกลูกค้า (null = ไม่มีรอบให้จอง) */
  cta: { enabled: boolean; reason: BookCtaReason };
  /** TRIPS W1.4a ▸ ก้อนรอบเต็มของวันที่ขอ (`d` · ไม่ใช่วันที่หน้าเลือกแทน) — ไม่เต็ม/ไม่มี `d` ⇒ null ◂ */
  full: BookFullVM | null;
  /** TRIPS W1.5b ▸ สภาพของวัน/รอบที่ขอ (`d` ในเดือนที่แสดง · `t`) คิดก่อนตัวโหลดเลือกแทน — ตัวเกาะที่ว่างสดใช้ตัดสิน (ใบ W1.5 §3.1) ◂ */
  requested: { date: string; dayState: BookDayState; slotState: BookSlotState | null } | null;
};
/** เหตุที่ปุ่มจองปิด (W1.2 มติ R7 · R8) */
export type BookCtaReason = null | "BOOKING_OFF" | "SHOP_CONFIRMS" | "UNAVAILABLE";
/** พารามิเตอร์ที่ลิงก์ในหน้าพาต่อ (ภาษาที่เลือกเอง · รหัสผู้แนะนำที่ผูกได้จริง) */
/** TRIPS A1.8b ▸ แถบ "จองผ่าน …" (ลิงก์ใช้ได้ ∧ showBrand · ไม่ใช่ราคาเน็ต) — มีแค่ชื่อ (ไม่มีรหัส/อัตราคอมฯ/id) ◂ */
export type BookAgentBarVM = { name: string };
export type BookCarry = { lang: BookLocale | null; a: string | null; s?: string | null /* TRIPS A1.8a ▸ ?s ที่แก้ได้ ◂ */ };

export type BookCancelRow = { kind: "FROM_DAYS"; days: number; pct: number } | { kind: "LATER_PCT"; pct: number } | { kind: "LATER_NONE" };
/**
 * บรรทัดของตารางยกเลิก (ตัวตัดสินเดียว — จอแค่แปลเป็นข้อความ): ขั้นที่มีวัน ⇒ "N วันขึ้นไป คืน X%" · ขั้น 0 วัน ⇒ "หลังจากนั้น คืน X% / ไม่คืน"
 * บันไดที่ไม่มีขั้น 0 วัน ⇒ ต่อท้าย "หลังจากนั้นไม่คืนเงิน" เสมอ (มติ X5 — เงื่อนไขแย่สุดต้องเขียนไว้) · บันไดว่าง ⇒ ไม่มีบรรทัด
 */
export function cancelRowsOf(ladder: readonly { daysBefore: number; refundBp: number }[]): BookCancelRow[] {
  if (!Array.isArray(ladder) || ladder.length === 0) return [];
  const rows: BookCancelRow[] = [];
  let hasZero = false;
  for (const s of ladder) {
    const pct = refundPercentOf(s.refundBp);
    if (s.daysBefore > 0) rows.push({ kind: "FROM_DAYS", days: s.daysBefore, pct });
    else {
      hasZero = true;
      rows.push(pct > 0 ? { kind: "LATER_PCT", pct } : { kind: "LATER_NONE" });
    }
  }
  if (!hasZero) rows.push({ kind: "LATER_NONE" });
  return rows;
}

/** ร้อยละคืนเงินจาก basis point (ไม่ใช่ยอดเงิน — ใช้แสดงตารางยกเลิกเท่านั้น) */
export function refundPercentOf(refundBp: number): number {
  return Number.isFinite(refundBp) ? Math.trunc(refundBp / 100) : 0;
}

// ═══════════════ TRIPS W1.4a ▸ ก้อนรอบเต็ม (ใบสั่ง W1.4 §4.1 · ภาพ 07ก · ไม่มีรายการรอ · ไม่มีราคา C-4) ◂ ═══════════════
/** สินค้าอื่นของหน่วยเดียวกันที่อ่านสูงสุดต่อการเปิดหน้า (มติ C-5) · แสดงสูงสุด */
export const BOOK_SAMEDAY_SCAN_CAP = 20;
export const BOOK_SAMEDAY_MAX = 3;
/**
 * สินค้าที่ผ่านตัวกรองหยาบใน SQL ที่ตรวจจริง (bookSaleState + listAvailability) สูงสุดต่อการเปิดหน้า ตามลำดับหลังตัวกรอง แล้วหยุดแม้ได้ไม่ถึง 3 (มติ D12)
 * วัดจริง 26 พ.ย.: ฐานของก้อน 8 · ตรวจหนึ่งตัว 9 · ช่องทางติดต่อ 2 ⇒ แย่สุด 8 + 36 + 2 = 46 ≤ เพดาน +50 ของวันเต็ม
 */
export const BOOK_SAMEDAY_CHECK_CAP = 4;
/** วันใกล้เคียง: ช่วง ±วันของวันที่เลือก (มติ C-10) · แสดงสูงสุด */
export const BOOK_NEARBY_SPAN_DAYS = 7;
export const BOOK_NEARBY_MAX = 2;
/** ช่องทางติดต่อร้านบรรทัดเดียว (ชื่อ · เบอร์ · LINE) — "" = ร้านไม่มีเบอร์/LINE ⇒ ข้อความรูปไม่มีช่องทาง (มติ L8) */
export type BookContact = string;
export type BookFullVM = {
  want: number | null;
  left: number;
  date: string;
  nearby: { date: string; left: number; href: string }[];
  sameDay: { title: BookText; left: number; href: string }[];
  contact: BookContact;
  /** จำนวนคนที่ขอ (`n.*` ที่ตรวจรูปแล้ว) — ลิงก์สลับภาษาของหน้าพาต่อ (มติ E6) */
  keep: Record<string, string>;
};
/** ข้อความติดต่อร้าน (สูตรเดียวกับ bookContactText ของจอ) — ไม่มีทั้งเบอร์และ LINE ⇒ "" */
export function bookReachOf(name: string, phone: string | null | undefined, line: string | null | undefined): BookContact {
  if (!phone && !line) return "";
  return [name, phone, line ? `LINE ${line}` : null].filter((x): x is string => typeof x === "string" && x !== "").join(" · ");
}
const dayMs = (ymd: string): number => Date.parse(`${ymd}T00:00:00Z`);
/** วัน ± n (ปฏิทิน UTC ล้วน) */
export function addBookDays(ymd: string, n: number): string {
  return new Date(dayMs(ymd) + n * 86_400_000).toISOString().slice(0, 10);
}
/**
 * วันใกล้เคียงที่ยังว่างพอ: ช่วงวันที่เลือก ±BOOK_NEARBY_SPAN_DAYS (ไม่ยึดวันนี้) · ตัดวันที่เลือก/วันที่ขายไม่ได้ · ว่าง ≥ max(want, 1)
 * เรียงห่างน้อยก่อน แล้ววันก่อนก่อน · ไม่เกิน BOOK_NEARBY_MAX · `days` = หนึ่งแถวต่อวัน (left = ที่ว่างมากสุดของวันนั้น)
 */
export function nearbyDatesOf(i: { selected: string; want: number | null; days: readonly { date: string; left: number; sellable: boolean }[] }): { date: string; left: number }[] {
  const need = Math.max(i.want ?? 1, 1);
  const base = dayMs(i.selected);
  return i.days
    .map((d) => ({ date: d.date, left: d.left, ok: d.sellable, gap: Math.abs(Math.round((dayMs(d.date) - base) / 86_400_000)) }))
    .filter((d) => d.ok && d.date !== i.selected && d.gap <= BOOK_NEARBY_SPAN_DAYS && d.left >= need)
    .sort((a, b) => a.gap - b.gap || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .slice(0, BOOK_NEARBY_MAX)
    .map((d) => ({ date: d.date, left: d.left }));
}
/**
 * วันนี้ต้องแสดงก้อนรอบเต็มไหม: มีรอบที่ไม่ปิดเพราะเหตุอื่น (saleBlock null) และ (ทุกรอบนั้นเหลือ 0 หรือ e=SOLD_OUT ที่ต้องการมากกว่าที่ว่างจริง)
 * `left` = ที่ว่างของรอบที่ `t` ชี้ (ไม่ให้ ⇒ มากสุดของวัน) · SOLD_OUT ที่ไม่รู้จำนวน/ยังพอ (ลิงก์เก่า · พิมพ์เอง) ⇒ false (มติ D2) · ไม่มีรอบ/ปิดทุกรอบ ⇒ false
 */
export function fullStateOf(i: { slots: readonly { left: number; saleBlock: string | null }[]; error: string | null; want: number | null; left?: number }): boolean {
  const open = i.slots.filter((s) => s.saleBlock === null);
  if (!open.length) return false;
  if (open.every((s) => !(s.left > 0))) return true;
  const left = i.left ?? Math.max(...open.map((s) => (s.left > 0 ? s.left : 0)));
  return i.error === "SOLD_OUT" && i.want !== null && i.want > left;
}

// ═══════════════ TRIPS W1.5b ▸ ที่ว่างสดของหน้าสินค้า (ใบ W1.5 §1.3 §3.1) — จังหวะของตัวเกาะ BookLive + ตัวช่วยบริสุทธิ์ของลายเซ็น/ลิงก์สด ◂ ═══════════════
export const BOOK_LIVE_POLL_SEC = 60;
export const BOOK_LIVE_IDLE_POLLS = 30;
export const BOOK_LIVE_ERROR_STOP = 3;
export const BOOK_LIVE_REFRESH_GAP_SEC = 120;
export const BOOK_LIVE_MISMATCH_STOP = 3;
export const BOOK_LIVE_REVISIT_SEC = 15;
export type BookLivePick = "OPEN" | "LOW" | "FULL" | "CLOSED" | "NOT_RUNNING" | "PAST" | "NONE";
/** ข้อเท็จจริงที่ว่างที่หน้าแสดง (ทุกช่องวันของเดือน + ทุกรอบของวันที่เลือก) — ไม่มีราคา/ข้อความ/ภาษา ⇒ หน้า th และ en ได้ค่าเดียวกัน */
export function bookLiveFactsOf(vm: Pick<BookProductVM, "weeks" | "selected">): string {
  const days = vm.weeks.flat().flatMap((c) => (c ? [[c.date, c.state, c.left, c.departures, c.selectable]] : []));
  const slots = vm.selected ? vm.selected.slots.map((s) => [s.token, s.state, s.left, s.selectable]) : null;
  return JSON.stringify([days, vm.selected ? vm.selected.date : null, slots]);
}
/** สภาพของวัน/รอบที่ขอ (ก่อนตัวโหลดเลือกแทน) — ไม่ได้ขอวันในเดือนที่แสดง ⇒ null */
export function bookLivePickOf(vm: Pick<BookProductVM, "requested">): BookLivePick | null {
  return vm.requested ? (vm.requested.slotState ?? vm.requested.dayState) : null;
}
/** ลิงก์ของ endpoint สด `/book/<shop>/t/<slug>/live?m=&d=[&t=][&lang=]` (lang = ภาษาของหน้า ⇒ endpoint คิดตัวอ้างรอบด้วยภาษาเดียวกัน · N2) — ค่าที่ผิดรูปถูกตัดทีละตัว (ไม่สะท้อนค่าที่ไม่ผ่านการตรวจ) */
export function bookLiveHref(shop: string, productSlug: string, q: { m: string; d: string; t: string | null; lang?: BookLocale | null }): string {
  const parts = [isBookMonth(q.m) ? `m=${q.m}` : "", isBookYmd(q.d) ? `d=${q.d}` : "", typeof q.t === "string" && BOOK_SLOT_TOKEN_RE.test(q.t) ? `t=${q.t}` : "", isBookLocale(q.lang) ? `lang=${q.lang}` : ""].filter(Boolean);
  return `/book/${encodeURIComponent(String(shop))}/t/${encodeURIComponent(String(productSlug))}/live${parts.length ? `?${parts.join("&")}` : ""}`;
}
/** เวลาออก (ms) ของรอบที่หน้าเลือก = วันที่ + "HH:MM" ของรอบ (เวลาร้าน) − ส่วนต่างเวลาร้าน ณ เวลาออก (VM คิดแล้ว) · ไม่มีรอบ/ผิดรูป ⇒ null */
export function bookLiveDepartMs(vm: Pick<BookProductVM, "selected" | "tz">): number | null {
  const s = vm.selected ? vm.selected.slots.find((x) => x.selected) : undefined;
  const hm = s ? /^([01]\d|2[0-3]):([0-5]\d)/.exec(s.timeText) : null;
  if (!vm.selected || !hm || !isBookYmd(vm.selected.date) || !Number.isFinite(vm.tz.offsetMin)) return null;
  const d = vm.selected.date;
  return Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) + (Number(hm[1]) * 60 + Number(hm[2]) - vm.tz.offsetMin) * 60_000;
}
/** ที่นั่งที่ขอของการเลือก = ผลรวมจำนวนของประเภทคนที่ใช้ที่นั่ง (W1.5b N9 · คำเตือน book-pax-over · จอไม่คำนวณ) */
export function bookSeatsRequested(pax: readonly { code: string; qty: number }[], types: readonly { code: string; seat: boolean }[]): number {
  let n = 0;
  for (const p of pax) if (types.some((x) => x.code === p.code && x.seat)) n += p.qty;
  return n;
}
