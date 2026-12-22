import { tenantDb } from "@/lib/core/db";
import { lockHrSettings, writeHrSettingsKeys } from "./settings-lock"; // HR-SET-1 ◂
import { Prisma } from "@prisma/client"; // HR H0.6 r3 ▸ ค่า (Prisma.join) ไม่ใช่แค่ type ◂
// CRM C3.3 ▸ `hr.payroll.paid` ยิงใน tx เดียวกับการปิดรอบ (markPaid) ◂
import { emitOutbox } from "@/lib/core/outbox";
import { reverseEntry, payrollPayDatesInTx, bookDayOpen } from "@/lib/modules/account"; // TAXOPT F3 ▸ วันจ่ายจริงของรอบที่จ่ายข้ามปี (ยอดสะสม) ◂ // audit 1214 RV3 (M1) ▸ postPayrollJV (ไม่มีคีย์) ไม่มีผู้เรียกแล้ว ◂
import { payrollBookOf, payrollLinkRemoved as payrollLinkRemovedOf, linkPayrollBook, postPayrollAccrualJV, postPayrollPayJV, reversePayrollRunJV, payrollPayAccountsOf, postPayrollV1KeyedJV } from "@/lib/modules/account";
import { journalEntryBookOf, payrollEntryStateInTx, payrollOwnerOk, setPayrollLinkPosting } from "@/lib/modules/account"; // HR H3.7 ▸ fix r1 F1–F7 ◂ // HR H3.7 ▸ บัญชีเงินเดือนรุ่น 2 (ตั้งค้างจ่าย · จ่าย · กลับรายการ) ผ่าน facade บัญชีเท่านั้น ◂
import { accrualAmountsV2, payrollAccrualDay, paidOnOk, REFUND_OF_PREFIX, refundClaimIdOf, type AccrualBound, type AccrualItem, type RefundClaim } from "./payroll-journal-rules"; // HR H3.7 ◂
import { logOps } from "@/lib/core/ops"; // HR H0.6 ▸ OQ-8: กลับ JV ล้ม = WARN id + รหัสเท่านั้น ◂
import { writeAudit } from "@/lib/core/audit"; // HF-HR-0 ▸ รอบ 5c (F1): ประวัติการลบรายการเงิน (ตัวเดียวกับ hr/service.ts) ◂
import { bkkParts } from "./service"; // H0.1 ▸ CR14: เวลาไทยจากตัวช่วยกลางของ HR (ไม่บวก +7 เองซ้ำ) ◂
import { payrollItemsDigest, PAYROLL_DIGEST_SELECT, type PayrollDigestItem } from "./payroll-digest";
import { bindWorkEntriesToRunInTx, workEntriesApproveCheckInTx, WE_TEXT } from "./work-entries"; // HR H3.1 ▸ ด่านอนุมัติรอบรุ่น 2 + แช่แข็งชั่วโมงทำงาน ◂
import { type HrScope } from "./scope"; // HR H1.1 ▸ ขอบเขตสาขาของตัวอ่านรายการเพิ่ม/หัก ◂ // HR PRIV-2 ▸ scopedEmployeeIds → payScopeEmployeeIds ◂ // H0.1 ▸ CR16: ลายนิ้วมือแถวพนักงาน (โมดูลกลาง ไม่ใช่ "use server") ◂
import type { StockAdjustmentSource } from "./stock-charge"; // HR H4.6 ▸ ชนิดของแหล่งที่มา (type ล้วน — ไม่มีวงโหลด) ◂
import { canViewPayroll, evaluate, type MembershipCtx } from "@/lib/core/rbac"; // HR H2.11 ▸ ด่านของ decideAdjustmentAs (ตัวเดียวกับ decideAdjustmentAction) ◂
import { employeeIdOfAdjustment, employeeUnitsOf, hrScopeOf, unitTargetOf, inPayScope, isAllBranches, payScopeEmployeeIds } from "./scope"; // HR H2.11 ▸ สาขาของเจ้าของรายการ (แบบ payTarget) ◂ // HR PRIV-2 ▸ + ขอบเขตค่าจ้าง ◂
import { PAY_SCOPE_NO_ACCESS_TEXT, type HrScope as PayScope } from "./scope"; // HR PREPROD-1 ▸ R4: ไม่พบ = นอกขอบเขตค่าจ้าง (ข้อความเดียว) ◂
import { INBOX_TEXT } from "./inbox-shared"; // HR H2.11 ◂
import {
  // HR HF-SSO ▸ ssoContribution / monthlyWhtSatang ไม่ import แล้ว — รุ่น 1 ใช้ payroll-rules-sso.ts (payroll-rules.ts คง FREEZE ไว้ให้ประวัติ/ข้อสอบ) ◂
  otHourlyRateSatang,
  otAmountSatang,
  sumAdjustments,
  payableGrossSatang,
  isAddKind,
  type WhtDeductions,
} from "./payroll-rules";
import { monthlyWhtForTaxYear, ssoContributionForPeriod, ssoLawForPeriod } from "./payroll-rules-sso"; // HR HF-SSO ▸ เพดานประกันสังคมตามงวดค่าจ้าง + เพดานลดหย่อนตามปีภาษี (payroll-rules.ts คง FREEZE) ◂
import { OT_LAW_DEFAULT, OT_TEXT, otLawOf, otLegalRateFloor, otText } from "./ot-rules"; // HR H2.9 ▸ #18 ด่านอัตรา OT ที่ตั้งเอง + ข้อความรายการปรับเงินจากคำขอ OT ◂
import { loadOtLawRows } from "./law"; // HR H2.9 ▸ #18 แถวกฎหมาย OT (law.ts = ผู้อ่านตารางเดียว) ◂
import { LAW_MSG, lawDayOf, loadLawSet, ssoLawDayOf } from "./law"; // HR HF-SSO ▸ + ssoLawDayOf ◂ // HR H3.4 ▸ ชุดกฎหมายของเครื่องรุ่น 2 (law.ts = ผู้อ่านตารางเดียว) ◂
import { RUN_V2_DEFAULTS } from "./payroll-run-rules"; // HR H3.4 ▸ ค่าตั้งต้นเพดานหัก ม.76 ◂
import { computeRunItemV2, type RunItemInputV2, type RunItemResultV2 } from "./payroll-run-rules"; // HR H3.4 ▸ phase B: เครื่องคิด pure ◂
import { ytdPriorV2, type LawSetV2 } from "./payroll-rules-v2"; // HR H3.4 ▸ ยอดสะสมก่อนงวด (H3.3) ◂
import { buildWorkEntrySnapshot, normalMinutesOf, unbindWorkEntriesFromRunInTx, workEntryStatesInTx } from "./work-entries"; // HR H3.4 ▸ ดึงชั่วโมงทำงานจนครบ · ชั่วโมงปกติต่อวัน · สถานะชั่วโมงทำงาน ◂
import { createHash, randomUUID } from "node:crypto"; // HR H3.4 ▸ ลายนิ้วมือข้อมูลของรอบ (inputDigest) ◂
import { ATT_TEXT } from "./attendance-pay-rules"; // HR H3.2 ◂ ข้อความคงที่ของรายการหักสาย/ขาด (ไฟล์ pure — ไม่มีวงโหลด)
import { liveOpeningsIn, lockYtdInTx, type LiveOpeningRow } from "./payroll-opening-read"; // HR H3.4-YTD ▸ fix round (NOTE-5): ตัวอ่าน + ล็อก hr:ytd ที่เดียว (DB ล้วน · ไม่มีวงโหลด) ◂
import { OPENING_TEXT, openingMissing, withOpening } from "./payroll-opening-rules"; // HR H3.4-YTD ▸ ยอดยกมาต้นปี (ไฟล์ pure — ไม่ import payroll-opening.ts เพื่อไม่ให้เกิดวงโหลดผ่าน filings → self → payroll) ◂

// Payroll ไทย — service ชั้นประกอบ (system-scoped HR) · WO-0036
// สเปคเต็ม docs/sds/modules/future-payroll-tax.md §A · v1 = MONTHLY เท่านั้น
// เงิน = สตางค์ Int · สูตรทั้งหมดมาจาก payroll-rules.ts (สมอง FREEZE)
// ⚠️ create ใส่ tenantId+systemId ตรง ๆ (ไม่พึ่ง tenantDb injection) — ทำงานใน tx ได้
// การลงบัญชี: เรียก gl (ensureAccounting + postManualJV) อย่างเดียว — ไม่แตะ gl.ts/coa.ts

export type Ctx = { tenantId: string; systemId: string };

// HR H0.6 ▸ OQ-4: "งวดนี้มีรอบจ่ายแล้ว" = มีรอบที่ **ยังมีผล** (สถานะ ≠ REVERSED) — รอบที่กลับรายการแล้วไม่จองงวด
//   (คู่กับ partial unique "HrPayrollRun_systemId_periodKey_live_key" ของ migration 20261202000000) ⇒ ใช้ตัวกรองนี้ทุกจุดที่ค้นรอบจากงวด
//   (สร้างรอบ · ยื่น/อนุมัติ/ย้ายรายการ · ตัวกวาดรายการค้าง · ตัวอ่านงวดของ CRM) · ค้นรอบด้วย id (คำนวณใหม่/อนุมัติ/จ่าย) ไม่ใช้ตัวกรองนี้ ◂
const LIVE_RUN_WHERE = { status: { not: "REVERSED" } } as const satisfies Prisma.HrPayrollRunWhereInput;
function liveRunWhere(): typeof LIVE_RUN_WHERE {
  return LIVE_RUN_WHERE;
}

// mapping ผังบัญชี (6000/1010/2100/2130) ย้ายไปอยู่ account/gl.ts postPayrollJV — hr ไม่ล้วง ledger เอง

// ── โปรไฟล์เงินเดือน (1/พนักงาน) — find→update/create (ห้าม upsert) ──
export type SetSalaryProfileInput = {
  employeeId: string;
  baseSalarySatang: number;
  ssoEligible?: boolean;
  taxId?: string | null;
  deductions?: WhtDeductions;
  /** HR H1.1 ▸ รูปแบบค่าจ้าง — ไม่ส่ง = คงของเดิม (โปรไฟล์ใหม่ = MONTHLY) · DAILY ต้องมี dailyRateSatang > 0 · HOURLY ต้องมี hourlyRateSatang > 0 ◂ */
  payType?: "MONTHLY" | "DAILY" | "HOURLY";
  dailyRateSatang?: number | null;
  hourlyRateSatang?: number | null;
  /** HR H2.9 ▸ #18 อัตรา OT วันทำงานต่อชั่วโมง (สตางค์ · ×1.5 แล้ว) — ไม่ส่ง = คงเดิม · null = ล้าง (คิดจากค่าจ้างตามกฎหมาย) · ต้อง ≥ otLegalRateFloor ◂ */
  otHourlyRateSatang?: number | null;
};

// HR H1.1 ▸ R1/R6: ข้อความคงที่ของรูปแบบค่าจ้าง ◂
const PAY_TYPE_INVALID_TH = "รูปแบบค่าจ้างไม่ถูกต้อง — เลือกรายเดือน รายวัน หรือรายชั่วโมง";
const DAILY_RATE_TH = "ค่าจ้างรายวันต้องเป็นจำนวนเต็มสตางค์ที่มากกว่า 0";
const HOURLY_RATE_TH = "ค่าจ้างรายชั่วโมงต้องเป็นจำนวนเต็มสตางค์ที่มากกว่า 0";
export const PAY_TYPE_NOT_SUPPORTED_TH = "ยังไม่รองรับค่าจ้างรายวัน/รายชั่วโมงในรอบจ่าย — รอ H3.4";
const posInt = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
/** ส่วน payType ของ data (ไม่ส่ง payType = {} ⇒ คงของเดิม) — ผิดกติกา = PayrollInputError (ไม่มีแถวถูกเขียน) */
function payTypeData(input: SetSalaryProfileInput): { payType?: "MONTHLY" | "DAILY" | "HOURLY"; dailyRateSatang?: number | null; hourlyRateSatang?: number | null } {
  if (input.payType === undefined) return {};
  if (input.payType !== "MONTHLY" && input.payType !== "DAILY" && input.payType !== "HOURLY") throw new PayrollInputError(PAY_TYPE_INVALID_TH);
  if (input.payType === "DAILY" && !posInt(input.dailyRateSatang)) throw new PayrollInputError(DAILY_RATE_TH);
  if (input.payType === "HOURLY" && !posInt(input.hourlyRateSatang)) throw new PayrollInputError(HOURLY_RATE_TH);
  return {
    payType: input.payType,
    dailyRateSatang: posInt(input.dailyRateSatang) ? input.dailyRateSatang : null,
    hourlyRateSatang: posInt(input.hourlyRateSatang) ? input.hourlyRateSatang : null,
  };
}

/** `tx` (HRAPI-7) = ธุรกรรมของผู้เรียกที่ล็อกแถวโปรไฟล์อยู่ (setSalaryProfileAs) — ไม่ส่ง = ทางเดิมทุกอย่าง */
export async function setSalaryProfile(ctx: Ctx, input: SetSalaryProfileInput, tx?: Prisma.TransactionClient): Promise<{ id: string }> {
  const db = (tx ?? tenantDb(ctx)) as unknown as Prisma.TransactionClient; // HRAPI-7 ◂
  const payTypeFields = payTypeData(input); // HR H1.1 ▸ ตรวจก่อนอ่าน/เขียนอะไร ◂
  const otRateFields = await otRateData(ctx, input, db); // HR H2.9 ▸ #18 ตรวจก่อนเขียน (ต่ำกว่ากฎหมาย/ไม่ใช่จำนวนเต็มบวก = PayrollInputError ไม่มีแถวถูกเขียน) ◂
  const deductionJson = {
    spouse: input.deductions?.spouse ?? false,
    children: Math.max(0, input.deductions?.children ?? 0),
  } as Prisma.InputJsonValue;

  const existing = await db.hrSalaryProfile.findFirst({
    where: { systemId: ctx.systemId, employeeId: input.employeeId },
    select: { id: true },
  });

  if (existing) {
    await db.hrSalaryProfile.update({
      where: { id: existing.id },
      data: {
        baseSalarySatang: input.baseSalarySatang,
        ssoEligible: input.ssoEligible ?? true,
        taxId: input.taxId?.trim() || null,
        personalDeductionJson: deductionJson,
        ...payTypeFields,
        ...otRateFields, // HR H2.9 ◂
      },
    });
    return { id: existing.id };
  }

  const created = await db.hrSalaryProfile.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      employeeId: input.employeeId,
      baseSalarySatang: input.baseSalarySatang,
      ssoEligible: input.ssoEligible ?? true,
      taxId: input.taxId?.trim() || null,
      personalDeductionJson: deductionJson,
      ...payTypeFields,
      ...otRateFields, // HR H2.9 ◂
    },
    select: { id: true },
  });
  return { id: created.id };
}

// HR H2.9 ▸ #18 (REVIEW #18 · Q12): อัตรา OT ที่ตั้งเองต้องเป็นจำนวนเต็มสตางค์ > 0 และไม่ต่ำกว่า 1.5 เท่าของค่าจ้างต่อชั่วโมงตามกฎหมาย
//   (otLegalRateFloor ของรูปแบบค่าจ้างหลังบันทึก · ตาราง OT ที่ ACTIVE วันนี้ หรือค่าตั้งต้น) · ไม่มีค่าจ้างฐาน (เพดานไม่รู้) = รับค่าบวกใด ๆ
async function otRateData(ctx: Ctx, input: SetSalaryProfileInput, db: Prisma.TransactionClient): Promise<{ otHourlyRateSatang?: number | null }> {
  const given = Object.prototype.hasOwnProperty.call(input, "otHourlyRateSatang") && input.otHourlyRateSatang !== undefined;
  const v = input.otHourlyRateSatang;
  if (given && v === null) return { otHourlyRateSatang: null };
  if (given && (!posInt(v) || v > 2_147_483_647)) throw new PayrollInputError(OT_TEXT.rateBad);
  const cur = await db.hrSalaryProfile.findFirst({ where: { systemId: ctx.systemId, employeeId: input.employeeId }, select: { payType: true, dailyRateSatang: true, hourlyRateSatang: true, otHourlyRateSatang: true } });
  // r2.1b: ทุกการบันทึก (ขึ้นเงินเดือน · เปลี่ยนรูปแบบค่าจ้าง · มีหรือไม่มีช่อง OT) ตรวจอัตราที่ตั้งไว้กับเพดานใหม่ — ต่ำกว่า/ไม่มีฐาน ⇒ ปฏิเสธ (ไม่ล้างเอง)
  const rate = given ? (v as number) : (cur?.otHourlyRateSatang ?? null);
  if (rate === null) return {};
  const pt = input.payType ?? cur?.payType ?? "MONTHLY";
  const profile = {
    payType: pt,
    baseSalarySatang: input.baseSalarySatang,
    dailyRateSatang: input.payType !== undefined ? (input.dailyRateSatang ?? null) : (cur?.dailyRateSatang ?? null),
    hourlyRateSatang: input.payType !== undefined ? (input.hourlyRateSatang ?? null) : (cur?.hourlyRateSatang ?? null),
    otHourlyRateSatang: null,
  };
  const today = bkkParts(new Date()).dateStr;
  const law = otLawOf(await loadOtLawRows(today, db as never), today) /* HRAPI-78 ▸ N11: อ่านใน connection เดียวกับล็อก ◂ */;
  const floor = otLegalRateFloor(profile, law.ok ? law.law : OT_LAW_DEFAULT);
  if (floor === null) throw new PayrollInputError(OT_TEXT.rateNoBase);
  if (rate < floor) throw new PayrollInputError(given ? OT_TEXT.rateBelowLaw : OT_TEXT.rateRecheck);
  return given ? { otHourlyRateSatang: rate } : {};
}
// ◂ HR H2.9

export function listSalaryProfiles(ctx: Ctx) {
  return tenantDb(ctx).hrSalaryProfile.findMany({
    where: { systemId: ctx.systemId },
    orderBy: { createdAt: "asc" },
  });
}

// ─────────── รายการเพิ่ม/หักในงวด: OT · คอมมิชชั่น · โบนัส · เบี้ยเลี้ยง · หักเงิน · เบิกล่วงหน้า ───────────
// (13 ส.ค. 2026 · เจ้าของสั่งข้อ 5+7) — 🔴 คนยื่น ≠ คนอนุมัติ (ยื่นแล้วรออนุมัติเสมอ ไม่เข้าเงินเดือนเอง)
export type AdjustKind = "OT" | "COMMISSION" | "BONUS" | "ALLOWANCE" | "DEDUCTION" | "ADVANCE";
const ADJUST_KINDS: AdjustKind[] = ["OT", "COMMISSION", "BONUS", "ALLOWANCE", "DEDUCTION", "ADVANCE"];
// H0.2 ▸ R4 (D12): ตัวเดียวกันทั้ง service (createPayrollRun · requestAdjustment) และ action (createPayrollRunAction) — เดือน 01–12 เท่านั้น ◂
export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const OT_HOURS_MAX_ALL = 744; // HF-HR-0 ▸ รอบ 5b (H5) — ค่าเดียวกับ privacy.OT_HOURS_MAX (privacy import ไฟล์นี้ ⇒ ประกาศซ้ำแทนการ import วน) ◂

/** อัตรา OT ต่อชั่วโมงของพนักงานคนนี้ (ตั้งเองในโปรไฟล์ หรือคิดจากเงินเดือน ÷30 ÷8 ×1.5) */
export async function otRateFor(ctx: Ctx, employeeId: string): Promise<number> {
  const p = await tenantDb(ctx).hrSalaryProfile.findFirst({
    where: { systemId: ctx.systemId, employeeId },
    select: { baseSalarySatang: true, otHourlyRateSatang: true },
  });
  if (!p) return 0;
  return p.otHourlyRateSatang ?? otHourlyRateSatang(p.baseSalarySatang);
}

export type RequestAdjustInput = {
  employeeId: string;
  periodKey: string; // "2026-08"
  kind: AdjustKind;
  amountSatang?: number; // ระบุยอดตรง ๆ
  hours?: number; // หรือระบุชั่วโมง (เฉพาะ OT — คิดยอดจากอัตราให้)
  note?: string | null;
  requestedById?: string | null;
  // CRM C3.3 ▸ ลิงก์อ่อนไปยัง CrmCommission (ไม่มี FK — HR ไม่พึ่ง CRM) · partial unique ⇒ 1 คอมมิชชัน = 1 รายการเท่านั้น ◂
  crmCommissionId?: string | null;
};

// HRAPI-8 ▸ ข้อเสนอที่คนยืนยัน: `dryRun` = ตรวจครบทุกข้อแล้วหยุดก่อนเขียน (การ์ดยืนยัน) · `expect` = แถวที่คนเห็นบนการ์ด เทียบในคำสั่ง/ธุรกรรมเดียวกับการเขียน ·
//   ไม่ส่ง = ทางเดิมทุกอย่าง (หน้าจอไม่ส่ง) ◂
export type AdjustDry = { dryRun?: boolean };
export type AdjustExpect = { status: string; amountSatang: number; periodKey: string; runId: string | null; /** งวดที่การ์ดบอกว่ารายการจะไปเข้า (อนุมัติ · ย้าย) */ landsIn?: string };
export type AdjustOpts = AdjustDry & { expect?: AdjustExpect };
const ADJ_CHANGED = "รายการนี้เปลี่ยนไปแล้ว กรุณาเปิดดูใหม่";
const adjustSeen = (row: { status: unknown; amountSatang: number; periodKey: string; runId: string | null }, e: AdjustExpect | undefined): boolean =>
  !e || (String(row.status) === e.status && row.amountSatang === e.amountSatang && row.periodKey === e.periodKey && row.runId === e.runId);
/** ยื่นรายการ — สถานะเริ่มต้น PENDING เสมอ (แม้ผู้ยื่นจะเป็นเจ้าของ) เพื่อให้มีร่องรอยการอนุมัติ */
export async function requestAdjustment(
  ctx: Ctx,
  input: RequestAdjustInput,
  // CRM C3.3 ▸ `tx` = ผู้เรียก (คอมมิชชัน CRM) ถือล็อกแถวคอมมิชชันอยู่ ⇒ เขียนใน tx เดียวกัน (ห้ามเปิด connection ที่สองใต้ล็อก) ◂
  opts: { tx?: Prisma.TransactionClient } & AdjustDry & { expectAmountSatang?: number } = {}, // HRAPI-8 ▸ + dryRun · expectAmountSatang ◂
): Promise<{ ok: boolean; reason?: string; id?: string; amountSatang?: number; code?: string }> {
  // HRAPI-78 ▸ F7: ทางแยก REFUND / CRM / tx ของผู้เรียก ไม่มีจุดหยุดของ dryRun และไม่เทียบยอด ⇒ ส่งมาด้วยกัน = โยน (ห้ามเขียนแถวเงียบ ๆ จากคำสั่ง "ตรวจอย่างเดียว") ◂
  if ((opts.dryRun || opts.expectAmountSatang !== undefined) && ((input.kind as string) === "REFUND" || !!opts.tx || !!input.crmCommissionId)) throw new Error("requestAdjustment: dryRun/expectAmountSatang ใช้กับ REFUND, CRM หรือ tx ของผู้เรียกไม่ได้");
  if ((input.kind as string) === "REFUND") return requestRefundAdjustment(ctx, input); // HR H3.4 ▸ R12: REFUND (คืนเงินรายการหัก — ไม่ใช่เงินได้ 40(1)/ค่าจ้าง ปสส.) ทางแยกของตัวเอง · ร้านรุ่น 1 = refundV1 ◂
  if (!ADJUST_KINDS.includes(input.kind)) return { ok: false, reason: "ชนิดรายการไม่ถูกต้อง" };
  if (!PERIOD_RE.test(input.periodKey.trim())) return { ok: false, reason: "งวดต้องเป็นรูปแบบ YYYY-MM" };
  // CRM C3.3 ▸ รายการจากคอมมิชชัน CRM — ทางแยกของตัวเอง (ทางเดิมข้างล่างไม่เปลี่ยนแม้แต่บรรทัดเดียว)
  const crmCommissionId = typeof input.crmCommissionId === "string" && input.crmCommissionId.trim() ? input.crmCommissionId.trim() : null;
  if (crmCommissionId || opts.tx) return requestCommissionAdjustment(ctx, input, crmCommissionId, opts.tx);
  // ◂ CRM C3.3
  // HF-HR-0 ▸ รอบ 5b (H5): ชั่วโมง OT ต่อรายการไม่เกิน 744 (31 วัน × 24 ชม. = privacy.OT_HOURS_MAX) สำหรับทุกคน — เกินแล้วเคยได้ error ดิบ
  //   (ยอดล้นช่อง Int) · ผู้ดูเงินเดือนเห็นข้อความนี้ · ผู้ไม่ดูได้คำปฏิเสธกลางจาก adjustmentReplyForViewer (byHours) ตามเดิม ◂
  if (input.kind === "OT" && typeof input.hours === "number" && input.hours > OT_HOURS_MAX_ALL) {
    return { ok: false, reason: `ชั่วโมง OT ต่อรายการต้องไม่เกิน ${OT_HOURS_MAX_ALL} ชม. (31 วัน × 24 ชม.) — แยกเป็นหลายรายการแทน` };
  }
  const emp = await tenantDb(ctx).hrEmployee.findFirst({ where: { id: input.employeeId } });
  if (!emp) return { ok: false, reason: "ไม่พบพนักงาน" };
  // H0.2 ▸ R2 (D5): กติกาเดียวกับทาง CRM (มติผู้คุมงาน S4) — งวดที่มีรอบจ่ายที่ยังมีผล (ทุกสถานะยกเว้น REVERSED · รวมร่าง — H0.6) จะไม่ถูกดึงรายการอีก ⇒ ไม่รับรายการใหม่
  //   ข้อความเดียวกับทาง CRM ทุกตัวอักษร · ตรวจก่อนอ่านอะไรที่ขึ้นกับเงินเดือน (อัตรา OT) ⇒ ไม่เป็นช่องเดาเงินเดือน ◂
  {
    const p = input.periodKey.trim();
    const closed = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { systemId: ctx.systemId, periodKey: p, ...liveRunWhere() }, select: { id: true } }); // HR H0.6 ▸ OQ-4 ◂
    if (closed) return { ok: false, code: "PERIOD_CLOSED", reason: `งวด ${p} มีรอบจ่ายเงินเดือนแล้ว — ยื่นเข้างวดถัดไปแทน` };
  }

  let amount = Math.round(input.amountSatang ?? 0);
  let rate: number | null = null;
  if (input.kind === "OT" && input.hours && input.hours > 0) {
    rate = await otRateFor(ctx, input.employeeId);
    if (rate <= 0) return { ok: false, code: "PAY_NO_RATE", reason: "ตั้งเงินเดือนของพนักงานคนนี้ก่อน จึงคิดค่า OT ได้" }; // HR PREPROD-1 ▸ V7b: + code (เหตุที่มาจากข้อมูลค่าจ้าง) ◂
    amount = otAmountSatang(input.hours, rate);
  }
  if (amount <= 0) return { ok: false, reason: "ระบุจำนวนเงิน (หรือชั่วโมง OT) ให้มากกว่า 0", ...(rate !== null ? { code: "PAY_OT_ZERO" } : {}) }; // HR PREPROD-1 ▸ V7b: ยอด OT ตามชั่วโมงปัดเป็น 0 = มาจากอัตราค่าจ้าง ◂
  if (opts.expectAmountSatang !== undefined && opts.expectAmountSatang !== amount) return { ok: false, code: "STALE", reason: ADJ_CHANGED }; // HRAPI-8 ▸ ยอดที่จะเขียน = ยอดที่คนยืนยันเห็น ◂
  if (opts.dryRun) return { ok: true, id: "", amountSatang: amount }; // HRAPI-8 ◂

  const row = await tenantDb(ctx).hrPayAdjustment.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      employeeId: input.employeeId,
      periodKey: input.periodKey.trim(),
      kind: input.kind,
      amountSatang: amount,
      hours: input.kind === "OT" ? (input.hours ?? null) : null,
      rateSatang: rate,
      note: input.note?.trim() || null,
      requestedById: input.requestedById ?? null,
    },
    select: { id: true },
  });
  return { ok: true, id: row.id, amountSatang: amount };
}

/**
 * อนุมัติ/ปฏิเสธรายการ — 🔴 กติกา 4 ตา: คนที่ไม่ใช่เจ้าของกิจการ อนุมัติรายการที่ตัวเองยื่นไม่ได้
 * (ผู้เรียกส่ง isOwner มาจากชั้น action — service ไม่รู้จัก session)
 */
export async function decideAdjustment(
  ctx: Ctx,
  id: string,
  status: "APPROVED" | "REJECTED",
  decider: { userId?: string | null; isOwner: boolean },
  opts: AdjustOpts = {}, // HRAPI-8 ◂
): Promise<{ ok: boolean; reason?: string; movedFrom?: string; movedTo?: string }> {
  const row = await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id } });
  if (!row) return { ok: false, reason: "ไม่พบรายการ" };
  if (row.status !== "PENDING") return { ok: false, reason: "รายการนี้ตัดสินไปแล้ว" };
  if (row.runId) return { ok: false, reason: "รายการนี้เข้ารอบจ่ายแล้ว" };
  if (!adjustSeen(row, opts.expect)) return { ok: false, reason: ADJ_CHANGED }; // HRAPI-8 ◂
  if (!decider.isOwner && decider.userId && row.requestedById === decider.userId) {
    return { ok: false, reason: "อนุมัติรายการที่ตัวเองยื่นไม่ได้ — ให้เจ้าของหรือผู้มีสิทธิ์อนุมัติแทน" };
  }
  // HF-HR-0 ▸ รอบ 5b (H1): "เงินของใคร" ไม่ใช่แค่ "ใครยื่น" — ผู้อนุมัติที่ไม่ใช่เจ้าของร้าน อนุมัติรายการของแถวพนักงานที่ผูกกับบัญชีตัวเองไม่ได้
  //   (แม้คนอื่นเป็นผู้ยื่น) · ไม่รู้ตัวผู้อนุมัติ = ตรวจไม่ได้ ⇒ ไม่อนุมัติ · ปฏิเสธ (REJECTED) ยังทำได้ — ไม่มีใครเสียประโยชน์ ◂
  // HF-HR-0 ▸ รอบ 5c (F1): ปฏิเสธ (REJECTED) รายการที่ "หักเงิน" (ไม่ใช่ isAddKind: DEDUCTION · ADVANCE · ชนิดที่ไม่รู้จัก) ของแถวตัวเอง
  //   = เพิ่มเงินให้ตัวเอง ⇒ กติกาเดียวกับอนุมัติ · ปฏิเสธรายการเพิ่มเงิน (OT · COMMISSION · BONUS · ALLOWANCE) ของตัวเองยังทำได้ ◂
  if (!decider.isOwner && (status === "APPROVED" || !isAddKind(row.kind))) {
    const uid = typeof decider.userId === "string" ? decider.userId.trim() : "";
    if (!uid) return { ok: false, reason: status === "APPROVED" ? "ระบบไม่ทราบผู้อนุมัติรายการนี้ จึงยังอนุมัติไม่ได้ — กรุณาอนุมัติในหน้าเงินเดือน" : "ระบบไม่ทราบผู้ตัดสินรายการนี้ จึงยังปฏิเสธไม่ได้ — กรุณาตัดสินในหน้าเงินเดือน" };
    const subject = await tenantDb(ctx).hrEmployee.findFirst({ where: { id: row.employeeId }, select: { linkedUserId: true } });
    if (subject?.linkedUserId === uid) return { ok: false, reason: status === "APPROVED" ? "อนุมัติรายการของตัวเองไม่ได้ — ให้ผู้อนุมัติคนอื่นหรือเจ้าของร้านตัดสิน" : "ปฏิเสธรายการหักเงินของตัวเองไม่ได้ — ให้ผู้อนุมัติคนอื่นหรือเจ้าของร้านตัดสิน" };
  }
  // CRM C3.3-fix H5 ▸ รายการคอมมิชชัน CRM ที่งวดของมัน "มีรอบจ่ายแล้ว" (รอบถูกสร้างก่อนอนุมัติ) — อนุมัติในงวดเดิม = ค้างถาวร
  //   (createPayrollRun ดึงรายการของงวดได้ครั้งเดียว) ⇒ ย้ายไปงวดถัดไปที่ยังไม่มีรอบ **ในคำสั่งเดียวกับการอนุมัติ** (guard: PENDING ·
  //   runId IS NULL · งวดเดิม) ◂
  // H0.2 ▸ R2 (D5): ใช้กับ **ทุกรายการ** (ปกติ + CRM) — เดิมเฉพาะ CRM ⇒ รายการปกติที่อนุมัติหลังงวดมีรอบ = APPROVED แต่ไม่มีวันถูกจ่าย ·
  //   การอนุมัติทำใน tx เดียว ใต้ล็อกงวด (advisory คีย์เดียวกับ createPayrollRun) ⇒ อนุมัติ ∥ สร้างรอบของงวดเดียวกัน ต่อคิวกัน:
  //   อนุมัติก่อน = รอบดึงแถวไป · สร้างรอบก่อน = การอนุมัติเห็นรอบแล้วย้ายงวด (ไม่มีแถวค้างโดยไม่มีใครเห็น) · งวดปลายทางล็อกต่อ
  //   (เดือนหลังเสมอ ⇒ ลำดับล็อกจากน้อยไปมาก ไม่วนรอ) แล้วตรวจซ้ำว่ายังไม่มีรอบ · ปฏิเสธ (REJECTED) ไม่ย้าย ทางเดิม ◂
  if (status === "APPROVED") {
    return tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
      await attendanceApproveLockInTx(tx, ctx, row); // HR H3.2 ◂ รายการหักสาย/ขาด: ล็อกงวดงาน P ก่อนงวดของแถว
      const advanceRefusal = row.kind === "ADVANCE" ? await advanceApproveRefusalInTx(tx, ctx, row) : null; // HR H2.10 ▸ เบิกล่วงหน้า: ใบเดียวที่เปิด · ไม่มีใบอนุมัติที่ยังไม่จ่าย (ล็อก hr:advance) ◂
      if (advanceRefusal) return { ok: false, reason: advanceRefusal }; // HR H2.10 ▸ ◂
      await lockRunPeriod(tx, ctx, row.periodKey);
      const runs = new Set((await tx.hrPayrollRun.findMany({ where: { ...scope, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey)); // HR H0.6 ▸ OQ-4 ◂
      let moveTo: string | null = null;
      if (isAttRow(row) && (await leaverDraftPeriodInTx(tx, ctx, row.employeeId, row.periodKey))) runs.delete(row.periodKey); // HR H3.4 ◂ fix r3 H5: รายการหักสาย/ขาดของคนที่ออกในงวดนี้ อนุมัติแล้วอยู่งวดเดิม (รอบร่างคิดใหม่ผูกได้)
      if (runs.has(row.periodKey)) {
        moveTo = nextRunlessPeriod(row.periodKey, runs);
        if (!moveTo) return { ok: false, reason: `งวด ${row.periodKey} มีรอบจ่ายแล้ว และหางวดถัดไปที่ยังไม่มีรอบจ่ายไม่พบ — ตรวจรอบจ่ายเงินเดือน` };
        await lockRunPeriod(tx, ctx, moveTo);
        const taken = await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey: moveTo, ...liveRunWhere() }, select: { id: true } }); // HR H0.6 ▸ OQ-4 ◂
        if (taken) return { ok: false, reason: "รอบจ่ายเพิ่งเปลี่ยนระหว่างอนุมัติ — กรุณาลองอีกครั้ง" };
      }
      if (isAttRow(row)) { const att = await (await import("./attendance-pay")).attendanceAdjustmentApproveCheckInTx(tx, ctx, row.id); if (!att.ok) return { ok: false, reason: att.reason }; } // HR H3.2 ◂ ข้อมูลเวลาเปลี่ยนหลังคำนวณ ⇒ ไม่อนุมัติ (stale)
      if (opts.expect?.landsIn !== undefined && opts.expect.landsIn !== (moveTo ?? row.periodKey)) return { ok: false, reason: ADJ_CHANGED }; // HRAPI-8 ▸ งวดที่จะเข้าต่างจากที่คนเห็น ◂
      if (opts.dryRun) return moveTo ? { ok: true, movedFrom: row.periodKey, movedTo: moveTo } : { ok: true }; // HRAPI-8 ◂
      const claim = await tx.hrPayAdjustment.updateMany({
        where: { ...scope, id, status: "PENDING", runId: null, periodKey: row.periodKey, ...(opts.expect ? { amountSatang: opts.expect.amountSatang } : {}) /* HRAPI-8 ◂ */ },
        data: { status, decidedById: decider.userId ?? null, decidedAt: new Date(), ...(moveTo ? { periodKey: moveTo } : {}) },
      });
      if (claim.count === 0) return { ok: false, reason: "รายการนี้ตัดสินไปแล้ว" };
      // รีวิวเงิน note (c): ผู้เรียก (payroll-actions) ลง audit การย้ายงวด from → to จาก movedFrom/movedTo
      return moveTo ? { ok: true, reason: `งวด ${row.periodKey} มีรอบจ่ายแล้ว — อนุมัติและย้ายรายการไปงวด ${moveTo}`, movedFrom: row.periodKey, movedTo: moveTo } : { ok: true };
    }, { maxWait: 20_000, timeout: 60_000 });
  }
  if (opts.dryRun) return { ok: true }; // HRAPI-8 ◂
  const claim = await tenantDb(ctx).hrPayAdjustment.updateMany({
    where: { id, status: "PENDING", runId: null, ...(opts.expect ? { periodKey: opts.expect.periodKey, amountSatang: opts.expect.amountSatang } : {}) /* HRAPI-8 ◂ */ },
    data: { status, decidedById: decider.userId ?? null, decidedAt: new Date() },
  });
  if (claim.count === 0) return { ok: false, reason: "รายการนี้ตัดสินไปแล้ว" };
  return { ok: true };
}

// POS P3.5 ▸ fix2 N1 (มติผู้คุม CD-P35c · บล็อกของ HR ที่เลน POS เขียน): "รายการของระบบ" = ยื่นโดยระบบ ไม่มีผู้ใช้ (requestedById null) ·
//   ไม่ผูกคอมมิชชัน CRM · ชนิด COMMISSION/DEDUCTION — วันนี้คือค่าคอมฯ ขายหน้าร้านของ POS (`syncStaffCommissionToPayroll`) · ใช้จนกว่า H1.3 มี sourceType ·
//   ได้กติกาเดียวกับคอมมิชชัน CRM (C3.3-fix H5): อนุมัติหลังงวดมีรอบแล้ว = ย้ายไปงวดถัดไปที่ว่างในคำสั่งเดียวกัน · ตัวกวาดย้ายรายการที่ค้างในงวดที่มีรอบ ◂
const SYSTEM_ADJUST_KINDS: ReadonlySet<string> = new Set(["COMMISSION", "DEDUCTION"]);
/** POS P3.5 ▸ fix3 N10: หัวข้อความที่รอบส่งของ POS เขียนเสมอ — รายการที่ HR ยื่นเองไม่โดนกติกานี้ (จนกว่า H1.3 sourceType) ◂ */
export const POS_STAFF_COMMISSION_NOTE_PREFIX = "ค่าคอมฯ ขายหน้าร้าน (POS)";
function isSystemAdjustment(row: { crmCommissionId: string | null; requestedById: string | null; kind: string; note?: string | null }): boolean {
  return !row.crmCommissionId && !row.requestedById && SYSTEM_ADJUST_KINDS.has(String(row.kind)) && typeof row.note === "string" && row.note.startsWith(POS_STAFF_COMMISSION_NOTE_PREFIX); // POS P3.5 ▸ fix3 N10 ◂
}
/**
 * POS P3.5 ▸ fix2 N1: ย้ายรายการของระบบที่ "ค้าง" (PENDING/APPROVED · ไม่เข้ารอบ · งวดมีรอบแล้ว) ไปงวดแรกถัดไปที่ยังไม่มีรอบ — ทุกระบบ HR ของร้าน ·
 * guard คำสั่งเดียว (id · runId IS NULL · สถานะ · งวดเดิม) ⇒ ยิงซ้อนได้ผลเดียว · คืนจำนวนที่ย้าย ◂
 */
export async function rehomeStrandedSystemAdjustments(tenantId: string, limit = 100): Promise<number> {
  if (!tenantId) return 0;
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "HR" }, select: { id: true }, take: 50 });
  let moved = 0;
  for (const sys of systems) {
    const db = tenantDb({ tenantId, systemId: sys.id });
    const runs = new Set((await db.hrPayrollRun.findMany({ where: { systemId: sys.id, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey)); // HR SYNC ▸ รอบที่กลับรายการแล้ว (REVERSED · H0.6) ไม่นับว่างวดมีรอบ — ไม่งั้นค่าคอมฯ POS ของงวดที่เปิดใหม่ถูกย้ายไปเดือนถัดไป ◂
    if (runs.size === 0) continue;
    const rows = await db.hrPayAdjustment.findMany({
      where: { systemId: sys.id, runId: null, crmCommissionId: null, requestedById: null, kind: { in: ["COMMISSION", "DEDUCTION"] }, note: { startsWith: POS_STAFF_COMMISSION_NOTE_PREFIX } /* POS P3.5 ▸ fix3 N10 ◂ */, status: { in: ["PENDING", "APPROVED"] }, periodKey: { in: [...runs] } },
      select: { id: true, periodKey: true, status: true },
      orderBy: { id: "asc" },
      take: Math.max(1, limit - moved),
    });
    for (const r of rows) {
      const to = nextRunlessPeriod(r.periodKey, runs);
      if (!to) continue;
      const n = await db.hrPayAdjustment.updateMany({ where: { id: r.id, runId: null, status: r.status, periodKey: r.periodKey, crmCommissionId: null, requestedById: null, note: { startsWith: POS_STAFF_COMMISSION_NOTE_PREFIX } }, data: { periodKey: to } });
      moved += n.count;
    }
    if (moved >= limit) break;
  }
  return moved;
}
// ◂ POS P3.5 fix2 N1

/** CRM C3.3-fix H5 ▸ เดือนแรก > `periodKey` ที่ยังไม่มีรอบจ่าย (ค้นไม่เกิน 240 เดือน) · ไม่พบ = null */
function nextRunlessPeriod(periodKey: string, runs: Set<string>): string | null {
  const m = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (!m) return null;
  let y = Number(m[1]);
  let mo = Number(m[2]);
  for (let i = 0; i < 240; i += 1) {
    mo += 1;
    if (mo > 12) { mo = 1; y += 1; }
    const k = `${y}-${String(mo).padStart(2, "0")}`;
    if (!runs.has(k)) return k;
  }
  return null;
}

// HF-HR-0 ▸ รอบ 5c (F1): `actor` = ผู้ใช้ที่กดลบ (หน้าเงินเดือน — สิทธิ์ hr.payadjust.approve เดียวกับอนุมัติ ตรวจที่ action) ·
//   ไม่ส่ง = ทางระบบ (hr facade / CRM — ไม่มีผู้ใช้) ทำงานเหมือนเดิม · ผู้ใช้ที่ไม่ใช่เจ้าของร้าน ลบรายการของแถวพนักงานที่ผูกกับบัญชีตัวเองไม่ได้
//   (ยกเว้นผู้ยื่นยกเลิกคำขอเพิ่มเงินที่ยังรอของตัวเอง) · ไม่รู้ตัวผู้ใช้ = ตรวจไม่ได้ ⇒ ไม่ลบ · ลบด้วยเงื่อนไขสถานะที่อ่านมา + ประวัติทุกครั้ง ◂
// H0.2 ▸ CR-H0.2-1 (OQ-1): รายการที่ผูกกับรอบ **ร่าง** (DRAFT · ยังไม่มี JV) ลบได้จากหน้าเงินเดือน (มีผู้ใช้) — ลบ + คำนวณรอบร่างใหม่
//   ใน tx เดียว ใต้ล็อกงวดของรอบ (cancelBoundDraftAdjustment) ⇒ ยอดรวม = Σ รายการ · ลายนิ้วมือเปลี่ยน · NEGATIVE_NET หายเมื่อไม่ติดลบแล้ว ·
//   ผูกกับรอบที่อนุมัติ/จ่าย/กลับรายการแล้ว = ปฏิเสธ (ข้อความใหม่ — เดิมบอกให้ "กลับรายการ" แม้เป็นร่าง ซึ่งทำไม่ได้) ·
//   ทางระบบ (ไม่ส่ง actor — hr facade / CRM) ยังลบได้เฉพาะรายการที่ไม่เข้ารอบ ตามสัญญาของ facade (ไม่มีผู้ใช้ให้ลงประวัติการคำนวณใหม่) ◂
const CANCEL_BOUND_APPROVED = "รายการนี้อยู่ในรอบจ่ายที่อนุมัติแล้ว ลบไม่ได้ (ใช้กลับรายการรอบจ่ายแทน)";
const CANCEL_BOUND_DRAFT_SYSTEM = "รายการนี้อยู่ในรอบจ่ายร่าง — ลบได้จากหน้าเงินเดือนเท่านั้น (ระบบจะคำนวณรอบร่างใหม่ให้)";
// H0.2 ▸ CR-H0.2-3: รายการที่มาจาก CRM (คอมมิชชัน/หักคืน · มี crmCommissionId) ลบจาก HR ไม่ได้ทุกกรณี (ยังไม่เข้ารอบ · ผูกรอบร่าง · อื่น ๆ)
//   ทั้งทางมี actor และไม่มี actor — ไม่ลบอะไร · CrmCommission.hrPayAdjustmentId คงเดิม · ไม่ลง audit (ไม่มีอะไรเปลี่ยน) ·
//   ทางถอน/ย้ายงวดของ CRM = withdrawCommissionAdjustment / moveCommissionAdjustmentPeriod (ไม่ผ่านฟังก์ชันนี้) ◂
const CANCEL_FROM_CRM = "รายการนี้มาจาก CRM — ถอนหรือแก้ที่ CRM แล้วระบบจะถอนออกจากรอบจ่ายให้เอง";
export async function cancelAdjustment(ctx: Ctx, id: string, actor?: { userId?: string | null; isOwner: boolean }, opts: AdjustOpts = {} /* HRAPI-8 ◂ */): Promise<{ ok: boolean; reason?: string }> {
  const row = await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id } });
  if (!row) return { ok: false, reason: "ไม่พบรายการ" };
  if (row.crmCommissionId != null) return { ok: false, reason: CANCEL_FROM_CRM };
  { const stockLock = await stockChargeAdjustmentLock(ctx, row.id); if (stockLock) return { ok: false, reason: stockLock }; } // HR H4.6 ▸ รายการหักค่าของที่บันทึกค้างคืน/คืนแล้ว ลบที่หน้าเงินเดือนไม่ได้ ◂
  if (row.sourceType === "OT_REQUEST") return { ok: false, reason: OT_TEXT.otRow }; // HR H2.9 ▸ r2.3 รายการจากคำขอ OT (จ่าย/ส่วนต่าง/กลับ) แก้ที่คำขอ OT เท่านั้น ◂
  if (isAttRow(row)) return { ok: false, reason: ATT_TEXT.attRow }; // HR H3.2 ◂ รายการจากกฎหักสาย/ขาด (LATE_RULE · ABSENT_RULE) ลบไม่ได้ — ปฏิเสธ หรือแก้เวลาแล้วคำนวณใหม่
  let boundDraft: { id: string; periodKey: string } | null = null;
  if (row.runId) {
    const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: row.runId, systemId: ctx.systemId }, select: { id: true, periodKey: true, status: true, journalEntryId: true } });
    if (!run || run.status !== "DRAFT" || run.journalEntryId) return { ok: false, reason: CANCEL_BOUND_APPROVED };
    if (!actor) return { ok: false, reason: CANCEL_BOUND_DRAFT_SYSTEM };
    boundDraft = { id: run.id, periodKey: run.periodKey };
  }
  const uid = typeof actor?.userId === "string" ? actor.userId.trim() : "";
  if (actor && !actor.isOwner) {
    if (!uid) return { ok: false, reason: "ระบบไม่ทราบผู้ลบรายการนี้ จึงยังลบไม่ได้ — กรุณาลบในหน้าเงินเดือน" };
    const subject = await tenantDb(ctx).hrEmployee.findFirst({ where: { id: row.employeeId }, select: { linkedUserId: true } });
    const ownPendingAdd = row.status === "PENDING" && row.requestedById === uid && isAddKind(row.kind);
    if (subject?.linkedUserId === uid && !ownPendingAdd) return { ok: false, reason: "ลบรายการของตัวเองไม่ได้ — ให้ผู้อนุมัติคนอื่นหรือเจ้าของร้านดำเนินการ" };
  }
  if (!adjustSeen(row, opts.expect)) return { ok: false, reason: ADJ_CHANGED }; // HRAPI-8 ▸ แถวที่อ่านนี้ถูกตรวจซ้ำในคำสั่งลบ (สถานะ + รอบ · ยอดไม่มีทางแก้ในที่เดิม) ◂
  if (opts.dryRun) return { ok: true }; // HRAPI-8 ◂
  if (boundDraft) return cancelBoundDraftAdjustment(ctx, row, boundDraft, { userId: uid || null, isOwner: !!actor?.isOwner });
  const del = row.kind === "DEDUCTION" ? await money2DeleteClaim(ctx, id, row.status, actor ? uid || null : null) : await tenantDb(ctx).hrPayAdjustment.deleteMany({ where: { id, runId: null, status: row.status } }); // HR MONEY-2 ▸ R1: ลบรายการหัก = การคืนเงิน (refund:<id>) ที่ยังไม่เข้ารอบถูกยกเลิกใน tx เดียวกัน (CLAIM_CANCELLED) ◂
  if (del.count === 0) return { ok: false, reason: "รายการนี้เปลี่ยนไปแล้ว กรุณาเปิดดูใหม่" };
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: actor ? "USER" : "SYSTEM",
    actorId: actor ? uid || null : null,
    action: "hr.payadjust.delete",
    targetType: "HrPayAdjustment",
    targetId: id,
    before: { employeeId: row.employeeId, kind: row.kind, amountSatang: row.amountSatang, status: row.status, periodKey: row.periodKey, requestedById: row.requestedById, decidedById: row.decidedById },
  });
  return { ok: true };
}

// HR H1.1 ▸ scope (ไม่บังคับ) = ขอบเขตสาขาของผู้ดู — เฉพาะรายการของพนักงานในสาขา (วันนี้) · ไม่ส่ง = ทุกแถว ◂
export async function listAdjustments(ctx: Ctx, periodKey?: string, take = 200, scope?: HrScope) {
  // HR PRIV-2 ▸ R1(c)/(d): รายการเพิ่ม/หัก = เงิน ⇒ ขอบเขตค่าจ้าง (สาขาประจำ · ยืมตัวไม่นับ) — ผู้เรียกมีแค่หน้าเงินเดือน + กล่องคำขอ (ชนิด ADJUSTMENT = ผู้ดูเงินเดือน) ◂
  const emps = await payScopeEmployeeIds(ctx, scope); // HR PRIV-2 ◂
  if (emps && emps.length === 0) return [];
  // HR H2.11 ▸ กล่องคำขอรวม: scope ที่มี pendingUnbound = เฉพาะรายการรออนุมัติที่ยังไม่ผูกรอบ ไม่รวมแถวจากคำขอ OT (ตัดสินที่คำขอ OT) · ใหม่สุดก่อน ไม่เกิน take ◂
  if ((scope as { pendingUnbound?: unknown } | undefined)?.pendingUnbound === true)
    return tenantDb(ctx).hrPayAdjustment.findMany({ where: { systemId: ctx.systemId, status: "PENDING", runId: null, OR: [{ sourceType: null }, { sourceType: { not: "OT_REQUEST" } }], ...(periodKey ? { periodKey } : {}), ...(emps ? { employeeId: { in: emps } } : {}) }, orderBy: [{ createdAt: "desc" }], take });
  return tenantDb(ctx).hrPayAdjustment.findMany({
    where: { systemId: ctx.systemId, ...(periodKey ? { periodKey } : {}), ...(emps ? { employeeId: { in: emps } } : {}) },
    orderBy: [{ createdAt: "desc" }],
    take,
  });
}

// HR HF-SSO ▸ กฎของรอบรุ่น 1: งวดค่าจ้าง (ตัดสินเพดานประกันสังคม · T-HR-08) + ปีภาษี = ปี ค.ศ. ตามปฏิทินกรุงเทพของวันจ่าย (เพดานลดหย่อน) ·
//   ไม่มีค่าสำรองเป็น "วันนี้" หรือค่าคงที่เดิม · รอบที่สร้าง/คำนวณใหม่หลังแก้ = stepsJson.ssoLaw {periodKey, maxBaseSatang, rateBp} (ไม่มี = รอบก่อนแก้) ◂
type RunLawV1 = { periodKey: string; taxYear: number };
function runLawV1(periodKey: string, payDate: Date): RunLawV1 {
  ssoLawForPeriod(periodKey); // งวดผิดรูป = throw ก่อนคิดอะไร
  return { periodKey, taxYear: Number(bkkParts(payDate).dateStr.slice(0, 4)) };
}
function ssoLawMarker(periodKey: string): { periodKey: string; maxBaseSatang: number; rateBp: number } {
  const l = ssoLawForPeriod(periodKey);
  return { periodKey, maxBaseSatang: l.maxBaseSatang, rateBp: l.rateBp };
}
/** แถวที่เก็บไว้ยังตรงกับกฎของงวด/ปีภาษีนี้ไหม (คิดจาก snapshot ของแถว: เงินเดือน · สิทธิ์ ปกส. · ค่าลดหย่อน) — แถวที่ไม่มีเงินเดือนใน snapshot ตรวจไม่ได้ = ข้าม */
function storedRowMatchesLaw(it: { ssoBaseSatang: number; ssoEmployeeSatang: number; ssoEmployerSatang: number; whtSatang: number; snapshotJson: Prisma.JsonValue }, law: RunLawV1): boolean {
  const snap = (it.snapshotJson && typeof it.snapshotJson === "object" && !Array.isArray(it.snapshotJson) ? it.snapshotJson : {}) as Record<string, unknown>;
  const base = snap.baseSalarySatang;
  if (typeof base !== "number" || !Number.isSafeInteger(base)) return true;
  const sso = snap.ssoEligible === false ? { baseSatang: 0, employeeSatang: 0, employerSatang: 0 } : ssoContributionForPeriod(base, law.periodKey);
  const d = (snap.deductions ?? {}) as { spouse?: boolean; children?: number };
  const wht = monthlyWhtForTaxYear({ monthlySalarySatang: base, ssoEmployeeYearSatang: sso.employeeSatang * 12, deductions: { spouse: !!d.spouse, children: Math.max(0, d.children ?? 0) } }, law.taxYear);
  return it.ssoBaseSatang === sso.baseSatang && it.ssoEmployeeSatang === sso.employeeSatang && it.ssoEmployerSatang === sso.employerSatang && it.whtSatang === wht;
}
// ◂ HR HF-SSO

// ── คำนวณ 1 พนักงาน (pure ต่อยอดจาก rules) ──
function computeItem(profile: {
  employeeId: string;
  baseSalarySatang: number;
  ssoEligible: boolean;
  personalDeductionJson: Prisma.JsonValue;
  addSatang?: number;
  deductSatang?: number;
  adjustDetail?: { kind: string; amountSatang: number; note: string | null }[];
}, law: RunLawV1): { // HR HF-SSO ▸ + กฎของรอบ (งวด · ปีภาษี) ◂
  employeeId: string;
  grossSatang: number;
  ssoBaseSatang: number;
  ssoEmployeeSatang: number;
  ssoEmployerSatang: number;
  whtSatang: number;
  netSatang: number;
  addSatang: number;
  deductSatang: number;
  snapshot: Record<string, unknown>;
} {
  // 🔴 ฐาน ปสส./ภงด.1 = เงินเดือนประจำ (ไม่รวมรายการผันแปร) — ดูเหตุผลใน payroll-rules.payableGrossSatang
  const addSatang = Math.max(0, Math.round(profile.addSatang ?? 0));
  const deductSatang = Math.max(0, Math.round(profile.deductSatang ?? 0));
  const base = profile.baseSalarySatang;
  const gross = payableGrossSatang({ baseSalarySatang: base, addSatang, deductSatang });
  const sso = profile.ssoEligible
    ? ssoContributionForPeriod(base, law.periodKey) // HR HF-SSO ▸ เพดานตามงวดค่าจ้าง ◂
    : { baseSatang: 0, employeeSatang: 0, employerSatang: 0 };

  const d = (profile.personalDeductionJson ?? {}) as { spouse?: boolean; children?: number };
  const deductions: WhtDeductions = { spouse: !!d.spouse, children: Math.max(0, d.children ?? 0) };

  const ssoEmployeeYearSatang = sso.employeeSatang * 12;
  const wht = monthlyWhtForTaxYear({ monthlySalarySatang: base, ssoEmployeeYearSatang, deductions }, law.taxYear); // HR HF-SSO ▸ เพดานลดหย่อนตามปีภาษี ◂
  const net = gross - sso.employeeSatang - wht;

  return {
    employeeId: profile.employeeId,
    grossSatang: gross,
    ssoBaseSatang: sso.baseSatang,
    ssoEmployeeSatang: sso.employeeSatang,
    ssoEmployerSatang: sso.employerSatang,
    whtSatang: wht,
    netSatang: net,
    addSatang,
    deductSatang,
    snapshot: {
      baseSalarySatang: base,
      addSatang,
      deductSatang,
      adjustments: profile.adjustDetail ?? [],
      ssoEligible: profile.ssoEligible,
      ssoEmployeeYearSatang,
      deductions,
      computedAt: new Date().toISOString(),
    },
  };
}

// H0.1 ▸ R1: ส่วน "สร้างแถว" ของรอบจ่าย แยกออกจาก createPayrollRun เพื่อให้ recomputeDraftRun ใช้สูตรเดียวกันทุกตัวอักษร
//   (โปรไฟล์ → รายการ APPROVED ที่ยังไม่เข้ารอบของงวด ล็อก `FOR UPDATE` → เฉพาะพนักงานที่มีโปรไฟล์ → computeItem ต่อคน → ยอดรวม)
//   🔴 ผู้เรียกต้องถือล็อกงวด (advisory `hr:payroll:run:<systemId>:<periodKey>`) และส่ง tx ของตัวเองเข้ามา — ทุกคำสั่งใช้ tx นี้
//   ไม่มีโปรไฟล์เลย = คืน items ว่าง (ไม่ล็อกรายการ) ⇒ ผู้เรียกตัดสินข้อความเอง · การเช็กงวดซ้ำอยู่ใน createPayrollRun เท่านั้น ◂
type RunItemRow = ReturnType<typeof computeItem>;
type RunTotals = { gross: number; ssoEmployee: number; ssoEmployer: number; wht: number; net: number; add: number; deduct: number };

// ─────────── H0.2 ▸ R1 (D1) ใครอยู่ในรอบจ่ายของงวด · R3 (D6) flag ของแถว ───────────
//   งวด = เดือนตามปฏิทินกรุงเทพของ periodKey (วันแรก…วันสุดท้าย เทียบเป็นสตริง YYYY-MM-DD กับคอลัมน์ @db.Date — ไม่มีเรื่องเขตเวลา) ·
//   อยู่ในรอบเมื่อ (a) ไม่มีวันเริ่ม หรือเริ่ม ≤ วันสุดท้าย · (b) ไม่มีวันสิ้นสุด หรือสิ้นสุด ≥ วันแรก · (c) active หรือมีวันสิ้นสุด
//   (ถูกลบโดยไม่มีวันสิ้นสุด = ไม่รู้ว่าออกเมื่อไร ⇒ ไม่จ่าย + รายงาน — ไม่จ่ายเงียบ ๆ) · เข้า/ออกกลางเดือน = ยอดเต็มเดือนเดิม (ยังไม่คิดสัดส่วน — HQ6)
//   + flag PARTIAL_MONTH · โปรไฟล์ที่ไม่มีแถวพนักงาน = อยู่ในรอบตามเดิม (ไม่เปลี่ยนพฤติกรรมของข้อมูลที่ไม่มีวันที่ให้ตัดสิน) ◂
export type RunExclusionReason = "ENDED_BEFORE" | "STARTS_AFTER" | "REMOVED_NO_END_DATE";
export type RunExclusion = { employeeId: string; name: string; reason: RunExclusionReason };
export type RunFlag = "PARTIAL_MONTH" | "NEGATIVE_NET";

/** วันแรก/วันสุดท้ายของงวด "YYYY-MM" เป็น "YYYY-MM-DD" · งวดผิดรูปแบบ = null */
function periodBounds(periodKey: string): { firstDay: string; lastDay: string } | null {
  if (!PERIOD_RE.test(periodKey)) return null;
  const [y, m] = periodKey.split("-").map(Number) as [number, number];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate(); // วันที่ 0 ของเดือนถัดไป = วันสุดท้ายของเดือนนี้ (ปฏิทินล้วน ไม่ขึ้นกับเขตเวลา)
  return { firstDay: `${periodKey}-01`, lastDay: `${periodKey}-${String(days).padStart(2, "0")}` };
}
const dayOf = (d: Date | null): string | null => (d ? d.toISOString().slice(0, 10) : null); // @db.Date มาเป็นเที่ยงคืน UTC ของวันนั้น

async function periodMembership(
  db: Prisma.TransactionClient,
  ctx: Ctx,
  periodKey: string,
  employeeIds: string[],
): Promise<{ included: Set<string>; partial: Set<string>; exclusions: RunExclusion[] }> {
  const included = new Set<string>();
  const partial = new Set<string>();
  const exclusions: RunExclusion[] = [];
  const b = periodBounds(periodKey);
  if (!b || employeeIds.length === 0) return { included, partial, exclusions };
  const emps = await db.hrEmployee.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id: { in: employeeIds } },
    select: { id: true, name: true, active: true, startDate: true, endDate: true },
  });
  const byId = new Map(emps.map((e) => [e.id, e]));
  for (const id of employeeIds) {
    const e = byId.get(id);
    if (!e) {
      included.add(id);
      continue;
    }
    const start = dayOf(e.startDate);
    const end = dayOf(e.endDate);
    const reason: RunExclusionReason | null =
      end !== null && end < b.firstDay ? "ENDED_BEFORE" : start !== null && start > b.lastDay ? "STARTS_AFTER" : !e.active && end === null ? "REMOVED_NO_END_DATE" : null;
    if (reason) {
      exclusions.push({ employeeId: e.id, name: e.name, reason });
      continue;
    }
    included.add(id);
    if ((start !== null && start > b.firstDay) || (end !== null && end < b.lastDay)) partial.add(id);
  }
  exclusions.sort((x, y) => (x.name < y.name ? -1 : x.name > y.name ? 1 : x.employeeId < y.employeeId ? -1 : 1));
  return { included, partial, exclusions };
}

/** flag ของแถว (snapshot.flags) — ไม่มี flag = ไม่ใส่คีย์ (แถวปกติเหมือนเดิมทุกไบต์) · NEGATIVE_NET = สุทธิติดลบ ⇒ approveRun ไม่อนุมัติ (R3) */
function withRunFlags(item: RunItemRow, partialMonth: boolean): RunItemRow {
  const flags: RunFlag[] = [];
  if (partialMonth) flags.push("PARTIAL_MONTH");
  if (item.netSatang < 0) flags.push("NEGATIVE_NET");
  return flags.length ? { ...item, snapshot: { ...item.snapshot, flags } } : item;
}
// ◂ H0.2

// H0.1 ▸ CR15 (ความเป็นส่วนตัว): รอบที่มีพนักงานเข้ารอบคนเดียว ยอดรวมของรอบ = เงินเดือนของคนนั้น (เห็นได้จากรายการรอบ)
//   ยอมรับได้ เพราะทุกคนที่เห็นรายการรอบจ่ายผ่าน canViewPayroll อยู่แล้ว (OWNER หรือ hr.payroll.read) — ไม่เปลี่ยนพฤติกรรม ◂
async function buildRunRows(
  tx: Prisma.TransactionClient,
  ctx: Ctx,
  periodKey: string,
  payDate: Date, // HR HF-SSO ▸ ปีภาษีของเพดานลดหย่อน ◂
): Promise<{ items: RunItemRow[]; totals: RunTotals; adjustmentIds: string[]; exclusions: RunExclusion[] }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const allProfiles = await tx.hrSalaryProfile.findMany({
    where: scope,
    select: { employeeId: true, baseSalarySatang: true, ssoEligible: true, personalDeductionJson: true },
  });
  if (allProfiles.length === 0)
    return { items: [], totals: { gross: 0, ssoEmployee: 0, ssoEmployer: 0, wht: 0, net: 0, add: 0, deduct: 0 }, adjustmentIds: [], exclusions: [] };
  // H0.2 ▸ R1 (D1): ใครอยู่ในรอบของงวดนี้ — ตัวเดียวกับ runExclusions (periodMembership) ⇒ สร้าง/คำนวณใหม่/หน้าจอ ตรงกันเสมอ ·
  //   คนที่ถูกตัด = ไม่มีแถว และรายการของเขาไม่ถูกผูก (กติกาเดียวกับ H4 ข้างล่าง) · เข้า/ออกกลางเดือน = ยอดเต็มเดือนเดิม + flag PARTIAL_MONTH ◂
  const member = await periodMembership(tx, ctx, periodKey, allProfiles.map((p) => p.employeeId));
  const profiles = allProfiles.filter((p) => member.included.has(p.employeeId));
  if (profiles.length === 0)
    return { items: [], totals: { gross: 0, ssoEmployee: 0, ssoEmployer: 0, wht: 0, net: 0, add: 0, deduct: 0 }, adjustmentIds: [], exclusions: member.exclusions };
  // HR H1.1 ▸ R6: รอบจ่ายคิดเฉพาะรายเดือน — คนในรอบที่โปรไฟล์เป็น DAILY/HOURLY ⇒ ปฏิเสธทั้งรอบ (ไม่คิดเป็นรายเดือนเงียบ ๆ) จนถึง H3.4 ·
  //   อ่าน payType ด้วยคำสั่งแยก (ไม่เพิ่มคอลัมน์ใน allProfiles ⇒ แถว/สแนปช็อตของรายเดือนเท่าเดิมทุกไบต์) ◂
  const nonMonthly = await tx.hrSalaryProfile.findFirst({
    where: { ...scope, employeeId: { in: profiles.map((p) => p.employeeId) }, payType: { not: "MONTHLY" } },
    select: { id: true },
  });
  if (nonMonthly) throw new PayrollInputError(PAY_TYPE_NOT_SUPPORTED_TH);
  // CRM C3.3-fix H4 ▸ เฉพาะรายการของพนักงานที่ "มีแถวในรอบนี้" (มีโปรไฟล์เงินเดือน) — รายการของคนที่ไม่มีโปรไฟล์ไม่ได้ถูกจ่าย
  //   ผูก runId ให้ = ถือว่าจ่ายแล้วทั้งที่ไม่มีใครได้เงิน (และคอมมิชชัน CRM จะกลายเป็น PAID) ⇒ ปล่อยไว้ให้รอบถัดไป/ตัวกวาด ◂
  const paidEmployees = new Set(profiles.map((p) => p.employeeId));

  // รายการเพิ่ม/หักที่ "อนุมัติแล้ว" ของงวดนี้ และยังไม่ถูกดึงเข้ารอบไหน (กันนับซ้ำข้ามงวด) — ล็อกแถว (race fix ของ createPayrollRun)
  const locked = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "HrPayAdjustment"
    WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "periodKey" = ${periodKey}
      AND "status"::text = 'APPROVED' AND "runId" IS NULL
      AND "kind"::text <> 'REFUND' -- HR H3.4 ▸ รุ่น 1 ไม่รู้จัก REFUND (ปล่อยไว้ไม่ผูก = รายการค้าง) ◂
    ORDER BY "id" FOR UPDATE`;
  const lockedIds = locked.map((r) => r.id).filter(Boolean);
  { const held = await attendanceUnbindableInTx(tx, ctx, lockedIds, periodKey); if (held.size) lockedIds.splice(0, lockedIds.length, ...lockedIds.filter((x) => !held.has(x))); } // HR H3.2 ◂ รายการหักสาย/ขาดที่ต้องคำนวณใหม่ ไม่ผูกเข้ารอบ (ค้างไว้ · แถวคง APPROVED)
  const adjustments = lockedIds.length
    ? (await tx.hrPayAdjustment.findMany({
        where: { ...scope, id: { in: lockedIds } },
        select: { id: true, employeeId: true, kind: true, amountSatang: true, note: true },
        orderBy: { id: "asc" },
      })).filter((a) => paidEmployees.has(a.employeeId))
    : [];
  const adjByEmp = new Map<string, typeof adjustments>();
  for (const a of adjustments) adjByEmp.set(a.employeeId, [...(adjByEmp.get(a.employeeId) ?? []), a]);

  const law = runLawV1(periodKey, payDate); // HR HF-SSO ◂
  const items = profiles.map((p) => {
    const rows = adjByEmp.get(p.employeeId) ?? [];
    const { addSatang, deductSatang } = sumAdjustments(rows);
    return withRunFlags(
      computeItem({
        ...p,
        addSatang,
        deductSatang,
        adjustDetail: rows.map((r) => ({ kind: r.kind, amountSatang: r.amountSatang, note: r.note })),
      }, law), // HR HF-SSO ◂
      member.partial.has(p.employeeId),
    );
  });
  const totals = items.reduce(
    (t2, i) => ({
      gross: t2.gross + i.grossSatang,
      ssoEmployee: t2.ssoEmployee + i.ssoEmployeeSatang,
      ssoEmployer: t2.ssoEmployer + i.ssoEmployerSatang,
      wht: t2.wht + i.whtSatang,
      net: t2.net + i.netSatang,
      add: t2.add + i.addSatang,
      deduct: t2.deduct + i.deductSatang,
    }),
    { gross: 0, ssoEmployee: 0, ssoEmployer: 0, wht: 0, net: 0, add: 0, deduct: 0 },
  );
  return { items, totals, adjustmentIds: adjustments.map((a) => a.id), exclusions: member.exclusions };
}

/** คอลัมน์ยอดรวมของรอบ (ชื่อคอลัมน์ HrPayrollRun) จากยอดของ buildRunRows */
function runTotalsData(totals: RunTotals) {
  return {
    totalGrossSatang: totals.gross,
    totalSsoEmployeeSatang: totals.ssoEmployee,
    totalSsoEmployerSatang: totals.ssoEmployer,
    totalWhtSatang: totals.wht,
    totalNetSatang: totals.net,
    totalAddSatang: totals.add,
    totalDeductSatang: totals.deduct,
  };
}

/** ข้อมูลแถว HrPayrollItem 1 คน (ไม่รวม runId) */
function runItemData(scope: { tenantId: string; systemId: string }, i: RunItemRow) {
  return {
    ...scope,
    employeeId: i.employeeId,
    grossSatang: i.grossSatang,
    ssoBaseSatang: i.ssoBaseSatang,
    ssoEmployeeSatang: i.ssoEmployeeSatang,
    ssoEmployerSatang: i.ssoEmployerSatang,
    whtSatang: i.whtSatang,
    netSatang: i.netSatang,
    addSatang: i.addSatang,
    deductSatang: i.deductSatang,
    snapshotJson: i.snapshot as Prisma.InputJsonValue,
  };
}

// H0.2 ▸ R4: ข้อผิดพลาดที่ "ผู้ใช้แก้ได้" ของการสร้างรอบ (งวด/วันที่จ่ายไม่ถูกต้อง · งวดซ้ำ · ไม่มีใครต้องจ่าย) — ข้อความไทยคงที่ที่เขียนในไฟล์นี้
//   ⇒ createPayrollRunAction คืน message นี้ใน { ok:false, reason } ได้ (ไม่ใช่ข้อความดิบของฐานข้อมูล) · ข้อผิดพลาดอื่นยัง throw ตามเดิม ◂
export class PayrollInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayrollInputError";
  }
}
const PERIOD_INVALID_TH = "งวดต้องเป็นปี-เดือน (YYYY-MM) และเดือนอยู่ระหว่าง 01–12";
const PAYDATE_INVALID_TH = "วันที่จ่ายไม่ถูกต้อง — เลือกวันที่จ่ายใหม่";
// H0.2 ▸ CR-H0.2-4 (แก้โดยผู้คุมงาน: ±1 ปี): วันที่จ่ายต้องอยู่ใน [วันแรกของงวด − 365 วัน, วันสุดท้ายของงวด + 365 วัน] —
//   เทียบ "วันที่" ตามปฏิทินไทย (bkkParts) ไม่ใช่เวลา · ขอบทั้งสองข้างรับ ◂
const PAYDATE_WINDOW_TH = "วันที่จ่ายต้องอยู่ภายใน 1 ปีของงวดนี้";
const PAYDATE_WINDOW_DAYS = 365;
const DAY_MS = 86_400_000;
/** ช่วงวันที่จ่ายที่รับของงวด "YYYY-MM" เป็นสตริง YYYY-MM-DD (เทียบแบบสตริงได้) */
function payDateWindow(periodKey: string): { from: string; to: string } {
  const y = Number(periodKey.slice(0, 4));
  const m = Number(periodKey.slice(5, 7));
  const first = Date.UTC(y, m - 1, 1);
  const last = Date.UTC(y, m, 0);
  return { from: new Date(first - PAYDATE_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10), to: new Date(last + PAYDATE_WINDOW_DAYS * DAY_MS).toISOString().slice(0, 10) };
}
const noMembersText = (periodKey: string) => `ไม่มีพนักงานที่ต้องจ่ายในงวด ${periodKey} — ทุกคนที่ตั้งเงินเดือนไว้ออกก่อนงวดหรือเริ่มงานหลังงวด`;

// ── สร้างรอบจ่าย (DRAFT) — คำนวณทุกพนักงานที่มีโปรไฟล์ ในธุรกรรมเดียว ──
// CRM C3.3-fix (race ถอน ↔ สร้างรอบ · 27 ก.ย.) ▸ ทั้งฟังก์ชันอยู่ใน **ธุรกรรมเดียว**: ล็อกงวด (advisory) → อ่านรายการ APPROVED ที่ยังไม่เข้ารอบ
//   ด้วย `SELECT … FOR UPDATE` → คำนวณ → สร้างรอบ → ผูก runId ด้วย UPDATE เดียวที่ guard `runId IS NULL AND status = APPROVED` (ต้องผูกได้ครบ
//   ทุกแถวที่ล็อกไว้ ไม่งั้นย้อนทั้งรอบ) ⇒ ใครถึงแถวก่อนชนะ: ถอน/ย้ายงวดของ CRM ที่มาก่อน = แถวหายหรือไม่ตรงเงื่อนไข ⇒ ไม่ถูกนับเข้ารอบ ·
//   สร้างรอบที่มาก่อน = ถอน/ย้ายของ CRM รอล็อกแล้วเห็น runId ⇒ ไม่ถอน (กลายเป็น DEDUCTION) · เดิมอ่าน → สร้างรอบ → ผูก เป็นคนละคำสั่ง
//   ⇒ รายการที่ถูกถอนตรงกลางยังอยู่ในยอดของรอบ แต่ไม่มีใครหักคืน (จ่ายเกิน — probe `.qc-shots/c33fix/probe-race-before-slow.log`) ◂
export async function createPayrollRun(
  ctx: Ctx,
  input: { periodKey: string; payDate: Date },
): Promise<{ id: string }> {
  // H0.2 ▸ R4 (D12): งวด "YYYY-MM" เดือน 01–12 และวันที่จ่ายที่เป็นวันจริง — ตรวจก่อนเปิด tx (ไม่มีแถวใดถูกเขียน) · ข้อความไทยคงที่ ◂
  const periodKey = typeof input.periodKey === "string" ? input.periodKey.trim() : "";
  if (!PERIOD_RE.test(periodKey)) throw new PayrollInputError(PERIOD_INVALID_TH);
  if (!(input.payDate instanceof Date) || !Number.isFinite(input.payDate.getTime())) throw new PayrollInputError(PAYDATE_INVALID_TH);
  {
    const day = bkkParts(input.payDate).dateStr;
    const win = payDateWindow(periodKey);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < win.from || day > win.to) throw new PayrollInputError(PAYDATE_WINDOW_TH);
  }
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  return tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    await attendancePreLockInTx(tx, ctx, periodKey, null); // HR H3.2 ◂ fix r1 R4: ล็อกงวดงาน (< งวดนี้) ของรายการหักสาย/ขาดก่อน เรียงน้อย → มาก
    // สองการสร้างรอบของงวดเดียวกันต่อคิวกัน (partial unique (systemId, periodKey) ของรอบที่ยังไม่ REVERSED เป็นด่านสุดท้าย — H0.6 · ล็อกนี้ทำให้ได้ข้อความไทยแทน error ของฐาน)
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`hr:payroll:run:${ctx.systemId}:${periodKey}`}, 0))`;
    if ((await payrollEngineIn(tx, ctx)).engineVersion === 2) throw new PayrollInputError(RUN2_TEXT.engineV2); // HR H3.4 ▸ R3: ร้านรุ่น 2 สร้างรอบรุ่น 1 ไม่ได้ ◂
    // HR H0.6 ▸ R3 (D2b): รอบที่กลับรายการแล้ว (REVERSED) ไม่นับเป็นรอบซ้ำ ⇒ งวดที่กลับรายการแล้วสร้างรอบใหม่ได้ (ข้อความเดิมทุกตัวอักษร) ◂
    const dup = await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey, ...liveRunWhere() }, select: { id: true } });
    if (dup) throw new PayrollInputError(`มีรอบจ่ายงวด ${periodKey} อยู่แล้ว — ลบหรือเลือกงวดอื่น`);
    // HR H0.6 r3 ▸ R3.2 (ล่า F2): รอบ REVERSED ของงวดนี้ที่ยังผูกรายการเพิ่ม/หักอยู่ (ข้อมูลก่อน H0.6 — reverseRun เดิมไม่ปลด) ⇒ ห้ามสร้าง
    //   ไม่งั้นรอบใหม่ข้ามรายการเหล่านั้นเงียบ ๆ (buildRunRows ดึงเฉพาะ runId IS NULL) · ตรวจใต้ล็อกงวด ก่อนเขียนอะไร · ข้อความคงที่ (ไม่มี id/ชื่อ/ยอด) ◂
    const legacy = await tx.$queryRaw<{ n: number }[]>`
      SELECT 1 AS "n" FROM "HrPayAdjustment" a JOIN "HrPayrollRun" r ON r."id" = a."runId"
      WHERE r."tenantId" = ${ctx.tenantId} AND r."systemId" = ${ctx.systemId} AND r."periodKey" = ${periodKey} AND r."status" = 'REVERSED'::"PayrollRunStatus"
        AND a."tenantId" = ${ctx.tenantId} AND a."systemId" = ${ctx.systemId}
      LIMIT 1`;
    if (legacy.length > 0) throw new PayrollInputError(LEGACY_REVERSED_BOUND_TH);

    // H0.1 ▸ R1: แถว + ยอดรวม + รายการที่ล็อกไว้ มาจาก buildRunRows (ตัวเดียวกับ recomputeDraftRun) — ผลลัพธ์เท่าเดิมทุกไบต์ ◂
    const { items, totals, adjustmentIds, exclusions } = await buildRunRows(tx, ctx, periodKey, input.payDate); // HR HF-SSO ▸ + วันจ่าย (ปีภาษี) ◂
    if (items.length === 0)
      throw new PayrollInputError(exclusions.length > 0 ? noMembersText(periodKey) : "ยังไม่มีโปรไฟล์เงินเดือน — ตั้งเงินเดือนพนักงานก่อนสร้างรอบจ่าย");
    if (ytdOverlap(await ytdOpeningsInTx(tx, ctx, bkkParts(input.payDate).dateStr, items.map((i) => i.employeeId)), bkkParts(input.payDate).dateStr)) throw new PayrollInputError(OPENING_TEXT.OPENING_OVERLAP); // HR H3.4-YTD ▸ R5c (Q5): งวด → hr:ytd · ยอดยกมาที่ถึงวันจ่ายนี้ = นับซ้ำใน 50 ทวิ ⇒ ไม่สร้าง ◂
    if (money2OverV1(items, totals)) throw new PayrollInputError(MONEY2_TEXT.runLimit); // HR MONEY-2 ▸ R4: ยอดเกิน int4 ⇒ ปฏิเสธก่อนเขียน (ข้อความคงที่) ◂

    const run = await tx.hrPayrollRun.create({
      data: {
        ...scope,
        periodKey,
        payDate: input.payDate,
        status: "DRAFT",
        ...runTotalsData(totals),
        stepsJson: { ssoLaw: ssoLawMarker(periodKey) }, // HR HF-SSO ▸ รอบหลังแก้ ◂
        items: { create: items.map((i) => runItemData(scope, i)) },
      },
      select: { id: true },
    });
    // ผูกรายการที่ถูกดึงเข้ารอบนี้ → งวดหน้าไม่นับซ้ำ และลบไม่ได้แล้ว — UPDATE เดียว guard runId IS NULL + APPROVED · ต้องครบทุกแถว
    if (adjustmentIds.length > 0) {
      const bound = await tx.hrPayAdjustment.updateMany({
        where: { ...scope, id: { in: adjustmentIds }, runId: null, status: "APPROVED" },
        data: { runId: run.id },
      });
      if (bound.count !== adjustmentIds.length) throw new Error(`รายการปรับเงินของงวด ${periodKey} ถูกเปลี่ยนระหว่างสร้างรอบ — ลองสร้างรอบใหม่อีกครั้ง`);
    }
    return { id: run.id };
  }, { maxWait: 20_000, timeout: 60_000 });
}

// ─────────── H0.1 ▸ วงจรรอบร่าง (DRAFT): ลบร่าง · คำนวณใหม่ (ใบ H0.1 R2 · R3 · R5) ───────────
// เดิมไม่มีทางลบ/คำนวณรอบร่างใหม่เลย ⇒ ร่างที่ผิด 1 รอบ = งวดนั้นติดตาย (unique systemId+periodKey)
// กติกาทั้งคู่: ล็อกงวดด้วยคีย์ advisory เดียวกับ createPayrollRun → อ่านรอบใหม่ใต้ `FOR UPDATE` → ต้องยังเป็น DRAFT และไม่มี JV
//   → เขียนทุกคำสั่งด้วย tx เดียว (ห้ามเปิด connection ที่สองใต้ล็อก) → guard updateMany/deleteMany + เช็ก count
//   ⇒ ลบ ∥ สร้าง (งวดเดียวกัน) · คำนวณใหม่ ∥ คำนวณใหม่ ต่อคิวที่ล็อกงวด · ลบ/คำนวณใหม่ ∥ อนุมัติ ต่อคิวที่ล็อกแถวรอบ
//   คำปฏิเสธ = คืนค่า { ok:false, reason } ภาษาไทย (ไม่ throw) · ผู้ทำ (actor) ลงประวัติ AuditLog หลัง commit
export type PayrollActor = { userId: string | null; isOwner: boolean };

const RUN_NOT_FOUND = "ไม่พบรอบจ่าย";
const RUN_CHANGED = "รอบนี้เปลี่ยนไปแล้ว กรุณาเปิดดูใหม่";
const DELETE_ONLY_DRAFT = "ลบได้เฉพาะรอบที่ยังเป็นร่าง";
const RECOMPUTE_ONLY_DRAFT = "คำนวณใหม่ได้เฉพาะรอบที่ยังเป็นร่าง";
// รอบร่างที่มี journalEntryId ค้าง (ลงบัญชีแล้วแต่สถานะถูกคืนเป็นร่าง) — ลบ/คำนวณใหม่ = ยอดในบัญชีไม่ตรงกับรอบ ⇒ ไม่ทำ
const DRAFT_HAS_JV = "รอบนี้มีรายการบัญชีผูกอยู่แล้ว จึงแก้ร่างไม่ได้ — ให้ผู้ดูแลบัญชีตรวจสอบรายการบัญชีของงวดนี้ก่อน";
const RECOMPUTE_NO_PROFILE = "ยังไม่มีโปรไฟล์เงินเดือน — ตั้งเงินเดือนพนักงานก่อนคำนวณใหม่";

/** คำปฏิเสธที่เกิดหลังเริ่มเขียนใน tx — throw เพื่อย้อนทั้ง tx แล้วแปลงกลับเป็น { ok:false } ที่ผู้เรียก (ไม่หลุดออกนอกไฟล์นี้) */
class RunRefusal extends Error {}

type LockedRun = {
  id: string;
  periodKey: string;
  status: string;
  journalEntryId: string | null;
  totalGrossSatang: number;
  totalAddSatang: number;
  totalDeductSatang: number;
  totalNetSatang: number;
};

/** ล็อกงวด — คีย์เดียวกับ createPayrollRun ทุกตัวอักษร (สร้าง · ลบ · คำนวณใหม่ ของงวดเดียวกันต่อคิวกัน) */
async function lockRunPeriod(tx: Prisma.TransactionClient, ctx: Ctx, periodKey: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`hr:payroll:run:${ctx.systemId}:${periodKey}`}, 0))`;
}

/** อ่านแถวรอบใหม่ใต้ `FOR UPDATE` (ผูก tenantId + systemId เอง — raw SQL ไม่ผ่านตัวกรองของ tenantDb) */
async function lockRunRow(tx: Prisma.TransactionClient, ctx: Ctx, runId: string): Promise<LockedRun | null> {
  const rows = await tx.$queryRaw<LockedRun[]>`
    SELECT "id", "periodKey", "status"::text AS "status", "journalEntryId",
           "totalGrossSatang", "totalAddSatang", "totalDeductSatang", "totalNetSatang"
    FROM "HrPayrollRun"
    WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
    FOR UPDATE`;
  const r = rows[0];
  return r ? { ...r, totalGrossSatang: Number(r.totalGrossSatang), totalAddSatang: Number(r.totalAddSatang), totalDeductSatang: Number(r.totalDeductSatang), totalNetSatang: Number(r.totalNetSatang) } : null;
}

// H0.1 ▸ CR19: คำปฏิเสธ (อนุมัติ · ลบร่าง · คำนวณใหม่) ลงประวัติพร้อมตัวเลข — `seen` = ตัวเลขที่ผู้กดส่งมา (ไม่มี = null) ·
//   `actual` = ตัวเลขจริงของรอบ อ่านใต้ล็อกแถวรอบใน tx เดียวกับการตัดสิน (ยอดสุทธิ · จำนวนคน · เงินเดือนรวม · ลายนิ้วมือ) ·
//   ผู้ทำ = ผู้ใช้ใน session ที่ action ส่งมา (สคริปต์/ทางเดิมที่ไม่ส่ง actor = actorId null) ◂
type RunActual = { net: number; items: number; gross: number; digest: string };
type RunSeen = { net: number; items: number; gross?: number; digest?: string } | null;
// H0.2 ▸ R3: + NEGATIVE_NET (มีแถวสุทธิติดลบ · `negative` = จำนวนแถว) ◂
type RunRefused = { code: "NOT_DRAFT" | "DRAFT_HAS_JV" | "STALE" | "NEGATIVE_NET" | "RECOMPUTE"; actual: RunActual; negative?: number }; // HR HF-SSO ▸ + RECOMPUTE ◂

async function runActual(tx: Prisma.TransactionClient, ctx: Ctx, cur: LockedRun): Promise<RunActual> {
  const items = await tx.hrPayrollItem.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, runId: cur.id }, select: PAYROLL_DIGEST_SELECT });
  return { net: cur.totalNetSatang, items: items.length, gross: cur.totalGrossSatang, digest: payrollItemsDigest(items) };
}

// HRAPI-7 ▸ (B6) ยอดของรอบที่คนยืนยันเห็น — ลบร่าง · คำนวณใหม่ · จ่าย · กลับรายการ เทียบใต้ล็อกแถวรอบในธุรกรรมเดียวกับการเขียน · ไม่ส่ง = ไม่เทียบ (หน้าจอ/ผู้เรียกเดิมไม่เปลี่ยน)
//   อ่านแถวด้วย SQL ที่ผูกร้าน + ระบบ HR เอง (tx ของการจ่าย/กลับรายการอาจเปิดบนขอบเขตของสมุดบัญชี) · คืนตัวเลขจริงเมื่อไม่ตรง · null = ตรง ◂
export type RunExpect = { status: string; totalNetSatang: number; itemCount: number; itemsDigest: string };
async function runStaleInTx(tx: Prisma.TransactionClient, ctx: Ctx, cur: LockedRun, expect: RunExpect | undefined): Promise<RunActual | null> {
  if (expect === undefined) return null;
  const rows = await tx.$queryRaw<PayrollDigestItem[]>`
    SELECT "employeeId", "grossSatang", "addSatang", "deductSatang", "ssoEmployeeSatang", "ssoEmployerSatang", "whtSatang", "netSatang"
    FROM "HrPayrollItem" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${cur.id}`;
  const actual = { net: cur.totalNetSatang, items: rows.length, gross: cur.totalGrossSatang, digest: payrollItemsDigest(rows) };
  return cur.status === expect.status && actual.net === expect.totalNetSatang && actual.items === expect.itemCount && actual.digest === expect.itemsDigest ? null : actual;
}
const seenOf = (e: RunExpect | undefined): RunSeen => (e ? { net: e.totalNetSatang, items: e.itemCount, digest: e.itemsDigest } : null);
// ◂ HRAPI-7

async function auditRefusal(ctx: Ctx, actor: PayrollActor | undefined, action: string, runId: string, refused: RunRefused, seen: RunSeen): Promise<void> {
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: actor?.userId ?? null,
    action,
    targetType: "HrPayrollRun",
    targetId: runId,
    after: { code: refused.code, seen, actual: refused.actual, ...(refused.negative !== undefined ? { negative: refused.negative } : {}) },
  });
}

/** เวลาไทย รูปแบบ "YYYY-MM-DD HH:mm น." — H0.1 ▸ CR14: ใช้ bkkParts (hr/service.ts) ตัวกลางของ HR ◂ */
function bkkStamp(at: Date): string {
  const { dateStr, minOfDay } = bkkParts(at);
  const hh = String(Math.floor(minOfDay / 60)).padStart(2, "0");
  const mm = String(minOfDay % 60).padStart(2, "0");
  return `${dateStr} ${hh}:${mm} น.`;
}

/**
 * ลบรอบร่าง (ใบ H0.1 R2) — เฉพาะ DRAFT ที่ยังไม่มี JV · รายการเพิ่ม/หักที่ผูกอยู่กลับเป็น "ยังไม่เข้ารอบ" (สถานะคงเดิม) ·
 * ลบแถวพนักงานของรอบ + ตัวรอบ ⇒ สร้างรอบของงวดนี้ใหม่ได้ (และดึงรายการเหล่านั้นกลับเข้ารอบใหม่) · ประวัติ `hr.payroll.delete_draft`
 */
export async function deleteDraftRun(ctx: Ctx, runId: string, actor: PayrollActor, expect?: RunExpect /* HRAPI-7 ◂ */): Promise<{ ok: true } | { ok: false; reason: string }> {
  const id = typeof runId === "string" ? runId.trim() : "";
  if (!id) return { ok: false, reason: RUN_NOT_FOUND };
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  type Before = { periodKey: string; totalAddSatang: number; totalDeductSatang: number; totalNetSatang: number; itemCount: number; adjustmentIds: string[] };
  let res: { ok: true; before: Before } | { ok: false; reason: string; refused?: RunRefused };
  try {
    res = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      const pre = await tx.hrPayrollRun.findFirst({ where: { ...scope, id }, select: { periodKey: true } });
      if (!pre) return { ok: false as const, reason: RUN_NOT_FOUND };
      await lockRunPeriod(tx, ctx, pre.periodKey);
      const cur = await lockRunRow(tx, ctx, id);
      if (!cur || cur.periodKey !== pre.periodKey) return { ok: false as const, reason: RUN_CHANGED };
      if (cur.status !== "DRAFT") return { ok: false as const, reason: DELETE_ONLY_DRAFT, refused: { code: "NOT_DRAFT" as const, actual: await runActual(tx, ctx, cur) } };
      if (cur.journalEntryId) return { ok: false as const, reason: DRAFT_HAS_JV, refused: { code: "DRAFT_HAS_JV" as const, actual: await runActual(tx, ctx, cur) } };
      { const stale = await runStaleInTx(tx, ctx, cur, expect); if (stale) return { ok: false as const, reason: RUN_CHANGED, refused: { code: "STALE" as const, actual: stale } }; } // HRAPI-7 ◂

      const itemCount = await tx.hrPayrollItem.count({ where: { ...scope, runId: id } });
      const bound = await tx.hrPayAdjustment.findMany({ where: { ...scope, runId: id }, select: { id: true }, orderBy: { id: "asc" } });
      // ปลดรายการออกจากรอบ — สถานะ/ชนิด/ยอด/งวด ไม่แตะ (APPROVED ยังเป็น APPROVED · รอบใหม่ของงวดนี้ดึงกลับได้)
      if (bound.length > 0) {
        const un = await tx.hrPayAdjustment.updateMany({ where: { ...scope, runId: id }, data: { runId: null } });
        if (un.count !== bound.length) throw new RunRefusal(RUN_CHANGED);
      }
      await tx.hrPayrollItem.deleteMany({ where: { ...scope, runId: id } });
      const del = await tx.hrPayrollRun.deleteMany({ where: { ...scope, id, status: "DRAFT", journalEntryId: null } });
      if (del.count !== 1) throw new RunRefusal(RUN_CHANGED);
      return {
        ok: true as const,
        before: { periodKey: cur.periodKey, totalAddSatang: cur.totalAddSatang, totalDeductSatang: cur.totalDeductSatang, totalNetSatang: cur.totalNetSatang, itemCount, adjustmentIds: bound.map((b) => b.id) },
      };
    }, { maxWait: 20_000, timeout: 60_000 });
  } catch (e) {
    if (e instanceof RunRefusal) return { ok: false, reason: e.message };
    throw e;
  }
  if (!res.ok) {
    if (res.refused) await auditRefusal(ctx, actor, "hr.payroll.delete_draft.refused", id, res.refused, seenOf(expect)); // CR19
    return { ok: false, reason: res.reason };
  }
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: actor?.userId ?? null,
    action: "hr.payroll.delete_draft",
    targetType: "HrPayrollRun",
    targetId: id,
    before: res.before,
  });
  return { ok: true };
}

type DraftSnap = { totalAddSatang: number; totalDeductSatang: number; totalNetSatang: number; itemCount: number };
/**
 * ตัวในของ "คำนวณใหม่" (ใบ H0.1 R3) — ผู้เรียกถือล็อกงวด + ล็อกแถวรอบ (`cur` อ่านใต้ FOR UPDATE · ต้องเป็น DRAFT ไม่มี JV) ใน tx เดียวกัน:
 * ปลดรายการทั้งหมดของรอบ → ลบแถวพนักงาน → buildRunRows ใหม่ → สร้างแถว → ยอดรวม + note → ผูกรายการกลับ (guard + count) ·
 * คำปฏิเสธ = throw RunRefusal (ย้อนทั้ง tx) · H0.2 ▸ CR-H0.2-1: cancelAdjustment ของรายการในรอบร่างใช้ตัวเดียวกันนี้ ◂
 */
async function rebuildDraftRun(tx: Prisma.TransactionClient, ctx: Ctx, cur: LockedRun, note: string): Promise<{ before: DraftSnap; after: DraftSnap }> {
  if (await isRunV2InTx(tx, ctx, cur.id)) throw new RunRefusal(RUN_CHANGED); // HR H3.4 ▸ fix r1 F2: เครื่องรุ่น 1 ไม่คิดร่างรุ่น 2 เด็ดขาด (ผู้เรียกทุกตัวแยกทางก่อนถึงตรงนี้) ◂
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const id = cur.id;
  const itemCountBefore = await tx.hrPayrollItem.count({ where: { ...scope, runId: id } });
  // ปลดรายการทั้งหมดของรอบ (แถวถูกล็อกด้วย UPDATE นี้จน commit) → buildRunRows เห็นมันเป็น "ยังไม่เข้ารอบ" ใน tx เดียวกัน
  await tx.hrPayAdjustment.updateMany({ where: { ...scope, runId: id }, data: { runId: null } });
  await tx.hrPayrollItem.deleteMany({ where: { ...scope, runId: id } });
  const ssoRun = (await tx.hrPayrollRun.findFirst({ where: { ...scope, id }, select: { payDate: true, stepsJson: true } }))!; // HR HF-SSO ▸ วันจ่าย (ปีภาษี) + stepsJson เดิม ◂
  const { items, totals, adjustmentIds, exclusions } = await buildRunRows(tx, ctx, cur.periodKey, ssoRun.payDate); // HR HF-SSO ◂
  // H0.2 ▸ R1: ทุกคนที่มีโปรไฟล์ถูกตัดออกจากงวดนี้ = ไม่มีแถวให้จ่าย ⇒ ไม่คำนวณใหม่ (บอกเหตุผลจริง ไม่ใช่ "ยังไม่มีโปรไฟล์") ◂
  if (items.length === 0) throw new RunRefusal(exclusions.length > 0 ? noMembersText(cur.periodKey) : RECOMPUTE_NO_PROFILE);
  { const pd = await tx.hrPayrollRun.findFirst({ where: { ...scope, id }, select: { payDate: true } }); const day = bkkParts(pd!.payDate).dateStr; if (ytdOverlap(await ytdOpeningsInTx(tx, ctx, day, items.map((i) => i.employeeId)), day)) throw new RunRefusal(OPENING_TEXT.OPENING_OVERLAP); } // HR H3.4-YTD ▸ R4/R5c: งวด → แถวรอบ → hr:ytd ◂
  if (money2OverV1(items, totals)) throw new RunRefusal(MONEY2_TEXT.runLimit); // HR MONEY-2 ▸ R4: ร่างเดิมไม่ถูกแตะ (ย้อนทั้ง tx) ◂
  await tx.hrPayrollItem.createMany({ data: items.map((i) => ({ ...runItemData(scope, i), runId: id })) });
  const steps0 = ssoRun.stepsJson && typeof ssoRun.stepsJson === "object" && !Array.isArray(ssoRun.stepsJson) ? (ssoRun.stepsJson as Record<string, unknown>) : {}; // HR HF-SSO ◂
  const upd = await tx.hrPayrollRun.updateMany({
    where: { ...scope, id, status: "DRAFT", journalEntryId: null },
    data: { ...runTotalsData(totals), note, stepsJson: { ...steps0, ssoLaw: ssoLawMarker(cur.periodKey) } as Prisma.InputJsonValue }, // HR HF-SSO ▸ รอบหลังแก้ ◂
  });
  if (upd.count !== 1) throw new RunRefusal(RUN_CHANGED);
  if (adjustmentIds.length > 0) {
    const bound = await tx.hrPayAdjustment.updateMany({
      where: { ...scope, id: { in: adjustmentIds }, runId: null, status: "APPROVED" },
      data: { runId: id },
    });
    if (bound.count !== adjustmentIds.length) throw new RunRefusal(RUN_CHANGED);
  }
  return {
    before: { totalAddSatang: cur.totalAddSatang, totalDeductSatang: cur.totalDeductSatang, totalNetSatang: cur.totalNetSatang, itemCount: itemCountBefore },
    after: { totalAddSatang: totals.add, totalDeductSatang: totals.deduct, totalNetSatang: totals.net, itemCount: items.length },
  };
}

/**
 * H0.2 ▸ CR-H0.2-1 (OQ-1): ลบรายการเพิ่ม/หักที่ผูกกับรอบ **ร่าง** แล้วคำนวณรอบร่างนั้นใหม่ — tx เดียว: ล็อกงวดของรอบ (คีย์เดียวกับสร้าง/ลบ/คำนวณใหม่)
 * → อ่านรอบใหม่ใต้ FOR UPDATE ต้องยังเป็น DRAFT ไม่มี JV → ลบแถวด้วย guard (id · runId · สถานะที่อ่านมา · count = 1) → rebuildDraftRun ·
 * ประวัติ `hr.payadjust.delete` (+ runId) และ `hr.payroll.recompute` หลัง commit · ผู้เรียก (cancelAdjustment) ตรวจสิทธิ์ "แถวของตัวเอง" มาแล้ว
 */
async function cancelBoundDraftAdjustment(
  ctx: Ctx,
  row: { id: string; employeeId: string; kind: string; amountSatang: number; status: string; periodKey: string; requestedById: string | null; decidedById: string | null },
  run: { id: string; periodKey: string },
  actor: PayrollActor,
): Promise<{ ok: boolean; reason?: string }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  let res: { note: string; before: DraftSnap; after: DraftSnap };
  try {
    res = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await attendancePreLockInTx(tx, ctx, run.periodKey, run.id); // HR H3.2 ◂ fix r1 R4
      await lockRunPeriod(tx, ctx, run.periodKey);
      const cur = await lockRunRow(tx, ctx, run.id);
      if (!cur || cur.periodKey !== run.periodKey) throw new RunRefusal(RUN_CHANGED);
      if (cur.status !== "DRAFT" || cur.journalEntryId) throw new RunRefusal(CANCEL_BOUND_APPROVED);
      if (await tx.hrPayAdjustment.findFirst({ where: { ...scope, id: row.id, sourceType: "OT_REQUEST" }, select: { id: true } })) throw new RunRefusal(OT_TEXT.otRow); // HR H2.9 ▸ r2.3 ◂
      if (await tx.hrPayAdjustment.findFirst({ where: { ...scope, id: row.id, sourceType: { in: [...ATT_SOURCES] } }, select: { id: true } })) throw new RunRefusal(ATT_TEXT.attRow); // HR H3.2 ◂
      const del = await tx.hrPayAdjustment.deleteMany({ where: { ...scope, id: row.id, runId: run.id, status: row.status as "PENDING" | "APPROVED" | "REJECTED" } });
      if (del.count !== 1) throw new RunRefusal(RUN_CHANGED);
      const note = `คำนวณใหม่ ${bkkStamp(new Date())}`;
      if (await isRunV2InTx(tx, ctx, cur.id)) { try { return { note, ...(await rebuildRunV2InTx(tx, ctx, cur, actor.userId ?? null)) }; } catch (e) { if (e instanceof Run2Refusal) throw new RunRefusal(e.message); throw e; } } // HR H3.4 ▸ fix r1 F2: ร่างรุ่น 2 สร้างซ้ำด้วยเครื่องรุ่น 2 (ผู้ลบเป็นผู้สร้าง) ◂
      const r = await rebuildDraftRun(tx, ctx, cur, note);
      return { note, ...r };
    }, { maxWait: 20_000, timeout: 60_000 });
  } catch (e) {
    if (e instanceof RunRefusal) return { ok: false, reason: e.message };
    throw e;
  }
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: actor.userId,
    action: "hr.payadjust.delete",
    targetType: "HrPayAdjustment",
    targetId: row.id,
    before: { employeeId: row.employeeId, kind: row.kind, amountSatang: row.amountSatang, status: row.status, periodKey: row.periodKey, requestedById: row.requestedById, decidedById: row.decidedById, runId: run.id },
  });
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: actor.userId,
    action: "hr.payroll.recompute",
    targetType: "HrPayrollRun",
    targetId: run.id,
    before: res.before,
    after: { ...res.after, cause: "hr.payadjust.delete", adjustmentId: row.id },
  });
  return { ok: true };
}

/**
 * คำนวณรอบร่างใหม่ (ใบ H0.1 R3) — id รอบ · งวด · วันที่จ่าย คงเดิม (ลิงก์/สลิปยังใช้ได้) · ปลดรายการ → ลบแถวพนักงาน →
 * buildRunRows ใหม่ (เงินเดือนปัจจุบัน · พนักงานที่มีโปรไฟล์ตอนนี้ · รายการ APPROVED ที่ยังไม่เข้ารอบของงวด) → สร้างแถว → ยอดรวมใหม่ →
 * ผูกรายการกลับด้วย guard + เช็ก count · ประวัติ `hr.payroll.recompute` (ยอด + จำนวนคน ก่อน/หลัง)
 */
export async function recomputeDraftRun(ctx: Ctx, runId: string, actor: PayrollActor): Promise<{ ok: true; note: string } | { ok: false; reason: string }> {
  const id = typeof runId === "string" ? runId.trim() : "";
  if (!id) return { ok: false, reason: RUN_NOT_FOUND };
  // eslint-disable-next-line prefer-rest-params -- HR H3.4 ▸ R5: อาร์กิวเมนต์ที่ 4 ({viewer, now}) ของรอบรุ่น 2 — ลายเซ็นเดิมคงทุกไบต์ ◂
  if ((await runEngineVersion(ctx, id)) === 2) return recomputeDraftRunV2(ctx, id, actor, ((arguments as unknown as unknown[])[3] ?? {}) as RecomputeV2Opts); // HR H3.4 ◂
  // eslint-disable-next-line prefer-rest-params -- HRAPI-7 ▸ `expect` ของรอบรุ่น 1 มาทางอาร์กิวเมนต์ที่ 4 เดียวกัน (ลายเซ็นเดิมคงทุกไบต์) ◂
  const expect = (((arguments as unknown as unknown[])[3] ?? {}) as RecomputeV2Opts).expect; // HRAPI-7 ◂
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  type Snap = { totalAddSatang: number; totalDeductSatang: number; totalNetSatang: number; itemCount: number };
  let res: { ok: true; note: string; before: Snap; after: Snap } | { ok: false; reason: string; refused?: RunRefused };
  try {
    res = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      const pre = await tx.hrPayrollRun.findFirst({ where: { ...scope, id }, select: { periodKey: true } });
      if (!pre) return { ok: false as const, reason: RUN_NOT_FOUND };
      await attendancePreLockInTx(tx, ctx, pre.periodKey, id); // HR H3.2 ◂ fix r1 R4
      await lockRunPeriod(tx, ctx, pre.periodKey);
      const cur = await lockRunRow(tx, ctx, id);
      if (!cur || cur.periodKey !== pre.periodKey) return { ok: false as const, reason: RUN_CHANGED };
      if (cur.status !== "DRAFT") return { ok: false as const, reason: RECOMPUTE_ONLY_DRAFT, refused: { code: "NOT_DRAFT" as const, actual: await runActual(tx, ctx, cur) } };
      if (cur.journalEntryId) return { ok: false as const, reason: DRAFT_HAS_JV, refused: { code: "DRAFT_HAS_JV" as const, actual: await runActual(tx, ctx, cur) } };
      { const stale = await runStaleInTx(tx, ctx, cur, expect); if (stale) return { ok: false as const, reason: RUN_CHANGED, refused: { code: "STALE" as const, actual: stale } }; } // HRAPI-7 ◂

      const note = `คำนวณใหม่ ${bkkStamp(new Date())}`;
      const r = await rebuildDraftRun(tx, ctx, cur, note);
      return { ok: true as const, note, before: r.before, after: r.after };
    }, { maxWait: 20_000, timeout: 60_000 });
  } catch (e) {
    if (e instanceof RunRefusal) return { ok: false, reason: e.message };
    if (e instanceof PayrollInputError) return { ok: false, reason: e.message }; // HR H1.1 ▸ R6 รอบที่มี DAILY/HOURLY ◂
    throw e;
  }
  if (!res.ok) {
    if (res.refused) await auditRefusal(ctx, actor, "hr.payroll.recompute.refused", id, res.refused, seenOf(expect)); // CR19
    return { ok: false, reason: res.reason };
  }
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: actor?.userId ?? null,
    action: "hr.payroll.recompute",
    targetType: "HrPayrollRun",
    targetId: id,
    before: res.before,
    after: res.after,
  });
  return { ok: true, note: res.note };
}
const APPROVE_STALE = "ตัวเลขของรอบนี้เปลี่ยนไปแล้ว (มีการคำนวณใหม่) — กรุณาเปิดดูและอนุมัติอีกครั้ง";
const APPROVE_NOT_DRAFT = "รอบนี้อนุมัติหรือจ่ายไปแล้ว";
const APPROVE_DRAFT_HAS_JV = "รอบนี้มีเอกสารบัญชีค้างอยู่ ต้องให้ผู้ดูแลตรวจสอบก่อน"; // H0.1 ▸ CR17 ◂
export const APPROVE_RECOMPUTE = "ต้องคำนวณรอบนี้ใหม่ก่อนอนุมัติ (อัตราประกันสังคมของงวดนี้เปลี่ยน)"; // HR HF-SSO ▸ Q3 ◂
/** H0.1 ▸ CR12: เหตุที่อนุมัติไม่สำเร็จ (ให้ approvePayrollRunAction เลือกข้อความคงที่ — POST_FAILED = ลงบัญชีล้ม รอบกลับเป็นร่าง) ◂
 *  H0.1 ▸ CR17: DRAFT_HAS_JV = ร่างที่มี journalEntryId ค้าง (ลงบัญชีไปแล้วแต่สถานะถูกคืนเป็นร่าง) ⇒ ไม่ลงบัญชีซ้ำ ◂ */
export type ApproveFailCode = "NOT_FOUND" | "NOT_DRAFT" | "STALE" | "POST_FAILED" | "DRAFT_HAS_JV" | "NEGATIVE_NET" | "WORK_ENTRIES" | "RECOMPUTE"; // HR HF-SSO ▸ + RECOMPUTE ◂ // HR H3.1 ▸ + WORK_ENTRIES (รอบรุ่น ≥ 2 ที่ชั่วโมงทำงานยังไม่พร้อม) ◂
// H0.2 ▸ R3 (D6): ข้อความคงที่ (N = จำนวนแถวที่สุทธิติดลบ) — action ส่งต่อถึงจอได้ (ไม่มีข้อความดิบของ error) ◂
export const approveNegativeNetText = (n: number) => `มีพนักงาน ${n} คนที่ยอดสุทธิติดลบ (รายการหักมากกว่าเงินได้) — แก้รายการหักแล้วกด 'คำนวณใหม่'`;

/**
 * H0.1 R4 · R5 — claim DRAFT→APPROVED เฉพาะเมื่อรอบ "ยังเป็นตัวเลขที่ผู้อนุมัติเห็น" (ยอดจ่ายสุทธิรวม + จำนวนคน) แบบอะตอมมิก:
 *   ล็อกแถวรอบ `FOR UPDATE` (ตัวเดียวกับที่ลบ/คำนวณใหม่ถือตลอด tx ⇒ ไม่มีการคำนวณใหม่ค้างกลางทาง) → นับแถวพนักงานใต้ล็อกนั้น →
 *   UPDATE เดียวที่ guard `status = DRAFT AND totalNetSatang = ที่เห็น` ⇒ อนุมัติที่รอคิวอยู่หลังการคำนวณใหม่ เห็นตัวเลขใหม่แล้วปฏิเสธ
 */
//   H0.1 ▸ CR11: ส่ง totalGrossSatang (เงินเดือนรวมที่เห็น) มาด้วย ⇒ ต้องตรงด้วย (เช็กใต้ล็อก + อยู่ใน where ของ UPDATE) · ไม่ส่ง = ไม่เช็ก ·
//   ส่งมาแต่ไม่ใช่จำนวนเต็ม = ถือว่าตัวเลขเปลี่ยน (ไม่อนุมัติแบบเดา — แบบเดียวกับยอดสุทธิ/จำนวนคน) ◂
//   H0.1 ▸ CR16: `itemsDigest` (ลายนิ้วมือแถวพนักงานที่เห็น · payroll-digest.ts) ⇒ คำนวณใหม่จากแถวที่อ่านใต้ล็อกเดียวกัน ไม่ตรง = STALE ·
//   ส่งมาแต่ไม่ใช่ sha256 hex 64 ตัว = STALE · ไม่ส่ง = ไม่เช็ก (ผู้เรียกเก่า) ◂
//   H0.1 ▸ CR17: ทั้งทางที่มี expect และไม่มี — ใต้ล็อกต้องเป็น DRAFT ที่ `journalEntryId` ว่าง และ where ของ UPDATE มี `journalEntryId: null` ด้วย ◂
//   H0.1 ▸ CR19: คำปฏิเสธคืนตัวเลขจริงที่อ่านใต้ล็อก (actual) ให้ approveRun ลงประวัติ ◂
export type ApproveExpect = { totalNetSatang: number; itemCount: number; totalGrossSatang?: number; itemsDigest?: string };
const DIGEST_RE = /^[0-9a-f]{64}$/;
type ClaimResult = { code: "OK" } | { code: "NOT_FOUND" } | RunRefused;
async function claimApproveExpected(ctx: Ctx, runId: string, expect: ApproveExpect | undefined): Promise<ClaimResult> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  return tenantDb(ctx).$transaction(async (t): Promise<ClaimResult> => {
    const tx = t as unknown as Prisma.TransactionClient;
    // HR H2.5 r3 ▸ ล็อกงวดก่อนล็อกแถว (คีย์เดียวกับสร้างรอบ/คิดผลการลงเวลาใหม่ — judge.ts#recomputeAttendanceDay) ⇒ คิดผลใหม่ ∥ อนุมัติ ต่อคิวกัน ◂
    const per = await tx.hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } }); // HR H2.5 r3 ◂
    if (per) await attendancePreLockInTx(tx, ctx, per.periodKey, runId, true); // HR H3.2 ◂ fix r1 R4: งวดงานก่อนงวดของรอบ (เรียงน้อย → มาก)
    if (per) await lockRunPeriod(tx, ctx, per.periodKey); // HR H2.5 r3 ◂
    const cur = await lockRunRow(tx, ctx, runId);
    if (!cur) return { code: "NOT_FOUND" };
    if (cur.status !== "DRAFT") return { code: "NOT_DRAFT", actual: await runActual(tx, ctx, cur) };
    if (cur.journalEntryId) return { code: "DRAFT_HAS_JV", actual: await runActual(tx, ctx, cur) };
    let guard: { totalNetSatang?: number; totalGrossSatang?: number } = {};
    if (expect !== undefined) {
      const actual = await runActual(tx, ctx, cur);
      const gross = expect.totalGrossSatang;
      const digest = expect.itemsDigest;
      const stale =
        !Number.isSafeInteger(expect.totalNetSatang) ||
        !Number.isSafeInteger(expect.itemCount) ||
        (gross !== undefined && !Number.isSafeInteger(gross)) ||
        (digest !== undefined && !(typeof digest === "string" && DIGEST_RE.test(digest))) ||
        actual.net !== expect.totalNetSatang ||
        actual.items !== expect.itemCount ||
        (gross !== undefined && actual.gross !== gross) ||
        (digest !== undefined && actual.digest !== digest);
      if (stale) return { code: "STALE", actual };
      guard = { totalNetSatang: expect.totalNetSatang, ...(gross !== undefined ? { totalGrossSatang: gross } : {}) };
    }
    // H0.2 ▸ R3 (D6): แถวที่สุทธิติดลบ (หักมากกว่าเงินได้) = ไม่อนุมัติ ทั้งทางที่มี/ไม่มี expect — นับใต้ล็อกแถวรอบเดียวกับที่คำนวณใหม่/ลบถือตลอด tx
    //   ⇒ คำนวณใหม่แทรกระหว่างการนับกับ UPDATE ไม่ได้ · UPDATE มี guard "ไม่มีแถวติดลบ" ซ้ำอีกชั้น (เดิม JV ปฏิเสธเฉพาะยอดรวมติดลบ
    //   — แถวเดียวติดลบในยอดรวมบวก ลงบัญชีและจ่ายขาดได้) ◂
    // HR HF-SSO ▸ Q3: แถวที่เก็บไว้ต้องตรงกับกฎของงวด (เพดานประกันสังคมตามงวด · เพดานลดหย่อนตามปีภาษีของวันจ่าย) — ตรวจใต้ล็อกแถวรอบ ·
    //   ไม่ตรง (เช่น ร่างที่สร้างก่อนแก้ของงวดตั้งแต่ 2026-01) = ไม่อนุมัติ ให้กด "คำนวณใหม่" ก่อน · ไม่แก้แถวเอง · ไม่ย้อนเก็บเงินสมทบ ◂
    {
      const pr = await tx.hrPayrollRun.findFirst({ where: { ...scope, id: runId }, select: { payDate: true, engineVersion: true } });
      if (pr!.engineVersion === 1) { // HR HF-SSO ▸ (review) รุ่น 1 เท่านั้น — รอบรุ่น 2 ใช้ด่าน INPUTS_CHANGED ของตัวเอง ◂
        const law = runLawV1(cur.periodKey, pr!.payDate);
        const rows = await tx.hrPayrollItem.findMany({ where: { ...scope, runId }, select: { ssoBaseSatang: true, ssoEmployeeSatang: true, ssoEmployerSatang: true, whtSatang: true, snapshotJson: true } });
        if (rows.some((r) => !storedRowMatchesLaw(r, law))) return { code: "RECOMPUTE", actual: await runActual(tx, ctx, cur) }; // HR HF-SSO ◂
      } // HR HF-SSO ◂
    }
    const negative = await tx.hrPayrollItem.count({ where: { ...scope, runId, netSatang: { lt: 0 } } });
    if (negative > 0) return { code: "NEGATIVE_NET", actual: await runActual(tx, ctx, cur), negative };
    // HR H3.1 ▸ R6 (ปิดหนี้ D2 ของ H2.6): รอบรุ่น ≥ 2 — ชั่วโมงทำงานของทุกคนในรอบต้องเป็นปัจจุบัน (ดึงหลังข้อมูลต้นทางเปลี่ยนแล้ว · ไม่มีรายการต้องตรวจ) ·
    //   ตรวจใต้ล็อกงวด + ล็อกแถวรอบ ก่อน UPDATE · รุ่น 1 ไม่ถูกปฏิเสธ (มติ Q5) ◂
    const weCheck = await workEntriesApproveCheckInTx(tx, ctx, { runId, periodKey: cur.periodKey }); // HR H3.1 ◂
    if (!weCheck.ok) return { code: "WORK_ENTRIES", actual: await runActual(tx, ctx, cur) } as unknown as ClaimResult; // HR H3.1 ◂
    { const att = await attendanceRunGateInTx(tx, ctx, runId, cur.periodKey); if (att) return { code: att, actual: await runActual(tx, ctx, cur) } as unknown as ClaimResult; } // HR H3.2 ◂ รอบผูกรายการที่ต้องคำนวณใหม่ (STALE) · รายการหักของงวดยังไม่ตรงข้อมูลเวลา (SYNC · fix r1 R1) · ชุดล็อกเปลี่ยน (LOCK)
    const claim = await tx.hrPayrollRun.updateMany({
      where: { ...scope, id: runId, status: "DRAFT", journalEntryId: null, ...guard, items: { none: { netSatang: { lt: 0 } } } },
      data: { status: "APPROVED" },
    });
    if (claim.count === 1) await bindWorkEntriesToRunInTx(tx, ctx, { runId, periodKey: cur.periodKey }); // HR H3.1 ▸ แช่แข็ง: ผูกหัววัน/แถวชนิดของงวดกับรอบ ◂
    return claim.count === 1 ? { code: "OK" } : { code: "NOT_DRAFT", actual: await runActual(tx, ctx, cur) };
  }, { maxWait: 20_000, timeout: 60_000 });
}
// ◂ H0.1

// ── อนุมัติรอบ (DRAFT→APPROVED) + ลงบัญชี ถ้ามีระบบ ACCOUNT ──
export async function approveRun(
  ctx: Ctx,
  runId: string,
  // H0.1 ▸ R4: "อนุมัติเฉพาะตัวเลขที่เห็น" — หน้าเว็บส่งยอดจ่ายสุทธิรวม + จำนวนคน (+ เงินเดือนรวม · CR11 · ลายนิ้วมือ · CR16) ของแถวที่แสดงมาเสมอ ·
  //   ไม่ส่ง = ทางเดิม (ผู้เรียกเก่า/สคริปต์) · `code` = เหตุที่ไม่สำเร็จแบบอ่านด้วยโปรแกรม ⇒ action แปลงเป็นข้อความคงที่ (CR12 — ไม่ส่ง note ดิบถึงจอ) ◂
  expect?: ApproveExpect,
  // H0.1 ▸ CR19: ผู้กดใน session — ใช้ลงประวัติคำปฏิเสธ `hr.payroll.approve.refused` (ไม่ส่ง = actorId null) ◂
  actor?: PayrollActor,
): Promise<{ ok: boolean; note: string; code?: ApproveFailCode }> {
  if ((await runEngineVersion(ctx, runId)) === 2) return approveRunV2(ctx, runId, expect, actor, ((arguments as unknown as unknown[])[4] ?? {}) as ApproveTestHooks); // HR H3.4 ▸ R6: รอบรุ่น 2 = ผู้สร้าง ≠ ผู้อนุมัติ + ด่าน + ยกยอด (รอบรุ่น 1 ไม่มีด่านใหม่) ◂
  const db = tenantDb(ctx);
  const claimed = await claimApproveExpected(ctx, runId, expect);
  if (claimed.code === "NOT_FOUND") {
    // ทางเดิม (ไม่มี expect) ตอบแบบเดิม: หาไม่เจอ = "ไม่ใช่ร่าง"
    return expect !== undefined ? { ok: false, note: RUN_NOT_FOUND, code: "NOT_FOUND" } : { ok: false, note: APPROVE_NOT_DRAFT, code: "NOT_DRAFT" };
  }
  if (claimed.code !== "OK") {
    const seen: RunSeen =
      expect === undefined
        ? null
        : {
            net: expect.totalNetSatang,
            items: expect.itemCount,
            ...(expect.totalGrossSatang !== undefined ? { gross: expect.totalGrossSatang } : {}),
            ...(expect.itemsDigest !== undefined ? { digest: expect.itemsDigest } : {}),
          };
    await auditRefusal(ctx, actor, "hr.payroll.approve.refused", runId, claimed, seen); // CR19
    if ((claimed.code as string) === "WORK_ENTRIES") return { ok: false, note: WE_TEXT.approveBlocked, code: "WORK_ENTRIES" }; // HR H3.1 ◂
    { const att = ATT_APPROVE_TEXT[claimed.code as string]; if (att) return { ok: false, note: att, code: claimed.code as unknown as ApproveFailCode }; } // HR H3.2 ◂ ข้อความคงที่ของด่านหักสาย/ขาด (action แสดง note)
    if (claimed.code === "STALE") return { ok: false, note: APPROVE_STALE, code: "STALE" };
    if (claimed.code === "RECOMPUTE") return { ok: false, note: APPROVE_RECOMPUTE, code: "RECOMPUTE" }; // HR HF-SSO ◂
    if (claimed.code === "DRAFT_HAS_JV") return { ok: false, note: APPROVE_DRAFT_HAS_JV, code: "DRAFT_HAS_JV" };
    if (claimed.code === "NEGATIVE_NET") return { ok: false, note: approveNegativeNetText(claimed.negative ?? 0), code: "NEGATIVE_NET" };
    return { ok: false, note: APPROVE_NOT_DRAFT, code: "NOT_DRAFT" };
  }

  const run = await db.hrPayrollRun.findFirst({ where: { id: runId } });
  if (!run) return { ok: false, note: "ไม่พบรอบจ่าย", code: "NOT_FOUND" };

  // สมุดบัญชีที่ลงเงินเดือน (audit 1214 กลาง 18 — ตามการเชื่อม/สวิตช์) — ไม่มี = อนุมัติเฉย ๆ ไม่ลงบัญชี
  const v1book = await payrollV1BookOf(ctx);
  const acct = v1book.id ? { id: v1book.id } : null;
  if (!acct) {
    const why = v1book.why ?? "อนุมัติแล้ว (ยังไม่ได้เปิดระบบบัญชี — ไม่ได้ลงบัญชี)";
    await db.hrPayrollRun.update({
      where: { id: runId },
      data: { note: why },
    });
    return { ok: true, note: why === "อนุมัติแล้ว (ยังไม่ได้เปิดระบบบัญชี — ไม่ได้ลงบัญชี)" ? "อนุมัติแล้ว — ยังไม่ได้เปิดระบบบัญชี จึงไม่ได้ลงบัญชี" : why };
  }

  try {
    const postPayrollJV = (c: { tenantId: string; systemId: string }, i: Parameters<typeof postPayrollV1KeyedJV>[2]) => postPayrollV1KeyedJV(c, runId, i); // HR H3.7 ▸ Q2: JV รุ่น 1 มีคีย์กันซ้ำ (refId = รอบ) — ผูกไม่สำเร็จแล้วกดใหม่ = ผูกรายการเดิม ไม่ลงซ้ำ (ปิด JV กำพร้า) ◂
    // ลงบัญชีผ่าน account facade เท่านั้น (postPayrollJV มี tx ภายในตัว)
    const { entryId } = await postPayrollJV(
      { tenantId: ctx.tenantId, systemId: acct.id },
      {
        payDate: run.payDate,
        periodKey: run.periodKey,
        grossSatang: run.totalGrossSatang,
        ssoEmployeeSatang: run.totalSsoEmployeeSatang,
        ssoEmployerSatang: run.totalSsoEmployerSatang,
        whtSatang: run.totalWhtSatang,
        netSatang: run.totalNetSatang,
      },
    );
    await db.hrPayrollRun.update({
      where: { id: runId },
      data: { journalEntryId: entryId, note: "อนุมัติและลงบัญชีแล้ว" },
    });
    return { ok: true, note: "อนุมัติและลงบัญชีเรียบร้อย" };
  } catch (e) {
    // ลงบัญชีล้ม → คืนสถานะ DRAFT (เฉพาะที่ยังไม่มี JV) ให้แก้แล้วกดใหม่ได้ — ห้ามค้าง APPROVED ลอย
    await db.hrPayrollRun.updateMany({
      where: { id: runId, status: "APPROVED", journalEntryId: null },
      data: { status: "DRAFT" },
    });
    return { ok: false, note: e instanceof Error ? e.message : "ลงบัญชีไม่สำเร็จ", code: "POST_FAILED" };
  }
}

/**
 * audit 1214 R2 กลาง 18 ▸ สมุดบัญชีที่รอบรุ่น 1 (และรุ่น 2 ที่ปิดงานโดยระบบ) ลงเงินเดือน — เดิม `findFirst` ระบบ ACCOUNT ตัวแรกของร้าน
 *   (ไม่ดูการเชื่อม HR↔สมุด และสวิตช์ปิดการลงบัญชี) ⇒ ใช้การเชื่อมก่อน: เชื่อม 1 เล่ม = เล่มนั้น · ปิดการลง / เชื่อมหลายเล่ม / เล่มที่เชื่อมปิดหรือหาย = ไม่ลง ·
 *   ไม่มีการเชื่อมเลย = ทางเดิมเฉพาะเมื่อร้านมีสมุดเปิดอยู่เล่มเดียว (ไม่กำกวม — ร้านเดิมบน production ลงที่เดิมต่อ) · หลายเล่มไม่มีการเชื่อม = ไม่ลง ◂
 */
export async function payrollV1BookOf(ctx: Ctx): Promise<{ id: string | null; why: string | null }> {
  const b = await payrollBookOf(ctx.tenantId, ctx.systemId);
  if (b.kind === "ONE") return { id: b.systemId, why: null };
  if (b.kind === "OFF") return { id: null, why: "อนุมัติแล้ว (ปิดการลงบัญชีเงินเดือนไว้ — ไม่ได้ลงบัญชี)" };
  if (b.kind !== "NONE") return { id: null, why: "อนุมัติแล้ว (การเชื่อมสมุดบัญชีเงินเดือนไม่พร้อม — ไม่ได้ลงบัญชี · ตรวจที่หน้าตั้งค่า HR)" };
  // audit 1214 RV2 (SF7) ▸ เจ้าของปิด/ยกเลิกการเชื่อมสมุดเงินเดือนแล้ว = ไม่ลง (เดิมอ่านเป็น "ไม่มีการเชื่อม" แล้วตกไปสมุดเล่มเดียวของร้าน = ลงในสมุดที่เพิ่งยกเลิก) ◂
  if (await payrollLinkRemovedOf(ctx.tenantId, ctx.systemId)) return { id: null, why: "อนุมัติแล้ว (เจ้าของยกเลิกการเชื่อมสมุดบัญชีเงินเดือนไว้ — ไม่ได้ลงบัญชี · เชื่อมสมุดที่หน้าตั้งค่า HR แล้วจึงลงบัญชีได้)" };
  const books = await tenantDb({ tenantId: ctx.tenantId }).appSystem.findMany({ where: { type: "ACCOUNT", active: true }, select: { id: true }, take: 2 });
  if (books.length === 1) return { id: books[0]!.id, why: null };
  return { id: null, why: books.length === 0 ? "อนุมัติแล้ว (ยังไม่ได้เปิดระบบบัญชี — ไม่ได้ลงบัญชี)" : "อนุมัติแล้ว (ร้านมีสมุดบัญชีหลายเล่ม — เชื่อมสมุดที่ลงเงินเดือนที่หน้าตั้งค่า HR แล้วจึงลงบัญชีได้ · ไม่ได้ลงบัญชี)" };
}

// ── กลับรายการเงินเดือน (APPROVED/PAID → REVERSED) + กลับ JV — WO Wave2-K ──
// immutable ledger: กลับ JV ด้วย reversal เท่านั้น (reverseEntry สร้าง entry ตรงข้าม + mark เดิม REVERSED)
// DRAFT/ไม่มี JV → ok:false (ไม่มีอะไรกลับ) · H0.1 CR8: รอบร่างบอกชื่อปุ่มจริง "ลบร่าง" (deleteDraftRun)
// HR H0.6 ▸ R2 — ธุรกรรมเดียว: ล็อกงวด (advisory คีย์เดียวกับสร้าง/คำนวณใหม่/ลบร่าง) → อ่านแถวรอบใหม่ใต้ FOR UPDATE → ด่านข้อความคงที่ →
//   UPDATE ที่ guard (APPROVED/PAID + มี JV · count = 1) → REVERSED + reversedAt + reversedById → กลับ JV ด้วย tx เดียวกัน (ไม่มีระบบบัญชี = ข้าม ·
//   รอบยัง REVERSED · OQ-9) → ปลดรายการเพิ่ม/หักทุกแถวของรอบ (runId → null · สถานะ APPROVED คงเดิม ⇒ เข้ารอบใหม่ของงวดเดิมได้) →
//   `hr.payroll.reversed#<runId>` {runId, periodKey, adjustmentIds} (id ล้วน) → ประวัติ `hr.payroll.reverse` หลัง commit (แถวเดียว — OQ-5)
//   กลับ JV ล้ม = ย้อนทั้ง tx (รอบ/รายการ/event คงเดิม) + ข้อความคงที่ (OQ-8) · คำปฏิเสธลงประวัติ `hr.payroll.reverse.refused` {runId, code}
//   🔴 ตัวกรองของ tenantDb ทำงานใน tx ด้วย (AccountJournalEntry เป็น system-scoped) ⇒ เมื่อมีระบบบัญชี tx เปิดบนขอบเขตของ **ระบบบัญชี**
//      (reverseEntry ค้น/สร้าง entry ของระบบนั้นได้) และแถวของ HR ในธุรกรรมนี้เขียนด้วย SQL ที่ผูก tenantId + systemId ของ HR เองทุกคำสั่ง ·
//      ไม่มีระบบบัญชี = tx บนขอบเขตของระบบ HR (คำสั่งชุดเดียวกัน) ◂
export async function reverseRun(
  ctx: Ctx,
  runId: string,
  reason?: string,
  actor?: PayrollActor,
  /** TAXOPT-REVIEW ข้อ 8 ▸ onlyApproved = กลับได้เฉพาะรอบที่ยัง APPROVED (ตรวจใต้ล็อกแถว · PAID = BAD_STATUS) — ทาง "คำนวณใหม่" ของขั้นจ่ายข้ามปี ◂ */
  rOpts?: { onlyApproved?: boolean; /** HRAPI-7 ◂ */ expect?: RunExpect },
): Promise<{ ok: boolean; note: string; code?: ReverseRefusalCode }> {
  const id = typeof runId === "string" ? runId.trim() : "";
  { const h37 = id ? await reverseRunH37(ctx, id, reason, actor, rOpts) : null; if (h37) return h37; } // HR H3.7 ▸ รอบที่ลงบัญชีแบบ 2 ขั้น (สมุดที่บันทึกไว้) · รอบรุ่น 2 ที่ไม่ได้ลงบัญชี (Q1) ◂
  const db = tenantDb(ctx);
  const pre = id ? await db.hrPayrollRun.findFirst({ where: { id, systemId: ctx.systemId }, select: { periodKey: true, journalEntryId: true } }) : null;
  if (!pre) return reverseRefused(ctx, actor, id, "NOT_FOUND");
  const periodKey = pre.periodKey;
  // audit 1214 กลาง 18 ▸ สมุดที่ถือ JV ของรอบนี้จริง (เดิม = ระบบ ACCOUNT ตัวแรก — JV ที่ลงในสมุดที่เชื่อมเล่มอื่นกลับไม่ได้/กลับผิดเล่ม)
  //   ไม่มี JV = ทางเดิม (ระบบบัญชีตัวแรก · ด่านใน tx ตอบ NO_JV) · ตรวจซ้ำใน tx ก่อนกลับ JV ◂
  const jvBook = pre.journalEntryId
    ? await journalEntryBookOf(ctx.tenantId, pre.journalEntryId) // audit 1214 REL §5 ▸ ผ่าน facade บัญชี (เดิม SQL ตรง — H3.7 S1.4) ◂
    : null;
  const acct = jvBook ? { id: jvBook } : await db.appSystem.findFirst({ where: { type: "ACCOUNT" }, select: { id: true } });
  const why = reason?.trim() || `กลับรายการเงินเดือนงวด ${periodKey}`;
  let m2Void: Money2Void[] = []; // HR MONEY-2 ▸ R1: การคืนเงินที่ถูกยกเลิกใน tx นี้ (ลงประวัติหลัง commit) ◂
  const work = async (t: unknown): Promise<ReverseOutcome> => {
    const tx = t as Prisma.TransactionClient;
    await lockRunPeriod(tx, ctx, periodKey);
    const cur = await lockRunRow(tx, ctx, id);
    if (cur && (await h37OwnsRunInTx(tx, ctx, id))) throw new H37Reroute(); // HR H3.7 ▸ fix r1: finalize committed while we waited ⇒ the H3.7 path (recorded book, pay + accrual) ◂
    if (!cur || cur.periodKey !== periodKey) return { ok: false, code: "NOT_FOUND" };
    if (cur.status === "REVERSED") return { ok: false, code: "ALREADY_REVERSED" };
    if (!cur.journalEntryId) return { ok: false, code: "NO_JV" };
    if (cur.status !== "APPROVED" && cur.status !== "PAID") return { ok: false, code: "BAD_STATUS" };
    if (rOpts?.onlyApproved && cur.status !== "APPROVED") return { ok: false, code: "BAD_STATUS" }; // TAXOPT-REVIEW ข้อ 8 ◂
    if (await runStaleInTx(tx, ctx, cur, rOpts?.expect)) return { ok: false, code: "STALE" }; // HRAPI-7 ◂
    const claimed = await tx.$executeRaw`
      UPDATE "HrPayrollRun"
      SET "status" = 'REVERSED'::"PayrollRunStatus", "reversedAt" = (now() AT TIME ZONE 'UTC'), "reversedById" = ${actor?.userId ?? null},
          "note" = ${`กลับรายการแล้ว: ${why}`}
      WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
        AND "status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") AND "journalEntryId" IS NOT NULL`;
    if (claimed !== 1) return { ok: false, code: "ALREADY_REVERSED" };
    await reverseCarryInTx(tx, ctx, id); // HR H3.4 ▸ R7: ยอดยกไปของรอบนี้ — ถูกดึงเข้ารอบถัดไปแล้ว = CARRY_BOUND (ย้อนทั้ง tx) · ไม่งั้น REJECTED ◂
    m2Void = await money2VoidRefundsInTx(tx, ctx, id); // HR MONEY-2 ▸ R1: คืนเงินของรายการหักในรอบนี้ — ยังไม่เข้ารอบ = REJECTED · อยู่ในร่างงวดหลัง = REFUND_BOUND ◂
    let reversalEntryId: string | null = null;
    const liveAcct = acct ? await tx.appSystem.findFirst({ where: { id: acct.id, tenantId: ctx.tenantId, type: "ACCOUNT" }, select: { id: true } }) : null;
    if (liveAcct) {
      try {
        const rv = await reverseEntry({ tenantId: ctx.tenantId, systemId: liveAcct.id }, cur.journalEntryId, why, tx);
        reversalEntryId = "entryId" in rv ? rv.entryId : null;
      } catch (e) {
        throw new JvReverseFailed(e);
      }
    }
    const bound = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "HrPayAdjustment"
      WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${id}
      ORDER BY "id" FOR UPDATE`;
    const adjustmentIds = bound.map((b) => b.id);
    const unbound = await tx.$executeRaw`
      UPDATE "HrPayAdjustment" SET "runId" = NULL
      WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${id}`;
    if (unbound !== adjustmentIds.length) throw new ReverseUnbindMismatch();
    await emitOutbox(tx, {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      type: "hr.payroll.reversed",
      idempotencyKey: `hr.payroll.reversed#${id}`,
      payload: { runId: id, periodKey, adjustmentIds },
    });
    // HR H0.6 r2 ▸ R4 (รีวิว): มีระบบบัญชีแต่ reverseEntry คืน {skipped} (JV เดิมไม่ใช่ POSTED และไม่มีรายการกลับชี้มัน) = "ข้าม JV" — คนละกรณีกับ "ไม่มีระบบบัญชี" ◂
    return { ok: true, prevStatus: cur.status, journalEntryId: cur.journalEntryId, reversalEntryId, jvReversed: reversalEntryId !== null, jvSkipped: !!liveAcct && reversalEntryId === null, adjustmentIds };
  };
  let out: ReverseOutcome;
  try {
    out = acct
      ? await tenantDb({ tenantId: ctx.tenantId, systemId: acct.id }).$transaction(work, REVERSE_TX_OPTS)
      : await tenantDb(ctx).$transaction(work, REVERSE_TX_OPTS);
  } catch (e) {
    if (e instanceof H37Reroute) return (await reverseRunH37(ctx, id, reason, actor, rOpts)) ?? reverseRefused(ctx, actor, id, "TX_FAILED"); // HR H3.7 ◂
    if (e instanceof CarryBoundRefusal) return { ...(await reverseRefused(ctx, actor, id, "CARRY_BOUND" as unknown as ReverseRefusalCode)), note: RUN2_TEXT.carryBound }; // HR H3.4 ◂
    if (e instanceof LaterRunRefusal) return { ...(await reverseRefused(ctx, actor, id, "LATER_RUN" as unknown as ReverseRefusalCode)), note: RUN2_TEXT.laterRun }; // HR H3.4 ▸ fix r1 F5 ◂
    if (e instanceof RefundBoundRefusal) return { ...(await reverseRefused(ctx, actor, id, "REFUND_BOUND" as unknown as ReverseRefusalCode)), note: e.note }; // HR MONEY-2 ▸ R1 (ข้อความตามสถานะของรอบที่ผูก — F3) ◂
    const code: ReverseRefusalCode = e instanceof JvReverseFailed ? "JV_REVERSE_FAILED" : "TX_FAILED";
    await logOps("WARN", "hr-payroll", code === "JV_REVERSE_FAILED" ? "กลับรายการรอบจ่าย: กลับ JV ไม่สำเร็จ — ย้อนทั้งธุรกรรม" : "กลับรายการรอบจ่ายไม่สำเร็จ — ย้อนทั้งธุรกรรม", {
      tenantId: ctx.tenantId,
      detail: `runId=${id} systemId=${ctx.systemId} accountSystemId=${acct?.id ?? "-"} code=${code} error=${reverseErrorCode(e)}`,
    }).catch(() => undefined);
    return reverseRefused(ctx, actor, id, code);
  }
  if (!out.ok) return reverseRefused(ctx, actor, id, out.code);
  await money2VoidAudits(ctx, actor?.userId ?? null, m2Void, "DEDUCTION_REVERSED", id); // HR MONEY-2 ▸ R1 ◂
  await pp1ResplitAfterReverse(ctx, id, periodKey); // HR PREPROD-1 ▸ V8c: หลัง commit — ใบลาป่วยที่แบ่งส่วนของพนักงานในรอบนี้ที่มีวันในงวดนี้ แบ่งใหม่ (ล็อกต่อพนักงาน) ◂
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: actor?.userId ? "USER" : "SYSTEM",
    actorId: actor?.userId ?? null,
    action: "hr.payroll.reverse",
    targetType: "HrPayrollRun",
    targetId: id,
    before: { status: out.prevStatus },
    after: { status: "REVERSED", runId: id, periodKey, adjustmentCount: out.adjustmentIds.length, journalEntryId: out.journalEntryId, reversalEntryId: out.reversalEntryId, jvReversed: out.jvReversed, jvSkipped: out.jvSkipped },
  });
  return { ok: true, note: out.jvReversed ? REVERSE_OK : out.jvSkipped ? REVERSE_OK_JV_SKIPPED : REVERSE_OK_NO_ACCOUNT };
}

// ── จ่ายแล้ว (APPROVED→PAID) ──
// CRM C3.3 ▸ AUDIT-CLASS X4: การเปลี่ยน APPROVED→PAID ที่มี guard + event `hr.payroll.paid` อยู่ใน **ธุรกรรมเดียวกัน**
//   ⇒ ยิงเฉพาะเมื่อคำสั่งนี้เป็นคนเปลี่ยนสถานะจริง (count = 1) · ล้มหลังเปลี่ยนสถานะ = ย้อนทั้งสถานะและ event (ไม่มี event ลอย/หาย)
//   key `hr.payroll.paid#<runId>` (R-C.8) · payload = { runId, periodKey } เท่านั้น (X8 — ไม่มีชื่อ/ยอดรายคน) · systemId = ระบบ HR
//   ผู้บริโภค: คอมมิชชัน CRM (`crm-bridges/commissions.ts#onPayrollPaid`) — APPROVED → PAID ของรายการที่อยู่ในรอบนี้
//   🔴 tenantDb().$transaction (ไม่ import prisma ดิบ — ratchet F5.1 เต็มเพดาน) · tx ของ client ที่ $extends ส่งเข้า emitOutbox
//      ได้ทางชนิดเท่านั้น (runtime มี outboxEvent ครบ และ OutboxEvent อยู่ในทะเบียน scope แบบ tenant)
export async function markPaid(ctx: Ctx, runId: string): Promise<{ ok: boolean; note: string }> {
  if ((await runEngineVersion(ctx, runId)) === 2) return markPaidV2(ctx, runId); // HR H3.4 ◂ fix r3 H1: รอบรุ่น 2 จ่ายได้เมื่อปิดงานแล้ว (ตรวจใต้ล็อกงวด)
  const paid = await tenantDb(ctx).$transaction(async (tx) => {
    // HR H2.5 r3 ▸ ล็อกงวดก่อนเปลี่ยนสถานะ (คีย์เดียวกับคิดผลการลงเวลาใหม่) ◂
    const per = await tx.hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } }); // HR H2.5 r3 ◂
    if (per) await lockRunPeriod(tx as unknown as Prisma.TransactionClient, ctx, per.periodKey); // HR H2.5 r3 ◂
    const upd = await tx.hrPayrollRun.updateMany({
      where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "APPROVED" },
      data: { status: "PAID" },
    });
    if (upd.count === 0) return false;
    const run = await tx.hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } });
    await emitOutbox(tx as unknown as Prisma.TransactionClient, {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      type: "hr.payroll.paid",
      idempotencyKey: `hr.payroll.paid#${runId}`,
      payload: { runId, periodKey: run?.periodKey ?? null },
    });
    return true;
  });
  if (!paid) return { ok: false, note: "ต้องอนุมัติรอบก่อนจึงจ่ายได้" };
  return { ok: true, note: "บันทึกจ่ายเงินเดือนแล้ว" };
}
// ◂ CRM C3.3

// ── reads (UI + สลิป) ──
export function listRuns(ctx: Ctx, take = 50) {
  return tenantDb(ctx).hrPayrollRun.findMany({
    where: { systemId: ctx.systemId },
    orderBy: { periodKey: "desc" },
    take,
    include: {
      items: {
        // H0.1 ▸ CR16: + คอลัมน์ของลายนิ้วมือ (เพิ่ม/หัก/ปสส. 2 ช่อง/ภาษี) ⇒ หน้ารอบจ่ายคำนวณ itemsDigest ฝั่ง server ส่งไปกับปุ่มอนุมัติ ◂
        // H0.2 ▸ R1/R3: + snapshotJson (flags PARTIAL_MONTH / NEGATIVE_NET ของแถว) — หน้าเงินเดือน (หลังด่าน canViewPayroll) ใช้ทำเครื่องหมาย "ต้องตรวจ"/"ติดลบ"
        //   ฝั่ง server เท่านั้น (แถวไม่ถูกส่งถึง client นอกจากลายนิ้วมือและป้ายข้อความ) ◂
        select: { id: true, ...PAYROLL_DIGEST_SELECT, snapshotJson: true },
        orderBy: { id: "asc" },
      },
    },
  });
}

export async function payslipData(ctx: Ctx, runId: string, employeeId: string) {
  const [run, item, employee] = await Promise.all([
    tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId, systemId: ctx.systemId } }),
    tenantDb(ctx).hrPayrollItem.findFirst({ where: { runId, employeeId, systemId: ctx.systemId } }),
    tenantDb(ctx).hrEmployee.findFirst({
      where: { id: employeeId, systemId: ctx.systemId },
      select: { id: true, name: true, position: true },
    }),
  ]);
  return { run, item, employee };
}

// ─────────── H0.2 ▸ ตัวอ่าน/ตัวย้ายของหน้าเงินเดือน (เฉพาะผู้ดูเงินเดือน — หน้า PayrollSection เรียกหลังด่าน canViewPayroll) ───────────
/**
 * R1: คนที่มีโปรไฟล์เงินเดือนแต่ "ไม่อยู่ในรอบ" ของงวดนี้ + เหตุผล (ENDED_BEFORE · STARTS_AFTER · REMOVED_NO_END_DATE) —
 * กติกาเดียวกับ buildRunRows (periodMembership) · ผูกร้าน + ระบบ HR · งวดผิดรูปแบบ = []
 */
export async function runExclusions(ctx: Ctx, periodKey: string): Promise<RunExclusion[]> {
  const p = typeof periodKey === "string" ? periodKey.trim() : "";
  if (!PERIOD_RE.test(p)) return [];
  return tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    const profiles = await tx.hrSalaryProfile.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { employeeId: true }, take: 5_000 });
    return (await periodMembership(tx, ctx, p, profiles.map((x) => x.employeeId))).exclusions;
  });
}

export type StrandedAdjustment = {
  id: string;
  employeeId: string;
  periodKey: string;
  kind: string;
  status: string;
  amountSatang: number;
  note: string | null;
  crmCommissionId: string | null;
  /** HR PREPROD-1 ▸ R2: เงินคืน (refund:<claim>) ในงวดที่ไม่มีรอบ แต่พนักงานมีรอบงวดหลังที่อนุมัติแล้ว ⇒ จะไม่มีวันถูกจ่ายถ้าไม่ย้าย · ไม่มีคีย์ = รายการค้างแบบเดิม ◂ */
  reason?: "REFUND_BEHIND";
};
/**
 * R2: รายการ "ค้าง" ของระบบ HR นี้ — ปกติ + CRM · PENDING/APPROVED · ยังไม่เข้ารอบ (`runId IS NULL`) · งวดของมันมีรอบจ่ายที่ยังมีผล (ทุกสถานะยกเว้น REVERSED — H0.6)
 * ⇒ createPayrollRun ของงวดนั้นไม่มีวันเกิดซ้ำ จึงจะไม่ถูกจ่ายถ้าไม่มีใครย้าย (CR-H0.2-2: รวมรายการของคนที่ถูกตัดออกจากงวด) ·
 * `strandedCommissionAdjustments` (ของ CRM) ไม่เปลี่ยน
 */
export async function strandedAdjustments(ctx: Ctx, limit = 200): Promise<StrandedAdjustment[]> {
  const db = tenantDb(ctx);
  const runs = (await db.hrPayrollRun.findMany({ where: { systemId: ctx.systemId, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey); // HR H0.6 ▸ OQ-4 ◂
  if (runs.length === 0) return [];
  const take = Math.max(1, Math.min(limit, 1_000)); // HR PREPROD-1 ◂
  const rows = await db.hrPayAdjustment.findMany({
    where: { systemId: ctx.systemId, runId: null, status: { in: ["PENDING", "APPROVED"] }, periodKey: { in: runs } },
    select: { id: true, employeeId: true, periodKey: true, kind: true, status: true, amountSatang: true, note: true, crmCommissionId: true },
    orderBy: [{ periodKey: "asc" }, { id: "asc" }],
    take, // HR PREPROD-1 ◂
  });
  const behind = await refundsBehindOf(ctx, runs, take); // HR PREPROD-1 ▸ R2: + เงินคืนที่ค้างในงวดไม่มีรอบ หลังรอบงวดหลังของพนักงานอนุมัติแล้ว ◂
  return [...rows.map((r) => ({ ...r, kind: String(r.kind), status: String(r.status) })), ...behind].slice(0, take); // HR PREPROD-1 ◂
}
// HR PREPROD-1 ▸ R2: เงินคืน (REFUND · refund:<claim>) · PENDING/APPROVED · ยังไม่เข้ารอบ · งวดไม่มีรอบที่ยังมีผล · งวด ≤ งวดล่าสุดที่รอบครอบพนักงานแล้ว
//   (giveBackWindowInTx.lastCovered) ⇒ รอบงวดนั้นจะไม่ถูกสร้างดึงมันเข้าอีก (งวดก่อนรอบล่าสุด) — ติดป้าย REFUND_BEHIND ◂
async function refundsBehindOf(ctx: Ctx, runs: string[], take: number): Promise<StrandedAdjustment[]> {
  const db = tenantDb(ctx);
  const cand = await db.hrPayAdjustment.findMany({
    where: { systemId: ctx.systemId, runId: null, kind: "REFUND", status: { in: ["PENDING", "APPROVED"] }, sourceRef: { startsWith: REFUND_OF_PREFIX }, periodKey: { notIn: runs } },
    select: { id: true, employeeId: true, periodKey: true, kind: true, status: true, amountSatang: true, note: true, crmCommissionId: true },
    orderBy: [{ periodKey: "asc" }, { id: "asc" }],
    take: 5_000, // (c) เพดานอ่านก่อนกรอง · `take` ของหน้าใช้หลังกรอง
  });
  const emps = [...new Set(cand.map((r) => r.employeeId))];
  if (!emps.length) return [];
  // (c) คิวรีเดียวต่อหน้า (เงื่อนไขเดียวกับ giveBackWindowInTx.lastCovered) แทนการอ่านทีละคน
  const last = new Map((await (db as unknown as Prisma.TransactionClient).$queryRaw<{ e: string; p: string | null }[]>`
    SELECT i."employeeId" AS "e", MAX(r."periodKey") AS "p" FROM "HrPayrollRun" r JOIN "HrPayrollItem" i ON i."runId" = r."id" AND i."tenantId" = r."tenantId" AND i."systemId" = r."systemId"
    WHERE r."tenantId" = ${ctx.tenantId} AND r."systemId" = ${ctx.systemId} AND i."employeeId" IN (${Prisma.join(emps)})
      AND (r."status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") OR COALESCE((r."stepsJson"->>'finalized')::boolean, false) = true) AND r."status" <> 'REVERSED'::"PayrollRunStatus"
    GROUP BY i."employeeId"`).map((x) => [x.e, x.p]));
  return cand.filter((r) => { const l = last.get(r.employeeId); return !!l && r.periodKey <= l; }).slice(0, take).map((r) => ({ ...r, kind: String(r.kind), status: String(r.status), reason: "REFUND_BEHIND" as const }));
}
/** HR PREPROD-1 ▸ R2: ปลายทางของเงินคืนที่ค้าง = งวดแรกที่ไม่มีรอบหลัง max(งวดเดิม, lastCovered) (แบบ giveBackPeriodOf) · หลังงวดที่พ้นสภาพ = ย้ายไม่ได้ (จ่ายนอกระบบเงินเดือน) ◂ */
const REFUND_BEHIND_ENDED = "ย้ายเงินคืนรายการนี้ไม่ได้ เพราะพนักงานพ้นสภาพก่อนงวดที่ยังไม่มีรอบจ่าย — ให้คืนเงินนอกระบบเงินเดือน";
// ◂ HR PREPROD-1

/**
 * R2: ปุ่ม "ย้ายไปงวดถัดไป" ของรายการค้าง **ปกติ** (ไม่ผูกคอมมิชชัน — ของ CRM ตัวกวาดของ CRM ย้ายเอง · moveCommissionAdjustmentPeriod)
 * ความหมายเดียวกับ moveCommissionAdjustmentPeriod: แก้ periodKey ในที่เดิม · guard runId IS NULL + PENDING/APPROVED + งวดเดิม ·
 * ปลายทาง = เดือนแรกหลังงวดเดิมที่ยังไม่มีรอบ — tx เดียว ใต้ล็อกงวดเดิมแล้วงวดปลายทาง (น้อยไปมาก) ⇒ ไม่ชนกับสร้างรอบปลายทาง ·
 * ผู้ใช้ที่ไม่ใช่เจ้าของร้าน ย้ายรายการของแถวพนักงานที่ผูกกับบัญชีตัวเองไม่ได้ (กติกาเดียวกับลบ) · ประวัติ `hr.payadjust.move`
 */
export async function moveStrandedAdjustment(ctx: Ctx, id: string, actor: PayrollActor, opts: AdjustOpts = {} /* HRAPI-8 ◂ */): Promise<{ ok: boolean; reason?: string; movedFrom?: string; movedTo?: string }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const row = await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id }, select: { id: true, employeeId: true, periodKey: true, status: true, runId: true, crmCommissionId: true, kind: true, sourceRef: true, amountSatang: true /* HRAPI-8 ◂ */ } }); // HR PREPROD-1 ▸ + ชนิด/ที่มา (เงินคืนที่ค้าง R2) ◂
  if (!row) return { ok: false, reason: "ไม่พบรายการ" };
  if (row.crmCommissionId) return { ok: false, reason: "รายการคอมมิชชันจาก CRM ระบบ CRM ย้ายงวดให้เอง" };
  { const stockLock = await stockChargeAdjustmentLock(ctx, row.id); if (stockLock) return { ok: false, reason: stockLock }; } // HR H4.6 ▸ ย้ายงวดก็ไม่ได้ (ดูที่ส่วน "หักค่าของ") ◂
  if (await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id, sourceType: "OT_REQUEST" }, select: { id: true } })) return { ok: false, reason: OT_TEXT.otRow }; // HR H2.9 ▸ r2.3 ◂
  if (await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id, sourceType: { in: [...ATT_SOURCES] } }, select: { id: true } })) return { ok: false, reason: ATT_TEXT.attRow }; // HR H3.2 ◂
  if (row.runId || (row.status !== "PENDING" && row.status !== "APPROVED")) return { ok: false, reason: "รายการนี้ไม่ได้ค้างแล้ว กรุณาเปิดดูใหม่" };
  if (!actor.isOwner) {
    const uid = typeof actor.userId === "string" ? actor.userId.trim() : "";
    if (!uid) return { ok: false, reason: "ระบบไม่ทราบผู้ย้ายรายการนี้ จึงยังย้ายไม่ได้ — กรุณาย้ายในหน้าเงินเดือน" };
    const subject = await tenantDb(ctx).hrEmployee.findFirst({ where: { id: row.employeeId }, select: { linkedUserId: true } });
    if (subject?.linkedUserId === uid) return { ok: false, reason: "ย้ายรายการของตัวเองไม่ได้ — ให้ผู้อนุมัติคนอื่นหรือเจ้าของร้านดำเนินการ" };
  }
  const res = await tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    await lockRunPeriod(tx, ctx, row.periodKey);
    const runs = new Set((await tx.hrPayrollRun.findMany({ where: { ...scope, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey)); // HR H0.6 ▸ OQ-4 ◂
    let intoDraft = false; // HR PREPROD-1 ▸ V9: ปลายทางมีรอบร่าง (คนที่ออก) ◂
    let behindTo: string | null = null; // HR PREPROD-1 ▸ R2: เงินคืนที่ค้างหลังรอบงวดหลัง — ปลายทาง = งวดแรกที่ไม่มีรอบหลัง max(งวดเดิม, lastCovered) · เกินงวดพ้นสภาพ = ปฏิเสธ (ไม่เขียนอะไร) ◂
    if (!runs.has(row.periodKey) && String(row.kind) === "REFUND" && String(row.sourceRef ?? "").startsWith(REFUND_OF_PREFIX)) { // HR PREPROD-1 ◂
      const win = await giveBackWindowInTx(tx, ctx, row.employeeId); // HR PREPROD-1 ◂
      if (win.lastCovered && row.periodKey <= win.lastCovered) { // HR PREPROD-1 ◂
        let p = nextPeriodOf(win.lastCovered > row.periodKey ? win.lastCovered : row.periodKey); // HR PREPROD-1 ◂
        const first = p; // HR PREPROD-1 ▸ V9 ◂
        for (let i = 0; i < 240 && runs.has(p); i += 1) p = nextPeriodOf(p); // HR PREPROD-1 ◂
        if (win.endPeriod && p > win.endPeriod) { // HR PREPROD-1 ▸ V9: คนที่ออก — งวดถัดไปที่ยังไม่เกินงวดพ้นสภาพและมีรอบร่าง ⇒ ย้ายเข้างวดนั้น (รอบร่างดึงเข้าเมื่อดึงข้อมูลใหม่ — จ่ายครั้งเดียว) · ไม่มี = ปฏิเสธ ◂
          const drafts = new Set((await tx.hrPayrollRun.findMany({ where: { ...scope, status: "DRAFT", periodKey: { gte: first, lte: win.endPeriod } }, select: { periodKey: true }, take: 240 })).map((r) => r.periodKey)); // HR PREPROD-1 ◂
          const d = [...drafts].sort()[0]; // HR PREPROD-1 ◂
          if (!d) return { ok: false as const, reason: REFUND_BEHIND_ENDED }; // HR PREPROD-1 ◂
          p = d; // HR PREPROD-1 ◂
          intoDraft = true; // HR PREPROD-1 ◂
        } // HR PREPROD-1 ◂
        behindTo = p; // HR PREPROD-1 ◂
      } // HR PREPROD-1 ◂
    } // HR PREPROD-1 ◂
    if (!runs.has(row.periodKey) && !behindTo) return { ok: false as const, reason: "งวดของรายการนี้ยังไม่มีรอบจ่าย — ไม่ต้องย้าย" }; // HR PREPROD-1 ▸ + เงินคืนที่ค้าง ◂
    const to = behindTo ?? nextRunlessPeriod(row.periodKey, runs); // HR PREPROD-1 ◂
    if (!to) return { ok: false as const, reason: `หางวดถัดไปที่ยังไม่มีรอบจ่ายหลังงวด ${row.periodKey} ไม่พบ — ตรวจรอบจ่ายเงินเดือน` };
    await lockRunPeriod(tx, ctx, to);
    if (intoDraft ? !(await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey: to, status: "DRAFT" }, select: { id: true } })) : await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey: to, ...liveRunWhere() }, select: { id: true } })) return { ok: false as const, reason: "รอบจ่ายเพิ่งเปลี่ยน — กรุณาลองอีกครั้ง" }; // HR PREPROD-1 ▸ V9: ปลายทางรอบร่าง = ต้องยังเป็นร่าง ◂
    if (!adjustSeen(row, opts.expect) || (opts.expect?.landsIn !== undefined && opts.expect.landsIn !== to)) return { ok: false as const, reason: ADJ_CHANGED }; // HRAPI-8 ◂
    if (opts.dryRun) return { ok: true as const, to }; // HRAPI-8 ◂
    const n = await tx.hrPayAdjustment.updateMany({
      where: { ...scope, id, runId: null, crmCommissionId: null, periodKey: row.periodKey, status: opts.expect ? row.status : { in: ["PENDING", "APPROVED"] } /* HRAPI-8 ◂ */ },
      data: { periodKey: to },
    });
    if (n.count !== 1) return { ok: false as const, reason: "รายการนี้เปลี่ยนไปแล้ว กรุณาเปิดดูใหม่" };
    return { ok: true as const, to };
  }, { maxWait: 20_000, timeout: 60_000 });
  if (!res.ok) return { ok: false, reason: res.reason };
  if (opts.dryRun) return { ok: true, movedFrom: row.periodKey, movedTo: res.to }; // HRAPI-8 ◂
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: actor.userId,
    action: "hr.payadjust.move",
    targetType: "HrPayAdjustment",
    targetId: id,
    before: { periodKey: row.periodKey, status: row.status },
    after: { periodKey: res.to },
  });
  return { ok: true, movedFrom: row.periodKey, movedTo: res.to };
}
// ◂ H0.2

// CRM C3.3 ▸ ทางเข้าของคอมมิชชัน CRM (ใบ C3.3 · addendum ข้อ 8 · 10) — อ่าน/เขียนผ่านไฟล์นี้เท่านั้น (CRM ห้ามแตะตาราง HR ตรง)
//   • requestCommissionAdjustment — ยื่นรายการ COMMISSION/DEDUCTION ที่ผูก `crmCommissionId` · 🔴 partial unique
//     `HrPayAdjustment("crmCommissionId") WHERE NOT NULL` เป็นตัวตัดสิน: ใส่ด้วย `ON CONFLICT DO NOTHING` (createManyAndReturn +
//     skipDuplicates) ⇒ ครั้งที่สองของคอมมิชชันเดียวกัน = ok:false (ไม่ throw · ไม่ทำให้ tx ของผู้เรียก abort)
//   • payrollEmployeeOfUser — พนักงาน **ที่ยังทำงานอยู่** ที่ผูกกับผู้ใช้ (MASTER-PLAN C0.3: `employeeOfUser` คืนคนที่ลาออกด้วย)
//   • payrollRunPeriods · adjustmentOfCommission · adjustmentsOfRun — ตัวอ่านของงวด/ลิงก์/รอบจ่าย (hr.payroll.paid)
//   AUDIT-CLASS X1: ทุกคำสั่งผูก tenantId (+ systemId ของ HR) · AUDIT-CLASS X8: `note` มาจากผู้เรียกเป็นข้อความกลาง (ไม่มีชื่อลูกค้า)
const HR_INT_MAX = 2_147_483_647;
type HrDb = Prisma.TransactionClient;

async function requestCommissionAdjustment(
  ctx: Ctx,
  input: RequestAdjustInput,
  crmCommissionId: string | null,
  tx: HrDb | undefined,
): Promise<{ ok: boolean; reason?: string; id?: string; amountSatang?: number; code?: string }> {
  if (input.kind === "OT") return { ok: false, reason: "รายการ OT ยื่นผ่านหน้าจอ HR เท่านั้น" };
  const amount = Math.round(input.amountSatang ?? 0);
  if (!Number.isSafeInteger(amount) || amount <= 0) return { ok: false, reason: "ระบุจำนวนเงินให้มากกว่า 0" };
  if (amount > HR_INT_MAX) return { ok: false, reason: "ยอดเงินสูงเกินกว่าที่ระบบเงินเดือนรับได้ต่อรายการ — แยกเป็นหลายรายการแทน" };
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const data = {
    ...scope,
    employeeId: input.employeeId,
    periodKey: input.periodKey.trim(),
    kind: input.kind,
    amountSatang: amount,
    note: input.note?.trim() || null,
    requestedById: input.requestedById ?? null,
    crmCommissionId,
  };
  const write = async (db: HrDb) => {
    const emp = await db.hrEmployee.findFirst({ where: { id: input.employeeId, ...scope }, select: { id: true } });
    if (!emp) return { ok: false, reason: "ไม่พบพนักงาน" };
    // มติผู้คุมงาน S4: งวดที่มีรอบจ่ายแล้ว (ทุกสถานะ) จะไม่ถูกดึงอีก ⇒ ห้ามยื่นเข้าไป (ผู้เรียกเลื่อนไปเดือนถัดไปที่ว่าง)
    const closed = await db.hrPayrollRun.findFirst({ where: { ...scope, periodKey: data.periodKey, ...liveRunWhere() }, select: { id: true } }); // HR H0.6 ▸ OQ-4 ◂
    if (closed) return { ok: false, code: "PERIOD_CLOSED", reason: `งวด ${data.periodKey} มีรอบจ่ายเงินเดือนแล้ว — ยื่นเข้างวดถัดไปแทน` };
    const made = await db.hrPayAdjustment.createManyAndReturn({ data: [data], skipDuplicates: true, select: { id: true } });
    if (made.length === 0) return { ok: false, reason: "คอมมิชชันรายการนี้ถูกส่งเข้างวดเงินเดือนไปแล้ว (มีได้รายการเดียว)" };
    return { ok: true, id: made[0]!.id, amountSatang: amount };
  };
  if (tx) return write(tx);
  return tenantDb(ctx).$transaction(async (t) => write(t as unknown as HrDb));
}

/**
 * พนักงานที่ยังทำงานอยู่ (active) ที่ผูกกับผู้ใช้คนนี้ **และมีโปรไฟล์เงินเดือน** — ระบบ HR ที่เก่าที่สุดก่อน · ไม่มี/ลาออกแล้ว/ไม่มีโปรไฟล์ = null
 * (ห้ามจ่ายผิดคน · C3.3-fix H4: พนักงานที่ไม่มีโปรไฟล์ไม่มีแถวในรอบจ่าย ⇒ รายการของเขาไม่มีวันถูกจ่าย — ต้องรอจนกว่า HR ตั้งเงินเดือน)
 */
export async function payrollEmployeeOfUser(tenantId: string, userId: string): Promise<{ employeeId: string; systemId: string } | null> {
  const uid = (userId ?? "").trim();
  if (!tenantId || !uid) return null;
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "HR" }, select: { id: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 50 });
  for (const s of systems) {
    const db = tenantDb({ tenantId, systemId: s.id });
    const rows = await db.hrEmployee.findMany({
      where: { linkedUserId: uid, active: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, systemId: true },
      take: 50,
    });
    if (rows.length === 0) continue;
    const withProfile = new Set((await db.hrSalaryProfile.findMany({ where: { systemId: s.id, employeeId: { in: rows.map((r) => r.id) } }, select: { employeeId: true }, take: 50 })).map((p) => p.employeeId));
    const row = rows.find((r) => withProfile.has(r.id));
    if (row) return { employeeId: row.id, systemId: row.systemId };
  }
  return null;
}

/** งวดที่มีรอบจ่ายแล้ว (`createPayrollRun` ดึงรายการของงวดได้ครั้งเดียว) ของระบบ HR นี้ · `tx` = อ่านใต้ล็อกของผู้เรียก
 *  HR H0.6 ▸ R3: เฉพาะรอบที่ยังมีผล (≠ REVERSED) — งวดที่รอบถูกกลับรายการแล้วนับเป็น "ยังเปิด" (สร้างรอบใหม่ได้) ◂ */
export async function payrollRunPeriods(ctx: Ctx, opts: { tx?: HrDb } = {}): Promise<string[]> {
  const where = { tenantId: ctx.tenantId, systemId: ctx.systemId, ...liveRunWhere() };
  const rows = opts.tx
    ? await opts.tx.hrPayrollRun.findMany({ where, select: { periodKey: true }, take: 2_000 })
    : await tenantDb(ctx).hrPayrollRun.findMany({ where, select: { periodKey: true }, take: 2_000 });
  return rows.map((r) => r.periodKey);
}

export type CommissionAdjustmentRef = {
  id: string;
  systemId: string;
  employeeId: string;
  periodKey: string;
  kind: string;
  status: string;
  runId: string | null;
  amountSatang: number;
  note: string | null;
  requestedById: string | null;
  crmCommissionId: string | null;
};

/** รายการปรับเงินที่ผูกกับคอมมิชชันนี้ (มีได้รายการเดียว) — ผูกร้านเสมอ · `tx` = อ่านใต้ล็อกของผู้เรียก */
export async function adjustmentOfCommission(tenantId: string, crmCommissionId: string, opts: { tx?: HrDb } = {}): Promise<CommissionAdjustmentRef | null> {
  if (!tenantId || !crmCommissionId) return null;
  const where = { tenantId, crmCommissionId };
  const select = { id: true, systemId: true, employeeId: true, periodKey: true, kind: true, status: true, runId: true, amountSatang: true, note: true, requestedById: true, crmCommissionId: true } as const;
  if (opts.tx) {
    const row = await opts.tx.hrPayAdjustment.findFirst({ where, select });
    return row ? { ...row, kind: String(row.kind), status: String(row.status) } : null;
  }
  // HrPayAdjustment เป็น system-scoped ⇒ tenantDb ต้องมี systemId — ไล่ระบบ HR ของร้าน (มีไม่กี่ระบบ)
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "HR" }, select: { id: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 50 });
  for (const s of systems) {
    const row = await tenantDb({ tenantId, systemId: s.id }).hrPayAdjustment.findFirst({ where, select });
    if (row) return { ...row, kind: String(row.kind), status: String(row.status) };
  }
  return null;
}

/**
 * รายการที่ผูกคอมมิชชัน CRM ในรอบจ่ายนี้ + สถานะของรอบ (ผู้บริโภค `hr.payroll.paid`)
 * C3.3-fix H4: เฉพาะรายการของพนักงานที่ **มีแถวเงินเดือน (HrPayrollItem) ในรอบนี้** — ผูก runId แต่ไม่มีแถว = ไม่มีใครได้เงิน ⇒ ห้ามนับว่าจ่ายแล้ว
 */
export async function adjustmentsOfRun(ctx: Ctx, runId: string): Promise<{ status: string | null; items: { id: string; crmCommissionId: string }[] }> {
  const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId, systemId: ctx.systemId }, select: { status: true } });
  if (!run) return { status: null, items: [] };
  const rows = await tenantDb(ctx).hrPayAdjustment.findMany({
    where: { systemId: ctx.systemId, runId, crmCommissionId: { not: null } },
    select: { id: true, crmCommissionId: true, employeeId: true },
    take: 10_000,
  });
  const paid = rows.length
    ? new Set((await tenantDb(ctx).hrPayrollItem.findMany({ where: { systemId: ctx.systemId, runId, employeeId: { in: [...new Set(rows.map((r) => r.employeeId))] } }, select: { employeeId: true }, take: 10_000 })).map((i) => i.employeeId))
    : new Set<string>();
  return { status: String(run.status), items: rows.flatMap((r) => (r.crmCommissionId && paid.has(r.employeeId) ? [{ id: r.id, crmCommissionId: r.crmCommissionId }] : [])) };
}

/**
 * ถอนรายการของคอมมิชชันที่ **ยังไม่ถูกจ่าย** (มติผู้คุมงาน B3 · S1 · S4) — ลบแบบมี guard: ต้องเป็นรายการของคอมมิชชันนี้ ·
 * ยังไม่เข้ารอบจ่าย (`runId` null) · สถานะอยู่ในชุดที่ผู้เรียกระบุ (ปริยาย PENDING เท่านั้น — HR ยังไม่อนุมัติ)
 * คืน true = ถอนแล้ว · false = HR ตัดสิน/ดึงเข้ารอบไปแล้วระหว่างนั้น (ผู้เรียกต้องหักคืนแทน)
 */
export async function withdrawCommissionAdjustment(
  ctx: Ctx,
  input: { adjustmentId: string; crmCommissionId: string; statuses?: ("PENDING" | "APPROVED")[] },
  opts: { tx?: HrDb } = {},
): Promise<boolean> {
  const where = {
    id: input.adjustmentId,
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    crmCommissionId: input.crmCommissionId,
    runId: null,
    status: { in: input.statuses && input.statuses.length ? input.statuses : (["PENDING"] as ("PENDING" | "APPROVED")[]) },
  };
  // CRM C3.3-fix (race ถอน ↔ สร้างรอบ) ▸ อ่านแถวใหม่ใต้ `FOR UPDATE` (ล็อกเดียวกับที่ createPayrollRun ถือตอนดึงรายการเข้ารอบ) แล้วลบด้วย guard
  //   เดียวกัน (runId IS NULL + สถานะ) ⇒ รอบที่ commit ก่อน = เห็น runId แล้วคืน false (ผู้เรียกหักคืนแทน) · ถอนก่อน = รอบไม่เห็นแถวนี้ ◂
  const run = async (db: HrDb) => {
    const cur = await db.$queryRaw<{ runId: string | null; status: string }[]>`
      SELECT "runId", "status"::text AS "status" FROM "HrPayAdjustment"
      WHERE "id" = ${input.adjustmentId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "crmCommissionId" = ${input.crmCommissionId}
      FOR UPDATE`;
    if (cur.length !== 1 || cur[0]!.runId !== null || !where.status.in.includes(cur[0]!.status as "PENDING" | "APPROVED")) return false;
    const n = await db.hrPayAdjustment.deleteMany({ where });
    return n.count === 1;
  };
  if (opts.tx) return run(opts.tx);
  return tenantDb(ctx).$transaction(async (t) => run(t as unknown as HrDb));
}

/**
 * ย้ายงวดของรายการคอมมิชชันที่ค้าง (รีวิวรอบ 2 S-c) — แก้ `periodKey` ในที่เดิม ด้วย guard คำสั่งเดียว:
 * รายการของคอมมิชชันนี้ · ยังไม่เข้ารอบ (`runId IS NULL`) · สถานะ PENDING หรือ APPROVED (C3.3-fix H5: รายการที่อนุมัติหลังรอบของงวดถูกสร้าง
 * ค้างถาวรเหมือนกัน — งวดเดิมมีรอบแล้ว createPayrollRun ของงวดนั้นไม่มีวันเกิดซ้ำ ⇒ ย้ายไม่เสี่ยงจ่ายซ้ำ) · งวดปลายทางต้องยังไม่มีรอบ
 */
export async function moveCommissionAdjustmentPeriod(
  ctx: Ctx,
  input: { adjustmentId: string; crmCommissionId: string; periodKey: string },
  opts: { tx?: HrDb } = {},
): Promise<boolean> {
  if (!PERIOD_RE.test(input.periodKey)) return false;
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const db = opts.tx;
  const closed = db
    ? await db.hrPayrollRun.findFirst({ where: { ...scope, periodKey: input.periodKey, ...liveRunWhere() }, select: { id: true } }) // HR H0.6 ▸ OQ-4 ◂
    : await tenantDb(ctx).hrPayrollRun.findFirst({ where: { ...scope, periodKey: input.periodKey, ...liveRunWhere() }, select: { id: true } });
  if (closed) return false;
  const where = { id: input.adjustmentId, ...scope, crmCommissionId: input.crmCommissionId, runId: null, status: { in: ["PENDING", "APPROVED"] as ("PENDING" | "APPROVED")[] } };
  const n = db ? await db.hrPayAdjustment.updateMany({ where, data: { periodKey: input.periodKey } }) : await tenantDb(ctx).hrPayAdjustment.updateMany({ where, data: { periodKey: input.periodKey } });
  return n.count === 1;
}

/** ผู้ใช้กลุ่มนี้คนไหนมีพนักงาน **active ที่มีโปรไฟล์เงินเดือน** ผูกไว้ (ตัวกรองคิว "ส่ง payroll" — มติผู้คุมงาน S3 · C3.3-fix H4 ตรงกับ payrollEmployeeOfUser) */
export async function activeLinkedUserIds(tenantId: string, userIds: string[]): Promise<string[]> {
  const ids = [...new Set(userIds.filter(Boolean))].slice(0, 1_000);
  if (!tenantId || ids.length === 0) return [];
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "HR" }, select: { id: true }, take: 50 });
  const out = new Set<string>();
  for (const sys of systems) {
    const db = tenantDb({ tenantId, systemId: sys.id });
    const rows = await db.hrEmployee.findMany({ where: { linkedUserId: { in: ids }, active: true }, select: { id: true, linkedUserId: true }, take: 1_000 });
    if (rows.length === 0) continue;
    const withProfile = new Set((await db.hrSalaryProfile.findMany({ where: { systemId: sys.id, employeeId: { in: rows.map((r) => r.id) } }, select: { employeeId: true }, take: 1_000 })).map((p) => p.employeeId));
    for (const r of rows) if (r.linkedUserId && withProfile.has(r.id)) out.add(r.linkedUserId);
  }
  return [...out];
}

/**
 * รายการของคอมมิชชันที่ "ค้าง" (มติผู้คุมงาน S4): ยังไม่เข้ารอบ แต่งวดของมันมีรอบจ่ายแล้ว ⇒ จะไม่มีวันถูกดึง
 * (รอบถูกสร้างหลังจากยื่น) — ตัวกวาดของ CRM ย้ายงวดในที่เดิมไปเดือนถัดไปที่ว่าง · C3.3-fix H5: PENDING **และ APPROVED**
 * (อนุมัติหลังรอบถูกสร้าง หรือพนักงานยังไม่มีโปรไฟล์ตอนสร้างรอบ ⇒ ไม่ถูกผูก)
 */
export async function strandedCommissionAdjustments(tenantId: string, limit = 100): Promise<CommissionAdjustmentRef[]> {
  if (!tenantId) return [];
  const systems = await tenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "HR" }, select: { id: true }, take: 50 });
  const out: CommissionAdjustmentRef[] = [];
  for (const sys of systems) {
    const db = tenantDb({ tenantId, systemId: sys.id });
    const runs = (await db.hrPayrollRun.findMany({ where: { systemId: sys.id, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey); // HR H0.6 ▸ OQ-4 ◂
    if (runs.length === 0) continue;
    const rows = await db.hrPayAdjustment.findMany({
      // C3.3-fix H5 (แทนรีวิวรอบ 2 S-c): PENDING + APPROVED ที่ยังไม่เข้ารอบในงวดที่มีรอบแล้ว (runId IS NULL = ไม่เคยถูกจ่าย)
      where: { systemId: sys.id, runId: null, crmCommissionId: { not: null }, status: { in: ["PENDING", "APPROVED"] }, periodKey: { in: runs } },
      select: { id: true, systemId: true, employeeId: true, periodKey: true, kind: true, status: true, runId: true, amountSatang: true, note: true, requestedById: true, crmCommissionId: true },
      orderBy: { id: "asc" },
      take: Math.max(1, limit - out.length),
    });
    out.push(...rows.map((r) => ({ ...r, kind: String(r.kind), status: String(r.status) })));
    if (out.length >= limit) break;
  }
  return out;
}
// ◂ CRM C3.3

// ─────────── HR H0.6 ▸ กลับรายการรอบจ่าย: ข้อความคงที่ · ประวัติคำปฏิเสธ · ตัวอ่านของ CRM (ใบ H0.6 R2 · R4 · OQ-1/5/6/8) ───────────
// ข้อความที่ reverseRun คืนถึงจอ = ชุดนี้เท่านั้น (ไม่มีข้อความดิบของ error) · ไม่มี JV = ข้อความเดิมทุกตัวอักษร (OQ-1)
const REVERSE_ALREADY = "รอบนี้กลับรายการไปแล้ว";
const REVERSE_NO_JV = "รอบนี้ยังไม่ได้ลงบัญชี — ไม่มีรายการให้กลับ (รอบที่ยังเป็นร่าง ยกเลิกได้ด้วยปุ่ม \"ลบร่าง\")";
const REVERSE_BAD_STATUS = "รอบนี้กลับรายการไม่ได้ในสถานะปัจจุบัน";
const REVERSE_JV_FAILED = "กลับรายการบัญชีไม่สำเร็จ — รอบจ่ายยังไม่ถูกกลับ";
const REVERSE_TX_FAILED = "กลับรายการไม่สำเร็จ — รอบจ่ายยังไม่ถูกกลับ กรุณาลองอีกครั้ง";
const REVERSE_OK = "กลับรายการเงินเดือนเรียบร้อย — ลง JV กลับรายการในบัญชีแล้ว";
const REVERSE_OK_NO_ACCOUNT = "กลับรายการเงินเดือนเรียบร้อย — ไม่พบระบบบัญชี จึงไม่ได้ลง JV กลับรายการ (รายการบัญชีเดิมคงอยู่)";
const LEGACY_REVERSED_BOUND_TH = "งวดนี้มีรอบจ่ายที่กลับรายการไว้ก่อนหน้า และยังมีรายการเพิ่ม/หักผูกอยู่ — ยังสร้างรอบใหม่ไม่ได้ กรุณาติดต่อผู้ดูแลระบบให้ปลดรายการก่อน"; // HR H0.6 r3 ▸ R3.2 ◂
const REVERSE_OK_JV_SKIPPED = "กลับรายการเงินเดือนเรียบร้อย — รายการบัญชีเดิมไม่อยู่ในสถานะที่ต้องกลับ จึงไม่ได้ลง JV กลับรายการ"; // HR H0.6 r2 ▸ R4 ◂
// รอคิวล็อกงวดได้ (10 คนกดพร้อมกัน = ต่อคิว) · เพดานกว้างกว่าทางอื่นเพราะกลับ JV อยู่ใน tx เดียวกัน
const REVERSE_TX_OPTS = { maxWait: 20_000, timeout: 120_000 } as const;

export type ReverseRefusalCode = "NOT_FOUND" | "ALREADY_REVERSED" | "NO_JV" | "BAD_STATUS" | "JV_REVERSE_FAILED" | "TX_FAILED" | "STALE"; // HRAPI-7 ▸ + STALE ◂
const REVERSE_TEXT: Record<ReverseRefusalCode, string> = {
  NOT_FOUND: RUN_NOT_FOUND,
  ALREADY_REVERSED: REVERSE_ALREADY,
  NO_JV: REVERSE_NO_JV,
  BAD_STATUS: REVERSE_BAD_STATUS,
  JV_REVERSE_FAILED: REVERSE_JV_FAILED,
  TX_FAILED: REVERSE_TX_FAILED,
  STALE: RUN_CHANGED, // HRAPI-7 ◂
};

type ReverseOutcome =
  | { ok: false; code: ReverseRefusalCode }
  | { ok: true; prevStatus: string; journalEntryId: string; reversalEntryId: string | null; jvReversed: boolean; jvSkipped: boolean; adjustmentIds: string[] };

/** กลับ JV ล้มใน tx — โยนเพื่อย้อนทั้ง tx แล้วแปลงเป็นข้อความคงที่ที่ reverseRun (OQ-8) · เก็บ error เดิมไว้อ่านชื่อ/รหัสเท่านั้น */
class JvReverseFailed extends Error {
  constructor(readonly inner: unknown) {
    super("JV_REVERSE_FAILED");
    this.name = "JvReverseFailed";
  }
}
/** จำนวนแถวที่ปลดไม่ตรงกับที่ล็อกไว้ (ไม่ควรเกิดใต้ FOR UPDATE) — ย้อนทั้ง tx */
class ReverseUnbindMismatch extends Error {
  constructor() {
    super("REVERSE_UNBIND_MISMATCH");
    this.name = "ReverseUnbindMismatch";
  }
}
/** ชื่อ + รหัสของ error สำหรับ log ops (ไม่มีข้อความดิบ — ข้อความของ Prisma พาค่าฟิลด์ติดมาได้ · X8) */
function reverseErrorCode(e: unknown): string {
  const inner = e instanceof JvReverseFailed ? e.inner : e;
  const name = inner instanceof Error ? inner.name : typeof inner;
  const code = inner && typeof inner === "object" && typeof (inner as { code?: unknown }).code === "string" ? (inner as { code: string }).code : "-";
  return `${e instanceof JvReverseFailed ? "JvReverseFailed:" : ""}${name}/${code}`;
}
/** คำปฏิเสธของ reverseRun — ประวัติ `hr.payroll.reverse.refused` {runId, code} (ผู้ทำ = actor · ไม่มี = SYSTEM) + ข้อความคงที่ */
async function reverseRefused(ctx: Ctx, actor: PayrollActor | undefined, runId: string, code: ReverseRefusalCode): Promise<{ ok: false; note: string; code: ReverseRefusalCode }> {
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: actor?.userId ? "USER" : "SYSTEM",
    actorId: actor?.userId ?? null,
    action: "hr.payroll.reverse.refused",
    targetType: "HrPayrollRun",
    targetId: runId || undefined,
    after: { runId: runId || null, code },
  });
  return { ok: false, note: REVERSE_TEXT[code], code };
}

export type PayAdjustmentRef = { id: string; runId: string | null; runStatus: string | null; crmCommissionId: string | null; status: string; hasItem: boolean };
/**
 * R4 · OQ-6 — รายการเพิ่ม/หักตาม id (ผู้บริโภค `hr.payroll.reversed` ของ CRM) · ผูกร้าน + ระบบ HR (tenantDb) · id ของร้าน/ระบบอื่น = หายไปเงียบ ๆ ·
 * อ่านทีละ 500 · `runStatus` = สถานะของรอบที่รายการผูกอยู่ตอนนี้ (null = ยังไม่เข้ารอบ) — ให้ CRM ข้ามรายการที่เข้ารอบที่ **จ่ายแล้ว**
 * อีกรอบ (event กลับรายการที่มาช้า ห้ามถอนสถานะ PAID ของรอบใหม่ — OQ-3)
 */
export async function adjustmentsByIds(ctx: Ctx, ids: string[], opts: { tx?: unknown } = {}): Promise<PayAdjustmentRef[]> {
  if (!ctx?.tenantId || !ctx?.systemId || !Array.isArray(ids)) return [];
  const list = [...new Set(ids.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64))].sort();
  if (list.length === 0) return [];
  // HR H0.6 r3 ▸ R3.1: ผู้เรียกส่ง tx ของตัวเองได้ (CRM อ่านสถานะ HR ใต้ล็อกแถวคอมมิชชันใน tx เดียวกัน — ไม่เปิด connection ที่สอง) ·
  //   SQL ผูก tenantId + systemId ของ HR เองทุกตาราง (tx ของผู้เรียกอาจมีขอบเขตของระบบอื่น) · hasItem = กติกา H4 ของ adjustmentsOfRun
  //   (รายการนับว่า "จ่ายในรอบนั้น" เมื่อพนักงานมีแถวในรอบนั้น) ◂
  const db = (opts.tx as Prisma.TransactionClient | undefined) ?? tenantDb(ctx);
  const rows: PayAdjustmentRef[] = [];
  for (let i = 0; i < list.length; i += 500) {
    const part = await db.$queryRaw<{ id: string; runId: string | null; crmCommissionId: string | null; status: string; runStatus: string | null; hasItem: boolean }[]>`
      SELECT a."id", a."runId", a."crmCommissionId", a."status"::text AS "status", r."status"::text AS "runStatus",
        (a."runId" IS NOT NULL AND EXISTS (
          SELECT 1 FROM "HrPayrollItem" it
          WHERE it."tenantId" = a."tenantId" AND it."systemId" = a."systemId" AND it."runId" = a."runId" AND it."employeeId" = a."employeeId")) AS "hasItem"
      FROM "HrPayAdjustment" a
      LEFT JOIN "HrPayrollRun" r ON r."id" = a."runId" AND r."tenantId" = a."tenantId" AND r."systemId" = a."systemId"
      WHERE a."tenantId" = ${ctx.tenantId} AND a."systemId" = ${ctx.systemId} AND a."id" IN (${Prisma.join(list.slice(i, i + 500))})
      ORDER BY a."id"`;
    rows.push(...part.map((r) => ({ id: r.id, runId: r.runId, runStatus: r.runId ? r.runStatus : null, crmCommissionId: r.crmCommissionId, status: r.status, hasItem: r.hasItem === true })));
  }
  return rows;
}
// ◂ HR H0.6

// HR H4.6 ▸ ทางเขียนเดียวของรายการหักจากการเบิกของ/ค่าเสียหาย (ผู้เรียก: hr/stock-charge.ts เท่านั้น) — ส่วนเพิ่มล้วน ไม่แก้บรรทัดเดิมของไฟล์นี้
//   ไฟล์นี้ยังเป็นที่เดียวที่เขียนแถว HrPayAdjustment (qc-hf-hr-privacy S-20 · F1-10) · ระบบไม่หักเอง: แถวเกิดเป็น PENDING เสมอ อนุมัติด้วย decideAdjustment เดิม
//   (1) writeStockChargeAdjustmentInTx — ใน tx ของผู้เรียก (ถือล็อก hr:stock:<ระบบ>:<คีย์>): สตางค์จำนวนเต็ม > 0 · พนักงานยังทำงาน · แหล่งที่มาไม่ซ้ำ ·
//       งวด = เดือนแรก ≥ fromPeriod ที่ยังไม่มีรอบที่มีผล (ล็อกงวดคีย์เดียวกับ createPayrollRun แล้วตรวจซ้ำ)
//   (2) cancelStockChargeAdjustmentInTx — ยังไม่เข้ารอบ: ไม่อนุมัติ/ยกเลิกในที่ (guard สถานะ · runId IS NULL · งวดเดิม · ล็อกงวดเมื่ออนุมัติแล้ว) ·
//       ผูกรอบร่าง = แจ้งให้ผู้เรียกใช้ (3) หลัง commit · ผูกรอบอนุมัติ/จ่าย/กลับรายการ = ปฏิเสธ (RUN_LOCKED — ผู้เรียกบันทึกค้างคืนนอกเงินเดือน)
//   (3) cancelStockChargeDraftAdjustment — ผูกรอบร่าง: ส่งต่อทางลบเดิม cancelBoundDraftAdjustment (ลบ + คำนวณรอบร่างใหม่ใน tx ของมันเอง) ◂
export type StockAdjustmentWrite = { employeeId: string; amountSatang: number; note: string; requestedById: string; fromPeriod: string; source: StockAdjustmentSource };
export type StockAdjustmentWriteResult = { ok: true; id: string; periodKey: string } | { ok: false; code: "INVALID" | "EMPLOYEE" | "DUPLICATE" | "NO_PERIOD" };
export async function writeStockChargeAdjustmentInTx(tx: Prisma.TransactionClient, ctx: Ctx, input: StockAdjustmentWrite): Promise<StockAdjustmentWriteResult> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  if (!Number.isSafeInteger(input.amountSatang) || input.amountSatang <= 0 || !PERIOD_RE.test(input.fromPeriod) || !input.requestedById) return { ok: false, code: "INVALID" };
  const emp = await tx.hrEmployee.findFirst({ where: { ...scope, id: input.employeeId }, select: { active: true, employmentStatus: true } });
  if (!emp || !emp.active || emp.employmentStatus === "ENDED") return { ok: false, code: "EMPLOYEE" };
  const { sourceType, sourceRef } = input.source; // HR H4.6
  const dup = await tx.hrPayAdjustment.findFirst({ where: { tenantId: ctx.tenantId, sourceType, sourceRef }, select: { id: true } }); // HR H4.6
  if (dup) return { ok: false, code: "DUPLICATE" };
  const runs = new Set((await tx.hrPayrollRun.findMany({ where: { ...scope, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey));
  let periodKey: string | null = runs.has(input.fromPeriod) ? nextRunlessPeriod(input.fromPeriod, runs) : input.fromPeriod;
  for (let i = 0; periodKey && i < 240; i += 1) {
    await lockRunPeriod(tx, ctx, periodKey);
    const taken = await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey, ...liveRunWhere() }, select: { id: true } });
    if (!taken) break;
    runs.add(periodKey);
    periodKey = nextRunlessPeriod(periodKey, runs);
  }
  if (!periodKey || runs.has(periodKey)) return { ok: false, code: "NO_PERIOD" };
  const row = await tx.hrPayAdjustment.create({
    data: { ...scope, employeeId: input.employeeId, periodKey, kind: "DEDUCTION", amountSatang: input.amountSatang, note: input.note, requestedById: input.requestedById, sourceType, sourceRef }, // HR H4.6
    select: { id: true },
  });
  return { ok: true, id: row.id, periodKey };
}
export type StockCancelOutcome = "NONE" | "REJECTED" | "CANCELLED" | "DRAFT_BOUND" | "RUN_LOCKED" | "CHANGED";
export async function cancelStockChargeAdjustmentInTx(
  tx: Prisma.TransactionClient,
  ctx: Ctx,
  id: string,
  actor: { userId: string; onlyPending?: boolean },
  now: Date,
): Promise<{ outcome: StockCancelOutcome; runId?: string }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const row = await tx.hrPayAdjustment.findFirst({ where: { ...scope, id, sourceType: "INVENTORY_ISSUE" }, select: { id: true, status: true, runId: true, periodKey: true } });
  if (!row || row.status === "REJECTED") return { outcome: "NONE" };
  if (actor.onlyPending && row.status !== "PENDING") return { outcome: "CHANGED" };
  if (!row.runId) {
    if (row.status === "APPROVED") await lockRunPeriod(tx, ctx, row.periodKey);
    const n = await tx.hrPayAdjustment.updateMany({
      where: { ...scope, id: row.id, status: row.status, runId: null, periodKey: row.periodKey },
      data: { status: "REJECTED", decidedById: actor.userId, decidedAt: now },
    });
    if (n.count !== 1) return { outcome: "CHANGED" };
    return { outcome: row.status === "PENDING" ? "REJECTED" : "CANCELLED" };
  }
  const run = await tx.hrPayrollRun.findFirst({ where: { ...scope, id: row.runId }, select: { status: true, journalEntryId: true } });
  return { outcome: run && run.status === "DRAFT" && !run.journalEntryId ? "DRAFT_BOUND" : "RUN_LOCKED", runId: row.runId };
}
export async function cancelStockChargeDraftAdjustment(ctx: Ctx, id: string, actor: PayrollActor): Promise<{ ok: boolean; reason?: string; runLocked?: boolean; runId?: string }> {
  const row = await tenantDb(ctx).hrPayAdjustment.findFirst({
    where: { id, sourceType: "INVENTORY_ISSUE" },
    select: { id: true, employeeId: true, kind: true, amountSatang: true, status: true, periodKey: true, requestedById: true, decidedById: true, runId: true },
  });
  if (!row) return { ok: true }; // ถูกลบไปแล้ว (ทางลบเดิม/ลองซ้ำ)
  if (!row.runId) return { ok: false, reason: RUN_CHANGED };
  const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { systemId: ctx.systemId, id: row.runId }, select: { id: true, periodKey: true, status: true, journalEntryId: true } });
  if (!run || run.status !== "DRAFT" || run.journalEntryId) return { ok: false, runLocked: true, runId: row.runId, reason: CANCEL_BOUND_APPROVED };
  return cancelBoundDraftAdjustment(ctx, { ...row, kind: String(row.kind), status: String(row.status) }, { id: run.id, periodKey: run.periodKey }, actor);
}
/** HR H4.6 r2 (M1): รายการหักของรายการหักค่าของที่ถอนแล้วแบบ "ค้างคืน/คืนแล้ว" — ลบ/ย้ายจากหน้าเงินเดือนไม่ได้ (ไม่งั้นพนักงานได้คืน + ไม่ถูกหัก) · อื่น = null */
export const STOCK_ADJ_LOCKED_TH = "รายการนี้มาจากการหักค่าของที่บันทึกคืนเงินพนักงานแล้ว — ลบหรือย้ายจากหน้าเงินเดือนไม่ได้ ดูที่ส่วน “หักค่าของ”";
export async function stockChargeAdjustmentLock(ctx: Ctx, adjustmentId: string): Promise<string | null> {
  const ch = await tenantDb(ctx).hrStockCharge.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, adjustmentId, withdrawOutcome: "REFUND_OWED" }, select: { id: true } });
  return ch ? STOCK_ADJ_LOCKED_TH : null;
}
/** HR H4.6 r2 (m3): งวดปลายทาง (อ่านอย่างเดียว · ก่อนตัดสต็อก) — เดือนแรก ≥ from ที่ยังไม่มีรอบที่มีผล · ไม่พบ = null (ผู้เขียนตรวจซ้ำใต้ล็อกใน tx) */
export async function stockChargeTargetPeriod(ctx: Ctx, from: string): Promise<string | null> {
  if (!PERIOD_RE.test(from)) return null;
  const runs = new Set((await tenantDb(ctx).hrPayrollRun.findMany({ where: { systemId: ctx.systemId, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey));
  return runs.has(from) ? nextRunlessPeriod(from, runs) : from;
}
// ◂ HR H4.6
// ─────────── HR H2.9 ▸ ตัวเขียนรายการปรับเงินจากคำขอ OT (sourceType OT_REQUEST · sourceRef "<otId>:<gen>") — ผู้เรียก = hr/ot.ts เท่านั้น ───────────
//   กติกา (brief R7 · R10 · มติ Q13): ผู้เรียกถือล็อกงวด hr:payroll:run:<ระบบ>:<งวด> ของงวดงาน (P0) + งวดปลายทาง (เรียงจากน้อยไปมาก) แล้วจึง hr:ot:<id>
//   และส่ง tx ของตัวเอง (ทุกคำสั่งใช้ tx นี้) · ยอดที่ควรได้ (entitled) เทียบกับ Σ แถว APPROVED ของคำขอ (OT บวก · DEDUCTION ลบ):
//     เท่ากัน ⇒ ไม่เขียนอะไร (เล่นซ้ำ/อนุมัติซ้ำ = ไม่มีแถวใหม่) ·
//     ไม่เท่า ⇒ แถว APPROVED ที่ยังไม่เข้ารอบ ⇒ REJECTED (guard runId IS NULL) · ส่วนต่าง = entitled − Σ แถวที่เข้ารอบแล้ว ⇒ แถวรุ่นใหม่
//       OT (บวก) หรือ DEDUCTION (ลบ) เกิดเป็น APPROVED (คำขอคือขั้นรออนุมัติแล้ว) ในงวดปลายทาง (ตรวจซ้ำใต้ล็อกว่ายังไม่มีรอบที่ยังมีผล)
//   ⇒ ไม่ลบ/ไม่แก้แถวที่เข้ารอบแล้วเด็ดขาด · Σ OT − Σ DEDUCTION ของแถว APPROVED = entitled เสมอ · unique sourceRef กันรุ่นซ้ำ ·
//   amount 0 ⇒ ไม่มีแถว · เงินจำนวนเต็มสตางค์ ≤ 2³¹−1 · โน้ต = ข้อความคงที่ + วันที่ไทย (ไม่มีชื่อ/ยอด)
export type OtAdjustmentWrite = {
  otRequestId: string;
  employeeId: string;
  /** ยอดที่ควรได้ทั้งหมดของคำขอตอนนี้ (สตางค์ ≥ 0 · ยกเลิก = 0) */
  entitledSatang: number;
  /** รุ่นถัดไป (= HrOtRequest.settleGen + 1) */
  nextGen: number;
  /** งวดปลายทางที่ผู้เรียกล็อกและตรวจแล้วว่ายังไม่มีรอบที่ยังมีผล */
  targetPeriod: string;
  paidMinutes: number;
  requestedById: string | null;
  decidedById: string | null;
  /** วันที่ไทยสำหรับโน้ต (เช่น "7 ก.ค. 74") */
  dateLabel: string;
  now: Date;
};
export type OtAdjustmentResult = { gen: number; created: { id: string; kind: "OT" | "DEDUCTION"; amountSatang: number; periodKey: string } | null; rejected: number };
export class OtAdjustmentConflict extends Error {
  constructor(code: string) {
    super(code);
    this.name = "OtAdjustmentConflict";
  }
}
export async function writeOtAdjustmentInTx(tx: Prisma.TransactionClient, ctx: Ctx, w: OtAdjustmentWrite): Promise<OtAdjustmentResult> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const INT = 2_147_483_647;
  if (!Number.isSafeInteger(w.entitledSatang) || w.entitledSatang < 0 || w.entitledSatang > INT) throw new OtAdjustmentConflict("OT_BAD_AMOUNT");
  if (!Number.isSafeInteger(w.nextGen) || w.nextGen < 1 || !PERIOD_RE.test(w.targetPeriod)) throw new OtAdjustmentConflict("OT_BAD_INPUT");
  const rows = await tx.hrPayAdjustment.findMany({
    where: { ...scope, employeeId: w.employeeId, sourceType: "OT_REQUEST", sourceRef: { startsWith: `${w.otRequestId}:` } },
    select: { id: true, kind: true, amountSatang: true, status: true, runId: true },
    orderBy: { id: "asc" },
  });
  const signed = (r: { kind: string; amountSatang: number }) => (r.kind === "OT" ? r.amountSatang : -r.amountSatang);
  const live = rows.filter((r) => r.status === "APPROVED");
  const all = live.reduce((a, r) => a + signed(r), 0);
  if (all === w.entitledSatang) return { gen: w.nextGen - 1, created: null, rejected: 0 };
  const unbound = live.filter((r) => r.runId === null).map((r) => r.id);
  if (unbound.length) {
    const rj = await tx.hrPayAdjustment.updateMany({ where: { ...scope, id: { in: unbound }, runId: null, status: "APPROVED" }, data: { status: "REJECTED", decidedAt: w.now } });
    if (rj.count !== unbound.length) throw new OtAdjustmentConflict("OT_ROW_CHANGED");
  }
  const bound = live.filter((r) => r.runId !== null).reduce((a, r) => a + signed(r), 0);
  const delta = w.entitledSatang - bound;
  if (delta === 0) return { gen: w.nextGen - 1, created: null, rejected: unbound.length };
  const taken = await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey: w.targetPeriod, ...liveRunWhere() }, select: { id: true } });
  if (taken) throw new OtAdjustmentConflict("OT_TARGET_TAKEN");
  const kind = delta > 0 ? "OT" : "DEDUCTION";
  const amount = Math.abs(delta);
  if (amount > INT) throw new OtAdjustmentConflict("OT_BAD_AMOUNT");
  const first = rows.length === 0;
  const row = await tx.hrPayAdjustment.create({
    data: {
      ...scope,
      employeeId: w.employeeId,
      periodKey: w.targetPeriod,
      kind,
      amountSatang: amount,
      hours: first && kind === "OT" ? w.paidMinutes / 60 : null,
      rateSatang: null,
      note: otText(first ? OT_TEXT.adjNote : OT_TEXT.revNote, { d: w.dateLabel }),
      status: "APPROVED",
      requestedById: w.requestedById,
      decidedById: w.decidedById,
      decidedAt: w.now,
      sourceType: "OT_REQUEST",
      sourceRef: `${w.otRequestId}:${w.nextGen}`,
    },
    select: { id: true },
  });
  return { gen: w.nextGen, created: { id: row.id, kind, amountSatang: amount, periodKey: w.targetPeriod }, rejected: unbound.length };
}
// ◂ HR H2.9
// ─────────── HR H3.2 ▸ รายการหักสาย/ออกก่อน/ขาดงาน (sourceType LATE_RULE/ABSENT_RULE · sourceRef "att:<งวดงาน>:<พนักงาน>:<รุ่น>") — ผู้เรียกตัวเขียน = hr/attendance-pay.ts เท่านั้น ───────────
//   ไฟล์นี้ยังเป็นที่เดียวที่สร้าง/แก้/ลบ HrPayAdjustment (qc-hf-hr-privacy S-20) · hr/attendance-pay.ts เขียนแค่หัวรายการ (HrAttendanceDeduction)
//   (1) writeAttendanceDeductionInTx — ใน tx ของผู้เรียก (ถือล็อกงวดงาน P → งวดปลายทาง (มากขึ้นเท่านั้น) → hr:attpay:<ระบบ>:<พนักงาน>:<P>):
//       ปฏิเสธแถวตามแผน (guard สถานะที่อ่านมา + runId IS NULL + กฎ + พนักงาน · count ต้องครบ) · สร้างแถวเดียว: DEDUCTION เกิดเป็น PENDING เสมอ
//       (ไม่มีการอนุมัติเอง) · ALLOWANCE = คืนเงินหักเกินของตัวเอง เกิด APPROVED (มติ Q8 · decidedById null) · ไม่แตะแถวที่เข้ารอบแล้วเด็ดขาด ·
//       รุ่น = รุ่นสูงสุดของ (พนักงาน · P · กฎ) + 1 (unique sourceRef กันซ้ำ) · งวดปลายทางต้องยังไม่มีรอบที่มีผล (ตรวจใต้ล็อก) · ไม่มี kind OT เด็ดขาด
//   (2) ด่านอนุมัติรายการ (decideAdjustment): ล็อก P ก่อนงวดของแถวเมื่อ P < งวดแถว · ตรวจลายนิ้วมือกับข้อมูลเวลาปัจจุบัน (attendance-pay.ts)
//   (3) มติผู้คุม (ปิดช่องโหว่ D1 ของ brief): รายการหักที่ APPROVED แต่ลายนิ้วมือไม่ตรงข้อมูลเวลาปัจจุบัน / งวดงานยังไม่ CURRENT ⇒ ไม่ผูกเข้ารอบ
//       (สร้างรอบ · คำนวณร่างใหม่ — รอบรุ่น 1 และ 2) และอนุมัติรอบที่ผูกไว้แล้วไม่ได้ ⇒ "ต้องคำนวณใหม่" (เป็นคุณกับพนักงาน: ไม่หักบนข้อมูลที่เปลี่ยน)
//       อ่านอย่างเดียว ไม่ถือล็อกงวดงาน (ผู้เรียกถือล็อกงวดของรอบอยู่ — ถ้าล็อก P เพิ่มจะกลับลำดับ) ⇒ ไม่มีวงรอ
const ATT_SOURCES = ["LATE_RULE", "ABSENT_RULE"] as const;
type AttSource = (typeof ATT_SOURCES)[number];
const ATT_REF_RE = /^att:(\d{4}-(?:0[1-9]|1[0-2])):/;
function isAttRow(row: { sourceType?: string | null }): boolean {
  return row.sourceType === "LATE_RULE" || row.sourceType === "ABSENT_RULE";
}
export type AttendanceAdjustmentWrite = {
  employeeId: string;
  workPeriodKey: string;
  rule: AttSource;
  reject: { id: string; status: "PENDING" | "APPROVED" }[];
  create: null | { kind: "DEDUCTION" | "ALLOWANCE"; amountSatang: number; periodKey: string; note: string };
  requestedById: string | null;
  now: Date;
};
export type AttendanceAdjustmentResult = { rejected: string[]; created: { id: string; gen: number; periodKey: string; status: "PENDING" | "APPROVED" } | null };
export class AttendanceAdjustmentConflict extends Error {
  constructor(code: string) {
    super(code);
    this.name = "AttendanceAdjustmentConflict";
  }
}
export async function writeAttendanceDeductionInTx(tx: Prisma.TransactionClient, ctx: Ctx, w: AttendanceAdjustmentWrite): Promise<AttendanceAdjustmentResult> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const INT = 2_147_483_647;
  if (!w.employeeId || !PERIOD_RE.test(w.workPeriodKey) || !(ATT_SOURCES as readonly string[]).includes(w.rule)) throw new AttendanceAdjustmentConflict("ATT_BAD_INPUT");
  const own = { ...scope, employeeId: w.employeeId, sourceType: w.rule, runId: null };
  for (const st of ["PENDING", "APPROVED"] as const) {
    const ids = w.reject.filter((r) => r.status === st).map((r) => r.id);
    if (!ids.length) continue;
    const n = await tx.hrPayAdjustment.updateMany({ where: { ...own, id: { in: ids }, status: st }, data: st === "PENDING" ? { status: "REJECTED", decidedAt: w.now } : { status: "REJECTED" } });
    if (n.count !== ids.length) throw new AttendanceAdjustmentConflict("ATT_ROW_CHANGED");
  }
  const rejected = w.reject.map((r) => r.id);
  const c = w.create;
  if (!c) return { rejected, created: null };
  if (!Number.isSafeInteger(c.amountSatang) || c.amountSatang < 1 || c.amountSatang > INT || (c.kind !== "DEDUCTION" && c.kind !== "ALLOWANCE")) throw new AttendanceAdjustmentConflict("ATT_BAD_AMOUNT");
  if (!PERIOD_RE.test(c.periodKey) || c.periodKey < w.workPeriodKey) throw new AttendanceAdjustmentConflict("ATT_BAD_INPUT");
  if (c.periodKey === w.workPeriodKey && (await leaverDraftPeriodInTx(tx, ctx, w.employeeId, c.periodKey))) return { rejected, created: await createLeaverAttRowInTx(tx, ctx, w) }; // HR H3.4 ◂ fix r3 H5: คนที่ออกในงวด P และรอบ P ยังเป็นร่าง ⇒ รายการแก้ไขอยู่งวด P (ไม่ค้างในงวดที่ไม่มีโปรไฟล์)
  const taken = await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey: c.periodKey, ...liveRunWhere() }, select: { id: true } });
  if (taken) throw new AttendanceAdjustmentConflict("ATT_TARGET_TAKEN");
  const prefix = `att:${w.workPeriodKey}:${w.employeeId}:`;
  const prev = await tx.hrPayAdjustment.findMany({ where: { ...scope, employeeId: w.employeeId, sourceType: w.rule, sourceRef: { startsWith: prefix } }, select: { sourceRef: true }, take: 10_000 });
  const gen = prev.reduce((m, r) => Math.max(m, Number(String(r.sourceRef).slice(prefix.length)) || 0), 0) + 1;
  const status = c.kind === "ALLOWANCE" ? ("APPROVED" as const) : ("PENDING" as const);
  const row = await tx.hrPayAdjustment.create({
    data: {
      ...scope,
      employeeId: w.employeeId,
      periodKey: c.periodKey,
      kind: c.kind,
      amountSatang: c.amountSatang,
      hours: null,
      rateSatang: null,
      note: c.note,
      status,
      requestedById: w.requestedById,
      decidedById: null,
      decidedAt: status === "APPROVED" ? w.now : null,
      sourceType: w.rule,
      sourceRef: `${prefix}${gen}`,
    },
    select: { id: true },
  });
  return { rejected, created: { id: row.id, gen, periodKey: c.periodKey, status } };
}
/** (2) ล็อกงวดงาน P ก่อนงวดของแถว (P < งวดแถว · P = งวดแถว ⇒ ล็อกเดียวกัน) — ลำดับ P → งวดแถว → งวดที่ย้ายไป (มากขึ้นเท่านั้น) */
async function attendanceApproveLockInTx(tx: Prisma.TransactionClient, ctx: Ctx, row: { sourceType?: string | null; sourceRef?: string | null; periodKey: string }): Promise<void> {
  if (!isAttRow(row)) return;
  const p = ATT_REF_RE.exec(String(row.sourceRef ?? ""))?.[1];
  if (p && p < row.periodKey) await lockRunPeriod(tx, ctx, p);
}
/** fix r1 (R4): งวดงานที่ tx นี้ล็อกไว้แล้ว (ผู้เรียก: create · recompute · ลบรายการในร่าง · อนุมัติรอบ) — ใช้ตรวจว่าอ่านใต้ล็อกครบ */
const ATT_HELD = new WeakMap<object, Set<string>>();
/** fix r1 (R4): ก่อนล็อกงวดของรอบ — อ่านงวดงานของรายการหักสาย/ขาดที่เกี่ยวข้อง (< งวดของรอบ) แล้วล็อกเรียงน้อย → มาก (กติกาเดียวกับทุกผู้ถือล็อกงวด) */
async function attendancePreLockInTx(tx: Prisma.TransactionClient, ctx: Ctx, runPeriod: string, runId: string | null, approve = false): Promise<void> {
  if (!PERIOD_RE.test(runPeriod)) return;
  const ps = await (await import("./attendance-pay")).attendanceWorkPeriodsInTx(tx, ctx, runPeriod, runId, approve);
  const held = ATT_HELD.get(tx) ?? new Set<string>();
  for (const p of ps) {
    if (held.has(p)) continue;
    await lockRunPeriod(tx, ctx, p);
    held.add(p);
  }
  held.add(runPeriod);
  ATT_HELD.set(tx, held);
}
/** (3) id ที่ผูกเข้ารอบไม่ได้ในชุดรายการ APPROVED — DEDUCTION ที่ต้องคำนวณใหม่ · ALLOWANCE ที่แถวหักยังไม่ถูกหักจริง (fix r1 R2b) ·
 *  fix r1 (R4): งวดงาน < งวดของรอบ ที่ไม่ได้ล็อกไว้ก่อน ⇒ ปฏิเสธทั้งคำสั่ง (lockRetry · ไม่มีอะไรถูกเขียน) */
async function attendanceUnbindableInTx(tx: Prisma.TransactionClient, ctx: Ctx, ids: string[], runPeriod: string): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const att = await tx.hrPayAdjustment.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id: { in: ids }, sourceType: { in: [...ATT_SOURCES] } }, select: { id: true } });
  if (!att.length) return new Set();
  const AP = await import("./attendance-pay");
  const held = ATT_HELD.get(tx) ?? new Set<string>();
  if ((await AP.attendanceWorkPeriodsOfInTx(tx, ctx, att.map((r) => r.id))).some((p) => p < runPeriod && !held.has(p))) throw new PayrollInputError(ATT_TEXT.lockRetry);
  return AP.attendanceStaleIdsInTx(tx, ctx, att.map((r) => r.id));
}
/** ด่านอนุมัติรอบ (ใต้ล็อกจาก attendancePreLockInTx → งวดของรอบ → แถวรอบ) — null = ผ่าน */
async function attendanceRunGateInTx(tx: Prisma.TransactionClient, ctx: Ctx, runId: string, runPeriod: string): Promise<AttendanceApproveFailCode | null> {
  return (await import("./attendance-pay")).attendanceRunGateInTx(tx, ctx, runId, runPeriod, ATT_HELD.get(tx) ?? new Set<string>([runPeriod]));
}
export type AttendanceApproveFailCode = "ATTENDANCE_STALE" | "ATTENDANCE_SYNC" | "ATTENDANCE_LOCK";
const ATT_APPROVE_TEXT: Record<string, string> = { ATTENDANCE_STALE: ATT_TEXT.runStale, ATTENDANCE_SYNC: ATT_TEXT.runSync, ATTENDANCE_LOCK: ATT_TEXT.lockRetry };
// ◂ HR H3.2

// ─────────── HR H2.11 ▸ ตัดสินรายการเพิ่ม/หัก 1 รายการในนามผู้ดู (กล่องคำขอรวม) — เนื้อของ decideAdjustmentAction ทุกขั้น: ด่าน hr.payadjust.approve +
//   canViewPayroll → สาขาของเจ้าของรายการ (แบบ payTarget) → decideAdjustment (กติกาเดิมทั้งหมด รวมกติกาที่จะเพิ่มภายในในอนาคต) → audit
//   hr.payadjust.approve|reject รูปเดียวกับ action · ไม่คัดลอกกติกาใด ๆ (Q4: action เดิมไม่เปลี่ยน — หนี้ D1) ───────────
// HR PREPROD-1 ▸ V8c: เรียกหลังการกลับรายการ commit แล้วเท่านั้น (ทุกทาง: รุ่น 1 มี JV · รุ่น 2 ไม่มีสมุด · รุ่น 2 ลงสมุด/H3.7) — ไม่ซ้อนในล็อกงวด/แถวรอบของการกลับรายการ ·
//   กลับรายการล้ม/ย้อน = ไม่ถูกเรียก · แบ่งใหม่ล้ม = การกลับรายการยังสำเร็จ (log WARN · วันลาคงแบ่งเดิม = ไม่จ่ายเกิน — แถวเพิ่มวันครั้งถัดไปแบ่งให้) ◂
async function pp1ResplitAfterReverse(ctx: Ctx, runId: string, periodKey: string): Promise<void> {
  try {
    const emps = [...new Set((await tenantDb(ctx).hrPayrollItem.findMany({ where: { runId, systemId: ctx.systemId }, select: { employeeId: true }, take: 10_000 })).map((i) => i.employeeId))];
    const { resplitAfterReverse } = await import("./leave");
    await resplitAfterReverse(ctx, emps, periodKey);
  } catch (e) {
    await logOps("WARN", "hr-payroll", "กลับรายการรอบจ่ายแล้ว แต่แบ่งส่วนลาป่วยใหม่ไม่สำเร็จ", { tenantId: ctx.tenantId, detail: `runId=${runId} systemId=${ctx.systemId} error=${reverseErrorCode(e)}` }).catch(() => undefined);
  }
}
// ◂ HR PREPROD-1
// HR PREPROD-1 ▸ V8d: ก่อนสร้าง/ดึงข้อมูลใหม่ร่างรุ่น 2 ของงวด P — แบ่งส่วนลาป่วยใหม่ (ทางลองซ้ำของ V8c) · เรียกก่อนสร้างชั่วโมงทำงานและก่อนล็อกงวด ·
//   ไม่ถือล็อกใด (ล็อกต่อพนักงานใน tx ของตัวเอง commit ก่อนกลับ) ⇒ ไม่มีวงล็อกกับการกลับรายการ/อนุมัติ/ตัดสินใบลา · ล้ม = ปฏิเสธการสร้าง/ดึงใหม่ (ไม่หักเงินเงียบ ๆ) ◂
const PP1_RESPLIT_FAILED = "แบ่งส่วนวันลาป่วยใหม่ไม่สำเร็จ — ยังไม่สร้าง/ดึงข้อมูลรอบนี้ ลองอีกครั้ง";
async function pp1ResplitForDraft(ctx: Ctx, periodKey: string): Promise<string | null> {
  try {
    const { resplitForDraft } = await import("./leave");
    await resplitForDraft(ctx, periodKey);
    return null;
  } catch (e) {
    await logOps("WARN", "hr-payroll", "ก่อนสร้างร่างรอบจ่าย แบ่งส่วนลาป่วยใหม่ไม่สำเร็จ", { tenantId: ctx.tenantId, detail: `periodKey=${periodKey} systemId=${ctx.systemId} error=${reverseErrorCode(e)}` }).catch(() => undefined);
    return PP1_RESPLIT_FAILED;
  }
}
// ◂ HR PREPROD-1
// HR PREPROD-1 ▸ R4: ผู้ดูที่จำกัดสาขาแตะรายการเงินของพนักงานนอกขอบเขตค่าจ้างไม่ได้ (ตัวตัดสินเดียว scope.inPayScope — สาขาประจำเท่านั้น ยืมตัวไม่นับ) ·
//   ไม่มีแถว/ไม่มีพนักงาน = นอกขอบเขต (ผู้เรียกตอบเหมือน "ไม่พบ") · ทุกสาขา = ไม่ตรวจที่นี่ (ข้อความเดิม) ◂
export async function payScopeBlocked(ctx: Ctx, scope: PayScope, employeeId: string | null | undefined): Promise<boolean> {
  if (isAllBranches(scope)) return false;
  const emp = employeeId ? await employeeUnitsOf(ctx, employeeId) : null;
  return !emp || !inPayScope(scope, emp.unitId);
}
// ◂ HR PREPROD-1
export async function decideAdjustmentAs(
  ctx: Ctx,
  v: { role: MembershipCtx["role"] | string; unitAccess: unknown; permissions: unknown; userId?: string | null },
  id: string,
  status: "APPROVED" | "REJECTED",
): Promise<{ ok: true; status: "APPROVED" | "REJECTED"; reason?: string } | { ok: false; reason: string }> {
  const m = { role: v?.role, unitAccess: (Array.isArray(v?.unitAccess) ? v.unitAccess : []) as string[], permissions: (v?.permissions ?? {}) as Record<string, unknown> } as MembershipCtx;
  const uid = typeof v?.userId === "string" ? v.userId.trim() : "";
  const key = status === "REJECTED" ? "hr.payadjust.reject" : "hr.payadjust.approve"; // HR-SCREENFIX-1223 ▸ B14: ไม่อนุมัติ = คีย์ของตัวเอง (เท่าหน้าเงินเดือน · decidePayAdjustmentAs) ◂
  if (!uid || !evaluate(m, { module: "hr", action: key }) || !canViewPayroll(m)) return { ok: false, reason: INBOX_TEXT.noRight };
  if (status !== "APPROVED" && status !== "REJECTED") return { ok: false, reason: "คำสั่งไม่ถูกต้อง" };
  const empId = typeof id === "string" && id ? await employeeIdOfAdjustment(ctx, id) : null;
  if (await payScopeBlocked(ctx, hrScopeOf(m), empId)) return { ok: false, reason: PAY_SCOPE_NO_ACCESS_TEXT }; // HR PREPROD-1 ▸ R4: ผู้ดูจำกัดสาขา — ไม่พบ / ยืมตัว / สาขาอื่น = คำตอบเดียวกันทุกไบต์ (ทุกสาขา = ข้อความเดิม) ◂
  if (!empId) return { ok: false, reason: "ไม่พบรายการ" };
  // r2 (hunter F2 · กันซ้อน): แถวจากคำขอ OT ตัดสินที่คำขอ OT เท่านั้น — ข้อความเดียวกับ cancelAdjustment/moveStrandedAdjustment (H2.9 r2.3)
  if (await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id, sourceType: "OT_REQUEST" }, select: { id: true } })) return { ok: false, reason: OT_TEXT.otRow };
  const emp = await employeeUnitsOf(ctx, empId);
  if (emp) {
    const t = unitTargetOf(hrScopeOf(m), emp, new Date());
    if (!t.ok) return { ok: false, reason: t.reason };
    if (!evaluate(m, { module: "hr", action: key, ...(t.unitId ? { unitId: t.unitId } : {}) })) return { ok: false, reason: INBOX_TEXT.noRight };
  }
  try {
    const res = await decideAdjustment(ctx, id, status, { userId: uid, isOwner: m.role === "OWNER" });
    if (!res.ok) return { ok: false, reason: res.reason ?? "ตัดสินรายการไม่สำเร็จ" };
    await writeAudit({
      tenantId: ctx.tenantId,
      actorId: uid,
      action: status === "APPROVED" ? "hr.payadjust.approve" : "hr.payadjust.reject",
      targetType: "HrPayAdjustment",
      targetId: id,
      ...(res.movedTo ? { before: { periodKey: res.movedFrom }, after: { periodKey: res.movedTo, reason: res.reason } } : {}),
    });
    return { ok: true, status, ...(res.reason ? { reason: res.reason } : {}) };
  } catch (e) {
    console.error("[hr.payadjust.decide]", e);
    return { ok: false, reason: "ระบบขัดข้องชั่วคราว ลองใหม่อีกครั้ง" };
  }
}
// ◂ HR H2.11

// HR H2.11 r2 ▸ งวดของกล่องคำขอรวม (อ่านอย่างเดียว · คิวรีเดียวต่อชุด ไม่ขึ้นกับจำนวนงวด): ต่องวดที่ถาม —
//   closed = มีรอบ APPROVED/PAID ของงวดนั้น (ตัวเดียวกับที่ correction.ts ปฏิเสธ "เดือนนี้อนุมัติเงินเดือนแล้ว") ·
//   target = งวดปลายทางแบบ stockChargeTargetPeriod (งวดแรก ≥ งวดนั้นที่ยังไม่มีรอบที่มีผล) ◂
export async function inboxPayrollPeriods(ctx: Ctx, periods: string[]): Promise<Map<string, { closed: boolean; target: string | null }>> {
  const ps = [...new Set((Array.isArray(periods) ? periods : []).filter((p) => typeof p === "string" && PERIOD_RE.test(p)))].sort();
  const out = new Map<string, { closed: boolean; target: string | null }>();
  if (!ps.length) return out;
  const runs = await tenantDb(ctx).hrPayrollRun.findMany({ where: { systemId: ctx.systemId, periodKey: { gte: ps[0]! } }, select: { periodKey: true, status: true }, take: 5_000 });
  const live = new Set(runs.filter((r) => r.status !== "REVERSED").map((r) => r.periodKey));
  const closed = new Set(runs.filter((r) => r.status === "APPROVED" || r.status === "PAID").map((r) => r.periodKey));
  for (const p of ps) out.set(p, { closed: closed.has(p), target: live.has(p) ? nextRunlessPeriod(p, live) : p });
  return out;
}
// ◂ HR H2.11

// HR H2.10 ▸ เบิกล่วงหน้าของพนักงานเอง (hr/self.ts "ของฉัน") — ทางเขียนแถวรายการเงินอยู่ในไฟล์นี้ที่เดียว (qc-hf-hr-privacy S-20) · มติผู้คุม r2:
//   ยื่น = ธุรกรรมเดียวใต้ล็อก hr:advance:<ร้าน>:<พนักงาน>: ไม่มีใบเปิดอื่น (PENDING หรือ APPROVED ที่ยังไม่เข้ารอบจ่าย) → งวด (เดือนนี้ไทย ถ้ายังไม่มีรอบ
//   ไม่งั้นเดือนหน้า ไม่งั้นปิด) → สร้าง PENDING ADVANCE (ผู้ยื่น = บัญชีของพนักงาน) · audit หลัง commit (ไม่มียอด/หมายเหตุ) ·
//   ยกเลิก = ใบของตัวเองที่ PENDING + ยังไม่เข้ารอบ ใต้ล็อกเดียวกัน · อนุมัติ (decideAdjustment) ADVANCE ล็อกเดียวกันแล้วตรวจ advanceApproveRefusalInTx
//   ⇒ ใบซ้ำ (แม้ยื่นทางผู้จัดการ) อนุมัติพร้อมกันไม่ได้ · ผลเป็นรหัส (ข้อความของผู้ใช้อยู่ที่ผู้เรียก) ◂
export const SELF_ADVANCE_MAX_SATANG = 5_000_000;
export const SELF_ADVANCE_NOTE_MAX = 200;
const ADVANCE_TX_OPTS = { maxWait: 20_000, timeout: 30_000 } as const;
const lockAdvance = (tx: Prisma.TransactionClient, ctx: Ctx, employeeId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`hr:advance:${ctx.tenantId}:${employeeId}`}, 0))`;
/** ใบเบิกล่วงหน้าที่ "ยังเปิด" ของพนักงาน: รออนุมัติ หรืออนุมัติแล้วแต่ยังไม่เข้ารอบจ่าย */
const openAdvanceWhere = (ctx: Ctx, employeeId: string) => ({
  tenantId: ctx.tenantId,
  systemId: ctx.systemId,
  employeeId,
  kind: "ADVANCE" as const,
  runId: null,
  status: { in: ["PENDING" as const, "APPROVED" as const] },
});
async function advanceApproveRefusalInTx(tx: Prisma.TransactionClient, ctx: Ctx, row: { id: string; employeeId: string }): Promise<string | null> {
  await lockAdvance(tx, ctx, row.employeeId);
  const others = await tx.hrPayAdjustment.count({ where: { ...openAdvanceWhere(ctx, row.employeeId), id: { not: row.id } } });
  return others > 0 ? "พนักงานคนนี้มีเบิกล่วงหน้าอีกรายการที่ยังเปิดอยู่ (รออนุมัติ หรืออนุมัติแล้วแต่ยังไม่จ่าย) — ปฏิเสธรายการที่ซ้ำก่อน" : null;
}
export type SelfAdvanceCode = "AMOUNT" | "NOTE" | "OPEN" | "CLOSED" | "NOT_FOUND";
const nextMonthKey = (p: string): string => {
  const y = Number(p.slice(0, 4));
  const m = Number(p.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};
/** ยื่นเบิกล่วงหน้าของพนักงาน (ผู้เรียกหา employeeId/requestedById จากเซสชันแล้ว) — ยอดเป็นสตางค์จำนวนเต็ม 1…5,000,000 */
export async function requestSelfAdvance(
  ctx: Ctx,
  input: { employeeId: string; requestedById: string; amountSatang: number; note?: string | null },
  opts: { now?: Date } = {},
): Promise<{ ok: true; id: string; periodKey: string } | { ok: false; code: SelfAdvanceCode }> {
  const amount = input.amountSatang;
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1 || amount > SELF_ADVANCE_MAX_SATANG) return { ok: false, code: "AMOUNT" };
  const note = typeof input.note === "string" ? input.note.trim() : "";
  if ([...note].length > SELF_ADVANCE_NOTE_MAX) return { ok: false, code: "NOTE" };
  const now = opts.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
  const thisMonth = bkkParts(now).dateStr.slice(0, 7);
  const out = await tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    await lockAdvance(tx, ctx, input.employeeId);
    if ((await tx.hrPayAdjustment.count({ where: openAdvanceWhere(ctx, input.employeeId) })) > 0) return { ok: false as const, code: "OPEN" as const };
    const live = new Set((await tx.hrPayrollRun.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, ...liveRunWhere() }, select: { periodKey: true }, take: 2_000 })).map((r) => r.periodKey));
    const periodKey = !live.has(thisMonth) ? thisMonth : !live.has(nextMonthKey(thisMonth)) ? nextMonthKey(thisMonth) : null;
    if (!periodKey) return { ok: false as const, code: "CLOSED" as const };
    const row = await tx.hrPayAdjustment.create({
      data: { tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: input.employeeId, periodKey, kind: "ADVANCE", amountSatang: amount, note: note || null, requestedById: input.requestedById },
      select: { id: true },
    });
    return { ok: true as const, id: row.id, periodKey };
  }, ADVANCE_TX_OPTS);
  if (!out.ok) return out;
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: "USER",
    actorId: input.requestedById,
    action: "hr.payadjust.request",
    targetType: "HrPayAdjustment",
    targetId: out.id,
    after: { adjustmentId: out.id, employeeId: input.employeeId, kind: "ADVANCE", periodKey: out.periodKey },
  });
  return out;
}
/** ประตูปุ่ม "ยกเลิก" ของหน้า "ของฉัน" — เงื่อนไขเดียวกับ where ของ cancelSelfAdvance ข้างล่าง */
export const selfAdvanceCancelOpen = (r: { status: string; runId: string | null; requestedById: string | null }, userId: string): boolean =>
  r.status === "PENDING" && r.runId === null && r.requestedById === userId;
/** ยกเลิกเบิกล่วงหน้าของตัวเอง — PENDING · ยังไม่เข้ารอบ · ยื่นโดยบัญชีนี้ · ของพนักงานคนนี้ (ไม่ใช่ = NOT_FOUND) */
export async function cancelSelfAdvance(ctx: Ctx, input: { id: string; employeeId: string; requestedById: string }): Promise<{ ok: true } | { ok: false; code: "NOT_FOUND" }> {
  const where = { id: input.id, tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: input.employeeId, kind: "ADVANCE" as const, status: "PENDING" as const, runId: null, requestedById: input.requestedById };
  const gone = await tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    await lockAdvance(tx, ctx, input.employeeId);
    const row = await tx.hrPayAdjustment.findFirst({ where, select: { employeeId: true, kind: true, amountSatang: true, status: true, periodKey: true, requestedById: true, decidedById: true } });
    if (!row) return null;
    const del = await tx.hrPayAdjustment.deleteMany({ where });
    return del.count === 1 ? row : null;
  }, ADVANCE_TX_OPTS);
  if (!gone) return { ok: false, code: "NOT_FOUND" };
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: input.requestedById, action: "hr.payadjust.delete", targetType: "HrPayAdjustment", targetId: input.id, before: gone });
  return { ok: true };
}
// ◂ HR H2.10

// ─────────── HR H3.4 ▸ เครื่องคิดเงินเดือนรุ่น 2 (engineVersion 2) — phase A: ข้อความคงที่ · ค่าตั้งรุ่นเครื่องต่อร้าน ───────────
// brief ledger/hr-briefs/hr-brief-H3.4.md R3 · design §2 · ทุกร้านอยู่รุ่น 1 จนกว่าเจ้าของร้านเปิดรุ่น 2 และแพลตฟอร์มมีแถวกฎหมาย ACTIVE (HQ23)
/** NA-11: รายวัน/รายชั่วโมง/คอมฯ อย่างเดียว ยังไม่เปิดในรอบรุ่น 2 (ค่าคงที่ตัวเดียวพลิกหลังนักบัญชียืนยัน) */
export const V2_VARIABLE_PAY = false;
/** ข้อความคงที่ (ไทยทุกไบต์ — brief §3 / design §5) */
export const RUN2_TEXT = {
  no: "ไม่พบรอบจ่ายนี้ หรือคุณไม่มีสิทธิ์ดู",
  engineOwner: "เฉพาะเจ้าของร้านเปลี่ยนรุ่นเครื่องคิดเงินเดือนได้",
  capRange: "เพดานรายการหักต้องอยู่ระหว่าง 0–100%",
  engineV1: "ร้านนี้ยังใช้เครื่องคิดเงินเดือนรุ่นเดิม — เจ้าของร้านเปิดรุ่นใหม่ได้ที่หน้าตั้งค่า HR",
  engineV2: "ร้านนี้ใช้เครื่องคิดเงินเดือนรุ่นใหม่แล้ว — สร้างรอบจ่ายจากหน้าเงินเดือน",
  variablePay: "ร้านนี้มีพนักงานรายวัน/รายชั่วโมง หรือรับค่าคอมฯ อย่างเดียว — เครื่องรุ่นใหม่ยังไม่รองรับจนกว่านักบัญชียืนยันวิธีหักภาษี",
  otOpen: "มีคำขอ OT ของงวดนี้ที่ยังรออนุมัติหรือยังคิดเงินไม่เสร็จ — ตัดสินคำขอ OT ก่อนสร้างหรืออนุมัติรอบ",
  ytdDraft: "มีรอบจ่ายร่างของปีภาษีเดียวกันที่จ่ายก่อนหรือวันเดียวกัน — อนุมัติหรือลบรอบนั้นก่อน",
  samePerson: "คนสร้างรอบอนุมัติรอบเดียวกันไม่ได้ — ให้ผู้อนุมัติคนอื่นหรือเจ้าของร้านอนุมัติ",
  ownPay: "รอบนี้มีเงินเดือนของคุณเอง — ให้เจ้าของร้านอนุมัติ",
  noActor: "ระบุผู้อนุมัติไม่ได้ — กรุณาเข้าสู่ระบบใหม่",
  inputsChanged: "ข้อมูลเงินเดือนเปลี่ยนหลังสร้างร่าง — กด 'ดึงข้อมูลใหม่' แล้วตรวจอีกครั้ง",
  carryBound: "ยอดหักที่ยกไปงวดถัดไปถูกดึงเข้ารอบจ่ายงวดถัดไปแล้ว — กลับรายการรอบงวดถัดไปก่อน",
  noRate: "พนักงานบางคนยังไม่มีอัตราค่าจ้าง — ตั้งเงินเดือนก่อนสร้างรอบ",
  refundV1: "รายการคืนเงิน (ไม่คิดภาษี) ใช้ได้เฉพาะร้านที่เปิดเครื่องคิดเงินเดือนรุ่นใหม่",
  confirmNo: "คุณไม่มีสิทธิ์ยืนยันชั่วโมงทำงานของสาขานี้",
  carryNote: "ยกยอดหักจากงวด {p}",
  // fix round 1 (controller F3 F4 F5 + engine switch-back)
  laterRun: "มีรอบจ่ายงวดหลังที่อนุมัติหรือจ่ายแล้ว — กลับรายการรอบงวดหลังสุดก่อน แล้วจึงกลับรายการรอบนี้",
  engineDraft: "ยังมีรอบจ่ายร่างของเครื่องรุ่นใหม่ — อนุมัติหรือลบรอบร่างนั้นก่อนเปลี่ยนกลับเป็นรุ่นเดิม",
  negativeNet: "ยอดสุทธิติดลบ: {names} — แก้รายการหักหรือค่าจ้างแล้วกด 'ดึงข้อมูลใหม่'",
  postFailed: "ลงบัญชีไม่สำเร็จ — รอบนี้กลับเป็นร่างแล้ว ยังไม่มียอดยกไปงวดถัดไป กรุณาลองอนุมัติอีกครั้ง",
  attPending: "พนักงานที่ออกในงวดนี้มีรายการหักสาย/ขาดที่รออนุมัติ — อนุมัติหรือปฏิเสธรายการนั้น แล้วกด 'ดึงข้อมูลใหม่' ก่อนอนุมัติรอบ",
  posting: "รอบนี้กำลังลงบัญชีหรือยังลงบัญชีไม่เสร็จ — รอสักครู่ หรือกดอนุมัติอีกครั้งเพื่อลงบัญชีให้เสร็จ แล้วจึงบันทึกจ่าย",
} as const;
/** คำเตือน (r2 L9 — เตือนเท่านั้น ไม่บล็อก · [U] = โปรดตรวจกับผู้เชี่ยวชาญ) — ข้อความเดียวกับ hr.run2.warn* ในไฟล์ข้อความ */
export const RUN2_WARN = {
  capRaised: "เพดานหักค่าเสียหายเกิน 10% ต่อประเภท หรือรวมเกิน 20% ของค่าจ้างงวดนั้น — ม.76 พ.ร.บ.คุ้มครองแรงงาน ให้เกินได้เฉพาะเมื่อลูกจ้างยินยอมเป็นหนังสือ (ม.77)",
  capNeedsConsent: "รายการนี้ยังไม่มีหนังสือยินยอมของลูกจ้าง จึงหักได้ไม่เกินเพดานตามกฎหมาย (10% ต่อประเภท · 20% รวม) — ส่วนที่เหลือยกไปงวดถัดไป",
  advance: "เงินเบิกค่าจ้างล่วงหน้าหักคืนจากค่าจ้างงวดนี้ได้ไม่เกินยอดสุทธิ — โปรดตรวจกับนักบัญชี/ที่ปรึกษาแรงงาน",
  ssoMin: "ค่าจ้างงวดนี้ต่ำกว่าฐานขั้นต่ำประกันสังคม ระบบจึงคิดเงินสมทบจากฐานขั้นต่ำตามกฎกระทรวง",
  shopHoliday: "วันปิดร้านไม่ใช่วันหยุดตามประเพณีที่ร้านประกาศ ลูกจ้างรายวัน/รายชั่วโมงจึงไม่ได้ค่าจ้างวันหยุด — โปรดตรวจกับที่ปรึกษาแรงงาน",
  divisor30: "ระบบคิดค่าจ้างตามสัดส่วนด้วยการหาร 30 — กฎหมายไม่ได้กำหนดตัวหารไว้ โปรดตรวจกับนักบัญชี",
  receivable: "ยอดหักที่ยังเก็บไม่ได้ของพนักงานที่ออกงวดนี้ ระบบไม่หักจากค่าจ้างงวดสุดท้ายเกินเพดาน และบันทึกเป็นลูกหนี้พนักงาน",
  consentHelp: "ทำเครื่องหมายเมื่อมีหนังสือยินยอมให้หักรายการนี้ที่ลูกจ้างลงชื่อแล้ว (ม.77) · การหักค่าเสียหายตาม ม.76(4) ใช้กับความเสียหายที่ลูกจ้างทำโดยจงใจหรือประมาทเลินเล่ออย่างร้ายแรง — โปรดตรวจกับที่ปรึกษาแรงงาน",
  ssoCommission: "ระบบนับค่าคอมมิชชันเป็นค่าจ้างฐานประกันสังคมตามตารางกฎหมาย — โปรดตรวจกับสำนักงานประกันสังคม/นักบัญชี",
  hourlyHoliday: "ค่าจ้างวันหยุดของลูกจ้างรายชั่วโมงคิดตามชั่วโมงทำงานปกติของร้าน — โปรดตรวจกับที่ปรึกษาแรงงาน",
} as const;
const ENGINE_VERSION_TH = "รุ่นเครื่องคิดเงินเดือนต้องเป็น 1 หรือ 2";
/** fix r1 F7: ข้อความคงที่ที่ปุ่มจ่าย/กลับรายการของหน้ารอบรุ่น 2 แสดงได้ (allowlist ของ ?r2=) — สำเนาของข้อความรุ่น 1 เดิม ไม่แก้ต้นฉบับ */
export const RUN2_RESULT_TEXT: Record<string, string> = {
  payNotApproved: "ต้องอนุมัติรอบก่อนจึงจ่ายได้",
  allBranches: "รอบจ่ายเงินเดือนครอบคลุมทุกสาขา — ต้องเป็นผู้ดูแลทุกสาขาจึงทำรายการได้",
  approveNoTotals: "ไม่พบยอดที่คุณเห็นบนหน้าจอ กรุณาเปิดหน้ารอบจ่ายใหม่แล้วกดอนุมัติอีกครั้ง", // HR-SCREENFIX-1223 ▸ B30 ◂
};
const ENGINE_FAILED_TH = "บันทึกรุ่นเครื่องคิดเงินเดือนไม่สำเร็จ — กรุณาลองอีกครั้ง";
const PAYROLL_SETTINGS_KEY = "hrPayroll";
const ENGINE_TX_OPTS = { maxWait: 20_000, timeout: 30_000 } as const;

/** ค่าตั้งรุ่นเครื่องของร้าน (AppSystem.settings.hrPayroll) — คีย์หาย/ผิดรูป/ผิดช่วง = ค่าตั้งต้นของคีย์นั้น (รุ่น 1 · 10 % · 20 %) */
export type PayrollEngine = { engineVersion: 1 | 2; catCapBp: number; totalCapBp: number };
const objOf = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {});
const capBpOk = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 10_000;
export function payrollEngineOf(settings: unknown): PayrollEngine {
  const o = objOf(objOf(settings)[PAYROLL_SETTINGS_KEY]);
  return {
    engineVersion: o.engineVersion === 2 ? 2 : 1,
    catCapBp: capBpOk(o.catCapBp) ? o.catCapBp : RUN_V2_DEFAULTS.catCapBp,
    totalCapBp: capBpOk(o.totalCapBp) ? o.totalCapBp : RUN_V2_DEFAULTS.totalCapBp,
  };
}
async function payrollEngineIn(db: Pick<Prisma.TransactionClient, "appSystem">, ctx: Ctx): Promise<PayrollEngine> {
  const sys = await db.appSystem.findFirst({ where: { id: ctx.systemId, tenantId: ctx.tenantId }, select: { settings: true } });
  return payrollEngineOf(sys?.settings);
}
export async function getPayrollEngine(ctx: Ctx): Promise<PayrollEngine> {
  return payrollEngineIn(tenantDb({ tenantId: ctx.tenantId }) as unknown as Pick<Prisma.TransactionClient, "appSystem">, ctx);
}

export type PayrollEngineViewer = { role: string; userId?: string | null };
export type SetPayrollEngineResult = { ok: true; engine: PayrollEngine; warnings: string[] } | { ok: false; code: "ENGINE_OWNER" | "BAD_VERSION" | "CAP_RANGE" | "LAW_MISSING" | "LAW_AMBIGUOUS" | "LAW_BAD_DAY" | "FAILED" | "ENGINE_DRAFT"; reason: string };
/**
 * R3: เปลี่ยนรุ่นเครื่อง/เพดานหักของร้าน — เจ้าของร้านเท่านั้น · เพดานจำนวนเต็ม 0–10000 bp (เกิน 10 %/20 % บันทึกได้ + คำเตือน ม.76/77) ·
 * รุ่น 2 ต้องมีชุดกฎหมาย ACTIVE ครบ ณ วันนี้ (เวลาไทย) ไม่งั้น LAW_MSG · ล็อก hr:clockpolicy:<ระบบ> (ไม่ทับค่าตั้งอื่น) · ประวัติ hr.payroll.engine ·
 * รอบที่สร้างแล้วคงรุ่นของตัวเองตลอดไป (engineVersion บนแถวรอบ)
 */
export async function setPayrollEngine(
  ctx: Ctx,
  viewer: PayrollEngineViewer,
  input: { engineVersion: unknown; catCapBp?: unknown; totalCapBp?: unknown },
  opts: { now?: Date } = {},
): Promise<SetPayrollEngineResult> {
  if (!viewer || viewer.role !== "OWNER") return { ok: false, code: "ENGINE_OWNER", reason: RUN2_TEXT.engineOwner };
  const version = input?.engineVersion;
  if (version !== 1 && version !== 2) return { ok: false, code: "BAD_VERSION", reason: ENGINE_VERSION_TH };
  for (const c of [input.catCapBp, input.totalCapBp]) if (c !== undefined && !capBpOk(c)) return { ok: false, code: "CAP_RANGE", reason: RUN2_TEXT.capRange };
  const now = opts.now ?? new Date();
  const out = await tenantDb({ tenantId: ctx.tenantId }).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    const sys = await lockHrSettings(tx, ctx); // HR-SET-1 ▸ hr:clockpolicy → แถว AppSystem · อ่านใหม่ใต้ล็อก ◂
    if (!sys) return { ok: false as const, code: "FAILED" as const, reason: ENGINE_FAILED_TH };
    if (version === 1 && (await tx.$queryRaw<{ n: number }[]>`SELECT 1 AS "n" FROM "HrPayrollRun" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "engineVersion" = 2 AND "status" = 'DRAFT'::"PayrollRunStatus" AND "inputDigest" IS NOT NULL LIMIT 1`).length > 0)
      return { ok: false as const, code: "ENGINE_DRAFT" as const, reason: RUN2_TEXT.engineDraft }; // fix r1: รอบร่างรุ่น 2 ค้างอยู่ ⇒ เปลี่ยนกลับรุ่น 1 ไม่ได้
    if (version === 2) {
      const law = await loadLawSet(lawDayOf(now), tx as unknown as Parameters<typeof loadLawSet>[1]); // ตารางกฎหมายอ่านผ่าน law.ts เท่านั้น
      if (!law.ok) return { ok: false as const, code: law.code, reason: LAW_MSG[law.code] };
    }
    const before = payrollEngineOf(sys.settings);
    const after: PayrollEngine = {
      engineVersion: version,
      catCapBp: (input.catCapBp as number | undefined) ?? before.catCapBp,
      totalCapBp: (input.totalCapBp as number | undefined) ?? before.totalCapBp,
    };
    const base = objOf(sys.settings);
    base[PAYROLL_SETTINGS_KEY] = { ...objOf(base[PAYROLL_SETTINGS_KEY]), ...after };
    const r = await writeHrSettingsKeys(tx, ctx, { [PAYROLL_SETTINGS_KEY]: base[PAYROLL_SETTINGS_KEY] }); // HR-SET-1 ▸ เปลี่ยนเฉพาะคีย์ hrPayroll ◂
    if (r.count !== 1) return { ok: false as const, code: "FAILED" as const, reason: ENGINE_FAILED_TH };
    return { ok: true as const, before, after };
  }, ENGINE_TX_OPTS);
  if (!out.ok) return out;
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: viewer.userId ? "USER" : "SYSTEM",
    actorId: viewer.userId ?? null,
    action: "hr.payroll.engine",
    targetType: "AppSystem",
    targetId: ctx.systemId,
    before: out.before,
    after: out.after,
  });
  const warnings = out.after.catCapBp > RUN_V2_DEFAULTS.catCapBp || out.after.totalCapBp > RUN_V2_DEFAULTS.totalCapBp ? [RUN2_WARN.capRaised] : [];
  return { ok: true, engine: out.after, warnings };
}
// ◂ HR H3.4

// ─────────── HR H3.4 ▸ เครื่องคิดเงินเดือนรุ่น 2 — phase B: สร้าง · สร้างใหม่ · อนุมัติ (ผู้สร้าง ≠ ผู้อนุมัติ) · ยกยอดหัก · กลับรายการ · ดูตัวอย่าง ───────────
// brief R4–R11 · R13 · design §2. ลำดับล็อก (ไม่มีวงรอ — กติกาเดียวกับ H3.2): งวดงานก่อนหน้าของรายการหักสาย/ขาด (เรียงน้อย → มาก, attendancePreLockInTx) →
//   งวดของรอบ P → แถวรอบ FOR UPDATE → แถวรายการเพิ่ม/หัก FOR UPDATE → (อนุมัติ) งวดปลายทางของยอดยกไป (> P เรียงน้อย → มาก) ·
//   ดึงชั่วโมงทำงาน (buildWorkEntrySnapshot) ทำก่อนเปิด tx ของรอบ — แต่ละหน้าถือล็อก P ของตัวเองแล้วปล่อย
// ผู้เขียนแถวรอบ/แถวพนักงาน/รายการยกยอด = ไฟล์นี้เท่านั้น · เงินทุกตัวมาจาก payroll-run-rules.ts (pure) · ตารางกฎหมายอ่านผ่าน law.ts
const H34_TX = { maxWait: 20_000, timeout: 60_000 } as const;
const H34_WAGE_KEYS = ["workMin", "paidLeaveMin", "unpaidLeaveMin", "holidayWorkMin", "holidayPaidMin", "unplannedMin"] as const;
const H34_REVIEW_CODES = ["WORKED_ON_LEAVE", "UNPLANNED", "HOLIDAY_LEAVE", "PENDING_LEAVE"] as const;
export type Run2Code =
  | "NO" | "PERIOD" | "PAYDATE" | "ENGINE_V1" | "BUILD" | "DUPLICATE" | "LEGACY" | "LAW_MISSING" | "LAW_AMBIGUOUS" | "LAW_BAD_DAY" | "NO_PROFILE" | "VARIABLE_PAY"
  | "WORK_ENTRIES" | "OT_OPEN" | "ATTENDANCE_STALE" | "ATTENDANCE_SYNC" | "ATTENDANCE_LOCK" | "YTD_DRAFT" | "NO_RATE" | "LAW" | "BIND" | "NOT_FOUND" | "NOT_DRAFT" | "DRAFT_HAS_JV"
  | "OPENING_OVERLAP" // HR H3.4-YTD ▸ R5c ◂
  | "STALE" // HRAPI-7 ▸ ยอดที่คนยืนยันเห็นไม่ตรงกับรอบแล้ว ◂
  | "RUN_LIMIT"; // HR MONEY-2 ▸ R4: ยอดของรอบ/บรรทัดบัญชีเกิน int4 ◂
class Run2Refusal extends Error {
  constructor(readonly code: Run2Code, message: string) {
    super(message);
    this.name = "Run2Refusal";
  }
}
const dupRunText = (p: string) => ["มีรอบจ่ายงวด ", p, " อยู่แล้ว — ลบหรือเลือกงวดอื่น"].join(""); // ข้อความเดียวกับรุ่น 1 ทุกตัวอักษร (ไม่ซ้ำแม่แบบในไฟล์ — qc-hr-h0.1 S4.1)
const canonJson = (v: unknown): string => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, (x as Record<string, unknown>)[k]])) : x));
const sha256Hex = (s: string): string => createHash("sha256").update(s).digest("hex");
const bkkDay = (d: Date): string => bkkParts(d).dateStr;
const H34_ATT_CODES = new Set(["ATTENDANCE_STALE", "ATTENDANCE_SYNC", "ATTENDANCE_LOCK"]);
const objH34 = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** ช่วงวันที่จ่าย + งวด (ข้อความรุ่น 1) — คืน null = ผ่าน */
function v2PeriodRefusal(periodKey: string, payDate: unknown): { code: Run2Code; reason: string } | null {
  if (!PERIOD_RE.test(periodKey)) return { code: "PERIOD", reason: PERIOD_INVALID_TH };
  if (!(payDate instanceof Date) || !Number.isFinite(payDate.getTime())) return { code: "PAYDATE", reason: PAYDATE_INVALID_TH };
  const day = bkkDay(payDate);
  const win = payDateWindow(periodKey);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < win.from || day > win.to) return { code: "PAYDATE", reason: PAYDATE_WINDOW_TH };
  return null;
}
/** HRAPI-78 ▸ N9: เหตุที่สร้างรอบของงวดนี้ไม่ได้ซึ่งรู้ได้ก่อนลงมือ (ทั้งสองรุ่น): วันจ่ายนอกช่วง · รอบที่กลับไว้ยังผูกรายการอยู่ — ใช้ทำการ์ด · ตัวสร้างตรวจซ้ำเองใต้ล็อก ◂ */
export async function payrollCreateRefusal(ctx: Ctx, periodKey: string, payDay: string): Promise<{ code: Run2Code; reason: string } | null> {
  return v2PeriodRefusal(periodKey, new Date(`${payDay}T12:00:00+07:00`)) ?? ((await legacyBoundIn(tenantDb(ctx) as unknown as Prisma.TransactionClient, ctx, periodKey)) ? { code: "LEGACY", reason: LEGACY_REVERSED_BOUND_TH } : null);
}
async function legacyBoundIn(db: Pick<Prisma.TransactionClient, "$queryRaw">, ctx: Ctx, periodKey: string): Promise<boolean> {
  return (await db.$queryRaw<{ n: number }[]>`
    SELECT 1 AS "n" FROM "HrPayAdjustment" a JOIN "HrPayrollRun" r ON r."id" = a."runId"
    WHERE r."tenantId" = ${ctx.tenantId} AND r."systemId" = ${ctx.systemId} AND r."periodKey" = ${periodKey} AND r."status" = 'REVERSED'::"PayrollRunStatus"
      AND a."tenantId" = ${ctx.tenantId} AND a."systemId" = ${ctx.systemId} LIMIT 1`).length > 0;
}
/** ดึงชั่วโมงทำงานจนครบทุกหน้า (`next` = null) — ≤ 100 หน้า · ปฏิเสธส่งต่อ */
async function buildAllWorkEntries(ctx: Ctx, viewer: PayrollEngineViewer & { unitAccess?: unknown; permissions?: unknown }, periodKey: string, now: Date): Promise<{ ok: true } | { ok: false; reason: string }> {
  let after: string | null = null;
  for (let i = 0; i < 100; i += 1) {
    const r = await buildWorkEntrySnapshot(ctx, viewer as never, { periodKey, ...(after ? { after } : {}) }, { now });
    if (!r.ok) return { ok: false, reason: r.reason };
    if (!r.next) return { ok: true };
    after = r.next;
  }
  return { ok: false, reason: WE_TEXT.approveBlocked };
}

type V2Item = { employeeId: string; result: Extract<RunItemResultV2, { ok: true }>; snapshot: Record<string, unknown> };
type V2Built = { items: V2Item[]; adjustmentIds: string[]; digest: string; totals: RunTotals };

/** OT_OPEN: คำขอ OT ของงวดที่ยังรออนุมัติ หรืออนุมัติแล้วแต่ยังคิดเงินไม่เสร็จ */
async function otOpenInTx(tx: Prisma.TransactionClient, ctx: Ctx, periodKey: string, employeeIds: string[]): Promise<boolean> {
  const b = periodBounds(periodKey)!;
  const n = await tx.hrOtRequest.count({
    where: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      employeeId: { in: employeeIds },
      date: { gte: new Date(`${b.firstDay}T00:00:00.000Z`), lte: new Date(`${b.lastDay}T00:00:00.000Z`) },
      OR: [{ status: "PENDING" }, { status: "APPROVED", OR: [{ settledAt: null }, { settleCode: { not: null } }] }],
    },
  });
  return n > 0;
}
/** YTD_DRAFT: รอบร่างอื่นของปีภาษีเดียวกันที่จ่ายก่อนหรือวันเดียวกัน (ภาษีสะสมจะผิดลำดับ) */
async function ytdDraftInTx(tx: Prisma.TransactionClient, ctx: Ctx, runId: string | null, payDate: Date): Promise<boolean> {
  const day = bkkDay(payDate);
  const drafts = await tx.hrPayrollRun.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, status: "DRAFT", ...(runId ? { id: { not: runId } } : {}) }, select: { payDate: true }, take: 500 });
  return drafts.some((r) => { const d = bkkDay(r.payDate); return d.slice(0, 4) === day.slice(0, 4) && d <= day; });
}
// HR H3.4-YTD ▸ ยอดยกมาต้นปี (brief R4 R5): ล็อก hr:ytd:<ระบบ>:<ปีภาษี> เป็นล็อกสุดท้าย (หลังงวด/แถวรอบ — ผู้บันทึกยอดยกมาและผู้ออก 50 ทวิ ถือ hr50 → hr:ytd)
//   แล้วอ่านแถวที่ยังมีผลของคนในรอบ (ปีภาษี = ปีของวันจ่ายเวลาไทย) · ผู้เรียกทุกตัวใช้ tx ของตัวเอง
type YtdOpening = LiveOpeningRow;
async function ytdOpeningsInTx(tx: Prisma.TransactionClient, ctx: Ctx, payDay: string, employeeIds: string[]): Promise<Map<string, YtdOpening>> {
  const taxYear = Number(payDay.slice(0, 4));
  await lockYtdInTx(tx, ctx, taxYear);
  return new Map((await liveOpeningsIn(tx, ctx, { taxYear, employeeIds })).map((r) => [r.employeeId, r]));
}
/** R5c (Q5): ยอดยกมาที่ครอบคลุมวันจ่ายของรอบ (วันที่ยอดถึง ≥ วันจ่าย) ⇒ นับซ้ำ */
const ytdOverlap = (m: Map<string, YtdOpening>, payDay: string): boolean => [...m.values()].some((o) => o.asOfDay >= payDay);
// ◂ HR H3.4-YTD

/**
 * แถวรุ่น 2 ของงวด — ผู้เรียกถือล็อก (งวดงานก่อนหน้า →) P (→ แถวรอบ) อยู่แล้ว · `bound` = runId ที่จะคิดซ้ำจากรายการที่ผูกแล้ว (ตอนอนุมัติ — INPUTS_CHANGED) ·
 * ไม่ส่ง = รายการ APPROVED ที่ยังไม่เข้ารอบของงวด (FOR UPDATE · ตัดรายการหักสาย/ขาดที่ต้องคำนวณใหม่ — H3.2) · ปฏิเสธ = Run2Refusal (ยังไม่เขียนอะไร)
 */
async function buildRunV2InTx(tx: Prisma.TransactionClient, ctx: Ctx, run: { periodKey: string; payDate: Date; runId: string | null; bound?: string; gates: boolean; staleRefuse?: boolean }): Promise<V2Built> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const P = run.periodKey;
  const law = await loadLawSet(lawDayOf(run.payDate), tx as unknown as Parameters<typeof loadLawSet>[1], { ssoDay: ssoLawDayOf(run.periodKey) }); // HR HF-SSO ▸ Q2: แถว SSO ตามงวดค่าจ้าง ◂
  if (!law.ok) throw new Run2Refusal(law.code, LAW_MSG[law.code]);
  const allProfiles = await tx.hrSalaryProfile.findMany({
    where: scope,
    select: { employeeId: true, baseSalarySatang: true, ssoEligible: true, personalDeductionJson: true, payType: true, dailyRateSatang: true, hourlyRateSatang: true },
    orderBy: { employeeId: "asc" },
  });
  if (!allProfiles.length) throw new Run2Refusal("NO_PROFILE", "ยังไม่มีโปรไฟล์เงินเดือน — ตั้งเงินเดือนพนักงานก่อนสร้างรอบจ่าย");
  const member = await periodMembership(tx, ctx, P, allProfiles.map((p) => p.employeeId));
  const profiles = allProfiles.filter((p) => member.included.has(p.employeeId));
  if (!profiles.length) throw new Run2Refusal("NO_PROFILE", member.exclusions.length ? noMembersText(P) : "ยังไม่มีโปรไฟล์เงินเดือน — ตั้งเงินเดือนพนักงานก่อนสร้างรอบจ่าย");
  if (!V2_VARIABLE_PAY && profiles.some((p) => p.payType !== "MONTHLY" || p.baseSalarySatang <= 0)) throw new Run2Refusal("VARIABLE_PAY", RUN2_TEXT.variablePay);
  const ids = profiles.map((p) => p.employeeId);
  if (run.gates) {
    const states = await workEntryStatesInTx(tx, ctx, P, ids);
    if (ids.some((id) => states.get(id) !== "CURRENT")) throw new Run2Refusal("WORK_ENTRIES", WE_TEXT.approveBlocked);
    if (await otOpenInTx(tx, ctx, P, ids)) throw new Run2Refusal("OT_OPEN", RUN2_TEXT.otOpen);
  }
  // รายการเพิ่ม/หัก
  let adjIds: string[];
  if (run.bound) {
    adjIds = (await tx.hrPayAdjustment.findMany({ where: { ...scope, runId: run.bound }, select: { id: true }, orderBy: { id: "asc" } })).map((a) => a.id);
  } else {
    const locked = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "HrPayAdjustment"
      WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "periodKey" = ${P}
        AND "status"::text = 'APPROVED' AND "runId" IS NULL
      ORDER BY "id" FOR UPDATE`;
    adjIds = locked.map((r) => r.id);
    const held = await attendanceUnbindableInTx(tx, ctx, adjIds, P); // H3.2: หักสาย/ขาดที่ต้องคำนวณใหม่ · คืนเงินที่แถวหักยังไม่ถูกหักจริง ⇒ ไม่ผูก
    if (held.size && run.gates && run.staleRefuse !== false) {
      const staleDed = await tx.hrPayAdjustment.count({ where: { ...scope, id: { in: [...held] }, kind: "DEDUCTION" } });
      if (staleDed > 0) throw new Run2Refusal("ATTENDANCE_STALE", ATT_TEXT.stale); // R4: รายการหักสาย/ขาดที่อนุมัติแล้วแต่ข้อมูลเวลาเปลี่ยน ⇒ ไม่สร้างรอบ (คำนวณรายการหักใหม่ก่อน)
    }
    if (held.size) adjIds = adjIds.filter((x) => !held.has(x)); // คืนเงิน (ALLOWANCE) ที่แถวหักยังไม่ถูกหักจริง ⇒ ค้างไว้รอบถัดไป (H3.2 fix r1 R2b)
  }
  const m2Held = await money2HeldRefundsInTx(tx, ctx, adjIds); // HR MONEY-2 ▸ R1: คืนเงินที่รายการหักต้นทางไม่ได้หักจริงแล้ว ⇒ ไม่ผูก (คง APPROVED) + ป้าย REFUND_HELD · ตอนอนุมัติ = ลายนิ้วมือต่าง ⇒ INPUTS_CHANGED ◂
  if (m2Held.size) adjIds = adjIds.filter((x) => !m2Held.has(x)); // HR MONEY-2 ◂
  const inSet = new Set(ids);
  const adjRows = adjIds.length
    ? (await tx.hrPayAdjustment.findMany({ where: { ...scope, id: { in: adjIds } }, select: { id: true, employeeId: true, kind: true, amountSatang: true, sourceType: true, sourceRef: true, consentAt: true }, orderBy: { id: "asc" } })).filter((a) => inSet.has(a.employeeId))
    : [];
  const stockConsent = new Set(
    adjRows.length ? (await tx.hrStockCharge.findMany({ where: { ...scope, adjustmentId: { in: adjRows.map((a) => a.id) } }, select: { adjustmentId: true, consentRef: true } })).filter((s) => !!s.consentRef).map((s) => s.adjustmentId) : [],
  );
  if (run.gates && (await ytdDraftInTx(tx, ctx, run.runId, run.payDate))) throw new Run2Refusal("YTD_DRAFT", RUN2_TEXT.ytdDraft);
  // ยอดสะสมก่อนงวด (รอบ APPROVED/PAID ปีภาษีเดียวกัน — ytdPriorV2)
  const payDay = bkkDay(run.payDate);
  const priorItems = await tx.hrPayrollItem.findMany({
    where: { ...scope, employeeId: { in: ids }, run: { status: { in: ["APPROVED", "PAID"] }, ...(run.runId ? { id: { not: run.runId } } : {}) } },
    select: { employeeId: true, runId: true, whtSatang: true, ssoEmployeeSatang: true, addSatang: true, snapshotJson: true, run: { select: { payDate: true, status: true, engineVersion: true } } },
  });
  // TAXOPT F3 ▸ รอบที่จ่ายจริงคนละปีภาษีกับวันจ่ายตามแผน (เลือก "จ่ายตามที่คำนวณไว้") นับในปีที่จ่ายจริง — ม.50(1) ภาษีหักต่อคราวที่จ่าย
  //   (skill domain-labour-payroll "วิธีหัก ม.50(1)" · CWT §8 §15 [V]) · ปีเดียวกัน = วันตามแผนเหมือนเดิม (ลำดับในปีไม่เปลี่ยน) ◂
  const paidRunIds = [...new Set(priorItems.filter((i) => i.run.status === "PAID").map((i) => i.runId))];
  const actualPaid = paidRunIds.length ? await payrollPayDatesInTx(ctx.tenantId, paidRunIds, tx as never) : new Map<string, Date>();
  const priorPayDayOf = (runId: string, planned: Date, status: string): string => {
    const plan = bkkDay(planned);
    const act = status === "PAID" ? actualPaid.get(runId) : undefined;
    if (!act) return plan;
    const a = bkkDay(act);
    return a.slice(0, 4) !== plan.slice(0, 4) ? a : plan;
  };
  const openings = await ytdOpeningsInTx(tx, ctx, payDay, ids); // HR H3.4-YTD ▸ R4: P (→ แถวรอบ) → hr:ytd · R5c ยอดยกมาที่ถึงวันจ่ายนี้ ⇒ ไม่สร้าง/คิดใหม่ ◂
  if (ytdOverlap(openings, payDay)) throw new Run2Refusal("OPENING_OVERLAP", OPENING_TEXT.OPENING_OVERLAP); // HR H3.4-YTD ◂
  // ชั่วโมงทำงาน (H3.1) + ชนิดวันหยุด + นาทีวันหยุดที่คำขอ OT จ่ายแล้ว (H2.9)
  const days = await tx.hrWorkDay.findMany({
    where: { ...scope, employeeId: { in: ids }, periodKey: P },
    select: { id: true, employeeId: true, date: true, dayClass: true, workMin: true, paidLeaveMin: true, unpaidLeaveMin: true, holidayWorkMin: true, holidayPaidMin: true, unplannedMin: true, review: true, sourcesJson: true, digest: true },
    orderBy: [{ employeeId: "asc" }, { date: "asc" }],
  });
  const holidayIds = [...new Set(days.map((d) => objH34(d.sourcesJson).holidayId).filter((x): x is string => typeof x === "string"))];
  const hKind = new Map((holidayIds.length ? await tx.hrHoliday.findMany({ where: { ...scope, id: { in: holidayIds } }, select: { id: true, kind: true } }) : []).map((h) => [h.id, h.kind]));
  const b = periodBounds(P)!;
  const ots = await tx.hrOtRequest.findMany({
    // fix r2 G3: คำขอที่ยกเลิกหลังรอบแต่ยังคงส่วน HOLIDAY_WORK (segmentsJson) นับด้วย — ไม่จ่ายนาทีเดียวกันซ้ำตอนสร้างรอบใหม่
    where: { ...scope, employeeId: { in: ids }, status: { in: ["APPROVED", "CANCELLED"] }, settledAt: { not: null }, settleCode: null, date: { gte: new Date(`${b.firstDay}T00:00:00.000Z`), lte: new Date(`${b.lastDay}T00:00:00.000Z`) } },
    select: { employeeId: true, date: true, segmentsJson: true },
  });
  const otHw = new Map<string, number>();
  for (const o of ots) {
    const segs = Array.isArray(o.segmentsJson) ? (o.segmentsJson as unknown[]) : [];
    const m = segs.reduce((s: number, x) => s + (objH34(x).cls === "HOLIDAY_WORK" && Number.isSafeInteger(objH34(x).minutes) ? (objH34(x).minutes as number) : 0), 0);
    const k = `${o.employeeId}|${dayOf(o.date)}`;
    otHw.set(k, (otHw.get(k) ?? 0) + m);
  }
  const sys = await tx.appSystem.findFirst({ where: { id: ctx.systemId, tenantId: ctx.tenantId }, select: { settings: true } });
  const engine = payrollEngineOf(sys?.settings);
  const N = normalMinutesOf(sys?.settings);
  const emps = new Map((await tx.hrEmployee.findMany({ where: { ...scope, id: { in: ids } }, select: { id: true, startDate: true, endDate: true } })).map((e) => [e.id, e]));
  const monthIndex = Number(payDay.slice(5, 7));
  const items: V2Item[] = [];
  const digestIn: unknown[] = [];
  for (const p of profiles) {
    const e = emps.get(p.employeeId);
    const dj = objH34(p.personalDeductionJson);
    const priorRows = priorItems // HR H3.4-YTD ▸ แยกแถวไว้ใช้ตัดสินคำเตือน "ยังไม่กรอกยอดยกมา" (มีรอบก่อนหน้าในปีนี้ไหม) ◂
      .filter((i) => i.employeeId === p.employeeId)
      .map((i) => {
        const snap = objH34(i.snapshotJson);
        const inc = i.run.engineVersion >= 2 ? Number(snap.whtIncomeSatang ?? 0) : Number(snap.baseSalarySatang ?? 0) + i.addSatang;
        return { runId: i.runId, payDay: priorPayDayOf(i.runId, i.run.payDate, i.run.status), status: i.run.status, whtIncomeSatang: Math.max(0, inc), whtSatang: i.whtSatang, ssoEmployeeSatang: i.ssoEmployeeSatang };
      });
    // HR H3.4-YTD ▸ R5a: ยอดสะสมก่อนงวด = รอบ APPROVED/PAID ของปี + ยอดยกมา (ปีเดียวกัน · วันที่ยอดถึง < วันจ่าย) ⇒ อยู่ใน input → อยู่ใน inputDigest ·
    //   R5b: ป้ายในแถว (snapshotJson.ytdOpening) = {id, rev} ของแถวที่ใช้ · "MISSING" (Q15) · ไม่มีคีย์ = ไม่เกี่ยว — ไม่อยู่ใน flags/ytdJson/input ⇒ ไม่มียอดยกมา = ลายนิ้วมือเดิมทุกไบต์ ◂
    const opening = openings.get(p.employeeId) ?? null;
    const prior = withOpening(ytdPriorV2(priorRows, { onDay: payDay, runId: run.runId ?? "" }), opening, { onDay: payDay });
    const ytdOpening = opening
      ? { id: opening.id, rev: opening.rev }
      : openingMissing({ payDay, periodKey: P, startDay: dayOf(e?.startDate ?? null), hasOpening: false, hasEarlierRun: priorRows.some((x) => x.runId !== run.runId && (x.status === "APPROVED" || x.status === "PAID") && x.payDay.slice(0, 4) === payDay.slice(0, 4) && x.payDay <= payDay) })
        ? "MISSING"
        : null;
    // ◂ HR H3.4-YTD
    const myDays = days.filter((d) => d.employeeId === p.employeeId);
    const input: RunItemInputV2 = {
      employeeId: p.employeeId,
      payType: p.payType as RunItemInputV2["payType"],
      baseSalarySatang: p.baseSalarySatang,
      dailyRateSatang: p.dailyRateSatang,
      hourlyRateSatang: p.hourlyRateSatang,
      ssoEligible: p.ssoEligible,
      deductions: { spouse: dj.spouse === true, children: typeof dj.children === "number" ? dj.children : 0 },
      periodKey: P,
      startDate: dayOf(e?.startDate ?? null),
      endDate: dayOf(e?.endDate ?? null),
      normalDayMin: N,
      catCapBp: engine.catCapBp,
      totalCapBp: engine.totalCapBp,
      monthIndex,
      prior,
      days: myDays.map((d) => {
        const hid = objH34(d.sourcesJson).holidayId;
        const day = dayOf(d.date)!;
        return {
          workDayId: d.id,
          day,
          dayClass: d.dayClass,
          ...(d.dayClass === "HOLIDAY" ? { holidayKind: (typeof hid === "string" ? hKind.get(hid) : undefined) ?? "PUBLIC" } : {}),
          ...Object.fromEntries(H34_WAGE_KEYS.map((k) => [k, d[k]])),
          review: [...d.review],
          otHolidayWorkMin: Math.min(1440, otHw.get(`${p.employeeId}|${day}`) ?? 0),
        };
      }),
      adjustments: adjRows
        .filter((a) => a.employeeId === p.employeeId)
        .map((a) => {
          const cls = a.sourceType === "CARRY_FORWARD" ? /:(DAMAGES|OVERPAY|ADVANCE)$/.exec(String(a.sourceRef ?? ""))?.[1] : undefined;
          return {
            id: a.id,
            kind: a.kind,
            sourceType: a.sourceType,
            amountSatang: a.amountSatang,
            consent: !!a.consentAt || stockConsent.has(a.id),
            ...(cls === "DAMAGES" || cls === "OVERPAY" ? { carryCls: cls } : {}),
          };
        }),
    };
    const r = computeRunItemV2(input, law.set as unknown as LawSetV2);
    if (!r.ok) throw r.code === "NO_RATE" ? new Run2Refusal("NO_RATE", RUN2_TEXT.noRate) : new Run2Refusal("LAW", (LAW_MSG as Record<string, string>)[r.code] ?? LAW_MSG.BAD_SATANG);
    const holidayWork = Object.fromEntries(r.lines.filter((l) => l.code === "HOLIDAY_WORK" && l.day).map((l) => [l.day as string, l.minutes ?? 0]));
    const snapshot = {
      engineVersion: 2,
      payType: p.payType,
      baseSalarySatang: p.baseSalarySatang,
      normalDayMin: N,
      catCapBp: engine.catCapBp,
      totalCapBp: engine.totalCapBp,
      lines: r.lines,
      flags: [...m2Held.values()].includes(p.employeeId) ? [...r.flags, "REFUND_HELD"] : r.flags, // HR MONEY-2 ▸ R1 ป้ายแถว ◂
      carry: r.carry,
      receivable: r.receivable,
      availableSatang: r.availableSatang,
      whtIncomeSatang: r.whtIncomeSatang,
      whtOneOffSatang: r.whtOneOffSatang,
      ssoWageSatang: r.ssoWageSatang,
      workDays: myDays.map((d) => [d.id, d.digest]),
      holidayWork,
      // fix r1 F1: นาทีทำงานวันหยุดของวัน (HrWorkDay.holidayWorkMin) — H2.9 ใช้เป็นแถบของวันนั้นตอนคิดคำขอ OT หลังรอบนี้ · ชนิดวันหยุดจาก HrHoliday
      holidayWorkDay: Object.fromEntries(myDays.filter((d) => d.holidayWorkMin > 0).map((d) => [dayOf(d.date)!, d.holidayWorkMin])),
      holidayKinds: Object.fromEntries(myDays.filter((d) => d.dayClass === "HOLIDAY").map((d) => { const hid = objH34(d.sourcesJson).holidayId; return [dayOf(d.date)!, (typeof hid === "string" ? hKind.get(hid) : undefined) ?? "PUBLIC"]; })),
      ...(ytdOpening ? { ytdOpening } : {}), // HR H3.4-YTD ▸ R5b ◂
    };
    items.push({ employeeId: p.employeeId, result: r, snapshot });
    digestIn.push({ input, workDays: myDays.map((d) => [d.id, d.digest]), ...(opening ? { ytdOpening: { id: opening.id, rev: opening.rev } } : {}) }); // HR H3.4-YTD ▸ fix round F2: ทุก rev ใหม่ของยอดยกมา (แม้แค่เดือน/วันที่) ⇒ อนุมัติต้องคิดใหม่ · ไม่มียอดยกมา = ลายนิ้วมือเดิม ◂
  }
  const totals = items.reduce(
    (t, { result: i }) => ({ gross: t.gross + i.grossSatang, ssoEmployee: t.ssoEmployee + i.ssoEmployeeSatang, ssoEmployer: t.ssoEmployer + i.ssoEmployerSatang, wht: t.wht + i.whtSatang, net: t.net + i.netSatang, add: t.add + i.addSatang, deduct: t.deduct + i.deductSatang }),
    { gross: 0, ssoEmployee: 0, ssoEmployer: 0, wht: 0, net: 0, add: 0, deduct: 0 },
  );
  const digest = sha256Hex(canonJson({ v: 2, items: digestIn, law: law.ids, payDay }));
  return { items, adjustmentIds: adjRows.map((a) => a.id), digest, totals };
}
function v2ItemData(scope: { tenantId: string; systemId: string }, it: V2Item) {
  const r = it.result;
  return {
    ...scope,
    employeeId: it.employeeId,
    grossSatang: r.grossSatang,
    ssoBaseSatang: r.ssoBaseSatang,
    ssoEmployeeSatang: r.ssoEmployeeSatang,
    ssoEmployerSatang: r.ssoEmployerSatang,
    whtSatang: r.whtSatang,
    netSatang: r.netSatang,
    addSatang: r.addSatang,
    deductSatang: r.deductSatang,
    snapshotJson: it.snapshot as Prisma.InputJsonValue,
    lawRowIds: r.lawRowIds,
    ytdJson: r.ytdJson as unknown as Prisma.InputJsonValue,
  };
}
/** เขียนรอบ (ใหม่หรือร่างเดิม) + แถวพนักงาน + ผูกรายการ (guard runId IS NULL + APPROVED · ต้องครบ) */
async function writeRunV2InTx(tx: Prisma.TransactionClient, ctx: Ctx, built: V2Built, run: { id: string | null; periodKey: string; payDate: Date; createdById: string | null }): Promise<string> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  if (await money2OverV2InTx(tx, ctx, built)) throw new Run2Refusal("RUN_LIMIT", MONEY2_TEXT.runLimit); // HR MONEY-2 ▸ R4: ก่อนเขียนอะไร (สร้าง · ดึงข้อมูลใหม่) ◂
  const t = built.totals;
  const totals = { totalGrossSatang: t.gross, totalSsoEmployeeSatang: t.ssoEmployee, totalSsoEmployerSatang: t.ssoEmployer, totalWhtSatang: t.wht, totalNetSatang: t.net, totalAddSatang: t.add, totalDeductSatang: t.deduct };
  let id = run.id;
  if (!id) {
    id = (await tx.hrPayrollRun.create({ data: { ...scope, periodKey: run.periodKey, payDate: run.payDate, status: "DRAFT", engineVersion: 2, createdById: run.createdById, inputDigest: built.digest, stepsJson: { makers: run.createdById ? [run.createdById] : [] }, ...totals }, select: { id: true } })).id;
  } else {
    // fix r2 G6: รายชื่อผู้สร้างทั้งหมดของร่างนี้ (สร้าง · ดึงข้อมูลใหม่ · ลบรายการที่ทำให้คิดใหม่) — ผู้ใดในรายชื่ออนุมัติไม่ได้ (เว้นเจ้าของร้าน) · ล้างขั้นยืนยันสาขา
    const prev = await tx.hrPayrollRun.findFirst({ where: { ...scope, id }, select: { createdById: true, stepsJson: true } });
    const makers = [...new Set([...(((objH34(prev?.stepsJson).makers as unknown[]) ?? []).filter((x): x is string => typeof x === "string")), ...(prev?.createdById ? [prev.createdById] : []), ...(run.createdById ? [run.createdById] : [])])];
    const u = await tx.hrPayrollRun.updateMany({ where: { ...scope, id, status: "DRAFT", journalEntryId: null }, data: { ...totals, createdById: run.createdById, inputDigest: built.digest, stepsJson: { makers }, note: `ดึงข้อมูลใหม่ ${bkkStamp(new Date())}` } });
    if (u.count !== 1) throw new Run2Refusal("NOT_DRAFT", RECOMPUTE_ONLY_DRAFT);
  }
  if (built.items.length) await tx.hrPayrollItem.createMany({ data: built.items.map((it) => ({ ...v2ItemData(scope, it), runId: id! })) });
  if (built.adjustmentIds.length) {
    const bound = await tx.hrPayAdjustment.updateMany({ where: { ...scope, id: { in: built.adjustmentIds }, runId: null, status: "APPROVED" }, data: { runId: id } });
    if (bound.count !== built.adjustmentIds.length) throw new Run2Refusal("BIND", `รายการปรับเงินของงวด ${run.periodKey} ถูกเปลี่ยนระหว่างสร้างรอบ — ลองสร้างรอบใหม่อีกครั้ง`);
  }
  return id;
}
const canRunV2 = (v: { role?: string; permissions?: unknown } | null | undefined): boolean =>
  !!v && (v.role === "OWNER" || canViewPayroll({ role: v.role, permissions: objH34(v.permissions) } as unknown as MembershipCtx));
type Run2Viewer = PayrollEngineViewer & { unitAccess?: unknown; permissions?: unknown };
export type CreateRunV2Result = { ok: true; id: string; employees: number } | { ok: false; code: Run2Code; reason: string };

/** R4 สร้างรอบรุ่น 2 — ลำดับปฏิเสธตาม brief · ปฏิเสธ = ไม่มีแถวรอบ/ผูกรายการ (ชั่วโมงทำงานที่ดึงก่อนเปิด tx คงอยู่ — เป็นข้อมูลของ H3.1) */
export async function createPayrollRunV2(ctx: Ctx, viewer: Run2Viewer, input: { periodKey: string; payDate: Date }, opts: { now?: Date; actor?: PayrollActor } = {}): Promise<CreateRunV2Result> {
  if (!canRunV2(viewer)) return { ok: false, code: "NO", reason: RUN2_TEXT.no };
  const periodKey = typeof input?.periodKey === "string" ? input.periodKey.trim() : "";
  const bad = v2PeriodRefusal(periodKey, input?.payDate);
  if (bad) return { ok: false, ...bad };
  if ((await getPayrollEngine(ctx)).engineVersion !== 2) return { ok: false, code: "ENGINE_V1", reason: RUN2_TEXT.engineV1 };
  const now = opts.now ?? new Date();
  const rs = await pp1ResplitForDraft(ctx, periodKey); // HR PREPROD-1 ▸ V8d: แบ่งส่วนลาป่วยใหม่ก่อนสร้างชั่วโมงทำงาน/ล็อกงวด ◂
  if (rs) return { ok: false, code: "BUILD", reason: rs }; // HR PREPROD-1 ▸ V8d ◂
  const b = await buildAllWorkEntries(ctx, viewer, periodKey, now);
  if (!b.ok) return { ok: false, code: "BUILD", reason: b.reason };
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  let out: { id: string; employees: number };
  try {
    out = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await attendancePreLockInTx(tx, ctx, periodKey, null); // H3.2: งวดงานก่อนหน้าเรียงน้อย → มาก ก่อนงวดของรอบ
      await lockRunPeriod(tx, ctx, periodKey);
      if ((await payrollEngineIn(tx, ctx)).engineVersion !== 2) throw new Run2Refusal("ENGINE_V1", RUN2_TEXT.engineV1);
      if (await tx.hrPayrollRun.findFirst({ where: { ...scope, periodKey, ...liveRunWhere() }, select: { id: true } })) throw new Run2Refusal("DUPLICATE", dupRunText(periodKey));
      const legacy = await tx.$queryRaw<{ n: number }[]>`
        SELECT 1 AS "n" FROM "HrPayAdjustment" a JOIN "HrPayrollRun" r ON r."id" = a."runId"
        WHERE r."tenantId" = ${ctx.tenantId} AND r."systemId" = ${ctx.systemId} AND r."periodKey" = ${periodKey} AND r."status" = 'REVERSED'::"PayrollRunStatus"
          AND a."tenantId" = ${ctx.tenantId} AND a."systemId" = ${ctx.systemId}
        LIMIT 1`;
      if (legacy.length) throw new Run2Refusal("LEGACY", LEGACY_REVERSED_BOUND_TH);
      const built = await buildRunV2InTx(tx, ctx, { periodKey, payDate: input.payDate, runId: null, gates: true });
      const id = await writeRunV2InTx(tx, ctx, built, { id: null, periodKey, payDate: input.payDate, createdById: opts.actor?.userId ?? viewer.userId ?? null });
      return { id, employees: built.items.length };
    }, H34_TX);
  } catch (e) {
    if (e instanceof Run2Refusal) return { ok: false, code: e.code, reason: e.message };
    if (e instanceof PayrollInputError) return { ok: false, code: "ATTENDANCE_LOCK", reason: e.message };
    throw e;
  }
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: opts.actor?.userId ?? viewer.userId ?? null, action: "hr.payroll.create", targetType: "HrPayrollRun", targetId: out.id, after: { engineVersion: 2, periodKey, items: out.employees } });
  return { ok: true, id: out.id, employees: out.employees };
}

export async function runEngineVersion(ctx: Ctx, runId: string): Promise<number | null> {
  if (typeof runId !== "string" || !runId.trim()) return null;
  // รอบที่ H3.4 สร้าง = engineVersion 2 + inputDigest · แถวรุ่น 2 ที่ไม่มีลายนิ้วมือ (ข้อมูลทดสอบของ H3.1 ที่ตั้งคอลัมน์เอง) คงทางเดิม (ด่าน H3.1/H3.2)
  const r = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId.trim(), tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { engineVersion: true, inputDigest: true } });
  return r ? (r.engineVersion === 2 && !r.inputDigest ? 1 : r.engineVersion) : null;
}
export type RecomputeV2Opts = { viewer?: Run2Viewer; now?: Date; /** HRAPI-7 ◂ */ expect?: RunExpect };
/** R5 ดึงข้อมูลใหม่ของรอบร่างรุ่น 2 = สร้างซ้ำบนรอบเดิม · ผู้กดเป็น "ผู้สร้าง" คนใหม่ · ล้างขั้นยืนยันสาขา */
async function recomputeDraftRunV2(ctx: Ctx, id: string, actor: PayrollActor, opts: RecomputeV2Opts): Promise<{ ok: true; note: string } | { ok: false; reason: string; code?: Run2Code }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const pre = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { ...scope, id }, select: { periodKey: true, status: true } }); // HR PREPROD-1 ▸ + status (V8d) ◂
  if (!pre) return { ok: false, reason: RUN_NOT_FOUND };
  if (pre.status === "DRAFT") { const rs = await pp1ResplitForDraft(ctx, pre.periodKey); if (rs) return { ok: false, reason: rs, code: "BUILD" }; } // HR PREPROD-1 ▸ V8d: แบ่งส่วนลาป่วยใหม่ก่อนดึงข้อมูลใหม่ (ไม่ใช่ร่าง = tx ด้านล่างปฏิเสธเหมือนเดิม) ◂
  if (opts.viewer) {
    const b = await buildAllWorkEntries(ctx, opts.viewer, pre.periodKey, opts.now ?? new Date());
    if (!b.ok) return { ok: false, reason: b.reason, code: "BUILD" };
  }
  let before: Snap2 | null = null;
  let after: Snap2 | null = null;
  try {
    await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await attendancePreLockInTx(tx, ctx, pre.periodKey, id);
      await lockRunPeriod(tx, ctx, pre.periodKey);
      const cur = await lockRunRow(tx, ctx, id);
      if (!cur || cur.periodKey !== pre.periodKey) throw new Run2Refusal("NOT_FOUND", RUN_CHANGED);
      if (cur.status !== "DRAFT") throw new Run2Refusal("NOT_DRAFT", RECOMPUTE_ONLY_DRAFT);
      if (cur.journalEntryId) throw new Run2Refusal("DRAFT_HAS_JV", DRAFT_HAS_JV);
      if (await runStaleInTx(tx, ctx, cur, opts.expect)) throw new Run2Refusal("STALE", RUN_CHANGED); // HRAPI-7 ◂
      const r = await rebuildRunV2InTx(tx, ctx, cur, actor?.userId ?? null);
      before = r.before;
      after = r.after;
    }, H34_TX);
  } catch (e) {
    if (e instanceof Run2Refusal) return { ok: false, reason: e.message, code: e.code };
    if (e instanceof PayrollInputError) return { ok: false, reason: e.message };
    throw e;
  }
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor?.userId ?? null, action: "hr.payroll.recompute", targetType: "HrPayrollRun", targetId: id, before, after: { ...(after ?? {}), engineVersion: 2 } });
  return { ok: true, note: `ดึงข้อมูลใหม่ ${bkkStamp(new Date())}` };
}
type Snap2 = { totalNetSatang: number; totalAddSatang: number; totalDeductSatang: number; itemCount: number };
/** สร้างร่างรุ่น 2 ซ้ำบนแถวรอบเดิม (ผู้เรียกถือ งวดงานก่อนหน้า → P → แถวรอบ) — ปลดรายการ · ลบแถวพนักงาน · สร้างใหม่ · ผู้กดเป็นผู้สร้าง ·
 *  ผู้เรียก: ดึงข้อมูลใหม่ · ลบรายการที่ผูกร่าง (cancelBoundDraftAdjustment — fix r1 F2: เดิมคิดร่างรุ่น 2 ด้วยเครื่องรุ่น 1) */
async function rebuildRunV2InTx(tx: Prisma.TransactionClient, ctx: Ctx, cur: LockedRun, makerId: string | null): Promise<{ before: Snap2; after: Snap2 }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const run = await tx.hrPayrollRun.findFirst({ where: { ...scope, id: cur.id }, select: { payDate: true } });
  const before = { totalNetSatang: cur.totalNetSatang, totalAddSatang: cur.totalAddSatang, totalDeductSatang: cur.totalDeductSatang, itemCount: await tx.hrPayrollItem.count({ where: { ...scope, runId: cur.id } }) };
  await tx.hrPayAdjustment.updateMany({ where: { ...scope, runId: cur.id }, data: { runId: null } });
  await tx.hrPayrollItem.deleteMany({ where: { ...scope, runId: cur.id } });
  // fix r2 G2: ดึงข้อมูลใหม่ = แบบรุ่น 1 — รายการหักสาย/ขาดที่ข้อมูลเวลาเปลี่ยนไม่ถูกผูก (ค้างไว้ให้ "คำนวณรายการหักสาย/ขาด" แทนที่) แทนการปฏิเสธ (ไม่วนตาย)
  const built = await buildRunV2InTx(tx, ctx, { periodKey: cur.periodKey, payDate: run!.payDate, runId: cur.id, gates: true, staleRefuse: false });
  await writeRunV2InTx(tx, ctx, built, { id: cur.id, periodKey: cur.periodKey, payDate: run!.payDate, createdById: makerId });
  return { before, after: { totalNetSatang: built.totals.net, totalAddSatang: built.totals.add, totalDeductSatang: built.totals.deduct, itemCount: built.items.length } };
}
async function isRunV2InTx(tx: Prisma.TransactionClient, ctx: Ctx, runId: string): Promise<boolean> {
  const r = await tx.hrPayrollRun.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id: runId }, select: { engineVersion: true, inputDigest: true } });
  return !!r && r.engineVersion === 2 && !!r.inputDigest;
}

export type ApproveV2Code = "NO_ACTOR" | "SAME_PERSON" | "OWN_PAY" | "OT_OPEN" | "YTD_DRAFT" | "INPUTS_CHANGED" | "LAW";
const RUN2_APPROVE_TEXT: Record<string, string> = {
  NO_ACTOR: RUN2_TEXT.noActor, SAME_PERSON: RUN2_TEXT.samePerson, OWN_PAY: RUN2_TEXT.ownPay, OT_OPEN: RUN2_TEXT.otOpen, YTD_DRAFT: RUN2_TEXT.ytdDraft, INPUTS_CHANGED: RUN2_TEXT.inputsChanged,
};
const CARRY_KIND: Record<string, "ADVANCE" | "DEDUCTION"> = { ADVANCE: "ADVANCE", DAMAGES: "DEDUCTION", OVERPAY: "DEDUCTION" };
/** ยกยอดหักที่ยังเก็บไม่ได้ไปงวดเปิดถัดไป (ไม่ทำกับงวดสุดท้ายของคนที่ออก — receivable คงอยู่ในแถวพนักงาน) · ล็อกงวดปลายทาง (> P) */
type CarryPlan = { employeeId: string; cls: string; amountSatang: number; consent: boolean }[];
/** แผนยอดยกไป (อ่านอย่างเดียว · หลัง claim แถวพนักงาน/รายการผูกของรอบนิ่งแล้ว) — fix r1 F6 หนังสือยินยอมต่อประเภท (stock-charge consentRef นับ) */
async function planCarryRows(ctx: Ctx, runId: string): Promise<CarryPlan> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const db = tenantDb(ctx);
  const items = await db.hrPayrollItem.findMany({ where: { ...scope, runId }, select: { employeeId: true, snapshotJson: true } });
  const carries = items.flatMap((i) => ((objH34(i.snapshotJson).carry as { cls: string; amountSatang: number }[] | undefined) ?? []).filter((c) => c.amountSatang > 0).map((c) => ({ employeeId: i.employeeId, ...c })));
  if (!carries.length) return [];
  const bound = await db.hrPayAdjustment.findMany({ where: { ...scope, runId, kind: { in: ["ADVANCE", "DEDUCTION"] } }, select: { id: true, employeeId: true, kind: true, sourceType: true, sourceRef: true, consentAt: true } });
  const stockOk = new Set((bound.length ? await db.hrStockCharge.findMany({ where: { ...scope, adjustmentId: { in: bound.map((b) => b.id) } }, select: { adjustmentId: true, consentRef: true } }) : []).filter((x) => !!x.consentRef).map((x) => x.adjustmentId));
  const clsOf = (a: { kind: string; sourceType: string | null; sourceRef: string | null }): string | null =>
    a.kind === "ADVANCE" ? "ADVANCE" : a.sourceType === "LATE_RULE" || a.sourceType === "ABSENT_RULE" ? null : a.sourceType === "CARRY_FORWARD" ? (/:(DAMAGES|OVERPAY)$/.exec(String(a.sourceRef ?? ""))?.[1] ?? "DAMAGES") : a.sourceType && ["CRM_COMMISSION", "POS_SALE_LINE", "OT_REQUEST"].includes(a.sourceType) ? "OVERPAY" : "DAMAGES";
  return carries.map((c) => {
    const src = bound.filter((a) => a.employeeId === c.employeeId && clsOf(a) === c.cls);
    return { employeeId: c.employeeId, cls: c.cls, amountSatang: c.amountSatang, consent: src.length > 0 && src.every((a) => !!a.consentAt || stockOk.has(a.id)) };
  });
}
/** เขียนยอดยกไปใน tx สุดท้าย (อาจเปิดบนขอบเขตระบบบัญชี ⇒ SQL ผูก tenantId + systemId ของ HR เองทุกคำสั่ง) · ล็อกงวดปลายทาง (> P เรียงน้อย → มาก) ·
 *  idempotent: มีแถว cf:<runId>: แล้ว = ไม่เขียนซ้ำ (fix r2 G5) */
async function writeCarryRowsInTx(tx: Prisma.TransactionClient, ctx: Ctx, run: { id: string; periodKey: string }, approverId: string, plan: CarryPlan): Promise<string[]> {
  if (!plan.length) return [];
  const have = await tx.$queryRaw<{ n: number }[]>`SELECT 1 AS "n" FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "sourceType"::text = 'CARRY_FORWARD' AND "sourceRef" LIKE ${`cf:${run.id}:%`} LIMIT 1`;
  if (have.length) return [];
  let target: string | null = null;
  for (let i = 0; i < 36; i += 1) {
    const live = await tx.$queryRaw<{ p: string }[]>`SELECT "periodKey" AS "p" FROM "HrPayrollRun" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "status" <> 'REVERSED'::"PayrollRunStatus"`;
    const want = nextRunlessPeriod(run.periodKey, new Set(live.map((r) => r.p)));
    if (!want) throw new Run2Refusal("BIND", RUN_CHANGED);
    if (want === target) break;
    await lockRunPeriod(tx, ctx, want); // งวดปลายทาง > P เรียงน้อย → มาก (มากขึ้นเท่านั้น)
    target = want;
  }
  const note = RUN2_TEXT.carryNote.replace("{p}", run.periodKey);
  const ids: string[] = [];
  for (const c of plan) {
    const id = `cf${randomUUID().replace(/-/g, "")}`;
    await tx.$executeRaw`
      INSERT INTO "HrPayAdjustment" ("id", "tenantId", "systemId", "employeeId", "periodKey", "kind", "amountSatang", "note", "status", "requestedById", "decidedById", "decidedAt", "sourceType", "sourceRef", "consentAt", "consentById", "createdAt")
      VALUES (${id}, ${ctx.tenantId}, ${ctx.systemId}, ${c.employeeId}, ${target!}, ${CARRY_KIND[c.cls] ?? "DEDUCTION"}::"HrPayItemKind", ${c.amountSatang}, ${note}, 'APPROVED'::"HrPayItemStatus", ${approverId}, NULL,
        (now() AT TIME ZONE 'UTC'), 'CARRY_FORWARD'::"HrPaySource", ${`cf:${run.id}:${c.employeeId}:${c.cls}`}, ${c.consent ? new Date() : null}, ${c.consent ? approverId : null}, (now() AT TIME ZONE 'UTC'))`;
    ids.push(id);
  }
  return ids;
}

/** R6 อนุมัติรอบรุ่น 2 — ผู้สร้าง ≠ ผู้อนุมัติ (เว้นเจ้าของร้าน) · เงินเดือนตัวเอง = เจ้าของร้านอนุมัติ · ด่านใต้ล็อก → claim → ผูกชั่วโมง → ยกยอด → JV เดิม */
/** ช่องทดสอบเท่านั้น (fix r1 F3): ทำให้การลงบัญชีล้ม — ส่งได้ทางอาร์กิวเมนต์ที่ 5 ของ approveRun จากโค้ด service/ข้อสอบเท่านั้น (action ไม่ส่ง) */
export type ApproveTestHooks = { __failJournal?: boolean; __failFinal?: boolean; __beforeFinal?: () => Promise<void> };
async function approveRunV2(ctx: Ctx, runId: string, expect: ApproveExpect | undefined, actor: PayrollActor | undefined, hooks: ApproveTestHooks = {}): Promise<{ ok: boolean; note: string; code?: ApproveFailCode }> {
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const fail = async (code: string, note: string) => {
    await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor?.userId ?? null, action: "hr.payroll.approve.refused", targetType: "HrPayrollRun", targetId: runId, after: { code, engineVersion: 2 } });
    return { ok: false, note, code: code as ApproveFailCode };
  };
  if (!actor?.userId) return fail("NO_ACTOR", RUN2_TEXT.noActor);
  type R = { code: "OK" } | { code: "RETRY_FINAL" } | { code: string; note: string };
  let r: R;
  try {
    r = await tenantDb(ctx).$transaction(async (t): Promise<R> => {
      const tx = t as unknown as Prisma.TransactionClient;
      const per = await tx.hrPayrollRun.findFirst({ where: { ...scope, id: runId }, select: { periodKey: true } });
      if (!per) return { code: "NOT_FOUND", note: RUN_NOT_FOUND };
      await attendancePreLockInTx(tx, ctx, per.periodKey, runId, true);
      await lockRunPeriod(tx, ctx, per.periodKey);
      const cur = await lockRunRow(tx, ctx, runId);
      if (!cur) return { code: "NOT_FOUND", note: RUN_NOT_FOUND };
      if (cur.status !== "DRAFT") {
        // fix r2 G5: อนุมัติแล้วแต่ปิดงานไม่สำเร็จ (ยังไม่ลงบัญชี/ยกยอด) ⇒ ลองปิดงานซ้ำได้ — ไม่ลงบัญชีซ้ำ (ปิดงานเป็นธุรกรรมเดียว idempotent)
        if ((cur.status === "APPROVED" || cur.status === "PAID") && !(await runFinalizedInTx(tx, ctx, runId))) return { code: "RETRY_FINAL" };
        return { code: "NOT_DRAFT", note: APPROVE_NOT_DRAFT };
      }
      if (cur.journalEntryId) return { code: "DRAFT_HAS_JV", note: APPROVE_DRAFT_HAS_JV };
      const run = (await tx.hrPayrollRun.findFirst({ where: { ...scope, id: runId }, select: { createdById: true, payDate: true, inputDigest: true, stepsJson: true } }))!;
      const makers = new Set([...(((objH34(run.stepsJson).makers as unknown[]) ?? []).filter((x): x is string => typeof x === "string")), ...(run.createdById ? [run.createdById] : [])]);
      if (makers.has(actor.userId!) && !actor.isOwner) return { code: "SAME_PERSON", note: RUN2_TEXT.samePerson }; // fix r2 G6: ทุกคนที่เคยสร้าง/คิดร่างนี้ใหม่
      const empIds = (await tx.hrPayrollItem.findMany({ where: { ...scope, runId }, select: { employeeId: true } })).map((i) => i.employeeId);
      if (!actor.isOwner && (await tx.hrEmployee.count({ where: { ...scope, id: { in: empIds }, linkedUserId: actor.userId } })) > 0) return { code: "OWN_PAY", note: RUN2_TEXT.ownPay };
      if (expect !== undefined) {
        const actual = await runActual(tx, ctx, cur);
        const stale = !Number.isSafeInteger(expect.totalNetSatang) || !Number.isSafeInteger(expect.itemCount) || actual.net !== expect.totalNetSatang || actual.items !== expect.itemCount ||
          (expect.totalGrossSatang !== undefined && actual.gross !== expect.totalGrossSatang) || (expect.itemsDigest !== undefined && actual.digest !== expect.itemsDigest);
        if (stale) return { code: "STALE", note: APPROVE_STALE };
      }
      const we = await workEntriesApproveCheckInTx(tx, ctx, { runId, periodKey: cur.periodKey });
      if (!we.ok) return { code: "WORK_ENTRIES", note: WE_TEXT.approveBlocked };
      if (await otOpenInTx(tx, ctx, cur.periodKey, empIds)) return { code: "OT_OPEN", note: RUN2_TEXT.otOpen };
      const att = await attendanceRunGateInTx(tx, ctx, runId, cur.periodKey);
      if (att) return { code: att, note: ATT_APPROVE_TEXT[att] ?? ATT_TEXT.runSync };
      if (await ytdDraftInTx(tx, ctx, runId, run.payDate)) return { code: "YTD_DRAFT", note: RUN2_TEXT.ytdDraft };
      let digest: string;
      try {
        digest = (await buildRunV2InTx(tx, ctx, { periodKey: cur.periodKey, payDate: run.payDate, runId, bound: runId, gates: false })).digest;
      } catch (e) {
        if (e instanceof Run2Refusal) return { code: "INPUTS_CHANGED", note: RUN2_TEXT.inputsChanged };
        throw e;
      }
      if (digest !== run.inputDigest) return { code: "INPUTS_CHANGED", note: RUN2_TEXT.inputsChanged };
      // fix r3 H5: รายการหักสาย/ขาดที่อนุมัติแล้วของงวดนี้แต่ยังไม่ผูก (เช่น คนที่ออกในงวด — รายการแก้ไขอยู่งวดเดิม) ⇒ ต้องดึงข้อมูลใหม่ก่อน (ไม่ปล่อยค้างหลังอนุมัติ)
      {
        // merge-round minor A: refuse whenever any candidate row is bindable (candidates > rows held as stale/waiting) — one stale + one bindable must not approve
        const cand = (await tx.hrPayAdjustment.findMany({ where: { ...scope, periodKey: cur.periodKey, status: "APPROVED", runId: null, kind: "DEDUCTION", sourceType: { in: ["LATE_RULE", "ABSENT_RULE"] }, employeeId: { in: empIds } }, select: { id: true } })).map((x) => x.id);
        if (cand.length > 0 && cand.length > (await attendanceUnbindableInTx(tx, ctx, cand, cur.periodKey)).size) return { code: "INPUTS_CHANGED", note: RUN2_TEXT.inputsChanged };
        // merge-round minor B: a leaver's corrected deduction still PENDING in P (H3.2's gate counts PENDING as settled) ⇒ refuse until it is decided + rebuilt
        const pb = periodBounds(cur.periodKey);
        const leaverIds = (await tx.hrEmployee.findMany({ where: { ...scope, id: { in: empIds }, endDate: { lte: new Date(`${pb?.lastDay ?? "9999-12-31"}T00:00:00.000Z`) } }, select: { id: true } })).map((e) => e.id);
        if (leaverIds.length && (await tx.hrPayAdjustment.count({ where: { ...scope, periodKey: cur.periodKey, status: "PENDING", kind: "DEDUCTION", sourceType: { in: ["LATE_RULE", "ABSENT_RULE"] }, employeeId: { in: leaverIds } } })) > 0)
          return { code: "ATTENDANCE_PENDING", note: RUN2_TEXT.attPending };
      }
      const negative = await tx.hrPayrollItem.count({ where: { ...scope, runId, netSatang: { lt: 0 } } });
      if (negative > 0) {
        // fix r1 F4: ข้อความคงที่บอกชื่อพนักงานที่สุทธิติดลบ (เจ้าของแก้ได้ตรงคน)
        const negIds = (await tx.hrPayrollItem.findMany({ where: { ...scope, runId, netSatang: { lt: 0 } }, select: { employeeId: true } })).map((i) => i.employeeId);
        const names = (await tx.hrEmployee.findMany({ where: { ...scope, id: { in: negIds } }, select: { name: true }, orderBy: { name: "asc" } })).map((e) => e.name);
        return { code: "NEGATIVE_NET", note: RUN2_TEXT.negativeNet.replace("{names}", names.join(", ") || String(negative)) };
      }
      const claim = await tx.hrPayrollRun.updateMany({
        where: { ...scope, id: runId, status: "DRAFT", journalEntryId: null, ...(expect !== undefined ? { totalNetSatang: expect.totalNetSatang } : {}), items: { none: { netSatang: { lt: 0 } } } },
        data: { status: "APPROVED", approvedById: actor.userId, approvedAt: new Date() },
      });
      if (claim.count !== 1) return { code: "NOT_DRAFT", note: APPROVE_NOT_DRAFT };
      await bindWorkEntriesToRunInTx(tx, ctx, { runId, periodKey: cur.periodKey });
      // fix r1 F3 (ทาง a): ยอดยกไปเขียนหลังลงบัญชีสำเร็จเท่านั้น (ใน tx สุดท้ายที่ผูก journalEntryId) — ลงบัญชีล้ม = ไม่มียอดยกไปให้ใครผูกซ้ำ
      return { code: "OK" };
    }, H34_TX);
  } catch (e) {
    if (e instanceof PayrollInputError) return fail("ATTENDANCE_LOCK", e.message);
    if (e instanceof Run2Refusal) return fail(e.code, e.message);
    throw e;
  }
  if (r.code !== "OK" && r.code !== "RETRY_FINAL") return fail(r.code, (r as { note: string }).note);
  if (actor.userId) return finalizeRunV2H37(ctx, runId, { userId: actor.userId, isOwner: actor.isOwner }, hooks); // HR H3.7 ▸ ธุรกรรมสุดท้ายรุ่น 2: สมุดที่เชื่อม (ไม่ใช่ระบบบัญชีแรก) · ตั้งค้างจ่าย 13 แถว · คีย์กันซ้ำ ◂
  const db = tenantDb(ctx);
  const run = await db.hrPayrollRun.findFirst({ where: { id: runId } });
  if (!run) return { ok: false, note: RUN_NOT_FOUND, code: "NOT_FOUND" };
  const v1book = await payrollV1BookOf(ctx); // audit 1214 กลาง 18 ▸ ตามการเชื่อม/สวิตช์ (เดิมระบบ ACCOUNT ตัวแรก) ◂
  const acct = v1book.id ? { id: v1book.id } : null;
  const plan = await planCarryRows(ctx, runId);
  // fix r2 G5: ธุรกรรมสุดท้ายเดียว (บนขอบเขตระบบบัญชีเมื่อมี — เหมือน reverseRun): ล็อก P → ลงบัญชี (tx เดียวกัน) → ผูก journalEntryId
  //   (รอบต้อง APPROVED/PAID และยังไม่มี JV — idempotent) → ยอดยกไป (SQL ผูก HR) · ล้มตรงไหน = ย้อนทั้งหมด (ไม่มี JV กำพร้า · ไม่มียอดยกไปครึ่งทาง)
  let ids: string[] = [];
  let entryId: string | null = null;
  try {
    if (hooks.__beforeFinal) await hooks.__beforeFinal();
    const work = async (t: unknown) => {
      const tx = t as Prisma.TransactionClient;
      await lockRunPeriod(tx, ctx, run.periodKey);
      if (hooks.__failJournal) throw new Error("test: journal post failed");
      const posted = acct
        ? (await postPayrollV1KeyedJV( // audit 1214 RV3 (M1) ▸ เดิม postPayrollJV ไม่มีคีย์ ⇒ ไม่มีเครื่องหมายเงินเดือน · คีย์รอบ = ผูกไม่สำเร็จแล้วกดใหม่ใช้ใบเดิม (แบบ :1225) ◂
            { tenantId: ctx.tenantId, systemId: acct.id },
            runId,
            { payDate: run.payDate, periodKey: run.periodKey, grossSatang: run.totalGrossSatang, ssoEmployeeSatang: run.totalSsoEmployeeSatang, ssoEmployerSatang: run.totalSsoEmployerSatang, whtSatang: run.totalWhtSatang, netSatang: run.totalNetSatang },
            tx as never,
          )).entryId
        : null;
      const note = posted ? "อนุมัติและลงบัญชีแล้ว" : (v1book.why ?? "อนุมัติแล้ว (ยังไม่ได้เปิดระบบบัญชี — ไม่ได้ลงบัญชี)");
      const linked = await tx.$executeRaw`
        UPDATE "HrPayrollRun" SET "journalEntryId" = ${posted}, "note" = ${note}, "stepsJson" = COALESCE("stepsJson", '{}'::jsonb) || jsonb_build_object('finalized', true)
        WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
          AND "status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") AND "journalEntryId" IS NULL AND COALESCE(("stepsJson"->>'finalized')::boolean, false) = false`;
      if (linked !== 1) throw new Run2Refusal("NOT_DRAFT", APPROVE_NOT_DRAFT);
      if (hooks.__failFinal) throw new Error("test: finalize failed after the journal post");
      const made = await writeCarryRowsInTx(tx, ctx, { id: runId, periodKey: run.periodKey }, actor.userId!, plan);
      return { posted, made };
    };
    const out = acct ? await tenantDb({ tenantId: ctx.tenantId, systemId: acct.id }).$transaction(work, H34_TX) : await tenantDb(ctx).$transaction(work, H34_TX);
    ids = out.made;
    entryId = out.posted;
  } catch {
    // ลงบัญชี/ปิดงานล้ม → ทั้งธุรกรรมสุดท้ายย้อน (ไม่มี JV · ไม่มียอดยกไป) → คืนร่างแบบสมมาตร: approvedBy/At ว่าง · ปลดชั่วโมงทำงาน (G7) · ประวัติไม่มีข้อความดิบ
    // fix r3 H2/H3: คืนร่างเฉพาะรอบที่ยังไม่ปิดงาน (ร้านไม่มีระบบบัญชี journalEntryId ว่างตลอด) · ผู้อนุมัติที่แพ้การแข่งขัน (อีกคนปิดงานแล้ว) ได้ข้อความ "อนุมัติไปแล้ว" ไม่มีประวัติล้มเท็จ
    const reverted = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await lockRunPeriod(tx, ctx, run.periodKey);
      if (await runFinalizedInTx(tx, ctx, runId)) return false;
      const back = await tx.$executeRaw`
        UPDATE "HrPayrollRun" SET "status" = 'DRAFT'::"PayrollRunStatus", "approvedById" = NULL, "approvedAt" = NULL
        WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "status" = 'APPROVED'::"PayrollRunStatus" AND "journalEntryId" IS NULL
          AND COALESCE(("stepsJson"->>'finalized')::boolean, false) = false`;
      if (back === 1) await unbindWorkEntriesFromRunInTx(tx, ctx, { runId });
      return back === 1;
    }, H34_TX);
    if (!reverted) return { ok: false, note: APPROVE_NOT_DRAFT, code: "NOT_DRAFT" };
    await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor.userId, action: "hr.payroll.post_failed", targetType: "HrPayrollRun", targetId: runId, after: { engineVersion: 2, code: "POST_FAILED" } });
    return { ok: false, note: RUN2_TEXT.postFailed, code: "POST_FAILED" };
  }
  for (const id of ids) await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor.userId, action: "hr.payadjust.carry", targetType: "HrPayAdjustment", targetId: id, after: { runId, periodKey: run.periodKey } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor.userId, action: "hr.payroll.approve", targetType: "HrPayrollRun", targetId: runId, after: { engineVersion: 2, journalEntryId: entryId, carryRows: ids.length } });
  return { ok: true, note: entryId ? "อนุมัติและลงบัญชีเรียบร้อย" : "อนุมัติแล้ว — ยังไม่ได้เปิดระบบบัญชี จึงไม่ได้ลงบัญชี" };
}

/** R7 กลับรายการ: ยอดยกไปของรอบนี้ถูกดึงเข้ารอบถัดไปแล้ว ⇒ CARRY_BOUND (ย้อนทั้ง tx) · ไม่งั้น REJECTED (guard runId IS NULL · count ต้องครบ) */
class CarryBoundRefusal extends Error {}
class LaterRunRefusal extends Error {}
/** fix r2 G5: รอบรุ่น 2 ปิดงานแล้ว (ลงบัญชี/ยกยอดในธุรกรรมสุดท้าย) — รอบที่ลงบัญชีแล้วก่อนมีธงนี้นับว่าปิดแล้ว */
async function runFinalizedInTx(db: Pick<Prisma.TransactionClient, "$queryRaw">, ctx: Ctx, runId: string): Promise<boolean> {
  const r = await db.$queryRaw<{ j: string | null; f: boolean | null }[]>`SELECT "journalEntryId" AS "j", ("stepsJson"->>'finalized')::boolean AS "f" FROM "HrPayrollRun" WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`;
  return !!r[0] && (!!r[0].j || r[0].f === true);
}
/** fix r3 H1: จ่ายรอบรุ่น 2 — ล็อกงวด → อ่านสถานะ + ธงปิดงานซ้ำใต้ล็อก (อนุมัติแล้วแต่ยังไม่ปิดงาน ⇒ ปฏิเสธ "กำลังลงบัญชี") → APPROVED→PAID + event เดียวกับรุ่น 1 */
async function markPaidV2(ctx: Ctx, runId: string): Promise<{ ok: boolean; note: string }> {
  { const bk = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { accountSystemId: true } }); if (bk?.accountSystemId) return markPaidRun(ctx, runId); } // HR H3.7 ▸ รอบที่ลงบัญชีในสมุดแล้ว ห้ามเป็น "จ่ายแล้ว" โดยไม่มีรายการจ่าย — ทางเดียว = markPaidRun (บัญชีจ่ายที่ตั้งไว้ · วันนี้) ◂
  const out = await tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    const per = await tx.hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } });
    if (!per) return "NO" as const;
    await lockRunPeriod(tx, ctx, per.periodKey);
    const cur = await lockRunRow(tx, ctx, runId);
    if (!cur || cur.status !== "APPROVED") return "NO" as const;
    if (!(await runFinalizedInTx(tx, ctx, runId))) return "POSTING" as const;
    if ((await tx.$queryRaw<{ a: string | null }[]>`SELECT "accountSystemId" AS "a" FROM "HrPayrollRun" WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0]?.a) return "BOOKED" as const; // HR H3.7 ▸ fix r1 F1: re-read the book under the row lock — finalize committed it while we waited ◂
    const upd = await tx.hrPayrollRun.updateMany({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "APPROVED" }, data: { status: "PAID" } });
    if (upd.count !== 1) return "NO" as const;
    await emitOutbox(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, type: "hr.payroll.paid", idempotencyKey: `hr.payroll.paid#${runId}`, payload: { runId, periodKey: per.periodKey } });
    return "OK" as const;
  }, H34_TX);
  if (out === "BOOKED") return markPaidRun(ctx, runId); // HR H3.7 ▸ fix r1 F1 ◂
  if (out === "POSTING") return { ok: false, note: RUN2_TEXT.posting };
  if (out !== "OK") return { ok: false, note: "ต้องอนุมัติรอบก่อนจึงจ่ายได้" };
  return { ok: true, note: "บันทึกจ่ายเงินเดือนแล้ว" };
}
async function reverseCarryInTx(tx: Prisma.TransactionClient, ctx: Ctx, runId: string): Promise<void> {
  // fix r1 F5: รอบรุ่น 2 ของงวดหลังที่อนุมัติ/จ่ายแล้ว ⇒ ห้ามกลับรอบนี้ (ภาษีสะสมของรอบหลังคิดจากรอบนี้) — ไม่ว่ามียอดยกไปผูกหรือไม่
  const me = await tx.$queryRaw<{ periodKey: string; engineVersion: number; inputDigest: string | null }[]>`
    SELECT "periodKey", "engineVersion", "inputDigest" FROM "HrPayrollRun" WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`;
  if (me[0]) { // fix r2 G1: ทุกรอบ (รุ่น 1 หรือ 2) ที่มีรอบรุ่น 2 งวดหลังอนุมัติ/จ่ายแล้ว · ร้านรุ่น 1 ล้วนไม่มีรอบรุ่น 2 ⇒ เหมือนเดิม
    const later = await tx.$queryRaw<{ n: number }[]>`
      SELECT 1 AS "n" FROM "HrPayrollRun" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "periodKey" > ${me[0].periodKey}
        AND "engineVersion" = 2 AND "status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") LIMIT 1`;
    if (later.length) throw new LaterRunRefusal("LATER_RUN");
  }
  const rows = await tx.$queryRaw<{ id: string; runId: string | null }[]>`
    SELECT "id", "runId" FROM "HrPayAdjustment"
    WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "sourceType"::text = 'CARRY_FORWARD' AND "sourceRef" LIKE ${`cf:${runId}:%`}
      AND "status"::text <> 'REJECTED' -- HR-SCREENFIX-1223: carry already cancelled by a stock-charge withdrawal must not block the reversal
    ORDER BY "id" FOR UPDATE`;
  if (!rows.length) return;
  if (rows.some((r) => r.runId !== null)) throw new CarryBoundRefusal("CARRY_BOUND");
  // tx นี้อาจเปิดบนขอบเขตของระบบบัญชี (reverseRun) ⇒ เขียนด้วย SQL ที่ผูก tenantId + systemId ของ HR เอง (แบบเดียวกับการปลดรายการของ reverseRun)
  const n = await tx.$executeRaw`
    UPDATE "HrPayAdjustment" SET "status" = 'REJECTED'::"HrPayItemStatus", "decidedAt" = (now() AT TIME ZONE 'UTC')
    WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join(rows.map((r) => r.id))}) AND "runId" IS NULL AND "status"::text = 'APPROVED'`;
  if (n !== rows.length) throw new CarryBoundRefusal("CARRY_BOUND");
}

/** R11: นาทีที่รอบรุ่น 2 (APPROVED/PAID) คิดเป็น HOLIDAY_WORK แล้วของพนักงาน·วัน — H2.9 หักออกก่อนคิดคำขอ OT (ไม่จ่ายซ้ำ) */
/** fix r1 F1: นาทีที่รอบรุ่น 2 คิดแล้ว (priced) + นาทีทำงานวันหยุดของวันนั้นตามที่รอบเห็น (worked · null = ไม่มีรอบ/รอบเก่าไม่เก็บ) */
export async function holidayWorkDayInTx(tx: Prisma.TransactionClient, ctx: Ctx, input: { employeeId: string; day: string }): Promise<{ priced: number; worked: number | null }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input?.day ?? "")) return { priced: 0, worked: null };
  const items = await tx.hrPayrollItem.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: input.employeeId, run: { periodKey: input.day.slice(0, 7), engineVersion: 2, status: { in: ["APPROVED", "PAID"] } } },
    select: { snapshotJson: true },
  });
  let priced = 0;
  let worked: number | null = null;
  for (const i of items) {
    const s = objH34(i.snapshotJson);
    priced += Number(objH34(s.holidayWork)[input.day]) || 0;
    if (s.holidayWorkDay !== undefined) worked = Math.max(worked ?? 0, Number(objH34(s.holidayWorkDay)[input.day]) || 0);
  }
  return { priced, worked };
}
export async function holidayWorkPricedInTx(tx: Prisma.TransactionClient, ctx: Ctx, input: { employeeId: string; day: string }): Promise<number> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input?.day ?? "")) return 0;
  const items = await tx.hrPayrollItem.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: input.employeeId, run: { periodKey: input.day.slice(0, 7), engineVersion: 2, status: { in: ["APPROVED", "PAID"] } } },
    select: { snapshotJson: true },
  });
  return items.reduce((s, i) => s + (Number(objH34(objH34(i.snapshotJson).holidayWork)[input.day]) || 0), 0);
}

/** R12 คืนเงินรายการหัก (REFUND) — ร้านรุ่น 2 เท่านั้น · ด่านเดียวกับรายการปกติ (งวดที่มีรอบแล้ว · พนักงานในร้าน) · PENDING เสมอ */
async function requestRefundAdjustment(ctx: Ctx, input: RequestAdjustInput): Promise<{ ok: boolean; reason?: string; id?: string; amountSatang?: number; code?: string }> {
  if ((await getPayrollEngine(ctx)).engineVersion !== 2) return { ok: false, code: "REFUND_V1", reason: RUN2_TEXT.refundV1 };
  const p = String(input.periodKey ?? "").trim();
  if (!PERIOD_RE.test(p)) return { ok: false, reason: "งวดต้องเป็นรูปแบบ YYYY-MM" };
  const emp = await tenantDb(ctx).hrEmployee.findFirst({ where: { id: input.employeeId }, select: { id: true } });
  if (!emp) return { ok: false, reason: "ไม่พบพนักงาน" };
  if (await tenantDb(ctx).hrPayrollRun.findFirst({ where: { systemId: ctx.systemId, periodKey: p, ...liveRunWhere() }, select: { id: true } })) return { ok: false, code: "PERIOD_CLOSED", reason: `งวด ${p} มีรอบจ่ายเงินเดือนแล้ว — ยื่นเข้างวดถัดไปแทน` };
  const amount = Math.round(input.amountSatang ?? 0);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > HR_INT_MAX) return { ok: false, reason: "ระบุจำนวนเงิน (หรือชั่วโมง OT) ให้มากกว่า 0" };
  const row = await tenantDb(ctx).hrPayAdjustment.create({
    data: { tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: input.employeeId, periodKey: p, kind: "REFUND", amountSatang: amount, hours: null, rateSatang: null, note: input.note?.trim() || null, requestedById: input.requestedById ?? null },
    select: { id: true },
  });
  return { ok: true, id: row.id, amountSatang: amount };
}

/** R12 หนังสือยินยอมให้หัก (ม.77) — OWNER หรือ hr.payadjust.approve ในสาขา (+ ผู้ดูเงินเดือน) · เฉพาะรายการหักที่ยังไม่เข้ารอบ · ประวัติ hr.payadjust.consent */
export async function setAdjustmentConsent(ctx: Ctx, viewer: Run2Viewer, input: { id: string; consent: boolean }, opts: { now?: Date } = {}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const NO = "ไม่พบรายการนี้ หรือคุณไม่มีสิทธิ์บันทึกหนังสือยินยอม";
  const id = typeof input?.id === "string" ? input.id.trim() : "";
  if (!id || typeof input.consent !== "boolean" || !viewer) return { ok: false, reason: NO };
  const row = await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id, systemId: ctx.systemId }, select: { employeeId: true, kind: true, runId: true, status: true } });
  if (!row || row.kind !== "DEDUCTION" || row.runId !== null || row.status === "REJECTED") return { ok: false, reason: NO };
  if (viewer.role !== "OWNER") {
    if (await payScopeBlocked(ctx, hrScopeOf({ role: viewer.role as MembershipCtx["role"], unitAccess: viewer.unitAccess }), row.employeeId)) return { ok: false, reason: NO }; // HR PREPROD-1 ▸ R4: นอกขอบเขตค่าจ้าง (ไม่มีสาขาประจำ · สาขาอื่น) = คำตอบ "ไม่พบ" เดิม ◂
    const m = { role: viewer.role, permissions: objH34(viewer.permissions), unitAccess: viewer.unitAccess } as unknown as MembershipCtx;
    const unitId = (await tenantDb(ctx).hrEmployee.findFirst({ where: { id: row.employeeId }, select: { unitId: true } }))?.unitId ?? undefined;
    if (!canViewPayroll(m) || !evaluate(m, { module: "hr", action: "hr.payadjust.approve", ...(unitId ? { unitId } : {}) } as never)) return { ok: false, reason: NO };
  }
  const now = opts.now ?? new Date();
  const n = await tenantDb(ctx).hrPayAdjustment.updateMany({ where: { id, systemId: ctx.systemId, runId: null, kind: "DEDUCTION" }, data: input.consent ? { consentAt: now, consentById: viewer.userId ?? null } : { consentAt: null, consentById: null } });
  if (n.count !== 1) return { ok: false, reason: NO };
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: viewer.userId ?? null, action: "hr.payadjust.consent", targetType: "HrPayAdjustment", targetId: id, after: { consent: input.consent } });
  return { ok: true };
}

// ── R9 ดูตัวอย่างรอบ: ผู้ดูเงินเดือน (OWNER · hr.payroll.read · สาขาของตัวเอง) เห็นเงิน · ผู้จัดการ (ไม่มีคีย์เงินเดือน · สาขาของตัวเอง) เห็นนาทีเท่านั้น · อื่น ๆ = "no" เดียวกันทุกไบต์ ──
export type Run2PayRow = { employeeId: string; name: string; unitId: string | null; payType: string; lines: unknown[]; flags: string[]; carry: unknown[]; grossSatang: number; ssoEmployeeSatang: number; whtSatang: number; netSatang: number; addSatang: number; deductSatang: number; review: { day: string | null; code: string }[] };
export type Run2MgrRow = { employeeId: string; name: string; unitId: string | null; days: number; workMin: number; paidLeaveMin: number; unpaidLeaveMin: number; holidayWorkMin: number; holidayPaidMin: number; unplannedMin: number; review: { day: string | null; code: string }[] };
export type Run2Review = { employeeId: string; name: string; day: string | null; code: string };
const unitsOfViewer = (v: Run2Viewer): "*" | string[] => (v.role === "OWNER" || (Array.isArray(v.unitAccess) && v.unitAccess.includes("*")) ? "*" : Array.isArray(v.unitAccess) ? (v.unitAccess as unknown[]).filter((x): x is string => typeof x === "string") : []);
// HR PRIV-2 ▸ ชนิดผลลัพธ์ตั้งชื่อแยก (ไม่เปลี่ยนรูป) — หัวฟังก์ชันอยู่บรรทัดเดียว ให้ตัวตรวจ static อ่านเนื้อฟังก์ชันได้ (ตัวตัดสินขอบเขตค่าจ้างอยู่ในเนื้อ) ◂
export type Run2Preview = // HR PRIV-2 ◂
  | { ok: true; run: Record<string, unknown>; rows: Run2PayRow[]; review: Run2Review[] }
  | { ok: true; run: { id: string; periodKey: string; status: string }; rows: Run2MgrRow[] }
  | { ok: false; reason: string };
export async function previewPayrollRunV2(ctx: Ctx, viewer: Run2Viewer, input: { runId: string }): Promise<Run2Preview> { // HR PRIV-2 ◂
  const NO = { ok: false as const, reason: RUN2_TEXT.no };
  const id = typeof input?.runId === "string" ? input.runId.trim() : "";
  if (!id || !viewer) return NO;
  const pay = canRunV2(viewer);
  const mgr = !pay && viewer.role === "MANAGER";
  if (!pay && !mgr) return NO;
  const db = tenantDb(ctx);
  const run = await db.hrPayrollRun.findFirst({ where: { id, systemId: ctx.systemId, tenantId: ctx.tenantId }, select: { id: true, periodKey: true, payDate: true, status: true, engineVersion: true, createdById: true, approvedById: true, stepsJson: true, totalGrossSatang: true, totalNetSatang: true, totalSsoEmployeeSatang: true, totalSsoEmployerSatang: true, totalWhtSatang: true, totalAddSatang: true, totalDeductSatang: true } });
  if (!run) return NO;
  const items = await db.hrPayrollItem.findMany({ where: { runId: id, systemId: ctx.systemId }, select: { employeeId: true, grossSatang: true, ssoEmployeeSatang: true, ssoEmployerSatang: true, whtSatang: true, netSatang: true, addSatang: true, deductSatang: true, snapshotJson: true }, orderBy: { employeeId: "asc" } });
  const emps = new Map((await db.hrEmployee.findMany({ where: { id: { in: items.map((i) => i.employeeId) } }, select: { id: true, name: true, unitId: true } })).map((e) => [e.id, e]));
  // HR PRIV-2 ▸ R1(c): แถวของรอบ = ขอบเขตค่าจ้าง (scope.inPayScope · unitAccess [] = ทุกสาขา ตามมติ D-1 — เดิมไฟล์นี้นับ [] เป็นไม่มีสาขา) ◂
  const scope = hrScopeOf({ role: viewer.role as "STAFF", unitAccess: viewer.unitAccess }); // HR PRIV-2 ◂
  const allUnits = isAllBranches(scope); // HR PRIV-2 ◂
  const mine = items.filter((i) => inPayScope(scope, emps.get(i.employeeId)?.unitId ?? null)); // HR PRIV-2 ◂
  if (mgr && allUnits) return NO; // HR PRIV-2 ◂
  const wd = await db.hrWorkDay.findMany({ where: { systemId: ctx.systemId, periodKey: run.periodKey, employeeId: { in: mine.map((i) => i.employeeId) } }, select: { employeeId: true, date: true, review: true, workMin: true, paidLeaveMin: true, unpaidLeaveMin: true, holidayWorkMin: true, holidayPaidMin: true, unplannedMin: true } });
  const reviewOf = (emp: string) =>
    wd.filter((d) => d.employeeId === emp).flatMap((d) => d.review.filter((c) => (H34_REVIEW_CODES as readonly string[]).includes(c)).map((code) => ({ day: dayOf(d.date), code }))).concat(wd.filter((d) => d.employeeId === emp && d.unplannedMin > 0 && !d.review.includes("UNPLANNED")).map((d) => ({ day: dayOf(d.date), code: "UNPLANNED" })));
  if (mgr) {
    return {
      ok: true,
      run: { id: run.id, periodKey: run.periodKey, status: run.status },
      rows: mine.map((i) => {
        const e = emps.get(i.employeeId);
        const ds = wd.filter((d) => d.employeeId === i.employeeId);
        const sum = (k: (typeof H34_WAGE_KEYS)[number]) => ds.reduce((s, d) => s + d[k], 0);
        return { employeeId: i.employeeId, name: e?.name ?? "", unitId: e?.unitId ?? null, days: ds.length, workMin: sum("workMin"), paidLeaveMin: sum("paidLeaveMin"), unpaidLeaveMin: sum("unpaidLeaveMin"), holidayWorkMin: sum("holidayWorkMin"), holidayPaidMin: sum("holidayPaidMin"), unplannedMin: sum("unplannedMin"), review: reviewOf(i.employeeId) };
      }),
    };
  }
  // fix r3 H5: คนที่ออกในงวดนี้ที่มีรายการหักสาย/ขาดค้าง (ไม่ผูก · อยู่งวดหลัง) ⇒ เก็บจากค่าจ้างไม่ได้ — แสดงเป็นรายการต้องตรวจ RECEIVABLE_ATT (ลูกหนี้พนักงาน)
  const pb = periodBounds(run.periodKey);
  const leavers = new Set((await db.hrEmployee.findMany({ where: { id: { in: mine.map((i) => i.employeeId) }, endDate: { lte: new Date(`${pb?.lastDay ?? "9999-12-31"}T00:00:00.000Z`) } }, select: { id: true } })).map((e) => e.id));
  const strandedAtt = leavers.size
    ? await db.hrPayAdjustment.findMany({ where: { systemId: ctx.systemId, employeeId: { in: [...leavers] }, sourceType: { in: ["LATE_RULE", "ABSENT_RULE"] }, kind: "DEDUCTION", status: { in: ["PENDING", "APPROVED"] }, runId: null, periodKey: { gt: run.periodKey } }, select: { employeeId: true } })
    : [];
  // HR H3.4-YTD ▸ R5d + fix round (มติ 1a/1b · Q3 เตือนเท่านั้น · ผู้ดูเงินเดือนเท่านั้น — ผู้จัดการออกไปแล้วข้างบน):
  //   YTD_OPENING = ป้ายในแถว MISSING ∧ ตอนนี้ยังไม่มียอดยกมาที่มีผล (ยอดศูนย์ก็นับ · ทุกสถานะ — ไม่กลับมาหลังอนุมัติ)
  //   YTD_REBUILD ("ต้องคำนวณใหม่") = ร่าง ∧ ยอดยกมาที่มีผลตอนนี้ (id, rev) ≠ ที่แถวใช้ — บันทึก/แก้/ล้างหลังสร้างร่าง (อนุมัติจะได้ INPUTS_CHANGED) ◂
  const ytdLive = new Map(mine.length ? (await liveOpeningsIn(db as unknown as Prisma.TransactionClient, ctx, { taxYear: Number(bkkDay(run.payDate).slice(0, 4)), employeeIds: mine.map((i) => i.employeeId) })).map((o) => [o.employeeId, o]) : []);
  const ytdUsed = (s: Record<string, unknown>): string => { const m = objH34(s.ytdOpening); return typeof m.id === "string" ? `${m.id}:${String(m.rev)}` : ""; };
  const ytdReview = (empId: string, s: Record<string, unknown>) => {
    const live = ytdLive.get(empId);
    if (run.engineVersion < 2) return [];
    if (run.status === "DRAFT" && ytdUsed(s) !== (live ? `${live.id}:${live.rev}` : "")) return [{ day: null, code: "YTD_REBUILD" }];
    return s.ytdOpening === "MISSING" && !live ? [{ day: null, code: "YTD_OPENING" }] : [];
  }; // ◂ HR H3.4-YTD
  const rows: Run2PayRow[] = mine.map((i) => {
    const e = emps.get(i.employeeId);
    const s = objH34(i.snapshotJson);
    const receivable = [
      ...((s.receivable as { cls: string; amountSatang: number }[] | undefined) ?? []).map(() => ({ day: null, code: "RECEIVABLE" })),
      ...strandedAtt.filter((x) => x.employeeId === i.employeeId).map(() => ({ day: null, code: "RECEIVABLE_ATT" })),
      ...ytdReview(i.employeeId, s), // HR H3.4-YTD ◂
    ];
    return {
      employeeId: i.employeeId, name: e?.name ?? "", unitId: e?.unitId ?? null, payType: String(s.payType ?? "MONTHLY"), lines: run.engineVersion >= 2 ? ((s.lines as unknown[] | undefined) ?? []) : [{ code: "BASE", ref: "profile", day: null, minutes: null, amountSatang: Number(s.baseSalarySatang ?? 0) }], flags: (s.flags as string[] | undefined) ?? [], carry: (s.carry as unknown[] | undefined) ?? [], // fix r1 F9: รอบรุ่น 1 = แถวรุ่น 1 (เงินเดือน + ยอดเดิม)
      grossSatang: i.grossSatang, ssoEmployeeSatang: i.ssoEmployeeSatang, whtSatang: i.whtSatang, netSatang: i.netSatang, addSatang: i.addSatang, deductSatang: i.deductSatang, review: [...reviewOf(i.employeeId), ...receivable],
    };
  });
  const review = rows.flatMap((r) => r.review.map((x) => ({ employeeId: r.employeeId, name: r.name, day: x.day, code: x.code })));
  // fix r1 F8: ผู้ดูที่เห็นบางสาขา ⇒ ยอดรวมจากแถวที่เห็นเท่านั้น (ไม่ส่งยอดทั้งรอบ)
  const sumOf = (k: "grossSatang" | "netSatang" | "ssoEmployeeSatang" | "ssoEmployerSatang" | "whtSatang" | "addSatang" | "deductSatang") => mine.reduce((x, i) => x + i[k], 0);
  const totals = allUnits // HR PRIV-2 ◂
    ? { grossSatang: run.totalGrossSatang, netSatang: run.totalNetSatang, ssoEmployeeSatang: run.totalSsoEmployeeSatang, ssoEmployerSatang: run.totalSsoEmployerSatang, whtSatang: run.totalWhtSatang, addSatang: run.totalAddSatang, deductSatang: run.totalDeductSatang }
    : { grossSatang: sumOf("grossSatang"), netSatang: sumOf("netSatang"), ssoEmployeeSatang: sumOf("ssoEmployeeSatang"), ssoEmployerSatang: sumOf("ssoEmployerSatang"), whtSatang: sumOf("whtSatang"), addSatang: sumOf("addSatang"), deductSatang: sumOf("deductSatang") };
  return {
    ok: true,
    run: { id: run.id, periodKey: run.periodKey, payDate: run.payDate, status: run.status, engineVersion: run.engineVersion, createdById: run.createdById, approvedById: run.approvedById, stepsJson: run.stepsJson, totals, scope: allUnits ? "ALL" : "UNITS", excludedHeadcount: items.length - mine.length }, // HR PRIV-2 ▸ จำนวนแถวของรอบที่ผู้ดูไม่มีสิทธิ์ดูค่าจ้าง (ทุกสาขา = 0) — ตัวเลขเดียวที่บอกเรื่องคนนอกขอบเขต ◂
    rows,
    review,
  };
}

/** R10 ผู้จัดการยืนยันชั่วโมงทำงานของสาขา (ไม่บังคับ — ไม่บล็อกการอนุมัติ) · รอบร่างรุ่น 2 เท่านั้น */
// HRAPI-INT ▸ N3: `guard` = เงื่อนไขของผู้เรียก (ยังไม่ยืนยัน · ชั่วโมงเท่าที่คนเห็น) ตรวจใต้ล็อกงวด+แถวรอบเดียวกับการเขียน — หน้าจอไม่ส่ง = พฤติกรรมเดิม ◂
export type BranchConfirmRefusal = { ok: false; code: string; reason: string };
export async function confirmBranchHours(ctx: Ctx, viewer: Run2Viewer, input: { runId: string; unitId: string }, opts: { now?: Date; guard?: (tx: Prisma.TransactionClient) => Promise<BranchConfirmRefusal | null> } = {}): Promise<{ ok: true } | { ok: false; reason: string; code?: string }> {
  const NO = { ok: false as const, reason: RUN2_TEXT.confirmNo };
  const runId = typeof input?.runId === "string" ? input.runId.trim() : "";
  const unitId = typeof input?.unitId === "string" ? input.unitId.trim() : "";
  if (!runId || !unitId || !viewer) return NO;
  const units = unitsOfViewer(viewer);
  const may = viewer.role === "OWNER" || (viewer.role === "MANAGER" && Array.isArray(units) && units.includes(unitId));
  if (!may) return NO;
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  const unit = await tenantDb({ tenantId: ctx.tenantId }).businessUnit.findFirst({ where: { id: unitId, tenantId: ctx.tenantId }, select: { id: true } }).catch(() => null);
  if (!unit) return NO;
  const at = (opts.now ?? new Date()).toISOString();
  let refused: BranchConfirmRefusal | null = null; // HRAPI-INT ◂
  const ok = await tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    const pre = await tx.hrPayrollRun.findFirst({ where: { ...scope, id: runId }, select: { periodKey: true } });
    if (!pre) return false;
    await lockRunPeriod(tx, ctx, pre.periodKey);
    const cur = await lockRunRow(tx, ctx, runId);
    const run = await tx.hrPayrollRun.findFirst({ where: { ...scope, id: runId }, select: { engineVersion: true, stepsJson: true } });
    if (!cur || cur.status !== "DRAFT" || run?.engineVersion !== 2) return false;
    refused = (await opts.guard?.(tx)) ?? null; // HRAPI-INT ◂
    if (refused) return false;
    const steps = objH34(run.stepsJson);
    const branches = { ...objH34(steps.branches), [unitId]: { userId: viewer.userId ?? null, at } };
    const u = await tx.hrPayrollRun.updateMany({ where: { ...scope, id: runId, status: "DRAFT" }, data: { stepsJson: { ...steps, branches } as Prisma.InputJsonValue } });
    return u.count === 1;
  }, H34_TX);
  if (!ok) return refused ?? NO; // HRAPI-INT ◂
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: viewer.userId ?? null, action: "hr.payroll.branch_confirm", targetType: "HrPayrollRun", targetId: runId, after: { unitId } });
  return { ok: true };
}
// ◂ HR H3.4
// HR H3.4 ▸ fix r1 F7: ข้อความปฏิเสธการกลับรายการ (รุ่น 1) ให้หน้ารอบรุ่น 2 แสดงตรงตัว ◂
export const RUN2_REVERSE_TEXT: Record<string, string> = { ...REVERSE_TEXT }; // HR H3.4 ◂
// HR H3.4 ▸ fix r3 H5: คนที่ออกในงวด P (วันสิ้นสุด ≤ วันสุดท้ายของ P) และรอบของ P ยังเป็นร่าง — รายการหักสาย/ขาดที่คำนวณใหม่ต้องอยู่ในงวด P
//   (งวดถัดไปไม่มีโปรไฟล์ของเขา ⇒ เดิมค้างตลอดไป) · รอบ P อนุมัติ/จ่ายแล้ว ⇒ เก็บจากค่าจ้างไม่ได้ ⇒ รายการค้าง + แสดงในรายการต้องตรวจของรอบ P (RECEIVABLE_ATT)
export async function leaverDraftPeriodInTx(tx: Prisma.TransactionClient, ctx: Ctx, employeeId: string, periodKey: string): Promise<boolean> {
  const b = periodBounds(periodKey);
  if (!b) return false;
  const emp = await tx.hrEmployee.findFirst({ where: { id: employeeId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { endDate: true } });
  const end = dayOf(emp?.endDate ?? null);
  if (!end || end > b.lastDay) return false;
  const run = await tx.hrPayrollRun.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, periodKey, ...liveRunWhere() }, select: { status: true } });
  return run?.status === "DRAFT";
}
async function createLeaverAttRowInTx(tx: Prisma.TransactionClient, ctx: Ctx, w: AttendanceAdjustmentWrite): Promise<{ id: string; gen: number; periodKey: string; status: "PENDING" | "APPROVED" }> {
  const c = w.create!;
  const prefix = `att:${w.workPeriodKey}:${w.employeeId}:`;
  const prev = await tx.hrPayAdjustment.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: w.employeeId, sourceType: w.rule, sourceRef: { startsWith: prefix } }, select: { sourceRef: true }, take: 10_000 });
  const gen = prev.reduce((m, r) => Math.max(m, Number(String(r.sourceRef).slice(prefix.length)) || 0), 0) + 1;
  const status = c.kind === "ALLOWANCE" ? ("APPROVED" as const) : ("PENDING" as const);
  const row = await tx.hrPayAdjustment.create({
    data: {
      tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: w.employeeId, periodKey: c.periodKey, kind: c.kind, amountSatang: c.amountSatang, hours: null, rateSatang: null, note: c.note, status,
      requestedById: w.requestedById, decidedById: null, decidedAt: status === "APPROVED" ? w.now : null, sourceType: w.rule, sourceRef: `${prefix}${gen}`,
    },
    select: { id: true },
  });
  return { id: row.id, gen, periodKey: c.periodKey, status };
}
// ◂ HR H3.4

// ═══════════════════ HR H3.7 ▸ payroll accounting v2 — book link · accrual at finalize · payment at pay · symmetric reversal ═══════════════════
//   brief ledger/hr-briefs/hr-brief-H3.7.md · design ledger/wo-notes/hr-H3.7-design.md · account side = account/gl.ts + connections.ts (facade only)
//   Lock order: P (period advisory) → run row FOR UPDATE → account writes (journal-number sequence · no account-side lock) → carry target periods (> P).
//   The book of a run is recorded on the run (`accountSystemId`) in the final tx; pay and reverse always use the recorded book, never the current link.
export const H37_TEXT = {
  bookAmbiguous: "ระบบเงินเดือนนี้เชื่อมกับสมุดบัญชีมากกว่า 1 เล่ม — เลือกสมุดบัญชีที่ลงเงินเดือนเล่มเดียวที่หน้าตั้งค่า HR",
  inconsistent: "ยอดในรอบจ่ายนี้ไม่ตรงกัน จึงลงบัญชีไม่ได้ — แจ้งผู้ดูแลระบบ",
  bookOwner: "เฉพาะเจ้าของร้านเลือกสมุดบัญชีและบัญชีจ่ายเงินเดือนได้",
  approvedNoBook: "อนุมัติแล้ว — ยังไม่ได้เลือกสมุดบัญชีสำหรับเงินเดือน จึงไม่ได้ลงบัญชี",
  noteNoBook: "อนุมัติแล้ว (ยังไม่ได้เลือกสมุดบัญชี — ไม่ได้ลงบัญชี)",
  reverseNoBook: "กลับรายการเงินเดือนเรียบร้อย — รอบนี้ไม่ได้ลงบัญชีไว้ จึงไม่มีรายการบัญชีให้กลับ",
  payDate: "วันที่จ่ายต้องอยู่ระหว่างวันแรกของงวดเงินเดือนถึงวันนี้",
  payAccount: "เลือกบัญชีเงินที่ใช้จ่ายเงินเดือน (บัญชีธนาคารหรือเงินสดของสมุดบัญชีที่ลงรอบนี้)",
  noteZero: "อนุมัติแล้ว (ยอดเป็นศูนย์ — ไม่มีรายการให้ลงบัญชี)",
  // fix r1 F2/F3/F6/F8
  bookInactive: "สมุดบัญชีที่เชื่อมกับระบบเงินเดือนนี้ถูกปิดใช้งานอยู่ — เปิดใช้งานสมุดบัญชีเล่มนั้น หรือเลือกสมุดบัญชีใหม่ที่หน้าตั้งค่า HR แล้วจึงอนุมัติ",
  bookMissing: "ไม่พบสมุดบัญชีที่เชื่อมกับระบบเงินเดือนนี้ — เลือกสมุดบัญชีใหม่ที่หน้าตั้งค่า HR แล้วจึงอนุมัติ",
  approvedOff: "อนุมัติแล้ว — ปิดการลงบัญชีเงินเดือนไว้ที่หน้าตั้งค่า HR จึงไม่ได้ลงบัญชี",
  noteOff: "อนุมัติแล้ว (ปิดการลงบัญชีเงินเดือนไว้ — ไม่ได้ลงบัญชี)",
  bookGone: "สมุดบัญชีที่ลงรอบนี้ถูกปิดใช้งานหรือไม่มีอยู่แล้ว — เปิดใช้งานสมุดบัญชีเล่มเดิมก่อน จึงจะบันทึกจ่ายหรือกลับรายการรอบนี้ได้",
  entryReversed: "รายการบัญชีของรอบนี้ถูกกลับรายการที่ระบบบัญชีไปแล้ว — ให้ผู้ดูแลบัญชีตรวจสอบก่อน ระบบเงินเดือนไม่ทำรายการต่อ",
  alreadyPaid: "รอบนี้บันทึกจ่ายไปแล้ว",
  /** fixed neutral note of the settings card (controller ruling: advances) — th/en copies live in messages hr.payacct.advanceNote */
  advanceNote: "เงินเบิกล่วงหน้าที่จ่ายให้พนักงานก่อนรอบเงินเดือน ระบบเงินเดือนไม่ได้ลงบัญชีให้ — ให้บันทึกการจ่ายในระบบบัญชีเอง (เดบิต ลูกหนี้พนักงาน / เครดิต เงินสดหรือธนาคาร) เพื่อให้การหักคืนในรอบเงินเดือนตัดยอดลูกหนี้ได้ถูกต้อง",
} as const;
/** fixed texts the run page shows for the refusals whose service text carries a value (period · account name) — the page never shows free text */
export const H37_CODE_TEXT: Record<string, string> = {
  PERIOD_CLOSED: "งวดบัญชีของวันที่ลงรายการปิดแล้ว — โพสต์บัญชีไม่ได้ (เปิดงวดที่ระบบบัญชี หรือเลือกวันอื่น)",
  PERIOD_LOCKED: "วันที่ลงรายการอยู่ก่อนวันที่ล็อกข้อมูลบัญชี — ลงบัญชีไม่ได้",
  MAPPING_MISSING: "ยังไม่ได้ผูกบัญชีบางรายการสำหรับลงบัญชีเงินเดือน — ตั้งที่ บัญชี › ตั้งค่า › การลงบัญชีอัตโนมัติ",
  MAPPING_CLASS: "บัญชีที่ผูกกับรายการเงินเดือนบางรายการไม่ใช่หมวดที่ถูกต้อง — แก้การผูกที่ บัญชี › ตั้งค่า › การลงบัญชีอัตโนมัติ", // fix r2 (c)
  OTHER_BOOK: "รอบนี้ลงบัญชีไว้ในสมุดบัญชีเล่มอื่นแล้ว — ไม่ลงซ้ำ",
};
/** note → the text a page may show: fixed texts pass through, valued texts of H3.7 codes become their fixed text */
export function h37PageText(r: { note?: string; code?: string }): string {
  return (r.code && H37_CODE_TEXT[r.code]) || r.note || "";
}
const H37_APPROVED_POSTED = "อนุมัติและลงบัญชีเรียบร้อย";
const H37_NOTE_POSTED = "อนุมัติและลงบัญชีแล้ว";
const H37_NOT_APPROVED = "ต้องอนุมัติรอบก่อนจึงจ่ายได้";
const H37_PAID = "บันทึกจ่ายเงินเดือนแล้ว";
export type H37Code = "MAPPING_CLASS" | "BOOK_INACTIVE" | "BOOK_MISSING" | "BOOK_GONE" | "ENTRY_REVERSED" | "ALREADY_PAID" | "NOT_APPROVED" | "POSTING" | "BOOK_AMBIGUOUS" | "MAPPING_MISSING" | "PERIOD_CLOSED" | "PERIOD_LOCKED" | "INCONSISTENT" | "OTHER_BOOK" | "PAY_ACCOUNT" | "PAY_DATE" | "BAD_INPUT" | "POST_FAILED";
/** a refusal raised inside a tx — rolls the tx back, the caller turns it into {ok:false, code, note} (fixed text, no raw error) */
class H37Refusal extends Error {
  constructor(readonly code: H37Code, readonly note: string) {
    super(code);
    this.name = "H37Refusal";
  }
}
const h37Obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? { ...(v as Record<string, unknown>) } : {});
const h37BkkDay = (d: Date): string => bkkParts(d).dateStr;

type H37ItemRow = { employeeId: string; grossSatang: number; ssoEmployeeSatang: number; ssoEmployerSatang: number; whtSatang: number; netSatang: number; snapshotJson: unknown };
/** stored figures of the run, read inside the caller's tx (raw SQL bound to the HR tenant + system — the tx may be on the book's scope) */
async function h37RunFiguresInTx(tx: Prisma.TransactionClient, ctx: Ctx, runId: string): Promise<{ items: AccrualItem[]; bound: AccrualBound[] }> {
  const items = await tx.$queryRaw<H37ItemRow[]>`
    SELECT "employeeId", "grossSatang", "ssoEmployeeSatang", "ssoEmployerSatang", "whtSatang", "netSatang", "snapshotJson"
    FROM "HrPayrollItem" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${runId} ORDER BY "id"`;
  const bound = await tx.$queryRaw<{ id: string; employeeId: string; kind: string; sourceType: string | null; sourceRef: string | null; amountSatang: number }[]>`
    SELECT "id", "employeeId", "kind"::text AS "kind", "sourceType"::text AS "sourceType", "sourceRef", "amountSatang"
    FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${runId} ORDER BY "id"`;
  return {
    items: items.map((i) => ({ employeeId: i.employeeId, grossSatang: Number(i.grossSatang), ssoEmployeeSatang: Number(i.ssoEmployeeSatang), ssoEmployerSatang: Number(i.ssoEmployerSatang), whtSatang: Number(i.whtSatang), netSatang: Number(i.netSatang), snapshotJson: i.snapshotJson })),
    bound: bound.map((b) => ({ id: b.id, employeeId: b.employeeId, kind: b.kind, sourceType: b.sourceType, sourceRef: b.sourceRef, amountSatang: Number(b.amountSatang) })),
  };
}

/** fix r1 F5 — the claims named by REFUND rows (`sourceRef = "refund:<adjustment id>"`) + whether their run was posted by the accrual (book recorded) */
async function h37RefundClaimsInTx(tx: Prisma.TransactionClient, ctx: Ctx, bound: AccrualBound[]): Promise<RefundClaim[]> {
  const ids = bound.filter((b) => b.kind === "REFUND").map((b) => refundClaimIdOf(b.sourceRef)).filter((x): x is string => !!x);
  if (!ids.length) return [];
  const rows = await tx.$queryRaw<{ id: string; kind: string; sourceType: string | null; sourceRef: string | null; booked: boolean | null }[]>`
    SELECT a."id", a."kind"::text AS "kind", a."sourceType"::text AS "sourceType", a."sourceRef", CASE WHEN r."id" IS NULL THEN NULL ELSE (r."accountSystemId" IS NOT NULL) END AS "booked"
    FROM "HrPayAdjustment" a LEFT JOIN "HrPayrollRun" r ON r."id" = a."runId" AND r."tenantId" = a."tenantId" AND r."systemId" = a."systemId"
    WHERE a."tenantId" = ${ctx.tenantId} AND a."systemId" = ${ctx.systemId} AND a."id" IN (${Prisma.join(ids)})`;
  return rows.map((r) => ({ id: r.id, kind: r.kind, sourceType: r.sourceType, sourceRef: r.sourceRef, booked: r.booked === null ? null : r.booked === true }));
}

/**
 * v2 final transaction (replaces H3.4's "first ACCOUNT system + one-step JV" for every run finalized from now on) — called by approveRunV2
 * after the claim (or RETRY_FINAL). One tx on the linked book's scope (or the HR scope when no book): lock P → run row FOR UPDATE (APPROVED/PAID,
 * not finalized) → re-read the book link → accrual entry (postPayrollAccrualJV, key hr-payroll#<runId>#accrual) → link journalEntryId +
 * accountSystemId + finalized → carry rows. Any refusal/failure rolls the whole tx back (no orphan entry, no half carry) and the run returns to
 * DRAFT exactly as H3.4's POST_FAILED path (work days unbound, approver cleared, audit hr.payroll.post_failed {code}).
 */
async function finalizeRunV2H37(ctx: Ctx, runId: string, actor: { userId: string; isOwner: boolean }, hooks: ApproveTestHooks): Promise<{ ok: boolean; note: string; code?: ApproveFailCode }> {
  const head = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } });
  if (!head) return { ok: false, note: RUN_NOT_FOUND, code: "NOT_FOUND" };
  const pre = await payrollBookOf(ctx.tenantId, ctx.systemId);
  const plan = await planCarryRows(ctx, runId);
  const inFinal = (hooks as { __inFinal?: () => Promise<void> }).__inFinal; // fix r1 F1 test hook (service-only): runs inside the final tx after the entry is posted
  let out: { posted: string | null; made: string[]; book: string | null; zero: boolean; off: boolean; flags: string[] };
  try {
    if (hooks.__beforeFinal) await hooks.__beforeFinal();
    if (pre.kind === "MANY") throw new H37Refusal("BOOK_AMBIGUOUS", H37_TEXT.bookAmbiguous);
    if (pre.kind === "INACTIVE") throw new H37Refusal("BOOK_INACTIVE", H37_TEXT.bookInactive); // fix r1 F2: an enabled link to an inactive book is not "no link"
    if (pre.kind === "MISSING") throw new H37Refusal("BOOK_MISSING", H37_TEXT.bookMissing);
    const book = pre.kind === "ONE" ? pre.systemId : null;
    const off = pre.kind === "OFF"; // fix r1 F6: posting switched off by the owner ⇒ no journal (as before H3.7 for that link)
    const work = async (t: unknown) => {
      const tx = t as Prisma.TransactionClient;
      await lockRunPeriod(tx, ctx, head.periodKey);
      const st = await tx.$queryRaw<{ status: string; j: string | null; f: boolean | null; payDate: Date; periodKey: string }[]>`
        SELECT "status"::text AS "status", "journalEntryId" AS "j", ("stepsJson"->>'finalized')::boolean AS "f", "payDate", "periodKey"
        FROM "HrPayrollRun" WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
      const cur = st[0];
      if (!cur || (cur.status !== "APPROVED" && cur.status !== "PAID") || cur.j || cur.f === true) throw new Run2Refusal("NOT_DRAFT", APPROVE_NOT_DRAFT);
      const now = await payrollBookOf(ctx.tenantId, ctx.systemId, tx);
      if (now.kind === "MANY") throw new H37Refusal("BOOK_AMBIGUOUS", H37_TEXT.bookAmbiguous);
      if (now.kind === "INACTIVE") throw new H37Refusal("BOOK_INACTIVE", H37_TEXT.bookInactive);
      if (now.kind === "MISSING") throw new H37Refusal("BOOK_MISSING", H37_TEXT.bookMissing);
      if ((now.kind === "ONE" ? now.systemId : null) !== book || (now.kind === "OFF") !== off) throw new H37Refusal("POST_FAILED", RUN2_TEXT.postFailed); // link moved between the read and the lock ⇒ approve again
      if (hooks.__failJournal) throw new Error("test: journal post failed");
      let posted: string | null = null;
      let zero = false;
      let flags: string[] = [];
      if (book) {
        const fig = await h37RunFiguresInTx(tx, ctx, runId);
        const am = accrualAmountsV2(fig.items, fig.bound, await h37RefundClaimsInTx(tx, ctx, fig.bound));
        if (!am.ok) throw new H37Refusal("INCONSISTENT", H37_TEXT.inconsistent);
        const day = payrollAccrualDay(cur.periodKey, h37BkkDay(new Date(cur.payDate)));
        if (!day) throw new H37Refusal("INCONSISTENT", H37_TEXT.inconsistent);
        const p = await postPayrollAccrualJV({ tenantId: ctx.tenantId, systemId: book }, { runId, periodKey: cur.periodKey, day, amounts: am.amounts, postedById: actor.userId }, tx);
        if (!p.ok) throw new H37Refusal(p.code, p.text);
        posted = p.entryId;
        zero = p.entryId === null;
        flags = am.flags;
        if (inFinal) await inFinal();
      }
      const note = off ? H37_TEXT.noteOff : !book ? H37_TEXT.noteNoBook : zero ? H37_TEXT.noteZero : H37_NOTE_POSTED;
      const linked = await tx.$executeRaw`
        UPDATE "HrPayrollRun" SET "journalEntryId" = ${posted}, "accountSystemId" = ${book}, "note" = ${note}, "stepsJson" = COALESCE("stepsJson", '{}'::jsonb) || jsonb_build_object('finalized', true)
        WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
          AND "status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") AND "journalEntryId" IS NULL AND COALESCE(("stepsJson"->>'finalized')::boolean, false) = false`;
      if (linked !== 1) throw new Run2Refusal("NOT_DRAFT", APPROVE_NOT_DRAFT);
      if (hooks.__failFinal) throw new Error("test: finalize failed after the journal post");
      const made = await writeCarryRowsInTx(tx, ctx, { id: runId, periodKey: cur.periodKey }, actor.userId, plan);
      return { posted, made, book, zero, off, flags };
    };
    out = book ? await tenantDb({ tenantId: ctx.tenantId, systemId: book }).$transaction(work, H34_TX) : await tenantDb(ctx).$transaction(work, H34_TX);
  } catch (e) {
    // same rollback as H3.4 (fix r3 H2/H3): only a run that is still not finalized goes back to DRAFT · the loser of a race gets "approved already"
    const reverted = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await lockRunPeriod(tx, ctx, head.periodKey);
      if (await runFinalizedInTx(tx, ctx, runId)) return false;
      const back = await tx.$executeRaw`
        UPDATE "HrPayrollRun" SET "status" = 'DRAFT'::"PayrollRunStatus", "approvedById" = NULL, "approvedAt" = NULL
        WHERE "id" = ${runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "status" = 'APPROVED'::"PayrollRunStatus" AND "journalEntryId" IS NULL
          AND COALESCE(("stepsJson"->>'finalized')::boolean, false) = false`;
      if (back === 1) await unbindWorkEntriesFromRunInTx(tx, ctx, { runId });
      return back === 1;
    }, H34_TX);
    if (!reverted) return { ok: false, note: APPROVE_NOT_DRAFT, code: "NOT_DRAFT" };
    const code: H37Code = e instanceof H37Refusal ? e.code : "POST_FAILED";
    await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor.userId, action: "hr.payroll.post_failed", targetType: "HrPayrollRun", targetId: runId, after: { engineVersion: 2, code } });
    return { ok: false, note: e instanceof H37Refusal ? e.note : RUN2_TEXT.postFailed, code: code as unknown as ApproveFailCode };
  }
  for (const id of out.made) await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor.userId, action: "hr.payadjust.carry", targetType: "HrPayAdjustment", targetId: id, after: { runId, periodKey: head.periodKey } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: actor.userId, action: "hr.payroll.approve", targetType: "HrPayrollRun", targetId: runId, after: { engineVersion: 2, journalEntryId: out.posted, accountSystemId: out.book, carryRows: out.made.length, ...(out.flags.length ? { flags: out.flags } : {}), ...(out.off ? { posting: "OFF" } : {}) } });
  return { ok: true, note: out.off ? H37_TEXT.approvedOff : !out.book ? H37_TEXT.approvedNoBook : out.zero ? H37_TEXT.noteZero : H37_APPROVED_POSTED };
}

export type MarkPaidRunOpts = {
  financeAccountId?: string | null;
  paidOn?: string | null;
  actor?: PayrollActor;
  /** TAXOPT F3 ▸ วันจ่ายจริงอยู่คนละปีภาษีกับวันจ่ายตามแผน: ต้องเลือกทาง — ไม่ส่ง = ปฏิเสธ PAY_YEAR_CHANGED (ไม่เขียนอะไร) ◂ */
  yearChoice?: PayYearChoice | null;
  /** TAXOPT F3 ▸ เหตุผลของ pay_as_calculated (≥ 5 ตัวอักษร · ลง AuditLog) ◂ */
  yearReason?: string | null;
  /** TAXOPT F3 ▸ ผู้ดู (สิทธิ์สร้างรอบ) — ใช้เมื่อ yearChoice = recalculate (สร้างรอบใหม่ของงวดเดิม) ◂ */
  viewer?: Run2Viewer;
  /** HRAPI-7 ▸ ยอดที่คนยืนยันเห็น — เทียบใต้ล็อกแถวรอบในธุรกรรมของการจ่าย (และของการกลับรอบเมื่อ yearChoice = recalculate) · ไม่ส่ง = ไม่เทียบ ◂ */
  expect?: RunExpect;
  /** tests only */ now?: Date;
};
// ─────────── TAXOPT F3 · รอบที่จ่ายจริงในปีภาษีอื่น ───────────
// กฎ (skill shark-thai-law): domain-labour-payroll.md "วิธีหัก ม.50(1)" + ป.96/2543 ข้อ 1(1)(6) ข้อ 2 — ภาษีคำนวณ/หักต่อคราวที่จ่าย
//   (เงินได้ทั้งปีของปีที่จ่าย · หักภาษีที่หักไปแล้วของปีนั้น) · common-withholding-tax.md §7 §8 §15 — ภ.ง.ด.1/1ก/50 ทวิ ตามเดือน/ปีที่จ่าย [V]
//   รอบที่คำนวณด้วยยอดสะสมของปีตามแผนแต่จ่ายในปีถัดไป ⇒ ภาษีที่หักอาจไม่ตรงวิธี ม.50(1) ของปีที่จ่าย ⇒ ให้ผู้ใช้เลือก:
//   recalculate = กลับรอบ (reverseRun เดิม) + สร้างรอบใหม่ของงวดเดิม วันจ่าย = วันจ่ายจริง → คิดใหม่ด้วยยอดสะสมของปีที่จ่าย → อนุมัติตามขั้นปกติ
//   pay_as_calculated = จ่ายตามตัวเลขเดิม + เหตุผล (AuditLog ผู้กดจริง) · นับในปีที่จ่ายจริง (1ก/50 ทวิ/ปีสลิป — POST3 · ยอดสะสมรอบถัดไป — priorPayDayOf)
export type PayYearChoice = "recalculate" | "pay_as_calculated";
export const PAY_YEAR_CHOICES: readonly PayYearChoice[] = ["recalculate", "pay_as_calculated"];
export const PAY_YEAR_TEXT = {
  changed: "วันที่จ่ายจริงอยู่คนละปีภาษีกับวันจ่ายที่วางแผนไว้ — ต้องเลือกว่าจะคำนวณภาษีใหม่เป็นงวดของปีที่จ่าย หรือจ่ายตามที่คำนวณไว้",
  reason: "ระบุเหตุผลที่จ่ายตามที่คำนวณไว้ (อย่างน้อย 5 ตัวอักษร)",
  recalcDone: "กลับรายการรอบเดิมแล้ว และสร้างรอบใหม่ของงวดเดิมตามวันที่จ่ายจริง — ตรวจและอนุมัติรอบใหม่ก่อนจ่าย",
  recalcCreateFailed: "กลับรายการรอบเดิมแล้ว แต่สร้างรอบใหม่ไม่สำเร็จ — สร้างรอบของงวดนี้ใหม่ด้วยวันจ่ายจริงที่หน้ารอบจ่าย",
  recalcNoViewer: "ต้องเลือกจากหน้ารอบจ่าย",
  // TAXOPT-REVIEW ข้อ 8 ◂
  recalcPaid: "รอบนี้ถูกบันทึกจ่ายไปแล้ว (อาจจากอีกหน้าจอ) — คำนวณใหม่ไม่ได้ ไม่มีอะไรถูกกลับรายการ",
  // TAXOPT-REVIEW ข้อ 9 ▸ ค่าใช้จ่ายเงินเดือนเป็นของงวดที่ทำงาน (เกณฑ์สิทธิ ม.65 ว.2) — รอบใหม่ของงวดเดิมตั้งค้างจ่ายในงวดเดิม · ภาษีหัก ณ ที่จ่ายตามวันจ่าย (ม.50(1)) ◂
  recalcPeriodClosed: "งวดบัญชีของวันตั้งค้างจ่ายรอบใหม่ปิดแล้ว — รอบที่คำนวณใหม่ยังเป็นงวดเดิมจึงต้องตั้งค้างจ่ายในงวดบัญชีนั้น (ภาษีหัก ณ ที่จ่ายตามวันจ่ายจริง) · เปิดงวดบัญชีนั้นก่อน หรือเลือก \"จ่ายตามที่คำนวณไว้\" — ยังไม่มีอะไรถูกกลับรายการ",
} as const;
/** ปีภาษี (ปีปฏิทิน · ม.50(1)) ของวัน YYYY-MM-DD */
const taxYearOfDay = (day: string): number => Number(day.slice(0, 4));
/**
 * Mark paid (all engines): v1 ⇒ markPaid (unchanged) · v2 with a recorded book ⇒ one tx on THAT book: lock P → run row → APPROVED + finalized →
 * pay entry (Dr salaries payable / Cr chosen money account, key hr-payroll#<runId>#pay, dated paidOn) → PAID + `hr.payroll.paid` event ·
 * any refusal ⇒ nothing written · v2 without book (no link, or approved before H3.7) ⇒ H3.4 markPaidV2 (no entry).
 */
// HR-SCREENFIX-1223 ▸ B7: รอบรุ่น 2 — บริการลงประวัติ hr.payroll.pay เอง (ชื่อ/ช่องเดียวกับที่ action ลงให้รอบรุ่น 1) ⇒ หน้าจอ กล่องข้ามปี และผู้ช่วย ได้แถวเดียวกัน ·
//   note = ข้อความคงที่ของหน้า (ไม่มีชื่อบัญชี/ยอด) · คำนวณใหม่ข้ามปี = มีแถว hr.payroll.pay.yearRecalc ของตัวเองแล้ว (ยังไม่ได้จ่าย) ◂
export async function markPaidRun(ctx: Ctx, runId: string, opts: MarkPaidRunOpts = {}): Promise<{ ok: boolean; note: string; code?: string }> {
  const r = await markPaidRunCore(ctx, runId, opts);
  if (!String(r.code ?? "").startsWith("PAY_YEAR") && (await runEngineVersion(ctx, runId)) === 2)
    await writeAudit({ tenantId: ctx.tenantId, actorType: opts.actor?.userId ? "USER" : "SYSTEM", actorId: opts.actor?.userId ?? null, action: "hr.payroll.pay", targetType: "HrPayrollRun", targetId: String(runId).trim(), after: { ok: r.ok, note: h37PageText(r), engineVersion: 2, ...(r.code ? { code: r.code } : {}) } });
  return r;
}
async function markPaidRunCore(ctx: Ctx, runId: string, opts: MarkPaidRunOpts = {}): Promise<{ ok: boolean; note: string; code?: string }> {
  const id = typeof runId === "string" ? runId.trim() : "";
  const v = id ? await runEngineVersion(ctx, id) : null;
  if (v !== 2) return opts.expect ? markPaidV1Expected(ctx, id, opts.expect) : markPaid(ctx, id); // HRAPI-7 ▸ + expect ◂
  // fix r1 F1: the book is decided UNDER the period lock + row lock — a pay that read "no book" while finalize held the lock re-reads it and
  //   switches to the booked path (at most once: the book of a finalized run never changes)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true, accountSystemId: true, status: true, payDate: true } });
    if (!run) return { ok: false, note: H37_NOT_APPROVED, code: "NOT_APPROVED" };
    if (run.status === "PAID") return { ok: false, note: H37_TEXT.alreadyPaid, code: "ALREADY_PAID" };
    if (!run.accountSystemId) {
      // TAXOPT-REVIEW ข้อ 13 ▸ รอบที่ไม่มีสมุด จ่าย = วันนี้ ⇒ ด่านปีภาษีเดียวกัน (วันนี้ vs วันจ่ายตามแผน) · จ่ายตามที่คำนวณไว้ = วันจ่ายของรอบ (ไม่มี JV จ่าย)
      //   ย้ายเป็นวันนี้ ให้ 1ก/50 ทวิ/ปีสลิป/ยอดสะสมนับในปีที่จ่ายจริงแบบเดียวกับรอบที่มีสมุด ◂
      // วันจ่าย = วันที่ผู้กดกรอก (หน้าจอ/กล่องเลือกส่ง paidOn) ไม่งั้นวันนี้ — ตัวเดียวกับทางที่มีสมุด ◂
      const nbNow = h37BkkDay(opts.now ?? new Date());
      const nbToday = typeof opts.paidOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(opts.paidOn) ? opts.paidOn : nbNow;
      //   เฉพาะจ่าย "ช้ากว่าแผนจนข้ามปี" (ปีของวันนี้ > ปีของวันจ่ายตามแผน) — จ่ายก่อนวันตามแผน = วันจ่ายของรอบคงตามแผน (ทางเดิม) · ร่าง/อื่น = ปฏิเสธเดิมใน tx ◂
      const nbCross = run.status === "APPROVED" && taxYearOfDay(nbToday) > taxYearOfDay(bkkDay(run.payDate));
      if (nbCross && !paidOnOk(run.periodKey, nbToday, nbNow)) return { ok: false, note: H37_TEXT.payDate, code: "PAY_DATE" };
      const nbGate = nbCross ? await payYearGate(ctx, id, run.periodKey, nbToday, opts) : { keep: null };
      if ("stop" in nbGate) return nbGate.stop;
      const nbKeep = nbGate.keep;
      const r = await tenantDb(ctx).$transaction(async (t) => {
        const tx = t as unknown as Prisma.TransactionClient;
        await lockRunPeriod(tx, ctx, run.periodKey);
        const cur = await lockRunRow(tx, ctx, id);
        if (cur?.status === "PAID") return "PAID" as const;
        if (!cur || cur.status !== "APPROVED") return "NO" as const;
        if (await runStaleInTx(tx, ctx, cur, opts.expect)) return "STALE" as const; // HRAPI-7 ◂
        if (!(await runFinalizedInTx(tx, ctx, id))) return "POSTING" as const;
        if ((await tx.$queryRaw<{ a: string | null }[]>`SELECT "accountSystemId" AS "a" FROM "HrPayrollRun" WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0]?.a) return "BOOKED" as const;
        const upd = nbKeep
          ? await tx.$executeRaw`
          UPDATE "HrPayrollRun" SET "status" = 'PAID'::"PayrollRunStatus", "payDate" = ${new Date(`${nbToday}T12:00:00+07:00`)}
          WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "status" = 'APPROVED'::"PayrollRunStatus" AND "accountSystemId" IS NULL`
          : await tx.$executeRaw`
          UPDATE "HrPayrollRun" SET "status" = 'PAID'::"PayrollRunStatus"
          WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "status" = 'APPROVED'::"PayrollRunStatus" AND "accountSystemId" IS NULL`;
        if (upd !== 1) return "NO" as const;
        await emitOutbox(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, type: "hr.payroll.paid", idempotencyKey: `hr.payroll.paid#${id}`, payload: { runId: id, periodKey: run.periodKey } });
        return "OK" as const;
      }, H34_TX);
      if (r === "BOOKED") continue;
      if (r === "PAID") return { ok: false, note: H37_TEXT.alreadyPaid, code: "ALREADY_PAID" };
      if (r === "STALE") return { ok: false, note: RUN_CHANGED, code: "STALE" }; // HRAPI-7 ◂
      if (r === "POSTING") return { ok: false, note: RUN2_TEXT.posting, code: "POSTING" };
      if (r !== "OK") return { ok: false, note: H37_NOT_APPROVED, code: "NOT_APPROVED" };
      if (nbKeep) // TAXOPT-REVIEW ข้อ 13 ▸ (ข) ของรอบที่ไม่มีสมุด: เหตุผล + ผู้กดจริง + วันจ่ายตามแผนเดิม ◂
        await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: opts.actor?.userId ?? null, action: "hr.payroll.pay.yearKeep", targetType: "HrPayrollRun", targetId: id, after: { runId: id, periodKey: run.periodKey, paidOn: nbToday, plannedYear: nbKeep.plannedYear, paidYear: nbKeep.paidYear, reason: nbKeep.reason, actorId: opts.actor?.userId ?? null, noBook: true } });
      return { ok: true, note: H37_PAID };
    }
    return markPaidBookedH37(ctx, id, run.periodKey, run.accountSystemId, opts);
  }
  return { ok: false, note: RUN2_TEXT.posting, code: "POSTING" };
}

/** HRAPI-7 ▸ จ่ายรอบรุ่น 1 พร้อมเทียบยอดที่คนยืนยันเห็น: ล็อกงวด → ล็อกแถวรอบ → เทียบ → APPROVED→PAID + event เดียวกับ markPaid (ตัวนั้นถูกตรึงไบต์ — ไม่แก้) ◂ */
async function markPaidV1Expected(ctx: Ctx, id: string, expect: RunExpect): Promise<{ ok: boolean; note: string; code?: string }> {
  const out = await tenantDb(ctx).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    const per = await tx.hrPayrollRun.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } });
    if (!per) return "NO" as const;
    await lockRunPeriod(tx, ctx, per.periodKey);
    const cur = await lockRunRow(tx, ctx, id);
    if (cur?.status === "PAID") return "PAID" as const;
    if (!cur || cur.status !== "APPROVED") return "NO" as const;
    if (await runStaleInTx(tx, ctx, cur, expect)) return "STALE" as const;
    const upd = await tx.hrPayrollRun.updateMany({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId, status: "APPROVED" }, data: { status: "PAID" } });
    if (upd.count !== 1) return "NO" as const;
    await emitOutbox(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, type: "hr.payroll.paid", idempotencyKey: `hr.payroll.paid#${id}`, payload: { runId: id, periodKey: per.periodKey } });
    return "OK" as const;
  }, H34_TX);
  if (out === "STALE") return { ok: false, note: RUN_CHANGED, code: "STALE" };
  if (out === "PAID") return { ok: false, note: H37_TEXT.alreadyPaid, code: "ALREADY_PAID" };
  return out === "OK" ? { ok: true, note: H37_PAID } : { ok: false, note: H37_NOT_APPROVED, code: "NOT_APPROVED" };
}

/** booked pay: recorded book alive (ACCOUNT · active) · accrual still POSTED · pay entry + PAID + event in one tx on that book */
async function markPaidBookedH37(ctx: Ctx, id: string, periodKey: string, book: string, opts: MarkPaidRunOpts): Promise<{ ok: boolean; note: string; code?: string }> {
  if (!(await h37BookAlive(ctx.tenantId, book))) return { ok: false, note: H37_TEXT.bookGone, code: "BOOK_GONE" }; // fix r1 F2 (hunter D3)
  const finance = (typeof opts.financeAccountId === "string" && opts.financeAccountId.trim()) || (await payrollPayAccountSetting(ctx)) || null;
  if (!finance) return { ok: false, note: H37_TEXT.payAccount, code: "PAY_ACCOUNT" };
  const today = h37BkkDay(opts.now ?? new Date());
  const paidOn = typeof opts.paidOn === "string" && opts.paidOn ? opts.paidOn : today;
  if (!paidOnOk(periodKey, paidOn, today)) return { ok: false, note: H37_TEXT.payDate, code: "PAY_DATE" };
  // TAXOPT F3 ▸ ปีภาษีของวันจ่ายจริง ≠ ของวันจ่ายตามแผน ⇒ ต้องเลือก (ไม่เลือก = ปฏิเสธ ไม่เขียนอะไร) ◂
  const gate = await payYearGate(ctx, id, periodKey, paidOn, opts);
  if ("stop" in gate) return gate.stop;
  const yearKeep = gate.keep;
  let r: "OK" | "NO" | "POSTING" | "PAID" | "STALE"; // HRAPI-7 ▸ + STALE ◂
  try {
    r = await tenantDb({ tenantId: ctx.tenantId, systemId: book }).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await lockRunPeriod(tx, ctx, periodKey);
      const cur = await lockRunRow(tx, ctx, id);
      if (cur?.status === "PAID") return "PAID" as const;
      if (!cur || cur.status !== "APPROVED") return "NO" as const;
      if (await runStaleInTx(tx, ctx, cur, opts.expect)) return "STALE" as const; // HRAPI-7 ◂
      if (!(await runFinalizedInTx(tx, ctx, id))) return "POSTING" as const;
      const rec = await tx.$queryRaw<{ a: string | null }[]>`SELECT "accountSystemId" AS "a" FROM "HrPayrollRun" WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`;
      if (rec[0]?.a !== book) throw new H37Refusal("POST_FAILED", H37_NOT_APPROVED);
      if (!(await h37BookAlive(ctx.tenantId, book, tx))) throw new H37Refusal("BOOK_GONE", H37_TEXT.bookGone);
      const st = await payrollEntryStateInTx({ tenantId: ctx.tenantId, systemId: book }, id, tx); // fix r1 F3: never pay against an accrual reversed elsewhere
      if ((cur.journalEntryId && st.accrual !== "POSTED") || (st.pay !== null && st.pay !== "POSTED")) throw new H37Refusal("ENTRY_REVERSED", H37_TEXT.entryReversed);
      const fig = await h37RunFiguresInTx(tx, ctx, id);
      const net = fig.items.reduce((s, i) => s + i.netSatang, 0);
      if (!Number.isSafeInteger(net) || net !== cur.totalNetSatang || net < 0) throw new H37Refusal("INCONSISTENT", H37_TEXT.inconsistent);
      const p = await postPayrollPayJV({ tenantId: ctx.tenantId, systemId: book }, { runId: id, periodKey: cur.periodKey, day: paidOn, netSatang: net, financeAccountId: finance, postedById: opts.actor?.userId ?? null }, tx);
      if (!p.ok) throw new H37Refusal(p.code, p.code === "PAY_ACCOUNT" ? H37_TEXT.payAccount : p.text);
      const upd = await tx.$executeRaw`
        UPDATE "HrPayrollRun" SET "status" = 'PAID'::"PayrollRunStatus"
        WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "status" = 'APPROVED'::"PayrollRunStatus"`;
      if (upd !== 1) throw new H37Refusal("POST_FAILED", H37_NOT_APPROVED);
      await emitOutbox(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, type: "hr.payroll.paid", idempotencyKey: `hr.payroll.paid#${id}`, payload: { runId: id, periodKey: cur.periodKey } });
      return "OK" as const;
    }, H34_TX);
  } catch (e) {
    if (e instanceof H37Refusal) return { ok: false, note: e.note, code: e.code };
    throw e;
  }
  if (r === "PAID") return { ok: false, note: H37_TEXT.alreadyPaid, code: "ALREADY_PAID" };
  if (r === "STALE") return { ok: false, note: RUN_CHANGED, code: "STALE" }; // HRAPI-7 ◂
  if (r === "POSTING") return { ok: false, note: RUN2_TEXT.posting, code: "POSTING" };
  if (r !== "OK") return { ok: false, note: H37_NOT_APPROVED, code: "NOT_APPROVED" };
  if (yearKeep) // TAXOPT F3 ▸ (ข) จ่ายตามที่คำนวณไว้: เหตุผล + ผู้กดจริง ◂
    await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: opts.actor?.userId ?? null, action: "hr.payroll.pay.yearKeep", targetType: "HrPayrollRun", targetId: id, after: { runId: id, periodKey, paidOn, plannedYear: yearKeep.plannedYear, paidYear: yearKeep.paidYear, reason: yearKeep.reason, actorId: opts.actor?.userId ?? null } });
  return { ok: true, note: H37_PAID };
}

/**
 * TAXOPT F3 (ก) ▸ คำนวณใหม่เป็นงวดของปีที่จ่าย: กลับรอบเดิมด้วย reverseRun (กลไกเดิม · JV กลับ · ปลดรายการเพิ่ม/หัก) แล้วสร้างรอบใหม่
 *   ของงวดเดิม วันจ่าย = วันจ่ายจริง (createPayrollRunV2 ⇒ ยอดสะสม ytdPriorV2 ของปีที่จ่าย) — รอบใหม่เป็นร่าง ต้องอนุมัติตามขั้นปกติก่อนจ่าย
 *   ไม่แก้ตัวเลขของรอบที่อนุมัติแล้ว · โยงกันด้วยหมายเหตุของทั้งสองรอบ + AuditLog hr.payroll.pay.yearRecalc ◂
 */
/**
 * TAXOPT F3 ▸ ด่านปีภาษีของขั้นจ่าย (ทั้งรอบที่มีสมุด — วันจ่ายจริงที่กรอก — และรอบที่ไม่มีสมุด — วันนี้ · TAXOPT-REVIEW ข้อ 13):
 *   ปีของ `paidOn` = ปีของวันจ่ายตามแผน ⇒ { keep: null } (ทางเดิม) · ต่างปี + ไม่เลือก ⇒ PAY_YEAR_CHANGED · recalculate ⇒ ผลของการคำนวณใหม่ ·
 *   pay_as_calculated + เหตุผล ≥ 5 ⇒ { keep } (ผู้เรียกจ่ายแล้วลง AuditLog) ◂
 */
async function payYearGate(ctx: Ctx, id: string, periodKey: string, paidOn: string, opts: MarkPaidRunOpts): Promise<{ stop: { ok: boolean; note: string; code?: string; newRunId?: string } } | { keep: { plannedYear: number; paidYear: number; reason: string } | null }> {
  const planned = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { payDate: true } });
  const plannedYear = planned ? taxYearOfDay(bkkDay(planned.payDate)) : taxYearOfDay(paidOn);
  const paidYear = taxYearOfDay(paidOn);
  if (plannedYear === paidYear) return { keep: null };
  const choice = opts.yearChoice;
  if (choice !== "recalculate" && choice !== "pay_as_calculated") return { stop: { ok: false, note: PAY_YEAR_TEXT.changed, code: "PAY_YEAR_CHANGED" } };
  if (choice === "recalculate") return { stop: await recalcRunForPayYear(ctx, id, periodKey, paidOn, plannedYear, paidYear, opts) };
  const reason = typeof opts.yearReason === "string" ? opts.yearReason.trim().slice(0, 500) : "";
  if ([...reason].length < 5) return { stop: { ok: false, note: PAY_YEAR_TEXT.reason, code: "PAY_YEAR_REASON" } };
  if (!opts.actor?.userId) return { stop: { ok: false, note: PAY_YEAR_TEXT.recalcNoViewer, code: "PAY_YEAR_CHANGED" } };
  return { keep: { plannedYear, paidYear, reason } };
}

/**
 * HRAPI-78 ▸ FIX-1: คำนวณใหม่ข้ามปี = กลับรอบเดิม (commit) แล้วค่อยสร้างรอบใหม่ คนละธุรกรรม ⇒ เหตุที่ createPayrollRunV2 จะปฏิเสธแน่ ๆ ต้องตรวจ **ก่อนกลับ**
 *   ไม่งั้นงวดเหลือแต่รอบที่กลับแล้ว (สลิปถูกถอน JV ถูกกลับ) · อ่านอย่างเดียว · การ์ดของ op เรียกตัวเดียวกัน · เหตุที่ขึ้นกับเวลา/การแข่งกันยังล้มทีหลังได้ (PAY_YEAR_RECALC_CREATE) ◂ HRAPI-78
 */
export async function payYearRecalcRefusal(ctx: Ctx, viewer: Run2Viewer, input: { runId: string; periodKey: string; paidOn: string }): Promise<{ code: string; reason: string } | null> {
  const { runId, periodKey, paidOn } = input;
  if (!canRunV2(viewer)) return { code: "NO", reason: RUN2_TEXT.no };
  const payDate = new Date(`${paidOn}T12:00:00+07:00`);
  const bad = v2PeriodRefusal(periodKey, payDate);
  if (bad) return bad;
  if ((await getPayrollEngine(ctx)).engineVersion !== 2) return { code: "ENGINE_V1", reason: RUN2_TEXT.engineV1 };
  const law = await loadLawSet(lawDayOf(payDate), undefined, { ssoDay: ssoLawDayOf(periodKey) });
  if (!law.ok) return { code: law.code, reason: LAW_MSG[law.code] };
  // TAXOPT-REVIEW ข้อ 9 ▸ รอบใหม่ของงวดเดิมตั้งค้างจ่ายในงวดเดิม (วันตั้งค้าง = payrollAccrualDay) — งวดบัญชีปิด/ล็อก ⇒ บอกตอนนี้ ก่อนกลับอะไร ◂
  const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { accountSystemId: true } });
  if (run?.accountSystemId) {
    const day = payrollAccrualDay(periodKey, paidOn);
    if (day && !(await bookDayOpen(ctx.tenantId, run.accountSystemId, day)).ok) return { code: "PERIOD_CLOSED", reason: PAY_YEAR_TEXT.recalcPeriodClosed };
  }
  return tenantDb(ctx).$transaction(async (t): Promise<{ code: Run2Code; reason: string } | null> => {
    const tx = t as unknown as Prisma.TransactionClient;
    const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
    if (await legacyBoundIn(tx, ctx, periodKey)) return { code: "LEGACY", reason: LEGACY_REVERSED_BOUND_TH };
    const profiles = await tx.hrSalaryProfile.findMany({ where: scope, select: { employeeId: true, payType: true, baseSalarySatang: true } });
    const member = await periodMembership(tx, ctx, periodKey, profiles.map((p) => p.employeeId));
    const mine = profiles.filter((p) => member.included.has(p.employeeId));
    if (!mine.length) return { code: "NO_PROFILE", reason: noMembersText(periodKey) };
    if (!V2_VARIABLE_PAY && mine.some((p) => p.payType !== "MONTHLY" || p.baseSalarySatang <= 0)) return { code: "VARIABLE_PAY", reason: RUN2_TEXT.variablePay };
    const ids = mine.map((p) => p.employeeId);
    if (await otOpenInTx(tx, ctx, periodKey, ids)) return { code: "OT_OPEN", reason: RUN2_TEXT.otOpen };
    if (await ytdDraftInTx(tx, ctx, runId, payDate)) return { code: "YTD_DRAFT", reason: RUN2_TEXT.ytdDraft };
    if (ytdOverlap(await ytdOpeningsInTx(tx, ctx, paidOn, ids), paidOn)) return { code: "OPENING_OVERLAP", reason: OPENING_TEXT.OPENING_OVERLAP };
    // รายการหักสาย/ขาดที่อนุมัติแล้วแต่ยังไม่เข้ารอบ และข้อมูลเวลาเปลี่ยนไป ⇒ รอบใหม่ของงวดนี้จะถูกปฏิเสธ
    const loose = await tx.hrPayAdjustment.findMany({ where: { ...scope, periodKey, runId: null, status: "APPROVED", kind: "DEDUCTION", sourceType: { in: [...ATT_SOURCES] } }, select: { id: true } });
    if (loose.length && (await (await import("./attendance-pay")).attendanceStaleIdsInTx(tx as never, ctx, loose.map((r) => r.id))).size) return { code: "ATTENDANCE_STALE", reason: ATT_TEXT.stale };
    return null;
  }, H34_TX);
}
async function recalcRunForPayYear(ctx: Ctx, id: string, periodKey: string, paidOn: string, plannedYear: number, paidYear: number, opts: MarkPaidRunOpts): Promise<{ ok: boolean; note: string; code?: string; newRunId?: string }> {
  if (!opts.viewer || !opts.actor?.userId) return { ok: false, note: PAY_YEAR_TEXT.recalcNoViewer, code: "PAY_YEAR_CHANGED" };
  const cur = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { status: true } });
  if (cur?.status === "PAID") return { ok: false, note: PAY_YEAR_TEXT.recalcPaid, code: "ALREADY_PAID" }; // TAXOPT-REVIEW ข้อ 8 (ด่านเร็ว · ด่านจริงอยู่ใต้ล็อกใน reverseRun) ◂
  // HRAPI-78 ▸ FIX-1: เหตุที่สร้างรอบใหม่ไม่ได้แน่ ๆ ⇒ ปฏิเสธก่อนกลับรอบเดิม (รวมงวดบัญชีปิด — ข้อ 9 เดิม) ◂
  const pre = await payYearRecalcRefusal(ctx, opts.viewer, { runId: id, periodKey, paidOn });
  if (pre) return { ok: false, note: pre.code === "PERIOD_CLOSED" ? pre.reason : `${pre.reason} — ยังไม่มีอะไรถูกกลับรายการ`, code: pre.code };
  const why = `ปีภาษีที่จ่ายจริง (${paidYear}) ต่างจากแผน (${plannedYear}) — คำนวณใหม่เป็นงวดของปี ${paidYear}`;
  const rv = await reverseRun(ctx, id, why, opts.actor, { onlyApproved: true, ...(opts.expect ? { expect: opts.expect } : {}) }); // HRAPI-7 ▸ + expect ◂ // TAXOPT-REVIEW ข้อ 8 ▸ PAID (อีกแท็บจ่ายก่อน) = ไม่กลับ ◂
  if (!rv.ok && rv.code === "BAD_STATUS") return { ok: false, note: PAY_YEAR_TEXT.recalcPaid, code: "ALREADY_PAID" };
  if (!rv.ok) return { ok: false, note: rv.note, code: rv.code };
  // HRAPI-78 ▸ FIX-2: รอบเดิมถูกกลับและ commit แล้ว ⇒ การสร้างที่ "โยน" (ธุรกรรมหมดเวลา · ฐานสะดุด) ต้องไม่กลายเป็น "ลองใหม่อีกครั้ง" — เดินทางล้มเดิม พร้อมประวัติ ◂
  const created: { ok: true; id: string } | { ok: false; code: string; reason: string } = await createPayrollRunV2(ctx, opts.viewer, { periodKey, payDate: new Date(`${paidOn}T12:00:00+07:00`) }, { actor: opts.actor }).catch((e: unknown) => {
    console.error("[hr.payroll.pay.yearRecalc] create threw after the reversal", id, reverseErrorCode(e));
    return { ok: false as const, code: "FAILED", reason: "ระบบขัดข้องระหว่างสร้างรอบใหม่" };
  });
  const newRunId = created.ok ? created.id : null;
  const db = tenantDb(ctx);
  await db.hrPayrollRun.updateMany({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, data: { note: `กลับรายการแล้ว: ${why}${newRunId ? ` · รอบใหม่ ${newRunId}` : ""}` } });
  if (newRunId) await db.hrPayrollRun.updateMany({ where: { id: newRunId, tenantId: ctx.tenantId, systemId: ctx.systemId }, data: { note: `คำนวณใหม่แทนรอบ ${id} (จ่ายจริง ${paidOn} · ปีภาษี ${paidYear})` } });
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: opts.actor.userId, action: "hr.payroll.pay.yearRecalc", targetType: "HrPayrollRun", targetId: id, after: { fromRunId: id, toRunId: newRunId, periodKey, paidOn, plannedYear, paidYear, createCode: created.ok ? null : created.code } });
  if (!created.ok) return { ok: false, note: `${PAY_YEAR_TEXT.recalcCreateFailed} · เหตุ: ${created.reason}` /* HRAPI-78 ◂ */, code: "PAY_YEAR_RECALC_CREATE" };
  return { ok: true, note: PAY_YEAR_TEXT.recalcDone, code: "PAY_YEAR_RECALC", newRunId: created.id };
}
/**
 * TAXOPT-REVIEW ข้อ 12 ▸ รอบก่อนหน้า (PAID · พนักงานร่วมกับรอบนี้) ที่ "จ่ายจริงในปีภาษีของรอบนี้แต่แผนอยู่ปีอื่น" และจ่ายก่อนวันจ่ายของรอบนี้
 *   ⇒ ยอดสะสม (ytdPriorV2 · priorPayDayOf) ของรอบนี้รวมรอบเหล่านั้น — ภาษีของรอบนี้จึงรวมส่วนชดเชย (ม.50(1) หักต่อคราวที่จ่าย) · หน้ารอบแสดงหมายเหตุ
 *   รอบที่มีสมุด: วันจ่ายจริง = วันที่ของรายการจ่าย (ตัวอ่านเดียวกับ 1ก/50 ทวิ) · รอบที่ไม่มีสมุด: AuditLog hr.payroll.pay.yearKeep (noBook — วันจ่ายถูกย้ายเป็นวันจ่ายจริงแล้ว)
 *   อ่านอย่างเดียว · ไม่เข้าลายนิ้วมือของรอบ ◂
 */
export async function payYearCatchUpOf(ctx: Ctx, runId: string): Promise<{ periodKey: string; paidOn: string }[]> {
  const db = tenantDb(ctx);
  const me = await db.hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { payDate: true, engineVersion: true, status: true } });
  if (!me || me.engineVersion !== 2 || me.status === "REVERSED") return [];
  const myDay = bkkDay(me.payDate);
  const year = myDay.slice(0, 4);
  const emps = (await db.hrPayrollItem.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, runId }, select: { employeeId: true } })).map((i) => i.employeeId);
  if (!emps.length) return [];
  const prior = await db.hrPayrollItem.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, employeeId: { in: emps }, runId: { not: runId }, run: { status: "PAID" } }, select: { runId: true }, distinct: ["runId"] });
  const ids = prior.map((p) => p.runId);
  if (!ids.length) return [];
  const runs = await db.hrPayrollRun.findMany({ where: { id: { in: ids }, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, periodKey: true, payDate: true } });
  const actual = await payrollPayDatesInTx(ctx.tenantId, ids, db as never);
  const noBookKeep = new Map<string, string>();
  for (const a of await db.auditLog.findMany({ where: { tenantId: ctx.tenantId, action: "hr.payroll.pay.yearKeep", targetType: "HrPayrollRun", targetId: { in: ids } }, select: { targetId: true, after: true } })) {
    const af = (a.after ?? {}) as { noBook?: unknown; paidOn?: unknown; plannedYear?: unknown };
    if (af.noBook === true && typeof af.paidOn === "string" && a.targetId && String(af.plannedYear ?? "") !== af.paidOn.slice(0, 4)) noBookKeep.set(a.targetId, af.paidOn);
  }
  const out: { periodKey: string; paidOn: string }[] = [];
  for (const r of runs) {
    const plan = bkkDay(r.payDate);
    const act = actual.get(r.id);
    const paidOn = act ? bkkDay(act) : noBookKeep.get(r.id);
    const crossed = act ? paidOn!.slice(0, 4) !== plan.slice(0, 4) : !!paidOn;
    if (paidOn && crossed && paidOn.slice(0, 4) === year && paidOn < myDay) out.push({ periodKey: r.periodKey, paidOn });
  }
  return out.sort((a, b) => (a.paidOn < b.paidOn ? -1 : a.paidOn > b.paidOn ? 1 : a.periodKey < b.periodKey ? -1 : 1));
}
/** the recorded book still exists as an ACTIVE ACCOUNT system of this tenant (raw SQL — callable inside a book-scoped tx) */
async function h37BookAlive(tenantId: string, book: string, tx?: Prisma.TransactionClient): Promise<boolean> {
  const db = (tx ?? tenantDb({ tenantId })) as unknown as Prisma.TransactionClient;
  return (await db.$queryRaw<{ n: number }[]>`SELECT 1 AS "n" FROM "AppSystem" WHERE "id" = ${book} AND "tenantId" = ${tenantId} AND "type"::text = 'ACCOUNT' AND "active" = true`).length === 1;
}

/**
 * reverseRun for runs H3.7 owns — `null` = not ours (reverseRun keeps its v1 / H3.4-era path, Q9):
 *   (a) a run with a recorded book (`accountSystemId`) ⇒ tx on THAT book: same gates/claim/carry/unbind/outbox as reverseRun, entries
 *       reversed pay first then accrual (reverseEntry: mirrored lines, its key, today or the first day of the next open period); book gone ⇒ JV_REVERSE_FAILED
 *   (b) a finalized v2 run that has no entry and no book ⇒ reversed without accounting, note reverseNoBook (Q1)
 */
async function reverseRunH37(ctx: Ctx, id: string, reason: string | undefined, actor: PayrollActor | undefined, rOpts?: { onlyApproved?: boolean; expect?: RunExpect } /* TAXOPT-REVIEW ข้อ 8 ◂ */): Promise<{ ok: boolean; note: string; code?: ReverseRefusalCode } | null> {
  const pre = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true, accountSystemId: true, engineVersion: true, inputDigest: true, journalEntryId: true, stepsJson: true } });
  if (!pre) return null;
  const book = pre.accountSystemId;
  const noBook = !book && pre.engineVersion === 2 && !!pre.inputDigest && !pre.journalEntryId && h37Obj(pre.stepsJson).finalized === true;
  if (!book && !noBook) return null;
  const periodKey = pre.periodKey;
  const why = reason?.trim() || `กลับรายการเงินเดือนงวด ${periodKey}`;
  if (book && !(await h37BookAlive(ctx.tenantId, book))) return { ...(await reverseRefused(ctx, actor, id, "JV_REVERSE_FAILED")), note: H37_TEXT.bookGone }; // fix r1 F2 (D3): inactive or gone book ⇒ fixed text, nothing reversed
  type Out = { ok: false; code: ReverseRefusalCode } | { ok: true; prevStatus: string; journalEntryId: string | null; payEntryId: string | null; reversalEntryIds: string[]; adjustmentIds: string[] };
  let m2Void: Money2Void[] = []; // HR MONEY-2 ▸ R1 ◂
  const work = async (t: unknown): Promise<Out> => {
    const tx = t as Prisma.TransactionClient;
    await lockRunPeriod(tx, ctx, periodKey);
    const cur = await lockRunRow(tx, ctx, id);
    if (!cur || cur.periodKey !== periodKey) return { ok: false, code: "NOT_FOUND" };
    if (cur.status === "REVERSED") return { ok: false, code: "ALREADY_REVERSED" };
    if (cur.status !== "APPROVED" && cur.status !== "PAID") return { ok: false, code: "BAD_STATUS" };
    if (rOpts?.onlyApproved && cur.status !== "APPROVED") return { ok: false, code: "BAD_STATUS" }; // TAXOPT-REVIEW ข้อ 8 ▸ จ่ายไปแล้ว (อีกแท็บ) = ไม่กลับ · ใต้ล็อกแถว ◂
    if (await runStaleInTx(tx, ctx, cur, rOpts?.expect)) return { ok: false, code: "STALE" }; // HRAPI-7 ◂
    const claimed = await tx.$executeRaw`
      UPDATE "HrPayrollRun"
      SET "status" = 'REVERSED'::"PayrollRunStatus", "reversedAt" = (now() AT TIME ZONE 'UTC'), "reversedById" = ${actor?.userId ?? null},
          "note" = ${`กลับรายการแล้ว: ${why}`}
      WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
        AND "status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus")`;
    if (claimed !== 1) return { ok: false, code: "ALREADY_REVERSED" };
    await reverseCarryInTx(tx, ctx, id); // H3.4 LATER_RUN / CARRY_BOUND first (rolls everything back)
    m2Void = await money2VoidRefundsInTx(tx, ctx, id); // HR MONEY-2 ▸ R1: claims of this run FOR UPDATE → their live give-backs: unbound ⇒ REJECTED · in a later DRAFT ⇒ REFUND_BOUND ◂
    let rv = { payEntryId: null as string | null, accrualEntryId: null as string | null, reversalEntryIds: [] as string[] };
    if (book) {
      if (!(await h37BookAlive(ctx.tenantId, book, tx))) throw new H37Refusal("BOOK_GONE", H37_TEXT.bookGone);
      try {
        rv = await reversePayrollRunJV({ tenantId: ctx.tenantId, systemId: book }, id, why, tx);
      } catch (e) {
        if ((e as { code?: unknown })?.code === "PAYROLL_ENTRY_NOT_POSTED") throw new H37Refusal("ENTRY_REVERSED", H37_TEXT.entryReversed); // fix r1 F3: reversed elsewhere ⇒ refuse
        throw new JvReverseFailed(e);
      }
    }
    const bound = await tx.$queryRaw<{ id: string }[]>`
      SELECT "id" FROM "HrPayAdjustment"
      WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${id}
      ORDER BY "id" FOR UPDATE`;
    const adjustmentIds = bound.map((b) => b.id);
    const unbound = await tx.$executeRaw`
      UPDATE "HrPayAdjustment" SET "runId" = NULL
      WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${id}`;
    if (unbound !== adjustmentIds.length) throw new ReverseUnbindMismatch();
    await emitOutbox(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, type: "hr.payroll.reversed", idempotencyKey: `hr.payroll.reversed#${id}`, payload: { runId: id, periodKey, adjustmentIds } });
    return { ok: true, prevStatus: cur.status, journalEntryId: cur.journalEntryId, payEntryId: rv.payEntryId, reversalEntryIds: rv.reversalEntryIds, adjustmentIds };
  };
  let out: Out;
  try {
    out = book ? await tenantDb({ tenantId: ctx.tenantId, systemId: book }).$transaction(work, REVERSE_TX_OPTS) : await tenantDb(ctx).$transaction(work, REVERSE_TX_OPTS);
  } catch (e) {
    if (e instanceof CarryBoundRefusal) return { ...(await reverseRefused(ctx, actor, id, "CARRY_BOUND" as unknown as ReverseRefusalCode)), note: RUN2_TEXT.carryBound };
    if (e instanceof LaterRunRefusal) return { ...(await reverseRefused(ctx, actor, id, "LATER_RUN" as unknown as ReverseRefusalCode)), note: RUN2_TEXT.laterRun };
    if (e instanceof RefundBoundRefusal) return { ...(await reverseRefused(ctx, actor, id, "REFUND_BOUND" as unknown as ReverseRefusalCode)), note: e.note }; // HR MONEY-2 ▸ R1 (ข้อความตามสถานะของรอบที่ผูก — F3) ◂
    if (e instanceof H37Refusal) return { ...(await reverseRefused(ctx, actor, id, e.code as unknown as ReverseRefusalCode)), note: e.note };
    const code: ReverseRefusalCode = e instanceof JvReverseFailed ? "JV_REVERSE_FAILED" : "TX_FAILED";
    await logOps("WARN", "hr-payroll", code === "JV_REVERSE_FAILED" ? "กลับรายการรอบจ่าย: กลับ JV ไม่สำเร็จ — ย้อนทั้งธุรกรรม" : "กลับรายการรอบจ่ายไม่สำเร็จ — ย้อนทั้งธุรกรรม", {
      tenantId: ctx.tenantId,
      detail: `runId=${id} systemId=${ctx.systemId} accountSystemId=${book ?? "-"} code=${code} error=${reverseErrorCode(e)}`,
    }).catch(() => undefined);
    return reverseRefused(ctx, actor, id, code);
  }
  if (!out.ok) return reverseRefused(ctx, actor, id, out.code);
  await money2VoidAudits(ctx, actor?.userId ?? null, m2Void, "DEDUCTION_REVERSED", id); // HR MONEY-2 ▸ R1 ◂
  await pp1ResplitAfterReverse(ctx, id, periodKey); // HR PREPROD-1 ▸ V8c: หลัง commit — ใบลาป่วยที่แบ่งส่วนของพนักงานในรอบนี้ที่มีวันในงวดนี้ แบ่งใหม่ (ล็อกต่อพนักงาน) ◂
  await writeAudit({
    tenantId: ctx.tenantId,
    actorType: actor?.userId ? "USER" : "SYSTEM",
    actorId: actor?.userId ?? null,
    action: "hr.payroll.reverse",
    targetType: "HrPayrollRun",
    targetId: id,
    before: { status: out.prevStatus },
    after: {
      status: "REVERSED", runId: id, periodKey, adjustmentCount: out.adjustmentIds.length, journalEntryId: out.journalEntryId, accountSystemId: book ?? null,
      payEntryId: out.payEntryId, reversalEntryIds: out.reversalEntryIds, jvReversed: out.reversalEntryIds.length > 0,
    },
  });
  return { ok: true, note: !book ? H37_TEXT.reverseNoBook : out.reversalEntryIds.length > 0 ? REVERSE_OK : REVERSE_OK_JV_SKIPPED };
}

// ── settings (owner only): payroll book of this HR system + default pay account ──
export type PayrollAccountingViewer = { role: string; userId?: string | null };
const H37_PAY_KEY = "payFinanceAccountId";
async function payrollPayAccountSetting(ctx: Ctx): Promise<string | null> {
  const sys = await tenantDb({ tenantId: ctx.tenantId }).appSystem.findFirst({ where: { id: ctx.systemId, type: "HR" }, select: { settings: true } });
  const v = h37Obj(h37Obj(sys?.settings)[PAYROLL_SETTINGS_KEY])[H37_PAY_KEY];
  return typeof v === "string" && v ? v : null;
}
async function h37WritePaySetting(ctx: Ctx, value: string | null): Promise<boolean> {
  return tenantDb({ tenantId: ctx.tenantId }).$transaction(async (t) => {
    const tx = t as unknown as Prisma.TransactionClient;
    const sys = await lockHrSettings(tx, ctx); // HR-SET-1 ▸ hr:clockpolicy → แถว AppSystem · อ่านใหม่ใต้ล็อก (ลำดับเดียวกับ setPayrollEngine — คีย์ hrPayroll ใช้ร่วมกัน) ◂
    if (!sys) return false;
    const r = await writeHrSettingsKeys(tx, ctx, { [PAYROLL_SETTINGS_KEY]: { ...h37Obj(sys.settings[PAYROLL_SETTINGS_KEY]), [H37_PAY_KEY]: value } }); // HR-SET-1 ▸ เปลี่ยนเฉพาะคีย์ hrPayroll ◂
    return r.count === 1;
  });
}

/** owner picks the payroll book (null = no accounting) — linkPayrollBook (one tx: other links off · link · chart ready) · audit hr.payroll.book */
export async function setPayrollBook(ctx: Ctx, viewer: PayrollAccountingViewer, input: { accountSystemId: string | null }): Promise<{ ok: true } | { ok: false; code: string; reason: string }> {
  if (!viewer || viewer.role !== "OWNER" || !(await payrollOwnerOk(ctx.tenantId, viewer.userId))) return { ok: false, code: "BOOK_OWNER", reason: H37_TEXT.bookOwner }; // fix r1 F7: OWNER membership of ctx.tenant from the DB
  const want = input?.accountSystemId ?? null;
  if (want !== null && typeof want !== "string") return { ok: false, code: "BOOK_NOT_FOUND", reason: H37_TEXT.bookOwner };
  const before = await payrollBookOf(ctx.tenantId, ctx.systemId);
  const r = await linkPayrollBook({ tenantId: ctx.tenantId, hrSystemId: ctx.systemId, accountSystemId: want, actorUserId: viewer.userId ?? null });
  if (!r.ok) return { ok: false, code: r.code, reason: r.text };
  const prevId = before.kind === "ONE" ? before.systemId : null;
  if (prevId !== want && (await payrollPayAccountSetting(ctx))) await h37WritePaySetting(ctx, null); // the default pay account belonged to the old book
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: viewer.userId ?? null, action: "hr.payroll.book", targetType: "AppSystem", targetId: ctx.systemId, before: { accountSystemId: prevId, links: before.kind }, after: { accountSystemId: want } });
  return { ok: true };
}

/** owner picks the default pay account (a money account of the linked book · not archived · useForPay) · null clears · audit hr.payroll.payaccount */
export async function setPayrollPayAccount(ctx: Ctx, viewer: PayrollAccountingViewer, input: { financeAccountId: string | null }): Promise<{ ok: true } | { ok: false; code: string; reason: string }> {
  if (!viewer || viewer.role !== "OWNER" || !(await payrollOwnerOk(ctx.tenantId, viewer.userId))) return { ok: false, code: "BOOK_OWNER", reason: H37_TEXT.bookOwner }; // fix r1 F7
  const want = input?.financeAccountId ?? null;
  if (want !== null) {
    const b = await payrollBookOf(ctx.tenantId, ctx.systemId);
    if (b.kind !== "ONE" || typeof want !== "string" || !(await payrollPayAccountsOf(ctx.tenantId, b.systemId)).some((a) => a.id === want)) return { ok: false, code: "PAY_ACCOUNT", reason: H37_TEXT.payAccount };
  }
  const before = await payrollPayAccountSetting(ctx);
  if (!(await h37WritePaySetting(ctx, want))) return { ok: false, code: "PAY_ACCOUNT", reason: H37_TEXT.payAccount };
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: viewer.userId ?? null, action: "hr.payroll.payaccount", targetType: "AppSystem", targetId: ctx.systemId, before: { financeAccountId: before }, after: { financeAccountId: want } });
  return { ok: true };
}

/** fix r1 — reverseRun's old path re-checks under the row lock: a run H3.7 owns (recorded book, or finalized v2 without JV/book) goes to reverseRunH37 */
class H37Reroute extends Error {}
async function h37OwnsRunInTx(tx: Prisma.TransactionClient, ctx: Ctx, id: string): Promise<boolean> {
  const r = (await tx.$queryRaw<{ a: string | null; v: number; d: string | null; j: string | null; f: boolean | null }[]>`
    SELECT "accountSystemId" AS "a", "engineVersion" AS "v", "inputDigest" AS "d", "journalEntryId" AS "j", ("stepsJson"->>'finalized')::boolean AS "f"
    FROM "HrPayrollRun" WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0];
  return !!r && (!!r.a || (Number(r.v) === 2 && !!r.d && !r.j && r.f === true));
}

/** settings card + mark-paid dialog data (owner page reads; ids/names only — no amounts) */
export async function getPayrollAccounting(ctx: Ctx): Promise<{ books: { id: string; name: string }[]; link: "NONE" | "ONE" | "MANY" | "INACTIVE" | "MISSING" | "OFF"; bookId: string | null; linkedBookId: string | null; payAccounts: { id: string; name: string; type: string }[]; payFinanceAccountId: string | null; lastUnlink: { at: Date; by: string | null } | null }> {
  const tdb = tenantDb({ tenantId: ctx.tenantId });
  const books = await tdb.appSystem.findMany({ where: { type: "ACCOUNT", active: true }, select: { id: true, name: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  const b = await payrollBookOf(ctx.tenantId, ctx.systemId);
  const bookId = b.kind === "ONE" ? b.systemId : null;
  const linkedBookId = "systemId" in b ? b.systemId : null; // fix r1 F6: the OFF / INACTIVE link is shown too
  // fix r1 F2: last time the payroll link was removed (either side) — shown while there is no link
  const un = b.kind === "NONE" ? await tdb.auditLog.findFirst({ where: { tenantId: ctx.tenantId, action: "hr.payroll.book.unlink", targetId: ctx.systemId }, orderBy: { createdAt: "desc" }, select: { createdAt: true, actorId: true } }) : null;
  const by = un?.actorId ? ((await tdb.user.findFirst({ where: { id: un.actorId }, select: { name: true, email: true } }).catch(() => null))?.name ?? null) : null;
  return { books, link: b.kind, bookId, linkedBookId, payAccounts: bookId ? await payrollPayAccountsOf(ctx.tenantId, bookId) : [], payFinanceAccountId: await payrollPayAccountSetting(ctx), lastUnlink: un ? { at: un.createdAt, by } : null };
}
/** fix r1 F6 — owner switches payroll posting of the current link on/off (OWNER from the DB · audited by the account facade) */
export async function setPayrollPosting(ctx: Ctx, viewer: PayrollAccountingViewer, input: { on: boolean }): Promise<{ ok: true } | { ok: false; code: string; reason: string }> {
  if (!viewer || viewer.role !== "OWNER" || !(await payrollOwnerOk(ctx.tenantId, viewer.userId))) return { ok: false, code: "BOOK_OWNER", reason: H37_TEXT.bookOwner };
  const r = await setPayrollLinkPosting({ tenantId: ctx.tenantId, hrSystemId: ctx.systemId, on: input?.on === true, actorUserId: viewer.userId ?? null });
  return r.ok ? { ok: true } : { ok: false, code: r.code, reason: r.text };
}
/** money accounts of the book a run was posted in (mark-paid dialog of that run) */
export async function payAccountsOfRun(ctx: Ctx, runId: string): Promise<{ id: string; name: string; type: string }[]> {
  const r = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { accountSystemId: true } });
  return r?.accountSystemId ? payrollPayAccountsOf(ctx.tenantId, r.accountSystemId) : [];
}

// ── fix r2 (b) — "give back" a recovered claim: REFUND adjustment that names its claim (sourceRef "refund:<claimId>#<refund id>") so the accrual debits the
//   class account of that claim (F5). Rules: engine-2 shop · claim = APPROVED DEDUCTION recovered by an APPROVED/PAID run · amount ≤ what that run
//   deducted for the claim − every earlier non-rejected refund of it · target period without a live run · authorisation from the DB membership
//   (OWNER, or hr.payadjust.request + payroll viewer in the employee's branch) · one tx: per-claim advisory lock → P lock → re-checks → insert PENDING.
//   Refusals are fixed texts without data.
export const GIVE_BACK_TEXT = {
  no: "คืนเงินรายการหักนี้ไม่ได้ — ต้องเป็นรายการหักที่หักในรอบจ่ายที่อนุมัติหรือจ่ายแล้ว และคุณต้องมีสิทธิ์ยื่นรายการเพิ่ม/หัก",
  amount: "จำนวนเงินที่คืนต้องมากกว่า 0 และไม่เกินยอดที่หักไปของรายการนี้ (หักยอดที่คืนไปแล้วออกก่อน)",
  period: "งวดที่คืนเงินต้องเป็นงวดถัดจากรอบจ่ายล่าสุดของพนักงานคนนี้ ที่ยังไม่มีรอบจ่าย และไม่เกินงวดที่พนักงานพ้นสภาพ (รูปแบบ YYYY-MM)",
  engine: "คืนเงินรายการหักได้เฉพาะร้านที่ใช้เครื่องคิดเงินเดือนรุ่น 2",
  ok: "บันทึกการคืนเงินแล้ว — รออนุมัติ แล้วจะเข้ารอบจ่ายของงวดที่เลือก",
  // HR-SCREENFIX-1223 ▸ B2 ◂
  stock: "รายการนี้มาจากการหักค่าของ/ค่าเสียหาย — คืนเงินด้วยการถอนรายการที่ส่วน “หักค่าของ” แล้วบันทึกว่าคืนแล้ว ไม่คืนผ่านเงินเดือน",
} as const;
/** fix r3 (3) — latest period already covered for the employee by an APPROVED/PAID/finalized run + the end-date period (BKK) */
async function giveBackWindowInTx(db: Pick<Prisma.TransactionClient, "$queryRaw">, ctx: Ctx, employeeId: string): Promise<{ lastCovered: string | null; endPeriod: string | null }> {
  const last = (await db.$queryRaw<{ p: string | null }[]>`
    SELECT MAX(r."periodKey") AS "p" FROM "HrPayrollRun" r JOIN "HrPayrollItem" i ON i."runId" = r."id" AND i."tenantId" = r."tenantId" AND i."systemId" = r."systemId"
    WHERE r."tenantId" = ${ctx.tenantId} AND r."systemId" = ${ctx.systemId} AND i."employeeId" = ${employeeId}
      AND (r."status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") OR COALESCE((r."stepsJson"->>'finalized')::boolean, false) = true) AND r."status" <> 'REVERSED'::"PayrollRunStatus"`)[0]?.p ?? null;
  const end = (await db.$queryRaw<{ d: Date | null }[]>`SELECT "endDate" AS "d" FROM "HrEmployee" WHERE "id" = ${employeeId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0]?.d ?? null;
  return { lastCovered: last, endPeriod: end ? h37BkkDay(new Date(end)).slice(0, 7) : null };
}
const nextPeriodOf = (pk: string): string => { const [y, mm] = pk.split("-").map(Number); return mm === 12 ? `${y! + 1}-01` : `${y}-${String(mm! + 1).padStart(2, "0")}`; };
/** fix r3 (3) — the period the give-back form offers: the first period after the employee's latest covered run (and after the claim's run) that has no
 *  live run of this HR system · null when that is after the employee's end-date period (the form is then not shown) */
export async function giveBackPeriodOf(ctx: Ctx, claimId: string): Promise<string | null> {
  const c = await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id: claimId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { employeeId: true, runId: true } });
  if (!c?.runId) return null;
  const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: c.runId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { periodKey: true } });
  if (!run) return null;
  const win = await giveBackWindowInTx(tenantDb(ctx) as unknown as Prisma.TransactionClient, ctx, c.employeeId);
  let p = nextPeriodOf(win.lastCovered && win.lastCovered > run.periodKey ? win.lastCovered : run.periodKey);
  const live = new Set((await tenantDb(ctx).hrPayrollRun.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, status: { not: "REVERSED" } }, select: { periodKey: true } })).map((r) => r.periodKey));
  for (let i = 0; i < 36 && live.has(p); i += 1) p = nextPeriodOf(p);
  return win.endPeriod && p > win.endPeriod ? null : p;
}
export async function giveBackClaim(ctx: Ctx, viewer: { userId?: string | null }, input: { claimId: string; amountSatang: number; periodKey: string; note?: string | null }, opts: AdjustDry & { expect?: { remainingSatang: number } } = {} /* HRAPI-8 ◂ */): Promise<{ ok: true; id: string; remainingSatang?: number } | { ok: false; code: string; reason: string }> {
  const NO = { ok: false as const, code: "NO", reason: GIVE_BACK_TEXT.no };
  const uid = typeof viewer?.userId === "string" ? viewer.userId : "";
  const claimId = typeof input?.claimId === "string" ? input.claimId.trim() : "";
  if (!uid || !claimId) return NO;
  const m = await tenantDb({ tenantId: ctx.tenantId }).membership.findFirst({ where: { tenantId: ctx.tenantId, userId: uid, acceptedAt: { not: null } }, select: { role: true, unitAccess: true, permissions: true } });
  if (!m) return NO;
  if ((await getPayrollEngine(ctx)).engineVersion !== 2) return { ok: false, code: "ENGINE", reason: GIVE_BACK_TEXT.engine };
  const claim = await tenantDb(ctx).hrPayAdjustment.findFirst({ where: { id: claimId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { employeeId: true, kind: true, status: true, runId: true } });
  if (!claim || claim.kind !== "DEDUCTION" || claim.status !== "APPROVED" || !claim.runId) return NO;
  if (m.role !== "OWNER") {
    // fix r3 (4): branch rule = the adjustment request path (payroll-actions.ts payTarget → scope.ts unitTargetOf): a branch-limited requester is refused
    //   for an employee of another branch AND for an employee without a unit (only OWNER / all-branch viewers reach those)
    const mc = { role: m.role, unitAccess: (Array.isArray(m.unitAccess) ? m.unitAccess : []) as string[], permissions: (m.permissions ?? {}) as Record<string, unknown> } as MembershipCtx;
    if (await payScopeBlocked(ctx, hrScopeOf({ role: m.role, unitAccess: m.unitAccess }), claim.employeeId)) return NO; // HR PREPROD-1 ▸ R4: ยืมตัวไม่ขยายขอบเขตค่าจ้าง — คำตอบ "ไม่พบ" เดิม ◂
    const emp = await employeeUnitsOf(ctx, claim.employeeId);
    const tgt = emp ? unitTargetOf(hrScopeOf({ role: m.role, unitAccess: m.unitAccess }), emp, new Date()) : { ok: false as const };
    if (!tgt.ok || !canViewPayroll(mc) || !evaluate(mc, { module: "hr", action: "hr.payadjust.request", ...("unitId" in tgt && tgt.unitId ? { unitId: tgt.unitId } : {}) } as never)) return NO;
  }
  if (await claimFromStock(tenantDb(ctx), ctx, claimId)) return { ok: false, code: "STOCK_CHARGE", reason: GIVE_BACK_TEXT.stock }; // HR-SCREENFIX-1223 ▸ B2: เงินก้อนเดียวคืนได้ทางเดียว (ถอนรายการหักค่าของ) — ทุกทางที่เรียกบริการนี้ ◂
  const amount = Number(input?.amountSatang);
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > HR_INT_MAX) return { ok: false, code: "AMOUNT", reason: GIVE_BACK_TEXT.amount };
  const p = typeof input?.periodKey === "string" ? input.periodKey.trim() : "";
  if (!PERIOD_RE.test(p)) return { ok: false, code: "PERIOD", reason: GIVE_BACK_TEXT.period };
  type R = { ok: true; id: string; remainingSatang?: number } | { ok: false; code: string; reason: string };
  const out = await tenantDb(ctx).$transaction(async (t): Promise<R> => {
    const tx = t as unknown as Prisma.TransactionClient;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`hr:giveback:${ctx.systemId}:${claimId}`}, 0))`;
    await lockRunPeriod(tx, ctx, p);
    const c = (await tx.$queryRaw<{ e: string; k: string; s: string; r: string | null; amt: number }[]>`
      SELECT "employeeId" AS "e", "kind"::text AS "k", "status"::text AS "s", "runId" AS "r", "amountSatang" AS "amt" FROM "HrPayAdjustment"
      WHERE "id" = ${claimId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} FOR UPDATE`)[0];
    if (!c || c.k !== "DEDUCTION" || c.s !== "APPROVED" || !c.r) return NO;
    const run = (await tx.$queryRaw<{ st: string; v: number; d: string | null }[]>`SELECT "status"::text AS "st", "engineVersion" AS "v", "inputDigest" AS "d" FROM "HrPayrollRun" WHERE "id" = ${c.r} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0];
    if (!run || (run.st !== "APPROVED" && run.st !== "PAID")) return NO;
    let deducted = Number(c.amt);
    if (Number(run.v) === 2 && run.d) {
      const item = (await tx.$queryRaw<{ j: unknown }[]>`SELECT "snapshotJson" AS "j" FROM "HrPayrollItem" WHERE "runId" = ${c.r} AND "employeeId" = ${c.e} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0];
      const lines = (h37Obj(item?.j).lines as { code?: string; ref?: string; amountSatang?: number }[] | undefined) ?? [];
      deducted = -lines.filter((l) => l?.code === "DEDUCTION" && l?.ref === claimId).reduce((sum, l) => sum + Number(l.amountSatang ?? 0), 0);
    }
    const prior = Number((await tx.$queryRaw<{ n: bigint | number | null }[]>`
      SELECT COALESCE(SUM("amountSatang"), 0) AS "n" FROM "HrPayAdjustment"
      WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "kind"::text = 'REFUND' AND ("sourceRef" = ${`${REFUND_OF_PREFIX}${claimId}`} OR "sourceRef" LIKE ${`${REFUND_OF_PREFIX}${claimId}#%`}) AND "status"::text <> 'REJECTED'`)[0]?.n ?? 0);
    if (opts.expect && opts.expect.remainingSatang !== deducted - prior) return { ok: false, code: "STALE", reason: ADJ_CHANGED }; // HRAPI-8 ▸ ยอดที่ยังคืนได้ต่างจากที่คนเห็น ◂
    if (!Number.isSafeInteger(deducted) || amount > deducted - prior) return { ok: false, code: "AMOUNT", reason: GIVE_BACK_TEXT.amount };
    const live = await tx.$queryRaw<{ n: number }[]>`SELECT 1 AS "n" FROM "HrPayrollRun" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "periodKey" = ${p} AND "status" <> 'REVERSED'::"PayrollRunStatus" LIMIT 1`;
    if (live.length) return { ok: false, code: "PERIOD", reason: GIVE_BACK_TEXT.period };
    // fix r3 (3): the period must still be picked up for THIS employee — after the claim's deduction run and after the latest
    //   APPROVED/PAID/finalized run that covers the employee, and not after the employee's end-date period
    const win = await giveBackWindowInTx(tx, ctx, c.e);
    const dedP = (await tx.$queryRaw<{ p: string }[]>`SELECT "periodKey" AS "p" FROM "HrPayrollRun" WHERE "id" = ${c.r} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0]?.p ?? "";
    if (p <= dedP || (win.lastCovered && p <= win.lastCovered) || (win.endPeriod && p > win.endPeriod)) return { ok: false, code: "PERIOD", reason: GIVE_BACK_TEXT.period };
    if (opts.dryRun) return { ok: true, id: "", remainingSatang: deducted - prior }; // HRAPI-8 ◂
    const id = `rf${randomUUID().replace(/-/g, "")}`;
    await tx.$executeRaw`
      INSERT INTO "HrPayAdjustment" ("id", "tenantId", "systemId", "employeeId", "periodKey", "kind", "amountSatang", "note", "status", "requestedById", "sourceType", "sourceRef", "createdAt")
      VALUES (${id}, ${ctx.tenantId}, ${ctx.systemId}, ${c.e}, ${p}, 'REFUND'::"HrPayItemKind", ${amount}, ${typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 200) : null}, 'PENDING'::"HrPayItemStatus", ${uid},
        'MANUAL'::"HrPaySource", ${`${REFUND_OF_PREFIX}${claimId}#${id}`}, (now() AT TIME ZONE 'UTC'))`;
    return { ok: true, id };
  }, H34_TX);
  if (!out.ok || opts.dryRun) return out; // HRAPI-8 ▸ + dryRun ◂
  await writeAudit({ tenantId: ctx.tenantId, actorType: "USER", actorId: uid, action: "hr.payadjust.request", targetType: "HrPayAdjustment", targetId: out.id, after: { kind: "REFUND", claimId, periodKey: p, amountSatang: amount } });
  return out;
}
// ◂ HR H3.7

// ═══════════════════ HRAPI-78 ▸ F1: เส้นทางเงินของรายการหักหนึ่งแถว (อ่านอย่างเดียว · ผู้เรียก = ทาง op/ตัวห่อเท่านั้น หน้าจอไม่เรียก) ═══════════════════
//   รอบรุ่น 2 หักได้ไม่เกินเพดาน ⇒ ส่วนที่เหลือกลายเป็นแถว CARRY_FORWARD "cf:<รอบ>:<พนักงาน>:DAMAGES" ของงวดหลัง ซึ่งถูกหักต่อและอาจยกต่อไปอีก
//   ⇒ เงินของรายการหักค่าของหนึ่งใบอาจอยู่หลายแถว การคืนซ้ำต้องตรวจทุกแถว
type ClaimDb = Pick<Prisma.TransactionClient, "$queryRaw">;
type ClaimRow = { id: string; employeeId: string; amountSatang: number; runId: string | null; status: string; sourceType: string | null; sourceRef: string | null; periodKey: string };
const CLAIM_CHAIN_MAX = 60;
const claimRowsOf = (db: ClaimDb, ctx: Ctx, by: Prisma.Sql): Promise<ClaimRow[]> => db.$queryRaw<ClaimRow[]>`
  SELECT "id", "employeeId", "amountSatang", "runId", "status"::text AS "status", "sourceType"::text AS "sourceType", "sourceRef", "periodKey" FROM "HrPayAdjustment"
  WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "kind"::text = 'DEDUCTION' AND ${by} ORDER BY "id"`;
/** ยอดที่รอบหักจริงของแต่ละแถว (รุ่น 2 = บรรทัดในสลิป · รุ่น 1 = เต็มยอด) */
async function takenInRun(db: ClaimDb, ctx: Ctx, runId: string, employeeId: string): Promise<(row: { id: string; amountSatang: number }) => number> {
  const run = (await db.$queryRaw<{ v: number; d: string | null; j: unknown }[]>`
    SELECT r."engineVersion" AS "v", r."inputDigest" AS "d", i."snapshotJson" AS "j" FROM "HrPayrollRun" r
    LEFT JOIN "HrPayrollItem" i ON i."runId" = r."id" AND i."employeeId" = ${employeeId} AND i."tenantId" = r."tenantId" AND i."systemId" = r."systemId"
    WHERE r."id" = ${runId} AND r."tenantId" = ${ctx.tenantId} AND r."systemId" = ${ctx.systemId}`)[0];
  if (!run || Number(run.v) !== 2 || !run.d) return (row) => row.amountSatang;
  const lines = (h37Obj(run.j).lines as { code?: string; ref?: string; amountSatang?: number }[] | undefined) ?? [];
  return (row) => -lines.filter((l) => l?.code === "DEDUCTION" && l?.ref === row.id).reduce((sum, l) => sum + Number(l.amountSatang ?? 0), 0);
}
export type ClaimTrail = {
  /** หักจริงในรอบของแถวนี้ · ส่วนที่ยังไม่ได้หัก · แถวยกยอดที่รับช่วงส่วนนั้น (ไม่มี = งวดสุดท้ายของคนที่ออก) */
  takenSatang: number; restSatang: number; carry: { periodKey: string; runStatus: string | null } | null;
  /** แถวนี้และแถวยกยอดทุกทอด */
  rowIds: string[];
};
/** แถวหักที่ผูกรอบแล้ว → หักจริงเท่าไร และส่วนที่เหลือไปอยู่แถวไหน */
export async function claimTrailOf(db: ClaimDb, ctx: Ctx, adjustmentId: string): Promise<ClaimTrail | null> {
  let row: ClaimRow | undefined = (await claimRowsOf(db, ctx, Prisma.sql`"id" = ${adjustmentId}`))[0];
  if (!row?.runId) return null;
  const rowIds = [row.id];
  let first: Pick<ClaimTrail, "takenSatang" | "restSatang" | "carry"> | null = null;
  for (let i = 0; row?.runId && i < CLAIM_CHAIN_MAX; i += 1) {
    const cur: ClaimRow = row;
    const taken = (await takenInRun(db, ctx, cur.runId!, cur.employeeId))(cur);
    const rest = cur.amountSatang - taken;
    const next: ClaimRow | undefined = rest > 0 ? (await claimRowsOf(db, ctx, Prisma.sql`"sourceType"::text = 'CARRY_FORWARD' AND "sourceRef" = ${`cf:${cur.runId}:${cur.employeeId}:DAMAGES`} AND "status"::text <> 'REJECTED'`))[0] : undefined;
    if (!first) {
      const st: string | null = next?.runId ? ((await db.$queryRaw<{ s: string }[]>`SELECT "status"::text AS "s" FROM "HrPayrollRun" WHERE "id" = ${next.runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0]?.s ?? null) : null;
      first = { takenSatang: taken, restSatang: rest, carry: next ? { periodKey: next.periodKey, runStatus: st } : null };
    }
    if (next && !rowIds.includes(next.id)) rowIds.push(next.id);
    row = next;
  }
  return { ...first!, rowIds };
}
/** มีเงินคืนผ่านเงินเดือน (REFUND ที่ไม่ถูกปฏิเสธ) อ้างแถวใดแถวหนึ่งไหม · `lock` = ล็อกแถวหักก่อนนับ (การยื่นคืนเงินถือแถวเดียวกัน FOR UPDATE จนบันทึกเสร็จ ⇒ ไม่หลุดกัน) */
export async function claimRefundFiled(db: ClaimDb, ctx: Ctx, rowIds: readonly string[], lock = false): Promise<boolean> {
  if (!rowIds.length) return false;
  if (lock) await db.$queryRaw`SELECT "id" FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join([...rowIds])}) ORDER BY "id" FOR UPDATE`;
  for (const id of rowIds) {
    const hit = await db.$queryRaw<{ n: number }[]>`
      SELECT 1 AS "n" FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "kind"::text = 'REFUND' AND "status"::text <> 'REJECTED'
        AND ("sourceRef" = ${`${REFUND_OF_PREFIX}${id}`} OR "sourceRef" LIKE ${`${REFUND_OF_PREFIX}${id}#%`}) LIMIT 1`;
    if (hit.length) return true;
  }
  return false;
}
/** แถวหักนี้คือเงินของรายการหักค่าของ (ตัวแถวเอง หรือแถวยกยอดที่มีส่วนที่หักไม่หมดของรายการหักค่าของรวมอยู่) — คืนเงินได้ทางเดียว = ถอนรายการหักค่าของ */
export async function claimFromStock(db: ClaimDb, ctx: Ctx, adjustmentId: string): Promise<boolean> {
  const queue: string[] = [adjustmentId];
  const seen = new Set<string>();
  while (queue.length && seen.size < CLAIM_CHAIN_MAX) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const row = (await claimRowsOf(db, ctx, Prisma.sql`"id" = ${id}`))[0];
    if (row?.sourceType === "INVENTORY_ISSUE") return true;
    const ref = row?.sourceType === "CARRY_FORWARD" ? /^cf:([^:]+):([^:]+):DAMAGES$/.exec(row.sourceRef ?? "") : null;
    if (!ref) continue;
    const taken = await takenInRun(db, ctx, ref[1]!, ref[2]!);
    for (const b of await claimRowsOf(db, ctx, Prisma.sql`"runId" = ${ref[1]!} AND "employeeId" = ${ref[2]!}`)) if (b.amountSatang > taken(b)) queue.push(b.id);
  }
  return false;
}
// ◂ HRAPI-78
/** หน้ารายการเพิ่ม/หัก (HR-SCREENFIX-1223 ▸ B2): แถวนี้เป็นเงินของรายการหักค่าของไหม */
export const isStockClaim = (ctx: Ctx, adjustmentId: string): Promise<boolean> => claimFromStock(tenantDb(ctx), ctx, adjustmentId);

// ═══════════════════ HR-SCREENFIX-1223 ▸ B2 B3: ถอนรายการหักค่าของที่อยู่ในรอบอนุมัติ/จ่ายแล้ว — ค้างคืน = ที่หักจริง · ส่วนที่ยังไม่ได้หัก = ยกเลิก ═══════════════════
//   ส่วนของรายการนี้ไหลไปตามแถวยกยอด (แถวยกยอดหนึ่งแถวรวมได้หลายรายการ): ส่วนที่เหลือหลังแต่ละรอบ = min(ส่วนที่เข้ามา, ยอดที่รอบนั้นหักไม่ได้ของแถว)
//   ⇒ เงินที่หักได้นับเป็นของรายการอื่นในแถวก่อน · ค้างคืน + ส่วนที่ยกเลิก = ยอดเต็มเสมอ จึงไม่มีใครได้หรือเสียเกิน
//   ส่วนที่ยกเลิกถูกตัดออกจากทุกแถวในสาย (รวมแถวที่ผูกรอบแล้ว — รอบ/สลิป/บัญชีอ่านจาก snapshot ไม่เปลี่ยน) ⇒ กลับรายการรอบภายหลังแล้วหักใหม่ = หักเท่าที่ค้างคืนพอดี
//   แถวที่เหลือ 0 = REJECTED (ไม่มีวันเข้ารอบอีก) · ผู้เรียก = stock-charge.ts เท่านั้น (ไฟล์นี้เป็นที่เดียวที่เขียนแถวรายการเงิน)
export type StockShare = {
  /** หักจริงรวมทุกรอบ (= ค้างคืน) · ยังไม่ได้หัก (= จะยกเลิก) */
  owedSatang: number; dropSatang: number;
  /** ส่วนที่ยังไม่ได้หักถอนตอนนี้ไม่ได้: อยู่ในรอบร่างของงวดนี้ · หรือรอบกำลังลงบัญชี (ยังไม่เขียนแถวยกยอด) */
  blocked: { why: "DRAFT" | "POSTING"; periodKey: string } | null;
  rowIds: string[]; endPeriod: string | null;
};
/** แถวหักที่ผูกรอบแล้ว → หักจริงรวมเท่าไร · ยังไม่ผูกรอบ/ไม่พบ = null */
export async function stockShareOf(db: ClaimDb, ctx: Ctx, adjustmentId: string): Promise<StockShare | null> {
  let row: ClaimRow | undefined = (await claimRowsOf(db, ctx, Prisma.sql`"id" = ${adjustmentId}`))[0];
  if (!row?.runId) return null;
  const full = row.amountSatang;
  let share = full;
  const rowIds: string[] = [];
  let blocked: StockShare["blocked"] = null;
  let endPeriod: string | null = null;
  for (let i = 0; row && i < CLAIM_CHAIN_MAX; i += 1) {
    const cur: ClaimRow = row;
    rowIds.push(cur.id);
    if (!cur.runId) { endPeriod = cur.periodKey; break; }
    const run: { s: string; v: number; p: string } | undefined = (await db.$queryRaw<{ s: string; v: number; p: string }[]>`SELECT "status"::text AS "s", "engineVersion" AS "v", "periodKey" AS "p" FROM "HrPayrollRun" WHERE "id" = ${cur.runId} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}`)[0];
    if (i > 0 && run?.s === "DRAFT") { blocked = { why: "DRAFT", periodKey: run.p }; break; }
    const rest = Math.max(0, cur.amountSatang - (await takenInRun(db, ctx, cur.runId, cur.employeeId))(cur));
    share = Math.min(share, rest);
    if (share <= 0) break;
    const next: ClaimRow | undefined = (await claimRowsOf(db, ctx, Prisma.sql`"sourceType"::text = 'CARRY_FORWARD' AND "sourceRef" = ${`cf:${cur.runId}:${cur.employeeId}:DAMAGES`} AND "status"::text <> 'REJECTED'`))[0];
    if (!next && Number(run?.v) === 2 && run?.s === "APPROVED" && !(await runFinalizedInTx(db, ctx, cur.runId))) blocked = { why: "POSTING", periodKey: run.p };
    row = next;
  }
  return { owedSatang: full - share, dropSatang: share, blocked, rowIds, endPeriod };
}
/** ล็อกสายของรายการหัก (งวดของแถวยกยอดที่ยังไม่เข้ารอบ → ทุกแถว FOR UPDATE เรียง id) แล้วอ่านซ้ำใต้ล็อก — สายเปลี่ยนระหว่างรอ = "CHANGED" */
export async function lockStockShareInTx(tx: Prisma.TransactionClient, ctx: Ctx, adjustmentId: string): Promise<StockShare | null | "CHANGED"> {
  const a = await stockShareOf(tx, ctx, adjustmentId);
  if (!a) return null;
  if (a.endPeriod) await lockRunPeriod(tx, ctx, a.endPeriod);
  await tx.$queryRaw`SELECT "id" FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join(a.rowIds)}) ORDER BY "id" FOR UPDATE`;
  const b = await stockShareOf(tx, ctx, adjustmentId);
  return b && b.endPeriod === a.endPeriod && b.rowIds.join() === a.rowIds.join() ? b : "CHANGED";
}
/** ตัดส่วนที่ยังไม่ได้หักออกจากทุกแถวในสาย (ผู้เรียกถือล็อกจาก lockStockShareInTx) · คืนจำนวนแถวที่แก้ */
export async function dropStockShareInTx(tx: Prisma.TransactionClient, ctx: Ctx, share: StockShare, actorId: string, now: Date): Promise<number> {
  if (share.blocked || share.dropSatang <= 0) return 0;
  let n = 0;
  for (const id of share.rowIds) {
    const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId, id };
    n += (await tx.hrPayAdjustment.updateMany({ where: { ...scope, amountSatang: { gt: share.dropSatang } }, data: { amountSatang: { decrement: share.dropSatang } } })).count
      || (await tx.hrPayAdjustment.updateMany({ where: { ...scope, amountSatang: share.dropSatang }, data: { status: "REJECTED", decidedById: actorId, decidedAt: now } })).count;
  }
  if (n !== share.rowIds.length) throw new Error("stock share drop: row count mismatch"); // ใต้ล็อกแถว — ไม่ควรเกิด · ย้อนทั้งธุรกรรม
  return n;
}
// ◂ HR-SCREENFIX-1223

// ═══════════════════ HR MONEY-2 ▸ แก้เงินจากการล่า H5.2 (M1 คืนเงินที่รายการหักไม่ได้หักจริงแล้ว · m3 ยอดเกิน int4) ═══════════════════
//   brief ledger/hr-briefs/hr-brief-MONEY-2.md · สัญญา scripts/qc-hr-money-2.mts · ข้อความคงที่ไทยทุกไบต์ (ไม่มีชื่อ/ยอด/id)
//   R1 รายการหัก "ยังมีผล" = แถวยังอยู่ · DEDUCTION · APPROVED · ผูกรอบ (runId) ที่ APPROVED/PAID — ไม่ตรวจยอดซ้ำกับบรรทัด
//      คืนเงิน (REFUND · sourceRef "refund:<claimId>#…") ของรายการหักที่ไม่มีผลแล้ว: ไม่ผูกเข้ารอบ (คง APPROVED + ป้าย REFUND_HELD) ·
//      กลับรายการรอบของรายการหัก / ลบรายการหัก = ยกเลิก (REJECTED) ใน tx เดียวกัน · อยู่ในร่างงวดหลังแล้ว = ปฏิเสธการกลับรายการ (REFUND_BOUND — แบบ CARRY_BOUND)
//      ลำดับล็อก: P → แถวรอบ → รายการหักของรอบ FOR UPDATE → แถวคืนเงิน FOR UPDATE (สร้างรอบงวดหลังล็อกแถวคืนเงินเท่านั้น ไม่ล็อกรายการหัก ⇒ ไม่มีวงรอ)
//   R4 ก่อนเขียนรอบ: ยอดรวม · ช่องเงินของแถว · (รุ่น 2) ยอดบรรทัดบัญชีตั้งค้างจ่าย (accrualAmountsV2) ต้อง ≤ 2,147,483,647 สตางค์
export const MONEY2_TEXT = {
  refundBound: "การคืนเงินของรายการหักในรอบนี้อยู่ในรอบจ่ายงวดถัดไปแล้ว — ลบร่างหรือกลับรายการรอบงวดถัดไปก่อน แล้วจึงกลับรายการรอบนี้",
  /** F3: คืนเงินผูกกับรอบที่ไม่ใช่ร่างและไม่ใช่อนุมัติ/จ่ายแล้ว (เช่น รอบที่กลับรายการไว้ก่อนมีการปลดรายการ) */
  refundStuck: "การคืนเงินของรายการหักในรอบนี้ยังผูกอยู่กับรอบจ่ายอื่น — ให้ผู้ดูแลระบบตรวจสอบรายการคืนเงินนั้นก่อน แล้วจึงกลับรายการรอบนี้",
  runLimit: "ยอดรวมของรอบจ่ายนี้เกิน 21,474,836.47 บาท ซึ่งเป็นยอดสูงสุดที่ระบบเงินเดือนรับได้ต่อรอบ — แยกพนักงานไปอีกระบบ HR แล้วสร้างรอบจ่ายแยกกัน",
} as const;
const MONEY2_INT4_MAX = 2_147_483_647;
class RefundBoundRefusal extends Error {
  constructor(readonly note: string = MONEY2_TEXT.refundBound) {
    super("REFUND_BOUND");
  }
}
type Money2Void = { id: string; claimId: string };
const money2Over = (vals: number[]): boolean => vals.some((v) => !Number.isSafeInteger(v) || v > MONEY2_INT4_MAX || v < -MONEY2_INT4_MAX - 1);

/** R4 รุ่น 1: ยอดรวมของรอบ + ช่องเงินของทุกแถว */
function money2OverV1(items: RunItemRow[], totals: RunTotals): boolean {
  return money2Over([...Object.values(totals), ...items.flatMap((i) => [i.grossSatang, i.ssoBaseSatang, i.ssoEmployeeSatang, i.ssoEmployerSatang, i.whtSatang, i.netSatang, i.addSatang, i.deductSatang])]);
}
/** R4 รุ่น 2: ยอดรวม · ช่องเงินของแถว · ยอดบรรทัดบัญชีตั้งค้างจ่ายที่รอบนี้จะลง (มีหรือไม่มีสมุดบัญชี — Dr เงินเดือน = Σ gross + ยอดหักคืนอาจเกินแม้ยอดรวมไม่เกิน) */
async function money2OverV2InTx(tx: Prisma.TransactionClient, ctx: Ctx, built: V2Built): Promise<boolean> {
  if (money2Over([...Object.values(built.totals), ...built.items.flatMap(({ result: r }) => [r.grossSatang, r.ssoBaseSatang, r.ssoEmployeeSatang, r.ssoEmployerSatang, r.whtSatang, r.netSatang, r.addSatang, r.deductSatang])])) return true;
  const bound = built.adjustmentIds.length
    ? (await tx.$queryRaw<{ id: string; employeeId: string; kind: string; sourceType: string | null; sourceRef: string | null; amountSatang: number }[]>`
        SELECT "id", "employeeId", "kind"::text AS "kind", "sourceType"::text AS "sourceType", "sourceRef", "amountSatang"
        FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join(built.adjustmentIds)})`).map((b) => ({ ...b, amountSatang: Number(b.amountSatang) }))
    : [];
  const items: AccrualItem[] = built.items.map(({ employeeId, result: r, snapshot }) => ({ employeeId, grossSatang: r.grossSatang, ssoEmployeeSatang: r.ssoEmployeeSatang, ssoEmployerSatang: r.ssoEmployerSatang, whtSatang: r.whtSatang, netSatang: r.netSatang, snapshotJson: snapshot }));
  const am = accrualAmountsV2(items, bound, await h37RefundClaimsInTx(tx, ctx, bound));
  return am.ok ? money2Over(Object.values(am.amounts).map(Number)) : false;
}

/** R1 แถวคืนเงิน (ในชุด ids) ที่รายการหักต้นทางไม่มีผลแล้ว → id แถวคืนเงิน ⇒ id พนักงาน · อ่านอย่างเดียว (ไม่ล็อกรายการหัก) */
async function money2HeldRefundsInTx(tx: Prisma.TransactionClient, ctx: Ctx, ids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!ids.length) return out;
  const rf = await tx.$queryRaw<{ id: string; e: string; ref: string | null }[]>`
    SELECT "id", "employeeId" AS "e", "sourceRef" AS "ref" FROM "HrPayAdjustment"
    WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join(ids)}) AND "kind"::text = 'REFUND' AND "sourceRef" LIKE ${`${REFUND_OF_PREFIX}%`}`;
  if (!rf.length) return out;
  const claimIds = [...new Set(rf.map((r) => refundClaimIdOf(r.ref)).filter((x): x is string => !!x))];
  const standing = new Set(
    claimIds.length
      ? (await tx.$queryRaw<{ id: string }[]>`
          SELECT a."id" FROM "HrPayAdjustment" a JOIN "HrPayrollRun" r ON r."id" = a."runId" AND r."tenantId" = a."tenantId" AND r."systemId" = a."systemId"
          WHERE a."tenantId" = ${ctx.tenantId} AND a."systemId" = ${ctx.systemId} AND a."id" IN (${Prisma.join(claimIds)})
            AND a."kind"::text = 'DEDUCTION' AND a."status"::text = 'APPROVED' AND r."status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus")`).map((r) => r.id)
      : [],
  );
  for (const r of rf) {
    const c = refundClaimIdOf(r.ref);
    if (!c || !standing.has(c)) out.set(r.id, r.e);
  }
  return out;
}
/** R1 กลับรายการรอบ: รายการหักของรอบ FOR UPDATE → คืนเงินที่ยังมีผลของรายการเหล่านั้น */
async function money2VoidRefundsInTx(tx: Prisma.TransactionClient, ctx: Ctx, runId: string): Promise<Money2Void[]> {
  const claims = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" = ${runId} AND "kind"::text = 'DEDUCTION' ORDER BY "id" FOR UPDATE`;
  return money2VoidOfClaimsInTx(tx, ctx, claims.map((c) => c.id), true);
}
/**
 * R1 คืนเงินที่ยังมีผล (PENDING/APPROVED) ของรายการหักชุดนี้ — ล็อกแถว FOR UPDATE (ทางเดียวกับที่สร้างรอบงวดหลังล็อก) ·
 * ยังไม่เข้ารอบ ⇒ REJECTED (runId ว่าง · decidedAt ตอนนี้) · `refuseBound`: อยู่ในรอบที่อนุมัติ/จ่ายแล้ว = LATER_RUN · ในร่าง = REFUND_BOUND ·
 * UPDATE ได้น้อยกว่าที่อ่าน (ถูกผูกระหว่างนั้น) = REFUND_BOUND (กติกาเดียวกับ reverseCarryInTx)
 */
async function money2VoidOfClaimsInTx(tx: Prisma.TransactionClient, ctx: Ctx, claimIds: string[], refuseBound: boolean): Promise<Money2Void[]> {
  if (!claimIds.length) return [];
  const rows = await tx.$queryRaw<{ id: string; runId: string | null; ref: string | null }[]>`
    SELECT "id", "runId", "sourceRef" AS "ref" FROM "HrPayAdjustment"
    WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "kind"::text = 'REFUND' AND "status"::text IN ('PENDING', 'APPROVED')
      AND split_part("sourceRef", '#', 1) IN (${Prisma.join(claimIds.map((c) => `${REFUND_OF_PREFIX}${c}`))})
    ORDER BY "id" FOR UPDATE`;
  const boundRuns = [...new Set(rows.map((r) => r.runId).filter((x): x is string => !!x))];
  if (boundRuns.length && refuseBound) {
    const st = await tx.$queryRaw<{ s: string }[]>`SELECT "status"::text AS "s" FROM "HrPayrollRun" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join(boundRuns)})`;
    if (st.some((x) => x.s === "APPROVED" || x.s === "PAID")) throw new LaterRunRefusal("LATER_RUN");
    if (st.length === boundRuns.length && st.every((x) => x.s === "DRAFT")) throw new RefundBoundRefusal();
    throw new RefundBoundRefusal(MONEY2_TEXT.refundStuck); // F3: รอบที่ผูกไม่ใช่ร่าง/อนุมัติ/จ่าย (หรือหาไม่พบ) ⇒ ยังปฏิเสธ ด้วยข้อความที่จริง
  }
  const live = rows.filter((r) => r.runId === null);
  if (!live.length) return [];
  const n = await tx.$executeRaw`
    UPDATE "HrPayAdjustment" SET "status" = 'REJECTED'::"HrPayItemStatus", "runId" = NULL, "decidedAt" = (now() AT TIME ZONE 'UTC')
    WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "id" IN (${Prisma.join(live.map((r) => r.id))}) AND "runId" IS NULL AND "status"::text IN ('PENDING', 'APPROVED')`;
  if (n !== live.length) throw new RefundBoundRefusal();
  return live.map((r) => ({ id: r.id, claimId: refundClaimIdOf(r.ref) ?? "" }));
}
/** R1 ลบรายการหักที่ยังไม่เข้ารอบ (cancelAdjustment) + ยกเลิกคืนเงินที่ยังไม่เข้ารอบของมัน ใน tx เดียว · คืนเงินที่อยู่ในร่างแล้วคงไว้ (อนุมัติร่างนั้นจะได้ INPUTS_CHANGED) */
async function money2DeleteClaim(ctx: Ctx, id: string, status: string, actorId: string | null): Promise<{ count: number }> {
  let voided: Money2Void[] = [];
  let count = 0;
  try {
    count = await tenantDb(ctx).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      const del = await tx.hrPayAdjustment.deleteMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id, runId: null, status: status as "PENDING" | "APPROVED" | "REJECTED" } });
      if (del.count !== 1) return 0;
      voided = await money2VoidOfClaimsInTx(tx, ctx, [id], false);
      return 1;
    }, H34_TX);
  } catch (e) {
    if (e instanceof RefundBoundRefusal) return { count: 0 };
    throw e;
  }
  if (count) await money2VoidAudits(ctx, actorId, voided, "CLAIM_CANCELLED", null);
  return { count };
}
/** R2 (labor.ts): รายการที่ผูกกับรอบ (จัดกลุ่มครั้งเดียวต่อ "<runId>|<employeeId>") + รายการหักของการคืนเงิน — ตัวอ่านเดียวกับ h37RunFiguresInTx /
 *  h37RefundClaimsInTx (SQL ผูก tenant + ระบบ HR) · อ่านไม่เกิน 50,000 แถว (เกิน = truncated ให้ผู้เรียกเตือน) */
export const PAYROLL_ACCRUAL_INPUTS_CAP = 50_000;
export async function payrollAccrualInputsOfRuns(ctx: Ctx, runIds: string[]): Promise<{ bound: Map<string, AccrualBound[]>; claims: RefundClaim[]; truncated: boolean }> {
  const db = tenantDb(ctx) as unknown as Prisma.TransactionClient;
  const bound = new Map<string, AccrualBound[]>();
  if (!runIds.length) return { bound, claims: [], truncated: false };
  const rows = await db.$queryRaw<{ id: string; runId: string; employeeId: string; kind: string; sourceType: string | null; sourceRef: string | null; amountSatang: number }[]>`
    SELECT "id", "runId", "employeeId", "kind"::text AS "kind", "sourceType"::text AS "sourceType", "sourceRef", "amountSatang"
    FROM "HrPayAdjustment" WHERE "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId} AND "runId" IN (${Prisma.join(runIds)}) ORDER BY "id" LIMIT ${PAYROLL_ACCRUAL_INPUTS_CAP + 1}`;
  const truncated = rows.length > PAYROLL_ACCRUAL_INPUTS_CAP;
  const all: AccrualBound[] = [];
  for (const r of rows.slice(0, PAYROLL_ACCRUAL_INPUTS_CAP)) {
    const b = { id: r.id, employeeId: r.employeeId, kind: r.kind, sourceType: r.sourceType, sourceRef: r.sourceRef, amountSatang: Number(r.amountSatang) };
    all.push(b);
    const k = `${r.runId}|${r.employeeId}`;
    const g = bound.get(k);
    if (g) g.push(b);
    else bound.set(k, [b]);
  }
  return { bound, claims: await h37RefundClaimsInTx(db, ctx, all), truncated };
}
/** ประวัติ hr.payadjust.refund_void ต่อแถว (หลัง commit · id/รหัสเท่านั้น) */
async function money2VoidAudits(ctx: Ctx, actorId: string | null, list: Money2Void[], code: "DEDUCTION_REVERSED" | "CLAIM_CANCELLED", runId: string | null): Promise<void> {
  for (const v of list) await writeAudit({ tenantId: ctx.tenantId, actorType: actorId ? "USER" : "SYSTEM", actorId, action: "hr.payadjust.refund_void", targetType: "HrPayAdjustment", targetId: v.id, after: { code, claimId: v.claimId, runId } });
}
// ◂ HR MONEY-2

// audit 1214 RV3 (M1) ▸ จาก id ใบสำคัญที่ผู้อ่านของบัญชีถืออยู่ คืนตัวที่รอบจ่ายเงินเดือน (ทุกสถานะ รวม REVERSED) ของร้านนี้ผูกไว้
//   ใช้กับ JV รุ่น 1 ที่ลงแบบไม่มีคีย์ (`postPayrollJV` — ข้อมูลเก่าทั้งหมดก่อน H3.7) ซึ่งไม่มีเครื่องหมายใน refType/idempotencyKey ◂
export async function payrollJournalEntryIds(tenantId: string, entryIds: string[]): Promise<string[]> {
  const ids = [...new Set(entryIds.filter(Boolean))];
  if (!tenantId || ids.length === 0) return [];
  // ข้ามระบบ HR ของร้าน (ไม่รู้ systemId ของรอบ) ⇒ SQL ตรงที่มี tenantId ใน WHERE (ไม่ import prisma ดิบ — ratchet F5.1)
  const rows = await tenantDb({ tenantId }).$queryRaw<{ j: string }[]>`
    SELECT "journalEntryId" AS "j" FROM "HrPayrollRun" WHERE "tenantId" = ${tenantId} AND "journalEntryId" = ANY(${ids}::text[])`;
  return rows.map((r) => r.j);
}

// ═══ audit 1214 RV3 (SF7 ส่วนที่เหลือ) ▸ รอบจ่ายที่อนุมัติแล้วแต่ไม่ได้ลงบัญชี (ไม่มีสมุด / ปิดการลง / ยกเลิกการเชื่อม / หลายเล่ม) ═══
//   หน้า บัญชี › รายงาน › รายการลงบัญชีที่ค้าง แสดงพร้อมเหตุผล + ปุ่ม "ลงบัญชีตอนนี้" เมื่อการเชื่อมชี้มาที่สมุดเล่มนั้นแล้ว
//   ลงได้เฉพาะรอบรุ่น 1 (JV ใบเดียวแบบรุ่น 1 · คีย์รอบ — กดซ้ำ/พร้อมกัน = ใบเดียว) · รอบรุ่น 2 (ตั้งค้างจ่าย + จ่าย สองขั้น) แสดงเหตุผลอย่างเดียว ◂
export type UnpostedPayrollRun = { hrSystemId: string; hrSystemName: string; runId: string; periodKey: string; payDate: Date; status: string; engineVersion: number; note: string | null; totalNetSatang: number; postable: boolean; why: string };
const LATE_V2_WHY = "รอบรุ่น 2 (ตั้งค้างจ่าย + จ่าย) — ลงบัญชีย้อนหลังจากหน้านี้ยังไม่รองรับ ให้กลับรายการรอบที่หน้าเงินเดือนแล้วอนุมัติใหม่หลังเชื่อมสมุด";
export async function unpostedPayrollRunsForBook(tenantId: string, bookId: string): Promise<UnpostedPayrollRun[]> {
  const hrs = await tenantDb({ tenantId }).appSystem.findMany({ where: { type: "HR" }, select: { id: true, name: true }, orderBy: { createdAt: "asc" } });
  const out: UnpostedPayrollRun[] = [];
  for (const h of hrs) {
    const ctx = { tenantId, systemId: h.id };
    const book = await payrollV1BookOf(ctx);
    if (book.id && book.id !== bookId) continue; // ลงสมุดเล่มอื่นของร้าน
    const runs = await tenantDb(ctx).hrPayrollRun.findMany({
      where: { status: { in: ["APPROVED", "PAID"] }, journalEntryId: null, totalNetSatang: { gt: 0 } },
      select: { id: true, periodKey: true, payDate: true, status: true, engineVersion: true, note: true, totalNetSatang: true },
      orderBy: [{ periodKey: "asc" }, { createdAt: "asc" }],
      take: 100,
    });
    for (const r of runs) {
      const v1 = r.engineVersion === 1;
      const postable = v1 && book.id === bookId;
      const why = !v1 ? LATE_V2_WHY : book.id === bookId ? (r.note ?? "อนุมัติแล้วแต่ยังไม่ได้ลงบัญชี") + " — สมุดเล่มนี้เชื่อมแล้ว ลงบัญชีได้" : (book.why ?? r.note ?? "ยังไม่ได้เชื่อมสมุดบัญชีเงินเดือน");
      out.push({ hrSystemId: h.id, hrSystemName: h.name, runId: r.id, periodKey: r.periodKey, payDate: r.payDate, status: String(r.status), engineVersion: r.engineVersion, note: r.note, totalNetSatang: r.totalNetSatang, postable, why });
    }
  }
  return out;
}

/** ลงบัญชีรอบรุ่น 1 ที่อนุมัติแล้วแต่ไม่ได้ลง (ไปยังสมุดที่การเชื่อมชี้ ซึ่งต้องเป็น bookId) — ธุรกรรมเดียวบนขอบเขตสมุด: ลง JV (คีย์รอบ) → ผูก journalEntryId */
export async function postUnpostedPayrollRun(ctx: Ctx, runId: string, bookId: string): Promise<{ ok: true; entryId: string } | { ok: false; reason: string }> {
  const book = await payrollV1BookOf(ctx);
  if (book.id !== bookId) return { ok: false, reason: book.why ?? "การเชื่อมสมุดบัญชีเงินเดือนไม่ได้ชี้มาที่สมุดเล่มนี้" };
  const run = await tenantDb(ctx).hrPayrollRun.findFirst({ where: { id: runId }, select: { id: true, periodKey: true, payDate: true, status: true, engineVersion: true, journalEntryId: true, totalGrossSatang: true, totalSsoEmployeeSatang: true, totalSsoEmployerSatang: true, totalWhtSatang: true, totalNetSatang: true } });
  if (!run) return { ok: false, reason: RUN_NOT_FOUND };
  if (run.journalEntryId) return { ok: false, reason: "รอบนี้ลงบัญชีแล้ว" };
  if (run.status !== "APPROVED" && run.status !== "PAID") return { ok: false, reason: "ลงบัญชีได้เฉพาะรอบที่อนุมัติแล้ว" };
  if (run.engineVersion !== 1) return { ok: false, reason: LATE_V2_WHY };
  try {
    const entryId = await tenantDb({ tenantId: ctx.tenantId, systemId: bookId }).$transaction(async (t) => {
      const tx = t as unknown as Prisma.TransactionClient;
      await lockRunPeriod(tx, ctx, run.periodKey);
      const posted = (await postPayrollV1KeyedJV({ tenantId: ctx.tenantId, systemId: bookId }, run.id, { payDate: run.payDate, periodKey: run.periodKey, grossSatang: run.totalGrossSatang, ssoEmployeeSatang: run.totalSsoEmployeeSatang, ssoEmployerSatang: run.totalSsoEmployerSatang, whtSatang: run.totalWhtSatang, netSatang: run.totalNetSatang }, tx as never)).entryId;
      const linked = await tx.$executeRaw`
        UPDATE "HrPayrollRun" SET "journalEntryId" = ${posted}, "note" = ${"อนุมัติแล้ว · ลงบัญชีภายหลังจากหน้าบัญชี"}
        WHERE "id" = ${run.id} AND "tenantId" = ${ctx.tenantId} AND "systemId" = ${ctx.systemId}
          AND "status" IN ('APPROVED'::"PayrollRunStatus", 'PAID'::"PayrollRunStatus") AND "journalEntryId" IS NULL`;
      if (linked !== 1) throw new Error("รอบนี้ถูกลงบัญชี/เปลี่ยนสถานะไปแล้ว — โหลดหน้าใหม่");
      return posted;
    }, H34_TX);
    return { ok: true, entryId };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message.slice(0, 300) : "ลงบัญชีไม่สำเร็จ" };
  }
}
