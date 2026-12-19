import { DateInput } from "@/components/account-v2/DateInput";
// ACC T6.9 (เลน 2 · T6b) — ตลาดออนไลน์ (Shopee / Lazada / TikTok Shop): นำเข้าไฟล์รายงานยอดโอน → ร่าง → ลงบัญชี · ยกเลิก = กลับรายการ
import Link from "next/link";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { listImports, loadMapping, PLATFORMS, PLATFORM_LABEL, marketplaceWarnings, type MktTotals, type Platform } from "@/lib/modules/account/marketplace";
import { listPaymentChannels } from "@/lib/modules/account/payment";
import { MarketplaceImportPanel } from "@/components/account-v2/MarketplaceImportPanel";
import * as B from "@/lib/modules/account/t6b-actions";

export const dynamic = "force-dynamic";
const baht = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymd = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) : "—");
const input = "max-w-full rounded border px-2 py-1 text-sm";
const btn = "rounded border px-3 py-1 text-sm font-medium";
const STATUS_TH: Record<string, string> = { DRAFT: "ร่าง", POSTED: "ลงบัญชีแล้ว", VOIDED: "ยกเลิกแล้ว" };
const FEE_TH: Record<string, string> = { RECEIVED: "ได้รับใบกำกับแล้ว", PENDING: "ยังไม่ได้รับใบกำกับ", NONE: "ไม่มีใบกำกับ" };

export default async function MarketplacePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { tenantId, systemId } = await requireAccountPage(id, "account.import");
  const ctx = { tenantId, systemId };
  const base = `/app/sys/${id}/account`;
  const back = `${base}/finance/marketplace`;
  const [imports, channels, ...maps] = await Promise.all([listImports(ctx), listPaymentChannels(tenantId, systemId), ...PLATFORMS.map((p) => loadMapping(ctx, p))]);
  const saved = Object.fromEntries(PLATFORMS.map((p, i) => [p, maps[i] ?? null]));
  const banks = channels.filter((c) => c.type !== "CASH").map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="flex max-w-5xl flex-col gap-4" data-testid="marketplace-page">
      <h1 className="text-2xl font-semibold">ขายผ่านตลาดออนไลน์</h1>
      <p className="text-sm text-neutral-600">นำเข้าไฟล์รายงานยอดโอนที่ดาวน์โหลดจาก Shopee / Lazada / TikTok Shop → ระบบทำร่างรายการบัญชี (ยอดขายเต็ม · ค่าธรรมเนียม · เงินโอนเข้าบัญชี) ผ่านบัญชีพักของแต่ละแพลตฟอร์ม → ตรวจแล้วกดลงบัญชี</p>
      {sp.msg && <p className="rounded border px-3 py-2 text-sm" role="status" data-testid="mkt-page-msg">{sp.msg}</p>}
      {sp.err && <p className="rounded border border-[color:var(--color-danger)] px-3 py-2 text-sm" role="alert" data-testid="mkt-page-err">{sp.err}</p>}
      <MarketplaceImportPanel systemId={systemId} saved={saved} banks={banks} />
      <section className="card flex flex-col gap-2 p-4" data-testid="mkt-imports">
        <h2 className="text-base font-semibold">การนำเข้า</h2>
        {imports.length === 0 ? (
          <p className="text-sm text-neutral-600" data-testid="mkt-imports-empty">ยังไม่มีการนำเข้า</p>
        ) : (
          <ul className="flex flex-col text-sm">
            {imports.map((im) => {
              const t = im.totals as unknown as MktTotals;
              const ws = im.status === "DRAFT" ? marketplaceWarnings(im.platform as Platform, t, im.feeTaxInvoice).filter((w) => w.ack) : [];
              const entryId = Array.isArray(im.entryIds) ? String(im.entryIds[0] ?? "") : "";
              return (
                <li key={im.id} className="flex flex-col gap-2 border-b py-3 last:border-0" data-testid={`mkt-import-${im.id}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <b>{PLATFORM_LABEL[im.platform as Platform] ?? im.platform}</b>
                    <span>{im.fileName}</span>
                    <span className="rounded border px-1 text-xs">{STATUS_TH[im.status] ?? im.status}</span>
                    <span className="text-xs text-neutral-600">{im.rowCount} คำสั่งซื้อ · ซ้ำที่ข้าม {im.dupCount} · นำเข้า {ymd(im.createdAt)}{im.postDate ? ` · ลงบัญชีวันที่ ${ymd(im.postDate)}` : ""}</span>
                    {entryId && <Link className="text-xs underline" href={`${base}/journal/${entryId}`}>ดูใบสำคัญ</Link>}
                  </div>
                  <div className="text-xs tabular-nums">ยอดขาย {baht(t.saleNet)} (ภาษีขาย {baht(t.outputVat)}) · ค่าธรรมเนียม {baht(t.fees)} · ค่าขนส่ง {baht(t.shipping)} · ยอดโอน {baht(t.payout)} · ผลต่าง {baht(t.difference)} · {FEE_TH[im.feeTaxInvoice] ?? im.feeTaxInvoice}</div>
                  {im.status === "DRAFT" && (
                    <div className="flex flex-wrap items-end gap-2">
                      <form action={B.setMarketplaceFeeInvoiceAction} className="flex items-end gap-1">
                        <input type="hidden" name="systemId" value={systemId} />
                        <input type="hidden" name="back" value={back} />
                        <input type="hidden" name="id" value={im.id} />
                        <select name="status" defaultValue={im.feeTaxInvoice} className={input} data-testid={`mkt-fee-${im.id}`}>
                          <option value="PENDING">ยังไม่ได้รับใบกำกับ</option>
                          <option value="RECEIVED">ได้รับใบกำกับแล้ว</option>
                          <option value="NONE">ไม่มีใบกำกับ</option>
                        </select>
                        <button type="submit" className={btn}>บันทึก</button>
                      </form>
                      <form action={B.postMarketplaceAction} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="systemId" value={systemId} />
                        <input type="hidden" name="back" value={back} />
                        <input type="hidden" name="id" value={im.id} />
                        <label className="flex flex-col text-xs">วันที่ลงบัญชี<DateInput name="date" testId="marketplace-post-date" /></label>
                        {ws.map((w) => (
                          <label key={w.code} className="flex items-center gap-1 text-xs">
                            <input type="checkbox" name="ack" value={w.code} /> {w.messageTh}
                          </label>
                        ))}
                        <button type="submit" className={btn} data-testid={`mkt-post-${im.id}`}>ลงบัญชี</button>
                      </form>
                    </div>
                  )}
                  {im.status !== "VOIDED" && (
                    <form action={B.voidMarketplaceAction} className="flex items-end gap-2">
                      <input type="hidden" name="systemId" value={systemId} />
                      <input type="hidden" name="back" value={back} />
                      <input type="hidden" name="id" value={im.id} />
                      <input name="reason" placeholder="เหตุผลที่ยกเลิก" className={input} data-testid={`mkt-void-reason-${im.id}`} />
                      <button type="submit" className={btn} data-testid={`mkt-void-${im.id}`}>{im.status === "POSTED" ? "ยกเลิก (กลับรายการ)" : "ทิ้งร่าง"}</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
