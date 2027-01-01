// แผ่นล่างของจอบอร์ด (KbSheet · วางนอก AiryScreen): ย้ายการ์ดด้วยการแตะ · เพิ่มการ์ด — และแถบข้อความ/ย้อนกลับ
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Keyboard, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { kbErrorText, newKey } from "./api";
import { barButtons } from "./bar";
import type { KbColumn } from "./model";
import { addAttempt, statusOf } from "./net";
import { useKbT } from "./strings";
import type { TemplatesCtl } from "./cardTemplates";
import { CtaButton, KbSheet, Opt, SubHead, useSheetPad } from "./ui";
import type { Bar } from "./useBoard";

/** แบบ MoveSheet.png — แตะคอลัมน์ = ย้ายไปท้ายคอลัมน์นั้น (op cards.move) แล้วปิดแผ่น · "บอร์ดอื่น" (boardMove.tsx) เฉพาะจอการ์ดที่ย้ายข้ามบอร์ดได้ */
export function MoveSheet({ open, title, columnId, columns, onOther, onPick, onClose }: { open: boolean; title: string; columnId: string | null; columns: KbColumn[]; onOther?: () => void; onPick: (columnId: string) => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <KbSheet visible={open} onClose={onClose} testID="kanban.move.sheet">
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
        {onOther ? <Opt testID="kanban.move.other" first={!columns.length} title={t("otherBoard")} go onPress={onOther} /> : null}
      </ScrollView>
      <Text style={[styles.note, { color: c.textDim }]}>{t("moveNote")}</Text>
    </KbSheet>
  );
}

/** ช่องเดียว: ชื่อการ์ด (op cards.create) — ข้อผิดพลาดแสดงในแผ่น ข้อความที่พิมพ์ไม่หาย
 *  โทรศัพท์: ลงคอลัมน์ที่เปิดอยู่ · แท็บเล็ตเห็นทุกคอลัมน์พร้อมกัน จึงมีแถวเลือกคอลัมน์ (`columns`) */
export function AddCardSheet({
  open,
  column,
  columns,
  onColumn,
  onSubmit,
  onLateError,
  onClose,
  templates,
  onTemplate,
}: {
  /** แม่แบบของบอร์ด — ไม่มีแม่แบบ = ไม่มีแถว "จากแม่แบบ" */
  templates: TemplatesCtl;
  /** ใบขึ้นจอทันที แผ่นปิดเลย · false = สร้างไม่สำเร็จ (เหตุอยู่บนแถบ) · title = ชื่อที่พิมพ์ไว้ */
  onTemplate: (tpl: { id: string; title: string }, columnId: string, title?: string) => Promise<boolean>;
  open: boolean;
  column: KbColumn | null;
  columns?: KbColumn[];
  onColumn: (columnId: string) => void;
  onSubmit: (columnId: string, title: string, key: string) => Promise<void>;
  /** ปิดแผ่นไปก่อนแล้วคำขอล้ม — ในแผ่นไม่มีใครเห็นแล้ว */
  onLateError: (e: unknown) => void;
  onClose: () => void;
}) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt] = useState(() => addAttempt(newKey));
  /** ครั้งที่เปิดแผ่นอยู่ตอนนี้ (0 = ปิด) — คำตอบของครั้งก่อนห้ามปิดแผ่น/ล้างข้อความของครั้งนี้ */
  const visit = useRef(0);
  const visits = useRef(0);
  const typed = useRef("");
  typed.current = title.trim();
  /** ขั้นเลือกแม่แบบ */
  const [choosing, setChoosing] = useState(false);
  const chosen = useRef(false);
  const { list, refresh } = templates;
  useEffect(() => {
    if (!open) return;
    chosen.current = false;
    setChoosing(false);
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- อ่านแม่แบบใหม่ครั้งเดียวต่อการเปิดแผ่น
  }, [open]);
  useEffect(() => {
    if (!open) return;
    visit.current = ++visits.current;
    setError(null);
    return () => {
      visit.current = 0;
    };
  }, [open]);
  const text = title.trim();
  const submit = async () => {
    if (!text || busy || !column) return;
    const mine = visit.current;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(column.id, text, attempt.keyFor(column.id, text));
      attempt.settled();
      if (typed.current === text) setTitle("");
      if (visit.current === mine) onClose();
    } catch (e) {
      attempt.settled(e);
      if (visit.current === mine) setError(kbErrorText(e));
      else if (statusOf(e) !== 403) onLateError(e); // 403 = แถบบอกเรื่องสิทธิ์ไปแล้ว
    } finally {
      setBusy(false);
    }
  };
  const pick = (tpl: { id: string; title: string }) => {
    if (chosen.current || !column) return; // แตะรัว = ใบเดียว
    chosen.current = true;
    setTitle("");
    onClose();
    void onTemplate(tpl, column.id, text || undefined).then((ok) => (ok || !text ? undefined : setTitle((now) => now || text))); // ล้ม = ชื่อที่พิมพ์กลับมา
  };
  if (choosing && list.length) {
    return (
      <KbSheet visible={open} onClose={onClose} onBack={() => setChoosing(false)} testID="kanban.template.sheet">
        <SubHead title={t("useTemplateIn", { col: column?.name ?? "" })} onBack={() => setChoosing(false)} />
        <Text style={[styles.gives, { color: c.textDim }]}>{t("tplGives")}</Text>
        {text ? <Text testID="kanban.template.named" style={[styles.gives, { color: c.text }]}>{t("tplNamed", { title: text })}</Text> : null}
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          {list.map((x, i) => (
            // op: cards.createFromTemplate
            <Opt key={x.id} testID={`kanban.template.pick.${x.id}`} first={i === 0} title={x.name} sub={[x.title, x.steps ? t("stepsN", { n: x.steps }) : ""].filter(Boolean).join(" · ")} onPress={() => pick(x)} />
          ))}
        </ScrollView>
      </KbSheet>
    );
  }
  return (
    <KbSheet visible={open} onClose={onClose} testID="kanban.add.sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14}>
        <Text style={[styles.h2, { color: c.text }]} numberOfLines={2}>
          {columns ? t("addCard") : t("addTo", { col: column?.name ?? "" })}
        </Text>
        {columns ? (
          <ScrollView horizontal accessibilityLabel={t("pickColumn")} keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} style={styles.picks} contentContainerStyle={styles.picksIn}>
            {columns.map((x, i) => {
              const on = x.id === column?.id;
              return (
                // ไม่เรียก op — เลือกคอลัมน์ปลายทางอย่างเดียว
                <Pressable key={x.id} testID={`kanban.add.column.${i}`} onPress={() => onColumn(x.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={styles.pickHit}>
                  <View style={[styles.pick, { backgroundColor: on ? c.accent : c.chip.bg }]}>
                    <Text style={[styles.pickT, { color: on ? c.onAccent : c.chip.fg }]}>{x.name}</Text>
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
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
        <CtaButton flat testID="kanban.add.submit" label={busy ? t("adding") : t("addCard")} disabled={!text || busy} onPress={() => void submit()} />
        {list.length && !busy ? (
          <View style={styles.fromTpl}>
            <Opt testID="kanban.add.template" first title={t("useTemplate")} go onPress={() => (Keyboard.dismiss(), setChoosing(true))} />
          </View>
        ) : null}
      </KeyboardFrame>
    </KbSheet>
  );
}

/** แถบเหนือปุ่มหลัก (แบบ Empty.png): ผลการย้าย + ย้อนกลับ · ข้อผิดพลาดใช้แถบเดียวกันมีไอคอนเตือน */
export function UndoBar({ onHeight, bar, screen = "board", canUndo, onUndo, onClose, wide, bottom, stacked = false }: { /** ความสูงจริงของแถบ (จอเผื่อท้ายเนื้อหาให้เลื่อนพ้น) */ onHeight?: (h: number) => void; bar: Bar<unknown> | null; screen?: "board" | "card" | "home" | "search" | "archive" | "list" | "overview" | "settings" | "members" | "labels" | "fields" | "templates" | "views" | "rules" | "reports" | "calendar" | "timeline" | "shelf" | "archived-boards"; canUndo: boolean; onUndo: () => void; onClose: () => void; wide: boolean; bottom: number; /** เรียงกับแถบอื่นในกล่องของผู้เรียก (ไม่ลอยเอง) */ stacked?: boolean }) {
  const { c } = useTheme();
  const t = useKbT();
  // accessibilityLiveRegion เป็นของ Android · iOS ต้องสั่งอ่านเอง
  const say = bar?.text;
  const sayId = bar?.id;
  useEffect(() => {
    if (say && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(say);
  }, [say, sayId]);
  if (!bar) return null;
  const { act, close } = barButtons(bar, canUndo);
  const actBtn = act ? (
    // op: cards.move (กลับที่เดิม) · หน้าแรก: undo / ยกเลิกการทิ้งที่ยังไม่ส่ง · เก็บ/กู้บอร์ด: boards.restore หรือเปิดบอร์ด
    <Pressable testID={`kanban.${screen}.undo`} onPress={onUndo} accessibilityRole="button" style={styles.barBtn}>
      <Text style={[styles.barB, { color: c.onAccent }]}>{t(act)}</Text>
    </Pressable>
  ) : null;
  // ผลล้มข้อความยาว + สองปุ่ม: ปุ่มลองอีกครั้งลงแถวล่าง ข้อความได้เต็มความกว้าง
  const tall = !!bar.bad && !!act && close;
  return (
    <View testID={`kanban.${screen}.${bar.bad ? "error" : "toast"}`} onLayout={onHeight ? (e) => onHeight(e.nativeEvent.layout.height) : undefined} accessibilityLiveRegion="polite" style={[styles.bar, tall && styles.barTall, stacked ? styles.barIn : [wide ? styles.barWide : styles.barPhone, { bottom }], { backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      <View style={styles.barRow}>
        {bar.bad ? <Icon name="alert-circle" size={20} color={c.onAccent} /> : null}
        <Text style={[styles.barT, { color: c.onAccent }]} numberOfLines={stacked && bar.bad ? 12 : bar.long ? 7 : 3}>
          {bar.text}
        </Text>
        {tall ? null : actBtn}
        {close ? (
          <Pressable testID={`kanban.${screen}.toast-close`} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} style={styles.barBtn}>
            <Icon name="x" size={20} color={c.onAccent} />
          </Pressable>
        ) : null}
      </View>
      {tall ? <View style={styles.barLow}>{actBtn}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  sub: { fontSize: 14, lineHeight: 20, paddingBottom: 8 },
  list: { flexGrow: 0, flexShrink: 1 },
  gives: { fontSize: 16, lineHeight: 23, paddingBottom: 8 },
  fromTpl: { marginTop: 6 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, fontSize: 16, lineHeight: 23 },
  bold: { fontWeight: "700" },
  here: { fontSize: 14 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 10 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 14, fontSize: 17, marginTop: 4, marginBottom: 14 },
  picks: { flexGrow: 0, marginHorizontal: -20 },
  picksIn: { paddingHorizontal: 20, gap: 8, paddingBottom: 8 },
  pickHit: { paddingVertical: 3 },
  pick: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  pickT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  err: { fontSize: 16, lineHeight: 22, paddingBottom: 12 },
  bar: { position: "absolute", minHeight: 52, borderRadius: 18, paddingLeft: 18, paddingRight: 8, justifyContent: "center" },
  barTall: { paddingBottom: 4 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  barLow: { flexDirection: "row", justifyContent: "flex-end", marginTop: -6 },
  barPhone: { left: 20, right: 20 },
  barIn: { position: "relative" },
  barWide: { left: 20, width: 420 },
  barT: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500", paddingVertical: 12 },
  barBtn: { minWidth: 44, height: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  barB: { fontSize: 16, fontWeight: "700" },
});
