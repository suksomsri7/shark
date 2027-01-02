// หน้าแรกของบอร์ดงาน (K5b · แบบ Main.png · Inbox.png · Boards.png · Empty.png · TabTasks.png)
//   แท็บบน: งานของฉัน (ค่าเริ่ม) · งานเข้า N · บอร์ด — ?tab=inbox|boards เปิดแท็บนั้นเลย
//   ?sys=<systemId> (ไอคอนระบบส่งมา) = เฉพาะบอร์ดงานใบนั้น · ไม่มี = รวมทุกใบของร้าน
//   แตะงาน: โทรศัพท์ = จอการ์ด (c/[cardId]) · แท็บเล็ต = แผงเลื่อนเข้าจากขวา (CardPanel) · ยังไม่เปิดงาน = รายการกลางจอ ไม่มีแผงว่าง
//   หัวจอ: ค้นหา (search.tsx) · ⋯ · ปุ่ม + = จดงาน · แท็บบอร์ด = สร้างบอร์ด (newBoard.tsx)
//   เมนู ⋯: ภาพรวม · ปฏิทินงานรวม · รายงาน · กฎอัตโนมัติ · แม่แบบบอร์ด (หน้าเว็บ) · บอร์ดในคลัง · เปิดแบบเว็บ (TODO: ตั้งค่าระบบ เมื่อมีจอ)
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { BizDot } from "@/src/components/secretary/PhoneHead";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useOwnAi } from "@/src/lib/own-ai";
import { useWideScreen } from "@/src/components/ui/page";
import { kbLoadFail } from "@/src/features/kanban/api";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardPanel, useBarCol, useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { CardSheets } from "@/src/features/kanban/cardSheets";
import { BoardList, Empty, InboxList, List, TaskList } from "@/src/features/kanban/HomeBody";
import { noBoardsText, type InboxItem } from "@/src/features/kanban/home";
import { useHomeTab } from "@/src/features/kanban/homeTab";
import { InboxSheet, QuickAddSheet } from "@/src/features/kanban/homeSheets";
import { NewBoardSheet } from "@/src/features/kanban/newBoard";
import { isShut, rulesMenuShut } from "@/src/features/kanban/gate";
import { fabShown } from "@/src/features/kanban/panel";
import { SetRow } from "@/src/features/kanban/settingsUi";
import { UndoBar } from "@/src/features/kanban/sheets";
import { ShelfBars, useOpenBoard } from "@/src/features/kanban/shelfUi";
import { useKbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { AddFab, KbLoadError, KbTabs, LIST_PAD, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/kanban/ui";
import { useCard } from "@/src/features/kanban/useCard";
import { useHome } from "@/src/features/kanban/useHome";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useShelf } from "@/src/features/kanban/useShelf";
import { MoreBtn, WEB_PAGE, WebMenuSheet } from "@/src/features/kanban/WebMenu";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

type Tab = "tasks" | "inbox" | "boards";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanHomeScreen() {
  const params = useLocalSearchParams<{ tab?: string; sys?: string; /** เปลี่ยน = จออื่นพามาที่แท็บนี้อีกครั้ง (homeTab.ts) */ at?: string }>();
  const { activeTenantId } = useAuth();
  const tab = one(params.tab);
  const sys = one(params.sys) || null;
  if (!activeTenantId) return null; // เปิดแอปมาที่นี่ตรง ๆ: รอรู้ร้านก่อน
  // ร้านใหม่/ระบบใหม่ = จอใหม่ทั้งชุด (ของร้านเดิมห้ามค้างบนจอ)
  return <Home key={`${activeTenantId}:${sys ?? ""}`} tenantId={activeTenantId} only={sys} first={tab === "inbox" || tab === "boards" ? tab : "tasks"} at={one(params.at)} />;
}

function Home({ tenantId, only, first, at }: { tenantId: string; /** ระบบเดียวที่แสดง · null = ทุกระบบ */ only: string | null; first: Tab; at: string }) {
  const { c } = useTheme();
  const t = useKbT();
  const router = useRouter();
  const wide = useWideScreen();
  const shell = !useOwnAi() && !wide; // โครงจอใหม่ของโทรศัพท์ (แถบล่าง + หัวจอ) · เปิด AI ของเรา = จอแบบเดิม
  const { user } = useAuth();
  const [tab, setTab] = useHomeTab<Tab>(first, at);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [making, setMaking] = useState(false); // แผ่นสร้างบอร์ด
  const [menu, setMenu] = useState(false);
  const [item, setItem] = useState<{ item: InboxItem; place: boolean } | null>(null);
  const panel = useCardPanel<{ id: string; sys: string }>(); // การ์ดในแผงขวา (แท็บเล็ต)
  const open = panel.item;
  const { show } = panel;
  const ctl = useHome({ tenantId, sys: only, beside: wide && !!open, counts: tab === "boards" });
  const card = useCard({ cardId: wide ? (open?.id ?? null) : null, sys: open?.sys ?? null, tenantId });
  const { data, focus } = ctl;
  // บอร์ดในคลัง (K7e): ทางเข้า + แถบ "เก็บแล้ว · ย้อนกลับ" ที่จอตั้งค่าบอร์ดฝากมา
  const shelf = useShelf({ tenantId, sys: only, onNews: () => setTab("boards") });
  const openBoard = useOpenBoard();
  useLekaaFabHidden(true);
  useFocusEffect(focus);
  useLateFails(tenantId, ctl.warn);

  const col = useListCol(panel);
  const barCol = useBarCol(panel);

  const refresh = async () => {
    setRefreshing(true);
    await ctl.load();
    setRefreshing(false);
  };
  const onOpen = useCallback(
    (x: { id: string; systemId: string }) => {
      if (wide) show({ id: x.id, sys: x.systemId });
      else router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: x.id, sys: x.systemId } });
    },
    [wide, router, show],
  );
  const onDone = useCallback((id: string) => ctl.store.toggle(id), [ctl.store]);
  const openAdd = () => {
    setAdding(true);
    void ctl.load(true); // ที่เก็บที่จำไว้อาจเพิ่งถูกเก็บเข้าคลัง
  };
  const canPlace = (x: InboxItem) => data.canAdd && !!data.boards?.some((b) => b.systemId === x.systemId && b.add === true);

  const noSystem = data.systems?.length === 0;
  const none = noBoardsText(shelf.entry, ctl.canMakeBoard);
  const rows = data[tab];
  const failed = data.errors[tab];
  const cta = (tab === "boards" ? ctl.canMakeBoard : data.canAdd) && !(failed && !rows); // เปิดไม่สำเร็จ = เหลือปุ่ม "ลองใหม่" ปุ่มเดียว
  const sheetOpen = adding || making || menu || !!item || !!card.sheet;

  const toShelf = () => router.push({ pathname: "/kanban/archived-boards", params: only ? { sys: only } : {} });
  // ท้ายแท็บบอร์ด: มีบอร์ดในคลังที่คนนี้กู้ได้ (หรือเพิ่งเก็บเอง) เท่านั้น
  const shelfRow = shelf.entry ? (
    <View style={styles.shelf}>
      <List>
        <SetRow testID="kanban.boards.archived" first title={t("shelfTitle")} value={String(shelf.data.rows!.length)} onPress={toShelf} />
      </List>
    </View>
  ) : null;
  const pane = (
    <>
      <View style={col}>
        <KbTopBar screen="home" title={t("title")} wide={wide} onBack={wide || shell ? undefined : () => (router.canGoBack() ? router.back() : router.replace("/"))} lead={shell ? <BizDot /> : undefined} right={
            <>
              {noSystem ? null : <PlainIconBtn testID="kanban.home.search" icon="search" label={t("searchTitle")} onPress={() => router.push({ pathname: "/kanban/search", params: only ? { sys: only } : {} })} />}
              <MoreBtn screen="home" onPress={() => setMenu(true)} />
            </>
          }
        />
        {noSystem ? null : (
          <View style={wide && styles.tabsWide}>
            <KbTabs
              testID="kanban.home.tab"
              value={tab}
              onChange={setTab}
              tabs={[
                { key: "tasks", label: t("tabTasks") },
                { key: "inbox", label: data.inbox?.length ? t("tabInboxN", { n: data.inbox.length }) : t("tabInbox") },
                { key: "boards", label: t("tabBoards") },
              ]}
            />
          </View>
        )}
      </View>
      <ScrollView
        key={tab}
        testID={`kanban.home.${tab}`}
        style={styles.root}
        contentContainerStyle={styles.grow}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={c.textMuted} />}
      >
        <View style={[styles.page, { paddingBottom: (cta ? LIST_PAD : 32) + (tab === "boards" && (shelf.bar || shelf.fail) ? 80 : 0) }, col]}>
          {noSystem ? (
            <Empty testID="kanban.home.no-system" icon="grid" title={t("noSystem")} sub={t("noSystemSub")} />
          ) : !rows ? (
            failed ? <KbLoadError testID="kanban.home.load-error" fail={kbLoadFail(failed)} onRetry={() => void ctl.load()} /> : <Loading testID="kanban.home.loading" />
          ) : !rows.length ? (
            tab === "tasks" ? (
              <Empty testID="kanban.home.empty" title={t("noTasks")} sub={cta ? t("noTasksSub") : undefined} />
            ) : tab === "inbox" ? (
              <Empty testID="kanban.home.empty" title={t("noInbox")} sub={cta ? t("noInboxSub") : undefined} />
            ) : (
              <>
                <Empty testID="kanban.boards.empty" icon="grid" title={t(none.title)} sub={t(none.sub)} />
                {shelfRow}
              </>
            )
          ) : tab === "tasks" ? (
            <TaskList tasks={data.tasks!} now={ctl.now} openId={panel.open ? (open?.id ?? null) : null} onOpen={onOpen} onDone={onDone} />
          ) : tab === "inbox" ? (
            <InboxList items={data.inbox!} now={ctl.now} canPlace={canPlace} onOpen={(x) => setItem({ item: x, place: false })} onPlace={(x) => setItem({ item: x, place: true })} onDrop={(id) => ctl.store.dismiss(id)} />
          ) : (
            <>
              <BoardList data={data} onOpen={(b) => router.push({ pathname: "/kanban/b/[boardId]", params: { boardId: b.id, sys: b.systemId } })} />
              {shelfRow}
            </>
          )}
        </View>
      </ScrollView>
      {fabShown({ canAdd: cta, panelOpen: panel.open, wide, sheetOpen }) ? (
        tab === "boards" ? <AddFab testID="kanban.boards.create" label={t("newBoard")} onPress={() => setMaking(true)} /> : <AddFab testID="kanban.home.add" label={t("quickAdd")} onPress={openAdd} />
      ) : null}
      <Animated.View pointerEvents="box-none" style={[styles.over, wide ? null : styles.overPhone, barCol]}>
        <ShelfBars ctl={shelf} bottom={cta ? TOAST_BOTTOM : CTA_BOTTOM} onOpen={openBoard}>
          <UndoBar stacked screen="home" bar={ctl.bar} canUndo onUndo={ctl.undo} onClose={() => ctl.closeBar()} wide={false} bottom={0} />
        </ShelfBars>
      </Animated.View>
    </>
  );
  // ยังโหลดรายการระบบไม่ได้ = ใช้ตัวที่แตะเข้ามา (ทางถอยไปหน้าเว็บต้องใช้ได้เสมอ)
  const home = data.systems ? (data.systems[0]?.id ?? null) : only;
  const sys = open?.sys ?? home;
  // เมนู ⋯ ของระบบ (SysMenu.png): ภาพรวม · ปฏิทินงานรวม · รายงาน · กฎอัตโนมัติ — สามแถวหลังขึ้นเมื่อยังไม่เคยถูกปฏิเสธในรอบนี้ (gate.ts) · ตั้งค่าระบบยังไม่มีจอ
  const owner = `${user?.id ?? ""}:${tenantId}`;
  // ร้านที่มีบอร์ดงานหลายระบบ: หน้ารวมทุกระบบ แต่รายงาน/กฎของเมนูนี้เปิดได้ทีละระบบ (ระบบแรก) ⇒ ขึ้นชื่อระบบที่จะเปิดให้เห็นตรง ๆ ไม่เขียน "ทุกบอร์ด" เกินจริง (เลือกระบบเองยังไม่ทำ — K7b-notes)
  const nameOf = (id: string | null) => ((data.systems?.length ?? 0) > 1 ? (data.systems?.find((x) => x.id === id)?.label ?? null) : null);
  const homeName = nameOf(home);
  // แม่แบบบอร์ด = หน้าเว็บ (มติ 30 ธ.ค. ไม่ทำเป็นจอแอป) ของระบบที่คนนี้สร้างบอร์ดได้
  const makeIn = data.make?.systemId ?? null;
  const templatesWeb = useOpenAsWeb(makeIn, WEB_PAGE.templates);
  const makeName = nameOf(makeIn);
  const sysTitle = (key: "calendarAll" | "reportsTitle" | "rulesTitle") => (homeName ? `${t(key)} · ${homeName}` : t(key));
  const menuRows = [
    { id: "overview", title: t("overviewTitle"), press: () => router.push({ pathname: "/kanban/overview", params: only ? { sys: only } : {} }) },
    ...(home && !isShut(owner, `calendarAll:${home}`) ? [{ id: "calendar", title: sysTitle("calendarAll"), press: () => router.push({ pathname: "/kanban/calendar/all", params: { sys: home } }) }] : []),
    ...(home && !isShut(owner, "reports") ? [{ id: "reports", title: sysTitle("reportsTitle"), press: () => router.push({ pathname: "/kanban/reports", params: { sys: home } }) }] : []),
    ...(home && !rulesMenuShut(owner, home) ? [{ id: "rules", title: sysTitle("rulesTitle"), press: () => router.push({ pathname: "/kanban/rules/[boardId]", params: { boardId: "pick", sys: home } }) }] : []),
    ...(ctl.canMakeBoard && makeIn ? [{ id: "templates", title: makeName ? `${t("boardTemplates")} · ${makeName}` : t("boardTemplates"), sub: templatesWeb.label, press: templatesWeb.open }] : []),
    ...(shelf.known ? [{ id: "archived", title: t("shelfTitle"), press: toShelf }] : []),
  ];
  const menuBar = <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} />;
  return (
    <View style={styles.root}>
      <AiryScreen testID="kanban.home" topBar={wide ? menuBar : undefined} navBar={shell ? menuBar : undefined}>
        {pane}
        {wide && open ? (
          <CardPanel ctl={panel}>
            <CardBody key={open.id} ctl={card} wide onClose={panel.close} />
          </CardPanel>
        ) : null}
      </AiryScreen>
      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <QuickAddSheet ctl={ctl} open={adding && data.canAdd} start={tab === "inbox" ? null : ctl.place} onClose={() => setAdding(false)} />
      <NewBoardSheet ctl={ctl} open={making && ctl.canMakeBoard} onClose={() => setMaking(false)} onMade={(b) => router.push({ pathname: "/kanban/b/[boardId]", params: { boardId: b.id, sys: b.systemId } })} />
      <WebMenuSheet screen="home" open={menu} title={t("title")} systemId={home} rows={noSystem ? [] : menuRows} onClose={() => setMenu(false)} />
      <InboxSheet ctl={ctl} open={item} canPlace={!!item && canPlace(item.item)} onClose={() => setItem(null)} />
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabsWide: { marginTop: -8 }, // แบบแท็บเล็ต: ห่างหัวจอ 6
  grow: { flexGrow: 1 },
  page: { flexGrow: 1, paddingHorizontal: 20 },
  shelf: { paddingTop: 22 },
  over: { position: "absolute", top: 0, bottom: 0 },
  overPhone: { left: 0, right: 0 },
});
