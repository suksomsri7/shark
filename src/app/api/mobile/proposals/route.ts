// GET ข้อเสนอที่รอยืนยัน (PENDING) ของบทสนทนา — การ์ดยืนยันใต้แชท (ledger/MOBILE_PLAN.md M-11)
import { requireMobile, mobileError } from "@/lib/mobile/auth";
import { listPendingProposals } from "@/lib/ai/proposals";
import { mobileDenied, mobileAiCtx, AI_CHAT } from "@/lib/mobile/guard";
import { liveOriginOf } from "@/lib/ai/grant-room-origins";
import { confirmKindField } from "@/lib/ai/kind-tables";
import { kindLabelsOf } from "@/lib/ai/secretary/dto";

export async function GET(req: Request) {
  const g = await requireMobile(req);
  if (!g.ok) return mobileError(g);
  const denied = mobileDenied(g, AI_CHAT); // C5.5-authz-sweep: same key as the web door (lib/ai/actions.ts listPendingProposalsAction)
  if (denied) return denied;
  const conversationId = new URL(req.url).searchParams.get("conversationId") ?? "";
  if (!conversationId) return Response.json({ proposals: [] });
  const rows = await listPendingProposals(mobileAiCtx(g), conversationId); // CRM C5.5-G2: own rooms only
  // MCP มือถือ (20 ธ.ค.) ▸ ที่มาของห้อง (ห้องของคีย์ API = ป้าย "จากผู้ช่วยภายนอก · <ชื่อคีย์>") — ไม่มีข้อเสนอ/ไม่ใช่ห้องคีย์ = ไม่ query ◂
  const origin = rows.length ? ((await liveOriginOf(g.ctx.tenantId, g.user.id, conversationId)) ?? null) : null;
  const proposals = rows.map((p) => ({
    id: p.id,
    kind: p.kind,
    ...kindLabelsOf(p.kind),
    ...(origin ? { origin } : {}),
    risk: p.risk,
    ...confirmKindField(p), // ประเภทของการยืนยันสองชั้น (แอปรุ่นเก่าไม่อ่าน)
    summary: p.summary,
    createdAt: p.createdAt,
  }));
  return Response.json({ proposals });
}
