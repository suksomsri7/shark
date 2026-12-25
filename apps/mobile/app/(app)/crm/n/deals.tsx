// จอดีล (C3 · แบบ Deals.png · DealDrag.png · Empty.png · TabDeals.png · TabDealOpen.png) — แท็บ "ดีล" ที่ /crm/n/deals (หน้าแรกของโซน /crm/n = วันนี้ · C4)
//   params: ?sys=<systemId> (ไม่มี = ระบบ CRM ใบแรกที่เปิดได้) · ?col=<ลำดับขั้นที่เปิดก่อน เริ่ม 0>
//   เฉพาะ __DEV__: ?demoDrag=1 [&demoOver=<ลำดับขั้น>] = ยกการ์ดใบแรกค้างไว้ (ถ่ายภาพ)
//   แตะการ์ด: โทรศัพท์ = จอดีลเต็มจอ (n/d/[dealId]) · แท็บเล็ต = แผงเลื่อนเข้าจากขวาทับจอนี้ (DealPanel)
//   TODO(หลัง C4): ค้นหาทั้งระบบ · เมนู ⋯ ของระบบ — ตอนนี้เห็นแต่ยังไม่เปิดใช้
import { useCallback, useEffect, useMemo, useState } from "react";
import { AppState, Pressable, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { DealBody } from "@/src/features/crm/DealBody";
import { DealPanel, useDealPanel } from "@/src/features/crm/DealPanel";
import { DealsCanvas } from "@/src/features/crm/DealsCanvas";
import { money } from "@/src/features/crm/format";
import { openCount, totalOf } from "@/src/features/crm/model";
import { MoveSheets } from "@/src/features/crm/MoveSheets";
import { fabShown } from "@/src/features/crm/panel";
import { UndoBar, WhoseSheet } from "@/src/features/crm/sheets";
import { useCrmT } from "@/src/features/crm/strings";
import { CrmTopBar } from "@/src/features/crm/TopBar";
import { AddFab, CtaButton, LIST_PAD, LoadErrorView, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/crm/ui";
import { CrmTabBar } from "@/src/features/crm/TabBar";
import { useDeal } from "@/src/features/crm/useDeal";
import { useDeals } from "@/src/features/crm/useDeals";
import { useTodayCount } from "@/src/features/crm/useHome";
import { useEar } from "@/src/features/crm/useFront";
import { useNav } from "@/src/features/crm/useNav";
import { memo } from "@/src/features/crm/remember";
import { useAuth } from "@/src/lib/auth-context";
import { shadow, useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string | string[] | undefined) => {
  const x = Number.parseInt(one(v), 10);
  return Number.isFinite(x) && x >= 0 ? x : null;
};

export default function CrmDealsNativeScreen() {
  const params = useLocalSearchParams<{ sys?: string; col?: string; demoDrag?: string; demoOver?: string }>();
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  const sys = one(params.sys) || null;
  const col = num(params.col);
  // ร้านใหม่/ระบบใหม่ = จอใหม่ทั้งชุด (ของร้านเดิมห้ามค้างบนจอ)
  return <Deals key={`${activeTenantId}:${sys ?? ""}`} tenantId={activeTenantId} sys={sys} col={col} demoOver={__DEV__ && one(params.demoDrag) === "1" ? (num(params.demoOver) ?? (col ?? 0) + 1) : null} />;
}

function Deals({ tenantId, sys, col, demoOver }: { tenantId: string; sys: string | null; col: number | null; demoOver: number | null }) {
  const { c } = useTheme();
  const t = useCrmT();
  const wide = useWideScreen();
  const router = useRouter();
  const { user } = useAuth();
  const owner = `${user?.id ?? ""}:${tenantId}`;
  const d = useDeals(tenantId, sys, owner);
  const { data, load, say } = d;
  const nav = useNav(d.systemId);
  const scope = useMemo(() => (d.systemId ? { tenantId, systemId: d.systemId } : null), [tenantId, d.systemId]);
  const todayN = useTodayCount(scope, owner, true);
  // ขั้นที่เปิดอยู่: จำไว้ในรอบใช้งานนี้ (สลับแท็บ = จอถูกถอด)
  const [stagePage] = useState(() => memo<number>(owner, sys ?? "", "deals.page"));
  const [page, setPageNow] = useState(() => col ?? stagePage.get() ?? 0);
  const setPage = useCallback(
    (n: number) => {
      stagePage.set(n);
      setPageNow(n);
    },
    [stagePage],
  );
  const [dragging, setDragging] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const panel = useDealPanel<string>(); // ดีลในแผงขวา (แท็บเล็ต)
  const openId = panel.item;
  const deal = useDeal({ dealId: openId, sys: d.systemId, tenantId, onGone: panel.close });
  const { cover } = d;
  useEffect(() => cover(panel.open), [cover, panel.open]);
  // แผงดีลเปิดอยู่ = ข้อความขึ้นในแผง (แถบของจอนี้อยู่ใต้ม่าน)
  useEar(owner, (s) => (openId && !s.leaving && (panel.open || !wide) ? deal.say(s.text, s.bad) : say(s.text, s.bad)));
  useLekaaFabHidden(true);
  useFocusEffect(
    useCallback(() => {
      void load();
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void load(true);
      });
      return () => sub.remove();
    }, [load]),
  );

  // iOS 26 ปัดย้อนกลับได้ทั้งจอ — ปิดระหว่างยกการ์ด (ลากไปทางขวาจะกลายเป็นออกจากจอ) และขณะแผงเปิด (ปิดด้วย x)
  //   แผ่นย้ายขั้นเปิดอยู่ก็ปิดด้วย: ปัดออกกลางการส่ง = ไม่เห็นผล · จอแคบที่ดีลเต็มจออยู่: ปัดแล้วต้องไม่ออกจากโซน
  //   โซนนี้ซ้อนอยู่ใน Stack ของ crm/_layout เดิม ⇒ ต้องปิดของตัวแม่ด้วย
  const still = dragging || panel.open || (!!openId && !wide) || !!d.ask || !!deal.ask;
  const parent = useNavigation().getParent();
  useEffect(() => {
    parent?.setOptions({ gestureEnabled: !still } as object);
  }, [parent, still]);

  const cols = data?.cols ?? [];
  const stage = cols[Math.min(page, cols.length - 1)];
  const sheetOpen = choosing || !!d.ask || !!deal.ask;
  // ไม่มีดีลให้เห็นเลยสักใบ (รวมของคนอื่นที่คนนี้มองเห็น) = จอว่างพร้อมปุ่มเริ่ม
  const blank = !!data && cols.length > 0 && totalOf(cols) === 0 && !d.canTeam;
  const add = () => router.push({ pathname: "/crm/n/new-deal", params: { ...(d.systemId ? { sys: d.systemId } : {}), ...(data ? { pl: data.pipelineId } : {}) } });
  const open = (id: string) => {
    if (wide) {
      setPage(Math.max(0, cols.findIndex((x) => x.cards.some((k) => k.id === id)))); // จอแคบลงทีหลัง = เปิดขั้นของดีลนั้น
      panel.show(id);
    } else router.push({ pathname: "/crm/n/d/[dealId]", params: { dealId: id, ...(d.systemId ? { sys: d.systemId } : {}) } });
  };
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const openContact = (id: string) => nav.contact(id);

  const tabs = <CrmTabBar at="deals" count={todayN} nav={nav} wide={wide} />;
  // ยอดเงินจากเซิร์ฟเวอร์เท่านั้น · เพิ่งย้าย = ยังไม่แสดงจนได้ตัวเลขใหม่ · แท็บเล็ต: ยอดรวมทุกขั้นเซิร์ฟเวอร์ยังไม่ส่ง จึงบอกแค่จำนวน
  const summary = wide ? t("openCount", { n: openCount(cols) }) : stage ? [t("stageCount", { n: stage.count }), stage.sumSatang === null ? null : money(stage.sumSatang)].filter(Boolean).join(" · ") : "";
  const filter = (
    <View style={styles.filter}>
      {/* op: deals.board */}
      <Pressable testID="crm.deals.whose" disabled={!d.canTeam} onPress={() => setChoosing(true)} hitSlop={4} accessibilityRole="button" accessibilityLabel={`${t("whose")} ${t(d.whose)}`} style={[styles.whose, { backgroundColor: c.surface }, shadow(c.topPanel.btnShadow)]}>
        <Text style={[styles.whoseT, { color: c.text }]}>{t(d.whose)}</Text>
        {d.canTeam ? <Icon name="chevron-down" size={18} /> : null}
      </Pressable>
      <Text testID="crm.deals.summary" style={[styles.sum, { color: c.textDim }]} numberOfLines={1}>
        {summary}
      </Text>
    </View>
  );

  const pane = (
    <>
      <CrmTopBar
        screen="deals"
        title={d.title}
        wide={wide}
        onBack={wide ? undefined : back}
        middle={wide ? tabs : undefined}
        right={
          <>
            <PlainIconBtn testID="crm.deals.search" icon="search" label={t("search")} />
            <PlainIconBtn testID="crm.deals.menu" icon="more-horizontal" label={t("sysMenu")} />
          </>
        }
      />
      {wide ? null : tabs}
      {!data ? (
        <View style={styles.state}>{d.error ? <LoadErrorView testID="crm.deals.load-error" fail={d.error} onRetry={d.retry} /> : <Loading testID="crm.deals.loading" />}</View>
      ) : blank || !cols.length ? (
        <View testID="crm.deals.empty" style={[styles.state, styles.empty]}>
          <Text style={[styles.emptyT, { color: c.text }]}>{t(cols.length ? "noDeals" : "noStages")}</Text>
          <Text style={[styles.emptyS, { color: c.textDim }]}>{t(cols.length ? "noDealsSub" : "noStagesSub")}</Text>
          <View style={styles.emptyB}>{cols.length ? <CtaButton flat testID="crm.deals.first" label={t("firstDeal")} onPress={add} /> : <CtaButton flat testID="crm.deals.reload" label={t("retry")} onPress={() => void load()} />}</View>
        </View>
      ) : (
        <DealsCanvas
          key={wide ? "wide" : "phone"}
          data={data}
          wide={wide}
          bottomPad={LIST_PAD}
          refreshing={d.refreshing}
          onRefresh={() => void d.refresh()}
          initialPage={page}
          onPage={setPage}
          onDragging={setDragging}
          openId={panel.open ? openId : null}
          cover={panel.cover}
          tail={panel.tail}
          onOpen={open}
          onDrop={d.move} // op: deals.move
          setBusy={d.setBusy}
          demoOver={demoOver}
        >
          {filter}
        </DealsCanvas>
      )}
      {dragging ? (
        <View pointerEvents="none" testID="crm.deals.drag-hint" style={styles.hint}>
          <Text style={[styles.hintT, { color: c.textDim, backgroundColor: c.bg.base }]}>{t(wide ? "dragHintWide" : "dragHint")}</Text>
        </View>
      ) : data && !blank && cols.length && fabShown({ canAdd: true, panelOpen: panel.open, dragging, wide, sheetOpen }) ? (
        <AddFab testID="crm.deals.add" label={t("addDeal")} wide={wide} onPress={add} />
      ) : null}
      {dragging ? null : <UndoBar screen="deals" bar={d.bar} onUndo={d.undo} onClose={d.closeBar} wide={wide} bottom={wide ? CTA_BOTTOM : TOAST_BOTTOM} />}
    </>
  );
  const body = openId ? <DealBody key={openId} ctl={deal} wide={wide} onClose={panel.close} onOpenContact={openContact} /> : null;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.deals" topBar={wide ? <SecTopBar zone="systems" activePath={d.systemId ? `/app/sys/${d.systemId}` : null} showPlus={false} /> : undefined}>
        {/* จอแคบลงขณะแผงเปิดอยู่ (แบ่งจอ/พับเครื่อง) ⇒ ดีลเต็มจอ */}
        {body && !wide ? body : pane}
        {body && wide ? <DealPanel ctl={panel}>{body}</DealPanel> : null}
      </AiryScreen>
      {/* แผ่นอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมแถบบนสุดและรางซ้าย */}
      <WhoseSheet
        open={choosing}
        whose={d.whose}
        onClose={() => setChoosing(false)}
        onPick={(w) => {
          setChoosing(false);
          void d.pickWhose(w);
        }}
      />
      <MoveSheets ask={d.ask} scope={d.scope} onConfirm={d.confirm} onClose={d.closeAsk} />
      <MoveSheets ask={deal.ask} scope={deal.scope} onConfirm={deal.confirm} onClose={deal.closeAsk} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 120 },
  emptyT: { fontSize: 22, lineHeight: 30, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  emptyB: { minWidth: 128, marginTop: 14 },
  filter: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 9, paddingHorizontal: 20, paddingBottom: 2 },
  whose: { height: 36, borderRadius: 10, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 5 },
  whoseT: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
  sum: { flex: 1, fontSize: 14, lineHeight: 20, textAlign: "right" },
  hint: { position: "absolute", left: 20, right: 20, bottom: 30, alignItems: "center" },
  hintT: { fontSize: 14, lineHeight: 20, textAlign: "center", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, overflow: "hidden" },
});
