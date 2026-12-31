// staff-name.ts — ชื่อพนักงานในคำตอบของ op CRM ต้องไม่ใช่อีเมลของเขา (native C8)
//
// บริการดีล/ผู้ติดต่อใช้อีเมลแทนชื่อเมื่อพนักงานไม่ได้ตั้งชื่อ (`userNames` · `ownerNames`) และพนักงานตั้งชื่อตัวเองเป็นอีเมลได้
// หน้าเว็บเรียกบริการตรงและยังแสดงแบบเดิม ⇒ ปิดที่ชั้นคำตอบ (`api/serialize.ts#present`) ที่ทุก op ผ่าน: คีย์ API · MCP/ผู้ช่วย · ประตูแอป
// 🔴 op ที่คืนชื่อพนักงานในช่องชื่ออื่น (หรือใน CSV) ต้องเติมช่องที่นี่ หรือเรียก `shownStaffName` เอง

const NAMELESS = "ผู้ใช้";

/** `@` ที่มีอักขระติดทั้งสองข้าง (a@b · boss@shop.co) — "นก @สาขา2" เป็นชื่อเล่น ไม่ใช่อีเมล */
const EMAIL_LIKE = /\S@\S/;

/** ไม่มีชื่อ หรือในชื่อมีรูปอีเมล = "ผู้ใช้" */
export const shownStaffName = (name: string | null | undefined): string => (!name?.trim() || EMAIL_LIKE.test(name) ? NAMELESS : name);

type Row = Record<string, unknown>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);

const NAME_KEYS = new Set(["ownerName", "byName", "userName"]);
const PEOPLE_KEYS = new Set(["owner", "collaborators"]);
/** ค่าที่ร้าน/ลูกค้ากรอกเอง — ชื่อช่องอาจตรงกันโดยบังเอิญ (เช่น วัตถุ "สัตว์เลี้ยง" มีช่อง ownerName) */
const SHOP_DATA_KEYS = new Set(["fields", "values", "sourceDetail"]);

/** `detail` ของแถวย้ายขั้น/สร้างดีลในไทม์ไลน์ดีล = ชื่อคนทำ · `name` ของแถวโควตารายคน = ชื่อพนักงาน · `fromName` ของจดหมายขาออก = ชื่อคนส่งหรือชื่อร้าน (ขาเข้า = ชื่อลูกค้า ไม่แตะ) */
const isStaffName = (row: Row, key: string, person: boolean): boolean =>
  NAME_KEYS.has(key) || (key === "name" && (person || row.ownerType === "USER")) || (key === "detail" && (row.kind === "STAGE" || row.kind === "CREATED")) || (key === "fromName" && row.direction === "OUT");

export function withoutStaffEmail(v: unknown, person = false): unknown {
  if (Array.isArray(v)) return v.map((x) => withoutStaffEmail(x, person));
  if (!isRow(v)) return v;
  return Object.fromEntries(
    Object.entries(v).map(([k, x]) => {
      if (SHOP_DATA_KEYS.has(k)) return [k, x];
      if (typeof x === "string") return [k, isStaffName(v, k, person) ? shownStaffName(x) : x];
      return [k, withoutStaffEmail(x, PEOPLE_KEYS.has(k))];
    }),
  );
}

/** รายงานที่แถวหนึ่ง = พนักงานหนึ่งคน (`label` = ชื่อ) — ผู้เรียกตัดสินเองว่ารายงานนี้แบ่งตามคน */
export const withStaffLabels = <T extends { rows: readonly { label: string }[] }>(r: T): T => ({ ...r, rows: r.rows.map((x) => ({ ...x, label: shownStaffName(x.label) })) });
