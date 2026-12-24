// แผ่นเมนู ⋯ ของบอร์ด (BoardMenu.png) และเมนูของคอลัมน์ (ColumnMenu.png) — วางนอก AiryScreen
//   แสดงเฉพาะแถวที่คนนี้ทำได้และทำจบได้ในแอป · ยังไม่มีจอ: รายการ ปฏิทิน ไทม์ไลน์ สรุป ประวัติ ตั้งค่า · ปุ่มลัด เพดานงาน คอลัมน์เสร็จ ย้ายการ์ดทั้งหมด
//   ชื่อที่พิมพ์: ส่งแล้วแผ่นค้างจนรู้ผล · ล้ม = บอกในแผ่น ข้อความยังอยู่ · ปิดแผ่นไปก่อน = บอกบนแถบของจอ
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Toggle } from "@/src/components/secretary/SettingRow";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kbErrorText, newKey } from "./api";
import type { BoardData, BoardStore } from "./boardStore";
import { H2 } from "./cardSheets";
import { Opt, SubHead } from "./homeSheets";
import { addAttempt, statusOf } from "./net";
import { useKbT } from "./strings";
import { CtaButton, KbSheet, useSheetPad } from "./ui";

/** direct = เปิดจากกดค้างที่ชื่อคอลัมน์ (ไม่มีขั้นก่อนหน้า) */
export type BoardMenu = { step: "menu" | "rename" | "archive" | "columns" | "add" } | { step: "column" | "renameColumn"; id: string; direct?: boolean };
type Props = {
  open: BoardMenu | null;
  data: BoardData;
  store: BoardStore;
  setOpen: (m: BoardMenu | null) => void;
  onArchiveList: () => void;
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
  if (!open) return null;
  const col = "id" in open ? data.columns.find((x) => x.id === open.id) : undefined;
  const back = (): void => {
    if (open.step === "menu" || (open.step === "column" && open.direct)) close();
    else if (open.step === "column" || (open.step === "add" && data.columns.length)) setOpen({ step: "columns" });
    else if (open.step === "renameColumn") setOpen({ ...open, step: "column" });
    else if (open.step === "add") close();
    else setOpen({ step: "menu" });
  };
  /** สิทธิ์หาย/คอลัมน์หายขณะแผ่นเปิด = ปิดแผ่น */
  const gone = ("id" in open && (!col || !(manage.columns || manage.dropColumn))) || ((open.step === "columns" || open.step === "add") && !manage.columns) || (open.step === "rename" && !manage.rename) || (open.step === "archive" && !manage.archive);
  if (gone) return <CloseNow run={close} />;
  const name = (title: string, initial: string, placeholder: string, max: number, save: (text: string, key: string) => Promise<unknown>) => <NameStep title={title} initial={initial} placeholder={placeholder} max={max} onSave={save} onBack={back} onDone={close} onLate={p.onLate} />;
  return (
    <KbSheet visible onClose={close} onBack={back} testID="kanban.board-menu.sheet">
      {open.step === "menu" ? (
        <Menu {...p} />
      ) : open.step === "rename" ? (
        // op: boards.update
        name(t("renameBoard"), data.name, t("boardPlaceholder"), 120, (text, key) => store.rename(text, key))
      ) : open.step === "archive" ? (
        <ArchiveAsk {...p} onBack={back} />
      ) : open.step === "columns" ? (
        <>
          <SubHead title={t("manageColumns")} onBack={back} />
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {data.columns.map((x, i) => (
              <Opt key={x.id} testID={`kanban.board-menu.column.${i}`} first={i === 0} title={x.name} sub={t("cards", { n: x.cards.length })} go onPress={() => setOpen({ step: "column", id: x.id })} />
            ))}
            <Opt testID="kanban.board-menu.add" first={!data.columns.length} title={t("addColumn")} onPress={() => setOpen({ step: "add" })} />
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
      ) : (
        <ColumnSteps {...p} index={data.columns.indexOf(col!)} onBack={open.step === "column" && open.direct ? undefined : back} />
      )}
    </KbSheet>
  );
}

function CloseNow({ run }: { run: () => void }) {
  // eslint-disable-next-line react-hooks/exhaustive-deps -- ปิดครั้งเดียว
  useEffect(run, []);
  return null;
}

function Menu({ data, store, setOpen, onArchiveList }: Props) {
  const t = useKbT();
  const { manage, starred, watching } = data;
  const close = () => setOpen(null);
  const rows: { id: string; title: string; go?: boolean; on?: boolean; press: () => void }[] = [
    // op: boards.star — แผ่นค้างไว้ คำบนแถวเปลี่ยนตาม
    ...(starred === null ? [] : [{ id: "star", title: t(starred ? "unstar" : "star"), press: () => (store.setFlag("starred", !starred), close()) }]),
    // op: boards.watch / boards.unwatch — ขึ้นเมื่อเซิร์ฟเวอร์บอกสถานะปัจจุบันเท่านั้น
    ...(watching === null ? [] : [{ id: "watch", title: t("watchBoard"), on: watching, press: () => store.setFlag("watching", !watching) }]),
    ...(manage.columns ? [{ id: "columns", title: t("manageColumns"), go: true, press: () => setOpen({ step: "columns" }) }] : []),
    { id: "archived", title: t("archiveBox"), go: true, press: () => (close(), onArchiveList()) },
    ...(manage.rename ? [{ id: "rename", title: t("renameBoard"), press: () => setOpen({ step: "rename" }) }] : []),
    ...(manage.archive ? [{ id: "archive", title: t("archiveBoard"), press: () => setOpen({ step: "archive" }) }] : []),
  ];
  return (
    <>
      <H2>{data.name}</H2>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {rows.map((x, i) => (
          <Opt key={x.id} testID={`kanban.board-menu.${x.id}`} first={i === 0} title={x.title} go={x.go} right={x.on === undefined ? undefined : <Toggle testID={`kanban.board-menu.${x.id}-switch`} label={x.title} value={x.on} onChange={x.press} />} onPress={x.press} />
        ))}
      </ScrollView>
    </>
  );
}

function ColumnSteps({ data, store, setOpen, onShow, index, onBack }: Props & { index: number; onBack?: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const { manage, columns } = data;
  const col = columns[index]!;
  const last = columns.length === 1;
  const close = () => setOpen(null);
  const move = (dir: -1 | 1) => () => {
    const at = store.moveColumn(col.id, dir);
    close();
    if (at >= 0) onShow(at);
  };
  const rows: { id: string; title: string; press: () => void }[] = [
    ...(manage.columns ? [{ id: "rename", title: t("rename"), press: () => setOpen({ step: "renameColumn", id: col.id }) }] : []),
    ...(manage.columns && index > 0 ? [{ id: "left", title: t("moveLeft"), press: move(-1) }] : []), // op: columns.move
    ...(manage.columns && index < columns.length - 1 ? [{ id: "right", title: t("moveRight"), press: move(1) }] : []), // op: columns.move
    ...(manage.columns ? [{ id: "add", title: t("addColumn"), press: () => setOpen({ step: "add" }) }] : []),
    // op: columns.archive — เซิร์ฟเวอร์รับเฉพาะคอลัมน์ว่าง ไม่ใช่คอลัมน์สุดท้าย
    ...(manage.dropColumn && !last && !col.cards.length ? [{ id: "archive", title: t("archiveColumn"), press: () => (store.archiveColumn(col.id), close()) }] : []),
  ];
  const title = t("columnTitle", { name: col.name });
  return (
    <>
      {onBack ? <SubHead title={title} onBack={onBack} /> : <H2>{title}</H2>}
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {rows.map((x, i) => (
          <Opt key={x.id} testID={`kanban.column-menu.${x.id}`} first={i === 0} title={x.title} onPress={x.press} />
        ))}
      </ScrollView>
      {manage.dropColumn && !last && col.cards.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("archiveColumnNote")}</Text> : null}
    </>
  );
}

/** ส่งแล้วรอผลในแผ่น — ปิดแผ่นไปก่อน ผลล้มไปขึ้นที่จอ */
function useSubmit(onDone: () => void, onLate: (e: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const run = async (send: () => Promise<unknown>, settled: (e?: unknown) => void) => {
    if (busy) return;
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
    if (here.current) setBusy(false);
  };
  return { busy, error, run };
}
function ErrorLine({ text }: { text: string | null }) {
  const { c } = useTheme();
  return text ? (
    <Text testID="kanban.board-menu.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
      {text}
    </Text>
  ) : null;
}

function NameStep({ title, initial, placeholder, max, onSave, onBack, onDone, onLate }: { title: string; initial: string; placeholder: string; max: number; onSave: (text: string, key: string) => Promise<unknown>; onBack: () => void; onDone: () => void; onLate: (e: unknown) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [text, setText] = useState(initial);
  const [attempt] = useState(() => addAttempt(newKey));
  const { busy, error, run } = useSubmit(onDone, onLate);
  const name = text.trim();
  const submit = () => {
    if (!name) return;
    if (name === initial) return onDone(); // ไม่ได้แก้ = ไม่ส่ง
    void run(() => onSave(name, attempt.keyFor(title, name)), (e = null) => attempt.settled(e));
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14}>
      <SubHead title={title} onBack={onBack} />
      <TextInput testID="kanban.board-menu.name" accessibilityLabel={title} value={text} onChangeText={setText} autoFocus maxLength={max} placeholder={placeholder} placeholderTextColor={c.placeholder} returnKeyType="done" onSubmitEditing={submit} style={[styles.field, { color: c.text, borderColor: c.accent }]} />
      <ErrorLine text={error} />
      <CtaButton flat testID="kanban.board-menu.save" label={busy ? t("saving") : t("save")} disabled={!name || busy} onPress={submit} />
    </KeyboardFrame>
  );
}

/** op boards.archive — แอปยังเอาบอร์ดกลับไม่ได้ (boards.restore ปิดอยู่) จึงถามก่อน */
function ArchiveAsk({ data, store, setOpen, onLeave, onLate, onBack }: Props & { onBack: () => void }) {
  const { c } = useTheme();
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
  return (
    <>
      <H2>{t("archiveBoardAsk")}</H2>
      <Text style={[styles.ask, { color: c.text }]}>{t("archiveBoardNote", { n: data.columns.reduce((n, x) => n + x.cards.length, 0) })}</Text>
      <ErrorLine text={error} />
      <View style={styles.two}>
        <View style={styles.half}>
          <CtaButton quiet testID="kanban.board-menu.cancel" label={t("cancel")} onPress={onBack} />
        </View>
        <View style={styles.half}>
          <CtaButton flat testID="kanban.board-menu.confirm" label={busy ? t("saving") : t("archive")} disabled={busy} onPress={go} />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  ask: { fontSize: 16, lineHeight: 23, paddingBottom: 18 },
  field: { borderWidth: 1.5, borderRadius: 16, height: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600", marginBottom: 14 },
  err: { fontSize: 16, lineHeight: 22, paddingBottom: 12 },
  two: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
});
