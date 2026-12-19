// /agent/[shop]/bookings/[code] — ฉ · รายละเอียดการจอง (RUN TRIPS A2.2 รอบ b · ภาพ 04ฉ)
//   ?new=1 = เพิ่งจองจากหน้าจอง (ป้าย "เพิ่งจอง" แล้วลบพารามิเตอร์ · Q2 Q12) · ?p=<passengerId> = ฟอร์มผู้เดินทางคนนั้น (Q9 · ไม่มีเส้นทางใหม่)
// 🔴 portalBooking ตัวเดียว (ขอบเขตของบัญชี · ไม่ใช่ของบัญชี/การจองผ่านลิงก์ ⇒ NOT_FOUND ⇒ ข้อความ "ไม่พบการจองนี้" ไม่มีข้อมูลใดของการจอง)
// 🔴 ข้อมูลที่ส่งเข้าฟอร์มฝั่งลูกข่าย = ช่องของแถวนั้น · วันเกิดเฉพาะรูปปิดบัง · เลขเอกสารเฉพาะ 4 ตัวท้าย · แถวเห็นจำกัดมีแค่ชื่อ/สถานะ/ช่องที่ขาด/โรงแรม
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { portalBooking, portalPay } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { StateBox } from "@/components/agent/ui";
import { AGENT_METADATA } from "../../../_lib/meta";
import { needAgent, shopSlugOf } from "../../../_lib/need";
import { idOf, one } from "../../../_lib/portal";
import { PortalHead } from "../../../_ui/portal-nav";
import { PortalLoadFail } from "../../../_ui/portal-states";
import { qrSvgDataUrl } from "@/components/agent/portal-qr";
import { PayBlockBox, PayPanel, type PayView } from "../../../_ui/portal-pay";
import { Bar, FIX_REASONS, PortalBooking, bookingHeadTitle, missingList, type BookingDetailView, type PaxView } from "../../../_ui/portal-booking";
import { PaxForm, type PaxFormFields, type PaxFormInitial } from "../../../_ui/portal-pax";

export const metadata: Metadata = AGENT_METADATA;

const CODE_RE = /^[A-Za-z0-9_-]{1,40}$/;
const FORM_KEYS = ["fullName", "nationality", "sex", "docType", "docExpiry", "phone", "birthPlace", "certLevel", "lastDiveAt", "finSize", "pickupHotel", "diveCount"] as const;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const prm = await params;
    const slug = shopSlugOf(prm.shop);
    if (!slug) notFound();
    const sp = await searchParams;
    const isNew = one(sp.new) === "1";
    const pid = idOf(one(sp.p));
    let raw = "";
    try {
      raw = typeof prm.code === "string" ? decodeURIComponent(prm.code) : "";
    } catch {
      raw = "";
    }
    const code = CODE_RE.test(raw) ? raw : "";
    const list = `/agent/${slug}/bookings`;
    const here = code ? `${list}/${code}` : list;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const locale = await getLocale();
    const r = code ? await withAgentToken(req, (t) => portalBooking(t, { shopSlug: slug, code })) : ({ ok: false as const, code: "NOT_FOUND" } as const);
    if (!r.ok) {
      const nf = r.code === "NOT_FOUND";
      return (
        <>
          <PortalHead back={list} backLabel={tr("common.back")} title={tr("bk.title")} sub={g.shop.name} />
          <main className="pg">
            {nf ? (
              <>
                <StateBox mark="?" tone="nu" title={tr("bk.notFound")} />
                <a className="inbtn gh" href={list}>
                  {tr("bk.toList")}
                </a>
              </>
            ) : (
              <PortalLoadFail code={r.code} retryAfterSec={"retryAfterSec" in r ? r.retryAfterSec : undefined} href={here} backHref={list} backLabel={tr("bk.toList")} />
            )}
          </main>
        </>
      );
    }
    const b = r as unknown as BookingDetailView;
    const pax = b.passengers;
    const at = pax && pid ? pax.findIndex((x) => x.passengerId === pid) : -1;
    if (pax && at >= 0) {
      const x = pax[at];
      return (
        <>
          <PortalHead
            back={here}
            backLabel={tr("common.back")}
            title={tr("px.title", { n: at + 1, all: pax.length + b.slotsMissing })}
            sub={`${b.code ?? ""} · ${bookingHeadTitle(b, locale)}`}
          />
          <main className="pg pb">
            <PaxScreen shop={slug} code={code} here={here} b={b} x={x} tr={tr as unknown as Tr} />
          </main>
        </>
      );
    }
    // A2.3 b2 (05ค-3d/e): การจอง PAY_NOW ที่ยังถือที่ ⇒ QR ของการจองนี้จาก portalPay({code}) (ยอด = ยอดส่งร้านของบริการ · SALES เฉพาะของตัวเอง ตามขอบเขตบริการ) · หมดเวลา/รับยอดแล้ว ⇒ NOT_PAY_NOW
    let payPanel = null;
    if (b.payMethod === "PAY_NOW" && b.status === "HOLD") {
      const pr = await withAgentToken(req, (t) => portalPay(t, { shopSlug: slug, code }));
      const pv = pr.ok && pr.pay ? (pr.pay as PayView) : null;
      payPanel = pv ? (
        <PayPanel shop={slug} kind="booking" pay={pv} tz={pr.ok ? pr.tz : b.tz} qr={await qrSvgDataUrl(pv.payload)} openCount={null} refreshHref={here} />
      ) : pr.ok ? (
        <PayBlockBox shop={slug} kind="booking" block={pr.block ?? "OTHER"} retryHref={here} />
      ) : (
        <Bar tone="dg" icon="!" title={tr("pay.bookingFail")} />
      );
    }
    return (
      <>
        <PortalHead back={list} backLabel={tr("common.back")} title={bookingHeadTitle(b, locale)} sub={`${b.shopContact.name} · ${tr("bk.shopTime")}`} />
        <main className="pg">
          <PortalBooking shop={slug} b={b} isNew={isNew} payPanel={payPanel} />
        </main>
      </>
    );
  },
  { public: true },
);

type Tr = ((key: string, values?: Record<string, string | number>) => string) & Parameters<typeof missingList>[0];

/** ฟอร์มผู้เดินทางหนึ่งคน (F4–F10): แถวเห็นเต็ม = ช่องตามสเปกของสินค้า · แถวเห็นจำกัด = ชื่อ/สถานะ/ช่องที่ขาด + โรงแรม */
function PaxScreen(p: { shop: string; code: string; here: string; b: BookingDetailView; x: PaxView; tr: Tr }) {
  const { x, b, tr } = p;
  const closed = x.editable === "NONE";
  const initial: PaxFormInitial = {};
  const shown = x.view === "FULL" ? (b.fields ?? {}) : { pickupHotel: "OPTIONAL" };
  // MINOR-2: ส่งเข้า client เฉพาะค่าของช่องที่ฟอร์มแสดง (ช่อง OFF ไม่ไปถึง RSC payload)
  for (const k of FORM_KEYS) {
    if (!(k in shown)) continue;
    const v = (x as Record<string, unknown>)[k];
    initial[k] = typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
  }
  const fields: PaxFormFields = x.view === "FULL" ? { ...(b.fields ?? {}) } : { pickupHotel: "OPTIONAL" };
  const dobMasked = x.view === "FULL" && x.dob ? `${x.dob.slice(0, 4)}-••-••` : null;
  const fs = (s: string) => tr(`bd.fs.${["PENDING", "SUBMITTED", "NEEDS_FIX", "VERIFIED"].includes(s) ? s : "PENDING"}`);
  const fixKey = x.fixReason && (FIX_REASONS as readonly string[]).includes(x.fixReason) ? x.fixReason : "OTHER";
  return (
    <>
      {closed ? <Bar tone="mu" icon="i" title={tr("bd.closed")} /> : null}
      {x.formStatus === "NEEDS_FIX" ? (
        <Bar tone="dg" icon="!" title={tr("px.fix.title")}>
          {tr(`px.fix.${fixKey}`)}
        </Bar>
      ) : null}
      {x.view === "LIMITED" ? (
        <>
          <Bar tone="mu" icon="i" title={tr("px.limited")}>
            {tr("px.limitedLead")}
          </Bar>
          <section className="mcd" style={{ gap: 0 }}>
            <div className="rst">
              <span className="k">{tr("px.name")}</span>
              <b>{x.fullName.trim() || tr("bd.empty")}</b>
            </div>
            <div className="rst">
              <span className="k">{tr("px.status")}</span>
              <span className={`chip ${x.formStatus === "VERIFIED" ? "ink" : x.formStatus === "NEEDS_FIX" ? "dg" : ""}`}>{fs(x.formStatus)}</span>
            </div>
            <div className="rst">
              <span className="k" style={{ flex: "none" }}>
                {tr("px.stillMissing")}
              </span>
              <span className="mu2" style={{ flex: 1, minWidth: 0, textAlign: "right", overflowWrap: "anywhere" }}>{x.missing.length ? missingList(tr, x.missing) : tr("px.none")}</span>
            </div>
          </section>
        </>
      ) : null}
      <PaxForm
        shop={p.shop}
        code={p.code}
        passengerId={x.passengerId}
        rev={x.rev}
        mode={x.view}
        editable={x.editable}
        fields={fields}
        initial={x.view === "FULL" ? initial : { pickupHotel: initial.pickupHotel ?? "" }}
        dobMasked={dobMasked}
        docMasked={x.view === "FULL" ? (x.docMasked ?? null) : null}
        backHref={p.here}
        extra={x.view === "FULL" ? <SelfSection x={x} tr={tr} /> : undefined}
      />
    </>
  );
}

function SelfSection(p: { x: PaxView; tr: Tr }) {
  const { x, tr } = p;
  const h = x.health && ["NOT_REQUIRED", "MISSING", "PROVIDED"].includes(x.health) ? x.health : "MISSING";
  const w = x.waiver && ["NOT_REQUIRED", "MISSING", "SIGNED", "NEEDS_RESIGN"].includes(x.waiver.status) ? x.waiver.status : "MISSING";
  const files = (x.documents ?? []).filter((d) => !d.deleted).length;
  return (
    <section className="mcd" style={{ gap: 0 }}>
      <b className="fl" style={{ marginBottom: 2 }}>
        {tr("px.g.self")}
      </b>
      <div className="rst">
        <span className="k">{tr("px.health.label")}</span>
        <span className={`chip${h === "NOT_REQUIRED" ? " mu" : ""}`}>{tr(`px.health.${h}`)}</span>
      </div>
      <div className="rst">
        <span className="k">{tr("px.waiver.label")}</span>
        <span className={`chip${w === "NOT_REQUIRED" ? " mu" : w === "SIGNED" ? " ink" : ""}`}>{tr(`px.waiver.${w}`)}</span>
      </div>
      <div className="rst">
        <span className="k">{tr("px.files")}</span>
        <span className="mu2">{files ? tr("px.filesN", { n: files }) : tr("px.filesNo")}</span>
      </div>
      <p className="mu2" style={{ paddingTop: 6 }}>
        {tr("px.selfLead")}
      </p>
    </section>
  );
}
