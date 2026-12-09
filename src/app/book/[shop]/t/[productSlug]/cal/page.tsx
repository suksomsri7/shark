// /book/[shop]/t/[productSlug]/cal — ปฏิทินที่ว่างสำหรับฝัง (RUN TRIPS W3.1 · ใบ M7 ค + มติผู้คุมรอบ 1 N5)
// ทางเข้าเดียวกับหน้าสินค้า (openBookProduct: ไม่รู้ว่าใคร ⇒ ปิด → ร้าน/สินค้า → ด่านอ่าน → VM) + BookCalendar ตัวเดิม ⇒ ตัวเลขเท่าหน้าจริงโดยโครงสร้าง
// 🔴 ชื่อหน้า (metadata) กับเนื้อหาใช้ผลการเปิดชุดเดียวกัน (cache ของ React ต่อคำขอ · แบบหน้าสินค้า) · เลื่อนเดือนอยู่ในเฟรม (`/cal?m=`) · คลิกวัน ⇒ หน้าสินค้า `?d=` ในแท็บใหม่ · force-dynamic ⇒ private, no-store
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BookCalendar } from "@/components/book/BookCalendar";
import { BookRateLimited } from "@/components/book/BookRateLimited";
import { BookShell } from "@/components/book/BookShell";
import { EMBED_HEADER, bookRequestFromHeaders, embedOriginShape, openBookProduct } from "@/lib/platform/trips-public";
import { bookHref, parseBookQuery } from "@/lib/platform/trips-public-core";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ shop: string; productSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const NO_INDEX: Metadata = { robots: { index: false, follow: false } };

// เปิดหน้า 1 ครั้งต่อคำขอ — อาร์กิวเมนต์เป็นค่าพื้นฐานทั้งหมด (ชื่อหน้าและเนื้อหาได้ผลเดียวกัน · นับเปิดดูครั้งเดียว) · หัวภายในจาก proxy ⇒ ช่อง EMBED (M9)
const openOnce = cache(async (shop: string, productSlug: string, lang: string | null, a: string | null, s: string | null, m: string | null, d: string | null) => {
  const h = await headers();
  const req = bookRequestFromHeaders((name) => h.get(name));
  const channel = embedOriginShape(h.get(EMBED_HEADER)) ? "EMBED" : "WEB";
  return openBookProduct({ shop, productSlug, query: { lang, a, s, m, d }, acceptLanguage: req.acceptLanguage, clientKey: req.clientKey, countView: req.countView, channel });
});
async function opened(props: Props) {
  const { shop, productSlug } = await props.params;
  const q = parseBookQuery(await props.searchParams);
  return openOnce(shop, productSlug, q.lang, q.a, q.s, q.m, q.d);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const r = await opened(props);
  if (!r.ok) return NO_INDEX;
  const title = r.vm.product.title.text;
  return { ...NO_INDEX, title: title ? `${title} · ${r.vm.shop.name}` : r.vm.shop.name };
}

export default async function BookCalendarEmbedPage(props: Props) {
  const r = await opened(props);
  if (!r.ok) {
    if (!("reason" in r)) notFound();
    return <BookRateLimited />;
  }
  const vm = r.vm;
  const calHref = (p: { lang: string | null; m: string | null }) => {
    const base = bookHref(vm.shop.slug, vm.product.slug, { lang: p.lang, a: r.carry.a, s: r.carry.s ?? null, m: p.m });
    const i = base.indexOf("?");
    return i < 0 ? `${base}/cal` : `${base.slice(0, i)}/cal${base.slice(i)}`;
  };
  return (
    <BookShell brand={vm.shop} locale={vm.locale} homeHref={bookHref(vm.shop.slug, null, { lang: r.carry.lang, a: r.carry.a, s: r.carry.s ?? null })} langHrefs={{ th: calHref({ lang: "th", m: vm.month }), en: calHref({ lang: "en", m: vm.month }) }}>
      <div data-testid="book-cal-embed">
        <BookCalendar vm={vm} carry={r.carry} dayTarget="_blank" monthHrefOf={(month) => calHref({ lang: r.carry.lang, m: month })} />
      </div>
    </BookShell>
  );
}
