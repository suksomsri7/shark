import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/core/context";
import { prisma } from "@/lib/core/db";
import { systemDef } from "@/lib/systems";
import { RewardRedeemSection, canOpenRewardPage, rewardTabsFor } from "@/lib/modules/reward/ui";
import { PageHeader } from "@/components/ui/PageHeader";
import { ModuleTabs } from "@/components/module-tabs";

// หน้าย่อย "แลกรางวัล" ของระบบรางวัล — ฟอร์มแลกแต้มให้สมาชิก
export default async function RewardRedeemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const auth = await requireTenant();
  const sys = await prisma.appSystem.findFirst({ where: { id, tenantId: auth.active.tenantId, type: "REWARD" } });
  if (!sys) notFound();
  // Same key(s) as the page's server actions — without one the page is "not found" (404-not-403).
  if (!canOpenRewardPage(auth.active, "redeem")) notFound();
  const def = systemDef(sys.type);

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <PageHeader title={`${def?.icon ?? ""} ${sys.name}`.trim()} desc="แลกรางวัล — แลกแต้มให้สมาชิก" />
      <ModuleTabs items={rewardTabsFor(id, auth.active)} />
      <RewardRedeemSection systemId={id} />
    </div>
  );
}
