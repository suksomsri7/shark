// หัวจอของบอร์ดงาน (แบบ .top .tt): ไอคอนเปล่าไม่มีพื้น · ชื่อชิดซ้าย · `right` = ปุ่มขวา (ใส่เฉพาะที่กดได้จริง)
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useKbT } from "./strings";
import { PlainIconBtn } from "./ui";

/** โทรศัพท์: หัวจอห่างขอบบนแผ่น (ภาพร่างโครงจอ shell-5) · แท็บเล็ต = AiryScreen เว้นในแผ่นให้แล้ว (SHEET_PAD_TOP) */
const PHONE_TOP = 7;

/** `quiet` = หัวจอการ์ด (.tt 15/500 เทา ปุ่ม x) */
export function KbTopBar({ title, wide, onBack, lead, screen, right, field, quiet = false, cross = quiet, hold = false }: { title: string; wide: boolean; /** ไม่ส่ง = ไม่มีปุ่มกลับ (แท็บเล็ตมีรางซ้าย) */ onBack?: () => void; /** ซ้ายสุดแทนปุ่มกลับ (โทรศัพท์ จอระดับบน = ไอคอนกิจการ) */ lead?: ReactNode; screen: string; right?: ReactNode; /** แทนชื่อจอ (ช่องค้นหา) */ field?: ReactNode; quiet?: boolean; /** ปุ่มซ้าย = x (ออกจากโหมด) */ cross?: boolean; /** ซ่อนปุ่มซ้ายชั่วคราว (รอผลบันทึก) โดยชื่อไม่ขยับ */ hold?: boolean }) {
  const { c } = useTheme();
  const t = useKbT();
  const marginTop = wide ? 0 : PHONE_TOP;
  return (
    <View style={[styles.bar, wide && styles.wide, field ? styles.withField : null, { marginTop }]}>
      {hold ? <View style={styles.hold} /> : onBack ? <PlainIconBtn testID={`kanban.${screen}.back`} icon={cross ? "x" : "chevron-left"} label={t(cross ? "close" : "back")} onPress={onBack} /> : lead ? <View style={styles.lead}>{lead}</View> : null}
      {field ?? (
        <Text accessibilityRole="header" style={[styles.t, wide && styles.tWide, { color: c.text }, quiet && [styles.quiet, { color: c.textDim }]]} numberOfLines={1}>
          {title}
        </Text>
      )}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 52, flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12 },
  wide: { height: 64, paddingTop: 8, paddingLeft: 16, paddingRight: 20 },
  withField: { gap: 8, paddingRight: 20 },
  lead: { paddingLeft: 8, paddingRight: 2 },
  hold: { width: 44, height: 44 },
  t: { flex: 1, paddingLeft: 4, fontSize: 19, lineHeight: 27, fontWeight: "700" },
  quiet: { fontSize: 15, lineHeight: 22, fontWeight: "500" },
  tWide: { fontSize: 22, lineHeight: 31 },
});
