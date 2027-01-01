// คอลัมน์หนึ่งของบอร์ด: รายการเลื่อนแนวตั้ง การ์ดวาง absolute ตามความสูงที่วัดครั้งเดียว (onLayout)
//   รายการยาว: วาดทีละ 30 ใบ เลื่อนใกล้ท้ายแล้ววาดเพิ่ม (รวมตอนเลื่อนอัตโนมัติระหว่างลาก) · วาดแล้วไม่ถอด ตำแหน่งจึงคงที่
//   React วาดคอลัมน์ใหม่เฉพาะตอน ยก/วาง/ข้ามคอลัมน์ — การขยับหลบเป็นงานของ worklet ใน CardSlot
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { CARD_RADIUS, CardView, hasMeta } from "./CardView";
import { CARD_GAP, COL_BOTTOM, COL_HEAD, COL_PAD, COL_TOP, COL_W, HOLD_MS, MOVE_MS, PAGE_PAD, TAB_HIT, type ColGeo, type DragUi } from "./drag";
import { dueChip } from "./due";
import type { KbCard, KbColumn } from "./model";
import { useKbT } from "./strings";

const PAGE_SIZE = 30;

export type ColumnProps = {
  column: KbColumn;
  index: number;
  epoch: number;
  wide: boolean;
  /** กว้างหน้า (โทรศัพท์) / สูงกรอบบอร์ด */
  w: number;
  h: number;
  bottomPad: number;
  /** ยังไม่ถึงคิววาด (หน้าไกล) = กรอบเปล่า */
  mounted: boolean;
  canMove: boolean;
  /** ความสูงการ์ดที่ยกอยู่ · 0 = ไม่มีการลาก */
  dragH: number;
  isOver: boolean;
  /** การ์ดที่ยกมาจากคอลัมน์นี้ (ที่ว่างของมันยังอยู่ ไม่ต้องยืดเนื้อหา) */
  isSrc: boolean;
  /** จำนวนที่แสดงบนหัว (แท็บเล็ต) */
  shownCount: number;
  now: number;
  labelColors: Record<string, string>;
  people: Record<string, string>;
  heights: Map<string, number>;
  ui: DragUi;
  refreshing: boolean;
  onRefresh: (index: number) => void;
  openId: string | null;
  onTap: (cardId: string) => void;
  onMovePick: (cardId: string) => void;
  onColumn?: (columnId: string) => void;
};

/** ความสูงคาดไว้ก่อนวัดจริง (การ์ดยังซ่อนอยู่จนวัดเสร็จ) */
const guessH = (k: KbCard, cw: number) => {
  const side = !hasMeta(k) && k.assigneeUserId ? 40 : 0; // วงชื่อคนอยู่ท้ายบรรทัดชื่อ
  return 28 + Math.max(side ? 30 : 0, k.title.length * 8.6 > cw - 32 - side ? 44 : 22) + (hasMeta(k) ? 40 : 0);
};

export const BoardColumn = memo(function BoardColumn(p: ColumnProps) {
  const { column, index, epoch, wide, w, h, heights, ui, dragH, isOver, isSrc, mounted } = p;
  const colId = column.id;
  const { c } = useTheme();
  const t = useKbT();
  const cw = wide ? COL_W - COL_PAD * 2 : w - PAGE_PAD * 2;
  const first = wide ? CARD_GAP : 14 - TAB_HIT; // แบบ: การ์ดใบแรกห่างหัวคอลัมน์ 10 · ห่างแถบคอลัมน์ 14 (หักส่วนเผื่อแตะใต้ชิป)
  const [limit, setLimit] = useState(PAGE_SIZE);
  const total = column.cards.length;
  const shown = useMemo(() => (mounted ? column.cards.slice(0, limit) : []), [mounted, column.cards, limit]);

  // ── ความสูงจริง: onLayout ของหลายใบมาพร้อมกัน ⇒ รวมเป็นการวาดครั้งเดียวต่อเฟรม ──
  const [tick, setTick] = useState(0);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const onHeight = useCallback(
    (cardId: string, height: number) => {
      const k = `${cardId}|${cw}`;
      if (Math.abs((heights.get(k) ?? -1) - height) < 0.5) return;
      heights.set(k, height);
      if (!raf.current)
        raf.current = requestAnimationFrame(() => {
          raf.current = 0;
          setTick((n) => n + 1);
        });
    },
    [heights, cw],
  );
  const layout = useMemo(() => {
    const tops: number[] = [];
    const hs: number[] = [];
    const ready: boolean[] = [];
    let y = first;
    for (const k of shown) {
      const real = heights.get(`${k.id}|${cw}`);
      const height = real ?? guessH(k, cw);
      tops.push(y);
      hs.push(height);
      ready.push(real !== undefined);
      y += height + CARD_GAP;
    }
    return { tops, hs, ready, end: shown.length ? y - CARD_GAP : first };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick = ความสูงใน heights เปลี่ยน
  }, [shown, heights, cw, first, tick]);

  const { geo, scrolls, scrollReq, h: boardH } = ui;
  useLayoutEffect(() => {
    if (!mounted) return;
    const g: ColGeo = { epoch, ids: shown.map((x) => x.id), tops: layout.tops, hs: layout.hs, first, end: layout.end, pad: p.bottomPad };
    geo.modify((v) => {
      "worklet";
      v[colId] = g;
      return v;
    }, false);
  }, [mounted, epoch, shown, layout, geo, colId, first, p.bottomPad]);
  // คอลัมน์ถูกเก็บ/ถอด ⇒ ถ้ากลับมาใหม่ ScrollView เริ่มที่ 0 ค่าเก่าต้องไม่ค้าง
  useEffect(
    () => () => {
      const drop = (v: Record<string, unknown>) => {
        "worklet";
        delete v[colId];
        return v;
      };
      geo.modify(drop as never, false);
      scrolls.modify(drop as never, false);
    },
    [geo, scrolls, colId],
  );

  // ── เลื่อนแนวตั้ง ──
  const ref = useAnimatedRef<Animated.ScrollView>();
  const near = useSharedValue(false);
  const grow = useCallback(() => setLimit((n) => n + PAGE_SIZE), []);
  useEffect(() => {
    near.value = limit >= total;
  }, [limit, total, near]);
  const growAt = layout.end;
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      const y = e.contentOffset.y;
      scrolls.modify((v) => {
        "worklet";
        v[colId] = y;
        return v;
      }, false);
      if (!near.value && y + boardH.value * 2 > growAt) {
        near.value = true;
        scheduleOnRN(grow);
      }
    },
  });
  useAnimatedReaction(
    () => scrollReq.value,
    (r, prev) => {
      if (prev && r !== prev && r.id === colId) scrollTo(ref, 0, r.y, false);
    },
  );

  const contentH = layout.end + p.bottomPad + (dragH && !isSrc ? dragH + CARD_GAP : 0);
  const list = mounted ? (
    <Animated.ScrollView
      ref={ref}
      testID={`kanban.board.column.${index}`}
      style={wide ? styles.wideList : styles.fill}
      onScroll={onScroll}
      scrollEventThrottle={16}
      scrollEnabled={!dragH}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={p.refreshing} onRefresh={() => p.onRefresh(index)} enabled={!dragH} tintColor={c.textMuted} />}
    >
      <View style={{ height: contentH }}>
        {isOver && dragH ? <DropSlot ui={ui} height={dragH} label={t("dropHere")} pad={wide ? COL_PAD : PAGE_PAD} /> : null}
        {total === 0 && !isOver ? <Text style={[styles.empty, { color: c.textDim }]}>{t("emptyColumn")}</Text> : null}
        {shown.map((card, i) => (
          <CardSlot
            key={card.id}
            card={card}
            index={i}
            home={layout.tops[i]!}
            ready={layout.ready[i]!}
            col={index}
            colId={colId}
            epoch={epoch}
            pad={wide ? COL_PAD : PAGE_PAD}
            ui={ui}
            now={p.now}
            labelColors={p.labelColors}
            person={card.assigneeUserId ? p.people[card.assigneeUserId] : undefined}
            canMove={p.canMove}
            onHeight={onHeight}
            selected={p.openId === card.id}
            onTap={p.onTap}
            onMovePick={p.onMovePick}
          />
        ))}
      </View>
    </Animated.ScrollView>
  ) : null;

  if (!wide) return <View style={{ width: w, height: "100%" }}>{list}</View>;
  const head = (
    <>
      <Text style={[styles.headT, { color: c.text }]} numberOfLines={1}>
        {column.name}
      </Text>
      <Text style={[styles.headN, { color: c.textDim }]}>{p.shownCount}</Text>
    </>
  );
  return (
    <View style={styles.wideCol}>
      <ColumnBg ui={ui} index={index} epoch={epoch} full={h - COL_TOP - COL_BOTTOM} end={COL_HEAD + (total === 0 ? 60 : layout.end + 12)} />
      {/* กดค้าง = เมนูของคอลัมน์ · สั้นกว่าท่ายกการ์ดของกระดาน (HOLD_MS) ไม่งั้นถูกแย่งท่า */}
      {p.onColumn ? (
        <Pressable testID={`kanban.board.head.${index}`} onLongPress={() => p.onColumn?.(colId)} delayLongPress={HOLD_MS - 60} accessibilityRole="header" accessibilityActions={[{ name: "longpress", label: t("columnMenu") }]} onAccessibilityAction={() => p.onColumn?.(colId)} style={styles.head}>
          {head}
        </Pressable>
      ) : (
        <View style={styles.head}>{head}</View>
      )}
      {list}
    </View>
  );
});

/** พื้นคอลัมน์ (แท็บเล็ต) สูงตามการ์ด · ยืด/หดตามการ์ดที่กำลังลากเข้า/ออก (เปลี่ยนเฉพาะตอนข้ามคอลัมน์ ไม่ใช่ทุกเฟรม) */
function ColumnBg({ ui, index, epoch, full, end }: { ui: DragUi; index: number; epoch: number; full: number; end: number }) {
  const { c } = useTheme();
  const { active, dragEpoch, src, over, dist } = ui;
  const st = useAnimatedStyle(() => {
    const live = active.value > 0 && dragEpoch.value === epoch;
    const d = live ? (over.value === index ? dist.value : 0) - (src.value === index ? dist.value : 0) : 0;
    return { height: withTiming(Math.max(COL_HEAD + 20, Math.min(full, end + d)), { duration: MOVE_MS }) };
  });
  return <Animated.View pointerEvents="none" style={[styles.bg, { backgroundColor: c.chip.bg }, st]} />;
}

function DropSlot({ ui, height, label, pad }: { ui: DragUi; height: number; label: string; pad: number }) {
  const { c } = useTheme();
  const { slotY } = ui;
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: slotY.value }] }));
  return (
    <Animated.View testID="kanban.board.drop-slot" pointerEvents="none" style={[styles.dropSlot, { left: pad, right: pad, height, borderColor: c.textDim }, st]}>
      <Text style={[styles.dropT, { color: c.textDim }]}>{label}</Text>
    </Animated.View>
  );
}

type SlotProps = {
  card: KbCard;
  index: number;
  home: number;
  ready: boolean;
  col: number;
  colId: string;
  epoch: number;
  pad: number;
  ui: DragUi;
  now: number;
  labelColors: Record<string, string>;
  person?: string;
  canMove: boolean;
  selected: boolean;
  onHeight: (cardId: string, h: number) => void;
  onTap: (cardId: string) => void;
  onMovePick: (cardId: string) => void;
};

/** ที่อยู่ของการ์ดหนึ่งใบ: home (จาก React) + ระยะหลบ (จากค่าบนเธรด UI ของการลากรอบที่ epoch ตรงกัน)
 *  ข้อมูลเปลี่ยนหลังวาง = epoch ใหม่ + home ใหม่มาพร้อมกันใน closure เดียว และเท่ากับตำแหน่งที่หลบอยู่พอดี ⇒ ไม่กระตุก */
const CardSlot = memo(function CardSlot({ card, index, home, ready, col, colId, epoch, pad, ui, now, labelColors, person, canMove, selected, onHeight, onTap, onMovePick }: SlotProps) {
  const t = useKbT();
  const lang = useLang();
  const id = card.id;
  const { active, overlayOn, cardId, dragEpoch, src, srcIdx, over, slot, dist, scrolls, h: boardH } = ui;
  const y = useSharedValue(home);
  useAnimatedReaction(
    () => {
      if (active.value === 0 || dragEpoch.value !== epoch) return home;
      let shift = 0;
      let at = index;
      if (src.value === col) {
        if (index === srcIdx.value) return home;
        if (index > srcIdx.value) {
          shift -= dist.value;
          at = index - 1;
        }
      }
      if (over.value === col && at >= slot.value) shift += dist.value;
      return home + shift;
    },
    (to, prev) => {
      // ใบที่เพิ่งวางยังซ่อนอยู่ใต้การ์ดลอย ⇒ ไปที่ใหม่ทันที (ถ้าไถลจากที่เก่า จะเห็นเด้งกลับตอนเผยตัว)
      if (prev === null || !ready || cardId.value === id) {
        y.value = to;
        return;
      }
      if (to === prev) return;
      // ใบที่อยู่นอกจอไม่ต้องเล่นแอนิเมชัน (คอลัมน์ 50+ ใบ ขยับพร้อมกันทั้งแถว)
      const top = (scrolls.value[colId] ?? 0) - 200;
      const bottom = top + boardH.value + 400;
      const seen = (to > top && to < bottom) || (y.value > top && y.value < bottom);
      y.value = seen ? withTiming(to, { duration: MOVE_MS }) : to;
    },
  );
  const due = dueChip(card.dueAt, card.completedAt, now, lang);
  const spoken = [card.title, due?.text, card.labels.length ? t("labels", { names: card.labels.join(" ") }) : null, person ? t("assignee", { name: person }) : null].filter(Boolean).join(" · ");
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: overlayOn.value === 1 && cardId.value === id ? 0 : 1 }));
  return (
    <Animated.View
      testID={`kanban.board.card.${id}`}
      style={[styles.slot, { left: pad, right: pad }, st]}
      onLayout={(e: LayoutChangeEvent) => onHeight(id, e.nativeEvent.layout.height)}
    >
      {/* แตะ = เปิดจอการ์ด (op: cards.get) · กดค้างแล้วปล่อย / คำสั่งของโปรแกรมอ่านจอ = แผ่น "ย้ายการ์ดไปที่" (op: cards.move) */}
      <Pressable
        style={ready ? undefined : styles.unmeasured}
        onPress={() => onTap(id)}
        accessible
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={spoken}
        accessibilityHint={t("openHint")}
        accessibilityActions={canMove ? [{ name: "longpress", label: t("moveAction") }] : undefined}
        onAccessibilityAction={canMove ? () => onMovePick(id) : undefined}
      >
        <CardView card={card} now={now} labelColors={labelColors} person={person} wide={pad === COL_PAD} selected={selected} />
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { fontSize: 16, lineHeight: 23, textAlign: "center", paddingTop: 28, paddingHorizontal: 20 },
  slot: { position: "absolute", top: 0 },
  unmeasured: { opacity: 0 },
  dropSlot: { position: "absolute", top: 0, borderWidth: 2, borderStyle: "dashed", borderRadius: CARD_RADIUS, alignItems: "center", justifyContent: "center" },
  dropT: { fontSize: 15, fontWeight: "600" },
  wideCol: { width: COL_W, marginRight: 12, marginTop: COL_TOP, marginBottom: COL_BOTTOM, overflow: "hidden", borderRadius: 20 },
  // การ์ดหยุดก่อนถึงขอบล่างคอลัมน์ ⇒ คอลัมน์ยาวเกินจอยังเห็นขอบมนครบ
  wideList: { flex: 1, marginBottom: COL_PAD },
  bg: { position: "absolute", left: 0, right: 0, top: 0, borderRadius: 20 },
  head: { height: COL_HEAD, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  headT: { fontSize: 15, lineHeight: 21, fontWeight: "700", flexShrink: 1 },
  headN: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
});
