// ช · วอเชอร์ฉบับเอเจนซี่ (RUN TRIPS A2.2 รอบ b · ภาพ 04ช G1–G7 G10) — server component (ไม่ async)
// 🔴 ข้อมูลมาจาก portalVoucher เท่านั้น (ไม่มีช่องเงินโดยโครงสร้าง · ไม่มีชื่อผู้จอง · ไม่มีเวลาโอน Q6) · QR เฉพาะสถานะ VALID
// ป้ายในตัววอเชอร์เป็นภาษาของวอเชอร์ (?lang · Q8) ไม่ใช่ภาษาจอ — ผู้เรียกส่งตัวแปลของภาษานั้นมา (tv)
import { initials } from "@/components/agent/format";
import { dateShort } from "@/components/agent/portal-format";
import { PortalQr } from "@/components/agent/portal-qr";

export type VoucherView = {
  brand: { agentName: string; logoUrl: string | null };
  agentRef: string | null;
  code: string;
  product: { title: string };
  date: string;
  timeText: string | null;
  guests: { paxType: string; qty: number; label: { th: string; en: string } }[];
  leadName: string | null;
  pickup: { zone: string | null; hotel: string | null; timeWindow: string | null } | null;
  included: string[];
  operatedBy: string;
  contact: { kind: string; name: string; phone: string | null };
  qr: string | null;
  state: string;
};
type Tv = (key: string, values?: Record<string, string | number>) => string;
const VOID = new Set(["CANCELLED", "EXPIRED", "DEPARTURE_CANCELLED"]);
const STATES = new Set(["NOT_YET", "CANCELLED", "EXPIRED", "DEPARTURE_CANCELLED", "TRAVELLED"]);

/** "อา. 13 ธ.ค. 2569" / "Sun 13 Dec 2026" — ปีไทยเป็นพุทธศักราช */
function dateLong(ymd: string, lang: "th" | "en"): string {
  const y = Number(ymd.slice(0, 4));
  return Number.isInteger(y) && y > 0 ? `${dateShort(ymd, lang)} ${lang === "th" ? y + 543 : y}` : ymd;
}

export function VoucherCard(p: { v: VoucherView; lang: "th" | "en"; tv: Tv }) {
  const { v, lang, tv } = p;
  const valid = v.state === "VALID";
  const st = STATES.has(v.state) ? v.state : null;
  const guests = v.guests.map((g) => `${lang === "en" ? g.label.en || g.label.th : g.label.th || g.label.en} ${g.qty}`).join(" · ");
  const pickupSub = [v.pickup?.zone ? tv("k.zone", { zone: v.pickup.zone }) : "", v.pickup?.timeWindow ? tv("k.window", { time: v.pickup.timeWindow }) : ""].filter(Boolean).join(" · ");
  return (
    <article className={`vch${VOID.has(v.state) ? " void" : ""}`} lang={lang}>
      <div className="vh">
        {v.brand.logoUrl ? (
          <span className="vlg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.brand.logoUrl} alt="" width={56} height={56} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
          </span>
        ) : (
          <span className="vlg tx" aria-hidden="true">
            {initials(v.brand.agentName)}
          </span>
        )}
        <span className="vt">
          <span className="vk">Voucher</span>
          <b>{v.brand.agentName}</b>
          <small>{v.agentRef ? `${tv("k.ref")} ${v.agentRef}` : tv("k.noRef")}</small>
        </span>
      </div>

      {valid && v.qr ? (
        <div className="vqr">
          <PortalQr value={v.qr} label={`${tv("k.code")} ${v.code}`} />
          <span className="c">
            <small>{tv("k.code")}</small>
            <b>{v.code}</b>
            <small>{tv("k.scan")}</small>
          </span>
        </div>
      ) : st ? (
        <div className={`vst${st === "NOT_YET" ? " wt" : st === "TRAVELLED" ? " mu" : ""}`} role="status">
          <b>{tv(`st.${st}`)}</b>
          <small>{tv(`stSub.${st}`)}</small>
        </div>
      ) : null}

      <div className="vkv">
        {valid && v.qr ? null : (
          <>
            <span className="k">{tv("k.code")}</span>
            <span className="v mono">{v.code}</span>
          </>
        )}
        <span className="k">{tv("k.trip")}</span>
        <span className="v">{v.product.title}</span>
        <span className="k">{tv("k.date")}</span>
        <span className="v">
          {dateLong(v.date, lang)}
          {v.timeText ? ` · ${tv("k.departs", { time: v.timeText })}` : ""}
        </span>
        <span className="k">{tv("k.guests")}</span>
        <span className="v">
          {guests || "—"}
          {v.leadName ? <small>{v.leadName}</small> : null}
        </span>
      </div>
      {v.pickup && (v.pickup.hotel || pickupSub) ? (
        <>
          <hr />
          <div className="vkv">
            <span className="k">{tv("k.pickup")}</span>
            <span className="v">
              {v.pickup.hotel ?? pickupSub}
              {v.pickup.hotel && pickupSub ? <small>{pickupSub}</small> : null}
            </span>
          </div>
        </>
      ) : null}
      <hr />
      <div className="vkv">
        <span className="k">{tv("k.operator")}</span>
        <span className="v">{v.operatedBy}</span>
        <span className="k">{tv("k.contact")}</span>
        <span className="v">
          {v.contact.name}
          {v.contact.phone ? <small>{v.contact.phone}</small> : null}
        </span>
      </div>
      <p className="vfoot">{tv("k.foot")}</p>
    </article>
  );
}
