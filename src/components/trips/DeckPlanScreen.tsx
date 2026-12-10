"use client";
// TRIPS L1.2 b1 ▸ หน้า "ผังเรือ" ของเรือหนึ่งลำ (ภาพ 09b-publish B6/B7 · 09b-states B8 #2 #4 #5 #6) — ฐานของ b2 (ตัวสร้างผังจะแทนส่วนรายการเคบิน)
//   หัว: เส้นทาง · สลับเวอร์ชัน (ใช้อยู่ / รอเริ่ม / ร่าง) · คัดลอกเป็นเรือลำใหม่ · เผยแพร่ (ร่าง + สิทธิ์เผยแพร่) / เปิดร่างใหม่ (ไม่มีร่าง + สิทธิ์แก้)
//   สถานะ: ดูได้อย่างเดียว (ไม่มีสิทธิ์) · แก้ได้แต่เผยแพร่ไม่ได้ · กำลังดูเวอร์ชันที่เผยแพร่ (ล็อก → ไปที่ร่าง) · เรือถูกเก็บ (นำกลับ/ทิ้งร่าง) · เผยแพร่สำเร็จ (แถบผล + ทำต่อ + toast)
//   ทุกปุ่มตามสิทธิ์จาก VM (canEdit/canPublish ของ loadDeckPlanVM) · 390 = ดูอย่างเดียว (รายการเคบิน + ประวัติ)
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { discardDraftAction, openDraftAction } from "@/lib/modules/trips/liveaboard/deckplan-actions";
import { setVesselStatusAction } from "@/lib/modules/trips/liveaboard/vessel-actions";
import DeckPlanBuilder, { type BuilderCtl, type BuilderMode, type SaveState } from "./DeckPlanBuilder";
import DeckPlanCabinList from "./DeckPlanCabinList";
import DeckPlanHistory from "./DeckPlanHistory";
import DeckPlanPublish, { type PublishedInfo } from "./DeckPlanPublish";
import { useVerLabel, type DeckPlanPageVM, type DeckPlanVM } from "./DeckPlanParts";
import VesselCopyDialog from "./VesselCopyDialog";
import { Toast } from "./VesselList";
import { BTN, BTN_DANGER, BTN_PRIMARY, Crumbs, ErrBox, Icon, MobileNote, Note, V_EDIT, V_H1, V_MOBILE, isFail, useAct, useDate, useName } from "./VesselParts";

/** สถานะบันทึกร่างอัตโนมัติ (ข้างปุ่มเผยแพร่ · ภาพ 09 "บันทึกร่างอัตโนมัติ 22:41") */
function SaveLine({ s }: { s: SaveState }) {
  const t = useTranslations("trips.vessels.builder");
  if (s.kind === "idle") return null;
  const loc = useLocale();
  const hm = s.at ? new Date(s.at).toLocaleTimeString(loc === "en" ? "en-GB" : loc, { hour: "2-digit", minute: "2-digit", hour12: false }) : "";
  const red = s.kind === "blocked" || s.kind === "failed" || s.kind === "stale" || s.kind === "stopped";
  return (
    <span data-testid="trips-builder-save-state" data-state={s.kind} role="status" className={`text-[13px] ${red ? "font-bold text-[color:var(--color-danger)]" : "text-[color:var(--color-muted)]"}`}>
      {s.kind === "saved" ? (hm ? t("st.saved", { at: hm }) : t("st.savedNoTime")) : t(`st.${s.kind}`)}
    </span>
  );
}

export default function DeckPlanScreen({ unitSlug, page }: { unitSlug: string; page: DeckPlanPageVM }) {
  const t = useTranslations("trips.vessels");
  const nm = useName();
  const d = useDate();
  const lab = useVerLabel();
  const a = useAct();
  const vm = page.vm;
  const v = page.vessel;
  const name = nm(v.name, v.code);
  const base = `/app/u/${unitSlug}/trips/products/vessels/${v.id}/plan`;
  const archived = v.status !== "ACTIVE";
  const canEdit = vm.canEdit;
  const canPublish = vm.canPublish;
  const draft = page.versions.find((x) => x.label === "draft") ?? null;
  const viewing = page.versions.find((x) => x.id === vm.version?.id) ?? null;
  const segs = page.versions.filter((x) => x.label === "inUse" || x.label === "pending" || x.label === "draft" || x.id === viewing?.id).sort((x, y) => x.version - y.version);
  const [publishing, setPublishing] = useState(false);
  const [copying, setCopying] = useState(false);
  const [done, setDone] = useState<PublishedInfo | null>(null);
  const [toast, setToast] = useState<{ msg: string; extra?: string } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const isDraftView = viewing?.label === "draft";
  // b2: ตัวสร้างผัง (≥ 641) — แก้ได้เมื่อเป็นร่าง + สิทธิ์แก้ + เรือใช้งาน · ผังล่าสุดหลังบันทึกอัตโนมัติ (liveVm) ใช้กับกล่องเผยแพร่/รายการมือถือ
  const editable = isDraftView && canEdit && !archived;
  const [mode, setMode] = useState<BuilderMode>("draw");
  // ผังล่าสุดผูกกับ VM ของหน้า (เปลี่ยนเวอร์ชัน/โหลดใหม่ ⇒ ใช้ VM ใหม่ของหน้า ไม่ค้างของเดิม)
  const vmNow = useRef(vm);
  useEffect(() => {
    vmNow.current = vm;
  }, [vm]);
  const [live, setLive] = useState<{ src: DeckPlanVM; vm: DeckPlanVM }>({ src: vm, vm });
  const liveVm = live.src === vm ? live.vm : vm;
  const [save, setSave] = useState<SaveState>({ kind: "idle" });
  const [opening, setOpening] = useState(false);
  const ctl = useRef<BuilderCtl | null>(null);
  const onLive = useCallback((x: DeckPlanVM) => setLive({ src: vmNow.current, vm: x }), []);
  const onStatus = useCallback((x: SaveState) => setSave(x), []);
  const livePage: DeckPlanPageVM = { ...page, vm: liveVm };
  // แถวร่างในประวัติเวอร์ชันใช้จำนวนเตียงของผังล่าสุดหลังบันทึกอัตโนมัติ (ไม่ต้องโหลดหน้าใหม่)
  const lv = liveVm.version;
  const historyPage: DeckPlanPageVM = lv && lv.status === "DRAFT" ? { ...page, versions: page.versions.map((x) => (x.id === lv.id ? { ...x, berths: lv.berthCount, sellable: lv.sellableBerthCount, eff: lv.effectiveFrom ?? x.eff, revision: lv.revision } : x)) } : page;
  const openPublish = async () => {
    setOpening(true);
    try {
      const okSaved = ctl.current ? await ctl.current.flush() : true;
      if (okSaved) setPublishing(true);
    } finally {
      setOpening(false);
    }
  };
  const halted = save.kind === "stale" || save.kind === "stopped";
  const card = { id: v.id, code: v.code, name: v.name, status: v.status, maxGuests: v.maxGuests, licenceCapacity: v.licenceCapacity, grossTonnage: null, lengthM: null, homePort: null, photos: v.photos, updatedAt: v.updatedAt, resourceId: v.resourceId, stale: v.stale, versions: page.versions };

  const openDraft = async () => {
    const r = await a.run("open", () => openDraftAction(unitSlug, { vesselId: v.id }), { refresh: false });
    if (!isFail(r)) a.router.push(`${base}?v=${encodeURIComponent(r.versionId)}`);
  };
  const restore = async () => {
    await a.run("restore", () => setVesselStatusAction(unitSlug, { vesselId: v.id, status: "ACTIVE", expectedUpdatedAt: v.updatedAt }));
  };
  const discard = async () => {
    if (!draft) return;
    // รอคำขอบันทึกที่ค้างให้จบก่อน (revision ล่าสุด) · ทิ้งไม่สำเร็จ ⇒ ปลดการหยุด แก้ต่อได้
    await ctl.current?.stop();
    const r = await a.run("discard", () => discardDraftAction(unitSlug, { versionId: draft.id, expectedRevision: ctl.current?.revision() ?? draft.revision }), { refresh: false });
    if (isFail(r)) ctl.current?.resume();
    else {
      setConfirmDiscard(false);
      setToast({ msg: t("plan.discarded", { v: draft.version }) });
      a.router.push(base);
    }
  };

  const headRight = archived ? null : isDraftView && draft ? (
    canPublish ? (
      <span className={`flex items-center gap-3 ${V_EDIT}`}>
        <SaveLine s={save} />
        <button type="button" data-testid="trips-deckplan-publish" className={`${BTN_PRIMARY} min-h-12 px-5`} disabled={opening || halted} onClick={() => void openPublish()}>
          {opening ? t("builder.saving") : t("plan.publish", { v: draft.version })}
        </button>
      </span>
    ) : canEdit ? (
      <span className={`flex flex-col items-end gap-1 ${V_EDIT}`}>
        <SaveLine s={save} />
        <button type="button" disabled className={`${BTN_PRIMARY} min-h-12 px-5`}>
          {t("plan.publish", { v: draft.version })}
        </button>
        <span className="text-[13px] text-[color:var(--color-muted)]">{t("plan.noPublishPerm")}</span>
      </span>
    ) : null
  ) : draft ? (
    <a href={`${base}?v=${encodeURIComponent(draft.id)}`} data-testid="trips-deckplan-go-draft" className={`${BTN_PRIMARY} min-h-12 px-5`}>
      {t("plan.goDraft", { v: draft.version })}
    </a>
  ) : canEdit ? (
    <span className={`flex items-center gap-3 ${V_EDIT}`}>
      <span className="text-[13px] text-[color:var(--color-muted)]">{t("plan.noDraft")}</span>
      <button type="button" data-testid="trips-deckplan-open-draft" className={`${BTN_PRIMARY} min-h-12 px-5`} disabled={a.busy !== null} onClick={() => void openDraft()}>
        {t("plan.openDraft")}
      </button>
    </span>
  ) : null;

  return (
    <div data-testid="trips-deckplan" data-vessel={v.id} data-version={vm.version?.id ?? ""} data-can-edit={canEdit ? "1" : "0"} data-can-publish={canPublish ? "1" : "0"} className="flex min-w-0 flex-col gap-5">
      <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end lg:gap-5">
          <div className="flex flex-col gap-1">
            <Crumbs items={[{ label: t("crumb.products"), href: `/app/u/${unitSlug}/trips/products` }, { label: t("crumb.vessels"), href: `/app/u/${unitSlug}/trips/products/vessels` }, { label: name }]} />
            <h1 className={V_H1}>{t("plan.title")}</h1>
          </div>
          {segs.length ? (
            <nav aria-label={t("plan.verAria")} className="inline-flex max-w-full shrink-0 items-center whitespace-nowrap max-md:flex-wrap gap-0.5 self-start rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1 md:self-auto">
              {segs.map((x) => {
                const on = x.id === viewing?.id;
                return (
                  <a
                    key={x.id}
                    href={`${base}?v=${encodeURIComponent(x.id)}`}
                    data-testid="trips-deckplan-ver-seg"
                    aria-current={on ? "true" : undefined}
                    className={on ? "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-4 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]" : "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-4 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]"}
                  >
                    {t("plan.ver", { v: x.version, label: lab(x.label) })}
                  </a>
                );
              })}
            </nav>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {vm.version ? (
            <nav aria-label={t("builder.modeAria")} className={`inline-flex items-center gap-0.5 rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] p-1 ${V_EDIT}`}>
              {(["draw", "list"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  data-testid={`trips-builder-mode-${m}`}
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={mode === m ? "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg bg-[color:var(--color-surface)] px-4 text-sm font-bold text-[color:var(--color-ink)] shadow-[0_0_0_1px_var(--color-line)]" : "inline-flex min-h-10 items-center whitespace-nowrap rounded-lg px-4 text-sm text-[color:var(--color-ink-soft)] hover:text-[color:var(--color-ink)]"}
                >
                  {t(`builder.mode.${m}`)}
                </button>
              ))}
            </nav>
          ) : null}
          {canEdit && !archived ? (
            <button type="button" data-testid="trips-deckplan-copy" className={`${BTN} ${V_EDIT}`} onClick={() => setCopying(true)}>
              <Icon name="copy" /> {t("plan.copy")}
            </button>
          ) : null}
          {headRight}
        </div>
      </div>
      <MobileNote what={t("mobile.plan")} />
      <ErrBox fail={a.fail} />

      {archived ? (
        <Note
          tone="ink"
          icon="archive"
          testid="trips-deckplan-archived"
          title={t("plan.archivedTitle")}
          action={
            canEdit ? (
              <span className={`flex flex-col gap-2 ${V_EDIT}`}>
                <button type="button" data-testid="trips-deckplan-restore" className={BTN} disabled={a.busy !== null} onClick={() => void restore()}>
                  {t("plan.restore")}
                </button>
                {draft ? (
                  <button type="button" data-testid="trips-deckplan-discard" className={BTN_DANGER} disabled={a.busy !== null} onClick={() => setConfirmDiscard(true)}>
                    {t("plan.discard", { v: draft.version })}
                  </button>
                ) : null}
              </span>
            ) : undefined
          }
        >
          {draft ? t("plan.archivedBody", { v: draft.version }) : t("plan.archivedBodyNoDraft")}
        </Note>
      ) : !canEdit && !canPublish ? (
        <Note icon="lock" title={t("plan.roTitle")} testid="trips-deckplan-readonly">
          {t("plan.roBody")}
        </Note>
      ) : canEdit && !canPublish && isDraftView ? (
        <Note icon="lock" title={t("plan.roTitle")} testid="trips-deckplan-nopublish">
          {t("plan.roNoPublish")}
        </Note>
      ) : null}

      {confirmDiscard && draft ? (
        <Note
          tone="red"
          icon="warn"
          title={t("plan.discardConfirm", { v: draft.version })}
          action={
            <span className="flex gap-2">
              <button type="button" className={BTN} onClick={() => setConfirmDiscard(false)}>
                {t("common.cancel")}
              </button>
              <button type="button" data-testid="trips-deckplan-discard-confirm" className={`${BTN_DANGER} font-bold`} disabled={a.busy !== null} onClick={() => void discard()}>
                {t("plan.discard", { v: draft.version })}
              </button>
            </span>
          }
        />
      ) : null}

      {done ? (
        <>
          <Note tone="ink" icon="check" testid="trips-deckplan-published" title={t("done.title", { v: done.version })}>
            {t("done.body", { date: d(done.eff), m: done.moved, p: done.pinned.length })}
          </Note>
          <section className={`flex flex-col gap-1 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-6 py-4 ${V_EDIT}`}>
            <b className="pb-2 text-sm text-[color:var(--color-ink)]">{t("done.next")}</b>
            <div className="flex flex-col gap-3 border-t border-[color:var(--color-line)] py-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex flex-col">
                <span className="text-sm text-[color:var(--color-ink)]">{t("done.nextPrice", { date: d(done.eff) })}</span>
                <span className="text-[13px] text-[color:var(--color-muted)]">{t("done.nextPriceSub")}</span>
              </span>
              <a href={`/app/u/${unitSlug}/trips/departures`} className={BTN}>
                {t("done.openDeps")}
              </a>
            </div>
            <p className="flex items-center gap-2 border-t border-[color:var(--color-line)] pt-3 text-sm text-[color:var(--color-ink-soft)]">
              <Icon name="lock" /> {t("done.nextLocked", { v: done.version })}
            </p>
          </section>
        </>
      ) : null}

      {viewing && !isDraftView && !archived ? (
        <Note
          icon="lock"
          testid="trips-deckplan-viewing"
          title={t("plan.viewing", { v: viewing.version, state: viewing.label === "inUse" ? t("plan.stateInUse", { date: d(viewing.eff) }) : viewing.label === "pending" ? t("plan.statePending", { date: d(viewing.eff) }) : t("plan.stateRetired") })}
        >
          {draft ? t("plan.viewingBody", { d: draft.version }) : t("plan.viewingBodyNoDraft")}
        </Note>
      ) : null}
      {isDraftView && liveVm.version && !archived ? (
        <div data-testid="trips-deckplan-draft-meta">
          <Note
            tone="blue"
            icon="cal"
            title={liveVm.version.effectiveFrom ? t("builder.effTitle", { v: liveVm.version.version, date: d(liveVm.version.effectiveFrom) }) : t("builder.effNone", { v: liveVm.version.version })}
            action={
              canPublish ? (
                <button type="button" data-testid="trips-builder-change-eff" className={`${BTN} ${V_EDIT}`} disabled={opening || halted} onClick={() => void openPublish()}>
                  {liveVm.version.effectiveFrom ? t("builder.effChange") : t("builder.effSet")}
                </button>
              ) : undefined
            }
          >
            {t("builder.effBody")}
          </Note>
        </div>
      ) : null}

      <div className={V_MOBILE}>
        <DeckPlanCabinList vm={liveVm} />
      </div>
      <div className={V_EDIT}>
        <DeckPlanBuilder key={`${vm.version?.id ?? "none"}:${vm.version?.status ?? ""}`} unitSlug={unitSlug} page={page} editable={editable} mode={mode} ctl={ctl} onLive={onLive} onStatus={onStatus} onPublish={() => void openPublish()}
          paused={publishing}
          toolbarRight={
            editable && draft ? (
              <button type="button" data-testid="trips-deckplan-discard" className="inline-flex min-h-10 items-center rounded-lg border border-[color:var(--color-danger)] px-3 text-[13px] text-[color:var(--color-danger)]" disabled={a.busy !== null} onClick={() => setConfirmDiscard(true)}>
                {t("builder.discard")}
              </button>
            ) : null
          }
        />
      </div>
      <DeckPlanHistory unitSlug={unitSlug} page={historyPage} onToast={(m) => setToast({ msg: m })} />

      {publishing && vm.version ? (
        <DeckPlanPublish
          unitSlug={unitSlug}
          page={livePage}
          onRevision={(r) => ctl.current?.setRevision(r)}
          onClose={() => setPublishing(false)}
          onPublished={(x) => {
            setPublishing(false);
            setDone(x);
            setToast({ msg: t("done.toast", { v: x.version, m: x.moved }), extra: t("done.toastSub") });
            a.router.push(`${base}?v=${encodeURIComponent(x.newVersionId)}`); // ไปที่เวอร์ชันที่เพิ่งเผยแพร่ (หน้าโหลดข้อมูลใหม่ · สถานะแถบผลคงอยู่)
          }}
        />
      ) : null}
      {copying ? <VesselCopyDialog unitSlug={unitSlug} card={card} onClose={() => setCopying(false)} /> : null}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
