// รายงาน (K7b · แบบ Reports.png) — 5 แท็บ: ค้าง · เลยกำหนด · ภาระงาน · ผลงาน · อายุงาน + เลือกบอร์ด ("ทุกบอร์ด" เป็นค่าเริ่ม)
//   เปิดจากเมนู ⋯ ของระบบ · ตัวเลขทั้งหมดมาจาก reports.* ของเซิร์ฟเวอร์ (แอปไม่คิดซ้ำ) · กราฟเป็นแท่ง View ธรรมดา
//   ส่งออกเป็นไฟล์ = หน้าเว็บ (มติ 30 ธ.ค. ไม่ทำเป็นจอแอป) — เมนู ⋯ ขึ้นเมื่อรู้ว่าคนนี้ดูรายงานได้ (สิทธิ์เดียวกับปุ่มส่งออก: reports.ts assertReportAccess)
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Loading } from "@/src/components/airy";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { kbLoadFail, readOverview } from "@/src/features/kanban/api";
import { Choice, H2 } from "@/src/features/kanban/cardSheets";
import { Blocked, KbFrame, OpenWeb } from "@/src/features/kanban/frame";
import { Chip, Empty, List, Sec } from "@/src/features/kanban/HomeBody";
import { rowChip } from "@/src/features/kanban/home";
import { Bars } from "@/src/features/kanban/Numbers";
import { overviewQuery, type OvPage } from "@/src/features/kanban/overview";
import { ageBars, ageCols, REPORT_TABS, lateRows, loadBars, openBars, openRows, people, TAB_KEY, weeks, type ApiAging, type ApiOverdue, type ApiThroughput, type ApiWorkload, type OpenCounts, type Person, type ReportTab } from "@/src/features/kanban/reports";
import { Note } from "@/src/features/kanban/settingsUi";
import { useKbT } from "@/src/features/kanban/strings";
import { KbLoadError, KbSheet, Pills } from "@/src/features/kanban/ui";
import { useBarTimer, type Bar } from "@/src/features/kanban/useBoard";
import { useReports } from "@/src/features/kanban/useReports";
import { MoreBtn, WEB_PAGE, WebMenuSheet } from "@/src/features/kanban/WebMenu";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanReportsScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const sys = one(params.sys);
  useEffect(() => {
    if (activeTenantId && !sys) router.replace("/kanban");
  }, [activeTenantId, sys, router]);
  if (!activeTenantId || !sys) return null;
  return <Reports key={activeTenantId} tenantId={activeTenantId} sys={sys} />;
}

function Reports({ tenantId, sys }: { tenantId: string; sys: string }) {
  const t = useKbT();
  const { c } = useTheme();
  const lang = useLang();
  const router = useRouter();
  const [bar, setBar] = useState<Bar | null>(null);
  const ctl = useReports({ tenantId, sys, say: (text) => setBar((old) => ({ text, bad: true, long: true, id: (old?.id ?? 0) + 1 })) });
  const [pickBoard, setPickBoard] = useState(false);
  const [who, setWho] = useState<Person | null>(null);
  const [menu, setMenu] = useState(false);
  const exportWeb = useOpenAsWeb(sys, WEB_PAGE.reports);
  useBarTimer(bar, (id) => setBar((b) => (b?.id === id ? null : b)));
  useLekaaFabHidden(true);
  const { boards, tab, board, slot } = ctl;
  const boardName = board ? (boards?.find((b) => b.id === board)?.name ?? t("boardWord")) : t("allBoards");
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban", params: { sys } }));
  const openCard = (cardId: string) => router.push({ pathname: "/kanban/c/[cardId]", params: { cardId, sys } });
  const header = (
    <>
      <Pills testID="kanban.reports.tab" items={REPORT_TABS.map((k) => ({ key: k, label: t(TAB_KEY[k]) }))} value={tab} onChange={ctl.setTab} />
      <Pills testID="kanban.reports" items={[{ key: "board", label: boardName, down: true, a11y: `${t("repBoard")}: ${boardName}` }]} value={null} onChange={() => setPickBoard(true)} />
    </>
  );
  return (
    <View style={styles.root}>
      <KbFrame screen="reports" title={t("reportsTitle")} sys={sys} onBack={back} header={ctl.blocked ? null : header} bar={bar} onCloseBar={() => setBar(null)} right={ctl.allowed ? <MoreBtn screen="reports" onPress={() => setMenu(true)} /> : null}>
        {ctl.blocked ? (
          <Blocked screen="reports" sys={sys} why={ctl.blocked} no="repDenied" missing="repMissing" />
        ) : !slot?.data ? (
          <View style={styles.state}>{slot?.error ? <KbLoadError testID="kanban.reports.load-error" fail={kbLoadFail(slot.error)} onRetry={ctl.retry} /> : <Loading testID="kanban.reports.loading" />}</View>
        ) : (
          <ScrollView testID={`kanban.reports.${tab}`} style={styles.root} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={ctl.refreshing} onRefresh={ctl.refresh} tintColor={c.textMuted} />}>
            <Body sys={sys} tab={tab} data={slot.data} board={board} lang={lang} onWho={setWho} onCard={openCard} />
          </ScrollView>
        )}
      </KbFrame>
      <KbSheet visible={pickBoard} onClose={() => setPickBoard(false)} testID="kanban.reports.board-sheet">
        <H2>{t("repBoard")}</H2>
        <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
          <Choice testID="kanban.reports.board.any" first on={!board} lead={null} title={t("allBoards")} onPress={() => (ctl.setBoard(null), setPickBoard(false))} />
          {(boards ?? []).map((b) => (
            <Choice key={b.id} testID={`kanban.reports.board.${b.id}`} first={false} on={board === b.id} lead={null} title={b.name} onPress={() => (ctl.setBoard(b.id), setPickBoard(false))} />
          ))}
        </ScrollView>
      </KbSheet>
      <WebMenuSheet screen="reports" open={menu && ctl.allowed} title={t("reportsTitle")} systemId={sys} rows={[{ id: "export", title: t("exportReports"), sub: t("exportNote"), press: exportWeb.open }]} onClose={() => setMenu(false)} />
      <PersonSheet who={who} board={board} scope={ctl.scope} onClose={() => setWho(null)} onCard={(id) => (setWho(null), openCard(id))} />
    </View>
  );
}

type BodyProps = { sys: string; tab: ReportTab; data: unknown; board: string | null; lang: "th" | "en"; onWho: (p: Person) => void; onCard: (id: string) => void };
function Body({ sys, tab, data, board, lang, onWho, onCard }: BodyProps) {
  const t = useKbT();
  const { c } = useTheme();
  if (tab === "open") {
    const d = data as { boards: { id: string; name: string; openCount?: number; overdueCount?: number }[]; counts: OpenCounts | null };
    if (!d.boards.length) return <Empty testID="kanban.reports.no-board" icon="grid" title={t("repNoBoard")} sub={t("repNoBoardSub")} />;
    const rows = openRows(d.boards, board, d.counts);
    if (!rows)
      return (
        <>
          <Empty testID="kanban.reports.open-none" icon="info" title={t("repOpenNone")} />
          <OpenWeb screen="reports" sys={sys} />
        </>
      );
    if (!rows.length) return <Empty testID="kanban.reports.empty" icon="check" title={t("repEmpty")} sub={t("repEmptySub")} />;
    const late = rows.map((r) => ({ key: r.id, label: r.name, n: r.late, part: 0 }));
    const most = Math.max(1, ...late.map((x) => x.n));
    return (
      <>
        <Bars testID="kanban.reports.open-bars" title={t("repOpenTitle")} rows={openBars(rows)} />
        {late.some((x) => x.n) ? <Bars testID="kanban.reports.open-late" title={t("repLate")} rows={late.map((x) => ({ ...x, part: x.n / most }))} /> : null}
      </>
    );
  }
  if (tab === "overdue") {
    const d = data as ApiOverdue;
    const rows = lateRows(d);
    if (!rows.length) return <Empty testID="kanban.reports.empty" icon="check" title={t("repLateClear")} sub={t("repLateClearSub")} />;
    return (
      <>
        <Sec title={t("repLateTitle")} n={d.total} late />
        <List>
          {rows.map((r, i) => (
            <TapRow key={r.id} testID={`kanban.reports.late.${r.id}`} first={i === 0} title={r.title} sub={r.sub} chip={r.days ? t("lateDays", { n: r.days }) : t("overdue")} late onPress={() => onCard(r.id)} />
          ))}
        </List>
        {d.total > rows.length ? <Note>{t("repLateMore", { n: rows.length, total: d.total })}</Note> : null}
      </>
    );
  }
  if (tab === "workload") {
    const p = people(data as ApiWorkload, lang);
    if (!p.length) return <Empty testID="kanban.reports.empty" icon="users" title={t("repEmpty")} sub={t("repEmptySub")} />;
    const byKey = new Map(p.map((x) => [x.key, x]));
    return (
      <>
        <Bars testID="kanban.reports.people" title={t("repWorkloadTitle")} rows={loadBars(p)} onPress={(k) => byKey.get(k) && onWho(byKey.get(k)!)} skip={(k) => !byKey.get(k)?.userId} />
        {p.some((x) => x.userId) ? <Note>{t("repWorkloadHint")}</Note> : null}
      </>
    );
  }
  if (tab === "throughput") {
    const w = weeks(data as ApiThroughput, lang);
    if (!w.length) return <Empty testID="kanban.reports.empty" icon="bar-chart-2" title={t("repEmpty")} sub={t("repEmptySub")} />;
    return (
      <>
        <Sec title={t("repThroughTitle")} />
        <List>
          <View style={styles.weeks}>
            {w.map((x) => (
              <View key={x.key} accessible accessibilityLabel={`${x.label} ${t("repCreated")} ${x.created} ${t("repCompleted")} ${x.completed}`} style={styles.week}>
                <Text style={[styles.weekT, { color: c.text }]}>{x.label}</Text>
                <Line label={t("repCreated")} n={x.created} part={x.partCreated} tone={c.textDim} />
                <Line label={t("repCompleted")} n={x.completed} part={x.partCompleted} tone={c.accent} />
              </View>
            ))}
          </View>
        </List>
      </>
    );
  }
  const a = data as ApiAging;
  const bars = ageBars(a, lang);
  const cols = ageCols(a, lang);
  if (!cols.length && !bars.some((x) => x.n)) return <Empty testID="kanban.reports.empty" icon="clock" title={t("repEmpty")} sub={t("repEmptySub")} />;
  return (
    <>
      <Bars testID="kanban.reports.age-bars" title={t("repAgeTitle")} rows={bars} />
      {cols.length ? (
        <>
          <Sec title={t("repAgeColTitle")} />
          <List>
            {cols.map((x, i) => (
              <TapRow key={x.key} testID={`kanban.reports.age.${x.key}`} first={i === 0} title={x.title} sub={x.line} chip={String(x.open)} />
            ))}
          </List>
        </>
      ) : null}
    </>
  );
}

/** แท่งหนึ่งเส้นของสัปดาห์: คำ · แท่ง · ตัวเลขชิดขวา */
function Line({ label, n, part, tone }: { label: string; n: number; part: number; tone: string }) {
  const { c } = useTheme();
  return (
    <View style={styles.line}>
      <Text style={[styles.lineL, { color: c.textDim }]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.track, { backgroundColor: c.chip.bg }]}>{n ? <View style={[styles.fill, { width: `${Math.max(4, Math.round(part * 100))}%`, backgroundColor: tone }]} /> : null}</View>
      <Text style={[styles.lineN, { color: c.text }]}>{n}</Text>
    </View>
  );
}

/** แถวในกล่องขาว: ชื่อ · รอง · ป้ายขวา · ไม่ส่ง onPress = ดูเฉย ๆ */
function TapRow({ testID, first, title, sub, chip, late = false, flat = false, onPress }: { testID: string; first: boolean; title: string; sub: string; chip: string; late?: boolean; /** ในแผ่น (ไม่มีกล่องขาวครอบ) */ flat?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  const inner = (
    <>
      <View style={styles.rowMid}>
        <Text style={[styles.rowT, { color: c.text }]} numberOfLines={2}>
          {title}
        </Text>
        {sub ? (
          <Text style={[styles.rowS, { color: c.textDim }]} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {chip ? <Chip text={chip} late={late} line={!late} /> : null}
    </>
  );
  const line = [styles.row, flat && styles.flat, !first && { borderTopWidth: 1, borderTopColor: c.divider }];
  return onPress ? (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={[title, sub, chip].filter(Boolean).join(" ")} style={line}>
      {inner}
    </Pressable>
  ) : (
    <View testID={testID} accessible accessibilityLabel={[title, sub, chip].filter(Boolean).join(" ")} style={line}>
      {inner}
    </View>
  );
}

/** แตะชื่อในแท็บภาระงาน → งานค้างของคนนั้น (op overview กรองคน · และบอร์ดถ้าเลือกไว้) */
function PersonSheet({ who, board, scope, onClose, onCard }: { who: Person | null; board: string | null; scope: { tenantId: string; systemId: string }; onClose: () => void; onCard: (id: string) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const [page, setPage] = useState<OvPage | null>(null);
  const [bad, setBad] = useState<unknown | null>(null);
  const [n, setN] = useState(0);
  const userId = who?.userId ?? null;
  const load = useCallback(() => {
    setPage(null);
    setBad(null);
    setN((x) => x + 1);
  }, []);
  useEffect(() => {
    if (!userId) return;
    const ctl = new AbortController();
    setPage(null);
    setBad(null);
    readOverview(scope, { ...overviewQuery({ who: { userId, name: "" }, board: board ? { id: board, name: "", systemId: scope.systemId } : null }) }, ctl.signal).then(
      (p) => !ctl.signal.aborted && setPage(p),
      (e) => !ctl.signal.aborted && setBad(e),
    );
    return () => ctl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- scope ไม่เปลี่ยนในจอเดียว
  }, [userId, board, n]);
  const now = Date.now();
  return (
    <KbSheet visible={!!who} onClose={onClose} testID="kanban.reports.person-sheet">
      {who ? (
        <>
          <H2>{t("repPersonTitle", { name: who.name })}</H2>
          <Text testID="kanban.reports.person-line" style={[styles.personLine, { color: c.textDim }]}>
            {t("repPersonLine", { open: who.open, late: who.late, week: who.week, done: who.done })}
          </Text>
          {bad !== null ? (
            <KbLoadError testID="kanban.reports.person-error" fail={kbLoadFail(bad)} onRetry={load} />
          ) : !page ? (
            <ActivityIndicator color={c.textDim} style={styles.spin} />
          ) : !page.rows.length ? (
            <Text style={[styles.personLine, { color: c.textDim }]}>{t("repNoTasks")}</Text>
          ) : (
            <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false}>
              {page.rows.map((r, i) => {
                const chip = rowChip(r.dueAt, null, now, lang);
                return <TapRow key={r.id} testID={`kanban.reports.person.${r.id}`} first={i === 0} title={r.title} sub={r.boardName} chip={chip?.text ?? ""} late={chip?.tone === "late"} flat onPress={() => onCard(r.id)} />;
              })}
              {page.total > page.rows.length ? (
                <Text testID="kanban.reports.person-more" style={[styles.personLine, { color: c.textDim, paddingTop: 10 }]}>
                  {t("repPersonMore", { n: page.rows.length, total: page.total })}
                </Text>
              ) : null}
            </ScrollView>
          )}
        </>
      ) : null}
    </KbSheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 40 },
  sheetList: { flexGrow: 0, flexShrink: 1 },
  row: { minHeight: 64, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 16 },
  flat: { paddingHorizontal: 0 },
  rowMid: { flex: 1, minWidth: 0 },
  rowT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  rowS: { fontSize: 15, lineHeight: 21, marginTop: 2 },
  weeks: { paddingVertical: 6, paddingHorizontal: 16 },
  week: { paddingVertical: 10 },
  weekT: { fontSize: 16, lineHeight: 22, fontWeight: "600", paddingBottom: 4 },
  line: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 32 },
  lineL: { width: 72, fontSize: 15, lineHeight: 20 },
  track: { flex: 1, height: 12, borderRadius: 6, overflow: "hidden" },
  fill: { height: 12, borderRadius: 6 },
  lineN: { minWidth: 34, textAlign: "right", fontSize: 15, lineHeight: 21, fontWeight: "700" },
  personLine: { fontSize: 15, lineHeight: 21, paddingBottom: 10 },
  spin: { paddingVertical: 24 },
});
