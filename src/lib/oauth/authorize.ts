// authorize.ts — ตรวจคำขออนุญาต (GET /oauth/authorize) + ผลการตัดสินของคน (อนุญาต/ปฏิเสธ) ของ OAuth ของ Leka MCP
//
// ลำดับการตรวจ (OAuth 2.1 §4.1.2.1 · RFC 6749 §4.1.2.1):
//   1) client_id / redirect_uri ใช้ไม่ได้ ⇒ "แสดงข้อผิดพลาดบนหน้า" เท่านั้น — 🔴 ไม่มีวัน redirect ไปที่อยู่ที่ไม่ได้ลงทะเบียน
//   2) อย่างอื่นผิด (response_type ≠ code · ไม่มี PKCE / ไม่ใช่ S256 · resource ไม่ใช่ปลายทางของเรา · prompt=none) ⇒ error + state + iss (RFC 9207)
//      ไปที่ redirect_uri ที่ตรวจแล้ว — รอบแก้ 20 ธ.ค. (A1): ส่งกลับ "อัตโนมัติ" เฉพาะลูกข่ายที่รู้จัก (ที่อยู่เรียกกลับตรงตัว · clients.knownClientVendor)
//      ลูกข่ายอื่น (ใครก็ลงทะเบียน DCR ด้วย redirect ไปเว็บตัวเองได้) ⇒ แสดงข้อผิดพลาดบนหน้า + โฮสต์ปลายทาง + ปุ่ม "กลับไปที่แอป" ที่คนต้องกดเอง
//      (ไม่เช่นนั้นหน้านี้กลายเป็นตัวเด้งไปเว็บใดก็ได้โดยไม่ต้องล็อกอิน/ไม่ต้องกด) · ไม่อนุญาตหลังคนกดบนหน้าความยินยอม = ส่งกลับเสมอ
//   resource ไม่ส่งมา ⇒ ใช้ปลายทางเดียวของเรา (B3 · เซิร์ฟเวอร์นี้มี audience เดียว) · ส่งมาแต่ไม่ใช่ของเรา = invalid_target
//   ทุกการตัดสินของคน (server action ของหน้าความยินยอม) ตรวจคำขอซ้ำทั้งชุดก่อนออกรหัส — ไม่เชื่อค่าในฟอร์ม
import { prisma } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { CODE_PREFIX, CODE_TTL_MS, mcpResource, normalizeResource, oauthOrigin, parseScope, scopeString } from "./config";
import { claimsKnownName, displayNameOf, knownClientVendor, resolveClient, touchClient, type ClientDeps, type OAuthClient } from "./clients";
import { sanitizeSkillChoice } from "./skill-choice";
import { isLoopbackRedirect, redirectHostOf, redirectMatches } from "./redirect";
import { CHALLENGE_RE, hashSecret, newSecret } from "./tokens";

/** พารามิเตอร์ของคำขอที่หน้าความยินยอมส่งต่อในฟอร์ม (ตรวจซ้ำทุกครั้ง) */
export const AUTHORIZE_PARAMS = ["response_type", "client_id", "redirect_uri", "state", "code_challenge", "code_challenge_method", "scope", "resource", "prompt"] as const;
export type AuthorizeParams = Partial<Record<(typeof AUTHORIZE_PARAMS)[number], string>>;

export type AuthorizeRequest = {
  client: OAuthClient;
  clientName: string;
  /** ชื่อที่ระบบยืนยันได้จากที่อยู่เรียกกลับ / CIMD ที่รู้จัก · null = ไม่รู้จัก */
  knownAs: string | null;
  /** ผู้ให้บริการของแอปที่รู้จัก (Anthropic · OpenAI) */
  knownVendor: string | null;
  /** ชื่อที่อ้างคล้ายแอปดัง แต่ระบบยืนยันไม่ได้ ⇒ เตือนแรง */
  impersonationRisk: boolean;
  redirectUri: string;
  redirectHost: string;
  loopback: boolean;
  state: string | null;
  codeChallenge: string;
  resource: string;
  /** ลูกข่ายขอแค่อ่าน ⇒ หน้าความยินยอมล็อกช่อง "อ่านอย่างเดียว" */
  readOnlyRequested: boolean;
  issuer: string;
};

export type AuthorizeCheck =
  | { ok: true; req: AuthorizeRequest }
  | { ok: false; kind: "display"; title: string; detail: string; /** รายละเอียดสำหรับนักพัฒนา (บรรทัดเล็ก) */ tech?: string }
  | { ok: false; kind: "redirect"; url: string }
  /** A1 ▸ ลูกข่ายที่ไม่รู้จัก: แสดงบนหน้า + โฮสต์ + ปุ่มให้คนกดเองไป url (ไม่เด้งอัตโนมัติ) */
  | { ok: false; kind: "confirm_redirect"; url: string; host: string; title: string; detail: string; tech: string };

/** ประโยคหลักบนหน้าเมื่อคำขอผิดรูป — ภาษาคนทั่วไป · ศัพท์เทคนิคอยู่ในช่อง `tech` เท่านั้น */
export const BAD_REQUEST_TH = "แอปที่ขอเชื่อมต่อส่งคำขอมาไม่ถูกต้อง ลองเชื่อมใหม่จากแอปนั้นอีกครั้ง";

const first = (v: unknown): string | undefined => (typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : undefined);

/** อ่านพารามิเตอร์จาก searchParams/FormData → แบบสะอาด (ค่าซ้ำ = ไม่รับ) */
export function readAuthorizeParams(src: URLSearchParams | FormData | Record<string, unknown>): AuthorizeParams | { duplicate: string } {
  const out: AuthorizeParams = {};
  for (const k of AUTHORIZE_PARAMS) {
    let vals: unknown[];
    if (src instanceof URLSearchParams || (typeof FormData !== "undefined" && src instanceof FormData)) vals = (src as URLSearchParams).getAll(k);
    else {
      const v = (src as Record<string, unknown>)[k];
      vals = v === undefined ? [] : Array.isArray(v) ? v : [v];
    }
    if (vals.length > 1) return { duplicate: k };
    const v = first(vals[0]);
    if (v !== undefined && v !== "") out[k] = v.slice(0, 2048);
  }
  return out;
}

/** URL redirect กลับลูกข่ายพร้อม error/state/iss — ใช้เฉพาะ redirect_uri ที่ตรวจแล้ว */
export function errorRedirect(redirectUri: string, error: string, description: string, state: string | null | undefined, issuer: string): string {
  const u = new URL(redirectUri);
  u.searchParams.set("error", error);
  u.searchParams.set("error_description", description);
  if (state) u.searchParams.set("state", state);
  u.searchParams.set("iss", issuer);
  return u.toString();
}

export async function checkAuthorizeRequest(raw: AuthorizeParams | { duplicate: string }, deps?: ClientDeps, opts: { ip?: string | null } = {}): Promise<AuthorizeCheck> {
  const o = oauthOrigin();
  if (!o.ok) return { ok: false, kind: "display", title: "ยังเชื่อมผู้ช่วยภายนอกไม่ได้", detail: "ระบบยังไม่พร้อมให้เชื่อมแอปภายนอก — แจ้งทีมเลขาให้ช่วยดูได้เลย", tech: "server origin is not configured" };
  const issuer = o.origin;
  if ("duplicate" in raw) return { ok: false, kind: "display", title: "คำขอไม่ถูกต้อง", detail: BAD_REQUEST_TH, tech: `duplicate parameter: ${raw.duplicate}` };
  const p = raw;
  if (!p.client_id) return { ok: false, kind: "display", title: "คำขอไม่ถูกต้อง", detail: BAD_REQUEST_TH, tech: "missing client_id" };
  const c = await resolveClient(p.client_id, deps, { ip: opts.ip });
  if (!c.ok) return { ok: false, kind: "display", title: "ไม่รู้จักแอปนี้", detail: c.busy ? c.reason : "ระบบตรวจสอบแอปที่ขอเชื่อมต่อไม่ได้ ลองเชื่อมใหม่จากแอปนั้นอีกครั้ง", tech: c.busy ? undefined : `invalid client_id: ${c.reason}` };
  if (!p.redirect_uri) return { ok: false, kind: "display", title: "คำขอไม่ถูกต้อง", detail: BAD_REQUEST_TH, tech: "missing redirect_uri" };
  if (!redirectMatches(p.redirect_uri, c.client.redirectUris)) {
    return { ok: false, kind: "display", title: "ที่อยู่ส่งกลับไม่ตรงกับที่แอปลงทะเบียนไว้", detail: "เพื่อความปลอดภัย ระบบจะไม่ส่งคุณไปยังที่อยู่นี้ — ปิดหน้านี้แล้วเริ่มเชื่อมจากแอปอีกครั้ง", tech: "redirect_uri is not registered for this client" };
  }
  const redirectUri = p.redirect_uri;
  const state = p.state ?? null;
  const vendor = knownClientVendor(c.client, redirectUri);
  const bad = (error: string, d: string): AuthorizeCheck => {
    const url = errorRedirect(redirectUri, error, d, state, issuer);
    if (vendor) return { ok: false, kind: "redirect", url };
    return { ok: false, kind: "confirm_redirect", url, host: redirectHostOf(redirectUri), title: "คำขอเชื่อมต่อไม่ถูกต้อง", detail: ERROR_TH[error] ?? BAD_REQUEST_TH, tech: `${error}: ${d}` };
  };
  if (p.response_type !== "code") return bad("unsupported_response_type", "only response_type=code is supported");
  if (!p.code_challenge) return bad("invalid_request", "PKCE is required: send code_challenge with code_challenge_method=S256");
  if (p.code_challenge_method !== "S256") return bad("invalid_request", "code_challenge_method must be S256");
  if (!CHALLENGE_RE.test(p.code_challenge)) return bad("invalid_request", "code_challenge must be base64url(SHA-256(code_verifier)) (43 characters)");
  // B3 ▸ ไม่ส่ง resource = ปลายทางเดียวของเรา · ส่งมาแต่ไม่ใช่ของเรา = invalid_target
  const resource = p.resource ? normalizeResource(p.resource, issuer) : mcpResource(issuer);
  if (!resource) return bad("invalid_target", "this authorization server only issues tokens for its own MCP endpoint");
  if (p.prompt === "none") return bad("consent_required", "the user must approve this connection");
  const sc = parseScope(p.scope);
  const knownAs = vendor?.name ?? null;
  const clientName = displayNameOf(c.client);
  return {
    ok: true,
    req: {
      client: c.client,
      clientName,
      knownAs,
      knownVendor: vendor?.vendor ?? null,
      impersonationRisk: !knownAs && claimsKnownName(clientName),
      redirectUri,
      redirectHost: redirectHostOf(redirectUri),
      loopback: isLoopbackRedirect(redirectUri),
      state,
      codeChallenge: p.code_challenge,
      resource,
      readOnlyRequested: sc.any && !sc.propose,
      issuer,
    },
  };
}

/** ข้อความไทยของ error ที่หน้าแสดงเมื่อไม่ส่งกลับอัตโนมัติ (A1) */
const ERROR_TH: Record<string, string> = {
  unsupported_response_type: BAD_REQUEST_TH,
  invalid_request: BAD_REQUEST_TH,
  invalid_target: "แอปนี้ขอเชื่อมกับระบบอื่นที่ไม่ใช่เลขา ลองเชื่อมใหม่จากแอปนั้นอีกครั้ง",
  consent_required: "แอปนี้ขอเชื่อมโดยไม่ให้คุณกดอนุญาตเอง ระบบจึงไม่เชื่อมให้",
};

// ── การตัดสินของคน ─────────────────────────────────────────────────────────────

/** คนนี้เชื่อมผู้ช่วยภายนอกกับร้านนี้ได้ไหม = เป็นสมาชิกที่รับคำเชิญแล้ว · ร้านไม่ถูกระงับ · ใช้ผู้ช่วยในแอปได้ (`ai.chat.send` ด่านเดียวกับแผงผู้ช่วย) */
export async function memberCanConnect(userId: string, tenantId: string): Promise<{ ok: true; tenantName: string } | { ok: false; reason: string }> {
  const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId, tenantId } }, include: { tenant: { select: { name: true, status: true } } } });
  if (!m || !m.acceptedAt) return { ok: false, reason: "บัญชีนี้ไม่ได้เป็นสมาชิกของร้านนี้" };
  if (m.tenant.status === "SUSPENDED" || m.tenant.status === "CLOSED") return { ok: false, reason: "ร้านนี้ถูกระงับการใช้งาน" };
  const can = evaluate({ role: m.role, unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [], permissions: (m.permissions ?? {}) as Record<string, unknown> }, { module: "ai", action: "ai.chat.send" });
  if (!can) return { ok: false, reason: "บัญชีนี้ยังไม่มีสิทธิ์ใช้ผู้ช่วยเลขาในร้านนี้ — ขอให้เจ้าของร้านเปิดสิทธิ์ \"คุยกับผู้ช่วย AI\" ให้ก่อน" };
  return { ok: true, tenantName: m.tenant.name };
}

/** skills: ระบบที่คนเลือกบนหน้าความยินยอม (B1) — null = ฟอร์มไม่ได้ส่งมา ⇒ ใช้ชุดเริ่มต้น (ไม่ใช่ "ทุกอย่าง") */
export type Decision = { userId: string; tenantId: string; allow: boolean; readOnly: boolean; skills?: string[] | null; ip?: string | null };

/**
 * ผลการกดของคน → URL ที่ต้องพาเบราว์เซอร์ไป
 *   ตรวจคำขอซ้ำทั้งชุด (ค่าในฟอร์มแก้ได้) · ปฏิเสธ = error=access_denied · อนุญาต = ออกรหัสใช้ครั้งเดียว (เก็บ hash) แล้วส่ง code + state + iss
 *   ร้านที่เลือกต้องผ่าน `memberCanConnect` ณ ตอนกด · คำขอผิดชนิด "แสดงบนหน้า" = { display }
 */
export async function decideAuthorization(params: AuthorizeParams | { duplicate: string }, d: Decision, deps?: ClientDeps): Promise<{ url: string } | { display: { title: string; detail: string } }> {
  const chk = await checkAuthorizeRequest(params, deps, { ip: d.ip });
  if (!chk.ok) return chk.kind === "redirect" ? { url: chk.url } : { display: { title: chk.title, detail: chk.kind === "confirm_redirect" ? `${chk.detail} (แอปปลายทาง ${chk.host})` : chk.detail } };
  const r = chk.req;
  if (!d.allow) return { url: errorRedirect(r.redirectUri, "access_denied", "the user denied the request", r.state, r.issuer) };
  const can = await memberCanConnect(d.userId, d.tenantId);
  if (!can.ok) return { display: { title: "เชื่อมกับร้านนี้ไม่ได้", detail: can.reason } };
  const code = newSecret(CODE_PREFIX);
  const scope = scopeString(!(d.readOnly || r.readOnlyRequested));
  // B1 ▸ ระบบที่เลือก ∩ ระบบที่คนนี้ใช้ได้จริงในร้านนี้ (ค่าในฟอร์มแก้ได้ — ไม่เชื่อ) · ขยายสกิลที่ติดมา (account_* → account)
  const skills = await sanitizeSkillChoice(d.userId, d.tenantId, d.skills ?? null);
  await prisma.mcpOAuthCode.create({
    data: {
      codeHash: hashSecret(code),
      clientId: r.client.clientId,
      redirectUri: r.redirectUri,
      codeChallenge: r.codeChallenge,
      resource: r.resource,
      scope,
      skills,
      userId: d.userId,
      tenantId: d.tenantId,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    },
  });
  await touchClient(r.client.clientId);
  // ล้างรหัสที่หมดอายุแล้ว (ฉวยโอกาส)
  await prisma.mcpOAuthCode.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - 24 * 3600_000) } } }).catch(() => undefined);
  const u = new URL(r.redirectUri);
  u.searchParams.set("code", code);
  if (r.state) u.searchParams.set("state", r.state);
  u.searchParams.set("iss", r.issuer);
  return { url: u.toString() };
}
