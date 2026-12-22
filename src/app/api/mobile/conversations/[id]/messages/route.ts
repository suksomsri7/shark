// GET ข้อความในห้อง (จอแชทเปิดห้องเก่า) — listMessages เดิมผ่าน tenantDb (ข้าม tenant = ว่าง)
import { requireMobile, mobileError } from "@/lib/mobile/auth";
import { mobileDenied, mobileAiCtx, AI_CHAT } from "@/lib/mobile/guard";
import { listMessages } from "@/lib/ai/service";
import { canSeeConversationById } from "@/lib/ai/conversations";
import { isReadOnlyRoom, roomOriginOf } from "@/lib/ai/grant-room-origins";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  const g = await requireMobile(req);
  if (!g.ok) return mobileError(g);
  const denied = mobileDenied(g, AI_CHAT); // HOTFIX 2026-10-01: same key as the web door
  if (denied) return denied;
  const { id } = await ctx.params;
  const rows = await listMessages(mobileAiCtx(g), id); // CRM C5.5-G2: someone else's room = empty, like a missing id
  // รอบแก้ 22 ธ.ค. ▸ ห้องของผู้ช่วยภายนอก/งานอัตโนมัติ = `readOnly` + ที่มา — แอปรู้จากรหัสห้องไม่ได้ว่าเป็นห้องของแอปที่เชื่อม OAuth (เปิดจากรายการแชท/แจ้งเตือน) ◂
  //   เฉพาะห้องที่ผู้เรียกอ่านได้ (ด่านเดียวกับ listMessages) — ห้องของคนอื่น = ว่างแบบไม่มีห้อง ไม่บอกที่มา/ชื่อคีย์
  const readOnly = (await canSeeConversationById(mobileAiCtx(g), id)) && (await isReadOnlyRoom(g.ctx.tenantId, g.user.id, id));
  const origin = readOnly ? await roomOriginOf(g.ctx.tenantId, g.user.id, id) : undefined;
  return Response.json({
    ...(readOnly ? { readOnly: true } : {}),
    ...(origin ? { origin } : {}),
    messages: rows.map((m) => ({ id: m.id, role: m.role, content: m.content, createdAt: m.createdAt })),
  });
}
