"use client";

// audit 1214 H-01 — รูปแบบกลาง "บันทึกแล้วพาไปหน้ารายการ" ของแผ่น/โมดัลในโมดูลบัญชี (ตามแบบ DocEditorV2 หลัง UR4)
//
// อาการเดิม (FinanceModal · FinanceTransferModal · ContactModal · ProductModal · LedgerModal · RecurringRuleForm):
//   บันทึกสำเร็จ (POST 200) แต่แผ่นค้าง "กำลังบันทึก…" · URL ไม่เปลี่ยน · รายการไม่รีเฟรช → ผู้ใช้กดซ้ำ = รายการซ้ำ
//   สาเหตุ: เรียก `router.push(href)` แล้ว `router.refresh()` ติดกัน — refresh ทำงานกับ URL "ปัจจุบัน" (ยังเป็น `?new=1`
//   เพราะ push ยังไม่ commit) ⇒ ยกเลิกการเปลี่ยนหน้า แล้วโหลดหน้าเดิมพร้อมแผ่นเปิดอยู่ซ้ำ (เห็นใน network: GET `?_rsc` ของ
//   ปลายทางถูก abort ตามด้วย GET `?new=1&_rsc`) · หน้าเหล่านี้เป็น dynamic ⇒ push อย่างเดียวได้ข้อมูลใหม่อยู่แล้ว
//
// กติกาเดียวกับ DocEditorV2 (UR4):
//   (1) ตั้ง busy แบบ urgent ก่อน startTransition (ป้าย "กำลังบันทึก…" ขึ้นทันที) · ตัวกันกดซ้ำเป็น ref (อ่านค่าปัจจุบันเสมอ)
//   (2) router.push หลัง await ห่อ startTransition อีกชั้น ⇒ busy ค้างจนหน้าปลายทางขึ้นจริง (แผ่นปิดเพราะ URL ไม่มี ?new แล้ว)
//   (3) ล้ม/อยู่หน้าเดิม ⇒ ปลด busy ให้แก้แล้วกดใหม่ได้ (ข้อมูลที่กรอกไม่หาย — state ของแผ่นไม่ถูกล้าง)
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export function useSaveNavigate() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const sawPendingRef = useRef(false);

  const release = useCallback(() => {
    busyRef.current = false;
    setBusy(false);
  }, []);

  // transition จบแล้วแต่ยังไม่ได้ออกจากหน้า (เช่น push ล้ม) → ปลดให้กดใหม่ได้
  useEffect(() => {
    if (pending) {
      sawPendingRef.current = true;
      return;
    }
    if (sawPendingRef.current && busyRef.current) release();
    sawPendingRef.current = false;
  }, [pending, release]);

  /**
   * `work` คืน href ปลายทางเมื่อสำเร็จ · คืน null/undefined = อยู่หน้าเดิม (ผู้เรียกแสดงข้อผิดพลาดเอง)
   * คืน false ถ้าถูกกันกดซ้ำ (งานก่อนหน้ายังไม่จบ)
   */
  const run = useCallback(
    (work: () => Promise<string | null | undefined | void>): boolean => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusy(true);
      startTransition(async () => {
        let href: string | null | undefined | void;
        try {
          href = await work();
        } catch (e) {
          release();
          throw e;
        }
        if (!href) {
          release();
          return;
        }
        const target = href;
        startTransition(() => {
          router.push(target);
        });
      });
      return true;
    },
    [router, release],
  );

  return { busy: busy || pending, run, release };
}
