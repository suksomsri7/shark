// /agent/[shop]/book — ข · ที่ว่างและราคาของฉัน (RUN TRIPS A2.1 รอบ b · ภาพ 04 ข)
//   ไม่มี ?p ⇒ แค็ตตาล็อกสินค้าที่บัญชีขายได้ (portalCatalog หน้าละ 20 · ?c = cursor)
//   ?p=<สินค้า> ⇒ แถบวัน 14 วัน (?w = วันแรก) + รอบของวันที่เลือก (?d) พร้อม "3 ตัวเลข" ต่อผู้ใหญ่ 1 คน (portalAvailability — 1 คำขอต่อหน้า)
// 🔴 ร้าน = path ที่ผ่าน requireAgentShop · ตัวเลขทุกตัวจากบริการ · ไม่มีรายการ Liveaboard/ตั๋ว (บริการไม่ส่ง · OQ-A21-4)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { portalAvailability, portalCatalog } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { addDays, isYmd, todayYmd } from "@/components/agent/portal-format";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, shopSlugOf } from "../../_lib/need";
import { catalogItemOf, idOf, one } from "../../_lib/portal";
import { PortalAvail, PortalCatalog, type SlotView } from "../../_ui/portal-avail";
import { PortalHead, PortalTabs } from "../../_ui/portal-nav";
import { PortalLoadFail } from "../../_ui/portal-states";
import { getTranslations } from "next-intl/server";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    const sp = await searchParams;
    const productId = idOf(one(sp.p));
    const here = `/agent/${slug}/book`;
    const req = await needAgent(maybe, here);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const head = (title: string) => <PortalHead back={productId ? here : `/agent/${slug}`} backLabel={tr("common.back")} title={title} sub={g.shop.name} />;

    if (!productId) {
      const cursor = idOf(one(sp.c)) ?? undefined;
      const cat = await withAgentToken(req, (t) => portalCatalog(t, cursor ? { shopSlug: slug, cursor } : { shopSlug: slug }));
      if (!cat.ok && cat.code === "NOT_FOUND") notFound();
      return (
        <>
          {head(tr("book.title"))}
          <main className="pg pp">
            {cat.ok ? (
              <PortalCatalog shop={slug} items={cat.items} nextCursor={cat.nextCursor} first={!cursor} canSell={g.scope.role !== "ACCOUNTING"} />
            ) : (
              <PortalLoadFail code={cat.code} retryAfterSec={cat.retryAfterSec} href={here} />
            )}
          </main>
          <PortalTabs shop={slug} on="book" />
        </>
      );
    }

    // วันนี้: ก่อนรู้เขตเวลาร้านใช้ค่าเริ่ม แล้วคิดใหม่ด้วย tz ที่บริการส่งมา (ใช้กับปุ่มก่อนหน้า/ป้ายวัน)
    let today = todayYmd();
    const w0 = one(sp.w);
    const from = isYmd(w0) && w0 >= today ? w0 : today;
    const to = addDays(from, 13);
    const d0 = one(sp.d);
    const prod = await catalogItemOf(req, slug, productId);
    if (prod.ok && !prod.item) notFound();
    let date = isYmd(d0) && d0 >= from && d0 <= to ? d0 : from;
    let av = prod.ok ? await withAgentToken(req, (t) => portalAvailability(t, { shopSlug: slug, productId, from, to, date })) : null;
    // ไม่ได้เลือกวัน ⇒ วันแรกที่มีรอบขายได้ในช่วง (ขอราคาใหม่ของวันนั้น · คำขอที่สองเฉพาะกรณีนี้)
    if (av?.ok && !(isYmd(d0) && d0 >= from && d0 <= to)) {
      const firstOpen = av.items.find((x) => !x.saleBlock && x.agentLeft > 0)?.localDate;
      if (firstOpen && firstOpen !== date) {
        date = firstOpen;
        av = await withAgentToken(req, (t) => portalAvailability(t, { shopSlug: slug, productId, from, to, date }));
      }
    }
    if (av && !av.ok && av.code === "NOT_FOUND") notFound();
    if (av?.ok) today = todayYmd(new Date(), av.tz);
    const fail = !prod.ok ? prod : av && !av.ok ? av : null;
    return (
      <>
        {head(tr("book.title"))}
        <main className="pg pp">
          {fail || !prod.ok || !prod.item || !av || !av.ok ? (
            <PortalLoadFail code={fail?.code ?? "OTHER"} retryAfterSec={fail && "retryAfterSec" in fail ? fail.retryAfterSec : undefined} href={`${here}?p=${productId}`} backHref={here} backLabel={tr("book.otherProduct")} />
          ) : (
            <PortalAvail
              shop={slug}
              product={prod.item}
              from={from}
              to={to}
              date={date}
              today={today}
              slots={av.items as SlotView[]}
              tz={av.tz}
              canSell={g.scope.role !== "ACCOUNTING"}
            />
          )}
        </main>
        <PortalTabs shop={slug} on="book" />
      </>
    );
  },
  { public: true },
);
