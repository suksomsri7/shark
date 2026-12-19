// ข · ตารางการจองบนจอใหญ่ (RUN TRIPS A2.3 รอบ b1 · ภาพ 05ข-1…12) — server component (ไม่ async)
// 🔴 ทุกค่าเงินมาจาก portalTable (money ของแถว) — จอจัดรูปแบบเท่านั้น (ทศนิยม 2 ตำแหน่ง · ไม่มี ฿) · ไม่บวก/ลบ/คูณ/หาร
// แถว: เลขจอง + อ้างอิง · ทริป · วัน เวลา · "N คน" · ผู้เดินทางคนแรก · ผู้ขาย (ไม่มีสำหรับ SALES) · เก็บลูกค้า · ส่งร้าน (+ * เมื่อ remitIncludesWht · M3) · ฉันได้ · สถานะ
//   money = null ⇒ "—" ทั้งสามช่อง · NET (collectSatang = null) ⇒ "—" + "ดูที่ร้าน" · แถวถือที่ (code null) ⇒ ไม่มีเงิน/ผู้ขาย แตะไป #todo (G-8)
// ชิป/ค้นหา/ช่วง/หน้า = query ของหน้าสรุป (?s ?q ?from ?to ?c) · counts ไม่ขึ้นกับชิป (M8) · ไม่มีเลขหน้า (cursor)
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { baht, dateShort, timeOf } from "@/components/agent/portal-format";
import { BOOKING_FILTERS, statusChip, tripTitle, type BookingRowView } from "./portal-bookings";
import { deskHref, type DeskQuery } from "./portal-desk-href";

export type DeskRowMoney = { collectSatang: number | null; remitSatang: number | null; earnSatang: number | null; remitIncludesWht: boolean };
export type DeskRow = BookingRowView & { money: DeskRowMoney | null; seller: string | null; depCancelled: boolean };
export type DeskCounts = Record<(typeof BOOKING_FILTERS)[number], number>;

const OFF = new Set(["CANCELLED", "EXPIRED", "TRAVELLED", "NO_SHOW"]);
export const DESK_PAGE = 20;
/** ยอดในตาราง: ทศนิยม 2 ตำแหน่ง ไม่มีสัญลักษณ์ ฿ (จัดรูปแบบผลของบริการเท่านั้น) */
export const num2 = (v: number | null | undefined): string => baht(v, true).replace("\u0E3F", "");

/** ชิป 5 ตัวพร้อมจำนวน (counts = null เมื่อโหลดตารางไม่สำเร็จ ⇒ ไม่มีตัวเลข) */
export function DeskChips(p: { shop: string; period: string; query: DeskQuery; counts: DeskCounts | null }) {
  const t = useTranslations("agent.portal");
  return (
    <nav className="fch" aria-label={t("bk.filterLabel")}>
      {BOOKING_FILTERS.map((f) => (
        <Link key={f} className={`chip${p.query.s === f ? " ink" : ""}`} href={deskHref(p.shop, { period: p.period, s: f, q: p.query.q, from: p.query.from, to: p.query.to })} aria-current={p.query.s === f ? "page" : undefined}>
          {t(`bk.f.${f}`)}
          {p.counts ? <b>{p.counts[f]}</b> : null}
        </Link>
      ))}
    </nav>
  );
}

export function DeskTable(p: {
  shop: string;
  period: string;
  role: string;
  query: DeskQuery;
  cursor: string | null;
  rows: DeskRow[];
  counts: DeskCounts;
  nextCursor: string | null;
  tz: string;
  rangeText: string;
}) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const seller = p.role !== "SALES";
  const { query } = p;
  const total = p.counts[query.s as keyof DeskCounts] ?? p.counts.ALL;

  if (!p.rows.length) {
    const allEmpty = p.counts.ALL === 0 && !query.q;
    const title = query.q ? t("bk.empty.q") : t(`bk.empty.${(BOOKING_FILTERS as readonly string[]).includes(query.s) ? query.s : "ALL"}`);
    return (
      <div className="stbox" style={{ padding: "28px 8px" }}>
        <h2 style={{ fontSize: 16 }}>{title}</h2>
        <p className="mu2">{allEmpty ? p.rangeText : t("tbl.emptyChipSub")}</p>
        <div className="r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          {allEmpty ? (
            <>
              <Link className="btn" href={deskHref(p.shop, { period: p.period, s: query.s, q: query.q, from: query.from, to: query.to, rng: true })}>
                {t("bk.change")}
              </Link>
              {p.role === "ACCOUNTING" ? null : (
                <Link className="btn" href={`/agent/${p.shop}/book`} style={{ fontWeight: 700, borderColor: "var(--ag-ink)" }}>
                  {t("desk.newBooking")}
                </Link>
              )}
            </>
          ) : (
            <Link className="btn" href={deskHref(p.shop, { period: p.period, from: query.from, to: query.to })}>
              {t("bk.seeAll")}
            </Link>
          )}
        </div>
      </div>
    );
  }

  const anyWht = p.rows.some((r) => r.money?.remitIncludesWht === true);
  const anyNoMoney = p.rows.some((r) => r.code !== null && (r.money === null || r.money.collectSatang === null));
  const single = !p.cursor && !p.nextCursor && total <= DESK_PAGE;
  return (
    <>
      <div className="xtw">
        <table className="xt">
          <thead>
            <tr>
              <th>{t("tbl.col.booking")}</th>
              <th>{t("tbl.col.trip")}</th>
              <th>{t("tbl.col.lead")}</th>
              {seller ? <th>{t("tbl.col.seller")}</th> : null}
              <th className="n">{t("tbl.col.collect")}</th>
              <th className="n">{t("tbl.col.remit")}</th>
              <th className="n">{t("tbl.col.earn")}</th>
              <th>{t("tbl.col.status")}</th>
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r, i) => (
              <DeskRowView key={`${r.code ?? "h"}-${i}`} shop={p.shop} r={r} tz={p.tz} seller={seller} locale={locale} />
            ))}
          </tbody>
        </table>
      </div>
      {anyWht ? (
        <p className="tnote">
          <span className="whm">*</span>
          <span>{t("tbl.whtNote")}</span>
        </p>
      ) : null}
      {anyNoMoney ? (
        <p className="tnote">
          <span>—</span>
          <span>{t("tbl.netNote")}</span>
        </p>
      ) : null}
      <div className="pgr">
        <span>{single ? t("tbl.allShown", { n: total }) : t("tbl.perPage", { n: total })}</span>
        {single ? null : (
          <>
            <span className="sp" />
            {p.cursor ? (
              <Link className="btn sm" href={deskHref(p.shop, { period: p.period, s: query.s, q: query.q, from: query.from, to: query.to })}>
                {t("tbl.first")}
              </Link>
            ) : (
              <button type="button" className="btn sm" disabled>
                {t("tbl.first")}
              </button>
            )}
            {p.nextCursor ? (
              <Link className="btn sm" href={deskHref(p.shop, { period: p.period, s: query.s, q: query.q, from: query.from, to: query.to, c: p.nextCursor })}>
                {t("tbl.next")}
              </Link>
            ) : (
              <button type="button" className="btn sm" disabled>
                {t("tbl.next")}
              </button>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Na(p: { sub?: string }) {
  return (
    <span className="na">
      —{p.sub ? <small>{p.sub}</small> : null}
    </span>
  );
}

function DeskRowView(p: { shop: string; r: DeskRow; tz: string; seller: boolean; locale: string }) {
  const t = useTranslations("agent.portal");
  const r = p.r;
  const held = r.code === null;
  const when = `${dateShort(r.travelDate, p.locale)}${r.timeText ? ` ${r.timeText}` : ""}`;
  const title = tripTitle(r.product, p.locale);
  if (held) {
    return (
      <tr>
        <td className="c1">
          <Link href={`/agent/${p.shop}#todo`}>{t("tbl.noCode")}</Link>
        </td>
        <td className="c2">
          {title}
          <small>
            {when} · {t("tbl.seats", { n: r.pax })}
          </small>
        </td>
        <td className="cp hx" data-l={t("tbl.col.lead")}>
          —
        </td>
        {p.seller ? (
          <td className="cs hx" data-l={t("tbl.col.seller")}>
            —
          </td>
        ) : null}
        <td className="cm hx" data-l={t("tbl.col.collect")}>
          —
        </td>
        <td className="cm hx" data-l={t("tbl.col.remit")}>
          —
        </td>
        <td className="cm hx" data-l={t("tbl.col.earn")}>
          —
        </td>
        <td className="cst">
          <div className="chs">
            <span className="chip">{t("bk.st.HELD")}</span>
            {r.holdExpiresAt ? <span className="chip dg">{t("tbl.expires", { time: timeOf(r.holdExpiresAt, p.tz) })}</span> : null}
          </div>
        </td>
      </tr>
    );
  }
  const m = r.money;
  const chip = r.status === "PENDING" ? { cls: "acc", label: t("tbl.pending") } : statusChip(t, r.status, true);
  const href = `/agent/${p.shop}/bookings/${encodeURIComponent(r.code ?? "")}`;
  return (
    <tr className={OFF.has(r.status) ? "off" : undefined}>
      <td className="c1">
        <Link href={href}>
          <b>{r.code}</b>
        </Link>
        {r.agentRef ? <span>{t("tbl.ref", { ref: r.agentRef })}</span> : null}
      </td>
      <td className="c2">
        <Link href={href}>{title}</Link>
        <small>
          {when} · {t("tbl.pax", { n: r.pax })}
        </small>
      </td>
      <td className="cp" data-l={t("tbl.col.lead")}>
        {r.leadName ?? <span className="na">{t("tbl.noName")}</span>}
      </td>
      {p.seller ? (
        <td className="cs" data-l={t("tbl.col.seller")}>
          {r.seller ?? <Na />}
        </td>
      ) : null}
      <td className="cm" data-l={t("tbl.col.collect")}>
        {m && m.collectSatang !== null ? num2(m.collectSatang) : <Na />}
      </td>
      <td className="cm" data-l={t("tbl.col.remit")}>
        {m && m.remitSatang !== null ? (
          <>
            {num2(m.remitSatang)}
            {m.remitIncludesWht ? <span className="whm">*</span> : null}
          </>
        ) : (
          <Na />
        )}
      </td>
      <td className="cm me" data-l={t("tbl.col.earn")}>
        {m && m.earnSatang !== null ? num2(m.earnSatang) : m ? <Na sub={t("tbl.seeShop")} /> : <Na />}
      </td>
      <td className="cst">
        <div className="chs">
          <span className={`chip ${chip.cls}`}>{chip.label}</span>
          {r.namesMissing ? <span className="chip dg">{t("bk.namesMissing")}</span> : null}
          {r.depCancelled ? <span className="chip dg">{t("tbl.depCancelled")}</span> : null}
        </div>
      </td>
    </tr>
  );
}
