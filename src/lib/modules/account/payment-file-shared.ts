// ACC T6.10 ▸ ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) — ส่วนคำนวณล้วน: ตัวจัดรูปแบบช่อง · ตรวจข้อมูลผู้รับ · สร้างเนื้อไฟล์ · design note ledger/wo-notes/T6.10.md
//   🔴 ไม่ใช่รูปแบบของธนาคารใด (ยังไม่มีคู่มือทางการ) · ระบบไม่ส่งไฟล์ไปธนาคาร · ไม่โอนเงิน
//   ยอดเงินเป็นสตางค์ (จำนวนเต็ม) ทุกช่อง
import type { PayfileTemplate } from "@/lib/core/settings/defs/account";

export const PAYFILE_TITLE_TH = "ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) — ตรวจกับธนาคารก่อนใช้";
export const PAYFILE_FIELD_LABEL_TH: Record<string, string> = {
  seq: "ลำดับ",
  payeeName: "ชื่อบัญชีผู้รับ",
  bankCode: "รหัสธนาคาร",
  bankName: "ชื่อธนาคาร",
  accountNo: "เลขบัญชี",
  amount: "จำนวนเงิน",
  date: "วันที่โอน",
  reference: "อ้างอิง",
  docNos: "เลขเอกสาร",
  taxId: "เลขผู้เสียภาษีผู้รับ",
  email: "อีเมลผู้รับ",
  fixed: "ค่าคงที่",
};
/** รูปแบบจำนวนเงิน: 0.00 = บาททศนิยม 2 ตำแหน่ง · 0.00_NODOT = สตางค์ไม่มีจุด (เช่น 150050) · SATANG = เหมือน 0.00_NODOT */
export const PAYFILE_AMOUNT_FORMATS = ["0.00", "0.00_NODOT", "#,##0.00"] as const;
/** รูปแบบวันที่ — BBBB = ปี พ.ศ. */
export const PAYFILE_DATE_FORMATS = ["DD/MM/YYYY", "YYYYMMDD", "DDMMYYYY", "YYYY-MM-DD", "DD/MM/BBBB", "DDMMBBBB"] as const;
/** รูปแบบเลขบัญชี: DIGITS = ตัดขีด/ช่องว่างเหลือตัวเลข · AS_IS = ตามที่กรอก */
export const PAYFILE_ACCOUNT_FORMATS = ["DIGITS", "AS_IS"] as const;

/** แม่แบบตั้งต้นของระบบ — CSV ทั่วไป (ไม่ใช่รูปแบบของธนาคารใด) */
export const PAYFILE_DEFAULT_TEMPLATE: PayfileTemplate = {
  id: "generic-csv",
  name: "CSV ทั่วไป (แม่แบบตั้งต้นของระบบ)",
  layout: "DELIMITED",
  delimiter: ",",
  quote: true,
  headerRow: true,
  lineEnding: "CRLF",
  encoding: "UTF8_BOM",
  columns: [
    { field: "seq", header: "ลำดับ", width: null, align: "LEFT", pad: " ", format: null, value: null },
    { field: "payeeName", header: "ชื่อบัญชีผู้รับ", width: null, align: "LEFT", pad: " ", format: null, value: null },
    { field: "bankName", header: "ธนาคาร", width: null, align: "LEFT", pad: " ", format: null, value: null },
    { field: "bankCode", header: "รหัสธนาคาร", width: null, align: "LEFT", pad: " ", format: null, value: null },
    { field: "accountNo", header: "เลขบัญชี", width: null, align: "LEFT", pad: " ", format: "DIGITS", value: null },
    { field: "amount", header: "จำนวนเงิน (บาท)", width: null, align: "LEFT", pad: " ", format: "0.00", value: null },
    { field: "date", header: "วันที่โอน", width: null, align: "LEFT", pad: " ", format: "DD/MM/YYYY", value: null },
    { field: "reference", header: "อ้างอิง", width: null, align: "LEFT", pad: " ", format: null, value: null },
    { field: "docNos", header: "เลขเอกสาร", width: null, align: "LEFT", pad: " ", format: null, value: null },
  ],
  headerTemplate: null,
  trailerTemplate: null,
};

export type PayfileItem = {
  seq: number;
  documentId: string;
  docNo: string | null;
  contactId: string;
  payeeName: string;
  bankCode: string | null;
  bankName: string | null;
  accountNo: string;
  taxId: string | null;
  email: string | null;
  grossSatang: number;
  whtSatang: number;
  amountSatang: number;
  reference: string;
};

// ── ตัวจัดรูปแบบช่อง ──
const pad2 = (n: number) => String(n).padStart(2, "0");
export function fmtAmount(satang: number, format: string | null): string {
  const neg = satang < 0;
  const a = Math.abs(Math.round(satang));
  const baht = Math.floor(a / 100);
  const st = pad2(a % 100);
  let s: string;
  if (format === "0.00_NODOT") s = `${baht}${st}`;
  else if (format === "#,##0.00") s = `${baht.toLocaleString("en-US")}.${st}`;
  else s = `${baht}.${st}`;
  return neg ? `-${s}` : s;
}
/** ymd = "YYYY-MM-DD" (วันที่ไทย) */
export function fmtDate(ymd: string, format: string | null): string {
  const [y, m, d] = ymd.split("-");
  const be = String(Number(y) + 543);
  switch (format) {
    case "YYYYMMDD": return `${y}${m}${d}`;
    case "DDMMYYYY": return `${d}${m}${y}`;
    case "YYYY-MM-DD": return `${y}-${m}-${d}`;
    case "DD/MM/BBBB": return `${d}/${m}/${be}`;
    case "DDMMBBBB": return `${d}${m}${be}`;
    default: return `${d}/${m}/${y}`;
  }
}
export const digitsOnly = (s: string) => s.replace(/\D+/g, "");

// ── ตรวจข้อมูลผู้รับ (ก่อนใส่ในไฟล์) ──
export type PayeeCheck = { ok: boolean; missing: string[] };
/** ต้องมี: ชื่อบัญชีผู้รับ · เลขบัญชี (ตัวเลข 6–20 หลักหลังตัดขีด) · ธนาคาร (ชื่อหรือรหัสอย่างใดอย่างหนึ่ง) */
export function checkPayee(p: { payAccountName?: string | null; payAccountNo?: string | null; payBankName?: string | null; payBankCode?: string | null }): PayeeCheck {
  const missing: string[] = [];
  if (!(p.payAccountName ?? "").trim()) missing.push("ชื่อบัญชีผู้รับ");
  const no = digitsOnly(p.payAccountNo ?? "");
  if (!no) missing.push("เลขบัญชี");
  else if (no.length < 6 || no.length > 20) missing.push("เลขบัญชี (ต้องเป็นตัวเลข 6–20 หลัก)");
  if (!(p.payBankName ?? "").trim() && !(p.payBankCode ?? "").trim()) missing.push("ธนาคาร");
  return { ok: missing.length === 0, missing };
}

// ── สร้างเนื้อไฟล์ ──
export type PayfileMeta = { batchNo: string; payDate: string; debitAccount: string };
export type PayfileBuildError = { seq: number | null; field: string; reason: string };
export type PayfileBuilt = { content: string; lines: string[]; count: number; totalSatang: number; errors: PayfileBuildError[]; fileName: string };

function cellValue(col: PayfileTemplate["columns"][number], it: PayfileItem, meta: PayfileMeta): string {
  switch (col.field) {
    case "seq": return String(it.seq);
    case "payeeName": return it.payeeName;
    case "bankCode": return it.bankCode ?? "";
    case "bankName": return it.bankName ?? "";
    case "accountNo": return col.format === "AS_IS" ? it.accountNo : digitsOnly(it.accountNo);
    case "amount": return fmtAmount(it.amountSatang, col.format);
    case "date": return fmtDate(meta.payDate, col.format);
    case "reference": return it.reference;
    case "docNos": return it.docNo ?? "";
    case "taxId": return it.taxId ?? "";
    case "email": return it.email ?? "";
    case "fixed": return col.value ?? "";
  }
}

const NUMERIC_VARS = new Set(["count", "total", "totalSatang"]);
/** แถวหัว/ท้าย: ตัวแปร {count} {total} {totalSatang} {date} {debitAccount} {batchNo} · {ชื่อ:กว้าง} = เติมให้ครบความกว้าง (ตัวเลขเติม 0 ซ้าย · ข้อความเติมช่องว่างขวา) · ยาวเกิน = ข้อผิดพลาด */
export function renderTemplateLine(tpl: string, vars: Record<string, string>, errors: PayfileBuildError[], where: string, dateFormat: string | null): string {
  return tpl.replace(/\{([a-zA-Z]+)(?::(\d{1,3}))?\}/g, (m, name: string, w?: string) => {
    let v: string;
    if (name === "date") v = fmtDate(vars.date!, dateFormat);
    else if (name in vars) v = vars[name]!;
    else {
      errors.push({ seq: null, field: where, reason: `ไม่รู้จักตัวแปร {${name}}` });
      return m;
    }
    if (!w) return v;
    const width = Number(w);
    if (v.length > width) {
      errors.push({ seq: null, field: where, reason: `{${name}} ยาว ${v.length} เกินความกว้าง ${width}` });
      return v;
    }
    return NUMERIC_VARS.has(name) ? v.padStart(width, "0") : v.padEnd(width, " ");
  });
}

function quoteCell(v: string, t: PayfileTemplate): string {
  // กันสูตรสเปรดชีต (CSV injection) — ช่องที่ขึ้นต้นด้วย = + - @ ใส่ ' นำหน้า (ยกเว้นตัวเลขติดลบล้วน)
  let s = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  const needs = t.quote || s.includes(t.delimiter) || /["\r\n]/.test(s);
  if (needs) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildPayfile(t: PayfileTemplate, items: PayfileItem[], meta: PayfileMeta): PayfileBuilt {
  const errors: PayfileBuildError[] = [];
  const lines: string[] = [];
  const count = items.length;
  const totalSatang = items.reduce((s, i) => s + i.amountSatang, 0);
  const amountFmt = t.columns.find((c) => c.field === "amount")?.format ?? "0.00";
  const dateFmt = t.columns.find((c) => c.field === "date")?.format ?? "DD/MM/YYYY";
  const vars: Record<string, string> = {
    count: String(count),
    total: fmtAmount(totalSatang, amountFmt),
    totalSatang: String(totalSatang),
    date: meta.payDate,
    debitAccount: meta.debitAccount,
    batchNo: meta.batchNo,
  };
  if (t.headerTemplate) lines.push(renderTemplateLine(t.headerTemplate, vars, errors, "แถวหัว", dateFmt));
  if (t.layout === "DELIMITED" && t.headerRow) lines.push(t.columns.map((c) => quoteCell(c.header || PAYFILE_FIELD_LABEL_TH[c.field] || c.field, t)).join(t.delimiter));
  for (const it of items) {
    if (it.amountSatang <= 0) errors.push({ seq: it.seq, field: "amount", reason: "ยอดโอนต้องมากกว่า 0" });
    const cells: string[] = [];
    for (const c of t.columns) {
      const v = cellValue(c, it, meta);
      // audit 1214 R4 ต่ำ 1 ▸ อักขระควบคุมทุกชนิด (ขึ้นบรรทัด แท็บ NUL ฯลฯ) ในข้อมูล = ข้อผิดพลาดทุกรูปแบบไฟล์ (เดิมตรวจแค่ CR/LF และเฉพาะแบบมีตัวคั่น
      //   ⇒ แบบความกว้างคงที่ขึ้นบรรทัดใหม่ได้ = แถวโอนเงินปลอมในไฟล์ธนาคาร) ◂
      // eslint-disable-next-line no-control-regex
      if (/[\u0000-\u001f\u007f]/.test(v)) errors.push({ seq: it.seq, field: c.field, reason: "มีอักขระควบคุม (ขึ้นบรรทัดใหม่/แท็บ) ในข้อมูล" });
      if (t.layout === "FIXED") {
        const w = c.width ?? 0;
        if (w <= 0) {
          errors.push({ seq: it.seq, field: c.field, reason: "แม่แบบความกว้างคงที่ต้องกำหนดความกว้างทุกคอลัมน์" });
          cells.push(v);
          continue;
        }
        // ไม่ตัดข้อความเงียบ ๆ — ยาวเกินความกว้าง = ข้อผิดพลาด (ให้แก้ข้อมูลหรือแม่แบบ)
        if (v.length > w) errors.push({ seq: it.seq, field: c.field, reason: `ยาว ${v.length} ตัวอักษร เกินความกว้าง ${w}` });
        const p = (c.pad || " ").slice(0, 1);
        cells.push(v.length >= w ? v : c.align === "RIGHT" ? v.padStart(w, p) : v.padEnd(w, p));
      } else {
        cells.push(quoteCell(v, t));
      }
    }
    lines.push(t.layout === "FIXED" ? cells.join("") : cells.join(t.delimiter));
  }
  if (t.trailerTemplate) lines.push(renderTemplateLine(t.trailerTemplate, vars, errors, "แถวท้าย", dateFmt));
  const eol = t.lineEnding === "LF" ? "\n" : "\r\n";
  const body = lines.join(eol) + eol;
  const content = t.encoding === "UTF8_BOM" ? `﻿${body}` : body;
  const ext = t.layout === "DELIMITED" && t.delimiter === "," ? "csv" : "txt";
  return { content, lines, count, totalSatang, errors, fileName: `payment-${meta.batchNo}.${ext}` };
}

/** สถานะที่ผู้ใช้เห็น (จ่ายแล้ว = การจ่ายของทุกใบถูกจับคู่กับรายการเดินบัญชีแล้ว) */
export const PAYFILE_STATUS_LABEL_TH: Record<string, string> = {
  PREPARED: "สร้างไฟล์แล้ว (ยังไม่ส่ง)",
  SENT: "ทำเครื่องหมายว่าส่งให้ธนาคารแล้ว",
  PAID: "จ่ายแล้ว (กระทบยอดกับรายการเดินบัญชีแล้ว)",
  VOIDED: "ยกเลิก",
};
