// คำขออนุมัติของดีล (`deals.get.approvals` · C2b) → ข้อความ/ปุ่มบนจอ — ล้วน ไม่แตะ React
//   🔴 วนทุกแถว (หลายคนขอได้) · "รออนุมัติ" ดูที่ `status` ไม่ใช่ `hasPendingLines` (ผู้ยื่นถอนแล้ว ดีลยังพักรายการอยู่)
//   🔴 อนุมัติโอนแล้ว**ดีลยังไม่ย้าย** ต้องมีคนโอนด้วยมือ — ห้ามเขียนว่าดีลจะย้ายเอง และห้ามแสดงข้อความของเซิร์ฟเวอร์ตอนขอโอน
//   🔴 ปุ่ม "โอนให้" ขึ้นเฉพาะคนที่โอนแล้วน่าจะสำเร็จ: คำขอเกิดได้ทางเดียวคือผู้ขอ**มีสิทธิ์โอนแต่โอนข้ามทีมครบเพดานของวันแล้ว** (deals.ts reassignDeal · ผู้จัดการก็มีเพดานได้
//     เจ้าของร้านไม่มี — key-caps.ts) และการอนุมัติไม่ปลดเพดาน ⇒ `can.reassign` ของผู้ขอเป็น true เสมอทั้งที่กดแล้วได้คำขอใบใหม่ ใช้ธงอย่างเดียวไม่ได้
//   ชื่อ: "ผู้ใช้" (ไม่มีชื่อในระบบ) = ไม่เดา · null = คนนั้นออกจากร้านแล้ว · toId null ของการโอน = ขอเอาผู้ดูแลออก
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

/** คนที่เปิดดู · `owner` = เจ้าของร้าน (ไม่มีเพดานโอน) · `boss` = เจ้าของร้าน/ผู้จัดการ (เลือกคำว่าให้ไปบอกใคร) */
export type Viewer = { me: string | null; owner: boolean; boss: boolean };
export const viewerOf = (me: string | null | undefined, role: string | null | undefined): Viewer => ({ me: me || null, owner: role === "OWNER", boss: role === "OWNER" || role === "MANAGER" });
const NOBODY: Viewer = { me: null, owner: false, boss: false };
const isMine = (x: Approval, v: Viewer, toId: string | null, status: Approval["status"]) => v.me !== null && x.kind === "REASSIGN" && x.byId === v.me && x.toId === toId && x.status === status;
/** คำขอของเราเองถึงคนนี้: รออยู่ (ชนะ) · อนุมัติแล้วแต่เราโอนเองไม่ได้ (ครบเพดาน) · null = ไม่มี */
const ownAsk = (list: readonly Approval[], v: Viewer, toId: string | null): "waiting" | "tellBoss" | null =>
  list.some((x) => isMine(x, v, toId, "PENDING")) ? "waiting" : !v.owner && list.some((x) => isMine(x, v, toId, "APPROVED")) ? "tellBoss" : null;

/** ชื่อที่เซิร์ฟเวอร์ใส่แทนคนที่ไม่มีชื่อ (deals.ts shownName) */
const NAMELESS = "ผู้ใช้";
const known = (name: string) => name !== NAMELESS;

/** ใต้หัวรายการสินค้า: เหตุที่แก้ไม่ได้ + คำขอส่วนลด · มีคำขอให้เล่าแล้ว = ไม่พูด "มีรายการที่รออนุมัติ" ซ้ำอีกบรรทัด */
export function linesNotes(off: CrmKey | null, ask: string | null): { why: CrmKey | null; ask: string | null } {
  return { why: off === "waitApproval" && ask ? null : off, ask };
}

export type ApprovalRow = {
  id: string;
  kind: Approval["kind"];
  text: string;
  /** บรรทัดรอง: ต้องทำอะไรต่อ */
  sub: string | null;
  /** ต้องมีคนทำต่อ */
  todo: boolean;
  /** ปุ่ม + แผ่นที่ปุ่มเปิด */
  go: string | null;
  sheet: "owner" | null;
};
export function approvalRows(d: Pick<Deal, "approvals" | "can">, t: CrmT, v: Viewer = NOBODY): ApprovalRow[] {
  const list = d.approvals ?? [];
  return list.flatMap((x): ApprovalRow[] => {
    const by = x.by ?? t("leftShop"), to = x.to ?? t("leftShop");
    const row = (text: string, o: Partial<ApprovalRow> = {}): ApprovalRow[] => [{ id: x.id, kind: x.kind, text, sub: null, todo: false, go: null, sheet: null, ...o }];
    if (x.kind === "DISCOUNT") return row(t(`ap_off_${x.status}`, { by }));
    if (x.status === "CANCELLED") return []; // ถอนคำขอโอนแล้ว = ไม่มีเรื่องค้าง
    if (x.status === "APPROVED") {
      const own = ownAsk(list, v, x.toId);
      if (own === "waiting" && x.byId === v.me) return []; // ขอซ้ำไว้แล้วและยังรอ = เหลือบรรทัด "รออนุมัติ" บรรทัดเดียว
      if (x.toId === null) return row(t("ap_clear_APPROVED"), { sub: t("askClear"), todo: true });
      // ผู้รับออกจากร้านแล้ว = ไม่มีใครให้โอนไปถึง
      if (x.to !== null && own === "tellBoss") return row(t(v.boss ? "ap_own_boss" : "ap_own", { to }), { sub: t("stillOwner"), todo: true });
      const can = x.to !== null && allowed(d.can?.reassign) && own === null;
      return row(t("ap_move_APPROVED", { to }), { sub: can ? null : t(own === "waiting" ? "hoWaiting" : "askHandover"), todo: true, go: can ? t("handTo", { to }) : null, sheet: can ? "owner" : null });
    }
    // ไม่มีชื่อทั้งสองฝั่ง: "คำขอโอนให้ ผู้ใช้ ของ ผู้ใช้ ไม่ผ่าน" อ่านไม่รู้เรื่อง
    if (x.status === "REJECTED" && x.toId !== null && !(known(by) && known(to))) return row(known(to) ? t("ap_no_to", { to }) : known(by) ? t("ap_no_by", { by }) : t("ap_no"));
    return row(t(x.toId === null ? (`ap_clear_${x.status}` as CrmKey) : (`ap_move_${x.status}` as CrmKey), { by, to }));
  });
}

/** บรรทัดรองของชื่อในแผ่นเปลี่ยนผู้ดูแล · waiting = คำขอของเราเองถึงคนนี้ยังรอ · tellBoss = คำขอของเราเองอนุมัติแล้ว แต่เราโอนเองไม่ได้ ⇒ สองอย่างนี้กดไม่ได้ (กด = คำขออีกใบ) · approved = คนอื่นขอไว้และอนุมัติแล้ว โอนได้เลย */
export type HandoverNote = "waiting" | "tellBoss" | "approved";
export function handoverNote(list: readonly Approval[] | undefined, toId: string, v: Viewer): HandoverNote | null {
  const all = list ?? [];
  return ownAsk(all, v, toId) ?? (all.some((x) => x.kind === "REASSIGN" && x.toId === toId && x.status === "APPROVED") ? "approved" : null);
}
export type OwnerRow<P> = P & { note: CrmKey | null; off: boolean; /** อนุมัติให้โอนถึงคนนี้แล้ว */ approved: boolean };
/** แถวของแผ่นเปลี่ยนผู้ดูแล: ผู้รับที่อนุมัติแล้วขึ้นก่อน (ปุ่ม "โอนให้ …" พามาที่นี่) · `ready` = รู้ค่าจริงแล้วและไม่ได้กำลังส่ง */
export function ownerRows<P extends { id: string }>(people: readonly P[], list: readonly Approval[] | undefined, v: Viewer, ready: boolean): OwnerRow<P>[] {
  const rows = people.map((p): OwnerRow<P> => {
    const n = handoverNote(list, p.id, v);
    return { ...p, note: n === null ? null : n === "waiting" ? "hoWaiting" : n === "approved" ? "hoApproved" : v.boss ? "hoTellOther" : "hoTellBoss", off: !ready || n === "waiting" || n === "tellBoss", approved: n === "approved" };
  });
  return [...rows.filter((x) => x.approved), ...rows.filter((x) => !x.approved)];
}
/** ยื่นขอโอนแล้วบอกว่าอะไร · `replayed` = คำตอบเดิมของครั้งก่อน ครั้งนี้ไม่มีคำขอใบใหม่ — มี `approvals` = ให้ดูผลที่หน้าดีล แทนการเดาว่าใบเดิมรออยู่ไหม
 *  มีใบที่อนุมัติแล้วแต่เซิร์ฟเวอร์ยังให้ขออีก = คนกดก็ครบเพดานเหมือนกัน ⇒ บอกตรง ๆ ว่าโอนเองไม่ได้ ไม่ชวนกดซ้ำ */
export function askedText(x: { replayed: boolean; approvals: readonly Approval[] | undefined; toId: string; viewer: Viewer }): CrmKey {
  const note = handoverNote(x.approvals, x.toId, x.viewer);
  if (note === "approved" || note === "tellBoss") return x.viewer.boss ? "handNotYouBoss" : "handNotYou";
  return x.replayed || note === "waiting" ? (x.approvals ? "sentHandoverSeen" : "sentApprovalOld") : "sentHandover";
}
