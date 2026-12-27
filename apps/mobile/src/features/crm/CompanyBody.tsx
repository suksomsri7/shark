// บริษัทรายตัว (แบบ Company.png) — เนื้อจอ · ตัวเลขใช้ kpis ของ companies.get (นับเฉพาะดีลที่คนเปิดเห็น) ไม่ใช้ตัวเลขใน `company`
import { useCallback, useRef, useState } from "react";
import { BackHandler, Pressable, RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, Loading } from "@/src/components/airy";
import { Text } from "@/src/components/ui/text";
import { shadow, useTheme } from "@/src/theme/index";
import { Avatar } from "./DealCardView";
import { CallBtn, Chip, List, Section, SoonRow, cardStyles } from "./cards";
import { KPI_GAP, KPI_PAD, kpiFit, money } from "./format";
import { UndoBar } from "./sheets";
import { openKpi } from "./customers";
import { useCrmT } from "./strings";
import { CrmTopBar } from "./TopBar";
import { LoadErrorView, PlainIconBtn } from "./ui";
import type { CompanyCtl } from "./useCompany";
import { useCall, type CrmNav } from "./useNav";

export function CompanyBody({ ctl, wide, nav, onClose }: { ctl: CompanyCtl; wide: boolean; nav: CrmNav; onClose: () => void }) {
  const t = useCrmT();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const back = useRef(onClose);
  back.current = onClose;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back.current();
        return true;
      });
      return () => sub.remove();
    }, []),
  );
  const d = ctl.data;
  const pad = Math.max(10, (wide ? 22 : 26) - insets.bottom);
  const [h, setH] = useState(0);
  return (
    <View style={cardStyles.fill}>
      {/* op: companies.get */}
      <CrmTopBar quiet screen="company" title={t("company")} wide={wide} onBack={onClose} right={<PlainIconBtn testID="crm.company.menu" icon="more-horizontal" label={t("companyMenu")} onPress={d ? () => ctl.setSheet("menu") : undefined} />} />
      {d ? (
        <>
          <Main ctl={ctl} nav={nav} />
          {d.archived ? null : (
            <View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[styles.foot, { backgroundColor: c.bg.base, borderTopColor: c.divider, paddingBottom: pad }]}>
              <Pressable testID="crm.company.note" onPress={() => ctl.setSheet("note")} accessibilityRole="button" style={[styles.btn, { backgroundColor: c.accent }]}>
                <Icon name="file-text" size={20} color={c.onAccent} />
                <Text style={[styles.btnT, { color: c.onAccent }]}>{t("writeNote")}</Text>
              </Pressable>
            </View>
          )}
        </>
      ) : (
        <View style={styles.state}>{ctl.error ? <LoadErrorView testID="crm.company.load-error" fail={ctl.error} onRetry={ctl.retry} onBack={onClose} /> : <Loading testID="crm.company.loading" />}</View>
      )}
      {/* อยู่นอกเงื่อนไขข้อมูล: ข้อความจากจอ/แผ่นก่อนหน้าต้องเห็นแม้จอนี้ยังโหลดอยู่ */}
      <View style={[styles.float, { bottom: (d ? h : pad) + 10 }]} pointerEvents="box-none">
        <UndoBar screen="company" bar={ctl.bar} onUndo={() => {}} onClose={ctl.closeBar} wide={false} bottom={0} />
      </View>
    </View>
  );
}

function Main({ ctl, nav }: { ctl: CompanyCtl; nav: CrmNav }) {
  const { c } = useTheme();
  const t = useCrmT();
  const { call, calling } = useCall(ctl.scope, (text) => ctl.say(text, true)); // เบอร์ที่มากับแถว · ไม่มี = ขอตอนกด (op contacts.get)
  const [refreshing, setRefreshing] = useState(false);
  const d = ctl.data!;
  const open = openKpi(d, t);
  const paid = money(d.accountLinked ? d.outstandingSatang : d.wonValueSatang);
  const win = useWindowDimensions();
  const [row, setRow] = useState<number | null>(null); // กว้างจริงของแถวตัวเลข (จอเต็ม · แผงแท็บเล็ต) · ยังไม่วัด = คิดแบบจอแคบไว้ก่อน
  const fit = kpiFit([open.big, paid], row ?? Math.min(win.width, 360) - PAGE_PAD * 2, win.fontScale);
  const box = [styles.kpi, fit.stack ? null : styles.half, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)];
  const kpi = (text: string) => (
    <Text style={[styles.kpiN, { color: c.text, fontSize: fit.size }]} numberOfLines={1} adjustsFontSizeToFit>
      {text}
    </Text>
  );
  return (
    <ScrollView
      testID="crm.company.scroll"
      style={cardStyles.fill}
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={c.textMuted}
          onRefresh={() => {
            setRefreshing(true);
            void ctl.reload().then(() => setRefreshing(false));
          }}
        />
      }
    >
      <View style={styles.head}>
        <View style={styles.bigAv}>
          <Avatar name={d.name} />
        </View>
        <View style={cardStyles.mid}>
          <Text testID="crm.company.name" accessibilityRole="header" selectable style={[styles.big, { color: c.text }]}>
            {d.name}
          </Text>
          {d.industry ? <Text style={[cardStyles.s, { color: c.textDim }]}>{d.industry}</Text> : null}
        </View>
      </View>
      {d.archived ? (
        <View style={styles.chips}>
          <Chip testID="crm.company.archived" tone="red" text={t("archivedChip")} />
        </View>
      ) : null}

      {/* ตัวเลขจาก kpis: ดีลที่เปิดอยู่ · ค้างชำระ (เชื่อมบัญชีแล้ว) หรือยอดที่ปิดได้ */}
      <View onLayout={(e) => setRow(e.nativeEvent.layout.width)} style={[styles.kpis, fit.stack && styles.stack]}>
        <View testID="crm.company.kpi.open" style={box}>
          {kpi(open.big)}
          <Text style={[cardStyles.s, { color: c.textDim }]}>{open.label}</Text>
        </View>
        <View testID="crm.company.kpi.money" style={box}>
          {kpi(paid)}
          <Text style={[cardStyles.s, { color: c.textDim }]}>{t(d.accountLinked ? "kpiOwed" : "kpiWon")}</Text>
        </View>
      </View>

      <Section title={t("peopleIn")} n={d.people.length} />
      <List>
        {d.people.length ? (
          d.people.map((x, i) => (
            // แถวเป็นกล่องธรรมดา: พื้นที่แตะเปิดคนนี้ กับปุ่มโทร วางข้างกัน (ปุ่มซ้อนปุ่มไม่ได้บนเว็บ)
            <View key={x.id} style={[cardStyles.row, styles.rowTall, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
              <Pressable testID={`crm.company.person.${x.id}`} onPress={() => nav.contact(x.id)} accessibilityRole="button" style={styles.hit}>
                <Avatar name={x.name} />
                <View style={cardStyles.mid}>
                  <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
                    {x.name}
                  </Text>
                  <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
                    {[x.role, x.main ? t("mainContact") : null].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </Pressable>
              {x.canCall ? <CallBtn testID={`crm.company.call.${x.id}`} label={`${t("call")} ${x.name}`} disabled={calling !== null} onPress={() => call(x.id, null, x.tel)} /> : null}
            </View>
          ))
        ) : (
          <View style={cardStyles.row}>
            <Text style={{ color: c.textDim, fontSize: 15 }}>{t("noPeopleHere")}</Text>
          </View>
        )}
      </List>

      <Section title={t("deals")} n={d.deals.length} />
      <List>
        {d.deals.length ? (
          d.deals.map((x, i) => (
            <Pressable key={x.id} testID={`crm.company.deal.${x.id}`} onPress={() => nav.deal(x.id)} accessibilityRole="button" style={[cardStyles.row, styles.rowTall, i > 0 && { borderTopWidth: 1, borderTopColor: c.divider }]}>
              <View style={cardStyles.mid}>
                <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
                  {x.title}
                </Text>
                <Text style={[cardStyles.s, { color: c.textDim }]}>{x.stage}</Text>
              </View>
              <Text style={[styles.amt, { color: c.text }]}>{money(x.valueSatang)}</Text>
            </Pressable>
          ))
        ) : (
          <View style={cardStyles.row}>
            <Text style={{ color: c.textDim, fontSize: 15 }}>{t("noDealsHere")}</Text>
          </View>
        )}
      </List>

      <List style={styles.gap12}>
        <SoonRow first testID="crm.company.docs" label={t("docsOwed")} value={String(d.docs)} />
        <SoonRow testID="crm.company.timeline" label={t("timeline")} value={d.moves} />
      </List>
    </ScrollView>
  );
}

const PAGE_PAD = 20;
const styles = StyleSheet.create({
  state: { flex: 1, paddingHorizontal: 20 },
  page: { paddingHorizontal: PAGE_PAD, paddingBottom: 90, width: "100%", maxWidth: 720, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 14, paddingTop: 4 },
  bigAv: { transform: [{ scale: 1.35 }], marginHorizontal: 6 },
  big: { fontSize: 24, lineHeight: 31, fontWeight: "700" },
  chips: { flexDirection: "row", paddingTop: 12 },
  kpis: { flexDirection: "row", gap: KPI_GAP, paddingTop: 16 },
  stack: { flexDirection: "column" },
  half: { flex: 1 },
  kpi: { borderRadius: 20, paddingHorizontal: KPI_PAD, paddingVertical: 14 },
  kpiN: { lineHeight: 33, fontWeight: "700", fontVariant: ["tabular-nums"] },
  hit: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  rowTall: { minHeight: 62, paddingVertical: 9 },
  amt: { fontSize: 17, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  gap12: { marginTop: 12 },
  float: { position: "absolute", left: 0, right: 0, height: 0, zIndex: 2 },
  foot: { flexDirection: "row", gap: 10, paddingTop: 10, paddingHorizontal: 16, borderTopWidth: 1 },
  btn: { flex: 1, height: 54, borderRadius: 27, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  btnT: { fontSize: 16, lineHeight: 23, fontWeight: "500" },
});
