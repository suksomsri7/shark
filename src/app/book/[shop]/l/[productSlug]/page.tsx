// /book/[shop]/l/[productSlug] — หน้าเรือของลูกค้า (ภาพ 03ก: รอบ → ผังเคบิน → คน → สรุป → ถือเคบิน) · สาธารณะ ไม่ต้องล็อกอิน · RUN TRIPS L1.5b1
// ผัง/ราคา/เนื้อหา = loadBookLiveaboardVM · ยอดของการเลือก = quoteBookSelection ทางเรือ · ถือ = startBookCabinHoldAction — หน้าไม่คิดเงินและไม่ส่งเวลาเข้าไป
// 🔴 เปิดในเฟรมฝัง (หัวภายในจาก proxy เมื่อบัตรฝังของร้านผ่าน) ⇒ ไม่พบ ก่อนอ่านข้อมูลใด ๆ (OQ284 ข้อ 4) · เฟรมที่ไม่มีบัตร = X-Frame-Options DENY ของ proxy เดิม
// ไม่พบ ⇒ 404 รูปเดียว (ห้ามมี loading ใต้เส้นนี้) · การเลือกมาจากพารามิเตอร์ GET ทั้งหมด (ไม่ต้องมี JS) · รหัส `a` ไม่ใช้บนเรือ (Q7)
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { cache } from "react";
import { cabinPickOf, cabinQuery } from "@/components/book/BookCabinPick";
import { BookCabins, type BookCabinsData } from "@/components/book/BookCabins";
import { BookError } from "@/components/book/BookFlowParts";
import { BookRateLimited } from "@/components/book/BookRateLimited";
import { BookNoticeFrame } from "@/components/book/BookShell";
import { loadBookLiveaboardVM, quoteBookSelection } from "@/lib/platform/trips-book";
import { bookErrorParam } from "@/lib/platform/trips-book-core";
import { bookRequestFromHeaders, EMBED_HEADER, embedOriginShape } from "@/lib/platform/trips-public";
import { bookLocaleOf, clampMonth, monthNeighbours, parseBookQuery, parseBookSlot } from "@/lib/platform/trips-public-core";
import { startBookCabinHoldAction } from "../../actions";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ shop: string; productSlug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const NO_INDEX: Metadata = { robots: { index: false, follow: false } };

// โหลดครั้งเดียวต่อคำขอ (อาร์กิวเมนต์เป็นค่าพื้นฐาน ⇒ ชื่อหน้ากับเนื้อหาได้ผลชุดเดียวกัน)
const openOnce = cache(async (shop: string, productSlug: string, lang: string | null, m: string | null, d: string | null, t: string | null) => {
  const h = await headers();
  if (embedOriginShape(h.get(EMBED_HEADER))) return null;
  const req = bookRequestFromHeaders((name) => h.get(name));
  const at = (q: { m?: string | null; d?: string | null; t?: string | null }) =>
    loadBookLiveaboardVM({ shop, productSlug, query: Object.fromEntries(Object.entries({ lang, ...q }).filter(([, v]) => v)), acceptLanguage: req.acceptLanguage, clientKey: req.clientKey });
  // เดือนปัจจุบันตามเวลาร้าน = เดือนที่ตัวโหลดใช้เมื่อไม่ระบุอะไร (หน้าไม่อ่านนาฬิกาเอง) — อ่านคู่กันเพื่อรู้ขอบเขตของปุ่มเดือน
  const base = at({});
  const [first0, cur] = await Promise.all([d ? at({ d, t }) : m ? at({ m }) : base, base]);
  const today = cur.ok ? `${cur.vm.month}-01` : null;
  const inRange = (x: string): boolean => today === null || clampMonth(x, today) === x;
  // TRIPS L1.5b2 ▸ เดือนนี้ไม่มีรอบให้เลือก ⇒ เดือนแรกที่มีรอบ (ตัวโหลดบอก) · ใช้ทั้งเปิดโดยไม่ระบุเดือน และลิงก์วัน/เดือนเก่าที่ถอยมาเดือนนี้ ◂
  const start = async () => (cur.ok && cur.vm.firstMonth && inRange(cur.vm.firstMonth) ? at({ m: cur.vm.firstMonth }) : cur);
  let r = first0;
  // วันในลิงก์ไม่มีรอบ ⇒ บอกลูกค้า แล้วเปิดเดือนของวันนั้นถ้ายังมีรอบ ไม่งั้น start() · เดือนนอกช่วง ⇒ start()
  const badDate = !r.ok && r.code === "INVALID" && d !== null;
  if (badDate) {
    const month = d.slice(0, 7);
    const own = inRange(month) && !(cur.ok && cur.vm.month === month) ? await at({ m: month }) : null;
    r = own && !(own.ok && !own.vm.departures.length) ? own : await start();
  } else if (!d && (!m || !inRange(m))) r = await start();
  // ยังไม่เลือกรอบ ⇒ รอบแรกของเดือนที่มีเคบินว่าง (แบบเดียวกับหน้าทัวร์ที่เลือกวันแรกที่ขายได้)
  if (r.ok && r.vm.slot === null) {
    const first = r.vm.departures.find((x) => x.state === "OPEN" && x.token !== null);
    if (first) r = await at({ d: first.date, t: first.token });
  }
  const months = r.ok ? monthNeighbours(r.vm.month, today ?? `${r.vm.month}-01`) : { prev: null, next: null };
  return { r, req, badDate, months };
});
async function opened(props: Props) {
  const { shop, productSlug } = await props.params;
  const sp = await props.searchParams;
  const q = parseBookQuery(sp);
  return openOnce(shop, productSlug, q.lang, q.m, q.d, parseBookSlot(sp));
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const o = await opened(props);
  if (!o || !o.r.ok) return NO_INDEX;
  const title = o.r.vm.product.title.text;
  return { ...NO_INDEX, title: title ? `${title} · ${o.r.vm.brand.name}` : o.r.vm.brand.name };
}

export default async function BookLiveaboardPage(props: Props) {
  const o = await opened(props);
  if (!o) notFound();
  const { shop, productSlug } = await props.params;
  const sp = await props.searchParams;
  const { lang, s } = parseBookQuery(sp);
  if (!o.r.ok) {
    if (o.r.code === "NOT_FOUND") notFound();
    if (o.r.code === "RATE_LIMITED") return <BookRateLimited />;
    // ร้านปิดปุ่มจองออนไลน์/ร้านต้องยืนยันก่อน/เวลาถือสั้นเกิน/ระบบไม่ว่าง — ข้อความกลาง ไม่มีชื่อร้าน
    return (
      <BookNoticeFrame testId="book-la-unavailable">
        <BookError code={o.r.code === "BUSY" ? "BUSY" : "UNAVAILABLE"} locale={bookLocaleOf(lang, o.req.acceptLanguage)} la />
      </BookNoticeFrame>
    );
  }
  let vm = o.r.vm;
  let pick = cabinPickOf(vm, sp);
  let error: BookCabinsData["error"] = bookErrorParam(sp);
  const holdFailed = error?.code === "CABIN_TAKEN" || error?.code === "SOLD_OUT"; // แย่งเคบินสุดท้ายแล้วแพ้ = ถือไม่สำเร็จเหมือนกัน (r1 hm-6)
  let summary: BookCabinsData["summary"] = null;
  let nonce: string | null = null;
  if (vm.slot?.state === "OPEN" && pick.cabins.length && !pick.problem) {
    const q = await quoteBookSelection({
      shop,
      productSlug,
      kind: "liveaboard",
      query: { lang: vm.locale, d: vm.slot.date, ...(vm.slot.token ? { t: vm.slot.token } : {}), ...cabinQuery(pick.cabins, pick.sel) },
      acceptLanguage: o.req.acceptLanguage,
      clientKey: o.req.clientKey,
    });
    if (q.ok) {
      summary = q.summary;
      nonce = q.nonce;
    } else if (q.code === "RATE_LIMITED") return <BookRateLimited />;
    else {
      error = { code: q.code, fields: q.fields ?? [] };
      // เคบิน/รอบเพิ่งเปลี่ยนระหว่างสองการอ่าน ⇒ วาดผังจากข้อมูลล่าสุด
      const again = await loadBookLiveaboardVM({ shop, productSlug, query: { lang: vm.locale, d: vm.slot.date, ...(vm.slot.token ? { t: vm.slot.token } : {}) }, acceptLanguage: o.req.acceptLanguage, clientKey: o.req.clientKey });
      if (again.ok) {
        vm = again.vm;
        pick = cabinPickOf(vm, sp);
      }
    }
  }
  if (vm.slot?.state === "CLOSED") pick = { ...pick, taken: [] }; // รอบปิดทั้งรอบ — ไม่ใช่เคบินนี้ถูกจอง
  if (pick.problem === "TAKEN" && vm.slot?.state !== "CLOSED") error = { code: "CABIN_TAKEN", fields: [] };
  else if (pick.problem === "BAD") error = { code: "INVALID", fields: ["c"] };
  // กลับมาจากการถือพร้อม "เคบินไม่ว่าง" แต่ผังตอนนี้ว่าง (เพิ่งหลุดมา) ⇒ ไม่อ้างว่ามีผู้จองแล้ว
  else if (error?.code === "CABIN_TAKEN") error = pick.cabins.length ? { code: "BUSY", fields: [] } : null;
  return <BookCabins vm={vm} productSlug={productSlug} carry={{ lang, s }} pick={pick} summary={summary} nonce={nonce} error={error} holdFailed={holdFailed} months={o.months} badDate={o.badDate} holdAction={startBookCabinHoldAction.bind(null, shop, productSlug)} />;
}
