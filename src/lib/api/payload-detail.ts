// payload-detail.ts — "สิ่งที่จะลงมือจริง" ของข้อเสนอ/ขั้นของแผน เป็นบรรทัดไทย {label, value} ที่เซิร์ฟเวอร์อ่านจาก payload เอง (H2-R1 ข้อ 1–2)
//   ทำไม: `summary` ของขั้นแผนเป็นข้อความที่ AI เขียน — คนกดต้องเห็นค่าจริง (จำนวน · ยอด · ผู้รับ · รายการที่ถูกลบ) ไม่ใช่คำบอกเล่า
//   กติกา: ทุกช่องใน payload ต้องออกมา (ช่องที่ไม่รู้จัก = ใช้ชื่อช่องตรง ๆ) · ตัดเฉพาะช่องภายใน · ค่ายาว/แถวยาวตัดแล้วบอกว่าตัด ·
//   รหัสแถว = หาชื่อจากฐานในร้านเดียวกัน · ค้นตารางของช่องนั้นแล้วไม่มีจริง = "ไม่พบในร้าน" · ไม่ได้ค้น/ไม่มีตารางให้ค้น/ค้นล้ม = "ระบบอ่านชื่อไม่ได้" (H2-R2 S3 · H2-R3 ก1) ·
//   ทุกค่าและทุกชื่อผ่าน `cardText` (H2-R2 M1: ขึ้นบรรทัดเอง/สลับทิศตัวอักษรไม่ได้) · ค่าอิสระ (เหตุผล ชื่อ หมายเหตุ) อยู่ท้ายสุด ·
//   ผู้เรียกตัดสินเองว่าใครเห็น (คนที่กดยืนยันได้เท่านั้น)
import { cardText } from "@/lib/core/card-text";
import { prisma } from "@/lib/core/db";
import { staffLabel } from "@/lib/core/staff-name";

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
  firstName: "ชื่อ", lastName: "นามสกุล", nickname: "ชื่อเล่น", jobTitle: "ตำแหน่งงาน", birthDate: "วันเกิด", gender: "เพศ", fields: "ข้อมูลที่แก้", stageId: "ไปขั้น", ownerUserId: "ผู้ดูแล", userId: "ผู้ดูแล", assigneeUserId: "ผู้ดูแล", tierDefId: "ระดับสมาชิก", companyId: "บริษัท", parentCompanyId: "บริษัทแม่", pipelineId: "ขั้นตอนการขาย", homeUnitId: "สาขาประจำ", customerIds: "สมาชิก", userIds: "ผู้รับผิดชอบ", toColumnId: "ไปคอลัมน์", expectedCloseAt: "คาดว่าปิด", nextStep: "ขั้นถัดไป", add: "เพิ่ม", remove: "เอาออก", points: "แต้ม", mobile: "มือถือ",
  paymentId: "รายการชำระ", chequeId: "เช็ค", fileId: "ไฟล์", groupId: "ใบวางบิล/ใบรวมจ่าย", childDocId: "เอกสาร", tieOffSatang: "ยอดที่ตัดหนี้", salvageValueSatang: "ราคาซาก", usefulLifeMonths: "อายุใช้งาน (เดือน)", acquiredDate: "วันที่ได้มา", startDepDate: "เริ่มคิดค่าเสื่อม", assetAccountId: "บัญชีสินทรัพย์", accumAccountId: "บัญชีค่าเสื่อมสะสม", depositedAt: "วันที่นำฝาก", clearedDate: "วันที่เรียกเก็บได้", startMonth: "เดือนเริ่ม", months: "จำนวนเดือน", incomeAccountCode: "บัญชีรายได้", deferredAccountCode: "บัญชีรายได้รับล่วงหน้า", targetSatang: "ยอดเป้าหมาย", picks: "มัดจำ", depositId: "ใบมัดจำ",
  startDate: "เริ่ม", endDate: "ถึง", checkInDate: "เข้าพัก", checkOutDate: "ออก", customerName: "ลูกค้า", customerPhone: "เบอร์ลูกค้า", guestName: "ผู้เข้าพัก", guestPhone: "เบอร์ผู้เข้าพัก", studentName: "นักเรียน", studentPhone: "เบอร์นักเรียน", buyerName: "ผู้ซื้อ", buyerPhone: "เบอร์ผู้ซื้อ",
  recipient: "ผู้รับ", to: "ถึง", toEmail: "ถึงอีเมล", phone: "โทรศัพท์", email: "อีเมล", address: "ที่อยู่", addressLine: "ที่อยู่", subdistrict: "ตำบล/แขวง", district: "อำเภอ/เขต", province: "จังหวัด", postcode: "รหัสไปรษณีย์", country: "ประเทศ", website: "เว็บไซต์", lineId: "LINE ID",
  contactPerson: "ผู้ประสานงาน", creditTermDays: "เครดิต (วัน)", taxId: "เลขผู้เสียภาษี", taxIdCountry: "ประเทศของเลขภาษี", branchCode: "รหัสสาขา", branchName: "ชื่อสาขา", legalType: "ประเภทบุคคล", whtRecipient: "ประเภทผู้รับเงิน (หัก ณ ที่จ่าย)", whtAgent: "เป็นตัวแทนหักภาษี", groupIds: "กลุ่ม",
  serviceName: "บริการ", staffName: "พนักงาน/ช่าง", roomTypeName: "ประเภทห้อง", typeName: "ประเภทคิว", courseName: "คอร์ส", className: "รอบเรียน", assetName: "ของที่เช่า", tableName: "โต๊ะ", rewardName: "รางวัล", memberCode: "รหัสสมาชิก", boardName: "บอร์ด", orderCode: "ออเดอร์", orderNo: "ออเดอร์",
  position: "ตำแหน่ง", allergies: "แพ้ยา/อาหาร", segment: "กลุ่มลูกค้า", event: "เมื่อเกิดเหตุการณ์", eventName: "งาน", notifyTitle: "ข้อความแจ้งเตือน", notifyBody: "เนื้อหาแจ้งเตือน", lines: "รายการ", rows: "รายการ", items: "รายการ", steps: "ขั้น",
  accountId: "บัญชี", financeAccountId: "ช่องทางเงิน", sourceFinanceAccountId: "เงินออกจาก", fromId: "จาก", toId: "ไป", pettyId: "กล่องเงินสดย่อย", contactId: "ผู้ติดต่อ", documentId: "เอกสาร", docIds: "เอกสาร", sourceDocId: "เอกสารต้นทาง", productId: "สินค้า", itemId: "สินค้า", memberId: "สมาชิก", customerId: "ลูกค้า", appointmentId: "นัดหมาย", reservationId: "การจอง",
  // H2-R3 (ก1) ▸ รหัสใน path ของ op ใช้ชื่อช่องที่บอกชนิดแถว (ไม่ใช่ `id` ลอย ๆ) ◂
  activityId: "กิจกรรม", recordId: "ระเบียน", commissionId: "ค่าคอมมิชชัน", enrollmentId: "การติดตาม", sequenceId: "ลำดับติดตาม", segmentId: "กลุ่มลูกค้า", campaignId: "แคมเปญ", couponId: "คูปอง", voucherId: "Voucher", templateId: "แบบ", journeyId: "งานอัตโนมัติ (journey)", reviewId: "รีวิว", rewardId: "รางวัล", redemptionId: "รายการแลก", tierId: "ระดับสมาชิก", ruleId: "กฎ", referralId: "การแนะนำเพื่อน", linkId: "ลิงก์", sectionId: "หมวดข้อมูล", fieldId: "ช่องข้อมูล", eventId: "รายการแสตมป์", pairId: "คู่ที่ซ้ำ", identityId: "บัญชีแชท", objectKey: "วัตถุ", teamId: "ทีม",
  outcome: "ผลลัพธ์", priceMode: "วิธีคิด VAT", template: "แม่แบบ", mode: "วิธี", openingSatang: "ยอดยกมา", asDraft: "บันทึกเป็นร่าง", findingId: "ข้อค้นพบ",
  statementId: "รายการเดินบัญชี", statementLineId: "แถวรายการเดินบัญชี", aliasId: "ชื่อผู้โอนที่จำไว้", assetId: "สินทรัพย์", journalId: "ใบสำคัญ", journalLineId: "บรรทัดสมุดรายวัน", chartId: "บัญชี", paymentRequestId: "คำขอชำระ", goodsReceiptId: "ใบรับสินค้า", purchaseOrderId: "ใบสั่งซื้อ", stockDocumentId: "เอกสารสต็อก", deferralId: "รายได้รับล่วงหน้า", importId: "ไฟล์นำเข้า", paymentFileId: "ไฟล์รายการโอน", recurringId: "เอกสารประจำ", certId: "หนังสือรับรองหัก ณ ที่จ่าย", creditId: "50 ทวิ ที่ได้รับ", recoveryId: "หนี้สูญที่ได้รับคืน", productUnitId: "หน่วยนับ", attId: "ไฟล์แนบ",
  cardId: "การ์ด", columnId: "คอลัมน์", boardId: "บอร์ด", dealId: "ดีล", expenseAccountId: "บัญชีค่าใช้จ่าย", incomeAccountId: "บัญชีรายได้", mergeId: "รวมจาก", keepId: "เก็บไว้", id: "รายการ",
  bankName: "ธนาคาร", bankCode: "ธนาคาร", bankBranch: "สาขาธนาคาร", accountNo: "เลขที่บัญชี", accountName: "ชื่อบัญชี", promptpayId: "พร้อมเพย์", accountCode: "รหัสบัญชี", openingDate: "วันที่ยกมา", vatMode: "วิธีคิด VAT", vatRateBp: "อัตรา VAT", whtRateBp: "อัตราหัก ณ ที่จ่าย", whtIncomeType: "ประเภทเงินได้",
  period: "งวด", tags: "ป้าย", status: "สถานะ", active: "เปิดใช้", enabled: "เปิดใช้", decision: "คำตัดสิน", url: "ลิงก์", fileName: "ไฟล์", files: "ไฟล์", month: "เดือน", currency: "สกุลเงิน", rate: "อัตรา", chequeNo: "เลขที่เช็ค", chequeDate: "วันที่บนเช็ค", cheque: "เช็ค", limits: "วงเงิน", book: "สมุด", approve: "อนุมัติพร้อมบันทึก",
};
const VALUE: Record<string, Record<string, string>> = {
  payType: { CASH: "เงินสด", TRANSFER: "โอน", PROMPTPAY: "พร้อมเพย์" },
  decision: { APPROVED: "อนุมัติ", REJECTED: "ไม่อนุมัติ", APPROVE: "อนุมัติ", REJECT: "ตีกลับ" },
  priceMode: { EXCL_VAT: "ราคาก่อน VAT", INCL_VAT: "ราคารวม VAT", NO_VAT: "ไม่มี VAT" },
  vatMode: { EXCLUDE: "แยก VAT", INCLUDE: "รวม VAT", NONE: "ไม่มี VAT" },
  type: { PERCENT: "ลดเป็นเปอร์เซ็นต์", FIXED: "ลดเป็นจำนวนเงิน", COST_ADJUSTMENT: "ปรับต้นทุน", GOODS_ISSUE: "เบิกสินค้า", GOODS_ISSUE_RETURN: "คืนสินค้าที่เบิก", CASH: "เงินสด", BANK: "บัญชีธนาคาร", E_WALLET: "กระเป๋าเงิน", PETTY_CASH: "เงินสดย่อย" },
  mode: { SELL: "ขาย", WRITE_OFF: "ตัดจำหน่าย (ไม่มีเงินรับ)" },
  legalType: { COMPANY: "นิติบุคคล", PERSON: "บุคคลธรรมดา" },
};

const STR_MAX = 400;
const ROWS_MAX = 60;
const BLOB_MIN = 600; // สตริงยาวไม่มีช่องว่าง = ข้อมูลไฟล์

/** แถวที่การมองเห็นขึ้นกับคน: ชื่อของรหัสหนึ่งแสดงได้เมื่อคนที่ถามมองเห็น "แถวที่กำกับ" (ตัวเอง หรือลูกค้า/ดีลที่แถวนั้นสังกัด) */
export type GuardKind = "CONTACT" | "COMPANY" | "DEAL" | "ACTIVITY" | "RECORD" | "COMMISSION" | "CUSTOMER" | "SEGMENT" | "ACC_CONTACT" | "ACC_DOC";
export type RowGuard = { kind: GuardKind; id: string };

/** ชื่อของรหัสแถว + จำว่า **ช่องไหนถูกค้นในตารางของมันจริง** (ช่องที่ไม่ได้ค้น ห้ามบอกว่า "ไม่พบ") */
export class IdNameMap extends Map<string, string> {
  /** ช่อง (ชื่อคีย์) ที่ค้นครบทุกตารางของช่องนั้นในกลุ่มที่อนุญาต และไม่มีตารางไหนอ่านล้ม */
  readonly searched = new Set<string>();
  /** รหัส → แถวที่กำกับการมองเห็น (ผู้เรียกฝั่ง CRM/สมาชิกกรองตามคนที่ถาม) */
  readonly guards = new Map<string, RowGuard>();
  /** รหัส → ช่องที่ตารางซึ่งพบแถวนี้รับ (`TABLES.keys`) — รหัสเดียวกันถูกใส่หลายช่องได้ แต่ชื่อเป็นของช่องที่ตรงชนิดเท่านั้น */
  readonly fields = new Map<string, RegExp[]>();
  /** true = บรรทัดรายละเอียดและ `missingIds` ใช้ชื่อเฉพาะช่องที่ตรงชนิด (ผู้เรียกเปิดเอง — ตอนนี้ CRM) */
  bound = false;
  /** ชื่อของรหัสนี้ **ในฐานะค่าของช่อง `key`**: แถวที่พบเป็นคนละชนิดกับช่อง (เช่นรหัสลูกค้าในช่องขั้น) = undefined · `id` = ไม่รู้ชนิด */
  nameFor(key: string, id: string): string | undefined {
    return key === "id" || this.fields.get(id)?.some((f) => f.test(key)) ? this.get(id) : undefined;
  }
  /** ตัดชื่อที่คนที่ถามมองไม่เห็น — ช่องยังนับว่า "ค้นแล้ว" ⇒ แสดงเหมือนไม่มีแถวนั้น (ไม่บอกว่ามีอยู่) */
  hide(ids: Iterable<string>): void {
    for (const id of ids) this.delete(id);
  }
}
export type IdNames = ReadonlyMap<string, string>;
const isIdKey = (key: string) => key === "id" || /Ids?$/.test(key);
/** ช่องที่ลงท้าย Id แต่เป็นค่าที่คนพิมพ์ */
const NOT_ROW_ID = new Set(["taxId", "lineId", "promptpayId"]);

const labelOf = (key: string): string => LABEL[key] ?? cardText(key.endsWith("Satang") ? key.slice(0, -6) : key);

const nameIn = (names: IdNames, key: string, id: string): string | undefined => (names instanceof IdNameMap && names.bound ? names.nameFor(key, id) : names.get(id));

/** รหัสที่ไม่มีชื่อ */
function missingName(key: string, id: string, names: IdNames): string {
  const n = names instanceof IdNameMap ? names : null;
  return `${n?.searched.has(key) ? "ไม่พบในร้าน" : "ระบบอ่านชื่อไม่ได้"} (รหัสลงท้าย ${cardText(id.slice(-6))})`;
}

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
  const raw = String(v);
  if (isIdKey(key) && !NOT_ROW_ID.has(key) && raw) return nameIn(names, key, raw) ?? (raw.length >= 16 ? missingName(key, raw, names) : cardText(raw));
  if (raw.length > BLOB_MIN && !/\s/.test(raw.slice(0, BLOB_MIN))) return `ข้อมูลไฟล์ (${raw.length.toLocaleString("th-TH")} ตัวอักษร)`;
  const s = cardText(raw.slice(0, STR_MAX * 4));
  if (s === "") return "(ว่าง)";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))) return dayTh(new Date(`${s}T00:00:00+07:00`));
  const t = VALUE[key]?.[s] ?? s;
  return t.length > STR_MAX || raw.length > STR_MAX * 4 ? `${t.slice(0, STR_MAX)}… (ตัดไว้ อีก ${((raw.length > STR_MAX * 4 ? raw.length : t.length) - STR_MAX).toLocaleString("th-TH")} ตัวอักษร)` : t;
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

/** ค่าอิสระที่ผู้เรียกพิมพ์ได้ทุกอย่าง — แสดงหลังช่องอื่นเสมอ (ไม่ให้ข้อความยาวดันค่าจริงลงไป) */
const FREE_TEXT = new Set(["name", "nameEn", "firstName", "lastName", "nickname", "title", "subject", "reason", "note", "notes", "memo", "body", "detail", "description", "text"]);

/** ช่องทั้งหมด → บรรทัด (pure) · `skip` = ช่องที่ผู้เรียกแสดงเองแล้ว */
export function detailLines(fields: Record<string, unknown>, names: IdNames, skip: ReadonlySet<string> = new Set()): DetailLine[] {
  const out: DetailLine[] = [];
  const entries = Object.entries(fields);
  for (const [k, v] of [...entries.filter(([k]) => !FREE_TEXT.has(k)), ...entries.filter(([k]) => FREE_TEXT.has(k))]) {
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

/** รหัสแถวทั้งหมดในก้อนข้อมูล (ทุกชั้น) + ช่องที่พบ */
function collectIds(v: unknown, key: string, out: Map<string, Set<string>>): void {
  if (typeof v === "string") {
    if (isIdKey(key) && !NOT_ROW_ID.has(key) && v.length >= 16 && v.length <= 64) out.set(v, (out.get(v) ?? new Set()).add(key));
  } else if (Array.isArray(v)) for (const x of v) collectIds(x, key, out);
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (!INTERNAL.has(k)) collectIds(x, k, out);
}

/** รหัสในก้อนนี้ที่ค้นตารางของช่องนั้นแล้วไม่ได้ชื่อ (ไม่มีจริง หรือคนที่กรองไว้มองไม่เห็น — แยกไม่ออกโดยตั้งใจ) */
export function missingIds(names: IdNameMap, value: unknown): string[] {
  const ids = new Map<string, Set<string>>();
  collectIds(value, "", ids);
  return [...ids].filter(([id, keys]) => [...keys].some((k) => names.searched.has(k) && nameIn(names, k, id) === undefined)).map(([id]) => id);
}

const dayTh = (d: Date) => d.toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const timeTh = (d: Date) => d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });

type Where = { tenantId: string; id: { in: string[] }; systemId?: string };
type Named = { id: string; text: string; guard?: RowGuard };
const named = { id: true, name: true } as const;
const docSel = { select: { id: true, docNo: true, contact: { select: { name: true } } } } as const;
const docText = (d: { docNo: string | null; contact: { name: string } | null }) => `${d.docNo ?? "ฉบับร่าง"}${d.contact ? ` · ${d.contact.name}` : ""}`;

/** กลุ่มของตาราง — ผู้เรียกค้นเฉพาะกลุ่มที่งานของตัวเองชี้ไปได้ และกรองการมองเห็นได้ · `org` = คน/สาขา/คลังของร้าน */
export type NameArea = "shop" | "org" | "customer" | "member" | "crm" | "account" | "kanban";
/**
 * ตารางที่ค้นชื่อได้ — `keys` = ช่องที่รหัสชี้มาตารางนี้ (แหล่งเดียวของ "ค้นแล้ว" · ช่องที่ไม่ตรงสักตาราง = "ระบบอ่านชื่อไม่ได้")
 *   ทุก query ผูก tenantId · กลุ่มที่ผูกระบบ (account = สมุดเดียว) กรอง systemId เพิ่ม · ช่อง `id` (ไม่รู้ชนิด) ค้นทุกตารางแต่ไม่นับว่า "ค้นแล้ว" ·
 *   แถวที่การมองเห็นขึ้นกับคน คืน `guard` มาด้วย
 */
const TABLES: { area: NameArea; keys: RegExp; read: (where: Where) => Promise<Named[]> }[] = [
  { area: "customer", keys: /^(customerIds?|memberIds?|mergeId|keepId)$/, read: async (where) => (await prisma.customer.findMany({ where, select: { ...named, firstName: true, lastName: true, memberCode: true } })).map((r) => ({ id: r.id, text: r.name || [r.firstName, r.lastName].filter(Boolean).join(" ") || r.memberCode || "สมาชิก", guard: { kind: "CUSTOMER" as const, id: r.id } })) },
  { area: "shop", keys: /^(itemIds?|invItemId|productIds?)$/, read: async (where) => (await prisma.invItem.findMany({ where, select: { ...named, sku: true } })).map((r) => ({ id: r.id, text: `${r.name} (${r.sku})` })) },
  { area: "org", keys: /^(fromLocationId|toLocationId|locationId)$/, read: async (where) => (await prisma.invLocation.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "org", keys: /^(unitIds?|homeUnitId)$/, read: async (where) => (await prisma.businessUnit.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "shop", keys: /^appointmentId$/, read: async (where) => (await prisma.appointment.findMany({ where, select: { id: true, customerName: true, startAt: true, service: { select: { name: true } } } })).map((r) => ({ id: r.id, text: `${r.customerName} · ${r.service.name} · ${dayTh(r.startAt)} ${timeTh(r.startAt)}` })) },
  { area: "shop", keys: /^reservationId$/, read: async (where) => (await prisma.hotelReservation.findMany({ where, select: { id: true, code: true, guestName: true, checkInDate: true, checkOutDate: true } })).map((r) => ({ id: r.id, text: `${r.code} · ${r.guestName} · ${dayTh(r.checkInDate)}–${dayTh(r.checkOutDate)}` })) },
  { area: "kanban", keys: /^cardIds?$/, read: async (where) => (await prisma.kanbanCard.findMany({ where, select: { id: true, title: true } })).map((r) => ({ id: r.id, text: r.title })) },
  { area: "kanban", keys: /^(columnId|toColumnId|fromColumnId)$/, read: async (where) => (await prisma.kanbanColumn.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "kanban", keys: /^boardIds?$/, read: async (where) => (await prisma.kanbanBoard.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "crm", keys: /^(contactIds?|mergeId|keepId)$/, read: async (where) => (await prisma.crmContact.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name, guard: { kind: "CONTACT" as const, id: r.id } })) },
  { area: "crm", keys: /^dealIds?$/, read: async (where) => (await prisma.crmDeal.findMany({ where, select: { id: true, title: true } })).map((r) => ({ id: r.id, text: r.title, guard: { kind: "DEAL" as const, id: r.id } })) },
  { area: "crm", keys: /^(stageIds?|toStageId)$/, read: async (where) => (await prisma.crmStage.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "crm", keys: /^pipelineId$/, read: async (where) => (await prisma.crmPipeline.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "crm", keys: /^(companyId|parentCompanyId)$/, read: async (where) => (await prisma.crmCompany.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name, guard: { kind: "COMPANY" as const, id: r.id } })) },
  { area: "crm", keys: /^sequenceId$/, read: async (where) => (await prisma.crmSequence.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  // H2-R3 (ก1) ▸ แถวอื่นของ CRM/สมาชิกที่ {id} ของคำสั่งชี้ ◂
  { area: "crm", keys: /^activityId$/, read: async (where) => (await prisma.crmActivity.findMany({ where, select: { id: true, title: true } })).map((r) => ({ id: r.id, text: r.title, guard: { kind: "ACTIVITY" as const, id: r.id } })) },
  { area: "crm", keys: /^recordId$/, read: async (where) => (await prisma.customRecord.findMany({ where, select: { id: true, title: true } })).map((r) => ({ id: r.id, text: r.title, guard: { kind: "RECORD" as const, id: r.id } })) },
  {
    area: "crm", keys: /^enrollmentId$/, // ไม่มี systemId ของตัวเอง — ระบบอยู่ที่ลำดับ
    read: async ({ tenantId, id, systemId }) => (await prisma.crmSequenceEnrollment.findMany({ where: { tenantId, id, ...(systemId ? { sequence: { systemId } } : {}) }, select: { id: true, contactId: true, sequence: { select: { name: true } }, contact: { select: { name: true } } } })).map((r) => ({ id: r.id, text: `${r.contact.name} ในลำดับ "${r.sequence.name}"`, guard: { kind: "CONTACT" as const, id: r.contactId } })),
  },
  { area: "crm", keys: /^commissionId$/, read: async (where) => (await prisma.crmCommission.findMany({ where, select: { id: true, dealId: true, amountSatang: true, periodKey: true } })).map((r) => ({ id: r.id, text: `ยอดค่าคอมมิชชัน ${bahtText2(Number(r.amountSatang))} บาท งวด ${r.periodKey}`, guard: { kind: "COMMISSION" as const, id: r.dealId } })) },
  { area: "member", keys: /^segmentId$/, read: async (where) => (await prisma.memberSegment.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name, guard: { kind: "SEGMENT" as const, id: r.id } })) },
  { area: "member", keys: /^campaignId$/, read: async ({ tenantId, id }) => (await prisma.mktCampaign.findMany({ where: { tenantId, id }, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "member", keys: /^couponId$/, read: async (where) => (await prisma.coupon.findMany({ where, select: { ...named, code: true, perMemberCode: true } })).map((r) => ({ id: r.id, text: r.perMemberCode ? r.name : `${r.name} (${r.code})` })) },
  { area: "member", keys: /^voucherId$/, read: async (where) => (await prisma.voucher.findMany({ where, select: { id: true, customerId: true, kind: true, value: true, expiresAt: true, template: { select: { name: true } }, customer: { select: { name: true } } } })).map((r) => ({ id: r.id, text: `Voucher${r.template ? ` "${r.template.name}"` : ""}${r.kind === "FIXED" ? ` มูลค่า ${bahtText2(r.value)} บาท` : ""} ของ ${r.customer.name ?? "สมาชิก"} · หมดอายุ ${dayTh(r.expiresAt)}`, guard: { kind: "CUSTOMER" as const, id: r.customerId } })) },
  { area: "member", keys: /^templateId$/, read: async (where) => (await prisma.voucherTemplate.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "member", keys: /^journeyId$/, read: async ({ tenantId, id, systemId }) => (await prisma.automationRule.findMany({ where: { tenantId, id, scope: "MEMBER_JOURNEY", ...(systemId ? { memberSystemId: systemId } : {}) }, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "member", keys: /^reviewId$/, read: async (where) => (await prisma.memberReview.findMany({ where, select: { id: true, customerId: true, rating: true, createdAt: true, customer: { select: { name: true } } } })).map((r) => ({ id: r.id, text: `${r.rating} ดาว จาก ${r.customer.name ?? "สมาชิก"} · ${dayTh(r.createdAt)}`, guard: { kind: "CUSTOMER" as const, id: r.customerId } })) },
  { area: "member", keys: /^rewardId$/, read: async (where) => (await prisma.reward.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "member", keys: /^(tierDefId|tierId)$/, read: async (where) => (await prisma.memberTierDef.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  // คนในร้าน: เฉพาะสมาชิกของร้านนี้ (ไม่ใช่ผู้ใช้ทั้งระบบ)
  { area: "org", keys: /^(userIds?|ownerUserId|assigneeUserId|ownerId)$/, read: async (where) => (await prisma.membership.findMany({ where: { tenantId: where.tenantId, userId: where.id }, select: { userId: true, user: { select: { name: true } } } })).map((r) => ({ id: r.userId, text: staffLabel(r.userId, r.user.name) })) },
  { area: "account", keys: /^(contactIds?|mergeId|keepId)$/, read: async (where) => (await prisma.accountContact.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name, guard: { kind: "ACC_CONTACT" as const, id: r.id } })) },
  { area: "account", keys: /^groupIds$/, read: async (where) => (await prisma.accountContactGroup.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "account", keys: /^(productIds?|itemId)$/, read: async (where) => (await prisma.accountProduct.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "account", keys: /^(unitId|productUnitId)$/, read: async (where) => (await prisma.accountUnit.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
  { area: "account", keys: /^(financeAccountId|sourceFinanceAccountId|bankFinanceId|financeId|fromId|toId|pettyId)$/, read: async (where) => (await prisma.accountFinance.findMany({ where, select: { ...named, bankName: true } })).map((r) => ({ id: r.id, text: `${r.name}${r.bankName ? ` (${r.bankName})` : ""}` })) },
  { area: "account", keys: /^(accountId|chartId|(?!finance|sourceFinance)\w+AccountId)$/, read: async (where) => (await prisma.accountLedger.findMany({ where, select: { ...named, code: true } })).map((r) => ({ id: r.id, text: `${r.code} ${r.name}` })) },
  { area: "account", keys: /^(documentIds?|docIds|sourceDocumentId|sourceDocId|depositId|childDocId|childIds|groupId|goodsReceiptId|purchaseOrderId|stockDocumentId)$/, read: async (where) => (await prisma.accountDocument.findMany({ where, ...docSel })).map((r) => ({ id: r.id, text: docText(r), guard: { kind: "ACC_DOC" as const, id: r.id } })) },
  // H2-R2 (S3) ▸ ของบัญชีที่อ้างด้วยรหัส: เลขที่ + ยอด + คู่ค้า ◂
  {
    area: "account", keys: /^paymentIds?$/,
    read: async (where) => (await prisma.accountDocumentPayment.findMany({ where, select: { id: true, amount: true, whtAmountSatang: true, paidAt: true, document: docSel } })).map((r) => ({ id: r.id, text: `${docText(r.document)} · ${bahtText2(r.amount)} บาท${r.whtAmountSatang ? ` (+ หัก ณ ที่จ่าย ${bahtText2(r.whtAmountSatang)})` : ""} · ${dayTh(r.paidAt)}`, guard: { kind: "ACC_DOC" as const, id: r.document.id } })),
  },
  { area: "account", keys: /^chequeId$/, read: async (where) => (await prisma.accountCheque.findMany({ where, select: { id: true, chequeNo: true, bankName: true, amount: true, chequeDate: true } })).map((r) => ({ id: r.id, text: `เช็คเลขที่ ${r.chequeNo} · ${r.bankName} · ${bahtText2(r.amount)} บาท · ${dayTh(r.chequeDate)}` })) },
  { area: "account", keys: /^(paymentRequestId|requestId)$/, read: async (where) => (await prisma.accountPaymentRequest.findMany({ where, select: { id: true, amountSatang: true, document: docSel } })).map((r) => ({ id: r.id, text: `คำขอชำระของ ${docText(r.document)} · ${bahtText2(r.amountSatang)} บาท`, guard: { kind: "ACC_DOC" as const, id: r.document.id } })) },
  { area: "account", keys: /^assetId$/, read: async (where) => (await prisma.accountFixedAsset.findMany({ where, select: { ...named, code: true, cost: true } })).map((r) => ({ id: r.id, text: `${r.code} ${r.name} · ราคาทุน ${bahtText2(r.cost)} บาท` })) },
  { area: "account", keys: /^(fileIds?|attachmentIds?)$/, read: async (where) => (await prisma.accountAttachment.findMany({ where, select: { id: true, fileName: true } })).map((r) => ({ id: r.id, text: r.fileName })) },
  { area: "account", keys: /^(lineIds|statementLineId)$/, read: async (where) => (await prisma.accountBankStatementLine.findMany({ where, select: { id: true, description: true, amountSatang: true, txDate: true } })).map((r) => ({ id: r.id, text: `${r.description} · ${r.amountSatang < 0 ? "เงินออก" : "เงินเข้า"} ${bahtText2(Math.abs(r.amountSatang))} บาท · ${dayTh(r.txDate)}` })) },
  { area: "account", keys: /^deferralId$/, read: async (where) => (await prisma.accountDeferral.findMany({ where, select: { id: true, description: true, totalSatang: true } })).map((r) => ({ id: r.id, text: `${r.description} · ${bahtText2(r.totalSatang)} บาท` })) },
  { area: "account", keys: /^importId$/, read: async (where) => (await prisma.accountMarketplaceImport.findMany({ where, select: { id: true, platform: true, fileName: true } })).map((r) => ({ id: r.id, text: `${r.platform} · ${r.fileName}` })) },
  { area: "account", keys: /^paymentFileId$/, read: async (where) => (await prisma.accountPaymentFile.findMany({ where, select: { id: true, batchNo: true, totalSatang: true } })).map((r) => ({ id: r.id, text: `ไฟล์โอน ${r.batchNo} · ${bahtText2(r.totalSatang)} บาท` })) },
  // H2-R3 (ก1) ▸ statement · ชื่อผู้โอนที่จำไว้ · ใบสำคัญ ◂
  { area: "account", keys: /^statementId$/, read: async (where) => (await prisma.accountBankStatement.findMany({ where, select: { id: true, fileName: true, periodKey: true } })).map((r) => ({ id: r.id, text: `${r.fileName} · งวด ${r.periodKey}` })) },
  { area: "account", keys: /^aliasId$/, read: async (where) => (await prisma.accountBankContactAlias.findMany({ where, select: { id: true, alias: true } })).map((r) => ({ id: r.id, text: r.alias })) },
  { area: "account", keys: /^journalId$/, read: async (where) => (await prisma.accountJournalEntry.findMany({ where, select: { id: true, docNo: true, memo: true, date: true } })).map((r) => ({ id: r.id, text: `${r.docNo}${r.memo ? ` · ${r.memo}` : ""} · ${dayTh(r.date)}` })) },
  { area: "account", keys: /^(ruleId|recurringId)$/, read: async (where) => (await prisma.accountRecurringRule.findMany({ where, select: named })).map((r) => ({ id: r.id, text: r.name })) },
];

/** ชื่อของรหัสแถว **ในร้านนี้เท่านั้น** (ผูก tenantId ทุก query) — ไม่มีรหัส = ไม่ query · ค้นเฉพาะตารางที่ช่องนั้นชี้ไปได้ */
export async function idNamesOf(tenantId: string, ...values: unknown[]): Promise<IdNameMap> {
  return idNamesWithin(tenantId, null, {}, ...values);
}

/**
 * เหมือน `idNamesOf` แต่ค้นเฉพาะกลุ่มตารางที่ระบุ (null = ทุกกลุ่ม) · `systems` = กลุ่มที่ผูกระบบ (สมุด/ระบบ CRM/ระบบสมาชิก) ค้นเฉพาะแถวของระบบนั้น
 */
export async function idNamesWithin(tenantId: string, areas: readonly NameArea[] | null, systems: Partial<Record<NameArea, string>>, ...values: unknown[]): Promise<IdNameMap> {
  const ids = new Map<string, Set<string>>();
  for (const v of values) collectIds(v, "", ids);
  const out = new IdNameMap();
  if (!tenantId || ids.size === 0) return out;
  const tables = TABLES.filter((t) => !areas || areas.includes(t.area));
  const keys = new Set([...ids.values()].flatMap((k) => [...k]));
  const failed = new Set<string>();
  await Promise.all(
    tables.map(async (t) => {
      const want = [...ids].filter(([, ks]) => [...ks].some((k) => k === "id" || t.keys.test(k))).map(([id]) => id);
      if (want.length === 0) return;
      const systemId = systems[t.area];
      try {
        for (const r of await t.read({ tenantId, id: { in: want }, ...(systemId ? { systemId } : {}) })) {
          out.set(r.id, cardText(r.text));
          if (r.guard) out.guards.set(r.id, r.guard);
          out.fields.set(r.id, [...(out.fields.get(r.id) ?? []), t.keys]);
        }
      } catch {
        for (const k of keys) if (t.keys.test(k)) failed.add(k);
      }
    }),
  );
  for (const k of keys) if (k !== "id" && !failed.has(k) && tables.some((t) => t.keys.test(k))) out.searched.add(k);
  return out;
}
