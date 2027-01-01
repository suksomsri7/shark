// บัตรของขวัญ (M5b) — มติ Q5=B: ไม่มีรายการบัตรทั้งร้าน ทำงานด้วยเลขบัตร · Q2=A: ไม่มีตัดยอดในแอป (จ่ายที่หน้าขาย)
// ปุ่ม → คำสั่ง: โหลดจอ=giftcards.settings.get (+members.brief เมื่อขายให้สมาชิก) · ดูยอด=giftcards.balance · ขาย=giftcards.sell · เติม=giftcards.reload · ออก PIN ใหม่=giftcards.pin.reissue (giftpin.tsx)
// 🔴 PIN: อยู่ใน state `sold` ของแผ่นขายที่เดียว ล้างเมื่อปิด · ไม่เข้า pin store / ที่เก็บในเครื่อง / แคช / console / พารามิเตอร์ของจอ
//    ระหว่างรอผลและตอน PIN แสดงอยู่ แตะพื้นหลัง/ปุ่มย้อนไม่ปิดแผ่น — ปิดได้จากปุ่ม "จดให้ลูกค้าแล้ว ปิด" เท่านั้น
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Glass, IconBtn, LoadError, Loading, PrimaryButton } from "@/src/components/airy";
import { MbSheet, SheetOut, type useSheetSlot } from "@/src/components/member/sheetLayer";
import { Empty, Facts, Field, GhostButton, MbTopBar, Msg, PickChips, Row, TapGuard, Toast, UnitBlock, UnsureBox, useUnitNudge } from "@/src/components/member/parts";
import { useOpenAsWeb } from "@/src/components/secretary/openSystem";
import { Text } from "@/src/components/ui/text";
import { useTheme } from "@/src/theme/index";
import { MemberApiError, giftNumberOf, isHidden, isNotFound, isUnsure, maskGift, mbErrorText, memberApi, missingField, pinClear, pinGet, pinMine, pinOpen, pinOwnerId, pinSettle, recheckText, type GiftCardInfo, type GiftReloadBody, type GiftSellBody, type GiftShop, type GiftSold, type PayType, type Pinned } from "./api";
import { GiftSecretView, PinSheet, type PinCard } from "./giftpin";
import { Frame } from "./sheets";
import { useMbT } from "./strings";
import { amountToSatang, fmtAmountInput, fmtMoney, useDay, useMemberSystem, useUnits, type UnitPick } from "./util";

const NO_SHOP: GiftShop = { enabled: false, reloadable: false, posReady: false, denominations: [], canSell: false, canReissuePin: false };
const PAYS: PayType[] = ["CASH", "TRANSFER", "PROMPTPAY"];
const STATUS = { ACTIVE: "giftActive", DEPLETED: "giftEmpty", EXPIRED: "giftExpired", SUSPENDED: "giftFrozen" } as const;
/** ระหว่างรอผล: แตะพื้นหลัง/ปุ่มย้อนของเครื่องไม่ทำอะไร (ส่งเป็นฟังก์ชัน ไม่ใช่ undefined — ไม่งั้นปุ่มย้อน Android ออกจากจอ) */
const stay = () => undefined;
type Buyer = { id: string; name: string };

export function GiftCards({ sys, customerId, openSell, pinCard, auto: first, wide, slot, onBack, onLock, onHold }: { /** แท็บเล็ต: ที่วาดแผ่นเหนือทั้งจอ (SheetLayer) */ slot?: ReturnType<typeof useSheetSlot>; sys?: string; customerId?: string; openSell: boolean; /** เปิดมาเพื่อออก PIN ใหม่ให้บัตรใบนี้ (จากสิทธิ์ของสมาชิก) — ปิดแผ่นแล้วกลับจอเดิม */ pinCard?: PinCard; /** จอนี้ยังไม่เคยเปิดแผ่น (จอถูกสร้างใหม่ห้ามเปิดแผ่นขาย/ออก PIN ซ้ำเอง) */ auto: boolean; wide: boolean; onBack: () => void; onLock: (v: boolean) => void; /** มีแผ่น/แถบแจ้งผลค้างอยู่ = ห้ามจัดโครงจอใหม่ (useHeldWide) */ onHold: (v: boolean, /** งานค้างจริง (แผ่น/PIN — ไม่นับแถบแจ้งผล) */ work: boolean) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const day = useDay();
  // จอนี้เป็นของร้านเดียว: หาระบบเจอแล้วใช้ใบนั้นตลอด (สลับร้าน = ห้ามไปหาใบของร้านใหม่ — จอจะกลับไป "กำลังโหลด" แล้ว PIN ที่แสดงอยู่หาย)
  const own = useRef(sys);
  const s = useMemberSystem(own.current);
  if (s.systemId) own.current ??= s.systemId;
  const systemId = s.systemId;
  const openWeb = useOpenAsWeb(systemId);
  const units = useUnits(systemId);
  const [shop, setShop] = useState<GiftShop | null>(null);
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [menu, setMenu] = useState(false);
  const [text, setText] = useState("");
  const [card, setCard] = useState<(GiftCardInfo & { number: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"sell" | "reload" | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [pin, setPin] = useState<PinCard | null>(null);
  // แถบแจ้งผลมียอดเงิน: ค้างไว้แล้วจะขัดกับยอดใหม่บนจอ (6 วินาทีเท่าจอสมาชิก)
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(h);
  }, [toast]);
  const work = !!sheet || !!pin;
  const hold = work || !!toast;
  useEffect(() => {
    onHold(hold, work);
    return () => onHold(false, false);
  }, [hold, work, onHold]);
  const auto = useRef(first && openSell);
  const autoPin = useRef((first && pinCard) || null);
  const checkSeq = useRef(0);

  const load = useCallback(async () => {
    if (!systemId) return;
    setError(null);
    try {
      const [g, who] = await Promise.all([
        // ไม่มีสิทธิ์/ยังไม่เปิดให้แอป = ดูยอดได้อย่างเดียว ไม่ใช่จอพัง
        memberApi.giftShop(systemId).catch((e) => (isHidden(e) ? NO_SHOP : Promise.reject(e))), // op giftcards.settings.get
        customerId ? memberApi.brief(systemId, [customerId]) : Promise.resolve([]), // op members.brief
      ]);
      const b = who[0] ? { id: who[0].id, name: who[0].name } : null;
      if (customerId && !b) throw new MemberApiError(404, "not_found"); // ห้ามขายเป็นบัตรไม่มีเจ้าของแทนเงียบ ๆ
      setShop(g);
      setBuyer(b);
      if (auto.current && g.canSell && g.enabled && g.posReady && b) setSheet("sell");
      auto.current = false;
      if (autoPin.current) g.canReissuePin ? setPin(autoPin.current) : setMsg(t("giftPinDenied"));
      autoPin.current = null;
    } catch (e) {
      setError(e);
    }
  }, [systemId, customerId, t]);
  useEffect(() => {
    void load();
  }, [load]);

  const check = async (number: string, quiet = false): Promise<GiftCardInfo | null> => {
    if (!systemId || !number) return null;
    const my = ++checkSeq.current; // ถูกการดูยอดที่ใหม่กว่าแทน = ไม่ขึ้นจอ และไม่นับเป็นยอดล่าสุด
    if (!quiet) (setBusy(true), setMsg(null), setCard(null), setToast(null));
    try {
      const r = await memberApi.giftBalance(systemId, number); // op giftcards.balance
      if (my !== checkSeq.current) return null;
      if (r) setCard({ ...r, number });
      else if (!quiet) setMsg(t("giftNotFound"));
      return r;
    } catch (e) {
      if (!quiet && my === checkSeq.current) setMsg(isNotFound(e) ? t("giftNotFound") : mbErrorText(e));
      return null;
    } finally {
      if (!quiet) setBusy(false);
    }
  };

  const bar = <MbTopBar testID="member.gift" title={t("giftTitle")} wide={wide} onBack={onBack} backLabel={t("back")} right={systemId ? <IconBtn testID="member.gift.menu" icon="more-horizontal" label={t("menu")} onPress={() => setMenu((v) => !v)} /> : undefined} />;
  if (s.loading || (systemId && !shop && !error)) return <View style={styles.fill}>{bar}<Loading testID="member.gift.loading" label={t("loading")} /></View>;
  if (!systemId || error || !shop)
    return (
      <View style={styles.fill}>
        {bar}
        <View style={styles.pad}>
          {!systemId && !s.error ? <Empty testID="member.gift.no-system" title={t("noSystem")} sub={t("noSystemSub")} /> : <LoadError testID="member.gift.load-error" denied={isHidden(error)} message={mbErrorText(error ?? s.error)} onRetry={() => (error ? void load() : s.reload())} />}
        </View>
      </View>
    );

  const canSell = shop.canSell && shop.enabled && shop.posReady;
  const canReload = !!card && shop.canSell && shop.posReady && card.reloadable;
  const why = shop.canSell ? (!shop.enabled ? t("giftOff") : !shop.posReady ? t("giftNoPos") : null) : null;
  const typed = giftNumberOf(text);
  const fresh = !!card && card.number === typed; // แก้เลขในช่อง = ทิ้งยอดเดิม · พิมพ์เลขเดิมกลับมาต้องดูยอดใหม่ (ยอดอาจถูกใช้ที่หน้าขายไปแล้ว)
  const canPin = !!card && shop.canReissuePin && (card.status === "ACTIVE" || card.status === "DEPLETED"); // ระงับ/หมดอายุ = เซิร์ฟเวอร์ไม่ออก PIN ให้
  const sellLabel = t("giftSellNew");
  const sheets = (
    <>
      {sheet === "sell" ? <SellSheet systemId={systemId} shop={shop} buyer={buyer} units={units} onLock={onLock} onClose={() => (setSheet(null), customerId && openSell && onBack())} /> : null}
      {pin ? <PinSheet systemId={systemId} card={pin} onLock={onLock} onClose={() => (setPin(null), pinCard && onBack())} onDone={() => (setPin(null), pinCard && onBack())} /> : null}
      {sheet === "reload" && card ? (
        <ReloadSheet
          systemId={systemId}
          shop={shop}
          card={card}
          units={units}
          onClose={() => setSheet(null)}
          onRefresh={async () => !!(await check(card.number, true))}
          onDone={(x) => {
            setSheet(null);
            setToast(x);
            void check(card.number, true);
          }}
        />
      ) : null}
    </>
  );
  return (
    <View style={styles.fill}>
      {bar}
      {menu ? (
        <View style={[styles.menuWrap, wide && styles.menuWide]}>
          <Glass pad={false} style={styles.menu}>
            <Row first chevron={false} testID={openWeb.testID} title={openWeb.label} onPress={() => (setMenu(false), openWeb.open())} />
          </Glass>
        </View>
      ) : null}
      <View style={[styles.fill, wide && styles.col]}>
        <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Field testID="member.gift.number" label={t("giftNumber")} value={text} onChangeText={(v) => (setText(v), setMsg(null), card && giftNumberOf(v) !== card.number && setCard(null))} placeholder={t("giftNumberPh")} maxLength={20} />
          {typed && !fresh ? <GhostButton testID="member.gift.check" label={busy ? t("giftChecking") : t("giftCheck")} icon="search" disabled={busy} onPress={() => void check(typed)} /> : null}
          <Msg testID="member.gift.msg" text={msg} tone="bad" />
          {fresh && card ? (
            <>
              <Facts testID="member.gift.card" rows={[{ k: t("giftLeft"), v: fmtMoney(card.balanceSatang), big: true }, { k: card.numberMasked, v: card.status in STATUS ? t(STATUS[card.status as keyof typeof STATUS]) : card.status }, { k: t("expiryLabel"), v: card.expiresAt ? day(card.expiresAt) : t("noExpiry") }]} />
              {card.status === "ACTIVE" ? <Msg testID="member.gift.where" text={`${t("useAtPos")}\n${t("giftAtPosSub")}`} /> : null}
              {shop.canSell && !card.reloadable ? <Text testID="member.gift.no-reload" style={[styles.hint, { color: c.textDim }]}>{t("giftNoReload")}</Text> : null}
              {canPin ? <GhostButton testID="member.gift.pin" label={t("giftPinNew")} icon="key" onPress={() => setPin({ ref: card.number, masked: card.numberMasked })} /> : null}
            </>
          ) : !typed ? (
            <Text style={[styles.hint, { color: c.textDim }]}>{t("giftHint")}</Text>
          ) : null}
          <Msg testID="member.gift.why" text={why} />
        </ScrollView>
        {canSell || (fresh && canReload) ? (
          <View style={styles.foot}>
            {fresh && canReload ? (
              <>
                {canSell ? <GhostButton testID="member.gift.sell" label={sellLabel} icon="gift" onPress={() => setSheet("sell")} /> : null}
                <PrimaryButton testID="member.gift.reload" label={t("giftReload")} onPress={() => setSheet("reload")} />
              </>
            ) : (
              <PrimaryButton testID="member.gift.sell" label={sellLabel} onPress={() => setSheet("sell")} />
            )}
          </View>
        ) : null}
        {toast ? <Toast testID="member.gift.toast" text={toast} onClose={() => setToast(null)} closeLabel={t("close")} bottom={170} wide={wide} /> : null}
      </View>
      {slot ? <SheetOut slot={slot}>{sheets}</SheetOut> : sheets}
    </View>
  );
}

/** ช่องที่ขาย/เติมใช้ร่วมกัน: สาขา · ยอด (+ ยอดที่ร้านตั้งไว้) · วิธีรับเงิน */
function MoneyFields({ id, label, shop, units, hot, amount, setAmount, pay, setPay, children }: { id: string; label: string; shop: GiftShop; units: UnitPick; hot: boolean; amount: string; setAmount: (v: string) => void; pay: PayType; setPay: (v: PayType) => void; children?: React.ReactNode }) {
  const t = useMbT();
  const sat = amountToSatang(amount);
  const presets = shop.denominations.slice(0, 8).map((n) => ({ id: String(n), name: fmtMoney(n) }));
  return (
    <>
      <UnitBlock testID={`${id}.unit`} units={units} label={t("unitLabel")} failText={t("unitsFail")} retryLabel={t("retry")} hot={hot} hotLabel={t("pickUnitDo")} />
      <Field testID={`${id}.amount`} label={label} value={amount} onChangeText={(v) => setAmount(fmtAmountInput(v))} placeholder="0" keyboardType="decimal-pad" large />
      {presets.length > 0 ? <PickChips testID={`${id}.preset`} items={presets} value={String(sat)} onPick={(n) => setAmount(fmtAmountInput(String(Number(n) / 100)))} /> : null}
      {children}
      <PickChips testID={`${id}.pay`} label={t("payHow")} items={PAYS.map((p) => ({ id: p, name: t(`pay${p}`) }))} value={pay} onPick={setPay} />
    </>
  );
}

// ───────────────────────── ขายใบใหม่ ─────────────────────────
function SellSheet({ systemId, shop, buyer, units, onClose, onLock }: { systemId: string; shop: GiftShop; buyer: Buyer | null; units: UnitPick; onClose: () => void; onLock: (v: boolean) => void }) {
  const { c } = useTheme();
  const t = useMbT();
  const day = useDay();
  const insets = useSafeAreaInsets();
  const un = useUnitNudge();
  const [amount, setAmount] = useState("");
  const [pay, setPay] = useState<PayType>("CASH");
  const [forOther, setForOther] = useState(false);
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const [sold, setSold] = useState<(GiftSold & { satang: number }) | null>(null); // 🔴 PIN อยู่ที่นี่ที่เดียว
  const [renew, setRenew] = useState(false); // ออก PIN ใหม่แทนใบที่ PIN ไม่ได้แสดง
  const [hold, setHold] = useState(false); // พยายามปิดทั้งที่ PIN ยังแสดงอยู่
  const scope = `gcsell|${systemId}|${buyer?.id ?? "-"}`;
  const [pend, setPend] = useState<Pinned<GiftSellBody> | null>(() => pinGet<GiftSellBody>(scope));
  useEffect(() => setPend(pinGet<GiftSellBody>(scope)), [scope, pinOwnerId()]); // eslint-disable-line react-hooks/exhaustive-deps
  const locked = busy || !!sold;
  useEffect(() => {
    onLock(locked);
    return () => onLock(false);
  }, [locked, onLock]);
  const satang = amountToSatang(amount);

  const sell = async () => {
    if (busy) return;
    const recheck = !!pend;
    if (recheck && !pinGet(scope)) return setPend(null);
    if (!recheck && (satang <= 0 || units.blocked || !units.unitId)) return;
    const p = pinGet<GiftSellBody>(scope) ?? pinOpen<GiftSellBody>(scope, { satang, pay, unitId: units.unitId!, buyerId: buyer?.id ?? null, forOther, otherName: forOther ? name.trim() : "" });
    setBusy(true);
    setError(null);
    try {
      const r = await memberApi.giftSell(systemId, p.body, p.key); // op giftcards.sell
      if (!pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      setPend(null);
      setSold({ ...r, satang: p.body.satang });
    } catch (e) {
      if (!pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        setPend(p);
        setStuck(recheck);
        if (!isUnsure(e)) setError(recheckText(e));
      } else {
        setPend(null);
        setStuck(false);
        setConfirm(false);
        if (missingField(e, "unitId")) units.reload();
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
    setConfirm(false);
  };

  if (sold) {
    // คำตอบแรกหาย: ตรวจอีกครั้งได้ id + เลขปิดบัง ไม่มีเลขเต็มและ PIN
    const canFix = !sold.pin && shop.canReissuePin && !!sold.giftCardId;
    if (renew) return <PinSheet systemId={systemId} card={{ ref: sold.giftCardId, masked: sold.numberMasked }} firstReason={t("giftPinWhySell")} onLock={stay} onClose={() => setRenew(false)} onDone={() => (setSold(null), onClose())} />;
    return (
      <MbSheet visible onClose={() => setHold(true)} testID="member.sell.sheet">
        <Frame
          bottomInset={insets.bottom}
          head={<Text style={[styles.h2, { color: c.text }]}>{t("giftSold", { b: fmtMoney(sold.satang) })}</Text>}
          foot={
            <>
              <Msg testID="member.sell.hold" text={hold ? t(sold.pin ? "giftPinHold" : "giftLostHold") : null} tone="bad" />
              {canFix ? (
                <>
                  <GhostButton testID="member.sell.close" label={t("giftLostClose")} onPress={() => (setSold(null), onClose())} />
                  <PrimaryButton testID="member.sell.new-pin" label={t("giftPinNew")} onPress={() => setRenew(true)} />
                </>
              ) : (
                <PrimaryButton testID="member.sell.close" label={t(sold.pin ? "giftPinClose" : "giftLostClose")} onPress={() => (setSold(null), onClose())} />
              )}
            </>
          }
        >
          <GiftSecretView testID="member.sell" secret={sold} />
          <Msg testID={sold.pin ? "member.sell.once" : "member.sell.pin-lost"} text={t(sold.pin ? "giftPinOnce" : canFix ? "giftPinLostFix" : "giftPinLost")} tone="bad" />
          {sold.expiresAt ? <Text style={[styles.body, { color: c.textDim }]}>{t("until", { d: day(sold.expiresAt) })}</Text> : null}
        </Frame>
      </MbSheet>
    );
  }

  const b = pend?.body ?? { satang, pay, forOther, otherName: name.trim(), buyerId: buyer?.id ?? null };
  const owner = !b.buyerId ? t("giftHolder") : b.forOther ? b.otherName || t("giftOther") : (buyer?.name ?? "");
  const step = pend ? "pend" : confirm ? "confirm" : "form";
  const title = step === "confirm" ? t("giftConfirmSell") : t("giftSellTo");
  return (
    <MbSheet visible onClose={busy ? stay : onClose} testID="member.sell.sheet">
      <Frame
        bottomInset={insets.bottom}
        head={<Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>{title}</Text>}
        foot={
          <>
            <Msg testID="member.sell.error" text={error} tone="bad" />
            {step === "pend" ? (
              <>
                {/* ไม่มีเลขบัตรให้ถามยอด ⇒ ให้พนักงานดูบิลจริงที่หน้าขายก่อนเลือก */}
                <UnsureBox testID="member.sell.unsure" text={t("unsure")} stuckText={t("stuckHint")} stuck={stuck} fact={stuck ? t("factGiftSell") : null} doneLabel={t("doneClose")} retryLabel={t("retryNew")} busy={busy} onDone={() => (settled(), onClose())} onRetry={settled} />
                <PrimaryButton testID="member.sell.recheck" label={busy ? t("rechecking") : t("recheck")} disabled={busy} onPress={() => void sell()} />
              </>
            ) : step === "confirm" ? (
              <>
                <GhostButton testID="member.sell.edit" label={t("giftEdit")} disabled={busy} onPress={() => setConfirm(false)} />
                {/* op: giftcards.sell */}
                <PrimaryButton testID="member.sell.submit" label={busy ? t("giftSelling") : t("giftSellDo")} disabled={busy} onPress={() => void sell()} />
              </>
            ) : (
              <TapGuard testID="member.sell.guard" active={units.needPick} onTap={un.nudge}>
                <PrimaryButton testID="member.sell.next" label={units.needPick ? t("chooseUnit") : satang > 0 ? t("giftNextAmt", { b: fmtMoney(satang) }) : t("giftAmtFirst")} disabled={satang <= 0 || units.blocked || !units.unitId} onPress={() => (setError(null), setConfirm(true))} />
              </TapGuard>
            )}
          </>
        }
      >
        {step === "form" ? (
          <MoneyFields id="member.sell" label={t("giftValue")} shop={shop} units={units} hot={un.hot} amount={amount} setAmount={setAmount} pay={pay} setPay={setPay}>
            {buyer ? <PickChips testID="member.sell.who" label={t("giftWho")} items={[{ id: "self", name: buyer.name }, { id: "other", name: t("giftOther") }]} value={forOther ? "other" : "self"} onPick={(v) => setForOther(v === "other")} /> : null}
            {buyer && forOther ? <Field testID="member.sell.other" value={name} onChangeText={setName} placeholder={t("giftOtherName")} maxLength={80} /> : null}
          </MoneyFields>
        ) : (
          <>
            {step === "pend" ? <Text testID="member.sell.pending" style={[styles.body, { color: c.text }]}>{t("pendGiftSell", { b: fmtMoney(b.satang) })}</Text> : null}
            <Facts testID="member.sell.facts" rows={[{ k: t("giftReceive"), v: fmtMoney(b.satang), big: true }, { k: t("payHow"), v: t(`pay${b.pay}`) }, { k: t("giftOwner"), v: owner }]} />
            {step === "confirm" ? <Text style={[styles.body, { color: c.textDim }]}>{t("giftConfirmSub")}</Text> : null}
          </>
        )}
      </Frame>
    </MbSheet>
  );
}

// ───────────────────────── เติมเงิน ─────────────────────────
function ReloadSheet({ systemId, shop, card, units, onClose, onDone, onRefresh }: { systemId: string; shop: GiftShop; card: GiftCardInfo & { number: string }; units: UnitPick; onClose: () => void; onDone: (text: string) => void; onRefresh: () => Promise<boolean> }) {
  const { c } = useTheme();
  const t = useMbT();
  const insets = useSafeAreaInsets();
  const un = useUnitNudge();
  const [amount, setAmount] = useState("");
  const [pay, setPay] = useState<PayType>("CASH");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stuck, setStuck] = useState(false);
  const [numsOk, setNumsOk] = useState(false);
  const scope = `gcreload|${systemId}|${card.number}`;
  const [pend, setPend] = useState<Pinned<GiftReloadBody> | null>(() => pinGet<GiftReloadBody>(scope));
  useEffect(() => {
    const cur = pinGet<GiftReloadBody>(scope);
    setPend(cur);
    setNumsOk(false);
    if (cur) void onRefresh().then((ok) => ok && setNumsOk(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, pinOwnerId()]);
  const satang = amountToSatang(amount);

  const reload = async () => {
    if (busy) return;
    const recheck = !!pend;
    if (recheck && !pinGet(scope)) return setPend(null);
    if (!recheck && (satang <= 0 || units.blocked || !units.unitId)) return;
    const p = pinGet<GiftReloadBody>(scope) ?? pinOpen<GiftReloadBody>(scope, { satang, pay, unitId: units.unitId! }, { before: card.balanceSatang });
    setBusy(true);
    setError(null);
    if (recheck) setNumsOk(false);
    try {
      const r = await memberApi.giftReload(systemId, card.number, p.body, p.key); // op giftcards.reload
      if (!pinMine(p)) return; // เปลี่ยนผู้ใช้/ร้านระหว่างรอ — ไม่แสดงผลให้คนอื่น รายการยังค้างรอเจ้าของ
      pinClear(scope);
      // ตรวจอีกครั้ง = ยอดในคำตอบเป็นของตอนนั้น อาจเก่าแล้ว — ยอดจริงโหลดใหม่บนจอ
      onDone(recheck ? t("giftReloadedOld", { b: fmtMoney(p.body.satang) }) : t("giftReloaded", { b: fmtMoney(p.body.satang), n: fmtMoney(r.balanceAfter) }));
    } catch (e) {
      if (!pinMine(p)) return;
      if (pinSettle(scope, e, recheck)) {
        setPend(p);
        setStuck(recheck);
        if (!isUnsure(e)) setError(recheckText(e));
        setNumsOk(false);
        void onRefresh().then((ok) => ok && setNumsOk(true));
      } else {
        setPend(null);
        setStuck(false);
        setConfirm(false);
        if (missingField(e, "unitId")) units.reload();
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
    setConfirm(false);
  };
  const b = pend?.body ?? { satang, pay };
  const step = pend ? "pend" : confirm ? "confirm" : "form";
  return (
    <MbSheet visible onClose={busy ? stay : onClose} testID="member.reload.sheet">
      <Frame
        bottomInset={insets.bottom}
        head={
          <View>
            <Text style={[styles.h2, { color: c.text }]} numberOfLines={1}>{step === "confirm" ? t("giftConfirmSell") : t("giftReload")}</Text>
            <Text style={[styles.body, { color: c.textDim }]} numberOfLines={1}>{`${maskGift(card.number)} · ${t("giftLeft")} ${fmtMoney(card.balanceSatang)}`}</Text>
          </View>
        }
        foot={
          <>
            <Msg testID="member.reload.error" text={error} tone="bad" />
            {step === "pend" ? (
              <>
                <UnsureBox testID="member.reload.unsure" text={t("unsure")} stuckText={t("stuckHint")} stuck={stuck} fact={numsOk ? t("factGiftBalance", { b: fmtMoney(Number(pend?.meta?.before ?? 0)), n: fmtMoney(card.balanceSatang) }) : t("factStale")} retryDisabled={!numsOk} doneLabel={t("doneClose")} retryLabel={t("retryNew")} busy={busy} onDone={() => (settled(), onClose())} onRetry={settled} />
                <PrimaryButton testID="member.reload.recheck" label={busy ? t("rechecking") : t("recheck")} disabled={busy} onPress={() => void reload()} />
              </>
            ) : step === "confirm" ? (
              <>
                <GhostButton testID="member.reload.edit" label={t("giftEdit")} disabled={busy} onPress={() => setConfirm(false)} />
                {/* op: giftcards.reload */}
                <PrimaryButton testID="member.reload.submit" label={busy ? t("giftReloading") : t("giftReloadDo")} disabled={busy} onPress={() => void reload()} />
              </>
            ) : (
              <TapGuard testID="member.reload.guard" active={units.needPick} onTap={un.nudge}>
                <PrimaryButton testID="member.reload.next" label={units.needPick ? t("chooseUnit") : satang > 0 ? t("giftNextAmt", { b: fmtMoney(satang) }) : t("giftAmtFirst")} disabled={satang <= 0 || units.blocked || !units.unitId} onPress={() => (setError(null), setConfirm(true))} />
              </TapGuard>
            )}
          </>
        }
      >
        {step === "form" ? (
          <MoneyFields id="member.reload" label={t("giftAdd")} shop={shop} units={units} hot={un.hot} amount={amount} setAmount={setAmount} pay={pay} setPay={setPay} />
        ) : (
          <>
            {step === "pend" ? <Text testID="member.reload.pending" style={[styles.body, { color: c.text }]}>{t("pendGiftReload", { b: fmtMoney(b.satang) })}</Text> : null}
            <Facts testID="member.reload.facts" rows={[{ k: t("giftReceive"), v: fmtMoney(b.satang), big: true }, { k: t("payHow"), v: t(`pay${b.pay}`) }]} />
            {step === "confirm" ? <Text style={[styles.body, { color: c.textDim }]}>{t("giftConfirmSub")}</Text> : null}
          </>
        )}
      </Frame>
    </MbSheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  col: { width: "100%", maxWidth: 640, alignSelf: "center" },
  pad: { paddingHorizontal: 20 },
  page: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 14 },
  hint: { fontSize: 16, lineHeight: 22, paddingHorizontal: 4 },
  foot: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14, gap: 10 },
  menuWrap: { position: "absolute", top: 56, right: 16, width: 220, zIndex: 5 },
  menuWide: { top: 44 },
  menu: { overflow: "hidden" },
  h2: { fontSize: 19, lineHeight: 26, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 22 },
});
