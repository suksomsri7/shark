import Link from "next/link";
import { listPostingIssues } from "@/lib/modules/account/posting-queue";
import { accountCan } from "@/lib/modules/account/access";
import { loadReport, ReportHeader } from "../_shared";
import { ackPostingsAction, postPayrollRunAction, retryPostingsAction } from "./actions";
import { canSeePayroll } from "@/lib/modules/account/payroll-mask"; // audit 1214 RV3 (SF7) ◂
import { mc } from "@/lib/modules/account/access";

// audit 1214 B2 (R3 กลาง 9) — รายการลงบัญชีจากระบบอื่นที่ค้าง/ล้ม ของสมุดเล่มนี้ (POS · บัตรกำนัล · สลิปมัดจำ · ออเดอร์ออนไลน์ · แจ้ง CRM)
//   ดู = account.report.view (loadReport) · ลองใหม่ = account.journal.adjust (ปุ่มซ่อนเมื่อไม่มีสิทธิ์ · action ตรวจซ้ำ)
//   รายการที่ "กันปิดงวด" = ข้อบังคับ POSTINGS ของเช็กลิสต์ปิดงวด (period-close) · ตัวปิดงวดอัตโนมัติข้ามงวดจนรายการเหล่านี้หมด
const bkkTime = (d: Date) => new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" }).format(d);
const STATE_STYLE = { FAILED: "var(--color-danger)", RETRYING: "var(--color-tag-amber)", STUCK: "var(--color-tag-amber)", ACKED: "var(--color-muted)" } as const;

export default async function PostingIssuesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ msg?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { auth, tenantId, systemId } = await loadReport(id);
  const base = `/app/sys/${id}/account`;
  const canRetry = accountCan(auth, "account.journal.adjust");
  const { issues, total, blocking } = await listPostingIssues({ tenantId, systemId });
  // audit 1214 RV3 (S4) ▸ ลองใหม่ได้: มีตัวรับ · ไม่ถูกถือ lease/รอ backoff (PENDING ที่รอบถัดไปอยู่ในอนาคต — ตัวรีเซ็ตข้ามอยู่แล้ว) ◂
  const now = new Date();
  const retryable = issues.filter((i) => !/ไม่มี consumer/.test(i.lastError ?? "") && !(i.nextTryAt && i.nextTryAt > now));
  // audit 1214 RV3 (M2) ▸ รับทราบ = account.period.close · เฉพาะรายการที่ล้มถาวรและยังไม่รับทราบ ◂
  const canAck = accountCan(auth, "account.period.close");
  // audit 1214 RV3 (SF7) ▸ รอบเงินเดือนที่อนุมัติแล้วแต่ไม่ได้ลงบัญชี — ยอดแสดงเฉพาะผู้มี hr.payroll.read ◂
  const payrollRuns = await (await import("@/lib/modules/hr")).unpostedPayrollRunsForBook(tenantId, systemId).catch(() => []);
  const seePay = canSeePayroll(mc(auth));

  return (
    <div className="flex max-w-5xl flex-col gap-4 pb-24" data-testid="postings-page" data-fab-pad="">
      <ReportHeader base={base} title="รายการลงบัญชีจากระบบอื่นที่ค้าง" subtitle={total === 0 ? "ไม่มีรายการค้าง" : `ค้าง ${total} รายการ · กันปิดงวด ${blocking} รายการ`} />
      <p className="text-sm text-[color:var(--color-muted)]">
        เหตุการณ์จากระบบที่ผูกกับสมุดนี้ (ขาย/คืน/ยกเลิกบิล POS · ขายบัตรกำนัล · สลิปมัดจำ · ออเดอร์ออนไลน์) ที่ระบบลงบัญชีไม่สำเร็จ หรือรอนานผิดปกติ — ระบบลองให้เอง 5 ครั้งแล้วหยุด
        {" "}กด &quot;ลองใหม่&quot; หลังแก้สาเหตุ · การลองใหม่ไม่ลงซ้ำ (รายการที่ลงไปแล้วบางส่วนจะถูกข้าม) · รายการที่ &quot;กันปิดงวด&quot; ต้องหมดก่อนจึงปิดงวดได้ (รวมการปิดอัตโนมัติ) ·{" "}
        <Link href={`${base}/reports/pos-link`} className="underline">บิล POS ที่ยังไม่ลงบัญชี</Link> · <Link href={`${base}/month-close`} className="underline">ปิดเดือน</Link>
      </p>
      {sp.msg ? <p className="text-sm" data-testid="postings-msg">{sp.msg}</p> : null}
      {sp.err ? <p className="text-sm text-[color:var(--color-danger)]" data-testid="postings-err">{sp.err}</p> : null}

      {issues.length === 0 ? (
        <p className="rounded-lg border px-3 py-6 text-center text-sm text-[color:var(--color-muted)]" data-testid="postings-empty">ไม่มีรายการค้าง — ทุกเหตุการณ์ลงบัญชีครบแล้ว</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="postings-list">
          {issues.map((i) => (
            <li key={i.id} className="card flex flex-col gap-1" style={{ borderLeft: `4px solid ${STATE_STYLE[i.state]}` }} data-testid="posting-row" data-event={i.id} data-state={i.state} data-blocks={i.blocks ? "1" : "0"}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium break-words">{i.labelTh}</div>
                  <div className="text-xs text-[color:var(--color-muted)]">
                    {bkkTime(i.createdAt)} · {i.stateTh} · ลองแล้ว {i.attempts} ครั้ง{i.nextTryAt && i.state === "RETRYING" ? ` · รอบถัดไป ${bkkTime(i.nextTryAt)}` : ""}
                    {i.blocks ? <span className="ml-1 font-medium text-[color:var(--color-danger)]">· กันปิดงวด</span> : i.ack ? <span className="ml-1">· รับทราบแล้ว ไม่กันปิดงวด</span> : i.postsToBook && i.periodClosed ? <span className="ml-1">· งวด {i.periodKey} ปิดแล้ว — ไม่กันงวดถัดไป</span> : i.postsToBook ? <span className="ml-1">· ไม่กันปิดงวด</span> : <span className="ml-1">· ไม่กระทบตัวเลขในสมุด</span>}
                  </div>
                  {i.refTh ? <div className="text-xs break-all text-[color:var(--color-muted)]">อ้างอิง {i.refTh}</div> : null}
                </div>
                {canRetry && retryable.some((r) => r.id === i.id) ? (
                  <form action={retryPostingsAction}>
                    <input type="hidden" name="systemId" value={systemId} />
                    <input type="hidden" name="eventId" value={i.id} />
                    <button type="submit" className="btn btn-sm btn-ghost whitespace-nowrap" data-testid="posting-retry">ลองใหม่</button>
                  </form>
                ) : null}
              </div>
              {i.lastError ? <div className="text-sm break-words" data-testid="posting-error">สาเหตุ: {i.lastError}</div> : null}
              {i.ack ? <div className="text-sm break-words text-[color:var(--color-muted)]" data-testid="posting-acked">รับทราบเมื่อ {bkkTime(i.ack.at)} · เหตุผล: {i.ack.reason}</div> : null}
              {canAck && i.state === "FAILED" ? (
                <details className="text-sm" data-testid="posting-ack">
                  <summary className="cursor-pointer underline">รับทราบ/ปิดรายการ (ลงไม่ได้จริง)</summary>
                  <form action={ackPostingsAction} className="mt-2 flex flex-col gap-2">
                    <input type="hidden" name="systemId" value={systemId} />
                    <input type="hidden" name="eventId" value={i.id} />
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-[color:var(--color-muted)]">เหตุผล (บันทึกในประวัติพร้อมชื่อผู้กด) — รายการนี้จะไม่ลงบัญชีและไม่กันปิดงวดอีก</span>
                      <input name="reason" required minLength={5} maxLength={300} className="input" data-testid="posting-ack-reason" />
                    </label>
                    <button type="submit" className="btn btn-sm self-start" data-testid="posting-ack-submit">รับทราบ</button>
                  </form>
                </details>
              ) : null}
              {i.hintTh ? (
                <div className="rounded-md bg-[color:var(--color-surface-2,transparent)] text-sm text-[color:var(--color-danger)]" data-testid="posting-hint">
                  {i.hintTh}
                  {i.closedPeriodKey ? (
                    <>
                      {" "}
                      <Link href={`${base}/periods?p=${i.closedPeriodKey}`} className="underline" data-testid="posting-reopen-link">ไปหน้างวด {i.closedPeriodKey}</Link>
                    </>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {payrollRuns.length > 0 ? (
        <section className="flex flex-col gap-2" data-testid="postings-payroll">
          <h2 className="font-semibold">เงินเดือนที่อนุมัติแล้วแต่ยังไม่ได้ลงบัญชี</h2>
          <ul className="flex flex-col gap-2">
            {payrollRuns.map((r) => (
              <li key={r.runId} className="card flex flex-col gap-1" data-testid="payroll-unposted-row" data-run={r.runId} data-postable={r.postable ? "1" : "0"}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{r.hrSystemName} · งวด {r.periodKey}{seePay ? ` · สุทธิ ฿${(r.totalNetSatang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 })}` : ""}</div>
                    <div className="text-sm break-words" data-testid="payroll-unposted-why">{r.why}</div>
                  </div>
                  {canRetry && r.postable ? (
                    <form action={postPayrollRunAction}>
                      <input type="hidden" name="systemId" value={systemId} />
                      <input type="hidden" name="hrSystemId" value={r.hrSystemId} />
                      <input type="hidden" name="runId" value={r.runId} />
                      <button type="submit" className="btn btn-sm btn-primary whitespace-nowrap" data-testid="payroll-post-now">ลงบัญชีตอนนี้</button>
                    </form>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {total > issues.length ? <p className="text-xs text-[color:var(--color-muted)]">แสดง {issues.length} จาก {total} รายการล่าสุด</p> : null}

      {canRetry && retryable.length > 1 ? (
        <form action={retryPostingsAction} className="sticky bottom-0 flex justify-end gap-2 border-t bg-[color:var(--color-surface)] py-2 print:hidden" data-fab-bar="">
          <input type="hidden" name="systemId" value={systemId} />
          {retryable.map((i) => (
            <input key={i.id} type="hidden" name="eventId" value={i.id} />
          ))}
          <button type="submit" className="btn btn-primary btn-sm" data-testid="postings-retry-all">ลองใหม่ทั้งหมด ({retryable.length})</button>
        </form>
      ) : null}
    </div>
  );
}
