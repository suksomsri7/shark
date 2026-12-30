// ด่าน "ร้านเดิม" ของจอย่อยสมาชิก — จอเป็นของร้านที่เปิดอยู่ตอนเข้าจอ: สลับร้าน = ถอดเนื้อจอทันที (ของที่พิมพ์ไม่ค้าง) แล้วถอยกลับหน้าแรกสมาชิกเมื่อจอนี้อยู่ข้างหน้า
//   แบบเดียวกับ kanban/c/[cardId] และ crm/n/d/[dealId] · รายการที่ยังไม่รู้ผลอยู่ในที่ตรึงของ api.ts (แยกตามร้าน) จึงไม่หายไปกับจอ
import { useCallback, useState, type ReactNode } from "react";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "@/src/lib/auth-context";

export function SameShop({ children }: { children: ReactNode }) {
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  return <Held activeTenantId={activeTenantId}>{children}</Held>;
}

function Held({ activeTenantId, children }: { activeTenantId: string; children: ReactNode }) {
  const router = useRouter();
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/member");
    }, [sameShop, router]),
  );
  return sameShop ? <>{children}</> : null;
}
