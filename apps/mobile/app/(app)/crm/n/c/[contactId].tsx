// ลูกค้ารายคนเต็มจอ (C4 · แบบ Contact.png · ContactMenu.png) — โทรศัพท์เปิดจากแท็บลูกค้า/วันนี้/ดีล · แท็บเล็ตปกติเปิดเป็นแผงในแท็บลูกค้า มาที่นี่เมื่อเปิดจากจออื่น/ลิงก์ตรง
//   params: contactId · ?sys=<systemId> (ไม่มี = หาเอง)
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { onSay } from "@/src/features/crm/bus";
import { ContactBody } from "@/src/features/crm/ContactBody";
import { ContactSheets } from "@/src/features/crm/ContactSheets";
import { useContact } from "@/src/features/crm/useContact";
import { useNav } from "@/src/features/crm/useNav";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmContactScreen() {
  const params = useLocalSearchParams<{ contactId: string; sys?: string }>();
  const id = one(params.contactId);
  const { activeTenantId } = useAuth();
  if (!activeTenantId || !id) return null;
  return <Screen key={id} contactId={id} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function Screen({ contactId, sys, activeTenantId }: { contactId: string; sys: string | null; activeTenantId: string }) {
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [tenantId] = useState(activeTenantId); // ลูกค้าเป็นของร้านที่เปิดอยู่ตอนเข้าจอ
  const sameShop = tenantId === activeTenantId;
  const who = `${user?.id ?? ""}:${tenantId}`;
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/crm/n/customers", params: sys ? { sys } : {} }));
  const ctl = useContact({ contactId, sys, tenantId, who, onGone: close });
  const nav = useNav(sys ?? ctl.scope?.systemId ?? null);
  // แผ่นเปิดอยู่ = ปัดย้อนกลับไม่ได้ (โซนซ้อนสองชั้น ปิดของตัวแม่ด้วย)
  const still = !!ctl.sheet;
  const parent = useNavigation().getParent();
  useEffect(() => {
    if (!still) return;
    parent?.setOptions({ gestureEnabled: false } as object);
    return () => parent?.setOptions({ gestureEnabled: true } as object);
  }, [parent, still]);
  useLekaaFabHidden(true);
  useFocusEffect(useCallback(() => onSay(who, (s) => ctl.say(s.text, s.bad)), [who, ctl.say])); // eslint-disable-line react-hooks/exhaustive-deps -- ctl.say คงที่
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/crm/n/customers");
    }, [sameShop, router]),
  );
  if (!sameShop) return null;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID="crm.contact" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        <ContactBody ctl={ctl} wide={wide} nav={nav} onClose={close} />
      </AiryScreen>
      <ContactSheets ctl={ctl} nav={nav} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
