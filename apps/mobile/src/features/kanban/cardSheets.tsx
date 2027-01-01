// แผ่นล่างของจอการ์ด (วางนอก AiryScreen): ย้าย · เมนู · ผู้รับผิดชอบ (PickPeople.png) · กำหนดส่ง+เตือน+วันเริ่ม+ทำซ้ำ (DueSheet.png) · ป้าย (PickLabels.png) · รายละเอียด
//   เลือกแล้วกด เสร็จ/บันทึก จึงส่ง · ปิดแผ่นเฉย ๆ = ไม่เปลี่ยนอะไร (ยกเว้นรายละเอียด: ปิด = บันทึก ข้อความยาวห้ามหาย) · ผลขึ้นจอทันที ผิดพลาดบอกบนแถบของจอการ์ด
//   🔴 แผ่นจำแค่ "ข้อที่ผู้ใช้แตะ" ที่เหลืออ่านจากค่าล่าสุดของการ์ดเสมอ · คน/ป้ายเลือกได้เมื่อรายการโหลดสำเร็จแล้วเท่านั้น
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon, Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addDays, addMonths, dayOfMs, isoAt, minuteText, monthYear, shortDate, ymOf } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { kbLoadFail } from "./api";
import { NameStep } from "./boardSheets";
import { TPL_NAME_MAX } from "./cardTemplates";
import { BoardMove } from "./boardMove";
import { Avatar } from "./CardBody";
import type { CardData, CardInfo, DatePlan, Person } from "./cardStore";
import { dotColor } from "./colors";
import { MonthDays } from "./DayGrid";
import { leaveDetail } from "./drafts";
import { dueDraft } from "./due";
import { FieldSheet } from "./fieldSheets";
import { ItemSheets } from "./itemSheets";
import { NO_DUE, planOf, PlanRows, startOf, type PlanOpen, type PlanPick } from "./planRows";
import { plainOf } from "./richtext";
import { MoveSheet } from "./sheets";
import { useKbT, type KbKey } from "./strings";
import { CtaButton, KbSheet, PlainIconBtn, useSheetPad } from "./ui";
import type { CardCtl } from "./useCard";

export function CardSheets({ ctl }: { ctl: CardCtl }) {
  const { data, sheet, store } = ctl;
  const t = useKbT();
  const step = useRef<() => void>(() => {});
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
        onOther={can.toBoard ? () => ctl.openSheet("board") : undefined}
        onClose={close}
        onPick={(to) => {
          store?.move(to);
          close();
        }}
      />
      <KbSheet visible={sheet === "menu" && can.menu} onClose={close} testID="kanban.menu.sheet">
        <CardMenu ctl={ctl} data={data} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "board" && can.toBoard} onClose={close} onBack={() => step.current()} testID="kanban.to-board.sheet">
        <BoardMove ctl={ctl} step={step} onBack={() => ctl.openSheet("menu")} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "people" && can.people} onClose={close} testID="kanban.people.sheet">
        <PeoplePick ctl={ctl} data={data} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "due" && can.edit} onClose={close} testID="kanban.due.sheet">
        <DuePick cur={data.card.dueAt} plan={{ card: data.card, canRepeat: can.repeat, onSave: (p) => store?.setPlan(p) }} onSave={(iso) => store?.setDue(iso)} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "labels" && can.label} onClose={close} testID="kanban.labels.sheet">
        <LabelPick ctl={ctl} data={data} onClose={close} />
      </KbSheet>
      <KbSheet visible={sheet === "template" && can.template} onClose={close} testID="kanban.save-template.sheet">
        {/* op: templates.cards.create */}
        <NameStep fresh title={t("tplSaveTitle")} initial={card.title.trim().slice(0, TPL_NAME_MAX)} placeholder={t("tplName")} max={TPL_NAME_MAX} note={t("tplKeeps")} onSave={(name, key) => store?.saveTemplate(name, key) ?? Promise.resolve()} onBack={() => ctl.openSheet("menu")} onDone={close} onLate={ctl.fail} />
      </KbSheet>
      <ItemSheets ctl={ctl} data={data} />
      <FieldSheet ctl={ctl} data={data} />
      {sheet === "detail" && can.edit ? <DetailSheet ctl={ctl} data={data} onClose={close} /> : null}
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

/** แบบ CardMenu.png — เฉพาะแถวที่ทำได้จริง · ยังไม่มีจอ: เพิ่มรายละเอียด (วันเริ่ม ทำซ้ำ เชื่อมข้อมูล) */
function CardMenu({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const { store } = ctl;
  const { can, card } = data;
  const rows: { id: string; label: string; go: () => void }[] = [
    ...(can.move ? [{ id: "move", label: t("moveOther"), go: () => ctl.openSheet("move") }] : []), // แผ่นย้าย (op: cards.move)
    ...(can.toBoard ? [{ id: "board", label: t("moveBoardTitle"), go: () => ctl.openSheet("board") }] : []), // แผ่นเลือกบอร์ด (op: cards.moveToBoard)
    ...(can.attach ? [{ id: "attach", label: t("attach"), go: () => (ctl.setPane("files"), ctl.openSheet("attach")) }] : []), // จอไฟล์ + แผ่นเลือกที่มา (op: attachments.create)
    ...(can.steps ? [{ id: "step", label: t("addStepFull"), go: ctl.askStep }] : []), // ช่องพิมพ์ขั้นตอนบนการ์ด (op: checklist-items.create)
    ...(can.watch ? [{ id: "watch", label: t(card.watching ? "unwatchCard" : "watchCard"), go: () => store?.watch(!card.watching) }] : []), // op: cards.watch / cards.unwatch
    ...(can.copy ? [{ id: "copy", label: t("duplicate"), go: () => store?.duplicate() }] : []), // op: cards.duplicate
    ...(can.template ? [{ id: "template", label: t("tplSaveTitle"), go: () => ctl.openSheet("template") }] : []), // แผ่นตั้งชื่อ (op: templates.cards.create)
    ...(can.archive ? [{ id: "archive", label: t("archive"), go: () => store?.archive() }] : []), // op: cards.archive
  ];
  return (
    <>
      <H2>{t("cardMenuTitle")}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {rows.map((x, i) => (
          <Pressable
            key={x.id}
            testID={`kanban.menu.${x.id}`}
            onPress={() => {
              onClose();
              x.go();
            }}
            accessibilityRole="button"
            style={[styles.opt, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}
          >
            <Text style={[styles.optT, styles.optText, { color: c.text }]}>{x.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </>
  );
}

/** แถวเลือกได้หลายข้อ (.opt + .tick) */
export function Choice({ testID, on, first, lead, title, sub, lines = 1, onPress }: { /** คำยาวขึ้นบรรทัดใหม่ได้กี่บรรทัด */ lines?: number; testID: string; on: boolean; first: boolean; lead: ReactNode; title: string; sub?: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={sub ? `${title} ${sub}` : title} style={[styles.opt, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      {lead}
      <View style={styles.optT}>
        <Text style={[styles.optText, styles.tall, { color: c.text }]} numberOfLines={lines}>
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

type Load = "loading" | "ok" | { bad: string };
/** โหลดของแผ่นตอนเปิด · ล้ม = ข้อความ + ลองใหม่ */
export function useSheetLoad(run: () => Promise<void>): { state: Load; again: () => void } {
  const [state, setState] = useState<Load>("loading");
  const again = () => {
    setState("loading");
    run().then(
      () => setState("ok"),
      (e) => setState({ bad: kbLoadFail(e).text }),
    );
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- โหลดครั้งเดียวต่อการเปิดแผ่น
  useEffect(again, []);
  return { state, again };
}
/** ยังไม่มีรายการ = ไม่มีอะไรให้เลือกและไม่มีปุ่ม "เสร็จ" */
export function SheetWait({ id, state, again }: { id: string; state: Load; again: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  if (typeof state === "string") return <Loading testID={`kanban.${id}.loading`} />;
  return (
    <>
      <Text testID={`kanban.${id}.load-error`} accessibilityLiveRegion="polite" style={[styles.wait, { color: c.text }]}>
        {state.bad}
      </Text>
      <CtaButton flat testID={`kanban.${id}.retry`} label={t("retry")} onPress={again} />
    </>
  );
}
/** ช่องค้นหาชื่อบนแผ่นเลือกคน (PickPeople.png) */
export function FindName({ testID, value, onChange }: { testID: string; value: string; onChange: (q: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={[styles.find, { borderColor: c.divider }]}>
      <Icon name="search" size={18} color={c.text} />
      <TextInput testID={testID} accessibilityLabel={t("findName")} value={value} onChangeText={onChange} placeholder={t("findName")} placeholderTextColor={c.textDim} autoCorrect={false} style={[styles.findIn, { color: c.text }]} />
    </View>
  );
}
/** ข้อที่ผู้ใช้แตะ: id → เลือก/ไม่เลือก */
type Touched = Record<string, boolean>;

function PeoplePick({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [touched, setTouched] = useState<Touched>({});
  const [q, setQ] = useState("");
  const [more, setMore] = useState<Picked[]>([]);
  const { state, again } = useSheetLoad(async () => setMore(await ctl.assignable()));
  const now = data.card.people;
  const isOn = (p: Person) => touched[p.userId] ?? now.some((x) => x.userId === p.userId);
  // คนที่รับผิดชอบอยู่ต้องเห็นเสมอ แม้ไม่อยู่ในรายการที่โหลดมา
  const list = merge(merge(now, ctl.me ? [ctl.me] : []), more);
  const find = q.trim().toLowerCase();
  const shown = list.filter((p) => p.name.toLowerCase().includes(find));
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("people")}</H2>
      {state !== "ok" ? (
        <SheetWait id="people" state={state} again={again} />
      ) : (
        <>
          <FindName testID="kanban.people.find" value={q} onChange={setQ} />
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {shown.map((p, i) => (
              <Choice key={p.userId} testID={`kanban.people.pick.${p.userId}`} first={i === 0} on={isOn(p)} lead={<Avatar name={p.name} />} title={p.name} sub={p.role && ROLES[p.role] ? t(ROLES[p.role]!) : undefined} onPress={() => setTouched((s) => ({ ...s, [p.userId]: !isOn(p) }))} />
            ))}
            {!shown.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("noPeople")}</Text> : null}
          </ScrollView>
          {/* op: cards.assignees.change */}
          <View style={styles.cta}>
            <CtaButton
              flat
              testID="kanban.people.save"
              label={t("doneBtn")}
              onPress={() => {
                ctl.store?.setPeople(list.filter(isOn).map((p) => ({ userId: p.userId, name: p.name })), now);
                onClose();
              }}
            />
          </View>
        </>
      )}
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
  const [touched, setTouched] = useState<Touched>({});
  const { state, again } = useSheetLoad(ctl.loadLabels);
  // ป้ายที่ติดอยู่ต้องเห็นเสมอ แม้ไม่อยู่ในรายการของบอร์ด (รู้ id จากการ์ด)
  const all = [...ctl.labels, ...(data.card.tags ?? []).filter((x) => !ctl.labels.some((l) => l.id === x.id))];
  const now = all.filter((l) => data.card.labels.includes(l.name));
  const isOn = (l: { id: string }) => touched[l.id] ?? now.some((x) => x.id === l.id);
  /** การ์ดมีป้ายที่ไม่อยู่ในรายการของบอร์ด — บันทึกแล้วป้ายนั้นจะหลุด จึงไม่ให้บันทึก */
  const stuck = now.length < data.card.labels.length;
  return (
    <>
      <H2>{t("labelRow")}</H2>
      {state !== "ok" ? (
        <SheetWait id="labels" state={state} again={again} />
      ) : stuck ? (
        <Text testID="kanban.labels.stuck" style={[styles.wait, { color: c.text }]}>
          {t("labelsStuck")}
        </Text>
      ) : (
        <>
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {all.map((l, i) => (
              <Choice key={l.id} testID={`kanban.labels.pick.${l.id}`} first={i === 0} on={isOn(l)} lead={<View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} />} title={l.name} onPress={() => setTouched((s) => ({ ...s, [l.id]: !isOn(l) }))} />
            ))}
          </ScrollView>
          {/* op: cards.labels.change */}
          <View style={styles.cta}>
            <CtaButton
              flat
              testID="kanban.labels.save"
              label={t("doneBtn")}
              onPress={() => {
                ctl.store?.setLabels(all.filter(isOn), now);
                onClose();
              }}
            />
          </View>
        </>
      )}
    </>
  );
}

/** กำหนดส่ง · `plan` (จอการ์ด) = มีแถวเตือนก่อน วันเริ่ม และทำซ้ำด้วย บันทึกพร้อมกัน · แอปไม่มีตัวเลือกวันเวลาของเครื่อง ⇒ ปฏิทินเดือนของแอป + แตะชั่วโมง/นาที */
export function DuePick({ cur, day: start, clear = !!cur, plan, onSave, onClose }: { plan?: { card: CardInfo; canRepeat: boolean; onSave: (p: DatePlan) => void }; cur: string | null; /** ยังไม่มีกำหนดส่ง: วันที่เลือกไว้ให้ก่อน (วันที่กำลังดูบนปฏิทิน) */ day?: string; /** มีแถว "เอากำหนดส่งออก" */ clear?: boolean; onSave: (dueAt: string | null) => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const [at] = useState(() => Date.now()); // ค่าที่เลือกให้เองต้องไม่ขยับระหว่างแผ่นเปิด
  const now = dayOfMs(at);
  const [pick, setPick] = useState<{ day?: string; min?: number }>(() => (start && !cur ? { day: start } : {}));
  const [more, setMore] = useState<PlanPick>({ repeat: null });
  /** ผู้ใช้เลือกวัน/เวลาเอง */
  const touched = pick.day !== undefined || pick.min !== undefined;
  // ยังไม่มีกำหนดส่งและยังไม่ได้แตะ: วันที่แอปเลือกให้ต้องไม่ก่อนวันเริ่มของการ์ด
  const guess = dueDraft(cur, pick, at);
  const first = plan && !cur && !touched ? startOf(plan.card, more, NO_DUE).start : null;
  const { day, min, changed } = first && first > guess.day ? dueDraft(cur, { day: first }, at) : guess;
  const setDay = (d: string) => setPick((p) => ({ ...p, day: d }));
  const setMin = (m: number) => setPick((p) => ({ ...p, min: m }));
  const [open, setOpen] = useState<"day" | "time" | PlanOpen | null>(null);
  const dueAt = isoAt(day, 0, min);
  /** วันเริ่มหลังกำหนดส่ง = บอก ไม่ส่ง (วันที่แอปเลือกให้ไม่มีทางอยู่ก่อนวันเริ่ม) */
  const bad = !!plan && plan.card.startAt !== undefined && startOf(plan.card, more, Date.parse(dueAt)).bad;
  // กางแถว = เลื่อนแถวนั้นขึ้นบนสุด (จอเตี้ยเห็นตัวเลือกและคำอธิบายครบ) — รอวัดความสูงใหม่ก่อน
  const scroll = useRef<ScrollView>(null);
  const rowAt = useRef<Partial<Record<PlanOpen, number>>>({});
  const show = useRef<PlanOpen | null>(null);
  const unfold = (o: PlanOpen | null) => {
    show.current = o;
    setOpen(o);
  };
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
  const save = () => {
    if (plan) {
      // ยังไม่มีกำหนดส่งและไม่ได้แตะวัน: มาแก้แค่วันเริ่ม/เอากฎที่หยุดไว้ออก ⇒ ไม่ตั้งกำหนดส่งให้ · เลือกเตือนหรือทำซ้ำ (ต้องมีกำหนดส่ง) หรือกดบันทึกเฉย ๆ = ใช้วันที่แสดงอยู่
      const alone = planOf(plan.card, more, day, NO_DUE);
      const noDue = !cur && !touched && (alone.startAt !== undefined || alone.rule === null) && alone.remind === undefined && !alone.rule;
      plan.onSave(noDue ? alone : { ...(changed ? { dueAt } : {}), ...planOf(plan.card, more, day, Date.parse(dueAt)) });
    } else if (changed) onSave(dueAt);
    onClose();
  };
  return (
    <>
      <H2>{t("due")}</H2>
      <ScrollView
        ref={scroll}
        testID="kanban.due.scroll"
        style={styles.list}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => {
          const y = show.current && rowAt.current[show.current];
          show.current = null;
          if (typeof y === "number") scroll.current?.scrollTo({ y, animated: true });
        }}
      >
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
            <MonthDays testID="kanban.due.day" ym={ym} selected={day} today={now} onPick={setDay} />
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
        {plan ? <PlanRows card={plan.card} canRepeat={plan.canRepeat} day={day} min={min} now={at} open={open === "day" || open === "time" ? null : open} setOpen={unfold} onAt={(o, y) => void (rowAt.current[o] = y)} pick={more} setPick={setMore} /> : null}
      </ScrollView>
      {bad ? (
        <Text testID="kanban.due.bad" accessibilityLiveRegion="polite" style={[styles.bad, { color: c.status.fail }]}>
          {t("rangeBad")}
        </Text>
      ) : null}
      {/* op: cards.setDue · มีเตือนก่อน/วันเริ่มด้วย = cards.update · ทำซ้ำ = cards.recurrence.set */}
      <View style={styles.cta}>
        <CtaButton
          flat
          testID="kanban.due.save"
          label={t("save")}
          disabled={bad}
          onPress={save}
        />
      </View>
      {clear ? (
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

/** ปิดแผ่น (แตะข้างนอก/ปุ่มย้อน) = บันทึก เหมือนช่องชื่อ — ข้อความไม่หาย · ยกเว้นลบจนว่าง = ถามก่อน (drafts.ts leaveDetail) · "ยกเลิก" = ทิ้งที่แก้รอบนี้
 *  มีคนแก้ระหว่างเปิดอยู่ = ถามก่อนทับ · ยังไม่ตอบแล้วปิด = เก็บไว้เป็น "ยังไม่ได้บันทึก" */
function DetailSheet({ ctl, data, onClose }: { ctl: CardCtl; data: CardData; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const { store } = ctl;
  const [from] = useState(() => {
    const kept = data.unsent.detail;
    return { text: kept?.text ?? data.card.text, was: kept?.was ?? data.card.text, kept: !!kept, locked: data.card.lossy && !kept };
  });
  const [text, setText] = useState(from.text);
  const [clash, setClash] = useState(false);
  const [asked, setAsked] = useState(false);
  const last = useRef({ text, ended: from.locked });
  last.current.text = text;
  // ถูกปิดจากที่อื่น (สิทธิ์หาย จอถูกถอด) ทั้งที่พิมพ์ค้าง
  useEffect(() => () => void (last.current.ended || leaveDetail(last.current.text, from, false) === "ask" ? undefined : store?.keepDetail(last.current.text, from.was)), [store, from]);
  const end = () => {
    last.current.ended = true;
    onClose();
  };
  const save = () => {
    if (!from.kept && text === from.text) return end(); // ไม่ได้แก้อะไร: ที่แสดงอาจเก่ากว่าที่เราเพิ่งบันทึกจากจอก่อน ห้ามส่งกลับไปทับ
    if (store?.describe(text, from.was, clash) === "changed") setClash(true);
    else end();
  };
  if (from.locked) {
    return (
      <KbSheet visible onClose={onClose} testID="kanban.detail.sheet">
        <H2>{t("detail")}</H2>
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          <Text testID="kanban.detail.read" selectable style={[styles.read, { color: c.text }]}>
            {plainOf(data.card.text)}
          </Text>
        </ScrollView>
        <Text style={[styles.note, { color: c.textDim }]}>{t("detailLocked")}</Text>
      </KbSheet>
    );
  }
  return (
    <KbSheet
      visible
      onClose={() => {
        const how = leaveDetail(text, from, clash);
        if (how === "ask") return setAsked(true);
        if (how === "save") return save();
        store?.keepDetail(text, from.was);
        end();
      }}
      testID="kanban.detail.sheet"
    >
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <H2>{t("detail")}</H2>
        <TextInput testID="kanban.detail.input" accessibilityLabel={t("detail")} value={text} onChangeText={setText} autoFocus={!from.text} multiline textAlignVertical="top" maxLength={20000} placeholder={t("noDetail")} placeholderTextColor={c.placeholder} style={[styles.area, { color: c.text, borderColor: c.divider }]} />
        {clash ? (
          <Text testID="kanban.detail.clash" accessibilityLiveRegion="polite" style={[styles.note, { color: c.status.fail }]}>
            {t("detailClash")}
          </Text>
        ) : null}
        {asked && !text.trim() ? (
          <Text testID="kanban.detail.empty" accessibilityLiveRegion="polite" style={[styles.note, { color: c.status.fail }]}>
            {t("detailEmpty")}
          </Text>
        ) : null}
        <View style={[styles.cta, styles.two]}>
          <View style={styles.half}>
            <CtaButton quiet testID="kanban.detail.cancel" label={t("cancel")} onPress={end} />
          </View>
          {/* op: cards.update */}
          <View style={styles.half}>
            <CtaButton flat testID="kanban.detail.save" label={t("save")} onPress={save} />
          </View>
        </View>
        {from.kept ? (
          <Pressable
            testID="kanban.detail.drop"
            accessibilityRole="button"
            onPress={() => {
              store?.discard("detail");
              end();
            }}
            style={styles.clear}
          >
            <Text style={[styles.link, { color: c.text }]}>{t("dropTyped")}</Text>
          </Pressable>
        ) : null}
      </KeyboardFrame>
    </KbSheet>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  list: { flexGrow: 0, flexShrink: 1 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, minWidth: 0 },
  optText: { fontSize: 16, lineHeight: 22 },
  tall: { paddingTop: 4, marginTop: -4 }, // วรรณยุกต์ซ้อนสระ ("ติ๊ก") ไม่ถูกตัดหัวเมื่อจำกัดบรรทัด
  sub: { fontSize: 14, lineHeight: 20 },
  tick: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  find: { flexDirection: "row", alignItems: "center", gap: 10, height: 48, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14, marginBottom: 6 },
  findIn: { flex: 1, height: 45, fontSize: 17, padding: 0 },
  cta: { marginTop: 14 },
  two: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  wait: { fontSize: 16, lineHeight: 23, paddingTop: 6, paddingBottom: 18 },
  read: { fontSize: 16, lineHeight: 23 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  link: { fontSize: 15, lineHeight: 22, fontWeight: "600", textDecorationLine: "underline" },
  clear: { minHeight: 44, alignItems: "center", justifyContent: "flex-end" },
  bad: { fontSize: 16, lineHeight: 23, paddingTop: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 2, paddingBottom: 7, marginTop: -3 },
  chipHit: { paddingVertical: 3 },
  chip: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  chipT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  cal: { paddingBottom: 10, paddingHorizontal: 6 }, // MonthDays ยื่นออกข้างละ 6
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
