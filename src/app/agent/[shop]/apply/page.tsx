// /agent/[shop]/apply — สมัครเป็นเอเจนซี่ของร้าน (RUN TRIPS A1.2b รอบ b · C5 · C20) · ต้องเข้าระบบ · เจ้าของ/ผู้ดูแลเท่านั้น (บริการตัดสินซ้ำ)
// มีแถวกับร้านนี้แล้ว (ACTIVE/PENDING/INVITED) ⇒ ไปหน้าร้าน · ชื่อร้าน: จากแถวของตัวเองถ้ามี ไม่งั้นแสดง slug (ไม่มีบริการอ่านชื่อร้านก่อนสมัคร)
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { myAgentAccounts } from "@/lib/platform/agent-auth";
import { agentPage, withAgentToken } from "@/lib/platform/agent-web";
import { StateBox } from "@/components/agent/ui";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, portalLoginHref, shopSlugOf } from "../../_lib/need";
import { AgentTop } from "../../_ui/agent-top";
import { ApplyForm } from "../../_ui/apply";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const req = await needAgent(maybe, `/agent/${slug}/apply`);
    const mine = await withAgentToken(req, (t) => myAgentAccounts(t));
    const hit = mine.ok ? mine.items.find((i) => i.shopSlug === slug) : undefined;
    if (hit && (hit.status === "ACTIVE" || hit.status === "PENDING" || hit.status === "INVITED")) redirect(`/agent/${encodeURIComponent(slug)}`);
    const shopName = hit?.shopName ?? slug;
    const t = await getTranslations("agent");
    const manager = req.me.role === "OWNER" || req.me.role === "ADMIN";
    return (
      <>
        <AgentTop me={req.me} />
        <main className="pg">
          {manager ? (
            <ApplyForm slug={slug} shopName={shopName} portalHref={portalLoginHref()} />
          ) : (
            <section className="mcd">
              <StateBox
                mark="!"
                tone="wn"
                title={t("state.roleTitle")}
                lead={t("state.roleLead", { role: t(`roles.${req.me.role === "SALES" ? "SALES" : "ACCOUNTING"}`), agency: req.me.identity.displayName })}
              />
              <Link className="inbtn gh" href="/agent">
                {t("common.goShops")}
              </Link>
            </section>
          )}
        </main>
      </>
    );
  },
  { public: true },
);
