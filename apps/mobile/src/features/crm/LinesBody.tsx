// รายการสินค้าและเอกสารของดีล (แบบ Lines.png) — เนื้อจอ · ข้อมูลจาก deals.get ใบเดียวกับจอดีล · ยอดทุกตัวจากเซิร์ฟเวอร์
import { useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Loading } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { approvalRows, linesNotes } from "./approvals";
import { Chip, List, Section, cardStyles } from "./cards";
import { docLabel, docStatus, lineNotes, linesWhy, nextDoc, pctText, qtyText } from "./dealMoney";
import type { Deal } from "./dealStore";
import { money } from "./format";
import { TextLink } from "./sheetKit";
import { UndoBar } from "./sheets";
import { useCrmT } from "./strings";
import { CrmTopBar } from "./TopBar";
import { CTA_H, CtaButton, LoadErrorView } from "./ui";
import type { DealCtl } from "./useDeal";
import { useHardwareBack } from "./useFront";

export function LinesBody({ ctl, wide, onClose }: { ctl: DealCtl; wide: boolean; onClose: () => void }) {
  const t = useCrmT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  useHardwareBack(onClose);
  const d = ctl.data?.deal ?? null;
  const next = d ? nextDoc(d) : null;
  const pad = Math.max(10, CTA_BOTTOM - insets.bottom);
  return (
    <View style={styles.fill}>
      <CrmTopBar screen="deal-lines" title={t("linesDocs")} wide={wide} onBack={onClose} />
      {d ? (
        <>
          <Main ctl={ctl} d={d} />
          {next ? (
            <View style={[styles.cta, { paddingBottom: pad }]}>
              {next.off ? <Text testID="crm.deal-lines.issue-why" style={[styles.why, { color: c.textDim }]}>{t(next.off)}</Text> : null}
              {/* op: deals.quote / deals.invoice — เปิดแผ่นยืนยัน */}
              <CtaButton testID={`crm.deal-lines.issue.${next.kind}`} label={t(next.kind === "quote" ? "issueQuote" : "issueInvoice")} disabled={!!next.off} onPress={() => ctl.setSheet(next.kind)} />
            </View>
          ) : null}
        </>
      ) : (
        <View style={styles.state}>{ctl.error ? <LoadErrorView testID="crm.deal-lines.load-error" fail={ctl.error} onRetry={ctl.retry} onBack={onClose} /> : <Loading testID="crm.deal-lines.loading" />}</View>
      )}
      <UndoBar screen="deal-lines" bar={ctl.bar} onUndo={ctl.undo} onClose={ctl.closeBar} wide={false} bottom={next ? pad + CTA_H + 12 : pad} />
    </View>
  );
}

function Main({ ctl, d }: { ctl: DealCtl; d: Deal }) {
  const t = useCrmT();
  const { c } = useTheme();
  const [pulling, setPulling] = useState(false);
  const off = linesWhy(d);
  const say = linesNotes(off, approvalRows(d, t).find((x) => x.kind === "DISCOUNT")?.text ?? null);
  const edge = { borderTopWidth: 1, borderTopColor: c.divider };
  const sum = (label: string, value: string, id: string, big: boolean) => (
    <View testID={`crm.deal-lines.${id}`} style={[cardStyles.row, big ? styles.total : styles.sum, d.items.length > 0 && edge]}>
      <Text style={[big ? cardStyles.t : styles.sumT, cardStyles.mid, { color: big ? c.text : c.textDim }]}>{label}</Text>
      <Text style={[big ? styles.big : styles.sumV, { color: big ? c.text : c.textDim }]}>{value}</Text>
    </View>
  );
  return (
    <ScrollView
      testID="crm.deal-lines.scroll"
      style={styles.fill}
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={pulling}
          tintColor={c.textMuted}
          onRefresh={() => {
            setPulling(true);
            void ctl.reload().then(() => setPulling(false));
          }}
        />
      }
    >
      <View style={styles.head}>
        <Section title={t("items")} n={d.items.length} />
        {/* op: deals.lines.set */}
        {off ? null : <TextLink quiet testID="crm.deal-lines.edit" label={t(d.items.length ? "edit" : "addItem")} onPress={() => ctl.setSheet("lines")} />}
      </View>
      {say.why ? <Text testID="crm.deal-lines.edit-why" style={[styles.note, { color: c.textDim }]}>{t(say.why)}</Text> : null}
      {say.ask ? <Text testID="crm.deal-lines.approval" style={[styles.note, { color: c.text }]}>{say.ask}</Text> : null}
      <List>
        {d.items.length ? (
          d.items.map((x, i) => {
            const notes = lineNotes(x);
            const sub = [t("qtyPrice", { qty: qtyText(x.qty), price: money(x.unitSatang) }), ...notes.filter((n) => n.key !== "priceMoved").map((n) => t(n.key, n.pct === undefined ? undefined : { pct: n.pct }))].join(" · ");
            return (
              <View key={x.id} testID={`crm.deal-lines.item.${i}`} accessible accessibilityLabel={`${x.name} ${sub} ${money(x.amountSatang)}`} style={[cardStyles.row, styles.item, i > 0 && edge]}>
                <View style={cardStyles.mid}>
                  <Text style={[cardStyles.t, { color: c.text }]}>{x.name}</Text>
                  <Text style={[cardStyles.s, { color: c.textDim }]}>{sub}</Text>
                  {x.note ? <Text style={[cardStyles.s, { color: c.textDim }]}>{x.note}</Text> : null}
                  {x.priceChanged ? (
                    <View style={styles.chip}>
                      <Chip tone="red" text={t("priceMoved")} />
                    </View>
                  ) : null}
                </View>
                <Text style={[styles.amt, { color: c.text }]}>{money(x.amountSatang)}</Text>
              </View>
            );
          })
        ) : (
          <View testID="crm.deal-lines.no-items" style={cardStyles.row}>
            <Text style={[styles.sumT, { color: c.textDim }]}>{t("noItems")}</Text>
          </View>
        )}
        {d.items.length && d.discountSatang ? sum(t("beforeOff"), money(d.subtotalSatang), "subtotal", false) : null}
        {d.items.length && d.discountSatang ? sum(t("dealOff", { pct: pctText(d.discountBp) }), money(-d.discountSatang), "discount", false) : null}
        {sum(t("total"), money(d.valueSatang), "total", true)}
      </List>
      <Text style={[styles.note, styles.center, { color: c.textDim }]}>{t("beforeVat")}</Text>

      <Section title={t("docs")} n={d.docs.length} />
      <List>
        {d.docs.length ? (
          d.docs.map((x, i) => {
            const st = docStatus(x.status);
            return (
              <View key={x.id} testID={`crm.deal-lines.doc.${i}`} style={[cardStyles.row, styles.item, i > 0 && edge]}>
                <View style={cardStyles.mid}>
                  <Text style={[cardStyles.t, { color: c.text }]} selectable>{`${t(docLabel(x.type))} ${x.no ?? t("docDraft")}`}</Text>
                  <Text style={[cardStyles.s, { color: c.textDim }]}>{[st ? t(st) : null, t("docTotal", { money: money(x.totalSatang) })].filter(Boolean).join(" · ")}</Text>
                </View>
              </View>
            );
          })
        ) : (
          <View testID="crm.deal-lines.no-docs" style={cardStyles.row}>
            <Text style={[styles.sumT, { color: c.textDim }]}>{t("noDocs")}</Text>
          </View>
        )}
      </List>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 80, width: "100%", maxWidth: 720, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", paddingRight: 4 },
  note: { fontSize: 14, lineHeight: 20, paddingTop: 4, paddingBottom: 10, paddingHorizontal: 4 },
  center: { textAlign: "center", paddingTop: 12, paddingBottom: 0 },
  item: { minHeight: 62, paddingVertical: 9 },
  chip: { flexDirection: "row", paddingTop: 6 },
  amt: { fontSize: 17, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  sum: { minHeight: 44 },
  sumT: { fontSize: 15, lineHeight: 21 },
  sumV: { fontSize: 15, lineHeight: 21, fontVariant: ["tabular-nums"] },
  total: { minHeight: 60 },
  big: { fontSize: 20, lineHeight: 28, fontWeight: "700", fontVariant: ["tabular-nums"] },
  cta: { width: "100%", maxWidth: 720, alignSelf: "center", paddingHorizontal: 20, paddingTop: 10 },
  why: { fontSize: 15, lineHeight: 21, textAlign: "center", paddingBottom: 8 },
});
