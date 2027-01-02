// ภาพรวมทุกบอร์ด (K6a · Overview.png) — เปิดจากเมนู ⋯ ของหน้าแรก · ?sys = เฉพาะระบบบอร์ดงานนั้น
//   ตัวเลข + งานเลยกำหนด + งานครบวันนี้ ของทุกบอร์ดที่คนนี้เห็น (op: overview) · ปุ่มกรอง = บอร์ด คน และมุมมองที่บันทึกไว้
//   "บันทึกมุมมองนี้" ขึ้นเมื่อมีตัวกรองที่ยังไม่ได้บันทึก — ไม่มีตัวกรอง = ไม่มีอะไรให้บันทึก
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { kanbanSystems, kbErrorText, kbLoadFail, newKey, readOverview, viewsApi } from "@/src/features/kanban/api";
import { NameStep } from "@/src/features/kanban/boardSheets";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardPanel, useBarCol, useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { CardSheets, Choice, H2 } from "@/src/features/kanban/cardSheets";
import { Empty, Sec } from "@/src/features/kanban/HomeBody";
import { ListRows } from "@/src/features/kanban/ListRows";
import { linesOf } from "@/src/features/kanban/listView";
import { Lookup, type Look } from "@/src/features/kanban/lookup";
import { Kpis } from "@/src/features/kanban/Numbers";
import { OV_ALL, ovBlank, overviewSections, runOverview, SavedViews, type OvBoard, type OvData, type OvFilter, type SavedView, type ViewsNotice } from "@/src/features/kanban/overview";
import { PersonFilter } from "@/src/features/kanban/pickPerson";
import { UndoBar } from "@/src/features/kanban/sheets";
import { personName } from "@/src/features/kanban/people";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { CtaButton, CTA_H, KbLoadError, KbSheet, Opt, Pills, PlainIconBtn } from "@/src/features/kanban/ui";
import { useBarTimer, type Bar } from "@/src/features/kanban/useBoard";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useLookAgain } from "@/src/features/kanban/useLookAgain";
import { systemsShown } from "@/src/features/kanban/wire";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanOverviewScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null;
  return <Overview key={activeTenantId} tenantId={activeTenantId} only={one(params.sys) || null} />;
}

function barOf(n: ViewsNotice, t: KbT): Omit<Bar<SavedView>, "id"> {
  switch (n.kind) {
    case "saved":
      return { text: t("viewSaved", { name: n.view.name }) };
    case "dropped":
      return { text: t("viewDropped", { name: n.view.name }), undo: n.view };
    case "back":
      return { text: t("backAgain") };
    case "failed":
      return { text: kbErrorText(n.error), bad: true };
  }
}

function Overview({ tenantId, only }: { tenantId: string; only: string | null }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [f, setF] = useState<OvFilter>(OV_ALL);
  const [st, setSt] = useState<Look<OvFilter, OvData>>({ q: null, busy: false, result: null, error: null });
  const [views, setViews] = useState<SavedView[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<"filter" | "board" | "person" | "name" | null>(null);
  const [bar, setBar] = useState<Bar<SavedView> | null>(null);
  const panel = useCardPanel<{ id: string; sys: string }>();
  const open = panel.item;
  const col = useListCol(panel);
  const barCol = useBarCol(panel);
  const card = useCard({ cardId: wide ? (open?.id ?? null) : null, sys: open?.sys ?? null, tenantId });
  const systems = useRef<{ id: string }[] | null>(null);
  /** บอร์ดที่เห็นได้ต่อระบบ (เลือกบอร์ดแล้วคำตอบมีแค่ระบบนั้น ตัวเลือกอื่นต้องไม่หาย) */
  const boards = useRef(new Map<string, OvBoard>());
  const tRef = useRef(t);
  tRef.current = t;
  const say = useCallback((b: Omit<Bar<SavedView>, "id">) => setBar((old) => ({ ...b, id: (old?.id ?? 0) + 1 })), []);
  const getSystems = useCallback(async () => (systems.current ??= systemsShown(await kanbanSystems(tenantId), only)), [tenantId, only]);
  const [look] = useState(
    () =>
      new Lookup<OvFilter, OvData>({
        after: (ms, fn) => {
          const h = setTimeout(fn, ms);
          return () => clearTimeout(h);
        },
        run: async (q, stop) => runOverview(await getSystems(), q, (systemId, query) => readOverview({ tenantId, systemId }, query, stop)),
        onState: (s) => {
          for (const b of s.result?.boards ?? []) boards.current.set(b.id, b);
          setNow(Date.now());
          setSt(s);
        },
      }),
  );
  const [saved] = useState(() => new SavedViews({ api: viewsApi(tenantId), newKey, sleep: (ms) => new Promise((ok) => setTimeout(ok, ms)), onData: setViews, onNotice: (n) => say(barOf(n, tRef.current)) }));
  useLekaaFabHidden(true);
  useLateFails(tenantId, (text) => say({ text, bad: true }));
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useEffect(() => {
    saved.setAlive(true);
    return () => {
      look.cancel();
      saved.setAlive(false);
    };
  }, [look, saved]);
  const readViews = useCallback(() => void getSystems().then((l) => saved.load(l), () => {}), [getSystems, saved]);
  useFocusEffect(
    useCallback(() => {
      if (look.state.q === null) look.ask(OV_ALL);
      else void look.again();
      readViews();
      // เปิดค้างข้ามคืน: "ครบกำหนดวันนี้" ต้องเป็นของวันนี้
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void look.again();
      });
      return () => sub.remove();
    }, [look, readViews]),
  );
  useLookAgain(look);

  const apply = (next: OvFilter) => {
    setSheet(null);
    setF(next);
    look.ask(next);
  };
  const refresh = async () => {
    setRefreshing(true);
    readViews();
    if (look.state.error !== null) look.ask(f);
    else await look.again();
    setRefreshing(false);
  };
  const { result } = st;
  const lines = useMemo(() => (result ? linesOf(overviewSections(result, now, lang)) : []), [result, now, lang]);
  const sysOf = useRef(new Map<string, string>());
  sysOf.current = new Map([...(result?.lateRows ?? []), ...(result?.todayRows ?? [])].map((r) => [r.id, r.systemId]));
  const { show } = panel;
  const press = useCallback(
    (id: string) => {
      const sys = sysOf.current.get(id);
      if (!sys) return;
      if (wide) show({ id, sys });
      else router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, sys } });
    },
    [wide, show, router],
  );
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban", params: only ? { sys: only } : {} }));
  const mine = { who: "me" as const };
  const whoName = f.who === "me" ? t("mine") : f.who?.name;
  // มุมมองที่บันทึกไว้ = ป้ายที่เลือกอยู่ในแถวป้าย (รายการเพิ่งอ่านไม่ได้ = ชิปตามชื่อ ยังเอาออกได้)
  const chips = f.view && views?.some((v) => v.id === f.view!.id) ? [] : f.view ? [{ id: "view", label: f.view.name, off: OV_ALL }] : [...(f.board ? [{ id: "board", label: f.board.name, off: { who: f.who, board: null } }] : []), ...(f.who ? [{ id: "person", label: whoName!, off: { who: null, board: f.board } }] : [])];
  const canSave = views !== null && !f.view && !ovBlank(f) && !panel.open && !sheet && !st.result?.gone;
  const saveAt = f.board?.systemId ?? systems.current?.[0]?.id;
  const shown = result ? result.lateRows.length + result.todayRows.length : 0;
  const total = result ? result.late + result.today : 0;
  const allBoards = [...boards.current.values()];

  const pane = (
    <>
      <View style={col}>
        <KbTopBar screen="overview" title={t("overviewTitle")} wide={wide} onBack={back} right={<PlainIconBtn testID="kanban.overview.filter" icon="filter-lines" label={t("filter")} onPress={() => setSheet("filter")} />} />
        {views?.length ? (
          <View style={styles.views}>
            <Pills testID="kanban.overview.saved" value={f.view?.id ?? (ovBlank(f) ? "all" : null)} items={[{ key: "all", label: t("viewAll") }, ...views.map((v) => ({ key: v.id, label: v.name }))]} onChange={(k) => apply(views.find((v) => v.id === k)?.filter ?? OV_ALL)} />
          </View>
        ) : null}
        {chips.length ? (
          <View style={styles.chips}>
            {chips.map((x) => (
              <Pressable key={x.id} testID={`kanban.overview.chip.${x.id}`} onPress={() => apply(x.off)} accessibilityRole="button" accessibilityLabel={t("removeFilter", { x: x.label })} style={styles.chipHit}>
                <View style={[styles.chip, { backgroundColor: c.accent }]}>
                  <Text style={[styles.chipT, { color: c.onAccent }]} numberOfLines={1}>
                    {x.label}
                  </Text>
                  <Icon name="x" size={16} color={c.onAccent} />
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      {!result ? (
        <View style={styles.state}>{st.error !== null ? <KbLoadError testID="kanban.overview.error" fail={kbLoadFail(st.error)} onRetry={() => look.ask(f)} /> : <Loading testID="kanban.overview.loading" />}</View>
      ) : (
        <ListRows
          screen="overview"
          lines={lines}
          col={col}
          openId={panel.open ? (open?.id ?? null) : null}
          picked={null}
          bottom={canSave ? CTA_BOTTOM + CTA_H + 20 : 32}
          refreshing={refreshing}
          onRefresh={() => void refresh()}
          onPress={press}
          header={result.gone ? null : (
            <Kpis
              screen="overview"
              items={[
                { id: "open", n: result.open, label: t(ovBlank(f) ? "kpiAllOpen" : "kpiOpenHere") },
                { id: "late", n: result.late, label: t("overdue"), late: true },
              ]}
            />
          )}
          footer={result.more ? <Text style={[styles.note, { color: c.textDim }]}>{t("overviewMore", { n: shown, total })}</Text> : null}
          empty={result.gone ? <Empty testID="kanban.overview.gone" icon="grid" title={t("boardGone")} sub={t("boardGoneSub")} /> : <Empty testID="kanban.overview.empty" title={t("overviewClear")} sub={t("overviewClearSub")} />}
        />
      )}
      <Animated.View pointerEvents="box-none" style={[styles.over, wide ? null : styles.overPhone, barCol]}>
        {canSave && !bar && saveAt ? (
          <View style={styles.save}>
            <CtaButton quiet testID="kanban.overview.save" label={t("saveView")} onPress={() => setSheet("name")} />
          </View>
        ) : null}
        <UndoBar
          screen="overview"
          bar={bar}
          canUndo
          onUndo={() => {
            if (bar?.undo) saved.back(bar.undo); // op: views.system.create
            setBar(null);
          }}
          onClose={() => setBar(null)}
          wide={false}
          bottom={CTA_BOTTOM}
        />
      </Animated.View>
    </>
  );
  const sys = open?.sys ?? only ?? systems.current?.[0]?.id;
  const close = () => setSheet(null);
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !panel.open }} />
      <AiryScreen testID="kanban.overview" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        {pane}
        {wide && open ? (
          <CardPanel ctl={panel}>
            <CardBody key={open.id} ctl={card} wide onClose={panel.close} />
          </CardPanel>
        ) : null}
      </AiryScreen>
      <KbSheet visible={sheet !== null} testID="kanban.overview.sheet" onClose={close} onBack={() => (sheet === "board" || sheet === "person" ? setSheet("filter") : close())}>
        {sheet === "filter" ? (
          <>
            <H2>{t("filter")}</H2>
            <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
              <Opt testID="kanban.overview.pick-board" first title={t("boardWord")} right={<Value text={f.view ? "" : (f.board?.name ?? t("allBoards"))} />} go onPress={() => setSheet("board")} />
              <Opt testID="kanban.overview.pick-person" first={false} title={t("people")} right={<Value text={f.view ? "" : (whoName ?? t("anyPerson"))} />} go onPress={() => setSheet("person")} />
              {views?.length ? (
                <>
                  <Sec title={t("savedViews")} />
                  {views.map((v, i) => (
                    <View key={v.id} style={styles.viewRow}>
                      <View style={styles.root}>
                        <Opt testID={`kanban.overview.view.${v.id}`} first={i === 0} title={v.name} onPress={() => apply(v.filter)} />
                      </View>
                      {v.mine ? (
                        // op: views.delete
                        <PlainIconBtn
                          testID={`kanban.overview.drop.${v.id}`}
                          icon="trash-2"
                          label={t("dropView", { name: v.name })}
                          onPress={() => {
                            saved.drop(v);
                            if (f.view?.id === v.id) apply(OV_ALL);
                            else close();
                          }}
                        />
                      ) : null}
                    </View>
                  ))}
                </>
              ) : null}
            </ScrollView>
          </>
        ) : sheet === "board" ? (
          <>
            <H2>{t("boardWord")}</H2>
            <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
              <Choice testID="kanban.overview.board.any" first on={!f.board} lead={null} title={t("allBoards")} onPress={() => apply({ who: f.view ? null : f.who, board: null })} />
              {allBoards.map((b) => (
                <Choice key={b.id} testID={`kanban.overview.board.${b.id}`} first={false} on={f.board?.id === b.id} lead={null} title={b.name} onPress={() => apply({ who: f.view ? null : f.who, board: b })} />
              ))}
            </ScrollView>
          </>
        ) : sheet === "person" ? (
          <PersonFilter screen="overview" board={f.view ? null : f.board} tenantId={tenantId} getSystems={getSystems} me={user ? { userId: user.id, name: personName(user.name, user.id) } : null} value={f.who} mine={() => apply({ ...mine, board: f.view ? null : f.board })} onPick={(who) => apply({ who, board: f.view ? null : f.board })} />
        ) : sheet === "name" && saveAt ? (
          // op: views.system.create
          <NameStep
            title={t("saveView")}
            initial=""
            placeholder={t("viewName")}
            max={60}
            onSave={async (name, key) => {
              const v = await saved.save(saveAt, name, f, key);
              setF((now2) => (now2 === f ? { ...f, view: { id: v.id, name: v.name } } : now2));
            }}
            onBack={close}
            onDone={close}
            onLate={(e) => say({ text: kbErrorText(e), bad: true })}
          />
        ) : null}
      </KbSheet>
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

function Value({ text }: { text: string }) {
  const { c } = useTheme();
  return (
    <Text style={[styles.val, { color: c.textDim }]} numberOfLines={1}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  views: { paddingBottom: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 2, paddingHorizontal: 20, paddingTop: 5 },
  chipHit: { paddingVertical: 3, maxWidth: "100%" },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 14, paddingVertical: 9, paddingLeft: 14, paddingRight: 10 },
  chipT: { flexShrink: 1, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 14 },
  over: { position: "absolute", top: 0, bottom: 0 },
  overPhone: { left: 0, right: 0 },
  save: { position: "absolute", left: 20, right: 20, bottom: CTA_BOTTOM },
  sheetList: { flexGrow: 0, flexShrink: 1 },
  viewRow: { flexDirection: "row", alignItems: "center" },
  val: { flexShrink: 1, maxWidth: "60%", fontSize: 15, lineHeight: 21 },
});
