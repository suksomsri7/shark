import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server"; // HR VIS-5e · A ◂
import { requireTenant } from "@/lib/core/context";
import { prisma } from "@/lib/core/db";
import { systemDef } from "@/lib/systems";
import { formatShortDate, thaiDateKey } from "@/lib/ui/date"; // HR VIS-5e · A ◂
import { HrDateField, HrTimeField, HrYearField } from "@/lib/modules/hr/date-fields"; // HR VIS-5e · A ◂
import { hrTabsFor } from "@/lib/modules/hr/ui"; // HR H2.10 ▸ hrTabsFor ◂
import { hrViewerOf } from "@/lib/modules/hr/privacy";
// HR H1.2 ▸ ตัวกันของหน้า (F16.3) = ขอบเขตสาขาจาก hr/scope — รายการ/ตัวเลือกสาขาตามขอบเขตของผู้ดู ◂
import { hrScopeOf, isAllBranches, unitsForScope } from "@/lib/modules/hr/scope";
import { canManageHrSettings, listHolidays, listLeavePolicies, listShifts, SETTINGS_TEXT } from "@/lib/modules/hr/settings";
import { TIME_RULE_TEXT } from "@/lib/modules/hr/time-rules";
import { HR_UNIT_NOT_FOUND_TEXT } from "@/lib/modules/hr/scope";
import {
  archiveLeavePolicyAction,
  archiveShiftAction,
  createLeavePolicyAction,
  createShiftAction,
  deleteHolidayAction,
  upsertHolidayAction,
  saveClockPolicyAction, // HR H2.4 ◂
  saveClockSiteAction, // HR H2.4 ◂
} from "@/lib/modules/hr/settings-actions";
import { applyHolidayPresetAction } from "@/lib/modules/hr/settings-actions"; // HR H2.8 ◂
import { LEAVE_TEXT } from "@/lib/modules/hr/leave-rules"; // HR H2.8 ▸ presetNone ◂
import { ATTENDANCE_SETTINGS_TEXT, canManageClockSettings, CLOCK_SETTINGS_TEXT, getAttendancePolicy, getClockPolicy, listClockSites } from "@/lib/modules/hr/clock-settings"; // HR H2.4 ▸ R10 + Q1 ◂ · HR H2.5 ▸ R12 ◂
import { saveAttendancePolicyAction } from "@/lib/modules/hr/attendance-actions"; // HR H2.5 ▸ R12 ◂
import { getOtPolicy, OT_TEXT } from "@/lib/modules/hr/ot"; // HR H2.9 ▸ R14 นโยบาย OT ◂
import { saveOtPolicyAction } from "@/lib/modules/hr/ot-actions"; // HR H2.9 ◂
import { PageHeader } from "@/components/ui/PageHeader";
import { canSeeLifecycle } from "@/lib/modules/hr/lifecycle"; // HR VIS-5d ▸ lifecycle menu item = the card's own gate (Q1) ◂
import { SETTINGS_TABS, settingsTabOf, type SettingsTab } from "@/lib/modules/hr/settings-view"; // HR VIS-5d ◂
import { ConnectionsMini, SetCard, SetNavIcon, SettingsFrame, SettingsNav, setNavCls } from "@/lib/modules/hr/settings-ui"; // HR VIS-5d ◂
import { ModuleTabs } from "@/components/module-tabs";
import { LifecycleMsg, LifecycleSettings } from "@/lib/modules/hr/lifecycle-ui"; // HR H4.4 ▸ ค่าตั้งวงจรพนักงาน (เตือน · บอร์ดงาน · แม่แบบรายการตรวจ) ◂
import { WorkSettingsCard, WE_MSG } from "@/lib/modules/hr/work-entries-ui"; // HR H3.1 ▸ ชั่วโมงทำงานปกติต่อวัน (เจ้าของร้าน) ◂
import { saveNormalMinutesAction } from "@/lib/modules/hr/work-entries-actions"; // HR H3.1 ◂
import { AttendancePayPolicyCard, ATT_MSG } from "@/lib/modules/hr/attendance-pay-ui"; // HR H3.2 ◂ กฎหักสาย/ขาด (เจ้าของร้าน)
import { saveAttendancePayPolicyAction } from "@/lib/modules/hr/attendance-pay-actions"; // HR H3.2 ◂
import { PayrollEngineCard, RUN2_MSG, run2MsgCode } from "@/lib/modules/hr/payroll-run-ui"; // HR H3.4 ▸ การ์ดรุ่นเครื่องคิดเงินเดือน (เจ้าของร้าน) ◂
import { setPayrollEngineAction } from "@/lib/modules/hr/payroll-actions"; // HR H3.4 ◂
import { setPayrollBookAction, setPayrollPayAccountAction, setPayrollPostingAction } from "@/lib/modules/hr/payroll-actions"; // HR H3.7 ▸ สมุดบัญชีเงินเดือน + บัญชีจ่าย (เจ้าของร้าน) ◂
import { PayrollAccountingCard, payAcctMsgCode } from "@/lib/modules/hr/payroll-accounting-ui"; // HR H3.7 ◂
import { LEAVE_PRESET_TEXT } from "@/lib/modules/hr/leave-presets"; // HR H2.12 ▸ F1 ◂
import { addLeavePresetAction } from "@/lib/modules/hr/leave-presets-actions"; // HR H2.12 ▸ F1 ◂
import { LeavePolicyWarningLines, LeavePresetSection } from "@/lib/modules/hr/leave-presets-ui"; // HR H2.12 ▸ F1 + F5 ◂
import { BankSettingsCard, BANK_MSG, bankMsgText } from "@/lib/modules/hr/bank-files/ui"; // HR H3.5 ▸ ไฟล์โอนเงินเดือน: บัญชีต้นทาง (เจ้าของร้าน) · ชุดคอลัมน์ ◂
import { deleteBankPresetAction, saveBankPresetAction, saveBankProfileAction } from "@/lib/modules/hr/bank-files/actions"; // HR H3.5 ◂
import { FilingSettingsCard } from "@/lib/modules/hr/filings/ui"; // HR H3.6 ▸ ข้อมูลผู้จ่ายเงินของแบบยื่น (เจ้าของร้านแก้) ◂
import { LineSettingsCard } from "@/lib/modules/hr/line-ui"; // HR H4.5 ▸ แจ้งเตือนพนักงานทาง LINE (ค่าตั้งของระบบ · ส่งเดือนนี้/เพดาน) ◂
import { linePolicyOf } from "@/lib/modules/hr/line-link"; // HR H4.5 ◂
import { lineSentThisMonth } from "@/lib/modules/hr/line-notify"; // HR H4.5 ◂
import { saveLinePolicyAction } from "@/lib/modules/hr/line-actions"; // HR H4.5 ▸ service ตรวจสิทธิ์ซ้ำจากแถว Membership ◂
import { LaborSettingsCard } from "@/lib/modules/hr/labor-ui"; // HR H4.2 ▸ ค่าตั้งค่าแรงต่อยอดขาย (เป้า % · ยอดขายต่อคนต่อชั่วโมง · คนขั้นต่ำ) ◂
import { saveLaborSettingsAction } from "@/lib/modules/hr/labor-actions"; // HR H4.2 ◂
import { LABOR_TEXT } from "@/lib/modules/hr/labor-rules"; // HR H4.2 ◂
import { ApiKeysCard } from "./ApiKeysCard"; // HR H4.8 ▸ คีย์ API ของระบบงานบุคคล (เจ้าของร้านเท่านั้น) ◂

// HR H1.2 ▸ R9 หน้าตั้งค่าแบบย่อ (stub) — กะ · ประเภทการลา · วันหยุด · ไม่อ้างว่าตรงภาพ 08 (หน้าเต็ม = H2.2/H2.7/H2.8)
//   เปิดได้ = OWNER หรือ hr.employee.create (Q2) · อื่น ๆ = 404 · ผลการกด = รหัสสั้น ?msg= → ข้อความคงที่ (R13.3) ◂
// HR VIS-5d ▸ full page of mockup 08: left menu ?tab= (shifts · leave · holidays · rules · pay · connect · life) + law link · each panel holds the same sections as before (same gates) ◂
const CATEGORIES = ["SICK", "PERSONAL", "VACATION", "OTHER"] as const;
const KINDS = ["PUBLIC", "SHOP"] as const;
const hm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const btn = "btn btn-primary min-h-[44px] text-sm";
const ghost = "btn btn-ghost min-h-[44px] text-sm";
const muted = "text-[color:var(--color-muted)]"; // HR VIS-5d ◂
const fld = "flex min-w-0 flex-col gap-1 text-xs"; // HR VIS-5d ▸ form field (stacked label) ◂
const chk = "flex min-h-[44px] items-center gap-2 text-xs"; // HR VIS-5d ▸ checkbox row ≥ 44 px ◂
const box = "h-5 w-5 shrink-0"; // HR VIS-5d ▸ checkbox 20 px (was 13 px) ◂
const addArea = "flex flex-col gap-3 border-t border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-5 py-4"; // HR VIS-5d ▸ add-form strip at the foot of a card ◂
const row = "flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[color:var(--color-line)] px-5 py-3 first:border-t-0 sm:grid sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto]"; // HR VIS-5d ▸ list row (columns from sm) ◂
const row2 = "flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[color:var(--color-line)] px-5 py-3 first:border-t-0 sm:grid sm:grid-cols-[minmax(0,1fr)_auto]"; // HR VIS-5d ▸ leave row: text | button · warnings under ◂
const grid3 = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"; // HR VIS-5d ▸ add-form fields ◂
const grid4 = "grid grid-cols-2 items-end gap-x-3 gap-y-2 lg:grid-cols-4"; // HR VIS-5d ▸ number fields of the rule forms ◂
// HR H1.2 R13 ▸ R13.3: ผลการกดส่งทาง URL เป็น "รหัสสั้น" เท่านั้น แล้วแปลงกลับจากรายการข้อความคงที่ (allowlist) —
//   ไม่แสดงข้อความอิสระจาก ?msg= · รหัสที่ไม่รู้จัก = ไม่แสดงอะไร · ข้อความที่ไม่อยู่ในรายการ = "บันทึกไม่สำเร็จ" ◂
const MSG_TEXTS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(SETTINGS_TEXT).map(([k, v]) => [`s.${k}`, v])),
  ...Object.fromEntries(Object.entries(TIME_RULE_TEXT).map(([k, v]) => [`t.${k}`, v])),
  "u.notFound": HR_UNIT_NOT_FOUND_TEXT,
  "l.presetNone": LEAVE_TEXT.presetNone, // HR H2.8 ◂
  ...Object.fromEntries(Object.entries(CLOCK_SETTINGS_TEXT).map(([k, v]) => [`c.${k}`, v])), // HR H2.4 ◂
  ...Object.fromEntries(Object.entries(ATTENDANCE_SETTINGS_TEXT).map(([k, v]) => [`a.${k}`, v])), // HR H2.5 ◂
  ...WE_MSG, // HR H3.1 ◂
  ...ATT_MSG, // HR H3.2 ◂
  ...BANK_MSG, // HR H3.5 ◂
  ...Object.fromEntries((["sAfter", "sAhead", "sRound"] as const).map((k) => [`o.${k}`, OT_TEXT[k]])), // HR H2.9 ◂
  ...Object.fromEntries(Object.entries(LEAVE_PRESET_TEXT).map(([k, v]) => [`lp.${k}`, v])), // HR H2.12 ▸ F1 ◂
  ...Object.fromEntries(Object.entries(LABOR_TEXT).map(([k, v]) => [`lab.${k}`, v])), // HR H4.2 ▸ ผลการกดการ์ดค่าแรงต่อยอดขาย (รหัสสั้นเท่านั้น) ◂
};
const MSG_CODE_OF = new Map(Object.entries(MSG_TEXTS).map(([k, v]) => [v, k]));
/** กลับหน้าเดิมพร้อมรหัสผลการกด (redirect โยนเพื่อจบ action) */
// HR H3.6 ▸ อ่านพารามิเตอร์สตริงของการ์ดแบบยื่น (ไม่ใช่สตริง = ไม่มี) ◂
const str3 = (sp: unknown, k: string) => (typeof (sp as Record<string, unknown>)[k] === "string" ? String((sp as Record<string, unknown>)[k]) : undefined); // HR H3.6 ◂
// HR VIS-5d ▸ + tab: the result lands on the panel that holds the form (literal tab from each wrapper · back stays module-level, takes strings/numbers only) ◂
function back(path: string, year: number, r: { ok: true; id: string } | { ok: false; reason: string }, tab: SettingsTab): never {
  const code = r.ok ? "ok" : (MSG_CODE_OF.get(r.reason) ?? "s.failed");
  redirect(`${path}?tab=${tab}&year=${year}&msg=${encodeURIComponent(code)}`); // HR VIS-5d ◂
}

export default async function HrSettingsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ year?: string; msg?: string; life?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const run2Code = typeof (sp as Record<string, unknown>).run2 === "string" ? String((sp as Record<string, unknown>).run2) : ""; // HR H3.4 ▸ ผลการกดการ์ดรุ่นเครื่อง ◂
  const tRun2 = await getTranslations("hr.run2"); // HR H3.4 ◂
  const run2Ok = run2Code === "ok" || run2Code === "okw"; // HR H3.4 ◂
  const run2Flash = run2Code === "ok" ? tRun2("done") : run2Code === "okw" ? `${tRun2("done")} · ${RUN2_MSG["w.capRaised"]}` : run2Code ? (RUN2_MSG[run2Code] ?? tRun2("failed")) : ""; // HR H3.4 ◂
  const auth = await requireTenant();
  const sys = await prisma.appSystem.findFirst({ where: { id, tenantId: auth.active.tenantId, type: "HR" } });
  if (!sys) notFound();
  const viewer = hrViewerOf(auth);
  if (!canManageHrSettings(viewer)) notFound();
  const scope = hrScopeOf(viewer);
  const t = await getTranslations("hr.settings");
  const tLaw = await getTranslations("hr.law"); // HR H3.3 ▸ ป้ายลิงก์ตารางกฎหมาย ◂
  const tOt = await getTranslations("hr.ot"); // HR H2.9 ◂
  const tv = await getTranslations("hr.setview"); // HR VIS-5d ◂
  const def = systemDef(sys.type);
  const ctx = { tenantId: auth.active.tenantId, systemId: id };
  const thisYear = Number(thaiDateKey(new Date()).slice(0, 4));
  const yr = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : thisYear; // HR VIS-5e · A ◂ G4: ปีนอกช่วง 2000–2999 (เช่นพิมพ์ ค.ศ. ในช่อง พ.ศ. ⇒ 1483) = ปีปัจจุบัน
  const year = yr >= 2000 && yr <= 2999 ? yr : thisYear; // HR VIS-5e · A ◂ G4
  const locale = await getLocale(); // HR VIS-5e · A ◂
  const [shifts, policies, holidays, units] = await Promise.all([listShifts(ctx, { scope }), listLeavePolicies(ctx, { scope }), listHolidays(ctx, { year, scope }), unitsForScope(ctx.tenantId, scope)]);
  const unitName = new Map(units.map((u) => [u.id, u.name]));
  // HR H2.4 ▸ ค่าตั้งการลงเวลา — เฉพาะ OWNER/คีย์ hr.employee.create ตรง ๆ (ผู้จัดการที่ไม่มีคีย์ไม่เห็นส่วนนี้) ◂
  const clockOk = canManageClockSettings(viewer);
  const [clockSites, clockPolicy] = clockOk ? await Promise.all([listClockSites(ctx, viewer), getClockPolicy(ctx)]) : [null, null];
  const attPolicy = clockOk ? await getAttendancePolicy(ctx) : null; // HR H2.5 ▸ R12 ◂
  const otPolicy = await getOtPolicy(ctx); // HR H2.9 ▸ R14 (แก้ได้เฉพาะผู้ดูแลทุกสาขา — service ตรวจซ้ำ) ◂
  const [linePolicy, lineSent] = await Promise.all([linePolicyOf(ctx), lineSentThisMonth(ctx)]); // HR H4.5 ◂
  const siteOf = new Map((clockSites?.ok ? clockSites.items : []).map((x) => [x.unitId ?? "all", x]));
  const all = isAllBranches(scope);
  const where = (u: string | null) => (u ? (unitName.get(u) ?? t("unit")) : t("shopWide"));
  const path = `/app/sys/${id}/hr/settings`;
  const code = typeof sp.msg === "string" ? sp.msg : "";
  const bankMsg = await bankMsgText(code); // HR H3.5 fix r1 ▸ F7: ผลของการ์ดไฟล์โอนตามภาษาผู้ดู ◂
  const msg = bankMsg ?? (code === "ok" ? t("saved") : code === "p.ok" ? t("holidays.presetDone") /* HR H2.8 ◂ */ : Object.prototype.hasOwnProperty.call(MSG_TEXTS, code) ? MSG_TEXTS[code]! : ""); // HR H1.2 R13 ▸ allowlist ◂ · HR H3.5 ◂
  // HR VIS-5d ▸ panel of this URL + the viewer's menu (existing gates only: lifecycle = canSeeLifecycle · managers link = OWNER) ◂
  const tab = settingsTabOf(sp as Record<string, unknown>); // HR VIS-5d ◂
  const owner = auth.active.role === "OWNER"; // HR VIS-5d ◂
  const tabs = SETTINGS_TABS.filter((k) => k !== "life" || canSeeLifecycle(viewer)); // HR VIS-5d ◂

  // ผลของ action → กลับหน้าเดิมพร้อมรหัสผล (R13.3) · closure จับเฉพาะค่าพื้นฐาน (สตริง/ตัวเลข)
  const onCreateShift = async (fd: FormData) => {
    "use server";
    back(path, year, await createShiftAction(fd), "shifts"); // HR VIS-5d ◂
  };
  const onArchiveShift = async (fd: FormData) => {
    "use server";
    back(path, year, await archiveShiftAction(fd), "shifts"); // HR VIS-5d ◂
  };
  const onCreatePolicy = async (fd: FormData) => {
    "use server";
    back(path, year, await createLeavePolicyAction(fd), "leave"); // HR VIS-5d ◂
  };
  // HR H2.12 ▸ F1 เพิ่มประเภทลาตามกฎหมาย 1 รายการ (ด่านเดียวกับเพิ่มประเภทการลา) ◂
  const onAddLeavePreset = async (fd: FormData) => {
    "use server";
    back(path, year, await addLeavePresetAction(fd), "leave"); // HR VIS-5d ◂
  };
  const onArchivePolicy = async (fd: FormData) => {
    "use server";
    back(path, year, await archiveLeavePolicyAction(fd), "leave"); // HR VIS-5d ◂
  };
  const onAddHoliday = async (fd: FormData) => {
    "use server";
    back(path, year, await upsertHolidayAction(fd), "holidays"); // HR VIS-5d ◂
  };
  const onDeleteHoliday = async (fd: FormData) => {
    "use server";
    back(path, year, await deleteHolidayAction(fd), "holidays"); // HR VIS-5d ◂
  };
  // HR H2.8 ▸ ใส่ชุดวันหยุดราชการ — ผลเป็นรหัสสั้น (p.ok · รหัสข้อความคงที่) ไม่ส่งตัวเลข/ข้อความอิสระทาง URL
  const onApplyPreset = async (fd: FormData) => {
    "use server";
    const r = await applyHolidayPresetAction(fd);
    redirect(`${path}?tab=holidays&year=${year}&msg=${encodeURIComponent(r.ok ? "p.ok" : (MSG_CODE_OF.get(r.reason) ?? "s.failed"))}`); // HR VIS-5d ◂
  };
  // ◂ HR H2.8
  // HR H2.4 ▸ ◂
  const onSaveClockPolicy = async (fd: FormData) => {
    "use server";
    back(path, year, await saveClockPolicyAction(fd), "rules"); // HR VIS-5d ◂
  };
  const onSaveClockSite = async (fd: FormData) => {
    "use server";
    back(path, year, await saveClockSiteAction(fd), "rules"); // HR VIS-5d ◂
  };
  // HR H2.5 ▸ R12 ◂
  const onSaveAttendancePolicy = async (fd: FormData) => {
    "use server";
    back(path, year, await saveAttendancePolicyAction(fd), "rules"); // HR VIS-5d ◂
  };
  // HR H3.1 ▸ ◂
  const onSaveNormalMinutes = async (fd: FormData) => {
    "use server";
    back(path, year, await saveNormalMinutesAction(fd), "shifts"); // HR VIS-5d ◂
  };
  // HR H4.2 ▸ บันทึกค่าตั้งค่าแรงต่อยอดขาย → ?msg= รหัสจาก allowlist (lab.*) ◂
  const onSaveLabor = async (fd: FormData) => {
    "use server"; // HR H4.2 ◂
    back(path, year, await saveLaborSettingsAction(fd), "shifts"); // HR H4.2 ◂ · HR VIS-5d ◂
  }; // HR H4.2 ◂
  // HR H3.2 ▸ ◂
  const onSaveAttPay = async (fd: FormData) => {
    "use server"; // HR H3.2 ◂
    back(path, year, await saveAttendancePayPolicyAction(fd), "rules"); // HR H3.2 ◂ · HR VIS-5d ◂
  }; // HR H3.2 ◂
  // HR H3.4 ▸ รุ่นเครื่องคิดเงินเดือน — ผลการกด ?run2= (รหัสคงที่ · ok/okw = บันทึกแล้ว/บันทึกพร้อมคำเตือน ม.76) ◂
  const onSaveEngine = async (fd: FormData) => {
    "use server"; // HR H3.4 ◂
    const r = await setPayrollEngineAction(fd); // HR H3.4 ◂
    redirect(`${path}?tab=pay&year=${year}&run2=${r.ok ? (r.warnings?.length ? "okw" : "ok") : encodeURIComponent(run2MsgCode(r.reason))}#hr-run2-engine`); // HR H3.4 ◂ · HR VIS-5d ◂
  }; // HR H3.4 ◂
  // HR H3.7 ▸ ลงบัญชีเงินเดือน — ผลการกด ?pacct= (รหัสคงที่) ◂
  const onSavePayBook = async (fd: FormData) => {
    "use server"; // HR H3.7 ◂
    redirect(`${path}?tab=pay&year=${year}&pacct=${payAcctMsgCode(await setPayrollBookAction(fd))}#hr-pay-accounting`); // HR H3.7 ◂ · HR VIS-5d ◂
  }; // HR H3.7 ◂
  const onSavePosting = async (fd: FormData) => {
    "use server"; // HR H3.7 ▸ fix r1 F6 ◂
    redirect(`${path}?tab=pay&year=${year}&pacct=${payAcctMsgCode(await setPayrollPostingAction(fd))}#hr-pay-accounting`); // HR H3.7 ◂ · HR VIS-5d ◂
  }; // HR H3.7 ◂
  const onSavePayAccount = async (fd: FormData) => {
    "use server"; // HR H3.7 ◂
    redirect(`${path}?tab=pay&year=${year}&pacct=${payAcctMsgCode(await setPayrollPayAccountAction(fd))}#hr-pay-accounting`); // HR H3.7 ◂ · HR VIS-5d ◂
  }; // HR H3.7 ◂
  // HR H3.5 ▸ ไฟล์โอนเงินเดือน — บัญชีต้นทาง (เจ้าของร้าน) · ชุดคอลัมน์ (service ตรวจด่านซ้ำ) ◂
  const onSaveBankProfile = async (fd: FormData) => {
    "use server"; // HR H3.5 ◂
    back(path, year, await saveBankProfileAction(fd), "pay"); // HR H3.5 ◂ · HR VIS-5d ◂
  }; // HR H3.5 ◂
  const onSaveBankPreset = async (fd: FormData) => {
    "use server"; // HR H3.5 ◂
    back(path, year, await saveBankPresetAction(fd), "pay"); // HR H3.5 ◂ · HR VIS-5d ◂
  }; // HR H3.5 ◂
  const onDeleteBankPreset = async (fd: FormData) => {
    "use server"; // HR H3.5 ◂
    back(path, year, await deleteBankPresetAction(fd), "pay"); // HR H3.5 ◂ · HR VIS-5d ◂
  }; // HR H3.5 ◂
  // HR H2.9 ▸ R14 ◂
  const onSaveOtPolicy = async (fd: FormData) => {
    "use server";
    back(path, year, await saveOtPolicyAction(fd), "rules"); // HR VIS-5d ◂
  };

  const unitSelect = (testid: string) => (
    <select name="unitId" className="input min-h-[44px]" defaultValue={all ? "" : (units[0]?.id ?? "")} data-testid={testid}>
      {all && <option value="">{t("shopWide")}</option>}
      {units.map((u) => (
        <option key={u.id} value={u.id}>
          {u.name}
        </option>
      ))}
    </select>
  );

  // HR VIS-5d ▸ result line at the top of the panel the action returned to (role=alert as before) ◂
  const flash = msg ? (
    <p role="alert" className="card p-3 text-sm" data-testid="hr-settings-message">
      {msg}
    </p>
  ) : null; // HR VIS-5d ◂
  // HR VIS-5d ▸ law item of the menu (testid kept in this file — h3.3 reads it here) ◂
  const lawItem = (
    <Link href={`/app/sys/${id}/hr/settings/law`} className={setNavCls(false)} data-testid="hr-settings-law-link">
      <SetNavIcon k="law" />
      {tLaw("settingsLink")}
    </Link>
  ); // HR VIS-5d ◂

  return (
    <div className="flex w-full max-w-7xl flex-col gap-5" data-testid="hr-settings-page">{/* HR VIS-5d ▸ wide frame (was max-w-2xl single column) ◂ */}
      <PageHeader title={`${def?.icon ?? ""} ${sys.name}`.trim()} desc={tv("desc")} />{/* HR VIS-5d ▸ Q4: description without "temporary page" · stub note removed ◂ */}
      {/* HR H2.10 ▸ แท็บตามผู้ดู (hrNavFilter) ◂ */}
      <ModuleTabs items={await hrTabsFor(id)} wrap />{/* HR VIS-5d ▸ wrap (VIS-5b prop) ◂ */}
      <SettingsFrame nav={<SettingsNav systemId={id} current={tab} tabs={tabs} owner={owner} lawItem={lawItem} />} aside={<ConnectionsMini ctx={ctx} />}>{/* HR VIS-5d ◂ */}
      {!tabs.includes(tab) && (
        <div className="flex min-w-0 flex-col gap-5" data-testid={`hr-set-panel-${tab}`}>{/* HR VIS-5d ▸ the requested tab's panel holds only the note ◂ */}
        <p role="note" className={`card p-4 text-sm ${muted}`} data-testid="hr-set-empty">
          {tv("empty")}
        </p>
        </div>
      )}{/* HR VIS-5d ▸ r4 B2: a tab the viewer lacks = menu + note, never a blank page ◂ */}
      {tabs.includes(tab) && (
      <div className="flex min-w-0 flex-col gap-5" data-testid={`hr-set-panel-${tab}`}>{/* HR VIS-5d ▸ one panel per tab ◂ */}
      {tab !== "life" && flash}{/* HR VIS-5d ◂ */}

      {tab === "shifts" && (<>{/* HR VIS-5d ▸ shifts panel: shifts · normal hours · labour target (Q2) ◂ */}
      <SetCard title={t("shifts.title")}>{/* HR VIS-5d ◂ */}
        {shifts.length === 0 ? (
          <p className={`px-5 py-4 text-sm ${muted}`}>{t("shifts.empty")}{/* HR VIS-5d ◂ */}</p>
        ) : (
          <ul className="flex flex-col" data-testid="hr-settings-shift-list">{/* HR VIS-5d ◂ */}
            {shifts.map((s) => (
              <li key={s.id} className={row} data-testid={`hr-settings-shift-${s.id}`}>
                <b className="min-w-[7rem] flex-1 text-sm">{s.name}</b>{/* HR VIS-5d ▸ name · time · branch as columns ◂ */}
                <span className="text-sm tabular-nums">
                  {hm(s.startMin)}–{hm(s.endMin)}
                  {s.crossesMidnight ? ` (${t("shifts.overnight")})` : ""}
                </span>
                <span className={`text-sm ${muted}`}>{where(s.unitId)}</span>{/* HR VIS-5d ◂ */}
                {(all || s.unitId) && (
                  <form action={onArchiveShift}>
                    <input type="hidden" name="systemId" value={id} />
                    <input type="hidden" name="id" value={s.id} />
                    <button type="submit" className={ghost} data-testid={`hr-settings-shift-archive-${s.id}`}>
                      {t("shifts.archive")}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <form action={onCreateShift} className={addArea} data-testid="hr-settings-shift-form">{/* HR VIS-5d ◂ */}
          <input type="hidden" name="systemId" value={id} />
          <b className="text-sm">{tv("addShift")}</b>{/* HR VIS-5d ◂ */}
          <div className={grid3}>{/* HR VIS-5d ◂ */}
          <label className={fld}>
            {t("shifts.name")}
            <input name="name" required maxLength={60} className="input min-h-[44px]" data-testid="hr-settings-shift-name" />
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("shifts.start")}
            <HrTimeField name="start" required label={t("shifts.start")} testId="hr-settings-shift-start" /> {/* HR VIS-5e · A ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("shifts.end")}
            <HrTimeField name="end" required testId="hr-settings-shift-end" label={t("shifts.end")} /> {/* HR VIS-5e · A ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("shifts.break")}
            <input name="breakMin" type="number" min={0} max={720} defaultValue={0} className="input min-h-[44px]" data-testid="hr-settings-shift-break" />{/* HR VIS-5d ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("unit")}
            {unitSelect("hr-settings-shift-unit")}
          </label>
          </div>{/* HR VIS-5d ◂ */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{/* HR VIS-5d ◂ */}
          <label className={chk}>
            <input name="crossesMidnight" type="checkbox" className={box} data-testid="hr-settings-shift-overnight" />
            {t("shifts.crossesMidnight")}
          </label>
          <button type="submit" className={`${btn} w-full sm:ml-auto sm:w-auto`} data-testid="hr-settings-shift-add">{/* HR VIS-5d ◂ */}
            {t("shifts.add")}
          </button>
          </div>{/* HR VIS-5d ◂ */}
        </form>
      </SetCard>{/* HR VIS-5d ◂ */}
      {/* HR H3.1 ▸ ชั่วโมงทำงานปกติต่อวัน — ทุกผู้ตั้งค่าเห็น · แก้ได้เฉพาะเจ้าของร้าน ◂ */}
      <WorkSettingsCard systemId={id} onSave={auth.active.role === "OWNER" ? onSaveNormalMinutes : null} />
      {/* HR H4.2 ▸ ค่าแรงต่อยอดขาย — ผู้ตั้งค่า HR ทุกสาขาแก้ได้ · ผู้อ่านอื่นเห็นค่า (service ตัดสิน) ◂ */}
      <LaborSettingsCard systemId={id} onSave={isAllBranches(scope) ? onSaveLabor : null} />
      </>)}{/* HR VIS-5d ◂ */}

      {tab === "leave" && (<>{/* HR VIS-5d ▸ leave panel ◂ */}
      <SetCard title={t("policies.title")}>{/* HR VIS-5d ◂ */}
        {policies.length === 0 ? (
          <p className={`px-5 py-4 text-sm ${muted}`}>{t("policies.empty")}{/* HR VIS-5d ◂ */}</p>
        ) : (
          <ul className="flex flex-col" data-testid="hr-settings-policy-list">{/* HR VIS-5d ◂ */}
            {policies.map((p) => (
              <li key={p.id} className={row2} data-testid={`hr-settings-policy-${p.id}`}>
                <span className="min-w-0 flex-1 text-sm">
                  <b>{p.name}</b> · {t(`categories.${p.category}`)} · {p.quotaDays === null ? t("policies.noQuota") : `${p.quotaDays.toString()}`} ·{" "}
                  {p.paid ? t("policies.paid") : t("policies.unpaid")} · <span className={muted}>{where(p.unitId)}</span>{/* HR VIS-5d ◂ */}
                  {/* HR H2.7 ▸ กติกาที่ตั้งไว้ ◂ */}
                  {p.minServiceDays > 0 ? ` · ${t("policies.minServiceDays")} ${p.minServiceDays}` : ""}
                  {Number(p.carryMaxDays) > 0 ? ` · ${t("policies.carryMaxDays")} ${p.carryMaxDays.toString()}${p.carryExpiresMonthDay ? ` (${p.carryExpiresMonthDay})` : ""}` : ""}
                  {p.attachmentAfterDays ? ` · ${t("policies.attachmentAfterDays")} ${p.attachmentAfterDays}` : ""}
                  {p.allowHalfDay ? "" : ` · ${t("policies.noHalfDay")}`}
                </span>
                {/* HR VIS-5d ▸ archive button before the warning lines (warnings wrap under the row) ◂ */}
                {(all || p.unitId) && (
                  <form action={onArchivePolicy}>
                    <input type="hidden" name="systemId" value={id} />
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className={ghost} data-testid={`hr-settings-policy-archive-${p.id}`}>
                      {t("policies.archive")}
                    </button>
                  </form>
                )}
                {/* HR H2.12 ▸ F5 คำเตือน (ไม่บล็อก) ◂ */}
                <LeavePolicyWarningLines policies={policies} id={p.id} />{/* HR VIS-5d ◂ */}
              </li>
            ))}
          </ul>
        )}
        <form action={onCreatePolicy} className={addArea} data-testid="hr-settings-policy-form">{/* HR VIS-5d ◂ */}
          <input type="hidden" name="systemId" value={id} />
          <b className="text-sm">{tv("addPolicy")}</b>{/* HR VIS-5d ◂ */}
          <div className={grid3}>{/* HR VIS-5d ◂ */}
          <label className={fld}>
            {t("policies.name")}
            <input name="name" required maxLength={60} className="input min-h-[44px]" data-testid="hr-settings-policy-name" />
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.category")}
            <select name="category" className="input min-h-[44px]" defaultValue="PERSONAL" data-testid="hr-settings-policy-category">
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`categories.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.quotaDays")}
            <input name="quotaDays" type="number" min={0} max={365} step={0.5} className="input min-h-[44px]" data-testid="hr-settings-policy-quota" />{/* HR VIS-5d ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("unit")}
            {unitSelect("hr-settings-policy-unit")}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.paid")}
            <select name="paid" className="input min-h-[44px]" defaultValue="true" data-testid="hr-settings-policy-paid">
              <option value="true">{t("policies.paid")}</option>
              <option value="false">{t("policies.unpaid")}</option>
            </select>
          </label>
          {/* HR H2.7 ▸ กติกาของประเภทการลา (ไม่มีสวิตช์ลาเป็นชั่วโมง — มติผู้คุม Q1/Q6 · D-H27-hourly) */}
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.minServiceDays")}
            <input name="minServiceDays" type="number" min={0} max={3650} defaultValue={0} className="input min-h-[44px]" data-testid="hr-settings-policy-min-service" />{/* HR VIS-5d ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.carryMaxDays")}
            <input name="carryMaxDays" type="number" min={0} max={365} step={0.5} defaultValue={0} className="input min-h-[44px]" data-testid="hr-settings-policy-carry-max" />{/* HR VIS-5d ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.carryExpires")}
            <input name="carryExpiresMonthDay" placeholder="03-31" pattern="\d{2}-\d{2}" maxLength={5} className="input min-h-[44px]" data-testid="hr-settings-policy-carry-expires" />{/* HR VIS-5d ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.attachmentAfterDays")}
            <input name="attachmentAfterDays" type="number" min={1} max={365} className="input min-h-[44px]" data-testid="hr-settings-policy-attach-after" />{/* HR VIS-5d ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("policies.yearStartMonth")}
            <input name="yearStartMonth" type="number" min={1} max={12} defaultValue={1} className="input min-h-[44px]" data-testid="hr-settings-policy-year-start" />{/* HR VIS-5d ◂ */}
          </label>
          </div>{/* HR VIS-5d ◂ */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">{/* HR VIS-5d ◂ */}
          <label className={chk}>
            <input name="allowHalfDay" type="checkbox" value="true" defaultChecked className={box} data-testid="hr-settings-policy-half-day" />
            <input type="hidden" name="allowHalfDay" value="false" />
            {t("policies.allowHalfDay")}
          </label>
          <label className={chk}>{/* HR VIS-5d ◂ */}
            <input name="firstYearProrata" type="checkbox" className={box} data-testid="hr-settings-policy-prorata" />
            {t("policies.firstYearProrata")}
          </label>
          {/* ◂ HR H2.7 */}
          <button type="submit" className={`${btn} w-full sm:ml-auto sm:w-auto`} data-testid="hr-settings-policy-add">{/* HR VIS-5d ◂ */}
            {t("policies.add")}
          </button>
          </div>{/* HR VIS-5d ◂ */}
        </form>
        {/* HR H2.12 ▸ F1 ประเภทลาตามกฎหมาย (ประเภททั้งร้าน ⇒ เพิ่มได้เฉพาะผู้ดูแลทุกสาขา — เหมือนฟอร์มด้านบนเลือก "ทั้งร้าน") ◂ */}
        <div className="border-t border-[color:var(--color-line)] p-4">{/* HR VIS-5d ◂ */}
        <LeavePresetSection systemId={id} policies={policies} onAdd={onAddLeavePreset} canAdd={all} />
        </div>{/* HR VIS-5d ◂ */}
      </SetCard>{/* HR VIS-5d ◂ */}
      </>)}{/* HR VIS-5d ◂ */}

      {tab === "holidays" && (<>{/* HR VIS-5d ▸ holidays panel ◂ */}
      <SetCard
        title={`${t("holidays.title")} ${locale === "en" ? year : year + 543}`} // HR VIS-5e · A ◂
        extra={
          <form method="get" className="ml-auto flex items-end gap-2">{/* HR VIS-5d ▸ year switch keeps the tab (GET) ◂ */}
            <input type="hidden" name="tab" value="holidays" />{/* HR VIS-5d ◂ */}
            <label className={fld}>
              <span className="sr-only">{t("holidays.year")}</span>{/* HR VIS-5d ◂ */}
              <HrYearField name="year" defaultValue={String(year)} testId="hr-settings-holiday-year" label={t("holidays.year")} /> {/* HR VIS-5e · A ◂ F2-1: ปีตามภาษา (ไทย พ.ศ. · อังกฤษ ค.ศ.) ค่าที่ส่งยังเป็น ค.ศ. */}
            </label>
            <button type="submit" className={`${ghost} min-w-11`} data-testid="hr-settings-holiday-year-go">{/* HR VIS-5d ▸ กว้าง ≥ 44 px ◂ */}
              {t("holidays.year")}
            </button>
          </form>
        }
      >{/* HR VIS-5d ◂ */}
        {/* HR H2.8 ▸ ชุดวันหยุดราชการ (ผู้ดูแลทุกสาขา · เฉพาะวันที่ตายตัว 15 วัน — Q14) + บรรทัดบอกว่าวันตามจันทรคติ/ชดเชยต้องเพิ่มเอง */}
        <div className="@container border-b border-[color:var(--color-line)] px-5 py-3">{/* HR VIS-5d ▸ การ์ดแคบ (< 40rem · 390 · 1024): ปุ่มเต็มกว้าง หมายเหตุอยู่ใต้ปุ่ม · การ์ดกว้าง: วางแถวเดียว ◂ */}
        <div className="flex flex-col gap-3 @min-[40rem]:flex-row @min-[40rem]:items-center">{/* HR VIS-5d ◂ */}
        {all && (
          <form action={onApplyPreset} className="flex flex-wrap items-end gap-2" data-testid="hr-holiday-preset-form">
            <input type="hidden" name="systemId" value={id} />
            <input type="hidden" name="year" value={year} />
            <button type="submit" className={`${ghost} w-full @min-[40rem]:w-auto`} data-testid="hr-holiday-preset">{/* HR VIS-5d ▸ secondary button (the add button is the primary one) · เต็มกว้างบนจอแคบ ◂ */}
              {t("holidays.presetApply", { year: locale === "en" ? year : year + 543 })} {/* HR VIS-5e · A ◂ */}
            </button>
          </form>
        )}
        <p role="note" className={`min-w-0 text-xs @min-[40rem]:flex-1 ${muted}`} data-testid="hr-holiday-preset-note">{/* HR VIS-5d ◂ */}
          {t("holidays.presetNote")}
        </p>
        </div>{/* HR VIS-5d ◂ */}
        </div>{/* HR VIS-5d ◂ */}
        {/* ◂ HR H2.8 */}
        {holidays.length === 0 ? (
          <p className={`px-5 py-4 text-sm ${muted}`}>{t("holidays.empty")}{/* HR VIS-5d ◂ */}</p>
        ) : (
          <ul className="flex flex-col" data-testid="hr-settings-holiday-list">{/* HR VIS-5d ◂ */}
            {holidays.map((h) => (
              <li key={h.id} className={row} data-testid={`hr-settings-holiday-${h.id}`}>
                <span className="text-sm tabular-nums">{formatShortDate(h.date, locale)}</span> {/* HR VIS-5e · A ◂ */}{/* HR VIS-5d ▸ date · name · kind · branch as columns ◂ */}
                <b className="min-w-[7rem] flex-1 text-sm">{h.name}</b>
                <span className={`text-sm ${muted}`}>
                  {t(`kinds.${h.kind}`)}
                  {h.shopOpen ? ` · ${t("holidays.shopOpen")}` : ""} · {where(h.unitId)}
                </span>{/* HR VIS-5d ◂ */}
                {(all || h.unitId) && (
                  <form action={onDeleteHoliday}>
                    <input type="hidden" name="systemId" value={id} />
                    <input type="hidden" name="id" value={h.id} />
                    <button type="submit" className={ghost} data-testid={`hr-settings-holiday-delete-${h.id}`}>
                      {t("holidays.delete")}
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <form action={onAddHoliday} className={addArea} data-testid="hr-settings-holiday-form">{/* HR VIS-5d ◂ */}
          <input type="hidden" name="systemId" value={id} />
          <b className="text-sm">{tv("addHoliday")}</b>{/* HR VIS-5d ◂ */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{/* HR VIS-5d ◂ */}
          <label className={fld}>
            {t("holidays.date")}
            <HrDateField name="date" required label={t("holidays.date")} testId="hr-settings-holiday-date" /> {/* HR VIS-5e · A ◂ */}
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("holidays.name")}
            <input name="name" required maxLength={60} className="input min-h-[44px]" data-testid="hr-settings-holiday-name" />
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("holidays.kind")}
            <select name="kind" className="input min-h-[44px]" defaultValue="SHOP" data-testid="hr-settings-holiday-kind">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(`kinds.${k}`)}
                </option>
              ))}
            </select>
          </label>
          <label className={fld}>{/* HR VIS-5d ◂ */}
            {t("unit")}
            {unitSelect("hr-settings-holiday-unit")}
          </label>
          </div>{/* HR VIS-5d ◂ */}
          <button type="submit" className={`${btn} w-full sm:ml-auto sm:w-auto`} data-testid="hr-settings-holiday-add">
            {t("holidays.add")}
          </button>
        </form>
      </SetCard>{/* HR VIS-5d ◂ */}
      </>)}{/* HR VIS-5d ◂ */}

      {tab === "rules" && (<>{/* HR VIS-5d ▸ late/OT rules panel: clock settings (same gate) · OT request policy (all branches) · late/absence deduction ◂ */}
      {/* HR H2.4 ▸ R10 จุดลงเวลาด้วยมือถือต่อสาขา + มติ Q1 รอบลงเวลา (ค่าตั้งของร้าน) ◂ */}
      {clockOk && clockPolicy && (
        <SetCard title={t("clock.title")}>{/* HR VIS-5d ◂ */}
          <div className="flex flex-col gap-3 px-5 py-4">{/* HR VIS-5d ◂ */}
          <p className={`text-xs ${muted}`}>{t("clock.desc")}</p>
          {all && (
            <form action={onSaveClockPolicy} className="flex flex-wrap items-end gap-3" data-testid="hr-settings-clock-policy">{/* HR VIS-5d ▸ 2 ช่อง + ปุ่ม: แถวเดียวเมื่อพอ ไม่พอให้ปุ่มลงบรรทัดใหม่ (ปุ่มไม่ตัดบรรทัด) ◂ */}
              <input type="hidden" name="systemId" value={id} />
              <label className={`${fld} flex-1 basis-56`}>{/* HR VIS-5d ◂ */}
                {t("clock.earlyInMin")}
                <input name="earlyInMin" type="number" min={0} max={240} step={1} defaultValue={clockPolicy.earlyInMin} className="input min-h-[44px] w-full" data-testid="hr-settings-clock-early" />{/* HR VIS-5d ◂ */}
              </label>
              <label className={`${fld} flex-1 basis-56`}>{/* HR VIS-5d ◂ */}
                {t("clock.closeGraceMin")}
                <input name="closeGraceMin" type="number" min={30} max={720} step={1} defaultValue={clockPolicy.closeGraceMin} className="input min-h-[44px] w-full" data-testid="hr-settings-clock-grace" />{/* HR VIS-5d ◂ */}
              </label>
              <button type="submit" className={`${btn} w-full whitespace-nowrap sm:w-auto`} data-testid="hr-settings-clock-policy-save">{/* HR VIS-5d ◂ */}
                {t("clock.savePolicy")}
              </button>
            </form>
          )}
          </div>{/* HR VIS-5d ◂ */}
          {/* HR H2.5 ▸ R12 การตัดสินผล/การเตือน (ทั้งร้าน — ผู้ดูแลทุกสาขาเท่านั้น · เวลาผ่อนผันสายมาจากแต่ละกะ Q10) ◂ */}
          {all && attPolicy && (
            <form action={onSaveAttendancePolicy} className="flex flex-col gap-2 border-t border-[color:var(--color-line)] px-5 py-4" data-testid="hr-settings-attendance-policy">{/* HR VIS-5d ◂ */}
              <input type="hidden" name="systemId" value={id} />
              <h3 className="text-sm font-semibold">{t("attendance.title")}</h3>{/* HR VIS-5d ◂ */}
              <p className={`text-xs ${muted}`}>{t("attendance.desc")}</p>
              <div className={grid4}>{/* HR VIS-5d ◂ */}
                <label className={fld}>{/* HR VIS-5d ◂ */}
                  {t("attendance.notInAlertMin")}
                  <input name="notInAlertMin" type="number" min={0} max={240} step={1} defaultValue={attPolicy.notInAlertMin} className="input min-h-[44px] w-full" />{/* HR VIS-5d ◂ */}
                </label>
                <label className={fld}>{/* HR VIS-5d ◂ */}
                  {t("attendance.absentAfterMin")}
                  <input name="absentAfterMin" type="number" min={30} max={720} step={1} defaultValue={attPolicy.absentAfterMin ?? ""} className="input min-h-[44px] w-full" />{/* HR VIS-5d ◂ */}
                </label>
                <label className={fld}>{/* HR VIS-5d ◂ */}
                  {t("attendance.earlyOutGraceMin")}
                  <input name="earlyOutGraceMin" type="number" min={0} max={60} step={1} defaultValue={attPolicy.earlyOutGraceMin} className="input min-h-[44px] w-full" />{/* HR VIS-5d ◂ */}
                </label>
                <label className={fld}>{/* HR VIS-5d ◂ */}
                  {t("attendance.otStepMin")}
                  <select name="otStepMin" defaultValue={String(attPolicy.otStepMin)} className="input min-h-[44px] w-full">{/* HR VIS-5d ◂ */}
                    {[1, 5, 10, 15, 30].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-x-4">{/* HR VIS-5d ◂ */}
                {(["flagEarlyOut", "alertsOn", "alertEmployee"] as const).map((k) => (
                  <label key={k} className={chk}>
                    <input name={k} type="checkbox" defaultChecked={attPolicy[k]} className={box} />{/* HR VIS-5d ◂ */}
                    {t(`attendance.${k}`)}
                  </label>
                ))}
              </div>
              <button type="submit" className={`${btn} self-start`} data-testid="hr-settings-attendance-save">
                {t("attendance.save")}
              </button>
            </form>
          )}
          <h3 className="border-t border-[color:var(--color-line)] px-5 pt-4 text-sm font-semibold">{t("clock.sitesTitle")}</h3>{/* HR VIS-5d ◂ */}
          <ul className="flex flex-col">{/* HR VIS-5d ◂ */}
            {[...(all ? [{ id: "all", name: t("shopWide") }] : []), ...units].map((u) => {
              const key = u.id;
              const cur = siteOf.get(key);
              return (
                <li key={key} className="flex flex-col gap-2 border-t border-[color:var(--color-line)] px-5 py-3 first:border-t-0" data-testid={`hr-clock-site-${key}`}>{/* HR VIS-5d ◂ */}
                  <span className="text-sm font-medium">
                    {u.name} · {cur?.mobileEnabled ? t("clock.on") : t("clock.off")}
                    {cur?.noticeAcceptedAt ? ` · ${t("clock.noticeAccepted")}` : ""}
                  </span>
                  <form action={onSaveClockSite} className={grid4}>{/* HR VIS-5d ◂ */}
                    <input type="hidden" name="systemId" value={id} />
                    <input type="hidden" name="unitId" value={key === "all" ? "" : key} />
                    <label className={`${chk} col-span-2`}>
                      <input name="mobileEnabled" type="checkbox" defaultChecked={cur?.mobileEnabled ?? false} className={box} data-testid={`hr-clock-site-${key}-enabled`} />{/* HR VIS-5d ◂ */}
                      {t("clock.mobileEnabled")}
                    </label>
                    <label className={`${chk} col-span-2`}>
                      <input name="gpsRequired" type="checkbox" defaultChecked={cur?.gpsRequired ?? true} className={box} data-testid={`hr-clock-site-${key}-gps`} />{/* HR VIS-5d ◂ */}
                      {t("clock.gpsRequired")}
                    </label>
                    <label className={fld}>{/* HR VIS-5d ◂ */}
                      {t("clock.centerLat")}
                      <input name="centerLat" inputMode="decimal" defaultValue={cur?.centerLat ?? ""} className="input min-h-[44px] w-full" data-testid={`hr-clock-site-${key}-center-latitude`} />{/* HR VIS-5d ◂ */}
                    </label>
                    <label className={fld}>{/* HR VIS-5d ◂ */}
                      {t("clock.centerLng")}
                      <input name="centerLng" inputMode="decimal" defaultValue={cur?.centerLng ?? ""} className="input min-h-[44px] w-full" data-testid={`hr-clock-site-${key}-center-longitude`} />{/* HR VIS-5d ◂ */}
                    </label>
                    <label className={fld}>{/* HR VIS-5d ◂ */}
                      {t("clock.radiusM")}
                      <input name="radiusM" type="number" min={30} max={2000} defaultValue={cur?.radiusM ?? 150} className="input min-h-[44px] w-full" data-testid={`hr-clock-site-${key}-radius`} />{/* HR VIS-5d ◂ */}
                    </label>
                    <label className={fld}>{/* HR VIS-5d ◂ */}
                      {t("clock.minAccuracyM")}
                      <input name="minAccuracyM" type="number" min={10} max={500} defaultValue={cur?.minAccuracyM ?? 100} className="input min-h-[44px] w-full" data-testid={`hr-clock-site-${key}-accuracy`} />{/* HR VIS-5d ◂ */}
                    </label>
                    {!cur?.noticeAcceptedAt && (
                      <label className={`${chk} col-span-2 lg:col-span-3`}>
                        <input name="acceptPdpaNotice" type="checkbox" className={box} data-testid={`hr-clock-site-${key}-notice`} />{/* HR VIS-5d ◂ */}
                        {t("clock.acceptPdpaNotice")}
                      </label>
                    )}
                    <button type="submit" className={btn} data-testid={`hr-clock-site-${key}-save`}>
                      {t("clock.saveSite")}
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        {/* HR VIS-5d ◂ */}</SetCard>
      )}
      {/* HR H2.9 ▸ R14 นโยบายคำขอ OT (ทั้งร้าน — ผู้ดูแลทุกสาขาเท่านั้น) · อัตราตามตารางกฎหมาย (หน้า law) ◂ */}
      {all && (
        <SetCard title={tOt("policyTitle")}>{/* HR VIS-5d ◂ */}
          <form action={onSaveOtPolicy} className="flex flex-col gap-2 px-5 py-4" data-testid="hr-settings-ot-policy">{/* HR VIS-5d ◂ */}
            <input type="hidden" name="systemId" value={id} />
            <p className={`text-xs ${muted}`}>{tOt("policyDesc")}</p>{/* HR VIS-5d ◂ */}
            <div className={grid4}>{/* HR VIS-5d ◂ */}
              <label className={fld}>{/* HR VIS-5d ◂ */}
                {tOt("afterHours")}
                <input name="afterHours" type="number" min={0} max={72} step={1} defaultValue={otPolicy.afterHours} className="input min-h-[44px] w-full" />{/* HR VIS-5d ◂ */}
              </label>
              <label className={fld}>{/* HR VIS-5d ◂ */}
                {tOt("maxAheadDays")}
                <input name="maxAheadDays" type="number" min={1} max={90} step={1} defaultValue={otPolicy.maxAheadDays} className="input min-h-[44px] w-full" />{/* HR VIS-5d ◂ */}
              </label>
              <label className={fld}>{/* HR VIS-5d ◂ */}
                {tOt("otRoundMin")}
                <select name="otRoundMin" defaultValue={String(otPolicy.otRoundMin)} className="input min-h-[44px] w-full">{/* HR VIS-5d ◂ */}
                  {[1, 15, 30].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button type="submit" className={`${btn} self-start`} data-testid="hr-settings-ot-policy-save">
              {tOt("policySave")}
            </button>
          </form>
        {/* HR VIS-5d ◂ */}</SetCard>
      )}
      {/* HR VIS-5d ▸ lifecycle · LINE · normal hours · labour target moved to their tabs (life · connect · shifts) ◂ */}
      {/* HR H3.2 ▸ กฎหักสาย/ขาด — ทุกผู้ตั้งค่าเห็น (ข้อความ ม.76 เสมอ) · แก้ได้เฉพาะเจ้าของร้าน ◂ */}
      <AttendancePayPolicyCard systemId={id} onSave={auth.active.role === "OWNER" ? onSaveAttPay : null} />
      </>)}{/* HR VIS-5d ◂ */}

      {tab === "pay" && (<>{/* HR VIS-5d ▸ pay-run panel: engine · accounting · bank file · filings ◂ */}
      {/* HR H3.4 ▸ รุ่นเครื่องคิดเงินเดือน + เพดานหัก ม.76 + ช่วงที่กฎหักสาย/ขาดมีผล — แก้ได้เฉพาะเจ้าของร้าน ◂ */}
      <PayrollEngineCard systemId={id} flash={run2Flash} flashOk={run2Ok} onSave={auth.active.role === "OWNER" ? onSaveEngine : null} />
      {/* HR H3.7 ▸ ลงบัญชีเงินเดือน — สมุดบัญชี 1 เล่ม + บัญชีจ่ายตั้งต้น + หมายเหตุเงินเบิกล่วงหน้า · แก้ได้เฉพาะเจ้าของร้าน ◂ */}
      <PayrollAccountingCard systemId={id} code={typeof (sp as Record<string, unknown>).pacct === "string" ? String((sp as Record<string, unknown>).pacct) : ""} onSaveBook={auth.active.role === "OWNER" ? onSavePayBook : null} onSavePayAccount={auth.active.role === "OWNER" ? onSavePayAccount : null} onSavePosting={auth.active.role === "OWNER" ? onSavePosting : null} />
      {/* HR H3.5 ▸ ไฟล์โอนเงินเดือน — การ์ดแสดงเฉพาะผู้ผ่านด่านไฟล์โอน · บัญชีต้นทาง/เปิดรูปแบบธนาคาร = เจ้าของร้าน ◂ */}
      <BankSettingsCard systemId={id} onSaveProfile={auth.active.role === "OWNER" ? onSaveBankProfile : null} onSavePreset={onSaveBankPreset} onDeletePreset={onDeleteBankPreset} />
      {/* HR H3.6 ▸ แบบยื่นภาษี/ประกันสังคม — การ์ดแสดงเฉพาะผู้ผ่านด่าน · บันทึกได้เฉพาะเจ้าของร้าน · ผล ?fmsg= (allowlist ใน ui) ◂ */}
      <FilingSettingsCard systemId={id} msg={{ fmsg: str3(sp, "fmsg"), fflds: str3(sp, "fflds"), fdoc: str3(sp, "fdoc") }} /> {/* HR H3.6 ◂ */}
      </>)}{/* HR VIS-5d ◂ */}

      {tab === "connect" && (<>{/* HR VIS-5d ▸ connections panel: staff LINE · API keys (OWNER) ◂ */}
      {/* HR H4.5 ▸ แจ้งเตือนพนักงานทาง LINE — ทุกผู้ตั้งค่าเห็น · บันทึกได้เฉพาะผู้ดูแลทุกสาขา (service ตรวจซ้ำ) ◂ */}
      <LineSettingsCard systemId={id} policy={linePolicy} sentThisMonth={lineSent} units={units} canSave={isAllBranches(scope)} saveAction={saveLinePolicyAction} /> {/* HR H4.5 ◂ */}
      {/* HR H4.8 ▸ คีย์ API ของระบบงานบุคคล — เจ้าของร้านเท่านั้น (ออก/เพิกถอนตรวจซ้ำที่ hr/api/keys.ts) · ชุดเงินเดือนต้องติ๊กยินยอม (O1) ◂ */}
      {auth.active.role === "OWNER" && <ApiKeysCard systemId={id} />}
      </>)}{/* HR VIS-5d ◂ */}

      {tab === "life" && (<>{/* HR VIS-5d ▸ lifecycle panel (Q1 · menu item only for canSeeLifecycle) ◂ */}
      {/* HR H4.4 ▸ ค่าตั้งวงจรพนักงาน — ผู้ดูข้อมูลบันทึก (OWNER/คีย์ตรง) เท่านั้น · ผลการกด ?life= (allowlist) ◂ */}
      {flash}{/* HR VIS-5d ◂ */}
      <LifecycleMsg code={typeof sp.life === "string" ? sp.life : undefined} />
      <LifecycleSettings systemId={id} />
      </>)}{/* HR VIS-5d ◂ */}
      </div>
      )}{/* HR VIS-5d ◂ */}
      </SettingsFrame>{/* HR VIS-5d ◂ */}
    </div>
  );
}
