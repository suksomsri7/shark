// hr-api-ratchet.mts — รายการตรึงของ HR API (HRAPI-0 รอบแก้) — ใช้ร่วมกัน: fitness F13.23–F13.24 · qc-hr-h4.8 S8 · qc-hr-api-0b
//
// 1) LEGACY_SCOPE_OPS — scope ที่ "คีย์ซึ่งออกไปแล้ว" ถืออยู่ → op ที่ใช้ได้ด้วย scope นั้น
//    เพิ่ม op ที่นี่ = คีย์เก่าทุกใบได้ความสามารถนั้นทันทีโดยเจ้าของร้านไม่ได้ยินยอมใหม่ ⇒ เพิ่มได้เฉพาะการอ่าน "ข้อมูลชนิดเดียวกับที่คีย์นั้นเห็นอยู่แล้ว"
//    ข้อมูลชนิดใหม่ใช้ scope ใหม่: hr.requests.read (คำขอ) · hr.settings.read (ค่าตั้ง) · hr.payrun.read (รอบเงินเดือน/ปรับเงิน/ค่าจ้างรายคน) · hr.files.read (ไฟล์)
//    งานเขียน: leaves.create ตัวเดียวตลอดไป
export const LEGACY_SCOPE_OPS: Readonly<Record<string, readonly string[]>> = {
  "hr.employee.read": ["units.list", "employees.list", "employees.get", "reports.get", "schedule.get", "holidays.list"], // HRAPI-1 ▸ ตารางประจำ · วันหยุด ◂
  "hr.roster.read": ["shifts.list", "roster.list", "attendance.day", "attendance.month", "attendance.recomputeNeeded", "punches.list", "labor.headcount", "leaves.coverage"], // HRAPI-1 ▸ การมาทำงานชนิดเดียวกับ day/month · HRAPI-1-FIX ▸ จำนวนคนต่อกะ (มติผู้คุม N10) · coverage ต้องถือคู่กับ hr.leave.read (F9) · workEntries.days ย้ายไป hr.payrun.read (F3) ◂
  "hr.leave.read": ["leavePolicies.list", "leaves.list", "leaveBalances.list", "leaves.coverage"], // HRAPI-1 ▸ กะที่ใบลากระทบ ◂
  "hr.leave.request": ["leaves.create", "leaves.cancel"], // HRAPI-24-FIX ▸ leaves.cancel ถือเป็น `needs` คู่กับ hr.time.write (F3) — คีย์ hr-leave เดิมยังยกเลิกไม่ได้ ◂
  "hr.leave.decide": ["leaves.create", "leaves.cancel"],
  "hr.payroll.read": ["payslips.history", "payslips.get"],
};
export const LEGACY_WRITES: readonly string[] = ["leaves.create"];

type OpLike = { id: string; kind: string; action: string; hr: { needs: readonly string[] } };
/** ผลต่างจากรายการตรึง (ว่าง = ผ่าน) */
export function legacyScopeProblems(ops: readonly OpLike[]): string[] {
  const out: string[] = [];
  for (const [scope, pinned] of Object.entries(LEGACY_SCOPE_OPS)) {
    const now = ops.filter((o) => o.action === scope || o.hr.needs.includes(scope));
    for (const o of now) {
      if (!pinned.includes(o.id)) out.push(`${o.id}: ใช้ ${scope} แต่ไม่อยู่ใน LEGACY_SCOPE_OPS`);
      // HRAPI-24-FIX ▸ งานเขียนที่ต้องถือ scope รุ่นใหม่ด้วย = คีย์เก่าทำไม่ได้อยู่แล้ว · ห้ามเฉพาะตัวที่ scope รุ่นเดิมล้วนพอ ◂
      if (o.kind !== "read" && !LEGACY_WRITES.includes(o.id) && [o.action, ...o.hr.needs].every((s) => s in LEGACY_SCOPE_OPS)) out.push(`${o.id}: งานเขียนใช้ ${scope} ไม่ได้`);
    }
    for (const id of pinned) if (!now.some((o) => o.id === id)) out.push(`${id}: อยู่ใน LEGACY_SCOPE_OPS ของ ${scope} แต่ไม่มี op`);
  }
  return out;
}

// 2) UNGATED_WRITERS — บริการเขียนที่ด่าน (คีย์/สาขา/เห็นเงินเดือน/ทุกสาขา) อยู่ใน server action ไม่ได้อยู่ในตัวมัน ⇒ ไฟล์ op ห้ามเอ่ยชื่อ
//    ค่า = ตัวห่อที่มีด่านให้ใช้แทน (`src/lib/modules/hr/*-gated.ts` ของใบ HRAPI-SVC · สาขา wip/hr-api-svc) · ที่มา: inventory §4A + ledger/wo-notes/hrapi-svc.md §1
export const UNGATED_WRITERS: Readonly<Record<string, string>> = {
  createEmployee: "createEmployeeAs", updateEmployee: "updateEmployeeAs", setEmployeeActive: "removeEmployeeAs / restoreEmployeeAs", saveEmployeeProfile: "saveEmployeeProfileAs",
  addEmployeeDoc: "addEmployeeDocAs", removeEmployeeDoc: "removeEmployeeDocAs", setPin: "clearEmployeePinAs", setSchedule: "setWorkScheduleAs",
  addEmployeeBorrowing: "(ยังไม่มีตัวห่อ — แจ้งผู้คุม)", endEmployeeBorrowing: "(ยังไม่มีตัวห่อ — แจ้งผู้คุม)",
  clock: "clockForEmployeeAs", clockWithPin: "(ห้ามเปิด — R3)", kioskClock: "(ห้ามเปิด — R3)", mobileClock: "(ห้ามเปิด — R3)",
  requestLeave: "requestLeaveAs", decideLeave: "decideLeaveGatedAs", bulkDecideLeave: "bulkDecideLeaveAs",
  setSalaryProfile: "setSalaryProfileAs", createPayrollRun: "createPayrollRunAs", createPayrollRunV2: "createPayrollRunAs", recomputeDraftRun: "recomputePayrollRunAs", recomputeRunV2: "recomputePayrollRunAs",
  deleteDraftRun: "deleteDraftPayrollRunAs", approveRun: "approvePayrollRunAs", approveRunV2: "approvePayrollRunAs", markPaid: "payPayrollRunAs", markPaidRun: "payPayrollRunAs", markPaidRunV2: "payPayrollRunAs", payRunV2: "payPayrollRunAs",
  reverseRun: "reversePayrollRunAs", reverseRunV2: "reversePayrollRunAs", requestAdjustment: "requestPayAdjustmentAs", decideAdjustment: "decidePayAdjustmentAs", decideAdjustmentAs: "decidePayAdjustmentAs",
  cancelAdjustment: "cancelPayAdjustmentAs", moveStrandedAdjustment: "moveStrandedPayAdjustmentAs",
};
/** ข้อยกเว้นรายไฟล์: leaves.create ของ H4.8 ตรวจสาขา/คีย์/เจ้าของร้านเองแล้ว (ops/leave.ts leaveEmployeeOf) */
const WRITER_ALLOW: Readonly<Record<string, readonly string[]>> = { "leave.ts": ["requestLeave"] };
/** ชื่อบริการไม่มีด่านที่ไฟล์ op เอ่ยถึง (ตัดคอมเมนต์แล้ว) — `x.requestLeave` · `import { requestLeave as y }` · `(await import(..)).requestLeave` นับหมด · ชื่อช่อง/สตริงไม่นับ · `clock` เป็นคำทั่วไป นับเฉพาะตอนเรียก (โมดูล ./clock ถูกห้ามที่ S8 อยู่แล้ว) */
export function ungatedWriters(file: string, source: string): string[] {
  const code = source.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  const base = file.split("/").pop() ?? file;
  return Object.entries(UNGATED_WRITERS).flatMap(([name, use]) =>
    new RegExp(`(?<![\\w$])${name}${name === "clock" ? "\\s*\\(" : "(?![\\w$])(?!\\s*:)"}`).test(code) && !WRITER_ALLOW[base]?.includes(name) ? [`${base}→${name} (ใช้ ${use})`] : [],
  );
}
