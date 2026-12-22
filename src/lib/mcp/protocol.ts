// protocol.ts — ชั้นโปรโตคอล MCP ที่ใช้ร่วมกันระหว่างตัวต่อบัญชี (/api/v1/account/mcp · ACC T6.12) และตัวต่อกลางของแพลตฟอร์ม (/api/v1/mcp · Leka MCP)
//
// ยกออกมาจาก `src/lib/modules/account/api/mcp.ts` (19 ธ.ค. · Leka MCP phase 1) — พฤติกรรมเดิมทุกไบต์:
//   JSON-RPC 2.0 · Streamable HTTP แบบไม่มีสถานะ (POST 1 ข้อความ → application/json) · notification/response จากลูกข่าย = 202 ไม่มีเนื้อ ·
//   GET/DELETE = 405 Allow: POST · ไม่รับ batch (ตัดออกใน 2025-06-18) · หัว MCP-Protocol-Version ที่ไม่รองรับ = 400 · initialize เจรจารุ่น
// ไฟล์นี้ไม่รู้จักคีย์/สิทธิ์/เครื่องมือ — ด่านของแต่ละปลายทางอยู่ที่ผู้เรียก
import { tenantDb } from "@/lib/core/db";
import { likeStartsWith } from "@/lib/core/ci-equals";

export const MCP_PROTOCOL_LATEST = "2025-06-18";
// Leka MCP รอบแก้ 20 ธ.ค. (B4) ▸ + 2025-11-25 (รุ่นสุดท้ายแบบ initialize — เพิ่มความสามารถแบบเลือกได้ ไม่ต้องเปลี่ยนอะไรที่เราใช้) ·
//   รุ่นที่ไม่รู้จักยังตอบ 2025-06-18 (MCP_PROTOCOL_LATEST) เหมือนเดิม · 2026-07-28 (ไม่มี initialize · server/discover บังคับ) ยังไม่รองรับ — ไม่ใส่ ◂
export const MCP_PROTOCOL_SUPPORTED = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
/** ห้องของคีย์สำหรับข้อเสนอจากผู้ช่วยภายนอก (ใช้ร่วมทั้งสองปลายทาง — คีย์เดียวกัน = ห้องเดียวกัน) */
export const MCP_CONVERSATION_TITLE = "ผู้ช่วยภายนอก (MCP)";

export type JsonRpcId = string | number | null;
type RpcMsg = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown; result?: unknown; error?: unknown };

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
export const rpcError = (id: JsonRpcId, code: number, message: string, data?: unknown, status = 200) =>
  json({ jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined ? { data } : {}) } }, status);
export const rpcResult = (id: JsonRpcId, result: unknown, headers: Record<string, string> = {}) => json({ jsonrpc: "2.0", id, result }, 200, headers);

export type McpToolAnnotations = { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean };
export type McpToolDef = { name: string; title: string; description: string; inputSchema: Record<string, unknown>; annotations: McpToolAnnotations };

/** คำขอ JSON-RPC ที่ผ่านชั้นโปรโตคอลแล้ว (มี id + method) */
export type McpRpcRequest = { id: JsonRpcId; method: string; params: Record<string, unknown> };

/**
 * อ่านคำขอ HTTP หนึ่งครั้ง → Response (ปฏิเสธ/202 ตามสเปก) หรือคำขอ JSON-RPC ที่ต้องตอบ
 * (ลำดับการตรวจเดิมของ ACC T6.12: วิธี HTTP → หัวรุ่น → JSON → batch → jsonrpc → method/id)
 */
export async function readMcpRequest(req: Request): Promise<Response | McpRpcRequest> {
  if (req.method !== "POST") return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "ใช้ POST เท่านั้น (เซิร์ฟเวอร์นี้ไม่เปิดสตรีม SSE และไม่มี session)" } }, 405, { allow: "POST" });
  const pv = req.headers.get("mcp-protocol-version")?.trim();
  if (pv && !(MCP_PROTOCOL_SUPPORTED as readonly string[]).includes(pv)) return rpcError(null, -32600, `ไม่รองรับ MCP-Protocol-Version ${pv}`, { supported: MCP_PROTOCOL_SUPPORTED }, 400);
  let msg: RpcMsg | RpcMsg[];
  try {
    msg = (await req.json()) as RpcMsg | RpcMsg[];
  } catch {
    return rpcError(null, -32700, "Parse error: เนื้อคำขอไม่ใช่ JSON");
  }
  if (Array.isArray(msg)) return rpcError(null, -32600, "Invalid Request: ไม่รับ JSON-RPC batch (MCP 2025-06-18)");
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return rpcError(null, -32600, "Invalid Request");
  const hasId = "id" in msg && (typeof msg.id === "string" || typeof msg.id === "number");
  const id: JsonRpcId = hasId ? (msg.id as string | number) : null;
  // response/notification จากลูกข่าย = รับทราบ (202 ไม่มีเนื้อ)
  if (typeof msg.method !== "string") return new Response(null, { status: 202 });
  if (!hasId) return new Response(null, { status: 202 });
  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;
  return { id, method: msg.method, params };
}

/** initialize: ขอรุ่นที่รองรับ = ใช้รุ่นนั้น · อื่น = รุ่นล่าสุด */
export function negotiateProtocolVersion(params: Record<string, unknown>): string {
  const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
  return (MCP_PROTOCOL_SUPPORTED as readonly string[]).includes(asked) ? asked : MCP_PROTOCOL_LATEST;
}

/** บทสนทนาของคีย์นี้สำหรับข้อเสนอจาก MCP (ใช้ต่อ · ไม่มี = สร้าง) — ห้องของคีย์ เจ้าของร้านเห็นและกดยืนยันได้ */
export async function mcpConversation(tenantId: string, aiActor: Parameters<typeof import("@/lib/ai/conversation-owner").newConversationId>[0]["actor"], keyName: string): Promise<string> {
  const { newConversationId } = await import("@/lib/ai/conversation-owner");
  const db = tenantDb({ tenantId });
  const prefix = newConversationId({ tenantId, actor: aiActor }).slice(0, -24);
  const title = `${MCP_CONVERSATION_TITLE} · ${keyName}`.slice(0, 120);
  const found = await db.aiConversation.findFirst({ where: { title, deletedAt: null, id: likeStartsWith(prefix) }, orderBy: { updatedAt: "desc" }, select: { id: true } });
  if (found) return found.id;
  return (await db.aiConversation.create({ data: { id: newConversationId({ tenantId, actor: aiActor }), tenantId, title } })).id;
}

/** คีย์เปิด MCP ไหม (เจ้าของร้านเปิดต่อคีย์) — คืนชื่อคีย์ไว้ใช้เป็นร่องรอย */
export async function mcpKeyEnabled(tenantId: string, keyId: string | undefined): Promise<{ ok: boolean; name: string }> {
  if (!keyId) return { ok: false, name: "" };
  const k = await tenantDb({ tenantId }).apiKey.findFirst({ where: { id: keyId }, select: { mcpEnabledAt: true, name: true } });
  return { ok: !!k?.mcpEnabledAt, name: k?.name ?? "" };
}
