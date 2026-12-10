"use client";
// TRIPS A1.2b รอบ c ▸ จอ "บัญชีเอเจนซี่" ของร้าน (ภาพ 04c-shop-agents C28–C34) — รายการ + ตัวกรองสถานะ/ค้นหา · แผงขวา (เชิญ / ตรวจใบสมัคร / ดู-แก้) · กล่องยืนยัน
//   1440: ตาราง 7 คอลัมน์ + แผงขวา 440 px · 1024: ซ่อนคอลัมน์ผู้รับเงิน/ใบอนุญาต/ทีม · แผงใต้รายการ · 390: การ์ดรายบัญชี
//   🔴 แสดงผลจาก DTO ของบริการเท่านั้น (เลขภาษี/บัญชี 4 ตัวท้าย) · ปุ่มตามสิทธิ์ของหน้า (บริการตรวจซ้ำ) · ลิงก์เชิญแสดงย่อ + ปุ่มคัดลอก ◂
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ShopAgentAccountDTO, ShopAgentListItem } from "@/lib/modules/agency";
import type { AgentAccountActionResult } from "@/lib/actions/agent-accounts";
import AgentsSubNav from "./AgentsSubNav";
import { AL_BTN, AL_BTN_DANGER, AL_BTN_PRIMARY, AL_CARD, AL_H2, AL_LBL, AL_MONO, AL_SEG, AL_SEG_OFF, AL_SEG_ON, AL_SELECT, AL_SUB, AL_TD, AL_TH, AlError, AlNote, useAlDates, useCopy, useDialogFocus } from "./AgentLinksParts";

export type AgentsPerms = { invite: boolean; approve: boolean; suspend: boolean; edit: boolean; money: boolean; tier: boolean; unitLimited: boolean };
type Act = (input: unknown) => Promise<AgentAccountActionResult>;
export type AgentsActions = { invite: Act; lookup: Act; transition: Act; update: Act; removeMember: Act };
type Status = ShopAgentListItem["status"];
type Filter = Status | "ALL";
type Op = "approve" | "reject" | "block" | "suspend" | "reinstate" | "close" | "revoke" | "reissue";
type Ask = { op: Op; id: string; name: string; expectedUpdatedAt?: string };

const FILTERS: Filter[] = ["PENDING", "ACTIVE", "INVITED", "SUSPENDED", "CLOSED", "ALL"];
const PAYEES = ["TH_JURISTIC", "TH_PERSON", "TH_FOUNDATION", "FOREIGN"] as const;
const INPUT = "min-h-11 w-full min-w-0 rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 text-sm text-[color:var(--color-ink)] aria-[invalid=true]:border-[color:var(--color-danger)] disabled:border-dashed disabled:bg-[color:var(--color-surface-2)] disabled:text-[color:var(--color-muted)]";
const TBL_HIDE = "hidden min-[1200px]:table-cell";
const BUSY_CODES = ["VALIDATION", "FORBIDDEN", "NOT_FOUND", "BAD_STATE", "STALE", "CODE_TAKEN", "ALREADY_REGISTERED", "ALREADY_LINKED", "RATE_LIMITED", "BUSY"];

export function StatusChip({ status }: { status: Status }) {
  const t = useTranslations("trips");
  const cls =
    status === "ACTIVE"
      ? "bg-[color:var(--color-ink)] text-[color:var(--color-surface)] border-transparent"
      : status === "PENDING"
        ? "border-dashed border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] text-[color:var(--color-accent)]"
        : status === "INVITED"
          ? "border-[color:var(--color-ink)] text-[color:var(--color-ink)]"
          : status === "SUSPENDED"
            ? "bg-[color:var(--color-danger)] text-white border-transparent"
            : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]";
  return <span className={`inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full border-[1.5px] px-2.5 py-0.5 text-[13px] font-bold ${cls}`}>{t(`agentAccounts.status.${status}`)}</span>;
}

function Dialog({ title, busy, onClose, children }: { title: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null);
  useDialogFocus(box, { busy, onClose });
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onClick={() => !busy && onClose()}>
      <div ref={box} data-testid="trips-agent-account-dialog" role="dialog" aria-modal="true" aria-label={title} className="flex w-full max-w-md flex-col gap-3 rounded-2xl bg-[color:var(--color-surface)] p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-[16.5px] font-bold leading-snug">{title}</h3>
        {children}
      </div>
    </div>
  );
}

export default function AgentsAccounts(p: {
  unitSlug: string;
  unitName: string;
  items: ShopAgentListItem[];
  /** มีแถวเกินเพดานที่โหลด (ใบสมัคร PENDING โหลดครบเสมอ) — ตัวนับสถานะอื่นไม่แสดงเลข */
  truncated: boolean;
  selected: ShopAgentAccountDTO | null;
  selectedMissing: boolean;
  perms: AgentsPerms;
  tiers: { code: string; name: string }[];
  applyUrl: string;
  actions: AgentsActions;
}) {
  const t = useTranslations("trips");
  const router = useRouter();
  const D = useAlDates("Asia/Bangkok");
  const copier = useCopy();
  const [filter, setFilter] = useState<Filter>("ALL");
  const [q, setQ] = useState("");
  const [inviting, setInviting] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [askErr, setAskErr] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const base = `/app/u/${encodeURIComponent(p.unitSlug)}/trips/agents/accounts`;
  const readOnly = !p.perms.invite && !p.perms.approve && !p.perms.suspend && !p.perms.edit;
  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: p.items.length };
    for (const i of p.items) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [p.items]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const rank: Record<string, number> = { PENDING: 0, ACTIVE: 1, INVITED: 2, SUSPENDED: 3, CLOSED: 4 };
    return p.items
      .filter((i) => (filter === "ALL" || i.status === filter) && (!needle || [i.legalName, i.code, i.publicCode ?? ""].some((x) => x.toLowerCase().includes(needle))))
      .sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || b.updatedAt.localeCompare(a.updatedAt));
  }, [p.items, filter, q]);
  const errText = (code: string) => t(`agentAccounts.err.${BUSY_CODES.includes(code) ? code : "BUSY"}`);
  const panelOpen = inviting || !!p.selected || p.selectedMissing;
  const panelRef = useRef<HTMLElement | null>(null);
  const panelKey = inviting ? "invite" : (p.selected?.id ?? (p.selectedMissing ? "missing" : ""));
  useEffect(() => {
    // นักล่า H3: จอ < 1200 แผงอยู่ใต้รายการ ⇒ เลื่อนไปและโฟกัสแผงเมื่อเปิด/เปลี่ยน
    if (!panelKey || window.innerWidth >= 1200) return;
    panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    panelRef.current?.focus({ preventScroll: true });
  }, [panelKey]);
  /** แผงขวาเปิด ⇒ ตารางแคบลง: ซ่อนคอลัมน์ผู้รับเงิน/ใบอนุญาต/ทีมทุกขนาด (แบบ 1024) */
  const HIDE = panelOpen ? "hidden" : TBL_HIDE;
  const why = (i: ShopAgentListItem) =>
    i.status === "PENDING"
      ? t("agentAccounts.why.applied", { d: D.date(i.createdAt) })
      : i.status === "SUSPENDED"
        ? t("agentAccounts.why.suspended")
        : i.status === "CLOSED"
          ? t(`agentAccounts.why.${["REJECTED", "CLOSED_BY_SHOP", "INVITE_REVOKED", "WITHDRAWN", "IDENTITY_CLOSED"].includes(i.closeReason ?? "") ? (i.closeReason as string) : "other"}`)
          : "";
  const licenceText = (i: ShopAgentListItem) => (i.licenceWarnings.length ? t(`agentAccounts.licence.${i.licenceWarnings[0] === "LICENCE_EXPIRY_TOO_FAR" ? "LICENCE_EXPIRY_TOO_FAR" : "LICENCE_EXPIRED"}`) : "—");
  const codeLine = (i: ShopAgentListItem) => [i.code, i.publicCode].filter(Boolean).join(" · ");

  async function runAsk() {
    if (!ask || busy) return;
    setBusy(true);
    setAskErr(null);
    try {
      const r = await p.actions.transition({ op: ask.op, agentAccountId: ask.id, ...(ask.expectedUpdatedAt ? { expectedUpdatedAt: ask.expectedUpdatedAt } : {}) });
      if (r.ok) {
        setToast(t("agentAccounts.dlg.done"));
        setAsk(null);
        router.refresh();
      } else setAskErr(r.code === "BAD_STATE" || r.code === "STALE" || r.code === "NOT_FOUND" ? t("agentAccounts.dlg.badState") : errText(r.code));
    } catch {
      setAskErr(errText("BUSY"));
    } finally {
      setBusy(false);
    }
  }
  const openAsk = (a: Ask) => {
    setAskErr(null);
    setAsk(a);
  };

  const rowActions = (i: ShopAgentListItem, cls = "") => {
    const view = (label: string, primary = false) => (
      <Link href={`${base}?a=${encodeURIComponent(i.id)}`} scroll={false} className={`${primary ? AL_BTN_PRIMARY : AL_BTN} ${cls}`} data-testid="trips-agent-account-open">
        {label}
      </Link>
    );
    if (readOnly) return view(t("agentAccounts.act.viewOnly"));
    return (
      <>
        {i.status === "PENDING" ? view(p.perms.approve ? t("agentAccounts.act.review") : t("agentAccounts.act.viewOnly"), p.perms.approve) : null}
        {i.status === "ACTIVE" ? view(t("agentAccounts.act.view")) : null}
        {i.status === "ACTIVE" && p.perms.suspend ? (
          <button type="button" className={`${AL_BTN_DANGER} ${cls}`} onClick={() => openAsk({ op: "suspend", id: i.id, name: i.legalName })}>
            {t("agentAccounts.act.suspend")}
          </button>
        ) : null}
        {i.status === "INVITED" && p.perms.invite ? (
          <>
            <button type="button" className={`${AL_BTN} ${cls}`} onClick={() => openAsk({ op: "reissue", id: i.id, name: i.legalName })}>
              {t("agentAccounts.act.resend")}
            </button>
            <button type="button" className={`${AL_BTN_DANGER} ${cls}`} onClick={() => openAsk({ op: "revoke", id: i.id, name: i.legalName })}>
              {t("agentAccounts.act.revoke")}
            </button>
          </>
        ) : i.status === "INVITED" ? (
          view(t("agentAccounts.act.viewOnly"))
        ) : null}
        {i.status === "SUSPENDED" && p.perms.suspend ? (
          <>
            <button type="button" className={`${AL_BTN} ${cls}`} onClick={() => openAsk({ op: "reinstate", id: i.id, name: i.legalName })}>
              {t("agentAccounts.act.reinstate")}
            </button>
            <button type="button" className={`${AL_BTN_DANGER} ${cls}`} onClick={() => openAsk({ op: "close", id: i.id, name: i.legalName })}>
              {t("agentAccounts.act.close")}
            </button>
          </>
        ) : i.status === "SUSPENDED" ? (
          view(t("agentAccounts.act.viewOnly"))
        ) : null}
        {i.status === "CLOSED" ? view(t("agentAccounts.act.viewOnly")) : null}
      </>
    );
  };

  const dialogBody: Record<Op, string[]> = {
    reject: ["reject1", "reject2", "reject3"],
    suspend: ["suspend1", "suspend2", "suspend3", "suspend4"],
    reinstate: ["reinstate1", "reinstate2", "reinstate3"],
    close: ["close1", "close2", "close3"],
    revoke: ["revoke1", "revoke2"],
    block: ["block1", "block2"],
    reissue: ["resend1", "resend2"],
    approve: [],
  };
  const dlgKey = (op: Op) => (op === "reissue" ? "resend" : op);

  return (
    <div data-testid="trips-agent-accounts" data-readonly={readOnly ? "1" : "0"} className="flex min-w-0 flex-col gap-5">
      <AgentsSubNav unitSlug={p.unitSlug} active="accounts" />
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-[20px] font-bold leading-snug sm:text-[22px]">
            {t("agentAccounts.title")}
            {readOnly ? <span className="inline-flex items-center rounded-full border border-[color:var(--color-line)] px-3 py-0.5 text-[12.5px] font-normal text-[color:var(--color-ink-soft)]">{t("agentAccounts.ro.badge")}</span> : null}
          </h1>
          <p className={AL_SUB}>{t("agentAccounts.sub")}</p>
        </div>
        {p.perms.invite ? (
          <button
            type="button"
            data-testid="trips-agent-account-invite"
            className={`${AL_BTN_PRIMARY} w-full sm:w-auto`}
            onClick={() => {
              setInviting(true);
              if (p.selected || p.selectedMissing) router.replace(base, { scroll: false });
            }}
          >
            {t("agentAccounts.invite")}
          </button>
        ) : null}
      </div>
      {readOnly ? (
        <AlNote>
          <span>
            {t("agentAccounts.ro.note")}
            {p.perms.unitLimited ? ` · ${t("agentAccounts.ro.unitNote")}` : ""}
          </span>
        </AlNote>
      ) : counts.PENDING && p.perms.approve ? (
        <AlNote tone="accent" testid="trips-agent-accounts-pending">
          <b>{t("agentAccounts.pendingNote", { n: counts.PENDING })}</b>
          <span>{t("agentAccounts.pendingNoteSub")}</span>
        </AlNote>
      ) : null}
      {toast ? (
        <p role="status" className="rounded-xl bg-[color:var(--color-ink)] px-4 py-2.5 text-sm text-[color:var(--color-surface)]">
          {toast}
        </p>
      ) : null}

      <div className={`grid min-w-0 items-start gap-5 ${panelOpen ? "min-[1200px]:grid-cols-[minmax(0,1fr)_440px]" : ""}`}>
        {p.items.length === 0 ? (
          <EmptyState applyUrl={p.applyUrl} canInvite={p.perms.invite} onInvite={() => setInviting(true)} copier={copier} />
        ) : (
          <section className={AL_CARD} aria-label={t("agentAccounts.title")}>
            {!readOnly ? (
              <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                <div className={AL_SEG} role="group" aria-label={t("agentAccounts.filter.aria")}>
                  {FILTERS.map((f) => (
                    <button key={f} type="button" aria-pressed={filter === f} className={filter === f ? AL_SEG_ON : AL_SEG_OFF} onClick={() => setFilter(f)}>
                      {t(`agentAccounts.filter.${f}`)}
                      {!p.truncated || f === "PENDING" || f === "ALL" ? (
                        <span className={`ml-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 text-[11.5px] font-bold ${filter === f ? "border-[color:var(--color-ink)] bg-[color:var(--color-ink)] text-[color:var(--color-surface)]" : "border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]"}`}>{p.truncated && f === "ALL" ? `${counts.ALL}+` : (counts[f] ?? 0)}</span>
                      ) : null}
                    </button>
                  ))}
                </div>
                <input type="search" aria-label={t("agentAccounts.filter.search")} placeholder={t("agentAccounts.filter.search")} className={`${INPUT} min-w-0 flex-[1_1_100%] sm:min-w-[260px] sm:flex-[0_1_260px]`} value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
            ) : null}
            {p.truncated ? (
              <AlNote testid="trips-agent-accounts-truncated">
                <span>{t("agentAccounts.filter.truncated", { n: p.items.length })}</span>
              </AlNote>
            ) : null}
            {shown.length === 0 ? <p className={AL_SUB}>{t("agentAccounts.filter.noMatch")}</p> : null}
            {/* ตาราง (≥ 761 px) */}
            <table className="hidden w-full table-fixed border-collapse min-[761px]:table" data-testid="trips-agent-accounts-table">
              <thead>
                <tr className="border-b border-[color:var(--color-line)]">
                  <th className={`${AL_TH} ${panelOpen ? "w-[36%]" : "w-[24%]"}`}>{t("agentAccounts.cols.agency")}</th>
                  <th className={`${AL_TH} ${HIDE} w-[13%]`}>{t("agentAccounts.cols.payee")}</th>
                  <th className={`${AL_TH} ${panelOpen ? "w-[30%]" : "w-[22%]"}`}>{t("agentAccounts.cols.status")}</th>
                  <th className={`${AL_TH} ${HIDE} w-[14%]`}>{t("agentAccounts.cols.licence")}</th>
                  <th className={`${AL_TH} ${HIDE} w-[6%]`}>{t("agentAccounts.cols.team")}</th>
                  <th className={`${AL_TH} ${panelOpen ? "w-[13%]" : "w-[9%]"}`}>{t("agentAccounts.cols.updated")}</th>
                  <th className={`${AL_TH} text-right`}>{readOnly ? "" : t("agentAccounts.cols.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => (
                  <tr key={i.id} data-status={i.status} className={`border-b border-[color:var(--color-line)] ${p.selected?.id === i.id ? "bg-[color:var(--color-surface-2)]" : ""}`}>
                    <td className={AL_TD}>
                      <b className="block [overflow-wrap:anywhere]">{i.legalName}</b>
                      <small className={`${AL_MONO} block text-[color:var(--color-muted)]`}>{codeLine(i)}</small>
                    </td>
                    <td className={`${AL_TD} ${HIDE}`}>{t(`agentAccounts.payee.${PAYEES.find((x) => x === i.payeeType) ?? "TH_JURISTIC"}`)}</td>
                    <td className={AL_TD}>
                      <StatusChip status={i.status} />
                      {why(i) ? <small className={`mt-1 block text-[13px] ${i.status === "SUSPENDED" ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink-soft)]"}`}>{why(i)}</small> : null}
                    </td>
                    <td className={`${AL_TD} ${HIDE} ${i.licenceWarnings.length ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-muted)]"}`}>{licenceText(i)}</td>
                    <td className={`${AL_TD} ${HIDE}`}>{i.memberCount || "—"}</td>
                    <td className={`${AL_TD} whitespace-nowrap`}>{D.date(i.updatedAt).replace(/ \d{4}$/, "")}</td>
                    <td className={`${AL_TD} text-right`}>
                      <div className="flex flex-wrap justify-end gap-1.5">{rowActions(i, "!min-h-9 !px-3 !text-[13px] whitespace-nowrap")}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* การ์ด (≤ 760 px) */}
            <ul className="flex flex-col gap-2.5 min-[761px]:hidden" data-testid="trips-agent-accounts-cards">
              {shown.map((i) => (
                <li key={i.id} data-status={i.status} className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3">
                  <div className="flex items-start gap-2">
                    <b className="min-w-0 flex-1 text-[14.5px] [overflow-wrap:anywhere]">{i.legalName}</b>
                    <StatusChip status={i.status} />
                  </div>
                  <div className="grid grid-cols-[92px_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-[13px] text-[color:var(--color-ink-soft)]">
                    <span className="text-[color:var(--color-muted)]">{t("agentAccounts.rv.code")}</span>
                    <span className={AL_MONO}>{codeLine(i) || "—"}</span>
                    <span className="text-[color:var(--color-muted)]">{t("agentAccounts.cols.payee")}</span>
                    <span>{t(`agentAccounts.payee.${PAYEES.find((x) => x === i.payeeType) ?? "TH_JURISTIC"}`)}</span>
                    <span className="text-[color:var(--color-muted)]">{t("agentAccounts.cols.licence")}</span>
                    <span className={i.licenceWarnings.length ? "text-[color:var(--color-danger)]" : ""}>{licenceText(i)}</span>
                    <span className="text-[color:var(--color-muted)]">{t("agentAccounts.cols.updated")}</span>
                    <span>{D.date(i.updatedAt)}</span>
                  </div>
                  {why(i) ? <small className={`text-[13px] ${i.status === "SUSPENDED" ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink-soft)]"}`}>{why(i)}</small> : null}
                  <div className="flex flex-wrap gap-2 [&>*]:flex-1">{rowActions(i)}</div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {panelOpen ? (
          <aside ref={panelRef} tabIndex={-1} className={`${AL_CARD} outline-none min-[1200px]:shadow-[-8px_0_24px_rgba(10,10,10,0.06)]`} data-testid="trips-agent-account-panel">
            {inviting ? (
              <InvitePanel unitName={p.unitName} actions={p.actions} copier={copier} onClose={() => setInviting(false)} onDone={() => router.refresh()} />
            ) : p.selected ? (
              <DetailPanel key={`${p.selected.id}:${p.selected.updatedAt}`} a={p.selected} perms={p.perms} tiers={p.tiers} unitName={p.unitName} actions={p.actions} base={base} onAsk={openAsk} onToast={setToast} />
            ) : (
              <>
                <AlError text={t("agentAccounts.err.NOT_FOUND")} />
                <Link href={base} scroll={false} className={AL_BTN}>
                  {t("agentAccounts.rv.close")}
                </Link>
              </>
            )}
          </aside>
        ) : null}
      </div>

      {ask ? (
        <Dialog title={t(`agentAccounts.dlg.${dlgKey(ask.op)}`, { name: ask.name })} busy={busy} onClose={() => setAsk(null)}>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-[13.5px] text-[color:var(--color-ink-soft)]">
            {dialogBody[ask.op].map((k) => (
              <li key={k}>{t(`agentAccounts.dlg.${k}`)}</li>
            ))}
          </ul>
          <AlError text={askErr} />
          <div className="flex flex-wrap gap-2 [&>*]:flex-[1_1_140px]">
            {askErr ? (
              <button type="button" className={AL_BTN} onClick={() => window.location.reload()}>
                {t("agentAccounts.dlg.reload")}
              </button>
            ) : (
              <button type="button" className={AL_BTN} disabled={busy} onClick={() => setAsk(null)}>
                {t("agentAccounts.dlg.cancel")}
              </button>
            )}
            <button
              type="button"
              data-testid="trips-agent-account-confirm"
              disabled={busy || !!askErr}
              className={ask.op === "reinstate" || ask.op === "reissue" ? AL_BTN_PRIMARY : `${AL_BTN_PRIMARY} !border-[color:var(--color-danger)] !bg-[color:var(--color-danger)]`}
              onClick={() => void runAsk()}
            >
              {t(`agentAccounts.dlg.${dlgKey(ask.op)}Btn`)}
            </button>
          </div>
        </Dialog>
      ) : null}
    </div>
  );
}

type Copier = ReturnType<typeof useCopy>;

function EmptyState({ applyUrl, canInvite, onInvite, copier }: { applyUrl: string; canInvite: boolean; onInvite: () => void; copier: Copier }) {
  const t = useTranslations("trips");
  return (
    <section className={`${AL_CARD} items-center border-dashed text-center`} data-testid="trips-agent-accounts-empty">
      <b className="text-base">{t("agentAccounts.empty.title")}</b>
      <p className={AL_SUB}>{t("agentAccounts.empty.sub")}</p>
      <div className="grid w-full max-w-[960px] grid-cols-1 gap-3 text-left min-[1200px]:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3.5 text-[13.5px] text-[color:var(--color-ink-soft)]">
          <b className="text-[14.5px] text-[color:var(--color-ink)]">{t("agentAccounts.empty.w1")}</b>
          <span>{t("agentAccounts.empty.w1b")}</span>
          {canInvite ? (
            <button type="button" className={`${AL_BTN_PRIMARY} w-fit`} onClick={onInvite}>
              {t("agentAccounts.invite")}
            </button>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3.5 text-[13.5px] text-[color:var(--color-ink-soft)]">
          <b className="text-[14.5px] text-[color:var(--color-ink)]">{t("agentAccounts.empty.w2")}</b>
          <span>{t("agentAccounts.empty.w2b")}</span>
        </div>
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-[color:var(--color-line)] p-3.5 text-[13.5px] text-[color:var(--color-ink-soft)]">
          <b className="text-[14.5px] text-[color:var(--color-ink)]">{t("agentAccounts.empty.w3")}</b>
          <span>{t("agentAccounts.empty.w3b")}</span>
          {applyUrl ? (
            <>
              <code className={`${AL_MONO} block rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2.5 py-1.5`}>{applyUrl.replace(/^https?:\/\//, "")}</code>
              <button type="button" className={`${AL_BTN} w-fit`} onClick={() => copier.copy("apply", applyUrl)}>
                {copier.copied("apply") === "yes" ? t("agentAccounts.inv.copied") : t("agentAccounts.empty.copyApply")}
              </button>
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}

const newKey = () => `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

function InvitePanel({ unitName, actions, copier, onClose, onDone }: { unitName: string; actions: AgentsActions; copier: Copier; onClose: () => void; onDone: () => void }) {
  const t = useTranslations("trips");
  const D = useAlDates("Asia/Bangkok");
  const [mode, setMode] = useState<"EMAIL" | "CODE">("EMAIL");
  const [email, setEmail] = useState("");
  const [pub, setPub] = useState("");
  const [found, setFound] = useState<null | { name: string } | "none">(null);
  const [legalName, setLegalName] = useState("");
  const [payee, setPayee] = useState<(typeof PAYEES)[number]>("TH_JURISTIC");
  const [code, setCode] = useState("");
  const [units, setUnits] = useState<"ALL" | "UNIT">("ALL");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | { url: string | null; until: string; masked: string | null; name: string }>(null);
  const key = useRef(newKey());
  const errText = (c: string) => t(`agentAccounts.err.${BUSY_CODES.includes(c) ? c : "BUSY"}`);

  async function find() {
    setBusy(true);
    setErr({});
    try {
      const r = await actions.lookup({ publicCode: pub });
      if (!r.ok) setErr({ form: errText(r.code) });
      else if (r.identity) {
        setFound({ name: r.identity.displayName });
        if (!legalName) setLegalName(r.identity.displayName);
      } else setFound("none");
    } finally {
      setBusy(false);
    }
  }
  async function send() {
    const e: Record<string, string> = {};
    if (mode === "EMAIL" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) e.email = t("agentAccounts.err.email");
    if (mode === "CODE" && !(found && found !== "none")) e.pub = t("agentAccounts.inv.notFound");
    if (!legalName.trim()) e.legalName = t("agentAccounts.err.required");
    if (code.trim() && !/^[A-Za-z0-9][A-Za-z0-9_-]{1,15}$/.test(code.trim())) e.code = t("agentAccounts.err.shortCode");
    setErr(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await actions.invite({ mode, email: email.trim().toLowerCase(), publicCode: pub.trim(), legalName: legalName.trim(), payeeType: payee, code: code.trim().toUpperCase(), units, idempotencyKey: key.current });
      if (!r.ok) {
        if (r.code === "CODE_TAKEN") setErr({ code: errText(r.code) });
        else setErr({ form: errText(r.code) });
        return;
      }
      setDone({ url: r.inviteUrl ?? null, until: r.inviteExpiresAt ? D.date(r.inviteExpiresAt) : "", masked: r.maskedTo ?? null, name: found && found !== "none" ? found.name : legalName });
      onDone();
    } catch {
      setErr({ form: errText("BUSY") });
    } finally {
      setBusy(false);
    }
  }

  const head = (title: string) => (
    <div className="flex items-center gap-2">
      <h2 className="text-[17px] font-bold">{title}</h2>
      <button type="button" aria-label={t("agentAccounts.inv.close")} className="ml-auto grid h-9 w-9 place-items-center rounded-lg text-xl text-[color:var(--color-muted)]" onClick={onClose}>
        ×
      </button>
    </div>
  );
  if (done) {
    const shortUrl = done.url ? `${done.url.slice(0, done.url.indexOf("#") + 1).replace(/^https?:\/\//, "")}••••••••••••••` : null;
    return (
      <div className="flex flex-col gap-3" data-testid="trips-agent-invite-done">
        {head(t("agentAccounts.inv.doneTitle"))}
        <p className="text-[13.5px] text-[color:var(--color-ink-soft)]">{done.masked ? t("agentAccounts.inv.doneEmail", { masked: done.masked, date: done.until }) : t("agentAccounts.inv.doneCode", { name: done.name, date: done.until })}</p>
        {done.url && shortUrl ? (
          <>
            <code className={`${AL_MONO} block rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-2.5 py-2`} data-testid="trips-agent-invite-url">
              {shortUrl}
            </code>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={AL_BTN_PRIMARY} onClick={() => copier.copy("invite", done.url ?? "")}>
                {copier.copied("invite") === "yes" ? t("agentAccounts.inv.copied") : t("agentAccounts.inv.copy")}
              </button>
              <button type="button" className={AL_BTN} onClick={onClose}>
                {t("agentAccounts.inv.done")}
              </button>
            </div>
            <p className={AL_SUB}>{t("agentAccounts.inv.keyWarn")}</p>
          </>
        ) : (
          <button type="button" className={`${AL_BTN} w-fit`} onClick={onClose}>
            {t("agentAccounts.inv.done")}
          </button>
        )}
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      {head(mode === "EMAIL" ? t("agentAccounts.inv.title") : t("agentAccounts.inv.byCode").replace(/^/, `${t("agentAccounts.inv.title")} · `))}
      <div className={`${AL_SEG} w-full`} role="group">
        {(["EMAIL", "CODE"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={mode === m} className={mode === m ? AL_SEG_ON : AL_SEG_OFF} onClick={() => setMode(m)}>
            {m === "EMAIL" ? t("agentAccounts.inv.byEmail") : t("agentAccounts.inv.byCode")}
          </button>
        ))}
      </div>
      {mode === "EMAIL" ? (
        <label className="block">
          <span className={AL_LBL}>{t("agentAccounts.inv.email")}</span>
          <input type="email" autoComplete="off" className={INPUT} value={email} aria-invalid={!!err.email} onChange={(e) => setEmail(e.target.value)} maxLength={320} />
          <span className={`${AL_SUB} mt-1 block text-[12.5px]`}>{t("agentAccounts.inv.emailHelp")}</span>
          <AlError text={err.email ?? null} />
        </label>
      ) : (
        <div>
          <span className={AL_LBL}>{t("agentAccounts.inv.code")}</span>
          <div className="flex gap-2">
            <input
              className={`${INPUT} font-mono uppercase`}
              aria-label={t("agentAccounts.inv.code")}
              value={pub}
              aria-invalid={!!err.pub}
              maxLength={16}
              placeholder="AG-XXXXXX"
              onChange={(e) => {
                setPub(e.target.value.toUpperCase());
                setFound(null);
              }}
            />
            <button type="button" className={AL_BTN} disabled={busy || !pub.trim()} onClick={() => void find()}>
              {t("agentAccounts.inv.find")}
            </button>
          </div>
          <div className="mt-2">
            {found === "none" ? <AlError text={t("agentAccounts.inv.notFound")} /> : null}
            {found && found !== "none" ? (
              <AlNote>
                <b>{t("agentAccounts.inv.found", { name: found.name })}</b>
                <span>{t("agentAccounts.inv.foundSub")}</span>
              </AlNote>
            ) : null}
            {!found ? <AlError text={err.pub ?? null} /> : null}
          </div>
        </div>
      )}
      <label className="block">
        <span className={AL_LBL}>{t("agentAccounts.inv.legalName")}</span>
        <input className={INPUT} value={legalName} aria-invalid={!!err.legalName} maxLength={200} onChange={(e) => setLegalName(e.target.value)} />
        <AlError text={err.legalName ?? null} />
      </label>
      <div className="grid grid-cols-1 gap-3 min-[761px]:grid-cols-2">
        <label className="block">
          <span className={AL_LBL}>{t("agentAccounts.inv.payeeType")}</span>
          <select className={AL_SELECT} value={payee} onChange={(e) => setPayee(e.target.value as (typeof PAYEES)[number])}>
            {PAYEES.map((x) => (
              <option key={x} value={x}>
                {t(`agentAccounts.payee.${x}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={AL_LBL}>
            {t("agentAccounts.inv.shortCode")} <span className="font-normal text-[color:var(--color-muted)]">({t("agentAccounts.optional")})</span>
          </span>
          <input className={`${INPUT} uppercase`} value={code} aria-invalid={!!err.code} maxLength={16} onChange={(e) => setCode(e.target.value.toUpperCase())} />
          <AlError text={err.code ?? null} />
        </label>
      </div>
      <label className="block">
        <span className={AL_LBL}>{t("agentAccounts.inv.units")}</span>
        <select className={AL_SELECT} value={units} onChange={(e) => setUnits(e.target.value === "UNIT" ? "UNIT" : "ALL")}>
          <option value="ALL">{t("agentAccounts.inv.unitsAll")}</option>
          <option value="UNIT">{t("agentAccounts.inv.unitsThis", { unit: unitName })}</option>
        </select>
      </label>
      <AlError text={err.form ?? null} />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={AL_BTN} onClick={onClose}>
          {t("agentAccounts.inv.cancel")}
        </button>
        <button type="submit" className={AL_BTN_PRIMARY} disabled={busy}>
          {t("agentAccounts.inv.send")}
        </button>
      </div>
    </form>
  );
}

function Kv({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-[color:var(--color-muted)]">{k}</dt>
          <dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function DetailPanel({
  a,
  perms,
  tiers,
  unitName,
  actions,
  base,
  onAsk,
  onToast,
}: {
  a: ShopAgentAccountDTO;
  perms: AgentsPerms;
  tiers: { code: string; name: string }[];
  unitName: string;
  actions: AgentsActions;
  base: string;
  onAsk: (x: Ask) => void;
  onToast: (s: string) => void;
}) {
  const t = useTranslations("trips");
  const router = useRouter();
  const D = useAlDates("Asia/Bangkok");
  const [apCode, setApCode] = useState(a.code ?? "");
  const [apTier, setApTier] = useState("");
  const [apUnits, setApUnits] = useState<"ALL" | "UNIT">(a.unitIds.length ? "UNIT" : "ALL");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const errText = (c: string) => t(`agentAccounts.err.${BUSY_CODES.includes(c) ? c : "BUSY"}`);
  const name = a.legalName;
  const payee = t(`agentAccounts.payee.${PAYEES.find((x) => x === a.payeeType) ?? "TH_JURISTIC"}`);
  const c = a.contact;
  const contactLine = [c.name, c.phone, c.lineId ? `LINE ${c.lineId}` : null].filter(Boolean).join(" · ") || t("agentAccounts.rv.none");
  const licenceLine = a.licence.no ? `${a.licence.no}${a.licence.expiry ? ` · ${D.date(`${a.licence.expiry}T12:00:00Z`)}` : ""}` : t("agentAccounts.licence.none");
  const warn = a.licence.warnings.find((w) => w === "LICENCE_EXPIRED" || w === "LICENCE_EXPIRY_TOO_FAR");
  const source = c.source === "APPLY" ? t("agentAccounts.rv.sourceApply", { d: D.date(a.createdAt) }) : t("agentAccounts.rv.sourceInvite", { d: D.date(a.createdAt) });

  async function approve() {
    setBusy(true);
    setErr(null);
    try {
      const r = await actions.transition({ op: "approve", agentAccountId: a.id, expectedUpdatedAt: a.updatedAt, code: apCode.trim().toUpperCase(), units: apUnits, ...(apTier && perms.tier ? { tierCode: apTier } : {}) });
      if (!r.ok) {
        setErr(r.code === "STALE" || r.code === "BAD_STATE" ? t("agentAccounts.dlg.badState") : errText(r.code));
        return;
      }
      onToast(r.warn === "TIER" ? t("agentAccounts.ap.tierFail") : t("agentAccounts.ap.done", { name }));
      router.refresh();
    } catch {
      setErr(errText("BUSY"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4" data-testid="trips-agent-account-detail" data-status={a.status}>
      <div className="flex items-start gap-2">
        <h2 className="flex min-w-0 flex-1 flex-wrap items-center gap-2 text-[17px] font-bold">
          <span className="[overflow-wrap:anywhere]">{name}</span>
          <StatusChip status={a.status} />
        </h2>
        <Link href={base} scroll={false} aria-label={t("agentAccounts.rv.close")} className="grid h-9 w-9 place-items-center rounded-lg text-xl text-[color:var(--color-muted)]">
          ×
        </Link>
      </div>
      <Kv
        rows={[
          [t("agentAccounts.rv.source"), source],
          [t("agentAccounts.rv.agencyCode"), <span key="c" className={AL_MONO}>{[a.code, a.identity?.publicCode].filter(Boolean).join(" · ") || t("agentAccounts.rv.none")}</span>],
          [t("agentAccounts.rv.payee"), `${payee}${a.vatRegistered ? ` · ${t("agentAccounts.rv.vat")}` : ""}`],
          [
            t("agentAccounts.rv.taxId"),
            a.taxIdLast4 ? (
              <span key="tx" className="flex flex-wrap items-center gap-1.5">
                <span className={AL_MONO}>•••••••••{a.taxIdLast4}</span>
                {a.branchCode ? <span>· {t("agentAccounts.rv.branch", { b: a.branchCode })}</span> : null}
                <span className="rounded-full border border-[color:var(--color-line)] px-2 text-[12px] text-[color:var(--color-ink-soft)]">{t("agentAccounts.rv.selfDeclared")}</span>
              </span>
            ) : (
              t("agentAccounts.rv.none")
            ),
          ],
          [t("agentAccounts.rv.contact"), contactLine],
          [t("agentAccounts.rv.email"), c.email ?? t("agentAccounts.rv.none")],
          [t("agentAccounts.rv.licence"), <span key="l" className={warn ? "text-[color:var(--color-danger)]" : ""}>{licenceLine}</span>],
          [t("agentAccounts.rv.notice"), c.consentVersion ? t("agentAccounts.rv.noticeVal", { version: c.consentVersion, d: c.consentAt ? D.date(c.consentAt) : "" }) : t("agentAccounts.rv.none")],
          ...(a.approvedAt ? ([[t("agentAccounts.rv.approved"), D.date(a.approvedAt)]] as [string, ReactNode][]) : []),
          ...(a.crm?.name ? ([[t("agentAccounts.rv.crm"), t("agentAccounts.rv.crmVal", { name: a.crm.name })]] as [string, ReactNode][]) : []),
        ]}
      />
      {warn ? (
        <AlNote tone="danger">
          <b>{t(`agentAccounts.licenceWarn.${warn}`)}</b>
          <span>{t(`agentAccounts.licenceWarn.${warn}_sub`)}</span>
        </AlNote>
      ) : null}

      {a.status === "PENDING" && perms.approve ? (
        <section className="flex flex-col gap-3 border-t border-[color:var(--color-line)] pt-4" data-testid="trips-agent-account-approve">
          <h3 className={AL_H2}>{t("agentAccounts.ap.title")}</h3>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={AL_LBL}>{t("agentAccounts.ap.code")}</span>
              <input className={`${INPUT} uppercase`} value={apCode} maxLength={16} onChange={(e) => setApCode(e.target.value.toUpperCase())} />
            </label>
            {perms.tier ? (
            <label className="block">
              <span className={AL_LBL}>{t("agentAccounts.ap.tier")}</span>
              <select className={AL_SELECT} value={apTier} onChange={(e) => setApTier(e.target.value)}>
                <option value="">{t("agentAccounts.ap.tierNone")}</option>
                {tiers.map((x) => (
                  <option key={x.code} value={x.code}>
                    {x.name || x.code}
                  </option>
                ))}
              </select>
            </label>
            ) : (
              <div className="block">
                <span className={AL_LBL}>{t("agentAccounts.ap.tier")}</span>
                <p className={`${AL_SUB} text-[12.5px]`} data-testid="trips-agent-account-tier-locked">{t("agentAccounts.ap.tierNoPerm")}</p>
              </div>
            )}
          </div>
          <label className="block">
            <span className={AL_LBL}>{t("agentAccounts.ap.units")}</span>
            <select className={AL_SELECT} value={apUnits} onChange={(e) => setApUnits(e.target.value === "UNIT" ? "UNIT" : "ALL")}>
              <option value="ALL">{t("agentAccounts.inv.unitsAll")}</option>
              <option value="UNIT">{t("agentAccounts.inv.unitsThis", { unit: unitName })}</option>
            </select>
          </label>
          <p className={`${AL_SUB} text-[12.5px]`}>{t("agentAccounts.ap.help")}</p>
          <AlError text={err} />
          <button type="button" className={`${AL_BTN_PRIMARY} w-full`} disabled={busy} onClick={() => void approve()} data-testid="trips-agent-account-approve-btn">
            {t("agentAccounts.ap.approve")}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className={AL_BTN_DANGER} onClick={() => onAsk({ op: "reject", id: a.id, name, expectedUpdatedAt: a.updatedAt })}>
              {t("agentAccounts.ap.reject")}
            </button>
            {perms.suspend ? (
              <button type="button" className={AL_BTN_DANGER} onClick={() => onAsk({ op: "block", id: a.id, name, expectedUpdatedAt: a.updatedAt })}>
                {t("agentAccounts.ap.block")}
              </button>
            ) : null}
          </div>
          <p className={`${AL_SUB} text-[12.5px]`}>{t("agentAccounts.ap.foot")}</p>
        </section>
      ) : a.status === "PENDING" ? (
        <AlNote>{t("agentAccounts.ro.pendingWho")}</AlNote>
      ) : null}

      {a.status === "INVITED" && a.invite ? (
        <AlNote>{a.invite.expired ? t("agentAccounts.why.inviteExpired") : t("agentAccounts.why.invitedUntil", { d: a.invite.expiresAt ? D.date(a.invite.expiresAt) : "" })}</AlNote>
      ) : null}

      {(a.status === "ACTIVE" || a.status === "SUSPENDED") && perms.suspend ? (
        <div className="flex flex-wrap gap-2">
          {a.status === "ACTIVE" ? (
            <button type="button" className={AL_BTN_DANGER} onClick={() => onAsk({ op: "suspend", id: a.id, name })}>
              {t("agentAccounts.act.suspend")}
            </button>
          ) : (
            <button type="button" className={AL_BTN} onClick={() => onAsk({ op: "reinstate", id: a.id, name })}>
              {t("agentAccounts.act.reinstate")}
            </button>
          )}
          <button type="button" className={AL_BTN_DANGER} onClick={() => onAsk({ op: "close", id: a.id, name })}>
            {t("agentAccounts.act.close")}
          </button>
        </div>
      ) : null}

      {a.status !== "INVITED" ? <TeamList a={a} canEdit={perms.edit} actions={actions} /> : null}
      {a.status !== "CLOSED" && a.status !== "PENDING" && perms.edit ? <EditForm a={a} canMoney={perms.money} actions={actions} onSaved={() => onToast(t("agentAccounts.ed.saved"))} /> : null}
    </div>
  );
}

function TeamList({ a, canEdit, actions }: { a: ShopAgentAccountDTO; canEdit: boolean; actions: AgentsActions }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const roleOf = (r: string) => (["OWNER", "ADMIN", "SALES", "ACCOUNTING"].includes(r) ? t(`agentAccounts.role.${r}`) : r);
  return (
    <section className="flex flex-col gap-1 border-t border-[color:var(--color-line)] pt-4" aria-label={t("agentAccounts.team.title")}>
      <h3 className="text-[12.5px] font-bold text-[color:var(--color-muted)]">{t("agentAccounts.team.title")}</h3>
      {a.members.length === 0 ? <p className={AL_SUB}>{t("agentAccounts.team.empty")}</p> : null}
      <ul className="flex flex-col">
        {a.members.map((m) => (
          <li key={m.memberId} className="flex min-w-0 items-center gap-2 border-t border-[color:var(--color-line)] py-2.5 first:border-t-0">
            <span className="min-w-0 flex-1">
              <b className="block text-sm font-semibold [overflow-wrap:anywhere]">{m.displayName}</b>
              {!m.active ? <small className="block text-[12.5px] text-[color:var(--color-muted)]">{t("agentAccounts.team.disabled")}</small> : null}
            </span>
            <span className="rounded-md border border-[color:var(--color-line)] px-2 text-[12px] text-[color:var(--color-ink-soft)]">{roleOf(m.role)}</span>
            {!m.active && canEdit ? (
              <button
                type="button"
                className={`${AL_BTN} !min-h-9 !px-3 !text-[13px]`}
                onClick={async () => {
                  setErr(null);
                  const r = await actions.removeMember({ agentAccountId: a.id, memberId: m.memberId });
                  if (r.ok) router.refresh();
                  else setErr(t(`agentAccounts.err.${BUSY_CODES.includes(r.code) ? r.code : "BUSY"}`));
                }}
              >
                {t("agentAccounts.team.remove")}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <AlError text={err} />
    </section>
  );
}

function EditForm({ a, canMoney, actions, onSaved }: { a: ShopAgentAccountDTO; canMoney: boolean; actions: AgentsActions; onSaved: () => void }) {
  const t = useTranslations("trips");
  const router = useRouter();
  const init = {
    legalName: a.legalName,
    code: a.code ?? "",
    name: a.contact.name ?? "",
    phone: a.contact.phone ?? "",
    email: a.contact.email ?? "",
    lineId: a.contact.lineId ?? "",
    licenceNo: a.licence.no ?? "",
    licenceExpiry: a.licence.expiry ?? "",
    payeeType: a.payeeType,
    taxId: "",
    bank: "",
  };
  const [v, setV] = useState(init);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ form?: string; code?: string; stale?: boolean; field?: string }>({});
  const set = (k: keyof typeof init) => (e: { target: { value: string } }) => setV((o) => ({ ...o, [k]: e.target.value }));

  async function save() {
    const patch: Record<string, unknown> = {};
    if (v.legalName !== init.legalName) patch.legalName = v.legalName;
    if (v.code !== init.code) patch.code = v.code;
    if (v.licenceNo !== init.licenceNo) patch.licenceNo = v.licenceNo;
    if (v.licenceExpiry !== init.licenceExpiry) patch.licenceExpiry = v.licenceExpiry;
    if (v.name !== init.name || v.phone !== init.phone || v.email !== init.email || v.lineId !== init.lineId) patch.contact = { name: v.name, phone: v.phone, email: v.email, lineId: v.lineId };
    if (canMoney && v.payeeType !== init.payeeType) patch.payeeType = v.payeeType;
    if (canMoney && v.taxId.trim()) patch.taxId = v.taxId;
    if (canMoney && v.bank.trim()) patch.bankAccount = v.bank;
    if (!Object.keys(patch).length) {
      setErr({ form: t("agentAccounts.ed.nothing") });
      return;
    }
    setBusy(true);
    setErr({});
    try {
      const r = await actions.update({ agentAccountId: a.id, expectedUpdatedAt: a.updatedAt, patch });
      if (r.ok) {
        onSaved();
        router.refresh();
      } else if (r.code === "STALE") setErr({ stale: true });
      else if (r.code === "CODE_TAKEN") setErr({ code: t("agentAccounts.ed.CODE_TAKEN") });
      else if (r.code === "VALIDATION" && r.reason?.startsWith("FIELD:")) setErr({ field: r.reason.slice(6), form: t("agentAccounts.ed.fieldBad") });
      else setErr({ form: t(`agentAccounts.err.${BUSY_CODES.includes(r.code) ? r.code : "BUSY"}`) });
    } catch {
      setErr({ form: t("agentAccounts.err.BUSY") });
    } finally {
      setBusy(false);
    }
  }
  const MAX: Partial<Record<keyof typeof init, number>> = { legalName: 200, code: 16, name: 120, phone: 40, email: 320, lineId: 64, licenceNo: 40, taxId: 40, bank: 40 };
  const field = (k: keyof typeof init, label: string, o: { type?: string; invalid?: string; disabled?: boolean; ph?: string } = {}) => (
    <label className="block min-w-0">
      <span className={AL_LBL}>{label}</span>
      <input className={INPUT} type={o.type ?? "text"} value={v[k]} disabled={o.disabled} placeholder={o.ph} maxLength={MAX[k]} aria-invalid={!!o.invalid || err.field === k} autoComplete="off" onChange={set(k)} />
      <AlError text={o.invalid ?? null} />
    </label>
  );
  return (
    <form
      className="flex flex-col gap-3 border-t border-[color:var(--color-line)] pt-4"
      noValidate
      data-testid="trips-agent-account-edit"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <h3 className={AL_H2}>{t("agentAccounts.ed.title")}</h3>
      {err.stale ? <AlError text={t("agentAccounts.ed.STALE")} /> : null}
      {field("legalName", t("agentAccounts.ed.legalName"))}
      <div className="grid grid-cols-2 gap-3">
        {field("code", t("agentAccounts.ed.code"), { invalid: err.code })}
        {field("name", t("agentAccounts.ed.contact"))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {field("phone", t("agentAccounts.ed.phone"), { type: "tel" })}
        {field("lineId", "LINE ID")}
      </div>
      {field("email", t("agentAccounts.ed.email"), { type: "email" })}
      <div className="grid grid-cols-2 gap-3">
        {field("licenceNo", t("agentAccounts.ed.licenceNo"))}
        {field("licenceExpiry", t("agentAccounts.ed.licenceExpiry"), { type: "date" })}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--color-line)] pt-3 text-[12.5px] font-bold text-[color:var(--color-muted)]">
        {t("agentAccounts.ed.money")}
        {!canMoney ? <span className="rounded-md border border-dashed border-[color:var(--color-line)] px-1.5 font-normal">{t("agentAccounts.ed.moneyLock")}</span> : null}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block min-w-0">
          <span className={AL_LBL}>{t("agentAccounts.ed.payeeType")}</span>
          <select className={`${AL_SELECT} disabled:border-dashed disabled:bg-[color:var(--color-surface-2)] disabled:text-[color:var(--color-muted)]`} value={v.payeeType} disabled={!canMoney} onChange={set("payeeType")}>
            {PAYEES.map((x) => (
              <option key={x} value={x}>
                {t(`agentAccounts.payee.${x}`)}
              </option>
            ))}
          </select>
        </label>
        {field("taxId", t("agentAccounts.ed.taxId"), { disabled: !canMoney, ph: a.taxIdLast4 ? `•••••••••${a.taxIdLast4}` : "" })}
      </div>
      {field("bank", t("agentAccounts.ed.bank"), { disabled: !canMoney, ph: a.bankLast4 ? `•••• ${a.bankLast4}` : "" })}
      <AlError text={err.form ?? null} />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className={AL_BTN} onClick={() => window.location.reload()}>
          {t("agentAccounts.ed.reload")}
        </button>
        <button type="submit" className={AL_BTN_PRIMARY} disabled={busy}>
          {t("agentAccounts.ed.save")}
        </button>
      </div>
    </form>
  );
}
