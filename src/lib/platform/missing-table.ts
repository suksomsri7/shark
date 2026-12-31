// missing-table.ts — "ตารางที่คาดไว้ยังไม่มีในฐาน" (โค้ดขึ้นก่อน migration) แยกจากความล้มอื่นทุกชนิด
//   ใช้เฉพาะทางลบข้อมูลตามกฎหมาย: ตารางไม่มี = ไม่มีข้อมูลให้ลบ ⇒ ข้ามได้ · เหตุอื่น หรือตารางอื่นหาย = ต้องล้มให้คนเห็น (ห้ามบอกว่าลบแล้วทั้งที่ข้อมูลค้าง)
type Cause = { originalCode?: unknown; originalMessage?: unknown };
type PrismaLike = { code?: unknown; meta?: { driverAdapterError?: { cause?: Cause } } } | null;

/**
 * ฐานตอบ 42P01 undefined_table (P2021 ของคำสั่ง Prisma · P2010 ของ SQL ตรง) และชื่อตารางในข้อความขึ้นต้นด้วย `expected`
 *   อ่านชื่อไม่ออก = ไม่ใช่ (ไม่ข้าม) · ข้อสอบกับ error จริงของ Prisma 7: LAI-6.9m 6.9u
 */
export function isMissingTable(e: unknown, expected: string): boolean {
  const x = e as PrismaLike;
  if (x?.code !== "P2021" && x?.code !== "P2010") return false;
  const cause = x.meta?.driverAdapterError?.cause;
  if (cause?.originalCode !== "42P01") return false;
  const table = /relation "(?:[^".]+\.)?([^".]+)"/.exec(String(cause.originalMessage ?? ""))?.[1];
  return !!expected && !!table?.startsWith(expected);
}
