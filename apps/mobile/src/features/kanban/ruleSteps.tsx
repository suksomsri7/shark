// เนื้อของตัวสร้างกฎ 4 ขั้น (K7c) — อ่าน/แก้ร่างผ่าน RuleFormStore เท่านั้น · กติกาทั้งหมดอยู่ใน ruleForm.ts / ruleFormStore.ts
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import {
  ACT_MAIN, ACT_MORE, actSay, actsKept, addCond, CARD_VAR, cardless, clock, COND_MAIN, COND_MORE, condKey, condSay, cronOf, cronText, daysWord, DUE_MODES, dueMode, dueWord, dropAct, dropCond, dryCount, dryLook, drySay, editAct, editCond, editField, fieldValueWord, fieldWait, fits, hasCard, moreActs, hoisted,
  isMaskedUrl, isTick, MAX_ITEMS, messageOf, moveAct, NAME_MAX, nameOf, newAct, newCond, OPS_OF, pickField, setActType, setDueMode, setHoist, setWhen, skipsBlank, SOURCES, toWord, usesConds, WHEN_MAIN, WHEN_MORE, whenKey, whenSay, type Act, type ActType, type Cond, type CondKey, type FieldOp, type ListKey, type WhenKey,
} from "./ruleForm";
import type { Item } from "./ruleFormStore";
import { useReveal } from "./reveal";
import type { Sheet } from "./ruleSheets";
import { AddRound, Box, DoneCard, Hint, MiniBtn, PickCard, RowCard, SoftBtn, TextBox } from "./ruleUi";
import type { KbKey } from "./strings";
import type { RuleFormCtl } from "./useRuleForm";

type P = { f: RuleFormCtl; open: (s: Sheet) => void };

/** แผ่นเลือกหนึ่งข้อจากรายการของเซิร์ฟเวอร์ */
const listSheet = (id: string, title: string, list: ListKey, cur: string, onPick: (x: Item) => void, first?: { title: string; on: boolean; pick: () => void }): Sheet => ({
  kind: "list",
  id,
  title,
  list,
  first,
  rows: (items) => items.map((x) => ({ id: x.id, title: x.name, on: x.id === cur, color: list === "labels" ? (x.color ?? "SLATE") : undefined, face: list === "people", pick: () => onPick(x) })),
});

// ───────── ขั้น 1 ─────────
export function StepWhen({ f, open }: P) {
  const { t, w, store } = f;
  const d = f.state.draft!;
  const columns = f.state.lists.columns?.items ?? [];
  const on = whenKey(d);
  const pick = (k: WhenKey) => store.set((x) => setWhen(x, k, columns));
  const done = columns.find((x) => x.isDoneColumn);
  const sub = (k: WhenKey) => (k === "moved" ? (done ? t("rbW_movedSub", { col: done.name }) : t("rbW_movedSub0")) : k === "schedule" ? t("rbW_scheduleSub") : undefined);
  const other = on !== null && WHEN_MORE.includes(on);
  const known = cronOf(d.cron);
  const cron = known ?? { minute: 0, hour: 8, days: null };
  const col = hoisted(d);
  const mode = dueMode(d);
  return (
    <>
      {WHEN_MAIN.map((k) => (
        <PickCard key={k} testID={`kanban.rule.when.${k}`} title={t(`rbW_${k}`)} sub={sub(k)} on={on === k} onPress={() => pick(k)} />
      ))}
      <PickCard
        testID="kanban.rule.when.other"
        title={other ? t(`rbW_${on}`) : t("rbOther")}
        sub={other ? t("rbOtherOn") : t("rbOtherN", { n: WHEN_MORE.length })}
        on={other}
        go
        onPress={() => open({ kind: "list", id: "when", title: t("rbOther"), rows: () => WHEN_MORE.map((k) => ({ id: k, title: t(`rbW_${k}`), on: on === k, pick: () => pick(k) })) })}
      />
      {on === "moved" ? (
        <RowCard
          testID="kanban.rule.column"
          top
          label={t("rbColumn")}
          value={col ? w.name("columns", col.value) : t("rbAnyColumn")}
          onPress={() => open(listSheet("column", t("rbColumn"), "columns", col?.value ?? "", (x) => store.set((y) => setHoist(y, x.id)), { title: t("rbAnyColumn"), on: !col, pick: () => store.set((y) => setHoist(y, null)) }))}
        />
      ) : null}
      {on === "due" ? (
        <>
          <RowCard
            testID="kanban.rule.due"
            top
            label={t("rbDueRow")}
            value={mode === "before" ? t("rbDueBeforePick") : mode === "after" ? t("rbDueAfterPick") : dueWord(d, t)}
            onPress={() => open({ kind: "list", id: "due", title: t("rbDueRow"), rows: () => DUE_MODES.map((m) => ({ id: m, title: t(({ on: "rbDueOn", before: "rbDueBeforePick", after: "rbDueAfterPick", soon: "rbDueSoon", late: "rbDueLate" } as const)[m]), on: mode === m, pick: () => store.set((x) => setDueMode(x, m)) })) })}
          />
          {mode === "before" || mode === "after" ? <TextBox testID="kanban.rule.due-days" short label={t("rbDays")} value={d.due.days} onChangeText={(days) => store.set((x) => ({ ...x, due: { ...x.due, days } }))} keyboardType="number-pad" maxLength={3} note={t("rbDaysHint30")} /> : null}
        </>
      ) : null}
      {on === "schedule" ? (
        <>
          <RowCard testID="kanban.rule.weekdays" top label={t("rbWeekdays")} value={known ? daysWord(cron, w) : t("rbSayTime")} onPress={() => open({ kind: "days", days: cron.days, pick: (days) => store.set((x) => ({ ...x, cron: cronText({ ...cron, days }) })) })} />
          <RowCard testID="kanban.rule.hour" label={t("rbTime")} value={known ? clock(cron) : t("rbSayTime")} onPress={() => open({ kind: "hour", hour: cron.hour, pick: (hour) => store.set((x) => (known && hour === cron.hour ? x : { ...x, cron: cronText({ ...cron, hour, minute: 0 }) })) })} />
        </>
      ) : null}
      {on === "button" ? (
        <>
          <RowCard
            testID="kanban.rule.button-at"
            top
            label={t("rbButtonAt")}
            value={t(d.kind === "CARD_BUTTON" ? "rbOnCard" : "rbOnBoard")}
            onPress={() => open({ kind: "list", id: "button", title: t("rbButtonAt"), rows: () => (["CARD_BUTTON", "BOARD_BUTTON"] as const).map((k) => ({ id: k, title: t(k === "CARD_BUTTON" ? "rbOnCard" : "rbOnBoard"), on: d.kind === k, pick: () => store.set((x) => ({ ...x, kind: k })) })) })}
          />
          <Hint text={t("rbButtonNote")} />
        </>
      ) : null}
    </>
  );
}

// ───────── ขั้น 2 ─────────
const COND_TITLE: Record<CondKey, KbKey> = { "label:has": "rbCLabel", "label:not_has": "rbCNoLabel", "assignee:is": "rbCWho", "assignee:is_empty": "rbCNobody", "due:overdue": "rbCLate", "due:within_days": "rbCWithin", "due:none": "rbCNoDue", "column:is": "rbCCol", "column:is_not": "rbCNotCol", "source:is": "rbCSource", custom_field: "rbCField" };
const MAIN_TITLE: Partial<Record<CondKey, KbKey>> = { "label:has": "rbC_labelhas", "assignee:is": "rbC_assigneeis", "due:overdue": "rbC_dueoverdue" };

export function StepCards({ f, open }: P) {
  const { t, store } = f;
  const d = f.state.draft!;
  const conds = d.conds.filter((c) => !c.hoist);
  /** ค่าของเงื่อนไข: แผ่นเลือก แล้วค่อยใส่ (ไม่มีเงื่อนไขครึ่งใบค้างอยู่) · `c` = แก้ค่าของข้อเดิม */
  const ask = (key: CondKey, c?: Cond): Sheet | null => {
    const put = (value: string) => store.set((x) => (c ? editCond(x, c.k, { value }) : addCond(x, newCond(key, value))));
    const title = t(COND_TITLE[key]);
    if (key === "label:has" || key === "label:not_has") return listSheet("cond", title, "labels", c?.value ?? "", (x) => put(x.id));
    if (key === "assignee:is") return listSheet("cond", title, "people", c?.value ?? "", (x) => put(x.id));
    if (key === "column:is" || key === "column:is_not") return listSheet("cond", title, "columns", c?.value ?? "", (x) => put(x.id));
    if (key === "source:is") return { kind: "list", id: "cond", title, rows: () => SOURCES.map((s) => ({ id: s, title: t(`rbSrc${s}`), on: c?.value === s, pick: () => put(s) })) };
    if (key === "custom_field")
      return {
        kind: "list",
        id: "cond",
        title,
        list: "fields",
        none: t("rbNoFields"),
        rows: (items) =>
          items
            .filter((x) => x.type && OPS_OF[x.type]?.length)
            .map((x) => ({ id: x.id, title: x.name, on: c?.fieldId === x.id, pick: () => store.set((y) => pickField(y, c?.k, x.id, x.type!)) })),
      };
    return null;
  };
  const start = (key: CondKey) => {
    const s = ask(key);
    if (s) open(s);
    else store.set((x) => addCond(x, newCond(key, key === "due:within_days" ? "3" : "")));
  };
  const more = (keys: readonly CondKey[], title: string) => open({ kind: "list", id: "conds", title, rows: () => keys.map((k) => ({ id: k.replace(":", "-"), title: t(COND_TITLE[k]), on: false, keep: ask(k) !== null, pick: () => start(k) })) });
  const off = !usesConds(d.kind);
  if (!conds.length)
    return off ? (
      <Box testID="kanban.rule.no-conds">
        <Hint text={t("rbNoConds")} />
      </Box>
    ) : (
      <>
        <PickCard testID="kanban.rule.cards.all" title={t("rbAll")} sub={t("rbAllSub")} on onPress={() => {}} />
        {COND_MAIN.map((k) => (
          <PickCard key={k} testID={`kanban.rule.cards.${k.replace(":", "-")}`} title={t(MAIN_TITLE[k]!)} go onPress={() => start(k)} />
        ))}
        <PickCard testID="kanban.rule.cards.more" title={t("rbMoreCond")} sub={t("rbOtherN", { n: COND_MORE.length })} go onPress={() => more(COND_MORE, t("rbMoreCond"))} />
      </>
    );
  return (
    <>
      {off ? <Hint testID="kanban.rule.conds-off" text={t("rbCondsOff")} /> : conds.length > 1 ? <Hint text={t("rbAllMatch")} /> : null}
      {conds.map((c, i) => (
        <CondCard key={c.k} f={f} c={c} i={i} open={open} ask={ask} />
      ))}
      {off || d.conds.length >= MAX_ITEMS ? null : <AddRound testID="kanban.rule.cond-add" label={t("rbAddCond")} onPress={() => more([...COND_MAIN, ...COND_MORE], t("rbAddCond"))} />}
    </>
  );
}

function CondCard({ f, c, i, open, ask }: P & { c: Cond; i: number; ask: (key: CondKey, c?: Cond) => Sheet | null }) {
  const { t, w, store } = f;
  const key = condKey(c);
  const known = key in COND_TITLE;
  const title = known ? t(COND_TITLE[key]) : t("rbCOther");
  const id = `kanban.rule.cond.${i}`;
  const field = key === "custom_field" ? f.state.lists.fields?.items?.find((x) => x.id === c.fieldId) : undefined;
  const type = field?.type ?? null;
  const ops = type ? OPS_OF[type] : [];
  const tick = isTick(c, type);
  const wait = key === "custom_field" ? fieldWait(c, w) : null;
  const value = c.field === "column" ? w.name("columns", c.value) : c.field === "label" ? w.name("labels", c.value) : c.field === "assignee" ? w.name("people", c.value) : c.field === "source" ? t(`rbSrc${c.value}` as KbKey) : "";
  const sheet = known && key !== "custom_field" ? ask(key, c) : null;
  return (
    <DoneCard testID={id} title={title} right={<MiniBtn testID={`${id}.drop`} icon="x" label={t("rbDropCond", { x: condSay(c, w) })} onPress={() => store.set((d) => dropCond(d, c.k))} />}>
      {sheet ? <InRow testID={`${id}.value`} label={t(({ column: "rbColumn", label: "rbLabel", assignee: "rbPerson", source: "rbFrom" } as const)[c.field as "column"] ?? "rbValue")} value={value} onPress={() => open(sheet)} /> : null}
      {key === "due:within_days" ? <InText testID={`${id}.days`} label={t("rbDays")} value={c.value} numeric onChange={(v) => store.set((d) => editCond(d, c.k, { value: v }))} /> : null}
      {key === "custom_field" ? (
        <>
          <InRow testID={`${id}.field`} label={t("rbFieldRow")} value={w.name("fields", c.fieldId)} onPress={() => open(ask(key, c)!)} />
          <InRow
            testID={`${id}.op`}
            label={t("rbCompare")}
            value={t(`rbOp_${c.op}` as KbKey)}
            onPress={ops.some((o) => o !== c.op) ? () => open({ kind: "list", id: "op", title: t("rbCompare"), rows: () => ops.map((o: FieldOp) => ({ id: o, title: t(`rbOp_${o}`), on: c.op === o, pick: () => store.set((d) => editField(d, c.k, { op: o }, type)) })) }) : undefined}
          />
          {wait ? (
            <InRow testID={`${id}.wait`} label={t("rbValue")} value={wait} />
          ) : tick || (type === "SELECT" && field?.choices?.length) ? (
            <InRow
              testID={`${id}.pick`}
              label={t("rbValue")}
              value={c.value ? fieldValueWord(c, w) : t("rbChoose")}
              onPress={() => open({ kind: "list", id: "value", title: t("rbValue"), rows: () => (tick ? ["true", "false"] : field!.choices!).map((v, n) => ({ id: String(n), title: tick ? t(v === "true" ? "rbYes" : "rbNo") : v, on: c.value === v, pick: () => store.set((d) => editField(d, c.k, { value: v }, type)) })) })}
            />
          ) : (
            <InText testID={`${id}.text`} label={t("rbValue")} value={c.value} numeric={type ? type === "NUMBER" : c.vtype === "number"} onChange={(v) => store.set((d) => editField(d, c.k, { value: v }, type))} />
          )}
          {type === "DATE" ? <Hint inCard testID={`${id}.date`} text={t("rbDateHint")} /> : null}
          {skipsBlank(c, type) ? <Hint inCard testID={`${id}.blank`} text={t("rbSkipsBlank")} /> : null}
        </>
      ) : null}
    </DoneCard>
  );
}
/** แถวในการ์ดของเงื่อนไข */
function InRow({ testID, label, value, onPress }: { testID: string; label: string; value: string; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <>
      <Text style={[styles.inL, { color: c.textDim }]}>{label}</Text>
      <Text style={[styles.inV, { color: c.text }, onPress && styles.under]} numberOfLines={2}>
        {value}
      </Text>
    </>
  );
  const line = [styles.inRow, { borderTopColor: c.divider }];
  return onPress ? (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label} ${value}`} style={line}>
      {body}
    </Pressable>
  ) : (
    <View testID={testID} style={line}>
      {body}
    </View>
  );
}
function InText({ testID, label, value, numeric = false, onChange }: { testID: string; label: string; value: string; numeric?: boolean; onChange: (v: string) => void }) {
  const { c } = useTheme();
  const { ref, ...focus } = useReveal();
  return (
    <View ref={ref} collapsable={false} style={[styles.inRow, { borderTopColor: c.divider }]}>
      <Text style={[styles.inL, { color: c.textDim }]}>{label}</Text>
      <TextInput {...focus} testID={testID} accessibilityLabel={label} value={value} onChangeText={onChange} keyboardType={numeric ? "numbers-and-punctuation" : "default"} maxLength={numeric ? 20 : 500} autoCorrect={false} placeholder="…" placeholderTextColor={c.placeholder} style={[styles.inText, { color: c.text, borderColor: c.divider }]} />
    </View>
  );
}

// ───────── ขั้น 3 ─────────
export function StepDo({ f, open }: P) {
  const { t, w, store } = f;
  const d = f.state.draft!;
  const k = store.openAct;
  const a = d.acts.find((x) => x.k === k);
  const add = () => {
    const x = newAct();
    store.set((y) => ({ ...y, acts: [...y.acts, x] }));
    store.edit(x.k);
  };
  const more = d.acts.length < MAX_ITEMS ? <AddRound testID="kanban.rule.act-add" label={t("rbAddAct")} onPress={add} /> : null;
  if (a)
    return (
      <>
        <ActEdit f={f} a={a} open={open} />
        {d.acts.length === 1 && a.type ? more : null}
      </>
    );
  return (
    <>
      <Hint text={t("rbActOrder")} />
      {d.acts.map((x, i) => {
        const say = actSay(x, w);
        const id = `kanban.rule.act.${i}`;
        return (
          <DoneCard
            key={x.k}
            testID={id}
            title={`${i + 1}. ${say.charAt(0).toUpperCase()}${say.slice(1)}`}
            onPress={() => store.edit(x.k)}
            right={
              <>
                <MiniBtn testID={`${id}.up`} icon="arrow-up" label={t("rbActUp", { x: say })} off={i === 0} onPress={() => store.set((y) => moveAct(y, x.k, -1))} />
                <MiniBtn testID={`${id}.down`} icon="arrow-down" label={t("rbActDown", { x: say })} off={i === d.acts.length - 1} onPress={() => store.set((y) => moveAct(y, x.k, 1))} />
                <MiniBtn testID={`${id}.drop`} icon="x" label={t("rbActDrop", { x: say })} onPress={() => store.set((y) => dropAct(y, x.k))} />
              </>
            }
          >
            <Lone inCard f={f} a={x} testID={`${id}.lone`} />
          </DoneCard>
        );
      })}
      {more}
    </>
  );
}

/** กฎเดิม (เช่นจากเว็บ) ที่ข้อนี้ทำไม่ได้เพราะไม่มีการ์ด: บันทึกต่อได้ แต่บอกว่าจะล้มทุกครั้ง */
function Lone({ f, a, testID, inCard = false }: { f: RuleFormCtl; a: Act; testID: string; inCard?: boolean }) {
  // เหตุเดียวกันขึ้นเหนือปุ่มอยู่แล้ว = ไม่บอกซ้ำ
  const p = f.state.problem?.act === a.k ? null : cardless(f.state.draft!, a, f.w);
  return p ? <Hint inCard={inCard} testID={testID} text={f.t(p.key, p.vars)} /> : null;
}

function ActEdit({ f, a, open }: P & { a: Act }) {
  const { t, store } = f;
  const d = f.state.draft!;
  const card = hasCard(d.kind);
  /** กฎที่ไม่มีการ์ด: เหลือเฉพาะที่ทำได้จริง (ข้อที่เลือกไว้แล้วยังเห็นอยู่) */
  const can = (x: ActType) => card || x === a.type || fits(d.kind, newAct(x));
  const main = ACT_MAIN.filter(can);
  const rest = moreActs(a.type).filter(can);
  const pick = (x: ActType) => store.set((y) => setActType(y, a.k, x));
  const other = a.type !== null && (ACT_MORE as readonly string[]).includes(a.type);
  return (
    <>
      {card ? null : <Hint testID="kanban.rule.cardless" text={t("rbCardless")} />}
      {main.map((x) => (
        <PickCard key={x} testID={`kanban.rule.do.${x}`} title={t(`rbA_${x}`)} on={a.type === x} onPress={() => pick(x)} />
      ))}
      <PickCard
        testID="kanban.rule.do.other"
        title={other ? t(`rbA_${a.type!}`) : t("rbOther")}
        sub={other ? t("rbOtherOn") : t("rbOtherN", { n: rest.length })}
        on={other}
        go
        onPress={() => open({ kind: "list", id: "do", title: t("rbOther"), rows: () => rest.map((x) => ({ id: x, title: t(`rbA_${x}`), on: a.type === x, pick: () => pick(x) })) })}
      />
      <ActFields f={f} a={a} open={open} />
      <Lone f={f} a={a} testID="kanban.rule.lone" />
    </>
  );
}

function ActFields({ f, a, open }: P & { a: Act }) {
  const { t, w, store } = f;
  const d = f.state.draft!;
  const put = (p: Partial<Act>) => store.set((x) => editAct(x, a.k, p));
  const row = (testID: string, label: string, list: ListKey, cur: string, set: (id: string) => void, first?: { title: string; pick: () => void }, top = true) => (
    <RowCard testID={testID} top={top} label={label} value={cur ? w.name(list, cur) : (first?.title ?? t("rbChoose"))} empty={!cur && !first} onPress={() => open(listSheet("ref", label, list, cur, (x) => set(x.id), first ? { ...first, on: !cur } : undefined))} />
  );
  const two = (testID: string, label: string, cur: boolean, no: string, yes: string, set: (on: boolean) => void, top = false) => (
    <RowCard testID={testID} top={top} label={label} value={cur ? yes : no} onPress={() => open({ kind: "list", id: "two", title: label, rows: () => [false, true].map((v) => ({ id: String(v), title: v ? yes : no, on: cur === v, pick: () => set(v) })) })} />
  );
  switch (a.type) {
    case "notify":
      return (
        <>
          <RowCard testID="kanban.rule.to" top label={t("rbNotifyWho")} value={toWord(a.to, w)} empty={Array.isArray(a.to) && !a.to.length} onPress={() => open({ kind: "who", to: a.to, groups: hasCard(d.kind) ? ["admins", "assignees", "creator"] : ["admins"], pick: (to) => put({ to }) })} />
          <TextBox testID="kanban.rule.message" label={t("rbMessage")} value={messageOf(d, a, w)} onChangeText={(message) => put({ message })} multiline maxLength={500} style={styles.short} note={hasCard(d.kind) ? t("rbVars", { card: CARD_VAR }) : undefined} />
        </>
      );
    case "assign":
      return row("kanban.rule.person", t("rbAssignTo"), "people", a.userId, (userId) => put({ userId }));
    case "move_column":
      return row("kanban.rule.to-column", t("rbMoveTo"), "columns", a.columnId, (columnId) => put({ columnId }));
    case "add_label":
    case "remove_label":
      return row("kanban.rule.label", t("rbLabel"), "labels", a.labelId, (labelId) => put({ labelId }));
    case "comment":
      return <TextBox testID="kanban.rule.text" top label={t("rbCommentText")} value={a.text} onChangeText={(text) => put({ text })} multiline maxLength={2000} note={t("rbVars", { card: CARD_VAR })} />;
    case "set_due":
      return (
        <>
          {two("kanban.rule.due-from", t("rbDueFrom"), a.keep === true, t("rbFromRun"), t("rbFromDue"), (keep) => put({ keep }), true)}
          {two("kanban.rule.due-dir", t("rbDirRow"), a.back, t("rbForward"), t("rbBackward"), (back) => put({ back }))}
          <TextBox testID="kanban.rule.offset" short label={t("rbDays")} value={a.days} onChangeText={(days) => put({ days })} keyboardType="number-pad" maxLength={4} note={t("rbDays365")} />
        </>
      );
    case "add_checklist":
      return (
        <>
          {row("kanban.rule.steps-from", t("rbStepsFrom"), "templates", a.templateId, (templateId) => put({ templateId }), { title: t("rbTyped"), pick: () => put({ templateId: "" }) })}
          {a.templateId ? null : (
            <>
              <TextBox testID="kanban.rule.steps-name" label={t("rbStepsName")} value={a.title} onChangeText={(title) => put({ title })} maxLength={120} placeholder={t("rbStepsNameHint")} />
              <TextBox testID="kanban.rule.steps-text" label={t("rbStepsText")} value={a.items} onChangeText={(items) => put({ items })} multiline maxLength={10_000} />
            </>
          )}
        </>
      );
    case "create_card":
      return (
        <>
          <TextBox testID="kanban.rule.card-title" top label={t("rbCardTitle")} value={a.title} onChangeText={(title) => put({ title })} maxLength={200} note={hasCard(d.kind) ? t("rbVars", { card: CARD_VAR }) : undefined} />
          {row("kanban.rule.to-board", t("rbToBoard"), "boards", a.boardId, (boardId) => boardId !== a.boardId && put({ boardId, toColumnId: "" }), undefined, false)}
          {a.boardId ? row("kanban.rule.to-board-column", t("rbToColumn"), `cols:${a.boardId}`, a.toColumnId, (toColumnId) => put({ toColumnId }), { title: t("rbFirstColumn"), pick: () => put({ toColumnId: "" }) }, false) : null}
          {row("kanban.rule.card-person", t("rbAssignTo"), "people", a.userId, (userId) => put({ userId }), { title: t("rbNoPerson"), pick: () => put({ userId: "" }) }, false)}
        </>
      );
    case "open_approval":
      return <TextBox testID="kanban.rule.baht" top label={t("rbAmount")} value={a.baht} onChangeText={(baht) => put({ baht })} keyboardType="decimal-pad" maxLength={16} placeholder={t("rbAmountHint")} style={styles.right} />;
    case "webhook":
      return <TextBox testID="kanban.rule.url" top label={t("rbUrl")} value={a.url} onChangeText={(url) => put({ url })} autoCapitalize="none" autoComplete="off" keyboardType="url" maxLength={500} placeholder="https://" note={!isMaskedUrl(a.url) ? t("rbUrlNote") : actsKept(d) ? t("rbUrlMasked") : undefined} />;
    case "unassign_all":
      return <Hint text={t("rbUnassignNote")} />;
    case "archive":
      return <Hint text={t("rbArchiveNote")} />;
    default:
      return null;
  }
}

// ───────── ขั้น 4 ─────────
const SHOW = 20;
export function StepName({ f, boardName }: { f: RuleFormCtl; boardName: string }) {
  const { c } = useTheme();
  const { t, w, store, state } = f;
  const d = state.draft!;
  const [listed, setListed] = useState(false);
  const conds = d.conds.filter((x) => !x.hoist);
  const look = dryLook(d.kind);
  const { dry } = state;
  const line = (text: string, i: number | string) => (
    <Text key={i} style={[styles.say, { color: c.text }]}>
      {text}
    </Text>
  );
  const with_ = !usesConds(d.kind) ? [] : conds.length ? conds.map((x, i) => t(i ? "rbSayAnd" : "rbSayIf", { x: condSay(x, w) })) : [t("rbSayAll")];
  return (
    <>
      <TextBox testID="kanban.rule.name" strong label={t("rbName")} value={d.name ?? nameOf(d, w)} onChangeText={(name) => store.set((x) => ({ ...x, name }))} maxLength={NAME_MAX} editable={!state.busy} />
      <Box testID="kanban.rule.summary">
        <Text style={[styles.sumT, { color: c.textDim }]}>{t("rbSummary")}</Text>
        {line(whenSay(d, w), "when")}
        {with_.map((x, i) => line(x, `c${i}`))}
        {d.acts.map((x, i) => line(t(i ? "rbSayThen" : "rbSayDo", { x: actSay(x, w) }), `a${i}`))}
        {boardName ? <Text style={[styles.sumT, styles.sumB, { color: c.textDim }]}>{t("rbSumBoard", { board: boardName })}</Text> : null}
      </Box>
      {!look ? (
        <Hint testID="kanban.rule.no-try" text={t("rbTryNo")} />
      ) : (
        <>
          {/* op: automation.rules.dryRun */}
          <SoftBtn testID="kanban.rule.try" label={dry?.busy ? t("rbTrying") : t(look === "back" ? "rbTryBack" : "rbTryAhead")} disabled={state.busy || !!dry?.busy} onPress={() => void store.tryRun()} />
          {dry?.busy ? (
            <ActivityIndicator testID="kanban.rule.trying" color={c.textDim} style={styles.spin} />
          ) : dry?.error ? (
            <Text testID="kanban.rule.try-error" accessibilityLiveRegion="polite" style={[styles.note, { color: c.status.fail }]}>
              {t("rbTryFail", { why: dry.error })}
            </Text>
          ) : (
            <Text testID="kanban.rule.try-result" accessibilityLiveRegion="polite" style={[styles.note, { color: c.textDim }]}>
              {dry?.result ? `${drySay(d, dry.result.total, t)}\n${t("rbTriedNote")}` : t("rbTryHint")}
            </Text>
          )}
          {dry?.result?.cards.length ? (
            <>
              <Pressable testID="kanban.rule.try-toggle" onPress={() => setListed(!listed)} accessibilityRole="button" accessibilityState={{ expanded: listed }} style={styles.link}>
                <Text style={[styles.linkT, { color: c.text }]}>{t(listed ? "rbTryHide" : "rbTryShow")}</Text>
              </Pressable>
              {listed ? (
                <Box testID="kanban.rule.try-cards">
                  {dry.result.cards.slice(0, SHOW).map((x) => (
                    <Text key={x.id} style={[styles.card, { color: c.text }]}>
                      {x.no === null ? x.title : `#${x.no} ${x.title}`}
                    </Text>
                  ))}
                  {dry.result.total > SHOW ? <Text style={[styles.card, { color: c.textDim }]}>{t("rbTryMore", { n: dryCount(dry.result.total - SHOW, dry.result.total, t) })}</Text> : null}
                </Box>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  inRow: { minHeight: 48, borderTopWidth: 1, marginRight: 10, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  inL: { width: 108, fontSize: 16, lineHeight: 22 },
  inV: { flex: 1, minWidth: 0, fontSize: 16, lineHeight: 23, fontWeight: "600" },
  under: { textDecorationLine: "underline" },
  inText: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 0, fontSize: 17, fontWeight: "600" },
  short: { minHeight: 56 },
  right: { textAlign: "right", fontSize: 22, paddingRight: 6 },
  say: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
  sumT: { fontSize: 16, lineHeight: 22, paddingBottom: 4 },
  sumB: { paddingTop: 6, paddingBottom: 0 },
  note: { fontSize: 16, lineHeight: 23, textAlign: "center", paddingTop: 10 },
  spin: { paddingVertical: 14 },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  linkT: { fontSize: 16, lineHeight: 22, fontWeight: "600", textDecorationLine: "underline" },
  card: { fontSize: 16, lineHeight: 23, paddingVertical: 5 },
});
