// ACC T6.4 (เลน 2 · T6b) — พื้นที่นักบัญชี: นักบัญชีของสมุด (เชิญ/ถอน) · รายการรอตรวจ · ปิดงวดร่วม (นักบัญชีอนุมัติ · เจ้าของรับทราบ) · ดาวน์โหลดชุดปิดบัญชี
//   ฟอร์มธรรมดา + server action · ปุ่มทุกปุ่มทำงานจริง (AB-inventory) · การเชิญ/ถอนตรวจสิทธิ์ตั้งค่าใน action
import Link from "next/link";
import { loadAccountSystem, accountPageGate } from "@/lib/modules/account/guard";
import { accountCan } from "@/lib/modules/account/access";
import { currentPeriodKey, defaultWorkPeriodKey, isPeriodKey, listPeriods } from "@/lib/modules/account/period-close";
import { monthCloseStatus } from "@/lib/modules/account/month-close";
import { ACCOUNTANT_ROLE_NAME, CLOSING_PACK_DRAFT_TH, listAccountants, periodSignoffs, reviewQueue, syncAccountantInvites } from "@/lib/modules/account/accountant";
import { getPermissionSettings } from "@/lib/modules/account/permissions-service";
import * as B from "@/lib/modules/account/t6b-actions";

export const dynamic = "force-dynamic";

const input = "max-w-full rounded border px-2 py-1 text-sm";
const btn = "rounded border px-3 py-1 text-sm font-medium";
const ymd = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) : "—");
const STATUS_TH = { PENDING: "รอรับคำเชิญ", ACTIVE: "ใช้งานอยู่", REVOKED: "ถอนสิทธิ์แล้ว", EXPIRED: "คำเชิญหมดอายุ" } as const;
const KIND_TH = { FLAGGED_JV: "ติดธง", UNAPPROVED_JV: "JV รออนุมัติ", AUDIT_FINDING: "ข้อค้นพบตรวจสมุด", REVIEW_NOTE: "ความเห็นรอตรวจ" } as const;

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card flex flex-col gap-3 p-4" data-testid={`acct-${id}`}>
      <h2 className="text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default async function AccountantPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string; msg?: string; err?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { auth, tenantId, systemId, userId } = await loadAccountSystem(id);
  accountPageGate(auth, "account.journal.view");
  const ctx = { tenantId, systemId };
  const base = `/app/sys/${id}/account`;
  const back = `${base}/accountant`;
  const canManage = accountCan(auth, "account.settings.manage");
  const canClose = accountCan(auth, "account.period.close");
  if (canManage) await syncAccountantInvites(ctx, userId);
  // H-13: รายการ/ค่าเริ่มต้นจากแหล่งเดียว (period-close.periodOptionKeys/defaultWorkPeriodKey) — เดิม "เดือนก่อนหน้า" ตายตัว
  const periods = await listPeriods(ctx);
  const period = sp.p && isPeriodKey(sp.p) ? sp.p : defaultWorkPeriodKey(periods, currentPeriodKey());
  const [accountants, perms, queue, mc, sig] = await Promise.all([
    canManage ? listAccountants(ctx) : Promise.resolve([]),
    getPermissionSettings(ctx),
    reviewQueue(ctx, base, { perSource: 30 }),
    canClose ? monthCloseStatus(ctx, period, { base }) : Promise.resolve(null), // audit 1214 S2-A ▸ เช็กลิสต์ปิดเดือน = period.close (เท่าหน้าปิดเดือน/REST) ◂
    periodSignoffs(ctx, period),
  ]);
  const options = [...new Set([period, ...periods.map((p) => p.periodKey)])].sort().reverse();
  const hidden = (sub: string) => (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="back" value={`${back}?p=${period}#${sub}`} />
    </>
  );
  const isOwner = auth.active.role === "OWNER";
  return (
    <div className="flex max-w-5xl flex-col gap-4" data-testid="accountant-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">พื้นที่นักบัญชี</h1>
        <form className="flex items-center gap-2 text-sm" data-testid="acct-period-form">
          <label className="flex items-center gap-2">
            งวด
            <select name="p" defaultValue={period} className={input} data-testid="acct-period">
              {options.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </label>
          <button type="submit" className={btn}>ดู</button>
        </form>
      </div>
      {sp.msg && <p className="rounded border px-3 py-2 text-sm" role="status" data-testid="acct-msg">{sp.msg}</p>}
      {sp.err && <p className="rounded border border-[color:var(--color-danger)] px-3 py-2 text-sm" role="alert" data-testid="acct-err">{sp.err}</p>}

      <Card id="close" title={`ปิดงวดร่วม · ${period}`}>
        <div className="text-sm" data-testid="acct-close-summary">
          {mc ? (
            <>
              งวด{mc.periodStatus === "CLOSED" ? "ปิดแล้ว" : "ยังเปิด"} · ขั้นปิดเดือนเรียบร้อย {mc.summary.done} · ต้องทำ {mc.summary.needsAction} · ติดขั้นอื่น {mc.summary.blocked} ·{" "}
              <Link className="underline" href={`${base}/month-close?p=${period}`}>ดูเช็กลิสต์ปิดเดือน</Link>
            </>
          ) : (
            <>งวด{periods.find((x) => x.periodKey === period)?.status === "CLOSED" ? "ปิดแล้ว" : "ยังเปิด"}</>
          )}
        </div>
        <ul className="text-sm" data-testid="acct-signoffs">
          <li>นักบัญชีอนุมัติ: {sig.accountant ? `${ymd(sig.accountant.createdAt)}${sig.accountant.note ? ` · ${sig.accountant.note}` : ""}` : "ยังไม่อนุมัติ"}</li>
          <li>เจ้าของรับทราบ: {sig.owner ? ymd(sig.owner.createdAt) : "ยังไม่รับทราบ"}</li>
        </ul>
        {canClose && (
          <div className="flex flex-wrap gap-2">
            {!sig.accountant && (
              <form action={B.signoffPeriodAction} className="flex flex-wrap items-end gap-2" data-testid="acct-signoff-form">
                {hidden("close")}
                <input type="hidden" name="periodKey" value={period} />
                <input type="hidden" name="role" value="ACCOUNTANT" />
                <input name="note" placeholder="หมายเหตุ (ถ้ามี)" className={input} data-testid="acct-signoff-note" />
                <button type="submit" className={btn} data-testid="acct-signoff">นักบัญชีอนุมัติงวดนี้</button>
              </form>
            )}
            {sig.accountant && !sig.owner && isOwner && (
              <form action={B.signoffPeriodAction} data-testid="acct-owner-form">
                {hidden("close")}
                <input type="hidden" name="periodKey" value={period} />
                <input type="hidden" name="role" value="OWNER" />
                <button type="submit" className={btn} data-testid="acct-owner-ack">เจ้าของรับทราบ</button>
              </form>
            )}
            {sig.accountant && (
              <form action={B.revokeSignoffAction} className="flex flex-wrap items-end gap-2" data-testid="acct-revoke-signoff-form">
                {hidden("close")}
                <input type="hidden" name="periodKey" value={period} />
                <input type="hidden" name="role" value="ACCOUNTANT" />
                <input name="reason" placeholder="เหตุผลที่ถอน" className={input} data-testid="acct-revoke-reason" />
                <button type="submit" className={btn} data-testid="acct-revoke-signoff">ถอนการลงนาม</button>
              </form>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t pt-2 text-sm">
          <a className={btn} href={`${base}/accountant/closing-pack?p=${period}`} data-testid="acct-closing-pack">ดาวน์โหลดชุดปิดบัญชี (ZIP)</a>
          <span className="text-xs text-neutral-600">{CLOSING_PACK_DRAFT_TH}</span>
        </div>
      </Card>

      <Card id="queue" title="รายการรอตรวจ">
        <div className="text-xs text-neutral-600" data-testid="acct-queue-counts">
          ติดธง {queue.counts.FLAGGED_JV} · JV รออนุมัติ {queue.counts.UNAPPROVED_JV} · ข้อค้นพบตรวจสมุด {queue.counts.AUDIT_FINDING} · ความเห็นรอตรวจ {queue.counts.REVIEW_NOTE}
        </div>
        {queue.items.length === 0 ? (
          <p className="text-sm text-neutral-600" data-testid="acct-queue-empty">ไม่มีรายการรอตรวจ</p>
        ) : (
          <ul className="flex flex-col text-sm" data-testid="acct-queue">
            {queue.items.map((it) => (
              <li key={`${it.kind}:${it.id}`} className="flex flex-wrap items-center gap-2 border-b py-2 last:border-0">
                <span className="rounded border px-1 text-xs">{KIND_TH[it.kind]}</span>
                {it.href ? <Link className="underline" href={it.href}>{it.titleTh}</Link> : <span>{it.titleTh}</span>}
                <span className="min-w-0 flex-1 truncate text-xs text-neutral-600">{it.detailTh}</span>
                {it.kind === "REVIEW_NOTE" && (
                  <form action={B.resolveReviewNoteAction} className="flex items-center gap-1">
                    {hidden("queue")}
                    <input type="hidden" name="id" value={it.id} />
                    <input name="note" placeholder="ผลการตรวจ" className={`${input} w-36`} />
                    <button type="submit" className={btn} data-testid={`acct-resolve-${it.id}`}>ปิด</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
        <form action={B.addReviewNoteAction} className="flex flex-wrap items-end gap-2 border-t pt-2" data-testid="acct-add-note-form">
          {hidden("queue")}
          <input type="hidden" name="targetType" value="PERIOD" />
          <input type="hidden" name="targetId" value={period} />
          <input name="body" placeholder={`ความเห็นถึงร้านเรื่องงวด ${period}`} className={`${input} min-w-64 flex-1`} data-testid="acct-add-note" />
          <button type="submit" className={btn} data-testid="acct-add-note-save">เพิ่มความเห็น</button>
        </form>
        <p className="text-xs text-neutral-600">ทำเครื่องหมายเอกสารรอตรวจได้จากหน้าเอกสาร (บล็อก &quot;รอตรวจ&quot;)</p>
      </Card>

      {canManage && (
        <Card id="people" title="นักบัญชีของสมุด">
          {accountants.length === 0 ? (
            <p className="text-sm text-neutral-600" data-testid="acct-people-empty">ยังไม่ได้เชิญนักบัญชี</p>
          ) : (
            <table className="text-sm" data-testid="acct-people">
              <thead>
                <tr className="text-left text-xs text-neutral-600">
                  <th className="pr-3">ชื่อ</th>
                  <th className="pr-3">สำนักงาน</th>
                  <th className="pr-3">เบอร์</th>
                  <th className="pr-3">บทบาท</th>
                  <th className="pr-3">สถานะ</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {accountants.map((a) => (
                  <tr key={a.id}>
                    <td className="pr-3">{a.name}</td>
                    <td className="pr-3">{a.firmName ?? "—"}</td>
                    <td className="pr-3">{a.phoneMasked}</td>
                    <td className="pr-3">{a.roleName}</td>
                    <td className="pr-3">{STATUS_TH[a.status]}</td>
                    <td>
                      {(a.status === "PENDING" || a.status === "ACTIVE") && (
                        <form action={B.revokeAccountantAction}>
                          {hidden("people")}
                          <input type="hidden" name="id" value={a.id} />
                          <button type="submit" className={btn} data-testid={`acct-revoke-${a.id}`}>ถอนสิทธิ์</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <form action={B.inviteAccountantAction} className="flex flex-wrap items-end gap-2 border-t pt-2" data-testid="acct-invite-form">
            {hidden("people")}
            <label className="flex flex-col text-xs">ชื่อนักบัญชี<input name="name" className={input} data-testid="acct-invite-name" /></label>
            <label className="flex flex-col text-xs">เบอร์มือถือ<input name="phone" inputMode="tel" className={input} data-testid="acct-invite-phone" /></label>
            <label className="flex flex-col text-xs">สำนักงานบัญชี (ถ้ามี)<input name="firmName" className={input} data-testid="acct-invite-firm" /></label>
            <label className="flex flex-col text-xs">
              บทบาทบัญชี
              <select name="roleKey" defaultValue="" className={input} data-testid="acct-invite-role">
                <option value="">{ACCOUNTANT_ROLE_NAME} (สิทธิ์น้อยที่สุด)</option>
                {perms.roles.filter((r) => !r.system && r.name !== ACCOUNTANT_ROLE_NAME).map((r) => (
                  <option key={r.key} value={r.key}>{r.name}</option>
                ))}
              </select>
            </label>
            <button type="submit" className={btn} data-testid="acct-invite">สร้างคำเชิญ</button>
          </form>
          <p className="text-xs text-neutral-600">
            {ACCOUNTANT_ROLE_NAME}: ดูทุกเมนู · ลง/อนุมัติสมุดรายวัน · ปิดงวด — ไม่รับ/จ่ายเงิน ไม่ยกเลิกเอกสาร · ระบบไม่ส่ง SMS/อีเมลให้ — คัดลอกลิงก์คำเชิญส่งเอง · ถอนสิทธิ์ได้ทุกเมื่อ (บันทึกในประวัติ) ·{" "}
            <Link className="underline" href={`${base}/settings/permissions`}>สิทธิ์ผู้ใช้งาน</Link>
          </p>
        </Card>
      )}
    </div>
  );
}
