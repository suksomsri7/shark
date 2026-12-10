// /agent/join#<กุญแจ> — เข้าร่วมทีมเอเจนซี่ (RUN TRIPS A1.2b รอบ b · C9 · C10 · C19)
// 🔴 เปลือกสาธารณะ (S4): กุญแจอยู่ใน fragment (ไม่ถึงเซิร์ฟเวอร์) — หน้านี้ไม่อ่านพารามิเตอร์ของ URL · ลูกข่ายอ่าน fragment แล้วลบทันที · ไม่มีทรัพยากรภายนอก · noindex + no-referrer
import type { Metadata } from "next";
import { AGENT_AUTH_LIMITS } from "@/lib/platform/agent-auth";
import { agentPage } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../_lib/meta";
import { portalLoginHref } from "../_lib/need";
import { PublicTop } from "../_ui/kit";
import { JoinScreen } from "../_ui/join";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async () => (
    <>
      <PublicTop />
      <main className="pg">
        <JoinScreen ttlMin={AGENT_AUTH_LIMITS.codeTtlMin} portalHref={portalLoginHref()} />
      </main>
    </>
  ),
  { public: true },
);
