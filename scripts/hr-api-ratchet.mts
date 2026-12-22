// hr-api-ratchet.mts — รายการตรึงของ HR API (HRAPI-0 รอบแก้) — ใช้ร่วมกัน: fitness F13.29–F13.33 · qc-hr-h4.8 S8 · qc-hr-api-0b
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

// 3) PUNCH_SERVICES — บริการที่สร้างแถวลงเวลาเอง (R3: จอลงเวลา/PIN/GPS/POS) ⇒ ไฟล์ op ห้าม import โมดูลนั้นและห้ามเรียกชื่อเหล่านี้ (รวมที่ service.ts re-export)
//    ORACLE-EDIT (HRAPI-5-FIX · มติผู้คุม): แทนกติกาเดิมที่ห้ามคำว่า clock/punch ใน path — คำใน path ไม่ได้บอกว่า op ทำอะไร (ค่าตั้งการลงเวลาต้องใช้ชื่อตรง ๆ ได้) ส่วน `/time-clock/in` กลับลอดได้
const PUNCH_MODULE = /(^|\/)(clock|pos-seam)$/;
const PUNCH_CALLS = ["clockWithPin", "kioskClock", "mobileClock", "clockSelf", "clockForEmployeeAs"];
//    ORACLE-EDIT (HRAPI-INT): ตัวห่อที่มีด่าน `clockForEmployeeAs` ก็สร้างแถวลงเวลา ⇒ นับด้วย · อนุญาตที่เดียวตามชื่อ: เรียกครั้งเดียว ใน op attendance.clockFor (tool · tier 3 · คนกดยืนยัน) ของ time-decide.ts
const PUNCH_OP = { file: "time-decide.ts", op: "attendance.clockFor", wrapper: "clockForEmployeeAs" } as const;
/** การเรียกตัวห่อทุกจุดอยู่ในคำประกาศของ op ตัวนั้น (ข้อความตั้งแต่ `id: "attendance.clockFor"` จนถึง defineHrOp ตัวถัดไป) และมีครั้งเดียว */
function punchWrapperAllowed(base: string, code: string): boolean {
  if (base !== PUNCH_OP.file) return false;
  const all = code.split(`${PUNCH_OP.wrapper}(`).length - 1;
  const own = (code.split(`id: "${PUNCH_OP.op}"`)[1] ?? "").split("defineHrOp(")[0]!.split(`${PUNCH_OP.wrapper}(`).length - 1;
  return all === 1 && own === 1;
}
/** op ที่ลงเวลาให้คนได้มีตัวเดียว และคีย์เรียกตรงไม่ได้ */
export function punchOpProblems(ops: readonly { id: string; hr: { channel: string; tier?: number } }[]): string[] {
  const made = ops.filter((o) => o.id === PUNCH_OP.op);
  return made.length === 1 && made[0]!.hr.channel === "tool" && made[0]!.hr.tier === 3 ? [] : [`${PUNCH_OP.op} ต้องมีตัวเดียว และเป็น tool · tier 3`];
}
export function punchServiceUse(file: string, source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
  const base = file.split("/").pop() ?? file;
  const mods = [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`]([^"'`]+)["'`]/g)].map((m) => m[1]!.replace(/\.(ts|js|mjs)$/, "")).filter((m) => PUNCH_MODULE.test(m));
  const bare = code.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');
  const calls = PUNCH_CALLS.filter((n) => new RegExp(`(?<![\\w$])${n}(?![\\w$])`).test(bare) && !(n === PUNCH_OP.wrapper && punchWrapperAllowed(base, code)));
  if (/(?<![\w$])clock\s*\(/.test(bare) || /\bimport\b[^;]*\{[^}]*(?<![\w$])clock(?![\w$])[^}]*\}\s*from/.test(bare)) calls.push("clock");
  return [...mods.map((m) => `${base} → ${m}`), ...calls.map((n) => `${base} → ${n}()`)];
}

// 4) CONSENT_PIN (HRAPI-FINAL-FIX N7) — เครื่องมือต่อหัวข้อที่คนติ๊กยินยอมให้แอปภายนอก ผูกกับเลขของหน้าความยินยอม (HR_CONSENT_MARK)
//    ความยินยอมเก็บเป็น "หัวข้อ" ไม่ใช่รายชื่อเครื่องมือ ⇒ เพิ่มเครื่องมือเข้าหัวข้อ = แอปที่เชื่อมไว้แล้วทุกตัวได้ทันทีโดยเจ้าของข้อมูลไม่ได้ยินยอม
//    แก้รายการนี้ = ตัดสินใจแล้วว่า: (ก) ข้อความยินยอมเดิม (consent.ts HR_CONSENT_TEXT) ครอบของใหม่อยู่แล้ว ⇒ แก้รายการอย่างเดียว
//                                 (ข) เป็นข้อมูลชนิดใหม่ ⇒ แก้ข้อความ + ขึ้นเลข HR_CONSENT_MARK (ทุกคนต้องเชื่อมใหม่) + แก้ `mark` ที่นี่
export const CONSENT_PIN: Readonly<{ mark: string; skills: Readonly<Record<string, readonly string[]>> }> = { mark: "hr:consent-1", skills: {
  hr: ["hr_checklist_tasks_update", "hr_checklists_start", "hr_draft_roster", "hr_employees_confirm_probation", "hr_employees_create", "hr_employees_get", "hr_employees_list", "hr_employees_offboard", "hr_employees_restore", "hr_employees_update", "hr_flag_pattern", "hr_labor_percent", "hr_late_report", "hr_leave_balance", "hr_lifecycle_due", "hr_lifecycle_get", "hr_line_link_delete", "hr_line_link_get", "hr_notes_create", "hr_pin_clear", "hr_reports_get", "hr_units_list", "hr_who_is_on_today", "pending_leaves"],
  hr_time: ["hr_attendance_clock_for", "hr_attendance_day", "hr_attendance_month", "hr_attendance_recompute", "hr_attendance_recompute_needed", "hr_corrections_cancel", "hr_corrections_create", "hr_corrections_decide", "hr_corrections_list", "hr_labor_headcount", "hr_leave_balances_list", "hr_leave_policies_list", "hr_leaves_cancel", "hr_leaves_coverage", "hr_leaves_create", "hr_leaves_decide", "hr_leaves_decide_batch", "hr_leaves_list", "hr_leaves_revoke", "hr_ot_requests_cancel", "hr_ot_requests_create", "hr_ot_requests_decide", "hr_ot_requests_list", "hr_ot_requests_revoke", "hr_punches_list", "hr_requests_decide_batch", "hr_requests_list", "hr_roster_copy_week", "hr_roster_entries_create", "hr_roster_entries_delete", "hr_roster_entries_update", "hr_roster_generate", "hr_roster_list", "hr_roster_publish", "hr_schedule_get", "hr_schedule_set", "hr_shifts_list", "hr_swaps_decide", "hr_swaps_list", "hr_work_entries_days"],
  hr_payroll: ["hr_attendance_deductions_get", "hr_attendance_deductions_list", "hr_attendance_deductions_sync", "hr_bank_files_create", "hr_bank_files_list", "hr_bank_presets_create", "hr_bank_presets_delete", "hr_bank_profile_update", "hr_bank_settings_get", "hr_filing_person_update", "hr_filing_profile_update", "hr_filings_create", "hr_filings_list", "hr_labor_get", "hr_opening_ytd_bulk_update", "hr_opening_ytd_list", "hr_opening_ytd_none", "hr_opening_ytd_update", "hr_pay_adjustments_approve", "hr_pay_adjustments_create", "hr_pay_adjustments_delete", "hr_pay_adjustments_give_back", "hr_pay_adjustments_give_back_period", "hr_pay_adjustments_list", "hr_pay_adjustments_move", "hr_pay_adjustments_reject", "hr_payroll_left_out_list", "hr_payroll_runs_approve", "hr_payroll_runs_confirm_branch", "hr_payroll_runs_create", "hr_payroll_runs_delete", "hr_payroll_runs_employee_get", "hr_payroll_runs_get", "hr_payroll_runs_list", "hr_payroll_runs_pay", "hr_payroll_runs_pay_as_calculated", "hr_payroll_runs_recalculate_pay_year", "hr_payroll_runs_recompute", "hr_payroll_runs_reverse", "hr_payroll_settings_attendance_pay_update", "hr_payroll_settings_book_update", "hr_payroll_settings_engine_update", "hr_payroll_settings_get", "hr_payroll_settings_pay_account_update", "hr_payroll_settings_posting_update", "hr_payroll_work_entries_build", "hr_payroll_work_entries_finalize", "hr_payroll_work_entries_list", "hr_payslips_get", "hr_payslips_history", "hr_salary_certs_create", "hr_salary_certs_list", "hr_salary_certs_reject", "hr_salary_certs_void", "hr_salary_profiles_list", "hr_salary_profiles_update", "hr_stock_charges_create", "hr_stock_charges_list", "hr_stock_charges_mark_repaid", "hr_stock_charges_mine", "hr_stock_charges_withdraw", "hr_stock_charges_withdraw_mine", "hr_tax_certs_create", "hr_tax_certs_create_bulk", "hr_tax_certs_list", "hr_tax_certs_summary", "hr_tax_certs_void"],
  hr_settings: ["hr_api_keys_list", "hr_api_keys_revoke", "hr_attendance_alerts_update", "hr_attendance_policy_update", "hr_clock_policy_update", "hr_clock_sites_update", "hr_holidays_apply_preset", "hr_holidays_create", "hr_holidays_delete", "hr_holidays_list", "hr_holidays_update", "hr_labor_settings_update", "hr_law_get", "hr_leave_policies_add_preset", "hr_leave_policies_archive", "hr_leave_policies_create", "hr_leave_policies_set_paid", "hr_leave_policies_update", "hr_leave_presets_list", "hr_lifecycle_boards_list", "hr_lifecycle_policy_update", "hr_line_policy_update", "hr_normal_minutes_update", "hr_ot_policy_update", "hr_settings_get", "hr_shifts_archive", "hr_shifts_create", "hr_shifts_set_times", "hr_shifts_update"],
  hr_self: ["hr_me_advances_cancel", "hr_me_advances_create", "hr_me_certs_list", "hr_me_corrections_cancel", "hr_me_corrections_create", "hr_me_get", "hr_me_leave_balances_list", "hr_me_leaves_cancel", "hr_me_leaves_create", "hr_me_leaves_preview", "hr_me_line_delete", "hr_me_notes_ack", "hr_me_notes_list", "hr_me_ot_cancel", "hr_me_ot_create", "hr_me_payslips_get", "hr_me_payslips_list", "hr_me_punches_list", "hr_me_requests_list", "hr_me_salary_certs_cancel", "hr_me_salary_certs_request", "hr_me_shifts_list", "hr_me_stock_charges_list", "hr_me_swaps_cancel", "hr_me_swaps_create", "hr_me_swaps_respond", "hr_me_swaps_targets", "hr_me_today", "hr_me_week"],
} };
/** หัวข้อในทะเบียนสกิลต่างจากที่ตรึงไว้ตรงไหน (ว่าง = ผ่าน) */
export function consentPinProblems(mark: string, skills: readonly { id: string; tools: readonly string[] }[]): string[] {
  const out = mark === CONSENT_PIN.mark ? [] : [`เลขหน้าความยินยอม ${mark} ≠ ที่ตรึง ${CONSENT_PIN.mark}`];
  for (const [id, pinned] of Object.entries(CONSENT_PIN.skills)) {
    const now = skills.find((s) => s.id === id)?.tools ?? [];
    out.push(...now.filter((t) => !pinned.includes(t)).map((t) => `${id}: +${t} (ยังไม่ได้ตรึง)`), ...pinned.filter((t) => !now.includes(t)).map((t) => `${id}: −${t} (ตรึงไว้แต่ไม่มี)`));
  }
  return out;
}
// 5) เครื่องมือที่มีตัวเลขเงินต้องอยู่ในหัวข้อที่ข้อความยินยอมพูดถึงเงิน ทั้งสองภาษา (F2)
export const speaksOfPay = (t: { th: string; en: string } | undefined): boolean => !!t && /เงินเดือน|ค่าแรง/.test(t.th) && /pay|salar|labour cost/i.test(t.en);
export function moneyConsentProblems(ops: readonly { id: string; tool?: { skill?: string } | null; hr: { money?: unknown } }[], text: Readonly<Record<string, { th: string; en: string }>>): string[] {
  return ops.filter((o) => o.tool && o.hr.money !== undefined && o.hr.money !== false && !speaksOfPay(text[o.tool.skill ?? "hr"])).map((o) => `${o.id}: มีเงิน แต่ข้อความยินยอมของ ${o.tool!.skill ?? "hr"} ไม่พูดถึงเงิน`);
}
