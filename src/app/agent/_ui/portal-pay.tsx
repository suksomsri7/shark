// ค · แผงจ่าย QR พร้อมเพย์ (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-3 · 05ค-3b · 05ค-3c · 05ค-3d · 05ค-3e) — server component (ไม่ async)
// 🔴 ยอด/ผู้รับ/ไอดีปิดบัง/เลขอ้างอิง/เวลา = ผล portalPay ทั้งก้อน (จอไม่คิดยอด ไม่รวมใบเอง) · QR วาดจาก pay.payload ที่หน้า (qrSvgDataUrl) แล้วส่งเป็นรูป
// ไม่มี server action: ไม่มีปุ่ม "แจ้งโอนแล้ว" (ไม่มีโดเมนสลิป · A2.3x) · "โหลดยอดใหม่" = โหลดหน้า (generatedAt ใหม่จากบริการ)
// block (pay = null) ⇒ ข้อความต่อชนิด + ทางไปต่อ (ไม่มีเบอร์ร้าน: บริการไม่คืน shopContact · G-2 ⇒ "ติดต่อร้านตามช่องทางที่ร้านแจ้ง")
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { baht, ymdOfIso, timeOf } from "@/components/agent/portal-format";
import { dateY } from "./portal-desk";
import { CopyRef, PaySeen } from "./portal-pay-client";

export type PayView = { payload: string; receiverName: string; promptpayIdMasked: string | null; amountSatang: number; refText: string; generatedAt: string };
export const PAY_BLOCKS = ["NOTHING_DUE", "INCOMPLETE", "MULTI_RECEIVER", "NO_RECEIVER", "TOO_LARGE", "NOT_PAY_NOW"] as const;

/** แผง QR (บัญชี: kind "account" · การจอง PAY_NOW: kind "booking") */
export function PayPanel(p: { shop: string; kind: "account" | "booking"; pay: PayView; tz: string; qr: string | null; openCount: number | null; refreshHref: string }) {
  const t = useTranslations("agent.portal.pay");
  const locale = useLocale();
  const x = p.pay;
  const ymd = ymdOfIso(x.generatedAt, p.tz);
  const time = timeOf(x.generatedAt, p.tz);
  const date = ymd ? dateY(ymd, locale) : "";
  const amount = baht(x.amountSatang, true);
  return (
    <div className="payc">
      <div className="payq">
        <div className="qrbox">
          {p.qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.qr} alt={t("qrAlt", { amount })} width={220} height={220} data-qr="pay" />
          ) : (
            <span className="mu2">{t("b.OTHER")}</span>
          )}
        </div>
        <span className="amt" data-amount="pay">
          {amount}
        </span>
        <span className="to">
          {t("to")} <b>{x.receiverName}</b>
          {x.promptpayIdMasked ? <small>{t("pp", { id: x.promptpayIdMasked })}</small> : null}
        </span>
        <span className="mu2">{t("asOf", { time, date })}</span>
        <a className="btn sm" href={p.refreshHref}>
          {t("refresh")}
        </a>
      </div>
      <div className="payx">
        <PaySeen shop={p.shop} refText={x.refText} amount={x.amountSatang} whenText={`${time} · ${date}`} />
        <div className="sbar dg" role="note">
          <span className="ic" aria-hidden="true">
            !
          </span>
          <span>
            <b>{t("noDouble")}</b>
          </span>
        </div>
        <div className="refb">
          <span className="mu2">{t("noRef")}</span>
          <b data-ref="pay">{x.refText}</b>
          <CopyRef text={x.refText} />
        </div>
        <ol className="steps3">
          <li>{t("step1")}</li>
          <li>{t("step2", { ref: x.refText })}</li>
          <li>{p.kind === "booking" ? t("step3Booking") : t("step3")}</li>
        </ol>
        {p.kind === "account" ? (
          <>
            <div className="note">
              <span className="ic" aria-hidden="true">
                i
              </span>
              <span>{typeof p.openCount === "number" && p.openCount > 1 ? t("allOpenN", { n: p.openCount }) : t("allOpen")}</span>
            </div>
            <Link className="lnk" href={`/agent/${p.shop}/statements`} style={{ alignSelf: "flex-start" }}>
              {t("viewStatements")}
            </Link>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** บล็อก (pay = null): ไม่มี QR · ข้อความต่อชนิด + ทางไปต่อทุกแบบ */
export function PayBlockBox(p: { shop: string; block: string; retryHref: string; kind: "account" | "booking" }) {
  const t = useTranslations("agent.portal.pay");
  const tr = useTranslations("agent.portal");
  const k = (PAY_BLOCKS as readonly string[]).includes(p.block) ? p.block : "OTHER";
  const soft = k === "NOTHING_DUE" || k === "NOT_PAY_NOW";
  const contact = k === "INCOMPLETE" || k === "MULTI_RECEIVER" || k === "NO_RECEIVER" || k === "TOO_LARGE" || k === "OTHER";
  return (
    <section className="mcd payblk" style={{ gap: 8, maxWidth: 560 }} data-block={k}>
      <div className={soft ? "note" : "note dg"} role={soft ? "status" : "alert"}>
        <span className="ic" aria-hidden="true">
          {k === "NOT_PAY_NOW" ? "✓" : soft ? "i" : "!"}
        </span>
        <span>
          <b>{t(`b.${k}`)}</b>
          {t(`b.${k}_sub`)}
        </span>
      </div>
      {contact && k !== "OTHER" ? <span className="mu2">{t("contactShop")}</span> : null}
      <div className="r" style={{ flexWrap: "wrap" }}>
        {k === "INCOMPLETE" || k === "OTHER" || k === "NOT_PAY_NOW" ? (
          <a className="btn" href={p.retryHref} style={{ fontWeight: 700, borderColor: "var(--ag-ink)" }}>
            {k === "NOT_PAY_NOW" ? t("reload") : tr("load.retry")}
          </a>
        ) : null}
        {p.kind === "account" ? (
          <Link className="btn" href={`/agent/${p.shop}/statements`}>
            {tr("desk.viewStatement")}
          </Link>
        ) : null}
        {p.kind === "account" && k === "NOTHING_DUE" ? (
          <Link className="btn" href={`/agent/${p.shop}`}>
            {tr("st.toHome")}
          </Link>
        ) : null}
      </div>
    </section>
  );
}
