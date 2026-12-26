// ชิ้นส่วนที่ของกลาง (components/airy) ให้ผลไม่ตรงแบบที่อนุมัติ — คัดจาก features/kanban/ui.tsx · ย้ายไปใช้ของกลางเมื่อฐานออก (B6)
//   ขนาดทุกค่าอ่านจาก ledger/native-plan/crm/mockups/kb.css + crm.css · สีจาก useTheme เท่านั้น
import { useCallback, useEffect, type ReactNode } from "react";
import { BackHandler, Pressable, StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/src/components/airy";
import { useLekaaSuppress } from "@/src/components/lekaa/core";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import type { LoadFail } from "./api";
import { sheetShown } from "./sheetSend";
import { useCrmT } from "./strings";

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

/** ปุ่มไอคอนเปล่า ไม่มีพื้น เป้าแตะ 44 (.ib) · ไม่ส่ง onPress = ยังไม่เปิดใช้ */
export function PlainIconBtn({ icon, label, testID, onPress }: { icon: IconName; label: string; testID: string; onPress?: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !onPress }} accessibilityHint={onPress ? undefined : t("soon")} style={styles.ib}>
      <Icon name={icon} size={icon === "chevron-left" ? 25 : 22} color={onPress ? c.icon : c.btnOff.fg} />
    </Pressable>
  );
}

/** ปุ่มหลัก (.cta) — ไอคอน 22 ห่างคำ 8 · น้ำหนัก/ขนาดตัวอักษรตามภาพที่อนุมัติ */
export function CtaButton({ label, testID, icon, flat = false, quiet = false, danger = false, disabled = false, onPress }: { label: string; testID: string; icon?: IconName; /** ในแผ่น = ไม่มีเงา */ flat?: boolean; /** ปุ่มรองคู่กับปุ่มหลัก (ยกเลิก) */ quiet?: boolean; /** ลบ/ย้อนไม่ได้ = แดงของธีม */ danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const fg = disabled ? c.btnOff.fg : quiet ? c.text : danger ? c.danger.fg : c.onAccent;
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled }} style={[styles.cta, { backgroundColor: disabled ? c.btnOff.bg : quiet ? c.chip.bg : danger ? c.danger.bg : c.accent }, flat || quiet || disabled ? null : shadow(c.accentShadow)]}>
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
export function CrmTabs<K extends string>({ tabs, value, testID, inline = false, onChange }: { tabs: { key: K; label: string; /** ยังไม่เปิดใช้ (จาง) */ off?: boolean }[]; value: K; testID: string; /** ในหัวจอแท็บเล็ต = ไม่มีระยะรอบ */ inline?: boolean; onChange: (key: K) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  return (
    <View accessibilityRole="tablist" style={[styles.seg, inline && styles.segInline, { backgroundColor: c.seg.track }]}>
      {tabs.map((x) => {
        const on = x.key === value;
        return (
          <Pressable key={x.key} testID={`${testID}.${x.key}`} onPress={() => onChange(x.key)} hitSlop={{ top: 4, bottom: 4 }} accessibilityRole="tab" accessibilityState={{ selected: on, disabled: !!x.off }} accessibilityHint={x.off ? t("soon") : undefined} disabled={x.off} style={[styles.segIn, on && [{ backgroundColor: c.seg.on }, shadow(c.seg.onShadow)]]}>
            <Text style={[styles.segT, { color: on ? c.seg.onFg : x.off ? c.btnOff.fg : c.seg.fg }]} numberOfLines={1}>
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** แผ่นล่างชิดขอบจอ มนเฉพาะมุมบน 28 (.dim .sheet) — 🔴 ต้องวางนอก AiryScreen ม่านจึงคลุมเต็มจอรวมแถบบนสุดและรางซ้าย
 *  แท็บเล็ต: กว้างไม่เกิน 560 กลางจอ (ไม่มีแบบ · แถวยาวเต็มจออ่านยาก) */
export function CrmSheet({ visible, onClose, onBack = onClose, testID, children }: { visible: boolean; onClose: () => void; /** ปุ่มย้อนของ Android (แผ่นหลายขั้น = ถอยหนึ่งขั้น) */ onBack?: () => void; testID: string; children?: ReactNode }) {
  const { c } = useTheme();
  const t = useCrmT();
  const wide = useWideScreen();
  const pad = useSheetPad();
  useLekaaSuppress(visible);
  useEffect(() => (visible ? sheetShown() : undefined), [visible]); // แถบข้อความใต้ม่านรอแผ่นปิด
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

/** เปิดจอไม่สำเร็จ: ข้อความ + ลองใหม่ · ไอคอน "ไม่มีเน็ต" เฉพาะตอนต่อเซิร์ฟเวอร์ไม่ได้จริง
 *  ส่ง `onBack` (จอรายตัว) = ใบที่ไม่พบ/ไม่มีสิทธิ์ดู มีแค่ปุ่มกลับ (ลองใหม่ก็ได้ผลเดิม) */
export function LoadErrorView({ fail, testID, onRetry, onBack }: { fail: LoadFail; testID: string; onRetry: () => void; onBack?: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const gone = (!!fail.missing || !!fail.denied) && !!onBack;
  return (
    <View testID={testID} style={styles.err}>
      <Icon name={fail.offline ? "wifi-off" : fail.denied ? "lock" : "alert-circle"} size={30} color={c.textDim} />
      <Text style={[styles.errT, { color: c.text }]}>{gone && fail.missing ? t("notFoundHere") : fail.text}</Text>
      <Pressable testID={`${testID}-${gone ? "back" : "retry"}`} onPress={gone ? onBack : onRetry} accessibilityRole="button" style={[styles.retry, { backgroundColor: c.accent }]}>
        <Text style={[styles.retryT, { color: c.onAccent }]}>{t(gone ? "back" : "retry")}</Text>
      </Pressable>
    </View>
  );
}

/** จอว่าง (แบบ Empty.png): หัวข้อ · หนึ่งบรรทัดบอกขั้นถัดไป · ปุ่มเริ่ม (ถ้ามี) */
export function EmptyView({ title, sub, testID, children }: { title: string; sub: string; testID: string; children?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={styles.empty}>
      <Text style={[styles.emptyT, { color: c.text }]}>{title}</Text>
      <Text style={[styles.emptyS, { color: c.textDim }]}>{sub}</Text>
      {children ? <View style={styles.emptyB}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 20, paddingBottom: 120 },
  emptyT: { fontSize: 22, lineHeight: 30, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  emptyB: { minWidth: 128, marginTop: 14 },
  ib: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  cta: { height: CTA_H, borderRadius: CTA_H / 2, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  fab: { position: "absolute", right: 20, bottom: CTA_BOTTOM, width: FAB, height: FAB, borderRadius: FAB / 2, alignItems: "center", justifyContent: "center" },
  fabWide: { right: 24 },
  ctaT: { fontSize: 16, lineHeight: 23, fontWeight: "400" },
  seg: { flexDirection: "row", marginTop: 14, marginHorizontal: 20, borderRadius: 16, padding: 4 },
  segInline: { marginTop: 0, marginHorizontal: 0, maxWidth: 360, width: "100%" },
  segIn: { flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 12, minHeight: 39, paddingHorizontal: 4 },
  segT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  sheetRoot: { justifyContent: "flex-end" },
  sheet: { maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20 },
  sheetWide: { width: "100%", maxWidth: 560, alignSelf: "center" },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 12 },
  err: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, paddingHorizontal: 20, paddingBottom: 120 },
  errT: { fontSize: 17, lineHeight: 25, fontWeight: "600", textAlign: "center" },
  retry: { height: 48, borderRadius: 24, paddingHorizontal: 28, justifyContent: "center" },
  retryT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
