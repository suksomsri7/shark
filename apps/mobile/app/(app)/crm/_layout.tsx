// โซน "CRM" ของแอปพนักงาน (ใบ C3.7 · ภาพ 13) — Stack ซ้อนใน Drawer ของกิจการ (expo-router เท่านั้น · ห้าม @react-navigation/*)
// ดีลของฉัน (index) · งานวันนี้ (tasks) · บันทึกสาย (call-log — เด้งเองหลังวางสาย) · สแกนนามบัตร (scan-card)
// useCallPrompt: กดโทรจากการ์ดดีล → กลับเข้าแอป (AppState active) → เปิดแผ่นบันทึกสายพร้อมระยะเวลา
import { Stack } from "expo-router";
import { useCallPrompt } from "@/src/lib/call-prompt";
import { useOwnAi } from "@/src/lib/own-ai";
import { NO_HOMES, ZONE_HOMES, zoneAnimation, zoneListeners } from "@/src/lib/zone-stack";
import { C } from "@/src/theme";

export default function CrmLayout() {
  useCallPrompt();
  const own = useOwnAi();
  // เปิดโซน n จากเมนู = ไม่เหลือจอเดิม (แจ้งเตือนเปิดไว้) ค้างข้างใต้
  return <Stack screenListeners={zoneListeners(own ? NO_HOMES : ZONE_HOMES.crm)} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: own ? "slide_from_right" : zoneAnimation(["n"], route.name) })} />;
}
