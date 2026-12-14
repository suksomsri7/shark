// WO 6.1 — "การผูกบัญชีอัตโนมัติ" (§7.10) ย้ายออกจากหน้าผังบัญชีเดิมมาที่นี่
// (f8 ไม่มีบล็อกนี้บนหน้าผังบัญชี — แต่ยังต้องแก้ได้ ⇒ เข้าถึงจากแผงขวาของบัญชีที่ระบบใช้ลงบัญชีอัตโนมัติ)
import Link from "next/link";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { listLedgers, listMappings, mappingKeyLabel } from "@/lib/modules/account/coa";
import { setMappingFormAction } from "../actions";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SubmitButton } from "@/components/ui/SubmitButton";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { tenantId, systemId } = await requireAccountPage(id, "account.mapping.manage");
  const base = `/app/sys/${id}/account`;
  const [ledgers, mappings] = await Promise.all([listLedgers({ tenantId, systemId }), listMappings({ tenantId, systemId })]);
  const active = ledgers.filter((l) => !l.archivedAt);

  return (
    <div className="flex max-w-3xl flex-col gap-4 pb-16">
      <PageHeader
        title="การผูกบัญชีอัตโนมัติ"
        back={{ href: `${base}/accounts`, label: "ผังบัญชี" }}
        desc="ระบบใช้บัญชีเหล่านี้ตอนลงบัญชีอัตโนมัติ — เปลี่ยนได้ถ้าต้องการผังเฉพาะ"
      />
      <Section title="รายการผูกบัญชี">
        {mappings.map((m) => (
          <form key={m.key} action={setMappingFormAction} className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-2">
            <input type="hidden" name="systemId" value={systemId} />
            <input type="hidden" name="key" value={m.key} />
            <span className="shrink-0 text-sm sm:w-48" title={m.key}>
              {mappingKeyLabel(m.key)}
            </span>
            <div className="flex min-w-0 flex-1 items-center gap-2">
            <select name="accountId" defaultValue={m.accountId} className="input min-w-0 flex-1" aria-label={`บัญชีของ ${m.key}`}>
              {active.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} {l.name}
                </option>
              ))}
            </select>
            <SubmitButton variant="ghost">บันทึก</SubmitButton>
            </div>
          </form>
        ))}
      </Section>
      <Link href={`${base}/accounts`} className="text-sm text-[color:var(--color-muted)]">
        ← กลับไปผังบัญชี
      </Link>
    </div>
  );
}
