// เปลือกของหน้าใบแจ้งยอด/แผงจ่าย (RUN TRIPS A2.3 รอบ b2 · ภาพ 05ค · 05ง) — server component (ไม่ async)
// ≥ 1024: หัวจอใหญ่ .dtop (เมนู "ใบแจ้งยอด" เลือกอยู่) · หัวมือถือ .agtop/.mh/.tabs ซ่อนด้วย :has(.dtop) (เฉพาะหน้าที่มีหัวจอใหญ่ · b1 จุดเบี่ยง 2)
// < 1024: .agtop + หัวจอย่อย (ย้อนกลับ) + แถบล่าง 4 ปุ่ม โดย "สรุป" เป็นปุ่มที่เลือก (Q-19 · ไม่เพิ่มแท็บ)
import type { ReactNode } from "react";
import type { AgentMe } from "@/lib/platform/agent-web";
import { AgentTop } from "./agent-top";
import { PortalDeskTop, PortalHead, PortalTabs } from "./portal-nav";

export function StShell(p: {
  shop: string;
  role: string;
  me: AgentMe;
  shopName: string;
  logoUrl: string | null;
  back: string;
  backLabel: string;
  title: ReactNode;
  sub?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <AgentTop me={p.me} />
      <PortalDeskTop shop={p.shop} role={p.role} agentName={p.me.identity.displayName} shopName={p.shopName} logoUrl={p.logoUrl} me={p.me} on="statements" />
      <PortalHead back={p.back} backLabel={p.backLabel} title={p.title} sub={p.sub} />
      <main className="pg wd stpg">{p.children}</main>
      <PortalTabs shop={p.shop} on="home" />
    </>
  );
}
