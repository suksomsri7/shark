// ทางเข้าเดิมของจอประทับสแตมป์ (ลิงก์/ปุ่มเก่า) → ไปจอสมาชิกรายคนแล้วเปิดแผ่นประทับตราแทน (ไม่เรียก /api/mobile/member/stamp เดิมอีก)
import { Redirect, useLocalSearchParams } from "expo-router";

export default function MemberStampRedirect() {
  const { customerId, sys } = useLocalSearchParams<{ customerId?: string; sys?: string }>();
  if (!customerId) return <Redirect href="/member" />;
  return <Redirect href={{ pathname: "/member/[customerId]", params: { customerId: String(customerId), open: "stamp", ...(sys ? { sys: String(sys) } : {}) } }} />;
}
