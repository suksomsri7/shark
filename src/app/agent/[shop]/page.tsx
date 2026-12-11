// /agent/[shop] — หน้าของร้านในพอร์ทัล (RUN TRIPS A1.2b รอบ b)
//   ACTIVE ⇒ หน้าแรกพอร์ทัล = ก · สรุปของฉัน (A2.1b · portalHome ผ่าน requireAgentShop = agentScope สด) + แถบล่าง · PENDING ⇒ C21 · INVITED (เชิญด้วยรหัส) ⇒ C7 ตอบรับ
//   อื่นทั้งหมด (ไม่มีร้าน · ไม่มีบัญชี · ร้านระงับ · ปิด · slug ตัวพิมพ์ต่าง/รูปผิด) ⇒ notFound() จอเดียวกัน (C22 · H5)
// 🔴 สถานะมาจาก myAgentAccounts ของตัวเองเท่านั้น (ไม่บอกอะไรเกี่ยวกับร้านที่ไม่มีบัญชี) · หน้า GET ไม่เขียน
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AGENT_AUTH_LIMITS, myAgentAccounts, portalAlerts, portalHome } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../_lib/meta";
import { needAgent, portalLoginHref, shopSlugOf } from "../_lib/need";
import { AgentTop } from "../_ui/agent-top";
import { PortalHome, type HomeData } from "../_ui/portal-home";
import { PortalHead, PortalTabs } from "../_ui/portal-nav";
import { AlertRows, AlertsCard, type AlertView } from "../_ui/portal-alerts";
import { getTranslations } from "next-intl/server";
import { PortalLoadFail } from "../_ui/portal-states";
import { one } from "../_lib/portal";
import { InviteScreen } from "../_ui/invite";
import { PendingScreen } from "../_ui/pending";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const sp = await searchParams;
    const period = one(sp.period) === "YEAR" ? "YEAR" : "MONTH";
    const allAlerts = one(sp.alerts) === "all";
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
      // A2.2b H1–H3: ฟีดแจ้งเตือนอ่านคู่กับสรุป · ล้ม ⇒ ไม่บล็อกหน้า (บรรทัดเล็ก) · ฝ่ายบัญชีได้รายการว่าง ⇒ ไม่มีการ์ด
      const [home, al] = await Promise.all([
        allAlerts ? Promise.resolve(null) : withAgentToken(req, (t) => portalHome(t, { shopSlug: slug, period })),
        withAgentToken(req, (t) => portalAlerts(t, { shopSlug: slug })),
      ]);
      const tr = await getTranslations("agent.portal");
      if (al.ok === false && al.code === "NOT_FOUND") notFound();
      const alerts = al.ok ? { items: al.items as AlertView[], tz: al.tz } : null;
      if (allAlerts) {
        return (
          <>
            <PortalHead back={`/agent/${slug}`} backLabel={tr("common.back")} title={tr("al.title")} sub={`${g.shop.name} · ${tr("bk.shopTime")}`} />
            <main className="pg pp">
              {alerts ? (
                alerts.items.length ? (
                  <section className="mcd" style={{ gap: 0 }}>
                    <AlertRows shop={slug} items={alerts.items} tz={alerts.tz} />
                  </section>
                ) : (
                  <p className="mu2">{tr("home.todoNone")}</p>
                )
              ) : (
                <p className="mu2">{tr("al.fail")}</p>
              )}
              <p className="mu2">{tr("al.foot")}</p>
            </main>
            <PortalTabs shop={slug} on="home" />
          </>
        );
      }
      if (!home) notFound();
      if (!home.ok && home.code === "NOT_FOUND") notFound();
      const card = alerts ? <AlertsCard shop={slug} items={alerts.items} tz={alerts.tz} /> : <p className="mu2">{tr("al.fail")}</p>;
      return (
        <>
          <AgentTop me={req.me} />
          <main className="pg pp">
            {home.ok ? (
              <PortalHome shop={slug} shopName={g.shop.name} role={g.scope.role} data={home as unknown as HomeData} alerts={card} />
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
