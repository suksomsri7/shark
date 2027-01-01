// หัวจอของจอระดับบนบนโทรศัพท์ (โครงจอใหม่ ชิ้น 2B · ภาพร่าง shell-5): เมนูย้ายลงแถบล่าง (PhoneNav) ⇒ หัวจอ = [ไอคอนกิจการ] ชื่อจอ … ปุ่มของจอนั้น
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useBusinessSwitcher } from "./BusinessSwitcherSheet";
import { BizIcon } from "./SecTopBar";

const BIZ = 32;

/** ไอคอนกิจการวงเล็กซ้ายสุดของหัวจอ — แตะ = แผ่นกิจการ (สลับร้าน) */
export function BizDot() {
  const switcher = useBusinessSwitcher();
  return <BizIcon testID="sec-top-biz" sz={BIZ} chevron={false} onPress={() => switcher.open()} />;
}

/** `flush` = จอที่เนื้อหาไม่มีขอบข้างของตัวเอง (หน้าระบบ WebView) */
export function PhoneHead({ title, testID, right, flush = false }: { title: string; testID?: string; right?: ReactNode; flush?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[styles.head, flush && styles.flush]}>
      <BizDot />
      <Text testID={testID} accessibilityRole="header" style={[styles.t, { color: c.text }]} numberOfLines={1}>
        {title}
      </Text>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  // หน้าเลื่อนเว้นบน 14 ⇒ หัวจออยู่ระดับเดียวกับบอร์ดงาน/CRM (7)
  head: { height: 52, marginTop: -7, flexDirection: "row", alignItems: "center", gap: 10 },
  flush: { paddingHorizontal: 20, marginTop: 7 },
  t: { flex: 1, fontSize: 19, lineHeight: 27, fontWeight: "700" },
});
