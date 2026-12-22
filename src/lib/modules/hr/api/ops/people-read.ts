// ops/people-read.ts — ตารางประจำ · วงจรพนักงาน · แผง "ต้องจัดการ" · สถานะผูก LINE (HRAPI-1 · แถว E6 E7 E8 E9)
//   ตัวอ่านเดียวกับหน้าโปรไฟล์/ทะเบียน · ผู้ดู = hrOpViewer (คีย์ = เจ้าของร้านผู้ออก) ⇒ คำตอบต้องผ่าน serialize-read.ts เสมอ
//   วงจรพนักงาน + LINE ใช้ scope ผู้ดูแลทะเบียน (hr.employee.write): หน้าจอเปิดให้ผู้ถือ hr.employee.create เท่านั้น และคีย์รุ่นเดิมต้องไม่ได้ข้อมูลชนิดใหม่
//   บันทึก/เหตุผลสิ้นสุดการจ้างเป็นข้อมูลลับ: คีย์ได้แค่จำนวน · คนได้เท่าที่หน้าจอแสดง (ผู้จัดการที่ไม่มีคีย์ไม่เห็น — lifecycle.ts ตัดสิน)
import { z } from "zod";
import { withExtra } from "@/lib/api/respond";
import { hrOpViewer } from "../actor";
import { hrNotFound } from "../http-errors";
import { defineHrOp, type HrApiOp } from "../op";
import { ctxOf, seeOf, visibleEmployee } from "../read-scope";
import { serializeLifecycle, serializeLifecycleDue, serializeLineLink, serializeSchedule } from "../serialize-read";
import { lifecycleDue, listChecklist, listReviewNotes, loadLifecycleForViewer } from "../../lifecycle";
import { employeeLineStatus } from "../../line-link";
import { getSchedule } from "../../service";

const TEST = "qc-hr-api-1";
const NONE = z.object({}).strict();

const schedule = defineHrOp({
  id: "schedule.get",
  method: "GET",
  path: "/employees/{employeeId}/schedule",
  kind: "read",
  action: "hr.employee.read",
  summary: "Fixed weekly work schedule of one working employee: 7 days, weekday 0 = Sunday. set: false means no schedule was entered for that day. Times are minutes after midnight. The dated roster is GET /roster.",
  label: "ตารางงานประจำของพนักงาน",
  tool: { name: "hr_schedule_get", skill: "hr_time", hint: "For the shifts of a real date use hr_roster_list." },
  test: TEST,
  input: NONE,
  async handler({ actor, params }) {
    const id = await visibleEmployee(actor, await hrOpViewer(actor), params.employeeId);
    return serializeSchedule(id, await getSchedule(ctxOf(actor), id));
  },
});

const lifecycle = defineHrOp({
  id: "lifecycle.get",
  method: "GET",
  path: "/employees/{employeeId}/lifecycle",
  kind: "read",
  action: "hr.employee.write",
  summary: "Employment lifecycle of one employee, former employees included: status, start, probation and contract dates, end of employment, onboarding and offboarding checklists. HR notes, warnings and scores, how many there are, and the reason for leaving are never returned to API keys. Checklists are null for the key issuer's own record.",
  label: "วงจรพนักงาน",
  tool: { name: "hr_lifecycle_get", skill: "hr", hint: "Private chat only: the answer carries HR notes. Never repeat them to others." },
  hr: { personKeys: ["hr.employee.create"], exposes: ["note", "notes", "body", "reasonCode"], private: true },
  test: TEST,
  input: NONE,
  async handler({ actor, params }) {
    const viewer = await hrOpViewer(actor);
    const ctx = ctxOf(actor);
    const id = params.employeeId ?? "";
    const life = await loadLifecycleForViewer(ctx, viewer, id);
    if (!life) throw hrNotFound();
    const [checklist, notes] = await Promise.all([listChecklist(ctx, viewer, id), listReviewNotes(ctx, viewer, id)]);
    return serializeLifecycle(id, { life, checklist, notes }, seeOf(actor));
  },
});

const due = defineHrOp({
  id: "lifecycle.due",
  method: "GET",
  path: "/lifecycle/due",
  kind: "read",
  action: "hr.employee.write",
  summary: "The staff to-do panel: probation (PROBATION_END) and contract (CONTRACT_END) dates that are close or past, and open onboarding (ONBOARDING_OPEN) or offboarding (OFFBOARDING_OPEN) checklists with the number of open tasks. The viewer's own record is left out. truncated: true means not every row was returned (200 rows, or more than 2,000 open tasks in the shop).",
  label: "พนักงานที่ต้องจัดการ",
  tool: { name: "hr_lifecycle_due", skill: "hr" },
  hr: { personKeys: ["hr.employee.create"] },
  test: TEST,
  input: NONE,
  async handler({ actor }) {
    const r = await lifecycleDue(ctxOf(actor), await hrOpViewer(actor));
    if (!r) throw hrNotFound();
    const out = r.items.map(serializeLifecycleDue);
    return r.capped ? withExtra(out, { truncated: true }) : out;
  },
});

const lineLink = defineHrOp({
  id: "lineLink.get",
  method: "GET",
  path: "/employees/{employeeId}/line",
  kind: "read",
  action: "hr.employee.write",
  summary: "Whether a working employee linked a LINE account for staff messages: ACTIVE (with linkedAt), PENDING or NONE (also when the link no longer works). Reading changes nothing. The LINE account itself is never returned.",
  label: "สถานะผูก LINE ของพนักงาน",
  tool: { name: "hr_line_link_get", skill: "hr" },
  hr: { personKeys: ["hr.employee.create"] },
  test: TEST,
  input: NONE,
  async handler({ actor, params }) {
    const viewer = await hrOpViewer(actor);
    const id = await visibleEmployee(actor, viewer, params.employeeId);
    const r = await employeeLineStatus(ctxOf(actor), viewer, { employeeId: id }, { readOnly: true });
    if (!r.ok) throw hrNotFound();
    return serializeLineLink(id, r);
  },
});

export const PEOPLE_READ_OPS: HrApiOp[] = [schedule, lifecycle, due, lineLink];
