// เนื้อของจอปฏิทิน (K7d · Calendar.png · CalendarDark.png) — ใช้สองจอ: ปฏิทินของบอร์ด · ปฏิทินงานรวม
//   ทำเองแทน components/calendar/{MonthGrid,WeekStrip}: ของกลางไม่มีวันของเดือนข้างเคียง ไม่มีคำอ่านจำนวนงานให้โปรแกรมอ่านจอ และจุดใช้สีระบบของเลขา
//   ขนาดตาม kb.css (.cal): ช่อง 44 · ตัวเลข 15 · หัววัน 13 · จุด 5
import type { ReactElement, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Icon, Loading } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { wdShortOf } from "@/src/lib/cal-date";
import { shadow, useTheme } from "@/src/theme/index";
import { kbLoadFail } from "./api";
import type { useListCol } from "./CardPanel";
import { dayTitle, type Cell } from "./calView";
import { lateColors } from "./colors";
import { Chip, List, Sec } from "./HomeBody";
import { ListRows } from "./ListRows";
import { useKbT } from "./strings";
import { KbLoadError, KbTabs, PlainIconBtn } from "./ui";
import type { AllCalCtl, BoardCalCtl } from "./usePlan";

/** ‹ ชื่อช่วง › — แตะชื่อ = กลับวันนี้ */
export function SpanNav({ screen, title, prev, next, onShift, onToday }: { screen: string; title: string; prev: string; next: string; onShift: (by: 1 | -1) => void; onToday: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={styles.nav}>
      <PlainIconBtn testID={`kanban.${screen}.prev`} icon="chevron-left" label={prev} onPress={() => onShift(-1)} />
      <Pressable testID={`kanban.${screen}.today`} onPress={onToday} accessibilityRole="button" accessibilityLabel={t("calBackToday", { x: title })} style={styles.navMid}>
        <Text accessibilityLiveRegion="polite" style={[styles.navT, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
      </Pressable>
      <PlainIconBtn testID={`kanban.${screen}.next`} icon="chevron-right" label={next} onPress={() => onShift(1)} />
    </View>
  );
}

function Grid({ cells, onPick }: { cells: Cell[]; onPick: (day: string) => void }) {
  const { c } = useTheme();
  const lang = useLang();
  const red = lateColors(c).fg;
  return (
    <View testID="kanban.calendar.grid" style={[styles.grid, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
      {Array.from({ length: 7 }, (_, i) => (
        <View key={i} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.head}>
          <Text style={[styles.headT, { color: c.textDim }]}>{wdShortOf(i, lang)}</Text>
        </View>
      ))}
      {cells.map((x) => {
        const fg = x.on ? c.onAccent : c.text;
        const dot = x.dot === "none" ? null : x.dot === "late" && !x.on ? red : fg;
        return (
          // เลือกวัน (ไม่เรียก op)
          <Pressable key={x.day} testID={`kanban.calendar.day.${x.day}`} onPress={() => onPick(x.day)} accessibilityRole="button" accessibilityState={{ selected: x.on }} accessibilityLabel={x.label} style={styles.cellHit}>
            <View style={[styles.cell, x.on ? { backgroundColor: c.accent } : x.today ? [styles.now, { borderColor: c.divider }] : null, x.off && !x.on && styles.off]}>
              <Text style={[styles.num, { color: x.on ? fg : x.off ? c.textDim : c.text }, (x.on || x.today) && styles.strong]}>{x.num}</Text>
              {dot ? <View testID={`kanban.calendar.dot.${x.dot}.${x.day}`} style={[styles.dot, x.dot === "other" ? { borderWidth: 1, borderColor: dot } : { backgroundColor: dot }]} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** กล่องเดียวหนึ่งแถว (ยังไม่กำหนดวัน) */
export function LinkRow({ testID, title, sub, chip, onPress }: { testID: string; title: string; sub?: string; chip: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.gap}>
      <List>
        <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={[title, chip, sub].filter(Boolean).join(" ")} style={styles.row}>
          <View style={styles.mid}>
            <Text style={[styles.t, { color: c.text }]}>{title}</Text>
            {sub ? <Text style={[styles.s, { color: c.textDim }]}>{sub}</Text> : null}
          </View>
          <Chip text={chip} />
          <Chevron />
        </Pressable>
      </List>
    </View>
  );
}
const Chevron = () => {
  const { c } = useTheme();
  return <Icon name="chevron-right" size={18} color={c.textDim} />;
};

/** งานจากระบบอื่นของวันที่เลือก — อ่านอย่างเดียว แตะไม่ได้ มีป้ายบอกที่มา */
function Others({ rows }: { rows: BoardCalCtl["others"] }) {
  const { c } = useTheme();
  const t = useKbT();
  if (!rows.length) return null;
  return (
    <View testID="kanban.calendar.others">
      <Sec title={t("calOther")} n={rows.length} />
      <List>
        {rows.map((x, i) => (
          <View key={x.id} testID={`kanban.calendar.other.${x.id}`} accessible accessibilityLabel={[x.kind, x.title, x.time].filter(Boolean).join(" ")} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
            <View style={styles.mid}>
              <Text style={[styles.t, { color: c.text }]} numberOfLines={2}>
                {x.title}
              </Text>
              {x.time ? <Text style={[styles.s, { color: c.textDim }]}>{x.time}</Text> : null}
            </View>
            <Chip line text={x.kind} />
          </View>
        ))}
      </List>
      <Text style={[styles.s, styles.note, { color: c.textDim }]}>{t("calOtherNote")}</Text>
    </View>
  );
}

/** `under` = ใต้รายการของวัน (แถวยังไม่กำหนดวัน) · `chips` = ตัวกรองที่ใช้อยู่ */
export function CalPane({ ctl, col, openId, chips, under, bottom, onPress }: { ctl: BoardCalCtl | AllCalCtl; col: ReturnType<typeof useListCol>; openId: string | null; chips?: ReactNode; under?: ReactElement | null; bottom: number; onPress: (id: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const { nav, data } = ctl;
  const month = nav.mode === "month";
  const others = "others" in ctl ? ctl.others : [];
  const tail = (
    <>
      <Others rows={others} />
      {under}
    </>
  );
  return (
    <>
      <Animated.View style={col}>
        <View style={styles.tabs}>
          <KbTabs
            testID="kanban.calendar.mode"
            value={nav.mode}
            onChange={ctl.setMode}
            tabs={[
              { key: "month", label: t("calMonth") },
              { key: "week", label: t("calWeek") },
            ]}
          />
        </View>
        {chips}
        <View style={styles.pad}>
          <SpanNav screen="calendar" title={ctl.title} prev={t(month ? "prevMonth" : "weekPrev")} next={t(month ? "nextMonth" : "weekNext")} onShift={ctl.shift} onToday={ctl.goToday} />
        </View>
      </Animated.View>
      <ListRows
        screen="calendar"
        lines={ctl.lines}
        col={col}
        openId={openId}
        picked={null}
        bottom={bottom}
        refreshing={ctl.refreshing}
        onRefresh={() => void ctl.refresh()}
        onPress={onPress}
        header={<Grid cells={ctl.cells} onPick={ctl.pick} />}
        footer={tail}
        empty={
          !data ? (
            <View style={styles.state}>{ctl.state.error !== null ? <KbLoadError testID="kanban.calendar.load-error" fail={kbLoadFail(ctl.state.error)} onRetry={ctl.retry} /> : <Loading testID="kanban.calendar.loading" />}</View>
          ) : (
            <View>
              <Sec title={dayTitle(nav.day, lang)} n={t("calNoTasks")} />
              <List>
                <Text testID="kanban.calendar.day-empty" style={[styles.none, { color: c.textDim }]}>
                  {t(nav.day === ctl.today ? "calDayEmpty" : "calDayEmptyAt")}
                </Text>
              </List>
              {tail}
            </View>
          )
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  tabs: { marginTop: -8 }, // แบบ: ห่างหัวจอ 6 (KbTabs เว้น 14)
  pad: { paddingHorizontal: 20 },
  nav: { flexDirection: "row", alignItems: "center", paddingTop: 10, paddingBottom: 8 },
  navMid: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  navT: { fontSize: 18, lineHeight: 25, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", rowGap: 2, borderRadius: 20, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 8 },
  head: { width: `${100 / 7}%`, height: 26, alignItems: "center", justifyContent: "center" },
  headT: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  cellHit: { width: `${100 / 7}%`, height: 44 },
  cell: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 14, gap: 2 },
  now: { borderWidth: 1.5 },
  off: { opacity: 0.55 },
  num: { fontSize: 15, lineHeight: 21, fontWeight: "500" },
  strong: { fontWeight: "700" },
  dot: { width: 5, height: 5, borderRadius: 3 },
  gap: { paddingTop: 12 },
  row: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, paddingLeft: 16, paddingRight: 14 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  s: { fontSize: 14, lineHeight: 19.6 },
  note: { textAlign: "center", paddingTop: 10 },
  none: { fontSize: 16, lineHeight: 23, paddingHorizontal: 16, paddingVertical: 18 },
  state: { minHeight: 320 },
});
