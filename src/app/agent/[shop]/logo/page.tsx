// /agent/[shop]/logo — โลโก้บนวอเชอร์ (RUN TRIPS A2.2 รอบ b · ภาพ 04ช G8 G9 · Q3: ผูกบัญชีเอเจนซี่ของร้านนี้)
// 🔴 portalLogo อ่าน (ทุกบทบาท) · ฟอร์มตั้งโลโก้เฉพาะเจ้าของ/ผู้ดูแล (บทบาทอื่น ⇒ ดูอย่างเดียว + บอกว่าใครตั้งได้) · ไม่มีทางลบโลโก้ (D10)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { portalLogo } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { initials } from "@/components/agent/format";
import { Note } from "@/components/agent/ui";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { PortalHead, PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";
import { LogoForm } from "../../_ui/portal-logo";

export const metadata: Metadata = AGENT_METADATA;

const MANAGERS = new Set(["OWNER", "ADMIN"]);

export default agentPage(
  async ({ req: maybe, params }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const here = `/agent/${slug}/logo`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const r = await withAgentToken(req, (t) => portalLogo(t, { shopSlug: slug }));
    if (!r.ok && r.code === "NOT_FOUND") notFound();
    const agency = req.me.identity.displayName;
    const url = r.ok ? r.url : null;
    const logo = (box: "lgbox" | "vlg") =>
      url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" width={88} height={88} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      ) : box === "lgbox" ? (
        tr("logo.none")
      ) : (
        initials(agency)
      );
    return (
      <>
        <PortalHead back={`/agent/${slug}`} backLabel={tr("common.back")} title={tr("logo.title")} sub={tr("logo.shopOnly", { shop: g.shop.name })} />
        <main className="pg pp">
          {r.ok ? (
            <>
              <div className="lgrow">
                <span className="lgbox" style={url ? { borderStyle: "solid" } : undefined}>
                  {logo("lgbox")}
                </span>
                <span className="i">
                  <b>{url ? tr("logo.current") : tr("logo.none")}</b>
                  {url ? null : <span className="mu2">{tr("logo.noLogoLead")}</span>}
                </span>
              </div>
              {MANAGERS.has(g.scope.role) ? <LogoForm shop={slug} /> : <Note>{tr("logo.viewOnly")}</Note>}
              <div className="mcd" style={{ gap: 8 }}>
                <div className="vh" style={{ display: "flex", gap: 12, alignItems: "center", minWidth: 0 }}>
                  <span className={url ? "vlg" : "vlg tx"}>{logo("vlg")}</span>
                  <span style={{ minWidth: 0 }}>
                    <span className="mu2" style={{ letterSpacing: ".12em" }}>
                      VOUCHER
                    </span>
                    <b style={{ display: "block", overflowWrap: "anywhere" }}>{agency}</b>
                  </span>
                </div>
              </div>
            </>
          ) : (
            <PortalLoadFail code={r.code} retryAfterSec={r.retryAfterSec} href={here} backHref={`/agent/${slug}`} backLabel={tr("bd.toHome")} />
          )}
        </main>
        <PortalTabs shop={slug} on={null} />
      </>
    );
  },
  { public: true },
);
