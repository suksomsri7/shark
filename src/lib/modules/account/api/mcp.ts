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
import { ownAiEnabled, OWN_AI_OFF_TH, OWN_MODEL_ONLY_TOOLS } from "@/lib/core/own-ai"; // H1 ◂
import { requireApi } from "@/lib/api/require";
import { newRequestId } from "@/lib/api/respond";
import type { ApiOp } from "@/lib/api/op";
import { ACCOUNT_OPS } from "./registry";
import { ACCOUNT_API_CONFIG } from "./require";
import { accountToolInfos, accountToolAllowedForScopes } from "@/lib/ai/account-ops";

// Leka MCP (19 ธ.ค.) ▸ ชั้นโปรโตคอล (รุ่น · JSON-RPC · ห้องของคีย์ · สถานะเปิด MCP) ยกไปไว้ที่ src/lib/mcp/protocol.ts ใช้ร่วมกับ /api/v1/mcp — พฤติกรรมเดิมทุกไบต์ ◂
import { MCP_CONVERSATION_TITLE, MCP_PROTOCOL_LATEST, MCP_PROTOCOL_SUPPORTED, json, mcpConversation, mcpKeyEnabled, negotiateProtocolVersion, readMcpRequest, rpcError, rpcResult, type JsonRpcId, type McpToolDef } from "@/lib/mcp/protocol";

export { MCP_CONVERSATION_TITLE, MCP_PROTOCOL_LATEST, MCP_PROTOCOL_SUPPORTED, type McpToolDef };
export const MCP_SERVER_INFO = { name: "shark-account", title: "SHARK บัญชี", version: "1.0.0" };
const MCP_INSTRUCTIONS =
  "SHARK accounting book of one Thai shop. Read tools return data at once. Every tool that would change the books only creates a proposal that a person in the shop must confirm inside SHARK; say so and never claim it is done. Legal warnings are acknowledged only by that person. Tax figures are drafts for the shop's accountant, not legal advice. ข้อมูลภาษาไทย.";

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
const mcpEnabled = mcpKeyEnabled;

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
  const msg = await readMcpRequest(req); // Leka MCP ▸ ชั้นโปรโตคอลร่วม (ลำดับการตรวจเดิม) ◂
  if (msg instanceof Response) return msg;
  const id: JsonRpcId = msg.id;

  // ── ด่านคีย์ (ทางเดียวกับ REST) ──
  const requestId = newRequestId();
  const params0 = msg.params;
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

  const params = msg.params;
  const method = msg.method;

  if (method === "initialize") {
    const protocolVersion = negotiateProtocolVersion(params);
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
    if (OWN_MODEL_ONLY_TOOLS.has(name) && !ownAiEnabled()) return rpcResult(id, { content: [{ type: "text", text: OWN_AI_OFF_TH }], isError: true }); // H1 ▸ เหตุจริง ไม่ใช่ "คีย์ไม่มีสิทธิ์" ◂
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
    const proposalIds = [parsed.proposalId, ...(Array.isArray(parsed.proposals) ? parsed.proposals.map((p) => (p && typeof p === "object" ? (p as Record<string, unknown>).proposalId : null)) : [])].filter((x): x is string => typeof x === "string");
    const pending = proposalIds.length > 0;
    // H1 ▸ แจ้งคนที่กดอนุมัติได้ (รวบต่อห้อง 5 นาที) ◂
    if (pending && conversationId) await (await import("@/lib/ai/external-proposal-notify")).scheduleExternalProposalNotice({ tenantId: actor.tenantId, conversationId, proposalIds });
    const note = pending ? "สร้างข้อเสนอแล้ว — ยังไม่มีอะไรเปลี่ยนในสมุด จนกว่าคนในร้านจะกดยืนยันใน SHARK (A proposal was created; nothing changes until a person confirms it in SHARK.)" : null;
    return rpcResult(id, { content: [{ type: "text", text: note ? `${note}\n${raw}` : raw }], structuredContent: { ...parsed, ...(pending ? { pendingConfirmation: true } : {}) }, isError: false });
  }
  return rpcError(id, -32601, `Method not found: ${method}`);
}

export { pendingExternalProposals } from "../mcp-pending";
