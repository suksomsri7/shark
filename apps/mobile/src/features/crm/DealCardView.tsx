// การ์ดดีล (crm.css .kc .dh .amt) — โทรศัพท์: ชื่อ | มูลค่า · บริษัท · ผู้ติดต่อ · ชิป + ผู้ดูแล — แท็บเล็ต: ชื่อ · ใคร · ชิป + มูลค่า
//   เงาไม่ใส่บน Android (แพงตอนเลื่อนรายการยาว) ใช้เส้นขอบจางแทน — แบบเดียวกับบอร์ดงาน
import { memo } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { shadow, useTheme } from "@/src/theme/index";
import { dealChip, money } from "./format";
import { initialOf, type DealCard } from "./model";

export const CARD_RADIUS = 18;
const SOFT_SHADOW = Platform.OS !== "android";

export function Avatar({ name }: { name: string }) {
  const { c } = useTheme();
  return (
    <View style={[styles.av, { backgroundColor: c.chip.bg }]}>
      <Text style={[styles.avT, { color: c.text }]}>{initialOf(name)}</Text>
    </View>
  );
}

type Props = { card: DealCard; now: number; wide: boolean; lifted?: boolean; /** เปิดอยู่ในแผงขวาของแท็บเล็ต */ selected?: boolean };

export const DealCardView = memo(function DealCardView({ card, now, wide, lifted = false, selected = false }: Props) {
  const { c } = useTheme();
  const lang = useLang();
  const chip = dealChip(card, now, lang, wide);
  const amount = (
    <Text style={[styles.amt, wide && styles.amtWide, { color: c.text }]} numberOfLines={1}>
      {money(card.valueSatang)}
    </Text>
  );
  const chipView = chip ? (
    <View style={[styles.chip, chip.tone === "red" ? { backgroundColor: c.status.failHalo } : chip.tone === "line" ? { borderWidth: 1, borderColor: c.divider } : { backgroundColor: c.chip.bg }]}>
      <Text style={[styles.chipT, { color: chip.tone === "red" ? c.status.fail : chip.tone === "line" ? c.textDim : c.text }]} numberOfLines={1}>
        {chip.text}
      </Text>
    </View>
  ) : null;
  return (
    <View style={[styles.card, { backgroundColor: wide ? c.surface : c.box, borderColor: c.glass.border }, selected ? { backgroundColor: c.chip.bg } : null, lifted ? shadow(c.topPanel.lift) : selected ? null : SOFT_SHADOW && wide ? shadow(c.topPanel.btnShadow) : null]}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: c.text }]} numberOfLines={2}>
          {card.title}
        </Text>
        {wide ? null : amount}
      </View>
      {card.who ? (
        <Text style={[styles.who, { color: c.textDim }]} numberOfLines={1}>
          {card.who}
        </Text>
      ) : null}
      <View style={[styles.meta, wide && styles.metaWide]}>
        {chipView}
        <View style={styles.sp} />
        {wide ? amount : card.owner ? <Avatar name={card.owner} /> : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { borderRadius: CARD_RADIUS, borderWidth: SOFT_SHADOW ? 0 : StyleSheet.hairlineWidth, paddingVertical: 14, paddingHorizontal: 16 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  // paddingTop + marginTop ติดลบ = ขนาดเท่าเดิม แต่วรรณยุกต์ชั้นบน ("น้ำ" "นิ่ง") ไม่ถูกขอบกล่องข้อความตัด
  title: { flex: 1, fontSize: 16, lineHeight: 22, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  amt: { fontSize: 17, lineHeight: 24, fontWeight: "700", textAlign: "right", fontVariant: ["tabular-nums"] },
  amtWide: { fontSize: 16, lineHeight: 22 },
  who: { fontSize: 14, lineHeight: 20, paddingTop: 6, marginTop: -4 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 10, minHeight: 30 },
  metaWide: { marginTop: 8, minHeight: 26 },
  sp: { flex: 1 },
  chip: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4, flexShrink: 1 },
  chipT: { fontSize: 13, lineHeight: 18, fontWeight: "600", paddingTop: 3, marginTop: -3 },
  av: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  avT: { fontSize: 13, lineHeight: 18, fontWeight: "700" },
});
