// หน้าแรกสมาชิก — โทรศัพท์: จอ 1 · แท็บเล็ต: รายการเต็มจอ (คอลัมน์อ่านสบาย) แตะสมาชิก = แผงเลื่อนเข้าจากขวา (แนวเดียวกับบอร์ดงาน)
// `?sys=<รหัสระบบ>` = แสดงเฉพาะระบบนั้น · ไม่มี = หาระบบสมาชิกของร้านเอง · `?pick=<สมาชิก>` (แท็บเล็ต) = เปิดแผงคนนั้นเลย
import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { SheetLayer, useHeldWide, useSheetSlot } from "@/src/components/member/sheetLayer";
import { SidePanel, listColumn, useSidePanel } from "@/src/components/member/SidePanel";
import { BizDot } from "@/src/components/secretary/PhoneHead";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useOwnAi } from "@/src/lib/own-ai";
import { MemberDetail, type Hold } from "@/src/features/member/Detail";
import { MemberHome } from "@/src/features/member/Home";
import { useAuth } from "@/src/lib/auth-context";

type Nav = { sys?: string; onNew: (systemId: string) => void; onFulfil: (systemId: string) => void; onGift: (systemId: string) => void; onSys: (tenantId: string | null, mine: boolean) => void };

export default function MemberIndexScreen() {
  const params = useLocalSearchParams<{ sys?: string; pick?: string }>();
  const router = useRouter();
  const { activeTenantId } = useAuth();
  const [wide, hold] = useHeldWide();
  const shell = !useOwnAi() && !wide; // โครงจอใหม่ของโทรศัพท์ (แถบล่าง + หัวจอ) · เปิด AI ของเรา = จอแบบเดิม
  const navigation = useNavigation();
  const asked = params.sys ? String(params.sys) : undefined;
  // `?sys=` ค้างอยู่กับจอได้หลังสลับร้าน (แตะแจ้งเตือนของอีกร้านแล้วย้อนกลับ): รู้แล้วว่าเป็นของร้านอื่น = ทิ้ง ให้จอหาระบบของร้านนี้เอง · กลับร้านเดิม = ใช้ได้อีก
  const [seen, setSeen] = useState<Record<string, boolean>>({}); // "<ร้าน>:<ระบบ>" → เซิร์ฟเวอร์บอกว่าใช่ของร้านนั้นไหม
  const at = `${activeTenantId ?? ""}:${asked ?? ""}`;
  const foreign = !!asked && !seen[at] && (seen[at] === false || Object.keys(seen).some((k) => seen[k] && k.endsWith(`:${asked}`)));
  const sys = foreign ? undefined : asked;
  const onSys = useCallback((tenantId: string | null, mine: boolean) => {
    if (asked) setSeen((s) => (s[`${tenantId ?? ""}:${asked}`] === mine ? s : { ...s, [`${tenantId ?? ""}:${asked}`]: mine }));
  }, [asked]);
  const pick = params.pick ? String(params.pick) : undefined;
  const nav: Nav = {
    sys,
    onSys,
    onNew: (systemId) => router.push({ pathname: "/member/new", params: { sys: systemId } }),
    onFulfil: (systemId) => router.push({ pathname: "/member/fulfil", params: { sys: systemId } }),
    onGift: (systemId) => router.push({ pathname: "/member/giftcard", params: { sys: systemId } }),
  };
  // เปลี่ยนร้าน/ระบบสมาชิกใบอื่น = จอใหม่ (คำค้น ผลค้น และสมาชิกในแผงของใบเดิมห้ามค้าง)
  const key = `${activeTenantId ?? ""}:${sys ?? ""}`;
  if (wide) return <Wide key={key} nav={nav} hold={hold} first={pick && sys ? { id: pick, systemId: sys } : null} onUsed={() => navigation.setParams({ pick: undefined } as never)} />;
  return (
    <AiryScreen testID="member.index" navBar={shell ? <SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} /> : undefined}>
      <MemberHome key={key} {...nav} onBack={shell ? undefined : () => (router.canGoBack() ? router.back() : router.replace("/"))} lead={shell ? <View style={styles.lead}><BizDot /></View> : undefined} onOpen={(id, systemId) => router.push({ pathname: "/member/[customerId]", params: { customerId: id, sys: systemId } })} />
    </AiryScreen>
  );
}

function Wide({ nav, hold, first, onUsed }: { /** พนักงานปิดแผงของ `?pick=` หรือเปิดคนอื่นแล้ว: ล้างค่านั้น (ขอคนเดิมซ้ำต้องเปิดได้) */ onUsed: () => void; nav: Nav; hold: (v: boolean) => void; first: { id: string; systemId: string } | null }) {
  const [rev, setRev] = useState(0); // ทำรายการในแผงแล้ว ⇒ รายการข้างหลังโหลดตัวเลขใหม่
  const panel = useSidePanel(first);
  const col = listColumn(panel.area);
  const slot = useSheetSlot();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [held, setHeld] = useState(false); // แผ่น หรือแถบแจ้งผล/ย้อนกลับ ของคนในแผง
  const onHold = useCallback((h: Hold) => (setSheetOpen(h === "sheet"), setHeld(!!h), hold(!!h)), [hold]);
  // `?pick=` เปลี่ยนขณะจอเดิมยังเปิดอยู่: เปลี่ยนแค่แผง (รายการ/คำค้นไม่เริ่มใหม่) · แผ่นหรือแถบแจ้งผลของคนเดิมเปิดอยู่ = รอปิดก่อน (ยอดที่กรอก/ปุ่มย้อนกลับห้ามหาย)
  const picked = useRef(first?.id);
  const { show } = panel;
  useEffect(() => {
    if (held || first?.id === picked.current) return;
    picked.current = first?.id;
    if (first) show(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first?.id, held, show]);
  const used = () => void (first && first.id === picked.current && onUsed()); // คนที่ยังรออยู่ไม่ถูกล้าง
  const at = panel.item;
  const sys = at?.systemId ?? nav.sys;
  return (
    <View style={styles.root}>
      <AiryScreen testID="member.index" topBar={<SecTopBar zone="systems" activePath={sys ? `/app/sys/${sys}` : null} showPlus={false} />}>
        <MemberHome {...nav} wide col={col} refreshKey={rev} sheetOpen={sheetOpen} selectedId={panel.open ? at?.id : null} onOpen={(id, systemId) => (used(), panel.show({ id, systemId }))} />
        {at ? (
          <SidePanel ctl={panel} testID="member.panel">
            <MemberDetail key={at.id} embedded wide slot={slot} onHold={onHold} onBack={() => (used(), panel.close())} onChanged={() => setRev((v) => v + 1)} systemId={at.systemId} id={at.id} />
          </SidePanel>
        ) : null}
      </AiryScreen>
      {/* แผ่นล่างอยู่นอก AiryScreen: ม่านคลุมเต็มจอรวมรางซ้าย */}
      <SheetLayer slot={slot} />
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 }, lead: { marginLeft: 6, marginTop: 2 } });
