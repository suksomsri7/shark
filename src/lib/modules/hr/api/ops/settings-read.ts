// ops/settings-read.ts — ค่าตั้ง HR · วันหยุด · ตารางกฎหมาย (HRAPI-1 · แถว S1 RP5) — ตัวอ่านเดียวกับหน้า /hr/settings และ /hr/settings/law
//   ด่านหน้า = hr.employee.create (canManageHrSettings) · ส่วนที่หน้าซ่อน (ค่าทั้งร้าน/จุดลงเวลา/วงจรพนักงาน) ซ่อนเหมือนกัน = null
//   ไม่มี: พิกัดจุดลงเวลา · รุ่นเครื่องเงินเดือน/บัญชี/ธนาคาร/แบบยื่น (อยู่กับใบเงินเดือน) · กะและประเภทการลามี op เดิมแล้ว
import { z } from "zod";
import { thaiDateKey } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { defineHrOp, type HrApiOp } from "../op";
import { ctxOf } from "../read-scope";
import { serializeHoliday, serializeLaw, serializeSettings } from "../serialize-read";
import { getAttendancePayPolicy } from "../../attendance-pay";
import { canManageClockSettings, getAttendancePolicy, getClockPolicy, listClockSites } from "../../clock-settings";
import { getLaborSettings } from "../../labor";
import { loadLawView } from "../../law";
import { canSeeLifecycle, getLifecyclePolicy } from "../../lifecycle";
import { linePolicyOf } from "../../line-link";
import { lineSentThisMonth } from "../../line-notify";
import { getOtPolicy } from "../../ot";
import { hrScopeOf, isAllBranches } from "../../scope";
import { listHolidays } from "../../settings";
import { getNormalMinutesPerDay } from "../../work-entries";

const TEST = "qc-hr-api-1";
/** money: false = ช่อง …Satang ที่นี่เป็นเป้ายอดขายต่อชั่วโมงแรงงานและค่าคงที่ของกฎหมาย ไม่ใช่ค่าจ้างของใคร */
const PAGE = { personKeys: ["hr.employee.create"], money: false };

const settings = defineHrOp({
  id: "settings.get",
  method: "GET",
  path: "/settings",
  kind: "read",
  action: "hr.settings.read",
  summary: "HR settings of the shop: normal minutes per day, clock-in window and clock sites (whether a position is set, never the coordinates), attendance and overtime rules, late and absence deduction rule, labour cost target, LINE messages to staff (lineNotify) and the employee lifecycle rules. A part the viewer cannot see on the settings screen is null. Shifts, leave types and holidays have their own operations; payroll, bank and filing settings are not included.",
  label: "ค่าตั้งงานบุคคล",
  tool: { name: "hr_settings_get", skill: "hr_settings" },
  hr: { ...PAGE, exposes: ["lineNotify"] },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const ctx = ctxOf(actor);
    const viewer = await hrOpViewer(actor);
    const all = isAllBranches(hrScopeOf(viewer));
    const clockOk = canManageClockSettings(viewer);
    const [normalMinutesPerDay, clock, sites, attendance, overtime, attendancePay, labor, line, lineSent, lifecycle] = await Promise.all([
      getNormalMinutesPerDay(ctx),
      clockOk && all ? getClockPolicy(ctx) : null,
      clockOk ? listClockSites(ctx, viewer) : null,
      clockOk && all ? getAttendancePolicy(ctx) : null,
      all ? getOtPolicy(ctx) : null,
      getAttendancePayPolicy(ctx),
      getLaborSettings(ctx, viewer),
      linePolicyOf(ctx),
      lineSentThisMonth(ctx),
      canSeeLifecycle(viewer) ? getLifecyclePolicy(ctx) : null,
    ]);
    return serializeSettings({ normalMinutesPerDay, clock, clockSites: sites?.ok ? sites.items : null, attendance, overtime, attendancePay, labor: labor.ok ? labor.settings : null, line, lineSentThisMonth: lineSent, lifecycle });
  },
});

const holidays = defineHrOp({
  id: "holidays.list",
  method: "GET",
  path: "/holidays",
  kind: "read",
  action: "hr.employee.read",
  summary: "Holidays of one calendar year (Gregorian, default this year) by date: name, kind, whether the shop stays open, and the branch (unitId null = whole shop).",
  label: "วันหยุดของร้าน",
  tool: { name: "hr_holidays_list", skill: "hr_settings" },
  hr: PAGE,
  test: TEST,
  input: z.object({ year: z.coerce.number().int().min(2000).max(2600).optional().describe("Calendar year, e.g. 2026. Default this year.") }).strict(),
  async handler({ actor, input }) {
    const year = input.year ?? Number(thaiDateKey(new Date()).slice(0, 4));
    return (await listHolidays(ctxOf(actor), { year, scope: hrScopeOf(await hrOpViewer(actor)) })).map(serializeHoliday);
  },
});

const law = defineHrOp({
  id: "law.get",
  method: "GET",
  path: "/law",
  kind: "read",
  action: "hr.settings.read",
  summary: "The statutory tables payroll uses, kept by Lekha for every shop: social security, income tax brackets, tax deductions, overtime and minimum wage, with effective date, status and which row is in force today. Rates are basis points, amounts satang. pendingSignOff: true means a needed table has no approved row yet.",
  label: "ตารางกฎหมายเงินเดือน",
  tool: { name: "hr_law_get", skill: "hr_settings", hint: "Read-only reference, not legal advice." },
  hr: PAGE,
  test: TEST,
  input: z.object({}).strict(),
  async handler() {
    return serializeLaw(await loadLawView(thaiDateKey(new Date())));
  },
});

export const SETTINGS_READ_OPS: HrApiOp[] = [settings, holidays, law];
