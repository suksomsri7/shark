// POST ยืนยันแผนหลายขั้น → ทำต่อเนื่อง (executePlan เดิม · ตรวจสิทธิ์คนกดต่อ step)
// hasDestructive ไม่ส่ง confirm2x → คืน needsSecondConfirm (ledger/MOBILE_PLAN.md M-11)
// รอบแก้ 21 ธ.ค. (c) ▸ ประตูรุ่นเดิม (แอปปัจจุบันไม่เรียกแล้ว · คงไว้ให้แอปรุ่นเก่า/ชุดตรวจ) ต้องมีด่าน `seenFull` แบบเดียวกับ
//   `secretary/plans/[id]/approve` — ทุกแผน (22 ธ.ค. MOBILE-CARDS · เดิมเฉพาะผู้ช่วยภายนอก) ที่ไม่ส่ง `seenFull: true` ⇒ `{ok:false, note: NEEDS_FULL_VIEW_NOTE, needsFullView:true}` ไม่ลงมือ ◂
import { requireMobile, mobileError } from "@/lib/mobile/auth";
import { executePlan } from "@/lib/ai/plans";
import { wakeOutbox } from "@/lib/modules/crm";
import { planNeedsFullView, NEEDS_FULL_VIEW_NOTE } from "@/lib/ai/secretary/inbox";

export async function POST(req: Request) {
  const g = await requireMobile(req);
  if (!g.ok) return mobileError(g);
  let body: { id?: string; confirm2x?: boolean; seenFull?: boolean };
  try {
    body = (await req.json()) as { id?: string; confirm2x?: boolean; seenFull?: boolean };
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  if (!id) return Response.json({ error: "id_required" }, { status: 400 });
  const m = {
    role: g.membership.role,
    unitAccess: g.membership.unitAccess as string[],
    permissions: g.membership.permissions as Record<string, unknown>,
  };
  if (body.seenFull !== true && (await planNeedsFullView(g.ctx.tenantId, m, g.user.id, id))) {
    return Response.json({ ok: false, results: [], doneCount: 0, note: NEEDS_FULL_VIEW_NOTE, needsFullView: true });
  }
  // CRM C5.5-G2 ▸ userId ของคนกด — แผนในห้องที่เขามองไม่เห็น = เหมือนไม่มีแผนนี้ ◂
  const res = await executePlan(m, g.ctx, id, { confirm2x: body.confirm2x === true, userId: g.user.id });
  if (res.doneCount > 0) wakeOutbox(); // CRM C5.5-fix13 ▸ P-it5-2 sweep ◂
  return Response.json(res);
}
