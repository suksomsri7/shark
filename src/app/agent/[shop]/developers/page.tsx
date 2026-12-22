// /agent/[shop]/developers — นักพัฒนา: คีย์ API + webhook ของเอเจนซี่ (RUN TRIPS A2.4 รอบ b-จอ + c2 · ใบ A2.4 §3.4 §4.5 §10)
// 🔴 OWNER/ADMIN + สวิตช์ agency.api.enabled หรือ agency.webhook.enabled ของบัญชีเปิด — บทบาทอื่น · ปิดทั้งคู่ · ประตูไม่ผ่าน ⇒ notFound() รูปเดียว
//    แสดงเฉพาะส่วนที่สวิตช์ของมันเปิด (ปิดอยู่แต่มีคีย์/ฮุคเดิม = ไม่แสดง)
// 🔴 หน้า GET อ่านอย่างเดียว · ไม่มีคีย์ดิบ/รหัสลับใน HTML ของหน้า — มาจากผลของ server action ครั้งเดียว อยู่ในสถานะของจอจนปิดกล่อง
//    เขียนทุกอย่าง = server action (actions.ts) ที่ส่งต่อบริการ — บริการตรวจบทบาท/สวิตช์/บัญชีซ้ำฝั่งเซิร์ฟเวอร์ทุกครั้ง
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { portalApiKeys, portalWebhooks } from "@/lib/platform/agent-auth";
import { agentPage, agentPlatformOrigin, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { ymdOfIso, timeOf } from "@/components/agent/portal-format";
import { Note } from "@/components/agent/ui";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, portalLoginHref, shopSlugOf } from "../../_lib/need";
import { DevLockProvider } from "../../_ui/dev-lock";
import { PortalHead, PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";
import { dateY } from "../../_ui/portal-desk";
import { ApiGuide, PortalApiKeys, type ApiKeyView } from "../../_ui/portal-api-keys";
import { PortalWebhooks, WebhookGuide, type WebhookView } from "../../_ui/portal-webhooks";

export const metadata: Metadata = AGENT_METADATA;

const MANAGERS = new Set(["OWNER", "ADMIN"]);
type KeyRow = { id: string; name: string; last4: string; createdAt: string; expiresAt: string | null; lastUsedAt: string | null; usable: boolean; whyNot: "REVOKED" | "EXPIRED" | "CREATOR" | null };

export default agentPage(
  async ({ req: maybe, params }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const here = `/agent/${slug}/developers`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    if (!MANAGERS.has(g.scope.role)) notFound();
    const [k, w] = await Promise.all([withAgentToken(req, (t) => portalApiKeys(t, { shopSlug: slug })), withAgentToken(req, (t) => portalWebhooks(t, { shopSlug: slug }))]);
    // บริการตัดสินซ้ำ: บทบาท (FORBIDDEN) · ประตู (NOT_FOUND) · สวิตช์ปิดทั้งคู่ ⇒ ไม่พบ
    for (const r of [k, w]) if (!r.ok && (r.code === "NOT_FOUND" || r.code === "FORBIDDEN")) notFound();
    if (k.ok && w.ok && !k.enabled && !w.enabled) notFound();
    const fail = !k.ok ? k : !w.ok ? w : null;
    const tr = await getTranslations("agent.portal");
    const locale = await getLocale();
    const day = (iso: string | null) => (iso ? dateY(ymdOfIso(iso), locale) : "");
    const dayTime = (iso: string | null) => (iso ? `${day(iso)} ${timeOf(iso)}` : null);
    const keys: ApiKeyView[] = k.ok
      ? (k.keys as KeyRow[]).map((x) => ({
          id: x.id,
          name: x.name,
          last4: x.last4,
          created: day(x.createdAt),
          expires: day(x.expiresAt),
          lastUsed: dayTime(x.lastUsedAt),
          status: x.usable ? "ACTIVE" : (x.whyNot ?? "EXPIRED"),
        }))
      : [];
    const hooks: WebhookView[] = w.ok
      ? w.hooks.map((x) => ({
          id: x.id,
          url: x.url,
          events: x.events,
          status: x.active ? "ACTIVE" : x.disabledAt ? "SYSTEM" : "OFF",
          failCount: x.failCount,
          lastDelivered: dayTime(x.lastDeliveredAt),
          created: day(x.createdAt),
        }))
      : [];
    const base = `${agentPlatformOrigin() ?? ""}/api/v1/agent/${slug}`;
    return (
      <>
        <PortalHead back={`/agent/${slug}`} backLabel={tr("common.back")} title={tr("dev.title")} sub={g.shop.name} />
        <main className="pg pp" data-testid="agent-dev">
          {fail || !k.ok || !w.ok ? (
            <PortalLoadFail code={fail?.code ?? ""} retryAfterSec={fail?.retryAfterSec} href={here} backHref={`/agent/${slug}`} backLabel={tr("dev.backHome")} />
          ) : (
            <DevLockProvider>
              {k.enabled ? (
                <>
                  <Note>{tr("dev.about", { shop: g.shop.name })}</Note>
                  <PortalApiKeys shop={slug} keys={keys} max={typeof k.max === "number" ? k.max : 5} portalHref={portalLoginHref()} />
                  <ApiGuide base={base} />
                </>
              ) : null}
              {w.enabled ? (
                <>
                  <PortalWebhooks shop={slug} hooks={hooks} events={[...w.events]} max={w.max} portalHref={portalLoginHref()} />
                  <WebhookGuide />
                </>
              ) : null}
            </DevLockProvider>
          )}
        </main>
        <PortalTabs shop={slug} on={null} />
      </>
    );
  },
  { public: true },
);
