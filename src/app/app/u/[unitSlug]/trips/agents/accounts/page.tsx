import { notFound } from "next/navigation";
import { requireUnit } from "@/lib/core/context";
import { evaluate, type MembershipCtx } from "@/lib/core/rbac";
import { env } from "@/lib/env";
import { tripsPageGate } from "@/lib/modules/trips";
import { getAgentAccount, listAgentAccounts, listAgentTiers, type ShopAgentAccountDTO, type ShopAgentListItem } from "@/lib/modules/agency";
import { agentAccountTransitionAction, inviteAgentAction, lookupAgentCodeAction, removeAgentMemberAction, updateAgentProfileAction } from "@/lib/actions/agent-accounts";
import TripsForbidden from "@/components/trips/TripsForbidden";
import AgentsAccounts, { type AgentsPerms } from "@/components/trips/AgentsAccounts";

type SearchP = Promise<{ [k: string]: string | string[] | undefined }>;
const one = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v.length <= 64 && /^[A-Za-z0-9_-]+$/.test(v) ? v : undefined);

// TRIPS A1.2b รอบ c ▸ จอ "บัญชีเอเจนซี่" ของร้าน (ภาพ 04c-shop-agents C28–C34 · ใบ A1.2b §1 c · A1.2.md §7)
//   หน้าบาง: ด่านแท็บ → รายการ (listAgentAccounts · ไม่เกิน 500 แถว) + รายละเอียดของ ?a=<id> (getAgentAccount) + ระดับ (listAgentTiers) → คอมโพเนนต์
//   🔴 สิทธิ์ตรวจที่บริการเสมอ · หน้าใช้สิทธิ์เพื่อซ่อน/ปิดปุ่มเท่านั้น (เขียน = สิทธิ์ของการกระทำ + ไม่จำกัดสาขา ตาม A1.2.md §7.1)
//   🔴 ไม่มีเลขภาษี/บัญชีเต็มใน DTO (4 ตัวท้าย) · action ผูก unitSlug ของหน้า (ไม่รับ tenant/unit จากฟอร์ม)
export default async function TripsAgentAccountsPage({ params, searchParams }: { params: Promise<{ unitSlug: string }>; searchParams: SearchP }) {
  const { unitSlug } = await params;
  const sp = await searchParams;
  const { auth, unit } = await requireUnit(unitSlug);
  const ctx = { tenantId: auth.active.tenantId, actorUserId: auth.user.id };
  const g = await tripsPageGate(ctx, { unitId: unit.id, page: "agents" });
  if (!g.ok) {
    if (g.code === "FORBIDDEN") return <TripsForbidden />;
    notFound();
  }
  const p = auth.active.permissions;
  const m: MembershipCtx = {
    role: auth.active.role,
    unitAccess: Array.isArray(auth.active.unitAccess) ? auth.active.unitAccess.filter((x): x is string => typeof x === "string") : [],
    permissions: typeof p === "object" && p !== null && !Array.isArray(p) ? (p as Record<string, unknown>) : {},
  };
  const unrestricted = m.role === "OWNER" || m.unitAccess.includes("*");
  const can = (a: string) => evaluate(m, { module: "agency", action: a });
  const w = (a: string) => unrestricted && can(a);
  const perms: AgentsPerms = { invite: w("agency.account.invite"), approve: w("agency.account.approve"), suspend: w("agency.account.suspend"), edit: w("agency.account.edit"), money: w("agency.account.money"), tier: unrestricted && evaluate(m, { module: "agency", action: "agency.rate.edit" }), unitLimited: !unrestricted };
  // r1 (ผู้ตรวจรอบ c ข้อ 2): ใบสมัครรออนุมัติโหลดครบเสมอ (ตัวกรองสถานะแยก) · สถานะอื่นโหลดถึงเพดาน 500 — เหลือ ⇒ truncated (จอบอก + ไม่แสดงตัวนับที่ไม่ครบ)
  const loadAll = async (status: "PENDING" | undefined, pages: number): Promise<{ items: ShopAgentListItem[]; more: boolean } | "FORBIDDEN"> => {
    const out: ShopAgentListItem[] = [];
    let cursor: string | undefined;
    for (let i = 0; i < pages; i++) {
      const r = await listAgentAccounts(ctx, { limit: 100, ...(status ? { status } : {}), ...(cursor ? { cursor } : {}) });
      if (!r.ok) {
        if (r.code === "FORBIDDEN") return "FORBIDDEN";
        throw new Error("AGENT_ACCOUNTS_UNAVAILABLE");
      }
      out.push(...r.items);
      if (!r.nextCursor) return { items: out, more: false };
      cursor = r.nextCursor;
    }
    return { items: out, more: true };
  };
  const pending = await loadAll("PENDING", 50);
  const rest = pending === "FORBIDDEN" ? "FORBIDDEN" : await loadAll(undefined, 5);
  if (pending === "FORBIDDEN" || rest === "FORBIDDEN") return <TripsForbidden />;
  const seen = new Set(pending.items.map((i) => i.id));
  const items: ShopAgentListItem[] = [...pending.items, ...rest.items.filter((i) => !seen.has(i.id))];
  const truncated = rest.more;
  const selId = one(sp.a);
  let selected: ShopAgentAccountDTO | null = null;
  if (selId) {
    const d = await getAgentAccount(ctx, { agentAccountId: selId });
    if (d.ok) selected = d.account;
  }
  const tiersR = perms.approve ? await listAgentTiers(ctx) : null;
  const tiers = tiersR && tiersR.ok ? tiersR.tiers.filter((x) => x.active).map((x) => ({ code: x.code, name: x.name })) : [];
  let applyUrl = "";
  try {
    applyUrl = `${new URL(env.APP_URL).origin}/agent/${encodeURIComponent(auth.active.tenant.slug)}/apply`;
  } catch {
    applyUrl = "";
  }
  return (
    <AgentsAccounts
      unitSlug={unitSlug}
      unitName={unit.name}
      items={items}
      truncated={truncated}
      selected={selected}
      selectedMissing={!!selId && !selected}
      perms={perms}
      tiers={tiers}
      applyUrl={applyUrl}
      actions={{
        invite: inviteAgentAction.bind(null, unitSlug),
        lookup: lookupAgentCodeAction.bind(null, unitSlug),
        transition: agentAccountTransitionAction.bind(null, unitSlug),
        update: updateAgentProfileAction.bind(null, unitSlug),
        removeMember: removeAgentMemberAction.bind(null, unitSlug),
      }}
    />
  );
}
