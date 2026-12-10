// /agent — ร้านของฉัน (RUN TRIPS A1.2b รอบ b · C11 · C24) · ต้องเข้าระบบ
// 🔴 อ่าน myAgentAccounts สดทุกคำขอ · ซ่อนร้านที่ปิดแล้ว (มติจอ) · ส่งลูกข่ายเฉพาะ slug/ชื่อ/สถานะ/บทบาท (ไม่มี agentAccountId) · หน้า GET ไม่เขียน (ไม่เรียก selectAgentAccount)
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { myAgentAccounts } from "@/lib/platform/agent-auth";
import { agentPage, withAgentToken } from "@/lib/platform/agent-web";
import { AGENT_METADATA } from "./_lib/meta";
import { portalLoginHref } from "./_lib/need";
import { AgentTop } from "./_ui/agent-top";
import { ShopsScreen, type ShopItem } from "./_ui/shops";

export const metadata: Metadata = AGENT_METADATA;

const ORDER: Record<string, number> = { ACTIVE: 0, INVITED: 1, PENDING: 2, SUSPENDED: 3 };

export default agentPage(async ({ req }) => {
  const mine = await withAgentToken(req, (t) => myAgentAccounts(t));
  if (!mine.ok && mine.code === "FORBIDDEN") redirect("/agent/login");
  if (!mine.ok) throw new Error("AGENT_SHOPS_UNAVAILABLE");
  const items: ShopItem[] = mine.items
    .filter((i) => i.status in ORDER)
    .map((i) => ({ slug: i.shopSlug, name: i.shopName, status: i.status as ShopItem["status"], role: i.role }))
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.name.localeCompare(b.name));
  const canApply = req.me.role === "OWNER" || req.me.role === "ADMIN";
  return (
    <>
      <AgentTop me={req.me} />
      <main className="pg">
        <ShopsScreen items={items} publicCode={req.me.identity.publicCode} canApply={canApply} portalHref={portalLoginHref()} />
      </main>
    </>
  );
});
