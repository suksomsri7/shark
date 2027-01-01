// สมาชิกรายคน (จอ 2) — ใช้ซ้ำทั้งจอ [customerId] และแผงเลื่อนจากขวาของหน้าแรกบนแท็บเล็ต (embedded)
// ปุ่มหลัก "ให้แต้ม" ปุ่มรอง "ประทับตรา" (แสดงเมื่อร้านมีบัตรสะสมตรา) · คนที่เคยได้ 403 ตอนให้แต้ม = "ประทับตรา" เป็นปุ่มหลัก ไม่แสดง "ให้แต้ม" · ชื่อลูกค้าแสดงที่เดียว (ใต้รูป) แถบบนไม่ซ้ำ · "⋯" = เปิดแบบเว็บ
// ตัวเลข 3 ตัว: แต้ม (wallet.get/members.get) · ตราสะสม (stamps.progress) · เงินในบัตร (wallet.get) — ร้านไม่มีให้ซ่อน
// M5b: สิทธิ์ที่ใช้ได้ (rights.tsx · ดูอย่างเดียว) · ปุ่มรอง "แลกรางวัล" (redeem.tsx) · "⋯" › ขายบัตรของขวัญ (จอ giftcard)
// ปุ่ม → คำสั่ง: ให้แต้ม=points.quoteEarn+points.earnPurchase · ประทับ=stamps.add · ย้อนกลับ=stamps.void · แลก=rewards.list+rewards.redeem · แตะของที่รอรับ=ไปจอรอรับของ
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Glass, IconBtn, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { Avatar, GhostButton, MbTopBar, Row, Toast } from "@/src/components/member/parts";
import { SheetOut, type useSheetSlot } from "@/src/components/member/sheetLayer";
import { Text } from "@/src/components/ui/text";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, isDenied, isNotFound, isUnsure, mbErrorText, memberApi, pinClear, pinGet, pinMine, pinOpen, pinSettle, recheckText, clearEarnDenied, type MemberFull, type StampCard, type StampProg, type Wallet } from "./api";
import { RedeemSheet } from "./redeem";
import { RightSheet, RightsList, type Right } from "./rights";
import { PointsSheet, StampSheet, type Done } from "./sheets";
import { useMbT } from "./strings";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { fmtMoney, fmtNum, pushRecent, recentScope, useEarnAllowed, useUnits } from "./util";
import { type } from "@/src/theme/tokens";

type Data = { m: MemberFull; wallet: Wallet | null; cards: StampCard[]; prog: StampProg[]; progOk: boolean };
const clock = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;

/** สิ่งที่ค้างอยู่บนจอ: แผ่นเปิด (รวมคำขอที่วิ่งอยู่) · แถบที่ยังมีงาน (ย้อนกลับ/ตรวจอีกครั้ง) · แถบแจ้งผลธรรมดา */
export type Hold = "sheet" | "undo" | "toast" | null;

export function MemberDetail({ systemId, id, embedded = false, onBack, wide = false, slot, open, onChanged, onHold }: { systemId: string; id: string; embedded?: boolean; onBack?: () => void; wide?: boolean; /** แท็บเล็ต: ที่วาดแผ่นเหนือทั้งจอ (SheetLayer) · ไม่ส่ง = วาดในจอนี้ */ slot?: ReturnType<typeof useSheetSlot>; open?: "earn" | "stamp"; /** ทำรายการสำเร็จ/ย้อนแล้ว — ให้รายการข้างหลังแผงของแท็บเล็ตอัปเดตตาม */ onChanged?: () => void; /** มีของค้างบนจอ = ห้ามจัดโครงจอใหม่ (useHeldWide) */ onHold?: (h: Hold) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const router = useRouter();
  const { activeTenantId, user } = useAuth();
  const [shopId] = useState(activeTenantId); // จอ/แผงนี้เป็นของร้านเดียว (ด่าน SameShop · key ของหน้าแรก) — สลับร้านชั่วคราวห้ามล้างแผ่นและผลที่เปิดค้าง
  const openWeb = useOpenAsWeb(systemId);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<"earn" | "stamp" | "redeem" | null>(open ?? null);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean; eventId?: string; until?: number; unsure?: boolean; stuck?: boolean } | null>(null);
  const dataRef = useRef<Data | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [right, setRight] = useState<Right | null>(null);
  const [noRedeem, setNoRedeem] = useState(false);
  const units = useUnits(systemId);
  const hold: Hold = sheet || right ? "sheet" : toast?.eventId ? "undo" : toast ? "toast" : null;
  useEffect(() => {
    onHold?.(hold);
    return () => onHold?.(null);
  }, [hold, onHold]);
  const earn = useEarnAllowed(systemId);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** คืน true เมื่อโหลดสมาชิกสำเร็จและผลนั้นขึ้นจอจริง (need="prog": ต้องได้ความคืบหน้าตราด้วย) · ถูกการโหลดที่ใหม่กว่าแทน = false (จอยังเป็นเลขเก่า) */
  const load = useCallback(async (need?: "prog"): Promise<boolean> => {
    const my = ++seq.current;
    // สมาชิก (ต้องมี) + ส่วนเสริม (ล้มได้ ไม่ทำให้จอพัง: ซ่อนตัวเลขนั้นเฉย ๆ)
    const [m, w, p, k] = await Promise.allSettled([memberApi.get(systemId, id), memberApi.wallet(systemId, id), memberApi.stampProgress(systemId, id), memberApi.stampCards(systemId)]);
    const ok = m.status === "fulfilled" && (need !== "prog" || p.status === "fulfilled");
    if (my !== seq.current) return false;
    if (m.status === "rejected") {
      setError(m.reason);
      return false;
    }
    setError(null);
    dataRef.current = { m: m.value, wallet: w.status === "fulfilled" ? w.value : null, prog: p.status === "fulfilled" ? p.value : [], progOk: p.status === "fulfilled", cards: k.status === "fulfilled" ? k.value : [] };
    setData({ m: m.value, wallet: w.status === "fulfilled" ? w.value : null, prog: p.status === "fulfilled" ? p.value : [], progOk: p.status === "fulfilled", cards: k.status === "fulfilled" ? k.value : [] });
    void pushRecent(recentScope(user?.id, shopId, systemId), id);
    return ok;
  }, [systemId, id, shopId, user?.id]);

  useEffect(() => {
    setData(null);
    setError(null);
    setToast(null);
    void load();
  }, [load]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  // แผงของแท็บเล็ต: ปุ่มย้อนของ Android ปิดแผง ไม่ออกจากจอ (เฉพาะเมื่อจอนี้อยู่ข้างหน้า)
  const back = useRef(onBack);
  back.current = onBack;
  useFocusEffect(
    useCallback(() => {
      if (!embedded) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        back.current?.();
        return true;
      });
      return () => sub.remove();
    }, [embedded]),
  );

  // ขายบัตร/ออก PIN ที่จอบัตรของขวัญแล้วกลับมา = โหลดยอดเงินในบัตรและรายการสิทธิ์ใหม่ (จอนี้ไม่ถูกสร้างใหม่ จึงไม่โหลดเอง)
  const left = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (left.current) {
        left.current = false;
        void load();
      }
      return () => {
        left.current = true;
      };
    }, [load]),
  );

  const show = (d: Done) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ text: d.text, bad: d.bad, eventId: d.undo?.eventId, until: d.undo?.until });
    setNow(Date.now());
    // แถบ "ย้อนกลับ" อยู่ถึง undoUntil ของเซิร์ฟเวอร์ · อย่างอื่น 6 วินาที
    timer.current = setTimeout(() => setToast(null), d.undo ? Math.max(0, d.undo.until - Date.now()) : 6000);
    void load();
    onChanged?.();
  };
  // นับถอยหลังของ "ย้อนกลับ" (ทุกวินาที · เฉพาะตอนมีแถบ)
  useEffect(() => {
    if (!toast?.until) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [toast?.until]);
  const undo = async () => {
    const eventId = toast?.eventId;
    if (!eventId) return;
    if (timer.current) clearTimeout(timer.current);
    const scope = `void|${systemId}|${eventId}`; // ตรึงรหัสต่อเหตุการณ์ — กดซ้ำ/ตรวจอีกครั้งใช้รหัสเดิม
    if (toast?.stuck) {
      // ตรวจแล้วยังไม่รู้ผล: ปุ่มบนแถบ = ปิด (ปล่อยรหัส) หลังเห็นตราล่าสุดแล้ว
      pinClear(scope);
      setToast(null);
      void load();
      return;
    }
    const again = !!pinGet(scope);
    const p = pinGet<Record<string, never>>(scope) ?? pinOpen<Record<string, never>>(scope, {});
    try {
      await memberApi.stampVoid(systemId, eventId, p.key); // op stamps.void
      if (!pinMine(p)) return;
      pinClear(scope);
      setToast({ text: t("undone") });
      void load();
      onChanged?.();
    } catch (e) {
      if (!pinMine(p)) return;
      if (pinSettle(scope, e, again)) {
        const fresh = await load("prog"); // ตัวเลขช่วยตัดสินใช้ได้เมื่อโหลดล่าสุดสำเร็จหลังตรวจเท่านั้น
        const b = fresh ? dataRef.current?.prog.map((x) => x).sort((x, y) => y.stamps / (y.slots || 1) - x.stamps / (x.slots || 1))[0] : undefined;
        const facts = fresh ? (b ? t("factStampsNow", { n: b.stamps, slots: b.slots }) : "") : t("factStale");
        const lead = isUnsure(e) ? "" : `${recheckText(e)} · `;
        setToast(again ? { text: lead + t("undoStuck", { facts }), bad: true, eventId, until: toast?.until, unsure: true, stuck: true } : { text: t("unsure"), bad: true, eventId, until: toast?.until, unsure: true });
        return; // อยู่บนแถบจนกว่าจะรู้ผล (ปุ่ม "ตรวจอีกครั้ง" · ตรวจแล้วยังไม่รู้ = ปุ่ม "ปิด")
      }
      setToast({ text: e instanceof MemberApiError && e.status === 403 ? t("undoDenied") : mbErrorText(e), bad: true });
    }
    timer.current = setTimeout(() => setToast(null), 6000);
  };

  const topRight = <IconBtn testID="member.detail.menu" icon="more-horizontal" label={t("menu")} onPress={() => setMenu((v) => !v)} />;
  const bar = <MbTopBar testID="member.detail" title={data ? "" : t("title")} wide={wide} close={embedded} onBack={onBack} backLabel={t(embedded ? "closeIt" : "back")} right={topRight} />;

  if (error && !data) {
    return (
      <View style={styles.fill}>
        {bar}
        <View style={styles.pad}>
          <LoadError testID="member.detail.load-error" denied={isDenied(error) || isNotFound(error)} message={mbErrorText(error)} onRetry={() => void load()} />
        </View>
      </View>
    );
  }
  if (!data) {
    return (
      <View style={styles.fill}>
        {bar}
        <Loading testID="member.detail.loading" label={t("loading")} />
      </View>
    );
  }

  const { m, wallet, cards: shopCards, prog, progOk } = data;
  const points = wallet?.points ?? m.points;
  // ใบที่ประทับได้ = ใบที่คนนี้สะสมได้ (stamps.progress) ∩ เปิดอยู่ ∩ ให้พนักงานประทับ · ถ้า progress โหลดไม่ได้ ใช้ทุกใบที่เปิดอยู่
  const usable = shopCards.filter((x) => x.active && x.staffOk && (!progOk || prog.some((p) => p.cardId === x.id)));
  const best = prog
    .map((p) => ({ ...p, name: shopCards.find((x) => x.id === p.cardId)?.name ?? "" }))
    .filter((p) => p.slots > 0)
    .sort((a, b) => b.stamps / b.slots - a.stamps / a.slots)[0];
  const showStamps = shopCards.some((x) => x.active);
  const showMoney = !!wallet && wallet.giftCount > 0;
  const stats: { key: string; label: string; value: string }[] = [
    { key: "points", label: t("statPoints"), value: fmtNum(points) },
    ...(showStamps ? [{ key: "stamps", label: t("statStamps"), value: best ? `${Math.min(best.stamps, best.slots)}/${best.slots}` : `0/${(usable[0] ?? shopCards.find((x) => x.active)!).slots}` }] : []),
    ...(showMoney ? [{ key: "wallet", label: t("statWallet"), value: fmtMoney(wallet!.giftSatang) }] : []),
  ];
  // ปุ่มแลกแสดงเมื่อเซิร์ฟเวอร์บอกว่าคนนี้แลกให้ลูกค้าได้เท่านั้น (Q4: ต้องส่งมอบของได้) · เคยได้ 403 = ซ่อน
  const canRedeem = !!wallet?.can.redeem && !noRedeem;
  const who = { id: m.id, name: m.name, tier: m.tier, points };
  // key ต่อคน: แผ่นที่ส่งขึ้น SheetLayer ต้องไม่ถือยอดที่พิมพ์/รายการค้างของคนก่อน
  const sheets = (
    <Fragment key={`${systemId}:${id}`}>
      <PointsSheet open={sheet === "earn"} onClose={() => setSheet(null)} systemId={systemId} who={who} units={units} allowed={earn.allowed} onDenied={earn.deny} onDone={show} onRefresh={() => load()} />
      <RedeemSheet open={sheet === "redeem"} onClose={() => setSheet(null)} systemId={systemId} who={who} tierId={m.tier?.id ?? null} progress={prog} progOk={progOk} units={units} onDenied={() => setNoRedeem(true)} onDone={show} onRefresh={() => load("prog").then((ok) => (onChanged?.(), ok))} />
      <RightSheet systemId={systemId} right={right} onClose={() => setRight(null)} onNewPin={(card, masked) => (setRight(null), router.push({ pathname: "/member/giftcard", params: { sys: systemId, open: "pin", card, masked } }))} />
      <StampSheet open={sheet === "stamp"} onClose={() => setSheet(null)} systemId={systemId} who={who} cards={usable} progress={prog} units={units} onOpenWeb={() => (setSheet(null), openWeb.open())} onDone={show} onRefresh={() => load("prog")} />
    </Fragment>
  );

  return (
    <View style={styles.fill}>
      {bar}
      {menu ? (
        <View style={[styles.menuWrap, wide && styles.menuWide]}>
          <Glass pad={false} style={styles.menu}>
            {data?.wallet?.can.sellGiftCard ? <Row first testID="member.detail.gift" title={t("giftSellTo")} chevron={false} onPress={() => (setMenu(false), router.push({ pathname: "/member/giftcard", params: { sys: systemId, customerId: id, open: "sell" } }))} /> : null}
            <Row first={!data?.wallet?.can.sellGiftCard} testID={openWeb.testID} title={openWeb.label} chevron={false} left={null} onPress={() => (setMenu(false), openWeb.open())} />
          </Glass>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (clearEarnDenied(), setNoRedeem(false), setRefreshing(true), await load(), setRefreshing(false))} tintColor={c.textMuted} />}>
        <View testID="member.detail.head" style={styles.head}>
          <Avatar name={m.name} size={64} />
          <Text style={[styles.name, { color: c.text }]} numberOfLines={2}>
            {m.name}
          </Text>
          <Text style={[styles.sub, { color: c.textDim }]}>{[m.tier ? t("tierLine", { tier: m.tier.name }) : "", m.phoneMasked].filter(Boolean).join(" · ")}</Text>
        </View>
        <Glass testID="member.detail.stats" style={styles.stats}>
          {stats.map((s) => (
            <View key={s.key} testID={`member.detail.stat.${s.key}`} style={styles.stat}>
              <Text style={[styles.statN, s.value.length > 7 && styles.statLong, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {s.value}
              </Text>
              <Text style={[styles.statL, { color: c.textDim }]}>{s.label}</Text>
            </View>
          ))}
        </Glass>
        <RightsList wallet={wallet} onReward={(r) => router.push({ pathname: "/member/fulfil", params: { sys: systemId, code: r.qrCode || r.redemptionId } })} onRight={setRight} />
      </ScrollView>
      <View style={styles.foot}>
        {/* ให้แต้มไม่ได้ (เคยได้ 403) = ประทับตราเป็นปุ่มหลัก · ให้แต้มไม่แสดง */}
        {earn.allowed ? (
          <>
            {showStamps || canRedeem ? (
              <View style={styles.pair}>
                {showStamps ? <View style={styles.half}><GhostButton testID="member.detail.stamp" label={t("stamp")} icon="check-square" onPress={() => setSheet("stamp")} /></View> : null}
                {canRedeem ? <View style={styles.half}><GhostButton testID="member.detail.redeem" label={t("redeem")} icon="gift" onPress={() => setSheet("redeem")} /></View> : null}
              </View>
            ) : null}
            {/* sheet ให้แต้ม: points.quoteEarn → points.earnPurchase */}
            <PrimaryButton testID="member.detail.earn" label={t("earn")} onPress={() => setSheet("earn")} />
          </>
        ) : (
          <>
            {canRedeem && showStamps ? <GhostButton testID="member.detail.redeem" label={t("redeem")} icon="gift" onPress={() => setSheet("redeem")} /> : null}
            {showStamps ? <PrimaryButton testID="member.detail.stamp" label={t("stamp")} onPress={() => setSheet("stamp")} /> : canRedeem ? <PrimaryButton testID="member.detail.redeem" label={t("redeem")} onPress={() => setSheet("redeem")} /> : null}
          </>
        )}
      </View>
      {toast ? <Toast testID="member.detail.toast" text={toast.text} bad={toast.bad} action={toast.eventId ? (toast.unsure ? t("recheck") : toast.until ? `${t("undo")} ${clock(Math.max(0, toast.until - now))}` : t("undo")) : undefined} onAction={() => void undo()} onClose={() => setToast(null)} closeLabel={t("close")} bottom={wide ? 150 : 170} /> : null}
      {slot ? <SheetOut slot={slot}>{sheets}</SheetOut> : sheets}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingBottom: 24 },
  head: { alignItems: "center", gap: 6, paddingTop: 8, paddingBottom: 18 },
  name: { fontSize: 24, lineHeight: 32, fontWeight: "700", textAlign: "center" },
  sub: { fontSize: 16, lineHeight: 22, textAlign: "center" },
  stats: { flexDirection: "row", justifyContent: "space-around", gap: 8 },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statN: { fontSize: 28, lineHeight: 36, fontWeight: "700", alignSelf: "stretch", textAlign: "center" },
  statLong: { fontSize: 19 }, // เงินที่มีเศษสตางค์ (฿1,250.50) ต้องเห็นครบ
  statL: { fontSize: type.sub, lineHeight: 20 },
  pair: { flexDirection: "row", gap: 10 },
  half: { flex: 1 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 10 },
  menuWrap: { position: "absolute", top: 56, right: 16, width: 220, zIndex: 5 },
  menuWide: { top: 44 },
  menu: { overflow: "hidden" },
});
