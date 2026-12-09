"use client";
// TRIPS T1.4 ▸ ใบรายชื่อรายวันของรอบ ฝั่งร้าน (ภาพ 12 ส่วนจอใหญ่): หัว · ตัวสลับมุมมอง · แถบปุ่ม · การ์ดสรุป 6 ใบ · แถบแจ้ง · กลุ่ม (ตาราง/การ์ด) · ผังพิมพ์ · กล่องข้อมูลสุขภาพ
//   ข้อมูลทั้งหมดจาก loadManifestVM · URL: ?view=pickup|booking (ลิงก์จริง) · ส่วนที่ยังไม่เปิดใช้ = ปุ่มกดไม่ได้ + ข้อความบอกตรง ๆ
//   🔴 แสดงผลเท่านั้น — ไม่บวกเลข ไม่ตัดสินสถานะ ไม่คิดวันเวลา (ทุกค่ามาจาก VM) · เงินผ่าน formatBaht เท่านั้น · ข้อมูลสุขภาพไม่อยู่ในไฟล์นี้
//   🔴 พิมพ์: บันทึกการพิมพ์ที่เซิร์ฟเวอร์สำเร็จก่อน แล้วจึงเปิดกล่องพิมพ์ของเบราว์เซอร์ · ส่งออก: เซิร์ฟเวอร์บันทึกแล้วคืนไฟล์ ⇒ ดาวน์โหลดจากหน่วยความจำ (ไม่มีลิงก์ใช้ซ้ำ)
import { useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import type { ManifestVM } from "@/lib/modules/trips";
import { exportManifestCsvAction, recordManifestPrintAction } from "@/lib/modules/trips/manifest-actions";
import { BTN, BTN_PRIMARY } from "./ProductsScreenParts";
import { SEG_OFF, SEG_ON, SEG_WRAP } from "./DepartureParts";
import { MfNotYet, useMfText } from "./ManifestParts";
import { hhmm, utcToLocal } from "@/lib/modules/trips/departures-core";
import ManifestGroups from "./ManifestTable";
import ManifestPrint from "./ManifestPrint";
import { HealthDialog } from "./ManifestDialogs";
import CrewLinkDialog from "./close/CrewLinkDialog";

const NOTE = "rounded-lg border border-dashed border-[color:var(--color-line)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]";
/** BOM ของ UTF-8 (เขียนเป็น escape — ไม่ใช่อักขระมองไม่เห็นในซอร์ส) */
const BOM = "\uFEFF";
const REVOKE_DELAY_MS = 60_000;
const CUT_KEYS = ["runs", "itemGroups", "items", "resourceUses", "paxTypes"] as const;
const WARN = "rounded-lg border-l-4 border-[color:var(--color-tag-amber)] bg-[color:var(--color-note)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]";
const NOTE_SOLID = "rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 text-sm text-[color:var(--color-ink)] [overflow-wrap:anywhere]";
const ALERT ="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm font-medium text-[color:var(--color-danger)] [overflow-wrap:anywhere]";

/**
 * ขนาดตัวเลขใหญ่ของการ์ดตามความยาวข้อความ — ตัวเลขไม่ขึ้นบรรทัดกลางตัวเลข (whitespace-nowrap) ที่ 1440 (6 การ์ด) และ 390 (2 การ์ด)
 * การ์ดแคบสุด ≈ 138 px ของเนื้อหา: ≤ 6 ตัว = 24 px · ≤ 9 = 20 px · ≤ 12 = 18 px · ≤ 14 = 16 px · ยาวกว่านั้น = 14 px
 */
function kpiSize(value: string): string {
  const n = value.length;
  if (n <= 6) return "text-2xl";
  if (n <= 9) return "text-xl";
  if (n <= 12) return "text-lg";
  if (n <= 14) return "text-base";
  return "text-sm";
}

function Kpi({ "data-testid": testid, label, value, children }: { "data-testid": string; label: string; value: string; children?: ReactNode }) {
  return (
    <div data-testid={testid} className="flex min-w-0 flex-col gap-1 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-4">
      <span className="text-sm text-[color:var(--color-muted)]">{label}</span>
      <b className={`${kpiSize(value)} whitespace-nowrap font-bold leading-tight tabular-nums text-[color:var(--color-ink)]`}>{value}</b>
      <div className="flex min-w-0 flex-col gap-0.5 text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{children}</div>
    </div>
  );
}

export default function ManifestScreen({ unitSlug, vm, channels, printedBy, caps = { canShare: false, canClose: false } }: { unitSlug: string; vm: ManifestVM; channels: readonly string[]; printedBy: string; caps?: { canShare: boolean; canClose: boolean } }) {
  const X = useMfText(channels);
  const { t, D, T } = X;
  const d = vm.departure;
  const tot = vm.totals;
  const base = `/app/u/${unitSlug}/trips/departures`;
  const self = `${base}/${encodeURIComponent(d.id)}/manifest`;
  const backHref = `${base}?view=week&start=${d.localDate}&dep=${encodeURIComponent(d.id)}`;
  const [working, setWorking] = useState<"print" | "export" | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [printedAt, setPrintedAt] = useState(vm.unit.nowLocal);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exported, setExported] = useState<{ rows: number; truncated: boolean } | null>(null);
  const [healthOpen, setHealthOpen] = useState(false);
  const [sendOpen, setSendOpen] = useState(false);
  const codeText = (code: string | undefined, fallback: string) => (code === "FORBIDDEN" || code === "NOT_FOUND" ? t(`errors.${code}`) : fallback);

  const onPrint = async () => {
    if (working) return;
    setWorking("print");
    setPrintError(null);
    try {
      const r = await recordManifestPrintAction(unitSlug, { departureId: d.id });
      if (!r.ok) {
        setPrintError(codeText(r.code, t("manifest.print.error")));
        return;
      }
      // เวลาที่ขึ้นบนกระดาษ = เวลาที่เซิร์ฟเวอร์บันทึกการพิมพ์ (เวลาร้าน) — ให้ผังพิมพ์อัปเดตก่อนเปิดกล่องพิมพ์
      flushSync(() => setPrintedAt(r.value.printedLocal));
      window.print();
    } catch {
      setPrintError(t("manifest.print.error"));
    } finally {
      setWorking(null);
    }
  };
  const onExport = async () => {
    if (working) return;
    setWorking("export");
    setExportError(null);
    setExported(null);
    try {
      const r = await exportManifestCsvAction(unitSlug, { departureId: d.id });
      if (!r.ok) {
        setExportError(codeText(r.code, t("manifest.export.error")));
        return;
      }
      // BOM ใส่ตอนสร้างไฟล์ฝั่งเบราว์เซอร์ (ตัวถอดรหัสคำตอบของ server action ตัด BOM นำหน้าทิ้ง) — Excel จึงอ่านภาษาไทยได้เมื่อดับเบิลคลิก
      const body = r.value.csv.startsWith(BOM) ? r.value.csv.slice(BOM.length) : r.value.csv;
      const url = URL.createObjectURL(new Blob([BOM, body], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = r.value.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      // ปล่อยหน่วยความจำหลังเบราว์เซอร์เริ่มดาวน์โหลดแล้ว (คืนทันทีทำให้บางเบราว์เซอร์ยกเลิกการดาวน์โหลด)
      window.setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
      setExported({ rows: r.value.rows, truncated: r.value.truncated });
    } catch {
      setExportError(t("manifest.export.error"));
    } finally {
      setWorking(null);
    }
  };

  const ratio = (a: number | null, b: number | null) => (a === null || b === null ? "—" : t("manifest.kpi.ratio", { a, b }));
  const names = (list: readonly { name: string }[]) => list.map((r) => r.name).join(", ");
  const partial = vm.truncated || vm.paxTruncated;
  const cutParts = CUT_KEYS.filter((k) => tot.cuts[k]).map((k) => t(`manifest.cut.${k}`));
  // TRIPS T1.4b ▸ แผนรถ: สิทธิ์/สถานะ · เวลาข้อความเตือน · การจองใหม่หลังจัดรถ ◂
  const cancelled = d.status === "CANCELLED";
  const runsEditable = vm.flags.canEditRuns && !cancelled;
  const runsOff = cancelled ? t("manifest.runs.editOff.cancelled") : t("manifest.runs.editOff.noPerm");
  const remAt = utcToLocal(vm.unit.tz, new Date(vm.reminder.windowFrom));
  const remWhen = vm.reminder.started
    ? t("manifest.runs.whenAt", { date: D.short(remAt.ymd), time: hhmm(remAt.minutes) })
    : remAt.ymd === vm.unit.today
      ? t("manifest.runs.whenToday", { time: hhmm(remAt.minutes), date: D.short(remAt.ymd) })
      : t("manifest.runs.whenAt", { date: D.short(remAt.ymd), time: hhmm(remAt.minutes) });
  const unGroup = vm.groups.find((g) => g.kind === "UNASSIGNED");
  const hasRuns = vm.groups.some((g) => g.kind === "RUN" || g.kind === "SELF");
  const savedLocal = vm.plan ? utcToLocal(vm.unit.tz, new Date(vm.plan.savedAt)) : null;

  return (
    <div data-testid="trips-mf" className="flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-4 print:hidden">
        {/* ── หัว: ทางเดินกลับ · ชื่อ · สถานะรอบ · เรือ/ไกด์ ── */}
        <div className="flex min-w-0 flex-col gap-2">
          <nav aria-label={t("manifest.aria")} className="flex min-w-0 flex-wrap items-center gap-x-1.5 text-sm text-[color:var(--color-muted)]">
            <Link data-testid="trips-mf-back" href={backHref} className="inline-flex min-h-11 items-center underline underline-offset-2">
              {t("manifest.back")}
            </Link>
            <span aria-hidden="true">›</span>
            <span className="whitespace-nowrap">{D.full(d.localDate)}</span>
          </nav>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <h1 data-testid="trips-mf-title" className="min-w-0 text-xl font-bold text-[color:var(--color-ink)] [overflow-wrap:anywhere]">
              {t("manifest.title", { product: T(d.titleTh, d.titleEn) })}
            </h1>
            <span data-testid="trips-mf-status" data-status={d.status} className="inline-flex items-center whitespace-nowrap rounded-md border border-[color:var(--color-ink)] px-2 py-0.5 text-sm text-[color:var(--color-ink)]">
              {X.depStatus(d.status)}
            </span>
          </div>
          <p className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">
            {t("manifest.dateTime", { date: D.short(d.localDate), time: d.timeText })}
            {d.optionTh ? ` · ${T(d.optionTh, d.optionEn)}` : ""}
          </p>
          <div data-testid="trips-mf-resources" className="flex min-w-0 flex-wrap gap-2 text-sm text-[color:var(--color-ink)]">
            {d.boats.length ? <span className="rounded-md bg-[color:var(--color-surface-2)] px-2 py-0.5 [overflow-wrap:anywhere]">{t("manifest.resources.boat", { names: names(d.boats) })}</span> : null}
            {d.guides.length ? <span className="rounded-md bg-[color:var(--color-surface-2)] px-2 py-0.5 [overflow-wrap:anywhere]">{t("manifest.resources.guide", { names: names(d.guides) })}</span> : null}
            {d.boats.length === 0 && d.guides.length === 0 ? <span className="text-[color:var(--color-muted)]">{t("manifest.resources.none")}</span> : null}
          </div>
        </div>

        {/* ── ตัวสลับมุมมอง + แถบปุ่ม (แถวเดียว ห่อบรรทัดได้ ไม่กองแนวตั้ง) ── */}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <nav aria-label={t("manifest.view.aria")} className={SEG_WRAP}>
            <Link data-testid="trips-mf-view-pickup" href={self} scroll={false} aria-current={vm.view === "pickup" ? "page" : undefined} className={vm.view === "pickup" ? SEG_ON : SEG_OFF}>
              {t("manifest.view.pickup")}
            </Link>
            <Link data-testid="trips-mf-view-booking" href={`${self}?view=booking`} scroll={false} aria-current={vm.view === "booking" ? "page" : undefined} className={vm.view === "booking" ? SEG_ON : SEG_OFF}>
              {t("manifest.view.booking")}
            </Link>
            <MfNotYet data-testid="trips-mf-view-agency" label={t("manifest.view.agency")} hint={t("manifest.notYet.agency")} className={`${SEG_OFF} disabled:cursor-not-allowed`} />
          </nav>
          <div data-testid="trips-mf-actions" role="group" aria-label={t("manifest.actions.aria")} className="flex min-w-0 flex-wrap gap-2">
            <button type="button" data-testid="trips-mf-print" className={BTN_PRIMARY} disabled={working !== null} onClick={onPrint}>
              {working === "print" ? t("manifest.actions.working") : t("manifest.actions.print")}
            </button>
            <button type="button" data-testid="trips-mf-export" className={BTN} disabled={working !== null} onClick={onExport}>
              {working === "export" ? t("manifest.actions.working") : t("manifest.actions.export")}
            </button>
            {vm.flags.canSeeHealth ? (
              <button type="button" data-testid="trips-mf-health" className={BTN} onClick={() => setHealthOpen(true)}>
                {t("manifest.actions.health")}
              </button>
            ) : null}
            {/* TRIPS T1.5 รอบ b ▸ เปิดใช้ "ส่งให้ไกด์" (ภาพ 12b ฉาก 9 · สิทธิ์ trips.ops.share — ไม่มี ⇒ ไม่แสดง) + ทางไปหน้าปิดทริป ◂ */}
            {caps.canShare ? (
              <button type="button" data-testid="trips-mf-send" className={BTN_PRIMARY} onClick={() => setSendOpen(true)}>
                {t("crew.send")}
              </button>
            ) : null}
            {caps.canClose ? (
              <Link data-testid="trips-mf-close" href={`${base}/${encodeURIComponent(d.id)}/close`} className={BTN}>
                {t("manifest.actions.close")}
              </Link>
            ) : null}
            {/* TRIPS T1.4b ▸ จัดรถ = ลิงก์ไปโหมดแก้ (?edit=runs) · ไม่มีสิทธิ์/รอบยกเลิก ⇒ ปุ่มปิด + เหตุผล (มติรอบ 2 ข้อ 6) ◂ */}
            {runsEditable ? (
              <Link data-testid="trips-mf-runs-edit" href={`${self}?edit=runs`} className={BTN}>
                {t("manifest.actions.runs")}
              </Link>
            ) : (
              <button type="button" data-testid="trips-mf-runs-edit" disabled aria-disabled="true" title={runsOff} aria-label={`${t("manifest.actions.runs")} — ${runsOff}`} className={`${BTN} h-auto flex-wrap gap-x-1.5 gap-y-0`}>
                <span>{t("manifest.actions.runs")}</span>
                <span className="text-sm text-[color:var(--color-muted)]">· {runsOff}</span>
              </button>
            )}
          </div>
        </div>
        {printError ? (
          <p data-testid="trips-mf-print-error" role="alert" className={ALERT}>
            {printError}
          </p>
        ) : null}
        {exportError ? (
          <p data-testid="trips-mf-export-error" role="alert" className={ALERT}>
            {exportError}
          </p>
        ) : null}
        {exported ? (
          exported.truncated ? (
            <p data-testid="trips-mf-export-truncated" role="alert" className={ALERT}>
              {t("manifest.export.truncated", { rows: exported.rows })}
            </p>
          ) : (
            <p role="status" className={NOTE}>
              {t("manifest.export.done", { rows: exported.rows })}
            </p>
          )
        ) : null}

        {/* ── การ์ดสรุป 6 ใบ (ตัวเลขจากคิวรีรวมของตัวโหลด) ── */}
        <div data-testid="trips-mf-kpis" role="group" aria-label={t("manifest.kpi.aria")} className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Kpi data-testid="trips-mf-kpi-people" label={t("manifest.kpi.people")} value={String(tot.people)}>
            <span>{X.paxLine(tot.pax)}</span>
            <span>{t("manifest.kpi.bookings", { n: tot.bookings })}</span>
          </Kpi>
          <Kpi data-testid="trips-mf-kpi-pickup" label={t("manifest.kpi.pickup")} value={String(tot.pickup.assignedPeople)}>
            <span className="flex flex-wrap gap-x-1.5">
              <span className="whitespace-nowrap">{t("manifest.kpi.vehicles", { n: tot.pickup.vehicles })} ·</span>
              <span className="whitespace-nowrap">{t("manifest.kpi.self", { n: tot.pickup.selfPeople })} ·</span>
              <b className={`whitespace-nowrap ${tot.pickup.unassignedPeople > 0 ? "text-[color:var(--color-tag-amber)]" : ""}`}>{t("manifest.kpi.unassigned", { n: tot.pickup.unassignedPeople })}</b>
            </span>
          </Kpi>
          <Kpi data-testid="trips-mf-kpi-names" label={t("manifest.kpi.names")} value={ratio(tot.named, tot.people)}>
            <span>{tot.missingNames > 0 ? t("manifest.kpi.missing", { n: tot.missingNames }) : t("manifest.kpi.namesDone")}</span>
          </Kpi>
          <Kpi data-testid="trips-mf-kpi-waiver" label={t("manifest.kpi.waiver")} value={tot.waiverRequired === 0 ? "—" : ratio(tot.waiverSigned, tot.waiverRequired)}>
            {tot.waiverRequired === 0 ? <span>{t("manifest.kpi.noWaiver")}</span> : null}
            {partial ? <span>{t("manifest.kpi.partial")}</span> : null}
          </Kpi>
          {vm.flags.canSeeMoney && tot.outstandingSatang !== null ? (
            <Kpi data-testid="trips-mf-kpi-money" label={t("manifest.kpi.money")} value={X.money(tot.outstandingSatang)}>
              {tot.agentCollectBookings ? <span>{t("manifest.kpi.agentCollect", { n: tot.agentCollectBookings })}</span> : null}
            </Kpi>
          ) : null}
          <Kpi data-testid="trips-mf-kpi-prep" label={t("manifest.kpi.prep")} value={String(vm.prep.meals.travellers)}>
            <span>{t("manifest.kpi.meals", { n: vm.prep.meals.travellers, g: vm.prep.meals.guides })}</span>
            {vm.prep.extras.length === 0 ? <span>{t("manifest.kpi.noPrep")}</span> : null}
            {vm.prep.extras.map((x) => (
              <span key={x.extraId}>{X.extraText(x)}</span>
            ))}
            {vm.prep.finSizes === null ? <span>{t("manifest.kpi.finPartial")}</span> : null}
            {(vm.prep.finSizes ?? []).map((f) => (
              <span key={`fin:${f.size}`}>{t("manifest.kpi.fins", { size: f.size, n: f.n })}</span>
            ))}
            {vm.prep.finMissing !== null && vm.prep.finMissing > 0 ? <span>{t("manifest.kpi.finMissing", { n: vm.prep.finMissing })}</span> : null}
            <span>
              {tot.healthProvided === null ? "—" : t("manifest.kpi.healthProvided", { n: tot.healthProvided })}
              {tot.healthMissing === null ? "" : ` · ${t("manifest.kpi.healthMissing", { n: tot.healthMissing })}`}
            </span>
          </Kpi>
        </div>

        {/* ── แถบแจ้ง ── */}
        {/* TRIPS T1.4b ▸ แผนรถ: อ่านอย่างเดียว (รอบยกเลิก/ไม่มีสิทธิ์) · เวลาข้อความเตือน · การจองใหม่ยังไม่จัดรถ · ยังไม่เคยจัด (ภาพ 12c ฉาก A K M N) ◂ */}
        {cancelled ? (
          <p data-testid="trips-mf-runs-locked" role="note" className={NOTE}>
            <span aria-hidden="true">🔒︎ </span>
            {t("manifest.runs.locked.cancelled")}
          </p>
        ) : !vm.flags.canEditRuns ? (
          <p data-testid="trips-mf-runs-noperm" role="note" className={NOTE}>
            <span aria-hidden="true">ⓘ </span>
            {t("manifest.runs.locked.noPerm")}
          </p>
        ) : null}
        {!cancelled ? (
          <p data-testid="trips-mf-reminder" data-started={vm.reminder.started ? "true" : "false"} role="note" className={vm.reminder.started ? WARN : NOTE_SOLID}>
            <span aria-hidden="true">✉ </span>
            {vm.reminder.started ? t("manifest.runs.reminderSent", { when: remWhen }) : t("manifest.runs.reminderAt", { when: remWhen })}
          </p>
        ) : null}
        {vm.plan && unGroup && tot.pickup.unassignedPeople > 0 ? (
          <div data-testid="trips-mf-unassigned-note" role="note" className={WARN}>
            <b className="block">{t("manifest.note.newAfterPlan", { n: unGroup.rows.length, people: tot.pickup.unassignedPeople })}</b>
            {savedLocal ? t("manifest.note.newAfterPlanHint", { time: savedLocal.ymd === vm.unit.today ? hhmm(savedLocal.minutes) : `${D.short(savedLocal.ymd)} ${hhmm(savedLocal.minutes)}` }) : null}
          </div>
        ) : null}
        {!vm.plan && !hasRuns && tot.bookings > 0 && vm.view === "pickup" && !cancelled ? (
          <div data-testid="trips-mf-runs-empty" className="flex min-w-0 flex-col items-center gap-2 rounded-2xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-5 py-6 text-center">
            <b className="text-base text-[color:var(--color-ink)]">{t("manifest.runs.empty")}</b>
            <p className="text-sm text-[color:var(--color-ink-soft)]">{t("manifest.runs.emptyHint", { people: tot.people, bookings: tot.bookings })}</p>
            {runsEditable ? (
              <Link data-testid="trips-mf-runs-start" href={`${self}?edit=runs`} className={BTN_PRIMARY}>
                {t("manifest.runs.start")}
              </Link>
            ) : null}
          </div>
        ) : null}
        {tot.pendingBookings > 0 ? (
          <p data-testid="trips-mf-pending-note" role="note" className={NOTE}>
            {t("manifest.note.pending", { n: tot.pendingBookings })}
          </p>
        ) : null}
        {partial ? (
          <div data-testid="trips-mf-truncated" role="status" className={`${NOTE} flex flex-col gap-1 font-medium`}>
            {vm.truncated ? <p>{t("manifest.note.truncated", { shown: vm.bookingsShown, total: vm.bookingsTotal })}</p> : null}
            {vm.paxTruncated ? <p>{t("manifest.note.paxTruncated", { shown: vm.paxShown, total: vm.paxTotal })}</p> : null}
          </div>
        ) : null}
        {cutParts.length > 0 ? (
          <p data-testid="trips-mf-limits-note" role="status" className={`${NOTE} font-medium`}>
            {t("manifest.note.cuts", { parts: cutParts.join(", ") })}
          </p>
        ) : null}
        {tot.pickup.staleStops > 0 ? (
          <p data-testid="trips-mf-stale-note" role="note" className={NOTE}>
            {t("manifest.note.stale", { n: tot.pickup.staleStops })}
          </p>
        ) : null}

        {/* ── กลุ่ม ── */}
        {vm.groups.length === 0 ? (
          <p data-testid="trips-mf-empty" role="status" className="rounded-2xl border border-dashed border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-5 py-8 text-center text-sm text-[color:var(--color-ink-soft)]">
            {t("manifest.empty")}
          </p>
        ) : (
          <ManifestGroups vm={vm} unitSlug={unitSlug} X={X} />
        )}
      </div>

      <ManifestPrint vm={vm} X={X} printedAt={printedAt} printedBy={printedBy} />
      {sendOpen ? <CrewLinkDialog unitSlug={unitSlug} departureId={d.id} onClose={() => setSendOpen(false)} /> : null}
      {healthOpen ? <HealthDialog unitSlug={unitSlug} departureId={d.id} onClose={() => setHealthOpen(false)} /> : null}
    </div>
  );
}
