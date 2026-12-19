// permissions-matrix.ts — ตาราง "หมวดงาน × สิ่งที่ทำได้" ของหน้า ตั้งค่า › สิทธิ์ผู้ใช้งาน (WO 8.3 · SPEC §9.4 · เฟรม g13)
//
// 🔴 หลักการสำคัญที่สุดของไฟล์นี้: **ที่นี่ไม่ใช่ที่ตัดสินสิทธิ์**
//    สิทธิ์ที่บังคับใช้จริงอยู่ที่ `Membership.permissions` → `evaluate()` → `assertAccountCan()` เท่านั้น
//    ไฟล์นี้เป็นแค่ "แผนที่" ที่แปลง 36 คีย์ของ `core/permissions.ts §account` ให้เป็นตาราง 8 แถว × 7 คอลัมน์
//    ที่คนอ่านรู้เรื่อง ⇒ ติ๊กช่องหนึ่ง = เขียนคีย์ชุดหนึ่งลง Membership.permissions จริง ๆ
//    (ถ้าปล่อยให้หน้าจอมีช่องที่ไม่ผูกคีย์ = "สิทธิ์ผี" ที่ติ๊กแล้วไม่มีผล — บทเรียนหัวไฟล์ core/permissions.ts)
//
// กติกา 3 ข้อ
//   1. **ครบถ้วน**: ทุกคีย์ใน `PERMISSION_MODULES` โมดูล account ต้องปรากฏใน "เซลล์เจ้าของ" (owns) **เซลล์เดียว**
//      (ข้อสอบ qc-acc-v2-permissions M1 ตรวจข้อนี้ — เพิ่มคีย์ใหม่แล้วลืมใส่ตาราง = แดงทันที)
//   2. **เซลล์ยืม (shares)**: แถว "รายจ่าย" ยืมคีย์ของรายรับเฉพาะช่องที่ยังใช้คีย์ร่วม (รับ/จ่ายเงิน · ยกเลิก)
//      audit 1214 รอบ 2 (A): ดู · สร้าง/แก้ไข · อนุมัติ ของรายจ่าย **เป็นเจ้าของคีย์เอง** (`account.expense.*`)
//      ⇒ ติ๊ก "รายรับ · ดู" ไม่ทำให้เห็นค่าใช้จ่าย/ใบสั่งซื้อ/เจ้าหนี้อีกต่อไป
//      เซลล์ยืมไม่นับเป็นเจ้าของคีย์ ⇒ กติกาข้อ 1 ยังเป็นจริง
//   3. **ต้องมี "ดู" ก่อน**: ทุกคอลัมน์ที่ไม่ใช่ "ดู" จะติ๊กไม่ได้ถ้าแถวนั้นยังไม่มีสิทธิ์ "ดู"
//      (เฟรม g13 โชว์ tooltip ดำ `ต้องมีสิทธิ์ "ดู" ก่อน`) — บังคับทั้งฝั่ง UI และฝั่ง server (`resolveCells`)

import { PERMISSION_MODULES } from "@/lib/core/permissions";
import { holdsWithImplies } from "./implies";

// ─────────────────────────────────────────────────────────────
// โครง: หมวด (แถว) × สิ่งที่ทำได้ (คอลัมน์)
// ─────────────────────────────────────────────────────────────

export type MatrixGroupKey =
  | "revenue"
  | "expense"
  | "contact"
  | "product"
  | "finance"
  | "accounting"
  | "document"
  | "settings";

export type MatrixColKey = "view" | "create" | "approve" | "pay" | "cancel" | "close" | "config";

/** คอลัมน์ตามเฟรม g13 (ลำดับห้ามสลับ — ด่านภาพอ่านหัวตารางตรงนี้) */
export const MATRIX_COLUMNS: readonly { key: MatrixColKey; label: string }[] = [
  { key: "view", label: "ดู" },
  { key: "create", label: "สร้าง/แก้ไข" },
  { key: "approve", label: "อนุมัติ" },
  { key: "pay", label: "รับ/จ่ายเงิน" },
  { key: "cancel", label: "ยกเลิก/กลับรายการ" },
  { key: "close", label: "ปิดงวด" },
  { key: "config", label: "ตั้งค่า" },
];

/** หมวดตามเฟรม g13 (ลำดับห้ามสลับ) */
export const MATRIX_GROUPS: readonly { key: MatrixGroupKey; label: string }[] = [
  { key: "revenue", label: "รายรับ" },
  { key: "expense", label: "รายจ่าย" },
  { key: "contact", label: "ผู้ติดต่อ" },
  { key: "product", label: "สินค้า" },
  { key: "finance", label: "การเงิน" },
  { key: "accounting", label: "บัญชี" },
  { key: "document", label: "คลังเอกสาร" },
  { key: "settings", label: "ตั้งค่า" },
];

type CellDef = {
  /** คีย์ที่เซลล์นี้ "เป็นเจ้าของ" — ต้องไม่ซ้ำกับเซลล์อื่นทั้งตาราง */
  owns?: readonly string[];
  /** คีย์ที่เซลล์นี้ "ยืม" มาจากเซลล์อื่น (ติ๊กแล้วมีผลร่วมกัน) */
  shares?: readonly string[];
  /** ข้อความอธิบายใต้ tooltip ของเซลล์ยืม */
  sharedWith?: string;
  /** audit 1214 A2 ▸ คำอธิบายสั้นของเซลล์ (tooltip) — ใช้กับเซลล์ที่ชื่อคอลัมน์ไม่พอบอกความหมาย */
  hint?: string;
};

/**
 * ตารางจริง — เซลล์ที่ไม่มีในนี้ = "—" (หมวดนั้นไม่มีสิ่งนี้ให้ทำ)
 *
 * แผนที่คีย์ (36 คีย์ · เจ้าของเซลล์ละครั้งเดียว):
 *   รายรับ    ดู=doc.view · สร้าง=doc.create+doc.public_link · อนุมัติ=doc.issue+doc.approve
 *              รับเงิน=payment.record · ยกเลิก=doc.void+payment.void
 *   รายจ่าย   ดู=expense.view · สร้าง=expense.create · อนุมัติ=expense.issue+expense.approve+approve.limit
 *              รับ/จ่ายเงิน + ยกเลิก = ยืมของรายรับ (คีย์ร่วม)
 *   ผู้ติดต่อ  ดู=contact.view · สร้าง=contact.manage · อนุมัติ=contact.merge (รวมผู้ติดต่อซ้ำ)   ← audit 1214 A2 (เดิม ดู=manage · สร้าง=merge)
 *   สินค้า     ดู=product.view · สร้าง=product.manage                                          ← audit 1214 A2 (เดิม ดู=manage)
 *   การเงิน    ดู=finance.manage · สร้าง=cheque.manage
 *              รับ/จ่ายเงิน=reconcile+cheque.deposit+cheque.clear+cheque.bounce+cheque.void
 *   บัญชี      ดู=journal.view+report.view+tax.view
 *              สร้าง=journal.adjust+chart.manage+mapping.manage+asset.manage+asset.register+wht.manage
 *              อนุมัติ=asset.dispose+asset.writeoff · ยกเลิก=wht.unmark · ปิดงวด=period.close+period.reopen
 *   คลังเอกสาร ดู=document.manage · สร้าง=import
 *   ตั้งค่า     ดู=settings.manage
 */
export const MATRIX: Readonly<Record<MatrixGroupKey, Partial<Record<MatrixColKey, CellDef>>>> = {
  revenue: {
    view: { owns: ["account.doc.view"] },
    create: { owns: ["account.doc.create", "account.doc.public_link"] },
    approve: { owns: ["account.doc.issue", "account.doc.approve"] },
    pay: { owns: ["account.payment.record"] },
    cancel: { owns: ["account.doc.void", "account.payment.void"] },
  },
  expense: {
    view: { owns: ["account.expense.view"] },
    create: { owns: ["account.expense.create"] },
    approve: { owns: ["account.approve.limit", "account.expense.issue", "account.expense.approve"] },
    pay: { shares: ["account.payment.record"], sharedWith: "รายรับ · รับ/จ่ายเงิน" },
    cancel: { shares: ["account.doc.void", "account.payment.void"], sharedWith: "รายรับ · ยกเลิก/กลับรายการ" },
  },
  // audit 1214 A2 (H-09b) ▸ "ดู" = ดูอย่างเดียว (รายการ · โปรไฟล์ · ค้นหา · เลือกในฟอร์มเอกสาร) · "สร้าง/แก้ไข" = จัดการ ·
  //   ผู้ติดต่อ "อนุมัติ" = รวมผู้ติดต่อซ้ำ (เดิมติดมากับช่องสร้าง) · บทบาทรุ่น 2 อ่านแล้วขยายให้ได้เท่าเดิม (upgradeV2Cells)
  contact: {
    view: { owns: ["account.contact.view"], hint: "ดูรายชื่อ โปรไฟล์ และเลือกผู้ติดต่อในฟอร์มเอกสาร — แก้ไขไม่ได้" },
    create: { owns: ["account.contact.manage"], hint: "เพิ่ม/แก้/ปิดใช้งานผู้ติดต่อ กลุ่ม บัญชีธนาคาร และสร้างผู้ติดต่อใหม่จากฟอร์มเอกสาร" },
    approve: { owns: ["account.contact.merge"], hint: "รวมผู้ติดต่อซ้ำ" },
  },
  product: {
    view: { owns: ["account.product.view"], hint: "ดูรายการและรายละเอียดสินค้า และเลือกสินค้าในฟอร์มเอกสาร — แก้ไขไม่ได้" },
    create: { owns: ["account.product.manage"], hint: "เพิ่ม/แก้/ปิดใช้งานสินค้า หน่วยนับ หมวด ยอดยกมา และใบเบิก/ปรับต้นทุน" },
  },
  finance: {
    view: { owns: ["account.finance.manage"] },
    create: { owns: ["account.cheque.manage"] },
    pay: {
      owns: [
        "account.reconcile",
        "account.cheque.deposit",
        "account.cheque.clear",
        "account.cheque.bounce",
        "account.cheque.void",
      ],
    },
  },
  accounting: {
    view: {
      owns: ["account.journal.view", "account.report.view", "account.tax.view"],
      hint: "สมุดรายวัน แยกประเภท งบ และภาษี — รายการเงินเดือนจากระบบ HR แสดงเป็นบรรทัดรวมต่อรายการ ถ้าไม่มีสิทธิ์ดูเงินเดือนในระบบ HR",
    },
    create: {
      owns: [
        "account.journal.adjust",
        "account.chart.manage",
        "account.mapping.manage",
        "account.asset.manage",
        "account.asset.register",
        "account.wht.manage",
      ],
    },
    approve: { owns: ["account.asset.dispose", "account.asset.writeoff"] },
    cancel: { owns: ["account.wht.unmark"] },
    close: { owns: ["account.period.close", "account.period.reopen"] },
  },
  document: {
    view: { owns: ["account.document.manage"] },
    create: { owns: ["account.import"] },
  },
  settings: {
    view: { owns: ["account.settings.manage"] },
  },
};

/** คีย์ account.* ทั้งหมดที่ทะเบียนกลางรู้จัก (แหล่งเดียว — ห้ามพิมพ์ลิสต์ซ้ำ) */
export const ACCOUNT_PERMISSION_KEYS: readonly string[] =
  PERMISSION_MODULES.find((m) => m.module === "account")?.actions.map((a) => a.key) ?? [];

/** คีย์พารามิเตอร์ตัวเลข "เพดานอนุมัติ" (สตางค์) — ของเดิมของแพลตฟอร์ม ไม่ได้สร้างใหม่ */
export const APPROVE_CAP_KEY = "_maxApproveSatang";

/** เซลล์นี้มีอยู่จริงไหม (ไม่มี = "—" ในเฟรม g13) */
export function cellOf(group: MatrixGroupKey, col: MatrixColKey): CellDef | null {
  return MATRIX[group][col] ?? null;
}

/** คีย์ทั้งหมดที่เซลล์นี้ควบคุม (เจ้าของ + ที่ยืม) */
export function keysOfCell(group: MatrixGroupKey, col: MatrixColKey): readonly string[] {
  const c = cellOf(group, col);
  if (!c) return [];
  return [...(c.owns ?? []), ...(c.shares ?? [])];
}

/** แผนที่ "คีย์ → เซลล์เจ้าของ" (ใช้ตอนอ่านสิทธิ์ปัจจุบันกลับมาเป็นตาราง) */
export const OWNER_OF_KEY: Readonly<Record<string, { group: MatrixGroupKey; col: MatrixColKey }>> = (() => {
  const out: Record<string, { group: MatrixGroupKey; col: MatrixColKey }> = {};
  for (const g of MATRIX_GROUPS) {
    for (const c of MATRIX_COLUMNS) {
      for (const k of cellOf(g.key, c.key)?.owns ?? []) out[k] = { group: g.key, col: c.key };
    }
  }
  return out;
})();

// ─────────────────────────────────────────────────────────────
// ตาราง ↔ ชุดสิทธิ์
// ─────────────────────────────────────────────────────────────

export type MatrixCells = Partial<Record<MatrixGroupKey, Partial<Record<MatrixColKey, boolean>>>>;

/** ตารางว่าง (ทุกช่องปิด) */
export function emptyCells(): MatrixCells {
  return {};
}

/** ตารางเต็ม (ทุกช่องที่มีอยู่จริงเปิด) — ใช้โชว์บทบาทระบบ เจ้าของ/ผู้จัดการ แบบอ่านอย่างเดียว */
export function fullCells(): MatrixCells {
  const out: MatrixCells = {};
  for (const g of MATRIX_GROUPS) {
    const row: Partial<Record<MatrixColKey, boolean>> = {};
    for (const c of MATRIX_COLUMNS) if (cellOf(g.key, c.key)) row[c.key] = true;
    out[g.key] = row;
  }
  return out;
}

/**
 * บังคับกติกา "ต้องมีสิทธิ์ ดู ก่อน" — แถวไหนไม่ติ๊ก "ดู" ให้ล้างทั้งแถว
 * ทำทั้งฝั่ง server ก่อนเขียน DB (ไม่เชื่อฟอร์ม) และฝั่ง UI (ปุ่มจาง)
 * · audit 1214 รอบ 2 (A): แถว "รายจ่าย" มี "ดู" ของตัวเอง (เดิมยืมของรายรับ — ติ๊กแถวใดแถวหนึ่งได้ทั้งคู่)
 */
export function resolveCells(input: MatrixCells): MatrixCells {
  const out: MatrixCells = {};
  for (const g of MATRIX_GROUPS) {
    const src = input[g.key] ?? {};
    const viewOn = src.view === true;
    if (!viewOn) continue; // ไม่มี "ดู" = ไม่มีอะไรเลยในหมวดนี้
    const row: Partial<Record<MatrixColKey, boolean>> = {};
    for (const c of MATRIX_COLUMNS) {
      if (!cellOf(g.key, c.key)) continue;
      if (c.key === "view") {
        row.view = true;
        continue;
      }
      if (src[c.key] === true) row[c.key] = true;
    }
    out[g.key] = row;
  }
  return out;
}

/** ตาราง → ชุดคีย์สิทธิ์ (เฉพาะคีย์ account.*) ที่จะเขียนลง Membership.permissions */
export function cellsToPermissionKeys(cells: MatrixCells): string[] {
  const resolved = resolveCells(cells);
  const keys = new Set<string>();
  for (const g of MATRIX_GROUPS) {
    const row = resolved[g.key];
    if (!row) continue;
    for (const c of MATRIX_COLUMNS) {
      if (row[c.key] !== true) continue;
      for (const k of keysOfCell(g.key, c.key)) keys.add(k);
    }
  }
  return [...keys].sort();
}

/**
 * ชุดคีย์สิทธิ์ปัจจุบัน → ตาราง (เซลล์ติ๊กเมื่อ **ทุกคีย์** ที่เซลล์นั้นควบคุมมีครบ)
 * audit 1214 A2 ▸ นับคีย์ที่ได้ตามมาจาก IMPLIES ด้วย (ถือ contact.manage อย่างเดียว ⇒ ช่อง "ดู" ติ๊ก) — ไม่งั้นบันทึกตารางของคนนั้นซ้ำ
 *   แล้วแถวถูกล้างเพราะ "ไม่มีดู" = สิทธิ์หายเงียบ ๆ
 */
export function permissionKeysToCells(permissions: Record<string, unknown>): MatrixCells {
  const direct = (k: string) => permissions[k] === true || permissions["account.*"] === true;
  const has = (k: string) => holdsWithImplies(direct, k);
  const out: MatrixCells = {};
  for (const g of MATRIX_GROUPS) {
    const row: Partial<Record<MatrixColKey, boolean>> = {};
    for (const c of MATRIX_COLUMNS) {
      const keys = keysOfCell(g.key, c.key);
      if (keys.length === 0) continue;
      if (keys.every(has)) row[c.key] = true;
    }
    if (Object.keys(row).length > 0) out[g.key] = row;
  }
  return out;
}

/** สรุปสิทธิ์บัญชีของคนหนึ่งเป็นข้อความไทยสั้น ๆ (คอลัมน์ "สิทธิ์บัญชี (สรุป)" ของตารางผู้ใช้งาน) */
export function summarizeCells(cells: MatrixCells): string {
  const resolved = resolveCells(cells);
  const parts: string[] = [];
  for (const g of MATRIX_GROUPS) {
    const row = resolved[g.key];
    if (!row) continue;
    const cols = MATRIX_COLUMNS.filter((c) => row[c.key] === true);
    if (cols.length === 0) continue;
    const all = MATRIX_COLUMNS.filter((c) => cellOf(g.key, c.key)).length;
    parts.push(cols.length === all && all > 1 ? `${g.label}(ทั้งหมด)` : `${g.label} ${cols.map((c) => c.label).join("/")}`);
  }
  return parts.length === 0 ? "ไม่มีสิทธิ์บัญชี" : parts.join(" · ");
}

/** มีสิทธิ์บัญชีอย่างน้อย 1 ข้อไหม (ใช้กรองตารางผู้ใช้งานตาม §9.4) */
export function hasAnyAccountPermission(permissions: Record<string, unknown>): boolean {
  if (permissions["account.*"] === true) return true;
  return ACCOUNT_PERMISSION_KEYS.some((k) => permissions[k] === true);
}

// ─────────────────────────────────────────────────────────────
// แม่แบบบทบาท (preset) — ปุ่ม "ผู้ดูแลบัญชี / พนักงานขาย / ผู้อนุมัติ / ดูอย่างเดียว" ในเฟรม g13
// ─────────────────────────────────────────────────────────────

export type RolePreset = { key: string; name: string; capSatang: number | null; cells: MatrixCells };

export const ROLE_PRESETS: readonly RolePreset[] = [
  {
    key: "accountant",
    name: "ผู้ดูแลบัญชี",
    capSatang: null,
    cells: {
      revenue: { view: true, create: true, approve: true, pay: true, cancel: true },
      expense: { view: true, create: true, approve: true, pay: true, cancel: true },
      contact: { view: true, create: true, approve: true }, // audit 1214 A2 ▸ เท่าเดิม (สร้าง+รวมผู้ติดต่อ) ◂
      product: { view: true, create: true }, // audit 1214 A2 ▸ เท่าเดิม (เดิมช่องดู = จัดการ) ◂
      finance: { view: true, create: true, pay: true },
      accounting: { view: true, create: true, approve: true, cancel: true, close: true },
      document: { view: true, create: true },
      settings: { view: true },
    },
  },
  {
    key: "sales",
    name: "พนักงานขาย",
    capSatang: null,
    cells: {
      revenue: { view: true, create: true },
      // audit 1214 A2 ▸ ตามช่องที่แม่แบบติ๊กจริง: ผู้ติดต่อ ดู+สร้าง/แก้ (ไม่รวมผู้ติดต่อซ้ำ — เดิมติดมากับช่องสร้าง) · สินค้า ดูอย่างเดียว
      //   (เดิมช่อง "ดู" ของสินค้าถือคีย์จัดการ — คือช่องโหว่ที่ข้อนี้ปิด) · บทบาทที่ร้านสร้างจากแม่แบบนี้ไว้แล้วคงสิทธิ์เดิม (อัปเกรดตอนอ่าน/migration)
      contact: { view: true, create: true },
      product: { view: true },
    },
  },
  {
    key: "approver",
    name: "ผู้อนุมัติ",
    capSatang: 5_000_000, // ฿50,000.00 (ตัวอย่างในเฟรม g13)
    cells: {
      revenue: { view: true, approve: true },
      expense: { view: true, approve: true },
      accounting: { view: true },
      document: { view: true },
    },
  },
  {
    key: "readonly",
    name: "ดูอย่างเดียว",
    capSatang: null,
    // audit 1214 A2 ▸ แม่แบบนี้หมายถึงดูอย่างเดียวชัดเจน ⇒ ผู้ติดต่อ/สินค้า = ดู (ไม่สร้าง/แก้) · บทบาทที่ร้านสร้างจากแม่แบบนี้ไว้แล้ว (รุ่น 2) คงสิทธิ์เดิมจนเจ้าของเอาติ๊กออก
    cells: {
      revenue: { view: true },
      expense: { view: true },
      contact: { view: true },
      product: { view: true },
      finance: { view: true },
      accounting: { view: true },
      document: { view: true },
    },
  },
];

// ─────────────────────────────────────────────────────────────
// บทบาทบัญชีของร้าน (เก็บใน AccountSettings.accountRoles)
// ─────────────────────────────────────────────────────────────

export type AccountRole = {
  key: string;
  name: string;
  /** เพดานอนุมัติเป็นสตางค์ · null = ไม่จำกัด */
  capSatang: number | null;
  cells: MatrixCells;
  /** บทบาทของระบบ (เจ้าของ/ผู้จัดการ) — แสดงเป็นเปิดทุกช่องและแก้ไม่ได้ */
  system?: boolean;
  /** รุ่นของความหมาย cells (audit 1214 รอบ 2 · A) — บทบาทของร้านที่อ่านผ่าน parseRoles เป็นรุ่นปัจจุบันเสมอ */
  cellsV?: number;
};

/**
 * audit 1214 รอบ 2 (A) — รุ่นของ cells ที่เก็บใน AccountSettings.accountRoles
 *   1 (ไม่มีช่อง cellsV) = รุ่นเดิม: แถวรายจ่ายยืม ดู/สร้าง/อนุมัติ ของรายรับ (ติ๊กแถวไหนก็ได้ทั้งสองฝั่ง)
 *   2 = แถวรายจ่ายมีคีย์ของตัวเอง
 *   3 = (audit 1214 A2) ผู้ติดต่อ ดู=view · สร้าง=manage · อนุมัติ=merge ; สินค้า ดู=view · สร้าง=manage
 * อ่านรุ่น 1 ⇒ `upgradeLegacyCells` (ให้ทั้งสองแถวตามที่บทบาทนั้น "ได้จริง" เดิม) ⇒ `upgradeV2Cells` ⇒ เขียนกลับเป็นรุ่น 3
 * (migration 20270117100000 แปลงแถวเดิมในฐานแล้ว · ตัวนี้กันแถวที่โค้ดรุ่นเก่าเขียนหลัง migration ช่วง deploy)
 */
export const ROLE_CELLS_VERSION = 3;

/** cells รุ่น 1 → รุ่น 2 โดยไม่เปลี่ยนสิทธิ์ที่ได้จริง: ช่อง ดู/สร้าง/อนุมัติ ของรายรับหรือรายจ่ายช่องใดติ๊ก = ติ๊กทั้งสองแถว */
export function upgradeLegacyCells(cells: MatrixCells): MatrixCells {
  const rev = cells.revenue ?? {};
  const exp = cells.expense ?? {};
  // รุ่นเดิม: แถวรายจ่ายใช้งานได้เมื่อแถวใดแถวหนึ่งติ๊ก "ดู" (resolveCells เดิม) — ไม่มี "ดู" = ทั้งสองแถวไม่มีผล
  if (rev.view !== true && exp.view !== true) return cells;
  const out: MatrixCells = { ...cells, revenue: { ...rev }, expense: { ...exp } };
  for (const c of ["view", "create", "approve"] as const) {
    if (c === "view" || rev[c] === true || exp[c] === true) {
      out.revenue![c] = true;
      out.expense![c] = true;
    }
  }
  return out;
}

/**
 * audit 1214 A2 — cells รุ่น 2 → รุ่น 3 โดยไม่เปลี่ยนสิทธิ์ที่ได้จริง (SQL ใน migration 20270119100000 ทำแบบเดียวกัน):
 *   ผู้ติดต่อ ดู(=manage เดิม) ⇒ ดู+สร้าง · สร้าง(=merge เดิม) ⇒ +อนุมัติ · สินค้า ดู(=manage เดิม) ⇒ ดู+สร้าง
 *   รายรับ "ดู" ⇒ ผู้ติดต่อ+สินค้า "ดู" (REST/เครื่องมือ AI อ่านผู้ติดต่อ/สินค้าด้วย doc.view เดิม — คนที่ดูเอกสารได้ไม่เสียการอ่านนั้น)
 */
export function upgradeV2Cells(cells: MatrixCells): MatrixCells {
  const out: MatrixCells = { ...cells };
  const c = { ...(cells.contact ?? {}) };
  const p = { ...(cells.product ?? {}) };
  if (c.view === true) {
    c.create = true;
    if (cells.contact?.create === true) c.approve = true;
  } else {
    delete c.create; // รุ่น 2 ไม่มี "ดู" = ทั้งแถวไม่มีผล (resolveCells) — คงความหมายนั้น
    delete c.approve;
  }
  if (p.view === true) p.create = true;
  if (cells.revenue?.view === true) {
    c.view = true;
    p.view = true;
  }
  if (Object.keys(c).length > 0) out.contact = c;
  else delete out.contact;
  if (Object.keys(p).length > 0) out.product = p;
  else delete out.product;
  return out;
}

/** บทบาทระบบ 2 ตัวที่มาก่อนเสมอ (ตรงกับ Role ของแพลตฟอร์ม — แก้ไม่ได้) */
export const SYSTEM_ROLES: readonly AccountRole[] = [
  { key: "OWNER", name: "เจ้าของ", capSatang: null, cells: fullCells(), system: true },
  { key: "MANAGER", name: "ผู้จัดการ", capSatang: null, cells: fullCells(), system: true },
];

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * อ่านค่า cells จาก Json ที่ไม่น่าเชื่อถือ (DB/ฟอร์ม) ให้เหลือเฉพาะช่องที่มีจริง
 * audit 1214 A2 ▸ `version` < 3 = cells ของรุ่นก่อน (ผู้ติดต่อมีช่อง ดู/สร้าง · สินค้ามีช่อง ดู) — อ่านตามโครงเดิมก่อนอัปเกรด
 *   (ช่อง "อนุมัติ" ของผู้ติดต่อ/ "สร้าง" ของสินค้าไม่มีในรุ่น 2 ⇒ ค่าที่ติดมาในข้อมูลรุ่น 2 ไม่นับ)
 */
export function parseCells(raw: unknown, version: number = ROLE_CELLS_VERSION): MatrixCells {
  if (!isRecord(raw)) return {};
  const out: MatrixCells = {};
  for (const g of MATRIX_GROUPS) {
    const row = raw[g.key];
    if (!isRecord(row)) continue;
    const clean: Partial<Record<MatrixColKey, boolean>> = {};
    for (const c of MATRIX_COLUMNS) {
      if (!cellOf(g.key, c.key)) continue;
      if (version < 3 && ((g.key === "contact" && c.key === "approve") || (g.key === "product" && c.key === "create"))) continue;
      if (row[c.key] === true) clean[c.key] = true;
    }
    if (Object.keys(clean).length > 0) out[g.key] = clean;
  }
  return out;
}

/** อ่านทะเบียนบทบาทจากคอลัมน์ Json (ทนของเสีย — ค่าพัง = ข้ามแถวนั้น) */
export function parseRoles(raw: unknown): AccountRole[] {
  if (!Array.isArray(raw)) return [];
  const out: AccountRole[] = [];
  for (const r of raw) {
    if (!isRecord(r)) continue;
    const key = typeof r.key === "string" ? r.key.trim() : "";
    const name = typeof r.name === "string" ? r.name.trim() : "";
    if (!key || !name || key === "OWNER" || key === "MANAGER") continue;
    const cap = typeof r.capSatang === "number" && Number.isFinite(r.capSatang) && r.capSatang >= 0
      ? Math.trunc(r.capSatang)
      : null;
    const parsed = parseCells(r.cells, r.cellsV === ROLE_CELLS_VERSION ? ROLE_CELLS_VERSION : 2);
    // audit 1214 A2 ▸ รุ่น 1 → 2 → 3 · รุ่น 2 → 3 · รุ่น 3 = ตามที่เก็บ ◂
    const cells = r.cellsV === ROLE_CELLS_VERSION ? parsed : upgradeV2Cells(r.cellsV === 2 ? parsed : upgradeLegacyCells(parsed));
    out.push({ key, name, capSatang: cap, cells, cellsV: ROLE_CELLS_VERSION });
  }
  return out;
}

/** อ่านตาราง "ใครอยู่บทบาทไหน" */
export function parseRoleMembers(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && v.trim()) out[k] = v.trim();
  return out;
}

/** บทบาทระบบ + บทบาทของร้าน (ลำดับตามเฟรม g13: เจ้าของ · ผู้จัดการ · แล้วค่อยบทบาทที่ร้านสร้าง) */
export function allRoles(rolesJson: unknown): AccountRole[] {
  return [...SYSTEM_ROLES, ...parseRoles(rolesJson)];
}

/** "50,000.00" / "฿50000" (บาทบนหน้าจอ) → สตางค์ · "" = ไม่จำกัด (null) · ค่าผิด = "invalid" */
export function bahtFieldToSatang(raw: string): number | null | "invalid" {
  const clean = raw.replace(/[฿,\s]/g, "");
  if (!clean) return null;
  const v = Number.parseFloat(clean);
  if (!Number.isFinite(v) || v < 0) return "invalid";
  return Math.round(v * 100);
}

/** สร้าง key ของบทบาทใหม่จากชื่อไทย (ไม่ชนของเดิม · ใช้ตัวอักษรอังกฤษ/ตัวเลขล้วน) */
export function nextRoleKey(existing: readonly AccountRole[]): string {
  let i = existing.filter((r) => !r.system).length + 1;
  const used = new Set(existing.map((r) => r.key));
  while (used.has(`role${i}`)) i++;
  return `role${i}`;
}
