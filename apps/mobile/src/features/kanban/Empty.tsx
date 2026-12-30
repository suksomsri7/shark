// จอว่าง (Empty.png) · จอเตี้ย = สูงตามเนื้อแล้วเลื่อน ไม่หดจนไอคอนไปทับแท็บ — แยกไฟล์เพื่อให้จอการ์ดใช้ได้โดยไม่ดึง HomeBody (ซึ่งดึง CardBody)
import { StyleSheet, View } from "react-native";
import { Icon, type IconName } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";

export function Empty({ testID, icon = "check", title, sub }: { testID: string; icon?: IconName; title: string; sub?: string }) {
  const { c } = useTheme();
  return (
    <View testID={testID} style={styles.empty}>
      <View style={[styles.emptyI, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
        <Icon name={icon} size={30} />
      </View>
      <Text style={[styles.emptyT, { color: c.text }]}>{title}</Text>
      {sub ? <Text style={[styles.emptyS, { color: c.textDim }]}>{sub}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { flexGrow: 1, flexShrink: 0, alignItems: "center", justifyContent: "center", paddingBottom: 86 },
  emptyI: { width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center" },
  emptyT: { fontSize: 22, lineHeight: 28.6, fontWeight: "700", textAlign: "center", paddingTop: 18 },
  emptyS: { fontSize: 16, lineHeight: 22.4, textAlign: "center", paddingTop: 6 },
});
