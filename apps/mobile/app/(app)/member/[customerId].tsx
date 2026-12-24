// สมาชิกรายคน (จอ 2) — เนื้อหาอยู่ที่ features/member/Detail (ใช้ร่วมกับช่องขวาของแท็บเล็ต)
// `?open=earn|stamp` เปิดแผ่นให้แต้ม/ประทับตราทันที (ลิงก์ตรงจากจอเดิม)
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen, LoadError, Loading } from "@/src/components/airy";
import { MbTopBar } from "@/src/components/member/parts";
import { MemberDetail } from "@/src/features/member/Detail";
import { mbErrorText } from "@/src/features/member/api";
import { useMbT } from "@/src/features/member/strings";
import { useMemberSystem } from "@/src/features/member/util";
import { View } from "react-native";

export default function MemberDetailScreen() {
  const { customerId, sys, open } = useLocalSearchParams<{ customerId: string; sys?: string; open?: string }>();
  const router = useRouter();
  const t = useMbT();
  const s = useMemberSystem(sys ? String(sys) : undefined);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/member"));
  return (
    <AiryScreen testID="member.detail.screen">
      {s.systemId ? (
        <MemberDetail systemId={s.systemId} id={String(customerId ?? "")} onBack={back} open={open === "earn" || open === "stamp" ? open : undefined} />
      ) : (
        <View style={{ flex: 1 }}>
          <MbTopBar testID="member.detail" title={t("title")} onBack={back} backLabel={t("back")} />
          {s.loading ? <Loading testID="member.detail.loading" label={t("loading")} /> : <View style={{ paddingHorizontal: 20 }}><LoadError testID="member.detail.load-error" message={s.error ? mbErrorText(s.error) : t("noSystem")} onRetry={s.reload} /></View>}
        </View>
      )}
    </AiryScreen>
  );
}
