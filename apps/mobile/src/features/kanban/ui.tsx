// ชิ้นส่วนเฉพาะของบอร์ดงานที่ของกลาง (components/airy) ให้ผลไม่ตรงแบบที่อนุมัติ — ควรย้ายเข้ากลางภายหลัง (รายการอยู่ใน K4-notes)
//   ขนาดทุกค่าอ่านจาก ledger/native-plan/kanban-mockups/kb.css · สีจาก useTheme เท่านั้น
import { pillScrollTo } from "./pillsScroll";
import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/src/components/airy";
import { useLekaaSuppress } from "@/src/components/lekaa/core";
import { useWideScreen } from "@/src/components/ui/page";
import { Text, TextInput } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import type { KbLoadFail } from "./api";
import { lateColors } from "./colors";
import { useKbT } from "./strings";

/** ความสูงปุ่มหลัก (.cta) */
export const CTA_H = 58;
/** ปุ่มกลม + มุมล่างขวา (เจ้าของสั่ง 24 ธ.ค. แทนแถบยาว) */
export const FAB = 60;
/** แถบย้อนกลับเหนือปุ่ม + */
export const TOAST_BOTTOM = CTA_BOTTOM + FAB + 14;
/** เว้นท้ายรายการ: การ์ดใบสุดท้ายเลื่อนพ้นปุ่ม + ได้ */
export const LIST_PAD = CTA_BOTTOM + FAB + 20;
/** เว้นล่างในแผ่น (.sheet padding-bottom 30) — เครื่องที่มีแถบโฮมสูงกว่า เว้นตามเครื่อง */
export const useSheetPad = () => Math.max(30, useSafeAreaInsets().bottom + 10);

/** ไอคอนกรอง = ขีดสามเส้นลดหลั่น (Feather มีแต่รูปกรวย) */
function FilterLines({ color }: { color: string }) {
  return (
    <View style={styles.lines}>
      {[16, 11, 5.5].map((w) => (
        <View key={w} style={[styles.line, { width: w, backgroundColor: color }]} />
      ))}
    </View>
  );
}

/** ปุ่มไอคอนเปล่า ไม่มีพื้น เป้าแตะ 44 (.ib) · ไม่ส่ง onPress = ยังไม่เปิดใช้ */
export function PlainIconBtn({ icon, label, testID, onPress }: { icon: IconName | "filter-lines"; label: string; testID: string; onPress?: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !onPress }} accessibilityHint={onPress ? undefined : t("soon")} style={styles.ib}>
      {icon === "filter-lines" ? <FilterLines color={c.icon} /> : <Icon name={icon} size={icon === "chevron-left" ? 25 : 22} />}
    </Pressable>
  );
}

/** ปุ่มหลัก (.cta) — ไอคอน 22 ห่างคำ 8 · น้ำหนัก/ขนาดตัวอักษรตามภาพที่อนุมัติ */
export function CtaButton({ label, testID, icon, flat = false, quiet = false, danger = false, disabled = false, onPress }: { label: string; testID: string; icon?: IconName; /** ปุ่มรองที่ทำแล้วเสียของ = ตัวอักษรแดง */ danger?: boolean; /** ในแผ่น = ไม่มีเงา */ flat?: boolean; /** ปุ่มรองคู่กับปุ่มหลัก (ยกเลิก) */ quiet?: boolean; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const fg = disabled ? c.btnOff.fg : danger ? lateColors(c).fg : quiet ? c.text : c.onAccent;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={[styles.cta, { backgroundColor: disabled ? c.btnOff.bg : quiet ? c.chip.bg : c.accent }, flat || quiet || disabled ? null : shadow(c.accentShadow)]}>
      {icon ? <Icon name={icon} size={22} color={fg} /> : null}
      <Text style={[styles.ctaT, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

/** ปุ่มเพิ่ม: วงกลม + ลอยมุมล่างขวาของเนื้อหา · ไม่มีคำบนปุ่ม โปรแกรมอ่านจออ่าน `label` */
export function AddFab({ label, testID, wide, onPress }: { label: string; testID: string; wide: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={[styles.fab, wide && styles.fabWide, { backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      <Icon name="plus" size={28} color={c.onAccent} />
    </Pressable>
  );
}

/** แถบสลับ (.seg) — `Segment` ของกลางตัวอักษร 14 และช่องที่ไม่เลือกบางกว่าแบบ */
export function KbTabs<K extends string>({ tabs, value, testID, onChange }: { tabs: { key: K; label: string }[]; value: K; testID: string; onChange: (key: K) => void }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.seg, { backgroundColor: c.seg.track }]}>
      {tabs.map((x) => {
        const on = x.key === value;
        return (
          <Pressable key={x.key} testID={`${testID}.${x.key}`} onPress={() => onChange(x.key)} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.segIn, on && [{ backgroundColor: c.seg.on }, shadow(c.seg.onShadow)]]}>
            <Text style={[styles.segT, { color: on ? c.seg.onFg : c.seg.fg }]} numberOfLines={1}>
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** แถวป้ายกลมเลือกได้ทีละอัน (Rules.png · Reports.png: เลือกบอร์ด · เลือกแท็บ) — เลื่อนข้างเมื่อไม่พอ · เป้าแตะสูง 44
 *  `down` = ปุ่มที่เปิดแผ่นเลือก (ขึ้นลูกศรลง) ไม่ใช่ตัวเลือกในแถว */
export function Pills<K extends string>({ items, value, testID, onChange, wrap = false }: { items: { key: K; label: string; down?: boolean; /** เสียงอ่านจอ (ไม่ส่ง = ใช้ label) */ a11y?: string }[]; value: K | null; testID: string; onChange: (key: K) => void; wrap?: boolean }) {
  const { c } = useTheme();
  const scroll = useRef<ScrollView>(null);
  const at = useRef(new Map<string, { x: number; w: number }>());
  const view = useRef(0);
  const offset = useRef(0);
  /** ป้ายที่เลือกไม่อยู่ในจอเต็มใบ = เลื่อนเข้ามา (ไม่งั้นมองไม่เห็นว่าเลือกอะไร) · อยู่ในจอแล้ว = ไม่ขยับ */
  const show = useCallback(() => {
    const p = value === null ? undefined : at.current.get(value);
    if (!p) return;
    const to = pillScrollTo({ ...p, view: view.current, offset: offset.current });
    if (to !== null) {
      offset.current = to;
      scroll.current?.scrollTo({ x: to, animated: false });
    }
  }, [value]);
  useEffect(show, [show]);
  const body = items.map((x) => {
    const on = x.key === value;
    return (
      <Pressable key={x.key} testID={`${testID}.${x.key}`} onLayout={(e) => (at.current.set(x.key, { x: e.nativeEvent.layout.x, w: e.nativeEvent.layout.width }), on && show())} onPress={() => onChange(x.key)} accessibilityRole={x.down ? "button" : "tab"} accessibilityLabel={x.a11y ?? x.label} accessibilityState={x.down ? undefined : { selected: on }} style={[styles.pill, { backgroundColor: on ? c.accent : c.chip.bg }]}>
        <Text style={[styles.pillT, { color: on ? c.onAccent : c.textDim }]} numberOfLines={1}>
          {x.label}
        </Text>
        {x.down ? <Icon name="chevron-down" size={16} color={on ? c.onAccent : c.textDim} /> : null}
      </Pressable>
    );
  });
  const role = items.every((x) => x.down) ? undefined : "tablist";
  return wrap ? (
    <View accessibilityRole={role} style={styles.pillWrap}>
      {body}
    </View>
  ) : (
    <ScrollView ref={scroll} horizontal accessibilityRole={role} onLayout={(e) => ((view.current = e.nativeEvent.layout.width), show())} onScroll={(e) => void (offset.current = e.nativeEvent.contentOffset.x)} scrollEventThrottle={32} showsHorizontalScrollIndicator={false} style={styles.pillScroll} contentContainerStyle={styles.pillIn}>
      {body}
    </ScrollView>
  );
}

/** ช่องค้นหา (.field 48) — `focus` = ขอบเข้ม (Search.png) */
export function FindField({ testID, label, value, focus = false, onChange }: { testID: string; label: string; value: string; focus?: boolean; onChange: (x: string) => void }) {
  const { c } = useTheme();
  return (
    <View style={[styles.find, { backgroundColor: c.surface, borderColor: focus ? c.accent : c.divider }]}>
      <Icon name="search" size={18} color={c.text} />
      <TextInput testID={testID} accessibilityLabel={label} value={value} onChangeText={onChange} autoFocus={focus} placeholder={label} placeholderTextColor={c.textDim} autoCorrect={false} maxLength={200} returnKeyType="search" clearButtonMode="while-editing" style={[styles.findIn, { color: c.text }, value ? styles.findOn : null]} />
    </View>
  );
}

/** แผ่นล่างชิดขอบจอ มนเฉพาะมุมบน 28 (.dim .sheet) — 🔴 ต้องวางนอก AiryScreen ม่านจึงคลุมเต็มจอรวมแถบบนสุดและรางซ้าย
 *  แท็บเล็ต: กว้างไม่เกิน 560 กลางจอ (ไม่มีแบบ · แถวยาวเต็มจออ่านยาก) */
export function KbSheet({ visible, onClose, onBack = onClose, testID, children }: { visible: boolean; onClose: () => void; /** ปุ่มย้อนของ Android (แผ่นหลายขั้น = ถอยหนึ่งขั้น) */ onBack?: () => void; testID: string; children?: ReactNode }) {
  const { c } = useTheme();
  const t = useKbT();
  const wide = useWideScreen();
  const pad = useSheetPad();
  useLekaaSuppress(visible);
  // ปุ่มย้อนของ Android ปิดแผ่นก่อน ไม่ย้อนจอข้างหลัง (เฉพาะเมื่อจอนี้อยู่ข้างหน้า)
  useFocusEffect(
    useCallback(() => {
      if (!visible) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        onBack();
        return true;
      });
      return () => sub.remove();
    }, [visible, onBack]),
  );
  if (!visible) return null;
  return (
    <View testID={testID} accessibilityViewIsModal style={[StyleSheet.absoluteFill, styles.sheetRoot]}>
      <Pressable testID={`${testID}-dim`} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} style={[StyleSheet.absoluteFill, { backgroundColor: c.dim }]} />
      <View style={[styles.sheet, wide && styles.sheetWide, { backgroundColor: c.surface, paddingBottom: pad }]}>
        <View style={[styles.grab, { backgroundColor: c.sheet.grab }]} />
        {children}
      </View>
    </View>
  );
}

/** หัวของขั้นย่อย: ปุ่มถอย + ชื่อ */
export function SubHead({ title, onBack }: { title: string; onBack: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={styles.subHead}>
      <PlainIconBtn testID="kanban.sheet.back" icon="chevron-left" label={t("back")} onPress={onBack} />
      <Text accessibilityRole="header" style={[styles.subT, { color: c.text }]} numberOfLines={1}>
        {title}
      </Text>
    </View>
  );
}
export function Opt({ testID, first, title, sub, go = false, right, onPress }: { right?: ReactNode; testID: string; first: boolean; title: string; sub?: string; go?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" style={[styles.opt, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.optMid}>
        <Text style={[styles.optT, { color: c.text }]} numberOfLines={1}>
          {title}
        </Text>
        {sub ? <Text style={[styles.optS, { color: c.textDim }]}>{sub}</Text> : null}
      </View>
      {right}
      {go ? <Icon name="chevron-right" size={18} color={c.textDim} /> : null}
    </Pressable>
  );
}

/** เปิดจอไม่สำเร็จ: ข้อความ + ลองใหม่ · ไอคอน "ไม่มีเน็ต" เฉพาะตอนต่อเซิร์ฟเวอร์ไม่ได้จริง */
export function KbLoadError({ fail, testID, onRetry }: { fail: KbLoadFail; testID: string; onRetry: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View testID={testID} style={styles.err}>
      <Icon name={fail.offline ? "wifi-off" : "alert-circle"} size={30} color={c.textDim} />
      <Text style={[styles.errT, { color: c.text }]}>{fail.text}</Text>
      <Pressable testID={`${testID}-retry`} onPress={onRetry} accessibilityRole="button" style={[styles.retry, { backgroundColor: c.accent }]}>
        <Text style={[styles.retryT, { color: c.onAccent }]}>{t("retry")}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  subHead: { flexDirection: "row", alignItems: "center", gap: 2, marginLeft: -12, paddingBottom: 6 },
  subT: { flex: 1, fontSize: 19, lineHeight: 27, fontWeight: "700" },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optMid: { flex: 1, minWidth: 0 },
  optT: { fontSize: 16, lineHeight: 23 },
  optS: { fontSize: 14, lineHeight: 20 },
  ib: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  lines: { width: 22, height: 22, alignItems: "center", justifyContent: "center", gap: 3.5 },
  line: { height: 2, borderRadius: 1 },
  cta: { height: CTA_H, borderRadius: CTA_H / 2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  fab: { position: "absolute", right: 20, bottom: CTA_BOTTOM, width: FAB, height: FAB, borderRadius: FAB / 2, alignItems: "center", justifyContent: "center" },
  fabWide: { right: 24 },
  ctaT: { fontSize: 16, lineHeight: 23, fontWeight: "400" },
  pillScroll: { flexGrow: 0, marginTop: 10 },
  pillIn: { paddingHorizontal: 20, gap: 8, paddingVertical: 2 },
  pillWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 20, marginTop: 10 },
  pill: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 22, paddingHorizontal: 18 },
  pillT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  seg: { flexDirection: "row", marginTop: 14, marginHorizontal: 20, borderRadius: 16, padding: 4 },
  segIn: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 12, minHeight: 39, paddingHorizontal: 4 },
  segT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  find: { flexDirection: "row", alignItems: "center", gap: 10, height: 48, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 14 },
  findIn: { flex: 1, height: 45, fontSize: 17, padding: 0 },
  findOn: { fontWeight: "600" },
  sheetRoot: { justifyContent: "flex-end" },
  sheet: { maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20 },
  sheetWide: { width: "100%", maxWidth: 560, alignSelf: "center" },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 12 },
  err: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 20, paddingBottom: 120 },
  errT: { fontSize: 17, lineHeight: 25, fontWeight: "600", textAlign: "center" },
  retry: { height: 48, borderRadius: 24, paddingHorizontal: 28, justifyContent: "center" },
  retryT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
