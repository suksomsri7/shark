// ลูกค้า (C4 · แบบ Contacts.png · Companies.png · QuickLead.png · TabContactOpen.png) — สลับ คน / บริษัท · ค้น (หน่วง ≥ 350ms) · ของฉัน/ทั้งทีม · หน้าถัดไปเมื่อเลื่อนถึงท้าย
//   params: ?sys=<systemId> · โทรศัพท์: แตะแถว = จอลูกค้า/บริษัท · แท็บเล็ต: แผงเลื่อนเข้าจากขวา (DealPanel)
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text, TextInput } from "@/src/components/ui/text";
import { onSay } from "@/src/features/crm/bus";
import { CallBtn, Chip, cardStyles } from "@/src/features/crm/cards";
import { CompanyBody } from "@/src/features/crm/CompanyBody";
import { CompanySheets } from "@/src/features/crm/CompanySheets";
import { ContactBody } from "@/src/features/crm/ContactBody";
import { ContactSheets } from "@/src/features/crm/ContactSheets";
import { Avatar } from "@/src/features/crm/DealCardView";
import { DealPanel, useDealPanel } from "@/src/features/crm/DealPanel";
import { LeadSheets } from "@/src/features/crm/LeadSheetsHost";
import { fabShown } from "@/src/features/crm/panel";
import { UndoBar, WhoseSheet } from "@/src/features/crm/sheets";
import { useCrmT } from "@/src/features/crm/strings";
import { CrmTabBar } from "@/src/features/crm/TabBar";
import { CrmTopBar } from "@/src/features/crm/TopBar";
import { AddFab, CrmTabs, LIST_PAD, LoadErrorView, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/crm/ui";
import { useCompany } from "@/src/features/crm/useCompany";
import { useContact } from "@/src/features/crm/useContact";
import { useCustomers } from "@/src/features/crm/useCustomers";
import { useHome, useTodayCount } from "@/src/features/crm/useHome";
import { useBar } from "@/src/features/crm/useBar";
import { useDial, useNav } from "@/src/features/crm/useNav";
import { useAuth } from "@/src/lib/auth-context";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import type { Firm, Person } from "@/src/features/crm/wire";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
type Open = { kind: "contact" | "company"; id: string };

export default function CrmCustomersScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null;
  return <Customers key={`${activeTenantId}:${one(params.sys)}`} tenantId={activeTenantId} sys={one(params.sys) || null} />;
}

function Customers({ tenantId, sys }: { tenantId: string; sys: string | null }) {
  const { c } = useTheme();
  const t = useCrmT();
  const wide = useWideScreen();
  const router = useRouter();
  const { user } = useAuth();
  const who = `${user?.id ?? ""}:${tenantId}`;
  const h = useHome(tenantId, sys);
  const list = useCustomers(h.home, tenantId);
  const nav = useNav(h.home?.scope.systemId ?? sys);
  const count = useTodayCount(h.home?.scope ?? null, who, true);
  const dial = useDial(h.home?.scope ?? null);
  const { bar, show, close, clear } = useBar();
  const panel = useDealPanel<Open>();
  const contact = useContact({ contactId: panel.item?.kind === "contact" ? panel.item.id : null, sys: h.home?.scope.systemId ?? sys, tenantId, who, onGone: panel.close });
  const company = useCompany({ companyId: panel.item?.kind === "company" ? panel.item.id : null, sys: h.home?.scope.systemId ?? sys, tenantId, who, onGone: panel.close });
  const [choosing, setChoosing] = useState(false);
  const [adding, setAdding] = useState<"lead" | "company" | null>(null);
  useLekaaFabHidden(true);
  useFocusEffect(useCallback(() => onSay(who, (s) => show({ text: s.text, bad: s.bad })), [who, show]));

  // iOS ปัดย้อนกลับได้ทั้งจอ — ปิดขณะแผงเปิด (ปิดด้วย x) · โซนนี้ซ้อนใน Stack ของ crm/_layout เดิม ⇒ ปิดของตัวแม่ด้วย
  const still = panel.open || !!adding;
  const parent = useNavigation().getParent();
  useEffect(() => {
    parent?.setOptions({ gestureEnabled: !still } as object);
  }, [parent, still]);

  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const openPerson = (id: string) => (wide ? panel.show({ kind: "contact", id }) : nav.contact(id));
  const openFirm = (id: string) => (wide ? panel.show({ kind: "company", id }) : nav.company(id));
  const state = list.kind === "people" ? list.people : list.firms;
  const rows = (state?.items ?? []) as (Person | Firm)[];
  const pending = !state || (state.loading && !state.loaded);
  const searching = !!list.q.trim();
  const call = async (p: Person) => {
    if (p.phone && !(await dial(p.id, null, p.phone))) show({ text: t("cannotCall"), bad: true });
  };

  const tabs = <CrmTabBar at="customers" count={count} nav={nav} wide={wide} />;
  const pane = (
    <>
      <CrmTopBar
        screen="customers"
        title={h.home?.title ?? "CRM"}
        wide={wide}
        onBack={wide ? undefined : back}
        middle={wide ? tabs : undefined}
        right={
          <>
            <PlainIconBtn testID="crm.customers.search-all" icon="search" label={t("search")} />
            <PlainIconBtn testID="crm.customers.menu" icon="more-horizontal" label={t("sysMenu")} />
          </>
        }
      />
      {wide ? null : tabs}
      {!h.home ? (
        <View style={styles.state}>{h.error ? <LoadErrorView testID="crm.customers.load-error" fail={h.error} onRetry={h.retry} /> : <Loading testID="crm.customers.loading" />}</View>
      ) : (
        <>
          <View style={[styles.search, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
            <Icon name="search" size={20} color={c.textDim} />
            {/* op: contacts.list / companies.list (q) */}
            <TextInput testID="crm.customers.search" accessibilityLabel={t("searchCustomers")} value={list.q} onChangeText={list.setQ} autoCorrect={false} maxLength={100} placeholder={t("searchCustomers")} placeholderTextColor={c.textDim} style={[styles.input, { color: c.text }]} returnKeyType="search" />
            {list.q ? (
              <Pressable testID="crm.customers.search-clear" onPress={() => list.setQ("")} accessibilityRole="button" accessibilityLabel={t("clear")} style={styles.clear}>
                <Icon name="x" size={18} color={c.textDim} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.filter}>
            <Pressable testID="crm.customers.whose" disabled={!list.canTeam} onPress={() => setChoosing(true)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${t("whoseCustomers")} ${t(list.mode)}`} style={[styles.whose, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
              <Text style={[styles.whoseT, { color: c.text }]}>{t(list.mode)}</Text>
              {list.canTeam ? <Icon name="chevron-down" size={18} /> : null}
            </Pressable>
            <View style={styles.seg}>
              <CrmTabs testID="crm.customers.kind" inline value={list.kind} onChange={list.setKind} tabs={[{ key: "people", label: t("people") }, { key: "firms", label: t("firms") }]} />
            </View>
          </View>
          {pending && !list.error ? (
            <View style={styles.state}>
              <Loading testID="crm.customers.loading" />
            </View>
          ) : list.error && !rows.length ? (
            <View style={styles.state}>
              <LoadErrorView testID="crm.customers.load-error" fail={{ text: list.error, offline: false }} onRetry={list.retry} />
            </View>
          ) : !rows.length ? (
            <View testID="crm.customers.empty" style={[styles.state, styles.empty]}>
              <Text style={[styles.emptyT, { color: c.text }]}>{searching ? t("noneFound") : t(list.kind === "people" ? "noPeople" : "noFirms")}</Text>
              <Text style={[styles.emptyS, { color: c.textDim }]}>{searching ? t("noneFoundSub") : t(list.kind === "people" ? "noPeopleSub" : "noFirmsSub")}</Text>
            </View>
          ) : (
            <FlatList
              testID="crm.customers.list"
              data={rows}
              keyExtractor={(x) => x.id}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[styles.list, wide && styles.listWide, { paddingBottom: LIST_PAD + (panel.tail ? 0 : 0) }]}
              onEndReachedThreshold={0.6}
              onEndReached={list.more}
              refreshControl={<RefreshControl refreshing={false} tintColor={c.textMuted} onRefresh={() => void list.refresh()} />}
              ListFooterComponent={state?.loadingMore ? <ActivityIndicator testID="crm.customers.more-loading" style={styles.more} color={c.textDim} /> : null}
              renderItem={({ item, index }) => {
                const edge = { backgroundColor: c.surface, ...(index === 0 ? { borderTopLeftRadius: 20, borderTopRightRadius: 20 } : { borderTopWidth: 1, borderTopColor: c.divider }), ...(index === rows.length - 1 ? { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 } : null) };
                return list.kind === "people" ? <PersonRow p={item as Person} edge={edge} onOpen={openPerson} onCall={call} /> : <FirmRow f={item as Firm} edge={edge} onOpen={openFirm} />;
              }}
            />
          )}
        </>
      )}
      {h.home && fabShown({ canAdd: true, panelOpen: panel.open, wide, sheetOpen: choosing || !!adding }) ? <AddFab testID="crm.customers.add" label={t(list.kind === "people" ? "newLead" : "newCompany")} wide={wide} onPress={() => setAdding(list.kind === "people" ? "lead" : "company")} /> : null}
      <UndoBar screen="customers" bar={bar} onUndo={clear} onClose={close} wide={wide} bottom={wide ? CTA_BOTTOM : TOAST_BOTTOM} />
    </>
  );
  const body = panel.item ? (panel.item.kind === "contact" ? <ContactBody key={panel.item.id} ctl={contact} wide={wide} nav={nav} onClose={panel.close} /> : <CompanyBody key={panel.item.id} ctl={company} wide={wide} nav={nav} onClose={panel.close} />) : null;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.customers" topBar={wide ? <SecTopBar zone="systems" activePath={h.home ? `/app/sys/${h.home.scope.systemId}` : null} showPlus={false} /> : undefined}>
        {pane}
        {body && wide ? <DealPanel ctl={panel}>{body}</DealPanel> : null}
      </AiryScreen>
      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <WhoseSheet
        open={choosing}
        whose={list.mode}
        title={t("whoseCustomers")}
        onClose={() => setChoosing(false)}
        onPick={(w) => {
          setChoosing(false);
          list.pickMode(w);
        }}
      />
      <LeadSheets
        scope={h.home?.scope ?? null}
        adding={adding}
        onClose={() => setAdding(null)}
        onSaved={(name, kind) => {
          show({ text: t(kind === "lead" ? "leadAdded" : "companyAdded", { name }) });
          void list.refresh();
        }}
        onOpenContact={(id) => (setAdding(null), openPerson(id))}
        onOpenCompany={(id) => (setAdding(null), openFirm(id))}
      />
      {wide ? (
        <>
          <ContactSheets ctl={contact} nav={nav} />
          <CompanySheets ctl={company} />
        </>
      ) : null}
    </View>
  );
}

type Edge = object;
function PersonRow({ p, edge, onOpen, onCall }: { p: Person; edge: Edge; onOpen: (id: string) => void; onCall: (p: Person) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const src = p.source ? t(`src_${p.source}` as never) : null;
  const sub = p.company ?? (src ? t("fromSrc", { src }) : t("generalCustomer"));
  return (
    <View style={[cardStyles.row, styles.row, edge]}>
      {/* แตะแถว = เปิดลูกค้ารายคน (op contacts.get) */}
      <Pressable testID={`crm.customers.person.${p.id}`} onPress={() => onOpen(p.id)} accessibilityRole="button" accessibilityLabel={`${p.name} ${sub}`} style={styles.hit}>
        <Avatar name={p.name} />
        <View style={cardStyles.mid}>
          <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
            {p.name}
          </Text>
          <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        {p.archived ? <Chip text={t("archivedChip")} tone="red" /> : <Chip text={t(`leadS_${p.lead}`)} />}
      </Pressable>
      {p.phone ? <CallBtn testID={`crm.customers.call.${p.id}`} label={`${t("call")} ${p.name}`} onPress={() => onCall(p)} /> : null}
    </View>
  );
}

function FirmRow({ f, edge, onOpen }: { f: Firm; edge: Edge; onOpen: (id: string) => void }) {
  const { c } = useTheme();
  const t = useCrmT();
  const sub = [f.industry, f.archived ? t("archivedChip") : f.openDeals ? t("openDealsN", { n: f.openDeals }) : t("noDealYet")].filter(Boolean).join(" · ");
  return (
    <Pressable testID={`crm.customers.firm.${f.id}`} onPress={() => onOpen(f.id)} accessibilityRole="button" accessibilityLabel={`${f.name} ${sub}`} style={[cardStyles.row, styles.row, styles.hit, edge]}>
      <Avatar name={f.name} />
      <View style={cardStyles.mid}>
        <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
          {f.name}
        </Text>
        <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 120 },
  emptyT: { fontSize: 20, lineHeight: 28, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  search: { marginHorizontal: 20, marginTop: 12, minHeight: 54, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 6 },
  input: { flex: 1, fontSize: 17, paddingVertical: 14 },
  clear: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  filter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, paddingTop: 10, paddingHorizontal: 20, paddingBottom: 6 },
  whose: { height: 44, borderRadius: 12, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 5 },
  whoseT: { fontSize: 15, lineHeight: 21, fontWeight: "600" },
  seg: { width: 168 },
  list: { paddingHorizontal: 20, paddingTop: 6 },
  listWide: { width: "100%", maxWidth: 720, alignSelf: "center" },
  more: { paddingVertical: 16 },
  row: { minHeight: 64, paddingVertical: 8, paddingLeft: 12, paddingRight: 10, gap: 6 },
  hit: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
});
