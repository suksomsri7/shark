// WO 6.1 — "การผูกบัญชีอัตโนมัติ" (§7.10) ย้ายออกจากหน้าผังบัญชีเดิมมาที่นี่
// (f8 ไม่มีบล็อกนี้บนหน้าผังบัญชี — แต่ยังต้องแก้ได้ ⇒ เข้าถึงจากแผงขวาของบัญชีที่ระบบใช้ลงบัญชีอัตโนมัติ)
import Link from "next/link";
import { requireAccountPage } from "@/lib/modules/account/guard";
import { listLedgers, listMappings, mappingKeyLabel } from "@/lib/modules/account/coa";
import { setMappingFormAction } from "../actions";
import { PageHeader } from "@/components/ui/PageHeader";
import { Section } from "@/components/ui/Section";
import { SubmitButton } from "@/components/ui/SubmitButton";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ warnKey?: string; warnTo?: string; warn?: string; saved?: string; err?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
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
      {sp.err && (
        <p role="alert" className="text-sm text-[color:var(--color-danger)]" data-testid="mapping-err">
          {sp.err}
        </p>
      )}
      <Section title="รายการผูกบัญชี">
        {mappings.map((m) => {
          // audit 1214 รอบ 2 (C5) ▸ บัญชีผิดหมวด: ยังไม่บันทึก — แสดงคำเตือนใต้แถว + ปุ่มยืนยัน (ด่านจริงอยู่ที่ setMapping ฝั่ง server) ◂
          const warnHere = sp.warnKey === m.key && !!sp.warnTo && active.some((l) => l.id === sp.warnTo);
          const target = warnHere ? active.find((l) => l.id === sp.warnTo) : undefined;
          return (
          <div key={m.key} id={`map-${m.key}`} className="flex flex-col gap-1" data-testid={`mapping-row-${m.key}`}>
          <form action={setMappingFormAction} className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:gap-2">
            <input type="hidden" name="systemId" value={systemId} />
            <input type="hidden" name="key" value={m.key} />
            <span className="shrink-0 text-sm sm:w-48" title={m.key}>
              {mappingKeyLabel(m.key)}
            </span>
            <div className="flex min-w-0 flex-1 items-center gap-2">
            <select name="accountId" defaultValue={warnHere ? sp.warnTo : m.accountId} className="input min-w-0 flex-1" aria-label={`บัญชีของ ${m.key}`} data-testid={`mapping-select-${m.key}`}>
              {active.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} {l.name}
                </option>
              ))}
            </select>
            <SubmitButton variant="ghost">บันทึก</SubmitButton>
            </div>
          </form>
          {sp.saved === m.key && !warnHere && (
            <p className="text-xs text-[color:var(--color-muted)] sm:ml-48" data-testid={`mapping-saved-${m.key}`}>
              บันทึกแล้ว
            </p>
          )}
          {warnHere && target && (
            <div role="alert" className="rounded-lg border border-[color:var(--color-warn,#b45309)] bg-[color:var(--color-surface-2)] p-3 text-sm sm:ml-48" data-testid={`mapping-warn-${m.key}`}>
              <p className="font-medium">ยังไม่ได้บันทึก — บัญชีนี้อาจไม่ใช่หมวดที่ควรใช้</p>
              <p className="mt-1">{sp.warn}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <form action={setMappingFormAction}>
                  <input type="hidden" name="systemId" value={systemId} />
                  <input type="hidden" name="key" value={m.key} />
                  <input type="hidden" name="accountId" value={target.id} />
                  <input type="hidden" name="ackTypeMismatch" value="1" />
                  <SubmitButton variant="ghost" data-testid={`mapping-ack-${m.key}`}>
                    ยืนยันใช้ {target.code} {target.name}
                  </SubmitButton>
                </form>
                <Link href={`${base}/accounts/mapping#map-${m.key}`} className="text-[color:var(--color-muted)] underline" data-testid={`mapping-ack-cancel-${m.key}`}>
                  ไม่เปลี่ยน
                </Link>
              </div>
            </div>
          )}
          </div>
          );
        })}
      </Section>
      <Link href={`${base}/accounts`} className="text-sm text-[color:var(--color-muted)]">
        ← กลับไปผังบัญชี
      </Link>
    </div>
  );
}
