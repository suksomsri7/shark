"use client";

// ACC T7.3/T7.4 ▸ ปุ่มของจอบัญชีที่ "ให้เลขาทำ": สร้างข้อเสนอผ่านชั้นเครื่องมือของเลขา (รั้ว T7.6) แล้วเปิดแผงผู้ช่วยให้คนยืนยัน
//   AuditFixButton — ให้เลขาแก้ข้อค้นพบหนึ่งรายการ · MonthClosePack — เตรียมชุดปิดเดือน + ยืนยันทีละใบ/ทั้งชุด (สองชั้นเมื่อมีงานกลับไม่ได้)
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { listBatchAction, prepareMonthCloseAction, proposeAuditFixAction, type BatchItemView } from "@/lib/ai/account-screen-actions";
import { confirmProposalAction, confirmProposalBatchAction, rejectProposalAction } from "@/lib/ai/actions";

const openAssistant = () => window.dispatchEvent(new CustomEvent("app:ai-open"));

export function AuditFixButton({ systemId, check, findingKey, label }: { systemId: string; check: string; findingKey: string; label: string }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        className="btn btn-primary btn-sm min-h-[36px]"
        data-testid="audit-fix-btn"
        disabled={pending}
        title={label}
        onClick={() =>
          start(async () => {
            const r = await proposeAuditFixAction(systemId, check, findingKey);
            setNote({ ok: r.ok, text: r.note });
            if (r.ok) openAssistant();
          })
        }
      >
        {pending ? "กำลังเตรียม…" : "ให้เลขาแก้"}
      </button>
      {note && (
        <span className="text-xs" style={{ color: note.ok ? "var(--color-muted)" : "var(--color-danger)" }} data-testid="audit-fix-note">
          {note.text}
        </span>
      )}
    </span>
  );
}

const STATUS_TH: Record<string, string> = { PENDING: "รอยืนยัน", EXECUTED: "ทำแล้ว", REJECTED: "ยกเลิกแล้ว", FAILED: "ไม่สำเร็จ", EXPIRED: "หมดอายุ" };

export function MonthClosePack({ systemId, period, canClose, initialBatchId }: { systemId: string; period: string; canClose: boolean; initialBatchId: string | null }) {
  const router = useRouter();
  const [batchId, setBatchId] = useState<string | null>(initialBatchId);
  const [items, setItems] = useState<BatchItemView[] | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  // ACC T7c ▸ ผลของการยืนยันทั้งชุดรอบล่าสุดต่อใบ — ใบที่ "ไม่ได้ทำเพราะขึ้นกับใบที่ล้ม" แสดงเหตุผลใต้ใบ ◂
  const [runNotes, setRunNotes] = useState<Record<string, { note: string; dependency: boolean; ok: boolean }>>({});
  const [pending, start] = useTransition();
  const reload = async (id: string) => setItems(await listBatchAction(id));

  useEffect(() => {
    if (initialBatchId) listBatchAction(initialBatchId).then(setItems).catch(() => setItems([]));
  }, [initialBatchId]);

  const prepare = () =>
    start(async () => {
      const r = await prepareMonthCloseAction(systemId, period);
      setNote({ ok: r.ok, text: r.note });
      if (r.ok && r.batchId) {
        setBatchId(r.batchId);
        await reload(r.batchId);
        router.replace(`?p=${period}&batch=${encodeURIComponent(r.batchId)}`, { scroll: false });
      }
    });
  const confirmOne = (it: BatchItemView) =>
    start(async () => {
      const two = it.risk === "DESTRUCTIVE";
      if (two && armed !== it.id) {
        setArmed(it.id);
        return;
      }
      const r = await confirmProposalAction(it.id, two ? { confirm2x: true } : undefined);
      setArmed(null);
      setNote({ ok: r.ok, text: r.note });
      if (batchId) await reload(batchId);
      router.refresh();
    });
  const rejectOne = (it: BatchItemView) =>
    start(async () => {
      const r = await rejectProposalAction(it.id);
      setNote({ ok: r.ok, text: r.note });
      if (batchId) await reload(batchId);
    });
  const pendingItems = (items ?? []).filter((i) => i.status === "PENDING");
  const anyIrreversible = pendingItems.some((i) => i.risk === "DESTRUCTIVE");
  const confirmAll = () =>
    start(async () => {
      if (!batchId) return;
      if (anyIrreversible && armed !== "ALL") {
        setArmed("ALL");
        return;
      }
      const r = await confirmProposalBatchAction(batchId, anyIrreversible ? { confirm2x: true } : undefined);
      setArmed(null);
      setNote({ ok: r.ok, text: r.note });
      setRunNotes(Object.fromEntries(r.items.filter((i) => !i.ok || i.dependencySkipped).map((i) => [i.id, { note: i.note, dependency: i.dependencySkipped === true, ok: i.ok }])));
      await reload(batchId);
      router.refresh();
    });

  return (
    <section className="card flex flex-col gap-3" data-testid="month-close-pack">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">ชุดปิดเดือนสำหรับเลขา</h2>
          <p className="text-xs text-[color:var(--color-muted)]">เลขาเตรียมข้อเสนอตามลำดับขั้น (ปิดงวดอยู่ท้ายสุด) — ไม่มีอะไรลงบัญชีจนกว่าคุณกดยืนยัน · ระบบไม่ยื่นแบบใด ๆ ให้</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary btn-sm min-h-[40px]" data-testid="month-close-prepare" disabled={pending || !canClose} onClick={prepare}>
            {pending && !items ? "กำลังเตรียม…" : batchId ? "เตรียมชุดใหม่" : "ให้เลขาเตรียมชุดปิดเดือน"}
          </button>
          {batchId && (
            <button type="button" className="btn btn-ghost btn-sm min-h-[40px]" data-testid="month-close-open-assistant" onClick={openAssistant}>
              ดูที่แผงผู้ช่วย
            </button>
          )}
        </div>
      </div>
      {note && (
        <p className="text-sm" style={{ color: note.ok ? "var(--color-ink)" : "var(--color-danger)" }} data-testid="month-close-note">
          {note.text}
        </p>
      )}
      {items && items.length > 0 && (
        <>
          <ol className="flex flex-col gap-2" data-testid="month-close-items">
            {items
              .slice()
              .sort((a, b) => a.index - b.index)
              .map((it) => (
                <li key={it.id} className="rounded-lg border p-2 text-sm" data-testid="month-close-item" data-status={it.status} style={it.risk === "DESTRUCTIVE" ? { borderColor: "var(--color-danger)" } : undefined}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="whitespace-pre-wrap break-words">
                        {it.index}. {it.summary}
                      </div>
                      {it.irreversible && (
                        <div className="mt-0.5 text-xs" style={{ color: "var(--color-danger)" }}>
                          {it.irreversible.titleTh} — {it.irreversible.cannotUndoTh}
                        </div>
                      )}
                      {it.resultNote && it.status !== "PENDING" && <div className="mt-0.5 text-xs text-[color:var(--color-muted)]">{it.resultNote}</div>}
                      {it.status === "PENDING" && runNotes[it.id] && (
                        <div className="mt-0.5 text-xs" style={{ color: runNotes[it.id]!.dependency ? "var(--color-muted)" : "var(--color-danger)" }} data-testid={runNotes[it.id]!.dependency ? "month-close-item-skipped" : "month-close-item-failed"}>
                          {runNotes[it.id]!.note}
                        </div>
                      )}
                    </div>
                    {it.status === "PENDING" ? (
                      <div className="flex gap-1.5">
                        <button type="button" className="btn btn-sm min-h-[36px]" data-testid="month-close-item-confirm" disabled={pending} onClick={() => confirmOne(it)} style={it.risk === "DESTRUCTIVE" && armed === it.id ? { background: "var(--color-danger)", color: "var(--color-surface)" } : undefined}>
                          {it.risk === "DESTRUCTIVE" ? (armed === it.id ? "แน่ใจนะ? ย้อนไม่ได้ กดอีกครั้ง" : "ยืนยัน (สองชั้น)") : "ยืนยัน"}
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm min-h-[36px]" data-testid="month-close-item-reject" disabled={pending} onClick={() => rejectOne(it)}>
                          ไม่ทำ
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs font-medium" data-testid="month-close-item-status">
                        {STATUS_TH[it.status] ?? it.status}
                      </span>
                    )}
                  </div>
                </li>
              ))}
          </ol>
          {pendingItems.length > 0 && (
            <button type="button" className="btn btn-primary min-h-[44px]" data-testid="month-close-confirm-all" disabled={pending} onClick={confirmAll} style={anyIrreversible && armed === "ALL" ? { background: "var(--color-danger)", color: "var(--color-surface)" } : undefined}>
              {anyIrreversible ? (armed === "ALL" ? `แน่ใจนะ? มีรายการที่ย้อนไม่ได้ — กดอีกครั้งเพื่อทำทั้ง ${pendingItems.length} รายการ` : `ยืนยันทั้งชุด (${pendingItems.length} รายการ · สองชั้น)`) : `ยืนยันทั้งชุด (${pendingItems.length} รายการ)`}
            </button>
          )}
        </>
      )}
    </section>
  );
}
