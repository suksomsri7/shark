// ก · หน้าสรุปจอใหญ่ ≥ 1024 (RUN TRIPS A2.3 รอบ b1 · ภาพ 05ก-1…9 · 05ง) — server component (ไม่ async)
// 🔴 ตัวเลขทุกตัวมาจาก portalDesk (จอจัดรูปแบบเท่านั้น · ไม่บวก/ลบ/คูณ/หารเงิน) · SALES: ช่องเงินระดับบัญชี = null ⇒ ไม่มีการ์ดยอดต้องส่ง/ใบแจ้งยอด (ไม่เดา ไม่แสดง 0)
// โครง: หัวหน้า (ช่วง เดือน/ปี · + จองใหม่) · KPI 4 (SALES 3) · สองคอลัมน์ ≥ 1200 (ตาราง | ข้าง: แจ้งเตือน · ต้องทำ · ใบแจ้งยอด · คอมฯ ลิงก์ · โควตา)
// ใบแจ้งยอด/จ่าย (/statements · /statements/[code] · /statements/pay) เปิดแล้วในรอบ b2 · statementState (a-r2) แยก "ไม่มีใบค้าง" (NONE) กับ "อ่านใบไม่ได้" (UNAVAILABLE)
import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { addDays, baht, dateShort, dayMonth, hasMoney, ymdOfIso, type TripText } from "@/components/agent/portal-format";
import { tripTitle, whenOf } from "./portal-bookings";
import type { HomeData } from "./portal-home";
import { PortalTodo, type TodoItem } from "./portal-todo";
import { num2 } from "./portal-desk-table";

export type DeskMoney = {
  method: string;
  creditLeftSatang: number | null;
  creditLimitSatang: number | null;
  balanceSatang: number | null;
  overdue: boolean | null;
  usedSatang: number | null;
  usedBp: number | null;
  termDays: number | null;
  payNowPending: { count: number; remitSatang: number } | null;
};
export type DeskStatement = {
  code: string;
  openCount: number;
  lines: { salesSatang: number; cancelledSatang: number; paidDuringPeriodSatang: number; totalSatang: number };
  outstandingTotalSatang: number;
  /** a-r2 G-3: งวด/สถานะของใบที่การ์ดแสดง (อาจไม่มีในผลเก่า) */
  periodFrom?: string;
  periodTo?: string;
  status?: string;
  dueDate: string | null;
  dueInDays: number | null;
  overdue: boolean;
  complete: boolean;
};
export type DeskQuotaRow = { title: TripText; localDate: string; startTime: string | null; qty: number; taken: number; left: number; releaseAt: string | null; released: boolean };
export type DeskAlert = { kind: string; code?: string; at: string; title: string; titles?: TripText; travelDate: string };
export type DeskData = {
  tz: string;
  period: { kind: "MONTH" | "YEAR"; fromYmd: string; toYmd: string };
  sales: { bookings: number; pax: number; saleSatang: number };
  commission: { nettedSatang: number; travelledSatang: number; awaitingSatang: number; linkSatang: number };
  money: DeskMoney | null;
  statement: DeskStatement | null;
  /** a-r2: NONE = เครดิตไม่มีใบค้าง · OPEN = มีใบ · UNAVAILABLE = อ่านใบไม่ได้ (ห้ามแสดงว่าไม่มีใบค้าง) · null = SALES/ไม่ใช่เครดิต */
  statementState?: "NONE" | "OPEN" | "UNAVAILABLE" | null;
  quota: DeskQuotaRow[];
  alerts: DeskAlert[] | null;
  todo: TodoItem[] | null;
  upcoming: HomeData["upcoming"];
  head: { agentName: string; shopName: string };
  /** A2.4 c: สวิตช์คีย์ API / webhook ของบัญชี (null = ไม่ใช่ OWNER/ADMIN) */
  dev: { api: boolean; webhook: boolean } | null;
};

/** ข้อมูลโครงมือถือเดิม (PortalHome A2.1) จากผล portalDesk ชุดเดียว (Q-1) — ย้ายช่อง ไม่คำนวณ */
export function homeDataOfDesk(d: DeskData, role: string): HomeData {
  const m = d.money;
  const st = d.statement;
  return {
    period: d.period,
    sales: d.sales,
    commission: { nettedSatang: d.commission.nettedSatang, linkSatang: d.commission.linkSatang, travelledSatang: d.commission.travelledSatang, awaitingSatang: d.commission.awaitingSatang },
    money: !m
      ? null
      : role === "SALES"
        ? { method: m.method, creditLeftSatang: m.creditLeftSatang }
        : {
            method: m.method,
            creditLimitSatang: m.creditLimitSatang,
            creditLeftSatang: m.creditLeftSatang,
            balanceSatang: m.balanceSatang,
            overdue: m.overdue ?? false,
            dueDate: st ? st.dueDate : null,
            statementOutstandingSatang: st ? st.outstandingTotalSatang : null,
            statementComplete: st ? st.complete : null,
            usedBp: m.usedBp,
            payNowPending: m.payNowPending,
            noStatement: m.method === "CREDIT" && !st && d.statementState !== "UNAVAILABLE",
            statementUnavailable: m.method === "CREDIT" && !st && d.statementState === "UNAVAILABLE",
            openCount: st ? st.openCount : null,
          },
    todo: d.todo,
    upcoming: d.upcoming,
  };
}

const loc = (locale: string) => (locale === "en" ? "en-GB" : "th-TH");
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
/** "11 ธ.ค. 2569" / "11 Dec 2026" */
export function dateY(ymd: string, locale: string): string {
  return new Intl.DateTimeFormat(loc(locale), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(utc(ymd));
}
const monthTitle = (ymd: string, locale: string) => new Intl.DateTimeFormat(loc(locale), { month: "long", year: "numeric", timeZone: "UTC" }).format(utc(ymd));
const yearOf = (ymd: string, locale: string) =>
  new Intl.DateTimeFormat(loc(locale), { year: "numeric", timeZone: "UTC" }).formatToParts(utc(ymd)).find((x) => x.type === "year")?.value ?? ymd.slice(0, 4);

const ALERT_KINDS = new Set(["DEPARTURE_CANCELLED", "BOOKING_CANCELLED_BY_SHOP", "HOLD_EXPIRING", "NAMES_MISSING", "REQUEST_DECIDED"]);
const ALERT_ICON: Record<string, { ic: string; cls: string }> = {
  DEPARTURE_CANCELLED: { ic: "!", cls: "dg" },
  BOOKING_CANCELLED_BY_SHOP: { ic: "!", cls: "dg" },
  HOLD_EXPIRING: { ic: "◷", cls: "dg" },
  NAMES_MISSING: { ic: "!", cls: "" },
  REQUEST_DECIDED: { ic: "✓", cls: "acc" },
};
const ALERTS_ON_DESK = 3;

export function PortalDesk(p: { shop: string; role: string; d: DeskData; table: ReactNode; dev?: boolean }) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const d = p.d;
  const sales = p.role === "SALES";
  const acct = p.role === "ACCOUNTING";
  const lastDay = addDays(d.period.toYmd, -1);
  const periodHref = (k: "MONTH" | "YEAR") => (k === "MONTH" ? `/agent/${p.shop}` : `/agent/${p.shop}?period=YEAR`);
  return (
    <>
      <div className="dh">
        <span className="t dkt">
          <h1>{d.period.kind === "YEAR" ? t("desk.titleYear", { year: yearOf(d.period.fromYmd, locale) }) : monthTitle(d.period.fromYmd, locale)}</h1>
          <small>{t("desk.sub", { from: dayMonth(d.period.fromYmd, locale), to: dateY(lastDay, locale), shop: d.head.shopName })}</small>
        </span>
        <span className="seg" role="group" aria-label={t("home.periodLabel")}>
          <Link href={periodHref("MONTH")} aria-current={d.period.kind === "MONTH" ? "page" : undefined}>
            {t("home.month")}
          </Link>
          <Link href={periodHref("YEAR")} aria-current={d.period.kind === "YEAR" ? "page" : undefined}>
            {t("home.year")}
          </Link>
        </span>
        {acct ? null : (
          <Link className="inbtn" href={`/agent/${p.shop}/book`}>
            {t("desk.newBooking")}
          </Link>
        )}
      </div>

      <div className={sales ? "dk4 k3" : "dk4"}>
        <div className="kc">
          <span>
            {t("desk.sales")} <i className="tg">{t("desk.inclLinks")}</i>
          </span>
          <b>{baht(d.sales.saleSatang)}</b>
          <small>{t("desk.salesSub", { bookings: d.sales.bookings, pax: d.sales.pax })}</small>
          {sales ? <small>{t("desk.mineOnly")}</small> : null}
        </div>
        <div className="kc">
          <span>{t("desk.comm")}</span>
          <b>{baht(d.commission.nettedSatang)}</b>
          <small>{t("desk.commNetted")}</small>
          <div className="kl">
            <span>{t("desk.commTravelled")}</span>
            <b>{baht(d.commission.travelledSatang)}</b>
          </div>
          <div className="kl">
            <span>{t("desk.commAwaiting")}</span>
            <b>{baht(d.commission.awaitingSatang)}</b>
          </div>
        </div>
        {sales ? <SalesCredit m={d.money} /> : <OweCard shop={p.shop} m={d.money} st={d.statement} state={d.statementState ?? null} />}
        {sales ? null : <CreditCard m={d.money} />}
      </div>

      <div className="dcols">
        <div className="dmain">{p.table}</div>
        <div className="dside">
          {d.alerts && d.alerts.length ? <DeskAlerts shop={p.shop} items={d.alerts} tz={d.tz} /> : null}
          {d.todo === null ? null : (
            <section className="mcd" style={{ gap: 8 }} id="todo" aria-labelledby="dtodo-h">
              <div className="cdh">
                <h2 id="dtodo-h">{t("home.todo")}</h2>
              </div>
              {d.todo.length ? <PortalTodo shop={p.shop} items={d.todo} /> : <p className="mu2">{t("home.todoNone")}</p>}
            </section>
          )}
          {!sales && d.statement ? <StatementCard shop={p.shop} st={d.statement} locale={locale} /> : null}
          {!sales && d.money?.overdue ? (
            <div className="sbar dg" role="note">
              <span className="ic" aria-hidden="true">
                !
              </span>
              <span>
                <b>{t("desk.overdueTitle")}</b> {t("desk.overdueBar")}
              </span>
            </div>
          ) : null}
          <section className="mcd" style={{ gap: 4 }}>
            <div className="cdh">
              <h2>{t("desk.link")}</h2>
            </div>
            <span className="bigv">{baht(d.commission.linkSatang)}</span>
            <span className="mu2">{t("desk.linkSub")}</span>
            {sales ? <span className="mu2">{t("desk.linkMine")}</span> : null}
            <Link className="lnk" href={`/agent/${p.shop}/links`} style={{ marginTop: 4 }}>
              {t("desk.linkGo")}
            </Link>
            {/* TRIPS A2.4a ▸ คลังสื่อการขาย ◂ */}
            <Link className="lnk" href={`/agent/${p.shop}/media`}>
              {t("desk.mediaGo")}
            </Link>
            {/* TRIPS A2.4 b-จอ ▸ นักพัฒนา — เฉพาะ OWNER/ADMIN + สวิตช์ API หรือ webhook เปิด ◂ */}
            {p.dev ? (
              <Link className="lnk" href={`/agent/${p.shop}/developers`} data-testid="agent-dev-entry">
                {t("desk.devGo")}
              </Link>
            ) : null}
          </section>
          <DeskQuota shop={p.shop} rows={d.quota} tz={d.tz} />
        </div>
      </div>
    </>
  );
}

/** ปุ่ม/ลิงก์ไปใบแจ้งยอดและแผงจ่าย (เปิดในรอบ b2) — จ่าย ⇒ /statements/pay · ใบ ⇒ /statements/[code] · รายการ/ใบที่ผ่านมา ⇒ /statements */
function StPay(p: { shop: string; kind: "pay" | "list" | "view" | "past"; cls: string; code?: string }) {
  const t = useTranslations("agent.portal.desk");
  const label = p.kind === "pay" ? t("pay") : p.kind === "list" ? t("statements") : p.kind === "view" ? t("viewStatement") : t("pastStatements");
  const base = `/agent/${p.shop}/statements`;
  const href = p.kind === "pay" ? `${base}/pay` : p.kind === "view" && p.code ? `${base}/${encodeURIComponent(p.code)}` : base;
  // รอบแก้ m2: แผงจ่ายเข้าด้วย <a> (โหลดเต็มหน้า · ไม่ใช้ผลแคชของเราเตอร์ตอนย้อนกลับ) · หน้าใบใช้ Link ตามเดิม
  if (p.kind === "pay")
    return (
      <a className={p.cls} href={href}>
        {label}
      </a>
    );
  return (
    <Link className={p.cls} href={href}>
      {label}
    </Link>
  );
}

function OweCard(p: { shop: string; m: DeskMoney | null; st: DeskStatement | null; state: DeskData["statementState"] }) {
  const t = useTranslations("agent.portal.desk");
  const locale = useLocale();
  const m = p.m;
  if (!m)
    return (
      <div className="kc">
        <span>{t("owe")}</span>
        <b>—</b>
        <small>{t("moneyNone")}</small>
      </div>
    );
  if (m.method === "PAY_NOW") {
    const pn = m.payNowPending;
    return (
      <div className="kc">
        <span>{t("payNowWait")}</span>
        <b>{baht(pn?.remitSatang)}</b>
        {pn ? <small>{t("payNowSub", { n: pn.count })}</small> : null}
        <div className="kf">
          <Link className="lnk" href={`/agent/${p.shop}?s=HOLD#tbl`}>
            {t("payNowSeeHeld")}
          </Link>
        </div>
      </div>
    );
  }
  if (m.method === "WALLET")
    return (
      <div className="kc">
        <span>{t("walletDue")}</span>
        <b>{baht(m.payNowPending?.remitSatang)}</b>
        <small>{t("walletDueSub")}</small>
      </div>
    );
  const st = p.st;
  if (!st && p.state === "UNAVAILABLE")
    return (
      <div className="kc">
        <span>{t("owe")}</span>
        <b>—</b>
        <small className="dg">{t("stUnavailable")}</small>
        <div className="kf">
          <StPay shop={p.shop} kind="list" cls="lnk" />
        </div>
      </div>
    );
  if (!st)
    return (
      <div className="kc">
        <span>{t("owe")}</span>
        <b>—</b>
        <small>{t("noStatement")}</small>
        {hasMoney(m.balanceSatang) ? <small>{t("ledgerUnbilled", { amount: baht(m.balanceSatang) })}</small> : null}
        <div className="kf">
          <StPay shop={p.shop} kind="past" cls="lnk" />
        </div>
      </div>
    );
  return (
    <div className="kc">
      <span>{t("owe")}</span>
      <b>{baht(st.outstandingTotalSatang)}</b>
      {st.dueDate ? <DueLine date={st.dueDate} n={st.dueInDays} overdue={st.overdue} locale={locale} /> : null}
      <small>{t("openCount", { n: st.openCount })}</small>
      {st.complete === false ? <small className="dg">{t("incomplete")}</small> : null}
      <div className="kf">
        <StPay shop={p.shop} kind="pay" cls="btn sm" />
        <StPay shop={p.shop} kind="list" cls="lnk" />
      </div>
    </div>
  );
}

function DueLine(p: { date: string; n: number | null; overdue: boolean; locale: string }) {
  const t = useTranslations("agent.portal.desk");
  const date = dayMonth(p.date, p.locale);
  const n = p.n;
  const text = n === null ? t("stDue", { date }) : n > 0 ? t("dueIn", { date, n }) : n === 0 ? t("dueToday", { date }) : t("duePast", { date, n: Math.abs(n) });
  if (!p.overdue) return <small>{text}</small>;
  return (
    <small className="dg">
      <b className="tagdg" style={{ fontSize: 11 }}>
        {t("overdue")}
      </b>{" "}
      {text}
    </small>
  );
}

function CreditCard(p: { m: DeskMoney | null }) {
  const t = useTranslations("agent.portal.desk");
  const m = p.m;
  if (!m) return null;
  if (m.method === "PAY_NOW")
    return (
      <div className="kc">
        <span>{t("method")}</span>
        <b style={{ fontSize: 17 }}>{t("payFirst")}</b>
        <small>{t("payFirstSub")}</small>
      </div>
    );
  if (m.method === "WALLET")
    return (
      <div className="kc">
        <span>{t("wallet")}</span>
        <b className={hasMoney(m.creditLeftSatang) && m.creditLeftSatang < 0 ? "dg" : undefined}>{baht(m.creditLeftSatang)}</b>
        <small>{t("walletSub")}</small>
      </div>
    );
  return (
    <div className="kc">
      <span>{t("credit")}</span>
      <b>{baht(m.creditLeftSatang)}</b>
      {typeof m.usedBp === "number" ? <meter className="pbar" min={0} max={10_000} value={m.usedBp} aria-label={t("used", { used: baht(m.usedSatang), limit: baht(m.creditLimitSatang) })} /> : null}
      {hasMoney(m.usedSatang) && hasMoney(m.creditLimitSatang) ? <small>{t("used", { used: baht(m.usedSatang), limit: baht(m.creditLimitSatang) })}</small> : null}
      {typeof m.termDays === "number" ? <small>{t("term", { n: m.termDays })}</small> : null}
    </div>
  );
}

/** SALES (Q-4): การ์ดที่ 3 = "จองต่อได้อีก" (money.creditLeftSatang ของบัญชี) — ไม่มีการ์ดยอดต้องส่ง/ใบแจ้งยอด */
function SalesCredit(p: { m: DeskMoney | null }) {
  const t = useTranslations("agent.portal.desk");
  const m = p.m;
  if (m && m.method === "PAY_NOW")
    return (
      <div className="kc">
        <span>{t("method")}</span>
        <b style={{ fontSize: 17 }}>{t("payFirst")}</b>
        <small>{t("payFirstSub")}</small>
      </div>
    );
  return (
    <div className="kc">
      <span>{m && m.method === "WALLET" ? t("wallet") : t("canBook")}</span>
      <b>{baht(m?.creditLeftSatang)}</b>
      <small>{m && m.method === "WALLET" ? t("walletSub") : t("canBookSub")}</small>
    </div>
  );
}

function StatementCard(p: { shop: string; st: DeskStatement; locale: string }) {
  const t = useTranslations("agent.portal.desk");
  const st = p.st;
  const L = st.lines;
  return (
    <section className="mcd" style={{ gap: 6 }} aria-labelledby="dst-h">
      <div className="cdh">
        <h2 id="dst-h">
          {t("stCard")}
          <small style={{ display: "block" }}>{st.openCount > 1 ? t("stCardSubN", { n: st.openCount }) : t("stCardSub1")}</small>
        </h2>
        {st.overdue ? <span className="chip dg">{t("overdue")}</span> : st.dueDate ? <span className="chip ink">{t("stDue", { date: dayMonth(st.dueDate, p.locale) })}</span> : null}
      </div>
      <div className="ln">
        <span className="k mono" style={{ fontWeight: 700, color: "var(--ag-ink)" }}>
          {st.code}
        </span>
        <span className="sp" style={{ border: 0 }} />
        {st.dueDate ? <span className="v mu2">{t("stDue", { date: dateY(st.dueDate, p.locale) })}</span> : null}
      </div>
      {st.periodFrom && st.periodTo ? <span className="mu2">{t("stPeriod", { from: dayMonth(st.periodFrom, p.locale), to: dateY(st.periodTo, p.locale) })}</span> : null}
      <StLine k={t("stSales")} v={L.salesSatang} />
      <StLine k={t("stCancelled")} v={L.cancelledSatang} />
      <StLine k={t("stPaid")} v={L.paidDuringPeriodSatang} />
      <StLine k={t("stTotal")} v={L.totalSatang} />
      <span className="mu2">{t("stMoreLines")}</span>
      <div className="ln tt">
        <span className="k">{t("stDueAll", { n: st.openCount })}</span>
        <span className="sp" />
        <span className="v">{baht(st.outstandingTotalSatang, true)}</span>
      </div>
      {st.complete === false ? <span className="mu2 dg">{t("incomplete")}</span> : null}
      <div className="r" style={{ flexWrap: "wrap", marginTop: 4 }}>
        <StPay shop={p.shop} kind="pay" cls="btn sm" />
        <StPay shop={p.shop} kind="view" cls="btn sm" code={st.code} />
      </div>
    </section>
  );
}
function StLine(p: { k: string; v: number }) {
  return (
    <div className="ln">
      <span className="k">{p.k}</span>
      <span className="sp" />
      <span className="v">{num2(p.v)}</span>
    </div>
  );
}

/** แจ้งเตือนบนจอใหญ่ (≤ 3 แถว · แถว .dal — มือถือใช้การ์ด .al เดิม) · ไม่มีรหัส ⇒ ไปการ์ด "ต้องทำ" (#todo) */
function DeskAlerts(p: { shop: string; items: DeskAlert[]; tz: string }) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  return (
    <section className="mcd" style={{ gap: 0 }} aria-labelledby="dal-h">
      <div className="cdh" style={{ marginBottom: 2 }}>
        <h2 id="dal-h">{t("al.title")}</h2>
      </div>
      {p.items.slice(0, ALERTS_ON_DESK).map((a, i) => {
        const kind = ALERT_KINDS.has(a.kind) ? a.kind : "OTHER";
        const icon = ALERT_ICON[kind] ?? { ic: "i", cls: "" };
        const main =
          kind === "DEPARTURE_CANCELLED"
            ? t("al.k.DEPARTURE_CANCELLED", { date: dateShort(a.travelDate, locale) })
            : kind === "BOOKING_CANCELLED_BY_SHOP"
              ? t("al.k.BOOKING_CANCELLED_BY_SHOP", { code: a.code ?? "" })
              : kind === "HOLD_EXPIRING" || kind === "NAMES_MISSING"
                ? t(`al.k.${kind}`, { when: whenOf(a.at, p.tz, locale) })
                : t(`al.k.${kind}`);
        const sub = [tripTitle({ title: a.title, titles: a.titles }, locale), dateShort(a.travelDate, locale), kind === "BOOKING_CANCELLED_BY_SHOP" ? "" : (a.code ?? "")].filter(Boolean).join(" · ");
        const href = a.code ? `/agent/${p.shop}/bookings/${encodeURIComponent(a.code)}` : `/agent/${p.shop}#todo`;
        return (
          <Link key={`${a.kind}-${a.code ?? ""}-${i}`} className="dal" href={href}>
            <span className={`ic${icon.cls ? ` ${icon.cls}` : ""}`} aria-hidden="true">
              {icon.ic}
            </span>
            <span className="tx">
              <b>{main}</b>
              <small>{sub}</small>
            </span>
            <span className="ar" aria-hidden="true">
              ›
            </span>
          </Link>
        );
      })}
      {p.items.length > ALERTS_ON_DESK ? (
        <Link className="lnk" href={`/agent/${p.shop}?alerts=all`} style={{ alignSelf: "flex-start", marginTop: 6 }}>
          {t("al.all", { n: p.items.length })}
        </Link>
      ) : null}
    </section>
  );
}

/** โควตา 7 วัน (05ก-9 · ใช้ทั้งจอใหญ่และมือถือ) — "ใช้ taken / qty" มาจากบริการ · วันคืนแสดงตามเวลาร้าน · แถวไม่เป็นลิงก์ (G-9) */
export function DeskQuota(p: { shop: string; rows: DeskQuotaRow[]; tz: string }) {
  const t = useTranslations("agent.portal.desk");
  const locale = useLocale();
  return (
    <section className="mcd" style={{ gap: 0 }}>
      <div className="cdh" style={{ marginBottom: 4 }}>
        <h2>
          {t("quota")} <small>{t("quotaDays")}</small>
        </h2>
      </div>
      {p.rows.length ? (
        <>
          {p.rows.map((q, i) => {
            const rel = q.releaseAt ? dayMonth(ymdOfIso(q.releaseAt, p.tz), locale) : null;
            const sub = q.released && rel ? t("quotaReturned", { date: rel }) : q.left === 0 && rel ? t("quotaFull", { date: rel }) : rel ? t("quotaLeft", { n: q.left, date: rel }) : t("quotaNoRelease", { n: q.left });
            return (
              <div className="qr1" key={`${q.localDate}-${q.startTime ?? ""}-${i}`}>
                <span className="tx">
                  <b style={{ fontWeight: 600 }}>{locale === "en" && q.title.en ? q.title.en : q.title.th || q.title.en}</b>
                  <small>
                    {dateShort(q.localDate, locale)}
                    {q.startTime ? ` ${q.startTime}` : ""}
                  </small>
                </span>
                <span className="v">
                  <b>{t("quotaUsed", { taken: q.taken, qty: q.qty })}</b>
                  <small>{sub}</small>
                </span>
              </div>
            );
          })}
          <span className="mu2" style={{ marginTop: 6 }}>
            {t("quotaFoot")}
          </span>
        </>
      ) : (
        <>
          <p className="mu2" style={{ padding: "6px 0" }}>
            {t("quotaNone")}
          </p>
          <Link className="lnk" href={`/agent/${p.shop}/book`}>
            {t("quotaGo")}
          </Link>
        </>
      )}
    </section>
  );
}
