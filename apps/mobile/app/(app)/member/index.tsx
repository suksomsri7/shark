// หน้าแรกสมาชิก — โทรศัพท์: จอ 1 · แท็บเล็ต: ซ้ายหน้าแรก ขวาสมาชิกรายคน (จอ 13) ด้วย SplitView กลาง
// `?sys=<รหัสระบบ>` = แสดงเฉพาะระบบนั้น · ไม่มี = หาระบบสมาชิกของร้านเอง
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { AiryScreen } from "@/src/components/airy";
import { Empty } from "@/src/components/member/parts";
import { SecTopBar } from "@/src/components/secretary/SecTopBar";
import { useWideScreen } from "@/src/components/ui/page";
import { SplitView } from "@/src/components/ui/split";
import { MemberDetail } from "@/src/features/member/Detail";
import { MemberHome } from "@/src/features/member/Home";
import { useMbT } from "@/src/features/member/strings";

export default function MemberIndexScreen() {
  const { sys, pick } = useLocalSearchParams<{ sys?: string; pick?: string }>();
  const router = useRouter();
  const wide = useWideScreen();
  const t = useMbT();
  const [rev, setRev] = useState(0); // ทำรายการฝั่งขวาแล้ว ⇒ รายการฝั่งซ้ายโหลดตัวเลขใหม่
  const [selected, setSelected] = useState<{ id: string; systemId: string } | null>(pick && sys ? { id: String(pick), systemId: String(sys) } : null);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const home = (
    <MemberHome
      sys={sys ? String(sys) : undefined}
      wide={wide}
      refreshKey={rev}
      onBack={wide ? undefined : back}
      selectedId={wide ? selected?.id : null}
      onOpen={(id, systemId) => (wide ? setSelected({ id, systemId }) : router.push({ pathname: "/member/[customerId]", params: { customerId: id, sys: systemId } }))}
      onNew={(systemId) => router.push({ pathname: "/member/new", params: { sys: systemId } })}
      onFulfil={(systemId) => router.push({ pathname: "/member/fulfil", params: { sys: systemId } })}
      onGift={(systemId) => router.push({ pathname: "/member/giftcard", params: { sys: systemId } })}
    />
  );
  if (!wide) return <AiryScreen testID="member.index">{home}</AiryScreen>;
  return (
    <AiryScreen testID="member.index" topBar={<SecTopBar zone="systems" activePath={selected ? `/app/sys/${selected.systemId}` : sys ? `/app/sys/${sys}` : null} showPlus={false} />}>
      <SplitView
        testID="member.split"
        list={home}
        detail={selected ? <MemberDetail key={selected.id} embedded wide onBack={() => setSelected(null)} onChanged={() => setRev((v) => v + 1)} systemId={selected.systemId} id={selected.id} /> : <Empty testID="member.split.pick" title={t("pickOne")} />}
      />
    </AiryScreen>
  );
}
