// จอการ์ดงาน (แบบ Card.png · Comments.png · Files.png · ฝั่งขวาของ TabTasks.png) — เนื้อจออย่างเดียว · แผ่นล่างอยู่ใน cardSheets.tsx (ต้องวางนอก AiryScreen)
//   ผู้ดูอย่างเดียว / การ์ดในคลัง: อ่านได้ครบ ตัวควบคุมแก้ไม่แสดงเลย · 🔴 รายละเอียดเป็นข้อความล้วน ไม่เรนเดอร์ HTML (CONTRACT 8.1)
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { Files } from "./CardFiles";
import { blindMirror, type CardComment, type CardData, type Checklist, type Step } from "./cardStore";
import { dotColor, lateColors } from "./colors";
import type { Kept } from "./drafts";
import { dueChip, dueText, whenText } from "./due";
import { fieldText } from "./fieldValue";
import { initialOf } from "./model";
import { dayOfIso, shortDate } from "@/src/lib/cal-date";
import { remindSay, repeatText } from "./repeat";
import { commentParts, plainOf } from "./richtext";
import { SHELVED_BAR, ShelfBars, ShelvedNote } from "./Shelved";
import { UndoBar } from "./sheets";
import { useKbT } from "./strings";
import { KbTopBar } from "./TopBar";
import { KbLoadError, PlainIconBtn, TOAST_BOTTOM } from "./ui";
import type { CardCtl } from "./useCard";
import { useShelf } from "./useShelf";

/** แถบข้อความห่างจากแถบพิมพ์ · ท้ายเนื้อหาปกติ */
const BAR_GAP = 10;
const PAGE_END = 24;

/** ช่องพิมพ์ในที่: ส่งเมื่อกดเสร็จบนคีย์บอร์ด ออกจากช่อง หรือถูกถอดจากจอ — ครั้งเดียวต่อข้อความ · `saved` = ค่าที่ถือว่าไม่ต้องส่ง */
function useCommit(initial: string, commit: (text: string) => void, /** ข้อความที่ไม่ต้องส่ง · null = ส่งเสมอ */ saved: string | null = initial) {
  const [text, setText] = useState(initial);
  const ref = useRef({ text, commit, sent: saved });
  ref.current.text = text;
  ref.current.commit = commit;
  const flush = () => {
    const r = ref.current;
    if (r.text === r.sent) return;
    r.sent = r.text;
    r.commit(r.text);
  };
  const last = useRef(flush);
  last.current = flush;
  useEffect(() => () => last.current(), []);
  const reset = () => {
    ref.current.sent = ref.current.text = ""; // ออกจากช่องก่อนวาดใหม่ ห้ามเพิ่มซ้ำ
    setText("");
  };
  return { text, setText, flush, reset };
}

export function Tick({ done }: { done: boolean }) {
  const { c } = useTheme();
  return <View style={[styles.tick, done ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: c.textDim }]}>{done ? <Icon name="check" size={16} color={c.onAccent} /> : null}</View>;
}

export function Avatar({ name }: { name: string }) {
  const { c } = useTheme();
  return (
    <View style={[styles.av, { backgroundColor: c.chip.bg }]}>
      <Text style={[styles.avT, { color: c.text }]}>{initialOf(name)}</Text>
    </View>
  );
}

function List({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[styles.list, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow), style]}>{children}</View>;
}

/** ข้อความที่พิมพ์แล้วส่งไม่สำเร็จ: ยังอยู่ แตะเพื่อทำต่อ · x = ไม่เอาแล้ว */
function Unsaved({ testID, line, text, hint, copy = false, onPress, onDrop }: { /** กดค้างเพื่อคัดลอก (ไม่ใช่ปุ่ม) */ copy?: boolean; testID: string; /** อยู่ในรายการขั้นตอน · "line" = มีเส้นคั่นข้างบน */ line?: "first" | "line"; text: string; hint: string; onPress?: () => void; onDrop: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={[styles.unsaved, line && styles.unsavedRow, line === "line" && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Pressable testID={testID} disabled={!onPress} onPress={onPress} accessibilityRole={copy ? "text" : "button"} accessibilityLabel={`${text} ${hint}`} style={styles.unsavedIn}>
        <View style={styles.ck}>
          <Icon name="alert-circle" size={22} color={c.status.fail} />
        </View>
        <View style={styles.mid}>
          <Text selectable={copy} style={[styles.t, { color: c.text }]}>{text}</Text>
          <Text style={[styles.s, { color: c.status.fail }]}>{hint}</Text>
        </View>
      </Pressable>
      <PlainIconBtn testID={`${testID}-drop`} icon="x" label={t("dropTyped")} onPress={onDrop} />
    </View>
  );
}

/** แถวข้อมูล (.row.pad .lbl) · ไม่ส่ง onPress = อ่านอย่างเดียว ไม่มีลูกศร */
function Field({ label, first, testID, spoken, onPress, children }: { label: string; first?: boolean; testID: string; spoken: string; onPress?: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const all = { testID, accessible: true, accessibilityLabel: `${label} ${spoken}`, style: [styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }] };
  const body = (
    <>
      <Text style={[styles.lbl, { color: c.textDim }]}>{label}</Text>
      <View style={styles.mid}>{children}</View>
    </>
  );
  // อ่านอย่างเดียวไม่ใช่ปุ่มที่ปิดใช้ — โปรแกรมอ่านจอต้องไม่พูดว่า "ปิดใช้"
  if (!onPress) return <View {...all}>{body}</View>;
  return (
    <Pressable {...all} onPress={onPress} accessibilityRole="button">
      {body}
      <Icon name="chevron-right" size={18} color={c.textDim} />
    </Pressable>
  );
}

/** `full` = จอเต็มของการ์ดเอง (`onClose` = ย้อนกลับ) · ไม่ส่ง = แผงในจออื่น (`onClose` = ปิดแผง) */
export function CardBody({ ctl, wide, full = false, onClose }: { ctl: CardCtl; wide: boolean; full?: boolean; onClose: () => void }) {
  const { pane, setPane, data } = ctl;
  const shelf = useShelf({ tenantId: ctl.tenantId, sys: ctl.systemId, list: false }); // บอร์ดของการ์ดอยู่ในคลัง: กู้จากที่นี่ได้
  const shelved = data?.shelved;
  // ปุ่มย้อนของ Android: หน้าย่อย → การ์ด → ปิดการ์ด
  const back = useRef(onClose);
  back.current = pane === "card" || shelved ? onClose : () => setPane("card");
  // เฉพาะเมื่อจอนี้อยู่ข้างหน้า: โซนอื่นทับอยู่ จอเดิมยังติดตั้งอยู่ข้างหลัง ห้ามแย่งปุ่มย้อน
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  const insets = useSafeAreaInsets();
  // แถบข้อความลอยเหนือแถบพิมพ์: เนื้อหาเผื่อท้ายเท่าความสูงแถบ เลื่อนพ้นได้ · แถบหาย = กลับเท่าเดิม
  const [barH, setBarH] = useState(0);
  const lift = ctl.bar && data?.can.comment && !shelved ? barH + BAR_GAP : 0;
  return (
    <KeyboardFrame inSheet={false} bottomInset={insets.bottom} style={styles.fill}>
      {data && shelved ? (
        <>
          <KbTopBar quiet screen="card" title={data.card.boardName} wide={wide} onBack={onClose} />
          <ShelvedNote board={{ id: data.card.boardId, name: data.card.boardName, systemId: ctl.systemId ?? "" }} restore={shelved.restore} ctl={shelf} onRefresh={ctl.reload} onLeave={full ? undefined : onClose} />
        </>
      ) : data && pane === "comments" ? (
        <Comments ctl={ctl} data={data} wide={wide} lift={lift} />
      ) : data && pane === "files" ? (
        <Files ctl={ctl} data={data} wide={wide} />
      ) : (
        <Main ctl={ctl} data={data} wide={wide} lift={lift} onClose={onClose} />
      )}
      {data && !shelved ? <Foot ctl={ctl} data={data} wide={wide} onBar={setBarH} /> : null}
      {shelved || !ctl.bar ? (
        // กู้แล้วแถบอยู่ต่อเหนือแถบพิมพ์ · แถบของการ์ดเองมา = แถบนั้นแทน
        <ShelfBars ctl={shelf} bottom={shelved ? SHELVED_BAR : 110} onOpen={() => {}}>
          {shelved ? <UndoBar stacked screen="card" bar={ctl.bar} canUndo={false} onUndo={() => {}} onClose={() => ctl.closeBar()} wide={false} bottom={0} /> : null}
        </ShelfBars>
      ) : null}
    </KeyboardFrame>
  );
}

function Main({ ctl, data, wide, lift, onClose }: { ctl: CardCtl; data: CardData | null; wide: boolean; /** แถบข้อความบังท้ายจออยู่เท่าไร */ lift: number; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const { openSheet, store } = ctl;
  const [typing, setTyping] = useState(false); // กำลังแก้ชื่อ
  // ข้อความของช่องที่เพิ่งหายไปจากการ์ดอยู่เกือบท้ายจอ ⇒ เลื่อนไปให้เห็นพ้นแถบ (รอให้เผื่อท้ายก่อน)
  const scroll = useRef<ScrollView>(null);
  const lost = data?.unsent.lost?.length ?? 0;
  const seen = useRef(lost);
  const show = useRef(false);
  if (lost > seen.current) show.current = true;
  seen.current = lost;
  useEffect(() => {
    if (!show.current || !lift) return;
    const h = setTimeout(() => {
      show.current = false;
      scroll.current?.scrollToEnd({ animated: true });
    }, 60);
    return () => clearTimeout(h);
  }, [lift, lost]);
  if (!data) {
    return (
      <>
        <KbTopBar quiet screen="card" title="" wide={wide} onBack={onClose} />
        <View style={styles.state}>{ctl.error ? <KbLoadError testID="kanban.card.load-error" fail={ctl.error} onRetry={ctl.retry} /> : <Loading testID="kanban.card.loading" />}</View>
      </>
    );
  }
  const { card, can, columns, now, unsent } = data;
  const col = columns.find((x) => x.id === card.columnId)?.name ?? "";
  const doneBtn = card.completedAt ? can.move : can.complete; // ไม่มีคอลัมน์งานเสร็จ = แตะแล้วบอกทาง (noDoneColumn)
  const blind = blindMirror(card);
  const late = card.completedAt ? null : dueChip(card.dueAt, null, now, lang);
  const isLate = late?.tone === "late";
  const due = card.dueAt ? `${dueText(card.dueAt, now, lang)}${isLate ? ` · ${late.text.replace(/ /g, "\u00a0")}` : ""}` : "";
  const labelRows = card.labels.map((name) => ({ name, color: [...ctl.labels, ...(card.tags ?? [])].find((l) => l.name === name)?.color }));
  const hint = (text: string) => <Text style={[styles.val, { color: c.textDim }]}>{text}</Text>;
  const rows: ((first: boolean) => ReactNode)[] = [];
  if (!blind && (card.people.length || can.people)) {
    const names = card.people.map((p) => p.name).join(" ");
    rows.push((first) => (
      <Field key="p" first={first} testID="kanban.card.people" label={t("people")} spoken={names || t("nobody")} onPress={can.people ? () => openSheet("people") : undefined}>
        {card.people.length ? (
          <View style={styles.wrap}>
            {card.people.map((p) => (
              <Avatar key={p.userId} name={p.name} />
            ))}
          </View>
        ) : (
          hint(t("nobody"))
        )}
      </Field>
    ));
  }
  // เตือน: เฉพาะเมื่อยังจะเตือนจริง (มีกำหนดส่ง ยังไม่เสร็จ) · ทำซ้ำ: กฎยังอยู่แม้ไม่มีกำหนดส่ง แต่เซิร์ฟเวอร์ไม่ทำงาน
  const marks: { id: string; icon: "bell" | "repeat" | "calendar"; text: string }[] = [
    ...(card.startAt ? [{ id: "start", icon: "calendar" as const, text: t("startMark", { d: shortDate(dayOfIso(card.startAt), lang) }) }] : []),
    ...(card.dueAt && !card.completedAt && typeof card.remind === "number" ? [{ id: "remind", icon: "bell" as const, text: remindSay(card.remind, lang) }] : []),
    ...(card.bornFrom ? [{ id: "born", icon: "repeat" as const, text: card.bornFrom.title ? t("bornFrom", { title: card.bornFrom.title }) : t("bornFromHidden") }] : card.rule ? [{ id: "repeat", icon: "repeat" as const, text: card.dueAt ? repeatText(card.rule, lang) : t("repeatPaused", { x: repeatText(card.rule, lang) }) }] : []),
  ];
  if (due || can.edit || marks.length) {
    rows.push((first) => (
      <Field key="d" first={first} testID="kanban.card.due" label={t("due")} spoken={[due || t("noDue"), ...marks.map((m) => (m.id === "start" ? m.text : `${t(m.icon === "bell" ? "remindRow" : "repeatRow")} ${m.text}`))].join(" · ")} onPress={can.edit ? () => openSheet("due") : undefined}>
        {due ? <Text style={[styles.t, { color: isLate ? lateColors(c).fg : c.text }]}>{due}</Text> : hint(t("noDue"))}
        {marks.map((m) => (
          <View key={m.id} testID={`kanban.card.mark.${m.id}`} style={styles.mark}>
            <View style={styles.markI}>
              <Icon name={m.icon} size={16} color={c.textDim} />
            </View>
            <Text style={[styles.val, styles.shrink, { color: c.textDim }]} numberOfLines={2}>
              {m.text}
            </Text>
          </View>
        ))}
      </Field>
    ));
  }
  if (!blind && (labelRows.length || (can.label && ctl.labels.length))) {
    rows.push((first) => (
      <Field key="l" first={first} testID="kanban.card.labels" label={t("labelRow")} spoken={card.labels.join(" ") || t("noLabel")} onPress={can.label ? () => openSheet("labels") : undefined}>
        {labelRows.length ? (
          <View style={styles.wrap}>
            {labelRows.map((l) => (
              <View key={l.name} style={[styles.chip, { borderColor: c.divider }]}>
                <View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} />
                <Text style={[styles.chipT, { color: c.text }]} numberOfLines={1}>
                  {l.name}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          hint(t("noLabel"))
        )}
      </Field>
    ));
  }
  if (card.text || can.edit || unsent.detail) {
    // แก้ได้ = บรรทัดเดียว แตะเพื่ออ่านเต็มและแก้ · อ่านอย่างเดียว = แสดงเต็มตรงนี้เลย
    const plain = plainOf(card.text);
    rows.push((first) => (
      <Field key="t" first={first} testID="kanban.card.detail" label={t("detail")} spoken={unsent.detail ? (can.edit ? t("unsavedEdit") : `${t("unsaved")} ${unsent.detail.text}`) : plain || t("noDetail")} onPress={can.edit ? () => openSheet("detail") : undefined}>
        {unsent.detail ? (
          <Text testID="kanban.card.detail-unsaved" selectable={!can.edit} style={[styles.val, { color: c.status.fail }]}>
            {can.edit ? t("unsavedEdit") : `${t("unsaved")}\n${unsent.detail.text}`}
          </Text>
        ) : (
          <Text selectable={!can.edit} style={[styles.val, { color: c.textDim }]} numberOfLines={can.edit ? 1 : undefined}>
            {can.edit ? plain.replace(/\s*\n\s*/g, " ") || t("noDetail") : plain}
          </Text>
        )}
      </Field>
    ));
  }
  return (
    <>
      <KbTopBar
        quiet
        screen="card"
        title={card.boardName}
        wide={wide}
        onBack={onClose}
        right={
          <>
            {can.move ? (
              // แผ่น "ย้ายการ์ดไปที่" (op: cards.move)
              <Pressable testID="kanban.card.column" onPress={() => openSheet("move")} accessibilityRole="button" accessibilityLabel={t("inColumn", { col })} style={styles.colHit}>
                <View style={[styles.col, { backgroundColor: c.chip.bg }]}>
                  <Text style={[styles.colT, { color: c.text }]} numberOfLines={1}>
                    {col}
                  </Text>
                  <Icon name="chevron-down" size={18} color={c.text} />
                </View>
              </Pressable>
            ) : (
              <Text style={[styles.colT, styles.colRead, { color: c.textDim }]} numberOfLines={1}>
                {col}
              </Text>
            )}
            {can.menu ? <PlainIconBtn testID="kanban.card.menu" icon="more-horizontal" label={t("cardMenu")} onPress={() => openSheet("menu")} /> : null}
          </>
        }
      />
      <ScrollView ref={scroll} testID="kanban.card.scroll" style={styles.fill} contentContainerStyle={[wide ? styles.pageWide : styles.page, { paddingBottom: PAGE_END + lift }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.titleRow}>
          {doneBtn ? (
            // op: cards.complete · กดซ้ำ = cards.move กลับที่เดิม
            <Pressable testID="kanban.card.done" onPress={() => (store?.toggleDone() === "pick" ? openSheet("move") : undefined)} accessibilityRole="checkbox" accessibilityState={{ checked: !!card.completedAt }} accessibilityLabel={t(card.completedAt ? "markUndone" : "markDone")} style={styles.ck}>
              <Tick done={!!card.completedAt} />
            </Pressable>
          ) : card.completedAt ? (
            <View accessible accessibilityLabel={dueChip(null, card.completedAt, now, lang)?.text} style={styles.ck}>
              <Tick done />
            </View>
          ) : (
            <View style={styles.noCk} />
          )}
          <Title title={card.title} kept={unsent.title} on={typing && can.edit} setOn={setTyping} wide={wide} editable={can.edit} onSave={(x, was) => store?.rename(x, was)} />
        </View>
        {unsent.title && !typing ? (
          <Unsaved testID="kanban.card.title-unsaved" text={unsent.title.text} hint={t(can.edit ? "unsavedEdit" : "unsaved")} onPress={can.edit ? () => setTyping(true) : undefined} onDrop={() => store?.discard("title")} />
        ) : null}
        {rows.length ? <List>{rows.map((r, i) => r(i === 0))}</List> : null}
        <Steps ctl={ctl} data={data} />
        <MoreInfo ctl={ctl} data={data} />
        <More ctl={ctl} data={data} />
      </ScrollView>
    </>
  );
}

/** ชื่อการ์ด — แตะ = แก้ในที่ (op: cards.update เมื่อออกจากช่อง) */
function Title({ title, kept, on, setOn, wide, editable, onSave }: { title: string; /** ที่พิมพ์ไว้แต่ยังไม่ได้บันทึก */ kept: Kept | null; on: boolean; setOn: (on: boolean) => void; wide: boolean; editable: boolean; onSave: (t: string, was: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const st = [styles.big, wide && styles.bigWide, { color: c.text }];
  if (on) return <TitleInput title={title} kept={kept} style={st} onSave={onSave} onDone={() => setOn(false)} />;
  if (!editable) {
    return (
      <View testID="kanban.card.title" accessible accessibilityRole="header" accessibilityLabel={title} style={styles.fill}>
        <Text style={st}>{title}</Text>
      </View>
    );
  }
  return (
    <Pressable testID="kanban.card.title" onPress={() => setOn(true)} accessibilityRole="button" accessibilityLabel={title} accessibilityHint={t("editTitle")} style={styles.fill}>
      <Text style={st}>{title}</Text>
    </Pressable>
  );
}
/** จำชื่อตอนเริ่มแก้ไว้ — ชื่อบนการ์ดเปลี่ยนระหว่างพิมพ์ ช่องนี้ต้องไม่ถูกถอดหรือส่งข้อความครึ่ง ๆ */
function TitleInput({ title, kept, style, onSave, onDone }: { title: string; kept: Kept | null; style: object; onSave: (t: string, was: string) => void; onDone: () => void }) {
  const t = useKbT();
  const [was] = useState(kept?.was ?? title);
  const f = useCommit(kept?.text ?? title, (x) => onSave(x, was), kept ? null : title); // แก้จากข้อความค้าง: พิมพ์กลับเป็นชื่อเดิมก็ต้องให้ store ตัดสิน (ที่ค้างอาจลงไปแล้ว)
  return (
    <TextInput
      testID="kanban.card.title-input"
      accessibilityLabel={t("editTitle")}
      autoFocus
      multiline
      submitBehavior="blurAndSubmit"
      blurOnSubmit // ตัวจำลองเว็บรู้จักแต่ชื่อเดิม
      returnKeyType="done"
      scrollEnabled={false}
      maxLength={300}
      value={f.text}
      onChangeText={(v) => f.setText(v.replace(/\n/g, " "))}
      onBlur={() => {
        f.flush();
        onDone();
      }}
      style={[style, styles.titleIn]}
    />
  );
}

function Steps({ ctl, data }: { ctl: CardCtl; data: CardData }) {
  const { c } = useTheme();
  const t = useKbT();
  /** ชุดที่กำลังเพิ่มข้อ ("" = ยังไม่มีชุด) */
  const [adding, setAdding] = useState<string | null>(null);
  const { card, can } = data;
  const asked = useRef(ctl.stepAsk);
  const firstList = card.checklists[0]?.id ?? "";
  useEffect(() => {
    if (asked.current === ctl.stepAsk) return;
    asked.current = ctl.stepAsk;
    setAdding(firstList);
  }, [ctl.stepAsk, firstList]);
  const unsent = data.unsent.steps;
  const lists: (Checklist | null)[] = card.checklists.length ? card.checklists : can.steps || unsent.length ? [null] : [];
  return (
    <>
      {lists.map((l, i) => {
        const items = l?.items ?? [];
        const mine = unsent.filter((s) => s.listId === l?.id || (i === 0 && !card.checklists.some((x) => x.id === s.listId)));
        const open = can.steps && (adding === (l?.id ?? "") || (adding !== null && lists.length === 1));
        if (!items.length && !mine.length && !can.steps) return null;
        const add = () => setAdding(l?.id ?? "");
        return (
          <View key={i}>
            <View style={styles.sec}>
              <Text accessibilityRole="header" style={[styles.secT, styles.shrink, { color: c.textDim }]} numberOfLines={1}>
                {l?.title || t("steps")}
              </Text>
              {items.length ? <Text style={[styles.secT, { color: c.textDim }]}>{t("progress", { n: items.filter((s) => s.done).length, total: items.length })}</Text> : null}
              <View style={styles.fill} />
              {can.steps && items.length && !open ? (
                <Pressable testID={`kanban.card.step-add.${i}`} onPress={add} accessibilityRole="button" accessibilityLabel={t("addStepFull")} style={styles.addHit}>
                  <Icon name="plus" size={18} color={c.text} />
                  <Text style={[styles.secT, { color: c.text }]}>{t("addStep")}</Text>
                </Pressable>
              ) : null}
            </View>
            <List>
              {items.map((s, j) => (
                <StepRow key={j} step={s} first={j === 0} canEdit={can.steps} onTick={() => ctl.store?.tick(s.id, !s.done)} onRemove={() => ctl.store?.removeStep(s.id)} />
              ))}
              {mine.map((s, j) => (
                <Unsaved key={s.id} testID="kanban.card.step-unsaved" line={items.length || j ? "line" : "first"} text={s.text} hint={t(can.steps ? "unsavedRetry" : "unsaved")} onPress={can.steps ? () => ctl.store?.retryStep(s.id, t("steps")) : undefined} onDrop={() => ctl.store?.discard(s.id)} />
              ))}
              {open ? (
                <StepInput first={!items.length && !mine.length} onAdd={(text) => ctl.store?.addStep(l?.id ?? null, text, t("steps"))} onDone={() => setAdding(null)} />
              ) : !items.length && can.steps ? (
                <Pressable testID={`kanban.card.step-add.${i}`} onPress={add} accessibilityRole="button" style={[styles.row, styles.stepRow]}>
                  <View style={styles.ck}>
                    <Icon name="plus" size={22} color={c.text} />
                  </View>
                  <Text style={[styles.step, { color: c.text }]}>{t("addStepFull")}</Text>
                </Pressable>
              ) : null}
            </List>
            {open && items.length ? <Text style={[styles.note, { color: c.textDim }]}>{t("stepNote")}</Text> : null}
            {blindMirror(card) && can.edit ? <Text style={[styles.note, { color: c.textDim }]}>{t("mirrorSteps")}</Text> : null}
          </View>
        );
      })}
    </>
  );
}

/** แตะทั้งแถว = ติ๊ก (op: checklist-items.update) · กดค้าง = ลบ มีย้อนกลับ (op: checklist-items.delete) */
function StepRow({ step, first, canEdit, onTick, onRemove }: { step: Step; first: boolean; canEdit: boolean; onTick: () => void; onRemove: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const all = { testID: `kanban.card.step.${step.id}`, accessible: true, accessibilityRole: "checkbox" as const, accessibilityState: { checked: step.done }, accessibilityLabel: step.text, style: [styles.row, styles.stepRow, !first && { borderTopWidth: 1, borderTopColor: c.divider }] };
  const body = (
    <>
      <View style={styles.ck}>
        <Tick done={step.done} />
      </View>
      <Text style={[styles.step, { color: step.done ? c.textDim : c.text }, step.done && styles.strike]}>{step.text}</Text>
    </>
  );
  if (!canEdit) return <View {...all}>{body}</View>;
  return (
    <Pressable {...all} onPress={onTick} onLongPress={onRemove} accessibilityActions={[{ name: "delete", label: t("removeStep") }]} onAccessibilityAction={(e) => (e.nativeEvent.actionName === "delete" ? onRemove() : undefined)}>
      {body}
    </Pressable>
  );
}

function StepInput({ first, onAdd, onDone }: { first: boolean; onAdd: (text: string) => void; onDone: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const f = useCommit("", onAdd);
  return (
    <View style={[styles.row, styles.stepRow, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.ck}>
        <Tick done={false} />
      </View>
      <TextInput
        testID="kanban.card.step-input"
        accessibilityLabel={t("addStepFull")}
        autoFocus
        submitBehavior="submit"
        blurOnSubmit={false}
        returnKeyType="next"
        maxLength={500}
        placeholder={t("stepPlaceholder")}
        placeholderTextColor={c.placeholder}
        value={f.text}
        onChangeText={f.setText}
        onSubmitEditing={() => {
          // เพิ่มแล้วพิมพ์ข้อถัดไปต่อได้เลย
          f.flush();
          f.reset();
        }}
        onBlur={() => {
          f.flush();
          onDone();
        }}
        style={[styles.step, styles.stepIn, { color: c.text }]}
      />
    </View>
  );
}

/** ช่องข้อมูลเพิ่มเติมของบอร์ด (K7g) — บอร์ดไม่มีช่อง = ไม่มีส่วนนี้ · ผู้ดู = อ่านอย่างเดียว · แตะ = แผ่นกรอกตามชนิด (fieldSheets.tsx · op: cards.fields.set) */
function MoreInfo({ ctl, data }: { ctl: CardCtl; data: CardData }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const fields = data.card.fields ?? [];
  const lost = data.unsent.lost ?? []; // พิมพ์แล้วแต่ช่องไม่อยู่บนการ์ดนี้แล้ว: ให้คัดลอก
  if (!fields.length && !lost.length) return null;
  return (
    <View testID="kanban.card.fields">
      <View style={styles.sec}>
        <Text accessibilityRole="header" style={[styles.secT, { color: c.textDim }]}>
          {t("moreInfo")}
        </Text>
      </View>
      <List>
        {fields.map((f, i) => {
          const text = fieldText(f, lang);
          const edit = data.can.fields && f.kind !== null;
          const empty = text === "—";
          const kept = ctl.keptField(f.id) !== null; // พิมพ์แล้วบันทึกไม่สำเร็จ
          return (
            <Field key={f.id} first={i === 0} testID={`kanban.card.field.${f.id}`} label={f.name} spoken={kept ? t(edit ? "unsavedEdit" : "unsaved") : empty ? t("fieldEmpty") : text} onPress={edit ? () => ctl.openSheet("field", f.id) : undefined}>
              <Text selectable={!edit} numberOfLines={edit ? 3 : undefined} style={[empty ? styles.val : styles.t, styles.tall, { color: empty ? c.textDim : c.text }]}>
                {text}
              </Text>
              {kept ? <Text style={[styles.val, { color: c.status.fail }]}>{t(edit ? "unsavedEdit" : "unsaved")}</Text> : null}
            </Field>
          );
        })}
        {lost.map((x, i) => (
          <Unsaved key={x.id} testID="kanban.card.lost-field" line={fields.length || i ? "line" : "first"} text={x.text} hint={t("fieldLost", { name: x.name })} copy onDrop={() => ctl.store?.dropLost(x.id)} />
        ))}
      </List>
    </View>
  );
}

/** ไฟล์แนบ/ความเห็น — ไฟล์: ยังไม่มีก็แสดงถ้าแนบได้ · ความเห็น: มีเมื่อไหร่ค่อยแสดง (ช่องเขียนอยู่ล่างจอแล้ว) */
function More({ ctl, data }: { ctl: CardCtl; data: CardData }) {
  const { c } = useTheme();
  const t = useKbT();
  const rows = [
    { pane: "files" as const, name: t("files"), n: data.card.files.length, text: data.uploads.some((u) => !u.busy) ? t("unsaved") : data.uploads.length ? t("uploading") : data.card.files.length ? t("fileCount", { n: data.card.files.length }) : t("noFiles"), show: data.can.attach || data.uploads.length > 0 },
    { pane: "comments" as const, name: t("comments"), n: data.card.comments.length, text: t("commentCount", { n: data.card.comments.length }), show: false },
  ].filter((r) => r.n > 0 || r.show);
  if (!rows.length) return null;
  return (
    <List style={styles.more}>
      {rows.map((r, i) => (
        <Pressable key={r.pane} testID={`kanban.card.${r.pane}`} onPress={() => ctl.setPane(r.pane)} accessibilityRole="button" style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
          <Text style={[styles.t, styles.fill, { color: c.text }]}>{r.name}</Text>
          <Text style={[styles.val, { color: c.textDim }]}>{r.text}</Text>
          <Icon name="chevron-right" size={18} color={c.textDim} />
        </Pressable>
      ))}
    </List>
  );
}

/** กล่องความเห็น · `onMenu` = แก้/ลบได้ ⇒ กดค้างเปิดเมนู (ปุ่ม ⋯ ในกล่องทำอย่างเดียวกัน) */
function Message({ label, onMenu, children }: { label: string; onMenu?: () => void; children: ReactNode }) {
  const { c } = useTheme();
  const t = useKbT();
  const box = [styles.msg, onMenu && styles.msgMenu, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)];
  if (!onMenu) {
    return (
      <View accessible style={box}>
        {children}
      </View>
    );
  }
  return (
    <Pressable testID="kanban.comments.mine" onLongPress={onMenu} accessibilityLabel={label} accessibilityActions={[{ name: "menu", label: t("commentMenu") }]} onAccessibilityAction={onMenu} style={box}>
      {children}
    </Pressable>
  );
}

function Comments({ ctl, data, wide, lift }: { ctl: CardCtl; data: CardData; wide: boolean; lift: number }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const ref = useRef<ScrollView>(null);
  const list = [...data.card.comments].reverse(); // แบบ: ล่าสุดอยู่บน
  const newest = list[0]?.id;
  // เลื่อนขึ้นบนสุดเฉพาะที่เราเพิ่งส่ง — ของคนอื่นเข้ามาระหว่างอ่าน ห้ามพาหลุดที่
  useEffect(() => {
    if (newest?.startsWith("tmp-")) ref.current?.scrollTo({ y: 0, animated: true });
  }, [newest]);
  const hint = list.some((x) => x.may?.drop && x.userId !== ctl.me?.userId) ? ("commentHintAdmin" as const) : list.some((x) => x.may?.edit) ? ("commentHint" as const) : list.some((x) => x.may?.drop) ? ("commentHintDrop" as const) : null;
  const who = (x: CardComment) => (x.by === "assistant" ? t("byAssistant") : x.by === "rule" ? t("byRule") : x.name);
  return (
    <>
      <KbTopBar screen="comments" title={t("comments")} wide={wide} onBack={() => ctl.setPane("card")} />
      <ScrollView ref={ref} testID="kanban.comments.list" style={styles.fill} contentContainerStyle={[wide ? styles.pageWide : styles.page, { paddingBottom: PAGE_END + lift }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {list.length ? null : <Text style={[styles.note, { color: c.textDim }]}>{t("noComments")}</Text>}
        {list.map((x) => (
          <Message key={x.id} label={`${who(x)} ${whenText(x.at, data.now, lang)} ${commentParts(x.body).map((p) => p.text).join("")}`} onMenu={x.may?.edit || x.may?.drop ? () => ctl.openSheet("comment", x.id) : undefined}>
            <View style={[styles.who, (x.may?.edit || x.may?.drop) && styles.whoMenu]}>
              <Avatar name={who(x)} />
              <Text style={[styles.whoN, { color: c.text }]} numberOfLines={1}>
                {who(x)}
              </Text>
              <Text style={[styles.s, styles.when, { color: c.textDim }]} numberOfLines={2}>
                {[whenText(x.at, data.now, lang), x.busy ? t("commentSaving") : x.edited ? t("commentEdited") : ""].filter(Boolean).join(" · ")}
              </Text>
              {x.may?.edit || x.may?.drop ? <PlainIconBtn testID={`kanban.comments.menu.${x.id}`} icon="more-horizontal" label={t("commentMenu")} onPress={() => ctl.openSheet("comment", x.id)} /> : null}
            </View>
            <Text selectable={!(x.may?.edit || x.may?.drop)} style={[styles.body, { color: c.text }]}>
              {commentParts(x.body).map((p, i) => (
                <Text key={i} style={p.mention ? styles.bold : null}>
                  {p.text}
                </Text>
              ))}
            </Text>
            {ctl.keptEdit(x.id) ? <Text style={[styles.body, { color: c.status.fail }]}>{t("commentKept")}</Text> : null}
          </Message>
        ))}
        {hint ? <Text style={[styles.note, { color: c.textDim }]}>{t(hint)}</Text> : null}
      </ScrollView>
    </>
  );
}

/** ล่างจอ: แถบพิมพ์ความเห็น (.bar) · การ์ดในคลัง = แถบย้อนกลับค้างไว้ · แถบข้อความลอยเหนือแถบพิมพ์ */
function Foot({ ctl, data, wide, onBar }: { ctl: CardCtl; data: CardData; wide: boolean; onBar: (h: number) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const insets = useSafeAreaInsets();
  const input = useRef<{ focus(): void }>(null);
  const [h, setH] = useState(0);
  const [text, setText] = useState(ctl.comment);
  const { rev, comment, editing } = ctl;
  // เริ่มแก้ความเห็น = พาไปที่ช่องพิมพ์
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- อ่านใหม่เมื่อถูกหยิบไปส่ง/คืนกลับมาเท่านั้น
  useEffect(() => setText(comment()), [rev]);
  const { can, card } = data;
  const pad = Math.max(10, (wide ? 22 : 26) - insets.bottom); // AiryScreen เว้นแถบโฮมให้แล้ว
  const kept = card.archived ? { id: 0, text: t("archived"), undo: true } : null;
  const showInput = can.comment && ctl.pane !== "files";
  const overFab = ctl.pane === "files" && can.attach; // แถบลอยเหนือปุ่ม +
  const bar = ctl.bar ?? kept;
  return (
    <View>
      {bar ? (
        // ลอยเหนือแถบพิมพ์ ไม่ดันเนื้อหา (การ์ดในคลังไม่มีแถบพิมพ์ ⇒ จองที่ให้)
        <View style={showInput ? [styles.float, { bottom: h + BAR_GAP }] : overFab ? [styles.float, { bottom: 0 }] : styles.keep}>
          <UndoBar onHeight={onBar} screen="card" bar={bar} canUndo={ctl.bar ? can.move || can.edit || can.toBoard : can.restore} onUndo={ctl.bar ? ctl.undo : () => ctl.store?.restore()} onClose={() => ctl.closeBar()} wide={false} bottom={showInput ? 0 : overFab ? TOAST_BOTTOM : pad} />
        </View>
      ) : null}
      {showInput ? (
        <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[styles.footBox, { backgroundColor: c.bg.base, borderTopColor: c.divider, paddingBottom: pad }]}>
          {editing ? (
            <View testID="kanban.comment.editing" style={[styles.editing, wide && styles.footWide]}>
              <Icon name="edit-2" size={18} color={c.textDim} />
              <Text style={[styles.editingT, { color: c.text }]} numberOfLines={1}>
                {t("commentEditing")}
              </Text>
              <Pressable testID="kanban.comment.cancel" onPress={ctl.cancelEdit} accessibilityRole="button" style={styles.editingX}>
                <Text style={[styles.editingB, { color: c.text }]}>{t("cancel")}</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={[styles.foot, wide && styles.footWide]}>
            <TextInput
              {...({ ref: input } as object)} // ตัวห่อกลางส่ง ref ต่อให้ช่องจริง (React 19) แต่ชนิดไม่ได้ประกาศไว้
              testID="kanban.card.comment"
              accessibilityLabel={t(editing ? "commentEditing" : "commentPlaceholder")}
              multiline
              {...(Platform.OS === "web" ? { rows: editing ? 3 : 1 } : null)} // เว็บ (ตัวถ่ายภาพ) ไม่สูงตามข้อความ · มือถือสูงตามข้อความเอง
              maxLength={5000}
              placeholder={t("commentPlaceholder")}
              placeholderTextColor={c.textDim}
              value={text}
              onChangeText={(x) => {
                ctl.setComment(x);
                setText(x);
              }}
              style={[styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.divider }]}
            />
            {/* op: comments.create · กำลังแก้: comments.update · ช่องว่าง = พาไปที่ช่องพิมพ์ */}
            <Pressable testID="kanban.card.send" onPress={() => (ctl.comment().trim() ? void ctl.send() : input.current?.focus())} accessibilityRole="button" accessibilityLabel={t(editing ? "save" : "send")} style={[styles.go, { backgroundColor: c.accent }]}>
              <Icon name={editing ? "check" : "arrow-right"} size={22} color={c.onAccent} />
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  shrink: { flexShrink: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { paddingHorizontal: 20 },
  pageWide: { paddingHorizontal: 28 },
  colHit: { minHeight: 44, justifyContent: "center", maxWidth: "50%" },
  col: { minHeight: 36, borderRadius: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 5 },
  colT: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  colRead: { paddingRight: 8, maxWidth: "50%" },
  // ── ชื่อ ──
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 2, paddingTop: 6, paddingBottom: 12, marginLeft: -10 },
  unsaved: { flexDirection: "row", alignItems: "center", minHeight: 52, marginBottom: 6, paddingRight: 4 },
  unsavedRow: { marginBottom: 0, paddingLeft: 8, minHeight: 57 },
  unsavedIn: { flex: 1, flexDirection: "row", alignItems: "center", gap: 2, paddingVertical: 6 },
  noCk: { width: 8 },
  ck: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  // paddingTop เผื่อวรรณยุกต์ชั้นบน (ดู CardView)
  big: { fontSize: 22, lineHeight: 28.6, fontWeight: "700", paddingTop: 7, paddingBottom: 2 },
  bigWide: { fontSize: 24, lineHeight: 31, paddingTop: 6 },
  titleIn: { flex: 1, paddingHorizontal: 0, margin: 0 },
  // ── รายการ ──
  list: { borderRadius: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingVertical: 6, paddingLeft: 16, paddingRight: 14 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  mid: { flex: 1, minWidth: 0 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  s: { fontSize: 14, lineHeight: 20 },
  val: { fontSize: 15, lineHeight: 21 },
  tall: { paddingTop: 4, marginTop: -4 }, // วรรณยุกต์ซ้อนสระ ("ติ๊ก") ไม่ถูกตัดหัวเมื่อจำกัดบรรทัด
  mark: { flexDirection: "row", alignItems: "flex-start", gap: 6, paddingTop: 2 },
  markI: { height: 21, justifyContent: "center" },
  bold: { fontWeight: "700" },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, maxWidth: "100%" },
  chipT: { fontSize: 13, lineHeight: 18, fontWeight: "600", paddingTop: 3, marginTop: -3, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  av: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avT: { fontSize: 13, lineHeight: 18, fontWeight: "700" },
  // ── ขั้นตอน ──
  sec: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 46, paddingTop: 10, paddingLeft: 4 },
  secT: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  addHit: { flexDirection: "row", alignItems: "center", gap: 4, height: 44, paddingHorizontal: 10, marginVertical: -8 },
  stepRow: { paddingLeft: 8, minHeight: 57 },
  step: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500", paddingTop: 4, marginTop: -4 },
  stepIn: { paddingVertical: 8, paddingHorizontal: 0, marginTop: 0 },
  strike: { textDecorationLine: "line-through" },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 14 },
  more: { marginTop: 14 },
  // ── ความเห็น ──
  msg: { borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, marginTop: 10 },
  /** มีปุ่ม ⋯ สูง 44: ขอบบนบางลงให้กล่องสูงเท่าเดิมโดยประมาณ */
  msgMenu: { paddingTop: 4 },
  whoMenu: { paddingBottom: 0, marginRight: -10 },
  who: { flexDirection: "row", alignItems: "center", gap: 8, paddingBottom: 6 },
  when: { flex: 1 },
  whoN: { fontSize: 14, lineHeight: 20, fontWeight: "600", flexShrink: 1 },
  body: { fontSize: 16, lineHeight: 22.4 },
  // ── ล่างจอ ──
  footBox: { borderTopWidth: 1 },
  foot: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 10, paddingHorizontal: 16 },
  editing: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, minHeight: 44, marginBottom: -8 },
  editingT: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600" },
  editingX: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center", paddingLeft: 12 },
  editingB: { fontSize: 16, lineHeight: 22, fontWeight: "700" },
  footWide: { paddingHorizontal: 28 },
  input: { flex: 1, minHeight: 50, maxHeight: 130, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 11, fontSize: 16, lineHeight: 22 },
  go: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  float: { position: "absolute", left: 0, right: 0, height: 0, zIndex: 2 },
  keep: { height: 100 },
});
