import Link from "next/link";
import { createTranslator } from "next-intl"; // HR VIS-5e · B ◂ L7 legacy payroll texts → hr.payadj (th = old literal) · L11 note → hr.run2.excluded
import thMsgs from "@/messages/th/common.json"; // HR VIS-5e · B ◂
import enMsgs from "@/messages/en/common.json"; // HR VIS-5e · B ◂ // HR VIS-5e · B ◂ L7 legacy payroll texts → hr.payadj (th = old literal) · L11 note → hr.run2.excluded
import { requireTenant } from "@/lib/core/context";
import { canViewPayroll } from "@/lib/core/rbac";
import { hrScopeOf, isAllBranches, inPayScope, payScopeEmployeeIds } from "./scope"; // HR H1.1 R12 ◂ // HR PRIV-2 ▸ ขอบเขตค่าจ้าง ◂ // HR VIS-5e · B ◂ L11: the note now comes from hr.run2.excluded (th = PAY_SCOPE_EXCLUDED_TEXT)
import { Section } from "@/components/ui/Section";
import { DataList } from "@/components/ui/DataList";
import { StatusChip } from "@/components/ui/StatusChip";
import { SubmitButton } from "@/components/ui/SubmitButton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { formatBaht } from "@/lib/ui/money";
import { listEmployees, listRemovedEmployees, monthlyAttendance, employeesWithSchedule, bkkParts, type Ctx } from "./service"; // HR VIS-5e · B ◂ D8: names of removed employees for the slip chips
import { listSalaryProfiles, listRuns, listAdjustments, runExclusions, strandedAdjustments, type RunExclusionReason } from "./payroll";
import { payrollItemsDigest } from "./payroll-digest"; // H0.1 ▸ CR16: ลายนิ้วมือแถวพนักงาน คำนวณฝั่ง server ตอนแสดงแถว ◂
import PayAdjustForm from "./PayAdjustForm";
import { stockConsentByAdjustment } from "./stock-charge"; // HR H4.6 ▸ r2 m8: หนังสือยินยอมที่แถวอนุมัติ ◂
import PayAdjustRowActions from "./PayAdjustRowActions"; // HF-HR-0 ▸ รอบ 5c (F5): ปุ่มของรายการ + เหตุผลที่ถูกปฏิเสธในแถว ◂
import ClaimGiveBack from "./ClaimGiveBack"; // HR H3.7 ▸ fix r2 (b): คืนเงินรายการหักที่หักไปแล้ว (อ้างรายการหัก) ◂
import { giveBackPeriodOf, isStockClaim } from "./payroll"; // HR H3.7 ▸ fix r3 (3) ◂
import RunRowActions, { CreateRunForm, StrandedMoveButton } from "./RunRowActions"; // H0.1 ▸ R6 · CR12: "อนุมัติ" / "ดึงข้อมูลใหม่" (คำนวณใหม่) / "ลบร่าง" ของรอบร่าง + เหตุผลที่ถูกปฏิเสธในแถว ◂ · H0.2 ▸ ฟอร์มสร้างรอบ + ปุ่มย้ายรายการค้าง ◂
import {
  // HOTFIX-1223 ▸ B4: markPaidAction is called by the page (onPay) — its result (incl. the other-tax-year warning) is shown there ◂
  // HR VIS-5e · B ◂ B11: reverseRunAction is called by the page (onReverse) — its result is shown there
  setSalaryProfileAction,
} from "./payroll-actions";
import { dayLabel, periodLabel } from "./period-label"; // HR VIS-5a ▸ F9 · P3 ◂
import { HrSalaryOtRateField } from "./ui"; // HR H2.9 ▸ #18 ช่องอัตรา OT ต่อชั่วโมง (ui.tsx) ◂

const muted = "text-[color:var(--color-muted)]";

// สถานะรอบจ่าย — ร่าง(เทา) · อนุมัติแล้ว(ดำ) · จ่ายแล้ว(ดำ) · ข้อความจาก hr.payadj (HR VIS-5e · B ◂)
const RUN_STATUSES = ["DRAFT", "APPROVED", "PAID", "REVERSED"] as const; // HR VIS-5e · B ◂
const runTone = (v: string): "muted" | "strong" =>
  v === "DRAFT" || v === "REVERSED" ? "muted" : "strong";

// รายการเพิ่ม/หักในงวด (OT · คอมมิชชั่น · หักเงิน)
const ADJUST_KINDS = ["OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE"] as const; // HR VIS-5e · B ◂
const ADJUST_ADD = new Set(["OT", "COMMISSION", "BONUS", "ALLOWANCE"]);
const ADJUST_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const; // HR VIS-5e · B ◂
const adjustTone = (v: string): "muted" | "strong" | "danger" =>
  v === "APPROVED" ? "strong" : v === "REJECTED" ? "danger" : "muted";

// H0.2 ▸ R1: เหตุที่พนักงานไม่อยู่ในรอบของงวด (runExclusions) · R1/R3: flag ของแถว (snapshotJson.flags) ◂
const EXCLUSIONS: RunExclusionReason[] = ["ENDED_BEFORE", "STARTS_AFTER", "REMOVED_NO_END_DATE"]; // HR VIS-5e · B ◂
const flagsOf = (snapshot: unknown): string[] => {
  const f = (snapshot as { flags?: unknown } | null)?.flags;
  return Array.isArray(f) ? f.map(String) : [];
};
type Tr = (key: string, values?: Record<string, string | number>) => string; // HR VIS-5e · B ◂ translator over the message files (works where next-intl/server has no request scope, e.g. the priv-2 render)
/** HR VIS-5e · B ◂ code → label map (StatusChip) from the translator — unknown code shows the code (as before) */
const labelsOf = (t: Tr, prefix: string, codes: readonly string[]): Record<string, string> => Object.fromEntries(codes.map((c) => [c, t(`${prefix}${c}`)])); // HR VIS-5e · B ◂

// ───────────── PayrollSection (หน้าย่อย /app/sys/[id]/hr/payroll) ─────────────
// HR VIS-5a ▸ parts = which legacy parts to render (views of /hr/payroll) · omitted = every part (old output) · loaders unchanged; reads that feed only hidden parts are skipped ◂
export type PayrollPart = "profiles" | "attendance" | "adjust" | "create" | "runs";
export async function PayrollSection({ systemId, parts, locale = "th", period, onReverse, onPay, dialogKey = "" }: { systemId: string; parts?: PayrollPart[]; locale?: string; period?: string; onReverse?: (fd: FormData) => Promise<void>; onPay?: (fd: FormData) => Promise<void> /* HOTFIX-1223 ◂ */; dialogKey?: string }) { // HR VIS-5e · B ◂ B11: onReverse = server function of the page (no function = no reverse button) · dialogKey = changes per press so the dialog closes // HR VIS-5e · B ◂ O15: attendance block follows the selected period (page passes it · omitted = this month) // HR VIS-5a ▸ F9: locale for period labels (page passes it) ◂
  const auth = await requireTenant();
  const show = (p: PayrollPart) => !parts || parts.includes(p); // HR VIS-5a ◂
  const pl = (k: string) => periodLabel(k, locale); // HR VIS-5a ▸ F9: "มิ.ย. 2569" / "Jun 2026" instead of ISO on screen ◂
  const msgs = String(locale).toLowerCase().startsWith("en") ? enMsgs : thMsgs; // HR VIS-5e · B ◂ L7: page locale (the page passes it · default th)
  const t = createTranslator({ locale: msgs === enMsgs ? "en" : "th", messages: msgs, namespace: "hr.payadj" }) as unknown as Tr; // HR VIS-5e · B ◂
  const tr = createTranslator({ locale: msgs === enMsgs ? "en" : "th", messages: msgs, namespace: "hr.run2" }) as unknown as Tr; // HR VIS-5e · B ◂ L11 (excluded note)
  const RAW = msgs.hr.payadj as Record<string, string>; // HR VIS-5e · B ◂ client parts get their texts as a plain prop (no next-intl in those files)
  const pick = (...ks: string[]) => Object.fromEntries(ks.map((k) => [k, RAW[k] ?? k])); // HR VIS-5e · B ◂

  // 🔒 PDPA: เงินเดือน + เลขผู้เสียภาษี = ข้อมูลอ่อนไหว — เห็นเฉพาะ OWNER หรือผู้มีสิทธิ์ hr.payroll.read
  const membership = {
    role: auth.active.role,
    unitAccess: auth.active.unitAccess as string[],
    permissions: auth.active.permissions as Record<string, unknown>,
  };
  if (!canViewPayroll(membership)) {
    return (
      <Section title={t("title")}>{/* HR VIS-5e · B ◂ */}
        <p className={`text-xs ${muted}`}>
          {t("noAccess")}{/* HR VIS-5e · B ◂ */}
        </p>
      </Section>
    );
  }

  const ctx: Ctx = { tenantId: auth.active.tenantId, systemId };
  // HR H1.1 R12 ▸ R12.3 (M-2): ผู้ดูเงินเดือนที่จำกัดสาขาเห็นเฉพาะพนักงานในสาขาตัวเอง (เงินเดือน · การเข้างาน · รายการเพิ่ม/หัก · แถวในรอบ · สลิป)
  //   รอบจ่ายยังเป็นของทั้งระบบ (ยอดรวมของรอบแสดงตามเดิม) แต่ปุ่มสร้าง/อนุมัติ/จ่าย/กลับรายการเฉพาะผู้ดูแลทุกสาขา (action ปฏิเสธซ้ำ) ◂
  const scope = hrScopeOf(membership);
  const allBranches = isAllBranches(scope);
  // HR PRIV-2 ▸ R1(c): ทั้งหน้า (เงินเดือน · การเข้างาน · รายการเพิ่ม/หัก · รายการค้าง · คนที่ไม่อยู่ในรอบ · แถวในรอบ) = ขอบเขตค่าจ้าง (สาขาประจำ — ยืมตัวไม่นับ) ·
  //   ต่อรอบ: จำนวนคน + ยอดรวมจากแถวที่แสดงเท่านั้น + หมายเหตุจำนวนคนที่ไม่รวม — ผู้ดูที่จำกัดสาขาไม่ได้ยอดทั้งรอบทั้งใน HTML และ props (ทุกสาขา = เดิม) ◂
  const [listed, profiles, runs, scheduled, adjustments] = await Promise.all([ // HR PRIV-2 ◂
    listEmployees(ctx, 200, scope),
    listSalaryProfiles(ctx),
    listRuns(ctx),
    employeesWithSchedule(ctx),
    listAdjustments(ctx, undefined, 200, scope),
  ]);
  const employees = listed.filter((e) => inPayScope(scope, e.unitId)); // HR PRIV-2 ◂
  const payIds = await payScopeEmployeeIds(ctx, scope); // HR PRIV-2 ▸ id ทุกคนในขอบเขตค่าจ้าง รวมคนที่ออกแล้ว (null = ทุกคน) — แถวในรอบ · รายการค้าง · คนที่ไม่อยู่ในรอบ ◂
  const inPay = (employeeId: string) => payIds === null || payIds.includes(employeeId); // HR PRIV-2 ◂
  // HR H4.6 ▸ r2 m8: เลขที่/วันที่ลงนามหนังสือยินยอม ของรายการที่มาจากการเบิกของ/ค่าเสียหาย (ผู้ดูเงินเดือน — ผ่านด่านข้างบนแล้ว) ◂
  const stockConsent = show("adjust") ? await stockConsentByAdjustment(ctx, { ...membership, userId: auth.user.id }, adjustments.filter((a) => a.sourceType === "INVENTORY_ISSUE").map((a) => a.id)) : new Map<string, { ref: string; at: string; employeeEnded: boolean }>(); // HR VIS-5a ▸ adjust part only ◂
  const shownItems = (items: (typeof runs)[number]["items"]) => (allBranches ? items : items.filter((it) => inPay(it.employeeId))); // HR PRIV-2 ◂
  // การเข้างานเดือนนี้ + เดือนก่อน (งวดที่มักจะกำลังจ่าย) — ใช้ประกอบการตัดสินใจ
  // 🔴 ระบบไม่หักเงินอัตโนมัติจากการสาย/ขาด: เป็นนโยบายของร้าน + มีผลทางกฎหมาย ต้องให้คนตัดสิน
  const [byy, bmm] = (period && /^\d{4}-(0[1-9]|1[0-2])$/.test(period) ? `${period}-01` : bkkParts(new Date()).dateStr).split("-").map(Number); // HR VIS-5e · B ◂ O15
  const thisMonth = new Date(Date.UTC(byy!, bmm! - 1, 1));
  // HR VIS-5e · B ◂ O15: the selected period only (the month before is gone)
  const monthName = (d: Date) => pl(d.toISOString().slice(0, 7)); // HR VIS-5e · B ◂ L10: periodLabel of the month (th B.E. · en C.E.) instead of th-TH on every page
  const attendance = await Promise.all( // HR VIS-5a ▸ attendance part only (empty list otherwise) ◂
    (show("attendance") ? employees : []).map(async (e) => ({
      emp: e,
      now: await monthlyAttendance(ctx, e.id, thisMonth), // HR VIS-5e · B ◂ one month read (was two)
    })),
  );
  const profileByEmp = new Map(profiles.map((p) => [p.employeeId, p]));
  const removed = show("runs") ? (await listRemovedEmployees(ctx, 200, scope)).filter((e) => inPayScope(scope, e.unitId)) : []; // HR VIS-5e · B ◂ D8: a slip chip of a removed employee showed "พนักงาน" — removed people in pay scope keep their name (names only)
  const nameByEmp = new Map([...removed, ...employees].map((e) => [e.id, e.name])); // HR VIS-5e · B ◂
  const RUN_STATUS_LABEL = labelsOf(t, "st_", RUN_STATUSES); // HR VIS-5e · B ◂
  const ADJUST_KIND_LABEL = labelsOf(t, "k_", ADJUST_KINDS); // HR VIS-5e · B ◂
  const ADJUST_STATUS_LABEL = labelsOf(t, "as_", ADJUST_STATUSES); // HR VIS-5e · B ◂
  const EXCLUSION_LABEL = labelsOf(t, "ex_", EXCLUSIONS); // HR VIS-5e · B ◂
  // H0.2 ▸ R1: คนที่ไม่อยู่ในรอบร่างแต่ละรอบ (ตัดสินด้วยกติกาเดียวกับตอนสร้าง/คำนวณใหม่) · R2: รายการค้างในงวดที่มีรอบแล้ว ◂
  const draftRunPeriods = runs.filter((r) => r.status === "DRAFT").map((r) => r.periodKey);
  const [exclusionsOfDrafts, stranded] = await Promise.all([
    Promise.all(draftRunPeriods.map(async (periodKey) => ({ periodKey, list: (await runExclusions(ctx, periodKey)).filter((x) => allBranches || inPay(x.employeeId)) }))), // HR PRIV-2 ◂
    strandedAdjustments(ctx).then((xs) => xs.filter((x) => allBranches || inPay(x.employeeId))), // HR PRIV-2 ◂
  ]);
  const draftRunIds = new Set(runs.filter((r) => r.status === "DRAFT").map((r) => r.id));
  // HR H3.7 ▸ fix r3 (3): period offered by "คืนเงิน" = next open period of that employee (null ⇒ no form — e.g. after the end-date period) ◂
  const giveBackPeriods = new Map(await Promise.all((show("adjust") ? adjustments.slice(0, 30) : []).filter((a) => /* HR VIS-5a ▸ adjust part only ◂ */ a.kind === "DEDUCTION" && a.status === "APPROVED" && !!a.runId && !draftRunIds.has(a.runId)).map(async (a) => [a.id, /* HR-SCREENFIX-1223 ▸ B2: เงินของรายการหักค่าของ (รวมส่วนที่ยกยอดมา) คืนที่ส่วน "หักค่าของ" ทางเดียว ⇒ ไม่มีปุ่มนี้ ◂ */ (await isStockClaim({ tenantId: auth.active.tenantId, systemId }, a.id)) ? null : await giveBackPeriodOf({ tenantId: auth.active.tenantId, systemId }, a.id)] as const)));

  return (
    <div className="flex flex-col gap-6">
      {/* โปรไฟล์เงินเดือนต่อพนักงาน */}
      {show("profiles") && ( // HR VIS-5a ▸ part profiles ◂
      <Section title={t("title")}>{/* HR VIS-5e · B ◂ */}
        {employees.length === 0 ? (
          <p className={`text-xs ${muted}`}>{t("noEmployees")}{/* HR VIS-5e · B ◂ */}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {employees.map((e) => {
              const p = profileByEmp.get(e.id);
              const d = (p?.personalDeductionJson ?? {}) as { spouse?: boolean; children?: number };
              return (
                <form
                  key={e.id}
                  action={setSalaryProfileAction}
                  className="flex flex-wrap items-end gap-2 rounded-lg border px-3 py-2"
                >
                  <input type="hidden" name="systemId" value={systemId} />
                  <input type="hidden" name="employeeId" value={e.id} />
                  <div className="min-w-[8rem] flex-1">
                    <div className="truncate text-sm font-medium">{e.name}</div>
                    <div className={`text-xs ${muted}`}>
                      {p ? t("current", { amount: formatBaht(p.baseSalarySatang) }) : t("notSet")}{/* HR VIS-5e · B ◂ */}
                    </div>
                  </div>
                  <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                    {t("salary")}{/* HR VIS-5e · B ◂ */}
                    <input
                      name="baseSalaryBaht"
                      inputMode="decimal"
                      required
                      defaultValue={p ? String(p.baseSalarySatang / 100) : ""}
                      placeholder={t("salaryPh")} // HR VIS-5e · B ◂
                      className="input w-28"
                    />
                  </label>
                  <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                    {t("children")}{/* HR VIS-5e · B ◂ */}
                    <input
                      name="children"
                      type="number"
                      min={0}
                      defaultValue={d.children ?? 0}
                      className="input w-20"
                    />
                  </label>
                  <label className={`flex min-h-[44px] items-center gap-2 text-xs ${muted}`}>{/* HR VIS-5e · B ◂ B7: label 44 px · box 20 px */}
                    <input type="checkbox" name="spouse" defaultChecked={!!d.spouse} className="h-5 w-5" />
                    {t("spouse")}
                  </label>
                  <label className={`flex min-h-[44px] items-center gap-2 text-xs ${muted}`}>{/* HR VIS-5e · B ◂ */}
                    <input type="hidden" name="ssoEligible" value="off" />{/* HOTFIX-1223 ▸ B1: ไม่ติ๊ก = ส่ง "off" (ไม่หัก) ◂ */}
                    <input
                      type="checkbox"
                      name="ssoEligible"
                      value="on"
                      defaultChecked={p ? p.ssoEligible : true}
                      className="h-5 w-5" // HR VIS-5e · B ◂
                    />
                    {t("sso")} {/* HR VIS-5e · B ◂ */}
                  </label>
                  <HrSalaryOtRateField valueSatang={p?.otHourlyRateSatang ?? null} label={t("otRate")} hint={t("otRateHint")} /> {/* HR H2.9 ▸ #18 ◂ */}{/* HR VIS-5e · B ◂ */}
                  <SubmitButton variant="ghost" className="min-h-[44px]">{t("save")}</SubmitButton>
                </form>
              );
            })}
          </div>
        )}
      </Section>
      )} {/* HR VIS-5a ◂ */}

      {/* การเข้างาน (สาย/ขาด) ประกอบการจ่าย — ไม่หักเงินให้อัตโนมัติ */}
      {show("attendance") && ( // HR VIS-5a ▸ part attendance ◂
      <Section title={t("attTitle")}>{/* HR VIS-5e · B ◂ */}
        {employees.length === 0 ? (
          <p className={`text-xs ${muted}`}>{t("addEmpFirst")}{/* HR VIS-5e · B ◂ */}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <p className={`text-xs ${muted}`}>
              {t("attNote1")}<b>{t("attNote2")}</b>{t("attNote3")}{/* HR VIS-5e · B ◂ */}
            </p>
            <p role="note" className={`text-xs ${muted}`}>{t("attSource")}{/* HR VIS-5e · B ◂ O15: other source than the work-hours table above (raw clock records + weekly schedule) */}</p>
            {attendance.map(({ emp, now }) => ( // HR VIS-5e · B ◂
              <div key={emp.id} className="rounded-lg border px-3 py-2">
                <div className="truncate text-sm font-medium">{emp.name}</div>
                {scheduled.has(emp.id) ? (
                  <div className={`mt-0.5 flex flex-col gap-0.5 text-xs ${muted}`}>
                    <span>{t("attLine", { month: monthName(thisMonth), late: now.lateCount, absent: now.absentDays, leave: now.leaveDays, hours: Math.floor(now.workedMinutes / 60) })}</span>{/* HR VIS-5e · B ◂ O15: one line = the selected period */}
                  </div>
                ) : (
                  <p className={`mt-0.5 text-xs ${muted}`}>{t("noSchedule")}{/* HR VIS-5e · B ◂ */}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>
      )} {/* HR VIS-5a ◂ */}

      {/* OT / คอมมิชชั่น / หักเงิน — ยื่นแล้วรออนุมัติ (คนยื่น ≠ คนอนุมัติ) */}
      {show("adjust") && ( // HR VIS-5a ▸ part adjust ◂
      <Section title={t("adjTitle")}>{/* HR VIS-5e · B ◂ */}
        <div className="flex flex-col gap-3">
          <p className={`text-xs ${muted}`}>
            {t("adjNote1")} <b>{t("approve")}</b> {t("adjNote3")}{/* HR VIS-5e · B ◂ */}
          </p>
          <PayAdjustForm
            text={pick("needEmployees", "employee", "period", "item", "otHours", "hoursPh", "hoursStep", "amount", "amountPh", "note", "notePh", "submitting", "submit", ...["OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE"].flatMap((k) => [`f_${k}`, `h_${k}`]))} // HR VIS-5e · B ◂
            systemId={systemId}
            employees={employees.map((e) => ({ id: e.id, name: e.name }))}
            defaultPeriod={new Date().toISOString().slice(0, 7)}
          />
          <div className="flex flex-col gap-2 border-t pt-3">
            {adjustments.length === 0 ? (
              <p className={`text-xs ${muted}`}>{t("noAdjust")}{/* HR VIS-5e · B ◂ */}</p>
            ) : (
              adjustments.slice(0, 30).map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 max-sm:flex-wrap">{/* HR VIS-5e · B ◂ B7 follow-up: at 390 the status + 44 px buttons drop under the text (the amount was cut to "…") */}
                  <span className="min-w-0">
                    <span className="block truncate text-sm max-sm:whitespace-normal">{/* HR VIS-5e · B ◂ the name · kind · amount line wraps on a phone */}
                      {nameByEmp.get(a.employeeId) ?? "—"} · {ADJUST_KIND_LABEL[a.kind] ?? a.kind}{" "}
                      {ADJUST_ADD.has(a.kind) ? "+" : "−"}
                      {formatBaht(a.amountSatang)}
                    </span>
                    <span className={`block truncate text-xs ${muted}`}>
                      {t("adjMeta", { period: pl(a.periodKey), hours: a.hours ? t("adjHours", { h: a.hours }) : "", note: a.note ? `· ${a.note}` : "", inRun: a.runId ? t("inRun") : "" })}{/* HR VIS-5a ◂ */}{/* HR VIS-5e · B ◂ */}
                    </span>
                    {/* HR H4.6 ▸ รายการจากการเบิกของ/ค่าเสียหาย (ดูจาก sourceType เท่านั้น) — ต้องมีหนังสือยินยอมของพนักงาน (ดูในส่วน "หักค่าของ") · อนุมัติทีละแถว ◂ */}
                    {a.sourceType === "INVENTORY_ISSUE" && (
                      <span
                        data-testid="hr-pay-src-stock"
                        title={stockConsent.get(a.id) ? t("consentTitle", { ref: stockConsent.get(a.id)!.ref, day: dayLabel(stockConsent.get(a.id)!.at, locale) }) : t("consentMissingTitle")} // HR VIS-5a ▸ P3 ◂ // HR VIS-5e · B ◂
                        className="mt-0.5 inline-block rounded-full border border-[color:var(--color-line)] px-2 py-0.5 text-xs"
                      >
                        {t("stockSrc", { consent: stockConsent.get(a.id) ? t("consentRef", { ref: stockConsent.get(a.id)!.ref, day: dayLabel(stockConsent.get(a.id)!.at, locale) }) : t("consentNone"), ended: stockConsent.get(a.id)?.employeeEnded && a.status === "PENDING" ? t("consentEnded") : "" })}{/* HR VIS-5a ▸ P3 ◂ */}{/* HR VIS-5e · B ◂ */}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <StatusChip value={a.status} map={ADJUST_STATUS_LABEL} toneOf={adjustTone} />
                    {/* H0.2 ▸ CR-H0.2-1: รายการในรอบร่างลบได้ด้วย (service ลบ + คำนวณรอบร่างใหม่ในคำสั่งเดียว) ◂ */}
                    {/* H0.2 ▸ CR-H0.2-3: รายการจาก CRM ไม่มีปุ่มลบ (แสดง "ถอนที่ CRM") · รายการ PENDING ของ CRM ยังมีปุ่มอนุมัติ/ไม่อนุมัติ ◂ */}
                    {(!a.runId || draftRunIds.has(a.runId)) && <PayAdjustRowActions /* HR VIS-5e · B ◂ */ text={pick("approve", "reject", "delete", "crmWithdraw", "failed")} systemId={systemId} id={a.id} pending={a.status === "PENDING"} canDelete={!a.crmCommissionId} />}
                    {/* HR H3.7 ▸ fix r2 (b): คืนเงินรายการหักที่หักในรอบจ่ายแล้ว (REFUND อ้างรายการหัก) ◂ */}
                    {a.kind === "DEDUCTION" && a.status === "APPROVED" && !!a.runId && !draftRunIds.has(a.runId) && !!giveBackPeriods.get(a.id) && <ClaimGiveBack /* HR VIS-5e · B ◂ */ text={pick("giveBack", "gbAmount", "gbPeriod", "gbSave", "gbDone")} systemId={systemId} claimId={a.id} defaultPeriod={giveBackPeriods.get(a.id)!} />}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </Section>
      )} {/* HR VIS-5a ◂ */}

      {/* สร้างรอบจ่าย */}
      {show("create") && ( // HR VIS-5a ▸ part create ◂
      <Section title={t("createTitle")}>{/* HR VIS-5e · B ◂ */}
        {!allBranches ? (
          <p className={`text-xs ${muted}`}>{t("createAllBranches")}{/* HR VIS-5e · B ◂ */}</p>
        ) : profiles.length === 0 ? (
          <p className={`text-xs ${muted}`}>{t("createNeedProfile")}{/* HR VIS-5e · B ◂ */}</p>
        ) : (
          // H0.2 ▸ R4: ฟอร์มคืนเหตุผลเมื่อสร้างไม่ได้ (งวด/วันที่จ่ายไม่ถูกต้อง · งวดซ้ำ) ◂
          <CreateRunForm /* HR VIS-5e · B ◂ */ systemId={systemId} text={pick("periodMonth", "payDate", "creating", "createRun", "createFailed")} />
        )}
      </Section>
      )} {/* HR VIS-5a ◂ */}

      {/* รายการรอบจ่าย */}
      {show("runs") && ( // HR VIS-5a ▸ part runs ◂
      <Section title={t("runsTitle", { n: runs.length })}>{/* HR VIS-5e · B ◂ */}
        {/* H0.2 ▸ R1: คนที่มีโปรไฟล์เงินเดือนแต่ไม่อยู่ในรอบร่าง (ไม่จ่ายเงียบ ๆ และไม่ตัดเงียบ ๆ) — เฉพาะผู้ดูเงินเดือน (หลังด่านข้างบน) ◂ */}
        {exclusionsOfDrafts
          .filter((x) => x.list.length > 0)
          .map((x) => (
            <div
              key={`ex-${x.periodKey}`}
              role="note"
              data-testid={`hr-payroll-run-${x.periodKey}-exclusions`}
              className="mb-2 rounded-lg border bg-[color:var(--color-surface-2)] px-3 py-2 text-xs"
            >
              <div className="font-medium">
                {t("exclTitle", { period: pl(x.periodKey), n: x.list.length })}{/* HR VIS-5a ◂ */}{/* HR VIS-5e · B ◂ */}
              </div>
              <ul className={`mt-1 flex flex-col gap-0.5 ${muted}`}>
                {x.list.map((e) => (
                  <li key={e.employeeId}>
                    {e.name} — {EXCLUSION_LABEL[e.reason] ?? e.reason}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        {/* H0.2 ▸ R2: รายการค้าง — งวดของมันมีรอบจ่ายแล้ว (รอบดึงรายการได้ครั้งเดียว) ⇒ ต้องย้ายไปงวดถัดไปจึงจะถูกจ่าย ◂ */}
        {stranded.length > 0 && (
          <div role="note" data-testid="hr-payroll-stranded" className="mb-2 rounded-lg border bg-[color:var(--color-surface-2)] px-3 py-2 text-xs">
            <div className="font-medium">{t("strandedTitle", { n: stranded.length })}</div>{/* HR VIS-5e · B ◂ */}
            {stranded.some((a) => a.reason === "REFUND_BEHIND") && <div className={muted}>{t("refundBehind")}</div>} {/* HR PREPROD-1 ▸ R2: REFUND_BEHIND ◂ */}
            <div className="mt-1 flex flex-col gap-1">
              {stranded.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                  <span className={muted}>
                    {t("strandedLine", { name: nameByEmp.get(a.employeeId) ?? "—", kind: ADJUST_KIND_LABEL[a.kind] ?? a.kind, sign: ADJUST_ADD.has(a.kind) ? "+" : "−", amount: formatBaht(a.amountSatang), period: pl(a.periodKey), status: ADJUST_STATUS_LABEL[a.status] ?? a.status })}{/* HR VIS-5a ◂ */}{/* HR VIS-5e · B ◂ */}
                  </span>
                  {a.crmCommissionId ? (
                    <span className={muted}>{t("crmMoves")}{/* HR VIS-5e · B ◂ */}</span>
                  ) : (
                    <StrandedMoveButton /* HR VIS-5e · B ◂ */ text={pick("moveNext", "failed")} systemId={systemId} id={a.id} testId={`hr-payroll-stranded-${a.id}-move`} />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        <DataList
          items={runs.map((r) => {
            // HR PRIV-2 ▸ ตัวเลขของแถวรอบ: ทุกสาขา = ยอดของรอบ (เดิม) · จำกัดสาขา = ผลรวมของแถวที่เห็น + หมายเหตุจำนวนคนที่ไม่รวม ◂
            const shown = shownItems(r.items); // HR PRIV-2 ◂
            const sum = (k: "netSatang" | "grossSatang" | "ssoEmployeeSatang" | "whtSatang") => shown.reduce((x, it) => x + it[k], 0); // HR PRIV-2 ◂
            const fig = allBranches ? { net: r.totalNetSatang, gross: r.totalGrossSatang, sso: r.totalSsoEmployeeSatang, wht: r.totalWhtSatang } : { net: sum("netSatang"), gross: sum("grossSatang"), sso: sum("ssoEmployeeSatang"), wht: sum("whtSatang") }; // HR PRIV-2 ◂
            const hidden = r.items.length - shown.length; // HR PRIV-2 ◂
            return {
            key: r.id,
            primary: (
              <span className="whitespace-normal">{/* HR VIS-5e · B ◂ at 390 the period · net line wraps instead of ending in "…" */}
                {t("runPrimary", { period: pl(r.periodKey), net: formatBaht(fig.net) })}{/* HR PRIV-2 ◂ */}{/* HR VIS-5a ▸ F9 ◂ */}{/* HR VIS-5e · B ◂ */}
              </span>
            ),
            // H0.2 ▸ R1/R3: แถวที่มี flag — NEGATIVE_NET (แดง · อนุมัติไม่ได้) · PARTIAL_MONTH (ต้องตรวจ · ยังไม่คิดตามสัดส่วน) ◂
            secondary: (() => {
              const neg = shown.filter((it) => flagsOf(it.snapshotJson).includes("NEGATIVE_NET")).length; // HR PRIV-2 ◂
              const partial = shown.filter((it) => flagsOf(it.snapshotJson).includes("PARTIAL_MONTH")).length; // HR PRIV-2 ◂
              return (
                <span className="flex flex-col gap-0.5 whitespace-normal">
                  <span>{t("runSecondary", { n: shown.length, gross: formatBaht(fig.gross), sso: formatBaht(fig.sso), wht: formatBaht(fig.wht) })}</span>{/* HR PRIV-2 ◂ */}{/* HR VIS-5e · B ◂ */}
                  {/* HR PRIV-2 ▸ จำนวนคนในรอบที่ผู้ดูไม่มีสิทธิ์ดูค่าจ้าง (ไม่มีชื่อ · ไม่มียอด) ◂ */}
                  {hidden > 0 && <span>{tr("excluded", { n: hidden })}</span>}{/* HR VIS-5e · B ◂ L11 */}
                  {neg > 0 && (
                    <span data-testid={`hr-payroll-run-${r.periodKey}-negative`} className="text-[color:var(--color-danger)]">
                      {t("flagLine", { n: neg, text: t("negativeNet") })}{/* HR VIS-5e · B ◂ */}
                    </span>
                  )}
                  {partial > 0 && (
                    <span data-testid={`hr-payroll-run-${r.periodKey}-partial`}>
                      {t("flagLine", { n: partial, text: t("partialMonth") })}{/* HR VIS-5e · B ◂ */}
                    </span>
                  )}
                </span>
              );
            })(),
            trailing: (
              <div className="flex max-w-[11rem] flex-wrap items-center justify-end gap-2 sm:max-w-none">{/* HR VIS-5e · B ◂ B7 follow-up: at 390 the 44 px buttons wrap inside 11rem so the period line keeps its room (the draft row's text column had collapsed to zero) */}
                <StatusChip value={r.status} map={RUN_STATUS_LABEL} tone={runTone(r.status)} />
                {allBranches && r.status === "DRAFT" && (
                  // H0.1 ▸ CR12: ปุ่มอนุมัติ/ดึงข้อมูลใหม่/ลบร่าง อยู่ใน RunRowActions — ส่งตัวเลขที่เห็นในแถวนี้ (ยอดสุทธิ · จำนวนคน · เงินเดือนรวม)
                  //   ไปเป็นช่องซ่อนของการอนุมัติ ⇒ ถ้ามีการคำนวณใหม่ก่อนกดยืนยัน ระบบไม่อนุมัติ และบอกเหตุผลในแถว ◂
                  <RunRowActions
                    text={pick("approve", "approveTitle", "approveConfirm", "recompute", "recomputeTitle", "recomputeDetail", "recomputeConfirm", "deleteDraft", "deleteTitle", "deleteDetail", "deleteConfirm", "failedPrefix", "recomputed")} // HR VIS-5e · B ◂
                    systemId={systemId}
                    runId={r.id}
                    periodKey={r.periodKey}
                    periodText={pl(r.periodKey)} // HR VIS-5e · B ◂ D2: dialog titles get the label, not the ISO key
                    status={r.status}
                    totalNetSatang={r.totalNetSatang}
                    totalGrossSatang={r.totalGrossSatang}
                    itemCount={r.items.length}
                    itemsDigest={payrollItemsDigest(r.items)}
                    approveDetail={t("approveDetail", { net: formatBaht(r.totalNetSatang), n: r.items.length, gross: formatBaht(r.totalGrossSatang), sso: formatBaht(r.totalSsoEmployeeSatang + r.totalSsoEmployerSatang), wht: formatBaht(r.totalWhtSatang) })} // HR VIS-5e · B ◂
                  />
                )}
                {allBranches && onPay && r.status === "APPROVED" && ( // HOTFIX-1223 ◂
                  <ConfirmDialog
                    key={`pay-${r.id}-${dialogKey}`} // HOTFIX-1223 ◂
                    triggerLabel={t("markPaid")} // HR VIS-5e · B ◂ B7: trigger 44 px
                    triggerClassName="min-h-[44px] rounded-full border px-3 text-xs hover:bg-[color:var(--color-surface-2)]"
                    title={t("markPaidTitle", { period: pl(r.periodKey) })} // HR VIS-5a ◂
                    detail={t("markPaidDetail", { net: formatBaht(r.totalNetSatang) })}
                    confirmLabel={t("markPaidConfirm")}
                    action={onPay} // HOTFIX-1223 ◂
                    fields={{ systemId, runId: r.id }}
                  />
                )}
                {allBranches && onReverse && (r.status === "APPROVED" || r.status === "PAID") && ( // HR VIS-5e · B ◂
                  <ConfirmDialog
                    key={`reverse-${r.id}-${dialogKey}`} // HR VIS-5e · B ◂
                    triggerLabel={t("reverse")} // HR VIS-5e · B ◂ B7: trigger 44 px
                    triggerClassName="min-h-[44px] rounded-full border px-3 text-xs text-[color:var(--color-danger)] hover:bg-[color:var(--color-surface-2)]"
                    title={t("reverseTitle", { period: pl(r.periodKey) })} // HR VIS-5a ◂
                    detail={t("reverseDetail", { gross: formatBaht(r.totalGrossSatang), net: formatBaht(r.totalNetSatang) })}
                    confirmLabel={t("reverseConfirm")}
                    danger
                    action={onReverse} // HR VIS-5e · B ◂
                    fields={{ systemId, runId: r.id }}
                    reasonField={{ name: "reason", label: t("reasonOptional") }} // HR VIS-5e · B ◂
                  />
                )}
              </div>
            ),
            };
          }) /* HR PRIV-2 ◂ */}
          empty={t("runsEmpty")} // HR VIS-5e · B ◂
        />

        {/* ลิงก์สลิปต่อพนักงาน (ต่อรอบ) */}
        {runs.map((r) =>
          shownItems(r.items).length === 0 ? null : (
            <div key={r.id} className="mt-1 flex flex-wrap items-center gap-2">
              <span className={`text-xs ${muted}`}>{t("slipsOf", { period: pl(r.periodKey) })}</span>{/* HR VIS-5a ◂ */}{/* HR VIS-5e · B ◂ */}
              {shownItems(r.items).map((it) => {
                // H0.2 ▸ R3: แถวสุทธิติดลบ = ขอบ/ตัวอักษรแดง + "ติดลบ" · R1: เข้า/ออกกลางเดือน = "ต้องตรวจ" ◂
                const f = flagsOf(it.snapshotJson);
                const neg = f.includes("NEGATIVE_NET");
                return (
                  <Link
                    key={it.id}
                    href={`/app/sys/${systemId}/payroll/${r.id}/slip/${it.employeeId}`}
                    data-testid={neg ? `hr-payroll-item-${it.employeeId}-negative` : undefined}
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border px-3 text-xs hover:bg-[color:var(--color-surface-2)]${neg ? " border-[color:var(--color-danger)] text-[color:var(--color-danger)]" : ""}`} // HR VIS-5e · B ◂ B7: chip 44 px
                  >
                    {nameByEmp.get(it.employeeId) ?? t("employee")} {/* HR VIS-5e · B ◂ */}
                    {neg ? ` ${t("chipNeg", { amount: formatBaht(it.netSatang) })}` : ""}
                    {f.includes("PARTIAL_MONTH") ? ` ${t("chipReview")}` : ""}
                  </Link>
                );
              })}
            </div>
          ),
        )}
      </Section>
      )} {/* HR VIS-5a ◂ */}
    </div>
  );
}

export default PayrollSection;
