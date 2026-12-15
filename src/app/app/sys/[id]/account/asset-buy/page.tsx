import { requireAccountPage } from "@/lib/modules/account/guard";
import { ExpenseListPage } from "@/lib/modules/account/expense-page";
import type { AccountDocType } from "@prisma/client";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    tab?: string;
    docType?: string;
    q?: string;
    page?: string;
    size?: string;
    contact?: string;
    preset?: string;
    from?: string;
    to?: string;
    sort?: string;
    err?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  await requireAccountPage(id, "account.expense.view"); // WO 0.2: ด่านสิทธิ์ก่อนโหลดข้อมูล · WO 0.3: หน้าอ่านอย่างเดียว = doc.view (doc.create ครอบให้อยู่แล้ว)
  const docType = (sp.docType === "PURCHASE_TAX_INVOICE" ? "PURCHASE_TAX_INVOICE" : "ASSET_PURCHASE") as AccountDocType;
  return <ExpenseListPage systemId={id} docType={docType} variant="asset" searchParams={sp} err={sp.err} />;
}
