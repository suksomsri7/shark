"use client";
// ค · ส่วนลูกข่ายเล็กของแผงจ่าย (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-3) — ไม่มี server action · ไม่มีเงิน · ไม่จัดรูปวันเวลา (ข้อความเวลามาจากเซิร์ฟเวอร์)
//   CopyRef: คัดลอกเลขอ้างอิง (refText ของบริการ) · clipboard ล้ม ⇒ ข้อความให้คัดลอกเอง (หน้าไม่พัง)
//   PaySeen: กันโอนซ้ำข้ามการโหลดหน้า (F5/โหลดยอดใหม่) — portalPay ไม่เขียนฐานและไม่มีคีย์ idempotency (QR ล้วน · ไม่มีรายการจ่ายให้สร้างซ้ำ)
//     ความเสี่ยงจริงคือ "โอนซ้ำ" ⇒ จำครั้งแรกที่เห็น QR ของ (ร้าน · เลขอ้างอิง) ใน sessionStorage พร้อมยอด/ข้อความยอด/เวลาที่เห็น (รอบแก้ m1)
//     เปิดซ้ำยอดเท่าเดิม ⇒ แถบ "เปิดไปแล้วเมื่อ … อย่าโอนซ้ำ" · ยอดต่างจากที่จำ (มีใบใหม่ก่อนร้านบันทึกรับ) ⇒ แถบแดง "เคยเปิด QR ยอด {เดิม} … อย่าโอนยอดเต็มซ้ำ ติดต่อร้านก่อน"
//     (ยอดเดิมแสดงจากข้อความที่จำไว้ ไม่คำนวณ · เทียบยอดด้วย === เท่านั้น) · อ่าน/เขียนหลัง mount เท่านั้น (ไม่มี hydration ต่าง)
//     รอบแก้ m2: QR ค้างจากการย้อนกลับ ⇒ pageshow persisted โหลดหน้า · ผลเก่ากว่า 60 วิตอน mount ⇒ router.refresh() (เอกสาร Next: หน้าถูกนำกลับมาใช้ตอน back/forward)
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

export function CopyRef(p: { text: string }) {
  const t = useTranslations("agent.portal.pay");
  const [st, setSt] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    try {
      if (!navigator.clipboard) throw new Error("no clipboard");
      await navigator.clipboard.writeText(p.text);
      setSt("ok");
    } catch {
      setSt("fail");
    }
  };
  return (
    <>
      <button type="button" className="btn sm" onClick={() => void copy()} aria-live="polite">
        {st === "ok" ? t("copied") : t("copy")}
      </button>
      {st === "fail" ? (
        <span className="mu2" role="status" style={{ flex: "1 1 100%" }}>
          {t("copyFail")}
        </span>
      ) : null}
    </>
  );
}

const SEEN_PREFIX = "agp:pay-seen:v2:";
/** คีย์ที่จำ (บริสุทธิ์ · ใช้ซ้ำในชุดตรวจ) — ร้าน · เลขอ้างอิง (รอบแก้ m1: ไม่รวมยอด · ค่าที่เก็บ = ยอดครั้งแรก + ข้อความยอด/เวลาที่เห็น) */
export const paySeenKey = (shop: string, ref: string): string => `${SEEN_PREFIX}${shop}:${ref}`;
type Seen = { amount: number; amountText: string; when: string };
const seenOf = (raw: string | null): Seen | null => {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<Seen>;
    return typeof v.amount === "number" && typeof v.amountText === "string" && typeof v.when === "string" ? { amount: v.amount, amountText: v.amountText, when: v.when } : null;
  } catch {
    return null;
  }
};
/** QR ที่ค้างจากแคชของเบราว์เซอร์/เราเตอร์ (ย้อนกลับ) ⇒ โหลดยอดใหม่: bfcache (pageshow persisted) ⇒ โหลดหน้า · ผลเก่ากว่า 60 วิ ตอน mount (แคชเราเตอร์ของ Next ตอน back/forward) ⇒ router.refresh() */
const STALE_MS = 60_000;

export function PaySeen(p: { shop: string; refText: string; amount: number; amountText: string; whenText: string; generatedAt: string }) {
  const t = useTranslations("agent.portal.pay");
  const router = useRouter();
  const [first, setFirst] = useState<Seen | null>(null);
  useEffect(() => {
    const key = paySeenKey(p.shop, p.refText);
    let prev: Seen | null = null;
    try {
      prev = seenOf(window.sessionStorage.getItem(key));
      if (!prev) window.sessionStorage.setItem(key, JSON.stringify({ amount: p.amount, amountText: p.amountText, when: p.whenText }));
    } catch {
      prev = null; // โหมดส่วนตัว/ปิดที่เก็บ ⇒ ไม่มีแถบ (ข้อความ "อย่าโอนซ้ำ" ถาวรยังอยู่บนแผง)
    }
    setFirst(prev);
  }, [p.shop, p.refText, p.amount, p.amountText, p.whenText]);
  useEffect(() => {
    const at = Date.parse(p.generatedAt);
    if (Number.isFinite(at) && Date.now() - at > STALE_MS) router.refresh();
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [p.generatedAt, router]);
  if (!first) return null;
  const same = first.amount === p.amount;
  return (
    <div className={same ? "sbar acc pseen" : "sbar dg pseen"} role="status" data-seen={same ? "same" : "changed"}>
      <span className="ic" aria-hidden="true">
        {same ? "◷" : "!"}
      </span>
      <span>
        <b>{same ? t("seen", { when: first.when }) : t("seenOther", { amount: first.amountText, when: first.when })}</b>
      </span>
    </div>
  );
}
