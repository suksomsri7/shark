// ชิ้นส่วนของการเก็บ/กู้ทั้งบอร์ด (K7e): เปิดบอร์ดที่กู้แล้ว · แผ่นถามก่อนเก็บ (แถบและข้อความ "อยู่ในคลัง" อยู่ใน Shelved.tsx)
import { Stack, useRouter } from "expo-router";
import { Ask } from "./boardSheets";
import { boardsTab } from "./homeTab";
import type { ShelfRef } from "./shelfStore";
import { useKbT } from "./strings";
import { KbSheet } from "./ui";
import { useArchiveBoard } from "./useShelf";
import type { SetData } from "./settingsStore";
import type { SettingsCtl } from "./useSettings";

export { ShelfBars, ShelvedNote } from "./Shelved";

export function useOpenBoard(): (b: ShelfRef) => void {
  const router = useRouter();
  return (b) => router.push({ pathname: "/kanban/b/[boardId]", params: { boardId: b.id, sys: b.systemId } });
}

/** ถามก่อนเก็บบอร์ด: ปุ่มเด่น = ยังไม่เก็บ · ระหว่างรอผลปิด/ย้อน/ปัดออกจากจอไม่ได้ */
export function ArchiveBoardSheet({ ctl, d, sys, boardId, asking, onClose }: { ctl: SettingsCtl; d: SetData; sys: string; boardId: string; asking: boolean; onClose: () => void }) {
  const t = useKbT();
  const router = useRouter();
  const a = useArchiveBoard({ store: ctl.store, tenantId: ctl.tenantId, board: { id: boardId, name: d.name, systemId: sys, cards: d.cards ?? 0 }, asking, can: d.can.archive, onClose, leave: () => router.dismissTo(boardsTab(sys)) });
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
