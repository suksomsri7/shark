// GET /api/mobile/secretary/proposals/[id] — ข้อเสนอเดียวแบบข้อความเต็ม (MCP มือถือ 20 ธ.ค.) · x-tenant-id = ร้านของรายการ
//   หน้าอ่านเต็มของกล่องรออนุมัติ: กล่องรวมตัด summary ที่ 200 ตัวอักษร (`summaryTruncated`) ⇒ แอปโหลดฉบับเต็มที่นี่ก่อนให้กดอนุมัติ
//   ด่านมองเห็น = ตัวเดียวกับกล่องรวม (`inboxProposalFull`) · ไม่เห็น/ไม่พบ/ยังเตรียมไม่เสร็จ (WORKING#) = 404 · ไม่มี payload ·
//   ไม่ PENDING หรือหมดอายุ = ส่งแค่ `status` (ไม่มี summary)
import { inboxProposalFull } from "@/lib/ai/secretary/inbox";
import { kindLabelsOf } from "@/lib/ai/secretary/dto";
import { gate, idParam, notFound, ok, withRateLimit, type RouteCtx, withErrors } from "../../_shared";

async function GET_(req: Request, ctx: RouteCtx) {
  const a = await gate(req);
  if (!a.ok) return a.res;
  const rl = await withRateLimit(`${a.c.tenantId}:${a.c.userId}`, "proposal-full", 120);
  if (rl) return rl;
  const id = await idParam(ctx, "id");
  if (!id) return notFound("ไม่พบข้อเสนอนี้");
  const p = await inboxProposalFull(a.c.tenantId, a.c.m, a.c.userId, id);
  if (!p) return notFound("ไม่พบข้อเสนอนี้ หรือคุณยังไม่มีสิทธิ์เห็น");
  return ok({ proposal: { ...p, ...kindLabelsOf(p.kind) } });
}

export const GET = withErrors("secretary/proposals/[id] GET", GET_);
