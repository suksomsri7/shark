// เปลือกคงที่ของพอร์ทัลเอเจนซี่ /agent/** (RUN TRIPS A1.2b รอบ b)
// 🔴 F-AG11: ไม่อ่านข้อมูลผู้ใช้ · ไม่ async · ไม่ import agent-web/agent-auth — หัวจอที่มีชื่อเอเจนซี่วาดโดยหน้าที่ผ่าน agentPage
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/components/agent/agent.css";
import { AGENT_METADATA } from "./_lib/meta";

export const metadata: Metadata = AGENT_METADATA;

export default function AgentLayout({ children }: { children: ReactNode }) {
  return <div className="agp">{children}</div>;
}
