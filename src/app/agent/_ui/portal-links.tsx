// ง · ผลของลิงก์ขายของฉัน (RUN TRIPS A2.1 รอบ b · ภาพ 04 ง) — server component (ไม่ async) · อ่านอย่างเดียว
// 🔴 ตัวเลขทุกตัวจาก portalLinkResults · คอมฯ ลิงก์ = "ที่จะได้รับ (ระบบยังไม่บันทึกการจ่าย)" (A1.8 L5 · OQ160) · ไม่มีชื่อลูกค้า
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { baht, dayMonth, dateShort } from "@/components/agent/portal-format";
import { CopyButton } from "./kit";

export type LinkView = { linkId: string; code: string; views: number; bookings: number; pax: number; dueSatang: number; awaitingSatang: number; discountGivenSatang: number };
export type LinkRowView = { bookingId: string; code: string; linkId: string; travelDate: string; status: string; saleSatang: number; discountSatang: number; effectiveCommissionSatang: number; pax: number; bucket: "DUE" | "AWAITING" | null };

export function PortalLinks(p: { shop: string; next: boolean; from: string; to: string; links: LinkView[]; rows: LinkRowView[]; urls: Record<string, string | null>; sales: boolean }) {
  const t = useTranslations("agent.portal.links");
  const locale = useLocale();
  return (
    <>
      <div className="r" style={{ flexWrap: "wrap" }}>
        <span className="seg" role="group" aria-label={t("rangeLabel")}>
          <Link href={`/agent/${p.shop}/links`} aria-current={!p.next ? "page" : undefined}>
            {t("past")}
          </Link>
          <Link href={`/agent/${p.shop}/links?r=next`} aria-current={p.next ? "page" : undefined}>
            {t("next")}
          </Link>
        </span>
        <span className="mu2">{t("range", { from: dayMonth(p.from, locale), to: dayMonth(p.to, locale) })}</span>
      </div>
      <Note>{p.sales ? t("aboutSales") : t("about")}</Note>
      {p.links.length === 0 ? (
        <div className="soon" role="status">
          <b>{t("emptyTitle")}</b>
          <span>{t("emptyBody")}</span>
        </div>
      ) : (
        p.links.map((l) => {
          const rows = p.rows.filter((x) => x.linkId === l.linkId);
          return (
            <section className="mcd" key={l.linkId} style={{ gap: 6 }} aria-label={t("linkLabel", { code: l.code })}>
              {p.urls[l.linkId] ? (
                <div className="stack" style={{ gap: 6 }}>
                  <small className="mu2">{t("url")}</small>
                  <div className="url mono">{p.urls[l.linkId]}</div>
                  <CopyButton text={String(p.urls[l.linkId])} className="btn" />
                </div>
              ) : (
                <div className="r" style={{ flexWrap: "wrap" }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <small className="mu2" style={{ display: "block" }}>
                      {t("code")}
                    </small>
                    <span className="lkc">{l.code}</span>
                    <small className="mu2" style={{ display: "block" }}>
                      {t("noUrl")}
                    </small>
                  </span>
                  <CopyButton text={l.code} />
                </div>
              )}
              <div className="ln">
                <span className="k">{t("views")}</span>
                <span className="sp" />
                <span className="v">{t("viewsN", { n: l.views })}</span>
              </div>
              <div className="ln">
                <span className="k">{t("booked")}</span>
                <span className="sp" />
                <span className="v">{t("bookedN", { bookings: l.bookings, pax: l.pax })}</span>
              </div>
              <div className="ln">
                <span className="k">{t("due")}</span>
                <span className="sp" />
                <span className="v">{baht(l.dueSatang, true)}</span>
              </div>
              <div className="ln">
                <span className="k">{t("awaiting")}</span>
                <span className="sp" />
                <span className="v">{baht(l.awaitingSatang, true)}</span>
              </div>
              {l.discountGivenSatang > 0 ? (
                <div className="ln">
                  <span className="k">{t("discount")}</span>
                  <span className="sp" />
                  <span className="v">{baht(l.discountGivenSatang, true)}</span>
                </div>
              ) : null}
              <span className="mu2">{t("notPaidYet")}</span>
              {rows.length ? (
                <details>
                  <summary className="lnk" style={{ minHeight: 36, display: "inline-flex", alignItems: "center" }}>
                    {t("rows", { n: rows.length })}
                  </summary>
                  <div>
                    {rows.map((x) => (
                      <div className="rowl" key={x.bookingId}>
                        <span>
                          <b className="mono">{x.code}</b> · {dateShort(x.travelDate, locale)}
                          <small style={{ display: "block" }}>
                            {t("rowSub", { pax: x.pax, status: rowStatus(t, x.status) })}
                            {x.bucket === "DUE" ? ` · ${t("bucketDue")}` : x.bucket === "AWAITING" ? ` · ${t("bucketAwaiting")}` : ""}
                          </small>
                        </span>
                        <span className="v">
                          {baht(x.saleSatang, true)}
                          <small style={{ display: "block" }}>{t("rowComm", { amount: baht(x.effectiveCommissionSatang, true) })}</small>
                        </span>
                      </div>
                    ))}
                  </div>
                </details>
              ) : (
                <span className="mu2">{t("noRows")}</span>
              )}
            </section>
          );
        })
      )}
      <Note>{t("getLink")}</Note>
    </>
  );
}

function rowStatus(t: ReturnType<typeof useTranslations>, s: string): string {
  switch (s) {
    case "CONFIRMED":
      return t("st.CONFIRMED");
    case "PAID":
      return t("st.PAID");
    case "PART_PAID":
      return t("st.PART_PAID");
    case "HOLD":
      return t("st.HOLD");
    case "TRAVELLED":
      return t("st.TRAVELLED");
    case "NO_SHOW":
      return t("st.NO_SHOW");
    case "CANCELLED":
      return t("st.CANCELLED");
    default:
      return t("st.OTHER");
  }
}
