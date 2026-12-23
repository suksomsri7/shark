// HR H4.4 ▸ หน้าจอวงจรพนักงาน (ภาพ 02: แผง "ต้องจัดการ" · แถบทดลองงาน · รายการรับเข้า/ออก · บันทึก · ปุ่มสิ้นสุดการจ้าง) + ค่าตั้งในหน้าตั้งค่า
//   server component ล้วน (ไม่มี "use client" — ไฟล์นี้อ่าน lifecycle.ts ได้ · client ไม่ได้รับอะไรนอกจาก HTML) · ฟอร์ม = server action ของ lifecycle-actions.ts ·
//   ข้อความจาก src/messages hr.life · ผลการกดอ่านจาก ?life= ผ่านรายการ LIFE_MSG เท่านั้น · ไม่มีแท็บใหม่ (Q6) ◂
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server"; // HR VIS-5e · A ◂ + getLocale
import { requireTenant } from "@/lib/core/context";
import { thaiDateKey } from "@/lib/ui/date"; // HR VIS-5e · A ◂
import { dayLabel } from "./period-label"; // HR VIS-5e · A ◂ L10 · D12 วันรูปเดียวตามภาษา (th "26 พ.ย. 2569" · en "26 Nov 2026")
import { HrDateField } from "./date-fields"; // HR VIS-5e · A ◂ D11
import { hrViewerOf } from "./privacy";
import {
  canOffboard,
  canSeeLifecycle,
  canSeeLifecycleOps,
  getLifecyclePolicy,
  isLinkedTo,
  LIFE_MSG,
  lifecycleBoards,
  lifecycleDue,
  listChecklist,
  listReviewNotes,
  NOTE_KINDS,
  OFFBOARD_REASONS,
  type ChecklistItem,
  type LifeDueItem,
  type LifecyclePolicy,
  type LifeTemplateRow,
  type loadLifecycleForViewer,
} from "./lifecycle";
import {
  addReviewNoteAction,
  confirmProbationAction,
  offboardEmployeeAction,
  saveLifecyclePolicyAction,
  setTaskDoneAction,
  startChecklistAction,
} from "./lifecycle-actions";
import { roNoteCls, SetReadOnly } from "./settings-ui"; // HR VIS-5d ▸ read-only values + reason (§7.3) ◂
import { TemplateRowsEditor } from "./TemplateRowsEditor"; // HR VIS-5d ▸ Q8 ◂

type Life = Awaited<ReturnType<typeof loadLifecycleForViewer>>;
const muted = "text-[color:var(--color-muted)]";
const btn = "btn btn-primary min-h-[44px] text-sm";
const ghost = "btn btn-ghost min-h-[44px] text-sm";
// VIS-1 G: วันที่มีปี = พ.ศ. รูปสั้น (formatThaiDate "26 พ.ย. 69") เหมือนหน้าอื่นของ HR · ไม่มีปี = "26 พ.ย."
//   HR VIS-5e · A ▸ D12: ทุกวันในการ์ด = รูปเดียว (dayLabel · ปี 4 หลัก) · ไม่มีปี = ตัดปีออกจากรูปเดียวกัน ◂
const dateTh = (day: string | Date | null | undefined, lc: string) => (day ? dayLabel(day, lc) : "—"); // HR VIS-5e · A ◂
const dayNoYear = (day: string, lc: string) => dayLabel(day, lc).replace(/\s\d{4}$/, ""); // HR VIS-5e · A ◂
const dayMs = (day: string) => new Date(`${day}T00:00:00Z`).getTime();
const daysFrom = (today: string, day: string) => Math.round((dayMs(day) - dayMs(today)) / 86_400_000);

/** ผลการกดล่าสุด (?life=) — รหัสที่ไม่รู้จัก = ไม่แสดง */
export async function LifecycleMsg({ code }: { code?: string }) {
  if (!code) return null;
  const t = await getTranslations("hr.life");
  const good = code === "ok" || code === "ok.kept";
  const text = code === "ok" ? t("saved") : code === "ok.kept" ? t("savedKept") : Object.prototype.hasOwnProperty.call(LIFE_MSG, code) ? LIFE_MSG[code]! : "";
  if (!text) return null;
  return (
    <p role={good ? "status" : "alert"} className={`rounded-lg border px-3 py-2 text-sm ${good ? "" : "text-[color:var(--color-danger)]"}`}>
      {text}
    </p>
  );
}

// ═══════════════════════════ ทะเบียน: แผง "ต้องจัดการ" ═══════════════════════════
/** แผง 4 ช่องของภาพ 02 — ผู้ดูข้อมูลบันทึก (OWNER/คีย์ตรง) + ผู้สิ้นสุดการจ้างได้ในสาขาตัวเอง (VIS-1 B1) · คนอื่นไม่เห็นแผง */
export async function LifecycleDuePanel({ systemId }: { systemId: string }) {
  const auth = await requireTenant();
  const due = await lifecycleDue({ tenantId: auth.active.tenantId, systemId }, hrViewerOf(auth));
  if (!due) return null;
  const t = await getTranslations("hr.life");
  const lc = await getLocale(); // HR VIS-5e · A ◂
  const groups: { kind: LifeDueItem["kind"]; label: string }[] = [
    { kind: "PROBATION_END", label: t("due.probation") },
    { kind: "CONTRACT_END", label: t("due.contract") },
    { kind: "ONBOARDING_OPEN", label: t("due.onboarding") },
    { kind: "OFFBOARDING_OPEN", label: t("due.offboarding") },
  ];
  return (
    <section data-testid="hr-life-due" aria-label={t("due.title")} className="card mb-3 flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-base font-semibold">{t("due.title")}</h2>
        <span className={`text-xs ${muted}`}>{t("due.sub")}</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {groups.map((g) => {
          const items = due.items.filter((i) => i.kind === g.kind);
          const count = g.kind === "ONBOARDING_OPEN" || g.kind === "OFFBOARDING_OPEN" ? items.reduce((n, i) => n + i.open, 0) : items.length;
          return (
            <div key={g.kind} className="min-w-0 rounded-xl border border-[color:var(--color-line)] p-3">
              <span className={`block text-xs ${muted}`}>{g.label}</span>
              <b className="mt-1 block text-xl">{count === 0 ? t("due.none") : g.kind.endsWith("_OPEN") ? t("due.items", { n: count }) : count}</b>
              <ul className="mt-1 flex flex-col gap-1">
                {items.slice(0, 5).map((i) => (
                  <li key={`${i.employeeId}-${i.kind}`}>
                    <Link
                      href={`/app/sys/${systemId}/hr/employees/${i.employeeId}`}
                      data-testid={`hr-life-due-${i.employeeId}-${i.kind}`}
                      className={`inline-flex min-h-11 items-center text-xs underline-offset-2 hover:underline ${muted}`}
                    >
                      {i.name}
                      {i.date ? ` · ${dayNoYear(i.date, lc)}` : "" /* HR VIS-5e · A ◂ */}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ═══════════════════════════ โปรไฟล์ ═══════════════════════════
type ProfileProps = {
  systemId: string;
  employeeId: string;
  /** ผลของ loadLifecycleForViewer (null = ผู้ดูไม่เห็นข้อมูลบันทึก) */
  life: Life;
  /** สถานะใช้งานของแถว (จาก DTO โปรไฟล์) */
  active: boolean;
};

function Task({ t, systemId, employeeId, item, today, lc }: { t: Awaited<ReturnType<typeof getTranslations>>; systemId: string; employeeId: string; item: ChecklistItem; today: string; lc: string }) { // HR VIS-5e · A ◂ + lc
  const late = !item.done && item.dueDate && item.dueDate < today;
  return (
    <form action={setTaskDoneAction} className="contents">
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="employeeId" value={employeeId} />
      <input type="hidden" name="taskId" value={item.id} />
      <input type="hidden" name="done" value={item.done ? "0" : "1"} />
      <button
        type="submit"
        data-testid={`hr-life-task-${item.id}`}
        aria-pressed={item.done}
        title={item.done ? t("checklist.markOpen") : t("checklist.markDone")}
        className={`flex min-h-11 items-center gap-2 rounded-lg border border-[color:var(--color-line)] px-3 text-left text-sm ${item.done ? muted : "font-semibold"}`}
      >
        <span aria-hidden className="inline-flex h-[18px] w-[18px] flex-none items-center justify-center rounded border border-[color:var(--color-ink)]">
          {item.done ? "✓" : ""}
        </span>
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
        {item.hasCard && <span className={`text-xs font-normal ${muted}`}>{t("checklist.card")}</span>}
        {!item.done && item.dueDate && (
          <span className={`text-xs font-normal ${late ? "text-[color:var(--color-danger)]" : muted}`}>{dayNoYear(item.dueDate, lc) /* HR VIS-5e · A ◂ */}</span>
        )}
      </button>
    </form>
  );
}

/**
 * VIS-1 B2 ▸ แถบทดลองงาน/สัญญา/สิ้นสุดการจ้าง — บนสุดของโปรไฟล์ เหนือฟอร์มแก้ไข (ภาพ 02) · life = null ⇒ ไม่แสดง (ผู้ดูไม่มีสิทธิ์/นอกสาขา) ·
 *   ปุ่ม "ผ่านทดลองงาน" เฉพาะผู้ดูข้อมูลบันทึก (confirmProbation) ◂
 */
export async function LifecycleBanner({ systemId, employeeId, life, active }: ProfileProps) {
  if (!life) return null;
  const auth = await requireTenant();
  const viewer = hrViewerOf(auth);
  const ctx = { tenantId: auth.active.tenantId, systemId };
  const isSelf = await isLinkedTo(ctx, viewer.userId, employeeId);
  const records = canSeeLifecycle(viewer);
  const owner = viewer.role === "OWNER";
  const t = await getTranslations("hr.life");
  const lc = await getLocale(); // HR VIS-5e · A ◂
  const today = thaiDateKey(new Date());
  const hidden = (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="employeeId" value={employeeId} />
    </>
  );
  const probation = life.status === "PROBATION" && life.probationEndAt ? life.probationEndAt : null;
  const left = probation ? daysFrom(today, probation) : 0;
  const leftText = left > 0 ? t("banner.left", { n: left }) : left === 0 ? t("banner.today") : t("banner.over", { n: -left });
  const ended = !!life.offboard && !active;
  const cLeft = life.contractEndAt ? daysFrom(today, life.contractEndAt) : 0;
  const cLeftText = cLeft > 0 ? t("banner.left", { n: cLeft }) : cLeft === 0 ? t("banner.today") : t("banner.over", { n: -cLeft });
  const tone = ended ? "border-[color:var(--color-line)] bg-[color:var(--color-stage)]" : "border-[color:var(--color-accent)]";
  const head = ended ? "" : "text-[color:var(--color-accent)]";
  if (!(probation || ended || life.contractEndAt)) return null;
  return (
    <div data-testid="hr-life-banner" className={`flex flex-wrap items-center gap-3 rounded-2xl border-[1.5px] px-4 py-3 ${tone}`}>
      <div className="min-w-0 flex-1">
        {probation ? (
          <b className="block text-[color:var(--color-accent)]">{t("banner.probation", { date: dateTh(probation, lc /* HR VIS-5e · A ◂ */), left: leftText })}</b>
        ) : ended ? (
          <b className={`block ${head}`}>{t("ended.title")}</b>
        ) : (
          <b className={`block ${head}`}>
            {t("banner.contract", { date: dateTh(life.contractEndAt, lc /* HR VIS-5e · A ◂ */) })} · {cLeftText}
          </b>
        )}
        <small className="mt-1 block text-[color:var(--color-ink-soft)]">
          {life.startDate ? t("banner.start", { date: dateTh(life.startDate, lc /* HR VIS-5e · A ◂ */) }) : ""}
          {probation && life.contractEndAt ? ` · ${t("banner.contract", { date: dateTh(life.contractEndAt, lc /* HR VIS-5e · A ◂ */) })}` : ""}
        </small>
        {ended && life.offboard && (
          <small className="mt-1 block">
            {t("ended.detail", { date: dateTh(life.offboard.endDate, lc /* HR VIS-5e · A ◂ */), reason: life.offboard.reason ? t(`reason.${life.offboard.reason}`) : "—" })}
            {life.offboard.note ? ` · ${t("ended.note", { note: life.offboard.note })}` : ""}
          </small>
        )}
      </div>
      {probation && active && (!isSelf || owner) && records && (/* HRAPI-INT-3 ▸ owner = เจ้าของร้านกดให้ตัวเองได้ (lifecycle.isOwnProbation) ◂ */
        <form action={confirmProbationAction}>
          {hidden}
          <button type="submit" data-testid="hr-life-pass" className={btn}>
            {t("banner.pass")}
          </button>
        </form>
      )}
    </div>
  );
}

/** ส่วนวงจรพนักงานในหน้าโปรไฟล์ — ผู้ดูข้อมูลบันทึกเห็นทั้งหมด · ผู้สิ้นสุดการจ้างได้เห็นรายการรับเข้า/ออก (อ่าน+ติ๊ก) ของสาขาตัวเอง + ปุ่มสิ้นสุด (VIS-1 B1) · คนอื่นไม่เห็นอะไรเพิ่ม */
export async function LifecycleProfile({ systemId, employeeId, life, active }: ProfileProps) {
  const auth = await requireTenant();
  const viewer = hrViewerOf(auth);
  const ctx = { tenantId: auth.active.tenantId, systemId };
  // ผู้ดูคือพนักงานคนนี้เอง (ผูกบัญชี) — ไม่แสดงปุ่มที่ทำกับตัวเองไม่ได้ (lifecycle ปฏิเสธซ้ำอยู่แล้ว)
  const isSelf = await isLinkedTo(ctx, viewer.userId, employeeId);
  // life ≠ null ⇒ ผ่าน canSeeLifecycleOps + ขอบเขตสาขาของแถวแล้ว (lifecycle.ts) · records = บันทึก/เริ่มรายการ (คีย์ตรงเท่านั้น)
  const ops = !!life && canSeeLifecycleOps(viewer);
  const records = ops && canSeeLifecycle(viewer);
  const offOk = canOffboard(viewer) && active && !isSelf;
  if (!ops && !offOk) return null;
  const t = await getTranslations("hr.life");
  const lc = await getLocale(); // HR VIS-5e · A ◂
  const today = thaiDateKey(new Date());
  const [check, notes, policy] = await Promise.all([
    ops ? listChecklist(ctx, viewer, employeeId) : Promise.resolve(null),
    records ? listReviewNotes(ctx, viewer, employeeId) : Promise.resolve(null),
    getLifecyclePolicy(ctx),
  ]);
  const hidden = (
    <>
      <input type="hidden" name="systemId" value={systemId} />
      <input type="hidden" name="employeeId" value={employeeId} />
    </>
  );
  const onDone = check?.onboarding.filter((x) => x.done).length ?? 0;
  const onTotal = check?.onboarding.length ?? 0;

  return (
    <div id="hr-life" className="flex flex-col gap-5">
      {ops && check && (
        <section data-testid="hr-life-checklist" className="flex flex-col gap-3">
          {/* VIS-1 ▸ ไม่มีรายการรับเข้าและเริ่มไม่ได้ (สิ้นสุดแล้ว/ไม่มีคีย์) = ไม่แสดงหัวข้อว่าง ◂ */}
          <h3 className={`items-center gap-2 text-sm font-semibold ${onTotal > 0 || (active && records) ? "flex" : "hidden"}`}>
            {t("checklist.onboarding")}
            <span className="flex-1" />
            {onTotal > 0 && <b>{t("checklist.progress", { done: onDone, total: onTotal })}</b>}
          </h3>
          {onTotal > 0 ? (
            <>
              <div className="h-2 overflow-hidden rounded border border-[color:var(--color-line)] bg-[color:var(--color-surface-2)]">
                <i className="block h-full bg-[color:var(--color-ink)]" style={{ width: `${Math.round((onDone / onTotal) * 100)}%` }} />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {check.onboarding.map((x) => (
                  <Task key={x.id} t={t} systemId={systemId} employeeId={employeeId} item={x} today={today} lc={lc} /* HR VIS-5e · A ◂ */ />
                ))}
              </div>
              {policy.kanban.enabled && <p className={`text-xs ${muted}`}>{t("checklist.kanbanOn")}</p>}
            </>
          ) : (
            active &&
            records && (
              <form action={startChecklistAction}>
                {hidden}
                <input type="hidden" name="kind" value="ONBOARDING" />
                <button type="submit" data-testid="hr-life-start-onboarding" className={ghost}>
                  {t("checklist.startOnboarding")}
                </button>
              </form>
            )
          )}
          {(check.offboarding.length > 0 || !active) && (
            <>
              <h3 className="mt-2 text-sm font-semibold">{t("checklist.offboarding")}</h3>
              {check.offboarding.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {check.offboarding.map((x) => (
                    <Task key={x.id} t={t} systemId={systemId} employeeId={employeeId} item={x} today={today} lc={lc} /* HR VIS-5e · A ◂ */ />
                  ))}
                </div>
              ) : records ? (
                <form action={startChecklistAction}>
                  {hidden}
                  <input type="hidden" name="kind" value="OFFBOARDING" />
                  <button type="submit" data-testid="hr-life-start-offboarding" className={ghost}>
                    {t("checklist.startOffboarding")}
                  </button>
                </form>
              ) : (
                <p className={`text-xs ${muted}`}>—</p>
              )}
            </>
          )}
        </section>
      )}

      {records && notes && (
        <section data-testid="hr-life-notes" className="flex flex-col gap-3">
          <h3 className="text-sm font-semibold">{t("notes.title")}</h3>
          {notes.items.length === 0 && <p className={`text-xs ${muted}`}>{t("notes.empty")}</p>}
          <ul className="flex flex-col gap-2">
            {notes.items.map((n) => (
              <li key={n.id} data-testid={`hr-life-note-${n.id}`} className="rounded-xl border border-[color:var(--color-line)] px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border px-2 py-0.5 text-xs">{t(`notes.kinds.${n.kind}`)}</span>
                  <b className="min-w-0 flex-1 truncate">{n.title}</b>
                  <span className={`text-xs ${muted}`}>{dateTh(n.createdAt, lc) /* HR VIS-5e · A ◂ */}</span>
                </div>
                <p className="mt-1 whitespace-pre-wrap">{n.body}</p>
                <p className={`mt-1 text-xs ${muted}`}>
                  {[
                    n.periodLabel,
                    n.score !== null ? t("notes.scoreOf", { n: n.score }) : null,
                    n.authorName ? t("notes.by", { name: n.authorName }) : null,
                    n.visibleToEmployee ? t("notes.shown") : t("notes.hidden"),
                    n.acknowledgedAt ? t("notes.acked", { date: dateTh(n.acknowledgedAt, lc) }) /* HR VIS-5e · A ◂ */ : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
          {!isSelf && (
            <details className="rounded-xl border border-[color:var(--color-line)] px-3 py-2">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{t("notes.add")}</summary>
              <form action={addReviewNoteAction} data-testid="hr-life-note-add" className="mt-2 flex flex-col gap-2">
                {hidden}
                <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                  {t("notes.kind")}
                  <select name="kind" defaultValue="NOTE" className="input min-h-11">
                    {NOTE_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {t(`notes.kinds.${k}`)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                  {t("notes.fieldTitle")}
                  <input name="title" required maxLength={120} className="input min-h-11" />
                </label>
                <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                  {t("notes.fieldBody")}
                  <textarea name="body" required maxLength={4000} rows={3} className="input" />
                </label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                    {t("notes.period")}
                    <input name="periodLabel" placeholder="2026-Q4" className="input min-h-11" />
                  </label>
                  <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                    {t("notes.score")}
                    <select name="score" defaultValue="" className="input min-h-11">
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={`flex flex-col gap-1 text-xs ${muted}`}>
                    {t("notes.visible")}
                    <select name="visibleToEmployee" defaultValue="" className="input min-h-11">
                      <option value="">{t("notes.visibleDefault")}</option>
                      <option value="yes">{t("notes.visibleYes")}</option>
                      <option value="no">{t("notes.visibleNo")}</option>
                    </select>
                  </label>
                </div>
                <p className={`text-xs ${muted}`}>{t("notes.writtenAlways")} · {t("notes.appendOnly")}</p>
                <button type="submit" className={`${btn} self-start`}>
                  {t("notes.save")}
                </button>
              </form>
            </details>
          )}
        </section>
      )}

      {offOk && (
        <details data-testid="hr-life-offboard" className="rounded-xl border border-[color:var(--color-line)] px-3 py-2">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-[color:var(--color-danger)]">{t("offboard.open")}</summary>
          <form action={offboardEmployeeAction} className="mt-2 flex flex-col gap-3">
            {hidden}
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("offboard.date")}
              <HrDateField name="endDate" max={today} defaultValue={today} testId="hr-life-offboard-date" label={t("offboard.date")} /* HR VIS-5e · A ◂ D11 */ />
            </label>
            <p className={`text-xs ${muted}`}>{t("offboard.future")}</p>
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("offboard.reason")}
              <select name="reason" required defaultValue="" data-testid="hr-life-offboard-reason" className="input min-h-11">
                <option value="" disabled>
                  {t("offboard.choose")}
                </option>
                {OFFBOARD_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {t(`reason.${r}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("offboard.note")}
              <textarea name="note" maxLength={500} rows={2} data-testid="hr-life-offboard-note" className="input" />
            </label>
            {/* r2-1: ร้านตั้งให้ถอนสิทธิ์ ⇒ เฉพาะเจ้าของร้านเลือกไม่ถอนได้ (คนอื่นเห็นช่องติ๊กแบบล็อก + ค่าที่ส่งจริง) */}
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" name="revokeAccess" defaultChecked={policy.revokeAppAccess} disabled={policy.revokeAppAccess && viewer.role !== "OWNER"} aria-describedby={policy.revokeAppAccess && viewer.role !== "OWNER" ? "hr-life-offboard-access-why" : undefined} /* HR VIS-5e · A ◂ */ data-testid="hr-life-offboard-access" className="h-5 w-5" />
              {t("offboard.access")}
            </label>
            {policy.revokeAppAccess && viewer.role !== "OWNER" && <p id="hr-life-offboard-access-why" className={`text-xs ${muted}`}>{t("settings.ownerSwitch")}</p> /* HR VIS-5e · A ◂ B1 เหตุผลของช่องที่ล็อก (ข้อความเดิมของการ์ดตั้งค่า) */}
            {policy.revokeAppAccess && viewer.role !== "OWNER" && <input type="hidden" name="revokeAccess" value="on" />}
            <div role="note" className="rounded-lg border border-[color:var(--color-danger)] px-3 py-2 text-xs">
              <p>{t("offboard.effects")}</p>
              {policy.autoRevokePin && <p className="mt-1">{t("offboard.pin")}</p>}
              <p className="mt-1 font-semibold">{t("offboard.payslips")}</p>
            </div>
            <button type="submit" data-testid="hr-life-offboard-confirm" className="btn min-h-[44px] self-start border border-[color:var(--color-danger)] text-sm text-[color:var(--color-danger)]">
              {t("offboard.confirm")}
            </button>
          </form>
        </details>
      )}
    </div>
  );
}

// ═══════════════════════════ หน้าตั้งค่า ═══════════════════════════
const tplText = (rows: LifeTemplateRow[]) => rows.map((r) => `${r.key} | ${r.title} | ${r.dueDays}`).join("\n");

/** ค่าตั้งวงจรพนักงาน — ผู้ดูข้อมูลบันทึกเห็น · แก้ได้เฉพาะผู้ดูแลทุกสาขา (ค่าทั้งร้าน) */
export async function LifecycleSettings({ systemId }: { systemId: string }) {
  const auth = await requireTenant();
  const viewer = hrViewerOf(auth);
  if (!canSeeLifecycle(viewer)) return null;
  const ctx = { tenantId: auth.active.tenantId, systemId };
  const t = await getTranslations("hr.life");
  const tv = await getTranslations("hr.setview"); // HR VIS-5d ◂
  const [pol, boards] = await Promise.all([getLifecyclePolicy(ctx), lifecycleBoards(ctx, viewer)]);
  const shopWide = viewer.role === "OWNER" || (Array.isArray(viewer.unitAccess) && (viewer.unitAccess.length === 0 || viewer.unitAccess.includes("*")));
  return <SettingsForm systemId={systemId} pol={pol} boards={boards} t={t} tv={tv} editable={shopWide} owner={viewer.role === "OWNER"} />; // HR VIS-5d ◂
}

function SettingsForm({ systemId, pol, boards, t, tv, editable, owner }: { systemId: string; pol: LifecyclePolicy; boards: { id: string; name: string }[]; t: Awaited<ReturnType<typeof getTranslations>>; tv: Awaited<ReturnType<typeof getTranslations>>; editable: boolean; owner: boolean }) {
  // HR VIS-5d ▸ §7.3: a viewer the save would refuse (branch-limited) sees the values as text + the reason — no disabled fieldset ◂
  const yesNo = (b: boolean) => (b ? tv("ro.yes") : tv("ro.no")); // HR VIS-5d ◂
  const tplList = (rows: LifeTemplateRow[]) => rows.map((r) => `${r.title} (${r.dueDays})`).join(" · ") || tv("ro.none"); // HR VIS-5d ◂
  const lockedOn = (k: "autoRevokePin" | "revokeAppAccess", label: string) => (
    <p className="flex min-h-11 items-center gap-2 text-sm">
      <input type="hidden" name={k} value="on" />
      <span className="flex-1">{label}</span>
      <b className="text-xs">{tv("ro.ownerOnly")}</b>
    </p>
  ); // HR VIS-5d ▸ owner-only switch that is on: value as text (was a disabled checkbox) · the hidden "on" is the value the form sent before ◂
  const tpl = { title: tv("tpl.title"), days: tv("tpl.days"), add: tv("tpl.add"), remove: tv("tpl.remove"), up: tv("tpl.up"), down: tv("tpl.down") }; // HR VIS-5d ◂
  return (
    <section id="hr-life" data-testid="hr-life-settings" className="flex flex-col gap-3 rounded-[18px] border border-[color:var(--color-line)] bg-[color:var(--color-surface)] p-5">{/* HR VIS-5d ◂ */}
      <h2 className="text-base font-bold">{t("settings.title")}</h2>{/* HR VIS-5d ◂ */}
      <p className={`text-xs ${muted}`}>{t("settings.desc")}</p>
      {!editable && (
        <SetReadOnly
          note={<p role="note" data-testid="hr-set-readonly-life" className={roNoteCls}>{tv("ro.life")}</p>}
          rows={[
            [t("settings.leadProbation"), String(pol.probationLeadDays)],
            [t("settings.leadContract"), String(pol.contractLeadDays)],
            [t("settings.kanban"), yesNo(pol.kanban.enabled)],
            [t("settings.board"), boards.find((b) => b.id === pol.kanban.boardId)?.name ?? tv("ro.none")],
            [t("settings.assign"), pol.assignTo === "OWNER" ? t("settings.assignOwner") : t("settings.assignManager")],
            [t("settings.autoPin"), yesNo(pol.autoRevokePin)],
            [t("settings.revokeApp"), yesNo(pol.revokeAppAccess)],
            [t("settings.tplOn"), tplList(pol.onboardingTemplate)],
            [t("settings.tplOff"), tplList(pol.offboardingTemplate)],
          ]}
        />
      )}{/* HR VIS-5d ◂ */}
      {editable && (<>{/* HR VIS-5d ▸ form only for the viewer who can save ◂ */}
      <form action={saveLifecyclePolicyAction} className="flex flex-col gap-3">
        <input type="hidden" name="systemId" value={systemId} />
        <fieldset className="flex flex-col gap-3">{/* HR VIS-5d ▸ never disabled (form rendered only when editable) ◂ */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("settings.leadProbation")}
              <input type="number" name="probationLeadDays" min={0} max={90} defaultValue={pol.probationLeadDays} data-testid="hr-life-lead-probation" className="input min-h-11 text-[color:var(--color-ink)]" />{/* HR VIS-5e · A ◂ 5d-N4 ค่าในช่องเป็นสีตัวอักษรปกติ */}
            </label>
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("settings.leadContract")}
              <input type="number" name="contractLeadDays" min={0} max={180} defaultValue={pol.contractLeadDays} data-testid="hr-life-lead-contract" className="input min-h-11 text-[color:var(--color-ink)]" />{/* HR VIS-5e · A ◂ 5d-N4 ค่าในช่องเป็นสีตัวอักษรปกติ */}
            </label>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="kanbanEnabled" defaultChecked={pol.kanban.enabled} data-testid="hr-life-kanban" className="h-5 w-5" />
            {t("settings.kanban")}
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("settings.board")}
              <select name="boardId" defaultValue={pol.kanban.boardId ?? ""} className="input min-h-11 text-[color:var(--color-ink)]">{/* HR VIS-5e · A ◂ 5d-N4 */}
                <option value="">{t("settings.noBoard")}</option>
                {boards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={`flex flex-col gap-1 text-xs ${muted}`}>
              {t("settings.assign")}
              <select name="assignTo" defaultValue={pol.assignTo} className="input min-h-11 text-[color:var(--color-ink)]">{/* HR VIS-5e · A ◂ 5d-N4 */}
                <option value="UNIT_MANAGER">{t("settings.assignManager")}</option>
                <option value="OWNER">{t("settings.assignOwner")}</option>
              </select>
            </label>
          </div>
          {/* r2-8: ปิดสองข้อนี้ได้เฉพาะเจ้าของร้าน — คนอื่นเห็นแบบล็อกเมื่อเปิดอยู่ (ค่าเดิมส่งไปกับฟอร์ม) */}
          {pol.autoRevokePin && !owner ? lockedOn("autoRevokePin", t("settings.autoPin")) : ( // HR VIS-5d ◂
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="autoRevokePin" defaultChecked={pol.autoRevokePin} className="h-5 w-5" />{/* HR VIS-5d ◂ */}
            {t("settings.autoPin")}
          </label>
          )}{/* HR VIS-5d ◂ */}
          {pol.revokeAppAccess && !owner ? lockedOn("revokeAppAccess", t("settings.revokeApp")) : (
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" name="revokeAppAccess" defaultChecked={pol.revokeAppAccess} className="h-5 w-5" />{/* HR VIS-5d ◂ */}
            {t("settings.revokeApp")}
          </label>
          )}{/* HR VIS-5d ◂ */}
          {!owner && <p className={`text-xs ${muted}`}>{t("settings.ownerSwitch")}</p>}
          <div className={`flex flex-col gap-1 text-xs ${muted}`}>{/* HR VIS-5d ▸ Q8 row editor over the original textarea ◂ */}
            <span>{t("settings.tplOn")}</span>
            <TemplateRowsEditor initial={pol.onboardingTemplate} labels={tpl} prefix="on">
            <textarea name="onboardingTemplate" rows={7} defaultValue={tplText(pol.onboardingTemplate)} aria-label={t("settings.tplOn")} data-testid="hr-life-template-onboarding" className="input font-mono" />
            <p className={`text-xs ${muted}`}>{t("settings.tplHelp")}</p>
            </TemplateRowsEditor>
          </div>{/* HR VIS-5d ◂ */}
          <div className={`flex flex-col gap-1 text-xs ${muted}`}>{/* HR VIS-5d ◂ */}
            <span>{t("settings.tplOff")}</span>
            <TemplateRowsEditor initial={pol.offboardingTemplate} labels={tpl} prefix="off">
            <textarea name="offboardingTemplate" rows={6} defaultValue={tplText(pol.offboardingTemplate)} aria-label={t("settings.tplOff")} data-testid="hr-life-template-offboarding" className="input font-mono" />
            <p className={`text-xs ${muted}`}>{t("settings.tplHelp")}</p>
            </TemplateRowsEditor>
          </div>{/* HR VIS-5d ◂ */}
          <button type="submit" className={`${btn} self-start`} data-testid="hr-life-save">{/* HR VIS-5d ▸ testid for the press probe (controller ruling 5) ◂ */}
            {t("settings.save")}
          </button>
        </fieldset>
      </form>
      </>)}{/* HR VIS-5d ◂ */}
    </section>
  );
}
