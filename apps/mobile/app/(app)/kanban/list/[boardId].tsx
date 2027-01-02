// บอร์ดแบบรายการ (K6a · ListView.png · ListSelect.png) — เปิดจากเมนู ⋯ ของบอร์ด · ตัวกรองในจอและมุมมองที่บันทึกไว้ (K7h)
//   params: boardId · ?sys · ข้อมูลและการเขียนทั้งหมด = BoardStore ตัวเดียวกับจอบอร์ด (listView.ts แค่จัดกลุ่ม/เรียง)
//   แตะ = เปิดการ์ด (แท็บเล็ต = แผงเลื่อนจากขวา) · กดค้าง หรือเมนู ⋯ = เลือกหลายงาน แล้ว ย้าย / มอบหมาย / ติดป้าย / ตั้งวัน / ทำเสร็จ / เก็บ พร้อมย้อนกลับ (ครั้งละไม่เกิน data.maxMany)
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { Toggle } from "@/src/components/secretary/SettingRow";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { assignees, kbErrorText, kbLoadFail } from "@/src/features/kanban/api";
import { configOf, GAP_KEY, mayEditView, narrowWords, NO_NARROW, ViewClashError, ViewGoneError, webDiffers } from "@/src/features/kanban/boardViews";
import { useCardTemplates } from "@/src/features/kanban/cardTemplates";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardPanel, useBarCol, useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { CardSheets, Choice, H2 } from "@/src/features/kanban/cardSheets";
import type { Person } from "@/src/features/kanban/cardStore";
import { Empty } from "@/src/features/kanban/HomeBody";
import { FilterSheet, ViewAct, ViewSave } from "@/src/features/kanban/listFilter";
import { ListRows } from "@/src/features/kanban/ListRows";
import { becomesDone, linesOf, listSections, losesDone, pickActions, sameColumn, stillShown, type GroupBy, type PickAction, type SortBy } from "@/src/features/kanban/listView";
import { ManySheets, type ManyStep } from "@/src/features/kanban/manySheets";
import { isGhost } from "@/src/features/kanban/model";
import { personName } from "@/src/features/kanban/people";
import { fabShown, LIST_MAX } from "@/src/features/kanban/panel";
import { AddCardSheet, MoveSheet, UndoBar } from "@/src/features/kanban/sheets";
import { SHELVED_BAR, ShelfBars, ShelvedNote } from "@/src/features/kanban/Shelved";
import { useKbT, type KbKey } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { AddFab, KbLoadError, KbSheet, LIST_PAD, Opt, Pills, PlainIconBtn, TOAST_BOTTOM, useSheetPad } from "@/src/features/kanban/ui";
import { useBoard } from "@/src/features/kanban/useBoard";
import { useBoardViews, useMatching } from "@/src/features/kanban/useBoardViews";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useShelf } from "@/src/features/kanban/useShelf";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const GROUPS: [GroupBy, KbKey][] = [["column", "byColumn"], ["due", "byDue"], ["person", "byPerson"], ["none", "noGroup"]];
const SORTS: [SortBy, KbKey][] = [["due", "byDue"], ["board", "byBoard"]];
/** ความสูงโดยประมาณของแผ่นเลือก (หกแถว + หัว) — ใช้ตัดสินว่าแถวที่กดค้างจะถูกบังไหมก่อนแผ่นขึ้นจริง */
const BAR_GUESS = { phone: 430, tablet: 270 };
/** แผ่นเพิ่งขึ้นมาใต้นิ้ว: แตะที่ตั้งใจให้โดนแถวต้องไม่กลายเป็น "เก็บเข้าคลัง" */
const BAR_WAIT = 400;
const word = <K,>(l: [K, KbKey][], k: K) => l.find(([x]) => x === k)![1];

export default function KanbanListScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string }>();
  const { activeTenantId } = useAuth();
  const boardId = one(params.boardId);
  if (!activeTenantId || !boardId) return null;
  return <ListScreen key={boardId} boardId={boardId} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function ListScreen({ boardId, sys, activeTenantId }: { boardId: string; sys: string | null; activeTenantId: string }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const [tenantId] = useState(activeTenantId);
  const sameShop = tenantId === activeTenantId;
  const b = useBoard(boardId, sys, tenantId);
  const { data, load, store, people } = b;
  const [sheet, setSheet] = useState<"group" | "sort" | "menu" | "move" | "filter" | "view" | null>(null);
  const [picking, setPicking] = useState<ReadonlySet<string> | null>(null);
  const [many, setMany] = useState<ManyStep | null>(null); // แผ่นของการทำหลายใบ
  const [team, setTeam] = useState<Person[] | null>(null); // คนที่มอบงานได้ · null = ไม่มีแถวมอบหมาย
  const [addTo, setAddTo] = useState<string | null>(null);
  const [barH, setBarH] = useState(0); // ความสูงแผ่น "ทำกับ N งานที่เลือก"
  const panel = useCardPanel<string>();
  const open = panel.item;
  const col = useListCol(panel);
  const barCol = useBarCol(panel);
  const card = useCard({ cardId: wide ? open : null, sys: b.systemId, tenantId });
  useLekaaFabHidden(true);
  useLateFails(tenantId, b.warn);
  const shelf = useShelf({ tenantId, sys: b.systemId, list: false }); // บอร์ดถูกเก็บขณะเปิดอยู่ (เหมือนจอบอร์ด)
  const gone = data?.archived;
  const { user } = useAuth();
  const live = data && !gone ? b.systemId : null;
  const bv = useBoardViews({ tenantId, systemId: live, boardId, on: !!live });
  const { state: opts, setState: setOpts } = bv;
  const shut = !!gone;
  const { close: dropPanel } = panel;
  useEffect(() => {
    if (!shut) return;
    dropPanel();
    setPicking(null);
    setSheet(null);
    setMany(null);
    setAddTo(null);
  }, [shut, dropPanel]);
  useFocusEffect(
    useCallback(() => {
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

  const columns = useMemo(() => data?.columns ?? [], [data]);
  const now = data?.now ?? 0;
  // ตัวกรองคิดที่เซิร์ฟเวอร์ (คนที่สองของการ์ด คำในรายละเอียด) · ยังไม่รู้ผล = ไม่แสดงรายการ
  const { ids: only, error: filterError, retry: filterAgain, again: matchAgain } = useMatching({ tenantId, systemId: live, boardId, narrow: opts.narrow, stamp: now });
  const lines = useMemo(() => (only === null ? [] : linesOf(listSections(columns, opts, people, now, lang, only))), [columns, opts, people, now, lang, only]);
  const canPick = !!data && (data.bulk.many || data.bulk.drop);
  const picked = canPick ? picking : null; // สิทธิ์ถูกปิดกลางทาง = ออกจากโหมดเลือก
  const ids = useMemo(() => (picked ? stillShown(picked, lines) : []), [picked, lines]);
  const all = useMemo(() => lines.flatMap((x) => (x.kind === "row" && !isGhost(x.id) ? [x.id] : [])), [lines]);
  const actions = data ? pickActions(columns, ids, data.bulk, !!team?.length) : [];
  const { close: closePanel, show } = panel;

  const enter = useCallback(
    (id?: string) => {
      if (id && isGhost(id)) return;
      closePanel();
      setPicking(new Set(id ? [id] : []));
    },
    [closePanel],
  );
  const leave = useCallback(() => {
    setPicking(null);
    setSheet(null);
    setMany(null);
  }, []);
  const active = picked !== null;
  const press = useCallback(
    (id: string) => {
      if (isGhost(id)) return; // กำลังสร้างจากแม่แบบ ยังไม่มีใบจริงให้เปิด
      if (active)
        setPicking((p) => {
          const n = new Set(p);
          if (!n.delete(id)) n.add(id);
          return n;
        });
      else if (wide) show(id);
      else router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: id, ...(b.systemId ? { sys: b.systemId } : {}) } });
    },
    [active, wide, show, router, b.systemId],
  );
  const hold = useCallback((id: string) => enter(id), [enter]);
  // ปุ่มย้อนของ Android ออกจากโหมดเลือกก่อนออกจากจอ (แผ่นที่เปิดอยู่จัดการเอง)
  useFocusEffect(
    useCallback(() => {
      if (!active) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        leave();
        return true;
      });
      return () => sub.remove();
    }, [active, leave]),
  );
  useEffect(() => {
    if (picking && !canPick) setPicking(null);
  }, [picking, canPick]);
  // รายชื่อคน: ถามครั้งเดียวตอนเริ่มเลือก · อ่านไม่ได้ = ไม่มีแถว (ลองใหม่เมื่อเลือกครั้งหน้า)
  const asking = useRef(false);
  const { systemId } = b;
  useEffect(() => {
    if (!active || team || asking.current || !systemId) return;
    asking.current = true;
    assignees({ tenantId, systemId }, boardId).then(setTeam, () => void (asking.current = false)); // รุ่นก่อน (null) = ไม่ถามซ้ำ
  }, [active, team, systemId, tenantId, boardId]);
  const chips = useRef<ScrollView>(null);
  const rowW = useRef(0);
  const canCreate = !!data?.can.create && !gone && columns.length > 0;
  const templates = useCardTemplates({ tenantId, systemId: live, boardId, on: canCreate });
  if (!sameShop) return null;

  const { views, picked: view } = bv;
  const names = { person: (id: string) => people[id] ?? null, column: (id: string) => columns.find((x) => x.id === id)?.name ?? null };
  const said = (n: Partial<typeof opts.narrow>) => narrowWords({ ...NO_NARROW, ...n }, t, names).join(" · ");
  const filterWords = said(opts.narrow);
  // แถวป้ายเลื่อนข้าง: กรองอยู่ = เลื่อนให้เห็นป้ายกรองเต็มทุกครั้งที่ความกว้างของป้ายหรือของแถวเปลี่ยน (จอแคบ ป้ายสุดท้ายอยู่นอกจอ)
  const showFilter = () => {
    if (filterWords) chips.current?.scrollToEnd({ animated: false });
  };
  const rowSized = (w: number) => {
    if (rowW.current === w) return;
    rowW.current = w;
    showFilter();
  };
  // op: views.update — อ่านของจริงก่อน เปลี่ยนเฉพาะที่ปรับ · มีคนแก้ก่อน/ถูกลบ = ไม่เขียน บอก
  const updateView = async () => {
    const r = await bv.update();
    if (!r) return;
    const { name, error: e } = r;
    if (!e) b.tell(t(r.sent ? "viewUpdated" : "viewSame", { name }));
    else if (!r.away) b.warn(kbErrorText(e));
    else b.warn(e instanceof ViewClashError || e instanceof ViewGoneError ? t("viewLost", { name }) : `“${name}” · ${kbErrorText(e)}`); // อยู่มุมมองอื่นแล้ว: ต้องบอกว่าของมุมมองไหน
  };
  const differs = bv.seen ? webDiffers(bv.seen, columns.some((x) => x.cards.some((k) => k.mirror))) : [];
  const notes = [
    bv.gaps.length ? t("viewGaps", { x: bv.gaps.map((g) => t(GAP_KEY[g])).join(" · ") }) : "",
    differs.length ? t("viewWeb", { x: differs.map((k) => t(k === "mirror" ? "webMirror" : "webWords")).join(" · ") }) : "",
    view?.team && bv.seen?.group === "due" ? t("viewWebDue") : "",
  ].filter(Boolean);

  const act = (a: PickAction) => {
    if (a === "move") setSheet("move");
    else setMany({ step: a });
  };
  const ACTS: Record<PickAction, KbKey> = { move: "moveToColumn", assign: "assignMany", label: "addLabels", due: "setDueMany", done: "markDone", drop: "archive" };
  const max = data?.maxMany ?? 0;
  const tooMany = ids.length > max;
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban/b/[boardId]", params: { boardId, ...(b.systemId ? { sys: b.systemId } : {}) } }));
  const addCol = canCreate ? (columns.find((x) => x.id === addTo) ?? null) : null;
  const noRows = !lines.length;
  const showBar = active && ids.length > 0 && actions.length > 0 && !many && sheet !== "move";
  const fab = !active && fabShown({ canAdd: canCreate, panelOpen: panel.open, wide, sheetOpen: !!sheet || !!addCol || !!card.sheet });
  const chip = (id: "group" | "sort" | "narrow", label: string, on = false) => (
    <Pressable key={id} testID={`kanban.list.${id}`} onPress={() => setSheet(id === "narrow" ? "filter" : id)} accessibilityRole="button" style={styles.chipHit}>
      <View style={[styles.chip, { backgroundColor: on ? c.accent : c.chip.bg }]}>
        <Text style={[styles.chipT, { color: on ? c.onAccent : c.textDim }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
  const first = all.slice(0, max); // เลือกทั้งหมดได้เท่าที่ทำได้ในครั้งเดียว
  const everything = ids.length >= first.length;

  const pane = (
    <>
      <View style={col}>
        {active ? (
          <KbTopBar
            screen="list.pick"
            title={ids.length ? t("pickedN", { n: ids.length }) : t("pickNone")}
            wide={wide}
            cross
            onBack={leave}
            right={
              all.length ? (
                <Pressable testID="kanban.list.pick-all" onPress={() => setPicking(new Set(everything ? [] : first))} accessibilityRole="button" style={styles.allHit}>
                  <View style={[styles.all, { backgroundColor: c.chip.bg }]}>
                    <Text style={[styles.allT, { color: c.text }]}>{everything ? t("pickClear") : all.length > max ? t("pickFirst", { n: max }) : t("pickAll")}</Text>
                  </View>
                </Pressable>
              ) : undefined
            }
          />
        ) : (
          <KbTopBar
            screen="list"
            title={data?.name ?? ""}
            wide={wide}
            onBack={back}
            right={
              data && !gone ? (
                <>
                  <PlainIconBtn testID="kanban.list.filter" icon="search" label={t("searchTitle")} onPress={() => router.push({ pathname: "/kanban/search", params: b.systemId ? { sys: b.systemId, board: boardId, name: data.name } : {} })} />
                  <PlainIconBtn testID="kanban.list.menu" icon="more-horizontal" label={t("listMenu")} onPress={() => setSheet("menu")} />
                </>
              ) : undefined
            }
          />
        )}
        {active || !data || gone ? null : (
          <>
            {views?.length ? <Pills testID="kanban.list.view" value={view?.id ?? (bv.changed ? null : "all")} items={[{ key: "all", label: t("viewAll") }, ...views.map((v) => ({ key: v.id, label: v.name }))]} onChange={(k) => bv.use(views.find((v) => v.id === k) ?? null)} /> : null}
            <ScrollView ref={chips} testID="kanban.list.chips" horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={showFilter} onLayout={(e) => rowSized(e.nativeEvent.layout.width)} style={styles.chips} contentContainerStyle={styles.chipsIn}>
              {chip("group", t("groupBy", { x: t(word(GROUPS, opts.group)) }))}
              {chip("sort", t("sortBy", { x: t(word(SORTS, opts.sort)) }))}
              {chip("narrow", filterWords ? t("filterOn", { x: filterWords }) : t("filter"), !!filterWords)}
            </ScrollView>
            {notes.length ? (
              <Text testID="kanban.list.view-note" style={[styles.gaps, { color: c.textDim }]}>
                {notes.join("\n")}
              </Text>
            ) : null}
            {views && bv.changed ? (
              <View style={styles.acts}>
                <ViewAct testID="kanban.list.save-view" label={t("saveAsView")} onPress={() => setSheet("view")} />
                {view && mayEditView(view, data.role) ? <ViewAct testID="kanban.list.update-view" label={t(bv.saving ? "saving" : "updateView")} off={bv.saving} onPress={() => void updateView()} /> : null}
              </View>
            ) : null}
          </>
        )}
      </View>
      {!data ? (
        <View style={styles.state}>{b.error ? <KbLoadError testID="kanban.list.load-error" fail={b.error} onRetry={() => void load()} /> : <Loading testID="kanban.list.loading" />}</View>
      ) : gone ? (
        <View style={[styles.root, col]}>
          <ShelvedNote board={{ id: boardId, name: data.name, systemId: b.systemId ?? "" }} restore={gone.restore} ctl={shelf} onRefresh={() => load()} />
        </View>
      ) : only === null ? (
        <View style={styles.state}>{filterError ? <KbLoadError testID="kanban.list.filter-error" fail={kbLoadFail(filterError)} onRetry={filterAgain} /> : <Loading testID="kanban.list.filtering" />}</View>
      ) : (
        <ListRows
          screen="list"
          lines={lines}
          col={col}
          openId={panel.open ? open : null}
          picked={picked}
          bottom={showBar ? barH + 20 : canCreate ? LIST_PAD : 32}
          refreshing={b.refreshing}
          onRefresh={() => void b.refresh()}
          onPress={press}
          onHold={canPick ? hold : undefined}
          cover={wide ? BAR_GUESS.tablet : BAR_GUESS.phone}
          footer={canPick && !active ? <Text style={[styles.note, { color: c.textDim }]}>{t("pickHint")}</Text> : null}
          empty={only ? <Empty testID="kanban.list.no-match" icon="search" title={t("noMatch")} sub={t("noMatchSub")} /> : <Empty testID="kanban.list.empty" title={t(opts.done ? "listEmptyDone" : "listEmpty")} sub={opts.done ? undefined : t("listEmptySub")} />}
        />
      )}
      {fab ? <AddFab testID="kanban.list.add" label={t("addCard")} onPress={() => setAddTo((columns.find((x) => !x.isDoneColumn) ?? columns[0]!).id)} /> : null}
      {showBar ? <PickBar title={t("withPicked", { n: ids.length })} note={tooMany ? t("overMany", { n: max, left: ids.length - max }) : null} rows={tooMany ? [] : actions.map((a) => ({ id: a, title: t(ACTS[a]), go: a !== "done" && a !== "drop", press: () => act(a) }))} onHeight={setBarH} /> : null}
      <Animated.View pointerEvents="box-none" style={[styles.over, wide ? null : styles.overPhone, barCol]}>
        <ShelfBars ctl={shelf} bottom={fab ? TOAST_BOTTOM : gone ? SHELVED_BAR : CTA_BOTTOM} onOpen={() => {}}>
          <UndoBar stacked screen="list" bar={active ? null : b.bar} canUndo={!gone} onUndo={b.undo} onClose={b.closeBar} wide={false} bottom={0} />
        </ShelfBars>
      </Animated.View>
    </>
  );
  const close = () => setSheet(null);
  // "เฉพาะงานเสร็จ" (จากมุมมอง) ปิดแสดงงานเสร็จ = กลับไปแสดงงานค้าง
  const flipDone = () => setOpts({ ...opts, done: !opts.done, narrow: { ...opts.narrow, doneOnly: false } });
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !panel.open && !active }} />
      <AiryScreen testID="kanban.list" topBar={wide ? <SecTopBar zone="systems" activePath={b.systemId ? `/app/sys/${b.systemId}` : null} showPlus={false} /> : undefined}>
        {pane}
        {wide && open ? (
          <CardPanel ctl={panel}>
            <CardBody key={open} ctl={card} wide onClose={panel.close} />
          </CardPanel>
        ) : null}
      </AiryScreen>
      <KbSheet visible={sheet === "group" || sheet === "sort"} testID="kanban.list.sheet" onClose={close}>
        <H2>{t(sheet === "sort" ? "sortTitle" : "groupTitle")}</H2>
        {(sheet === "sort" ? SORTS : GROUPS).map(([k, label], i) => (
          <Choice
            key={k}
            testID={`kanban.list.${sheet}.${k}`}
            first={i === 0}
            on={(sheet === "sort" ? opts.sort : opts.group) === k}
            lead={null}
            title={t(label)}
            onPress={() => {
              setOpts({ ...opts, [sheet as string]: k });
              close();
            }}
          />
        ))}
      </KbSheet>
      <KbSheet visible={sheet === "menu"} testID="kanban.list.menu-sheet" onClose={close}>
        <H2>{data?.name ?? ""}</H2>
        <ScrollView style={styles.menu} showsVerticalScrollIndicator={false}>
          {canPick && !noRows ? <Opt testID="kanban.list.menu.pick" first title={t("pickMany")} onPress={() => (close(), enter())} /> : null}
          <Opt testID="kanban.list.menu.done" first={!canPick || noRows} title={t("showDone")} right={<Toggle testID="kanban.list.menu.done-switch" label={t("showDone")} value={opts.done} onChange={flipDone} />} onPress={flipDone} />
          {views?.length ? <Opt testID="kanban.list.menu.views" first={false} title={t("manageViews")} go onPress={() => (close(), router.push({ pathname: "/kanban/views/[boardId]", params: { boardId, sys: b.systemId ?? "" } }))} /> : null}
          <Opt testID="kanban.list.menu.summary" first={false} title={t("viewSummary")} go onPress={() => (close(), router.push({ pathname: "/kanban/summary/[boardId]", params: { boardId, ...(b.systemId ? { sys: b.systemId } : {}) } }))} />
        </ScrollView>
      </KbSheet>
      <FilterSheet
        open={sheet === "filter"}
        narrow={opts.narrow}
        words={{ who: said({ who: opts.narrow.who }), label: said({ label: opts.narrow.label }), column: said({ column: opts.narrow.column }) }}
        scope={live ? { tenantId, systemId: live } : null}
        boardId={boardId}
        columns={columns}
        me={user ? { userId: user.id, name: personName(user.name, user.id) } : null}
        onChange={(narrow) => setOpts({ ...opts, narrow })}
        onClose={close}
      />
      <KbSheet visible={sheet === "view" && !!views} testID="kanban.list.view-sheet" onClose={close}>
        {/* op: views.create */}
        <ViewSave team={data?.role === "ADMIN"} words={[t("groupBy", { x: t(word(GROUPS, opts.group)) }), t("sortBy", { x: t(word(SORTS, opts.sort)) }), filterWords ? t("filterOn", { x: filterWords }) : "", opts.done && !opts.narrow.doneOnly ? t("withDone") : ""].filter(Boolean).join(" · ")} onSave={(name, team) => bv.create(name, team, configOf(opts))} onClose={close} onLate={b.fail} />
      </KbSheet>
      <MoveSheet
        open={sheet === "move" && active}
        title={t("nCards", { n: ids.length })}
        columnId={sameColumn(columns, ids)}
        columns={columns}
        onClose={close}
        onPick={(to) => {
          // เข้าคอลัมน์งานเสร็จ = ผลเดียวกับ "ทำเสร็จ" ถามเหมือนกัน
          if (becomesDone(columns, ids, to)) {
            setSheet(null);
            setMany({ step: "done", to });
            return;
          }
          const n = losesDone(columns, ids, to);
          if (n) {
            setSheet(null);
            setMany({ step: "moveDone", to, n });
            return;
          }
          store.moveMany(ids, to); // op: cards.bulk
          leave();
        }}
      />
      {data && b.systemId ? <ManySheets open={active ? many : null} ids={ids} data={data} store={store} scope={{ tenantId, systemId: b.systemId }} boardId={boardId} team={team ?? []} onBack={() => setMany(null)} onDone={leave} /> : null}
      <AddCardSheet open={!!addCol} column={addCol} columns={columns} onColumn={setAddTo} onClose={() => setAddTo(null)} onSubmit={(col2, title, key) => b.addCard(col2, title, key).then(matchAgain)} onLateError={b.fail} templates={templates} onTemplate={b.fromTemplate} />
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

/** แผ่น "ทำกับ N งานที่เลือก" — ไม่มีม่าน รายการข้างหลังยังแตะเลือกต่อได้ · แท็บเล็ต = สองช่องต่อแถว (จอแนวนอนเตี้ย หกแถวบังรายการเกินครึ่ง) */
function PickBar({ title, note, rows, onHeight }: { title: string; /** เลือกเกินที่ทำได้ในครั้งเดียว */ note: string | null; rows: { id: string; title: string; go: boolean; press: () => void }[]; onHeight: (h: number) => void }) {
  const { c } = useTheme();
  const wide = useWideScreen();
  const pad = useSheetPad();
  const [born] = useState(() => Date.now());
  const tap = (run: () => void) => () => {
    if (Date.now() - born > BAR_WAIT) run();
  };
  return (
    <View pointerEvents="box-none" style={styles.barBox}>
      <View testID="kanban.list.actions" onLayout={(e) => onHeight(e.nativeEvent.layout.height)} style={[styles.bar, wide && styles.barWide, { backgroundColor: c.surface, paddingBottom: pad }, shadow(c.topPanel.lift)]}>
        <View style={[styles.grab, { backgroundColor: c.sheet.grab }]} />
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[styles.barT, { color: c.text }]}>
          {title}
        </Text>
        {note ? (
          <Text testID="kanban.list.over" accessibilityLiveRegion="polite" style={[styles.over50, { color: c.text }]}>
            {note}
          </Text>
        ) : null}
        <View style={wide && styles.two}>
          {rows.map((x, i) => (
            <View key={x.id} style={wide && styles.half}>
              <Opt testID={`kanban.list.do.${x.id}`} first={i < (wide ? 2 : 1)} title={x.title} go={x.go} onPress={tap(x.press)} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  chips: { flexGrow: 0, marginTop: 11, marginBottom: 5 },
  chipsIn: { paddingHorizontal: 20, gap: 8 },
  gaps: { fontSize: 16, lineHeight: 23, paddingHorizontal: 20, paddingTop: 2, paddingBottom: 4 },
  acts: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 20, marginTop: -4 },
  chipHit: { paddingVertical: 3, maxWidth: 300 },
  chip: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  chipT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  allHit: { height: 44, justifyContent: "center" },
  all: { minHeight: 36, borderRadius: 10, paddingHorizontal: 12, justifyContent: "center" },
  allT: { fontSize: 16, lineHeight: 22 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 12 },
  menu: { flexGrow: 0, flexShrink: 1 },
  over: { position: "absolute", top: 0, bottom: 0 },
  overPhone: { left: 0, right: 0 },
  barBox: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center" },
  bar: { width: "100%", borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, paddingHorizontal: 20 },
  barWide: { maxWidth: LIST_MAX }, // กว้างเท่ารายการ
  two: { flexDirection: "row", flexWrap: "wrap", columnGap: 32 },
  half: { width: "47%" },
  over50: { fontSize: 16, lineHeight: 23, paddingBottom: 14 },
  barT: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  grab: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginBottom: 12 },
});
