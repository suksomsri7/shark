"use client";
// TRIPS L1.3 b ▸ ชิ้นส่วนร่วมของจอ Liveaboard (ภาพ 09c): รูปเงินตามสกุล · จอแคบ · ข้อความผิดตามรหัส (§4) · ผังที่มีผลตามวัน (ฟังก์ชันเดียวกับบริการ)
//   🔴 ไม่คิดราคา/ไม่ตัดสินสิทธิ์ — ตัวเลขทุกตัวมาจากตัวอ่าน (trip-views) · ข้อความบริการแปลงตามรหัสเท่านั้น
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

type T = ReturnType<typeof useTranslations>;
const SYM: Record<string, string> = { THB: "฿", USD: "US$", EUR: "€" };
/** หน่วยย่อย → ข้อความเงิน (฿38,900 · US$1,100 · €1,000.50) */
export function fmtMoney(minor: number, currency: string): string {
  const v = (minor / 100).toLocaleString("en-US", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });
  return `${SYM[currency] ?? `${currency} `}${v}`;
}
/** หน่วยย่อย → ค่าที่พิมพ์ในช่อง (38900 · 1100.5) */
export const minorToInput = (minor: number) => (minor % 100 ? (minor / 100).toFixed(2) : String(minor / 100));
/** ค่าที่พิมพ์ → หน่วยย่อย (ไม่ถูกต้อง ⇒ null) */
export function inputToMinor(text: string): number | null {
  const s = text.replace(/[,\s฿$€]/g, "");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** จอแคบ (≤ 640 · มือถือ) — ค่าแรกเป็น false (เรนเดอร์ฝั่งเซิร์ฟเวอร์) แล้วอ่านจริงหลังติดหน้า */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 640px)");
    const on = () => setNarrow(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

export type LvbFail = { ok: false; code?: string; message?: string; messageTh?: string; details?: Record<string, unknown> };
const KNOWN = new Set(["NO_DECKPLAN", "BERTH_MODE", "SLOT_CLOSED", "VESSEL_ARCHIVED", "VESSEL_NO_RESOURCE", "PRODUCT_HAS_DEPARTURES", "RESOURCE_CLASH", "RESOURCE_IN_USE", "BAD_STATE", "INVALID_INPUT", "BUSY", "NOT_FOUND", "FORBIDDEN", "CABIN_TYPE_OTHER_VESSEL", "CABIN_TYPE_ARCHIVED", "CURRENCY_MISMATCH"]);
/**
 * ข้อความผิดตามรหัส (09c §4 · ภาษาของจอ) — รหัสที่มีข้อความเฉพาะของจอ Liveaboard ใช้ข้อความจอ · อื่น ๆ ใช้ข้อความบริการ (ไทย) หรือข้อความกลาง
 * BAD_STATE ใช้ข้อความบริการเมื่อเป็นภาษาไทย (บอกเหตุเฉพาะ เช่น ฉบับร่างเท่านั้น)
 */
export function lvbErrorText(t: T, locale: string, r: LvbFail, vars: { vessel?: string } = {}): string {
  const code = r.code ?? "";
  const reason = typeof r.details?.reason === "string" ? r.details.reason : "";
  if (code === "INVALID_INPUT" && /BOAT_NIGHT_PER_BOOKING/.test(r.message ?? "")) return t("lvb.err.BOAT_NIGHT");
  if (reason === "CABIN_TYPE_OTHER_VESSEL" || reason === "CABIN_TYPE_ARCHIVED") return t(`lvb.err.${reason}`);
  const own = r.message ?? r.messageTh;
  if (code === "PRODUCT_HAS_DEPARTURES") return t("lvb.err.PRODUCT_HAS_DEPARTURES", { n: Number(r.details?.total ?? 0) });
  if (code === "RESOURCE_CLASH") return t("lvb.err.RESOURCE_CLASH", { vessel: vars.vessel ?? t("lvb.dep.cabin") });
  if ((code === "BAD_STATE" || code === "INVALID_INPUT" || code === "NOT_FOUND") && locale === "th" && own) return own;
  if (KNOWN.has(code)) return t(`lvb.err.${code}`);
  return own && locale === "th" ? own : t("common.failed");
}

/** E(d) = เวอร์ชัน PUBLISHED ที่ effectiveFrom ≤ d ล่าสุด — ตรรกะเดียวกับ effectiveVersionOf ของบริการ (deckplan-core) */
export function effectiveOf<V extends { effectiveFrom: string }>(versions: readonly V[], ymd: string): V | null {
  let best: V | null = null;
  for (const v of versions) if (v.effectiveFrom && v.effectiveFrom <= ymd && (!best || v.effectiveFrom > best.effectiveFrom)) best = v;
  return best;
}

export const NOTE = "rounded-lg border border-dashed border-[color:var(--color-note-line)] bg-[color:var(--color-note)] px-3 py-2 text-sm text-[color:var(--color-note-ink)]";
export const DANGER_BOX = "rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-sm text-[color:var(--color-danger)] [overflow-wrap:anywhere]";
export const SOFT_BOX = "rounded-lg bg-[color:var(--color-surface-2)] px-3 py-2 text-sm text-[color:var(--color-ink-soft)] [overflow-wrap:anywhere]";
/** ป้ายสถานะขายของหัวสินค้า (กรอบหนาสีหมึก ตามภาพ) — หน้าจองออนไลน์ยังไม่เปิด · สินค้าของผู้ให้บริการ */
export function NotOnSalePill({ testid, text }: { testid: string; text: string }) {
  return (
    <span data-testid={testid} className="inline-flex items-center whitespace-nowrap rounded-md border-2 border-[color:var(--color-ink)] px-2 py-0.5 text-sm font-bold text-[color:var(--color-ink)]">
      {text}
    </span>
  );
}
