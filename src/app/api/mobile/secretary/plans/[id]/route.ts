// GET /api/mobile/secretary/plans/[id] — แผนเดียวแบบเต็ม (MCP มือถือ 20 ธ.ค. รอบ 2) · x-tenant-id = ร้านของรายการ
//   ชีตอ่านเต็มของกล่องรออนุมัติ: แถวแผนในกล่องรวมมีแค่ชื่อ ⇒ แอปโหลดทุกขั้นที่นี่ก่อนให้กดอนุมัติ (ประตู approve ขอ seenFull กับแผนจากผู้ช่วยภายนอก)
//   ด่านมองเห็น = ตัวเดียวกับกล่องรวม (`inboxPlanFull`) · ไม่เห็น/ไม่พบ = 404 · ไม่มี payload · ไม่ PENDING/หมดอายุ = ส่งแค่ `status`
import { inboxPlanFull } from "@/lib/ai/secretary/inbox";
import { kindLabelsOf } from "@/lib/ai/secretary/dto";
import { gate, idParam, notFound, ok, withRateLimit, type RouteCtx, withErrors } from "../../_shared";

async function GET_(req: Request, ctx: RouteCtx) {
  const a = await gate(req);
  if (!a.ok) return a.res;
  const rl = await withRateLimit(`${a.c.tenantId}:${a.c.userId}`, "plan-full", 120);
  if (rl) return rl;
  const id = await idParam(ctx, "id");
  if (!id) return notFound("ไม่พบแผนนี้");
  const p = await inboxPlanFull(a.c.tenantId, a.c.m, a.c.userId, id);
  if (!p) return notFound("ไม่พบแผนนี้ หรือคุณยังไม่มีสิทธิ์เห็น");
  if (!("steps" in p)) return ok({ plan: p });
  return ok({ plan: { ...p, steps: p.steps.map((s) => ({ ...s, ...kindLabelsOf(s.kind) })) } });
}

export const GET = withErrors("secretary/plans/[id] GET", GET_);
