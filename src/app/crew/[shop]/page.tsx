import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import CrewApp from "@/components/trips/ops/CrewApp";

// TRIPS T1.5 รอบ b ▸ หน้าลิงก์ทีมงานสาธารณะ (ไกด์อิสระ · ภาพ 12b ก) — หน้าบาง: ไม่อ่านฐาน ไม่อ่านคุกกี้ (ทุกอย่างผ่าน /crew/<ร้าน>/api ที่ตรวจลิงก์ + จำกัดอัตรา)
//   🔴 โทเค็นอยู่ใน fragment (#k=) เท่านั้น — เบราว์เซอร์ไม่ส่งให้เซิร์ฟเวอร์/Referer · หน้าแลกเป็นคุกกี้แล้วลบ # ออกจากแถบที่อยู่ทันที
//   🔴 noindex · no-referrer · ไม่แคช (force-dynamic)
export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("trips");
  return { robots: { index: false, follow: false }, referrer: "no-referrer", title: t("ops.pageTitle") };
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,62}$/;

export default async function CrewPage({ params }: { params: Promise<{ shop: string }> }) {
  const { shop } = await params;
  return <CrewApp shop={SLUG_RE.test(shop) ? shop : ""} />;
}
