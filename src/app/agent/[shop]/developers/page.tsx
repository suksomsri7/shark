// /agent/[shop]/developers — นักพัฒนา: คีย์ API ของเอเจนซี่ (RUN TRIPS A2.4 รอบ b-จอ · ใบ A2.4 §3.4 §10 · ต้นแบบ /agent/[shop]/logo ฟอร์มเดียว + รายการแบบ links)
// 🔴 OWNER/ADMIN + สวิตช์ agency.api.enabled ของบัญชีเปิด เท่านั้น — บทบาทอื่น · สวิตช์ปิด · ประตูไม่ผ่าน ⇒ notFound() รูปเดียว (หน้า/ทางเข้าไม่แสดง)
// 🔴 หน้า GET อ่านอย่างเดียว (portalApiKeys) · ไม่มีคีย์ดิบใน HTML ของหน้า — คีย์ดิบมาจากผลของ server action ครั้งเดียว อยู่ในสถานะของจอจนปิดกล่อง
//    สร้าง/เพิกถอน = server action (actions.ts) ที่ส่งต่อบริการ — บริการตรวจบทบาท/สวิตช์/บัญชีซ้ำฝั่งเซิร์ฟเวอร์ทุกครั้ง
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { portalApiKeys } from "@/lib/platform/agent-auth";
import { agentPage, agentPlatformOrigin, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { ymdOfIso, timeOf } from "@/components/agent/portal-format";
import { Note } from "@/components/agent/ui";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { PortalHead, PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";
import { dateY } from "../../_ui/portal-desk";
import { ApiGuide, PortalApiKeys, type ApiKeyView } from "../../_ui/portal-api-keys";

export const metadata: Metadata = AGENT_METADATA;

const MANAGERS = new Set(["OWNER", "ADMIN"]);
type KeyRow = { id: string; name: string; last4: string; createdAt: string; expiresAt: string | null; lastUsedAt: string | null; revoked: boolean };

export default agentPage(
  async ({ req: maybe, params }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const here = `/agent/${slug}/developers`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    if (!MANAGERS.has(g.scope.role)) notFound();
    const r = await withAgentToken(req, (t) => portalApiKeys(t, { shopSlug: slug }));
    // บริการตัดสินซ้ำ: บทบาท (FORBIDDEN) · ประตู (NOT_FOUND) · สวิตช์ปิด (enabled:false) ⇒ ไม่พบ
    if (!r.ok && (r.code === "NOT_FOUND" || r.code === "FORBIDDEN")) notFound();
    if (r.ok && r.enabled !== true) notFound();
    const tr = await getTranslations("agent.portal");
    const locale = await getLocale();
    const now = Date.now();
    const day = (iso: string | null) => (iso ? dateY(ymdOfIso(iso), locale) : "");
    const keys: ApiKeyView[] = r.ok
      ? (r.keys as KeyRow[]).map((k) => ({
          id: k.id,
          name: k.name,
          last4: k.last4,
          created: day(k.createdAt),
          expires: day(k.expiresAt),
          lastUsed: k.lastUsedAt ? `${day(k.lastUsedAt)} ${timeOf(k.lastUsedAt)}` : null,
          status: k.revoked ? "REVOKED" : k.expiresAt && Date.parse(k.expiresAt) <= now ? "EXPIRED" : "ACTIVE",
        }))
      : [];
    const base = `${agentPlatformOrigin() ?? ""}/api/v1/agent/${slug}`;
    return (
      <>
        <PortalHead back={`/agent/${slug}`} backLabel={tr("common.back")} title={tr("dev.title")} sub={g.shop.name} />
        <main className="pg pp" data-testid="agent-dev">
          {r.ok ? (
            <>
              <Note>{tr("dev.about", { shop: g.shop.name })}</Note>
              <PortalApiKeys shop={slug} keys={keys} max={typeof r.max === "number" ? r.max : 5} />
              <ApiGuide base={base} />
            </>
          ) : (
            <PortalLoadFail code={r.code} retryAfterSec={r.retryAfterSec} href={here} backHref={`/agent/${slug}`} backLabel={tr("dev.backHome")} />
          )}
        </main>
        <PortalTabs shop={slug} on={null} />
      </>
    );
  },
  { public: true },
);
