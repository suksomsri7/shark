// missing-table.ts — "ตารางนี้ยังไม่มีในฐาน" (โค้ดขึ้นก่อน migration) แยกจากความล้มอื่นทุกชนิด
//   ใช้เฉพาะทางลบข้อมูลตามกฎหมาย: ตารางไม่มี = ไม่มีข้อมูลให้ลบ ⇒ ข้ามได้ · เหตุอื่น = ต้องล้ม (ห้ามบอกว่าลบแล้วทั้งที่ข้อมูลค้าง)

/** P2021 (Prisma) หรือ 42P01 (Postgres undefined_table) เท่านั้น */
export function isMissingTable(e: unknown): boolean {
  const x = e as { code?: unknown; meta?: { code?: unknown } } | null;
  return x?.code === "P2021" || x?.code === "42P01" || (x?.code === "P2010" && x.meta?.code === "42P01");
}
