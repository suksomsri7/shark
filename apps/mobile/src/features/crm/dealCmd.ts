// คำขอของคำสั่งในดีลที่กดผิดแล้วแก้ยาก (ออกเอกสาร · ลบ · เปิดอีกครั้ง · โอน): เส้นทาง + เนื้อ + พร้อมส่งไหม — ล้วน ไม่แตะ React · จอ (useDeal) และข้อสอบใช้ตัวเดียวกัน
import { crmApi, type Scope } from "./api";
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
