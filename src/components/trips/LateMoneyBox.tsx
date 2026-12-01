"use client";
// TRIPS W1.4b2 ▸ กล่อง "เงินที่รับหลังหมดเวลา" ในลิ้นชักการจอง (ใบสั่ง W1.4b2 §5.2 · ภาพ 22 · K3 ไม่มียอดซ้ำกับก้อน "เงิน"): คำขอคืนเต็มป้าย LATE · คำเตือน R4-7 · อนุมัติ/บันทึกโอนคืน
//   🔴 แสดงผลเท่านั้น — ตัวเลข/สิทธิ์/ปุ่มมาจาก vm.lateMoney · ปุ่มใช้ RefundForm ของ T1.6 (กุญแจหนึ่งตัวต่อการเรนเดอร์ · กันกดซ้ำด้วย ref · ผิดพลาด ⇒ รีเฟรช) · ไม่มีปุ่มปฏิเสธ (LATE ปฏิเสธไม่ได้)
import { useState } from "react";
import type { BookingDetailVM } from "@/lib/modules/trips";
import { decideTripRefundAction, executeTripRefundAction } from "@/lib/modules/trips/money-actions";
import { INPUT } from "./ProductsScreenParts";
import { useBkText } from "./BookingParts";
import { RefundForm } from "./DepartureCancel";
import { formatBaht } from "./trips-shared";

const SECTION = "flex min-w-0 flex-col gap-2 border-b border-[color:var(--color-line)] px-5 py-4 last:border-b-0";
const ROW = "flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm";

export function LateMoneyBox({ unitSlug, vm }: { unitSlug: string; vm: BookingDetailVM }) {
  const X = useBkText();
  const { t, D } = X;
  const [changed, setChanged] = useState<number | null>(null);
  const m = vm.lateMoney;
  if (!m) return null;
  const rq = m.request;
  const amount = rq ? formatBaht(rq.amountSatang) : "";
  // L5 ▸ ไม่มีปุ่มให้ผู้ใช้นี้: รออนุมัติ ⇒ needApprover · อนุมัติแล้ว ⇒ needExecutor · สถานะอื่นที่ไม่ใช่ DONE ⇒ noAction ◂
  const idle = !rq || rq.status === "DONE" ? null : rq.status === "QUOTED" ? (m.canApprove ? null : "needApprover") : rq.status === "APPROVED" ? (m.canExecute ? null : "needExecutor") : "noAction";
  // L1 ▸ ใบเสนอถูกคิดใหม่จากใบรับ (ยอดต่างจากปุ่ม) ⇒ ไม่อนุมัติ · RefundForm รีเฟรชลิ้นชักให้ปุ่มแสดงยอดใหม่ + ข้อความเฉพาะ ◂
  const approve = async (input: Record<string, string>) => {
    const r = await decideTripRefundAction(unitSlug, input);
    const d = !r.ok && "details" in r && typeof r.details === "object" && r.details !== null ? (r.details as Record<string, unknown>) : null;
    setChanged(d?.reason === "QUOTE_CHANGED" ? Number(d.amountSatang) : null);
    return d?.reason === "QUOTE_CHANGED" ? { ok: true } : r;
  };
  return (
    <section data-testid="trips-bk-late-money" className={SECTION}>
      <h3 className="text-sm font-bold text-[color:var(--color-ink)]">{t("bookings.late.moneyTitle")}</h3>
      {/* K3: ยอดรับหลังหมดเวลา/รอคืนอยู่ในก้อน "เงิน" ของลิ้นชักแล้ว — กล่องนี้ไม่แสดงซ้ำ */}
      {rq ? (
        <div data-testid="trips-bk-late-request" data-status={rq.status} className="flex min-w-0 flex-col gap-1 rounded-lg border border-[color:var(--color-line)] px-3 py-2">
          <div className={ROW}>
            <span className="min-w-0 text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
              {rq.status === "DONE" ? t("bookings.late.done", { amount }) : rq.ageDays === 0 ? t("bookings.late.requestToday", { amount, status: X.refundStatus(rq.status) }) : t("bookings.late.request", { amount, status: X.refundStatus(rq.status), date: D.short(rq.createdLocal), days: rq.ageDays })}
            </span>
          </div>
          {rq.reason ? <span className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{t("bookings.late.requestReason", { reason: t(`bookings.late.reason.${rq.reason}`) })}</span> : null}
        </div>
      ) : null}
      {m.replacedApproved ? (
        <p data-testid="trips-bk-late-replaced" role="alert" className="rounded-lg border-2 border-[color:var(--color-danger)] px-3 py-2 text-sm font-medium text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
          <span aria-hidden="true">⚠ </span>
          {t("bookings.late.replaced", { amount: formatBaht(m.replacedApproved.amountSatang), date: X.stamp(m.replacedApproved.approvedLocal) })}
        </p>
      ) : null}
      {m.canApprove && rq ? (
        <RefundForm testid="trips-bk-late-approve" prefix="lap" label={t("bookings.late.approve", { amount })} act={approve}>
          <input type="hidden" name="requestId" value={rq.requestId} />
          <input type="hidden" name="decision" value="APPROVE" />
          <input type="hidden" name="expectedAmountSatang" value={rq.amountSatang} />
        </RefundForm>
      ) : null}
      {m.canExecute && rq ? (
        <RefundForm testid="trips-bk-late-transfer" prefix="lex" label={t("bookings.late.transfer", { amount })} act={(input) => executeTripRefundAction(unitSlug, input)}>
          <input type="hidden" name="requestId" value={rq.requestId} />
          <label className="flex min-w-0 flex-col gap-1 text-sm text-[color:var(--color-ink)]">
            {t("depCancel.executeTender")}
            <select name="bankTender" className={INPUT} defaultValue="TRANSFER">
              <option value="TRANSFER">{t("depCancel.tenderTransfer")}</option>
              <option value="PROMPTPAY">{t("depCancel.tenderPromptpay")}</option>
            </select>
          </label>
        </RefundForm>
      ) : null}
      {changed !== null ? (
        <p data-testid="trips-bk-late-quote-changed" role="alert" className="text-sm font-medium text-[color:var(--color-danger)] [overflow-wrap:anywhere]">
          {t("bookings.late.quoteChanged", { amount: formatBaht(changed) })}
        </p>
      ) : null}
      {idle ? <p data-testid="trips-bk-late-idle" data-kind={idle} className="text-sm text-[color:var(--color-muted)]">{t(`bookings.late.${idle}`)}</p> : null}
    </section>
  );
}
