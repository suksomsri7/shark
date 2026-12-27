// จอการ์ดงานเต็มจอ (K5a · แบบ Card.png) — โทรศัพท์เปิดจากจอบอร์ด · แท็บเล็ตปกติเปิดเป็นแผงขวาในจอบอร์ด มาที่นี่เฉพาะลิงก์ตรง
//   params: cardId · ?sys=<systemId> (ไม่มี = หาเอง)
import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { useLekaaFabHidden } from "@/src/components/lekaa/core";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { CardBody } from "@/src/features/kanban/CardBody";
import { CardSheets } from "@/src/features/kanban/cardSheets";
import { useCard } from "@/src/features/kanban/useCard";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function KanbanCardScreen() {
  const params = useLocalSearchParams<{ cardId: string; sys?: string }>();
  const cardId = one(params.cardId);
  const { activeTenantId } = useAuth();
  if (!activeTenantId || !cardId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  return <CardScreen key={cardId} cardId={cardId} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function CardScreen({ cardId, sys, activeTenantId }: { cardId: string; sys: string | null; activeTenantId: string }) {
  const router = useRouter();
  const wide = useWideScreen();
  const [tenantId] = useState(activeTenantId); // การ์ดเป็นของร้านที่เปิดอยู่ตอนเข้าจอ
  const sameShop = tenantId === activeTenantId;
  const ctl = useCard({ cardId, sys, tenantId });
  useLekaaFabHidden(true);
  useFocusEffect(
    useCallback(() => {
      if (!sameShop) router.dismissTo("/kanban");
    }, [sameShop, router]),
  );
  const boardId = ctl.data?.card.boardId;
  const close = () => {
    if (router.canGoBack()) router.back();
    else if (boardId) router.replace({ pathname: "/kanban/b/[boardId]", params: { boardId, ...(sys ? { sys } : {}) } });
    else router.replace({ pathname: "/kanban", params: sys ? { sys } : {} });
  };
  if (!sameShop) return null;
  return (
    <View style={styles.root}>
      {/* อยู่หน้าย่อย (ความเห็น/ไฟล์) ปัดกลับจะข้ามไปถึงบอร์ด — ปิดไว้ ใช้ปุ่มกลับ */}
      <Stack.Screen options={{ gestureEnabled: ctl.pane === "card" || !!ctl.data?.shelved }} />
      <AiryScreen testID="kanban.card" topBar={wide ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
        <CardBody full ctl={ctl} wide={wide} onClose={close} />
      </AiryScreen>
      <CardSheets ctl={ctl} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
