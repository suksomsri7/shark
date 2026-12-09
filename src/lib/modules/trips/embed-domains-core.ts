// ─────────────────────────────────────────────────────────────
// trips/embed-domains-core.ts — ส่วนบริสุทธิ์ของ "ยืนยันเจ้าของโดเมนก่อนฝังหน้าจอง" · RUN TRIPS W3.2a
// ใบ ledger/trips-briefs/W3.2.md §3–§4 + มติผู้คุม รอบ 1 (S1–S11) + รอบ 2 (OC-1…OC-12) — มติชนะตัวใบเมื่อขัดกัน
//
// 🔴 ไม่แตะฐาน ไม่ยิงเครือข่าย (ตัวยิง/ตัวแปลงชื่ออยู่ใน embed-domains.ts) — ที่นี่มีแค่ค่าคงที่ · รูปโดเมน · ตัวหาหลักฐาน · ตารางเวลา
// 🔴 ตัวหา meta เป็นตัวสแกนเชิงเส้นด้วย indexOf (ไม่มี regex ตัดแท็ก — fitness F16) · ดูเฉพาะ 256 KB แรกก่อน </head>/<body
// 🔴 รายชื่อโดเมนของแพลตฟอร์มอยู่ที่ PLATFORM_DOMAINS ที่เดียว + host ของ APP_URL ที่อ่านตอนเรียก (OC-7 · แพลตฟอร์มมีแผนย้ายโดเมน)
// ─────────────────────────────────────────────────────────────
import { randomBytes } from "node:crypto";

// ═══════════════ ค่าคงที่ ═══════════════
/** โดเมนต่อหน่วย (§3 · S8) */
export const EMBED_DOMAIN_CAP = 20;
/** เพิ่มโดเมน ≤ 30 ครั้ง/หน่วย/วัน (S8) */
export const EMBED_ADD_PER_DAY = 30;
/** ขอตรวจ ≤ 20 ครั้ง/หน่วย/ชม. (S8) */
export const EMBED_CHECK_PER_HOUR = 20;
/** ขอตรวจห่างจากการตรวจครั้งล่าสุด ≥ 60 วิ (§3) */
export const EMBED_CHECK_MIN_GAP_MS = 60_000;
/** OC-1: token สุ่ม 128 บิต base64url 22 ตัว */
export const EMBED_TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
export const EMBED_META_NAME = "shark-embed-verification";
export const EMBED_TXT_LABEL = "_shark-embed";
export const EMBED_VERIFY_UA = "SharkEmbedVerify/1";
/** S1: เพดานเวลาของคำขอ HTTP (ครอบ DNS/TLS/อ่าน body) */
export const EMBED_FETCH_TIMEOUT_MS = 5_000;
/** S1 (MAJOR-1): เพดานขนาดคำตอบ 2 MB — เกิน ⇒ TOO_LARGE */
export const EMBED_MAX_BYTES = 2_097_152;
/** S1: ค้น meta เฉพาะ 256 KB แรก */
export const EMBED_SCAN_BYTES = 262_144;
/** TXT ≤ 20 ระเบียน (§4) */
export const EMBED_TXT_MAX_RECORDS = 20;
/** S2: Resolver ของ c-ares (ไม่ใช้ threadpool) — แปลงชื่อก่อนยิง / TXT */
export const EMBED_HOST_DNS_TIMEOUT_MS = 2_000;
export const EMBED_TXT_DNS_TIMEOUT_MS = 3_000;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** S4: PENDING ตรวจที่ +1 +5 +15 +60 นาที แล้วทุกชั่วโมง (นับจากเริ่ม PENDING) จนครบ 48 ชม. ⇒ FAILED */
export const EMBED_PENDING_STEPS_MIN = [1, 5, 15, 60] as const;
export const EMBED_PENDING_GIVE_UP_MS = 48 * HOUR;
/** S4: VERIFIED ตรวจซ้ำทุก 24 ชม. · พลาดจริง 3 ครั้งติด ⇒ EXPIRED */
export const EMBED_RECHECK_MS = DAY;
export const EMBED_EXPIRE_AFTER = 3;
/** OC-5: ผลชั่วคราวบน VERIFIED ครั้งที่ 1–3 ⇒ +1 ชม. ไม่นับพลาด · ครั้งที่ 4 ⇒ นับพลาด 1 ครั้ง */
export const EMBED_SOFT_RETRY_MS = HOUR;
export const EMBED_SOFT_MAX = 3;
/** S3: lease ของแถวขณะยิง · S2/MAJOR-3: ABORTED ⇒ +5 นาที */
export const EMBED_LEASE_MS = 10 * MIN;
export const EMBED_ABORT_RETRY_MS = 5 * MIN;
/** S2: ≤ 3 แถว/รอบ · ต้องเหลืองบ ≥ 11 วิก่อนเริ่มแถว (K1) · งบของงาน 12 วิ */
export const EMBED_JOB_ROWS_PER_RUN = 3;
export const EMBED_JOB_MIN_LEFT_MS = 11_000; // มติรอบ 3 K1: > แถวเลวสุด 10 วิ (TXT 3 + A/AAAA 2 + HTTP 5) + ระยะเผื่อ
export const EMBED_JOB_BUDGET_MS = 12_000;
/** K1(3): ร้านที่มีแถวถูกตรวจในช่วงนี้ถูกเลื่อนไปท้ายคิว (ความเป็นธรรมต่อร้าน) */
export const EMBED_FAIR_WINDOW_MS = 5 * MIN;
/** K1(3): PENDING รวมทั้งร้าน (ทุกหน่วย) ≤ 20 — ตอนเพิ่ม/ขอตรวจ */
export const EMBED_PENDING_PER_TENANT = 20;
/** K1(4): แถวที่ค้างนานสุดเลยกำหนดเกินนี้ ⇒ OpsEvent WARN (≤ 1 ครั้ง/ชม.) */
export const EMBED_QUEUE_LAG_WARN_MS = 30 * MIN;
export const EMBED_QUEUE_LAG_WARN_EVERY_MS = HOUR;

export type EmbedDomainStatus = "PENDING" | "VERIFIED" | "FAILED" | "EXPIRED";
export type EmbedMethod = "META" | "TXT";
/** §3 + MINOR-1 (OTHER) + MAJOR-3 (ABORTED) */
export const EMBED_VERIFY_CODES = ["META_MISSING", "TOKEN_MISMATCH", "HTTP_STATUS", "REDIRECT", "NOT_HTML", "TOO_LARGE", "TIMEOUT", "BLOCKED_ADDRESS", "DNS_FAIL", "TLS", "ABORTED", "OTHER"] as const;
export type EmbedVerifyCode = (typeof EMBED_VERIFY_CODES)[number];
export type EmbedHostCode = "INVALID_HOST" | "PLATFORM_HOST";
/** รหัสที่เก็บใน lastError ได้ (S7 · CHECK ของตาราง) */
export type EmbedStoredCode = EmbedVerifyCode | EmbedHostCode;
/** S7: จอ/VM รวมเป็น UNREACHABLE (ไม่บอกว่า resolver ของเราเห็นชื่อนั้นเป็นอะไร — MINOR-1) */
export const EMBED_UNREACHABLE_CODES: readonly string[] = ["BLOCKED_ADDRESS", "DNS_FAIL", "TLS", "TIMEOUT"];
export type EmbedVerifyResult = { ok: true; method: EmbedMethod } | { ok: false; code: EmbedVerifyCode | EmbedHostCode; transient: boolean };

// ═══════════════ รูปโดเมน (S5) ═══════════════
/** รูปเดียวกับ trips-public-core (embedDomainsOf) และ CHECK ของตาราง */
const HOST_RE = /^(?=.{1,253}$)([a-z0-9-]+\.)+[a-z]{2,}$/;
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
/** S5 + MINOR-2: TLD ภายใน/สงวน ⇒ INVALID_HOST */
const INTERNAL_TLDS: readonly string[] = ["internal", "local", "test", "localhost", "invalid", "example", "home", "lan", "corp", "intranet", "onion", "arpa"];
/** OC-7: โดเมนของแพลตฟอร์ม (และทุกโดเมนย่อย) — ที่เดียวในโค้ด · บวก host ของ APP_URL/NEXT_PUBLIC_APP_URL ที่อ่านตอนเรียก */
export const PLATFORM_DOMAINS: readonly string[] = ["shark.in.th", "vercel.app"];
/** อักขระที่แปลว่ามีพอร์ต/พาธ/คิวรี/userinfo/IPv6/percent-encoding — ปฏิเสธ ไม่ตัดทิ้งเงียบ (S5) */
const FORBIDDEN_CHARS = /[/?#@:\\%[\]]/;

function appHosts(): string[] {
  const out: string[] = [];
  for (const raw of [process.env.APP_URL, process.env.NEXT_PUBLIC_APP_URL]) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    try {
      const h = new URL(raw.trim()).hostname.toLowerCase().replace(/\.$/, "");
      if (h) out.push(h);
    } catch {
      /* ค่าเพี้ยน — ข้าม */
    }
  }
  return out;
}
const underDomain = (host: string, d: string) => host === d || host.endsWith(`.${d}`);
export function isPlatformHost(host: string): boolean {
  const h = host.toLowerCase();
  return [...PLATFORM_DOMAINS, ...appHosts()].some((d) => underDomain(h, d));
}

export type EmbedHostCheck = { ok: true; host: string } | { ok: false; code: EmbedHostCode };
/**
 * ทำ host ที่ร้านพิมพ์ให้เป็นรูปมาตรฐาน (S5): ตัดช่องว่างหัวท้าย · ตัด `https://`/`http://` · IDN ⇒ punycode (ตรงกับ Origin ที่เบราว์เซอร์ส่ง)
 * ปฏิเสธ (INVALID_HOST): พอร์ต · พาธ · คิวรี · userinfo · จุดท้าย · ช่องว่างกลาง · ไม่มีจุด · ขีดล่าง · TLD ภายใน
 * ปฏิเสธ (PLATFORM_HOST): localhost · รูป IP · โดเมนของแพลตฟอร์มและโดเมนย่อย · host ของ APP_URL
 */
export function normalizeEmbedHost(input: unknown): EmbedHostCheck {
  const bad: EmbedHostCheck = { ok: false, code: "INVALID_HOST" };
  const plat: EmbedHostCheck = { ok: false, code: "PLATFORM_HOST" };
  if (typeof input !== "string") return bad;
  let s = input.trim();
  if (!s || s.length > 300 || /\s/.test(s)) return bad;
  const low = s.slice(0, 8).toLowerCase();
  if (low.startsWith("https://")) s = s.slice(8);
  else if (low.startsWith("http://")) s = s.slice(7);
  if (!s || FORBIDDEN_CHARS.test(s) || s.endsWith(".")) return bad;
  if (s.toLowerCase() === "localhost") return plat;
  let h: string;
  try {
    h = new URL(`https://${s}`).hostname;
  } catch {
    return bad;
  }
  if (IPV4_RE.test(h)) return plat;
  if (!HOST_RE.test(h)) return bad;
  // W3.2b m4: ป้ายชื่อ DNS ขึ้นต้น/ลงท้ายด้วยขีดไม่ใช่ชื่อที่ถูกต้อง (-bad-.com)
  if (h.split(".").some((l) => l.startsWith("-") || l.endsWith("-"))) return bad;
  const tld = h.slice(h.lastIndexOf(".") + 1);
  if (INTERNAL_TLDS.includes(tld)) return bad;
  if (isPlatformHost(h)) return plat;
  return { ok: true, host: h };
}
/** S5 ตรวจซ้ำตอนงานตรวจ: host ที่เก็บไว้ต้องเป็นรูปมาตรฐานของตัวเอง — ไม่ใช่ ⇒ รหัส */
export function embedHostProblem(host: string): EmbedHostCode | null {
  const r = normalizeEmbedHost(host);
  if (!r.ok) return r.code;
  return r.host === host ? null : "INVALID_HOST";
}

// ═══════════════ token + หลักฐาน ═══════════════
export const newEmbedToken = (): string => randomBytes(16).toString("base64url");
export const embedTxtNameOf = (host: string) => `${EMBED_TXT_LABEL}.${host}`;
export const embedTxtValueOf = (token: string) => `${EMBED_META_NAME}=${token}`;
export const embedMetaTagOf = (token: string) => `<meta name="${EMBED_META_NAME}" content="${token}">`;
export type EmbedProof = { metaTag: string; txtName: string; txtValue: string };
export const embedProofOf = (host: string, token: string): EmbedProof => ({ metaTag: embedMetaTagOf(token), txtName: embedTxtNameOf(host), txtValue: embedTxtValueOf(token) });

export type EmbedVerdict = "MATCH" | "MISMATCH" | "MISSING";
/** S6 TXT: รวม chunk ของระเบียนเดียวด้วย join("") · เทียบค่าเต็มตรงตัว · ≤ 20 ระเบียน */
export function txtVerdictOf(records: unknown, token: string): EmbedVerdict {
  if (!Array.isArray(records)) return "MISSING";
  const want = embedTxtValueOf(token);
  const prefix = `${EMBED_META_NAME}=`;
  let seen = false;
  for (const rec of records.slice(0, EMBED_TXT_MAX_RECORDS)) {
    const parts = Array.isArray(rec) ? rec : [rec];
    if (!parts.every((p) => typeof p === "string")) continue;
    const v = (parts as string[]).join("");
    if (v === want) return "MATCH";
    if (v.startsWith(prefix)) seen = true;
  }
  return seen ? "MISMATCH" : "MISSING";
}

// ── ตัวหา meta (เชิงเส้น) ──
/** แท็กที่เนื้อในไม่ใช่ HTML (ข้ามไปถึงแท็กปิด) — S6: script/style/title/template/noscript/textarea (+ ชนิดเดียวกันของ HTML) */
const RAW_TEXT_TAGS: readonly string[] = ["script", "style", "title", "template", "noscript", "textarea", "xmp", "iframe", "noembed", "noframes"];
/** K4: แท็กเปิดที่อยู่ใน head ได้ — แท็กเปิดอื่น (div p img …) = head ปิดโดยนัย ⇒ หยุด (หน้าที่ไม่มี <body> ก็หยุดถูกที่) */
const HEAD_TAGS: readonly string[] = ["html", "head", "meta", "link", "title", "style", "script", "base", "noscript", "template"];
const isNameChar = (c: number) => (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 45; // a-z 0-9 -
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 12 || c === 13;
/** ตัวพิมพ์เล็กเฉพาะ A-Z (ความยาวคงเดิม ⇒ ตำแหน่งตรงกับต้นฉบับ) */
const asciiLower = (s: string) => s.replace(/[A-Z]+/g, (m) => m.toLowerCase());
/** ตำแหน่งหลัง `>` ที่ปิดแท็ก (ข้ามค่าในอัญประกาศ) — ไม่พบ ⇒ ความยาวสตริง */
function tagEndOf(lo: string, from: number): number {
  let q = 0;
  for (let i = from; i < lo.length; i++) {
    const c = lo.charCodeAt(i);
    if (q) {
      if (c === q) q = 0;
    } else if (c === 34 || c === 39) q = c;
    else if (c === 62) return i + 1;
  }
  return lo.length;
}
/** แอตทริบิวต์ของแท็กช่วง [from, end) — ชื่อตัวเล็ก · ค่าจากต้นฉบับ · ตัวแรกชนะ */
function attrsOf(src: string, lo: string, from: number, end: number): Map<string, string> {
  const out = new Map<string, string>();
  let i = from;
  const stop = lo.charCodeAt(end - 1) === 62 ? end - 1 : end;
  while (i < stop) {
    while (i < stop && (isSpace(lo.charCodeAt(i)) || lo.charCodeAt(i) === 47)) i++;
    if (i >= stop) break;
    const n0 = i;
    while (i < stop && !isSpace(lo.charCodeAt(i)) && lo.charCodeAt(i) !== 61 && lo.charCodeAt(i) !== 47) i++;
    const name = lo.slice(n0, i);
    while (i < stop && isSpace(lo.charCodeAt(i))) i++;
    let value = "";
    if (i < stop && lo.charCodeAt(i) === 61) {
      i++;
      while (i < stop && isSpace(lo.charCodeAt(i))) i++;
      const q = lo.charCodeAt(i);
      if (q === 34 || q === 39) {
        const close = lo.indexOf(lo[i]!, i + 1);
        const e = close < 0 || close > stop ? stop : close;
        value = src.slice(i + 1, e);
        i = e + 1;
      } else {
        const v0 = i;
        while (i < stop && !isSpace(lo.charCodeAt(i))) i++;
        value = src.slice(v0, i);
      }
    }
    if (name && !out.has(name)) out.set(name, value);
    if (i === n0) i++;
  }
  return out;
}
/**
 * S6 meta: เฉพาะใน `<head>` (หยุดที่ `</head>` · `<body` · แท็กเปิดที่ไม่ใช่ของ head — K4) หลังข้าม comment และแท็กเนื้อดิบ (script/style/title/template/noscript/textarea…)
 * name ไม่สนตัวพิมพ์ · content เทียบ token ตรงตัว · หลายแท็กได้ (ผ่านถ้าใดตรง) · ไม่ parse DOM ไม่รันสคริปต์
 */
export function metaVerdictOf(html: string, token: string): EmbedVerdict {
  const src = html.length > EMBED_SCAN_BYTES ? html.slice(0, EMBED_SCAN_BYTES) : html;
  const lo = asciiLower(src);
  let seen = false;
  let i = 0;
  while (i < lo.length) {
    const lt = lo.indexOf("<", i);
    if (lt < 0) break;
    if (lo.startsWith("<!--", lt)) {
      if (lo.startsWith("<!-->", lt)) {
        i = lt + 5;
        continue;
      }
      if (lo.startsWith("<!--->", lt)) {
        i = lt + 6;
        continue;
      }
      const e = lo.indexOf("-->", lt + 4);
      if (e < 0) break;
      i = e + 3;
      continue;
    }
    // K4: <!doctype …> · <! …> · <? …> (bogus comment) ⇒ ข้ามถึง > แรก
    if (lo.startsWith("<!", lt) || lo.startsWith("<?", lt)) {
      const e = lo.indexOf(">", lt + 2);
      if (e < 0) break;
      i = e + 1;
      continue;
    }
    let j = lt + 1;
    const closing = lo.charCodeAt(j) === 47;
    if (closing) j++;
    let k = j;
    while (k < lo.length && isNameChar(lo.charCodeAt(k))) k++;
    const name = lo.slice(j, k);
    if (!name || !(lo.charCodeAt(j) >= 97 && lo.charCodeAt(j) <= 122)) {
      i = lt + 1;
      continue;
    }
    const end = tagEndOf(lo, k);
    if (closing) {
      if (name === "head") break;
      i = end;
      continue;
    }
    if (name === "body" || !HEAD_TAGS.includes(name)) break;
    if (name === "meta") {
      const a = attrsOf(src, lo, k, end);
      if ((a.get("name") ?? "").trim().toLowerCase() === EMBED_META_NAME) {
        if (a.get("content") === token) return "MATCH";
        seen = true;
      }
    }
    if (RAW_TEXT_TAGS.includes(name)) {
      const c = lo.indexOf(`</${name}`, end);
      if (c < 0) break;
      i = c;
      continue;
    }
    i = end;
  }
  return seen ? "MISMATCH" : "MISSING";
}

// ═══════════════ จัดรหัสข้อผิดพลาดของการยิง (S7 · เก็บรหัสเท่านั้น) ═══════════════
const TLS_CODES: readonly string[] = [
  "EPROTO", "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "CERT_UNTRUSTED", "CERT_REVOKED", "DEPTH_ZERO_SELF_SIGNED_CERT", "SELF_SIGNED_CERT_IN_CHAIN",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY", "HOSTNAME_MISMATCH", "ERR_SSL_WRONG_VERSION_NUMBER",
];
const DNS_CODES: readonly string[] = ["ENOTFOUND", "EAI_AGAIN", "ENODATA", "ESERVFAIL", "ENOTIMP", "EREFUSED"];
const TIMEOUT_CODES: readonly string[] = ["ETIMEDOUT", "ETIMEOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"];
/** ข้อความของ pinnedFetch เมื่อคำตอบเกิน maxBytes (ตัวยิงไม่มีรหัส — webhooks/service.ts ห้ามแก้) */
const TOO_LARGE_MARK = "ใหญ่เกินกำหนด";
const chainOf = (e: unknown): Record<string, unknown>[] => {
  const out: Record<string, unknown>[] = [];
  let cur: unknown = e;
  for (let d = 0; d < 4 && typeof cur === "object" && cur !== null; d++) {
    out.push(cur as Record<string, unknown>);
    cur = (cur as { cause?: unknown }).cause;
  }
  return out;
};
/** K3: ข้อผิดพลาดของการถาม TXT ที่ "ไม่แน่ใจ" (ไม่ใช่คำตอบว่าไม่มีระเบียน) */
const TXT_DEFINITE_CODES: readonly string[] = ["ENODATA", "ENOTFOUND", "NXDOMAIN"];
export function txtErrorIsTransient(e: unknown): boolean {
  const codes = chainOf(e).map((x) => String(x.code ?? ""));
  return !codes.some((c) => TXT_DEFINITE_CODES.includes(c));
}
/** ข้อผิดพลาดของการยิง ⇒ รหัส (ไม่อ่าน/ไม่เก็บข้อความ ยกเว้นเครื่องหมายขนาดของ pinnedFetch) */
export function fetchErrorCodeOf(e: unknown): { code: EmbedVerifyCode; transient: boolean } {
  const chain = chainOf(e);
  const names = chain.map((x) => String(x.name ?? ""));
  const codes = chain.map((x) => String(x.code ?? ""));
  if (codes.includes("EPRIVATETARGET")) return { code: "BLOCKED_ADDRESS", transient: false };
  if (codes.some((c) => c.startsWith("ERR_TLS_") || c.startsWith("ERR_SSL_") || TLS_CODES.includes(c))) return { code: "TLS", transient: false };
  if (names.includes("TimeoutError") || codes.some((c) => TIMEOUT_CODES.includes(c))) return { code: "TIMEOUT", transient: true };
  if (codes.some((c) => DNS_CODES.includes(c))) return { code: "DNS_FAIL", transient: true };
  if (chain.some((x) => typeof x.message === "string" && x.message.includes(TOO_LARGE_MARK))) return { code: "TOO_LARGE", transient: false };
  if (names.includes("AbortError")) return { code: "TIMEOUT", transient: true };
  return { code: "OTHER", transient: true };
}

// ═══════════════ ตารางเวลาของงานตรวจ (S4 · OC-5) ═══════════════
/** เวลาตรวจถัดไปของ PENDING (นับจาก start) · ครบ 48 ชม. ⇒ null (= FAILED) */
export function pendingNextAt(start: Date, now: Date): Date | null {
  const el = now.getTime() - start.getTime();
  if (el >= EMBED_PENDING_GIVE_UP_MS) return null;
  for (const m of EMBED_PENDING_STEPS_MIN) if (m * MIN > el) return new Date(start.getTime() + m * MIN);
  const h = Math.floor(el / HOUR) + 1;
  return new Date(start.getTime() + Math.min(h * HOUR, EMBED_PENDING_GIVE_UP_MS));
}

export type EmbedCheckRow = {
  status: "PENDING" | "VERIFIED";
  failStreak: number;
  softFails: number;
  pendingSince: Date | null;
  createdAt: Date;
  verifiedAt: Date | null;
  method: string | null;
  /** K1(2): ABORTED ครั้งก่อน + ABORTED อีก ⇒ ถือเป็น TIMEOUT */
  lastError?: string | null;
};
export type EmbedRowPatch = {
  status: EmbedDomainStatus;
  method: EmbedMethod | null;
  verifiedAt: Date | null;
  lastCheckedAt: Date;
  nextCheckAt: Date | null;
  failStreak: number;
  softFails: number;
  pendingSince: Date | null;
  lastError: EmbedStoredCode | null;
};
export type EmbedNextState = { kind: "defer"; nextCheckAt: Date; lastError: "ABORTED" } | { kind: "write"; patch: EmbedRowPatch; event: "verified" | "expired" | "failed" | null };

/**
 * ผลตรวจหนึ่งแถว ⇒ สถานะถัดไป (S4 · OC-5 · มติรอบ 2)
 *  ABORTED (เราตัดเอง) ⇒ เลื่อน +5 นาที + lastError ABORTED (สถานะ/ตัวนับไม่แตะ) · ABORTED ติดกันครั้งที่ 2 ⇒ TIMEOUT (K1)
 *  ผ่าน ⇒ VERIFIED · failStreak/softFails 0 · ถัดไป +24 ชม. (verifiedAt = ครั้งแรกที่ผ่านของรอบนี้)
 *  PENDING ไม่ผ่าน ⇒ ตารางถอยห่างจาก pendingSince (null ⇒ createdAt) · ครบ 48 ชม. ⇒ FAILED
 *  VERIFIED ผลชั่วคราว (TIMEOUT · DNS_FAIL · 5xx · OTHER) ครั้งที่ 1–3 ⇒ +1 ชม. · ครั้งที่ 4 ⇒ นับพลาด · TLS/BLOCKED_ADDRESS/อื่น ⇒ พลาดจริงทันที
 *  VERIFIED พลาดครบ 3 ⇒ EXPIRED (ไม่ฟื้นเอง · เก็บ verifiedAt/method เดิมเป็นประวัติ)
 *  host ไม่ผ่านรูปตอนตรวจ (INVALID_HOST/PLATFORM_HOST) ⇒ PENDING → FAILED · VERIFIED → EXPIRED ทันที
 */
export function embedNextStateOf(row: EmbedCheckRow, r: EmbedVerifyResult, now: Date): EmbedNextState {
  const t = now.getTime();
  if (!r.ok && r.code === "ABORTED") {
    // K1(2): ABORTED ติดกัน 2 ครั้ง ⇒ TIMEOUT (ผลชั่วคราว เดินวงจรปกติ) — กันแถวที่ทำให้งานถูกตัดทุกครั้งวนอยู่ในคิวตลอดไป
    if (row.lastError !== "ABORTED") return { kind: "defer", nextCheckAt: new Date(t + EMBED_ABORT_RETRY_MS), lastError: "ABORTED" };
    r = { ok: false, code: "TIMEOUT", transient: true };
  }
  const method: EmbedMethod | null = row.method === "META" || row.method === "TXT" ? row.method : null;
  if (r.ok) {
    return {
      kind: "write",
      event: row.status === "PENDING" ? "verified" : null,
      patch: { status: "VERIFIED", method: r.method, verifiedAt: row.status === "VERIFIED" && row.verifiedAt ? row.verifiedAt : now, lastCheckedAt: now, nextCheckAt: new Date(t + EMBED_RECHECK_MS), failStreak: 0, softFails: 0, pendingSince: null, lastError: null },
    };
  }
  const hostBad = r.code === "INVALID_HOST" || r.code === "PLATFORM_HOST";
  if (row.status === "PENDING") {
    const start = row.pendingSince ?? row.createdAt;
    const next = hostBad ? null : pendingNextAt(start, now);
    return {
      kind: "write",
      event: next === null ? "failed" : null,
      patch: { status: next === null ? "FAILED" : "PENDING", method: null, verifiedAt: null, lastCheckedAt: now, nextCheckAt: next, failStreak: 0, softFails: 0, pendingSince: next === null ? null : start, lastError: r.code },
    };
  }
  let failStreak = row.failStreak;
  let softFails = row.softFails;
  let next: Date | null;
  if (!hostBad && r.transient && softFails + 1 <= EMBED_SOFT_MAX) {
    softFails += 1;
    next = new Date(t + EMBED_SOFT_RETRY_MS);
  } else {
    failStreak = hostBad ? Math.max(failStreak, EMBED_EXPIRE_AFTER) : failStreak + 1;
    softFails = 0;
    next = new Date(t + EMBED_RECHECK_MS);
  }
  const expired = failStreak >= EMBED_EXPIRE_AFTER;
  return {
    kind: "write",
    event: expired ? "expired" : null,
    patch: {
      status: expired ? "EXPIRED" : "VERIFIED",
      method: method ?? "TXT",
      verifiedAt: row.verifiedAt ?? now,
      lastCheckedAt: now,
      nextCheckAt: expired ? null : next,
      failStreak,
      softFails,
      pendingSince: null,
      lastError: r.code,
    },
  };
}

// ═══════════════ VM ═══════════════
/** S7: รหัสที่จอเห็น — กลุ่มเครือข่ายรวมเป็น UNREACHABLE */
export const embedErrorForScreen = (code: string | null): string | null => (code === null ? null : EMBED_UNREACHABLE_CODES.includes(code) ? "UNREACHABLE" : code);
/** ช่องของตัวนับ "เปิดดู" (OC-8 · ลำดับนี้เสมอ · ช่องที่ไม่มีแถว = 0) */
export const CHANNEL_VIEW_KEYS = ["WEB", "EMBED", "LIFF", "AGENT_LINK"] as const;
export type ChannelViewKey = (typeof CHANNEL_VIEW_KEYS)[number];
export const CHANNEL_VIEW_DEFAULT_DAYS = 30;
export const CHANNEL_VIEW_MAX_DAYS = 92;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
/** YYYY-MM-DD ที่มีจริงตามปฏิทิน ⇒ ms (UTC เที่ยงคืน) · ไม่ใช่ ⇒ null */
export function ymdMs(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = YMD_RE.exec(v);
  if (!m) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return new Date(ms).toISOString().slice(0, 10) === v ? ms : null;
}
export const ymdOfMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export type ViewRange = { ok: true; from: string; to: string } | { ok: false; code: "INVALID_INPUT" | "RANGE_TOO_LARGE" };
/** ช่วงวันของตัวนับ: ไม่ส่ง ⇒ 30 วันล่าสุดถึง today (วันของร้าน) · ส่งข้างเดียวได้ · ≤ 92 วัน (รวมสองปลาย) */
export function channelViewRangeOf(input: { from?: unknown; to?: unknown }, today: string): ViewRange {
  const has = (v: unknown) => v !== undefined && v !== null && v !== "";
  const toMs = has(input.to) ? ymdMs(input.to) : ymdMs(today);
  if (toMs === null) return { ok: false, code: "INVALID_INPUT" };
  const fromMs = has(input.from) ? ymdMs(input.from) : toMs - (CHANNEL_VIEW_DEFAULT_DAYS - 1) * DAY;
  if (fromMs === null || fromMs > toMs) return { ok: false, code: "INVALID_INPUT" };
  if ((toMs - fromMs) / DAY + 1 > CHANNEL_VIEW_MAX_DAYS) return { ok: false, code: "RANGE_TOO_LARGE" };
  return { ok: true, from: ymdOfMs(fromMs), to: ymdOfMs(toMs) };
}

// ═══════════════ ข้อความ (รหัส ⇒ ไทย) ═══════════════
export const EMBED_MSG: Record<string, string> = {
  INVALID_HOST: "ชื่อโดเมนยังไม่ถูกรูป — ใส่เฉพาะชื่อโดเมน เช่น shop.com (ไม่มีพอร์ต พาธ หรือจุดท้าย)",
  PLATFORM_HOST: "ใช้โดเมนของระบบหรือที่อยู่ภายในไม่ได้ — ใส่โดเมนเว็บของร้านเอง",
  CAP_REACHED: `เพิ่มโดเมนได้ไม่เกิน ${EMBED_DOMAIN_CAP} รายการต่อหน่วย — ลบโดเมนที่เลิกใช้ก่อน`,
  TOO_SOON: "เพิ่งตรวจหรือทำรายการนี้บ่อยเกินไป — รอสักครู่แล้วลองอีกครั้ง",
  NOT_FOUND: "ไม่พบโดเมนนี้ในหน่วยที่เลือก",
  RANGE_TOO_LARGE: `เลือกช่วงวันได้ไม่เกิน ${CHANNEL_VIEW_MAX_DAYS} วัน`,
};
