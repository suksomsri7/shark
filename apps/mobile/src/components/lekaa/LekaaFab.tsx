// LekaaFabHost — ติดตั้งครั้งเดียวที่ app/(app)/_layout.tsx (ครอบ Drawer) · ปุ่มลอย + แผ่น Lekaa · API ต่อจอ/คำอธิบายเต็มอยู่หัวไฟล์ ./core.tsx
// 14 ธ.ค. (เจ้าของสั่ง "ทำเลย"): ปุ่มลอยลากย้ายได้ (DraggableFab)
//   แตะสั้น = เปิดแผ่นเหมือนเดิม · นิ้วขยับ ≥ 8 px = ลาก (ไม่ต้องกดค้าง) ปุ่มขยาย 1.08 ตามนิ้ว · ปล่อย = ดูดเข้าขอบซ้าย/ขวาที่ใกล้กว่า คงความสูง
//   ห้ามวาง: เหนือแถบบน (เว้น FAB_TOP_RESERVE ใต้ขอบปลอดภัยบน) · ต่ำกว่าระยะเดิมของจอนั้น (LEKAA_BOTTOM + useLekaaFabOffset) · คีย์บอร์ดเปิด = ยกขึ้นพ้นคีย์บอร์ด
//   จำตำแหน่งในเครื่อง (SecureStore "lekaa_fab_pos" = {side, rise} · rise = ระยะจากขอบล่างปลอดภัยถึงก้นปุ่ม) · ไม่มีค่า = มุมล่างขวาแบบเดิม
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";
import * as SecureStore from "expo-secure-store";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useGlobalSearchParams, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useZoneBadgeCounts, type PageContext } from "@/src/api/secretary";
import { useAuth } from "@/src/lib/auth-context";
import { FabButton, LEKAA_BOTTOM, LEKAA_FAB_SIZE, LEKAA_FLOATING_FAB, LEKAA_HIDE_ROUTES, LEKAA_RIGHT, LekaaCtx, routeContext, useKeyboardHeight, type HostApi, type ScreenCtx } from "./core";
import { LekaaSheet } from "./LekaaSheet";
import { useOwnAi } from "@/src/lib/own-ai";

export { LEKAA_FAB_SIZE, LEKAA_SLOT_GAP, LekaaFabSlot, routeContext, useLekaa, useLekaaFabHidden, useLekaaFabOffset, useLekaaPageContext, useLekaaSuppress } from "./core";

export function LekaaFabHost({ children }: { children?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const { activeTenantId } = useAuth();
  const ownAi = useOwnAi();
  const counts = useZoneBadgeCounts();
  const [visible, setVisible] = useState(false);
  const [offsets, setOffsets] = useState<Record<string, number>>({});
  const [hidden, setHiddenMap] = useState<Record<string, boolean>>({});
  const [slots, setSlots] = useState<Record<string, number>>({});
  const [suppressed, setSuppressed] = useState(0);
  const screenCtx = useRef<ScreenCtx | null>(null);
  const [captured, setCaptured] = useState<PageContext | null>(null);
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const open = useCallback(() => {
    // จับ "หน้าที่เปิดอยู่" ตอนแตะ — จอบอกเอง (เส้นทางเดียวกัน) ชนะ · ไม่งั้นเดาจากเส้นทาง
    const sc = screenCtx.current;
    setCaptured(sc && sc.path === pathRef.current && sc.ctx ? sc.ctx : routeContext(pathRef.current, paramsRef.current));
    setVisible(true);
  }, []);
  const close = useCallback(() => setVisible(false), []);
  // เปลี่ยนจอ/กิจการ = ปิดแผ่น (แผ่นเป็นของหน้าที่เปิดอยู่ตอนแตะ)
  useEffect(() => setVisible(false), [pathname, activeTenantId]);

  const api = useMemo<HostApi>(
    () => ({
      open,
      close,
      visible,
      setOffset: (path, px) =>
        setOffsets((o) => {
          const n = { ...o };
          if (px === null) delete n[path];
          else n[path] = px;
          return n;
        }),
      setHidden: (path, on) => setHiddenMap((o) => ({ ...o, [path]: on })),
      setSlot: (path, on) => setSlots((o) => ({ ...o, [path]: Math.max(0, (o[path] ?? 0) + (on ? 1 : -1)) })),
      setScreenCtx: (v) => {
        screenCtx.current = v;
      },
      suppress: (on) => setSuppressed((n) => Math.max(0, n + (on ? 1 : -1))),
    }),
    [open, close, visible],
  );

  const show =
    LEKAA_FLOATING_FAB && ownAi && !!activeTenantId && !visible && suppressed === 0 && !hidden[pathname] && !(slots[pathname] > 0) && !LEKAA_HIDE_ROUTES.some((re) => re.test(pathname));
  const minRise = LEKAA_BOTTOM + (offsets[pathname] ?? 0);
  const [hostBox, setHostBox] = useState({ w: 0, h: 0 });

  return (
    <LekaaCtx.Provider value={api}>
      <View
        style={styles.host}
        onLayout={(e: LayoutChangeEvent) => {
          const { width, height } = e.nativeEvent.layout; // อ่านทันที (บทเรียน build 28)
          setHostBox({ w: width, h: height });
        }}
      >
        {children}
        {show && hostBox.w > 0 ? <DraggableFab box={hostBox} minRise={minRise} badge={counts.secretary} onPress={open} /> : null}
        <LekaaSheet visible={visible} onClose={close} pageContext={captured} />
      </View>
    </LekaaCtx.Provider>
  );
}

type FabPos = { side: "left" | "right"; rise: number };
const POS_KEY = "lekaa_fab_pos";
/** ที่ว่างใต้ขอบปลอดภัยบนที่ปุ่มห้ามขึ้นไปทับ (แถบบน 52 + ระยะเผื่อ) */
const FAB_TOP_RESERVE = 84;
const DRAG_MIN = 8;
let memPos: FabPos | null = null; // ค่าในหน่วยความจำ (สลับจอไม่ต้องอ่านใหม่)

function readPos(): Promise<FabPos | null> {
  if (memPos) return Promise.resolve(memPos);
  return SecureStore.getItemAsync(POS_KEY)
    .then((v) => {
      const p = v ? (JSON.parse(v) as FabPos) : null;
      if (p && (p.side === "left" || p.side === "right") && Number.isFinite(p.rise)) memPos = p;
      return memPos;
    })
    .catch(() => null); // เว็บ/QC ไม่มี SecureStore = ตำแหน่งเดิม
}
function writePos(p: FabPos) {
  memPos = p;
  void SecureStore.setItemAsync(POS_KEY, JSON.stringify(p)).catch(() => {});
}

/** ปุ่มลอยลากย้ายได้ — ตำแหน่งเป็น translate บนเธรด UI · จุดหมาย (ขอบ + ความสูง) คิดใหม่เมื่อจอ/ขอบปลอดภัย/คีย์บอร์ด/ระยะของจอเปลี่ยน */
function DraggableFab({ box, minRise, badge, onPress }: { box: { w: number; h: number }; minRise: number; badge?: number; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const size = LEKAA_FAB_SIZE;
  const [pos, setPos] = useState<FabPos | null>(memPos);
  useEffect(() => {
    let live = true;
    void readPos().then((p) => live && p && setPos(p));
    return () => {
      live = false;
    };
  }, []);

  // ขอบเขตที่วางได้ (พิกัดซ้ายบนของปุ่มใน Host)
  const xL = LEKAA_RIGHT + insets.left;
  const xR = box.w - size - LEKAA_RIGHT - insets.right;
  const yTop = insets.top + FAB_TOP_RESERVE;
  const riseFloor = Math.max(minRise, kb > 0 ? kb - insets.bottom + 12 : 0);
  const yBottom = box.h - insets.bottom - riseFloor - size;
  const side = pos?.side ?? "right";
  const rise = Math.max(riseFloor, pos?.rise ?? minRise);
  const tx0 = side === "left" ? xL : xR;
  const ty0 = Math.max(yTop, Math.min(yBottom, box.h - insets.bottom - rise - size));

  const x = useSharedValue(tx0);
  const y = useSharedValue(ty0);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const lift = useSharedValue(0);
  const dragging = useSharedValue(false);
  const first = useRef(true);
  useEffect(() => {
    if (dragging.value) return;
    if (first.current) {
      first.current = false;
      x.value = tx0;
      y.value = ty0;
      return;
    }
    x.value = withSpring(tx0, { damping: 18, stiffness: 220 });
    y.value = withSpring(ty0, { damping: 18, stiffness: 220 });
  }, [tx0, ty0, x, y, dragging]);

  // หลังลาก แตะที่ตามมาทันทีไม่นับ (กันเปิดแผ่นตอนปล่อยนิ้ว)
  const justDragged = useRef(0);
  const settle = useCallback(
    (cx: number, top: number) => {
      justDragged.current = Date.now();
      const next: FabPos = { side: cx < box.w / 2 ? "left" : "right", rise: Math.max(0, box.h - insets.bottom - top - size) };
      setPos(next);
      writePos(next);
    },
    [box.w, box.h, insets.bottom, size],
  );
  const markDrag = useCallback(() => {
    justDragged.current = Date.now();
  }, []);
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(DRAG_MIN)
        .onStart(() => {
          dragging.value = true;
          scheduleOnRN(markDrag);
          sx.value = x.value;
          sy.value = y.value;
          lift.value = withTiming(1, { duration: 120 });
        })
        .onUpdate((e) => {
          x.value = Math.min(xR, Math.max(xL, sx.value + e.translationX));
          y.value = Math.min(yBottom, Math.max(yTop, sy.value + e.translationY));
        })
        .onFinalize(() => {
          if (!dragging.value) return;
          dragging.value = false;
          lift.value = withTiming(0, { duration: 140 });
          const toLeft = x.value + size / 2 < box.w / 2;
          x.value = withSpring(toLeft ? xL : xR, { damping: 18, stiffness: 220 });
          scheduleOnRN(settle, x.value + size / 2, y.value);
        }),
    [x, y, sx, sy, lift, dragging, xL, xR, yTop, yBottom, box.w, size, settle, markDrag],
  );
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 1 + 0.08 * lift.value }] }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.float, style]}>
        <FabButton
          testID="lekaa-fab"
          size={size}
          badge={badge}
          onPress={() => {
            if (Date.now() - justDragged.current < 350) return;
            onPress();
          }}
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1 },
  float: { position: "absolute", left: 0, top: 0 },
});
