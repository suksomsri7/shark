// ใบสรุปราคา "3 ตัวเลข" (RUN TRIPS A2.1 รอบ b · ภาพ 04 ค :80–:84) — แสดงผลล้วน (ใช้ได้ทั้ง server/client)
// 🔴 ทุกบรรทัดคือช่องของ Numbers จากบริการ (portalQuote / perAdult) — ไม่มีการบวกลบในจอ · เครื่องหมาย −/+ เป็นป้ายบอกทิศทางของบรรทัดเท่านั้น
import { useLocale, useTranslations } from "next-intl";
import { baht, hasMoney, pctOfBp } from "@/components/agent/portal-format";
import type { PortalNumbers } from "../actions";

export function PriceBox(p: { n: PortalNumbers; perAdult?: boolean; money?: boolean }) {
  const t = useTranslations("agent.portal.price");
  const locale = useLocale();
  const n = p.n;
  const commLabel =
    n.mode === "COMMISSION_PCT" && n.rateBp !== null ? t("commPct", { pct: pctOfBp(n.rateBp, locale) }) : n.mode === "COMMISSION_FIXED" && hasMoney(n.fixedSatang) ? t("commFixed", { amount: baht(n.fixedSatang) }) : t("comm");
  return (
    <section className="mcd" style={{ gap: 4 }} aria-label={t("label")}>
      {p.perAdult ? <span className="mu2" style={{ marginBottom: 2 }}>{t("perAdult")}</span> : null}
      <div className="ln">
        <span className="k">{t("collect")}</span>
        <span className="sp" />
        <span className="v">{baht(n.collectFromCustomerSatang, true)}</span>
      </div>
      <div className="ln">
        <span className="k">{commLabel}</span>
        <span className="sp" />
        <span className="v">− {baht(n.commissionSatang, true)}</span>
      </div>
      {n.commissionVatSatang > 0 ? (
        <div className="ln">
          <span className="k">{t("commVat")}</span>
          <span className="sp" />
          <span className="v">− {baht(n.commissionVatSatang, true)}</span>
        </div>
      ) : null}
      {n.whtSatang > 0 ? (
        <div className="ln">
          <span className="k">{n.whtGrossUp ? t("whtUp") : t("wht")}</span>
          <span className="sp" />
          <span className="v">
            {n.whtGrossUp ? "+ " : ""}
            {baht(n.whtSatang, true)}
          </span>
        </div>
      ) : null}
      <div className="ln tt">
        <span className="k">{t("remit")}</span>
        <span className="sp" />
        <span className="v">{baht(n.remitToShopSatang, true)}</span>
      </div>
      <div className="ln me">
        <span className="k">{t("earn")}</span>
        <span className="sp" />
        <span className="v">{baht(n.agentEarnsSatang, true)}</span>
      </div>
      <span className="mu2">
        {[
          n.passThroughSatang > 0 ? t("passThrough", { amount: baht(n.passThroughSatang, true) }) : "",
          n.whtSatang > 0 ? (n.whtRemitter === "SHOP" ? t("certShop") : t("certCheck")) : "",
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {p.money ? <MoneyLine n={n} /> : null}
    </section>
  );
}

/** วงเงินก่อนยืนยัน (ใบ §2 :84): CREDIT/WALLET ⇒ เหลือ → หลังจอง · PAY_NOW ⇒ ร้านรอรับยอดส่ง · เลยกำหนด ⇒ ป้ายแดง (ปุ่มยังกดได้ — บริการตัดสิน) */
function MoneyLine({ n }: { n: PortalNumbers }) {
  const t = useTranslations("agent.portal.price");
  const after = n.creditLeftAfterSatang;
  return (
    <div className="stack" style={{ gap: 4, borderTop: "1px solid var(--ag-line)", paddingTop: 8, marginTop: 4 }}>
      {n.overdue ? <span className="tagdg" style={{ alignSelf: "flex-start" }}>{t("overdue")}</span> : null}
      {n.payMethod === "PAY_NOW" ? (
        <span className="mu2">{t("payNow", { amount: baht(n.remitToShopSatang, true) })}</span>
      ) : hasMoney(n.creditLeftSatang) ? (
        <>
          <div className="ln">
            <span className="k">{n.payMethod === "WALLET" ? t("walletLeft") : t("creditLeft")}</span>
            <span className="sp" />
            <span className="v">{baht(n.creditLeftSatang, true)}</span>
          </div>
          <div className="ln">
            <span className="k">{t("after")}</span>
            <span className="sp" />
            <span className="v" style={hasMoney(after) && after < 0 ? { color: "var(--ag-dg)" } : undefined}>
              {baht(after, true)}
            </span>
          </div>
          {hasMoney(after) && after < 0 ? <span className="mu2 dg">{n.payMethod === "WALLET" ? t("walletShort") : t("creditOver")}</span> : null}
        </>
      ) : (
        <span className="mu2">{t("moneyUnknown")}</span>
      )}
    </div>
  );
}
