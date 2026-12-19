// /agent/[shop]/media — คลังสื่อการขาย (RUN TRIPS A2.4 รอบ a · ใบ A2.4-current §2 ข้อ 12 · ต้นแบบ /agent/[shop]/links)
// 🔴 portalMedia: ทุกบทบาท · สื่อของร้านใน URL เท่านั้น · ?p=<สินค้า> กรอง (ค่าผิดรูป ⇒ ไม่กรอง) · ร้านอัปโหลด/แก้/ลบที่จอร้าน (เอเจนซี่อ่านอย่างเดียว)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { portalMedia } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { one } from "../../_lib/portal";
import { PortalMedia, type MediaProductView, type MediaView } from "../../_ui/portal-media";
import { PortalHead, PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";

export const metadata: Metadata = AGENT_METADATA;
const PID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const raw = one((await searchParams).p);
    const productId = raw && PID_RE.test(raw) ? raw : null;
    const here = `/agent/${slug}/media`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const r = await withAgentToken(req, (t) => portalMedia(t, { shopSlug: slug, ...(productId ? { productId } : {}) }));
    if (!r.ok && r.code === "NOT_FOUND") notFound();
    return (
      <>
        <PortalHead back={`/agent/${slug}`} backLabel={tr("common.back")} title={tr("media.title")} sub={g.shop.name} />
        <main className="pg pp">
          {r.ok ? (
            <PortalMedia shop={slug} items={r.items as MediaView[]} products={r.products as MediaProductView[]} productId={productId} />
          ) : (
            <PortalLoadFail code={r.code} retryAfterSec={r.retryAfterSec} href={here} backHref={`/agent/${slug}`} backLabel={tr("media.backHome")} />
          )}
        </main>
        <PortalTabs shop={slug} on={null} />
      </>
    );
  },
  { public: true },
);
