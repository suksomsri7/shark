// pending-view.ts — รูปของข้อเสนอ/แผนที่รอยืนยันสำหรับการ์ดบนเว็บ (แผ่นแชท `actions.ts` และหน้า "รออนุมัติ" `external-approvals.ts` ใช้ตัวเดียวกัน)
//   แยกจาก actions.ts (ไฟล์ "use server" ส่งออกได้เฉพาะ async) — ตรรกะเดิมทุกบรรทัด
import { fenceOf } from "./account-fence"; // ACC T7.6 ◂
import { hrOpKindLabel } from "@/lib/modules/hr/api/tools"; // HRAPI-INT ◂

/** ข้อเสนอที่รอ user ยืนยัน (การ์ดใต้แชท) · risk=DESTRUCTIVE → การ์ดยืนยัน 2 ชั้น */
export type PendingProposal = { id: string; summary: string; risk: "NORMAL" | "DESTRUCTIVE"; fence?: PendingFence; /** HRAPI-INT ▸ งานบุคคลสองชั้นที่ไม่ใช่การลบเสมอ: ชื่องานของ op (การ์ดใช้ถ้อยคำกลางแทน "ลบ/ยกเลิกถาวร") ◂ */ neutralConfirm?: string; /** รอบแก้ MCP (A1) ▸ ป้ายที่มาของข้อเสนอจากห้องคีย์ API ("จากผู้ช่วยภายนอก · <ชื่อคีย์>") — ข้อเสนอในห้องตัวเองไม่มีช่องนี้ ◂ */ origin?: string };

/** ACC T7.6 ▸ ส่วนของรั้วที่การ์ดแสดง (งานที่กลับไม่ได้ · คำเตือนที่ต้องรับทราบ · ชุดข้อเสนอ) — ไม่มี path/ป้ายภายใน ◂ */
export type PendingFence = {
  irreversible: { titleTh: string; whatTh: string; cannotUndoTh: string } | null;
  warnings: { code: string; messageTh: string; lawTh: string | null; needsAck: boolean }[];
  batch: { id: string; title: string; index: number; count: number } | null;
  amountSatang: number;
};

export function toPending(p: { id: string; kind: string; summary: string; risk: string; payload: unknown }): PendingProposal {
  const f = fenceOf(p.payload);
  const neutralConfirm = p.kind.startsWith("hr.") && p.risk === "DESTRUCTIVE" ? hrOpKindLabel(p.kind) : null; // HRAPI-INT ◂
  return {
    id: p.id,
    summary: p.summary,
    risk: toRisk(p.risk),
    ...(neutralConfirm ? { neutralConfirm } : {}),
    ...(f
      ? {
          fence: {
            irreversible: f.irreversible ? { titleTh: f.irreversible.titleTh, whatTh: f.irreversible.whatTh, cannotUndoTh: f.irreversible.cannotUndoTh } : null,
            warnings: (f.warnings ?? []).map((w) => ({ code: w.code, messageTh: w.messageTh, lawTh: w.lawTh ?? null, needsAck: w.needsAck === true })),
            batch: f.batch ?? null,
            amountSatang: typeof f.amountSatang === "number" ? f.amountSatang : 0,
          },
        }
      : {}),
  };
}

// map risk string จาก DB → union แคบ (ค่าอื่น = NORMAL)
export function toRisk(v: unknown): "NORMAL" | "DESTRUCTIVE" {
  return v === "DESTRUCTIVE" ? "DESTRUCTIVE" : "NORMAL";
}

/** แผนหลายขั้นที่รอ user ยืนยัน (การ์ดแผนใต้แชท) · hasDestructive → ยืนยัน 2 จังหวะ */
export type PendingPlanStep = { summary: string; kind: string };
export type PendingPlan = { id: string; title: string; hasDestructive: boolean; steps: PendingPlanStep[] };

// map stepsJson (Json) → รายการขั้นแบบแคบสำหรับ UI (best-effort · โครงผิด = ข้าม)
export function toPlanSteps(v: unknown): PendingPlanStep[] {
  if (!Array.isArray(v)) return [];
  return v.map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return { summary: String(o.summary ?? ""), kind: String(o.kind ?? "") };
  });
}
