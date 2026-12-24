// clients.ts — ลูกข่าย OAuth ของ Leka MCP: ลงทะเบียนเอง (DCR · RFC 7591) + เอกสารเมทาดาทาของลูกข่าย (CIMD · draft-ietf-oauth-client-id-metadata-document)
//
//   ลูกข่ายทุกตัวเป็น public client (token_endpoint_auth_method = "none") — ความปลอดภัยของการแลกรหัสมาจาก PKCE S256 ที่บังคับ
//   DCR: เพดานต่อ IP (นาที/วัน) · ทั้งระบบเกินระดับกดดัน = ต่อ IP แคบลง (A4 · ไม่มีเพดานแข็งทั้งระบบ) · ลูกข่ายที่ไม่เคยใช้เกิน 7 วันถูกลบ (ล้างแบบฉวยโอกาสตอนมีการลงทะเบียนใหม่)
//   CIMD: client_id = URL https ที่มี path · ดึงผ่านตัวส่งออกกัน SSRF ของแพลตฟอร์ม (webhooks/service.ts — ตรวจ IP หลังแปลงชื่อ ·
//         ตรึง IP ตอนต่อ · ไม่ตาม redirect · จำกัดเวลา/ขนาด) · เอกสารต้องมี client_id ตรงกับ URL ทุกตัวอักษร · แคชตาม max-age (5 นาที–24 ชม.)
//   🔴 ชื่อ (client_name) เป็นคำที่ลูกข่าย "อ้างเอง" — หน้าความยินยอมตัดสินว่ารู้จักหรือไม่จากโฮสต์ของ redirect / client_id ของ CIMD เท่านั้น
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import type { WebhookDeps } from "@/lib/webhooks/service";
import { logOps } from "@/lib/core/ops";
import { CIMD_CACHE_MS, CIMD_MIN_CACHE_MS, DCR_CLIENT_PREFIX, DCR_UNUSED_TTL_MS, KNOWN_CALLBACKS, KNOWN_CALLBACK_PATTERNS, KNOWN_CIMD_CLIENTS, LIMITS, type KnownVendor } from "./config";
import { isLoopbackRedirect, redirectHostOf, redirectUriProblem } from "./redirect";

export type OAuthClient = {
  clientId: string;
  kind: "dcr" | "cimd";
  name: string;
  redirectUris: string[];
};

export type ClientDeps = WebhookDeps;

/** ข้อผิดพลาดของการลงทะเบียน (RFC 7591 §3.2.2) */
export type RegisterError = { error: "invalid_redirect_uri" | "invalid_client_metadata"; error_description: string };

const cleanName = (v: unknown): string =>
  String(typeof v === "string" ? v : "")
    .replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, LIMITS.nameMax);

export const ipKey = (ip: string | null | undefined) => createHash("sha256").update(`oauth-ip|${ip ?? "?"}`).digest("hex").slice(0, 32);

/** ตรวจเมทาดาทาของลูกข่าย (ใช้ทั้ง DCR และ CIMD) → ค่าที่สะอาด หรือข้อผิดพลาด */
export function validateClientMetadata(m: Record<string, unknown>): { ok: true; name: string; redirectUris: string[]; snapshot: Record<string, unknown> } | { ok: false; err: RegisterError } {
  const uris = m.redirect_uris;
  if (!Array.isArray(uris) || uris.length === 0) return { ok: false, err: { error: "invalid_redirect_uri", error_description: "redirect_uris is required (a non-empty array)" } };
  if (uris.length > LIMITS.redirectUrisMax) return { ok: false, err: { error: "invalid_redirect_uri", error_description: `at most ${LIMITS.redirectUrisMax} redirect_uris` } };
  for (const u of uris) {
    const p = redirectUriProblem(u);
    if (p) return { ok: false, err: { error: "invalid_redirect_uri", error_description: `invalid redirect_uri: ${String(u).slice(0, 200)} — must be https, or http on a loopback host (127.0.0.1, [::1], localhost); no fragment` } };
  }
  // grant ที่ไม่รองรับ (เช่น jwt-bearer ในเอกสาร CIMD ของ claude.ai) = ข้าม ไม่ปฏิเสธทั้งแอป — ปลายทางโทเคนรับแค่ authorization_code/refresh_token อยู่แล้ว
  const grants = m.grant_types;
  if (grants !== undefined && (!Array.isArray(grants) || (grants.length > 0 && !grants.includes("authorization_code")))) {
    return { ok: false, err: { error: "invalid_client_metadata", error_description: "grant_types must include authorization_code" } };
  }
  const rts = m.response_types;
  if (rts !== undefined && (!Array.isArray(rts) || rts.some((r) => r !== "code"))) {
    return { ok: false, err: { error: "invalid_client_metadata", error_description: "response_types may only contain code" } };
  }
  const name = cleanName(m.client_name);
  const redirectUris = [...new Set((uris as string[]).map(String))];
  const snapshot: Record<string, unknown> = { client_name: name || null, redirect_uris: redirectUris };
  for (const k of ["client_uri", "logo_uri", "software_id", "software_version"] as const) {
    if (typeof m[k] === "string") snapshot[k] = String(m[k]).slice(0, LIMITS.uriMax);
  }
  return { ok: true, name, redirectUris, snapshot };
}

/** ชื่อที่ใช้แสดงเมื่อไม่ได้ตั้งชื่อ */
export function displayNameOf(c: Pick<OAuthClient, "name" | "redirectUris" | "clientId" | "kind">): string {
  if (c.name) return c.name;
  if (c.kind === "cimd") return redirectHostOf(c.clientId) || "แอปที่ไม่ระบุชื่อ";
  return redirectHostOf(c.redirectUris[0] ?? "") || "แอปที่ไม่ระบุชื่อ";
}

/**
 * ที่อยู่เรียกกลับนี้เป็นของแอปที่รู้จักไหม (รอบแก้ 20 ธ.ค. · A3) — ต้องตรงตัวทั้งสตริงกับที่อยู่ในเอกสารของผู้ให้บริการ
 *   ไม่มี query / fragment / userinfo / พอร์ต · สตริงดิบต้องเท่ากับรูปที่ URL แปลงแล้ว (กัน \\ · จุดท้ายโฮสต์ · IDN · ตัวพิมพ์ใหญ่ · %-encode ที่ทำให้ "หน้าตาเหมือน")
 */
export function knownCallback(raw: string): KnownVendor | null {
  if (typeof raw !== "string" || raw.length > LIMITS.uriMax) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.search || u.hash || u.username || u.password || u.port || raw.includes("#") || raw.includes("?")) return null;
  const canon = `${u.origin}${u.pathname}`;
  if (raw !== canon) return null;
  if (Object.prototype.hasOwnProperty.call(KNOWN_CALLBACKS, canon)) return KNOWN_CALLBACKS[canon]!;
  for (const [re, v] of KNOWN_CALLBACK_PATTERNS) if (re.test(canon)) return v;
  return null;
}

/**
 * ลูกข่ายนี้ "รู้จัก" ไหม (ตามที่ redirect_uri ที่ขอมาชี้ไป) → ผู้ให้บริการที่ระบบยืนยันได้ · null = ไม่รู้จัก
 *   https: redirect_uri ที่ขอ "และทุกตัวที่ลงทะเบียนไว้" ต้องเป็นที่อยู่เรียกกลับที่รู้จักตรงตัว (KNOWN_CALLBACKS)
 *   loopback: รู้จักเฉพาะ CIMD ของ Claude Code (เอกสารบนโดเมนของ Anthropic) — DCR ที่ใช้ loopback อ้างชื่ออะไรก็ได้ = ไม่รู้จัก
 */
export function knownClientVendor(c: Pick<OAuthClient, "kind" | "clientId" | "redirectUris">, redirectUri: string): KnownVendor | null {
  if (isLoopbackRedirect(redirectUri)) return c.kind === "cimd" && Object.prototype.hasOwnProperty.call(KNOWN_CIMD_CLIENTS, c.clientId) ? KNOWN_CIMD_CLIENTS[c.clientId]! : null;
  const v = knownCallback(redirectUri);
  if (!v) return null;
  if (c.redirectUris.length === 0 || !c.redirectUris.every((r) => knownCallback(r) !== null)) return null;
  return v;
}
export function knownClientName(c: Pick<OAuthClient, "kind" | "clientId" | "redirectUris">, redirectUri: string): string | null {
  return knownClientVendor(c, redirectUri)?.name ?? null;
}

/** ชื่อที่อ้างคล้ายแอปที่รู้จัก (ใช้เตือนแรง ๆ เมื่อโฮสต์ไม่ใช่ของแอปนั้น) */
export function claimsKnownName(name: string): boolean {
  return /claude|anthropic|chatgpt|openai|gpt|leka|lekaa|เลขา|shark/i.test(name);
}

// ── DCR ─────────────────────────────────────────────────────────────────────────

export async function registerClient(body: unknown, ip: string | null): Promise<{ status: number; json: Record<string, unknown>; headers?: Record<string, string> }> {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { status: 400, json: { error: "invalid_client_metadata", error_description: "body must be a JSON object" } };
  const m = body as Record<string, unknown>;
  const v = validateClientMetadata(m);
  if (!v.ok) return { status: 400, json: v.err };
  // ลูกข่ายสาธารณะเท่านั้น — ขอ client_secret_* ⇒ ตอบว่าใช้ "none" (RFC 7591 §3.2.1: เซิร์ฟเวอร์แก้ค่าที่ขอได้ และต้องบอกค่าที่ใช้จริง)
  const iph = ipKey(ip);
  const minute = await checkRateLimitDb(`oauth:reg:min:${iph}`, { limit: LIMITS.registerPerIpPerMin, windowMs: 60_000 });
  const day = minute.ok ? await checkRateLimitDb(`oauth:reg:day:${iph}`, { limit: LIMITS.registerPerIpPerDay, windowMs: 24 * 3600_000 }) : minute;
  if (!day.ok) return tooMany(day.retryAfterSec);
  // A4 ▸ ตัวนับทั้งระบบ "ไม่ใช่เพดานแข็ง" (คนนอกยิงจนเต็มแล้วทุกคนลงทะเบียนไม่ได้) — เกินระดับกดดันต่อวัน ⇒ ต่อ IP แคบลงมาก (นาทีละ 2 · วันละ 20) + log WARN
  //   IP ใหม่ยังลงทะเบียนได้เสมอ · ตัวจำกัดล่ม = ปล่อยผ่าน (fail-open แบบถังอื่น)
  const all = await checkRateLimitDb("oauth:reg:day:all", { limit: Number.MAX_SAFE_INTEGER, windowMs: 24 * 3600_000 });
  if ((all.count ?? 0) > LIMITS.registerGlobalPressurePerDay) {
    if ((all.count ?? 0) % 500 === 1) void logOps("WARN", "oauth-dcr", "ลงทะเบียนลูกข่าย OAuth (DCR) ทั้งระบบเกินระดับกดดันของวัน — ใช้เพดานต่อ IP แบบแคบ", { detail: `count=${all.count}` }).catch(() => {});
    const pm = await checkRateLimitDb(`oauth:reg:pmin:${iph}`, { limit: LIMITS.registerPressurePerIpPerMin, windowMs: 60_000 });
    const pd = pm.ok ? await checkRateLimitDb(`oauth:reg:pday:${iph}`, { limit: LIMITS.registerPressurePerIpPerDay, windowMs: 24 * 3600_000 }) : pm;
    if (!pd.ok) return tooMany(pd.retryAfterSec);
  }
  // ล้างลูกข่ายที่ไม่เคยใช้ (ฉวยโอกาส · ล้มไม่เป็นไร) — DCR ไม่เคยใช้ 7 วัน · CIMD ไม่เคยใช้และสำเนาหมดอายุแล้ว (A6)
  await sweepUnusedClients();
  const clientId = `${DCR_CLIENT_PREFIX}${randomBytes(18).toString("base64url")}`;
  const row = await prisma.mcpOAuthClient.create({
    data: { clientId, kind: "dcr", name: v.name, redirectUris: v.redirectUris, metadataJson: v.snapshot as never, registeredIp: iph },
  });
  return {
    status: 201,
    json: {
      client_id: clientId,
      client_id_issued_at: Math.floor(row.createdAt.getTime() / 1000),
      ...(v.name ? { client_name: v.name } : {}),
      redirect_uris: v.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
  };
}

const tooMany = (retryAfterSec?: number) => ({ status: 429, json: { error: "invalid_client_metadata", error_description: "too many registrations — try again later" }, headers: { "retry-after": String(retryAfterSec ?? 60) } });

/** ล้างลูกข่ายที่ไม่เคยใช้ (ฉวยโอกาส · ไม่ throw): DCR สร้างเกิน 7 วันไม่เคยออกรหัส · CIMD ไม่เคยออกรหัสและสำเนาหมดอายุแล้ว (ดึงใหม่ได้เสมอเมื่อมีคนใช้) */
export async function sweepUnusedClients(now = Date.now()): Promise<void> {
  await prisma.mcpOAuthClient
    .deleteMany({ where: { lastUsedAt: null, OR: [{ kind: "dcr", createdAt: { lt: new Date(now - DCR_UNUSED_TTL_MS) } }, { kind: "cimd", cacheUntil: { lt: new Date(now) } }] } })
    .catch(() => undefined);
}

// ── CIMD ────────────────────────────────────────────────────────────────────────

/** client_id แบบ URL ใช้ได้ไหม (https · มี path · ไม่มี fragment/userinfo/จุดจุด · ไม่ใช่ IP ภายใน — ตัวส่งออกตรวจซ้ำหลังแปลงชื่อ) */
export function cimdUrlProblem(raw: string): string | null {
  if (raw.length > LIMITS.uriMax) return "client_id ยาวเกิน";
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return "client_id ไม่ใช่ URL";
  }
  if (u.protocol !== "https:") return "client_id ต้องเป็น https";
  if (u.hash || raw.includes("#") || u.username || u.password) return "client_id ห้ามมี fragment/userinfo";
  if (!u.pathname || u.pathname === "/") return "client_id ต้องมี path";
  if (/(^|\/)\.\.?(\/|$)/.test(u.pathname) || /%2e/i.test(raw)) return "client_id ห้ามมี . หรือ ..";
  if (u.port && u.port !== "443") return "client_id ต้องใช้พอร์ตมาตรฐาน";
  return null;
}

export const isCimdClientId = (clientId: string) => clientId.startsWith("https://");

function maxAgeMs(cacheControl: string | null): number {
  const m = /max-age=(\d+)/i.exec(cacheControl ?? "");
  const sec = m ? Number(m[1]) : NaN;
  const ms = Number.isFinite(sec) ? sec * 1000 : CIMD_CACHE_MS;
  return Math.min(Math.max(ms, CIMD_MIN_CACHE_MS), CIMD_CACHE_MS);
}

/** ดึง + ตรวจเอกสาร CIMD (ไม่เขียนฐาน) */
export async function fetchCimd(clientId: string, deps?: ClientDeps): Promise<{ ok: true; name: string; redirectUris: string[]; snapshot: Record<string, unknown>; ttlMs: number } | { ok: false; reason: string }> {
  const bad = cimdUrlProblem(clientId);
  if (bad) return { ok: false, reason: bad };
  const { outboundFetch, webhookTargetProblem } = await import("@/lib/webhooks/service");
  const target = await webhookTargetProblem(clientId, deps);
  if (target) return { ok: false, reason: "ที่อยู่เอกสารของแอปชี้ไปยังเครือข่ายภายในหรือหาไม่พบ" };
  let res: Response;
  try {
    res = await outboundFetch(clientId, { method: "GET", headers: { accept: "application/json" }, timeoutMs: LIMITS.cimdTimeoutMs, maxBytes: LIMITS.cimdMaxBytes }, deps);
  } catch {
    return { ok: false, reason: "ดึงเอกสารของแอปไม่สำเร็จ" };
  }
  if (res.status !== 200) return { ok: false, reason: `เอกสารของแอปตอบรหัส ${res.status} (ไม่ตาม redirect)` };
  const text = await res.text().catch(() => "");
  if (!text || Buffer.byteLength(text) > LIMITS.cimdMaxBytes) return { ok: false, reason: "เอกสารของแอปว่างหรือใหญ่เกิน" };
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, reason: "เอกสารของแอปไม่ใช่ JSON" };
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return { ok: false, reason: "เอกสารของแอปไม่ใช่ JSON object" };
  const d = doc as Record<string, unknown>;
  if (d.client_id !== clientId) return { ok: false, reason: "client_id ในเอกสารไม่ตรงกับที่อยู่ของเอกสาร" };
  const auth = d.token_endpoint_auth_method;
  if (auth !== undefined && auth !== "none") return { ok: false, reason: "รองรับเฉพาะแอปแบบ public client (token_endpoint_auth_method none)" };
  if ("client_secret" in d || "client_secret_expires_at" in d) return { ok: false, reason: "เอกสารของแอปห้ามมี client_secret" };
  const v = validateClientMetadata(d);
  if (!v.ok) return { ok: false, reason: v.err.error_description };
  return { ok: true, name: v.name, redirectUris: v.redirectUris, snapshot: v.snapshot, ttlMs: maxAgeMs(res.headers.get("cache-control")) };
}

/**
 * หาลูกข่ายจาก client_id (CIMD = ใช้สำเนาที่ยังไม่หมดอายุ หรือดึงใหม่) · ไม่พบ/ใช้ไม่ได้ = { ok:false }
 *   A6 ▸ การดึงเอกสาร CIMD จริง (แคชไม่มี/หมดอายุ) นับเพดานต่อ IP (นาที/วัน) · แถวที่บันทึกแล้วแต่ไม่เคยออกรหัส ถูกล้างหลังสำเนาหมดอายุ (sweepUnusedClients)
 *   เลือก "บันทึกแล้วล้าง" แทน "ไม่บันทึกจนกว่าคำขอจะผ่าน": หน้าอนุญาตต้องมีสำเนาไว้ตรวจซ้ำตอนกด (server action) โดยไม่ดึงซ้ำ
 */
export async function resolveClient(clientId: unknown, deps?: ClientDeps, opts: { ip?: string | null } = {}): Promise<{ ok: true; client: OAuthClient } | { ok: false; reason: string; /** ชั่วคราว (ถี่เกินไป) — reason เป็นประโยคที่แสดงให้คนทั่วไปได้ */ busy?: true }> {
  if (typeof clientId !== "string" || !clientId || clientId.length > LIMITS.uriMax) return { ok: false, reason: "ไม่มี client_id" };
  const row = await prisma.mcpOAuthClient.findUnique({ where: { clientId } });
  const now = Date.now();
  if (isCimdClientId(clientId)) {
    if (row && row.kind === "cimd" && row.cacheUntil && row.cacheUntil.getTime() > now) return { ok: true, client: toClient(row) };
    const bad = cimdUrlProblem(clientId);
    if (bad) return { ok: false, reason: bad };
    const iph = ipKey(opts.ip);
    const m = await checkRateLimitDb(`oauth:cimd:min:${iph}`, { limit: LIMITS.cimdFetchPerIpPerMin, windowMs: 60_000 });
    const d = m.ok ? await checkRateLimitDb(`oauth:cimd:day:${iph}`, { limit: LIMITS.cimdFetchPerIpPerDay, windowMs: 24 * 3600_000 }) : m;
    if (!d.ok) return { ok: false, reason: "มีการขอเชื่อมแอปถี่เกินไป — รอสักครู่แล้วเริ่มเชื่อมจากแอปอีกครั้ง", busy: true };
    const f = await fetchCimd(clientId, deps);
    if (!f.ok) return { ok: false, reason: f.reason };
    const data = { name: f.name, redirectUris: f.redirectUris, metadataJson: f.snapshot as never, fetchedAt: new Date(now), cacheUntil: new Date(now + f.ttlMs) };
    const saved = await prisma.mcpOAuthClient.upsert({ where: { clientId }, create: { clientId, kind: "cimd", ...data }, update: { kind: "cimd", ...data } });
    if (!row) await sweepUnusedClients(now);
    return { ok: true, client: toClient(saved) };
  }
  if (!row || row.kind !== "dcr") return { ok: false, reason: "ไม่รู้จักแอปนี้ (client_id)" };
  return { ok: true, client: toClient(row) };
}

/** ลูกข่ายจากฐานเท่านั้น (ปลายทางโทเคน — ไม่ดึงเอกสารใหม่) */
export async function clientFromDb(clientId: string): Promise<OAuthClient | null> {
  const row = await prisma.mcpOAuthClient.findUnique({ where: { clientId } });
  return row ? toClient(row) : null;
}

export async function touchClient(clientId: string): Promise<void> {
  await prisma.mcpOAuthClient.updateMany({ where: { clientId }, data: { lastUsedAt: new Date() } }).catch(() => undefined);
}

function toClient(row: { clientId: string; kind: string; name: string; redirectUris: unknown }): OAuthClient {
  return {
    clientId: row.clientId,
    kind: row.kind === "cimd" ? "cimd" : "dcr",
    name: row.name,
    redirectUris: Array.isArray(row.redirectUris) ? (row.redirectUris as unknown[]).filter((x): x is string => typeof x === "string") : [],
  };
}
