// payroll-pay-year-ui.tsx — TAXOPT F3: กล่องเลือกของขั้นจ่ายเมื่อวันจ่ายจริงอยู่คนละปีภาษีกับวันจ่ายตามแผน (server component)
//   ข้อความทั้งหมดจาก messages hr.payyear (th/en) · ฟอร์มส่งไป action ของกล่อง (payRunV2YearAction ผ่านหน้า) · testid hr-payyear-* (inventory wo TAXOPT)
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { payYearCatchUpOf } from "./payroll"; // TAXOPT-REVIEW ข้อ 12 ◂
import { payYearAckOf } from "./payroll"; // HOTFIX-1223 ◂
import { dayLabel, periodLabel } from "./period-label"; // HOTFIX-1223 ◂

const btn = "btn btn-primary min-h-[44px] text-sm";
const ghost = "btn btn-ghost min-h-[44px] text-sm";
const muted = "text-sm text-[color:var(--color-muted)]";
type Act = (fd: FormData) => Promise<void>;

// TAXOPT F3 ▸ กล่องเลือกเมื่อวันจ่ายจริงอยู่คนละปีภาษีกับวันจ่ายตามแผน (บริการปฏิเสธ PAY_YEAR_CHANGED ⇒ หน้าเปิดกล่องนี้ · ไม่เลือก = ไม่จ่าย)
//   (ก) คำนวณใหม่เป็นงวดของปีที่จ่าย = กลับรอบเดิม + สร้างรอบใหม่ (อนุมัติใหม่ก่อนจ่าย) · (ข) จ่ายตามที่คำนวณไว้ + เหตุผล (ลงประวัติ)
//   ข้อความทั้งหมดจาก messages hr.payyear (th/en) — ไม่มีข้อความไทยในโค้ดหน้าจอ ◂
export type PayYearAsk = { paidOn: string; acc: string; reasonErr: boolean };
export async function PayYearDialog({ systemId, runId, periodKey, ask, pay }: { systemId: string; runId: string; periodKey: string; ask: PayYearAsk; pay: Act }) {
  const t = await getTranslations("hr.payyear");
  const hiddenPay = (choice: string) => (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="runId" value={runId} />
      <input type="hidden" name="periodKey" value={periodKey} />
      <input type="hidden" name="paidOn" value={ask.paidOn} />
      <input type="hidden" name="financeAccountId" value={ask.acc} />
      <input type="hidden" name="yearChoice" value={choice} />
    </>
  );
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" data-testid="hr-payyear-overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="hr-payyear-title" className="flex max-h-[90vh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-2xl bg-[color:var(--color-surface)] p-4 shadow-xl" data-testid="hr-payyear-dialog">
        <h2 id="hr-payyear-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="text-sm">{t("body", { paidOn: ask.paidOn, year: ask.paidOn.slice(0, 4) })}</p>
        <form action={pay} className="flex flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
          {hiddenPay("recalculate")}
          <p className="flex flex-wrap items-center gap-2 font-medium">
            {t("recalcTitle")}
            {/* TAXOPT2 ▸ ทาง (ก) = ทางที่แนะนำ ◂ */}
            <span className="rounded-full border border-[color:var(--color-ink)] px-2 py-0.5 text-xs" data-testid="hr-payyear-recommended">
              {t("recommended")}
            </span>
          </p>
          <p className={muted}>{t("recalcHelp")}</p>
          <button type="submit" className={btn} data-testid="hr-payyear-recalc">
            {t("recalc")}
          </button>
        </form>
        <form action={pay} className="flex flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
          {hiddenPay("pay_as_calculated")}
          <p className="font-medium">{t("keepTitle")}</p>
          <p className={muted}>{t("keepHelp")}</p>
          {/* TAXOPT2 ▸ ทาง (ข) ไม่แนะนำเป็นวิธีปกติ ◂ */}
          <p role="note" className="text-sm text-[color:var(--color-danger)]" data-testid="hr-payyear-keep-caution">
            {t("keepCaution")}
          </p>
          <label className="flex flex-col gap-1 text-sm">
            {t("reason")}
            <textarea name="yearReason" required minLength={5} maxLength={500} rows={2} className="input min-h-[44px]" data-testid="hr-payyear-reason" />
          </label>
          {ask.reasonErr && (
            <p role="alert" className="text-sm text-[color:var(--color-danger)]" data-testid="hr-payyear-reason-error">
              {t("reasonError")}
            </p>
          )}
          <button type="submit" className={ghost} data-testid="hr-payyear-keep">
            {t("keep")}
          </button>
        </form>
        <Link href={`/app/sys/${systemId}/hr/payroll?period=${periodKey}&run=${encodeURIComponent(runId)}#hr-run2`} className={ghost} data-testid="hr-payyear-cancel">
          {t("cancel")}
        </Link>
      </div>
    </div>
  );
}
// ◂ TAXOPT F3

// TAXOPT-REVIEW ข้อ 12 ▸ หมายเหตุในหน้ารอบ: ภาษีหัก ณ ที่จ่ายของรอบนี้รวมยอดสะสมของรอบที่จ่ายจริงข้ามปี (จ่ายตามที่คำนวณไว้) — ไม่มี = ไม่แสดงอะไร ◂
export async function PayYearCatchUpNote({ tenantId, systemId, runId }: { tenantId: string; systemId: string; runId: string }) {
  const rows = await payYearCatchUpOf({ tenantId, systemId }, runId);
  if (!rows.length) return null;
  const t = await getTranslations("hr.payyear");
  return (
    <p role="note" className="rounded-2xl border border-[color:var(--color-line)] p-3 text-sm" data-testid="hr-payyear-catchup">
      {t("catchUp", { runs: rows.map((r) => `${r.periodKey} (${r.paidOn})`).join(", "), year: rows[0]!.paidOn.slice(0, 4) })}
    </p>
  );
}

// HOTFIX-1223 ▸ B4: กล่องเตือนของรอบรุ่น 1 — กดจ่ายวันนี้คนละปีภาษีกับวันจ่ายตามแผน (บริการปฏิเสธ PAY_YEAR_ACK ⇒ หน้าเปิดกล่องนี้ · ไม่ติ๊กรับทราบ = ไม่จ่าย)
//   ไม่ใส่ required ที่ช่องติ๊ก: บับเบิลของเบราว์เซอร์ไม่ขึ้นใน WebView ของแอป — ให้บริการปฏิเสธแล้วแสดงข้อความในกล่อง ◂
export async function PayYearAckDialog({ tenantId, systemId, runId, view, missing, locale, pay }: { tenantId: string; systemId: string; runId: string; view: "run" | "history"; missing: boolean; locale: string; pay: Act }) {
  const x = await payYearAckOf({ tenantId, systemId }, runId);
  if (!x || x.status !== "APPROVED") return null;
  const t = await getTranslations("hr.payyear");
  const yr = (y: number) => dayLabel(`${y}-01-01`, locale).split(" ").pop()!; // พ.ศ. (th) · ค.ศ. (en)
  const v = { period: periodLabel(x.periodKey, locale), planned: dayLabel(x.plannedOn, locale), paid: dayLabel(x.paidOn, locale), plannedYear: yr(x.plannedYear), paidYear: yr(x.paidYear) };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center">
      <div role="dialog" aria-modal="true" aria-labelledby="hr-payyear-ack-title" className="flex max-h-[90vh] w-full max-w-lg flex-col gap-3 overflow-y-auto rounded-2xl bg-[color:var(--color-surface)] p-4 shadow-xl" data-testid="hr-payyear-ack-dialog">
        <h2 id="hr-payyear-ack-title" className="text-lg font-semibold">
          {t("title")}
        </h2>
        <p className="text-sm">{t("ackBody", v)}</p>
        <p role="note" className="text-sm font-medium text-[color:var(--color-danger)]">
          {t("ackWarn", v)}
        </p>
        <p className={muted}>{t(x.paidYear > x.plannedYear ? "ackAdvice" : "ackAdviceEarly", v)}</p>
        <form action={pay} className="flex flex-col gap-3">
          <input type="hidden" name="systemId" value={systemId} />
          <input type="hidden" name="runId" value={runId} />
          <input type="hidden" name="ackAsked" value="1" />
          <label className="flex min-h-[44px] items-center gap-2 text-sm">
            <input type="checkbox" name="ackOtherTaxYear" value="on" className="h-5 w-5 shrink-0" data-testid="hr-payyear-ack-check" />
            {t("ackCheck", v)}
          </label>
          {missing && (
            <p role="alert" className="text-sm text-[color:var(--color-danger)]" data-testid="hr-payyear-ack-error">
              {t("ackError")}
            </p>
          )}
          <button type="submit" className={ghost} data-testid="hr-payyear-ack-pay">
            {t("ackPay")}
          </button>
        </form>
        <Link href={`/app/sys/${systemId}/hr/payroll?view=${view}`} className={btn} data-testid="hr-payyear-ack-cancel">
          {t("cancel")}
        </Link>
      </div>
    </div>
  );
}
// ◂ HOTFIX-1223
