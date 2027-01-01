// รอรับของรางวัล (จอ 6) — ช่องพิมพ์/สแกนรหัสรับของ · รายการรอรับ · แตะเลือก → "ส่งมอบแล้ว" · "ยกเลิกการแลก" อยู่ในรายการที่เลือก
// ปุ่ม → คำสั่ง: โหลด=rewards.redemptions.list · ค้นรหัส=rewards.redemptions.lookup · ส่งมอบ=rewards.fulfil · ยกเลิก=rewards.cancel
import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, Icon, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { Empty, Field, GhostButton, List, MbTopBar, Msg, Row, TapGuard, Toast, UnitBlock, UnsureBox, useUnitNudge } from "@/src/components/member/parts";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, isDenied, isNotFound, isUnsure, mbErrorText, memberApi, missingField, pinClear, pinFind, pinGet, pinMine, pinOpen, pinOwnerId, pinSettle, recheckText, type Pinned, type Redemption } from "@/src/features/member/api";
import { SameShop, useKeepShop } from "@/src/features/member/shop";
import { useMbT } from "@/src/features/member/strings";
import { fmtNum, useMemberSystem, useUnits, useWhen } from "@/src/features/member/util";
import { type } from "@/src/theme/tokens";

const SOON_MS = 3 * 86_400_000;

type Unsure = { kind: "fulfil" | "cancel"; row: Redemption; stuck: boolean };
/** ป้ายของรายการที่ตรึง — ถ้าส่งมอบเข้าไปแล้ว รายการจะไม่อยู่ในคิวรอรับ แต่กล่อง "ยังไม่แน่ใจ" ต้องยังบอกได้ว่าเป็นของอะไร */
const metaOf = (x: Redemption) => ({ reward: x.rewardName, member: x.memberName, at: x.createdAt });
const rowOf = (id: string, p: Pinned<unknown>): Redemption => ({ id, code: "", qrCode: null, rewardName: String(p.meta?.reward ?? ""), memberName: String(p.meta?.member ?? ""), status: "PENDING", createdAt: String(p.meta?.at ?? ""), expiresAt: null });

export default function FulfilScreen() {
  return (
    <SameShop>
      <FulfilBody />
    </SameShop>
  );
}

function FulfilBody() {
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
  const keep = useKeepShop();
  useEffect(() => {
    keep(busy); // กำลังส่งมอบ/ยกเลิก: สลับร้านห้ามถอดจอนี้จนกว่าคำตอบจะมา
    return () => keep(false);
  }, [busy, keep]);
  const [asking, setAsking] = useState(false); // กล่องยืนยันยกเลิกการแลก (อยู่ท้ายจอ เห็นทั้งกล่องและปุ่มเสมอ)
  const [toast, setToast] = useState<string | null>(null);
  const units = useUnits(systemId);
  const un = useUnitNudge();
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // รายการที่ยังไม่รู้ผลอ่านจากที่ตรึงโดยตรง (แยกตามผู้ใช้+ร้าน) จอไม่เก็บสำเนาเอง ⇒ เปลี่ยนคนแล้วไม่ค้างของคนเก่า คนเดิมกลับมาก็ยังเห็น
  const owner = pinOwnerId();
  const [flight, setFlight] = useState<string | null>(null); // รหัสของการกดครั้งแรกที่ยังรอคำตอบ (ยังไม่ใช่ "ไม่แน่ใจ")
  const [stuckKey, setStuckKey] = useState<string | null>(null); // ตรวจอีกครั้งแล้วยังไม่รู้ผล
  const [, bump] = useState(0);
  const seq = useRef(0);
  const [rowsOk, setRowsOk] = useState(false); // รายการบนจอโหลดสำเร็จหลังกดตรวจครั้งล่าสุดแล้ว
  const preset = useRef(code ? String(code) : "");

  // ผลของการโหลดที่ถูกแทนด้วยครั้งใหม่กว่า (หรือเริ่มก่อนกดตรวจ) ถูกทิ้ง
  const load = useCallback(async () => {
    if (!systemId) return;
    const my = ++seq.current;
    try {
      const list = await memberApi.pending(systemId);
      if (my !== seq.current) return;
      setRows(list);
      setError(null);
      setRowsOk(true);
    } catch (e) {
      if (my === seq.current) setError(e);
    }
  }, [systemId]);
  // เปิดจอ · เปลี่ยนผู้ใช้/ร้าน = เริ่มใหม่หมด (ไม่เหลือรายการ/ข้อความของคนก่อน)
  useEffect(() => {
    setRows(null);
    setError(null);
    setRowsOk(false);
    setSel(null);
    setAsking(false);
    setMsg(null);
    setToast(null);
    void load();
  }, [load, owner]);

  const fScope = (x: Redemption) => `fulfil|${systemId}|${x.id}`;
  const cScope = (x: Redemption) => `cancel|${systemId}|${x.id}`;
  const unsure = ((): Unsure | null => {
    if (!systemId) return null;
    for (const kind of ["fulfil", "cancel"] as const) {
      const f = pinFind(`${kind}|${systemId}|`);
      if (f && f.p.key !== flight) return { kind, row: rows?.find((r) => r.id === f.rest) ?? rowOf(f.rest, f.p), stuck: f.p.key === stuckKey };
    }
    return null;
  })();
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
  const done = (x: Redemption, text2: string, stay = false) => {
    setRows((cur) => (cur ?? []).filter((r) => r.id !== x.id));
    setSel(null);
    setAsking(false);
    setToast(text2);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    // "ส่งมอบไปแล้วโดย …" (มีคนทำก่อน) ค้างจนผู้ใช้ปิดเองหรือเลือกรายการอื่น · ข้อความอื่นหายเองใน 6 วินาที
    toastTimer.current = stay ? null : setTimeout(() => setToast(null), 6000);
    void load();
  };
  /** รายการค้างหายไปแล้ว (รู้ผลจากที่อื่น/เปลี่ยนคน) — ห้ามออกรหัสใหม่แทน แค่โหลดรายการล่าสุด */
  const lost = () => {
    setSel(null);
    bump((n) => n + 1);
    void load();
  };
  const begin = (p: Pinned<unknown>, recheck: boolean) => {
    if (recheck) (seq.current++, setRowsOk(false)); // การโหลดที่เริ่มก่อนกดตรวจไม่นับเป็นรายการล่าสุด
    else setFlight(p.key);
  };
  /** ยังไม่รู้ผล: กล่องขึ้นเองจากที่ตรึง · โหลดรายการจริงให้พนักงานเทียบ */
  const still = (p: Pinned<unknown>, e: unknown, recheck: boolean) => {
    setAsking(false);
    setStuckKey(recheck ? p.key : null);
    if (!isUnsure(e)) setMsg({ text: recheckText(e), bad: true });
    setRowsOk(false);
    void load();
  };
  const fulfil = async () => {
    const x = unsure?.kind === "fulfil" ? unsure.row : picked;
    if (!x || !systemId || busy || (!unsure && units.blocked)) return;
    const scope = fScope(x);
    const recheck = !!unsure;
    if (recheck && !pinGet(scope)) return lost();
    const p = pinGet<{ unitId: string | null }>(scope) ?? pinOpen(scope, { unitId: units.unitId }, metaOf(x));
    begin(p, recheck);
    setBusy(true);
    setMsg(null);
    try {
      const r = await memberApi.fulfil(systemId, x.id, p.body.unitId, p.key); // op rewards.fulfil
      if (!pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      if (r.already) done(x, t("alreadyDelivered", { who: r.by ? t("byWho", { name: r.by }) : r.byOther ? t("byOtherStaff") : "", when: r.at ? (/\d/.test(when(r.at)) ? t("onDay", { d: when(r.at) }) : t("atDay", { d: when(r.at) })) : "" }), true);
      else done(x, t("delivered", { name: x.rewardName, who: x.memberName }));
    } catch (e) {
      if (!pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        still(p, e, recheck);
      } else if (e instanceof MemberApiError && e.hint === "redemption_cancelled") {
        // ถูกยกเลิกไปแล้ว: ห้ามให้ของ · บอกชัดและรีเฟรชรายการ
        setMsg({ text: t("deliverCancelled"), bad: true });
        setSel(null);
        setAsking(false);
        void load();
      } else {
        if (missingField(e, "unitId")) units.reload();
        setMsg({ text: mbErrorText(e), bad: true });
      }
    } finally {
      setFlight(null);
      setBusy(false);
    }
  };
  const cancel = async () => {
    const x = unsure?.kind === "cancel" ? unsure.row : picked;
    if (!x || !systemId || busy) return;
    const scope = cScope(x);
    const recheck = !!unsure;
    if (recheck && !pinGet(scope)) return lost();
    const p = pinGet<{ reason: string }>(scope) ?? pinOpen(scope, { reason: t("cancelReason") }, metaOf(x));
    begin(p, recheck);
    setBusy(true);
    setMsg(null);
    try {
      const r = await memberApi.cancel(systemId, x.id, p.body.reason, p.key); // op rewards.cancel
      if (!pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      const back = r.refundedPoints > 0 || r.refundedStamps > 0 ? [r.refundedPoints > 0 ? t("refundPoints", { n: fmtNum(r.refundedPoints) }) : "", r.refundedStamps > 0 ? t("refundStamps", { n: fmtNum(r.refundedStamps) }) : ""].filter(Boolean).join(" ") : "";
      done(x, r.already ? (back ? t("cancelledBefore", { back }) : t("cancelledBeforeNone")) : back ? t("cancelledBack", { back }) : t("cancelledNone"));
    } catch (e) {
      if (!pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        still(p, e, recheck);
      } else {
        setMsg({ text: mbErrorText(e), bad: true });
      }
    } finally {
      setFlight(null);
      setBusy(false);
    }
  };
  const settled = (x: Redemption) => {
    pinClear(fScope(x));
    pinClear(cScope(x));
    setStuckKey(null);
    bump((n) => n + 1);
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace("/member"));
  const label = unsure ? (busy ? t("rechecking") : t("recheck")) : !picked ? t("pickItem") : units.needPick ? t("chooseUnit") : busy && !asking ? t("delivering") : t("deliver");
  return (
    <AiryScreen testID="member.fulfil" topBar={wide ? <SecTopBar zone="systems" activePath={systemId ? `/app/sys/${systemId}` : null} showPlus={false} /> : undefined}>
      <MbTopBar testID="member.fulfil" title={t("fulfilTitle")} wide={wide} onBack={back} backLabel={t("back")} />
      {s.loading || (!rows && !error && systemId) ? (
        <Loading testID="member.fulfil.loading" label={t("loading")} />
      ) : !systemId || (error && !rows) ? (
        <View style={styles.pad}>
          {!systemId && !s.error ? <Empty testID="member.fulfil.no-system" title={t("noSystem")} sub={t("noSystemSub")} /> : <LoadError testID="member.fulfil.load-error" denied={isDenied(error) || isNotFound(error)} message={mbErrorText(error ?? s.error)} onRetry={() => (error ? void load() : s.reload())} />}
        </View>
      ) : (
        <View style={[styles.fill, wide && styles.col]}>
          <View style={styles.pad}>
            <Field testID="member.fulfil.code" value={text} onChangeText={setText} placeholder={t("codePlaceholder")} />
            {text.trim() ? <View style={styles.find}><GhostButton testID="member.fulfil.find" label={t("codeFind")} icon="search" onPress={() => void find(text)} /></View> : null}
            <UnitBlock testID="member.fulfil.unit" units={units} label={t("unitLabel")} failText={t("unitsFail")} retryLabel={t("retry")} hot={un.hot} hotLabel={t("pickUnitFulfil")} />
          </View>
          <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load(), setRefreshing(false))} tintColor={c.textMuted} />}>
            <Msg testID="member.fulfil.msg" text={msg?.text ?? (error && !unsure ? t("pendingFail") : null)} tone={msg ? (msg.bad ? "bad" : "info") : "bad"} />
            {unsure ? (
              <UnsureBox
                testID="member.fulfil.unsure"
                text={t("unsure")}
                stuckText={t("stuckHint")}
                stuck={unsure.stuck}
                retryDisabled={!rowsOk}
                fact={!rowsOk ? t("factStale") : `${unsure.row.rewardName} · ${rows?.some((r) => r.id === unsure.row.id) ? t("factWait") : t("factGone")}`}
                doneLabel={t("doneClose")}
                retryLabel={t("retryNew")}
                busy={busy}
                onDone={() => (settled(unsure.row), setRows((cur) => (cur ?? []).filter((r) => r.id !== unsure.row.id)), setSel(null), setAsking(false), void load())}
                onRetry={() => settled(unsure.row)}
              />
            ) : null}
            {rows && rows.length === 0 ? (
              <Empty testID="member.fulfil.empty" title={t("fulfilEmpty")} sub={t("fulfilEmptySub")} />
            ) : (
              <View style={styles.list}>
                <List>
                  {(rows ?? []).map((r, i) => (
                    <View key={r.id}>
                      <Row first={i === 0} testID={`member.fulfil.item.${r.id}`} title={r.rewardName} sub={relOrDate(r.createdAt)} badge={badge(r)} selected={unsure ? unsure.row.id === r.id : sel === r.id} onPress={() => (unsure ? undefined : (setSel(sel === r.id ? null : r.id), setAsking(false), setMsg(null), setToast(null)))} />
                      {sel === r.id && !unsure && !asking ? (
                        <View testID="member.fulfil.detail" style={styles.detail}>
                          <GhostButton testID="member.fulfil.cancel" danger label={t("cancelRedeem")} icon="rotate-ccw" onPress={() => setAsking(true)} />
                        </View>
                      ) : null}
                    </View>
                  ))}
                </List>
                {!picked && !unsure ? (
                  <Text style={[styles.hint, { color: c.textDim }]}>
                    <Icon name="info" size={14} color={c.textDim} /> {t("selectHint")}
                  </Text>
                ) : null}
              </View>
            )}
          </ScrollView>
          <View style={styles.foot}>
            {asking && picked && !unsure ? (
              <View testID="member.fulfil.cancel-box" style={styles.ask}>
                <Text style={[styles.askT, { color: c.text }]}>{t("cancelAsk")}</Text>
                <Text style={[styles.askS, { color: c.textDim }]}>
                  {picked.rewardName} · {picked.memberName}
                </Text>
                <Text style={[styles.askS, { color: c.textDim }]}>{t("cancelWarn")}</Text>
                <View style={styles.askBtns}>
                  <View style={styles.askBtn}>
                    <GhostButton testID="member.fulfil.cancel-keep" label={t("cancelKeep")} onPress={() => setAsking(false)} />
                  </View>
                  <View style={styles.askBtn}>
                    {/* op: rewards.cancel */}
                    <GhostButton testID="member.fulfil.cancel-confirm" danger label={busy ? t("cancelling") : t("cancelConfirm")} disabled={busy} onPress={() => void cancel()} />
                  </View>
                </View>
              </View>
            ) : (
              /* op: rewards.fulfil / rewards.cancel — ระหว่างยังไม่รู้ผลปุ่มนี้เป็น "ตรวจอีกครั้ง" (เนื้อเดิม รหัสเดิม) */
              <TapGuard testID="member.fulfil.deliver-guard" active={!unsure && !busy && units.needPick} onTap={un.nudge}>
                <PrimaryButton testID={unsure ? "member.fulfil.recheck" : "member.fulfil.deliver"} label={label} disabled={busy || (!unsure && (!picked || units.blocked))} onPress={() => void (unsure ? (unsure.kind === "cancel" ? cancel() : fulfil()) : fulfil())} />
              </TapGuard>
            )}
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
  page: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 12, gap: 12 },
  list: { gap: 10 },
  detail: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 2 },
  ask: { gap: 6 },
  askBtn: { flex: 1, minWidth: 140 },
  askT: { fontSize: 17, lineHeight: 23, fontWeight: "700" },
  askS: { fontSize: type.body, lineHeight: 22 },
  askBtns: { flexDirection: "row", gap: 10, paddingTop: 4 },
  hint: { fontSize: type.sub, lineHeight: 20, paddingHorizontal: 4 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
});
