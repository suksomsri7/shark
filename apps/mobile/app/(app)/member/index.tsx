// หน้าแรกสมาชิก — โทรศัพท์: จอ 1 · แท็บเล็ต: รายการเต็มจอ (คอลัมน์อ่านสบาย) แตะสมาชิก = แผงเลื่อนเข้าจากขวา (แนวเดียวกับบอร์ดงาน)
// `?sys=<รหัสระบบ>` = แสดงเฉพาะระบบนั้น · ไม่มี = หาระบบสมาชิกของร้านเอง · `?pick=<สมาชิก>` (แท็บเล็ต) = เปิดแผงคนนั้นเลย
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { SheetLayer, useSheetSlot } from "@/src/components/member/sheetLayer";
import { SidePanel, useListColumn, useSidePanel } from "@/src/components/member/SidePanel";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { MemberDetail } from "@/src/features/member/Detail";
import { MemberHome } from "@/src/features/member/Home";
import { useAuth } from "@/src/lib/auth-context";

type Nav = { sys?: string; onNew: (systemId: string) => void; onFulfil: (systemId: string) => void; onGift: (systemId: string) => void };

export default function MemberIndexScreen() {
  const { sys: s, pick } = useLocalSearchParams<{ sys?: string; pick?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const sys = s ? String(s) : undefined;
  const nav: Nav = {
    sys,
    onNew: (systemId) => router.push({ pathname: "/member/new", params: { sys: systemId } }),
    onFulfil: (systemId) => router.push({ pathname: "/member/fulfil", params: { sys: systemId } }),
    onGift: (systemId) => router.push({ pathname: "/member/giftcard", params: { sys: systemId } }),
  };
  // เปลี่ยนร้าน = แผงใหม่ (สมาชิกของร้านเดิมห้ามค้างในแผง)
  if (useWideScreen()) return <Wide key={activeTenantId ?? ""} nav={nav} first={pick && sys ? { id: String(pick), systemId: sys } : null} />;
  return (
    <AiryScreen testID="member.index">
      <MemberHome {...nav} onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} onOpen={(id, systemId) => router.push({ pathname: "/member/[customerId]", params: { customerId: id, sys: systemId } })} />
    </AiryScreen>
  );
}

function Wide({ nav, first }: { nav: Nav; first: { id: string; systemId: string } | null }) {
  const [rev, setRev] = useState(0); // ทำรายการในแผงแล้ว ⇒ รายการข้างหลังโหลดตัวเลขใหม่
  const panel = useSidePanel(first);
  const col = useListColumn(panel);
  const slot = useSheetSlot();
  const at = panel.item;
  const sys = at?.systemId ?? nav.sys;
  return (
    <View style={styles.root}>
      <AiryScreen testID="member.index" topBar={<SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} />}>
        <MemberHome {...nav} wide col={col} refreshKey={rev} selectedId={panel.open ? at?.id : null} onOpen={(id, systemId) => panel.show({ id, systemId })} />
        {at ? (
          <SidePanel ctl={panel} testID="member.panel">
            <MemberDetail key={at.id} embedded wide slot={slot} onBack={panel.close} onChanged={() => setRev((v) => v + 1)} systemId={at.systemId} id={at.id} />
          </SidePanel>
        ) : null}
      </AiryScreen>
      {/* แผ่นล่างอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมรางซ้าย */}
      <SheetLayer slot={slot} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
