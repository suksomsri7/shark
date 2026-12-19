import { DateInput } from "@/components/account-v2/DateInput";
import Link from "next/link";
import { canSeePayroll } from "@/lib/modules/account/payroll-mask"; // audit 1214 A2 (มติข้อ 12) ◂
import { loadAccountSystem, accountPageGate } from "@/lib/modules/account/guard";
import { assertAccountCan, mc } from "@/lib/modules/account/access";
import { listLedgers } from "@/lib/modules/account/coa";
import { generalLedger } from "@/lib/modules/account/journal-v2";
import { PageHeader } from "@/components/ui/PageHeader";
import { FormField } from "@/components/ui/FormField";
import { EmptyState } from "@/components/ui/EmptyState";
import { DataTable } from "@/components/ui/DataList";
import { MoneyText } from "@/components/ui/MoneyText";
import { formatDateTh } from "@/lib/ui/date";

// แยกประเภท: ยอดยกมา + movement รายบรรทัด + ยอดยกไป
export default async function LedgerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ account?: string; code?: string; from?: string; to?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { auth, tenantId, systemId } = await loadAccountSystem(id);
  accountPageGate(auth, "account.journal.view"); // SVC G2-F F2 ▸ ไม่มีสิทธิ์ ⇒ ไม่พบ (ไม่ใช่ 500) ◂
  assertAccountCan(auth, "account.journal.view");

  const base = `/app/sys/${id}/account`;
  const ledgers = await listLedgers({ tenantId, systemId });

  // ช่วงเวลา default = เดือนปัจจุบัน (เวลาไทย)
  const now = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const rawFrom = sp.from || `${now.slice(0, 7)}-01`;
  const rawTo = sp.to || now;
  // B09 (audit 1214): ช่วงวันที่กลับด้าน (ตั้งแต่ > ถึง) เดิมรับเงียบ ๆ ได้ตารางว่าง → สลับให้ + บอกผู้ใช้ (เหมือนแถบรายงาน ReportToolbar)
  const swapped = rawFrom > rawTo;
  const from = swapped ? rawTo : rawFrom;
  const to = swapped ? rawFrom : rawTo;
  // WO 6.2 (§11.3 drill-down): รายงานส่งมาเป็น "รหัสบัญชี" (แถวของ reports.ts มีแต่ code ไม่มี id)
  // — แปลงเป็น id ที่นี่ที่เดียว ไม่ต้อง fork ตรรกะรายงานเพื่อยัด id เพิ่ม
  const byCode = sp.code ? ledgers.find((l) => l.code === sp.code) : undefined;
  const accountId = sp.account || byCode?.id || "";

  const fromDate = new Date(`${from}T00:00:00.000+07:00`);
  const toDate = new Date(`${to}T23:59:59.999+07:00`);

  // WO 6.1 รอบ 2: ย้าย query ออกจากหน้า (รวมทุกสถานะ — เดิมกรอง POSTED ทำให้ใบที่ถูกกลับรายการ
  // เหลือแต่ขากลับ ยอดเพี้ยนคนละทางกับผังบัญชี/งบทดลอง) · ข้อสอบ qc-acc-v2-coa T15 คุมไว้
  // WO B4: หน้านี้กับ `GET /reports/general-ledger` เรียก service ตัวเดียวกัน (journal-v2.generalLedger)
  // ⇒ ตัวเลขบนจอกับใน API มาจากสูตรเดียวกันเสมอ (ไม่เลือกบัญชี = ก้อนว่าง เหมือนเดิม)
  const ledgerData = await generalLedger({ tenantId, systemId }, { accountId, from: fromDate, to: toDate, showPayroll: canSeePayroll(mc(auth)) });
  const opening = ledgerData.opening;
  const rows = ledgerData.rows;

  const movementDr = ledgerData.movementDebit;
  const movementCr = ledgerData.movementCredit;
  const closing = ledgerData.closing;
  // WO 6.1 รอบ 2: วันที่ในโมดูลบัญชี V2 ใช้ตัวจัดรูปกลาง (ค.ศ. ตาม UI_STANDARD §3.4) — เดิมหน้านี้โชว์ พ.ศ.
  const fmtDate = (d: Date) => formatDateTh(d);

  // running balance ต่อบรรทัด (คิดใน ledgerRunning แล้ว)
  const lineRows = rows.map((r) => ({ ...r, run: r.running }));

  type LedgerRow =
    | { kind: "open" }
    | ((typeof lineRows)[number] & { kind: "line" })
    | { kind: "total" };

  const tableRows: LedgerRow[] = [
    { kind: "open" },
    ...lineRows.map((r) => ({ kind: "line" as const, ...r })),
    { kind: "total" },
  ];

  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <PageHeader title="บัญชีแยกประเภท" back={{ href: base, label: "ระบบบัญชี" }} />

      <form className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="sm:w-64">
          <FormField label="บัญชี">
            <select name="account" defaultValue={accountId} className="input">
              <option value="">— เลือกบัญชี —</option>
              {ledgers.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} {l.name}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <div className="sm:w-40">
          <FormField label="ตั้งแต่">
            <DateInput name="from" defaultValue={from} testId="ledger-from" />
          </FormField>
        </div>
        <div className="sm:w-40">
          <FormField label="ถึง">
            <DateInput name="to" defaultValue={to} testId="ledger-to" />
          </FormField>
        </div>
        <button className="btn btn-primary text-sm">แสดง</button>
      </form>
      {swapped && (
        <p role="status" className="text-sm text-[color:var(--color-muted)]" data-testid="ledger-range-swapped">
          ช่วงวันที่กลับด้าน — แสดง {from} ถึง {to} ให้แทน
        </p>
      )}

      {/* ACC T4.2 ▸ ใบพิมพ์/ส่งออกบัญชีแยกประเภท (บัญชีนี้ หรือทุกบัญชีที่มียอด) · บัญชีย่อยลูกหนี้/เจ้าหนี้รายตัว ◂ */}
      <div className="flex flex-wrap gap-2 text-sm" data-testid="ledger-book-links">
        {accountId && (
          <Link href={`${base}/ledger/print?account=${accountId}&from=${from}&to=${to}`} className="btn btn-ghost text-sm" data-testid="ledger-print-one">
            พิมพ์/ส่งออกบัญชีนี้
          </Link>
        )}
        <Link href={`${base}/ledger/print?from=${from}&to=${to}`} className="btn btn-ghost text-sm" data-testid="ledger-print-all">
          พิมพ์/ส่งออกทุกบัญชี
        </Link>
        <Link href={`${base}/ledger/subsidiary?side=AR&from=${from}&to=${to}`} className="btn btn-ghost text-sm" data-testid="ledger-sub-ar">
          บัญชีย่อยลูกหนี้รายตัว
        </Link>
        <Link href={`${base}/ledger/subsidiary?side=AP&from=${from}&to=${to}`} className="btn btn-ghost text-sm" data-testid="ledger-sub-ap">
          บัญชีย่อยเจ้าหนี้รายตัว
        </Link>
      </div>

      {!accountId ? (
        <EmptyState text="เลือกบัญชีเพื่อดูการเคลื่อนไหว" />
      ) : (
        <DataTable<LedgerRow>
          minWidth={600}
          empty="ยังไม่มีการเคลื่อนไหวในงวดนี้"
          rows={tableRows}
          rowKey={(r, i) => (r.kind === "line" ? r.id : `${r.kind}-${i}`)}
          cols={[
            {
              key: "date",
              header: "วันที่",
              render: (r) =>
                r.kind === "line" ? <span className="whitespace-nowrap">{fmtDate(r.date)}</span> : "",
            },
            {
              key: "doc",
              header: "ใบสำคัญ",
              render: (r) => {
                if (r.kind === "open")
                  return <span className="text-[color:var(--color-muted)]">ยอดยกมา</span>;
                if (r.kind === "total") return <span className="font-medium">เคลื่อนไหวในงวด</span>;
                return (
                  <span>
                    <Link href={`${base}/journal/${r.entryId}`} className="hover:underline">
                      {r.docNo}
                    </Link>
                    {r.memo && (
                      <span className="ml-1 text-xs text-[color:var(--color-muted)]">— {r.memo}</span>
                    )}
                    {r.reversed && (
                      <span
                        className="ml-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] text-[color:var(--color-muted)]"
                        style={{ borderColor: "var(--color-line)" }}
                        title="ใบสำคัญนี้ถูกกลับรายการแล้ว — ยังนับในยอดคู่กับใบกลับรายการ"
                      >
                        กลับรายการแล้ว
                      </span>
                    )}
                  </span>
                );
              },
            },
            {
              key: "debit",
              header: "เดบิต",
              align: "right",
              render: (r) =>
                r.kind === "line" ? (
                  r.debit > 0 ? <MoneyText satang={r.debit} decimals /> : ""
                ) : r.kind === "total" ? (
                  <span className="font-medium">
                    <MoneyText satang={movementDr} decimals />
                  </span>
                ) : (
                  ""
                ),
            },
            {
              key: "credit",
              header: "เครดิต",
              align: "right",
              render: (r) =>
                r.kind === "line" ? (
                  r.credit > 0 ? <MoneyText satang={r.credit} decimals /> : ""
                ) : r.kind === "total" ? (
                  <span className="font-medium">
                    <MoneyText satang={movementCr} decimals />
                  </span>
                ) : (
                  ""
                ),
            },
            {
              key: "balance",
              header: "คงเหลือ",
              align: "right",
              render: (r) =>
                r.kind === "open" ? (
                  <span className="text-[color:var(--color-muted)]">
                    <MoneyText satang={opening} decimals />
                  </span>
                ) : r.kind === "line" ? (
                  <MoneyText satang={r.run} decimals />
                ) : (
                  <span className="font-medium">
                    ยกไป <MoneyText satang={closing} decimals />
                  </span>
                ),
            },
          ]}
        />
      )}
    </div>
  );
}
