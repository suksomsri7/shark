// บอร์ดอยู่ในคลัง (K7e): แถบของการกู้ (ซ้อนเหนือแถบของจอ) · ข้อความแทนเนื้อจอ — จอบอร์ด รายการ ตั้งค่า ปฏิทิน ไทม์ไลน์ และจอการ์ดใช้ตัวเดียวกัน
import { useState, type ReactNode } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { Empty } from "./Empty";
import { boardsTab } from "./homeTab";
import type { ShelfRef } from "./shelfStore";
import { UndoBar } from "./sheets";
import { useKbT } from "./strings";
import { CTA_H, CtaButton } from "./ui";
import type { ShelfCtl } from "./useShelf";

/** ระยะล่างของแถบบนจอนี้: พ้นปุ่มสองปุ่มล่างจอ */
export const SHELVED_BAR = CTA_BOTTOM + 2 * (CTA_H + 10);

/** ผลล้มอยู่เหนือผลสำเร็จ · `children` = แถบของจอเอง (`stacked`) อยู่ล่างสุด */
export function ShelfBars({ ctl, bottom, onOpen, children }: { ctl: ShelfCtl; bottom: number; /** ปุ่ม "เปิดบอร์ด" */ onOpen: (b: ShelfRef) => void; children?: ReactNode }) {
  const act = () => {
    const b = ctl.act(); // op: boards.restore (ย้อนการเก็บ) หรือเปิดบอร์ด
    if (b) onOpen(b);
  };
  return (
    <View pointerEvents="box-none" style={[styles.bars, { bottom }]}>
      <UndoBar stacked screen="shelf" bar={ctl.fail} canUndo onUndo={ctl.retryFail} onClose={ctl.closeFail} wide={false} bottom={0} />
      <UndoBar stacked screen="shelf" bar={ctl.bar} canUndo onUndo={act} onClose={ctl.closeBar} wide={false} bottom={0} />
      {children}
    </View>
  );
}

/** จอของบอร์ดที่อยู่ในคลัง (คนอื่นเก็บขณะเราเปิดอยู่ · ลิงก์เก่า · การ์ดของบอร์ดนั้นจาก "งานของฉัน")
 *  `restore` = คนนี้กู้ได้ · null = เซิร์ฟเวอร์รุ่นก่อนไม่บอก: กู้ในแอปไม่ได้ เหลือทางถอยไปหน้าเว็บ (🔴 หน้าเว็บวันนี้ไม่มีปุ่มกู้บอร์ด — ห้ามเขียนว่ากู้ที่นั่นได้)
 *  `onRefresh` = อ่านของจริงใหม่ (รอคนอื่นกู้อยู่ ไม่ต้องออกแล้วเข้าใหม่) */
export function ShelvedNote({ board, restore, ctl, onRefresh }: { board: ShelfRef; restore: boolean | null; ctl: ShelfCtl; onRefresh: () => Promise<void> }) {
  const { c } = useTheme();
  const t = useKbT();
  const router = useRouter();
  const web = useOpenAsWeb(board.systemId || null);
  const [pulling, setPulling] = useState(false);
  const busy = ctl.data.busy.includes(board.id);
  const pull = async () => {
    setPulling(true);
    await onRefresh();
    setPulling(false);
  };
  return (
    <View testID="kanban.shelved" style={styles.note}>
      <ScrollView testID="kanban.shelved.scroll" contentContainerStyle={styles.grow} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} tintColor={c.textMuted} />}>
        <Empty testID="kanban.shelved.text" icon="archive" title={t("shelfHere")} sub={t(restore === null ? "shelfHereOld" : restore ? "shelfHereCan" : "shelfHereNo")} />
      </ScrollView>
      <View style={styles.btns}>
        {/* op: boards.restore */}
        {restore ? <CtaButton testID="kanban.shelved.restore" label={t(busy ? "shelfRestoringBtn" : "shelfRestore")} disabled={busy} onPress={() => ctl.restore(board)} /> : null}
        <CtaButton quiet={!!restore} testID="kanban.shelved.boards" label={t("shelfGo")} onPress={() => router.dismissTo(boardsTab(board.systemId))} />
        {/* ไม่เรียก op — ทางถอยแบบเดียวกับเมนู ⋯ */}
        {restore === null ? <CtaButton quiet testID="kanban.shelved.open-web" label={web.label} onPress={web.open} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { position: "absolute", left: 20, right: 20, gap: 8 },
  note: { flex: 1, paddingHorizontal: 20 },
  grow: { flexGrow: 1 },
  btns: { gap: 10, paddingBottom: CTA_BOTTOM, width: "100%", maxWidth: 520, alignSelf: "center" }, // แท็บเล็ต: ปุ่มไม่ยืดเต็มจอ
});
