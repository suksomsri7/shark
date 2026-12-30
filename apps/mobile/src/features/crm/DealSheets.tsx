// แผ่นของดีลรายตัว: เมนู ⋯ (DealMenu) · แก้ชื่อ/มูลค่า/วันปิด · ผู้ดูแล · ความมั่นใจ · ย้ายสายงาน · เปิดอีกครั้ง · ลบ · ออกเอกสาร · แก้รายการสินค้า (LinesSheet.tsx)
//   ทุกแผ่นวางนอก AiryScreen · ถามค่าจริงก่อนให้กด (useFresh) · ล้ม = ข้อความในแผ่น สิ่งที่กรอกไม่หาย · ตัวตัดสินทั้งหมดอยู่ใน dealMenu/dealMoney/dealEdit.ts
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { crmApi, crmErrorText } from "./api";
import { askedText, ownerRows } from "./approvals";
import { useAlready } from "./ContactSheets";
import { DayBox, MonthPick } from "./DayPick";
import { deleteReady, ownerAsk, ownerDone, ownerTap, type OwnerTry } from "./dealCmd";
import { dealPatch, fieldsOf, lockedFields, valueProblem } from "./dealEdit";
import { dealMenu, deleteEffects, kindOf, pipelineChoices, reopenEffects, reopenReady } from "./dealMenu";
import { QUOTE_DAYS, docNotes, docState, docWhy, type DocKind } from "./dealMoney";
import type { Deal, Forecast } from "./dealStore";
import { money, typedBaht } from "./format";
import { LinesSheet } from "./LinesSheet";
import { Box, BusyText, ChoiceRow, ErrorText, FadeList, FieldLabel, FreshNote, MenuRow, SheetTitle, SureView, TextLink } from "./sheetKit";
import { useCrmT, type CrmKey } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import type { DealCtl } from "./useDeal";
import { useEditForm } from "./useEditForm";
import { useFresh, type Fresh } from "./useFresh";
import { useKept, useSend } from "./useSend";
import { menuNone } from "./viewerCan";

type P = { ctl: DealCtl; d: Deal };
/** คีย์ของสิ่งที่พิมพ์ค้างไว้ของแผ่นนี้ */
export const dealKey = (ctl: DealCtl, sheet: string) => `${ctl.who}/deal/${ctl.id}/${sheet}`;

export function DealSheets({ ctl }: { ctl: DealCtl }) {
  const d = ctl.data?.deal ?? null;
  if (!d) return null;
  const p = { ctl, d };
  return (
    <>
      <Menu {...p} />
      {ctl.sheet === "edit" ? <Edit {...p} /> : null}
      {ctl.sheet === "owner" ? <Owner {...p} /> : null}
      {ctl.sheet === "forecast" ? <Confidence {...p} /> : null}
      {ctl.sheet === "pipeline" ? <Pipeline {...p} /> : null}
      {ctl.sheet === "reopen" ? <Reopen {...p} /> : null}
      {ctl.sheet === "delete" ? <Delete {...p} /> : null}
      {ctl.sheet === "quote" || ctl.sheet === "invoice" ? <Doc key={ctl.sheet} {...p} kind={ctl.sheet} /> : null}
      {ctl.sheet === "lines" ? <LinesSheet {...p} /> : null}
    </>
  );
}

function Menu({ ctl, d }: P) {
  const t = useCrmT();
  const { c } = useTheme();
  const rows = dealMenu(d, ctl.boss);
  const none = menuNone(rows.length);
  const value = (k: string) => (k === "owner" ? (d.owner ?? undefined) : k === "forecast" && d.forecast ? t(`fc_${d.forecast}`) : undefined);
  return (
    <CrmSheet visible={ctl.sheet === "menu"} onClose={ctl.close} testID="crm.deal.menu-sheet">
      <SheetTitle title={d.title} />
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
        {rows.map((x, i) => (
          <MenuRow key={x.key} first={i === 0} testID={`crm.deal.menu.${x.key}`} label={t(x.label)} value={value(x.key)} off={x.off ? t(x.off) : null} danger={x.key === "delete"} arrow={x.key !== "delete"} onPress={() => ctl.setSheet(x.key)} />
        ))}
        {none ? <Text testID="crm.deal.menu.none" style={[styles.none, { color: c.textDim }]}>{t(none)}</Text> : null}
      </ScrollView>
    </CrmSheet>
  );
}

/** op deals.update — ส่งเฉพาะช่องที่แก้ */
function Edit({ ctl, d }: P) {
  const t = useCrmT();
  const { c } = useTheme();
  const pad = useSheetPad();
  const off = lockedFields(d);
  const [day, setDay] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const labels = { title: t("dealName"), value: t("value"), closeAt: t("closeDay") };
  const e = useEditForm({
    at: { who: ctl.who, kind: "deal", id: d.id },
    draftKey: dealKey(ctl, "edit"),
    title: d.title,
    store: ctl.store,
    now: fieldsOf(d),
    hidden: [off.title && "title", off.value && "value"].map((x) => x || false) as ("title" | "value" | false)[],
    name: "title",
    labels,
    send: (body) => ctl.edit(dealPatch(body)),
    close: ctl.close,
  });
  const why = (k: CrmKey | null) => (k ? <Text style={[styles.note, { color: c.textDim }]}>{t(k)}</Text> : null);
  const save = () => {
    const no = off.value ? null : valueProblem(e.v.value);
    setBad(no && t(no));
    if (!no) e.save();
  };
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => (day ? setDay(false) : ctl.setSheet("menu"))} testID="crm.deal.edit-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t("editDeal")} />
        {e.ready ? null : <FreshNote fresh={e.fresh} testID="crm.deal.edit" />}
        <FadeList testID="crm.deal.edit.list" toEnd={day}>
          <FieldLabel text={labels.title} />
          <Box testID="crm.deal.edit.title" label={labels.title} value={e.v.title} editable={!off.title && e.ready} onChangeText={(x) => e.type("title", x)} maxLength={200} />
          {why(off.title)}
          <FieldLabel text={labels.value} />
          <Box testID="crm.deal.edit.value" label={labels.value} value={e.v.value} editable={!off.value && e.ready} keyboardType="decimal-pad" placeholder="0" onChangeText={(x) => (setBad(null), e.type("value", typedBaht(x)))} />
          {why(off.value)}
          <FieldLabel text={labels.closeAt} />
          <DayBox testID="crm.deal.edit.close-at" label={labels.closeAt} day={e.v.closeAt || null} empty={t("noDate")} open={day} onPress={() => (e.ready ? setDay(!day) : undefined)} />
          {day ? (
            <MonthPick
              testID="crm.deal.edit.day"
              day={e.v.closeAt || null}
              onPick={(x) => {
                e.type("closeAt", x);
                setDay(false);
              }}
            />
          ) : null}
          {e.v.closeAt ? <TextLink testID="crm.deal.edit.day-clear" label={t("clearDate")} disabled={!e.ready} onPress={() => (setDay(false), e.type("closeAt", ""))} /> : null}
          <ErrorText testID="crm.deal.edit.error" text={bad ?? e.error} />
        </FadeList>
        <View style={styles.cta}>
          <CtaButton flat testID="crm.deal.edit.save" label={t(e.busy ? "saving" : "save")} disabled={e.busy || !e.ready} onPress={save} />
        </View>
      </KeyboardFrame>
    </CrmSheet>
  );
}

/** รายการของแผ่นที่ต้องโหลดก่อน (ผู้ดูแล · สายงาน) */
function useList<T>(go: () => Promise<T[]> | null) {
  const [at, setAt] = useState<{ list: T[] | null; error: string | null }>({ list: null, error: null });
  const ref = useRef(go);
  ref.current = go;
  const [n, setN] = useState(0);
  useEffect(() => {
    let on = true;
    setAt({ list: null, error: null });
    ref.current()?.then(
      (list) => on && setAt({ list, error: null }),
      (e: unknown) => on && setAt({ list: null, error: crmErrorText(e) }),
    );
    return () => {
      on = false;
    };
  }, [n]);
  return { ...at, again: useCallback(() => setN((x) => x + 1), []) };
}
function Waiting({ error, again, testID }: { error: string | null; again: () => void; testID: string }) {
  const t = useCrmT();
  const { c } = useTheme();
  return error ? (
    <>
      <ErrorText testID={`${testID}.load-error`} text={error} />
      <TextLink testID={`${testID}.retry`} label={t("retry")} onPress={again} />
    </>
  ) : (
    <Text testID={`${testID}.loading`} style={[styles.wait, { color: c.textDim }]}>{t("loading")}</Text>
  );
}

/** op deals.owners.list → deals.reassign · 409 approval_required = ส่งขออนุมัติแล้ว (ไม่ให้กดซ้ำ) · 🔴 ไม่แสดงข้อความของเซิร์ฟเวอร์และไม่บอกว่าดีลจะย้ายเอง (approvals.ts) */
function Owner({ ctl, d }: P) {
  const t = useCrmT();
  const o = useList(() => (ctl.scope ? crmApi.owners(ctl.scope) : null));
  const fresh = useFresh(ctl.store);
  const asked = useRef<"no" | "new" | "old">("no");
  const [tried, setTried] = useState<OwnerTry | null>(null);
  const said = useRef<CrmKey>("sentApprovalOld");
  const okText = () => t(asked.current === "no" ? "saved" : said.current);
  const s = useSend({ who: ctl.who, what: t("changeOwner"), title: d.title, okText, lateOk: () => (asked.current !== "no" ? okText() : t("lateSaved", { what: t("changeOwner"), title: d.title })) });
  // ครั้งก่อนไม่รู้ผล แล้วค่าจริงบอกว่าโอนแล้ว = จบ · ยังคนเดิม = กดซ้ำได้คำขอใบเดิม (entityAct.ts askOwner)
  const seen = { tried, unsure: s.unsure, busy: s.busy, now: d.ownerId, open: kindOf(d) === "OPEN", approvals: d.approvals };
  const [people, setPeople] = useState<string[] | null>(null);
  const ask = ownerAsk(seen), scope = ctl.scope;
  useEffect(() => {
    if (!ask || !scope) return;
    let on = true;
    crmApi.owners(scope).then(
      (l) => on && setPeople(l.map((x) => x.id)),
      () => undefined, // ถามไม่ได้ = ยังไม่รู้ผล คงข้อความเดิม
    );
    return () => {
      on = false;
      setPeople(null);
    };
  }, [ask, scope]);
  useAlready(ownerDone({ ...seen, people: ask ? people : null }), ctl, t("saved"));
  const pick = (id: string, approved: boolean) =>
    ownerTap({ now: d.ownerId, to: id, unsure: s.unsure, approved }) === "close"
      ? ctl.close()
      : void s.run(async () => {
          setTried({ to: id, was: d.ownerId, approved });
          const r = await ctl.assign(id);
          asked.current = !r.asked ? "no" : r.old ? "old" : "new";
          said.current = askedText({ replayed: asked.current === "old", approvals: d.approvals, toId: id, viewer: ctl.viewer });
          return r.why;
        }, ctl.close);
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.deal.owner-sheet">
      <SheetTitle title={t("changeOwner")} />
      <FreshNote fresh={fresh} testID="crm.deal.owner" />
      {o.list ? (
        <ScrollView style={styles.scroll}>
          {ownerRows(o.list, d.approvals, ctl.viewer, !s.busy && fresh.state === "ok").map((x, i) => (
            <ChoiceRow key={x.id} first={i === 0} disabled={x.off} testID={`crm.deal.owner.${x.id}`} label={x.me ? `${x.name} (${t("me")})` : x.name} sub={x.note ? t(x.note) : undefined} on={d.ownerId === x.id} onPress={() => pick(x.id, x.approved)} />
          ))}
        </ScrollView>
      ) : (
        <Waiting error={o.error} again={o.again} testID="crm.deal.owner" />
      )}
      <BusyText testID="crm.deal.owner.busy" on={s.busy} />
      <ErrorText testID="crm.deal.owner.error" text={s.error} />
    </CrmSheet>
  );
}

const LEVELS: readonly Forecast[] = ["COMMIT", "BEST_CASE", "PIPELINE", "OMITTED"];
/** op deals.update { forecastCategory } */
function Confidence({ ctl, d }: P) {
  const t = useCrmT();
  const s = useSend({ who: ctl.who, what: t("confidence"), title: d.title, okText: t("saved") });
  const fresh = useFresh(ctl.store);
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.deal.forecast-sheet">
      <SheetTitle title={t("confidence")} />
      <FreshNote fresh={fresh} testID="crm.deal.forecast" />
      {LEVELS.map((x, i) => (
        <ChoiceRow key={x} first={i === 0} disabled={s.busy || fresh.state !== "ok"} testID={`crm.deal.forecast.${x}`} label={t(`fc_${x}`)} on={d.forecast === x} onPress={() => (d.forecast === x && !s.unsure ? ctl.close() : void s.run(() => ctl.setForecast(x), ctl.close))} />
      ))}
      <BusyText testID="crm.deal.forecast.busy" on={s.busy} />
      <ErrorText testID="crm.deal.forecast.error" text={s.error} />
    </CrmSheet>
  );
}

/** op pipelines.list → deals.pipeline.set — เลือกแล้วกดปุ่ม (ดีลเปลี่ยนขั้น ไม่มีปุ่มย้อนกลับ) */
function Pipeline({ ctl, d }: P) {
  const t = useCrmT();
  const { c } = useTheme();
  const list = useList(() => (ctl.scope ? crmApi.pipelines(ctl.scope) : null));
  const fresh = useFresh(ctl.store);
  const s = useSend({ who: ctl.who, what: t("movePipeline"), title: d.title, okText: t("pipelineMoved") });
  const [to, setTo] = useState<string | null>(null);
  const picks = list.list ? pipelineChoices(list.list, d.pipelineId) : null;
  // ครั้งก่อนไม่รู้ผล แล้วค่าจริงบอกว่าอยู่สายงานที่เลือกแล้ว = จบ
  useAlready(!!to && d.pipelineId === to && !s.busy, ctl, t("pipelineMoved"));
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => ctl.setSheet("menu")} testID="crm.deal.pipeline-sheet">
      <SheetTitle title={t("movePipeline")} sub={d.pipeline ? t("pipelineSub", { name: d.pipeline }) : undefined} />
      <FreshNote fresh={fresh} testID="crm.deal.pipeline" />
      {!picks ? (
        <Waiting error={list.error} again={list.again} testID="crm.deal.pipeline" />
      ) : !picks.length ? (
        <Text testID="crm.deal.pipeline.none" style={[styles.wait, { color: c.textDim }]}>{t("pipelineNone")}</Text>
      ) : (
        <ScrollView style={styles.scroll}>
          {picks.map((x, i) => (
            <ChoiceRow key={x.id} first={i === 0} disabled={s.busy} testID={`crm.deal.pipeline.${x.id}`} label={x.name} sub={t("pipelineStart", { stage: x.stage })} on={to === x.id} onPress={() => setTo(x.id)} />
          ))}
        </ScrollView>
      )}
      <ErrorText testID="crm.deal.pipeline.error" text={s.error} />
      {picks?.length ? (
        <View style={styles.cta}>
          <CtaButton flat testID="crm.deal.pipeline.save" label={t(s.busy ? "moving" : "pipelineGo")} disabled={s.busy || !to || fresh.state !== "ok"} onPress={() => to && void s.run(() => ctl.movePipeline(to), ctl.close)} />
        </View>
      ) : null}
    </CrmSheet>
  );
}

/** สองจังหวะของงานชั้น 4: กรอก → หน้ายืนยันที่บอกผล → ส่ง (ไม่ใช้ Alert) */
function TwoStep({ id, ctl, title, sub, danger, fresh, unsure, ready, sure, effects, go, going, busy, error, onSend, children }: { id: string; ctl: DealCtl; title: string; sub: string; /** ย้อนไม่ได้ */ danger?: boolean; fresh: Fresh; /** ครั้งล่าสุดไม่รู้ผล */ unsure: boolean; ready: boolean; /** หัวของหน้ายืนยัน */ sure: string; effects: string[]; go: string; going: string; busy: boolean; error: string | null; onSend: () => void; children: ReactNode }) {
  const t = useCrmT();
  const pad = useSheetPad();
  const [step, setStep] = useState<1 | 2>(1);
  const { retry } = fresh;
  // ไม่รู้ผล = ถามค่าจริงก่อนให้กดยืนยันอีก (แบบเดียวกับออกเอกสาร)
  useEffect(() => {
    if (unsure) retry();
  }, [unsure, retry]);
  const two = step === 2;
  return (
    <CrmSheet visible onClose={ctl.close} onBack={() => (two ? setStep(1) : ctl.setSheet("menu"))} testID={`crm.deal.${id}-sheet`}>
      {two ? (
        <SureView testID={`crm.deal.${id}`} title={sure} effects={effects} error={error} note={<FreshNote fresh={fresh} testID={`crm.deal.${id}`} />} go={busy ? going : go} busy={busy} danger={danger} disabled={!ready} onBack={() => setStep(1)} onGo={onSend} />
      ) : (
        <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
          <SheetTitle title={title} sub={sub} />
          <FreshNote fresh={fresh} testID={`crm.deal.${id}`} />
          <FadeList testID={`crm.deal.${id}.list`}>
            {children}
            <ErrorText testID={`crm.deal.${id}.error`} text={error} />
          </FadeList>
          <View style={styles.cta}>
            <CtaButton flat testID={`crm.deal.${id}.next`} label={t("reopenNext")} disabled={busy || !ready} onPress={() => setStep(2)} />
          </View>
        </KeyboardFrame>
      )}
    </CrmSheet>
  );
}

/** op deals.reopen — ผู้จัดการขึ้นไป · ยืนยัน + เหตุผล */
function Reopen({ ctl, d }: P) {
  const t = useCrmT();
  const { c } = useTheme();
  const key = dealKey(ctl, "reopen");
  const kept = useKept<string>(key);
  const stages = d.stages.filter((x) => x.kind === "OPEN");
  const [to, setTo] = useState<string | null>(stages[0]?.id ?? null);
  const [reason, setReason] = useState(kept?.values ?? "");
  const fresh = useFresh(ctl.store);
  const s = useSend<string>({ who: ctl.who, what: t("reopenDeal"), title: d.title, okText: t("reopened"), draftKey: key, why: kept?.why });
  useAlready(kindOf(d) === "OPEN" && !s.busy, ctl, t("reopened")); // ครั้งก่อนสำเร็จแต่ไม่ได้คำตอบ
  const stage = stages.find((x) => x.id === to);
  return (
    <TwoStep
      id="reopen"
      ctl={ctl}
      title={t("reopenDeal")}
      sub={t("reopenSub")}
      fresh={fresh}
      unsure={s.unsure}
      ready={reopenReady({ stageId: to, reason, known: fresh.state === "ok" })}
      sure={t("reopenSure", { title: d.title })}
      effects={[...(stage ? [t("reopenWhere", { stage: stage.name })] : []), ...reopenEffects(d).flatMap((k) => t(k).split(" · "))]}
      go={t("reopenGo")}
      going={t("saving")}
      busy={s.busy}
      error={s.error}
      onSend={() => to && void s.run(() => ctl.reopen({ stageId: to, reason: reason.trim() }), ctl.close, () => reason)}
    >
      <FieldLabel text={t("reopenAt")} />
      {stages.length ? stages.map((x, i) => <ChoiceRow key={x.id} first={i === 0} disabled={s.busy} testID={`crm.deal.reopen.stage.${i}`} label={x.name} on={to === x.id} onPress={() => setTo(x.id)} />) : <Text style={[styles.note, { color: c.textDim }]}>{t("noOpenStage")}</Text>}
      <FieldLabel text={t("reason")} />
      <Box testID="crm.deal.reopen.reason" label={t("reason")} value={reason} onChangeText={setReason} maxLength={500} />
    </TwoStep>
  );
}

/** op deals.delete — ย้อนไม่ได้ · สำเร็จแล้วจอ/แผงปิดเอง ข้อความขึ้นที่จอถัดไป */
function Delete({ ctl, d }: P) {
  const t = useCrmT();
  const key = dealKey(ctl, "delete");
  const kept = useKept<string>(key);
  const [reason, setReason] = useState(kept?.values ?? "");
  const fresh = useFresh(ctl.store);
  const gone = () => t("dealDeleted", { title: d.title });
  const s = useSend<string>({ who: ctl.who, what: t("deleteGo"), title: d.title, okText: gone, lateOk: gone, leaving: true, draftKey: key, why: kept?.why });
  return (
    <TwoStep id="delete" danger ctl={ctl} title={t("deleteDeal")} sub={d.title} fresh={fresh} unsure={s.unsure} ready={deleteReady({ reason, known: fresh.state === "ok" })} sure={t("deleteTitle", { title: d.title })} effects={deleteEffects(d).flatMap((k) => t(k).split(" · "))} go={t("deleteGo")} going={t("deleting")} busy={s.busy} error={s.error} onSend={() => void s.run(() => ctl.remove(reason.trim()), ctl.close, () => reason)}>
      <FieldLabel text={t("reason")} />
      <Box testID="crm.deal.delete.reason" label={t("reason")} value={reason} onChangeText={setReason} maxLength={500} autoFocus />
    </TwoStep>
  );
}

/** op deals.quote · deals.invoice — ปุ่มปิดระหว่างรอ · ไม่รู้ผล = ดูเอกสารจริงของดีลก่อนให้กดอีก และใช้รหัสกันซ้ำเดิม (dealMoney.ts DOC_BODY · entityAct.ts learnDeal) */
function Doc({ ctl, d, kind }: P & { kind: DocKind }) {
  const t = useCrmT();
  const { c } = useTheme();
  const name = t(kind === "quote" ? "issueQuote" : "issueInvoice");
  const doneText = t(kind === "quote" ? "quoteDone" : "invoiceDone");
  const made = useRef(true);
  /** เคยกดแล้วไม่รู้ผลในแผ่นนี้ */
  const [tried, setTried] = useState(false);
  const fresh = useFresh(ctl.store);
  const { retry } = fresh;
  const okText = () => (made.current ? doneText : t("docWas"));
  const s = useSend({ who: ctl.who, what: name, title: d.title, okText, lateOk: () => `${okText()} · “${d.title}”` });
  useEffect(() => {
    if (!s.unsure) return;
    setTried(true);
    retry();
  }, [s.unsure, retry]);
  const st = docState(kind, d);
  useAlready(st === "has" && !s.busy, ctl, tried ? doneText : t("docWas"));
  const why = docWhy(st);
  const known = fresh.state === "ok";
  const line = (label: string, value: string, big = false) => (
    <View style={styles.pair}>
      <Text style={[styles.pairL, { color: c.textDim }]}>{label}</Text>
      <Text style={[big ? styles.pairBig : styles.pairV, { color: c.text }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
  return (
    <CrmSheet visible onClose={ctl.close} testID={`crm.deal.${kind}-sheet`}>
      <SheetTitle title={name} sub={t("docNote")} />
      {line(t("docFor"), d.company ?? d.contact.name)}
      {/* ยอดจากเซิร์ฟเวอร์ (deals.get) */}
      {line(t("docAmount"), money(d.valueSatang), true)}
      {kind === "quote" ? <Text style={[styles.note, { color: c.textDim }]}>{t("quoteDays", { n: QUOTE_DAYS })}</Text> : null}
      {st === "ok" ? docNotes(kind, d).map((k) => <Text key={k} testID={`crm.deal.${kind}.note.${k}`} style={[styles.note, { color: c.textDim }]}>{t(k)}</Text>) : null}
      <FreshNote fresh={fresh} testID={`crm.deal.${kind}`} />
      <ErrorText testID={`crm.deal.${kind}.error`} text={known && why ? t(why) : known && s.unsure ? t("docNotYet") : s.error} />
      <View style={styles.cta}>
        <CtaButton
          flat
          testID={`crm.deal.${kind}.save`}
          label={s.busy ? t("issuing") : name}
          disabled={s.busy || !known || st !== "ok"}
          onPress={() =>
            void s.run(async () => {
              const r = await ctl.issue(kind);
              made.current = r.created;
              return r.why;
            }, ctl.close)
          }
        />
      </View>
    </CrmSheet>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  cta: { paddingTop: 14 },
  note: { fontSize: 15, lineHeight: 22, paddingTop: 6, paddingHorizontal: 4 },
  none: { fontSize: 15, lineHeight: 22, paddingVertical: 12 },
  wait: { paddingVertical: 24, textAlign: "center", fontSize: 16, lineHeight: 23 },
  pair: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 },
  pairL: { fontSize: 15, lineHeight: 21 },
  pairV: { flexShrink: 1, fontSize: 16, lineHeight: 23, fontWeight: "600", textAlign: "right" },
  pairBig: { flexShrink: 1, fontSize: 20, lineHeight: 28, fontWeight: "700", textAlign: "right", fontVariant: ["tabular-nums"] },
});
