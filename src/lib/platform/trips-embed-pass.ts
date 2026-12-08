// ─────────────────────────────────────────────────────────────
// platform/trips-embed-pass.ts — บัตรฝัง (embed pass) ของหน้าจองสาธารณะ `/book/<slug>` · RUN TRIPS W3.1 (ใบ ledger/trips-briefs/W3.1.md M3 M4 + มติผู้คุมรอบ 1 J1 J4 N1 N3 N6 N7)
//
// 🔴 ใช้ได้ทั้ง proxy และ route handler: Web Crypto (crypto.subtle) ล้วน · ไม่ import ฐาน/`@/lib/env`/node: · ไม่อ่าน env เอง (ผู้เรียกส่งกุญแจ + เวลาเข้ามา)
// 🔴 บัตร = คุกกี้ `__Host-tep-<slug>` = `v1.<b64url(origin)>.<iat>.<exp>.<b64url(HMAC)>`
//    HMAC-SHA256 กุญแจ = "trips.embed.pass.v1:" + SESSION_SECRET · ข้อความ = `v1|slug|origin|iat|exp` (วินาทีจำนวนเต็ม) · ตรวจด้วย crypto.subtle.verify (N1)
//    iat = เวลาออกบัตรครั้งแรก (คงเดิมเมื่อเซ็นใหม่) · exp เลื่อนได้เมื่อเหลือ < 30 นาที แต่ไม่เกิน iat + 12 ชม. (J4)
// 🔴 ผ่าน ⇒ proxy ส่ง `frame-ancestors <origin>` แทน X-Frame-Options: DENY — ไม่ผ่านด้วยเหตุใดก็ตาม ⇒ null ⇒ ทางเดิมทุกตัวอักษร (DENY)
//    ความปลอดภัยหลักอยู่ที่การตรวจ origin ตอนออกบัตร (route `/embed/[shop]`) + เบราว์เซอร์เทียบ frame-ancestors กับผู้ฝังจริง · HMAC เป็นชั้นเสริม
// ─────────────────────────────────────────────────────────────

/** อายุบัตรต่อการออก/เซ็นใหม่ (Q4 = 2 ชม.) */
export const EMBED_PASS_TTL_SEC = 7200;
/** เหลือน้อยกว่านี้ ⇒ proxy เซ็นใหม่แบบเลื่อน (J4) */
export const EMBED_PASS_RENEW_SEC = 1800;
/** เพดานรวมนับจากออกบัตรครั้งแรก (J4) */
export const EMBED_PASS_MAX_SEC = 43_200;
/** นาฬิกาคลาดได้ */
export const EMBED_PASS_SKEW_SEC = 60;
export const EMBED_PASS_CONTEXT = "trips.embed.pass.v1:";
/** หัวคำขอภายใน (proxy → root layout/หน้า) — หัวขาเข้าชื่อนี้ถูกลบทุกทาง (N7) */
export const EMBED_HEADER = "x-shark-book-embed";
/** รูป slug ร้าน (เดียวกับตัวแก้ร้านของหน้าจอง) */
export const EMBED_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;
/** รูป origin ที่ยอมใส่ในหัว CSP/สคริปต์ (N7 — ตรวจซ้ำแม้มาจาก HMAC) */
export const EMBED_ORIGIN_RE = /^https:\/\/[a-z0-9.-]{1,253}$/;
const SECRET_MIN = 32;
const VALUE_MAX = 700;
const INT_RE = /^[0-9]{1,12}$/;
const B64U_RE = /^[A-Za-z0-9_-]+$/;

export const embedPassCookieName = (slug: string): string => `__Host-tep-${slug}`;

/** origin ที่ใส่หัวได้: รูป `https://host` ตัวเล็ก ไม่มีพอร์ต/path และ URL อ่านแล้วได้ origin เดิมตรงตัว */
export function embedOriginShape(origin: unknown): origin is string {
  if (typeof origin !== "string" || !EMBED_ORIGIN_RE.test(origin)) return false;
  try {
    const u = new URL(origin);
    return u.origin === origin && u.protocol === "https:" && u.port === "" && u.hostname.includes(".") && !u.hostname.startsWith(".") && !u.hostname.endsWith(".") && !u.hostname.includes("..");
  } catch {
    return false;
  }
}

const enc = new TextEncoder();
const secretOk = (s: unknown): s is string => typeof s === "string" && s.length >= SECRET_MIN;
function b64uEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64uDecode(s: string): Uint8Array<ArrayBuffer> | null {
  if (!B64U_RE.test(s) || s.length % 4 === 1) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}
const keyOf = (secret: string, usage: "sign" | "verify"): Promise<CryptoKey> =>
  crypto.subtle.importKey("raw", enc.encode(`${EMBED_PASS_CONTEXT}${secret}`), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
const messageOf = (slug: string, origin: string, iat: number, exp: number): Uint8Array<ArrayBuffer> => new Uint8Array(enc.encode(`v1|${slug}|${origin}|${iat}|${exp}`));

export type EmbedPass = { slug: string; origin: string; iat: number; exp: number };

/** ออก/เซ็นบัตร — ไม่มีกุญแจ/slug หรือ origin ผิดรูป/หมดเพดาน ⇒ null · `iat` ส่งมาเมื่อเซ็นใหม่ (คงเวลาออกครั้งแรก) */
export async function issueEmbedPass(slug: unknown, origin: unknown, secret: unknown, nowSec: number, iat: number = nowSec): Promise<{ value: string; exp: number } | null> {
  if (!secretOk(secret) || typeof slug !== "string" || !EMBED_SLUG_RE.test(slug) || !embedOriginShape(origin)) return null;
  if (!Number.isSafeInteger(nowSec) || !Number.isSafeInteger(iat) || iat > nowSec + EMBED_PASS_SKEW_SEC) return null;
  const exp = Math.min(nowSec + EMBED_PASS_TTL_SEC, iat + EMBED_PASS_MAX_SEC);
  if (exp <= nowSec) return null;
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await keyOf(secret, "sign"), messageOf(slug, origin, iat, exp)));
  return { value: `v1.${b64uEncode(enc.encode(origin))}.${iat}.${exp}.${b64uEncode(sig)}`, exp };
}

/** หัว Set-Cookie ของบัตร (Secure · HttpOnly · SameSite=None · Partitioned · Path=/ · ไม่มี Domain — กติกา `__Host-`) */
export function embedPassSetCookie(slug: string, value: string, maxAgeSec: number): string {
  return `${embedPassCookieName(slug)}=${value}; Path=/; Max-Age=${Math.max(0, Math.floor(maxAgeSec))}; Secure; HttpOnly; SameSite=None; Partitioned`;
}

/** ตรวจบัตรของ slug นี้ตรงตัว — ผิดรูป/ลายเซ็นผิด/หมดอายุ/exp ไกลเกิน/เกินเพดานรวม/ไม่มีกุญแจ ⇒ null (ไม่ throw) */
export async function verifyEmbedPass(slug: unknown, value: unknown, secret: unknown, nowSec: number): Promise<EmbedPass | null> {
  try {
    if (!secretOk(secret) || typeof slug !== "string" || !EMBED_SLUG_RE.test(slug) || typeof value !== "string" || value.length > VALUE_MAX) return null;
    const parts = value.split(".");
    if (parts.length !== 5 || parts[0] !== "v1" || !INT_RE.test(parts[2]!) || !INT_RE.test(parts[3]!)) return null;
    const ob = b64uDecode(parts[1]!);
    const sig = b64uDecode(parts[4]!);
    if (!ob || !sig || sig.length !== 32) return null;
    const origin = new TextDecoder("utf-8", { fatal: true }).decode(ob);
    if (!embedOriginShape(origin)) return null;
    const iat = Number(parts[2]);
    const exp = Number(parts[3]);
    if (iat > nowSec + EMBED_PASS_SKEW_SEC || exp <= nowSec || exp <= iat || exp > nowSec + EMBED_PASS_TTL_SEC + EMBED_PASS_SKEW_SEC || exp - iat > EMBED_PASS_MAX_SEC) return null;
    // MINOR-5 (รอบ 2): ค่าเดียวต่อบัตร — ต้องเท่ากับค่าที่ encode ใหม่ (ไม่มี 0 นำหน้า · b64url บิตท้ายไม่ต่าง)
    if (value !== `v1.${b64uEncode(ob)}.${iat}.${exp}.${b64uEncode(sig)}`) return null;
    const good = await crypto.subtle.verify("HMAC", await keyOf(secret, "verify"), sig, messageOf(slug, origin, iat, exp));
    return good ? { slug, origin, iat, exp } : null;
  } catch {
    return null;
  }
}

/** slug ในเส้น `^/book/<slug>(/|$)` (J1) — ส่วนของ path ดิบ ไม่ถอดรหัส ไม่แปลงตัวพิมพ์ (N6: ไม่ตรงรูปตัวเล็ก ⇒ null ⇒ DENY) */
export function embedPathSlug(pathname: string): string | null {
  const m = /^\/book\/([^/]+)(?:\/|$)/.exec(pathname);
  return m && EMBED_SLUG_RE.test(m[1]!) ? m[1]! : null;
}

/** N3: เส้น my ที่มี `do` ไม่ผ่อน — เทียบบน path ที่ถอดรหัสแล้ว (กัน `%6dy`) · ถอดไม่ได้/มี `..` หรือ `\\` ⇒ ไม่ผ่อนเช่นกัน */
function embedPathBlocked(pathname: string, hasDo: boolean): boolean {
  let dp: string;
  try {
    dp = decodeURIComponent(pathname);
  } catch {
    return true;
  }
  if (dp.includes("..") || dp.includes("\\")) return true;
  return hasDo && /^\/book\/[^/]+\/my(\/|$)/i.test(dp);
}

export type EmbedCandidate = { slug: string; value: string };
/**
 * ด่านแรกของ proxy (sync · ไม่มี Promise — MAJOR-1 รอบ 2): `/book/<slug>(/|$)` (J1) + `Sec-Fetch-Dest: iframe` + ไม่ใช่ my?do (N3) + มีคุกกี้บัตรของ slug นั้น
 * ไม่ครบ ⇒ null ⇒ proxy วิ่งทางเดิมแบบ sync ทุกตัวอักษร · ครบ ⇒ ต้องตรวจลายเซ็น (bookEmbedOf · async)
 */
export function bookEmbedCandidate(req: { pathname: string; hasDo: boolean; dest: string | null; cookie: (name: string) => string | undefined }): EmbedCandidate | null {
  const slug = embedPathSlug(req.pathname);
  if (slug === null || req.dest !== "iframe" || embedPathBlocked(req.pathname, req.hasDo)) return null;
  const value = req.cookie(embedPassCookieName(slug));
  return typeof value === "string" && value !== "" ? { slug, value } : null;
}

/**
 * ตัวตัดสินของ proxy (M4) สำหรับผู้สมัครจาก bookEmbedCandidate: บัตรตรวจผ่าน ⇒ { origin, setCookie } · อย่างอื่น/ล้ม ⇒ null (DENY) — ไม่ throw (MINOR-7)
 * J4: เหลือ < 30 นาที ⇒ เซ็นใหม่ (exp ใหม่ = min(now+2 ชม., iat+12 ชม.)) และคืนหัว Set-Cookie · เซ็นใหม่ล้ม ⇒ ใช้บัตรเดิมต่อ ไม่มี Set-Cookie
 */
export async function bookEmbedOf(c: EmbedCandidate, secret: unknown, nowSec: number): Promise<{ origin: string; setCookie: string | null } | null> {
  try {
    const pass = await verifyEmbedPass(c.slug, c.value, secret, nowSec);
    if (!pass || !embedOriginShape(pass.origin)) return null;
    let setCookie: string | null = null;
    if (pass.exp - nowSec < EMBED_PASS_RENEW_SEC) {
      try {
        const next = await issueEmbedPass(c.slug, pass.origin, secret, nowSec, pass.iat);
        if (next && next.exp > pass.exp) setCookie = embedPassSetCookie(c.slug, next.value, next.exp - nowSec);
      } catch {
        setCookie = null;
      }
    }
    return { origin: pass.origin, setCookie };
  } catch {
    return null;
  }
}

/** ปลายทาง 303 ของ `/embed/[shop]` — สร้างจาก slug ที่ resolve แล้ว + ค่าที่ผ่าน parseBookQuery เท่านั้น (ไม่มี URL ที่ผู้ใช้กำหนด) */
export function embedTargetOf(slug: string, productSlug: string | null, mode: string | null, q: { lang: string | null; a: string | null; s: string | null; d: string | null }): string {
  const enc2 = encodeURIComponent;
  let path = `/book/${enc2(slug)}`;
  if (productSlug) path += `/t/${enc2(productSlug)}${mode === "calendar" ? "/cal" : ""}`;
  const parts: string[] = [];
  for (const k of ["lang", "a", "s", "d"] as const) {
    const v = q[k];
    if (typeof v === "string" && v !== "") parts.push(`${k}=${enc2(v)}`);
  }
  return parts.length ? `${path}?${parts.join("&")}` : path;
}
