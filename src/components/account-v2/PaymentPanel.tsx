"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MoneyText } from "@/components/ui/MoneyText";
import { formatDateTh } from "@/lib/ui/date";
import { payChannelLabel } from "@/lib/modules/account/pay-channel-label";
import {
  paymentPanelDataAction,
  recordPaymentsAction,
  voidPaymentV2Action,
} from "@/lib/modules/account/payment-actions";
import type { PaymentPanelData } from "@/lib/modules/account/payment";
import { SlideOver } from "./SlideOver";
import { LegalWarnings } from "./LegalWarnings";
import type { LegalWarning } from "@/lib/core/settings/legal/warnings";
import { PaymentSection, boxTieOff, newPayBox, textsFor, type PayBox } from "./PaymentSection";

// ─────────────────────────────────────────────────────────────
// PaymentPanel — แผง "รับชำระ / บันทึกจ่าย" ที่เปิดจากหน้าเอกสาร (§5.3 ปุ่ม action + §5.2 F)
// เนื้อในเป็น `PaymentSection` ตัวเดียวกับที่ฟอร์มใบเสร็จใช้ (ภาพ g2) ⇒ หน้าตา/ตัวเลขตรงกันเสมอ
// เพิ่มจากในฟอร์ม: ตาราง "การรับชำระที่บันทึกแล้ว" + ปุ่มยกเลิกรายชิ้น (ต้องกรอกเหตุผล)
// ─────────────────────────────────────────────────────────────

export function PaymentPanel({
  systemId,
  docId,
  triggerLabel,
  triggerClassName,
  autoOpenOnQuery = false,
}: {
  systemId: string;
  docId: string;
  triggerLabel: string;
  triggerClassName?: string;
  /** ACCOUNT-FIX A2 — เปิดแผงเองเมื่อ URL มี `?pay=1` (มาจาก "อนุมัติและรับชำระ/บันทึกจ่าย") · ใส่เฉพาะปุ่มหลักตัวเดียวของหน้า */
  autoOpenOnQuery?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<PaymentPanelData | null>(null);
  const [boxes, setBoxes] = useState<PayBox[]>([]);
  const [advanced, setAdvanced] = useState(false);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [pending, startTransition] = useTransition();
  const [voidingId, setVoidingId] = useState("");
  const [voidReason, setVoidReason] = useState("บันทึกผิดรายการ");
  const keyRef = useRef("");
  // ACC T1.7 — คำเตือนที่ต้องติ๊กยืนยัน (ลงเดือนที่ยื่นแล้ว) · ได้จากผลของ action แล้วกดบันทึกซ้ำพร้อมรหัสที่ยืนยัน
  const [legal, setLegal] = useState<LegalWarning[]>([]);
  const [ackCodes, setAckCodes] = useState<string[]>([]);

  const load = useCallback(
    (focusNew: boolean) =>
      startTransition(async () => {
        const d = await paymentPanelDataAction(systemId, docId);
        setData(d);
        if (d && focusNew) {
          const today = new Date().toISOString().slice(0, 10);
          // G16: ไม่เลือกช่องทางให้เอง — ผู้ใช้ต้องเลือก (เดิมตั้งช่องแรก/ว่าง แล้ว server บันทึกเป็นเงินสดโดยไม่มีใครเลือก)
          setBoxes([newPayBox(today, d.outstanding, null, d.whtSuggest, d.wht)]);
          keyRef.current = `pay-${docId}-${Date.now()}`;
        }
      }),
    [systemId, docId],
  );

  const openPanel = () => {
    setError("");
    setOk("");
    setOpen(true);
    load(true);
  };

  // ACCOUNT-FIX A2 — `?pay=1` เปิดแผงครั้งเดียวต่อการเข้าหน้า (ref กันเปิดซ้ำตอน router.refresh หลังบันทึก)
  const searchParams = useSearchParams();
  const autoOpened = useRef(false);
  const wantAutoOpen = autoOpenOnQuery && searchParams.get("pay") === "1";
  useEffect(() => {
    if (!wantAutoOpen || autoOpened.current) return;
    autoOpened.current = true;
    openPanel();
    // openPanel เปลี่ยนทุก render (ไม่ได้ memo) — ตั้งใจรันตาม wantAutoOpen เท่านั้น
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantAutoOpen]);

  const submit = () =>
    startTransition(async () => {
      setError("");
      setOk("");
      const rows = boxes.filter((b) => boxTieOff(b) > 0);
      if (rows.length === 0) {
        setError("กรุณากรอกจำนวนเงินอย่างน้อย 1 ครั้ง");
        return;
      }
      // G16: ต้องเลือกช่องทางเองทุกครั้งที่มียอด — ข้อความขึ้นข้างปุ่มบันทึก (pay-error-foot) + ที่หัวแผง
      const noChannel = boxes.findIndex((b) => boxTieOff(b) > 0 && !b.financeAccountId);
      if (noChannel >= 0) {
        setError(`เลือกช่องทางรับ/จ่ายเงินของครั้งที่ ${noChannel + 1} ก่อนบันทึก`);
        return;
      }
      const res = await recordPaymentsAction(
        systemId,
        docId,
        rows.map((b) => ({
          paidAt: b.paidAt,
          financeAccountId: b.financeAccountId,
          amountSatang: b.amountSatang,
          note: b.note,
          // ACC T3.1 ▸ รหัสขยาย (ADVERTISING ฯลฯ) ส่งเป็น whtIncomeCode · ม.40 ให้เซิร์ฟเวอร์แปลง ◂
          whtIncomeType: b.whtOn && /^M40_[1-8]$/.test(b.whtIncomeType) ? (b.whtIncomeType as never) : null,
          whtIncomeCode: b.whtOn ? b.whtIncomeType : null,
          whtRateBp: b.whtOn ? b.whtRateBp : null,
          whtAmountSatang: b.whtOn ? b.whtAmountSatang : 0,
          whtChannel: b.whtOn && b.whtEwht ? "EWHT" : "NORMAL",
          whtCondition: b.whtOn ? (b.whtCondition ?? "WITHHOLD") : "WITHHOLD",
          ewhtRef: b.whtOn && b.whtEwht ? (b.ewhtRef ?? "") : null,
          feeSatang: b.feeSatang,
          cheque: b.chequeOn ? { chequeNo: b.chequeNo, bankName: b.bankName, chequeDate: b.chequeDate } : null,
        })),
        keyRef.current,
        ackCodes,
      );
      if (!res.ok) {
        if (res.legal) {
          setLegal(res.legal.warnings);
          setAckCodes([]);
          setError("มีคำเตือนตามกฎหมาย — อ่านแล้วติ๊ก «รับทราบคำเตือนและทำต่อ» แล้วกดบันทึกอีกครั้ง");
          return;
        }
        setError(res.reason);
        return;
      }
      // ACC T2.6 ▸ คำเตือนที่ไม่บล็อก (รับเงินย้อนเดือน → ใบกำกับลงเดือนนั้น) แสดงต่อหลังบันทึกสำเร็จ ◂
      setLegal(res.warnings ?? []);
      setAckCodes([]);
      setOk(
        res.certNos.length > 0
          ? `บันทึกแล้ว ${res.recorded} ครั้ง · ออกเอกสารหัก ณ ที่จ่าย ${res.certNos.join(", ")}`
          : `บันทึกแล้ว ${res.recorded} ครั้ง`,
      );
      keyRef.current = `pay-${docId}-${Date.now()}`;
      load(true);
      router.refresh();
    });

  // ยกเลิกการชำระ = ต้องมีเหตุผลเสมอ (เข้า AuditLog + memo ของรายการกลับบัญชี)
  const confirmVoid = (paymentId: string) =>
    startTransition(async () => {
      setError("");
      const res = await voidPaymentV2Action(systemId, docId, paymentId, voidReason.trim(), ackCodes) /* ACC T4.4 ▸ เหตุผลว่าง = service ตอบให้ระบุ (ไม่เติมเอง) ◂ */;
      if (!res.ok) {
        if (res.legal) {
          setLegal(res.legal.warnings);
          setAckCodes([]);
          setError("มีคำเตือนตามกฎหมาย — อ่านแล้วติ๊ก «รับทราบคำเตือนและทำต่อ» แล้วกดยืนยันยกเลิกอีกครั้ง");
          return;
        }
        setError(res.reason);
        return;
      }
      setLegal([]);
      setAckCodes([]);
      setVoidingId("");
      setOk("ยกเลิกการชำระแล้ว (ระบบกลับรายการบัญชีให้อัตโนมัติ)");
      load(true);
      router.refresh();
    });

  const t = data ? textsFor(data.direction, data.docLabel) : null;

  return (
    <>
      <button type="button" className={triggerClassName ?? "btn btn-primary h-11 text-sm md:h-9"} onClick={openPanel} data-testid="btn-open-payment">
        {triggerLabel}
      </button>
      <SlideOver
        open={open}
        onClose={() => setOpen(false)}
        title={`${t?.title ?? "รับชำระเงิน"} · ${data?.docNo ?? ""}`}
        testId="payment-slideover"
        // G4: ใบที่ชำระครบ (canRecord=false) ไม่มีปุ่ม "บันทึกการชำระ" — เหลือแค่ประวัติ + ยกเลิกรายการ
        actions={
          data && !data.canRecord ? undefined : (
          <>
          {/* G16: ข้อความผิดพลาด (เช่น ยอดเกิน) อยู่ที่หัวแผง ไกลจากปุ่มบันทึกบนมือถือ → แสดงซ้ำข้างปุ่มด้วย */}
          {error && (
            <span className="mr-auto min-w-0 flex-1 text-xs" style={{ color: "var(--color-danger)" }} role="alert" data-testid="pay-error-foot">
              {error}
            </span>
          )}
          <button
            type="button"
            className="btn btn-primary h-11 text-sm md:h-9"
            onClick={submit}
            disabled={pending || !data?.canRecord}
            data-testid="btn-record-payments"
          >
            {pending ? "กำลังบันทึก…" : "บันทึกการชำระ"}
          </button>
          </>
          )
        }
      >
        {error && <p className="mb-2 text-sm text-[color:var(--color-danger)]" data-testid="pay-error">{error}</p>}
        {ok && <p className="mb-2 text-sm text-[color:var(--color-accent)]" data-testid="pay-ok">{ok}</p>}
        {legal.length > 0 && (
          <div className="mb-3">
            <LegalWarnings key={legal.map((w) => w.code + w.messageTh).join("|")} warnings={legal} onAckChange={setAckCodes} testId="pay-legal-warnings" />
          </div>
        )}
        {!data ? (
          <p className="text-sm text-[color:var(--color-muted)]">กำลังโหลด…</p>
        ) : (
          <div className="flex flex-col gap-4">
            {data.targetDocId !== data.docId && (
              <p className="text-xs text-[color:var(--color-muted)]">
                เงินที่รับจะไปตัดหนี้ที่ใบแจ้งหนี้ {data.targetDocNo ?? ""} (ลูกหนี้ตั้งไว้ที่ใบนั้น)
              </p>
            )}
            {!data.canRecord && (
              <p className="text-sm text-[color:var(--color-muted)]" data-testid="pay-closed">
                เอกสารนี้รับ/จ่ายชำระไม่ได้ในสถานะปัจจุบัน
              </p>
            )}
            {data.canRecord && (
              <PaymentSection
                value={boxes}
                onChange={setBoxes}
                advanced={advanced}
                onAdvancedChange={setAdvanced}
                channels={data.channels}
                direction={data.direction}
                docTotalSatang={data.grandTotal}
                alreadyPaidSatang={data.paidTotal}
                whtBaseSatang={data.whtBaseSatang}
                docTotalLabel={`ยอด${data.docLabel}`}
                whtSuggest={data.whtSuggest}
                wht={data.wht}
              />
            )}

            {data.payments.length > 0 && (
              <div className="card flex flex-col gap-2" data-testid="pay-history">
                <h3 className="text-sm font-semibold">การชำระที่บันทึกแล้ว</h3>
                {data.payments.map((p, i) => (
                  <div key={p.id} className="flex flex-col gap-1 border-b pb-1 text-sm last:border-0">
                   <div className="flex items-center justify-between gap-2">
                    <span className={p.voidedAt ? "line-through opacity-60" : ""}>
                      ครั้งที่ {i + 1} · {formatDateTh(p.paidAt)} ·{" "}
                      {p.financeName ?? payChannelLabel(p.channel)}
                      {p.chequeNo ? ` · เช็ค ${p.chequeNo}` : ""}
                      {p.certNo ? ` · ${p.certNo}` : ""}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">
                        <MoneyText satang={p.amount + p.whtAmount} decimals />
                      </span>
                      {/* CRM C5.4-C ▸ (round 7 · มติ B2c) รับเป็นเช็ค = กลับรายการที่ทะเบียนเช็ค (เด้ง/ยกเลิก) — ไม่มีปุ่มยกเลิกที่นี่ บอกทางแทน ◂ */}
                      {!p.voidedAt && p.chequeNo && (
                        <span className="text-xs text-[color:var(--color-muted)]" data-testid={`pay-void-cheque-hint-${i + 1}`}>
                          รับเป็นเช็ค — ยกเลิก/บันทึกเด้งที่ทะเบียนเช็ค
                        </span>
                      )}
                      {!p.voidedAt && !p.chequeNo && (
                        <button
                          type="button"
                          className="text-xs text-[color:var(--color-danger)] underline"
                          onClick={() => {
                            setVoidingId(p.id);
                            setVoidReason("บันทึกผิดรายการ");
                          }}
                          data-testid={`pay-void-${i + 1}`}
                        >
                          ยกเลิก
                        </button>
                      )}
                    </span>
                   </div>
                   {voidingId === p.id && (
                     <div className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2" data-testid={`pay-void-confirm-${i + 1}`}>
                       <label className="flex-1 text-xs text-[color:var(--color-muted)]">
                         เหตุผลการยกเลิก
                         <input
                           className="input mt-1"
                           maxLength={200}
                           value={voidReason}
                           onChange={(e) => setVoidReason(e.target.value)}
                           data-testid={`pay-void-reason-${i + 1}`}
                         />
                       </label>
                       <button type="button" className="btn-sm" onClick={() => setVoidingId("")}>
                         ไม่ยกเลิก
                       </button>
                       <button
                         type="button"
                         className="btn-sm"
                         style={{ color: "var(--color-danger)" }}
                         disabled={pending}
                         onClick={() => confirmVoid(p.id)}
                         data-testid={`pay-void-confirm-btn-${i + 1}`}
                       >
                         ยืนยันยกเลิก
                       </button>
                     </div>
                   )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SlideOver>
    </>
  );
}

export default PaymentPanel;
