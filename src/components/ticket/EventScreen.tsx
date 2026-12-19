"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/EventScreen.tsx — หน้าอีเวนต์ฝั่งร้าน (B2–B5 · ภาพ 26) = หัว + สรุป + แท็บ (รอบ · ประเภทตั๋ว · ขายหน้าร้าน)
// ─────────────────────────────────────────────────────────────
import { EventHeader, type HeaderPerms } from "./EventHeader";
import SellPanel from "./SellPanel";
import SessionsTable from "./SessionsTable";
import TypesTab from "./TypesTab";
import PeriodsTab from "./PeriodsTab";
import type { EventVM, OrdersVM, PanelVM } from "./fmt";

export type ScreenPerms = HeaderPerms & { canTypeDelete: boolean; canCancelOrder: boolean };

export default function EventScreen(props: {
  unitSlug: string;
  vm: EventVM;
  tab: "sessions" | "types" | "sell";
  selected: string | null;
  day: string;
  today: string;
  /** "ตอนนี้" จากเซิร์ฟเวอร์ (ISO) — ตัวอย่างวันใช้ได้ของตั๋วไม่ระบุวัน (ไม่ใช้นาฬิกาเครื่องลูกค้า) */
  now: string;
  orders: OrdersVM | null;
  sp: ScreenPerms;
  rangeError: boolean;
}) {
  const { unitSlug, vm, tab, selected, day, today, now, orders, sp, rangeError } = props;
  const od = vm.event.saleMode === "OPEN_DATED"; // K1.2 b1b ▸ แท็บ "ช่วงใช้ได้" แทน "รอบ"
  return (
    <div data-testid="ticket-event" data-event={vm.event.id} data-tab={tab} className="flex min-w-0 flex-col gap-5">
      <EventHeader unitSlug={unitSlug} vm={vm} hp={sp} tab={tab} />
      {tab === "sessions" && (od ? <PeriodsTab unitSlug={unitSlug} vm={vm} selected={selected} rangeError={rangeError} /> : <SessionsTable unitSlug={unitSlug} vm={vm} selected={selected} rangeError={rangeError} today={today} />)}
      {tab === "types" && <TypesTab unitSlug={unitSlug} vm={vm} tp={{ canTypeDelete: sp.canTypeDelete }} now={now} />}
      {tab === "sell" && <SellPanel unitSlug={unitSlug} vm={vm} day={day} today={today} now={now} selected={selected} panel={(vm.panel as PanelVM | null) ?? null} orders={orders} showMoney={sp.showMoney} canCancelOrder={sp.canCancelOrder} />}
    </div>
  );
}
