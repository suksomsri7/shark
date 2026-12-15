import { MonthInput } from "@/components/account-v2/MonthInput";
import Link from "next/link";
import { MoneyText } from "@/components/ui/MoneyText";
import { CsvSheetButtons, type CsvSheet } from "@/components/account-v2/TextDownloads";
import { LEGAL_WARNINGS, legalWarningRefTh } from "@/lib/core/settings/legal/warnings";
import { dbdExport, dbdExportSheets } from "@/lib/modules/account/dbd-export";
import { DBD_FORM_LABEL_TH, dbdLines, lineKey, type DbdForm, type DbdOutLine } from "@/lib/modules/account/dbd-export-shared";
import { addDbdMapRowAction, removeDbdMapRowAction } from "@/lib/modules/account/t6c-actions";
import { loadReportWithPolicy, fiscalDefaultRange, ReportHeader, TableWrap } from "../_shared";

// ACC T6.13 — ส่งออกงบตามผังสำหรับกรอก DBD e-Filing (แทนการ์ด "ยื่นงบ DBD e-Filing · เร็ว ๆ นี้") · design note ledger/wo-notes/T6.13.md
//   ผัง = รายการย่อตามประกาศกรมพัฒนาธุรกิจการค้า พ.ศ. 2566 (แบบ 1 / แบบ 2) · ไม่ใช่ไฟล์ยื่น · ไม่ใช่ XBRL
export const dynamic = "force-dynamic";
const KEY = /^\d{4}-(0[1-9]|1[0-2])$/;
const inputCls = "input text-sm";

function Lines({ lines, prior, testId }: { lines: DbdOutLine[]; prior: boolean; testId: string }) {
  return (
    <TableWrap>
      <thead>
        <tr className="text-left text-[color:var(--color-muted)]">
          <th className="px-3 py-2">บรรทัด</th>
          <th className="px-3 py-2">รายการ</th>
          <th className="px-3 py-2 text-right">งวดนี้</th>
          {prior && <th className="px-3 py-2 text-right">งวดก่อน</th>}
          <th className="px-3 py-2">บัญชีที่รวมอยู่</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => {
          const zero = l.kind === "item" && l.current === 0 && (l.prior ?? 0) === 0;
          return (
            <tr key={l.key} className={`border-t ${l.kind === "total" ? "font-semibold" : ""} ${zero ? "text-[color:var(--color-muted)]" : ""}`} data-testid={`${testId}-${l.key}`}>
              <td className="px-3 py-1.5 font-mono text-xs">{l.kind === "item" ? l.no : ""}</td>
              <td className="px-3 py-1.5" style={{ paddingLeft: `${0.75 + l.level * 1}rem` }}>{l.nameTh}</td>
              <td className="px-3 py-1.5 text-right tabular-nums" data-testid={`${testId}-${l.key}-cur`}><MoneyText satang={l.current} decimals /></td>
              {prior && <td className="px-3 py-1.5 text-right tabular-nums"><MoneyText satang={l.prior ?? 0} decimals /></td>}
              <td className="px-3 py-1.5 font-mono text-xs">{l.accounts.join(" ")}</td>
            </tr>
          );
        })}
      </tbody>
    </TableWrap>
  );
}

export default async function DbdExportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ asOf?: string; to?: string; form?: string; cmp?: string; msg?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { tenantId, systemId, policy } = await loadReportWithPolicy(id);
  const base = `/app/sys/${id}/account`;
  const pick = sp.asOf || sp.to;
  const asOf = pick && KEY.test(pick) ? pick : fiscalDefaultRange(policy).to;
  const reqForm: DbdForm | null = sp.form === "1" || sp.form === "2" ? sp.form : null;
  const compare = sp.cmp !== "0";
  const r = await dbdExport({ tenantId, systemId }, asOf, { form: reqForm, compare });
  const sheets: CsvSheet[] = dbdExportSheets(r).map((s) => ({ ...s, title: s.titleTh, filename: `DBD-ผังงบ-แบบ${r.form}-${s.id}-${asOf}.csv` }));
  const qs = (o: Record<string, string | null>) => {
    const p = new URLSearchParams({ asOf, ...(reqForm ? { form: reqForm } : {}), ...(compare ? {} : { cmp: "0" }) });
    for (const [k, v] of Object.entries(o)) v === null ? p.delete(k) : p.set(k, v);
    return `${base}/reports/dbd?${p.toString()}`;
  };
  const back = qs({});
  const failed = r.checks.filter((c) => !c.ok);
  const allLines = [...dbdLines(r.form).bs, ...dbdLines(r.form).pl].filter((l) => l.kind === "item");
  return (
    <div className="flex max-w-5xl flex-col gap-4" data-testid="dbd-page">
      <ReportHeader draft base={base} title="ส่งออกงบตามผังสำหรับกรอก DBD e-Filing" subtitle={`${r.formLabelTh} · งบฐานะ ณ สิ้นเดือน ${asOf} · กำไรขาดทุน ${r.currentLabel}${r.priorLabel ? ` · เทียบ ${r.priorLabel}` : ""}`} />
      <div className="rounded-lg border-2 px-3 py-2 text-sm" style={{ borderColor: "var(--color-ink)" }} data-testid="dbd-not-filing">
        <b>{r.titleTh}</b>
        <p className="mt-1 text-xs">ผัง: {r.sourceTh}</p>
      </div>
      {sp.msg && <p className="rounded border px-3 py-2 text-sm" role="status" data-testid="dbd-msg">{sp.msg}</p>}
      {sp.err && <p className="rounded border border-[color:var(--color-danger)] px-3 py-2 text-sm" role="alert" data-testid="dbd-err">{sp.err}</p>}
      <ul className="flex flex-col gap-1 text-xs" data-testid="dbd-warnings">
        {r.warnings.map((w) => (
          <li key={w.code} className="rounded border px-3 py-1.5" data-testid={`dbd-warning-${w.code}`}>
            <b>{LEGAL_WARNINGS[w.code].titleTh}</b> — {w.messageTh}{legalWarningRefTh(w) ? ` (${legalWarningRefTh(w)})` : ""}
          </li>
        ))}
      </ul>

      <form method="get" className="flex flex-wrap items-end gap-2 print:hidden" data-testid="dbd-filter">
        <label className="flex flex-col text-xs">สิ้นเดือน<MonthInput name="asOf" defaultValue={asOf} testId="dbd-asof" /></label>
        <label className="flex flex-col text-xs">แบบ
          <select name="form" defaultValue={reqForm ?? ""} className={inputCls} data-testid="dbd-form">
            <option value="">ตามประเภทผู้ประกอบการ ({DBD_FORM_LABEL_TH[r.formChosen === "ENTITY" ? r.form : "2"]})</option>
            <option value="2">{DBD_FORM_LABEL_TH["2"]}</option>
            <option value="1">{DBD_FORM_LABEL_TH["1"]}</option>
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="cmp" value="0" defaultChecked={!compare} data-testid="dbd-nocmp" /> ไม่แสดงงวดก่อน</label>
        <button type="submit" className="btn btn-primary btn-sm h-9" data-testid="dbd-apply">แสดง</button>
      </form>

      <CsvSheetButtons sheets={sheets} testId="dbd-dl" />

      <section className="flex flex-col gap-2" data-testid="dbd-checks">
        <h2 className="text-base font-semibold">ตรวจกระทบยอดกับสมุด {r.ok ? <span className="text-sm font-normal" data-testid="dbd-checks-ok">— ผ่านทุกข้อ</span> : <span className="text-sm font-normal text-[color:var(--color-danger)]" data-testid="dbd-checks-bad">— ไม่ผ่าน {failed.length} ข้อ</span>}</h2>
        <ul className="flex flex-col gap-0.5 text-xs">
          {r.checks.map((c) => (
            <li key={c.id} className={c.ok ? "" : "font-semibold text-[color:var(--color-danger)]"} data-testid={`dbd-check-${c.id}`}>
              {c.ok ? "✓" : "✗"} {c.labelTh}{c.ok ? "" : ` (ควรเป็น ${c.id === "UNMAPPED" || c.id.endsWith(".TB") ? c.expected : (c.expected / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })} · ได้ ${c.id === "UNMAPPED" || c.id.endsWith(".TB") ? c.actual : (c.actual / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })})`}
            </li>
          ))}
        </ul>
      </section>

      {r.unmapped.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border-2 border-[color:var(--color-danger)] p-3" data-testid="dbd-unmapped">
          <h2 className="text-base font-semibold">บัญชีที่มียอดแต่ยังไม่ได้จับคู่บรรทัด ({r.unmapped.length})</h2>
          <p className="text-xs">ยอดเหล่านี้ไม่อยู่ในงบตามผัง — เพิ่มแถวจับคู่ด้านล่าง</p>
          <ul className="flex flex-col text-sm">
            {r.unmapped.map((u) => (
              <li key={`${u.statement}-${u.code}`} className="flex flex-wrap gap-2 border-b py-1 last:border-0" data-testid={`dbd-unmapped-${u.code}`}>
                <span className="font-mono">{u.code}</span> {u.name} · <MoneyText satang={u.current} decimals /> · <span className="text-xs text-[color:var(--color-muted)]">{u.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2" data-testid="dbd-bs">
        <h2 className="text-base font-semibold">งบฐานะการเงิน (ส่วน 1)</h2>
        <Lines lines={r.bs} prior={!!r.priorLabel} testId="dbd-bs" />
      </section>
      <section className="flex flex-col gap-2" data-testid="dbd-pl">
        <h2 className="text-base font-semibold">งบกำไรขาดทุน (ส่วน 2.7 จำแนกค่าใช้จ่ายตามหน้าที่ แบบหลายขั้น)</h2>
        <Lines lines={r.pl} prior={!!r.priorLabel} testId="dbd-pl" />
      </section>
      <section className="flex flex-col gap-1 text-sm" data-testid="dbd-equity">
        <h2 className="text-base font-semibold">งบการเปลี่ยนแปลงส่วนของเจ้าของ — รูปแบบของ SHARK</h2>
        <p className="text-xs text-[color:var(--color-muted)]">ไม่ใช่ส่วนที่ 3 ของแบบ DBD (ผู้ทำบัญชีจัดเข้าช่องของแบบเอง) · ดาวน์โหลดเป็น CSV ได้ด้านบน · ดูบนจอที่ <Link className="underline" href={`${base}/reports/equity?to=${asOf}`}>งบแสดงการเปลี่ยนแปลงส่วนของเจ้าของ</Link></p>
        <p className="text-xs" data-testid="dbd-equity-state">{r.equity?.reconciled ? "✓ ยอดปลายงวดตรงกับส่วนของเจ้าของในงบฐานะ" : "✗ ยอดปลายงวดไม่ตรงกับส่วนของเจ้าของในงบฐานะ"} · {r.equity?.profitMatches ? "✓ กำไรของงวดตรงกับงบกำไรขาดทุน" : "✗ กำไรของงวดไม่ตรงกับงบกำไรขาดทุน"}</p>
      </section>

      <section className="card flex flex-col gap-3 p-4 print:hidden" data-testid="dbd-mapping">
        <h2 className="text-base font-semibold">จับคู่บัญชีกับบรรทัดผังงบ ({DBD_FORM_LABEL_TH[r.form]})</h2>
        <p className="text-xs text-[color:var(--color-muted)]">แถวของร้านชนะค่าเริ่มต้นของระบบ · ช่วงแคบชนะช่วงกว้าง · กำไรสะสมที่ระบบคำนวณลงบรรทัดกำไรสะสมเสมอ · ใช้กับหน้านี้เท่านั้น ไม่เปลี่ยนสมุดบัญชี</p>
        <form action={addDbdMapRowAction} className="flex flex-wrap items-end gap-2" data-testid="dbd-map-add">
          <input type="hidden" name="systemId" value={systemId} />
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="form" value={r.form} />
          <label className="flex flex-col text-xs">รหัสบัญชีตั้งแต่<input name="from" required maxLength={20} className={inputCls} data-testid="dbd-map-from" /></label>
          <label className="flex flex-col text-xs">ถึง (ว่าง = รหัสเดียว)<input name="to" maxLength={20} className={inputCls} data-testid="dbd-map-to" /></label>
          <label className="flex flex-col text-xs">บรรทัด
            <select name="line" required className={`${inputCls} max-w-xs`} data-testid="dbd-map-line">
              {allLines.map((l) => (
                <option key={lineKey(l)} value={lineKey(l)}>{l.statement === "BS" ? "ฐานะ" : "กำไรขาดทุน"} {l.no} {l.nameTh}</option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn-primary btn-sm h-9" data-testid="dbd-map-save">เพิ่มแถว</button>
        </form>
        <div className="flex flex-col gap-1 text-sm" data-testid="dbd-map-shop">
          <b className="text-xs">แถวของร้าน</b>
          {r.shopRows.length === 0 ? <p className="text-xs text-[color:var(--color-muted)]" data-testid="dbd-map-shop-empty">ยังไม่มี — ใช้ค่าเริ่มต้นของระบบทั้งหมด</p> : (
            <ul className="flex flex-col">
              {r.shopRows.map((m, i) => (
                <li key={`${m.form}-${m.from}-${m.to ?? ""}-${i}`} className="flex flex-wrap items-center gap-2 border-b py-1 last:border-0" data-testid={`dbd-map-row-${i}`}>
                  <span className="text-xs">แบบ {m.form}</span> <span className="font-mono">{m.from}{m.to ? `–${m.to}` : ""}</span> → <span className="font-mono">{m.line}</span>
                  <form action={removeDbdMapRowAction}>
                    <input type="hidden" name="systemId" value={systemId} />
                    <input type="hidden" name="back" value={back} />
                    <input type="hidden" name="index" value={i} />
                    <button type="submit" className="btn btn-ghost btn-sm" data-testid={`dbd-map-del-${i}`}>ลบ</button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </div>
        <details className="text-xs" data-testid="dbd-map-defaults">
          <summary className="cursor-pointer">ค่าเริ่มต้นของระบบ ({r.defaultRows.length} แถว)</summary>
          <ul className="mt-1 grid grid-cols-1 gap-x-4 sm:grid-cols-2">
            {r.defaultRows.map((m) => (
              <li key={`${m.from}-${m.to ?? ""}`} className="font-mono">{m.from}{m.to ? `–${m.to}` : ""} → {m.line}</li>
            ))}
          </ul>
        </details>
      </section>
      <p className="text-xs text-[color:var(--color-muted)]">ขั้นต่อไปของผู้ทำบัญชี: เข้า DBD e-Filing ของนิติบุคคล → ดาวน์โหลดแบบฟอร์ม DBD XBRL in Excel → กรอกตัวเลขตามบรรทัด → ตรวจในโปรแกรมของกรมฯ → ยื่นหลังผู้สอบบัญชีรับรองและผู้มีอำนาจลงนาม · ระบบไม่ยื่นแทน · <Link className="underline" href={qs({ cmp: compare ? "0" : null })}>{compare ? "ซ่อนงวดก่อน" : "แสดงงวดก่อน"}</Link></p>
    </div>
  );
}
