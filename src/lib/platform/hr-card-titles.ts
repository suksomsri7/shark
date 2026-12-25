// hr-card-titles.ts — ชื่อการ์ดที่ระบบเปิดจากงานบุคคล: ตัวสร้างชื่อและตัวจำรูปแบบ อยู่ที่เดียวกัน (บริสุทธิ์ ไม่แตะฐาน)
//   ผู้สร้าง = platform/kanban-bridges.ts (ใบลา · คำขออนุมัติ) · platform/hr-lifecycle-bridges.ts (วงจรการจ้าง)
//   ผู้จำ = ai/kanban-hr-mask.ts — ชื่อที่ถูกคัดไปการ์ดใหม่ (เทมเพลต · กฎอัตโนมัติ) โดยไม่เหลือรหัสต้นทาง
// 🔴 เปลี่ยนคำหรือเพิ่มชนิดที่นี่ที่เดียว — การ์ดรุ่นก่อนยังใช้คำเดิม ⇒ เลิกใช้คำไหนให้คงไว้ในตัวจำด้วย

const LEAVE_HEAD = "หาคนแทน: ";
const LEAVE_WORD = " ลา";
const LIFE_HEAD = { PROBATION_END: "ครบทดลองงาน", CONTRACT_END: "สัญญาจ้างใกล้หมด", ONBOARDING: "รับพนักงานใหม่", OFFBOARDING: "ออกจากงาน" } as const;
const APPROVAL_HEAD = "คำขออนุมัติ: ";

export const leaveCardTitle = (name: string, kind: string, days: string): string => `${LEAVE_HEAD}${name}${LEAVE_WORD}${kind} ${days}`;
export const lifeCardTitle = (what: keyof typeof LIFE_HEAD, name: string, detail: string): string => `${LIFE_HEAD[what]}: ${name} · ${detail}`;
export const approvalCardTitle = (entity: string, amount = ""): string => `${APPROVAL_HEAD}${entity}${amount}`;

/** ชื่อนี้มีรูปแบบของการ์ดงานบุคคลอยู่ข้างในไหม (กฎอัตโนมัติเติมคำหน้า/หลังได้) · `entities` = คำเรียกชนิดคำขอที่เป็นของงานบุคคล — ดูแต่รูปแบบ ไม่ดูว่ามีเรื่องจริงไหม */
export function hrCardTitleKinds(title: string, entities: (label: string) => boolean): { leave: boolean; people: boolean; approvals: boolean } {
  const after = (head: string): string[] => title.split(head).slice(1);
  return {
    leave: after(LEAVE_HEAD).some((s) => s.includes(LEAVE_WORD)),
    people: Object.values(LIFE_HEAD).some((h) => title.includes(`${h}: `)),
    approvals: after(APPROVAL_HEAD).some(entities),
  };
}
