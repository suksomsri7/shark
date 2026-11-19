// legal-lookup.ts — ACC T7.7 ความรู้กฎหมายของเลขา: แหล่งเดียว = ตารางค่ากฎหมาย (T0.2) + ทะเบียนคำเตือน (T0.4)
//
// 🔴 เลขาพูดตัวเลข/อัตรา/กำหนดเวลา/ข้อความกฎหมายภาษีบัญชีไทยได้จากที่นี่เท่านั้น (กติกาใน persona ACCOUNTANT_RULES)
// 🔴 ทุกแถวมี `certainty` จากป้าย: VERIFIED (V/V2) = พูดเป็นกฎพร้อมอ้างอิงได้ · SYSTEM_DEFAULT (S/U) = "ค่าเริ่มต้นของระบบ … โปรดตรวจกับนักบัญชีของร้าน"
//    · SHOP_SETTING = ค่าที่ร้านตั้งเอง (บอกว่าเป็นของร้าน ไม่ใช่ของกฎหมาย)
// 🔴 ผลถึงผู้ใช้ไม่มี path ภายใน / ชื่อ skill / ป้ายตัวอักษร · ไม่มีคำว่า "ถูกกฎหมาย" · แถวที่หมดอายุไม่ถูกคืนเป็นค่าปัจจุบัน
// 🔴 ไม่ใช่คำปรึกษากฎหมาย (disclaimer ทุกคำตอบ)

import {
  COMPLIANCE_KEY_LABEL_TH,
  COMPLIANCE_KEY_UNIT_TH,
  SYSTEM_ETAX_TS_ROWS,
  SYSTEM_INPUT_VAT_LATE_CLAIM_ROWS,
  SYSTEM_RECEIPT_DUTY_ROWS,
  SYSTEM_WHT_FORM_ROWS,
  SYSTEM_WHT_MINIMUM_ROWS,
  WHT_INCOME_LABEL_TH,
  FILING_FORM_LABEL_TH,
  type LegalTag,
} from "@/lib/core/settings/legal/th-tax-2569";
import {
  LEGAL_WARNINGS,
  LEGAL_WARNING_CODES,
  CHECK_WITH_ACCOUNTANT_TH,
  publicCitationTh,
  publicNoteTh,
  type LegalWarningCode,
} from "@/lib/core/settings/legal/warnings";
import { bkkYmd, bookTaxViewFrom, complianceViewFrom, loadBookLegal, type BookCtx } from "./legal-values";
import { accountNow } from "./clock";

export const LEGAL_TABLES = ["vat", "wht", "deadline", "book", "compliance", "input_vat_late_claim", "receipt_duty", "wht_minimum", "wht_form", "etax_ts"] as const;
export type LegalTable = (typeof LEGAL_TABLES)[number];

export const LEGAL_TABLE_LABEL_TH: Record<LegalTable, string> = {
  vat: "อัตราภาษีมูลค่าเพิ่ม",
  wht: "อัตราภาษีหัก ณ ที่จ่าย (ตามประเภทเงินได้ × ผู้จ่าย × ผู้รับ × ช่องทาง)",
  deadline: "กำหนดยื่นแบบภาษี (ภ.พ.30 · ภ.ง.ด. · แบบรายปี)",
  book: "กติกาสมุดบัญชี · ค่าเสื่อม · เกณฑ์จด VAT · ค่ารับรอง/บริจาค · หนี้สูญ · อากรแสตมป์ · ค่าเช่ารถ",
  compliance: "ระยะเก็บบัญชี/เอกสาร · เงินประกันหอพัก",
  input_vat_late_claim: "เพดานเดือนที่ยังใช้ภาษีซื้อได้ (ใช้ข้ามเดือน)",
  receipt_duty: "ยอดที่ต้องออกใบรับ (ใบเสร็จ)",
  wht_minimum: "ยอดขั้นต่ำที่ต้องหักภาษี ณ ที่จ่าย",
  wht_form: "แบบ ภ.ง.ด. และช่องบน 50 ทวิ ตามผู้รับ/ประเภทเงินได้",
  etax_ts: "e-Tax Invoice แบบประทับรับรองเวลา (Time Stamp)",
};

/** คำค้น → ตาราง (เลขาส่งคำถามเป็นข้อความได้ · ไม่ตรงอะไรเลย = ยังไม่มีข้อมูลอ้างอิง) */
const TOPIC_WORDS: Record<LegalTable, RegExp> = {
  vat: /vat rate|ภาษีมูลค่าเพิ่ม|อัตรา\s?vat|\bvat\b|7%|เจ็ดเปอร์เซ็นต์/i,
  wht: /withholding|หัก\s?ณ\s?ที่จ่าย|wht|ค่าบริการ|ค่าเช่า|ค่าจ้าง|ค่านายหน้า|ดอกเบี้ย|เงินปันผล/i,
  deadline: /deadline|กำหนดยื่น|ยื่นภายใน|วันที่ยื่น|ภ\.?พ\.?\s?30|ภ\.?ง\.?ด\.?\s?(1|3|53|50|51|90|94)|filing/i,
  book: /สมุด|ลงบัญชีภายใน|ค่าเสื่อม|depreciation|เกณฑ์จด|1\.8\s?ล้าน|ค่ารับรอง|บริจาค|หนี้สูญ|bad debt|อากร|stamp|รถยนต์|ปิดบัญชี/i,
  compliance: /เก็บเอกสาร|เก็บบัญชี|retention|เงินประกัน|หอพัก|กี่ปี/i,
  input_vat_late_claim: /ภาษีซื้อ|input vat|เคลม|ข้ามเดือน|หกเดือน|6 เดือน/i,
  receipt_duty: /ใบรับ|ใบเสร็จ|receipt/i,
  wht_minimum: /ขั้นต่ำ|1,?000\s?บาท|minimum/i,
  wht_form: /50\s?ทวิ|แบบไหน|ช่องที่|wht form|ภ\.?ง\.?ด\.?\s?54/i,
  etax_ts: /e-?tax|time ?stamp|ประทับ(รับรอง)?เวลา/i,
};

export type Certainty = "VERIFIED" | "SYSTEM_DEFAULT" | "SHOP_SETTING";
export const CERTAINTY_TH: Record<Certainty, string> = {
  VERIFIED: "อ้างอิงแหล่งทางการ",
  SYSTEM_DEFAULT: "ค่าเริ่มต้นของระบบ (ยังไม่ยืนยันจากแหล่งทางการ)",
  SHOP_SETTING: "ค่าที่ร้านตั้งเอง",
};
export const HEDGE_TH = `ค่าเริ่มต้นของระบบ — ${CHECK_WITH_ACCOUNTANT_TH}`;
export const NOT_COVERED_TH = "ระบบยังไม่มีข้อมูลอ้างอิงเรื่องนี้ — โปรดตรวจกับนักบัญชีของร้านหรือกรมสรรพากร";
export const DISCLAIMER_TH = "ข้อมูลจากตารางค่ากฎหมายและทะเบียนคำเตือนของระบบ เพื่อช่วยทำบัญชี — ไม่ใช่คำปรึกษากฎหมาย";

export const certaintyOf = (tag: LegalTag | string | null | undefined, origin: "SHOP" | "SYSTEM" = "SYSTEM"): Certainty =>
  origin === "SHOP" || tag === "SHOP" ? "SHOP_SETTING" : tag === "V" || tag === "V2" ? "VERIFIED" : "SYSTEM_DEFAULT";

export type LegalLookupRow = {
  table: LegalTable;
  tableLabel: string;
  label: string;
  valueLabel: string;
  from: string | null;
  to: string | null;
  certainty: Certainty;
  certaintyLabel: string;
  lawTh: string;
  noteTh: string;
  /** ประโยคที่เลขาพูดได้ตรง ๆ — ผูกถ้อยคำกับความมั่นใจแล้ว */
  statementTh: string;
};

export type LegalLookupWarning = {
  code: LegalWarningCode;
  titleTh: string;
  certainty: Certainty;
  certaintyLabel: string;
  needsAck: boolean;
  lawTh: string;
  statementTh: string;
};

/** ประโยคของแถว — VERIFIED: กฎ + อ้างอิง · SYSTEM_DEFAULT: ค่าเริ่มต้นของระบบ + ตรวจกับนักบัญชี (ไม่มีคำว่า "ต้อง") · SHOP: ค่าที่ร้านตั้งเอง */
export function rowStatementTh(c: Certainty, label: string, valueLabel: string, lawTh: string): string {
  if (c === "VERIFIED") return `${label}: ${valueLabel}${lawTh ? ` (อ้างอิง: ${lawTh})` : ""}`;
  if (c === "SHOP_SETTING") return `ค่าที่ร้านตั้งเอง: ${label} ${valueLabel} — เป็นค่าตั้งของร้าน ไม่ใช่ค่าจากตารางกฎหมายของระบบ`;
  return `ค่าเริ่มต้นของระบบ: ${hedged(label)} ${valueLabel} — ${CHECK_WITH_ACCOUNTANT_TH}`;
}

/** ข้อความของค่าที่ยังไม่ยืนยัน: ไม่พูดเป็นหน้าที่ตามกฎหมาย ("ต้อง" → "ควร" — ระดับคำแนะนำของค่าเริ่มต้น) */
export function hedged(text: string): string {
  return text.replace(/ต้อง/g, "ควร");
}

/** ข้อความหลักของคำเตือนโดยไม่มีพารามิเตอร์ (ช่องที่ขาดแสดง "…") */
function sampleMessage(code: LegalWarningCode): string {
  const p = new Proxy({} as Record<string, string | number>, { get: (_t, k) => (typeof k === "string" ? "…" : undefined), has: () => true });
  try {
    return LEGAL_WARNINGS[code].messageTh(p);
  } catch {
    return LEGAL_WARNINGS[code].titleTh;
  }
}

export function warningEntry(code: LegalWarningCode): LegalLookupWarning {
  const d = LEGAL_WARNINGS[code];
  const certainty = certaintyOf(d.tag);
  const lawTh = d.lawTh || publicCitationTh(d.citation);
  const statementTh =
    certainty === "VERIFIED"
      ? `${d.titleTh}: ${sampleMessage(code)}${lawTh ? ` (อ้างอิง: ${lawTh})` : ""}`
      : `ค่าเริ่มต้นของระบบเตือนเรื่อง: ${hedged(d.titleTh)} — ${CHECK_WITH_ACCOUNTANT_TH}`;
  return { code, titleTh: d.titleTh, certainty, certaintyLabel: CERTAINTY_TH[certainty], needsAck: d.ack, lawTh, statementTh };
}

const coversYmd = (r: { from: string | null; to: string | null }, ymd: string) => (r.from === null || r.from <= ymd) && (r.to === null || ymd <= r.to);
const baht = (satang: number) => `${(satang / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} บาท`;

function row(table: LegalTable, r: { label: string; valueLabel: string; from: string | null; to: string | null; tag: string; origin?: "SHOP" | "SYSTEM"; source: string; note?: string | null }): LegalLookupRow {
  const certainty = certaintyOf(r.tag, r.origin ?? "SYSTEM");
  const lawTh = certainty === "SHOP_SETTING" ? "" : publicCitationTh(r.source);
  return {
    table,
    tableLabel: LEGAL_TABLE_LABEL_TH[table],
    label: r.label,
    valueLabel: r.valueLabel,
    from: r.from,
    to: r.to,
    certainty,
    certaintyLabel: CERTAINTY_TH[certainty],
    lawTh,
    noteTh: certainty === "VERIFIED" ? publicNoteTh(r.note ?? "") : "",
    statementTh: rowStatementTh(certainty, r.label, r.valueLabel, lawTh),
  };
}

/** แถวที่มีผล ณ วันที่ของตารางหนึ่ง (แถวร้านชนะแถวระบบตามตัวเลือกเดียวกับระบบ · หมดอายุ = ไม่คืน) */
export async function tableRowsAt(ctx: BookCtx, table: LegalTable, date: Date, filter?: { incomeType?: string }): Promise<LegalLookupRow[]> {
  const ymd = bkkYmd(date);
  if (table === "vat" || table === "wht" || table === "deadline" || table === "book") {
    const legal = await loadBookLegal(ctx);
    const view = bookTaxViewFrom(legal, date);
    return view.tables[table]
      .filter((r) => r.inEffect)
      .filter((r) => !filter?.incomeType || table !== "wht" || r.dims.incomeType === filter.incomeType)
      .map((r) => row(table, { label: r.dimsLabel, valueLabel: r.valueLabel, from: r.from, to: r.to, tag: r.tag, origin: r.origin, source: r.source, note: r.note }));
  }
  if (table === "compliance") {
    const legal = await loadBookLegal(ctx);
    return complianceViewFrom(legal, date)
      .effective.filter((e) => e.value !== null)
      .map((e) => row(table, { label: COMPLIANCE_KEY_LABEL_TH[e.key], valueLabel: `${e.value} ${COMPLIANCE_KEY_UNIT_TH[e.key]}`, from: null, to: null, tag: e.tag ?? "S", origin: e.origin === "SHOP" ? "SHOP" : "SYSTEM", source: e.source, note: e.note }));
  }
  if (table === "input_vat_late_claim")
    return SYSTEM_INPUT_VAT_LATE_CLAIM_ROWS.filter((r) => coversYmd(r, ymd)).map((r) => row(table, { label: "ใช้ภาษีซื้อในเดือนหลังได้ไม่เกิน (นับแต่เดือนถัดจากเดือนที่ออกใบกำกับ)", valueLabel: `${r.value} เดือน`, from: r.from, to: r.to, tag: r.tag, source: r.source, note: r.note }));
  if (table === "receipt_duty")
    return SYSTEM_RECEIPT_DUTY_ROWS.filter((r) => coversYmd(r, ymd)).map((r) => row(table, { label: `ออกใบรับเมื่อรับเงินแต่ละครั้งเกิน — ${r.labelTh}`, valueLabel: baht(r.value ?? 0), from: r.from, to: r.to, tag: r.tag, source: r.source, note: r.note }));
  if (table === "wht_minimum")
    return SYSTEM_WHT_MINIMUM_ROWS.filter((r) => coversYmd(r, ymd)).map((r) => row(table, { label: "หัก ณ ที่จ่ายเมื่อยอดตามสัญญารายหนึ่ง ๆ ตั้งแต่", valueLabel: baht(r.value ?? 0), from: r.from, to: r.to, tag: r.tag, source: r.source, note: r.note }));
  if (table === "wht_form")
    return SYSTEM_WHT_FORM_ROWS.filter((r) => coversYmd(r, ymd))
      .filter((r) => !filter?.incomeType || r.incomeTypes === "ANY" || r.incomeTypes.includes(filter.incomeType))
      .map((r) =>
        row(table, {
          label: `${r.incomeTypes === "ANY" ? "เงินได้ประเภทอื่น" : r.incomeTypes.map((t) => WHT_INCOME_LABEL_TH[t] ?? t).join("/")} · ผู้รับ ${r.recipient}`,
          valueLabel: `${FILING_FORM_LABEL_TH[r.form as keyof typeof FILING_FORM_LABEL_TH] ?? r.form}${r.certBox ? ` · 50 ทวิ ช่อง (${r.certBox})` : " · ไม่มีช่องบน 50 ทวิ"}`,
          from: r.from,
          to: r.to,
          tag: r.tag,
          source: r.source,
          note: r.note,
        }),
      );
  return SYSTEM_ETAX_TS_ROWS.map((r) => row("etax_ts", { label: r.labelTh, valueLabel: String(r.value), from: null, to: null, tag: r.tag, source: r.source, note: r.note }));
}

/** รหัสคำเตือนที่เกี่ยวกับตารางหนึ่ง (ตามคำนำหน้ารหัส) */
const TABLE_WARNING_PREFIX: Record<LegalTable, RegExp> = {
  vat: /^(PP30_|OUTPUT_VAT_|TAX_INVOICE_|SALE_WITHOUT_VAT|VAT_|FILED_PERIOD_VAT|GOODS_TAX_INVOICE|PAYMENT_TAX_INVOICE|DEPOSIT_)/,
  wht: /^WHT_/,
  deadline: /^(WHT_FILING_DUE|PP30_ADDITIONAL|FILED_PERIOD_)/,
  book: /^(JV_|BOOK|DEP_|BAD_DEBT|STAMP|ENTERTAINMENT|DONATION|VAT_REG|FISCAL|TAX_ADD_BACK|ASSET_)/,
  compliance: /^(SHOP_|PAPER_|DORM_DEPOSIT)/,
  input_vat_late_claim: /^INPUT_VAT_/,
  receipt_duty: /^RECEIPT_/,
  wht_minimum: /^WHT_(BELOW_MINIMUM|MINIMUM)/,
  wht_form: /^WHT_(FORM|CERT|PAID_WITHOUT|CREDIT)/,
  etax_ts: /^ETAX_/,
};

export type LegalLookupResult = {
  asOf: string;
  query: string | null;
  covered: boolean;
  tables: { table: LegalTable; label: string }[];
  rows: LegalLookupRow[];
  warnings: LegalLookupWarning[];
  notCoveredTh: string | null;
  disclaimerTh: string;
};

/**
 * ค้นค่ากฎหมาย ณ วันที่: `table` (เลือกตรง) หรือ `q` (ข้อความคำถาม → ตารางที่ตรง) · ไม่ส่งทั้งสอง = รายชื่อตาราง
 * ไม่ตรงตารางไหน/ไม่มีแถวที่มีผล = covered:false + "ระบบยังไม่มีข้อมูลอ้างอิงเรื่องนี้"
 */
export async function lookupLegal(ctx: BookCtx, input: { table?: LegalTable; q?: string; date?: string; incomeType?: string }): Promise<LegalLookupResult> {
  const date = input.date ? new Date(`${input.date}T12:00:00+07:00`) : accountNow();
  const asOf = bkkYmd(date);
  const q = input.q?.trim() || null;
  const list = LEGAL_TABLES.map((t) => ({ table: t, label: LEGAL_TABLE_LABEL_TH[t] }));
  if (!input.table && !q) return { asOf, query: null, covered: true, tables: list, rows: [], warnings: [], notCoveredTh: null, disclaimerTh: DISCLAIMER_TH };
  const tables: LegalTable[] = input.table ? [input.table] : LEGAL_TABLES.filter((t) => TOPIC_WORDS[t].test(q ?? ""));
  if (tables.length === 0) return { asOf, query: q, covered: false, tables: [], rows: [], warnings: [], notCoveredTh: NOT_COVERED_TH, disclaimerTh: DISCLAIMER_TH };
  const rows = (await Promise.all(tables.map((t) => tableRowsAt(ctx, t, date, { incomeType: input.incomeType })))).flat();
  const codes = LEGAL_WARNING_CODES.filter((c) => tables.some((t) => TABLE_WARNING_PREFIX[t].test(c)));
  const warnings = codes.map(warningEntry);
  const covered = rows.length > 0;
  return {
    asOf,
    query: q,
    covered,
    tables: tables.map((t) => ({ table: t, label: LEGAL_TABLE_LABEL_TH[t] })),
    rows,
    warnings,
    notCoveredTh: covered ? null : NOT_COVERED_TH,
    disclaimerTh: DISCLAIMER_TH,
  };
}

/** ทะเบียนคำเตือนทั้งชุด (ค้นด้วยรหัส/คำ · แบ่งหน้า) — ทุกรหัสเข้าถึงได้ผ่านเครื่องมือ */
export function searchLegalWarnings(input: { code?: string; q?: string; page?: number; pageSize?: number }): { rows: LegalLookupWarning[]; total: number; page: number; pageCount: number; disclaimerTh: string } {
  const all = LEGAL_WARNING_CODES.map(warningEntry);
  const q = input.q?.trim().toLowerCase() ?? "";
  const hit = all.filter((w) => (!input.code || w.code === input.code) && (!q || w.code.toLowerCase().includes(q) || w.titleTh.toLowerCase().includes(q) || w.statementTh.toLowerCase().includes(q)));
  const size = Math.min(Math.max(input.pageSize ?? 40, 1), 200);
  const pageCount = Math.max(1, Math.ceil(hit.length / size));
  const page = Math.min(Math.max(input.page ?? 1, 1), pageCount);
  return { rows: hit.slice((page - 1) * size, page * size), total: hit.length, page, pageCount, disclaimerTh: DISCLAIMER_TH };
}
