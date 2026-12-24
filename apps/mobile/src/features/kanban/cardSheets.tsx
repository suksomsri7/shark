// แผ่นล่างของจอการ์ด (วางนอก AiryScreen): ย้าย · เมนู · ผู้รับผิดชอบ (PickPeople.png) · กำหนดส่ง (DueSheet.png) · ป้าย (PickLabels.png) · รายละเอียด
//   เลือกแล้วกด เสร็จ/บันทึก จึงส่ง · ปิดแผ่นเฉย ๆ = ไม่เปลี่ยนอะไร · ผลขึ้นจอทันที ผิดพลาดบอกบนแถบของจอการ์ด
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon, Loading } from "@/src/components/airy";
import { MonthGrid } from "@/src/components/calendar/MonthGrid";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addDays, addMonths, dayOfIso, dayOfMs, hhmm, isoAt, minuteText, monthYear, shortDate, ymOf } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { kbLoadFail } from "./api";
import { Avatar } from "./CardBody";
import type { CardData, Person } from "./cardStore";
import { dotColor } from "./colors";
import { MoveSheet } from "./sheets";
import { useKbT, type KbKey } from "./strings";
import { CtaButton, KbSheet, PlainIconBtn, useSheetPad } from "./ui";
import type { CardCtl } from "./useCard";

export function CardSheets({ ctl }: { ctl: CardCtl }) {
  const { data, sheet, store } = ctl;
  const close = () => ctl.openSheet(null);
  if (!data) return null;
  const { card, can } = data;
  return (
    <>
      <MoveSheet
        open={sheet === "move" && can.move}
        title={card.title}
        columnId={card.columnId}
        columns={data.columns}
        onClose={close}
        onPick={(to) => {
          store?.move(to);
          close();
        }}
      />
      <MenuSheet
        open={sheet === "menu" && can.archive}
        onClose={close}
        onArchive={() => {
          store?.archive();
          close();
        }}
      />
      <KbSheet visible={sheet === "people" && can.edit} onClose={close} testID="kanban.people.sheet">
        <PeoplePick ctl={ctl} data={data} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "due" && can.edit} onClose={close} testID="kanban.due.sheet">
        <DuePick cur={data.card.dueAt} onSave={(iso) => store?.setDue(iso)} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "labels" && can.label} onClose={close} testID="kanban.labels.sheet">
        <LabelPick ctl={ctl} data={data} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "detail" && can.edit} onClose={close} testID="kanban.detail.sheet">
        <DetailEdit ctl={ctl} data={data} onClose={close} />
      </KbSheet>
    </>
  );
}

export function H2({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
      {children}
    </Text>
  );
}

/** แบบ CardMenu.png — เฉพาะแถวที่มีจอแล้ว · TODO(K5c): แนบไฟล์ · ติดตาม · ทำสำเนา · วันเริ่ม/ทำซ้ำ/เชื่อมข้อมูล */
function MenuSheet({ open, onArchive, onClose }: { open: boolean; onArchive: () => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <KbSheet visible={open} onClose={onClose} testID="kanban.menu.sheet">
      <H2>{t("cardMenuTitle")}</H2>
      {/* op: cards.archive */}
      <Pressable testID="kanban.menu.archive" onPress={onArchive} accessibilityRole="button" style={styles.opt}>
        <Text style={[styles.optT, { color: c.text }]}>{t("archive")}</Text>
      </Pressable>
    </KbSheet>
  );
}

/** แถวเลือกได้หลายข้อ (.opt + .tick) */
export function Choice({ testID, on, first, lead, title, sub, onPress }: { testID: string; on: boolean; first: boolean; lead: ReactNode; title: string; sub?: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={sub ? `${title} ${sub}` : title} style={[styles.opt, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      {lead}
      <View style={styles.optT}>
        <Text style={[styles.optText, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? <Text style={[styles.sub, { color: c.textDim }]}>{sub}</Text> : null}
      </View>
      {on ? (
        <View style={[styles.tick, { backgroundColor: c.accent }]}>
          <Icon name="check" size={16} color={c.onAccent} />
        </View>
      ) : null}
    </Pressable>
  );
}

export type Picked = Person & { role?: string };
export const ROLES: Record<string, KbKey> = { OWNER: "roleOWNER", MANAGER: "roleMANAGER", STAFF: "roleSTAFF" };

function PeoplePick({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [on, setOn] = useState<Person[]>(data.card.people);
  const [q, setQ] = useState("");
  // คนที่รับผิดชอบอยู่และตัวเราเองเลือกได้เสมอ ไม่ต้องรอโหลด
  const [list, setList] = useState<Picked[]>(() => merge(data.card.people, ctl.me ? [ctl.me] : []));
  const [state, setState] = useState<"loading" | "ok" | string>("loading");
  const load = () => {
    setState("loading");
    ctl.assignable().then(
      (more) => {
        setList((l) => merge(l, more));
        setState("ok");
      },
      (e) => setState(kbLoadFail(e).text),
    );
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- โหลดครั้งเดียวต่อการเปิดแผ่น
  useEffect(load, []);
  const find = q.trim().toLowerCase();
  const shown = list.filter((p) => p.name.toLowerCase().includes(find));
  const toggle = (p: Person) => setOn((l) => (l.some((x) => x.userId === p.userId) ? l.filter((x) => x.userId !== p.userId) : [...l, { userId: p.userId, name: p.name }]));
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("people")}</H2>
      <View style={[styles.find, { borderColor: c.divider }]}>
        <Icon name="search" size={18} color={c.text} />
        <TextInput testID="kanban.people.find" accessibilityLabel={t("findName")} value={q} onChangeText={setQ} placeholder={t("findName")} placeholderTextColor={c.textDim} autoCorrect={false} style={[styles.findIn, { color: c.text }]} />
      </View>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {shown.map((p, i) => (
          <Choice key={p.userId} testID={`kanban.people.pick.${p.userId}`} first={i === 0} on={on.some((x) => x.userId === p.userId)} lead={<Avatar name={p.name} />} title={p.name} sub={p.role && ROLES[p.role] ? t(ROLES[p.role]!) : undefined} onPress={() => toggle(p)} />
        ))}
        {state === "loading" ? <Loading testID="kanban.people.loading" /> : null}
        {state === "ok" && !shown.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("noPeople")}</Text> : null}
        {state !== "loading" && state !== "ok" ? (
          <Pressable testID="kanban.people.retry" onPress={load} accessibilityRole="button" style={styles.opt}>
            <Text style={[styles.optT, styles.sub, { color: c.textDim }]}>{state}</Text>
            <Text style={[styles.link, { color: c.text }]}>{t("retry")}</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {/* op: cards.assignees.set */}
      <View style={styles.cta}>
        <CtaButton
          flat
          testID="kanban.people.save"
          label={t("doneBtn")}
          onPress={() => {
            ctl.store?.setPeople(on);
            onClose();
          }}
        />
      </View>
    </KeyboardFrame>
  );
}
export function merge(a: Picked[], b: Picked[]): Picked[] {
  const m = new Map(a.map((p) => [p.userId, p]));
  for (const p of b) m.set(p.userId, { ...m.get(p.userId), ...p });
  return [...m.values()];
}

function LabelPick({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [on, setOn] = useState<string[]>(data.card.labels);
  return (
    <>
      <H2>{t("labelRow")}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {ctl.labels.map((l, i) => (
          <Choice
            key={l.id}
            testID={`kanban.labels.pick.${l.id}`}
            first={i === 0}
            on={on.includes(l.name)}
            lead={<View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} />}
            title={l.name}
            onPress={() => setOn((s) => (s.includes(l.name) ? s.filter((x) => x !== l.name) : [...s, l.name]))}
          />
        ))}
      </ScrollView>
      {/* op: cards.labels.set */}
      <View style={styles.cta}>
        <CtaButton
          flat
          testID="kanban.labels.save"
          label={t("doneBtn")}
          onPress={() => {
            ctl.store?.setLabels(ctl.labels.filter((l) => on.includes(l.name)));
            onClose();
          }}
        />
      </View>
    </>
  );
}

const DEFAULT_MIN = 18 * 60;
const minuteOf = (iso: string) => {
  const [h, m] = hhmm(iso).split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** เฉพาะกำหนดส่ง (เตือน/วันเริ่ม/ทำซ้ำ = ใบถัดไป) · แอปไม่มีตัวเลือกวันเวลาของเครื่อง ⇒ ปฏิทินเดือนของแอป + แตะชั่วโมง/นาที */
export function DuePick({ cur, onSave, onClose }: { cur: string | null; onSave: (dueAt: string | null) => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const now = dayOfMs(Date.now());
  const [day, setDay] = useState(cur ? dayOfIso(cur) : now);
  const [min, setMin] = useState(cur ? minuteOf(cur) : DEFAULT_MIN);
  const [open, setOpen] = useState<"day" | "time" | null>(null);
  const [ym, setYm] = useState(ymOf(day));
  const quick = [
    { key: "today" as const, day: now },
    { key: "tomorrow" as const, day: addDays(now, 1) },
    { key: "nextWeek" as const, day: addDays(now, 7) },
  ];
  const isQuick = quick.some((x) => x.day === day);
  const chip = (id: string, label: string, on: boolean, press: () => void) => (
    <Pressable key={id} testID={`kanban.due.${id}`} onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} style={styles.chipHit}>
      <View style={[styles.chip, { backgroundColor: on ? c.accent : c.chip.bg }]}>
        <Text style={[styles.chipT, { color: on ? c.onAccent : c.textDim }]}>{label}</Text>
      </View>
    </Pressable>
  );
  const cell = (id: string, label: string, on: boolean, press: () => void) => (
    <Pressable key={id} testID={`kanban.due.${id}`} onPress={press} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.cell, { backgroundColor: on ? c.accent : c.chip.bg }]}>
      <Text style={[styles.cellT, { color: on ? c.onAccent : c.text }]}>{label}</Text>
    </Pressable>
  );
  const hour = Math.floor(min / 60);
  return (
    <>
      <H2>{t("due")}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        <View style={styles.chips}>
          {quick.map((x) =>
            chip(x.key, t(x.key), x.day === day, () => {
              setDay(x.day);
              setYm(ymOf(x.day));
              setOpen(null);
            }),
          )}
          {chip("pick", isQuick ? t("pickDay") : shortDate(day, lang), !isQuick, () => setOpen(open === "day" ? null : "day"))}
        </View>
        {open === "day" ? (
          <View style={styles.cal}>
            <View style={styles.month}>
              <PlainIconBtn testID="kanban.due.prev" icon="chevron-left" label={t("prevMonth")} onPress={() => setYm(addMonths(ym, -1))} />
              <Text style={[styles.monthT, { color: c.text }]}>{monthYear(ym, lang)}</Text>
              <PlainIconBtn testID="kanban.due.next" icon="chevron-right" label={t("nextMonth")} onPress={() => setYm(addMonths(ym, 1))} />
            </View>
            <MonthGrid testID="kanban.due.day" ym={ym} selected={day} today={now} dots={{}} onPick={setDay} />
          </View>
        ) : null}
        <Pressable testID="kanban.due.time" onPress={() => setOpen(open === "time" ? null : "time")} accessibilityRole="button" accessibilityState={{ expanded: open === "time" }} accessibilityLabel={`${t("time")} ${minuteText(min)}`} style={[styles.opt, styles.timeRow, { borderTopColor: c.divider }]}>
          <Text style={[styles.lbl, { color: c.textDim }]}>{t("time")}</Text>
          <Text style={[styles.optT, styles.timeT, { color: c.text }]}>{minuteText(min)}</Text>
          <Icon name={open === "time" ? "chevron-up" : "chevron-right"} size={18} color={c.textDim} />
        </Pressable>
        {open === "time" ? (
          <>
            <Text style={[styles.sub, styles.gridH, { color: c.textDim }]}>{t("hour")}</Text>
            <View style={styles.grid}>{Array.from({ length: 24 }, (_, h) => cell(`hour.${h}`, String(h).padStart(2, "0"), h === hour, () => setMin(h * 60 + (min % 60 === 59 ? 0 : min % 60))))}</View>
            <Text style={[styles.sub, styles.gridH, { color: c.textDim }]}>{t("minute")}</Text>
            <View style={styles.grid}>{[0, 10, 15, 20, 30, 45].map((m) => cell(`minute.${m}`, String(m).padStart(2, "0"), m === min % 60, () => setMin(hour * 60 + m)))}</View>
          </>
        ) : null}
      </ScrollView>
      {/* op: cards.setDue */}
      <View style={styles.cta}>
        <CtaButton
          flat
          testID="kanban.due.save"
          label={t("save")}
          onPress={() => {
            onSave(isoAt(day, 0, min));
            onClose();
          }}
        />
      </View>
      {cur ? (
        <Pressable
          testID="kanban.due.clear"
          accessibilityRole="button"
          onPress={() => {
            onSave(null);
            onClose();
          }}
          style={styles.clear}
        >
          <Text style={[styles.link, { color: c.text }]}>{t("clearDue")}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

function DetailEdit({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [text, setText] = useState(data.card.text);
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("detail")}</H2>
      <TextInput testID="kanban.detail.input" accessibilityLabel={t("detail")} value={text} onChangeText={setText} autoFocus={!data.card.text} multiline textAlignVertical="top" maxLength={20000} placeholder={t("noDetail")} placeholderTextColor={c.placeholder} style={[styles.area, { color: c.text, borderColor: c.divider }]} />
      {data.card.lossy ? <Text style={[styles.note, { color: c.textDim }]}>{t("detailLossy")}</Text> : null}
      {/* op: cards.update */}
      <View style={styles.cta}>
        <CtaButton
          flat
          testID="kanban.detail.save"
          label={t("save")}
          onPress={() => {
            ctl.store?.describe(text);
            onClose();
          }}
        />
      </View>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  list: { flexGrow: 0, flexShrink: 1 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, minWidth: 0 },
  optText: { fontSize: 16, lineHeight: 22 },
  sub: { fontSize: 14, lineHeight: 20 },
  tick: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  find: { flexDirection: "row", alignItems: "center", gap: 10, height: 48, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, marginBottom: 6 },
  findIn: { flex: 1, height: 45, fontSize: 17, padding: 0 },
  cta: { marginTop: 14 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  link: { fontSize: 15, lineHeight: 22, fontWeight: "600", textDecorationLine: "underline" },
  clear: { minHeight: 44, alignItems: "center", justifyContent: "flex-end" },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 2, paddingBottom: 7, marginTop: -3 },
  chipHit: { paddingVertical: 3 },
  chip: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  chipT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  cal: { paddingBottom: 10, paddingHorizontal: 6 }, // MonthGrid ยื่นออกข้างละ 6
  month: { flexDirection: "row", alignItems: "center", marginHorizontal: -6 },
  monthT: { flex: 1, textAlign: "center", fontSize: 16, lineHeight: 23, fontWeight: "600" },
  timeRow: { borderTopWidth: 1 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  timeT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  gridH: { paddingBottom: 6 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingBottom: 10 },
  cell: { width: "15%", flexGrow: 1, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  cellT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  area: { minHeight: 160, maxHeight: 340, flexShrink: 1, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, lineHeight: 23 },
});
