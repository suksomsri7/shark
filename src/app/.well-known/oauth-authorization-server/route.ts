// RFC 8414 — เมทาดาทาของเซิร์ฟเวอร์อนุญาตของ Leka MCP (src/lib/oauth/metadata.ts) · URL ทุกตัวจาก origin ตามแบบ ไม่ใช่หัว Host
import { metadataResponse } from "@/lib/oauth/metadata";
import { preflight } from "@/lib/oauth/token-endpoint";

export const dynamic = "force-dynamic";
export function GET(): Response {
  return metadataResponse("as");
}
export function OPTIONS(): Response {
  return preflight();
}
