// แผ่นแก้รายการสินค้าทั้งชุด (op deals.lines.set) — รายการ → แตะแถว = แก้หนึ่งรายการ → บันทึกครั้งเดียว · ตัวตัดสินอยู่ใน dealMoney.ts + dealAct.ts
//   🔴 ไม่แสดงยอดของแถวที่กำลังแก้และไม่แสดงยอดรวม: เซิร์ฟเวอร์คิดให้หลังบันทึก
//   🔴 คำสั่งแทนที่ทั้งชุด: เริ่มจากค่าที่เพิ่งถามจริง และก่อนส่งอ่านซ้ำ — คนอื่นแก้ไปแล้ว = ไม่ทับ
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Icon } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { say } from "./bus";
import { LINES_MAX, blankLine, endOffOk, lineProblem, linesBody, linesRisk, linesWhy, openLines, sameLines, typedNumber, qtyText, type LineDraft, type LinesDraft, type LinesKept } from "./dealMoney";
import type { Deal } from "./dealStore";
import { typedBaht } from "./format";
import { Box, ChipWrap, ErrorText, FieldLabel, FreshNote, PickChip, SheetTitle, SureView, TextLink } from "./sheetKit";
import { useCrmT, type CrmKey } from "./strings";
import { CrmSheet, CtaButton, useSheetPad } from "./ui";
import type { DealCtl } from "./useDeal";
import { useFresh } from "./useFresh";
import { useKept, useSend } from "./useSend";

type Form = Pick<ReturnType<typeof openLines>, "draft" | "base">;
const VATS: readonly { vat: number | null; id: string }[] = [{ vat: null, id: "auto" }, { vat: 700, id: "7" }, { vat: 0, id: "0" }, { vat: -1, id: "none" }];

export function LinesSheet({ ctl, d }: { ctl: DealCtl; d: Deal }) {
  const t = useCrmT();
  const { c } = useTheme();
  const pad = useSheetPad();
  const key = `${ctl.who}/deal/${ctl.id}/lines`;
  const kept = useKept<LinesKept>(key);
  const fresh = useFresh(ctl.store);
  const [form, setForm] = useState<Form | null>(null);
  /** แถวที่กำลังแก้ในแผ่นย่อย (ยังไม่กลับเข้ารายการจนกด "ใช้รายการนี้") */
  const [row, setRow] = useState<LineDraft | null>(null);
  const [rowBad, setRowBad] = useState<CrmKey | null>(null);
  const [more, setMore] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  /** หน้ายืนยัน: บันทึกแล้วมูลค่าเดิมของดีลหาย */
  const [sure, setSure] = useState(false);
  /** เคยส่งแล้วไม่รู้ผล (ครั้งนี้หรือครั้งก่อนที่ปิดแผ่นไป) */
  const tried = useRef(!!kept?.unsure);
  const asked = useRef(false);
  const okText = () => t(asked.current ? "sentApproval" : "itemsSaved");
  const s = useSend<LinesKept>({ who: ctl.who, what: t("editItems"), title: d.title, okText, lateOk: () => `${okText()} · “${d.title}”`, draftKey: key, why: kept?.why });
  const { setError } = s;
  const { who, close } = ctl;
  useEffect(() => {
    if (form || fresh.state !== "ok") return;
    const o = openLines(d, kept?.values);
    if (o.from === "already") {
      say({ owner: who, text: t("itemsSaved"), bad: false });
      return close();
    }
    setForm({ draft: o.draft, base: o.base });
    if (o.from === "clash") setError(t("itemsClash"));
    else if (o.from === "kept" && kept?.unsure) setError(t("editNotYet"));
    if (!o.draft.rows.length) setRow(blankLine()); // ยังไม่มีรายการ = เริ่มพิมพ์รายการแรกได้เลย
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ตั้งต้นครั้งเดียวเมื่อค่าจริงมาถึง
  }, [fresh.state, form]);

  const why = linesWhy(d);
  const put = (draft: LinesDraft) => {
    setBad(null);
    setForm((f) => f && { ...f, draft });
  };
  const openRow = (x: LineDraft) => {
    setRow(x);
    setRowBad(null);
    setMore(!!(x.off || x.note || x.vat !== null));
  };
  const keepRow = () => {
    if (!row || !form) return;
    const no = lineProblem(row);
    if (no) {
      if (no.field === "off") setMore(true);
      return setRowBad(no.why);
    }
    const { rows } = form.draft;
    put({ ...form.draft, rows: rows.some((x) => x.key === row.key) ? rows.map((x) => (x.key === row.key ? row : x)) : [...rows, row] });
    setRow(null);
  };
  const save = (yes = false) => {
    if (!form || why) return;
    if (!endOffOk(form.draft.endOff)) return setBad(t("badOff"));
    const mine = linesBody(form.draft);
    if (!mine) return setBad(t("needItem"));
    if (sameLines(mine, form.base) && !tried.current) return close();
    const risk = linesRisk(mine, d);
    if (risk === "offOnly") return setBad(t("offNeedsItem"));
    if (risk === "empty" && !yes) return setSure(true);
    setSure(false);
    const { draft, base } = form;
    const again = tried.current;
    void s.run(
      async () => {
        const r = await ctl.saveLines(mine, base, again, yes);
        asked.current = r.asked;
        tried.current = !!r.why?.unsure;
        if (r.now) setForm(openLines(r.now)); // ของจริงเปลี่ยนไปแล้ว: เริ่มใหม่จากของจริง
        return r.why;
      },
      close,
      () => ({ draft, base }),
    );
  };

  const field = (k: "qty" | "price" | "off" | "note", label: CrmKey, type: (x: string) => string, numeric = true, max = 20) =>
    row ? (
      <>
        <FieldLabel text={t(label)} />
        <Box testID={`crm.deal.item.${k}`} label={t(label)} value={row[k]} keyboardType={numeric ? "decimal-pad" : "default"} maxLength={max} onChangeText={(x) => (setRowBad(null), setRow({ ...row, [k]: type(x) }))} />
      </>
    ) : null;
  const known = !!form?.draft.rows.some((x) => x.key === row?.key);
  const mineNow = form && linesBody(form.draft);
  const replaces = !!mineNow && linesRisk(mineNow, d) === "replace";
  // ยังไม่มีรายการสักแถว: ปุ่มย้อน = ปิดแผ่น ไม่ใช่กลับไปรายการว่าง
  const backRow = () => (form?.draft.rows.length ? setRow(null) : close());
  if (sure && !why)
    return (
      <CrmSheet visible onClose={close} onBack={() => setSure(false)} testID="crm.deal.lines-sheet">
        {/* op: deals.lines.set (ชุดว่าง) — บอกผลเป็นคำ ไม่คิดยอดเอง */}
        <SureView testID="crm.deal.items.empty" title={t("emptyTitle")} effects={t("emptyEffects").split(" · ")} go={t("emptyGo")} busy={s.busy} onBack={() => setSure(false)} onGo={() => save(true)} />
      </CrmSheet>
    );
  return (
    <CrmSheet visible onClose={close} onBack={row ? backRow : close} testID="crm.deal.lines-sheet">
      <KeyboardFrame inSheet bottomInset={pad - 14} style={styles.shrink}>
        <SheetTitle title={t(row ? (known ? "edit" : "newItem") : "editItems")} />
        {form ? null : <FreshNote fresh={fresh} testID="crm.deal.items" />}
        {why ? (
          <Text testID="crm.deal.items.why" style={[styles.note, { color: c.textDim }]}>{t(why)}</Text>
        ) : !form ? null : row ? (
          <>
            <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <FieldLabel text={t("itemName")} />
              <Box testID="crm.deal.item.name" label={t("itemName")} value={row.name} maxLength={200} autoFocus={!row.name} onChangeText={(x) => (setRowBad(null), setRow({ ...row, name: x }))} />
              {field("qty", "itemQty", (x) => typedNumber(x, 3))}
              {field("price", "itemPrice", typedBaht)}
              {more ? (
                <>
                  {field("off", "itemOff", (x) => typedNumber(x, 2))}
                  <FieldLabel text={t("itemVat")} />
                  <ChipWrap>
                    {VATS.map((v) => (
                      <PickChip key={v.id} testID={`crm.deal.item.vat.${v.id}`} label={v.vat === null ? t("vatAuto") : v.vat < 0 ? t("vatNone") : t("vatRate", { pct: v.vat / 100 })} on={row.vat === v.vat} onPress={() => setRow({ ...row, vat: v.vat })} />
                    ))}
                  </ChipWrap>
                  {field("note", "itemNote", (x) => x, false, 500)}
                </>
              ) : (
                <TextLink testID="crm.deal.item.more" label={t("more")} onPress={() => setMore(true)} />
              )}
              <ErrorText testID="crm.deal.item.error" text={rowBad && t(rowBad)} />
              {form.draft.rows.length ? <TextLink testID="crm.deal.item.back" label={t("back")} onPress={() => setRow(null)} /> : null}
              {known ? <TextLink testID="crm.deal.item.remove" label={t("itemRemove")} onPress={() => (put({ ...form.draft, rows: form.draft.rows.filter((x) => x.key !== row.key) }), setRow(null))} /> : null}
            </ScrollView>
            <View style={styles.cta}>
              <CtaButton flat testID="crm.deal.item.use" label={t("itemUse")} onPress={keepRow} />
            </View>
          </>
        ) : (
          <>
            <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {form.draft.rows.length ? null : <Text style={[styles.note, { color: c.textDim }]}>{t("noItems")}</Text>}
              {form.draft.rows.map((x, i) => {
                const sub = [t("qtyPrice", { qty: qtyText(Number(x.qty) || 0), price: `฿${x.price || "0"}` }), x.off ? t("lineOff", { pct: x.off }) : null].filter(Boolean).join(" · ");
                return (
                  <Pressable key={x.key} testID={`crm.deal.items.row.${i}`} disabled={s.busy} onPress={() => openRow(x)} accessibilityRole="button" accessibilityLabel={`${x.name} ${sub}`} style={[styles.row, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
                    <View style={styles.fill}>
                      <Text style={[styles.rowT, { color: c.text }]} numberOfLines={2}>{x.name}</Text>
                      <Text style={[styles.rowS, { color: c.textDim }]}>{sub}</Text>
                    </View>
                    <Icon name="chevron-right" size={18} color={c.textDim} />
                  </Pressable>
                );
              })}
              {form.draft.rows.length < LINES_MAX ? <TextLink testID="crm.deal.items.add" label={t("addItem")} disabled={s.busy} onPress={() => openRow(blankLine())} /> : <Text style={[styles.note, { color: c.textDim }]}>{t("manyItems", { n: LINES_MAX })}</Text>}
              <FieldLabel text={t("endOff")} />
              <Box testID="crm.deal.items.end-off" label={t("endOff")} value={form.draft.endOff} placeholder="0" keyboardType="decimal-pad" editable={!s.busy} onChangeText={(x) => put({ ...form.draft, endOff: typedNumber(x, 2) })} />
              <Text style={[styles.note, { color: c.textDim }]}>{t("totalLater")}</Text>
              {replaces ? <Text testID="crm.deal.items.replaces" style={[styles.note, { color: c.textDim }]}>{t("valueReplaced")}</Text> : null}
              <ErrorText testID="crm.deal.items.error" text={bad ?? s.error} />
            </ScrollView>
            <View style={styles.cta}>
              <CtaButton flat testID="crm.deal.items.save" label={t(s.busy ? "saving" : "save")} disabled={s.busy} onPress={() => save()} />
            </View>
          </>
        )}
      </KeyboardFrame>
    </CrmSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  cta: { paddingTop: 12 },
  note: { fontSize: 15, lineHeight: 22, paddingTop: 8, paddingHorizontal: 4 },
  row: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  rowT: { fontSize: 16, lineHeight: 23, fontWeight: "600" },
  rowS: { fontSize: 14, lineHeight: 20 },
});
