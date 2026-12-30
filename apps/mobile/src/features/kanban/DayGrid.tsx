// ตารางวันของบอร์ดงาน: ตารางใหญ่ของจอปฏิทิน (`CalGrid`) · ตารางเดือนย่อในแผ่นกำหนดส่ง/ช่วงวัน (`MonthDays`)
//   ทำเองแทน components/calendar/{MonthGrid,WeekStrip}: ของกลางตกแถวบนบางความกว้างจอ (ดู weeks.ts) · ไม่มีวันของเดือนข้างเคียง · จุดใช้สีระบบของเลขา ไม่มีคำอ่านจำนวนงาน
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { dateNum, monthCells, wdShortOf } from "@/src/lib/cal-date";
import { shadow, useTheme } from "@/src/theme/index";
import type { Cell } from "./calView";
import { lateColors } from "./colors";
import { DAY, WEEK, weekRows } from "./weeks";

const SEVEN = [0, 1, 2, 3, 4, 5, 6];

/** ขนาดตาม kb.css (.cal): ช่อง 44 · ตัวเลข 15 · หัววัน 13 · จุด 5 */
export function CalGrid({ cells, onPick }: { cells: Cell[]; onPick: (day: string) => void }) {
  const { c } = useTheme();
  const lang = useLang();
  const red = lateColors(c).fg;
  return (
    <View testID="kanban.calendar.grid" style={[styles.grid, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={WEEK}>
        {SEVEN.map((i) => (
          <View key={i} style={[DAY, styles.head]}>
            <Text style={[styles.headT, { color: c.textDim }]}>{wdShortOf(i, lang)}</Text>
          </View>
        ))}
      </View>
      {weekRows(cells).map((row) => (
        <View key={row[0]!.day} style={WEEK}>
          {row.map((x, i) => {
            if (!x) return <View key={i} style={DAY} />;
            const fg = x.on ? c.onAccent : c.text;
            const dot = x.dot === "none" ? null : x.dot === "late" && !x.on ? red : fg;
            return (
              // เลือกวัน (ไม่เรียก op)
              <Pressable key={x.day} testID={`kanban.calendar.day.${x.day}`} onPress={() => onPick(x.day)} accessibilityRole="button" accessibilityState={{ selected: x.on }} accessibilityLabel={x.label} style={[DAY, styles.hit]}>
                <View style={[styles.cell, x.on ? { backgroundColor: c.accent } : x.today ? [styles.now, { borderColor: c.divider }] : null, x.off && !x.on && styles.off]}>
                  <Text style={[styles.num, { color: x.on ? fg : x.off ? c.textDim : c.text }, (x.on || x.today) && styles.strong]}>{x.num}</Text>
                  {dot ? <View testID={`kanban.calendar.dot.${x.dot}.${x.day}`} style={[styles.dot, x.dot === "other" ? { borderWidth: 1, borderColor: dot } : { backgroundColor: dot }]} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** หน้าตา ขนาด testID (`<testID>-<YYYY-MM-DD>`) และการแตะเหมือน MonthGrid ของกลางตอนไม่มีจุด · ยื่นออกข้างละ 6 · hitSlop คลุมขอบ 1 ของช่อง (จอ 360 = กว้าง 45) */
export function MonthDays({ ym, selected, today, onPick, testID }: { ym: string; selected: string; today: string; onPick: (day: string) => void; testID: string }) {
  const { c } = useTheme();
  const lang = useLang();
  return (
    <View testID={testID} style={styles.mini}>
      <View style={WEEK}>
        {SEVEN.map((i) => (
          <View key={i} style={[DAY, styles.miniH]}>
            <Text style={[styles.miniHT, { color: c.textFaint }]}>{wdShortOf(i, lang)}</Text>
          </View>
        ))}
      </View>
      {weekRows(monthCells(ym)).map((row, r) => (
        <View key={r} style={WEEK}>
          {row.map((d, i) => {
            if (!d) return <View key={i} style={DAY} />;
            const on = d === selected;
            return (
              <View key={d} style={DAY}>
                <Pressable testID={`${testID}-${d}`} hitSlop={1} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onPick(d)} style={[styles.miniCell, on && { backgroundColor: c.accent }]}>
                  <Text style={[styles.miniNum, { color: on ? c.onAccent : c.text }, (on || d === today) && styles.strong]}>{dateNum(d)}</Text>
                </Pressable>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { rowGap: 2, borderRadius: 20, paddingTop: 10, paddingBottom: 8, paddingHorizontal: 6 }, // 6 (แบบ 8) = ช่องกว้างครบ 44 ที่จอ 360
  head: { height: 26, alignItems: "center", justifyContent: "center" },
  headT: { fontSize: 13, lineHeight: 18, fontWeight: "600" },
  hit: { height: 44 },
  cell: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 14, gap: 2 },
  now: { borderWidth: 1.5 },
  off: { opacity: 0.55 },
  num: { fontSize: 15, lineHeight: 21, fontWeight: "500" },
  strong: { fontWeight: "700" },
  dot: { width: 5, height: 5, borderRadius: 3 },
  mini: { marginTop: 10, marginHorizontal: -6 },
  miniH: { alignItems: "center", paddingVertical: 4 },
  miniHT: { fontSize: 11 },
  miniCell: { height: 44, margin: 1, alignItems: "center", paddingTop: 6, borderRadius: 12 },
  miniNum: { fontSize: 14 },
});
