// รายการช่วงวันของไทม์ไลน์ + แผ่น "วันเริ่ม · กำหนดส่ง" (K7d · Timeline.png · แผ่นใช้แบบแผนเดียวกับ DueSheet.png)
//   แท่ง = View ธรรมดา ไม่ลาก (มติในแบบ: รายการช่วงวัน ไม่ใช่ Gantt)
import { memo, useCallback, useState, type ReactElement } from "react";
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addMonths, monthYear, shortDate, ymOf } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { Avatar } from "./CardBody";
import type { useListCol } from "./CardPanel";
import { H2 } from "./cardSheets";
import { lateColors } from "./colors";
import { MonthDays } from "./DayGrid";
import { Sec } from "./HomeBody";
import { Field } from "./homeSheets";
import { useKbT } from "./strings";
import { rangeDraft, ticksOf, type RangePick, type TimeBar, type TimeLine, type TimeRow, type TimeWin } from "./timeView";
import { CtaButton, Opt, PlainIconBtn } from "./ui";

const pct = (x: number): `${number}%` => `${Math.round(x * 10000) / 100}%`;

const Row = memo(function Row({ x, on, onPress }: { x: TimeRow; on: boolean; onPress: (b: TimeBar) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const red = lateColors(c).fg;
  const more = x.people.length - 1;
  return (
    // แผ่นแก้วัน (op: cards.update) · แก้ไม่ได้ = เปิดการ์ด
    <Pressable
      testID={`kanban.timeline.row.${x.id}`}
      onPress={() => onPress(x.bar)}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={[x.title, x.when, x.late ? t("overdue") : "", x.done ? t("doneGroup") : "", ...x.people].filter(Boolean).join(" ")}
      style={[styles.row, { backgroundColor: on ? c.chip.bg : c.surface }, x.first ? styles.top : { borderTopWidth: 1, borderTopColor: c.divider }, x.last && styles.bottom]}
    >
      <View style={styles.line}>
        <View style={styles.mid}>
          <Text style={[styles.t, { color: x.done ? c.textDim : c.text }, x.done && styles.strike]} numberOfLines={2}>
            {x.title}
          </Text>
          <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
            {x.when}
            {x.late ? <Text style={[styles.late, { color: red }]}>{` · ${t("overdue")}`}</Text> : null}
          </Text>
        </View>
        {x.people[0] ? (
          <View style={styles.who}>
            <Avatar name={x.people[0]} />
            {more > 0 ? <Text style={[styles.more, { color: c.textDim }]}>{`+${more}`}</Text> : null}
          </View>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: c.chip.bg }]}>
        <View style={[styles.bar, x.left > 0.5 ? { right: pct(1 - x.left - x.width) } : { left: pct(x.left) }, { width: pct(x.width), backgroundColor: x.late ? red : x.done ? c.iconDim : c.accent }, x.cutL && styles.cutL, x.cutR && styles.cutR]} />
      </View>
    </Pressable>
  );
});

/** ตัวหนังสือเหนือแถบ (.h) — ตรงตำแหน่งกับแท่งในแถว */
export function Ticks({ win, today }: { win: TimeWin; today: string }) {
  const { c } = useTheme();
  const lang = useLang();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.ticks}>
      {ticksOf(win, today, lang).map((x) => (
        <View key={x.key} style={[styles.tick, { left: pct(x.at) }]}>
          <Text style={[styles.tickT, { color: x.on ? c.text : c.textDim }, x.on && styles.tickOn]} numberOfLines={1}>
            {x.text}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function TimeRows({ lines, col: [box, glide], openId, bottom, refreshing, onRefresh, onPress, footer, empty }: { lines: TimeLine[]; col: ReturnType<typeof useListCol>; openId: string | null; bottom: number; refreshing: boolean; onRefresh: () => void; onPress: (b: TimeBar) => void; footer?: ReactElement | null; empty: ReactElement }) {
  const { c } = useTheme();
  const render = useCallback(
    ({ item: x }: { item: TimeLine }) =>
      x.kind === "head" ? (
        <View testID={`kanban.timeline.group.${x.key.slice(2)}`}>
          <Sec title={x.title} n={x.n} />
        </View>
      ) : (
        <Row x={x} on={x.id === openId} onPress={onPress} />
      ),
    [openId, onPress],
  );
  return (
    <Animated.View style={[styles.fill, glide]}>
      <FlatList testID="kanban.timeline.list" data={lines} keyExtractor={(x) => x.key} renderItem={render} ListFooterComponent={lines.length ? footer : null} ListEmptyComponent={empty} contentContainerStyle={[styles.page, box, { paddingBottom: bottom }]} initialNumToRender={12} windowSize={9} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.textMuted} />} />
    </Animated.View>
  );
}

/** เลือกวันเริ่ม/กำหนดส่ง แล้วบันทึกทีเดียว · เวลาเดิมคงไว้ (แก้เวลาที่การ์ด) · วันเริ่มหลังกำหนดส่ง = บอกในแผ่น ไม่ส่ง */
export function RangeSheet({ bar, today, onSave, onOpen, onClose }: { bar: TimeBar; today: string; onSave: (p: RangePick) => void; onOpen: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const [pick, setPick] = useState<RangePick>({});
  const [open, setOpen] = useState<"start" | "end" | null>(null);
  const d = rangeDraft(bar, pick);
  const [ym, setYm] = useState(ymOf(d.end));
  const show = (which: "start" | "end") => {
    if (open === which) return setOpen(null);
    setYm(ymOf((which === "start" ? d.start : null) ?? d.end));
    setOpen(which);
  };
  const grid = (which: "start" | "end") => (
    <View style={styles.cal}>
      <View style={styles.month}>
        <PlainIconBtn testID="kanban.range.prev" icon="chevron-left" label={t("prevMonth")} onPress={() => setYm(addMonths(ym, -1))} />
        <Text style={[styles.monthT, { color: c.text }]}>{monthYear(ym, lang)}</Text>
        <PlainIconBtn testID="kanban.range.next" icon="chevron-right" label={t("nextMonth")} onPress={() => setYm(addMonths(ym, 1))} />
      </View>
      <MonthDays testID="kanban.range.day" ym={ym} selected={which === "start" ? (d.start ?? "") : d.end} today={today} onPick={(day) => setPick((p) => (which === "start" ? { ...p, start: day } : { ...p, end: day }))} />
      {which === "start" && d.start ? (
        <Pressable testID="kanban.range.clear" onPress={() => setPick((p) => ({ ...p, start: null }))} accessibilityRole="button" style={styles.clear}>
          <Text style={[styles.link, { color: c.text }]}>{t("startClear")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
  return (
    <>
      <H2>{t("rangeTitle")}</H2>
      <Text style={[styles.name, { color: c.textDim }]} numberOfLines={2}>
        {bar.title}
      </Text>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        <Field testID="kanban.range.start" label={t("startDay")} value={d.start ? shortDate(d.start, lang) : t("startNone")} onPress={() => show("start")} />
        {open === "start" ? grid("start") : null}
        <Field testID="kanban.range.end" first={false} label={t("due")} value={shortDate(d.end, lang)} onPress={() => show("end")} />
        {open === "end" ? grid("end") : null}
        <Opt testID="kanban.range.open" first={false} title={t("openTask")} go onPress={onOpen} />
      </ScrollView>
      {d.bad ? (
        <Text testID="kanban.range.bad" accessibilityLiveRegion="polite" style={[styles.bad, { color: c.status.fail }]}>
          {t("rangeBad")}
        </Text>
      ) : null}
      {/* op: cards.update */}
      <View style={styles.cta}>
        <CtaButton flat testID="kanban.range.save" label={t("save")} disabled={d.bad} onPress={() => (d.changed ? onSave(pick) : onClose())} />
      </View>
    </>
  );
}

const R = 20;
const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { flexGrow: 1, paddingHorizontal: 20 },
  row: { paddingTop: 11, paddingBottom: 12, paddingHorizontal: 16 },
  top: { borderTopLeftRadius: R, borderTopRightRadius: R },
  bottom: { borderBottomLeftRadius: R, borderBottomRightRadius: R },
  line: { flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 10 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  s: { fontSize: 14, lineHeight: 19.6 },
  late: { fontWeight: "600" },
  strike: { textDecorationLine: "line-through" },
  who: { flexDirection: "row", alignItems: "center", gap: 4 },
  more: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  track: { height: 10, borderRadius: 5 }, // ไม่ตัดขอบ: ปลายแท่งที่งานเลยช่วงต้องเห็นว่าตัดตรง
  bar: { position: "absolute", top: 0, bottom: 0, minWidth: 6, borderRadius: 5 },
  cutL: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0 },
  cutR: { borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  ticks: { height: 24, marginHorizontal: 36 }, // ขอบจอ 20 + ในแถว 16
  tick: { position: "absolute", top: 0, width: 56, marginLeft: -28, alignItems: "center" },
  tickT: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  tickOn: { fontWeight: "700", textDecorationLine: "underline" },
  name: { fontSize: 16, lineHeight: 23, marginTop: -6, paddingBottom: 6 },
  list: { flexGrow: 0, flexShrink: 1 },
  cal: { paddingBottom: 10, paddingHorizontal: 6 }, // MonthDays ยื่นออกข้างละ 6
  month: { flexDirection: "row", alignItems: "center", marginHorizontal: -6 },
  monthT: { flex: 1, textAlign: "center", fontSize: 16, lineHeight: 23, fontWeight: "600" },
  clear: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  link: { fontSize: 16, lineHeight: 23, fontWeight: "600", textDecorationLine: "underline" },
  bad: { fontSize: 16, lineHeight: 23, paddingTop: 10 },
  cta: { marginTop: 14 },
});
