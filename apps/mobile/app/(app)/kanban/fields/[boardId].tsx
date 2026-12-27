// ช่องข้อมูลเพิ่มเติมของบอร์ด (K7g · แบบแผนจอป้ายกำกับ Labels.png) — เข้าจากตั้งค่าบอร์ด · จัดการได้เฉพาะผู้ดูแลบอร์ด (op: fields.create/update/delete/reorder)
//   บทบาทอื่นที่เปิดมาถึงจอนี้ = เห็นรายการอย่างเดียว (op: fields.list) · เซิร์ฟเวอร์ไม่ให้ดู = บอกว่าไม่มีสิทธิ์
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { Ask } from "@/src/features/kanban/boardSheets";
import { FieldForm, type FieldDraft } from "@/src/features/kanban/fieldForm";
import { FIELDS_MAX, KIND_KEY } from "@/src/features/kanban/fieldValue";
import { Empty, List } from "@/src/features/kanban/HomeBody";
import { isFresh, type SetData, type SetField } from "@/src/features/kanban/settingsStore";
import { Note, SettingsGate, SettingsScreen } from "@/src/features/kanban/settingsUi";
import { useKbT, type KbT } from "@/src/features/kanban/strings";
import { KbSheet, PlainIconBtn } from "@/src/features/kanban/ui";
import type { SettingsCtl } from "@/src/features/kanban/useSettings";
import { useTheme } from "@/src/theme/index";

type Open = { id: string | null; drop?: true; /** ที่แก้ค้างไว้ก่อนกดลบ */ draft?: FieldDraft };
/** "ตัวเลือก 3 ข้อ · แสดงบนหน้าการ์ด" · "ตัวเลข (บาท)" */
const about = (t: KbT, f: SetField): string =>
  [f.kind === null ? t("kindOther") : f.kind === "SELECT" ? t("choicesN", { n: f.options.choices?.length ?? 0 }) : `${t(KIND_KEY[f.kind])}${f.options.unit ? ` (${f.options.unit})` : ""}`, f.show ? t("fieldShow") : ""].filter(Boolean).join(" · ");

export default function KanbanFieldsScreen() {
  const t = useKbT();
  const { c } = useTheme();
  const [open, setOpen] = useState<Open | null>(null);
  const [sorting, setSorting] = useState(false);
  return (
    <SettingsGate>
      {(at) => (
        <SettingsScreen
          key={at.boardId}
          {...at}
          screen="fields"
          parts="fields"
          title={t("fieldsTitle")}
          add={{ label: t("addField"), on: (d) => d.can.fields && (d.fields ?? []).length < FIELDS_MAX, press: () => setOpen({ id: null }), hide: !!open }}
          sheet={(ctl, d) => <FieldSheet ctl={ctl} d={d} open={open} setOpen={setOpen} />}
        >
          {(ctl, d) => {
            const list = d.fields ?? [];
            const can = d.can.fields;
            if (d.noFields) return <Empty testID="kanban.fields.denied" icon="lock" title={t("fieldsDenied")} />;
            if (!list.length) return <Empty testID="kanban.fields.empty" icon="sliders" title={t("fieldsEmpty")} sub={can ? t("fieldsEmptySub") : undefined} />;
            const sort = can && sorting && list.length > 1;
            return (
              <>
                {can && list.length > 1 ? (
                  <Pressable testID="kanban.fields.sort" onPress={() => setSorting(!sort)} accessibilityRole="button" style={styles.sort}>
                    <Text style={[styles.sortT, { color: c.text }]}>{t(sort ? "doneBtn" : "fieldsSort")}</Text>
                  </Pressable>
                ) : null}
                <List>
                  {list.map((f, i) => (
                    <FieldRow key={f.id} f={f} sub={about(t, f)} first={i === 0} onPress={can && !sort && !isFresh(f) ? () => setOpen({ id: f.id }) : undefined}>
                      {sort ? (
                        <>
                          {/* อยู่สุดแล้ว = ไม่มีปุ่มทางนั้น (เว้นที่ไว้ให้ปุ่มตรงกันทุกแถว) */}
                          {i > 0 && !isFresh(f) ? <PlainIconBtn testID={`kanban.fields.up.${f.id}`} icon="arrow-up" label={t("fieldUp", { name: f.name })} onPress={() => ctl.store.shiftField(f.id, -1)} /> : <View style={styles.noBtn} />}
                          {i < list.length - 1 && !isFresh(f) && !isFresh(list[i + 1]!) ? <PlainIconBtn testID={`kanban.fields.down.${f.id}`} icon="arrow-down" label={t("fieldDown", { name: f.name })} onPress={() => ctl.store.shiftField(f.id, 1)} /> : <View style={styles.noBtn} />}
                        </>
                      ) : null}
                    </FieldRow>
                  ))}
                </List>
                {can && list.length >= FIELDS_MAX ? <Note>{t("fieldsFull")}</Note> : can && !sort ? <Note>{t("fieldsNote")}</Note> : null}
              </>
            );
          }}
        </SettingsScreen>
      )}
    </SettingsGate>
  );
}

/** แถวสองบรรทัด: ชื่อ + ชนิด · ท้ายแถว = ลูกศร หรือปุ่มเลื่อนขึ้น/ลง */
function FieldRow({ f, sub, first, onPress, children }: { f: SetField; sub: string; first: boolean; onPress?: () => void; children?: ReactNode }) {
  const { c } = useTheme();
  const line = [styles.row, !first && { borderTopWidth: 1, borderTopColor: c.divider }];
  const text = (
    <View style={styles.mid}>
      <Text style={[styles.name, { color: c.text }]}>{f.name}</Text>
      <Text style={[styles.sub, { color: c.textDim }]}>{sub}</Text>
    </View>
  );
  if (!onPress) {
    return (
      <View testID={`kanban.fields.row.${f.id}`} style={line}>
        {text}
        {children}
      </View>
    );
  }
  return (
    <Pressable testID={`kanban.fields.row.${f.id}`} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${f.name} ${sub}`} style={line}>
      {text}
      <Icon name="chevron-right" size={18} color={c.textDim} />
    </Pressable>
  );
}

function FieldSheet({ ctl, d, open, setOpen }: { ctl: SettingsCtl; d: SetData; open: Open | null; setOpen: (o: Open | null) => void }) {
  const t = useKbT();
  const close = () => setOpen(null);
  const f = open?.id ? d.fields?.find((x) => x.id === open.id) : undefined;
  // สิทธิ์หาย หรือช่องถูกลบไปแล้วขณะแผ่นเปิด = ไม่มีแผ่น
  const on = !!open && d.can.fields && (open.id === null || !!f);
  // แผ่นหายเอง = ไม่ถือว่าเปิดอยู่ (ไม่งั้นปุ่ม + บนแท็บเล็ตไม่กลับมา)
  const lost = !!open && !on;
  useEffect(() => {
    if (lost) setOpen(null);
  }, [lost, setOpen]);
  const back = () => (open?.drop && f ? setOpen({ id: f.id, draft: open.draft }) : close());
  return (
    <KbSheet visible={on} onClose={close} onBack={back} testID="kanban.fields.sheet">
      {!on ? null : open.drop && f ? (
        // op: fields.delete — ค่าบนการ์ดทุกใบหายถาวร ไม่มีคำสั่งกู้ ⇒ ปุ่มเด่น = ยังไม่ลบ
        <Ask danger keep title={t("dropFieldAsk", { name: f.name })} note={t("dropFieldNote")} yes={t("deleteYes")} no={t("dropFieldNo")} onBack={back} onYes={() => (ctl.store.dropField(f.id), close())} />
      ) : (
        <FieldForm key={f?.id ?? "new"} ctl={ctl} d={d} field={f} draft={open.draft} onClose={close} onDrop={f ? (draft) => setOpen({ id: f.id, drop: true, draft }) : undefined} />
      )}
    </KbSheet>
  );
}

const styles = StyleSheet.create({
  sort: { minHeight: 44, minWidth: 44, alignSelf: "flex-end", justifyContent: "center", paddingHorizontal: 6 },
  sortT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
  row: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 16, paddingRight: 14, paddingVertical: 8 },
  noBtn: { width: 44 },
  mid: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  sub: { fontSize: 14, lineHeight: 20 },
});
