// แผงรายละเอียดของแท็บเล็ต: เลื่อนเข้าจากขวาทับรายการ เลื่อนออกทางขวาเมื่อปิด (เจ้าของสั่ง 24 ธ.ค. — แทน 2 คอลัมน์ถาวรของ ui/split)
//   ท่าทางและตัวเลขทุกค่าเท่ากับแผงการ์ดของบอร์ดงาน (features/kanban/CardPanel.tsx + panel.ts) — รอยุบรวมเป็นชิ้นส่วนจอกลาง
//   รายการข้างหลังไม่ถูกถอด แตะคนอื่นได้ เนื้อหาแผงเปลี่ยนโดยไม่เลื่อนซ้ำ · ไม่มีม่านหรี่ · เครื่องที่ตั้งลดการเคลื่อนไหว = ขึ้นทันที
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PAGE_MAX_WIDTH } from "@/src/components/ui/page";
import { RAIL_W } from "@/src/components/ui/rail";
import { shadow, useTheme } from "@/src/theme/index";

const IN_MS = 300;
const OUT_MS = 240;
const easeIn = (t: number) => {
  "worklet";
  return 1 - (1 - Math.max(0, t)) ** 3;
};
const easeOut = (t: number) => {
  "worklet";
  return Math.max(0, t) ** 2;
};
/** ขอบบนที่ AiryScreen เว้นอย่างน้อย */
const SCREEN_MIN_TOP = 47;
/** แผงกว้างครึ่งจอ 400–600 · ข้างซ้ายเหลืออย่างน้อย 294 · รายการกว้างไม่เกิน 720 */
const WIDE_MIN = 700; // เส้นเดียวกับ useWideScreen
const PANEL_MIN = 400;
const PANEL_MAX = 600;
const LIST_MIN = 294;
const LIST_MAX = 720;

// จอถูกย่อเป็นความกว้างโทรศัพท์ขณะโครงแท็บเล็ตถูกตรึงไว้ (useHeldWide) = แผงเต็มพื้นที่ (แถบแจ้งผล/ย้อนกลับในแผงต้องอ่านได้)
const panelWidth = (area: number) => area + RAIL_W < WIDE_MIN ? area : Math.min(Math.max(PANEL_MIN, Math.min(PANEL_MAX, Math.round(area / 2))), Math.max(0, area - LIST_MIN));
/** คอลัมน์รายการ: กลางที่ว่างที่เหลือจากแผง */
const listBox = (area: number, cover: number) => {
  const free = Math.max(0, area - cover);
  const width = Math.min(LIST_MAX, free);
  return { left: Math.round((free - width) / 2), width };
};

export type SidePanelCtl<T> = {
  /** รายการในแผง (ยังอยู่ระหว่างเลื่อนออก) */
  item: T | null;
  /** เปิดอยู่จริง (ไม่นับช่วงเลื่อนออก) */
  open: boolean;
  /** ความกว้างพื้นที่เนื้อหา (ขวาของรางไอคอน) · ความกว้างแผง · 0 = ปิด 1 = เปิดสุด */
  area: number;
  width: number;
  progress: SharedValue<number>;
  show: (item: T) => void;
  close: () => void;
};

export function useSidePanel<T>(first: T | null = null): SidePanelCtl<T> {
  const { width: win } = useWindowDimensions();
  const [s, setS] = useState<{ item: T | null; closing: boolean }>({ item: first, closing: false });
  const progress = useSharedValue(0);
  const open = !!s.item && !s.closing;
  const area = Math.min(win - RAIL_W, PAGE_MAX_WIDTH);
  // เปิดคนใหม่ระหว่างเลื่อนออก = ไม่ใช่การปิดอีกต่อไป
  const done = useCallback(() => setS((x) => (x.closing ? { item: null, closing: false } : x)), []);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: open ? IN_MS : OUT_MS, easing: open ? easeIn : easeOut }, (finished) => {
      "worklet";
      if (finished && !open) scheduleOnRN(done);
    });
  }, [open, progress, done]);
  const show = useCallback((item: T) => setS({ item, closing: false }), []);
  const close = useCallback(() => setS((x) => (x.item ? { ...x, closing: true } : x)), []);
  return { item: s.item, open, area, width: panelWidth(area), progress, show, close };
}

/** สไตล์คอลัมน์รายการบนแท็บเล็ต: กลางจอกว้างไม่เกิน 720 · แผงเปิด = เลื่อนไปอยู่กลางที่ว่างซ้ายพร้อมแผง */
export function useListColumn(ctl: Pick<SidePanelCtl<unknown>, "open" | "area" | "width" | "progress">) {
  const { open, area, width, progress } = ctl;
  const rest = listBox(area, 0);
  const shift = listBox(area, width).left - rest.left;
  const glide = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value * shift }] }));
  return [{ marginLeft: rest.left, width: listBox(area, open ? width : 0).width }, glide];
}

/** วางเป็นพี่น้องตัวสุดท้ายในเนื้อของ AiryScreen (แท็บเล็ตเท่านั้น) */
export function SidePanel({ ctl, testID, children }: { ctl: Pick<SidePanelCtl<unknown>, "open" | "progress" | "width" | "area">; testID: string; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: win } = useWindowDimensions();
  const { progress, width, area } = ctl;
  const top = Math.max(insets.top, SCREEN_MIN_TOP);
  const travel = width + Math.max(0, win - RAIL_W - area) + 24; // พ้นขอบจอรวมเงา
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - progress.value) * travel }] }));
  return (
    <Animated.View
      testID={testID}
      pointerEvents={ctl.open ? "auto" : "none"}
      // พื้นทึบคลุมถึงขอบจอบน/ล่าง (AiryScreen เว้นไว้)
      style={[styles.panel, { width, top: -top, bottom: -insets.bottom, paddingTop: top, paddingBottom: insets.bottom, backgroundColor: c.bg.base, borderLeftColor: c.divider }, shadow(c.topPanel.btnShadow), st]}
    >
      <View style={styles.fill}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: { position: "absolute", right: 0, borderLeftWidth: StyleSheet.hairlineWidth },
});
