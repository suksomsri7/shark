// token-endpoint.ts — POST /api/oauth/token (แลกรหัส · หมุน refresh) + POST /api/oauth/revoke (RFC 7009) ของ OAuth ของ Leka MCP
//
//   รับ application/x-www-form-urlencoded (RFC 6749 §4.1.3 · Claude ส่งแบบนี้) · ตอบ JSON + Cache-Control: no-store
//   ลูกข่ายสาธารณะ: client_id ในเนื้อคำขอ (หรือ HTTP Basic ที่มีแค่ client_id) — ไม่มี client_secret ให้ตรวจ ⇒ PKCE คือสิ่งพิสูจน์
//   CORS: `*` ไม่มี credentials — ปลายทางนี้ไม่อ่านคุกกี้เลย (โทเคน/รหัสอยู่ในเนื้อคำขอ) ⇒ ลูกข่ายบนเบราว์เซอร์เรียกได้โดยไม่เปิดช่อง CSRF
//   เพดาน: ต่อ IP 300/นาที (ก่อนทุกอย่าง) · ต่อ client_id (DCR 60 · CIMD 1200)/นาที นับเฉพาะคำขอที่รหัส/refresh เป็นของลูกข่ายนั้นจริง (A5)
//         (ถังใน Postgres ข้าม instance) — ดูเหตุผลที่ config.LIMITS
//   refresh ที่หมุนแล้วจากลูกข่ายเดิมภายใน 30 วิ = invalid_grant ไม่ตัดการเชื่อม (B2) · แลกรหัส = transaction เดียว (A11)
//   🔴 ทุกความผิดของรหัส/refresh = invalid_grant คำเดียว (ไม่บอกว่าผิดเพราะอะไร) · ไม่มีค่าโทเคน/รหัส/verifier ใน log ใด ๆ
import { prisma } from "@/lib/core/db";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { writeAudit } from "@/lib/core/audit";
import { LIMITS, REFRESH_GRACE_MS, REFRESH_PREFIX, ACCESS_PREFIX, TOKEN_SWEEP_AFTER_MS, normalizeResource, oauthOrigin, parseScope, scopeAllowsPropose, scopeString } from "./config";
import { grantTooOld, skillsOfJson } from "./grants";
import { hrConsentWider } from "@/lib/modules/hr/api/consent"; // HRAPI-FINAL-FIX (F4) ◂
import { grantBeforeRejoin, revokeGrantsInTx } from "./revoke";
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
  // A5 ▸ ลูกข่ายต้องมีจริงก่อน (ไม่สร้างแถวถังจากสตริงที่ผู้โจมตีเลือก) · ถังต่อลูกข่ายนับเฉพาะ "ความพยายามที่เป็นไปได้"
  //   (รหัส/refresh ที่ส่งมามีอยู่จริงและเป็นของลูกข่ายนี้) — ขยะที่อ้าง client_id ร่วมของ Claude Code จึงกินถังของผู้ใช้จริงไม่ได้
  const client = await clientFromDb(cid);
  if (!client) return oerr("invalid_client", "unknown client_id", 401);
  const gt = b.grant_type;
  if (gt === "authorization_code") return exchangeCode(b, client.clientId, client.name || redirectHostOf(client.redirectUris[0] ?? ""), o.origin);
  if (gt === "refresh_token") return refresh(b, client.clientId, o.origin);
  if (!gt) return oerr("invalid_request", "grant_type is required");
  return oerr("unsupported_grant_type", "only authorization_code and refresh_token are supported");
}

/** ถังต่อลูกข่าย (เรียกหลังพบว่ารหัส/refresh ที่ส่งมาเป็นของลูกข่ายนี้จริง · client_id ตรวจแล้วว่ามีในฐาน) */
const chargeClient = (clientId: string) => limited(`oauth:tok:cl:${hashSecret(clientId).slice(0, 32)}`, clientId.startsWith("https://") ? LIMITS.tokenPerCimdClientPerMin : LIMITS.tokenPerDcrClientPerMin);

const INVALID_GRANT = () => oerr("invalid_grant", "the authorization code or refresh token is invalid, expired, revoked, or was issued to another client");
/** สัญญาณภายใน transaction: รหัสถูกอ้างไปแล้วโดยคำขออื่น */
class CodeAlreadyUsed extends Error {}

/** ทำให้รหัสใช้ไม่ได้อีก (ความพยายามที่ผิด = เผารหัส · ใช้ครั้งเดียว) */
const burnCode = (id: string) => prisma.mcpOAuthCode.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } }).catch(() => undefined);

async function exchangeCode(b: Record<string, string>, clientId: string, clientName: string, origin: string): Promise<Response> {
  if (!b.code || !b.redirect_uri || !b.code_verifier) return oerr("invalid_request", "code, redirect_uri and code_verifier are required");
  const h = hashSecret(b.code);
  const row = await prisma.mcpOAuthCode.findUnique({ where: { codeHash: h } });
  // รหัสไม่มี / เป็นของลูกข่ายอื่น ⇒ invalid_grant เฉย ๆ (ไม่แตะรหัส ไม่นับถังของลูกข่าย)
  if (!row || row.clientId !== clientId) return INVALID_GRANT();
  const cLimit = await chargeClient(clientId);
  if (cLimit) return cLimit;
  if (row.usedAt) {
    // รหัสถูกใช้ไปแล้ว ⇒ ถือว่ารั่ว: เพิกถอนการเชื่อมที่เกิดจากรหัสนี้ (OAuth 2.1 §4.1.3)
    if (row.grantId) await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "code_reuse" });
    return INVALID_GRANT();
  }
  if (row.expiresAt.getTime() <= Date.now() || row.redirectUri !== b.redirect_uri || !pkceOk(b.code_verifier, row.codeChallenge)) {
    await burnCode(row.id);
    return INVALID_GRANT();
  }
  if (b.resource !== undefined) {
    const r = normalizeResource(b.resource, origin);
    if (!r || r !== row.resource) {
      await burnCode(row.id);
      return oerr("invalid_target", "resource does not match the authorization request");
    }
  }
  const can = await memberCanConnect(row.userId, row.tenantId);
  if (!can.ok) {
    await burnCode(row.id);
    return INVALID_GRANT();
  }
  // A10 ▸ เพดานการเชื่อมต่อคนต่อร้าน: เต็ม ⇒ ตัดการเชื่อมที่ไม่ได้ใช้นานที่สุดให้มีที่ (ไม่ปฏิเสธ — คนเพิ่งกดอนุญาตเอง)
  await makeRoomForGrant(row.tenantId, row.userId);
  const client = await clientFromDb(clientId);
  // A11 ▸ อ้างรหัส + สร้างการเชื่อม + ผูกรหัส + ออกโทเคน ใน transaction เดียว:
  //   คำขอซ้ำ/แข่งกันรอแถวรหัสจนอันแรก commit แล้วเห็น usedAt + grantId เสมอ (⇒ เพิกถอนได้ทุกครั้ง) · ล้มกลางทาง = ไม่เหลืออะไร (รหัสยังไม่ถูกใช้)
  let out: { grantId: string; redirectHost: string; tokens: Awaited<ReturnType<typeof issueTokens>> };
  try {
    out = await prisma.$transaction(async (tx) => {
      const claimed = await tx.mcpOAuthCode.updateMany({ where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw new CodeAlreadyUsed();
      const grant = await tx.mcpOAuthGrant.create({
        data: {
          tenantId: row.tenantId,
          userId: row.userId,
          clientId,
          clientName: clientName.slice(0, 100) || "แอปภายนอก",
          redirectHost: redirectHostOf(row.redirectUri),
          scope: row.scope,
          resource: row.resource,
          ...(row.skills !== null && row.skills !== undefined ? { skills: row.skills as never } : {}),
        },
      });
      await tx.mcpOAuthCode.update({ where: { id: row.id }, data: { grantId: grant.id } });
      // HRAPI-FINAL-FIX (F4) ▸ เชื่อมแอปเดิมใหม่โดยเอาติ๊กงานบุคคลออก (หรือเหลืออ่านอย่างเดียว) = ถอนความยินยอมเดิม ⇒ ตัดการเชื่อมเก่าของ (แอป · คน · ร้าน) นี้
      //   ที่ยังถืองานบุคคลกว้างกว่าชุดใหม่ ในธุรกรรมเดียวกัน (เดิมโทเคนชุดเก่าอ่านสลิปต่อได้ถึง 1 ปี) ◂
      // HRAPI-INT-3 X6 ▸ แอปที่ลบแล้วเพิ่มใหม่ลงทะเบียนเป็นลูกข่ายใหม่ (client_id ใหม่ทุกครั้ง) ⇒ นับชื่อแอปเดียวกันที่เรียกกลับโฮสต์เดียวกันเป็นแอปเดิมด้วย ◂
      const before = await tx.mcpOAuthGrant.findMany({ where: { tenantId: row.tenantId, userId: row.userId, OR: [{ clientId }, { clientName: grant.clientName, redirectHost: grant.redirectHost }], revokedAt: null, id: { not: grant.id } }, select: { id: true, skills: true, scope: true } });
      const now = { skills: skillsOfJson(row.skills), propose: scopeAllowsPropose(row.scope) };
      const wider = before.filter((g) => hrConsentWider({ skills: skillsOfJson(g.skills), propose: scopeAllowsPropose(g.scope) }, now)).map((g) => g.id);
      if (wider.length) await revokeGrantsInTx(tx, { tenantId: row.tenantId, userId: row.userId, ids: wider }, { actorId: row.userId, reason: "hr_consent_narrowed" });
      const tokens = await issueTokens(tx, { grantId: grant.id, tenantId: row.tenantId, clientId, scope: row.scope, resource: row.resource, grantCreatedAt: grant.createdAt });
      return { grantId: grant.id, redirectHost: grant.redirectHost, tokens };
    });
  } catch (e) {
    if (!(e instanceof CodeAlreadyUsed)) throw e;
    const again = await prisma.mcpOAuthCode.findUnique({ where: { id: row.id }, select: { grantId: true, tenantId: true } });
    if (again?.grantId) await revokeGrantFamily(again.tenantId, again.grantId, { userId: null, reason: "code_reuse" });
    return INVALID_GRANT();
  }
  await touchClient(clientId);
  await writeAudit({ tenantId: row.tenantId, actorId: row.userId, action: "mcp.oauth.connect", targetType: "McpOAuthGrant", targetId: out.grantId, after: { client: client?.name || clientName, clientId: clientId.slice(0, 200), scope: row.scope, redirectHost: out.redirectHost, skills: row.skills ?? null } });
  // A10 ▸ ล้างโทเคนที่หมดอายุเกิน 7 วัน (ฉวยโอกาส · ล้มไม่เป็นไร)
  await prisma.mcpOAuthToken.deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - TOKEN_SWEEP_AFTER_MS) } } }).catch(() => undefined);
  return oauthJson(out.tokens);
}

/** A10 ▸ คนนี้มีการเชื่อมที่ยังใช้งานในร้านนี้ครบเพดานแล้ว ⇒ ตัดอันที่ไม่ได้ใช้นานที่สุด (lastUsedAt ว่าง = นับจากวันเชื่อม) + audit */
async function makeRoomForGrant(tenantId: string, userId: string): Promise<void> {
  const live = await prisma.mcpOAuthGrant.findMany({ where: { tenantId, userId, revokedAt: null }, select: { id: true, clientName: true, createdAt: true, lastUsedAt: true } });
  const over = live.length - (LIMITS.grantsPerUserPerTenant - 1);
  if (over <= 0) return;
  const oldest = live.sort((a, b) => (a.lastUsedAt ?? a.createdAt).getTime() - (b.lastUsedAt ?? b.createdAt).getTime()).slice(0, over);
  for (const g of oldest) {
    await revokeGrantFamily(tenantId, g.id, { userId: null, reason: "cap" });
    await writeAudit({ tenantId, actorType: "SYSTEM", action: "mcp.oauth.revoke", targetType: "McpOAuthGrant", targetId: g.id, after: { client: g.clientName, ofUser: userId, reason: "cap", cap: LIMITS.grantsPerUserPerTenant } });
  }
}

async function refresh(b: Record<string, string>, clientId: string, origin: string): Promise<Response> {
  const raw = b.refresh_token;
  if (!raw) return oerr("invalid_request", "refresh_token is required");
  if (!raw.startsWith(REFRESH_PREFIX)) return INVALID_GRANT();
  const row = await findToken(raw, "refresh");
  if (!row) return INVALID_GRANT();
  if (row.clientId !== clientId) {
    // refresh ของลูกข่ายอื่น: ถ้าเป็นใบที่หมุนไปแล้ว = รั่วแน่ ⇒ เพิกถอนทั้งครอบครัว (B2) · ใบที่ยังใช้ได้ = ปฏิเสธเฉย ๆ · ไม่นับถังของลูกข่ายนี้
    if (row.usedAt) await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "refresh_reuse" });
    return INVALID_GRANT();
  }
  const cLimit = await chargeClient(clientId);
  if (cLimit) return cLimit;
  if (row.usedAt) return reusedRefresh(row);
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
  if (grantTooOld(grant.createdAt)) {
    // A10 ▸ ครบอายุสูงสุดของการเชื่อม ⇒ ต้องอนุญาตใหม่
    await revokeGrantFamily(grant.tenantId, grant.id, { userId: null, reason: "max_age" });
    return INVALID_GRANT();
  }
  const claimed = await prisma.mcpOAuthToken.updateMany({ where: { id: row.id, usedAt: null, revokedAt: null }, data: { usedAt: new Date() } });
  if (claimed.count !== 1) {
    const now = await prisma.mcpOAuthToken.findUnique({ where: { id: row.id } });
    return now ? reusedRefresh(now) : INVALID_GRANT();
  }
  const can = await memberCanConnect(grant.userId, grant.tenantId);
  if (!can.ok) return INVALID_GRANT();
  // HRAPI-FINAL-FIX (F5) ▸ การเชื่อมที่เกิดก่อนการกลับเข้าร้านครั้งนี้ ไม่ฟื้นด้วยการรีเฟรช ◂
  const m = await prisma.membership.findUnique({ where: { userId_tenantId: { userId: grant.userId, tenantId: grant.tenantId } }, select: { acceptedAt: true } });
  if (!m?.acceptedAt || grantBeforeRejoin(grant.createdAt, m.acceptedAt)) {
    await revokeGrantFamily(grant.tenantId, grant.id, { userId: null, reason: "membership_removed" });
    return INVALID_GRANT();
  }
  const tokens = await issueTokens(prisma, { grantId: grant.id, tenantId: grant.tenantId, clientId, scope, resource: row.resource, grantCreatedAt: grant.createdAt });
  return oauthJson(tokens);
}

/**
 * refresh ที่หมุนไปแล้วถูกส่งมาอีกโดยลูกข่ายเดิม (B2):
 *   ภายใน 30 วินาทีหลังหมุน = คำขอขนานของลูกข่ายเอง (อีกคำขอได้คู่ใหม่ไปแล้ว) ⇒ invalid_grant เฉย ๆ ไม่ตัดการเชื่อม ไม่ออกโทเคน
 *   เกินนั้น = ถือว่ารั่ว ⇒ เพิกถอนทั้งครอบครัว (การเชื่อม + โทเคนทุกใบ)
 */
async function reusedRefresh(row: { tenantId: string; grantId: string; usedAt: Date | null; revokedAt: Date | null }): Promise<Response> {
  const inGrace = !!row.usedAt && !row.revokedAt && Date.now() - row.usedAt.getTime() <= REFRESH_GRACE_MS;
  if (!inGrace) await revokeGrantFamily(row.tenantId, row.grantId, { userId: null, reason: "refresh_reuse" });
  return INVALID_GRANT();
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
