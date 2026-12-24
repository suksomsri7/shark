// รอรับของรางวัล (จอ 6) — ช่องพิมพ์/สแกนรหัสรับของ · รายการรอรับ · แตะเลือก → "ส่งมอบแล้ว" · "ยกเลิกการแลก" อยู่ในรายการที่เลือก
// ปุ่ม → คำสั่ง: โหลด=rewards.redemptions.list · ค้นรหัส=rewards.redemptions.lookup · ส่งมอบ=rewards.fulfil · ยกเลิก=rewards.cancel
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { Empty, Field, GhostButton, List, MbTopBar, Msg, Row, Toast } from "@/src/components/member/parts";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { isDenied, mbErrorText, memberApi, newKey, type Redemption } from "@/src/features/member/api";
import { useMbT } from "@/src/features/member/strings";
import { useMemberSystem, useWhen } from "@/src/features/member/util";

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
  const keys = useRef<{ fulfil?: { id: string; key: string }; cancel?: { id: string; key: string } }>({});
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
    setToast(text2);
    setTimeout(() => setToast(null), 6000);
  };
  const fulfil = async () => {
    if (!picked || !systemId || busy) return;
    if (keys.current.fulfil?.id !== picked.id) keys.current.fulfil = { id: picked.id, key: newKey() };
    setBusy(true);
    setMsg(null);
    try {
      await memberApi.fulfil(systemId, picked.id, keys.current.fulfil.key); // op rewards.fulfil
      keys.current.fulfil = undefined;
      done(picked, t("delivered", { name: picked.rewardName, who: picked.memberName }));
    } catch (e) {
      setMsg({ text: mbErrorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  };
  const cancel = async () => {
    if (!picked || !systemId || busy) return;
    if (keys.current.cancel?.id !== picked.id) keys.current.cancel = { id: picked.id, key: newKey() };
    setBusy(true);
    setMsg(null);
    try {
      await memberApi.cancel(systemId, picked.id, t("cancelReason"), keys.current.cancel.key); // op rewards.cancel
      keys.current.cancel = undefined;
      done(picked, t("cancelled"));
    } catch (e) {
      setMsg({ text: mbErrorText(e), bad: true });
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
          {!systemId && !s.error ? <Empty testID="member.fulfil.no-system" title={t("noSystem")} sub={t("noSystemSub")} /> : <LoadError testID="member.fulfil.load-error" denied={isDenied(error)} message={isDenied(error) ? t("denied") : mbErrorText(error ?? s.error)} onRetry={() => (error ? void load() : s.reload())} />}
        </View>
      ) : (
        <View style={[styles.fill, wide && styles.col]}>
          <View style={styles.pad}>
            <Field testID="member.fulfil.code" value={text} onChangeText={setText} placeholder={t("codePlaceholder")} />
            {text.trim() ? <View style={styles.find}><GhostButton testID="member.fulfil.find" label={t("codeFind")} icon="search" onPress={() => void find(text)} /></View> : null}
          </View>
          <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} tintColor={c.textMuted} />}>
            <Msg testID="member.fulfil.msg" text={msg?.text ?? null} tone={msg?.bad ? "bad" : "info"} />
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
  detail: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 },
  ask: { gap: 8 },
  askT: { fontSize: 17, lineHeight: 23, fontWeight: "700" },
  askS: { fontSize: 15, lineHeight: 21 },
  askBtns: { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  hint: { fontSize: 15, lineHeight: 21, paddingHorizontal: 4 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
});
