// ตัวช่วยสร้างลิงก์ query-string สำหรับหน้ารายการ V2 (แท็บ/sort/หน้า) — pure function ทดสอบได้โดยไม่ต้องมี DOM
// กติกา: เปลี่ยนคีย์เดียว ต้อง "รักษา" query อื่นทั้งหมดไว้เสมอ (ค้นหา/ช่วงวันที่/ผู้ติดต่อ ฯลฯ)

export type QueryLike = Record<string, string | string[] | undefined> | URLSearchParams;

function toParams(input: QueryLike): URLSearchParams {
  if (input instanceof URLSearchParams) return new URLSearchParams(input);
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined) continue;
    if (Array.isArray(v)) {
      for (const vv of v) p.append(k, vv);
    } else {
      p.set(k, v);
    }
  }
  return p;
}

/** สร้าง href ใหม่โดยตั้งค่าคีย์ที่ระบุ (undefined = ลบคีย์นั้นออก) เก็บที่เหลือไว้ทั้งหมด */
export function buildHref(pathname: string, current: QueryLike, patch: Record<string, string | undefined>): string {
  const p = toParams(current);
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === "") p.delete(k);
    else p.set(k, v);
  }
  const qs = p.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/** UR5 — ชื่อช่องที่ฟอร์มตัวกรอง (ListFilters) ส่งเอง · อยู่ที่นี่ (ไม่ใช่ใน ListFilters ซึ่งเป็น "use client")
 *  เพราะหน้า server import ค่าคงที่จากไฟล์ client ได้แค่ client reference ไม่ใช่ค่าจริง */
export const LIST_FILTER_FIELDS = ["preset", "from", "to", "contactId", "q", "tags", "creator", "amountMin", "amountMax"] as const;

/** UR5 — พารามิเตอร์ปัจจุบันที่ "ไม่ใช่" คีย์ใน `drop` (ค่าแรกของคีย์ที่มีหลายค่า) — ใช้ส่งต่อเป็น hidden field ของฟอร์ม GET
 *  (ฟอร์ม GET ส่งเฉพาะช่องในฟอร์ม ⇒ docType/sort/dir/size หายถ้าไม่ส่งต่อ) */
export function carryOverParams(current: QueryLike, drop: readonly string[]): Record<string, string> {
  const p = toParams(current);
  const out: Record<string, string> = {};
  for (const [k, v] of p) {
    if (drop.includes(k) || k in out || v === "") continue;
    out[k] = v;
  }
  return out;
}

/** ลิงก์แท็บสถานะ — เปลี่ยน ?tab= แล้วรีเซ็ตหน้ากลับ 1 เสมอ (เปลี่ยนแท็บ = ชุดข้อมูลใหม่) */
export function buildTabHref(pathname: string, current: QueryLike, tabKey: string): string {
  return buildHref(pathname, current, { tab: tabKey, page: undefined });
}

/** ลิงก์หัวคอลัมน์ที่ sort ได้ — คลิกซ้ำ = สลับทิศทาง (เก็บใน key แยก `dir`) */
export function buildSortHref(
  pathname: string,
  current: QueryLike,
  sortKey: string,
  opts?: { currentSort?: string; currentDir?: "asc" | "desc" },
): string {
  const nextDir = opts?.currentSort === sortKey && opts?.currentDir === "desc" ? "asc" : "desc";
  return buildHref(pathname, current, { sort: sortKey, dir: nextDir, page: undefined });
}

/** ลิงก์เปลี่ยนหน้า/ขนาดหน้า */
export function buildPageHref(pathname: string, current: QueryLike, page: number): string {
  return buildHref(pathname, current, { page: String(page) });
}
/** ACCOUNT-FIX A4 — ชื่อพารามิเตอร์ขนาดหน้า "size" ชื่อเดียวทั้งระบบ (เดิมตั้ง `pageSize=` แต่หน้ารายการเอกสารอ่าน `size` ⇒ เลือกแล้วไม่เปลี่ยน)
 *  · ลบ `pageSize` เดิมทิ้งด้วย กันลิงก์เก่าค้างสองค่า */
export const PAGE_SIZE_PARAM = "size";
export function buildPageSizeHref(pathname: string, current: QueryLike, pageSize: number): string {
  return buildHref(pathname, current, { [PAGE_SIZE_PARAM]: String(pageSize), pageSize: undefined, page: undefined });
}
/** อ่านขนาดหน้าจาก query (รับ `pageSize` ของลิงก์เก่าด้วย) — ไม่ถูกต้อง = ค่าเริ่ม · จำกัด 1–100 */
export function readPageSize(sp: { size?: string; pageSize?: string }, dflt: number): number {
  const n = Number.parseInt(sp.size ?? sp.pageSize ?? "", 10);
  return Math.min(Math.max(Number.isFinite(n) && n > 0 ? n : dflt, 1), 100);
}
/** อ่านทิศการเรียงจาก query (`dir=asc|desc`) — ไม่ระบุ = มากไปน้อย (ล่าสุดก่อน) */
export function readSortDir(v: string | undefined): "asc" | "desc" {
  return v === "asc" ? "asc" : "desc";
}
