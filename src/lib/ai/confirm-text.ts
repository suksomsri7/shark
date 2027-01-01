// confirm-text.ts — ถ้อยคำของการยืนยันสองชั้นตามประเภท (ล้วน — เซิร์ฟเวอร์และหน้าจอใช้ได้) · ประเภทของแต่ละชนิดงานอยู่ที่ kind-tables.ts `CONFIRM_KINDS`

import type { ConfirmKind } from "./kind-tables";
export type { ConfirmKind };

/** คำตอบของ executeProposal เมื่อยังไม่ได้ยืนยันชั้นที่สอง */
export const CONFIRM_AGAIN_TH: Readonly<Record<ConfirmKind, string>> = {
  remove: "ต้องยืนยันอีกครั้งเพื่อดำเนินการที่ลบข้อมูลถาวร",
  important: "ต้องยืนยันอีกครั้งเพื่อดำเนินการ",
  send: "ขอยืนยันอีกครั้ง: จะส่งถึงลูกค้าจริง",
};

/** แผนที่งานสองชั้นทุกขั้นเป็นการส่งถึงลูกค้า = send · มีลบ/ยกเลิกปนแม้ขั้นเดียว = ข้อความเดิม */
export const planConfirmAgainTh = (kind: ConfirmKind | undefined): string =>
  kind === "send" ? "แผนนี้มีงานที่จะส่งถึงลูกค้าจริง ต้องยืนยันอีกครั้งก่อนทำจริง" : "แผนนี้มีรายการลบ/ยกเลิกถาวร ต้องยืนยันอีกครั้งก่อนทำจริง";

/** ต่อท้ายคำตอบที่ส่งให้ AI ภายนอก (MCP) เมื่อข้อเสนอเป็นการส่งถึงลูกค้า */
export const SEND_PROPOSAL_NOTE = "เมื่อคนในร้านยืนยัน จะส่งถึงลูกค้าจริง (Once confirmed, this goes to a real customer.)";
