// แม่แบบการ์ดของบอร์ด (K7h · แบบแผนจอป้ายกำกับ Labels.png) — เข้าจากตั้งค่าบอร์ด · แก้/ลบ/เรียง = ผู้ดูแลบอร์ด (op: templates.cards.update/delete/reorder)
//   สร้างใหม่ทำจากการ์ดจริงเท่านั้น (เมนู ⋯ ของการ์ด · op: templates.cards.create) ⇒ จอนี้ไม่มีปุ่ม +
//   🔴 เซิร์ฟเวอร์ไม่ส่งรายละเอียดของแม่แบบมา ⇒ แอปแสดงของเดิมไม่ได้ เขียนใหม่ = แทนทั้งหมด (บอกก่อน) · ไม่แตะ = ไม่ส่ง
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet } from "react-native";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text, TextInput } from "@/src/components/ui/text";
import { Ask, ErrorLine, useSubmit } from "@/src/features/kanban/boardSheets";
import { H2 } from "@/src/features/kanban/cardSheets";
import { TPL_NAME_MAX } from "@/src/features/kanban/cardTemplates";
import { Empty, List } from "@/src/features/kanban/HomeBody";
import { NameClashError, type SetData } from "@/src/features/kanban/settingsStore";
import { ItemRow, Note, SettingsGate, SettingsScreen, SortBtn } from "@/src/features/kanban/settingsUi";
import { useKbT } from "@/src/features/kanban/strings";
import { CtaButton, KbSheet, useSheetPad } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";
import type { CardTemplate } from "@/src/features/kanban/wire";
import { useTheme } from "@/src/theme/index";

const TITLE_MAX = 300;
const DETAIL_MAX = 5000;
type Draft = { from: { name: string; title: string }; name: string; title: string; /** null = ไม่ได้เปิดช่องเขียนใหม่ */ detail: string | null };
type Open = { id: string; drop?: true; /** ที่แก้ค้างไว้ก่อนกดลบ */ draft?: Draft };

export default function KanbanTemplatesScreen() {
  const t = useKbT();
  const [open, setOpen] = useState<Open | null>(null);
  const [sorting, setSorting] = useState(false);
  return (
    <SettingsGate>
      {(at) => (
        <SettingsScreen key={at.boardId} {...at} screen="templates" parts="templates" title={t("tplTitle")} sheet={(ctl, d) => <TemplateSheet ctl={ctl} d={d} open={open} setOpen={setOpen} />}>
          {(ctl, d) => {
            const list = d.templates ?? [];
            const can = d.can.templates;
            if (d.noTemplates) return <Empty testID="kanban.templates.denied" icon="lock" title={t("tplDenied")} />;
            if (!list.length) return <Empty testID="kanban.templates.empty" icon="copy" title={t("tplEmpty")} sub={can ? t("tplEmptySub") : undefined} />;
            const sort = can && sorting && list.length > 1;
            return (
              <>
                {can && list.length > 1 ? <SortBtn screen="templates" on={sort} onPress={() => setSorting(!sort)} /> : null}
                <List>
                  {list.map((x, i) => (
                    <ItemRow
                      key={x.id}
                      screen="templates"
                      id={x.id}
                      name={x.name}
                      sub={[x.title, x.steps ? t("stepsN", { n: x.steps }) : ""].filter(Boolean).join(" · ")}
                      first={i === 0}
                      onPress={can && !sort ? () => setOpen({ id: x.id }) : undefined}
                      sort={sort ? { up: i > 0 ? () => ctl.store.shiftTemplate(x.id, -1) : undefined, down: i < list.length - 1 ? () => ctl.store.shiftTemplate(x.id, 1) : undefined } : undefined}
                    />
                  ))}
                </List>
                {can && !sort ? <Note>{t("tplNote")}</Note> : null}
              </>
            );
          }}
        </SettingsScreen>
      )}
    </SettingsGate>
  );
}

function TemplateSheet({ ctl, d, open, setOpen }: { ctl: SettingsCtl; d: SetData; open: Open | null; setOpen: (o: Open | null) => void }) {
  const t = useKbT();
  const close = () => setOpen(null);
  const x = open ? d.templates?.find((q) => q.id === open.id) : undefined;
  // สิทธิ์หาย หรือแม่แบบถูกลบไปแล้วขณะแผ่นเปิด = ไม่มีแผ่น
  const on = !!open && !!x && d.can.templates;
  const lost = !!open && !on;
  useEffect(() => {
    if (lost) setOpen(null);
  }, [lost, setOpen]);
  const back = () => (open?.drop && x ? setOpen({ id: x.id, draft: open.draft }) : close());
  return (
    <KbSheet visible={on} onClose={close} onBack={back} testID="kanban.templates.sheet">
      {!open || !x ? null : open.drop ? (
        // op: templates.cards.delete — ไม่มีคำสั่งกู้ ⇒ ปุ่มเด่น = ยังไม่ลบ
        <Ask danger keep title={t("tplDropAsk", { name: x.name })} note={t("tplDropNote")} yes={t("deleteYes")} no={t("dropFieldNo")} onBack={back} onYes={() => (ctl.store.dropTemplate(x.id), close())} />
      ) : (
        <TemplateForm key={x.id} ctl={ctl} x={x} draft={open.draft} onClose={close} onDrop={(draft) => setOpen({ id: x.id, drop: true, draft })} />
      )}
    </KbSheet>
  );
}

function TemplateForm({ ctl, x, draft, onClose, onDrop }: { ctl: SettingsCtl; x: CardTemplate; draft?: Draft; onClose: () => void; onDrop: (d: Draft) => void }) {
  const { c } = useTheme();
  const t = useKbT();
  const pad = useSheetPad();
  const [from, setFrom] = useState(draft?.from ?? { name: x.name, title: x.title }); // ค่าตอนเปิดแผ่น (หรือของคนอื่นที่เพิ่งบอกไป)
  const [name, setName] = useState(draft?.name ?? x.name);
  const [title, setTitle] = useState(draft?.title ?? x.title);
  const [detail, setDetail] = useState<string | null>(draft?.detail ?? null);
  const { busy, error, run } = useSubmit(onClose, ctl.fail);
  const ready = !!name.trim() && !!title.trim() && !busy;
  const submit = () => {
    if (!ready) return;
    void run(async () => {
      try {
        // op: templates.cards.update
        await ctl.store.editTemplate(x.id, { name: name.trim(), title: title.trim(), ...(detail?.trim() ? { detail: detail.trim() } : {}) }, from);
      } catch (e) {
        if (e instanceof NameClashError) setFrom({ name: e.latest.name, title: e.latest.title ?? from.title }); // เห็นของเขาแล้ว กดอีกครั้ง = ใช้ของเรา
        throw e;
      }
    }, () => {});
  };
  const input = (testID: string, text: string, value: string, onChange: (v: string) => void, max: number) => (
    <>
      <Text style={[styles.lbl, { color: c.textDim }]}>{text}</Text>
      <TextInput testID={testID} accessibilityLabel={text} value={value} onChangeText={onChange} maxLength={max} returnKeyType="done" placeholder={text} placeholderTextColor={c.placeholder} style={[styles.field, { color: c.text, borderColor: c.divider }]} />
    </>
  );
  return (
    <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
      <H2>{t("tplEdit")}</H2>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {input("kanban.templates.name", t("tplName"), name, setName, TPL_NAME_MAX)}
        {input("kanban.templates.title", t("tplCardTitle"), title, setTitle, TITLE_MAX)}
        {detail === null ? (
          <Pressable testID="kanban.templates.detail-open" onPress={() => setDetail("")} accessibilityRole="button" style={styles.more}>
            <Text style={[styles.moreT, { color: c.text }]}>{t("tplDetailNew")}</Text>
          </Pressable>
        ) : (
          <>
            <Text style={[styles.lbl, { color: c.textDim }]}>{t("detail")}</Text>
            {/* อยู่เหนือช่อง: จอเตี้ยต้องเห็นก่อนพิมพ์ */}
            <Text testID="kanban.templates.detail-note" style={[styles.hint, { color: c.textDim }]}>{t("tplDetailNote")}</Text>
            <TextInput testID="kanban.templates.detail" accessibilityLabel={t("detail")} value={detail} onChangeText={setDetail} autoFocus multiline maxLength={DETAIL_MAX} textAlignVertical="top" {...(Platform.OS === "web" ? { rows: 4 } : null)} style={[styles.area, { color: c.text, borderColor: c.divider }]} />
          </>
        )}
      </ScrollView>
      <ErrorLine text={error} />
      <CtaButton flat testID="kanban.templates.submit" label={busy ? t("saving") : t("save")} disabled={!ready} onPress={submit} />
      <Pressable testID="kanban.templates.drop" accessibilityRole="button" onPress={() => onDrop({ from, name, title, detail })} style={styles.drop}>
        <Text style={[styles.dropT, { color: c.status.fail }]}>{t("tplDrop")}</Text>
      </Pressable>
    </KeyboardFrame>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  list: { flexGrow: 0, flexShrink: 1, marginBottom: 14 },
  lbl: { fontSize: 15, lineHeight: 21, paddingTop: 6, paddingBottom: 6 },
  field: { borderWidth: 1.5, borderRadius: 16, minHeight: 54, paddingHorizontal: 16, paddingVertical: 0, fontSize: 17, fontWeight: "600", marginBottom: 6 },
  area: { minHeight: 116, maxHeight: 220, borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, lineHeight: 23 },
  hint: { fontSize: 16, lineHeight: 23, paddingBottom: 8 },
  more: { minHeight: 48, justifyContent: "center" },
  moreT: { fontSize: 16, lineHeight: 23, fontWeight: "600", textDecorationLine: "underline" },
  drop: { minHeight: 48, alignItems: "center", justifyContent: "center", marginTop: 6 },
  dropT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
});
