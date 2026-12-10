// ─────────────────────────────────────────────────────────────
// platform/agent-web.ts — ชั้นเว็บของการยืนยันตัวตนพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a)
//   ใบสั่ง ledger/trips-briefs/A1.2b.md §2–§4 + มติผู้คุมรอบ 1 (S1–S4 · m1–m12) + มติ 10 ธ.ค. (OC-1…OC-9)
//   สัญญาชื่อ SN-1 ที่หัว scripts/qc-trips-a1.2b.mts
//
// 🔴 ไฟล์เดียวของพื้นที่เอเจนซี่ที่ใช้ cookies()/headers() และตั้ง/ลบคุกกี้ของเอเจนซี่ (fitness F-AG5)
// 🔴 ไม่มี "use server"/"use client" · import ได้จาก src/app/agent/** เท่านั้น · ไม่แตะคุกกี้พนักงาน (F-AG2 แทน server-only · OC-6)
// 🔴 ด่านด้วยโครง (S1): หน้า/แอ็กชัน/route ใต้ /agent ผ่าน agentPage · agentAction · agentPublicAction · agentRoute เท่านั้น (F-AG6)
//    ลำดับทุกตัวห่อ: แพลตฟอร์มพร้อม (S3) → Host (+ x-forwarded-host) = host ของ APP_URL → (แอ็กชัน/route ที่เขียน) Origin = origin แพลตฟอร์ม
//    → ค่อยอ่านคุกกี้ · ไม่ผ่าน ⇒ ไม่อ่าน/ไม่ตั้งคุกกี้ ไม่เรียกฟังก์ชันของผู้ใช้
// 🔴 โทเค็นเซสชันดิบอยู่ในฟิลด์ #private ของ AgentReq เท่านั้น (S2) · ไม่ log · ไม่อยู่ในผลที่ส่งกลับ · ใช้ผ่าน withAgentToken
// 🔴 meta = { clientKey, ip, userAgent } เท่านั้น (§2.4) · clientKey = "d:" + แฮชของคุกกี้เครื่องเสมอ (m1 · ไม่มีถังร่วม)
// 🔴 ไม่แคชข้ามคำขอ: session/scope อ่านสดจากบริการทุกครั้ง (§2.9)
// ─────────────────────────────────────────────────────────────
import { randomBytes } from "node:crypto";
import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { env, secureCookies } from "@/lib/env";
import { agentAuthHash } from "@/lib/modules/agency/tokens";
import {
  agentCookieName,
  agentScope,
  logoutAgentSession,
  logoutAllAgentSessions,
  myAgentAccounts,
  resolveAgentSession,
  type AgentAuthMeta,
} from "@/lib/platform/agent-auth";

// ═══════════════ ค่าคงที่ ═══════════════
/** ชื่อโฟลเดอร์คงที่ทุกตัวใต้ src/app/agent/ (m12 · OC-4) — ร้านที่ slug ชนคำเหล่านี้เข้าพอร์ทัลไม่ได้ (OQ-B5) · fitness F-AG10 อ่านรายการนี้จากข้อความไฟล์ */
export const AGENT_RESERVED_SEGMENTS: readonly string[] = ["join", "login", "logout", "me"];

const SESSION_TOKEN_RE = /^ag_[A-Za-z0-9_-]{43}$/;
const DEVICE_ID_RE = /^[A-Za-z0-9_-]{43}$/;
const DEVICE_MAX_AGE_SEC = 31_536_000; // 1 ปี (OC-8)
const NEXT_MAX = 512;
const SHOP_SLUG_MAX = 80;
const ROUTE_BODY_MAX = 4096;
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type AgentWebFail = { ok: false; code: "WRONG_HOST" | "UNAVAILABLE" | "FORBIDDEN"; reason?: string };
const WRONG_HOST: AgentWebFail = { ok: false, code: "WRONG_HOST" };
const UNAVAILABLE: AgentWebFail = { ok: false, code: "UNAVAILABLE" };
const NO_SESSION: AgentWebFail = { ok: false, code: "FORBIDDEN", reason: "SESSION" };
const fail = (f: AgentWebFail): AgentWebFail => ({ ...f });

/** secureCookies ? "__Host-shark_agent_dev" : "shark_agent_dev" (m1) */
export function agentDeviceCookieName(): string {
  return secureCookies ? "__Host-shark_agent_dev" : "shark_agent_dev";
}

// ═══════════════ แพลตฟอร์ม · Host · Origin (S1 · S3) ═══════════════
const IPV4_RE = /^\d{1,3}(\.\d{1,3}){3}$/;
/**
 * origin ของแพลตฟอร์มจาก env.APP_URL · production: ต้องเป็น https และไม่ใช่ localhost / IP / *.vercel.app / ชื่อไม่มีจุด ⇒ ไม่งั้น null (fail closed — S3)
 * ไม่ฝังชื่อโดเมนแพลตฟอร์ม (อ่าน env เสมอ)
 */
export function agentPlatformOrigin(): string | null {
  let u: URL;
  try {
    u = new URL(env.APP_URL);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password) return null;
  if (env.APP_ENV === "production") {
    const h = u.hostname.toLowerCase();
    if (u.protocol !== "https:") return null;
    if (h === "localhost" || h.endsWith(".localhost") || IPV4_RE.test(h) || h.startsWith("[") || h.endsWith(".vercel.app") || !h.includes(".")) return null;
  }
  return u.origin;
}
const hostOfOrigin = (origin: string): string => new URL(origin).host.toLowerCase();
const firstOf = (v: string | null): string => (v ?? "").split(",")[0]?.trim() ?? "";

async function hostMatches(origin: string): Promise<boolean> {
  const h = await headers();
  const want = hostOfOrigin(origin);
  const host = firstOf(h.get("host")).toLowerCase();
  if (!host || host !== want) return false;
  const xfh = h.get("x-forwarded-host");
  if (xfh !== null && firstOf(xfh).toLowerCase() !== want) return false;
  return true;
}
/** หัว host และค่าแรกของ x-forwarded-host (ถ้ามี) ตัวเล็ก = host ของ APP_URL (รวมพอร์ต) · แพลตฟอร์มไม่พร้อม ⇒ false */
export async function agentHostOk(): Promise<boolean> {
  const origin = agentPlatformOrigin();
  return origin !== null && (await hostMatches(origin));
}
/** Origin ของคำขอ = origin แพลตฟอร์มตรงตัว (ไม่มี / "null" / ต่าง ⇒ false) */
const originMatches = (raw: string | null, origin: string): boolean => typeof raw === "string" && raw.trim().toLowerCase() === origin.toLowerCase();

// ═══════════════ meta · clientKey (§2.3 · §2.4 · m1) ═══════════════
function clientIp(h: Headers): string {
  for (const k of ["x-real-ip", "x-vercel-forwarded-for", "x-forwarded-for"]) {
    const v = firstOf(h.get(k));
    if (v) return v;
  }
  return "";
}
/**
 * meta สำหรับบริการ agent-auth: คีย์ clientKey · ip · userAgent เท่านั้น (ไม่มีค่าอื่นจากคำขอ) ·
 * clientKey = "d:" + agentAuthHash("rate", deviceId) · คุกกี้เครื่องไม่มี/ผิดรูป ⇒ สุ่มใหม่ + ตั้งคุกกี้ (เรียกได้ใน action/route เท่านั้น)
 * ไม่มี IP ⇒ ip = "" (บริการตอบ RATE_LIMITED NO_CLIENT — ไม่มีถังร่วม)
 */
export async function agentWebMeta(): Promise<AgentAuthMeta> {
  return metaOf(true);
}
/** persist=false (route GET): คุกกี้เครื่องไม่มี ⇒ ใช้ค่าสุ่มชั่วคราวโดยไม่ตั้งคุกกี้ (GET ไม่เปลี่ยนอะไร) */
async function metaOf(persist: boolean): Promise<AgentAuthMeta> {
  const jar = await cookies();
  const h = await headers();
  const name = agentDeviceCookieName();
  let deviceId = jar.get(name)?.value ?? "";
  if (!DEVICE_ID_RE.test(deviceId)) {
    deviceId = randomBytes(32).toString("base64url");
    if (persist) jar.set(name, deviceId, { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/", maxAge: DEVICE_MAX_AGE_SEC });
  }
  return { clientKey: `d:${agentAuthHash("rate", deviceId)}`, ip: clientIp(h), userAgent: (h.get("user-agent") ?? "").slice(0, 512) };
}

// ═══════════════ ?next= (m3) ═══════════════
const BAD_CHARS = /[\u0000-\u001f\u007f\\]/;
/**
 * ปลายทางหลังเข้าสู่ระบบ: path ภายในพอร์ทัลเท่านั้น · ≤512 · ไม่มีอักขระควบคุม/"\" (ทั้งดิบและหลังถอดรหัส %) ·
 * origin = แพลตฟอร์ม · pathname ^/agent(/|$) ที่ไม่ใช่ /agent/login(/…) · คืน pathname+search (ทิ้ง hash) · อื่นทั้งหมด ⇒ "/agent"
 */
export function safeNext(raw: unknown): string {
  const FALLBACK = "/agent";
  if (typeof raw !== "string" || raw.length === 0 || raw.length > NEXT_MAX || BAD_CHARS.test(raw)) return FALLBACK;
  const origin = agentPlatformOrigin();
  if (!origin) return FALLBACK;
  let u: URL;
  try {
    u = new URL(raw, `${origin}/`);
  } catch {
    return FALLBACK;
  }
  if (u.origin !== origin) return FALLBACK;
  const out = `${u.pathname}${u.search}`;
  if (out.length > NEXT_MAX || !/^\/agent(\/|$)/.test(u.pathname)) return FALLBACK;
  // ถอด % ซ้ำจนนิ่ง (กัน %25 ซ้อน) แล้วตรวจทุกชั้น: อักขระควบคุม · "\" · "//" · dot-segment · กลับไป login/logout (r1 · NX-3)
  let layer = out;
  let path = u.pathname;
  for (let i = 0; i < 4; i++) {
    if (BAD_CHARS.test(layer) || layer.includes("//") || /(^|\/)\.\.?(\/|\?|$)/.test(path)) return FALLBACK;
    if (/^\/agent\/(login|logout)(\/|\?|$)/.test(path) || !/^\/agent(\/|\?|$)/.test(path)) return FALLBACK;
    let next: string, nextPath: string;
    try {
      next = decodeURIComponent(layer);
      nextPath = decodeURIComponent(path);
    } catch {
      return FALLBACK;
    }
    if (next === layer && nextPath === path) break;
    if (i === 3) return FALLBACK; // ซ้อนลึกเกิน ⇒ ไม่เสี่ยง
    layer = next;
    path = nextPath;
  }
  return out;
}

// ═══════════════ คำขอที่มีเซสชัน (S2) ═══════════════
export type AgentMe = { displayName: string; role: string; identity: { publicCode: string; displayName: string } };
let tokenOfReq: (r: AgentReq) => string;
/** เซสชันของคำขอนี้ (อ่านสดต่อคำขอ) — โทเค็นดิบอยู่ในฟิลด์ #private เท่านั้น · me ไม่มี id ภายใน */
export class AgentReq {
  readonly #token: string;
  readonly me: AgentMe;
  constructor(token: string, me: AgentMe) {
    this.#token = token;
    this.me = me;
    Object.freeze(this);
  }
  static {
    tokenOfReq = (r: AgentReq): string => {
      if (!(r instanceof AgentReq)) throw new Error("AgentReq ไม่ถูกต้อง");
      return r.#token;
    };
  }
  toJSON(): { me: AgentMe } {
    return { me: this.me };
  }
}
/** ใช้โทเค็นของคำขอกับบริการ agent-auth (ฟังก์ชันที่รับ token) — โทเค็นไม่ออกนอกฟังก์ชันที่ส่งเข้ามา */
export async function withAgentToken<T>(req: AgentReq, fn: (token: string) => Promise<T>): Promise<T> {
  return fn(tokenOfReq(req));
}

/** คุกกี้ session รูปถูก (ag_ + 43) — อื่น ⇒ null (ไม่แฮช/ไม่แตะฐาน) · ภายในไฟล์นี้เท่านั้น */
async function readAgentToken(): Promise<string | null> {
  const v = (await cookies()).get(agentCookieName())?.value;
  return typeof v === "string" && SESSION_TOKEN_RE.test(v) ? v : null;
}
async function loadReq(): Promise<AgentReq | null> {
  const token = await readAgentToken();
  if (!token) return null;
  const s = await resolveAgentSession(token);
  if (!s) return null;
  return new AgentReq(token, { displayName: s.displayName, role: s.role, identity: { publicCode: s.identity.publicCode, displayName: s.identity.displayName } });
}

/** ด่าน Host ของหน้า (ซ้ำกับ agentPage โดยตั้งใจ — r1 ข้อ 2): ไม่พร้อม ⇒ โยน (OC-2) · host ผิด ⇒ 307 ไป <origin>/agent ก่อนอ่านคุกกี้ (OC-3) */
async function pageHostGate(): Promise<void> {
  const origin = agentPlatformOrigin();
  if (!origin) throw new Error("AGENT_PLATFORM_UNAVAILABLE");
  if (!(await hostMatches(origin))) redirect(`${origin}/agent`);
}
/** ต้องมีเซสชัน — ไม่มี/ไม่ผ่าน ⇒ redirect /agent/login (307 ในหน้า) · ไม่ตั้ง/ลบคุกกี้ (หน้า GET ทำไม่ได้) */
export async function requireAgent(opts?: { next?: string }): Promise<AgentReq> {
  await pageHostGate();
  const req = await loadReq();
  if (!req) {
    const n = opts?.next === undefined ? "/agent" : safeNext(opts.next);
    redirect(n === "/agent" ? "/agent/login" : `/agent/login?next=${encodeURIComponent(n)}`);
  }
  return req;
}

/**
 * ต้องมีบัญชี ACTIVE ที่ร้านนี้ (agentScope อ่านสดทุกครั้ง) — ไม่ผ่านทุกกรณี (ไม่มีบัญชี/PENDING/ระงับ/ร้านไม่มี/ตัวพิมพ์ต่าง) ⇒ notFound() เดียวกัน ·
 * ผลไม่มี id ภายใน (scope ใช้แสดงผลเท่านั้น ไม่ใช่ตัดสินสิทธิ์ — บริการพอร์ทัลรับ token + shopSlug) · ไม่เขียนฐาน (ไม่เรียก selectAgentAccount · m6)
 */
export async function requireAgentShop(shopSlug: string): Promise<{ req: AgentReq; shop: { slug: string; name: string }; scope: { role: string } }> {
  const req = await requireAgent();
  if (typeof shopSlug !== "string" || shopSlug.length === 0 || shopSlug.length > SHOP_SLUG_MAX) notFound();
  const scope = await withAgentToken(req, (t) => agentScope(t, { shopSlug }));
  if (!scope) notFound();
  const mine = await withAgentToken(req, (t) => myAgentAccounts(t));
  const item = mine.ok ? mine.items.find((i) => i.shopSlug === shopSlug && i.status === "ACTIVE") : undefined;
  if (!item) notFound();
  return { req, shop: { slug: item.shopSlug, name: item.shopName }, scope: { role: scope.role } };
}

// ═══════════════ คุกกี้ session (§2.2 — ตั้ง/ลบที่นี่ที่เดียว · action/route เท่านั้น) ═══════════════
/**
 * หลังยืนยันรหัสสำเร็จ: หมุน — ถ้ามีคุกกี้ session เดิม ⇒ logoutAgentSession(เดิม) ก่อน · แล้วตั้งคุกกี้ใหม่ Expires = expiresAt ของบริการ
 * (Path=/ · HttpOnly · SameSite=Lax · Secure ตาม secureCookies · ไม่มี Domain)
 */
export async function setAgentSession(token: string, expiresAt: string | Date): Promise<void> {
  if (!SESSION_TOKEN_RE.test(token)) throw new Error("โทเค็นเซสชันผิดรูป");
  const exp = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  if (Number.isNaN(exp.getTime())) throw new Error("expiresAt ผิดรูป");
  const old = await readAgentToken();
  if (old && old !== token) await logoutAgentSession(old);
  const jar = await cookies();
  jar.set(agentCookieName(), token, { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/", expires: exp });
}
/**
 * ออกจากระบบ: "this" = เพิกถอน session ของคุกกี้ · "all" = ทุก session ของผู้ใช้ · ลบคุกกี้เสมอ (ค่าว่าง + หมดอายุ · Path=/ · Secure ตาม secureCookies
 * — ไม่ใส่ Secure เบราว์เซอร์ทิ้งการลบคุกกี้ __Host-) · ไม่แตะคุกกี้พนักงาน · ไม่ลบคุกกี้เครื่อง (OC-8)
 */
export async function clearAgentSession(mode: "this" | "all" = "this"): Promise<{ ok: true } | { ok: false; code: string; reason?: string }> {
  const token = await readAgentToken();
  let out: { ok: true } | { ok: false; code: string; reason?: string } = { ok: true };
  if (token) {
    if (mode === "all") {
      const r = await logoutAllAgentSessions(token);
      if (!r.ok) {
        await logoutAgentSession(token);
        out = r.reason === undefined ? { ok: false, code: r.code } : { ok: false, code: r.code, reason: r.reason };
      }
    } else {
      await logoutAgentSession(token);
    }
  } else if (mode === "all") {
    out = { ...NO_SESSION };
  }
  const jar = await cookies();
  jar.set(agentCookieName(), "", { httpOnly: true, secure: secureCookies, sameSite: "lax", path: "/", expires: new Date(0), maxAge: 0 });
  return out;
}

// ═══════════════ ตัวห่อ (S1) ═══════════════
type PageParams = Promise<Record<string, string | string[] | undefined>>;
type PageProps = { params: PageParams; searchParams: PageParams };
type PageArgs<Q> = { req: Q; params: PageParams; searchParams: PageParams };

/**
 * หน้าใต้ /agent: แพลตฟอร์มไม่พร้อม ⇒ โยน error (OC-2) · host ผิด ⇒ redirect 307 ไป <origin แพลตฟอร์ม>/agent ก่อนอ่านคุกกี้ (OC-3) ·
 * ไม่ public + ไม่มีเซสชัน ⇒ redirect /agent/login · public ⇒ req = null ได้ · หน้าไดนามิกเสมอ (อ่าน headers/cookies)
 */
export function agentPage(fn: (a: PageArgs<AgentReq>) => ReactNode | Promise<ReactNode>, opts?: { public?: false }): (props: PageProps) => Promise<ReactNode>;
export function agentPage(fn: (a: PageArgs<AgentReq | null>) => ReactNode | Promise<ReactNode>, opts: { public: true }): (props: PageProps) => Promise<ReactNode>;
export function agentPage(fn: (a: PageArgs<AgentReq>) => ReactNode | Promise<ReactNode>, opts?: { public?: boolean }): (props: PageProps) => Promise<ReactNode> {
  const isPublic = opts?.public === true;
  // ไม่ public ⇒ req ไม่เคยเป็น null (requireAgent redirect ก่อน) · public ⇒ ลายเซ็นที่สองรับ null อยู่แล้ว
  const render = fn as (a: PageArgs<AgentReq | null>) => ReactNode | Promise<ReactNode>;
  return async function AgentPage(props: PageProps): Promise<ReactNode> {
    await pageHostGate();
    const req = isPublic ? await loadReq() : await requireAgent();
    return render({ req, params: props.params, searchParams: props.searchParams });
  };
}

/** ด่านร่วมของ server action: พร้อม → host → Origin (ต้องมีและตรง) · ยังไม่แตะคุกกี้ */
async function actionGate(): Promise<AgentWebFail | null> {
  const origin = agentPlatformOrigin();
  if (!origin) return fail(UNAVAILABLE);
  if (!(await hostMatches(origin))) return fail(WRONG_HOST);
  if (!originMatches((await headers()).get("origin"), origin)) return fail(WRONG_HOST);
  return null;
}
/** server action ที่ต้องมีเซสชัน — ไม่มี ⇒ { ok:false, code:"FORBIDDEN", reason:"SESSION" } ไม่เรียก fn (OC-1) */
export function agentAction<R>(fn: (req: AgentReq, input: unknown) => Promise<R>): (input?: unknown) => Promise<R | AgentWebFail> {
  return async (input?: unknown): Promise<R | AgentWebFail> => {
    const g = await actionGate();
    if (g) return g;
    const req = await loadReq();
    if (!req) return fail(NO_SESSION);
    return fn(req, input);
  };
}
/** server action สาธารณะ (ก่อนเข้าสู่ระบบ) — ได้ meta (ตั้งคุกกี้เครื่องถ้าไม่มี) + req ถ้ามีเซสชัน */
export function agentPublicAction<R>(fn: (ctx: { meta: AgentAuthMeta; req: AgentReq | null }, input: unknown) => Promise<R>): (input?: unknown) => Promise<R | AgentWebFail> {
  return async (input?: unknown): Promise<R | AgentWebFail> => {
    const g = await actionGate();
    if (g) return g;
    const meta = await agentWebMeta();
    const req = await loadReq();
    return fn({ meta, req }, input);
  };
}

const noStore = (body: unknown, status: number): Response =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const isJsonType = (ct: string | null): boolean => (ct ?? "").split(";")[0]?.trim().toLowerCase() === "application/json";
/**
 * route handler ใต้ /agent: ไม่พร้อม ⇒ 503 (ไม่มี Location) · host ผิด ⇒ 403 · เมธอดที่เขียน: Origin ต้องตรง (ไม่งั้น 403) + content-type application/json (ไม่งั้น 415) ·
 * ทุกคำตอบมี Cache-Control: no-store · ก่อนผ่านด่านไม่อ่านคุกกี้
 */
export function agentRoute(fn: (req: Request, ctx: { agent: AgentReq | null; meta: AgentAuthMeta }) => Promise<Response>): (req: Request, ctx?: unknown) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    const origin = agentPlatformOrigin();
    if (!origin) return noStore({ ok: false, code: "UNAVAILABLE" }, 503);
    if (!(await hostMatches(origin))) return noStore({ ok: false, code: "WRONG_HOST" }, 403);
    if (WRITE_METHODS.has(req.method.toUpperCase())) {
      if (!originMatches(req.headers.get("origin"), origin)) return noStore({ ok: false, code: "WRONG_HOST" }, 403);
      if (!isJsonType(req.headers.get("content-type"))) return noStore({ ok: false, code: "UNSUPPORTED_MEDIA_TYPE" }, 415);
      const len = Number(req.headers.get("content-length") ?? "0");
      if (Number.isFinite(len) && len > ROUTE_BODY_MAX) return noStore({ ok: false, code: "TOO_LARGE" }, 413);
    }
    const meta = await metaOf(WRITE_METHODS.has(req.method.toUpperCase()));
    const agent = await loadReq();
    const res = await fn(req, { agent, meta });
    const out = new Response(res.body, { status: res.status, statusText: res.statusText, headers: new Headers(res.headers) });
    out.headers.set("cache-control", "no-store");
    return out;
  };
}

/**
 * อ่าน body JSON ของ route แบบ stream (r1 ข้อ 5): เกิน 4 KB ⇒ หยุดอ่านทันที + { status: 413 } (ไม่พึ่ง content-length · chunked ก็หยุด) ·
 * ผิดรูป/ไม่ใช่ object ⇒ { status: 400 } · body ว่าง ⇒ {}
 */
export async function agentRouteJson(req: Request): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; status: 400 | 413 }> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (req.body) {
    const reader = req.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > ROUTE_BODY_MAX) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413 };
        }
        chunks.push(value);
      }
    } catch {
      return { ok: false, status: 400 };
    }
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
    const v: unknown = text.trim() === "" ? {} : JSON.parse(text);
    return v !== null && typeof v === "object" && !Array.isArray(v) ? { ok: true, body: v as Record<string, unknown> } : { ok: false, status: 400 };
  } catch {
    return { ok: false, status: 400 };
  }
}
