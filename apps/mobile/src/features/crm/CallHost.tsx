// แผ่นบันทึกสาย (CallLog) — เด้งเองเมื่อกลับเข้าแอปหลังกดโทรจากจอ CRM ใหม่ · วางไว้ที่ layout ของโซน (ชั้นเดียว ทุกจอใต้ crm/n ใช้ร่วมกัน)
//   op: activities.calls.prompt (ผลสายของร้าน) → activities.calls.log · ไม่มีไฟล์เสียง/ถอดเสียง
//   🔴 ไม่เรียก markPendingCall ของจอเดิม ⇒ แผ่นของจอเดิม (useCallPrompt ใน crm/_layout.tsx) ไม่เด้งซ้อน
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, StyleSheet, View } from "react-native";
import { Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { addDays, dayOfMs } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { MonthPick } from "./DayPick";
import { crmApi, crmErrorText, isDenied, loadFail, newKey, type LoadFail, type Scope } from "./api";
import { emitChanged } from "./bus";
import { durationParts, onAppState, type CallBack } from "./callStore";
import { dayText } from "./format";
import { attempt, statusOf } from "./net";
import { Box, ChipWrap, ErrorText, FieldLabel, MenuRow, PickChip, SheetTitle, TextLink } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, LoadErrorView, useSheetPad } from "./ui";
import type { CallPrompt } from "./wire";

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** ฟังการกลับเข้าแอปของสายที่กดโทรจากจอใหม่ แล้วเปิดแผ่น */
export function CallHost() {
  const [ask, setAsk] = useState<CallBack | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      const r = onAppState(s);
      if (r) setAsk(r);
    });
    return () => sub.remove();
  }, []);
  const close = useCallback(() => setAsk(null), []);
  return ask ? <CallLogSheet key={`${ask.contactId}:${ask.durationSec}`} ask={ask} onClose={close} /> : null;
}

/** เปิดแผ่นเอง (ทดสอบบน Expo web: ไม่มีการลงพื้นหลังจริง) */
export function CallLogSheet({ ask, onClose }: { ask: CallBack; onClose: () => void }) {
  const t = useCrmT();
  const scope = useMemo<Scope>(() => ({ tenantId: ask.tenantId, systemId: ask.systemId }), [ask.tenantId, ask.systemId]);
  const [prompt, setPrompt] = useState<CallPrompt | null>(null);
  const [fail, setFail] = useState<(LoadFail & { gone: boolean }) | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let on = true;
    setFail(null);
    crmApi.callPrompt(scope, ask.contactId, ask.dealId ?? undefined).then(
      (p) => on && setPrompt(p),
      (e: unknown) => on && setFail({ ...loadFail(e), gone: statusOf(e) === 404 || statusOf(e) === 403 }), // 404 = ลูกค้า/ดีลถูกโอนจนมองไม่เห็น
    );
    return () => {
      on = false;
    };
  }, [scope, ask.contactId, ask.dealId, n]);
  return (
    <CrmSheet visible onClose={onClose} testID="crm.call.sheet">
      {prompt ? (
        <Form scope={scope} ask={ask} prompt={prompt} onClose={onClose} />
      ) : fail ? (
        fail.gone ? (
          <View>
            <SheetTitle title={t("callGone")} sub={t("callGoneSub")} />
            <CtaButton flat testID="crm.call.gone-close" label={t("close")} onPress={onClose} />
          </View>
        ) : (
          <LoadErrorView testID="crm.call.load-error" fail={fail} onRetry={() => setN((x) => x + 1)} />
        )
      ) : (
        <Loading testID="crm.call.loading" />
      )}
    </CrmSheet>
  );
}

function Form({ scope, ask, prompt, onClose }: { scope: Scope; ask: CallBack; prompt: CallPrompt; onClose: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const pad = useSheetPad();
  const [outcome, setOutcome] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [direction, setDirection] = useState<"OUT" | "IN">(prompt.directions[0] ?? "OUT");
  const [mins, setMins] = useState(() => String(Math.floor(ask.durationSec / 60)));
  const [secs, setSecs] = useState(() => String(ask.durationSec % 60));
  const [more, setMore] = useState(false);
  const [next, setNext] = useState<{ day: string; time: string } | null>(null);
  const [view, setView] = useState<"main" | "when">("main");
  const [draft, setDraft] = useState({ day: addDays(dayOfMs(Date.now()), 1), time: "10:00" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef<"idle" | "busy" | "done">("idle"); // กดซ้ำ = แถวเดียว
  const [tries] = useState(() => attempt(newKey)); // รหัสกันซ้ำสร้างตอนเปิดแผ่น
  const on = useRef(true);
  useEffect(
    () => () => {
      on.current = false;
    },
    [],
  );
  const dur = durationParts(ask.durationSec);
  const sub = [t(direction === "IN" ? "dirIn" : "dirOut"), t("durText", { m: dur.m, s: dur.s }), prompt.deal?.title].filter(Boolean).join(" · ");
  const timeOk = TIME.test(draft.time.trim());

  const save = async () => {
    if (!outcome) return setError(t("needOutcome"));
    if (lock.current !== "idle") return;
    lock.current = "busy";
    setBusy(true);
    setError(null);
    const sec = (Number.parseInt(mins, 10) || 0) * 60 + (Number.parseInt(secs, 10) || 0);
    const body: Record<string, unknown> = {
      contactId: ask.contactId,
      ...(ask.dealId ? { dealId: ask.dealId } : {}),
      direction,
      outcome,
      durationSec: Math.min(86_400, Math.max(0, sec)),
      ...(note.trim() ? { body: note.trim() } : {}),
      ...(next ? { nextTask: { title: t("callNextTitle", { name: prompt.contact.name }), type: "CALL", dueAt: `${next.day}T${next.time.trim().padStart(5, "0")}:00+07:00` } } : {}),
    };
    try {
      await crmApi.callLog(scope, body, tries.keyFor(body));
      tries.settled();
      lock.current = "done"; // สำเร็จแล้วไม่ปลด — แตะซ้ำระหว่างแผ่นเลื่อนออก = ไม่มีแถวที่สอง
      emitChanged("contact", scope.tenantId);
      emitChanged("deal", scope.tenantId);
      if (on.current) onClose();
    } catch (e) {
      tries.settled(e);
      lock.current = "idle";
      if (!on.current) return;
      setBusy(false);
      setError(isDenied(e) ? t("cannotCallLog") : crmErrorText(e));
    }
  };

  if (view === "when")
    return (
      <View testID="crm.call.when">
        <SheetTitle title={t("nextTask")} />
        <MonthPick testID="crm.call.day" day={draft.day} onPick={(day) => setDraft((d) => ({ ...d, day }))} />
        <FieldLabel text={t("timeLabel")} />
        <Box testID="crm.call.time" label={t("timeLabel")} value={draft.time} onChangeText={(time) => setDraft((d) => ({ ...d, time }))} noCaps maxLength={5} bad={!timeOk} />
        <ErrorText testID="crm.call.time-error" text={!timeOk ? t("badTime") : null} />
        <View style={styles.cta}>
          <CtaButton
            flat
            testID="crm.call.when-done"
            label={t("done")}
            disabled={!timeOk}
            onPress={() => {
              setNext({ day: draft.day, time: draft.time });
              setView("main");
            }}
          />
        </View>
        {next ? <TextLink testID="crm.call.when-clear" label={t("clearDate")} onPress={() => (setNext(null), setView("main"))} /> : null}
      </View>
    );
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <SheetTitle title={t("callTitle", { name: prompt.contact.name })} sub={sub} />
      <ChipWrap>
        {prompt.outcomes.map((o, i) => (
          <PickChip key={o} testID={`crm.call.outcome.${i}`} label={o} on={outcome === o} onPress={() => (setOutcome(o), setError(null))} />
        ))}
      </ChipWrap>
      <Box testID="crm.call.note" label={t("callNote")} value={note} onChangeText={setNote} placeholder={t("callNote")} maxLength={8000} />
      <MenuRow first testID="crm.call.next" label={t("nextTask")} value={next ? `${dayText(next.day, Date.now(), lang)} ${next.time.trim()}` : t("noDate")} onPress={() => setView("when")} />
      {more ? (
        <View testID="crm.call.more-box">
          <FieldLabel text={t("direction")} />
          <ChipWrap>
            {prompt.directions.map((d) => (
              <PickChip key={d} testID={`crm.call.dir.${d}`} label={t(d === "IN" ? "dirIn" : "dirOut")} on={direction === d} onPress={() => setDirection(d)} />
            ))}
          </ChipWrap>
          <FieldLabel text={t("duration")} />
          <View style={styles.dur}>
            <View style={styles.durBox}>
              <Box testID="crm.call.mins" label={t("minutes")} value={mins} onChangeText={(x) => setMins(x.replace(/\D/g, "").slice(0, 4))} keyboardType="decimal-pad" maxLength={4} />
            </View>
            <Text style={{ color: c.textDim }}>{t("minutes")}</Text>
            <View style={styles.durBox}>
              <Box testID="crm.call.secs" label={t("seconds")} value={secs} onChangeText={(x) => setSecs(x.replace(/\D/g, "").slice(0, 2))} keyboardType="decimal-pad" maxLength={2} />
            </View>
            <Text style={{ color: c.textDim }}>{t("seconds")}</Text>
          </View>
        </View>
      ) : (
        <TextLink testID="crm.call.more" label={t("more")} onPress={() => setMore(true)} />
      )}
      <ErrorText testID="crm.call.error" text={error} />
      <View style={styles.cta}>
        {/* op: activities.calls.log */}
        <CtaButton flat testID="crm.call.save" label={t(busy ? "saving" : "save")} disabled={busy} onPress={() => void save()} />
      </View>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  cta: { paddingTop: 12 },
  dur: { flexDirection: "row", alignItems: "center", gap: 8 },
  durBox: { width: 90 },
});
