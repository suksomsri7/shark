// รายการสินค้าและเอกสารของดีลเต็มจอ (C5 · แบบ Lines.png) — โทรศัพท์เปิดจากจอดีล · แท็บเล็ตปกติเป็นเนื้อในแผงดีล มาที่นี่เฉพาะลิงก์ตรง
//   params: dealId · ?sys=<systemId> (ไม่มี = หาเอง)
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useWideScreen } from "@/src/components/ui/page";
import { DealSheets } from "@/src/features/crm/DealSheets";
import { LinesBody } from "@/src/features/crm/LinesBody";
import { CrmShell } from "@/src/features/crm/Shell";
import { useDeal } from "@/src/features/crm/useDeal";
import { useEar } from "@/src/features/crm/useFront";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function CrmDealLinesScreen() {
  const params = useLocalSearchParams<{ dealId?: string; sys?: string }>();
  const dealId = one(params.dealId);
  const { activeTenantId } = useAuth();
  if (!activeTenantId || !dealId) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  return <Screen key={dealId} dealId={dealId} sys={one(params.sys) || null} activeTenantId={activeTenantId} />;
}

function Screen({ dealId, sys, activeTenantId }: { dealId: string; sys: string | null; activeTenantId: string }) {
  const router = useRouter();
  const wide = useWideScreen();
  const { user } = useAuth();
  const [tenantId] = useState(activeTenantId); // ดีลเป็นของร้านที่เปิดอยู่ตอนเข้าจอ
  const close = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/crm/n/deals", params: sys ? { sys } : {} }));
  const ctl = useDeal({ dealId, sys, tenantId, onGone: close });
  useEar(`${user?.id ?? ""}:${tenantId}`, (s) => ctl.say(s.text, s.bad), true);
  return (
    <CrmShell testID="crm.deal-lines" wide={wide} sys={sys} tenantId={tenantId} home="/crm/n/deals" still={!!ctl.sheet} sheets={<DealSheets ctl={ctl} />}>
      <LinesBody ctl={ctl} wide={wide} onClose={close} />
    </CrmShell>
  );
}
