// แผ่นสร้างบอร์ด (NewBoard.png) · op boards.create + templates.list + units.list (แถว "สาขา" ขึ้นเมื่อเซิร์ฟเวอร์ให้รายชื่อมา)
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kbErrorText, newKey, type Template, type Unit } from "./api";
import { Choice, H2 } from "./cardSheets";
import { Field } from "./homeSheets";
import { templatePick, templateWords } from "./menus";
import { addAttempt, statusOf } from "./net";
import { useKbT } from "./strings";
import { CtaButton, KbSheet, SubHead, useSheetPad } from "./ui";
import type { HomeCtl } from "./useHome";

type Sees = "PRIVATE" | "TENANT";

export function NewBoardSheet({ ctl, open, onClose, onMade }: { ctl: HomeCtl; open: boolean; onClose: () => void; onMade: (b: { id: string; systemId: string }) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [step, setStep] = useState<"main" | "unit" | "sees" | "template">("main");
  const [name, setName] = useState("");
  const [sees, setSees] = useState<Sees>("PRIVATE");
  const [units, setUnits] = useState<Unit[]>([]);
  const [unit, setUnit] = useState<Unit | null>(null); // null = ทั้งกิจการ
  const [list, setList] = useState<Template[] | null | "bad">(null);
  /** undefined = ยังไม่ได้เลือกเอง · null = บอร์ดเปล่า */
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt] = useState(() => addAttempt(newKey));
  const visit = useRef(0);
  const visits = useRef(0);
  const load = () => {
    setList(null);
    ctl.templates().then(setList, () => setList("bad"));
  };
  useEffect(() => {
    if (!open) return;
    visit.current = ++visits.current;
    setStep("main");
    setError(null);
    if (!Array.isArray(list)) load();
    if (!units.length) ctl.units().then(setUnits, () => {}); // โหลดไม่ได้ = ไม่มีแถว สร้างได้ตามเดิม
    return () => void (visit.current = 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ตอนเปิดเท่านั้น
  }, [open]);
  const blank = ctl.canBlankBoard;
  const { all, chosen, ready } = templatePick(list, picked, blank);
  const words = chosen && templateWords(chosen);
  const text = name.trim();
  const submit = async () => {
    if (!text || busy || !ready) return;
    const mine = visit.current;
    const body = { name: text, visibility: sees, ...(chosen ? { template: chosen.id } : {}), ...(unit ? { unitId: unit.id } : {}) };
    setBusy(true);
    setError(null);
    try {
      const made = await ctl.makeBoard(body, attempt.keyFor("board", JSON.stringify(body)));
      attempt.settled();
      setName("");
      setPicked(undefined);
      setSees("PRIVATE");
      setUnit(null);
      if (visit.current === mine) {
        onClose();
        onMade(made);
      } else void ctl.load(true); // ปิดแผ่นไปแล้ว: บอร์ดใหม่ขึ้นในรายการ ไม่พาไป
    } catch (e) {
      attempt.settled(e);
      if (visit.current === mine) setError(kbErrorText(e));
      else if (statusOf(e) !== 403) ctl.fail(e);
    } finally {
      setBusy(false);
    }
  };
  const main = () => setStep("main");
  let body: ReactNode;
  if (step === "sees") {
    body = (
      <>
        <SubHead title={t("whoSees")} onBack={main} />
        {(["PRIVATE", "TENANT"] as const).map((x, i) => (
          <Choice key={x} testID={`kanban.new-board.sees.${x}`} first={i === 0} on={sees === x} lead={null} title={t(x === "PRIVATE" ? "seeMembers" : "seeAll")} sub={t(x === "PRIVATE" ? "seeMembersSub" : "seeAllSub")} onPress={() => (setSees(x), main())} />
        ))}
      </>
    );
  } else if (step === "unit") {
    body = (
      <>
        <SubHead title={t("unit")} onBack={main} />
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          <Choice testID="kanban.new-board.unit.all" first on={!unit} lead={null} title={t("wholeShop")} onPress={() => (setUnit(null), main())} />
          {units.map((x) => (
            <Choice key={x.id} testID={`kanban.new-board.unit.${x.id}`} first={false} on={unit?.id === x.id} lead={null} title={x.name} onPress={() => (setUnit(x), main())} />
          ))}
        </ScrollView>
      </>
    );
  } else if (step === "template") {
    body = (
      <>
        <SubHead title={t("fromTemplate")} onBack={main} />
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {all.map((x, i) => {
            const w = templateWords(x);
            return <Choice key={x.id} testID={`kanban.new-board.template.${i}`} first={i === 0} on={chosen?.id === x.id} lead={null} title={x.name} sub={t(w.sub, w.vars)} onPress={() => (setPicked(x.id), main())} />;
          })}
          {blank ? <Choice testID="kanban.new-board.template.blank" first={!all.length} on={!chosen} lead={null} title={t("blankBoard")} onPress={() => (setPicked(null), main())} /> : null}
        </ScrollView>
      </>
    );
  } else {
    body = (
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <H2>{t("newBoard")}</H2>
        <TextInput testID="kanban.new-board.name" accessibilityLabel={t("newBoard")} value={name} onChangeText={setName} autoFocus={!name} maxLength={120} placeholder={t("boardPlaceholder")} placeholderTextColor={c.placeholder} returnKeyType="done" onSubmitEditing={() => void submit()} style={[styles.field, { color: c.text, borderColor: c.accent }]} />
        <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {units.length ? <Field testID="kanban.new-board.unit" label={t("unit")} value={unit?.name ?? t("wholeShop")} onPress={() => setStep("unit")} /> : null}
          <Field testID="kanban.new-board.sees" first={!units.length} label={t("whoSees")} value={t(sees === "PRIVATE" ? "seeMembers" : "seeAll")} onPress={() => setStep("sees")} />
          <Field testID="kanban.new-board.template" first={false} label={t("fromTemplate")} value={list === null ? t("loadingWord") : list === "bad" ? t("noTemplates") : (chosen?.name ?? t("blankBoard"))} onPress={() => (list === "bad" ? load() : list && setStep("template"))} />
        </ScrollView>
        {error ? (
          <Text testID="kanban.new-board.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
            {error}
          </Text>
        ) : null}
        {/* op: boards.create */}
        <View style={styles.cta}>
          <CtaButton flat testID="kanban.new-board.save" label={busy ? t("creating") : t("newBoard")} disabled={!text || busy || !ready} onPress={() => void submit()} />
        </View>
        {words ? <Text testID="kanban.new-board.note" style={[styles.note, { color: c.textDim }]}>{t(words.note, words.vars)}</Text> : null}
      </KeyboardFrame>
    );
  }
  return (
    <KbSheet visible={open} testID="kanban.new-board.sheet" onClose={onClose} onBack={step === "main" ? onClose : main}>
      {body}
    </KbSheet>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  field: { borderWidth: 1.5, borderRadius: 16, height: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600", marginBottom: 6 },
  err: { fontSize: 16, lineHeight: 22, paddingTop: 10 },
  cta: { marginTop: 14 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
});
