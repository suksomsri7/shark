// ก · สรุปของฉัน (RUN TRIPS A2.1 รอบ b · ภาพ 04 ก) — server component (ไม่ async) · ตัวเลขทุกตัวมาจาก portalHome (จอไม่คำนวณเงิน)
// A2.2b: แถวเดินทางเร็ว ๆ นี้เป็นลิงก์ไปรายละเอียดการจอง (H1) · การ์ดแจ้งเตือนวาดโดยหน้า (portal-alerts)
// A2.3 b2: ปุ่ม "จ่ายยอดค้าง" เปิดแล้ว (→ /statements/pay) + "ใบแจ้งยอด · ค้าง N ใบ" (05ค-4) · ไม่มีใบค้าง ⇒ ลิงก์ใบที่ผ่านมา
// A2.3 b1 (Q-1 · Q-16): ป้อนจาก portalDesk แล้ว — คอมฯ = หักแล้ว · เดินทางแล้ว · รอเดินทาง (สามค่าแยก) + ลิงก์ "ที่จะได้รับ" · หลอดวงเงินใช้ usedBp ของบริการ · การ์ดโควตาจากหน้า
// ยอดขาย · คอมฯ สองบรรทัด (หักแล้วในยอดส่งร้าน / ร้านจะจ่ายผ่านลิงก์ — ไม่รวมกัน) · ยอดต้องส่งร้าน + วงเงิน (แถบใช้ <meter> ให้เบราว์เซอร์คิดสัดส่วน) · ต้องทำ · เดินทางเร็ว ๆ นี้
import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { addDays, baht, dateShort, dayMonth, hasMoney } from "@/components/agent/portal-format";
import { tripLine, type TripText } from "@/components/agent/portal-format";
import { PortalTodo, type TodoItem } from "./portal-todo";

export type HomeMoney = {
  method: string;
  creditLimitSatang?: number | null;
  creditLeftSatang: number | null;
  balanceSatang?: number | null;
  overdue?: boolean;
  dueDate?: string | null;
  statementOutstandingSatang?: number | null;
  statementComplete?: boolean | null;
  /** A2.3 b1: สัดส่วนวงเงินที่ใช้ (basis point จากบริการ · หลอด max 10,000) */
  usedBp?: number | null;
  /** A2.3 b1: การจอง PAY_NOW ที่รอร้านรับยอดส่ง */
  payNowPending?: { count: number; remitSatang: number } | null;
  /** A2.3 b1: บัญชีเครดิตที่ไม่มีใบแจ้งยอดค้าง (desk.statement = null) ⇒ ป้าย "ยอดในสมุด" */
  noStatement?: boolean;
  /** A2.3 b2 (a-r2 statementState UNAVAILABLE): อ่านใบไม่ได้ ⇒ ไม่บอกว่า "ไม่มีใบ" และไม่แสดงยอดสมุดแทนยอดใบ */
  statementUnavailable?: boolean;
  /** A2.3 b2: จำนวนใบค้าง (desk.statement.openCount) สำหรับลิงก์ "ใบแจ้งยอด · ค้าง N ใบ" */
  openCount?: number | null;
};
export type HomeData = {
  /** toYmd = วันแรกหลังช่วง (ไม่รวม) ตามบริการ ⇒ จอแสดงวันก่อนหน้า */
  period: { kind: "MONTH" | "YEAR"; fromYmd: string; toYmd: string };
  sales: { bookings: number; pax: number; saleSatang: number };
  commission: { nettedSatang: number; linkSatang: number; travelledSatang: number; awaitingSatang?: number };
  money: HomeMoney | null;
  todo: TodoItem[] | null;
  upcoming: { code: string; travelDate: string; pax: number; status: string; title: TripText | null; localDate: string | null; startTime: string | null }[] | null;
};

const STATUS_CHIP: Record<string, string> = { CONFIRMED: "ink", PAID: "ink", PART_PAID: "ink", HOLD: "", TRAVELLED: "mu", NO_SHOW: "dg" };

export function PortalHome(p: { shop: string; shopName: string; role: string; data: HomeData; alerts?: ReactNode; quota?: ReactNode; dev?: boolean }) {
  const t = useTranslations("agent.portal.home");
  const locale = useLocale();
  const d = p.data;
  const m = d.money;
  const sales = p.role === "SALES";
  const periodHref = (k: "MONTH" | "YEAR") => (k === "MONTH" ? `/agent/${p.shop}` : `/agent/${p.shop}?period=YEAR`);
  const owe = m && hasMoney(m.statementOutstandingSatang) && m.dueDate ? m.statementOutstandingSatang : m?.statementUnavailable ? null : m?.balanceSatang;
  const stBase = `/agent/${p.shop}/statements`;
  return (
    <>
      <div className="r">
        <span className="t" style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block", fontSize: 15 }}>{t("shopOf", { shop: p.shopName })}</b>
          <small className="mu2">{t("range", { from: dayMonth(d.period.fromYmd, locale), to: dayMonth(addDays(d.period.toYmd, -1), locale) })}</small>
        </span>
        <span className="seg" role="group" aria-label={t("periodLabel")}>
          <Link href={periodHref("MONTH")} aria-current={d.period.kind === "MONTH" ? "page" : undefined}>
            {t("month")}
          </Link>
          <Link href={periodHref("YEAR")} aria-current={d.period.kind === "YEAR" ? "page" : undefined}>
            {t("year")}
          </Link>
        </span>
      </div>

      {p.alerts}

      <div className="k2">
        <div className="kc">
          <span>
            {t("sales")} <i className="tg">{t("inclLinks")}</i>
          </span>
          <b>{baht(d.sales.saleSatang)}</b>
          <small>{t("salesSub", { bookings: d.sales.bookings, pax: d.sales.pax })}</small>
        </div>
        <div className="kc">
          <span>{t("comm")}</span>
          <div className="kl">
            <span>{t("commNetted")}</span>
            <b>{baht(d.commission.nettedSatang)}</b>
          </div>
          <div className="kl">
            <span>{t("commTravelledL")}</span>
            <b>{baht(d.commission.travelledSatang)}</b>
          </div>
          {hasMoney(d.commission.awaitingSatang) ? (
            <div className="kl">
              <span>{t("commAwaiting")}</span>
              <b>{baht(d.commission.awaitingSatang)}</b>
            </div>
          ) : null}
          <small>{t("commLink", { amount: baht(d.commission.linkSatang) })}</small>
        </div>
      </div>
      {sales ? <p className="mu2">{t("mineOnly")}</p> : null}

      {m ? (
        <section className="mcd" style={{ gap: 8 }} aria-label={t("moneyLabel")}>
          {m.method === "PAY_NOW" ? (
            <>
              <div className="fl">{t("payNow")}</div>
              {m.payNowPending && m.payNowPending.count > 0 ? (
                <div className="r">
                  <span>{t("payNowRow", { n: m.payNowPending.count })}</span>
                  <span className="sp" />
                  <b className="big">{baht(m.payNowPending.remitSatang)}</b>
                </div>
              ) : null}
              <span className="mu2">{t("payNowSub")}</span>
            </>
          ) : m.method === "WALLET" ? (
            <>
              <div className="r">
                <span className="hi">{t("wallet")}</span>
                <span className="sp" />
                <b className="big">{baht(m.creditLeftSatang)}</b>
              </div>
              <span className={hasMoney(m.creditLeftSatang) && m.creditLeftSatang < 0 ? "mu2 dg" : "mu2"}>{hasMoney(m.creditLeftSatang) && m.creditLeftSatang < 0 ? t("walletNeg") : t("walletSub")}</span>
            </>
          ) : sales || !hasMoney(m.creditLimitSatang) ? (
            <div className="r">
              <span className="hi">{t("left")}</span>
              <span className="sp" />
              <b className="big">{baht(m.creditLeftSatang)}</b>
            </div>
          ) : (
            <>
              <div className="r" style={{ flexWrap: "wrap" }}>
                <span>{m.dueDate ? t("oweDue", { date: dayMonth(m.dueDate, locale) }) : m.noStatement ? t("ledgerNoSt") : t("owe")}</span>
                {m.overdue ? <span className="tagdg">{t("overdue")}</span> : null}
                <span className="sp" />
                <b className="big">{baht(owe)}</b>
              </div>
              {typeof m.usedBp === "number" ? (
                <meter className="pbar" min={0} max={10_000} value={m.usedBp} aria-label={t("used", { used: baht(m.balanceSatang), limit: baht(m.creditLimitSatang) })} />
              ) : hasMoney(m.balanceSatang) && hasMoney(m.creditLimitSatang) ? (
                <meter className="pbar" min={0} max={Math.max(1, m.creditLimitSatang)} value={Math.max(0, m.balanceSatang)} aria-label={t("used", { used: baht(m.balanceSatang), limit: baht(m.creditLimitSatang) })} />
              ) : null}
              <div className="r mu2" style={{ flexWrap: "wrap" }}>
                <span>{t("used", { used: baht(m.balanceSatang), limit: baht(m.creditLimitSatang) })}</span>
                <span className="sp" />
                <span>{t("leftShort", { amount: baht(m.creditLeftSatang) })}</span>
              </div>
              {m.statementComplete === false ? <span className="mu2 dg">{t("partial")}</span> : null}
              {m.statementUnavailable ? <span className="mu2 dg">{t("stUnavailable")}</span> : null}
              {typeof m.openCount === "number" && m.openCount > 0 ? (
                <>
                  <a className="inbtn" href={`${stBase}/pay`}>
                    {t("pay")}
                  </a>
                  {typeof m.openCount === "number" ? (
                    <Link className="lnk c" href={stBase}>
                      {t("statementsLink", { n: m.openCount })}
                    </Link>
                  ) : null}
                </>
              ) : (
                <Link className="lnk c" href={stBase}>
                  {t("pastStatements")}
                </Link>
              )}
            </>
          )}
        </section>
      ) : (
        <Note>{t("moneyNone")}</Note>
      )}

      {d.todo === null ? (
        <Note>{t("acctOnly")}</Note>
      ) : (
        <section className="mcd" style={{ gap: 0 }} aria-labelledby="todo-h">
          <div className="fl" id="todo-h" style={{ marginBottom: 4 }}>
            {t("todo")}
          </div>
          {d.todo.length ? <PortalTodo shop={p.shop} items={d.todo} /> : <p className="mu2" style={{ padding: "6px 0" }}>{t("todoNone")}</p>}
        </section>
      )}

      {d.upcoming === null ? null : (
        <section className="mcd" style={{ gap: 0 }} aria-labelledby="up-h">
          <div className="fl" id="up-h" style={{ marginBottom: 4 }}>
            {t("upcoming")}
          </div>
          {d.upcoming.length ? (
            d.upcoming.map((u) => (
              <Link className="todo" key={u.code} href={`/agent/${p.shop}/bookings/${encodeURIComponent(u.code)}`}>
                <span className="tx">
                  <b>
                    {dateShort(u.localDate ?? u.travelDate, locale)}
                    {u.startTime ? ` ${u.startTime}` : ""}
                  </b>{" "}
                  {u.title ? tripLine({ title: u.title, localDate: null, startTime: null }, locale) : null}
                  <small>{t("upcomingRow", { code: u.code, pax: u.pax })}</small>
                </span>
                <span className={`chip ${STATUS_CHIP[u.status] ?? ""}`}>{statusLabel(t, u.status)}</span>
                <span className="ar" aria-hidden="true">
                  ›
                </span>
              </Link>
            ))
          ) : (
            <p className="mu2" style={{ padding: "6px 0" }}>
              {t("upcomingNone")}
            </p>
          )}
        </section>
      )}

      {p.quota}

      <Link className="mcd" href={`/agent/${p.shop}/links`} style={{ flexDirection: "row", alignItems: "center", minHeight: 56 }}>
        <span className="tx" style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block" }}>{t("links")}</b>
          <small className="mu2">{t("linksSub")}</small>
        </span>
        <span className="ar" aria-hidden="true">
          ›
        </span>
      </Link>
      {/* TRIPS A2.4a ▸ คลังสื่อการขาย ◂ */}
      <Link className="mcd" href={`/agent/${p.shop}/media`} style={{ flexDirection: "row", alignItems: "center", minHeight: 56 }}>
        <span className="tx" style={{ flex: 1, minWidth: 0 }}>
          <b style={{ display: "block" }}>{t("media")}</b>
          <small className="mu2">{t("mediaSub")}</small>
        </span>
        <span className="ar" aria-hidden="true">
          ›
        </span>
      </Link>
      {/* TRIPS A2.4 b-จอ ▸ นักพัฒนา (API) — เฉพาะ OWNER/ADMIN + สวิตช์ร้านเปิด (หน้าแรกตัดสินจาก portalApiKeys) ◂ */}
      {p.dev ? (
        <Link className="mcd" href={`/agent/${p.shop}/developers`} style={{ flexDirection: "row", alignItems: "center", minHeight: 56 }} data-testid="agent-dev-entry">
          <span className="tx" style={{ flex: 1, minWidth: 0 }}>
            <b style={{ display: "block" }}>{t("dev")}</b>
            <small className="mu2">{t("devSub")}</small>
          </span>
          <span className="ar" aria-hidden="true">
            ›
          </span>
        </Link>
      ) : null}
    </>
  );
}

function statusLabel(t: ReturnType<typeof useTranslations>, s: string): string {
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
    default:
      return t("st.OTHER");
  }
}
