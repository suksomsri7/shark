import { getTranslations } from "next-intl/server";

// TRIPS L1.4 b1 ▸ การ์ดไม่มีสิทธิ์ของหน้าผังเตียง — บอกเหตุชัด (ต้องมีสิทธิ์ดูรอบ) แทนการ์ดกลาง · ผู้มีแค่สิทธิ์ขาย/จองไม่ผ่านด่านหน้ารอบ (tripsPageGate "departures")
export default async function BerthNoAccess() {
  const t = await getTranslations("trips");
  return (
    <section data-testid="trips-forbidden" data-reason="DEPARTURE_VIEW" role="status" className="flex min-w-0 flex-col gap-2 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-6">
      <h1 className="text-lg font-bold text-[color:var(--color-ink)]">{t("lvb.berth.noAccess.title")}</h1>
      <p className="text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]">{t("lvb.berth.noAccess.body")}</p>
    </section>
  );
}
