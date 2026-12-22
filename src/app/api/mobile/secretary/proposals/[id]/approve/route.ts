// POST /api/mobile/secretary/proposals/[id]/approve {confirm2x?} — อนุมัติ = `executeProposal` (ด่านมองเห็น → assertCan ของคนกด → ระดับต่อระบบ
//   → `approvalGate` ห้องเลขา OWNER/MANAGER (R-K4) → ยืนยัน 2 ชั้นของ DESTRUCTIVE) · ผลเป็นข้อความไทยเสมอ `{ok, note, needsSecondConfirm?, why?}` (รูปเดียวกับ proposals/confirm เดิม)
//   MCP มือถือ (20 ธ.ค.) ▸ `seenFull` — ข้อเสนอจากผู้ช่วยภายนอกที่กล่องรวมแสดงไม่ครบ (ตัดที่ INBOX_SUMMARY_MAX · ปิดเบอร์/อีเมล) ต้องส่ง `seenFull: true`
//     (แอปส่งเมื่อผู้ใช้เห็นข้อความเต็มแล้ว: หน้าอ่านเต็มของกล่องรวม · การ์ดในห้องงาน) · ไม่ส่ง ⇒ `{ok:false, note, needsFullView:true}` ไม่ลงมือ
//     ข้อเสนอในห้องปกติของร้าน = ไม่บังคับ (แอปรุ่นที่ปล่อยแล้วไม่รู้จักช่องนี้) · รายการภายนอกบนแอปรุ่นเก่า: แสดง note เป็นข้อความบนการ์ดแล้วโหลดรายการใหม่ (รายการยังรออยู่) — อนุมัติจากเว็บได้ตามเดิม ·
//     รอบ 2: ตรวจ "ต้องอ่านเต็ม" เฉพาะเมื่อผู้กดมองเห็นรายการ (ด่านเดียวกับกล่องรวม) — มองไม่เห็น = executeProposal ตอบ "ไม่พบ" ตามเดิม ◂
import { z } from "zod";
import { executeProposal } from "@/lib/ai/proposals";
import { needsFullView, NEEDS_FULL_VIEW_NOTE } from "@/lib/ai/secretary/inbox";
import { wakeOutbox } from "@/lib/modules/crm";
import { gate, idParam, notFound, ok, readBody, thrown, withRateLimit, type RouteCtx, withErrors } from "../../../_shared";

const Body = z.object({ confirm2x: z.boolean().optional(), seenFull: z.boolean().optional() }).strict();

async function POST_(req: Request, ctx: RouteCtx) {
  const a = await gate(req);
  if (!a.ok) return a.res;
  const rl = await withRateLimit(`${a.c.tenantId}:${a.c.userId}`, "approve");
  if (rl) return rl;
  const b = await readBody(req, Body);
  if (!b.ok) return b.res;
  const id = await idParam(ctx, "id");
  if (!id) return notFound("ไม่พบข้อเสนอนี้");
  try {
    if (b.v.seenFull !== true && (await needsFullView(a.c.tenantId, a.c.m, a.c.userId, id))) return ok({ ok: false, note: NEEDS_FULL_VIEW_NOTE, needsFullView: true });
    const res = await executeProposal(a.c.m, { tenantId: a.c.tenantId }, id, { confirm2x: b.v.confirm2x === true, userId: a.c.userId });
    if (res.ok) wakeOutbox();
    return ok(res);
  } catch (e) {
    return thrown(e, "proposals.approve");
  }
}

// SEC S3a.1-S2 ▸ R-Z20: exception ที่หลุด ⇒ {error, message} + logOps (ไม่มี 500 ดิบ) ◂
export const POST = withErrors("secretary/proposals/[id]/approve POST", POST_);
