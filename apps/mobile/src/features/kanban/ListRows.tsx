// รายการยาวแบบมีหัวกลุ่ม (.sec + .list .row ใน kb.css) — ใช้สองจอ: รายการของบอร์ด · ภาพรวมทุกบอร์ด
//   FlatList วาดเฉพาะที่เห็น (คอลัมน์จริงมี 300+ ใบ) ⇒ กรอบมนของกลุ่มวาดที่แถวแรก/แถวท้าย ไม่ใช่กล่องครอบ และไม่มีเงา (เงาต่อแถวซ้อนกันเป็นเส้น)
//   แท็บเล็ต: ตัวเลื่อนเต็มพื้นที่ เนื้อหาอยู่กลางจอ แล้วเลื่อนทั้งก้อนไปชิดซ้ายพร้อมแผงการ์ด (สูตรเดียวกับ useListCol)
import { memo, useCallback, useRef, type ReactElement } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { Tick } from "./CardBody";
import type { useListCol } from "./CardPanel";
import type { DueChip } from "./due";
import { Chip, Sec } from "./HomeBody";
import type { Line } from "./listView";
import { useKbT } from "./strings";

type RowProps = { id: string; screen: string; title: string; sub: string; chip: string; tone: DueChip["tone"]; done: boolean; first: boolean; last: boolean; /** เปิดอยู่ในแผงขวา */ on: boolean; /** null = ไม่ได้อยู่ในโหมดเลือก */ picked: boolean | null; onPress: (id: string) => void; onHold?: (id: string, y?: number) => void };

const Row = memo(function Row({ id, screen, title, sub, chip, tone, done, first, last, on, picked, onPress, onHold }: RowProps) {
  const { c } = useTheme();
  const t = useKbT();
  const picking = picked !== null;
  return (
    // เปิดการ์ด (op: cards.detail + cards.get) · โหมดเลือก = เลือก/ไม่เลือก ไม่เรียก op
    <Pressable
      testID={`kanban.${screen}.row.${id}`}
      onPress={() => onPress(id)}
      onLongPress={onHold && !picking ? (e) => onHold(id, e.nativeEvent.pageY) : undefined}
      delayLongPress={300}
      accessibilityRole={picking ? "checkbox" : "button"}
      accessibilityState={picking ? { checked: picked } : { selected: on }}
      accessibilityLabel={[title, sub, chip].filter(Boolean).join(" ")}
      accessibilityHint={picking ? undefined : t("openHint")}
      accessibilityActions={onHold && !picking ? [{ name: "longpress", label: t("pickAction") }] : undefined}
      onAccessibilityAction={(e) => (e.nativeEvent.actionName === "longpress" ? onHold?.(id) : undefined)}
      style={[styles.row, picking && styles.rowPick, { backgroundColor: on ? c.chip.bg : c.surface }, first ? styles.top : { borderTopWidth: 1, borderTopColor: c.divider }, last && styles.bottom]}
    >
      {picking ? (
        <View style={styles.ck}>
          <Tick done={picked} />
        </View>
      ) : null}
      <View style={styles.mid}>
        <Text style={[styles.t, { color: done ? c.textDim : c.text }, done && styles.strike]} numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {chip ? <Chip text={chip} late={tone === "late"} line={tone === "done"} on={on} /> : null}
    </Pressable>
  );
});

export type ListRowsProps = {
  screen: string;
  lines: Line[];
  col: ReturnType<typeof useListCol>;
  openId: string | null;
  picked: ReadonlySet<string> | null;
  bottom: number;
  refreshing: boolean;
  onRefresh: () => void;
  onPress: (id: string) => void;
  onHold?: (id: string) => void;
  header?: ReactElement | null;
  footer?: ReactElement | null;
  /** ความสูงของแผ่นที่จะขึ้นมาหลังกดค้าง — แถวที่กดต้องไม่ไปอยู่ใต้แผ่น */
  cover?: number;
  /** ไม่มีแถวเลย */
  empty: ReactElement;
};

export function ListRows({ screen, lines, col: [box, glide], openId, picked, bottom, refreshing, onRefresh, onPress, onHold, header, footer, cover = 0, empty }: ListRowsProps) {
  const { c } = useTheme();
  const { height } = useWindowDimensions();
  const ref = useRef<FlatList<Line>>(null);
  const now = useRef({ lines, height, cover });
  now.current = { lines, height, cover };
  const hold = useCallback(
    (id: string, y?: number) => {
      onHold?.(id);
      const { lines: l, height: h, cover: up } = now.current;
      const index = l.findIndex((x) => x.kind === "row" && x.id === id);
      if (y !== undefined && index >= 0 && y > h - up - 40) setTimeout(() => ref.current?.scrollToIndex({ index, viewPosition: 0.3, animated: true }), 60); // รอที่เผื่อท้ายรายการยืดก่อน
    },
    [onHold],
  );
  const render = useCallback(
    ({ item: x }: { item: Line }) =>
      x.kind === "head" ? (
        <View testID={`kanban.${screen}.group.${x.key.slice(2)}`}>
          <Sec title={x.title} n={x.n} late={x.late} />
        </View>
      ) : (
        <Row id={x.id} screen={screen} title={x.title} sub={x.sub} chip={x.chip?.text ?? ""} tone={x.chip?.tone ?? "plain"} done={x.done} first={x.first} last={x.last} on={x.id === openId} picked={picked && picked.has(x.id)} onPress={onPress} onHold={onHold && hold} />
      ),
    [screen, openId, picked, onPress, onHold, hold],
  );
  return (
    <Animated.View style={[styles.fill, glide]}>
      <FlatList
        ref={ref}
        onScrollToIndexFailed={() => {}}
        testID={`kanban.${screen}.list`}
        data={lines}
        keyExtractor={(x) => x.key}
        renderItem={render}
        ListHeaderComponent={header}
        ListFooterComponent={lines.length ? footer : null}
        ListEmptyComponent={empty}
        contentContainerStyle={[styles.page, box, { paddingBottom: bottom }]}
        initialNumToRender={16}
        maxToRenderPerBatch={16}
        windowSize={9}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textMuted} />}
      />
    </Animated.View>
  );
}

const R = 20;
const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingVertical: 9, paddingLeft: 16, paddingRight: 14 },
  rowPick: { paddingLeft: 8 },
  top: { borderTopLeftRadius: R, borderTopRightRadius: R },
  bottom: { borderBottomLeftRadius: R, borderBottomRightRadius: R },
  ck: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  mid: { flex: 1, minWidth: 0 },
  // paddingTop เผื่อวรรณยุกต์ชั้นบน (ดู CardView)
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  s: { fontSize: 14, lineHeight: 19.6 },
  strike: { textDecorationLine: "line-through" },
});
