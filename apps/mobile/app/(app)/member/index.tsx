// หน้าแรกสมาชิก — โทรศัพท์: จอ 1 · แท็บเล็ต: รายการเต็มจอ (คอลัมน์อ่านสบาย) แตะสมาชิก = แผงเลื่อนเข้าจากขวา (แนวเดียวกับบอร์ดงาน)
// `?sys=<รหัสระบบ>` = แสดงเฉพาะระบบนั้น · ไม่มี = หาระบบสมาชิกของร้านเอง · `?pick=<สมาชิก>` (แท็บเล็ต) = เปิดแผงคนนั้นเลย
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { SheetLayer, useHeldWide, useSheetSlot } from "@/src/components/member/sheetLayer";
import { SidePanel, listColumn, useSidePanel } from "@/src/components/member/SidePanel";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { MemberDetail, type Hold } from "@/src/features/member/Detail";
import { MemberHome } from "@/src/features/member/Home";
import { useAuth } from "@/src/lib/auth-context";

type Nav = { sys?: string; onNew: (systemId: string) => void; onFulfil: (systemId: string) => void; onGift: (systemId: string) => void };

export default function MemberIndexScreen() {
  const params = useLocalSearchParams<{ sys?: string; pick?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const [wide, hold] = useHeldWide();
  const sys = params.sys ? String(params.sys) : undefined;
  const pick = params.pick ? String(params.pick) : undefined;
  const nav: Nav = {
    sys,
    onNew: (systemId) => router.push({ pathname: "/member/new", params: { sys: systemId } }),
    onFulfil: (systemId) => router.push({ pathname: "/member/fulfil", params: { sys: systemId } }),
    onGift: (systemId) => router.push({ pathname: "/member/giftcard", params: { sys: systemId } }),
  };
  // เปลี่ยนร้าน/ระบบสมาชิกใบอื่น = จอใหม่ (คำค้น ผลค้น และสมาชิกในแผงของใบเดิมห้ามค้าง)
  const key = `${activeTenantId ?? ""}:${sys ?? ""}`;
  if (wide) return <Wide key={key} nav={nav} hold={hold} first={pick && sys ? { id: pick, systemId: sys } : null} />;
  return (
    <AiryScreen testID="member.index">
      <MemberHome key={key} {...nav} onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))} onOpen={(id, systemId) => router.push({ pathname: "/member/[customerId]", params: { customerId: id, sys: systemId } })} />
    </AiryScreen>
  );
}

function Wide({ nav, hold, first }: { nav: Nav; hold: (v: boolean) => void; first: { id: string; systemId: string } | null }) {
  const [rev, setRev] = useState(0); // ทำรายการในแผงแล้ว ⇒ รายการข้างหลังโหลดตัวเลขใหม่
  const panel = useSidePanel(first);
  const col = listColumn(panel.area);
  const slot = useSheetSlot();
  const [sheetOpen, setSheetOpen] = useState(false);
  const onHold = useCallback((h: Hold) => (setSheetOpen(h === "sheet"), hold(!!h)), [hold]);
  // `?pick=` เปลี่ยนขณะจอเดิมยังเปิดอยู่: เปลี่ยนแค่แผง (รายการ/คำค้นไม่เริ่มใหม่) · แผ่นของคนเดิมเปิดอยู่ = รอปิดแผ่นก่อน (ยอดที่กรอกค้างห้ามหาย)
  const picked = useRef(first?.id);
  const { show } = panel;
  useEffect(() => {
    if (sheetOpen || first?.id === picked.current) return;
    picked.current = first?.id;
    if (first) show(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first?.id, sheetOpen, show]);
  const at = panel.item;
  const sys = at?.systemId ?? nav.sys;
  return (
    <View style={styles.root}>
      <AiryScreen testID="member.index" topBar={<SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} />}>
        <MemberHome {...nav} wide col={col} refreshKey={rev} sheetOpen={sheetOpen} selectedId={panel.open ? at?.id : null} onOpen={(id, systemId) => panel.show({ id, systemId })} />
        {at ? (
          <SidePanel ctl={panel} testID="member.panel">
            <MemberDetail key={at.id} embedded wide slot={slot} onHold={onHold} onBack={panel.close} onChanged={() => setRev((v) => v + 1)} systemId={at.systemId} id={at.id} />
          </SidePanel>
        ) : null}
      </AiryScreen>
      {/* แผ่นล่างอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมรางซ้าย */}
      <SheetLayer slot={slot} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
