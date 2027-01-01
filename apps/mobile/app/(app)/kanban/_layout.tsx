// โซนบอร์ดงาน (native K4) — Stack ซ้อนใน Drawer ของกิจการ แบบเดียวกับ customers/_layout · เข้าจากไอคอนระบบเมื่อแพลตฟอร์มเปิดสวิตช์ native ให้ร้าน (src/lib/native-systems.ts)
import { Stack } from "expo-router";
import { useSecretaryZone } from "@/src/api/secretary";
import { ThemedStatusBar } from "@/src/components/airy";
import { BusinessSwitcherHost } from "@/src/components/secretary/BusinessSwitcherSheet";
import { ZONE_HOMES, zoneAnimation, zoneListeners } from "@/src/lib/zone-stack";
import { useTheme } from "@/src/theme/index";

export const unstable_settings = { initialRouteName: "index" };

/** ปลายทางของเมนู: เปลี่ยนอยู่กับที่ ไม่สไลด์ ไม่ค้างใน stack (src/lib/zone-stack.ts) */
const HOMES = ZONE_HOMES.kanban;

export default function KanbanLayout() {
  const { c } = useTheme();
  useSecretaryZone(); // ภาษา + badge ของรางซ้าย
  return (
    <BusinessSwitcherHost>
      <ThemedStatusBar />
      <Stack screenListeners={zoneListeners(HOMES)} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: c.shell.bg }, animation: zoneAnimation(HOMES, route.name) })} />
    </BusinessSwitcherHost>
  );
}
