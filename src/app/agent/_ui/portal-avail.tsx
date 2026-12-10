// ข · แค็ตตาล็อก + ที่ว่างและราคาของฉัน (RUN TRIPS A2.1 รอบ b · ภาพ 04 ข) — server component (ไม่ async)
// 🔴 "3 ตัวเลข" ต่อผู้ใหญ่ 1 คนมาจาก portalAvailability(...).items[].perAdult (threeNumbersOf ของบริการ) — จอจัดรูปแบบเท่านั้น
//    perAdult ไม่มี/จองผ่านพอร์ทัลไม่ได้ ⇒ บอกเหตุ (ไม่แสดง 0) · รอบปิดขาย/เต็ม ⇒ การ์ดกดไม่ได้ + เหตุ
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { addDays, baht, dateShort, dayMonth, dayParts, hasMoney, needsDecimals, pctOfBp, ymdOfIso } from "@/components/agent/portal-format";
import { titleIn, type CatalogItem } from "../_lib/portal";
import type { PortalNumbers } from "../actions";

export type SlotView = {
  slotId: string; localDate: string; agentLeft: number; allotLeft: number; releaseAt: string | null; requestFirst: boolean; saleBlock: string | null; perAdult: PortalNumbers | null;
  startsAt: string | null; startTime: string | null;
};

export function PortalCatalog(p: { shop: string; items: CatalogItem[]; nextCursor: string | null; first: boolean; canSell: boolean }) {
  const t = useTranslations("agent.portal.book");
  const locale = useLocale();
  return (
    <>
      <p className="mu2">{t("pickProduct")}</p>
      {!p.canSell ? <Note>{t("viewOnly")}</Note> : null}
      {p.items.length === 0 ? (
        <div className="soon" role="status">
          <b>{p.first ? t("emptyTitle") : t("emptyMore")}</b>
          <span>{t("emptyBody")}</span>
        </div>
      ) : (
        p.items.map((it) => (
          <Link key={it.productId} className="mcd" href={`/agent/${p.shop}/book?p=${encodeURIComponent(it.productId)}`} style={{ flexDirection: "row", alignItems: "center", minHeight: 60 }}>
            <span className="pt">{titleIn(it.title, locale)}</span>
            {it.requestFirst ? <span className="chip">{t("requestFirst")}</span> : null}
            <span className="ar" aria-hidden="true">
              ›
            </span>
          </Link>
        ))
      )}
      {p.nextCursor ? (
        <Link className="inbtn gh" href={`/agent/${p.shop}/book?c=${encodeURIComponent(p.nextCursor)}`}>
          {t("more")}
        </Link>
      ) : null}
      {!p.first ? (
        <Link className="lnk c" href={`/agent/${p.shop}/book`}>
          {t("firstPage")}
        </Link>
      ) : null}
    </>
  );
}

export function PortalAvail(p: { shop: string; product: CatalogItem; from: string; to: string; date: string; today: string; slots: SlotView[]; canSell: boolean; tz: string }) {
  const t = useTranslations("agent.portal.book");
  const locale = useLocale();
  const base = `/agent/${p.shop}/book?p=${encodeURIComponent(p.product.productId)}`;
  const days = Array.from({ length: 14 }, (_, i) => addDays(p.from, i));
  const byDay = new Map<string, SlotView[]>();
  for (const s of p.slots) byDay.set(s.localDate, [...(byDay.get(s.localDate) ?? []), s]);
  const prevFrom = addDays(p.from, -14) < p.today ? p.today : addDays(p.from, -14);
  const onDay = byDay.get(p.date) ?? [];
  return (
    <>
      <div className="r">
        <h2 className="pt" style={{ fontSize: 17 }}>
          {titleIn(p.product.title, locale)}
        </h2>
        <Link className="btn sm" href={`/agent/${p.shop}/book`}>
          {t("change")}
        </Link>
      </div>
      {!p.canSell ? <Note>{t("viewOnly")}</Note> : null}

      <nav aria-label={t("datesLabel")} className="stack" style={{ gap: 6 }}>
        <div className="dates">
          {days.map((d) => {
            const s = byDay.get(d) ?? [];
            const open = s.filter((x) => !x.saleBlock && x.agentLeft > 0);
            const seats = open.reduce((n, x) => n + x.agentLeft, 0);
            const dp = dayParts(d, locale);
            return (
              <Link key={d} className={`dt${d === p.date ? " on" : ""}${open.length ? "" : " none"}`} href={`${base}&w=${p.from}&d=${d}`} aria-current={d === p.date ? "date" : undefined} aria-label={`${dateShort(d, locale)} · ${open.length ? t("seats", { n: seats }) : s.length ? t("dayClosed") : t("dayNone")}`}>
                {dp.wd}
                <b>{dp.d}</b>
                <i className={open.length ? "ok" : undefined}>{open.length ? t("seatsShort", { n: seats }) : s.length ? t("dayClosedShort") : "—"}</i>
              </Link>
            );
          })}
        </div>
        <div className="wk">
          {p.from > p.today ? <Link href={`${base}&w=${prevFrom}`}>‹ {t("prev")}</Link> : <span>‹ {t("prev")}</span>}
          <span style={{ color: "var(--ag-mut)" }}>{t("range", { from: dayMonth(p.from, locale), to: dayMonth(p.to, locale) })}</span>
          <Link href={`${base}&w=${addDays(p.from, 14)}`}>{t("next")} ›</Link>
        </div>
      </nav>

      <h3 className="fl">{dateShort(p.date, locale)}</h3>
      {onDay.length === 0 ? (
        <div className="soon" role="status">
          <b>{t("noSlotTitle")}</b>
          <span>{t("noSlotBody")}</span>
        </div>
      ) : (
        onDay.map((s, i) => <SlotCard key={s.slotId} s={s} k={onDay.length > 1 ? i + 1 : 0} tz={p.tz} href={`/agent/${p.shop}/book/${encodeURIComponent(s.slotId)}?p=${encodeURIComponent(p.product.productId)}&d=${p.date}`} title={titleIn(p.product.title, locale)} />)
      )}
    </>
  );
}

function SlotCard(p: { s: SlotView; k: number; href: string; title: string; tz: string }) {
  const t = useTranslations("agent.portal.book");
  const locale = useLocale();
  const s = p.s;
  const n = s.perAdult;
  const closed = s.saleBlock !== null;
  const full = !closed && s.agentLeft <= 0;
  const blocked = n !== null && !n.bookable;
  const go = !closed && !full && !blocked;
  const dec = n !== null && needsDecimals([n.collectFromCustomerSatang, n.remitToShopSatang, n.agentEarnsSatang]);
  const chip = closed ? <span className="chip mu">{t("closed")}</span> : full ? <span className="chip dg">{t("full")}</span> : s.agentLeft <= 3 ? <span className="chip dg">{t("left", { n: s.agentLeft })}</span> : <span className="chip ink">{t("free", { n: s.agentLeft })}</span>;
  const body = (
    <>
      <div className="r" style={{ alignItems: "flex-start" }}>
        <span className="pt">
          {p.title}
          {s.startTime ? (
            <small className="mu2" style={{ display: "block", fontWeight: 400 }}>{t("departs", { time: s.startTime })}</small>
          ) : p.k ? (
            <small className="mu2" style={{ display: "block", fontWeight: 400 }}>{t("round", { n: p.k })}</small>
          ) : null}
        </span>
        {s.requestFirst ? <span className="chip">{t("requestFirst")}</span> : null}
        {chip}
      </div>
      {closed ? (
        <span className="mu2">{t("closedWhy")}</span>
      ) : n === null ? (
        <span className="mu2">{t("noPrice")}</span>
      ) : blocked ? (
        <span className="mu2 dg">{t(`block.${blockKey(n.blockReason)}`)}</span>
      ) : (
        <>
          <div className="np">
            <div>
              <span>{t("collect")}</span>
              <b>{baht(n.collectFromCustomerSatang, dec)}</b>
            </div>
            <div>
              <span>{t("remit")}</span>
              <b>{baht(n.remitToShopSatang, dec)}</b>
            </div>
            <div className="me">
              <span>{n.mode === "COMMISSION_PCT" && n.rateBp !== null ? t("earnPct", { pct: pctOfBp(n.rateBp, locale) }) : t("earn")}</span>
              <b>{baht(n.agentEarnsSatang, dec)}</b>
            </div>
          </div>
          <span className="mu2">
            {t("perAdult")}
            {hasMoney(n.passThroughSatang) && n.passThroughSatang > 0 ? ` · ${t("passThrough", { amount: baht(n.passThroughSatang, dec) })}` : ""}
            {s.allotLeft > 0 ? ` · ${s.releaseAt ? t("allotRelease", { n: s.allotLeft, date: dayMonth(ymdOfIso(s.releaseAt, p.tz), locale) }) : t("allot", { n: s.allotLeft })}` : ""}
          </span>
        </>
      )}
      {s.requestFirst && go ? <span className="mu2">{t("requestFirstWhy")}</span> : null}
    </>
  );
  return go ? (
    <Link className="mcd" href={p.href} style={{ gap: 8 }}>
      {body}
    </Link>
  ) : (
    <div className="mcd off" style={{ gap: 8 }} aria-disabled="true">
      {body}
    </div>
  );
}

export function blockKey(r: string | null): string {
  return r === "NET_NOT_YET" || r === "SHOP_COLLECTS_A18" || r === "AGENCY_NOT_ENABLED" || r === "PRICE_INVALID" ? r : "OTHER";
}
