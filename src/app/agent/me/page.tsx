// /agent/me — บัญชีของฉัน (RUN TRIPS A1.2b รอบ b · C12 · C14) · ต้องเข้าระบบ
// ส่งลูกข่ายเฉพาะชื่อ/บทบาท/ชื่อเอเจนซี่/รหัส AG- และจำนวน (ไม่มี id ภายใน · ไม่มีอีเมลเข้าระบบ — บริการไม่คืนค่านี้)
import type { Metadata } from "next";
import { agentTeam, myAgentAccounts } from "@/lib/platform/agent-auth";
import { agentPage, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../_lib/meta";
import { needAgent, portalLoginHref } from "../_lib/need";
import { AgentTop } from "../_ui/agent-top";
import { MeScreen } from "../_ui/me";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe }) => {
    const req = await needAgent(maybe, "/agent/me");
    const team = await withAgentToken(req, (t) => agentTeam(t));
    const mine = await withAgentToken(req, (t) => myAgentAccounts(t));
    const teamCount = team.ok ? team.items.filter((m) => m.status === "ACTIVE").length : 1;
    const shopCount = mine.ok ? new Set(mine.items.filter((i) => i.status !== "CLOSED").map((i) => i.shopSlug)).size : 0;
    const role = req.me.role;
    return (
      <>
        <AgentTop me={req.me} />
        <main className="pg">
          <MeScreen
            name={req.me.displayName}
            role={role}
            agency={req.me.identity.displayName}
            code={req.me.identity.publicCode}
            teamCount={teamCount}
            shopCount={shopCount}
            isOwner={role === "OWNER"}
            canManage={role === "OWNER" || role === "ADMIN"}
            portalHref={portalLoginHref()}
          />
        </main>
      </>
    );
  },
  { public: true },
);
