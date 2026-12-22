// รออนุมัติรวมทุกกิจการ (ใบ S2.5 · แบบ A6 sec-a.jpg หน้า 6 + sec-dark-a.jpg หน้า 6)
//   ข้อมูล: GET secretary/inbox (เส้นระดับผู้ใช้ — ไม่ส่ง x-tenant-id · รายการของทุกกิจการที่ผู้ใช้เห็น) · badge = secretary/inbox/count.canApprove (store กลางของโซน)
//   อนุมัติ/ตีกลับ: POST secretary/proposals/[id]/approve|reject หรือ secretary/plans/[id]/approve|reject ด้วย x-tenant-id = tenantId ของรายการ
//     (ไม่สลับกิจการ active) · ยืนยัน 2 ชั้น + ชีตตีกลับ C4 = useApprovalFlow เดิมของห้องงาน (S2.4)
//   canApprove=false ⇒ ปุ่มปิด + บรรทัดเหตุผล · แตะรายการ ⇒ สลับกิจการ (ถ้าต่าง) แล้วเปิด /secretary/room/[roomId]
//   Lekaa FAB (15 พ.ย.): `canOpenRoom=false` (งานของคนอื่น — ผู้อนุมัติไม่อ่านห้อง) ⇒ แตะแล้วขึ้นข้อความแทนการเปิดห้อง (อนุมัติ/ตีกลับในกล่องนี้ได้ตามเดิม)
//   แท็บ 4: ทั้งหมด / เงิน / ส่งลูกค้า / ลบ-ยกเลิก (ชั้นของรายการ — class ของเซิร์ฟเวอร์ถ้ามี ไม่งั้นจาก kind/risk) · จัดกลุ่มตามกิจการ
//   MCP มือถือ (20 ธ.ค.): ข้อความไม่ครบบนการ์ด (เซิร์ฟเวอร์ตัดที่ 200 ตัว หรือจอตัดบรรทัด) ⇒ อนุมัติ/แตะการ์ด = ชีตอ่านเต็ม (โหลด GET secretary/proposals/[id]
//     เมื่อถูกตัด · เลื่อนอ่านได้ · ขึ้นบรรทัดตามเดิม) แล้วค่อยอนุมัติ/ตีกลับจากชีต (ยืนยัน 2 ชั้นเดิม) · อนุมัติที่เห็นเต็มแล้วส่ง `seenFull` ·
//     เซิร์ฟเวอร์ตอบ needsFullView ⇒ เปิดชีตอ่านเต็มให้เอง · ป้ายที่มา "จากผู้ช่วยภายนอก · <คีย์>" · "ดู" ห้องของคีย์ = จอแชทแบบอ่านอย่างเดียว ·
//     เว้นท้ายรายการเท่าปุ่มลอย Lekaa (แถวสุดท้ายไม่โดนบัง)
//   รอบ 2: ชีตอ่านเต็มโหลดฉบับเต็มจากเซิร์ฟเวอร์ทุกครั้ง (ไม่ใช้ข้อความ 200 ตัวของแถวแทน) · ปุ่มอนุมัติเปิดเมื่อข้อความที่โหลดมาอยู่บนจอแล้ว ·
//     แผน = ไม่อนุมัติจากแถวเลย: แตะ/อนุมัติ ⇒ ชีตแสดงทุกขั้น (GET secretary/plans/[id] · ป้ายชนิด · ข้อความ · เครื่องหมายลบถาวร) แล้วค่อยอนุมัติ
//     (ยืนยัน 2 ชั้นเดิมของแผนที่มีขั้นลบถาวร) · อนุมัติที่เห็นเต็มแล้วส่ง `seenFull` ทั้งข้อเสนอและแผน
// ข้อความผ่าน i18n (sec.inbox.*) · สีจากธีม · สเกล R-UI1
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "@/src/components/ui/text";
import { AiryScreen, Glass, Icon, IconBtn, LoadError, Loading, SectionLabel, Sheet, SysBadge, Tabs, type TabItem } from "@/src/components/airy";
import { kindLabel, originText, useApprovalFlow, type ApprovalActions, type ApprovalIds } from "@/src/components/secretary/ApprovalCard";
import { sysColor, sysShortKey } from "@/src/components/secretary/sys";
import { LEKAA_FAB_CLEARANCE } from "@/src/components/lekaa/core";
import { InboxItem, type InboxItemIds } from "@/src/components/secretary/InboxItem";
import { roomTime } from "@/src/components/secretary/RoomCard";
import {
  DEFAULT_SECRETARY_NAME,
  inboxToApproval,
  normalizeInbox,
  refreshZoneBadges,
  isDenied,
  isExternalOrigin,
  isNonMemberConversation,
  normalizeFullProposal,
  normalizeFullPlan,
  fullPlanToApproval,
  type FullPlan,
  secGet,
  secGetId,
  secPostId,
  type FullProposal,
  useSecretaryMe,
  useZoneBadgeCounts,
  type InboxRow,
} from "@/src/api/secretary";
import { useAuth } from "@/src/lib/auth-context";
import { useT } from "@/src/i18n";
import { F, glassStyle, shadow, useTheme } from "@/src/theme/index";
import { cardGap, radii, size, spacing, type as T } from "@/src/theme/tokens";

type Tab = "all" | "money" | "customer" | "delete";

const ITEM_IDS: InboxItemIds = {
  item: "sec-inbox-item",
  open: "sec-inbox-open",
  reject: "sec-inbox-reject",
  approve: "sec-inbox-approve",
  why: "sec-inbox-why",
  cannot: "sec-inbox-cannot",
  note: "sec-inbox-note",
};
const TAB_IDS: Record<Tab, string> = { all: "sec-inbox-tab-all", money: "sec-inbox-tab-money", customer: "sec-inbox-tab-customer", delete: "sec-inbox-tab-delete" };
/** ชีตยืนยัน 2 ชั้น/ตีกลับ (useApprovalFlow) — ไม่มีการ์ด/แก้ในกล่องรวม */
const AP_IDS: ApprovalIds = {
  card: "sec-inbox-approval",
  approve: "sec-inbox-approve",
  reject: "sec-inbox-reject",
  edit: "sec-inbox-edit",
  why: "sec-inbox-why",
  auto: "sec-inbox-auto",
  steps: "sec-inbox-steps",
  step: "sec-inbox-step",
  confirm2x: "sec-inbox-confirm2x",
  rejectSheet: "sec-inbox-reject-sheet",
  editSheet: "sec-inbox-edit-sheet",
};

const inTab = (r: InboxRow, tab: Tab) => (tab === "money" ? r.cls.money : tab === "customer" ? r.cls.customer : tab === "delete" ? r.cls.destructive : true);

/** ชีตอ่านเต็ม: ฉบับเต็มที่โหลดจากเซิร์ฟเวอร์เสมอ (ข้อเสนอ = full · แผน = plan) — ยังไม่ได้ = ปุ่มอนุมัติปิด */
type Detail = { row: InboxRow; full: FullProposal | null; plan: FullPlan | null; state: "ready" | "loading" | "error" | "gone" };

export default function SecretaryInboxScreen() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const t = useT();
  const router = useRouter();
  const { activeTenantId, tenants, switchTenant } = useAuth();
  const name = useSecretaryMe()?.name ?? DEFAULT_SECRETARY_NAME;
  const badge = useZoneBadgeCounts().secretary;

  const [rows, setRows] = useState<InboxRow[] | null>(null);
  const [offline, setOffline] = useState(false);
  // R-S2.14h: 403 = การ์ดล็อก (LoadError denied) แทนรายการ/ข้อความออฟไลน์
  const [denied, setDenied] = useState(false);
  const [tab, setTab] = useState<Tab>("all");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [openErr, setOpenErr] = useState<string | null>(null);
  const byId = useRef(new Map<string, InboxRow>());
  const [detail, setDetail] = useState<Detail | null>(null);
  /** รายการที่ผู้ใช้เห็นข้อความเต็มแล้ว (ชีตอ่านเต็ม) — อนุมัติส่ง seenFull */
  const seen = useRef(new Set<string>());
  const openDetailRef = useRef<(r: InboxRow) => void>(() => {});

  const load = useCallback(async () => {
    try {
      const r = await secGet("secretary/inbox", { take: 100 });
      const list = normalizeInbox(r);
      byId.current = new Map(list.map((x) => [x.id, x]));
      setRows(list);
      setOffline(false);
      setDenied(false);
      setNowMs(Date.now());
    } catch (e) {
      if (isDenied(e)) {
        setDenied(true);
        setOffline(false);
        setRows([]);
        byId.current = new Map();
        return;
      }
      setOffline(true);
      setRows((x) => x ?? []);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // อนุมัติ/ตีกลับในนามกิจการของรายการ (header x-tenant-id = row.tenantId) — ไม่แตะกิจการ active
  const actions: ApprovalActions = useMemo(
    () => ({
      approve: async (item, confirm2x) => {
        const row = byId.current.get(item.id);
        const tenantId = row?.tenantId;
        const base = confirm2x ? { confirm2x: true } : {};
        const body = seen.current.has(item.id) ? { ...base, seenFull: true } : base;
        if (item.type === "plan") {
          const res = await secPostId("secretary/plans/[id]/approve", item.id, body, { tenantId });
          if (!res.ok && res.needsFullView && row) openDetailRef.current(row);
          return res;
        }
        const res = await secPostId("secretary/proposals/[id]/approve", item.id, body, { tenantId });
        // เซิร์ฟเวอร์บอกว่าต้องอ่านเต็มก่อน (จอประเมินว่าเห็นครบแต่ข้อความยาวเกินที่กล่องตัด) ⇒ เปิดชีตอ่านเต็มให้เลย
        if (!res.ok && res.needsFullView && row) openDetailRef.current(row);
        return res;
      },
      reject: (item, body) => {
        const tenantId = byId.current.get(item.id)?.tenantId;
        return item.type === "plan"
          ? secPostId("secretary/plans/[id]/reject", item.id, {}, { tenantId })
          : secPostId("secretary/proposals/[id]/reject", item.id, body, { tenantId });
      },
      edit: async () => ({ ok: false }),
    }),
    [],
  );
  // R-S2.4b: ok ⇒ เอารายการออกทันที (แล้วโหลดใหม่ให้ตรงเซิร์ฟเวอร์) · ok:false/409/410 ⇒ โหลดใหม่ทันที
  const onDone = useCallback(
    (item: { id: string }, removed: boolean) => {
      if (removed) setRows((l) => (l ?? []).filter((x) => x.id !== item.id));
      // ไม่ผ่าน/หมดอายุ: โหลดใหม่ — รายการหายไป (ถูกจัดการที่อื่นแล้ว) ⇒ บอกด้วยข้อความสั้นท้ายจอ · ยังรออยู่ = คงไว้พร้อมเหตุผลบนการ์ด
      void load().then(() => {
        if (!removed && !byId.current.has(item.id)) setOpenErr(t("sec.inbox.detail.gone"));
      });
      if (activeTenantId) void refreshZoneBadges();
    },
    [load, activeTenantId, t],
  );
  const flow = useApprovalFlow({ actions, onDone, name, ids: AP_IDS });
  const { flash } = flow;
  const clearRef = useRef(flow.clearFlash);
  clearRef.current = flow.clearFlash;
  useEffect(() => {
    if (!flash && !openErr) return;
    const h = setTimeout(() => {
      clearRef.current();
      setOpenErr(null);
    }, 4000);
    return () => clearTimeout(h);
  }, [flash, openErr]);
  const flashText = openErr ?? flash?.text ?? null;
  const flashWarn = !!openErr || !!flash?.warn;

  // แตะรายการ: กิจการต่างจาก active ⇒ switchTenant ก่อน (รายการของร้านที่เป็นสมาชิกเท่านั้น) แล้วเปิดห้องงาน
  const open = async (r: InboxRow) => {
    setOpenErr(null);
    // Lekaa FAB ▸ งานของคนอื่น (ผู้อนุมัติไม่ได้อ่านห้อง) — อนุมัติ/ตีกลับจากกล่องนี้ได้ แต่ไม่เปิดห้อง
    if (!r.canOpenRoom) {
      setOpenErr(t("sec.inbox.notYours"));
      return;
    }
    const origin = originText(t, r.origin);
    // ห้องของผู้ช่วยภายนอก (คีย์ API · แอปที่เชื่อม OAuth) = จอแชทแบบอ่านอย่างเดียว + หัวจอเป็นป้ายที่มา
    const viewOnly = isNonMemberConversation(r.conversationId) || isExternalOrigin(r.origin);
    const chat = r.conversationId
      ? `/chat/${r.conversationId}` + (viewOnly ? `?ro=1${origin ? `&title=${encodeURIComponent(origin)}` : ""}` : "")
      : null;
    const target = r.roomId ? `/secretary/room/${r.roomId}` : chat;
    if (!target) {
      setOpenErr(t("sec.inbox.noRoom"));
      return;
    }
    if (r.tenantId !== activeTenantId && tenants.some((x) => x.tenantId === r.tenantId)) await switchTenant(r.tenantId);
    router.push(target);
  };

  // ชีตอ่านเต็ม: โหลดฉบับเต็มในนามกิจการของรายการทุกครั้ง (ข้อเสนอ = ข้อความทั้งหมด · แผน = ทุกขั้น) — ไม่ใช้ข้อความที่ตัดของแถวแทน
  const openDetail = useCallback(
    (r: InboxRow) => {
      setOpenErr(null);
      setDetail({ row: r, full: null, plan: null, state: "loading" });
      const done = (st: { full?: FullProposal | null; plan?: FullPlan | null; status: string } | null) => {
        setDetail((d) => {
          if (!d || d.row.id !== r.id) return d;
          if (!st) return { ...d, state: "error" };
          if (st.status && st.status !== "PENDING") return { ...d, state: "gone" };
          return { ...d, full: st.full ?? null, plan: st.plan ?? null, state: "ready" };
        });
        if (st && st.status && st.status !== "PENDING") void load(); // ถูกทำไปแล้ว/หมดอายุ ⇒ โหลดรายการใหม่
      };
      const req =
        r.type === "plan"
          ? secGetId("secretary/plans/[id]", r.id, undefined, { tenantId: r.tenantId }).then((v) => {
              const plan = normalizeFullPlan(v);
              return plan ? { plan, status: plan.status } : null;
            })
          : secGetId("secretary/proposals/[id]", r.id, undefined, { tenantId: r.tenantId }).then((v) => {
              const full = normalizeFullProposal(v);
              return full ? { full, status: full.status } : null;
            });
      req.then(done).catch(() => {
        setDetail((d) => (d && d.row.id === r.id ? { ...d, state: "error" } : d));
        void load(); // ไม่พบ (ถูกทำ/หมดอายุ) ⇒ โหลดรายการใหม่
      });
    },
    [load],
  );
  openDetailRef.current = openDetail;
  const closeDetail = useCallback(() => setDetail(null), []);
  const detailText = detail && detail.state === "ready" && detail.row.type !== "plan" ? (detail.full?.summary ?? null) : null;
  const detailPlan = detail && detail.state === "ready" && detail.row.type === "plan" ? detail.plan : null;
  const detailShown = !!detailText || !!detailPlan;
  const detailApprove = () => {
    if (!detail || !detailShown || detail.state !== "ready") return;
    const r = detail.row;
    seen.current.add(r.id);
    setDetail(null);
    if (!r.canApprove) return;
    void flow.approve(detailPlan ? fullPlanToApproval(r, detailPlan) : inboxToApproval(r), false);
  };
  const detailReject = () => {
    if (!detail) return;
    const r = detail.row;
    setDetail(null);
    if (r.canApprove) flow.startReject(detailPlan ? fullPlanToApproval(r, detailPlan) : inboxToApproval(r));
  };

  const back = () => {
    if (router.canGoBack()) router.back();
    else router.navigate("/secretary");
  };

  const all = rows ?? [];
  const counts = useMemo(() => {
    const n = (k: Tab) => all.filter((r) => inTab(r, k)).length;
    return { all: all.length, money: n("money"), customer: n("customer"), delete: n("delete") };
  }, [all]);
  const tabs: TabItem[] = (["all", "money", "customer", "delete"] as const).map((k) => ({
    key: k,
    testID: TAB_IDS[k],
    label: t(`sec.inbox.tab.${k}`),
    count: counts[k],
  }));
  const shown = all.filter((r) => inTab(r, tab));
  const groups = useMemo(() => {
    const out: { tenantId: string; tenantName: string; items: InboxRow[] }[] = [];
    for (const r of shown) {
      const g = out.find((x) => x.tenantId === r.tenantId);
      if (g) g.items.push(r);
      else out.push({ tenantId: r.tenantId, tenantName: r.tenantName, items: [r] });
    }
    return out;
  }, [shown]);

  return (
    <AiryScreen testID="sec-inbox">
      <ScrollView
        testID="sec-inbox-list"
        contentContainerStyle={[styles.page, { paddingBottom: LEKAA_FAB_CLEARANCE + insets.bottom }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.bar}>
          <IconBtn testID="sec-inbox-back" icon="chevron-left" label={t("sec.inbox.back")} onPress={back} />
        </View>
        <Text style={[styles.h, { color: c.text }]}>{t("sec.inbox.title")}</Text>
        {/* S2.14: ตัวเลขโผล่เมื่อรู้ผลแล้วเท่านั้น (ไม่โชว์ "0 รายการ" ตอนโหลด/ล้มก่อนได้รายการ) */}
        {rows && !denied && !(offline && all.length === 0) ? (
          <Text testID="sec-inbox-sub" style={[styles.sub, { color: c.textMuted }]}>
            {t("sec.inbox.sub", { n: all.length, k: badge })}
          </Text>
        ) : null}
        {rows === null ? <Loading testID="sec-inbox-loading" /> : null}
        {denied ? <LoadError testID="sec-inbox-denied" denied /> : null}

        {all.length > 0 ? (
          <View style={styles.tabs}>
            <Tabs testID="sec-inbox-tabs" items={tabs} active={tab} onChange={(k) => setTab(k as Tab)} dense bleed={spacing.page - 2} />
          </View>
        ) : null}

        {rows && all.length === 0 && !offline && !denied ? (
          <Glass testID="sec-inbox-empty" style={styles.empty}>
            <Icon name="check-circle" size={28} color={c.status.run} />
            <Text style={[styles.emptyT, { color: c.text }]}>{t("sec.inbox.empty")}</Text>
            <Text style={[styles.emptyS, { color: c.textMuted }]}>{t("sec.inbox.emptySub", { name })}</Text>
          </Glass>
        ) : null}
        {all.length > 0 && shown.length === 0 ? <Text style={[styles.none, { color: c.textMuted }]}>{t("sec.inbox.emptyTab")}</Text> : null}

        {groups.map((g) => (
          <View key={g.tenantId} testID="sec-inbox-group">
            <SectionLabel style={styles.group}>{g.tenantName || g.tenantId}</SectionLabel>
            {g.items.map((r) => (
              <View key={r.id} style={styles.item}>
                <InboxItem
                  row={r}
                  canApprove={r.canApprove}
                  ids={ITEM_IDS}
                  time={roomTime(t, "OPEN", r.createdAt, nowMs)}
                  busy={flow.busyId !== null}
                  mine={flow.busyId === r.id}
                  note={flow.notes[r.id] ?? null}
                  onOpen={() => void open(r)}
                  onReject={() => {
                    if (r.canApprove) flow.startReject(inboxToApproval(r));
                  }}
                  onApprove={() => {
                    if (r.canApprove) void flow.approve(inboxToApproval(r), false);
                  }}
                  onReadFull={() => openDetail(r)}
                />
              </View>
            ))}
          </View>
        ))}

        {/* R-S2.14h: การ์ดล้มตัวเดียวกับทุกจอ (เดิม: ข้อความกดได้ sec-inbox-retry) */}
        {offline ? <LoadError testID="sec-inbox-error" message={t("sec.inbox.offline")} onRetry={() => void load()} /> : null}
      </ScrollView>

      {flashText ? (
        <Text testID="sec-inbox-flash" style={[styles.flash, { bottom: LEKAA_FAB_CLEARANCE + insets.bottom }, { color: flashWarn ? c.warn.fg : c.text, backgroundColor: flashWarn ? c.warn.bg : c.chip.bg }]}>
          {flashText}
        </Text>
      ) : null}
      <Sheet visible={!!detail} onClose={closeDetail} testID="sec-inbox-detail" top={90 + insets.top}>
        {detail ? (
          <View style={styles.dWrap}>
            <View style={styles.dHead}>
              {detail.row.module ? <SysBadge sys={sysColor(detail.row.module)} label={t(sysShortKey(detail.row.module))} solid /> : null}
              <Text style={[styles.dTitle, { color: c.text }]} numberOfLines={2}>
                {detail.row.type === "plan" ? detailPlan?.title || detail.row.summary || t("sec.inbox.plan") : kindLabel(t, detail.row.kind, detail.row.module, detail.row.kindLabel)}
              </Text>
            </View>
            {originText(t, detail.full?.origin ?? detail.plan?.origin ?? detail.row.origin) ? (
              <Text testID="sec-inbox-detail-origin" style={[styles.dOrigin, { color: c.textMuted }]} numberOfLines={1}>
                {originText(t, detail.full?.origin ?? detail.plan?.origin ?? detail.row.origin)}
              </Text>
            ) : null}
            <Text style={[styles.dHint, { color: c.textMuted }]}>
              {(() => {
                // รอบแก้ 21 ธ.ค. (g) ▸ ยังไม่ได้ขั้นของแผน (กำลังโหลด/ล้ม) ⇒ ไม่โชว์ "แผน 0 ขั้น"
                const hint =
                  detail.row.type !== "plan"
                    ? t("sec.inbox.detail.hint")
                    : detailPlan
                      ? t("sec.inbox.detail.planHint", { n: detailPlan.steps.length })
                      : detail.state === "loading"
                        ? t("sec.inbox.detail.planLoading")
                        : t("sec.inbox.plan");
                return detail.row.tenantName ? `${detail.row.tenantName} · ${hint}` : hint;
              })()}
            </Text>
            <ScrollView testID="sec-inbox-detail-scroll" style={[glassStyle(c, radii.k + 4), styles.dScroll]} contentContainerStyle={styles.dScrollIn}>
              {detail.state === "loading" ? <ActivityIndicator color={c.textMuted} /> : null}
              {detail.state === "error" ? <Text style={[styles.dBody, { color: c.warn.fg }]}>{t("sec.room.ap.err")}</Text> : null}
              {detail.state === "gone" ? <Text style={[styles.dBody, { color: c.warn.fg }]}>{t("sec.inbox.detail.gone")}</Text> : null}
              {detailText ? (
                <Text testID="sec-inbox-detail-text" style={[styles.dBody, { color: c.text }]} selectable>
                  {detailText}
                </Text>
              ) : null}
              {detailPlan ? (
                <View testID="sec-inbox-detail-steps">
                  {detailPlan.steps.map((s, i) => (
                    <View key={`${i}-${s.kind}`} testID="sec-inbox-detail-step" style={[styles.dStep, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.textMuted } : null]}>
                      <View style={styles.dStepHead}>
                        <Text style={[styles.dStepN, { color: c.textMuted }]}>{t("sec.inbox.detail.stepN", { n: i + 1 })}</Text>
                        {s.module ? <SysBadge sys={sysColor(s.module)} label={t(sysShortKey(s.module))} /> : null}
                        <Text style={[styles.dStepK, { color: c.text }]} numberOfLines={2}>
                          {kindLabel(t, s.kind, s.module, s.kindLabel)}
                        </Text>
                      </View>
                      {s.destructive ? (
                        <Text testID="sec-inbox-detail-step-destructive" style={[styles.dStepX, { color: c.bad.fg, backgroundColor: c.warn.bg }]}>
                          {t("sec.inbox.detail.stepDestructive")}
                        </Text>
                      ) : null}
                      <Text style={[styles.dBody, { color: c.text }]} selectable>
                        {s.summary}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </ScrollView>
            {detail.row.why && detail.row.canApprove ? <Text style={[styles.dWhy, { color: c.warn.fg, backgroundColor: c.warn.bg }]}>{t("sec.inbox.why", { why: detail.row.why })}</Text> : null}
            {!detail.row.canApprove ? <Text style={[styles.dWhy, { color: c.textDim, backgroundColor: c.chip.bg }]}>{t("sec.inbox.cannot")}</Text> : null}
            <View style={[styles.dActs, { paddingBottom: insets.bottom }]}>
              <Pressable testID="sec-inbox-detail-close" accessibilityRole="button" onPress={closeDetail} style={[glassStyle(c, size.iconBtn / 2), styles.dBtn]}>
                <Text style={[styles.dBtnT, { color: c.text }]}>{t("sec.inbox.detail.close")}</Text>
              </Pressable>
              <Pressable
                testID="sec-inbox-detail-reject"
                accessibilityRole="button"
                accessibilityState={{ disabled: !detail.row.canApprove }}
                disabled={!detail.row.canApprove || detail.state === "gone"}
                onPress={detailReject}
                style={[glassStyle(c, size.iconBtn / 2), styles.dBtn]}
              >
                <Text style={[styles.dBtnT, { color: detail.row.canApprove ? c.text : c.btnOff.fg }]}>{t("sec.inbox.reject")}</Text>
              </Pressable>
              {(() => {
                const off = !detail.row.canApprove || detail.state !== "ready" || !detailShown || flow.busyId !== null;
                return (
                  <Pressable
                    testID="sec-inbox-detail-approve"
                    accessibilityRole="button"
                    accessibilityState={{ disabled: off }}
                    disabled={off}
                    onPress={detailApprove}
                    style={[styles.dBtn, styles.dMain, off ? { backgroundColor: c.btnOff.bg } : [{ backgroundColor: c.accent }, shadow(c.accentShadow)]]}
                  >
                    <Text style={[styles.dBtnT, { color: off ? c.btnOff.fg : c.onAccent }]} numberOfLines={1}>
                      {detail.row.type === "plan" ? t("sec.room.ap.approvePlan") : detail.row.cls.customer ? t("sec.inbox.approveSend") : t("sec.inbox.approve")}
                    </Text>
                  </Pressable>
                );
              })()}
            </View>
          </View>
        ) : null}
      </Sheet>
      {flow.sheets}
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: spacing.page, paddingTop: 14, paddingBottom: 40 },
  bar: { height: 52, flexDirection: "row", alignItems: "center" },
  h: { fontSize: F.title, fontWeight: "700", letterSpacing: -0.5, marginTop: F.v(40), lineHeight: 38 },
  sub: { fontSize: F.sub, lineHeight: 20, marginTop: 4 },
  tabs: { marginTop: F.v(26) - 4, marginHorizontal: -2 },
  group: { marginTop: F.v(30), marginBottom: 8 },
  item: { marginBottom: cardGap },
  empty: { marginTop: F.v(60), alignItems: "center", gap: spacing.sm, paddingVertical: 28 },
  emptyT: { fontSize: T.h, fontWeight: "700", textAlign: "center" },
  emptyS: { fontSize: T.sub, lineHeight: 20, textAlign: "center" },
  none: { fontSize: T.sub, textAlign: "center", marginTop: F.v(40) },
  retry: { minHeight: size.iconBtn, justifyContent: "center" },
  dWrap: { flex: 1, minHeight: 0 },
  dHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  dTitle: { flex: 1, minWidth: 0, fontSize: T.h + 1, fontWeight: "700", lineHeight: 26 },
  dOrigin: { fontSize: T.cap, lineHeight: 18, marginTop: 6 },
  dHint: { fontSize: T.cap, lineHeight: 18, marginTop: 4 },
  dScroll: { flex: 1, minHeight: 0, marginTop: spacing.md },
  dScrollIn: { paddingVertical: 12, paddingHorizontal: 14 },
  dBody: { fontSize: T.sub + 0.5, lineHeight: 23 },
  dStep: { paddingVertical: 10 },
  dStepHead: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  dStepN: { fontSize: T.cap, fontWeight: "700" },
  dStepK: { flex: 1, minWidth: 0, fontSize: T.sub, fontWeight: "700", lineHeight: 20 },
  dStepX: { alignSelf: "flex-start", fontSize: T.cap, fontWeight: "700", lineHeight: 18, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginBottom: 6, overflow: "hidden" },
  dWhy: { fontSize: 13, lineHeight: 19.5, borderRadius: radii.k + 2, paddingVertical: 8, paddingHorizontal: 12, marginTop: 10, overflow: "hidden" },
  dActs: { flexDirection: "row", gap: 8, marginTop: 14 },
  dBtn: { flex: 1, height: size.iconBtn, borderRadius: size.iconBtn / 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  dMain: { flex: 1.6 },
  dBtnT: { fontSize: T.sub + 1, fontWeight: "600" },
  flash: { position: "absolute", left: spacing.page, right: spacing.page, fontSize: T.sub, lineHeight: 20, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 18, overflow: "hidden", textAlign: "center" },
});
