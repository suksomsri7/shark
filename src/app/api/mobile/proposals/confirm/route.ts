// POST ยืนยันข้อเสนอ → ลงมือทำจริง (executeProposal เดิม · ตรวจสิทธิ์คนกดข้างใน)
// MOBILE-CARDS 22 ธ.ค. ▸ ข้อเสนอหลายบรรทัด/ยาว ต้องมี `seenFull: true` (กติกาเดียวกับ secretary/proposals/[id]/approve · lib/ai/full-view.ts) —
//   ไม่ส่ง ⇒ `{ok:false, note, needsFullView:true}` ไม่ลงมือ · ตรวจหลังด่านมองเห็น (มองไม่เห็น = executeProposal ตอบ "ไม่พบ" ตามเดิม) ◂
// DESTRUCTIVE ไม่ส่ง confirm2x → คืน needsSecondConfirm (server บังคับเสมอ) (ledger/MOBILE_PLAN.md M-11)
import { requireMobile, mobileError } from "@/lib/mobile/auth";
import { executeProposal } from "@/lib/ai/proposals";
import { needsFullView, NEEDS_FULL_VIEW_NOTE } from "@/lib/ai/secretary/inbox";
import { wakeOutbox } from "@/lib/modules/crm";

export async function POST(req: Request) {
  const g = await requireMobile(req);
  if (!g.ok) return mobileError(g);
  let body: { id?: string; confirm2x?: boolean; seenFull?: unknown; ackCodes?: unknown };
  try {
    body = (await req.json()) as { id?: string; confirm2x?: boolean; seenFull?: unknown; ackCodes?: unknown };
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return Response.json({ error: "id_required" }, { status: 400 });
  // MembershipCtx ของคนกด (cast Json → type ให้ตรง rbac)
  const m = {
    role: g.membership.role,
    unitAccess: g.membership.unitAccess as string[],
    permissions: g.membership.permissions as Record<string, unknown>,
  };
  if (body.seenFull !== true && (await needsFullView(g.ctx.tenantId, m, g.user.id, id))) {
    return Response.json({ ok: false, note: NEEDS_FULL_VIEW_NOTE, needsFullView: true });
  }
  // K3.5 — ส่ง userId ของคนกดต่อไปด้วย (ประวัติของโมดูลปลายทางต้องชี้ไปที่คนจริง ไม่ใช่ "ระบบ")
  // ACC T7.6 ▸ รหัสคำเตือนที่คนกดติ๊กรับทราบ (ข้อเสนอบัญชี) — แอปส่งมากับการยืนยันเท่านั้น ◂
  const ackCodes = Array.isArray(body.ackCodes) ? body.ackCodes.filter((c): c is string => typeof c === "string").slice(0, 20) : undefined;
  const res = await executeProposal(m, g.ctx, id, { confirm2x: body.confirm2x === true, userId: g.user.id, ...(ackCodes ? { ackCodes } : {}) });
  if (res.ok) wakeOutbox(); // CRM C5.5-fix13 ▸ P-it5-2 sweep ◂
  return Response.json(res);
}
