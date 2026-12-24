// บัตรของขวัญ (M5b) — ดูยอด/เติมเงินด้วยเลขบัตร · ขายใบใหม่ · เนื้อหาอยู่ที่ features/member/giftcards
// `?sys=` ระบบสมาชิก · `?customerId=` ขายให้สมาชิกคนนี้ · `?open=sell` เปิดแผ่นขายทันที · `?open=pin&card=<id บัตร>&masked=<เลขปิดบัง>` ออก PIN ใหม่
import { useState } from "react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { GiftCards } from "@/src/features/member/giftcards";

export default function GiftCardScreen() {
  const { sys, customerId, open, card, masked } = useLocalSearchParams<{ sys?: string; customerId?: string; open?: string; card?: string; masked?: string }>();
  const router = useRouter();
  const wide = useWideScreen();
  const [locked, setLocked] = useState(false); // กำลังออกบัตร/PIN แสดงอยู่ = ปัดกลับไม่ได้ (PIN มีครั้งเดียว)
  return (
    <AiryScreen testID="member.gift" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
      <Stack.Screen options={{ gestureEnabled: !locked }} />
      <GiftCards sys={sys ? String(sys) : undefined} customerId={customerId ? String(customerId) : undefined} openSell={open === "sell"} pinCard={open === "pin" && card ? { ref: String(card), masked: String(masked ?? "") } : undefined} wide={wide} onLock={setLocked} onBack={() => (router.canGoBack() ? router.back() : router.replace("/member"))} />
    </AiryScreen>
  );
}
