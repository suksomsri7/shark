import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { MoneyText } from "@/components/ui/MoneyText";
import { loadAccountSystem, accountPageGate } from "@/lib/modules/account/guard";
import { accountCan, assertAccountCan } from "@/lib/modules/account/access";
import { AUDIT_SEVERITIES, SEVERITY_TH, dismissFinding, reopenFinding, runAudit, type AuditFinding, type AuditRef, type AuditSeverity } from "@/lib/modules/account/audit-checks";
import { AuditFixButton } from "@/components/account-v2/AssistantActions";
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2 ▸ สวิตช์ AI ของเราเอง ◂
import { accountDocHref } from "@/lib/modules/account/doc-links";

// ACC T7.3 — ตรวจสมุดบัญชี: ชุดตรวจ deterministic (audit-checks) · ข้อค้นพบตามระดับ · ลิงก์ไปของที่ชี้ · ปิดพร้อมเหตุผล · เปิดคืน · ตรวจใหม่
//   "ให้เลขาแก้" = ข้อเสนอผ่านเครื่องมือของเลขา (รั้ว T7.6) → คนยืนยันที่แผงผู้ช่วย · ตัวคิดเดียวกับ REST GET /audit/run และเครื่องมือ account_audit_run

const SEV_STYLE: Record<AuditSeverity, { color: string; label: string }> = {
  HIGH: { color: "var(--color-danger)", label: SEVERITY_TH.HIGH },
  MEDIUM: { color: "var(--color-tag-amber)", label: SEVERITY_TH.MEDIUM },
  LOW: { color: "var(--color-muted)", label: SEVERITY_TH.LOW },
};
const STATUS_TH: Record<string, string> = { OK: "ไม่พบ", FOUND: "พบ", TIMEOUT: "ตรวจไม่ทัน", ERROR: "ตรวจไม่สำเร็จ" };

function hrefOf(base: string, r: AuditRef): string | null {
  switch (r.kind) {
    case "document":
      return accountDocHref(base, r.docType, r.id); // UR8: ตัวสร้างลิงก์เอกสารกลาง
    case "payment":
      return accountDocHref(base, r.docType, r.documentId);
    case "entry":
      return `${base}/journal/${r.id}`;
    case "statementLine":
      return `${base}/finance/reconcile?f=${r.financeId}`;
    case "finance":
      return `${base}/finance/${r.id}`;
    case "product":
      return `${base}/products`;
    case "posSale":
      return `${base}/reports/pos-link`;
    case "deferral":
      return `${base}/reports/deferrals`;
    case "period":
      return `${base}/reports/pp30?period=${r.id}`;
    case "marketplaceImport":
      return `${base}/finance/marketplace?import=${r.id}`;
    default:
      return null;
  }
}

export default async function AuditPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sev?: string; dismissed?: string; ok?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { auth, tenantId, systemId } = await loadAccountSystem(id);
  accountPageGate(auth, "account.report.view");
  assertAccountCan(auth, "account.report.view");
  const base = `/app/sys/${id}/account`;
  const path = `${base}/audit`;
  const canDismiss = accountCan(auth, "account.journal.adjust");
  const sev = (AUDIT_SEVERITIES as readonly string[]).includes(sp.sev ?? "") ? (sp.sev as AuditSeverity) : "LOW";
  const showDismissed = sp.dismissed === "1";
  const run = await runAudit({ tenantId, systemId }, { minSeverity: sev, includeDismissed: showDismissed });
  const live = run.findings.filter((f) => !(f as AuditFinding & { dismissedReason?: string }).dismissedReason);
  const closed = run.findings.filter((f) => (f as AuditFinding & { dismissedReason?: string }).dismissedReason) as (AuditFinding & { dismissedReason?: string })[];

  async function dismissAction(formData: FormData) {
    "use server";
    const { auth, tenantId, systemId } = await loadAccountSystem(id);
    assertAccountCan(auth, "account.journal.adjust");
    const r = await dismissFinding({ tenantId, systemId }, { checkId: String(formData.get("check") ?? ""), key: String(formData.get("key") ?? ""), reason: String(formData.get("reason") ?? "") }, { actorType: "USER", actorId: auth.user.id, via: "screen" });
    revalidatePath(path);
    redirect(`${path}?${r.ok ? "ok=dismissed" : `err=${encodeURIComponent(r.reason)}`}`);
  }
  async function reopenAction(formData: FormData) {
    "use server";
    const { auth, tenantId, systemId } = await loadAccountSystem(id);
    assertAccountCan(auth, "account.journal.adjust");
    const r = await reopenFinding({ tenantId, systemId }, { checkId: String(formData.get("check") ?? ""), key: String(formData.get("key") ?? "") }, { actorType: "USER", actorId: auth.user.id });
    revalidatePath(path);
    redirect(`${path}?dismissed=1&${r.ok ? "ok=reopened" : `err=${encodeURIComponent(r.reason)}`}`);
  }

  const q = (extra: Record<string, string>) => `?${new URLSearchParams({ ...(sev !== "LOW" ? { sev } : {}), ...(showDismissed ? { dismissed: "1" } : {}), ...extra }).toString()}`;

  return (
    <div className="flex max-w-6xl flex-col gap-5" data-testid="audit-page">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={base} className="text-xs text-[color:var(--color-muted)]">
            ← บัญชี
          </Link>
          <h1 className="text-xl font-semibold">ตรวจสมุดบัญชี</h1>
          <p className="text-sm text-[color:var(--color-muted)]">
            ตรวจ {run.totals.checksRun} ข้อจากข้อมูลจริงของร้าน ณ {run.asOf} · พบ {run.totals.findings} รายการ (สำคัญมาก {run.totals.high} · ควรแก้ {run.totals.medium} · ข้อสังเกต {run.totals.low}){run.totals.dismissed ? ` · ปิดไว้ ${run.totals.dismissed}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${path}${q({ r: String(Date.now()) })}`} className="btn btn-primary btn-sm min-h-[40px]" data-testid="audit-rerun">
            ตรวจใหม่
          </Link>
          <Link href={`${base}/month-close`} className="btn btn-ghost btn-sm min-h-[40px]" data-testid="audit-to-month-close">
            ปิดเดือน
          </Link>
        </div>
      </div>

      {sp.ok && (
        <p className="rounded-lg border px-3 py-2 text-sm" data-testid="audit-ok">
          {sp.ok === "dismissed" ? "ปิดข้อค้นพบแล้ว (บันทึกเหตุผลไว้ในรายงานการแก้ไข)" : "เปิดข้อค้นพบคืนแล้ว"}
        </p>
      )}
      {sp.err && (
        <p className="rounded-lg border px-3 py-2 text-sm" style={{ borderColor: "var(--color-danger)", color: "var(--color-danger)" }} data-testid="audit-err">
          {sp.err}
        </p>
      )}

      <nav className="flex flex-wrap gap-2 text-sm" data-testid="audit-filter">
        {[...AUDIT_SEVERITIES].reverse().map((s) => (
          <Link key={s} href={`${path}?${new URLSearchParams({ ...(s !== "LOW" ? { sev: s } : {}), ...(showDismissed ? { dismissed: "1" } : {}) }).toString()}`} className={`btn btn-sm ${sev === s ? "btn-primary" : "btn-ghost"}`} data-testid={`audit-sev-${s}`}>
            {s === "LOW" ? "ทุกระดับ" : s === "MEDIUM" ? "ควรแก้ขึ้นไป" : "สำคัญมากเท่านั้น"}
          </Link>
        ))}
        <Link href={`${path}?${new URLSearchParams({ ...(sev !== "LOW" ? { sev } : {}), ...(showDismissed ? {} : { dismissed: "1" }) }).toString()}`} className="btn btn-ghost btn-sm" data-testid="audit-toggle-dismissed">
          {showDismissed ? "ซ่อนที่ปิดไว้" : "ดูที่ปิดไว้ด้วย"}
        </Link>
      </nav>

      <section className="flex flex-col gap-3" data-testid="audit-findings">
        {live.length === 0 ? (
          <p className="card text-sm" data-testid="audit-empty">
            ไม่พบรายการที่ต้องแก้ในระดับที่เลือก
          </p>
        ) : (
          live.map((f) => {
            const href = hrefOf(base, f.ref);
            return (
              <article key={`${f.checkId}:${f.key}`} className="card flex flex-col gap-2" data-testid="audit-finding" data-check={f.checkId} data-severity={f.severity} style={{ borderLeft: `4px solid ${SEV_STYLE[f.severity].color}` }}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium" style={{ color: SEV_STYLE[f.severity].color }}>
                      {SEV_STYLE[f.severity].label} · {run.checks.find((c) => c.id === f.checkId)?.titleTh}
                    </div>
                    <div className="font-medium">{f.titleTh}</div>
                    <div className="text-sm text-[color:var(--color-muted)]">{f.detailTh}</div>
                    {f.lawTh && <div className="text-xs text-[color:var(--color-muted)]">อ้างอิง: {f.lawTh}</div>}
                  </div>
                  {f.amountSatang !== null && (
                    <div className="tabular-nums text-sm">
                      <MoneyText satang={f.amountSatang} decimals />
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  {href && (
                    <Link href={href} className="btn btn-ghost btn-sm min-h-[36px]" data-testid="audit-open-ref">
                      เปิด {f.ref.label}
                    </Link>
                  )}
                  {f.fix && ownAiEnabled() && <AuditFixButton systemId={systemId} check={f.checkId} findingKey={f.key} label={f.fix.labelTh} />}
                  {canDismiss && (
                    <details className="text-sm" data-testid="audit-dismiss">
                      <summary className="btn btn-ghost btn-sm min-h-[36px] cursor-pointer list-none">ปิดพร้อมเหตุผล</summary>
                      <form action={dismissAction} className="mt-2 flex flex-wrap items-center gap-2">
                        <input type="hidden" name="check" value={f.checkId} />
                        <input type="hidden" name="key" value={f.key} />
                        <input name="reason" required minLength={3} maxLength={300} placeholder="เหตุผลที่ข้อนี้ไม่ใช่ปัญหา" className="input h-9 min-w-[240px]" data-testid="audit-dismiss-reason" />
                        <button type="submit" className="btn btn-sm h-9" data-testid="audit-dismiss-submit">
                          ปิดข้อค้นพบ
                        </button>
                      </form>
                    </details>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      {showDismissed && closed.length > 0 && (
        <section className="flex flex-col gap-2" data-testid="audit-dismissed">
          <h2 className="text-sm font-medium">ที่ปิดไว้ ({closed.length})</h2>
          {closed.map((f) => (
            <div key={`${f.checkId}:${f.key}`} className="card flex flex-wrap items-center justify-between gap-2 text-sm" data-testid="audit-dismissed-row">
              <div>
                <div>{f.titleTh}</div>
                <div className="text-xs text-[color:var(--color-muted)]">เหตุผลที่ปิด: {f.dismissedReason}</div>
              </div>
              {canDismiss && (
                <form action={reopenAction}>
                  <input type="hidden" name="check" value={f.checkId} />
                  <input type="hidden" name="key" value={f.key} />
                  <button type="submit" className="btn btn-ghost btn-sm" data-testid="audit-reopen">
                    เปิดคืน
                  </button>
                </form>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="flex flex-col gap-2" data-testid="audit-checks">
        <h2 className="text-sm font-medium">รายการตรวจ</h2>
        <ul className="grid gap-1.5 md:grid-cols-2">
          {run.checks.map((c) => (
            <li key={c.id} className="flex items-start justify-between gap-2 rounded-lg border px-3 py-2 text-sm" data-testid="audit-check" data-check={c.id} data-status={c.status}>
              <div className="min-w-0">
                <div className="font-medium">{c.titleTh}</div>
                <div className="text-xs text-[color:var(--color-muted)]">{c.looksAtTh}</div>
              </div>
              <span className="whitespace-nowrap text-xs font-medium" style={{ color: c.status === "FOUND" ? SEV_STYLE[c.severity].color : "var(--color-muted)" }}>
                {STATUS_TH[c.status]}
                {c.count ? ` ${c.count}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
