// หัวจอของ CRM (คัดจาก features/kanban/TopBar.tsx · แบบ .top .tt): ไอคอนเปล่าไม่มีพื้น · ชื่อชิดซ้าย · `right` = ปุ่มขวา
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useCrmT } from "./strings";
import { PlainIconBtn } from "./ui";

/** โทรศัพท์: หัวจอห่างขอบบนแผ่น (ภาพร่างโครงจอ shell-5) · แท็บเล็ต = AiryScreen เว้นในแผ่นให้แล้ว (SHEET_PAD_TOP) */
const PHONE_TOP = 7;

/** ระยะหัวจอจากขอบบนแผ่น (ไม่รวมที่ AiryScreen เว้นไว้) */
export function useTopShift(wide: boolean): number {
  return wide ? 0 : PHONE_TOP;
}

/** `quiet` = หัวจอดีล (.tt 15/500 เทา ปุ่ม x) */
export function CrmTopBar({ title, wide, onBack, lead, screen, middle, right, quiet = false, closes = quiet }: { title: string; wide: boolean; /** ไม่ส่ง = ไม่มีปุ่มกลับ (แท็บเล็ตมีรางซ้าย) */ onBack?: () => void; /** ซ้ายสุดแทนปุ่มกลับ (โทรศัพท์ จอระดับบน = ไอคอนกิจการ) */ lead?: ReactNode; screen: string; /** แท็บเล็ต: แถบแท็บอยู่ต่อจากชื่อ (แบบ TabDeals) */ middle?: ReactNode; right?: ReactNode; quiet?: boolean; /** ปุ่มปิดแทนปุ่มกลับ */ closes?: boolean }) {
  const { c } = useTheme();
  const t = useCrmT();
  const marginTop = useTopShift(wide);
  return (
    <View style={[styles.bar, wide && styles.wide, { marginTop }]}>
      {onBack ? <PlainIconBtn testID={`crm.${screen}.back`} icon={closes ? "x" : "chevron-left"} label={t(closes ? "close" : "back")} onPress={onBack} /> : lead ? <View style={styles.lead}>{lead}</View> : null}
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
  lead: { paddingLeft: 8, paddingRight: 2 },
  wide: { height: 64, paddingTop: 8, paddingLeft: 16, paddingRight: 20 },
  t: { flex: 1, paddingLeft: 4, fontSize: 19, lineHeight: 27, fontWeight: "700" },
  quiet: { fontSize: 15, lineHeight: 22, fontWeight: "500" },
  tShort: { flexGrow: 0, flexShrink: 1, flexBasis: "auto", paddingRight: 20 },
  middle: { flex: 1 },
  tWide: { fontSize: 22, lineHeight: 31 },
});
