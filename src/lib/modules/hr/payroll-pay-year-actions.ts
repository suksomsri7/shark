"use server";

// payroll-pay-year-actions.ts — TAXOPT F3: action ของกล่องเลือก "วันจ่ายจริงอยู่คนละปีภาษีกับวันจ่ายตามแผน" (payroll-pay-year-ui.tsx)
//   ด่านเดียวกับ payRunV2Action (hr.payroll.pay + ความลับเงินเดือน canViewPayroll · ทุกสาขา · ระบบ HR ของร้าน) + ทางเลือกปีภาษี (yearChoice · yearReason)
//   recalculate = กลับรอบ + สร้างรอบใหม่ ⇒ ต้องมี hr.payroll.reverse + hr.payroll.create ด้วย · ผลปฏิเสธ = ข้อความคงที่ของบริการ
//   payRunV2Action (ปุ่มจ่ายเดิม) ไม่แตะ: ไม่ส่งทางเลือก ⇒ บริการตอบ PAY_YEAR_CHANGED ⇒ หน้าเปิดกล่องนี้
//   🔴 ไฟล์ "use server": export async function เท่านั้น
import { revalidatePath } from "next/cache";
import { requireTenant } from "@/lib/core/context";
import { assertCan, canViewPayroll, ForbiddenError } from "@/lib/core/rbac";
import { isCalendarDay } from "./period-window"; // HR-SCREENFIX-1223 ◂
import { h37PageText, H37_TEXT, markPaidRun, PAY_YEAR_CHOICES, RUN2_RESULT_TEXT, RUN2_TEXT, type PayYearChoice } from "./payroll";
import { hrViewerOf } from "./privacy";
import { HrBranchError, hrScopeOf, isAllBranches } from "./scope";
import { hrTargetOwned } from "./hr-target";

type Auth = Awaited<ReturnType<typeof requireTenant>>;
// TAXOPT-REVIEW ข้อ 4 ▸ ด่านเดียวกับ assertHrCan ของ payRunV2Action: สิทธิ์ของ action + ด่านความลับเงินเดือน (canViewPayroll = OWNER หรือ hr.payroll.read)
//   — เดิมตรวจแค่ assertCan ⇒ MANAGER ที่ไม่มี hr.payroll.read จ่าย/กลับ/สร้างรอบผ่านกล่องนี้ได้ ◂
const can = (auth: Auth, action: string) => {
  const membership = { role: auth.active.role, unitAccess: (Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess : []) as string[], permissions: auth.active.permissions as Record<string, unknown> };
  assertCan(membership, { module: "hr", action });
  if (!canViewPayroll(membership)) throw new ForbiddenError({ module: "hr", action });
};

export async function payRunV2YearAction(formData: FormData): Promise<{ ok: boolean; reason?: string; code?: string; newRunId?: string }> {
  const auth = await requireTenant();
  try {
    can(auth, "hr.payroll.pay");
    if (!isAllBranches(hrScopeOf({ role: auth.active.role, unitAccess: auth.active.unitAccess }))) return { ok: false, reason: RUN2_TEXT.no };
    const yc = String(formData.get("yearChoice") ?? "").trim();
    const yearChoice = (PAY_YEAR_CHOICES as readonly string[]).includes(yc) ? (yc as PayYearChoice) : null;
    if (yearChoice === "recalculate") {
      can(auth, "hr.payroll.reverse");
      can(auth, "hr.payroll.create");
    }
    const systemId = String(formData.get("systemId") ?? "");
    const runId = String(formData.get("runId") ?? "");
    if (!systemId || !runId) return { ok: false, reason: RUN2_RESULT_TEXT.payNotApproved };
    if (!(await hrTargetOwned({ tenantId: auth.active.tenantId, systemId }))) return { ok: false, reason: RUN2_RESULT_TEXT.payNotApproved };
    const paidOn = String(formData.get("paidOn") ?? "").trim();
    if (paidOn && !isCalendarDay(paidOn)) return { ok: false, reason: H37_TEXT.payDate, code: "PAY_DATE" }; // HR-SCREENFIX-1223 ▸ B30 ◂
    const r = await markPaidRun({ tenantId: auth.active.tenantId, systemId }, runId, {
      financeAccountId: String(formData.get("financeAccountId") ?? "").trim() || null,
      paidOn: paidOn || null,
      actor: { userId: auth.active.userId, isOwner: auth.active.role === "OWNER" },
      yearChoice,
      yearReason: String(formData.get("yearReason") ?? "").slice(0, 500),
      viewer: hrViewerOf(auth),
    });
    revalidatePath(`/app/sys/${systemId}`);
    const newRunId = (r as { newRunId?: string }).newRunId;
    return r.ok ? { ok: true, code: r.code, ...(newRunId ? { newRunId } : {}) } : { ok: false, reason: h37PageText(r), code: r.code };
  } catch (e) {
    if (e instanceof HrBranchError) return { ok: false, reason: e.message };
    if (e instanceof ForbiddenError) return { ok: false, reason: RUN2_TEXT.no };
    throw e;
  }
}
