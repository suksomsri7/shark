// คำขออนุมัติของดีล (`deals.get.approvals` · C2b) → ข้อความ/ปุ่มบนจอ — ล้วน ไม่แตะ React
//   🔴 วนทุกแถว (หลายคนขอได้) · "รออนุมัติ" ดูที่ `status` ไม่ใช่ `hasPendingLines` (ผู้ยื่นถอนแล้ว ดีลยังพักรายการอยู่)
//   🔴 อนุมัติโอนแล้ว**ดีลยังไม่ย้าย** ต้องมีคนโอนด้วยมือ — ห้ามเขียนว่าดีลจะย้ายเอง และห้ามแสดงข้อความของเซิร์ฟเวอร์ตอนขอโอน
//   ชื่อ: "ผู้ใช้" = แสดงตามนั้น ไม่เดา · null = คนนั้นออกจากร้านแล้ว · toId null ของการโอน = ขอเอาผู้ดูแลออก
import type { Deal } from "./dealStore";
import type { CrmKey, CrmT } from "./strings";
import { allowed } from "./viewerCan";

export type Approval = { id: string; kind: "DISCOUNT" | "REASSIGN"; status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"; byId: string | null; by: string | null; toId: string | null; to: string | null };
export type ApiApproval = { requestId: string; kind: string; status: string; byUserId: string | null; byName: string | null; toOwnerUserId: string | null; ownerName: string | null };
const KINDS = ["DISCOUNT", "REASSIGN"], STATES = ["PENDING", "APPROVED", "REJECTED", "CANCELLED"];
/** ไม่มา = {} (เซิร์ฟเวอร์รุ่นก่อน) · ชนิด/สถานะที่ไม่รู้จัก = ข้าม ไม่เดา */
export const approvalsOf = (list: readonly ApiApproval[] | undefined): { approvals?: Approval[] } =>
  Array.isArray(list) ? { approvals: list.filter((x) => KINDS.includes(x.kind) && STATES.includes(x.status)).map((x) => ({ id: x.requestId, kind: x.kind as Approval["kind"], status: x.status as Approval["status"], byId: x.byUserId, by: x.byName, toId: x.toOwnerUserId, to: x.ownerName })) } : {};

/** แก้รายการไม่ได้เพราะส่วนลดรอผลอยู่ไหม · `parked` = ดีลพักรายการไว้ (hasPendingLines) — ถอนแล้ว/ไม่ผ่าน = ตั้งใหม่ได้ */
export function linesWait(parked: boolean, list: readonly Approval[] | undefined): boolean {
  const own = list?.find((x) => x.kind === "DISCOUNT");
  return parked && (!own || own.status === "PENDING" || own.status === "APPROVED");
}

export type ApprovalRow = {
  id: string;
  kind: Approval["kind"];
  text: string;
  /** บรรทัดรอง: ต้องทำอะไรต่อ */
  sub: string | null;
  /** ต้องมีคนทำต่อ */
  todo: boolean;
  /** ปุ่มไปแผ่นเปลี่ยนผู้ดูแล */
  go: string | null;
};
export function approvalRows(d: Pick<Deal, "approvals" | "can">, t: CrmT): ApprovalRow[] {
  return (d.approvals ?? []).flatMap((x): ApprovalRow[] => {
    const by = x.by ?? t("leftShop"), to = x.to ?? t("leftShop");
    const row = (text: string, o: Partial<ApprovalRow> = {}): ApprovalRow[] => [{ id: x.id, kind: x.kind, text, sub: null, todo: false, go: null, ...o }];
    if (x.kind === "DISCOUNT") return row(t(`ap_off_${x.status}`, { by }));
    if (x.status === "CANCELLED") return []; // ถอนคำขอโอนแล้ว = ไม่มีเรื่องค้าง
    if (x.status === "APPROVED") {
      if (x.toId === null) return row(t("ap_clear_APPROVED"), { sub: t("askClear"), todo: true });
      // ผู้รับออกจากร้านแล้ว = ไม่มีใครให้โอนไปถึง
      const can = x.to !== null && allowed(d.can?.reassign);
      return row(t("ap_move_APPROVED", { to }), { sub: can ? null : t("askHandover"), todo: true, go: can ? t("handTo", { to }) : null });
    }
    return row(t(x.toId === null ? (`ap_clear_${x.status}` as CrmKey) : (`ap_move_${x.status}` as CrmKey), { by, to }));
  });
}

/** บรรทัดรองของชื่อในแผ่นเปลี่ยนผู้ดูแล · waiting = คำขอของเราเองถึงคนนี้ยังรอ (กดซ้ำได้ใบเดิม) ⇒ กดไม่ได้ · approved = อนุมัติแล้ว โอนได้เลย */
export function handoverNote(list: readonly Approval[] | undefined, toId: string, me: string | null): "waiting" | "approved" | null {
  const mine = (list ?? []).filter((x) => x.kind === "REASSIGN" && x.toId === toId);
  if (mine.some((x) => x.status === "APPROVED")) return "approved";
  return me !== null && mine.some((x) => x.status === "PENDING" && x.byId === me) ? "waiting" : null;
}
/** ยื่นขอโอนแล้วบอกว่าอะไร · `replayed` = คำตอบเดิมของครั้งก่อน ครั้งนี้ไม่มีคำขอใบใหม่ — มี `approvals` = ให้ดูผลที่หน้าดีล แทนการเดาว่าใบเดิมรออยู่ไหม */
export const askedText = (x: { replayed: boolean; approvals: readonly Approval[] | undefined; toId: string; me: string | null }): CrmKey => (x.replayed || handoverNote(x.approvals, x.toId, x.me) === "waiting" ? (x.approvals ? "sentHandoverSeen" : "sentApprovalOld") : "sentHandover");
