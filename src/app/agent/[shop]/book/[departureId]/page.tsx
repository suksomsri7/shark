// /agent/[shop]/book/[departureId]?p=<สินค้า>&d=<วัน> — ค · จองแทนลูกค้า (RUN TRIPS A2.1 รอบ b · ภาพ 04 ค)
// 🔴 ร้าน = path ที่ผ่าน requireAgentShop · รอบต้องอยู่ในที่ว่างของบัญชี (portalAvailability วันเดียว) ไม่งั้น notFound เดียวกัน ·
//    คีย์ฟอร์มสุ่มที่เซิร์ฟเวอร์ทุกครั้งที่เรนเดอร์ฟอร์ม (โหลดใหม่ = ฟอร์มใหม่) · ส่งให้ลูกข่ายเฉพาะสิ่งที่จอใช้ (ไม่มีโทเค็น/รหัสบัญชี)
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { portalAvailability } from "@/lib/platform/agent-auth";
import { agentPage, requireAgentShop, withAgentToken } from "@/lib/platform/agent-web";
import { dateShort, isYmd } from "@/components/agent/portal-format";
import { AGENT_METADATA } from "../../../_lib/meta";
import { needAgent, shopSlugOf } from "../../../_lib/need";
import { FORM_KEY_URL_RE, catalogItemOf, idOf, newFormKey, one, titleIn } from "../../../_lib/portal";
import type { SlotView } from "../../../_ui/portal-avail";
import { PortalBook, type PaxTypeView } from "../../../_ui/portal-book";
import { PortalHead } from "../../../_ui/portal-nav";
import { PortalLoadFail } from "../../../_ui/portal-states";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe, params, searchParams }) => {
    const ps = await params;
    const slug = shopSlugOf(ps.shop);
    const departureId = idOf(ps.departureId);
    if (!slug || !departureId) notFound();
    const sp = await searchParams;
    const productId = idOf(one(sp.p));
    const day = one(sp.d);
    if (!productId || !isYmd(day)) notFound();
    const back = `/agent/${slug}/book?p=${encodeURIComponent(productId)}&d=${day}`;
    const req = await needAgent(maybe, `/agent/${slug}/book/${departureId}?p=${encodeURIComponent(productId)}&d=${day}`);
    const g = await requireAgentShop(slug);
    const tr = await getTranslations("agent.portal");
    const locale = await getLocale();
    const prod = await catalogItemOf(req, slug, productId);
    if (prod.ok && !prod.item) notFound();
    const av = prod.ok ? await withAgentToken(req, (t) => portalAvailability(t, { shopSlug: slug, productId, from: day, to: day, date: day })) : null;
    if (av && !av.ok && av.code === "NOT_FOUND") notFound();
    const slot = av && av.ok ? (av.items as SlotView[]).find((x) => x.slotId === departureId) : undefined;
    if (av && av.ok && !slot) notFound();
    // รอบแก้ F2: คีย์ฟอร์มอยู่ใน URL — เปิดครั้งแรก (ไม่มี k) ⇒ redirect ไป ?k=<คีย์สุ่มที่เซิร์ฟเวอร์> (หลังตรวจร้าน/รอบแล้ว — รอบของร้านอื่นยังได้ 404) ·
    //   รีเฟรช/สองแท็บของ URL เดียวกัน = คีย์เดิม ⇒ บริการคืนผลเดิม (ไม่จองซ้ำ) · แตะรอบจากหน้าที่ว่าง/"จองรายการใหม่" = ไม่มี k = คีย์ใหม่
    const k = one(sp.k);
    const formKey = typeof k === "string" && FORM_KEY_URL_RE.test(k) ? k : null;
    if (!formKey) redirect(`/agent/${slug}/book/${departureId}?p=${encodeURIComponent(productId)}&d=${day}&k=${newFormKey()}`);
    const title = prod.ok && prod.item ? titleIn(prod.item.title, locale) : "";
    const when = slot?.startTime ? `${dateShort(day, locale)} ${slot.startTime}` : dateShort(day, locale);
    const head = <PortalHead back={back} backLabel={tr("common.back")} title={`${when} · ${title}`} sub={g.shop.name} />;
    if (!prod.ok || !av || !av.ok || !slot) {
      const f = !prod.ok ? prod : av && !av.ok ? av : { code: "OTHER" as const };
      return (
        <>
          {head}
          <main className="pg pp">
            <PortalLoadFail code={f.code} retryAfterSec={"retryAfterSec" in f ? f.retryAfterSec : undefined} href={back} backHref={`/agent/${slug}/book`} backLabel={tr("book.otherProduct")} />
          </main>
        </>
      );
    }
    // ประเภทผู้เดินทางจากบริการ (portalAvailability.paxTypes · id ชุดเดียวกับ quote/book/confirm) — ป้ายตามภาษา · ช่วงอายุถ้าร้านตั้ง
    const paxTypes: PaxTypeView[] = av.paxTypes.map((x) => ({ paxTypeId: x.paxTypeId, label: titleIn(x.label, locale), seats: x.countsCapacity, minAge: x.minAge, maxAge: x.maxAge }));
    return (
      <>
        {head}
        <main className="pg pb">
          {slot.saleBlock || slot.agentLeft <= 0 ? (
            <PortalLoadFail retry={false} title={tr("bookf.unavailTitle")} code={slot.saleBlock ? "SLOT_CLOSED" : "SOLD_OUT"} href={back} backHref={back} backLabel={tr("bookf.otherDate")} />
          ) : (
            <PortalBook
              key={formKey}
              shop={slug}
              departureId={departureId}
              formKey={formKey}
              canSell={g.scope.role !== "ACCOUNTING"}
              agentLeft={slot.agentLeft}
              requestFirst={slot.requestFirst}
              perAdult={slot.perAdult}
              paxTypes={paxTypes.length ? paxTypes : null}
              tz={av.tz}
              backHref={back}
              newFormHref={`/agent/${slug}/book/${departureId}?p=${encodeURIComponent(productId)}&d=${day}`}
            />
          )}
        </main>
      </>
    );
  },
  { public: true },
);
