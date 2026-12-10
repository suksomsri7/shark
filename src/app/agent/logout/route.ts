// POST /agent/logout — ทางสำรองของการออกจากระบบพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a · SN-3 · m10)
// 🔴 POST เท่านั้น (ไม่มี GET — ต่างจาก /logout ของพนักงาน) · ด่าน Host/Origin/content-type JSON + no-store อยู่ใน agentRoute
// body: {} = ออกเครื่องนี้ · { "all": true } = ออกทุกเครื่อง · ลบคุกกี้เอเจนซี่เสมอ · ไม่แตะคุกกี้พนักงาน
import { agentRoute, agentRouteJson, clearAgentSession } from "@/lib/platform/agent-web";

export const POST = agentRoute(async (req) => {
  const body = await agentRouteJson(req);
  if (!body) return Response.json({ ok: false, code: "VALIDATION" }, { status: 400 });
  const r = await clearAgentSession(body.all === true ? "all" : "this");
  return r.ok ? Response.json({ ok: true }) : Response.json(r, { status: 401 });
});
