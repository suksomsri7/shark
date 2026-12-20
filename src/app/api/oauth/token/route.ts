// POST /api/oauth/token — แลกรหัสอนุญาต (PKCE S256) / หมุน refresh token ของ Leka MCP (src/lib/oauth/token-endpoint.ts)
import { handleToken, preflight } from "@/lib/oauth/token-endpoint";

export const dynamic = "force-dynamic";
export async function POST(req: Request): Promise<Response> {
  return handleToken(req);
}
export function OPTIONS(): Response {
  return preflight();
}
