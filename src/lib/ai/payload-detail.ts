// payload-detail.ts — "สิ่งที่จะลงมือจริง" ของข้อเสนอ/ขั้นของแผน เป็นบรรทัดไทย {label, value} ที่เซิร์ฟเวอร์อ่านจาก payload เอง (H2-R1 ข้อ 1–2)
//   ทำไม: `summary` ของขั้นแผนเป็นข้อความที่ AI เขียน — คนกดต้องเห็นค่าจริง (จำนวน · ยอด · ผู้รับ · รายการที่ถูกลบ) ไม่ใช่คำบอกเล่า
//   กติกา: ทุกช่องใน payload ต้องออกมา (ช่องที่ไม่รู้จัก = ใช้ชื่อช่องตรง ๆ) · ตัดเฉพาะช่องภายใน · ค่ายาว/แถวยาวตัดแล้วบอกว่าตัด ·
//   รหัสแถว = หาชื่อจากฐานในร้านเดียวกัน · หาไม่เจอ = "ไม่พบในร้าน (…6 ตัวท้าย)" · ผู้เรียกตัดสินเองว่าใครเห็น (คนที่กดยืนยันได้เท่านั้น)
import { prisma } from "@/lib/core/db";

export type DetailLine = { label: string; value: string };

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
export const bahtText2 = (satang: number): string => (Math.round(satang) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ช่องภายใน — ไม่ใช่ข้อมูลที่จะบันทึก */
const INTERNAL = new Set(["opId", "systemId", "hrSystemId", "requestedByUserId", "tenantId", "idempotencyKey", "acknowledge", "expectedStep", "contentHash", "systemName"]);

const LABEL: Record<string, string> = {
  name: "ชื่อ", nameEn: "ชื่ออังกฤษ", title: "หัวข้อ", body: "เนื้อหา", detail: "รายละเอียด", description: "รายละเอียด", text: "ข้อความ", note: "หมายเหตุ", notes: "หมายเหตุ", memo: "คำอธิบาย", reason: "เหตุผล",
  category: "หมวด", code: "รหัส", sku: "รหัสสินค้า", barcode: "บาร์โค้ด", qty: "จำนวน", newQty: "ยอดคงเหลือใหม่", delta: "แต้ม (+/−)", percent: "เปอร์เซ็นต์", usageLimit: "ใช้ได้กี่ครั้ง", reorderPoint: "จุดสั่งซื้อ", type: "ประเภท", kind: "ชนิด",
  amountSatang: "ยอด", unitPriceSatang: "ราคาต่อหน่วย", costSatang: "ต้นทุน", newCostSatang: "ต้นทุนใหม่", valueSatang: "มูลค่า", totalSatang: "ยอดรวม", discountSatang: "ส่วนลด", feeSatang: "ค่าธรรมเนียม", whtAmountSatang: "หัก ณ ที่จ่าย", vatSatang: "ภาษีมูลค่าเพิ่ม",
  debitSatang: "เดบิต", creditSatang: "เครดิต", salePriceSatang: "ราคาขาย", buyPriceSatang: "ราคาซื้อ", minAmountSatang: "ยอดขั้นต่ำ", limitSatang: "วงเงิน", unitCostSatang: "ต้นทุนต่อหน่วย", proceedsSatang: "เงินที่ได้รับ", priceSatang: "ราคา", depositSatang: "มัดจำ",
  payType: "รับเงินทาง", channel: "ช่องทาง", unitName: "สาขา", unitId: "สาขา", vendor: "ผู้ขาย", vendorName: "ผู้ขาย", date: "วันที่", dateStr: "วันที่", startMin: "เวลา", issueDate: "วันที่เอกสาร", dueDate: "ครบกำหนด", paidAt: "วันที่จ่าย/รับ", payDate: "วันที่จ่าย",
  startDate: "เริ่ม", endDate: "ถึง", checkInDate: "เข้าพัก", checkOutDate: "ออก", customerName: "ลูกค้า", customerPhone: "เบอร์ลูกค้า", guestName: "ผู้เข้าพัก", guestPhone: "เบอร์ผู้เข้าพัก", studentName: "นักเรียน", studentPhone: "เบอร์นักเรียน", buyerName: "ผู้ซื้อ", buyerPhone: "เบอร์ผู้ซื้อ",
  recipient: "ผู้รับ", to: "ถึง", toEmail: "ถึงอีเมล", phone: "โทรศัพท์", email: "อีเมล", address: "ที่อยู่", addressLine: "ที่อยู่", subdistrict: "ตำบล/แขวง", district: "อำเภอ/เขต", province: "จังหวัด", postcode: "รหัสไปรษณีย์", country: "ประเทศ", website: "เว็บไซต์", lineId: "LINE ID",
  contactPerson: "ผู้ประสานงาน", creditTermDays: "เครดิต (วัน)", taxId: "เลขผู้เสียภาษี", taxIdCountry: "ประเทศของเลขภาษี", branchCode: "รหัสสาขา", branchName: "ชื่อสาขา", legalType: "ประเภทบุคคล", whtRecipient: "ประเภทผู้รับเงิน (หัก ณ ที่จ่าย)", whtAgent: "เป็นตัวแทนหักภาษี", groupIds: "กลุ่ม",
  serviceName: "บริการ", staffName: "พนักงาน/ช่าง", roomTypeName: "ประเภทห้อง", typeName: "ประเภทคิว", courseName: "คอร์ส", className: "รอบเรียน", assetName: "ของที่เช่า", tableName: "โต๊ะ", rewardName: "รางวัล", memberCode: "รหัสสมาชิก", boardName: "บอร์ด", orderCode: "ออเดอร์", orderNo: "ออเดอร์",
  position: "ตำแหน่ง", allergies: "แพ้ยา/อาหาร", segment: "กลุ่มลูกค้า", event: "เมื่อเกิดเหตุการณ์", eventName: "งาน", notifyTitle: "ข้อความแจ้งเตือน", notifyBody: "เนื้อหาแจ้งเตือน", lines: "รายการ", rows: "รายการ", items: "รายการ", steps: "ขั้น",
  accountId: "บัญชี", financeAccountId: "ช่องทางเงิน", sourceFinanceAccountId: "เงินออกจาก", fromId: "จาก", toId: "ไป", pettyId: "กล่องเงินสดย่อย", contactId: "ผู้ติดต่อ", documentId: "เอกสาร", productId: "สินค้า", itemId: "สินค้า", memberId: "สมาชิก", customerId: "ลูกค้า", appointmentId: "นัดหมาย", reservationId: "การจอง",
  cardId: "การ์ด", columnId: "คอลัมน์", boardId: "บอร์ด", dealId: "ดีล", expenseAccountId: "บัญชีค่าใช้จ่าย", incomeAccountId: "บัญชีรายได้", mergeId: "รวมจาก", keepId: "เก็บไว้", id: "รายการ",
  bankName: "ธนาคาร", bankCode: "ธนาคาร", bankBranch: "สาขาธนาคาร", accountNo: "เลขที่บัญชี", accountName: "ชื่อบัญชี", promptpayId: "พร้อมเพย์", accountCode: "รหัสบัญชี", openingDate: "วันที่ยกมา", vatMode: "วิธีคิด VAT", vatRateBp: "อัตรา VAT", whtRateBp: "อัตราหัก ณ ที่จ่าย", whtIncomeType: "ประเภทเงินได้",
  period: "งวด", tags: "ป้าย", status: "สถานะ", active: "เปิดใช้", enabled: "เปิดใช้", decision: "คำตัดสิน", url: "ลิงก์", fileName: "ไฟล์", files: "ไฟล์", month: "เดือน", currency: "สกุลเงิน", rate: "อัตรา", chequeNo: "เลขที่เช็ค", chequeDate: "วันที่บนเช็ค", cheque: "เช็ค", limits: "วงเงิน", book: "สมุด", approve: "อนุมัติพร้อมบันทึก",
};
const VALUE: Record<string, Record<string, string>> = {
  payType: { CASH: "เงินสด", TRANSFER: "โอน", PROMPTPAY: "พร้อมเพย์" },
  decision: { APPROVED: "อนุมัติ", REJECTED: "ไม่อนุมัติ" },
  vatMode: { EXCLUDE: "แยก VAT", INCLUDE: "รวม VAT", NONE: "ไม่มี VAT" },
  type: { PERCENT: "ลดเป็นเปอร์เซ็นต์", FIXED: "ลดเป็นจำนวนเงิน" },
  legalType: { COMPANY: "นิติบุคคล", PERSON: "บุคคลธรรมดา" },
};

const STR_MAX = 400;
const ROWS_MAX = 60;
const BLOB_MIN = 600; // สตริงยาวไม่มีช่องว่าง = ข้อมูลไฟล์

export type IdNames = ReadonlyMap<string, string>;
const isIdKey = (key: string) => key === "id" || /Ids?$/.test(key);
/** ช่องที่ลงท้าย Id แต่เป็นค่าที่คนพิมพ์ */
const NOT_ROW_ID = new Set(["taxId", "lineId", "promptpayId"]);

const labelOf = (key: string): string => LABEL[key] ?? (key.endsWith("Satang") ? key.slice(0, -6) : key);

function scalar(key: string, v: unknown, names: IdNames): string {
  if (v === null || v === undefined) return "(ล้างค่า)";
  if (typeof v === "boolean") return v ? "ใช่" : "ไม่";
  if (typeof v === "number") {
    if (key.endsWith("Satang")) return `${bahtText2(v)} บาท`;
    if (key.endsWith("Bp")) return `${(v / 100).toLocaleString("th-TH")}%`;
    if (key === "percent") return `${v}%`;
    if (key === "startMin") return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")} น.`;
    return v.toLocaleString("th-TH");
  }
  const s = String(v);
  if (isIdKey(key) && !NOT_ROW_ID.has(key) && s) return names.get(s) ?? (s.length >= 16 ? `ไม่พบในร้าน (รหัสลงท้าย ${s.slice(-6)})` : s);
  if (s === "") return "(ว่าง)";
  if (s.length > BLOB_MIN && !/\s/.test(s.slice(0, BLOB_MIN))) return `ข้อมูลไฟล์ (${s.length.toLocaleString("th-TH")} ตัวอักษร)`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))) return dayTh(new Date(`${s}T00:00:00+07:00`));
  const t = VALUE[key]?.[s] ?? s;
  return t.length > STR_MAX ? `${t.slice(0, STR_MAX)}… (ตัดไว้ อีก ${(t.length - STR_MAX).toLocaleString("th-TH")} ตัวอักษร)` : t;
}

/** แถวหนึ่งของรายการ → บรรทัดเดียว · บรรทัดขาย (จำนวน × ราคา) คิดยอดให้ */
function rowText(v: unknown, names: IdNames): string {
  if (!v || typeof v !== "object" || Array.isArray(v)) return scalar("", v, names);
  const o = v as Record<string, unknown>;
  const head = typeof o.name === "string" ? o.name : typeof o.description === "string" ? o.description : null;
  if (head && typeof o.qty === "number" && typeof o.unitPriceSatang === "number") {
    const rest = Object.entries(o).filter(([k, x]) => !["name", "description", "qty", "unitPriceSatang"].includes(k) && !INTERNAL.has(k) && x !== null && x !== undefined);
    return `${scalar("description", head, names)} · ${o.qty.toLocaleString("th-TH")} × ${bahtText2(o.unitPriceSatang)} = ${bahtText2(o.qty * o.unitPriceSatang)} บาท${rest.length ? ` · ${rest.map(([k, x]) => pair(k, x, names)).join(" · ")}` : ""}`;
  }
  return Object.entries(o)
    .filter(([k, x]) => !INTERNAL.has(k) && x !== undefined && x !== null)
    .map(([k, x]) => pair(k, x, names))
    .join(" · ");
}
const nested = (v: unknown, names: IdNames): string => (Array.isArray(v) ? v.slice(0, ROWS_MAX).map((x) => rowText(x, names)).join(", ") + (v.length > ROWS_MAX ? ` … อีก ${v.length - ROWS_MAX}` : "") : rowText(v, names));
const pair = (k: string, x: unknown, names: IdNames): string => `${labelOf(k)} ${x && typeof x === "object" ? `(${nested(x, names)})` : scalar(k, x, names)}`;

/** payload ของข้อเสนอเดี่ยว/ขั้น → ช่องที่จะบันทึก (kind ของทะเบียน op เก็บ {opId, input, params} · kind เขียนมือ = ทั้งก้อน) */
export function payloadFields(payload: unknown): Record<string, unknown> {
  const p = rec(payload);
  const fields = typeof p.opId === "string" ? { ...rec(p.params), ...rec(p.input) } : p;
  return Object.fromEntries(Object.entries(fields).filter(([k, v]) => !k.startsWith("_") && !INTERNAL.has(k) && v !== undefined));
}

/** ช่องทั้งหมด → บรรทัด (pure) · `skip` = ช่องที่ผู้เรียกแสดงเองแล้ว */
export function detailLines(fields: Record<string, unknown>, names: IdNames, skip: ReadonlySet<string> = new Set()): DetailLine[] {
  const out: DetailLine[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (skip.has(k) || INTERNAL.has(k)) continue;
    if (Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === "object")) {
      v.slice(0, ROWS_MAX).forEach((x, i) => out.push({ label: `${labelOf(k)} ${i + 1}`, value: rowText(x, names) }));
      if (v.length > ROWS_MAX) out.push({ label: labelOf(k), value: `ยังมีอีก ${v.length - ROWS_MAX} แถวที่ไม่ได้แสดง (ทั้งหมด ${v.length})` });
      const sale = v.map(rec);
      const adjusted = sale.some((x) => (typeof x.vatRateBp === "number" && x.vatRateBp > 0) || (typeof x.discountSatang === "number" && x.discountSatang > 0));
      if (sale.every((x) => typeof x.qty === "number" && typeof x.unitPriceSatang === "number")) out.push({ label: adjusted ? "รวมก่อนภาษีและส่วนลด" : "รวม", value: `${bahtText2(sale.reduce((s, x) => s + (x.qty as number) * (x.unitPriceSatang as number), 0))} บาท` });
      continue;
    }
    if (Array.isArray(v)) out.push({ label: labelOf(k), value: v.length ? v.slice(0, ROWS_MAX).map((x) => scalar(k, x, names)).join(", ") + (v.length > ROWS_MAX ? ` … อีก ${v.length - ROWS_MAX}` : "") : "(ว่าง)" });
    else out.push({ label: labelOf(k), value: v && typeof v === "object" ? rowText(v, names) || "(ว่าง)" : scalar(k, v, names) });
  }
  return out;
}

/** รหัสแถวทั้งหมดในก้อนข้อมูล (ทุกชั้น) */
function collectIds(v: unknown, key: string, out: Set<string>): void {
  if (typeof v === "string") {
    if (isIdKey(key) && !NOT_ROW_ID.has(key) && v.length >= 16 && v.length <= 64) out.add(v);
  } else if (Array.isArray(v)) for (const x of v) collectIds(x, key, out);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!INTERNAL.has(k)) collectIds(x, k, out);
}

const dayTh = (d: Date) => d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const timeTh = (d: Date) => d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

/** ชื่อของรหัสแถว **ในร้านนี้เท่านั้น** (ผูก tenantId ทุก query) — ไม่มีรหัส = ไม่ query · ตารางที่อ่านล้ม = ข้าม (แสดงเป็น "ไม่พบในร้าน") */
export async function idNamesOf(tenantId: string, ...values: unknown[]): Promise<Map<string, string>> {
  const ids = new Set<string>();
  for (const v of values) collectIds(v, "", ids);
  const out = new Map<string, string>();
  if (!tenantId || ids.size === 0) return out;
  const where = { tenantId, id: { in: [...ids] } };
  const take = async <T extends { id: string }>(rows: Promise<T[]>, text: (r: T) => string) => {
    for (const r of await rows.catch(() => [] as T[])) out.set(r.id, text(r));
  };
  const named = { id: true, name: true } as const;
  await Promise.all([
    take(prisma.customer.findMany({ where, select: named }), (r) => r.name ?? "สมาชิก"),
    take(prisma.invItem.findMany({ where, select: { ...named, sku: true } }), (r) => `${r.name} (${r.sku})`),
    take(prisma.businessUnit.findMany({ where, select: named }), (r) => r.name),
    take(prisma.appointment.findMany({ where, select: { id: true, customerName: true, startAt: true, service: { select: { name: true } } } }), (r) => `${r.customerName} · ${r.service.name} · ${dayTh(r.startAt)} ${timeTh(r.startAt)}`),
    take(prisma.hotelReservation.findMany({ where, select: { id: true, code: true, guestName: true, checkInDate: true, checkOutDate: true } }), (r) => `${r.code} · ${r.guestName} · ${dayTh(r.checkInDate)}–${dayTh(r.checkOutDate)}`),
    take(prisma.kanbanCard.findMany({ where, select: { id: true, title: true } }), (r) => r.title),
    take(prisma.kanbanColumn.findMany({ where, select: named }), (r) => r.name),
    take(prisma.kanbanBoard.findMany({ where, select: named }), (r) => r.name),
    take(prisma.crmContact.findMany({ where, select: named }), (r) => r.name),
    take(prisma.crmDeal.findMany({ where, select: { id: true, title: true } }), (r) => r.title),
    take(prisma.accountContact.findMany({ where, select: named }), (r) => r.name),
    take(prisma.accountContactGroup.findMany({ where, select: named }), (r) => r.name),
    take(prisma.accountProduct.findMany({ where, select: named }), (r) => r.name),
    take(prisma.accountFinance.findMany({ where, select: { ...named, bankName: true } }), (r) => `${r.name}${r.bankName ? ` (${r.bankName})` : ""}`),
    take(prisma.accountLedger.findMany({ where, select: { ...named, code: true } }), (r) => `${r.code} ${r.name}`),
    take(prisma.accountDocument.findMany({ where, select: { id: true, docNo: true } }), (r) => r.docNo ?? "ฉบับร่าง"),
  ]);
  return out;
}
