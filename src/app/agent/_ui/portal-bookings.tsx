// จ · การจองของฉัน (RUN TRIPS A2.2 รอบ b · ภาพ 04จ E1–E9) — server component (ไม่ async · ไม่มีสถานะฝั่งลูกข่าย)
// ทุกค่ามาจาก portalBookings (ไม่มีเงิน · ไม่มีชื่อผู้จอง) · วัน/เวลาเป็นเวลาของร้าน (tz จากบริการ) · ตัวกรอง/ค้นหา/ช่วงวัน = ลิงก์และฟอร์ม GET (ใช้ได้แม้ไม่มีสคริปต์)
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { addDays, dateShort, dayMonth, timeOf, ymdOfIso, type TripText } from "@/components/agent/portal-format";
import { SearchIcon } from "./portal-icons";

export type BookingRowView = {
  code: string | null;
  agentRef: string | null;
  product: { title: string; titles?: TripText };
  travelDate: string;
  timeText: string | null;
  pax: number;
  status: string;
  namesMissing: boolean;
  holdExpiresAt: string | null;
  leadName: string | null;
  bookedAt?: string | null;
  payMethod?: string | null;
};
export const BOOKING_FILTERS = ["ALL", "HOLD", "NAMES_MISSING", "ACTIVE", "CANCELLED"] as const;
export type BookingFilter = (typeof BOOKING_FILTERS)[number];
/** ช่วงวันที่ผู้ใช้เลือกเอง (null = ค่าเริ่มของบริการ −7..+60) */
export type BookingsQuery = { s: BookingFilter; q: string | null; from: string | null; to: string | null; cursor: string | null };

const OFF = new Set(["CANCELLED", "EXPIRED", "TRAVELLED", "NO_SHOW"]);
/** ป้าย "เพิ่งจอง" ในรายการ: จองภายในชั่วโมงที่ผ่านมา (bookedAt จากบริการ · D2) */
const NEW_WINDOW_MS = 3_600_000;

export function tripTitle(p: { title: string; titles?: TripText }, locale: string): string {
  const t = p.titles;
  if (t && locale === "en" && t.en) return t.en;
  return (t && t.th) || p.title;
}
/** ป้ายสถานะ (คำเดียวกับหน้าสรุป `home.st.*` + ถือที่/ยกเลิก/หมดอายุของรายการ) */
export function statusChip(t: ReturnType<typeof useTranslations>, status: string, hasCode: boolean): { cls: string; label: string } {
  switch (status) {
    case "CONFIRMED":
    case "PAID":
    case "PART_PAID":
      return { cls: "ink", label: t(`home.st.${status}`) };
    case "HOLD":
      return hasCode ? { cls: "", label: t("home.st.HOLD") } : { cls: "", label: t("bk.st.HELD") };
    case "TRAVELLED":
      return { cls: "mu", label: t("home.st.TRAVELLED") };
    case "NO_SHOW":
      return { cls: "dg", label: t("home.st.NO_SHOW") };
    case "CANCELLED":
      return { cls: "mu", label: t("bk.st.CANCELLED") };
    case "EXPIRED":
      return { cls: "mu", label: t("bk.st.EXPIRED") };
    default:
      return { cls: "", label: t("home.st.OTHER") };
  }
}
/** "ส. 12 ธ.ค. 08:36" ของเวลา ISO ตามเขตเวลาร้าน */
export function whenOf(iso: string, tz: string, locale: string): string {
  const ymd = ymdOfIso(iso, tz);
  return ymd ? `${dateShort(ymd, locale)} ${timeOf(iso, tz)}` : "";
}

/** URL ของรายการพร้อมพารามิเตอร์ (ไม่ใส่ค่าเริ่ม) */
export function listHref(shop: string, q: Partial<BookingsQuery>): string {
  const u = new URLSearchParams();
  if (q.s && q.s !== "ALL") u.set("s", q.s);
  if (q.q) u.set("q", q.q);
  if (q.from) u.set("from", q.from);
  if (q.to) u.set("to", q.to);
  if (q.cursor) u.set("cursor", q.cursor);
  const s = u.toString();
  return `/agent/${shop}/bookings${s ? `?${s}` : ""}`;
}

export function PortalBookings(p: {
  shop: string;
  shopName: string;
  query: BookingsQuery;
  today: string;
  range: { from: string; to: string };
  tz: string;
  items: BookingRowView[];
  nextCursor: string | null;
  nowMs: number;
  rangeBad?: boolean;
}) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const { query } = p;
  const keep = { q: query.q, from: query.from, to: query.to };
  const groups: { date: string; rows: BookingRowView[] }[] = [];
  for (const r of p.items) {
    const last = groups[groups.length - 1];
    if (last && last.date === r.travelDate) last.rows.push(r);
    else groups.push({ date: r.travelDate, rows: [r] });
  }
  const pastFrom = addDays(p.today, -92);
  const onPast = query.from === pastFrom && query.to === p.today;
  return (
    <>
      <div className="r">
        <span style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 17 }}>{t("bk.title")}</b>
          <small className="mu2">{t("bk.shopOf", { shop: p.shopName })}</small>
        </span>
      </div>

      <form className="srch" role="search" action={`/agent/${p.shop}/bookings`} method="get">
        <SearchIcon />
        <input type="search" name="q" defaultValue={query.q ?? ""} placeholder={t("bk.search")} aria-label={t("bk.search")} maxLength={64} enterKeyHint="search" autoComplete="off" />
        {query.q ? (
          <Link className="x" href={listHref(p.shop, { s: query.s, from: query.from, to: query.to })} aria-label={t("bk.clear")}>
            ×
          </Link>
        ) : null}
        {query.s !== "ALL" ? <input type="hidden" name="s" value={query.s} /> : null}
        {query.from ? <input type="hidden" name="from" value={query.from} /> : null}
        {query.to ? <input type="hidden" name="to" value={query.to} /> : null}
      </form>

      <nav className="fch" aria-label={t("bk.filterLabel")}>
        {BOOKING_FILTERS.map((f) => (
          <Link key={f} className={`chip${query.s === f ? " ink" : ""}`} href={listHref(p.shop, { ...keep, s: f })} aria-current={query.s === f ? "page" : undefined}>
            {t(`bk.f.${f}`)}
          </Link>
        ))}
      </nav>

      <div className="rng">
        <span>
          {query.q ? `${t("bk.results", { q: query.q })} · ` : ""}
          {t("bk.range", { from: dateShort(p.range.from, locale), to: dateShort(p.range.to, locale) })} · {t("bk.shopTime")}
        </span>
        <span className="sp" />
        {query.from || query.to ? (
          <Link className="lnk" href={listHref(p.shop, { s: query.s, q: query.q })}>
            {t("bk.rangeNow")}
          </Link>
        ) : null}
        {onPast ? null : (
          <Link className="lnk" href={listHref(p.shop, { s: query.s, q: query.q, from: pastFrom, to: p.today })}>
            {t("bk.rangePast")}
          </Link>
        )}
      </div>
      {p.rangeBad ? (
        <div className="errl" role="alert">
          {t("bk.rangeMax")}
        </div>
      ) : null}
      <details className="rngx" open={p.rangeBad || undefined}>
        <summary className="lnk">{t("bk.change")}</summary>
        <form className="g2" action={`/agent/${p.shop}/bookings`} method="get">
          <label className="fld2">
            <span>{t("bk.rangeFrom")}</span>
            <input type="date" name="from" defaultValue={p.range.from} required />
          </label>
          <label className="fld2">
            <span>{t("bk.rangeTo")}</span>
            <input type="date" name="to" defaultValue={p.range.to} required />
          </label>
          {query.s !== "ALL" ? <input type="hidden" name="s" value={query.s} /> : null}
          {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
          <button className="btn" type="submit">
            {t("bk.rangeApply")}
          </button>
          <small className="mu2">{t("bk.rangeMax")}</small>
        </form>
      </details>

      {query.s === "NAMES_MISSING" ? (
        <div className="note">
          <span className="ic" aria-hidden="true">
            i
          </span>
          <span>{t("bk.namesNote")}</span>
        </div>
      ) : null}

      {groups.length === 0 ? (
        <section className="mcd" style={{ gap: 8 }}>
          <b className="fl">{query.q ? t("bk.empty.q") : t(`bk.empty.${query.s}`)}</b>
          <span className="mu2">{t("bk.emptyLead")}</span>
          <div className="row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {onPast ? null : (
              <Link className="lnk" href={listHref(p.shop, { s: query.s, q: query.q, from: pastFrom, to: p.today })}>
                {t("bk.seePast")}
              </Link>
            )}
            {query.s !== "ALL" || query.q ? (
              <Link className="lnk" href={listHref(p.shop, {})}>
                {t("bk.seeAll")}
              </Link>
            ) : null}
            <Link className="lnk" href={`/agent/${p.shop}/book`}>
              {t("bk.bookNow")}
            </Link>
          </div>
        </section>
      ) : (
        groups.map((g) => (
          <div key={g.date} style={{ display: "contents" }}>
            <div className="grp">
              {dateShort(g.date, locale)} <DayHint date={g.date} today={p.today} />
            </div>
            {g.rows.map((r, i) => (
              <BookingRow key={`${r.code ?? "h"}-${i}`} shop={p.shop} r={r} tz={p.tz} nowMs={p.nowMs} />
            ))}
          </div>
        ))
      )}

      {p.nextCursor ? (
        <Link className="btn more" href={listHref(p.shop, { ...keep, s: query.s, cursor: p.nextCursor })}>
          {t("bk.more")}
        </Link>
      ) : null}
      {query.cursor ? (
        <Link className="lnk more" href={listHref(p.shop, { ...keep, s: query.s })}>
          {t("bk.first")}
        </Link>
      ) : null}
      <p className="mu2" style={{ textAlign: "center" }}>
        {t("bk.linkNote")}
      </p>
    </>
  );
}

function DayHint(p: { date: string; today: string }) {
  const t = useTranslations("agent.portal.bk");
  if (p.date < p.today) return <small>{t("past")}</small>;
  if (p.date === p.today) return <small>{t("today")}</small>;
  for (let n = 1; n <= 7; n++) if (addDays(p.today, n) === p.date) return <small>{t("inDays", { n })}</small>;
  return null;
}

function BookingRow(p: { shop: string; r: BookingRowView; tz: string; nowMs: number }) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const r = p.r;
  const chip = statusChip(t, r.status, r.code !== null);
  const held = r.code === null;
  const payNow = !held && r.status === "HOLD" && r.holdExpiresAt;
  const booked = r.bookedAt ? Date.parse(r.bookedAt) : Number.NaN;
  const isNew = Number.isFinite(booked) && p.nowMs - booked >= 0 && p.nowMs - booked < NEW_WINDOW_MS;
  const href = r.code ? `/agent/${p.shop}/bookings/${encodeURIComponent(r.code)}` : `/agent/${p.shop}`;
  const cls = `bk${OFF.has(r.status) ? " off" : ""}${isNew ? " hl" : ""}`;
  return (
    <Link className={cls} href={href}>
      <span className="l1">
        <span className="tt">
          {r.timeText ? <span className="tm">{r.timeText}</span> : null}
          {tripTitle(r.product, locale)}
        </span>
        <span className={`chip ${chip.cls}`}>{chip.label}</span>
      </span>
      <span className="l2">
        {r.code ? <span className="mono">{r.code}</span> : <span>{t("bk.noCode")}</span>}
        {r.agentRef ? <span>{t("bk.ref", { ref: r.agentRef })}</span> : null}
        <span>{held ? t("bk.seats", { n: r.pax }) : `${t("bk.pax", { n: r.pax })} · ${r.leadName ?? t("bk.noLead")}`}</span>
      </span>
      {isNew || held || payNow || r.namesMissing ? (
        <span className="l3">
          {isNew ? <span className="newb">{t("bk.new")}</span> : null}
          {held && r.holdExpiresAt ? <span className="chip dg">{t("bk.holdUntil", { when: shortWhen(r.holdExpiresAt, p.tz, locale) })}</span> : null}
          {payNow && r.holdExpiresAt ? <span className="chip acc">{t("bk.payBy", { when: shortWhen(r.holdExpiresAt, p.tz, locale) })}</span> : null}
          {r.namesMissing ? <span className="chip dg">{t("bk.namesMissing")}</span> : null}
          {held ? <span className="chip mu">{t("bk.inTodo")}</span> : null}
        </span>
      ) : null}
    </Link>
  );
}
/** "12 ธ.ค. 08:36" ตามเขตเวลาร้าน */
function shortWhen(iso: string, tz: string, locale: string): string {
  const ymd = ymdOfIso(iso, tz);
  return ymd ? `${dayMonth(ymd, locale)} ${timeOf(iso, tz)}` : "";
}
