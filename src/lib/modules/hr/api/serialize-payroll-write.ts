// serialize-payroll-write.ts — คำตอบของงานเขียนเงินเดือน (ใบ HRAPI-7) — ทีละช่อง ไม่ spread แถว · ไม่มีชื่อคน ยอดรายคน เลขผู้เสียภาษี หมายเหตุ
//   `note` ของบริการถูกตัดจากคำตอบโดย output.ts (ชื่อช่องต้องห้าม) — `doneTh` อ่านผลดิบก่อนตัดได้ จึงบอกคนได้ว่าลงบัญชีหรือไม่
import type { PayrollRunFacts } from "../payroll-gated";

/** ผลของงานบนรอบจ่าย — `run` = สถานะหลังลงมือ (null = ลบแล้ว หรืออ่านซ้ำไม่ได้ ทั้งที่งานสำเร็จ) · `accounting` = ลงบัญชีจริงไหม */
export function serializeRunResult(runId: string, f: PayrollRunFacts | null, more: { note?: string; newRunId?: string; code?: string; totals?: boolean; newRun?: PayrollRunFacts | null } = {}) {
  return {
    runId,
    period: f?.periodKey ?? null,
    status: f?.status ?? null,
    engineVersion: f?.engine ?? null,
    employeeCount: f?.count ?? null,
    netSatang: f?.netSatang ?? null,
    // ยอดทุกช่องของร่างที่เพิ่งคิด (สร้าง/คำนวณใหม่) — ก่อนสร้างการ์ดบอกยอดไม่ได้ คนจึงเห็นยอดครั้งแรกในข้อความหลังทำ (HRAPI-78)
    ...(more.totals && f ? { grossSatang: f.grossSatang, addSatang: f.addSatang, deductSatang: f.deductSatang, ssoEmployeeSatang: f.ssoEmployeeSatang, ssoEmployerSatang: f.ssoEmployerSatang, whtSatang: f.whtSatang } : {}),
    accounting: f ? (f.hasEntry ? "POSTED" : "NOT_POSTED") : null,
    ...(more.newRunId ? { newRunId: more.newRunId, newRunEmployeeCount: more.newRun?.count ?? null, newRunNetSatang: more.newRun?.netSatang ?? null } : {}),
    ...(more.code ? { code: more.code } : {}),
    note: more.note ?? null, // ตัดจากคำตอบที่ output.ts (ชื่อช่องต้องห้าม) — doneTh ใช้
  };
}
export type RunResult = ReturnType<typeof serializeRunResult>;

export const serializeSalarySaved = (employeeId: string, exists: boolean, changed: readonly string[]) => ({ employeeId, created: !exists, changed: [...changed] });

export type AttSync = { periodKey: string; employees: number; created: number; rejected: number; refunds: number; kept: number; wait: { employeeId: string; code: string }[]; skipped: { employeeId: string; code: string }[]; next: string | null };
const byCode = (rows: { code: string }[]): Record<string, number> => rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.code]: (m[r.code] ?? 0) + 1 }), {});
export const serializeAttSync = (r: AttSync) => ({ period: r.periodKey, employees: r.employees, created: r.created, withdrawn: r.rejected, givenBack: r.refunds, unchanged: r.kept, waiting: byCode(r.wait), skipped: byCode(r.skipped), next: r.next });
export const serializeFinalized = (period: string, finalized: number) => ({ period, finalized });
export const serializeEngine = (e: { engineVersion: 1 | 2; catCapBp: number; totalCapBp: number }, warnings: string[]) => ({ engineVersion: e.engineVersion, catCapBp: e.catCapBp, totalCapBp: e.totalCapBp, warnings: [...warnings] });
export const serializeBookState = (a: { link: string; linkedBookId: string | null; payFinanceAccountId: string | null }) => ({ link: a.link, bookId: a.linkedBookId, payFinanceAccountId: a.payFinanceAccountId });
export const serializeAttendancePay = (p: { enabled: boolean; late: boolean; earlyOut: boolean; absent: boolean; freeMin: number; stepMin: number }) => ({ enabled: p.enabled, late: p.late, earlyOut: p.earlyOut, absent: p.absent, freeMin: p.freeMin, stepMin: p.stepMin });
