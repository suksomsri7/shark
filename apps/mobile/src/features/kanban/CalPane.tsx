// เนื้อของจอปฏิทิน (K7d · Calendar.png · CalendarDark.png) — ใช้สองจอ: ปฏิทินของบอร์ด · ปฏิทินงานรวม
//   ตารางวันอยู่ใน DayGrid.tsx
import type { ReactElement, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Icon, Loading } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { kbLoadFail } from "./api";
import type { useListCol } from "./CardPanel";
import { dayTitle } from "./calView";
import { CalGrid } from "./DayGrid";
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
        header={<CalGrid cells={ctl.cells} onPick={ctl.pick} />}
        footer={tail}
        empty={
          !data || data.partial ? (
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
  gap: { paddingTop: 12 },
  row: { minHeight: 62, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9, paddingLeft: 16, paddingRight: 14 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  s: { fontSize: 14, lineHeight: 19.6 },
  note: { textAlign: "center", paddingTop: 10 },
  none: { fontSize: 16, lineHeight: 23, paddingHorizontal: 16, paddingVertical: 18 },
  state: { minHeight: 320 },
});
