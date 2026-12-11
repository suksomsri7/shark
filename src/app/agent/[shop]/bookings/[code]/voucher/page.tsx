// /agent/[shop]/bookings/[code]/voucher — ช · วอเชอร์ฉบับเอเจนซี่ (RUN TRIPS A2.2 รอบ b · ภาพ 04ช G1–G7 G10)
//   ?lang=th|en = ภาษาของตัววอเชอร์ (ค่าเริ่ม = ภาษาจอ · Q8) · พิมพ์/บันทึก PDF = กล่องพิมพ์ของเบราว์เซอร์ (@media print · A5 หน้าเดียว)
// 🔴 เรียกบริการ portalVoucher ตัวเดียว (ไม่มีเงินโดยโครงสร้าง · ไม่บอกเวลาโอน Q6) · ไม่พบ/ไม่ใช่ของบัญชี ⇒ ข้อความ "ไม่พบการจองนี้"
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createTranslator } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { portalVoucher } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { StateBox } from "@/components/agent/ui";
import thAgent from "@/messages/th/agent.json";
import enAgent from "@/messages/en/agent.json";
import { AGENT_METADATA } from "../../../../_lib/meta";
import { needAgent, shopSlugOf } from "../../../../_lib/need";
import { one } from "../../../../_lib/portal";
import { AgentTop } from "../../../../_ui/agent-top";
import { PortalHead, PortalTabs } from "../../../../_ui/portal-nav";
import { PortalLoadFail } from "../../../../_ui/portal-states";
import { PrintButton } from "../../../../_ui/portal-print";
import { VoucherCard, type VoucherView } from "../../../../_ui/portal-voucher";

export const metadata: Metadata = AGENT_METADATA;

const CODE_RE = /^[A-Za-z0-9_-]{1,40}$/;
const MANAGERS = new Set(["OWNER", "ADMIN"]);

/** ตัวแปลข้อความวอเชอร์ของภาษาที่ขอ (ไม่ผูกภาษาจอ) */
function voucherT(lang: "th" | "en"): (key: string, values?: Record<string, string | number>) => string {
  const tv = createTranslator({ locale: lang, messages: { agent: lang === "en" ? enAgent : thAgent }, namespace: "agent.portal.vc" } as never) as unknown as (key: string, values?: Record<string, string | number>) => string;
  return tv;
}

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const prm = await params;
    const slug = shopSlugOf(prm.shop);
    if (!slug) notFound();
    const sp = await searchParams;
    const want = one(sp.lang);
    let raw = "";
    try {
      raw = typeof prm.code === "string" ? decodeURIComponent(prm.code) : "";
    } catch {
      raw = "";
    }
    const code = CODE_RE.test(raw) ? raw : "";
    const detail = `/agent/${slug}/bookings/${code}`;
    const here = `${detail}/voucher`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const tl = await getTranslations("agent.lang");
    const screen = (await getLocale()) === "en" ? "en" : "th";
    const lang: "th" | "en" = want === "en" || want === "th" ? want : screen;
    const r = code ? await withAgentToken(req, (t) => portalVoucher(t, { shopSlug: slug, code, lang })) : ({ ok: false as const, code: "NOT_FOUND" } as const);
    if (!r.ok) {
      return (
        <>
          <AgentTop me={req.me} />
          <main className="pg pp">
            {r.code === "NOT_FOUND" ? (
              <>
                <StateBox mark="?" tone="nu" title={tr("bk.notFound")} />
                <Link className="inbtn gh" href={`/agent/${slug}/bookings`}>
                  {tr("bk.toList")}
                </Link>
              </>
            ) : (
              <PortalLoadFail code={r.code} retryAfterSec={"retryAfterSec" in r ? r.retryAfterSec : undefined} href={here} backHref={detail} backLabel={tr("vc.back")} />
            )}
          </main>
          <PortalTabs shop={slug} on="bookings" />
        </>
      );
    }
    const v = r.voucher as VoucherView;
    const manager = MANAGERS.has(g.scope.role);
    const tv = voucherT(lang); // ป้าย "ไม่มีราคา" ตามภาษาของวอเชอร์ (ส่งต่อให้ลูกค้าในภาษานั้น)
    return (
      <>
        <AgentTop me={req.me} />
        <PortalHead back={detail} backLabel={tr("vc.back")} title={tr("vc.title", { code: v.code })} sub={tv("noPrice")} />
        <main className="pg pp">
          <div className="vtool">
            <span className="seg" role="group" aria-label={tr("vc.langLabel")}>
              <Link href={`${here}?lang=th`} aria-current={lang === "th" ? "page" : undefined} lang="th">
                {tl("th")}
              </Link>
              <Link href={`${here}?lang=en`} aria-current={lang === "en" ? "page" : undefined} lang="en">
                {tl("en")}
              </Link>
            </span>
            <span className="grow" style={{ flex: 1 }} />
            <PrintButton label={tr("vc.print")} disabled={v.state === "NOT_YET"} />
          </div>
          <VoucherCard v={v} lang={lang} tv={tv} />
          <p className="mu2 noprint">{tr("vc.printHint")}</p>
          <Link className="lnk noprint" href={`/agent/${slug}/logo`} style={{ alignSelf: "flex-start" }}>
            {tr("vc.logoLink")}
            {manager ? ` · ${tr("vc.logoChange")}` : ""}
          </Link>
        </main>
        <PortalTabs shop={slug} on="bookings" />
      </>
    );
  },
  { public: true },
);
