// POST /api/oauth/register — RFC 7591 Dynamic Client Registration ของ Leka MCP (public client เท่านั้น · เพดานต่อ IP/วัน · src/lib/oauth/clients.ts)
import { registerClient } from "@/lib/oauth/clients";
import { clientIp, oauthJson, preflight } from "@/lib/oauth/token-endpoint";
import { oauthOrigin } from "@/lib/oauth/config";

export const dynamic = "force-dynamic";
export async function POST(req: Request): Promise<Response> {
  if (!oauthOrigin().ok) return oauthJson({ error: "temporarily_unavailable", error_description: "OAuth is not configured on this server" }, 503);
  const ct = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!ct.includes("application/json")) return oauthJson({ error: "invalid_client_metadata", error_description: "send the client metadata as application/json" }, 400);
  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > 16_384) return oauthJson({ error: "invalid_client_metadata", error_description: "metadata too large" }, 400);
    body = JSON.parse(text);
  } catch {
    return oauthJson({ error: "invalid_client_metadata", error_description: "invalid JSON" }, 400);
  }
  const r = await registerClient(body, clientIp(req));
  return oauthJson(r.json, r.status, r.headers ?? {});
}
export function OPTIONS(): Response {
  return preflight();
}
