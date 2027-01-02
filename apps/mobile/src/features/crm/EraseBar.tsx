// จอลูกค้าช่วงลบข้อมูลส่วนบุคคล: แถบแดงระหว่างรอ (d-erase-waiting.png) · จอหลังลบแล้ว (d-erase-erased.png) — คำและกติกาอยู่ใน erase.ts
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { Chip, List, cardStyles } from "./cards";
import { bannerOf, erasedTitle, type Erasure } from "./erase";
import { alarm } from "./format";
import { useCrmT } from "./strings";

export function EraseBar({ e, again, onCancel }: { e: Erasure; /** คำขอเดิมไม่ลบสมาชิก แต่คนนี้ขอใหม่แล้วจะลบด้วยได้ */ again: boolean; onCancel: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const a = alarm(c);
  const b = bannerOf(e, Date.now(), useLang(), again);
  return (
    <View testID="crm.contact.erase" style={[styles.bar, { backgroundColor: a.bg, borderColor: a.line }]}>
      <View style={styles.line}>
        <Icon name="alert-circle" size={22} color={a.ink} />
        <View style={cardStyles.mid}>
          <Text testID="crm.contact.erase.title" accessibilityRole="header" style={[styles.head, { color: a.ink }]}>{b.title}</Text>
          <Text testID="crm.contact.erase.sub" style={[styles.body, { color: a.ink }]}>{b.sub}</Text>
          {b.member ? <Text testID="crm.contact.erase.member" style={[styles.body, styles.member, { color: a.ink }]}>{b.member}</Text> : null}
          {b.reach ? <Text testID="crm.contact.erase.reach" style={[styles.body, styles.member, { color: a.ink }]}>{b.reach}</Text> : null}
        </View>
      </View>
      {/* แสดงเมื่อเซิร์ฟเวอร์บอกว่ายกเลิกได้เท่านั้น ไม่ดูวันที่ (op contacts.privacy.eraseCancel) */}
      {b.cancel ? (
        <Pressable testID="crm.contact.erase.cancel" onPress={onCancel} accessibilityRole="button" style={[styles.btn, { backgroundColor: a.btn, borderColor: a.line }]}>
          <Text style={[styles.btnT, { color: a.ink }]}>{t("eraseCancel")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** ลบข้อมูลแล้ว: ไม่มีชื่อ เมนู หรือปุ่มให้ทำต่อ */
export function ErasedView({ day }: { day: string | null }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  return (
    <ScrollView testID="crm.contact.erased" style={cardStyles.fill} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.who}>
        <View style={[styles.av, { backgroundColor: c.chip.bg }]}>
          <Text style={[styles.avT, { color: c.textDim }]}>–</Text>
        </View>
        <Text testID="crm.contact.name" accessibilityRole="header" style={[styles.name, { color: c.text }]}>{t("erasedName")}</Text>
      </View>
      <View style={styles.chips}>
        <Chip testID="crm.contact.erased.chip" tone="line" text={t("erasedChip")} />
      </View>
      <List style={styles.card}>
        <Text testID="crm.contact.erased.when" style={[cardStyles.t, { color: c.text }]}>{erasedTitle({ day }, Date.now(), lang)}</Text>
        <Text style={[styles.sub, { color: c.textDim }]}>{t("erasedSub")}</Text>
      </List>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { marginTop: 8, borderWidth: 1, borderRadius: 20, paddingVertical: 14, paddingRight: 14, paddingLeft: 16 },
  line: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  head: { fontSize: 16, lineHeight: 23, fontWeight: "700" },
  /** เนื้อหาสำคัญ = 16 (4ก ข้อ 5) */
  body: { fontSize: 16, lineHeight: 23 },
  member: { paddingTop: 4 },
  btn: { minHeight: 46, marginTop: 12, borderRadius: 23, borderWidth: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  btnT: { fontSize: 16, lineHeight: 23, fontWeight: "700" },
  page: { paddingHorizontal: 20, paddingBottom: 40, width: "100%", maxWidth: 720, alignSelf: "center" },
  who: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 4 },
  av: { width: 40, height: 40, borderRadius: 20, marginHorizontal: 1, alignItems: "center", justifyContent: "center" },
  avT: { fontSize: 17, lineHeight: 24, fontWeight: "700" },
  name: { flex: 1, fontSize: 24, lineHeight: 31, fontWeight: "700" },
  chips: { flexDirection: "row", paddingTop: 12 },
  card: { marginTop: 16, padding: 16 },
  sub: { fontSize: 16, lineHeight: 23, paddingTop: 6 },
});
