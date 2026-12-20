// config.ts — ค่าคงที่ + origin ตามแบบ (canonical) ของ OAuth ของ Leka MCP (phase 2 · 20 ธ.ค.)
//
// 🔴 origin ของ issuer / resource / URL ในเมทาดาทาทุกตัว มาจาก "แหล่งเดียว" ที่ตั้งค่าไว้ — ไม่ใช่หัว Host ของคำขอ
//    (`publicOrigin()` ของ core/origin.ts เชื่อ x-forwarded-host ⇒ ใครปลอมหัวได้ก็ปลอม issuer/redirect ได้ — ห้ามใช้ที่นี่)
//    ลำดับ: env `LEKA_OAUTH_ORIGIN` (ถ้าตั้ง) → `APP_URL` · ต้องเป็น https หรือ http บนเครื่องตัวเอง (127.0.0.1 / localhost / [::1]) เท่านั้น
//    บน production (APP_ENV=production) ต้องเป็น https · ค่าไม่ผ่าน ⇒ ปิด OAuth ทั้งชุด (เมทาดาทาตอบ 503 · ปลายทาง MCP ไม่ชี้ไปเมทาดาทา)
//    ⚠️ ย้ายโดเมน (เช่น shark.in.th → leka.plus) = issuer/resource เปลี่ยน ⇒ โทเคนเดิมใช้ไม่ได้ ผู้ใช้ต้องเชื่อมใหม่ — ดู docs/api/MCP.md
// 🔴 ไฟล์นี้อ่าน process.env ตรง (ไม่ import @/lib/env ที่ตรวจ env ทั้งชุดตอน import — แบบ payment-request.ts)

/** ขอบเขต (scope) ที่ออกให้ — อ่านอย่างเดียว / อ่าน + เสนอการเปลี่ยนแปลงให้คนยืนยันในเลขา */
export const SCOPE_READ = "leka:read";
export const SCOPE_PROPOSE = "leka:propose";
export const SCOPES_SUPPORTED = [SCOPE_READ, SCOPE_PROPOSE] as const;
export const SCOPE_FULL = `${SCOPE_READ} ${SCOPE_PROPOSE}`;

/** อายุ (มิลลิวินาที) */
export const CODE_TTL_MS = 3 * 60_000; // รหัสอนุญาต 3 นาที (สเปก: สั้น · ใช้ครั้งเดียว)
export const ACCESS_TTL_MS = 60 * 60_000; // access token 1 ชม.
export const REFRESH_TTL_MS = 60 * 24 * 3600_000; // refresh token 60 วัน (นับใหม่ทุกครั้งที่หมุน)
export const CIMD_CACHE_MS = 24 * 3600_000; // สำเนาเอกสารลูกข่าย (CIMD) ใช้ได้ 24 ชม. (หรือสั้นกว่าตาม Cache-Control max-age)
export const CIMD_MIN_CACHE_MS = 5 * 60_000;
export const DCR_UNUSED_TTL_MS = 7 * 24 * 3600_000; // ลูกข่าย DCR ที่ไม่เคยใช้ 7 วัน = ลบทิ้ง

/** เพดาน (ตัวจำกัดถังใน Postgres · ข้าม instance) */
//   🔴 ลูกข่ายที่โฮสต์ (claude.ai · ChatGPT) ยิงปลายทางโทเคน/ลงทะเบียนจาก IP ขาออกชุดเดียวของผู้ให้บริการ "แทนผู้ใช้ทุกคน" และ CIMD หนึ่งใบ
//      (เช่น Claude Code) ใช้ client_id เดียวกันทั่วโลก ⇒ เพดานต่อ IP/ต่อ CIMD ต้องสูงพอสำหรับผู้ใช้หลายคน · เพดานแคบต่อลูกข่ายใช้กับ DCR (ลูกข่ายละผู้ใช้)
export const LIMITS = {
  registerPerIpPerMin: 20,
  registerPerIpPerDay: 500,
  registerGlobalPerDay: 5000,
  tokenPerIpPerMin: 300,
  tokenPerDcrClientPerMin: 60,
  tokenPerCimdClientPerMin: 1200,
  authorizePerIpPerMin: 60,
  revokePerIpPerMin: 120,
  mcpPerGrantPerMin: 60, // เท่าคีย์ API (apiv1:<keyId> 60/นาที)
  redirectUrisMax: 10,
  uriMax: 512,
  nameMax: 100,
  cimdMaxBytes: 16 * 1024,
  cimdTimeoutMs: 5000,
} as const;

/** โทเคนขึ้นต้นด้วยแท็กนี้ — ปลายทาง MCP แยกจากคีย์ API (`shark_…`) ด้วยแท็กเท่านั้น (ทางคีย์เดิมไม่เปลี่ยนสักไบต์) */
export const ACCESS_PREFIX = "leka_at_";
export const REFRESH_PREFIX = "leka_rt_";
export const CODE_PREFIX = "leka_ac_";
export const DCR_CLIENT_PREFIX = "lkc_";

/** เส้นทาง (สัมพัทธ์กับ origin) */
export const MCP_PATH = "/api/v1/mcp";
export const PATHS = {
  authorize: "/oauth/authorize",
  token: "/api/oauth/token",
  register: "/api/oauth/register",
  revoke: "/api/oauth/revoke",
  asMetadata: "/.well-known/oauth-authorization-server",
  prm: "/.well-known/oauth-protected-resource",
} as const;

/** ลูกข่ายที่รู้จัก (โชว์ป้าย "รู้จัก" บนหน้าความยินยอม) — ตัดสินจาก "โฮสต์ของ redirect_uri" ไม่ใช่ชื่อที่ลูกข่ายอ้าง */
export const KNOWN_REDIRECT_HOSTS: Readonly<Record<string, string>> = {
  "claude.ai": "Claude",
  "claude.com": "Claude",
  "chatgpt.com": "ChatGPT",
  "chat.openai.com": "ChatGPT",
};
/** CIMD ของ Claude Code (เอกสารของ Anthropic เอง) — redirect เป็น loopback ⇒ รู้จักด้วย client_id ไม่ใช่โฮสต์ */
export const KNOWN_CIMD_CLIENTS: Readonly<Record<string, string>> = {
  "https://claude.ai/oauth/claude-code-client-metadata": "Claude Code",
};

export function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h === "::1" || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h);
}

export type OAuthOrigin = { ok: true; origin: string } | { ok: false; reason: string };

/** origin ตามแบบ — ตรวจทุกครั้ง (ถูก · ไม่แคชเพื่อให้ข้อสอบเปลี่ยน env ได้) */
export function oauthOrigin(): OAuthOrigin {
  const raw = (process.env.LEKA_OAUTH_ORIGIN || process.env.APP_URL || "").trim();
  if (!raw) return { ok: false, reason: "ไม่ได้ตั้ง APP_URL / LEKA_OAUTH_ORIGIN" };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, reason: "APP_URL ไม่ใช่ URL" };
  }
  const loop = isLoopbackHost(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && loop)) return { ok: false, reason: "origin ต้องเป็น https (http ได้เฉพาะเครื่องตัวเอง)" };
  if (process.env.APP_ENV === "production" && (u.protocol !== "https:" || loop)) return { ok: false, reason: "production ต้องเป็น https สาธารณะ" };
  return { ok: true, origin: `${u.protocol}//${u.host}`.toLowerCase() };
}

/** URL ของ resource (ปลายทาง MCP) ตามแบบ = `<origin>/api/v1/mcp` (ไม่มี / ท้าย · ไม่มี query) */
export function mcpResource(origin: string): string {
  return `${origin}${MCP_PATH}`;
}
export function prmUrl(origin: string): string {
  return `${origin}${PATHS.prm}${MCP_PATH}`;
}

/**
 * ค่า `resource` ที่ลูกข่ายส่งมา → resource ตามแบบ (ตัด query ที่เป็นตัวกรองของเราออก) · ไม่ใช่ของเรา = null
 *   RFC 8707: ห้ามมี fragment · สเปก MCP: ยอมตัวพิมพ์ใหญ่ที่ scheme/host · ไม่สน / ท้าย
 *   query: ยอมเฉพาะตัวกรองของปลายทางเอง (?skills= / ?mode=) — ผู้ใช้วาง URL พร้อมตัวกรองใน Claude แล้ว Claude ส่ง resource ตามที่วาง
 *          (ตัวกรองไม่ใช่ขอบเขตความปลอดภัย — โทเคนผูกกับปลายทางเดียว `<origin>/api/v1/mcp`)
 */
export function normalizeResource(raw: string | null | undefined, origin: string): string | null {
  if (!raw || typeof raw !== "string" || raw.length > LIMITS.uriMax) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.hash) return null;
  if (u.username || u.password) return null;
  const base = `${u.protocol}//${u.host}`.toLowerCase();
  const path = u.pathname.replace(/\/+$/, "");
  if (base !== origin || path !== MCP_PATH) return null;
  for (const k of u.searchParams.keys()) if (k !== "skills" && k !== "mode") return null;
  return mcpResource(origin);
}

/** แยกขอบเขตที่ขอ → ชุดที่ออกได้ (ไม่รู้จัก = ข้าม · RFC 6749 §3.3 ผู้ออกโทเคนข้ามบางส่วนได้และต้องบอกขอบเขตที่ให้จริง) */
export function parseScope(raw: string | null | undefined): { read: boolean; propose: boolean; any: boolean } {
  const parts = String(raw ?? "").split(/\s+/).filter(Boolean);
  const read = parts.includes(SCOPE_READ);
  const propose = parts.includes(SCOPE_PROPOSE);
  return { read: read || propose, propose, any: read || propose };
}
export const scopeString = (propose: boolean) => (propose ? SCOPE_FULL : SCOPE_READ);
export const scopeAllowsPropose = (scope: string) => scope.split(/\s+/).includes(SCOPE_PROPOSE);
