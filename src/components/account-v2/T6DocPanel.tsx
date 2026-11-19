// T6DocPanel.tsx — ACC T6.5 T6.6 T6.7 T6.11 (เลน 2): บล็อกของหน้าเอกสาร (แท็บรายละเอียด) แยกจากหัวฟอร์ม/หัวเอกสารของเลน 1
//   สกุลเงินต่างประเทศ (+ รับ/จ่ายชำระสกุลต่างประเทศ) · โครงการ/ศูนย์ต้นทุน · แม่แบบพิมพ์ของเอกสารนี้ · สายอนุมัติ · ใบรับสินค้า (ใบสั่งซื้อ/GR)
//   ฟอร์มธรรมดา + server action (ไม่มี JS ฝั่งเครื่อง) · ทุกปุ่มทำงานจริง (AB-inventory)
import Link from "next/link";
import { prisma } from "@/lib/core/db";
import { loadFxSettings } from "@/lib/modules/account/fx";
import { FX_COMMON_CURRENCIES, FX_RATE_SOURCE_LABEL_TH, fcText, type FxRateSource } from "@/lib/modules/account/fx-shared";
import { loadDimensions } from "@/lib/modules/account/dimensions";
import { chainState } from "@/lib/modules/account/approval-chain";
import { poReceiptStatus } from "@/lib/modules/account/goods-receipt";
import { listPaymentChannels } from "@/lib/modules/account/payment";
import { PRINT_TEMPLATES, PRINT_TEMPLATE_LABEL } from "@/lib/modules/account/settings-schema";
import * as A from "@/lib/modules/account/t6-actions";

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

const input = "max-w-full rounded border px-2 py-1 text-sm";
const btn = "rounded border px-3 py-1 text-sm font-medium";

export async function T6DocPanel({ tenantId, systemId, docId, backPath }: { tenantId: string; systemId: string; docId: string; backPath: string }) {
  const doc = await prisma.accountDocument.findFirst({
    where: { id: docId, tenantId, systemId },
    select: { id: true, docType: true, docNo: true, status: true, direction: true, grandTotal: true, paidTotal: true, issueDate: true, currency: true, fxRate: true, fxRateDate: true, fxRateSource: true, fxRateBank: true, fcGrandTotal: true, fcVatAmount: true, projectCode: true, costCentreCode: true, printTemplate: true, printLanguage: true, sourceDocId: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, description: true, projectCode: true, costCentreCode: true } }, payments: { where: { voidedAt: null }, select: { fcAmount: true, fxRate: true, fxGainLoss: true, paidAt: true, amount: true } } },
  });
  if (!doc) return null;
  const ctx = { tenantId, systemId };
  const isPo = doc.docType === "PURCHASE_ORDER";
  const isGr = (doc.docType as string) === "GOODS_RECEIPT";
  const [fxs, dims, chain, grSt, channels] = await Promise.all([
    FX_TYPES.has(doc.docType) ? loadFxSettings(ctx) : null,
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
      {fxs && (doc.currency || draft) && (
        <Box title="สกุลเงินต่างประเทศ" testId="t6-fx">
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
        </Box>
      )}

      {(PRE_ISSUE.has(doc.status) ? hasDims : !!(doc.projectCode || doc.costCentreCode)) && (
        <Box title="โครงการ / ศูนย์ต้นทุน" testId="t6-dims">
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
        </Box>
      )}

      {chain.required && !((doc.docType === "PURCHASE_ORDER" || doc.docType === "ASSET_PURCHASE_ORDER") && doc.status === "APPROVED") && (
        <Box title="สายอนุมัติ (กติกาของร้าน)" testId="t6-approval">
          <div className="text-xs">
            กฎ {chain.rule?.id} · ยอด ฿{baht(chain.amountSatang)} · {chain.complete ? "อนุมัติครบแล้ว" : chain.rejected ? `ถูกตีกลับ${chain.rejected.note ? ` (${chain.rejected.note})` : ""}` : `รอขั้นที่ ${chain.nextStep} จาก ${chain.steps.length}`}
          </div>
          <ol className="list-decimal pl-5 text-xs" data-testid="t6-approval-steps">
            {chain.steps.map((s) => (
              <li key={s.step}>
                {s.label} — {s.approvedAt ? `อนุมัติแล้ว ${ymd(s.approvedAt)}` : "รอ"}
              </li>
            ))}
          </ol>
          {PRE_ISSUE.has(doc.status) && !chain.complete && (
            <div className="flex flex-wrap gap-2">
              {!chain.rejected && (
                <form action={A.decideApprovalAction} className="flex items-end gap-2">
                  {hidden}
                  <input type="hidden" name="decision" value="APPROVE" />
                  <button type="submit" className={btn} data-testid="t6-approval-approve">
                    อนุมัติขั้นที่ {chain.nextStep}
                  </button>
                </form>
              )}
              {!chain.rejected && (
                <form action={A.decideApprovalAction} className="flex items-end gap-2">
                  {hidden}
                  <input type="hidden" name="decision" value="REJECT" />
                  <input name="note" placeholder="เหตุผลที่ตีกลับ" className={input} data-testid="t6-approval-note" />
                  <button type="submit" className={btn} data-testid="t6-approval-reject">
                    ตีกลับ
                  </button>
                </form>
              )}
              <form action={A.submitApprovalAction}>
                {hidden}
                <button type="submit" className={btn} data-testid="t6-approval-submit">
                  ส่งอนุมัติ{chain.rejected ? "ใหม่" : ""}
                </button>
              </form>
            </div>
          )}
        </Box>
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

      <Box title="รูปแบบใบพิมพ์ของเอกสารนี้" testId="t6-print">
        <form action={A.setDocPrintTemplateAction} className="flex flex-wrap items-end gap-2" data-testid="t6-print-form">
          {hidden}
          <label className="flex flex-col text-xs">
            แม่แบบ
            <select name="template" defaultValue={doc.printTemplate ?? ""} className={input} data-testid="t6-print-template">
              <option value="">ตามค่าตั้ง</option>
              {PRINT_TEMPLATES.map((t) => (
                <option key={t} value={t}>
                  {PRINT_TEMPLATE_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col text-xs">
            ภาษา
            <select name="language" defaultValue={doc.printLanguage ?? ""} className={input} data-testid="t6-print-language">
              <option value="">ตามค่าตั้ง</option>
              <option value="TH">ไทย</option>
              <option value="EN">อังกฤษ</option>
            </select>
          </label>
          <button type="submit" className={btn} data-testid="t6-print-save">
            บันทึก
          </button>
          <Link className="text-xs underline" href={`/app/sys/${systemId}/account/print/${doc.id}?preview=1`} target="_blank" data-testid="t6-print-preview">
            ดูตัวอย่าง
          </Link>
        </form>
        <div className="text-xs text-neutral-600">เปลี่ยนแม่แบบ/ภาษาได้ทุกเมื่อ — ข้อมูลผู้ขาย ข้อความท้ายใบ ตรา/ลายเซ็นของใบที่ออกแล้วเป็นของที่ตรึงไว้ตอนออก</div>
      </Box>
    </div>
  );
}
