// ป้ายกำกับของบอร์ด (K7a · แบบ Labels.png) — ทุกคนที่เห็นบอร์ดดูได้ (op: labels.list) · เพิ่มได้ = ผู้แก้ไขขึ้นไป (op: labels.create)
//   🔴 แก้/ลบ: ประตูแอปยังปิดคำสั่ง ⇒ แถวแตะไม่ได้จนกว่าเซิร์ฟเวอร์จะบอก viewerCan.editLabel / deleteLabel (คำขอใน K7a-notes)
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { Ask, ErrorLine, useSubmit } from "@/src/features/kanban/boardSheets";
import { H2 } from "@/src/features/kanban/cardSheets";
import { dotColor, type LabelColor } from "@/src/features/kanban/colors";
import { Empty, List } from "@/src/features/kanban/HomeBody";
import { sameName, type SetData, type SetLabel } from "@/src/features/kanban/settingsStore";
import { Note, SetRow, SettingsGate, SettingsScreen } from "@/src/features/kanban/settingsUi";
import { useKbT } from "@/src/features/kanban/strings";
import { CtaButton, KbSheet, useSheetPad } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";
import { useTheme } from "@/src/theme/index";

const COLORS: LabelColor[] = ["AMBER", "RED", "BLUE", "GREEN", "PURPLE", "SLATE"];
type Open = { id: string | null; drop?: true };

export default function KanbanLabelsScreen() {
  const { c } = useTheme();
  const t = useKbT();
  const [open, setOpen] = useState<Open | null>(null);
  return (
    <SettingsGate>
      {(at) => (
        <SettingsScreen
          key={at.boardId}
          {...at}
          screen="labels"
          parts="labels"
          title={t("labelsTitle")}
          add={{ label: t("addLabel"), on: (d) => d.can.labelAdd, press: () => setOpen({ id: null }), hide: !!open }}
          sheet={(ctl, d) => <LabelSheet ctl={ctl} d={d} open={open} setOpen={setOpen} />}
        >
          {(_, d) => {
            const list = d.labels ?? [];
            const tap = d.can.labelEdit || d.can.labelDrop;
            if (!list.length) return <Empty testID="kanban.labels.empty" icon="tag" title={t("boardNoLabels")} sub={t("noLabelsSub")} />;
            return (
              <>
                <List>
                  {list.map((l, i) => (
                    // ป้ายที่เพิ่งเพิ่มยังไม่มี id จริง = แตะได้เมื่อบันทึกเสร็จ
                    <SetRow key={l.id} testID={`kanban.labels.row.${l.id}`} first={i === 0} lead={<View style={styles.lead}><View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} /></View>} title={l.name} value={l.cards === null ? null : t("cards", { n: l.cards })} onPress={tap && !l.id.startsWith("new-") ? () => setOpen({ id: l.id }) : undefined} />
                  ))}
                </List>
                {tap ? <Note>{t("labelsNote")}</Note> : null}
              </>
            );
          }}
        </SettingsScreen>
      )}
    </SettingsGate>
  );
}

function LabelSheet({ ctl, d, open, setOpen }: { ctl: SettingsCtl; d: SetData; open: Open | null; setOpen: (o: Open | null) => void }) {
  const t = useKbT();
  const close = () => setOpen(null);
  const label = open?.id ? d.labels?.find((x) => x.id === open.id) : undefined;
  // สิทธิ์หาย หรือป้ายถูกลบไปแล้วขณะแผ่นเปิด = ไม่มีแผ่น
  const on = !!open && (open.id === null ? d.can.labelAdd : !!label && (open.drop ? d.can.labelDrop : d.can.labelEdit || d.can.labelDrop));
  const back = () => (open?.drop && label ? setOpen({ id: label.id }) : close());
  return (
    <KbSheet visible={on} onClose={close} onBack={back} testID="kanban.labels.sheet">
      {!on ? null : open.drop && label ? (
        // op: labels.delete
        <Ask title={t("dropLabelAsk", { name: label.name })} note={label.cards === null ? t("dropLabelAny") : label.cards ? t("dropLabelNote", { n: label.cards }) : t("dropLabelNone")} yes={t("deleteYes")} onBack={back} onYes={() => (ctl.store.dropLabel(label.id), close())} />
      ) : (
        <LabelForm key={label?.id ?? "new"} ctl={ctl} d={d} label={label} onClose={close} onDrop={label && d.can.labelDrop ? () => setOpen({ id: label.id, drop: true }) : undefined} />
      )}
    </KbSheet>
  );
}

/** op: labels.create / labels.update — แผ่นรอผล ล้มแล้วชื่อที่พิมพ์ยังอยู่ */
function LabelForm({ ctl, d, label, onClose, onDrop }: { ctl: SettingsCtl; d: SetData; label?: SetLabel; onClose: () => void; onDrop?: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [was] = useState(label);
  const [text, setText] = useState(was?.name ?? "");
  // สีเริ่มต้นของป้ายใหม่ = สีที่บอร์ดยังใช้น้อยที่สุด
  const [color, setColor] = useState(() => was?.color ?? [...COLORS].sort((a, b) => uses(d, a) - uses(d, b))[0]!);
  const [local, setLocal] = useState<string | null>(null);
  const { busy, error, run } = useSubmit(onClose, ctl.fail);
  const name = text.trim();
  const can = label ? d.can.labelEdit : true;
  const submit = () => {
    if (!name || busy) return;
    if (sameName(d.labels, name, label?.id)) return setLocal(t("sameLabel"));
    setLocal(null);
    void run(() => (label ? ctl.store.editLabel(label.id, { name, color }) : ctl.store.addLabel({ name, color })), () => {});
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14}>
      <H2>{label ? (can ? t("editLabel") : label.name) : t("addLabel")}</H2>
      {can ? (
        <>
          <TextInput testID="kanban.labels.name" accessibilityLabel={t("labelPlaceholder")} value={text} onChangeText={(x) => (setText(x), setLocal(null))} autoFocus={!label} maxLength={40} placeholder={t("labelPlaceholder")} placeholderTextColor={c.placeholder} returnKeyType="done" onSubmitEditing={submit} style={[styles.field, { color: c.text, borderColor: c.accent }]} />
          <View accessibilityRole="radiogroup" accessibilityLabel={t("labelColor")} style={styles.colors}>
            {COLORS.map((x) => {
              const on = x === color;
              return (
                <Pressable key={x} testID={`kanban.labels.color.${x}`} onPress={() => setColor(x)} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={t(`color${x}`)} style={[styles.ring, { borderColor: on ? c.accent : "transparent" }]}>
                  <View style={[styles.swatch, { backgroundColor: dotColor(c, x) }]}>{on ? <Icon name="check" size={18} color={c.surface} /> : null}</View>
                </Pressable>
              );
            })}
          </View>
          <ErrorLine text={local ?? error} />
          <CtaButton flat testID="kanban.labels.submit" label={busy ? t("saving") : label ? t("save") : t("addLabel")} disabled={!name || busy} onPress={submit} />
        </>
      ) : null}
      {onDrop ? (
        <Pressable testID="kanban.labels.drop" accessibilityRole="button" onPress={onDrop} style={styles.drop}>
          <Text style={[styles.dropT, { color: c.status.fail }]}>{t("dropLabel")}</Text>
        </Pressable>
      ) : null}
    </KeyboardFrame>
  );
}
const uses = (d: SetData, color: string) => (d.labels ?? []).filter((l) => l.color === color).length;

const styles = StyleSheet.create({
  lead: { width: 12, alignItems: "flex-start" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600" },
  colors: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 16 },
  ring: { width: 48, height: 48, borderRadius: 24, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  swatch: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  drop: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 6 },
  dropT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
