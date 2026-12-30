// แผ่นล่างของจอสมาชิกรายคน (ใช้ MbSheet: โทรศัพท์ = Sheet กลาง): ให้แต้ม (points.quoteEarn แสดงล่วงหน้า → points.earnPurchase) · ประทับตรา (stamps.add)
// ผลตอบรับอยู่ในจอ (ห้าม Alert) · รายการที่ยังไม่รู้ผลถูกตรึง "รหัสกันกดซ้ำ + เนื้อคำขอ" ไว้ (pinOpen) ตั้งแต่กดครั้งแรกจนรู้ผลชัดเจน
//   ⇒ ปุ่มทำรายการถูกแทนด้วย "ตรวจอีกครั้ง" (ยิงเนื้อเดิม รหัสเดิม) · ตรวจแล้วยังไม่รู้ = โชว์ตัวเลขจริง + ทางออก 2 ทาง
// โครงแผ่น: หัว (ติดบน) · เนื้อกลางเลื่อนได้ · ท้าย (ข้อความ + ปุ่มหลัก ติดล่าง) — หัวและปุ่มหลักเห็นเสมอ
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, PrimaryButton } from "@/src/components/airy";
import { MbSheet } from "@/src/components/member/sheetLayer";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Avatar, ChipScroll, Field, GhostButton, Msg, TapGuard, UnitBlock, UnsureBox, useUnitNudge } from "@/src/components/member/parts";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { type } from "@/src/theme/tokens";
import { MemberApiError, isDenied, isUnsure, mbErrorText, memberApi, pinClear, pinGet, pinMine, pinOpen, pinOwnerId, pinSettle, recheckText, type Pinned, type Quote, type StampCard, type StampProg } from "./api";
import { useMbT } from "./strings";
import { amountToSatang, fmtAmountInput, fmtNum, fmtRate, tierBonus, tierLine, useAlive, type UnitPick } from "./util";

/** ระหว่างรอผล: แตะพื้นหลัง/ปุ่มย้อนไม่ปิดแผ่นและไม่ออกจากจอ (ผลต้องขึ้นให้พนักงานเห็น) */
const stay = () => undefined;

export type Who = { id: string; name: string; tier: { name: string } | null; points: number };
/** undo.until = เวลา (ms) ที่ย้อนกลับเองได้ถึง — มาจาก undoUntil ของเซิร์ฟเวอร์ */
export type Done = { text: string; bad?: boolean; undo?: { eventId: string; until: number } };

/** กรอบแผ่น: หัวติดบน · เนื้อกลางเลื่อน · ท้ายติดล่าง (flexShrink ให้เนื้อกลางหดแทนที่จะดันหัว/ปุ่มตกขอบ) */
export function Frame({ head, foot, children, bottomInset }: { head: ReactNode; foot: ReactNode; children: ReactNode; bottomInset: number }) {
  return (
    <KeyboardFrame inSheet bottomInset={bottomInset} style={styles.frame}>
      <View style={styles.head}>{head}</View>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.mid} contentContainerStyle={styles.body}>
        {children}
      </ScrollView>
      <View style={styles.foot}>{foot}</View>
    </KeyboardFrame>
  );
}

// ───────────────────────── ให้แต้ม ─────────────────────────
type EarnBody = { amountSatang: number; unitId: string | null; note: string };

export function PointsSheet({ open, onClose, systemId, who, units, allowed, onDenied, onDone, onRefresh }: { open: boolean; onClose: () => void; systemId: string; who: Who; units: UnitPick; allowed: boolean; onDenied: () => void; onDone: (d: Done) => void; onRefresh: () => Promise<boolean> }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const un = useUnitNudge();
  const alive = useAlive();
  const [numsOk, setNumsOk] = useState(false); // ยอดล่าสุดโหลดสำเร็จหลังกดตรวจครั้งล่าสุดแล้ว
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [quote, setQuote] = useState<{ satang: number; unit: string | null; q: Quote } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pend, setPend] = useState<Pinned<EarnBody> | null>(null); // รายการที่ยังไม่รู้ผล (เนื้อ+รหัสถูกตรึง)
  const [stuck, setStuck] = useState(false); // ตรวจอีกครั้งแล้วยังไม่รู้ผล
  const seq = useRef(0);
  const satang = amountToSatang(amount);
  const valid = satang > 0;
  const unit = units.unitId;
  // scope ห้ามมียอดแต้ม/ยอดเงิน/วัน — ตรึงด้วย ระบบ+คน เท่านั้น (ยอดใหม่เข้ามาระหว่างยังไม่รู้ผลต้องไม่ทำให้รหัสหลุด)
  const scope = `earn|${systemId}|${who.id}`;

  useEffect(() => {
    if (!open) {
      setAmount("");
      setNote("");
      setNoteOpen(false);
      setQuote(null);
      setError(null);
      setStuck(false);
      return;
    }
    const cur = pinGet<EarnBody>(scope);
    setPend(cur); // เปิดแผ่นใหม่แล้วมีรายการค้าง = บอกทันที (รหัสเดิมยังอยู่)
    setNumsOk(false);
    if (cur) void onRefresh().then((ok) => ok && setNumsOk(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope, pinOwnerId()]);

  // ขอจำนวนแต้ม "ล่วงหน้า" จากเซิร์ฟเวอร์ (หน่วง 350ms) — ล้างผลทันทีเมื่อยอดเปลี่ยน (ผลเก่าใช้กับยอดใหม่ไม่ได้)
  useEffect(() => {
    const my = ++seq.current;
    setQuote(null);
    setQuoteErr(null);
    if (!open || !valid || !allowed || pend || units.blocked) {
      setQuoting(false);
      return;
    }
    setQuoting(true);
    const h = setTimeout(async () => {
      try {
        const q = await memberApi.quoteEarn(systemId, who.id, satang, unit);
        if (my === seq.current) setQuote({ satang, unit, q });
      } catch (e) {
        if (my !== seq.current) return;
        if (isDenied(e)) onDenied(); // 403 = ให้แต้มไม่ได้ — จำไว้ทั้ง session
        else setQuoteErr(mbErrorText(e));
      } finally {
        if (my === seq.current) setQuoting(false);
      }
    }, 350);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, valid, satang, unit, systemId, who.id, allowed, !!pend, units.blocked]);

  // ผลที่แสดงต้องเป็นของยอด+สาขาปัจจุบันเท่านั้น
  const fresh = quote && quote.satang === satang && quote.unit === unit && !quoting ? quote.q : null;
  const pts = fresh?.points ?? 0;
  const capFull = fresh?.daily?.remaining === 0;
  const off = fresh ? fresh.satangPerPoint === null : false;

  const give = async () => {
    if (busy) return;
    const recheck = !!pend;
    if (recheck && !pinGet(scope)) return setPend(null); // ไม่มีรายการค้างของคนนี้ (เปลี่ยนผู้ใช้/ร้าน) — ห้ามออกรหัสใหม่แทน
    if (!recheck && (!valid || units.blocked)) return;
    // เนื้อ+รหัสถูกตรึงตั้งแต่ครั้งแรก — ตรวจอีกครั้งยิงเนื้อเดิม รหัสเดิมเสมอ (ไม่อ่านจากช่องที่อาจเปลี่ยนไปแล้ว)
    const p = pinGet<EarnBody>(scope) ?? pinOpen<EarnBody>(scope, { amountSatang: satang, unitId: unit, note: note.trim() }, { before: who.points });
    setBusy(true);
    setError(null);
    if (recheck) setNumsOk(false);
    try {
      const r = await memberApi.earnPurchase(systemId, who.id, p.body.amountSatang, p.body.unitId, p.body.note, p.key); // op points.earnPurchase
      if (!alive.current || !pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      setPend(null);
      setStuck(false);
      if (r.pending) onDone({ text: t("earnApproval", { n: fmtNum(r.points) }) }); // ส่งขออนุมัติ — ยังไม่มีแต้มเข้า ห้ามบอกว่าให้แล้ว
      else {
        // ตรวจอีกครั้ง = คำตอบเดิมของตอนนั้น ยอดรวมอาจเก่าแล้ว (จอโหลดยอดจริงให้อยู่แล้ว) จึงไม่บอก
        const total = r.balanceAfter != null && !recheck ? ` · ${t("total", { n: fmtNum(r.balanceAfter) })}` : "";
        onDone({ text: (r.capped ? t("givenCapped", { n: fmtNum(r.points) }) : t("givenDone", { n: fmtNum(r.points) })) + total });
      }
      onClose();
    } catch (e) {
      if (!alive.current || !pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        setPend(p);
        setStuck(recheck);
        if (!isUnsure(e)) setError(recheckText(e)); // ตรวจซ้ำแต่ยังไม่ชี้ขาด (429/401/403/404/5xx) — รายการยังค้าง
        setNumsOk(false);
        void onRefresh().then((ok) => ok && setNumsOk(true)); // โหลดยอดจริงใหม่ให้พนักงานเห็น — กล่องนี้อยู่จนกว่าจะรู้ผล
      } else {
        setPend(null);
        setStuck(false);
        if (isDenied(e)) onDenied();
        else setError(mbErrorText(e));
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

  const bonus = fresh ? tierBonus(fresh) : 0;
  const ruleLine = fresh?.satangPerPoint ? `${t("ruleRate", { b: fmtRate(fresh.satangPerPoint / 100) })}${bonus > 0 ? ` · ${t("ruleTier", { n: fmtNum(bonus) })}` : ""}` : t("ruleBase");
  const head = (
    <View style={styles.who}>
      <Avatar name={who.name} size={44} />
      <View style={styles.whoMid}>
        <Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>
          {t("earnTitle", { name: who.name })}
        </Text>
        {who.tier ? <Text style={[styles.sub, { color: c.textDim }]}>{t("tierLine", { tier: who.tier.name })}</Text> : null}
      </View>
    </View>
  );

  if (!allowed) {
    return (
      <MbSheet visible={open} onClose={onClose} testID="member.earn.sheet">
        <Frame bottomInset={insets.bottom} head={head} foot={<GhostButton testID="member.earn.denied-close" label={t("closeIt")} onPress={onClose} />}>
          <Msg testID="member.earn.denied" text={`${t("earnDenied")} · ${t("earnDeniedSub")}`} tone="bad" />
        </Frame>
      </MbSheet>
    );
  }

  const label = pend ? (busy ? t("rechecking") : t("recheck")) : units.needPick ? t("chooseUnit") : busy ? t("giving") : pts > 0 ? t("give", { n: fmtNum(pts) }) : t("earn");
  const foot = (
    <>
      <Msg testID="member.earn.error" text={error} tone="bad" />
      {pend ? (
        <UnsureBox
          testID="member.earn.unsure"
          text={t("unsure")}
          stuckText={t("stuckHint")}
          stuck={stuck}
          fact={!numsOk ? t("factStale") : pend.meta?.before !== undefined ? t("factPoints", { b: fmtNum(Number(pend.meta.before)), n: fmtNum(who.points) }) : t("factPointsNow", { n: fmtNum(who.points) })}
          note={t("earnCapWarn")}
          retryDisabled={!numsOk}
          doneLabel={t("doneClose")}
          retryLabel={t("retryNew")}
          busy={busy}
          onDone={() => (settled(), onClose(), onRefresh())}
          onRetry={settled}
        />
      ) : null}
      {/* op: points.earnPurchase — ระหว่างยังไม่รู้ผล ปุ่มนี้เป็น "ตรวจอีกครั้ง" (ยิงเนื้อเดิม รหัสเดิม) */}
      <TapGuard testID="member.earn.guard" active={!pend && !busy && units.needPick} onTap={un.nudge}>
        <PrimaryButton testID={pend ? "member.earn.recheck" : "member.earn.submit"} label={label} disabled={busy || (!pend && (units.blocked || quoting || !fresh || pts <= 0))} onPress={() => void give()} />
      </TapGuard>
    </>
  );
  return (
    <MbSheet visible={open} onClose={busy ? stay : onClose} testID="member.earn.sheet">
      <Frame bottomInset={insets.bottom} head={head} foot={foot}>
        {pend ? (
          <Text testID="member.earn.pending" style={[styles.body16, { color: c.text }]}>
            {t("pendEarn", { amt: fmtNum(pend.body.amountSatang / 100) })}
          </Text>
        ) : (
          <>
            <UnitBlock testID="member.earn.unit" units={units} label={t("unitLabel")} failText={t("unitsFail")} retryLabel={t("retry")} hot={un.hot} hotLabel={t("pickUnitDo")} />
            <Field testID="member.earn.amount" label={t("amountLabel")} value={amount} onChangeText={(v) => setAmount(fmtAmountInput(v))} placeholder={t("amountPlaceholder")} keyboardType="decimal-pad" autoFocus large />
            <View testID="member.earn.quote" style={styles.quote}>
              {!valid ? (
                <Text style={[styles.sub, { color: c.textDim }]}>{t("enterAmount")}</Text>
              ) : units.blocked ? (
                <Text style={[styles.sub, { color: c.textDim }]}>{units.needPick ? t("chooseUnit") : units.failed ? "" : t("unitsLoading")}</Text>
              ) : quoteErr ? (
                <Text style={[styles.body16, { color: c.status.fail }]}>{quoteErr}</Text>
              ) : !fresh ? (
                <Text style={[styles.sub, { color: c.textDim }]}>{t("quoting")}</Text>
              ) : capFull ? (
                <Text testID="member.earn.capped" style={[styles.big, styles.bigSmall, { color: c.text }]}>
                  {t("capFull")}
                </Text>
              ) : off ? (
                <Text style={[styles.big, styles.bigSmall, { color: c.text }]}>{t("pointsOff")}</Text>
              ) : (
                <>
                  <Text style={[styles.big, { color: c.text }]}>{pts > 0 ? t("youGet", { n: fmtNum(pts) }) : t("zeroPoints")}</Text>
                  <Text style={[styles.sub, { color: c.textDim }]}>{ruleLine}</Text>
                  {fresh.capped && fresh.daily ? (
                    <Text testID="member.earn.capped" style={[styles.body16, { color: c.text }]}>
                      {t("capLeft", { n: fmtNum(fresh.daily.remaining) })}
                    </Text>
                  ) : null}
                  {pts > 0 ? <Text style={[styles.sub, { color: c.textDim }]}>{t("afterTotal", { n: fmtNum(who.points + pts) })}</Text> : null}
                </>
              )}
            </View>
            {noteOpen ? (
              <Field testID="member.earn.note" value={note} onChangeText={setNote} placeholder={t("notePlaceholder")} maxLength={200} />
            ) : (
              <Pressable testID="member.earn.note-toggle" onPress={() => setNoteOpen(true)} accessibilityRole="button" style={styles.link}>
                <Text style={[styles.linkT, { color: c.textDim }]}>{t("addNote")} ›</Text>
              </Pressable>
            )}
            <Text testID="member.earn.warn" style={[styles.sub, { color: c.textDim }]}>
              {t("earnWarn")}
            </Text>
          </>
        )}
      </Frame>
    </MbSheet>
  );
}

// ───────────────────────── ประทับตรา ─────────────────────────
function Dots({ slots, filled }: { slots: number; filled: number }) {
  const { c } = useTheme();
  return (
    <View style={styles.dots}>
      {Array.from({ length: slots }, (_, i) => {
        const on = i < filled;
        const last = i === slots - 1;
        return (
          <View key={i} style={[styles.dot, on ? { backgroundColor: c.accent } : { borderWidth: 1.5, borderColor: c.iconDim }]}>
            {on ? <Icon name="check" size={18} color={c.onAccent} /> : last ? <Text style={[styles.dotN, { color: c.textDim }]}>{slots}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

type StampBody = { cardId: string; byPin: string | null; unitId: string | null };

export function StampSheet({ open, onClose, systemId, who, cards, progress, units, onOpenWeb, onDone, onRefresh }: { open: boolean; onClose: () => void; systemId: string; who: Who; cards: StampCard[]; progress: StampProg[]; units: UnitPick; onOpenWeb: () => void; onDone: (d: Done) => void; onRefresh: () => Promise<boolean> }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const un = useUnitNudge();
  const alive = useAlive();
  const [numsOk, setNumsOk] = useState(false);
  // บัตรที่ประทับไม่ได้ในสาขาที่เลือก (unitIds ไม่ว่าง และไม่มีสาขานี้) = ไม่แสดง
  const usable = cards.filter((x) => !units.unitId || x.unitIds.length === 0 || x.unitIds.includes(units.unitId));
  const [idx, setIdx] = useState(0);
  const [w, setW] = useState(0);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pend, setPend] = useState<Pinned<StampBody> | null>(null);
  const [stuck, setStuck] = useState(false);
  const pager = useRef<ScrollView>(null);
  const card = usable[idx];
  const have = (x: StampCard) => progress.find((p) => p.cardId === x.id)?.stamps ?? 0;
  const needPin = !!card?.pinRequired;
  // scope = ระบบ+คน+บัตร เท่านั้น (ไม่มีจำนวนตรา/สาขา/รหัสพนักงาน) — ตรึงเนื้อ (รวมรหัสพนักงานที่ส่งไป) ไว้ใน pinOpen
  const scope = card ? `stamp|${systemId}|${who.id}|${card.id}` : "";
  useEffect(() => {
    if (open) {
      setError(null);
      return;
    }
    setIdx(0);
    setPin(""); // รหัสพนักงานที่พิมพ์อยู่ในช่อง: ปิดแผ่น = ล้าง (ของรายการที่ค้างอยู่เก็บใน pin store จนรู้ผล)
    setStuck(false);
  }, [open]);
  useEffect(() => {
    const cur = open && scope ? pinGet<StampBody>(scope) : null;
    setPend(cur);
    setStuck(false);
    setNumsOk(false);
    if (cur) void onRefresh().then((ok) => ok && setNumsOk(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, scope, pinOwnerId()]);

  const go = (i: number) => {
    const n = Math.max(0, Math.min(usable.length - 1, i));
    setIdx(n);
    setPin("");
    setError(null);
    pager.current?.scrollTo({ x: n * w, animated: true });
  };
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);

  const stamp = async () => {
    if (!card || busy) return;
    const recheck = !!pend;
    if (recheck && !pinGet(scope)) return setPend(null);
    if (!recheck && (units.blocked || (needPin && pin.length < 4))) return;
    const p = pinGet<StampBody>(scope) ?? pinOpen<StampBody>(scope, { cardId: card.id, byPin: needPin ? pin : null, unitId: units.unitId }, { before: have(card), slots: card.slots });
    setBusy(true);
    setError(null);
    if (recheck) setNumsOk(false);
    try {
      const r = await memberApi.stampAdd(systemId, who.id, p.body.cardId, p.body.byPin, p.body.unitId, p.key); // op stamps.add
      if (!alive.current || !pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      setPend(null);
      setStuck(false);
      setPin("");
      const shown = Math.min(r.stamps, card.slots);
      // ย้อนกลับได้เฉพาะเมื่อเซิร์ฟเวอร์บอก undoUntil (ครบใบ = null: รางวัลจ่ายแล้ว ย้อนไม่ได้)
      const until = r.undoUntil ? new Date(r.undoUntil).getTime() : NaN;
      const undo = !r.completed && r.eventId && Number.isFinite(until) && until > Date.now() ? { eventId: r.eventId, until } : undefined;
      onDone(r.completed ? { text: t("stampedFull", { slots: card.slots }) } : { text: t("stamped", { n: shown, slots: card.slots }), undo });
      onClose();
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
        if (e instanceof MemberApiError && (e.hint === "pin_incorrect" || e.hint === "pin_required")) setPin(""); // รหัสผิด = ล้างช่องให้กรอกใหม่
        setError(mbErrorText(e));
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

  const ruleText = (x: StampCard) => (x.rewardPoints ? t("stampRulePoints", { slots: x.slots, pts: fmtNum(x.rewardPoints) }) : t("stampRule", { slots: x.slots }));
  const head = (
    <View style={styles.who}>
      <Avatar name={who.name} size={44} />
      <View style={styles.whoMid}>
        <Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>
          {t("stampTitle")} · {who.name}
        </Text>
        <Text style={[styles.sub, { color: c.textDim }]} numberOfLines={1}>
          {tierLine(t, who.tier, who.points)}
        </Text>
      </View>
    </View>
  );
  const cur = card ? have(card) : 0;
  const label = pend ? (busy ? t("rechecking") : t("recheck")) : units.needPick ? t("chooseUnit") : busy ? t("stamping") : t("stampOne");
  const foot = card ? (
    <>
      <Msg testID="member.stamp.error" text={error} tone="bad" />
      {pend ? (
        <UnsureBox
          testID="member.stamp.unsure"
          text={t("unsure")}
          stuckText={t("stuckHint")}
          stuck={stuck}
          retryDisabled={!numsOk}
          fact={!numsOk ? t("factStale") : pend.meta?.before !== undefined ? t("factStamps", { b: Number(pend.meta.before), n: cur, slots: card.slots }) : t("factStampsNow", { n: cur, slots: card.slots })}
          doneLabel={t("doneClose")}
          retryLabel={t("retryNew")}
          busy={busy}
          onDone={() => (settled(), onClose(), onRefresh())}
          onRetry={settled}
        />
      ) : null}
      {/* op: stamps.add — ส่งเมื่อกดปุ่มเท่านั้น (รหัสพนักงาน 4–6 หลัก ไม่ส่งอัตโนมัติ) · ระหว่างยังไม่รู้ผลเป็น "ตรวจอีกครั้ง" */}
      <TapGuard testID="member.stamp.guard" active={!pend && !busy && units.needPick} onTap={un.nudge}>
        <PrimaryButton testID={pend ? "member.stamp.recheck" : "member.stamp.submit"} label={label} disabled={busy || (!pend && (units.blocked || (needPin && pin.length < 4)))} onPress={() => void stamp()} />
      </TapGuard>
    </>
  ) : null;

  return (
    <MbSheet visible={open} onClose={busy ? stay : onClose} testID="member.stamp.sheet">
      <Frame bottomInset={insets.bottom} head={head} foot={foot}>
        <UnitBlock testID="member.stamp.unit" units={{ ...units, setUnit: (id) => (units.setUnit(id), setIdx(0), setPin("")) }} label={t("unitLabel")} failText={t("unitsFail")} retryLabel={t("retry")} hot={un.hot} hotLabel={t("pickUnitDo")} />
        {usable.length === 0 ? (
          <View testID="member.stamp.empty" style={styles.quote}>
            <Text style={[styles.big, { color: c.text }]}>{t("stampNoCards")}</Text>
            <Text style={[styles.sub, { color: c.textDim }]}>{t("stampNoCardsSub")}</Text>
            <GhostButton testID="member.stamp.open-web" label={t("openWeb")} icon="external-link" onPress={onOpenWeb} />
          </View>
        ) : (
          <>
            <View onLayout={onLayout}>
              <ScrollView
                ref={pager}
                horizontal
                pagingEnabled
                style={styles.pager}
                showsHorizontalScrollIndicator={false}
                scrollEnabled={!pend}
                onMomentumScrollEnd={(e) => {
                  if (w > 0) {
                    const n = Math.round(e.nativeEvent.contentOffset.x / w);
                    if (n !== idx) {
                      setIdx(n);
                      setPin("");
                    }
                  }
                }}
              >
                {usable.map((x) => (
                  <View key={x.id} testID={`member.stamp.card.${x.id}`} style={[styles.page, { width: w || 320 }]}>
                    {usable.length === 1 ? <Text style={[styles.h2, { color: c.text }]}>{x.name}</Text> : null}
                    <Text style={[styles.sub, { color: c.textDim }]}>
                      {t("stampHave", { n: have(x) })} · {ruleText(x)}
                    </Text>
                    <Dots slots={x.slots} filled={have(x)} />
                  </View>
                ))}
              </ScrollView>
            </View>
            {usable.length > 1 ? (
              <ChipScroll testID="member.stamp.picks">
                {usable.map((x, i) => (
                  <Pressable key={x.id} testID={`member.stamp.pick.${i}`} onPress={() => (pend ? undefined : go(i))} accessibilityRole="button" accessibilityState={{ selected: i === idx }} style={[styles.pick, { backgroundColor: i === idx ? c.accent : c.chip.bg }]}>
                    <Text style={[styles.pickT, { color: i === idx ? c.onAccent : c.chip.fg }]} numberOfLines={1}>
                      {x.name}
                    </Text>
                  </Pressable>
                ))}
              </ChipScroll>
            ) : null}
            {pend ? (
              <Text testID="member.stamp.pending" style={[styles.body16, { color: c.text }]}>
                {t("pendStamp", { card: card?.name ?? "" })}
              </Text>
            ) : needPin ? (
              <Field testID="member.stamp.pin" label={t("stampPin")} value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" secure maxLength={6} hint={t("stampPinHint")} />
            ) : null}
          </>
        )}
      </Frame>
    </MbSheet>
  );
}

const styles = StyleSheet.create({
  frame: { flexShrink: 1, minHeight: 0 },
  head: { paddingBottom: 10 },
  mid: { flexShrink: 1, flexGrow: 0 },
  body: { gap: 14, paddingBottom: 6 },
  foot: { gap: 10, paddingTop: 10, paddingBottom: 14 },
  who: { flexDirection: "row", alignItems: "center", gap: 12 },
  whoMid: { flex: 1, minWidth: 0 },
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700" },
  sub: { fontSize: type.sub, lineHeight: 20 }, // บรรทัดรองเท่านั้น
  body16: { fontSize: type.body, lineHeight: 22 },
  big: { fontSize: 28, lineHeight: 36, fontWeight: "700" },
  bigSmall: { fontSize: 20, lineHeight: 28 },
  quote: { gap: 4, minHeight: 64, justifyContent: "center", alignItems: "flex-start" },
  link: { minHeight: 44, justifyContent: "center" },
  linkT: { fontSize: type.body },
  pager: { flexGrow: 0 },
  page: { gap: 10, paddingVertical: 4 },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 6 },
  dot: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  dotN: { fontSize: 16, fontWeight: "600" },
  pick: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center" },
  pickT: { fontSize: 16, fontWeight: "600" },
});
