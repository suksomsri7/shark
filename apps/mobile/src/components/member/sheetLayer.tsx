// แผ่นล่างของจอสมาชิก — โทรศัพท์ = `Sheet` กลางเหมือนเดิม
// แท็บเล็ต: แผ่นต้องอยู่เหนือทั้งจอ (ม่านคลุมรางซ้าย รายการ และแผง) ไม่ใช่ในแผงแคบ ⇒ จอสมาชิกรายคนส่งแผ่นขึ้นมาวาดที่ <SheetLayer> นอก AiryScreen
//   หน้าตาบนแท็บเล็ตเท่ากับแผ่นของบอร์ดงาน (features/kanban/ui.tsx KbSheet): ชิดขอบล่าง กว้างไม่เกิน 560 กลางจอ มนมุมบน 28
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { Sheet } from "@/src/components/airy";
import { useLekaaSuppress } from "@/src/components/lekaa/core";
import { useWideScreen } from "@/src/components/ui/page";
import { useTheme } from "@/src/theme/index";

/** จอกว้างไหม — ตรึงค่าไว้ตลอดที่ hold(true): AiryScreen วางโครงต่างกันเมื่อมี/ไม่มี topBar ⇒ ข้ามเส้น 700 = เนื้อจอถูกสร้างใหม่ทั้งก้อน
 *  (PIN ที่เพิ่งออก · ผลของคำขอที่กำลังวิ่ง · ยอดที่พิมพ์ในแผ่น หายหมด) · ปล่อยแล้วจึงจัดจอตามความกว้างจริง */
export function useHeldWide(): [wide: boolean, hold: (v: boolean) => void] {
  const live = useWideScreen();
  const [held, hold] = useState(false);
  const kept = useRef(live);
  if (!held) kept.current = live;
  return [kept.current, hold];
}

type Slot = { get: () => ReactNode; set: (n: ReactNode) => void; sub: (f: () => void) => () => void };
function createSlot(): Slot {
  let node: ReactNode = null;
  const subs = new Set<() => void>();
  return {
    get: () => node,
    set: (n) => {
      node = n;
      subs.forEach((f) => f());
    },
    sub: (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
  };
}
export const useSheetSlot = (): Slot => useState(createSlot)[0];

/** ส่งแผ่นขึ้นไปวาดที่ SheetLayer · ผู้เรียกใส่ key ต่อคนให้ลูกเอง (ของที่พิมพ์/รายการค้างห้ามข้ามคน) */
export function SheetOut({ slot, children }: { slot: Slot; children: ReactNode }) {
  useLayoutEffect(() => slot.set(children)); // ทุกครั้งที่วาด: แผ่นต้องได้ค่าล่าสุดเสมอ (ตัวรับวาดใหม่คนเดียว ไม่วนกลับมา)
  useLayoutEffect(() => () => slot.set(null), [slot]);
  return null;
}

const OnLayer = createContext(false);
/** วางถัดจาก AiryScreen (ใต้ราก flex: 1) */
export function SheetLayer({ slot }: { slot: Slot }) {
  const node = useSyncExternalStore(slot.sub, slot.get, slot.get);
  return <OnLayer.Provider value={true}>{node}</OnLayer.Provider>;
}

type Props = { visible: boolean; onClose: () => void; testID: string; children?: ReactNode };
export function MbSheet(p: Props) {
  return useContext(OnLayer) ? <LayerSheet {...p} /> : <Sheet {...p} fit />;
}

function LayerSheet({ visible, onClose, testID, children }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  useLekaaSuppress(visible);
  // ปุ่มย้อนของ Android ปิดแผ่นก่อนแผง (ตัวที่ลงทะเบียนทีหลังได้ก่อน) · เฉพาะเมื่อจอนี้อยู่ข้างหน้า
  const close = useRef(onClose);
  close.current = onClose;
  useFocusEffect(
    useCallback(() => {
      if (!visible) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        close.current();
        return true;
      });
      return () => sub.remove();
    }, [visible]),
  );
  if (!visible) return null;
  return (
    <View testID={testID} accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.root]}>
      <Pressable testID={`${testID}-dim`} onPress={onClose} accessibilityRole="button" style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
      {/* Frame เว้นท้าย 14 และหักขอบล่างของเครื่องจากความสูงแป้นพิมพ์ให้แล้ว */}
      <View style={[styles.sheet, { backgroundColor: c.surface, paddingBottom: Math.max(16, insets.bottom) }]}>
        <View style={[styles.grab, { backgroundColor: c.sheet.grab }]} />
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { justifyContent: "flex-end" },
  sheet: { width: "100%", maxWidth: 560, maxHeight: "88%", alignSelf: "center", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 12 },
});
