import { loadAccountSystem } from "@/lib/modules/account/guard";
import { getSettings, accountFlyoutCounts } from "@/lib/modules/account/service";
import { accountNavFor, canOpenAccountHref } from "@/lib/modules/account/nav-access";
import { editorNewPath } from "@/lib/modules/account/doc-editor-config";
import { EDITOR_DOC_TYPES, canCreateDirect } from "@/lib/modules/account/doc-editor-config";
import { isGroupDocType } from "@/lib/modules/account/group";
import { AccountTabBar } from "@/components/account-v2/AccountTabBar";
import { AccountBreadcrumb } from "@/components/account-v2/AccountBreadcrumb";
import { BreadcrumbTailProvider } from "@/components/account-v2/breadcrumb-tail";
import { QuickCreate } from "@/components/account-v2/QuickCreate";
import { UndoToast } from "@/components/account-v2/UndoToast";

// Shell V2 (WO 0.4): แถบเมนูบัญชี 9 หมวด (แทน sidebar เดิม) + breadcrumb เหนือเนื้อหา
// เนื้อหาเต็มความกว้างแล้ว (ไม่มี sidebar แบ่งซ้าย) — เมนูอยู่ใน AccountTabBar ทั้งเดสก์ท็อป/มือถือ
export default async function AccountLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { tenantId, systemId, auth } = await loadAccountSystem(id);
  const base = `/app/sys/${id}/account`;
  const [settings, counts] = await Promise.all([
    getSettings(tenantId, systemId),
    accountFlyoutCounts(tenantId, systemId),
  ]);
  // U15/UR8: แหล่งเมนูกลางที่รู้สิทธิ์ตัวเดียว — แถบแท็บ ⌘K และ breadcrumb อ่านจากก้อนนี้ (ชุดเต็มใช้หาชื่อหน้าเท่านั้น)
  const nav = accountNavFor(auth, base, settings.vatRegistered);
  const groups = nav.groups;
  // WO 9.4 (§0.3 ข้อ 3) — ชนิดเอกสารที่ ⌘K "สร้างด่วน" พาไปสร้างตรงได้ (ไม่รวมที่แปลงมาเท่านั้น/เอกสารกลุ่ม
  // ซึ่งต้องเลือกใบลูกก่อนในฟอร์มพิเศษของตัวเอง — GroupNewPage) · คำนวณจากรายการ static (0 query เพิ่ม)
  // UR8: ⌘K ไม่เสนอชนิดที่ผู้ใช้เปิดฟอร์มสร้างไม่ได้
  const createDocTypes = EDITOR_DOC_TYPES.filter(
    (d) => canCreateDirect(d.docType) && !isGroupDocType(d.docType) && canOpenAccountHref(auth, base, editorNewPath(base, d.docType)),
  ).map(
    (d) => ({ docType: d.docType, label: d.label, route: d.route, side: d.side }),
  );

  return (
    // WO 9.4 — UndoToast ครอบทั้งต้นไม้ (provider ของ useUndoToast) ให้ทุกปุ่ม/แผงในหน้าเรียก toast "เลิกทำ" ได้
    <UndoToast base={base} systemId={id}>
      {/* audit 1214 RV3 (Found 1) ▸ ทุกหน้าใต้ /account: เว้นล่างเท่าโซนปุ่มลอย "L" ในแอป (globals.css [data-fab-pad] · นอกแอป = 0) ⇒ ปุ่ม/ลิงก์ตัวสุดท้ายของหน้าเลื่อนพ้นปุ่มได้เสมอ ◂ */}
      <div className="flex flex-col gap-4" data-fab-pad="">
        {/* ACC T1.1 ▸ แถบเมนูบัญชี + เบรดครัมบ์ ไม่ขึ้นบนกระดาษ (ทุกหน้าพิมพ์ของ /account) ◂ */}
        <div className="contents print:hidden">
          <AccountTabBar groups={groups} base={base} counts={counts} />
        </div>
        {/* WO 3.4: provider ครอบทั้ง breadcrumb และเนื้อหา — หน้ารายละเอียดเติมชื่อแถวต่อท้าย breadcrumb ได้ */}
        <BreadcrumbTailProvider>
          <div className="contents print:hidden">
            <AccountBreadcrumb groups={nav.all} allowedHrefs={nav.allowedHrefs} base={base} />
          </div>
          <div className="min-w-0">{children}</div>
        </BreadcrumbTailProvider>
        {/* ⌘K ใช้ได้ทุกหน้าในโมดูลบัญชี — ทางเข้ารอง: ปุ่ม "+ สร้างเอกสาร" เดิม (DashCreateMenu) */}
        <QuickCreate base={base} systemId={id} navGroups={groups} createDocTypes={createDocTypes} />
      </div>
    </UndoToast>
  );
}
