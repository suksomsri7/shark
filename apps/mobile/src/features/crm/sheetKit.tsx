// ชิ้นส่วนเล็กของแผ่นล่างชุด C4 (เมนู · ตัวเลือก · ช่องพิมพ์ · ข้อความผิดพลาด) — ขนาดตามแบบ NewTask/ContactMenu/QuickLead
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon, type IconName } from "@/src/components/airy";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { moreBelow } from "./geometry";
import { useCrmT } from "./strings";
import { CtaButton } from "./ui";
import type { Fresh } from "./useFresh";

export function SheetTitle({ title, sub }: { title: string; sub?: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.head}>
      <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
        {title}
      </Text>
      {sub ? <Text style={[styles.sub, { color: c.textDim }]}>{sub}</Text> : null}
    </View>
  );
}

/** แถวเมนู (.row ในแผ่น) — มีลูกศรเมื่อเปิดแผ่นต่อ · `danger` = ตัวแดง · `off` = กดไม่ได้ เพราะอะไร */
export function MenuRow({ label, value, testID, danger = false, arrow = true, first = false, icon, off, onPress }: { label: string; value?: string; testID: string; danger?: boolean; arrow?: boolean; first?: boolean; icon?: IconName; off?: string | null; onPress: () => void }) {
  const { c } = useTheme();
  if (off) {
    return (
      <View testID={testID} accessible accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityLabel={`${label} ${off}`} style={[styles.row, styles.rowOff, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
        <View style={styles.fill}>
          <Text style={[styles.rowT, { color: c.btnOff.fg }]}>{label}</Text>
          <Text style={[styles.offT, { color: c.textDim }]}>{off}</Text>
        </View>
      </View>
    );
  }
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label} ${value}` : label} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      {icon ? <Icon name={icon} size={22} color={c.textDim} /> : null}
      <Text style={[styles.rowT, value ? null : styles.fill, { color: danger ? c.status.fail : c.text }]} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text style={[styles.rowV, { color: c.textDim }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {arrow ? <Icon name="chevron-right" size={18} color={c.textDim} /> : null}
    </Pressable>
  );
}

/** ตัวเลือกเดียวในรายการ (เลือกแล้วมีเครื่องหมายถูก) */
export function ChoiceRow({ label, sub, on, testID, first = false, disabled = false, onPress }: { label: string; sub?: string; on: boolean; testID: string; first?: boolean; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: on, disabled }} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.fill}>
        <Text style={[styles.rowT, on && styles.bold, { color: c.text }]} numberOfLines={1}>
          {label}
        </Text>
        {sub ? <Text style={[styles.sub, { color: c.textDim }]}>{sub}</Text> : null}
      </View>
      {on ? <Icon name="check" /> : null}
    </Pressable>
  );
}

/** ช่องติ๊กยืนยันในแผ่น (.chk) */
export function CheckRow({ label, on, testID, disabled = false, onPress }: { label: string; on: boolean; testID: string; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled }} accessibilityLabel={label} style={styles.check}>
      <View style={[styles.tick, on ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: c.textDim }]}>{on ? <Icon name="check" size={18} color={c.onAccent} /> : null}</View>
      <Text style={[styles.checkT, { color: c.text }]}>{label}</Text>
    </Pressable>
  );
}

/** ชิปเลือกชนิด (NewTask · CallLog) — เลือกแล้วพื้นดำ */
export function PickChip({ label, on, testID, onPress }: { label: string; on: boolean; testID: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.chip, on ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: c.divider }]}>
      <Text style={[styles.chipT, { color: on ? c.onAccent : c.text }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
export function ChipWrap({ children }: { children: ReactNode }) {
  return <View style={styles.wrap}>{children}</View>;
}

/** ชิปบรรทัดเดียว — เกินความกว้าง = เลื่อนแนวนอน ไม่ตกบรรทัด */
export function ChipLine({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.line} contentContainerStyle={styles.lineIn}>
      {children}
    </ScrollView>
  );
}

/** กำลังส่ง (แผ่นที่แตะแล้วบันทึกทันที ไม่มีปุ่มบันทึกให้เปลี่ยนคำ) */
export function BusyText({ on, testID }: { on: boolean; testID: string }) {
  const { c } = useTheme();
  const t = useCrmT();
  return on ? (
    <Text testID={testID} accessibilityLiveRegion="polite" style={[styles.err, { color: c.textDim }]}>
      {t("saving")}
    </Text>
  ) : null;
}

/** ใต้หัวแผ่น (แผ่นชิดล่างจอ: ข้อความตรงนี้โผล่/หาย ปุ่มข้างล่างไม่ขยับ): กำลังถามค่าล่าสุด · ถามไม่ได้ = ลองใหม่ · รู้แล้ว = `children` */
export function FreshNote({ fresh, testID, children }: { fresh: Fresh; testID: string; children?: ReactNode }) {
  const { c } = useTheme();
  const t = useCrmT();
  if (fresh.state === "ok") return <>{children}</>;
  if (fresh.state === "wait") return <Text testID={`${testID}.checking`} accessibilityLiveRegion="polite" style={[styles.note, { color: c.textDim }]}>{t("freshWait")}</Text>;
  return (
    <View style={styles.noteRow}>
      <Text testID={`${testID}.stale`} accessibilityLiveRegion="polite" style={[styles.note, styles.fill, { color: c.status.fail }]}>{t("freshFail")}</Text>
      <TextLink testID={`${testID}.stale-retry`} label={t("retry")} onPress={fresh.retry} />
    </View>
  );
}

/** หน้ายืนยันในแผ่น (ไม่ใช้ Alert): บอกผลทีละบรรทัด → กลับ / ยืนยัน · `danger` = ย้อนไม่ได้ (ปุ่มแดงของธีม) */
export function SureView({ testID, title, effects, error, go, busy = false, disabled = false, danger = false, note, onBack, onGo }: { testID: string; title: string; effects: string[]; error?: string | null; go: string; busy?: boolean; disabled?: boolean; danger?: boolean; note?: ReactNode; onBack: () => void; onGo: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  return (
    <>
      {/* เครื่องเล็ก/ตัวอักษรใหญ่: เนื้อเลื่อนได้ ปุ่มกับเหตุผลที่ปุ่มปิดอยู่ในจอเสมอ */}
      <FadeList testID={`${testID}.sure`}>
        <SheetTitle title={title} />
        <View testID={`${testID}.effects`} style={styles.effects}>
          {effects.map((x) => (
            <Text key={x} style={[styles.effect, { color: c.text }]}>{`• ${x}`}</Text>
          ))}
        </View>
      </FadeList>
      {note}
      <ErrorText testID={`${testID}.error`} text={error} />
      <View style={styles.two}>
        <View style={styles.second}>
          <CtaButton quiet testID={`${testID}.back`} label={t("back")} disabled={busy} onPress={onBack} />
        </View>
        <View style={styles.first}>
          <CtaButton flat danger={danger} testID={`${testID}.confirm`} label={go} disabled={busy || disabled} onPress={onGo} />
        </View>
      </View>
    </>
  );
}

const FADE = 8; // แถบไล่สี 8 ชั้น (ไม่พึ่งโมดูล native ที่ตัวแอปที่ติดตั้งไปแล้วอาจไม่มี)
/** รายการเลื่อนในแผ่น: ยังมีต่อ = จางลงที่ขอบล่าง · เลื่อนสุดแล้ว = หาย · `pad` = ระยะล่างของแผ่นที่กินเข้าไป (รายการยาวถึงขอบล่างจอ · มีปุ่มข้างล่าง = 0)
 *  `toEnd` เปลี่ยนเป็นจริง = เนื้อหาที่เพิ่งโผล่อยู่ท้ายรายการ เลื่อนไปให้เห็นครบ (ปฏิทิน) */
export function FadeList({ testID, pad = 0, toEnd = false, children }: { testID: string; pad?: number; toEnd?: boolean; children: ReactNode }) {
  const { c } = useTheme();
  const [more, setMore] = useState(false);
  const at = useRef({ y: 0, view: 0, all: 0 });
  const see = (x: Partial<typeof at.current>) => setMore(moreBelow(Object.assign(at.current, x)));
  const list = useRef<ScrollView>(null);
  const jump = useRef(false);
  useLayoutEffect(() => {
    jump.current = toEnd;
  }, [toEnd]);
  return (
    <View style={[styles.fadeBox, { marginBottom: -pad }]}>
      <ScrollView
        ref={list}
        testID={testID}
        keyboardShouldPersistTaps="handled"
        style={styles.fadeList}
        contentContainerStyle={{ paddingBottom: pad }}
        persistentScrollbar
        scrollEventThrottle={32}
        onLayout={(e) => see({ view: e.nativeEvent.layout.height })}
        onContentSizeChange={(_w, h) => {
          see({ all: h });
          if (!jump.current) return;
          jump.current = false;
          list.current?.scrollToEnd({ animated: true });
        }}
        onScroll={({ nativeEvent: e }) => see({ y: e.contentOffset.y, view: e.layoutMeasurement.height, all: e.contentSize.height })}
      >
        {children}
      </ScrollView>
      {more ? (
        <View testID={`${testID}.more`} style={[styles.fade, { height: pad + 40 }]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {Array.from({ length: FADE }, (_, i) => (
            <View key={i} style={[styles.fadeIn, { backgroundColor: c.surface, opacity: (i + 1) / FADE }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function FieldLabel({ text }: { text: string }) {
  const { c } = useTheme();
  return <Text style={[styles.lbl, { color: c.textDim }]}>{text}</Text>;
}

export function Box({ value, onChangeText, testID, label, placeholder, focused, onFocus, onBlur, multiline = false, keyboardType, maxLength = 200, autoFocus = false, editable = true, bad = false, noCaps = false }: { value: string; onChangeText: (x: string) => void; testID: string; label: string; placeholder?: string; focused?: boolean; onFocus?: () => void; onBlur?: () => void; multiline?: boolean; keyboardType?: "default" | "phone-pad" | "email-address" | "decimal-pad"; maxLength?: number; autoFocus?: boolean; editable?: boolean; bad?: boolean; noCaps?: boolean }) {
  const { c } = useTheme();
  return (
    <TextInput
      testID={testID}
      accessibilityLabel={label}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={c.textDim}
      multiline={multiline}
      keyboardType={keyboardType}
      autoCapitalize={keyboardType === "email-address" || noCaps ? "none" : undefined}
      autoCorrect={false}
      maxLength={maxLength}
      autoFocus={autoFocus}
      editable={editable}
      onFocus={onFocus}
      onBlur={onBlur}
      style={[styles.field, multiline && styles.multi, value ? styles.set : null, { color: editable ? c.text : c.textDim, borderColor: bad ? c.status.fail : focused ? c.accent : c.divider }]}
    />
  );
}

/** ข้อความผิดพลาดในแผ่น (ไม่ใช้ Alert) */
export function ErrorText({ text, testID }: { text: string | null | undefined; testID: string }) {
  const { c } = useTheme();
  return text ? (
    <Text testID={testID} accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
      {text}
    </Text>
  ) : null;
}

export function TextLink({ label, testID, disabled = false, quiet = false, onPress }: { label: string; testID: string; disabled?: boolean; /** คำสั่งรองข้างหัวข้อ (สีเทาตามแบบ) */ quiet?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} disabled={disabled || !onPress} onPress={onPress} accessibilityRole="button" accessibilityState={{ disabled: disabled || !onPress }} style={styles.link}>
      <Text style={[styles.linkT, { color: disabled || !onPress ? c.btnOff.fg : quiet ? c.textDim : c.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  head: { paddingTop: 2, paddingBottom: 8 },
  h2: { fontSize: 22, lineHeight: 30, fontWeight: "700" },
  sub: { fontSize: 15, lineHeight: 22, paddingTop: 2 },
  row: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 10 },
  rowOff: { paddingVertical: 8 },
  offT: { fontSize: 14, lineHeight: 20 },
  rowT: { flexShrink: 1, fontSize: 16, lineHeight: 23 },
  rowV: { flex: 1, fontSize: 15, lineHeight: 21, textAlign: "right" },
  check: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 12, marginTop: 6, paddingLeft: 2 },
  tick: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  checkT: { flex: 1, fontSize: 16, lineHeight: 22 },
  bold: { fontWeight: "700" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingVertical: 6 },
  chip: { minHeight: 44, borderRadius: 22, borderWidth: 1.5, paddingHorizontal: 15, justifyContent: "center" },
  line: { flexGrow: 0, flexShrink: 0, marginHorizontal: -20 },
  lineIn: { gap: 8, paddingVertical: 6, paddingHorizontal: 20 },
  chipT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  lbl: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingTop: 12, paddingBottom: 6, paddingHorizontal: 4 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 14, fontSize: 17 },
  multi: { minHeight: 96, maxHeight: 180, textAlignVertical: "top" },
  set: { fontWeight: "600" },
  err: { fontSize: 15, lineHeight: 21, paddingTop: 8, paddingHorizontal: 4 },
  note: { fontSize: 14, lineHeight: 21 },
  effects: { gap: 6, paddingTop: 4, paddingBottom: 8 },
  effect: { fontSize: 16, lineHeight: 23 },
  two: { flexDirection: "row", gap: 10, paddingTop: 10 },
  second: { flex: 2 },
  first: { flex: 3 },
  noteRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  fadeBox: { flexGrow: 0, flexShrink: 1 },
  fadeList: { flexGrow: 0, flexShrink: 1 },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0, pointerEvents: "none" },
  fadeIn: { flex: 1 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: 4 },
  linkT: { fontSize: 15, lineHeight: 21, fontWeight: "600", textDecorationLine: "underline" },
});
