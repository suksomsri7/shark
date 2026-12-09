"use client";
// TRIPS A1.8b ▸ การ์ด "ผลของลิงก์" (ภาพ 04b ฉากหลัก ล่าง + ฉาก 10 · มติรอบ 5 D3 · ใบ §3.8 L5)
//   ตัวเลือก: เอเจนซี่ · ลิงก์ · ช่วงวันเดินทาง (เดือนก่อน/นี้/หน้า) = พารามิเตอร์ของหน้า (?ra ?rl ?rr) · CSV ผ่าน server action (ช่วงเดียวกับจอ)
//   ไทล์ 5 ตัว · แยกตามลิงก์ · ใบแจ้งยอดเครดิตแยก "ไม่หักกลบ" · การจองผ่านลิงก์ (ไม่มีชื่อลูกค้า) — ตัวเลขทุกตัวจาก VM (linkResults ของรอบ a)
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { AgentLinkResultRowVM, AgentLinksVM } from "@/lib/modules/agency/links-vm";
import type { AgentLinkCsv } from "./AgentLinks";
import { AL_BTN, AL_CARD, AL_H2, AL_SEG, AL_SEG_OFF, AL_SEG_ON, AL_SELECT, AL_SUB, AL_TD, AL_TH, AlError, AlNote, baht, useAlDates, useScopeText } from "./AgentLinksParts";
import { formatBaht } from "./trips-shared";

const RANGES = ["prev", "this", "next"] as const;
const TILE = "flex min-w-0 flex-col gap-1 rounded-xl border border-[color:var(--color-line)] p-3.5";
const NUM = "text-[22px] font-bold tabular-nums text-[color:var(--color-ink)]";

function BucketPill({ b }: { b: AgentLinkResultRowVM["bucket"] }) {
  const t = useTranslations("trips");
  const cls =
    b === "DUE"
      ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)] border-transparent"
      : b === "AWAITING"
        ? "border-dashed border-[color:var(--color-accent)] text-[color:var(--color-accent)]"
        : "border-[color:var(--color-line)] text-[color:var(--color-muted)]";
  return <span className={`inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full border-[1.5px] px-2.5 py-0.5 text-[13px] font-bold ${cls}`}>{t(`agentLinks.res.bucket.${b}`)}</span>;
}

export default function AgentLinksResults({ vm, unitSlug, csv }: { vm: AgentLinksVM; unitSlug: string; csv: AgentLinkCsv }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const D = useAlDates(vm.unit.tz);
  const scopeText = useScopeText();
  const [csvErr, setCsvErr] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);
  const en = useLocale() === "en";
  const r = vm.results;
  if (!r) return null;
  const base = `/app/u/${unitSlug}/trips/agents/links`;
  const go = (q: { ra: string; rl: string | null; rr: string }) => router.push(`${base}?ra=${encodeURIComponent(q.ra)}${q.rl ? `&rl=${encodeURIComponent(q.rl)}` : ""}&rr=${q.rr}#results`, { scroll: false });
  const agents = [...new Map(vm.links.map((l) => [l.agentId, l.agentName])).entries()];
  const mine = vm.links.filter((l) => l.agentId === r.agentId);
  const linkOf = new Map(vm.links.map((l) => [l.id, l]));
  const linkLabel = (id: string) => {
    const l = linkOf.get(id);
    return l ? scopeText(l.scope) : "";
  };
  /** ป้ายลิงก์แบบสั้นของแถวการจอง: ทั้งร้าน · ชื่อหน่วย · ชื่อทริปตามภาษา */
  const shortLabel = (id: string) => {
    const l = linkOf.get(id);
    if (!l) return "";
    return l.scope.kind === "SHOP" ? t("agentLinks.scope.shop") : l.scope.kind === "UNIT" ? (l.scope.unitName ?? "") : ((en ? (l.scope.productTitleEn ?? l.scope.productTitleTh) : l.scope.productTitleTh) ?? l.scope.productSlug ?? "");
  };
  const noteText = (x: AgentLinkResultRowVM) =>
    !x.note ? null : x.note.kind === "KEPT" ? t("agentLinks.res.cancelKept", { pct: x.note.pct }) : x.note.kind === "KEPT_NO_COMM" ? t("agentLinks.res.cancelKeptNoComm", { pct: x.note.pct }) /* TRIPS A1.8b รอบแก้ ▸ ข้อ 4 ◂ */ : x.note.kind === "REFUND_FULL" ? t("agentLinks.res.cancelRefundFull") : x.note.kind === "UNPAID" ? t("agentLinks.res.cancelUnpaid") : t("agentLinks.res.noShowPaid");
  const statusText = (s: string) => t(`bookings.status.${["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID", "EXPIRED", "CANCELLED", "TRAVELLED", "NO_SHOW"].includes(s) ? s : "unknown"}`);
  const doCsv = async () => {
    if (csvBusy) return;
    setCsvErr(null);
    setCsvBusy(true);
    try {
      const x = await csv({ agentId: r.agentId, ...(r.linkId ? { linkId: r.linkId } : {}), range: r.range });
      if (!x.ok) return setCsvErr(t("agentLinks.res.csvFail"));
      const url = URL.createObjectURL(new Blob([x.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = x.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setCsvErr(t("agentLinks.res.csvFail"));
    } finally {
      setCsvBusy(false);
    }
  };
  const T = r.totals;

  return (
    <section id="results" data-testid="trips-agent-links-results" className={`${AL_CARD} scroll-mt-4`}>
      <h2 className={AL_H2}>{t("agentLinks.res.title")}</h2>
      <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
        <select data-testid="trips-agent-links-results-agent" aria-label={t("agentLinks.res.agent")} value={r.agentId} onChange={(e) => go({ ra: e.target.value, rl: null, rr: r.range })} className={`${AL_SELECT} lg:w-60`}>
          {agents.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <select data-testid="trips-agent-links-results-link" aria-label={t("agentLinks.res.link")} value={r.linkId ?? ""} onChange={(e) => go({ ra: r.agentId, rl: e.target.value || null, rr: r.range })} className={`${AL_SELECT} lg:w-60`}>
          <option value="">{t("agentLinks.res.allLinks", { n: mine.length })}</option>
          {mine.map((l) => (
            <option key={l.id} value={l.id}>
              {scopeText(l.scope)} · …{l.code.slice(0, 4)}
            </option>
          ))}
        </select>
        <div data-testid="trips-agent-links-results-range" data-range={r.range} role="group" aria-label={t("agentLinks.res.title")} className={`${AL_SEG} w-fit`}>
          {RANGES.map((x) => (
            <button key={x} type="button" aria-pressed={r.range === x} className={r.range === x ? AL_SEG_ON : AL_SEG_OFF} onClick={() => go({ ra: r.agentId, rl: r.linkId, rr: x })}>
              {t(`agentLinks.res.range.${x}`)}
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <span className="text-sm text-[color:var(--color-muted)]">{t("agentLinks.res.rangeText", { range: D.range(r.from, r.to) })}</span>
          <button type="button" data-testid="trips-agent-links-results-csv" className={AL_BTN} disabled={csvBusy} onClick={doCsv}>
            {t("agentLinks.res.csv")}
          </button>
        </div>
      </div>
      <AlError text={csvErr} />
      <AlNote tone="strong" testid="trips-agent-links-results-unpaid-note">
        <b>{t("agentLinks.res.unpaid")}</b>
        <span>{t("agentLinks.res.unpaidBody")}</span>
      </AlNote>
      <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-5">
        <div data-testid="trips-agent-links-results-views" className={`${TILE} col-span-2 lg:col-span-1`}>
          <span className={AL_SUB}>{t("agentLinks.res.views")}</span>
          <b className={NUM}>{T.views.toLocaleString("en-US")}</b>
          <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.res.viewsUnit")}</small>
        </div>
        <div data-testid="trips-agent-links-results-bookings" className={TILE}>
          <span className={AL_SUB}>{t("agentLinks.res.bookings")}</span>
          <b className={NUM}>{T.bookings}</b>
          <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.res.pax", { n: T.pax })}</small>
        </div>
        <div data-testid="trips-agent-links-results-discount" className={TILE}>
          <span className={AL_SUB}>{t("agentLinks.res.discount")}</span>
          <b className={NUM}>{baht(T.discountSatang)}</b>
          <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.res.discountHelp")}</small>
        </div>
        <div data-testid="trips-agent-links-results-due" className={`${TILE} border-2 border-[color:var(--color-ink)]`}>
          <span className={AL_SUB}>{t("agentLinks.res.due")}</span>
          <b className={NUM}>{baht(T.dueSatang)}</b>
          <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.res.dueHelp", { n: T.dueBookings })}</small>
        </div>
        <div data-testid="trips-agent-links-results-awaiting" className={TILE}>
          <span className={AL_SUB}>{t("agentLinks.res.awaiting")}</span>
          <b className={NUM}>{baht(T.awaitingSatang)}</b>
          <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.res.awaitingHelp")}</small>
        </div>
      </div>

      <div className={`grid min-w-0 grid-cols-1 gap-4 ${r.statement ? "lg:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
        <div data-testid="trips-agent-links-results-perlink" className="flex min-w-0 flex-col gap-2">
          <h3 className="text-sm font-bold text-[color:var(--color-ink)]">{t("agentLinks.res.perLink")}</h3>
          <table className="hidden w-full border-collapse lg:table">
            <thead>
              <tr className="border-b border-[color:var(--color-line)]">
                <th className={AL_TH}>{t("agentLinks.res.col.link")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.views")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.bookingsPax")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.discount")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.due")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.awaiting")}</th>
              </tr>
            </thead>
            <tbody>
              {r.links.map((l) => (
                <tr key={l.linkId} className="border-b border-[color:var(--color-line)]">
                  <td className={AL_TD}>
                    <span className="block [overflow-wrap:anywhere]">{linkLabel(l.linkId)}</span>
                    <small className="block text-[13px] text-[color:var(--color-muted)]">…?a={l.code}</small>
                  </td>
                  <td className={`${AL_TD} text-right tabular-nums`}>{l.views}</td>
                  <td className={`${AL_TD} text-right tabular-nums`}>
                    {l.bookings} ({l.pax})
                  </td>
                  <td className={`${AL_TD} text-right tabular-nums`}>{formatBaht(l.discountSatang)}</td>
                  <td className={`${AL_TD} text-right tabular-nums`}>{formatBaht(l.dueSatang)}</td>
                  <td className={`${AL_TD} text-right tabular-nums`}>{formatBaht(l.awaitingSatang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="flex flex-col gap-2 lg:hidden">
            {r.links.map((l) => (
              <li key={l.linkId} className="rounded-xl border border-[color:var(--color-line)] p-3.5">
                <b className="block [overflow-wrap:anywhere]">{linkLabel(l.linkId)}</b>
                <dl className="mt-1.5 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-sm">
                  <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.views")}</dt>
                  <dd>{t("agentLinks.res.perLinkViews", { n: l.views })}</dd>
                  <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.bookings")}</dt>
                  <dd>{t("agentLinks.res.perLinkBookings", { n: l.bookings, pax: l.pax })}</dd>
                  <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.discount")}</dt>
                  <dd>{baht(l.discountSatang)}</dd>
                  <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.due")}</dt>
                  <dd>{baht(l.dueSatang)}</dd>
                  <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.awaiting")}</dt>
                  <dd>{baht(l.awaitingSatang)}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </div>
        {r.statement ? (
          <aside data-testid="trips-agent-links-results-statement" className="flex min-w-0 flex-col gap-2 rounded-xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-4">
            <b className="text-sm text-[color:var(--color-ink)]">{t("agentLinks.res.statement")}</b>
            <span className={AL_SUB}>{t("agentLinks.res.statementSub")}</span>
            <b className="text-xl tabular-nums text-[color:var(--color-ink)]">{baht(r.statement.outstandingSatang)}</b>
            <span className="text-sm text-[color:var(--color-ink-soft)]">{t("agentLinks.res.statementOwed", { no: r.statement.code })}</span>
            <AlNote tone="accent">
              <b>{t("agentLinks.res.noNetting")}</b>
              <span>{t("agentLinks.res.noNettingBody")}</span>
            </AlNote>
          </aside>
        ) : null}
      </div>

      <div data-testid="trips-agent-links-results-rows" className="flex min-w-0 flex-col gap-2">
        <h3 className="text-sm font-bold text-[color:var(--color-ink)]">{t("agentLinks.res.rows")}</h3>
        {r.rows.length === 0 ? <p className={AL_SUB}>{t("agentLinks.res.noRows")}</p> : null}
        {r.rows.length ? (
          <table data-testid="trips-agent-links-results-table" className="hidden w-full border-collapse lg:table">
            <thead>
              <tr className="border-b border-[color:var(--color-line)]">
                <th className={AL_TH}>{t("agentLinks.res.col.booking")}</th>
                <th className={AL_TH}>{t("agentLinks.res.col.link")}</th>
                <th className={AL_TH}>{t("agentLinks.res.col.travelDate")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.sale")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.discount")}</th>
                <th className={`${AL_TH} text-right`}>{t("agentLinks.res.col.commission")}</th>
                <th className={AL_TH}>{t("agentLinks.res.col.status")}</th>
                <th className={AL_TH}>{t("agentLinks.res.col.commission")}</th>
              </tr>
            </thead>
            <tbody>
              {r.rows.map((x) => {
                const dim = x.bucket === "NONE";
                return (
                  <tr key={x.code} data-testid="trips-agent-links-result-row" data-bucket={x.bucket} className={`border-b border-[color:var(--color-line)] ${dim ? "text-[color:var(--color-muted)]" : ""}`}>
                    <td className={`${AL_TD} font-bold ${dim ? "text-[color:var(--color-ink-soft)]" : ""}`}>{x.code}</td>
                    <td className={AL_TD}>
                      <span className="block">{shortLabel(x.linkId)}</span>
                      <small className="block text-[13px] text-[color:var(--color-muted)]">…{linkOf.get(x.linkId)?.code.slice(0, 4) ?? ""}</small>
                    </td>
                    <td className={`${AL_TD} whitespace-nowrap`}>{D.travel(x.travelDate)}</td>
                    <td className={`${AL_TD} text-right tabular-nums`}>{formatBaht(x.saleSatang)}</td>
                    <td className={`${AL_TD} text-right tabular-nums`}>{formatBaht(x.discountSatang)}</td>
                    <td className={`${AL_TD} text-right tabular-nums`}>{formatBaht(x.commissionSatang)}</td>
                    <td className={AL_TD}>
                      <span className="block">{statusText(x.status)}</span>
                      {noteText(x) ? <small className="block text-[13px] text-[color:var(--color-muted)]">{noteText(x)}</small> : null}
                    </td>
                    <td className={AL_TD}>
                      <BucketPill b={x.bucket} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : null}
        <ul className="flex flex-col gap-2 lg:hidden">
          {r.rows.map((x) => (
            <li key={x.code} data-testid="trips-agent-links-result-row" data-bucket={x.bucket} className="rounded-xl border border-[color:var(--color-line)] p-3.5">
              <span className="flex items-start justify-between gap-2">
                <b>{x.code}</b>
                <BucketPill b={x.bucket} />
              </span>
              <dl className="mt-1.5 grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-sm">
                <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.travel")}</dt>
                <dd>
                  {D.travel(x.travelDate)} · {shortLabel(x.linkId)}
                </dd>
                <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.sale")}</dt>
                <dd>{x.discountSatang > 0 ? t("agentLinks.res.saleWithDiscount", { sale: baht(x.saleSatang), discount: baht(x.discountSatang) }) : baht(x.saleSatang)}</dd>
                <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.commission")}</dt>
                <dd>{baht(x.commissionSatang)}</dd>
                <dt className="text-[color:var(--color-muted)]">{t("agentLinks.res.col.status")}</dt>
                <dd>{[statusText(x.status), noteText(x)].filter(Boolean).join(" · ")}</dd>
              </dl>
            </li>
          ))}
        </ul>
        {/* TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 4: หมายเหตุตามแถวที่มีจริง (ไม่เขียนตายตัว) ◂ */}
        <p data-testid="trips-agent-links-results-footnote" className="text-[13px] text-[color:var(--color-muted)]">
          {[t("agentLinks.res.footnote"), r.footnote.cancelKeptComm ? t("agentLinks.res.footKept") : null, r.footnote.cancelNoComm ? t("agentLinks.res.footNoComm") : null].filter(Boolean).join(" · ")}
        </p>
      </div>
    </section>
  );
}
