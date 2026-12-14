import type { SystemType, UnitType } from "@prisma/client";

// ทะเบียน "ระบบ" ทั้ง 26 — ทุกอย่างคือระบบ เท่าเทียมกัน สร้างได้หลายชุด เชื่อมถึงกันได้
// ⚠️ จำนวนใน comment นี้ถูกตรวจโดย scripts/fitness.mts (F9.2) — แก้ SYSTEM_DEFS แล้วต้องแก้ที่นี่ด้วย
// kind "business" = ระบบที่มีหน้างาน/ลูกค้า (เก็บเป็น BusinessUnit — มี slug/storefront)
// kind "feature"  = ระบบข้อมูล/บริการ (เก็บเป็น AppSystem — เชื่อมเข้าระบบ business ได้)
export type SystemStatus = "available" | "coming_soon";
export type SystemKind = "business" | "feature";

export type SystemDef = {
  code: string; // รหัสในระบบ (ตรง enum)
  no: number; // ลำดับตามพิมพ์เขียว
  kind: SystemKind;
  label: string;
  hint: string;
  icon: string;
  status: SystemStatus;
};

// KB เปิดใช้แล้ว (ป้าย "เร็วๆ นี้" หลุด) แต่เป็น "หน้า fixed" ไม่ใช่ instance → ไม่ต้องมีใน enum SystemType
// ตั้ง status ผ่านตัวแปรโดยตั้งใจ: available เชิง "เข้าถึงได้จากเมนู" ไม่ใช่ "สร้าง instance ได้"
// (invariant fitness F9.1 = available⇒อยู่ใน enum ใช้กับระบบ instantiable เท่านั้น — ดู FIXED_PAGE_SYSTEMS)

export const SYSTEM_DEFS: SystemDef[] = [
  { code: "HOTEL", no: 1, kind: "business", label: "โรงแรม", hint: "ห้องพัก จอง เช็คอิน", icon: "🏨", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "RESTAURANT", no: 2, kind: "business", label: "ร้านอาหาร", hint: "เมนู โต๊ะ ครัว", icon: "🍜", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "SHOP", no: 21, kind: "business", label: "ร้านค้าออนไลน์", hint: "catalog ตะกร้า จ่าย PromptPay", icon: "🛍️", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "BOOKING", no: 3, kind: "business", label: "จองคิว / นัดหมาย", hint: "นัดหมายตามเวลา นวด สปา คลินิก ทำเล็บ", icon: "📅", status: "available" },
  { code: "QUEUE", no: 4, kind: "business", label: "บัตรคิว (Q)", hint: "ออกบัตร เรียกคิว", icon: "🎫", status: "available" },
  { code: "TICKET", no: 5, kind: "business", label: "ตั๋ว / อีเวนต์", hint: "ขายตั๋ว เช็คอิน", icon: "🎟️", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  // 14 ธ.ค. (เจ้าของสั่ง): ป้าย "เร็ว ๆ นี้" ของงาน TRIPS (กิ่ง session/trips · ยังไม่ขึ้น main) — ยังไม่อยู่ใน enum · ตอน TRIPS ขึ้นจริงให้เปลี่ยนรหัส/สถานะให้ตรงโมดูล trips
  { code: "TOUR", no: 26, kind: "business", label: "ทัวร์ / ทริป", hint: "แพ็กเกจทัวร์ รอบออกเดินทาง ที่นั่ง", icon: "🗺️", status: "coming_soon" },
  { code: "LIVEABOARD", no: 27, kind: "business", label: "Liveaboard", hint: "เรือค้างคืน ทริปหลายวัน ผังเคบิน", icon: "🛥️", status: "coming_soon" },
  { code: "MEMBER", no: 6, kind: "feature", label: "สมาชิก (Member)", hint: "ฐานลูกค้า/สมาชิก", icon: "👥", status: "available" },
  { code: "REWARD", no: 7, kind: "feature", label: "รางวัล (Reward)", hint: "แลกของด้วยแต้ม", icon: "🎁", status: "available" },
  { code: "COUPON", no: 8, kind: "feature", label: "คูปอง & Voucher", hint: "ส่วนลด โค้ด", icon: "🎟", status: "available" },
  { code: "POINT", no: 9, kind: "feature", label: "แต้ม (Point)", hint: "สะสมแต้ม", icon: "⭐", status: "available" },
  { code: "CHAT", no: 10, kind: "feature", label: "รวม Chat", hint: "แชทลูกค้า", icon: "💬", status: "available" },
  { code: "MEETING", no: 11, kind: "feature", label: "Meeting", hint: "แชทภายในองค์กร", icon: "🗓", status: "available" },
  { code: "ACCOUNT", no: 12, kind: "feature", label: "บัญชี (Account)", hint: "รายรับรายจ่าย", icon: "📒", status: "available" },
  { code: "KANBAN", no: 13, kind: "feature", label: "Kanban", hint: "บอร์ดงาน", icon: "📋", status: "available" },
  { code: "POS", no: 14, kind: "feature", label: "ขายหน้าร้าน POS", hint: "ขาย บิล ยอดขาย", icon: "🧾", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "CRM", no: 19, kind: "feature", label: "CRM (ลูกค้า/ดีล)", hint: "Lead→ลูกค้า, ไปป์ไลน์, ดีล, ติดตามงาน", icon: "🎯", status: "available" },
  // "AI พนักงาน" (no.15 เดิม) ถอดออก 2026-07-17 — ส่งมอบแล้วเป็นปุ่ม orb ผู้ช่วย AI (ไม่ใช่ระบบที่ต้องเปิด)
  { code: "KB", no: 16, kind: "feature", label: "คลังความรู้ (KB)", hint: "FAQ/ความรู้ร้าน ให้ AI และทีมใช้ตอบ", icon: "📚", status: "available" },
  { code: "HR", no: 17, kind: "feature", label: "พนักงาน HR", hint: "ทะเบียนพนักงาน ลงเวลา ลา เงินเดือน", icon: "🧑‍💼", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "INVENTORY", no: 18, kind: "feature", label: "สินค้า/บริการ", hint: "สินค้า บริการ สต็อก รับเข้า-ตัดออก แจ้งใกล้หมด", icon: "📦", status: "available" },
  { code: "MARKETING", no: 20, kind: "feature", label: "การตลาด", hint: "แคมเปญ เซกเมนต์ลูกค้า ส่ง LINE/อีเมล", icon: "📣", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "RENTAL", no: 22, kind: "business", label: "เช่าสินทรัพย์", hint: "รถเช่า/อุปกรณ์ จอง รับ-คืน ค่าปรับ", icon: "🛵", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "SCHOOL", no: 23, kind: "business", label: "โรงเรียน/คอร์สเรียน", hint: "คอร์ส รอบเรียน สมัคร ชำระ เช็คชื่อ", icon: "🎓", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  { code: "CLINIC", no: 24, kind: "business", label: "คลินิก", hint: "ผู้ป่วย ตรวจรักษา จ่ายยา เก็บเงิน", icon: "🏥", status: "coming_soon" }, // 14 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — "เร็ว ๆ นี้" · เปิดคืน = "available"
  // ระบบ "การจัดการ" (13 ส.ค. 2026) — หน้า Page + widget ต่อกิจการ · fixed page เหมือน KB (ไม่ instantiate)
  { code: "PAGES", no: 25, kind: "feature", label: "การจัดการ (Page)", hint: "หน้า Page + widget ให้พนักงาน / LINE LIFF", icon: "🧩", status: "coming_soon" }, // 12 ธ.ค. (เจ้าของสั่ง): ยังไม่เปิดให้บริการ — ซ่อนจากเมนูเว็บ/แอป · เปิดคืน = "available"
];

export const systemDef = (code: string) => SYSTEM_DEFS.find((s) => s.code === code);

// ระบบ "หน้า fixed ระดับ tenant" — เข้าถึงตรงที่ URL ตายตัว (เหมือน /app/forms, /app/calendar)
// ต่างจาก feature ทั่วไปตรงที่ "ไม่ได้" สร้างเป็น AppSystem instance → ไม่อยู่ใน enum SystemType
// และไม่ผ่าน createSystem/AddSystemForm · KB (คลังความรู้) เป็นแบบนี้: บทความเป็น tenant-scoped ตรง ๆ
// (จึงถูกยกเว้นจาก AVAILABLE_FEATURE = ชุดระบบที่สร้าง instance ได้ · fitness F9.1 ตรวจเฉพาะระบบ instantiable)
export const FIXED_PAGE_SYSTEMS: Record<string, string> = { KB: "/app/kb", PAGES: "/app/pages" };
export const isFixedPageSystem = (code: string) =>
  Object.prototype.hasOwnProperty.call(FIXED_PAGE_SYSTEMS, code);

export const AVAILABLE_BUSINESS = new Set(
  SYSTEM_DEFS.filter((s) => s.kind === "business" && s.status === "available").map(
    (s) => s.code as UnitType,
  ),
);
// ระบบ feature ที่สร้าง instance ได้ (มีใน enum SystemType) — หน้า fixed ถูกตัดออก
export const AVAILABLE_FEATURE = new Set(
  SYSTEM_DEFS.filter(
    (s) => s.kind === "feature" && s.status === "available" && !isFixedPageSystem(s.code),
  ).map((s) => s.code as SystemType),
);
