// T6DocPanel.tsx — ACC T6.5 T6.6 T6.7 T6.11 (เลน 2): บล็อกของหน้าเอกสาร (แท็บรายละเอียด) แยกจากหัวฟอร์ม/หัวเอกสารของเลน 1
//   สกุลเงินต่างประเทศ (+ รับ/จ่ายชำระสกุลต่างประเทศ) · โครงการ/ศูนย์ต้นทุน · สายอนุมัติ · ใบรับสินค้า (ใบสั่งซื้อ/GR)
//   Job 0 ข้อ 1–2: แสดงเมื่อเกี่ยวข้องเท่านั้น · พับไว้เป็นค่าเริ่มพร้อมสรุปหนึ่งบรรทัด · แม่แบบพิมพ์ย้ายไปเมนู "พิมพ์" · ปุ่มอนุมัติอยู่หัวเอกสาร
//   ฟอร์มธรรมดา + server action (ไม่มี JS ฝั่งเครื่อง) · ทุกปุ่มทำงานจริง (AB-inventory)
import Link from "next/link";
import { prisma } from "@/lib/core/db";
import { fxConfigured, loadFxSettings } from "@/lib/modules/account/fx";
import { FX_COMMON_CURRENCIES, FX_RATE_SOURCE_LABEL_TH, fcText, type FxRateSource } from "@/lib/modules/account/fx-shared";
import { loadDimensions } from "@/lib/modules/account/dimensions";
import { chainState } from "@/lib/modules/account/approval-chain";
import { poReceiptStatus } from "@/lib/modules/account/goods-receipt";
import { listPaymentChannels } from "@/lib/modules/account/payment";
import * as A from "@/lib/modules/account/t6-actions";
import * as B from "@/lib/modules/account/t6b-actions";
import { listDocSends, REMIND_TYPES, SEND_DOC_TYPES } from "@/lib/modules/account/doc-send";
import { loadReminderSettings } from "@/lib/modules/account/doc-send";
import { reviewItemsOf } from "@/lib/modules/account/accountant";

const FX_TYPES = new Set(["QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "PURCHASE_ORDER", "PURCHASE", "EXPENSE", "ASSET_PURCHASE_ORDER", "ASSET_PURCHASE"]);
const OPEN_PAY = new Set(["AWAITING_PAYMENT", "PARTIAL"]);
const PRE_ISSUE = new Set(["DRAFT", "AWAITING_APPROVAL", "APPROVED"]);
const baht = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymd = (d: Date | null | undefined) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) : "");

function Box({ title, testId, children }: { title: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="card flex flex-col gap-2 p-3 text-sm" data-testid={testId}>
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/** ACC T6 Job 0 ข้อ 1 ▸ บล็อกพับได้ (ปิดเป็นค่าเริ่ม) + สรุปหนึ่งบรรทัด — หน้าเอกสารไม่ยาว */
function Fold({ title, summary, testId, open = false, children }: { title: string; summary: string; testId: string; open?: boolean; children: React.ReactNode }) {
  return (
    <details className="card p-3 text-sm" data-testid={testId} open={open}>
      <summary className="cursor-pointer select-none" data-testid={`${testId}-summary`}>
        <span className="font-semibold">{title}</span> <span className="text-xs text-neutral-600">· {summary}</span>
      </summary>
      <div className="mt-2 flex flex-col gap-2">{children}</div>
    </details>
  );
}

const input = "max-w-full rounded border px-2 py-1 text-sm";
const btn = "rounded border px-3 py-1 text-sm font-medium";

export async function T6DocPanel({ tenantId, systemId, docId, backPath }: { tenantId: string; systemId: string; docId: string; backPath: string }) {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: { id: true, docType: true, docNo: true, status: true, direction: true, grandTotal: true, paidTotal: true, issueDate: true, currency: true, fxRate: true, fxRateDate: true, fxRateSource: true, fxRateBank: true, fcGrandTotal: true, fcVatAmount: true, projectCode: true, costCentreCode: true, disputedAt: true, disputeNote: true, contactId: true, contact: { select: { reminderOptOut: true, name: true } }, printTemplate: true, printLanguage: true, sourceDocId: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, description: true, projectCode: true, costCentreCode: true } }, payments: { where: { voidedAt: null }, select: { fcAmount: true, fxRate: true, fxGainLoss: true, paidAt: true, amount: true } } },
  });
  if (!doc) return null;
  const ctx = { tenantId, systemId };
  const isPo = doc.docType === "PURCHASE_ORDER";
  const isGr = (doc.docType as string) === "GOODS_RECEIPT";
  const sendable = doc.direction === "OUT" && SEND_DOC_TYPES.includes(doc.docType) && doc.status !== "DRAFT";
  const [sends, remSt] = sendable ? await Promise.all([listDocSends(ctx, doc.id, 20), loadReminderSettings(ctx)]) : [[], null];
  const notes = doc.status === "DRAFT" ? [] : await reviewItemsOf(ctx, "DOCUMENT", doc.id);
  const [fxs, fxOn, dims, chain, grSt, channels] = await Promise.all([
    FX_TYPES.has(doc.docType) ? loadFxSettings(ctx) : null,
    FX_TYPES.has(doc.docType) && !doc.currency ? fxConfigured(ctx) : true,
    loadDimensions(ctx),
    chainState(ctx, doc),
    isPo ? poReceiptStatus(ctx, doc.id) : isGr && doc.sourceDocId ? poReceiptStatus(ctx, doc.sourceDocId) : null,
    doc.currency && OPEN_PAY.has(doc.status) ? listPaymentChannels(tenantId, systemId) : [],
  ]);
  const hidden = (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="docId" value={doc.id} />
      <input type="hidden" name="back" value={backPath} />
    </>
  );
  const draft = doc.status === "DRAFT";
  const hasDims = dims.projects.length > 0 || dims.costCentres.length > 0;
  return (
    <div className="flex flex-col gap-3" data-testid="t6-doc-panel">
      {fxs && (doc.currency || (draft && fxOn)) && (
        <Fold title="สกุลเงินต่างประเทศ" testId="t6-fx" summary={doc.currency ? `${doc.currency} @ ${doc.fxRate?.toString() ?? "-"} · ${fcText(doc.fcGrandTotal, doc.currency)} = ฿${baht(doc.grandTotal)}` : "เอกสารเงินบาท — ตั้งสกุลต่างประเทศได้ขณะเป็นร่าง"}>
          {doc.currency ? (
            <div className="text-xs" data-testid="t6-fx-summary">
              สกุล {doc.currency} · อัตรา 1 {doc.currency} = {doc.fxRate?.toString()} บาท · วันที่ของอัตรา {ymd(doc.fxRateDate)} · {FX_RATE_SOURCE_LABEL_TH[(doc.fxRateSource as FxRateSource) ?? "BOT_REF"]}
              {doc.fxRateBank ? ` (${doc.fxRateBank})` : ""} · ยอดรวม {fcText(doc.fcGrandTotal, doc.currency)} = ฿{baht(doc.grandTotal)}
            </div>
          ) : (
            <div className="text-xs text-neutral-600">เอกสารเงินบาท — ตั้งสกุลต่างประเทศได้ขณะเป็นร่าง (ราคาบรรทัดที่บันทึกล่าสุดถือเป็นราคาในสกุลนั้น)</div>
          )}
          {draft && (
            <form action={A.setDocCurrencyAction} className="flex flex-wrap items-end gap-2" data-testid="t6-fx-form">
              {hidden}
              <label className="flex flex-col text-xs">
                สกุลเงิน
                <select name="currency" defaultValue={doc.currency ?? "THB"} className={input} data-testid="t6-fx-currency">
                  <option value="THB">บาท (THB)</option>
                  {FX_COMMON_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col text-xs">
                อัตรา (บาท/หน่วย)
                <input name="rate" defaultValue={doc.fxRate?.toString() ?? ""} inputMode="decimal" className={`${input} w-28`} data-testid="t6-fx-rate" />
              </label>
              <label className="flex flex-col text-xs">
                วันที่ของอัตรา
                <input type="date" name="rateDate" defaultValue={ymd(doc.fxRateDate ?? doc.issueDate)} className={input} data-testid="t6-fx-date" />
              </label>
              <label className="flex flex-col text-xs">
                แหล่งอัตรา
                <select name="rateSource" defaultValue={doc.fxRateSource ?? fxs.rateSource} className={input} data-testid="t6-fx-source">
                  <option value="BOT_REF">{FX_RATE_SOURCE_LABEL_TH.BOT_REF}</option>
                  <option value="BANK_BUY">{FX_RATE_SOURCE_LABEL_TH.BANK_BUY}</option>
                </select>
              </label>
              <label className="flex flex-col text-xs">
                ธนาคาร (ถ้าใช้อัตราธนาคาร)
                <input name="rateBank" defaultValue={doc.fxRateBank ?? fxs.bankName} className={`${input} w-36`} />
              </label>
              <button type="submit" className={btn} data-testid="t6-fx-save">
                บันทึกสกุล/อัตรา
              </button>
            </form>
          )}
          {doc.currency && OPEN_PAY.has(doc.status) && (
            <form action={A.recordFxPaymentAction} className="flex flex-wrap items-end gap-2 border-t pt-2" data-testid="t6-fx-pay-form">
              {hidden}
              <div className="w-full text-xs font-medium">{doc.direction === "IN" ? "จ่ายชำระ" : "รับชำระ"}เป็น {doc.currency} — ระบบคิดยอดหนี้ที่ตัดเป็นบาทและลงกำไร/ขาดทุนจากอัตราแลกเปลี่ยนให้</div>
              <label className="flex flex-col text-xs">
                ยอด {doc.currency}
                <input name="fcAmount" inputMode="decimal" className={`${input} w-28`} data-testid="t6-fx-pay-amount" />
              </label>
              <label className="flex flex-col text-xs">
                อัตราวันรับ/จ่าย
                <input name="rate" inputMode="decimal" className={`${input} w-28`} data-testid="t6-fx-pay-rate" />
              </label>
              <label className="flex flex-col text-xs">
                วันที่
                <input type="date" name="paidAt" defaultValue={ymd(new Date())} className={input} />
              </label>
              <label className="flex flex-col text-xs">
                ช่องทาง
                <select name="financeAccountId" className={input} data-testid="t6-fx-pay-channel">
                  {channels.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className={btn} data-testid="t6-fx-pay-save">
                บันทึก
              </button>
            </form>
          )}
          {doc.payments.some((p) => p.fcAmount) && (
            <ul className="text-xs" data-testid="t6-fx-payments">
              {doc.payments
                .filter((p) => p.fcAmount)
                .map((p, i) => (
                  <li key={i}>
                    {ymd(p.paidAt)} · {fcText(p.fcAmount, doc.currency)} @ {p.fxRate?.toString()} · หนี้ที่ตัด ฿{baht(p.amount)} · {p.fxGainLoss >= 0 ? "กำไร" : "ขาดทุน"}จากอัตราแลกเปลี่ยน ฿{baht(Math.abs(p.fxGainLoss))}
                  </li>
                ))}
            </ul>
          )}
        </Fold>
      )}

      {hasDims && (PRE_ISSUE.has(doc.status) || !!(doc.projectCode || doc.costCentreCode || doc.lines.some((l) => l.projectCode || l.costCentreCode))) && (
        <Fold title="โครงการ / ศูนย์ต้นทุน" testId="t6-dims" summary={doc.projectCode || doc.costCentreCode ? `โครงการ ${doc.projectCode ?? "—"} · ศูนย์ต้นทุน ${doc.costCentreCode ?? "—"}` : "ยังไม่ระบุ"}>
          {PRE_ISSUE.has(doc.status) ? (
            <form action={A.setDocDimensionsAction} className="flex flex-col gap-2" data-testid="t6-dims-form">
              {hidden}
              <div className="flex flex-wrap gap-2">
                <label className="flex flex-col text-xs">
                  โครงการของเอกสาร
                  <select name="projectCode" defaultValue={doc.projectCode ?? ""} className={input} data-testid="t6-dims-project">
                    <option value="">— ไม่ระบุ —</option>
                    {dims.projects.filter((p) => p.active !== false || p.code === doc.projectCode).map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col text-xs">
                  ศูนย์ต้นทุนของเอกสาร
                  <select name="costCentreCode" defaultValue={doc.costCentreCode ?? ""} className={input} data-testid="t6-dims-cc">
                    <option value="">— ไม่ระบุ —</option>
                    {dims.costCentres.filter((p) => p.active !== false || p.code === doc.costCentreCode).map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {doc.lines.length > 1 && (
                <table className="text-xs" data-testid="t6-dims-lines">
                  <thead>
                    <tr className="text-left text-neutral-600">
                      <th>บรรทัด</th>
                      <th>โครงการ (ว่าง = ตามเอกสาร)</th>
                      <th>ศูนย์ต้นทุน</th>
                    </tr>
                  </thead>
                  <tbody>
                    {doc.lines.map((l) => (
                      <tr key={l.id}>
                        <td className="pr-2">{l.description.split("\n")[0]}</td>
                        <td>
                          <select name={`lp_${l.id}`} defaultValue={l.projectCode ?? ""} className={input}>
                            <option value="">—</option>
                            {dims.projects.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.code}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          <select name={`lc_${l.id}`} defaultValue={l.costCentreCode ?? ""} className={input}>
                            <option value="">—</option>
                            {dims.costCentres.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.code}
                              </option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div>
                <button type="submit" className={btn} data-testid="t6-dims-save">
                  บันทึกโครงการ/ศูนย์ต้นทุน
                </button>
              </div>
            </form>
          ) : (
            <div className="text-xs" data-testid="t6-dims-readonly">
              โครงการ {doc.projectCode ?? "—"} · ศูนย์ต้นทุน {doc.costCentreCode ?? "—"} — ลงบัญชีแล้ว (แก้ด้วยการกลับรายการแล้วออกใหม่)
            </div>
          )}
        </Fold>
      )}

      {chain.required && !((doc.docType === "PURCHASE_ORDER" || doc.docType === "ASSET_PURCHASE_ORDER") && doc.status === "APPROVED") && (
        // ACC T6 Job 0 ข้อ 2 ▸ ปุ่มอนุมัติ/ไม่อนุมัติ/ส่งใหม่อยู่ที่หัวเอกสารชุดเดียว — ที่นี่แสดงขั้นอย่างเดียว ◂
        <Fold title="สายอนุมัติ (กติกาของร้าน)" testId="t6-approval" summary={chain.complete ? "อนุมัติครบแล้ว" : chain.rejected ? `ถูกตีกลับ${chain.rejected.note ? ` (${chain.rejected.note})` : ""}` : `รอขั้นที่ ${chain.nextStep} จาก ${chain.steps.length}`}>
          <div className="text-xs">
            กฎ {chain.rule?.id} · ยอด ฿{baht(chain.amountSatang)}
          </div>
          <ol className="list-decimal pl-5 text-xs" data-testid="t6-approval-steps">
            {chain.steps.map((s) => (
              <li key={s.step}>
                {s.label} — {s.approvedAt ? `${s.ownerOverride ? `เจ้าของอนุมัติแทนขั้นที่ ${s.step}` : "อนุมัติแล้ว"} ${ymd(s.approvedAt)}` : "รอ"}
              </li>
            ))}
          </ol>
        </Fold>
      )}

      {sendable && (
        // ACC T6.1 (เลน 2) ▸ บันทึกการส่ง (สถานะ · เปิดลิงก์แล้ว) + หยุดเตือนอัตโนมัติ (โต้แย้ง · ลูกค้าขอไม่รับ) — ปุ่มส่งอยู่เมนู "ส่ง ▾" ◂
        <Fold
          title="การส่งถึงลูกค้า"
          testId="t6-send"
          summary={`${sends.length ? `ส่งแล้ว ${sends.filter((x) => x.status === "SENT").length} ครั้ง${sends.some((x) => x.openedAt) ? " · ลูกค้าเปิดลิงก์แล้ว" : ""}${sends.some((x) => x.status === "FAILED") ? ` · ไม่สำเร็จ ${sends.filter((x) => x.status === "FAILED").length}` : ""}` : "ยังไม่เคยส่ง"}${REMIND_TYPES.includes(doc.docType) ? ` · เตือนอัตโนมัติ${remSt?.enabled ? "เปิด" : "ปิด"}${doc.disputedAt ? " (หยุด: โต้แย้ง)" : doc.contact?.reminderOptOut ? " (หยุด: ลูกค้าไม่รับ)" : ""}` : ""}`}
        >
          {sends.length > 0 ? (
            <table className="text-xs" data-testid="t6-send-log">
              <thead>
                <tr className="text-left text-neutral-600">
                  <th className="pr-2">เวลา</th>
                  <th className="pr-2">ช่องทาง</th>
                  <th className="pr-2">เรื่อง</th>
                  <th className="pr-2">ถึง</th>
                  <th>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {sends.map((x) => (
                  <tr key={x.id}>
                    <td className="pr-2">{new Date(x.createdAt.getTime() + 7 * 3600_000).toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="pr-2">{x.channel === "LINE" ? "LINE" : "อีเมล"}{x.transport === "CAPTURE" ? " (ทดสอบ)" : ""}</td>
                    <td className="pr-2">{x.purpose === "REMINDER" ? `เตือนชำระ${x.ruleKey ? ` อัตโนมัติ ${x.ruleKey}` : ""}` : "ส่งเอกสาร"}</td>
                    <td className="pr-2">{x.recipient ?? "—"}</td>
                    <td>{x.status === "SENT" ? (x.openedAt ? "ส่งแล้ว · เปิดลิงก์แล้ว" : "ส่งแล้ว") : x.status === "FAILED" ? `ไม่สำเร็จ — ${x.error ?? ""}` : "รอส่ง"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-xs text-neutral-600">ยังไม่เคยส่ง — ส่งได้จากเมนู &quot;ส่ง ▾&quot; ด้านบน</div>
          )}
          <div className="text-xs text-neutral-600">&quot;เปิดลิงก์แล้ว&quot; = ลูกค้าเปิดลิงก์เอกสารหลังเวลาส่ง (ไม่มีการติดตามในอีเมล)</div>
          {REMIND_TYPES.includes(doc.docType) && (
            <div className="flex flex-wrap items-end gap-2 border-t pt-2">
              <form action={B.setDocDisputeAction} className="flex flex-wrap items-end gap-2" data-testid="t6-dispute-form">
                {hidden}
                <input type="hidden" name="disputed" value={doc.disputedAt ? "0" : "1"} />
                {!doc.disputedAt && <input name="note" placeholder="ลูกค้าโต้แย้งเรื่องอะไร" className={input} data-testid="t6-dispute-note" />}
                <button type="submit" className={btn} data-testid="t6-dispute-save">
                  {doc.disputedAt ? `ยกเลิกเครื่องหมายโต้แย้ง (${doc.disputeNote ?? ""})` : "ลูกค้าโต้แย้งยอด — หยุดเตือน"}
                </button>
              </form>
              {doc.contactId && (
                <form action={B.setContactOptOutAction} data-testid="t6-optout-form">
                  <input type="hidden" name="systemId" value={systemId} />
                  <input type="hidden" name="contactId" value={doc.contactId} />
                  <input type="hidden" name="back" value={backPath} />
                  <input type="hidden" name="optOut" value={doc.contact?.reminderOptOut ? "0" : "1"} />
                  <button type="submit" className={btn} data-testid="t6-optout-save">
                    {doc.contact?.reminderOptOut ? "ให้ผู้ติดต่อนี้รับเตือนอัตโนมัติอีกครั้ง" : "ผู้ติดต่อนี้ไม่รับเตือนอัตโนมัติ"}
                  </button>
                </form>
              )}
            </div>
          )}
        </Fold>
      )}

      {doc.status !== "DRAFT" && (
        // ACC T6.4 (เลน 2) ▸ ทำเครื่องหมาย "รอตรวจ" พร้อมความเห็น (คิวในพื้นที่นักบัญชี) ◂
        <Fold title="รอตรวจ (นักบัญชี)" testId="t6-review" summary={notes.some((n) => !n.resolvedAt) ? `ค้าง ${notes.filter((n) => !n.resolvedAt).length} ความเห็น` : notes.length ? "ตรวจแล้ว" : "ไม่มีความเห็น"}>
          {notes.length > 0 && (
            <ul className="text-xs" data-testid="t6-review-notes">
              {notes.map((n) => (
                <li key={n.id}>
                  {ymd(n.createdAt)} · {n.body}
                  {n.resolvedAt ? ` — ปิดแล้ว ${ymd(n.resolvedAt)}${n.resolveNote ? ` (${n.resolveNote})` : ""}` : ""}
                  {!n.resolvedAt && (
                    <form action={B.resolveReviewNoteAction} className="ml-2 inline-flex items-center gap-1">
                      <input type="hidden" name="systemId" value={systemId} />
                      <input type="hidden" name="back" value={backPath} />
                      <input type="hidden" name="id" value={n.id} />
                      <button type="submit" className={btn} data-testid={`t6-review-resolve-${n.id}`}>ปิด</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          <form action={B.addReviewNoteAction} className="flex flex-wrap items-end gap-2" data-testid="t6-review-form">
            <input type="hidden" name="systemId" value={systemId} />
            <input type="hidden" name="back" value={backPath} />
            <input type="hidden" name="targetType" value="DOCUMENT" />
            <input type="hidden" name="targetId" value={doc.id} />
            <input name="body" placeholder="ให้นักบัญชีตรวจเรื่องอะไร" className={`${input} min-w-48 flex-1`} data-testid="t6-review-body" />
            <button type="submit" className={btn} data-testid="t6-review-save">ทำเครื่องหมายรอตรวจ</button>
          </form>
        </Fold>
      )}

      {grSt && (
        <Box title={isPo ? "การรับสินค้าของใบสั่งซื้อนี้" : `ใบรับสินค้า · อ้างอิงใบสั่งซื้อ ${grSt.docNo ?? ""}`} testId="t6-gr">
          <table className="text-xs" data-testid="t6-gr-status">
            <thead>
              <tr className="text-left text-neutral-600">
                <th className="pr-2">รายการ</th>
                <th className="pr-2 text-right">สั่ง</th>
                <th className="pr-2 text-right">รับแล้ว</th>
                <th className="pr-2 text-right">ค้างรับ</th>
                {isPo && doc.status === "APPROVED" && <th className="text-right">รับครั้งนี้</th>}
              </tr>
            </thead>
            <tbody>
              {grSt.lines.map((l) => (
                <tr key={l.poLineId}>
                  <td className="pr-2">{l.description.split("\n")[0]}</td>
                  <td className="pr-2 text-right">{l.ordered}</td>
                  <td className="pr-2 text-right">{l.received}</td>
                  <td className="pr-2 text-right">{l.remaining}</td>
                  {isPo && doc.status === "APPROVED" && (
                    <td className="text-right">
                      <input name={`qty_${l.poLineId}`} form="t6-gr-create" defaultValue={l.remaining || ""} inputMode="decimal" className={`${input} w-20 text-right`} data-testid={`t6-gr-qty-${l.poLineId}`} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {isPo && doc.status === "APPROVED" && (
            <form id="t6-gr-create" action={A.createGoodsReceiptAction}>
              {hidden}
              <input type="hidden" name="poId" value={doc.id} />
              <button type="submit" className={btn} data-testid="t6-gr-create">
                สร้างใบรับสินค้า
              </button>
            </form>
          )}
          {isPo && doc.status !== "APPROVED" && <div className="text-xs text-neutral-600">รับสินค้าได้เมื่อใบสั่งซื้ออนุมัติแล้ว</div>}
          {grSt.receipts.length > 0 && (
            <ul className="text-xs" data-testid="t6-gr-list">
              {grSt.receipts.map((r) => (
                <li key={r.id}>
                  <Link className="underline" href={`/app/sys/${systemId}/account/goods-receipt/${r.id}`}>
                    {r.docNo ?? "(ร่าง)"}
                  </Link>{" "}
                  · {r.status === "RECEIVED" ? "รับแล้ว" : r.status === "DRAFT" ? "ร่าง" : "ยกเลิก"} · {ymd(r.issueDate)}
                </li>
              ))}
            </ul>
          )}
          {isGr && (
            <div className="flex flex-col gap-2 border-t pt-2">
              <div className="text-xs text-neutral-600">ใบรับสินค้าไม่ใช่เอกสารภาษี — ภาษีซื้อใช้ได้จากใบกำกับภาษีของผู้ขาย (บันทึกผ่านใบซื้อ)</div>
              {doc.status === "DRAFT" && (
                <form action={A.issueGoodsReceiptAction} className="flex flex-wrap items-center gap-2">
                  {hidden}
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" name="ack" value="GR_OVER_RECEIPT" data-testid="t6-gr-ack" /> ยืนยันรับเกินใบสั่งซื้อ (ถ้ามี)
                  </label>
                  <button type="submit" className={btn} data-testid="t6-gr-issue">
                    ออกใบรับสินค้า (รับเข้าคลัง)
                  </button>
                </form>
              )}
              {doc.status === "RECEIVED" && (
                <div className="flex flex-wrap gap-2">
                  <form action={A.goodsReceiptToPurchaseAction}>
                    {hidden}
                    <button type="submit" className={btn} data-testid="t6-gr-to-purchase">
                      ทำใบซื้อจากใบรับสินค้านี้
                    </button>
                  </form>
                  <form action={A.voidGoodsReceiptAction} className="flex items-end gap-2">
                    {hidden}
                    <input name="reason" placeholder="เหตุผลการยกเลิก" className={input} data-testid="t6-gr-void-reason" />
                    <button type="submit" className={btn} data-testid="t6-gr-void">
                      ยกเลิกใบรับสินค้า
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </Box>
      )}

    </div>
  );
}
