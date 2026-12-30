// ดีลรายตัวเต็มจอ (C3 · แบบ Deal.png) — โทรศัพท์เปิดจากจอดีล · แท็บเล็ตปกติเปิดเป็นแผงในจอดีล มาที่นี่เฉพาะลิงก์ตรง
//   params: dealId · ?sys=<systemId> (ไม่มี = หาเอง)
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { DealBody } from "@/src/features/crm/DealBody";
import { DealSheets } from "@/src/features/crm/DealSheets";
import { MoveSheets } from "@/src/features/crm/MoveSheets";
import { useDeal } from "@/src/features/crm/useDeal";
import { useEar } from "@/src/features/crm/useFront";
import { useNav } from "@/src/features/crm/useNav";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmDealNativeScreen() {
  const params = useLocalSearchParams<{ dealId: string; sys?: string }>();
  const dealId = one(params.dealId);
  const { activeTenantId } = useAuth();
  if (!activeTenantId || !dealId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  return <DealScreen key={dealId} dealId={dealId} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function DealScreen({ dealId, sys, activeTenantId }: { dealId: string; sys: string | null; activeTenantId: string }) {
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [tenantId] = useState(activeTenantId); // ดีลเป็นของร้านที่เปิดอยู่ตอนเข้าจอ
  const sameShop = tenantId === activeTenantId;
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/crm/n/deals", params: sys ? { sys } : {} }));
  const ctl = useDeal({ dealId, sys, tenantId, onGone: close });
  const nav = useNav(sys ?? ctl.scope?.systemId ?? null);
  // แผ่นเปิดอยู่ = ปัดย้อนกลับไม่ได้ (iOS ปัดออกได้ระหว่าง "กำลังปิดดีล…") · โซนซ้อนสองชั้น ปิดของตัวแม่ด้วย
  const still = !!ctl.ask || !!ctl.sheet;
  const parent = useNavigation().getParent();
  useEffect(() => {
    if (!still) return;
    parent?.setOptions({ gestureEnabled: false } as object);
    return () => parent?.setOptions({ gestureEnabled: true } as object);
  }, [parent, still]);
  useEar(`${user?.id ?? ""}:${tenantId}`, (s) => ctl.say(s.text, s.bad), true);
  useLekaaFabHidden(true);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/crm/n/deals");
    }, [sameShop, router]),
  );
  if (!sameShop) return null;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.deal" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        <DealBody ctl={ctl} wide={wide} nav={nav} onClose={close} />
      </AiryScreen>
      <DealSheets ctl={ctl} />
      <MoveSheets ask={ctl.ask} scope={ctl.scope} onConfirm={ctl.confirm} onClose={ctl.closeAsk} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
