// งานติดตามใหม่ (NewTask) — ชนิด · เรื่อง · เมื่อไร · เกี่ยวกับ (op activities.log ชนิด CALL/MEETING/TASK + dueAt) · แผ่นล่าง วางนอก AiryScreen
import { useMemo, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { useLang } from "@/src/i18n";
import { addDays, dayOfMs } from "@/src/lib/cal-date";
import { ContactPick } from "./ContactPick";
import { MonthPick } from "./DayPick";
import { crmApi, crmErrorText, isDenied, keyed, type Scope } from "./api";
import { emitChanged } from "./bus";
import { dayText } from "./format";
import { Box, ChipLine, ErrorText, FieldLabel, MenuRow, PickChip, SheetTitle } from "./sheetKit";
import { useCrmT, type CrmKey } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import { useKept, useSend } from "./useSend";

export type TaskAbout = { id: string; name: string } | null;
type Kind = "call" | "meet" | "msg" | "other";
const KINDS: { key: Kind; type: "CALL" | "MEETING" | "TASK"; title: CrmKey }[] = [
  { key: "call", type: "CALL", title: "taskTitleCall" },
  { key: "meet", type: "MEETING", title: "taskTitleMeet" },
  { key: "msg", type: "TASK", title: "taskTitleMsg" },
  { key: "other", type: "TASK", title: "taskTitleOther" },
];
const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

type Values = { kind: Kind; title: string; edited: boolean; day: string; time: string; who: TaskAbout };

/** บันทึกแล้ว: จอที่เกี่ยว (วันนี้ · ลูกค้า · ดีล · เลขบนแท็บ) โหลดเองจากข้อความ "tasks" · `who` = คน+ร้าน */
export function NewTaskSheet({ open, scope, who, about, onClose }: { open: boolean; scope: Scope | null; who: string; /** ผูกกับลูกค้าคนนี้อยู่แล้ว (เปิดจากจอลูกค้า) = เปลี่ยนไม่ได้ */ about: TaskAbout; onClose: () => void }) {
  // สถานะทั้งหมดอยู่ใน Body (ติดตั้งเฉพาะตอนเปิด) — แผ่นเลือกลูกค้าเป็นแผ่นของมันเอง ⇒ แผ่นนี้ซ่อนระหว่างนั้นแต่ Body ยังอยู่
  return open && scope ? <Body scope={scope} me={who} about={about} onClose={onClose} /> : null;
}

function Body({ scope, me, about, onClose }: { scope: Scope; me: string; about: TaskAbout; onClose: () => void }) {
  const t = useCrmT();
  const lang = useLang();
  const pad = useSheetPad();
  const draftKey = `${me}/task/${scope.systemId}/${about?.id ?? ""}`;
  const kept = useKept<Values>(draftKey);
  const was = kept?.values;
  const [kind, setKind] = useState<Kind>(was?.kind ?? "call");
  const [title, setTitle] = useState(was?.title ?? t("taskTitleCall"));
  const [edited, setEdited] = useState(was?.edited ?? false);
  const [day, setDay] = useState(() => was?.day ?? addDays(dayOfMs(Date.now()), 1));
  const [time, setTime] = useState(was?.time ?? "10:00");
  const [who, setWho] = useState<TaskAbout>(about ?? was?.who ?? null);
  const [view, setView] = useState<"main" | "when" | "who">("main");
  const [focus, setFocus] = useState(false);
  const [bad, setBad] = useState<{ title?: string; who?: string; time?: string }>({});
  const s = useSend<Values>({ who: me, what: t("newTask"), title: who?.name ?? "", okText: t("taskSaved"), draftKey, why: kept?.why });
  const pick = (k: Kind) => {
    setKind(k);
    if (!edited) setTitle(t(KINDS.find((x) => x.key === k)!.title));
  };
  const timeOk = TIME.test(time.trim());
  const when = useMemo(() => `${dayText(day, Date.now(), lang)} ${time.trim()}`, [day, time, lang]);
  const save = () => {
    const name = title.trim();
    setBad({ ...(name ? {} : { title: t("needTitle") }), ...(who ? {} : { who: t("needAbout") }), ...(timeOk ? {} : { time: t("badTime") }) });
    if (!name || !who || !timeOk) return;
    const [h, m] = time.trim().split(":");
    const body = { type: KINDS.find((x) => x.key === kind)!.type, title: name, dueAt: `${day}T${h!.padStart(2, "0")}:${m}:00+07:00`, contactId: who.id };
    void s.run(
      async () => {
        try {
          await keyed({ me, scope, body }, (key) => crmApi.newTask(scope, body, key));
          emitChanged("tasks", scope.tenantId);
          return null;
        } catch (e) {
          return isDenied(e) ? t("cannotTask") : crmErrorText(e);
        }
      },
      onClose,
      () => ({ kind, title, edited, day, time, who }),
    );
  };

  const pickWho = (
    <ContactPick
      open={view === "who"}
      scope={scope}
      onClose={() => setView("main")}
      onPick={(x) => {
        setWho({ id: x.id, name: x.name });
        setBad((b) => ({ ...b, who: undefined }));
        setView("main");
      }}
    />
  );
  const sheet = (children: ReactNode) => (
    <>
      <CrmSheet visible={view !== "who"} onClose={onClose} onBack={view === "when" ? () => setView("main") : onClose} testID="crm.task.sheet">
        {children}
      </CrmSheet>
      {pickWho}
    </>
  );
  if (view === "when")
    return sheet(
      <View testID="crm.task.when">
        <SheetTitle title={t("when")} />
        <MonthPick testID="crm.task.day" day={day} onPick={setDay} />
        <FieldLabel text={t("timeLabel")} />
        <Box testID="crm.task.time" label={t("timeLabel")} value={time} onChangeText={(x) => (setTime(x), bad.time && setBad((b) => ({ ...b, time: undefined })))} noCaps maxLength={5} bad={!!bad.time || !timeOk} />
        <ErrorText testID="crm.task.time-error" text={!timeOk ? t("badTime") : null} />
        <View style={styles.cta}>
          <CtaButton flat testID="crm.task.when-done" label={t("done")} disabled={!timeOk} onPress={() => setView("main")} />
        </View>
      </View>,
    );
  return sheet(
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <SheetTitle title={t("newTask")} />
      <ChipLine>
        {KINDS.map((k) => (
          <PickChip key={k.key} testID={`crm.task.kind.${k.key}`} label={t(`kind_${k.key}` as CrmKey)} on={kind === k.key} onPress={() => pick(k.key)} />
        ))}
      </ChipLine>
      <Box testID="crm.task.title" label={t("taskTitle")} value={title} onChangeText={(x) => (setTitle(x), setEdited(true), bad.title && setBad((b) => ({ ...b, title: undefined })))} focused={focus} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} bad={!!bad.title} maxLength={300} />
      <ErrorText testID="crm.task.title-error" text={bad.title} />
      <DayBoxRow when={when} onPress={() => setView("when")} />
      {/* op: contacts.search */}
      <MenuRow testID="crm.task.about" label={t("about")} value={who?.name ?? t("aboutPick")} onPress={() => (about ? undefined : setView("who"))} arrow={!about} />
      <ErrorText testID="crm.task.about-error" text={bad.who} />
      <ErrorText testID="crm.task.error" text={s.error} />
      <View style={styles.cta}>
        {/* op: activities.log */}
        <CtaButton flat testID="crm.task.save" label={t(s.busy ? "saving" : "save")} disabled={s.busy} onPress={save} />
      </View>
    </KeyboardFrame>,
  );
}

function DayBoxRow({ when, onPress }: { when: string; onPress: () => void }) {
  const t = useCrmT();
  return <MenuRow first testID="crm.task.when-row" label={t("when")} value={when} onPress={onPress} />;
}
const styles = StyleSheet.create({ shrink: { flexShrink: 1 }, cta: { paddingTop: 12 } });
