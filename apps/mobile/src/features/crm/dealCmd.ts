// คำขอของคำสั่งในดีลที่กดผิดแล้วแก้ยาก (ออกเอกสาร · ลบ · เปิดอีกครั้ง · โอน): เส้นทาง + เนื้อ + พร้อมส่งไหม — ล้วน ไม่แตะ React · จอ (useDeal) และข้อสอบใช้ตัวเดียวกัน
import { crmApi, type Scope } from "./api";
import type { Approval } from "./approvals";
import { REASON_MIN } from "./dealMenu";
import { DOC_BODY, type DocKind } from "./dealMoney";

type Go<R> = (s: Scope, key: string) => Promise<R>;
export const dealGo = {
  /** op deals.quote · deals.invoice */
  issue: (dealId: string, doc: DocKind): Go<{ created?: boolean }> => (s, k) => crmApi.issueDoc(s, dealId, doc, DOC_BODY[doc], k),
  /** op deals.delete */
  remove: (dealId: string, reason: string): Go<unknown> => (s, k) => crmApi.deleteDeal(s, dealId, reason, k),
  /** op deals.reopen */
  reopen: (dealId: string, body: { stageId: string; reason: string }): Go<unknown> => (s, k) => crmApi.reopenDeal(s, dealId, body, k),
  /** op deals.reassign */
  assign: (dealId: string, userId: string): Go<unknown> => (s, k) => crmApi.assignDeal(s, dealId, userId, k),
};

/** ปุ่มลบกดได้: มีเหตุผล + รู้ค่าจริงของดีลแล้ว */
export const deleteReady = (x: { reason: string; known: boolean }): boolean => x.reason.trim().length >= REASON_MIN && x.known;
/** แตะชื่อผู้ดูแล: คนเดิม = ปิดแผ่น ไม่ส่ง · ครั้งก่อนไม่รู้ผล = คนที่เห็นอาจไม่จริง ⇒ ส่ง · `approved` = อนุมัติให้โอนถึงคนนี้แล้วแต่ยังไม่ครบ (ผู้ดูแลถูกคนแต่ดีลยังอยู่คนละทีม) ⇒ ส่ง */
export const ownerTap = (x: { now: string | null; to: string; unsure: boolean; approved?: boolean }): "close" | "send" => (x.now === x.to && !x.unsure && !x.approved ? "close" : "send");
/** ชื่อที่แตะครั้งล่าสุด + สภาพก่อนกด · `approved` = มีแถวอนุมัติให้โอนถึงคนนี้อยู่ */
export type OwnerTry = { to: string; was: string | null; approved: boolean };
type OwnerSeen = { tried: OwnerTry | null; unsure: boolean; busy: boolean; now: string | null; open: boolean; approvals: readonly Approval[] | undefined };
/** ครั้งก่อนไม่บอกผล แล้วค่าจริงบอกว่าโอนแล้วหรือยัง · ผู้ดูแลเดิมเป็นคนอื่น = ดูว่าเปลี่ยนเป็นผู้รับแล้ว
 *  ผู้ดูแลเดิมคือผู้รับอยู่แล้ว (ดีลอยู่คนละทีม) = ชื่อเดิมไม่ใช่หลักฐาน ⇒ ดูว่าแถวที่อนุมัติไว้หายไปแล้ว · ดีลปิด แถวก็หายได้ (deals.ts dealApprovals) จึงไม่นับ · ไม่มีแถวตั้งแต่ก่อนกด/คำตอบไม่มีคำขอ = ไม่รู้
 *  แถวหายเพราะผู้รับถูกเอาออกจากร้านก็ได้ ⇒ `people` = รายชื่อที่ถามใหม่**หลัง**เห็นแถวหาย (ownerAsk) · ไม่มีชื่อผู้รับ/ยังไม่ได้ถาม/ถามไม่ได้ (null) = ไม่รู้ */
export function ownerDone(x: OwnerSeen & { people: readonly string[] | null }): boolean {
  if (!x.tried || !x.unsure || x.busy || x.now !== x.tried.to) return false;
  if (x.tried.was !== x.tried.to) return true;
  const { to, approved } = x.tried;
  return approved && x.open && x.approvals !== undefined && !x.approvals.some((k) => k.kind === "REASSIGN" && k.status === "APPROVED" && k.toId === to) && !!x.people?.includes(to);
}
/** เหลือข้อเดียวที่ยังไม่รู้: ผู้รับยังอยู่ในร้านไหม ⇒ ต้องถามรายชื่อใหม่ */
export const ownerAsk = (x: OwnerSeen): boolean => !!x.tried && x.tried.was === x.tried.to && ownerDone({ ...x, people: [x.tried.to] });
