"use client";
// TRIPS T1.4b ▸ ตัวแก้แผนรถของรอบ (ภาพ 12c ฉาก B C D E + สถานะ F–O) — โหมดในหน้าใบรายชื่อ (?edit=runs · มติรอบ 2 ข้อ 2)
//   ซ้าย: รถทีละคัน (เวลารับ · จุดรับ · หมายเหตุ · ผู้จอง·คน · ↑ ↓ ย้ายไป…) + ปลายทางใต้คัน · ขวา: ยังไม่จัด → มาเอง → เพิ่มรถ · 390: ยังไม่จัดขึ้นบนสุด
//   ปุ่ม "เติมเวลาและจุดรับตามโซน" เติมเฉพาะช่องว่าง (ไม่เลือกคันให้ · มติรอบ 2 ข้อ 1) · แถบบันทึกติดล่าง · บันทึกทั้งแผนครั้งเดียว (CAS ด้วย version ที่โหลด + คีย์กันซ้ำ)
//   🔴 ทุกค่าตั้งต้นมาจาก loadVehiclePlanVM · บันทึกผ่าน saveVehiclePlanAction (เซิร์ฟเวอร์ตรวจ session/ร้าน/หน่วย/สิทธิ์ แล้วบริการตรวจซ้ำ) · ไม่คิดเงิน ไม่แตะที่นั่งของรอบ
//   🔴 ไม่มีเบอร์ · เลขจอง · เอกสาร · สุขภาพ ในจอนี้ (VM ไม่มี) · หมายเหตุจุดรับห้ามเบอร์/เลขห้อง/เลขเอกสาร (คนขับเห็น · ตรวจฝั่งจอ)
import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ManifestRowVM, ManifestVM } from "@/lib/modules/trips";
import type { VehiclePlanVM } from "@/lib/modules/trips/vehicle-plan";
import { VEHICLE_PLAN_ERRORS, VEHICLE_PLAN_REASONS, STOP_TEXT_MAX } from "@/lib/modules/trips/vehicle-plan-core";
import { hhmm, utcToLocal } from "@/lib/modules/trips/departures-core";
import { saveVehiclePlanAction } from "@/lib/modules/trips/vehicle-plan-actions";
import { createResourceAction } from "@/lib/modules/trips/departure-actions";
import { BTN, BTN_PRIMARY } from "./ProductsScreenParts";
import { BTN_DANGER } from "./DepartureParts";
import { useMfText } from "./ManifestParts";
import {
  NONE,
  SELF,
  addRun,
  changedFactsOf,
  changesOf,
  draftOf,
  errorsOf,
  fieldOfPath,
  fillFor,
  locsOf,
  moveTo,
  moveWithin,
  normDraft,
  normHm,
  patchRun,
  patchStop,
  payloadOf,
  previewPos,
  proposeFill,
  removeRun,
  runPeople,
  seatsOf,
  type Change,
  type DRun,
  type DStop,
  type Draft,
  type Fact,
  type FieldErr,
  type Where,
} from "./ManifestRunsModel";
import { AddDialog, AfterDialog, Chip, LeaveDialog, MoveDialog, RT, SeatMeter, SettingsDialog, StaleDialog, type DestOption, type RunSettings } from "./ManifestRunsParts";

const NOTE = "rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]";
const WARN = "rounded-xl border-l-4 border-[color:var(--color-tag-amber)] bg-[color:var(--color-note)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]";
const ALERT = "rounded-xl border-l-4 border-[color:var(--color-danger)] bg-[color:var(--color-due-late-bg)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]";
const FIELD = "input min-h-11 w-full min-w-0 text-sm";
const CARD = "flex min-w-0 flex-col rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)]";
const IB = "inline-flex size-11 items-center justify-center rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] text-base text-[color:var(--color-ink)] disabled:cursor-not-allowed disabled:text-[color:var(--color-line)]";

type ServerErr = { code: string; title: string; body: string | null; field: string | null; resourceId: string | null };
type Dlg = { kind: "move"; bookingId: string } | { kind: "add" } | { kind: "settings"; runKey: string } | { kind: "stale"; items: string[] } | { kind: "after"; rows: { key: string; who: string; got: string; now: string }[] } | { kind: "leave"; href: string } | null;
type Saved = { version: number; lines: string[]; over: boolean; dropped: number };
/** คีย์กันซ้ำ · เบราว์เซอร์ที่ไม่มี crypto.randomUUID (ไม่ใช่ secure context) ⇒ ใช้ getRandomValues/Math.random (มติรอบ 5 ข้อ 4 · m8) */
function newIdemKey(): string {
  const c = typeof globalThis.crypto === "undefined" ? null : globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return `runs-${c.randomUUID()}`;
  const b = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") c.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return `runs-${Date.now().toString(36)}-${Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("")}`;
}
const normSettings = (v: RunSettings): RunSettings => ({ ...v, endTime: v.endTime.trim() ? normHm(v.endTime) : "" });

export default function ManifestRunsEditor({ unitSlug, plan, mf, channels, canCreateVehicle }: { unitSlug: string; plan: VehiclePlanVM; mf: ManifestVM; channels: readonly string[]; canCreateVehicle: boolean }) {
  const X = useMfText(channels);
  const { t, D, T } = X;
  const r = RT();
  const router = useRouter();
  const d0 = mf.departure;
  const tz = mf.unit.tz;
  const manifestHref = `/app/u/${unitSlug}/trips/departures/${encodeURIComponent(d0.id)}/manifest`;
  const departTime = plan.departure.departTime;

  /** version ที่ร่างตั้งต้น (expectedVersion ของการบันทึก) · seen = version ล่าสุดที่จอรับรู้ · awaitV = version จากการบันทึกของตัวเองที่รอหน้าโหลดตาม */
  const [base, setBase] = useState(plan.version);
  const [seen, setSeen] = useState(plan.version);
  const [awaitV, setAwaitV] = useState<number | null>(null);
  const [orig, setOrig] = useState<Draft>(() => draftOf(plan));
  const [draft, setDraft] = useState<Draft>(() => draftOf(plan));
  const [dlg, setDlg] = useState<Dlg>(null);
  const [serverErr, setServerErr] = useState<ServerErr | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [proposed, setProposed] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const idem = useRef<{ sig: string; key: string } | null>(null);
  const errRef = useRef<HTMLDivElement>(null);

  // ── ข้อมูลแสดงของการจอง (ชื่อ · คนตามประเภท) — ใบรายชื่อก่อน (ป้ายตามภาษา) แล้ว VM ของตัวแก้ ──
  const rowOf = useMemo(() => {
    const m = new Map<string, ManifestRowVM>();
    for (const g of mf.groups) for (const row of g.rows) m.set(row.bookingId, row);
    return m;
  }, [mf.groups]);
  const nameOf = (id: string) => {
    const row = rowOf.get(id);
    if (row) return X.booker(row);
    return plan.bookings[id]?.bookerName ?? r("runs.noBooker");
  };
  const paxOf = (id: string) => {
    const row = rowOf.get(id);
    if (row && row.pax.length) return X.paxLine(row.pax);
    return (plan.bookings[id]?.pax ?? []).map((p) => t("manifest.kpi.paxItem", { qty: p.qty, label: p.label })).join(" ");
  };
  const seatsOfB = (id: string) => plan.bookings[id]?.seats ?? 0;
  const runName = (run: Pick<DRun, "vehicleName"> | undefined) => run?.vehicleName ?? t("manifest.group.vehicleRemoved");
  const runOf = (key: string) => draft.runs.find((x) => x.key === key) ?? orig.runs.find((x) => x.key === key);
  const whereText = (w: Where) => (w === SELF ? r("runs.dest.self") : w === NONE ? r("runs.dest.none") : runName(runOf(w)));

  // ── เวลา (ตามเขตเวลาของหน่วย · ไม่ใช้นาฬิกาเครื่อง) ──
  const local = (iso: string) => utcToLocal(tz, new Date(iso));
  const whenOf = (iso: string) => {
    const l = local(iso);
    const time = hhmm(l.minutes);
    const date = D.short(l.ymd);
    return l.ymd === mf.unit.today ? r("runs.whenToday", { time, date }) : r("runs.whenAt", { date, time });
  };
  const atOf = (iso: string) => {
    const l = local(iso);
    return l.ymd === mf.unit.today ? hhmm(l.minutes) : r("runs.whenAt", { date: D.short(l.ymd), time: hhmm(l.minutes) });
  };

  // ร่างที่จัดรูปเวลาแล้ว (730 ⇒ 07:30) — ใช้คิดสิ่งที่แก้ · ตรวจช่อง · payload (ช่องยังแสดงที่พิมพ์จนออกจากช่อง)
  const nd = useMemo(() => normDraft(draft), [draft]);
  const changes = useMemo(() => changesOf(orig, nd), [orig, nd]);
  const errs = useMemo(() => errorsOf(nd, departTime), [nd, departTime]);
  const errText = (e: FieldErr | undefined) => (e ? r(e.k, e.p) : null);
  const fieldErr = (k: string): string | null => (serverErr?.field === k ? serverErr.title : errText(errs.get(k)));
  const dirty = changes.length > 0;
  const origLoc = useMemo(() => locsOf(orig), [orig]);
  const locNow = useMemo(() => locsOf(draft), [draft]);

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const edit = (next: Draft) => {
    setDraft(next);
    setServerErr(null);
    setSaved(null);
  };

  const changeText = (c: Change): string => {
    switch (c.kind) {
      case "time":
        return r("runs.change.time", { name: nameOf(c.bookingId), from: c.from || "—", to: c.to || "—" });
      case "place":
        return r("runs.change.place", { name: nameOf(c.bookingId) });
      case "note":
        return r("runs.change.note", { name: nameOf(c.bookingId) });
      case "move": {
        const s = locNow.get(c.bookingId)?.stop;
        const where = c.to !== SELF && c.to !== NONE && s ? r("runs.whereStop", { vehicle: whereText(c.to), time: s.time || "—", place: s.place }) : whereText(c.to);
        return r("runs.change.move", { name: nameOf(c.bookingId), where });
      }
      case "order":
        return r("runs.change.order", { name: whereText(c.runKey) });
      case "run":
        return r("runs.change.run", { name: whereText(c.runKey) });
      case "added":
        return r("runs.change.added", { name: whereText(c.runKey) });
      case "removed":
        return r("runs.change.removed", { name: runName(orig.runs.find((x) => x.key === c.runKey)) });
      default:
        return r("runs.change.stale");
    }
  };

  // แผนใหม่จากเซิร์ฟเวอร์ (มติรอบ 5 ข้อ 2): การบันทึกของตัวเอง หรือร่างยังไม่ได้แก้ ⇒ ร่างเริ่มจากแผนนั้น
  //   คนอื่นบันทึกขณะร่างถูกแก้ (เช่น หน้าโหลดใหม่หลัง "เพิ่มรถใหม่") ⇒ คงร่าง + base เดิม แล้วเปิดกล่อง STALE (ไม่ทับเงียบ · บันทึกด้วย base เดิมจะได้ STALE)
  if (plan.version !== seen) {
    setSeen(plan.version);
    if ((awaitV !== null && plan.version >= awaitV) || !dirty) {
      setBase(plan.version);
      setOrig(draftOf(plan));
      setDraft(draftOf(plan));
      setServerErr(null);
      setProposed(null);
      setAwaitV(null);
    } else if (plan.version > base) {
      setDlg({ kind: "stale", items: changes.map(changeText) });
    }
  }

  // ── บันทึก ──
  const factText = (f: Fact) => (f ? r("runs.factRun", { time: f.time, place: f.place, vehicle: whereText(f.runKey) }) : r("runs.after.noTimeYet"));
  const save = async () => {
    if (saving || awaitV !== null || errs.size > 0 || !dirty) return;
    if (nd !== draft) setDraft(nd);
    const payload = payloadOf(nd);
    const sig = JSON.stringify([base, payload]);
    if (!idem.current || idem.current.sig !== sig) idem.current = { sig, key: newIdemKey() };
    const afterRows = changedFactsOf(orig, nd).map((x) => ({ key: x.bookingId, who: `${nameOf(x.bookingId)} · ${r("runs.people", { n: seatsOfB(x.bookingId) })}`, got: factText(x.got), now: factText(x.now) }));
    setSaving(true);
    setServerErr(null);
    setSaved(null);
    try {
      const res = await saveVehiclePlanAction(unitSlug, { departureId: d0.id, expectedVersion: base, idempotencyKey: idem.current.key, ...payload });
      if (res.ok) {
        const w = res.warnings;
        const lines: string[] = [];
        if (!plan.reminder.started) lines.push(r("runs.savedReminder", { when: whenOf(plan.reminder.windowFrom) }));
        // รถคันใหม่ได้ id จากการบันทึก ⇒ จับคู่ด้วยที่นั่ง/จำนวนคนของคันที่ยังไม่มี id
        const runOfWarn = (runId: string, people: number, seats: number) => nd.runs.find((x) => x.id === runId) ?? nd.runs.find((x) => !x.id && x.seats === seats && runPeople(plan, x) === people);
        for (const o of w.SEAT_OVER ?? []) lines.push(r("runs.savedOver", { name: runName(runOfWarn(o.runId, o.people, o.seats)), used: o.people, seats: o.seats }));
        if (w.DROPPED_STALE > 0) lines.push(r("runs.savedDropped", { n: w.DROPPED_STALE }));
        for (const u of w.RUN_VEHICLE_UNASSIGNED ?? []) lines.push(r("runs.savedUnlinked", { name: runName(nd.runs.find((x) => x.resourceId === u.resourceId)) }));
        if (w.AFTER_REMINDER && w.AFTER_REMINDER.changed > 0) lines.push(r("runs.savedAfter", { n: w.AFTER_REMINDER.changed }));
        setSaved({ version: res.version, lines, over: (w.SEAT_OVER ?? []).length > 0, dropped: w.DROPPED_STALE });
        if (w.AFTER_REMINDER && w.AFTER_REMINDER.changed > 0 && afterRows.length > 0) setDlg({ kind: "after", rows: afterRows });
        // ปุ่มบันทึกปิดจนหน้าโหลดแผน version นี้ตามทัน · คีย์กันซ้ำคงไว้ (กดซ้ำ = ส่งคีย์เดิม ไม่เกิด STALE ปลอม) — version ใหม่ทำให้ลายเซ็นเปลี่ยน ⇒ คีย์ใหม่เอง
        setAwaitV(res.version);
        router.refresh();
        return;
      }
      if (res.code === "STALE") {
        setDlg({ kind: "stale", items: changes.map(changeText) });
        return;
      }
      const field = fieldOfPath(nd, "path" in res ? res.path : undefined);
      let title = VEHICLE_PLAN_ERRORS.includes(res.code as (typeof VEHICLE_PLAN_ERRORS)[number]) ? t(`vehiclePlan.error.${res.code}`) : r("runs.err.generic");
      let body: string | null = null;
      const reason = "reason" in res ? res.reason : undefined;
      if (res.code === "INVALID_INPUT" && reason && VEHICLE_PLAN_REASONS.includes(reason)) body = t(`vehiclePlan.reason.${reason}`);
      const rid = "resourceId" in res && typeof res.resourceId === "string" ? res.resourceId : null;
      if (res.code === "RESOURCE_CLASH") {
        const name = runName(nd.runs.find((x) => x.resourceId === rid));
        title = r("runs.err.clash", { name });
        const c = "clash" in res ? res.clash : undefined;
        body = c ? r("runs.err.clashAt", { date: D.short(c.localDate), title: c.productTitle, time: c.timeText, name }) : r("runs.err.clashNoAt", { name });
      } else if (res.code === "BAD_STATE") {
        title = r("runs.err.badState");
        body = r("runs.err.badStateBody");
      }
      setServerErr({ code: res.code, title, body, field, resourceId: rid });
    } catch {
      setServerErr({ code: "ERROR", title: r("runs.err.generic"), body: null, field: null, resourceId: null });
    } finally {
      setSaving(false);
    }
  };
  useEffect(() => {
    if (serverErr) errRef.current?.scrollIntoView({ block: "center" });
  }, [serverErr]);

  const discard = () => {
    edit(orig);
    setProposed(null);
  };
  /** โหลดแผนล่าสุด = ทิ้งร่าง (กล่อง STALE บอกไว้ · มติรอบ 5 ข้อ 5) · หน้ามีแผนใหม่อยู่แล้ว ⇒ ตั้งร่างจากแผนนั้นทันที · ยังไม่มี ⇒ ร่างกลับเป็นแผนเดิม แล้วรอหน้าโหลดตาม */
  const reload = () => {
    setDlg(null);
    const fresh = draftOf(plan);
    setBase(plan.version);
    setOrig(fresh);
    setDraft(fresh);
    setServerErr(null);
    setProposed(null);
    router.refresh();
  };
  const leave = (href: string) => (e: MouseEvent) => {
    if (!dirty) return;
    e.preventDefault();
    setDlg({ kind: "leave", href });
  };

  // ── การ์ดรถ ──
  const staleBy = new Map<string, number>();
  for (const s of plan.stale) staleBy.set(s.runId ?? SELF, (staleBy.get(s.runId ?? SELF) ?? 0) + 1);
  const unPeople = seatsOf(plan, draft.none);
  const selfPeople = seatsOf(plan, draft.self.map((s) => s.bookingId));
  const savedAt = plan.plan.savedAt;
  const afterPlan = (id: string) => {
    const c = plan.unassigned.find((u) => u.bookingId === id)?.createdAt;
    return savedAt && c && Date.parse(c) > Date.parse(savedAt) ? c : null;
  };

  const chipsOf = (s: DStop, w: Where) => {
    const was = origLoc.get(s.bookingId);
    const out: ReactNode[] = [];
    if (!was || was.where !== w) out.push(<Chip key="m" kind={was && was.where !== NONE ? "moved" : "new"}>{was && was.where !== NONE ? r("runs.chip.moved") : r("runs.chip.new")}</Chip>);
    else if (was.stop && (was.stop.time !== s.time || was.stop.place.trim() !== s.place.trim() || was.stop.note.trim() !== s.note.trim())) out.push(<Chip key="c" kind="changed">{r("runs.chip.changed")}</Chip>);
    if (s.proposed) out.push(<Chip key="p" kind="proposed">{r("runs.chip.proposed")}</Chip>);
    return out;
  };
  const stopFields = (s: DStop, mode: "run" | "self") => {
    const was = origLoc.get(s.bookingId)?.stop;
    const te = fieldErr(`${s.bookingId}.time`);
    const pe = fieldErr(`${s.bookingId}.place`);
    const ne = fieldErr(`${s.bookingId}.note`);
    const ring = (bad: boolean, changed: boolean) => (bad ? "border-[color:var(--color-danger)] ring-1 ring-[color:var(--color-danger)]" : s.proposed ? "border-dashed border-[color:var(--color-accent)]" : changed ? "border-[color:var(--color-tag-amber)] ring-1 ring-[color:var(--color-tag-amber)]" : "");
    const who = nameOf(s.bookingId);
    const time = (
      <label className="flex min-w-0 flex-col gap-0.5 md:order-2">
        <span className="text-xs text-[color:var(--color-muted)] md:hidden">{mode === "run" ? r("runs.col.time") : r("runs.col.meet")}</span>
        <input
          inputMode="numeric"
          placeholder="07:30"
          maxLength={5}
          autoComplete="off"
          data-testid={`trips-runs-stop-time-${s.bookingId}`}
          aria-label={`${mode === "run" ? r("runs.col.time") : r("runs.col.meet")} · ${who}`}
          aria-invalid={te ? true : undefined}
          className={`${FIELD} tabular-nums ${ring(!!te, !!was && was.time !== s.time)}`}
          value={s.time}
          onChange={(e) => edit(patchStop(draft, s.bookingId, { time: e.target.value }))}
          onBlur={(e) => {
            const v = normHm(e.target.value);
            if (v !== s.time) edit(patchStop(draft, s.bookingId, { time: v }));
          }}
        />
        {was && was.time && was.time !== s.time ? <span className="text-xs text-[color:var(--color-tag-amber)]">{r("runs.was", { value: was.time })}</span> : null}
        {te ? (
          <span role="alert" className="text-xs text-[color:var(--color-danger)]">
            {te}
          </span>
        ) : null}
      </label>
    );
    const place = (
      <label className="flex min-w-0 flex-col gap-0.5 md:order-3">
        <span className="text-xs text-[color:var(--color-muted)] md:hidden">{mode === "run" ? r("runs.col.place") : r("runs.col.meetPlace")}</span>
        <input
          data-testid={`trips-runs-stop-place-${s.bookingId}`}
          aria-label={`${mode === "run" ? r("runs.col.place") : r("runs.col.meetPlace")} · ${who}`}
          aria-invalid={pe ? true : undefined}
          maxLength={STOP_TEXT_MAX + 20}
          className={`${FIELD} ${ring(!!pe, !!was && was.place.trim() !== s.place.trim())}`}
          value={s.place}
          onChange={(e) => edit(patchStop(draft, s.bookingId, { place: e.target.value }))}
        />
        {pe ? (
          <span role="alert" className="text-xs text-[color:var(--color-danger)]">
            {pe}
          </span>
        ) : null}
      </label>
    );
    const note =
      mode === "run" ? (
        <label className="flex min-w-0 flex-col gap-0.5 md:order-4">
          <span className="text-xs text-[color:var(--color-muted)] md:hidden">{r("runs.col.note")}</span>
          <input
            data-testid={`trips-runs-stop-note-${s.bookingId}`}
            aria-label={`${r("runs.col.note")} · ${who}`}
            aria-invalid={ne ? true : undefined}
            maxLength={STOP_TEXT_MAX + 20}
            placeholder={r("runs.notePlaceholder")}
            className={`${FIELD} ${ring(!!ne, !!was && was.note.trim() !== s.note.trim())}`}
            value={s.note}
            onChange={(e) => edit(patchStop(draft, s.bookingId, { note: e.target.value }))}
          />
          {ne ? (
            <span role="alert" className="text-xs text-[color:var(--color-danger)]">
              {ne}
            </span>
          ) : null}
        </label>
      ) : null;
    return { time, place, note };
  };
  const moveBtn = (id: string, label: string, testid: string, primary = false) => (
    <button type="button" data-testid={testid} aria-label={r("runs.moveAria", { name: nameOf(id) })} className={`${primary ? BTN_PRIMARY : BTN} whitespace-nowrap max-sm:w-full`} onClick={() => setDlg({ kind: "move", bookingId: id })}>
      {label}
    </button>
  );

  const runCard = (run: DRun) => {
    const people = runPeople(plan, run);
    const over = run.seats !== null && people > run.seats;
    const clash = serverErr?.code === "RESOURCE_CLASH" && serverErr.resourceId === run.resourceId;
    const stale = draft.staleCleared ? 0 : (staleBy.get(run.key) ?? 0);
    const name = runName(run);
    const endText = run.endPlace.trim() ? (run.endTime ? r("runs.end", { place: run.endPlace.trim(), time: run.endTime }) : r("runs.endNoTime", { place: run.endPlace.trim() })) : r("runs.endNone");
    return (
      <section
        key={run.key}
        data-testid={`trips-runs-run-${run.key}`}
        data-resource-id={run.resourceId}
        data-over={over ? "true" : undefined}
        aria-label={name}
        className={`${CARD} ${over || clash || !run.active ? "border-2 border-[color:var(--color-danger)]" : ""}`}
      >
        <header className={`flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-t-2xl border-b border-[color:var(--color-line)] px-4 py-3 ${over || clash ? "bg-[color:var(--color-due-late-bg)]" : "bg-[color:var(--color-surface-2)]"}`}>
          <h2 className="min-w-0 text-base font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{name}</h2>
          {clash ? <Chip kind="danger">{r("runs.chip.clash")}</Chip> : null}
          {!run.active ? <Chip kind="danger">{r("runs.chip.inactive")}</Chip> : null}
          {run.active && !run.assigned && run.id ? <Chip kind="changed">{r("runs.chip.notLinked")}</Chip> : null}
          {!run.id ? <Chip kind="new">{r("runs.chip.new")}</Chip> : null}
          <span className="min-w-0 text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{run.driverName.trim() ? t("manifest.group.driver", { name: run.driverName.trim() }) : ""}</span>
          <span className="flex-1" />
          <SeatMeter used={people} seats={run.seats} testid={`trips-runs-seats-${run.key}`} r={r} />
          <span className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <button type="button" data-testid={`trips-runs-run-settings-${run.key}`} aria-label={r("runs.settingsAria", { name })} className={BTN} onClick={() => setDlg({ kind: "settings", runKey: run.key })}>
              {r("runs.settings")}
            </button>
            <button type="button" data-testid={`trips-runs-run-remove-${run.key}`} aria-label={r("runs.removeAria", { name })} className={BTN_DANGER} onClick={() => edit(removeRun(draft, run.key))}>
              {r("runs.remove")}
            </button>
          </span>
        </header>
        {over ? (
          <p data-testid={`trips-runs-over-${run.key}`} role="note" className="border-b border-[color:var(--color-line)] px-4 py-2 text-sm font-bold text-[color:var(--color-danger)]">
            {r("runs.overLine", { n: people - (run.seats ?? 0) })}
          </p>
        ) : null}
        {!run.active ? (
          <p data-testid={`trips-runs-inactive-${run.key}`} role="alert" className="border-b border-[color:var(--color-line)] px-4 py-2 text-sm font-bold text-[color:var(--color-danger)]">
            {r("runs.err.inactive", { name, n: people })}
          </p>
        ) : !run.assigned && run.id ? (
          <p data-testid={`trips-runs-unlinked-${run.key}`} role="note" className="border-b border-[color:var(--color-line)] px-4 py-2 text-sm text-[color:var(--color-ink)]">
            {r("runs.err.notLinkedWarn", { name })}
          </p>
        ) : null}
        {stale > 0 ? (
          <div data-testid="trips-runs-stale-note" role="note" className={`${WARN} m-3`}>
            <b className="block">{r("runs.staleStops", { name, n: stale })}</b>
            {r("runs.staleBody")}
            <div className="pt-2">
              <button type="button" data-testid="trips-runs-stale-clear" className={BTN} onClick={() => edit({ ...draft, staleCleared: true })}>
                {r("runs.staleClear")}
              </button>
            </div>
          </div>
        ) : null}
        {run.stops.length ? (
          <div role="row" className="hidden gap-2 px-4 pt-2 text-xs font-medium text-[color:var(--color-muted)] md:grid md:grid-cols-[2rem_5.5rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <span>{r("runs.col.no")}</span>
            <span>{r("runs.col.time")}</span>
            <span>{r("runs.col.place")}</span>
            <span>{r("runs.col.note")}</span>
            <span>{r("runs.col.booking")}</span>
            <span className="text-right">{r("runs.col.order")}</span>
          </div>
        ) : (
          <p className="px-4 py-3 text-sm text-[color:var(--color-muted)]">{r("runs.noStops")}</p>
        )}
        <ol className="flex min-w-0 flex-col divide-y divide-[color:var(--color-line)]">
          {run.stops.map((s, i) => {
            const f = stopFields(s, "run");
            const was = origLoc.get(s.bookingId);
            const changed = !was || was.where !== run.key || (was.stop !== null && (was.stop.time !== s.time || was.stop.place.trim() !== s.place.trim() || was.stop.note.trim() !== s.note.trim()));
            const who = nameOf(s.bookingId);
            return (
              <li
                key={s.bookingId}
                data-testid={`trips-runs-stop-${s.bookingId}`}
                data-proposed={s.proposed ? "true" : undefined}
                data-changed={changed ? "true" : undefined}
                aria-label={r("runs.stopAria", { n: i + 1 })}
                className={`flex min-w-0 flex-col gap-2 px-4 py-3 md:grid md:grid-cols-[2rem_5.5rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-start ${changed ? "border-l-4 border-l-[color:var(--color-tag-amber)]" : ""} ${s.proposed ? "border-l-4 border-l-[color:var(--color-accent)]" : ""}`}
              >
                <div className="flex min-w-0 items-start gap-2 md:contents">
                  <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-ink)] text-sm font-bold text-[color:var(--color-surface)] md:order-1 md:mt-2">{i + 1}</span>
                  <div className="flex min-w-0 flex-1 flex-col md:order-5 md:pt-1">
                    <b className="text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{who}</b>
                    <span className="flex flex-wrap items-center gap-1 text-sm text-[color:var(--color-ink-soft)]">
                      <span>{paxOf(s.bookingId)}</span>
                      {chipsOf(s, run.key)}
                    </span>
                  </div>
                </div>
                <div className="grid min-w-0 grid-cols-[6rem_minmax(0,1fr)] gap-2 md:contents">
                  {f.time}
                  {f.place}
                </div>
                {f.note}
                <div className="flex min-w-0 items-center gap-2 md:order-6 md:justify-end">
                  <button type="button" data-testid={`trips-runs-stop-up-${s.bookingId}`} aria-label={r("runs.up", { name: who })} className={IB} disabled={i === 0} onClick={() => edit(moveWithin(draft, run.key, i, -1))}>
                    ↑
                  </button>
                  <button type="button" data-testid={`trips-runs-stop-down-${s.bookingId}`} aria-label={r("runs.down", { name: who })} className={IB} disabled={i === run.stops.length - 1} onClick={() => edit(moveWithin(draft, run.key, i, 1))}>
                    ↓
                  </button>
                  <span className="min-w-0 flex-1 md:flex-none">{moveBtn(s.bookingId, r("runs.move"), `trips-runs-move-${s.bookingId}`)}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p data-testid={`trips-runs-end-${run.key}`} className="flex min-w-0 flex-wrap items-center gap-x-2 border-t border-[color:var(--color-line)] px-4 py-2 text-sm text-[color:var(--color-ink-soft)]">
          <span aria-hidden="true">⚑</span>
          <b className="text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{endText}</b>
          <span className="text-[color:var(--color-muted)]">· {r("runs.endHint")}</span>
        </p>
      </section>
    );
  };

  // ── กล่องย้าย ──
  const moveDialog = (() => {
    if (dlg?.kind !== "move") return null;
    const id = dlg.bookingId;
    const cur = locNow.get(id)?.where ?? NONE;
    const n = seatsOfB(id);
    const opts: DestOption[] = [
      ...draft.runs.map((run) => {
        const before = runPeople(plan, run);
        const after = cur === run.key ? before : before + n;
        const over = run.seats !== null && after > run.seats;
        const route = run.stops.map((s) => s.place.trim()).filter(Boolean);
        return {
          key: run.key,
          testid: `trips-runs-dest-${run.key}`,
          title: `${runName(run)}${run.driverName.trim() ? ` · ${run.driverName.trim()}` : ""}`,
          sub: cur === run.key ? r("runs.dest.current") : route.length ? route.join(" → ") : r("runs.noStops"),
          side: run.seats !== null ? r("runs.seatsAfter", { from: before, to: after, seats: run.seats }) : r("runs.peopleAfter", { from: before, to: after }),
          over,
          current: cur === run.key,
          afterPeople: after,
        };
      }),
      {
        key: SELF,
        testid: "trips-runs-dest-self",
        title: r("runs.dest.self"),
        sub: cur === SELF ? r("runs.dest.current") : r("runs.destSelfHint", { place: plan.defaults.self.place, time: plan.defaults.self.time }),
        side: r("runs.peopleAfter", { from: selfPeople, to: cur === SELF ? selfPeople : selfPeople + n }),
        over: false,
        current: cur === SELF,
        afterPeople: cur === SELF ? selfPeople : selfPeople + n,
      },
      { key: NONE, testid: "trips-runs-dest-none", title: r("runs.dest.none"), sub: cur === NONE ? r("runs.dest.current") : r("runs.destNoneHint"), side: "", over: false, current: cur === NONE, afterPeople: null },
    ];
    const willOf = (k: string) => {
      if (k === NONE) return r("runs.willNone");
      const fill = fillFor(draft, plan, id, k);
      if (!fill) return "";
      if (k === SELF) return r("runs.willSelf", { time: fill.time || "—", place: fill.place || "—" });
      const pos = previewPos(draft, id, k, fill);
      if (cur !== SELF && cur !== NONE) return r("runs.willKeep", { time: fill.time || "—", place: fill.place || "—", pos });
      return fill.time ? r("runs.willFill", { time: fill.time, place: fill.place || "—", pos }) : r("runs.willFillNoTime", { place: fill.place || "—" });
    };
    const initial = cur === NONE ? (draft.runs.find((x) => !(x.seats !== null && runPeople(plan, x) + n > x.seats))?.key ?? draft.runs[0]?.key ?? SELF) : cur;
    return (
      <MoveDialog
        r={r}
        title={r("runs.moveTitle", { name: nameOf(id), n })}
        now={r("runs.moveNow", { where: whereText(cur) })}
        options={opts}
        initial={initial}
        willOf={willOf}
        confirmLabelOf={(k) => r("runs.moveConfirm", { name: whereText(k) })}
        onClose={() => setDlg(null)}
        onConfirm={(k) => {
          edit(moveTo(draft, id, k, fillFor(draft, plan, id, k)).draft);
          setDlg(null);
        }}
      />
    );
  })();

  const settingsErr = (v: RunSettings) => {
    const probe = errorsOf({ runs: [{ key: "x", id: null, resourceId: "x", vehicleName: null, seats: null, ...normSettings(v), stops: [], assigned: true, active: true }], self: [], none: [], staleCleared: false }, departTime);
    const e = (k: string) => errText(probe.get(`x.${k}`)) ?? undefined;
    return Object.fromEntries(Object.entries({ driver: e("driver"), endPlace: e("endPlace"), endTime: e("endTime") }).filter(([, v2]) => v2)) as { driver?: string; endPlace?: string; endTime?: string };
  };
  const settingsDialog = (() => {
    if (dlg?.kind !== "settings") return null;
    const run = draft.runs.find((x) => x.key === dlg.runKey);
    if (!run) return null;
    return (
      <SettingsDialog
        r={r}
        name={runName(run)}
        seatsText={run.seats !== null ? r("runs.seatsN", { n: run.seats }) : r("runs.seatsUnknown")}
        people={runPeople(plan, run)}
        initial={{ driverName: run.driverName, endPlace: run.endPlace, endTime: run.endTime }}
        errOf={settingsErr}
        onClose={() => setDlg(null)}
        onApply={(v) => {
          edit(patchRun(draft, run.key, normSettings(v)));
          setDlg(null);
        }}
        onRemove={() => {
          edit(removeRun(draft, run.key));
          setDlg(null);
        }}
      />
    );
  })();
  const lastRun = draft.runs[draft.runs.length - 1];
  const addDialog =
    dlg?.kind === "add" ? (
      <AddDialog
        r={r}
        vans={plan.vans.map((v) => ({ ...v, inPlan: draft.runs.some((x) => x.resourceId === v.id) }))}
        initial={{ driverName: "", endPlace: lastRun?.endPlace ?? "", endTime: lastRun?.endTime ?? "" }}
        canCreate={canCreateVehicle}
        errOf={settingsErr}
        onClose={() => setDlg(null)}
        onCreate={async (name, seats) => {
          try {
            const res = await createResourceAction(unitSlug, { kind: "VAN", name, ...(seats !== null ? { seats } : {}) });
            if (!res.ok) return null;
            router.refresh();
            return res.id;
          } catch {
            return null;
          }
        }}
        onAdd={(vanId, s) => {
          const v = plan.vans.find((x) => x.id === vanId);
          if (v) edit(addRun(draft, v, normSettings(s), orig));
          setDlg(null);
        }}
      />
    ) : null;

  const errCount = errs.size;
  const errWhere = [...new Set([...errs.keys()].map((k) => k.slice(0, k.lastIndexOf("."))))]
    .map((k) => {
      const run = draft.runs.find((x) => x.key === k);
      if (run) return runName(run);
      const l = locNow.get(k);
      return l ? `${whereText(l.where)} · ${nameOf(k)}` : "";
    })
    .filter(Boolean);
  const title = r("runs.title", { date: D.short(d0.localDate), product: T(d0.titleTh, d0.titleEn) });

  return (
    <div data-testid="trips-runs-editor" data-version={base} data-awaiting={awaitV !== null ? "true" : undefined} aria-label={r("runs.aria")} className="flex min-w-0 flex-col gap-4 pb-2">
      {/* ── หัว ── */}
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link data-testid="trips-runs-back" href={manifestHref} onClick={leave(manifestHref)} className="inline-flex min-h-11 items-center text-sm text-[color:var(--color-muted)] underline underline-offset-2">
            ‹ {r("runs.back")}
          </Link>
          <h1 data-testid="trips-runs-title" className="text-xl font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
            {title}
          </h1>
          <p className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
            {r("runs.sub", { time: departTime, people: mf.totals.people })} ·{" "}
            <span data-testid="trips-runs-last-saved">{savedAt ? (plan.plan.savedByName ? r("runs.lastSaved", { time: atOf(savedAt), name: plan.plan.savedByName }) : r("runs.lastSavedAnon", { time: atOf(savedAt) })) : r("runs.neverSaved")}</span>
          </p>
        </div>
        <button
          type="button"
          data-testid="trips-runs-propose"
          className={BTN}
          onClick={() => {
            const p = proposeFill(draft, plan);
            edit(p.draft);
            setProposed([...p.draft.runs.flatMap((x) => x.stops), ...p.draft.self].filter((s) => s.proposed).length);
          }}
        >
          <span aria-hidden="true">✦</span>
          {r("runs.propose")}
        </button>
      </div>

      <p data-testid="trips-runs-reminder" data-started={plan.reminder.started ? "true" : "false"} role="note" className={plan.reminder.started ? WARN : NOTE}>
        <span aria-hidden="true">✉ </span>
        {plan.reminder.started ? r("runs.reminderSent", { when: r("runs.whenAt", { date: D.short(local(plan.reminder.windowFrom).ymd), time: hhmm(local(plan.reminder.windowFrom).minutes) }) }) : r("runs.editorReminderAt", { when: whenOf(plan.reminder.windowFrom) })}
      </p>
      {plan.cuts.bookings ? (
        <p data-testid="trips-runs-cut" role="status" className={WARN}>
          {r("runs.cutBookings", { total: plan.bookingsTotal, shown: Object.keys(plan.bookings).length })}
        </p>
      ) : null}
      {!draft.staleCleared && (staleBy.get(SELF) ?? 0) > 0 ? (
        <div data-testid="trips-runs-stale-note" role="note" className={WARN}>
          <b className="block">{r("runs.staleSelf", { n: staleBy.get(SELF) ?? 0 })}</b>
          {r("runs.staleBody")}
          <div className="pt-2">
            <button type="button" data-testid="trips-runs-stale-clear" className={BTN} onClick={() => edit({ ...draft, staleCleared: true })}>
              {r("runs.staleClear")}
            </button>
          </div>
        </div>
      ) : null}
      {draft.staleCleared ? (
        <p role="status" className={NOTE}>
          {r("runs.staleCleared")}
        </p>
      ) : null}
      {serverErr ? (
        <div ref={errRef} data-testid="trips-runs-error" data-code={serverErr.code} role="alert" className={ALERT}>
          <b className="block">{serverErr.title}</b>
          {serverErr.body}
        </div>
      ) : null}
      {proposed !== null ? (
        <div data-testid="trips-runs-proposed-note" role="status" className="rounded-xl border border-[color:var(--color-accent)] bg-[color:var(--color-accent-soft)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
          <b className="block">{r("runs.proposedNote", { n: proposed })}</b>
          {r("runs.proposedHint")}
        </div>
      ) : null}

      {/* ── ผัง: ยังไม่จัด (มือถือขึ้นก่อน) · รถ · มาเอง · เพิ่มรถ ── */}
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_auto_1fr] lg:items-start">
        <section
          data-testid="trips-runs-unassigned"
          aria-label={r("runs.dest.none")}
          className={`${CARD} lg:col-start-2 lg:row-start-1 ${draft.none.length ? "border-[color:var(--color-note-line)] bg-[color:var(--color-note)]" : ""}`}
        >
          {draft.none.length ? (
            <>
              <header className="border-b border-[color:var(--color-note-line)] px-4 py-3">
                <h2 className="text-base font-bold text-[color:var(--color-ink)]">
                  <span aria-hidden="true">⚠ </span>
                  {r("runs.unassignedTitle", { b: draft.none.length, n: unPeople })}
                </h2>
              </header>
              <ul className="flex min-w-0 flex-col divide-y divide-[color:var(--color-note-line)]">
                {draft.none.map((id) => {
                  const b = plan.bookings[id];
                  const after = afterPlan(id);
                  const sub = [b?.hint ? r("runs.stayHint", { hint: b.hint }) : "", b?.zoneLabel ? r("runs.zoneHint", { zone: b.zoneLabel }) : ""].filter(Boolean).join(" · ");
                  return (
                    <li key={id} data-testid={`trips-runs-un-${id}`} className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                      <div className="flex min-w-0 flex-1 flex-col">
                        <b className="text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
                          {nameOf(id)} · {paxOf(id)}
                        </b>
                        {sub ? <span className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{sub}</span> : null}
                        {after ? <span className="text-sm text-[color:var(--color-tag-amber)]">{`${r("runs.unassignedAfter")} · ${r("runs.bookedAt", { time: atOf(after) })}`}</span> : null}
                      </div>
                      {moveBtn(id, r("runs.place"), `trips-runs-place-${id}`, true)}
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="px-4 py-3">
              <b className="block text-sm text-[color:var(--color-ink)]">✓ {r("runs.allPlaced")}</b>
              <span className="text-sm text-[color:var(--color-ink-soft)]">{r("runs.allPlacedHint", { v: draft.runs.length, n: selfPeople })}</span>
            </div>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-span-3 lg:row-start-1">
          {draft.runs.length === 0 ? (
            plan.vans.length === 0 ? (
              <div data-testid="trips-runs-no-vans" className={`${CARD} items-center gap-2 border-dashed px-5 py-8 text-center`}>
                <b className="text-base text-[color:var(--color-ink)]">{r("runs.noVans")}</b>
                <p className="text-sm text-[color:var(--color-ink-soft)]">{r("runs.noVansHint")}</p>
                {canCreateVehicle ? (
                  <button type="button" data-testid="trips-runs-add-vehicle-link" className={BTN_PRIMARY} onClick={() => setDlg({ kind: "add" })}>
                    {r("runs.addVehicleLink")}
                  </button>
                ) : (
                  <p className="text-sm text-[color:var(--color-muted)]">{r("runs.noVansOwner")}</p>
                )}
              </div>
            ) : (
              <div className={`${CARD} gap-1 border-dashed px-5 py-6`}>
                <b className="text-base text-[color:var(--color-ink)]">{r("runs.noVansInPlan")}</b>
                <p className="text-sm text-[color:var(--color-ink-soft)]">{r("runs.noVansInPlanHint")}</p>
              </div>
            )
          ) : null}
          {draft.runs.map(runCard)}
          <p className="text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{r("runs.noteHelp")}</p>
        </div>

        <section data-testid="trips-runs-self" aria-label={r("runs.dest.self")} className={`${CARD} lg:col-start-2 lg:row-start-2`}>
          <header className="border-b border-[color:var(--color-line)] px-4 py-3">
            <h2 className="text-base font-bold text-[color:var(--color-ink)]">
              <span aria-hidden="true">⚑ </span>
              {r("runs.selfTitle", { b: draft.self.length, n: selfPeople })}
            </h2>
            <p className="text-sm text-[color:var(--color-muted)]">{r("runs.selfHint")}</p>
          </header>
          {draft.self.length === 0 ? <p className="px-4 py-3 text-sm text-[color:var(--color-muted)]">{r("runs.selfEmpty")}</p> : null}
          <ul className="flex min-w-0 flex-col divide-y divide-[color:var(--color-line)]">
            {draft.self.map((s) => {
              const f = stopFields(s, "self");
              return (
                <li key={s.bookingId} data-testid={`trips-runs-stop-${s.bookingId}`} data-proposed={s.proposed ? "true" : undefined} className="flex min-w-0 flex-col gap-2 px-4 py-3">
                  <div className="flex min-w-0 flex-col">
                    <b className="text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{nameOf(s.bookingId)}</b>
                    <span className="flex flex-wrap items-center gap-1 text-sm text-[color:var(--color-ink-soft)]">
                      <span>{paxOf(s.bookingId)}</span>
                      {chipsOf(s, SELF)}
                    </span>
                  </div>
                  <div className="grid min-w-0 grid-cols-[6rem_minmax(0,1fr)] gap-2">
                    {f.time}
                    {f.place}
                  </div>
                  {moveBtn(s.bookingId, r("runs.move"), `trips-runs-move-${s.bookingId}`)}
                </li>
              );
            })}
          </ul>
        </section>

        <section data-testid="trips-runs-add" className={`${CARD} flex-row flex-wrap items-center justify-between gap-3 px-4 py-3 lg:col-start-2 lg:row-start-3`}>
          <span className="flex min-w-0 flex-col">
            <b className="text-sm text-[color:var(--color-ink)]">{r("runs.addTitleCard")}</b>
            <span className="text-sm text-[color:var(--color-ink-soft)]">{r("runs.addHint", { n: plan.vans.length })}</span>
          </span>
          <button type="button" data-testid="trips-runs-add-btn" className={BTN} onClick={() => setDlg({ kind: "add" })}>
            {r("runs.add")}
          </button>
        </section>
      </div>

      {saved ? (
        <div data-testid="trips-runs-saved" data-version={saved.version} data-dropped={saved.dropped} data-over={saved.over ? "true" : undefined} role="status" className="flex min-w-0 flex-col gap-0.5 rounded-xl bg-[color:var(--color-ink)] px-4 py-3 text-sm text-[color:var(--color-surface)] [overflow-wrap:anywhere]">
          <b>✓ {r("runs.saved", { v: saved.version })}</b>
          {saved.lines.map((x, i) => (
            <span key={`${i}:${x}`}>{x}</span>
          ))}
        </div>
      ) : null}

      {/* ── แถบบันทึกติดล่าง ── */}
      <div data-testid="trips-runs-savebar" className="sticky bottom-0 z-10 flex min-w-0 flex-col gap-2 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-4 py-3 shadow-sm sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 flex-col text-sm">
          {saving ? (
            <>
              <b>{r("runs.saving")}</b>
              <span className="text-[color:var(--color-muted)]">{r("runs.savingHint")}</span>
            </>
          ) : errCount > 0 ? (
            <>
              <b className="text-[color:var(--color-danger)]">{r("runs.err.fixFirst", { n: errCount })}</b>
              <span className="text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{errWhere.join(" · ")}</span>
            </>
          ) : (
            <>
              <b>{dirty ? r("runs.dirty", { n: changes.length }) : r("runs.clean")}</b>
              {draft.none.length ? <span className="text-[color:var(--color-ink-soft)]">{r("runs.dirtyUnassigned", { n: draft.none.length })}</span> : null}
            </>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button type="button" data-testid="trips-runs-cancel" className={BTN} disabled={!dirty || saving || awaitV !== null} onClick={discard}>
            {r("runs.cancel")}
          </button>
          <button type="button" data-testid="trips-runs-save" aria-busy={saving ? true : undefined} className={BTN_PRIMARY} disabled={!dirty || saving || awaitV !== null || errCount > 0} onClick={save}>
            {saving ? r("runs.saving") : r("runs.save")}
          </button>
        </div>
      </div>

      {moveDialog}
      {settingsDialog}
      {addDialog}
      {dlg?.kind === "stale" ? <StaleDialog r={r} items={dlg.items} onReload={reload} onClose={() => setDlg(null)} /> : null}
      {dlg?.kind === "after" ? (
        <AfterDialog
          r={r}
          sentAt={hhmm(local(plan.reminder.windowFrom).minutes)}
          rows={dlg.rows}
          copyText={dlg.rows.map((x) => `${x.who}: ${x.got} → ${x.now}`).join("\n")}
          manifestHref={manifestHref}
          onClose={() => setDlg(null)}
        />
      ) : null}
      {dlg?.kind === "leave" ? (
        <LeaveDialog
          r={r}
          n={changes.length}
          v={plan.version}
          onStay={() => setDlg(null)}
          onLeave={() => {
            const href = dlg.href;
            setDraft(orig);
            setDlg(null);
            router.push(href);
          }}
        />
      ) : null}
    </div>
  );
}
