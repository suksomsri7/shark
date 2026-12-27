// แผ่นของการทำหลายงานพร้อมกันในจอรายการ (K6a · ListSelect.png): มอบหมาย · ติดป้าย · กำหนดส่ง · ถามก่อนทำเสร็จ/เก็บ/ย้ายงานที่เสร็จแล้วออก
//   มอบหมายและติดป้าย = เพิ่มอย่างเดียว ของเดิมบนการ์ดอยู่ครบ · อ่านค่าเดิมที่บอร์ดไม่บอก (ผู้รับผิดชอบทุกคน · ใบสะท้อน) ก่อนให้กด ย้อนกลับจึงคืนได้ถูก
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { kanbanApi, openCards, ownersOf, type KbLabel, type Scope } from "./api";
import { Ask } from "./boardSheets";
import type { BoardData, BoardStore } from "./boardStore";
import { Avatar } from "./CardBody";
import { Choice, DuePick, H2, SheetWait, useSheetLoad } from "./cardSheets";
import type { Person } from "./cardStore";
import { dotColor } from "./colors";
import { knownDue, mirrorsIn } from "./listView";
import { useKbT } from "./strings";
import { CtaButton, KbSheet } from "./ui";

/** done.to = ย้ายเข้าคอลัมน์งานเสร็จที่เลือกเอง (ไม่มี = ปุ่ม "ทำเสร็จ") */
export type ManyStep = { step: "assign" | "label" | "due" | "drop" } | { step: "done"; to?: string } | { step: "moveDone"; to: string; n: number };
type Props = { open: ManyStep | null; ids: string[]; data: BoardData; store: BoardStore; scope: Scope; boardId: string; /** คนที่มอบงานได้ */ team: Person[]; onBack: () => void; /** สั่งไปแล้ว = ออกจากโหมดเลือก */ onDone: () => void };

export function ManySheets(p: Props) {
  const { open, ids, data, store } = p;
  const t = useKbT();
  const run = (go: () => void) => () => {
    go();
    p.onDone();
  };
  const n = ids.length;
  return (
    <KbSheet visible={!!open} onClose={p.onBack} testID="kanban.many.sheet">
      {!open ? null : open.step === "moveDone" ? (
        // op: cards.bulk (ย้ายคอลัมน์)
        <Ask title={t("moveDoneAsk")} note={t(data.sets ? "moveDoneBack" : "moveDoneNote", { n: open.n })} yes={t("moveYes")} onBack={p.onBack} onYes={run(() => store.moveMany(ids, open.to))} />
      ) : open.step === "assign" ? (
        <AssignMany {...p} />
      ) : open.step === "label" ? (
        <LabelMany {...p} />
      ) : open.step === "due" ? (
        <DueMany {...p} />
      ) : open.step === "done" ? (
        // op: cards.bulk (คอลัมน์งานเสร็จ)
        <Ask title={t("finishAsk", { n: data.columns.reduce((k, x) => k + x.cards.filter((card) => ids.includes(card.id) && !card.completedAt).length, 0) })} note={t("finishNote", { col: data.columns.find((x) => (open.to ? x.id === open.to : x.isDoneColumn))?.name ?? "" })} yes={t("markDone")} onBack={p.onBack} onYes={run(() => (open.to ? store.moveMany(ids, open.to) : store.finishMany(ids)))} />
      ) : (
        // op: cards.bulkArchive
        <Ask title={t("dropAsk", { n })} note={t("dropNote")} yes={t("archive")} onBack={p.onBack} onYes={run(() => store.archiveMany(ids))} />
      )}
    </KbSheet>
  );
}

const toggle = (s: ReadonlySet<string>, id: string): ReadonlySet<string> => {
  const n = new Set(s);
  if (!n.delete(id)) n.add(id);
  return n;
};

/** ใบสะท้อนในชุด: เซิร์ฟเวอร์รุ่นใหม่บอกในบอร์ด · รุ่นก่อนเทียบกับภาพรวม */
const findMirrors = async ({ ids, data, scope, boardId }: Pick<Props, "ids" | "data" | "scope" | "boardId">): Promise<Set<string>> => mirrorsIn(data.columns, ids, data.sets ? null : new Set((await openCards(scope, boardId)).map((x) => x.id)));

function AssignMany({ ids, data, store, scope, boardId, team, onDone }: Props) {
  const t = useKbT();
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const [had, setHad] = useState<Record<string, string[]>>({});
  const [mirrors, setMirrors] = useState<ReadonlySet<string>>(new Set());
  const { state, again } = useSheetLoad(async () => {
    const [who, m] = await Promise.all([ownersOf(scope, boardId), findMirrors({ ids, data, scope, boardId })]);
    setHad(who);
    setMirrors(m);
  });
  return (
    <>
      <H2>{t("assignMany")}</H2>
      {state !== "ok" ? (
        <SheetWait id="many-people" state={state} again={again} />
      ) : (
        <>
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {team.map((p, i) => (
              <Choice key={p.userId} testID={`kanban.many.person.${p.userId}`} first={i === 0} on={on.has(p.userId)} lead={<Avatar name={p.name} />} title={p.name} onPress={() => setOn(toggle(on, p.userId))} />
            ))}
          </ScrollView>
          {/* op: cards.bulk (addAssigneeUserIds) */}
          <Save disabled={!on.size} onPress={() => (store.assignMany(ids, team.filter((p) => on.has(p.userId)), had, mirrors), onDone())} />
        </>
      )}
    </>
  );
}

function LabelMany({ ids, data, store, scope, boardId, onDone }: Props) {
  const { c } = useTheme();
  const t = useKbT();
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const [all, setAll] = useState<KbLabel[]>([]);
  const [mirrors, setMirrors] = useState<ReadonlySet<string>>(new Set());
  const { state, again } = useSheetLoad(async () => {
    const [l, m] = await Promise.all([kanbanApi.labels(scope, boardId), findMirrors({ ids, data, scope, boardId })]);
    setAll(l);
    setMirrors(m);
  });
  return (
    <>
      <H2>{t("addLabels")}</H2>
      {state !== "ok" ? (
        <SheetWait id="many-labels" state={state} again={again} />
      ) : (
        <>
          <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
            {all.map((l, i) => (
              <Choice key={l.id} testID={`kanban.many.label.${l.id}`} first={i === 0} on={on.has(l.id)} lead={<View style={[styles.dot, { backgroundColor: dotColor(c, l.color) }]} />} title={l.name} onPress={() => setOn(toggle(on, l.id))} />
            ))}
            {all.length ? null : <Text style={[styles.note, { color: c.textDim }]}>{t("noLabels")}</Text>}
          </ScrollView>
          {/* op: cards.bulk (addLabelIds) */}
          {all.length ? <Save disabled={!on.size} onPress={() => (store.labelMany(ids, all.filter((l) => on.has(l.id)).map(({ id, name }) => ({ id, name })), mirrors), onDone())} /> : null}
        </>
      )}
    </>
  );
}

function DueMany({ ids, data, store, scope, boardId, onBack, onDone }: Props) {
  const t = useKbT();
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set());
  const { state, again } = useSheetLoad(async () => setKnown(knownDue(data.columns, data.sets ? new Set(ids) : new Set((await openCards(scope, boardId)).map((x) => x.id)))));
  const want = new Set(ids);
  const now = [...new Set(data.columns.flatMap((x) => x.cards.filter((k) => want.has(k.id)).map((k) => k.dueAt)))];
  if (state !== "ok")
    return (
      <>
        <H2>{t("due")}</H2>
        <SheetWait id="many-due" state={state} again={again} />
      </>
    );
  let sent = false;
  return (
    // op: cards.bulk (dueAt)
    <DuePick
      cur={now.length === 1 ? now[0]! : null}
      clear={now.some((x) => x !== null)}
      onSave={(dueAt) => {
        sent = true;
        store.dueMany(ids, dueAt, known);
      }}
      onClose={() => (sent ? onDone() : onBack())}
    />
  );
}

function Save({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const t = useKbT();
  return (
    <View style={styles.cta}>
      <CtaButton flat testID="kanban.many.save" label={t("doneBtn")} disabled={disabled} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  cta: { paddingTop: 14 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 4 },
  note: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingTop: 16 },
});
