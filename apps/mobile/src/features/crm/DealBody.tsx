// ดีลรายตัว (แบบ Deal.png · DealMoved.png · แผงของ TabDealOpen.png) — เนื้อจออย่างเดียว · แผ่นย้ายขั้นอยู่ใน MoveSheets.tsx (ต้องวางนอก AiryScreen)
//   C3: สิ่งที่ต้องทำต่อ/คาดว่าปิดได้/ผู้ดูแล = อ่านอย่างเดียว ไม่มีลูกศร · รายการสินค้า/ความเคลื่อนไหว/เมนู ⋯ = เห็นแต่ยังไม่เปิดใช้ (C4)
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BackHandler, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { Avatar } from "./DealCardView";
import type { Deal, DealData, Task } from "./dealStore";
import { dayText, lateDays, money, whenText } from "./format";
import { UndoBar } from "./sheets";
import { useCrmT } from "./strings";
import { CrmTopBar } from "./TopBar";
import { LoadErrorView, PlainIconBtn } from "./ui";
import type { DealCtl } from "./useDeal";
import { useCall } from "./useNav";

function List({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[styles.list, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow), style]}>{children}</View>;
}

/** แถวข้อมูล (.row.pad .lbl) — อ่านอย่างเดียว */
function Field({ label, value, empty, first = false, testID }: { label: string; value: string | null; empty: string; first?: boolean; testID: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} accessible accessibilityLabel={`${label} ${value ?? empty}`} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Text style={[styles.lbl, { color: c.textDim }]}>{label}</Text>
      <Text style={[value ? styles.t : styles.val, styles.fill, { color: value ? c.text : c.textDim }]}>{value ?? empty}</Text>
    </View>
  );
}

/** แถวของจอที่ยังไม่เปิดใช้ — เห็นว่ามี แต่จางและกดไม่ได้ */
function SoonRow({ label, value, first = false, testID }: { label: string; value: string; first?: boolean; testID: string }) {
  const { c } = useTheme();
  const t = useCrmT();
  return (
    <Pressable testID={testID} disabled accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityLabel={`${label} ${value}`} accessibilityHint={t("soon")} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Text style={[styles.t, styles.fill, { color: c.btnOff.fg }]}>{label}</Text>
      <Text style={[styles.val, { color: c.btnOff.fg }]}>{value}</Text>
      <Icon name="chevron-right" size={18} color={c.btnOff.fg} />
    </Pressable>
  );
}

/** แถบขั้น (.stg): แตะแล้วย้ายทันที (op deals.move) — ใช้แทนการลากได้ทุกครั้ง */
function Stepper({ deal, enabled, onMove }: { deal: Deal; enabled: boolean; onMove: (stageId: string) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const ref = useRef<ScrollView>(null);
  const at = useRef<Record<string, { x: number; w: number }>>({});
  const view = useRef(0);
  const now = deal.stages.findIndex((x) => x.id === deal.stageId);
  const reveal = useCallback(
    (animated: boolean) => {
      const b = at.current[deal.stageId];
      if (b && view.current) ref.current?.scrollTo({ x: Math.max(0, b.x + b.w / 2 - view.current / 2), animated });
    },
    [deal.stageId],
  );
  useEffect(() => reveal(true), [reveal]);
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel={t("stages")}
      style={styles.stg}
      contentContainerStyle={styles.stgIn}
      onLayout={(e) => {
        view.current = e.nativeEvent.layout.width;
        reveal(false);
      }}
    >
      {deal.stages.map((s, i) => {
        const on = s.id === deal.stageId;
        return (
          <Pressable
            key={s.id}
            testID={`crm.deal.stage.${i}`}
            disabled={!enabled || on}
            onPress={() => onMove(s.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: on, disabled: !enabled }}
            accessibilityHint={enabled && !on ? t("moveTo") : undefined}
            onLayout={(e) => {
              const { x, width } = e.nativeEvent.layout;
              at.current[s.id] = { x, w: width };
              if (on) reveal(false);
            }}
            style={[styles.step, { backgroundColor: on ? c.accent : c.chip.bg }]}
          >
            <Text style={[styles.stepT, { color: on ? c.onAccent : !enabled ? c.btnOff.fg : i < now ? c.text : c.chip.fg }]}>{s.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

function TaskRow({ task, done, first, now, canTick, onTick }: { task: Task; done: boolean; first: boolean; now: number; canTick: boolean; onTick: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const late = task.at && !done ? lateDays(task.at, now) : 0;
  const when = task.at ? `${whenText(task.at, now, lang, true)}${late ? ` · ${t("lateDays", { n: late })}` : ""}` : t("noTime");
  return (
    // op: activities.complete (ส่งเมื่อแถบย้อนกลับหมดเวลา)
    <Pressable testID={`crm.deal.task.${task.id}`} disabled={!canTick} onPress={onTick} accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: !canTick }} accessibilityLabel={`${task.title} ${when}`} style={[styles.row, styles.task, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.ck}>
        <View style={[styles.tick, done ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: canTick ? c.textDim : c.btnOff.bg }]}>{done ? <Icon name="check" size={16} color={c.onAccent} /> : null}</View>
      </View>
      <View style={styles.mid}>
        <Text style={[styles.t, done && styles.strike, { color: done ? c.textDim : c.text }]}>{task.title}</Text>
        <Text style={[styles.s, { color: late ? c.status.fail : c.textDim }]}>{when}</Text>
      </View>
    </Pressable>
  );
}

export function DealBody({ ctl, wide, onClose, onOpenContact }: { ctl: DealCtl; wide: boolean; onClose: () => void; /** แตะแถวผู้ติดต่อ = เปิดลูกค้ารายคน */ onOpenContact?: (contactId: string) => void }) {
  const t = useCrmT();
  const insets = useSafeAreaInsets();
  const { data } = ctl;
  // ปุ่มย้อนของ Android = ปิดดีล · เฉพาะเมื่อจอนี้อยู่ข้างหน้า
  const back = useRef(onClose);
  back.current = onClose;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  return (
    <KeyboardFrame inSheet={false} bottomInset={insets.bottom} style={styles.fill}>
      <CrmTopBar quiet screen="deal" title={t("deal")} wide={wide} onBack={onClose} right={<PlainIconBtn testID="crm.deal.menu" icon="more-horizontal" label={t("dealMenu")} />} />
      {data ? (
        <>
          <Main ctl={ctl} data={data} onOpenContact={onOpenContact} />
          <Foot ctl={ctl} data={data} wide={wide} />
        </>
      ) : (
        <View style={styles.state}>{ctl.error ? <LoadErrorView testID="crm.deal.load-error" fail={ctl.error} onRetry={ctl.retry} onBack={onClose} /> : <Loading testID="crm.deal.loading" />}</View>
      )}
      {/* ข้อความจากจอ/แผ่นก่อนหน้าต้องเห็นแม้ดีลยังโหลดอยู่ (มีข้อมูลแล้ว = แถบใน Foot) */}
      {data ? null : <UndoBar screen="deal" bar={ctl.bar} onUndo={ctl.undo} onClose={ctl.closeBar} wide={false} bottom={26} />}
    </KeyboardFrame>
  );
}

function Main({ ctl, data, onOpenContact }: { ctl: DealCtl; data: DealData; onOpenContact?: (contactId: string) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const { deal, tasks, now } = data;
  const [refreshing, setRefreshing] = useState(false);
  const closed = deal.stages.find((x) => x.id === deal.stageId)?.kind !== "OPEN";
  const left = tasks?.filter((x) => !data.done.has(x.id)).length ?? 0;
  // ขอเบอร์ตอนกด (op contacts.get) แล้วจำสายไว้ที่ callStore ของ CRM ใหม่ ⇒ กลับเข้าแอปแล้วแผ่นบันทึกสายใหม่เด้งเอง · แผ่นของจอเดิมไม่เด้งซ้อน
  const { call, calling } = useCall(ctl.scope, (text) => ctl.say(text, true));
  return (
    <ScrollView
      testID="crm.deal.scroll"
      style={styles.fill}
      contentContainerStyle={styles.page}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={c.textMuted}
          onRefresh={() => {
            setRefreshing(true);
            void ctl.reload().then(() => setRefreshing(false));
          }}
        />
      }
    >
      <Text testID="crm.deal.title" accessibilityRole="header" selectable style={[styles.big, { color: c.text }]}>
        {deal.title}
      </Text>
      <Text testID="crm.deal.value" style={[styles.money, { color: c.text }]}>
        {money(deal.valueSatang)}
      </Text>
      <Stepper deal={deal} enabled={data.canMove && !closed} onMove={ctl.move} />
      {closed ? <Text style={[styles.note, { color: c.textDim }]}>{t("closedNote")}</Text> : null}

      <List style={styles.gap14}>
        <View style={[styles.row, styles.person]}>
          {/* แตะแถว = เปิดลูกค้ารายคน (op contacts.get) */}
          <Pressable testID="crm.deal.contact" disabled={!onOpenContact} onPress={() => onOpenContact?.(deal.contact.id)} accessibilityRole="button" accessibilityLabel={deal.contact.name} style={styles.personHit}>
            <Avatar name={deal.contact.name} />
            <View style={styles.mid}>
              <Text style={[styles.t, { color: c.text }]}>{deal.contact.name}</Text>
              <Text style={[styles.s, { color: c.textDim }]}>{[deal.company, t("primaryContact")].filter(Boolean).join(" · ")}</Text>
            </View>
          </Pressable>
          <Pressable testID="crm.deal.call" onPress={() => call(deal.contact.id, deal.id)} disabled={calling !== null} accessibilityRole="button" accessibilityLabel={`${t("call")} ${deal.contact.name}`} accessibilityState={{ disabled: calling !== null }} style={[styles.call, { backgroundColor: c.chip.bg }]}>
            <Icon name="phone" size={20} color={calling !== null ? c.btnOff.fg : undefined} />
          </Pressable>
        </View>
      </List>

      <List style={styles.gap12}>
        <Field first testID="crm.deal.next-step" label={t("nextStep")} value={deal.nextStep} empty={t("notSet")} />
        <Field testID="crm.deal.close-at" label={t("closeAt")} value={deal.closeAt ? dayText(deal.closeAt, now, lang) : null} empty={t("noDate")} />
        <Field testID="crm.deal.owner" label={t("owner")} value={deal.owner} empty={t("nobody")} />
        {deal.lostReason ? <Field testID="crm.deal.lost-reason" label={t("lostWhy")} value={deal.lostReason} empty="" /> : null}
      </List>

      {tasks ? (
        <>
          <Text accessibilityRole="header" style={[styles.sec, { color: c.textDim }]}>
            {left ? `${t("tasks")}  ${left}` : t("tasks")}
          </Text>
          <List>
            {tasks.length ? (
              tasks.map((x, i) => <TaskRow key={x.id} task={x} done={data.done.has(x.id)} first={i === 0} now={now} canTick={data.canTick} onTick={() => ctl.tick(x.id)} />)
            ) : (
              <View style={styles.row}>
                <Text style={[styles.val, { color: c.textDim }]}>{t("noTasks")}</Text>
              </View>
            )}
          </List>
        </>
      ) : null}

      <List style={styles.gap12}>
        <SoonRow first testID="crm.deal.lines" label={t("linesDocs")} value={t("itemCount", { n: deal.lines })} />
        <SoonRow testID="crm.deal.timeline" label={t("timeline")} value={deal.moves} />
      </List>
    </ScrollView>
  );
}

/** แถบล่าง "จดโน้ต" (.bar) · แถบข้อความลอยเหนือแถบนี้ */
function Foot({ ctl, data, wide }: { ctl: DealCtl; data: DealData; wide: boolean }) {
  const { c } = useTheme();
  const t = useCrmT();
  const insets = useSafeAreaInsets();
  const input = useRef<{ focus(): void }>(null);
  const [h, setH] = useState(0);
  const [text, setText] = useState(ctl.noteText);
  const { rev, noteText } = ctl;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- อ่านใหม่เมื่อถูกหยิบไปส่ง/คืนกลับมาเท่านั้น
  useEffect(() => setText(noteText()), [rev]);
  const pad = Math.max(10, (wide ? 22 : 26) - insets.bottom); // AiryScreen เว้นแถบโฮมให้แล้ว
  const on = data.canNote;
  return (
    <View>
      <View style={[styles.float, { bottom: h + 10 }]} pointerEvents="box-none">
        <UndoBar screen="deal" bar={ctl.bar} onUndo={ctl.undo} onClose={ctl.closeBar} wide={false} bottom={on ? 0 : pad} />
      </View>
      {on ? (
        <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[styles.foot, { backgroundColor: c.bg.base, borderTopColor: c.divider, paddingBottom: pad }]}>
          <TextInput
            {...({ ref: input } as object)} // ตัวห่อกลางส่ง ref ต่อให้ช่องจริง (React 19) แต่ชนิดไม่ได้ประกาศไว้
            testID="crm.deal.note"
            accessibilityLabel={t("notePlaceholder")}
            multiline
            {...(Platform.OS === "web" ? { rows: 1 } : null)} // เว็บเริ่มที่ 2 บรรทัด · มือถือสูงตามข้อความเอง
            maxLength={8000}
            placeholder={t("notePlaceholder")}
            placeholderTextColor={c.textDim}
            value={text}
            onChangeText={(x) => {
              ctl.setNote(x);
              setText(x);
            }}
            style={[styles.input, { color: c.text, backgroundColor: c.surface, borderColor: c.divider }]}
          />
          {/* op: activities.log (NOTE) · ช่องว่าง = พาไปที่ช่องพิมพ์ */}
          <Pressable testID="crm.deal.note-send" onPress={() => (ctl.noteText().trim() ? void ctl.sendNote() : input.current?.focus())} accessibilityRole="button" accessibilityLabel={t("save")} style={[styles.go, { backgroundColor: c.accent }]}>
            <Icon name="arrow-right" size={22} color={c.onAccent} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 80 }, // แถบย้อนกลับลอยทับท้ายเนื้อหาได้โดยไม่บังแถวสุดท้าย
  // paddingTop เผื่อวรรณยุกต์ชั้นบน
  big: { fontSize: 22, lineHeight: 28.6, fontWeight: "700", paddingTop: 7 },
  money: { fontSize: 30, lineHeight: 38, fontWeight: "700", paddingBottom: 14, fontVariant: ["tabular-nums"] },
  // แถบขั้นเลื่อนชิดขอบจอ
  stg: { flexGrow: 0, marginHorizontal: -20 },
  stgIn: { paddingHorizontal: 20, gap: 5 },
  step: { height: 44, borderRadius: 14, paddingHorizontal: 11, justifyContent: "center", minWidth: 44, alignItems: "center" },
  stepT: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  note: { fontSize: 14, lineHeight: 20, paddingTop: 10, paddingHorizontal: 4 },
  gap14: { marginTop: 14 },
  gap12: { marginTop: 12 },
  list: { borderRadius: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingVertical: 6, paddingLeft: 16, paddingRight: 14 },
  person: { minHeight: 62, paddingVertical: 9 },
  personHit: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  task: { paddingLeft: 8 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  s: { fontSize: 14, lineHeight: 20 },
  val: { fontSize: 15, lineHeight: 21 },
  strike: { textDecorationLine: "line-through", fontWeight: "500" },
  ck: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  call: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  sec: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 },
  foot: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingTop: 10, paddingHorizontal: 16, borderTopWidth: 1 },
  input: { flex: 1, minHeight: 50, maxHeight: 130, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 11, fontSize: 16, lineHeight: 22 },
  go: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center" },
  float: { position: "absolute", left: 0, right: 0, height: 0, zIndex: 2 },
});
