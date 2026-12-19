// audit-checks/types.ts — ACC T7.3 ชนิดของ "ชุดตรวจสมุด" (pure · ไม่มี db)

import type { LegalWarningCode } from "@/lib/core/settings/legal/warnings";

export type AuditSeverity = "HIGH" | "MEDIUM" | "LOW";
export const AUDIT_SEVERITIES: readonly AuditSeverity[] = ["HIGH", "MEDIUM", "LOW"];
export const SEVERITY_RANK: Record<AuditSeverity, number> = { HIGH: 3, MEDIUM: 2, LOW: 1 };
export const SEVERITY_TH: Record<AuditSeverity, string> = { HIGH: "สำคัญมาก", MEDIUM: "ควรแก้", LOW: "ข้อสังเกต" };

export type AuditCtx = { tenantId: string; systemId: string };

/** ชิ้นที่ข้อค้นพบชี้ไป (ลิงก์ไปหน้าจอ) */
export type AuditRef =
  | { kind: "document"; id: string; docType: string; label: string }
  | { kind: "entry"; id: string; label: string }
  | { kind: "payment"; id: string; documentId: string; docType: string; label: string }
  | { kind: "statementLine"; id: string; financeId: string; label: string }
  | { kind: "finance"; id: string; label: string }
  | { kind: "product"; id: string; label: string }
  | { kind: "posSale"; id: string; label: string }
  | { kind: "deferral"; id: string; label: string }
  | { kind: "period"; id: string; label: string }
  | { kind: "marketplaceImport"; id: string; label: string } // ACC merge (เลน 2 T6.9) ◂
  | { kind: "book"; id: string; label: string };

/** "ให้เลขาแก้" = ข้อเสนอผ่านเครื่องมือเดิม (ไม่ลงมือเอง · คนยืนยันเสมอ) */
export type AuditFix = { tool: string; args: Record<string, unknown>; labelTh: string };

export type AuditFinding = {
  checkId: string;
  /** กุญแจคงที่ของข้อค้นพบในเช็กนั้น (ใช้ปิด/ซ่อนพร้อมเหตุผล) */
  key: string;
  severity: AuditSeverity;
  titleTh: string;
  detailTh: string;
  ref: AuditRef;
  amountSatang: number | null;
  /** มาตรา/ประกาศ (ไทยล้วน · จากทะเบียนคำเตือน) */
  lawTh: string | null;
  fix: AuditFix | null;
};

export type AuditRunOpts = { asOf: Date; limit: number };

export type AuditCheck = {
  id: string;
  titleTh: string;
  severity: AuditSeverity;
  /** ดูอะไร (ไทย) */
  looksAtTh: string;
  /** รหัสคำเตือนในทะเบียน (อ้างกฎหมาย) */
  legalCode?: LegalWarningCode;
  /** ข้อเสนอแก้ (ชื่อเครื่องมือ) ถ้ามี — ใช้แสดงบนรายการเช็ก */
  fixTool?: string;
  run(ctx: AuditCtx, opts: AuditRunOpts): Promise<Omit<AuditFinding, "checkId" | "severity" | "lawTh">[]>;
};
