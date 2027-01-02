// ชิ้นส่วนหน้ารายตัว (ลูกค้า · บริษัท) ที่ซ้ำกับ DealBody — รายการมุมมน · แถวข้อมูล · แถวที่ยังไม่เปิดใช้ · หัวหมวด · ปุ่มโทรกลม
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { alarm } from "./format";
import { useCrmT } from "./strings";
import type { Person } from "./wire";

export function List({ children, style }: { children: ReactNode; style?: object }) {
  const { c } = useTheme();
  return <View style={[styles.list, { backgroundColor: c.box }, style]}>{children}</View>;
}

/** แถวข้อมูล (.row .lbl) · `onPress` = มีลูกศร */
export function Field({ label, value, empty, first = false, testID, dim = false, onPress }: { label: string; value: string | null; empty: string; first?: boolean; testID: string; dim?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <>
      <Text style={[styles.lbl, { color: c.textDim }]}>{label}</Text>
      <Text style={[value && !dim ? styles.t : styles.val, styles.fill, { color: value && !dim ? c.text : c.textDim }]} numberOfLines={1}>
        {value ?? empty}
      </Text>
      {onPress ? <Icon name="chevron-right" size={18} color={c.textDim} /> : null}
    </>
  );
  const edge = !first && { borderTopWidth: 1, borderTopColor: c.divider };
  return onPress ? (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${value ?? empty}`} style={[styles.row, edge]}>
      {body}
    </Pressable>
  ) : (
    <View testID={testID} accessible accessibilityLabel={`${label} ${value ?? empty}`} style={[styles.row, edge]}>
      {body}
    </View>
  );
}

/** แถวที่ยังไม่เปิดใช้ — เห็นว่ามี จางและกดไม่ได้ */
export function SoonRow({ label, value, first = false, testID }: { label: string; value: string; first?: boolean; testID: string }) {
  const { c } = useTheme();
  const t = useCrmT();
  return (
    <Pressable testID={testID} disabled accessibilityRole="button" accessibilityState={{ disabled: true }} accessibilityLabel={`${label} ${value}`} accessibilityHint={t("soon")} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Text style={[styles.t, styles.fill, { color: c.btnOff.fg }]}>{label}</Text>
      <Text style={[styles.val, { color: c.btnOff.fg }]}>{value}</Text>
      <Icon name="chevron-right" size={18} color={c.btnOff.fg} />
    </Pressable>
  );
}

export function Section({ title, n }: { title: string; n?: number | string }) {
  const { c } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.sec, { color: c.textDim }]}>
      {n ? `${title}  ${n}` : title}
    </Text>
  );
}

export function CallBtn({ onPress, label, testID, disabled = false }: { onPress: () => void; label: string; testID: string; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} style={[styles.call, { backgroundColor: c.chip.bg }]}>
      <Icon name="phone" size={20} color={disabled ? c.btnOff.fg : undefined} />
    </Pressable>
  );
}

export function Chip({ text, tone = "plain", testID, two = false }: { text: string; /** ป้ายแคบสองบรรทัด (ตัดบรรทัดที่ \n) */ two?: boolean; tone?: "plain" | "red" | /** รอลบ/ลบไม่สำเร็จ */ "alarm" | /** ขอบอย่างเดียว */ "line"; testID?: string }) {
  const { c } = useTheme();
  const a = alarm(c);
  const look = { plain: { backgroundColor: c.chip.bg }, red: { backgroundColor: c.status.failHalo }, alarm: { backgroundColor: a.bg, borderWidth: 1, borderColor: a.line }, line: { borderWidth: 1.5, borderColor: c.textDim } }[tone];
  return (
    <View testID={testID} style={[styles.chip, two && styles.chip2, look]}>
      <Text style={[styles.chipT, two && styles.chipT2, { color: { plain: c.text, red: c.status.fail, alarm: a.ink, line: c.textDim }[tone] }]} numberOfLines={two ? 2 : 1}>
        {text}
      </Text>
    </View>
  );
}

/** ป้ายท้ายแถวลูกค้าในรายการ: "รอลบ" มาแทนป้ายเดิม · นอกนั้น เก็บเข้าคลัง/สถานะ ตามเดิม
 *  จอโทรศัพท์: "Erase pending" ซ้อนสองบรรทัดให้ชื่อได้ที่ (ไทยคำเดียวจึงเท่าเดิม) · คำอ่านอยู่ที่แถว (customers.tsx) */
export function PersonChip({ p }: { p: Pick<Person, "id" | "archived" | "lead" | "awaitingErase"> }) {
  const t = useCrmT();
  const phone = useWindowDimensions().width < 600;
  const wait = t("eraseBadge"), two = phone && wait.includes(" ");
  if (p.awaitingErase) return <Chip testID={`crm.customers.erasing.${p.id}`} text={two ? wait.replace(" ", "\n") : wait} two={two} tone="alarm" />;
  return p.archived ? <Chip text={t("archivedChip")} tone="red" /> : <Chip text={t(`leadS_${p.lead}`)} />;
}

export const cardStyles = StyleSheet.create({
  fill: { flex: 1 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  s: { fontSize: 14, lineHeight: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52, paddingVertical: 6, paddingLeft: 16, paddingRight: 14 },
});
const styles = StyleSheet.create({
  ...cardStyles,
  list: { borderRadius: 20 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  val: { fontSize: 15, lineHeight: 21 },
  sec: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 },
  call: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  chip: { minHeight: 32, borderRadius: 12, paddingHorizontal: 12, justifyContent: "center", alignSelf: "center" },
  chip2: { paddingHorizontal: 8, paddingVertical: 4 },
  chipT: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  chipT2: { lineHeight: 18, textAlign: "center" },
});
