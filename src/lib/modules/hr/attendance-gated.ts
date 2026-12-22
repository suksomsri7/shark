// attendance-gated.ts — ตัวห่อที่มีด่านของ "ลงเวลาแทนพนักงาน" (ใบ HRAPI-SVC) — ด่าน/ลำดับ/ผลเดียวกับ clockAction (actions.ts)
//   🔴 เฉพาะผู้จัดการลงแทน (เข้า/ออกงาน · source MANAGER) — จอหน้าร้าน/PIN/GPS/POS ไม่มีทาง API (R3) · บริการ clock() ไม่ตรวจสิทธิ์เอง
import { z } from "zod";
import { tenantDb } from "@/lib/core/db";
import { hrTarget } from "./action-gates";
import { clock, ClockRefusedError } from "./clock";
import { actorRefusal, branchGate, canHr, deny, GATE_CODE, gateAuthOf, parseInput, refusedBy, type Gated } from "./gated-common";
import { hrTargetOwned } from "./hr-target";
import type { HrViewer } from "./privacy";
import type { Ctx } from "./service";

export const clockForEmployeeInput = z.object({
  employeeId: z.string().trim().min(1),
  kind: z.enum(["IN", "OUT"]),
  /** ว่าง = "ลงเวลาแทนโดย <ชื่อผู้กด>" */
  note: z.string().nullable().optional(),
}).strict();
export async function clockForEmployeeAs(
  ctx: Ctx,
  viewer: HrViewer,
  input: z.input<typeof clockForEmployeeInput>,
  opts: { at?: Date } = {}, // HRAPI-24-FIX ▸ เวลาที่คนเห็นบนการ์ด (op ตรวจว่าไม่เก่าเกิน 15 นาที) — ไม่ส่ง = เวลาเซิร์ฟเวอร์ตอนนี้ เหมือนหน้าจอ ◂
): Promise<Gated<{ attendanceId: string; employeeId: string; kind: string; at: Date; deduped: boolean }>> {
  const no = actorRefusal(viewer);
  if (no) return no;
  // HR H0.3 ▸ D7a: ต้องถือทั้งสองคีย์ (บัญชีแท็บเล็ต kiosk ที่ถือ hr.attendance.clock อย่างเดียวลงแทนใครไม่ได้)
  if (!canHr(viewer, "hr.attendance.clock") || !canHr(viewer, "hr.employee.create")) return deny(GATE_CODE.forbidden);
  const p = parseInput(clockForEmployeeInput, input);
  if (refusedBy(p)) return p;
  const { employeeId, kind } = p.data;
  if (!(await hrTargetOwned(ctx, { employeeId }))) return deny(GATE_CODE.notFound);
  const t = await branchGate(() => hrTarget(gateAuthOf(viewer), ctx, employeeId, new Date())); // สาขาประจำ หรือยืมตัวที่เปิดวันนี้
  if (refusedBy(t)) return t;
  if (!canHr(viewer, "hr.attendance.clock", t.value.unitId)) return deny(GATE_CODE.forbidden);
  let note = p.data.note?.trim() ?? "";
  if (!note) {
    const u = await tenantDb({ tenantId: ctx.tenantId }).user.findFirst({ where: { id: viewer.userId }, select: { name: true, email: true } });
    note = `ลงเวลาแทนโดย ${u?.name ?? u?.email ?? "ผู้ใช้ในร้าน"}`;
  }
  try {
    const r = await clock(ctx, { employeeId, kind, note, requireActive: true, source: "MANAGER" }, { ...(opts.at ? { now: opts.at } : {}) });
    return { ok: true, attendanceId: r.id, employeeId, kind: r.kind, at: r.at, deduped: r.deduped };
  } catch (e) {
    if (e instanceof ClockRefusedError) return deny(GATE_CODE.notFound); // พ้นสภาพ/ไม่พบ = คำตอบเดียวกัน (ไม่บอกสถานะการจ้าง)
    throw e;
  }
}
