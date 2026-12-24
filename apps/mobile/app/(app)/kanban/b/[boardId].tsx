// จอบอร์ด (K4 · แบบ Board.png / BoardDrag.png / MoveSheet.png / TabBoard.png)
//   params: boardId · ?sys=<systemId> (ไม่มี = หาเอง) · ?col=<ลำดับคอลัมน์ที่เปิดก่อน เริ่ม 0>
//   เฉพาะ __DEV__: ?demoDrag=1 [&demoOver=<ลำดับคอลัมน์>] = ยกการ์ดใบแรกค้างไว้ (ถ่ายภาพ)
//   แตะการ์ด: โทรศัพท์ = จอการ์ดเต็มจอ (c/[cardId]) · แท็บเล็ต = แผงขวา บอร์ดหดเหลือคอลัมน์ละหน้าทางซ้าย (แบบ TabTasks.png · ใช้ ui/split ของกลาง)
//   หัวจอ: ค้นหาและกรอง (search.tsx) · ⋯ เมนูของบอร์ด (boardSheets.tsx) · กดค้างที่ชื่อคอลัมน์ = เมนูของคอลัมน์
import { useCallback, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { SplitView } from "@/src/components/ui/split";
import { Text } from "@/src/components/ui/text";
import { BoardSheets, type BoardMenu } from "@/src/features/kanban/boardSheets";
import { BoardCanvas } from "@/src/features/kanban/BoardCanvas";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardSheets } from "@/src/features/kanban/cardSheets";
import { canColumns } from "@/src/features/kanban/menus";
import { locate } from "@/src/features/kanban/model";
import { AddCardSheet, MoveSheet, UndoBar } from "@/src/features/kanban/sheets";
import { useKbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { CtaButton, KbLoadError, LIST_PAD, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/kanban/ui";
import { useBoard } from "@/src/features/kanban/useBoard";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { useAuth } from "@/src/lib/auth-context";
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
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  // บอร์ดใหม่ = จอใหม่ทั้งชุด (สถานะลาก/ความสูงการ์ดไม่ปนกัน)
  return <Board key={boardId} boardId={boardId} activeTenantId={activeTenantId} sys={one(params.sys) || null} col={num(params.col)} demoOver={__DEV__ && one(params.demoDrag) === "1" ? (num(params.demoOver) ?? num(params.col) ?? 0) : null} />;
}

function Board({ boardId, activeTenantId, sys, col, demoOver }: { boardId: string; activeTenantId: string; sys: string | null; col: number | null; demoOver: number | null }) {
  const { c } = useTheme();
  const t = useKbT();
  const wide = useWideScreen();
  const router = useRouter();
  // บอร์ดเป็นของร้านที่เปิดอยู่ตอนเข้าจอ · ทุกคำขอของจอนี้ส่งร้านนั้นเสมอ
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  const b = useBoard(boardId, sys, tenantId);
  const { data, load, move } = b;
  const [page, setPage] = useState(col ?? 0);
  const [dragging, setDragging] = useState(false);
  const [moving, setMoving] = useState<string | null>(null); // การ์ดที่เปิดแผ่นย้ายอยู่
  const [addTo, setAddTo] = useState<string | null>(null); // คอลัมน์ที่กำลังเพิ่มการ์ด
  const [openId, setOpenId] = useState<string | null>(null); // การ์ดที่เปิดในแผงขวา (แท็บเล็ต)
  const [menu, setMenu] = useState<BoardMenu | null>(null);
  const [jump, setJump] = useState(0); // เปลี่ยน = กระดานเริ่มใหม่ที่หน้า `page` (คอลัมน์เพิ่งเลื่อน/เพิ่ม)
  const card = useCard({ cardId: openId, sys: b.systemId, tenantId });
  /** เห็นทุกคอลัมน์พร้อมกัน (แท็บเล็ตที่ไม่ได้เปิดแผงการ์ด) */
  const roomy = wide && !openId;
  useLekaaFabHidden(true);
  useLateFails(tenantId, b.warn);

  useFocusEffect(
    useCallback(() => {
      // สลับร้านจากโซนอื่นแล้วกลับมา ⇒ ไปรายการบอร์ดของร้านใหม่ (ทำตอนจอได้โฟกัสเท่านั้น ไม่แย่งโซนอื่น)
      if (!sameShop) {
        router.dismissTo("/kanban");
        return;
      }
      void load();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void load(true);
      });
      return () => sub.remove();
    }, [load, sameShop, router]),
  );

  // สิทธิ์จากคำตอบของ boards.get เท่านั้น (ห้ามใช้ ping) + ปิดเองเมื่อเซิร์ฟเวอร์ตอบ 403 (boardStore) · เซิร์ฟเวอร์ตรวจซ้ำทุกคำสั่ง
  const canMove = !!data?.can.move;
  const canCreate = !!data?.can.create;
  const columns = data?.columns ?? [];
  const movingAt = canMove && moving ? locate(columns, moving) : null;
  const addCol = !canCreate ? null : columns.find((x) => x.id === addTo) ?? null;
  const sheetOpen = !!movingAt || !!addCol || !!card.sheet || !!menu;
  // โทรศัพท์ = คอลัมน์ที่เปิดอยู่ · แท็บเล็ต = คอลัมน์แรก แล้วเลือกเปลี่ยนในแผ่น
  const current = columns[roomy ? 0 : Math.min(page, columns.length - 1)];
  const bottomPad = canCreate ? LIST_PAD : 24;

  const open = (id: string) => {
    if (!wide) {
      router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, ...(b.systemId ? { sys: b.systemId } : {}) } });
      return;
    }
    if (!openId) setPage(Math.max(0, columns.findIndex((x) => x.cards.some((k) => k.id === id)))); // บอร์ดหดเป็นหน้าเดียว = คอลัมน์ของการ์ดนั้น
    setOpenId(id);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/kanban"));
  const canAddColumn = !!data?.manage.addColumn;
  const onColumn = useCallback((id: string) => setMenu({ step: "column", id, direct: true }), []);
  /** ตามคอลัมน์ที่เพิ่งเลื่อน/เพิ่มไป (คอลัมน์ละหน้า) · เห็นทุกคอลัมน์อยู่แล้ว = ไม่ต้องขยับ */
  const showColumn = (index: number) => {
    setPage(index);
    if (!roomy) setJump((x) => x + 1);
  };
  const right =
    sameShop && data ? (
      <>
        <PlainIconBtn testID="kanban.board.search" icon={wide ? "search" : "filter-lines"} label={t("searchTitle")} onPress={() => router.push("/kanban/search")} />
        <PlainIconBtn
          testID="kanban.board.menu"
          icon="more-horizontal"
          label={t("menu")}
          onPress={() => {
            void b.askStar();
            setMenu({ step: "menu" });
          }}
        />
      </>
    ) : null;
  const pane = (
    <>
      <KbTopBar screen="board" title={sameShop ? (data?.name ?? "") : ""} wide={wide} onBack={back} right={right} />
      {!sameShop ? (
        <Loading testID="kanban.board.leaving" />
      ) : !data ? (
        <View style={styles.state}>{b.error ? <KbLoadError testID="kanban.board.load-error" fail={b.error} onRetry={() => void load()} /> : <Loading testID="kanban.board.loading" />}</View>
      ) : columns.length === 0 ? (
        <View testID="kanban.board.empty" style={[styles.state, styles.empty]}>
          <Text style={[styles.emptyT, { color: c.text }]}>{t("noColumns")}</Text>
          {canAddColumn ? null : <Text style={[styles.emptyS, { color: c.textDim }]}>{t("noColumnsSub")}</Text>}
          {canAddColumn ? (
            <View style={styles.firstCol}>
              <CtaButton flat testID="kanban.board.first-column" icon="plus" label={t("addColumn")} onPress={() => setMenu({ step: "add" })} />
            </View>
          ) : null}
        </View>
      ) : (
        <BoardCanvas
          key={roomy ? "wide" : `phone${jump}`}
          data={data}
          wide={roomy}
          canMove={canMove}
          bottomPad={bottomPad}
          labelColors={b.labelColors}
          people={b.people}
          refreshing={b.refreshing}
          onRefresh={b.refresh}
          initialPage={page}
          onPage={setPage}
          onDragging={setDragging}
          openId={openId}
          onOpen={open}
          onPick={setMoving}
          onDrop={move} // op: cards.move
          setBusy={b.setBusy}
          onColumn={canColumns(data.manage) ? onColumn : undefined}
          demoOver={demoOver}
        />
      )}

      {!sameShop ? null : dragging ? (
        <View pointerEvents="none" testID="kanban.board.drag-hint" style={[styles.hint, roomy ? styles.hintWide : styles.hintPhone, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
          <Text style={[styles.hintT, { color: c.textDim }]}>{t(roomy ? "dragHintWide" : "dragHint")}</Text>
        </View>
      ) : canCreate && current && !(wide && sheetOpen) ? (
        // แท็บเล็ต: แผ่นกว้างไม่เต็มจอ ปุ่มจะโผล่ข้าง ๆ ใต้ม่าน ⇒ ซ่อนระหว่างแผ่นเปิด
        <View style={[styles.cta, roomy ? styles.ctaWide : styles.ctaPhone]}>
          <CtaButton testID="kanban.board.add" icon="plus" label={t("addCard")} onPress={() => setAddTo(current.id)} />
        </View>
      ) : null}
      {dragging || !sameShop ? null : <UndoBar bar={b.bar} canUndo={b.bar?.undo && "column" in b.bar.undo ? !!data?.manage.restoreColumn : canMove} onUndo={b.undo} onClose={b.closeBar} wide={roomy} bottom={canCreate && !roomy ? TOAST_BOTTOM : CTA_BOTTOM} />}
    </>
  );
  const cardPane = openId ? <CardBody key={openId} ctl={card} wide={wide} onClose={() => setOpenId(null)} /> : null;
  return (
    <View style={styles.root}>
      {/* iOS 26 ปัดย้อนกลับได้ทั้งจอ — ปิดระหว่างยกการ์ด ไม่งั้นลากไปทางขวาอาจกลายเป็นออกจากบอร์ด */}
      <Stack.Screen options={{ gestureEnabled: !dragging }} />
      <AiryScreen testID="kanban.board" topBar={wide ? <SecTopBar zone="systems" activePath={b.systemId ? `/app/sys/${b.systemId}` : null} showPlus={false} /> : undefined}>
        {/* จอแคบลงขณะแผงเปิดอยู่ (แบ่งจอ/พับเครื่อง) ⇒ การ์ดเต็มจอ */}
        {!cardPane || !sameShop ? pane : wide ? <SplitView testID="kanban.split" list={pane} detail={cardPane} /> : cardPane}
      </AiryScreen>

      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <MoveSheet
        open={sameShop && !!movingAt}
        title={movingAt?.card.title ?? ""}
        columnId={movingAt?.columnId ?? null}
        columns={columns}
        onClose={() => setMoving(null)}
        onPick={(to) => {
          if (moving) move(moving, to, columns.find((x) => x.id === to)?.cards.length ?? 0);
          setMoving(null);
        }}
      />
      <AddCardSheet
        open={sameShop && !!addCol}
        column={addCol}
        columns={roomy ? columns : undefined}
        onColumn={setAddTo}
        onClose={() => setAddTo(null)}
        onSubmit={b.addCard}
        onLateError={b.fail}
      />
      {data && sameShop ? (
        <BoardSheets
          open={menu}
          data={data}
          store={b.store}
          setOpen={setMenu}
          onArchiveList={() => (b.systemId ? router.push({ pathname: "/kanban/archive/[boardId]", params: { boardId, sys: b.systemId } }) : undefined)}
          onShow={showColumn}
          onLeave={() => router.dismissTo({ pathname: "/kanban", params: { tab: "boards" } })}
          onLate={b.fail}
        />
      ) : null}
      {openId && sameShop ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 120 },
  firstCol: { width: 240, marginTop: 10 },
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
