// ซ · แจ้งเตือนบนหน้าสรุป (RUN TRIPS A2.2 รอบ b · ภาพ 04ซ H1–H4 · Q1: การ์ดบนหน้าสรุป + ?alerts=all ไม่เพิ่มเส้นทาง) — server component (ไม่ async)
// ข้อมูล = portalAlerts (ชนิด · รหัส · เวลา · ชื่อทริป · วันเดินทาง — ไม่มีชื่อผู้เดินทาง/ผู้จอง) · ฝ่ายบัญชีได้รายการว่าง ⇒ ไม่มีการ์ด · อ่านฟีดล้ม ⇒ บรรทัดเล็ก ไม่บล็อกหน้า
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { dateShort, type TripText } from "@/components/agent/portal-format";
import { tripTitle, whenOf } from "./portal-bookings";

export type AlertView = { kind: string; code?: string; at: string; title: string; titles?: TripText; travelDate: string };
const KINDS = new Set(["DEPARTURE_CANCELLED", "BOOKING_CANCELLED_BY_SHOP", "HOLD_EXPIRING", "NAMES_MISSING", "REQUEST_DECIDED"]);
const ICON: Record<string, { ic: string; cls: string }> = {
  DEPARTURE_CANCELLED: { ic: "!", cls: "dg" },
  BOOKING_CANCELLED_BY_SHOP: { ic: "!", cls: "dg" },
  HOLD_EXPIRING: { ic: "◷", cls: "dg" },
  NAMES_MISSING: { ic: "!", cls: "" },
  REQUEST_DECIDED: { ic: "✓", cls: "acc" },
};
export const ALERTS_ON_CARD = 3;

export function AlertRows(p: { shop: string; items: AlertView[]; tz: string }) {
  const t = useTranslations("agent.portal");
  const locale = useLocale();
  return (
    <>
      {p.items.map((a, i) => {
        const kind = KINDS.has(a.kind) ? a.kind : "OTHER";
        const icon = ICON[kind] ?? { ic: "i", cls: "" };
        const main =
          kind === "DEPARTURE_CANCELLED"
            ? t("al.k.DEPARTURE_CANCELLED", { date: dateShort(a.travelDate, locale) })
            : kind === "BOOKING_CANCELLED_BY_SHOP"
              ? t("al.k.BOOKING_CANCELLED_BY_SHOP", { code: a.code ?? "" })
              : kind === "HOLD_EXPIRING" || kind === "NAMES_MISSING"
                ? t(`al.k.${kind}`, { when: whenOf(a.at, p.tz, locale) })
                : t(`al.k.${kind}`);
        const sub = [tripTitle({ title: a.title, titles: a.titles }, locale), dateShort(a.travelDate, locale), kind === "BOOKING_CANCELLED_BY_SHOP" ? "" : (a.code ?? "")].filter(Boolean).join(" · ");
        const href = a.code ? `/agent/${p.shop}/bookings/${encodeURIComponent(a.code)}` : `/agent/${p.shop}#todo-h`;
        return (
          <Link key={`${a.kind}-${a.code ?? ""}-${i}`} className="al" href={href}>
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
    </>
  );
}

/** การ์ดบนหน้าสรุป: ≤ 3 รายการ + ดูทั้งหมด */
export function AlertsCard(p: { shop: string; items: AlertView[]; tz: string }) {
  const t = useTranslations("agent.portal.al");
  if (!p.items.length) return null;
  return (
    // div (ไม่ใช่ section): การ์ดเงินยังเป็น section.mcd ตัวแรกของหน้าสรุปตาม A2.1
    <div className="mcd hi" role="region" style={{ gap: 0 }} aria-labelledby="al-h">
      <div className="r" style={{ marginBottom: 2 }}>
        <b className="fl" id="al-h">
          {t("title")}
        </b>
        <span className="sp" />
        <span className="tagdg">{p.items.length}</span>
      </div>
      <AlertRows shop={p.shop} items={p.items.slice(0, ALERTS_ON_CARD)} tz={p.tz} />
      <Link className="lnk" href={`/agent/${p.shop}?alerts=all`} style={{ alignSelf: "flex-start", marginTop: 6 }}>
        {t("all", { n: p.items.length })}
      </Link>
    </div>
  );
}
