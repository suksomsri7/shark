// พื้นจอ Airy (.screen) — สีฐาน + วงไล่สี 4 จุดจากธีม · เว้นขอบบนตาม safe area · S2.13: แถบสถานะตามธีม (ThemedStatusBar)
// 14 พ.ย. (เจ้าของสั่ง iPad): เนื้อหาอยู่ในคอลัมน์กลางกว้างไม่เกิน PAGE_MAX_WIDTH · พื้นไล่สีเต็มจอ · iPhone = เต็มจอเหมือนเดิม
//   ของที่วาง absolute (ช่องพิมพ์ลอย/ปุ่มล่าง) อิงคอลัมน์นี้ ⇒ อยู่กลางจอตามเนื้อหา
// 9 ธ.ค. (เจ้าของ · แท็บเล็ต Android): แถบบนต้องกว้างเต็มจอเหมือนหน้าแดชบอร์ด ⇒ prop topBar วาดนอกคอลัมน์
//   ใช้คู่ useWideScreen(): จอกว้างส่ง topBar มาที่นี่ · จอโทรศัพท์คงไว้ในเนื้อหาเลื่อนตามเดิม
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { screenBg, useTheme } from "@/src/theme/index";
import { ThemedStatusBar } from "./ThemedStatusBar";
import { PageColumn } from "@/src/components/ui/page";
import { RAIL_W, RailCtx } from "@/src/components/ui/rail";

/** ขอบบนขั้นต่ำเมื่อเครื่องไม่รายงาน safe area (เว็บ) = แถบสถานะของ iPhone 390×844 */
const MIN_TOP = 47;

export function AiryScreen({ children, testID, topBar }: { children?: ReactNode; testID?: string; topBar?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View testID={testID} style={[styles.root, screenBg(c), { paddingTop: Math.max(insets.top, MIN_TOP), paddingBottom: insets.bottom }]}>
      <ThemedStatusBar />
      {topBar ? (
        // 22 ธ.ค.: จอกว้าง = รางไอคอนด้านซ้าย (SecTopBar วาดแนวตั้งเมื่ออยู่ใต้ RailCtx) + เนื้อหาทางขวา
        <View style={styles.row}>
          <RailCtx.Provider value={true}>
            <View style={styles.rail}>{topBar}</View>
          </RailCtx.Provider>
          <PageColumn style={styles.col}>{children}</PageColumn>
        </View>
      ) : (
        <PageColumn>{children}</PageColumn>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  // ตรงกับแถบบนของหน้าแดชบอร์ด (app/(app)/index.tsx styles.bar)
  row: { flex: 1, flexDirection: "row" },
  // ในแถว: alignSelf center ของ PageColumn = จัดกลางแนวตั้ง (เนื้อหาถูกดันขึ้น) ⇒ ยืดเต็มความสูงแทน
  col: { alignSelf: "stretch", width: "auto" },
  rail: { width: RAIL_W, paddingTop: 6, paddingBottom: 10 },
});
