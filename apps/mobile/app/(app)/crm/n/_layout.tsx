// โซน CRM รุ่น native (C3 · C4) — Stack ซ้อนใน crm/_layout เดิม · จอเดิม (crm/index · tasks · call-log · scan-card) ไม่เปลี่ยน
//   เข้าได้ทางลิงก์ตรงเท่านั้นจนกว่าฐานเปิดสวิตช์ (คำขอใน ledger/native-plan/crm/briefs/C3-notes.md)
import { View } from "react-native";
import { Stack } from "expo-router";
import { useSecretaryZone } from "@/src/api/secretary";
import { ThemedStatusBar } from "@/src/components/airy";
import { BusinessSwitcherHost } from "@/src/components/secretary/BusinessSwitcherSheet";
import { CallHost } from "@/src/features/crm/CallHost";
import { useOwnAi } from "@/src/lib/own-ai";
import { NO_HOMES, ZONE_HOMES, zoneAnimation, zoneListeners } from "@/src/lib/zone-stack";
import { useTheme } from "@/src/theme/index";

export const unstable_settings = { initialRouteName: "index" };

export default function CrmNativeLayout() {
  const { c } = useTheme();
  const HOMES = useOwnAi() ? NO_HOMES : ZONE_HOMES.crmN; // ปลายทางของเมนู: เปลี่ยนอยู่กับที่ ไม่ค้างใน stack (src/lib/zone-stack.ts)
  useSecretaryZone(); // ภาษา + badge ของรางซ้าย
  return (
    <BusinessSwitcherHost>
      <ThemedStatusBar />
      <View style={{ flex: 1 }}>
        <Stack screenListeners={zoneListeners(HOMES)} screenOptions={({ route }) => ({ headerShown: false, contentStyle: { backgroundColor: c.shell.bg }, animation: zoneAnimation(HOMES, route.name) })} />
        {/* แผ่นบันทึกสาย: ชั้นเดียวของโซน — เด้งเองเมื่อกลับเข้าแอปหลังกดโทรจากจอใหม่ */}
        <CallHost />
      </View>
    </BusinessSwitcherHost>
  );
}
