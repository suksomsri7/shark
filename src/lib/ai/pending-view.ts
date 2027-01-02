// pending-view.ts — รูปของข้อเสนอ/แผนที่รอยืนยันสำหรับการ์ดบนเว็บ (แผ่นแชท `actions.ts` และหน้า "รออนุมัติ" `external-approvals.ts` ใช้ตัวเดียวกัน)
//   แยกจาก actions.ts (ไฟล์ "use server" ส่งออกได้เฉพาะ async) — ตรรกะเดิมทุกบรรทัด
import { fenceOf } from "./account-fence"; // ACC T7.6 ◂
import { confirmKindField, DESTRUCTIVE_KINDS, PLAN_FIELDS, planConfirmKindField, SERVER_PINS, trustedPlanPayload } from "./kind-tables";
import type { ConfirmKind } from "./confirm-text";
import { cardText } from "@/lib/core/card-text"; // H2-R2 ◂
import { opKindLabelTh } from "./op-kind-label"; // H2-R1 ◂
import { detailLines, idNamesOf, payloadFields, type DetailLine } from "./payload-detail"; // H2-R1 ◂
import { hrOpKindLabel } from "@/lib/modules/hr/api/tools"; // HRAPI-INT ◂

/** ข้อเสนอที่รอ user ยืนยัน (การ์ดใต้แชท) · risk=DESTRUCTIVE → การ์ดยืนยัน 2 ชั้น */
export type PendingProposal = { id: string; summary: string; risk: "NORMAL" | "DESTRUCTIVE"; /** ประเภทของการยืนยันสองชั้น (ใบชั้นเดียว = ไม่มี) */ confirmKind?: ConfirmKind; fence?: PendingFence; /** HRAPI-INT ▸ งานบุคคลสองชั้นที่ไม่ใช่การลบเสมอ: ชื่องานของ op (การ์ดใช้ถ้อยคำกลางแทน "ลบ/ยกเลิกถาวร") ◂ */ neutralConfirm?: string; /** รอบแก้ MCP (A1) ▸ ป้ายที่มาของข้อเสนอจากห้องคีย์ API ("จากผู้ช่วยภายนอก · <ชื่อคีย์>") — ข้อเสนอในห้องตัวเองไม่มีช่องนี้ ◂ */ origin?: string };

/** ACC T7.6 ▸ ส่วนของรั้วที่การ์ดแสดง (งานที่กลับไม่ได้ · คำเตือนที่ต้องรับทราบ · ชุดข้อเสนอ) — ไม่มี path/ป้ายภายใน ◂ */
export type PendingFence = {
  irreversible: { titleTh: string; whatTh: string; cannotUndoTh: string } | null;
  warnings: { code: string; messageTh: string; lawTh: string | null; needsAck: boolean }[];
  batch: { id: string; title: string; index: number; count: number } | null;
  amountSatang: number;
  /** H2-R2 (S2) ▸ งานลงเงินที่ระบบอ่านยอดไม่ได้ ◂ */
  amountUnknown?: true;
};

export function toPending(p: { id: string; kind: string; summary: string; risk: string; payload: unknown }): PendingProposal {
  const f = fenceOf(p.payload);
  const confirm = confirmKindField(p);
  const neutralConfirm = confirm.confirmKind === "important" ? (hrOpKindLabel(p.kind) ?? opKindLabelTh(p.kind)) : null; // HRAPI-INT ◂
  return {
    id: p.id,
    summary: p.summary,
    risk: toRisk(p.risk),
    ...confirm,
    ...(neutralConfirm ? { neutralConfirm } : {}),
    ...(f
      ? {
          fence: {
            irreversible: f.irreversible ? { titleTh: f.irreversible.titleTh, whatTh: f.irreversible.whatTh, cannotUndoTh: f.irreversible.cannotUndoTh } : null,
            warnings: (f.warnings ?? []).map((w) => ({ code: w.code, messageTh: w.messageTh, lawTh: w.lawTh ?? null, needsAck: w.needsAck === true })),
            batch: f.batch ?? null,
            amountSatang: typeof f.amountSatang === "number" ? f.amountSatang : 0,
            ...(f.amountUnknown ? { amountUnknown: true as const } : {}),
          },
        }
      : {}),
  };
}

// map risk string จาก DB → union แคบ (ค่าอื่น = NORMAL)
export function toRisk(v: unknown): "NORMAL" | "DESTRUCTIVE" {
  return v === "DESTRUCTIVE" ? "DESTRUCTIVE" : "NORMAL";
}

/**
 * แผนหลายขั้นที่รอ user ยืนยัน (การ์ดแผนใต้แชท · หน้า "รออนุมัติ") · hasDestructive → ยืนยัน 2 จังหวะ
 * H2-R1 ข้อ 1 ▸ `summary` = ข้อความที่ AI เขียน (เชื่อไม่ได้) ⇒ การ์ดแสดง `label` (ชื่องานจากเซิร์ฟเวอร์) + `danger` + `details` (ค่าจริงจาก payload) เป็นหลัก ◂
 */
export type PendingPlanStep = { summary: string; kind: string; label: string; danger: boolean; confirmKind?: ConfirmKind; details: DetailLine[] };
export type PendingPlan = { id: string; title: string; hasDestructive: boolean; confirmKind?: ConfirmKind; /** มีขั้นที่ส่งถึงลูกค้าปนกับงานประเภทอื่น */ alsoSends?: true; steps: PendingPlanStep[] };

/** แถวแผน → การ์ดแผนบนเว็บ (แผ่นแชท · หน้า "รออนุมัติ") */
export async function toPendingPlan(tenantId: string, p: { id: string; title: string; hasDestructive: boolean; stepsJson: unknown }): Promise<PendingPlan> {
  return { id: p.id, title: p.title, hasDestructive: p.hasDestructive, ...planConfirmKindField(p.stepsJson), steps: await toPlanSteps(tenantId, p.stepsJson) };
}

/**
 * AIGAP2 ▸ ช่องที่เซิร์ฟเวอร์ตรึงไว้เป็นรหัสภายใน (`enrollmentId` ของค่าเรียนชื่อชนกับของ CRM · `orderId` ไม่มีตารางชื่อ) ⇒ ไม่แสดง ·
 *   เว้น `unitId` ของขั้นที่ไม่มีชื่อสาขา (ร้านสาขาเดียว) — อ่านเป็นชื่อสาขาได้ถูกต้อง ◂
 */
function shownPayload(step: Record<string, unknown>): Record<string, unknown> {
  const p = trustedPlanPayload(step);
  if (!Object.prototype.hasOwnProperty.call(PLAN_FIELDS, String(step.kind ?? ""))) return p;
  return Object.fromEntries(Object.entries(p).filter(([k]) => !SERVER_PINS.includes(k) || (k === "unitId" && !p.unitName)));
}
/** บรรทัดที่เซิร์ฟเวอร์เขียน (StepState.facts) — รูปผิด = ไม่มี */
const factsOf = (v: unknown): DetailLine[] | null =>
  Array.isArray(v) && v.length > 0 ? v.map((x) => { const o = (x ?? {}) as Record<string, unknown>; return { label: cardText(o.label), value: cardText(o.value) }; }) : null;

/** stepsJson (Json) → รายการขั้นสำหรับ UI (โครงผิด = ข้าม) — ส่งให้เฉพาะคนที่กดยืนยันได้/เจ้าของห้อง (มีค่าใน payload) */
export async function toPlanSteps(tenantId: string, v: unknown): Promise<PendingPlanStep[]> {
  if (!Array.isArray(v)) return [];
  const steps = v.map((s) => (s && typeof s === "object" ? (s as Record<string, unknown>) : {}));
  const shown = steps.map(shownPayload);
  const names = await idNamesOf(tenantId, ...shown);
  return steps.map((o, n) => {
    const kind = String(o.kind ?? "");
    const base = { kind, label: opKindLabelTh(kind) ?? "งานที่ระบบไม่รู้จัก", danger: DESTRUCTIVE_KINDS.has(kind), ...confirmKindField({ kind, risk: DESTRUCTIVE_KINDS.has(kind) ? "DESTRUCTIVE" : null, payload: o.payload }) };
    // AIGAP2 ▸ ขั้นที่เซิร์ฟเวอร์เขียนจากแถวจริง: บรรทัดเหล่านั้นคือค่าจริงทั้งหมด (payload เหลือแค่คำค้นที่ AI พิมพ์) และไม่มีข้อความของ AI ◂
    const facts = factsOf(o.facts);
    if (facts) return { ...base, summary: "", details: facts };
    return { ...base, summary: cardText(o.summary), details: detailLines(payloadFields(shown[n]), names) };
  });
}
