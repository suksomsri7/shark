// แผ่นล่างของจอสมาชิกรายคน (ใช้ Sheet กลาง): ให้แต้ม (points.quoteEarn แสดงล่วงหน้า → points.earnPurchase) · ประทับตรา (stamps.add)
// ผลตอบรับอยู่ในจอ (ห้าม Alert) · รหัสกันกดซ้ำผูกกับเนื้อรายการและอยู่รอดข้ามการปิดแผ่น (intentKey) · ยังไม่รู้ผล = "ตรวจอีกครั้ง" ด้วยรหัสเดิม
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, PrimaryButton, Sheet } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Avatar, Field, GhostButton, Msg, UnitChips, UnsureBox } from "@/src/components/member/parts";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { type } from "@/src/theme/tokens";
import { MemberApiError, intentKey, intentPending, intentSettle, isUnsure, mbErrorText, memberApi, type Quote, type StampCard, type StampProg } from "./api";
import { useMbT } from "./strings";
import { amountToSatang, bkkDay, earnRule, fmtAmountInput, fmtNum, fmtRate, tierLine, type UnitPick } from "./util";

export type Who = { id: string; name: string; tier: { name: string } | null; points: number };
/** undo.until = เวลา (ms) ที่ย้อนกลับเองได้ถึง — มาจาก undoUntil ของเซิร์ฟเวอร์ */
export type Done = { text: string; bad?: boolean; undo?: { eventId: string; until: number } };

// ───────────────────────── ให้แต้ม ─────────────────────────
export function PointsSheet({ open, onClose, systemId, who, units, onDone, onRefresh }: { open: boolean; onClose: () => void; systemId: string; who: Who; units: UnitPick; onDone: (d: Done) => void; onRefresh: () => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [quote, setQuote] = useState<{ satang: number; unit: string | null; q: Quote } | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteErr, setQuoteErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsure, setUnsure] = useState(false);
  const seq = useRef(0);
  const satang = amountToSatang(amount);
  const valid = satang > 0;
  const unit = units.unitId;
  // รหัสกันกดซ้ำผูก ระบบ+คน+ยอด+สาขา+แต้มปัจจุบัน+วัน (ยอดต่าง/ผลเปลี่ยน = รายการใหม่ = รหัสใหม่)
  const scope = `earn|${systemId}|${who.id}|${satang}|${unit ?? "-"}|${who.points}|${bkkDay()}|${note.trim()}`;

  useEffect(() => {
    if (!open) {
      setAmount("");
      setNote("");
      setNoteOpen(false);
      setQuote(null);
      setError(null);
      setUnsure(false);
    }
  }, [open]);
  // เปิดแผ่นใหม่แล้วพิมพ์ยอดเดิมที่ยังไม่รู้ผล = บอกทันที (รหัสเดิมยังอยู่)
  useEffect(() => {
    setUnsure(open && valid && intentPending(scope));
  }, [open, valid, scope]);

  // ขอจำนวนแต้ม "ล่วงหน้า" จากเซิร์ฟเวอร์ (หน่วง 350ms) — ล้างผลทันทีเมื่อยอดเปลี่ยน (ผลเก่าใช้กับยอดใหม่ไม่ได้)
  useEffect(() => {
    const my = ++seq.current;
    setQuote(null);
    setQuoteErr(null);
    if (!open || !valid) {
      setQuoting(false);
      return;
    }
    setQuoting(true);
    const h = setTimeout(async () => {
      try {
        const q = await memberApi.quoteEarn(systemId, who.id, satang, unit);
        if (my === seq.current) setQuote({ satang, unit, q });
      } catch (e) {
        if (my === seq.current) setQuoteErr(mbErrorText(e));
      } finally {
        if (my === seq.current) setQuoting(false);
      }
    }, 350);
    return () => clearTimeout(h);
  }, [open, valid, satang, unit, systemId, who.id]);

  // ผลที่แสดงต้องเป็นของยอด+สาขาปัจจุบันเท่านั้น
  const fresh = quote && quote.satang === satang && quote.unit === unit && !quoting ? quote.q : null;
  const pts = fresh?.points ?? 0;
  const rule = fresh ? earnRule(fresh) : null;

  const give = async () => {
    if (busy || !valid) return;
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.earnPurchase(systemId, who.id, satang, unit, note.trim(), intentKey(scope)); // op points.earnPurchase
      intentSettle(scope);
      setUnsure(false);
      const total = r.balanceAfter != null ? ` · ${t("total", { n: fmtNum(r.balanceAfter) })}` : "";
      onDone({ text: (r.capped ? t("givenCapped", { n: fmtNum(r.points) }) : t("givenDone", { n: fmtNum(r.points) })) + total });
      onClose();
    } catch (e) {
      intentSettle(scope, e);
      if (isUnsure(e)) {
        setUnsure(true);
        setError(null);
        onRefresh(); // โหลดยอด/สถานะใหม่ให้เห็นว่ามีผลแล้วหรือยัง
      } else setError(mbErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const mult = rule && rule.tierPoints > 0 ? t("ruleTier", { n: fmtNum(rule.tierPoints) }) : "";
  const ruleLine = rule?.bahtPerPoint ? `${t("ruleRate", { b: fmtRate(rule.bahtPerPoint) })}${mult ? ` · ${mult}` : ""}` : t("ruleBase");
  return (
    <Sheet visible={open} onClose={onClose} testID="member.earn.sheet" fit>
      <KeyboardFrame inSheet bottomInset={insets.bottom}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
          <View style={styles.who}>
            <Avatar name={who.name} size={44} />
            <View style={styles.whoMid}>
              <Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>
                {t("earnTitle", { name: who.name })}
              </Text>
              {who.tier ? <Text style={[styles.sub, { color: c.textDim }]}>{t("tierLine", { tier: who.tier.name })}</Text> : null}
            </View>
          </View>
          {units.show ? <UnitChips testID="member.earn.unit" label={t("unitLabel")} items={units.items} value={units.unitId} onPick={units.setUnit} /> : null}
          <Field testID="member.earn.amount" label={t("amountLabel")} value={amount} onChangeText={(v) => setAmount(fmtAmountInput(v))} placeholder={t("amountPlaceholder")} keyboardType="decimal-pad" autoFocus large />
          <View testID="member.earn.quote" style={styles.quote}>
            {!valid ? (
              <Text style={[styles.sub, { color: c.textDim }]}>{t("enterAmount")}</Text>
            ) : quoteErr ? (
              <Text style={[styles.body16, { color: c.status.fail }]}>{quoteErr}</Text>
            ) : !fresh ? (
              <Text style={[styles.sub, { color: c.textDim }]}>{t("quoting")}</Text>
            ) : (
              <>
                <Text style={[styles.big, { color: c.text }]}>{pts > 0 ? t("youGet", { n: fmtNum(pts) }) : t("zeroPoints")}</Text>
                <Text style={[styles.sub, { color: c.textDim }]}>{ruleLine}</Text>
                {fresh.capped ? <Text testID="member.earn.capped" style={[styles.body16, { color: c.text }]}>{t("cappedHint")}</Text> : null}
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
          <Msg testID="member.earn.error" text={error} tone="bad" />
          {unsure ? <UnsureBox testID="member.earn.unsure" text={t("unsure")} label={t("recheck")} busyLabel={t("rechecking")} busy={busy} onRecheck={() => void give()} /> : null}
          {/* op: points.earnPurchase */}
          <PrimaryButton testID="member.earn.submit" label={busy ? t("giving") : pts > 0 ? t("give", { n: fmtNum(pts) }) : t("earn")} disabled={busy || quoting || !fresh || pts <= 0} onPress={() => void give()} />
        </ScrollView>
      </KeyboardFrame>
    </Sheet>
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

export function StampSheet({ open, onClose, systemId, who, cards, progress, units, onOpenWeb, onDone, onRefresh }: { open: boolean; onClose: () => void; systemId: string; who: Who; cards: StampCard[]; progress: StampProg[]; units: UnitPick; onOpenWeb: () => void; onDone: (d: Done) => void; onRefresh: () => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  // บัตรที่ประทับไม่ได้ในสาขาที่เลือก (unitIds ไม่ว่าง และไม่มีสาขานี้) = ไม่แสดง
  const usable = cards.filter((x) => !units.unitId || x.unitIds.length === 0 || x.unitIds.includes(units.unitId));
  const [idx, setIdx] = useState(0);
  const [w, setW] = useState(0);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsure, setUnsure] = useState(false);
  const pager = useRef<ScrollView>(null);
  useEffect(() => {
    if (open) {
      setError(null);
      return;
    }
    setIdx(0);
    setPin(""); // PIN อยู่ใน state ของแผ่นเท่านั้น — ปิดแผ่น = ล้าง
    setUnsure(false);
  }, [open]);

  const go = (i: number) => {
    const n = Math.max(0, Math.min(usable.length - 1, i));
    setIdx(n);
    setPin("");
    setError(null);
    pager.current?.scrollTo({ x: n * w, animated: true });
  };
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const card = usable[idx];
  const have = (x: StampCard) => progress.find((p) => p.cardId === x.id)?.stamps ?? 0;
  const needPin = !!card?.pinRequired;
  // รหัสกันกดซ้ำ: ระบบ+คน+บัตร+จำนวนตราตอนนี้+สาขา (ไม่รวม PIN — กรอก PIN ใหม่ใช้รหัสเดิมได้ตามคู่มือ)
  const scope = card ? `stamp|${systemId}|${who.id}|${card.id}|${have(card)}|${units.unitId ?? "-"}` : "";
  useEffect(() => {
    setUnsure(open && !!scope && intentPending(scope));
  }, [open, scope]);

  const stamp = async () => {
    if (!card || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.stampAdd(systemId, who.id, card.id, needPin ? pin : null, units.unitId, intentKey(scope)); // op stamps.add
      intentSettle(scope);
      setUnsure(false);
      setPin("");
      const shown = Math.min(r.stamps, card.slots);
      // ย้อนกลับได้เฉพาะเมื่อเซิร์ฟเวอร์บอก undoUntil (ครบใบ = null: รางวัลจ่ายแล้ว ย้อนไม่ได้)
      const until = r.undoUntil ? new Date(r.undoUntil).getTime() : NaN;
      const undo = !r.completed && r.eventId && Number.isFinite(until) && until > Date.now() ? { eventId: r.eventId, until } : undefined;
      onDone(r.completed ? { text: t("stampedFull", { slots: card.slots }) } : { text: t("stamped", { n: shown, slots: card.slots }), undo });
      onClose();
    } catch (e) {
      intentSettle(scope, e);
      if (isUnsure(e)) {
        setUnsure(true);
        onRefresh();
      } else {
        if (e instanceof MemberApiError && (e.hint === "pin_incorrect" || e.hint === "pin_required")) setPin(""); // รหัสผิด = ล้างช่องให้กรอกใหม่
        setError(mbErrorText(e));
      }
    } finally {
      setBusy(false);
    }
  };

  const ruleText = (x: StampCard) => (x.rewardPoints ? t("stampRulePoints", { slots: x.slots, pts: fmtNum(x.rewardPoints) }) : t("stampRule", { slots: x.slots }));
  return (
    <Sheet visible={open} onClose={onClose} testID="member.stamp.sheet" fit>
      <KeyboardFrame inSheet bottomInset={insets.bottom}>
        <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={styles.body}>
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
          {units.show ? <UnitChips testID="member.stamp.unit" label={t("unitLabel")} items={units.items} value={units.unitId} onPick={(id) => (units.setUnit(id), setIdx(0), setPin(""))} /> : null}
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
                  showsHorizontalScrollIndicator={false}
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
                      <Text style={[styles.h2, { color: c.text }]}>{x.name}</Text>
                      <Text style={[styles.sub, { color: c.textDim }]}>{t("stampHave", { n: have(x) })} · {ruleText(x)}</Text>
                      <Dots slots={x.slots} filled={have(x)} />
                    </View>
                  ))}
                </ScrollView>
              </View>
              {usable.length > 1 ? (
                <>
                  <View style={styles.chips}>
                    {usable.map((x, i) => (
                      <Pressable key={x.id} testID={`member.stamp.pick.${i}`} onPress={() => go(i)} accessibilityRole="button" accessibilityState={{ selected: i === idx }} style={[styles.pick, { backgroundColor: i === idx ? c.accent : c.chip.bg }]}>
                        <Text style={[styles.pickT, { color: i === idx ? c.onAccent : c.chip.fg }]} numberOfLines={1}>
                          {x.name}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <Text style={[styles.note, { color: c.textDim }]}>{t("stampPickHint")}</Text>
                </>
              ) : null}
              {needPin ? <Field testID="member.stamp.pin" label={t("stampPin")} value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" secure maxLength={6} hint={t("stampPinHint")} /> : null}
              <Msg testID="member.stamp.error" text={error} tone="bad" />
              {unsure ? <UnsureBox testID="member.stamp.unsure" text={t("unsure")} label={t("recheck")} busyLabel={t("rechecking")} busy={busy} onRecheck={() => void stamp()} /> : null}
              {/* op: stamps.add — ส่งเมื่อกดปุ่มเท่านั้น (PIN 4–6 หลัก ไม่ส่งอัตโนมัติ) */}
              <PrimaryButton testID="member.stamp.submit" label={busy ? t("stamping") : t("stampOne")} disabled={busy || !card || (needPin && pin.length < 4)} onPress={() => void stamp()} />
            </>
          )}
        </ScrollView>
      </KeyboardFrame>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 24 },
  who: { flexDirection: "row", alignItems: "center", gap: 12 },
  whoMid: { flex: 1, minWidth: 0 },
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700" },
  sub: { fontSize: type.sub, lineHeight: 20 }, // บรรทัดรองเท่านั้น
  body16: { fontSize: type.body, lineHeight: 22 },
  big: { fontSize: 28, lineHeight: 36, fontWeight: "700" },
  quote: { gap: 4, minHeight: 64, justifyContent: "center", alignItems: "flex-start" },
  link: { minHeight: 44, justifyContent: "center" },
  linkT: { fontSize: type.body },
  page: { gap: 10, paddingVertical: 4 },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 6 },
  dot: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  dotN: { fontSize: 16, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pick: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center", maxWidth: "100%" },
  pickT: { fontSize: 16, fontWeight: "600" },
  note: { fontSize: type.sub, lineHeight: 20 },
});
