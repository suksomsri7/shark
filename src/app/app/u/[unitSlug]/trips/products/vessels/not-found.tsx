"use client";
// TRIPS L1.2 b (รอบแก้หลังนักล่า M2) ▸ ไม่พบเรือ/ผัง/ประเภทเคบิน ใต้ /trips/products/vessels — แสดงในกรอบแอป (ไทย/อังกฤษ) แทน 404 ดิบ
//   หน้าเดียวกันทั้ง "ของร้านอื่น" และ "ไม่มีจริง" (บริการตอบ NOT_FOUND เหมือนกัน · ไม่บอกว่ามีอยู่ที่ร้านอื่น) · not-found.js ไม่ได้ params ⇒ อ่าน slug จาก useParams
import { useEffect, useRef } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";

export default function VesselsNotFound() {
  const t = useTranslations("trips.vessels.notFound");
  const params = useParams<{ unitSlug?: string }>();
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  const slug = typeof params?.unitSlug === "string" ? params.unitSlug : "";
  return (
    <section data-testid="trips-vessel-notfound" role="alert" className="flex min-w-0 flex-col items-start gap-3 rounded-2xl border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-6">
      <h1 ref={ref} tabIndex={-1} className="text-lg font-bold text-[color:var(--color-ink)] outline-none">
        {t("title")}
      </h1>
      <p className="text-sm text-[color:var(--color-ink-soft)]">{t("body")}</p>
      <a href={`/app/u/${encodeURIComponent(slug)}/trips/products/vessels`} data-testid="trips-vessel-notfound-back" className="inline-flex min-h-11 items-center rounded-lg bg-[color:var(--color-ink)] px-4 text-sm font-bold text-[color:var(--color-surface)]">
        {t("back")}
      </a>
    </section>
  );
}
