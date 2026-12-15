// WO 1.7 — หน้าเอกสาร 1 ใบของใบรวมจ่าย (CP) — DocDetailPage แสดง "เอกสารในกลุ่ม" แทนตารางรายการ
import Link from "next/link";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { ExpenseDetailPage } from "@/lib/modules/account/expense-page";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ err?: string; tab?: string; msg?: string }>;
}) {
  const { id, docId } = await params;
  const sp = await searchParams;
  await requireAccountPage(id, "account.expense.view");
  return (
    <>
      {/* ACC T6.10 ▸ ไฟล์รายการโอนจากใบลูกที่ยังค้างของใบรวมจ่ายนี้ (ระบบไม่ส่งไปธนาคาร) ◂ */}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm print:hidden" data-testid="cp-payfile-link">
        <Link href={`/app/sys/${id}/account/payment-files?group=${docId}`} className="btn btn-ghost btn-sm">ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง)</Link>
        <span className="text-xs text-[color:var(--color-muted)]">สร้างไฟล์รายการโอนจากใบในกลุ่มที่ยังค้าง — ตรวจกับธนาคารก่อนใช้</span>
      </div>
      <ExpenseDetailPage systemId={id} docId={docId} slug="combined-payment" err={sp.err} tab={sp.tab} msg={sp.msg} />
    </>
  );
}
