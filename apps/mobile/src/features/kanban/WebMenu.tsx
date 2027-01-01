// เมนู ⋯ ของหน้าแรก (แบบ SysMenu.png) และของบอร์ดที่เปิดไม่สำเร็จ — `rows` + ทางถอย "เปิดแบบเว็บ" (ของกลาง useOpenAsWeb)
//   TODO(K7): ตั้งค่าระบบ ใส่เมื่อจอปลายทางมีแล้ว (รายงาน · กฎอัตโนมัติ มาจาก K7b · ปฏิทินงานรวม K7d)
import { Pressable, StyleSheet } from "react-native";
import { Icon } from "@/src/components/airy";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { useKbT } from "./strings";
import { KbSheet, Opt, PlainIconBtn } from "./ui";

type Screen = "home" | "board" | "reports";
/** หน้าเว็บที่แอปไม่ทำจอเอง (มติ 30 ธ.ค.) — พาธของ src/app/app/sys/[id]/kanban/** ใช้ได้โดยไม่ต้องมี ?… */
export const WEB_PAGE = { /** แท็บรายงาน + ปุ่ม "ส่งออก CSV" */ reports: "/kanban/reports", /** หน้ารวมบอร์ด + แถว "เริ่มจากเทมเพลต" */ templates: "/kanban/boards" } as const;

export function MoreBtn({ screen, onPress }: { screen: Screen; onPress: () => void }) {
  const t = useKbT();
  return <PlainIconBtn testID={`kanban.${screen}.menu`} icon="more-horizontal" label={t(screen === "home" ? "sysMenu" : screen === "reports" ? "reportsMenu" : "menu")} onPress={onPress} />;
}

/** วางนอก AiryScreen (ดู KbSheet) · `systemId` null = หน้าหลักของร้าน */
export function WebMenuSheet({ screen, open, title, systemId, rows = [], onClose }: { rows?: { id: string; title: string; sub?: string; press: () => void }[]; screen: Screen; open: boolean; title: string; systemId: string | null; onClose: () => void }) {
  const { c } = useTheme();
  const web = useOpenAsWeb(systemId);
  return (
    <KbSheet visible={open} onClose={onClose} testID={`kanban.${screen}.menu-sheet`}>
      <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]} numberOfLines={2}>
        {title}
      </Text>
      {rows.map((x, i) => (
        <Opt key={x.id} testID={`kanban.${screen}.menu.${x.id}`} first={i === 0} title={x.title} sub={x.sub} go onPress={() => (onClose(), x.press())} />
      ))}
      {/* ไม่เรียก op — เปิดหน้าเดียวกันของระบบใน WebView */}
      <Pressable
        testID={web.testID}
        accessibilityRole="button"
        onPress={() => {
          onClose();
          web.open();
        }}
        style={[styles.opt, rows.length > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}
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
