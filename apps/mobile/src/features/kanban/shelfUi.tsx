// ชิ้นส่วนของการเก็บ/กู้ทั้งบอร์ด (K7e): แถบของการกู้ (ซ้อนเหนือแถบของจอ) · ข้อความแทนจอเมื่อบอร์ดอยู่ในคลัง · แผ่นถามก่อนเก็บ
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useRouter } from "expo-router";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { Ask } from "./boardSheets";
import { Empty } from "./HomeBody";
import type { ShelfRef } from "./shelfStore";
import { UndoBar } from "./sheets";
import { useKbT } from "./strings";
import { CtaButton, KbSheet } from "./ui";
import { useArchiveBoard, type ShelfCtl } from "./useShelf";
import type { SetData } from "./settingsStore";
import type { SettingsCtl } from "./useSettings";

export function useOpenBoard(): (b: ShelfRef) => void {
  const router = useRouter();
  return (b) => router.push({ pathname: "/kanban/b/[boardId]", params: { boardId: b.id, sys: b.systemId } });
}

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

/** จอของบอร์ดที่อยู่ในคลัง (คนอื่นเก็บขณะเราเปิดอยู่ · ลิงก์เก่า) · `restore` = คนนี้กู้ได้ · null = เซิร์ฟเวอร์รุ่นก่อนไม่บอก */
export function ShelvedNote({ board, restore, ctl }: { board: ShelfRef; restore: boolean | null; ctl: ShelfCtl }) {
  const t = useKbT();
  const router = useRouter();
  const busy = ctl.data.busy.includes(board.id);
  const go = () => router.dismissTo({ pathname: "/kanban", params: { tab: "boards", ...(board.systemId ? { sys: board.systemId } : {}) } });
  return (
    <View testID="kanban.shelved" style={styles.note}>
      <Empty testID="kanban.shelved.text" icon="archive" title={t("shelfHere")} sub={t(restore === null ? "shelfHereOld" : restore ? "shelfHereCan" : "shelfHereNo")} />
      <View style={styles.btns}>
        {/* op: boards.restore */}
        {restore ? <CtaButton testID="kanban.shelved.restore" label={t(busy ? "shelfRestoringBtn" : "shelfRestore")} disabled={busy} onPress={() => ctl.restore(board)} /> : null}
        <CtaButton quiet={!!restore} testID="kanban.shelved.boards" label={t("shelfGo")} onPress={go} />
      </View>
    </View>
  );
}

/** ถามก่อนเก็บบอร์ด: ปุ่มเด่น = ยังไม่เก็บ · ระหว่างรอผลปิด/ย้อน/ปัดออกจากจอไม่ได้ */
export function ArchiveBoardSheet({ ctl, d, sys, boardId, asking, onClose }: { ctl: SettingsCtl; d: SetData; sys: string; boardId: string; asking: boolean; onClose: () => void }) {
  const t = useKbT();
  const router = useRouter();
  const a = useArchiveBoard({ store: ctl.store, tenantId: ctl.tenantId, board: { id: boardId, name: d.name, systemId: sys, cards: d.cards ?? 0 }, asking, can: d.can.archive, onClose, leave: () => router.dismissTo({ pathname: "/kanban", params: { tab: "boards", sys } }) });
  return (
    <>
      <Stack.Screen options={{ gestureEnabled: !a.busy }} />
      <KbSheet visible={a.visible} onClose={a.close} testID="kanban.settings.archive-sheet">
        {/* op: boards.archive */}
        <Ask danger keep lockBack={a.busy} title={t("shelfAsk", { name: d.name })} note={[d.cards ? t("shelfNote", { n: d.cards }) : t("shelfNote0"), t("shelfWho")].join("\n")} error={a.error} yes={t(a.busy ? "shelfBusy" : "shelfYes")} no={t("shelfNo")} busy={a.busy} onBack={a.close} onYes={() => void a.go()} />
      </KbSheet>
    </>
  );
}

const styles = StyleSheet.create({
  bars: { position: "absolute", left: 20, right: 20, gap: 8 },
  note: { flex: 1, paddingHorizontal: 20 },
  btns: { gap: 10, paddingBottom: CTA_BOTTOM, width: "100%", maxWidth: 520, alignSelf: "center" }, // แท็บเล็ต: ปุ่มไม่ยืดเต็มจอ
});
