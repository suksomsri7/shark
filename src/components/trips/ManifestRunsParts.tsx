"use client";
// TRIPS T1.4b ▸ ชิ้นส่วนของตัวแก้แผนรถ (ภาพ 12c ฉาก C D H J O): แถบที่นั่ง · ป้าย · กล่องย้าย · เพิ่มรถ · ตั้งค่ารถ · มีคนแก้ก่อน · ต้องแจ้งลูกค้าเอง · ออกโดยไม่บันทึก
//   ใช้กล่อง Dialog เดิมของจอทัวร์ (ProductsScreenParts) — โฟกัสวนในกล่อง · Esc ปิด · มือถือเป็นแผ่นล่างเต็มกว้าง
//   🔴 แสดงผล/รับค่าเท่านั้น — ตัวแก้เป็นผู้ถือร่าง · บันทึกผ่าน saveVehiclePlanAction ที่ตัวแก้เท่านั้น
import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { DRIVER_NAME_MAX, END_PLACE_MAX } from "@/lib/modules/trips/vehicle-plan-core";
import { normHm } from "./ManifestRunsModel";
import { BTN, BTN_PRIMARY, Dialog, ErrorLine, Field, INPUT } from "./ProductsScreenParts";
import { BTN_DANGER } from "./DepartureParts";

export const RT = () => {
  const t = useTranslations("trips");
  return (k: string, p?: Record<string, string | number>) => t(`manifest.${k}`, p);
};
export type RText = ReturnType<typeof RT>;

const CHIP: Record<string, string> = {
  changed: "border border-[color:var(--color-tag-amber)] text-[color:var(--color-tag-amber)]",
  new: "bg-[color:var(--color-accent)] text-[color:var(--color-accent-fg)]",
  proposed: "border border-dashed border-[color:var(--color-accent)] text-[color:var(--color-accent)]",
  moved: "border border-[color:var(--color-ink-soft)] text-[color:var(--color-ink-soft)]",
  danger: "border border-[color:var(--color-danger)] font-bold text-[color:var(--color-danger)]",
};
export function Chip({ kind, children, testid }: { kind: keyof typeof CHIP; children: ReactNode; testid?: string }) {
  return (
    <span data-testid={testid} data-chip={kind} className={`inline-flex items-center whitespace-nowrap rounded-md px-1.5 py-0 text-xs ${CHIP[kind]}`}>
      {children}
    </span>
  );
}

/** ตัวนับที่นั่ง: รถตั้งที่นั่ง ⇒ แถบ + "used/seats ที่นั่ง" (เกิน = สีอันตราย) · ไม่ตั้ง ⇒ "n คน" ไม่มีแถบ ไม่เตือน (มติรอบ 2 ข้อ 7) */
export function SeatMeter({ used, seats, testid, r }: { used: number; seats: number | null; testid: string; r: RText }) {
  const over = seats !== null && used > seats;
  const pct = seats ? Math.min(100, Math.round((used * 100) / seats)) : 0;
  return (
    <span data-testid={testid} data-people={used} data-seats={seats ?? ""} data-over={over ? "true" : undefined} className="inline-flex items-center gap-2 whitespace-nowrap">
      {seats !== null ? (
        <span aria-hidden="true" className="inline-block h-1.5 w-20 overflow-hidden rounded-full bg-[color:var(--color-surface-2)]">
          <span className={`block h-full ${over ? "bg-[color:var(--color-danger)]" : "bg-[color:var(--color-ink)]"}`} style={{ width: `${pct}%` }} />
        </span>
      ) : null}
      <b className={`text-sm tabular-nums ${over ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-ink)]"}`}>{seats !== null ? r("runs.seats", { used, seats }) : r("runs.people", { n: used })}</b>
    </span>
  );
}

export type DestOption = { key: string; testid: string; title: string; sub: string; side: string; over: boolean; current: boolean; afterPeople: number | null };
/** กล่อง "ย้าย … ไปที่…" (ภาพ C) — รถแต่ละคัน (ก่อน → หลัง · เกิน = แดง แต่เลือกได้) · มาเอง · ยังไม่จัด · กล่องฟ้า "ระบบจะเติมให้" */
export function MoveDialog({
  r,
  title,
  now,
  options,
  initial,
  willOf,
  confirmLabelOf,
  onConfirm,
  onClose,
}: {
  r: RText;
  title: string;
  now: string;
  options: DestOption[];
  initial: string;
  willOf: (key: string) => string;
  confirmLabelOf: (key: string) => string;
  onConfirm: (key: string) => void;
  onClose: () => void;
}) {
  const [pick, setPick] = useState(initial);
  const cur = options.find((o) => o.current)?.key;
  return (
    <Dialog title={title} onClose={onClose} closeLabel={r("runs.close")}>
      <div data-testid="trips-runs-move-dialog" className="flex min-w-0 flex-col gap-3">
        <p className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{now}</p>
        <div role="radiogroup" aria-label={title} className="flex min-w-0 flex-col gap-2">
          {options.map((o) => (
            <label
              key={o.key}
              className={`flex min-h-11 min-w-0 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${pick === o.key ? "border-2 border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"} ${o.current ? "bg-[color:var(--color-surface-2)]" : ""}`}
            >
              <input type="radio" name="trips-runs-dest" data-testid={o.testid} data-after-people={o.afterPeople ?? ""} checked={pick === o.key} onChange={() => setPick(o.key)} className="size-5 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{o.title}</b>
                <span className="text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{o.sub}</span>
              </span>
              <span className={`shrink-0 text-right text-sm tabular-nums ${o.over ? "font-bold text-[color:var(--color-danger)]" : "text-[color:var(--color-ink-soft)]"}`}>
                {o.side}
                {o.over ? <span className="block text-xs">{r("runs.seatsOver")}</span> : null}
              </span>
            </label>
          ))}
        </div>
        {pick !== cur ? (
          <div data-testid="trips-runs-move-fill" className="rounded-xl border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
            <b className="block">{r("runs.willFillTitle")}</b>
            {willOf(pick)}
          </div>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose}>
            {r("runs.close")}
          </button>
          <button type="button" data-testid="trips-runs-move-confirm" className={BTN_PRIMARY} disabled={pick === cur} onClick={() => onConfirm(pick)}>
            {confirmLabelOf(pick)}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

export type RunSettings = { driverName: string; endPlace: string; endTime: string };
function RunFields({ r, v, set, errs }: { r: RText; v: RunSettings; set: (v: RunSettings) => void; errs: { driver?: string; endPlace?: string; endTime?: string } }) {
  return (
    <>
      <Field label={r("runs.field.driver")} hint={r("runs.field.driverHelp")}>
        <input data-testid="trips-runs-field-driver" className={INPUT} maxLength={DRIVER_NAME_MAX + 20} value={v.driverName} aria-invalid={errs.driver ? true : undefined} onChange={(e) => set({ ...v, driverName: e.target.value })} />
        <ErrorLine text={errs.driver ?? null} />
      </Field>
      <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <Field label={r("runs.field.endPlace")}>
          <input data-testid="trips-runs-field-endplace" className={INPUT} maxLength={END_PLACE_MAX + 20} value={v.endPlace} aria-invalid={errs.endPlace ? true : undefined} onChange={(e) => set({ ...v, endPlace: e.target.value })} />
          <ErrorLine text={errs.endPlace ?? null} />
        </Field>
        <Field label={r("runs.field.endTime")}>
          <input data-testid="trips-runs-field-endtime" inputMode="numeric" placeholder="07:50" maxLength={5} autoComplete="off" className={INPUT} value={v.endTime} aria-invalid={errs.endTime ? true : undefined} onChange={(e) => set({ ...v, endTime: e.target.value })} onBlur={(e) => set({ ...v, endTime: e.target.value.trim() ? normHm(e.target.value) : "" })} />
          <ErrorLine text={errs.endTime ?? null} />
        </Field>
      </div>
    </>
  );
}

export type VanOption = { id: string; name: string; seats: number | null; assigned: boolean; inPlan: boolean };
/** "เพิ่มรถเข้าแผน" (ภาพ D ซ้าย) — รถของร้าน (อยู่ในแผนแล้วกดไม่ได้ · ยังไม่ผูก ⇒ ผูกให้ตอนบันทึก) + เพิ่มรถใหม่ของร้าน (ผู้มีสิทธิ์ทรัพยากร · มติรอบ 2 ข้อ 4) */
export function AddDialog({
  r,
  vans,
  initial,
  canCreate,
  errOf,
  onCreate,
  onAdd,
  onClose,
}: {
  r: RText;
  vans: VanOption[];
  initial: RunSettings;
  canCreate: boolean;
  /** ตัวตรวจเดียวกับกล่องตั้งค่ารถ (มติรอบ 5 ข้อ 4) */
  errOf: (v: RunSettings) => { driver?: string; endPlace?: string; endTime?: string };
  onCreate: (name: string, seats: number | null) => Promise<string | null>;
  onAdd: (vanId: string, s: RunSettings) => void;
  onClose: () => void;
}) {
  const [pick, setPick] = useState<string>(vans.find((v) => !v.inPlan)?.id ?? "");
  const [v, setV] = useState<RunSettings>(initial);
  const [nName, setNName] = useState("");
  const [nSeats, setNSeats] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const chosen = vans.find((x) => x.id === pick && !x.inPlan);
  const errs = errOf(v);
  const bad = Object.keys(errs).length > 0;
  const create = async () => {
    const name = nName.trim();
    const seats = nSeats.trim() ? Number(nSeats.trim()) : null;
    if (!name || name.length > 80 || (seats !== null && (!Number.isInteger(seats) || seats < 1 || seats > 999))) {
      setMsg({ ok: false, text: r("runs.newVehicleErr") });
      return;
    }
    setBusy(true);
    setMsg(null);
    const id = await onCreate(name, seats);
    setBusy(false);
    if (!id) setMsg({ ok: false, text: r("runs.newVehicleErr") });
    else {
      setMsg({ ok: true, text: r("runs.newVehicleDone", { name }) });
      setNName("");
      setNSeats("");
      setPick(id);
    }
  };
  return (
    <Dialog title={r("runs.addTitle")} onClose={onClose} closeLabel={r("runs.close")} busy={busy}>
      <div data-testid="trips-runs-add-dialog" className="flex min-w-0 flex-col gap-3">
        <span className="text-sm font-medium text-[color:var(--color-ink)]">{r("runs.addPick")}</span>
        {vans.length === 0 ? <p className="text-sm text-[color:var(--color-muted)]">{r("runs.noVans")}</p> : null}
        <div role="radiogroup" aria-label={r("runs.addPick")} className="flex min-w-0 flex-col gap-2">
          {vans.map((x) => (
            <label key={x.id} className={`flex min-h-11 min-w-0 items-center gap-3 rounded-xl border px-3 py-2 ${x.inPlan ? "cursor-not-allowed bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]" : "cursor-pointer"} ${pick === x.id && !x.inPlan ? "border-2 border-[color:var(--color-ink)]" : "border-[color:var(--color-line)]"}`}>
              <input type="radio" name="trips-runs-van" data-testid={`trips-runs-van-${x.id}`} disabled={x.inPlan} checked={pick === x.id && !x.inPlan} onChange={() => setPick(x.id)} className="size-5 shrink-0" />
              <span className="flex min-w-0 flex-1 flex-col">
                <b className="text-sm [overflow-wrap:anywhere]">{x.name}</b>
                <span className="text-sm text-[color:var(--color-muted)]">{x.inPlan ? r("runs.inPlan") : x.assigned ? r("runs.linked") : r("runs.notLinked")}</span>
              </span>
              <span className="shrink-0 text-sm tabular-nums text-[color:var(--color-ink-soft)]">{x.seats !== null ? r("runs.seatsN", { n: x.seats }) : r("runs.seatsUnknown")}</span>
            </label>
          ))}
        </div>
        {canCreate ? (
          <details className="rounded-xl border border-dashed border-[color:var(--color-line)] px-3 py-2" open={vans.length === 0}>
            <summary data-testid="trips-runs-new-vehicle" className="min-h-11 cursor-pointer py-2 text-sm font-medium text-[color:var(--color-ink)]">
              {r("runs.newVehicle")}
            </summary>
            <div className="grid min-w-0 grid-cols-1 gap-2 pb-2 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end">
              <Field label={r("runs.newVehicleName")}>
                <input data-testid="trips-runs-new-vehicle-name" className={INPUT} maxLength={80} value={nName} onChange={(e) => setNName(e.target.value)} />
              </Field>
              <Field label={r("runs.newVehicleSeats")}>
                <input data-testid="trips-runs-new-vehicle-seats" className={INPUT} inputMode="numeric" value={nSeats} onChange={(e) => setNSeats(e.target.value.replace(/[^\d]/g, ""))} />
              </Field>
              <button type="button" data-testid="trips-runs-new-vehicle-create" className={BTN} disabled={busy} onClick={create}>
                {r("runs.newVehicleBtn")}
              </button>
            </div>
            {msg ? (
              <p role={msg.ok ? "status" : "alert"} className={`pb-2 text-sm ${msg.ok ? "text-[color:var(--color-ink)]" : "text-[color:var(--color-danger)]"}`}>
                {msg.text}
              </p>
            ) : null}
          </details>
        ) : null}
        <RunFields r={r} v={v} set={setV} errs={errs} />
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose}>
            {r("runs.close")}
          </button>
          <button type="button" data-testid="trips-runs-add-confirm" className={BTN_PRIMARY} disabled={!chosen || busy || bad} onClick={() => chosen && !bad && onAdd(chosen.id, v)}>
            {chosen ? r("runs.addBtn", { name: chosen.name }) : r("runs.addNone")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** "ตั้งค่ารถ" (ภาพ D ขวา) — รถล็อก (เปลี่ยนคัน = เอาออก + เพิ่มใหม่ · MJ-1) · ชื่อคนขับ · ปลายทาง · เวลาถึง · เอารถออก */
export function SettingsDialog({
  r,
  name,
  seatsText,
  people,
  initial,
  errOf,
  onApply,
  onRemove,
  onClose,
}: {
  r: RText;
  name: string;
  seatsText: string;
  people: number;
  initial: RunSettings;
  errOf: (v: RunSettings) => { driver?: string; endPlace?: string; endTime?: string };
  onApply: (v: RunSettings) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [v, setV] = useState<RunSettings>(initial);
  const errs = errOf(v);
  return (
    <Dialog title={r("runs.settingsTitle", { name })} onClose={onClose} closeLabel={r("runs.close")}>
      <div data-testid="trips-runs-settings-dialog" className="flex min-w-0 flex-col gap-3">
        <Field label={r("runs.addPick")} hint={r("runs.vehicleLocked")}>
          <input className={`${INPUT} bg-[color:var(--color-surface-2)]`} value={`${name} · ${seatsText}`} readOnly aria-readonly="true" />
        </Field>
        <RunFields r={r} v={v} set={setV} errs={errs} />
        <div className="flex min-w-0 flex-col gap-2 rounded-xl border-l-4 border-[color:var(--color-danger)] bg-[color:var(--color-surface-2)] px-3 py-2 text-sm">
          <b>{r("runs.removeTitle")}</b>
          <span className="[overflow-wrap:anywhere]">{r("runs.removeHint", { n: people })}</span>
          <span>
            <button type="button" data-testid="trips-runs-settings-remove" className={BTN_DANGER} onClick={onRemove}>
              {r("runs.remove")}
            </button>
          </span>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={BTN} onClick={onClose}>
            {r("runs.close")}
          </button>
          <button type="button" data-testid="trips-runs-settings-apply" className={BTN_PRIMARY} disabled={Object.keys(errs).length > 0} onClick={() => onApply(v)}>
            {r("runs.apply")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** กล่อง STALE (ภาพ H) — ไม่รวมให้อัตโนมัติ · บอกสิ่งที่ผู้ใช้แก้ไว้ (จากร่างฝั่งจอ) · โหลดแผนล่าสุด / ปิด (ดูร่างต่อ) */
export function StaleDialog({ r, items, onReload, onClose }: { r: RText; items: string[]; onReload: () => void; onClose: () => void }) {
  return (
    <Dialog title={r("runs.err.stale")} onClose={onClose} closeLabel={r("runs.close")}>
      <div data-testid="trips-runs-stale" role="alertdialog" aria-label={r("runs.err.stale")} className="flex min-w-0 flex-col gap-3">
        <p className="text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]">{r("runs.err.staleBody")}</p>
        <div className="rounded-xl border border-[color:var(--color-line)] px-3 py-2 text-sm">
          <b>{r("runs.err.staleYours", { n: items.length })}</b>
          <ul className="list-disc pl-5">
            {items.map((x, i) => (
              <li key={`${i}:${x}`} className="[overflow-wrap:anywhere]">
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" data-testid="trips-runs-stale-close" className={BTN} onClick={onClose}>
            {r("runs.err.staleClose")}
          </button>
          <button type="button" data-testid="trips-runs-reload" className={BTN_PRIMARY} onClick={onReload}>
            {r("runs.err.reload")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

/** หลังบันทึกเมื่อข้อความเตือนออกไปแล้ว (ภาพ J · AFTER_REMINDER) — รายการที่ต้องแจ้งเอง · ระบบไม่ส่งข้อความใหม่ (มติ B5) */
export function AfterDialog({ r, sentAt, rows, copyText, manifestHref, onClose }: { r: RText; sentAt: string; rows: { key: string; who: string; got: string; now: string }[]; copyText: string; manifestHref: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Dialog title={r("runs.after.title", { n: rows.length })} onClose={onClose} closeLabel={r("runs.close")} wide>
      <div data-testid="trips-runs-after-reminder" className="flex min-w-0 flex-col gap-3">
        <p className="text-sm [overflow-wrap:anywhere]">{r("runs.after.body", { time: sentAt })}</p>
        <div className="flex min-w-0 flex-col divide-y divide-[color:var(--color-line)] rounded-xl border border-[color:var(--color-line)] text-sm">
          <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2 bg-[color:var(--color-surface-2)] px-3 py-2 font-medium text-[color:var(--color-muted)] sm:grid">
            <span>{r("runs.after.booker")}</span>
            <span>{r("runs.after.got")}</span>
            <span>{r("runs.after.new")}</span>
          </div>
          {rows.map((x) => (
            <div key={x.key} data-testid={`trips-runs-after-row-${x.key}`} className="grid min-w-0 grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] sm:gap-2">
              <b className="[overflow-wrap:anywhere]">{x.who}</b>
              <span className="text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
                <span className="sm:hidden">{r("runs.after.got")}: </span>
                {x.got}
              </span>
              <b className="[overflow-wrap:anywhere]">
                <span className="font-normal sm:hidden">{r("runs.after.new")}: </span>
                {x.now}
              </b>
            </div>
          ))}
        </div>
        <p className="text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">{r("runs.after.hint")}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" data-testid="trips-runs-after-copy" className={BTN} onClick={copy}>
            {copied ? r("runs.after.copied") : r("runs.after.copy")}
          </button>
          <a href={manifestHref} className={BTN_PRIMARY}>
            {r("runs.after.toManifest")}
          </a>
        </div>
      </div>
    </Dialog>
  );
}

/** ออกโดยไม่บันทึก? (ภาพ O) */
export function LeaveDialog({ r, n, v, onStay, onLeave }: { r: RText; n: number; v: number; onStay: () => void; onLeave: () => void }) {
  return (
    <Dialog title={r("runs.leave.title")} onClose={onStay} closeLabel={r("runs.close")}>
      <div data-testid="trips-runs-leave" className="flex min-w-0 flex-col gap-3">
        <p className="text-sm [overflow-wrap:anywhere]">{r("runs.leave.body", { n, v })}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" data-testid="trips-runs-leave-stay" className={BTN} onClick={onStay}>
            {r("runs.leave.stay")}
          </button>
          <button type="button" data-testid="trips-runs-leave-go" className={BTN_DANGER} onClick={onLeave}>
            {r("runs.leave.go")}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
