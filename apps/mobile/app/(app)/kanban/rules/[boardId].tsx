// กฎอัตโนมัติของบอร์ด (K7b · แบบ Rules.png · RulesDark.png) — รายการกฎ + สวิตช์เปิด/ปิด + แตะดู/แก้/ลบ + ประวัติการทำงาน
//   เข้าจาก: ตั้งค่าบอร์ด (ผู้ดูแลบอร์ด) · เมนู ⋯ ของระบบ (boardId = "pick" = บอร์ดแรกที่เปิดได้)
//   + / แก้กฎ = ตัวสร้างทีละขั้น (rule/[ruleId] · K7c) · ประโยคของกฎมาจากเซิร์ฟเวอร์ แอปไม่ประกอบเอง
//   ผู้ดูแลบอร์ด + สิทธิ์ตั้งกฎ = เงื่อนไขของ automation.rules.list · แอปรู้สิทธิ์ล่วงหน้าไม่ได้ ⇒ 403 = ซ่อนทางเข้าจนปิดแอป (gate.ts)
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { kanbanApi, kbErrorText, kbLoadFail, type KbLoadFail } from "@/src/features/kanban/api";
import { Ask } from "@/src/features/kanban/boardSheets";
import { H2 } from "@/src/features/kanban/cardSheets";
import { KbFrame } from "@/src/features/kanban/frame";
import { isShut, shutWhy } from "@/src/features/kanban/gate";
import { statusOf } from "@/src/features/kanban/net";
import { fabShown } from "@/src/features/kanban/panel";
import { takeWord } from "@/src/features/kanban/ruleFormStore";
import { dropEnd, rulesPick, settleMenu, sheetBack } from "@/src/features/kanban/rulesPick";
import { useLateFails } from "@/src/features/kanban/useLate";
import { Chip, Empty, List, Sec } from "@/src/features/kanban/HomeBody";
import { whenText, type Rule, type Run } from "@/src/features/kanban/rulesStore";
import { Note, SetRow } from "@/src/features/kanban/settingsUi";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { AddFab, CtaButton, KbLoadError, KbSheet, LIST_PAD, Pills } from "@/src/features/kanban/ui";
import { RULE_WRITE } from "@/src/features/kanban/useRuleForm";
import { useRules, useRuns, type RulesCtl } from "@/src/features/kanban/useRules";
import { useWideScreen } from "@/src/components/ui/page";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** boardId ที่ไม่ใช่บอร์ดจริง = ให้แอปเลือกบอร์ดแรกที่เปิดกฎได้ (เมนูของระบบ) */
const PICK = "pick";

export default function KanbanRulesScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string; name?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const sys = one(params.sys);
  useEffect(() => {
    if (activeTenantId && !sys) router.replace("/kanban");
  }, [activeTenantId, sys, router]);
  if (!activeTenantId || !sys) return null;
  return <RulesShell key={activeTenantId} tenantId={activeTenantId} sys={sys} first={one(params.boardId) || PICK} hintName={one(params.name)} />;
}

type Board = { id: string; name: string };

/** เลือกบอร์ด · ไม่มีสิทธิ์/ไม่มีบอร์ด/โหลดรายการบอร์ดไม่ได้ — จอที่ไม่ต้องใช้ข้อมูลกฎ */
function RulesShell({ tenantId, sys, first, hintName }: { tenantId: string; sys: string; first: string; /** ชื่อบอร์ดที่จอก่อนหน้าส่งมา (ใช้เมื่อโหลดรายชื่อบอร์ดไม่ได้) */ hintName: string }) {
  const t = useKbT();
  const router = useRouter();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [fail, setFail] = useState<KbLoadFail | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [, redraw] = useState(0);
  const [again, setAgain] = useState(0);
  useLekaaFabHidden(true);
  useEffect(() => {
    let on = true;
    kanbanApi.boards({ tenantId, systemId: sys }).then(
      (l) => on && (setBoards(l.map((b) => ({ id: b.id, name: b.name }))), setFail(null)),
      (e) => on && setFail(kbLoadFail(e)),
    );
    return () => void (on = false);
  }, [tenantId, sys, again]);
  const pick = rulesPick({ boards, first, picked, why: (w) => shutWhy(owner, w) });
  const { open, current } = pick;
  // เลือกบอร์ดแรกที่เปิดกฎได้แล้วถูกปฏิเสธครบทุกใบ = ปิดแถวเมนูด้วย (ไม่ให้เข้ามาลองไล่ทีละบอร์ดอีก)
  useEffect(() => {
    if (settleMenu(pick, owner, sys)) redraw((n) => n + 1);
  }, [pick, owner, sys]);
  const name = boards?.find((b) => b.id === current)?.name ?? (current === first ? hintName : "");
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban", params: { sys } }));
  const chips = open.length > 1 || (open.length === 1 && open[0]!.id !== current) ? <Pills testID="kanban.rules.board" items={open.map((b) => ({ key: b.id, label: b.name }))} value={current} onChange={setPicked} /> : null;
  // ป้ายเลือกบอร์ดมีเมื่อมีหลายบอร์ด · มีบอร์ดเดียวหรือรายชื่อโหลดไม่ได้ = บอกชื่อบอร์ดที่กำลังดูเป็นบรรทัดเดียว (กันลบ/ปิดกฎผิดบอร์ด)
  const head = chips ?? (name ? <BoardLine name={name} /> : null);
  if (current && !pick.note) return <RulesPage key={current} boardId={current} boardName={name} sys={sys} tenantId={tenantId} header={head} onBack={back} onBlock={() => redraw((n) => n + 1)} />;
  const note = pick.note;
  return (
    <KbFrame screen="rules" title={t("rulesTitle")} sys={sys} onBack={back} header={chips} bar={null} onCloseBar={() => {}}>
      <View style={styles.state}>
        {note === "denied" || note === "missing" ? (
          <Empty testID="kanban.rules.denied" icon="lock" title={t(note === "missing" ? "rulesMissing" : "rulesDenied")} />
        ) : !boards && !fail ? (
          <Loading testID="kanban.rules.loading" />
        ) : fail ? (
          <KbLoadError testID="kanban.rules.load-error" fail={fail} onRetry={() => (setFail(null), setAgain((n) => n + 1))} />
        ) : (
          <Empty testID="kanban.rules.no-board" icon="grid" title={t("noRulesBoard")} sub={t("noRulesBoardSub")} />
        )}
      </View>
    </KbFrame>
  );
}

/** ชื่อบอร์ดที่กำลังดูกฎ (เมื่อไม่มีป้ายเลือกบอร์ด) */
function BoardLine({ name }: { name: string }) {
  const { c } = useTheme();
  return (
    <Text testID="kanban.rules.board-name" numberOfLines={1} style={[styles.boardLine, { color: c.textDim }]}>
      {name}
    </Text>
  );
}

function RulesPage({ boardId, boardName, sys, tenantId, header, onBack, onBlock }: { boardId: string; boardName: string; sys: string; tenantId: string; header: ReactNode; onBack: () => void; onBlock: () => void }) {
  const t = useKbT();
  const { c } = useTheme();
  const ctl = useRules({ boardId, boardName, sys, tenantId, onBlock });
  const [openId, setOpenId] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const rules = ctl.data;
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  /** สร้าง/แก้ได้: อ่านกฎได้แล้ว ไม่เคยถูกปฏิเสธ และเซิร์ฟเวอร์มีคำสั่ง */
  const canWrite = !!rules && ctl.store.can && !isShut(owner, RULE_WRITE);
  const openForm = (ruleId: string) => router.push({ pathname: "/kanban/rule/[ruleId]", params: { ruleId, boardId, sys, name: boardName } });
  // ตัวสร้างกฎปิดไปแล้วฝากคำไว้: "บันทึกกฎ … แล้ว"
  const toast = useRef(ctl.toast);
  toast.current = ctl.toast;
  useFocusEffect(
    useCallback(() => {
      const word = takeWord(`${owner}:${boardId}`);
      if (word) toast.current(t(word.key, { name: word.name }));
    }, [owner, boardId, t]),
  );
  useLateFails(tenantId, ctl.say); // ผลล้มของสวิตช์/ลบที่ทิ้งไว้จากบอร์ดอื่น/จอก่อนหน้า
  return (
    <View style={styles.root}>
      <KbFrame screen="rules" title={t("rulesTitle")} sys={sys} onBack={onBack} header={header} bar={ctl.bar} onCloseBar={ctl.closeBar} fab={fabShown({ canAdd: canWrite, panelOpen: false, wide, sheetOpen: !!openId || history }) ? <AddFab testID="kanban.rules.add" label={t("newRule")} wide={wide} onPress={() => openForm("new")} /> : null}>
        {!rules ? (
          <View style={styles.state}>{ctl.error ? <KbLoadError testID="kanban.rules.load-error" fail={ctl.error} onRetry={() => void ctl.store.load()} /> : <Loading testID="kanban.rules.loading" />}</View>
        ) : (
          <ScrollView testID="kanban.rules.body" style={styles.root} contentContainerStyle={[styles.page, canWrite && { paddingBottom: LIST_PAD }]} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={ctl.refreshing} onRefresh={() => void ctl.refresh()} tintColor={c.textMuted} />}>
            {!rules.length ? (
              <Empty testID="kanban.rules.empty" icon="zap" title={t("noRules")} sub={t("noRulesSub")} />
            ) : (
              <>
                <Sec title={t("rulesCount")} n={rules.length} />
                <List>
                  {rules.map((r, i) => (
                    <RuleRow key={r.id} rule={r} first={i === 0} can={ctl.store.can} onOpen={() => setOpenId(r.id)} onToggle={() => ctl.store.toggle(r.id)} />
                  ))}
                </List>
              </>
            )}
            {/* ประวัติอยู่เสมอ แม้ไม่มีกฎ (ลบกฎใบสุดท้ายแล้ว ประวัติที่ผ่านมายังอยู่) · ตัวเลขโควตาอยู่ในแผ่นประวัติ (ของเซิร์ฟเวอร์) ไม่บวกเองบนแถว */}
            <View style={styles.gap} />
            <List>
              <SetRow testID="kanban.rules.history" first title={t("rulesHistory")} value={null} onPress={() => setHistory(true)} />
            </List>
            {rules.length ? <Note>{t("rulesNote")}</Note> : null}
          </ScrollView>
        )}
      </KbFrame>
      <RuleSheet ctl={ctl} rule={rules?.find((r) => r.id === openId) ?? null} openId={openId} onEdit={canWrite ? (id) => (setOpenId(null), openForm(id)) : null} onClose={() => setOpenId(null)} />
      <RunsSheet on={history} boardId={boardId} sys={sys} tenantId={tenantId} onClose={() => setHistory(false)} />
    </View>
  );
}

function RuleRow({ rule, first, can, onOpen, onToggle }: { rule: Rule; first: boolean; can: boolean; onOpen: () => void; onToggle: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      {/* แตะแถว = รายละเอียด (op: automation.rules.list ที่โหลดไว้แล้ว ไม่เรียกซ้ำ) */}
      <Pressable testID={`kanban.rules.row.${rule.id}`} onPress={onOpen} accessibilityRole="button" accessibilityLabel={[rule.name, rule.sentence, t(rule.enabled ? "ruleOn" : "ruleOff")].filter(Boolean).join(", ")} style={styles.rowMain}>
        <Text style={[styles.rowT, { color: c.text }]} numberOfLines={2}>
          {rule.name}
        </Text>
        {rule.sentence ? (
          <Text style={[styles.rowS, { color: c.textDim }]} numberOfLines={3}>
            {rule.sentence}
          </Text>
        ) : null}
      </Pressable>
      {/* ทั้งแถบขวาของแถว (กว้าง 64 สูงเท่าแถว) เป็นปุ่มสลับ · ตัว Switch เป็นภาพ ไม่รับแตะ · เสียงอ่านจอจุดเดียว role switch · op: automation.rules.toggle */}
      <Pressable testID={`kanban.rules.switch.${rule.id}`} onPress={onToggle} disabled={!can} accessibilityRole="switch" accessibilityLabel={t("ruleSwitch", { name: rule.name })} accessibilityState={{ checked: rule.enabled, disabled: !can }} style={styles.sw}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Switch value={rule.enabled} disabled={!can} onValueChange={() => {}} trackColor={{ false: c.chip.bg, true: c.accent }} thumbColor={rule.enabled ? c.onAccent : c.surface} {...({ activeThumbColor: c.onAccent } as object)} />
        </View>
      </Pressable>
    </View>
  );
}

/** รายละเอียด + แก้กฎ (เปิดตัวสร้าง) + ลบกฎ (ถามก่อน — ย้อนไม่ได้) · `openId` = กฎที่แผ่นเปิดอยู่ตอนนี้ (ผลลบที่มาช้าใช้ตัดสินว่าจะปิดแผ่น/บอกที่ไหน) */
function RuleSheet({ ctl, rule, openId, onEdit, onClose }: { ctl: RulesCtl; rule: Rule | null; openId: string | null; /** null = แก้ในแอปไม่ได้ */ onEdit: ((id: string) => void) | null; onClose: () => void }) {
  const t = useKbT();
  const shown = useRef(openId);
  shown.current = openId;
  const [ask, setAsk] = useState(false);
  /** รหัสกฎที่กำลังรอผลลบ (ใช้ปิดปุ่มยกเลิก/ย้อน — คำสั่งลบยกเลิกไม่ได้) */
  const [busyId, setBusyId] = useState<string | null>(null);
  const busy = !!rule && busyId === rule.id;
  const askRef = useRef(ask);
  askRef.current = ask;
  // กฎถูกคนอื่นลบขณะอยู่ขั้นถาม: แผ่นหาย ⇒ ล้างขั้นถาม ไม่ให้กฎใบถัดไปเปิดที่คำถามลบ
  useEffect(() => {
    if (!rule) setAsk(false);
  }, [rule]);
  const close = () => (setAsk(false), onClose());
  const back = () => {
    const to = sheetBack(ask, busy);
    if (to === "ask") setAsk(false);
    else if (to === "close") close();
  };
  return (
    <KbSheet visible={!!rule} onClose={close} onBack={back} testID="kanban.rules.sheet">
      {/* key = รหัสกฎ: กำลังบันทึก/ข้อความล้ม เป็นของกฎใบนั้นใบเดียว ไม่ไหลไปกฎใบอื่น */}
      {rule ? <RuleDetail key={rule.id} ctl={ctl} rule={rule} ask={ask} setAsk={setAsk} busy={busy} setBusyId={setBusyId} shown={() => shown.current} asking={() => askRef.current} onEdit={onEdit} onClose={close} t={t} /> : null}
    </KbSheet>
  );
}

function RuleDetail({ ctl, rule, ask, setAsk, busy, setBusyId, shown, asking, onEdit, onClose, t }: { ctl: RulesCtl; rule: Rule; ask: boolean; setAsk: (on: boolean) => void; busy: boolean; setBusyId: (id: string | null | ((old: string | null) => string | null)) => void; shown: () => string | null; asking: () => boolean; onEdit: ((id: string) => void) | null; onClose: () => void; t: KbT }) {
  const { c } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => () => void (here.current = false), []);
  useEffect(() => {
    if (!ask) setError(null);
  }, [ask]);
  const reason = (e: unknown) => (statusOf(e) === 403 ? t("cannotRules") : kbErrorText(e));
  const drop = async () => {
    if (busy) return;
    setBusyId(rule.id);
    const e = await ctl.store.drop(rule.id);
    const end = dropEnd(e, rule.id, shown(), asking());
    setBusyId((old) => (old === rule.id ? null : old));
    if (e === null) {
      ctl.toast(t("ruleDropped", { name: rule.name }));
      if (end.close) onClose();
    } else if (end.fail === "sheet" && here.current) setError(reason(e));
    else ctl.tell(`${t("dropRuleFail", { name: rule.name })} · ${reason(e)}`); // แผ่นปิดไปแล้ว: ไม่เงียบ — ขึ้นแถบ (ออกจากจอแล้ว = ส่งต่อจอถัดไป)
  };
  const back = () => setAsk(false);
  return ask ? (
    // op: automation.rules.delete
    <Ask title={t("dropRuleAsk", { name: rule.name })} note={t("dropRuleNote")} error={error} yes={busy ? t("deleting") : t("deleteYes")} busy={busy} lockBack={busy} onBack={back} onYes={() => void drop()} />
  ) : (
    <>
      <H2>{rule.name}</H2>
      {rule.sentence ? (
        <Text testID="kanban.rules.sentence" selectable style={[styles.sentence, { color: c.text }]}>
          {rule.sentence}
        </Text>
      ) : null}
      <View>
        <SetRow testID="kanban.rules.state" flat first title={t("ruleStatus")} value={t(rule.enabled ? "ruleOn" : "ruleOff")} />
        <SetRow testID="kanban.rules.kind" flat first={false} title={t("ruleKindWord")} value={t(`ruleKind${rule.kind}`)} />
        {rule.runs !== null ? <SetRow testID="kanban.rules.runs" flat first={false} title={t("rulesHistory")} value={t("ruleRunsMonth", { n: rule.runs })} /> : null}
      </View>
      {onEdit ? (
        <View style={styles.edit}>
          <CtaButton flat testID="kanban.rules.edit" label={t("editRule")} onPress={() => onEdit(rule.id)} />
        </View>
      ) : null}
      {ctl.store.can ? (
        <Pressable testID="kanban.rules.drop" accessibilityRole="button" onPress={() => setAsk(true)} style={styles.drop}>
          <Text style={[styles.dropT, { color: c.status.fail }]}>{t("dropRule")}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

/** op automation.runs.list — เลื่อนใกล้ท้ายแล้วโหลดหน้าถัดไปเอง · ปุ่ม "ดูเพิ่ม" ใช้แทนได้ */
function RunsSheet({ on, boardId, sys, tenantId, onClose }: { on: boolean; boardId: string; sys: string; tenantId: string; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const lang = useLang();
  const runs = useRuns({ boardId, sys, tenantId, on });
  const s = runs.state;
  const now = Date.now();
  return (
    <KbSheet visible={on} onClose={onClose} testID="kanban.rules.runs-sheet">
      <H2>{t("runsTitle")}</H2>
      {s.usage ? (
        <Text testID="kanban.rules.usage" style={[styles.usage, { color: c.textDim }]}>
          {t("runsUsage", { used: s.usage.used, limit: s.usage.limit })}
        </Text>
      ) : null}
      {!s.items ? (
        s.error !== null ? <KbLoadError testID="kanban.rules.runs-error" fail={kbLoadFail(s.error)} onRetry={runs.reload} /> : <ActivityIndicator testID="kanban.rules.runs-loading" color={c.textDim} style={styles.spin} />
      ) : !s.items.length ? (
        <Empty testID="kanban.rules.runs-empty" icon="clock" title={t("runsEmpty")} sub={t("runsEmptySub")} />
      ) : (
        <ScrollView
          testID="kanban.rules.runs-list"
          style={styles.runs}
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={100}
          onScroll={(e) => {
            const { contentOffset: o, contentSize: z, layoutMeasurement: m } = e.nativeEvent;
            if (o.y + m.height > z.height - 160) runs.next();
          }}
        >
          {s.items.map((r, i) => (
            <RunRow key={r.id} run={r} first={i === 0} now={now} lang={lang} t={t} />
          ))}
          {s.error !== null ? (
            <Pressable testID="kanban.rules.runs-retry" accessibilityRole="button" onPress={runs.retry} style={styles.more}>
              <Text style={[styles.moreT, { color: c.text }]}>{`${kbErrorText(s.error)} · ${t("retry")}`}</Text>
            </Pressable>
          ) : s.busy ? (
            <ActivityIndicator color={c.textDim} style={styles.spin} />
          ) : s.more ? (
            <Pressable testID="kanban.rules.runs-more" accessibilityRole="button" onPress={runs.next} style={styles.more}>
              <Text style={[styles.moreT, { color: c.text }]}>{t("runsMore")}</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      )}
    </KbSheet>
  );
}

function RunRow({ run, first, now, lang, t }: { run: Run; first: boolean; now: number; lang: "th" | "en"; t: KbT }) {
  const { c } = useTheme();
  const what = run.fail?.what === "webhook" ? t("runWebhook") : run.fail?.what;
  const why = run.ok ? null : run.fail ? t(run.fail.what ? (run.why ? "runStepFailWhy" : "runStepFail") : run.why ? "runStepOnlyWhy" : "runStepOnly", { n: run.fail.step, what: what ?? "", why: run.why ?? "" }) : (run.why ?? t("runFailPlain"));
  return (
    <View testID={`kanban.rules.run.${run.id}`} accessible accessibilityLabel={[run.rule ?? t("ruleDeletedName"), t(run.ok ? "runOk" : "runFail"), whenText(run.at, now, lang), why].filter(Boolean).join(", ")} style={[styles.run, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <View style={styles.runMain}>
        <Text style={[styles.rowT, { color: c.text }]} numberOfLines={2}>
          {run.rule ?? t("ruleDeletedName")}
        </Text>
        <Text style={[styles.rowS, { color: c.textDim }]} numberOfLines={2}>
          {[whenText(run.at, now, lang), run.card ? t("runCard", { title: run.card }) : null].filter(Boolean).join(" · ")}
        </Text>
        {why ? <Text style={[styles.rowS, { color: c.status.fail }]}>{why}</Text> : null}
      </View>
      {/* สำเร็จ/ล้ม เป็นคำ ไม่พึ่งสี */}
      <Chip text={t(run.ok ? "runOk" : "runFail")} late={!run.ok} line={run.ok} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 40 },
  gap: { height: 14 },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 8 },
  rowMain: { flex: 1, minWidth: 0, minHeight: 64, justifyContent: "center", paddingVertical: 10, paddingRight: 8 },
  rowT: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  rowS: { fontSize: 15, lineHeight: 21, marginTop: 2 },
  sw: { alignSelf: "stretch", minWidth: 64, minHeight: 64, alignItems: "center", justifyContent: "center" },
  boardLine: { fontSize: 16, lineHeight: 22, fontWeight: "600", paddingHorizontal: 20, paddingTop: 10 },
  sentence: { fontSize: 16, lineHeight: 24, paddingBottom: 10 },
  edit: { marginTop: 14 },
  drop: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 10 },
  dropT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
  usage: { fontSize: 15, lineHeight: 21, paddingBottom: 8 },
  runs: { flexGrow: 0, flexShrink: 1 },
  run: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingVertical: 10 },
  runMain: { flex: 1, minWidth: 0 },
  more: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  moreT: { fontSize: 16, lineHeight: 22, fontWeight: "600", textAlign: "center" },
  spin: { paddingVertical: 24 },
});
