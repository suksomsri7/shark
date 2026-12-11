// /agent/[shop]/bookings — จ · การจองของฉัน (RUN TRIPS A2.2 รอบ b · ภาพ 04จ E1–E9)
//   ?s=ALL|HOLD|NAMES_MISSING|ACTIVE|CANCELLED · ?q=<รหัส/เลขอ้างอิง ≤ 64> · ?from=&to= (≤ 92 วัน · ไม่ส่ง = ค่าเริ่มของบริการ −7..+60 ตามเวลาร้าน) · ?cursor=
// 🔴 portalBookings: ขอบเขตของบัญชีนี้ (SALES = ของตัวเอง) · ไม่มีเงิน/ชื่อผู้จอง · ระหว่างค้นไม่มีแถวถือที่ (บริการตัด) · หน้า GET ไม่เขียน
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { portalBookings } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { addDays, isYmd, todayYmd } from "@/components/agent/portal-format";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { one } from "../../_lib/portal";
import { AgentTop } from "../../_ui/agent-top";
import { BOOKING_FILTERS, PortalBookings, type BookingFilter, type BookingRowView, type BookingsQuery } from "../../_ui/portal-bookings";
import { PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";

export const metadata: Metadata = AGENT_METADATA;

const CURSOR_RE = /^[A-Za-z0-9_=-]{1,400}$/;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const sp = await searchParams;
    const s0 = one(sp.s);
    const q0 = (one(sp.q) ?? "").trim().slice(0, 64);
    const f0 = one(sp.from), t0 = one(sp.to), c0 = one(sp.cursor);
    const query: BookingsQuery = {
      s: (BOOKING_FILTERS as readonly string[]).includes(s0 ?? "") ? (s0 as BookingFilter) : "ALL",
      q: q0 || null,
      from: isYmd(f0) ? f0 : null,
      to: isYmd(t0) ? t0 : null,
      cursor: c0 && CURSOR_RE.test(c0) ? c0 : null,
    };
    const here = `/agent/${slug}/bookings`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const r = await withAgentToken(req, (t) =>
      portalBookings(t, {
        shopSlug: slug,
        status: query.s,
        ...(query.from ? { from: query.from } : {}),
        ...(query.to ? { to: query.to } : {}),
        ...(query.q ? { q: query.q } : {}),
        ...(query.cursor ? { cursor: query.cursor } : {}),
      }),
    );
    if (!r.ok && r.code === "NOT_FOUND") notFound();
    const now = new Date();
    return (
      <>
        <AgentTop me={req.me} />
        <main className="pg pp">
          {r.ok ? (
            (() => {
              const today = todayYmd(now, r.tz);
              const range = { from: query.from ?? addDays(today, -7), to: query.to ?? addDays(today, 60) }; // ค่าเริ่มเดียวกับบริการ
              return (
                <PortalBookings
                  shop={slug}
                  shopName={g.shop.name}
                  query={query}
                  today={today}
                  range={range}
                  tz={r.tz}
                  items={r.items as BookingRowView[]}
                  nextCursor={r.nextCursor}
                  nowMs={now.getTime()}
                />
              );
            })()
          ) : (
            <PortalLoadFail code={r.code} retryAfterSec={r.retryAfterSec} href={here} backHref={`/agent/${slug}`} backLabel={tr("bd.toHome")} />
          )}
        </main>
        <PortalTabs shop={slug} on="bookings" />
      </>
    );
  },
  { public: true },
);
