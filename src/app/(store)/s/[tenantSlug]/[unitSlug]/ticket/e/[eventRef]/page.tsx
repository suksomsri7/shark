// /s/[tenant]/[unit]/ticket/e/[eventRef] — จอ ก เลือกวัน · รอบ · ประเภท/จำนวน (ภาพ 02 ก) · RUN TRIPS K1.3 b1 (ใบ K1.3 §4 ก)
// ทางเข้า platform loadTicketPick (รอบ 7 วันจาก ?from · ref ทึบของงาน/รอบ/ประเภท · nonce ฟอร์มถือ) + loadTicketContact (ชื่อร้านที่หัว + ช่องทางติดต่อ · b2c)
// สวิตช์ปิด/ไม่พบ ⇒ 404 · ?d = วันที่เลือก · ?s = ref รอบ · ?err = รหัสลูกค้าจาก action (ข้อความจาก ticket.json)
// 🔴 ไม่คิดเลขเงิน: ราคาต่อใบจาก platform จัดรูปอย่างเดียว · ยอดรวมแสดงหน้ายืนยัน (จากบริการ)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { loadTicketContact, loadTicketPick } from "@/lib/platform/ticket-buy";
import { TICKET_BUY_ERROR_CODES, TICKET_MAX_QTY } from "@/lib/platform/ticket-buy-core";
import { TbPickForm } from "@/components/ticket-buy/TbPickForm";
import { TbError, TbReach, TbShell } from "@/components/ticket-buy/TbShell";
import { addDays, dayText, hmTh, monName, tbT, wdName, ymdTh } from "@/components/ticket-buy/tb-i18n";
import { holdTicketAction } from "../../actions";
import { buyInput, buyLocale, lastOrder, ticketBase } from "../../_buy/req";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

type Props = { params: Promise<{ tenantSlug: string; unitSlug: string; eventRef: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const REF_RE = /^[A-Za-z0-9_-]{22}$/;
const one = (v: string | string[] | undefined): string => (typeof v === "string" ? v : "");
const LOW = 10;

export default async function TicketPickPage(props: Props) {
  const { tenantSlug, unitSlug, eventRef } = await props.params;
  const sp = await props.searchParams;
  const locale = await buyLocale(sp.lang);
  const t = tbT(locale);
  const fromQ = YMD_RE.test(one(sp.from)) ? one(sp.from) : null;
  const input = await buyInput(tenantSlug, unitSlug);
  const [r, shop] = await Promise.all([loadTicketPick({ ...input, eventRef, from: fromQ }), loadTicketContact(input)]);
  if (!r.ok && r.code === "NOT_FOUND") notFound();
  const base = ticketBase(tenantSlug, unitSlug);
  const self = `${base}/e/${encodeURIComponent(eventRef)}`;
  const err = (TICKET_BUY_ERROR_CODES as readonly string[]).includes(one(sp.err)) ? one(sp.err) : null;
  // HOLD_LIMIT ⇒ ทางไปออเดอร์: รอบเดียวกับที่กดถือ ⇒ "ไปออเดอร์ที่ค้างจ่าย" · จำรอบนั้นไม่ได้ ⇒ "ดูออเดอร์ล่าสุดของเครื่องนี้" · ไม่มีเลย ⇒ หน้ายืนยัน (tk_hold ที่เป็นออเดอร์แล้วพาไปต่อเอง)
  const last = err === "HOLD_LIMIT" ? await lastOrder(one(sp.s) || undefined) : null;
  const keep = (l: string, extra: Record<string, string | null> = {}) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ from: fromQ, d: one(sp.d) || null, s: one(sp.s) || null, lang: l, ...extra })) if (v) q.set(k, v);
    return `${self}?${q.toString()}`;
  };
  const shell = { locale, shopName: shop.ok ? shop.shop.name : null, homeHref: `${base}?lang=${locale}`, langHrefs: { th: keep("th"), en: keep("en") }, bottomPad: true };
  const contact = shop.ok ? shop.shop : null;
  if (!r.ok) {
    return (
      <TbShell {...shell}>
        <TbError code={r.code} t={t} contact={contact} />
      </TbShell>
    );
  }
  const now = Date.parse(r.serverNow);
  const today = ymdTh(r.serverNow);
  const from = fromQ ?? today;
  const days = [...new Set(r.sessions.map((s) => s.localDate))].sort();
  const d = days.includes(one(sp.d)) ? one(sp.d) : (days[0] ?? null);
  const stateOf = (s: (typeof r.sessions)[number]): "open" | "low" | "full" | "past" | "closed" =>
    // บริการตัดสินว่าขายได้ (OPEN) ก่อนเวลาเริ่ม — ตั๋วไม่ระบุวันยังขายได้หลังช่วงเริ่ม
    s.status !== "OPEN" ? (Date.parse(s.startsAt) <= now ? "past" : "closed") : s.publicLeft <= 0 ? "full" : s.publicLeft <= LOW ? "low" : "open";
  const daySessions = d ? r.sessions.filter((s) => s.localDate === d) : [];
  const pickable = (s: (typeof r.sessions)[number]) => ["open", "low"].includes(stateOf(s));
  const chosen = daySessions.find((s) => s.ref === one(sp.s) && pickable(s)) ?? daySessions.find(pickable) ?? null;
  const name = locale === "en" && r.event.nameEn ? r.event.nameEn : r.event.name;
  const types = r.types.map((x) => ({
    ref: x.ref,
    name: locale === "en" && x.nameEn ? x.nameEn : x.name,
    description: x.description,
    priceSatang: x.priceSatang,
    left: chosen ? Math.max(0, chosen.left[x.ref] ?? 0) : 0,
  }));
  const tag = (s: (typeof r.sessions)[number]) => {
    const st = stateOf(s);
    return st === "past" ? t("pick.past") : st === "closed" ? t("pick.closed") : st === "full" ? t("pick.full") : st === "low" ? t("pick.low", { n: s.publicLeft }) : t("pick.left", { n: s.publicLeft });
  };
  const when = chosen ? `${d === today ? t("pick.today") : dayText(chosen.localDate, locale)} ${hmTh(chosen.startsAt)}` : "";
  const hidden: Record<string, string> = { e: r.event.ref, d: chosen?.localDate ?? "", s: chosen?.ref ?? "", nonce: r.nonce, from, lang: locale };
  return (
    <TbShell {...shell}>
      <div data-testid="tb-pick" data-event={r.event.ref} className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="flex min-w-0 flex-col gap-5">
          <a href={`${base}?lang=${locale}`} className="text-sm text-[color:var(--color-muted)] underline">
            {t("pick.back")}
          </a>
          {r.event.cover ? (
            <img src={r.event.cover} alt="" className="aspect-[16/9] w-full rounded-2xl border object-cover" />
          ) : (
            <div aria-hidden="true" className="grid aspect-[16/7] w-full place-items-center rounded-2xl border bg-[color:var(--color-surface)] text-sm text-[color:var(--color-muted)]">
              {t("pick.photo")}
            </div>
          )}
          <div>
            <h1 data-testid="tb-event-name" className="break-words text-2xl font-semibold">
              {name}
            </h1>
            {r.event.venue ? <p className="break-words text-sm text-[color:var(--color-muted)]">{r.event.venue}</p> : null}
          </div>
          {err ? <TbError code={err} t={t} contact={contact}>{err === "HOLD_LIMIT" ? <a data-testid="tb-go-order" href={last ? `${base}/order/${encodeURIComponent(last.code)}?lang=${locale}` : `${base}/checkout?e=${encodeURIComponent(r.event.ref)}&lang=${locale}`} className="font-semibold underline">{t(last && !last.same ? "order.viewLast" : "err.goOrder")}</a> : null}</TbError> : null}

          <section aria-label={t("pick.days")} className="flex flex-col gap-2">
            <div className="grid grid-cols-5 gap-2">
              {days.slice(0, 4).map((x) => (
                <a key={x} data-testid="tb-day" data-date={x} data-selected={x === d ? "true" : "false"} href={keep(locale, { d: x, s: null })} aria-current={x === d ? "true" : undefined} className={`flex min-h-16 flex-col items-center justify-center rounded-xl border bg-[color:var(--color-surface)] px-1 py-2 text-center ${x === d ? "border-2 border-[color:var(--color-ink)]" : ""}`}>
                  <span className="text-xs text-[color:var(--color-muted)]">{x === today ? t("pick.today") : wdName(x, locale)}</span>
                  <span className="text-base font-semibold tabular-nums">{Number(x.slice(8, 10))}</span>
                  <span className="text-xs text-[color:var(--color-muted)]">{monName(x, locale)}</span>
                </a>
              ))}
              <details data-testid="tb-day-other" className="relative col-start-5">
                <summary className="flex min-h-16 cursor-pointer list-none flex-col items-center justify-center rounded-xl border bg-[color:var(--color-surface)] px-1 py-2 text-center text-sm">{t("pick.other")}</summary>
                <form method="get" action={self} className="absolute right-0 z-20 mt-2 flex w-64 flex-col gap-2 rounded-xl border bg-[color:var(--color-surface)] p-3 shadow-lg">
                  <label className="flex flex-col gap-1 text-sm">
                    <span>{t("pick.otherTitle")}</span>
                    <input type="date" name="from" min={today} defaultValue={from < today ? today : from} className="min-h-11 rounded-lg border px-2" />
                  </label>
                  <input type="hidden" name="lang" value={locale} />
                  <button type="submit" className="min-h-11 rounded-lg bg-[color:var(--color-ink)] px-3 text-sm font-semibold text-[color:var(--color-surface)]">
                    {t("pick.otherGo")}
                  </button>
                </form>
              </details>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {from > today ? (
                <a data-testid="tb-prev7" href={keep(locale, { from: addDays(from, -7) < today ? today : addDays(from, -7), d: null, s: null })} className="underline">
                  {t("pick.prev7")}
                </a>
              ) : null}
              <a data-testid="tb-next7" href={keep(locale, { from: addDays(from, 7), d: null, s: null })} className="underline">
                {t("pick.next7")}
              </a>
            </div>
            {days.length === 0 ? (
              <p data-testid="tb-no-days" className="rounded-xl border bg-[color:var(--color-surface)] px-4 py-3 text-sm text-[color:var(--color-muted)]">
                {t("pick.noDays")}
              </p>
            ) : null}
          </section>

          {d ? (
            <section aria-label={t("pick.sessions")} className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold">{t("pick.sessions")}</h2>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {daySessions.map((s) => {
                  const st = stateOf(s);
                  const sel = chosen?.ref === s.ref;
                  const cls = `flex min-h-14 flex-col items-center justify-center rounded-xl border px-1 py-2 text-center ${sel ? "border-2 border-[color:var(--color-ink)] bg-[color:var(--color-surface)]" : pickable(s) ? "bg-[color:var(--color-surface)]" : "bg-[color:var(--color-surface-2)] text-[color:var(--color-muted)]"}`;
                  const body = (
                    <>
                      <span className={`text-base font-semibold tabular-nums ${st === "past" ? "line-through" : ""}`}>{hmTh(s.startsAt)}</span>
                      <span className={`text-xs ${st === "low" ? "font-semibold text-[color:var(--color-danger)]" : ""}`}>{tag(s)}</span>
                    </>
                  );
                  return pickable(s) ? (
                    <a key={s.ref} data-testid="tb-session" data-ref={s.ref} data-state={st} data-selected={sel ? "true" : "false"} href={keep(locale, { s: s.ref })} aria-current={sel ? "true" : undefined} className={cls}>
                      {body}
                    </a>
                  ) : (
                    <span key={s.ref} data-testid="tb-session" data-ref={s.ref} data-state={st} data-selected="false" aria-disabled="true" className={cls}>
                      {body}
                    </span>
                  );
                })}
              </div>
              {!chosen ? (
                <p data-testid="tb-all-full" className="rounded-xl border bg-[color:var(--color-surface)] px-4 py-3 text-sm text-[color:var(--color-muted)]">
                  {t("pick.allFull")}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <TbPickForm key={chosen?.ref ?? "none"} locale={locale} types={types} hidden={hidden} when={when} maxQty={TICKET_MAX_QTY} open={!!chosen} reach={<TbReach contact={contact} t={t} />} action={holdTicketAction.bind(null, tenantSlug, unitSlug)} />
        </div>
      </div>
    </TbShell>
  );
}
