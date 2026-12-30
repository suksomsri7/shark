// ความเคลื่อนไหวเต็มจอ (C5 · แบบ Timeline.png) — โทรศัพท์เปิดจากจอดีล/ลูกค้า · แท็บเล็ตปกติเป็นเนื้อในแผง มาที่นี่เฉพาะลิงก์ตรง
//   params: dealId หรือ contactId · ?sys=<systemId> (ไม่มี = หาเอง)
//   ของลูกค้าไม่เรียก contacts.get (แถบว่าง = ถาม contacts.brief ว่ามองเห็นไหม ครั้งเดียว · เปิดดูหนึ่งครั้ง = ร่องรอยการเข้าดูข้อมูลติดต่อหนึ่งแถว)
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useWideScreen } from "@/src/components/ui/page";
import { DealFoot } from "@/src/features/crm/DealBody";
import { CrmShell } from "@/src/features/crm/Shell";
import { TimelineBody } from "@/src/features/crm/TimelineBody";
import { useBar } from "@/src/features/crm/useBar";
import { useDeal } from "@/src/features/crm/useDeal";
import { useEar } from "@/src/features/crm/useFront";
import { useAuth } from "@/src/lib/auth-context";

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
type Props = { id: string; sys: string | null; activeTenantId: string };

export default function CrmTimelineScreen() {
  const params = useLocalSearchParams<{ dealId?: string; contactId?: string; sys?: string }>();
  const dealId = one(params.dealId);
  const id = dealId || one(params.contactId);
  const { activeTenantId } = useAuth();
  if (!activeTenantId || !id) return null; // ลิงก์ตรงตอนเปิดแอป: รอรู้ร้านก่อน
  const p = { id, sys: one(params.sys) || null, activeTenantId };
  return dealId ? <OfDeal key={id} {...p} /> : <OfContact key={id} {...p} />;
}

function useScreen(p: Props, home: "/crm/n/deals" | "/crm/n/customers") {
  const router = useRouter();
  const { user } = useAuth();
  const [tenantId] = useState(p.activeTenantId); // ใบนี้เป็นของร้านที่เปิดอยู่ตอนเข้าจอ
  return { tenantId, who: `${user?.id ?? ""}:${tenantId}`, wide: useWideScreen(), close: () => (router.canGoBack() ? router.back() : router.replace({ pathname: home, params: p.sys ? { sys: p.sys } : {} })) };
}

function OfDeal(p: Props) {
  const { tenantId, who, wide, close } = useScreen(p, "/crm/n/deals");
  const ctl = useDeal({ dealId: p.id, sys: p.sys, tenantId, onGone: close }); // ประวัติขั้น + ช่องจดโน้ต
  useEar(who, (s) => ctl.say(s.text, s.bad), true);
  return (
    <CrmShell testID="crm.timeline" wide={wide} sys={p.sys} tenantId={tenantId} home="/crm/n/deals" still={false}>
      <TimelineBody of={{ kind: "deal", id: p.id }} sys={p.sys ?? ctl.scope?.systemId ?? null} tenantId={tenantId} wide={wide} moves={ctl.data?.deal.history} owner={{ ready: !!ctl.data, fail: ctl.error, retry: ctl.retry }} rev={ctl.noted} bar={ctl.bar} onCloseBar={ctl.closeBar} foot={ctl.data ? <DealFoot ctl={ctl} data={ctl.data} wide={wide} /> : undefined} onClose={close} />
    </CrmShell>
  );
}

function OfContact(p: Props) {
  const { tenantId, who, wide, close } = useScreen(p, "/crm/n/customers");
  const { bar, show, close: closeBar } = useBar();
  useEar(who, (s) => show({ text: s.text, bad: s.bad }), true);
  return (
    <CrmShell testID="crm.timeline" wide={wide} sys={p.sys} tenantId={tenantId} home="/crm/n/customers" still={false}>
      <TimelineBody of={{ kind: "contact", id: p.id }} sys={p.sys} tenantId={tenantId} wide={wide} bar={bar} onCloseBar={closeBar} onClose={close} />
    </CrmShell>
  );
}
