// /api/v1/agent/{shop}/… — REST ของเอเจนซี่ (อ่านอย่างเดียว · คีย์ API `shark_ag_…` เท่านั้น) · RUN TRIPS A2.4 b
// route บาง: ทุกอย่างอยู่ที่ platform/agent-api.ts (ประตูคีย์ · เส้นทาง · ซอง) · อ่านจาก req เท่านั้น
import { agentApiGet, agentApiHead, agentApiMethodNotAllowed, agentApiOptions, type AgentApiParams } from "@/lib/platform/agent-api";

type Ctx = { params: Promise<AgentApiParams> };

export async function GET(req: Request, ctx: Ctx): Promise<Response> {
  return agentApiGet(req, ctx.params);
}
export async function POST(): Promise<Response> {
  return agentApiMethodNotAllowed();
}
export async function PUT(): Promise<Response> {
  return agentApiMethodNotAllowed();
}
export async function PATCH(): Promise<Response> {
  return agentApiMethodNotAllowed();
}
export async function DELETE(): Promise<Response> {
  return agentApiMethodNotAllowed();
}
export async function HEAD(): Promise<Response> {
  return agentApiHead();
}
export async function OPTIONS(): Promise<Response> {
  return agentApiOptions();
}
