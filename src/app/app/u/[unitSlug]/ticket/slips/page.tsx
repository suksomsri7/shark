import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { requireUnit } from "@/lib/core/context";
import { TICKET_SLIP_LIMIT, listTicketSlipQueue, listTicketSlipUnapplied, ticketSlipOrderFlags, ticketUnitGate } from "@/lib/modules/ticket";
import { PageHeader } from "@/components/ui/PageHeader";
import SlipQueue from "@/components/ticket/SlipQueue";
import TicketTabs from "@/components/ticket/TicketTabs";
import { ReadonlyBar } from "@/components/ticket/ui";

// TRIPS K1.3 b2a ▸ คิวตรวจสลิปค่าตั๋วของร้าน (ภาพ 02c Q1–Q9) — หน้าบาง: ด่านหน่วยตั๋ว → ตัวอ่าน c2 (คิว + เงินไม่ลง) → คอมโพเนนต์
//   ไม่มี payments.slip.review ⇒ กล่องไม่มีสิทธิ์ ไม่มีข้อมูลสลิปใน HTML · ผู้มีแค่สิทธิ์นี้ (ไม่มีสิทธิ์ ticket.*) เปิดหน้านี้ได้ (J-5)
//   รูปสลิปไม่ออกลิงก์ที่นี่ (มติ Q3: ออกตอนกด) ◂
export default async function TicketSlipsPage({ params }: { params: Promise<{ unitSlug: string }> }) {
  const { unitSlug } = await params;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const gate = await ticketUnitGate(ctx, { unitId: unit.id });
  if ("ok" in gate) notFound();
  const t = await getTranslations("ticket");
  const [queue, unapplied] = await Promise.all([listTicketSlipQueue(ctx, { unitId: unit.id }), listTicketSlipUnapplied(ctx, { unitId: unit.id })]);
  // r1 m4 ▸ งาน/รอบถูกยกเลิกแต่ออเดอร์ยังค้างจ่าย ⇒ คำเตือนบนการ์ด (อนุมัติแล้วไม่ออกตั๋ว) ◂
  const flags = queue.ok ? await ticketSlipOrderFlags(ctx, { unitId: unit.id, orderIds: queue.items.map((i) => i.orderId) }) : null;
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader title={t("slips.title")} back={{ href: `/app/u/${unitSlug}`, label: unit.name }} />
      <TicketTabs unitSlug={unitSlug} slips={queue.ok ? queue.total : undefined} />
      {queue.ok && unapplied.ok ? (
        <SlipQueue unitSlug={unitSlug} queue={queue} unapplied={unapplied} eventClosed={flags?.ok ? flags.eventClosed : []} slipLimit={TICKET_SLIP_LIMIT} canCancel={gate.can("ticket.order.cancel")} canMarkPaid={gate.can("ticket.order.markPaid")} />
      ) : (
        <ReadonlyBar testId="ticket-slips-forbidden">{t("slips.forbidden")}</ReadonlyBar>
      )}
    </div>
  );
}
