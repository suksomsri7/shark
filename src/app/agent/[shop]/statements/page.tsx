// /agent/[shop]/statements — ค · รายการใบแจ้งยอด (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-1 · 05ค-1b · 05ค-1c · 05ค-1d)
//   ?c=<cursor> = หน้าถัดไป (รหัสใบสุดท้ายจากบริการ) · cursor ผิดรูป/มองไม่เห็น ⇒ กล่องผิดพลาด + กลับหน้าแรก
// 🔴 portalStatements ตัวเดียว (ขอบเขตบัญชีจาก session · SALES ⇒ FORBIDDEN ที่บริการ ก่อนแตะข้อมูลใด ⇒ หน้าไม่มีตัวเลข/เลขใบ) · หน้า GET ไม่เขียน
// ปุ่ม "จ่ายยอดค้างทั้งหมด" ไม่มีตัวเลข (ยอดอยู่ที่แผงจ่าย — จอไม่รวมยอดเอง) · แสดงเมื่อหน้านี้มีใบที่ยังค้าง
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { portalLogo, portalStatements } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { one } from "../../_lib/portal";
import { failText } from "../../_ui/portal-fail";
import { StShell } from "../../_ui/portal-st-shell";
import { StBox, StList, stOpen, type StRow } from "../../_ui/portal-statements";

export const metadata: Metadata = AGENT_METADATA;

const ST_CURSOR_RE = /^[A-Za-z0-9_-]{1,40}$/;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const sp = await searchParams;
    const c0 = one(sp.c);
    const cursor = c0 && ST_CURSOR_RE.test(c0) ? c0 : null;
    const here = `/agent/${slug}/statements`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const [r, logo] = await Promise.all([
      withAgentToken(req, (t) => portalStatements(t, cursor ? { shopSlug: slug, cursor } : { shopSlug: slug })),
      withAgentToken(req, (t) => portalLogo(t, { shopSlug: slug })),
    ]);
    if (!r.ok && r.code === "NOT_FOUND") notFound();
    const items = r.ok ? (r.items as StRow[]) : [];
    const anyOpen = items.some(stOpen);
    return (
      <StShell
        shop={slug}
        role={g.scope.role}
        me={req.me}
        shopName={g.shop.name}
        logoUrl={logo.ok ? logo.url : null}
        back={`/agent/${slug}`}
        backLabel={tr("common.back")}
        title={tr("st.title")}
        sub={tr("nav.agentOf", { shop: g.shop.name })}
      >
        <div className="dh">
          <span className="t dkt">
            <h1>{tr("st.title")}</h1>
            <small>{tr("st.sub", { shop: g.shop.name })}</small>
          </span>
          {r.ok && anyOpen ? (
            <Link className="inbtn" href={`${here}/pay`} style={{ width: "auto" }}>
              {tr("st.payAll")}
            </Link>
          ) : null}
        </div>
        {!r.ok ? (
          r.code === "FORBIDDEN" ? (
            <StBox shop={slug} kind="forbidden" />
          ) : (
            <StBox shop={slug} kind="fail" retryHref={here} lead={r.code === "RATE_LIMITED" ? failText(tr as unknown as Parameters<typeof failText>[0], r) : undefined} />
          )
        ) : items.length === 0 && !cursor ? (
          <StBox shop={slug} kind="empty" />
        ) : (
          <StList shop={slug} items={items} nextCursor={r.nextCursor} cursor={cursor} />
        )}
      </StShell>
    );
  },
  { public: true },
);
