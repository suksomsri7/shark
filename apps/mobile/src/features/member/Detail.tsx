// สมาชิกรายคน (จอ 2 · แท็บเล็ตจอ 13 ฝั่งขวา) — ใช้ซ้ำทั้งจอโทรศัพท์ [customerId] และช่องขวาของหน้าแรกบนแท็บเล็ต
// ปุ่มหลัก "ให้แต้ม" ปุ่มรอง "ประทับตรา" (แสดงเมื่อร้านมีบัตรสะสมตรา) · "⋯" = เปิดแบบเว็บ
// ตัวเลข 3 ตัว: แต้ม (wallet.get/members.get) · ตราสะสม (stamps.progress) · เงินในบัตร (wallet.get) — ร้านไม่มีให้ซ่อน
// ปุ่ม → คำสั่ง: ให้แต้ม=points.quoteEarn+points.credit · ประทับ=stamps.add · ย้อนกลับ=stamps.void · แตะสิทธิ์=ไปจอรอรับของ
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Glass, IconBtn, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { Avatar, GhostButton, Heading, List, MbTopBar, Row, Toast } from "@/src/components/member/parts";
import { Text } from "@/src/components/ui/text";
import { useAuth } from "@/src/lib/auth-context";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, intentKey, intentSettle, isDenied, isNotFound, isUnsure, mbErrorText, memberApi, type MemberFull, type StampCard, type StampProg, type Wallet } from "./api";
import { PointsSheet, StampSheet, type Done } from "./sheets";
import { useMbT } from "./strings";
import { fmtBaht, fmtNum, pushRecent, recentScope, useOpenWeb, useUnits, useWhen } from "./util";
import { type } from "@/src/theme/tokens";

type Data = { m: MemberFull; wallet: Wallet | null; cards: StampCard[]; prog: StampProg[]; progOk: boolean };
const clock = (ms: number): string => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;

export function MemberDetail({ systemId, id, embedded = false, onBack, wide = false, open }: { systemId: string; id: string; embedded?: boolean; onBack?: () => void; wide?: boolean; open?: "earn" | "stamp" }) {
  const { c } = useTheme();
  const t = useMbT();
  const router = useRouter();
  const when = useWhen();
  const { activeTenantId, user } = useAuth();
  const openWeb = useOpenWeb(systemId);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sheet, setSheet] = useState<"earn" | "stamp" | null>(open ?? null);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState<{ text: string; bad?: boolean; eventId?: string; until?: number; unsure?: boolean } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const units = useUnits(systemId);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const my = ++seq.current;
    // สมาชิก (ต้องมี) + ส่วนเสริม (ล้มได้ ไม่ทำให้จอพัง: ซ่อนตัวเลขนั้นเฉย ๆ)
    const [m, w, p, k] = await Promise.allSettled([memberApi.get(systemId, id), memberApi.wallet(systemId, id), memberApi.stampProgress(systemId, id), memberApi.stampCards(systemId)]);
    if (my !== seq.current) return;
    if (m.status === "rejected") {
      setError(m.reason);
      return;
    }
    setError(null);
    setData({ m: m.value, wallet: w.status === "fulfilled" ? w.value : null, prog: p.status === "fulfilled" ? p.value : [], progOk: p.status === "fulfilled", cards: k.status === "fulfilled" ? k.value : [] });
    void pushRecent(recentScope(user?.id, activeTenantId, systemId), id);
  }, [systemId, id, activeTenantId, user?.id]);

  useEffect(() => {
    setData(null);
    setError(null);
    setToast(null);
    void load();
  }, [load]);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const show = (d: Done) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ text: d.text, bad: d.bad, eventId: d.undo?.eventId, until: d.undo?.until });
    setNow(Date.now());
    // แถบ "ย้อนกลับ" อยู่ถึง undoUntil ของเซิร์ฟเวอร์ · อย่างอื่น 6 วินาที
    timer.current = setTimeout(() => setToast(null), d.undo ? Math.max(0, d.undo.until - Date.now()) : 6000);
    void load();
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
    const scope = `void|${systemId}|${eventId}`; // รหัสเดียวต่อเหตุการณ์ — กดซ้ำ/ตรวจอีกครั้งใช้รหัสเดิม
    try {
      await memberApi.stampVoid(systemId, eventId, intentKey(scope)); // op stamps.void
      intentSettle(scope);
      setToast({ text: t("undone") });
      void load();
    } catch (e) {
      intentSettle(scope, e);
      if (isUnsure(e)) {
        setToast({ text: t("unsure"), bad: true, eventId, until: toast?.until, unsure: true });
        void load();
        return; // อยู่บนแถบจนกว่าจะรู้ผล (ปุ่ม "ตรวจอีกครั้ง")
      }
      setToast({ text: e instanceof MemberApiError && e.status === 403 ? t("undoDenied") : mbErrorText(e), bad: true });
    }
    timer.current = setTimeout(() => setToast(null), 6000);
  };

  const topRight = <IconBtn testID="member.detail.menu" icon="more-horizontal" label={t("menu")} onPress={() => setMenu((v) => !v)} />;
  const bar = <MbTopBar testID="member.detail" title={data?.m.name ?? t("title")} wide={wide || embedded} onBack={embedded ? undefined : onBack} backLabel={t("back")} right={topRight} />;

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
    ...(showMoney ? [{ key: "wallet", label: t("statWallet"), value: fmtBaht(wallet!.giftSatang) }] : []),
  ];
  const rewards = wallet?.rewards ?? [];
  const who = { id: m.id, name: m.name, tier: m.tier, points };

  return (
    <View style={styles.fill}>
      {bar}
      {menu ? (
        <View style={styles.menuWrap}>
          <Glass pad={false} style={styles.menu}>
            <Row first testID="member.detail.open-web" title={t("openWeb")} chevron={false} left={null} onPress={() => (setMenu(false), openWeb(`/members/${m.id}`))} />
          </Glass>
        </View>
      ) : null}
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} tintColor={c.textMuted} />}>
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
              <Text style={[styles.statN, { color: c.text }]} numberOfLines={1} adjustsFontSizeToFit>
                {s.value}
              </Text>
              <Text style={[styles.statL, { color: c.textDim }]}>{s.label}</Text>
            </View>
          ))}
        </Glass>
        <Heading>{t("rights")}</Heading>
        {rewards.length === 0 ? (
          <Text testID="member.detail.rights-empty" style={[styles.sub, { color: c.textDim, paddingHorizontal: 4 }]}>
            {t("noRights")}
          </Text>
        ) : (
          <List>
            {rewards.map((r, i) => (
              <Row
                key={r.redemptionId}
                first={i === 0}
                testID={`member.detail.right.${r.redemptionId}`}
                title={r.rewardName}
                sub={r.expiresAt ? t("rightExpire", { d: when(r.expiresAt) }) : t("rightReward")}
                onPress={() => router.push({ pathname: "/member/fulfil", params: { sys: systemId, code: r.qrCode || r.redemptionId } })}
              />
            ))}
          </List>
        )}
      </ScrollView>
      <View style={styles.foot}>
        {shopCards.some((x) => x.active) ? <GhostButton testID="member.detail.stamp" label={t("stamp")} icon="check-square" onPress={() => setSheet("stamp")} /> : null}
        {/* sheet ให้แต้ม: points.quoteEarn → points.credit */}
        <PrimaryButton testID="member.detail.earn" label={t("earn")} onPress={() => setSheet("earn")} />
      </View>
      {toast ? <Toast testID="member.detail.toast" text={toast.text} bad={toast.bad} action={toast.eventId ? (toast.unsure ? t("recheck") : toast.until ? `${t("undo")} ${clock(Math.max(0, toast.until - now))}` : t("undo")) : undefined} onAction={() => void undo()} onClose={() => setToast(null)} closeLabel={t("close")} bottom={wide || embedded ? 150 : 170} wide={embedded} /> : null}
      <PointsSheet open={sheet === "earn"} onClose={() => setSheet(null)} systemId={systemId} who={who} units={units} onDone={show} onRefresh={() => void load()} />
      <StampSheet open={sheet === "stamp"} onClose={() => setSheet(null)} systemId={systemId} who={who} cards={usable} progress={prog} units={units} onOpenWeb={() => (setSheet(null), openWeb("/stamps"))} onDone={show} onRefresh={() => void load()} />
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
  statL: { fontSize: type.sub, lineHeight: 20 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 10 },
  menuWrap: { position: "absolute", top: 56, right: 16, width: 220, zIndex: 5 },
  menu: { overflow: "hidden" },
});
