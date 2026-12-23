// หัวจอของบอร์ดงาน = TopBar กลาง + ชื่อชิดซ้าย (แบบ .top .tt) · ปุ่มที่ยังไม่เปิดใช้ใน K4 แสดงจางและแตะไม่ได้
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { IconBtn, TopBar, type IconName } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useKbT } from "./strings";

export function KbTopBar({ title, wide, onBack, screen, right }: { title: string; wide: boolean; onBack: () => void; screen: string; right?: ReactNode }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={[styles.wrap, wide && styles.wide]}>
      <TopBar
        left={<IconBtn testID={`kanban.${screen}.back`} icon="chevron-left" label={t("back")} onPress={onBack} />}
        center={
          <Text accessibilityRole="header" style={[styles.t, wide && styles.tWide, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
        }
        right={right}
      />
    </View>
  );
}

/** ปุ่มที่มีในแบบแต่ยังไม่ทำงานใน K4 (ค้นหา · กรอง · ⋯) — ไม่เรียก op */
export function SoonBtn({ icon, label, testID }: { icon: IconName; label: string; testID: string }) {
  const t = useKbT();
  return (
    <View pointerEvents="none" style={styles.off} accessibilityState={{ disabled: true }} accessibilityHint={t("soon")}>
      <IconBtn testID={testID} icon={icon} label={label} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12 },
  wide: { height: 64, justifyContent: "center", paddingRight: 20 },
  t: { alignSelf: "stretch", fontSize: 19, lineHeight: 26, fontWeight: "700" },
  tWide: { fontSize: 22, lineHeight: 30 },
  off: { opacity: 0.35 },
});
