// metadata.ts — เอกสารค้นพบ (discovery) ของ OAuth ของ Leka MCP
//   RFC 8414 Authorization Server Metadata  → /.well-known/oauth-authorization-server
//   RFC 9728 Protected Resource Metadata    → /.well-known/oauth-protected-resource และ /.well-known/oauth-protected-resource/api/v1/mcp
//   🔴 ทุก URL มาจาก origin ตามแบบ (config.oauthOrigin) — หัว Host / X-Forwarded-Host ของคำขอไม่มีผล
//   ไม่เสิร์ฟ /.well-known/openid-configuration: เราไม่ใช่ OpenID Provider (ไม่มี id_token/userinfo/jwks) — ลูกข่าย MCP ลอง RFC 8414 ก่อนเสมอ
import { CORS_HEADERS } from "./token-endpoint";
import { MCP_PATH, PATHS, SCOPES_SUPPORTED, mcpResource, oauthOrigin, prmUrl } from "./config";

export function authorizationServerMetadata(origin: string): Record<string, unknown> {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}${PATHS.authorize}`,
    token_endpoint: `${origin}${PATHS.token}`,
    registration_endpoint: `${origin}${PATHS.register}`,
    revocation_endpoint: `${origin}${PATHS.revoke}`,
    scopes_supported: [...SCOPES_SUPPORTED],
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    service_documentation: `${origin}/developers`,
  };
}

export function protectedResourceMetadata(origin: string): Record<string, unknown> {
  return {
    resource: mcpResource(origin),
    authorization_servers: [origin],
    scopes_supported: [...SCOPES_SUPPORTED],
    bearer_methods_supported: ["header"],
    resource_name: "Leka (เลขา)",
    resource_documentation: `${origin}/developers`,
  };
}

const META_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", ...CORS_HEADERS, "access-control-allow-methods": "GET, OPTIONS" };

export function metadataResponse(kind: "as" | "prm", requestPath?: string): Response {
  const o = oauthOrigin();
  if (!o.ok) return new Response(JSON.stringify({ error: "temporarily_unavailable", error_description: "OAuth is not configured on this server" }), { status: 503, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
  if (kind === "prm" && requestPath !== undefined && requestPath !== "" && requestPath !== MCP_PATH) {
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404, headers: { "content-type": "application/json; charset=utf-8" } });
  }
  const body = kind === "as" ? authorizationServerMetadata(o.origin) : protectedResourceMetadata(o.origin);
  return new Response(JSON.stringify(body), { status: 200, headers: META_HEADERS });
}

/** หัว WWW-Authenticate ของปลายทาง MCP (RFC 9728 §5.1 · RFC 6750 §3) — null เมื่อ OAuth ยังไม่ได้ตั้งค่า */
export function bearerChallenge(opts: { error?: "invalid_token" | "insufficient_scope"; description?: string; scope?: string } = {}): string | null {
  const o = oauthOrigin();
  if (!o.ok) return null;
  const q = (s: string) => s.replace(/["\\]/g, "");
  const parts = [`resource_metadata="${prmUrl(o.origin)}"`];
  if (opts.error) parts.unshift(`error="${opts.error}"`);
  if (opts.description) parts.push(`error_description="${q(opts.description)}"`);
  parts.push(`scope="${q(opts.scope ?? SCOPES_SUPPORTED.join(" "))}"`);
  return `Bearer ${parts.join(", ")}`;
}
