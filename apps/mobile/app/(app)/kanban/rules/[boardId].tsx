// กฎอัตโนมัติของบอร์ด (K7b · แบบ Rules.png · RulesDark.png) — รายการกฎ + สวิตช์เปิด/ปิด + แตะดู/ลบ + ประวัติการทำงาน
//   เข้าจาก: ตั้งค่าบอร์ด (ผู้ดูแลบอร์ด) · เมนู ⋯ ของระบบ (boardId = "pick" = บอร์ดแรกที่เปิดได้)
//   🔴 ไม่มีปุ่มสร้าง/แก้/ทดลองกฎ (ตัวสร้างทีละขั้นเป็นใบ K7c) · ประโยคของกฎมาจากเซิร์ฟเวอร์ แอปไม่ประกอบเอง
//   ผู้ดูแลบอร์ด + สิทธิ์ตั้งกฎ = เงื่อนไขของ automation.rules.list · แอปรู้สิทธิ์ล่วงหน้าไม่ได้ ⇒ 403 = ซ่อนทางเข้าจนปิดแอป (gate.ts)
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { kanbanApi, kbErrorText, kbLoadFail, type KbLoadFail } from "@/src/features/kanban/api";
import { Ask } from "@/src/features/kanban/boardSheets";
import { H2 } from "@/src/features/kanban/cardSheets";
import { KbFrame } from "@/src/features/kanban/frame";
import { isShut } from "@/src/features/kanban/gate";
import { Chip, Empty, List, Sec } from "@/src/features/kanban/HomeBody";
import { whenText, type Rule, type Run } from "@/src/features/kanban/rulesStore";
import { Note, SetRow } from "@/src/features/kanban/settingsUi";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { KbLoadError, KbSheet, Pills } from "@/src/features/kanban/ui";
import { useRules, useRuns, type RulesCtl } from "@/src/features/kanban/useRules";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** boardId ที่ไม่ใช่บอร์ดจริง = ให้แอปเลือกบอร์ดแรกที่เปิดกฎได้ (เมนูของระบบ) */
const PICK = "pick";

export default function KanbanRulesScreen() {
  const params = useLocalSearchParams<{ boardId: string; sys?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const sys = one(params.sys);
  useEffect(() => {
    if (activeTenantId && !sys) router.replace("/kanban");
  }, [activeTenantId, sys, router]);
  if (!activeTenantId || !sys) return null;
  return <RulesShell key={activeTenantId} tenantId={activeTenantId} sys={sys} first={one(params.boardId) || PICK} />;
}

type Board = { id: string; name: string };

/** เลือกบอร์ด · ไม่มีสิทธิ์/ไม่มีบอร์ด/โหลดรายการบอร์ดไม่ได้ — จอที่ไม่ต้องใช้ข้อมูลกฎ */
function RulesShell({ tenantId, sys, first }: { tenantId: string; sys: string; first: string }) {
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
  const explicit = first === PICK ? null : first;
  const open = (boards ?? []).filter((b) => !isShut(owner, `rules:${b.id}`));
  const current = picked ?? explicit ?? open[0]?.id ?? null;
  const name = boards?.find((b) => b.id === current)?.name ?? "";
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban", params: { sys } }));
  const chips = open.length > 1 || (open.length === 1 && open[0]!.id !== current) ? <Pills testID="kanban.rules.board" items={open.map((b) => ({ key: b.id, label: b.name }))} value={current} onChange={setPicked} /> : null;
  if (current && !isShut(owner, `rules:${current}`)) return <RulesPage key={current} boardId={current} boardName={name} sys={sys} tenantId={tenantId} header={chips} onBack={back} onBlock={() => redraw((n) => n + 1)} />;
  const note = current ? t(isShut(owner, "rules:*") ? "rulesMissing" : "rulesDenied") : null;
  return (
    <KbFrame screen="rules" title={t("rulesTitle")} sys={sys} onBack={back} header={chips} bar={null} onCloseBar={() => {}}>
      <View style={styles.state}>
        {note ? <Empty testID="kanban.rules.denied" icon="lock" title={note} /> : !boards && !fail ? <Loading testID="kanban.rules.loading" /> : fail ? <KbLoadError testID="kanban.rules.load-error" fail={fail} onRetry={() => (setFail(null), setAgain((n) => n + 1))} /> : <Empty testID="kanban.rules.no-board" icon="grid" title={t("noRulesBoard")} />}
      </View>
    </KbFrame>
  );
}

function RulesPage({ boardId, boardName, sys, tenantId, header, onBack, onBlock }: { boardId: string; boardName: string; sys: string; tenantId: string; header: ReactNode; onBack: () => void; onBlock: () => void }) {
  const t = useKbT();
  const ctl = useRules({ boardId, boardName, sys, tenantId, onBlock });
  const [openId, setOpenId] = useState<string | null>(null);
  const [history, setHistory] = useState(false);
  const rules = ctl.data;
  const month = rules && rules.every((r) => r.runs !== null) ? rules.reduce((n, r) => n + (r.runs ?? 0), 0) : null;
  return (
    <View style={styles.root}>
      <KbFrame screen="rules" title={t("rulesTitle")} sys={sys} onBack={onBack} header={header} bar={ctl.bar} onCloseBar={ctl.closeBar}>
        {!rules ? (
          <View style={styles.state}>{ctl.error ? <KbLoadError testID="kanban.rules.load-error" fail={ctl.error} onRetry={() => void ctl.store.load()} /> : <Loading testID="kanban.rules.loading" />}</View>
        ) : (
          <ScrollView testID="kanban.rules.body" style={styles.root} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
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
                <View style={styles.gap} />
                <List>
                  <SetRow testID="kanban.rules.history" first title={t("rulesHistory")} value={month === null ? null : t("rulesHistoryMonth", { n: month })} onPress={() => setHistory(true)} />
                </List>
                <Note>{t("rulesNote")}</Note>
              </>
            )}
          </ScrollView>
        )}
      </KbFrame>
      <RuleSheet ctl={ctl} rule={rules?.find((r) => r.id === openId) ?? null} onClose={() => setOpenId(null)} />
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
      <View style={styles.sw}>
        {/* op: automation.rules.toggle */}
        <Switch testID={`kanban.rules.switch.${rule.id}`} value={rule.enabled} disabled={!can} onValueChange={onToggle} accessibilityLabel={t("ruleSwitch", { name: rule.name })} accessibilityState={{ checked: rule.enabled, disabled: !can }} trackColor={{ false: c.chip.bg, true: c.accent }} thumbColor={rule.enabled ? c.onAccent : c.surface} {...({ activeThumbColor: c.onAccent } as object)} />
      </View>
    </View>
  );
}

/** รายละเอียดอ่านอย่างเดียว + ลบกฎ (ถามก่อน — ย้อนไม่ได้) */
function RuleSheet({ ctl, rule, onClose }: { ctl: RulesCtl; rule: Rule | null; onClose: () => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => (setAsk(false), setError(null), onClose());
  const drop = async () => {
    if (!rule || busy) return;
    setBusy(true);
    const e = await ctl.store.drop(rule.id);
    setBusy(false);
    if (e === null) {
      ctl.toast(t("ruleDropped", { name: rule.name }));
      close();
    } else setError(e instanceof Error && e.message === "denied" ? t("cannotRules") : kbErrorText(e));
  };
  return (
    <KbSheet visible={!!rule} onClose={close} onBack={ask ? () => (setAsk(false), setError(null)) : close} testID="kanban.rules.sheet">
      {!rule ? null : ask ? (
        // op: automation.rules.delete
        <Ask title={t("dropRuleAsk", { name: rule.name })} note={t("dropRuleNote")} error={error} yes={busy ? t("saving") : t("deleteYes")} busy={busy} onBack={() => (setAsk(false), setError(null))} onYes={() => void drop()} />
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
          {ctl.store.can ? (
            <Pressable testID="kanban.rules.drop" accessibilityRole="button" onPress={() => setAsk(true)} style={styles.drop}>
              <Text style={[styles.dropT, { color: c.status.fail }]}>{t("dropRule")}</Text>
            </Pressable>
          ) : null}
        </>
      )}
    </KbSheet>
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
            <Pressable testID="kanban.rules.runs-retry" accessibilityRole="button" onPress={runs.next} style={styles.more}>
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
  const why = run.ok ? null : run.fail ? t(run.why ? "runStepFailWhy" : "runStepFail", { n: run.fail.step, what: what ?? "", why: run.why ?? "" }) : (run.why ?? t("runFailPlain"));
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
  sw: { minWidth: 60, minHeight: 56, alignItems: "center", justifyContent: "center" },
  sentence: { fontSize: 16, lineHeight: 24, paddingBottom: 10 },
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
