// เลือกวัน (ปฏิทินเดือนของแอป — แอปไม่มีตัวเลือกวันของเครื่อง) + ช่องที่แสดงวัน (.field มีไอคอนปฏิทิน)
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { MonthGrid } from "@/src/components/calendar/MonthGrid";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addMonths, dayOfMs, monthYear, ymOf } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { dayText } from "./format";
import { useCrmT } from "./strings";
import { PlainIconBtn } from "./ui";

export function MonthPick({ day, testID, onPick }: { day: string | null; testID: string; onPick: (day: string) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const today = dayOfMs(Date.now());
  const [ym, setYm] = useState(ymOf(day ?? today));
  return (
    <View>
      <View style={styles.month}>
        <PlainIconBtn testID={`${testID}.prev`} icon="chevron-left" label={t("prevMonth")} onPress={() => setYm(addMonths(ym, -1))} />
        <Text style={[styles.monthT, { color: c.text }]}>{monthYear(ym, lang)}</Text>
        <PlainIconBtn testID={`${testID}.next`} icon="chevron-right" label={t("nextMonth")} onPress={() => setYm(addMonths(ym, 1))} />
      </View>
      <MonthGrid testID={testID} ym={ym} selected={day ?? ""} today={today} dots={{}} onPick={onPick} />
    </View>
  );
}

export function DayBox({ day, label, empty, testID, open = false, onPress }: { day: string | null; label: string; empty: string; testID: string; open?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const lang = useLang();
  const text = day ? dayText(day, Date.now(), lang, true) : empty;
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${text}`} style={[styles.box, { borderColor: open ? c.accent : c.divider }]}>
      <Text style={[styles.boxT, day ? styles.set : null, { color: day ? c.text : c.textDim }]}>{text}</Text>
      <Icon name="calendar" size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  month: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: 4 },
  monthT: { fontSize: 16, lineHeight: 23, fontWeight: "700" },
  box: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, flexDirection: "row", alignItems: "center", gap: 10 },
  boxT: { flex: 1, fontSize: 17, lineHeight: 24 },
  set: { fontWeight: "600" },
});
