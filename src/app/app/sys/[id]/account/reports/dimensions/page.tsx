import { MoneyText } from "@/components/ui/MoneyText";
import { profitLossByDimension, type PLCore } from "@/lib/modules/account/reports";
import { loadDimensions } from "@/lib/modules/account/dimensions";
import { loadReport, ReportHeader, TableWrap } from "../_shared";
import ReportToolbar from "../ReportToolbar";

// ACC T6.7 (เลน 2) — งบกำไรขาดทุนแยกคอลัมน์ตามโครงการ / ศูนย์ต้นทุน (มิติที่ติดบรรทัดสมุดรายวันตอนลงบัญชี) · คอลัมน์ "ไม่ระบุ" + รวม = งบทั้งสมุด
const KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const thisMonth = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);

export default async function PlByDimensionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string; to?: string; dim?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { tenantId, systemId } = await loadReport(id);
  const base = `/app/sys/${id}/account`;
  const to = sp.to && KEY.test(sp.to) ? sp.to : thisMonth();
  const from = sp.from && KEY.test(sp.from) && sp.from <= to ? sp.from : `${to.slice(0, 4)}-01`;
  const dimension = sp.dim === "costCentre" ? "costCentre" : "project";
  const [r, dims] = await Promise.all([profitLossByDimension({ tenantId, systemId }, from, to, dimension), loadDimensions({ tenantId, systemId })]);
  const names = new Map((dimension === "project" ? dims.projects : dims.costCentres).map((d) => [d.code, d.name]));
  const colName = (c: string | null) => (c === null ? "ไม่ระบุ" : `${c}${names.get(c) ? ` · ${names.get(c)}` : ""}`);
  const rowsOf = (pick: (c: PLCore) => { rows: { code: string; name: string; amount: number }[] }) => {
    const m = new Map<string, string>();
    for (const c of [...r.columns.map((x) => x.core), r.total]) for (const row of pick(c).rows) m.set(row.code, row.name);
    return [...m.entries()].sort(([a], [b]) => a.localeCompare(b));
  };
  const amt = (c: PLCore, pick: (c: PLCore) => { rows: { code: string; amount: number }[] }, code: string) => pick(c).rows.find((x) => x.code === code)?.amount ?? 0;
  const sections: [string, (c: PLCore) => { rows: { code: string; name: string; amount: number }[]; total: number }][] = [["รายได้", (c) => c.income], ["ต้นทุนขาย", (c) => c.cogs], ["ค่าใช้จ่าย", (c) => c.expense]];
  const csv = { headers: ["บัญชี", ...r.columns.map((c) => colName(c.code)), "รวม"], rows: sections.flatMap(([, pick]) => rowsOf(pick).map(([code, name]) => [`${code} ${name}`, ...r.columns.map((c) => (amt(c.core, pick, code) / 100).toFixed(2)), (amt(r.total, pick, code) / 100).toFixed(2)])).concat([["กำไร(ขาดทุน)สุทธิ", ...r.columns.map((c) => (c.core.netProfit / 100).toFixed(2)), (r.total.netProfit / 100).toFixed(2)]]) };
  return (
    <div className="flex max-w-6xl flex-col gap-5" data-testid="pl-dim-page">
      <ReportHeader base={base} title={dimension === "project" ? "กำไรขาดทุนแยกโครงการ" : "กำไรขาดทุนแยกศูนย์ต้นทุน"} subtitle={`${from} ถึง ${to} · จากบรรทัดสมุดรายวันที่ติดมิติตอนลงบัญชี`} />
      <ReportToolbar filename={`กำไรขาดทุนแยก${dimension === "project" ? "โครงการ" : "ศูนย์ต้นทุน"}-${from}-${to}`} csv={csv} mode="none" showCompare={false} />
      <form method="get" className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="flex flex-col gap-1 text-xs">ตั้งแต่เดือน<input name="from" type="month" defaultValue={from} className="rounded border px-2 py-1" data-testid="pl-dim-from" /></label>
        <label className="flex flex-col gap-1 text-xs">ถึงเดือน<input name="to" type="month" defaultValue={to} className="rounded border px-2 py-1" data-testid="pl-dim-to" /></label>
        <label className="flex flex-col gap-1 text-xs">
          แยกตาม
          <select name="dim" defaultValue={dimension} className="rounded border px-2 py-1" data-testid="pl-dim-kind">
            <option value="project">โครงการ</option>
            <option value="costCentre">ศูนย์ต้นทุน</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary btn-sm h-9" data-testid="pl-dim-apply">แสดง</button>
      </form>
      <TableWrap>
        <thead>
          <tr className="text-left text-[color:var(--color-muted)]">
            <th className="px-3 py-2">บัญชี</th>
            {r.columns.map((c) => <th key={c.code ?? "_"} className="px-3 py-2 text-right" data-testid="pl-dim-col">{colName(c.code)}</th>)}
            <th className="px-3 py-2 text-right">รวมทั้งสมุด</th>
          </tr>
        </thead>
        <tbody>
          {sections.map(([title, pick]) => (
            <SectionRows key={title} title={title} rows={rowsOf(pick)} cols={r.columns.map((c) => c.core)} total={r.total} pick={pick} amt={amt} />
          ))}
          <tr className="border-t-2 font-semibold" data-testid="pl-dim-net">
            <td className="px-3 py-1.5">กำไร (ขาดทุน) สุทธิ</td>
            {r.columns.map((c) => <td key={c.code ?? "_"} className="px-3 py-1.5 text-right tabular-nums"><MoneyText satang={c.core.netProfit} decimals /></td>)}
            <td className="px-3 py-1.5 text-right tabular-nums"><MoneyText satang={r.total.netProfit} decimals /></td>
          </tr>
        </tbody>
      </TableWrap>
      {r.columns.length === 0 && <p className="text-sm text-[color:var(--color-muted)]">ยังไม่มีรายการในช่วงนี้</p>}
    </div>
  );
}

function SectionRows({ title, rows, cols, total, pick, amt }: { title: string; rows: [string, string][]; cols: PLCore[]; total: PLCore; pick: (c: PLCore) => { rows: { code: string; name: string; amount: number }[]; total: number }; amt: (c: PLCore, p: (c: PLCore) => { rows: { code: string; amount: number }[] }, code: string) => number }) {
  if (!rows.length) return null;
  return (
    <>
      <tr className="border-t bg-[color:var(--color-surface-2,#f5f5f5)]"><td className="px-3 py-1.5 font-medium" colSpan={cols.length + 2}>{title}</td></tr>
      {rows.map(([code, name]) => (
        <tr key={code} className="border-t">
          <td className="px-3 py-1">{code} {name}</td>
          {cols.map((c, i) => <td key={i} className="px-3 py-1 text-right tabular-nums"><MoneyText satang={amt(c, pick, code)} decimals /></td>)}
          <td className="px-3 py-1 text-right tabular-nums"><MoneyText satang={amt(total, pick, code)} decimals /></td>
        </tr>
      ))}
      <tr className="border-t font-medium">
        <td className="px-3 py-1">รวม{title}</td>
        {cols.map((c, i) => <td key={i} className="px-3 py-1 text-right tabular-nums"><MoneyText satang={pick(c).total} decimals /></td>)}
        <td className="px-3 py-1 text-right tabular-nums"><MoneyText satang={pick(total).total} decimals /></td>
      </tr>
    </>
  );
}
