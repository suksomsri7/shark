"use client";

import { useActionState, useEffect, useId, useState } from "react"; // HR VIS-5e · A ◂ + useId
import { useTranslations } from "next-intl"; // HR VIS-5e · A ◂ L9 ข้อความสองภาษา (hr.legacy.bulk)
import { bulkDecideLeaveAction, type BulkLeaveState } from "./actions";

// เลือกใบลาหลายใบ (checkbox) แล้วอนุมัติ/ปฏิเสธพร้อมกัน — สรุปผลแสดง inline
// ฝังในหน้า HR ส่วน "ใบลารออนุมัติ" (เลือก 1 ใบ = ทำรายเดียวได้)
type Item = { id: string; label: string; meta: string; extra?: React.ReactNode }; // VIS-1 E ▸ extra = บรรทัดผลกระทบต่อกะ (server render) ◂

export default function BulkLeaveApprovals({ systemId, items }: { systemId: string; items: Item[] }) {
  const [state, formAction, pending] = useActionState<BulkLeaveState, FormData>(
    async (prev, formData) => bulkDecideLeaveAction(systemId, prev, formData),
    { status: "idle" },
  );
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<null | "APPROVED" | "REJECTED">(null);
  const t = useTranslations("hr.legacy.bulk"); // HR VIS-5e · A ◂
  const whyId = useId(); // HR VIS-5e · A ◂ B1/B10 เหตุผลของปุ่มที่ปิด (ยังไม่ได้เลือก)

  useEffect(() => {
    if (state.status === "done") {
      setConfirm(null);
      setSelected(new Set());
    }
  }, [state]);

  const allChecked = items.length > 0 && selected.size === items.length;
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const toggleAll = () => setSelected(allChecked ? new Set() : new Set(items.map((i) => i.id)));
  const labelOf = (id: string) => items.find((i) => i.id === id)?.label ?? id;

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={allChecked} onChange={toggleAll} className="h-5 w-5" />
        {t("selectAll", { n: selected.size, total: items.length }) /* HR VIS-5e · A ◂ */}
      </label>

      <div className="flex flex-col gap-2">
        {items.map((i) => (
          <label
            key={i.id}
            className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              name="leaveIds"
              value={i.id}
              checked={selected.has(i.id)}
              onChange={() => toggle(i.id)}
              className="h-5 w-5 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <span className="block truncate font-medium">{i.label}</span>
              {i.meta && (
                <span className="block whitespace-normal break-words text-xs text-[color:var(--color-muted)]">{i.meta}</span>
              )}
              {i.extra}
            </div>
          </label>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={selected.size === 0 || pending}
          aria-describedby={selected.size === 0 ? whyId : undefined} /* HR VIS-5e · A ◂ */
          onClick={() => setConfirm("APPROVED")}
          className="btn btn-primary min-h-[44px] text-sm disabled:opacity-50"
        >
          {t("approve", { n: selected.size }) /* HR VIS-5e · A ◂ */}
        </button>
        <button
          type="button"
          disabled={selected.size === 0 || pending}
          aria-describedby={selected.size === 0 ? whyId : undefined} /* HR VIS-5e · A ◂ */
          onClick={() => setConfirm("REJECTED")}
          className="btn min-h-[44px] text-sm text-white disabled:opacity-50"
          style={{ background: "var(--color-danger)" }}
        >
          {t("reject", { n: selected.size }) /* HR VIS-5e · A ◂ */}
        </button>
        {selected.size === 0 && <span id={whyId} className="self-center text-xs text-[color:var(--color-muted)]">{t("none")}</span> /* HR VIS-5e · A ◂ */}
      </div>

      {confirm && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
          onClick={() => setConfirm(null)}
        >
          <div
            className="w-full max-w-sm rounded-t-2xl bg-[color:var(--color-surface)] p-5 shadow-lg sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold">
              {confirm === "APPROVED" ? t("confirmApprove") : t("confirmReject") /* HR VIS-5e · A ◂ */}
            </h2>
            <p className="mt-1 text-sm text-[color:var(--color-muted)]">{t("picked", { n: selected.size }) /* HR VIS-5e · A ◂ */}</p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className="btn btn-ghost min-h-[44px] text-sm"
                onClick={() => setConfirm(null)}
              >
                {t("cancel") /* HR VIS-5e · A ◂ */}
              </button>
              <button
                type="submit"
                name="status"
                value={confirm}
                disabled={pending}
                className="btn btn-primary min-h-[44px] text-sm disabled:opacity-50"
                style={confirm === "REJECTED" ? { background: "var(--color-danger)" } : undefined}
              >
                {pending ? t("working") : t("confirm") /* HR VIS-5e · A ◂ */}
              </button>
            </div>
          </div>
        </div>
      )}

      {state.status === "error" && (
        <p className="text-sm text-[color:var(--color-danger)]">{state.message}</p>
      )}
      {state.status === "done" && (
        <div className="rounded-lg border px-3 py-2 text-sm">
          <div className="font-medium">
            {t("done", { n: state.done }) /* HR VIS-5e · A ◂ */}
            {state.failed.length > 0 ? t("failed", { n: state.failed.length }) : "" /* HR VIS-5e · A ◂ */}
          </div>
          {state.failed.map((f) => (
            <div key={f.id} className="text-xs text-[color:var(--color-danger)]">
              • {labelOf(f.id)}: {f.reason}
            </div>
          ))}
        </div>
      )}
    </form>
  );
}
