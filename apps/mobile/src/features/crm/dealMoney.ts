// รายการสินค้า + เอกสารบัญชีของดีล: ออกเอกสารได้ไหม/เพราะอะไร · ร่างที่กำลังแก้ → เนื้อที่ส่ง — ล้วน ไม่แตะ React
//   🔴 ห้ามคิดยอดเงินในไฟล์นี้: ยอดแถว/ก่อนลด/ส่วนลด/รวม มาจาก deals.get เท่านั้น · ที่นี่เปลี่ยนแค่หน่วย (บาทที่พิมพ์ ↔ สตางค์ · % ↔ bp)
import type { Deal, DealLine } from "./dealStore";
import { DEAL_MAX_SATANG, satangOf } from "./format";
import type { CrmKey } from "./strings";
import { allowed, whyOff } from "./viewerCan";

// ───────────────────────── ออกเอกสาร ─────────────────────────
export type DocKind = "quote" | "invoice";
/** 🔴 เนื้อคงที่ ผู้ใช้เปลี่ยนไม่ได้ ⇒ ไม่รู้ผลแล้วกดใหม่ = เนื้อเดิม รหัสกันซ้ำเดิม (deals.quote ยิงคนละรหัสพร้อมกันได้หลายใบ) · 30 วันเท่าปุ่มเว็บ */
export const QUOTE_DAYS = 30;
export const DOC_BODY: Readonly<Record<DocKind, object>> = { quote: { validDays: QUOTE_DAYS }, invoice: {} };
const TYPE = { quote: "QUOTATION", invoice: "INVOICE" } as const;
const dead = (status: string) => status === "VOIDED" || status === "CANCELLED";

export type DocState = "ok" | "has" | "voided" | "invoiced" | "noValue" | "differs";
type Money = Pick<Deal, "docs" | "items" | "valueSatang" | "quoteDiffers" | "can">;
/** ดูจากชนิดเอกสารจริงใน `docs` (ไม่ดูรหัสที่ดีลชี้) — เงื่อนไขเดียวกับเซิร์ฟเวอร์ (app-view.ts quoteBeforeInvoice · deals.ts quoteCore/invoiceCore) */
export function docState(kind: DocKind, d: Money): DocState {
  const mine = d.docs.filter((x) => x.type === TYPE[kind]);
  if (mine.some((x) => !dead(x.status))) return "has";
  if (mine.length) return "voided"; // เซิร์ฟเวอร์คืนใบที่ยกเลิกแล้วใบเดิมเสมอ ไม่ออกใบใหม่ให้
  if (kind === "quote" && d.docs.some((x) => x.type === TYPE.invoice && !dead(x.status))) return "invoiced";
  if (!d.items.length && d.valueSatang <= 0) return "noValue";
  if (kind === "invoice" && d.quoteDiffers) return "differs";
  return "ok";
}
const WHY: Partial<Record<DocState, CrmKey>> = { voided: "whyVoided", invoiced: "whyInvoiced", noValue: "whyNoValue", differs: "whyDiffers" };
/** เหตุผลที่ปุ่มปิดอยู่ (null = กดได้ หรือมีใบแล้ว) */
export const docWhy = (s: DocState): CrmKey | null => WHY[s] ?? null;

/** บอกในแผ่นก่อนกด (ไม่ขวาง — เว็บออกได้เหมือนกัน): เอกสารใช้ชุดเดิมขณะมีส่วนลดรออนุมัติ · ออกใบแจ้งหนี้ก่อน = ออกใบเสนอราคาไม่ได้อีก (app-view.ts quoteBeforeInvoice) */
export const docNotes = (kind: DocKind, d: Pick<Deal, "docs" | "waitingApproval">): CrmKey[] => [
  ...(d.waitingApproval ? (["docOldItems"] as const) : []),
  ...(kind === "invoice" && !d.docs.some((x) => x.type === TYPE.quote) ? (["docNoQuoteAfter"] as const) : []),
];

/** ปุ่มหลักของจอรายการสินค้า: ใบเสนอราคาก่อน · มีแล้ว/ถูกยกเลิก = ใบแจ้งหนี้ · ลูกค้าปฏิเสธใบเสนอราคา = ไม่ชวน (ยังออกได้จากเมนู ⋯) · มีครบ = ไม่มีปุ่ม */
export function nextDoc(d: Money): { kind: DocKind; off: CrmKey | null } | null {
  const q = docState("quote", d);
  if (q !== "has" && q !== "voided") return { kind: "quote", off: docWhy(q) ?? whyOff(d.can?.quote, "noRight") };
  const i = docState("invoice", d);
  const no = d.docs.filter((x) => x.type === TYPE.quote && !dead(x.status));
  if (i === "has" || (no.length && no.every((x) => x.status === "REJECTED"))) return null;
  return { kind: "invoice", off: docWhy(i) ?? whyOff(d.can?.invoice, "noRight") };
}
export const docLabel = (type: string): CrmKey => (type === "QUOTATION" ? "doc_QUOTATION" : type === "INVOICE" ? "doc_INVOICE" : "doc_OTHER");
const STATUS: Record<string, CrmKey> = { DRAFT: "ds_DRAFT", AWAITING_ACCEPT: "ds_AWAITING_ACCEPT", ACCEPTED: "ds_ACCEPTED", REJECTED: "ds_REJECTED", AWAITING_PAYMENT: "ds_AWAITING_PAYMENT", PARTIAL: "ds_PARTIAL", PAID: "ds_PAID", VOIDED: "ds_CANCEL", CANCELLED: "ds_CANCEL" };
/** สถานะที่ไม่รู้จัก = ไม่แสดง (ห้ามโชว์รหัส) */
export const docStatus = (s: string): CrmKey | null => STATUS[s] ?? null;

// ───────────────────────── แก้รายการ ─────────────────────────
export const LINES_MAX = 200;
const QTY_MAX = 999_999_999;
/** แถวที่กำลังแก้ (ข้อความตามที่พิมพ์) — `productId` จอไม่ให้แก้ แต่ต้องส่งกลับไปตามเดิม */
export type LineDraft = { key: string; name: string; qty: string; price: string; off: string; vat: number | null; note: string; productId: string | null };
export type LinesDraft = { rows: LineDraft[]; endOff: string };

const plain = (x: string) => x.replace(/,/g, "").trim();
/** bp → "5.25" */
export const pctText = (bp: number): string => String(bp / 100);
/** สตางค์ → ข้อความในช่องบาท "12,500.5" */
export const bahtText = (satang: number): string => String(satang / 100).replace(/^\d+/, (w) => w.replace(/\B(?=(\d{3})+$)/g, ","));
export const qtyText = (n: number): string => String(n).replace(/^\d+/, (w) => w.replace(/\B(?=(\d{3})+$)/g, ","));

/** ตัวเลขที่พิมพ์: ตัดอักษรอื่น · เลขไทย → อารบิก · ทศนิยมไม่เกิน `dp` */
export function typedNumber(raw: string, dp: number): string {
  const x = raw.replace(/[๐-๙]/g, (d) => String("๐๑๒๓๔๕๖๗๘๙".indexOf(d))).replace(/[^\d.]/g, "");
  const dot = x.indexOf(".");
  return dot < 0 ? x.slice(0, 9) : `${x.slice(0, dot).slice(0, 9) || "0"}.${x.slice(dot + 1).replace(/\./g, "").slice(0, dp)}`;
}

let seq = 0;
export const blankLine = (): LineDraft => ({ key: `n${++seq}`, name: "", qty: "1", price: "", off: "", vat: null, note: "", productId: null });
export const draftOfLines = (d: Pick<Deal, "items" | "discountBp">): LinesDraft => ({
  rows: d.items.map((x) => ({ key: `n${++seq}`, name: x.name, qty: String(x.qty), price: bahtText(x.unitSatang), off: x.discountBp ? pctText(x.discountBp) : "", vat: x.vatBp, note: x.note ?? "", productId: x.productId })),
  endOff: d.discountBp ? pctText(d.discountBp) : "",
});

/** % ที่พิมพ์ → bp · ว่าง = 0 · อ่านไม่ออก/เกิน 100 = null (หลักทศนิยมสองตำแหน่งเหมือนบาท → สตางค์) */
const bpOf = (off: string): number | null => {
  if (!plain(off)) return 0;
  const bp = satangOf(off);
  return bp === null || !Number.isInteger(bp) || bp > 10_000 ? null : bp;
};
const qtyOf = (x: string): number | null => {
  const s = plain(x);
  const n = Number(s);
  return /^\d+(\.\d{0,3})?$/.test(s) && n > 0 && n <= QTY_MAX ? n : null;
};
/** ปัญหาแรกของแถว (null = ใช้ได้) */
export function lineProblem(x: LineDraft): { field: "name" | "qty" | "price" | "off"; why: CrmKey } | null {
  if (!x.name.trim()) return { field: "name", why: "needItem" };
  if (qtyOf(x.qty) === null) return { field: "qty", why: "badQty" };
  const price = satangOf(x.price);
  if (price === null || !Number.isInteger(price)) return { field: "price", why: "badPrice" };
  if (price > DEAL_MAX_SATANG) return { field: "price", why: "bigPrice" };
  return bpOf(x.off) === null ? { field: "off", why: "badOff" } : null;
}
export const endOffOk = (x: string): boolean => bpOf(x) !== null;

export type LinesBody = { lines: { name: string; qty: number; unitPriceSatang: number; discountBp: number; productId?: string; vatRateBp?: number; note?: string }[]; discountBp: number };
/** เนื้อของ deals.lines.set (ทั้งชุด · ไม่มียอดรวม) · null = ยังมีแถวที่ใช้ไม่ได้ · ช่องว่างไม่ส่ง (null นับว่าส่ง) */
export function linesBody(d: LinesDraft): LinesBody | null {
  const end = bpOf(d.endOff);
  if (end === null || d.rows.length > LINES_MAX || d.rows.some((x) => lineProblem(x))) return null;
  return {
    lines: d.rows.map((x) => ({
      name: x.name.trim().replace(/\s+/g, " "),
      qty: qtyOf(x.qty)!,
      unitPriceSatang: satangOf(x.price)!,
      discountBp: bpOf(x.off)!,
      ...(x.productId ? { productId: x.productId } : {}),
      ...(x.vat === null ? {} : { vatRateBp: x.vat }),
      ...(x.note.trim() ? { note: x.note.trim() } : {}),
    })),
    discountBp: end,
  };
}
/** ชุดที่เห็นตอนเริ่มแก้ · `rev` = รุ่นของชุดนั้น (deals.get `linesRev`) ส่งเป็น `expected` — 🔴 จับไว้ตอนเปิดแผ่น ไม่อัปเดตระหว่างแก้ · ไม่มี = เซิร์ฟเวอร์รุ่นก่อน */
export type LinesBase = LinesBody & { rev?: string };
/** ชุดที่เซิร์ฟเวอร์ใช้อยู่ ในรูปเดียวกับที่ส่ง */
export const bodyOfDeal = (d: Pick<Deal, "items" | "discountBp" | "linesRev">): LinesBase => ({
  lines: d.items.map((x) => ({ name: x.name.trim().replace(/\s+/g, " "), qty: x.qty, unitPriceSatang: x.unitSatang, discountBp: x.discountBp, ...(x.productId ? { productId: x.productId } : {}), ...(x.vatBp === null ? {} : { vatRateBp: x.vatBp }), ...(x.note?.trim() ? { note: x.note.trim() } : {}) })),
  discountBp: d.discountBp,
  ...(d.linesRev ? { rev: d.linesRev } : {}),
});
/** เทียบรายการ+ส่วนลด (ไม่ดูรุ่น) */
export const sameLines = (a: LinesBody, b: LinesBody): boolean => JSON.stringify([a.lines, a.discountBp]) === JSON.stringify([b.lines, b.discountBp]);

/** คำสั่งนี้แทนที่ทั้งชุด ⇒ ก่อนส่งเทียบกับของจริงที่เพิ่งอ่าน: ตรงกับที่จะส่ง = ทำไปแล้ว · ต่างจากตอนเริ่มแก้ = คนอื่นแก้ ห้ามทับ */
export const linesStep = (x: { base: LinesBody; now: LinesBody; mine: LinesBody }): "send" | "already" | "clash" => (sameLines(x.now, x.mine) ? "already" : sameLines(x.now, x.base) ? "send" : "clash");

/** ผลที่ต้องบอกก่อนบันทึก — เซิร์ฟเวอร์ตั้งมูลค่าดีลจากรายการทุกครั้ง (deals.ts applyLinesInTx · dealTotals): ไม่มีรายการ = มูลค่าเป็นศูนย์ แม้เคยกรอกเอง
 *  offOnly = มีแต่ส่วนลดท้ายดีล ไม่มีอะไรให้ลด (ห้ามส่ง) · empty = มูลค่าเดิมจะหาย (ต้องยืนยัน) · replace = มูลค่าที่กรอกเองถูกแทนด้วยยอดรายการ (บอกในแผ่น) */
export type LinesRisk = "offOnly" | "empty" | "replace";
export function linesRisk(mine: LinesBody, now: Pick<Deal, "items" | "valueSatang">): LinesRisk | null {
  if (!mine.lines.length) return mine.discountBp > 0 ? "offOnly" : now.items.length || now.valueSatang > 0 ? "empty" : null;
  return !now.items.length && now.valueSatang > 0 ? "replace" : null;
}

declare const passed: unique symbol;
/** ใบผ่านด่านของการบันทึก — 🔴 สร้างได้จาก saveStep ที่เดียว และ useDeal.saveLines รับเฉพาะใบนี้ ⇒ จอไม่มีทางส่งโดยไม่ผ่านด่าน */
export type LinesGo = { readonly [passed]: true; mine: LinesBody; base: LinesBase; tried: boolean; /** ผู้ใช้เห็นหน้ายืนยันแล้วว่ามูลค่าเดิมจะหาย */ sure: boolean };
export type SaveStep = { do: "stop"; bad: CrmKey } | { do: "close" } | { do: "ask" } | { do: "send"; go: LinesGo };
/** กดบันทึก (หรือยืนยัน) แล้วทำอะไร · `asking` = หน้ายืนยันกำลังแสดงอยู่ตอนกด · `tried` = ครั้งก่อนไม่รู้ผล */
export function saveStep(x: { draft: LinesDraft; base: LinesBase; now: Pick<Deal, "items" | "valueSatang">; tried: boolean; asking: boolean }): SaveStep {
  if (!endOffOk(x.draft.endOff)) return { do: "stop", bad: "badOff" };
  const mine = linesBody(x.draft);
  if (!mine) return { do: "stop", bad: "needItem" };
  if (sameLines(mine, x.base) && !x.tried) return { do: "close" };
  const risk = linesRisk(mine, x.now);
  if (risk === "offOnly") return { do: "stop", bad: "offNeedsItem" };
  if (risk === "empty" && !x.asking) return { do: "ask" };
  return { do: "send", go: { mine, base: x.base, tried: x.tried, sure: risk === "empty" } as LinesGo };
}

/** เปิดแผ่นพร้อมร่างที่ค้างจากครั้งก่อน (บันทึกล้มหลังปิดแผ่น): ของจริงยังเหมือนตอนเริ่มแก้ = คืนร่าง · ไม่งั้นเริ่มจากของจริง */
export type LinesKept = { draft: LinesDraft; base: LinesBase };
export function openLines(d: Pick<Deal, "items" | "discountBp" | "linesRev">, kept?: LinesKept): { draft: LinesDraft; base: LinesBase; from: "server" | "kept" | "already" | "clash" } {
  const now = bodyOfDeal(d);
  if (!kept) return { draft: draftOfLines(d), base: now, from: "server" };
  const mine = linesBody(kept.draft);
  if (mine && sameLines(now, mine)) return { draft: draftOfLines(d), base: now, from: "already" };
  return sameLines(now, kept.base) ? { draft: kept.draft, base: now, from: "kept" } : { draft: draftOfLines(d), base: now, from: "clash" };
}

/** รูปที่เซิร์ฟเวอร์ใช้ปิดเบอร์/อีเมลในข้อความ (serialize.ts maskContactValue) */
export const hasMasked = (x: string | null | undefined): boolean => !!x && /x{5,}\d{1,3}(?!\d)|\*\*\*@/i.test(x);
/** แก้รายการได้ไหม — 🔴 คำสั่งส่งทั้งชุด: มีแถวที่ถูกปิดเบอร์ = ส่งกลับไปแล้วข้อความจริงจะหาย จึงปิดทั้งจอแก้ */
export function linesWhy(d: Pick<Deal, "items" | "waitingApproval" | "stageId" | "stages" | "can">): CrmKey | null {
  if (d.stages.find((x) => x.id === d.stageId)?.kind !== "OPEN") return "closedLines";
  if (!allowed(d.can?.lines)) return "cannotLines";
  if (d.waitingApproval) return "waitApproval";
  return d.items.some((x) => hasMasked(x.name) || hasMasked(x.note)) ? "hiddenLines" : null;
}

/** บรรทัดรองของแถว: ส่วนลด · ภาษี (จำนวน × ราคา จอประกอบเอง) */
export function lineNotes(x: Pick<DealLine, "discountBp" | "vatBp" | "priceChanged">): { key: CrmKey; pct?: string }[] {
  return [
    ...(x.discountBp ? [{ key: "lineOff" as const, pct: pctText(x.discountBp) }] : []),
    ...(x.vatBp === null ? [] : x.vatBp < 0 ? [{ key: "vatNone" as const }] : [{ key: "vatRate" as const, pct: pctText(x.vatBp) }]),
    ...(x.priceChanged ? [{ key: "priceMoved" as const }] : []),
  ];
}
