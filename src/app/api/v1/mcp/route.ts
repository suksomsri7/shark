// /api/v1/mcp — Leka MCP: ปลายทาง MCP กลางของแพลตฟอร์ม (Streamable HTTP · ไม่มีสถานะ) · ตรรกะทั้งหมดอยู่ที่ src/lib/mcp/server.ts
//   ตัวต่อบัญชีเดิม /api/v1/account/mcp ยังอยู่ตามเดิม (src/lib/modules/account/api/mcp.ts)
import { handleLekaMcp } from "@/lib/mcp/server";

export async function POST(req: Request): Promise<Response> {
  return handleLekaMcp(req);
}
export async function GET(req: Request): Promise<Response> {
  return handleLekaMcp(req);
}
export async function DELETE(req: Request): Promise<Response> {
  return handleLekaMcp(req);
}
