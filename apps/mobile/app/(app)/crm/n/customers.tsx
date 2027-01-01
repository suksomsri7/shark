// ลูกค้า (C4 · แบบ Contacts.png · Companies.png · QuickLead.png · TabContactOpen.png) — สลับ คน / บริษัท · ค้น (หน่วง ≥ 350ms) · ของฉัน/ทั้งทีม · หน้าถัดไปเมื่อเลื่อนถึงท้าย
//   params: ?sys=<systemId> · โทรศัพท์: แตะแถว = จอลูกค้า/บริษัท · แท็บเล็ต: แผงเลื่อนเข้าจากขวา (SidePanels)
import { useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { BizDot } from "@/src/components/secretary/PhoneHead";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useOwnAi } from "@/src/lib/own-ai";
import { useWideScreen } from "@/src/components/ui/page";
import { Text, TextInput } from "@/src/components/ui/text";
import { CallBtn, Chip, cardStyles } from "@/src/features/crm/cards";
import { Avatar } from "@/src/features/crm/DealCardView";
import { LeadSheets } from "@/src/features/crm/LeadSheetsHost";
import { fabShown } from "@/src/features/crm/panel";
import { ChoiceRow } from "@/src/features/crm/sheetKit";
import { UndoBar, WhoseSheet } from "@/src/features/crm/sheets";
import { useSidePanels } from "@/src/features/crm/SidePanels";
import { useCrmT } from "@/src/features/crm/strings";
import { CrmTabBar } from "@/src/features/crm/TabBar";
import { CrmTopBar } from "@/src/features/crm/TopBar";
import { WebMenuSheet } from "@/src/features/crm/WebMenu";
import { AddFab, CrmTabs, LIST_PAD, LoadErrorView, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/crm/ui";
import { archiveNote, firmLine } from "@/src/features/crm/customers";
import { useCustomers } from "@/src/features/crm/useCustomers";
import { useHome, useTodayCount } from "@/src/features/crm/useHome";
import { useBar } from "@/src/features/crm/useBar";
import { useEar } from "@/src/features/crm/useFront";
import { useCall, useNav } from "@/src/features/crm/useNav";
import { useLang } from "@/src/i18n";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import type { Firm, Person } from "@/src/features/crm/wire";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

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
  const shell = !useOwnAi() && !wide; // โครงจอใหม่ของโทรศัพท์ (แถบล่าง + หัวจอ) · เปิด AI ของเรา = จอแบบเดิม
  const router = useRouter();
  const { user } = useAuth();
  const who = `${user?.id ?? ""}:${tenantId}`;
  const h = useHome(tenantId, sys);
  const list = useCustomers(h.home, tenantId, who);
  const nav = useNav(h.home?.scope.systemId ?? sys);
  const count = useTodayCount(h.home?.scope ?? null, who, true);
  const { bar, show, close, clear } = useBar();
  const { call } = useCall(h.home?.scope ?? null, (text) => show({ text, bad: true }));
  const side = useSidePanels({ sys: h.home?.scope.systemId ?? sys, tenantId, who, wide, nav });
  const lang = useLang();
  const [choosing, setChoosing] = useState(false);
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState<"lead" | "company" | null>(null);
  useLekaaFabHidden(true);
  useEar(who, (s) => void (side.hear(s) || show({ text: s.text, bad: s.bad })));

  // iOS ปัดย้อนกลับได้ทั้งจอ — ปิดขณะแผงเปิด (ปิดด้วย x) · โซนนี้ซ้อนใน Stack ของ crm/_layout เดิม ⇒ ปิดของตัวแม่ด้วย
  const still = side.still || !!adding || choosing || menu;
  const parent = useNavigation().getParent();
  useEffect(() => {
    parent?.setOptions({ gestureEnabled: !still } as object);
  }, [parent, still]);

  const openPerson = (id: string) => side.open({ kind: "contact", id });
  const openFirm = (id: string) => side.open({ kind: "company", id });
  const { rows, view } = list;
  const searching = !!list.q.trim();
  const [pulling, setPulling] = useState(false);
  const filterText = [t(list.mode), list.only ? t("archivedOnly") : list.archived ? t("withArchived") : null].filter(Boolean).join(" · ");
  const seeing = archiveNote(list);
  const field = t(list.kind === "people" ? "searchCustomers" : "searchFirms");
  // มีแถวอยู่แล้วแต่คำขอล่าสุดล้ม: บอกเหนือรายการ (หน้าถัดไปล้ม = บอกท้ายรายการ)
  const failText = list.error ? (list.failed === "more" ? t("moreFailed", { why: list.error }) : t("refreshFailed", { why: list.error })) : null;
  const failRow = failText ? (
    <View testID="crm.customers.list-error" accessibilityLiveRegion="polite" style={styles.fail}>
      <Text style={[styles.failT, { color: c.status.fail }]}>{failText}</Text>
      <Pressable testID="crm.customers.list-retry" onPress={list.retry} accessibilityRole="button" style={styles.failB}>
        <Text style={[styles.failBT, { color: c.text }]}>{t("retry")}</Text>
      </Pressable>
    </View>
  ) : null;

  const tabs = <CrmTabBar at="customers" count={count} nav={nav} wide={wide} />;
  const pane = (
    <>
      <CrmTopBar
        screen="customers"
        title={h.home?.title ?? "CRM"}
        wide={wide}
        onBack={wide || shell ? undefined : () => (router.canGoBack() ? router.back() : router.replace("/"))}
        lead={shell ? <BizDot /> : undefined}
        middle={wide ? tabs : undefined}
        right={
          <>
            <PlainIconBtn testID="crm.customers.search-all" icon="search" label={t("search")} onPress={nav.search} />
            <PlainIconBtn testID="crm.customers.menu" icon="more-horizontal" label={t("sysMenu")} onPress={() => setMenu(true)} />
          </>
        }
      />
      {wide ? null : tabs}
      {!h.home ? (
        <View style={styles.state}>{h.error ? <LoadErrorView testID="crm.customers.load-error" fail={h.error} onRetry={h.retry} /> : <Loading testID="crm.customers.loading" />}</View>
      ) : (
        <>
          <View style={[styles.search, { backgroundColor: c.box }]}>
            <Icon name="search" size={20} color={c.textDim} />
            {/* op: contacts.list / companies.list (q) */}
            <TextInput testID="crm.customers.search" accessibilityLabel={field} value={list.q} onChangeText={list.setQ} autoCorrect={false} maxLength={100} placeholder={field} placeholderTextColor={c.textDim} style={[styles.input, { color: c.text }]} returnKeyType="search" />
            {list.q ? (
              <Pressable testID="crm.customers.search-clear" onPress={() => list.setQ("")} accessibilityRole="button" accessibilityLabel={t("clear")} style={styles.clear}>
                <Icon name="x" size={18} color={c.textDim} />
              </Pressable>
            ) : null}
          </View>
          <View style={styles.filter}>
            {/* ป้าย = ของแถวที่แสดงอยู่ (เปลี่ยนเมื่อข้อมูลชุดใหม่ขึ้นจอ) */}
            <Pressable testID="crm.customers.whose" onPress={() => setChoosing(true)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${t("whoseCustomers")} ${filterText}`} accessibilityState={{ busy: list.switching }} style={[styles.whose, { backgroundColor: c.box }]}>
              <Text style={[styles.whoseT, { color: c.text }]} numberOfLines={1}>
                {t(list.mode)}
              </Text>
              {list.switching ? <ActivityIndicator size="small" color={c.textDim} /> : <Icon name="chevron-down" size={18} />}
            </Pressable>
            <View style={[styles.seg, lang === "en" && styles.segEn]}>
              <CrmTabs testID="crm.customers.kind" inline value={list.kind} onChange={list.setKind} tabs={[{ key: "people", label: t("people") }, { key: "firms", label: t("firms") }]} />
            </View>
          </View>
          {seeing ? (
            <Text testID="crm.customers.archive-note" style={[styles.seeing, { color: c.textDim }]}>
              {t(seeing)}
            </Text>
          ) : null}
          {view === "loading" ? (
            <View style={styles.state}>
              <Loading testID="crm.customers.loading" />
            </View>
          ) : view === "error" ? (
            <View style={styles.state}>
              <LoadErrorView testID="crm.customers.load-error" fail={{ text: searching ? t("searchFailed", { why: list.error ?? "" }) : (list.error ?? ""), offline: list.offline }} onRetry={list.retry} />
            </View>
          ) : view === "empty" ? (
            <View testID="crm.customers.empty" style={[styles.state, styles.empty]}>
              <Text style={[styles.emptyT, { color: c.text }]}>{searching ? t(list.kind === "people" ? "noneFound" : "noFirmFound") : list.only ? t("noArchived") : t(list.kind === "people" ? "noPeople" : "noFirms")}</Text>
              <Text style={[styles.emptyS, { color: c.textDim }]}>{searching ? t(list.canTeam && list.mode === "mine" ? "noneFoundSub" : "noneFoundTry") : list.only ? t("noArchivedSub") : t(list.kind === "people" ? "noPeopleSub" : "noFirmsSub")}</Text>
            </View>
          ) : (
            <FlatList
              testID="crm.customers.list"
              data={rows}
              keyExtractor={(x) => x.id}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[styles.list, wide && styles.listWide, { paddingBottom: LIST_PAD }]}
              onEndReachedThreshold={0.6}
              onEndReached={list.more}
              refreshControl={
                <RefreshControl
                  refreshing={pulling}
                  tintColor={c.textMuted}
                  onRefresh={() => {
                    setPulling(true);
                    void list.refresh().then(() => setPulling(false));
                  }}
                />
              }
              ListHeaderComponent={list.failed === "first" ? failRow : null}
              ListFooterComponent={list.loadingMore ? <ActivityIndicator testID="crm.customers.more-loading" style={styles.more} color={c.textDim} /> : list.failed === "more" ? failRow : null}
              renderItem={({ item, index }) => {
                const edge = { backgroundColor: c.box, ...(index === 0 ? { borderTopLeftRadius: 20, borderTopRightRadius: 20 } : { borderTopWidth: 1, borderTopColor: c.divider }), ...(index === rows.length - 1 ? { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 } : null) };
                return list.kind === "people" ? <PersonRow p={item as Person} edge={edge} onOpen={openPerson} onCall={(p) => call(p.id, null, p.phone)} /> : <FirmRow f={item as Firm} edge={edge} onOpen={openFirm} />;
              }}
            />
          )}
        </>
      )}
      {h.home && fabShown({ canAdd: true, panelOpen: side.isOpen, wide, sheetOpen: choosing || menu || !!adding || side.sheetOpen }) ? <AddFab testID="crm.customers.add" label={t(list.kind === "people" ? "newLead" : "newCompany")} onPress={() => setAdding(list.kind === "people" ? "lead" : "company")} /> : null}
      <UndoBar screen="customers" bar={bar} onUndo={clear} onClose={close} wide={wide} bottom={wide ? CTA_BOTTOM : TOAST_BOTTOM} />
    </>
  );
  const menuBar = <SecTopBar zone="systems" activePath={(h.home?.scope.systemId ?? sys) ? `/app/sys/${h.home?.scope.systemId ?? sys}` : null} showPlus={false} />;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.customers" topBar={wide ? menuBar : undefined} navBar={shell ? menuBar : undefined}>
        {side.full ?? pane}
        {side.panel}
      </AiryScreen>
      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <WhoseSheet
        open={choosing}
        whose={list.mode}
        options={list.noMine ? ["team"] : list.canTeam ? ["mine", "team"] : ["mine"]}
        title={t("whoseCustomers")}
        onClose={() => setChoosing(false)}
        onPick={(w) => {
          setChoosing(false);
          list.pickMode(w);
        }}
      >
        {/* หาคน/บริษัทที่เก็บเข้าคลังเพื่อกู้คืน (contacts.list / companies.list includeArchived) */}
        <ChoiceRow
          testID="crm.customers.archived"
          label={t("withArchived")}
          on={list.archived && !list.only}
          onPress={() => {
            setChoosing(false);
            list.setArchived(!list.archived || list.only);
          }}
        />
        {/* archivedOnly (C2b) · เซิร์ฟเวอร์รุ่นก่อนไม่รู้จัก = ไม่มีแถวนี้ */}
        {list.modern ? (
          <ChoiceRow
            testID="crm.customers.archived-only"
            label={t("archivedOnly")}
            on={list.only}
            onPress={() => {
              setChoosing(false);
              list.setOnly(!list.only);
            }}
          />
        ) : null}
      </WhoseSheet>
      <LeadSheets scope={h.home?.scope ?? null} who={who} adding={adding} look={list.modern} onClose={() => setAdding(null)} onOpenContact={(id) => (setAdding(null), openPerson(id))} onOpenCompany={(id) => (setAdding(null), openFirm(id))} />
      {side.sheets}
      <WebMenuSheet open={menu} title={h.home?.title ?? "CRM"} systemId={h.home?.scope.systemId ?? sys} onClose={() => setMenu(false)} />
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
  const { sub, value } = firmLine(f, t);
  return (
    <Pressable testID={`crm.customers.firm.${f.id}`} onPress={() => onOpen(f.id)} accessibilityRole="button" accessibilityLabel={[f.name, sub, value].filter(Boolean).join(" ")} style={[cardStyles.row, styles.row, styles.hit, edge]}>
      <Avatar name={f.name} />
      <View style={cardStyles.mid}>
        <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
          {f.name}
        </Text>
        <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
          {sub}
        </Text>
      </View>
      {/* ยอดจากเซิร์ฟเวอร์ (companies.list seen) */}
      {value ? <Text style={[styles.amt, { color: c.text }]}>{value}</Text> : null}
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
  whose: { flexShrink: 1, height: 44, borderRadius: 12, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 5 },
  whoseT: { flexShrink: 1, fontSize: 15, lineHeight: 21, fontWeight: "600" },
  seeing: { fontSize: 14, lineHeight: 20, fontWeight: "600", paddingHorizontal: 24, paddingBottom: 4 },
  seg: { width: 168 },
  segEn: { width: 204 }, // "Companies" ยาวกว่า "บริษัท"
  fail: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4, paddingBottom: 6 },
  failT: { flex: 1, fontSize: 15, lineHeight: 21 },
  failB: { minHeight: 44, minWidth: 44, justifyContent: "center" },
  failBT: { fontSize: 15, lineHeight: 21, fontWeight: "700", textDecorationLine: "underline" },
  list: { paddingHorizontal: 20, paddingTop: 6 },
  listWide: { width: "100%", maxWidth: 720, alignSelf: "center" },
  more: { paddingVertical: 16 },
  row: { minHeight: 64, paddingVertical: 8, paddingLeft: 12, paddingRight: 10, gap: 6 },
  amt: { fontSize: 17, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"], paddingRight: 4 },
  hit: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
});
