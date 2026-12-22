import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireUnit } from "@/lib/core/context";
import { loadTicketEventVM, ticketSlipWaitingCount, ticketUnitGate } from "@/lib/modules/ticket";
import CheckinForm from "@/components/ticket/CheckinForm";
import TicketTabs from "@/components/ticket/TicketTabs";
import { ReadonlyBar } from "@/components/ticket/ui";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);
const todayBkk = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

// TRIPS K1.2 b1b ▸ B8 เช็กอิน (ภาพ 26-ticket-shop-checkin #1–#6 · แทนหน้าเดิม) — หน้าบาง: ด่านหน่วยตั๋ว → (?event=) ตัวอ่าน a2v สรุปเช็กอิน → ฟอร์ม
//   ไม่มีสิทธิ์ ticket.checkin.scan ⇒ ไม่มีฟอร์ม (บริการปฏิเสธ FORBIDDEN อยู่แล้วเมื่อเรียก action ตรง) · ข้อความจาก ticket.json
//   ?event=<id> ⇒ เช็กอินเฉพาะงานนี้ (บริการตอบ WRONG_EVENT กับตั๋วงานอื่น) · id ผิด/ไม่ใช่ของหน่วย ⇒ แถบแดง "ไม่พบงานนี้ — กำลังเช็กอินทุกงาน" (m1) · หัวหน้า = เช็กอินแล้ว x/y (D15 · ไม่มี "วันนี้") ◂
export default async function CheckinPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const gate = await ticketUnitGate(ctx, { unitId: unit.id });
  if ("ok" in gate) notFound();
  const t = await getTranslations("ticket");
  const locale = await getLocale();
  const canScan = gate.can("ticket.checkin.scan");
  const wantEvent = one(sp.event)?.slice(0, 128);
  const vm = wantEvent ? await loadTicketEventVM(ctx, { unitId: unit.id, eventId: wantEvent, from: todayBkk(), to: todayBkk() }) : null;
  const ev = vm && vm.ok ? vm : null;
  const waiting = await ticketSlipWaitingCount(ctx, { unitId: unit.id }); // K1.3 b2a ▸ ตัวเลขบนแท็บสลิป ◂
  const base = `/app/u/${unitSlug}/ticket`;
  const name = ev ? (locale === "en" && ev.event.nameEn ? ev.event.nameEn : ev.event.name) : null;
  return (
    <div className="flex min-w-0 flex-col gap-6" data-testid="ticket-checkin-page" data-event={ev?.event.id ?? ""}>
      <div className="flex min-w-0 flex-col gap-1">
        <Link href={ev ? `${base}/event/${ev.event.id}` : base} className="text-sm text-[color:var(--color-muted)]">
          ← {ev ? name : t("list.title")}
        </Link>
        <h1 className="text-2xl font-semibold">{t("checkin.title")}</h1>
        <p data-testid="ticket-checkin-desc" data-checked={ev?.summary.checkedIn ?? ""} data-total={ev?.summary.admissionsTotal ?? ""} className="text-sm text-[color:var(--color-muted)] [overflow-wrap:anywhere]">
          {ev ? t("checkin.descEvent", { name: name ?? "", n: ev.summary.checkedIn, total: ev.summary.admissionsTotal }) : t("checkin.descAll")}
        </p>
      </div>
      <TicketTabs unitSlug={unitSlug} slips={waiting.ok ? waiting.total : undefined} />
      {wantEvent && !ev && (
        <p data-testid="ticket-checkin-event-missing" role="alert" className="rounded-xl border border-[color:var(--color-danger)] px-4 py-3 text-sm font-semibold text-[color:var(--color-danger)]">
          {t("checkin.eventMissing")} ·{" "}
          <Link href={`${base}/checkin`} className="text-[color:var(--color-accent)] hover:underline">
            {t("checkin.allEvents")}
          </Link>
        </p>
      )}
      {ev && (
        <p data-testid="ticket-checkin-scope" className="text-xs text-[color:var(--color-muted)]">
          {t("checkin.onlyEvent")} ·{" "}
          <Link href={`${base}/checkin`} className="font-semibold text-[color:var(--color-accent)] hover:underline">
            {t("checkin.allEvents")}
          </Link>
        </p>
      )}
      {canScan ? <CheckinForm unitSlug={unitSlug} eventId={ev?.event.id ?? null} /> : <ReadonlyBar testId="ticket-checkin-noperm">{t("checkin.noPerm")}</ReadonlyBar>}
    </div>
  );
}
