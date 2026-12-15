import { prisma } from "@/lib/core/db";
import type { Prisma, AccountLedgerType, AccountCashflowActivity, AccountDocType } from "@prisma/client";
import { docTypeLabel } from "./dashboard";

// ─────────────────────────────────────────────────────────────
// coa.ts — ผังบัญชี (Chart of Accounts) + posting mapping seed
// อ้าง §4.14 (ผัง SME ไทย) + QC5-A2 (เพิ่ม 2205 ภาษีขายรอออกใบกำกับ)
// isSystem=true (ลบไม่ได้) · idempotent ต่อ systemId (createMany skipDuplicates)
// เจ้าของไฟล์ = GL-Core agent
// ─────────────────────────────────────────────────────────────

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;
type CoaCtx = { tenantId: string; systemId: string };

const OP: AccountCashflowActivity = "OPERATING";

// cashflowActivity: 16xx = INVESTING · 3xxx = FINANCING · ที่เหลือ OPERATING (§4.14)
function activityFor(code: string): AccountCashflowActivity {
  if (code.startsWith("16")) return "INVESTING";
  if (code.startsWith("3")) return "FINANCING";
  return OP;
}

// ผังบัญชี template SME ไทย — [code, type, ชื่อไทย, ชื่ออังกฤษ]
const CHART: [string, AccountLedgerType, string, string][] = [
  // 1000-1049 เงินสด/ธนาคาร/e-Wallet/สำรอง/เช็ครับ
  ["1000", "ASSET", "เงินสด", "Cash"],
  ["1010", "ASSET", "เงินฝากธนาคาร", "Bank"],
  ["1020", "ASSET", "เงินอิเล็กทรอนิกส์ (e-Wallet)", "E-Wallet"],
  ["1030", "ASSET", "เงินสำรองรับจ่าย", "Petty Cash"],
  ["1040", "ASSET", "เช็ครับรอนำฝาก", "Cheques in Transit"],
  // 1100-1199 ลูกหนี้ + ภาษีฝั่งสินทรัพย์
  ["1100", "ASSET", "ลูกหนี้การค้า", "Accounts Receivable"],
  ["1130", "ASSET", "เงินมัดจำจ่าย", "Deposits Paid"],
  ["1150", "ASSET", "ภาษีซื้อ", "Input VAT"],
  ["1155", "ASSET", "ภาษีซื้อยังไม่ถึงกำหนด (รอใบกำกับ)", "Input VAT (Undue)"],
  ["1160", "ASSET", "ภาษีถูกหัก ณ ที่จ่าย", "Withholding Tax Asset"],
  ["1109", "ASSET", "ค่าเผื่อหนี้สงสัยจะสูญ", "Allowance for Doubtful Accounts"], // ACC T5.7 — บัญชีปรับลดลูกหนี้ (ยอดเครดิต)
  // 1200 สินค้าคงเหลือ
  ["1200", "ASSET", "สินค้าคงเหลือ", "Inventory"],
  // 1600-1699 สินทรัพย์ถาวร (INVESTING)
  ["1610", "ASSET", "อุปกรณ์", "Equipment"],
  ["1619", "ASSET", "ค่าเสื่อมราคาสะสม-อุปกรณ์", "Accum. Depreciation - Equipment"],
  ["1620", "ASSET", "เครื่องตกแต่งและติดตั้ง", "Furniture & Fixtures"],
  ["1629", "ASSET", "ค่าเสื่อมราคาสะสม-เครื่องตกแต่ง", "Accum. Depreciation - Furniture"],
  ["1630", "ASSET", "ยานพาหนะ", "Vehicles"],
  ["1639", "ASSET", "ค่าเสื่อมราคาสะสม-ยานพาหนะ", "Accum. Depreciation - Vehicles"],
  // 2100-2299 หนี้สิน
  ["2100", "LIABILITY", "เจ้าหนี้การค้า", "Accounts Payable"],
  ["2110", "LIABILITY", "เงินมัดจำรับ/เงินรับล่วงหน้า", "Deposits Received / Unearned"],
  ["2130", "LIABILITY", "ภาษีหัก ณ ที่จ่ายค้างนำส่ง", "Withholding Tax Payable"],
  // audit 1214 M1 ▸ 2120/2150 เป็นของระบบเงินเดือน (HR บน production: เงินเดือนค้างจ่าย/ประกันสังคมค้างนำส่ง · gl.ts PAYROLL_ACCOUNTS)
  //   ⇒ เก็บแทนย้าย 2120→2160 · สินค้ารับแล้วรอใบแจ้งหนี้ย้าย 2150→2170 · 2140–2149 = เงินประกันผู้เช่าหอพัก ◂
  ["2160", "LIABILITY", "เงินรับแทนบุคคลอื่น (เก็บแทน)", "Amounts Collected on Behalf of Others"], // ACC T1.8 — เก็บแทนนอกฐาน VAT (VAT §3)
  ["2170", "LIABILITY", "สินค้ารับแล้วรอใบแจ้งหนี้", "Goods Received Not Invoiced"], // ACC T6.11 — ใบรับสินค้า (GR) Dr 1200 / Cr 2170 · ใบซื้อจาก GR Dr 2170
  ["2200", "LIABILITY", "ภาษีขาย", "Output VAT"],
  ["2205", "LIABILITY", "ภาษีขายรอออกใบกำกับ", "Output VAT (Pending Invoice)"], // QC5-A2
  ["2210", "LIABILITY", "ภาษีขายยังไม่ถึงกำหนด (บริการรอรับเงิน)", "Output VAT (Undue)"],
  ["2300", "LIABILITY", "เช็คจ่ายรอเรียกเก็บ", "Cheques Payable"],
  // 3000-3999 ส่วนของเจ้าของ (FINANCING)
  ["3000", "EQUITY", "ทุนเจ้าของ/ทุนจดทะเบียน", "Owner's Capital"],
  ["3800", "EQUITY", "กำไรสะสม", "Retained Earnings"],
  ["3999", "EQUITY", "ยอดยกมา/บัญชีคู่เปิดบัญชี", "Opening Balance Equity"], // Gate C ledger-M6 (บัญชีคู่ postOpening)
  ["3100", "EQUITY", "ถอนใช้ส่วนตัว (เงินถอน)", "Owner's Drawings"], // ACC T4.8 — เจ้าของนำสินค้าไปใช้ส่วนตัว (ม.77/1(8)(ง))
  // 4000-4999 รายได้
  ["4000", "INCOME", "รายได้จากการขายสินค้า", "Sales Revenue - Goods"],
  ["4030", "INCOME", "รายได้ค่าบริการ", "Service Revenue"],
  ["4800", "INCOME", "ส่วนลดจ่าย (contra)", "Discounts Given"],
  ["4900", "INCOME", "รายได้อื่น / กำไรจากการจำหน่ายสินทรัพย์", "Other Income / Disposal Gain"],
  ["4910", "INCOME", "ดอกเบี้ยรับ", "Interest Income"], // V2 (WO 5.3): ดอกเบี้ยเงินฝากจากแถว statement
  ["4040", "INCOME", "รายได้ทิป", "Tip Revenue"], // ACC T4.7 — ทิปที่ร้านเลือกลงเป็นรายได้ (คิด VAT)
  ["4920", "INCOME", "เงินเกินจากการนับเงินสด", "Cash Over"], // ACC T4.7 — ผลต่างปิดกะ (domain-shark-accounting-cases §1.9)
  ["4950", "INCOME", "กำไรจากอัตราแลกเปลี่ยน", "Foreign Exchange Gain"], // ACC T6.5 — NPAEs 21.11
  ["4930", "INCOME", "หนี้สูญได้รับคืน", "Bad Debts Recovered"], // ACC T5c (เลน 2): เงินที่ได้รับจากหนี้ที่ตัดเป็นหนี้สูญไปแล้ว = รายได้ (merge T4+T5: 4920 = เงินเกินของเลน 1 ⇒ ย้ายมา 4930)
  // 5000-5999 ต้นทุน
  ["5000", "COGS", "ซื้อสินค้า/ต้นทุนขาย", "Purchases / COGS"],
  // V2 (WO 4.3 · SPEC §8.4) — เอกสารปรับปรุงสต็อก/ต้นทุน
  ["5300", "COGS", "สินค้าที่เบิกใช้ในกิจการ", "Goods Issued for Internal Use"],
  ["5310", "COGS", "กำไร/ขาดทุนจากการปรับมูลค่าสินค้า", "Inventory Cost Adjustment Gain/Loss"],
  ["5330", "COGS", "สินค้าเสียหาย/ทำลาย/ขาด", "Inventory Waste and Shrinkage"], // ACC T4.8 — ของเสีย · สินค้าขาด
  ["5800", "COGS", "ส่วนลดรับ (contra)", "Discounts Received"],
  // 6000-6999 ค่าใช้จ่าย
  ["6000", "EXPENSE", "เงินเดือนและค่าแรง", "Salaries & Wages"],
  ["6100", "EXPENSE", "ค่าเช่า", "Rent"],
  ["6200", "EXPENSE", "ค่าสาธารณูปโภค (น้ำ/ไฟ/เน็ต)", "Utilities"],
  ["6300", "EXPENSE", "ค่าการตลาดและโฆษณา", "Marketing"],
  ["6500", "EXPENSE", "ค่าธรรมเนียมชำระเงิน", "Payment Fees"],
  // V2 (WO 5.3 · §10.2): สร้างรายการจากแถว statement — ค่าธรรมเนียมธนาคารแยกจากค่าธรรมเนียมชำระเงิน (6500)
  // เพราะรายงานค่าใช้จ่ายของเจ้าของร้านต้องแยก "ค่าธรรมเนียมบัตร/พร้อมเพย์" กับ "ค่าธรรมเนียมธนาคารรายเดือน"
  ["6510", "EXPENSE", "ค่าธรรมเนียมธนาคาร", "Bank Charges"],
  ["6800", "EXPENSE", "ค่าเสื่อมราคา", "Depreciation"],
  ["6900", "EXPENSE", "ค่าใช้จ่ายอื่น", "Other Expenses"],
  ["6050", "EXPENSE", "สวัสดิการพนักงาน (อาหาร)", "Staff Welfare - Meals"], // ACC T4.8 — อาหารพนักงาน (ฉ.40 ข้อ 2(8))
  ["6310", "EXPENSE", "ของแถม/สินค้าตัวอย่าง (ส่งเสริมการขาย)", "Promotional Goods and Samples"], // ACC T4.8 — ของแถม · ตัวอย่าง (ฉ.40 ข้อ 2(1)(7))
  ["6920", "EXPENSE", "เงินขาดจากการนับเงินสด", "Cash Short"], // ACC T4.7 — ผลต่างปิดกะ
  // ACC T1.4 — หมวดที่ภาษีซื้อต้องห้าม (ธงต่อบัญชี) + ภาษีซื้อไม่ขอคืน 2 ชนิด (TAX §ก4 (6 ทวิ))
  ["6930", "EXPENSE", "ค่ารับรอง", "Entertainment"],
  ["6940", "EXPENSE", "ค่าใช้จ่ายรถยนต์นั่ง (ไม่เกิน 10 ที่นั่ง)", "Passenger Car Expenses"],
  ["6950", "EXPENSE", "ภาษีซื้อไม่ขอคืน (ถือเป็นรายจ่ายได้)", "Non-claimable Input VAT (deductible)"],
  ["6960", "EXPENSE", "ภาษีซื้อไม่ขอคืน (รายจ่ายต้องห้าม)", "Non-claimable Input VAT (non-deductible)"],
  // ACC T3.6 ▸ ภาษีเงินได้หัก ณ ที่จ่ายที่ร้านออกแทนผู้รับ (ออกภาษีให้) — แยกบัญชีไว้ เพราะเป็นรายจ่ายต้องห้ามหรือไม่ยังไม่ยืนยัน (skill common-withholding-tax §13 [U]) ◂
  ["6970", "EXPENSE", "ภาษีหัก ณ ที่จ่ายที่ออกแทนผู้รับ", "Withholding Tax Borne for Payee"],
  // ACC T5.5/T5.7 (เลน 2) ▸ หนี้สูญ/ค่าเผื่อ (NPAEs 7.5 18.10) · หมวดที่ ม.65 ตรี ระบุ (ธง "อาจต้องบวกกลับ" ค่าเริ่ม — th-tax-2569 TAX_ADD_BACK_DEFAULT_BY_CODE) ◂
  ["6710", "EXPENSE", "หนี้สงสัยจะสูญ", "Doubtful Accounts Expense"],
  ["6720", "EXPENSE", "หนี้สูญ", "Bad Debt Expense"],
  ["6980", "EXPENSE", "เงินบริจาค", "Donations"],
  ["6985", "EXPENSE", "ค่าปรับ เงินเพิ่ม และเบี้ยปรับ", "Fines, Surcharges and Penalties"],
  ["6990", "EXPENSE", "ภาษีเงินได้นิติบุคคล", "Corporate Income Tax"],
  ["6915", "EXPENSE", "ขาดทุนจากอัตราแลกเปลี่ยน", "Foreign Exchange Loss"], // ACC T6.5 — NPAEs 21.11
  // 9999 พักรายการ
  ["9999", "ASSET", "พักรายการ (Suspense)", "Suspense"],
];

// posting mapping: semantic key → ledger code (§7.10 + QC5-A2)
const MAPPINGS: [string, string][] = [
  ["AR", "1100"],
  ["AP", "2100"],
  ["VAT_OUTPUT", "2200"],
  ["VAT_OUTPUT_UNDUE", "2210"],
  ["VAT_OUTPUT_PENDING_INVOICE", "2205"], // QC5-A2
  ["VAT_INPUT", "1150"],
  ["VAT_INPUT_UNDUE", "1155"],
  ["VAT_INPUT_NONCLAIM", "6950"], // ACC T1.4 — ภาษีซื้อต้องห้าม ม.82/5(4)(6) (รายจ่ายได้)
  ["VAT_INPUT_NONCLAIM_DISALLOWED", "6960"], // ACC T1.4 — ภาษีซื้อต้องห้าม ม.82/5(1)(2)(3)(5) (รายจ่ายไม่ได้)
  ["WHT_ASSET", "1160"],
  ["WHT_PAYABLE", "2130"],
  ["WHT_BORNE", "6970"], // ACC T3.6 — ออกภาษีให้ (Dr 6970 / Cr 2130)
  ["DEPOSIT_RECEIVED", "2110"],
  ["COLLECTED_ON_BEHALF", "2160"], // audit 1214 M1 (เดิม 2120 = ชน HR) · ACC T1.8 (2140 = เงินประกันผู้เช่าของหอพัก · ไฟล์นำเข้าผังทดสอบ) — POS บรรทัด "เก็บแทน" (ไม่ใช่รายได้ ไม่อยู่ในฐาน VAT)
  ["DEPOSIT_PAID", "1130"],
  ["INCOME_DEFAULT", "4030"],
  ["INCOME_GOODS", "4000"], // F-09: รายได้ขายสินค้า (tax point ON_ISSUE)
  ["INCOME_SERVICE", "4030"], // F-09: รายได้ค่าบริการ (tax point ON_PAYMENT)
  ["PURCHASE_DEFAULT", "5000"],
  ["INVENTORY", "1200"], // V2 (WO 4.3): บัญชีสินค้าคงเหลือ — ขา Cr ของใบเบิก · ขา Dr/Cr ของใบปรับต้นทุน
  ["GOODS_ISSUE_EXPENSE", "5300"], // V2 (WO 4.3 §8.4): "ค่าใช้จ่ายที่ปรับปรุง" ปริยายของใบเบิก (ใช้ในกิจการ)
  ["INVENTORY_ADJUST_GAINLOSS", "5310"], // V2 (WO 4.3 §8.4): บัญชีคู่ของใบปรับต้นทุนสินค้า
  ["EXPENSE_DEFAULT", "6900"],
  ["ASSET_DEFAULT", "1610"], // P2 ASSET_PURCHASE (บัญชีสินทรัพย์ default เมื่อ line ไม่ระบุ)
  ["OPENING_BALANCE", "3999"], // Gate C ledger-M6 (บัญชีคู่ postOpening)
  ["DISCOUNT_GIVEN", "4800"],
  ["DISCOUNT_RECEIVED", "5800"],
  ["PAYMENT_FEE", "6500"],
  ["BANK_FEE", "6510"], // V2 (WO 5.3): ขา Dr ของ "สร้างรายการค่าธรรมเนียมจากแถว statement"
  ["INTEREST_INCOME", "4910"], // V2 (WO 5.3): ขา Cr ของ "สร้างรายการดอกเบี้ยรับจากแถว statement"
  ["CHEQUE_IN_TRANSIT", "1040"],
  ["CHEQUE_PAYABLE", "2300"], // เช็คจ่ายรอเรียกเก็บ (§3.5 เช็คจ่าย)
  ["DEPRECIATION_EXPENSE", "6800"],
  ["ASSET_DISPOSAL_GAIN", "4900"],
  ["CASH", "1000"],
  ["BANK", "1010"],
  ["SUSPENSE", "9999"],
  // ACC T4.7 · T4.8 (เลน 1)
  ["TIP_REVENUE", "4040"],
  ["CASH_OVER", "4920"],
  ["CASH_SHORT", "6920"],
  ["OWNER_DRAWINGS", "3100"],
  ["STAFF_WELFARE", "6050"],
  ["PROMO_GOODS", "6310"],
  ["GOODS_WASTE", "5330"],
  ["DOUBTFUL_ALLOWANCE", "1109"], // ACC T5.7
  ["DOUBTFUL_EXPENSE", "6710"], // ACC T5.7
  ["BAD_DEBT_EXPENSE", "6720"], // ACC T5.7
  ["BAD_DEBT_RECOVERED", "4930"], // ACC T5c (เลน 2) · merge: 4920 = CASH_OVER
  ["FX_GAIN", "4950"], // ACC T6.5 (เลน 2)
  ["FX_LOSS", "6915"], // ACC T6.5 (เลน 2)
  ["GOODS_RECEIVED_NOT_INVOICED", "2170"], // ACC T6.11 (เลน 2) · audit 1214 M1 (เดิม 2150 = ชน HR)
];

/** ACC T1.4 — ธง `vatTreatment` ของบัญชีระบบที่เป็นหมวดภาษีซื้อต้องห้าม (common-vat-invoice.md §17 · checklist C2) */
const CHART_VAT_TREATMENT: Record<string, string> = {
  "6930": "NON_CLAIMABLE_ENTERTAINMENT",
  "6940": "NON_CLAIMABLE_PASSENGER_CAR",
};

/**
 * seedChartOfAccounts — สร้างผังบัญชี system ครบตาม §4.14 + mapping default
 * idempotent: createMany skipDuplicates (unique systemId+code) + mapping upsert
 */
export async function seedChartOfAccounts(ctx: CoaCtx, tx?: Tx): Promise<void> {
  const db: Db = tx ?? prisma;

  await db.accountLedger.createMany({
    data: CHART.map(([code, type, name, nameEn]) => ({
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      code,
      name,
      nameEn,
      type,
      cashflowActivity: activityFor(code),
      isSystem: true,
      // ACC T1.4 — ธงภาษีซื้อของหมวดต้องห้าม (ตั้งตอนสร้างเท่านั้น — skipDuplicates ไม่ทับค่าที่ร้านแก้)
      ...(CHART_VAT_TREATMENT[code] ? { vatTreatment: CHART_VAT_TREATMENT[code] } : {}),
    })),
    skipDuplicates: true,
  });

  // code → id (เฉพาะระบบนี้)
  const ledgers = await db.accountLedger.findMany({
    where: { systemId: ctx.systemId },
    select: { id: true, code: true, name: true, type: true, isSystem: true, archivedAt: true },
  });
  const byCode = new Map(ledgers.map((l) => [l.code, l]));
  // audit 1214 M1 ▸ รหัสเดียวกันอาจเป็นบัญชีของระบบอื่น (เงินเดือน HR) หรือบัญชีที่ร้านตั้งเอง — ผูก key ได้เฉพาะบัญชีที่ "เป็นของ key นี้" ◂
  const existingMaps = await db.accountMapping.findMany({ where: { systemId: ctx.systemId }, select: { key: true, accountId: true } });
  const { PAYROLL_ACCOUNTS } = await import("./gl");
  const defaults = ledgerKeyDefaults(PAYROLL_ACCOUNTS);
  const idByCode = new Map<string, string>();
  for (const [key, code] of MAPPINGS) {
    const l = byCode.get(code);
    if (l && ledgerAdoptableForKey(key, l, existingMaps, defaults)) idByCode.set(`${key}@${code}`, l.id);
  }

  // ⚠️ ต้องเป็น batch เดียว ห้ามวน upsert ทีละตัว — เดิม 28 upsert = 28 round-trip ใน tx เดียว
  // เครื่องไกล DB (เช่น CI อเมริกา → Neon สิงคโปร์ ~250ms/query) ทะลุเพดาน interactive tx 5 วิ
  // → P2028 หมดเวลากลางคัน (CI run #10) หรือ FK พังปริศนา (query หลังหมดเวลาหลุดนอก tx — run #8)
  // createMany skipDuplicates = พฤติกรรมเดียวกับ upsert ที่ update:{} เป๊ะ:
  // "สร้างถ้ายังไม่มี ไม่ทับของเดิม" (คงกติกา QC5: ไม่ทับ mapping ที่ผู้ใช้ปรับเอง)
  await db.accountMapping.createMany({
    data: MAPPINGS.flatMap(([key, code]) => {
      const accountId = idByCode.get(`${key}@${code}`);
      return accountId ? [{ tenantId: ctx.tenantId, systemId: ctx.systemId, key, accountId }] : [];
    }),
    skipDuplicates: true, // unique(systemId, key)
  });
}

/** audit 1214 M1 — ค่าเริ่มต้น (key → รหัส · ชื่อบัญชี · หมวด) ของทุกระบบที่สร้าง/ผูกบัญชีเอง (ผังบัญชี + เงินเดือน HR) */
export type LedgerKeyDefault = { key: string; code: string; name: string; type: string };
export function ledgerKeyDefaults(payroll: readonly { key: string; code: string; type: string; ledgerName: string }[]): LedgerKeyDefault[] {
  const chartBy = new Map(CHART.map(([code, type, name]) => [code, { type: String(type), name }]));
  return [
    ...MAPPINGS.flatMap(([key, code]) => { const c = chartBy.get(code); return c ? [{ key, code, name: c.name, type: c.type }] : []; }),
    ...payroll.map((p) => ({ key: p.key, code: p.code, name: p.ledgerName, type: p.type })),
  ];
}
/**
 * audit 1214 M1 — ผูก mapping key กับบัญชีที่ "เจอด้วยรหัส" ได้ไหม (ใช้ทั้ง seedChartOfAccounts และ ensurePayrollLedgersInTx ไม่ว่าใครมาก่อน)
 * ผูกได้เมื่อ: บัญชีเป็นของระบบ (isSystem) ไม่ถูกเก็บ หมวดตรง · ไม่มี key อื่นที่ "ต่างความหมาย" ผูกบัญชีนี้อยู่
 * (key ร่วมบัญชีได้เฉพาะที่ค่าเริ่มต้นรหัส+ชื่อบัญชีเดียวกัน เช่น WHT_PAYABLE/PAYROLL_WHT_PAYABLE 2130 · คีย์ DOC:<ชนิด> ไม่นับ)
 * · ถ้ายังไม่มี key ร่วมความหมายผูกอยู่ ชื่อบัญชีต้องตรงค่าเริ่มต้น (กันบัญชีที่ร้านตั้งเอง/ระบบอื่นสร้างไว้ที่รหัสเดียวกัน)
 * ผูกไม่ได้ ⇒ key ว่าง → ลงพักรายการ 9999 (needsReview) / เงินเดือนปฏิเสธ MAPPING_MISSING ให้เจ้าของผูกเอง — ไม่ลงผิดบัญชีเงียบ ๆ
 */
export function ledgerAdoptableForKey(
  key: string,
  ledger: { id: string; name: string; type: string; isSystem: boolean; archivedAt: Date | null },
  mappings: readonly { key: string; accountId: string }[],
  defaults: readonly LedgerKeyDefault[],
): boolean {
  const me = defaults.find((d) => d.key === key);
  if (!me || !ledger.isSystem || ledger.archivedAt || String(ledger.type) !== me.type) return false;
  const sharers = new Set(defaults.filter((d) => d.code === me.code && d.name === me.name && d.type === me.type).map((d) => d.key));
  const on = mappings.filter((m) => m.accountId === ledger.id && !m.key.startsWith("DOC:"));
  if (on.some((m) => !sharers.has(m.key))) return false;
  return on.length > 0 || ledger.name === me.name;
}

export const CHART_CODES = CHART.map((c) => c[0]);
export const MAPPING_KEYS = MAPPINGS.map((m) => m[0]);

// WO 9.4 §0.3 ข้อ 9 (ภาษาคนทั่วไป) — เจอจริงตอน eye-check: หน้า /accounts/mapping และแผงรายละเอียดผังบัญชี
// (coa-ui.tsx "ใช้ลงบัญชีอัตโนมัติ") โชว์ `AccountMapping.key` ดิบ ๆ เช่น "CASH"/"AR"/"VAT_OUTPUT" — ไม่มี label
// ไทยมาก่อนเลย ⇒ เพิ่มที่นี่ (แหล่งเดียวกับ MAPPINGS ด้านบน กัน key ใหม่ในอนาคตหลุดไม่มี label ทั้งคู่แยกกัน)
export const MAPPING_KEY_LABEL: Record<string, string> = {
  AR: "ลูกหนี้การค้า",
  AP: "เจ้าหนี้การค้า",
  VAT_OUTPUT: "ภาษีขาย",
  VAT_OUTPUT_UNDUE: "ภาษีขายยังไม่ถึงกำหนด (บริการรอรับเงิน)",
  VAT_OUTPUT_PENDING_INVOICE: "ภาษีขายรอออกใบกำกับ",
  VAT_INPUT: "ภาษีซื้อ",
  VAT_INPUT_UNDUE: "ภาษีซื้อยังไม่ถึงกำหนด (รอใบกำกับ)",
  VAT_INPUT_NONCLAIM: "ภาษีซื้อไม่ขอคืน (ถือเป็นรายจ่ายได้)",
  VAT_INPUT_NONCLAIM_DISALLOWED: "ภาษีซื้อไม่ขอคืน (รายจ่ายต้องห้าม)",
  WHT_ASSET: "ภาษีถูกหัก ณ ที่จ่าย (สินทรัพย์)",
  WHT_PAYABLE: "ภาษีหัก ณ ที่จ่ายค้างนำส่ง",
  DEPOSIT_RECEIVED: "เงินมัดจำรับ/เงินรับล่วงหน้า",
  COLLECTED_ON_BEHALF: "เงินรับแทนบุคคลอื่น (เก็บแทน)",
  DEPOSIT_PAID: "เงินมัดจำจ่าย",
  INCOME_DEFAULT: "รายได้ (บัญชีเริ่มต้น)",
  INCOME_GOODS: "รายได้จากการขายสินค้า",
  INCOME_SERVICE: "รายได้ค่าบริการ",
  PURCHASE_DEFAULT: "ซื้อสินค้า/ต้นทุนขาย (บัญชีเริ่มต้น)",
  INVENTORY: "สินค้าคงเหลือ",
  GOODS_ISSUE_EXPENSE: "ค่าใช้จ่ายที่ปรับปรุงจากใบเบิกสินค้า",
  INVENTORY_ADJUST_GAINLOSS: "กำไร/ขาดทุนจากปรับต้นทุนสินค้า",
  EXPENSE_DEFAULT: "ค่าใช้จ่าย (บัญชีเริ่มต้น)",
  ASSET_DEFAULT: "สินทรัพย์ถาวร (บัญชีเริ่มต้น)",
  OPENING_BALANCE: "ยอดยกมา/บัญชีคู่เปิดบัญชี",
  DISCOUNT_GIVEN: "ส่วนลดจ่าย",
  DISCOUNT_RECEIVED: "ส่วนลดรับ",
  PAYMENT_FEE: "ค่าธรรมเนียมการชำระเงิน",
  BANK_FEE: "ค่าธรรมเนียมธนาคาร",
  INTEREST_INCOME: "ดอกเบี้ยรับ",
  CHEQUE_IN_TRANSIT: "เช็ครับรอนำฝาก",
  CHEQUE_PAYABLE: "เช็คจ่ายรอเรียกเก็บ",
  DEPRECIATION_EXPENSE: "ค่าเสื่อมราคา",
  ASSET_DISPOSAL_GAIN: "กำไร/ขาดทุนจากการจำหน่ายสินทรัพย์",
  TIP_REVENUE: "รายได้ทิป",
  CASH_OVER: "เงินเกินจากการนับเงินสด",
  CASH_SHORT: "เงินขาดจากการนับเงินสด",
  OWNER_DRAWINGS: "ถอนใช้ส่วนตัว",
  STAFF_WELFARE: "สวัสดิการพนักงาน (อาหาร)",
  PROMO_GOODS: "ของแถม/สินค้าตัวอย่าง",
  GOODS_WASTE: "สินค้าเสียหาย/ทำลาย/ขาด",
  CASH: "เงินสด (บัญชีเริ่มต้น)",
  BANK: "เงินฝากธนาคาร (บัญชีเริ่มต้น)",
  SUSPENSE: "บัญชีพักรายการ (9999)",
  DOUBTFUL_ALLOWANCE: "ค่าเผื่อหนี้สงสัยจะสูญ",
  DOUBTFUL_EXPENSE: "หนี้สงสัยจะสูญ (ตั้งค่าเผื่อ)",
  BAD_DEBT_EXPENSE: "หนี้สูญ",
  BAD_DEBT_RECOVERED: "หนี้สูญได้รับคืน",
  FX_GAIN: "กำไรจากอัตราแลกเปลี่ยน",
  FX_LOSS: "ขาดทุนจากอัตราแลกเปลี่ยน",
  GOODS_RECEIVED_NOT_INVOICED: "สินค้ารับแล้วรอใบแจ้งหนี้",
  // HR H3.7 ▸ mapping key ของบัญชีเงินเดือน (สร้าง/ผูกเมื่อเจ้าของเลือกสมุดเงินเดือน — gl.ts ensurePayrollLedgersInTx · ไม่อยู่ใน CHART) ◂
  PAYROLL_SALARY_EXPENSE: "เงินเดือนและค่าแรง",
  PAYROLL_SSO_EXPENSE: "เงินสมทบประกันสังคม (ส่วนนายจ้าง)",
  PAYROLL_SALARY_PAYABLE: "เงินเดือนค้างจ่าย",
  PAYROLL_SSO_PAYABLE: "เงินสมทบประกันสังคมค้างนำส่ง",
  PAYROLL_WHT_PAYABLE: "ภาษีเงินได้หัก ณ ที่จ่ายค้างนำส่ง (ภ.ง.ด.1)",
  PAYROLL_EMPLOYEE_RECEIVABLE: "ลูกหนี้พนักงาน/เงินทดรองจ่ายพนักงาน",
  PAYROLL_DAMAGES_RECOVERY: "รายได้จากการหักค่าเสียหาย/ค่าของจากพนักงาน",
  PAYROLL_OVERPAY_RECOVERY: "รับคืนเงินเดือน/ค่าคอมฯ ที่จ่ายเกิน",
};

/** ป้ายไทยของ mapping key — คีย์ "DOC:<docType>" (override ใบกำกับภาษีอัตโนมัติต่อชนิดเอกสาร) แปลด้วย docTypeLabel
 * ไม่พบใน MAPPING_KEY_LABEL และไม่ใช่ "DOC:" = คืน key ดิบ (ไม่ควรเกิด — เตือนให้เติม label ใหม่แทนที่จะซ่อนเงียบ ๆ) */
export function mappingKeyLabel(key: string): string {
  if (key.startsWith("DOC:")) return `เอกสาร: ${docTypeLabel(key.slice(4) as AccountDocType)}`;
  return MAPPING_KEY_LABEL[key] ?? key;
}

// ─────────────────── ผังบัญชี — จัดการ (P3 UI) ───────────────────

export function listLedgers(ctx: CoaCtx) {
  return prisma.accountLedger.findMany({
    where: { systemId: ctx.systemId },
    orderBy: { code: "asc" },
  });
}

export function listMappings(ctx: CoaCtx) {
  return prisma.accountMapping.findMany({
    where: { systemId: ctx.systemId },
    include: { account: { select: { code: true, name: true } } },
    orderBy: { key: "asc" },
  });
}

export async function createLedger(
  ctx: CoaCtx,
  input: {
    code: string;
    name: string;
    nameEn?: string | null;
    type: AccountLedgerType;
    cashflowActivity?: AccountCashflowActivity;
    parentId?: string | null;
  },
): Promise<{ ok: boolean; id?: string; reason?: string }> {
  const code = input.code.trim();
  if (!/^\d{3,6}$/.test(code)) return { ok: false, reason: "รหัสบัญชีต้องเป็นตัวเลข 3–6 หลัก" };
  if (!input.name.trim()) return { ok: false, reason: "ต้องระบุชื่อบัญชี" };
  const dup = await prisma.accountLedger.findFirst({
    where: { systemId: ctx.systemId, code },
    select: { id: true },
  });
  if (dup) return { ok: false, reason: `มีรหัสบัญชี ${code} อยู่แล้ว` };
  const l = await prisma.accountLedger.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      code,
      name: input.name.trim(),
      nameEn: input.nameEn?.trim() || null,
      type: input.type,
      cashflowActivity: input.cashflowActivity ?? activityFor(code),
      parentId: input.parentId || null,
      isSystem: false,
    },
    select: { id: true },
  });
  return { ok: true, id: l.id };
}

export async function updateLedger(
  ctx: CoaCtx,
  id: string,
  input: {
    name?: string;
    nameEn?: string | null;
    type?: AccountLedgerType;
    cashflowActivity?: AccountCashflowActivity;
    parentId?: string | null;
  },
): Promise<{ ok: boolean; reason?: string }> {
  const l = await prisma.accountLedger.findFirst({
    where: { id, systemId: ctx.systemId },
    select: { id: true, isSystem: true, type: true },
  });
  if (!l) return { ok: false, reason: "ไม่พบบัญชี" };
  if (input.type !== undefined && input.type !== "LIABILITY" && (await usedAsPosTipLedger(ctx, id))) return { ok: false, reason: POS_TIP_LEDGER_MSG }; // POS P2.9 ▸ fix1 H5 ◂
  // audit 1214 S2-A (S4-M4) ▸ หมวดของบัญชีที่มีรายการแล้วเปลี่ยนไม่ได้ (งวดที่ปิด/ยื่นแล้วเปลี่ยนตาม) ◂
  if (!l.isSystem && input.type !== undefined && input.type !== l.type && (await prisma.accountJournalLine.count({ where: { systemId: ctx.systemId, accountId: id } })) > 0)
    return { ok: false, reason: "บัญชีนี้มีรายการในสมุดรายวันแล้ว — เปลี่ยนหมวดไม่ได้ (เปิดบัญชีใหม่แล้วลงรายการปรับปรุงโอนยอด)" };
  // บัญชี system: แก้ชื่อได้ แต่ห้ามเปลี่ยน type/กระแสเงินสด (งบพึ่งพา code เดิม)
  await prisma.accountLedger.update({
    where: { id },
    data: {
      name: input.name?.trim() || undefined,
      nameEn: input.nameEn === undefined ? undefined : input.nameEn?.trim() || null,
      type: l.isSystem ? undefined : input.type,
      cashflowActivity: l.isSystem ? undefined : input.cashflowActivity,
      parentId: input.parentId === undefined ? undefined : input.parentId || null,
    },
  });
  return { ok: true };
}

// POS P2.9 ▸ fix1 H5 (มติ 6 · ข้อยกเว้นที่อนุมัติ): บัญชีที่ค่าตั้ง POS ใช้เป็นบัญชีพักทิป ห้ามเก็บ/เปลี่ยนชนิด (อ่านค่าตั้งอย่างเดียว) ◂
const POS_TIP_LEDGER_MSG = "บัญชีนี้เป็นบัญชีพักทิปของจุดขาย — เปลี่ยนบัญชีพักทิปในตั้งค่าการชำระเงินของ POS ก่อน";
async function usedAsPosTipLedger(ctx: CoaCtx, id: string): Promise<boolean> {
  return (await prisma.appSystem.count({ where: { tenantId: ctx.tenantId, type: "POS", settings: { path: ["pos", "tip", "ledgerAccountId"], equals: id } } })) > 0;
}

export async function archiveLedger(
  ctx: CoaCtx,
  id: string,
): Promise<{ ok: boolean; reason?: string }> {
  const l = await prisma.accountLedger.findFirst({
    where: { id, systemId: ctx.systemId },
    select: { id: true, isSystem: true },
  });
  if (!l) return { ok: false, reason: "ไม่พบบัญชี" };
  if (l.isSystem) return { ok: false, reason: "บัญชีระบบ ลบ/ปิดใช้งานไม่ได้" };
  if (await usedAsPosTipLedger(ctx, id)) return { ok: false, reason: POS_TIP_LEDGER_MSG }; // POS P2.9 ▸ fix1 H5 ◂
  const used = await prisma.accountJournalLine.count({
    where: { systemId: ctx.systemId, accountId: id },
  });
  // มี movement แล้ว → archive (ซ่อน) ไม่ลบ เพื่อคงประวัติ
  await prisma.accountLedger.update({ where: { id }, data: { archivedAt: new Date() } });
  return { ok: true, reason: used > 0 ? "มีการเคลื่อนไหวแล้ว — ปิดใช้งาน (ซ่อน) ไว้" : undefined };
}

const MAX_PINNED_LEDGER = 4;

/** ตั้ง "บัญชีที่ติดตาม" (ผังบัญชี) ใหม่ทั้งชุด (WO 2.2 §4 ข้อ 9) — เหมือน setPinnedFinanceAccounts
 * แต่เป็นฝั่ง AccountLedger · จำกัด ≤4 · ทุก id ต้องเป็นของ system นี้เท่านั้น */
export async function setPinnedLedgerAccounts(
  ctx: CoaCtx,
  ids: string[],
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const uniq = [...new Set(ids)];
  if (uniq.length > MAX_PINNED_LEDGER) return { ok: false, reason: `ปักหมุดได้สูงสุด ${MAX_PINNED_LEDGER} บัญชี` };
  const owned = await prisma.accountLedger.findMany({
    where: { id: { in: uniq }, tenantId: ctx.tenantId, systemId: ctx.systemId, archivedAt: null },
    select: { id: true },
  });
  if (owned.length !== uniq.length) return { ok: false, reason: "พบบัญชีที่ไม่ใช่ของระบบนี้" };
  await prisma.$transaction([
    prisma.accountLedger.updateMany({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, pinned: true },
      data: { pinned: false },
    }),
    ...(uniq.length
      ? [
          prisma.accountLedger.updateMany({
            where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id: { in: uniq } },
            data: { pinned: true },
          }),
        ]
      : []),
  ]);
  return { ok: true };
}

// ─── audit 1214 รอบ 2 (C5) — เตือนเมื่อผูกบัญชีผิดหมวด (เตือน ไม่บล็อก: ยืนยันแล้วบันทึกได้) ───
const LEDGER_TYPE_TH: Record<AccountLedgerType, string> = {
  ASSET: "สินทรัพย์",
  LIABILITY: "หนี้สิน",
  EQUITY: "ส่วนของเจ้าของ",
  INCOME: "รายได้",
  COGS: "ต้นทุนขาย",
  EXPENSE: "ค่าใช้จ่าย",
};
const TYPE_BY_DIGIT: Record<string, AccountLedgerType> = { "1": "ASSET", "2": "LIABILITY", "3": "EQUITY", "4": "INCOME", "5": "COGS", "6": "EXPENSE" };
/** คีย์ที่ต้องเป็นบัญชีของช่องทางเงิน (เงินสด/ธนาคาร) — คีย์อื่นต้องไม่ใช่ */
const MONEY_MAPPING_KEYS = new Set(["CASH", "BANK"]);
/** รหัสบัญชีเริ่มต้นของแต่ละคีย์ (ผังมาตรฐาน) */
export function mappingDefaultCode(key: string): string | null {
  return MAPPINGS.find(([k]) => k === key)?.[1] ?? null;
}

/**
 * ข้อความเตือนเมื่อบัญชีที่เลือกไม่เข้ากับคีย์ (null = เข้ากัน) — ตรรกะบริสุทธิ์ (หน้าจอ · REST · ข้อสอบ ใช้ตัวเดียว)
 *   หมวดคาดหวัง = หมวดของบัญชีรหัสเริ่มต้นของคีย์ในผังร้าน (ส่งมา) หรือจากหลักแรกของรหัสเริ่มต้น · ต้นทุนขาย ≈ ค่าใช้จ่าย (ไม่เตือน)
 *   + ลูกหนี้/เจ้าหนี้/ภาษี ฯลฯ ชี้ไปบัญชีของช่องทางเงิน = เตือน · เงินสด/ธนาคาร ชี้ไปบัญชีที่ไม่ใช่ช่องทางเงิน = เตือน
 */
export function mappingTypeWarning(
  key: string,
  chosen: { code: string; name: string; type: AccountLedgerType; isMoney: boolean },
  expectedType: AccountLedgerType | null,
  label: string = key,
): string | null {
  const dflt = mappingDefaultCode(key);
  if (!dflt || dflt.startsWith("9")) return null; // บัญชีพัก/คีย์ไม่รู้จัก — ไม่มีหมวดคาดหวัง
  const want = expectedType ?? TYPE_BY_DIGIT[dflt[0] ?? ""] ?? null;
  const expenseLike = (t: AccountLedgerType) => t === "COGS" || t === "EXPENSE";
  if (want && chosen.type !== want && !(expenseLike(want) && expenseLike(chosen.type))) {
    return `“${label}” ปกติใช้บัญชีหมวด${LEDGER_TYPE_TH[want]} แต่บัญชีที่เลือก ${chosen.code} ${chosen.name} เป็นหมวด${LEDGER_TYPE_TH[chosen.type]} — รายการอัตโนมัติจะลงผิดหมวดในงบ`;
  }
  // บัญชีหมวด 10xx (เงินสด · ธนาคาร · เงินสำรองจ่าย · เช็ครับระหว่างทาง) = บัญชีเงิน แม้ยังไม่ผูกช่องทาง (เช่น 1000 หัวหมวดเงินสด — กรณี G1)
  const moneyLike = chosen.isMoney || /^10\d\d(\D|$)/.test(chosen.code);
  if (dflt.startsWith("10") && !MONEY_MAPPING_KEYS.has(key)) return null; // เช็ครับระหว่างทาง ฯลฯ — คีย์ของหมวดเงินเอง
  if (MONEY_MAPPING_KEYS.has(key) && !moneyLike) {
    return `“${label}” ควรชี้ไปบัญชีของช่องทางเงิน (เงินสด/ธนาคาร) แต่ ${chosen.code} ${chosen.name} ไม่ได้ผูกกับช่องทางเงินใด`;
  }
  if (!MONEY_MAPPING_KEYS.has(key) && moneyLike) {
    return `${chosen.code} ${chosen.name} เป็นบัญชีของช่องทางเงิน (เงินสด/ธนาคาร) — ถ้าผูก “${label}” กับบัญชีนี้ ยอดเงินในช่องทางจะปนกับรายการ${label}`;
  }
  return null;
}

/** คำเตือนของการผูก key → accountId ในสมุดนี้ (อ่าน DB 3 คำสั่ง) · null = ไม่มีคำเตือน/ไม่พบบัญชี */
export async function mappingWarningFor(ctx: CoaCtx, key: string, accountId: string, label?: string): Promise<string | null> {
  const acct = await prisma.accountLedger.findFirst({ where: { id: accountId, systemId: ctx.systemId }, select: { id: true, code: true, name: true, type: true } });
  if (!acct) return null;
  const dflt = mappingDefaultCode(key);
  const [expected, money] = await Promise.all([
    dflt ? prisma.accountLedger.findFirst({ where: { systemId: ctx.systemId, code: dflt }, select: { type: true } }) : Promise.resolve(null),
    prisma.accountFinance.count({ where: { systemId: ctx.systemId, ledgerAccountId: acct.id } }),
  ]);
  return mappingTypeWarning(key, { code: acct.code, name: acct.name, type: acct.type, isMoney: money > 0 }, expected?.type ?? null, label ?? key);
}

export async function setMapping(
  ctx: CoaCtx,
  key: string,
  accountId: string,
  /** audit 1214 รอบ 2 (C5) ▸ ผู้ใช้เห็นคำเตือนหมวดบัญชีแล้วกดยืนยัน (ไม่ส่ง = ต้องยืนยันก่อนถ้ามีคำเตือน) ◂ */
  opts: { acknowledgeTypeMismatch?: boolean; label?: string } = {},
): Promise<{ ok: boolean; reason?: string; needsAck?: boolean; warning?: string }> {
  const acct = await prisma.accountLedger.findFirst({
    where: { id: accountId, systemId: ctx.systemId },
    select: { id: true },
  });
  if (!acct) return { ok: false, reason: "ไม่พบบัญชีปลายทาง" };
  // audit 1214 รอบ 2 (C5) ▸ หลัก "เตือน ไม่บล็อก": ผิดหมวด = คืนคำเตือนให้ยืนยัน (ด่านฝั่ง server — ฟอร์ม/REST/AI ทางเดียวกัน) · ยืนยันแล้ว = บันทึก ◂
  const warning = await mappingWarningFor(ctx, key, accountId, opts.label);
  if (warning && !opts.acknowledgeTypeMismatch) return { ok: false, reason: warning, needsAck: true, warning };
  if (key.startsWith("PAYROLL_")) { const g = await payrollMappingGuardH37(ctx, key, accountId); if (g) return g; } // HR H3.7 ▸ fix r1 F7: คีย์เงินเดือน = เจ้าของร้าน (DB) + หมวดบัญชีตรงคีย์ ◂
  await prisma.accountMapping.upsert({
    where: { systemId_key: { systemId: ctx.systemId, key } },
    create: { tenantId: ctx.tenantId, systemId: ctx.systemId, key, accountId },
    update: { accountId },
  });
  return { ok: true };
}

// HR H3.7 ▸ fix r1 F7 — mapping of a payroll key: the saving user (session, read from the DB) must be an accepted OWNER of ctx.tenant and
//   the ledger must be of the key's class (expense / liability / asset / income — expense keys also accept COGS) · no session (REST key) ⇒ refused
async function payrollMappingGuardH37(ctx: CoaCtx, key: string, accountId: string): Promise<{ ok: false; reason: string } | null> {
  const { payrollMappingTypeOk, PAYROLL_MAPPING_TYPE_TEXT, PAYROLL_ACCOUNTS, PAYROLL_CLASS_TH } = await import("./gl");
  const { payrollOwnerOk, HR_LINK_OWNER } = await import("./connections");
  let userId: string | null = null;
  try {
    userId = (await (await import("@/lib/core/context")).requireTenant()).user.id;
  } catch {
    userId = null;
  }
  if (!(await payrollOwnerOk(ctx.tenantId, userId))) return { ok: false, reason: HR_LINK_OWNER };
  const l = await prisma.accountLedger.findFirst({ where: { id: accountId, systemId: ctx.systemId }, select: { type: true } });
  const want = PAYROLL_ACCOUNTS.find((a) => a.key === key)?.type ?? "";
  if (!l || !payrollMappingTypeOk(key, String(l.type))) return { ok: false, reason: PAYROLL_MAPPING_TYPE_TEXT.replace("{type}", PAYROLL_CLASS_TH[want] ?? want) };
  return null;
}
// ◂ HR H3.7

// ═════════════════════════════════════════════════════════════════════════════
// ผังบัญชี V2 (WO 6.1 · DESIGN-SPEC-V2 §11.1 · เฟรม f8-chart-of-accounts.png)
//
// อยู่ในไฟล์นี้ (ไม่ใช่ coa-v2.ts) เพราะ fitness F5 ห้ามไฟล์โมดูล **ใหม่** import prisma ตรง
// (ratchet baseline 45 ไฟล์ · ลดได้อย่างเดียว) — ส่วนที่เป็นตรรกะบริสุทธิ์ (โครงต้นไม้ · ชื่อหมวด ·
// ช่วงรหัส · ป้ายภาษี/WHT · กติกาปิดใช้งาน · validate ฟอร์ม) อยู่ที่ `coa-v2.ts` และถูก import มาที่นี่
// ═════════════════════════════════════════════════════════════════════════════

import {
  buildChartTree,
  archiveBlockReason,
  naturalAmount,
  asOfCutoff,
  bkkMonthStart,
  bkkMonthKey,
  prefixOf,
  groupNameOf,
  typeFromCode,
  validateLedgerInput,
  CHART_TYPE_LABEL,
  CHART_TYPE_DIGIT,
  type ChartTree,
  type LedgerDetail,
  type LedgerMovementRow,
  type SaveLedgerInput,
  type SaveLedgerResult,
} from "./coa-v2";

/**
 * chartTree — ต้นไม้ผังบัญชี 3 ระดับ + จำนวนต่อหมวด + ยอดคงเหลือต่อบัญชี
 * งบประมาณ query: **2 ครั้ง** (รายการบัญชี · Σ debit/credit ต่อบัญชีทั้งหมด) — ประกอบต้นไม้ในหน่วยความจำ
 * (SPEC §11.1 · เพดานของ WO คือ ≤6 query ต่อการเปิดหน้า — ยอดเดือนนี้/รายละเอียดอยู่ที่ ledgerDetail)
 */
export async function chartTree(
  ctx: CoaCtx,
  opts: { q?: string; includeArchived?: boolean; asOf?: Date } = {},
): Promise<ChartTree> {
  const cutoff = asOfCutoff(opts.asOf ?? new Date());
  const [ledgers, sums] = await Promise.all([
    prisma.accountLedger.findMany({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId },
      select: {
        id: true,
        code: true,
        name: true,
        nameEn: true,
        type: true,
        isSystem: true,
        archivedAt: true,
        level: true,
      },
      orderBy: [{ code: "asc" }],
    }),
    // ยอด "ณ วันที่" — ไม่รวมรายการที่ลงวันที่ล่วงหน้า (ดู asOfCutoff ใน coa-v2.ts)
    prisma.accountJournalLine.groupBy({
      by: ["accountId"],
      where: { systemId: ctx.systemId, entry: { date: { lt: cutoff } } },
      _sum: { debit: true, credit: true },
    }),
  ]);
  const sumBy = new Map(sums.map((s) => [s.accountId, { debit: s._sum.debit ?? 0, credit: s._sum.credit ?? 0 }]));
  return buildChartTree(ledgers, sumBy, opts);
}

export async function ledgerDetail(ctx: CoaCtx, id: string, opts: { asOf?: Date } = {}): Promise<LedgerDetail | null> {
  const led = await prisma.accountLedger.findFirst({
    where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId },
  });
  if (!led) return null;

  // ยอด/รายการทั้งหมดในแผงนี้คิด "ณ วันที่ asOf" (ค่าเริ่มต้น = วันนี้) — รายการลงวันที่ล่วงหน้ายังไม่นับ
  const asOf = opts.asOf ?? new Date();
  const cutoff = asOfCutoff(asOf);
  const monthFrom = bkkMonthStart(asOf);
  const monthKey = bkkMonthKey(asOf);
  const [allSum, monthSum, lines, finance, mappings, docLineCount] = await Promise.all([
    prisma.accountJournalLine.aggregate({
      where: { systemId: ctx.systemId, accountId: id, entry: { date: { lt: cutoff } } },
      _sum: { debit: true, credit: true },
      _count: { _all: true },
    }),
    prisma.accountJournalLine.aggregate({
      where: { systemId: ctx.systemId, accountId: id, entry: { date: { gte: monthFrom, lt: cutoff } } },
      _sum: { debit: true, credit: true },
    }),
    prisma.accountJournalLine.findMany({
      where: { systemId: ctx.systemId, accountId: id, entry: { date: { lt: cutoff } } },
      select: {
        id: true,
        debit: true,
        credit: true,
        note: true,
        entry: { select: { id: true, date: true, docNo: true, memo: true, createdAt: true } },
      },
      orderBy: [{ entry: { date: "desc" } }, { entry: { createdAt: "desc" } }, { id: "desc" }],
      take: 5,
    }),
    prisma.accountFinance.findFirst({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, ledgerAccountId: id },
      select: { id: true, code: true, name: true },
    }),
    prisma.accountMapping.findMany({
      where: { systemId: ctx.systemId, accountId: id },
      select: { key: true },
      orderBy: { key: "asc" },
    }),
    prisma.accountDocumentLine.count({ where: { systemId: ctx.systemId, accountId: id } }),
  ]);

  const balanceSatang = naturalAmount(led.type, allSum._sum.debit ?? 0, allSum._sum.credit ?? 0);
  const monthDeltaSatang = naturalAmount(led.type, monthSum._sum.debit ?? 0, monthSum._sum.credit ?? 0);

  // ยอดคงเหลือสะสมย้อนหลัง: แถวใหม่สุด = ยอดคงเหลือปัจจุบัน แล้วถอยทีละบรรทัด
  let running = balanceSatang;
  const movements: LedgerMovementRow[] = lines.map((l) => {
    const row: LedgerMovementRow = {
      id: l.id,
      entryId: l.entry.id,
      date: l.entry.date,
      docNo: l.entry.docNo,
      memo: l.note ?? l.entry.memo,
      debit: l.debit,
      credit: l.credit,
      runningSatang: running,
    };
    running -= naturalAmount(led.type, l.debit, l.credit);
    return row;
  });

  // 🔴 ตัวนับสำหรับกติกา "ปิดใช้งานไม่ได้" ต้องนับ **ทุกบรรทัด** ไม่ใช่แค่ถึง asOf
  //    (บัญชีที่มีรายการลงวันที่ล่วงหน้าก็ถือว่า "ถูกใช้แล้ว")
  const journalLinesAll = await prisma.accountJournalLine.count({ where: { systemId: ctx.systemId, accountId: id } });
  const usage = {
    journalLines: journalLinesAll,
    docLines: docLineCount,
    mappings: mappings.length,
    finance: finance ? 1 : 0,
  };

  return {
    id: led.id,
    code: led.code,
    name: led.name,
    nameEn: led.nameEn,
    type: led.type,
    typeLabel: CHART_TYPE_LABEL[led.type],
    isSystem: led.isSystem,
    archivedAt: led.archivedAt,
    description: led.description,
    defaultWhtRateBp: led.defaultWhtRateBp,
    defaultWhtType: led.defaultWhtType,
    vatTreatment: led.vatTreatment,
    group1: { code: CHART_TYPE_DIGIT[led.type], name: CHART_TYPE_LABEL[led.type] },
    group2: { code: prefixOf(led.code, 2), name: groupNameOf(prefixOf(led.code, 2)) },
    group3: { code: prefixOf(led.code, 3), name: groupNameOf(prefixOf(led.code, 3)) },
    asOf,
    balanceSatang,
    monthDeltaSatang,
    monthDebitSatang: monthSum._sum.debit ?? 0,
    monthCreditSatang: monthSum._sum.credit ?? 0,
    monthKey,
    finance,
    mappingKeys: mappings.map((m) => m.key),
    movements,
    blockReason: archiveBlockReason(led.isSystem, usage),
    usage,
  };
}

/** ข้อความไทยบอกเหตุที่ "ปิดใช้งาน" ไม่ได้ · null = ปิดได้ */

export async function createLedgerV2(ctx: CoaCtx, input: SaveLedgerInput): Promise<SaveLedgerResult> {
  const fields = validateLedgerInput(input);
  if (Object.keys(fields).length) return { ok: false, fields };
  const code = input.code.trim();
  const type = typeFromCode(input.groupPrefix) ?? typeFromCode(code);
  if (!type) return { ok: false, fields: { code: "รหัสบัญชีต้องขึ้นต้นด้วย 1–6 (หมวดบัญชี)" } };

  const dup = await prisma.accountLedger.findFirst({
    where: { systemId: ctx.systemId, code },
    select: { id: true },
  });
  if (dup) return { ok: false, fields: { code: `มีรหัสบัญชี ${code} อยู่แล้ว` } };

  const l = await prisma.accountLedger.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      code,
      name: input.name.trim(),
      nameEn: input.nameEn?.trim() || null,
      type,
      cashflowActivity: code.startsWith("16") ? "INVESTING" : code.startsWith("3") ? "FINANCING" : "OPERATING",
      isSystem: false,
      level: 4,
      description: input.description?.trim() || null,
      defaultWhtRateBp: input.defaultWhtRateBp ?? null,
      defaultWhtType: input.defaultWhtType?.trim() || null,
      vatTreatment: input.vatTreatment?.trim() || null,
    },
    select: { id: true, code: true },
  });
  return { ok: true, id: l.id, code: l.code };
}

export async function updateLedgerV2(ctx: CoaCtx, id: string, input: SaveLedgerInput): Promise<SaveLedgerResult> {
  const led = await prisma.accountLedger.findFirst({
    where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, code: true, isSystem: true, type: true },
  });
  if (!led) return { ok: false, fields: { code: "ไม่พบบัญชีนี้" } };

  const fields = validateLedgerInput(input);
  const code = input.code.trim();
  // บัญชีระบบ: แก้ชื่อ/คำอธิบาย/WHT/ภาษีได้ แต่ห้ามย้ายรหัส (งบ/mapping อ้างรหัสเดิม)
  if (led.isSystem && code !== led.code) fields.code = "บัญชีระบบเปลี่ยนรหัสไม่ได้";
  // audit 1214 S2-A (S4-M4) ▸ บัญชีที่มีรายการในสมุดแล้ว เปลี่ยนรหัส/หมวดไม่ได้ — งบและรายงานอ่านรหัส/หมวดปัจจุบัน
  //   ⇒ เปลี่ยน = งวดที่ปิด/ยื่นแล้วถูกเขียนใหม่เงียบ ๆ (กติกาเดียวกับ "ปิดใช้งานได้เฉพาะบัญชีที่ยังไม่ถูกใช้") · ทางออก: เปิดบัญชีใหม่แล้วลงปรับปรุงโอนยอด ◂
  const nextType = led.isSystem ? led.type : (typeFromCode(input.groupPrefix) ?? typeFromCode(code) ?? led.type);
  if (!led.isSystem && (code !== led.code || nextType !== led.type)) {
    const posted = await prisma.accountJournalLine.count({ where: { systemId: ctx.systemId, accountId: id } });
    if (posted > 0) fields.code = `บัญชีนี้มีรายการในสมุดรายวันแล้ว ${posted} บรรทัด — เปลี่ยนรหัส/หมวดไม่ได้ (งวดที่ปิดหรือยื่นแบบแล้วจะเปลี่ยนตาม) · แก้ได้เฉพาะชื่อ/คำอธิบาย · ถ้าต้องการย้ายหมวด ให้เปิดบัญชีใหม่แล้วลงรายการปรับปรุงโอนยอด`;
  }
  if (Object.keys(fields).length) return { ok: false, fields };

  if (code !== led.code) {
    const dup = await prisma.accountLedger.findFirst({
      where: { systemId: ctx.systemId, code, NOT: { id } },
      select: { id: true },
    });
    if (dup) return { ok: false, fields: { code: `มีรหัสบัญชี ${code} อยู่แล้ว` } };
  }

  const type = typeFromCode(input.groupPrefix) ?? typeFromCode(code);
  await prisma.accountLedger.update({
    where: { id },
    data: {
      code: led.isSystem ? undefined : code,
      name: input.name.trim(),
      nameEn: input.nameEn?.trim() || null,
      type: led.isSystem || !type ? undefined : type,
      description: input.description?.trim() || null,
      defaultWhtRateBp: input.defaultWhtRateBp ?? null,
      defaultWhtType: input.defaultWhtType?.trim() || null,
      vatTreatment: input.vatTreatment?.trim() || null,
    },
  });
  return { ok: true, id, code };
}

/** เปิด/ปิดใช้งานบัญชี (SPEC §11.1 toggle) — ปิดได้เฉพาะบัญชีที่ยังไม่ถูกใช้ · กู้คืนได้เสมอ */
export async function setLedgerActive(
  ctx: CoaCtx,
  id: string,
  active: boolean,
): Promise<{ ok: true; active: boolean } | { ok: false; reason: string }> {
  const led = await prisma.accountLedger.findFirst({
    where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, isSystem: true, archivedAt: true },
  });
  if (!led) return { ok: false, reason: "ไม่พบบัญชีนี้" };

  if (active) {
    if (!led.archivedAt) return { ok: true, active: true };
    await prisma.accountLedger.update({ where: { id }, data: { archivedAt: null } });
    return { ok: true, active: true };
  }

  if (led.archivedAt) return { ok: true, active: false };
  if (await usedAsPosTipLedger(ctx, id)) return { ok: false, reason: POS_TIP_LEDGER_MSG }; // POS P2.9 ▸ fix2 H5 ◂
  const [journalLines, docLines, mappings, finance] = await Promise.all([
    prisma.accountJournalLine.count({ where: { systemId: ctx.systemId, accountId: id } }),
    prisma.accountDocumentLine.count({ where: { systemId: ctx.systemId, accountId: id } }),
    prisma.accountMapping.count({ where: { systemId: ctx.systemId, accountId: id } }),
    prisma.accountFinance.count({ where: { systemId: ctx.systemId, ledgerAccountId: id } }),
  ]);
  const reason = archiveBlockReason(led.isSystem, { journalLines, docLines, mappings, finance });
  if (reason) return { ok: false, reason };
  await prisma.accountLedger.update({ where: { id }, data: { archivedAt: new Date() } });
  return { ok: true, active: false };
}

/** รหัสบัญชีที่ใช้ไปแล้วทั้งหมด (รวมที่ปิดใช้งาน) — modal ใช้หา "รหัสถัดไปที่ว่าง" */
export async function usedLedgerCodes(ctx: CoaCtx): Promise<Set<string>> {
  const rows = await prisma.accountLedger.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { code: true },
  });
  return new Set(rows.map((r) => r.code));
}

/**
 * createLedgerFromImport — สร้างบัญชี 1 ตัวจากแถว CSV (WO 6.1 · §11.1 "นำเข้าผังบัญชี")
 * ต่างจาก createLedgerV2 ตรงที่ไม่บังคับให้เลือก "หมวดย่อย" (CSV ใช้คอลัมน์ประเภท/รหัสนำหน้าแทน)
 * และ **ไม่ทับของเดิม** — รหัสซ้ำ = คืน ok:false ให้ตัวเรียกนับเป็น "ข้าม" (นำเข้าไฟล์เดิมซ้ำ = 0 รายการใหม่)
 */
export async function createLedgerFromImport(
  ctx: CoaCtx,
  input: { code: string; name: string; nameEn?: string | null; type: string; description?: string | null },
): Promise<{ ok: boolean; id?: string; reason?: string }> {
  const code = input.code.trim();
  if (!/^\d{3,6}$/.test(code)) return { ok: false, reason: "รหัสบัญชีต้องเป็นตัวเลข 3–6 หลัก" };
  if (!input.name.trim()) return { ok: false, reason: "ต้องระบุชื่อบัญชี" };
  const type = (typeFromCode(code) === null ? null : (input.type as AccountLedgerType)) ?? null;
  if (!type) return { ok: false, reason: "รหัสบัญชีต้องขึ้นต้นด้วย 1–6 (หมวดบัญชี)" };
  try {
    const l = await prisma.accountLedger.create({
      data: {
        tenantId: ctx.tenantId,
        systemId: ctx.systemId,
        code,
        name: input.name.trim(),
        nameEn: input.nameEn?.trim() || null,
        type,
        cashflowActivity: activityFor(code),
        isSystem: false,
        level: 4,
        description: input.description?.trim() || null,
      },
      select: { id: true },
    });
    return { ok: true, id: l.id };
  } catch {
    // ชน unique(systemId, code) จากแถว/คำขออื่นที่วิ่งพร้อมกัน = ถือเป็น "ข้าม" ไม่ใช่ error
    return { ok: false, reason: `มีรหัสบัญชี ${code} อยู่แล้ว` };
  }
}

// ─────────────────── บัญชีแยกประเภท (หน้า /account/ledger — ปลายทางของลิงก์ "ดูบัญชีแยกประเภท") ───────────────────

export type LedgerRunningRow = {
  id: string;
  entryId: string;
  date: Date;
  docNo: string;
  memo: string | null;
  debit: number;
  credit: number;
  /** ยอดสะสม (Dr−Cr) หลังบรรทัดนี้ */
  running: number;
  /** ใบสำคัญนี้ถูกกลับรายการไปแล้ว (ยังต้องนับในยอด — สมุดรายวัน immutable) */
  reversed: boolean;
  /** WO B4 additive — เอกสารต้นทางของใบสำคัญ (REST ส่ง `ref{type,id}` · null = ลงมือ/ไม่มีต้นทาง) */
  refType: string | null;
  refId: string | null;
};

export type LedgerRunning = {
  opening: number;
  rows: LedgerRunningRow[];
  movementDebit: number;
  movementCredit: number;
  closing: number;
};

/**
 * ยอดยกมา + ความเคลื่อนไหวรายบรรทัด + ยอดยกไป ของบัญชีเดียวในช่วงวันที่
 *
 * 🐞 WO 6.1 รอบ 2 (บั๊กเดิมของหน้า /account/ledger): เดิมกรอง `entry.status = POSTED`
 *    แต่การกลับรายการ = ตั้งใบเดิมเป็น REVERSED (บรรทัดยังอยู่) + ลงใบตรงข้ามที่ POSTED
 *    ⇒ กรอง POSTED = เหลือแต่ "ขากลับ" ยอดในหน้าเลยเพี้ยนไปคนละทางกับ reports.ts/finance.ts/ผังบัญชี
 *    แก้: รวมทุกสถานะเหมือน reports.ts แล้วติดชิป "กลับรายการแล้ว" ให้ผู้ใช้เห็นว่าใบไหนถูกกลับ
 */
export async function ledgerRunning(
  ctx: CoaCtx,
  accountId: string,
  range: { from: Date; to: Date },
): Promise<LedgerRunning> {
  const [openAgg, lines] = await Promise.all([
    prisma.accountJournalLine.aggregate({
      where: { systemId: ctx.systemId, accountId, entry: { date: { lt: range.from } } },
      _sum: { debit: true, credit: true },
    }),
    prisma.accountJournalLine.findMany({
      where: { systemId: ctx.systemId, accountId, entry: { date: { gte: range.from, lte: range.to } } },
      select: {
        id: true,
        debit: true,
        credit: true,
        note: true,
        entry: {
          select: {
            id: true,
            date: true,
            docNo: true,
            memo: true,
            status: true,
            createdAt: true,
            refType: true,
            refId: true,
          },
        },
      },
      orderBy: [{ entry: { date: "asc" } }, { entry: { createdAt: "asc" } }, { id: "asc" }],
    }),
  ]);

  const opening = (openAgg._sum.debit ?? 0) - (openAgg._sum.credit ?? 0);
  let running = opening;
  const rows: LedgerRunningRow[] = lines.map((l) => {
    running += l.debit - l.credit;
    return {
      id: l.id,
      entryId: l.entry.id,
      date: l.entry.date,
      docNo: l.entry.docNo,
      memo: l.note ?? l.entry.memo,
      debit: l.debit,
      credit: l.credit,
      running,
      reversed: l.entry.status === "REVERSED",
      refType: l.entry.refType,
      refId: l.entry.refId,
    };
  });
  const movementDebit = rows.reduce((s, r) => s + r.debit, 0);
  const movementCredit = rows.reduce((s, r) => s + r.credit, 0);
  return { opening, rows, movementDebit, movementCredit, closing: opening + movementDebit - movementCredit };
}
