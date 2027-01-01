// แลกรางวัลให้ลูกค้า (M5b · แผ่นล่างในจอสมาชิกรายคน): เลือกของ → ยืนยัน → รหัส/QR รับของ (+ ส่งมอบเลย)
// ปุ่ม → คำสั่ง: โหลดรายการ=rewards.list · แลก=rewards.redeem · ส่งมอบเลย=rewards.fulfil
// "พอ/ไม่พอ" ที่แสดง = เทียบราคากับยอดที่เซิร์ฟเวอร์บอก (ไม่ใช่ตัวตัดสิน — เซิร์ฟเวอร์ตรวจอีกครั้งตอนแลก)
// ผลไม่แน่นอนใช้กลไกตรึงรหัสเดิม (pinOpen/pinGet/pinSettle) แบบเดียวกับแผ่นให้แต้ม · รหัสรับของอยู่ใน state ของแผ่นเท่านั้น ปิดแผ่น = ล้าง
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { MbSheet } from "@/src/components/member/sheetLayer";
import { Avatar, Empty, Facts, GhostButton, List, Msg, Row, UnitBlock, UnsureBox, useUnitNudge } from "@/src/components/member/parts";
import { QrView } from "@/src/components/member/qr";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, isDenied, isUnsure, mbErrorText, memberApi, missingField, pinClear, pinGet, pinMine, pinOpen, pinOwnerId, pinSettle, recheckText, type Pinned, type RedeemResult, type Reward, type StampProg } from "./api";
import { Frame, type Done, type Who } from "./sheets";
import { useMbT } from "./strings";
import { fmtNum, useAlive, useDay, useWhen, type UnitPick } from "./util";

type Body = { rewardId: string; unitId: string | null };
const stay = () => undefined; // ระหว่างรอผล: ปุ่มย้อน/พื้นหลังไม่ปิดแผ่นและไม่ออกจากจอ
type Fit = { ok: boolean; badge: "fitOk" | "fitLack" | "fitOut" | "fitTier"; lack: string | null };

export function RedeemSheet({ open, onClose, systemId, who, tierId, progress, progOk, units, onDenied, onDone, onRefresh }: { open: boolean; onClose: () => void; systemId: string; who: Who; tierId: string | null; progress: StampProg[]; /** ความคืบหน้าตราโหลดได้ (ไม่ได้ = ไม่รู้ว่าพอไหม ให้เซิร์ฟเวอร์ตัดสิน) */ progOk: boolean; units: UnitPick; onDenied: () => void; onDone: (d: Done) => void; onRefresh: () => Promise<boolean> }) {
  const { c } = useTheme();
  const t = useMbT();
  const day = useDay();
  const when = useWhen();
  const insets = useSafeAreaInsets();
  const un = useUnitNudge();
  const alive = useAlive();
  const [items, setItems] = useState<Reward[] | null>(null);
  const [loadErr, setLoadErr] = useState<unknown>(null);
  const [picked, setPicked] = useState<Reward | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pend, setPend] = useState<Pinned<Body> | null>(null);
  const [stuck, setStuck] = useState(false);
  const [numsOk, setNumsOk] = useState(false);
  const [done, setDone] = useState<{ name: string; unitId: string | null; r: RedeemResult } | null>(null);
  const [fUnsure, setFUnsure] = useState<{ stuck: boolean } | null>(null); // ส่งมอบเลย: ยังไม่รู้ผล
  const scope = `redeem|${systemId}|${who.id}`;
  const fScope = done ? `fulfil|${systemId}|${done.r.redemptionId}` : ""; // ชุดเดียวกับจอรอรับของ

  const load = useCallback(async () => {
    setLoadErr(null);
    try {
      setItems(await memberApi.rewards(systemId)); // op rewards.list
    } catch (e) {
      setLoadErr(e);
    }
  }, [systemId]);
  useEffect(() => {
    if (!open) {
      setPicked(null);
      setError(null);
      setDenied(false);
      setStuck(false);
      setDone(null);
      setFUnsure(null);
      return;
    }
    void load();
    const cur = pinGet<Body>(scope);
    setPend(cur);
    setNumsOk(false);
    if (cur) void onRefresh().then((ok) => ok && setNumsOk(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope, pinOwnerId()]);

  const stampsOf = (x: Reward) => progress.find((p) => p.cardId === x.stampCardId)?.stamps ?? 0;
  const costOf = (points: number, stamps: number) => [points > 0 ? t("refundPoints", { n: fmtNum(points) }) : "", stamps > 0 ? t("refundStamps", { n: fmtNum(stamps) }) : ""].filter(Boolean).join(" + ") || t("refundPoints", { n: 0 });
  const fitOf = (x: Reward): Fit => {
    if (x.stock === 0) return { ok: false, badge: "fitOut", lack: null };
    if (x.tierDefIds.length > 0 && !(tierId && x.tierDefIds.includes(tierId))) return { ok: false, badge: "fitTier", lack: null };
    const p = Math.max(0, x.pointsCost - who.points);
    const s = progOk ? Math.max(0, x.stampsCost - stampsOf(x)) : 0;
    return p > 0 || s > 0 ? { ok: false, badge: "fitLack", lack: costOf(p, s) } : { ok: true, badge: "fitOk", lack: null };
  };
  // ของที่แลกไม่ได้ในสาขาที่เลือก = ไม่แสดง (แบบเดียวกับบัตรสะสมตรา) · แลกได้ขึ้นก่อน
  const list = (items ?? [])
    .filter((x) => !units.unitId || x.unitIds.length === 0 || x.unitIds.includes(units.unitId))
    .map((x) => ({ x, fit: fitOf(x) }))
    .sort((a, b) => Number(b.fit.ok) - Number(a.fit.ok));

  const redeem = async () => {
    if (busy) return;
    const recheck = !!pend;
    if (recheck && !pinGet(scope)) return setPend(null); // ไม่มีรายการค้างของคนนี้ (เปลี่ยนผู้ใช้/ร้าน)
    if (!recheck && (!picked || units.blocked)) return;
    const p =
      pinGet<Body>(scope) ??
      pinOpen<Body>(scope, { rewardId: picked!.id, unitId: units.unitId }, { name: picked!.name, card: picked!.stampCardId ?? "", byStamps: picked!.pointsCost > 0 ? 0 : 1, before: picked!.pointsCost > 0 ? who.points : stampsOf(picked!) });
    setBusy(true);
    setError(null);
    if (recheck) setNumsOk(false);
    try {
      const r = await memberApi.redeem(systemId, who.id, p.body.rewardId, p.body.unitId, p.key); // op rewards.redeem
      if (!alive.current || !pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      setPend(null);
      setStuck(false);
      setPicked(null);
      setDone({ name: String(p.meta?.name ?? ""), unitId: p.body.unitId, r });
      void onRefresh();
    } catch (e) {
      if (!alive.current || !pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        setPend(p);
        setStuck(recheck);
        if (!isUnsure(e)) setError(recheckText(e));
        setNumsOk(false);
        void onRefresh().then((ok) => ok && setNumsOk(true));
      } else {
        setPend(null);
        setStuck(false);
        if (isDenied(e)) {
          setDenied(true);
          onDenied();
          return;
        }
        // ปฏิเสธชัดเจน (แต้มไม่พอ · ของหมด · ครบโควตา): กลับไปที่รายการพร้อมเหตุผล และโหลดยอด/สต็อกใหม่
        if (missingField(e, "unitId")) units.reload();
        setError(mbErrorText(e));
        setPicked(null);
        void onRefresh();
        void load();
      }
    } finally {
      setBusy(false);
    }
  };
  const settled = () => {
    pinClear(scope);
    setPend(null);
    setStuck(false);
  };

  const fulfil = async () => {
    if (!done || busy) return;
    const recheck = !!pinGet(fScope);
    if (fUnsure && !recheck) return setFUnsure(null);
    const p = pinGet<{ unitId: string | null }>(fScope) ?? pinOpen(fScope, { unitId: done.unitId }, { reward: done.name, member: who.name, at: new Date().toISOString() });
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.fulfil(systemId, done.r.redemptionId, p.body.unitId, p.key); // op rewards.fulfil
      if (!alive.current || !pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(fScope);
      onDone({
        text: r.already
          ? t("alreadyDelivered", { who: r.by ? t("byWho", { name: r.by }) : r.byOther ? t("byOtherStaff") : "", when: r.at ? (/\d/.test(when(r.at)) ? t("onDay", { d: when(r.at) }) : t("atDay", { d: when(r.at) })) : "" })
          : t("delivered", { name: done.name, who: who.name }),
      });
      onClose();
    } catch (e) {
      if (!alive.current || !pinMine(p)) return;
      if (pinSettle(fScope, e, recheck)) {
        setFUnsure({ stuck: recheck });
        if (!isUnsure(e)) setError(recheckText(e));
      } else {
        setFUnsure(null);
        setError(e instanceof MemberApiError && e.hint === "redemption_cancelled" ? t("deliverCancelled") : isDenied(e) ? t("denied") : mbErrorText(e));
      }
    } finally {
      setBusy(false);
    }
  };
  const finish = () => {
    if (done) onDone({ text: t("redeemToast", { name: done.name }) });
    onClose();
  };

  // ───── ผล: รหัสรับของ ─────
  if (done) {
    return (
      <MbSheet visible={open} onClose={busy ? stay : finish} testID="member.redeem.sheet">
        <Frame
          bottomInset={insets.bottom}
          head={
            <View>
              <Text style={[styles.h2, { color: c.text }]}>{t("redeemDone")}</Text>
              <Text style={[styles.sub, { color: c.textDim }]} numberOfLines={2}>{`${done.name} · ${who.name}`}</Text>
            </View>
          }
          foot={
            <>
              <Msg testID="member.redeem.error" text={error} tone="bad" />
              {fUnsure ? (
                <UnsureBox testID="member.redeem.deliver-unsure" text={t("unsure")} stuckText={t("stuckHint")} stuck={fUnsure.stuck} doneLabel={t("doneClose")} retryLabel={t("retryNew")} busy={busy} onDone={() => (pinClear(fScope), setFUnsure(null), finish())} onRetry={() => (pinClear(fScope), setFUnsure(null))} />
              ) : (
                <GhostButton testID="member.redeem.deliver" label={busy ? t("delivering") : t("deliverNow")} icon="package" disabled={busy} onPress={() => void fulfil()} />
              )}
              <PrimaryButton testID={fUnsure ? "member.redeem.deliver-recheck" : "member.redeem.finish"} label={fUnsure ? (busy ? t("rechecking") : t("recheck")) : t("redeemFinish")} disabled={busy} onPress={() => (fUnsure ? void fulfil() : finish())} />
            </>
          }
        >
          <QrView testID="member.redeem.qr" value={done.r.qrCode} size={210} label={done.r.code} />
          <Text testID="member.redeem.code" selectable style={[styles.code, { color: c.text }]}>{done.r.code}</Text>
          <Text style={[styles.body, { color: c.textDim }]}>{t("redeemShow")}</Text>
          {done.r.expiresAt ? <Text style={[styles.body, { color: c.text }]}>{t("redeemUntil", { d: day(done.r.expiresAt) })}</Text> : null}
        </Frame>
      </MbSheet>
    );
  }

  const head = (
    <View style={styles.who}>
      <Avatar name={who.name} size={44} />
      <View style={styles.whoMid}>
        <Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>{t("redeemFor", { name: who.name })}</Text>
        {denied || pend ? null : <Text style={[styles.sub, { color: c.textDim }]} numberOfLines={1}>{t("redeemPick", { n: fmtNum(who.points) })}</Text>}
      </View>
    </View>
  );
  if (denied) {
    return (
      <MbSheet visible={open} onClose={onClose} testID="member.redeem.sheet">
        <Frame bottomInset={insets.bottom} head={head} foot={<GhostButton testID="member.redeem.denied-close" label={t("closeIt")} onPress={onClose} />}>
          <Msg testID="member.redeem.denied" text={t("redeemDenied")} tone="bad" />
        </Frame>
      </MbSheet>
    );
  }

  // ───── ยังไม่รู้ผล ─────
  if (pend) {
    const byStamps = pend.meta?.byStamps === 1;
    const card = progress.find((p) => p.cardId === pend.meta?.card);
    const before = Number(pend.meta?.before ?? 0);
    const fact = !numsOk ? t("factStale") : byStamps ? (card ? t("factStamps", { b: before, n: card.stamps, slots: card.slots }) : null) : t("factPoints", { b: fmtNum(before), n: fmtNum(who.points) });
    return (
      <MbSheet visible={open} onClose={busy ? stay : onClose} testID="member.redeem.sheet">
        <Frame
          bottomInset={insets.bottom}
          head={head}
          foot={
            <>
              <Msg testID="member.redeem.error" text={error} tone="bad" />
              <UnsureBox testID="member.redeem.unsure" text={t("unsure")} stuckText={t("stuckHint")} stuck={stuck} fact={fact} retryDisabled={!numsOk} doneLabel={t("doneClose")} retryLabel={t("retryNew")} busy={busy} onDone={() => (settled(), onClose(), void onRefresh())} onRetry={settled} />
              <PrimaryButton testID="member.redeem.recheck" label={busy ? t("rechecking") : t("recheck")} disabled={busy} onPress={() => void redeem()} />
            </>
          }
        >
          <Text testID="member.redeem.pending" style={[styles.body, { color: c.text }]}>{t("pendRedeem", { name: String(pend.meta?.name ?? "") })}</Text>
        </Frame>
      </MbSheet>
    );
  }

  // ───── ยืนยัน ─────
  if (picked) {
    const cost = costOf(picked.pointsCost, picked.stampsCost);
    const card = progress.find((p) => p.cardId === picked.stampCardId);
    const after = costOf(picked.pointsCost > 0 ? who.points - picked.pointsCost : 0, picked.stampsCost > 0 && card ? card.stamps - picked.stampsCost : 0);
    return (
      <MbSheet visible={open} onClose={busy ? stay : onClose} testID="member.redeem.sheet">
        <Frame
          bottomInset={insets.bottom}
          head={
            <View>
              <Text style={[styles.h2, { color: c.text }]} numberOfLines={2}>{picked.name}</Text>
              <Text style={[styles.sub, { color: c.textDim }]} numberOfLines={1}>{t("redeemFor", { name: who.name })}</Text>
            </View>
          }
          foot={
            <>
              <GhostButton testID="member.redeem.back" label={t("redeemOther")} disabled={busy} onPress={() => setPicked(null)} />
              {/* op: rewards.redeem */}
              <PrimaryButton testID="member.redeem.submit" label={busy ? t("redeeming") : t("redeemDo", { x: cost })} disabled={busy || units.blocked} onPress={() => void redeem()} />
            </>
          }
        >
          <Facts testID="member.redeem.facts" rows={[{ k: t("redeemUse"), v: cost, big: true }, { k: t("redeemAfter"), v: after }, ...(picked.pickupDays > 0 ? [{ k: t("redeemPickup"), v: t("days", { n: picked.pickupDays }) }] : [])]} />
          {picked.description ? <Text style={[styles.body, { color: c.textDim }]}>{picked.description}</Text> : null}
        </Frame>
      </MbSheet>
    );
  }

  // ───── รายการ ─────
  return (
    <MbSheet visible={open} onClose={onClose} testID="member.redeem.sheet">
      <Frame bottomInset={insets.bottom} head={head} foot={<Msg testID="member.redeem.error" text={error} tone="bad" />}>
        <UnitBlock testID="member.redeem.unit" units={units} label={t("unitLabel")} failText={t("unitsFail")} retryLabel={t("retry")} hot={un.hot} hotLabel={t("pickUnitDo")} />
        {loadErr ? (
          <LoadError testID="member.redeem.load-error" denied={isDenied(loadErr)} message={mbErrorText(loadErr)} onRetry={() => void load()} />
        ) : !items ? (
          <Loading testID="member.redeem.loading" label={t("loading")} />
        ) : list.length === 0 ? (
          <Empty testID="member.redeem.empty" title={t("rewardsEmpty")} sub={t("rewardsEmptySub")} />
        ) : (
          <List>
            {list.map(({ x, fit }, i) => (
              <Row
                key={x.id}
                first={i === 0}
                testID={`member.redeem.item.${x.id}`}
                title={x.name}
                sub={[costOf(x.pointsCost, x.stampsCost), fit.lack ? t("lack", { x: fit.lack }) : fit.ok && x.stock !== null ? t("left", { n: fmtNum(x.stock) }) : ""].filter(Boolean).join(" · ")}
                badge={t(fit.badge)}
                good={fit.ok}
                quiet={!fit.ok}
                // ยังไม่เลือกสาขา = แถวสาขาเด่นขึ้น · แลกไม่ได้ = แตะไม่ไปต่อ (เหตุผลอยู่ในแถวแล้ว)
                onPress={fit.ok ? () => (units.needPick ? un.nudge() : units.blocked ? undefined : (setError(null), setPicked(x))) : undefined}
              />
            ))}
          </List>
        )}
      </Frame>
    </MbSheet>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: 12 },
  whoMid: { flex: 1, minWidth: 0 },
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700" },
  sub: { fontSize: 16, lineHeight: 22 },
  body: { fontSize: 16, lineHeight: 22, textAlign: "auto" },
  code: { fontSize: 34, lineHeight: 42, fontWeight: "700", textAlign: "center", letterSpacing: 4 },
});
