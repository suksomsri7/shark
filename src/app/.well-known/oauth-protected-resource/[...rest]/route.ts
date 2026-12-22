// RFC 9728 §3.1 — เมทาดาทาของ resource แบบต่อ path: /.well-known/oauth-protected-resource/api/v1/mcp (ตัวที่หัว WWW-Authenticate ชี้) · path อื่น = 404
import { metadataResponse } from "@/lib/oauth/metadata";
import { preflight } from "@/lib/oauth/token-endpoint";

export const dynamic = "force-dynamic";
export async function GET(_req: Request, ctx: { params: Promise<{ rest: string[] }> }): Promise<Response> {
  const { rest } = await ctx.params;
  return metadataResponse("prm", `/${(rest ?? []).join("/")}`);
}
export function OPTIONS(): Response {
  return preflight();
}
