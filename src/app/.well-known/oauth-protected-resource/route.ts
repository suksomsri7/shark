// RFC 9728 — เมทาดาทาของ resource (ปลายทาง MCP /api/v1/mcp) แบบที่ราก (ลูกข่ายลองหลังแบบมี path)
import { metadataResponse } from "@/lib/oauth/metadata";
import { preflight } from "@/lib/oauth/token-endpoint";

export const dynamic = "force-dynamic";
export function GET(): Response {
  return metadataResponse("prm");
}
export function OPTIONS(): Response {
  return preflight();
}
