// qc-hr-api-svc.mts — ข้อสอบใบ HRAPI-SVC: ตัวห่อ xxxAs (employees/attendance/leave/payroll-gated.ts) ให้ผลเท่ากับ server action ของหน้าจอทุกผู้ดู
//   แต่ละข้อ = 1 ตัวห่อ × 1 ผู้ดู × 1 เป้าหมาย: รหัสผลที่คาด (อ่านจากโค้ด action — ชื่อข้อมีไฟล์:บรรทัด) + action จริงให้ผลทางเดียวกัน + แถวเท่ากันทั้งสองฝั่ง ·
//   ปฏิเสธ = ไม่มีแถวใดของทั้งร้านเปลี่ยน (13 ตาราง รวมประวัติและเหตุการณ์)
// รัน: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-svc.mts  (--list · --only=<คำในรหัสข้อ>)
// ข้อมูล: ร้านชั่วคราวของตัวเอง (qc-hr-api-svc-*) สร้างด้วย service จริง แล้วกวาดทิ้ง — ไม่แตะร้าน seed (qc-hr-v2)
import { type Any, type Def, type Who, cleanupFx, errText, makeFixtures, makeRegistry, qc4Env, rd, residueOf, vOf } from "./qc-hr-lib.mjs";
import { auditIds, CLOSED_P, OPEN_P, buildWorld, diffState, fd, grant, nextScope, round2, ROUND2, settle, stateOf, tenantDigest, type World } from "./qc-hr-api-svc-lib.mjs";

const SUITE = "qc-hr-api-svc";
const H = "src/lib/modules/hr/";
const lineOf = (file: string, fn: string) => { const i = rd(H + file).split("\n").findIndex((l) => l.includes(`export async function ${fn}(`)); return `${file}:${i + 1}`; };

type Side = "A" | "W";
/** เป้าหมาย: พนักงานคู่แฝด · X = พนักงาน/แถวของร้านอื่น (ระบบของเรา) · XS = ระบบ HR ของร้านอื่น */
type Target = "A" | "B" | "L" | "N" | "X" | "XS";
type Case = {
  id: string; v: string; t: Target; want: string;
  /** ผู้ดูผูกกับพนักงานเป้าหมาย */ self?: boolean; x?: Any;
  /** คีย์ของผู้ใช้ staff/staffA/staffBlind เฉพาะกรณีนี้ */ keys?: string[];
  /** บริการลงประวัติคำปฏิเสธ (เหมือน action) — เทียบเท่ากันสองฝั่ง แต่ไม่ใช่ "ไม่เขียนอะไร" */ audits?: boolean;
  /** (ORACLE-EDIT HR-SCREENFIX-1223: ไม่มีกรณีใดใช้แล้ว — หน้าจอใช้ด่านสาขาประจำเดียวกัน B13) ตัวห่อเข้มกว่าหน้าจอโดยมติผู้คุม: action เขียน แต่ตัวห่อต้องปฏิเสธและไม่เขียนอะไร */ drift?: boolean;
};
type Call = { ctx: { tenantId: string; systemId: string }; e: string; h: Any; n: number; x: Any; who: Who };
type Op = {
  id: string; file: string; action: string; keys: string[]; cases: Case[];
  setup?: (c: Call, side: Side) => Promise<Any>;
  act: (c: Call) => Promise<Any>;
  wrap: (c: Call, viewer: Any) => Promise<Any>;
  state?: (c: Call) => Promise<string>;
  runId?: (c: Call) => Promise<string | null>;
  same?: (a: Any, w: Any) => boolean;
};

const PAY = "hr.payroll.read";
// ── ตารางผลที่คาดของแต่ละชั้นด่าน ──
const c = (v: string, t: Target, want: string, more: Partial<Case> = {}): Case => ({ id: `${v}.${t}${more.id ? `.${more.id}` : ""}`, v, t, want, ...more, ...(more.id ? { id: `${v}.${t}.${more.id}` } : {}) });
/** ระดับพนักงาน (hrTarget ไม่มี day = สาขาประจำ — ยืมตัวไม่นับ) · คีย์ hr.employee.create (MANAGER ผ่านด้วยบทบาท) */
const HOME = (nf = "NOT_FOUND"): Case[] => [
  c("owner", "B", "ok"), c("mgrAll", "N", "ok"), c("mgrA", "A", "ok"), c("mgrA", "B", "OTHER_BRANCH"), c("mgrA", "L", "OTHER_BRANCH"), c("mgrA", "N", "BRANCH_UNASSIGNED"),
  c("staff", "B", "ok"), c("staffA", "A", "ok"), c("staffA", "B", "OTHER_BRANCH"), c("staffNo", "A", "FORBIDDEN"), c("owner", "X", nf), c("owner", "XS", "NOT_FOUND"),
];
/** ระดับพนักงาน + ผู้ดูเงินเดือน (canViewPayroll) */
const HOME_PAY = (): Case[] => [
  c("owner", "B", "ok"), c("mgrAll", "A", "FORBIDDEN"), c("mgrAllPay", "N", "ok"), c("mgrAPay", "A", "ok"), c("mgrAPay", "B", "OTHER_BRANCH"), c("mgrAPay", "L", "OTHER_BRANCH"), c("mgrAPay", "N", "BRANCH_UNASSIGNED"),
  c("staff", "B", "ok"), c("staffA", "B", "OTHER_BRANCH"), c("staffBlind", "A", "FORBIDDEN"), c("staffNo", "A", "FORBIDDEN"), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND"),
];
/** รายการเงินที่มีอยู่แล้ว (payTarget pay=true = ขอบเขตค่าจ้าง · ผู้จำกัดสาขาได้คำตอบเดียวกันทั้งไม่พบ/นอกขอบเขต) */
const PAY_ROW = (): Case[] => [
  c("owner", "B", "ok"), c("mgrAll", "A", "FORBIDDEN"), c("mgrAllPay", "N", "ok"), c("mgrAPay", "A", "ok"), c("mgrAPay", "B", "NOT_FOUND_OR_PAY_SCOPE"), c("mgrAPay", "L", "NOT_FOUND_OR_PAY_SCOPE"), c("mgrAPay", "N", "NOT_FOUND_OR_PAY_SCOPE"),
  c("mgrAPay", "X", "NOT_FOUND_OR_PAY_SCOPE"), c("staff", "B", "ok"), c("staffA", "B", "NOT_FOUND_OR_PAY_SCOPE"), c("staffBlind", "A", "FORBIDDEN"), c("staffNo", "A", "FORBIDDEN"),
  c("mgrAllPay", "A", "SELF_DECISION", { id: "self", self: true }), c("owner", "A", "ok", { id: "self", self: true }), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND"),
];
/** รอบจ่าย (คีย์ + ผู้ดูเงินเดือน + ทุกสาขา) */
const RUN = (nf = "NOT_FOUND", audits = false): Case[] => [
  c("owner", "A", "ok"), c("mgrAllPay", "A", "ok"), c("staff", "A", "ok"), c("mgrAll", "A", "FORBIDDEN"), c("mgrAPay", "A", "ALL_BRANCHES_REQUIRED"), c("staffA", "A", "ALL_BRANCHES_REQUIRED"),
  c("staffBlind", "A", "FORBIDDEN"), c("staffNo", "A", "FORBIDDEN"), c("owner", "X", nf, { audits }), c("owner", "XS", "NOT_FOUND"),
];

let P: Any, M: Any, W!: World, fx: Any;
let F: Any = {}; // แถวของร้านอื่น (leaveId · adjustmentId · docId · runId)
const day = (n: number) => new Date(Date.UTC(2027, 0, 4) + n * 7 * 86_400_000).toISOString().slice(0, 10);
const period = (n: number) => `${2031 + Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
const lastDay = (p: string) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10);
const runOf = async (k: Call) => (await P.hrPayrollRun.findFirst({ where: { tenantId: k.ctx.tenantId, systemId: k.ctx.systemId, periodKey: period(k.n), status: { not: "REVERSED" } }, orderBy: { createdAt: "desc" } }))?.id ?? null;
const draft = async (k: Call) => (await M.pay.createPayrollRun(k.ctx, { periodKey: period(k.n), payDate: new Date(`${lastDay(period(k.n))}T00:00:00Z`) })).id as string;
const approved = async (k: Call) => { const id = await draft(k); const r = await M.pay.approveRun(k.ctx, id); if (!r.ok) throw new Error(`approve: ${r.note}`); return id; };
const adj = async (k: Call, o: Any = {}) => (await P.hrPayAdjustment.create({ data: { ...k.ctx, employeeId: k.e, periodKey: "2030-01", kind: "BONUS", amountSatang: 50_000 + k.n, requestedById: W.who.filer!.id, ...o } })).id as string;
const leave = async (k: Call) => (await M.svc.requestLeave(k.ctx, { employeeId: k.e, type: "PERSONAL", fromDate: day(k.n), toDate: day(k.n) })).id as string;

const FULL_PROFILE = (n: number) => ({ name: `แฝดแก้ ${n}`, nickname: "ชื่อเล่น", code: `C${n}`, phone: "0800000000", email: "a@b.invalid", gender: "MALE", birthDate: "1990-02-03", maritalStatus: "SINGLE", position: "ครัว", department: "หลังร้าน", employmentType: "FULL_TIME", startDate: "2025-01-01", note: "บันทึก" });
const OPS: Op[] = [
  {
    id: "createEmployee", file: "actions.ts", action: "createEmployeeAction", keys: ["hr.employee.create"],
    cases: [
      c("owner", "A", "ok", { id: "nounit", x: "" }), c("owner", "A", "ok", { id: "uB", x: "uB" }), c("mgrA", "A", "ok", { id: "uA", x: "uA" }), c("mgrA", "A", "BRANCH_REQUIRED", { id: "nounit", x: "" }), c("mgrA", "A", "OTHER_BRANCH", { id: "uB", x: "uB" }),
      c("owner", "A", "BRANCH_NOT_FOUND", { id: "bogus", x: "nope" }), c("staff", "A", "ok", { id: "uB", x: "uB" }), c("staffA", "A", "OTHER_BRANCH", { id: "uB", x: "uB" }), c("staffNo", "A", "FORBIDDEN", { x: "uA" }), c("owner", "XS", "NOT_FOUND", { x: "" }),
    ],
    act: (k) => M.act.createEmployeeAction(fd({ systemId: k.ctx.systemId, name: ` คนใหม่ ${k.n} `, phone: " 081 ", position: "", unitId: unitArg(k.x) })),
    wrap: (k, v) => M.emp.createEmployeeAs(k.ctx, v, { name: ` คนใหม่ ${k.n} `, phone: " 081 ", position: "", unitId: unitArg(k.x) }),
    state: async (k) => norm1(await P.hrEmployee.findMany({ where: { systemId: k.ctx.systemId, name: `คนใหม่ ${k.n}` } })),
  },
  {
    id: "updateEmployee", file: "actions.ts", action: "updateEmployeeAction", keys: ["hr.employee.create"], cases: HOME(),
    act: (k) => M.act.updateEmployeeAction(fd({ systemId: k.ctx.systemId, employeeId: k.e, name: ` แก้ชื่อ ${k.n}`, position: "", phone: " 09 " })),
    wrap: (k, v) => M.emp.updateEmployeeAs(k.ctx, v, { employeeId: k.e, name: ` แก้ชื่อ ${k.n}`, position: "", phone: " 09 " }),
  },
  {
    id: "removeEmployee", file: "actions.ts", action: "removeEmployeeAction", keys: ["hr.employee.create"], cases: [...HOME(), c("mgrAll", "A", "SELF", { id: "self", self: true })],
    act: (k) => M.act.removeEmployeeAction(fd({ systemId: k.ctx.systemId, employeeId: k.e })),
    wrap: (k, v) => M.emp.removeEmployeeAs(k.ctx, v, { employeeId: k.e }),
  },
  {
    id: "restoreEmployee", file: "actions.ts", action: "restoreEmployeeAction", keys: ["hr.employee.create"], cases: [...HOME(), c("owner", "A", "STATUS_ENDED", { id: "ended", x: "ENDED" })],
    setup: async (k) => { if (!isForeign(k)) await P.hrEmployee.update({ where: { id: k.e }, data: { active: false, employmentStatus: k.x ?? "PROBATION" } }); },
    act: (k) => M.act.restoreEmployeeAction(fd({ systemId: k.ctx.systemId, employeeId: k.e })),
    wrap: (k, v) => M.emp.restoreEmployeeAs(k.ctx, v, { employeeId: k.e }),
  },
  {
    id: "saveEmployeeProfile", file: "actions.ts", action: "saveEmployeeProfileAction", keys: ["hr.employee.create"],
    cases: [...HOME(), c("mgrA", "A", "OTHER_BRANCH", { id: "moveToB", x: { unitId: "uB" } }), c("mgrA", "A", "BRANCH_REQUIRED", { id: "moveToNone", x: { unitId: "" } }), c("owner", "A", "ok", { id: "moveToB", x: { unitId: "uB" } }),
      c("mgrAllPay", "A", "ok", { id: "sensitive", x: { bankName: "ธนาคาร", bankAccountNo: "123", nationalId: "1234567890123" } }), c("mgrAll", "A", "ok", { id: "sensitiveDropped", x: { bankName: "ห้ามเข้า", nationalId: "9999999999999" } }),
      c("owner", "A", "ok", { id: "ended", x: { employmentStatus: "ENDED" } }), c("owner", "A", "DATE_INVALID", { id: "badDate", x: { birthDate: "31/12/2540" } })],
    act: (k) => M.act.saveEmployeeProfileAction(k.ctx.systemId, k.e, { status: "idle" }, fd(profileArg(k))),
    wrap: (k, v) => M.emp.saveEmployeeProfileAs(k.ctx, v, { employeeId: k.e, profile: profileArg(k) }),
  },
  {
    id: "addEmployeeDoc", file: "actions.ts", action: "addEmployeeDocAction", keys: ["hr.employee.create", PAY], cases: [...HOME_PAY(), c("owner", "A", "URL_INVALID", { id: "badUrl", x: "javascript:alert(1)" })],
    act: (k) => M.act.addEmployeeDocAction(fd({ systemId: k.ctx.systemId, employeeId: k.e, kind: "CONTRACT", title: ` สัญญา ${k.n}`, url: k.x ?? "https://x.invalid/a.pdf", note: "" })),
    wrap: (k, v) => M.emp.addEmployeeDocAs(k.ctx, v, { employeeId: k.e, kind: "CONTRACT", title: ` สัญญา ${k.n}`, url: k.x ?? "https://x.invalid/a.pdf" }),
  },
  {
    id: "removeEmployeeDoc", file: "actions.ts", action: "removeEmployeeDocAction", keys: ["hr.employee.create", PAY], cases: HOME_PAY(),
    setup: async (k) => ({ id: (await P.hrEmployeeDoc.create({ data: { ...k.ctx, employeeId: k.e, kind: "OTHER", title: "ลบฉัน", url: "https://x.invalid" } })).id }),
    act: (k) => M.act.removeEmployeeDocAction(fd({ systemId: k.ctx.systemId, employeeId: k.e, docId: k.h.id })),
    wrap: (k, v) => M.emp.removeEmployeeDocAs(k.ctx, v, { docId: k.h.id }),
  },
  {
    id: "clearPin", file: "actions.ts", action: "setPinAction", keys: ["hr.employee.create"], cases: HOME(),
    setup: async (k) => { if (!isForeign(k)) await P.hrEmployee.update({ where: { id: k.e }, data: { pinHash: `qc-${k.e}-${k.n}`, pinSetAt: new Date() } }); },
    act: (k) => M.act.setPinAction(k.ctx.systemId, k.e, { status: "idle" }, fd({ pin: "" })),
    wrap: (k, v) => M.emp.clearEmployeePinAs(k.ctx, v, { employeeId: k.e }),
  },
  {
    id: "setWorkSchedule", file: "actions.ts", action: "setWorkScheduleAction", keys: ["hr.employee.create"], cases: [...HOME(), c("owner", "A", "TIME_RANGE", { id: "backwards", x: "07:00" })],
    act: (k) => M.act.setWorkScheduleAction(fd({ systemId: k.ctx.systemId, employeeId: k.e, graceMin: String(k.n % 60), "on-1": "on", "start-1": "08:30", "end-1": k.x ?? "17:30", "on-2": "on", "on-3": "on", "off-3": "on" })),
    wrap: (k, v) => M.emp.setWorkScheduleAs(k.ctx, v, { employeeId: k.e, graceMin: k.n % 60, days: [{ weekday: 1, startMin: 510, endMin: k.x ? 420 : 1050 }, { weekday: 2 }, { weekday: 3, dayOff: true }] }),
  },
  {
    id: "clockForEmployee", file: "actions.ts", action: "clockAction", keys: ["hr.attendance.clock", "hr.employee.create"],
    cases: [c("owner", "B", "ok"), c("mgrAll", "N", "ok"), c("mgrA", "A", "ok"), c("mgrA", "L", "ok"), c("mgrA", "B", "OTHER_BRANCH"), c("mgrA", "N", "BRANCH_UNASSIGNED"), c("staff", "B", "ok"),
      c("staff", "B", "FORBIDDEN", { id: "clockKeyOnly", keys: ["hr.attendance.clock"] }), c("staff", "B", "FORBIDDEN", { id: "createKeyOnly", keys: ["hr.employee.create"] }), c("staffA", "L", "ok"), c("staffA", "B", "OTHER_BRANCH"), c("staffNo", "A", "FORBIDDEN"),
      c("mgrAll", "A", "ok", { id: "self", self: true }), c("owner", "A", "NOT_FOUND", { id: "ended", x: "ended" }), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND")],
    setup: async (k) => { if (isForeign(k)) return; await P.hrAttendance.deleteMany({ where: { employeeId: k.e } }); if (k.x === "ended") await P.hrEmployee.update({ where: { id: k.e }, data: { active: false } }); },
    act: (k) => M.act.clockAction(fd({ systemId: k.ctx.systemId, employeeId: k.e, kind: k.n % 2 ? "IN" : "OUT", note: k.n % 3 ? "" : " โน้ต " })),
    wrap: (k, v) => M.att.clockForEmployeeAs(k.ctx, v, { employeeId: k.e, kind: k.n % 2 ? "IN" : "OUT", note: k.n % 3 ? "" : " โน้ต " }),
  },
  {
    id: "requestLeave", file: "actions.ts", action: "requestLeaveAction", keys: ["hr.leave.request", "hr.leave.decide"],
    cases: [c("owner", "B", "ok"), c("mgrAll", "N", "ok"), c("mgrA", "A", "ok"), c("mgrA", "L", "ok"), c("mgrA", "B", "FORBIDDEN"), c("mgrA", "N", "FORBIDDEN"), c("staff", "B", "ok"), c("staffA", "B", "FORBIDDEN"), c("staffNo", "A", "FORBIDDEN"),
      c("staff", "A", "ok", { id: "selfOnly", self: true, x: "self", keys: ["hr.leave.request"] }), c("staff", "A", "NO_EMPLOYEE", { id: "selfUnlinked", x: "self", keys: ["hr.leave.request"] }),
      c("owner", "A", "LEAVE_RANGE", { id: "backwards", x: "backwards" }), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND")],
    act: (k) => M.act.requestLeaveAction(fd({ systemId: k.ctx.systemId, ...(k.x === "self" ? {} : { employeeId: k.e }), type: "SICK", fromDate: day(k.n), toDate: k.x === "backwards" ? day(k.n - 1) : day(k.n), reason: " ไข้ " })),
    wrap: (k, v) => M.lv.requestLeaveAs(k.ctx, v, { ...(k.x === "self" ? {} : { employeeId: k.e }), type: "SICK", fromDate: day(k.n), toDate: k.x === "backwards" ? day(k.n - 1) : day(k.n), reason: " ไข้ " }),
    same: (a, w) => a?.ok === w.ok,
  },
  {
    id: "decideLeave", file: "actions.ts", action: "decideLeaveAction", keys: ["hr.leave.decide"],
    cases: [c("owner", "B", "ok"), c("mgrAll", "N", "ok", { x: { status: "REJECTED" } }), c("mgrA", "A", "ok"), c("mgrA", "L", "ok"), c("mgrA", "B", "OTHER_BRANCH"), c("mgrA", "N", "BRANCH_UNASSIGNED"), c("staff", "B", "ok"), c("staffA", "B", "OTHER_BRANCH"), c("staffNo", "A", "FORBIDDEN"),
      c("mgrAll", "A", "SELF_DECISION", { id: "self", self: true }), c("owner", "A", "ok", { id: "withdraw", x: { status: "REJECTED", from: "APPROVED" } }), c("mgrA", "B", "OTHER_BRANCH", { id: "withdraw", x: { status: "REJECTED", from: "APPROVED" } }),
      c("owner", "A", "STALE", { id: "staleScreen", x: { status: "APPROVED", from: "PENDING", pre: "APPROVED" } }), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND")],
    setup: async (k) => { const id = await leave(k); if (k.x?.from === "APPROVED" || k.x?.pre) await M.svc.decideLeave(k.ctx, id, "APPROVED", W.who.filer!.id, { from: "PENDING" }); return { id }; },
    act: (k) => M.act.decideLeaveAction(fd({ systemId: k.ctx.systemId, leaveId: k.h.id, status: k.x?.status ?? "APPROVED", from: k.x?.from ?? null })),
    wrap: (k, v) => M.lv.decideLeaveGatedAs(k.ctx, v, { leaveId: k.h.id, status: k.x?.status ?? "APPROVED", ...(k.x?.from ? { from: k.x.from } : {}) }),
  },
  {
    id: "setSalaryProfile", file: "payroll-actions.ts", action: "setSalaryProfileAction", keys: ["hr.payroll.create", PAY],
    cases: [...HOME_PAY(), c("mgrAllPay", "A", "ok", { id: "self", self: true }), c("owner", "A", "ok", { id: "otRate", x: { ot: "500.25", otS: 50_025 } }), c("owner", "A", "OT_RATE_BELOW_LAW", { id: "otTooLow", x: { ot: "1.00", otS: 100 } })],
    act: (k) => M.pact.setSalaryProfileAction(fd({ systemId: k.ctx.systemId, employeeId: k.e, baseSalaryBaht: `15,${String(k.n).padStart(3, "0")}.50`, children: "2", spouse: "on", ssoEligible: k.n % 2 ? "on" : "off", taxId: " 77 ", otHourlyRateBaht: k.x?.ot ?? "" })),
    wrap: (k, v) => M.pg.setSalaryProfileAs(k.ctx, v, { employeeId: k.e, baseSalarySatang: 1_500_050 + k.n * 100, children: 2, spouse: true, ssoEligible: k.n % 2 === 1, taxId: " 77 ", otHourlyRateSatang: k.x?.otS ?? null }),
  },
  {
    id: "requestAdjustment", file: "payroll-actions.ts", action: "requestAdjustmentAction", keys: ["hr.payadjust.request"],
    cases: [c("owner", "B", "ok"), c("mgrAll", "N", "ok"), c("mgrAllPay", "B", "ok"), c("mgrA", "A", "ok"), c("mgrA", "L", "ok"), c("mgrAPay", "L", "ok"), c("mgrA", "B", "OTHER_BRANCH"), c("mgrA", "N", "BRANCH_UNASSIGNED"), c("staff", "B", "ok"), c("staffA", "B", "OTHER_BRANCH"), c("staffNo", "A", "FORBIDDEN"),
      c("owner", "A", "ok", { id: "otHours", x: { kind: "OT", hours: 2 } }), c("mgrAll", "A", "ok", { id: "otHours", x: { kind: "OT", hours: 2 } }), c("mgrAll", "A", "NOT_AVAILABLE", { id: "otOffGrid", x: { kind: "OT", hours: 0.1 } }),
      c("owner", "L", "PAY_NO_RATE", { id: "otNoRate", x: { kind: "OT", hours: 2 } }), c("mgrAll", "L", "NOT_AVAILABLE", { id: "otNoRate", x: { kind: "OT", hours: 2 } }), c("mgrAPay", "L", "PAY_NO_RATE_MASKED", { id: "otNoRate", x: { kind: "OT", hours: 2 } }),
      c("owner", "A", "PERIOD_CLOSED", { id: "closed", x: { closed: true } }), c("mgrAll", "A", "NOT_AVAILABLE", { id: "closed", x: { closed: true } }), c("owner", "A", "AMOUNT_REQUIRED", { id: "zero", x: { amount: 0 } }), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND")],
    act: (k) => M.pact.requestAdjustmentAction(k.ctx.systemId, { status: "idle" }, fd({ employeeId: k.e, periodKey: k.x?.closed ? CLOSED_P : OPEN_P, kind: k.x?.kind ?? "BONUS", hours: k.x?.hours ? String(k.x.hours) : "", amountBaht: k.x?.hours ? "" : String(k.x?.amount ?? `1,${String(k.n).padStart(3, "0")}.25`), note: " โบนัส " })),
    wrap: async (k, v) => {
      const r = await M.pg.requestPayAdjustmentAs(k.ctx, v, { employeeId: k.e, periodKey: k.x?.closed ? CLOSED_P : OPEN_P, kind: k.x?.kind ?? "BONUS", ...(k.x?.hours ? { hours: k.x.hours } : { amountSatang: k.x?.amount ?? 100_025 + k.n * 100 }), note: " โบนัส " });
      return r.code === "NOT_AVAILABLE" && k.x?.kind && k.who === W.who.mgrAPay ? { ...r, code: "PAY_NO_RATE_MASKED" } : r; // นอกขอบเขตค่าจ้าง: รหัสกลางเดียวกัน (ป้ายของข้อสอบแยกกรณีเท่านั้น)
    },
    // ข้อความถึงผู้ยื่นต้องเท่ากับหน้าจอทุกไบต์ (ไม่บอกยอดที่คิดจากค่าจ้าง) · amountSatang เฉพาะผู้ดูยอด
    same: (a, w) => typeof a?.message !== "string" || (a.message === (w.ok ? w.message : w.reason) || (!w.ok && !w.reason)) && (!w.ok || (w.amountSatang !== undefined) === /\d บาท/.test(a.message)),
  },
  {
    id: "decideAdjustment", file: "payroll-actions.ts", action: "decideAdjustmentAction", keys: ["hr.payadjust.approve", PAY],
    cases: [...PAY_ROW(), c("staff", "A", "FORBIDDEN", { id: "rejectWithApproveKey", x: { status: "REJECTED" } }), c("staff", "A", "ok", { id: "rejectKey", x: { status: "REJECTED" }, keys: ["hr.payadjust.reject", PAY] }), c("staff", "A", "FORBIDDEN", { id: "approveWithRejectKey", keys: ["hr.payadjust.reject", PAY] }),
      c("mgrAllPay", "A", "SELF_DECISION", { id: "ownFiling", x: { by: "mgrAllPay" } }), c("mgrAllPay", "A", "ok", { id: "selfRejectBonus", self: true, x: { status: "REJECTED" } }), c("mgrAllPay", "A", "SELF_DECISION", { id: "selfRejectDeduction", self: true, x: { status: "REJECTED", kind: "DEDUCTION" } }),
      c("owner", "A", "ALREADY_DECIDED", { id: "decided", x: { pre: "APPROVED" } }), c("owner", "A", "ok", { id: "closedPeriodMoves", x: { periodKey: CLOSED_P } })],
    setup: async (k) => ({ id: await adj(k, { ...(k.x?.kind ? { kind: k.x.kind } : {}), ...(k.x?.pre ? { status: k.x.pre } : {}), ...(k.x?.periodKey ? { periodKey: k.x.periodKey } : {}), ...(k.x?.by ? { requestedById: W.who[k.x.by]!.id } : {}) }) }),
    act: (k) => M.pact.decideAdjustmentAction(fd({ systemId: k.ctx.systemId, id: k.h.id, status: k.x?.status ?? "APPROVED" })),
    wrap: (k, v) => M.pg.decidePayAdjustmentAs(k.ctx, v, { adjustmentId: k.h.id, status: k.x?.status ?? "APPROVED" }),
    same: (a, w) => a?.ok === undefined || (a.ok === w.ok && (a.ok ? (a.reason ?? null) === (w.message ?? null) : !w.reason || a.reason === w.reason)),
  },
  {
    id: "cancelAdjustment", file: "payroll-actions.ts", action: "cancelAdjustmentAction", keys: ["hr.payadjust.approve", PAY], cases: PAY_ROW(),
    setup: async (k) => ({ id: await adj(k) }),
    act: (k) => M.pact.cancelAdjustmentAction(fd({ systemId: k.ctx.systemId, id: k.h.id })),
    wrap: (k, v) => M.pg.cancelPayAdjustmentAs(k.ctx, v, { adjustmentId: k.h.id }),
    same: (a, w) => a?.ok === undefined || (a.ok === w.ok && (a.ok || !w.reason || a.reason === w.reason)),
  },
  {
    id: "moveStranded", file: "payroll-actions.ts", action: "moveStrandedAdjustmentAction", keys: ["hr.payadjust.approve", PAY], cases: [...PAY_ROW(), c("owner", "A", "NOT_STRANDED", { id: "notStranded", x: { periodKey: "2030-03" } })],
    setup: async (k) => ({ id: await adj(k, { status: "APPROVED", periodKey: k.x?.periodKey ?? CLOSED_P }) }),
    act: (k) => M.pact.moveStrandedAdjustmentAction(fd({ systemId: k.ctx.systemId, id: k.h.id })),
    wrap: (k, v) => M.pg.moveStrandedPayAdjustmentAs(k.ctx, v, { adjustmentId: k.h.id }),
    same: (a, w) => a?.ok === w.ok,
  },
  {
    id: "createRun", file: "payroll-actions.ts", action: "createPayrollRunAction", keys: ["hr.payroll.create", PAY],
    cases: [...RUN().filter((x) => x.t !== "X"), c("owner", "A", "DUPLICATE", { id: "duplicate", x: "dup" }), c("owner", "A", "PAYDATE", { id: "farPayDate", x: "2001-01-31" })],
    setup: async (k) => { if (k.x === "dup") await draft(k); },
    act: (k) => M.pact.createPayrollRunAction(null, fd({ systemId: k.ctx.systemId, periodKey: period(k.n), payDate: k.x && k.x !== "dup" ? k.x : lastDay(period(k.n)) })),
    wrap: (k, v) => M.pg.createPayrollRunAs(k.ctx, v, { periodKey: period(k.n), payDate: k.x && k.x !== "dup" ? k.x : lastDay(period(k.n)) }),
    runId: runOf, same: (a, w) => a?.ok === w.ok && (a.ok || !w.reason || a.reason === w.reason),
  },
  {
    id: "recomputeRun", file: "payroll-actions.ts", action: "recomputeDraftRunAction", keys: ["hr.payroll.create", PAY], cases: [...RUN(), c("owner", "A", "NOT_DRAFT", { id: "approved", x: "approved", audits: true })],
    setup: async (k) => { const id = await (k.x === "approved" ? approved(k) : draft(k)); await adj(k, { status: "APPROVED", periodKey: period(k.n) }); return { id }; },
    act: (k) => M.pact.recomputeDraftRunAction(fd({ systemId: k.ctx.systemId, runId: k.h.id })),
    wrap: (k, v) => M.pg.recomputePayrollRunAs(k.ctx, v, { runId: k.h.id }),
    runId: async (k) => k.h.id, same: (a, w) => a?.ok === w.ok,
  },
  {
    id: "deleteDraftRun", file: "payroll-actions.ts", action: "deleteDraftRunAction", keys: ["hr.payroll.create", PAY], cases: [...RUN(), c("owner", "A", "NOT_DRAFT", { id: "approved", x: "approved", audits: true })],
    setup: async (k) => ({ id: await (k.x === "approved" ? approved(k) : draft(k)) }),
    act: (k) => M.pact.deleteDraftRunAction(fd({ systemId: k.ctx.systemId, runId: k.h.id })),
    wrap: (k, v) => M.pg.deleteDraftPayrollRunAs(k.ctx, v, { runId: k.h.id }),
    runId: async (k) => k.h.id, same: (a, w) => a?.ok === w.ok,
  },
  {
    id: "approveRun", file: "payroll-actions.ts", action: "approvePayrollRunAction", keys: ["hr.payroll.approve", PAY], cases: [...RUN("NOT_FOUND", true), c("owner", "A", "STALE", { id: "stale", x: "stale", audits: true }), c("owner", "A", "NOT_DRAFT", { id: "again", x: "approved", audits: true })],
    setup: async (k) => { const id = await (k.x === "approved" ? approved(k) : draft(k)); const r = await P.hrPayrollRun.findUnique({ where: { id }, include: { items: true } }); return { id, net: r.totalNetSatang + (k.x === "stale" ? 1 : 0), items: r.items.length }; },
    act: (k) => M.pact.approvePayrollRunAction(fd({ systemId: k.ctx.systemId, runId: k.h.id, expectNet: String(k.h.net ?? 1), expectItems: String(k.h.items ?? 1) })),
    wrap: (k, v) => M.pg.approvePayrollRunAs(k.ctx, v, { runId: k.h.id, expect: { totalNetSatang: k.h.net ?? 1, itemCount: k.h.items ?? 1 } }),
    runId: async (k) => k.h.id, same: (a, w) => a?.ok === w.ok,
  },
  {
    id: "payRun", file: "payroll-actions.ts", action: "markPaidAction", keys: ["hr.payroll.pay", PAY], cases: [...RUN("NOT_APPROVED", true), c("owner", "A", "NOT_APPROVED", { id: "draft", x: "draft", audits: true })],
    setup: async (k) => ({ id: await (k.x === "draft" ? draft(k) : approved(k)) }),
    act: (k) => M.pact.markPaidAction(fd({ systemId: k.ctx.systemId, runId: k.h.id, ackOtherTaxYear: "on" })), // ORACLE-EDIT (HOTFIX-1223): these runs are planned for another tax year than today — both doors need the acknowledgement
    wrap: (k, v) => M.pg.payPayrollRunAs(k.ctx, v, { runId: k.h.id, acknowledgeOtherTaxYear: true }),
    runId: async (k) => k.h.id,
  },
  {
    id: "reverseRun", file: "payroll-actions.ts", action: "reverseRunAction", keys: ["hr.payroll.reverse", PAY], cases: [...RUN("NOT_FOUND", true), c("staff", "A", "FORBIDDEN", { id: "approveKeyOnly", keys: ["hr.payroll.approve", PAY] }), c("owner", "A", "NO_JV", { id: "draft", x: "draft", audits: true })],
    // ร้านนี้ไม่มีระบบบัญชี ⇒ ตั้ง journalEntryId เองเพื่อผ่านด่าน NO_JV (บริการตอบ "ไม่พบระบบบัญชี" และกลับรอบจริง)
    setup: async (k) => { const id = await (k.x === "draft" ? draft(k) : approved(k)); if (k.x !== "draft") await P.hrPayrollRun.update({ where: { id }, data: { journalEntryId: "qc-api-svc-jv" } }); return { id }; },
    act: (k) => M.pact.reverseRunAction(fd({ systemId: k.ctx.systemId, runId: k.h.id, reason: " ผิดงวด " })),
    wrap: (k, v) => M.pg.reversePayrollRunAs(k.ctx, v, { runId: k.h.id, reason: " ผิดงวด " }),
    runId: async (k) => k.h.id, same: (a, w) => a?.ok === undefined || (a.ok === w.ok && (a.ok || (a.code === w.code && (!w.reason || a.reason === w.reason)))),
  },
];
for (const [id, action, keys, setup, form, wrap] of [
  ["offboardEmployee", "offboardEmployeeAction", ["hr.employee.create"], async () => undefined, (k: Call) => ({ reason: "RESIGNED", note: " ลาออก ", endDate: k.x ?? "", revokeAccess: "on" }), (k: Call, v: Any) => M.life.offboardEmployeeAs(k.ctx, v, { employeeId: k.e, reason: "RESIGNED", note: " ลาออก ", endDate: k.x ?? null, revokeAccess: true })],
  ["confirmProbation", "confirmProbationAction", ["hr.employee.create"], async (k: Call) => { if (!isForeign(k)) await P.hrEmployee.update({ where: { id: k.e }, data: { employmentStatus: "PROBATION" } }); }, () => ({}), (k: Call, v: Any) => M.life.confirmProbationAs(k.ctx, v, { employeeId: k.e })],
  ["addReviewNote", "addReviewNoteAction", ["hr.employee.create"], async () => undefined, (k: Call) => ({ kind: "REVIEW", title: ` ประเมิน ${k.n}`, body: "ดี", periodLabel: "2026-Q4", score: "4", visibleToEmployee: "no" }), (k: Call, v: Any) => M.life.addReviewNoteAs(k.ctx, v, { employeeId: k.e, kind: "REVIEW", title: ` ประเมิน ${k.n}`, body: "ดี", periodLabel: "2026-Q4", score: 4, visibleToEmployee: false })],
  ["startChecklist", "startChecklistAction", ["hr.employee.create"], async (k: Call) => { await P.hrOnboardingTask.deleteMany({ where: { employeeId: k.e } }); }, () => ({ kind: "ONBOARDING" }), (k: Call, v: Any) => M.life.startChecklistAs(k.ctx, v, { employeeId: k.e, kind: "ONBOARDING" })],
] as [string, string, string[], (k: Call) => Promise<Any>, (k: Call) => Any, (k: Call, v: Any) => Promise<Any>][]) {
  const off = id === "offboardEmployee";
  OPS.push({
    id, file: "lifecycle-actions.ts", action, keys, setup, wrap,
    act: (k) => M.lact[action](fd({ systemId: k.ctx.systemId, employeeId: k.e, ...form(k) })),
    // คีย์: สิ้นสุดการจ้าง = canOffboard (MANAGER ผ่านด้วยบทบาท) · อื่น ๆ = OWNER หรือคีย์ที่ให้ชัด
    cases: [c("owner", "B", "ok"), c("mgrAll", "N", off ? "ok" : "FORBIDDEN"), c("staff", "B", "ok"), c("staffA", "A", "ok"), c("staffA", "L", "OTHER_BRANCH"), c("staffA", "B", "OTHER_BRANCH"), c("staffA", "N", "BRANCH_UNASSIGNED"), c("staffNo", "A", "FORBIDDEN"),
      c("staff", "A", "SELF", { id: "self", self: true }), c("owner", "X", "NOT_FOUND"), c("owner", "XS", "NOT_FOUND"), ...(off ? [c("mgrA", "L", "OTHER_BRANCH"), c("owner", "A", "END_FUTURE", { id: "future", x: "2099-01-01" })] : [])],
  });
}
const isForeign = (k: Call) => k.ctx.systemId === W.foreignSys || k.e === W.foreignEmp;
const unitArg = (x: string) => (x === "uA" ? W.uA : x === "uB" ? W.uB : x);
const profileArg = (k: Call) => { const x = { ...FULL_PROFILE(k.n), ...(k.x ?? {}) } as Any; if (x.unitId !== undefined) x.unitId = unitArg(x.unitId); return x; };
let norm1: (v: unknown) => string = () => "";

// ── ข้อเฉพาะ (นอกตาราง) ──
const EXTRA: [string, string][] = [
  ["X.apikeyActor", "ทุกตัวห่อปฏิเสธ viewer สังเคราะห์ (userId ว่าง / apikey:…) = ACTOR_REQUIRED ไม่เขียนอะไร"],
  ["X.badInput", "input ผิด schema = INVALID_INPUT (คีย์ผ่านแล้ว) ไม่เขียนอะไร · ช่องเกิน = ปฏิเสธ · 2026-02-31 ไม่ใช่วัน"],
  ["X.leaveOtherIdSelfOnly", `ผู้ยื่นได้เฉพาะของตัวเองส่ง employeeId คนอื่น: ตัวห่อ FORBIDDEN ไม่เขียนอะไร (action ทิ้งช่องแล้วยื่นเป็นของตัวเอง ${lineOf("actions.ts", "requestLeaveAction")}) — ต่างโดยตั้งใจ เข้มกว่า`],
  ["X.bulkLeave", `bulkDecideLeaveAs = bulkDecideLeaveAction (${lineOf("actions.ts", "bulkDecideLeaveAction")}): ผู้จัดการสาขา A + ใบของ A และ B ⇒ สำเร็จ 1 ไม่ผ่าน 1 แถวเท่ากัน`],
  ["X.bulkLeaveNoKey", "bulkDecideLeaveAs ไม่มีคีย์ = FORBIDDEN ทั้งชุด · ระบบร้านอื่น = NOT_FOUND"],
  ["X.pinRate", `ล้าง PIN ใช้ถังเดียวกับหน้าจอ (${lineOf("actions.ts", "setPinAction")}): ครั้งที่ 11 ใน 10 นาที = RATE_LIMITED PIN ไม่ถูกแตะ`],
  ["X.v2ServiceGap", "createPayrollRunV2 (บริการ) รับผู้ที่มีแต่ hr.payroll.read และผู้จำกัดสาขา — ผ่านด่านสิทธิ์ของบริการ (ไม่ใช่รหัส NO) ⇒ op ต้องใช้ createPayrollRunAs ซึ่งปฏิเสธ FORBIDDEN / ALL_BRANCHES_REQUIRED"],
  ["X.v2Flow", `รอบรุ่น 2 คู่แฝด: สร้าง/ดึงใหม่/อนุมัติ/จ่าย/กลับ ผ่าน action V2 (${lineOf("payroll-actions.ts", "createPayrollRunV2Action")}…) = ตัวห่อ ทุกขั้นผลเดียวกัน แถวรอบ+รายการ+ประวัติเท่ากัน`],
  ["X.v2Gates", "รอบรุ่น 2: 5 ตัวห่อ × ผู้ดู 5 แบบ (ไม่เห็นเงินเดือน · จำกัดสาขา · ไม่มีคีย์ · คีย์ไม่เห็นเงินเดือน · recalculate ไม่มีคีย์ reverse/create) = ปฏิเสธ ไม่เขียนอะไร"],
  ["X.inboxKeyDrift", "decideAdjustmentAs (กล่องคำขอ) ใช้คีย์ approve ตอนไม่อนุมัติ — คนมีแต่ approve ไม่อนุมัติได้ แต่ action/ตัวห่อปฏิเสธ (บันทึกความต่างที่มีอยู่ ไม่ใช่ข้อกำหนด)"],
  ["X.screenSsoTaxId", `ลักษณะที่มีอยู่ของหน้าจอ (${lineOf("payroll-actions.ts", "setSalaryProfileAction")} ): ฟอร์มที่ไม่มีช่องประกันสังคมและ taxId ⇒ คงค่าที่เก็บไว้ เท่าตัวห่อ (เดิมกลับเป็นหักและล้างเลข — HOTFIX-1223)`],
  ...ROUND2,
  ["X.offboardLoanDrift", "ลักษณะที่มีอยู่ (รายงาน): ผู้จัดการสาขาที่ยืมตัวพนักงานมา — removeEmployeeAs ปฏิเสธ OTHER_BRANCH แต่ offboardEmployee (ปุ่มสิ้นสุดการจ้าง) ยอม"],
  ["Z.residue", "กวาดร้านชั่วคราวหมด"],
];
const DEFS: Def[] = [
  ...OPS.flatMap((o) => o.cases.map((k) => [`${o.id}/${k.id}`, o.id, k.want === "ok" ? "MAJOR" : "CRITICAL", "RED", `${o.action} ${lineOf(o.file, o.action)} · ${k.v} → ${k.t}${k.self ? " (ของตัวเอง)" : ""} ⇒ ${k.want}${k.drift ? " (เข้มกว่าหน้าจอ: action ยอม)" : ""}`] as Def)),
  ...EXTRA.map(([id, t]) => [id, "extra", "CRITICAL", "RED", t] as Def),
];
const reg = makeRegistry(SUITE, "", DEFS);
if (process.argv.includes("--list")) { reg.printList(); process.exit(0); }
const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "";

const env = await qc4Env(SUITE);
P = env.P;
const slug = `qc-hr-api-svc-${Date.now().toString(36)}`;
fx = makeFixtures(P, env.coreHash, slug);
const inScope = await nextScope(SUITE); // ก่อน import action ใด ๆ (Next จับ AsyncLocalStorage ตอนโหลดโมดูล)
const imp = async (p: string) => (await import(p)) as Any;
M = {
  sys: await imp("@/lib/modules/system/service"), svc: await imp("@/lib/modules/hr/service"), pay: await imp("@/lib/modules/hr/payroll"),
  act: await imp("@/lib/modules/hr/actions"), pact: await imp("@/lib/modules/hr/payroll-actions"), yact: await imp("@/lib/modules/hr/payroll-pay-year-actions"),
  emp: await imp("@/lib/modules/hr/employees-gated"), att: await imp("@/lib/modules/hr/attendance-gated"), lv: await imp("@/lib/modules/hr/leave-gated"), pg: await imp("@/lib/modules/hr/payroll-gated"),
  life: await imp("@/lib/modules/hr/lifecycle-gated"), lact: await imp("@/lib/modules/hr/lifecycle-actions"), common: await imp("@/lib/modules/hr/gated-common"),
};
const { norm } = await import("./qc-hr-api-svc-lib.mjs");
let crashed = "";
let seq = 0;

async function sideCall(op: Op, k: Case, side: Side, n: number): Promise<{ res: Any; before: string; after: string; tenantSame: boolean | null; err: string }> {
  const who = W.who[k.v]!;
  const foreign = k.t === "X" || k.t === "XS";
  const call: Call = { ctx: { tenantId: W.T, systemId: k.t === "XS" ? W.foreignSys : W.sys[side] }, e: foreign ? W.foreignEmp : W.emp[k.t as "A"][side], h: {}, n, x: k.x, who };
  if (!foreign) await P.hrEmployee.update({ where: { id: call.e }, data: { active: true, employmentStatus: "ACTIVE", endDate: null, unitId: k.t === "A" ? W.uA : k.t === "N" ? null : W.uB, linkedUserId: k.self ? who.id : null } });
  call.h = foreign ? { id: F[op.id] ?? F.run } : ((await op.setup?.(call, side)) ?? {});
  if (!foreign && call.h.id) W.labels.set(call.h.id, "ROW");
  const seen = await auditIds(P, W.T);
  const st = async () => (op.state ? op.state(call) : stateOf(P, W.T, call.ctx.systemId, foreign ? null : call.e, op.runId ? await op.runId(call) : null, W.labels, seen));
  const before = await st();
  const dig = side === "W" && k.want !== "ok" && !k.audits ? await tenantDigest(P, [W.T, W.T2]) : null;
  let res: Any, err = "";
  if (side === "A") { const r = await inScope(who.cookie, () => settle(() => op.act(call))); res = r.value; err = r.err ?? ""; }
  else res = await op.wrap(call, vOf(who)).catch((e: unknown) => ({ ok: false, code: `THROW ${errText(e)}` }));
  const after = await st();
  const tenantSame = dig === null ? null : dig === (await tenantDigest(P, [W.T, W.T2]));
  if (!foreign) await P.hrEmployee.updateMany({ where: { id: call.e }, data: { linkedUserId: null } });
  return { res, before, after, tenantSame, err };
}

try {
  W = await buildWorld(P, fx, M, slug.slice(-6));
  norm1 = (v) => norm(v, W.labels);
  for (const s of ["A", "W"] as const) {
    const x = { tenantId: W.T, systemId: W.sys[s] };
    for (const e of [W.emp.A[s], W.emp.B[s]]) await M.pay.setSalaryProfile(x, { employeeId: e, baseSalarySatang: 2_000_000, ssoEligible: true });
    await P.hrPayrollRun.create({ data: { ...x, periodKey: CLOSED_P, payDate: new Date(`${CLOSED_P}-28T00:00:00Z`), status: "DRAFT", totalGrossSatang: 0, totalSsoEmployeeSatang: 0, totalSsoEmployerSatang: 0, totalWhtSatang: 0, totalNetSatang: 0 } }); // งวดที่ "มีรอบแล้ว"
  }
  {
    const fctx = { tenantId: W.T2, systemId: W.foreignSys };
    await M.pay.setSalaryProfile(fctx, { employeeId: W.foreignEmp, baseSalarySatang: 1_000_000 });
    const a = (await P.hrPayAdjustment.create({ data: { ...fctx, employeeId: W.foreignEmp, periodKey: "2030-01", kind: "BONUS", amountSatang: 1 } })).id;
    F = {
      removeEmployeeDoc: (await P.hrEmployeeDoc.create({ data: { ...fctx, employeeId: W.foreignEmp, kind: "OTHER", title: "x", url: "https://x.invalid" } })).id,
      decideLeave: (await M.svc.requestLeave(fctx, { employeeId: W.foreignEmp, type: "PERSONAL", fromDate: "2027-06-01", toDate: "2027-06-01" })).id,
      decideAdjustment: a, cancelAdjustment: a, moveStranded: a, run: (await M.pay.createPayrollRun(fctx, { periodKey: "2030-01", payDate: new Date("2030-01-31T00:00:00Z") })).id,
    };
  }
  // ═══ ตารางเทียบ ═══
  for (const op of OPS) for (const k of op.cases) {
    const id = `${op.id}/${k.id}`;
    const n = seq++;
    if (ONLY && !id.includes(ONLY)) continue;
    const who = W.who[k.v]!;
    if (["staff", "staffA"].includes(k.v)) await grant(P, who, Object.fromEntries((k.keys ?? op.keys).map((x) => [x, true])));
    if (k.v === "staffBlind") await grant(P, who, Object.fromEntries(op.keys.filter((x) => x !== PAY).map((x) => [x, true])));
    try {
      const a = await sideCall(op, k, "A", n);
      const w = await sideCall(op, k, "W", n);
      const got = w.res?.ok === true ? "ok" : String(w.res?.code);
      const wroteA = a.before !== a.after, wroteW = w.before !== w.after;
      // drift = หน้าจอเขียนแล้วตัวห่อไม่เขียน ⇒ คู่แฝดต่างกันโดยตั้งใจ: ไม่เทียบสองฝั่ง แต่ยังตรวจรหัส · action เขียนจริง · ตัวห่อไม่แตะแถวใดของทั้งร้าน
      const bad = [
        got !== k.want ? `code=${got}` : "",
        k.want === "ok" && !(wroteA && wroteW) ? `no change A=${wroteA} W=${wroteW}` : "",
        k.want !== "ok" && !k.audits && ((k.drift ? !wroteA : wroteA) || wroteW || w.tenantSame !== true) ? `wrote on refusal A=${wroteA} W=${wroteW} tenantSame=${w.tenantSame}` : "",
        !k.drift && a.before !== w.before ? `twin setup differs ${diffState(a.before, w.before)}` : !k.drift && a.after !== w.after ? `rows differ ${diffState(a.after, w.after)}` : "",
        op.same && a.res !== undefined && !op.same(a.res, w.res) ? `reply differs A=${JSON.stringify(a.res).slice(0, 200)} W=${JSON.stringify(w.res).slice(0, 200)}` : "",
      ].filter(Boolean);
      reg.chk(id, !bad.length, k.want, `${bad.join(" · ")}${a.err ? ` [action: ${a.err}]` : ""} ${w.res?.reason ?? ""}`);
    } catch (e) {
      reg.chk(id, false, k.want, `CRASH ${errText(e)}`);
    }
  }
  if (!ONLY || ONLY.startsWith("X")) await extras();
} catch (e) {
  crashed = errText(e);
  console.error(e);
}

async function extras(): Promise<void> {
  const ctxW = { tenantId: W.T, systemId: W.sys.W };
  const guard = async (id: string, fn: () => Promise<[boolean, string]>) => { try { const [ok, note] = await fn(); reg.chk(id, ok, "as titled", note); } catch (e) { reg.chk(id, false, "as titled", `CRASH ${errText(e)}`); } };
  const unchanged = async (fn: () => Promise<void>) => { const b = await tenantDigest(P, [W.T, W.T2]); await fn(); return b === (await tenantDigest(P, [W.T, W.T2])); };
  const e = W.emp.A.W, own = vOf(W.who.owner!);
  const ALL: [string, (v: Any, i: Any) => Promise<Any>][] = Object.entries({ ...M.emp, ...M.att, ...M.lv, ...M.pg, ...M.life }).filter(([n, f]) => n.endsWith("As") && typeof f === "function").map(([n, f]) => [n, (v, i) => (f as Any)(ctxW, v, i)]);
  await guard("X.apikeyActor", async () => {
    const bad: string[] = [];
    const same = await unchanged(async () => { for (const [n, f] of ALL) for (const uid of ["", "apikey:k1"]) { const r = await f({ ...own, userId: uid }, { employeeId: e, name: "x" }); if (r?.code !== "ACTOR_REQUIRED") bad.push(`${n}(${uid || "∅"})=${r?.code}`); } });
    return [!bad.length && same && ALL.length === 41 /* ORACLE-EDIT (HRAPI-7): + ตัวอ่านของการ์ดเงินเดือน 4 ตัว */, `${ALL.length} wrappers bad=${bad.join(",")} same=${same}`];
  });
  await guard("X.badInput", async () => {
    const bad: string[] = [];
    const cases: [string, Any][] = [
      ["createEmployeeAs", { name: "  " }], ["createEmployeeAs", { name: "x", pin: "1234" }], ["updateEmployeeAs", { employeeId: e }], ["saveEmployeeProfileAs", { employeeId: e, profile: { active: false } }], ["addEmployeeDocAs", { employeeId: e, title: "", url: "https://x" }],
      ["setWorkScheduleAs", { employeeId: e, days: [{ weekday: 1 }, { weekday: 1 }] }], ["setWorkScheduleAs", { employeeId: e, graceMin: 121, days: [] }], ["clockForEmployeeAs", { employeeId: e, kind: "BREAK_START" }], ["requestLeaveAs", { employeeId: e, fromDate: "" , toDate: "2027-01-01" }],
      ["decideLeaveGatedAs", { leaveId: "x", status: "CANCELLED" }], ["bulkDecideLeaveAs", { leaveIds: [], status: "APPROVED" }], ["setSalaryProfileAs", { employeeId: e, baseSalarySatang: -1, spouse: false, children: 0, ssoEligible: true }], ["setSalaryProfileAs", { employeeId: e, baseSalarySatang: 1.5 }], ["setSalaryProfileAs", { employeeId: e, ssoEligible: null }], ["offboardEmployeeAs", { employeeId: e }], ["startChecklistAs", { employeeId: e, kind: "x" }], ["listPayrollRunsAs", { take: 51 }],
      ["createPayrollRunAs", { periodKey: "2031-13", payDate: "2031-01-31" }], ["createPayrollRunAs", { periodKey: "2031-02", payDate: "2031-02-31" }], ["approvePayrollRunAs", { runId: "x" }], ["payPayrollRunAs", { runId: "x", paidOn: "2026-02-31" }], ["requestPayAdjustmentAs", { employeeId: e, periodKey: "2030-01", kind: "REFUND", amountSatang: 100 }],
      ["requestPayAdjustmentAs", { employeeId: e, periodKey: "2030-01", kind: "BONUS", amountSatang: 3_000_000_000 }], ["decidePayAdjustmentAs", { adjustmentId: "x", status: "PAID" }], ["cancelPayAdjustmentAs", {}], ["deleteDraftPayrollRunAs", { runId: "" }],
    ];
    const same = await unchanged(async () => { for (const [n, i] of cases) { const r = await ALL.find(([x]) => x === n)![1](own, i); if (r?.code !== "INVALID_INPUT") bad.push(`${n}${JSON.stringify(i).slice(0, 60)}=${r?.code}`); } });
    return [!bad.length && same, `bad=${bad.join(" ; ")} same=${same}`];
  });
  await guard("X.leaveOtherIdSelfOnly", async () => {
    const s = W.who.staff!; await grant(P, s, { "hr.leave.request": true });
    await P.hrEmployee.update({ where: { id: e }, data: { linkedUserId: s.id } });
    let r: Any; const same = await unchanged(async () => { r = await M.lv.requestLeaveAs(ctxW, vOf(s), { employeeId: W.emp.B.W, fromDate: "2028-02-01", toDate: "2028-02-01" }); });
    await P.hrEmployee.update({ where: { id: e }, data: { linkedUserId: null } });
    return [r.code === "FORBIDDEN" && same, `${JSON.stringify(r)} same=${same}`];
  });
  await guard("X.bulkLeave", async () => {
    const out: Any = {};
    for (const s of ["A", "W"] as const) {
      const x = { tenantId: W.T, systemId: W.sys[s] };
      const ids = [W.emp.A[s], W.emp.B[s]].map((emp, i) => M.svc.requestLeave(x, { employeeId: emp, type: "PERSONAL", fromDate: `2035-03-0${i + 5}`, toDate: `2035-03-0${i + 5}` }));
      const [la, lb] = (await Promise.all(ids)).map((r: Any) => r.id as string);
      const m = W.who.mgrA!;
      const r = s === "A" ? (await inScope(m.cookie, () => settle(() => M.act.bulkDecideLeaveAction(x.systemId, { status: "idle" }, fd({ leaveIds: [la!, lb!], status: "APPROVED" }))))).value : await M.lv.bulkDecideLeaveAs(x, vOf(m), { leaveIds: [la, lb], status: "APPROVED" });
      const st = (await P.hrLeave.findMany({ where: { id: { in: [la, lb] } }, orderBy: { fromDate: "asc" }, select: { status: true, decidedById: true } })).map((l: Any) => `${l.status}/${l.decidedById === m.id}`).join(",");
      out[s] = { done: r?.done, failed: r?.failed?.length, reason: r?.failed?.[0]?.reason, code: r?.failed?.[0]?.code, st };
    }
    return [out.A.done === 1 && out.W.done === 1 && out.W.code === "OTHER_BRANCH" && out.A.reason === out.W.reason && out.A.st === out.W.st && out.W.st === "APPROVED/true,PENDING/false", JSON.stringify(out)];
  });
  await guard("X.bulkLeaveNoKey", async () => {
    let r: Any, r2: Any;
    const same = await unchanged(async () => { r = await M.lv.bulkDecideLeaveAs(ctxW, vOf(W.who.staffNo!), { leaveIds: ["x"], status: "APPROVED" }); r2 = await M.lv.bulkDecideLeaveAs({ tenantId: W.T, systemId: W.foreignSys }, own, { leaveIds: [F.decideLeave], status: "APPROVED" }); });
    return [r.code === "FORBIDDEN" && r2.code === "NOT_FOUND" && same, `${r.code} ${r2.code} ${same}`];
  });
  await guard("X.pinRate", async () => {
    const s = W.who.filer!; await grant(P, s, { "hr.employee.create": true });
    const codes: string[] = [];
    for (let i = 0; i < 10; i++) codes.push((await M.emp.clearEmployeePinAs(ctxW, vOf(s), { employeeId: e })).ok ? "ok" : "no");
    await P.hrEmployee.update({ where: { id: e }, data: { pinHash: "qc-keep", active: true } });
    const r = await M.emp.clearEmployeePinAs(ctxW, vOf(s), { employeeId: e });
    const scr = (await inScope(s.cookie, () => settle(() => M.act.setPinAction(W.sys.W, e, { status: "idle" }, fd({ pin: "" }))))).value;
    const kept = (await P.hrEmployee.findUnique({ where: { id: e } })).pinHash === "qc-keep";
    return [codes.every((x) => x === "ok") && r.code === "RATE_LIMITED" && scr?.status === "error" && kept, `${codes.join("")} 11th=${r.code} screen=${scr?.message} kept=${kept}`];
  });
  await guard("X.inboxKeyDrift", async () => {
    const s = W.who.staff!; await grant(P, s, { "hr.payadjust.approve": true, [PAY]: true });
    const mk = async () => (await P.hrPayAdjustment.create({ data: { ...ctxW, employeeId: e, periodKey: "2030-05", kind: "BONUS", amountSatang: 100, requestedById: W.who.filer!.id } })).id;
    const old = await M.pay.decideAdjustmentAs(ctxW, vOf(s), await mk(), "REJECTED");
    const now = await M.pg.decidePayAdjustmentAs(ctxW, vOf(s), { adjustmentId: await mk(), status: "REJECTED" });
    // ORACLE-EDIT (HR-SCREENFIX-1223): the inbox now asks for the reject key too (B14) — both doors refuse
    return [old.ok === false && now.code === "FORBIDDEN", `inbox=${JSON.stringify(old)} wrapper=${now.code}`];
  });
  await guard("X.screenSsoTaxId", async () => {
    const read = async () => { const r = await P.hrSalaryProfile.findFirst({ where: { employeeId: e } }); return `${r.ssoEligible}/${r.taxId}`; };
    const w = await M.pg.setSalaryProfileAs(ctxW, own, { employeeId: e, baseSalarySatang: 2_000_000, spouse: false, children: 0, ssoEligible: false, taxId: "555" });
    const viaWrapper = await read();
    await inScope(W.who.owner!.cookie, () => settle(() => M.pact.setSalaryProfileAction(fd({ systemId: W.sys.W, employeeId: e, baseSalaryBaht: "20000", children: "0" })))); // = ฟอร์มจริงเมื่อไม่ติ๊ก
    const viaScreen = await read();
    return [w.ok && viaWrapper === "false/555" && viaScreen === "false/555" /* ORACLE-EDIT (HOTFIX-1223 B1 B29): the recorded screen bug is fixed — a form without the two fields keeps them, like the wrapper */, `wrapper=${viaWrapper} screen=${viaScreen}`];
  });
  await guard("X.offboardLoanDrift", async () => {
    const L = W.emp.L.W, m = vOf(W.who.mgrA!), life = (await import("@/lib/modules/hr/lifecycle")) as Any;
    await P.hrEmployee.update({ where: { id: L }, data: { active: true, employmentStatus: "ACTIVE", endDate: null } });
    const a = await M.emp.removeEmployeeAs(ctxW, m, { employeeId: L }), b = await life.offboardEmployee(ctxW, m, L, { reason: "OTHER" });
    return [a.code === "OTHER_BRANCH" && b.ok === true, `remove=${a.code} offboard=${JSON.stringify(b).slice(0, 80)}`];
  });
  await round2({ P, M, W, own, ctxW, guard, unchanged, vOf, grant });
  // ── เครื่องรุ่น 2 ── (ต้องมีตารางกฎหมาย ACTIVE — ใส่แถวของตัวเอง ลบตอนจบ เหมือน qc-hr-taxopt-f3)
  const LAWJ = JSON.parse(rd("scripts/fixtures/hr-h3.4-vectors.json")).law as Any;
  for (const kind of ["SSO", "TAX_BRACKET", "DEDUCTION"]) await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2026-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc hr api svc', 'QC', now())`, `${slug}-${kind}`, kind, JSON.stringify(LAWJ[kind]));
  for (const s of ["A", "W"] as const) {
    const x = { tenantId: W.T, systemId: W.sys2[s] };
    for (const k of ["A", "B"] as const) await M.pay.setSalaryProfile(x, { employeeId: W.emp2[k][s], baseSalarySatang: k === "A" ? 2_000_000 : 3_000_000, ssoEligible: true });
    const r = await M.pay.setPayrollEngine(x, own, { engineVersion: 2 });
    if (!r.ok) throw new Error(`engine2: ${r.reason}`);
  }
  const ctx2 = { tenantId: W.T, systemId: W.sys2.W };
  await guard("X.v2ServiceGap", async () => {
    const s = W.who.staff!; await grant(P, s, { [PAY]: true });
    const bad = { periodKey: "2026-13", payDate: new Date() }; // งวดผิดรูป = ไม่เขียนอะไร แต่รู้ว่าผ่านด่านสิทธิ์แล้ว (รหัส PERIOD มาหลัง NO)
    const raw = await M.pay.createPayrollRunV2(ctx2, vOf(s), bad), rawA = await M.pay.createPayrollRunV2(ctx2, vOf(W.who.mgrAPay!), bad), blind = await M.pay.createPayrollRunV2(ctx2, vOf(W.who.mgrAll!), bad);
    const good = { periodKey: "2026-10", payDate: "2026-10-31" };
    const w1 = await M.pg.createPayrollRunAs(ctx2, vOf(s), good), w2 = await M.pg.createPayrollRunAs(ctx2, vOf(W.who.mgrAPay!), good);
    return [raw.code === "PERIOD" && rawA.code === "PERIOD" && blind.code === "NO" && w1.code === "FORBIDDEN" && w2.code === "ALL_BRANCHES_REQUIRED", `service: readOnly=${raw.code} branchLimited=${rawA.code} blind=${blind.code} · wrapper ${w1.code} ${w2.code}`];
  });
  await guard("X.v2Flow", async () => {
    const o = W.who.owner!, notes: string[] = [];
    const seen = await auditIds(P, W.T);
    const st = async (s: Side, id: string | null) => stateOf(P, W.T, W.sys2[s], W.emp2.A[s], id, W.labels, seen);
    const id: Any = {};
    const step = async (name: string, act: () => Promise<Any>, wrap: () => Promise<Any>, wantOk: boolean | null = true) => {
      const a = await inScope(o.cookie, () => settle(act)); const w = await wrap();
      if (a.value?.id) id.A = a.value.id; if (w.runId) id.W = w.runId;
      if (id.A) W.labels.set(id.A, "ROW"); if (id.W) W.labels.set(id.W, "ROW");
      const [x, y] = [await st("A", id.A ?? null), await st("W", id.W ?? null)];
      if (a.value?.ok !== w.ok || (wantOk !== null && w.ok !== wantOk)) notes.push(`${name}: A=${JSON.stringify(a.value ?? a.err)} W=${JSON.stringify(w)}`);
      if (x !== y) notes.push(`${name}: rows ${diffState(x, y)}`);
    };
    const base = () => fd({ systemId: W.sys2.A, runId: id.A ?? "" });
    const f = (o2: Any) => { const b = base(); for (const [k, v] of Object.entries(o2)) b.set(k, String(v)); return b; };
    await step("create", () => M.pact.createPayrollRunV2Action(f({ periodKey: "2026-10", payDate: "2026-10-31" })), () => M.pg.createPayrollRunAs(ctx2, own, { periodKey: "2026-10", payDate: "2026-10-31" }));
    if (!id.A || !id.W) return [false, notes.join(" ¦ ")];
    await step("recompute", () => M.pact.recomputeRunV2Action(f({})), () => M.pg.recomputePayrollRunAs(ctx2, own, { runId: id.W }));
    const r = await P.hrPayrollRun.findUnique({ where: { id: id.W }, include: { items: true } });
    const ex = { net: r.totalNetSatang, items: r.items.length };
    await step("approve.stale", () => M.pact.approveRunV2Action(f({ net: ex.net + 1, items: ex.items })), () => M.pg.approvePayrollRunAs(ctx2, own, { runId: id.W, expect: { totalNetSatang: ex.net + 1, itemCount: ex.items } }), false);
    await step("approve", () => M.pact.approveRunV2Action(f(ex)), () => M.pg.approvePayrollRunAs(ctx2, own, { runId: id.W, expect: { totalNetSatang: ex.net, itemCount: ex.items } }));
    await step("pay.badDate", () => M.pact.payRunV2Action(f({ paidOn: "2027-06-01" })), () => M.pg.payPayrollRunAs(ctx2, own, { runId: id.W, paidOn: "2027-06-01" }), false);
    await step("pay", () => M.pact.payRunV2Action(f({})), () => M.pg.payPayrollRunAs(ctx2, own, { runId: id.W }));
    await step("reverse", () => M.pact.reverseRunV2Action(f({ reason: "x" })), () => M.pg.reversePayrollRunAs(ctx2, own, { runId: id.W, reason: "x" }), null); // ไม่มีสมุดบัญชี — ผลใดก็ได้ แต่ต้องเหมือนกัน
    return [!notes.length && ex.items === 2 && ex.net > 0, notes.join(" ¦ ") || `items=${ex.items} net=${ex.net}`];
  });
  await guard("X.v2Gates", async () => {
    const run = (await P.hrPayrollRun.create({ data: { ...ctx2, periodKey: "2026-09", payDate: new Date("2026-09-30T05:00:00Z"), status: "DRAFT", engineVersion: 2, inputDigest: "qc", totalGrossSatang: 0, totalSsoEmployeeSatang: 0, totalSsoEmployerSatang: 0, totalWhtSatang: 0, totalNetSatang: 0 } })).id as string;
    const bad: string[] = [];
    const calls: [string, string, Any][] = [["createPayrollRunAs", "hr.payroll.create", { periodKey: "2026-08", payDate: "2026-08-31" }], ["recomputePayrollRunAs", "hr.payroll.create", { runId: run }], ["approvePayrollRunAs", "hr.payroll.approve", { runId: run, expect: { totalNetSatang: 0, itemCount: 0 } }], ["payPayrollRunAs", "hr.payroll.pay", { runId: run }], ["reversePayrollRunAs", "hr.payroll.reverse", { runId: run }]];
    const same = await unchanged(async () => {
      for (const [n, key, i] of calls) {
        const blind = { ...vOf(W.who.staffBlind!), permissions: { [key]: true } }, lim = { ...vOf(W.who.staffA!), permissions: { [key]: true, [PAY]: true } };
        for (const [v, want] of [[vOf(W.who.mgrAll!), "FORBIDDEN"], [vOf(W.who.mgrAPay!), "ALL_BRANCHES_REQUIRED"], [vOf(W.who.staffNo!), "FORBIDDEN"], [blind, "FORBIDDEN"], [lim, "ALL_BRANCHES_REQUIRED"]] as [Any, string][]) { const r = await M.pg[n](ctx2, v, i); if (r.code !== want) bad.push(`${n}=${r.code}≠${want}`); }
      }
      const payOnly = { ...vOf(W.who.staff!), permissions: { "hr.payroll.pay": true, [PAY]: true } };
      const r = await M.pg.payPayrollRunAs(ctx2, payOnly, { runId: run, yearChoice: "recalculate" }); if (r.code !== "FORBIDDEN") bad.push(`recalculate=${r.code}`);
    });
    return [!bad.length && same, `${bad.join(",")} same=${same}`];
  });
}

if (!process.argv.includes("--keep")) {
  await P.chatRateBucket?.deleteMany({ where: { key: { startsWith: "hr-setpin:", contains: W?.T ?? "∅" } } }).catch(() => undefined);
  for (const t of ["HrReviewNote", "HrOnboardingTask", "HrWorkEntryLine", "HrWorkEntry", "HrAttendanceDay"]) for (const tid of fx.tenants) await P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tid).catch(() => undefined);
  await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE $1`, `${slug}-%`).catch(() => undefined);
  await cleanupFx(P, fx, slug);
  const left = await residueOf(P, fx, slug, "qc-hr-api-svc-");
  left.push(...((await P.$queryRawUnsafe(`SELECT "sourceKey" AS k FROM "HrLawTable" WHERE "sourceKey" LIKE 'qc-hr-api-svc-%'`)) as Any[]).map((x) => x.k));
  reg.chk("Z.residue", !left.length, "none", left.join(","));
}
const code = ONLY ? 0 : reg.finish({ forced: process.env.QC_FORCE === "1", crashed, missing: [] });
await P.$disconnect().catch(() => {});
process.exit(code);
