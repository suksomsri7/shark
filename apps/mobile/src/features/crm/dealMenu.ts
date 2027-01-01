// เมนู ⋯ ของดีล: แถวไหนมี · แถวไหนปิดพร้อมเหตุผล — ล้วน ไม่แตะ React
//   มีเฉพาะรายการที่มีคำสั่งเปิดทางแอป · ธงสิทธิ์ `d.can` เป็น false = ไม่มีแถว · ธงไม่มา = แสดงแล้วรับ 403 ในแผ่น · เปิดอีกครั้ง/ย้ายสายงาน ไม่มีธง = ดูตำแหน่ง (`boss`)
import { docState, docWhy } from "./dealMoney";
import type { Deal } from "./dealStore";
import type { StageKind } from "./model";
import type { CrmKey } from "./strings";
import { allowed, whyOff } from "./viewerCan";

/** deals.reopen · deals.pipeline.set รับเฉพาะตำแหน่งนี้ (deals.ts isManager) */
export const isBoss = (role: string | null | undefined): boolean => role === "OWNER" || role === "MANAGER";
export const kindOf = (d: Pick<Deal, "stageId" | "stages">): StageKind => d.stages.find((x) => x.id === d.stageId)?.kind ?? "OPEN";

/** ปุ่ม "เปิดดีลอีกครั้ง" */
export const mayReopen = (d: Pick<Deal, "stageId" | "stages" | "can">, boss: boolean): boolean => kindOf(d) !== "OPEN" && (d.can?.reopen ?? boss);
/** เหตุผลใต้แถบขั้นที่ย้ายไม่ได้ (ดีลที่ปิดแล้วมีข้อความของมันเอง) */
export const moveWhy = (d: Pick<Deal, "stageId" | "stages" | "can">): CrmKey | null => (kindOf(d) === "OPEN" ? whyOff(d.can?.move, "cannotMove") : null);

export type DealAction = "reopen" | "quote" | "invoice" | "edit" | "owner" | "forecast" | "pipeline" | "delete";
export type DealMenuRow = { key: DealAction; label: CrmKey; /** ปิดอยู่เพราะอะไร */ off: CrmKey | null };
export function dealMenu(d: Deal, boss: boolean): DealMenuRow[] {
  const kind = kindOf(d);
  const can = d.can ?? {};
  const doc = (k: "quote" | "invoice", label: CrmKey): DealMenuRow[] => {
    const s = docState(k, d);
    return s === "has" || !allowed(can[k]) ? [] : [{ key: k, label, off: docWhy(s) }];
  };
  return [
    ...(mayReopen(d, boss) ? [{ key: "reopen" as const, label: "reopenDeal" as const, off: null }] : []),
    ...doc("quote", "issueQuote"),
    ...doc("invoice", "issueInvoice"),
    ...(allowed(can.edit) ? [{ key: "edit" as const, label: "editDeal" as const, off: null }] : []),
    ...(allowed(can.reassign) ? [{ key: "owner" as const, label: "changeOwner" as const, off: null }] : []),
    ...(allowed(can.forecast) ? [{ key: "forecast" as const, label: "confidence" as const, off: null }] : []),
    ...(kind === "OPEN" && (can.changePipeline ?? boss) ? [{ key: "pipeline" as const, label: "movePipeline" as const, off: null }] : []),
    // ชนะแล้ว/มีเอกสารบัญชี = เซิร์ฟเวอร์ไม่ให้ลบ (409)
    ...(kind === "WON" || d.hasDocs || !allowed(can.delete) ? [] : [{ key: "delete" as const, label: "deleteDeal" as const, off: null }]),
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
