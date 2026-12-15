// หน้า "ตั้งค่า › สกุลเงิน แม่แบบ อนุมัติ" — ACC T6.5 T6.6 T6.7 T6.11 (เลน 2)
//   สกุลเงินต่างประเทศ (แหล่งอัตรา) · แม่แบบใบพิมพ์ + ตัวอย่างสด + ตรา/ลายเซ็น · สายอนุมัติหลายขั้น · โครงการ/ศูนย์ต้นทุน · การรับสินค้า
//   ทุกค่าตั้งมีผลจริง (AB-inventory §6) · ฟอร์มธรรมดา + server action
import Link from "next/link";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { SettingsNav } from "@/components/account-v2/SettingsNav";
import { PrintLivePreview } from "@/components/account-v2/PrintLivePreview";
import { PrintDocument } from "@/components/account-v2/PrintDocument";
import { loadPrintView } from "@/lib/modules/account/print-view";
import { loadFxSettings } from "@/lib/modules/account/fx";
import { FX_RATE_SOURCE_LABEL_TH } from "@/lib/modules/account/fx-shared";
import { getDocSettings } from "@/lib/modules/account/doc-settings";
import { PRINT_TEMPLATES, PRINT_TEMPLATE_LABEL } from "@/lib/modules/account/settings-schema";
import { loadApprovalConfig } from "@/lib/modules/account/approval-chain";
import { getPermissionSettings } from "@/lib/modules/account/permissions-service";
import { loadDimensions } from "@/lib/modules/account/dimensions";
import { grSettings } from "@/lib/modules/account/goods-receipt";
import { DOC_LABEL } from "@/lib/modules/account/service";
import { EXP_DOC_LABEL } from "@/lib/modules/account/expense";
import { prisma } from "@/lib/core/db";
import * as A from "@/lib/modules/account/t6-actions";
import * as B from "@/lib/modules/account/t6b-actions";
import { loadReminderSettings, loadTemplates } from "@/lib/modules/account/doc-send";
import { docMailTransport, docLineTransport, NO_MAIL_CHANNEL_TH } from "@/lib/modules/account/doc-send-transport";

export const dynamic = "force-dynamic";

const PRINT_TYPES = ["QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE", "BILLING_NOTE", "PURCHASE_ORDER", "GOODS_RECEIPT", "PURCHASE", "EXPENSE"] as const;
const input = "max-w-full rounded border px-2 py-1 text-sm";
const btn = "rounded border px-3 py-1 text-sm font-medium";
const labelOf = (t: string) => (DOC_LABEL as Record<string, string>)[t] ?? (EXP_DOC_LABEL as Record<string, string>)[t] ?? t;

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card flex flex-col gap-3 p-4" data-testid={`adv-${id}`}>
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default async function AdvancedSettingsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ s?: string; msg?: string; err?: string; pvDoc?: string; pvTpl?: string; pvLang?: string }> }) {
  const { id } = await params;
  const sp = (await searchParams) ?? {};
  const { tenantId, systemId } = await requireAccountPage(id, "account.settings.manage");
  const ctx = { tenantId, systemId };
  const base = `/app/sys/${id}/account`;
  const back = `${base}/settings/advanced`;
  const [rem, tpls] = await Promise.all([loadReminderSettings(ctx), loadTemplates(ctx)]); // ACC T6.1 ◂
  const mailT = docMailTransport();
  const lineT = docLineTransport();
  const [fx, ds, appr, perms, dims, gr, sample, cfgRow] = await Promise.all([
    loadFxSettings(ctx),
    getDocSettings(ctx),
    loadApprovalConfig(ctx),
    getPermissionSettings(ctx),
    loadDimensions(ctx),
    grSettings(ctx),
    prisma.accountDocument.findMany({ where: { tenantId, systemId, docType: { in: [...PRINT_TYPES] as never[] } }, orderBy: { updatedAt: "desc" }, take: 12, select: { id: true, docType: true, docNo: true } }),
    prisma.accountSettings.findFirst({ where: { systemId }, select: { docConfig: true } }),
  ]);
  const cfg = (cfgRow?.docConfig ?? {}) as Record<string, unknown>;
  // ACC T6.6 ▸ ตัวอย่างสด: เอกสาร/แม่แบบ/ภาษาจาก query (ไม่บันทึก) — เรนเดอร์ PrintDocument ตัวเดียวกับหน้าพิมพ์
  const pvDocId = sample.some((d) => d.id === sp.pvDoc) ? sp.pvDoc! : sample[0]?.id ?? "";
  const pvTpl = PRINT_TEMPLATES.includes(sp.pvTpl as never) ? sp.pvTpl! : ds.print.template;
  const pvLang = sp.pvLang === "EN" || sp.pvLang === "TH" ? sp.pvLang : ds.print.language;
  const preview = pvDocId ? await loadPrintView(tenantId, systemId, pvDocId, { template: pvTpl, language: pvLang }) : null;
  const stampUrl = typeof cfg.stampUrl === "string" ? cfg.stampUrl : null;
  const signatureUrl = typeof cfg.signatureUrl === "string" ? cfg.signatureUrl : null;
  const hidden = (sub: string) => (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="back" value={`${back}?s=${sub}#${sub}`} />
    </>
  );
  const rules = [...appr.rules, { id: "", docTypes: [] as string[], minSatang: 0, steps: [] as { roleKey?: string; userId?: string }[], allowSelf: false }];
  const dimRows = (list: { code: string; name: string; active?: boolean }[]) => [...list, { code: "", name: "", active: true }, { code: "", name: "", active: true }];

  return (
    <div className="flex max-w-[1200px] flex-col gap-4">
      <div className="sticky top-0 z-20 -mx-1 flex items-center justify-between gap-3 bg-[color:var(--color-surface)] px-1 py-2">
        <h1 className="text-2xl font-semibold">ตั้งค่า</h1>
      </div>
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <SettingsNav base={base} activeGroup="advanced" activeSub={sp.s ?? "fx"} />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {sp.msg && <div className="rounded border border-emerald-300 bg-emerald-50 p-2 text-sm" data-testid="adv-msg">{sp.msg}</div>}
          {sp.err && <div className="rounded border border-red-300 bg-red-50 p-2 text-sm" data-testid="adv-err">{sp.err}</div>}

          <Card id="fx" title="สกุลเงินต่างประเทศ">
            <p className="text-xs text-neutral-600">
              ใบกำกับภาษีที่ขายเป็นเงินตราต่างประเทศต้องแสดงมูลค่าและภาษีเป็นเงินบาท พร้อมอัตราและวันที่ของอัตรา · ใช้อัตราซื้อของธนาคารพาณิชย์ในแต่ละวัน หรืออัตราอ้างอิงประจำวันของธนาคารแห่งประเทศไทย และเมื่อเลือกแล้วต้องใช้วิธีนั้นตลอดไป (อ้างอิง: คำสั่งกรมสรรพากรที่ ป.132/2548 ข้อ 5) — แถวในตารางค่ากฎหมายอยู่ที่ <Link className="underline" href={`${base}/settings/tax`}>อัตราภาษีและกำหนดยื่น</Link>
            </p>
            <form action={A.saveFxSettingsAction} className="flex flex-wrap items-end gap-2" data-testid="adv-fx-form">
              {hidden("fx")}
              <label className="flex min-w-0 max-w-full flex-col text-xs">
                แหล่งอัตราที่ร้านใช้
                <select name="rateSource" defaultValue={fx.rateSource} className={input} data-testid="adv-fx-source">
                  <option value="BOT_REF">{FX_RATE_SOURCE_LABEL_TH.BOT_REF}</option>
                  <option value="BANK_BUY">{FX_RATE_SOURCE_LABEL_TH.BANK_BUY}</option>
                </select>
              </label>
              <label className="flex flex-col text-xs">
                ธนาคาร (เมื่อใช้อัตราซื้อของธนาคาร)
                <input name="bankName" defaultValue={fx.bankName} className={input} data-testid="adv-fx-bank" />
              </label>
              <button type="submit" className={btn} data-testid="adv-fx-save">บันทึก</button>
            </form>
            <p className="text-xs text-neutral-600">อัตรากรอกเองบนเอกสาร (ระบบยังไม่ดึงอัตราอัตโนมัติ) · ยอดค้างสกุลต่างประเทศ ณ สิ้นงวดดูที่ <Link className="underline" href={`${base}/reports/fx`}>รายงานสกุลเงินต่างประเทศ</Link></p>
          </Card>

          <Card id="templates" title="แม่แบบใบพิมพ์ · ตราประทับ · ลายเซ็น">
            <form action={A.savePrintTemplatesAction} className="flex flex-col gap-3" data-testid="adv-tpl-form">
              {hidden("templates")}
              <div className="flex flex-wrap gap-2">
                <label className="flex flex-col text-xs">
                  แม่แบบทั้งสมุด
                  <select name="template" defaultValue={ds.print.template} className={input} data-testid="adv-tpl-default">
                    {PRINT_TEMPLATES.map((t) => (
                      <option key={t} value={t}>{PRINT_TEMPLATE_LABEL[t]}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col text-xs">
                  ภาษาทั้งสมุด
                  <select name="language" defaultValue={ds.print.language} className={input} data-testid="adv-tpl-lang">
                    <option value="TH">ไทย</option>
                    <option value="EN">อังกฤษ</option>
                  </select>
                </label>
                <label className="flex flex-col text-xs">
                  ชื่อผู้ลงนาม (ใต้ลายเซ็น)
                  <input name="signerName" defaultValue={ds.print.signerName} className={input} data-testid="adv-tpl-signer" />
                </label>
                <label className="flex flex-col text-xs">
                  ตำแหน่ง
                  <input name="signerTitle" defaultValue={ds.print.signerTitle} className={input} data-testid="adv-tpl-signer-title" />
                </label>
              </div>
              <fieldset className="flex flex-wrap items-center gap-3 text-xs" data-testid="adv-tpl-fxref">
                <input type="hidden" name="fxrefForm" value="1" />
                <legend className="mb-1">เอกสารสกุลต่างประเทศ: พิมพ์ราคาต่อหน่วยสกุลนั้นเป็นคอลัมน์อ้างอิง (ยอดตามกฎหมายยังเป็นบาท)</legend>
                {PRINT_TEMPLATES.map((t) => (
                  <label key={t} className="flex items-center gap-1">
                    <input type="checkbox" name="fxref" value={t} defaultChecked={ds.print.fxRefByTemplate[t] !== false} data-testid={`adv-tpl-fxref-${t}`} />
                    {PRINT_TEMPLATE_LABEL[t]}
                  </label>
                ))}
              </fieldset>
              <div className="max-w-full overflow-x-auto"><table className="text-xs" data-testid="adv-tpl-bytype">
                <thead>
                  <tr className="text-left text-neutral-600">
                    <th className="pr-3">ชนิดเอกสาร</th>
                    <th className="pr-3">แม่แบบ</th>
                    <th>ภาษา</th>
                  </tr>
                </thead>
                <tbody>
                  {PRINT_TYPES.map((t) => (
                    <tr key={t}>
                      <td className="pr-3">{labelOf(t)}</td>
                      <td className="pr-3">
                        <select name={`tpl_${t}`} defaultValue={ds.print.byType[t]?.template ?? ""} className={input} data-testid={`adv-tpl-${t}`}>
                          <option value="">ตามทั้งสมุด</option>
                          {PRINT_TEMPLATES.map((x) => (
                            <option key={x} value={x}>{PRINT_TEMPLATE_LABEL[x]}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select name={`lang_${t}`} defaultValue={ds.print.byType[t]?.language ?? ""} className={input} data-testid={`adv-lang-${t}`}>
                          <option value="">ตามทั้งสมุด</option>
                          <option value="TH">ไทย</option>
                          <option value="EN">อังกฤษ</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <div><button type="submit" className={btn} data-testid="adv-tpl-save">บันทึกแม่แบบ</button></div>
              <p className="text-xs text-neutral-600">ใบกำกับภาษีพิมพ์เป็นภาษาไทยหรืออังกฤษได้ แต่จำนวนเงินเป็นบาทเสมอ · เปลี่ยนแม่แบบไม่เปลี่ยนเนื้อหาของใบที่ออกแล้ว (ผู้ขาย ข้อความท้ายใบ ตรา/ลายเซ็นตรึงไว้ตอนออก)</p>
            </form>
            <div className="grid gap-3 md:grid-cols-2">
              {([["stamp", "ตราประทับ", stampUrl], ["signature", "ลายเซ็น", signatureUrl]] as const).map(([kind, label, url]) => (
                <div key={kind} className="flex flex-col gap-2 rounded border p-2" data-testid={`adv-img-${kind}`}>
                  <div className="text-xs font-medium">{label}</div>
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={label} className="h-16 w-auto self-start object-contain" data-testid={`adv-img-${kind}-current`} />
                  ) : (
                    <div className="text-xs text-neutral-500">ยังไม่มีรูป</div>
                  )}
                  <form method="post" action={`${base}/settings/advanced/upload`} encType="multipart/form-data" className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="kind" value={kind} />
                    <input type="file" name="file" accept="image/png,image/jpeg" className="text-xs" data-testid={`adv-img-${kind}-file`} />
                    <button type="submit" className={btn} data-testid={`adv-img-${kind}-upload`}>อัปโหลด</button>
                  </form>
                  {url && (
                    <form method="post" action={`${base}/settings/advanced/upload`} encType="multipart/form-data">
                      <input type="hidden" name="kind" value={kind} />
                      <input type="hidden" name="remove" value="1" />
                      <button type="submit" className="text-xs underline" data-testid={`adv-img-${kind}-remove`}>ลบรูป</button>
                    </form>
                  )}
                </div>
              ))}
            </div>
            <PrintLivePreview docs={sample.map((d) => ({ id: d.id, label: `${labelOf(d.docType)} ${d.docNo ?? "(ร่าง)"}` }))} templates={PRINT_TEMPLATES.map((t) => ({ code: t, label: PRINT_TEMPLATE_LABEL[t] }))} docId={pvDocId} template={pvTpl} language={pvLang} />
            {preview && (
              <div className="overflow-x-auto rounded border bg-neutral-100 p-3" data-testid="t6-live-frame" data-template={pvTpl} data-lang={pvLang}>
                <div className="origin-top-left">
                  <PrintDocument view={preview.view} mark={{ state: "PREVIEW" }} />
                </div>
              </div>
            )}
          </Card>

          <Card id="approval" title="สายอนุมัติหลายขั้น (กติกาของร้าน)">
            <p className="text-xs text-neutral-600">ไม่ใช่ข้อกำหนดทางกฎหมาย — ร้านเลือกใช้เอง · เปิดแล้ว เอกสารที่ตรงกฎต้องผ่านผู้อนุมัติครบทุกขั้นก่อนออกเอกสาร/อนุมัติใบสั่งซื้อ · ยอดเข้าหลายกฎ = ใช้กฎที่วงเงินสูงสุด · เจ้าของร้านอนุมัติได้ทุกขั้น</p>
            <form action={A.saveApprovalAction} className="flex flex-col gap-2" data-testid="adv-appr-form">
              {hidden("approval")}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="enabled" value="1" defaultChecked={appr.enabled} data-testid="adv-appr-enabled" /> ใช้สายอนุมัติหลายขั้น
              </label>
              <div className="overflow-x-auto"><table className="text-xs" data-testid="adv-appr-rules">
                <thead>
                  <tr className="text-left text-neutral-600">
                    <th className="pr-2">รหัสกฎ</th>
                    <th className="pr-2">ชนิดเอกสาร (คั่นด้วย ,)</th>
                    <th className="pr-2">ยอดตั้งแต่ (บาท)</th>
                    <th className="pr-2">ผู้อนุมัติทีละขั้น (บทบาท คั่นด้วย &gt;)</th>
                    <th>ผู้สร้างอนุมัติเอง</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.map((r, i) => (
                    <tr key={i}>
                      <td className="pr-2"><input name="ruleId" defaultValue={r.id} className={`${input} w-20`} data-testid={`adv-appr-id-${i}`} /></td>
                      <td className="pr-2"><input name="ruleTypes" defaultValue={r.docTypes.join(", ")} className={`${input} w-44`} data-testid={`adv-appr-types-${i}`} /></td>
                      <td className="pr-2"><input name="ruleMin" defaultValue={r.id ? (r.minSatang / 100).toString() : ""} className={`${input} w-24`} data-testid={`adv-appr-min-${i}`} /></td>
                      <td className="pr-2"><input name="ruleSteps" defaultValue={r.steps.map((s) => (s.roleKey ? s.roleKey : `user:${s.userId}`)).join(" > ")} className={`${input} w-44`} data-testid={`adv-appr-steps-${i}`} /></td>
                      <td>{r.id ? <input type="checkbox" name="ruleSelf" value={r.id} defaultChecked={r.allowSelf} /> : <span className="text-neutral-400">—</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
              <p className="text-xs text-neutral-600">บทบาทที่มี: {perms.roles.map((r) => `${r.key} (${r.name})`).join(" · ")} · ชนิดเอกสาร เช่น PURCHASE_ORDER, EXPENSE, QUOTATION · แถวว่างล่างสุด = เพิ่มกฎ · ล้างรหัสกฎ = ลบกฎ</p>
              <div><button type="submit" className={btn} data-testid="adv-appr-save">บันทึกสายอนุมัติ</button></div>
            </form>
          </Card>

          <Card id="dimensions" title="โครงการ / ศูนย์ต้นทุน">
            <form action={A.saveDimensionsAction} className="grid gap-4 overflow-x-auto 2xl:grid-cols-2" data-testid="adv-dims-form">
              {hidden("dimensions")}
              {([["p", "โครงการ", dims.projects], ["c", "ศูนย์ต้นทุน", dims.costCentres]] as const).map(([p, label, list]) => (
                <table key={p} className="text-xs" data-testid={`adv-dims-${p}`}>
                  <thead>
                    <tr className="text-left text-neutral-600">
                      <th className="pr-2">รหัส{label}</th>
                      <th className="pr-2">ชื่อ</th>
                      <th className="whitespace-nowrap">ปิดใช้</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dimRows(list).map((r, i) => (
                      <tr key={i}>
                        <td className="pr-2"><input name={`${p}Code`} defaultValue={r.code} className={`${input} w-36`} data-testid={`adv-dims-${p}-code-${i}`} /></td>
                        <td className="pr-2"><input name={`${p}Name`} defaultValue={r.name} className={`${input} w-36`} data-testid={`adv-dims-${p}-name-${i}`} /></td>
                        <td>{r.code ? <input type="checkbox" name={`${p}Off`} value={r.code} defaultChecked={r.active === false} /> : null}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}
              <div className="2xl:col-span-2 flex items-center gap-3">
                <button type="submit" className={btn} data-testid="adv-dims-save">บันทึก</button>
                <Link className="text-xs underline" href={`${base}/reports/dimensions`}>กำไรขาดทุนแยกโครงการ/ศูนย์ต้นทุน ›</Link>
              </div>
            </form>
          </Card>

          <Card id="gr" title="การรับสินค้า (ใบรับสินค้า · จับคู่ 3 ทาง)">
            <p className="text-xs text-neutral-600">ใบรับสินค้าไม่ใช่เอกสารภาษี — ภาษีซื้อใช้ได้จากใบกำกับภาษีของผู้ขาย · ค่าเผื่อด้านล่างใช้ตัดสินว่าจะเตือนเมื่อรับเกินหรือราคาในใบแจ้งหนี้ต่างจากใบสั่งซื้อ (เตือนเท่านั้น ไม่บล็อก)</p>
            <form action={A.saveGrSettingsAction} className="flex flex-wrap items-end gap-2" data-testid="adv-gr-form">
              <input type="hidden" name="systemId" value={systemId} />
              <label className="flex flex-col text-xs">
                รับเกินได้ (%) โดยไม่เตือน
                <input name="over" type="number" min={0} max={100} defaultValue={gr.overTolerancePct} className={`${input} w-24`} data-testid="adv-gr-over" />
              </label>
              <label className="flex flex-col text-xs">
                ราคาต่างได้ (%) โดยไม่เตือน
                <input name="price" type="number" min={0} max={100} defaultValue={gr.priceTolerancePct} className={`${input} w-24`} data-testid="adv-gr-price" />
              </label>
              <button type="submit" className={btn} data-testid="adv-gr-save">บันทึก</button>
              <Link className="text-xs underline" href={`${base}/goods-receipt`}>ใบรับสินค้าทั้งหมด ›</Link>
            </form>
          </Card>

          <Card id="send" title="ส่งเอกสาร · เตือนชำระ">
            {/* ACC T6.1 (เลน 2) ▸ ช่องทาง · เตือนอัตโนมัติ (ค่าเริ่มปิด) · แม่แบบข้อความ ◂ */}
            <ul className="text-xs" data-testid="adv-send-channels">
              <li data-testid="adv-send-mail">
                อีเมล: {!mailT.available ? NO_MAIL_CHANNEL_TH : mailT.name === "CAPTURE" ? "โหมดทดสอบ — ระบบเก็บข้อความไว้ในบันทึกการส่ง ไม่ส่งออกจริง" : "พร้อมส่ง"}
              </li>
              <li data-testid="adv-send-line">
                LINE: {lineT.name === "CAPTURE" ? "โหมดทดสอบ — ไม่ส่งออกจริง" : "ส่งผ่าน LINE OA ที่ร้านเชื่อมในระบบแชท (ลูกค้าต้องผูกไลน์ไว้แล้ว)"}
              </li>
            </ul>
            <form action={B.saveSendSettingsAction} className="flex flex-col gap-3" data-testid="adv-send-form">
              {hidden("send")}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="enabled" value="1" defaultChecked={rem.enabled} data-testid="adv-send-enabled" /> เตือนชำระลูกค้าอัตโนมัติ
              </label>
              <div className="flex flex-wrap gap-2">
                <label className="flex flex-col text-xs">
                  วันที่เตือน (เทียบวันครบกำหนด · ติดลบ = ก่อน)
                  <input name="offsets" defaultValue={rem.offsets.join(", ")} className={input} data-testid="adv-send-offsets" />
                </label>
                <label className="flex flex-col text-xs">
                  เตือนอัตโนมัติไม่เกิน (ครั้ง/เอกสาร)
                  <input name="maxCount" type="number" min={1} max={10} defaultValue={rem.maxCount} className={`${input} w-24`} data-testid="adv-send-max" />
                </label>
                <label className="flex flex-col text-xs">
                  ห้ามส่งตั้งแต่
                  <input name="quietStart" type="time" defaultValue={rem.quietStart} className={input} data-testid="adv-send-quiet-start" />
                </label>
                <label className="flex flex-col text-xs">
                  ถึง
                  <input name="quietEnd" type="time" defaultValue={rem.quietEnd} className={input} data-testid="adv-send-quiet-end" />
                </label>
                <label className="flex flex-col text-xs">
                  ช่องทาง
                  <select name="channel" defaultValue={rem.channel} className={input} data-testid="adv-send-channel">
                    <option value="EMAIL">อีเมล</option>
                    <option value="LINE">LINE</option>
                    <option value="EMAIL_LINE">อีเมล และ LINE (ไม่มีไลน์ = อีเมล)</option>
                  </select>
                </label>
              </div>
              <p className="text-xs text-neutral-600">หยุดเตือนเองเมื่อชำระครบ ตัดหนี้สูญ ลูกค้าโต้แย้งยอด (ทำเครื่องหมายที่หน้าเอกสาร) หรือลูกค้าขอไม่รับ · การกดส่งเองไม่นับรวมจำนวนครั้ง</p>
              <details className="text-xs" data-testid="adv-send-templates">
                <summary className="cursor-pointer">แม่แบบข้อความ (ตัวแปร: {"{customer} {docType} {docNo} {amount} {remain} {dueDate} {link} {shop}"})</summary>
                <div className="mt-2 grid gap-3 md:grid-cols-2">
                  {tpls.map((t) => (
                    <fieldset key={`${t.purpose}_${t.language}`} className="flex flex-col gap-1 rounded border p-2">
                      <legend>{t.purpose === "REMINDER" ? "เตือนชำระ" : "ส่งเอกสาร"} · {t.language === "EN" ? "อังกฤษ" : "ไทย"}</legend>
                      <input name={`tpl_${t.purpose}_${t.language}_subject`} defaultValue={t.subject} className={input} data-testid={`adv-send-tpl-${t.purpose}-${t.language}-subject`} />
                      <textarea name={`tpl_${t.purpose}_${t.language}_body`} defaultValue={t.body} rows={6} className={input} data-testid={`adv-send-tpl-${t.purpose}-${t.language}-body`} />
                    </fieldset>
                  ))}
                </div>
              </details>
              <div>
                <button type="submit" className={btn} data-testid="adv-send-save">บันทึก</button>
              </div>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
