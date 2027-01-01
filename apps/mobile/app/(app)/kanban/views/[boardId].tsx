// มุมมองที่บันทึกไว้ของบอร์ด (K7h · แบบแผนจอป้ายกำกับ Labels.png) — เข้าจากตั้งค่าบอร์ด หรือเมนู ⋯ ของจอรายการ (ผู้ดูก็มีมุมมองของตัวเอง)
//   เปลี่ยนชื่อ · ลบ · เรียง (op: views.update/delete/reorder) — ของฉัน = ได้เสมอ · ของทุกคนในบอร์ด = ผู้ดูแลบอร์ด · สร้าง/เปลี่ยนตัวกรองทำที่จอรายการ
import { useEffect, useState } from "react";
import { Pressable, StyleSheet } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { Ask, ErrorLine, useSubmit } from "@/src/features/kanban/boardSheets";
import { GAP_KEY, gapsOf, mayEditView, narrowWords, stateOf, VIEW_NAME_MAX, type BoardView } from "@/src/features/kanban/boardViews";
import { H2 } from "@/src/features/kanban/cardSheets";
import { Empty, List } from "@/src/features/kanban/HomeBody";
import { NameClashError, shiftView, type SetData } from "@/src/features/kanban/settingsStore";
import { ItemRow, Note, SettingsGate, SettingsScreen, SortBtn } from "@/src/features/kanban/settingsUi";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { CtaButton, KbSheet, useSheetPad } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";
import { useTheme } from "@/src/theme/index";

type Draft = { from: string; name: string };
type Open = { id: string; drop?: true; draft?: Draft };
/** "เฉพาะฉัน · เลยกำหนด · ป้ายด่วน" — ใครเห็น + กรองอะไร + ส่วนที่อยู่บนเว็บ · จอนี้ไม่รู้ชื่อคน/คอลัมน์ ใช้คำกลาง */
const viewAbout = (t: KbT, v: BoardView): string => [t(v.team ? "viewTeam" : "viewMine"), ...narrowWords(stateOf(v.config).narrow, t, { person: () => null, column: () => null }), ...gapsOf(v.config).map((g) => t(GAP_KEY[g]))].join(" · ");

export default function KanbanViewsScreen() {
  const t = useKbT();
  const [open, setOpen] = useState<Open | null>(null);
  const [sorting, setSorting] = useState(false);
  return (
    <SettingsGate>
      {(at) => (
        <SettingsScreen key={at.boardId} {...at} screen="views" parts="views" title={t("savedViews")} sheet={(ctl, d) => <ViewSheet ctl={ctl} d={d} open={open} setOpen={setOpen} />}>
          {(ctl, d) => {
            const list = d.views ?? [];
            const may = (v: BoardView) => d.can.views && mayEditView(v, d.role);
            if (d.noViews) return <Empty testID="kanban.views.denied" icon="lock" title={t("viewsDenied")} />;
            if (!list.length) return <Empty testID="kanban.views.empty" icon="bookmark" title={t("viewsEmpty")} sub={t("viewsEmptySub")} />;
            const moves = (v: BoardView, by: -1 | 1) => may(v) && shiftView(list, v.id, by) !== list;
            const canSort = list.some((v) => moves(v, 1));
            const sort = canSort && sorting;
            return (
              <>
                {canSort ? <SortBtn screen="views" on={sort} onPress={() => setSorting(!sort)} /> : null}
                <List>
                  {list.map((v, i) => (
                    <ItemRow
                      key={v.id}
                      screen="views"
                      id={v.id}
                      name={v.name}
                      sub={viewAbout(t, v)}
                      first={i === 0}
                      onPress={may(v) && !sort ? () => setOpen({ id: v.id }) : undefined}
                      sort={sort ? { up: moves(v, -1) ? () => ctl.store.shiftView(v.id, -1) : undefined, down: moves(v, 1) ? () => ctl.store.shiftView(v.id, 1) : undefined } : undefined}
                    />
                  ))}
                </List>
                {sort ? null : <Note>{t(list.some(may) ? "viewsNote" : "viewsNoteRead")}</Note>}
              </>
            );
          }}
        </SettingsScreen>
      )}
    </SettingsGate>
  );
}

function ViewSheet({ ctl, d, open, setOpen }: { ctl: SettingsCtl; d: SetData; open: Open | null; setOpen: (o: Open | null) => void }) {
  const t = useKbT();
  const close = () => setOpen(null);
  const v = open ? d.views?.find((x) => x.id === open.id) : undefined;
  // สิทธิ์หาย หรือมุมมองถูกลบไปแล้วขณะแผ่นเปิด = ไม่มีแผ่น
  const on = !!open && !!v && d.can.views && mayEditView(v, d.role);
  const lost = !!open && !on;
  useEffect(() => {
    if (lost) setOpen(null);
  }, [lost, setOpen]);
  const back = () => (open?.drop && v ? setOpen({ id: v.id, draft: open.draft }) : close());
  return (
    <KbSheet visible={on} onClose={close} onBack={back} testID="kanban.views.sheet">
      {!open || !v ? null : open.drop ? (
        // op: views.delete — ไม่มีคำสั่งกู้ ⇒ ปุ่มเด่น = ยังไม่ลบ
        <Ask danger keep title={t("viewDropAsk", { name: v.name })} note={t(v.team ? "viewDropNoteTeam" : "viewDropNote")} yes={t("deleteYes")} no={t("dropFieldNo")} onBack={back} onYes={() => (ctl.store.dropView(v.id), close())} />
      ) : (
        <ViewForm key={v.id} ctl={ctl} v={v} draft={open.draft} onClose={close} onDrop={(draft) => setOpen({ id: v.id, drop: true, draft })} />
      )}
    </KbSheet>
  );
}

function ViewForm({ ctl, v, draft, onClose, onDrop }: { ctl: SettingsCtl; v: BoardView; draft?: Draft; onClose: () => void; onDrop: (d: Draft) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [from, setFrom] = useState(draft?.from ?? v.name);
  const [name, setName] = useState(draft?.name ?? v.name);
  const { busy, error, run } = useSubmit(onClose, ctl.fail);
  const submit = () => {
    if (!name.trim() || busy) return;
    void run(async () => {
      try {
        await ctl.store.renameView(v.id, name.trim(), from); // op: views.update
      } catch (e) {
        if (e instanceof NameClashError) setFrom(e.latest.name); // เห็นของเขาแล้ว กดอีกครั้ง = ใช้ของเรา
        throw e;
      }
    }, () => {});
  };
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14}>
      <H2>{t("viewRename")}</H2>
      <TextInput testID="kanban.views.name" accessibilityLabel={t("viewRename")} value={name} onChangeText={setName} maxLength={VIEW_NAME_MAX} placeholder={t("viewName")} placeholderTextColor={c.placeholder} returnKeyType="done" onSubmitEditing={submit} style={[styles.field, { color: c.text, borderColor: c.divider }]} />
      <Text style={[styles.hint, { color: c.textDim }]}>{t("viewRenameNote")}</Text>
      <ErrorLine text={error} />
      <CtaButton flat testID="kanban.views.submit" label={busy ? t("saving") : t("save")} disabled={!name.trim() || busy} onPress={submit} />
      <Pressable testID="kanban.views.drop" accessibilityRole="button" onPress={() => onDrop({ from, name })} style={styles.drop}>
        <Text style={[styles.dropT, { color: c.status.fail }]}>{t("viewDrop")}</Text>
      </Pressable>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600" },
  hint: { fontSize: 16, lineHeight: 23, paddingTop: 8, paddingBottom: 14 },
  drop: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 6 },
  dropT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
