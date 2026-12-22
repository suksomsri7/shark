// เปลือกคงที่ของพอร์ทัลเอเจนซี่ /agent/** (RUN TRIPS A1.2b รอบ b)
// 🔴 F-AG11: ไม่อ่านข้อมูลผู้ใช้ · ไม่ async · ไม่ import agent-web/agent-auth — หัวจอที่มีชื่อเอเจนซี่วาดโดยหน้าที่ผ่าน agentPage
import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@/components/agent/agent.css";
import { AGENT_METADATA } from "./_lib/meta";
import { OneTimeHost } from "./_ui/one-time-box";

export const metadata: Metadata = AGENT_METADATA;

export default function AgentLayout({ children }: { children: ReactNode }) {
  // OneTimeHost: กล่องความลับแสดงครั้งเดียวต้องอยู่นอกหน้า (หน้าโหลดซ้ำล้ม/ถูกถอด กล่องต้องไม่หาย)
  return (
    <div className="agp">
      <OneTimeHost>{children}</OneTimeHost>
    </div>
  );
}
