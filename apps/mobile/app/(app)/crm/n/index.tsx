// วันนี้ — หน้าแรกของระบบ CRM (C4 · แบบ Today.png · TodayDark.png · TabToday.png · NewTask.png)
//   params: ?sys=<systemId> (ไม่มี = ระบบ CRM ใบแรกที่เปิดได้)
//   แตะแถว: โทรศัพท์ = จอเต็ม · แท็บเล็ต = แผงเลื่อนเข้าจากขวา (SidePanels) · โทร = ขอเบอร์ตอนกด
//   หมวด: เลยกำหนด · วันนี้ · ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ (ของฉัน · สถานะใหม่) · ติ๊กเสร็จ (หน่วงส่ง 5 วินาที + ย้อนกลับ) · โทร · ปุ่ม + = งานติดตามใหม่
import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { BizDot } from "@/src/components/secretary/PhoneHead";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useOwnAi } from "@/src/lib/own-ai";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { CallBtn, Chip, List, Section, cardStyles } from "@/src/features/crm/cards";
import { Avatar } from "@/src/features/crm/DealCardView";
import { agoText, taskChip } from "@/src/features/crm/format";
import { NewTaskSheet } from "@/src/features/crm/NewTaskSheet";
import { fabShown } from "@/src/features/crm/panel";
import { UndoBar } from "@/src/features/crm/sheets";
import { useSidePanels } from "@/src/features/crm/SidePanels";
import { useCrmT } from "@/src/features/crm/strings";
import { CrmTabBar } from "@/src/features/crm/TabBar";
import { CrmTopBar } from "@/src/features/crm/TopBar";
import { WebMenuSheet } from "@/src/features/crm/WebMenu";
import { AddFab, CtaButton, LoadErrorView, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/crm/ui";
import { useEar } from "@/src/features/crm/useFront";
import { useHome, useTodayCount } from "@/src/features/crm/useHome";
import { useCall, useNav } from "@/src/features/crm/useNav";
import { useToday, type TodayCtl } from "@/src/features/crm/useToday";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import { canRing, type Lead as LeadRow, type TodayTask } from "@/src/features/crm/wire";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmTodayScreen() {
  const params = useLocalSearchParams<{ sys?: string; companyId?: string; contactId?: string; dealId?: string; demoCall?: string }>();
  const { activeTenantId } = useAuth();
  // เปิดใบด้วยลิงก์ตรง: expo-router ให้จอนี้ (จอแรกของโซนที่อยู่ข้างใต้) รับพารามิเตอร์ของใบนั้นมาด้วย ⇒ ถอยกลับมาแล้วล้างออกจาก URL
  const { setParams } = useRouter();
  const stray = !!(params.companyId || params.contactId || params.dealId || params.demoCall);
  useFocusEffect(
    useCallback(() => {
      if (stray) setParams({ companyId: undefined, contactId: undefined, dealId: undefined, demoCall: undefined });
    }, [stray, setParams]),
  );
  if (!activeTenantId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  // ร้านใหม่/ระบบใหม่ = จอใหม่ทั้งชุด (ของร้านเดิมห้ามค้างบนจอ)
  return <Today key={`${activeTenantId}:${one(params.sys)}`} tenantId={activeTenantId} sys={one(params.sys) || null} />;
}

function Today({ tenantId, sys }: { tenantId: string; sys: string | null }) {
  const { c } = useTheme();
  const t = useCrmT();
  const wide = useWideScreen();
  const shell = !useOwnAi() && !wide; // โครงจอใหม่ของโทรศัพท์ (แถบล่าง + หัวจอ) · เปิด AI ของเรา = จอแบบเดิม
  const router = useRouter();
  const { user } = useAuth();
  const who = `${user?.id ?? ""}:${tenantId}`;
  const h = useHome(tenantId, sys);
  const ctl = useToday(h.home, tenantId, who);
  const nav = useNav(h.home?.scope.systemId ?? sys);
  const count = useTodayCount(h.home?.scope ?? null, who, false);
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState(false);
  useLekaaFabHidden(true);
  const side = useSidePanels({ sys: h.home?.scope.systemId ?? sys, tenantId, who, wide, nav });
  useEar(who, (s) => void (side.hear(s) || ctl.say(s.text, s.bad)));
  const { cover } = ctl;
  useEffect(() => cover(side.isOpen), [cover, side.isOpen]);
  // iOS ปัดย้อนกลับได้ทั้งจอ — ปิดขณะแผง/แผ่นเปิด · โซนนี้ซ้อนใน Stack ของ crm/_layout เดิม ⇒ ปิดของตัวแม่ด้วย
  const still = side.still || adding || menu;
  const parent = useNavigation().getParent();
  useEffect(() => {
    parent?.setOptions({ gestureEnabled: !still } as object);
  }, [parent, still]);
  const d = ctl.data;
  const empty = !!d && !d.overdue.length && !d.today.length && !d.leads.length;

  const pane = (
    <>
      <CrmTopBar
        screen="today"
        title={h.home?.title ?? "CRM"}
        wide={wide}
        onBack={wide || shell ? undefined : () => (router.canGoBack() ? router.back() : router.replace("/"))}
        lead={shell ? <BizDot /> : undefined}
        middle={wide ? <CrmTabBar at="today" count={count} nav={nav} wide /> : undefined}
        right={
          <>
            <PlainIconBtn testID="crm.today.search" icon="search" label={t("search")} onPress={nav.search} />
            <PlainIconBtn testID="crm.today.menu" icon="more-horizontal" label={t("sysMenu")} onPress={() => setMenu(true)} />
          </>
        }
      />
      {wide ? null : <CrmTabBar at="today" count={count} nav={nav} wide={false} />}
      {!d ? (
        <View style={styles.state}>
          {h.error || ctl.error ? <LoadErrorView testID="crm.today.load-error" fail={(h.error ?? ctl.error)!} onRetry={h.error ? h.retry : ctl.retry} /> : <Loading testID="crm.today.loading" />}
        </View>
      ) : empty ? (
        <View testID="crm.today.empty" style={[styles.state, styles.empty]}>
          <Text style={[styles.emptyT, { color: c.text }]}>{t("todayEmpty")}</Text>
          <Text style={[styles.emptyS, { color: c.textDim }]}>{t("todayEmptySub")}</Text>
          <View style={styles.emptyB}>
            <CtaButton flat testID="crm.today.first" label={t("newTask")} disabled={!d.canAdd} onPress={() => setAdding(true)} />
            {d.canAdd ? null : <Text testID="crm.today.add-why" style={[styles.emptyS, styles.why, { color: c.textDim }]}>{t("cannotTask")}</Text>}
          </View>
        </View>
      ) : (
        <Content ctl={ctl} open={side.open} wide={wide} />
      )}
      {d && !empty && fabShown({ canAdd: d.canAdd, panelOpen: side.isOpen, wide, sheetOpen: adding || menu || side.sheetOpen }) ? <AddFab testID="crm.today.add" label={t("newTask")} onPress={() => setAdding(true)} /> : null}
      <UndoBar screen="today" bar={ctl.bar} onUndo={ctl.undo} onClose={ctl.closeBar} wide={wide} bottom={wide ? CTA_BOTTOM : TOAST_BOTTOM} />
    </>
  );
  const menuBar = <SecTopBar zone="systems" activePath={(h.home?.scope.systemId ?? sys) ? `/app/sys/${h.home?.scope.systemId ?? sys}` : null} showPlus={false} />;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.today" topBar={wide ? menuBar : undefined} navBar={shell ? menuBar : undefined}>
        {side.full ?? pane}
        {side.panel}
      </AiryScreen>
      {side.sheets}
      <WebMenuSheet open={menu} title={h.home?.title ?? "CRM"} systemId={h.home?.scope.systemId ?? sys} onClose={() => setMenu(false)} />
      {/* op: activities.log */}
      <NewTaskSheet open={adding} scope={h.home?.scope ?? null} who={who} about={null} onClose={() => setAdding(false)} />
    </View>
  );
}

type OpenRow = ReturnType<typeof useSidePanels>["open"];
type Calls = ReturnType<typeof useCall>;
function Content({ ctl, open, wide }: { ctl: TodayCtl; open: OpenRow; wide: boolean }) {
  const { c } = useTheme();
  const t = useCrmT();
  const d = ctl.data!;
  const calls = useCall(ctl.scope, (text) => ctl.say(text, true));
  const mid = (list: TodayTask[]) => list.map((x, i) => <Row key={x.id} task={x} first={i === 0} ctl={ctl} open={open} calls={calls} />);
  return (
    <ScrollView
      testID="crm.today.scroll"
      style={cardStyles.fill}
      contentContainerStyle={[styles.page, wide && styles.pageWide]}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={ctl.refreshing} tintColor={c.textMuted} onRefresh={() => void ctl.refresh()} />}
    >
      {d.overdue.length ? (
        <>
          <Text testID="crm.today.overdue-title" accessibilityRole="header" style={[styles.sec, { color: c.status.fail }]}>{`${t("overdue")}  ${d.overdue.length}${d.moreOverdue ? "+" : ""}`}</Text>
          <List>{mid(d.overdue)}</List>
        </>
      ) : null}
      {d.today.length ? (
        <>
          <Section title={t("today")} n={`${d.today.length}${d.moreToday ? "+" : ""}`} />
          <List>{mid(d.today)}</List>
        </>
      ) : null}
      {d.leads.length ? (
        <>
          <Section title={t("newLeads")} n={`${d.leads.length}${d.moreLeads ? "+" : ""}`} />
          <List>
            {d.leads.map((x, i) => (
              <Lead key={x.id} p={x} first={i === 0} now={d.now} open={open} calls={calls} />
            ))}
          </List>
        </>
      ) : null}
    </ScrollView>
  );
}

/** แถวงาน: วงกลมติ๊ก (op activities.complete หน่วงส่ง) · ชิปเวลา · โทร (งานที่ผูกลูกค้า · เบอร์ที่มากับแถว ไม่มี = ขอตอนกด op contacts.get) · แตะแถว = เปิดดีล/ลูกค้าที่ผูก */
function Row({ task: x, first, ctl, open: openRow, calls }: { task: TodayTask; first: boolean; ctl: TodayCtl; open: OpenRow; calls: Calls }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const d = ctl.data!;
  const done = d.done.has(x.id);
  const chip = done ? null : taskChip(x.at, d.now, lang);
  const sub = [x.contactName, x.dealTitle ?? x.companyName].filter(Boolean).join(" · ");
  const open = x.dealId ? () => openRow({ kind: "deal", id: x.dealId! }) : x.contactId ? () => openRow({ kind: "contact", id: x.contactId! }) : undefined;
  return (
    <View style={[cardStyles.row, styles.task, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Pressable testID={`crm.today.tick.${x.id}`} disabled={!d.canTick} onPress={() => ctl.tick(x.id)} accessibilityRole="checkbox" accessibilityState={{ checked: done, disabled: !d.canTick }} accessibilityLabel={x.title} style={styles.ck}>
        <View style={[styles.tick, done ? { backgroundColor: c.accent, borderColor: c.accent } : { borderColor: d.canTick ? c.textDim : c.btnOff.bg }]}>{done ? <Icon name="check" size={16} color={c.onAccent} /> : null}</View>
      </Pressable>
      <Pressable testID={`crm.today.task.${x.id}`} disabled={!open} onPress={open} accessibilityRole="button" accessibilityLabel={`${x.title} ${sub}`} style={styles.body}>
        <View style={cardStyles.mid}>
          <Text style={[styles.title, done && styles.strike, { color: done ? c.textDim : c.text }]} numberOfLines={2}>
            {x.title}
          </Text>
          {sub ? (
            <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
        {chip ? <Chip testID={`crm.today.chip.${x.id}`} text={chip.text} tone={chip.late ? "red" : "plain"} /> : null}
      </Pressable>
      {x.contactId && canRing(x) ? <CallBtn testID={`crm.today.call.${x.id}`} label={`${t("call")} ${x.contactName ?? ""}`} disabled={calls.calling !== null} onPress={() => calls.call(x.contactId!, x.dealId, x.tel)} /> : null}
    </View>
  );
}

/** แถวลูกค้าใหม่ — มาจากไหน · เมื่อไร · โทร (เฉพาะคนที่มีเบอร์ให้เห็น · ขอเบอร์ตอนกด) */
function Lead({ p, first, now, open, calls }: { p: LeadRow; first: boolean; now: number; open: OpenRow; calls: Calls }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const src = p.source ? t(`src_${p.source}` as never) : null;
  const sub = [src ? t("fromSrc", { src }) : null, agoText(p.createdAt, now, lang)].filter(Boolean).join(" · ");
  return (
    <View style={[cardStyles.row, styles.lead, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Pressable testID={`crm.today.lead.${p.id}`} onPress={() => open({ kind: "contact", id: p.id })} accessibilityRole="button" accessibilityLabel={`${p.name} ${sub}`} style={styles.body}>
        <Avatar name={p.name} />
        <View style={cardStyles.mid}>
          <Text style={[cardStyles.t, { color: c.text }]} numberOfLines={1}>
            {p.name}
          </Text>
          {sub ? (
            <Text style={[cardStyles.s, { color: c.textDim }]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {p.canCall ? <CallBtn testID={`crm.today.lead-call.${p.id}`} label={`${t("call")} ${p.name}`} disabled={calls.calling !== null} onPress={() => calls.call(p.id)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 120 },
  emptyT: { fontSize: 22, lineHeight: 30, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
  why: { paddingTop: 10 },
  emptyB: { minWidth: 180, marginTop: 14 },
  page: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 130 },
  pageWide: { width: "100%", maxWidth: 720, alignSelf: "center" },
  sec: { fontSize: 15, lineHeight: 21, fontWeight: "700", paddingTop: 18, paddingBottom: 8, paddingHorizontal: 4 },
  task: { paddingLeft: 6, minHeight: 62, gap: 6 },
  lead: { paddingLeft: 12, minHeight: 62, gap: 6 },
  ck: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: "600" },
  strike: { textDecorationLine: "line-through", fontWeight: "500" },
});
