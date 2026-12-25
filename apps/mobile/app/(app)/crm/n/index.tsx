// วันนี้ — หน้าแรกของระบบ CRM (C4 · แบบ Today.png · TodayDark.png · TabToday.png · NewTask.png)
//   params: ?sys=<systemId> (ไม่มี = ระบบ CRM ใบแรกที่เปิดได้)
//   หมวด: เลยกำหนด · วันนี้ · ลูกค้าใหม่ที่ยังไม่ได้ติดต่อ (ของฉัน · สถานะใหม่) · ติ๊กเสร็จ (หน่วงส่ง 5 วินาที + ย้อนกลับ) · โทร · ปุ่ม + = งานติดตามใหม่
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, Loading } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useLang } from "@/src/i18n";
import { onSay } from "@/src/features/crm/bus";
import { CallBtn, Chip, List, Section, cardStyles } from "@/src/features/crm/cards";
import { Avatar } from "@/src/features/crm/DealCardView";
import { agoText, taskChip } from "@/src/features/crm/format";
import { NewTaskSheet } from "@/src/features/crm/NewTaskSheet";
import { UndoBar } from "@/src/features/crm/sheets";
import { useCrmT } from "@/src/features/crm/strings";
import { CrmTabBar } from "@/src/features/crm/TabBar";
import { CrmTopBar } from "@/src/features/crm/TopBar";
import { AddFab, CtaButton, LoadErrorView, PlainIconBtn, TOAST_BOTTOM } from "@/src/features/crm/ui";
import { useHome, useTodayCount } from "@/src/features/crm/useHome";
import { useNav } from "@/src/features/crm/useNav";
import { useToday, type TodayCtl } from "@/src/features/crm/useToday";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { CTA_BOTTOM } from "@/src/theme/tokens";
import type { Person, TodayTask } from "@/src/features/crm/wire";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmTodayScreen() {
  const params = useLocalSearchParams<{ sys?: string }>();
  const { activeTenantId } = useAuth();
  if (!activeTenantId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  // ร้านใหม่/ระบบใหม่ = จอใหม่ทั้งชุด (ของร้านเดิมห้ามค้างบนจอ)
  return <Today key={`${activeTenantId}:${one(params.sys)}`} tenantId={activeTenantId} sys={one(params.sys) || null} />;
}

function Today({ tenantId, sys }: { tenantId: string; sys: string | null }) {
  const { c } = useTheme();
  const t = useCrmT();
  const wide = useWideScreen();
  const router = useRouter();
  const { user } = useAuth();
  const who = `${user?.id ?? ""}:${tenantId}`;
  const h = useHome(tenantId, sys);
  const ctl = useToday(h.home, tenantId, who);
  const nav = useNav(h.home?.scope.systemId ?? sys);
  const count = useTodayCount(h.home?.scope ?? null, who, false);
  const [adding, setAdding] = useState(false);
  useLekaaFabHidden(true);
  useFocusEffect(useCallback(() => onSay(who, (s) => ctl.say(s.text, s.bad)), [who, ctl.say])); // eslint-disable-line react-hooks/exhaustive-deps -- ctl.say คงที่
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  const d = ctl.data;
  const empty = !!d && !d.overdue.length && !d.today.length && !d.leads.length;

  const pane = (
    <>
      <CrmTopBar
        screen="today"
        title={h.home?.title ?? "CRM"}
        wide={wide}
        onBack={wide ? undefined : back}
        middle={wide ? <CrmTabBar at="today" count={count} nav={nav} wide /> : undefined}
        right={
          <>
            <PlainIconBtn testID="crm.today.search" icon="search" label={t("search")} />
            <PlainIconBtn testID="crm.today.menu" icon="more-horizontal" label={t("sysMenu")} />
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
            <CtaButton flat testID="crm.today.first" label={t("newTask")} onPress={() => setAdding(true)} />
          </View>
        </View>
      ) : (
        <Content ctl={ctl} nav={nav} wide={wide} />
      )}
      {d && !empty ? <AddFab testID="crm.today.add" label={t("newTask")} wide={wide} onPress={() => setAdding(true)} /> : null}
      <UndoBar screen="today" bar={ctl.bar} onUndo={ctl.undo} onClose={ctl.closeBar} wide={wide} bottom={wide ? CTA_BOTTOM : TOAST_BOTTOM} />
    </>
  );
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !adding }} />
      <AiryScreen testID="crm.today" topBar={wide ? <SecTopBar zone="systems" activePath={h.home ? `/app/sys/${h.home.scope.systemId}` : null} showPlus={false} /> : undefined}>
        {pane}
      </AiryScreen>
      {/* op: activities.log */}
      <NewTaskSheet
        open={adding}
        scope={h.home?.scope ?? null}
        about={null}
        onClose={() => setAdding(false)}
        onSaved={() => {
          ctl.say(t("taskSaved"), false);
          void ctl.reload(false);
        }}
      />
    </View>
  );
}

function Content({ ctl, nav, wide }: { ctl: TodayCtl; nav: ReturnType<typeof useNav>; wide: boolean }) {
  const { c } = useTheme();
  const t = useCrmT();
  const d = ctl.data!;
  const mid = (list: TodayTask[]) => list.map((x, i) => <Row key={x.id} task={x} first={i === 0} ctl={ctl} nav={nav} />);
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
          <Section title={t("today")} n={d.today.length} />
          <List>{mid(d.today)}</List>
        </>
      ) : null}
      {d.leads.length ? (
        <>
          <Section title={t("newLeads")} n={d.leads.length} />
          <List>
            {d.leads.map((x, i) => (
              <Lead key={x.id} p={x} first={i === 0} now={d.now} nav={nav} ctl={ctl} />
            ))}
          </List>
        </>
      ) : null}
    </ScrollView>
  );
}

/** แถวงาน: วงกลมติ๊ก (op activities.complete หน่วงส่ง) · ชิปเวลา · โทร (เมื่อมีเบอร์ให้เห็น) · แตะแถว = เปิดดีล/ลูกค้าที่ผูก */
function Row({ task: x, first, ctl, nav }: { task: TodayTask; first: boolean; ctl: TodayCtl; nav: ReturnType<typeof useNav> }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const d = ctl.data!;
  const done = d.done.has(x.id);
  const chip = done ? null : taskChip(x.at, d.now, lang);
  const phone = x.contactId ? ctl.phones[x.contactId] : null;
  const sub = [x.contactName, x.dealTitle ?? x.companyName].filter(Boolean).join(" · ");
  const open = x.dealId ? () => nav.deal(x.dealId!) : x.contactId ? () => nav.contact(x.contactId!) : undefined;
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
      {phone && x.contactId ? <CallBtn testID={`crm.today.call.${x.id}`} label={`${t("call")} ${x.contactName ?? ""}`} onPress={() => void ctl.call(x.contactId!, x.dealId, phone)} /> : null}
    </View>
  );
}

/** แถวลูกค้าใหม่ — มาจากไหน · เมื่อไร · โทร (เบอร์ที่คำตอบให้เห็นเท่านั้น) */
function Lead({ p, first, now, nav, ctl }: { p: Person; first: boolean; now: number; nav: ReturnType<typeof useNav>; ctl: TodayCtl }) {
  const { c } = useTheme();
  const t = useCrmT();
  const lang = useLang();
  const src = p.source ? t(`src_${p.source}` as never) : null;
  const sub = [src ? t("fromSrc", { src }) : null, agoText(p.createdAt, now, lang)].filter(Boolean).join(" · ");
  return (
    <View style={[cardStyles.row, styles.lead, !first && { borderTopWidth: 1, borderTopColor: c.divider }]}>
      <Pressable testID={`crm.today.lead.${p.id}`} onPress={() => nav.contact(p.id)} accessibilityRole="button" accessibilityLabel={`${p.name} ${sub}`} style={styles.body}>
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
      {p.phone ? <CallBtn testID={`crm.today.lead-call.${p.id}`} label={`${t("call")} ${p.name}`} onPress={() => void ctl.call(p.id, null, p.phone!)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  state: { flex: 1, paddingHorizontal: 20 },
  empty: { alignItems: "center", justifyContent: "center", gap: 6, paddingBottom: 120 },
  emptyT: { fontSize: 22, lineHeight: 30, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: 16, lineHeight: 23, textAlign: "center" },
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
