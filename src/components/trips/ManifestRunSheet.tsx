"use client";
// TRIPS T1.4b ▸ ใบคนขับต่อคัน (ภาพ 12c ฉาก P Q · ใบ §4) — แถบบนสุดเห็นบนจอเท่านั้น · กระดาษ A4 · มือถือ = การ์ดตัวใหญ่
//   ข้อมูล = loadDriverSheetVM เท่านั้น: ชื่อรถ · คนขับ · ลำดับ เวลา จุดรับ หมายเหตุจุด · ชื่อผู้จอง · คนตามประเภท · ปลายทาง/เวลาถึง · ☐ รับแล้ว
//   🔴 ไม่มี เงิน · เบอร์ · เลขเอกสาร · สถานะลงนาม/สุขภาพ · เลขจอง (VM ไม่ส่งมาเลย) · ไม่มี CSV ต่อคัน
//   🔴 พิมพ์: บันทึกการพิมพ์ที่เซิร์ฟเวอร์ (recordManifestPrintAction + runId) สำเร็จก่อน แล้วจึงเปิดกล่องพิมพ์ของเบราว์เซอร์
import { useState } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import type { DriverSheetVM } from "@/lib/modules/trips/vehicle-plan";
import { recordManifestPrintAction } from "@/lib/modules/trips/manifest-actions";
import { BTN, BTN_PRIMARY } from "./ProductsScreenParts";
import { useDepDates } from "./DepartureParts";
import { RT } from "./ManifestRunsParts";

const PRINT_CSS = `
@media print {
  @page { size: A4 portrait; margin: 12mm; }
  html, body { background: #fff !important; }
  body * { visibility: hidden !important; }
  [data-print-root="trips-run-sheet"], [data-print-root="trips-run-sheet"] * { visibility: visible !important; }
  *:has([data-print-root="trips-run-sheet"]) { display: block !important; position: static !important; overflow: visible !important; height: auto !important; min-height: 0 !important; max-height: none !important; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; transform: none !important; background: #fff !important; }
  *:has([data-print-root="trips-run-sheet"]) > *:not(:has([data-print-root="trips-run-sheet"])):not([data-print-root="trips-run-sheet"]) { display: none !important; }
  [data-print-root="trips-run-sheet"] { display: block !important; width: 100% !important; color: #000 !important; background: #fff !important; box-shadow: none !important; padding: 0 !important; font-size: 11pt !important; }
  [data-print-root="trips-run-sheet"] * { color: #000 !important; }
  [data-print-keep] { break-inside: avoid; page-break-inside: avoid; }
}
`;

type Pax = { label: string; qty: number };
const sumPax = (list: readonly Pax[][]): Pax[] => {
  const m = new Map<string, number>();
  for (const ps of list) for (const p of ps) m.set(p.label, (m.get(p.label) ?? 0) + p.qty);
  return [...m].map(([label, qty]) => ({ label, qty }));
};

export default function ManifestRunSheet({ unitSlug, departureId, runId, vm, shopName, printedBy }: { unitSlug: string; departureId: string; runId: string; vm: DriverSheetVM; shopName: string; printedBy: string }) {
  const r = RT();
  const D = useDepDates();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [printedAt, setPrintedAt] = useState<string | null>(null);
  const back = `/app/u/${unitSlug}/trips/departures/${encodeURIComponent(departureId)}/manifest`;
  const vehicle = vm.run.vehicleName ?? r("sheet.vehicleRemoved");
  const people = vm.stops.reduce((n, s) => n + s.pax.reduce((m, p) => m + p.qty, 0), 0);
  const paxLine = (ps: readonly Pax[]) => ps.map((p) => `${p.qty} ${p.label}`).join(" ");
  const total = sumPax(vm.stops.map((s) => s.pax));
  const end = vm.run.endPlace;
  const dateText = D.full(vm.departure.localDate);
  const printedText = (() => {
    if (!printedAt) return r("sheet.notPrinted", { v: vm.version });
    const [ymd, hm] = printedAt.split(" ");
    return r("sheet.printed", { when: `${D.short(ymd)} ${D.full(ymd).split(" ").slice(-1)[0]} ${hm}`, name: printedBy, v: vm.version });
  })();

  const onPrint = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await recordManifestPrintAction(unitSlug, { departureId, runId });
      if (!res.ok) {
        setErr(r("sheet.printError"));
        return;
      }
      flushSync(() => setPrintedAt(res.value.printedLocal));
      window.print();
    } catch {
      setErr(r("sheet.printError"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <style dangerouslySetInnerHTML={{ __html: PRINT_CSS }} />
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-4 py-3 print:hidden">
        <span className="flex min-w-0 flex-col">
          <b className="text-base text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{r("sheet.barTitle", { vehicle })}</b>
          <span className="text-sm text-[color:var(--color-ink-soft)]">{r("sheet.barSub", { date: D.short(vm.departure.localDate), people, stops: vm.stops.length })}</span>
        </span>
        <span className="flex flex-wrap gap-2">
          <Link data-testid="trips-run-sheet-back" href={back} className={BTN}>
            ‹ {r("sheet.back")}
          </Link>
          <button type="button" data-testid="trips-run-sheet-print" className={BTN_PRIMARY} disabled={busy || vm.stops.length === 0} onClick={onPrint}>
            {busy ? r("sheet.printing") : r("sheet.print")}
          </button>
        </span>
      </div>
      {err ? (
        <p data-testid="trips-run-sheet-error" role="alert" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)] print:hidden">
          {err}
        </p>
      ) : null}

      <div className="min-w-0 rounded-2xl bg-[color:var(--color-surface-2)] p-0 sm:p-6 print:bg-white print:p-0">
        <article
          data-testid="trips-run-sheet"
          data-run-id={runId}
          data-print-root="trips-run-sheet"
          aria-label={r("sheet.aria")}
          className="mx-auto flex min-w-0 max-w-[52rem] flex-col gap-5 rounded-xl bg-[color:var(--color-surface)] p-5 text-[color:var(--color-ink)] shadow-sm sm:p-10"
        >
          <header className="flex min-w-0 flex-wrap items-start justify-between gap-3 border-b-2 border-[color:var(--color-ink)] pb-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-sm text-[color:var(--color-ink-soft)]">{r("sheet.head", { shop: shopName })}</span>
              <h1 data-testid="trips-run-sheet-title" className="text-2xl font-bold [overflow-wrap:anywhere]">
                {vm.run.driverName ? (
                  r("sheet.vehicleDriver", { vehicle, driver: vm.run.driverName })
                ) : (
                  <>
                    {r("sheet.vehicleNoDriver", { vehicle })} <span aria-hidden="true" className="inline-block w-32 border-b-2 border-[color:var(--color-ink)]" />
                  </>
                )}
              </h1>
              <span className="text-sm [overflow-wrap:anywhere]">
                {vm.departure.titleTh} · {D.short(vm.departure.localDate)} {dateText.split(" ").slice(-1)[0]}
              </span>
            </div>
            <div className="flex flex-col items-start gap-0.5 text-sm sm:items-end">
              {vm.stops[0] ? (
                <span>
                  {r("sheet.firstPickup")} <b className="text-lg tabular-nums">{vm.stops[0].time}</b>
                </span>
              ) : null}
              {end && vm.run.endTime ? (
                <span className="[overflow-wrap:anywhere]">
                  {r("sheet.dropAt", { place: end })} <b className="text-lg tabular-nums">{vm.run.endTime}</b>
                </span>
              ) : null}
            </div>
          </header>

          {end ? (
            <dl data-testid="trips-run-sheet-summary" className="grid min-w-0 grid-cols-2 gap-3 rounded-xl border-2 border-[color:var(--color-ink)] p-3 sm:grid-cols-4">
              <div className="flex flex-col">
                <dt className="text-xs text-[color:var(--color-ink-soft)]">{r("sheet.pax")}</dt>
                <dd>
                  <b>{r("sheet.paxN", { n: people })}</b>
                  <span className="block text-sm">{total.map((p) => `${p.qty} ${p.label}`).join(" · ")}</span>
                </dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-xs text-[color:var(--color-ink-soft)]">{r("sheet.stops")}</dt>
                <dd>
                  <b>{r("sheet.stopsN", { n: vm.stops.length })}</b>
                </dd>
              </div>
              <div className="flex min-w-0 flex-col">
                <dt className="text-xs text-[color:var(--color-ink-soft)]">{r("sheet.end")}</dt>
                <dd>
                  <b className="[overflow-wrap:anywhere]">{end}</b>
                </dd>
              </div>
              {vm.run.endTime ? (
                <div className="flex flex-col">
                  <dt className="text-xs text-[color:var(--color-ink-soft)]">{r("sheet.arriveBy")}</dt>
                  <dd>
                    <b className="tabular-nums">{vm.run.endTime}</b>
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}

          {vm.stops.length === 0 ? <p className="text-sm text-[color:var(--color-muted)]">{r("sheet.empty")}</p> : null}
          <div role="table" aria-label={r("sheet.title")} className="flex min-w-0 flex-col">
            <div role="row" className="hidden grid-cols-[2rem_4.5rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_4.5rem] gap-2 border-b-2 border-[color:var(--color-ink)] pb-2 text-sm font-bold sm:grid print:grid">
              <span role="columnheader">{r("sheet.col.no")}</span>
              <span role="columnheader">{r("sheet.col.time")}</span>
              <span role="columnheader">{r("sheet.col.place")}</span>
              <span role="columnheader">{r("sheet.col.booker")}</span>
              <span role="columnheader">{r("sheet.col.people")}</span>
              <span role="columnheader" className="text-center">
                {r("sheet.picked")}
              </span>
            </div>
            {vm.stops.map((s, i) => (
              <div
                key={`${i}:${s.time}`}
                role="row"
                data-print-keep=""
                data-testid={`trips-run-sheet-stop-${i + 1}`}
                className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)_3rem] items-start gap-x-2 gap-y-1 border-b border-[color:var(--color-line)] py-3 sm:grid-cols-[2rem_4.5rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_4.5rem] print:grid-cols-[2rem_4.5rem_minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_4.5rem]"
              >
                <span role="cell" className="text-lg font-bold tabular-nums sm:text-base">
                  {i + 1}
                </span>
                <span role="cell" className="col-start-2 row-start-1 text-2xl font-bold tabular-nums sm:col-auto sm:row-auto sm:text-base print:col-auto print:row-auto print:text-base">
                  {s.time}
                </span>
                <span role="cell" className="col-start-2 flex min-w-0 flex-col sm:col-auto print:col-auto">
                  <b className="text-lg [overflow-wrap:anywhere] sm:text-base">{s.place}</b>
                  {s.note ? <span className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{s.note}</span> : null}
                </span>
                <span role="cell" className="col-start-2 [overflow-wrap:anywhere] sm:col-auto print:col-auto">
                  {s.bookerName ?? r("runs.noBooker")}
                </span>
                <span role="cell" className="col-start-2 [overflow-wrap:anywhere] sm:col-auto print:col-auto">
                  {paxLine(s.pax)}
                </span>
                <span role="cell" className="col-start-3 row-start-1 flex justify-center sm:col-auto sm:row-auto print:col-auto print:row-auto">
                  <span role="img" aria-label={r("sheet.pickedAria", { name: s.bookerName ?? r("runs.noBooker") })} className="inline-block size-7 rounded-md border-2 border-[color:var(--color-ink)]" />
                </span>
              </div>
            ))}
            {end ? (
              <div role="row" data-testid="trips-run-sheet-end" data-print-keep="" className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-start gap-x-2 bg-[color:var(--color-surface-2)] px-0 py-3 sm:grid-cols-[2rem_4.5rem_minmax(0,1fr)] print:grid-cols-[2rem_4.5rem_minmax(0,1fr)]">
                <span role="cell" aria-hidden="true" className="text-lg">
                  ⚑
                </span>
                <span role="cell" className="text-2xl font-bold tabular-nums sm:text-base print:text-base">
                  {vm.run.endTime ?? ""}
                </span>
                <span role="cell" className="col-start-2 flex min-w-0 flex-col sm:col-auto print:col-auto">
                  <b className="[overflow-wrap:anywhere]">{r("sheet.dropAt", { place: end })}</b>
                  <span className="text-sm">{r("sheet.total", { n: people })}</span>
                </span>
              </div>
            ) : null}
          </div>

          <footer className="mt-auto flex min-w-0 flex-wrap justify-between gap-2 border-t border-[color:var(--color-line)] pt-3 text-xs text-[color:var(--color-ink-soft)]">
            <span data-testid="trips-run-sheet-printed">{printedText}</span>
            <span className="[overflow-wrap:anywhere]">{r("sheet.privacy")}</span>
          </footer>
        </article>
      </div>
    </div>
  );
}
