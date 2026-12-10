"use client";
// TRIPS L1.2 b1 ▸ ประวัติเวอร์ชัน + ทริปที่ยังไม่ย้าย + ทริปที่ตรึงไว้ + เลิกใช้เวอร์ชัน (ภาพ 09b-publish B7 #4 #6 · getVessel · repointDepartures · retireVersion)
//   ป้าย: ใช้อยู่วันนี้ · รอวันเริ่มใช้ · ร่าง · เลิกใช้แล้ว · ใช้ก่อนหน้า — เลิกใช้ผังที่ใช้วันนี้ไม่ได้ (ปุ่มปิด + เหตุผล · VERSION_STILL_CURRENT)
//   ทริปค้าง: บริการให้จำนวน (staleDepartureCount รวมทริปตรึง) + ย้ายแบบชุดไม่ระบุ id (ไม่รวมทริปตรึง) · รายการทริปที่ตรึงมาจากผลเผยแพร่ในหน้านี้ (บริการยังไม่มีตัวอ่านรายการตรึง — จดในรายงาน)
//   RETIRE_BLOCKED ⇒ ทริป + การจองที่ขวาง + ทางไปต่อ (มติภาพ B7 #6)
import { useState } from "react";
import { useTranslations } from "next-intl";
import { repointDeparturesAction, retireVersionAction } from "@/lib/modules/trips/liveaboard/deckplan-actions";
import { type DeckPlanPageVM, type VerVM } from "./DeckPlanParts";
import { impactOf, useAffRows, type ImpactEntry } from "./DeckPlanPublish";
import { BTN, BTN_DANGER, BTN_PRIMARY, ErrBox, Icon, Tag, VDialog, V_EDIT, V_H2, isFail, newIdemKey, useAct, useDate, useName } from "./VesselParts";

function RetireDialog({ unitSlug, page, ver, onClose, onDone }: { unitSlug: string; page: DeckPlanPageVM; ver: VerVM; onClose: () => void; onDone: (m: string) => void }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const d = useDate();
  const a = useAct();
  const affRows = useAffRows(page.berthCodes, "retire");
  const name = nm(page.vessel.name, page.vessel.code);
  const [blocked, setBlocked] = useState<{ ids: string[]; entries: ImpactEntry[] } | null>(null);
  const go = async () => {
    const r = await a.run("retire", () => retireVersionAction(unitSlug, { versionId: ver.id, idempotencyKey: newIdemKey("dpret") }));
    if (isFail(r)) {
      if (r.code === "RETIRE_BLOCKED") {
        a.setFail(null);
        const ids = Array.isArray(r.details?.departureIds) ? r.details.departureIds.map(String) : [];
        setBlocked({ ids, entries: impactOf(r.details?.report, null).entries });
      }
      return;
    }
    onDone(t("retire.done", { v: ver.version, n: r.repointedBack.length }));
  };
  const busy = a.busy !== null;
  if (blocked) {
    const firstBooking = blocked.entries.flatMap((e) => e.affected).find((x) => x.bookingId && x.bookingNo);
    return (
      <VDialog
        testid="trips-deckplan-retire-blocked"
        title={t("retire.blockedTitle", { v: ver.version, name })}
        onClose={onClose}
        footer={
          <>
            <span />
            <span className="flex flex-wrap justify-end gap-2">
              <button type="button" className={BTN} onClick={onClose}>
                {t("common.close")}
              </button>
              {firstBooking ? (
                <a href={`/app/u/${unitSlug}/trips/bookings?b=${encodeURIComponent(firstBooking.bookingId!)}`} className={BTN}>
                  {t("retire.openBooking", { no: firstBooking.bookingNo! })}
                </a>
              ) : null}
            </span>
          </>
        }
      >
        <p className="text-sm text-[color:var(--color-ink-soft)]">{t("retire.body")}</p>
        <div className="rounded-xl border border-[color:var(--color-danger)] px-4 py-3">
          <b className="flex items-center gap-2 text-sm text-[color:var(--color-danger)]">
            <Icon name="warn" /> {blocked.entries.length ? t("retire.blockedHead", { n: blocked.ids.length }) : t("retire.blockedNoTarget", { n: blocked.ids.length })}
          </b>
          <ul className="mt-1 flex flex-col gap-1 pl-6 text-[13px] text-[color:var(--color-ink-soft)]">
            {blocked.entries.length
              ? blocked.entries.map((e) => (
                  <li key={e.departureId}>
                    {t("retire.row", { date: d(e.localDate, true), detail: affRows(e.affected).map((r) => `${r.where} · ${r.what}`).join(" · ") || t("publish.integrity") })}
                  </li>
                ))
              : blocked.ids.slice(0, 5).map((id) => <li key={id}>{t("retire.rowNoDate", { id })}</li>)}
          </ul>
        </div>
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-[color:var(--color-ink)]">
          <li>{t("retire.next1")}</li>
          {ver.label === "pending" ? <li>{t("retire.next2", { v: ver.version, date: d(ver.eff) })}</li> : null}
        </ul>
      </VDialog>
    );
  }
  return (
    <VDialog
      testid="trips-deckplan-retire-dialog"
      width="sm"
      busy={busy}
      title={t("retire.title", { v: ver.version, name })}
      onClose={onClose}
      footer={
        <>
          <span className="text-[13px] text-[color:var(--color-muted)]">{t("retire.irreversible")}</span>
          <span className="flex flex-wrap justify-end gap-2">
            <button type="button" className={BTN} disabled={busy} onClick={onClose}>
              {t("common.cancel")}
            </button>
            <button type="button" data-testid="trips-deckplan-retire-confirm" className={`${BTN_DANGER} font-bold`} disabled={busy} onClick={() => void go()}>
              {busy ? t("common.working") : t("retire.confirm", { v: ver.version })}
            </button>
          </span>
        </>
      }
    >
      <p className="text-sm text-[color:var(--color-ink-soft)]">{t("retire.body")}</p>
      <ErrBox fail={a.fail} />
    </VDialog>
  );
}

/** ทริปที่ตรึงไว้ผังเดิม (ถาวร · getVessel().pinnedDepartures) — ย้ายทีละทริปเมื่อไม่มีคนในเตียงที่เปลี่ยนแล้ว (stillImpacted=false) · ปิด = บอกเหตุผล */
export function PinnedTrips({ unitSlug, page }: { unitSlug: string; page: DeckPlanPageVM }) {
  const t = useTranslations("trips.vessels");
  const d = useDate();
  const a = useAct();
  const [st, setSt] = useState<Record<string, "moved" | "IMPACT" | "INTEGRITY" | "OTHER_VESSEL">>({});
  const entries = page.pinned;
  if (!entries.length) return null;
  const verNo = new Map(page.versions.map((v) => [v.id, v.version]));
  const pubs = page.versions.filter((v) => v.status === "PUBLISHED" && v.eff);
  const targetOf = (localDate: string) => pubs.filter((v) => String(v.eff) <= localDate).sort((x, y) => String(y.eff).localeCompare(String(x.eff)))[0] ?? null;
  const move = async (id: string) => {
    const r = await a.run(id, () => repointDeparturesAction(unitSlug, { vesselId: page.vessel.id, departureIds: [id] }), { refresh: false });
    if (isFail(r)) return;
    const sk = r.skipped.find((x) => x.departureId === id);
    setSt((s) => ({ ...s, [id]: r.repointed.includes(id) ? "moved" : (sk?.reason ?? "IMPACT") }));
  };
  return (
    <section data-testid="trips-deckplan-pinned" className="min-w-0 overflow-hidden rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]">
      <div className="flex flex-wrap items-center gap-2 px-6 py-5">
        <h2 className={V_H2}>{t("done.pinnedTitle")}</h2>
        <span className="rounded-md border border-[color:var(--color-line)] px-2 text-[13px] text-[color:var(--color-muted)]">{entries.length}</span>
      </div>
      <ul className="flex flex-col">
        {entries.map((e) => {
          const s = st[e.departureId];
          const to = targetOf(e.localDate);
          const blocked = e.stillImpacted && s !== "moved";
          const why = s === "IMPACT" || (blocked && e.reason !== "INTEGRITY") ? t("done.moveSkipped") : s === "INTEGRITY" || (blocked && e.reason === "INTEGRITY") ? t("done.moveIntegrity") : s === "OTHER_VESSEL" ? t("done.moveOther") : null;
          return (
            <li key={e.departureId} data-testid="trips-deckplan-pinned-row" data-dep={e.departureId} data-still={e.stillImpacted ? "1" : "0"} className="flex flex-col gap-2 border-t border-[color:var(--color-line)] px-6 py-4 lg:flex-row lg:items-center">
              <span className="flex min-w-[180px] flex-col">
                <a href={`/app/u/${unitSlug}/trips/departures?dep=${encodeURIComponent(e.departureId)}`} className="text-sm font-bold text-[color:var(--color-ink)] hover:underline">
                  {d(e.localDate, true)}
                </a>
              </span>
              <span className="min-w-[130px]">{s === "moved" ? <Tag tone="ink">{t("done.moved")}</Tag> : <Tag tone="ink">{t("publish.pinned")}</Tag>}</span>
              <span className="min-w-0 flex-1 text-[13px] text-[color:var(--color-ink-soft)]">
                {e.reason === "INTEGRITY" ? t("publish.integrity") : t("done.pinnedLine", { v: verNo.get(e.fromVersionId) ?? "—", n: e.blockedUnitCount })}
              </span>
              {s !== "moved" ? (
                <span className={`flex flex-col items-end gap-1 ${V_EDIT}`}>
                  {page.canPublish && page.vessel.status === "ACTIVE" ? (
                    <button type="button" data-testid="trips-deckplan-pinned-move" className={BTN} disabled={a.busy !== null || blocked} onClick={() => void move(e.departureId)}>
                      <Icon name="arrow" /> {to ? t("done.move", { v: to.version }) : t("done.moveNew")}
                    </button>
                  ) : null}
                  {why ? (
                    <span data-testid="trips-deckplan-pinned-why" className="max-w-[340px] text-right text-[13px] text-[color:var(--color-danger)]">
                      {why}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="flex items-center gap-2 border-t border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-6 py-3 text-[13px] text-[color:var(--color-ink-soft)]">
        <Icon name="pin" /> {t("done.pinnedNote")}
      </p>
      <div className="px-6 pb-4">
        <ErrBox fail={a.fail} />
      </div>
    </section>
  );
}

export default function DeckPlanHistory({ unitSlug, page, onToast }: { unitSlug: string; page: DeckPlanPageVM; onToast: (m: string) => void }) {
  const t = useTranslations("trips.vessels");
  const d = useDate();
  const a = useAct();
  const [retiring, setRetiring] = useState<VerVM | null>(null);
  const [moved, setMoved] = useState<{ moved: number; skipped: number; remaining: number } | null>(null);
  const base = `/app/u/${unitSlug}/trips/products/vessels/${page.vessel.id}/plan`;
  const pill = (v: VerVM) =>
    v.label === "inUse" ? <Tag tone="ink">{t("history.pInUse")}</Tag> : v.label === "pending" ? <Tag tone="blue">{t("history.pPending", { date: d(v.eff) })}</Tag> : v.label === "draft" ? <Tag tone="blue">{t("history.pDraft")}</Tag> : v.label === "retired" ? <Tag tone="muted">{t("history.pRetired")}</Tag> : <Tag tone="muted">{t("history.pPast")}</Tag>;
  const line = (v: VerVM) =>
    v.label === "draft" ? (v.eff ? t("history.draftLine", { date: d(v.eff) }) : t("history.draftLineNoDate")) : [v.publishedAt ? t("history.published", { date: d(v.publishedAt) }) : null, v.label === "inUse" ? t("history.since", { date: d(v.eff) }) : v.label === "pending" ? t("history.startsOn", { date: d(v.eff) }) : t("history.retiredLine", { date: d(v.eff) })].filter(Boolean).join(" · ");
  // ทริปที่ย้ายได้แบบชุด = ทริปค้างทั้งหมด − ทริปที่ตรึงไว้ (ย้ายแบบชุดข้ามทริปตรึง) · ไม่มี ⇒ ไม่แสดงปุ่ม
  const movable = Math.max(0, page.vessel.stale - page.pinned.length);
  const moveAll = async () => {
    const r = await a.run("move", () => repointDeparturesAction(unitSlug, { vesselId: page.vessel.id }));
    if (!isFail(r)) setMoved({ moved: r.repointed.length, skipped: r.skipped.length, remaining: r.remaining });
  };
  return (
    <>
      <section data-testid="trips-deckplan-history" className="min-w-0 overflow-hidden rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-5">
          <h2 className={V_H2}>{t("history.title")}</h2>
          <span className="text-[13px] text-[color:var(--color-muted)]">{t("history.hint")}</span>
        </div>
        <ul className="flex flex-col">
          {page.versions.map((v) => {
            const viewing = page.vm.version?.id === v.id;
            return (
              <li key={v.id} data-testid="trips-deckplan-version" data-ver={v.version} data-label={v.label} className={`flex flex-col gap-3 border-t border-[color:var(--color-line)] px-6 py-4 md:flex-row md:items-center ${viewing ? "bg-[color:var(--color-surface-2)]" : ""}`}>
                <span className="flex min-w-[150px] flex-col">
                  <b className="text-sm text-[color:var(--color-ink)]">{t("history.ver", { v: v.version })}</b>
                  <span className="text-[13px] text-[color:var(--color-muted)]">{t("history.berths", { n: v.berths, s: v.sellable })}</span>
                </span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  {pill(v)}
                  <span className="text-[13px] text-[color:var(--color-ink-soft)]">{line(v)}</span>
                  {v.label === "inUse" && page.canPublish && page.vessel.status === "ACTIVE" ? <span className={`text-[13px] text-[color:var(--color-muted)] ${V_EDIT}`}>{t("history.retireCurrent")}</span> : null}
                </span>
                <span className="flex shrink-0 flex-wrap gap-2">
                  {!viewing ? (
                    <a href={`${base}?v=${encodeURIComponent(v.id)}`} className={BTN}>
                      {t("history.view")}
                    </a>
                  ) : null}
                  {v.status === "PUBLISHED" && page.canPublish && page.vessel.status === "ACTIVE" ? (
                    <button
                      type="button"
                      data-testid="trips-deckplan-retire"
                      className={`${BTN} ${V_EDIT}`}
                      disabled={v.label === "inUse"}
                      title={v.label === "inUse" ? t("history.retireCurrent") : undefined}
                      onClick={() => setRetiring(v)}
                    >
                      {t("history.retire")}
                    </button>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <PinnedTrips unitSlug={unitSlug} page={page} />

      {page.vessel.stale > 0 || moved ? (
        <section data-testid="trips-deckplan-stale" className="flex min-w-0 flex-col gap-3 rounded-2xl border border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] px-6 py-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <span className="flex items-start gap-2.5">
              <span className="mt-0.5 text-[color:var(--color-accent)]">
                <Icon name="clock" />
              </span>
              <span className="flex flex-col gap-0.5">
                <b className="text-sm text-[color:var(--color-accent)]">
                  {t("history.staleTitle")} · {page.vessel.stale}
                </b>
                <span className="text-[13px] text-[color:var(--color-ink-soft)]">{t("history.staleBody")}</span>
                {movable === 0 && !moved ? (
                  <span data-testid="trips-deckplan-nothing-movable" className="text-[13px] font-bold text-[color:var(--color-ink)]">
                    {t("history.nothing")}
                  </span>
                ) : null}
              </span>
            </span>
            {page.canPublish && movable > 0 && page.vessel.status === "ACTIVE" && !(moved && moved.remaining === 0) ? (
              <button type="button" data-testid="trips-deckplan-move-all" className={`${BTN_PRIMARY} ${V_EDIT} shrink-0`} disabled={a.busy !== null} onClick={() => void moveAll()}>
                {a.busy ? t("common.working") : t("history.moveAll")}
              </button>
            ) : null}
          </div>
          {moved ? (
            <p role="status" data-testid="trips-deckplan-move-result" className="text-[13px] text-[color:var(--color-ink)]">
              {moved.moved || moved.skipped ? [moved.moved ? t("history.moved", { n: moved.moved }) : null, moved.skipped ? t("history.skipped", { n: moved.skipped }) : null, moved.remaining ? t("history.remaining", { n: moved.remaining }) : null].filter(Boolean).join(" · ") : t("history.nothing")}
            </p>
          ) : null}
          <ErrBox fail={a.fail} />
        </section>
      ) : null}

      {retiring ? (
        <RetireDialog
          unitSlug={unitSlug}
          page={page}
          ver={retiring}
          onClose={() => setRetiring(null)}
          onDone={(m) => {
            setRetiring(null);
            onToast(m);
          }}
        />
      ) : null}
    </>
  );
}
