// แผ่นของการย้ายขั้น (วางนอก AiryScreen): แพ้เพราะอะไร (LostSheet) · ยืนยันก่อนชนะ · ขั้นนี้ต้องมีข้อมูลก่อน (StageNeed)
//   ทุกแผ่นรอคำตอบจริงก่อนปิด — ล้ม = บอกในแผ่น สิ่งที่กรอกไม่หาย · op deals.move
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon, Loading } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { isoAt } from "@/src/lib/cal-date";
import { useTheme } from "@/src/theme/index";
import { crmApi, crmErrorText, newKey, whyOf, type Scope } from "./api";
import { DayBox, MonthPick } from "./DayPick";
import { typedBaht } from "./format";
import type { Ask, Extra } from "./moves";
import { attempt } from "./net";
import { useCrmT } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import type { LostReason, StageField } from "./wire";

type Confirm = (ask: Ask, extra: Extra, key: string) => Promise<"done" | "need">;

export function MoveSheets({ ask, scope, onConfirm, onClose }: { ask: Ask | null; scope: Scope | null; onConfirm: Confirm; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const back = () => (busy ? undefined : onClose()); // กำลังส่ง: ปิดไม่ได้ (ยังไม่รู้ผล)
  const open = !!ask && !!scope;
  return (
    <CrmSheet visible={open} onClose={back} testID="crm.move.sheet">
      {ask && scope ? (
        ask.need ? (
          <Need key={ask.id} ask={ask} need={ask.need} scope={scope} onConfirm={onConfirm} onClose={onClose} onBusy={setBusy} />
        ) : ask.to.kind === "LOST" ? (
          <Lost key={ask.id} ask={ask} scope={scope} onConfirm={onConfirm} onClose={onClose} onBusy={setBusy} />
        ) : (
          <Won key={ask.id} ask={ask} onConfirm={onConfirm} onClose={onClose} onBusy={setBusy} />
        )
      ) : null}
    </CrmSheet>
  );
}

type PartProps = { ask: Ask; onConfirm: Confirm; onClose: () => void; onBusy: (on: boolean) => void };

/** ส่งหนึ่งครั้ง + ข้อผิดพลาดในแผ่น · คีย์กันซ้ำผูกกับเนื้อที่ส่ง */
function useSubmit({ ask, onConfirm, onClose, onBusy }: PartProps) {
  const [busy, setBusyState] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tries] = useState(() => attempt(newKey));
  const on = useRef(true);
  useEffect(() => {
    on.current = true;
    return () => {
      on.current = false;
    };
  }, []);
  const submit = async (extra: Extra) => {
    if (busy) return;
    setBusyState(true);
    onBusy(true);
    setError(null);
    try {
      const r = await onConfirm(ask, extra, tries.keyFor(extra));
      tries.settled();
      if (r === "done") onClose();
    } catch (e) {
      tries.settled(e);
      if (on.current) setError(whyOf(e).text);
    } finally {
      onBusy(false);
      if (on.current) setBusyState(false);
    }
  };
  return { busy, error, submit };
}

/** โหลดรายการของแผ่น */
function useLoad<T>(go: () => Promise<T>) {
  const [state, setState] = useState<{ value: T | null; error: string | null }>({ value: null, error: null });
  const ref = useRef(go);
  ref.current = go;
  const on = useRef(true);
  const run = useCallback(() => {
    setState({ value: null, error: null });
    ref.current().then(
      (value) => on.current && setState({ value, error: null }),
      (e: unknown) => on.current && setState({ value: null, error: crmErrorText(e) }),
    );
  }, []);
  useEffect(() => {
    on.current = true;
    run();
    return () => {
      on.current = false;
    };
  }, [run]);
  return { ...state, again: run };
}

function H2({ children }: { children: string }) {
  const { c } = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.h2, { color: c.text }]}>
      {children}
    </Text>
  );
}
function Sub({ children }: { children: string }) {
  const { c } = useTheme();
  return <Text style={[styles.sub, { color: c.textDim }]}>{children}</Text>;
}
function ErrText({ children }: { children: string | null }) {
  const { c } = useTheme();
  if (!children) return null;
  return (
    <Text testID="crm.move.error" accessibilityLiveRegion="polite" style={[styles.err, { color: c.status.fail }]}>
      {children}
    </Text>
  );
}
function Wait({ error, again }: { error: string | null; again: () => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  if (!error) return <Loading testID="crm.move.loading" />;
  return (
    <View style={styles.wait}>
      <Text style={[styles.waitT, { color: c.text }]}>{error}</Text>
      <Pressable testID="crm.move.retry" onPress={again} accessibilityRole="button" style={[styles.retry, { backgroundColor: c.accent }]}>
        <Text style={[styles.retryT, { color: c.onAccent }]}>{t("retry")}</Text>
      </Pressable>
    </View>
  );
}

/** ตัวเลือกแบบเม็ด (.pills) */
function Pill({ label, on, many = false, testID, onPress }: { label: string; on: boolean; many?: boolean; testID: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole={many ? "checkbox" : "radio"} accessibilityState={many ? { checked: on } : { selected: on }} style={[styles.pill, on ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: c.divider }]}>
      <Text style={[styles.pillT, { color: on ? c.onAccent : c.text }]}>{label}</Text>
    </Pressable>
  );
}

function Lost(p: PartProps & { scope: Scope }) {
  const { c } = useTheme();
  const t = useCrmT();
  const pad = useSheetPad();
  const { busy, error, submit } = useSubmit(p);
  // op: deals.lostReasons.list
  const reasons = useLoad<LostReason[]>(() => crmApi.lostReasons(p.scope));
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const none = reasons.value?.length === 0;
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("lostTitle")}</H2>
      <Sub>{t("lostSub")}</Sub>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!reasons.value ? (
          <Wait error={reasons.error} again={reasons.again} />
        ) : none ? (
          <Text testID="crm.move.no-reasons" style={[styles.waitT, styles.wait, { color: c.text }]}>
            {t("noReasons")}
          </Text>
        ) : (
          <View accessibilityRole="radiogroup" style={styles.pills}>
            {reasons.value.map((r) => (
              <Pill key={r.id} testID={`crm.move.reason.${r.id}`} label={r.label} on={picked === r.id} onPress={() => setPicked(r.id)} />
            ))}
          </View>
        )}
        {none ? null : <TextInput testID="crm.move.lost-note" value={note} onChangeText={setNote} maxLength={2000} placeholder={t("lostNote")} accessibilityLabel={t("lostNote")} placeholderTextColor={c.textDim} style={[styles.field, styles.noteIn, { color: c.text, borderColor: c.divider }]} />}
        <ErrText>{error}</ErrText>
      </ScrollView>
      {/* op: deals.move */}
      <View style={styles.cta}>
        <CtaButton flat testID="crm.move.lost-save" label={t(busy ? "closing" : "lostSave")} disabled={!picked || busy} onPress={() => picked && void submit({ lostReasonId: picked, ...(note.trim() ? { lostNote: note.trim() } : {}) })} />
      </View>
    </KeyboardFrame>
  );
}

/** ปิดเป็นชนะแล้วย้อนเองไม่ได้ ⇒ ถามหนึ่งจังหวะ */
function Won(p: PartProps) {
  const t = useCrmT();
  const { busy, error, submit } = useSubmit(p);
  return (
    <>
      <H2>{t("wonTitle", { to: p.ask.to.name })}</H2>
      <Sub>{t("wonSub", { title: p.ask.deal.title })}</Sub>
      <ErrText>{error}</ErrText>
      <View style={styles.two}>
        <View style={styles.second}>
          <CtaButton quiet testID="crm.move.won-cancel" label={t("cancel")} disabled={busy} onPress={p.onClose} />
        </View>
        {/* op: deals.move */}
        <View style={styles.first}>
          <CtaButton flat testID="crm.move.won-save" label={t(busy ? "closing" : "wonSave")} disabled={busy} onPress={() => void submit({})} />
        </View>
      </View>
    </>
  );
}

type Val = { text?: string; day?: string; picks?: string[] };

function Need(p: PartProps & { need: string[]; scope: Scope }) {
  const { c } = useTheme();
  const t = useCrmT();
  const pad = useSheetPad();
  const { need } = p;
  const { busy, error, submit } = useSubmit(p);
  // op: deals.stageFields.list
  const fields = useLoad<StageField[]>(() => crmApi.stageFields(p.scope));
  const [vals, setVals] = useState<Record<string, Val>>({});
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const set = (k: string, v: Val) => setVals((x) => ({ ...x, [k]: { ...x[k], ...v } }));
  const rows = need.map((key): StageField => fields.value?.find((f) => f.key === key) ?? { key, label: key, type: null, choices: [], fillable: false });
  const blocked = rows.some((f) => !f.fillable);
  const nameOf = (f: StageField) => (f.key === "expectedCloseAt" ? t("needClose") : f.key === "nextStep" ? t("nextStep") : f.key === "probabilityOverride" ? t("needChance") : f.type === "MONEY" ? t("baht", { label: f.label }) : f.label);

  /** ค่าที่ส่ง = ชนิดที่เซิร์ฟเวอร์ต้องการ · undefined = ยังไม่ครบ · string ใน `err` = กรอกผิดรูป */
  const valueOf = (f: StageField): { v?: unknown; err?: string } => {
    const x = vals[f.key] ?? {};
    const text = (x.text ?? "").trim();
    switch (f.type) {
      case "DATE":
        return { v: x.day };
      case "DATETIME": {
        const m = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/.exec(text);
        if (!x.day || !text) return {};
        return m ? { v: isoAt(x.day, Number(m[1]), Number(m[2])) } : { err: t("badTime") };
      }
      case "NUMBER":
      case "MONEY": {
        if (!text) return {};
        const n = Number(text.replace(/,/g, ""));
        if (f.key === "probabilityOverride" && !(Number.isInteger(n) && n >= 0 && n <= 100)) return { err: t("badChance") };
        return Number.isFinite(n) ? { v: n } : {};
      }
      case "BOOLEAN":
        return { v: x.picks?.length ? x.picks[0] === "true" : undefined };
      case "SELECT":
        return { v: x.picks?.[0] };
      case "MULTI_SELECT":
        return { v: x.picks?.length ? x.picks : undefined };
      default:
        return { v: text || undefined };
    }
  };
  const all = rows.map((f) => ({ key: f.key, ...valueOf(f) }));
  const full = all.every((x) => x.v !== undefined || x.err);
  const save = () => {
    const wrong = all.find((x) => x.err)?.err ?? null;
    setBad(wrong);
    if (!wrong) void submit({ requireFieldsValues: Object.fromEntries(all.map((x) => [x.key, x.v])) });
  };

  const control = (f: StageField): ReactNode => {
    const x = vals[f.key] ?? {};
    const name = nameOf(f);
    if (!f.fillable) {
      return (
        <View testID={`crm.move.need.${f.key}`} style={styles.else}>
          <Icon name="alert-circle" size={18} color={c.textDim} />
          <Text style={[styles.elseT, { color: c.text }]}>{t("elsewhere")}</Text>
        </View>
      );
    }
    if (f.type === "BOOLEAN" || f.type === "SELECT" || f.type === "MULTI_SELECT") {
      const many = f.type === "MULTI_SELECT";
      const opts = f.type === "BOOLEAN" ? [{ value: "true", label: t("yes") }, { value: "false", label: t("no") }] : f.choices;
      const picks = x.picks ?? [];
      return (
        <View style={styles.pills}>
          {opts.map((o) => (
            <Pill key={o.value} many={many} testID={`crm.move.need.${f.key}.${o.value}`} label={o.label} on={picks.includes(o.value)} onPress={() => set(f.key, { picks: !many ? [o.value] : picks.includes(o.value) ? picks.filter((v) => v !== o.value) : [...picks, o.value] })} />
          ))}
        </View>
      );
    }
    const isDay = f.type === "DATE" || f.type === "DATETIME";
    const number = f.type === "NUMBER" || f.type === "MONEY";
    return (
      <>
        {isDay ? <DayBox testID={`crm.move.need.${f.key}`} label={name} day={x.day ?? null} empty={t("notSet")} open={openDay === f.key} onPress={() => setOpenDay(openDay === f.key ? null : f.key)} /> : null}
        {isDay && openDay === f.key ? (
          <MonthPick
            testID={`crm.move.day.${f.key}`}
            day={x.day ?? null}
            onPick={(day) => {
              set(f.key, { day });
              setOpenDay(null);
            }}
          />
        ) : null}
        {f.type === "DATE" ? null : (
          <TextInput
            testID={isDay ? `crm.move.need.${f.key}.time` : `crm.move.need.${f.key}`}
            accessibilityLabel={isDay ? t("time") : name}
            value={x.text ?? ""}
            onChangeText={(raw) => set(f.key, { text: f.type === "MONEY" ? typedBaht(raw) : raw })}
            keyboardType={number ? "decimal-pad" : isDay ? "numbers-and-punctuation" : "default"}
            multiline={f.type === "LONG_TEXT"}
            maxLength={f.key === "nextStep" ? 300 : 5000}
            placeholder={isDay ? t("time") : t("notSet")}
            placeholderTextColor={c.textDim}
            style={[styles.field, isDay && styles.time, { color: c.text, borderColor: c.divider }]}
          />
        )}
      </>
    );
  };

  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("needTitle", { to: p.ask.to.name })}</H2>
      <Sub>{t("needSub", { n: need.length })}</Sub>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {!fields.value ? (
          <Wait error={fields.error} again={fields.again} />
        ) : (
          rows.map((f) => (
            <View key={f.key}>
              <Text style={[styles.lbl, { color: c.textDim }]}>{nameOf(f)}</Text>
              {control(f)}
            </View>
          ))
        )}
        <ErrText>{bad ?? error ?? (fields.value && blocked ? t("needBlocked") : null)}</ErrText>
      </ScrollView>
      <View style={styles.cta}>
        {fields.value && blocked ? (
          // มีช่องที่แอปยังแก้ไม่ได้ ⇒ ส่งไปก็ถูกปฏิเสธทั้งชุด
          <CtaButton flat testID="crm.move.need-ok" label={t("understood")} onPress={p.onClose} />
        ) : (
          // op: deals.move + requireFieldsValues
          <CtaButton flat testID="crm.move.need-save" label={t(busy ? "moving" : "needSave")} disabled={!fields.value || !full || busy} onPress={save} />
        )}
      </View>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  h2: { fontSize: 19, lineHeight: 27, fontWeight: "700", paddingTop: 2, paddingBottom: 10 },
  sub: { fontSize: 15, lineHeight: 21, paddingBottom: 12 },
  list: { flexGrow: 0, flexShrink: 1 },
  lbl: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingTop: 12, paddingBottom: 6, paddingHorizontal: 4 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: { minHeight: 44, borderRadius: 14, borderWidth: 1.5, paddingHorizontal: 16, paddingVertical: 8, justifyContent: "center", maxWidth: "100%" },
  pillT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 14, fontSize: 17 },
  time: { marginTop: 8 },
  noteIn: { marginTop: 12 },
  else: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 4 },
  elseT: { flex: 1, fontSize: 16, lineHeight: 22 },
  cta: { paddingTop: 14 },
  two: { flexDirection: "row", gap: 10, paddingTop: 6 },
  second: { flex: 2 },
  first: { flex: 3 },
  err: { fontSize: 16, lineHeight: 22, paddingTop: 12 },
  wait: { alignItems: "center", gap: 12, paddingVertical: 16 },
  waitT: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  retry: { height: 48, borderRadius: 24, paddingHorizontal: 28, justifyContent: "center" },
  retryT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
