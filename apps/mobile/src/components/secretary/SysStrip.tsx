// แถบเลื่อนไอคอนระบบบนแถบบน + จัดลำดับด้วยการลากบนแถบ (12 ธ.ค. 2026 · เจ้าของเลือกแบบ A · /root/mockups/biz-switch-v2/reorder.png)
//   ปกติ: แตะ = เปิดระบบ · กดค้าง ~0.4 วิ = เข้าโหมดจัดลำดับ แล้วลากต่อได้ทันทีในนิ้วเดียว (onLongStart)
//   โหมดจัดลำดับ (editing): ไอคอนสั่นเบา ๆ · ลากได้ทันที (ไม่ต้องกดค้าง) · ไอคอนที่ลาก = ยกขยาย 1.18 ลอยตามนิ้ว · ที่จะวาง = วงกลมเส้นประ
//     ลากชิดขอบแถบ (36 px) = แถบเลื่อนตามเองทุกเฟรม (useFrameCallback · scrollTo บนเธรด UI) · ตำแหน่งเปลี่ยน = onMove(ลำดับใหม่) → แถบเรียงตามทันที
//   วางทุกช่องแบบ absolute (ตำแหน่ง = ลำดับ × ระยะช่อง) ⇒ ไอคอนอื่นเลื่อนหลบแบบนุ่มตอนลำดับเปลี่ยน
//   🔴 ห้ามอ่าน event ของ RN ในฟังก์ชันที่ทำงานทีหลัง (บทเรียน build 28) — onLayout/onScroll อ่านค่าทันที
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  scrollTo,
  useAnimatedRef,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Text } from "@/src/components/ui/text";
import { Icon } from "@/src/components/airy";
import { useT } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { size } from "@/src/theme/tokens";
import type { NavTile } from "./navSystems";

const BTN = size.iconBtn;
const GAP = 6;
const STRIDE = BTN + GAP;
const PAD_L = 2;
const PAD_R = 4;
const PAD_V = 12;
const EDGE = 36;
const AUTO_PX = 6;
const LONG_MS = 400;

export type SysStripProps = {
  tiles: NavTile[];
  activeKey: string | null;
  editing: boolean;
  /** ปิดการกดค้างเพื่อจัดลำดับ (สำเนาบนแผ่น · นอก Host) */
  canEdit: boolean;
  onOpen: (x: NavTile) => void;
  /** กดค้างครั้งแรก = เข้าโหมดจัดลำดับ */
  onLongStart: () => void;
  /** ลำดับระหว่างลาก (คีย์ครบชุด) */
  onMove: (keys: string[]) => void;
  badgeOf: (n: number) => string | null;
  onScrollX: (x: number) => void;
  onContentW: (w: number) => void;
  testID?: string;
  label: string;
};

export function SysStrip(p: SysStripProps) {
  const { tiles, editing, canEdit, onMove } = p;
  const ref = useAnimatedRef<Animated.ScrollView>();
  const n = tiles.length;
  const contentW = PAD_L + Math.max(0, n * STRIDE - GAP) + PAD_R;

  // ค่าบนเธรด UI ของการลาก
  const scrollX = useSharedValue(0);
  const viewX = useSharedValue(0); // ขอบซ้ายของแถบบนจอ (absoluteX ของนิ้ว − ค่านี้ = ตำแหน่งในแถบ)
  const viewW = useSharedValue(0);
  const cw = useSharedValue(contentW);
  const finger = useSharedValue(0);
  const trans = useSharedValue(0);
  const start0 = useSharedValue(0);
  const scroll0 = useSharedValue(0);
  const dragX = useSharedValue(0);
  const lastTo = useSharedValue(-1);
  const count = useSharedValue(n);
  // ใบ H3: ช่องปัก (tile.pinned) อยู่หัว/ท้ายแถบ ลากไม่ได้และไม่ถูกดันออก — ช่องที่ลากได้อยู่ระหว่าง lo..hi เท่านั้น (ไม่มีช่องปัก = 0..n-1 เหมือนเดิม)
  let firstFree = 0;
  while (firstFree < n && tiles[firstFree]!.pinned) firstFree++;
  let lastFree = n - 1;
  while (lastFree > firstFree && tiles[lastFree]!.pinned) lastFree--;
  const lo = useSharedValue(firstFree);
  const hi = useSharedValue(lastFree);
  useEffect(() => {
    cw.value = contentW;
    count.value = n;
    lo.value = firstFree;
    hi.value = lastFree;
  }, [contentW, n, cw, count, lo, hi, firstFree, lastFree]);

  const boxRef = useRef<View>(null);
  const measureBox = useCallback(() => {
    boxRef.current?.measureInWindow((x, _y, w) => {
      viewX.value = x;
      viewW.value = w;
    });
  }, [viewX, viewW]);

  // ลำดับระหว่างลาก: คีย์ที่ลาก + ลำดับล่าสุด (ref = ไม่รอรอบวาด)
  const [dragKey, setDragKey] = useState<string | null>(null);
  const keysRef = useRef(tiles.map((x) => x.key));
  keysRef.current = tiles.map((x) => x.key);
  const dragKeyRef = useRef<string | null>(null);
  const moveTo = useCallback(
    (to: number) => {
      const k = dragKeyRef.current;
      if (!k) return;
      const keys = keysRef.current.filter((x) => x !== k);
      keys.splice(Math.max(firstFree, Math.min(lastFree, keys.length, to)), 0, k);
      keysRef.current = keys;
      onMove(keys);
    },
    [onMove, firstFree, lastFree],
  );

  // ทุกเฟรมระหว่างลาก: เลื่อนแถบเมื่อนิ้วชิดขอบ + คำนวณตำแหน่งไอคอนที่ลาก + ช่องที่จะวาง
  const frame = useFrameCallback(() => {
    "worklet";
    const f = finger.value - viewX.value;
    const dir = f < EDGE ? -1 : f > viewW.value - EDGE ? 1 : 0;
    if (dir !== 0) {
      const max = Math.max(0, cw.value - viewW.value);
      const nx = Math.min(max, Math.max(0, scrollX.value + dir * AUTO_PX));
      if (nx !== scrollX.value) {
        scrollX.value = nx;
        scrollTo(ref, nx, 0, false);
      }
    }
    const x = start0.value + trans.value + (scrollX.value - scroll0.value);
    dragX.value = Math.min(cw.value - BTN, Math.max(0, x));
    const to = Math.min(hi.value, Math.max(lo.value, Math.round((dragX.value - PAD_L) / STRIDE)));
    if (to !== lastTo.value) {
      lastTo.value = to;
      scheduleOnRN(moveTo, to);
    }
  }, false);
  const setFrame = frame.setActive;

  const onDragStart = useCallback(
    (key: string) => {
      dragKeyRef.current = key;
      setDragKey(key);
      measureBox();
      setFrame(true);
    },
    [measureBox, setFrame],
  );
  const onDragEnd = useCallback(() => {
    setFrame(false);
    dragKeyRef.current = null;
    setDragKey(null);
  }, [setFrame]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    scrollX.value = x;
    p.onScrollX(x);
  };
  useEffect(() => {
    if (editing) measureBox();
  }, [editing, measureBox]);

  const drag = { scrollX, finger, trans, start0, scroll0, dragX, lastTo };
  const slotIdx = dragKey ? tiles.findIndex((x) => x.key === dragKey) : -1;
  const { c } = useTheme();
  return (
    <View ref={boxRef} collapsable={false} style={styles.fill} onLayout={(e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width;
      viewW.value = w;
    }}>
      <Animated.ScrollView
        ref={ref}
        testID={p.testID}
        horizontal
        showsHorizontalScrollIndicator={false}
        scrollEnabled={!dragKey}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onContentSizeChange={(w: number) => p.onContentW(w)}
        accessibilityLabel={p.label}
      >
        <View style={{ width: contentW, height: BTN + PAD_V * 2 }}>
          {slotIdx >= 0 ? (
            <View testID="sec-top-slot" pointerEvents="none" style={[styles.slot, { left: PAD_L + slotIdx * STRIDE, borderColor: c.topPanel.slot }]} />
          ) : null}
          {tiles.map((x, i) => (
            <StripTile
              key={x.key}
              tile={x}
              index={i}
              on={x.key === p.activeKey}
              editing={editing}
              canEdit={canEdit && !x.pinned}
              dragging={dragKey === x.key}
              drag={drag}
              onOpen={p.onOpen}
              onLongStart={p.onLongStart}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
              badge={p.badgeOf(x.badge)}
            />
          ))}
        </View>
      </Animated.ScrollView>
    </View>
  );
}

type Drag = {
  scrollX: SharedValue<number>;
  finger: SharedValue<number>;
  trans: SharedValue<number>;
  start0: SharedValue<number>;
  scroll0: SharedValue<number>;
  dragX: SharedValue<number>;
  lastTo: SharedValue<number>;
};

function StripTile({
  tile,
  index,
  on,
  editing,
  canEdit,
  dragging,
  drag,
  onOpen,
  onLongStart,
  onDragStart,
  onDragEnd,
  badge,
}: {
  tile: NavTile;
  index: number;
  on: boolean;
  editing: boolean;
  canEdit: boolean;
  dragging: boolean;
  drag: Drag;
  onOpen: (x: NavTile) => void;
  onLongStart: () => void;
  onDragStart: (k: string) => void;
  onDragEnd: () => void;
  badge: string | null;
}) {
  const { c } = useTheme();
  const t = useT();
  const home = PAD_L + index * STRIDE;
  const x = useSharedValue(home);
  const active = useSharedValue(false);
  const lift = useSharedValue(0);
  const wig = useSharedValue(0);
  const first = useRef(true);
  // ช่องอื่นเลื่อนหลบแบบนุ่มเมื่อลำดับเปลี่ยน · ช่องที่ลากอยู่ไม่ถูกดึง
  useEffect(() => {
    if (first.current) {
      first.current = false;
      x.value = home;
      return;
    }
    if (!active.value) x.value = withTiming(home, { duration: 180 });
  }, [home, x, active]);
  // สั่นเบา ๆ ในโหมดจัดลำดับ (สลับทิศทีละช่อง แบบหน้าจอโฮม)
  useEffect(() => {
    if (editing) {
      const d = index % 2 ? 1 : -1;
      wig.value = withRepeat(withSequence(withTiming(d * 3, { duration: 110 }), withTiming(-d * 3, { duration: 110 })), -1, true);
    } else {
      cancelAnimation(wig);
      wig.value = withTiming(0, { duration: 80 });
    }
  }, [editing, index, wig]);

  const key = tile.key;
  const { scrollX, finger, trans, start0, scroll0, dragX, lastTo } = drag;
  const pan = useMemo(() => {
    const g = Gesture.Pan().enabled(canEdit);
    (editing ? g.minDistance(4) : g.activateAfterLongPress(LONG_MS))
      .onStart((e) => {
        active.value = true;
        start0.value = x.value;
        scroll0.value = scrollX.value;
        trans.value = 0;
        finger.value = e.absoluteX;
        dragX.value = x.value;
        lastTo.value = index;
        lift.value = withTiming(1, { duration: 120 });
        if (!editing) scheduleOnRN(onLongStart);
        scheduleOnRN(onDragStart, key);
      })
      .onUpdate((e) => {
        trans.value = e.translationX;
        finger.value = e.absoluteX;
      })
      .onFinalize(() => {
        if (!active.value) return;
        x.value = dragX.value;
        active.value = false;
        lift.value = withTiming(0, { duration: 140 });
        x.value = withTiming(PAD_L + Math.max(0, lastTo.value) * STRIDE, { duration: 160 });
        scheduleOnRN(onDragEnd);
      });
    return g;
  }, [canEdit, editing, index, key, onLongStart, onDragStart, onDragEnd, x, active, lift, scrollX, finger, trans, start0, scroll0, dragX, lastTo]);

  const pos = useAnimatedStyle(() => ({
    transform: [{ translateX: active.value ? dragX.value : x.value }, { rotate: `${active.value ? 0 : wig.value}deg` }, { scale: 1 + 0.18 * lift.value }],
    zIndex: active.value ? 10 : 1,
  }));
  const id = tile.key === "team" ? "sec-top-team" : tile.key === "calendar" ? "sec-top-calendar" : `sec-top-sys-${tile.key}`;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.tile, pos]}>
        <Pressable
          testID={id}
          accessibilityRole="button"
          accessibilityLabel={editing ? t("sec.panel.reorderA11y", { name: tile.label }) : badge ? `${tile.label} · ${t("sec.sheet.unread", { n: tile.badge })}` : tile.label}
          accessibilityState={{ selected: on }}
          hitSlop={4}
          disabled={editing}
          onPress={() => onOpen(tile)}
          style={[styles.btn, { backgroundColor: on && !editing ? c.accent : c.topPanel.btn }, shadow(dragging ? c.topPanel.lift : c.topPanel.btnShadow)]}
        >
          <Icon name={tile.icon} color={on && !editing ? c.onAccent : tile.fg} />
        </Pressable>
        {badge ? (
          <View testID={`${id}-badge`} pointerEvents="none" style={[styles.badge, { backgroundColor: c.danger.bg, borderColor: c.surface }]}>
            <Text style={[styles.badgeT, { color: c.danger.fg }]}>{badge}</Text>
          </View>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tile: { position: "absolute", left: 0, top: PAD_V, width: BTN, height: BTN },
  btn: { width: BTN, height: BTN, borderRadius: BTN / 2, alignItems: "center", justifyContent: "center" },
  slot: { position: "absolute", top: PAD_V, width: BTN, height: BTN, borderRadius: BTN / 2, borderWidth: 2, borderStyle: "dashed" },
  badge: { position: "absolute", top: -3, right: -3, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 1.5, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
  badgeT: { fontSize: 10.5, fontWeight: "700", lineHeight: 13 },
});
