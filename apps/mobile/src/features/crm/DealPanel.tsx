// แผงดีลของแท็บเล็ต (คัดจาก features/kanban/CardPanel.tsx + ม่านตามแบบ TabDealOpen): เลื่อนเข้าจากขวาทับจอเดิม เลื่อนออกทางขวาเมื่อปิด (เจ้าของสั่ง 24 ธ.ค. — แทน 2 คอลัมน์ถาวรของ ui/split)
//   จอข้างหลังไม่ถูกถอด/วาดใหม่ · แตะม่าน = ปิดแผง
//   ขยับด้วย transform บนเธรด UI ค่าเดียว (`progress`) · เครื่องที่ตั้งลดการเคลื่อนไหว = ขึ้นทันที (withTiming ทำให้เอง)
//   ไม่มีท่าปัดขวาเพื่อปิด: ชนการลากเลือกข้อความ/ลากเคอร์เซอร์ในช่องพิมพ์ของดีล
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PAGE_MAX_WIDTH, useWideScreen } from "@/src/components/ui/page";
import { RAIL_W } from "@/src/components/ui/rail";
import { shadow, useTheme } from "@/src/theme/index";
import { useCrmT } from "./strings";
import { panelWidth, slideClose, slideDone, slideOpen, type Slide } from "./panel";

const IN_MS = 300;
const OUT_MS = 240;
/** เข้า: เร็วแล้วค่อยหยุด · ออก: ค่อย ๆ ออกตัว — เฟรมแรกอาจได้เวลาติดลบ ต้องไม่ถอยเลยจุดเริ่ม */
const easeIn = (t: number) => {
  "worklet";
  return 1 - (1 - Math.max(0, t)) ** 3;
};
const easeOut = (t: number) => {
  "worklet";
  return Math.max(0, t) ** 2;
};
/** ขอบบนที่ AiryScreen เว้นอย่างน้อย (Screen.tsx MIN_TOP) */
const SCREEN_MIN_TOP = 47;

export type DealPanelCtl<T> = {
  /** ดีลในแผง (ยังอยู่ระหว่างเลื่อนออก) */
  item: T | null;
  /** แผงเปิดอยู่จริง (แท็บเล็ต · ไม่นับช่วงเลื่อนออก) */
  open: boolean;
  /** ความกว้างพื้นที่เนื้อหา · ส่วนขวาที่แผงบัง (0 = ปิด) · ที่เผื่อท้ายบอร์ด (คงไว้จนเลื่อนออกจบ) */
  area: number;
  cover: number;
  tail: number;
  /** 0 = ปิด · 1 = เปิดสุด */
  progress: SharedValue<number>;
  width: number;
  show: (item: T) => void;
  close: () => void;
};

export function useDealPanel<T>(): DealPanelCtl<T> {
  const wide = useWideScreen();
  const { width: win } = useWindowDimensions();
  const [s, setS] = useState<Slide<T>>({ item: null, closing: false });
  const progress = useSharedValue(0);
  const open = wide && !!s.item && !s.closing;
  const area = Math.min(win - RAIL_W, PAGE_MAX_WIDTH);
  const width = panelWidth(area);
  const done = useCallback(() => setS(slideDone), []);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: open ? IN_MS : OUT_MS, easing: open ? easeIn : easeOut }, (finished) => {
      "worklet";
      if (finished && !open) scheduleOnRN(done);
    });
  }, [open, progress, done]);
  const show = useCallback((item: T) => setS(slideOpen(item)), []);
  const close = useCallback(() => setS((x) => slideClose(x, wide)), [wide]);
  return { item: s.item, open, area, width, cover: open ? width : 0, tail: wide && s.item ? width : 0, progress, show, close };
}

/** วางเป็นพี่น้องตัวสุดท้ายในเนื้อของ AiryScreen (แท็บเล็ตเท่านั้น) */
export function DealPanel({ ctl, children }: { ctl: Pick<DealPanelCtl<unknown>, "open" | "progress" | "width" | "area" | "close">; children: ReactNode }) {
  const { c } = useTheme();
  const t = useCrmT();
  const insets = useSafeAreaInsets();
  const { width: win } = useWindowDimensions();
  const { progress, width, area } = ctl;
  const top = Math.max(insets.top, SCREEN_MIN_TOP);
  const spare = Math.max(0, win - RAIL_W - area);
  const travel = width + spare + 24; // พ้นขอบจอรวมเงา
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - progress.value) * travel }] }));
  const dim = useAnimatedStyle(() => ({ opacity: progress.value }));
  return (
    <>
      <Animated.View pointerEvents={ctl.open ? "auto" : "none"} style={[styles.dim, { top: -top, bottom: -insets.bottom, right: -spare, backgroundColor: c.dim }, dim]}>
        <Pressable testID="crm.panel.dim" onPress={ctl.close} accessibilityRole="button" accessibilityLabel={t("close")} style={styles.fill} />
      </Animated.View>
      <Animated.View
        testID="crm.panel"
        pointerEvents={ctl.open ? "auto" : "none"}
        // พื้นทึบคลุมถึงขอบจอบน/ล่าง (AiryScreen เว้นไว้) — หัวจอของดีลดึงขึ้นไปในส่วนนั้น
        style={[styles.panel, { width, top: -top, bottom: -insets.bottom, paddingTop: top, paddingBottom: insets.bottom, backgroundColor: c.bg.base, borderLeftColor: c.divider }, shadow(c.topPanel.btnShadow), st]}
      >
        <View style={styles.fill}>{children}</View>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dim: { position: "absolute", left: 0 },
  panel: { position: "absolute", right: 0, borderLeftWidth: StyleSheet.hairlineWidth },
});
