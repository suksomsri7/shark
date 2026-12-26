// โครงจอเต็มของกฎอัตโนมัติ · รายงาน (K7b) — หัวจอ + แถวป้ายเลือก + เนื้อ + แถบข้อผิดพลาด · แท็บเล็ต: คอลัมน์เดียวกลางจอ (แบบเดียวกับ settingsUi)
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AiryScreen } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { LIST_MAX } from "./panel";
import { UndoBar } from "./sheets";
import { KbTopBar } from "./TopBar";
import { TOAST_BOTTOM } from "./ui";
import type { Bar } from "./useBoard";

export function KbFrame({ screen, title, sys, onBack, header, bar, onCloseBar, fab = null, children }: { screen: "rules" | "reports"; title: string; sys: string; onBack: () => void; header?: ReactNode; bar: Bar | null; onCloseBar: () => void; /** ปุ่ม + มุมล่างขวา (แถบข้อความขยับขึ้นพ้นปุ่ม) */ fab?: ReactNode; children: ReactNode }) {
  const wide = useWideScreen();
  return (
    <AiryScreen testID={`kanban.${screen}`} topBar={wide ? <SecTopBar zone="systems" activePath={`/app/sys/${sys}`} showPlus={false} /> : undefined}>
      <View style={[styles.root, wide && styles.center]}>
        <KbTopBar screen={screen} title={title} wide={wide} onBack={onBack} />
        {header}
        {children}
        <UndoBar screen={screen} bar={bar} canUndo={false} onUndo={() => {}} onClose={onCloseBar} wide={false} bottom={fab ? TOAST_BOTTOM : CTA_BOTTOM} />
      </View>
      {fab}
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { width: "100%", maxWidth: LIST_MAX, alignSelf: "center" },
});
