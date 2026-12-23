// แผ่นล่างของจอบอร์ด (ใช้ Sheet กลาง): ย้ายการ์ดด้วยการแตะ · เพิ่มการ์ด — และแถบข้อความ/ย้อนกลับ
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, PrimaryButton, Sheet } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { kbErrorText, newKey } from "./api";
import type { KbColumn } from "./model";
import { useKbT } from "./strings";
import type { Bar } from "./useBoard";

/** แบบ MoveSheet.png — แตะคอลัมน์ = ย้ายไปท้ายคอลัมน์นั้น (op cards.move) แล้วปิดแผ่น */
export function MoveSheet({ open, title, columnId, columns, onPick, onClose }: { open: boolean; title: string; columnId: string | null; columns: KbColumn[]; onPick: (columnId: string) => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <Sheet visible={open} onClose={onClose} testID="kanban.move.sheet" fit>
      <Text style={[styles.h2, { color: c.text }]}>{t("moveTitle")}</Text>
      <Text style={[styles.sub, { color: c.textDim }]} numberOfLines={2}>
        {title}
      </Text>
      <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
        {columns.map((x, i) => {
          const here = x.id === columnId;
          return (
            <Pressable
              key={x.id}
              testID={`kanban.move.column.${i}`} // op: cards.move
              onPress={() => (here ? onClose() : onPick(x.id))}
              accessibilityRole="button"
              accessibilityState={{ selected: here }}
              style={[styles.opt, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}
            >
              <Text style={[styles.optT, here && styles.bold, { color: c.text }]} numberOfLines={1}>
                {x.name}
              </Text>
              {here ? <Text style={[styles.here, { color: c.textDim }]}>{t("here")}</Text> : null}
              {here ? <Icon name="check" /> : null}
            </Pressable>
          );
        })}
        {/* ย้ายข้ามบอร์ด: cards.move ไม่รองรับ (CROSS_BOARD) — แสดงตามแบบ แต่ปิดไว้ */}
        <Pressable testID="kanban.move.other-board" disabled accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityHint={t("soon")} style={[styles.opt, styles.off, { borderTopWidth: 1, borderTopColor: c.divider }]}>
          <Text style={[styles.optT, { color: c.text }]}>{t("otherBoard")}</Text>
          <Icon name="chevron-right" size={18} color={c.textDim} />
        </Pressable>
      </ScrollView>
      <Text style={[styles.note, { color: c.textDim }]}>{t("moveNote")}</Text>
    </Sheet>
  );
}

/** ช่องเดียว: ชื่อการ์ด (op cards.create) — ข้อผิดพลาดแสดงในแผ่น ข้อความที่พิมพ์ไม่หาย */
export function AddCardSheet({ open, columnName, onSubmit, onClose }: { open: boolean; columnName: string; onSubmit: (title: string, key: string) => Promise<void>; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // รหัสกันกดซ้ำผูกกับข้อความ: กดลองใหม่ด้วยข้อความเดิม (เน็ตหลุดหลังเซิร์ฟเวอร์สร้างไปแล้ว) ไม่ได้การ์ดซ้ำ
  const sent = useRef<{ text: string; key: string } | null>(null);
  useEffect(() => {
    if (open) setError(null);
  }, [open]);
  const text = title.trim();
  const submit = async () => {
    if (!text || busy) return;
    if (sent.current?.text !== text) sent.current = { text, key: newKey() };
    setBusy(true);
    setError(null);
    try {
      await onSubmit(text, sent.current.key);
      sent.current = null;
      setTitle("");
      onClose();
    } catch (e) {
      setError(kbErrorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={open} onClose={onClose} testID="kanban.add.sheet" fit>
      <KeyboardFrame inSheet bottomInset={insets.bottom}>
        <Text style={[styles.h2, { color: c.text }]} numberOfLines={2}>
          {t("addTo", { col: columnName })}
        </Text>
        <TextInput
          testID="kanban.add.title"
          value={title}
          onChangeText={setTitle}
          autoFocus
          maxLength={300}
          placeholder={t("addPlaceholder")}
          placeholderTextColor={c.placeholder}
          returnKeyType="done"
          onSubmitEditing={() => void submit()}
          style={[styles.field, { color: c.text, borderColor: c.accent }]}
        />
        {error ? (
          <Text testID="kanban.add.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
            {error}
          </Text>
        ) : null}
        {/* op: cards.create */}
        <PrimaryButton testID="kanban.add.submit" label={busy ? t("adding") : t("addCard")} disabled={!text || busy} onPress={() => void submit()} />
      </KeyboardFrame>
    </Sheet>
  );
}

/** แถบเหนือปุ่มหลัก (แบบ Empty.png): ผลการย้าย + ย้อนกลับ · ข้อผิดพลาดใช้แถบเดียวกันมีไอคอนเตือน */
export function UndoBar({ bar, onUndo, onClose, wide, bottom }: { bar: Bar | null; onUndo: () => void; onClose: () => void; wide: boolean; bottom: number }) {
  const { c } = useTheme();
  const t = useKbT();
  if (!bar) return null;
  return (
    <View testID={bar.bad ? "kanban.board.error" : "kanban.board.toast"} accessibilityLiveRegion="polite" style={[styles.bar, wide && styles.barWide, { bottom, backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      {bar.bad ? <Icon name="alert-circle" size={20} color={c.onAccent} /> : null}
      <Text style={[styles.barT, { color: c.onAccent }]} numberOfLines={3}>
        {bar.text}
      </Text>
      {bar.undo ? (
        // op: cards.move (กลับที่เดิม)
        <Pressable testID="kanban.board.undo" onPress={onUndo} accessibilityRole="button" style={styles.barBtn}>
          <Text style={[styles.barB, { color: c.onAccent }]}>{t("undo")}</Text>
        </Pressable>
      ) : (
        <Pressable testID="kanban.board.toast-close" onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} style={styles.barBtn}>
          <Icon name="x" size={20} color={c.onAccent} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700", paddingTop: 2 },
  sub: { fontSize: 14, lineHeight: 20, paddingTop: 8, paddingBottom: 8 },
  list: { flexGrow: 0, flexShrink: 1 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500" },
  bold: { fontWeight: "700" },
  here: { fontSize: 14 },
  off: { opacity: 0.4 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10, paddingBottom: 6 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 14, fontSize: 17, marginVertical: 14 },
  err: { fontSize: 16, lineHeight: 22, paddingBottom: 12 },
  bar: { position: "absolute", left: 20, right: 20, minHeight: 52, borderRadius: 18, paddingLeft: 18, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  barWide: { right: undefined, width: 420 },
  barT: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500", paddingVertical: 12 },
  barBtn: { minWidth: 44, height: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  barB: { fontSize: 16, fontWeight: "700" },
});
