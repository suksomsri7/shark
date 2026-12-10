// /agent/login — เข้าสู่ระบบพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a โครง · รอบ b จอจริง C1–C4 · C15–C17 · C25–C27)
// 🔴 ผ่าน agentPage (ด่าน Host ก่อนอ่านคุกกี้) · หน้าไม่ตั้งคุกกี้ · ?next= ผ่าน safeNext ก่อนถึงลูกข่าย · noindex + no-referrer
// เข้าระบบอยู่แล้ว ⇒ ไปปลายทาง (next หรือ /agent) · มี next ⇒ แสดง "กรุณาเข้าสู่ระบบอีกครั้ง" (C25)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AGENT_AUTH_LIMITS } from "@/lib/platform/agent-auth";
import { agentPage, safeNext } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../_lib/meta";
import { portalLoginHref } from "../_lib/need";
import { LoginScreen } from "../_ui/login-screen";

export const metadata: Metadata = {
  ...AGENT_METADATA,
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default agentPage(
  async ({ req, searchParams }) => {
    const sp = await searchParams;
    const next = safeNext(sp.next);
    if (req) redirect(next);
    return <LoginScreen next={next} again={next !== "/agent"} ttlMin={AGENT_AUTH_LIMITS.codeTtlMin} portalHref={portalLoginHref()} />;
  },
  { public: true },
);
