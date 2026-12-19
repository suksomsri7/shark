// WO 3.2 — หน้าผู้ติดต่อ V2 (เขียนใหม่ทั้งหน้า แทนลิสต์เดิม WO 0.1/0.2) — DESIGN-SPEC-V2 §7.1 · f5-contacts.png
import { loadAccountSystem } from "@/lib/modules/account/guard";
import { accountCan } from "@/lib/modules/account/access";
import { ContactsPage } from "@/lib/modules/account/contacts-ui";
import { crmViewerOfSession } from "@/lib/modules/account/contact-links";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    q?: string;
    group?: string;
    page?: string;
    pageSize?: string;
    err?: string;
    bulkIds?: string;
    edit?: string;
  }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { tenantId, systemId, userId, auth } = await loadAccountSystem(id, { can: "account.contact.view" });
  return <ContactsPage tenantId={tenantId} systemId={systemId} id={id} searchParams={sp} crmViewer={crmViewerOfSession(userId, auth.active)} sides={{ revenue: accountCan(auth, "account.doc.view"), expense: accountCan(auth, "account.expense.view") }}
      perms={{ manage: accountCan(auth, "account.contact.manage"), merge: accountCan(auth, "account.contact.merge"), createRevenue: accountCan(auth, "account.doc.create"), createExpense: accountCan(auth, "account.expense.create") }} /* audit 1214 A2 ◂ */
    />;
}
