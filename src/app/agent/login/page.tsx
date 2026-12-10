// /agent/login — หน้าเปลือกเข้าสู่ระบบพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a · SN-4 · OC-5)
// รอบ a: ยังไม่มีแบบ/ข้อความจริง (รอบ b ใส่จอตามภาพ 04c + ข้อความ th/en) — มีไว้ให้ action ขอรหัส/ยืนยันอยู่ใน manifest และให้ด่านหัวตอบ H2 ตรวจได้
// 🔴 ผ่าน agentPage (ด่าน Host ก่อนอ่านคุกกี้) · หน้าไม่ตั้งคุกกี้ · ?next= ผ่าน safeNext ก่อนถึงลูกข่าย · noindex + no-referrer
import type { Metadata } from "next";
import { agentPage, safeNext } from "@/lib/platform/agent-web";
import { AgentLoginShell } from "./login-shell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default agentPage(
  async ({ searchParams }) => {
    const sp = await searchParams;
    return <AgentLoginShell next={safeNext(sp.next)} />;
  },
  { public: true },
);
