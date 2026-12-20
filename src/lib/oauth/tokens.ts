// tokens.ts — รหัส/โทเคนของ OAuth ของ Leka MCP: สุ่ม 256 บิต · เก็บ sha256 เท่านั้น · เทียบแบบเวลาคงที่
//   access 1 ชม. · refresh 60 วัน (หมุนทุกครั้ง · ใช้ซ้ำ = เพิกถอนทั้งการเชื่อม) · การเชื่อม (grant) = ครอบครัวของโทเคน
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/core/db";
import { ACCESS_PREFIX, ACCESS_TTL_MS, GRANT_MAX_AGE_MS, REFRESH_PREFIX, REFRESH_TTL_MS } from "./config";

/** สุ่ม 32 ไบต์ (256 บิต) + แท็ก */
export const newSecret = (prefix: string) => `${prefix}${randomBytes(32).toString("base64url")}`;
export const hashSecret = (raw: string) => createHash("sha256").update(raw).digest("hex");

/** เทียบ hex สองค่าแบบเวลาคงที่ */
export function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** PKCE S256: base64url(sha256(verifier)) === challenge (เวลาคงที่) · verifier ต้อง 43–128 ตัวจากชุดที่ RFC 7636 กำหนด */
export function pkceOk(verifier: unknown, challenge: string): boolean {
  if (typeof verifier !== "string" || !/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const got = createHash("sha256").update(verifier).digest("base64url");
  const a = Buffer.from(got);
  const b = Buffer.from(challenge);
  return a.length === b.length && timingSafeEqual(a, b);
}
export const CHALLENGE_RE = /^[A-Za-z0-9\-_]{43}$/;

export type IssuedTokens = { access_token: string; token_type: "Bearer"; expires_in: number; refresh_token: string; scope: string };

/** ออก access + refresh ใหม่ของการเชื่อมนี้ (ใน transaction ของผู้เรียกได้) · refresh ไม่เกินอายุสูงสุดของการเชื่อม (A10 · grantCreatedAt + 365 วัน) */
export async function issueTokens(
  db: Pick<typeof prisma, "mcpOAuthToken">,
  g: { grantId: string; tenantId: string; clientId: string; scope: string; resource: string; grantCreatedAt?: Date },
  now = Date.now(),
): Promise<IssuedTokens> {
  const grantEnd = g.grantCreatedAt ? g.grantCreatedAt.getTime() + GRANT_MAX_AGE_MS : Infinity;
  const access = newSecret(ACCESS_PREFIX);
  const refresh = newSecret(REFRESH_PREFIX);
  const base = { grantId: g.grantId, tenantId: g.tenantId, clientId: g.clientId, scope: g.scope, resource: g.resource };
  const accessEnd = Math.min(now + ACCESS_TTL_MS, grantEnd);
  await db.mcpOAuthToken.create({ data: { ...base, kind: "access", tokenHash: hashSecret(access), expiresAt: new Date(accessEnd) } });
  await db.mcpOAuthToken.create({ data: { ...base, kind: "refresh", tokenHash: hashSecret(refresh), expiresAt: new Date(Math.min(now + REFRESH_TTL_MS, grantEnd)) } });
  return { access_token: access, token_type: "Bearer", expires_in: Math.max(1, Math.floor((accessEnd - now) / 1000)), refresh_token: refresh, scope: g.scope };
}

/** หาโทเคนด้วย hash (index ตรง) แล้วเทียบ hash ซ้ำแบบเวลาคงที่ */
export async function findToken(raw: string, kind: "access" | "refresh") {
  const h = hashSecret(raw);
  const row = await prisma.mcpOAuthToken.findUnique({ where: { tokenHash: h } });
  if (!row || row.kind !== kind || !sameHex(row.tokenHash, h)) return null;
  return row;
}

/** เพิกถอนการเชื่อม + โทเคนทุกใบของมัน (ไม่ throw ถ้าเพิกถอนไปแล้ว) */
export async function revokeGrantFamily(tenantId: string, grantId: string, by: { userId: string | null; reason: string }): Promise<boolean> {
  const now = new Date();
  const [g] = await prisma.$transaction([
    prisma.mcpOAuthGrant.updateMany({ where: { id: grantId, tenantId, revokedAt: null }, data: { revokedAt: now, revokedById: by.userId, revokeReason: by.reason } }),
    prisma.mcpOAuthToken.updateMany({ where: { grantId, tenantId, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  return g.count > 0;
}
