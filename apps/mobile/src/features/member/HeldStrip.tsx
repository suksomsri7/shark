// แถบบนหน้าแรกสมาชิก: มีจอที่ห้ามถอด (PIN ครั้งเดียว · แผ่น/งานค้าง) ของร้านและผู้ใช้นี้ค้างอยู่ใต้กอง — แตะ = กลับไปจอเดิมจอนั้น ไม่เปิดจอใหม่ ไม่ยิงคำขอ
//   เปิด AI ของเรา = ไม่มีแถบ (จอแบบเดิมมีปุ่มกลับ)
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useAuth } from "@/src/lib/auth-context";
import { useOwnAi } from "@/src/lib/own-ai";
import { useHeldUnder } from "@/src/lib/use-hold-route";
import { useTheme } from "@/src/theme/index";
import { useMbT } from "./strings";

export function HeldStrip() {
  const { c } = useTheme();
  const t = useMbT();
  const { user, activeTenantId } = useAuth();
  const own = useOwnAi();
  const held = useHeldUnder(`${user?.id ?? ""}|${activeTenantId ?? ""}`);
  if (!held || own) return null;
  const title = t(held.pin ? "heldPin" : "heldWork");
  return (
    <Pressable testID="member.home.held" accessibilityRole="button" accessibilityLabel={`${title} · ${t("heldGo")}`} onPress={held.go} style={[styles.box, { backgroundColor: c.warn.bg }]}>
      <Icon name="alert-circle" size={20} color={c.warn.fg} />
      <View style={styles.mid}>
        <Text style={[styles.t, { color: c.warn.fg }]}>{title}</Text>
        <Text style={[styles.s, { color: c.warn.fg }]}>{t("heldGo")}</Text>
      </View>
      <Icon name="chevron-right" size={20} color={c.warn.fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, marginHorizontal: 20, marginBottom: 10, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 18 },
  mid: { flex: 1 },
  t: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  s: { fontSize: 14, lineHeight: 20 },
});
