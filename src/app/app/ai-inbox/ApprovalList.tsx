"use client";

// รายการ + ปุ่มของหน้า "รออนุมัติ" — ยืนยัน/ตีกลับผ่าน action เดิม (ด่านสิทธิ์ทั้งหมดอยู่ฝั่งเซิร์ฟเวอร์) · หน้าจอแค่แสดงผลที่เซิร์ฟเวอร์ตอบ
//   งานอันตราย = 2 จังหวะ (กดครั้งแรกยังไม่ส่ง) และเซิร์ฟเวอร์กันซ้ำด้วย needsSecondConfirm · คำเตือนที่ต้องรับทราบ = คนติ๊กเอง
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { confirmPlanAction, confirmProposalAction, confirmProposalBatchAction, rejectPlanAction, rejectProposalAction } from "@/lib/ai/actions";
import type { ExternalApproval } from "@/lib/ai/external-approvals";
import { emitProposalDone } from "@/lib/ui/ai-events";
import { formatThaiDateTime } from "@/lib/ui/date";
import { PlanSteps } from "@/components/ai/PlanSteps";

type Warnings = NonNullable<ExternalApproval["fence"]>["warnings"];
type Msg = { ok: boolean; text: string };
const muted = "text-[color:var(--color-muted)]";
/** ปุ่ม "กดอีกครั้ง" ของงานอันตรายกดได้หลังเวลานี้ — กันแตะเบิ้ลที่ทำสองจังหวะรวดเดียว */
const ARM_DELAY_MS = 1000;
const money = (satang: number) => (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const danger = { background: "var(--color-danger)", color: "var(--color-surface)" };

/** `tenantId` = ร้านของรายการชุดนี้ — ส่งไปเทียบทุกครั้งที่กด (สลับร้านในอีกแท็บ = ได้ข้อความบอก การ์ดไม่หาย) */
export function ApprovalList({ items, tenantId }: { items: ExternalApproval[]; tenantId: string }) {
  const t = useTranslations("aiInbox");
  const router = useRouter();
  const [busy, start] = useTransition();
  const [active, setActive] = useState<string | null>(null); // ใบ/ชุดที่กำลังส่ง
  const [armed, setArmed] = useState<string | null>(null);
  const [ready, setReady] = useState<string | null>(null); // ใบ/ชุดที่ปุ่มครั้งที่สองกดได้แล้ว
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setReady(armed), ARM_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setReady(null);
    };
  }, [armed]);
  const [gone, setGone] = useState<string[]>([]); // ทำเสร็จแล้ว — เอาออกทันที ไม่รอโหลดใหม่
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [acks, setAcks] = useState<Record<string, string[]>>({});
  const [warn, setWarn] = useState<Record<string, Warnings>>({});
  const [msg, setMsg] = useState<Msg | null>(null);

  const rows = items.filter((i) => !gone.includes(i.id));
  const note = (id: string, text: string) => setNotes((n) => ({ ...n, [id]: text }));
  /** งานคืน true = เปิดร้านอื่นอยู่: ไม่โหลดหน้าใหม่ (คุกกี้ชี้อีกร้าน — โหลดแล้วการ์ดของร้านนี้จะหายพร้อมข้อความ) */
  const run = (key: string, job: () => Promise<boolean | void>) => {
    if (busy) return;
    setActive(key);
    setMsg(null);
    note(key, "");
    start(async () => {
      let otherShop = false;
      try {
        otherShop = (await job()) === true;
      } catch {
        note(key, t("netError"));
      }
      if (otherShop) return;
      window.dispatchEvent(new Event("app:badges-refresh")); // ตัวเลขข้างเมนูลดตามทันที
      router.refresh();
    });
  };
  const close = (id: string, m: Msg) => {
    setGone((g) => [...g, id]);
    setMsg(m);
  };

  const confirm = (i: ExternalApproval) => {
    if (i.destructive && armed !== i.id) {
      setArmed(i.id);
      note(i.id, "");
      return;
    }
    if (i.destructive && ready !== i.id) return;
    run(i.id, async () => {
      const twice = armed === i.id;
      const ackCodes = acks[i.id] ?? [];
      const r =
        i.type === "plan"
          ? await confirmPlanAction(i.id, { tenantId, ...(twice ? { confirm2x: true } : {}) })
          : await confirmProposalAction(i.id, { tenantId, ...(twice ? { confirm2x: true } : {}), ...(ackCodes.length ? { ackCodes } : {}) });
      if (r.needsSecondConfirm) {
        setArmed(i.id);
        return;
      }
      setArmed(null);
      if (r.wrongShop) {
        note(i.id, r.note);
        return true;
      }
      if (r.ok) {
        close(i.id, { ok: true, text: r.note });
        emitProposalDone(1);
      } else if (r.closed) close(i.id, { ok: false, text: r.note });
      else {
        if ("warnings" in r && r.warnings) setWarn((w) => ({ ...w, [i.id]: r.warnings! }));
        note(i.id, r.note);
      }
    });
  };
  const reject = (i: ExternalApproval) =>
    run(i.id, async () => {
      const r = i.type === "plan" ? await rejectPlanAction(i.id, { tenantId }) : await rejectProposalAction(i.id, { tenantId });
      setArmed(null);
      if (r.wrongShop) {
        note(i.id, r.note);
        return true;
      }
      if (r.ok) close(i.id, { ok: true, text: t("rejected") });
      else if (r.closed) close(i.id, { ok: false, text: r.note }); // มีคนทำ/ตีกลับไปก่อน — บอกผล แล้วเอาการ์ดออก
      else note(i.id, r.note);
    });
  const confirmBatch = (id: string, risky: boolean) => {
    const key = `batch:${id}`;
    if (risky && armed !== key) {
      setArmed(key);
      return;
    }
    if (risky && ready !== key) return;
    run(key, async () => {
      const r = await confirmProposalBatchAction(id, { tenantId, ...(armed === key ? { confirm2x: true } : {}), ackCodes: acks });
      if (r.needsSecondConfirm) {
        setArmed(key);
        return;
      }
      setArmed(null);
      if (r.items.length === 0) {
        note(key, r.note); // ทั้งชุดไม่ได้ทำ (เช่นสลับร้านไปแล้ว) — การ์ดยังอยู่
        return r.wrongShop === true;
      }
      const done = r.items.filter((x) => x.ok).map((x) => x.id);
      setGone((g) => [...g, ...done]);
      setNotes((n) => ({ ...n, ...Object.fromEntries(r.items.filter((x) => !x.ok).map((x) => [x.id, x.note])) }));
      emitProposalDone(done.length);
      setMsg({ ok: r.ok, text: r.note });
    });
  };

  // ชุดข้อเสนอ (≥ 2 ใบที่ยังรอและกดได้) — หัวชุดอยู่เหนือใบแรกของชุด
  const batches = new Map<string, { title: string; items: ExternalApproval[] }>();
  for (const i of rows) {
    const b = i.canApprove ? i.fence?.batch : null;
    if (b) batches.set(b.id, { title: b.title, items: [...(batches.get(b.id)?.items ?? []), i] });
  }

  return (
    <>
      <div aria-live="polite" className="sticky top-16 z-10 empty:hidden">
        {msg && (
          <p className="rounded-lg border bg-[color:var(--color-surface)] px-3 py-2.5 text-base shadow-sm" style={msg.ok ? undefined : { color: "var(--color-danger)" }} data-testid="ai-inbox-msg">
            {msg.text}
          </p>
        )}
      </div>
      <ul className="flex flex-col gap-3 empty:hidden">
        {rows.map((i) => {
          const b = i.canApprove ? i.fence?.batch : null;
          const group = b ? batches.get(b.id) : undefined;
          const key = `batch:${b?.id}`;
          const risky = !!group?.items.some((x) => x.destructive);
          const warnings = warn[i.id] ?? i.fence?.warnings ?? [];
          const working = busy && active === i.id;
          const isArmed = armed === i.id;
          return (
            <li key={i.id} className="flex flex-col gap-3">
              {b && group && group.items.length > 1 && group.items[0].id === i.id && (
                <div className="card flex flex-col gap-3 p-4" data-testid="ai-inbox-batch">
                  <div>
                    <p className="text-base font-semibold">{group.title}</p>
                    <p className={`text-sm ${muted}`}>{t("batchCount", { count: group.items.length })}</p>
                  </div>
                  <button type="button" disabled={busy || (armed === key && ready !== key)} onClick={() => confirmBatch(b.id, risky)} className="btn btn-primary min-h-[44px] text-base disabled:opacity-50" style={armed === key ? danger : undefined} data-testid="ai-inbox-batch-confirm">
                    {busy && active === key ? t("working") : armed === key ? t("confirmBatchAgain") : t("confirmBatch", { count: group.items.length })}
                  </button>
                  {notes[key] && <p role="alert" className="text-base text-[color:var(--color-danger)]">{notes[key]}</p>}
                </div>
              )}
              <article className="card flex flex-col gap-3 p-4" data-testid="ai-inbox-item" data-id={i.id} data-can-approve={i.canApprove ? "1" : "0"} style={i.destructive ? { borderColor: "var(--color-danger)" } : undefined}>
                <div className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm ${muted}`}>
                  <span className="min-w-0 break-words" data-testid="ai-inbox-origin">
                    {t("from", { name: i.connection || t(i.via === "app" ? "unknownApp" : "unknownKey") })}
                  </span>
                  <time dateTime={i.createdAt}>{formatThaiDateTime(i.createdAt)}</time>
                </div>
                <div>
                  {i.kindLabel && <h2 className="text-base font-semibold">{i.kindLabel}</h2>}
                  {(i.fence?.amountSatang ?? 0) > 0 && (
                    <p className="mt-1 flex items-baseline justify-between gap-3" data-testid="ai-inbox-amount">
                      <span className={`text-base ${muted}`}>{t("amount")}</span>
                      <span className="text-right text-2xl font-semibold tabular-nums">{t("baht", { amount: money(i.fence!.amountSatang) })}</span>
                    </p>
                  )}
                  {i.fence?.amountUnknown && (
                    <p className="mt-1 flex items-baseline justify-between gap-3" data-testid="ai-inbox-amount-unknown">
                      <span className={`text-base ${muted}`}>{t("amount")}</span>
                      <span className="text-right text-base font-semibold" style={{ color: "var(--color-danger)" }}>{t("amountUnknown")}</span>
                    </p>
                  )}
                  {i.type === "plan" && i.steps.length > 0 && <h2 className="text-base font-semibold">{t("planHeading", { count: i.steps.length })}</h2>}
                  <p className={`mt-1 whitespace-pre-wrap break-words text-base ${i.type === "plan" ? muted : ""}`}>
                    {i.type === "plan" ? t("aiSays", { text: i.summary }) : i.kindLabel && i.summary.startsWith(`${i.kindLabel} · `) ? i.summary.slice(i.kindLabel.length + 3) : i.summary}
                  </p>
                  {i.steps.length > 0 && (
                    <PlanSteps steps={i.steps} dangerLabel={t("stepDanger")} sendLabel={t("stepSend")} aiSays={(text) => t("aiSays", { text })} />
                  )}
                </div>
                {i.fence?.irreversible && (
                  <div className="rounded-lg border p-3 text-base" style={{ borderColor: "var(--color-danger)" }}>
                    <p className="font-semibold" style={{ color: "var(--color-danger)" }}>{i.fence.irreversible.titleTh}</p>
                    <p className="mt-1">{t("willHappen", { text: i.fence.irreversible.whatTh })}</p>
                    <p className="mt-1">{t("cannotUndo", { text: i.fence.irreversible.cannotUndoTh })}</p>
                  </div>
                )}
                {i.canApprove &&
                  warnings.map((w) => (
                    <div key={w.code} className="rounded-lg border p-3 text-base" style={{ borderColor: "var(--color-tag-amber)" }}>
                      <p>{w.messageTh}</p>
                      {w.lawTh && <p className={`mt-1 ${muted}`}>{t("law", { text: w.lawTh })}</p>}
                      {w.needsAck && (
                        <label className="mt-1 flex min-h-[44px] items-center gap-2 font-medium">
                          <input
                            type="checkbox"
                            className="h-5 w-5"
                            data-testid={`ai-inbox-ack-${w.code}`}
                            checked={(acks[i.id] ?? []).includes(w.code)}
                            onChange={(e) => {
                              const on = e.target.checked;
                              setAcks((a) => ({ ...a, [i.id]: [...(a[i.id] ?? []).filter((c) => c !== w.code), ...(on ? [w.code] : [])] }));
                            }}
                          />
                          {t("ack")}
                        </label>
                      )}
                    </div>
                  ))}
                <p className={`text-base ${muted}`} data-testid="ai-inbox-reason">
                  {i.inactive
                    ? t("inactive")
                    : !i.canApprove
                      ? t("cannotApprove")
                      : i.destructive
                        ? t(i.confirmKind === "send" ? "reasonSend" : i.neutralConfirm || (i.confirmKind === "important" && !i.fence?.irreversible) ? "reasonDouble" : "reasonDanger")
                        : t(i.type === "plan" ? "reasonPlan" : "reasonChange")}
                  {i.canApprove && !i.inactive && i.alsoSends && ` · ${t("alsoSends")}`}
                  {i.canApprove && i.expiresAt && ` · ${t("until", { time: formatThaiDateTime(i.expiresAt) })}`}
                </p>
                {notes[i.id] && (
                  <p role="alert" className="break-words text-base text-[color:var(--color-danger)]" data-testid="ai-inbox-note">{notes[i.id]}</p>
                )}
                <div className="flex gap-2">
                  {i.canApprove && (
                    <button type="button" disabled={busy || (isArmed && ready !== i.id)} onClick={() => confirm(i)} className="btn btn-primary min-h-[44px] flex-1 text-base disabled:opacity-50" style={isArmed ? danger : undefined} data-testid="ai-inbox-confirm">
                      {working ? t("working") : isArmed ? t(i.confirmKind === "send" ? "confirmSendAgain" : "confirmAgain") : t(i.confirmKind === "send" ? "confirmSend" : "confirm")}
                    </button>
                  )}
                  <button type="button" disabled={busy} onClick={() => reject(i)} className="btn btn-ghost min-h-[44px] text-base disabled:opacity-50" data-testid="ai-inbox-reject">
                    {t("reject")}
                  </button>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </>
  );
}
