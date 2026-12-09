// TRIPS T1.10d ▸ ปุ่มทางเข้า "นำเข้าจาก Excel" บนหัวหน้าสินค้า/รอบ/การจอง (ภาพ 07-import-states ฉาก N · มติรอบ 7 ข้อ 1)
//   แสดงเมื่อมีสิทธิ์ trips.import เท่านั้น (page.tsx ถาม canOpenTripImport) · data-kind = ชนิดที่เลือกให้ล่วงหน้า
import Link from "next/link";
import { getTranslations } from "next-intl/server";

export default async function ImportEntry({ unitSlug, kind }: { unitSlug: string; kind: "PRODUCTS" | "DEPARTURES" | "BOOKINGS" }) {
  const t = await getTranslations("trips.import");
  return (
    <Link
      data-testid="trips-import-entry"
      data-kind={kind}
      href={`/app/u/${unitSlug}/trips/import/new?kind=${kind}`}
      className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[color:var(--color-line)] bg-[color:var(--color-surface)] px-3 py-2 text-sm text-[color:var(--color-ink)] hover:bg-[color:var(--color-surface-2)]"
    >
      {t("entry")}
    </Link>
  );
}
