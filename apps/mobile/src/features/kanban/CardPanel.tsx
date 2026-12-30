// แผงการ์ดของแท็บเล็ต: เลื่อนเข้าจากขวาทับจอเดิม เลื่อนออกทางขวาเมื่อปิด (เจ้าของสั่ง 24 ธ.ค. — แทน 2 คอลัมน์ถาวรของ ui/split)
//   จอข้างหลังไม่ถูกถอด/วาดใหม่ แตะการ์ดใบอื่นได้ เนื้อหาแผงเปลี่ยนโดยไม่เลื่อนซ้ำ
//   ขยับด้วย transform บนเธรด UI ค่าเดียว (`progress`) · เครื่องที่ตั้งลดการเคลื่อนไหว = ขึ้นทันที (withTiming ทำให้เอง)
//   ไม่มีท่าปัดขวาเพื่อปิด: ชนการลากเลือกข้อความ/ลากเคอร์เซอร์ในช่องพิมพ์ของการ์ด
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PAGE_MAX_WIDTH, useWideScreen } from "@/src/components/ui/page";
import { RAIL_W } from "@/src/components/ui/rail";
import { shadow, useTheme } from "@/src/theme/index";
import { listBox, panelWidth, slideClose, slideDone, slideOpen, type Slide } from "./panel";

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

export type CardPanelCtl<T> = {
  /** การ์ดในแผง (ยังอยู่ระหว่างเลื่อนออก) */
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

export function useCardPanel<T>(): CardPanelCtl<T> {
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

/** รายการของจอที่มีแผงข้าง (หน้าแรก · ค้นหา · คลัง): กลางจอ กว้างพออ่าน · แผงเปิด = เลื่อนไปชิดซ้ายพร้อมกัน (ความกว้างเปลี่ยนครั้งเดียว ที่ขยับทุกเฟรมมีแค่ transform)
 *  ใส่กับ Animated.View เท่านั้น · จอแคบ: คง glide ไว้ด้วยระยะ 0 — ถอดสไตล์ออกเฉย ๆ Reanimated ไม่ล้าง transform ที่ค้าง (รายการเยื้องซ้าย) */
export function useListCol({ area, width, cover, progress }: Pick<CardPanelCtl<unknown>, "area" | "width" | "cover" | "progress">) {
  const wide = useWideScreen();
  const rest = listBox(area, 0);
  const shift = wide ? listBox(area, width).left - rest.left : 0;
  const glide = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value * shift }] }));
  const box: { marginLeft: number; width: number } | null = wide ? { marginLeft: rest.left, width: listBox(area, cover).width } : null;
  const out: [typeof box, typeof glide] = [box, glide];
  return out;
}

/** วางเป็นพี่น้องตัวสุดท้ายในเนื้อของ AiryScreen (แท็บเล็ตเท่านั้น) */
export function CardPanel({ ctl, children }: { ctl: Pick<CardPanelCtl<unknown>, "open" | "progress" | "width" | "area">; children: ReactNode }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: win } = useWindowDimensions();
  const { progress, width, area } = ctl;
  const top = Math.max(insets.top, SCREEN_MIN_TOP);
  const travel = width + Math.max(0, win - RAIL_W - area) + 24; // พ้นขอบจอรวมเงา
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - progress.value) * travel }] }));
  return (
    <Animated.View
      testID="kanban.panel"
      pointerEvents={ctl.open ? "auto" : "none"}
      // พื้นทึบคลุมถึงขอบจอบน/ล่าง (AiryScreen เว้นไว้) — หัวจอของการ์ดดึงขึ้นไปในส่วนนั้น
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
