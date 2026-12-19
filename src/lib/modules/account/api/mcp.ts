// mcp.ts — ACC T6.12 ตัวต่อ MCP ของบัญชี (ledger/wo-notes/T6.12.md)
//
// เซิร์ฟเวอร์ Model Context Protocol บน "ทะเบียนคำสั่งบัญชีเดิม" (ACCOUNT_OPS → เครื่องมือของเลขา) — ไม่มีรายการเครื่องมือชุดที่สอง
//   • สเปกที่ตาม: MCP revision 2025-06-18 (ค่า LATEST_PROTOCOL_VERSION ของ SDK ที่มากับ next ใน node_modules/next/dist/compiled/@modelcontextprotocol/sdk)
//     JSON-RPC 2.0 · transport "Streamable HTTP" แบบไม่มีสถานะ: POST = 1 ข้อความ JSON-RPC → ตอบ application/json (ไม่เปิดสตรีม SSE)
//     notification/response จากลูกข่าย = 202 ไม่มีเนื้อ · GET/DELETE = 405 (ไม่มีสตรีมฝั่งเซิร์ฟเวอร์ · ไม่มี session) · ไม่รับ batch (ตัดออกใน 2025-06-18)
//     หัว MCP-Protocol-Version ที่ไม่รองรับ = 400 · initialize เจรจารุ่น (ขอรุ่นที่รองรับ = ใช้รุ่นนั้น · อื่น = รุ่นล่าสุด)
//   • ด่านเดียวกับ REST: Authorization: Bearer <คีย์ API> + X-Shark-System (requireApi ต่อ op — คีย์ · เล่ม · เพดานอัตรา · scope)
//     + คีย์ต้อง "เปิดใช้ MCP" (ApiKey.mcpEnabledAt) โดยเจ้าของร้าน
//   • tools/list = เครื่องมือบัญชีที่ scope ของคีย์ทำได้ (และระดับต่อระบบของร้านไม่ปิด) · tools/call ผ่าน runTool ทางเดียวกับ /api/v1/ai/tools:
//     อ่าน = ทำทันที · เขียน/อันตราย = ข้อเสนอ (รั้ว T7.6 ทุกข้อ) ให้คนยืนยันใน SHARK — โมเดลภายนอกเขียนเองไม่ได้ · `acknowledge` จากลูกข่ายถูกตัดทิ้ง
//     ร่องรอย: `_fence.external` → AuditLog "ผ่านผู้ช่วยภายนอก <ชื่อคีย์>"
import { tenantDb } from "@/lib/core/db";
import { likeStartsWith } from "@/lib/core/ci-equals";
import { requireApi } from "@/lib/api/require";
import { newRequestId } from "@/lib/api/respond";
import type { ApiOp } from "@/lib/api/op";
import { ACCOUNT_OPS } from "./registry";
import { ACCOUNT_API_CONFIG } from "./require";
import { accountToolInfos, accountToolAllowedForScopes } from "@/lib/ai/account-ops";

export const MCP_PROTOCOL_LATEST = "2025-06-18";
export const MCP_PROTOCOL_SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
export const MCP_SERVER_INFO = { name: "shark-account", title: "SHARK บัญชี", version: "1.0.0" };
export const MCP_CONVERSATION_TITLE = "ผู้ช่วยภายนอก (MCP)";
const MCP_INSTRUCTIONS =
  "SHARK accounting book of one Thai shop. Read tools return data at once. Every tool that would change the books only creates a proposal that a person in the shop must confirm inside SHARK; say so and never claim it is done. Legal warnings are acknowledged only by that person. Tax figures are drafts for the shop's accountant, not legal advice. ข้อมูลภาษาไทย.";

type JsonRpcId = string | number | null;
type RpcMsg = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown; result?: unknown; error?: unknown };

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
const rpcError = (id: JsonRpcId, code: number, message: string, data?: unknown, status = 200) => json({ jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined ? { data } : {}) } }, status);
const rpcResult = (id: JsonRpcId, result: unknown, headers: Record<string, string> = {}) => json({ jsonrpc: "2.0", id, result }, 200, headers);

const PING_OP: ApiOp = ACCOUNT_OPS.find((o) => o.id === "ping")!;
const opOfTool = (name: string): ApiOp | undefined => ACCOUNT_OPS.find((o) => o.tool?.name === name);

/** ข้อความผิดของด่าน REST (Response ของ requireApi) → JSON-RPC error พร้อม HTTP status เดิม (401/403/429) */
async function gateFail(res: Response, id: JsonRpcId): Promise<Response> {
  let body: Record<string, unknown> = {};
  try {
    body = (await res.json()) as Record<string, unknown>;
  } catch {}
  const err = (body.error ?? body) as Record<string, unknown>;
  const headers: Record<string, string> = {};
  for (const h of ["retry-after", "x-ratelimit-limit", "x-ratelimit-remaining"]) {
    const v = res.headers.get(h);
    if (v) headers[h] = v;
  }
  if (res.status === 401) headers["www-authenticate"] = 'Bearer realm="shark-account"';
  return json({ jsonrpc: "2.0", id, error: { code: -32001, message: String(err.message_th ?? err.message ?? "ไม่ผ่านการตรวจสิทธิ์"), data: { status: res.status, code: err.code ?? null } } }, res.status, headers);
}

/** คีย์เปิด MCP ไหม (เจ้าของร้านเปิดต่อคีย์ที่หน้าตั้งค่า › การเชื่อมต่อ › แอปภายนอก/API) */
async function mcpEnabled(tenantId: string, keyId: string | undefined): Promise<{ ok: boolean; name: string }> {
  if (!keyId) return { ok: false, name: "" };
  const k = await tenantDb({ tenantId }).apiKey.findFirst({ where: { id: keyId }, select: { mcpEnabledAt: true, name: true } });
  return { ok: !!k?.mcpEnabledAt, name: k?.name ?? "" };
}

export type McpToolDef = { name: string; title: string; description: string; inputSchema: Record<string, unknown>; annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean } };

/** เครื่องมือที่คีย์ (scope) นี้เห็น — ตรงทะเบียน · ไม่มี scope = ไม่เห็น */
export function mcpToolsForScopes(scopes: string[], blocked: (name: string) => boolean = () => false): McpToolDef[] {
  return accountToolInfos()
    .filter((t) => accountToolAllowedForScopes(t.name, scopes) && !blocked(t.name))
    .map((t) => {
      const op = ACCOUNT_OPS.find((o) => o.id === t.opId);
      return {
        name: t.name,
        title: op?.label ?? t.name,
        description: t.write ? `${t.description} [Creates a proposal only — a person confirms it in SHARK.]` : t.description,
        inputSchema: { type: "object", ...(t.parameters as Record<string, unknown>) },
        annotations: { readOnlyHint: !t.write && !t.batch, destructiveHint: t.danger, idempotentHint: !t.write, openWorldHint: false },
      };
    });
}

/** จุดเข้าเดียวของ /api/v1/account/mcp */
export async function handleMcp(req: Request): Promise<Response> {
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

  // ── ด่านคีย์ (ทางเดียวกับ REST) ──
  const requestId = newRequestId();
  const params0 = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;
  // tools/call = ด่านของ op นั้นตรง ๆ (ถังเพดานอัตราเดียวกับ REST: read/write/report · นับครั้งเดียวต่อคำขอ) · อื่น ๆ = ด่านของ GET /ping
  const callOp = msg.method === "tools/call" && typeof params0.name === "string" ? opOfTool(params0.name) : undefined;
  const gate = await requireApi(req, callOp ?? PING_OP, ACCOUNT_API_CONFIG, requestId);
  if (!gate.ok) {
    // สิทธิ์ของคีย์ไม่ถึงเครื่องมือนั้น = ผลของเครื่องมือที่เป็น error (ไม่ตัดการเชื่อมต่อ) · คีย์ผิด/หมดอายุ/ชนเพดาน = HTTP status เดิมของ REST
    if (callOp && gate.response.status === 403) {
      const b = (await gate.response.clone().json().catch(() => ({}))) as Record<string, unknown>;
      const e = (b.error ?? {}) as Record<string, unknown>;
      if (e.code === "scope_missing") return rpcResult(id, { content: [{ type: "text", text: `คีย์นี้ไม่มีสิทธิ์ใช้เครื่องมือนี้ (ต้องการ ${callOp.action})` }], isError: true });
    }
    return gateFail(gate.response, id);
  }
  const actor = gate.actor;
  const en = await mcpEnabled(actor.tenantId, actor.keyId);
  if (!en.ok) return json({ jsonrpc: "2.0", id, error: { code: -32001, message: "คีย์นี้ยังไม่ได้เปิดใช้กับผู้ช่วย AI ภายนอก (MCP) — เจ้าของร้านเปิดได้ที่ ตั้งค่า › การเชื่อมต่อ › แอปภายนอก/API", data: { status: 403, code: "mcp_not_enabled" } } }, 403);

  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;
  const method = msg.method;

  if (method === "initialize") {
    const asked = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
    const protocolVersion = (MCP_PROTOCOL_SUPPORTED as readonly string[]).includes(asked) ? asked : MCP_PROTOCOL_LATEST;
    return rpcResult(id, { protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: MCP_SERVER_INFO, instructions: MCP_INSTRUCTIONS });
  }
  if (method === "ping") return rpcResult(id, {});

  const { getAccess } = await import("@/lib/ai/secretary/access");
  const { toolVerdict } = await import("@/lib/ai/tool-access");
  const { aiApiKeyActor } = await import("@/lib/ai/actor");
  const aiActor = aiApiKeyActor({ tenantId: actor.tenantId, keyId: actor.keyId!, scopes: actor.scopes, systemId: actor.systemId });
  const access = await getAccess(actor.tenantId);
  const blocked = (name: string) => !toolVerdict(aiActor, name, { access }).ok;

  if (method === "tools/list") return rpcResult(id, { tools: mcpToolsForScopes(actor.scopes, blocked) });

  if (method === "tools/call") {
    const name = typeof params.name === "string" ? params.name : "";
    const op = opOfTool(name);
    if (!op) return rpcError(id, -32602, `ไม่รู้จักเครื่องมือ "${name}"`);
    if (!accountToolAllowedForScopes(name, actor.scopes) || blocked(name)) {
      return rpcResult(id, { content: [{ type: "text", text: `คีย์นี้ไม่มีสิทธิ์ใช้เครื่องมือนี้ (ต้องการ ${op.action})` }], isError: true });
    }
    const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? (params.arguments as Record<string, unknown>) : {};
    const { runTool, toolRegistry } = await import("@/lib/ai/tools");
    const tool = toolRegistry().find((t) => t.def.name === name);
    const writes = !!tool?.action || op.tool?.batch === true;
    const conversationId = writes ? await mcpConversation(actor.tenantId, aiActor, en.name) : undefined;
    const raw = await runTool(
      { tenantId: actor.tenantId, actor: aiActor, access, systemId: actor.systemId, ...(conversationId ? { conversationId } : {}), external: { keyId: actor.keyId!, keyName: en.name, channel: "mcp" } },
      name,
      args,
    );
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {}
    if (typeof parsed.error === "string") return rpcResult(id, { content: [{ type: "text", text: parsed.error }], isError: true });
    const pending = typeof parsed.proposalId === "string" || (Array.isArray(parsed.proposals) && parsed.proposals.some((p) => p && typeof p === "object" && typeof (p as Record<string, unknown>).proposalId === "string"));
    const note = pending ? "สร้างข้อเสนอแล้ว — ยังไม่มีอะไรเปลี่ยนในสมุด จนกว่าคนในร้านจะกดยืนยันใน SHARK (A proposal was created; nothing changes until a person confirms it in SHARK.)" : null;
    return rpcResult(id, { content: [{ type: "text", text: note ? `${note}\n${raw}` : raw }], structuredContent: { ...parsed, ...(pending ? { pendingConfirmation: true } : {}) }, isError: false });
  }
  return rpcError(id, -32601, `Method not found: ${method}`);
}

/** บทสนทนาของคีย์นี้สำหรับข้อเสนอจาก MCP (ใช้ต่อ · ไม่มี = สร้าง) — ห้องของคีย์ เจ้าของร้านเห็นและกดยืนยันได้ */
async function mcpConversation(tenantId: string, aiActor: Parameters<typeof import("@/lib/ai/conversation-owner").newConversationId>[0]["actor"], keyName: string): Promise<string> {
  const { newConversationId } = await import("@/lib/ai/conversation-owner");
  const db = tenantDb({ tenantId });
  const prefix = newConversationId({ tenantId, actor: aiActor }).slice(0, -24);
  const title = `${MCP_CONVERSATION_TITLE} · ${keyName}`.slice(0, 120);
  const found = await db.aiConversation.findFirst({ where: { title, deletedAt: null, id: likeStartsWith(prefix) }, orderBy: { updatedAt: "desc" }, select: { id: true } });
  if (found) return found.id;
  return (await db.aiConversation.create({ data: { id: newConversationId({ tenantId, actor: aiActor }), tenantId, title } })).id;
}

export { pendingExternalProposals } from "../mcp-pending";
