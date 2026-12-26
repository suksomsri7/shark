// หัวจอของ CRM (คัดจาก features/kanban/TopBar.tsx · แบบ .top .tt): ไอคอนเปล่าไม่มีพื้น · ชื่อชิดซ้าย · `right` = ปุ่มขวา
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useCrmT } from "./strings";
import { PlainIconBtn } from "./ui";

/** ขอบบนที่ AiryScreen เว้นอย่างน้อย (Screen.tsx MIN_TOP) */
const SCREEN_MIN_TOP = 47;
/** โทรศัพท์: แถบบนเริ่มที่ 54 ตามแบบ (.ph padding-top) */
const PHONE_TOP = 54;
/** แท็บเล็ต: แถบสถานะสูง 24 — ของกลางเว้น 47 เท่าโทรศัพท์ เนื้อหาจึงต่ำไป ดึงขึ้นเท่าส่วนที่เกิน */
const TABLET_TOP = 24;

/** ระยะที่หัวจอต้องขยับจากขอบที่ AiryScreen เว้นไว้ */
export function useTopShift(wide: boolean): number {
  const insets = useSafeAreaInsets();
  const given = Math.max(insets.top, SCREEN_MIN_TOP);
  return wide ? Math.max(insets.top, TABLET_TOP) - given : Math.max(0, PHONE_TOP - given);
}

/** `quiet` = หัวจอดีล (.tt 15/500 เทา ปุ่ม x) */
export function CrmTopBar({ title, wide, onBack, screen, middle, right, quiet = false, closes = quiet }: { title: string; wide: boolean; /** ไม่ส่ง = ไม่มีปุ่มกลับ (แท็บเล็ตมีรางซ้าย) */ onBack?: () => void; screen: string; /** แท็บเล็ต: แถบแท็บอยู่ต่อจากชื่อ (แบบ TabDeals) */ middle?: ReactNode; right?: ReactNode; quiet?: boolean; /** ปุ่มปิดแทนปุ่มกลับ */ closes?: boolean }) {
  const { c } = useTheme();
  const t = useCrmT();
  const marginTop = useTopShift(wide);
  return (
    <View style={[styles.bar, wide && styles.wide, { marginTop }]}>
      {onBack ? <PlainIconBtn testID={`crm.${screen}.back`} icon={closes ? "x" : "chevron-left"} label={t(closes ? "close" : "back")} onPress={onBack} /> : null}
      <Text accessibilityRole="header" style={[styles.t, wide && styles.tWide, middle ? styles.tShort : null, { color: c.text }, quiet && [styles.quiet, { color: c.textDim }]]} numberOfLines={1}>
        {title}
      </Text>
      {middle ? <View style={styles.middle}>{middle}</View> : null}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 52, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12 },
  wide: { height: 64, paddingTop: 8, paddingRight: 20 },
  t: { flex: 1, paddingLeft: 4, fontSize: 19, lineHeight: 27, fontWeight: "700" },
  quiet: { fontSize: 15, lineHeight: 22, fontWeight: "500" },
  tShort: { flexGrow: 0, flexShrink: 1, flexBasis: "auto", paddingRight: 20 },
  middle: { flex: 1 },
  tWide: { fontSize: 22, lineHeight: 31 },
});
