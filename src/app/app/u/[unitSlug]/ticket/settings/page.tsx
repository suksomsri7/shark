import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { loadSettingsForm } from "@/lib/core/settings/form";
import { resetSettingAction, saveSettingsAction } from "@/lib/core/settings/actions";
import { loadTicketListVM, ticketSlipWaitingCount } from "@/lib/modules/ticket";
import { PageHeader } from "@/components/ui/PageHeader";
import TicketTabs from "@/components/ticket/TicketTabs"; // K1.2 b1b ▸ แท็บชุดเดียวกับรายการ/เช็กอิน ◂
import TicketSettings from "./TicketSettings";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

// TRIPS K1.2 b2 ▸ จอค่าตั้งตั๋ว B6 (ภาพ ledger/design-trips/26-ticket-shop-settings* · ใบ K1.2-current §8.4.1 แถว b2)
//   หน้าห่อ + SettingsForm กลาง (กฎเหล็ก #16) · ไทยอย่างเดียว (Q6 · D14)
//   ด่านหน่วย/สิทธิ์ตั๋ว = ตัวอ่าน a2v loadTicketListVM (ไม่ใช่หน่วยตั๋ว/ข้ามร้าน ⇒ notFound · ไม่มีสิทธิ์ตั๋วข้อใดเลย ⇒ กล่องไม่มีสิทธิ์) + รายชื่ออีเวนต์ของชั้นรายอีเวนต์
//   ?scope=PRODUCT&id=<eventId> = ชั้นรายอีเวนต์ (#3 · D12: loadSettingsForm รับ TicketEvent.id ที่ชั้น PRODUCT) · อีเวนต์ต้องอยู่ในรายการของหน่วยนี้ ไม่งั้น notFound
//   บันทึก/คืนค่า = server action กลาง (core/settings/actions · ผู้กระทำ/ร้านจาก session · ด่านสิทธิ์ต่อช่องอยู่ที่ setSettings/resetSetting)
export default async function TicketSettingsPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const list = await loadTicketListVM(ctx, { unitId: unit.id });
  const waiting = await ticketSlipWaitingCount(ctx, { unitId: unit.id }); // K1.3 b2a ▸ ตัวเลขบนแท็บสลิป ◂
  const base = `/app/u/${unitSlug}/ticket`;
  const header = (
    <>
      <PageHeader title="ค่าตั้งตั๋ว" back={{ href: base, label: "ตั๋ว / อีเวนต์" }} />
      <TicketTabs unitSlug={unitSlug} testId="ticket-settings-tabs" slips={waiting.ok ? waiting.total : undefined} />
    </>
  );
  if (!list.ok) {
    if (list.code !== "FORBIDDEN") notFound();
    return (
      <div className="flex w-full min-w-0 flex-col gap-5">
        {header}
        <p data-testid="ticket-settings-forbidden" className="card p-4 text-sm">
          คุณยังไม่มีสิทธิ์ในระบบตั๋วของหน่วยนี้ — ขอสิทธิ์จากเจ้าของร้าน
        </p>
      </div>
    );
  }

  const events = list.events.map((e) => ({ id: e.id, name: e.name, status: e.status }));
  const wantEvent = one(sp.scope) === "PRODUCT" ? one(sp.id) : undefined;
  if (wantEvent && !events.some((e) => e.id === wantEvent)) notFound();
  const actor = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? (auth.active.unitAccess as string[]) : [],
    permissions: (auth.active.permissions ?? {}) as Record<string, unknown>,
    userId: auth.active.userId,
  };
  const model = await loadSettingsForm(actor, { tenantId: auth.active.tenantId }, {
    domains: ["ticket"],
    unitType: "TICKET",
    unitId: unit.id,
    ...(wantEvent ? { scope: "PRODUCT" as const, scopeId: wantEvent } : { scope: "UNIT" as const }),
  });
  if (!model) notFound();
  // ชั้นรายอีเวนต์ใช้ค่าชั้นทั้งร้านเป็น "ตามทั้งร้าน" — อ่านโมเดลชั้นหน่วยคู่ (ตัวอ่านเดียวกัน · ไม่เขียน)
  const unitModel = wantEvent
    ? await loadSettingsForm(actor, { tenantId: auth.active.tenantId }, { domains: ["ticket"], unitType: "TICKET", unitId: unit.id, scope: "UNIT" })
    : model;

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {header}
      <TicketSettings
        model={model}
        unitModel={unitModel ?? model}
        unitSlug={unitSlug}
        events={events}
        eventsHasMore={list.hasMore}
        eventId={wantEvent ?? null}
        actions={{ save: saveSettingsAction, reset: resetSettingAction }}
      />
    </div>
  );
}
