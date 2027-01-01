// บัตรของขวัญ (M5b) — ดูยอด/เติมเงินด้วยเลขบัตร · ขายใบใหม่ · เนื้อหาอยู่ที่ features/member/giftcards
// `?sys=` ระบบสมาชิก · `?customerId=` ขายให้สมาชิกคนนี้ · `?open=sell` เปิดแผ่นขายทันที · `?open=pin&card=<id บัตร>&masked=<เลขปิดบัง>` ออก PIN ใหม่
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { SheetLayer, useHeldWide, useSheetSlot } from "@/src/components/member/sheetLayer";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { GiftCards } from "@/src/features/member/giftcards";
import { SameShop, useKeepShop } from "@/src/features/member/shop";

export default function GiftCardScreen() {
  return (
    <SameShop>
      <GiftCardBody />
    </SameShop>
  );
}

function GiftCardBody() {
  const { sys, customerId, open, card, masked } = useLocalSearchParams<{ sys?: string; customerId?: string; open?: string; card?: string; masked?: string }>();
  const router = useRouter();
  const [wide, setHeld] = useHeldWide();
  const keep = useKeepShop();
  const opened = useRef(false); // เคยเปิดแผ่นแล้วในรอบนี้
  const onHold = useCallback((v: boolean, work: boolean) => {
    if (v) opened.current = true;
    setHeld(v);
    setWork(work); // แผ่นเปิดอยู่ (รวมกำลังออกบัตร · PIN แสดงอยู่): สลับร้านห้ามถอดจอนี้
  }, [setHeld]);
  const [work, setWork] = useState(false);
  const slot = useSheetSlot();
  const [locked, setLocked] = useState(false); // กำลังออกบัตร/PIN แสดงอยู่ = ปัดกลับไม่ได้ (PIN มีครั้งเดียว)
  useEffect(() => keep(work, locked), [keep, work, locked]);
  return (
    <View style={styles.root}>
      <AiryScreen testID="member.gift" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        <Stack.Screen options={{ gestureEnabled: !locked }} />
        <GiftCards sys={sys ? String(sys) : undefined} customerId={customerId ? String(customerId) : undefined} openSell={open === "sell"} pinCard={open === "pin" && card ? { ref: String(card), masked: String(masked ?? "") } : undefined} auto={!opened.current} wide={wide} slot={wide ? slot : undefined} onLock={setLocked} onHold={onHold} onBack={() => (router.canGoBack() ? router.back() : router.replace("/member"))} />
      </AiryScreen>
      {wide ? <SheetLayer slot={slot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
