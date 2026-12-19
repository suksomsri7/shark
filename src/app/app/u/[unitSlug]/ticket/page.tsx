import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUnit } from "@/lib/core/context";
import { loadTicketListVM } from "@/lib/modules/ticket";
import { PageHeader } from "@/components/ui/PageHeader";
import EventList from "@/components/ticket/EventList";
import { ReadonlyBar } from "@/components/ticket/ui";

// TRIPS K1.2 b1a ▸ B1 รายการอีเวนต์ + สร้าง (ภาพ 26-ticket-shop-events) — หน้าบาง: ด่าน → ตัวอ่าน a2v → คอมโพเนนต์ ◂
export default async function TicketPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const vm = await loadTicketListVM({ tenantId: auth.active.tenantId, actorUserId: auth.user.id }, { unitId: unit.id });
  if (!vm.ok) {
    if (vm.code !== "FORBIDDEN") notFound();
    const t = await getTranslations("ticket");
    return (
      <div className="flex min-w-0 flex-col gap-6">
        <PageHeader title={t("list.title")} back={{ href: `/app/u/${unitSlug}`, label: unit.name }} />
        <ReadonlyBar testId="ticket-forbidden">{t("common.notAllowed")}</ReadonlyBar>
      </div>
    );
  }
  return <EventList unitSlug={unitSlug} unitName={unit.name} vm={vm} today={new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10)} />;
}
