// โซนเลขา AI (ใบ S2.1) — Stack ซ้อนใน Drawer ของกิจการ · ห้องงาน/ตั้งค่า/ทีม/ช่วยเหลือ/ตั้งชื่อเลขา
// ไม่มีแถบล่าง (ไม่ใช้ navigator แบบแท็บ) · ปุ่มกลับย้อนตาม stack จริง (แบบเดียวกับ crm/member ของ 1.0)
// BusinessSwitcherHost = ชีตสลับกิจการชั้นบนสุดของโซน · CAL2.6: CalSheetHost = แผ่นเพิ่ม/แก้เตือน + แผ่นเลือกของปุ่ม + · useSecretaryZone = secretary/me ต่อผู้ใช้ + badge กลาง
// S2.13: StatusBar ตามธีม (ThemedStatusBar — useTheme · ถอดเมื่อโซนหลุด focus ⇒ จอ 1.0 กลับเป็น style="dark")
import { Stack } from "expo-router";
import { BusinessSwitcherHost } from "@/src/components/secretary/BusinessSwitcherSheet";
import { CalSheetHost } from "@/src/components/calendar/AddCalSheet";
import { useSecretaryZone } from "@/src/api/secretary";
import { useOwnAi } from "@/src/lib/own-ai";
import { zoneAnimation, zoneListeners } from "@/src/lib/zone-stack";
import { useTheme } from "@/src/theme/index";
import { ThemedStatusBar } from "@/src/components/airy/ThemedStatusBar";

// R-S2.1a: เปิดจาก deep link/push แล้วกดกลับ = รากโซน (ไม่ใช่หน้าแรก 1.0)
export const unstable_settings = { initialRouteName: "index" };

/** ปลายทางของเมนู: เปลี่ยนอยู่กับที่ ไม่สไลด์ ไม่ค้างใน stack (src/lib/zone-stack.ts) */
const MENU = ["inbox", "calendar/index", "staff/index", "settings/index"];
const NONE: string[] = [];

export default function SecretaryLayout() {
  const { c } = useTheme();
  const HOMES = useOwnAi() ? NONE : MENU; // เปิด AI ของเรา = จอเหล่านี้เข้าจากห้อง/หน้าเลขาได้ ⇒ ย้อนตาม stack เดิม
  useSecretaryZone(); // R-S2.1b/e: secretary/me ต่อ user.id + badge ของโซน (focus/foreground)
  return (
    <BusinessSwitcherHost>
      <CalSheetHost>
        <ThemedStatusBar />
        <Stack screenListeners={zoneListeners(HOMES)} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: c.shell.bg }, animation: zoneAnimation(HOMES, route.name) })} />
      </CalSheetHost>
    </BusinessSwitcherHost>
  );
}
