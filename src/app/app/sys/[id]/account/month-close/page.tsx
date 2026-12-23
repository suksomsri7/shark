import Link from "next/link";
import { loadAccountSystem, accountPageGate } from "@/lib/modules/account/guard";
import { accountCan, assertAccountCan } from "@/lib/modules/account/access";
import { currentPeriodKey, defaultWorkPeriodKey, isPeriodKey, listPeriods } from "@/lib/modules/account/period-close";
import { monthCloseStatus, type StepState } from "@/lib/modules/account/month-close";
import { MonthClosePack } from "@/components/account-v2/AssistantActions";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2 ▸ สวิตช์ AI ของเราเอง ◂

// ACC T7.4 — ปิดเดือน: เช็กลิสต์ลำดับขั้น (กระทบยอด · ตรวจสมุด · ค่าเสื่อม · รายได้ล่วงหน้า · เอกสารประจำ · POS · ปรับปรุง · ภ.พ.30 · ภ.ง.ด. · ปิดงวด)
//   ชุดข้อเสนอให้เลขา (ยืนยันทีละใบ/ทั้งชุด · ปิดงวดสองชั้น) · ต่อจากหน้าเช็กลิสต์ปิดงวดเดิม (/periods) — ตัวตัดสินปิดได้ไหมยังเป็น periodChecklist + gl.closePeriod
const STATE_STYLE: Record<StepState, string> = { DONE: "var(--color-tag-green)", NEEDS_ACTION: "var(--color-tag-amber)", BLOCKED: "var(--color-danger)", NOT_APPLICABLE: "var(--color-muted)" };
const NUM_TH: Record<string, string> = {
  channels: "ช่องทาง", confirmed: "ยืนยันแล้ว", notImported: "ยังไม่นำเข้า", pendingLines: "รายการค้างจับคู่", high: "ข้อสำคัญมาก", checks: "ข้อที่ตรวจ",
  postable: "รายการที่ยังไม่ลง", posted: "ลงแล้ว", dueMonths: "งวดค้าง", due: "ถึงกำหนด", unposted: "บิลค้าง", stuckPostings: "รายการค้าง/ล้ม", unapprovedJv: "JV รออนุมัติ",
  suspenseOpen: "บัญชีพักค้าง", flagged: "ติดธง", payments: "การจ่ายที่หัก", missingCerts: "50 ทวิ ที่ขาด",
  openItems: "ใบค้างสกุลต่างประเทศ", accountantSigned: "นักบัญชีลงนาม", ownerSigned: "เจ้าของลงนาม", // ACC merge ◂
};
const MONEY_KEYS = new Set(["amountSatang", "outputVatSatang", "inputVatSatang", "carryForwardSatang", "netPayableSatang", "whtSatang"]);
const MONEY_TH: Record<string, string> = { amountSatang: "ยอด", outputVatSatang: "ภาษีขาย", inputVatSatang: "ภาษีซื้อ", carryForwardSatang: "เครดิตยกมา", netPayableSatang: "สุทธิ", whtSatang: "ภาษีที่หัก" };
const baht = (s: number) => (s / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default async function MonthClosePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string; batch?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { auth, tenantId, systemId } = await loadAccountSystem(id);
  accountPageGate(auth, "account.period.close");
  assertAccountCan(auth, "account.period.close");
  const base = `/app/sys/${id}/account`;
  const periods = await listPeriods({ tenantId, systemId });
  // H-13: รายการ/ค่าเริ่มต้นจากแหล่งเดียว (period-close.periodOptionKeys/defaultWorkPeriodKey)
  const period = sp.p && isPeriodKey(sp.p) ? sp.p : defaultWorkPeriodKey(periods, currentPeriodKey());
  const mc = await monthCloseStatus({ tenantId, systemId }, period, { base });
  const canClose = accountCan(auth, "account.period.close") && mc.periodStatus === "OPEN";
  const options = [...new Set([period, ...periods.map((p) => p.periodKey)])].sort().reverse();

  return (
    <div className="flex max-w-5xl flex-col gap-5" data-testid="month-close-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`${base}/periods?p=${period}`} className="text-xs text-[color:var(--color-muted)]">
            ← งวดบัญชี
          </Link>
          {" · "}
          <Link href={`${base}/accountant?p=${period}`} className="text-xs text-[color:var(--color-muted)] underline" data-testid="month-close-accountant-link">
            พื้นที่นักบัญชี (ลงนามปิดงวด · ชุดปิดบัญชี)
          </Link>
          <h1 className="text-xl font-semibold">ปิดเดือน {period}</h1>
          <p className="text-sm text-[color:var(--color-muted)]">
            {mc.periodStatus === "CLOSED" ? "งวดนี้ปิดแล้ว" : "งวดยังเปิด"} · เรียบร้อย {mc.summary.done} · ต้องทำ {mc.summary.needsAction} · ติดขั้นอื่น {mc.summary.blocked} · ไม่เกี่ยว {mc.summary.notApplicable}
          </p>
        </div>
        <form method="get" className="flex items-end gap-2" data-testid="month-close-period">
          <select name="p" defaultValue={period} className="input h-9">
            {options.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-sm h-9 whitespace-nowrap">
            ดูงวด
          </button>
        </form>
      </div>
      <p className="rounded-lg border px-3 py-2 text-sm" data-testid="month-close-draft-notice">
        {mc.draftNoticeTh}
      </p>

      <ol className="flex flex-col gap-2" data-testid="month-close-steps">
        {mc.steps.map((s, i) => (
          <li key={s.key} className="card flex flex-col gap-1" data-testid="month-close-step" data-step={s.key} data-state={s.state} style={{ borderLeft: `4px solid ${STATE_STYLE[s.state]}` }}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-medium">
                  {i + 1}. {s.titleTh}
                </div>
                <div className="text-sm text-[color:var(--color-muted)]">{s.whyTh}</div>
                {Object.keys(s.numbers).length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-[color:var(--color-muted)]">
                    {Object.entries(s.numbers).map(([k, v]) => (
                      <span key={k}>
                        {MONEY_KEYS.has(k) ? `${MONEY_TH[k] ?? k} ${baht(v)} บาท` : `${NUM_TH[k] ?? k} ${v}`}
                      </span>
                    ))}
                  </div>
                )}
                {ownAiEnabled() && s.proposals.length > 0 && <div className="mt-1 text-xs">เลขาจะเสนอ: {s.proposals.map((p) => p.title).join(" · ")}</div>}
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="whitespace-nowrap text-xs font-semibold" style={{ color: STATE_STYLE[s.state] }}>
                  {s.stateTh}
                </span>
                {s.href && (
                  <Link href={s.href} className="text-xs underline" data-testid="month-close-step-link">
                    เปิดหน้า
                  </Link>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>

      {mc.periodStatus === "OPEN" ? (
        ownAiEnabled() ? <MonthClosePack systemId={systemId} period={period} canClose={canClose} initialBatchId={sp.batch ?? null} /> : null
      ) : (
        <p className="card text-sm" data-testid="month-close-closed">
          งวด {period} ปิดแล้ว — เปิดงวดใหม่ได้ที่หน้างวดบัญชี (ต้องระบุเหตุผล)
        </p>
      )}
    </div>
  );
}
