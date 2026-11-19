// /api/v1/account/mcp — ACC T6.12 ตัวต่อ MCP (Streamable HTTP · ไม่มีสถานะ) ของบัญชี · ตรรกะทั้งหมดอยู่ที่ src/lib/modules/account/api/mcp.ts
//   route คงที่ชนะ catch-all `[...path]` (ไม่มี op REST ที่ path /mcp)
import { handleMcp } from "@/lib/modules/account/api/mcp";

export async function POST(req: Request): Promise<Response> {
  return handleMcp(req);
}
export async function GET(req: Request): Promise<Response> {
  return handleMcp(req);
}
export async function DELETE(req: Request): Promise<Response> {
  return handleMcp(req);
}
