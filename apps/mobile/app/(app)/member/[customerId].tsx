// สมาชิกรายคน (จอ 2) — เนื้อหาอยู่ที่ features/member/Detail (ใช้ร่วมกับแผงขวาของแท็บเล็ต)
// แท็บเล็ตปกติเปิดเป็นแผงในหน้าแรก มาที่นี่เฉพาะลิงก์ตรง (หลังสมัคร · จากแชทลูกค้า) = คอลัมน์กลางจอ 640 แบบเดียวกับจอรอรับของ
// `?open=earn|stamp` เปิดแผ่นให้แต้ม/ประทับตราทันที (ลิงก์ตรงจากจอเดิม)
import { useCallback, useRef } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, LoadError, Loading } from "@/src/components/airy";
import { MbTopBar } from "@/src/components/member/parts";
import { SheetLayer, useHeldWide, useSheetSlot } from "@/src/components/member/sheetLayer";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { MemberDetail, type Hold } from "@/src/features/member/Detail";
import { mbErrorText } from "@/src/features/member/api";
import { SameShop, useKeepShop } from "@/src/features/member/shop";
import { useMbT } from "@/src/features/member/strings";
import { useMemberSystem } from "@/src/features/member/util";
import { StyleSheet, View } from "react-native";

export default function MemberDetailScreen() {
  return (
    <SameShop>
      <MemberDetailBody />
    </SameShop>
  );
}

function MemberDetailBody() {
  const { customerId, sys, open } = useLocalSearchParams<{ customerId: string; sys?: string; open?: string }>();
  const router = useRouter();
  const t = useMbT();
  // ไม่มี `?sys=` (จากแชทลูกค้า): หาเจอแล้วใช้ใบนั้นตลอด — สลับร้านแล้วไปหาใบของร้านใหม่ = แผ่นถูกสร้างใหม่ รหัสรับของ/กล่องตรวจซ้ำหาย (แบบเดียวกับ giftcards)
  const own = useRef<string | undefined>(undefined);
  const s = useMemberSystem(sys ? String(sys) : own.current);
  if (s.systemId) own.current ??= s.systemId;
  const [wide, setHeld] = useHeldWide();
  const keep = useKeepShop();
  const opened = useRef(false); // เคยเปิดแผ่นแล้ว: จอถูกสร้างใหม่ห้ามเปิดแผ่นจากลิงก์ซ้ำ
  const onHold = useCallback((h: Hold) => {
    if (h) opened.current = true;
    setHeld(!!h);
    keep(h === "sheet" || h === "undo"); // แผ่น/แถบย้อนกลับเปิดอยู่: สลับร้านห้ามถอดจอนี้ (แถบแจ้งผลธรรมดาไม่ใช่งานค้าง)
  }, [setHeld, keep]);
  const slot = useSheetSlot();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/member"));
  const screen = (
    <AiryScreen testID="member.detail.screen" topBar={wide ? <SecTopBar zone="systems" activePath={s.systemId ? `/app/sys/${s.systemId}` : null} showPlus={false} /> : undefined}>
      <View style={[styles.fill, wide && styles.col]}>
      {s.systemId ? (
        <MemberDetail systemId={s.systemId} id={String(customerId ?? "")} onBack={back} wide={wide} slot={wide ? slot : undefined} onHold={onHold} open={!opened.current && (open === "earn" || open === "stamp") ? open : undefined} />
      ) : (
        <View style={styles.fill}>
          <MbTopBar testID="member.detail" title={t("title")} wide={wide} onBack={back} backLabel={t("back")} />
          {s.loading ? <Loading testID="member.detail.loading" label={t("loading")} /> : <View style={{ paddingHorizontal: 20 }}><LoadError testID="member.detail.load-error" message={s.error ? mbErrorText(s.error) : t("noSystem")} onRetry={s.reload} /></View>}
        </View>
      )}
      </View>
    </AiryScreen>
  );
  return (
    <View style={styles.fill}>
      {screen}
      {wide ? <SheetLayer slot={slot} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  col: { width: "100%", maxWidth: 640, alignSelf: "center" },
});
