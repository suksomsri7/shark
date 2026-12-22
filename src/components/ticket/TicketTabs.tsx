"use client";
// ─────────────────────────────────────────────────────────────
// components/ticket/TicketTabs.tsx — แถบแท็บโมดูลตั๋ว (K1.2 b1b · ภาพ 26 ทุกฉาก: อีเวนต์ · เช็กอิน · ค่าตั้งตั๋ว · ภาพ 02c: + สลิป)
//   ใช้ร่วมสี่หน้า (รายการ B1 · เช็กอิน B8 · ค่าตั้ง B6 · คิวสลิป K1.3 b2a) ให้แท็บชุดเดียวกัน ลำดับเดียวกัน · ข้อความจาก ticket.json
//   แท็บแสดงเสมอ — แต่ละหน้าตัดสินสิทธิ์ของตัวเอง (ดูอย่างเดียว/ไม่มีสิทธิ์)
// ─────────────────────────────────────────────────────────────
import { useTranslations } from "next-intl";
import { ModuleTabs } from "@/components/module-tabs";

/** slips = จำนวนสลิปรอตรวจ (K1.3 b2a · ผู้ไม่มีสิทธิ์ตรวจสลิป ⇒ ไม่ส่ง) */
export default function TicketTabs({ unitSlug, testId = "ticket-tabs", slips }: { unitSlug: string; testId?: string; slips?: number }) {
  const t = useTranslations("ticket");
  const base = `/app/u/${unitSlug}/ticket`;
  return (
    <ModuleTabs
      data-testid={testId}
      items={[
        { href: base, label: t("tabs.events") },
        { href: `${base}/slips`, label: t("tabs.slips"), badge: slips },
        { href: `${base}/checkin`, label: t("tabs.checkin") },
        { href: `${base}/settings`, label: t("tabs.settings") },
      ]}
    />
  );
}
