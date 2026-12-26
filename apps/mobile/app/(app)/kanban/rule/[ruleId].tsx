// สร้าง/แก้กฎอัตโนมัติทีละขั้น (K7c · N24 · แบบ RuleBuilder RuleStep2–4) — ruleId = "new" หรือรหัสกฎ · params: boardId · sys · name (ชื่อบอร์ด)
//   เข้าจากจอรายการกฎเท่านั้น · ปุ่มหลักปุ่มเดียวล่างจอ · ข้อผิดพลาดขึ้นเหนือปุ่ม (เห็นเสมอไม่ต้องเลื่อน)
//   🔴 ระหว่างรอผลบันทึก ไม่มีปุ่มปิด/ย้อน และปุ่มย้อนของเครื่องไม่ทำอะไร · ออกทั้งที่กรอกแล้ว = ถามในจอ
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Loading } from "@/src/components/airy";
import { KeyboardFrame, useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { kbLoadFail } from "@/src/features/kanban/api";
import { Ask } from "@/src/features/kanban/boardSheets";
import { Empty } from "@/src/features/kanban/HomeBody";
import { LIST_MAX } from "@/src/features/kanban/panel";
import { RuleSheets, type Sheet } from "@/src/features/kanban/ruleSheets";
import { StepCards, StepDo, StepName, StepWhen } from "@/src/features/kanban/ruleSteps";
import { Steps } from "@/src/features/kanban/ruleUi";
import type { KbKey } from "@/src/features/kanban/strings";
import { KbTopBar } from "@/src/features/kanban/TopBar";
import { CtaButton, KbLoadError, KbSheet } from "@/src/features/kanban/ui";
import { useRuleForm } from "@/src/features/kanban/useRuleForm";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanRuleScreen() {
  const p = useLocalSearchParams<{ ruleId: string; boardId?: string; sys?: string; name?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const [ruleId, boardId, sys] = [one(p.ruleId), one(p.boardId), one(p.sys)];
  const bad = !ruleId || !boardId || !sys;
  useEffect(() => {
    if (activeTenantId && bad) router.replace("/kanban");
  }, [activeTenantId, bad, router]);
  if (!activeTenantId || bad) return null;
  // สลับร้านกลางทาง = จอใหม่ (ร่างของร้านเดิมทิ้ง)
  return <RuleForm key={`${activeTenantId}:${boardId}:${ruleId}`} tenantId={activeTenantId} boardId={boardId} sys={sys} boardName={one(p.name)} ruleId={ruleId === "new" ? null : ruleId} />;
}

const TITLES: Record<1 | 2 | 3 | 4, KbKey> = { 1: "rbWhenTitle", 2: "rbWhoTitle", 3: "rbDoTitle", 4: "rbNameTitle" };

function RuleForm({ tenantId, boardId, sys, boardName, ruleId }: { tenantId: string; boardId: string; sys: string; boardName: string; ruleId: string | null }) {
  const { c } = useTheme();
  const router = useRouter();
  const wide = useWideScreen();
  const leave = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/kanban/rules/[boardId]", params: { boardId, sys } }));
  const f = useRuleForm({ ruleId, boardId, boardName, sys, tenantId, leave });
  const { store, state, t } = f;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useLekaaFabHidden(true);
  const back = () => {
    if (store.back() === "leave") leave();
  };
  // ลงทะเบียนครั้งเดียวต่อการโฟกัส ⇒ แผ่นที่เปิดทีหลังได้ปุ่มย้อนของเครื่องก่อนเสมอ
  const backRef = useRef(back);
  backRef.current = back;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        backRef.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  const { step, draft, busy, problem, fail } = state;
  const ready = state.phase === "ready" && !!draft;
  const why = problem ? t(problem.key, problem.vars) : fail;
  // ช่องที่ต้องแก้ของขั้น 1 และจอแก้การกระทำอยู่ท้ายเนื้อ — ข้อความขึ้นเหนือปุ่มแล้วห้ามบังช่องนั้น
  const scroll = useRef<ScrollView>(null);
  const low = !!problem && (step === 1 || (step === 3 && store.openAct !== null));
  useEffect(() => {
    if (!low) return;
    const h = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
    return () => clearTimeout(h);
  }, [low, problem]);
  const view = `${step}:${store.inAct ? store.openAct : ""}`;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !ready || (step === 1 && !store.dirty && !busy) }} />
      <AiryScreen testID="kanban.rule" topBar={wide ? <SecTopBar zone="systems" activePath={`/app/sys/${sys}`} showPlus={false} /> : undefined}>
        <View style={[styles.root, wide && styles.center]}>
          <KbTopBar
            screen="rule"
            title={t(ruleId ? "editRule" : "newRule")}
            wide={wide}
            cross={step === 1}
            hold={busy}
            onBack={back}
            right={
              ready ? (
                <Text testID="kanban.rule.step" style={[styles.count, { color: c.textDim }]}>
                  {t("rbStep", { n: step })}
                </Text>
              ) : undefined
            }
          />
          {!ready ? (
            <View style={styles.state}>
              {state.phase === "gone" ? <Empty testID="kanban.rule.gone" icon="zap-off" title={t("ruleGone")} /> : state.phase === "fail" ? <KbLoadError testID="kanban.rule.load-error" fail={kbLoadFail(state.loadError)} onRetry={() => void store.load()} /> : <Loading testID="kanban.rule.loading" />}
            </View>
          ) : (
            <KeyboardFrame inSheet={false} style={styles.root}>
              <Steps at={step} />
              <ScrollView ref={scroll} key={view} testID="kanban.rule.body" style={styles.root} contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Text accessibilityRole="header" style={[styles.big, { color: c.text }]}>
                  {t(TITLES[step])}
                </Text>
                {step === 1 ? <StepWhen f={f} open={setSheet} /> : step === 2 ? <StepCards f={f} open={setSheet} /> : step === 3 ? <StepDo f={f} open={setSheet} /> : <StepName f={f} boardName={boardName} />}
              </ScrollView>
              <View style={styles.foot}>
                {why ? (
                  <Text testID="kanban.rule.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
                    {state.unsure && !problem ? `${why} · ${t("rbUnsure")}` : why}
                  </Text>
                ) : null}
                {/* ขั้น 4 = op: automation.rules.create / automation.rules.update */}
                <CtaButton testID="kanban.rule.next" label={busy ? t("saving") : store.inAct ? t("doneBtn") : step === 4 ? t("rbSave") : t("rbNext")} disabled={busy} onPress={() => store.next()} />
              </View>
            </KeyboardFrame>
          )}
        </View>
      </AiryScreen>
      {ready ? <RuleSheets f={f} sheet={sheet} onClose={() => setSheet(null)} /> : null}
      <KbSheet visible={state.ask} onClose={() => void store.back()} testID="kanban.rule.ask">
        <Ask title={t("rbDropAsk")} note={t(state.unsure ? "rbUnsure" : ruleId ? "rbDropEditNote" : "rbDropNote")} yes={t("rbDropYes")} no={t("rbDropNo")} onBack={() => void store.back()} onYes={leave} />
      </KbSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { width: "100%", maxWidth: LIST_MAX, alignSelf: "center" },
  state: { flex: 1, paddingHorizontal: 20 },
  count: { fontSize: 16, lineHeight: 22, paddingRight: 10 },
  page: { paddingHorizontal: 20, paddingBottom: 24 },
  big: { fontSize: 22, lineHeight: 29, fontWeight: "700", paddingTop: 18, paddingBottom: 4 },
  foot: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: CTA_BOTTOM },
  err: { fontSize: 16, lineHeight: 23, paddingBottom: 10, textAlign: "center" },
});
