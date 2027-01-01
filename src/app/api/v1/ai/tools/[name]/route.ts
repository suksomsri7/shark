// POST /api/v1/ai/tools/<name> — สั่งทำงานเครื่องมือ 1 ตัวจาก AI ภายนอก
//
// 🔴 กติกาความปลอดภัย (เท่ากับผู้ช่วยในระบบ ไม่มากกว่า):
// - เครื่องมือ "อ่าน" → ทำงานทันที คืนผลเป็น string เดียวกับที่ผู้ช่วยได้รับ
// - เครื่องมือ "เขียน" (action=true) → **ไม่ทำทันที** สร้างข้อเสนอผูกห้องแชท แล้วเจ้าของต้องกดยืนยันในแอป/เว็บ
//   AI ภายนอกจึงเปลี่ยนข้อมูลร้านเองไม่ได้เลย แม้จะถือ API key
// - tenantId มาจากคีย์เสมอ (ไม่รับจาก body) — กันข้ามร้าน
import { apiJson, authenticateApiRequest, keyNotGeneralResponse } from "@/lib/api-keys/route-auth";
import { runTool, toolRegistry } from "@/lib/ai/tools";
import { skillOfTool, toolAllowedForApiKey } from "@/lib/ai/skills";
import { accountToolScope } from "@/lib/ai/account-ops";
import { posToolScope } from "@/lib/modules/pos/api/tools"; // POS P5.2 ▸ fix C ◂
import { prisma } from "@/lib/core/db";
import { isSafeUserMessage } from "@/lib/core/errors"; // HR-SCREENFIX-1223 ▸ B19 ◂
import { isHrSecretTool } from "@/lib/modules/hr/api/tools"; // HRAPI-INT-3 X5 ◂
import { crmApi } from "@/lib/modules/crm";
import { aiApiKeyActor } from "@/lib/ai/actor";
import { toolVerdict } from "@/lib/ai/tool-access";
import { getAccess } from "@/lib/ai/secretary/access";
import { SEND_PROPOSAL_NOTE } from "@/lib/ai/confirm-text";
import { newConversationId } from "@/lib/ai/conversation-owner";
import { findVisibleConversation } from "@/lib/ai/conversations";
import { generalToolGate, posToolNeedsPosKey } from "../../general-key-gate";

const HEADER_SYSTEM = "x-shark-system";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ name: string }> },
): Promise<Response> {
  const auth = await authenticateApiRequest(req);
  if (!auth.ok) return auth.response;

  const { name } = await params;
  const tool = toolRegistry().find((t) => t.def.name === name);
  if (!tool) return apiJson({ error: `ไม่รู้จักเครื่องมือ "${name}"` }, 404);

  // ── ขอบเขตสิทธิ์ของคีย์ (WO E2) ────────────────────────────────────────────
  // คีย์ที่ประกาศ scope ไว้ทำได้ไม่เกิน scope นั้น — เท่ากับ REST /api/v1/account/* เป๊ะ
  // (403 ไม่ใช่ 404 เพราะเครื่องมือ "มีอยู่จริง" แค่คีย์ใบนี้ไม่มีสิทธิ์ — ผู้เชื่อมต่อจะได้รู้ว่าต้องขอ scope เพิ่ม)
  // CRM C1.10 ▸ ร้าน CRM รุ่นเดิม: `crm_create_lead` เปิดให้ทุกคีย์เหมือนก่อน C1.10 (ระบบ = ที่คีย์ผูก/ส่วนหัว/ระบบ CRM แรก) ◂
  const crmLegacyLead =
    name === "crm_create_lead" && (await crmApi.crmLegacyLeadOpen(auth.tenantId, auth.systemId ?? req.headers.get(HEADER_SYSTEM)?.trim() ?? null));
  // POS P2.13 ▸ ด่านคีย์กลาง (HF-APIV1) มาก่อนด่าน scope — เครื่องมือนอก 4 โมดูล (รวมเครื่องมือขายของ POS ที่ผูก scope แล้ว · มติ 7)
  //   ตอบคีย์ของโมดูลด้วย 403 key_not_general เหมือนเดิม · เครื่องมือของ 4 โมดูลผ่านด่านนี้เสมอ (ลำดับไม่เปลี่ยนผลของโมดูล) ◂
  // POS P5.2 ▸ fix C (K3 · CD-P52-O2-2): เครื่องมือของ POS + คีย์ที่ไม่มี scope (คีย์กลาง) = 403 — ต้องใช้คีย์ของระบบ POS ที่มีสิทธิ์ของเครื่องมือนั้น ◂
  if (posToolNeedsPosKey(name, auth)) {
    return apiJson(
      {
        error: "เครื่องมือของระบบขายหน้าร้าน (POS) ใช้กับคีย์กลางไม่ได้ — สร้างคีย์ API ของระบบ POS ที่มีสิทธิ์ของเครื่องมือนี้",
        hint: `ต้องการสิทธิ์ ${posToolScope(name) ?? "ของระบบ POS"}`,
        code: "pos_scope_required",
      },
      403,
    );
  }
  if (!generalToolGate(name, auth)) return keyNotGeneralResponse();
  if (!toolAllowedForApiKey(name, auth.scopes, { crmLegacyLead })) {
    return apiJson(
      {
        error: "คีย์นี้ไม่มีสิทธิ์ใช้เครื่องมือนี้",
        hint: `ต้องการสิทธิ์ ${accountToolScope(name) ?? "ที่ตรงกับเครื่องมือนี้"}`,
      },
      403,
    );
  }

  // HF-APIV1 ▸ เครื่องมือนอก 4 โมดูล (ขาย POS · การเงิน · ความจำ · คลังความรู้ · แชท …) = คีย์กลางเท่านั้น ◂ (POS P2.13 ▸ ย้ายขึ้นไปก่อนด่าน scope ◂)

  // ── สมุดบัญชีที่จะทำงานด้วย ────────────────────────────────────────────────
  // คีย์ที่ผูกเล่มไว้ = ผูกตายตัว · ส่งหัวมาต่างจากที่ผูก = ปฏิเสธ (กติกาเดียวกับ REST require.ts)
  const headerSystem = req.headers.get(HEADER_SYSTEM)?.trim() || null;
  if (auth.systemId && headerSystem && headerSystem !== auth.systemId) {
    return apiJson({ error: "สมุดบัญชีที่ระบุใช้กับคีย์นี้ไม่ได้" }, 403);
  }
  const systemId = auth.systemId ?? headerSystem;

  // CRM C5.5-G1 r2 (F4) ▸ ด่านเดียวกับ executor (tool-access) ก่อนแตะอะไร — ไม่ผ่าน = 403 แบบเดียวกับการปฏิเสธอื่นของ route นี้
  //   (เดิม 200 + error ข้างใน · และไม่เปิดห้องแชทเปล่าให้คำขอที่ทำไม่ได้) ◂
  const actor = aiApiKeyActor({ tenantId: auth.tenantId, keyId: auth.keyId, scopes: auth.scopes, systemId: auth.systemId, scopesMalformed: auth.scopesMalformed });
  // S1.3b ▸ (รีวิว C2) ระดับต่อระบบของร้าน (OFF/READ/DRAFT) ใช้กับคีย์ API ด้วย — ไม่งั้นระบบที่เจ้าของปิดยังเรียกตรงจากภายนอกได้ ◂
  const access = await getAccess(auth.tenantId);
  const verdict = toolVerdict(actor, name, { crmLegacyLead, access });
  if (!verdict.ok) return apiJson({ error: verdict.reason }, 403);

  let body: { args?: unknown; conversationId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return apiJson({ error: "body ต้องเป็น JSON" }, 400);
  }

  // เครื่องมือเขียนต้องผูกห้องแชท เพราะข้อเสนอจะไปโผล่ให้เจ้าของกดยืนยันในห้องนั้น
  // ไม่ได้ระบุมา → เปิดห้องให้อัตโนมัติ เจ้าของจะเห็นเป็นบทสนทนาใหม่พร้อมการ์ดยืนยัน
  // CRM C5.5-G2 ▸ ระบุมา = ต้องเป็นห้องที่ **คีย์ใบนี้** เปิดเอง (ห้องของคน/คีย์อื่น/ห้องเดิม = 404 เหมือนไม่มีอยู่ — ไม่หย่อนการ์ดเข้าห้องคนอื่น)
  //   ห้องใหม่ = รหัสฝังคีย์ผู้สร้าง ⇒ คีย์ใบนี้ต่อได้ · เจ้าของร้านเห็นและกดยืนยันได้ (ห้องที่ไม่ได้สร้างโดยคนในร้าน) · พนักงานคนอื่นไม่เห็น ◂
  let conversationId = typeof body.conversationId === "string" && body.conversationId.trim() ? body.conversationId.trim() : undefined;
  if (conversationId && !(await findVisibleConversation({ tenantId: auth.tenantId, actor }, conversationId))) {
    return apiJson({ error: "ไม่พบบทสนทนานี้", code: "conversation_not_found" }, 404);
  }
  if (tool.action && !conversationId) {
    const conv = await prisma.aiConversation.create({
      data: { id: newConversationId({ tenantId: auth.tenantId, actor }), tenantId: auth.tenantId, title: "คำขอจากผู้ช่วยภายนอก" },
    });
    conversationId = conv.id;
  }

  // CRM C5.5-G1 ▸ ผู้กระทำ = คีย์ใบนี้ (scope + ระบบที่ผูก) · runTool ตรวจซ้ำด้วยกติกาคีย์ของ tool-access (ชั้นที่สองหลังด่านข้างบน) ◂
  // HR-SCREENFIX-1223 ▸ B19: เครื่องมือล้มด้วย error ภายใน (ฐานข้อมูล/เครือข่าย/โค้ดพัง — ข้อความไม่ใช่ภาษาไทยของเราเอง) ⇒ ผู้เรียกได้รหัสคงที่ + รหัสอ้างอิง
  //   รายละเอียดอยู่ใน log ของเซิร์ฟเวอร์เท่านั้น · คำปฏิเสธที่เขียนไว้ให้ผู้ใช้อ่าน (ไทย) ผ่านเหมือนเดิม · กติกาเดียวกับ /api/v1/mcp (isInternalError) ◂
  const thrown: { e?: unknown; hit: boolean } = { hit: false };
  const raw = await runTool(
    {
      tenantId: auth.tenantId,
      actor,
      access, // S1.3b ▸ runTool ตรวจระดับซ้ำ + เครื่องมือที่อ่านข้ามโมดูลตัดส่วนที่ปิด ◂
      ...(conversationId ? { conversationId } : {}),
      ...(systemId ? { systemId } : {}),
      onThrow: (e) => {
        thrown.hit = true;
        thrown.e = e;
      },
    },
    name,
    body.args ?? {},
  );
  // H1-R1 (L5) ▸ ข้อเสนอ/แผนที่เกิดจากประตูนี้แจ้งคนที่กดอนุมัติได้เหมือนทาง MCP (รวบต่อคีย์ 5 นาที · หลังตอบ · ไม่ทำให้คำตอบล้ม) ◂
  let sends = false; // ข้อเสนอนี้ส่งถึงลูกค้าจริงเมื่อยืนยัน — บอกผู้เรียกเท่ากับทาง MCP (ประเภทเท่านั้น ไม่มีข้อมูลลูกค้า)
  if (conversationId && !thrown.hit) {
    const { pendingIdsOf, scheduleExternalProposalNotice, sendsToCustomer } = await import("@/lib/ai/external-proposal-notify");
    const pending = pendingIdsOf(raw);
    if (pending.proposalIds.length + pending.planIds.length > 0) await scheduleExternalProposalNotice({ tenantId: auth.tenantId, conversationId, ...pending });
    sends = await sendsToCustomer(auth.tenantId, pending.proposalIds);
  }
  const internal = thrown.hit && !(thrown.e instanceof Error && isSafeUserMessage(thrown.e.message));
  const reference = `ERR-${crypto.randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
  // HRAPI-INT-3 X5 ▸ เครื่องมือลับของงานบุคคล: ข้อความ error ของฐานข้อมูลพิมพ์ค่าในคำสั่งได้ (เงินเดือน) ⇒ log ได้แค่ชนิด error + รหัสอ้างอิง (กติกาเดียวกับทาง MCP — mcp/feedback.ts) ◂
  if (internal) console.error(`[ai-tools] ${reference} ${name}`, isHrSecretTool(name) ? (thrown.e instanceof Error ? thrown.e.name : typeof thrown.e) : thrown.e);
  const result = internal ? JSON.stringify({ error: "ระบบขัดข้อง — ลองใหม่อีกครั้ง ถ้ายังไม่ได้ให้แจ้งทีมพร้อมรหัสอ้างอิง", code: "internal_error", reference }) : raw;

  return apiJson(
    {
      tool: name,
      skill: skillOfTool(name)?.id ?? "core",
      write: Boolean(tool.action),
      // เขียน = ยังไม่เกิดผล ต้องรอเจ้าของยืนยันในห้องนี้
      ...(tool.action ? { pendingConfirmation: true, conversationId } : {}),
      ...(sends ? { confirmKind: "send", note: SEND_PROPOSAL_NOTE } : {}),
      result,
    },
    200,
  );
}
