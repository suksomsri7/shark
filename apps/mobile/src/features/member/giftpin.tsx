// ออก PIN ใหม่ของบัตรของขวัญ (M5b · ชั้น 4) — แผ่นยืนยัน + เหตุผล → เลขบัตร + PIN ครั้งเดียว · ใช้จากแผ่นขาย (PIN ไม่ได้แสดง) · จอดูยอด · สิทธิ์ของสมาชิก
// ปุ่ม → คำสั่ง: ยืนยัน=giftcards.pin.reissue (ปุ่มเข้าแผ่นนี้แสดงเฉพาะ can.reissuePin)
// 🔴 PIN: อยู่ใน state `made` ของแผ่นนี้ที่เดียว ล้างเมื่อปิด · ไม่เข้า pin store / ที่เก็บในเครื่อง / แคช / console / พารามิเตอร์ของจอ (กติกาเดียวกับแผ่นขาย)
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PrimaryButton } from "@/src/components/airy";
import { MbSheet } from "@/src/components/member/sheetLayer";
import { Field, GhostButton, Msg, PickChips, UnsureBox } from "@/src/components/member/parts";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { isDenied, isNotFound, isUnsure, mbErrorText, memberApi, pinClear, pinGet, pinMine, pinOpen, pinOwnerId, pinSettle, recheckText, type GiftSecret, type Pinned } from "./api";
import { Frame } from "./sheets";
import { useMbT } from "./strings";

/** ref = giftCardId (หรือเลขเต็มเมื่อพิมพ์เลขเองที่จอดูยอด) · masked = เลขที่แสดง */
export type PinCard = { ref: string; masked: string };
type Body = { reason: string };
const MIN_REASON = 5; // เท่ากับที่เซิร์ฟเวอร์บังคับ (5–300)
const stay = () => undefined; // ระหว่างรอผล: ปุ่มย้อน/พื้นหลังไม่ปิดแผ่นและไม่ออกจากจอ

/** เลขบัตร + PIN ที่ต้องจดให้ลูกค้า · คำตอบซ้ำไม่มีทั้งคู่ = เลขปิดบังอย่างเดียว */
export function GiftSecretView({ secret, testID }: { secret: GiftSecret; testID: string }) {
  const { c } = useTheme();
  const t = useMbT();
  return (
    <View testID={`${testID}.result`} style={[styles.secret, { backgroundColor: c.chip.bg }]}>
      <Text style={[styles.body, { color: c.textDim }]}>{t("giftNumber")}</Text>
      <Text testID={`${testID}.number`} selectable style={[styles.number, { color: c.text }]}>{secret.cardNumber ?? secret.numberMasked}</Text>
      {secret.pin ? (
        <>
          <Text style={[styles.body, { color: c.textDim }]}>{t("giftPin")}</Text>
          <Text testID={`${testID}.pin`} style={[styles.pin, { color: c.text }]}>{secret.pin}</Text>
        </>
      ) : null}
    </View>
  );
}

export function PinSheet({ systemId, card, firstReason = "", onClose, onDone, onLock }: { systemId: string; card: PinCard; firstReason?: string; /** ปิดโดยยังไม่ได้ PIN */ onClose: () => void; /** จด PIN แล้วปิด */ onDone: () => void; onLock: (v: boolean) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState(firstReason);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const [made, setMade] = useState<GiftSecret | null>(null); // 🔴 PIN อยู่ที่นี่ที่เดียว
  const [hold, setHold] = useState(false);
  const scope = `gcpin|${systemId}|${card.ref}`;
  const [pend, setPend] = useState<Pinned<Body> | null>(() => pinGet<Body>(scope));
  useEffect(() => setPend(pinGet<Body>(scope)), [scope, pinOwnerId()]); // eslint-disable-line react-hooks/exhaustive-deps
  const locked = busy || !!made;
  useEffect(() => {
    onLock(locked);
    return () => onLock(false);
  }, [locked, onLock]);
  const why = reason.trim();

  const issue = async () => {
    if (busy) return;
    const recheck = !!pend;
    if (recheck && !pinGet(scope)) return setPend(null);
    if (!recheck && why.length < MIN_REASON) return;
    const p = pinGet<Body>(scope) ?? pinOpen<Body>(scope, { reason: why });
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.giftPinReissue(systemId, card.ref, p.body.reason, p.key); // op giftcards.pin.reissue
      if (!pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดง PIN ให้คนอื่น
      pinClear(scope);
      setPend(null);
      setStuck(false);
      if (r.pin) return setMade(r);
      // คำตอบซ้ำ: ออกไปแล้วแต่ PIN ไม่ได้แสดง ⇒ คนกดยืนยันใหม่ (รหัสใหม่) เพื่อออกอีกตัว
      setReason(p.body.reason);
      setError(t("giftPinAgain"));
    } catch (e) {
      if (!pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        setPend(p);
        setStuck(recheck);
        if (!isUnsure(e)) setError(recheckText(e));
      } else {
        setPend(null);
        setStuck(false);
        setError(isNotFound(e) ? t("giftPinGone") : isDenied(e) ? t("giftPinDenied") : mbErrorText(e));
      }
    } finally {
      setBusy(false);
    }
  };
  const settled = () => {
    pinClear(scope);
    setPend(null);
    setStuck(false);
    setError(null);
  };

  if (made) {
    return (
      <MbSheet visible onClose={() => setHold(true)} testID="member.pin.sheet">
        <Frame
          bottomInset={insets.bottom}
          head={<Text style={[styles.h2, { color: c.text }]}>{t("giftPinNewDone")}</Text>}
          foot={
            <>
              <Msg testID="member.pin.hold" text={hold ? t("giftPinHold") : null} tone="bad" />
              <PrimaryButton testID="member.pin.close" label={t("giftPinClose")} onPress={() => (setMade(null), onDone())} />
            </>
          }
        >
          <GiftSecretView testID="member.pin" secret={made} />
          <Msg testID="member.pin.once" text={t("giftPinOnce")} tone="bad" />
        </Frame>
      </MbSheet>
    );
  }

  const quick = [
    { id: "none", name: t("giftPinWhyNone") },
    { id: "lost", name: t("giftPinWhyLost") },
  ];
  return (
    <MbSheet visible onClose={busy ? stay : onClose} testID="member.pin.sheet">
      <Frame
        bottomInset={insets.bottom}
        head={
          <View>
            <Text style={[styles.h2, { color: c.text }]}>{t("giftPinNew")}</Text>
            {card.masked ? <Text style={[styles.body, { color: c.textDim }]}>{card.masked}</Text> : null}
          </View>
        }
        foot={
          <>
            <Msg testID="member.pin.error" text={error} tone="bad" />
            {pend ? (
              <>
                <UnsureBox testID="member.pin.unsure" text={t("unsure")} stuckText={t("stuckHint")} stuck={stuck} fact={stuck ? t("factGiftPin") : null} doneLabel={t("doneClose")} retryLabel={t("retryNew")} busy={busy} onDone={() => (settled(), onClose())} onRetry={settled} />
                <PrimaryButton testID="member.pin.recheck" label={busy ? t("rechecking") : t("recheck")} disabled={busy} onPress={() => void issue()} />
              </>
            ) : (
              <>
                <GhostButton testID="member.pin.cancel" label={t("giftPinCancel")} disabled={busy} onPress={onClose} />
                {/* op: giftcards.pin.reissue */}
                <PrimaryButton testID="member.pin.submit" label={busy ? t("giftPinDoing") : why.length < MIN_REASON ? t("giftPinWhyFirst") : t("giftPinDo")} disabled={busy || why.length < MIN_REASON} onPress={() => void issue()} />
              </>
            )}
          </>
        }
      >
        {pend ? (
          <Text testID="member.pin.pending" style={[styles.body, { color: c.text }]}>{t("pendGiftPin")}</Text>
        ) : (
          <>
            <Msg testID="member.pin.warn" text={t("giftPinWarn")} />
            <Field testID="member.pin.reason" label={t("giftPinWhy")} value={reason} onChangeText={setReason} placeholder={t("giftPinWhyPh")} maxLength={300} />
            <PickChips testID="member.pin.quick" items={quick} value={quick.find((q) => q.name === why)?.id ?? null} onPick={(id) => setReason(quick.find((q) => q.id === id)!.name)} />
          </>
        )}
      </Frame>
    </MbSheet>
  );
}

const styles = StyleSheet.create({
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 22 },
  secret: { borderRadius: 18, padding: 18, gap: 4, alignItems: "center" },
  number: { fontSize: 28, lineHeight: 36, fontWeight: "700", letterSpacing: 1 },
  pin: { fontSize: 44, lineHeight: 54, fontWeight: "700", letterSpacing: 10 },
});
