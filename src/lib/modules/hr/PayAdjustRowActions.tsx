"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { cancelAdjustmentAction, decideAdjustmentAction } from "./payroll-actions";

// HF-HR-0 ▸ รอบ 5c (F5): ปุ่มของรายการเพิ่ม/หัก 1 แถวในหน้าเงินเดือน — server action คืนผลเป็นข้อมูล { ok, reason }
//   ⇒ เหตุผลที่ถูกปฏิเสธ (อนุมัติ/ปฏิเสธ/ลบรายการของตัวเอง · ไม่ทราบผู้ใช้ · ระบบขัดข้อง) แสดงในแถวนี้ (แบบเดียวกับ H3 หน้า “อนุมัติ”)
//   ปุ่มเหมือนเดิม: ยังรออนุมัติ = อนุมัติ/ไม่อนุมัติ · ตัดสินแล้ว = ลบ (แถวที่เข้ารอบจ่ายแล้ว ผู้เรียกไม่แสดงคอมโพเนนต์นี้) ◂
type Res = { ok: boolean; reason?: string } | null;

// H0.2 ▸ CR-H0.2-3: canDelete = แถวไม่มี crmCommissionId — รายการจาก CRM ไม่มีปุ่มลบ (ถอนที่ CRM) · ปุ่มอนุมัติ/ไม่อนุมัติของ PENDING คงเดิม ◂
export default function PayAdjustRowActions({ systemId, id, pending, canDelete = true, text }: { systemId: string; id: string; pending: boolean; canDelete?: boolean; text: Record<string, string> }) { // HR VIS-5e · B ◂ L7: texts (hr.payadj) as a prop
  const [state, run] = useActionState<Res, FormData>(
    (_prev, formData) => (formData.get("op") === "delete" ? cancelAdjustmentAction(formData) : decideAdjustmentAction(formData)),
    null,
  );
  const t = (k: string) => text[k] ?? k; // HR VIS-5e · B ◂
  const hidden = (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="id" value={id} />
    </>
  );
  return (
    <>
      {pending ? (
        <>
          <form action={run}>
            {hidden}
            <input type="hidden" name="status" value="APPROVED" />
            <SubmitButton variant="primary" className="min-h-[44px]">{t("approve")}</SubmitButton>{/* HR VIS-5e · B ◂ B7 */}
          </form>
          <form action={run}>
            {hidden}
            <input type="hidden" name="status" value="REJECTED" />
            <SubmitButton variant="ghost" className="min-h-[44px]">{t("reject")}</SubmitButton>{/* HR VIS-5e · B ◂ */}
          </form>
        </>
      ) : canDelete ? (
        <form action={run}>
          {hidden}
          <input type="hidden" name="op" value="delete" />
          <button className="min-h-[44px] min-w-[44px] px-2 text-xs text-[color:var(--color-danger)] underline">{t("delete")}</button>{/* HR VIS-5e · B ◂ B7 */}
        </form>
      ) : (
        <span className="text-xs text-[color:var(--color-muted)]">{t("crmWithdraw")}{/* HR VIS-5e · B ◂ */}</span>
      )}
      {state && !state.ok && (
        <span role="alert" className="max-w-[14rem] text-xs text-[color:var(--color-danger)]">
          {(text.failed ?? "{reason}").replace("{reason}", state.reason ?? "")}{/* HR VIS-5e · B ◂ */}
        </span>
      )}
    </>
  );
}
