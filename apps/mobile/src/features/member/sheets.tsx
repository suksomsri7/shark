// แผ่นล่างของจอสมาชิกรายคน (ใช้ Sheet กลาง): ให้แต้ม (points.quoteEarn → points.credit) · ประทับตรา (stamps.add)
// ผลตอบรับอยู่ในจอ (ห้าม Alert) · รหัสกันกดซ้ำผูกกับเนื้อรายการ: ลองใหม่ของการกดเดิมใช้คีย์เดิม
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, PrimaryButton, Sheet } from "@/src/components/airy";
import { KeyboardFrame } from "@/src/components/lekaa/core";
import { Avatar, Field, GhostButton, Msg } from "@/src/components/member/parts";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, mbErrorText, memberApi, newKey, type Quote, type StampCard, type StampProg } from "./api";
import { useMbT } from "./strings";
import { fmtNum, tierLine } from "./util";

export type Who = { id: string; name: string; tier: { name: string } | null; points: number };
export type Done = { text: string; bad?: boolean; undo?: { eventId: string } };

// ───────────────────────── ให้แต้ม ─────────────────────────
export function PointsSheet({ open, onClose, systemId, who, onDone }: { open: boolean; onClose: () => void; systemId: string; who: Who; onDone: (d: Done) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [noteOpen, setNoteOpen] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sent = useRef<{ sig: string; key: string } | null>(null);
  const seq = useRef(0);
  const baht = Number(amount.replace(/,/g, ""));
  const valid = Number.isFinite(baht) && baht > 0;

  useEffect(() => {
    if (open) {
      setError(null);
      return;
    }
    setAmount("");
    setNote("");
    setNoteOpen(false);
    setQuote(null);
    sent.current = null;
  }, [open]);

  // ขอจำนวนแต้มจากเซิร์ฟเวอร์ (หน่วง 350ms) — ห้ามคิดสูตรในแอป
  useEffect(() => {
    if (!open || !valid) {
      setQuote(null);
      setQuoting(false);
      return;
    }
    const my = ++seq.current;
    setQuoting(true);
    const h = setTimeout(async () => {
      try {
        const q = await memberApi.quoteEarn(systemId, who.id, baht);
        if (my !== seq.current) return;
        setQuote(q);
        setError(null);
      } catch (e) {
        if (my !== seq.current) return;
        setQuote(null);
        setError(mbErrorText(e));
      } finally {
        if (my === seq.current) setQuoting(false);
      }
    }, 350);
    return () => clearTimeout(h);
  }, [open, valid, baht, systemId, who.id]);

  const pts = quote?.points ?? 0;
  const reason = note.trim() || t("earnReason", { amt: fmtNum(baht) });
  const give = async () => {
    if (busy || !quote || pts <= 0) return;
    const sig = `${pts}|${reason}`;
    if (sent.current?.sig !== sig) sent.current = { sig, key: newKey() };
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.credit(systemId, who.id, pts, reason, sent.current.key); // op points.credit
      sent.current = null;
      onDone({ text: r.pending ? t("givenPending") : r.balance != null ? t("givenDone", { n: fmtNum(pts), total: fmtNum(r.balance) }) : t("givenDoneNoTotal", { n: fmtNum(pts) }) });
      onClose();
    } catch (e) {
      setError(mbErrorText(e));
    } finally {
      setBusy(false);
    }
  };

  const rules = quote?.breakdown.map((b) => b.note).filter((x): x is string => !!x).slice(0, 2).join(" · ");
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
          <Field testID="member.earn.amount" label={t("amountLabel")} value={amount} onChangeText={setAmount} placeholder={t("amountPlaceholder")} keyboardType="decimal-pad" autoFocus large />
          <View testID="member.earn.quote" style={styles.quote}>
            {!valid ? (
              <Text style={[styles.sub, { color: c.textDim }]}>{t("enterAmount")}</Text>
            ) : quoting && !quote ? (
              <Text style={[styles.sub, { color: c.textDim }]}>{t("quoting")}</Text>
            ) : quote ? (
              <>
                <Text style={[styles.big, { color: c.text }]}>{pts > 0 ? t("youGet", { n: fmtNum(pts) }) : t("zeroPoints")}</Text>
                <Text style={[styles.sub, { color: c.textDim }]}>{rules || t("ruleBase")}</Text>
                {pts > 0 ? <Text style={[styles.sub, { color: c.textDim }]}>{t("afterTotal", { n: fmtNum(who.points + pts) })}</Text> : null}
              </>
            ) : null}
          </View>
          {noteOpen ? (
            <Field testID="member.earn.note" value={note} onChangeText={setNote} placeholder={t("notePlaceholder")} maxLength={200} />
          ) : (
            <Pressable testID="member.earn.note-toggle" onPress={() => setNoteOpen(true)} accessibilityRole="button" style={styles.link}>
              <Text style={[styles.linkT, { color: c.textDim }]}>{t("addNote")} ›</Text>
            </Pressable>
          )}
          <Msg testID="member.earn.error" text={error} tone="bad" />
          {/* op: points.credit */}
          <PrimaryButton testID="member.earn.submit" label={busy ? t("giving") : pts > 0 ? t("give", { n: fmtNum(pts) }) : t("earn")} disabled={busy || pts <= 0} onPress={() => void give()} />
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

export function StampSheet({ open, onClose, systemId, who, cards, progress, onOpenWeb, onDone }: { open: boolean; onClose: () => void; systemId: string; who: Who; cards: StampCard[]; progress: StampProg[]; onOpenWeb: () => void; onDone: (d: Done) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const usable = cards;
  const [idx, setIdx] = useState(0);
  const [w, setW] = useState(0);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pager = useRef<ScrollView>(null);
  const sent = useRef<{ sig: string; key: string } | null>(null);
  useEffect(() => {
    if (open) {
      setError(null);
      return;
    }
    setIdx(0);
    setPin("");
    sent.current = null;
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

  const stamp = async () => {
    if (!card || busy) return;
    const sig = `${card.id}|${have(card)}|${pin}`;
    if (sent.current?.sig !== sig) sent.current = { sig, key: newKey() };
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.stampAdd(systemId, who.id, card.id, needPin ? pin : null, sent.current.key); // op stamps.add
      sent.current = null;
      const shown = Math.min(r.stamps, card.slots);
      // บัตรครบแล้วรางวัลจ่ายไปแล้ว (stamps.void ไม่ดึงรางวัลคืน) ⇒ ไม่เสนอ "ย้อนกลับ" เพื่อไม่ให้ตราและรางวัลไม่ตรงกัน
      onDone(r.completed ? { text: t("stampedFull", { slots: card.slots }) } : { text: t("stamped", { n: shown, slots: card.slots }), undo: { eventId: r.eventId } });
      onClose();
    } catch (e) {
      if (e instanceof MemberApiError && e.hint === "pin_incorrect") setPin(""); // รหัสผิด = ล้างช่องให้กรอกใหม่
      setError(mbErrorText(e));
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
              {needPin ? <Field testID="member.stamp.pin" label={t("stampPin")} value={pin} onChangeText={(v) => setPin(v.replace(/\D/g, "").slice(0, 4))} keyboardType="number-pad" secure maxLength={4} hint={t("stampPinHint")} /> : null}
              <Msg testID="member.stamp.error" text={error} tone="bad" />
              {/* op: stamps.add */}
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
  sub: { fontSize: 15, lineHeight: 21 },
  big: { fontSize: 28, lineHeight: 36, fontWeight: "700" },
  quote: { gap: 4, minHeight: 64, justifyContent: "center", alignItems: "flex-start" },
  link: { minHeight: 44, justifyContent: "center" },
  linkT: { fontSize: 16 },
  page: { gap: 10, paddingVertical: 4 },
  dots: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingTop: 6 },
  dot: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  dotN: { fontSize: 16, fontWeight: "600" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pick: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: "center", maxWidth: "100%" },
  pickT: { fontSize: 16, fontWeight: "600" },
  note: { fontSize: 14, lineHeight: 20 },
});
