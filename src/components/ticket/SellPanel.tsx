"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/SellPanel.tsx — B5 ขายหน้าร้านแบบรอบเวลา (ภาพ 26-ticket-shop-sell #1–#3 · แทน SellForm เดิม)
//   1 เลือกรอบ (วันนี้/พรุ่งนี้/เลือกวัน · ป้าย "หน้าร้านเหลือ n" = sessions[].leftByGroup.COUNTER · ไม่ขายแล้ว · ร้านปิดขาย · "ค้างจ่าย n")
//   2 จำนวนต่อประเภท ("เหลือ n" = panel.leftForCounter) → ชื่อ/เบอร์ → ขาย + รับเงินแล้ว / จองไว้
// 🔴 ขาย = sellAtCounterAs เท่านั้น (sellAtCounterAction) · requestId uuid สร้างครั้งเดียวต่อฟอร์ม คงที่เมื่อกดซ้ำ/ส่งใหม่ · ปุ่มปิดระหว่างส่ง
//    ผลที่ตัดสินแล้ว (สำเร็จ · PAYMENT_FAILED · PAYMENT_UNCERTAIN · STATE_CONFLICT) ⇒ ฟอร์มถัดไปได้ requestId ใหม่
//    กะ POS ปิด ⇒ "บันทึกเป็นค้างจ่าย" = ส่งใหม่ด้วย requestId ใหม่ + keepOnPayFail · PAYMENT_UNCERTAIN ⇒ ไม่มีปุ่มรับซ้ำ
// 🔴 จอไม่คิดยอดเงิน — ยอดที่แสดงมาจากผลบริการ (totalSatang) · ก่อนกดแสดงจำนวนใบ
// K1.2 b1b ▸ B5 #4–#5 แบบไม่ระบุวัน: เลือก "ช่วงใช้ได้" แทนวัน/รอบ · ก่อนกดแสดง "ใช้ได้ {from} – {to} · เข้าได้ n ครั้ง" ต่อประเภท
//   (validityOf ที่เดียวกับเส้นขาย · "ตอนนี้" จากเซิร์ฟเวอร์ · D6) · สวิตช์ปิด ⇒ ฟอร์มซ่อน + เหตุ + ลิงก์ค่าตั้ง (บริการปฏิเสธ OPEN_DATED_NOT_ENABLED อยู่แล้ว)
// ─────────────────────────────────────────────────────────────
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { sellAtCounterAction } from "@/lib/modules/ticket/actions";
import { ErrorNotice } from "./ErrorNotice";
import SessionOrders from "./SessionOrders";
import { validityOf } from "@/lib/modules/ticket/validity";
import { UNKNOWN_RESULT, addDays, baht, callSafe, dayLabel, hm, isFail, ymdOf, type EventVM, type Fail, type OrdersVM, type PanelVM, type SessionRow, useCal } from "./fmt";
import { BTN_GHOST, BTN_PRIMARY, Chip, Field, INPUT, Icon, LINK, Note, ReadonlyBar } from "./ui";

/** uuid v4 (crypto.randomUUID ถ้ามี) */
function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type SellOk = { ok: true; orderId: string; orderNo: string; admissionCount: number; totalSatang: number; paid: boolean; outcome: "PAID" | "RESERVED" };
/** ผลที่ตัดสินแล้วและออเดอร์ถูกปิด/เปลี่ยนไปแล้ว — ฟอร์มถัดไปเป็นคำขอใหม่ได้ทันที */
const DECIDED = new Set(["PAYMENT_FAILED", "STATE_CONFLICT", "REQUEST_MISMATCH"]);
/** requestId ของฟอร์มต่อรอบ เก็บใน sessionStorage จนได้ผลที่ตัดสินแล้ว (รอด F5 · ผลตรวจโค้ด MAJOR-1) */
const storeKey = (sessionId: string) => `ticket-sell-req:${sessionId}`;
type Stored = { requestId: string; unknown: boolean };
function readStored(sessionId: string): Stored | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(storeKey(sessionId)) ?? "null") as Stored | null;
    return v && typeof v.requestId === "string" ? v : null;
  } catch {
    return null;
  }
}
function writeStored(sessionId: string, v: Stored | null) {
  try {
    if (v) sessionStorage.setItem(storeKey(sessionId), JSON.stringify(v));
    else sessionStorage.removeItem(storeKey(sessionId));
  } catch {
    /* ไม่มี storage ⇒ เหลือแค่ state */
  }
}

export default function SellPanel({
  unitSlug,
  vm,
  day,
  today,
  now,
  selected,
  panel,
  orders,
  showMoney,
  canCancelOrder,
}: {
  unitSlug: string;
  vm: EventVM;
  day: string;
  today: string;
  now: string;
  selected: string | null;
  panel: PanelVM | null;
  orders: OrdersVM | null;
  showMoney: boolean;
  canCancelOrder: boolean;
}) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const ev = vm.event;
  const evOpen = ev.status !== "CANCELLED" && ev.status !== "ENDED";
  const base = `/app/u/${unitSlug}/ticket/event/${ev.id}`;
  const od = ev.saleMode === "OPEN_DATED";
  const odOff = od && !vm.openDatedEnabled;
  const span = (x: SessionRow) => `${dayLabel(x.localDate, cal, { weekday: false, year: x.localDate.slice(0, 4) !== x.lastDay.slice(0, 4) })} – ${dayLabel(x.lastDay, cal, { weekday: false })}`;
  const sessions = od ? [...vm.sessions].sort((a, b) => (a.startsAt ?? "").localeCompare(b.startsAt ?? "")) : vm.sessions.filter((s) => s.localDate === day);
  const s = selected ? vm.sessions.find((x) => x.id === selected) ?? null : null;
  const canSell = vm.perms.canSell;
  const dayTab = day === today ? "today" : day === addDays(today, 1) ? "tomorrow" : "pick";
  const sessionLabel = s ? (od ? span(s) : `${dayLabel(s.localDate, cal, { year: false })} ${hm(s.startsAt)}${s.endsAt ? `–${hm(s.endsAt)}` : ""}`) : "";
  if (odOff)
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <Note tone="danger" icon={<Icon.Lock />} testId="ticket-sell-od-off" code="OPEN_DATED_NOT_ENABLED" title={t("sell.odOffTitle")}>
          {t("sell.odOffText")} ·{" "}
          <Link className={LINK} href={`/app/u/${unitSlug}/ticket/settings#sec-sell`}>
            {t("sell.goSettings")}
          </Link>
        </Note>
      </div>
    );

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {!canSell && <ReadonlyBar>{t("sell.readonly")}</ReadonlyBar>}
      {ev.status === "CANCELLED" && (
        <Note tone="danger" icon={<Icon.X />} testId="ticket-sell-refund" title={t("event.refundNote")} />
      )}
      <div className="grid min-w-0 gap-5 lg:grid-cols-2 lg:items-start">
        {/* 1 · เลือกรอบ */}
        <section className="min-w-0 rounded-xl border bg-[color:var(--color-surface)] p-5" data-testid="ticket-sell-sessions">
          <b>{od ? t("sell.step1Od") : t("sell.step1")}</b>
          {!od && (
          <div className="mt-4 flex flex-wrap items-center gap-1 rounded-xl border bg-[color:var(--color-surface-2)] p-1">
            <Link scroll={false} data-testid="ticket-sell-today" href={`${base}?tab=sell&day=${today}`} className={`rounded-lg px-3 py-1.5 text-sm ${dayTab === "today" ? "bg-[color:var(--color-surface)] font-semibold shadow-sm" : "text-[color:var(--color-muted)]"}`}>
              {t("sell.today")}
            </Link>
            <Link scroll={false} data-testid="ticket-sell-tomorrow" href={`${base}?tab=sell&day=${addDays(today, 1)}`} className={`rounded-lg px-3 py-1.5 text-sm ${dayTab === "tomorrow" ? "bg-[color:var(--color-surface)] font-semibold shadow-sm" : "text-[color:var(--color-muted)]"}`}>
              {t("sell.tomorrow")}
            </Link>
            <form method="get" className="flex min-w-0 items-center gap-1">
              <input type="hidden" name="tab" value="sell" />
              <label className={`flex items-center gap-1 rounded-lg px-2 py-0.5 text-sm ${dayTab === "pick" ? "bg-[color:var(--color-surface)] font-semibold shadow-sm" : "text-[color:var(--color-muted)]"}`}>
                <span className="whitespace-nowrap">{t("sell.pickDay")}</span>
                <input data-testid="ticket-sell-day" type="date" name="day" defaultValue={day} className="w-36 min-w-0 rounded border bg-transparent px-1 py-1 text-sm" onChange={(e) => e.currentTarget.form?.requestSubmit()} />
              </label>
            </form>
          </div>
          )}
          <div className="mt-3 flex flex-col gap-2">
            {sessions.length === 0 && <p className="py-6 text-center text-sm text-[color:var(--color-muted)]">{od ? t("sell.noWindows") : t("sell.noSessions")}</p>}
            {sessions.map((x) => {
              const selling = x.effectiveStatus === "OPEN" && evOpen;
              const label = !evOpen
                ? t("sell.eventClosed")
                : x.status === "CANCELLED"
                  ? t("sell.cancelled")
                  : x.status === "CLOSED"
                    ? t("sell.closedByShop")
                    : x.effectiveStatus === "CUTOFF"
                      ? t("sell.notSelling")
                      : t("sell.counterLeft", { n: x.leftByGroup.COUNTER });
              const inner = (
                <>
                  <b className="tabular-nums">{od ? span(x) : hm(x.startsAt)}</b>
                  <span className="flex min-w-0 items-center gap-2 text-right text-xs text-[color:var(--color-muted)]">
                    {x.pendingOrders > 0 && (
                      <Chip tone="accent" testId="ticket-sell-pending">
                        {t("sell.pending", { n: x.pendingOrders })}
                      </Chip>
                    )}
                    <span data-testid="ticket-sell-slot-label" className="[overflow-wrap:anywhere]">{label}</span>
                  </span>
                </>
              );
              const cls = "flex min-h-11 items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-sm";
              return selling ? (
                <Link key={x.id} scroll={false} data-testid="ticket-sell-slot" data-session={x.id} data-counter={x.leftByGroup.COUNTER} data-status={x.effectiveStatus} href={od ? `${base}?tab=sell&session=${x.id}` : `${base}?tab=sell&day=${day}&session=${x.id}`} className={`${cls} ${x.id === selected ? "border-2 border-[color:var(--color-ink)]" : "hover:bg-[color:var(--color-surface-2)]"}`}>
                  {inner}
                </Link>
              ) : (
                <div key={x.id} data-testid="ticket-sell-slot" data-session={x.id} data-counter={x.leftByGroup.COUNTER} data-status={x.effectiveStatus} aria-disabled="true" className={`${cls} bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]`}>
                  {inner}
                </div>
              );
            })}
          </div>
        </section>

        {/* 2 · จำนวนตั๋ว */}
        <section className="min-w-0 rounded-xl border bg-[color:var(--color-surface)] p-5" data-testid="ticket-sell-form-card">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <b>{t("sell.step2")}</b>
            {s && <span className="text-xs font-semibold text-[color:var(--color-muted)]">{od ? t("sell.windowOf", { from: dayLabel(s.localDate, cal, { year: false }), to: dayLabel(s.lastDay, cal) }) : t("sell.sessionOf", { date: dayLabel(s.localDate, cal, { year: false }), time: `${hm(s.startsAt)}${s.endsAt ? `–${hm(s.endsAt)}` : ""}` })}</span>}
          </div>
          {!s || !panel || s.effectiveStatus !== "OPEN" || !evOpen ? (
            <p data-testid="ticket-sell-pick" className="py-8 text-center text-sm text-[color:var(--color-muted)]">
              {!s ? (od ? t("sell.pickWindow") : t("sell.pickSession")) : !evOpen ? t("sell.eventClosed") : s.status === "CANCELLED" ? t("sell.cancelled") : s.status === "CLOSED" ? t("sell.closedByShop") : t("sell.notSelling")}
            </p>
          ) : canSell ? (
            <SellForm key={s.id} unitSlug={unitSlug} vm={vm} sessionId={s.id} panel={panel} showMoney={showMoney} win={od ? s : null} now={now} />
          ) : null}
        </section>
      </div>
      {s && orders && <SessionOrders unitSlug={unitSlug} vm={vm} sessionLabel={sessionLabel} orders={orders} day={day} sessionId={s.id} showMoney={showMoney} canCancel={canCancelOrder} />}
    </div>
  );
}

function SellForm({ unitSlug, vm, sessionId, panel, showMoney, win, now }: { unitSlug: string; vm: EventVM; sessionId: string; panel: PanelVM; showMoney: boolean; win: SessionRow | null; now: string }) {
  const t = useTranslations("ticket");
  const locale = useLocale();
  const cal = useCal();
  const router = useRouter();
  const types = vm.types.filter((x) => x.active);
  const typeNames = Object.fromEntries(vm.types.map((x) => [x.id, locale === "en" && x.nameEn ? x.nameEn : x.name]));
  const [qty, setQty] = useState<Record<string, number>>({});
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [requestId, setRequestId] = useState(""); // ครั้งเดียวต่อฟอร์ม (สร้างหลัง hydrate · คืนจาก sessionStorage) · คงที่เมื่อกดซ้ำ
  const [locked, setLocked] = useState(false); // MAJOR-2: ผลค้าง (UNCERTAIN · ค้างจ่าย) ⇒ ปุ่มหลักปิดจนกด "เริ่มรายการใหม่"
  const [pending, start] = useTransition();
  const inflight = useRef(false);
  const [ok, setOk] = useState<SellOk | null>(null);
  const [err, setErr] = useState<Fail | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const [lastPaid, setLastPaid] = useState(true);
  useEffect(() => {
    const st = readStored(sessionId);
    if (st) {
      setRequestId(st.requestId);
      if (st.unknown) setErr(UNKNOWN_RESULT);
    } else setRequestId((r) => r || uuid());
  }, [sessionId]);
  const fresh = () => {
    writeStored(sessionId, null);
    setRequestId(uuid());
  };
  const count = Object.values(qty).reduce((a, n) => a + n, 0);
  const canPay = vm.canMarkPaid; // สิทธิ์รับเงิน ∧ อีเวนต์ไม่ยกเลิก (Q12)

  const submit = (paid: boolean, keepOnPayFail = false) => {
    if (inflight.current || (locked && !keepOnPayFail)) return;
    setLocal(null);
    if (!buyerName.trim()) return setLocal(t("sell.needName"));
    const lines = types.filter((x) => (qty[x.id] ?? 0) > 0).map((x) => ({ ticketTypeId: x.id, qty: qty[x.id] }));
    if (!lines.length) return setLocal(t("sell.needQty"));
    inflight.current = true;
    const id = keepOnPayFail || !requestId ? uuid() : requestId; // "บันทึกเป็นค้างจ่าย" = คำขอใหม่
    if (id !== requestId) setRequestId(id);
    writeStored(sessionId, { requestId: id, unknown: true }); // ระหว่างรอคำตอบ = ยังไม่ทราบผล (F5 กลางทางคืน requestId เดิม)
    setLastPaid(paid);
    start(async () => {
      try {
        const r = await callSafe(() => sellAtCounterAction(unitSlug, {
          eventId: vm.event.id,
          sessionId,
          requestId: id,
          buyerName: buyerName.trim(),
          ...(buyerPhone.trim() ? { buyerPhone: buyerPhone.trim() } : {}),
          lines,
          paid,
          ...(keepOnPayFail ? { keepOnPayFail: true } : {}),
        }));
        const d = (isFail(r) ? r.details : undefined) as { orderCancelled?: unknown } | undefined;
        if (isFail(r) && r.code === "UNKNOWN_RESULT") {
          // MAJOR-1: ไม่ทราบผล ⇒ คง requestId เดิม (ส่งซ้ำ = เล่นซ้ำฝั่งบริการ ไม่ขายซ้ำ) · บอกให้ดูรายการออเดอร์ก่อน
          setOk(null);
          setErr(r);
          writeStored(sessionId, { requestId: id, unknown: true });
        } else if (isFail(r) && (r.code === "PAYMENT_UNCERTAIN" || (r.code === "PAYMENT_FAILED" && d?.orderCancelled === false))) {
          // MAJOR-2: ออเดอร์ยังอยู่ (อาจรับเงินแล้ว/ค้างจ่าย) ⇒ ล้างฟอร์ม + ปิดปุ่มหลักจนผู้ใช้กด "เริ่มรายการใหม่"
          setOk(null);
          setErr(r);
          setQty({});
          setLocked(true);
          writeStored(sessionId, null);
        } else if (isFail(r)) {
          setOk(null);
          setErr(r);
          if (DECIDED.has(r.code)) fresh();
          else writeStored(sessionId, { requestId: id, unknown: false }); // ล้มก่อนสร้างออเดอร์ ⇒ คำขอเดิม
        } else {
          setErr(null);
          setOk(r as SellOk);
          setQty({});
          fresh();
        }
        router.refresh();
      } finally {
        inflight.current = false;
      }
    });
  };
  const shiftFail = err?.code === "PAYMENT_FAILED" && /^SHIFT_/.test(String((err.details as { reason?: unknown } | undefined)?.reason ?? "")) && (err.details as { orderCancelled?: unknown } | undefined)?.orderCancelled === true;

  return (
    <div className="mt-3 flex flex-col gap-3" data-testid="ticket-sell-form" data-request={requestId}>
      {types.map((x) => {
        const left = panel.leftForCounter[x.id] ?? 0;
        const n = qty[x.id] ?? 0;
        const name = typeNames[x.id];
        return (
          <div key={x.id} data-testid="ticket-sell-type" data-type={x.id} data-left={left} className="flex items-center justify-between gap-3 border-t pt-3">
            <div className="min-w-0">
              <b className="[overflow-wrap:anywhere]">{name}</b> <span className="text-sm">· {baht(x.priceSatang)}</span>
              <span className="block text-xs text-[color:var(--color-muted)]">{t("sell.left", { n: left })}</span>
            </div>
            <span className="flex shrink-0 items-center rounded-xl border">
              <button type="button" aria-label={t("sell.minus", { name })} data-testid="ticket-sell-minus" className="h-10 w-10 text-lg" onClick={() => setQty({ ...qty, [x.id]: Math.max(0, n - 1) })}>
                −
              </button>
              <input aria-label={name} data-testid="ticket-sell-qty" inputMode="numeric" className="w-10 bg-transparent text-center font-semibold tabular-nums outline-none" value={n} onChange={(e) => { const v = Number.parseInt(e.target.value.replace(/\D/g, "") || "0", 10); setQty({ ...qty, [x.id]: Math.min(100, v) }); }} />
              <button type="button" aria-label={t("sell.plus", { name })} data-testid="ticket-sell-plus" className="h-10 w-10 text-lg" onClick={() => setQty({ ...qty, [x.id]: Math.min(100, n + 1) })}>
                +
              </button>
            </span>
          </div>
        );
      })}
      <div className="flex items-center justify-between border-t pt-3 text-sm">
        <span>{t("sell.total")}</span>
        <b data-testid="ticket-sell-count" className="tabular-nums">{t("sell.totalTickets", { n: count })}</b>
      </div>
      {win && <ValidityPreview win={win} now={now} types={types.filter((x) => (qty[x.id] ?? 0) > 0).length ? types.filter((x) => (qty[x.id] ?? 0) > 0) : types} names={typeNames} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t("sell.buyerName")}>
          <input data-testid="ticket-sell-buyer" className={INPUT} value={buyerName} onChange={(e) => setBuyerName(e.target.value)} maxLength={120} />
        </Field>
        <Field label={t("sell.buyerPhone")} hint={t("common.optional")}>
          <input data-testid="ticket-sell-phone" inputMode="tel" className={INPUT} value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} maxLength={40} />
        </Field>
      </div>
      {local && <p className="text-sm font-semibold text-[color:var(--color-danger)]">{local}</p>}
      {ok && (
        <Note tone="accent" icon={<Icon.Check />} testId="ticket-sell-ok" code={ok.outcome} title={ok.paid ? (showMoney ? t("sell.okPaid", { n: ok.admissionCount, orderNo: ok.orderNo, amount: baht(ok.totalSatang) }) : t("sell.okPaidNoMoney", { n: ok.admissionCount, orderNo: ok.orderNo })) : showMoney ? t("sell.okReserved", { n: ok.admissionCount, orderNo: ok.orderNo, amount: baht(ok.totalSatang) }) : t("sell.okReservedNoMoney", { n: ok.admissionCount, orderNo: ok.orderNo })}>
          <span data-order={ok.orderId}>{ok.paid ? t("sell.okPaidSub") : t("sell.okReservedSub")}</span>
        </Note>
      )}
      <ErrorNotice error={err} ctx={{ typeNames }} testId="ticket-sell-error" />
      {locked && (
        <button type="button" data-testid="ticket-sell-new" className={`${BTN_GHOST} self-start`} onClick={() => { setLocked(false); setErr(null); setOk(null); setBuyerName(""); setBuyerPhone(""); fresh(); }}>
          {t("sell.newSale")}
        </button>
      )}
      {shiftFail && lastPaid && (
        <button type="button" data-testid="ticket-sell-keep" disabled={pending} className={`${BTN_GHOST} self-start`} onClick={() => submit(true, true)}>
          {t("sell.keepPending")}
        </button>
      )}
      <div className="flex flex-wrap items-start gap-2">
        {canPay && (
          <span className="flex flex-col items-start gap-1">
            <button type="button" data-testid="ticket-sell-paid" disabled={pending || locked} className={BTN_PRIMARY} onClick={() => submit(true)}>
              {pending && lastPaid ? t("common.saving") : t("sell.sellPaid")}
            </button>
            <span data-testid="ticket-sell-cash" className="px-1 text-xs text-[color:var(--color-muted)]">
              {t("sell.cashOnly")}
            </span>
          </span>
        )}
        <button type="button" data-testid="ticket-sell-reserve" disabled={pending || locked} className={BTN_GHOST} onClick={() => submit(false)}>
          {pending && !lastPaid ? t("common.saving") : t("sell.reserve")}
        </button>
      </div>
      {!vm.perms.canMarkPaid && <p className="text-xs text-[color:var(--color-muted)]">{t("sell.noPayPerm")}</p>}
    </div>
  );
}

/** K1.2 b1b ▸ B5 #4 วันใช้ได้ที่ตั๋วจะได้ถ้าขายตอนนี้ — validityOf (สูตรเดียวกับเส้นขาย) ต่อประเภท · ค่าเหมือนกันรวมเป็นบรรทัดเดียว */
function ValidityPreview({ win, now, types, names }: { win: SessionRow; now: string; types: EventVM["types"]; names: Record<string, string> }) {
  const t = useTranslations("ticket");
  const cal = useCal();
  const at = new Date(now);
  const lines = new Map<string, { from: string; to: string; n: number; names: string[]; validDays: number | null } | null>();
  for (const x of types) {
    const v = validityOf({ now: at, startsAt: new Date(win.startsAt ?? 0), endsAt: win.endsAt ? new Date(win.endsAt) : null, validDays: x.validDays });
    const key = v ? `${ymdOf(v.validFrom)}|${v.lastDay}|${x.maxEntries}` : "none";
    const cur = lines.get(key);
    if (cur) cur.names.push(names[x.id] ?? x.name);
    else lines.set(key, v ? { from: ymdOf(v.validFrom), to: v.lastDay, n: x.maxEntries, names: [names[x.id] ?? x.name], validDays: x.validDays } : null);
  }
  const all = [...lines.entries()];
  const before = ymdOf(now) < win.localDate;
  const firstDays = all.map(([, v]) => v?.validDays).find((d) => typeof d === "number");
  if (all.length === 1 && all[0]![1] === null) return <Note tone="danger" icon={<Icon.Warn />} testId="ticket-sell-valid" title={t("sell.validNone")} />;
  return (
    <div data-testid="ticket-sell-valid" className="flex gap-2.5 rounded-xl bg-[color:var(--color-accent-soft)] px-4 py-3 text-sm">
      <span className="mt-0.5 shrink-0 text-[color:var(--color-accent)]"><Icon.Calendar /></span>
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {all.map(([key, v]) =>
          v ? (
            <b key={key} data-testid="ticket-sell-valid-line" data-from={v.from} data-to={v.to} data-n={v.n} className="block text-[color:var(--color-accent)]">
              {all.length === 1
                ? t("sell.validLine", { from: dayLabel(v.from, cal, { year: v.from.slice(0, 4) !== v.to.slice(0, 4) }), to: dayLabel(v.to, cal), n: v.n })
                : t("sell.validLineType", { name: v.names.join(", "), from: dayLabel(v.from, cal, { year: false }), to: dayLabel(v.to, cal), n: v.n })}
            </b>
          ) : (
            <b key={key} className="block text-[color:var(--color-danger)]">{t("sell.validNone")}</b>
          ),
        )}
        <span className="mt-0.5 block text-xs text-[color:var(--color-muted)]">
          {before && typeof firstDays === "number" ? `${t("sell.validBefore", { days: firstDays })} · ` : ""}
          {t("sell.validNoRefund")}
        </span>
      </div>
    </div>
  );
}
