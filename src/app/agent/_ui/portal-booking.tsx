// ฉ · รายละเอียดการจอง + รายชื่อผู้เดินทาง (RUN TRIPS A2.2 รอบ b · ภาพ 04ฉ F1–F3 F9 F11–F13 F15) — server component (ไม่ async)
// 🔴 ตัวเลขเงินมาจาก portalBooking ตรงตัว (จอจัดรูปแบบเท่านั้น) · คอมฯ null ⇒ ไม่มีแถว · ไม่มีเหตุภายในของร้าน · ยกเลิก/เลื่อน = ติดต่อร้าน
// 🔴 ข้อมูลผู้เดินทางในหน้านี้ = ชื่อ · สถานะ · ช่องที่ขาด · เหตุที่ร้านขอแก้ (ไม่มีเบอร์/วันเกิด/เลขเอกสาร) · ฝ่ายบัญชีไม่มีรายชื่อ
import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Note } from "@/components/agent/ui";
import { baht, dateShort, needsDecimals, type TripText } from "@/components/agent/portal-format";
import { statusChip, tripTitle, whenOf, type BookingRowView } from "./portal-bookings";
import { NewBadge, StartPaxButton } from "./portal-pax";

export type PaxView = {
  passengerId: string;
  rev: number;
  view: "FULL" | "LIMITED";
  editable: "ALL" | "PICKUP_ONLY" | "NONE";
  fullName: string;
  formStatus: string;
  missing: string[];
  pickupHotel: string | null;
  nationality?: string | null;
  sex?: string | null;
  dob?: string | null;
  docType?: string | null;
  docMasked?: string | null;
  docExpiry?: string | null;
  phone?: string | null;
  finSize?: string | null;
  certLevel?: string | null;
  diveCount?: number | null;
  birthPlace?: string | null;
  lastDiveAt?: string | null;
  fixReason?: string | null;
  health?: string;
  waiver?: { status: string };
  documents?: { kind: string; uploadedAt: string; deleted: boolean }[];
};
export type BookingDetailView = BookingRowView & {
  tz: string;
  lines: { paxType: string; qty: number; label: TripText }[];
  remitSatang: number;
  commissionSatang: number | null;
  payMethod: string;
  shopContact: { name: string; phone: string | null };
  passengers: PaxView[] | null;
  slotsMissing: number;
  voucherReady: boolean;
  fields: Record<string, "OPTIONAL" | "REQUIRED"> | null;
  departureCancelled: boolean;
};

const OPEN = new Set(["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"]);
const DONE_FS = new Set(["SUBMITTED", "VERIFIED"]);
export const FIX_REASONS = ["DOC_UNREADABLE", "NAME_MISMATCH", "DOC_EXPIRED", "MISSING_INFO", "OTHER"] as const;
export const PAX_FIELD_ORDER = ["fullName", "nationality", "sex", "dob", "docType", "docExpiry", "docNumber", "birthPlace", "phone", "pickupHotel", "finSize", "diveCount", "certLevel", "lastDiveAt"] as const;

/** หัวจอ: "อ. 15 ธ.ค. 08:07 · ชื่อทริป" */
export function bookingHeadTitle(b: { travelDate: string; timeText: string | null; product: { title: string; titles?: TripText } }, locale: string): string {
  return `${dateShort(b.travelDate, locale)}${b.timeText ? ` ${b.timeText}` : ""} · ${tripTitle(b.product, locale)}`;
}
/** "ผู้ใหญ่ 2 · เด็ก 1" ตามป้ายของบริการ (D3) */
export function guestsLine(lines: BookingDetailView["lines"], locale: string): string {
  return lines.map((l) => `${locale === "en" ? l.label.en || l.label.th : l.label.th || l.label.en} ${l.qty}`).join(" · ");
}
/** ชื่อช่องที่ขาด (คีย์ของบริการ ⇒ ป้ายช่อง) */
export function missingList(t: ReturnType<typeof useTranslations>, keys: readonly string[]): string {
  return keys.map((k) => ((PAX_FIELD_ORDER as readonly string[]).includes(k) || k === "allergies" ? t(`px.f.${k}`) : k)).join(" · ");
}

export function PortalBooking(p: { shop: string; b: BookingDetailView; isNew: boolean; payPanel?: ReactNode }) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  const b = p.b;
  const code = b.code ?? "";
  const chip = statusChip(t, b.status, true);
  const dec = needsDecimals([b.remitSatang, b.commissionSatang]);
  const payNowWait = b.payMethod === "PAY_NOW" && b.status === "HOLD";
  const pax = b.passengers;
  const open = OPEN.has(b.status) && !b.departureCancelled;
  const allClosed = pax !== null && pax.length > 0 && pax.every((x) => x.editable === "NONE");
  const namesClosed = b.status !== "CANCELLED" && !b.departureCancelled && (!OPEN.has(b.status) || allClosed);
  // รอบแก้ R-3/MINOR-1: ร้านยกเลิกการจอง/รอบ หรือหมดอายุ ⇒ ไม่มีกล่องรายชื่อ (ทำอะไรต่อไม่ได้แล้ว)
  const noPaxBox = b.status === "CANCELLED" || b.status === "EXPIRED" || b.departureCancelled;
  const total = pax ? pax.length + b.slotsMissing : 0;
  const done = pax ? pax.filter((x) => DONE_FS.has(x.formStatus)).length : 0;
  const base = `/agent/${p.shop}/bookings/${encodeURIComponent(code)}`;
  return (
    <>
      <div className="bh">
        <div className="r1">
          <span className="cdl">{code}</span>
          <span className={`chip ${chip.cls}`}>{chip.label}</span>
          <NewBadge shop={p.shop} code={code} isNew={p.isNew} label={t("bk.new")} />
        </div>
        {b.agentRef ? <small className="mu2">{t("bd.ref", { ref: b.agentRef })}</small> : null}
      </div>

      {payNowWait ? (
        <Bar tone="acc" icon="฿" title={t("bd.payNowTitle", { amount: baht(b.remitSatang, dec), when: b.holdExpiresAt ? whenOf(b.holdExpiresAt, b.tz, locale) : "—" })}>
          {t("bd.payNowLead")}
        </Bar>
      ) : null}
      {/* A2.3 b2 (05ค-3d/e): แผง QR PAY_NOW ของการจองนี้ (portalPay({code}) วาดโดยหน้า) */}
      {payNowWait ? p.payPanel : null}
      {b.status === "CANCELLED" ? <Bar tone="dg" icon="!" title={t("bd.cancelled")} /> : null}
      {b.departureCancelled && b.status !== "CANCELLED" ? <Bar tone="dg" icon="!" title={t("bd.depCancelled")} /> : null}
      {namesClosed ? <Bar tone="mu" icon="i" title={t("bd.closed")} /> : null}

      <section className="mcd" style={{ gap: 6 }}>
        <div className="ln">
          <span className="k">{t("bd.guests")}</span>
          <span className="sp" />
          <span className="v">{guestsLine(b.lines, locale) || t("bk.pax", { n: b.pax })}</span>
        </div>
        <div className="ln">
          <span className="k">{t("bd.payLabel")}</span>
          <span className="sp" />
          <span className="v">{t(`bd.pay.${b.payMethod === "CREDIT" || b.payMethod === "WALLET" || b.payMethod === "PAY_NOW" ? b.payMethod : "OTHER"}`)}</span>
        </div>
        <div className="ln">
          <span className="k">{t("bd.remit")}</span>
          <span className="sp" />
          <span className="v">{baht(b.remitSatang, dec)}</span>
        </div>
        {b.commissionSatang !== null ? (
          <div className="ln me">
            <span className="k">{t("bd.comm")}</span>
            <span className="sp" />
            <span className="v">{baht(b.commissionSatang, dec)}</span>
          </div>
        ) : null}
        <span className="mu2">{t("bd.onlyYou")}</span>
      </section>

      {noPaxBox ? null : pax === null ? (
        <Note>{t("bd.acctNoPax")}</Note>
      ) : (
        <section className="mcd" style={{ gap: pax.length ? 0 : 10 }} aria-labelledby="pax-h">
          <div className="r" style={{ marginBottom: pax.length ? 4 : 0 }}>
            <b className="fl" id="pax-h">
              {t("bd.pax")}
            </b>
            <span className="sp" />
            <span className={`chip ${done < total ? "dg" : "ink"}`}>{t("bd.paxCount", { done, all: total })}</span>
          </div>
          {pax.map((x, i) => (
            <Link key={x.passengerId} className="px" href={`${base}?p=${encodeURIComponent(x.passengerId)}`}>
              <span className={`no${DONE_FS.has(x.formStatus) ? " ok" : x.formStatus === "NEEDS_FIX" || x.missing.length ? " dg" : ""}`}>{i + 1}</span>
              <span className="tx">
                {x.fullName.trim() ? <b>{x.fullName}</b> : <b className="ph">{t("bd.empty")}</b>}
                {x.formStatus === "NEEDS_FIX" ? (
                  <small className="dg">
                    {t("bd.fs.NEEDS_FIX")}
                    {x.fixReason ? ` · ${t(`px.fix.${(FIX_REASONS as readonly string[]).includes(x.fixReason) ? x.fixReason : "OTHER"}`)}` : ""}
                  </small>
                ) : x.missing.length && !DONE_FS.has(x.formStatus) ? (
                  <small className="dg">{t("bd.missing", { list: missingList(t, x.missing) })}</small>
                ) : (
                  <small>{t(`bd.fs.${DONE_FS.has(x.formStatus) || x.formStatus === "PENDING" ? x.formStatus : "PENDING"}`)}</small>
                )}
              </span>
              <span className="ar" aria-hidden="true">
                ›
              </span>
            </Link>
          ))}
          {b.slotsMissing > 0 && open ? (
            <>
              <p className="mu2" style={{ paddingTop: pax.length ? 8 : 0 }}>
                {payNowWait ? t("bd.startPayNow") : t("bd.startLead")}
              </p>
              <StartPaxButton shop={p.shop} code={code} label={t("bd.start", { n: b.slotsMissing })} busyLabel={t("bd.starting")} />
            </>
          ) : null}
          <p className="mu2" style={{ paddingTop: 8 }}>
            {t("bd.selfNote")}
          </p>
        </section>
      )}

      {b.voucherReady ? (
        <Link className="inbtn gh" href={`${base}/voucher`}>
          {t("bd.voucher")}
        </Link>
      ) : payNowWait ? (
        <>
          <button className="inbtn off" type="button" disabled>
            {t("bd.voucher")}
          </button>
          <p className="mu2" style={{ textAlign: "center", marginTop: -6 }}>
            {t("bd.voucherWait")}
          </p>
        </>
      ) : (
        <Link className="lnk" href={`${base}/voucher`} style={{ alignSelf: "flex-start" }}>
          {t("bd.voucher")}
        </Link>
      )}

      <section className="mcd" style={{ gap: 6 }}>
        <b className="fl">{t("bd.cancelTitle")}</b>
        <span className="mu2">{t("bd.cancelLead")}</span>
        {b.shopContact.phone ? (
          <a className="btn" style={{ alignSelf: "flex-start" }} href={`tel:${b.shopContact.phone.replace(/[^\d+]/g, "")}`}>
            {t("bd.call", { shop: b.shopContact.name, phone: b.shopContact.phone })}
          </a>
        ) : (
          <b>{b.shopContact.name}</b>
        )}
      </section>

      {p.isNew ? (
        <div className="row" style={{ display: "flex", gap: 12 }}>
          <Link className="lnk" href={`/agent/${p.shop}`}>
            {t("bd.toHome")}
          </Link>
          <span style={{ flex: 1 }} />
          <Link className="lnk" href={`/agent/${p.shop}/book`}>
            {t("bd.again")}
          </Link>
        </div>
      ) : null}
    </>
  );
}

/** แถบสถานะ (.sbar acc/dg/mu) */
export function Bar(p: { tone: "acc" | "dg" | "mu"; icon: string; title: ReactNode; children?: ReactNode }) {
  return (
    <div className={`sbar ${p.tone}`} role={p.tone === "dg" ? "alert" : undefined}>
      <span className="ic" aria-hidden="true">
        {p.icon}
      </span>
      <span>
        <b>{p.title}</b>
        {p.children}
      </span>
    </div>
  );
}
