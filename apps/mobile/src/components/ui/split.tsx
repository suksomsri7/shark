// จอกว้าง (แท็บเล็ต) — 2 คอลัมน์: ซ้าย = รายการห้องแชท · ขวา = เนื้อหาห้องที่เลือก (เจ้าของสั่ง 22 ธ.ค.)
// ใช้กับแชทลูกค้า (customers/index) และแชททีม (secretary/staff/index) · จอโทรศัพท์ไม่ใช้ (เข้าห้องแบบเต็มจอเหมือนเดิม)
// 22 ธ.ค. รอบ 2 (เจ้าของ · "แบบแอป Claude"): ลากเส้นแบ่งเพื่อปรับความกว้างคอลัมน์ + ปุ่มในหัวห้องซ่อน/แสดงรายการ (ห้องเต็มจอ)
//   ความกว้างจำไว้ระหว่างที่แอปเปิดอยู่ (ตัวแปรระดับโมดูล · ใช้ร่วมกันทั้งแชทลูกค้าและแชททีม)
import { useMemo, useRef, useState, type ReactNode } from "react";
import { PanResponder, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import { Icon } from "@/src/components/airy/Icon";
import { useTheme } from "@/src/theme/index";
import { useT } from "@/src/i18n";

/** ความกว้างคอลัมน์รายการ (ค่าเริ่ม) */
export const SPLIT_LIST_W = 360;
const LIST_MIN = 280;
/** คอลัมน์ห้องต้องเหลืออย่างน้อยเท่านี้ */
const DETAIL_MIN = 340;
/** พื้นที่จับของเส้นแบ่ง (กว้างพอสำหรับนิ้ว) */
const GRIP_W = 28;

let rememberedW = SPLIT_LIST_W;
/** ความกว้างคอลัมน์รายการตอนนี้ (หลังผู้ใช้ลากปรับ) — ให้ของลอยที่ต้องชิดขอบคอลัมน์ใช้ */
export const splitListWidth = () => rememberedW;

export function SplitView({
  list,
  detail,
  listHidden = false,
  testID = "split",
}: {
  list: ReactNode;
  detail: ReactNode | null;
  /** ซ่อนคอลัมน์รายการ = ห้องกว้างเต็มจอ */
  listHidden?: boolean;
  testID?: string;
}) {
  const { c } = useTheme();
  const t = useT();
  const [listW, setListW] = useState(rememberedW);
  const [dragging, setDragging] = useState(false);
  const total = useRef(0);
  const startW = useRef(rememberedW);
  const curW = useRef(rememberedW);
  curW.current = listW;

  const clamp = (w: number) => Math.round(Math.max(LIST_MIN, Math.min(w, Math.max(LIST_MIN, total.current - DETAIL_MIN))));
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          startW.current = curW.current;
          setDragging(true);
        },
        onPanResponderMove: (_e, g) => {
          const w = clamp(startW.current + g.dx);
          rememberedW = w;
          setListW(w);
        },
        onPanResponderRelease: () => setDragging(false),
        onPanResponderTerminate: () => setDragging(false),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const onLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width; // อ่านทันที (บทเรียน build 28)
    total.current = w;
    // จอแคบลง (หมุนจอ) ⇒ บีบรายการให้ห้องยังมีที่
    if (curW.current > clamp(curW.current)) setListW(clamp(curW.current));
  };

  return (
    <View testID={testID} style={styles.row} onLayout={onLayout}>
      {/* ซ่อนด้วย display (ไม่ถอดออก) ⇒ ตำแหน่งเลื่อน/ช่องค้นหาของรายการคงอยู่ตอนกลับมา */}
      <View testID={`${testID}-list`} style={[{ width: listW }, listHidden && styles.hidden]}>
        {list}
      </View>
      <View testID={`${testID}-detail`} style={[styles.detail, !listHidden && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: c.divider }]}>
        {detail ?? (
          <View testID={`${testID}-empty`} style={styles.empty}>
            <Icon name="message-circle" size={34} color={c.iconDim} />
            <Text style={[styles.emptyT, { color: c.textMuted }]}>{t("split.pick")}</Text>
          </View>
        )}
      </View>
      {listHidden ? null : (
        <View testID={`${testID}-grip`} accessibilityRole="adjustable" accessibilityLabel={t("split.resize")} style={[styles.grip, { left: listW - GRIP_W / 2 }]} {...pan.panHandlers}>
          <View style={[styles.gripBar, { backgroundColor: dragging ? c.accent : c.iconDim }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row" },
  hidden: { display: "none" },
  detail: { flex: 1, minWidth: 0 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  emptyT: { fontSize: 15, lineHeight: 22, textAlign: "center" },
  grip: { position: "absolute", top: 0, bottom: 0, width: GRIP_W, alignItems: "center", justifyContent: "center" },
  gripBar: { width: 5, height: 52, borderRadius: 3 },
});
