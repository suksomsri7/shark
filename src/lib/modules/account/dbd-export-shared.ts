// ACC T6.13 ▸ ส่งออกงบตามผังสำหรับกรอก DBD e-Filing — ส่วนคำนวณล้วน (ไม่แตะฐานข้อมูล) · design note ledger/wo-notes/T6.13.md
//
//   ผังบรรทัด = รายการย่อตาม "ประกาศกรมพัฒนาธุรกิจการค้า เรื่อง กำหนดรายการย่อที่ต้องมีในงบการเงิน พ.ศ. 2566" (ลว. 27 ต.ค. 2566)
//     แบบ 1 = ห้างหุ้นส่วนจดทะเบียน · แบบ 2 = บริษัทจำกัด — ส่วน 1 งบฐานะการเงิน + ส่วน 2.7 งบกำไรขาดทุน จำแนกค่าใช้จ่ายตามหน้าที่ แบบหลายขั้น
//     (เลข/ชื่อบรรทัดคัดจากไฟล์แบบของ DBD — แหล่ง/วันที่/sha256 ใน T6.13.md) · ตัดบรรทัดงบการเงินรวม (*1) ออก (ร้านทำงบเฉพาะกิจการ)
//   🔴 ไม่ใช่แม่แบบ DBD XBRL in Excel (ดาวน์โหลดได้หลังเข้าสู่ระบบ DBD e-Filing ต่อนิติบุคคลเท่านั้น — ไม่ได้มา) · ไม่สร้าง XBRL · ไม่ใช่ไฟล์ยื่น
//   หน่วยเงิน = สตางค์ (จำนวนเต็ม) ทุกช่อง
import type { AccountLedgerType } from "@prisma/client";

export const DBD_FORMS = ["1", "2"] as const;
export type DbdForm = (typeof DBD_FORMS)[number];
export const DBD_FORM_LABEL_TH: Record<DbdForm, string> = {
  "1": "แบบ 1 — ห้างหุ้นส่วนจดทะเบียน",
  "2": "แบบ 2 — บริษัทจำกัด",
};
export const DBD_SOURCE_TH = "ประกาศกรมพัฒนาธุรกิจการค้า เรื่อง กำหนดรายการย่อที่ต้องมีในงบการเงิน พ.ศ. 2566";
export const DBD_EXPORT_TITLE_TH = "ส่งออกงบตามผังสำหรับกรอก DBD e-Filing — ไม่ใช่ไฟล์ยื่น";

export type DbdStatement = "BS" | "PL";
export type DbdSide = "ASSET" | "LIAB" | "EQUITY" | "PL_INCOME" | "PL_EXPENSE";
/** item = บรรทัดที่รับยอดจากบัญชี · total = บรรทัดรวมที่คำนวณ */
export type DbdLineDef = { no: string; nameTh: string; statement: DbdStatement; kind: "item" | "total"; side?: DbdSide; level: number };

// ── ส่วน 1 งบฐานะการเงิน (บรรทัดเหมือนกันทั้งแบบ 1 และแบบ 2 จนถึง 4.8) ──
const BS_COMMON: DbdLineDef[] = [
  { no: "1", nameTh: "สินทรัพย์หมุนเวียน", statement: "BS", kind: "total", level: 0 },
  ...([
    ["1.1", "เงินสดและรายการเทียบเท่าเงินสด"],
    ["1.2", "เงินลงทุนชั่วคราว"],
    ["1.3", "ลูกหนี้การค้าและลูกหนี้หมุนเวียนอื่น"],
    ["1.4", "มูลค่าของงานส่วนที่เสร็จแต่ยังไม่ถึงกำหนดเรียกชำระเงิน - หมุนเวียน"],
    ["1.5", "เงินให้กู้ยืมระยะสั้น"],
    ["1.6", "สินค้าคงเหลือ"],
    ["1.7", "สินทรัพย์ภาษีเงินได้ของงวดปัจจุบัน"],
    ["1.8", "สินทรัพย์ชีวภาพหมุนเวียน"],
    ["1.9", "สินทรัพย์หมุนเวียนอื่น"],
    ["1.10", "สินทรัพย์ไม่หมุนเวียนที่ถือไว้เพื่อขาย - หมุนเวียน"],
  ] as const).map(([no, nameTh]) => ({ no, nameTh, statement: "BS" as const, kind: "item" as const, side: "ASSET" as const, level: 1 })),
  { no: "2", nameTh: "สินทรัพย์ไม่หมุนเวียน", statement: "BS", kind: "total", level: 0 },
  ...([
    ["2.1", "เงินฝากธนาคารที่มีภาระค้ำประกัน"],
    ["2.2", "เงินลงทุนในบริษัทย่อย"],
    ["2.3", "เงินลงทุนในการร่วมค้า"],
    ["2.4", "เงินลงทุนในบริษัทร่วม"],
    ["2.5", "เงินลงทุนระยะยาวอื่น"],
    ["2.6", "ลูกหนี้การค้าและลูกหนี้ไม่หมุนเวียนอื่น"],
    ["2.7", "เงินให้กู้ยืมระยะยาว"],
    ["2.8", "มูลค่าของงานส่วนที่เสร็จแต่ยังไม่ถึงกำหนดเรียกชำระเงิน - ไม่หมุนเวียน"],
    ["2.9", "อสังหาริมทรัพย์เพื่อการลงทุน"],
    ["2.10", "ที่ดิน อาคารและอุปกรณ์"],
    ["2.11", "ค่าความนิยม"],
    ["2.12", "สินทรัพย์ไม่มีตัวตน"],
    ["2.13", "สินทรัพย์ชีวภาพไม่หมุนเวียน"],
    ["2.14", "สินทรัพย์ภาษีเงินได้รอการตัดบัญชี"],
    ["2.15", "สินทรัพย์ไม่หมุนเวียนอื่น"],
    ["2.16", "สินทรัพย์ไม่หมุนเวียนที่ถือไว้เพื่อขาย - ไม่หมุนเวียน"],
  ] as const).map(([no, nameTh]) => ({ no, nameTh, statement: "BS" as const, kind: "item" as const, side: "ASSET" as const, level: 1 })),
  { no: "A", nameTh: "รวมสินทรัพย์", statement: "BS", kind: "total", level: 0 },
  { no: "3", nameTh: "หนี้สินหมุนเวียน", statement: "BS", kind: "total", level: 0 },
  ...([
    ["3.1", "เงินเบิกเกินบัญชีและเงินกู้ยืมระยะสั้นจากสถาบันการเงิน"],
    ["3.2", "เจ้าหนี้การค้าและเจ้าหนี้หมุนเวียนอื่น"],
    ["3.3", "เงินรับล่วงหน้าส่วนที่เกินกว่างานส่วนที่เสร็จ - หมุนเวียน"],
    ["3.4", "ส่วนของหนี้สินระยะยาวที่ถึงกำหนดชำระภายในหนึ่งปี"],
    ["3.5", "ส่วนของหนี้สินตามสัญญาเช่าเงินทุนที่ถึงกำหนดชำระภายในหนึ่งปี"],
    ["3.6", "เงินกู้ยืมระยะสั้น"],
    ["3.7", "ภาษีเงินได้นิติบุคคลค้างจ่าย"],
    ["3.8", "ประมาณการหนี้สินหมุนเวียนสำหรับผลประโยชน์พนักงาน"],
    ["3.9", "ประมาณการหนี้สินระยะสั้นอื่น"],
    ["3.10", "หนี้สินหมุนเวียนอื่น"],
  ] as const).map(([no, nameTh]) => ({ no, nameTh, statement: "BS" as const, kind: "item" as const, side: "LIAB" as const, level: 1 })),
  { no: "4", nameTh: "หนี้สินไม่หมุนเวียน", statement: "BS", kind: "total", level: 0 },
  ...([
    ["4.1", "เงินกู้ยืมระยะยาว"],
    ["4.2", "หนี้สินตามสัญญาเช่าเงินทุน"],
    ["4.3", "เจ้าหนี้การค้าและเจ้าหนี้ไม่หมุนเวียนอื่น"],
    ["4.4", "เงินรับล่วงหน้าส่วนที่เกินกว่างานส่วนที่เสร็จ - ไม่หมุนเวียน"],
    ["4.5", "หนี้สินภาษีเงินได้รอการตัดบัญชี"],
    ["4.6", "ประมาณการหนี้สินไม่หมุนเวียนสำหรับผลประโยชน์พนักงาน"],
    ["4.7", "ประมาณการหนี้สินระยะยาวอื่น"],
    ["4.8", "หนี้สินไม่หมุนเวียนอื่น"],
  ] as const).map(([no, nameTh]) => ({ no, nameTh, statement: "BS" as const, kind: "item" as const, side: "LIAB" as const, level: 1 })),
  { no: "L", nameTh: "รวมหนี้สิน", statement: "BS", kind: "total", level: 0 },
];

const eq = (rows: readonly (readonly [string, string, number])[]): DbdLineDef[] =>
  rows.map(([no, nameTh, level]) => ({ no, nameTh, statement: "BS" as const, kind: "item" as const, side: "EQUITY" as const, level }));

/** แบบ 2 ส่วนของผู้ถือหุ้น (เฉพาะกิจการ) — ทุนจดทะเบียน 5.1.1 เป็นข้อมูลแสดง ไม่ใช่ยอดคงเหลือ ⇒ ไม่อยู่ในผังยอด */
const BS_EQUITY_2: DbdLineDef[] = [
  { no: "5", nameTh: "ส่วนของผู้ถือหุ้น", statement: "BS", kind: "total", level: 0 },
  ...eq([
    ["5.1.2.1", "ทุนที่ชำระแล้ว — หุ้นบุริมสิทธิ", 2],
    ["5.1.2.2", "ทุนที่ชำระแล้ว — หุ้นสามัญ", 2],
    ["5.2.1", "ส่วนเกินมูลค่าหุ้นบุริมสิทธิ", 2],
    ["5.2.2", "ส่วนเกินมูลค่าหุ้นสามัญ", 2],
    ["5.3", "ส่วนเกิน (ต่ำกว่า) ทุนอื่น", 1],
    ["5.4.1.1", "กำไร (ขาดทุน) สะสม จัดสรรแล้ว — ทุนสำรองตามกฎหมาย", 2],
    ["5.4.1.2", "กำไร (ขาดทุน) สะสม จัดสรรแล้ว — อื่น ๆ", 2],
    ["5.4.2", "กำไร (ขาดทุน) สะสม ยังไม่ได้จัดสรร", 2],
    ["5.5", "ส่วนได้เสีย - ทุนอื่น", 1],
    ["5.6", "องค์ประกอบอื่นของส่วนของผู้ถือหุ้น", 1],
  ]),
  { no: "LE", nameTh: "รวมหนี้สินและส่วนของผู้ถือหุ้น", statement: "BS", kind: "total", level: 0 },
];
const BS_EQUITY_1: DbdLineDef[] = [
  { no: "5", nameTh: "ส่วนของผู้เป็นหุ้นส่วน", statement: "BS", kind: "total", level: 0 },
  ...eq([
    ["5.1", "ทุนของผู้เป็นหุ้นส่วนแต่ละคน", 1],
    ["5.2", "ส่วนเกิน (ต่ำกว่า) ทุนอื่น", 1],
    ["5.3", "กำไร (ขาดทุน) สะสมยังไม่ได้แบ่ง", 1],
    ["5.4", "ส่วนได้เสีย - ทุนอื่น", 1],
    ["5.5", "องค์ประกอบอื่นของส่วนของผู้เป็นหุ้นส่วน", 1],
  ]),
  { no: "LE", nameTh: "รวมหนี้สินและส่วนของผู้เป็นหุ้นส่วน", statement: "BS", kind: "total", level: 0 },
];

/** ส่วน 2.7 งบกำไรขาดทุน จำแนกค่าใช้จ่ายตามหน้าที่ – แบบหลายขั้น (เหมือนกันทั้งแบบ 1 และ 2 · ไม่มีบรรทัดแบ่งปันกำไรของงบรวม) */
const PL_27: DbdLineDef[] = [
  { no: "1", nameTh: "รายได้จากการขายหรือการให้บริการ", statement: "PL", kind: "item", side: "PL_INCOME", level: 0 },
  { no: "3", nameTh: "ต้นทุนขายหรือต้นทุนการให้บริการ", statement: "PL", kind: "item", side: "PL_EXPENSE", level: 0 },
  { no: "GP", nameTh: "กำไร (ขาดทุน) ขั้นต้น", statement: "PL", kind: "total", level: 0 },
  { no: "2", nameTh: "รายได้อื่น", statement: "PL", kind: "item", side: "PL_INCOME", level: 0 },
  { no: "BX", nameTh: "กำไร (ขาดทุน) ก่อนค่าใช้จ่าย", statement: "PL", kind: "total", level: 0 },
  { no: "4", nameTh: "ค่าใช้จ่ายในการขาย", statement: "PL", kind: "item", side: "PL_EXPENSE", level: 0 },
  { no: "5", nameTh: "ค่าใช้จ่ายในการบริหาร", statement: "PL", kind: "item", side: "PL_EXPENSE", level: 0 },
  { no: "6", nameTh: "ค่าใช้จ่ายอื่น", statement: "PL", kind: "item", side: "PL_EXPENSE", level: 0 },
  { no: "TX", nameTh: "รวมค่าใช้จ่าย", statement: "PL", kind: "total", level: 0 },
  { no: "7", nameTh: "ส่วนแบ่งกำไร (ขาดทุน) ของบริษัทย่อย การร่วมค้า และบริษัทร่วม ที่ใช้วิธีส่วนได้เสีย", statement: "PL", kind: "item", side: "PL_INCOME", level: 0 },
  { no: "8", nameTh: "กำไร (ขาดทุน) ก่อนต้นทุนทางการเงินและภาษีเงินได้", statement: "PL", kind: "total", level: 0 },
  { no: "9", nameTh: "ต้นทุนทางการเงิน", statement: "PL", kind: "item", side: "PL_EXPENSE", level: 0 },
  { no: "10", nameTh: "กำไร (ขาดทุน) ก่อนภาษีเงินได้", statement: "PL", kind: "total", level: 0 },
  { no: "11", nameTh: "ภาษีเงินได้", statement: "PL", kind: "item", side: "PL_EXPENSE", level: 0 },
  { no: "12", nameTh: "กำไร (ขาดทุน) สุทธิ", statement: "PL", kind: "total", level: 0 },
];

export function dbdLines(form: DbdForm): { bs: DbdLineDef[]; pl: DbdLineDef[] } {
  return { bs: [...BS_COMMON, ...(form === "2" ? BS_EQUITY_2 : BS_EQUITY_1)], pl: PL_27 };
}
/** รหัสบรรทัดที่จับคู่ได้ = "BS:<เลข>" / "PL:<เลข>" */
export const lineKey = (l: Pick<DbdLineDef, "statement" | "no">) => `${l.statement}:${l.no}`;
export function itemLineKeys(form: DbdForm): string[] {
  const { bs, pl } = dbdLines(form);
  return [...bs, ...pl].filter((l) => l.kind === "item").map(lineKey);
}

// ── การจับคู่บัญชี → บรรทัด (ค่าตั้งของร้าน `account.dbd.lineMapping` + ค่าเริ่มต้นของระบบ) ──
/** แถวจับคู่: บัญชีรหัส from..to (to ว่าง = รหัสเดียว · เทียบแบบตัวอักษร) → บรรทัด `line` ของแบบ `form` */
export type DbdMapRow = { form: DbdForm; from: string; to: string | null; line: string; note?: string };
/** กำไรสะสมของระบบ (กำไรปีก่อน ๆ + กำไรปีนี้ที่ยังไม่ปิดเข้าบัญชีทุน) — ไม่ใช่บัญชีในผัง ⇒ ลงบรรทัดกำไรสะสมเสมอ */
export const VIRTUAL_RE_CODE = "@RE";
const RE_LINE: Record<DbdForm, string> = { "1": "BS:5.3", "2": "BS:5.4.2" };

/** ค่าเริ่มต้นจากผังบัญชีมาตรฐานของ SHARK (coa.ts) — ร้านทับได้ทุกแถว (แถวของร้านชนะเสมอ) */
const DEFAULT_COMMON: [string, string | null, string][] = [
  ["1000", "1049", "BS:1.1"],
  ["1100", "1109", "BS:1.3"],
  ["1130", null, "BS:1.9"],
  ["1150", "1160", "BS:1.9"],
  ["1200", "1299", "BS:1.6"],
  ["1600", "1699", "BS:2.10"],
  ["2100", null, "BS:3.2"],
  ["2170", null, "BS:3.2"], // สินค้ารับแล้วรอใบแจ้งหนี้ (audit 1214 M1: เดิม 2150)
  ["2300", null, "BS:3.2"],
  ["2110", "2199", "BS:3.10"], // เงินรับล่วงหน้า 2110 · เงินเดือนค้างจ่าย 2120 (HR) · ภาษีหัก 2130 · เงินประกันผู้เช่า 2140–2149 · ประกันสังคมค้างนำส่ง 2150 (HR) · เก็บแทน 2160
  ["2200", "2299", "BS:3.10"],
  ["4000", "4099", "PL:1"],
  ["4800", "4899", "PL:1"],
  ["4900", "4999", "PL:2"],
  ["5000", "5999", "PL:3"],
  ["6000", "6299", "PL:5"],
  ["6300", "6399", "PL:4"],
  ["6400", "6989", "PL:5"],
  ["6915", null, "PL:6"],
  ["6920", null, "PL:6"],
  ["6990", null, "PL:11"],
];
const DEFAULT_EQUITY: Record<DbdForm, [string, string | null, string][]> = {
  "2": [["3000", null, "BS:5.1.2.2"], ["3800", null, "BS:5.4.2"], ["3999", null, "BS:5.4.2"]], // 3100 ถอนใช้ส่วนตัว — ไม่มีในบริษัท ⇒ ไม่จับคู่ (ขึ้นรายการ "ยังไม่ได้จับคู่")
  "1": [["3000", "3199", "BS:5.1"], ["3800", null, "BS:5.3"], ["3999", null, "BS:5.3"]],
};
export function defaultDbdMapping(form: DbdForm): DbdMapRow[] {
  return [...DEFAULT_COMMON, ...DEFAULT_EQUITY[form]].map(([from, to, line]) => ({ form, from, to, line }));
}

const inRange = (code: string, r: DbdMapRow) => code >= r.from && code <= (r.to ?? r.from);
const width = (r: DbdMapRow) => {
  const a = Number(r.from), b = Number(r.to ?? r.from);
  return Number.isFinite(a) && Number.isFinite(b) ? b - a : (r.to ?? r.from) === r.from ? 0 : 1e9;
};
/** แถวที่แคบที่สุดชนะ (รหัสเดียว > ช่วงแคบ > ช่วงกว้าง) · เท่ากัน = แถวหลังสุดในรายการ */
function pick(code: string, rows: DbdMapRow[]): DbdMapRow | null {
  let best: { r: DbdMapRow; w: number; i: number } | null = null;
  rows.forEach((r, i) => {
    if (!inRange(code, r)) return;
    const w = width(r);
    if (!best || w < best.w || (w === best.w && i > best.i)) best = { r, w, i };
  });
  return (best as { r: DbdMapRow } | null)?.r ?? null;
}

export type DbdResolve = { line: string; source: "SHOP" | "DEFAULT" | "SYSTEM" } | { line: null; reason: string };
/** บรรทัดของบัญชีหนึ่ง: แถวของร้านก่อน → ค่าเริ่มต้น · บรรทัดต้องอยู่ในแบบนี้และอยู่งบเดียวกับชนิดบัญชี */
export function resolveDbdLine(form: DbdForm, code: string, type: AccountLedgerType | "VIRTUAL", shopRows: DbdMapRow[]): DbdResolve {
  if (code === VIRTUAL_RE_CODE) return { line: RE_LINE[form], source: "SYSTEM" };
  const shop = pick(code, shopRows.filter((r) => r.form === form));
  const hit = shop ?? pick(code, defaultDbdMapping(form));
  if (!hit) return { line: null, reason: "ยังไม่ได้จับคู่บรรทัด" };
  const valid = new Set(itemLineKeys(form));
  if (!valid.has(hit.line)) return { line: null, reason: `บรรทัด ${hit.line} ไม่มีใน${DBD_FORM_LABEL_TH[form]}` };
  const want: DbdStatement = type === "ASSET" || type === "LIABILITY" || type === "EQUITY" || type === "VIRTUAL" ? "BS" : "PL";
  if (!hit.line.startsWith(`${want}:`)) return { line: null, reason: `จับคู่ไว้กับ${hit.line.startsWith("BS:") ? "งบฐานะการเงิน" : "งบกำไรขาดทุน"} แต่บัญชีนี้อยู่${want === "BS" ? "งบฐานะการเงิน" : "งบกำไรขาดทุน"}` };
  const def = [...dbdLines(form).bs, ...dbdLines(form).pl].find((l) => lineKey(l) === hit.line)!;
  if (want === "BS") {
    const side = type === "ASSET" ? "ASSET" : type === "LIABILITY" ? "LIAB" : "EQUITY";
    if (def.side !== side) return { line: null, reason: `บรรทัด ${hit.line} เป็นฝั่ง${SIDE_TH[def.side!]} แต่บัญชีนี้เป็น${SIDE_TH[side]}` };
  }
  return { line: hit.line, source: shop ? "SHOP" : "DEFAULT" };
}
const SIDE_TH: Record<DbdSide, string> = { ASSET: "สินทรัพย์", LIAB: "หนี้สิน", EQUITY: "ส่วนของเจ้าของ", PL_INCOME: "รายได้", PL_EXPENSE: "ค่าใช้จ่าย" };

// ── ตัวสร้างงบตามผัง ──
/** ยอดของบัญชีหนึ่งในงวด — เครื่องหมายตามธรรมชาติของงบ (สินทรัพย์/ค่าใช้จ่าย = เดบิต+ · หนี้สิน/ทุน/รายได้ = เครดิต+) */
export type DbdAcct = { code: string; name: string; type: AccountLedgerType | "VIRTUAL"; amount: number };
export type DbdPeriodInput = { label: string; bs: DbdAcct[]; pl: DbdAcct[]; tb: { assets: number; liabilities: number; equity: number; netProfit: number; balanced: boolean; currentPeriodProfit: number } };
export type DbdOutLine = { key: string; no: string; nameTh: string; kind: "item" | "total"; level: number; current: number; prior: number | null; accounts: string[] };
export type DbdUnmapped = { code: string; name: string; statement: DbdStatement; current: number; prior: number | null; reason: string };
export type DbdCheck = { id: string; labelTh: string; expected: number; actual: number; ok: boolean };
export type DbdExport = {
  form: DbdForm;
  formLabelTh: string;
  sourceTh: string;
  titleTh: string;
  currentLabel: string;
  priorLabel: string | null;
  bs: DbdOutLine[];
  pl: DbdOutLine[];
  unmapped: DbdUnmapped[];
  checks: DbdCheck[];
  ok: boolean;
};

function sumLines(acc: DbdAcct[], form: DbdForm, shop: DbdMapRow[]) {
  const by = new Map<string, { amt: number; codes: string[] }>();
  const un: { a: DbdAcct; reason: string }[] = [];
  for (const a of acc) {
    const r = resolveDbdLine(form, a.code, a.type, shop);
    if (r.line === null) {
      un.push({ a, reason: r.reason });
      continue;
    }
    const cur = by.get(r.line) ?? { amt: 0, codes: [] };
    cur.amt += a.amount;
    if (a.code !== VIRTUAL_RE_CODE) cur.codes.push(a.code);
    by.set(r.line, cur);
  }
  return { by, un };
}

function fill(defs: DbdLineDef[], by: Map<string, { amt: number; codes: string[] }>): Map<string, { amt: number; codes: string[] }> {
  const out = new Map<string, { amt: number; codes: string[] }>();
  const v = (no: string, st: DbdStatement) => out.get(`${st}:${no}`)?.amt ?? 0;
  for (const d of defs) if (d.kind === "item") out.set(lineKey(d), by.get(lineKey(d)) ?? { amt: 0, codes: [] });
  const sumPrefix = (st: DbdStatement, p: string) => defs.filter((d) => d.kind === "item" && d.statement === st && (d.no === p || d.no.startsWith(`${p}.`))).reduce((s, d) => s + v(d.no, st), 0);
  const put = (no: string, st: DbdStatement, amt: number) => out.set(`${st}:${no}`, { amt, codes: [] });
  if (defs[0]?.statement === "BS") {
    put("1", "BS", sumPrefix("BS", "1"));
    put("2", "BS", sumPrefix("BS", "2"));
    put("A", "BS", v("1", "BS") + v("2", "BS"));
    put("3", "BS", sumPrefix("BS", "3"));
    put("4", "BS", sumPrefix("BS", "4"));
    put("L", "BS", v("3", "BS") + v("4", "BS"));
    put("5", "BS", sumPrefix("BS", "5"));
    put("LE", "BS", v("L", "BS") + v("5", "BS"));
  } else {
    // ค่าใช้จ่าย (ต้นทุน/ค่าใช้จ่าย/ต้นทุนการเงิน/ภาษี) เป็นบวก — บรรทัดกำไรหักออก
    put("GP", "PL", v("1", "PL") - v("3", "PL"));
    put("BX", "PL", v("GP", "PL") + v("2", "PL"));
    put("TX", "PL", v("4", "PL") + v("5", "PL") + v("6", "PL"));
    put("8", "PL", v("BX", "PL") - v("TX", "PL") + v("7", "PL"));
    put("10", "PL", v("8", "PL") - v("9", "PL"));
    put("12", "PL", v("10", "PL") - v("11", "PL"));
  }
  return out;
}

export function buildDbdExport(input: { form: DbdForm; shopRows: DbdMapRow[]; current: DbdPeriodInput; prior: DbdPeriodInput | null }): DbdExport {
  const { form, shopRows } = input;
  const defs = dbdLines(form);
  const run = (p: DbdPeriodInput) => {
    const bs = sumLines(p.bs, form, shopRows);
    const pl = sumLines(p.pl, form, shopRows);
    return { bs, pl, bsF: fill(defs.bs, bs.by), plF: fill(defs.pl, pl.by) };
  };
  const cur = run(input.current);
  const pri = input.prior ? run(input.prior) : null;

  const lines = (ds: DbdLineDef[], c: Map<string, { amt: number; codes: string[] }>, p: Map<string, { amt: number; codes: string[] }> | null): DbdOutLine[] =>
    ds.map((d) => {
      const k = lineKey(d);
      const codes = [...new Set([...(c.get(k)?.codes ?? []), ...(p?.get(k)?.codes ?? [])])].sort();
      return { key: k, no: d.no, nameTh: d.nameTh, kind: d.kind, level: d.level, current: c.get(k)?.amt ?? 0, prior: p ? (p.get(k)?.amt ?? 0) : null, accounts: codes };
    });

  // บัญชีที่ยังไม่ได้จับคู่ (รวมงวดปัจจุบัน + งวดก่อน — ยอดงวดที่ไม่มี = 0)
  const unmapped = new Map<string, DbdUnmapped>();
  const addUn = (list: { a: DbdAcct; reason: string }[], st: DbdStatement, which: "current" | "prior") => {
    for (const { a, reason } of list) {
      const k = `${st}:${a.code}`;
      const u = unmapped.get(k) ?? { code: a.code, name: a.name, statement: st, current: 0, prior: input.prior ? 0 : null, reason };
      if (which === "current") u.current += a.amount;
      else u.prior = (u.prior ?? 0) + a.amount;
      unmapped.set(k, u);
    }
  };
  addUn(cur.bs.un, "BS", "current");
  addUn(cur.pl.un, "PL", "current");
  if (pri) {
    addUn(pri.bs.un, "BS", "prior");
    addUn(pri.pl.un, "PL", "prior");
  }

  // ตรวจกระทบยอด — ต่อแต่ละงวด
  const checks: DbdCheck[] = [];
  const chk = (id: string, labelTh: string, expected: number, actual: number) => checks.push({ id, labelTh, expected, actual, ok: expected === actual });
  const per = (tag: string, p: DbdPeriodInput, r: ReturnType<typeof run>) => {
    const g = (k: string) => (k.startsWith("BS:") ? r.bsF : r.plF).get(k)?.amt ?? 0;
    const unSum = (st: DbdStatement, side?: (a: DbdAcct) => boolean) =>
      (st === "BS" ? r.bs.un : r.pl.un).filter((x) => (side ? side(x.a) : true)).reduce((s, x) => s + x.a.amount, 0);
    const unPl = r.pl.un.reduce((s, x) => s + (x.a.type === "INCOME" ? x.a.amount : -x.a.amount), 0);
    chk(`${tag}.TB`, `${p.label}: งบทดลองสมดุล (เดบิต = เครดิต)`, 1, p.tb.balanced ? 1 : 0);
    chk(`${tag}.A`, `${p.label}: รวมสินทรัพย์ตามผัง + ที่ยังไม่จับคู่ = สินทรัพย์ตามสมุด`, p.tb.assets, g("BS:A") + unSum("BS", (a) => a.type === "ASSET"));
    chk(`${tag}.L`, `${p.label}: รวมหนี้สินตามผัง + ที่ยังไม่จับคู่ = หนี้สินตามสมุด`, p.tb.liabilities, g("BS:L") + unSum("BS", (a) => a.type === "LIABILITY"));
    chk(`${tag}.E`, `${p.label}: รวมส่วนของเจ้าของตามผัง + ที่ยังไม่จับคู่ = ส่วนของเจ้าของตามสมุด (รวมกำไรสะสม)`, p.tb.equity, g("BS:5") + unSum("BS", (a) => a.type === "EQUITY" || a.type === "VIRTUAL"));
    chk(`${tag}.BAL`, `${p.label}: รวมสินทรัพย์ = รวมหนี้สินและส่วนของเจ้าของ (ตามผัง)`, g("BS:A"), g("BS:LE"));
    chk(`${tag}.NP`, `${p.label}: กำไรสุทธิตามผัง + ที่ยังไม่จับคู่ = กำไรสุทธิตามสมุด`, p.tb.netProfit, g("PL:12") + unPl);
    chk(`${tag}.NPBS`, `${p.label}: กำไรสุทธิของงวด = กำไรปีนี้ในส่วนของเจ้าของ (งบฐานะ)`, p.tb.currentPeriodProfit, p.tb.netProfit);
  };
  per("C", input.current, cur);
  if (pri && input.prior) per("P", input.prior, pri);
  if (unmapped.size) chk("UNMAPPED", "บัญชีที่มียอดแต่ยังไม่ได้จับคู่บรรทัด", 0, unmapped.size);

  return {
    form,
    formLabelTh: DBD_FORM_LABEL_TH[form],
    sourceTh: `${DBD_SOURCE_TH} · ${DBD_FORM_LABEL_TH[form]} (ส่วน 1 งบฐานะการเงิน · ส่วน 2.7 งบกำไรขาดทุน จำแนกค่าใช้จ่ายตามหน้าที่ แบบหลายขั้น)`,
    titleTh: DBD_EXPORT_TITLE_TH,
    currentLabel: input.current.label,
    priorLabel: input.prior?.label ?? null,
    bs: lines(defs.bs, cur.bsF, pri?.bsF ?? null),
    pl: lines(defs.pl, cur.plF, pri?.plF ?? null),
    unmapped: [...unmapped.values()].sort((a, b) => a.code.localeCompare(b.code)),
    checks,
    ok: checks.every((c) => c.ok),
  };
}

/** แผ่น CSV ของการส่งออก — บรรทัดแรก ๆ = ป้ายร่าง + ชื่อการส่งออก + ที่มาของผัง (ทุกแผ่น) */
export type DbdSheet = { id: "bs" | "pl" | "equity" | "unmapped" | "checks"; titleTh: string; preamble: string[]; headers: string[]; rows: (string | number)[][] };
const baht = (s: number) => s / 100;
export function dbdSheets(x: DbdExport, draftLabelTh: string, equity: { headers: string[]; rows: (string | number)[][] } | null): DbdSheet[] {
  const pre = (t: string) => [draftLabelTh, x.titleTh, x.sourceTh, t];
  const head = ["เลขบรรทัดตามแบบ", "รายการ", `${x.currentLabel} (บาท)`, ...(x.priorLabel ? [`${x.priorLabel} (บาท)`] : []), "บัญชีที่รวมอยู่"];
  const row = (l: DbdOutLine) => [l.kind === "item" ? l.no : "", l.nameTh, baht(l.current), ...(x.priorLabel ? [baht(l.prior ?? 0)] : []), l.accounts.join(" ")];
  const sheets: DbdSheet[] = [
    { id: "bs", titleTh: "งบฐานะการเงิน", preamble: pre("งบฐานะการเงิน"), headers: head, rows: x.bs.map(row) },
    { id: "pl", titleTh: "งบกำไรขาดทุน", preamble: pre("งบกำไรขาดทุน (2.7 จำแนกค่าใช้จ่ายตามหน้าที่ แบบหลายขั้น)"), headers: head, rows: x.pl.map(row) },
  ];
  if (equity) sheets.push({ id: "equity", titleTh: "งบการเปลี่ยนแปลงส่วนของเจ้าของ (รูปแบบของ SHARK)", preamble: [draftLabelTh, x.titleTh, "งบการเปลี่ยนแปลงส่วนของเจ้าของ — รูปแบบของ SHARK (ไม่ใช่ส่วนที่ 3 ของแบบ DBD) · ผู้ทำบัญชีจัดเข้าช่องของแบบเอง"], headers: equity.headers, rows: equity.rows });
  sheets.push({
    id: "unmapped",
    titleTh: "บัญชีที่ยังไม่ได้จับคู่",
    preamble: pre("บัญชีที่มียอดแต่ยังไม่ได้จับคู่บรรทัด — ยอดเหล่านี้ไม่อยู่ในงบตามผัง"),
    headers: ["รหัสบัญชี", "ชื่อบัญชี", "งบ", `${x.currentLabel} (บาท)`, ...(x.priorLabel ? [`${x.priorLabel} (บาท)`] : []), "เหตุผล"],
    rows: x.unmapped.map((u) => [u.code, u.name, u.statement === "BS" ? "งบฐานะการเงิน" : "งบกำไรขาดทุน", baht(u.current), ...(x.priorLabel ? [baht(u.prior ?? 0)] : []), u.reason]),
  });
  sheets.push({
    id: "checks",
    titleTh: "ตรวจกระทบยอด",
    preamble: pre("ตรวจกระทบยอดกับสมุดบัญชี"),
    headers: ["รหัสตรวจ", "รายการตรวจ", "ค่าที่ควรเป็น", "ค่าที่ได้", "ผล"],
    rows: x.checks.map((c) => [c.id, c.labelTh, c.id.endsWith(".TB") || c.id === "UNMAPPED" ? c.expected : baht(c.expected), c.id.endsWith(".TB") || c.id === "UNMAPPED" ? c.actual : baht(c.actual), c.ok ? "ผ่าน" : "ไม่ผ่าน"]),
  });
  return sheets;
}
