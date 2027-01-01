// แผ่นสร้าง/แก้ช่องข้อมูลเพิ่มเติมของบอร์ด (K7g · op: fields.create / fields.update) — แผ่นรอผล ล้มแล้วที่พิมพ์ยังอยู่
//   ชนิดเลือกได้ตอนสร้างเท่านั้น (เซิร์ฟเวอร์เปลี่ยนให้ไม่ได้) · ตัวเลือกพิมพ์บรรทัดละข้อ
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Toggle } from "@/src/components/secretary/SettingRow";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { ErrorLine, useSubmit } from "./boardSheets";
import { H2 } from "./cardSheets";
import { FIELD_KINDS, FIELD_NAME_MAX, KIND_KEY, typedChoices, UNIT_MAX, type FieldKind, type FieldOptions } from "./fieldValue";
import { PickChip, PickChips } from "./planRows";
import { FieldClashError, mergeChoices, sameName, type SetData, type SetField } from "./settingsStore";
import { useKbT } from "./strings";
import { CtaButton, useSheetPad } from "./ui";
import type { SettingsCtl } from "./useSettings";

/** ที่แก้ค้างไว้ตอนไปหน้าถามลบ */
export type FieldDraft = { was?: SetField; name: string; kind: FieldKind | null; choices: string; unit: string; show: boolean };
export function FieldForm({ ctl, d, field, draft, onClose, onDrop }: { draft?: FieldDraft | null; ctl: SettingsCtl; d: SetData; field?: SetField; onClose: () => void; onDrop?: (draft: FieldDraft) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [was, setWas] = useState(draft ? draft.was : field); // ค่าตอนเปิดแผ่น — ช่องที่ไม่ได้แตะต้องไม่ทับของที่คนอื่นเพิ่งแก้
  const [name, setName] = useState(draft?.name ?? was?.name ?? "");
  const [kind, setKind] = useState<FieldKind | null>(draft ? draft.kind : was ? was.kind : "TEXT");
  const [choices, setChoices] = useState(draft?.choices ?? (was?.options.choices ?? []).join("\n"));
  const [unit, setUnit] = useState(draft?.unit ?? was?.options.unit ?? "");
  const [show, setShow] = useState(draft?.show ?? was?.show ?? false);
  const [bad, setBad] = useState<string | null>(null);
  const { busy, error, run } = useSubmit(onClose, ctl.fail);
  const touch = (fn: () => void) => () => (setBad(null), fn());
  const submit = () => {
    const n = name.trim();
    if (!n || busy) return;
    if (sameName(d.fields, n, field?.id)) return setBad(t("sameField"));
    let options: FieldOptions | undefined;
    if (kind === "SELECT") {
      const x = typedChoices(choices);
      if (!x.ok) return setBad(t(x.why));
      options = { choices: x.choices };
    } else if (kind === "NUMBER") {
      // ทศนิยมที่ตั้งไว้จากหน้าเว็บคงอยู่ (คำสั่งแก้แทนที่ options ทั้งก้อน)
      options = { ...(unit.trim() ? { unit: unit.trim() } : {}), ...(was?.options.decimals !== undefined ? { decimals: was.options.decimals } : {}) };
    }
    setBad(null);
    void run(async () => {
      if (!field) return kind && ctl.store.addField({ name: n, kind, ...(options ? { options } : {}), show });
      const same = JSON.stringify(options) === JSON.stringify(was?.options);
      try {
        await ctl.store.editField(field.id, { name: n === was?.name ? field.name : n, ...(options && !same ? { options } : {}), show: show === was?.show ? field.show : show }, was?.options);
      } catch (e) {
        if (e instanceof FieldClashError && was) {
          // รวมของเขากับของเราให้ดูก่อน กดบันทึกอีกครั้งจึงส่ง
          setChoices(mergeChoices(was.options.choices ?? [], options?.choices ?? [], e.latest.choices ?? []).join("\n"));
          if (unit.trim() === (was.options.unit ?? "")) setUnit(e.latest.unit ?? "");
          setWas({ ...was, options: e.latest });
          setBad(t("fieldClash"));
        }
        throw e;
      }
    }, () => {});
  };
  const input = (testID: string, label: string, value: string, onChange: (x: string) => void, max: number, focus = false) => (
    <TextInput testID={testID} accessibilityLabel={label} value={value} onChangeText={(x) => touch(() => onChange(x))()} autoFocus={focus} maxLength={max} placeholder={label} placeholderTextColor={c.placeholder} returnKeyType="done" style={[styles.field, { color: c.text, borderColor: focus ? c.accent : c.divider }]} />
  );
  const lbl = (x: string) => <Text style={[styles.lbl, { color: c.textDim }]}>{x}</Text>;
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t(field ? "editField" : "addField")}</H2>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {input("kanban.fields.name", t("fieldName"), name, setName, FIELD_NAME_MAX, !field)}
        {field ? null : (
          <>
            {lbl(t("fieldKind"))}
            <PickChips label={t("fieldKind")}>
              {FIELD_KINDS.map((k) => (
                <PickChip key={k} testID={`kanban.fields.kind.${k}`} label={t(KIND_KEY[k])} on={k === kind} onPress={touch(() => setKind(k))} />
              ))}
            </PickChips>
            <Text style={[styles.hint, { color: c.textDim }]}>{t("fieldKindNote")}</Text>
          </>
        )}
        {kind === "NUMBER" ? <View style={styles.gap}>{input("kanban.fields.unit", t("fieldUnit"), unit, setUnit, UNIT_MAX)}</View> : null}
        {kind === "SELECT" ? (
          <>
            {lbl(t("fieldChoices"))}
            <TextInput testID="kanban.fields.choices" accessibilityLabel={t("fieldChoices")} value={choices} onChangeText={(x) => touch(() => setChoices(x))()} multiline textAlignVertical="top" {...(Platform.OS === "web" ? { rows: 4 } : null)} placeholder={t("fieldChoicesEg")} placeholderTextColor={c.placeholder} style={[styles.area, { color: c.text, borderColor: c.divider }]} />
            {field ? <Text style={[styles.hint, styles.under, { color: c.textDim }]}>{t("fieldChoicesNote")}</Text> : null}
          </>
        ) : null}
        <Pressable testID="kanban.fields.show" onPress={() => setShow(!show)} accessible={false} style={styles.show}>
          <View style={styles.mid}>
            <Text style={[styles.showT, { color: c.text }]}>{t("fieldShow")}</Text>
            <Text style={[styles.hint, { color: c.textDim }]}>{t("fieldShowNote")}</Text>
          </View>
          <Toggle testID="kanban.fields.show-switch" label={t("fieldShow")} value={show} onChange={setShow} />
        </Pressable>
      </ScrollView>
      <ErrorLine text={bad ?? error} />
      <CtaButton flat testID="kanban.fields.submit" label={busy ? t("saving") : field ? t("save") : t("addField")} disabled={!name.trim() || busy} onPress={submit} />
      {onDrop ? (
        <Pressable testID="kanban.fields.drop" accessibilityRole="button" onPress={() => onDrop({ was, name, kind, choices, unit, show })} style={styles.drop}>
          <Text style={[styles.dropT, { color: c.status.fail }]}>{t("dropField")}</Text>
        </Pressable>
      ) : null}
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600" },
  area: { minHeight: 116, maxHeight: 220, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, lineHeight: 23 },
  gap: { paddingTop: 12 },
  lbl: { fontSize: 15, lineHeight: 21, paddingTop: 14, paddingBottom: 8 },
  hint: { fontSize: 14, lineHeight: 20 },
  under: { paddingTop: 6 },
  show: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10, marginBottom: 14 },
  mid: { flex: 1, minWidth: 0 },
  showT: { fontSize: 16, lineHeight: 22 },
  drop: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 6 },
  dropT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
