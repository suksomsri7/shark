// แผ่นเลือก "ของฉัน / ทั้งทีม" และแถบข้อความ/ย้อนกลับ (แถบ: คัดจาก features/kanban/sheets.tsx)
import { useEffect, type ReactNode } from "react";
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { useCrmT } from "./strings";
import { CrmSheet } from "./ui";
import type { Bar } from "./useBar";
import type { Whose } from "./whose";

/** op deals.board (owner = ตัวเอง / ไม่ระบุ) */
export function WhoseSheet({ open, whose, title, options = ["mine", "team"], children, onPick, onClose }: { open: boolean; whose: Whose; /** ไม่ส่ง = "ดูดีลของใคร" */ title?: string; options?: readonly Whose[]; /** ตัวกรองอื่นใต้รายการ */ children?: ReactNode; onPick: (w: Whose) => void; onClose: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  return (
    <CrmSheet visible={open} onClose={onClose} testID="crm.whose.sheet">
      <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
        {title ?? t("whose")}
      </Text>
      {options.map((w, i) => (
        <Pressable key={w} testID={`crm.whose.${w}`} onPress={() => onPick(w)} accessibilityRole="button" accessibilityState={{ selected: whose === w }} style={[styles.opt, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
          <Text style={[styles.optT, whose === w && styles.bold, { color: c.text }]}>{t(w)}</Text>
          {whose === w ? <Icon name="check" /> : null}
        </Pressable>
      ))}
      {children}
    </CrmSheet>
  );
}

export function UndoBar({ bar, screen, onUndo, onClose, wide, bottom }: { bar: Bar | null; screen: string; onUndo: () => void; onClose: () => void; wide: boolean; bottom: number }) {
  const { c } = useTheme();
  const t = useCrmT();
  // accessibilityLiveRegion เป็นของ Android · iOS ต้องสั่งอ่านเอง
  const text = bar?.text;
  const id = bar?.id;
  useEffect(() => {
    if (text && Platform.OS === "ios") AccessibilityInfo.announceForAccessibility(text);
  }, [text, id]);
  if (!bar) return null;
  return (
    <View testID={`crm.${screen}.${bar.bad ? "error" : "toast"}`} accessibilityLiveRegion="polite" style={[styles.bar, wide ? styles.barWide : styles.barPhone, { bottom, backgroundColor: c.accent }, shadow(c.accentShadow)]}>
      {bar.bad ? <Icon name="alert-circle" size={20} color={c.onAccent} /> : null}
      <Text style={[styles.barT, { color: c.onAccent }]} numberOfLines={4}>
        {bar.text}
      </Text>
      {bar.undo ? (
        // op: deals.move (กลับขั้นเดิม) · งานที่ติ๊ก = ยกเลิกก่อนส่ง ไม่เรียก op
        <Pressable testID={`crm.${screen}.undo`} onPress={onUndo} accessibilityRole="button" style={styles.barBtn}>
          <Text style={[styles.barB, { color: c.onAccent }]}>{t("undo")}</Text>
        </Pressable>
      ) : (
        <Pressable testID={`crm.${screen}.toast-close`} onPress={onClose} accessibilityRole="button" accessibilityLabel={t("close")} style={styles.barBtn}>
          <Icon name="x" size={20} color={c.onAccent} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, fontSize: 16, lineHeight: 23 },
  bold: { fontWeight: "700" },
  bar: { position: "absolute", minHeight: 52, borderRadius: 18, paddingLeft: 18, paddingRight: 8, flexDirection: "row", alignItems: "center", gap: 8 },
  barPhone: { left: 20, right: 20 },
  barWide: { left: 20, width: 420 },
  barT: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "500", paddingVertical: 12 },
  barBtn: { minWidth: 44, height: 44, paddingHorizontal: 12, alignItems: "center", justifyContent: "center" },
  barB: { fontSize: 16, fontWeight: "700" },
});
