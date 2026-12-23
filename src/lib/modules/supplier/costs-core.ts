// ─────────────────────────────────────────────────────────────
// supplier/costs-core.ts — ต้นทุนของสินค้าผู้ให้บริการ: ตัวคิดล้วน · ฐาน % · สิทธิ์แคบ · zod · ชนิด · ข้อความ · RUN TRIPS S1.1 a2
// ใบ ledger/trips-briefs/S1.1-current.md §2 §3 · สัญญาข้อสอบ ledger/wo-notes/trips-S1.1a2-oracle.md · ⚖️ OQ283 (Q10–Q15 ค่าแนะนำ)
// 🔴 บริสุทธิ์ล้วน: ซิงก์ · ไม่แตะฐาน · ไม่ import db/prisma/rbac/settings/audit/node:* · ห้าม import โมดูล trips (CC :106) · ไม่แก้อินพุต
// 🔴 เงินเป็นจำนวนเต็มหน่วยย่อยของสกุลสินค้า · คิด % ด้วย BigInt ปัดครึ่งขึ้น "ต่อหน่วย" (ผู้เรียก × จำนวนเอง)
// 🔴 วันเดินทาง = สตริง YYYY-MM-DD (TripDeparture.localDate) · เทียบสตริงเท่านั้น (ห้าม new Date ตอนเทียบ — ไม่ขึ้นกับเขตเวลาเครื่อง)
// ─────────────────────────────────────────────────────────────
import { z } from "zod";

// ═══════════════ ชุดค่า/ขอบ (ตรงกับ CHECK ของ TripSupplierCost) ═══════════════
export const SUPPLIER_COST_MODES = ["NET", "PCT_OF_RETAIL"] as const;
export type SupplierCostMode = (typeof SUPPLIER_COST_MODES)[number];
export const SUPPLIER_COST_LIMITS = { rowsMax: 200, valueMinorMax: 1_000_000_000, bpMax: 10_000, /** S1.1c m4: ปีเดินทาง (ค.ศ.) ไกลสุด = ปีปัจจุบัน + ค่านี้ (จับปี พ.ศ. ที่กรอกผิด) */ yearsAhead: 10 } as const;
const BP = 10_000;

// ═══════════════ ปัดเงิน (สำเนา trips/money-math.ts mulDivHalfUp · ห้าม import trips) ═══════════════
const ZERO = BigInt(0);
const TWO = BigInt(2);
/** round(a × b / c) ปัดครึ่งออกจากศูนย์ · BigInt (ไม่เพี้ยนที่ค่าใหญ่) · อินพุตต้องเป็นจำนวนเต็มปลอดภัย */
export function mulDivHalfUp(a: number, b: number, c: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || !Number.isSafeInteger(c)) throw new RangeError("[supplier-costs] ต้องเป็นจำนวนเต็ม");
  const num = BigInt(a) * BigInt(b);
  const den = BigInt(c);
  if (den === ZERO) throw new RangeError("[supplier-costs] หารด้วยศูนย์");
  const neg = num < ZERO !== den < ZERO;
  const x = num < ZERO ? -num : num;
  const y = den < ZERO ? -den : den;
  const q = (TWO * x + y) / (TWO * y);
  const n = Number(neg ? -q : q);
  if (!Number.isSafeInteger(n)) throw new RangeError("[supplier-costs] ผลลัพธ์ใหญ่เกิน");
  return n;
}

// ═══════════════ วัน (YMD) ═══════════════
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
/** สตริง YYYY-MM-DD ที่เป็นวันมีจริง (ตรวจด้วย UTC — ไม่ขึ้นกับเขตเวลาเครื่อง) */
export function isYmd(s: unknown): s is string {
  if (typeof s !== "string" || !YMD_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** S1.1c m4: ปี ค.ศ. สูงสุดของช่วงวันเดินทาง — จอได้ค่านี้จาก SupplierCostsView.travelYearMax (ไม่มีค่าคงที่ที่สอง) */
export const supplierCostYearMax = (now: Date): number => now.getUTCFullYear() + SUPPLIER_COST_LIMITS.yearsAhead;
const yearOver = (ymd: string | null, max: number): boolean => ymd !== null && Number(ymd.slice(0, 4)) > max;

// ═══════════════ แถว (DTO = อินพุตของตัวคิด) ═══════════════
/** แถวต้นทุนที่จอ/S1.2 เห็น — ไม่มี bp ต้นทุน (valueBp อยู่ในฐานเท่านั้น · ข้อพบ 9) */
export type SupplierCostRowDTO = {
  id: string;
  optionId: string | null;
  paxTypeId: string | null;
  mode: SupplierCostMode;
  valueMinor: number | null;
  /** "ร้านได้ x%" × 100 (0–10000) · เฉพาะ PCT_OF_RETAIL */
  pctToShopBp: number | null;
  currency: string;
  travelFrom: string | null;
  travelTo: string | null;
};
export type SupplierCostQuery = { optionId: string | null; paxTypeId: string | null; travelDate: string; /** null = ไม่มีฐานปลีก (NET ยังรู้ทุน · % ไม่รู้) — S1.2a1 */ retailUnitMinor: number | null; currency: string };
export type SupplierCostResolved = { costUnitMinor: number; rowId: string; mode: SupplierCostMode };

type RowLike = {
  id: string;
  optionId: string | null;
  paxTypeId: string | null;
  mode: string;
  valueMinor: number | null;
  pctToShopBp: number | null;
  currency: string;
  travelFrom: string | null;
  travelTo: string | null;
};

/** ต้นทุนต่อหน่วยของแถวเดียว · NET ⇒ valueMinor (ไม่สนปลีก) · PCT ⇒ ปลีก × (10000 − ร้านได้) / 10000 ปัดครึ่งขึ้น · ใช้ไม่ได้ ⇒ null */
export function supplierCostUnitOf(row: Pick<RowLike, "mode" | "valueMinor" | "pctToShopBp">, retailUnitMinor: number | null): number | null {
  if (row.mode === "NET") return typeof row.valueMinor === "number" && Number.isSafeInteger(row.valueMinor) ? row.valueMinor : null;
  if (row.mode !== "PCT_OF_RETAIL") return null;
  const pct = row.pctToShopBp;
  if (typeof pct !== "number" || !Number.isSafeInteger(pct) || pct < 0 || pct > BP) return null;
  if (typeof retailUnitMinor !== "number" || !Number.isSafeInteger(retailUnitMinor)) return null;
  return mulDivHalfUp(retailUnitMinor, BP - pct, BP);
}

const cmpId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** เลือกแถวในมิติเดียว: แถวมีช่วงที่ครอบวัน (รวมสองขอบ) ชนะแถวไม่มีช่วง · ซ้อน ⇒ travelFrom ใหม่สุด แล้ว id น้อยสุด */
function pickInDim(rows: readonly RowLike[], day: string): RowLike | null {
  let dated: RowLike | null = null;
  let open: RowLike | null = null;
  for (const r of rows) {
    if (r.travelFrom !== null) {
      if (r.travelFrom > day) continue;
      if (r.travelTo !== null && day > r.travelTo) continue;
      if (!dated || r.travelFrom > (dated.travelFrom as string) || (r.travelFrom === dated.travelFrom && cmpId(r.id, dated.id) < 0)) dated = r;
    } else {
      if (r.travelTo !== null && day > r.travelTo) continue; // ฐานเก่าที่มีแต่ travelTo (บริการใหม่ห้ามแล้ว) — ถือเป็นแถวปกติที่หมดอายุ
      if (!open || cmpId(r.id, open.id) < 0) open = r;
    }
  }
  return dated ?? open;
}

/**
 * ต้นทุนต่อหน่วยของที่นั่งหนึ่งที่ (⚖️ Q14: บรรทัดที่นั่งเท่านั้น · ไม่มีของเสริม/รับส่ง/เก็บแทน)
 * ⚖️ Q11 ลำดับมิติตามราคาปลีก: คน+ตัวเลือก → คน → ตัวเลือก → ทั้งสินค้า · มิติที่ไม่มีแถวครอบวัน ⇒ ตกมิติถัดไป
 * ข้ามแถวสกุลไม่ตรง · ไม่พบ ⇒ null (ไม่ใช่ 0)
 * 🔴 retailUnitMinor = supplierRetailBaseOf(priceTrace) — ห้ามส่ง PricedItem.unitMinor (ถูก RULE/TIER/CONTRACT/MANUAL/ที่นั่งฟรีเขียนทับ · ข้อพบ 1)
 */
export function resolveSupplierCost(rows: readonly SupplierCostRowDTO[], q: SupplierCostQuery): SupplierCostResolved | null {
  if (!Array.isArray(rows) || !q || typeof q !== "object") return null;
  if (!isYmd(q.travelDate) || typeof q.currency !== "string") return null;
  const opt = typeof q.optionId === "string" ? q.optionId : null;
  const pax = typeof q.paxTypeId === "string" ? q.paxTypeId : null;
  const same = rows.filter((r): r is SupplierCostRowDTO => !!r && typeof r === "object" && r.currency === q.currency && typeof r.id === "string");
  const optOf = (r: RowLike) => r.optionId ?? null;
  const paxOf = (r: RowLike) => r.paxTypeId ?? null;
  const dims: ((r: RowLike) => boolean)[] = [
    (r) => opt !== null && pax !== null && optOf(r) === opt && paxOf(r) === pax,
    (r) => pax !== null && optOf(r) === null && paxOf(r) === pax,
    (r) => opt !== null && optOf(r) === opt && paxOf(r) === null,
    (r) => optOf(r) === null && paxOf(r) === null,
  ];
  for (const inDim of dims) {
    const hit = pickInDim(same.filter(inDim), q.travelDate);
    if (!hit) continue;
    const cost = supplierCostUnitOf(hit, q.retailUnitMinor);
    if (cost === null) return null;
    return { costUnitMinor: cost, rowId: hit.id, mode: hit.mode as SupplierCostMode };
  }
  return null;
}

/** step ของ priceTrace ที่เป็น "ราคาปลีก" (ก่อนกฎราคา/เอเจนซี่/โปร/แก้มือ) */
export const SUPPLIER_RETAIL_BASE_STEPS = ["RETAIL", "SEASON", "DEPARTURE"] as const;
/**
 * ⚖️ Q10 ฐานของ % = amountMinor ของรายการสุดท้ายใน priceTrace ที่ step ∈ RETAIL/SEASON/DEPARTURE
 * RULE TIER CONTRACT PROMO MANUAL ไม่ลดฐาน · ที่นั่งฟรี (RULE 0) ฐานเต็ม · ไม่มี ⇒ null · ⚖️ Q13 ไม่ปรับ VAT (ราคาตามที่ร้านตั้ง)
 */
export function supplierRetailBaseOf(trace: readonly { step: string; amountMinor: number }[]): number | null {
  if (!Array.isArray(trace)) return null;
  for (let i = trace.length - 1; i >= 0; i--) {
    const t = trace[i];
    if (t && (SUPPLIER_RETAIL_BASE_STEPS as readonly string[]).includes(t.step) && typeof t.amountMinor === "number") return t.amountMinor;
  }
  return null;
}

/**
 * สิ่งที่ S1.2 จดต่อบรรทัดที่นั่ง (⚖️ Q15: ตอนสร้างการจอง พร้อม snapshot ราคา) — ต้นทุน ณ วันจองรู้ได้จากที่นี่เท่านั้น
 * (ไม่มี effective-dating · audit ไม่มีตัวเลข) · S1.3 แปลงสกุล/ลงบัญชีจากค่านี้
 */
export type SupplierCostSnapshot = {
  rowId: string;
  mode: SupplierCostMode;
  valueMinor: number | null;
  pctToShopBp: number | null;
  /** supplierRetailBaseOf(priceTrace) · null = ไม่มีฐานปลีก (เกิดได้เฉพาะ NET) */
  baseRetailUnitMinor: number | null;
  costUnitMinor: number;
  currency: string;
  travelDate: string;
  /** key ของ getSupplierCosts ณ ตอนจด */
  costsKey: string;
};

// TRIPS S1.2a1 ▸ ทุนของการจอง (ใบ ledger/trips-briefs/S1.2-current.md §2.4) — ผลคือก้อนที่จดลง policySnapshot.supplier + costSatang ต่อบรรทัด ◂
/** ผลของ supplierCostRowsForSale (supplier/costs.ts) — ไม่มีชื่อ/ช่องติดต่อ */
export type SupplierSaleCosts = {
  supplierId: string;
  payeeType: string;
  sellerRole: string;
  /** null = ไม่เคยกรอก (ห้ามตีเป็น false) */
  vatRegistered: boolean | null;
  status: string;
  costsKey: string;
  rows: SupplierCostRowDTO[];
};
/** บรรทัดที่คิดราคาแล้ว (PricedItem ที่ยังมี paxTypeId — บรรทัดใน snapshot เหลือแค่ paxTypeCode ใช้แทนไม่ได้) */
export type SupplierCostLineIn = { itemRef: string; kind: string; paxTypeId: string | null; qty: number; priceTrace: readonly { step: string; amountMinor: number }[] };
export type SupplierBookingCosts = {
  v: 1;
  supplierId: string;
  payeeType: string;
  sellerRole: string;
  vatRegistered: boolean | null;
  costsKey: string;
  /** COMPLETE = รู้ทุนทุกบรรทัดที่นั่ง · MISSING = ไม่รู้เลย (รวมไม่มีบรรทัดที่นั่ง) */
  costStatus: "COMPLETE" | "PARTIAL" | "MISSING";
  costs: ({ itemRef: string; qty: number } & SupplierCostSnapshot)[];
  /** itemRef ของบรรทัดที่นั่งที่ไม่รู้ทุน */
  unknown: string[];
};
const COST_INT4 = 2_147_483_647;
/**
 * ทุนของการจองหนึ่งรายการ (บริสุทธิ์ · ⚖️ Q14 เฉพาะ kind SEAT) · ปัดต่อหน่วยแล้วคูณจำนวน
 * 🔴 ไม่รู้ทุน ⇒ ไม่มีคีย์ใน costByItemRef และอยู่ใน unknown — ห้ามเป็น 0 (0 = ผู้ให้บริการไม่คิดเงินจริง) · ยังขายได้ (ok:true)
 * 🔴 ฐาน % = supplierRetailBaseOf(priceTrace) ห้ามใช้ unitMinor (ถูกกฎราคา/โปร/แก้มือ/ที่นั่งฟรีเขียนทับ)
 * costByItemRef = สตางค์บาทเท่านั้น (ป้อน lines[].costSatang) · สกุลอื่น ⇒ ว่าง ทุนอยู่ใน supplier.costs พร้อมสกุล
 */
export function supplierBookingCostsOf(
  sale: SupplierSaleCosts,
  q: { optionId: string | null; travelDate: string; currency: string; lines: readonly SupplierCostLineIn[] },
): { ok: true; supplier: SupplierBookingCosts; costByItemRef: Record<string, number> } | { ok: false; code: "COST_OVERFLOW" } {
  const costs: SupplierBookingCosts["costs"] = [];
  const unknown: string[] = [];
  const costByItemRef: Record<string, number> = {};
  let total = 0;
  for (const l of q.lines) {
    if (l.kind !== "SEAT") continue;
    const base = supplierRetailBaseOf(l.priceTrace);
    const hit = resolveSupplierCost(sale.rows, { optionId: q.optionId, paxTypeId: l.paxTypeId, travelDate: q.travelDate, retailUnitMinor: base, currency: q.currency });
    const row = hit ? sale.rows.find((r) => r.id === hit.rowId) : undefined;
    if (!hit || !row || hit.costUnitMinor < 0 || !Number.isSafeInteger(l.qty) || l.qty < 0) {
      unknown.push(l.itemRef);
      continue;
    }
    const amount = hit.costUnitMinor * l.qty;
    total += amount;
    if (amount > COST_INT4 || total > COST_INT4) return { ok: false, code: "COST_OVERFLOW" };
    if (q.currency === "THB") costByItemRef[l.itemRef] = amount;
    costs.push({
      itemRef: l.itemRef,
      qty: l.qty,
      rowId: hit.rowId,
      mode: hit.mode,
      valueMinor: row.valueMinor,
      pctToShopBp: row.pctToShopBp,
      baseRetailUnitMinor: base,
      costUnitMinor: hit.costUnitMinor,
      currency: q.currency,
      travelDate: q.travelDate,
      costsKey: sale.costsKey,
    });
  }
  const costStatus = costs.length === 0 ? "MISSING" : unknown.length ? "PARTIAL" : "COMPLETE";
  const { supplierId, payeeType, sellerRole, vatRegistered, costsKey } = sale;
  return { ok: true, supplier: { v: 1, supplierId, payeeType, sellerRole, vatRegistered, costsKey, costStatus, costs, unknown }, costByItemRef };
}
// ◂ TRIPS S1.2a1

// ═══════════════ สิทธิ์ (สำเนา trips/report-core costAccessOf ทุกบิต · N9 แคบ — trips.* ไม่นับ) ═══════════════
export function supplierCostAccessOf(m: { role: string; unitAccess: string[]; permissions: Record<string, unknown> } | null, unitId: string): { view: boolean; edit: boolean } {
  if (!m) return { view: false, edit: false };
  if (m.role === "OWNER") return { view: true, edit: true };
  const unitOk = Array.isArray(m.unitAccess) && (m.unitAccess.includes("*") || m.unitAccess.includes(unitId));
  if (!unitOk) return { view: false, edit: false };
  if (m.role === "MANAGER") return { view: true, edit: true };
  const edit = m.permissions?.["trips.cost.edit"] === true;
  return { view: edit || m.permissions?.["trips.cost.view"] === true, edit };
}

// ═══════════════ ผล/รหัส (ชุดแยกจากทะเบียน · ข้อพบ 8) · ข้อความไม่มีตัวเลขเงิน ═══════════════
export const SUPPLIER_COST_ERROR_CODES = [
  "INVALID_INPUT",
  "NOT_FOUND",
  "FORBIDDEN",
  "UNIT_NOT_TRIPS",
  "BAD_STATE",
  "STATE_CONFLICT",
  "SUPPLIER_ARCHIVED",
  "CURRENCY_MISMATCH",
  "COST_OVERLAP",
  "COST_ROWS_LIMIT",
  "COST_YEAR_RANGE",
  "BUSY",
] as const;
export type SupplierCostErrorCode = (typeof SUPPLIER_COST_ERROR_CODES)[number];
/** row = ลำดับแถว (เริ่ม 0) ที่ผิด — จอชี้แถวได้ */
export type SupplierCostFail = { ok: false; code: SupplierCostErrorCode; message: string; row?: number };
export const SUPPLIER_COST_MESSAGES: Record<SupplierCostErrorCode, string> = {
  INVALID_INPUT: "ข้อมูลต้นทุนยังไม่ครบหรือรูปแบบยังไม่ตรง — ตรวจแถวที่ชี้แล้วลองอีกครั้ง",
  NOT_FOUND: "ไม่พบสินค้า ตัวเลือก หรือประเภทผู้เดินทางนี้ในหน่วยนี้",
  FORBIDDEN: "บัญชีนี้ยังไม่ได้รับสิทธิ์ดูหรือแก้ต้นทุน — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์",
  UNIT_NOT_TRIPS: "หน่วยนี้ไม่ใช่หน่วยทัวร์ — เลือกหน่วยทัวร์ของร้านแล้วลองอีกครั้ง",
  BAD_STATE: "สินค้านี้ไม่ใช่สินค้าของผู้ให้บริการที่ยังใช้อยู่ — ตั้งต้นทุนผู้ให้บริการไม่ได้",
  STATE_CONFLICT: "ต้นทุนของสินค้านี้ถูกแก้ไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง",
  SUPPLIER_ARCHIVED: "ผู้ให้บริการรายนี้ถูกเก็บแล้ว — ล้างต้นทุนได้อย่างเดียว หรือคืนผู้ให้บริการก่อนตั้งต้นทุน",
  CURRENCY_MISMATCH: "สกุลเงินของต้นทุนต้องเป็นสกุลเดียวกับสินค้า — ถ้าสินค้าเพิ่งเปลี่ยนสกุล ให้โหลดหน้าใหม่แล้วใส่ค่าใหม่",
  COST_OVERLAP: "มีแถวต้นทุนซ้ำหรือช่วงวันเดินทางซ้อนกันในตัวเลือกและประเภทผู้เดินทางเดียวกัน — แก้แถวที่ชี้",
  COST_ROWS_LIMIT: "แถวต้นทุนเกินเพดานต่อสินค้า — รวมช่วงวันหรือแยกตัวเลือกให้น้อยลง",
  COST_YEAR_RANGE: "ปีของช่วงวันเดินทางไกลเกินไป — ใช้ปี ค.ศ. (เช่น 2027 ไม่ใช่ 2570)",
  BUSY: "มีการแก้ไขต้นทุนพร้อมกันหลายรายการ — ลองอีกครั้งในอีกสักครู่",
};
export const supplierCostFail = (code: SupplierCostErrorCode, row?: number): SupplierCostFail =>
  row === undefined ? { ok: false, code, message: SUPPLIER_COST_MESSAGES[code] } : { ok: false, code, message: SUPPLIER_COST_MESSAGES[code], row };

// ═══════════════ zod (strict) ═══════════════
const ID = z.string().min(1).max(100);
export const GET_SUPPLIER_COSTS = z.strictObject({ unitId: ID, productId: ID });
/** รูปคำสั่งชั้นนอก — แถวตรวจทีละแถวหลังด่านสิทธิ์/สินค้า/ผู้ให้บริการ (ชี้ row ได้) */
/** currency (S1.1c M1) = สกุลสินค้าที่ผู้ส่งเห็นตอนกรอก — เทียบกับสกุลสินค้าใต้ล็อก (ครอบชุดว่าง) · ไม่ส่ง = ไม่เทียบ (ผู้เรียกในเครื่องเดิม) · จอส่งเสมอ */
export const SET_SUPPLIER_COSTS = z.strictObject({ unitId: ID, productId: ID, expectedKey: z.string().min(1).max(100), rows: z.array(z.unknown()), currency: z.string().min(1).max(10).optional() });
const INT_VALUE = z.number().int().min(0).max(SUPPLIER_COST_LIMITS.valueMinorMax);
const INT_BP = z.number().int().min(0).max(SUPPLIER_COST_LIMITS.bpMax);
const YMD = z.string().refine(isYmd);
/** แถวเข้า strict — null = ไม่ส่ง (ป้อนจาก DTO กลับได้ ยกเว้น id) */
export const SUPPLIER_COST_ROW_IN = z.strictObject({
  optionId: ID.nullable().optional(),
  paxTypeId: ID.nullable().optional(),
  mode: z.enum(SUPPLIER_COST_MODES),
  valueMinor: INT_VALUE.nullable().optional(),
  pctToShopBp: INT_BP.nullable().optional(),
  travelFrom: YMD.nullable().optional(),
  travelTo: YMD.nullable().optional(),
  currency: z.string().min(1).max(10).nullable().optional(),
});

/** แถวที่ผ่านการตรวจแล้ว (รูปเก็บ · valueBp = bp ต้นทุน = 10000 − ร้านได้) */
export type NormalizedSupplierCostRow = {
  optionId: string | null;
  paxTypeId: string | null;
  mode: SupplierCostMode;
  valueMinor: number | null;
  valueBp: number | null;
  travelFrom: string | null;
  travelTo: string | null;
  /** r1 M1: สกุลของแถว (แถวใหม่ = สกุลสินค้าเสมอ) — ร่วมในการเทียบ "เนื้อหาเท่าเดิม" */
  currency: string;
};

/** ตรวจ+แปลงแถวเข้า (ไม่แตะฐาน) · ลำดับ: เพดาน → รูปทีละแถว (+ เพดานปี yearMax) → สกุล → (ฐาน: ตัวเลือก/คน) → ซ้อน */
export function normalizeSupplierCostRows(rows: readonly unknown[], productCurrency: string, yearMax: number): { ok: true; rows: NormalizedSupplierCostRow[] } | SupplierCostFail {
  if (rows.length > SUPPLIER_COST_LIMITS.rowsMax) return supplierCostFail("COST_ROWS_LIMIT");
  const out: NormalizedSupplierCostRow[] = [];
  for (let i = 0; i < rows.length; i++) {
    const p = SUPPLIER_COST_ROW_IN.safeParse(rows[i]);
    if (!p.success) return supplierCostFail("INVALID_INPUT", i);
    const r = p.data;
    const vm = r.valueMinor ?? null;
    const pct = r.pctToShopBp ?? null;
    if (r.mode === "NET" ? vm === null || pct !== null : pct === null || vm !== null) return supplierCostFail("INVALID_INPUT", i);
    const from = r.travelFrom ?? null;
    const to = r.travelTo ?? null;
    if (to !== null && (from === null || to < from)) return supplierCostFail("INVALID_INPUT", i);
    if (yearOver(from, yearMax) || yearOver(to, yearMax)) return supplierCostFail("COST_YEAR_RANGE", i);
    out.push({ optionId: r.optionId ?? null, paxTypeId: r.paxTypeId ?? null, mode: r.mode, valueMinor: r.mode === "NET" ? vm : null, valueBp: r.mode === "PCT_OF_RETAIL" ? BP - (pct as number) : null, travelFrom: from, travelTo: to, currency: productCurrency });
  }
  for (let i = 0; i < rows.length; i++) {
    const c = (rows[i] as { currency?: unknown }).currency;
    if (c !== undefined && c !== null && c !== productCurrency) return supplierCostFail("CURRENCY_MISMATCH", i);
  }
  return { ok: true, rows: out };
}

/** ⚖️ Q12: มิติเดียวกันมีแถวไม่มีช่วงได้ 1 แถว · แถวมีช่วงห้ามซ้อนกัน (รวมขอบ · ติดกันได้) · ชน ⇒ ลำดับของแถวหลัง */
export function supplierCostOverlapRow(rows: readonly NormalizedSupplierCostRow[]): number | null {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i];
    for (let j = 0; j < i; j++) {
      const b = rows[j];
      if (a.optionId !== b.optionId || a.paxTypeId !== b.paxTypeId) continue;
      if (a.travelFrom === null || b.travelFrom === null) {
        if (a.travelFrom === null && b.travelFrom === null) return i;
        continue;
      }
      const aEndsBeforeB = a.travelTo !== null && a.travelTo < b.travelFrom;
      const bEndsBeforeA = b.travelTo !== null && b.travelTo < a.travelFrom;
      if (!aEndsBeforeB && !bEndsBeforeA) return i;
    }
  }
  return null;
}

/** รูปเทียบ "เนื้อหาเท่าเดิม" (ไม่สนลำดับ/id) · r1 M1: รวมสกุล — แถวที่ค้างสกุลเก่า (สินค้าเปลี่ยนสกุล) ไม่ถือว่าเท่าเดิม ⇒ บันทึกซ้ำแล้วเขียนสกุลใหม่ */
export function supplierCostContentOf(rows: readonly NormalizedSupplierCostRow[]): string {
  return JSON.stringify(rows.map((r) => [r.optionId, r.paxTypeId, r.mode, r.valueMinor, r.valueBp, r.travelFrom, r.travelTo, r.currency]).map((x) => JSON.stringify(x)).sort());
}

/** สรุปลง audit — ไม่มีตัวเลขเงิน/bp */
export function supplierCostAuditOf(rows: readonly { mode: string; travelFrom: string | null }[]): { count: number; modes: { NET: number; PCT_OF_RETAIL: number }; dated: number } {
  return { count: rows.length, modes: { NET: rows.filter((r) => r.mode === "NET").length, PCT_OF_RETAIL: rows.filter((r) => r.mode === "PCT_OF_RETAIL").length }, dated: rows.filter((r) => r.travelFrom !== null).length };
}

// ═══════════════ VM ของจอ b2 ═══════════════
export type SupplierCostExample = { rowId: string; retailUnitMinor: number | null; costUnitMinor: number | null; shopGetsUnitMinor: number | null };
export type SupplierCostsView = {
  productId: string;
  supplierId: string;
  supplierStatus: string;
  currency: string;
  key: string;
  /** S1.1c m4: ปี ค.ศ. สูงสุดที่บริการรับในช่วงวันเดินทาง */
  travelYearMax: number;
  canEdit: boolean;
  rows: SupplierCostRowDTO[];
  options: { id: string; name: unknown; active: boolean }[];
  paxTypes: { id: string; code: string; label: unknown }[];
  examples: SupplierCostExample[];
};
