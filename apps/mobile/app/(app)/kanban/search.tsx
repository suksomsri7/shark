// ค้นหาและกรองงานข้ามบอร์ด (K5c · แบบ Search.png) — เปิดจากหน้าแรกและจอบอร์ด
//   พิมพ์ = หน่วง 350 มิลลิวินาที · แตะตัวกรอง = ถามทันที · คำขอเก่าถูกยกเลิก ผลเก่าไม่ทับผลใหม่ (lookup.ts)
//   ?sys = เฉพาะระบบบอร์ดงานนั้น (ทุกบอร์ดข้างใน · ร้านหนึ่งมีได้หลายระบบ) · ?board&name = มาจากจอบอร์ด: ค้นในบอร์ดนั้นก่อน แตะชิปชื่อบอร์ด = ค้นทุกบอร์ด (ต้องเป็นเซิร์ฟเวอร์ที่กรองด้วย id บอร์ดได้)
//   แตะผล: โทรศัพท์ = จอการ์ด · แท็บเล็ต = แผงเลื่อนจากขวา · ไม่มี "บันทึกตัวกรอง" (ยังไม่ทำ)
import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { kanbanApi, kanbanSystems, kbLoadFail, searchById, type KbLabel } from "@/src/features/kanban/api";
import { onChanged } from "@/src/features/kanban/bus";
import { Avatar, CardBody } from "@/src/features/kanban/CardBody";
import { CardPanel, useCardPanel, useListCol } from "@/src/features/kanban/CardPanel";
import { CardSheets, Choice, H2, merge, SheetWait, useSheetLoad, type Picked } from "@/src/features/kanban/cardSheets";
import type { Person } from "@/src/features/kanban/cardStore";
import { dotColor } from "@/src/features/kanban/colors";
import { dueChip } from "@/src/features/kanban/due";
import { Chip, Empty, List, Sec } from "@/src/features/kanban/HomeBody";
import { taskChip } from "@/src/features/kanban/home";
import { Lookup, TYPE_MS, type Look } from "@/src/features/kanban/lookup";
import { isBlank, mergeLabels, NO_FILTER, limitedTo, runSearch, scopeWords, type Filters, type Found, type Hit } from "@/src/features/kanban/search";
import { UndoBar } from "@/src/features/kanban/sheets";
import { useKbT } from "@/src/features/kanban/strings";
import { systemsShown } from "@/src/features/kanban/wire";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { FindField, KbLoadError, KbSheet } from "@/src/features/kanban/ui";
import { useBarTimer, type Bar } from "@/src/features/kanban/useBoard";
import { useCard } from "@/src/features/kanban/useCard";
import { useLateFails } from "@/src/features/kanban/useLate";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { dayOfIso, dayOfMs } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanSearchScreen() {
  const params = useLocalSearchParams<{ sys?: string; board?: string; name?: string }>();
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null;
  const board = one(params.board);
  return <Search key={activeTenantId} tenantId={activeTenantId} only={one(params.sys) || null} here={board ? { id: board, name: one(params.name) } : null} />;
}

/** ทีละไม่กี่บอร์ด — ร้านที่มีหลายสิบบอร์ดไม่ยิงพร้อมกันหมด */
async function eachBoard<T>(items: readonly T[], run: (x: T) => Promise<void>): Promise<void> {
  const todo = [...items];
  const worker = async () => {
    for (let x = todo.shift(); x !== undefined; x = todo.shift()) await run(x);
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}

function Search({ tenantId, only, here: from }: { tenantId: string; only: string | null; here: Filters["board"] }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [here] = useState(() => (from && searchById() ? from : null));
  const [f, setF] = useState<Filters>({ ...NO_FILTER, board: here });
  const [st, setSt] = useState<Look<Filters, Found>>({ q: null, busy: false, result: null, error: null });
  const [now, setNow] = useState(() => Date.now());
  const [sheet, setSheet] = useState<"label" | "person" | null>(null);
  const panel = useCardPanel<{ id: string; sys: string }>(); // การ์ดในแผงขวา (แท็บเล็ต)
  const open = panel.item;
  const col = useListCol(panel);
  const [bar, setBar] = useState<Bar | null>(null);
  const card = useCard({ cardId: wide ? (open?.id ?? null) : null, sys: open?.sys ?? null, tenantId });
  const systems = useRef<Awaited<ReturnType<typeof kanbanSystems>> | null>(null);
  const [limit, setLimit] = useState<string | null>(null); // ชื่อระบบที่ค้นอยู่ เมื่อร้านมีระบบอื่นที่ไม่ได้ค้น
  const getSystems = async () => {
    if (systems.current) return systems.current;
    const all = await kanbanSystems(tenantId);
    systems.current = systemsShown(all, only);
    setLimit(limitedTo(all, systems.current));
    return systems.current;
  };
  const [look] = useState(
    () =>
      new Lookup<Filters, Found>({
        after: (ms, fn) => {
          const h = setTimeout(fn, ms);
          return () => clearTimeout(h);
        },
        run: async (q, stop) => runSearch(await getSystems(), q, (systemId, query) => kanbanApi.search({ tenantId, systemId }, query, stop), searchById),
        onState: (s) => {
          setNow(Date.now());
          setSt(s);
        },
      }),
  );
  useLekaaFabHidden(true);
  useLateFails(tenantId, (text) => setBar((b) => ({ text, bad: true, id: (b?.id ?? 0) + 1 })));
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useEffect(() => () => look.cancel(), [look]);
  // กลับมาจากจอการ์ด: งานอาจเปลี่ยนไปแล้ว
  useFocusEffect(useCallback(() => void look.again(), [look]));
  // แก้ในแผงการ์ดข้าง ๆ (แท็บเล็ต)
  useEffect(() => onChanged("card", null, () => void look.again()), [look]);

  const apply = (next: Filters, delay = 0) => {
    setF(next);
    if (isBlank(next)) look.clear();
    else look.ask(next, delay);
  };
  const tap = (next: Partial<Filters>) => {
    setSheet(null);
    apply({ ...f, ...next });
  };
  const chips: { id: string; label: string; on: boolean; press: () => void }[] = [
    ...(here ? [{ id: "board", label: here.name, on: !!f.board, press: () => tap({ board: f.board ? null : here }) }] : []),
    { id: "mine", label: t("mine"), on: f.who === "me", press: () => tap({ who: f.who === "me" ? null : "me" }) },
    { id: "overdue", label: t("overdue"), on: f.due === "overdue", press: () => tap({ due: f.due === "overdue" ? null : "overdue" }) },
    { id: "week", label: t("thisWeek"), on: f.due === "week", press: () => tap({ due: f.due === "week" ? null : "week" }) },
    { id: "open", label: t("notDone"), on: f.open, press: () => tap({ open: !f.open }) },
    { id: "label", label: f.label ?? t("pickLabel"), on: !!f.label, press: () => pick("label") },
    { id: "person", label: f.who && f.who !== "me" ? f.who.name : t("pickPerson"), on: !!f.who && f.who !== "me", press: () => pick("person") },
  ];
  const pick = (which: "label" | "person") => {
    Keyboard.dismiss();
    setSheet(which);
  };
  const go = (h: Hit) => {
    Keyboard.dismiss();
    if (wide) panel.show({ id: h.id, sys: h.systemId });
    else router.push({ pathname: "/kanban/c/[cardId]", params: { cardId: h.id, sys: h.systemId } });
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/kanban"));
  const { result } = st;
  const words = scopeWords(!!f.board, limit);
  const pane = (
    <>
      <Animated.View style={col}>
        <KbTopBar screen="search" title="" wide={wide} onBack={back} field={<View style={styles.fill}><FindField focus testID="kanban.search.input" label={t("findTask")} value={f.q} onChange={(q) => apply({ ...f, q }, TYPE_MS)} /></View>} />
        <View style={styles.chips}>
          {chips.map((x) => (
            <Pressable key={x.id} testID={`kanban.search.${x.id}`} onPress={x.press} accessibilityRole="button" accessibilityState={{ selected: x.on }} style={styles.chipHit}>
              <View style={[styles.chip, { backgroundColor: x.on ? c.accent : c.chip.bg }]}>
                <Text style={[styles.chipT, { color: x.on ? c.onAccent : c.textDim }]} numberOfLines={1}>
                  {x.label}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Animated.View>
      <ScrollView testID="kanban.search.results" style={styles.fill} contentContainerStyle={styles.grow} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
        <Animated.View style={[styles.page, col]}>
          {st.q === null ? (
            <Empty testID="kanban.search.start" icon="search" title={t("searchStart")} sub={t("searchStartSub")} />
          ) : st.error !== null ? (
            <KbLoadError testID="kanban.search.error" fail={kbLoadFail(st.error)} onRetry={() => look.ask(f)} />
          ) : !result ? (
            <Loading testID="kanban.search.loading" />
          ) : !result.hits.length ? (
            <Empty testID="kanban.search.empty" icon="search" title={t("noHits")} sub={t(words.none, words.vars)} />
          ) : (
            <>
              <View accessibilityLiveRegion="polite">
                <Sec title={t("found", { n: result.total })} />
              </View>
              <List>
                {result.hits.map((h, i) => (
                  <HitRow key={h.id} hit={h} first={i === 0} last={i === result.hits.length - 1} on={panel.open && h.id === open?.id} now={now} lang={lang} onOpen={go} />
                ))}
              </List>
              <Text style={[styles.note, { color: c.textDim }]}>{result.more ? t("foundSome", { n: result.hits.length, total: result.total }) : t(words.note, words.vars)}</Text>
            </>
          )}
        </Animated.View>
      </ScrollView>
      <Animated.View pointerEvents="box-none" style={[styles.over, wide ? null : styles.overPhone, col]}>
        <UndoBar screen="search" bar={bar} canUndo={false} onUndo={() => {}} onClose={() => setBar(null)} wide={false} bottom={CTA_BOTTOM} />
      </Animated.View>
    </>
  );
  const sys = open?.sys ?? only ?? systems.current?.[0]?.id;
  return (
    <View style={styles.fill}>
      <Stack.Screen options={{ gestureEnabled: !panel.open }} />
      <AiryScreen testID="kanban.search" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        {pane}
        {wide && open ? (
          <CardPanel ctl={panel}>
            <CardBody key={open.id} ctl={card} wide onClose={panel.close} />
          </CardPanel>
        ) : null}
      </AiryScreen>
      <KbSheet visible={sheet !== null} testID="kanban.search.sheet" onClose={() => setSheet(null)}>
        {sheet === "label" ? (
          <LabelFilter board={f.board} tenantId={tenantId} getSystems={getSystems} value={f.label} onPick={(label) => tap({ label })} />
        ) : sheet === "person" ? (
          <PersonFilter board={f.board} tenantId={tenantId} getSystems={getSystems} me={user ? { userId: user.id, name: user.name ?? user.email ?? "" } : null} value={f.who} onPick={(who) => tap({ who })} />
        ) : null}
      </KbSheet>
      {wide && open ? <CardSheets ctl={card} /> : null}
    </View>
  );
}

function HitRow({ hit, first, last, on, now, lang, onOpen }: { hit: Hit; first: boolean; last: boolean; on: boolean; now: number; lang: ReturnType<typeof useLang>; onOpen: (h: Hit) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const done = hit.completedAt ? dueChip(null, hit.completedAt, now, lang) : null;
  const today = hit.dueAt && dayOfIso(hit.dueAt) === dayOfMs(now); // ไม่มีหัวกลุ่ม "วันนี้" บนจอนี้ ⇒ บอกวันในชิป
  const chip = done ?? (today ? dueChip(hit.dueAt, null, now, lang) : taskChip(hit.dueAt, now, lang)) ?? { text: t("noDate"), tone: "done" as const };
  const where = `${hit.boardName} · ${hit.columnName}`;
  return (
    // ปลายทางเรียก op: cards.detail + cards.get
    <Pressable testID={`kanban.search.hit.${hit.id}`} onPress={() => onOpen(hit)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${hit.title} ${where} ${chip.text}`} accessibilityHint={t("openHint")} style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }, on && [{ backgroundColor: c.chip.bg }, first && styles.top, last && styles.bottom]]}>
      <View style={styles.mid}>
        <Text style={[styles.t, { color: done ? c.textDim : c.text }, done ? styles.strike : null]} numberOfLines={2}>
          {hit.title}
        </Text>
        <Text style={[styles.s, { color: c.textDim }]} numberOfLines={1}>
          {where}
        </Text>
      </View>
      <Chip text={chip.text} late={chip.tone === "late"} line={chip.tone === "done"} on={on} />
    </Pressable>
  );
}

type PickProps = { /** null = ทุกบอร์ด */ board: Filters["board"]; tenantId: string; getSystems: () => Promise<{ id: string }[]> };

/** ป้ายของทุกบอร์ดที่เห็น ชื่อซ้ำรวมเป็นหนึ่ง (op: boards.list + labels.list ต่อบอร์ด — ยังไม่มีคำสั่งรวม) */
function LabelFilter({ board, tenantId, getSystems, value, onPick }: PickProps & { value: string | null; onPick: (name: string | null) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [list, setList] = useState<KbLabel[]>([]);
  const { state, again } = useSheetLoad(async () => {
    const found: KbLabel[][] = [];
    let bad: unknown = null;
    for (const s of await getSystems()) {
      const scope = { tenantId, systemId: s.id };
      const boards = board ? [board] : await kanbanApi.boards(scope);
      await eachBoard(boards, async (b) => {
        try {
          found.push(await kanbanApi.labels(scope, b.id));
        } catch (e) {
          bad = e;
        }
      });
    }
    if (bad && !found.length) throw bad;
    setList(mergeLabels(found));
  });
  return (
    <>
      <H2>{t("pickLabel")}</H2>
      {state !== "ok" ? (
        <SheetWait id="search-label" state={state} again={again} />
      ) : (
        <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
          <Choice testID="kanban.search.label.any" first on={!value} lead={null} title={t("anyLabel")} onPress={() => onPick(null)} />
          {list.map((l) => (
            <Choice key={l.name} testID={`kanban.search.label.${l.id}`} first={false} on={value === l.name} lead={<View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} />} title={l.name} onPress={() => onPick(l.name)} />
          ))}
          {list.length ? null : <Text style={[styles.note, { color: c.textDim }]}>{t("noLabels")}</Text>}
        </ScrollView>
      )}
    </>
  );
}

/** คนที่มอบงานได้ (op: boards.assignees.list ของบอร์ดแรก = ทุกคนในร้าน · เซิร์ฟเวอร์รุ่นก่อน = คนในบอร์ดนั้น) */
function PersonFilter({ board, tenantId, getSystems, me, value, onPick }: PickProps & { me: Person | null; value: Filters["who"]; onPick: (p: Person | null) => void }) {
  const t = useKbT();
  const [list, setList] = useState<Picked[]>([]);
  const { state, again } = useSheetLoad(async () => {
    let all: Picked[] = [];
    for (const s of await getSystems()) {
      const scope = { tenantId, systemId: s.id };
      const first = board ?? (await kanbanApi.boards(scope))[0];
      if (first) all = merge(all, await kanbanApi.assignable(scope, first.id));
    }
    setList(all.filter((p) => p.userId !== me?.userId)); // ตัวเอง = ชิป "ของฉัน"
  });
  return (
    <>
      <H2>{t("pickPerson")}</H2>
      {state !== "ok" ? (
        <SheetWait id="search-person" state={state} again={again} />
      ) : (
        <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
          <Choice testID="kanban.search.person.any" first on={!value || value === "me"} lead={null} title={t("anyPerson")} onPress={() => onPick(null)} />
          {list.map((p) => (
            <Choice key={p.userId} testID={`kanban.search.person.${p.userId}`} first={false} on={value !== "me" && value?.userId === p.userId} lead={<Avatar name={p.name} />} title={p.name} onPress={() => onPick({ userId: p.userId, name: p.name })} />
          ))}
        </ScrollView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", columnGap: 8, rowGap: 2, paddingHorizontal: 20, paddingTop: 11, marginBottom: -3 },
  chipHit: { paddingVertical: 3, maxWidth: "100%" },
  chip: { borderRadius: 14, paddingVertical: 9, paddingHorizontal: 14 },
  chipT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  grow: { flexGrow: 1 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 32 },
  over: { position: "absolute", top: 0, bottom: 0 },
  overPhone: { left: 0, right: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, paddingVertical: 9, paddingLeft: 16, paddingRight: 14 },
  top: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  bottom: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  mid: { flex: 1, minWidth: 0 },
  t: { fontSize: 16, lineHeight: 21.6, fontWeight: "600", paddingTop: 4, marginTop: -4 },
  strike: { textDecorationLine: "line-through" },
  s: { fontSize: 14, lineHeight: 19.6 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  sheetList: { flexGrow: 0, flexShrink: 1 },
});
