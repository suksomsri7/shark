// จอบอร์ด (K4 · แบบ Board.png / BoardDrag.png / MoveSheet.png / TabBoard.png)
//   params: boardId · ?sys=<systemId> (ไม่มี = หาเอง) · ?col=<ลำดับคอลัมน์ที่เปิดก่อน เริ่ม 0>
//   เฉพาะ __DEV__: ?demoDrag=1 [&demoOver=<ลำดับคอลัมน์>] = ยกการ์ดใบแรกค้างไว้ (ถ่ายภาพ)
//   แตะการ์ด: โทรศัพท์ = จอการ์ดเต็มจอ (c/[cardId]) · แท็บเล็ต = แผงเลื่อนเข้าจากขวาทับบอร์ด (CardPanel) บอร์ดยังเป็นตัวเดิม แตะใบอื่นได้
//   หัวจอ: ค้นหาและกรอง (search.tsx) · ⋯ เมนูของบอร์ด รวม "เปิดแบบเว็บ" (boardSheets.tsx) · กดค้างที่ชื่อคอลัมน์ = เมนูของคอลัมน์
import { useCallback, useEffect, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { BoardSheets, type BoardMenu } from "@/src/features/kanban/boardSheets";
import { BoardCanvas } from "@/src/features/kanban/BoardCanvas";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardPanel, useCardPanel } from "@/src/features/kanban/CardPanel";
import { CardSheets } from "@/src/features/kanban/cardSheets";
import { useCardTemplates } from "@/src/features/kanban/cardTemplates";
import { isShut } from "@/src/features/kanban/gate";
import { boardsTab } from "@/src/features/kanban/homeTab";
import { canColumns } from "@/src/features/kanban/menus";
import { isGhost, locate } from "@/src/features/kanban/model";
import { fabShown } from "@/src/features/kanban/panel";
import { AddCardSheet, MoveSheet, UndoBar } from "@/src/features/kanban/sheets";
import { SHELVED_BAR, ShelfBars, ShelvedNote } from "@/src/features/kanban/Shelved";
import { useKbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { AddFab, CtaButton, KbLoadError, LIST_PAD, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/kanban/ui";
import { useBoard } from "@/src/features/kanban/useBoard";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useShelf } from "@/src/features/kanban/useShelf";
import { MoreBtn, WebMenuSheet } from "@/src/features/kanban/WebMenu";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { useAuth } from "@/src/lib/auth-context";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string | string[] | undefined) => {
  const x = Number.parseInt(one(v), 10);
  return Number.isFinite(x) && x >= 0 ? x : null;
};

const VIEW_AT = { list: "/kanban/list/[boardId]", calendar: "/kanban/calendar/[boardId]", timeline: "/kanban/timeline/[boardId]", settings: "/kanban/settings/[boardId]", summary: "/kanban/summary/[boardId]" } as const;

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
  const { user } = useAuth();
  // บอร์ดเป็นของร้านที่เปิดอยู่ตอนเข้าจอ · ทุกคำขอของจอนี้ส่งร้านนั้นเสมอ
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  const b = useBoard(boardId, sys, tenantId);
  const { data, load, move } = b;
  const [page, setPage] = useState(col ?? 0);
  const [dragging, setDragging] = useState(false);
  const [moving, setMoving] = useState<string | null>(null); // การ์ดที่เปิดแผ่นย้ายอยู่
  const [addTo, setAddTo] = useState<string | null>(null); // คอลัมน์ที่กำลังเพิ่มการ์ด
  const panel = useCardPanel<string>(); // การ์ดที่เปิดในแผงขวา (แท็บเล็ต)
  const openId = panel.item;
  const [menu, setMenu] = useState<BoardMenu | null>(null);
  const [jump, setJump] = useState(0); // เปลี่ยน = กระดานโทรศัพท์เริ่มใหม่ที่หน้า `page` (คอลัมน์เพิ่งเลื่อน/เพิ่ม)
  const card = useCard({ cardId: openId, sys: b.systemId, tenantId });
  const shelf = useShelf({ tenantId, sys: b.systemId, list: false }); // บอร์ดถูกเก็บขณะเปิดอยู่: กู้จากที่นี่ได้
  const gone = sameShop ? data?.archived : undefined;
  const { close: closePanel } = panel;
  const shut = !!gone;
  useEffect(() => {
    if (!shut) return;
    closePanel();
    setMenu(null);
    setMoving(null);
    setAddTo(null);
  }, [shut, closePanel]);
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
  const canMove = !!data?.can.move && !gone;
  const canCreate = !!data?.can.create && !gone;
  const templates = useCardTemplates({ tenantId, systemId: data ? b.systemId : null, boardId, on: canCreate });
  const columns = data?.columns ?? [];
  const movingAt = canMove && moving ? locate(columns, moving) : null;
  const addCol = !canCreate ? null : columns.find((x) => x.id === addTo) ?? null;
  const sheetOpen = !!movingAt || !!addCol || !!menu || !!card.sheet;
  // โทรศัพท์ = คอลัมน์ที่เปิดอยู่ · แท็บเล็ต = คอลัมน์แรก แล้วเลือกเปลี่ยนในแผ่น
  const current = columns[wide ? 0 : Math.min(page, columns.length - 1)];
  const bottomPad = canCreate ? LIST_PAD : 24;

  const open = (id: string) => {
    if (isGhost(id)) return; // กำลังสร้างจากแม่แบบ ยังไม่มีใบจริงให้เปิด
    if (!wide) {
      router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, ...(b.systemId ? { sys: b.systemId } : {}) } });
      return;
    }
    setPage(Math.max(0, columns.findIndex((x) => x.cards.some((k) => k.id === id)))); // จอแคบลงทีหลัง = เปิดคอลัมน์ของการ์ดนั้น (เว้นแต่บอร์ดเลื่อนหลังจากนี้ = คอลัมน์ซ้ายสุดที่เห็น)
    panel.show(id);
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban", params: b.systemId ? { sys: b.systemId } : {} }));
  const canAddColumn = !!data?.manage.addColumn;
  const onColumn = useCallback((id: string) => setMenu({ step: "column", id, direct: true }), []);
  /** ตามคอลัมน์ที่เพิ่งเลื่อน/เพิ่มไป (โทรศัพท์คอลัมน์ละหน้า) · แท็บเล็ตเห็นหลายคอลัมน์อยู่แล้ว = ไม่ขยับ */
  const showColumn = (index: number) => {
    setPage(index);
    if (!wide) setJump((x) => x + 1);
  };
  const more = () => {
    void b.askStar();
    setMenu({ step: "menu" });
  };
  const right = sameShop ? (
    <>
      {data && !gone ? <PlainIconBtn testID="kanban.board.search" icon={wide ? "search" : "filter-lines"} label={t("searchTitle")} onPress={() => router.push({ pathname: "/kanban/search", params: b.systemId ? { sys: b.systemId, board: boardId, name: data.name } : {} })} /> : null}
      <MoreBtn screen="board" onPress={more} />
    </>
  ) : undefined;
  const barBottom = canCreate && !wide ? TOAST_BOTTOM : gone ? SHELVED_BAR : CTA_BOTTOM;
  const ownBar = (stacked: boolean) => <UndoBar stacked={stacked} bar={b.bar} canUndo={!gone && (b.bar?.undo && "column" in b.bar.undo ? !!data?.manage.restoreColumn : canMove)} onUndo={b.undo} onClose={b.closeBar} wide={wide && !panel.open} bottom={barBottom} />;
  const pane = (
    <>
      <KbTopBar screen="board" title={sameShop ? (data?.name ?? "") : ""} wide={wide} onBack={back} right={right} />
      {!sameShop ? (
        <Loading testID="kanban.board.leaving" />
      ) : !data ? (
        <View style={styles.state}>{b.error ? <KbLoadError testID="kanban.board.load-error" fail={b.error} onRetry={() => void load()} /> : <Loading testID="kanban.board.loading" />}</View>
      ) : gone ? (
        // เซิร์ฟเวอร์ตอบบอร์ดในคลังเป็น 200 + status ARCHIVED (ไม่ใช่ 404)
        <ShelvedNote board={{ id: boardId, name: data.name, systemId: b.systemId ?? "" }} restore={gone.restore} ctl={shelf} onRefresh={() => load()} />
      ) : columns.length === 0 ? (
        <View testID="kanban.board.empty" style={[styles.state, styles.empty]}>
          <Text style={[styles.emptyT, { color: c.text }]}>{t("noColumns")}</Text>
          {canAddColumn ? (
            <View style={styles.firstCol}>
              <CtaButton flat testID="kanban.board.first-column" icon="plus" label={t("addColumn")} onPress={() => setMenu({ step: "add" })} />
            </View>
          ) : (
            <Text style={[styles.emptyS, { color: c.textDim }]}>{t("noColumnsSub")}</Text>
          )}
        </View>
      ) : (
        <BoardCanvas
          key={wide ? "wide" : `phone${jump}`}
          data={data}
          wide={wide}
          canMove={canMove}
          bottomPad={bottomPad}
          labelColors={b.labelColors}
          people={b.people}
          refreshing={b.refreshing}
          onRefresh={b.refresh}
          initialPage={page}
          onPage={setPage}
          onDragging={(on) => {
            setDragging(on);
            if (on) panel.close(); // การ์ดที่ลากต้องไม่หายใต้แผง และไม่ลงคอลัมน์ที่มองไม่เห็น
          }}
          openId={panel.open ? openId : null}
          cover={panel.cover}
          tail={panel.tail}
          onOpen={open}
          onPick={(id) => (isGhost(id) ? undefined : setMoving(id))}
          onDrop={move} // op: cards.move
          setBusy={b.setBusy}
          onColumn={canColumns(data.manage) ? onColumn : undefined}
          demoOver={demoOver}
        />
      )}

      {!sameShop ? null : dragging ? (
        <View pointerEvents="none" testID="kanban.board.drag-hint" style={[styles.hint, wide ? [styles.hintWide, { right: 24 + panel.cover }] : styles.hintPhone, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
          <Text style={[styles.hintT, { color: c.textDim }]}>{t(wide ? "dragHintWide" : "dragHint")}</Text>
        </View>
      ) : current && !gone && fabShown({ canAdd: canCreate, panelOpen: panel.open, dragging, wide, sheetOpen }) ? (
        <AddFab testID="kanban.board.add" label={t("addCard")} wide={wide} onPress={() => setAddTo(current.id)} />
      ) : null}
      {dragging || !sameShop ? null : (
        // แผงเปิดอยู่: แถบกว้างเท่าส่วนที่เห็นของบอร์ด
        <View pointerEvents="box-none" style={[styles.over, { right: panel.cover }]}>
          {shelf.bar || shelf.fail ? <ShelfBars ctl={shelf} bottom={barBottom} onOpen={() => {}}>{ownBar(true)}</ShelfBars> : ownBar(false)}
        </View>
      )}
    </>
  );
  const cardPane = openId ? <CardBody key={openId} ctl={card} wide={wide} onClose={panel.close} /> : null; // แตะ x ซ้ำระหว่างแผงเลื่อนออกต้องไม่พาออกจากบอร์ด
  return (
    <View style={styles.root}>
      {/* iOS 26 ปัดย้อนกลับได้ทั้งจอ — ปิดระหว่างยกการ์ด ไม่งั้นลากไปทางขวาอาจกลายเป็นออกจากบอร์ด · แผงการ์ดเปิดอยู่ก็เช่นกัน (ปิดด้วย x) */}
      <Stack.Screen options={{ gestureEnabled: !dragging && !panel.open }} />
      <AiryScreen testID="kanban.board" topBar={wide ? <SecTopBar zone="systems" activePath={b.systemId ? `/app/sys/${b.systemId}` : null} showPlus={false} /> : undefined}>
        {/* จอแคบลงขณะแผงเปิดอยู่ (แบ่งจอ/พับเครื่อง) ⇒ การ์ดเต็มจอ */}
        {cardPane && sameShop && !wide ? cardPane : pane}
        {cardPane && sameShop && wide ? <CardPanel ctl={panel}>{cardPane}</CardPanel> : null}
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
        columns={wide ? columns : undefined}
        onColumn={setAddTo}
        onClose={() => setAddTo(null)}
        onSubmit={b.addCard}
        onLateError={b.fail}
        templates={templates}
        onTemplate={b.fromTemplate}
      />
      {data && sameShop && !gone ? (
        <BoardSheets
          open={menu}
          data={data}
          store={b.store}
          systemId={b.systemId}
          setOpen={setMenu}
          onArchiveList={() => (b.systemId ? router.push({ pathname: "/kanban/archive/[boardId]", params: { boardId, sys: b.systemId } }) : undefined)}
          canOpen={(view) => !isShut(`${user?.id ?? ""}:${tenantId}`, `${view}:${boardId}`)}
          onView={(view) => router.push({ pathname: VIEW_AT[view], params: { boardId, ...(b.systemId ? { sys: b.systemId } : {}) } })}
          onShow={showColumn}
          onLeave={() => router.dismissTo(boardsTab(b.systemId))}
          onLate={b.fail}
        />
      ) : (
        // เปิดบอร์ดไม่สำเร็จ = เหลือทางถอยแถวเดียว
        <WebMenuSheet screen="board" open={sameShop && !!menu} title={t("title")} systemId={b.systemId} onClose={() => setMenu(null)} />
      )}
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
  over: { position: "absolute", left: 0, top: 0, bottom: 0 },
  hint: { position: "absolute", bottom: 30, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16 },
  hintPhone: { left: 20, right: 20 },
  hintWide: { width: 300 },
  hintT: { fontSize: 15, lineHeight: 21, textAlign: "center" },
});
