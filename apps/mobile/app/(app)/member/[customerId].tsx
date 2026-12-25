// สมาชิกรายคน (จอ 2) — เนื้อหาอยู่ที่ features/member/Detail (ใช้ร่วมกับแผงขวาของแท็บเล็ต)
// แท็บเล็ตปกติเปิดเป็นแผงในหน้าแรก มาที่นี่เฉพาะลิงก์ตรง (หลังสมัคร · จากแชทลูกค้า) = คอลัมน์กลางจอ 640 แบบเดียวกับจอรอรับของ
// `?open=earn|stamp` เปิดแผ่นให้แต้ม/ประทับตราทันที (ลิงก์ตรงจากจอเดิม)
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, LoadError, Loading } from "@/src/components/airy";
import { MbTopBar } from "@/src/components/member/parts";
import { SheetLayer, useSheetSlot } from "@/src/components/member/sheetLayer";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { MemberDetail } from "@/src/features/member/Detail";
import { mbErrorText } from "@/src/features/member/api";
import { useMbT } from "@/src/features/member/strings";
import { useMemberSystem } from "@/src/features/member/util";
import { StyleSheet, View } from "react-native";

export default function MemberDetailScreen() {
  const { customerId, sys, open } = useLocalSearchParams<{ customerId: string; sys?: string; open?: string }>();
  const router = useRouter();
  const t = useMbT();
  const s = useMemberSystem(sys ? String(sys) : undefined);
  const wide = useWideScreen();
  const slot = useSheetSlot();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/member"));
  const screen = (
    <AiryScreen testID="member.detail.screen" topBar={wide ? <SecTopBar zone="systems" activePath={s.systemId ? `/app/sys/${s.systemId}` : null} showPlus={false} /> : undefined}>
      <View style={[styles.fill, wide && styles.col]}>
      {s.systemId ? (
        <MemberDetail systemId={s.systemId} id={String(customerId ?? "")} onBack={back} wide={wide} slot={wide ? slot : undefined} open={open === "earn" || open === "stamp" ? open : undefined} />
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
