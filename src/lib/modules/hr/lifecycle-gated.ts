// lifecycle-gated.ts — ตัวห่อของวงจรพนักงานที่แก้ "ข้อมูลหลัก" ของคน (ใบ HRAPI-SVC รอบ 2 · มติผู้คุมข้อ 3)
//   🔴 เข้มกว่าหน้าจอโดยตั้งใจ: บริการใน lifecycle.ts รับพนักงานที่ "ยืมตัวมาวันนี้" ด้วย (unitWhere) ⇒ ผู้จัดการสาขาที่แค่ยืมคนมาสิ้นสุดการจ้าง/ผ่านทดลองงาน/
//      ลงบันทึกในแฟ้มของสาขาอื่นได้ — ที่นี่ใช้สาขาประจำเท่านั้น (hrTarget · กติกาเดียวกับลบพนักงาน/แก้โปรไฟล์)
//   ด่านที่เหลือ (คีย์ · ไม่ใช่ของตัวเอง · บัญชีเจ้าของร้าน · วันที่) อยู่ในบริการตามเดิม · setTaskDone (ติ๊กงานประจำวัน) ไม่ห่อ — สาขาที่ยืมคนมาทำงานนั้นได้โดยมติ VIS-1 B1
import { z } from "zod";
import { hrTarget } from "./action-gates";
import { lifeRefusalCode } from "./employees-gated";
import { actorRefusal, branchGate, deny, GATE_CODE, gateAuthOf, parseInput, refusedBy, type Gated, type GatedFail } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import { addReviewNote, canOffboard, canSeeLifecycle, confirmProbation, offboardEmployee, startChecklist } from "./lifecycle";
import type { HrViewer } from "./privacy";
import type { Ctx } from "./service";

const ID = z.string().trim().min(1);
const lifeFail = (reason: string): GatedFail => deny(lifeRefusalCode(reason), reason);
/** คนจริง → คีย์ → schema → ของร้านนี้ → สาขาประจำ */
async function gate<T extends { employeeId: string }>(ctx: Ctx, v: HrViewer, may: (v: HrViewer) => boolean, schema: z.ZodType<T>, input: unknown): Promise<{ data: T } | GatedFail> {
  const no = actorRefusal(v);
  if (no) return no;
  if (!may(v)) return deny(GATE_CODE.forbidden);
  const p = parseInput(schema, input);
  if (refusedBy(p)) return p;
  if (!(await hrTargetOwned(ctx, { employeeId: p.data.employeeId }))) return deny(GATE_CODE.notFound);
  const t = await branchGate(() => hrTarget(gateAuthOf(v), ctx, p.data.employeeId));
  return refusedBy(t) ? t : p;
}

/** สิ้นสุดการจ้าง (offboardEmployeeAction) — ล้าง PIN ตามค่าตั้ง · ถอนสิทธิ์แอป · ยกเลิกคำขอค้าง ในธุรกรรมเดียว */
export const offboardEmployeeInput = z.object({
  employeeId: ID,
  reason: z.enum(["RESIGNED", "CONTRACT_END", "PROBATION_FAILED", "TERMINATED", "OTHER"]),
  /** YYYY-MM-DD ไม่เกินวันนี้ · ไม่ส่ง = วันนี้ */
  endDate: z.string().trim().nullable().optional(),
  note: z.string().nullable().optional(),
  /** true/false = ตามที่ส่ง · ไม่ส่ง = ค่าตั้งของร้าน (revokeAppAccess) */
  revokeAccess: z.boolean().optional(),
}).strict();
export async function offboardEmployeeAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof offboardEmployeeInput>): Promise<Gated<{ employeeId: string; pinRevoked: boolean; accessRevoked: boolean; accessKept: boolean; cancelled: { leaves: number; swaps: number; roster: number } }>> {
  const p = await gate(ctx, viewer, canOffboard, offboardEmployeeInput, input);
  if (refusedBy(p)) return p;
  const { employeeId, ...rest } = p.data;
  const r = await offboardEmployee(ctx, viewer, employeeId, rest);
  return r.ok ? { ok: true, employeeId, pinRevoked: r.pinRevoked, accessRevoked: r.accessRevoked, accessKept: r.accessKept, cancelled: r.cancelled } : lifeFail(r.reason);
}

/** ผ่านทดลองงาน (confirmProbationAction) — OWNER หรือคีย์ที่ให้ชัด */
export const confirmProbationInput = z.object({ employeeId: ID }).strict();
export async function confirmProbationAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof confirmProbationInput>): Promise<Gated<{ employeeId: string }>> {
  const p = await gate(ctx, viewer, canSeeLifecycle, confirmProbationInput, input);
  if (refusedBy(p)) return p;
  const r = await confirmProbation(ctx, viewer, p.data.employeeId);
  return r.ok ? { ok: true, employeeId: p.data.employeeId } : lifeFail(r.reason);
}

/** เพิ่มบันทึก/ตักเตือน/ประเมินในแฟ้ม (addReviewNoteAction) — เพิ่มได้อย่างเดียว ลบไม่ได้ · เนื้อหาห้ามส่งกลับให้คีย์ (R3) */
export const addReviewNoteInput = z.object({
  employeeId: ID,
  kind: z.string().trim().min(1),
  title: z.string(),
  body: z.string(),
  periodLabel: z.string().nullable().optional(),
  score: z.number().int().nullable().optional(),
  /** ไม่ส่ง = ค่าเริ่มต้นของชนิดบันทึก */
  visibleToEmployee: z.boolean().nullable().optional(),
}).strict();
export async function addReviewNoteAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof addReviewNoteInput>): Promise<Gated<{ noteId: string; employeeId: string }>> {
  const p = await gate(ctx, viewer, canSeeLifecycle, addReviewNoteInput, input);
  if (refusedBy(p)) return p;
  const r = await addReviewNote(ctx, viewer, p.data);
  return r.ok ? { ok: true, noteId: r.id, employeeId: p.data.employeeId } : lifeFail(r.reason);
}

/** เริ่มรายการรับเข้า/ออกจากงานจากแม่แบบ (startChecklistAction) */
export const startChecklistInput = z.object({ employeeId: ID, kind: z.enum(["ONBOARDING", "OFFBOARDING"]) }).strict();
export async function startChecklistAs(ctx: Ctx, viewer: HrViewer, input: z.input<typeof startChecklistInput>): Promise<Gated<{ employeeId: string; created: number }>> {
  const p = await gate(ctx, viewer, canSeeLifecycle, startChecklistInput, input);
  if (refusedBy(p)) return p;
  const r = await startChecklist(ctx, viewer, p.data.employeeId, p.data.kind);
  return r.ok ? { ok: true, employeeId: p.data.employeeId, created: r.created } : lifeFail(r.reason);
}
