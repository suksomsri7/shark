"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/EventScreen.tsx — หน้าอีเวนต์ฝั่งร้าน (B2–B5 · ภาพ 26) = หัว + สรุป + แท็บ (รอบ · ประเภทตั๋ว · ขายหน้าร้าน)
// ─────────────────────────────────────────────────────────────
import { EventHeader, type HeaderPerms } from "./EventHeader";
import SellPanel from "./SellPanel";
import SessionsTable from "./SessionsTable";
import TypesTab from "./TypesTab";
import type { EventVM, OrdersVM, PanelVM } from "./fmt";

export type ScreenPerms = HeaderPerms & { canTypeDelete: boolean; canCancelOrder: boolean };

export default function EventScreen(props: {
  unitSlug: string;
  vm: EventVM;
  tab: "sessions" | "types" | "sell";
  selected: string | null;
  day: string;
  today: string;
  orders: OrdersVM | null;
  sp: ScreenPerms;
  rangeError: boolean;
}) {
  const { unitSlug, vm, tab, selected, day, today, orders, sp, rangeError } = props;
  return (
    <div data-testid="ticket-event" data-event={vm.event.id} data-tab={tab} className="flex min-w-0 flex-col gap-5">
      <EventHeader unitSlug={unitSlug} vm={vm} hp={sp} tab={tab} />
      {tab === "sessions" && <SessionsTable unitSlug={unitSlug} vm={vm} selected={selected} rangeError={rangeError} today={today} />}
      {tab === "types" && <TypesTab unitSlug={unitSlug} vm={vm} tp={{ canTypeDelete: sp.canTypeDelete }} />}
      {tab === "sell" && <SellPanel unitSlug={unitSlug} vm={vm} day={day} today={today} selected={selected} panel={(vm.panel as PanelVM | null) ?? null} orders={orders} showMoney={sp.showMoney} canCancelOrder={sp.canCancelOrder} />}
    </div>
  );
}
