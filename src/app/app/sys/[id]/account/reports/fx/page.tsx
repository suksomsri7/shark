import { MoneyText } from "@/components/ui/MoneyText";
import { DateInput } from "@/components/account-v2/DateInput";
import { LegalWarnings } from "@/components/account-v2/LegalWarnings";
import { fxOpenItems } from "@/lib/modules/account/fx";
import { fcText } from "@/lib/modules/account/fx-shared";
import { postFxRevaluationAction } from "@/lib/modules/account/t6-actions";
import { loadReport, ReportHeader, TableWrap } from "../_shared";
import ReportToolbar from "../ReportToolbar";

// ACC T6.5 (เลน 2) — ยอดค้างสกุลต่างประเทศ ณ วันสิ้นงวด (NPAEs 21.8) · ผลต่างจากอัตราปิดที่กรอก · ปุ่มบันทึกรายการปรับปรุง (ไม่ลงอัตโนมัติ)
const YMD = /^\d{4}-\d{2}-\d{2}$/;
const lastDayPrevMonth = () => {
  const d = new Date(Date.now() + 7 * 3600_000);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)).toISOString().slice(0, 10);
};

export default async function FxOpenItemsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { tenantId, systemId } = await loadReport(id);
  const base = `/app/sys/${id}/account`;
  const asOf = sp.asOf && YMD.test(sp.asOf) ? sp.asOf : lastDayPrevMonth();
  const rates: Record<string, string> = {};
  for (const [k, v] of Object.entries(sp)) if (k.startsWith("rate_") && v && /^\d{1,9}(\.\d{1,6})?$/.test(v)) rates[k.slice(5).toUpperCase()] = v;
  const r = await fxOpenItems({ tenantId, systemId }, asOf, rates);
  const currencies = [...new Set(r.items.map((i) => i.currency))].sort();
  const csv = { headers: ["เอกสาร", "คู่ค้า", "ฝั่ง", "สกุล", "คงค้าง (สกุลเอกสาร)", "อัตราในบัญชี", "ยอดบาทในบัญชี", "อัตราปิด", "บาท ณ อัตราปิด", "ผลต่าง (บาท)"], rows: r.items.map((i) => [i.docNo ?? "", i.contactName ?? "", i.side === "AR" ? "ลูกหนี้" : "เจ้าหนี้", i.currency, (i.fcOutstanding / 100).toFixed(2), i.bookRate, (i.bahtCarrying / 100).toFixed(2), i.closingRate ?? "", i.bahtAtClosing === null ? "" : (i.bahtAtClosing / 100).toFixed(2), i.diff === null ? "" : (i.diff / 100).toFixed(2)]) };
  return (
    <div className="flex max-w-6xl flex-col gap-5" data-testid="fx-open-page">
      <ReportHeader base={base} title="ยอดค้างสกุลเงินต่างประเทศ ณ วันสิ้นงวด" subtitle={`ณ ${asOf} · ลูกหนี้/เจ้าหนี้ที่เป็นเงินตราต่างประเทศ · ผลต่างจากอัตราปิด`} />
      <ReportToolbar filename={`สกุลต่างประเทศ-${asOf}`} csv={csv} mode="none" showCompare={false} />
      <form method="get" className="flex flex-wrap items-end gap-3 print:hidden" data-testid="fx-open-form">
        <label className="flex flex-col gap-1 text-xs">ณ วันที่<DateInput name="asOf" defaultValue={asOf} testId="fx-asof" /></label>
        {currencies.map((c) => (
          <label key={c} className="flex flex-col gap-1 text-xs">
            อัตราปิด {c}
            <input name={`rate_${c}`} defaultValue={rates[c] ?? ""} inputMode="decimal" className="w-28 rounded border px-2 py-1" data-testid={`fx-rate-${c}`} />
          </label>
        ))}
        <button type="submit" className="btn btn-primary btn-sm h-9" data-testid="fx-apply">คำนวณ</button>
      </form>
      {sp.msg && <div className="rounded border border-emerald-300 bg-emerald-50 p-2 text-sm" data-testid="fx-msg">{sp.msg}</div>}
      {sp.err && <div className="rounded border border-red-300 bg-red-50 p-2 text-sm" data-testid="fx-err">{sp.err}</div>}
      {r.warnings.length > 0 && <LegalWarnings warnings={r.warnings} compact collapsible testId="fx-warnings" />}
      <TableWrap>
        <thead>
          <tr className="text-left text-[color:var(--color-muted)]">
            <th className="px-3 py-2">เอกสาร</th>
            <th className="px-3 py-2">คู่ค้า</th>
            <th className="px-3 py-2">ฝั่ง</th>
            <th className="px-3 py-2 text-right">คงค้าง</th>
            <th className="px-3 py-2 text-right">อัตราในบัญชี</th>
            <th className="px-3 py-2 text-right">บาทในบัญชี</th>
            <th className="px-3 py-2 text-right">อัตราปิด</th>
            <th className="px-3 py-2 text-right">บาท ณ อัตราปิด</th>
            <th className="px-3 py-2 text-right">ผลต่าง</th>
          </tr>
        </thead>
        <tbody>
          {r.items.length === 0 ? (
            <tr className="border-t"><td colSpan={9} className="px-3 py-4 text-center text-[color:var(--color-muted)]">ไม่มียอดค้างสกุลต่างประเทศ ณ วันนี้</td></tr>
          ) : (
            r.items.map((i) => (
              <tr key={i.documentId} className="border-t" data-testid="fx-row">
                <td className="px-3 py-1.5">{i.docNo}</td>
                <td className="px-3 py-1.5">{i.contactName}</td>
                <td className="px-3 py-1.5">{i.side === "AR" ? "ลูกหนี้" : "เจ้าหนี้"}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{fcText(i.fcOutstanding, i.currency)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{i.bookRate}</td>
                <td className="px-3 py-1.5 text-right tabular-nums"><MoneyText satang={i.bahtCarrying} decimals /></td>
                <td className="px-3 py-1.5 text-right tabular-nums">{i.closingRate ?? "—"}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{i.bahtAtClosing === null ? "—" : <MoneyText satang={i.bahtAtClosing} decimals />}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{i.diff === null ? "—" : <MoneyText satang={i.diff} decimals />}</td>
              </tr>
            ))
          )}
          <tr className="border-t font-semibold" data-testid="fx-total"><td className="px-3 py-1.5" colSpan={8}>ผลต่างรวม (บวก = กำไร)</td><td className="px-3 py-1.5 text-right tabular-nums"><MoneyText satang={r.totalDiff} decimals /></td></tr>
        </tbody>
      </TableWrap>
      {r.items.some((i) => i.diff) && (
        <form action={postFxRevaluationAction} className="flex flex-wrap items-center gap-2 print:hidden" data-testid="fx-post-form">
          <input type="hidden" name="systemId" value={systemId} />
          <input type="hidden" name="back" value={`${base}/reports/fx?asOf=${asOf}${Object.entries(rates).map(([c, v]) => `&rate_${c}=${v}`).join("")}`} />
          <input type="hidden" name="asOf" value={asOf} />
          {Object.entries(rates).map(([c, v]) => <input key={c} type="hidden" name={`rate_${c}`} value={v} />)}
          <button type="submit" className="btn btn-sm" data-testid="fx-post">บันทึกรายการปรับปรุงผลต่าง ณ {asOf}</button>
          <span className="text-xs text-[color:var(--color-muted)]">1 รายการต่อวันที่ · ร้านกลับรายการต้นงวดถัดไปเองถ้าต้องการ</span>
        </form>
      )}
    </div>
  );
}
