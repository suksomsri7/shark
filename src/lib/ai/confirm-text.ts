// confirm-text.ts — ถ้อยคำของการยืนยันสองชั้นตามประเภท (ล้วน — เซิร์ฟเวอร์และหน้าจอใช้ได้) · ประเภทของแต่ละชนิดงานอยู่ที่ kind-tables.ts `CONFIRM_KINDS`

import type { ConfirmKind, PlanConfirmFields } from "./kind-tables";
export type { ConfirmKind };

/** คำตอบของ executeProposal เมื่อยังไม่ได้ยืนยันชั้นที่สอง */
export const CONFIRM_AGAIN_TH: Readonly<Record<ConfirmKind, string>> = {
  remove: "ต้องยืนยันอีกครั้งเพื่อดำเนินการที่ลบข้อมูลถาวร",
  important: "ต้องยืนยันอีกครั้งเพื่อดำเนินการ",
  send: "ขอยืนยันอีกครั้ง: จะส่งถึงลูกค้าจริง",
};

const ALSO_SENDS_TH = "แผนนี้มีงานที่จะส่งถึงลูกค้าจริงด้วย";
const PLAN_AGAIN_TH: Readonly<Record<ConfirmKind, string>> = {
  remove: "แผนนี้มีรายการลบ/ยกเลิกถาวร ต้องยืนยันอีกครั้งก่อนทำจริง",
  important: "แผนนี้มีงานที่มีผลสำคัญ ต้องยืนยันอีกครั้งก่อนทำจริง",
  send: "แผนนี้มีงานที่จะส่งถึงลูกค้าจริง ต้องยืนยันอีกครั้งก่อนทำจริง",
};
/** ไม่รู้ประเภท = ข้อความเดิม · มีลบ/งานสำคัญปนกับการส่ง = บอกทั้งสองอย่าง */
export const planConfirmAgainTh = (p: PlanConfirmFields): string => PLAN_AGAIN_TH[p.confirmKind ?? "remove"] + (p.alsoSends ? ` · ${ALSO_SENDS_TH}` : "");

/** ต่อท้ายคำตอบที่ส่งให้ AI ภายนอก (MCP · REST) เมื่อข้อเสนอเป็นการส่งถึงลูกค้า */
export const SEND_PROPOSAL_NOTE = "เมื่อคนในร้านยืนยัน ระบบจะส่งถึงลูกค้าจริง ทันทีหรือตามเวลาที่ตั้ง (Once confirmed, this is sent to real customers, now or at the set time.)";
