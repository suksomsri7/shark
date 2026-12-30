// missing-table.ts — "ตารางนี้ยังไม่มีในฐาน" (โค้ดขึ้นก่อน migration) แยกจากความล้มอื่นทุกชนิด
//   ใช้เฉพาะทางลบข้อมูลตามกฎหมาย: ตารางไม่มี = ไม่มีข้อมูลให้ลบ ⇒ ข้ามได้ · เหตุอื่น = ต้องล้ม (ห้ามบอกว่าลบแล้วทั้งที่ข้อมูลค้าง)
type PrismaLike = { code?: unknown; meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } } | null;

/** P2021 (คำสั่งของ Prisma) · P2010 ที่ฐานตอบ 42P01 undefined_table (SQL ตรงผ่าน adapter-pg) · ข้อสอบกับ error จริง LAI-6.9m */
export function isMissingTable(e: unknown): boolean {
  const x = e as PrismaLike;
  return x?.code === "P2021" || (x?.code === "P2010" && x.meta?.driverAdapterError?.cause?.originalCode === "42P01");
}
