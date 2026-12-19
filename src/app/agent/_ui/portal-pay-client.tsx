"use client";
// ค · ส่วนลูกข่ายเล็กของแผงจ่าย (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค-3) — ไม่มี server action · ไม่มีเงิน · ไม่จัดรูปวันเวลา (ข้อความเวลามาจากเซิร์ฟเวอร์)
//   CopyRef: คัดลอกเลขอ้างอิง (refText ของบริการ) · clipboard ล้ม ⇒ ข้อความให้คัดลอกเอง (หน้าไม่พัง)
//   PaySeen: กันโอนซ้ำข้ามการโหลดหน้า (F5/โหลดยอดใหม่) — portalPay ไม่เขียนฐานและไม่มีคีย์ idempotency (QR ล้วน · ไม่มีรายการจ่ายให้สร้างซ้ำ)
//     ความเสี่ยงจริงคือ "โอนซ้ำ" ⇒ จำครั้งแรกที่เห็น QR ของ (ร้าน · เลขอ้างอิง · ยอด) ใน sessionStorage · เปิดซ้ำ ⇒ แถบเตือน "เปิดไปแล้วเมื่อ … อย่าโอนซ้ำ"
//     คีย์ไม่เปลี่ยนเมื่อโหลดหน้าใหม่ (ไม่ขึ้นกับ generatedAt) · ยอด/เลขอ้างอิงเปลี่ยน (ร้านบันทึกรับเงินแล้ว) ⇒ คีย์ใหม่ · อ่าน/เขียนหลัง mount เท่านั้น (ไม่มี hydration ต่าง)
import { useEffect, useState } from "react";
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

const SEEN_PREFIX = "agp:pay-seen:v1:";
/** คีย์ที่จำ (บริสุทธิ์ · ใช้ซ้ำในชุดตรวจ) — ร้าน · เลขอ้างอิง · ยอด (สตางค์จากบริการ · ใช้เป็นข้อความ ไม่คำนวณ) */
export const paySeenKey = (shop: string, ref: string, amount: number): string => `${SEEN_PREFIX}${shop}:${ref}:${String(amount)}`;

export function PaySeen(p: { shop: string; refText: string; amount: number; whenText: string }) {
  const t = useTranslations("agent.portal.pay");
  const [first, setFirst] = useState<string | null>(null);
  useEffect(() => {
    const key = paySeenKey(p.shop, p.refText, p.amount);
    let prev: string | null = null;
    try {
      prev = window.sessionStorage.getItem(key);
      if (!prev) window.sessionStorage.setItem(key, p.whenText);
    } catch {
      prev = null; // โหมดส่วนตัว/ปิดที่เก็บ ⇒ ไม่มีแถบ (ข้อความ "อย่าโอนซ้ำ" ถาวรยังอยู่บนแผง)
    }
    if (prev) setFirst(prev);
  }, [p.shop, p.refText, p.amount, p.whenText]);
  if (!first) return null;
  return (
    <div className="sbar acc pseen" role="status">
      <span className="ic" aria-hidden="true">
        ◷
      </span>
      <span>
        <b>{t("seen", { when: first })}</b>
      </span>
    </div>
  );
}
