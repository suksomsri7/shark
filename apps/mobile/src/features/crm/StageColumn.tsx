// ขั้นหนึ่งของกระดานดีล: รายการเลื่อนแนวตั้ง การ์ดวาง absolute ตามความสูงที่วัดครั้งเดียว (onLayout) — โครงจาก features/kanban/BoardColumn.tsx
//   ต่างจากบอร์ดงาน: ดีลไม่มีลำดับในขั้น ⇒ ระหว่างลากการ์ดอื่นไม่ขยับ มีแค่กรอบประที่เดิมของใบที่ยก · การ์ดเลื่อนที่เฉพาะตอนข้อมูลเปลี่ยน
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Animated, { scrollTo, useAnimatedReaction, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { CARD_RADIUS, DealCardView } from "./DealCardView";
import { CARD_GAP, COL_BOTTOM, COL_HEAD, COL_PAD, COL_TOP, COL_W, MOVE_MS, PAGE_PAD, type ColGeo, type DragUi } from "./drag";
import { dealChip, money } from "./format";
import { drawMore, type DealCard, type StageCol } from "./model";
import { useCrmT } from "./strings";

const PAGE_SIZE = 20;
const FIRST = CARD_GAP;
/** ท้ายขั้น: ปุ่มโหลดเพิ่ม (เซิร์ฟเวอร์รุ่นก่อน: บรรทัด "แสดง 60 จาก 120") */
const MORE_H = 48;

export type ColumnProps = {
  stage: StageCol;
  index: number;
  wide: boolean;
  /** กว้างหน้า (โทรศัพท์) / สูงกรอบ */
  w: number;
  h: number;
  bottomPad: number;
  /** ยังไม่ถึงคิววาด (หน้าไกล) = กรอบเปล่า */
  mounted: boolean;
  dragging: boolean;
  /** การ์ดที่ยกมาจากขั้นนี้ */
  liftedId: string | null;
  now: number;
  heights: Map<string, number>;
  ui: DragUi;
  refreshing: boolean;
  onRefresh: (index: number) => void;
  openId: string | null;
  onTap: (dealId: string) => void;
  /** โหลดใบถัดไปของขั้น · `again` = แตะเอง */
  onMore: (stageId: string, again: boolean) => void;
};

/** ความสูงคาดไว้ก่อนวัดจริง (การ์ดยังซ่อนอยู่จนวัดเสร็จ) */
const guessH = (k: DealCard, wide: boolean) => (k.title.length > (wide ? 26 : 28) ? 22 : 0) + (k.who ? 22 : 0) + (wide ? 84 : 90);

export const StageColumn = memo(function StageColumn(p: ColumnProps) {
  const { stage, index, wide, w, h, heights, ui, mounted, dragging } = p;
  const colId = stage.id;
  const { c } = useTheme();
  const t = useCrmT();
  const cw = wide ? COL_W - COL_PAD * 2 : w - PAGE_PAD * 2;
  const pad = wide ? COL_PAD : PAGE_PAD;
  const [limit, setLimit] = useState(PAGE_SIZE);
  const total = stage.cards.length;
  const had = useRef(total);
  useEffect(() => {
    const was = had.current;
    had.current = total;
    setLimit((n) => drawMore(n, was, total, PAGE_SIZE));
  }, [total]);
  const shown = useMemo(() => (mounted ? stage.cards.slice(0, limit) : []), [mounted, stage.cards, limit]);

  // ── ความสูงจริง: onLayout ของหลายใบมาพร้อมกัน ⇒ รวมเป็นการวาดครั้งเดียวต่อเฟรม ──
  const [tick, setTick] = useState(0);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const onHeight = useCallback(
    (id: string, height: number) => {
      const k = `${id}|${cw}`;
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
    let y = FIRST;
    for (const k of shown) {
      const real = heights.get(`${k.id}|${cw}`);
      const height = real ?? guessH(k, wide);
      tops.push(y);
      hs.push(height);
      ready.push(real !== undefined);
      y += height + CARD_GAP;
    }
    return { tops, hs, ready, end: shown.length ? y - CARD_GAP : FIRST };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- tick = ความสูงใน heights เปลี่ยน
  }, [shown, heights, cw, wide, tick]);

  const { geo, scrolls, scrollReq, h: boardH } = ui;
  useLayoutEffect(() => {
    if (!mounted) return;
    const g: ColGeo = { ids: shown.map((x) => x.id), tops: layout.tops, hs: layout.hs, end: layout.end, pad: p.bottomPad };
    geo.modify((v) => {
      "worklet";
      v[colId] = g;
      return v;
    }, false);
  }, [mounted, shown, layout, geo, colId, p.bottomPad]);
  // ขั้นถูกลบ/ถอด ⇒ ถ้ากลับมาใหม่ ScrollView เริ่มที่ 0 ค่าเก่าต้องไม่ค้าง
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
  // ใกล้ท้าย: วาดเพิ่มจากที่มี · วาดครบแล้วและเซิร์ฟเวอร์ยังมีต่อ = ขอใบถัดไป (กำลังโหลด/ล้ม = ไม่ขอซ้ำเอง)
  const { onMore } = p;
  const auto = !!stage.next && !stage.more;
  const next = useRef(() => {});
  next.current = () => (limit < total ? setLimit((n) => n + PAGE_SIZE) : auto && onMore(colId, false));
  const grow = useCallback(() => next.current(), []);
  useEffect(() => {
    near.value = limit >= total && !auto;
  }, [limit, total, auto, near]);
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
      if (prev && r !== prev && r.id === colId) scrollTo(ref, 0, r.y, true);
    },
  );

  const ended = limit >= total && total > 0;
  const cut = ended && (stage.next === undefined ? stage.count > total : !!stage.next); // เซิร์ฟเวอร์ส่งการ์ดมาไม่เกิน 60 ใบต่อขั้น
  const at = p.liftedId ? shown.findIndex((x) => x.id === p.liftedId) : -1;
  const list = mounted ? (
    <Animated.ScrollView
      ref={ref}
      testID={`crm.deals.stage.${index}`}
      style={wide ? styles.wideList : styles.fill}
      onScroll={onScroll}
      scrollEventThrottle={16}
      scrollEnabled={!dragging}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={p.refreshing} onRefresh={() => p.onRefresh(index)} enabled={!dragging} tintColor={c.textMuted} />}
    >
      <View style={{ height: layout.end + (cut ? MORE_H : 0) + p.bottomPad }}>
        {total === 0 ? <Text style={[styles.empty, { color: c.textDim }]}>{t("emptyStage")}</Text> : null}
        {at >= 0 ? <View testID="crm.deals.ghost" pointerEvents="none" style={[styles.ghost, { left: pad, right: pad, top: layout.tops[at], height: layout.hs[at], borderColor: c.divider }]} /> : null}
        {shown.map((card, i) => (
          <CardSlot key={card.id} card={card} home={layout.tops[i]!} ready={layout.ready[i]!} colId={colId} pad={pad} wide={wide} ui={ui} now={p.now} onHeight={onHeight} selected={p.openId === card.id} onTap={p.onTap} />
        ))}
        {!cut ? null : stage.next === undefined ? (
          <Text style={[styles.more, { top: layout.end, color: c.textDim }]}>{t("someOf", { n: total, all: stage.count })}</Text>
        ) : (
          // op: deals.list
          <Pressable testID={`crm.deals.more.${index}`} disabled={stage.more === "loading"} onPress={() => onMore(colId, true)} accessibilityRole="button" accessibilityState={{ busy: stage.more === "loading" }} style={[styles.moreBtn, { top: layout.end }]}>
            {stage.more === "loading" ? <ActivityIndicator size="small" color={c.textDim} /> : <Text style={[styles.moreT, { color: stage.more === "failed" ? c.status.fail : c.text }]}>{stage.more === "failed" ? t("moreRetry") : t("moreOf", { n: total, all: stage.count })}</Text>}
          </Pressable>
        )}
      </View>
    </Animated.ScrollView>
  ) : null;

  if (!wide) return <View style={{ width: w, height: "100%" }}>{list}</View>;
  return (
    <View style={styles.wideCol}>
      <ColumnBg ui={ui} index={index} full={h - COL_TOP - COL_BOTTOM} end={COL_HEAD + (total === 0 ? 66 : layout.end + (cut ? MORE_H : 0) + 12)} />
      <View style={styles.head}>
        <Text style={[styles.headT, { color: c.text }]} numberOfLines={1}>
          {stage.name}
        </Text>
        <Text style={[styles.headN, { color: c.textDim }]}>{stage.count}</Text>
        <View style={styles.fill} />
        {stage.sumSatang === null ? null : (
          <Text style={[styles.headN, { color: c.textDim }]} numberOfLines={1}>
            {money(stage.sumSatang)}
          </Text>
        )}
      </View>
      {list}
    </View>
  );
});

/** พื้นขั้น (แท็บเล็ต) สูงตามการ์ด · กรอบประ = ปล่อยแล้วลงขั้นนี้ */
function ColumnBg({ ui, index, full, end }: { ui: DragUi; index: number; full: number; end: number }) {
  const { c } = useTheme();
  const { active, src, over } = ui;
  const accent = c.accent;
  const st = useAnimatedStyle(() => ({
    height: withTiming(Math.max(COL_HEAD + 20, Math.min(full, end)), { duration: MOVE_MS }),
    borderColor: active.value === 1 && over.value === index && src.value !== index ? accent : "transparent",
  }));
  return <Animated.View pointerEvents="none" style={[styles.bg, { backgroundColor: c.chip.bg }, st]} />;
}

type SlotProps = { card: DealCard; home: number; ready: boolean; colId: string; pad: number; wide: boolean; ui: DragUi; now: number; selected: boolean; onHeight: (id: string, h: number) => void; onTap: (id: string) => void };

/** ที่อยู่ของการ์ดหนึ่งใบ: `home` จาก React · ข้อมูลเปลี่ยน = เลื่อนไปที่ใหม่ (นอกจอ/ใบที่เพิ่งวาง = ไปทันที) */
const CardSlot = memo(function CardSlot({ card, home, ready, colId, pad, wide, ui, now, selected, onHeight, onTap }: SlotProps) {
  const t = useCrmT();
  const lang = useLang();
  const id = card.id;
  const { overlayOn, cardId, scrolls, h: boardH } = ui;
  const y = useSharedValue(home);
  useAnimatedReaction(
    () => home,
    (to, prev) => {
      if (prev === null || !ready || cardId.value === id) {
        y.value = to;
        return;
      }
      if (to === prev) return;
      const top = (scrolls.value[colId] ?? 0) - 200;
      const bottom = top + boardH.value + 400;
      const seen = (to > top && to < bottom) || (y.value > top && y.value < bottom);
      y.value = seen ? withTiming(to, { duration: MOVE_MS }) : to;
    },
    [home, ready],
  );
  const st = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: overlayOn.value === 1 && cardId.value === id ? 0 : 1 }));
  const spoken = [card.title, card.who, money(card.valueSatang), dealChip(card, now, lang, false)?.text, card.owner ? t("ownerIs", { name: card.owner }) : null].filter(Boolean).join(" · ");
  return (
    <Animated.View testID={`crm.deals.card.${id}`} style={[styles.slot, { left: pad, right: pad }, st]} onLayout={(e: LayoutChangeEvent) => onHeight(id, e.nativeEvent.layout.height)}>
      {/* op: deals.get — จอดีลมีแถบขั้นให้แตะแทนการลาก */}
      <Pressable style={ready ? undefined : styles.unmeasured} onPress={() => onTap(id)} accessible accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={spoken} accessibilityHint={t("openHint")}>
        <DealCardView card={card} now={now} wide={wide} selected={selected} />
      </Pressable>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { fontSize: 16, lineHeight: 23, textAlign: "center", paddingTop: 28, paddingHorizontal: 20 },
  more: { position: "absolute", left: 20, right: 20, height: MORE_H, paddingTop: 14, fontSize: 14, lineHeight: 20, textAlign: "center" },
  moreBtn: { position: "absolute", left: 20, right: 20, height: MORE_H, alignItems: "center", justifyContent: "center" },
  moreT: { fontSize: 14, lineHeight: 20, fontWeight: "600", textAlign: "center" },
  slot: { position: "absolute", top: 0 },
  unmeasured: { opacity: 0 },
  ghost: { position: "absolute", borderWidth: 2, borderStyle: "dashed", borderRadius: CARD_RADIUS },
  wideCol: { width: COL_W, marginRight: 12, marginTop: COL_TOP, marginBottom: COL_BOTTOM, overflow: "hidden", borderRadius: 20 },
  wideList: { flex: 1, marginBottom: COL_PAD },
  bg: { position: "absolute", left: 0, right: 0, top: 0, borderRadius: 20, borderWidth: 2, borderStyle: "dashed" },
  head: { height: COL_HEAD, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingTop: 10 },
  headT: { fontSize: 15, lineHeight: 21, fontWeight: "700", flexShrink: 1 },
  headN: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
});
