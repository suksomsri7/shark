import { getTranslations } from "next-intl/server";
import { requireTenant } from "@/lib/core/context";
import { listExternalApprovals } from "@/lib/ai/external-approvals";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { ApprovalList } from "./ApprovalList";

// หน้า "รออนุมัติจาก AI" (ใบงาน H2) — ข้อเสนอจาก AI ภายนอก (MCP ทางคีย์ API + แอปที่เชื่อม OAuth) ที่คนต้องกดยืนยัน
//   แยกจาก /app/approvals (สายอนุมัติของธุรกิจ) · ไม่ขึ้นกับสวิตช์ AI ของเราเอง · รายการ/สิทธิ์ = กล่องเดียวกับแอป (external-approvals.ts)
export default async function AiInboxPage() {
  const auth = await requireTenant();
  const [items, t] = await Promise.all([listExternalApprovals(auth.active.tenantId, auth.user.id), getTranslations("aiInbox")]);
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4" data-testid="ai-inbox">
      <PageHeader title={t("title")} desc={t("desc")} />
      <ApprovalList items={items} tenantId={auth.active.tenantId} />
      {items.length === 0 && <EmptyState text={t(auth.active.role === "OWNER" ? "empty" : "emptyNotOwner")} action={{ href: "/app/settings/api", label: t("emptyAction") }} data-testid="ai-inbox-empty-action" />}
    </div>
  );
}
