// ค · ใบแจ้งยอดของเอเจนซี่ (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-1 · 05ค-1b/c/d · 05ค-2 · 05ค-2b · 05ค-2c) — server component (ไม่ async)
// 🔴 ตัวเลขทุกตัว = ผล portalStatements / portalStatement (ยอดเอกสาร · คงเหลือ · เงินรับ · รายการผูกใบ) — จอจัดรูปแบบเท่านั้น ไม่บวก/ลบ/รวมยอด
//   เครื่องหมาย "−" ของบรรทัดหัก (คอมฯ · VAT คอมฯ · รับชำระระหว่างงวด) = ป้ายคงที่ต่อบรรทัด (Q-7: บริการเก็บค่าบวกของบรรทัดที่ถูกหัก) · บรรทัดอื่น/รายการผูกใบแสดงเครื่องหมายตามค่าที่ได้
//   VOID: ยอดขีดฆ่า · คงเหลือ "—" · ไม่มีปุ่มจ่าย · ไม่มีลิงก์ใบที่ออกแทน (G-5)
// วันเวลา: วันของใบ (YYYY-MM-DD ของร้าน) จัดรูปแบบตรง · เวลา ISO (เงินรับ · รายการ · ออกใบ · พิมพ์เมื่อ) แสดงตาม tz ของใบ (G-1)
import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { baht, dayMonth, timeOf, ymdOfIso } from "@/components/agent/portal-format";
import { dateY } from "./portal-desk";
import { num2 } from "./portal-desk-table";
import { stSignText } from "./portal-st-sign";

export type StRow = {
  code: string;
  periodFrom: string;
  periodTo: string;
  status: string;
  dueDate: string;
  dueInDays: number;
  overdue: boolean;
  totalSatang: number;
  outstandingSatang: number;
  issuedAt: string | null;
};
export type StDetailView = StRow & {
  tz: string;
  lines: Record<string, number>;
  receivedSatang: number;
  receipts: { amountSatang: number; receivedAt: string | null }[];
  entries: { bookingCode: string | null; kind: string; amountSatang: number; at: string }[];
  entriesMore: boolean;
  whtNote: string;
  payAccount: boolean;
  agentName: string;
};

const ST_STATUS = ["ISSUED", "PARTIAL", "PAID", "VOID"] as const;
const CHIP: Record<string, string> = { ISSUED: "ink", PARTIAL: "acc", PAID: "mu", VOID: "mu" };
const KINDS = new Set(["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP", "CANCELLATION", "PAYMENT", "WALLET_TOPUP", "ADJUSTMENT", "COMMISSION_CLAWBACK", "REFUND_TO_AGENT", "COMMISSION_EARNED", "COMMISSION_PAID", "WHT_WITHHELD"]);
/** บรรทัด 11 ช่อง (ลำดับของใบ) · ded = บรรทัดที่บริการเก็บเป็นค่าบวกแล้วหักในสูตร (ป้าย "−" คงที่ · Q-7) */
const LINES: { k: string; ded?: true; sub?: string; wht?: true }[] = [
  { k: "openingSatang", sub: "openingSub" },
  { k: "salesSatang" },
  { k: "passThroughSatang", sub: "passThroughSub" },
  { k: "commissionSatang", ded: true },
  { k: "commissionVatSatang", ded: true },
  { k: "whtSatang", wht: true },
  { k: "cancelledSatang" },
  { k: "adjustmentSatang" },
  { k: "otherSatang" },
  { k: "paidDuringPeriodSatang", ded: true },
];
/** เครื่องหมายแบบป้ายคงที่ (Q-7 · รอบแก้ M1: บรรทัดหักที่ค่าติดลบ ⇒ "+") — ดู portal-st-sign.ts */
const signed = (v: number | undefined, ded: boolean): string => stSignText(num2(v), v, ded);
export const stStatusKey = (s: string): string => ((ST_STATUS as readonly string[]).includes(s) ? s : "OTHER");
export const stOpen = (r: { status: string; outstandingSatang: number }): boolean => (r.status === "ISSUED" || r.status === "PARTIAL") && r.outstandingSatang > 0;
const isoWhen = (iso: string | null, tz: string, locale: string, withYear: boolean): string => {
  if (!iso) return "";
  const ymd = ymdOfIso(iso, tz);
  return ymd ? `${withYear ? dateY(ymd, locale) : dayMonth(ymd, locale)} ${timeOf(iso, tz)}` : "";
};

/** "ครบ 30 ธ.ค. · อีก 12 วัน" (dueInDays จากบริการ · ใบที่ปิดแล้วไม่บอกจำนวนวัน) */
function DueText(p: { r: StRow; withYear?: boolean }) {
  const t = useTranslations("agent.portal.st");
  const locale = useLocale();
  const r = p.r;
  const date = p.withYear ? dateY(r.dueDate, locale) : dayMonth(r.dueDate, locale);
  if (!stOpen(r)) return <>{t("due", { date })}</>;
  const n = r.dueInDays;
  const text = n > 0 ? t("dueIn", { date, n }) : n === 0 ? t("dueToday", { date }) : t("duePast", { date, n: Math.abs(n) });
  return r.overdue ? <span style={{ color: "var(--ag-dg)" }}>{text}</span> : <>{text}</>;
}
function StChips(p: { r: StRow }) {
  const t = useTranslations("agent.portal.st");
  const k = stStatusKey(p.r.status);
  return (
    <>
      <span className={`chip ${CHIP[k] ?? "mu"}`}>{t(`s.${k}`)}</span>
      {p.r.overdue && stOpen(p.r) ? <span className="chip dg">{t("overdue")}</span> : null}
    </>
  );
}
const periodText = (r: { periodFrom: string; periodTo: string }, locale: string, t: ReturnType<typeof useTranslations>) => t("period", { from: dayMonth(r.periodFrom, locale), to: dateY(r.periodTo, locale) });

/** 05ค-1 รายการ (ใหม่→เก่า · หน้าละ 20 · ?c=<nextCursor>) */
export function StList(p: { shop: string; items: StRow[]; nextCursor: string | null; cursor: string | null }) {
  const t = useTranslations("agent.portal.st");
  const locale = useLocale();
  return (
    <section className="tsec" style={{ gap: 12 }} aria-label={t("title")}>
      <div className="note acc">
        <span className="ic" aria-hidden="true">
          i
        </span>
        <span>{t("allocNote")}</span>
      </div>
      <div className="xtw">
        <table className="xt stx">
          <thead>
            <tr>
              <th>{t("col.code")}</th>
              <th>{t("col.period")}</th>
              <th className="n">{t("col.total")}</th>
              <th className="n">{t("col.out")}</th>
              <th>{t("col.status")}</th>
              <th>
                <span className="sr">{t("col.open")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {p.items.map((r) => {
              const href = `/agent/${p.shop}/statements/${encodeURIComponent(r.code)}`;
              const voided = r.status === "VOID";
              return (
                <tr key={r.code} className={stOpen(r) ? undefined : "off"} data-st={r.code}>
                  <td className="c1">
                    <Link href={href}>
                      <b>{r.code}</b>
                    </Link>
                  </td>
                  <td className="c2">
                    {periodText(r, locale, t)}
                    <small>
                      <DueText r={r} />
                    </small>
                  </td>
                  <td className="cm" data-l={t("col.total")}>
                    {voided ? <span className="stv">{num2(r.totalSatang)}</span> : num2(r.totalSatang)}
                  </td>
                  <td className="cm me" data-l={t("col.out")}>
                    {voided ? <span className="na">—</span> : num2(r.outstandingSatang)}
                  </td>
                  <td className="cst">
                    <div className="chs">
                      <StChips r={r} />
                    </div>
                  </td>
                  <td className="cp hx" style={{ textAlign: "right", color: "var(--ag-mut)" }}>
                    <Link href={href} aria-label={r.code}>
                      ›
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="pgr">
        <span>{t("perPage")}</span>
        <span className="sp" />
        {p.cursor ? (
          <Link className="lnk" href={`/agent/${p.shop}/statements`}>
            {t("first")}
          </Link>
        ) : null}
        {p.nextCursor ? (
          <Link className="lnk" href={`/agent/${p.shop}/statements?c=${encodeURIComponent(p.nextCursor)}`}>
            {t("more")}
          </Link>
        ) : (
          <span>{t("end")}</span>
        )}
      </div>
    </section>
  );
}

/** กล่องสถานะของหน้าใบ (ว่าง · ห้ามดู · ล้ม · ไม่พบ) — มีทางไปต่อเสมอ */
export function StBox(p: { shop: string; kind: "empty" | "forbidden" | "fail" | "notFound"; retryHref?: string; lead?: ReactNode }) {
  const t = useTranslations("agent.portal.st");
  const tr = useTranslations("agent.portal");
  const title = p.kind === "empty" ? t("empty") : p.kind === "forbidden" ? t("forbidden") : p.kind === "notFound" ? t("notFound") : t("fail");
  const lead = p.lead ?? (p.kind === "empty" ? t("emptySub") : p.kind === "forbidden" ? t("forbiddenSub") : p.kind === "fail" ? t("failSub") : null);
  return (
    <section className="tsec" style={{ gap: 12 }} data-stbox={p.kind}>
      <div className="stbox" style={{ textAlign: "center", padding: "24px 8px" }}>
        <h2 style={{ fontSize: 16 }}>{title}</h2>
        {lead ? <p className="mu2">{lead}</p> : null}
        <div className="r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          {p.kind === "fail" && p.retryHref ? (
            <a className="btn" href={p.retryHref} style={{ fontWeight: 700, borderColor: "var(--ag-ink)" }}>
              {tr("load.retry")}
            </a>
          ) : null}
          {p.kind === "notFound" ? (
            <Link className="btn" href={`/agent/${p.shop}/statements`}>
              {t("toList")}
            </Link>
          ) : null}
          <Link className="btn" href={`/agent/${p.shop}`}>
            {t("toHome")}
          </Link>
        </div>
      </div>
    </section>
  );
}

/** 05ค-2 หัวรายละเอียด (จอใหญ่: ลิงก์ย้อน · เลขใบ + ชิป · งวด/ครบ · ปุ่มพิมพ์) */
export function StDetailHead(p: { shop: string; d: StDetailView; printButton: ReactNode }) {
  const t = useTranslations("agent.portal.st");
  const locale = useLocale();
  const d = p.d;
  return (
    <div className="dh noprint">
      <span className="t">
        <Link className="mback" href={`/agent/${p.shop}/statements`}>
          ‹ {t("title")}
        </Link>
        <h1 className="mono" style={{ fontSize: 20 }}>
          {d.code}{" "}
          <span style={{ fontFamily: "inherit" }}>
            <StChips r={d} />
          </span>
        </h1>
        <small>
          {t("period", { from: dayMonth(d.periodFrom, locale), to: dateY(d.periodTo, locale) })} · <DueText r={d} withYear />
        </small>
        {d.status === "VOID" ? <small style={{ display: "block" }}>{t("voidNote")}</small> : null}
      </span>
      {d.status === "VOID" ? null : p.printButton}
    </div>
  );
}

/** 05ค-2 ตัวใบ: บรรทัด 11 ช่อง · คงเหลือแยก + ปุ่มจ่าย (payAccount) · เงินรับ · รายการผูกใบ */
export function StDetail(p: { shop: string; d: StDetailView }) {
  const t = useTranslations("agent.portal.st");
  const locale = useLocale();
  const d = p.d;
  const L = d.lines;
  const voided = d.status === "VOID";
  if (voided)
    return (
      <section className="mcd noprint" style={{ gap: 6, maxWidth: 560 }}>
        <div className="ln">
          <span className="k">{t("voidTotal")}</span>
          <span className="sp" />
          <span className="v stv">{num2(d.totalSatang)}</span>
        </div>
        <div className="ln">
          <span className="k">{t("outLabel")}</span>
          <span className="sp" />
          <span className="v">—</span>
        </div>
      </section>
    );
  return (
    <>
      <div className="stg noprint">
        <section className="mcd" style={{ gap: 2 }} aria-labelledby="stl-h">
          <div className="cdh" style={{ marginBottom: 4 }}>
            <h2 id="stl-h">{t("lines")}</h2>
          </div>
          <div className="stl">
            {LINES.map((x) => (
              <div className="ln" key={x.k} data-line={x.k}>
                <span className="k">
                  {t(`l.${x.k}`)}
                  {x.wht && d.whtNote ? <span className="chk2">{t("checkAccountant")}</span> : null}
                  {x.sub ? <small>{t(`l.${x.sub}`)}</small> : null}
                </span>
                <span className="sp" />
                <span className={x.ded ? "v ng" : "v"}>{signed(L[x.k], !!x.ded)}</span>
              </div>
            ))}
            <div className="ln tt" data-line="totalSatang">
              <span className="k">{t("l.totalSatang")}</span>
              <span className="sp" />
              <span className="v">{baht(L.totalSatang, true)}</span>
            </div>
          </div>
        </section>
        <div className="scol">
          <section className={d.payAccount ? "mcd hi" : "mcd"} style={{ gap: 6 }} data-out="1">
            <span className="mu2">{t("outTitle")}</span>
            <span className="bigv" style={{ fontSize: 26 }}>
              {baht(d.outstandingSatang, true)}
            </span>
            <span className="mu2">{t("outNote")}</span>
            {d.payAccount ? (
              <>
                <a className="inbtn" href={`/agent/${p.shop}/statements/pay`} style={{ marginTop: 6 }}>
                  {t("payAllGo")}
                </a>
                <span className="mu2" style={{ textAlign: "center" }}>
                  {t("oneQr")}
                </span>
              </>
            ) : null}
          </section>
          <section className="mcd" style={{ gap: 4 }} aria-labelledby="str-h">
            <div className="cdh">
              <h2 id="str-h">{t("received")}</h2>
              <b className="v" style={{ fontVariantNumeric: "tabular-nums" }}>
                {baht(d.receivedSatang, true)}
              </b>
            </div>
            {d.receipts.length ? (
              d.receipts.map((r, i) => (
                <div className="qr1" key={`${r.receivedAt ?? ""}-${i}`}>
                  <span className="tx">{isoWhen(r.receivedAt, d.tz, locale, true)}</span>
                  <span className="v">{num2(r.amountSatang)}</span>
                </div>
              ))
            ) : (
              <span className="mu2">{t("receivedNone")}</span>
            )}
            <span className="mu2">{t("receivedNote")}</span>
          </section>
        </div>
      </div>
      <section className="tsec noprint" aria-labelledby="ste-h">
        <div className="cdh">
          <h2 id="ste-h">{t("entries", { n: d.entries.length })}</h2>
        </div>
        {d.entries.length ? (
          <div className="xtw">
            <table className="xt xe">
              <thead>
                <tr>
                  <th>{t("e.when")}</th>
                  <th>{t("e.booking")}</th>
                  <th>{t("e.item")}</th>
                  <th className="n">{t("e.amount")}</th>
                </tr>
              </thead>
              <tbody>
                {d.entries.map((e, i) => (
                  <tr key={`${e.at}-${i}`}>
                    <td className="c1">
                      <b style={{ fontFamily: "inherit", fontWeight: 600 }}>{isoWhen(e.at, d.tz, locale, false)}</b>
                    </td>
                    <td className="c2" style={{ fontWeight: 400 }}>
                      {e.bookingCode ? (
                        <Link className="mono" href={`/agent/${p.shop}/bookings/${encodeURIComponent(e.bookingCode)}`}>
                          {e.bookingCode}
                        </Link>
                      ) : (
                        <span className="na">—</span>
                      )}
                    </td>
                    <td className="cp" data-l={t("e.item")}>
                      {t(`k.${KINDS.has(e.kind) ? e.kind : "OTHER"}`)}
                    </td>
                    <td className="cm" data-l={t("e.amount")}>
                      {signed(e.amountSatang, false)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mu2">{t("entriesNone")}</p>
        )}
        {d.entriesMore ? (
          <div className="note">
            <span className="ic" aria-hidden="true">
              i
            </span>
            <span>{t("entriesMore")}</span>
          </div>
        ) : d.entries.length ? (
          <p className="mu2">{t("entriesAll", { n: d.entries.length })}</p>
        ) : null}
      </section>
    </>
  );
}

/** รอบแก้ m3: ใบ VOID กด Ctrl+P ⇒ ข้อความ "ใบนี้ถูกยกเลิก ไม่พิมพ์" (ภาพไม่ระบุตรา · ไม่พิมพ์ตัวเลขของใบที่ยกเลิก) แทนหน้าว่าง */
export function StVoidPrint(p: { d: StDetailView }) {
  const t = useTranslations("agent.portal.st");
  return (
    <div className="stprint" data-void-print="1">
      <div className="ph">
        <div>
          <h1>{t("printTitle", { code: p.d.code })}</h1>
          <small>{t("s.VOID")}</small>
        </div>
      </div>
      <p>{t("voidNoPrint")}</p>
    </div>
  );
}

/** 05ค-2c ใบพิมพ์ A4 หน้าเดียว (ซ่อนบนจอ · แสดงตอนพิมพ์) — ไม่พิมพ์รายการผูกใบ (บอกจำนวน · Q-9) · "พิมพ์เมื่อ" = เวลาเซิร์ฟเวอร์ตอนเรนเดอร์ ตาม tz ของใบ */
export function StPrint(p: { d: StDetailView; shopName: string; printedAt: string }) {
  const t = useTranslations("agent.portal.st");
  const tn = useTranslations("agent.portal.nav");
  const locale = useLocale();
  const d = p.d;
  const L = d.lines;
  return (
    <div className="stprint" aria-hidden="true">
      <div className="ph">
        <div>
          <h1>{t("printTitle", { code: d.code })}</h1>
          <small>{t("printCopy")}</small>
        </div>
        <div style={{ textAlign: "right" }}>
          <b>{d.agentName}</b>
          <small>{tn("agentOf", { shop: p.shopName })}</small>
        </div>
      </div>
      <table>
        <tbody>
          <tr>
            <td>{t("printPeriod")}</td>
            <td>
              {dateY(d.periodFrom, locale)} – {dateY(d.periodTo, locale)}
            </td>
            <td>{t("printDue")}</td>
            <td>{dateY(d.dueDate, locale)}</td>
          </tr>
          <tr>
            <td>{t("printStatus")}</td>
            <td>{t(`s.${stStatusKey(d.status)}`)}</td>
            <td>{t("printedAt")}</td>
            <td>{isoWhen(p.printedAt, d.tz, locale, true)}</td>
          </tr>
          {d.issuedAt ? (
            <tr>
              <td>{t("printIssued")}</td>
              <td colSpan={3}>{isoWhen(d.issuedAt, d.tz, locale, true)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>
      <table>
        <tbody>
          <tr>
            <th>{t("printLine")}</th>
            <th className="n">{t("printBaht")}</th>
          </tr>
          {LINES.map((x) => (
            <tr key={x.k}>
              <td>
                {t(`l.${x.k}`)}
                {x.wht ? <i> ({t("checkAccountant")})</i> : null}
              </td>
              <td className="n">{signed(L[x.k], !!x.ded)}</td>
            </tr>
          ))}
          <tr className="tt">
            <td>{t("l.totalSatang")}</td>
            <td className="n">{num2(L.totalSatang)}</td>
          </tr>
        </tbody>
      </table>
      <table>
        <tbody>
          <tr>
            <td>
              <b>{t("printOut")}</b>
            </td>
            <td className="n">
              <b>{num2(d.outstandingSatang)}</b>
            </td>
          </tr>
          {d.receipts.map((r, i) => (
            <tr key={`${r.receivedAt ?? ""}-${i}`}>
              <td>{t("printReceived", { when: isoWhen(r.receivedAt, d.tz, locale, true) })}</td>
              <td className="n">{num2(r.amountSatang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>{t("printEntries", { n: d.entries.length })}</p>
      <div className="pf">{t("printFoot")}</div>
    </div>
  );
}
