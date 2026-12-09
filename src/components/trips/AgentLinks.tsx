"use client";
// TRIPS A1.8b ▸ จอ "ลิงก์ขายของเอเจนซี่" ของร้าน (ภาพ 04b ฉากหลัก + ฉากสถานะ 1–10 · ใบ A1.8 §2 รอบ b · มติผู้คุม รอบ 5 D1–D11)
//   1440: ตาราง 7 คอลัมน์ · 390: การ์ดรายลิงก์ · ฟอร์มสร้าง = แผงขวา (lg) / เต็มจอ (มือถือ) · เพิกถอน = กล่องยืนยัน · ผลของลิงก์ = AgentLinksResults
//   🔴 แสดงผลจาก VM เท่านั้น · ปุ่มสร้าง/เพิกถอนมีเมื่อ VM.canManage และหน้าให้ action (สิทธิ์ตรวจซ้ำที่บริการ) · D7: เพิกถอนได้เมื่อยังไม่เพิกถอนและยังไม่หมดอายุ
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { AgentLinkRowVM, AgentLinksVM } from "@/lib/modules/agency/links-vm";
import type { AgentLinkActionResult } from "@/lib/modules/agency/link-actions";
import AgentLinksForm from "./AgentLinksForm";
import AgentLinksResults from "./AgentLinksResults";
import { AL_BTN, AL_BTN_DANGER, AL_BTN_PRIMARY, AL_CARD, AL_H2, AL_MONO, AL_SEG, AL_SEG_OFF, AL_SEG_ON, AL_SELECT, AL_SUB, AL_TD, AL_TH, AlError, AlNote, StatusPill, UrlText, useAlDates, useCopy, useDialogFocus, useScopeText } from "./AgentLinksParts";

export type AgentLinkActions = { create: (input: unknown) => Promise<AgentLinkActionResult>; revoke: (input: unknown) => Promise<AgentLinkActionResult> } | null;
export type AgentLinkCsv = (input: unknown) => Promise<{ ok: true; csv: string; filename: string } | { ok: false; code: string }>;

function SubNav() {
  const t = useTranslations("trips");
  return (
    <nav data-testid="trips-agent-links-subnav" aria-label={t("nav.agents")} className="flex min-w-0 flex-wrap items-center gap-2">
      <span aria-current="page" className="inline-flex min-h-11 items-center rounded-full bg-[color:var(--color-ink)] px-4 text-sm font-bold text-[color:var(--color-surface)]">
        {t("agentLinks.nav.links")}
      </span>
      <span aria-disabled="true" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[color:var(--color-line)] py-1 pl-4 pr-1.5 text-sm text-[color:var(--color-ink-soft)]">
        {t("agentLinks.nav.accounts")}
        <span className="inline-flex min-h-8 items-center rounded-full border border-[color:var(--color-line)] px-3 text-sm text-[color:var(--color-muted)]">{t("nav.soon")}</span>
      </span>
    </nav>
  );
}

/** TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 7: กล่องยืนยันเพิกถอน — กักโฟกัส · Esc/คลิกฉากหลังไม่ทำงานระหว่างส่ง · ปิดแล้วโฟกัสกลับปุ่มที่เปิด ◂ */
function RevokeDialog({ busy, onClose, children }: { busy: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null);
  useDialogFocus(box, { busy, onClose });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={() => !busy && onClose()}>
      <div ref={box} data-testid="trips-agent-link-revoke-dialog" role="dialog" aria-modal="true" aria-labelledby="al-revoke-title" className="flex w-full max-w-md flex-col gap-3 rounded-2xl bg-[color:var(--color-surface)] p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export default function AgentLinks({ vm, unitSlug, actions, csv }: { vm: AgentLinksVM; unitSlug: string; actions: AgentLinkActions; csv: AgentLinkCsv }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const D = useAlDates(vm.unit.tz);
  const scopeText = useScopeText();
  const copier = useCopy();
  const [agentFilter, setAgentFilter] = useState("");
  const [onlyActive, setOnlyActive] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [revoking, setRevoking] = useState<AgentLinkRowVM | null>(null);
  const [busy, setBusy] = useState(false);
  const [revokeErr, setRevokeErr] = useState<string | null>(null);
  const [announce, setAnnounce] = useState<string | null>(null);
  const urlRefs = useRef(new Map<string, HTMLElement | null>());
  const canManage = vm.canManage && actions !== null;
  const linkable = vm.agents.filter((a) => a.linkable);
  const shown = useMemo(() => vm.links.filter((l) => (!agentFilter || l.agentId === agentFilter) && (!onlyActive || l.status === "ACTIVE")), [vm.links, agentFilter, onlyActive]);
  const activeN = vm.links.filter((l) => l.status === "ACTIVE").length;
  const linkAgents = [...new Map(vm.links.map((l) => [l.agentId, l.agentName])).entries()];
  const base = `/app/u/${unitSlug}/trips/agents/links`;
  const resultsHref = (l: AgentLinkRowVM) => `${base}?ra=${encodeURIComponent(l.agentId)}&rl=${encodeURIComponent(l.id)}${vm.results ? `&rr=${vm.results.range}` : ""}#results`;
  const canRevoke = (l: AgentLinkRowVM) => canManage && l.canRevoke; // TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 2 + D7: ค่าจาก VM (หน่วยของลิงก์ · หมดอายุ) ◂
  const canCopy = (l: AgentLinkRowVM) => l.url !== null && l.status === "ACTIVE";
  const agentLine = (l: AgentLinkRowVM) => (l.net ? t("agentLinks.agentLineNet", { code: l.agentCode }) : l.ratePct ? t("agentLinks.agentLine", { code: l.agentCode, pct: l.ratePct }) : t("agentLinks.agentLineCode", { code: l.agentCode }));
  const discountOf = (l: AgentLinkRowVM) => (l.discountPct ? (l.discountOff ? t("agentLinks.discountOff", { pct: l.discountPct }) : t("agentLinks.pct", { pct: l.discountPct })) : "—"); // TRIPS A1.8b รอบแก้ ▸ ร้านปิด A24 ⇒ "ส่วนลดปิดอยู่" ◂
  const createdLine = (l: AgentLinkRowVM) => (l.createdBy ? t("agentLinks.created", { date: D.date(l.createdAt), name: l.createdBy }) : t("agentLinks.createdNoName", { date: D.date(l.createdAt) }));
  const revokedLine = (l: AgentLinkRowVM) => (l.revokedBy ? t("agentLinks.revokedBy", { date: D.date(l.revokedAt), name: l.revokedBy }) : t("agentLinks.revokedNoName", { date: D.date(l.revokedAt) }));
  const statusHelp = (l: AgentLinkRowVM) =>
    l.status === "EXPIRED" ? (
      <small className="text-[13px] text-[color:var(--color-muted)]">{t("agentLinks.status.expiredHelp")}</small>
    ) : l.status === "SUSPENDED" ? (
      <small className="text-[13px] text-[color:var(--color-danger)]">{t("agentLinks.status.suspendedHelp")}</small>
    ) : l.status === "REVOKED" ? (
      <small className="text-[13px] text-[color:var(--color-muted)]">{revokedLine(l)}</small>
    ) : l.net ? (
      <small data-testid="trips-agent-link-net" className="text-[13px] text-[color:var(--color-muted)]">
        {t("agentLinks.netHelp")}
      </small>
    ) : null;
  const urlBox = (l: AgentLinkRowVM) =>
    l.url ? (
      <span
        data-testid="trips-agent-link-url"
        ref={(el) => {
          urlRefs.current.set(l.id, el);
        }}
        className={`block rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2.5 py-2 ${AL_MONO} ${l.status === "ACTIVE" ? "text-[color:var(--color-ink)]" : "text-[color:var(--color-muted)]"}`}
      >
        <UrlText url={l.url} />
      </span>
    ) : (
      <span data-testid="trips-agent-link-url" className="text-[13px] text-[color:var(--color-muted)] [overflow-wrap:anywhere]">
        {t("agentLinks.noOrigin", { code: l.code })}
      </span>
    );
  const buttons = (l: AgentLinkRowVM, card: boolean) => {
    const st = copier.copied(l.id);
    const cls = card ? "w-full" : "";
    return (
      <>
        {canCopy(l) ? (
          <button type="button" data-testid="trips-agent-link-copy" className={`${AL_BTN} ${cls}`} onClick={() => copier.copy(l.id, l.url ?? "", urlRefs.current.get(l.id) ?? null)}>
            {st === "yes" ? t("agentLinks.copied") : t("agentLinks.copy")}
          </button>
        ) : null}
        <Link data-testid="trips-agent-link-results" href={resultsHref(l)} scroll={false} className={`${AL_BTN} ${cls}`}>
          {t("agentLinks.results")}
        </Link>
        {canRevoke(l) ? (
          <button
            type="button"
            data-testid="trips-agent-link-revoke"
            className={`${AL_BTN_DANGER} ${cls}`}
            onClick={() => {
              setRevokeErr(null);
              setRevoking(l);
            }}
          >
            {t("agentLinks.revoke")}
          </button>
        ) : null}
        {st === "manual" ? (
          <p role="status" className="basis-full text-[13px] text-[color:var(--color-ink-soft)]">
            {t("agentLinks.copyManual")}
          </p>
        ) : null}
      </>
    );
  };
  const doRevoke = async () => {
    if (!revoking || !actions || busy) return;
    setBusy(true);
    setRevokeErr(null);
    try {
      const r = await actions.revoke({ linkId: revoking.id, expectedVersion: revoking.version });
      if (r.ok) {
        setAnnounce(t("agentLinks.revokeDlg.done", { agent: revoking.agentName }));
        setRevoking(null);
        router.refresh();
      } else setRevokeErr(t(`agentLinks.err.${["STATE_CONFLICT", "FORBIDDEN", "NOT_FOUND", "BUSY"].includes(r.code) ? r.code : "BUSY"}`));
    } catch {
      setRevokeErr(t("agentLinks.err.BUSY"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-testid="trips-agent-links" data-can-manage={canManage ? "1" : "0"} className="flex min-w-0 flex-col gap-5">
      <SubNav />
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="text-xl font-bold text-[color:var(--color-ink)]">{t("agentLinks.title")}</h1>
          <p className={AL_SUB}>{t("agentLinks.subtitle")}</p>
        </div>
        {canManage && vm.links.length > 0 ? (
          <button type="button" data-testid="trips-agent-links-create" disabled={!linkable.length} className={`${AL_BTN_PRIMARY} w-full shrink-0 sm:w-auto`} onClick={() => setFormOpen(true)}>
            {t("agentLinks.create")}
          </button>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {announce ?? ""}
      </p>

      <section data-testid="trips-agent-links-list" className={AL_CARD}>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className={AL_H2}>{t("agentLinks.list.title")}</h2>
            {!vm.canManage ? (
              <span data-testid="trips-agent-links-readonly-badge" className="inline-flex items-center rounded-full border border-[color:var(--color-line)] px-2.5 py-0.5 text-[13px] text-[color:var(--color-ink-soft)]">
                {t("agentLinks.readonly")}
              </span>
            ) : null}
          </div>
          {vm.links.length ? <span className={AL_SUB}>{t("agentLinks.list.count", { n: vm.links.length, active: activeN })}</span> : null}
        </div>
        {!vm.unrestricted ? (
          <AlNote testid="trips-agent-links-scope-note">
            <span>{t("agentLinks.scopeNote", { units: vm.scopeUnits.join(", ") })}</span>
          </AlNote>
        ) : null}

        {vm.links.length === 0 ? (
          linkable.length === 0 ? (
            <div data-testid="trips-agent-links-no-agents" className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[color:var(--color-line)] px-4 py-8 text-center">
              <b className="text-sm text-[color:var(--color-ink)]">{t("agentLinks.empty.noAgents")}</b>
              <p className={AL_SUB}>{t("agentLinks.empty.noAgentsBody")}</p>
              {canManage ? (
                <button type="button" disabled className={AL_BTN}>
                  {t("agentLinks.create")}
                </button>
              ) : null}
            </div>
          ) : (
            <div data-testid="trips-agent-links-empty" className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[color:var(--color-line)] px-4 py-8 text-center">
              <b className="text-sm text-[color:var(--color-ink)]">{t("agentLinks.empty.title")}</b>
              <p className={AL_SUB}>{t("agentLinks.empty.body")}</p>
              {canManage ? (
                <button type="button" data-testid="trips-agent-links-create" className={AL_BTN_PRIMARY} onClick={() => setFormOpen(true)}>
                  {t("agentLinks.createFirst")}
                </button>
              ) : null}
            </div>
          )
        ) : (
          <>
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <select data-testid="trips-agent-links-filter-agent" aria-label={t("agentLinks.filter.agent")} value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)} className={`${AL_SELECT} sm:w-60`}>
                <option value="">{t("agentLinks.filter.allAgents")}</option>
                {linkAgents.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              <div data-testid="trips-agent-links-filter-status" role="group" aria-label={t("agentLinks.filter.status")} className={`${AL_SEG} w-fit`}>
                <button type="button" aria-pressed={onlyActive} className={onlyActive ? AL_SEG_ON : AL_SEG_OFF} onClick={() => setOnlyActive(true)}>
                  {t("agentLinks.filter.active")}
                </button>
                <button type="button" aria-pressed={!onlyActive} className={!onlyActive ? AL_SEG_ON : AL_SEG_OFF} onClick={() => setOnlyActive(false)}>
                  {t("agentLinks.filter.all")}
                </button>
              </div>
            </div>
            {shown.length === 0 ? <p className={AL_SUB}>{t("agentLinks.empty.filtered")}</p> : null}
            {/* ── 1440: ตาราง ── */}
            <div className="hidden min-w-0 lg:block">
              <table data-testid="trips-agent-links-table" className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-[16%]" />
                  <col className="w-[18%]" />
                  <col className="w-[6%]" />
                  <col className="w-[9%]" />
                  <col className="w-[15%]" />
                  <col className="w-[21%]" />
                  <col className="w-[15%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-[color:var(--color-line)]">
                    <th className={AL_TH}>{t("agentLinks.col.agent")}</th>
                    <th className={AL_TH}>{t("agentLinks.col.scope")}</th>
                    <th className={`${AL_TH} text-right`}>{t("agentLinks.col.discount")}</th>
                    <th className={AL_TH}>{t("agentLinks.col.expires")}</th>
                    <th className={AL_TH}>{t("agentLinks.col.status")}</th>
                    <th className={AL_TH}>{t("agentLinks.col.link")}</th>
                    <th className={`${AL_TH} text-right`}>{t("agentLinks.col.actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((l) => {
                    const dim = l.status !== "ACTIVE" && l.status !== "SUSPENDED";
                    return (
                      <tr key={l.id} data-testid="trips-agent-link-row" data-status={l.status} data-net={l.net ? "1" : "0"} data-link={l.id} className="border-b border-[color:var(--color-line)] last:border-b-0">
                        <td className={AL_TD}>
                          <b className={`block [overflow-wrap:anywhere] ${dim ? "text-[color:var(--color-ink-soft)]" : ""}`}>{l.agentName}</b>
                          <small className="block text-[13px] text-[color:var(--color-muted)]">{agentLine(l)}</small>
                          <small className="block text-[13px] text-[color:var(--color-muted)]">{l.showBrand ? t("agentLinks.brandOn") : t("agentLinks.brandOff")}</small>
                        </td>
                        <td className={AL_TD}>
                          <span className="block [overflow-wrap:anywhere]">{scopeText(l.scope)}</span>
                          <small className="block text-[13px] text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{createdLine(l)}</small>
                        </td>
                        <td className={`${AL_TD} text-right tabular-nums`}>{discountOf(l)}</td>
                        <td className={`${AL_TD} whitespace-nowrap`}>{l.expiresAt ? D.date(l.expiresAt) : t("agentLinks.noExpiry")}</td>
                        <td className={AL_TD}>
                          <span className="flex min-w-0 flex-col gap-1">
                            <StatusPill status={l.status} />
                            {statusHelp(l)}
                          </span>
                        </td>
                        <td className={AL_TD}>{urlBox(l)}</td>
                        <td className={AL_TD}>
                          <span className="flex flex-wrap justify-end gap-1.5">{buttons(l, false)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* ── 390: การ์ดรายลิงก์ ── */}
            <ul data-testid="trips-agent-links-cards" className="flex min-w-0 flex-col gap-3 lg:hidden">
              {shown.map((l) => (
                <li key={l.id} data-testid="trips-agent-link-row" data-status={l.status} data-net={l.net ? "1" : "0"} data-link={l.id} className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-[color:var(--color-line)] p-3.5">
                  <span className="flex min-w-0 items-start justify-between gap-2">
                    <b className="min-w-0 [overflow-wrap:anywhere]">{l.agentName}</b>
                    <StatusPill status={l.status} />
                  </span>
                  <dl className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 text-sm">
                    <dt className="text-[color:var(--color-muted)]">{t("agentLinks.card.scope")}</dt>
                    <dd className="[overflow-wrap:anywhere]">{scopeText(l.scope)}</dd>
                    {l.status === "REVOKED" ? (
                      <>
                        <dt className="text-[color:var(--color-muted)]">{t("agentLinks.card.revoked")}</dt>
                        <dd>{revokedLine(l)}</dd>
                      </>
                    ) : (
                      <>
                        {l.status !== "SUSPENDED" ? (
                          <>
                            <dt className="text-[color:var(--color-muted)]">{t("agentLinks.card.discount")}</dt>
                            <dd>
                              {[l.discountPct ? discountOf(l) : t("agentLinks.noDiscount"), l.status === "ACTIVE" ? (l.showBrand ? t("agentLinks.brandOn") : t("agentLinks.brandOff")) : null].filter(Boolean).join(" · ")}
                            </dd>
                          </>
                        ) : null}
                        <dt className="text-[color:var(--color-muted)]">{t("agentLinks.card.expires")}</dt>
                        <dd>{l.expiresAt ? D.date(l.expiresAt) : t("agentLinks.noExpiry")}</dd>
                      </>
                    )}
                  </dl>
                  {l.status === "SUSPENDED" ? <p className="text-sm text-[color:var(--color-danger)]">{t("agentLinks.status.suspendedHelp")}</p> : null}
                  {l.status === "ACTIVE" && l.net ? (
                    <p data-testid="trips-agent-link-net" className="text-sm text-[color:var(--color-ink-soft)]">
                      {t("agentLinks.netHelpCard")}
                    </p>
                  ) : null}
                  {l.status === "ACTIVE" ? urlBox(l) : null}
                  <span className="grid grid-cols-[repeat(auto-fit,minmax(0,1fr))] gap-2">{buttons(l, true)}</span>
                </li>
              ))}
            </ul>
            <AlNote>
              <span>{t("agentLinks.note.inactive")}</span>
            </AlNote>
          </>
        )}
      </section>

      <AgentLinksResults vm={vm} unitSlug={unitSlug} csv={csv} />

      {formOpen && actions ? <AgentLinksForm vm={vm} create={actions.create} onClose={() => setFormOpen(false)} onCreated={() => router.refresh()} /> : null}

      {revoking ? <RevokeDialog busy={busy} onClose={() => setRevoking(null)}>
            <h2 id="al-revoke-title" className={AL_H2}>
              {t("agentLinks.revokeDlg.title")}
            </h2>
            <p className={AL_SUB}>
              {revoking.agentName} · {scopeText(revoking.scope)}
            </p>
            <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-[color:var(--color-ink)]">
              <li>
                <b>{t("agentLinks.revokeDlg.keepStrong")}</b>
                {t("agentLinks.revokeDlg.keep")}
              </li>
              <li>{t("agentLinks.revokeDlg.new")}</li>
              <li>{t("agentLinks.revokeDlg.inflight")}</li>
              <li>{t("agentLinks.revokeDlg.final")}</li>
            </ul>
            <AlError text={revokeErr} testid="trips-agent-link-revoke-error" />
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" data-autofocus className={AL_BTN} disabled={busy} onClick={() => setRevoking(null)}>
                {t("agentLinks.revokeDlg.cancel")}
              </button>
              <button type="button" data-testid="trips-agent-link-revoke-confirm" disabled={busy} className={`${AL_BTN_PRIMARY} bg-[color:var(--color-danger)]`} onClick={doRevoke}>
                {t("agentLinks.revokeDlg.confirm")}
              </button>
            </div>
      </RevokeDialog> : null}
    </div>
  );
}
