// การ์ดบนบอร์ด (kb.css .kc): ชื่อ ≤ 2 บรรทัด · ชิปกำหนดส่ง · ป้ายจุดสี ≤ 2 · อักษรย่อผู้รับผิดชอบ
// 🔴 ไม่แสดง description (อาจเป็น HTML) · เงาไม่ใส่บน Android (boxShadow ต่อใบแพงตอนเลื่อนรายการยาว) — ใช้เส้นขอบจางแทน
import { memo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { dotColor, lateColors } from "./colors";
import { dueChip } from "./due";
import { initialOf, type KbCard } from "./model";

export const CARD_RADIUS = 18;
const SOFT_SHADOW = Platform.OS !== "android";

/** มีชิป/ป้าย = มีแถวล่าง · ไม่มี = วงชื่อคนไปอยู่ท้ายบรรทัดชื่อการ์ด (ไม่เหลือแถวว่างโล่ง) */
export const hasMeta = (k: KbCard) => !!(k.dueAt || k.completedAt || k.labels.length);

type Props = {
  card: KbCard;
  now: number;
  labelColors: Record<string, string>;
  /** ชื่อผู้รับผิดชอบ (ยังไม่รู้ = undefined → วงกลมเปล่า) */
  person?: string;
  /** แท็บเล็ต = การ์ดขาวในคอลัมน์เทา · โทรศัพท์ไม่มีคอลัมน์ วางบนแผ่นขาวตรง ๆ = กล่องเทา (c.box) */
  wide: boolean;
  lifted?: boolean;
  /** เปิดอยู่ในแผงขวาของแท็บเล็ต */
  selected?: boolean;
};

export const CardView = memo(function CardView({ card, now, labelColors, person, wide, lifted = false, selected = false }: Props) {
  const { c } = useTheme();
  const lang = useLang();
  const due = dueChip(card.dueAt, card.completedAt, now, lang);
  const late = lateColors(c);
  const meta = hasMeta(card);
  const avatar = card.assigneeUserId ? (
    <View style={[styles.av, { backgroundColor: c.chip.bg }]}>
      <Text style={[styles.avT, { color: c.text }]}>{person ? initialOf(person) : ""}</Text>
    </View>
  ) : null;
  return (
    <View style={[styles.card, { backgroundColor: wide ? c.surface : c.box, borderColor: c.glass.border }, selected ? { backgroundColor: c.chip.bg } : null, lifted ? shadow(c.topPanel.lift) : selected ? null : SOFT_SHADOW && wide ? shadow(c.topPanel.btnShadow) : null]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: card.completedAt ? c.textDim : c.text }, card.completedAt ? styles.strike : null]} numberOfLines={2}>
          {card.title}
        </Text>
        {meta ? null : avatar}
      </View>
      {meta ? (
        <View style={styles.meta}>
          {due ? (
            <View style={[styles.chip, due.tone === "late" ? { backgroundColor: late.bg } : due.tone === "done" ? { borderWidth: 1, borderColor: c.divider } : { backgroundColor: c.chip.bg }]}>
              <Text style={[styles.chipT, { color: due.tone === "late" ? late.fg : due.tone === "done" ? c.textDim : c.text }]} numberOfLines={1}>
                {due.text}
              </Text>
            </View>
          ) : null}
          {card.labels.slice(0, 2).map((name) => (
            <View key={name} style={[styles.chip, styles.label, { borderColor: c.divider }]}>
              <View style={[styles.dot, { backgroundColor: dotColor(c, labelColors[name]) }]} />
              <Text style={[styles.chipT, styles.labelT, { color: c.text }]} numberOfLines={1}>
                {name}
              </Text>
            </View>
          ))}
          <View style={styles.sp} />
          {avatar}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: CARD_RADIUS, borderWidth: SOFT_SHADOW ? 0 : StyleSheet.hairlineWidth, paddingVertical: 14, paddingHorizontal: 16 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  // paddingTop + marginTop ติดลบ = ขนาดเท่าเดิม แต่วรรณยุกต์ชั้นบน ("นี้" "น้ำ") ไม่ถูกขอบกล่องข้อความตัด
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  strike: { textDecorationLine: "line-through", fontWeight: "500" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, minHeight: 30 },
  chip: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  chipT: { fontSize: 13, lineHeight: 18, fontWeight: "600", paddingTop: 3, marginTop: -3 },
  label: { borderWidth: 1, flexShrink: 1, minWidth: 0 },
  labelT: { flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  sp: { flex: 1 },
  av: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avT: { fontSize: 13, lineHeight: 18, fontWeight: "700" },
});
