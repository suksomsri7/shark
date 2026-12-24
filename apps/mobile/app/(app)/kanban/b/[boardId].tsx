// จอบอร์ด (K4 · แบบ Board.png / BoardDrag.png / MoveSheet.png / TabBoard.png)
//   params: boardId · ?sys=<systemId> (ไม่มี = หาเอง) · ?col=<ลำดับคอลัมน์ที่เปิดก่อน เริ่ม 0>
//   เฉพาะ __DEV__: ?demoDrag=1 [&demoOver=<ลำดับคอลัมน์>] = ยกการ์ดใบแรกค้างไว้ (ถ่ายภาพ)
//   แตะการ์ด = ยังไม่เปิดอะไร (หลังการ์ดเป็นใบถัดไป)
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { BoardCanvas } from "@/src/features/kanban/BoardCanvas";
import { locate } from "@/src/features/kanban/model";
import { AddCardSheet, MoveSheet, UndoBar } from "@/src/features/kanban/sheets";
import { useKbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { CtaButton, KbLoadError, LIST_PAD, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/kanban/ui";
import { useBoard } from "@/src/features/kanban/useBoard";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string | string[] | undefined) => {
  const x = Number.parseInt(one(v), 10);
  return Number.isFinite(x) && x >= 0 ? x : null;
};

export default function KanbanBoardScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string; col?: string; demoDrag?: string; demoOver?: string }>();
  const boardId = one(params.boardId);
  // บอร์ดใหม่ = จอใหม่ทั้งชุด (สถานะลาก/ความสูงการ์ดไม่ปนกัน)
  return <Board key={boardId} boardId={boardId} sys={one(params.sys) || null} col={num(params.col)} demoOver={__DEV__ && one(params.demoDrag) === "1" ? (num(params.demoOver) ?? num(params.col) ?? 0) : null} />;
}

function Board({ boardId, sys, col, demoOver }: { boardId: string; sys: string | null; col: number | null; demoOver: number | null }) {
  const { c } = useTheme();
  const t = useKbT();
  const wide = useWideScreen();
  const router = useRouter();
  const b = useBoard(boardId, sys);
  const { data, load, move } = b;
  const [page, setPage] = useState(col ?? 0);
  const [dragging, setDragging] = useState(false);
  const [moving, setMoving] = useState<string | null>(null); // การ์ดที่เปิดแผ่นย้ายอยู่
  const [addTo, setAddTo] = useState<string | null>(null); // คอลัมน์ที่กำลังเพิ่มการ์ด
  useLekaaFabHidden(true);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // บทบาทจากคำตอบของ boards.get เท่านั้น (ห้ามใช้ ping) · เซิร์ฟเวอร์ตรวจซ้ำทุกคำสั่ง
  const canEdit = data?.role === "EDITOR" || data?.role === "ADMIN";
  const columns = data?.columns ?? [];
  const movingAt = moving ? locate(columns, moving) : null;
  const addCol = columns.find((x) => x.id === addTo) ?? null;
  const current = columns[Math.min(page, columns.length - 1)];
  const bottomPad = canEdit ? LIST_PAD : 24;

  const back = () => (router.canGoBack() ? router.back() : router.replace("/kanban"));
  return (
    <View style={styles.root}>
      <AiryScreen testID="kanban.board" topBar={wide ? <SecTopBar zone="systems" activePath={b.systemId ? `/app/sys/${b.systemId}` : null} showPlus={false} /> : undefined}>
        <KbTopBar
          screen="board"
          title={data?.name ?? ""}
          wide={wide}
          onBack={back}
          right={
            dragging && !wide ? undefined : (
              <>
                {wide ? <PlainIconBtn testID="kanban.board.search" icon="search" label={t("search")} /> : null}
                <PlainIconBtn testID="kanban.board.filter" icon="filter-lines" label={t("filter")} />
                <PlainIconBtn testID="kanban.board.menu" icon="more-horizontal" label={t("menu")} />
              </>
            )
          }
        />
        {!data ? (
          <View style={styles.state}>{b.error ? <KbLoadError testID="kanban.board.load-error" fail={b.error} onRetry={() => void load()} /> : <Loading testID="kanban.board.loading" />}</View>
        ) : columns.length === 0 ? (
          <View testID="kanban.board.empty" style={[styles.state, styles.empty]}>
            <Text style={[styles.emptyT, { color: c.text }]}>{t("noColumns")}</Text>
            <Text style={[styles.emptyS, { color: c.textDim }]}>{t("noColumnsSub")}</Text>
          </View>
        ) : (
          <BoardCanvas
            key={wide ? "wide" : "phone"}
            data={data}
            wide={wide}
            canEdit={canEdit}
            bottomPad={bottomPad}
            labelColors={b.labelColors}
            people={b.people}
            refreshing={b.refreshing}
            onRefresh={b.refresh}
            initialPage={page}
            onPage={setPage}
            onDragging={setDragging}
            onHold={setMoving}
            onDrop={move} // op: cards.move
            setBusy={b.setBusy}
            demoOver={demoOver}
          />
        )}

        {dragging ? (
          <View pointerEvents="none" testID="kanban.board.drag-hint" style={[styles.hint, wide ? styles.hintWide : styles.hintPhone, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
            <Text style={[styles.hintT, { color: c.textDim }]}>{t(wide ? "dragHintWide" : "dragHint")}</Text>
          </View>
        ) : canEdit && current ? (
          <View style={[styles.cta, wide ? styles.ctaWide : styles.ctaPhone]}>
            <CtaButton testID="kanban.board.add" icon="plus" label={t("addCard")} onPress={() => setAddTo(current.id)} />
          </View>
        ) : null}
        {dragging ? null : <UndoBar bar={b.bar} onUndo={b.undo} onClose={b.closeBar} wide={wide} bottom={canEdit && !wide ? TOAST_BOTTOM : CTA_BOTTOM} />}
      </AiryScreen>

      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <MoveSheet
        open={!!movingAt}
        title={movingAt?.card.title ?? ""}
        columnId={movingAt?.columnId ?? null}
        columns={columns}
        onClose={() => setMoving(null)}
        onPick={(to) => {
          if (moving) move(moving, to, columns.find((x) => x.id === to)?.cards.length ?? 0);
          setMoving(null);
        }}
      />
      <AddCardSheet open={!!addCol} columnName={addCol?.name ?? ""} onClose={() => setAddTo(null)} onSubmit={(title, key) => (addCol ? b.addCard(addCol.id, title, key) : Promise.resolve())} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 120 },
  emptyT: { fontSize: 22, lineHeight: 30, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  // ห้ามล้าง left ด้วย undefined ทับ (react-native-web ไม่ล้างให้ ⇒ ปุ่มไปอยู่ซ้าย)
  cta: { position: "absolute", bottom: CTA_BOTTOM },
  ctaPhone: { left: 20, right: 20 },
  ctaWide: { right: 24, width: 200 },
  hint: { position: "absolute", bottom: 30, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16 },
  hintPhone: { left: 20, right: 20 },
  hintWide: { right: 24, width: 300 },
  hintT: { fontSize: 15, lineHeight: 21, textAlign: "center" },
});
