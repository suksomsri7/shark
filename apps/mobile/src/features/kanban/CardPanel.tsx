// แผงการ์ดของแท็บเล็ต: เลื่อนเข้าจากขวาทับจอเดิม เลื่อนออกทางขวาเมื่อปิด (เจ้าของสั่ง 24 ธ.ค. — แทน 2 คอลัมน์ถาวรของ ui/split)
//   จอข้างหลังไม่ถูกถอด/วาดใหม่ แตะการ์ดใบอื่นได้ เนื้อหาแผงเปลี่ยนโดยไม่เลื่อนซ้ำ
//   ขยับด้วย transform บนเธรด UI ค่าเดียว (`progress`) · เครื่องที่ตั้งลดการเคลื่อนไหว = ขึ้นทันที (withTiming ทำให้เอง)
//   ไม่มีท่าปัดขวาเพื่อปิด: ชนการลากเลือกข้อความ/ลากเคอร์เซอร์ในช่องพิมพ์ของการ์ด
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useWideScreen } from "@/src/components/ui/page";
import { SHEET_PAD_TOP, SHEET_RADIUS, sheetArea } from "@/src/components/ui/shell";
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
  const area = sheetArea(win);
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

type Col = { marginLeft: number; width: number } | null;
const colIn = (room: number): Col => {
  const { left, width } = listBox(room);
  return { marginLeft: left, width };
};
/** คอลัมน์ของรายการ/ปฏิทิน/เส้นเวลาบนแท็บเล็ต: กลางจอ · อยู่ที่เดิมขนาดเดิมเสมอ แผงการ์ดเลื่อนทับด้านบน (มติเจ้าของ 2 ม.ค. 2570) · โทรศัพท์ = เต็มจอ */
export function useListCol({ area }: Pick<CardPanelCtl<unknown>, "area">): Col {
  return useWideScreen() ? colIn(area) : null;
}
/** คอลัมน์ของแถบแจ้งผล/ย้อนกลับ: มีการ์ดในแผง = กว้างเท่าส่วนที่ยังเห็น และเลื่อนพร้อมแผง (กลางจอ ⇄ กลางส่วนที่เห็น) ปุ่มย้อนกลับไม่จมใต้แผงแม้ระหว่างเลื่อนออก
 *  ใส่กับ Animated.View เท่านั้น · โทรศัพท์คงระยะ 0 ไว้ — ถอดสไตล์ออกเฉย ๆ Reanimated ไม่ล้าง transform ที่ค้าง (แถบเยื้อง) */
export function useBarCol({ area, tail, progress }: Pick<CardPanelCtl<unknown>, "area" | "tail" | "progress">) {
  const wide = useWideScreen();
  const seen = listBox(area - tail);
  const rest = Math.round((area - seen.width) / 2);
  const shift = wide ? seen.left - rest : 0;
  const glide = useAnimatedStyle(() => ({ transform: [{ translateX: progress.value * shift }] }));
  const box: Col = wide ? { marginLeft: rest, width: seen.width } : null;
  return [box, glide];
}

/** วางเป็นพี่น้องตัวสุดท้ายในเนื้อของ AiryScreen (แท็บเล็ตเท่านั้น) */
export function CardPanel({ ctl, children }: { ctl: Pick<CardPanelCtl<unknown>, "open" | "progress" | "width">; children: ReactNode }) {
  const { c } = useTheme();
  const { progress, width } = ctl;
  const travel = width + 24; // พ้นขอบแผ่นรวมเงา
  const st = useAnimatedStyle(() => ({ transform: [{ translateX: (1 - progress.value) * travel }] }));
  return (
    <Animated.View
      testID="kanban.panel"
      pointerEvents={ctl.open ? "auto" : "none"}
      // พื้นทึบเต็มความสูงแผ่น · มุมขวาแผ่นเป็นตัวตัด
      style={[styles.panel, { width, backgroundColor: c.bg.base, borderLeftColor: c.divider }, shadow(c.shell.panelShadow), st]}
    >
      <View style={styles.fill}>{children}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: { position: "absolute", top: 0, bottom: 0, right: 0, paddingTop: SHEET_PAD_TOP, borderLeftWidth: StyleSheet.hairlineWidth, borderTopLeftRadius: SHEET_RADIUS, borderBottomLeftRadius: SHEET_RADIUS },
});
