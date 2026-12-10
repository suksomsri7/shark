// /agent/[shop] — หน้าของร้านในพอร์ทัล (RUN TRIPS A1.2b รอบ b)
//   ACTIVE ⇒ หน้าแรกพอร์ทัล = ก · สรุปของฉัน (A2.1b · portalHome ผ่าน requireAgentShop = agentScope สด) + แถบล่าง · PENDING ⇒ C21 · INVITED (เชิญด้วยรหัส) ⇒ C7 ตอบรับ
//   อื่นทั้งหมด (ไม่มีร้าน · ไม่มีบัญชี · ร้านระงับ · ปิด · slug ตัวพิมพ์ต่าง/รูปผิด) ⇒ notFound() จอเดียวกัน (C22 · H5)
// 🔴 สถานะมาจาก myAgentAccounts ของตัวเองเท่านั้น (ไม่บอกอะไรเกี่ยวกับร้านที่ไม่มีบัญชี) · หน้า GET ไม่เขียน
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AGENT_AUTH_LIMITS, myAgentAccounts, portalHome } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../_lib/meta";
import { needAgent, portalLoginHref, shopSlugOf } from "../_lib/need";
import { AgentTop } from "../_ui/agent-top";
import { PortalHome, type HomeData } from "../_ui/portal-home";
import { PortalTabs } from "../_ui/portal-nav";
import { PortalLoadFail } from "../_ui/portal-states";
import { one } from "../_lib/portal";
import { InviteScreen } from "../_ui/invite";
import { PendingScreen } from "../_ui/pending";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const period = one((await searchParams).period) === "YEAR" ? "YEAR" : "MONTH";
    const req = await needAgent(maybe, `/agent/${slug}`);
    const mine = await withAgentToken(req, (t) => myAgentAccounts(t));
    if (!mine.ok && mine.code === "FORBIDDEN") redirect("/agent/login");
    if (!mine.ok) throw new Error("AGENT_SHOPS_UNAVAILABLE");
    const item = mine.items.find((i) => i.shopSlug === slug && (i.status === "ACTIVE" || i.status === "PENDING" || i.status === "INVITED"));
    if (!item) notFound();
    const manager = req.me.role === "OWNER" || req.me.role === "ADMIN";
    let body;
    if (item.status === "ACTIVE") {
      const g = await requireAgentShop(slug);
      const home = await withAgentToken(req, (t) => portalHome(t, { shopSlug: slug, period }));
      if (!home.ok && home.code === "NOT_FOUND") notFound();
      return (
        <>
          <AgentTop me={req.me} />
          <main className="pg pp">
            {home.ok ? (
              <PortalHome shop={slug} shopName={g.shop.name} role={g.scope.role} data={home as unknown as HomeData} />
            ) : (
              <PortalLoadFail code={home.code} retryAfterSec={home.retryAfterSec} href={`/agent/${slug}`} />
            )}
          </main>
          <PortalTabs shop={slug} on="home" />
        </>
      );
    } else if (item.status === "PENDING") body = <PendingScreen slug={slug} shopName={item.shopName} canWithdraw={manager} portalHref={portalLoginHref()} />;
    else
      body = (
        <InviteScreen
          slug={slug}
          shopName={item.shopName}
          me={{ agency: req.me.identity.displayName, code: req.me.identity.publicCode, role: req.me.role }}
          ttlMin={AGENT_AUTH_LIMITS.codeTtlMin}
          portalHref={portalLoginHref()}
          viaLink={false}
        />
      );
    return (
      <>
        <AgentTop me={req.me} />
        <main className="pg">{body}</main>
      </>
    );
  },
  { public: true },
);
