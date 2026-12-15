import { DateInput } from "@/components/account-v2/DateInput";
// ACC T6.10 — ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) · design note ledger/wo-notes/T6.10.md
//   ต้นทาง: ใบรวมจ่าย (?group=) หรือเลือกบันทึกซื้อที่ค้างจ่าย (?doc=…) → ตัวอย่าง → สร้างไฟล์ → ดาวน์โหลด → ผู้ใช้ส่งให้ธนาคารเอง → ทำเครื่องหมายว่าส่งแล้ว
//   🔴 ระบบไม่ส่งไฟล์ไปธนาคาร ไม่โอนเงิน ไม่บันทึกการจ่าย
import Link from "next/link";
import { accountPageGate, requireAccountPage } from "@/lib/modules/account/guard";
import { LEGAL_WARNINGS, legalWarningRefTh } from "@/lib/core/settings/legal/warnings";
import { getPayfile, listPayableDocs, listPayfiles, loadPayfileSettings, payfileContent, previewPayfile } from "@/lib/modules/account/payment-file";
import { PAYFILE_ACCOUNT_FORMATS, PAYFILE_AMOUNT_FORMATS, PAYFILE_DATE_FORMATS, PAYFILE_FIELD_LABEL_TH, PAYFILE_STATUS_LABEL_TH, PAYFILE_TITLE_TH } from "@/lib/modules/account/payment-file-shared";
import { markPayfileSentAction, preparePayfileAction, savePayeeBankAction, savePayfileTemplatesAction, voidPayfileAction } from "@/lib/modules/account/t6c-actions";
import { TextFileButton } from "@/components/account-v2/TextDownloads";

export const dynamic = "force-dynamic";
const baht = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inputCls = "input text-sm";
const arr = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x).slice(0, 40)).filter(Boolean);

export default async function PaymentFilesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ group?: string; doc?: string | string[]; template?: string; date?: string; file?: string; msg?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { tenantId, systemId, auth } = await requireAccountPage(id, "account.payment.record");
  // audit 1214 รอบ 2 (A) ▸ ไฟล์รายการโอน = จ่ายผู้ขายจากเอกสารฝั่งจ่าย ⇒ ต้องดูฝั่งรายจ่ายได้ด้วย ◂
  accountPageGate(auth, "account.expense.view");
  const ctx = { tenantId, systemId };
  const base = `/app/sys/${id}/account`;
  const docIds = arr(sp.doc);
  const groupId = sp.group ? String(sp.group).slice(0, 40) : null;
  const selecting = docIds.length > 0 || !!groupId;
  const [settings, files, payables, file] = await Promise.all([
    loadPayfileSettings(ctx),
    listPayfiles(ctx, { limit: 30 }),
    selecting ? Promise.resolve([]) : listPayableDocs(ctx),
    sp.file ? getPayfile(ctx, String(sp.file).slice(0, 40)) : Promise.resolve(null),
  ]);
  const pv = selecting ? await previewPayfile(ctx, { groupId, docIds, templateId: sp.template || undefined, payDate: sp.date || undefined }) : null;
  const backParams = new URLSearchParams();
  if (groupId) backParams.set("group", groupId);
  for (const d of docIds) backParams.append("doc", d);
  if (sp.template) backParams.set("template", sp.template);
  if (sp.date) backParams.set("date", sp.date);
  if (sp.file) backParams.set("file", String(sp.file));
  const back = `${base}/payment-files${backParams.toString() ? `?${backParams.toString()}` : ""}`;
  const fileContent = file ? await payfileContent(ctx, file.id) : null;

  return (
    <div className="flex max-w-5xl flex-col gap-4" data-testid="payfile-page">
      <Link href={`${base}/expense`} className="text-sm text-[color:var(--color-muted)]">← รายจ่าย</Link>
      <h1 className="text-2xl font-semibold">ไฟล์รายการโอน</h1>
      <div className="rounded-lg border-2 px-3 py-2 text-sm" style={{ borderColor: "var(--color-ink)" }} data-testid="payfile-title">
        <b>{PAYFILE_TITLE_TH}</b>
        <p className="mt-1 text-xs">ระบบสร้างไฟล์ให้ดาวน์โหลดเท่านั้น — ไม่ส่งไปธนาคาร ไม่โอนเงิน และไม่บันทึกการจ่าย · ยอดโอน = ยอดค้าง − ภาษีหัก ณ ที่จ่ายที่คาด (ค่าเริ่มเดียวกับหน้าบันทึกจ่าย)</p>
      </div>
      {sp.msg && <p className="rounded border px-3 py-2 text-sm" role="status" data-testid="payfile-msg">{sp.msg}</p>}
      {sp.err && <p className="rounded border border-[color:var(--color-danger)] px-3 py-2 text-sm" role="alert" data-testid="payfile-err">{sp.err}</p>}

      {file && (
        <section className="card flex flex-col gap-2 p-4" data-testid="payfile-detail">
          <h2 className="text-base font-semibold">ไฟล์ {file.batchNo}</h2>
          <p className="text-sm" data-testid="payfile-detail-status">สถานะ: <b>{PAYFILE_STATUS_LABEL_TH[file.status]}</b> · {file.itemCount} รายการ · รวม {baht(file.totalSatang)} บาท · วันที่โอน {file.payDate} · แม่แบบ {file.templateName}</p>
          <p className="font-mono text-xs text-[color:var(--color-muted)]">sha256 {file.contentSha256.slice(0, 16)}…{file.sentNote ? ` · หมายเหตุการส่ง: ${file.sentNote}` : ""}{file.voidReason ? ` · เหตุผลยกเลิก: ${file.voidReason}` : ""}</p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-[color:var(--color-muted)]"><th className="px-2 py-1">#</th><th className="px-2 py-1">เอกสาร</th><th className="px-2 py-1">ผู้รับ</th><th className="px-2 py-1">ธนาคาร · บัญชี</th><th className="px-2 py-1 text-right">ยอดค้าง</th><th className="px-2 py-1 text-right">ภาษีหัก</th><th className="px-2 py-1 text-right">ยอดโอน</th><th className="px-2 py-1">จ่าย/กระทบยอด</th></tr></thead>
              <tbody>
                {file.items.map((i) => (
                  <tr key={i.seq} className="border-t" data-testid={`payfile-item-${i.seq}`}>
                    <td className="px-2 py-1">{i.seq}</td>
                    <td className="px-2 py-1">{i.docNo ?? "—"}</td>
                    <td className="px-2 py-1">{i.payeeName}</td>
                    <td className="px-2 py-1 text-xs">{[i.bankName, i.bankCode].filter(Boolean).join(" · ")} · <span className="font-mono">{i.accountNo}</span></td>
                    <td className="px-2 py-1 text-right tabular-nums">{baht(i.grossSatang)}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{baht(i.whtSatang)}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{baht(i.amountSatang)}</td>
                    <td className="px-2 py-1 text-xs">{i.reconciled ? "จ่ายแล้ว · กระทบยอดแล้ว" : i.paid ? "บันทึกจ่ายแล้ว · ยังไม่กระทบยอด" : "ยังไม่บันทึกจ่าย"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {fileContent && file.status !== "VOIDED" && <TextFileButton content={fileContent.content} filename={fileContent.fileName} label={`ดาวน์โหลด ${fileContent.fileName}`} testId="payfile-download" />}
            {file.storedStatus === "PREPARED" && (
              <form action={markPayfileSentAction} className="flex flex-wrap items-end gap-2" data-testid="payfile-sent-form">
                <input type="hidden" name="systemId" value={systemId} />
                <input type="hidden" name="back" value={back} />
                <input type="hidden" name="fileId" value={file.id} />
                <label className="flex flex-col text-xs">หมายเหตุ (เช่น เลขอ้างอิงของธนาคาร)<input name="note" maxLength={300} className={inputCls} data-testid="payfile-sent-note" /></label>
                <button type="submit" className="btn btn-ghost text-sm" data-testid="payfile-mark-sent">ทำเครื่องหมายว่าส่งให้ธนาคารแล้ว</button>
              </form>
            )}
            {file.storedStatus !== "VOIDED" && (
              <form action={voidPayfileAction} className="flex flex-wrap items-end gap-2" data-testid="payfile-void-form">
                <input type="hidden" name="systemId" value={systemId} />
                <input type="hidden" name="back" value={back} />
                <input type="hidden" name="fileId" value={file.id} />
                <label className="flex flex-col text-xs">เหตุผลการยกเลิก<input name="reason" required minLength={3} maxLength={300} className={inputCls} data-testid="payfile-void-reason" /></label>
                <button type="submit" className="btn btn-ghost text-sm text-[color:var(--color-danger)]" data-testid="payfile-void">ยกเลิกไฟล์</button>
              </form>
            )}
          </div>
          <p className="text-xs text-[color:var(--color-muted)]">"จ่ายแล้ว" แสดงเองเมื่อทุกใบบันทึกจ่ายครบและการจ่ายถูกจับคู่กับรายการเดินบัญชีในหน้ากระทบยอดแล้ว</p>
        </section>
      )}

      <section className="card flex flex-col gap-3 p-4" data-testid="payfile-builder">
        <h2 className="text-base font-semibold">สร้างไฟล์ใหม่</h2>
        {!selecting ? (
          <form method="get" className="flex flex-col gap-2" data-testid="payfile-pick">
            <p className="text-xs text-[color:var(--color-muted)]">เลือกรายการที่ค้างจ่าย (หรือเปิดจากหน้าใบรวมจ่าย ปุ่ม "ไฟล์รายการโอน")</p>
            {payables.length === 0 ? <p className="text-sm" data-testid="payfile-no-payables">ไม่มีรายการค้างจ่าย</p> : (
              <ul className="flex max-h-80 flex-col overflow-y-auto text-sm">
                {payables.map((d) => (
                  <li key={d.id} className="border-b py-1 last:border-0">
                    <label className="flex flex-wrap items-center gap-2">
                      <input type="checkbox" name="doc" value={d.id} data-testid={`payfile-pick-${d.docNo ?? d.id}`} />
                      <span className="font-mono text-xs">{d.docNo ?? "—"}</span> {d.contactName ?? "—"} · ค้าง {baht(d.outstanding)}{d.dueDate ? ` · ครบกำหนด ${d.dueDate}` : ""}{d.inBatches.length ? <span className="text-xs text-[color:var(--color-danger)]" data-testid={`payfile-pick-inbatch-${d.docNo ?? d.id}`}> · อยู่ในไฟล์ {d.inBatches.join(", ")}</span> : null}
                    </label>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col text-xs">แม่แบบ
                <select name="template" className={inputCls} data-testid="payfile-template">{settings.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
              </label>
              <label className="flex flex-col text-xs">วันที่โอน<DateInput name="date" testId="payfile-date" /></label>
              <button type="submit" className="btn btn-primary btn-sm h-9" data-testid="payfile-preview">ดูตัวอย่าง</button>
            </div>
          </form>
        ) : pv && !pv.ok ? (
          <p className="text-sm text-[color:var(--color-danger)]" data-testid="payfile-preview-err">{pv.reason} · <Link className="underline" href={`${base}/payment-files`}>เลือกใหม่</Link></p>
        ) : pv && pv.ok ? (
          <div className="flex flex-col gap-3" data-testid="payfile-preview-box">
            <p className="text-sm">{pv.preview.groupDocNo ? `จากใบรวมจ่าย ${pv.preview.groupDocNo} · ` : ""}แม่แบบ {pv.preview.templateName} · วันที่โอน {pv.preview.payDate} · <b data-testid="payfile-preview-total">{pv.preview.count} รายการ · รวม {baht(pv.preview.totalSatang)} บาท</b> · <Link className="underline" href={`${base}/payment-files`}>เลือกใหม่</Link></p>
            <ul className="flex flex-col gap-1 text-xs">
              {pv.preview.warnings.map((w, i) => <li key={`${w.code}-${i}`} className="rounded border px-2 py-1" data-testid={`payfile-warning-${w.code}`}><b>{LEGAL_WARNINGS[w.code].titleTh}</b> — {w.messageTh}{legalWarningRefTh(w) ? ` (${legalWarningRefTh(w)})` : ""}</li>)}
            </ul>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="text-left text-[color:var(--color-muted)]"><th className="px-2 py-1">เอกสาร</th><th className="px-2 py-1">ผู้ขาย</th><th className="px-2 py-1 text-right">ยอดค้าง</th><th className="px-2 py-1 text-right">ภาษีหัก (คาด)</th><th className="px-2 py-1 text-right">ยอดโอน</th><th className="px-2 py-1">บัญชีผู้รับ</th></tr></thead>
                <tbody>
                  {pv.preview.candidates.map((c) => (
                    <tr key={c.documentId} className="border-t align-top" data-testid={`payfile-cand-${c.docNo ?? c.documentId}`}>
                      <td className="px-2 py-1">{c.docNo ?? "—"}{c.inBatches.length ? <div className="text-xs text-[color:var(--color-danger)]">อยู่ในไฟล์ {c.inBatches.join(", ")}</div> : null}{c.problem ? <div className="text-xs text-[color:var(--color-danger)]">{c.problem}</div> : null}</td>
                      <td className="px-2 py-1">{c.contactName}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{baht(c.grossSatang)}</td>
                      <td className="px-2 py-1 text-right tabular-nums" title={c.whtNote}>{baht(c.whtSatang)}<div className="text-xs text-[color:var(--color-muted)]">{c.whtNote}</div></td>
                      <td className="px-2 py-1 text-right tabular-nums">{baht(c.amountSatang)}</td>
                      <td className="px-2 py-1 text-xs">
                        {c.payee.complete ? (
                          <span>{[c.payee.payBankName, c.payee.payBankCode].filter(Boolean).join(" · ")} · <span className="font-mono">{c.payee.payAccountNo}</span> · {c.payee.payAccountName}</span>
                        ) : c.contactId ? (
                          <form action={savePayeeBankAction} className="flex flex-col gap-1" data-testid={`payfile-payee-form-${c.docNo ?? c.documentId}`}>
                            <span className="text-[color:var(--color-danger)]">ขาด: {c.payee.missing.join(" · ")}</span>
                            <input type="hidden" name="systemId" value={systemId} />
                            <input type="hidden" name="back" value={back} />
                            <input type="hidden" name="contactId" value={c.contactId} />
                            <input name="payBankName" placeholder="ชื่อธนาคาร" defaultValue={c.payee.payBankName ?? ""} maxLength={80} className={inputCls} data-testid="payee-bank-name" />
                            <input name="payBankCode" placeholder="รหัสธนาคาร (ถ้ามี)" defaultValue={c.payee.payBankCode ?? ""} maxLength={10} className={inputCls} data-testid="payee-bank-code" />
                            <input name="payAccountNo" placeholder="เลขบัญชี" defaultValue={c.payee.payAccountNo ?? ""} maxLength={30} className={inputCls} data-testid="payee-account-no" />
                            <input name="payAccountName" placeholder="ชื่อบัญชี" defaultValue={c.payee.payAccountName ?? c.contactName} maxLength={120} className={inputCls} data-testid="payee-account-name" />
                            <button type="submit" className="btn btn-ghost btn-sm" data-testid="payee-save">บันทึกบัญชีผู้รับ</button>
                          </form>
                        ) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pv.preview.excluded.length > 0 && <ul className="text-xs" data-testid="payfile-excluded">{pv.preview.excluded.map((e) => <li key={e.documentId}>ไม่ใส่ในไฟล์: {e.docNo ?? "—"} — {e.reason}</li>)}</ul>}
            {pv.preview.errors.length > 0 && <ul className="text-xs text-[color:var(--color-danger)]" data-testid="payfile-errors">{pv.preview.errors.map((e, i) => <li key={i}>{e.seq ? `แถว ${e.seq} ` : ""}{PAYFILE_FIELD_LABEL_TH[e.field] ?? e.field}: {e.reason}</li>)}</ul>}
            <details className="text-xs" open data-testid="payfile-content-preview">
              <summary className="cursor-pointer">เนื้อไฟล์ตัวอย่าง (.{pv.preview.fileName.split(".").pop()} · เลขชุดและชื่อไฟล์จริงได้ตอนกดสร้าง)</summary>
              <pre className="mt-1 max-h-60 overflow-auto rounded border p-2 font-mono text-xs">{pv.preview.content.replace(/^﻿/, "")}</pre>
            </details>
            <form action={preparePayfileAction} className="flex flex-wrap items-end gap-2" data-testid="payfile-prepare-form">
              <input type="hidden" name="systemId" value={systemId} />
              <input type="hidden" name="back" value={back} />
              {groupId && <input type="hidden" name="group" value={groupId} />}
              {docIds.map((d) => <input key={d} type="hidden" name="doc" value={d} />)}
              <input type="hidden" name="template" value={pv.preview.templateId} />
              <input type="hidden" name="date" value={pv.preview.payDate} />
              {pv.preview.warnings.some((w) => w.code === "PAYFILE_DUPLICATE") && <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="ackDuplicate" value="1" data-testid="payfile-ack-dup" /> ยืนยันใส่รายการที่อยู่ในไฟล์อื่น</label>}
              <button type="submit" className="btn btn-primary text-sm" disabled={pv.preview.count === 0 || pv.preview.errors.length > 0} data-testid="payfile-prepare">สร้างไฟล์ ({pv.preview.count} รายการ)</button>
            </form>
          </div>
        ) : null}
      </section>

      <section className="card flex flex-col gap-2 p-4" data-testid="payfile-list">
        <h2 className="text-base font-semibold">ไฟล์ที่สร้างแล้ว</h2>
        {files.length === 0 ? <p className="text-sm text-[color:var(--color-muted)]" data-testid="payfile-list-empty">ยังไม่มี</p> : (
          <ul className="flex flex-col text-sm">
            {files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-2 border-b py-1 last:border-0" data-testid={`payfile-row-${f.batchNo}`}>
                <Link className="font-mono underline" href={`${base}/payment-files?file=${f.id}`}>{f.batchNo}</Link>
                <span>{PAYFILE_STATUS_LABEL_TH[f.status]}</span>
                <span className="text-xs text-[color:var(--color-muted)]">{f.itemCount} รายการ · {baht(f.totalSatang)} บาท · โอน {f.payDate}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="card p-4" data-testid="payfile-templates">
        <summary className="cursor-pointer text-base font-semibold">แม่แบบไฟล์ (ตั้งตามคู่มือที่ธนาคารให้)</summary>
        <div className="mt-2 flex flex-col gap-2 text-xs">
          <p>แม่แบบตั้งต้น &quot;CSV ทั่วไป&quot; ไม่ใช่รูปแบบของธนาคารใด · ตั้งแม่แบบใหม่ตามคู่มือของธนาคารที่ใช้ แล้วทดสอบอัปโหลดในระบบของธนาคารแบบยังไม่อนุมัติก่อนใช้จริง</p>
          <p>ช่อง: {Object.entries(PAYFILE_FIELD_LABEL_TH).map(([k, v]) => `${k} = ${v}`).join(" · ")}</p>
          <p>จำนวนเงิน: {PAYFILE_AMOUNT_FORMATS.join(" · ")} · วันที่: {PAYFILE_DATE_FORMATS.join(" · ")} (BBBB = ปี พ.ศ.) · เลขบัญชี: {PAYFILE_ACCOUNT_FORMATS.join(" · ")} · แถวหัว/ท้าย: {"{count} {total} {totalSatang} {date} {debitAccount} {batchNo}"} และ {"{ชื่อ:กว้าง}"}</p>
          <form action={savePayfileTemplatesAction} className="flex flex-col gap-2" data-testid="payfile-templates-form">
            <input type="hidden" name="systemId" value={systemId} />
            <input type="hidden" name="back" value={back} />
            <label className="flex flex-col">เลขบัญชีต้นทาง ({"{debitAccount}"})<input name="debitAccount" defaultValue={settings.debitAccount} maxLength={30} className={inputCls} data-testid="payfile-debit-account" /></label>
            <label className="flex flex-col">แม่แบบ (JSON)<textarea name="templates" rows={12} className="input font-mono text-xs" defaultValue={JSON.stringify(settings.templates, null, 2)} data-testid="payfile-templates-json" /></label>
            <button type="submit" className="btn btn-ghost btn-sm self-start" data-testid="payfile-templates-save">บันทึกแม่แบบ</button>
          </form>
        </div>
      </details>
    </div>
  );
}
