// WO 1.8 §8.5 — นำเข้าเอกสาร (รายรับ/รายจ่าย) จาก CSV — ตัวช่วย ImportWizard กลาง (ดู import-shared.ts/import-actions.ts)
import { notFound } from "next/navigation";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { accountCan } from "@/lib/modules/account/access";
import { ImportWizard } from "@/components/account-v2/ImportWizard";
import { importKindOf, importKindSideViewAction } from "@/lib/modules/account/import-shared";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ side?: string }>;
}) {
  const { id } = await params;
  const { side } = await searchParams;
  const { systemId, auth } = await requireAccountPage(id, "account.import");
  const base = `/app/sys/${id}/account`;
  const isExpense = side === "expense";
  const kind = importKindOf("documents", isExpense ? "expense" : "revenue");
  // รวม m2 ▸ นำเข้าเอกสารฝั่งที่ดูไม่ได้ = ไม่พบ (แบบเดียวกับหน้ารายการฝั่งนั้น) ◂
  const sideView = importKindSideViewAction(kind);
  if (sideView && !accountCan(auth, sideView)) notFound();
  const backHref = isExpense ? `${base}/expense` : `${base}/docs/INVOICE`;

  return (
    <ImportWizard
      systemId={systemId}
      kind={kind}
      title={isExpense ? "นำเข้าเอกสารรายจ่าย" : "นำเข้าเอกสารรายรับ"}
      backHref={backHref}
      templateHref={`${base}/import/template?kind=${kind}`}
    />
  );
}
