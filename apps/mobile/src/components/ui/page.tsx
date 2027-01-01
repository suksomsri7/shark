// คอลัมน์เนื้อหาบนจอกว้าง (iPad/แท็บเล็ต) — โทรศัพท์: กว้างเต็มจอเหมือนเดิม
// 22 ธ.ค. (เจ้าของ · แท็บเล็ต Android แนวนอน): 720 เหลือที่ว่างสองข้าง "ไม่เต็มจอ" ⇒ ขยายเต็มจอ เพดาน 1280 (กันจอใหญ่มากยืดเกิน)
// ใช้ครอบ "เนื้อหา" ของจอ native (login / dna / sessions / chat) — WebView dashboard ไม่ต้อง เว็บ responsive เอง
import type { ReactNode } from "react";
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from "react-native";

export const PAGE_MAX_WIDTH = 1280;

export function useWideScreen(): boolean {
  const { width } = useWindowDimensions();
  return width >= 700;
}

// style ใส่กับ container ใดก็ได้ (View/KeyboardAvoidingView/FlatList) — คอลัมน์กลางจอ ไม่กระทบ iPhone
export const pageColumn = StyleSheet.create({
  column: { width: "100%", maxWidth: PAGE_MAX_WIDTH, alignSelf: "center" },
}).column;

export function PageColumn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.column, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  column: { flex: 1, width: "100%", maxWidth: PAGE_MAX_WIDTH, alignSelf: "center" },
});
