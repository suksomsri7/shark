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
import { useAuth } from "@/src/lib/auth-context";
import { crmApi, crmErrorText, isDenied, keyed, loadFail, type LoadFail, type Scope } from "./api";
import { emitChanged, say } from "./bus";
import { clearCall, durationParts, onAppState, onAskCall, type CallBack } from "./callStore";
import { dayText } from "./format";
import { statusOf } from "./net";
import { settleSheet } from "./sheetSend";
import { Box, ChipWrap, ErrorText, FieldLabel, MenuRow, PickChip, SheetTitle, TextLink } from "./sheetKit";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, LoadErrorView, useSheetPad } from "./ui";
import type { CallPrompt } from "./wire";

const TIME = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** สิ่งที่กรอกไว้ของสายที่บันทึกไม่สำเร็จหลังปิดแผ่น — เปิดแผ่นคืนพร้อมค่าเดิม */
type Draft = { prompt: CallPrompt; values: Values; why: string; lateText: string };
type Values = { outcome: string | null; note: string; direction: "OUT" | "IN"; mins: string; secs: string; more: boolean; next: { day: string; time: string } | null };
type Shown = { id: number; ask: CallBack; draft: Draft | null };

/** ฟังการกลับเข้าแอปของสายที่กดโทรจากจอใหม่ แล้วเปิดแผ่น · เปลี่ยนคน/ร้าน หรือออกจากโซน = ลืมสายที่จำไว้ */
export function CallHost() {
  const { user, activeTenantId } = useAuth();
  const who = `${user?.id ?? ""}:${activeTenantId ?? ""}`;
  const [shown, setShown] = useState<Shown | null>(null);
  const at = useRef<Shown | null>(null);
  const seq = useRef(0);
  const whoRef = useRef(who);
  whoRef.current = who;
  const put = useCallback((ask: CallBack | null, draft: Draft | null = null) => {
    at.current = ask ? { id: ++seq.current, ask, draft } : null;
    setShown(at.current);
  }, []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      const r = onAppState(s);
      if (r) put(r);
    });
    const off = onAskCall(put);
    return () => {
      sub.remove();
      off();
      clearCall();
      put(null);
    };
  }, [who, put]);
  const close = useCallback(() => put(null), [put]);
  // แผ่นถูกปิดไปก่อนรู้ผลแล้วล้ม: เปิดคืนพร้อมค่าที่กรอก · มีแผ่นของสายอื่นเปิดอยู่ = บอกอย่างเดียว
  const failedLate = useCallback(
    (ask: CallBack, draft: Draft, owner: string) => {
      if (owner !== whoRef.current) return; // เปลี่ยนคน/ร้านไปแล้ว
      if (at.current) return say({ owner, text: `${draft.lateText} · ${draft.why}`, bad: true });
      put(ask, draft);
    },
    [put],
  );
  return shown ? <CallLogSheet key={shown.id} ask={shown.ask} draft={shown.draft} who={who} onClose={close} onFailedLate={failedLate} /> : null;
}

function CallLogSheet({ ask, draft, who, onClose, onFailedLate }: { ask: CallBack; draft: Draft | null; who: string; onClose: () => void; onFailedLate: (ask: CallBack, draft: Draft, who: string) => void }) {
  const t = useCrmT();
  const scope = useMemo<Scope>(() => ({ tenantId: ask.tenantId, systemId: ask.systemId }), [ask.tenantId, ask.systemId]);
  const [prompt, setPrompt] = useState<CallPrompt | null>(draft?.prompt ?? null);
  const [fail, setFail] = useState<(LoadFail & { gone: boolean }) | null>(null);
  const [n, setN] = useState(0);
  /** ขั้นเลือกวันของงานถัดไป — อยู่ที่นี่เพื่อให้ปุ่มย้อนของ Android ถอยหนึ่งขั้น ไม่ปิดทั้งแผ่น */
  const [picking, setPicking] = useState(false);
  const ready = !!draft;
  useEffect(() => {
    if (ready) return;
    let on = true;
    setFail(null);
    crmApi.callPrompt(scope, ask.contactId, ask.dealId ?? undefined).then(
      (p) => on && setPrompt(p),
      (e: unknown) => on && setFail({ ...loadFail(e), gone: statusOf(e) === 404 || statusOf(e) === 403 }), // 404 = ลูกค้า/ดีลถูกโอนจนมองไม่เห็น
    );
    return () => {
      on = false;
    };
  }, [scope, ask.contactId, ask.dealId, n, ready]);
  return (
    <CrmSheet visible onClose={onClose} onBack={picking ? () => setPicking(false) : onClose} testID="crm.call.sheet">
      {prompt ? (
        <Form scope={scope} ask={ask} prompt={prompt} draft={draft} who={who} picking={picking} setPicking={setPicking} onClose={onClose} onFailedLate={onFailedLate} />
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

function Form({ scope, ask, prompt, draft: kept, who, picking, setPicking, onClose, onFailedLate }: { scope: Scope; ask: CallBack; prompt: CallPrompt; draft: Draft | null; who: string; picking: boolean; setPicking: (on: boolean) => void; onClose: () => void; onFailedLate: (ask: CallBack, draft: Draft, who: string) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const pad = useSheetPad();
  const was = kept?.values;
  const [outcome, setOutcome] = useState<string | null>(was?.outcome ?? null);
  const [note, setNote] = useState(was?.note ?? "");
  const [direction, setDirection] = useState<"OUT" | "IN">(was?.direction ?? prompt.directions[0] ?? "OUT");
  const [mins, setMins] = useState(() => was?.mins ?? String(Math.floor(ask.durationSec / 60)));
  const [secs, setSecs] = useState(() => was?.secs ?? String(ask.durationSec % 60));
  const [more, setMore] = useState(was?.more ?? false);
  const [next, setNext] = useState<{ day: string; time: string } | null>(was?.next ?? null);
  const [draft, setDraft] = useState({ day: addDays(dayOfMs(Date.now()), 1), time: "10:00" });
  const [error, setError] = useState<string | null>(kept?.why ?? null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false); // กดซ้ำ = แถวเดียว
  const on = useRef(true);
  useEffect(() => {
    on.current = true;
    return () => {
      on.current = false;
    };
  }, []);
  const dur = durationParts(ask.durationSec);
  const sub = [t(direction === "IN" ? "dirIn" : "dirOut"), t("durText", { m: dur.m, s: dur.s }), prompt.deal?.title].filter(Boolean).join(" · ");
  const timeOk = TIME.test(draft.time.trim());

  const save = async () => {
    if (!outcome) return setError(t("needOutcome"));
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    const sec = (Number.parseInt(mins, 10) || 0) * 60 + (Number.parseInt(secs, 10) || 0);
    const body: Record<string, unknown> = {
      contactId: ask.contactId,
      ...(ask.dealId ? { dealId: ask.dealId } : {}),
      direction,
      outcome,
      durationSec: Math.min(86_400, Math.max(0, sec)),
      startAt: new Date(ask.startedAt).toISOString(),
      ...(note.trim() ? { body: note.trim() } : {}),
      ...(next ? { nextTask: { title: t("callNextTitle", { name: prompt.contact.name }), type: "CALL", dueAt: `${next.day}T${next.time.trim().padStart(5, "0")}:00+07:00` } } : {}),
    };
    // เวลาเริ่มสายจับไว้ตอนวางสาย ⇒ เปิดแผ่นค้างไว้นาน/ส่งใหม่ทีหลัง เวลาในประวัติยังถูก · รหัสกันซ้ำผูกกับสายนี้ (ปิดแผ่นแล้วส่งใหม่ = แถวเดียว)
    const values: Values = { outcome, note, direction, mins, secs, more, next };
    await settleSheet(
      async () => {
        try {
          await keyed({ who, scope, body }, (key) => crmApi.callLog(scope, body, key));
          emitChanged("tasks", scope.tenantId); // วันนี้ · ลูกค้า · ดีล · เลขบนแท็บ โหลดเอง
          return null;
        } catch (e) {
          return isDenied(e) ? t("cannotCallLog") : crmErrorText(e);
        }
      },
      {
        isOpen: () => on.current,
        // แผ่นปิดเอง = รู้ว่าบันทึกแล้ว · ปิดไปก่อน = บอกที่จอที่เห็นอยู่ · สำเร็จแล้วไม่ปลดล็อก — แตะซ้ำระหว่างแผ่นเลื่อนออก = ไม่มีแถวที่สอง
        done: (late) => late && say({ owner: who, text: t("lateSaved", { what: t("callLog"), title: prompt.contact.name }), bad: false }),
        close: onClose,
        failed: (why) => {
          lock.current = false;
          setBusy(false);
          setError(why);
        },
        late: (why) => onFailedLate(ask, { prompt, values, why, lateText: t("lateFail", { what: t("callLog"), title: prompt.contact.name }) }, who),
      },
    );
  };

  if (picking)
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
              setPicking(false);
            }}
          />
        </View>
        {next ? <TextLink testID="crm.call.when-clear" label={t("clearDate")} onPress={() => (setNext(null), setPicking(false))} /> : null}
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
      <ErrorText testID="crm.call.no-outcomes" text={prompt.outcomes.length ? null : t("noOutcomes")} />
      <Box testID="crm.call.note" label={t("callNote")} value={note} onChangeText={setNote} placeholder={t("callNote")} maxLength={8000} />
      <MenuRow first testID="crm.call.next" label={t("nextTask")} value={next ? `${dayText(next.day, Date.now(), lang)} ${next.time.trim()}` : t("noDate")} onPress={() => setPicking(true)} />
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
        <CtaButton flat testID="crm.call.save" label={t(busy ? "saving" : "save")} disabled={busy || !outcome} onPress={() => void save()} />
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
