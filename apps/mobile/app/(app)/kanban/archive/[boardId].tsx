// คลังเก็บของบอร์ด (K5c · แบบ Archive.png) — เปิดจากเมนู ⋯ ของบอร์ด
//   params: boardId · sys · แตะแถว = เปิดการ์ด (อ่านอย่างเดียว · แท็บเล็ต = แผงเลื่อนจากขวา) · กู้คืน = แถวหายทันที ล้มแล้วกลับมา (archiveStore.ts)
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { archiveApi, kbErrorText, kbLoadFail, newKey } from "@/src/features/kanban/api";
import { ArchiveStore, type ArchNotice } from "@/src/features/kanban/archiveStore";
import { emitRestored, onChanged } from "@/src/features/kanban/bus";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardPanel, useBarCol, useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { CardSheets } from "@/src/features/kanban/cardSheets";
import { whenText } from "@/src/features/kanban/due";
import { Empty, List } from "@/src/features/kanban/HomeBody";
import { TYPE_MS } from "@/src/features/kanban/lookup";
import { UndoBar } from "@/src/features/kanban/sheets";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { FindField, KbLoadError, KbTabs } from "@/src/features/kanban/ui";
import { useBarTimer, type Bar } from "@/src/features/kanban/useBoard";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
type Tab = "cards" | "columns";

export default function KanbanArchiveScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const boardId = one(params.boardId);
  const sys = one(params.sys);
  // เปิดจากเมนูของบอร์ดเท่านั้น — ไม่รู้ระบบ (ลิงก์ผิด) = ไปหน้าแรก
  useEffect(() => {
    if (activeTenantId && !sys) router.replace("/kanban");
  }, [activeTenantId, sys, router]);
  if (!activeTenantId || !sys) return null;
  return <Archive key={boardId} boardId={boardId} sys={sys} activeTenantId={activeTenantId} />;
}

function barOf(n: ArchNotice, t: KbT): Omit<Bar, "id"> {
  switch (n.kind) {
    case "cardBack":
      return { text: n.col ? t("cardBack", { col: n.col }) : t("cardBackAny") };
    case "columnBack":
      return { text: t("columnBackEnd") };
    case "denied":
      return { text: t("cannotRestore"), bad: true };
    case "failed":
      return { text: [kbErrorText(n.error), n.n > 1 ? t("unrestoredN", { n: n.n }) : ""].filter(Boolean).join(" · "), bad: true };
  }
}

function Archive({ boardId, sys, activeTenantId }: { boardId: string; sys: string; activeTenantId: string }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  const [tab, setTab] = useState<Tab>("cards");
  const [q, setQ] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const panel = useCardPanel<string>(); // การ์ดในแผงขวา (แท็บเล็ต)
  const open = panel.item;
  const col = useListCol(panel);
  const barCol = useBarCol(panel);
  const [bar, setBar] = useState<Bar | null>(null);
  const card = useCard({ cardId: wide ? open : null, sys, tenantId });
  const tRef = useRef(t);
  tRef.current = t;
  const say = (b: Omit<Bar, "id">) => setBar((old) => ({ ...b, id: (old?.id ?? 0) + 1 }));
  const put = useRef<(d: ArchiveStore["data"]) => void>(() => {});
  const [store] = useState(
    () =>
      new ArchiveStore({
        api: archiveApi({ tenantId, systemId: sys }, boardId),
        newKey,
        sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)),
        after: (ms, fn) => {
          const h = setTimeout(fn, ms);
          return () => clearTimeout(h);
        },
        onData: (d) => put.current(d),
        onNotice: (n) => say(barOf(n, tRef.current)),
        onWritten: () => emitRestored(boardId), // จอบอร์ดข้างหลัง + แผงการ์ดข้าง ๆ โหลดใหม่
      }),
  );
  const [data, setData] = useState(store.data);
  put.current = (d) => {
    setNow(Date.now());
    setData(d);
  };
  useLekaaFabHidden(true);
  useLateFails(tenantId, (text) => say({ text, bad: true }));
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useEffect(() => {
    store.setAlive(true);
    // กู้คืนจากแผงการ์ดข้าง ๆ (ข้ามที่เราประกาศเอง — แถวออกไปแล้ว)
    const off = onChanged("card", boardId, () => void store.refresh());
    return () => {
      off();
      store.setAlive(false);
    };
  }, [store, boardId]);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/kanban");
      else void store.load();
    }, [store, sameShop, router]),
  );
  if (!sameShop) return null;

  const { rows, can } = data;
  const n = (l: unknown[] | undefined) => (l?.length ? l.length : 0);
  const list = rows?.[tab];
  const refresh = async () => {
    setRefreshing(true);
    await store.load();
    setRefreshing(false);
  };
  const go = (id: string) => (wide ? panel.show(id) : router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, sys } }));
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban/b/[boardId]", params: { boardId, sys } }));
  const line = (at: string | null, more: string | null) => [at ? t("archivedOn", { d: whenText(at, now, lang, false) }) : null, more].filter(Boolean).join(" · ");

  const row = (id: string, i: number, n: number, title: string, sub: string, ok: boolean, restore: () => void, press?: () => void) => {
    const on = panel.open && open === id;
    const text = (
      <>
        <Text style={[styles.t, { color: c.text }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
          {sub}
        </Text>
      </>
    );
    return (
      <View key={id} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }, on && [{ backgroundColor: c.chip.bg }, i === 0 && styles.top, i === n - 1 && styles.bottom]]}>
        {press ? (
          <Pressable testID={`kanban.archive.open.${id}`} onPress={press} accessibilityRole="button" accessibilityHint={t("openHint")} style={styles.mid}>
            {text}
          </Pressable>
        ) : (
          <View style={styles.mid}>{text}</View>
        )}
        {ok ? (
          // op: cards.restore / columns.restore
          <Pressable testID={`kanban.archive.restore.${id}`} onPress={restore} accessibilityRole="button" accessibilityLabel={`${t("restore")} ${title}`} style={styles.backHit}>
            <View style={[styles.back, { backgroundColor: on ? c.surface : c.chip.bg }]}>
              <Text style={[styles.backT, { color: c.text }]}>{t("restore")}</Text>
            </View>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const pane = (
    <>
      <View style={col}>
        <KbTopBar screen="archive" title={t("archiveBox")} wide={wide} onBack={back} />
        <View style={styles.tabs}>
          <KbTabs
            testID="kanban.archive.tab"
            value={tab}
            onChange={setTab}
            tabs={[
              { key: "cards", label: n(rows?.cards) ? t("tabCardsN", { n: n(rows?.cards) }) : t("tabCards") },
              { key: "columns", label: n(rows?.columns) ? t("tabColumnsN", { n: n(rows?.columns) }) : t("tabColumns") },
            ]}
          />
        </View>
        <View style={styles.find}>
          <FindField
            testID="kanban.archive.find"
            label={t("findArchive")}
            value={q}
            onChange={(x) => {
              setQ(x);
              store.find(x, TYPE_MS);
            }}
          />
        </View>
      </View>
      <ScrollView testID="kanban.archive.list" style={styles.root} contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={c.textMuted} />}>
        <View style={[styles.page, col]}>
          {data.error !== null ? (
            <KbLoadError testID="kanban.archive.error" fail={kbLoadFail(data.error)} onRetry={() => void store.load()} />
          ) : !list ? (
            <Loading testID="kanban.archive.loading" />
          ) : !list.length ? (
            <Empty testID="kanban.archive.empty" icon="archive" title={t(data.q ? "noArchiveHit" : tab === "cards" ? "noArchive" : "noArchiveCol")} sub={!data.q && tab === "cards" ? t("noArchiveSub") : undefined} />
          ) : (
            <List>
              {tab === "cards"
                ? rows!.cards.map((x, i) => row(x.id, i, list.length, x.title, line(x.at, x.by), can.cards, () => store.restoreCard(x.id), () => go(x.id)))
                : rows!.columns.map((x, i) => row(x.id, i, list.length, x.name, line(x.at, t("cards", { n: x.cards })), can.columns, () => store.restoreColumn(x.id)))}
            </List>
          )}
        </View>
      </ScrollView>
      <Animated.View pointerEvents="box-none" style={[styles.over, wide ? null : styles.overPhone, barCol]}>
        <UndoBar screen="archive" bar={bar} canUndo={false} onUndo={() => {}} onClose={() => setBar(null)} wide={false} bottom={CTA_BOTTOM} />
      </Animated.View>
    </>
  );
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !panel.open }} />
      <AiryScreen testID="kanban.archive" topBar={wide ? <SecTopBar zone="systems" activePath={`/app/sys/${sys}`} showPlus={false} /> : undefined}>
        {pane}
        {wide && open ? (
          <CardPanel ctl={panel}>
            <CardBody key={open} ctl={card} wide onClose={panel.close} />
          </CardPanel>
        ) : null}
      </AiryScreen>
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabs: { marginTop: -8 }, // แบบ: ห่างหัวจอ 6
  find: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 12 },
  grow: { flexGrow: 1 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 100 },
  over: { position: "absolute", top: 0, bottom: 0 },
  overPhone: { left: 0, right: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingLeft: 16, paddingRight: 14 },
  top: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  bottom: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  mid: { flex: 1, minWidth: 0, minHeight: 61, justifyContent: "center", paddingVertical: 9 },
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  s: { fontSize: 14, lineHeight: 19.6 },
  backHit: { minHeight: 44, justifyContent: "center" },
  back: { height: 36, borderRadius: 10, paddingHorizontal: 12, justifyContent: "center" },
  backT: { fontSize: 16, lineHeight: 22 },
});
