// แผ่นของจอรายการ (K7h · วางนอก AiryScreen): กรอง (คน · กำหนดส่ง · ป้าย · คอลัมน์) และตั้งชื่อมุมมองที่จะบันทึก
//   เลือกแล้วมีผลทันที กลับมาหน้ารวมของแผ่นเพื่อเลือกข้ออื่นต่อ · รายการคน/ป้ายอ่านเมื่อเปิดขั้นนั้น
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kanbanApi, type KbLabel, type Scope } from "./api";
import { ErrorLine, useSubmit } from "./boardSheets";
import { DUES, DUE_KEY, NO_NARROW, VIEW_NAME_MAX, type Narrow } from "./boardViews";
import { Choice, H2, SheetWait, useSheetLoad } from "./cardSheets";
import type { Person } from "./cardStore";
import { dotColor } from "./colors";
import { PersonFilter } from "./pickPerson";
import { PickChip, PickChips } from "./planRows";
import { useKbT } from "./strings";
import { CtaButton, KbSheet, Opt, PlainIconBtn, SubHead, useSheetPad } from "./ui";

type Step = "main" | "who" | "due" | "label" | "column";
export function FilterSheet({ open, narrow, words, scope, boardId, columns, me, onChange, onClose }: { open: boolean; narrow: Narrow; /** คำของแต่ละข้อที่เลือกไว้ */ words: Record<"who" | "label" | "column", string>; scope: Scope | null; boardId: string; columns: readonly { id: string; name: string }[]; me: Person | null; onChange: (n: Narrow) => void; onClose: () => void }) {
  const t = useKbT();
  const [step, setStep] = useState<Step>("main");
  const main = () => setStep("main");
  const close = () => (main(), onClose());
  const set = (p: Partial<Narrow>) => {
    onChange({ ...narrow, ...p });
    main();
  };
  const row = (id: Exclude<Step, "main">, title: string, value: string, first = false) => <Opt testID={`kanban.list.f.${id}`} first={first} title={title} right={<Value text={value} />} go onPress={() => setStep(id)} />;
  const some = JSON.stringify(narrow) !== JSON.stringify(NO_NARROW);
  return (
    <KbSheet visible={open} testID="kanban.list.filter-sheet" onClose={close} onBack={step === "main" ? close : main}>
      {step === "main" ? (
        <>
          <H2>{t("filter")}</H2>
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {row("who", t("people"), words.who || t("anyPerson"), true)}
            {row("due", t("due"), narrow.due ? t(DUE_KEY[narrow.due]) : t("anyDue"))}
            {row("label", t("labelRow"), words.label || t("anyLabel"))}
            {row("column", t("columnWord"), words.column || t("anyColumn"))}
            {/* ตั้งได้จากหน้าเว็บ/มุมมองที่บันทึกไว้ — ที่นี่เอาออกได้ */}
            {narrow.q ? <Off id="q" title={t("filterText", { q: narrow.q })} onOff={() => set({ q: null })} /> : null}
            {narrow.doneOnly ? <Off id="done" title={t("onlyDone")} onOff={() => set({ doneOnly: false })} /> : null}
          </ScrollView>
          {some ? <CtaButton quiet testID="kanban.list.f.clear" label={t("clearFilter")} onPress={() => (onChange(NO_NARROW), close())} /> : null}
        </>
      ) : step === "who" ? (
        <PersonFilter screen="list" board={{ id: boardId }} tenantId={scope?.tenantId ?? ""} getSystems={async () => (scope ? [{ id: scope.systemId }] : [])} me={me} value={narrow.who === "none" ? null : narrow.who} mine={() => set({ who: "me" })} none={{ on: narrow.who === "none", press: () => set({ who: "none" }) }} onBack={main} onPick={(who) => set({ who })} />
      ) : step === "due" ? (
        <Pick title={t("due")} onBack={main}>
          <Choice testID="kanban.list.f.due.any" first on={!narrow.due} lead={null} title={t("anyDue")} onPress={() => set({ due: null })} />
          {DUES.map((d) => (
            <Choice key={d} testID={`kanban.list.f.due.${d}`} first={false} on={narrow.due === d} lead={null} title={t(DUE_KEY[d])} onPress={() => set({ due: d })} />
          ))}
        </Pick>
      ) : step === "column" ? (
        <Pick title={t("columnWord")} onBack={main}>
          <Choice testID="kanban.list.f.column.any" first on={!narrow.column} lead={null} title={t("anyColumn")} onPress={() => set({ column: null })} />
          {columns.map((x) => (
            <Choice key={x.id} testID={`kanban.list.f.column.${x.id}`} first={false} on={narrow.column === x.id} lead={null} title={x.name} onPress={() => set({ column: x.id })} />
          ))}
        </Pick>
      ) : scope ? (
        <Labels scope={scope} boardId={boardId} value={narrow.label} onBack={main} onPick={(label) => set({ label })} />
      ) : null}
    </KbSheet>
  );
}

function Pick({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <>
      <SubHead title={title} onBack={onBack} />
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </>
  );
}
/** op labels.list — ตัวกรองใช้ชื่อป้าย (เท่าหน้าเว็บ) */
function Labels({ scope, boardId, value, onBack, onPick }: { scope: Scope; boardId: string; value: string | null; onBack: () => void; onPick: (name: string | null) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [list, setList] = useState<KbLabel[]>([]);
  const { state, again } = useSheetLoad(async () => setList(await kanbanApi.labels(scope, boardId)));
  if (state !== "ok") {
    return (
      <>
        <SubHead title={t("labelRow")} onBack={onBack} />
        <SheetWait id="list-label" state={state} again={again} />
      </>
    );
  }
  return (
    <Pick title={t("labelRow")} onBack={onBack}>
      <Choice testID="kanban.list.f.label.any" first on={!value} lead={null} title={t("anyLabel")} onPress={() => onPick(null)} />
      <Choice testID="kanban.list.f.label.none" first={false} on={value === "none"} lead={null} title={t("unlabelled")} onPress={() => onPick("none")} />
      {list.map((l) => (
        <Choice key={l.id} testID={`kanban.list.f.label.${l.id}`} first={false} on={value === l.name} lead={<View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} />} title={l.name} onPress={() => onPick(l.name)} />
      ))}
    </Pick>
  );
}
/** ตัวกรองที่เลือกจากแผ่นนี้ไม่ได้ แต่เอาออกได้ */
function Off({ id, title, onOff }: { id: string; title: string; onOff: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={[styles.off, { borderTopColor: c.divider }]}>
      <Text style={[styles.offT, { color: c.text }]} numberOfLines={2}>
        {title}
      </Text>
      <PlainIconBtn testID={`kanban.list.f.${id}.off`} icon="x" label={t("removeFilter", { x: title })} onPress={onOff} />
    </View>
  );
}
function Value({ text }: { text: string }) {
  const { c } = useTheme();
  return (
    <Text style={[styles.val, { color: c.textDim }]} numberOfLines={1}>
      {text}
    </Text>
  );
}

/** ตั้งชื่อมุมมอง (op: views.create) · "ทุกคนในบอร์ด" เฉพาะผู้ดูแลบอร์ด · แผ่นค้างจนรู้ผล */
export function ViewSave({ team: may, words, onSave, onClose, onLate }: { team: boolean; /** สิ่งที่จะถูกบันทึก */ words: string; onSave: (name: string, team: boolean) => Promise<unknown>; onClose: () => void; onLate: (e: unknown) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [name, setName] = useState("");
  const [team, setTeam] = useState(false);
  const { busy, error, run } = useSubmit(onClose, onLate);
  const ready = !!name.trim() && !busy;
  const submit = () => {
    if (ready) void run(() => onSave(name.trim(), may && team), () => {});
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14}>
      <H2>{t("saveAsView")}</H2>
      <Text style={[styles.what, { color: c.textDim }]}>{words}</Text>
      <TextInput testID="kanban.view-save.name" accessibilityLabel={t("viewName")} value={name} onChangeText={setName} autoFocus maxLength={VIEW_NAME_MAX} placeholder={t("viewName")} placeholderTextColor={c.placeholder} returnKeyType="done" onSubmitEditing={submit} style={[styles.field, { color: c.text, borderColor: c.accent }]} />
      {may ? (
        <View style={styles.scope}>
          <PickChips label={t("whoSees")}>
            <PickChip testID="kanban.view-save.scope.PRIVATE" label={t("viewMine")} on={!team} onPress={() => setTeam(false)} />
            <PickChip testID="kanban.view-save.scope.BOARD" label={t("viewTeam")} on={team} onPress={() => setTeam(true)} />
          </PickChips>
        </View>
      ) : null}
      <ErrorLine text={error} />
      <CtaButton flat testID="kanban.view-save.submit" label={busy ? t("saving") : t("save")} disabled={!ready} onPress={submit} />
    </KeyboardFrame>
  );
}

/** ปุ่มเล็กใต้แถวป้าย: บันทึกเป็นมุมมอง · อัปเดตมุมมองนี้ */
export function ViewAct({ testID, label, onPress, off = false }: { testID: string; label: string; onPress: () => void; /** กำลังทำอยู่ กดไม่ได้ */ off?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: off }} style={styles.act}>
      <Text style={[styles.actT, { color: off ? c.textDim : c.text }, off ? styles.actOff : null]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1, marginBottom: 6 },
  val: { flexShrink: 1, maxWidth: "60%", fontSize: 15, lineHeight: 21 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  off: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12, borderTopWidth: 1 },
  offT: { flex: 1, fontSize: 16, lineHeight: 23 },
  what: { fontSize: 16, lineHeight: 23, paddingBottom: 12 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600", marginBottom: 14 },
  scope: { paddingBottom: 14 },
  act: { minHeight: 44, justifyContent: "center", paddingRight: 16 },
  actT: { fontSize: 16, lineHeight: 23, fontWeight: "600", textDecorationLine: "underline" },
  actOff: { textDecorationLine: "none" },
});
