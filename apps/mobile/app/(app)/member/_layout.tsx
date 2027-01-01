// โซนสมาชิก (native M5a) — Stack ซ้อนใน Drawer ของกิจการ แบบเดียวกับ customers/kanban
// หน้าแรก (index) → สมาชิกรายคน ([customerId]) · รอรับของรางวัล (fulfil) · สมัครสมาชิก (new) · แผ่นให้แต้ม/ประทับตราเปิดในจอสมาชิกรายคน
import { Stack } from "expo-router";
import { useSecretaryZone } from "@/src/api/secretary";
import { ThemedStatusBar } from "@/src/components/airy";
import { BusinessSwitcherHost } from "@/src/components/secretary/BusinessSwitcherSheet";
import { useOwnAi } from "@/src/lib/own-ai";
import { NO_HOMES, ZONE_HOMES, zoneAnimation, zoneListeners } from "@/src/lib/zone-stack";
import { useTheme } from "@/src/theme/index";

export const unstable_settings = { initialRouteName: "index" };

export default function MemberLayout() {
  const { c } = useTheme();
  const HOMES = useOwnAi() ? NO_HOMES : ZONE_HOMES.member; // ปลายทางของเมนู: เปลี่ยนอยู่กับที่ ไม่ค้างใน stack (src/lib/zone-stack.ts)
  useSecretaryZone(); // ภาษา + badge ของรางซ้าย
  return (
    <BusinessSwitcherHost>
      <ThemedStatusBar />
      <Stack screenListeners={zoneListeners(HOMES)} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: c.shell.bg }, animation: zoneAnimation(HOMES, route.name) })} />
    </BusinessSwitcherHost>
  );
}
