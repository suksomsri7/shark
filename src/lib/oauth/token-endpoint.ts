// token-endpoint.ts — POST /api/oauth/token (แลกรหัส · หมุน refresh) + POST /api/oauth/revoke (RFC 7009) ของ OAuth ของ Leka MCP
//
//   รับ application/x-www-form-urlencoded (RFC 6749 §4.1.3 · Claude ส่งแบบนี้) · ตอบ JSON + Cache-Control: no-store
//   ลูกข่ายสาธารณะ: client_id ในเนื้อคำขอ (หรือ HTTP Basic ที่มีแค่ client_id) — ไม่มี client_secret ให้ตรวจ ⇒ PKCE คือสิ่งพิสูจน์
//   CORS: `*` ไม่มี credentials — ปลายทางนี้ไม่อ่านคุกกี้เลย (โทเคน/รหัสอยู่ในเนื้อคำขอ) ⇒ ลูกข่ายบนเบราว์เซอร์เรียกได้โดยไม่เปิดช่อง CSRF
//   เพดาน: ต่อ IP 300/นาที · ต่อ client_id (DCR 60 · CIMD 1200)/นาที (ถังใน Postgres ข้าม instance) — ดูเหตุผลที่ config.LIMITS
//   🔴 ทุกความผิดของรหัส/refresh = invalid_grant คำเดียว (ไม่บอกว่าผิดเพราะอะไร) · ไม่มีค่าโทเคน/รหัส/verifier ใน log ใด ๆ
import { prisma } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { writeAudit } from "@/lib/core/audit";
import { LIMITS, REFRESH_PREFIX, ACCESS_PREFIX, normalizeResource, oauthOrigin, parseScope, scopeAllowsPropose, scopeString } from "./config";
import { clientFromDb, ipKey, touchClient } from "./clients";
import { memberCanConnect } from "./authorize";
import { redirectHostOf } from "./redirect";
import { findToken, hashSecret, issueTokens, pkceOk, revokeGrantFamily } from "./tokens";

export const CORS_HEADERS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers": "content-type, authorization",
  "access-control-max-age": "600",
};
const NO_STORE = { "cache-control": "no-store", pragma: "no-cache" };

export const oauthJson = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...NO_STORE, ...CORS_HEADERS, ...extra } });
const oerr = (error: string, description: string, status = 400, extra: Record<string, string> = {}) => oauthJson({ error, error_description: description }, status, extra);

export const preflight = () => new Response(null, { status: 204, headers: { ...CORS_HEADERS } });

export function clientIp(req: Request): string | null {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || null;
}

/** อ่านเนื้อคำขอแบบฟอร์ม (หลัก) หรือ JSON (ผ่อนให้ลูกข่ายบางตัว) → ค่าเดี่ยว · พารามิเตอร์ซ้ำ = ไม่รับ */
async function readBody(req: Request): Promise<Record<string, string> | { bad: string }> {
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  let text = "";
  try {
    text = await req.text();
  } catch {
    return { bad: "unreadable body" };
  }
  if (text.length > 16_384) return { bad: "body too large" };
  const out: Record<string, string> = {};
  if (ct.includes("application/json")) {
    try {
      const j = JSON.parse(text) as unknown;
      if (!j || typeof j !== "object" || Array.isArray(j)) return { bad: "body must be an object" };
      for (const [k, v] of Object.entries(j as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
      return out;
    } catch {
      return { bad: "invalid JSON" };
    }
  }
  const sp = new URLSearchParams(text);
  for (const k of new Set(sp.keys())) {
    if (sp.getAll(k).length > 1) return { bad: `parameter ${k} is repeated` };
    out[k] = sp.get(k) ?? "";
  }
  return out;
}

/** client_id จากเนื้อคำขอ หรือ HTTP Basic (client_id:"") — ขัดกัน = null */
function clientIdOf(req: Request, b: Record<string, string>): string | null | "conflict" {
  const auth = req.headers.get("authorization") ?? "";
  let basic: string | null = null;
  const m = /^Basic\s+(.+)$/i.exec(auth.trim());
  if (m) {
    try {
      const dec = Buffer.from(m[1]!, "base64").toString("utf8");
      basic = decodeURIComponent(dec.split(":")[0] ?? "");
    } catch {
      basic = null;
    }
  }
  const body = b.client_id || null;
  if (basic && body && basic !== body) return "conflict";
  return body ?? basic;
}

async function limited(key: string, limit: number): Promise<Response | null> {
  const v = await checkRateLimitDb(key, { limit, windowMs: 60_000 });
  if (v.ok) return null;
  const ra = String(v.retryAfterSec ?? 60);
  return oerr("slow_down", "too many requests — retry later", 429, { "retry-after": ra });
}

export async function handleToken(req: Request): Promise<Response> {
  const o = oauthOrigin();
  if (!o.ok) return oerr("temporarily_unavailable", "OAuth is not configured on this server", 503);
  const ipLimit = await limited(`oauth:tok:ip:${ipKey(clientIp(req))}`, LIMITS.tokenPerIpPerMin);
  if (ipLimit) return ipLimit;
  const b = await readBody(req);
  if ("bad" in b) return oerr("invalid_request", b.bad);
  const cid = clientIdOf(req, b);
  if (cid === "conflict") return oerr("invalid_client", "client_id in the body and in Authorization differ", 401);
  if (!cid) return oerr("invalid_client", "client_id is required (public client, token_endpoint_auth_method none)", 401);
  const cLimit = await limited(`oauth:tok:cl:${hashSecret(cid).slice(0, 32)}`, cid.startsWith("https://") ? LIMITS.tokenPerCimdClientPerMin : LIMITS.tokenPerDcrClientPerMin);
  if (cLimit) return cLimit;
  const client = await clientFromDb(cid);
  if (!client) return oerr("invalid_client", "unknown client_id", 401);
  const gt = b.grant_type;
  if (gt === "authorization_code") return exchangeCode(b, client.clientId, client.name || redirectHostOf(client.redirectUris[0] ?? ""), o.origin);
  if (gt === "refresh_token") return refresh(b, client.clientId, o.origin);
  if (!gt) return oerr("invalid_request", "grant_type is required");
  return oerr("unsupported_grant_type", "only authorization_code and refresh_token are supported");
}

const INVALID_GRANT = () => oerr("invalid_grant", "the authorization code or refresh token is invalid, expired, revoked, or was issued to another client");

async function exchangeCode(b: Record<string, string>, clientId: string, clientName: string, origin: string): Promise<Response> {
  if (!b.code || !b.redirect_uri || !b.code_verifier) return oerr("invalid_request", "code, redirect_uri and code_verifier are required");
  const h = hashSecret(b.code);
  const now = new Date();
  // ใช้ครั้งเดียวแบบ atomic: ตั้ง usedAt ได้เฉพาะแถวที่ยังไม่ใช้และยังไม่หมดอายุ
  const claimed = await prisma.mcpOAuthCode.updateMany({ where: { codeHash: h, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
  const row = await prisma.mcpOAuthCode.findUnique({ where: { codeHash: h } });
  if (!row) return INVALID_GRANT();
  if (claimed.count !== 1) {
    // รหัสถูกใช้ไปแล้ว ⇒ ถือว่ารั่ว: เพิกถอนการเชื่อมที่เกิดจากรหัสนี้ (OAuth 2.1 §4.1.3)
    if (row.usedAt && row.grantId) await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "code_reuse" });
    return INVALID_GRANT();
  }
  if (row.clientId !== clientId || row.redirectUri !== b.redirect_uri || !pkceOk(b.code_verifier, row.codeChallenge)) return INVALID_GRANT();
  if (b.resource !== undefined) {
    const r = normalizeResource(b.resource, origin);
    if (!r || r !== row.resource) return oerr("invalid_target", "resource does not match the authorization request");
  }
  const can = await memberCanConnect(row.userId, row.tenantId);
  if (!can.ok) return INVALID_GRANT();
  const client = await clientFromDb(clientId);
  const grant = await prisma.mcpOAuthGrant.create({
    data: {
      tenantId: row.tenantId,
      userId: row.userId,
      clientId,
      clientName: clientName.slice(0, 100) || "แอปภายนอก",
      redirectHost: redirectHostOf(row.redirectUri),
      scope: row.scope,
      resource: row.resource,
    },
  });
  await prisma.mcpOAuthCode.update({ where: { id: row.id }, data: { grantId: grant.id } });
  const tokens = await issueTokens(prisma, { grantId: grant.id, tenantId: row.tenantId, clientId, scope: row.scope, resource: row.resource });
  await touchClient(clientId);
  await writeAudit({ tenantId: row.tenantId, actorId: row.userId, action: "mcp.oauth.connect", targetType: "McpOAuthGrant", targetId: grant.id, after: { client: client?.name || clientName, clientId: clientId.slice(0, 200), scope: row.scope, redirectHost: grant.redirectHost } });
  return oauthJson(tokens);
}

async function refresh(b: Record<string, string>, clientId: string, origin: string): Promise<Response> {
  const raw = b.refresh_token;
  if (!raw) return oerr("invalid_request", "refresh_token is required");
  if (!raw.startsWith(REFRESH_PREFIX)) return INVALID_GRANT();
  const row = await findToken(raw, "refresh");
  if (!row || row.clientId !== clientId) return INVALID_GRANT();
  if (row.usedAt) {
    // 🔴 refresh token ที่หมุนไปแล้วถูกใช้อีก = รั่ว ⇒ เพิกถอนทั้งครอบครัว (การเชื่อม + โทเคนทุกใบ)
    await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "refresh_reuse" });
    return INVALID_GRANT();
  }
  if (row.revokedAt || row.expiresAt.getTime() <= Date.now()) return INVALID_GRANT();
  if (b.resource !== undefined) {
    const r = normalizeResource(b.resource, origin);
    if (!r || r !== row.resource) return oerr("invalid_target", "resource does not match the grant");
  }
  // ขอขอบเขตแคบลงได้ · กว้างกว่าเดิม = invalid_scope
  let scope = row.scope;
  if (b.scope !== undefined && b.scope.trim()) {
    const want = parseScope(b.scope);
    if (want.propose && !scopeAllowsPropose(row.scope)) return oerr("invalid_scope", "cannot widen the scope of this connection — reconnect to grant more");
    if (want.any) scope = scopeString(want.propose);
  }
  const grant = await prisma.mcpOAuthGrant.findFirst({ where: { id: row.grantId, tenantId: row.tenantId } });
  if (!grant || grant.revokedAt) return INVALID_GRANT();
  const claimed = await prisma.mcpOAuthToken.updateMany({ where: { id: row.id, usedAt: null, revokedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) {
    await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "refresh_reuse" });
    return INVALID_GRANT();
  }
  const can = await memberCanConnect(grant.userId, grant.tenantId);
  if (!can.ok) return INVALID_GRANT();
  const tokens = await issueTokens(prisma, { grantId: grant.id, tenantId: grant.tenantId, clientId, scope, resource: row.resource });
  return oauthJson(tokens);
}

/** RFC 7009 — ตอบ 200 เสมอเมื่อคำขอถูกรูป (ไม่บอกว่ามีโทเคนนี้ไหม) · refresh = ตัดการเชื่อมทั้งหมด · access = ใบนั้นใบเดียว */
export async function handleRevoke(req: Request): Promise<Response> {
  const lim = await limited(`oauth:rev:ip:${ipKey(clientIp(req))}`, LIMITS.revokePerIpPerMin);
  if (lim) return lim;
  const b = await readBody(req);
  if ("bad" in b) return oerr("invalid_request", b.bad);
  const cid = clientIdOf(req, b);
  if (cid === "conflict" || !cid) return oerr("invalid_client", "client_id is required", 401);
  const raw = b.token;
  if (!raw) return oerr("invalid_request", "token is required");
  const kind = raw.startsWith(REFRESH_PREFIX) ? "refresh" : raw.startsWith(ACCESS_PREFIX) ? "access" : null;
  if (kind) {
    const row = await findToken(raw, kind);
    if (row && row.clientId === cid) {
      if (kind === "refresh") await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "client_revoke" });
      else await prisma.mcpOAuthToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    }
  }
  return new Response(null, { status: 200, headers: { ...NO_STORE, ...CORS_HEADERS } });
}
