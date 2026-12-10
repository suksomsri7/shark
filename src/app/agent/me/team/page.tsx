// /agent/me/team — ทีมของเอเจนซี่ (RUN TRIPS A1.2b รอบ b · C13) · ต้องเข้าระบบ
// 🔴 รายชื่อส่งลูกข่ายแบบไม่มี id (ชื่อ · บทบาท · สถานะ · ตัวเอง) ตามลำดับเดียวกับบริการ — action จัดการทีมอ้างลำดับ + ลายนิ้วมือ
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { agentTeam } from "@/lib/platform/agent-auth";
import { agentPage, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "../../_lib/meta";
import { needAgent, portalLoginHref } from "../../_lib/need";
import { AgentTop } from "../../_ui/agent-top";
import { TeamScreen, type Member } from "../../_ui/team";

export const metadata: Metadata = AGENT_METADATA;

export default agentPage(
  async ({ req: maybe }) => {
    const req = await needAgent(maybe, "/agent/me/team");
    const team = await withAgentToken(req, (t) => agentTeam(t));
    if (!team.ok && team.code === "FORBIDDEN") redirect("/agent/login");
    if (!team.ok) throw new Error("AGENT_TEAM_UNAVAILABLE");
    const members: Member[] = team.items.map((m) => ({ name: m.displayName, role: m.role, status: m.status, me: m.me }));
    return (
      <>
        <AgentTop me={req.me} />
        <main className="pg">
          <TeamScreen agency={req.me.identity.displayName} myRole={req.me.role} members={members} portalHref={portalLoginHref()} />
        </main>
      </>
    );
  },
  { public: true },
);
