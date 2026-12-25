// เมนู ⋯ ของหน้าแรกและของบอร์ด (แบบ SysMenu.png · BoardMenu.png) — ตอนนี้มีแถวเดียว: ทางถอย "เปิดแบบเว็บ" (ของกลาง useOpenAsWeb)
//   TODO(K7): แถวอื่นของแบบ ใส่เมื่อจอปลายทางมีแล้ว
import { Pressable, StyleSheet } from "react-native";
import { Icon } from "@/src/components/airy";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useKbT } from "./strings";
import { KbSheet, PlainIconBtn } from "./ui";

type Screen = "home" | "board";

export function MoreBtn({ screen, onPress }: { screen: Screen; onPress: () => void }) {
  const t = useKbT();
  return <PlainIconBtn testID={`kanban.${screen}.menu`} icon="more-horizontal" label={t(screen === "home" ? "sysMenu" : "menu")} onPress={onPress} />;
}

/** วางนอก AiryScreen (ดู KbSheet) · `systemId` null = หน้าหลักของร้าน */
export function WebMenuSheet({ screen, open, title, systemId, onClose }: { screen: Screen; open: boolean; title: string; systemId: string | null; onClose: () => void }) {
  const { c } = useTheme();
  const web = useOpenAsWeb(systemId);
  return (
    <KbSheet visible={open} onClose={onClose} testID={`kanban.${screen}.menu-sheet`}>
      <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]} numberOfLines={2}>
        {title}
      </Text>
      {/* ไม่เรียก op — เปิดหน้าเดียวกันของระบบใน WebView */}
      <Pressable
        testID={web.testID}
        accessibilityRole="button"
        onPress={() => {
          onClose();
          web.open();
        }}
        style={styles.opt}
      >
        <Text style={[styles.optT, { color: c.text }]}>{web.label}</Text>
        <Icon name="chevron-right" size={18} color={c.textDim} />
      </Pressable>
    </KbSheet>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  opt: { minHeight: 54, flexDirection: "row", alignItems: "center", gap: 12 },
  optT: { flex: 1, fontSize: 16, lineHeight: 23 },
});
