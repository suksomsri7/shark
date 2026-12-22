// /agent/[shop] — หน้าของร้านในพอร์ทัล (RUN TRIPS A1.2b รอบ b)
//   ACTIVE ⇒ หน้าแรกพอร์ทัล = ก · สรุปของฉัน (requireAgentShop = agentScope สด) + แถบล่าง · PENDING ⇒ C21 · INVITED (เชิญด้วยรหัส) ⇒ C7 ตอบรับ
//   A2.3 b1 (Q-1 Q-2 Q-3): หน้าเดียวสองโครง — portalDesk + portalTable + portalLogo ครั้งเดียวต่อคำขอ · < 1024 = PortalHome เดิมป้อนจาก portalDesk (.mb-only) ·
//   ≥ 1024 = หัวจอใหญ่ + KPI + ตารางการจอง/ส่งออก + การ์ดข้าง (.dk-only) · ตัวกรองตาราง ?s ?q ?from ?to ?c (ช่วงเกิน 92 วัน/กลับด้าน ⇒ ช่วงค่าเริ่ม + บอกเหตุ) · ?rng=1 เปิดกล่องช่วงวัน
//   อื่นทั้งหมด (ไม่มีร้าน · ไม่มีบัญชี · ร้านระงับ · ปิด · slug ตัวพิมพ์ต่าง/รูปผิด) ⇒ notFound() จอเดียวกัน (C22 · H5)
// 🔴 สถานะมาจาก myAgentAccounts ของตัวเองเท่านั้น (ไม่บอกอะไรเกี่ยวกับร้านที่ไม่มีบัญชี) · หน้า GET ไม่เขียน
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AGENT_AUTH_LIMITS, myAgentAccounts, portalAlerts, portalApiKeys, portalDesk, portalLogo, portalTable } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../_lib/meta";
import { needAgent, portalLoginHref, shopSlugOf } from "../_lib/need";
import { AgentTop } from "../_ui/agent-top";
import { PortalHome } from "../_ui/portal-home";
import { PortalDeskTop, PortalHead, PortalTabs } from "../_ui/portal-nav";
import { DeskQuota, PortalDesk, dateY, homeDataOfDesk, type DeskData } from "../_ui/portal-desk";
import { DeskChips, DeskTable, type DeskCounts, type DeskRow } from "../_ui/portal-desk-table";
import { DeskTools } from "../_ui/portal-desk-tools";
import { deskHref, type DeskQuery } from "../_ui/portal-desk-href";
import { BOOKING_FILTERS } from "../_ui/portal-bookings";
import { addDays, isYmd, todayYmd } from "@/components/agent/portal-format";
import { AlertRows, AlertsCard, type AlertView } from "../_ui/portal-alerts";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { PortalLoadFail } from "../_ui/portal-states";
import { one } from "../_lib/portal";
import { InviteScreen } from "../_ui/invite";
import { PendingScreen } from "../_ui/pending";

export const metadata: Metadata = AGENT_METADATA;

const CURSOR_RE = /^[A-Za-z0-9_=-]{1,400}$/;
const MAX_RANGE_DAYS = 92;
const spanOf = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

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
      const tr = await getTranslations("agent.portal");
      if (allAlerts) {
        // A2.2b H2: ?alerts=all = รายการแจ้งเตือนทั้งหมด (portalAlerts เดิม)
        const al = await withAgentToken(req, (t) => portalAlerts(t, { shopSlug: slug }));
        if (al.ok === false && al.code === "NOT_FOUND") notFound();
        const alerts = al.ok ? { items: al.items as AlertView[], tz: al.tz } : null;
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
      // ── ตัวกรองตาราง (กติกาเดียวกับ /bookings · MINOR-5 ของ A2.2) ──
      const s0 = one(sp.s);
      const f0 = one(sp.from), t0 = one(sp.to), c0 = one(sp.c);
      const query: DeskQuery = {
        s: (BOOKING_FILTERS as readonly string[]).includes(s0 ?? "") ? (s0 as string) : "ALL",
        q: (one(sp.q) ?? "").trim().slice(0, 64) || null,
        from: isYmd(f0) ? f0 : null,
        to: isYmd(t0) ? t0 : null,
      };
      let cursor = c0 && CURSOR_RE.test(c0) ? c0 : null;
      let rangeBadDays: number | null = null;
      if (query.from && query.to && (query.from > query.to || spanOf(query.from, query.to) > MAX_RANGE_DAYS)) {
        rangeBadDays = spanOf(query.from, query.to);
        query.from = null;
        query.to = null;
        cursor = null;
      }
      const tin = {
        shopSlug: slug,
        status: query.s as (typeof BOOKING_FILTERS)[number],
        ...(query.from ? { from: query.from } : {}),
        ...(query.to ? { to: query.to } : {}),
        ...(query.q ? { q: query.q } : {}),
        ...(cursor ? { cursor } : {}),
      };
      // TRIPS A2.4 b-จอ: ทางเข้า "นักพัฒนา" เฉพาะ OWNER/ADMIN + สวิตช์ API ของบัญชีเปิด (บทบาทอื่นไม่เรียก · ผลล้ม = ไม่แสดง)
      const devCall = g.scope.role === "OWNER" || g.scope.role === "ADMIN" ? withAgentToken(req, (t) => portalApiKeys(t, { shopSlug: slug })) : null;
      const [desk, tbl, logo, devKeys] = await Promise.all([
        withAgentToken(req, (t) => portalDesk(t, { shopSlug: slug, period })),
        withAgentToken(req, (t) => portalTable(t, tin)),
        withAgentToken(req, (t) => portalLogo(t, { shopSlug: slug })),
        devCall,
      ]);
      const dev = !!devKeys && devKeys.ok === true && devKeys.enabled === true;
      if (!desk.ok && desk.code === "NOT_FOUND") notFound();
      const role = g.scope.role;
      const logoUrl = logo.ok ? logo.url : null;
      if (!desk.ok) {
        return (
          <>
            <AgentTop me={req.me} />
            <PortalDeskTop shop={slug} role={role} agentName={req.me.identity.displayName} shopName={g.shop.name} logoUrl={logoUrl} me={req.me} on="home" />
            <main className="pg pp wd">
              <PortalLoadFail code={desk.code} retryAfterSec={desk.retryAfterSec} href={`/agent/${slug}`} />
            </main>
            <PortalTabs shop={slug} on="home" />
          </>
        );
      }
      const d = desk as unknown as DeskData;
      const today = todayYmd(new Date(), d.tz);
      const range = tbl.ok
        ? { from: tbl.range.from ?? addDays(today, -7), to: tbl.range.to ?? addDays(today, 60) }
        : { from: query.from ?? addDays(today, -7), to: query.to ?? addDays(today, 60) }; // ค่าเริ่มเดียวกับบริการ
      const locale = await getLocale();
      const rangeText = `${dateY(range.from, locale)} – ${dateY(range.to, locale)}`;
      const counts = tbl.ok && tbl.counts ? (tbl.counts as DeskCounts) : null;
      const here = deskHref(slug, { period, s: query.s, q: query.q, from: query.from, to: query.to, c: cursor });
      const table = (
        <section className="tsec" id="tbl" aria-labelledby="tbl-h">
          <div className="cdh">
            <h2 id="tbl-h">{tr("tbl.title")}</h2>
          </div>
          <DeskTools
            shop={slug}
            period={period}
            query={query}
            range={range}
            rangeText={rangeText}
            today={today}
            canExport={!!counts && counts.ALL > 0}
            openRange={one(sp.rng) === "1"}
            rangeBadDays={rangeBadDays}
          />
          {tbl.ok ? (
            <>
              <DeskChips shop={slug} period={period} query={query} counts={counts} />
              {query.s === "NAMES_MISSING" ? (
                <div className="note">
                  <span className="ic" aria-hidden="true">
                    i
                  </span>
                  <span>{tr("bk.namesNote")}</span>
                </div>
              ) : null}
              <DeskTable
                shop={slug}
                period={period}
                role={role}
                query={query}
                cursor={cursor}
                rows={tbl.items as DeskRow[]}
                counts={counts ?? { ALL: 0, HOLD: 0, ACTIVE: 0, NAMES_MISSING: 0, CANCELLED: 0 }}
                nextCursor={tbl.nextCursor}
                tz={tbl.tz}
                rangeText={rangeText}
              />
            </>
          ) : (
            <>
              <div className="note dg" role="alert">
                <span className="ic" aria-hidden="true">
                  !
                </span>
                <span>
                  <b>{tr("tbl.fail")}</b> {tr("tbl.failSub")}
                </span>
              </div>
              <div className="r">
                <a className="btn" href={here} style={{ fontWeight: 700, borderColor: "var(--ag-ink)" }}>
                  {tr("load.retry")}
                </a>
                <Link className="btn" href={`/agent/${slug}/bookings`}>
                  {tr("tbl.toList")}
                </Link>
              </div>
            </>
          )}
        </section>
      );
      const card = d.alerts ? <AlertsCard shop={slug} items={d.alerts as AlertView[]} tz={d.tz} /> : null;
      return (
        <>
          <AgentTop me={req.me} />
          <PortalDeskTop shop={slug} role={role} agentName={d.head.agentName} shopName={d.head.shopName} logoUrl={logoUrl} me={req.me} on="home" />
          <main>
            <div className="pg pp mb-only">
              <PortalHome shop={slug} shopName={g.shop.name} role={role} data={homeDataOfDesk(d, role)} alerts={card} quota={<DeskQuota shop={slug} rows={d.quota} tz={d.tz} />} dev={dev} />
            </div>
            <div className="pg wd dk-only">
              <PortalDesk shop={slug} role={role} d={d} table={table} dev={dev} />
            </div>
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
