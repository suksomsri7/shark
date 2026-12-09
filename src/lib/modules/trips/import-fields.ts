// ─────────────────────────────────────────────────────────────
// trips/import-fields.ts — ทะเบียนช่องของไฟล์นำเข้าทัวร์ (RUN TRIPS T1.10a · ใบ ledger/trips-briefs/T1.10.md §4 · OD-2)
// 🔴 pure: ไม่ import อะไรเลย (ข้อสอบ CR-2) · ตัวเดาคอลัมน์อยู่ใน import-core.ts
// 🔴 ของทัวร์เอง — ไม่ใช้รายการช่อง/ตัวเดาของหอ (ผูกกับห้อง/ผู้เช่า · มติ M9)
// ─────────────────────────────────────────────────────────────

/** ชนิดที่รับ (รอบ a: สินค้า/รอบ · รอบ c: การจอง) (ชนิดอื่นของ CHECK = รอบ b/c · ปฏิเสธ INVALID_INPUT · OD-8) */
export const TRIP_IMPORT_KINDS = ["PRODUCTS", "DEPARTURES", "BOOKINGS"] as const; // T1.10c ▸ BOOKINGS (การจองล่วงหน้า) ◂
export type TripImportKind = (typeof TRIP_IMPORT_KINDS)[number];
export const isTripImportKind = (v: unknown): v is TripImportKind => typeof v === "string" && (TRIP_IMPORT_KINDS as readonly string[]).includes(v);

export type TripImportFieldKey =
  // PRODUCTS
  | "productName"
  | "productType"
  | "option"
  | "time"
  | "duration"
  | "adultPrice"
  | "childPrice"
  | "productCode"
  // DEPARTURES
  | "product"
  | "date"
  | "capacity"
  | "minPax"
  // BOOKINGS (T1.10c · c.2 · OF-1)
  | "bookerName"
  | "phone"
  | "email"
  | "adults"
  | "children"
  | "total"
  | "paid"
  | "externalRef"
  | "agency"
  | "note";
/** key = ดัชนีคอลัมน์ 0-based เป็นสตริง (รูปเดียวกับการจับคู่ของหอ · OD-2) */
export type TripImportMapping = Record<string, TripImportFieldKey | "IGNORE">;

export type TripImportField = { key: TripImportFieldKey; required: boolean; labelTh: string; labelEn: string; aliases: readonly string[] };

export const TRIP_IMPORT_FIELDS: Readonly<Record<TripImportKind, readonly TripImportField[]>> = {
  PRODUCTS: [
    {
      key: "productName",
      required: true,
      labelTh: "ชื่อสินค้า",
      labelEn: "Product name",
      aliases: ["ชื่อทัวร์", "ชื่อสินค้า", "ชื่อโปรแกรม", "ชื่อแพ็กเกจ", "ทัวร์", "สินค้า", "โปรแกรม", "โปรแกรมทัวร์", "แพ็กเกจ", "tour", "tour name", "product", "product name", "program", "programme", "package", "name"],
    },
    { key: "productType", required: false, labelTh: "ประเภทสินค้า", labelEn: "Product type", aliases: ["ประเภท", "ประเภทสินค้า", "ชนิด", "ชนิดสินค้า", "type", "product type", "category"] },
    { key: "option", required: false, labelTh: "ตัวเลือก", labelEn: "Option", aliases: ["ตัวเลือก", "ตัวเลือกทัวร์", "แบบ", "รูปแบบ", "option", "options", "variant"] },
    { key: "time", required: false, labelTh: "เวลาออก", labelEn: "Departure time", aliases: ["เวลาออก", "เวลา", "เวลาเริ่ม", "เวลาออกเดินทาง", "time", "start time", "departure time", "depart"] },
    { key: "duration", required: false, labelTh: "ระยะเวลา", labelEn: "Duration", aliases: ["ระยะเวลา", "ใช้เวลา", "จำนวนชั่วโมง", "duration", "hours", "length"] },
    { key: "adultPrice", required: true, labelTh: "ราคาผู้ใหญ่", labelEn: "Adult price", aliases: ["ผู้ใหญ่", "ราคาผู้ใหญ่", "ราคา", "ราคาต่อคน", "adult", "adult price", "price", "adults"] },
    { key: "childPrice", required: false, labelTh: "ราคาเด็ก", labelEn: "Child price", aliases: ["เด็ก", "ราคาเด็ก", "child", "child price", "children", "kid", "kids"] },
    { key: "productCode", required: false, labelTh: "รหัสสินค้า", labelEn: "Product code", aliases: ["รหัส", "รหัสสินค้า", "รหัสทัวร์", "sku", "code", "product code"] },
  ],
  DEPARTURES: [
    {
      key: "product",
      required: true,
      labelTh: "สินค้า (ชื่อหรือรหัส)",
      labelEn: "Product (name or code)",
      aliases: ["สินค้า", "ชื่อสินค้า", "ทัวร์", "ชื่อทัวร์", "โปรแกรม", "รหัสสินค้า", "product", "product name", "tour", "tour name", "program", "sku"],
    },
    { key: "option", required: false, labelTh: "ตัวเลือก", labelEn: "Option", aliases: ["ตัวเลือก", "แบบ", "รูปแบบ", "option", "variant"] },
    { key: "date", required: true, labelTh: "วันเดินทาง", labelEn: "Date", aliases: ["วันเดินทาง", "วันที่", "วัน", "วันออกเดินทาง", "วันที่เดินทาง", "date", "departure date", "travel date", "trip date"] },
    { key: "time", required: true, labelTh: "เวลาออก", labelEn: "Time", aliases: ["เวลา", "เวลาออก", "เวลาออกเดินทาง", "เวลาเริ่ม", "time", "start time", "departure time"] },
    { key: "capacity", required: true, labelTh: "จำนวนที่นั่ง", labelEn: "Seats", aliases: ["ที่นั่ง", "จำนวนที่", "จำนวนที่นั่ง", "ความจุ", "จำนวนรับ", "capacity", "seats", "seat", "cap"] },
    { key: "minPax", required: false, labelTh: "ขั้นต่ำออกเดินทาง", labelEn: "Minimum to depart", aliases: ["ขั้นต่ำ", "จำนวนขั้นต่ำ", "ขั้นต่ำออกเดินทาง", "min", "min pax", "minpax", "minimum"] },
  ],
  // T1.10c ▸ การจองล่วงหน้า (ใบสรุป c.2 · OF-1) — "ราคา" เปล่าไม่เดา (กำกวมกับราคารวม) · ช่องเอเจนซี่/หมายเหตุ = ข้อความเฉย ๆ (ไม่ส่งเข้าการจอง · M11 · V5) ◂
  BOOKINGS: [
    { key: "product", required: true, labelTh: "สินค้า (ชื่อหรือรหัส)", labelEn: "Product (name or code)", aliases: ["สินค้า", "ชื่อสินค้า", "ทัวร์", "ชื่อทัวร์", "โปรแกรม", "รหัสสินค้า", "product", "product name", "tour", "program", "sku"] },
    { key: "option", required: false, labelTh: "ตัวเลือก", labelEn: "Option", aliases: ["ตัวเลือก", "แบบ", "option", "variant"] },
    { key: "date", required: true, labelTh: "วันเดินทาง", labelEn: "Travel date", aliases: ["วันเดินทาง", "วันที่", "วันที่เดินทาง", "date", "travel date", "trip date"] },
    { key: "time", required: true, labelTh: "เวลาออก", labelEn: "Time", aliases: ["เวลา", "เวลาออก", "เวลาออกเดินทาง", "time", "start time", "departure time"] },
    { key: "bookerName", required: true, labelTh: "ชื่อผู้จอง", labelEn: "Booker name", aliases: ["ชื่อผู้จอง", "ผู้จอง", "ลูกค้า", "ชื่อ", "ชื่อลูกค้า", "name", "customer", "customer name", "booker"] },
    { key: "phone", required: false, labelTh: "โทร", labelEn: "Phone", aliases: ["โทร", "เบอร์", "เบอร์โทร", "โทรศัพท์", "มือถือ", "phone", "tel", "mobile"] },
    { key: "email", required: false, labelTh: "อีเมล", labelEn: "Email", aliases: ["อีเมล", "อีเมล์", "email", "e-mail", "mail"] },
    { key: "adults", required: true, labelTh: "ผู้ใหญ่", labelEn: "Adults", aliases: ["ผู้ใหญ่", "จำนวนผู้ใหญ่", "จำนวน", "adult", "adults", "pax"] },
    { key: "children", required: false, labelTh: "เด็ก", labelEn: "Children", aliases: ["เด็ก", "จำนวนเด็ก", "child", "children", "kid", "kids"] },
    { key: "adultPrice", required: false, labelTh: "ราคาผู้ใหญ่ (ต่อคน)", labelEn: "Adult price (each)", aliases: ["ราคาผู้ใหญ่", "ราคาต่อคน", "adult price", "price per person"] },
    { key: "childPrice", required: false, labelTh: "ราคาเด็ก (ต่อคน)", labelEn: "Child price (each)", aliases: ["ราคาเด็ก", "child price"] },
    { key: "total", required: false, labelTh: "ราคารวม (ใช้ตรวจเท่านั้น)", labelEn: "Total (check only)", aliases: ["ราคารวม", "ยอดรวม", "total", "amount", "total amount"] },
    { key: "paid", required: false, labelTh: "รับแล้ว", labelEn: "Paid", aliases: ["รับแล้ว", "มัดจำ", "จ่ายแล้ว", "ชำระแล้ว", "deposit", "paid"] },
    { key: "externalRef", required: false, labelTh: "เลขที่จองเดิม", labelEn: "Original booking ref", aliases: ["เลขที่จอง", "เลขจอง", "รหัสอ้างอิง", "รหัสการจอง", "ref", "reference", "booking no", "booking ref"] },
    { key: "agency", required: false, labelTh: "เอเจนซี่ (ข้อความเท่านั้น)", labelEn: "Agency (text only)", aliases: ["เอเจนซี่", "เอเยนต์", "agent", "agency"] },
    { key: "note", required: false, labelTh: "หมายเหตุ", labelEn: "Note", aliases: ["หมายเหตุ", "บันทึก", "note", "notes", "remark", "remarks"] },
  ],
};
/** หัวคอลัมน์ที่ดูเป็นเรื่องเงิน — ไม่ได้จับคู่ ⇒ เตือนระดับชุดก่อนติ๊ก "ทุกแถวยังไม่ได้รับเงิน" (T1.10c MINOR · OF-3) */
export const TRIP_IMPORT_MONEY_WORDS: readonly string[] = ["ยอดค้าง", "ค้างชำระ", "ค้างจ่าย", "สถานะชำระ", "ชำระ", "จ่าย", "มัดจำ", "รับเงิน", "ยอดรับ", "paid", "payment", "deposit", "balance", "outstanding"];

/**
 * หัวคอลัมน์ข้อมูลอ่อนไหวที่ระบบไม่นำเข้า (PDPA เก็บเท่าที่จำเป็น · ใบ §5) — ตรงคำใดคำหนึ่ง "ในหัว" ⇒ IGNORE บังคับ
 * (ตรวจแบบมีคำอยู่ในหัว ไม่ใช่ตรงทั้งคำ: "Passport No" · "เลขบัตรประชาชนผู้จอง" ก็ถูกตัด)
 */
export const TRIP_IMPORT_SENSITIVE_WORDS: readonly string[] = [
  "passport",
  "พาสปอร์ต",
  "หนังสือเดินทาง",
  "บัตรประชาชน",
  "เลขบัตร",
  "idcard",
  "nationalid",
  "citizenid",
  "แพ้",
  "allerg",
  "โรค",
  "medical",
  "health",
  "สุขภาพ",
  "ยาประจำ",
];

export const fieldsOf = (kind: TripImportKind): readonly TripImportField[] => TRIP_IMPORT_FIELDS[kind];
export const requiredFieldsOf = (kind: TripImportKind): TripImportFieldKey[] =>
  TRIP_IMPORT_FIELDS[kind]
    .filter((f) => f.required)
    .map((f) => f.key)
    .sort();
export const isFieldOf = (kind: TripImportKind, v: unknown): v is TripImportFieldKey => typeof v === "string" && TRIP_IMPORT_FIELDS[kind].some((f) => f.key === v);
