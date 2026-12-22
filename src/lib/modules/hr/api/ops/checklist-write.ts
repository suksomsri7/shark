// ops/checklist-write.ts — เริ่มรายการ + ติ๊กรายการรับเข้า/ออกจากงาน (ใบ HRAPI-2 · E21 E22)
//   เริ่ม = lifecycle-gated.ts startChecklistAs: เจ้าของร้านหรือคีย์ hr.employee.create ที่ให้ไว้ชัด (บทบาทผู้จัดการอย่างเดียวไม่ผ่าน เหมือนหน้าจอ) · สาขาประจำเท่านั้น (มติผู้คุม)
//   ติ๊ก  = lifecycle.ts setTaskDone ตามหน้าจอ: คีย์ hr.employee.create + สาขาประจำหรือยืมตัววันนี้ (มติ VIS-1 B1 — ไม่ห่อโดยตั้งใจ) · ทั้งคู่ไม่ใช่ของตัวเอง
import { z } from "zod";
import { hrOpViewer } from "../actor";
import { hrForbidden, hrResultRefusal } from "../http-errors";
import { change, defineHrOp, line, typed, type HrApiOp } from "../op";
import { serializeChecklistStarted, serializeTaskSet } from "../serialize-write";
import { checklistTaskLite, coversUnit, employeeLabel, employeeLite } from "../write-lookup";
import { notPossible, writeRefusal, type RefusalTable } from "../write-refusal";
import { canSeeLifecycle, LIFE_TEXT as L, setTaskDone } from "../../lifecycle";
import { startChecklistAs } from "../../lifecycle-gated";
import { employeeUnitsOf, HR_OTHER_BRANCH_TEXT, HR_UNASSIGNED_TEXT, hrScopeOf, unitTargetOf } from "../../scope";

const TABLE: RefusalTable = [[L.noAccess, "NOT_FOUND"], [HR_OTHER_BRANCH_TEXT, "NOT_FOUND"], [HR_UNASSIGNED_TEXT, "NOT_FOUND"], [L.self, "FORBIDDEN"], [L.offActive, "STILL_EMPLOYED"]];
const SELF_EN = "Nobody can change their own checklist. Another manager must do it.";
const DONE = (v: unknown): string => (v ? "เสร็จแล้ว" : "ยังไม่เสร็จ");
const KIND_TH: Readonly<Record<string, string>> = { ONBOARDING: "รับเข้างาน", OFFBOARDING: "ออกจากงาน" };

const checklistsStart = defineHrOp({
  id: "checklists.start",
  method: "POST",
  path: "/employees/{employeeId}/checklists",
  kind: "write",
  action: "hr.time.write",
  summary: "Start the onboarding or offboarding checklist of an employee from the shop's template. Tasks that already exist are left alone (created 0 = it was started before). OFFBOARDING only after the employment has ended. Nobody can start their own. When the shop linked a task board in its HR settings, cards for the tasks are created there.",
  label: "เริ่มรายการรับเข้าหรือออกจากงาน",
  tool: { name: "hr_checklists_start", skill: "hr" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: ["hr.employee.create"],
    personGate: canSeeLifecycle,
    target: async (c) => {
      const e = await employeeLite(c.ctx, c.params.employeeId ?? "");
      if (!e) return { ok: false, gone: true };
      const v = await hrOpViewer(c.actor);
      if (!coversUnit(v, e.unitId)) return { ok: false };
      if (e.linkedUserId === v.userId) throw hrForbidden(L.self, SELF_EN);
      if (c.input.kind === "OFFBOARDING" && e.active) return notPossible(c, L.offActive);
      return { ok: true, label: employeeLabel(e) };
    },
    card: (i) => [line("kind", "รายการ", KIND_TH[String(i.kind)] ?? i.kind)],
    doneTh: (d) => ((d as { created?: number }).created ? `เริ่มรายการแล้ว ${(d as { created: number }).created} ข้อ` : "รายการนี้เริ่มไว้ก่อนแล้ว ไม่มีข้อใหม่"),
  },
  test: "qc-hr-api-2",
  input: z.object({ kind: z.enum(["ONBOARDING", "OFFBOARDING"]).describe("Which checklist.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrEmployee", targetId: params.employeeId ?? "" }),
  async handler({ actor, input, params }) {
    const r = await startChecklistAs({ tenantId: actor.tenantId, systemId: actor.systemId }, await hrOpViewer(actor), { employeeId: params.employeeId ?? "", kind: input.kind });
    if (!r.ok) throw r.reason ? writeRefusal(r.reason, TABLE) : hrResultRefusal(r);
    return serializeChecklistStarted(r, input.kind);
  },
});

const tasksUpdate = defineHrOp({
  id: "checklistTasks.update",
  method: "PATCH",
  path: "/checklist-tasks/{taskId}",
  kind: "write",
  action: "hr.time.write",
  summary: "Tick or untick one onboarding or offboarding checklist task of an employee. Nobody can tick their own checklist. A linked task-board card is not moved.",
  label: "ติ๊กรายการรับเข้าหรือออกจากงาน",
  tool: { name: "hr_checklist_tasks_update", skill: "hr" },
  hr: {
    channel: "rest+tool",
    tier: 1,
    personKeys: ["hr.employee.create"], // lifecycle.ts canSeeLifecycleOps
    params: { taskId: { type: "string", description: "Checklist task id (from the employee's lifecycle record)." } },
    target: async ({ actor, ctx, params }) => {
      const t = await checklistTaskLite(ctx, params.taskId ?? "");
      if (!t) return { ok: false, gone: true };
      const v = await hrOpViewer(actor);
      const units = await employeeUnitsOf(ctx, t.employeeId);
      if (!units || !unitTargetOf(hrScopeOf(v), units, new Date()).ok) return { ok: false };
      if (t.employee.linkedUserId === v.userId) throw hrForbidden(L.self, SELF_EN);
      return { ok: true, label: `${typed(t.employee.name)} · ${KIND_TH[t.kind] ?? t.kind} · ${typed(t.title)}` };
    },
    card: async (i, { ctx, params }) => [change("done", "สถานะ", DONE((await checklistTaskLite(ctx, params.taskId ?? ""))?.doneAt), DONE(i.done))],
    doneTh: "บันทึกรายการแล้ว",
  },
  test: "qc-hr-api-2",
  input: z.object({ done: z.boolean().describe("true = done, false = not done.") }).strict(),
  auditTarget: ({ params }) => ({ targetType: "HrOnboardingTask", targetId: params.taskId ?? "" }),
  async handler({ actor, input, params }) {
    const id = params.taskId ?? "";
    const r = await setTaskDone({ tenantId: actor.tenantId, systemId: actor.systemId }, await hrOpViewer(actor), id, input.done);
    if (!r.ok) throw writeRefusal(r.reason, TABLE);
    return serializeTaskSet(id, r.employeeId, input.done);
  },
});

export const CHECKLIST_WRITE_OPS: HrApiOp[] = [checklistsStart, tasksUpdate];
