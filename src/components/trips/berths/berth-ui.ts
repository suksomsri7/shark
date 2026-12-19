"use client";
// TRIPS L1.4 b1 ▸ ตัวช่วยของจอผังเตียง (ภาพ 08b) — เงินตามสกุล (ไม่ใช้ toLocale*) · ข้อความผิดตามรหัส/เหตุ · ตัวห่อเรียก action · นาฬิกานับถอยหลังหลัง mount · วันที่จากชื่อใน messages
//   🔴 ไม่มี Intl/toLocale*/new Date ในไฟล์นี้ (hydration) — วัน/เวลาท้องถิ่นมาจากเซิร์ฟเวอร์ (LocalAt) · Date.now ใช้คิดเวลาที่เหลือหลัง mount เท่านั้น
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { useDepDates } from "../DepartureParts";
import type { BerthMapC, Fail, L10n, LocalAt } from "./berth-types";
import type { Notice } from "./BerthMapScreen";

type T = ReturnType<typeof useTranslations>;
const SYM: Record<string, string> = { THB: "฿", USD: "US$", EUR: "€" };
/** หน่วยย่อย → ข้อความเงิน (฿38,900 · US$1,100.50) */
export function money(minor: number, currency: string): string {
  if (!Number.isFinite(minor)) return "—";
  const neg = minor < 0;
  const a = Math.abs(Math.round(minor));
  const whole = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = a % 100;
  return `${neg ? "-" : ""}${SYM[currency] ?? `${currency} `}${whole}${frac ? `.${String(frac).padStart(2, "0")}` : ""}`;
}
export const nameOf = (n: L10n, locale: string) => (locale === "en" ? n.en || n.th : n.th || n.en);

/** ผลของการเรียก action: ok = ได้คำตอบ (สำเร็จหรือล้มตามรหัส) · unknown = ไม่ได้คำตอบ (เครือข่าย/เซิร์ฟเวอร์ล้ม) ⇒ จอบอก "ไม่ทราบผล ให้ดูผังก่อนทำซ้ำ" */
export type Guarded<R> = { kind: "ok"; r: R } | { kind: "unknown" };
/** ตัวห่อทุกจุดเรียก server action ของจอนี้ — ไม่ปล่อยให้หน้าพัง */
export async function guarded<R>(fn: () => Promise<R>): Promise<Guarded<R>> {
  try {
    return { kind: "ok", r: await fn() };
  } catch {
    return { kind: "unknown" };
  }
}
/** คีย์กันซ้ำของคำขอ (คงค่าเดิมข้ามการลองซ้ำของคำขอเดียวกัน) */
export function newKey(prefix: string): string {
  const c = globalThis.crypto;
  const raw = c && typeof c.randomUUID === "function" ? c.randomUUID() : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${raw.replace(/[^A-Za-z0-9]/g, "")}`.slice(0, 60);
}

/** b2: เหตุของบริการที่ใบ §4.8 กำหนดถ้อยคำไทยไว้ที่บริการ (REASON_TH / BERTH_LINE_TH / BERTH_TH) — ไทยใช้ messageTh · อังกฤษจาก messages */
const SVC_TH = new Set(["SHARE_NOT_READY", "SHARE_GENDER", "SHARE_NEEDS_SHOP", "SEX_REQUIRED", "SEX_NOT_NEEDED", "SHARE_INFANT", "CABIN_WHOLE_ONLY", "EXTRA_PAX_INVALID"]);
/** ⚖️ ข้อความของบริการที่จอยอมแสดง — มีคำบอกเพศ (ชาย/หญิง/male/female) ⇒ ไม่ใช้ (กลับไปใช้ข้อความของจอ) · ทุกทางของ errText ผ่านตัวนี้ (m5) */
const SEX_WORD = /ชาย|หญิง|male|female/i;
function svcMsg(f: Fail): string | null {
  return f.messageTh && !SEX_WORD.test(f.messageTh) ? f.messageTh : null;
}
/** ข้อความผิดของจอ: เหตุ (details.reason) ก่อน → รหัส → ข้อความบริการ (ไทย) → ข้อความกลาง */
export function errText(t: T, locale: string, f: Fail): string {
  const k = (x: string) => `lvb.berth.err.${x}`;
  const svc = locale === "th" ? svcMsg(f) : null;
  if (f.code === "BERTH_TAKEN" && f.details?.status === "BLOCKED") return t(k("BERTH_BLOCKED"));
  if (svc && f.reason && SVC_TH.has(f.reason)) return svc;
  if (f.reason && t.has(k(f.reason))) return t(k(f.reason));
  if (t.has(k(f.code))) return t(k(f.code));
  if (svc) return svc;
  return t(k("generic"));
}

/**
 * b2 (B6): ข้อความผิดของคำขอถือ/จอง/ขอราคา บอกความจริงว่ายังไม่ได้ทำอะไร — บริการ rollback ทั้งตะกร้าทุกเหตุ (ภาพ 08b §4 ท้าย) ·
 * ข้อความที่บอกอยู่แล้ว (BERTH_TAKEN · PRICE_CHANGED · BUSY) ไม่เติมซ้ำ
 */
export function writeErr(t: T, locale: string, f: Fail): string {
  const base = errText(t, locale, f);
  const tail = t("lvb.berth.err.nothingDone");
  return /ยังไม่ได้ถือ|ไม่ได้ถืออะไร|nothing was held/i.test(base) ? base : `${base} — ${tail}`;
}

/** วันที่/เวลาท้องถิ่น (จากเซิร์ฟเวอร์) → ข้อความ ด้วยชื่อวัน/เดือนจาก messages */
export function useAt() {
  const d = useDepDates();
  /** "พฤ. 14 ม.ค. 2570 08:00" */
  const full = (a: LocalAt) => `${d.short(a.ymd)} ${d.full(a.ymd).split(" ").slice(-1)[0]} ${a.hm}`;
  /** วันเดียวกับ today ⇒ "14:48" · อื่น ⇒ "ส. 12 ธ.ค. 14:05" */
  const near = (a: LocalAt, today: string) => (a.ymd === today ? a.hm : `${d.short(a.ymd)} ${a.hm}`);
  return { full, near };
}

/** เวลาปัจจุบัน (ms) หลัง mount เท่านั้น — ชดเชยเวลาเครื่องด้วยเวลาเซิร์ฟเวอร์ตอนโหลด · ก่อน mount = null (ไม่แสดงเวลาที่เหลือ) */
export function useNowMs(serverNowIso: string): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const skew = Date.parse(serverNowIso) - Date.now();
    const tick = () => setNow(Date.now() + skew);
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 20_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [serverNowIso]);
  return now;
}
/** เวลาที่เหลือ → "23 ชม. 45 นาที" / "28 นาที" / หมดแล้ว */
export function leftText(t: T, expiresAt: string, now: number | null): string | null {
  if (now === null) return null;
  const ms = Date.parse(expiresAt) - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return t("lvb.berth.hold.ended");
  const mins = Math.ceil(ms / 60_000);
  const h = Math.floor(mins / 60);
  return h > 0 ? t("lvb.berth.hold.leftHm", { h, m: mins % 60 }) : t("lvb.berth.hold.leftM", { m: mins });
}

export const STRIPES = { backgroundImage: "repeating-linear-gradient(135deg, var(--color-surface) 0px, var(--color-surface) 3px, var(--color-line) 3px, var(--color-line) 5px)" } as const;
/** เม็ดเตียงตามสถานะ: ทึบ = ขาย · เส้นประ = ถือ · ลายเฉียง = ปิด · เส้นจุด = เตียงเสริม */
export function bedClass(status: string, extra: boolean): string {
  const base = "inline-flex h-6 min-w-6 items-center justify-center rounded px-1 text-xs font-bold";
  if (status === "SOLD") return `${base} bg-[color:var(--color-ink)] text-[color:var(--color-surface)]`;
  if (status === "HELD") return `${base} border border-dashed border-[color:var(--color-ink)] text-[color:var(--color-ink)]`;
  if (status === "BLOCKED") return `${base} border border-[color:var(--color-line)] text-[color:var(--color-muted)] line-through`;
  return `${base} border ${extra ? "border-dotted" : ""} border-[color:var(--color-ink-soft)] text-[color:var(--color-ink)]`;
}

/**
 * M2: ข้อความหลังจอง/ยืนยันสำเร็จ — การจองที่ยังไม่จ่าย (สถานะ HOLD/PENDING · ผลจริงของ PAY_NOW หน้าร้าน) ⇒ "จองแล้ว · รอชำระถึง hh:mm — รับเงินที่หน้าการจอง"
 * เวลาถือ = hold บนผังที่โหลดใหม่ที่ครอบเตียงของรายการ · ลิงก์ไปหน้าการจองเฉพาะผู้มีสิทธิ์ดูการจอง
 */
export function bookedNotice(t: T, at: ReturnType<typeof useAt>, unitSlug: string, canView: boolean, next: BerthMapC | null, bookings: { bookingId: string; code: string; status: string }[], fallbackCodes: string, unitIds: readonly string[]): Notice {
  const codes = bookings.map((x) => x.code).filter(Boolean).join(" ") || fallbackCodes;
  const awaiting = bookings.some((b) => b.status === "HOLD" || b.status === "PENDING");
  const mine = new Set(unitIds);
  const h = next ? Object.values(next.holds).find((x) => x.unitIds.some((u) => mine.has(u))) : undefined;
  const text = !awaiting ? t("lvb.berth.book.booked", { codes }) : h && next ? t("lvb.berth.book.bookedAwait", { codes, time: at.near(h.expires, next.now.ymd) }) : t("lvb.berth.book.bookedAwaitNoTime", { codes });
  const first = bookings[0];
  return { tone: "ok", text, ...(canView && first ? { link: { href: `/app/u/${unitSlug}/trips/bookings?b=${encodeURIComponent(first.bookingId)}`, label: t("lvb.berth.book.openBooking") } } : {}) };
}
