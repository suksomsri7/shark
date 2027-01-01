// แผ่นเมนู ⋯ ของบอร์ด (BoardMenu.png) และเมนูของคอลัมน์ (ColumnMenu.png) — วางนอก AiryScreen
//   แสดงเฉพาะแถวที่คนนี้ทำได้และทำจบได้ในแอป · ยังไม่มีจอ: ประวัติ · ปุ่มลัด เพดานงาน ย้ายการ์ดทั้งหมด · แถวไหนขึ้นเมื่อไร: menus.ts
//   ชื่อที่พิมพ์: ส่งแล้วแผ่นค้างจนรู้ผล · ล้ม = บอกในแผ่น ข้อความยังอยู่ · ปิดแผ่นไปก่อน = บอกบนแถบของจอ
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { Toggle } from "@/src/components/secretary/SettingRow";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kbErrorText, newKey } from "./api";
import type { BoardData, BoardStore } from "./boardStore";
import { H2 } from "./cardSheets";
import { boardRows, canColumns, columnRows, doneAsk, type BoardRow, type ColumnRow } from "./menus";
import { addAttempt, statusOf } from "./net";
import { useKbT, type KbKey } from "./strings";
import { CtaButton, KbSheet, Opt, SubHead, useSheetPad } from "./ui";

/** direct = เปิดจากกดค้างที่ชื่อคอลัมน์ (ไม่มีขั้นก่อนหน้า) */
export type BoardMenu = { step: "menu" | "archive" | "columns" | "add" } | { step: "column" | "renameColumn" | "flip"; id: string; direct?: boolean };
type Props = {
  open: BoardMenu | null;
  data: BoardData;
  store: BoardStore;
  /** ระบบของบอร์ดนี้ (เปิดแบบเว็บ) */
  systemId: string | null;
  setOpen: (m: BoardMenu | null) => void;
  onArchiveList: () => void;
  /** ทางเข้าที่เซิร์ฟเวอร์ปิดให้คนนี้แล้ว (gate.ts) = ไม่แสดงแถว */
  canOpen: (view: "calendar" | "timeline") => boolean;
  /** ดูเป็นรายการ · ปฏิทิน · ไทม์ไลน์ · ดูสรุป · ตั้งค่าบอร์ด */
  onView: (view: "list" | "calendar" | "timeline" | "summary" | "settings") => void;
  /** ไปดูคอลัมน์ลำดับนี้ (เพิ่งเลื่อน/เพิ่งเพิ่ม) */
  onShow: (index: number) => void;
  /** เก็บบอร์ดแล้ว */
  onLeave: () => void;
  /** ปิดแผ่นไปก่อนแล้วคำขอล้ม */
  onLate: (e: unknown) => void;
};

export function BoardSheets(p: Props) {
  const { open, data, store, setOpen } = p;
  const t = useKbT();
  const close = () => setOpen(null);
  const { manage } = data;
  // สวิตช์ล้มขณะแผ่นเปิด: แถบของจอถูกแผ่นบัง ⇒ บอกในแผ่น · at = "watch" หรือ id ของคอลัมน์
  const [fail, setFail] = useState<{ at: string; text: string } | null>(null);
  const turn = useRef(0);
  useEffect(() => {
    if (open) return;
    turn.current++;
    setFail(null);
  }, [open]);
  const flip = (at: string, denied: KbKey, sent: Promise<unknown>) => {
    const mine = ++turn.current;
    setFail(null);
    void sent.then((e) => {
      if (e !== null && mine === turn.current) setFail({ at, text: statusOf(e) === 403 ? t(denied) : kbErrorText(e) });
    });
  };
  if (!open) return null;
  const col = "id" in open ? data.columns.find((x) => x.id === open.id) : undefined;
  const back = (): void => {
    if (open.step === "menu" || (open.step === "column" && open.direct)) close();
    else if (open.step === "column" || (open.step === "add" && data.columns.length)) setOpen({ step: "columns" });
    else if (open.step === "renameColumn" || open.step === "flip") setOpen({ ...open, step: "column" });
    else if (open.step === "add") close();
    else setOpen({ step: "menu" });
  };
  /** สิทธิ์หาย/คอลัมน์หายขณะแผ่นเปิด = ปิดแผ่น */
  const may: Record<BoardMenu["step"], boolean> = { menu: true, archive: manage.archive, columns: canColumns(manage), add: manage.addColumn, column: canColumns(manage), renameColumn: manage.renameColumn, flip: manage.doneColumn };
  const gone = !may[open.step] || ("id" in open && !col);
  if (gone) return <CloseNow run={close} />;
  const name = (title: string, initial: string, placeholder: string, max: number, save: (text: string, key: string) => Promise<unknown>) => <NameStep title={title} initial={initial} placeholder={placeholder} max={max} onSave={save} onBack={back} onDone={close} onLate={p.onLate} />;
  return (
    <KbSheet visible onClose={close} onBack={back} testID="kanban.board-menu.sheet">
      {open.step === "menu" ? (
        <Menu {...p} flip={flip} error={fail?.at === "watch" ? fail.text : null} />
      ) : open.step === "archive" ? (
        <ArchiveAsk {...p} onBack={back} />
      ) : open.step === "columns" ? (
        <>
          <SubHead title={t("manageColumns")} onBack={back} />
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {data.columns.map((x, i) => (
              <Opt key={x.id} testID={`kanban.board-menu.column.${i}`} first={i === 0} title={x.name} sub={[t("cards", { n: x.cards.length }), x.isDoneColumn ? t("isDoneCol") : ""].filter(Boolean).join(" · ")} go onPress={() => setOpen({ step: "column", id: x.id })} />
            ))}
            {manage.addColumn ? <Opt testID="kanban.board-menu.add" first={!data.columns.length} title={t("addColumn")} onPress={() => setOpen({ step: "add" })} /> : null}
          </ScrollView>
        </>
      ) : open.step === "add" ? (
        // op: columns.create
        name(t("addColumn"), "", t("columnPlaceholder"), 60, async (text, key) => {
          const at = await store.addColumn(text, key);
          if (at >= 0) p.onShow(at);
        })
      ) : open.step === "renameColumn" ? (
        // op: columns.update
        name(t("renameColumn"), col!.name, t("columnPlaceholder"), 60, (text, key) => store.renameColumn(col!.id, text, key))
      ) : open.step === "flip" ? (
        <FlipAsk col={col!} onBack={back} onYes={(on) => (flip(col!.id, "cannotColumns", store.setDoneColumn(col!.id, on)), back())} />
      ) : (
        <ColumnSteps {...p} flip={flip} error={fail?.at === col!.id ? fail.text : null} index={data.columns.indexOf(col!)} onBack={open.step === "column" && open.direct ? undefined : back} />
      )}
    </KbSheet>
  );
}

function CloseNow({ run }: { run: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ปิดครั้งเดียว
  useEffect(run, []);
  return null;
}

type Switches = { flip: (at: string, denied: KbKey, sent: Promise<unknown>) => void; error: string | null };

function Menu({ data, store, systemId, setOpen, onArchiveList, canOpen, onView, flip, error }: Props & Switches) {
  const t = useKbT();
  const { starred, watching } = data;
  const web = useOpenAsWeb(systemId);
  const close = () => setOpen(null);
  const rows: Record<BoardRow, { title: string; go?: boolean; on?: boolean; press: () => void }> = {
    list: { title: t("viewList"), go: true, press: () => (close(), onView("list")) },
    calendar: { title: t("viewCalendar"), go: true, press: () => (close(), onView("calendar")) },
    timeline: { title: t("viewTimeline"), go: true, press: () => (close(), onView("timeline")) },
    summary: { title: t("viewSummary"), go: true, press: () => (close(), onView("summary")) },
    star: { title: t(starred ? "unstar" : "star"), press: () => (void store.setFlag("starred", !starred), close()) }, // op: boards.star
    watch: { title: t("watchBoard"), on: !!watching, press: () => flip("watch", "cannotFlag", store.setFlag("watching", !watching)) }, // op: boards.watch / boards.unwatch — แผ่นค้างไว้
    columns: { title: t("manageColumns"), go: true, press: () => setOpen({ step: "columns" }) },
    archived: { title: t("archiveBox"), go: true, press: () => (close(), onArchiveList()) },
    settings: { title: t("boardSettings"), go: true, press: () => (close(), onView("settings")) },
    archive: { title: t("archiveBoard"), press: () => setOpen({ step: "archive" }) },
  };
  return (
    <>
      <H2>{data.name}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {boardRows(data, canOpen).map((id, i) => (
          <Row key={id} testID={`kanban.board-menu.${id}`} first={i === 0} {...rows[id]} />
        ))}
        {/* ไม่เรียก op — ทางถอยของกลาง (CONTRACT 4ก) */}
        <Row testID={web.testID} first={false} title={web.label} go press={() => (close(), web.open())} />
      </ScrollView>
      <ErrorLine text={error} />
    </>
  );
}
/** แถวเมนู · `on` = มีสวิตช์ */
function Row({ testID, first, title, go, on, press }: { testID: string; first: boolean; title: string; go?: boolean; on?: boolean; press: () => void }) {
  return <Opt testID={testID} first={first} title={title} go={go} right={on === undefined ? undefined : <Toggle testID={`${testID}-switch`} label={title} value={on} onChange={press} />} onPress={press} />;
}

function ColumnSteps({ data, store, setOpen, onShow, index, onBack, flip, error }: Props & Switches & { index: number; onBack?: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const { manage, columns } = data;
  const col = columns[index]!;
  const close = () => setOpen(null);
  const move = (dir: -1 | 1) => () => {
    const at = store.moveColumn(col.id, dir);
    close();
    if (at >= 0) onShow(at);
  };
  const rows: Record<ColumnRow, { title: string; on?: boolean; press: () => void }> = {
    rename: { title: t("rename"), press: () => setOpen({ step: "renameColumn", id: col.id }) },
    left: { title: t("moveLeft"), press: move(-1) }, // op: columns.move
    right: { title: t("moveRight"), press: move(1) }, // op: columns.move
    done: { title: t("doneColumn"), on: col.isDoneColumn, press: () => (doneAsk(col) ? setOpen({ step: "flip", id: col.id, direct: !onBack }) : flip(col.id, "cannotColumns", store.setDoneColumn(col.id, !col.isDoneColumn))) }, // op: columns.update — แผ่นค้างไว้
    add: { title: t("addColumn"), press: () => setOpen({ step: "add" }) },
    archive: { title: t("archiveColumn"), press: () => (store.archiveColumn(col.id), close()) }, // op: columns.archive
  };
  const title = t("columnTitle", { name: col.name });
  return (
    <>
      {onBack ? <SubHead title={title} onBack={onBack} /> : <H2>{title}</H2>}
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {columnRows(data, index).map((id, i) => (
          <Row key={id} testID={`kanban.column-menu.${id}`} first={i === 0} {...rows[id]} />
        ))}
      </ScrollView>
      <ErrorLine text={error} />
      {manage.dropColumn && columns.length > 1 && col.cards.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("archiveColumnNote")}</Text> : null}
    </>
  );
}

/** ส่งแล้วรอผลในแผ่น — ปิดแผ่นไปก่อน ผลล้มไปขึ้นที่จอ */
export function useSubmit(onDone: () => void, onLate: (e: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const here = useRef(true);
  const going = useRef(false); // แตะสองครั้งก่อนจอวาดใหม่ = คำสั่งเดียว
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const run = async (send: () => Promise<unknown>, settled: (e?: unknown) => void) => {
    if (going.current) return;
    going.current = true;
    setBusy(true);
    setError(null);
    try {
      await send();
      settled();
      if (here.current) onDone();
    } catch (e) {
      settled(e);
      if (here.current) setError(kbErrorText(e));
      else if (statusOf(e) !== 403) onLate(e); // 403 = แถบบอกเรื่องสิทธิ์ไปแล้ว
    }
    going.current = false;
    if (here.current) setBusy(false);
  };
  return { busy, error, run };
}
export function ErrorLine({ text }: { text: string | null }) {
  const { c } = useTheme();
  return text ? (
    <Text testID="kanban.board-menu.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
      {text}
    </Text>
  ) : null;
}

export function NameStep({ title, initial: latest, placeholder, max, note, fresh = false, onSave, onBack, onDone, onLate }: { title: string; initial: string; placeholder: string; max: number; /** คำอธิบายใต้ช่อง */ note?: string; /** `initial` เป็นแค่ชื่อที่เสนอ (ของใหม่) — ไม่แก้ก็ส่ง */ fresh?: boolean; onSave: (text: string, key: string) => Promise<unknown>; onBack: () => void; onDone: () => void; onLate: (e: unknown) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [initial] = useState(latest); // ชื่อตอนเปิดแผ่น — คนอื่นเปลี่ยนชื่อระหว่างนั้น กดบันทึกเฉย ๆ ต้องไม่ทับ
  const [text, setText] = useState(initial);
  const [attempt] = useState(() => addAttempt(newKey));
  const { busy, error, run } = useSubmit(onDone, onLate);
  const name = text.trim();
  const submit = () => {
    if (!name) return;
    if (!fresh && name === initial) return onDone(); // ไม่ได้แก้ = ไม่ส่ง
    void run(() => onSave(name, attempt.keyFor(title, name)), (e = null) => attempt.settled(e));
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14}>
      <SubHead title={title} onBack={onBack} />
      <TextInput testID="kanban.board-menu.name" accessibilityLabel={title} value={text} onChangeText={setText} autoFocus maxLength={max} placeholder={placeholder} placeholderTextColor={c.placeholder} returnKeyType="done" onSubmitEditing={submit} style={[styles.field, { color: c.text, borderColor: c.accent }]} />
      {note ? <Text style={[styles.nameNote, { color: c.textDim }]}>{note}</Text> : null}
      <ErrorLine text={error} />
      <CtaButton flat testID="kanban.board-menu.save" label={busy ? t("saving") : t("save")} disabled={!name || busy} onPress={submit} />
    </KeyboardFrame>
  );
}

/** op boards.archive — แอปยังเอาบอร์ดกลับไม่ได้ (boards.restore ปิดอยู่) จึงถามก่อน */
function ArchiveAsk({ data, store, setOpen, onLeave, onLate, onBack }: Props & { onBack: () => void }) {
  const t = useKbT();
  const [key] = useState(newKey);
  const [retry, setRetry] = useState<string | null>(null);
  const { busy, error, run } = useSubmit(() => {}, onLate);
  const go = () =>
    void run(
      async () => {
        if (await store.archive(retry ?? key)) onLeave();
        else setOpen(null);
      },
      (e) => (e ? setRetry(newKey()) : undefined),
    );
  return <Ask title={t("archiveBoardAsk")} note={t("archiveBoardNote", { n: data.columns.reduce((n, x) => n + x.cards.length, 0) })} error={error} yes={busy ? t("saving") : t("archive")} busy={busy} onBack={onBack} onYes={go} />;
}

/** op columns.update — บอกจำนวนการ์ดที่จะเปลี่ยนก่อนสลับธงเสร็จ */
function FlipAsk({ col, onBack, onYes }: { col: BoardData["columns"][number]; onBack: () => void; onYes: (on: boolean) => void }) {
  const t = useKbT();
  const ask = doneAsk(col);
  if (!ask) return <CloseNow run={onBack} />; // คอลัมน์เปลี่ยนไปแล้วระหว่างถาม
  return ask.on ? (
    <Ask title={t("doneAsk")} note={t("doneNote", { n: ask.n })} yes={t("doneYes")} onBack={onBack} onYes={() => onYes(true)} />
  ) : (
    <Ask title={t("undoneAsk")} note={t("undoneNote", { n: ask.n })} yes={t("undoneYes")} onBack={onBack} onYes={() => onYes(false)} />
  );
}

/** ถามก่อนทำสิ่งที่กระทบของเดิม */
export function Ask({ title, note, error = null, yes, no, busy = false, lockBack = false, keep = false, danger = false, onBack, onYes }: { title: string; note: string; error?: string | null; yes: string; /** คำบนปุ่มซ้าย (ไม่ส่ง = ยกเลิก) */ no?: string; busy?: boolean; /** ปิดปุ่มยกเลิกขณะรอผล (คำสั่งยกเลิกไม่ได้) */ lockBack?: boolean; /** ปุ่มเด่น (ขวา) = ไม่ทำ · สิ่งที่ทำแล้วเสียของเป็นปุ่มรอง */ keep?: boolean; /** ปุ่ม "ทำ" เป็นตัวอักษรแดง */ danger?: boolean; onBack: () => void; onYes: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const no_ = <CtaButton key="no" flat={keep} quiet={!keep} testID="kanban.board-menu.cancel" label={no ?? t("cancel")} disabled={lockBack} onPress={onBack} />;
  const yes_ = <CtaButton key="yes" flat={!keep} quiet={keep} danger={danger} testID="kanban.board-menu.confirm" label={yes} disabled={busy} onPress={onYes} />;
  return (
    <>
      <H2>{title}</H2>
      <Text style={[styles.ask, { color: c.text }]}>{note}</Text>
      <ErrorLine text={error} />
      <View style={styles.two}>
        <View style={styles.half}>{keep ? yes_ : no_}</View>
        <View style={styles.half}>{keep ? no_ : yes_}</View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  nameNote: { fontSize: 16, lineHeight: 23, paddingBottom: 14 },
  ask: { fontSize: 16, lineHeight: 23, paddingBottom: 18 },
  field: { borderWidth: 1.5, borderRadius: 16, height: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600", marginBottom: 14 },
  err: { fontSize: 16, lineHeight: 22, paddingBottom: 12 },
  two: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
});
