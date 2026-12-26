// ชิ้นส่วนของตัวสร้างกฎ (K7c · แบบ RuleBuilder / RuleStep2–4 · ขนาดจาก kb.css .pick .steps .lbl .field .btn2) — ใช้ที่จอเดียว
import { useCallback, useEffect, useRef, type ReactNode, type RefObject } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, View, type TextInputProps } from "react-native";
import { Icon, type IconName } from "@/src/components/airy";
import { Text, TextInput } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { revealBy, RevealCtx, useReveal } from "./reveal";

/** เนื้อของแต่ละขั้น: เลื่อนได้ และเลื่อนช่องที่โฟกัสให้พ้นคีย์บอร์ดเอง (พื้นที่หดเมื่อไหร่ก็คิดใหม่) */
export function FormScroll({ scroll, children }: { scroll: RefObject<ScrollView | null>; children: ReactNode }) {
  const box = useRef<View>(null);
  const field = useRef<View | null>(null);
  const y = useRef(0);
  const fit = useCallback(() => {
    field.current?.measureInWindow((_x, top, _w, h) =>
      box.current?.measureInWindow((_bx, vTop, _bw, vh) => {
        const by = revealBy({ top, bottom: top + h }, { top: vTop, bottom: vTop + vh });
        if (by) scroll.current?.scrollTo({ y: Math.max(0, y.current + by), animated: true });
      }),
    );
  }, [scroll]);
  const show = useCallback((f: View | null) => ((field.current = f), fit()), [fit]);
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", fit);
    return () => sub.remove();
  }, [fit]);
  return (
    <RevealCtx.Provider value={show}>
      <View ref={box} collapsable={false} style={styles.fill}>
        <ScrollView ref={scroll} testID="kanban.rule.body" style={styles.fill} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} scrollEventThrottle={16} onScroll={(e) => void (y.current = e.nativeEvent.contentOffset.y)} onLayout={fit}>
          {children}
        </ScrollView>
      </View>
    </RevealCtx.Provider>
  );
}

/** แถบบอกขั้น 4 ช่วง */
export function Steps({ at }: { at: number }) {
  const { c } = useTheme();
  return (
    <View style={styles.steps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[1, 2, 3, 4].map((i) => (
        <View key={i} style={[styles.step, { backgroundColor: i <= at ? c.accent : c.chip.bg }]} />
      ))}
    </View>
  );
}

/** ตัวเลือกหนึ่งใบ (.pick) · เลือกอยู่ = ขอบเข้ม + เครื่องหมายถูก */
export function PickCard({ testID, title, sub, on = false, go = false, onPress }: { testID: string; title: string; sub?: string; on?: boolean; /** เปิดแผ่นต่อ */ go?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole={go && !on ? "button" : "radio"} accessibilityState={go && !on ? undefined : { checked: on }} accessibilityLabel={sub ? `${title}, ${sub}` : title} style={[styles.pick, { backgroundColor: c.surface, borderColor: on ? c.accent : c.divider }, on && styles.pickOn]}>
      <View style={styles.mid}>
        <Text style={[styles.t, { color: c.text }]}>{title}</Text>
        {sub ? <Text style={[styles.s, { color: c.textDim }]}>{sub}</Text> : null}
      </View>
      {on ? <Icon name="check" size={22} /> : null}
    </Pressable>
  );
}

/** ช่องประกอบที่เปิดแผ่นเลือก (.pick + .lbl) */
export function RowCard({ testID, label, value, empty = false, top = false, onPress }: { testID: string; label: string; value: string; /** ยังไม่ได้เลือก */ empty?: boolean; /** ใบแรกใต้ตัวเลือก (เว้น 18) */ top?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${value}`} style={[styles.pick, top && styles.top, { backgroundColor: c.surface, borderColor: c.divider }]}>
      <Text style={[styles.lbl, { color: c.textDim }]}>{label}</Text>
      <Text style={[styles.val, { color: empty ? c.textDim : c.text }]} numberOfLines={2}>
        {value}
      </Text>
      <Icon name="chevron-right" size={18} color={c.textDim} />
    </Pressable>
  );
}

/** ช่องพิมพ์มีหัวข้อ · `short` = ช่องตัวเลขอยู่บรรทัดเดียวกับหัวข้อ */
export function TextBox({ testID, label, note, short = false, top = false, strong = false, style, ...p }: { testID: string; label: string; note?: string; short?: boolean; top?: boolean; /** ขอบเข้ม (ช่องหลักของขั้น 4 ตามแบบ) */ strong?: boolean } & TextInputProps) {
  const { c } = useTheme();
  const { ref, ...focus } = useReveal();
  const input = (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      placeholderTextColor={c.placeholder}
      autoCorrect={false}
      {...focus}
      {...p}
      style={[styles.input, short && styles.inputShort, p.multiline && styles.inputTall, { color: c.text }, style]}
    />
  );
  return (
    <View ref={ref} collapsable={false} style={top && styles.top}>
      <View style={[styles.pick, short ? null : styles.boxTall, { backgroundColor: c.surface, borderColor: strong ? c.accent : c.divider }]}>
        <Text style={[short ? styles.lbl : styles.head, { color: c.textDim }]}>{label}</Text>
        {input}
      </View>
      {note ? <Hint text={note} /> : null}
    </View>
  );
}

export function Hint({ text, testID, inCard = false }: { text: string; testID?: string; /** อยู่ในการ์ด (ชิดแนวเดียวกับแถว) */ inCard?: boolean }) {
  const { c } = useTheme();
  return (
    <Text testID={testID} style={[styles.hint, inCard && styles.hintIn, { color: c.textDim }]}>
      {text}
    </Text>
  );
}

/** ปุ่มไอคอนขนาดแตะ 44 ในการ์ด · ปิดได้ */
export function MiniBtn({ testID, icon, label, off = false, onPress }: { testID: string; icon: IconName; label: string; off?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} style={styles.mini}>
      <Icon name={icon} size={20} color={off ? c.btnOff.fg : c.icon} />
    </Pressable>
  );
}

/** การ์ดของข้อที่ใส่ไว้แล้ว (เงื่อนไข · การกระทำ): แตะตัวการ์ด = แก้ · ปุ่มเล็กขวา */
export function DoneCard({ testID, title, onPress, right, children }: { testID: string; title: string; onPress?: () => void; right: ReactNode; children?: ReactNode }) {
  const { c } = useTheme();
  const head = <Text style={[styles.t, { color: c.text }]}>{title}</Text>;
  return (
    <View testID={testID} style={[styles.done, { backgroundColor: c.surface, borderColor: c.divider }]}>
      <View style={styles.doneTop}>
        {onPress ? (
          <Pressable testID={`${testID}.open`} onPress={onPress} accessibilityRole="button" style={styles.doneMain}>
            {head}
          </Pressable>
        ) : (
          <View style={styles.doneMain}>{head}</View>
        )}
        {right}
      </View>
      {children}
    </View>
  );
}

/** ปุ่มรอง (.btn2) */
export function SoftBtn({ testID, label, disabled = false, onPress }: { testID: string; label: string; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const fg = disabled ? c.btnOff.fg : c.text;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={[styles.soft, { backgroundColor: c.chip.bg }]}>
      <Text style={[styles.softT, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** เพิ่มอีกข้อ: วงกลม + (มติเจ้าของ: ปุ่มเพิ่ม = เครื่องหมาย + ไม่ใช่แถบยาว) มีคำอธิบายใต้ปุ่ม */
export function AddRound({ testID, label, onPress }: { testID: string; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.add}>
      <View style={[styles.addO, { backgroundColor: c.chip.bg }]}>
        <Icon name="plus" size={24} />
      </View>
      <Text style={[styles.s, { color: c.textDim }]}>{label}</Text>
    </Pressable>
  );
}

export function Box({ testID, children }: { testID?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={[styles.box, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  page: { paddingHorizontal: 20, paddingBottom: 24 },
  /** เว้นล่าง 12: เนื้อที่เลื่อนขึ้นหายไปก่อนถึงแถบ ไม่ชนกัน */
  steps: { flexDirection: "row", gap: 6, paddingTop: 6, paddingBottom: 12, paddingHorizontal: 20 },
  step: { flex: 1, height: 5, borderRadius: 3 },
  pick: { minHeight: 58, borderWidth: 1.5, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16, marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10 },
  pickOn: { borderWidth: 2, paddingVertical: 9.5, paddingHorizontal: 15.5 },
  top: { marginTop: 18 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
  s: { fontSize: 16, lineHeight: 22 },
  lbl: { width: 108, fontSize: 16, lineHeight: 22 },
  val: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 23, fontWeight: "600" },
  head: { fontSize: 16, lineHeight: 22 },
  boxTall: { flexDirection: "column", alignItems: "stretch", gap: 0 },
  input: { fontSize: 17, minHeight: 40, padding: 0, fontWeight: "600" },
  inputShort: { flex: 1, minWidth: 0 },
  inputTall: { minHeight: 96, maxHeight: 220, paddingTop: 8, textAlignVertical: "top", fontWeight: "400" },
  hint: { fontSize: 16, lineHeight: 23, paddingTop: 8, paddingHorizontal: 4 },
  hintIn: { paddingHorizontal: 0, paddingRight: 10, paddingBottom: 6 },
  mini: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  done: { borderWidth: 1.5, borderRadius: 16, marginTop: 10, paddingLeft: 16, paddingRight: 6, paddingVertical: 6 },
  doneTop: { flexDirection: "row", alignItems: "center" },
  doneMain: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center" },
  soft: { minHeight: 48, borderRadius: 24, marginTop: 14, paddingHorizontal: 20, paddingVertical: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  softT: { fontSize: 16, lineHeight: 23, fontWeight: "600", textAlign: "center" },
  add: { alignSelf: "center", alignItems: "center", gap: 6, paddingTop: 16, paddingHorizontal: 16 },
  addO: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  box: { borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, marginTop: 16 },
});
