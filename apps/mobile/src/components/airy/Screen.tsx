// พื้นจอ Airy: พื้นเทาของโครง (c.shell.bg) + เนื้อหาในแผ่นขาวมุมมน (c.bg.base) — ภาพร่าง app-shell-v2-mock · เจ้าของยืนยัน 1 ม.ค. 2570 · ระยะ/มุมอยู่ที่ ui/shell.ts
//   แท็บเล็ต: แผ่นอยู่ขวาของราง (ไม่มีราง = เว้นขอบซ้ายเท่าขวา) · โทรศัพท์: เว้นขอบข้าง 8 ขอบบนตาม safe area เหมือนเดิม
// 14 พ.ย. (เจ้าของสั่ง iPad): เนื้อหาอยู่ในคอลัมน์กลางกว้างไม่เกิน PAGE_MAX_WIDTH (มีราง = เต็มแผ่น)
//   ของที่วาง absolute (ช่องพิมพ์ลอย/ปุ่มล่าง/แผงขวา) อิงคอลัมน์นี้ ⇒ อยู่ในแผ่นเสมอ (แผ่นตัดขอบตามมุมมน)
// 9 ธ.ค. (เจ้าของ · แท็บเล็ต Android): prop topBar วาดนอกคอลัมน์
//   ใช้คู่ useWideScreen(): จอกว้างส่ง topBar มาที่นี่ · โทรศัพท์ส่ง navBar (ชิ้น 2B): SecTopBar ตัวเดียวกันเป็นแถบเมนูล่างบนพื้นเทา — เฉพาะจอระดับบน จอลึกไม่ส่ง = ไม่มีแถบ
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { shadow, useTheme } from "@/src/theme/index";
import { ThemedStatusBar } from "./ThemedStatusBar";
import { PageColumn, useWideScreen } from "@/src/components/ui/page";
import { NavCoverCtx, NavCoveredCtx, PhoneNavCtx, RAIL_W, RailCtx } from "@/src/components/ui/rail";
import { NAV_H, navPad, SHEET_GAP, SHEET_GAP_PHONE, SHEET_PAD_TOP, SHEET_RADIUS, SHEET_RADIUS_PHONE } from "@/src/components/ui/shell";

/** ขอบบนขั้นต่ำเมื่อเครื่องไม่รายงาน safe area (เว็บ) = แถบสถานะของ iPhone 390×844 */
const MIN_TOP = 47;

/** คีย์บอร์ดเปิดอยู่ = แถบล่างซ่อนและคืนที่ให้แผ่นขาว (ไม่ลอยเหนือคีย์บอร์ด) · `on` = จอนี้มีแถบ */
export function useKeyboardOpen(on: boolean): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!on) return;
    setOpen(Keyboard.isVisible?.() ?? false);
    const ios = Platform.OS === "ios"; // Android มีเฉพาะ did*
    const subs = [Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setOpen(true)), Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setOpen(false))];
    return () => subs.forEach((s) => s.remove());
  }, [on]);
  return on && open;
}

export function AiryScreen({ children, testID, topBar, navBar }: { children?: ReactNode; testID?: string; topBar?: ReactNode; navBar?: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const wide = useWideScreen() || !!topBar;
  const gap = wide ? SHEET_GAP : SHEET_GAP_PHONE;
  const typing = useKeyboardOpen(!!navBar);
  const nav = !!navBar && !typing;
  const [covers, setCovers] = useState(0);
  const cover = useCallback((by: 1 | -1) => setCovers((n) => n + by), []);
  const frame = { paddingTop: wide ? Math.max(insets.top + 4, gap) : Math.max(insets.top, MIN_TOP), paddingBottom: nav ? navPad(insets.bottom) + NAV_H : Math.max(insets.bottom, gap), paddingRight: gap, paddingLeft: topBar ? 0 : gap };
  return (
    <View testID={testID} style={[styles.root, { backgroundColor: c.shell.bg }, frame]}>
      <ThemedStatusBar />
      {topBar ? (
        // 22 ธ.ค.: จอกว้าง = รางไอคอนด้านซ้าย (SecTopBar วาดแนวตั้งเมื่ออยู่ใต้ RailCtx) + แผ่นเนื้อหาทางขวา
        <RailCtx.Provider value={true}>
          <View style={styles.rail}>{topBar}</View>
        </RailCtx.Provider>
      ) : null}
      <View style={[styles.sheet, wide && styles.sheetWide, { backgroundColor: c.bg.base }, shadow(c.shell.shadow)]}>
        <NavCoverCtx.Provider value={cover}>
          <PageColumn style={[wide && styles.head, topBar ? styles.full : null]}>{children}</PageColumn>
        </NavCoverCtx.Provider>
      </View>
      {nav ? (
        <PhoneNavCtx.Provider value={true}>
          <NavCoveredCtx.Provider value={covers > 0}>{navBar}</NavCoveredCtx.Provider>
        </PhoneNavCtx.Provider>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: "row", overflow: "hidden" },
  sheet: { flex: 1, borderRadius: SHEET_RADIUS_PHONE, overflow: "hidden" },
  sheetWide: { borderRadius: SHEET_RADIUS },
  head: { paddingTop: SHEET_PAD_TOP }, // อยู่ที่คอลัมน์ ไม่ใช่ที่แผ่น ⇒ ของ absolute (แผ่นล่าง · ม่าน · แผงขวา) คลุมถึงขอบบนแผ่น
  full: { maxWidth: "100%" }, // มีราง = เต็มแผ่น (คู่กับ sheetArea)
  rail: { width: RAIL_W, paddingTop: 6, paddingBottom: 10 },
});
