// หน้าแรกของบอร์ดงาน (K5b · แบบ Main.png · Inbox.png · Boards.png · Empty.png · TabTasks.png)
//   แท็บบน: งานของฉัน (ค่าเริ่ม) · งานเข้า N · บอร์ด — ?tab=inbox|boards เปิดแท็บนั้นเลย
//   ?sys=<systemId> (ไอคอนระบบส่งมา) = เฉพาะบอร์ดงานใบนั้น · ไม่มี = รวมทุกใบของร้าน
//   แตะงาน: โทรศัพท์ = จอการ์ด (c/[cardId]) · แท็บเล็ต = แผงขวา (ui/split ของกลาง)
//   TODO(K5c): ปุ่มค้นหา (Search.png) · TODO(K7): แถวที่เหลือของเมนู ⋯ (SysMenu.png · ตอนนี้มีแค่เปิดแบบเว็บ) · ปุ่มสร้างบอร์ด (NewBoard.png) — ซ่อนไว้จนกว่าจอปลายทางจะมี
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { SplitView } from "@/src/components/ui/split";
import { Text } from "@/src/components/ui/text";
import { kbLoadFail } from "@/src/features/kanban/api";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardSheets } from "@/src/features/kanban/cardSheets";
import { BoardList, Empty, InboxList, TaskList } from "@/src/features/kanban/HomeBody";
import type { InboxItem } from "@/src/features/kanban/home";
import { InboxSheet, QuickAddSheet } from "@/src/features/kanban/homeSheets";
import { UndoBar } from "@/src/features/kanban/sheets";
import { useKbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { CtaButton, KbLoadError, KbTabs, LIST_PAD, TOAST_BOTTOM } from "@/src/features/kanban/ui";
import { useCard } from "@/src/features/kanban/useCard";
import { useHome } from "@/src/features/kanban/useHome";
import { useLateFails } from "@/src/features/kanban/useLate";
import { MoreBtn, WebMenuSheet } from "@/src/features/kanban/WebMenu";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

type Tab = "tasks" | "inbox" | "boards";
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanHomeScreen() {
  const params = useLocalSearchParams<{ tab?: string; sys?: string }>();
  const { activeTenantId } = useAuth();
  const tab = one(params.tab);
  const sys = one(params.sys) || null;
  if (!activeTenantId) return null; // เปิดแอปมาที่นี่ตรง ๆ: รอรู้ร้านก่อน
  // ร้านใหม่/ระบบใหม่ = จอใหม่ทั้งชุด (ของร้านเดิมห้ามค้างบนจอ)
  return <Home key={`${activeTenantId}:${sys ?? ""}`} tenantId={activeTenantId} only={sys} first={tab === "inbox" || tab === "boards" ? tab : "tasks"} />;
}

function Home({ tenantId, only, first }: { tenantId: string; /** ระบบเดียวที่แสดง · null = ทุกระบบ */ only: string | null; first: Tab }) {
  const { c } = useTheme();
  const t = useKbT();
  const router = useRouter();
  const wide = useWideScreen();
  const [tab, setTab] = useState<Tab>(first);
  const [refreshing, setRefreshing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [item, setItem] = useState<{ item: InboxItem; place: boolean } | null>(null);
  const [open, setOpen] = useState<{ id: string; sys: string } | null>(null); // การ์ดในแผงขวา (แท็บเล็ต)
  const ctl = useHome({ tenantId, sys: only, beside: wide && !!open, counts: tab === "boards" });
  const card = useCard({ cardId: wide ? (open?.id ?? null) : null, sys: open?.sys ?? null, tenantId });
  const { data, focus } = ctl;
  useLekaaFabHidden(true);
  useFocusEffect(focus);
  useLateFails(tenantId, ctl.warn);

  // แท็บเล็ต: เปิดงานแรกให้เลยครั้งเดียว แผงขวาจะได้ไม่ว่าง
  const opened = useRef(false);
  const top = data.tasks?.[0];
  useEffect(() => {
    if (!wide || opened.current || tab !== "tasks" || !top) return;
    opened.current = true;
    setOpen({ id: top.id, sys: top.systemId });
  }, [wide, tab, top]);

  const refresh = async () => {
    setRefreshing(true);
    await ctl.load();
    setRefreshing(false);
  };
  const onOpen = useCallback(
    (x: { id: string; systemId: string }) => {
      opened.current = true;
      if (wide) setOpen({ id: x.id, sys: x.systemId });
      else router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: x.id, sys: x.systemId } });
    },
    [wide, router],
  );
  const onDone = useCallback((id: string) => ctl.store.toggle(id), [ctl.store]);
  const openAdd = () => {
    setAdding(true);
    void ctl.load(true); // ที่เก็บที่จำไว้อาจเพิ่งถูกเก็บเข้าคลัง
  };
  const canPlace = (x: InboxItem) => data.canAdd && !!data.boards?.some((b) => b.systemId === x.systemId && b.add === true);

  const noSystem = data.systems?.length === 0;
  const rows = data[tab];
  const failed = data.errors[tab];
  const cta = tab !== "boards" && data.canAdd && !(failed && !rows); // เปิดไม่สำเร็จ = เหลือปุ่ม "ลองใหม่" ปุ่มเดียว
  const sheetOpen = adding || menu || !!item || !!card.sheet;
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const pane = (
    <>
      <KbTopBar screen="home" title={t("title")} wide={wide} onBack={wide ? undefined : back} right={<MoreBtn screen="home" onPress={() => setMenu(true)} />} />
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
      <ScrollView
        key={tab}
        testID={`kanban.home.${tab}`}
        contentContainerStyle={[styles.page, { paddingBottom: cta ? LIST_PAD : 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={c.textMuted} />}
      >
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
            <Empty testID="kanban.boards.empty" icon="grid" title={t("noBoards")} sub={t("noBoardsSub")} />
          )
        ) : tab === "tasks" ? (
          <TaskList tasks={data.tasks!} now={ctl.now} openId={wide ? (open?.id ?? null) : null} onOpen={onOpen} onDone={onDone} />
        ) : tab === "inbox" ? (
          <InboxList items={data.inbox!} now={ctl.now} canPlace={canPlace} onOpen={(x) => setItem({ item: x, place: false })} onPlace={(x) => setItem({ item: x, place: true })} onDrop={(id) => ctl.store.dismiss(id)} />
        ) : (
          <BoardList data={data} onOpen={(b) => router.push({ pathname: "/kanban/b/[boardId]", params: { boardId: b.id, sys: b.systemId } })} />
        )}
      </ScrollView>
      {cta && !(wide && sheetOpen) ? (
        // แท็บเล็ต: แผ่นไม่เต็มจอ ปุ่มจะโผล่ข้าง ๆ ใต้ม่าน ⇒ ซ่อนระหว่างแผ่นเปิด
        <View style={styles.cta}>
          <CtaButton testID="kanban.home.add" icon="plus" label={t("quickAdd")} onPress={openAdd} />
        </View>
      ) : null}
      <UndoBar screen="home" bar={ctl.bar} canUndo onUndo={ctl.undo} onClose={() => ctl.closeBar()} wide={false} bottom={cta ? TOAST_BOTTOM : CTA_BOTTOM} />
    </>
  );
  const side = open ? (
    <CardBody key={open.id} ctl={card} wide onClose={() => setOpen(null)} />
  ) : (
    <View style={styles.side}>
      <Icon name="check-square" size={34} color={c.iconDim} />
      {tab === "tasks" ? <Text style={[styles.sideT, { color: c.textDim }]}>{t("pickTask")}</Text> : null}
    </View>
  );
  // ยังโหลดรายการระบบไม่ได้ = ใช้ตัวที่แตะเข้ามา (ทางถอยไปหน้าเว็บต้องใช้ได้เสมอ)
  const home = data.systems ? (data.systems[0]?.id ?? null) : only;
  const sys = open?.sys ?? home;
  return (
    <View style={styles.root}>
      <AiryScreen testID="kanban.home" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        {wide && !noSystem ? <SplitView testID="kanban.split" list={pane} detail={side} /> : pane}
      </AiryScreen>
      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <QuickAddSheet ctl={ctl} open={adding && data.canAdd} start={tab === "inbox" ? null : ctl.place} onClose={() => setAdding(false)} />
      <WebMenuSheet screen="home" open={menu} title={t("title")} systemId={home} onClose={() => setMenu(false)} />
      <InboxSheet ctl={ctl} open={item} canPlace={!!item && canPlace(item.item)} onClose={() => setItem(null)} />
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabsWide: { marginTop: -8 }, // แบบแท็บเล็ต: ห่างหัวจอ 6
  page: { flexGrow: 1, paddingHorizontal: 20 },
  cta: { position: "absolute", left: 20, right: 20, bottom: CTA_BOTTOM },
  side: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, padding: 24 },
  sideT: { fontSize: 16, lineHeight: 23, textAlign: "center" },
});
