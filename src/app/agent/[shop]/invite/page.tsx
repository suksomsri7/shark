// /agent/[shop]/invite#<กุญแจเชิญ> — ตอบรับคำเชิญของร้าน (RUN TRIPS A1.2b รอบ b · C6 · C7 · C8 · C18 · C20)
// 🔴 เปลือกสาธารณะ (S4): กุญแจอยู่ใน fragment (ไม่ถึงเซิร์ฟเวอร์) — หน้านี้ไม่อ่านพารามิเตอร์ของ URL นอกจาก slug · ลูกข่ายอ่าน fragment แล้วลบทันที ·
//    เข้าระบบในหน้าเดียวกัน · ผู้ใช้กดตอบรับเอง (กันตัวกรองลิงก์ในอีเมลใช้กุญแจทิ้ง) · ไม่มีทรัพยากรภายนอก · noindex + no-referrer
// ชื่อร้าน: รู้เฉพาะเมื่อผู้ใช้มีแถวกับร้านนี้อยู่แล้ว (myAgentAccounts) — ไม่งั้นแสดง slug จาก URL (ไม่มีบริการอ่านชื่อร้านก่อนตอบรับ)
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AGENT_AUTH_LIMITS, myAgentAccounts } from "@/lib/platform/agent-auth";
import { agentPage, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../../_lib/meta";
import { portalLoginHref, shopSlugOf } from "../../_lib/need";
import { AgentTop } from "../../_ui/agent-top";
import { PublicTop } from "../../_ui/kit";
import { InviteScreen } from "../../_ui/invite";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req, params }) => {
    const slug = shopSlugOf((await params).shop);
    if (!slug) notFound();
    let shopName = slug;
    if (req) {
      const mine = await withAgentToken(req, (t) => myAgentAccounts(t));
      const hit = mine.ok ? mine.items.find((i) => i.shopSlug === slug) : undefined;
      if (hit) shopName = hit.shopName;
    }
    return (
      <>
        {req ? <AgentTop me={req.me} /> : <PublicTop />}
        <main className="pg">
          <InviteScreen
            slug={slug}
            shopName={shopName}
            me={req ? { agency: req.me.identity.displayName, code: req.me.identity.publicCode, role: req.me.role } : null}
            ttlMin={AGENT_AUTH_LIMITS.codeTtlMin}
            portalHref={portalLoginHref()}
            viaLink
          />
        </main>
      </>
    );
  },
  { public: true },
);
