// โครงจอเต็มของกฎอัตโนมัติ · รายงาน (K7b) — หัวจอ + แถวป้ายเลือก + เนื้อ + แถบข้อผิดพลาด · แท็บเล็ต: คอลัมน์เดียวกลางจอ (แบบเดียวกับ settingsUi)
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { AiryScreen } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { LIST_MAX } from "./panel";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import type { Block } from "./gate";
import { Empty } from "./HomeBody";
import { UndoBar } from "./sheets";
import { useKbT, type KbKey } from "./strings";
import { KbTopBar } from "./TopBar";
import { CtaButton, TOAST_BOTTOM } from "./ui";
import type { Bar } from "./useBoard";

/** ปุ่มของข้อความ "ลองเปิดแบบเว็บแทน" · ไม่เรียก op — ทางเดียวกับ "เปิดแบบเว็บ" ในเมนู ⋯ ของระบบ */
export function OpenWeb({ screen, sys }: { screen: string; sys: string | null }) {
  const web = useOpenAsWeb(sys);
  return (
    <View style={styles.web}>
      <CtaButton testID={`kanban.${screen}.open-web`} label={web.label} onPress={web.open} />
    </View>
  );
}
/** จอที่เซิร์ฟเวอร์ปิดให้คนนี้ (gate.ts) · ไม่มีคำสั่งในรุ่นนี้ = มีทางไปหน้าเว็บ · ไม่มีสิทธิ์ = ไม่มี (เว็บก็ปิดเหมือนกัน) */
export function Blocked({ screen, sys, why, no, missing }: { screen: string; sys: string | null; why: Block; no: KbKey; missing: KbKey }) {
  const t = useKbT();
  return (
    <View style={styles.blocked}>
      <Empty testID={`kanban.${screen}.denied`} icon="lock" title={t(why === "missing" ? missing : no)} />
      {why === "missing" ? <OpenWeb screen={screen} sys={sys} /> : null}
    </View>
  );
}

export function KbFrame({ screen, title, sys, onBack, header, bar, onCloseBar, right, fab = null, children }: { screen: "rules" | "reports"; title: string; sys: string; onBack: () => void; header?: ReactNode; bar: Bar | null; onCloseBar: () => void; /** ปุ่มขวาของหัวจอ */ right?: ReactNode; /** ปุ่ม + มุมล่างขวา (แถบข้อความขยับขึ้นพ้นปุ่ม) */ fab?: ReactNode; children: ReactNode }) {
  const wide = useWideScreen();
  return (
    <AiryScreen testID={`kanban.${screen}`} topBar={wide ? <SecTopBar zone="systems" activePath={`/app/sys/${sys}`} showPlus={false} /> : undefined}>
      <View style={[styles.root, wide && styles.center]}>
        <KbTopBar screen={screen} title={title} wide={wide} onBack={onBack} right={right} />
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
  blocked: { flex: 1, paddingHorizontal: 20 },
  web: { paddingBottom: CTA_BOTTOM },
  center: { width: "100%", maxWidth: LIST_MAX, alignSelf: "center" },
});
