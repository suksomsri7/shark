// ชิ้นส่วนเล็กของจอสมาชิก native (M5a · M5b) — ประกอบจากชิ้นส่วนกลาง (airy) + โทเคนธีมล้วน ไม่มีสีฝัง
// ของกลางที่ยังขาด (จดใน REQUESTS): ปุ่มรอง · แถวรายการ · แถบแจ้งผล — ที่นี่เป็นของชั่วคราวจนฐานย้ายเข้ากลาง
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass, Icon, IconBtn, TopBar, type IconName } from "@/src/components/airy";
import { Text, TextInput } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { type } from "@/src/theme/tokens";

/** AiryScreen เว้นบนอย่างน้อย 47 (แถบสถานะโทรศัพท์) · แท็บเล็ตสูง 24 ⇒ ดึงหัวจอขึ้นเท่าส่วนที่เกิน (เท่าหัวจอบอร์ดงาน) */
const SCREEN_MIN_TOP = 47;
const TABLET_TOP = 24;

/** หัวจอ: ปุ่มกลับ (ไม่ใส่ = ไม่มี · `close` = ปุ่ม x ของแผงแท็บเล็ต) · ชื่อชิดซ้าย · ปุ่มขวา */
export function MbTopBar({ title, wide, close, onBack, backLabel, right, testID }: { title: string; wide?: boolean; close?: boolean; onBack?: () => void; backLabel?: string; right?: ReactNode; testID: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.top, wide && [styles.topWide, { marginTop: Math.max(insets.top, TABLET_TOP) - Math.max(insets.top, SCREEN_MIN_TOP) }]]}>
      <TopBar
        left={onBack ? <IconBtn testID={`${testID}.${close ? "close" : "back"}`} icon={close ? "x" : "chevron-left"} label={backLabel} onPress={onBack} /> : <View />}
        center={
          <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide, wide && !onBack && styles.titleFlush, { color: c.text }]} numberOfLines={1}>
            {title}
          </Text>
        }
        right={right}
      />
    </View>
  );
}

/** ปุ่มเพิ่ม: วงกลม + อย่างเดียว ไม่มีคำบนปุ่ม (เจ้าของสั่ง 24 ธ.ค.) — โปรแกรมอ่านจออ่าน `label` · ขนาดเท่าปุ่ม + ของบอร์ดงาน */
export function AddFab({ label, testID, onPress }: { label: string; testID: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.fab, { backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      <Icon name="plus" size={28} color={c.onAccent} />
    </Pressable>
  );
}

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const { c } = useTheme();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.chip.bg }]}>
      <Text style={{ color: c.text, fontSize: size * 0.4, fontWeight: "600" }}>{Array.from(name.trim())[0] ?? "?"}</Text>
    </View>
  );
}

/** แถวรายการ: หลัก · รอง · (ป้ายสถานะ) — ไม่เกิน 3 ชิ้น/แถว */
export function Row({ title, sub, left, badge, good = false, quiet = false, chevron = true, onPress, testID, selected, first }: { title: string; sub?: string; left?: ReactNode; badge?: string; /** ป้ายเขียว (ทำได้) แทนสีเตือน */ good?: boolean; /** แถวที่ทำต่อไม่ได้: ชื่อจาง ป้ายเทา */ quiet?: boolean; chevron?: boolean; onPress?: () => void; testID: string; selected?: boolean; first?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected, disabled: quiet }} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }, selected && { backgroundColor: c.chip.bg }]}>
      {left}
      <View style={styles.mid}>
        <Text style={[styles.rowT, { color: quiet ? c.textDim : c.text }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={[styles.rowS, { color: c.textDim }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {badge ? (
        <View style={[styles.badge, { backgroundColor: good ? c.status.runHalo : quiet ? c.chip.bg : c.warn.bg }]}>
          <Text style={[styles.badgeT, { color: good ? c.text : quiet ? c.textDim : c.warn.fg }]}>{badge}</Text>
        </View>
      ) : null}
      {selected ? <Icon name="check" /> : chevron && onPress ? <Icon name="chevron-right" size={18} color={c.textDim} /> : null}
    </Pressable>
  );
}

export function List({ children }: { children: ReactNode }) {
  return (
    <Glass pad={false} style={styles.list}>
      {children}
    </Glass>
  );
}

/** ข้อเท็จจริงแบบ ป้ายซ้าย ค่าขวา (ตัวเลขชิดขวา) — big = ตัวเลขหลักของแผ่น */
export function Facts({ rows, testID }: { rows: { k: string; v: string; big?: boolean }[]; testID: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={[styles.facts, { backgroundColor: c.chip.bg }]}>
      {rows.map((r) => (
        <View key={r.k} style={styles.factRow}>
          <Text style={[styles.factK, { color: c.textDim }]}>{r.k}</Text>
          <Text style={[r.big ? styles.factBig : styles.factV, { color: c.text }]}>{r.v}</Text>
        </View>
      ))}
    </View>
  );
}

/** ชิปเลือกหนึ่งอย่าง แถวเดียวเลื่อนได้ (วิธีรับเงิน · ผู้รับ · ยอดที่ตั้งไว้) */
export function PickChips<T extends string>({ label, items, value, onPick, testID }: { label?: string; items: { id: T; name: string }[]; value: T | null; onPick: (id: T) => void; testID: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={styles.unitBlock}>
      {label ? <Text style={[styles.label, { color: c.textDim }]}>{label}</Text> : null}
      <ChipScroll>
        {items.map((u) => {
          const on = u.id === value;
          return (
            <Pressable key={u.id} testID={`${testID}.${u.id}`} onPress={() => onPick(u.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.unitChip, { backgroundColor: on ? c.accent : c.chip.bg }]}>
              <Text style={[styles.unitChipT, { color: on ? c.onAccent : c.chip.fg }]} numberOfLines={1}>
                {u.name}
              </Text>
            </Pressable>
          );
        })}
      </ChipScroll>
    </View>
  );
}

export function Heading({ children }: { children: string }) {
  const { c } = useTheme();
  return <Text style={[styles.h, { color: c.textDim }]}>{children}</Text>;
}

/** ปุ่มรอง (พื้นกระจก) — ปุ่มหลักใช้ PrimaryButton กลางเท่านั้น */
export function GhostButton({ label, icon, onPress, testID, danger, disabled }: { label: string; icon?: IconName; onPress?: () => void; testID: string; danger?: boolean; disabled?: boolean }) {
  const { c } = useTheme();
  const fg = danger ? c.status.fail : c.text;
  return (
    <Pressable testID={testID} onPress={disabled ? undefined : onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={[styles.ghost, { backgroundColor: c.chip.bg, opacity: disabled ? 0.5 : 1 }]}>
      {icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text style={[styles.ghostT, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** ช่องกรอกพร้อมป้าย */
export function Field({ label, value, onChangeText, placeholder, testID, keyboardType, multiline, secure, maxLength, autoFocus, large, hint }: { label?: string; value: string; onChangeText: (v: string) => void; placeholder?: string; testID: string; keyboardType?: "default" | "phone-pad" | "decimal-pad" | "number-pad"; multiline?: boolean; secure?: boolean; maxLength?: number; autoFocus?: boolean; large?: boolean; hint?: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.field}>
      {label ? <Text style={[styles.label, { color: c.textDim }]}>{label}</Text> : null}
      <TextInput
        testID={testID}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={c.placeholder}
        keyboardType={keyboardType}
        multiline={multiline}
        secureTextEntry={secure}
        maxLength={maxLength}
        autoFocus={autoFocus}
        autoCorrect={false}
        style={[styles.input, large && styles.inputLarge, multiline && { minHeight: 90, textAlignVertical: "top" }, { color: c.text, borderColor: c.divider, backgroundColor: c.surface }]}
      />
      {hint ? <Text style={[styles.hint, { color: c.textDim }]}>{hint}</Text> : null}
    </View>
  );
}

/** ข้อความผลในจอ (ผิดพลาด/แจ้ง) — ห้ามใช้ Alert */
export function Msg({ text, tone = "info", testID }: { text: string | null; tone?: "info" | "bad" | "ok"; testID: string }) {
  const { c } = useTheme();
  if (!text) return null;
  return (
    <View testID={testID} accessibilityLiveRegion="polite" style={[styles.msg, { backgroundColor: tone === "bad" ? c.warn.bg : c.chip.bg }]}>
      <Icon name={tone === "bad" ? "alert-circle" : tone === "ok" ? "check-circle" : "info"} size={20} color={tone === "bad" ? c.status.fail : c.text} />
      <Text style={[styles.msgT, { color: tone === "bad" ? c.status.fail : c.text }]}>{text}</Text>
    </View>
  );
}

/** แถวชิปแนวนอนเลื่อนได้ (แถวเดียว ไม่พับบรรทัด) */
export function ChipScroll({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <ScrollView testID={testID} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={styles.chipScroll} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/** เลือกสาขา: ชิปแถวเดียวเลื่อนแนวนอน · แต่ละชิปสูง ≥44 · เลือกได้ทีละสาขา · ไม่มีชิปไหนถูกเลือกเมื่อยังไม่เคยเลือก */
export function UnitChips({ label, items, value, onPick, testID, hot, hotLabel }: { label: string; items: { id: string; name: string }[]; value: string | null; onPick: (id: string) => void; testID: string; hot?: boolean; hotLabel?: string }) {
  const { c } = useTheme();
  const warn = !!hot && !value;
  return (
    <View testID={testID} style={[styles.unitBlock, warn && styles.unitHot, warn && { backgroundColor: c.warn.bg }]}>
      <Text testID={`${testID}.label`} style={[styles.label, { color: warn ? c.warn.fg : c.textDim }]}>{warn && hotLabel ? hotLabel : label}</Text>
      <ChipScroll>
        {items.map((u) => {
          const on = u.id === value;
          return (
            <Pressable key={u.id} testID={`${testID}.${u.id}`} onPress={() => onPick(u.id)} accessibilityRole="button" accessibilityState={{ selected: on }} style={[styles.unitChip, { backgroundColor: on ? c.accent : c.chip.bg }]}>
              <Text style={[styles.unitChipT, { color: on ? c.onAccent : c.chip.fg }]} numberOfLines={1}>
                {u.name}
              </Text>
            </Pressable>
          );
        })}
      </ChipScroll>
    </View>
  );
}

/** แตะปุ่มหลักที่ยังกดไม่ได้เพราะยังไม่เลือกสาขา → แถวชิปสาขาเด่นขึ้นชั่วครู่ (ไม่เงียบ) */
export function useUnitNudge(): { hot: boolean; nudge: () => void } {
  const [hot, setHot] = useState(false);
  const tm = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (tm.current && clearTimeout(tm.current)), []);
  const nudge = useCallback(() => {
    setHot(true);
    if (tm.current) clearTimeout(tm.current);
    tm.current = setTimeout(() => setHot(false), 3000);
  }, []);
  return { hot, nudge };
}

/** ครอบปุ่มที่ปิดใช้อยู่: active = แผ่นโปร่งรับการแตะ (ปุ่มปิดใช้รับแตะเองไม่ได้) */
export function TapGuard({ active, onTap, children, testID }: { active: boolean; onTap: () => void; children: ReactNode; testID: string }) {
  return (
    <View>
      {children}
      {active ? <Pressable testID={testID} onPress={onTap} accessibilityRole="button" style={StyleSheet.absoluteFill} /> : null}
    </View>
  );
}

/** ส่วนสาขาของทุกจอที่ทำรายการ: โหลดไม่ได้ = บอก + ลองใหม่ · หลายสาขา = ชิป · สาขาเดียว/ไม่มี = ไม่แสดง */
export function UnitBlock({ units, label, failText, retryLabel, testID, hot, hotLabel }: { hot?: boolean; hotLabel?: string; units: { items: { id: string; name: string }[]; unitId: string | null; setUnit: (id: string) => void; show: boolean; failed: boolean; reload: () => void }; label: string; failText: string; retryLabel: string; testID: string }) {
  if (units.failed) {
    return (
      <View testID={`${testID}-fail`} style={styles.unsure}>
        <Msg testID={`${testID}-fail.text`} text={failText} tone="bad" />
        <GhostButton testID={`${testID}-fail.retry`} label={retryLabel} icon="refresh-cw" onPress={units.reload} />
      </View>
    );
  }
  return units.show ? <UnitChips testID={testID} label={label} items={units.items} value={units.unitId} onPick={units.setUnit} hot={hot} hotLabel={hotLabel} /> : null;
}

/** ผลยังไม่รู้ (เน็ตหลุด/หมดเวลา/5xx): บอกตรง ๆ + ตัวเลขจริงล่าสุด · ปุ่มหลักของจอเปลี่ยนเป็น "ตรวจอีกครั้ง" (ผู้เรียกถือรหัสและเนื้อเดิม)
 *  ตรวจแล้วยังไม่รู้ (stuck) = ปุ่มรอง 2 ปุ่ม: "รายการเข้าแล้ว ปิด" / "ยังไม่เข้า ทำรายการใหม่" (อันหลังออกรหัสใหม่) */
export function UnsureBox({ text, fact, stuckText, stuck, doneLabel, retryLabel, onDone, onRetry, busy, testID, note, retryDisabled }: { text: string; fact?: string | null; note?: string | null; retryDisabled?: boolean; stuckText?: string; stuck?: boolean; doneLabel: string; retryLabel: string; onDone: () => void; onRetry: () => void; busy?: boolean; testID: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={styles.unsure}>
      <Msg testID={`${testID}.text`} text={stuck && stuckText ? stuckText : text} tone="bad" />
      {fact ? (
        <Text testID={`${testID}.fact`} style={[styles.fact, { color: c.text }]}>
          {fact}
        </Text>
      ) : null}
      {note ? <Text testID={`${testID}.note`} style={[styles.fact, { color: c.textDim }]}>{note}</Text> : null}
      {stuck ? (
        <View style={styles.stuckBtns}>
          <GhostButton testID={`${testID}.done`} label={doneLabel} icon="check" disabled={busy} onPress={onDone} />
          <GhostButton testID={`${testID}.retry`} label={retryLabel} icon="rotate-ccw" disabled={busy || retryDisabled} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

/** แถบแจ้งผลลอยเหนือปุ่มหลัก (+ ปุ่ม เช่น ย้อนกลับ) */
export function Toast({ text, bad, action, onAction, onClose, closeLabel, bottom, testID, wide }: { text: string; bad?: boolean; action?: string; onAction?: () => void; onClose: () => void; closeLabel: string; bottom: number; testID: string; wide?: boolean }) {
  const { c } = useTheme();
  return (
    <View testID={testID} accessibilityLiveRegion="polite" style={[styles.toast, wide && styles.toastWide, { bottom, backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      {bad ? <Icon name="alert-circle" size={20} color={c.onAccent} /> : null}
      <Text style={[styles.toastT, { color: c.onAccent }]} numberOfLines={3}>
        {text}
      </Text>
      {action ? (
        <Pressable testID={`${testID}-action`} onPress={onAction} accessibilityRole="button" style={styles.toastBtn}>
          <Text style={[styles.toastB, { color: c.onAccent }]}>{action}</Text>
        </Pressable>
      ) : (
        <Pressable testID={`${testID}-close`} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} style={styles.toastBtn}>
          <Icon name="x" size={20} color={c.onAccent} />
        </Pressable>
      )}
    </View>
  );
}

/** ช่องว่าง: คำอธิบายหนึ่งบรรทัด + (ปุ่มเริ่มส่งเข้ามาเป็น children) */
export function Empty({ title, sub, testID, children }: { title: string; sub?: string; testID: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={styles.empty}>
      <Text style={[styles.emptyT, { color: c.text }]}>{title}</Text>
      {sub ? <Text style={[styles.emptyS, { color: c.textDim }]}>{sub}</Text> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: 12 },
  topWide: { height: 64, justifyContent: "center", paddingRight: 20 },
  title: { alignSelf: "stretch", fontSize: 19, lineHeight: 26, fontWeight: "700" },
  titleFlush: { marginLeft: -40 }, // ไม่มีปุ่มกลับ (แท็บเล็ต): TopBar กลางยังเว้นที่ปุ่ม 44 — ดึงชื่อมาชิดแนวคอลัมน์
  titleWide: { fontSize: 22, lineHeight: 30 },
  fab: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  avatar: { alignItems: "center", justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, paddingVertical: 10, paddingHorizontal: 16 },
  mid: { flex: 1, minWidth: 0 },
  rowT: { fontSize: 17, lineHeight: 23, fontWeight: "600" },
  rowS: { fontSize: type.body, lineHeight: 22 },
  badge: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  badgeT: { fontSize: type.sub, fontWeight: "600" },
  list: { overflow: "hidden" },
  h: { fontSize: type.body, lineHeight: 22, fontWeight: "600", paddingTop: 22, paddingBottom: 8, paddingHorizontal: 4 },
  ghost: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  ghostT: { fontSize: 16, fontWeight: "600" },
  field: { gap: 6 },
  label: { fontSize: type.body, lineHeight: 22, fontWeight: "600" },
  input: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 12, fontSize: 17 },
  inputLarge: { fontSize: 34, minHeight: 74, fontWeight: "700", textAlign: "right" },
  hint: { fontSize: type.sub, lineHeight: 20 },
  msg: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  msgT: { flex: 1, fontSize: 16, lineHeight: 22 },
  toast: { position: "absolute", left: 20, right: 20, minHeight: 52, borderRadius: 18, paddingLeft: 18, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  toastWide: { right: undefined, width: 440 },
  toastT: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500", paddingVertical: 12 },
  toastBtn: { minWidth: 44, height: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  toastB: { fontSize: 16, fontWeight: "700" },
  unsure: { gap: 10 },
  chipScroll: { flexGrow: 0 },
  chipRow: { flexDirection: "row", gap: 8, paddingRight: 4 },
  unitBlock: { gap: 8, paddingTop: 6 },
  unitHot: { borderRadius: 14, paddingHorizontal: 10, paddingBottom: 8 },
  fact: { fontSize: 17, lineHeight: 24, fontWeight: "600" },
  stuckBtns: { gap: 10 },
  unitChip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center" },
  unitChipT: { fontSize: 16, fontWeight: "600" },
  facts: { borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  factRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  factK: { fontSize: 16, lineHeight: 22, flexShrink: 0 },
  factV: { fontSize: 16, lineHeight: 22, fontWeight: "600", textAlign: "right", flexShrink: 1 },
  factBig: { fontSize: 24, lineHeight: 32, fontWeight: "700", textAlign: "right", flexShrink: 1 },
  empty: { alignItems: "center", paddingTop: 56, paddingHorizontal: 12, gap: 6 },
  emptyT: { fontSize: 20, lineHeight: 28, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center", marginBottom: 10 },
});
