// ai-events.ts — ACC T7.9 (Job C) ▸ สัญญาข้ามคอมโพเนนต์ของแผงผู้ช่วย (เหมือน `app:ai-open`)
//   แผงยืนยันข้อเสนอสำเร็จ (ทีละใบ/ทั้งชุด) → ยิง `app:ai-proposal-done` · การ์ดบนหน้า (เช่น "งานวันนี้ของเลขา") ฟังแล้วโหลดใหม่เอง
//   ไม่ต้องรีโหลดทั้งหน้า · ไม่มีข้อมูลลับใน detail (แค่จำนวนใบที่ทำสำเร็จ)
export const AI_PROPOSAL_DONE_EVENT = "app:ai-proposal-done";

export function emitProposalDone(count: number): void {
  if (typeof window === "undefined" || count <= 0) return;
  window.dispatchEvent(new CustomEvent(AI_PROPOSAL_DONE_EVENT, { detail: { count } }));
}
