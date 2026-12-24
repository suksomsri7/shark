// รอรับของรางวัล (จอ 6) — ช่องพิมพ์/สแกนรหัสรับของ · รายการรอรับ · แตะเลือก → "ส่งมอบแล้ว" · "ยกเลิกการแลก" อยู่ในรายการที่เลือก
// ปุ่ม → คำสั่ง: โหลด=rewards.redemptions.list · ค้นรหัส=rewards.redemptions.lookup · ส่งมอบ=rewards.fulfil · ยกเลิก=rewards.cancel
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { Empty, Field, GhostButton, List, MbTopBar, Msg, Row, Toast, UnitChips, UnsureBox } from "@/src/components/member/parts";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, intentKey, intentPending, intentSettle, isDenied, isNotFound, isUnsure, mbErrorText, memberApi, missingField, type Redemption } from "@/src/features/member/api";
import { useMbT } from "@/src/features/member/strings";
import { fmtNum, useMemberSystem, useUnits, useWhen } from "@/src/features/member/util";
import { type } from "@/src/theme/tokens";

const SOON_MS = 3 * 86_400_000;

export default function FulfilScreen() {
  const { sys, code } = useLocalSearchParams<{ sys?: string; code?: string }>();
  const { c } = useTheme();
  const t = useMbT();
  const when = useWhen();
  const router = useRouter();
  const wide = useWideScreen();
  const s = useMemberSystem(sys ? String(sys) : undefined);
  const systemId = s.systemId;
  const [rows, setRows] = useState<Redemption[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false); // กล่องยืนยันยกเลิกการแลก
  const [toast, setToast] = useState<string | null>(null);
  const units = useUnits(systemId);
  const [needUnit, setNeedUnit] = useState(false); // เซิร์ฟเวอร์ 422 "ต้องเลือกสาขา" ⇒ บังคับแสดงตัวเลือก
  const [unsure, setUnsure] = useState<"fulfil" | "cancel" | null>(null);
  const preset = useRef(code ? String(code) : "");

  const load = useCallback(async () => {
    if (!systemId) return;
    try {
      setRows(await memberApi.pending(systemId));
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [systemId]);
  useEffect(() => {
    void load();
  }, [load]);

  // มาจากแถว "สิทธิ์ที่ใช้ได้" ของสมาชิก: เลือกรายการนั้นให้เลย
  useEffect(() => {
    if (!rows || !preset.current) return;
    const p = preset.current;
    preset.current = "";
    const hit = rows.find((r) => r.id === p || r.code === p || r.qrCode === p);
    if (hit) setSel(hit.id);
    else void find(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const find = async (raw: string) => {
    const v = raw.trim();
    if (!v || !systemId) return;
    setMsg(null);
    try {
      const r = await memberApi.lookup(systemId, v); // op rewards.redemptions.lookup
      if (!r) return setMsg({ text: t("codeNotFound"), bad: true });
      if (r.status === "FULFILLED") return setMsg({ text: t("codeDone"), bad: false });
      if (r.status === "CANCELLED") return setMsg({ text: t("codeCancelled"), bad: false });
      setRows((cur) => (cur?.some((x) => x.id === r.row.id) ? cur : [r.row, ...(cur ?? [])]));
      setSel(r.row.id);
      setText("");
      setAsking(false);
    } catch (e) {
      setMsg({ text: mbErrorText(e), bad: true });
    }
  };

  const relOrDate = (iso: string) => {
    const w = when(iso);
    return /\d/.test(w) ? t("redeemedOn", { who: rows?.find((x) => x.createdAt === iso)?.memberName ?? "", when: w }) : t("redeemedAt", { who: rows?.find((x) => x.createdAt === iso)?.memberName ?? "", when: w });
  };
  const picked = rows?.find((r) => r.id === sel) ?? null;
  const badge = (r: Redemption): string => {
    const left = r.expiresAt ? new Date(r.expiresAt).getTime() - Date.now() : null;
    return left !== null && left < 0 ? t("statusExpired") : left !== null && left < SOON_MS ? t("statusSoon") : t("statusWait");
  };
  const done = (x: Redemption, text2: string) => {
    setRows((cur) => (cur ?? []).filter((r) => r.id !== x.id));
    setSel(null);
    setAsking(false);
    setUnsure(null);
    setToast(text2);
    setTimeout(() => setToast(null), 6000);
  };
  const unit = units.unitId;
  const fKey = (x: Redemption) => `fulfil|${systemId}|${x.id}|${unit ?? "-"}`;
  const cKey = (x: Redemption) => `cancel|${systemId}|${x.id}|${t("cancelReason")}`;
  // เปิดจอ/เลือกรายการที่ยังไม่รู้ผลจากครั้งก่อน = บอกทันที (รหัสเดิมยังอยู่)
  useEffect(() => {
    setUnsure(picked ? (intentPending(fKey(picked)) ? "fulfil" : intentPending(cKey(picked)) ? "cancel" : null) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, unit]);
  const fulfil = async () => {
    if (!picked || !systemId || busy) return;
    const scope = fKey(picked);
    setBusy(true);
    setMsg(null);
    try {
      const r = await memberApi.fulfil(systemId, picked.id, unit, intentKey(scope)); // op rewards.fulfil
      intentSettle(scope);
      if (r.already) done(picked, t("alreadyDelivered", { who: r.by ? t("byWho", { name: r.by }) : "", when: r.at ? (/\d/.test(when(r.at)) ? t("onDay", { d: when(r.at) }) : t("atDay", { d: when(r.at) })) : "" }));
      else done(picked, t("delivered", { name: picked.rewardName, who: picked.memberName }));
    } catch (e) {
      intentSettle(scope, e);
      if (isUnsure(e)) {
        setUnsure("fulfil");
        void load();
      } else if (e instanceof MemberApiError && e.hint === "redemption_cancelled") {
        // ถูกยกเลิกไปแล้ว: ห้ามให้ของ · บอกชัดและรีเฟรชรายการ
        setMsg({ text: t("deliverCancelled"), bad: true });
        setSel(null);
        setAsking(false);
        void load();
      } else {
        if (missingField(e, "unitId")) {
          setNeedUnit(true);
          units.reload();
        }
        setMsg({ text: mbErrorText(e), bad: true });
      }
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!picked || !systemId || busy) return;
    const scope = cKey(picked);
    setBusy(true);
    setMsg(null);
    try {
      const r = await memberApi.cancel(systemId, picked.id, t("cancelReason"), intentKey(scope)); // op rewards.cancel
      intentSettle(scope);
      const back = r.refundedPoints > 0 || r.refundedStamps > 0 ? [r.refundedPoints > 0 ? t("refundPoints", { n: fmtNum(r.refundedPoints) }) : "", r.refundedStamps > 0 ? t("refundStamps", { n: fmtNum(r.refundedStamps) }) : ""].filter(Boolean).join(" ") : "";
      done(picked, r.already ? (back ? t("cancelledBefore", { back }) : t("cancelledBeforeNone")) : back ? t("cancelledBack", { back }) : t("cancelledNone"));
    } catch (e) {
      intentSettle(scope, e);
      if (isUnsure(e)) {
        setUnsure("cancel");
        void load();
      } else setMsg({ text: mbErrorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/member"));
  return (
    <AiryScreen testID="member.fulfil" topBar={wide ? <SecTopBar zone="systems" activePath={systemId ? `/app/sys/${systemId}` : null} showPlus={false} /> : undefined}>
      <MbTopBar testID="member.fulfil" title={t("fulfilTitle")} wide={wide} onBack={back} backLabel={t("back")} />
      {s.loading || (!rows && !error && systemId) ? (
        <Loading testID="member.fulfil.loading" label={t("loading")} />
      ) : !systemId || error ? (
        <View style={styles.pad}>
          {!systemId && !s.error ? <Empty testID="member.fulfil.no-system" title={t("noSystem")} sub={t("noSystemSub")} /> : <LoadError testID="member.fulfil.load-error" denied={isDenied(error) || isNotFound(error)} message={mbErrorText(error ?? s.error)} onRetry={() => (error ? void load() : s.reload())} />}
        </View>
      ) : (
        <View style={[styles.fill, wide && styles.col]}>
          <View style={styles.pad}>
            <Field testID="member.fulfil.code" value={text} onChangeText={setText} placeholder={t("codePlaceholder")} />
            {text.trim() ? <View style={styles.find}><GhostButton testID="member.fulfil.find" label={t("codeFind")} icon="search" onPress={() => void find(text)} /></View> : null}
          </View>
          <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} tintColor={c.textMuted} />}>
            {units.show || needUnit ? <View style={styles.unitGap}><UnitChips testID="member.fulfil.unit" label={t("unitLabel")} items={units.items} value={units.unitId} onPick={units.setUnit} /></View> : null}
            <Msg testID="member.fulfil.msg" text={msg?.text ?? null} tone={msg?.bad ? "bad" : "info"} />
            {unsure ? <UnsureBox testID="member.fulfil.unsure" text={t("unsure")} label={t("recheck")} busyLabel={t("rechecking")} busy={busy} onRecheck={() => void (unsure === "cancel" ? cancel() : fulfil())} /> : null}
            {rows && rows.length === 0 ? (
              <Empty testID="member.fulfil.empty" title={t("fulfilEmpty")} sub={t("fulfilEmptySub")} />
            ) : (
              <View style={styles.list}>
                <List>
                  {(rows ?? []).map((r, i) => (
                    <View key={r.id}>
                      <Row first={i === 0} testID={`member.fulfil.item.${r.id}`} title={r.rewardName} sub={relOrDate(r.createdAt)} badge={badge(r)} selected={sel === r.id} onPress={() => (setSel(sel === r.id ? null : r.id), setAsking(false), setMsg(null))} />
                      {sel === r.id ? (
                        <View testID="member.fulfil.detail" style={styles.detail}>
                          {asking ? (
                            <View testID="member.fulfil.cancel-box" style={styles.ask}>
                              <Text style={[styles.askT, { color: c.text }]}>{t("cancelAsk")}</Text>
                              <Text style={[styles.askS, { color: c.textDim }]}>{t("cancelWarn")}</Text>
                              <View style={styles.askBtns}>
                                <GhostButton testID="member.fulfil.cancel-keep" label={t("cancelKeep")} onPress={() => setAsking(false)} />
                                {/* op: rewards.cancel */}
                                <GhostButton testID="member.fulfil.cancel-confirm" danger label={busy ? t("cancelling") : t("cancelConfirm")} disabled={busy} onPress={() => void cancel()} />
                              </View>
                            </View>
                          ) : (
                            <GhostButton testID="member.fulfil.cancel" danger label={t("cancelRedeem")} icon="rotate-ccw" onPress={() => setAsking(true)} />
                          )}
                        </View>
                      ) : null}
                    </View>
                  ))}
                </List>
                {!picked ? (
                  <Text style={[styles.hint, { color: c.textDim }]}>
                    <Icon name="info" size={14} color={c.textDim} /> {t("selectHint")}
                  </Text>
                ) : null}
              </View>
            )}
          </ScrollView>
          <View style={styles.foot}>
            {/* op: rewards.fulfil */}
            <PrimaryButton testID="member.fulfil.deliver" label={busy && !asking ? t("delivering") : t("deliver")} disabled={!picked || busy || asking} onPress={() => void fulfil()} />
          </View>
          {toast ? <Toast testID="member.fulfil.toast" text={toast} onClose={() => setToast(null)} closeLabel={t("close")} bottom={110} wide={wide} /> : null}
        </View>
      )}
    </AiryScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  col: { width: "100%", maxWidth: 640, alignSelf: "center" },
  pad: { paddingHorizontal: 20, gap: 8 },
  find: { alignItems: "flex-start" },
  page: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 12 },
  list: { gap: 10 },
  unitGap: { paddingBottom: 14 },
  detail: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 },
  ask: { gap: 8 },
  askT: { fontSize: 17, lineHeight: 23, fontWeight: "700" },
  askS: { fontSize: type.body, lineHeight: 22 },
  askBtns: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  hint: { fontSize: type.sub, lineHeight: 20, paddingHorizontal: 4 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
});
