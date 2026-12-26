// โครงจอเต็มของจอย่อย (ค้นหา · รายการสินค้า · ความเคลื่อนไหว): หัวแถบแท็บเล็ต · ปิดท่าปัดย้อนขณะแผ่น/แผงเปิด · สลับร้าน = ออกจากจอ · แผ่นวางนอก AiryScreen
import { useCallback, useEffect, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useNavigation, useRouter, type Href } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useAuth } from "@/src/lib/auth-context";

export function CrmShell({ testID, wide, sys, tenantId, home, still, sheets, children }: { testID: string; wide: boolean; sys: string | null; /** ร้านตอนเข้าจอ */ tenantId: string; /** สลับร้านแล้วกลับไปจอนี้ */ home: Href; still: boolean; sheets?: ReactNode; children: ReactNode }) {
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const sameShop = tenantId === activeTenantId;
  const parent = useNavigation().getParent(); // โซนซ้อนใน Stack ของ crm/_layout เดิม ⇒ ปิดของตัวแม่ด้วย
  useEffect(() => {
    if (!still) return;
    parent?.setOptions({ gestureEnabled: false } as object);
    return () => parent?.setOptions({ gestureEnabled: true } as object);
  }, [parent, still]);
  useLekaaFabHidden(true);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo(home);
    }, [sameShop, router, home]),
  );
  if (!sameShop) return null;
  return (
    <View style={styles.root}>
      <Stack.Screen options={{ gestureEnabled: !still }} />
      <AiryScreen testID={testID} topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        {children}
      </AiryScreen>
      {sheets}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
