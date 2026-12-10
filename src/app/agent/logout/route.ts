// POST /agent/logout — ทางสำรองของการออกจากระบบพอร์ทัลเอเจนซี่ (RUN TRIPS A1.2b รอบ a · SN-3 · m10)
// 🔴 POST เท่านั้น (ไม่มี GET — ต่างจาก /logout ของพนักงาน) · ด่าน Host/Origin/content-type JSON + no-store อยู่ใน agentRoute
// body: {} = ออกเครื่องนี้ · { "all": true } = ออกทุกเครื่อง · ลบคุกกี้เอเจนซี่เสมอ · ไม่แตะคุกกี้พนักงาน
import { agentRoute, agentRouteJson, clearAgentSession } from "@/lib/platform/agent-web";

export const POST = agentRoute(async (req) => {
  const b = await agentRouteJson(req);
  if (!b.ok) return Response.json({ ok: false, code: b.status === 413 ? "TOO_LARGE" : "VALIDATION" }, { status: b.status });
  const r = await clearAgentSession(b.body.all === true ? "all" : "this");
  return r.ok ? Response.json({ ok: true }) : Response.json(r, { status: 401 });
});
