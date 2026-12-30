// เมนู ⋯ ของดีล: แถวไหนมี · แถวไหนปิดพร้อมเหตุผล — ล้วน ไม่แตะ React
//   มีเฉพาะรายการที่มีคำสั่งเปิดทางแอป · สิทธิ์ที่เซิร์ฟเวอร์ไม่บอกล่วงหน้า = แสดงแล้วรับ 403 ในแผ่น · ที่ผูกกับตำแหน่งตายตัว (ผู้จัดการขึ้นไป) = ซ่อนจากพนักงาน
import { docState, docWhy } from "./dealMoney";
import type { Deal } from "./dealStore";
import type { StageKind } from "./model";
import type { CrmKey } from "./strings";

/** deals.reopen · deals.pipeline.set รับเฉพาะตำแหน่งนี้ (deals.ts isManager) */
export const isBoss = (role: string | null | undefined): boolean => role === "OWNER" || role === "MANAGER";
export const kindOf = (d: Pick<Deal, "stageId" | "stages">): StageKind => d.stages.find((x) => x.id === d.stageId)?.kind ?? "OPEN";

export type DealAction = "reopen" | "quote" | "invoice" | "edit" | "owner" | "forecast" | "pipeline" | "delete";
export type DealMenuRow = { key: DealAction; label: CrmKey; /** ปิดอยู่เพราะอะไร */ off: CrmKey | null };
export function dealMenu(d: Deal, boss: boolean): DealMenuRow[] {
  const kind = kindOf(d);
  const doc = (k: "quote" | "invoice", label: CrmKey): DealMenuRow[] => {
    const s = docState(k, d);
    return s === "has" ? [] : [{ key: k, label, off: docWhy(s) }];
  };
  return [
    ...(kind !== "OPEN" && boss ? [{ key: "reopen" as const, label: "reopenDeal" as const, off: null }] : []),
    ...doc("quote", "issueQuote"),
    ...doc("invoice", "issueInvoice"),
    { key: "edit", label: "editDeal", off: null },
    { key: "owner", label: "changeOwner", off: null },
    { key: "forecast", label: "confidence", off: null },
    ...(kind === "OPEN" && boss ? [{ key: "pipeline" as const, label: "movePipeline" as const, off: null }] : []),
    // ชนะแล้ว/มีเอกสารบัญชี = เซิร์ฟเวอร์ไม่ให้ลบ (409)
    ...(kind === "WON" || d.hasDocs ? [] : [{ key: "delete" as const, label: "deleteDeal" as const, off: null }]),
  ];
}

/** สายงานปลายทางที่เลือกได้ + ขั้นแรกที่ดีลจะไปอยู่ */
export type PipelineChoice = { id: string; name: string; stage: string };
export const pipelineChoices = (list: readonly { id: string; name: string; archivedAt: string | null; stages: readonly { name: string; kind: StageKind; sortOrder: number }[] }[], now: string | null): PipelineChoice[] =>
  list.flatMap((p) => {
    const first = p.archivedAt || p.id === now ? null : [...p.stages].sort((a, b) => a.sortOrder - b.sortOrder).find((s) => s.kind === "OPEN");
    return first ? [{ id: p.id, name: p.name, stage: first.name }] : [];
  });

/** เปิดดีลอีกครั้ง: ผลที่จะเกิด (จังหวะยืนยัน) */
export const reopenEffects = (d: Pick<Deal, "stageId" | "stages" | "hasDocs">): CrmKey[] => [kindOf(d) === "WON" ? "reopenWon" : "reopenLost", ...(d.hasDocs ? (["reopenDocs"] as const) : []), "reopenLog"];
export const REASON_MIN = 5;
export const reopenReady = (x: { stageId: string | null; reason: string; known: boolean }): boolean => !!x.stageId && x.reason.trim().length >= REASON_MIN && x.known;
/** ลบดีล: ผลที่จะเกิด · คำขออนุมัติส่วนลดที่ค้างถูกยกเลิกตาม (deals.ts deleteDeal → cancelRequest) */
export const deleteEffects = (d: Pick<Deal, "waitingApproval">): CrmKey[] => ["deleteSub", ...(d.waitingApproval ? (["deletePending"] as const) : [])];
