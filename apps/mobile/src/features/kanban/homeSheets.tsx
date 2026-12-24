// แผ่นล่างของหน้าแรก (วางนอก AiryScreen): จดงาน (QuickAdd.png) · รายการงานเข้า · เลือกบอร์ดปลายทาง
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon, Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { dayOfMs, isoAt } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { kbErrorText, kbLoadFail, newKey } from "./api";
import { Avatar } from "./CardBody";
import { Choice, DuePick, merge, ROLES, type Picked } from "./cardSheets";
import type { Person } from "./cardStore";
import { dueText } from "./due";
import { sourceText } from "./HomeBody";
import { agoText, newTaskOf, usablePlace, type HomeBoard, type InboxItem, type Place } from "./home";
import { addAttempt, statusOf } from "./net";
import { htmlToEditable, plainOf } from "./richtext";
import { useKbT } from "./strings";
import { CtaButton, KbSheet, PlainIconBtn, useSheetPad } from "./ui";
import type { HomeCtl } from "./useHome";

/** หัวของขั้นย่อย: ปุ่มถอย + ชื่อ */
export function SubHead({ title, onBack }: { title: string; onBack: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={styles.sub}>
      <PlainIconBtn testID="kanban.sheet.back" icon="chevron-left" label={t("back")} onPress={onBack} />
      <Text accessibilityRole="header" style={[styles.h2, styles.subT, { color: c.text }]} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
export function Opt({ testID, first, title, sub, go = false, right, onPress }: { right?: ReactNode; testID: string; first: boolean; title: string; sub?: string; go?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" style={[styles.opt, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.fill}>
        <Text style={[styles.optT, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? <Text style={[styles.s, { color: c.textDim }]}>{sub}</Text> : null}
      </View>
      {right}
      {go ? <Icon name="chevron-right" size={18} color={c.textDim} /> : null}
    </Pressable>
  );
}

type BoardRow = HomeBoard & { add: boolean | null };

/** บอร์ด → คอลัมน์ · แสดงเฉพาะบอร์ดที่รู้แน่ว่าเพิ่มการ์ดได้ */
function PlacePick({ ctl, title, systemId, board, setBoard, onInbox, onBack, onPick }: { ctl: HomeCtl; title: string; /** งานเข้าลงได้เฉพาะบอร์ดของระบบเดียวกัน */ systemId?: string; board: BoardRow | null; setBoard: (b: BoardRow | null) => void; onInbox?: () => void; onBack: () => void; onPick: (to: Place) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const all = (ctl.data.boards ?? []).filter((b) => !systemId || b.systemId === systemId);
  const [asking, setAsking] = useState(all.some((b) => b.add === null));
  const [cols, setCols] = useState<{ id: string; name: string }[] | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [again, setAgain] = useState(0);
  const { store } = ctl;
  useEffect(() => {
    let on = true;
    void store.learn(all).then(() => on && setAsking(false));
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ถามครั้งเดียวต่อการเปิด
  }, [store]);
  useEffect(() => {
    if (!board) return;
    let on = true;
    setCols(null);
    setBad(null);
    store.columns(board).then(
      (x) => on && setCols(x),
      (e) => on && setBad(kbLoadFail(e).text),
    );
    return () => void (on = false);
  }, [store, board, again]);
  const list = all.filter((b) => b.add === true);
  return (
    <>
      <SubHead title={board ? board.name : title} onBack={board ? () => setBoard(null) : onBack} />
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {board ? (
          <>
            {cols?.map((x, i) => <Opt key={x.id} testID={`kanban.place.column.${i}`} first={i === 0} title={x.name} onPress={() => onPick({ systemId: board.systemId, boardId: board.id, boardName: board.name, columnId: x.id, columnName: x.name })} />)}
            {cols?.length === 0 ? <Text style={[styles.note, { color: c.textDim }]}>{t(ctl.data.boards?.find((b) => b.id === board.id)?.add === false ? "cannotAdd" : "noColumns")}</Text> : null}
            {bad ? <Opt testID="kanban.place.retry" first title={bad} sub={t("retry")} onPress={() => setAgain((n) => n + 1)} /> : null}
            {!cols && !bad ? <Loading testID="kanban.place.loading" /> : null}
          </>
        ) : (
          <>
            {onInbox ? <Opt testID="kanban.place.inbox" first title={t("tabInbox")} sub={t("inboxSub")} onPress={onInbox} /> : null}
            {list.map((b, i) => (
              <Opt key={b.id} testID={`kanban.place.board.${b.id}`} first={i === 0 && !onInbox} title={b.name} go onPress={() => setBoard(b)} />
            ))}
            {asking ? <Loading testID="kanban.place.asking" /> : !list.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("noPlace")}</Text> : null}
          </>
        )}
      </ScrollView>
    </>
  );
}

/** แตะแถวงานเข้า: อ่านเต็ม + ลงบอร์ด / ไม่เอาแล้ว · กดปุ่ม "ลงบอร์ด" บนแถว = ข้ามมาขั้นเลือกบอร์ดเลย */
export function InboxSheet({ ctl, open, canPlace, onClose }: { ctl: HomeCtl; open: { item: InboxItem; place: boolean } | null; canPlace: boolean; onClose: () => void }) {
  return open ? <InboxSteps key={open.item.id} ctl={ctl} item={open.item} direct={open.place} canPlace={canPlace} onClose={onClose} /> : null;
}
function InboxSteps({ ctl, item, direct, canPlace, onClose }: { ctl: HomeCtl; item: InboxItem; direct: boolean; canPlace: boolean; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const [placing, setPlacing] = useState(direct);
  const [board, setBoard] = useState<BoardRow | null>(null);
  const up = () => (direct ? onClose() : setPlacing(false));
  // ที่มาเป็นอีเมล/ฟอร์มอาจมีแท็ก HTML ⇒ แสดงเป็นข้อความล้วนเสมอ
  const note = item.note && /<\/?(p|br|div|strong|b|em|ul|ol|li|a|span|h\d)\b/i.test(item.note) ? plainOf(htmlToEditable(item.note).text) : (item.note ?? "");
  return (
    <KbSheet visible testID="kanban.inbox.sheet" onClose={onClose} onBack={placing ? (board ? () => setBoard(null) : up) : onClose}>
      {placing ? (
        <PlacePick
          ctl={ctl}
          title={t("placeTitle")}
          systemId={item.systemId}
          board={board}
          setBoard={setBoard}
          onBack={up}
          onPick={(to) => {
            ctl.store.place(item.id, to);
            onClose();
          }}
        />
      ) : (
        <>
          <Text accessibilityRole="header" style={[styles.h2, styles.itemT, { color: c.text }]}>
            {item.title}
          </Text>
          <Text style={[styles.s, { color: c.textDim }]}>{[sourceText(t, item), agoText(item.createdAt, ctl.now, lang)].filter(Boolean).join(" · ")}</Text>
          {note.trim() ? (
            <ScrollView style={[styles.list, styles.body]} showsVerticalScrollIndicator={false}>
              <Text style={[styles.bodyT, { color: c.text }]}>{note.trim()}</Text>
            </ScrollView>
          ) : null}
          <View style={styles.gap} />
          {canPlace ? <Opt testID="kanban.inbox.to-board" first title={t("toBoard")} go onPress={() => setPlacing(true)} /> : null}
          <Opt
            testID="kanban.inbox.dismiss"
            first={!canPlace}
            title={t("dismiss")}
            onPress={() => {
              ctl.store.dismiss(item.id);
              onClose();
            }}
          />
        </>
      )}
    </KbSheet>
  );
}

/** แถวตัวเลือก (.opt .lbl .mid) */
export function Field({ testID, label, value, first = true, onPress }: { first?: boolean; testID: string; label: string; value: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${value}`} style={[styles.opt, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Text style={[styles.lbl, { color: c.textDim }]}>{label}</Text>
      <Text style={[styles.val, { color: c.text }]} numberOfLines={1}>
        {value}
      </Text>
      <Icon name="chevron-right" size={18} color={c.textDim} />
    </Pressable>
  );
}
const Line = () => {
  const { c } = useTheme();
  return <View style={{ height: 1, backgroundColor: c.divider }} />;
};

function WhoPick({ ctl, to, value, onBack, onPick }: { ctl: HomeCtl; to: Place; value: Person | null; onBack: () => void; onPick: (p: Person | null) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [list, setList] = useState<Picked[]>(() => (ctl.me ? [ctl.me] : []));
  const [state, setState] = useState<"loading" | "ok" | string>("loading");
  const load = () => {
    setState("loading");
    ctl.assignable(to).then(
      (more) => {
        setList((l) => merge(l, more));
        setState("ok");
      },
      (e) => setState(kbLoadFail(e).text),
    );
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- โหลดครั้งเดียวต่อการเปิด
  useEffect(load, []);
  return (
    <>
      <SubHead title={t("assignTo")} onBack={onBack} />
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {list.map((p, i) => (
          <Choice key={p.userId} testID={`kanban.quick.who.${p.userId}`} first={i === 0} on={value?.userId === p.userId} lead={<Avatar name={p.name} />} title={p.userId === ctl.me?.userId ? t("meWord") : p.name} sub={p.role && ROLES[p.role] ? t(ROLES[p.role]!) : undefined} onPress={() => onPick({ userId: p.userId, name: p.name })} />
        ))}
        <Choice testID="kanban.quick.who.none" first={!list.length} on={!value} lead={<View style={[styles.none, { borderColor: c.divider }]} />} title={t("nobodyYet")} onPress={() => onPick(null)} />
        {state === "loading" ? <Loading testID="kanban.quick.who-loading" /> : state !== "ok" ? <Opt testID="kanban.quick.who-retry" first={false} title={state} sub={t("retry")} onPress={load} /> : null}
      </ScrollView>
    </>
  );
}

type Step = "main" | "place" | "due" | "who";
/** จดงาน: พิมพ์ → บันทึก · ที่เก็บเริ่มที่ใช้ล่าสุด (เปิดจากแท็บงานเข้า = งานเข้า)
 *  งานเข้าไม่มีกำหนดส่ง/ผู้รับผิดชอบ ⇒ สองแถวนี้มีเมื่อเลือกบอร์ดแล้ว · รายละเอียดเก็บในงานเข้าได้เมื่อเซิร์ฟเวอร์รับ (`canNote`) · ไม่รับและพิมพ์ไว้แล้วเปลี่ยนเป็นงานเข้า = ช่องยังอยู่ และบันทึกไม่ได้จนกว่าจะเลือกบอร์ดหรือลบออก */
export function QuickAddSheet({ ctl, open, start, onClose }: { ctl: HomeCtl; open: boolean; start: Place | null; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const pad = useSheetPad();
  const [step, setStep] = useState<Step>("main");
  const [title, setTitle] = useState("");
  const [picked, setTo] = useState<Place | null>(start);
  const to = usablePlace(picked, ctl.data.boards); // บอร์ดถูกเก็บ/หมดสิทธิ์แม้ระหว่างแผ่นเปิด = กลับไปงานเข้า
  const [board, setBoard] = useState<BoardRow | null>(null);
  /** undefined = ยังไม่ได้เลือกเอง ⇒ วันนี้ */
  const [due, setDue] = useState<string | null | undefined>(undefined);
  const [who, setWho] = useState<Person | null>(ctl.me);
  const [detail, setDetail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt] = useState(() => addAttempt(newKey));
  /** ครั้งที่เปิดแผ่นอยู่ (0 = ปิด) — คำตอบของครั้งก่อนห้ามปิดแผ่น/ล้างข้อความของครั้งนี้ */
  const visit = useRef(0);
  const visits = useRef(0);
  const typed = useRef("");
  typed.current = title.trim();
  const { me } = ctl;
  useEffect(() => {
    if (!open) return;
    visit.current = ++visits.current;
    setStep("main");
    setBoard(null);
    setError(null);
    if (!typed.current) reset();
    return () => {
      visit.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ตั้งค่าเริ่มตอนเปิดเท่านั้น
  }, [open]);
  const reset = () => {
    setTitle("");
    setTo(start);
    setDue(undefined);
    setWho(me);
    setDetail(null);
  };
  const text = title.trim();
  const dueAt = due === undefined ? isoAt(dayOfMs(ctl.now), 23, 59) : due; // 23:59 = ตั้งแค่วัน
  const task = newTaskOf(to, { title, dueAt, assigneeUserId: who?.userId ?? null, detail }, ctl.data.canNote);
  const submit = async () => {
    if (!text || busy || task === "titleOnly") return;
    const mine = visit.current;
    const same = JSON.stringify(task); // คีย์กันซ้ำผูกกับเนื้อหาทั้งใบ
    setBusy(true);
    setError(null);
    try {
      await ctl.add(to, task, attempt.keyFor(to?.columnId ?? "inbox", same));
      attempt.settled();
      if (typed.current === text) setTitle("");
      if (visit.current === mine) onClose();
    } catch (e) {
      attempt.settled(e);
      if (visit.current === mine) setError(kbErrorText(e));
      else if (statusOf(e) !== 403) ctl.fail(e); // ปิดแผ่นไปก่อนแล้ว — บอกบนแถบ
    } finally {
      setBusy(false);
    }
  };
  const main = () => {
    setBoard(null);
    setStep("main");
  };
  let body: ReactNode;
  if (step === "place") {
    body = (
      <PlacePick
        ctl={ctl}
        title={t("keepAt")}
        board={board}
        setBoard={setBoard}
        onInbox={() => {
          setTo(null);
          main();
        }}
        onBack={main}
        onPick={(x) => {
          setTo(x);
          main();
        }}
      />
    );
  } else if (step === "due") {
    body = <DuePick cur={dueAt} onSave={setDue} onClose={main} />;
  } else if (step === "who" && to) {
    body = (
      <WhoPick
        ctl={ctl}
        to={to}
        value={who}
        onBack={main}
        onPick={(p) => {
          setWho(p);
          main();
        }}
      />
    );
  } else {
    body = (
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
          {t("quickAdd")}
        </Text>
        <TextInput
          testID="kanban.quick.title"
          accessibilityLabel={t("addPlaceholder")}
          value={title}
          onChangeText={setTitle}
          autoFocus={!title}
          maxLength={300}
          placeholder={t("addPlaceholder")}
          placeholderTextColor={c.placeholder}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          style={[styles.field, { color: c.text, borderColor: c.accent }]}
        />
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Field testID="kanban.quick.place" label={t("keepAt")} value={to ? `${to.boardName} · ${to.columnName}` : t("tabInbox")} onPress={() => setStep("place")} />
          {to ? (
            <>
              <Line />
              <Field testID="kanban.quick.due" label={t("due")} value={dueAt ? dueText(dueAt, ctl.now, lang) : t("noDueYet")} onPress={() => setStep("due")} />
              <Line />
              <Field testID="kanban.quick.who" label={t("assignTo")} value={who ? (who.userId === me?.userId ? t("meWord") : who.name) : t("nobodyYet")} onPress={() => setStep("who")} />
            </>
          ) : null}
          {detail === null && (to || ctl.data.canNote) ? (
            <Pressable testID="kanban.quick.more" onPress={() => setDetail("")} accessibilityRole="button" style={styles.moreHit}>
              <Text style={[styles.more, { color: c.text }]}>{t("moreDetail")}</Text>
            </Pressable>
          ) : null}
          {detail !== null && (to || ctl.data.canNote || detail.trim()) ? (
            <TextInput testID="kanban.quick.detail" accessibilityLabel={t("detail")} value={detail} onChangeText={setDetail} autoFocus={!detail} multiline textAlignVertical="top" maxLength={20000} placeholder={t("detail")} placeholderTextColor={c.placeholder} style={[styles.area, { color: c.text, borderColor: c.divider }]} />
          ) : null}
        </ScrollView>
        {task === "titleOnly" ? (
          <Text testID="kanban.quick.title-only" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
            {t("titleOnly")}
          </Text>
        ) : null}
        {error ? (
          <Text testID="kanban.quick.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
            {error}
          </Text>
        ) : null}
        {/* op: cards.create / inbox.quickAdd */}
        <View style={styles.cta}>
          <CtaButton flat testID="kanban.quick.save" label={busy ? t("saving") : t("save")} disabled={!text || busy || task === "titleOnly"} onPress={() => void submit()} />
        </View>
        {to && !detail?.trim() ? <Text style={[styles.note, { color: c.textDim }]}>{t("quickNote")}</Text> : null}
      </KeyboardFrame>
    );
  }
  return (
    <KbSheet visible={open} testID="kanban.quick.sheet" onClose={onClose} onBack={step === "main" ? onClose : board ? () => setBoard(null) : main}>
      {body}
    </KbSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  sub: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -12, paddingBottom: 6 },
  subT: { flex: 1, paddingTop: 0, paddingBottom: 0 },
  itemT: { paddingBottom: 2 },
  list: { flexGrow: 0, flexShrink: 1 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { fontSize: 16, lineHeight: 23 },
  s: { fontSize: 14, lineHeight: 20 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  val: { flex: 1, fontSize: 16, lineHeight: 23, fontWeight: "600" },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  body: { maxHeight: 260, marginTop: 10 },
  bodyT: { fontSize: 16, lineHeight: 23 },
  gap: { height: 8 },
  field: { borderWidth: 1.5, borderRadius: 16, height: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600", marginBottom: 6 },
  moreHit: { minHeight: 44, marginTop: -8, alignSelf: "flex-start", justifyContent: "flex-end" },
  more: { fontSize: 15, lineHeight: 21, fontWeight: "600", textDecorationLine: "underline" },
  area: { minHeight: 96, maxHeight: 180, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12, fontSize: 16, lineHeight: 23, marginTop: 6 },
  err: { fontSize: 16, lineHeight: 22, paddingTop: 10 },
  cta: { marginTop: 14 },
  none: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5 },
});
