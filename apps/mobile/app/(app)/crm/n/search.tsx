// ค้นหาทั้งระบบ (C5 · แบบ Search.png) — ลูกค้า · ดีล · บริษัท ในคำเดียว (op search) · เปิดจากแว่นขยายบนหัวจอ วันนี้/ดีล/ลูกค้า
//   params: ?sys=<systemId> · แตะแถว: โทรศัพท์ = จอเต็ม · แท็บเล็ต = แผงเลื่อนเข้าจากขวา · โทร = ขอเบอร์ตอนกด (op contacts.get)
//   🔴 จอไม่บอกว่าเจอเพราะช่องไหน และข้อความเหมือนกันทุกสิทธิ์
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Icon, Loading } from "@/src/components/airy";
import { useWideScreen } from "@/src/components/ui/page";
import { Text, TextInput } from "@/src/components/ui/text";
import { CallBtn, List, Section, cardStyles } from "@/src/features/crm/cards";
import { Avatar } from "@/src/features/crm/DealCardView";
import { money } from "@/src/features/crm/format";
import { SEARCH_TAKE, hitsCapped } from "@/src/features/crm/search";
import { CrmShell } from "@/src/features/crm/Shell";
import { UndoBar } from "@/src/features/crm/sheets";
import { useSidePanels } from "@/src/features/crm/SidePanels";
import { useCrmT } from "@/src/features/crm/strings";
import { useTopShift } from "@/src/features/crm/TopBar";
import { EmptyView, LoadErrorView, PlainIconBtn } from "@/src/features/crm/ui";
import { useBar } from "@/src/features/crm/useBar";
import { useEar } from "@/src/features/crm/useFront";
import { useCall, useNav } from "@/src/features/crm/useNav";
import { useSearch } from "@/src/features/crm/useSearch";
import type { Hit } from "@/src/features/crm/wire";
import { useAuth } from "@/src/lib/auth-context";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmSearchScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const { activeTenantId } = useAuth();
  const [tenantId, setTenant] = useState(activeTenantId); // ผลค้นเป็นของร้านที่เปิดอยู่ตอนเข้าจอ
  if (!tenantId) {
    if (activeTenantId) setTenant(activeTenantId); // ลิงก์ตรงตอนเปิดแอป: เพิ่งรู้ร้าน
    return null;
  }
  return <Search tenantId={tenantId} sys={one(params.sys) || null} />;
}

const NONE = { contact: "noHitContact", deal: "noHitDeal", company: "noHitCompany" } as const;
const TITLE = { contact: "tabCustomers", deal: "tabDeals", company: "firms" } as const;

function Search({ tenantId, sys }: { tenantId: string; sys: string | null }) {
  const { c } = useTheme();
  const t = useCrmT();
  const wide = useWideScreen();
  const shift = useTopShift(wide);
  const router = useRouter();
  const { user } = useAuth();
  const who = `${user?.id ?? ""}:${tenantId}`;
  const s = useSearch(tenantId, sys);
  const at = s.scope?.systemId ?? sys;
  const nav = useNav(at);
  const { bar, show, close, clear } = useBar();
  const { call, calling } = useCall(s.scope, (text) => show({ text, bad: true }));
  const side = useSidePanels({ sys: at, tenantId, who, wide, nav });
  useEar(who, (x) => void (side.hear(x) || show({ text: x.text, bad: x.bad })));
  const back = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/crm/n", params: sys ? { sys } : {} }));

  const row = (x: Hit, first: boolean) => {
    const edge = !first && { borderTopWidth: 1, borderTopColor: c.divider };
    return (
      <View key={x.id} style={[cardStyles.row, styles.row, x.kind === "deal" ? styles.rowDeal : null, edge]}>
        <Pressable testID={`crm.search.${x.kind}.${x.id}`} onPress={() => side.open({ kind: x.kind, id: x.id })} accessibilityRole="button" accessibilityLabel={[x.title, x.sub, x.valueSatang === null ? null : money(x.valueSatang)].filter(Boolean).join(" ")} style={styles.hit}>
          {x.kind === "deal" ? null : <Avatar name={x.title} />}
          <View style={cardStyles.mid}>
            <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
              {x.title}
            </Text>
            {x.sub ? (
              <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
                {x.sub}
              </Text>
            ) : null}
          </View>
          {x.valueSatang === null ? null : <Text style={[styles.amt, { color: c.text }]}>{money(x.valueSatang)}</Text>}
        </Pressable>
        {x.kind === "contact" ? <CallBtn testID={`crm.search.call.${x.id}`} label={`${t("call")} ${x.title}`} disabled={calling !== null} onPress={() => call(x.id)} /> : null}
      </View>
    );
  };

  const pane = (
    <>
      <View style={[styles.top, wide && styles.topWide, { marginTop: shift }]}>
        <PlainIconBtn testID="crm.search.back" icon="chevron-left" label={t("back")} onPress={back} />
        <View style={[styles.box, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
          <Icon name="search" size={20} color={c.textDim} />
          {/* op: search */}
          <TextInput testID="crm.search.input" accessibilityLabel={t("searchAll")} value={s.q} onChangeText={s.setQ} autoFocus autoCorrect={false} maxLength={100} placeholder={t("searchAll")} placeholderTextColor={c.textDim} returnKeyType="search" style={[styles.input, s.q ? styles.typed : null, { color: c.text }]} />
          {s.q ? (
            <Pressable testID="crm.search.clear" onPress={() => s.setQ("")} accessibilityRole="button" accessibilityLabel={t("clear")} style={styles.clear}>
              <Icon name="x" size={18} color={c.textDim} />
            </Pressable>
          ) : null}
        </View>
      </View>
      {s.view === "start" ? (
        <EmptyView testID="crm.search.start" title={t("searchStart")} sub={t("searchStartSub")} />
      ) : s.view === "loading" ? (
        <View style={styles.state}>
          <Loading testID="crm.search.loading" />
        </View>
      ) : s.view === "error" && s.fail ? (
        <View style={styles.state}>
          <LoadErrorView testID="crm.search.load-error" fail={s.fail} onRetry={s.retry} onBack={back} />
        </View>
      ) : s.view === "empty" ? (
        <EmptyView testID="crm.search.empty" title={t("noHits")} sub={t("noHitsSub")} />
      ) : (
        <ScrollView testID="crm.search.scroll" style={styles.root} contentContainerStyle={[styles.page, wide && styles.pageWide]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
          {s.fail ? <Text accessibilityLiveRegion="polite" style={[styles.none, { color: c.status.fail }]}>{t("refreshFailed", { why: s.fail.text })}</Text> : null}
          {s.groups.map((g) => (
            <View key={g.kind} testID={`crm.search.group.${g.kind}`}>
              <Section title={t(TITLE[g.kind])} n={g.n} />
              {g.rows.length ? <List>{g.rows.map((x, i) => row(x, i === 0))}</List> : <Text style={[styles.none, { color: c.textDim }]}>{t(NONE[g.kind])}</Text>}
            </View>
          ))}
          {hitsCapped(s.groups) ? <Text testID="crm.search.capped" style={[styles.cap, { color: c.textDim }]}>{t("hitsCapped", { n: SEARCH_TAKE })}</Text> : null}
        </ScrollView>
      )}
      <UndoBar screen="search" bar={bar} onUndo={clear} onClose={close} wide={wide} bottom={CTA_BOTTOM} />
    </>
  );
  return (
    <CrmShell testID="crm.search" wide={wide} sys={at} tenantId={tenantId} home="/crm/n" still={side.still} sheets={side.sheets}>
      {side.full ?? pane}
      {side.panel}
    </CrmShell>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  top: { flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 12, paddingRight: 20, paddingTop: 2, paddingBottom: 2 },
  topWide: { width: "100%", maxWidth: 744, alignSelf: "center" },
  box: { flex: 1, minHeight: 48, borderRadius: 16, flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 14, paddingRight: 4 },
  input: { flex: 1, fontSize: 16, paddingVertical: 12 },
  typed: { fontWeight: "600" },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  page: { paddingHorizontal: 20, paddingBottom: 80 },
  pageWide: { width: "100%", maxWidth: 720, alignSelf: "center" },
  row: { minHeight: 62, paddingVertical: 8 },
  rowDeal: { paddingRight: 16 },
  hit: { flex: 1, minWidth: 0, minHeight: 46, flexDirection: "row", alignItems: "center", gap: 10 },
  amt: { fontSize: 17, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"] },
  none: { fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  cap: { fontSize: 14, lineHeight: 20, paddingHorizontal: 4, paddingTop: 16 },
});
