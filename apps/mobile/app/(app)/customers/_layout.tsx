// โซนลูกค้า (ใบ S2.1 · แบบ ฉ K1–K3) — Stack ซ้อนใน Drawer ของกิจการ
// ไม่มีแถบล่าง (ไม่ใช้ navigator แบบแท็บ) · ปุ่มกลับย้อนตาม stack จริง (แบบเดียวกับ crm/member ของ 1.0)
// BusinessSwitcherHost = ชีตสลับกิจการชั้นบนสุดของโซน · useSecretaryZone = secretary/me ต่อผู้ใช้ + badge กลาง
// S2.13: StatusBar ตามธีม (ThemedStatusBar — useTheme · ถอดเมื่อโซนหลุด focus ⇒ จอ 1.0 กลับเป็น style="dark")
import { Stack } from "expo-router";
import { BusinessSwitcherHost } from "@/src/components/secretary/BusinessSwitcherSheet";
import { useSecretaryZone } from "@/src/api/secretary";
import { useOwnAi } from "@/src/lib/own-ai";
import { NO_HOMES, ZONE_HOMES, zoneAnimation, zoneListeners } from "@/src/lib/zone-stack";
import { CustomersThemeProvider, useTheme } from "@/src/theme/index";
import { ThemedStatusBar } from "@/src/components/airy/ThemedStatusBar";

// R-S2.1a: เปิดจาก deep link/push แล้วกดกลับ = รากโซน (ไม่ใช่หน้าแรก 1.0)
export const unstable_settings = { initialRouteName: "index" };

export default function CustomersLayout() {
  const { c } = useTheme();
  const HOMES = useOwnAi() ? NO_HOMES : ZONE_HOMES.customers; // ปลายทางของเมนู: เปลี่ยนอยู่กับที่ ไม่ค้างใน stack (src/lib/zone-stack.ts)
  useSecretaryZone(); // R-S2.1b/e: secretary/me ต่อ user.id + badge ของโซน (focus/foreground)
  return (
    <BusinessSwitcherHost>
      <ThemedStatusBar />
      <CustomersThemeProvider>
        <Stack screenListeners={zoneListeners(HOMES)} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: c.shell.bg }, animation: zoneAnimation(HOMES, route.name) })} />
      </CustomersThemeProvider>
    </BusinessSwitcherHost>
  );
}
