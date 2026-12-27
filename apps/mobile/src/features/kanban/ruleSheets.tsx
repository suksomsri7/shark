// แผ่นเลือกของตัวสร้างกฎ (K7c · แบบ PickPeople / PickLabels) — เลือกข้อเดียว = ใส่แล้วปิด · เลือกหลายข้อ (คน · วัน) = กด "เสร็จ"
import { useEffect, useState } from "react";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kbLoadFail } from "./api";
import { Avatar } from "./CardBody";
import { Choice, FindName, H2, SheetWait } from "./cardSheets";
import { dotColor } from "./colors";
import type { ListKey, Target } from "./ruleForm";
import type { Item } from "./ruleFormStore";
import type { KbKey } from "./strings";
import { CtaButton, KbSheet, useSheetPad } from "./ui";
import type { RuleFormCtl } from "./useRuleForm";

type Row = { id: string; title: string; on: boolean; /** จุดสีป้าย */ color?: string; /** วงอักษรหน้าชื่อคน */ face?: boolean; /** เปิดแผ่นถัดไปแทนการปิด */ keep?: boolean; pick: () => void };
export type Sheet =
  | { kind: "list"; id: string; title: string; /** รายการที่ต้องโหลดก่อน */ list?: ListKey; first?: { title: string; on: boolean; pick: () => void }; none?: string; note?: (items: Item[]) => string | undefined; rows: (items: Item[]) => Row[] }
  | { kind: "who"; to: Target; groups: ("admins" | "assignees" | "creator")[]; pick: (to: Target) => void }
  | { kind: "days"; days: number[] | null; pick: (days: number[] | null) => void }
  | { kind: "hour"; hour: number; pick: (hour: number) => void };

export function RuleSheets({ f, sheet, onClose }: { f: RuleFormCtl; sheet: Sheet | null; onClose: () => void }) {
  return (
    <KbSheet visible={!!sheet} onClose={onClose} testID="kanban.rule.sheet">
      {sheet?.kind === "list" ? <ListPick f={f} s={sheet} onClose={onClose} /> : sheet?.kind === "who" ? <WhoPick f={f} s={sheet} onClose={onClose} /> : sheet?.kind === "days" ? <DaysPick f={f} s={sheet} onClose={onClose} /> : sheet?.kind === "hour" ? <HourPick f={f} s={sheet} onClose={onClose} /> : null}
    </KbSheet>
  );
}

/** สถานะโหลดของรายการ (แผ่นเปิดแล้วจึงโหลด) */
function useList(f: RuleFormCtl, key: ListKey | undefined) {
  const { store } = f;
  useEffect(() => {
    if (key) void store.need(key, true);
  }, [store, key]);
  const slot = key ? store.slot(key) : null;
  return { items: slot ? slot.items : [], state: !slot || slot.items ? ("ok" as const) : slot.error !== null ? { bad: kbLoadFail(slot.error).text } : ("loading" as const), again: () => key && void store.need(key, true) };
}

const hit = (name: string, q: string) => name.toLowerCase().includes(q.trim().toLowerCase());

type Of<K extends Sheet["kind"]> = { f: RuleFormCtl; s: Extract<Sheet, { kind: K }>; onClose: () => void };
function ListPick({ f, s, onClose }: Of<"list">) {
  const { c } = useTheme();
  const { items, state, again } = useList(f, s.list);
  const pad = useSheetPad();
  const [q, setQ] = useState("");
  const who = s.list === "people";
  const rows = (items ? s.rows(items) : []).filter((x) => !who || hit(x.title, q));
  const note = items ? s.note?.(items) : undefined;
  const tap = (pick: () => void, keep = false) => () => {
    if (!keep) onClose();
    pick();
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{s.title}</H2>
      {who && state === "ok" ? <FindName testID="kanban.rule.pick.find" value={q} onChange={setQ} /> : null}
      {state !== "ok" ? (
        <SheetWait id="rule-pick" state={state} again={again} />
      ) : (
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {s.first && !q.trim() ? <Choice testID={`kanban.rule.pick.${s.id}.first`} first on={s.first.on} lead={null} title={s.first.title} onPress={tap(s.first.pick)} /> : null}
          {rows.map((x, i) => (
            <Choice key={x.id} testID={`kanban.rule.pick.${s.id}.${x.id}`} first={i === 0 && !s.first} on={x.on} lead={x.face ? <Avatar name={x.title} /> : x.color ? <View style={[styles.dot, { backgroundColor: dotColor(c, x.color) }]} /> : null} title={x.title} onPress={tap(x.pick, x.keep)} />
          ))}
          {rows.length ? null : (
            <Text testID="kanban.rule.pick.none" style={[styles.note, { color: c.text }]}>
              {who && q.trim() ? f.t("noPeople") : (s.none ?? f.t("rbNoItems"))}
            </Text>
          )}
          {note ? <Text style={[styles.note, { color: c.textDim }]}>{note}</Text> : null}
        </ScrollView>
      )}
    </KeyboardFrame>
  );
}

function WhoPick({ f, s, onClose }: Of<"who">) {
  const { c } = useTheme();
  const { t } = f;
  const { items, state, again } = useList(f, "people");
  const pad = useSheetPad();
  const [q, setQ] = useState("");
  const [names, setNames] = useState<string[]>(Array.isArray(s.to) ? s.to : []);
  const flip = (id: string) => setNames((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  // คนที่เลือกไว้แล้วแต่ไม่อยู่ในรายการ ต้องเห็นและเอาออกได้
  const lost = names.filter((id) => items && !items.some((x) => x.id === id)).map((id) => ({ id, name: t("rbGoneWho") }));
  const shown = [...lost, ...(items ?? [])].filter((p) => hit(p.name, q));
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("rbNotifyWho")}</H2>
      {state === "ok" ? <FindName testID="kanban.rule.pick.find" value={q} onChange={setQ} /> : null}
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {/* กำลังค้นชื่อ = เห็นเฉพาะคนที่ตรง */}
        {q.trim() ? null : (
          <>
            {s.groups.map((g, i) => (
              <Choice key={g} testID={`kanban.rule.pick.who.${g}`} first={i === 0} on={!names.length && s.to === g} lead={null} title={t(`rbTo_${g}`)} onPress={() => (onClose(), s.pick(g))} />
            ))}
            <Text accessibilityRole="header" style={[styles.sec, { color: c.textDim }]}>
              {t("rbPickNames")}
            </Text>
          </>
        )}
        {state !== "ok" ? (
          <SheetWait id="rule-pick" state={state} again={again} />
        ) : (
          shown.map((p, i) => <Choice key={p.id} testID={`kanban.rule.pick.who.${p.id}`} first={i === 0} on={names.includes(p.id)} lead={<Avatar name={p.name} />} title={p.name} onPress={() => flip(p.id)} />)
        )}
        {state === "ok" && !shown.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("noPeople")}</Text> : null}
      </ScrollView>
      {names.length ? (
        <View style={styles.cta}>
          <CtaButton flat testID="kanban.rule.pick.done" label={t("doneBtn")} onPress={() => (onClose(), s.pick(names))} />
        </View>
      ) : null}
    </KeyboardFrame>
  );
}

function DaysPick({ f, s, onClose }: Of<"days">) {
  const { t } = f;
  const [days, setDays] = useState<number[]>(s.days ?? []);
  const flip = (i: number) => setDays((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i]));
  return (
    <>
      <H2>{t("rbWeekdays")}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        <Choice testID="kanban.rule.pick.day.all" first on={!days.length || days.length === 7} lead={null} title={t("rbEveryDay")} onPress={() => setDays([])} />
        {[1, 2, 3, 4, 5, 6, 0].map((i) => (
          <Choice key={i} testID={`kanban.rule.pick.day.${i}`} first={false} on={days.includes(i)} lead={null} title={t(`rbDay${i}` as KbKey)} onPress={() => flip(i)} />
        ))}
      </ScrollView>
      <View style={styles.cta}>
        <CtaButton flat testID="kanban.rule.pick.done" label={t("doneBtn")} onPress={() => (onClose(), s.pick(days.length ? days : null))} />
      </View>
    </>
  );
}

/** ระบบเดินกฎตามเวลาเป็นรายชั่วโมง (sweepScheduledRules ดูแค่ชั่วโมง) จึงเลือกได้เป็นชั่วโมง */
function HourPick({ f, s, onClose }: Of<"hour">) {
  const { c } = useTheme();
  return (
    <>
      <H2>{f.t("rbTime")}</H2>
      <View style={styles.grid}>
        {Array.from({ length: 24 }, (_, h) => {
          const on = h === s.hour;
          const text = `${String(h).padStart(2, "0")}:00`;
          return (
            <Pressable key={h} testID={`kanban.rule.pick.hour.${h}`} onPress={() => (onClose(), s.pick(h))} accessibilityRole="button" accessibilityLabel={text} accessibilityState={{ selected: on }} style={[styles.cell, { backgroundColor: on ? c.accent : c.chip.bg }]}>
              <Text style={[styles.cellT, { color: on ? c.onAccent : c.text }]}>{text}</Text>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  note: { fontSize: 16, lineHeight: 23, paddingVertical: 12 },
  sec: { fontSize: 16, lineHeight: 22, fontWeight: "600", paddingTop: 16, paddingBottom: 4 },
  cta: { marginTop: 14 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingBottom: 6 },
  cell: { width: "22%", flexGrow: 1, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cellT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
});
