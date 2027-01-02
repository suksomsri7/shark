// แถว "เตือนก่อน" "วันเริ่ม" และ "ทำซ้ำ" ในแผ่นกำหนดส่งของการ์ด (DueSheet.png · K7g) — แตะแถว = กางตัวเลือกใต้แถว · ส่งพร้อมปุ่มบันทึกของแผ่น
//   คำอธิบายใต้ตัวเลือกบอกสิ่งที่เซิร์ฟเวอร์จะทำจริง (repeat.ts)
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addMonths, dateNum, dayOfMs, monthYear, shortDate, wdShortOf, ymOf } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import type { CardInfo } from "./cardStore";
import { MonthDays } from "./DayGrid";
import { DAY_CODE, dueMsOf, flipDay, KINDS, remindNote, remindOptions, remindText, repeatDraft, repeatLate, repeatNote, repeatText, type RepeatKind, type RepeatPick } from "./repeat";
import { useKbT, type KbKey } from "./strings";
import { rangeDraft } from "./timeView";
import { PlainIconBtn } from "./ui";

/** แถวของแผ่นที่กางได้ (.opt .lbl) · ไม่ส่ง onPress = ดูได้อย่างเดียว ไม่มีลูกศร */
export function FoldRow({ testID, label, value, open = false, onPress }: { testID: string; label: string; value: string; open?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  const all = { testID, accessibilityLabel: `${label} ${value}`, style: [styles.row, { borderTopColor: c.divider }] };
  const body = (
    <>
      <Text style={[styles.lbl, { color: c.textDim }]}>{label}</Text>
      <Text style={[styles.val, { color: c.text }]}>{value}</Text>
      {onPress ? <Icon name={open ? "chevron-up" : "chevron-right"} size={18} color={c.textDim} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View {...all} accessible>
        {body}
      </View>
    );
  }
  return (
    <Pressable {...all} onPress={onPress} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      {body}
    </Pressable>
  );
}
/** ป้ายเลือก (.cols span) เป้าแตะ 45 */
export function PickChip({ testID, label, on, onPress }: { testID: string; label: string; on: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={label} style={styles.chipHit}>
      <View style={[styles.chip, { backgroundColor: on ? c.accent : c.chip.bg }]}>
        <Text style={[styles.chipT, { color: on ? c.onAccent : c.textDim }]}>{label}</Text>
      </View>
    </Pressable>
  );
}
export function PickChips({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {children}
    </View>
  );
}
function Why({ testID, text }: { testID: string; text: string | null }) {
  const { c } = useTheme();
  return text ? (
    <Text testID={testID} style={[styles.why, { color: c.textDim }]}>
      {text}
    </Text>
  ) : null;
}

const KIND: Record<Exclude<RepeatKind, "monthly">, KbKey> = { none: "repeatNone", daily: "repeatDaily", weekly: "repeatWeek", biweekly: "repeatTwoWeeks" };
export type PlanOpen = "remind" | "start" | "repeat";
/** ที่แตะแล้วในแผ่น · `remind` ไม่มี = ไม่ได้แตะ */
export type PlanPick = { remind?: number | null; /** วันเริ่ม (วันไทย) · null = เอาออก */ start?: string | null; repeat: RepeatPick | null };
/** วันเริ่มเทียบกำหนดส่งที่เลือกอยู่ — ตรรกะเดียวกับแผ่นของไทม์ไลน์ (timeView.ts) */
export const startOf = (card: CardInfo, pick: PlanPick, dueMs: number) => rangeDraft({ startAt: card.startAt ?? null, dueAt: new Date(dueMs).toISOString() }, pick.start === undefined ? {} : { start: pick.start });

export function PlanRows({ card, canRepeat, day, min, now, open, setOpen, onAt, pick, setPick }: { /** ตำแหน่งบนสุดของแถวที่กางได้ (แผ่นเลื่อนไปหาเมื่อกาง) */ onAt?: (o: PlanOpen, y: number) => void; card: CardInfo; canRepeat: boolean; day: string; min: number; now: number; open: PlanOpen | null; setOpen: (o: PlanOpen | null) => void; pick: PlanPick; setPick: (p: PlanPick) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const due = dueMsOf(day, min);
  const cur = card.remind ?? null;
  const remind = pick.remind === undefined ? cur : pick.remind;
  const rule = card.rule ?? null;
  const rep = repeatDraft(rule, pick.repeat, day);
  const fold = (o: PlanOpen) => () => setOpen(open === o ? null : o);
  const start = startOf(card, pick, due);
  const [ym, setYm] = useState(() => ymOf(start.start ?? day));
  const at = (o: PlanOpen) => (e: { nativeEvent: { layout: { y: number } } }) => onAt?.(o, e.nativeEvent.layout.y);
  const late = rep.rule !== null && remind !== null ? repeatLate(due, remind, card.reminded, lang) : null;
  const saved = card.dueAt ? Date.parse(card.dueAt) : null;
  const told = remindNote(due, remind, now, !!card.completedAt, lang, saved, { reminded: card.reminded, min: cur, born: !!card.bornFrom });
  /** เตือนกำหนดส่งนี้ไปแล้ว = บอกแม้ไม่กางแถว */
  const went = !!card.reminded && !card.completedAt && saved !== null && Math.floor(saved / 60_000) === Math.floor(due / 60_000);
  const kindText = (k: RepeatKind) => (k === "monthly" ? t("repeatMonthly", { d: dateNum(day) }) : t(KIND[k]));
  return (
    <>
      {card.remind !== undefined ? (
        <View onLayout={at("remind")}>
          <FoldRow testID="kanban.due.remind" label={t("remindRow")} value={remindText(remind, lang)} open={open === "remind"} onPress={fold("remind")} />
          {open === "remind" ? (
            <PickChips label={t("remindRow")}>
              {remindOptions(cur).map((x) => (
                <PickChip key={String(x)} testID={`kanban.due.remind.${x ?? "none"}`} label={remindText(x, lang)} on={x === remind} onPress={() => setPick({ ...pick, remind: x })} />
              ))}
            </PickChips>
          ) : null}
          {open === "remind" || went ? <Why testID="kanban.due.remind-note" text={told} /> : null}
        </View>
      ) : null}
      {card.startAt !== undefined ? (
        <View onLayout={at("start")}>
          <FoldRow testID="kanban.due.start" label={t("startDay")} value={start.start ? shortDate(start.start, lang) : t("startNone")} open={open === "start"} onPress={fold("start")} />
          {open === "start" ? (
            <View style={styles.cal}>
              <View style={styles.month}>
                <PlainIconBtn testID="kanban.due.start.prev" icon="chevron-left" label={t("prevMonth")} onPress={() => setYm(addMonths(ym, -1))} />
                <Text style={[styles.monthT, { color: c.text }]}>{monthYear(ym, lang)}</Text>
                <PlainIconBtn testID="kanban.due.start.next" icon="chevron-right" label={t("nextMonth")} onPress={() => setYm(addMonths(ym, 1))} />
              </View>
              <MonthDays testID="kanban.due.start.day" ym={ym} selected={start.start ?? ""} today={dayOfMs(now)} onPick={(d) => setPick({ ...pick, start: d })} />
              {start.start ? (
                <Pressable testID="kanban.due.start.clear" onPress={() => setPick({ ...pick, start: null })} accessibilityRole="button" style={styles.clear}>
                  <Text style={[styles.link, { color: c.text }]}>{t("startClear")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {card.rule !== undefined ? (
        <View testID="kanban.due.repeat-box" onLayout={at("repeat")}>
          <FoldRow testID="kanban.due.repeat" label={t("repeatRow")} value={repeatText(rep.rule, lang)} open={open === "repeat"} onPress={canRepeat ? fold("repeat") : undefined} />
          {canRepeat && open === "repeat" ? (
            <>
              <PickChips label={t("repeatRow")}>
                {rep.kind === "kept" ? <PickChip testID="kanban.due.repeat.kept" label={repeatText(rule, lang)} on onPress={() => {}} /> : null}
                {KINDS.map((k) => (
                  <PickChip key={k} testID={`kanban.due.repeat.${k}`} label={kindText(k)} on={k === rep.kind} onPress={() => setPick({ ...pick, repeat: { kind: k } })} />
                ))}
              </PickChips>
              {rep.kind === "weekly" || rep.kind === "biweekly" ? (
                <View testID="kanban.due.repeat.days" accessibilityLabel={t("repeatPickDays")} style={styles.week}>
                  {DAY_CODE.map((d, i) => {
                    const on = rep.days.includes(d);
                    return (
                      <Pressable key={d} testID={`kanban.due.repeat.day.${d}`} onPress={() => setPick({ ...pick, repeat: { kind: rep.kind as RepeatKind, days: flipDay(rep.days, d) } })} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={t(`rbDay${i}` as KbKey)} style={[styles.day, { backgroundColor: on ? c.accent : c.chip.bg }]}>
                        <Text style={[styles.chipT, { color: on ? c.onAccent : c.text }]}>{wdShortOf(i, lang)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          ) : null}
          <Why testID="kanban.due.repeat-note" text={[!canRepeat ? (card.bornFrom ? (card.bornFrom.title ? t("repeatBorn", { title: card.bornFrom.title }) : t("repeatBornHidden")) : card.mirror ? t("repeatMirror") : null) : open === "repeat" || rep.changed ? repeatNote(rep.rule, due, now, lang) : null, late].filter(Boolean).join("\n") || null} />
        </View>
      ) : null}
    </>
  );
}
/** ที่จะส่งเมื่อกดบันทึก · วันแรกของสัปดาห์ที่ไม่ได้แตะตามวันส่งที่เลือก */
/** กำหนดส่งที่จะไม่ถูกส่ง: วันเริ่มไม่ต้องเทียบกับวันไหน */
export const NO_DUE = Date.UTC(2900, 0, 1);
export function planOf(card: CardInfo, pick: PlanPick, day: string, dueMs?: number): { remind?: number | null; startAt?: string | null; rule?: string | null } {
  const start = dueMs === undefined || card.startAt === undefined ? null : startOf(card, pick, dueMs).startAt;
  const rep = repeatDraft(card.rule ?? null, pick.repeat, day);
  return { ...(pick.remind !== undefined && pick.remind !== (card.remind ?? null) ? { remind: pick.remind } : {}), ...(dueMs !== undefined && card.startAt !== undefined && start !== card.startAt ? { startAt: start } : {}), ...(rep.changed ? { rule: rep.rule } : {}) };
}

const styles = StyleSheet.create({
  row: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  val: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 2, paddingBottom: 8, marginTop: -3 },
  chipHit: { paddingVertical: 3 },
  chip: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  chipT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  week: { flexDirection: "row", gap: 2, paddingBottom: 10 }, // จอ 360 (แผ่นกว้าง 320): ช่องละ 44
  day: { flex: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  cal: { paddingBottom: 10, paddingHorizontal: 6 }, // MonthDays ยื่นออกข้างละ 6
  month: { flexDirection: "row", alignItems: "center", marginHorizontal: -6 },
  monthT: { flex: 1, textAlign: "center", fontSize: 16, lineHeight: 23, fontWeight: "600" },
  clear: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  link: { fontSize: 16, lineHeight: 23, fontWeight: "600", textDecorationLine: "underline" },
  why: { fontSize: 16, lineHeight: 23, paddingBottom: 12 },
});
