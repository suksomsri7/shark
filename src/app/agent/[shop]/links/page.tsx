// /agent/[shop]/links — ง · ผลของลิงก์ขายของฉัน (RUN TRIPS A2.1 รอบ b · ภาพ 04 ง · อ่านอย่างเดียว)
// 🔴 portalLinkResults: ลิงก์ของบัญชีนี้เท่านั้น (SALES = ลิงก์ของตัวเอง) · ไม่มีชื่อลูกค้า · สร้าง/เพิกถอน/ตั้งค่าลิงก์ = ร้านทำให้ (OQ151) ⇒ จอไม่มีสวิตช์
//    ช่วง = วันเดินทาง: ?r=past (30 วันที่ผ่านมา · ค่าเริ่ม) | next (90 วันข้างหน้า)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { portalLinkResults } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { addDays, todayYmd } from "@/components/agent/portal-format";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { one } from "../../_lib/portal";
import { PortalLinks, type LinkView, type LinkRowView } from "../../_ui/portal-links";
import { PortalHead, PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const next = one((await searchParams).r) === "next";
    const here = `/agent/${slug}/links`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const today = todayYmd();
    const from = next ? addDays(today, 1) : addDays(today, -30);
    const to = next ? addDays(today, 90) : today;
    const r = await withAgentToken(req, (t) => portalLinkResults(t, { shopSlug: slug, from, to }));
    if (!r.ok && r.code === "NOT_FOUND") notFound();
    return (
      <>
        <PortalHead back={`/agent/${slug}`} backLabel={tr("common.back")} title={tr("links.title")} sub={g.shop.name} />
        <main className="pg pp">
          {r.ok ? (
            <PortalLinks shop={slug} next={next} from={from} to={to} links={r.links as LinkView[]} rows={r.rows as LinkRowView[]} urls={r.urls} sales={g.scope.role === "SALES"} />
          ) : (
            <PortalLoadFail code={r.code} retryAfterSec={r.retryAfterSec} href={here} backHref={`/agent/${slug}`} backLabel={tr("links.backHome")} />
          )}
        </main>
        <PortalTabs shop={slug} on={null} />
      </>
    );
  },
  { public: true },
);
