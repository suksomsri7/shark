// แผ่นกรอกช่องข้อมูลเพิ่มเติมบนการ์ด (K7g · op: cards.fields.set) — หนึ่งแผ่นต่อชนิด
//   ข้อความ/ตัวเลข: แผ่นค้างจนรู้ผล ล้มแล้วที่พิมพ์ยังอยู่ · วันที่/ตัวเลือก/ช่องติ๊ก: แตะ = เลือกและปิดแผ่น ล้มแล้วค่าเดิมกลับ บอกบนแถบ
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addMonths, dayOfIso, dayOfMs, monthYear, ymOf } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { Ask, ErrorLine, useSubmit } from "./boardSheets";
import { Choice, H2 } from "./cardSheets";
import { FieldTakenError, staleChoice, type CardData } from "./cardStore";
import { MonthDays } from "./DayGrid";
import { dateValue, editText, TEXT_MAX, typedNumber, typedText, type CardField, type FieldValue } from "./fieldValue";
import { useKbT, type KbKey } from "./strings";
import { CtaButton, KbSheet, PlainIconBtn, useSheetPad } from "./ui";
import type { CardCtl } from "./useCard";

type Props = { ctl: CardCtl; f: CardField; onClose: () => void };
export function FieldSheet({ ctl, data }: { ctl: CardCtl; data: CardData }) {
  const f = ctl.sheet === "field" && data.can.fields ? data.card.fields?.find((x) => x.id === ctl.target) : undefined;
  const onClose = () => ctl.openSheet(null);
  const p = f && { ctl, f, onClose };
  return (
    <KbSheet visible={!!p} onClose={onClose} testID="kanban.field.sheet">
      {!p ? null : p.f.kind === "DATE" ? <DateField key={p.f.id} {...p} /> : p.f.kind === "SELECT" || p.f.kind === "CHECKBOX" ? <PickField key={p.f.id} {...p} /> : <TypeField key={p.f.id} {...p} />}
    </KbSheet>
  );
}

/** แถบ "ล้างแล้ว · ย้อนกลับ" อยู่บนจอการ์ด ⇒ ปิดแผ่นก่อน */
function clear(ctl: CardCtl, f: CardField, onClose: () => void) {
  ctl.keepField(f.id, null);
  onClose();
  ctl.store?.clearField(f.id);
}
/** "ล้างค่า" — มีเมื่อช่องมีค่า */
function Clear({ show, onPress }: { show: boolean; onPress: () => void }) {
  const t = useKbT();
  return show ? <Link testID="kanban.field.clear" label={t("fieldClear")} onPress={onPress} /> : null;
}
function Link({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" style={styles.clear}>
      <Text style={[styles.link, { color: c.text }]}>{label}</Text>
    </Pressable>
  );
}

function TypeField({ ctl, f, onClose }: Props) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [kept] = useState(() => ctl.keptField(f.id)); // ที่พิมพ์ไว้คราวก่อนแล้วบันทึกไม่สำเร็จ — ใช้รุ่นที่เห็นตอนพิมพ์ ไม่ใช่ตอนเปิดแผ่นนี้
  const [was] = useState(f.value); // คนอื่นแก้ระหว่างเปิดแผ่น: กดบันทึกโดยไม่ได้พิมพ์ต้องไม่ทับ
  const [seen, setSeen] = useState(() => (kept ? ctl.store?.resumeField(f.id, kept.seen) : ctl.store?.seeField(f.id))); // รุ่นที่เห็นตอนเปิดแผ่น
  const [text, setText] = useState(kept?.text ?? editText(was));
  const [bad, setBad] = useState<KbKey | null>(null);
  const { busy, error, run } = useSubmit(onClose, ctl.fail);
  const number = f.kind === "NUMBER";
  // กดบันทึกแล้วยังไม่สำเร็จ แผ่นหายไม่ว่าเหตุใด (บอร์ดถูกเก็บ สิทธิ์หาย ผู้ใช้ปิด) = เก็บที่พิมพ์ไว้ แถวบนการ์ดบอก · ไม่เคยกดบันทึก = ทิ้ง
  const pressed = useRef(false);
  const last = useRef({ text, seen, sent: kept !== null, keep: ctl.keepField, note: ctl.keptField });
  Object.assign(last.current, { text, seen });
  last.current.keep = ctl.keepField;
  last.current.note = ctl.keptField;
  useEffect(() => () => {
    const { text, seen, sent, note, keep } = last.current;
    // เปิดด้วยข้อความค้างขณะคำสั่งก่อนหน้ายังไม่รู้ผล แล้วคำสั่งนั้นสำเร็จ (ข้อความค้างถูกล้าง) โดยไม่ได้พิมพ์ต่อ = บันทึกแล้ว ไม่มีอะไรค้าง
    if (sent && (pressed.current || text !== kept?.text || note(f.id))) keep(f.id, { text, seen });
  }, [f.id, kept]);
  const send = (value: FieldValue) => {
    last.current.sent = pressed.current = true;
    void run(async () => {
      await ctl.store?.setField(f.id, value, true, seen).catch((e) => {
        if (e instanceof FieldTakenError) setSeen(e.seen); // บอกของเขาแล้ว กดอีกครั้ง = ใช้ของเรา
        throw e;
      });
      last.current.sent = false;
      // แผ่นนี้ปิดไปแล้วและพิมพ์อย่างอื่นค้างไว้จากแผ่นใหม่ = ไม่ใช่ของเรา ห้ามล้าง
      const note = last.current.note(f.id);
      if (note === kept || note?.text === text) last.current.keep(f.id, null);
    }, () => {});
  };
  const drop = () => {
    last.current.sent = false;
    ctl.keepField(f.id, null);
    onClose();
  };
  const submit = () => {
    if (busy) return;
    const x = number ? typedNumber(text) : typedText(text);
    if (!x.ok) return setBad(x.why);
    if (x.value === was && !last.current.sent) return drop(); // เคยส่งแล้วไม่สำเร็จ: ครั้งนั้นอาจลงไปแล้ว พิมพ์กลับเป็นค่าเดิม = ต้องส่ง
    send(x.value);
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{f.name}</H2>
      <View style={styles.line}>
        <TextInput
          testID="kanban.field.input"
          accessibilityLabel={f.name}
          value={text}
          onChangeText={(x) => (setText(x), setBad(null))}
          autoFocus
          multiline={!number}
          textAlignVertical={number ? "center" : "top"}
          maxLength={number ? 40 : TEXT_MAX}
          {...(number ? { keyboardType: Platform.OS === "ios" ? ("numbers-and-punctuation" as const) : ("numeric" as const), returnKeyType: "done" as const, onSubmitEditing: submit } : null)}
          style={[number ? styles.field : styles.area, { color: c.text, borderColor: c.accent }]}
        />
        {number && f.options.unit ? <Text style={[styles.unit, { color: c.textDim }]}>{f.options.unit}</Text> : null}
      </View>
      <ErrorLine text={bad ? t(bad) : error} />
      <CtaButton flat testID="kanban.field.save" label={busy ? t("saving") : t("save")} disabled={busy} onPress={submit} />
      {kept !== null && !busy ? <Link testID="kanban.field.drop-typed" label={t("dropTyped")} onPress={drop} /> : <Clear show={f.value !== null && !busy} onPress={() => ((last.current.sent = false), clear(ctl, f, onClose))} />}
    </KeyboardFrame>
  );
}

function PickField({ ctl, f, onClose }: Props) {
  const t = useKbT();
  const [asking, setAsking] = useState(false);
  // ตัวเลือกที่ถูกเอาออกแล้ว ล้างแล้วตั้งกลับไม่ได้ ⇒ ถามก่อน (ค่าอื่นล้างเลย มีแถบย้อนกลับ)
  if (asking && staleChoice(f)) return <Ask danger keep title={t("fieldClearAsk", { x: String(f.value) })} note={t("fieldClearNote")} yes={t("fieldClear")} no={t("cancel")} onBack={() => setAsking(false)} onYes={() => clear(ctl, f, onClose)} />;
  // แตะค่าที่เลือกอยู่แล้วก็ส่งให้ store ตัดสิน: ปกติไม่มีอะไรต้องส่ง เว้นแต่ค่าอื่นที่เคยเลือกอาจลงไปแล้วโดยไม่ได้คำตอบ
  const put = (v: FieldValue) => {
    onClose();
    void ctl.store?.setField(f.id, v).catch(() => {}); // เหตุขึ้นบนแถบแล้ว
  };
  const list: { v: FieldValue; title: string; sub?: string }[] =
    f.kind === "CHECKBOX"
      ? [{ v: true, title: t("ticked") }, { v: false, title: t("unticked") }]
      : [
          // คำที่ถูกเอาออกจากตัวเลือกไปแล้วแต่การ์ดนี้ยังใช้อยู่ — แสดงไว้ ไม่ปัดทิ้ง
          ...(staleChoice(f) ? [{ v: f.value, title: String(f.value), sub: t("fieldOldChoice") }] : []),
          ...(f.options.choices ?? []).map((x) => ({ v: x, title: x })),
        ];
  return (
    <>
      <H2>{f.name}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {list.map((x, i) => (
          <Choice key={String(x.v)} testID={`kanban.field.pick.${i}`} first={i === 0} on={x.v === f.value} lead={null} lines={3} title={x.title} sub={x.sub} onPress={() => put(x.v)} />
        ))}
      </ScrollView>
      <Clear show={f.value !== null} onPress={() => (staleChoice(f) ? setAsking(true) : clear(ctl, f, onClose))} />
    </>
  );
}

function DateField({ ctl, f, onClose }: Props) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const [now] = useState(() => dayOfMs(Date.now()));
  const day = typeof f.value === "string" ? dayOfIso(f.value) : "";
  const [ym, setYm] = useState(ymOf(day || now));
  const put = (v: FieldValue) => {
    onClose();
    void ctl.store?.setField(f.id, v).catch(() => {});
  };
  const go = (id: string, icon: "chevrons-left" | "chevron-left" | "chevron-right" | "chevrons-right", label: KbKey, by: number) => <PlainIconBtn testID={`kanban.field.${id}`} icon={icon} label={t(label)} onPress={() => setYm(addMonths(ym, by))} />;
  return (
    <>
      <H2>{f.name}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        <View style={styles.month}>
          {/* ข้ามปี: วันหมดอายุมักไกลหลายปี */}
          {go("prev-year", "chevrons-left", "prevYear", -12)}
          {go("prev", "chevron-left", "prevMonth", -1)}
          <Text style={[styles.monthT, { color: c.text }]}>{monthYear(ym, lang)}</Text>
          {go("next", "chevron-right", "nextMonth", 1)}
          {go("next-year", "chevrons-right", "nextYear", 12)}
        </View>
        <View style={styles.cal}>
          <MonthDays testID="kanban.field.day" ym={ym} selected={day} today={now} onPick={(d) => put(d === day ? f.value : dateValue(d))} />
        </View>
      </ScrollView>
      <Clear show={f.value !== null} onPress={() => clear(ctl, f, onClose)} />
    </>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  line: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 14, flexShrink: 1 },
  field: { flex: 1, borderWidth: 1.5, borderRadius: 16, height: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600" },
  area: { flex: 1, minHeight: 110, maxHeight: 260, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, lineHeight: 23 },
  unit: { fontSize: 16, lineHeight: 23 },
  month: { flexDirection: "row", alignItems: "center", marginHorizontal: -6 },
  monthT: { flex: 1, textAlign: "center", fontSize: 16, lineHeight: 23, fontWeight: "600" },
  cal: { paddingHorizontal: 6 }, // MonthDays ยื่นออกข้างละ 6
  clear: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 4 },
  link: { fontSize: 16, lineHeight: 23, fontWeight: "600", textDecorationLine: "underline" },
});
