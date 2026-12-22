// POST /api/oauth/revoke — RFC 7009 ของ Leka MCP (refresh = ตัดการเชื่อมทั้งหมด · access = ใบเดียว)
import { handleRevoke, preflight } from "@/lib/oauth/token-endpoint";

export const dynamic = "force-dynamic";
export async function POST(req: Request): Promise<Response> {
  return handleRevoke(req);
}
export function OPTIONS(): Response {
  return preflight();
}
