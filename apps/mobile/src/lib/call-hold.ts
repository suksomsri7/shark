// บริสุทธิ์ (ข้อสอบ apps/mobile/qc/zone-stack-logic.mjs)
/** จอบันทึกสายห้ามถูกถอด: พิมพ์ค้าง · กำลังส่ง · ส่งแล้วยังไม่รู้ผล — จนบันทึกสำเร็จ (ผู้ใช้กดกลับเอง = ปิดได้เสมอ) */
export function holdsCallLog(x: { saved: boolean; busy: boolean; unsure: boolean; note: string; nextTask: string }): boolean {
  return !x.saved && (x.busy || x.unsure || !!x.note.trim() || !!x.nextTask.trim());
}
