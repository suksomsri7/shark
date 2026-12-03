import { notFound, redirect } from "next/navigation"; // HR VIS-5e · A ◂ F2-3
import { requestLeaveAction } from "@/lib/modules/hr/actions"; // HR VIS-5e · A ◂ F2-3
import thMessages from "@/messages/th/common.json"; // HR VIS-5e · A ◂ F2-3
import { requireTenant } from "@/lib/core/context";
import { prisma } from "@/lib/core/db";
import { systemDef } from "@/lib/systems";
import { hrViewerOf, requireHrPage } from "@/lib/modules/hr/privacy"; // HR PRIV-3 ▸ ด่านหน้าตามบทบาท ◂
import { HrLeaveSection, hrTabsFor } from "@/lib/modules/hr/ui"; // HR H2.10 ▸ hrTabsFor ◂
import { HrOtSection } from "@/lib/modules/hr/ui"; // HR H2.9 ▸ คำขอ OT (ภาพ 05) ◂
import { PageHeader } from "@/components/ui/PageHeader";
import { ModuleTabs } from "@/components/module-tabs";
import { getTranslations } from "next-intl/server"; // HR VIS-5e · A ◂ L2

// HR VIS-5e · A ▸ F2-3: ยื่นใบลาไม่ผ่าน = กลับมาหน้านี้พร้อมรหัสคงที่ (?lmsg=) แล้วแสดงข้อความ hr.leave.requestMsg — ไม่มีข้อความอิสระบน URL ◂
const LEAVE_REQUEST_CODES = Object.keys(thMessages.hr.leave.requestMsg); // HR VIS-5e · A ◂ F2-3 รายการรหัสที่อนุญาต = คีย์ของบล็อกข้อความ
async function requestLeaveFromPage(systemId: string, fd: FormData): Promise<void> { // HR VIS-5e · A ◂ F2-3
  "use server";
  const r = await requestLeaveAction(fd);
  const path = `/app/sys/${encodeURIComponent(systemId)}/hr/leave`;
  redirect(r.ok ? path : `${path}?lmsg=${encodeURIComponent(r.code)}`);
}

// หน้าย่อย "ใบลา" ของระบบ HR — ใบลารออนุมัติ + ยื่นใบลา + ประวัติการลา
export default async function HrLeavePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams?: Promise<{ lmsg?: string | string[] }> }) { // HR VIS-5e · A ◂ F2-3
  const { id } = await params;
  const lmsg = (await searchParams)?.lmsg; // HR VIS-5e · A ◂ F2-3
  const flash = typeof lmsg === "string" && LEAVE_REQUEST_CODES.includes(lmsg) ? lmsg : undefined; // HR VIS-5e · A ◂ F2-3
  const auth = await requireTenant();
  const sys = await prisma.appSystem.findFirst({ where: { id, tenantId: auth.active.tenantId, type: "HR" } });
  if (!sys) notFound();
  if (!requireHrPage(hrViewerOf(auth), "leave")) notFound(); // HR PRIV-3 ▸ ไม่มีสิทธิ์หน้านี้ = 404 เดียวกับรหัสระบบที่ไม่มีอยู่ (ก่อนอ่านข้อมูลใด ๆ) ◂
  const def = systemDef(sys.type);

  return (
    <div className="flex w-full max-w-[1200px] flex-col gap-5">{/* HR VIS-5e · A ◂ ความกว้างหน้า HR ปกติ (แถบแท็บบรรทัดเดียวที่ 1440) */}
      <PageHeader title={`${def?.icon ?? ""} ${sys.name}`.trim()} desc={(await getTranslations("hr.nav"))("descLeave")} /* HR VIS-5e · A ◂ L2 */ />
      {/* HR H2.10 ▸ แท็บตามผู้ดู (hrNavFilter) ◂ */}
      <ModuleTabs items={await hrTabsFor(id)} wrap /* HR VIS-5e · A ◂ Y1 */ />
      <HrLeaveSection systemId={id} flash={flash} onRequest={requestLeaveFromPage.bind(null, id)} />{/* HR VIS-5e · A ◂ F2-3 */}
      <HrOtSection systemId={id} /> {/* HR H2.9 ◂ */}
    </div>
  );
}
