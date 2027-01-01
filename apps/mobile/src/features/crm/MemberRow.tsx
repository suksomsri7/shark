// แถวสมาชิกบนจอลูกค้า — แถวแรกในการ์ดเดียวกับเบอร์/อีเมล/ผู้ดูแล (แบบ c13-contact-member-alt.png) · ข้อมูลมากับ op contacts.get
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { useTheme } from "@/src/theme/index";
import { cardStyles } from "./cards";
import { memberText, tierDot } from "./format";
import { useCrmT } from "./strings";
import { memberHref, type MemberLink } from "./wire";

export function MemberRow({ member, onOpen }: { member: MemberLink; onOpen: (m: MemberLink) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const { head, sub, held } = memberText(member, useLang());
  const gone = !memberHref(member);
  const dot = gone ? null : tierDot(c, member.tierColor);
  const label = [t("member"), [head, held].filter(Boolean).join(" · "), sub].filter(Boolean).join(" ");
  const body = (
    <>
      <Text style={[styles.lbl, { color: gone ? c.btnOff.fg : c.textDim }]}>{t("member")}</Text>
      <View style={cardStyles.mid}>
        <View style={styles.head}>
          {dot ? <View testID="crm.contact.member.dot" style={[styles.dot, { backgroundColor: dot }]} /> : null}
          <Text testID="crm.contact.member.tier" style={[gone ? styles.val : cardStyles.t, styles.shrink, { color: gone ? c.btnOff.fg : c.text }]} numberOfLines={1}>
            {head}
          </Text>
          {held ? (
            <Text testID="crm.contact.member.held" style={[cardStyles.s, styles.stay, { color: c.textDim }]} numberOfLines={1}>
              {`· ${held}`}
            </Text>
          ) : null}
        </View>
        {sub ? (
          <Text testID="crm.contact.member.sub" style={[cardStyles.s, { color: gone ? c.btnOff.fg : c.textDim }]} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {gone ? null : <Icon name="chevron-right" size={18} color={c.textDim} />}
    </>
  );
  return gone ? (
    <View testID="crm.contact.member" accessible accessibilityLabel={label} style={[cardStyles.row, styles.row]}>
      {body}
    </View>
  ) : (
    <Pressable testID="crm.contact.member" onPress={() => onOpen(member)} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={t("memberOpen")} style={[cardStyles.row, styles.row]}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 64, paddingVertical: 9 },
  lbl: { width: 108, fontSize: 15, lineHeight: 21 },
  val: { fontSize: 15, lineHeight: 21 },
  head: { flexDirection: "row", alignItems: "center", gap: 7 },
  stay: { flexShrink: 0 },
  shrink: { flexShrink: 1 },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
