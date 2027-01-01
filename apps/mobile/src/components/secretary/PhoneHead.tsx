// หัวจอ + ปุ่ม + ของจอระดับบนบนโทรศัพท์ (โครงจอใหม่ ชิ้น 2B · ภาพร่าง shell-5): เมนูย้ายลงแถบล่าง (PhoneNav) ⇒ หัวจอ = [ไอคอนกิจการ] ชื่อจอ … ปุ่มของจอนั้น
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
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

/** ปุ่ม + มุมขวาล่างในแผ่นขาว — ขนาด/ตำแหน่งเดียวกับปุ่ม + ของบอร์ดงานและ CRM */
export function PhoneFab({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.fab, { backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      <Icon name="plus" size={28} color={c.onAccent} />
    </Pressable>
  );
}

const FAB = 60;
/** ที่ว่างท้ายรายการให้พ้นปุ่ม + */
export const PHONE_FAB_PAD = CTA_BOTTOM + FAB + 20;

const styles = StyleSheet.create({
  // หน้าเลื่อนเว้นบน 14 ⇒ หัวจออยู่ระดับเดียวกับบอร์ดงาน/CRM (7)
  head: { height: 52, marginTop: -7, flexDirection: "row", alignItems: "center", gap: 10 },
  flush: { paddingHorizontal: 20, marginTop: 7 },
  t: { flex: 1, fontSize: 19, lineHeight: 27, fontWeight: "700" },
  fab: { position: "absolute", right: 20, bottom: CTA_BOTTOM, width: FAB, height: FAB, borderRadius: FAB / 2, alignItems: "center", justifyContent: "center" },
});
