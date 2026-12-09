"use client";
// TRIPS T1.5 รอบ b ▸ จอเช็กอินของพนักงานที่มีบัญชี (/app/u/<หน่วย>/trips/departures/<รอบ>/ops) — จอเดียวกับลิงก์ไกด์ + ยกเลิกเช็กอิน (ออนไลน์ · trips.ops.checkin)
//   transport = server action (ops-actions.ts · requireUnit + assertCan + บริการ a1 ตรวจซ้ำ) · เรียกไม่ได้ (ไม่มีสัญญาณ) ⇒ net ⇒ เก็บคิวในเครื่อง
import { useMemo } from "react";
import { loadOpsRosterAction, submitOpsCheckinsAction, submitOpsReportAction, undoOpsCheckinAction } from "@/lib/modules/trips/ops-actions";
import OpsScreen, { type OpsRoster, type OpsTransport, type TFail } from "./OpsScreen";

const STAFF_BATCH = 200;
type R = { ok: boolean; code?: string; message?: string; details?: Record<string, unknown> };
const failOf = (r: R): TFail => ({ ok: false, code: String(r.code ?? "BUSY"), reason: typeof r.details?.reason === "string" ? r.details.reason : null, details: r.details });
const net = (): TFail => ({ ok: false, code: "NET", net: true });

export default function OpsStaff({ unitSlug, departureId, initial }: { unitSlug: string; departureId: string; initial: OpsRoster }) {
  const transport = useMemo<OpsTransport>(
    () => ({
      actor: "staff",
      scope: `u-${unitSlug}`,
      departureId,
      maxBatch: STAFF_BATCH,
      async roster() {
        try {
          const r = await loadOpsRosterAction(unitSlug, { departureId });
          return r.ok ? { ok: true as const, vm: r.vm as unknown as OpsRoster } : failOf(r);
        } catch {
          return net();
        }
      },
      async submit(events) {
        try {
          const r = await submitOpsCheckinsAction(unitSlug, { departureId, events });
          return r.ok ? { ok: true as const, results: r.value.results, departureClosed: r.value.departureClosed } : failOf(r);
        } catch {
          return net();
        }
      },
      async undo(i) {
        try {
          const r = await undoOpsCheckinAction(unitSlug, i);
          return r.ok ? { ok: true as const, checkedInPax: r.value.checkedInPax, checkinEpoch: r.value.checkinEpoch } : failOf(r);
        } catch {
          return net();
        }
      },
      async report(i) {
        try {
          const r = await submitOpsReportAction(unitSlug, { departureId, ...i });
          return r.ok ? { ok: true as const } : failOf(r);
        } catch {
          return net();
        }
      },
    }),
    [unitSlug, departureId],
  );
  return <OpsScreen transport={transport} initial={initial} />;
}
