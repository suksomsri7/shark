// trips-lane-a15.mts — ผู้เขียนข้อสอบ A1.5a1 รอบ 0 (4 ธ.ค. 2569): ไฟล์ของใบ A1.5 (สมุดบัญชีเอเจนซี่) ที่อยู่บนเลน l4 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ merge-base/session/trips ⇒ เห็นไฟล์ของ A1.5 เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-a14.mts)
//   กติกา (ใบ A1.5 §2.6 · ตาราง §5.2 รอบ a1): path อยู่ในตาราง A15_FILES + ต้อง commit แล้ว + ความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ
//          ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   กลุ่มงบร่วม: migration a1 + agency.prisma ใช้งบเดียว (+40 · ลบ 0 ตามใบ — ถ้าต้องแก้บรรทัดคอมเมนต์เดิมใน agency.prisma = ลบ 1 ⇒ เกินงบ · ข้อถามผู้คุมใน wo-notes)
//   รอบ a2 (A15A2_FILES) = ข้อมูลอย่างเดียวในรอบนี้ — fromA15Lane วัดด้วยตาราง a1 เท่านั้น · ผู้เขียนข้อสอบ a2 รอบ 0 เปลี่ยนกติกาเมื่อ a1 รวมฐานแล้ว (แบบ a14a2FileOk)
//   ผู้เขียนข้อสอบรอบ 1 (7 ธ.ค.): งบตามมติ §10 ข้อ 9 + §11 (r2) · ตามกติกา TRIPS-PROCESS-LEAN §2 งบเป็นข้อมูล — ตารางนี้ยังใช้กรองโฟลเดอร์ migration ของ a1.1 M-1 เท่านั้น
//   ไฟล์ข้อสอบ/ตัวช่วยที่แก้ด้วย ORACLE-EDIT ของใบ A1.5 (A15_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ และยอมขอบงบพอดี — ไม่ผ่าน ⇒ คืน false ทุกไฟล์
//   หลังรวม A1.5a1 เข้า session/trips ความต่างของไฟล์ a1 = 0 (อยู่ในงบ) ⇒ ตัวช่วยยังคืน true ให้ไฟล์ของ a1 (โฟลเดอร์ migration ของ a1.1 M-1 ต้องการแบบนี้)
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";

const T = "src/lib/modules/trips/";
const A = "src/lib/modules/agency/";
export const A15_MIGRATION = "prisma/migrations/20270203000000_agency_a15/migration.sql";
export const A15_CORE = T + "agent-ledger-core.ts";
export const A15_WRITER = T + "agent-ledger.ts";
/** [ไฟล์ทั้งหมดในกลุ่มงบ, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ A1.5 §2.6 / §5.2 รอบ a1 · ไฟล์ใหม่ลบ 0 */
export const A15_FILES: readonly (readonly [readonly string[], number, number])[] = [
  [[A15_MIGRATION, "prisma/schema/agency.prisma"], 2, 44], // มติ §10 ข้อ 9 (ลบ 2 · คอมเมนต์ไล่ชื่อ CHECK) · §11 (migration +4)
  [[A15_CORE], 0, 225], // มติ §11 งบ r2
  [[A15_WRITER], 0, 330], // มติ §11 งบ r2
  [[T + "jobs.ts"], 4, 80], // มติ §11 งบ r2
  [[T + "index.ts"], 2, 20],
  [["src/lib/platform/minute-jobs.ts"], 1, 10],
];
/** ตาราง a2 (ใบ §2.6 แถว a2) — ข้อมูลอย่างเดียวในรอบ a1 (ไม่ใช้วัด) */
export const A15A2_FILES: readonly (readonly [readonly string[], number, number])[] = [
  [[A + "agent-money-core.ts"], 0, 110],
  [[A + "agent-money.ts"], 0, 380],
  [[A + "index.ts"], 2, 14],
  [["src/lib/core/permissions.ts"], 1, 6],
  [[T + "index.ts", A15_WRITER, A15_CORE], 2, 70], // มติ §14 ข้อ 10: agent-ledger-core.ts (ตัวจับข้อ 5) อนุญาตใน a2
];
/** ไฟล์ของรอบ a3 (ผู้สร้าง a3 รอบ 1 · 8b881612e) — ผู้เขียนข้อสอบ A1.5a3 รอบ 1: ข้อขอบเขตของ a1/a2 รู้จักไฟล์เหล่านี้ (TRIPS-PROCESS-LEAN: ไม่มีงบ · ใช้กรองเท่านั้น)
 *  fromA15Lane / a15ControlOk ไม่ใช้ตารางนี้ (ตัวช่วยเลนของข้อสอบใบอื่นยังวัดเฉพาะ a1) */
export const A15A3_FILES: readonly string[] = [
  T + "agency-booking.ts", T + "booking.ts", T + "cancel-departure.ts", T + "agent-ledger.ts", T + "agent-ledger-core.ts", T + "index.ts",
  A + "agent-money.ts", "src/lib/outbox-consumers.ts", "src/lib/automation/labels.ts",
];
/** ไฟล์ของรอบ a3b (ผู้สร้าง a3b r1 · 5d6ea0007) — ORACLE-EDIT A1.5a3b รอบ 1: ข้อขอบเขตของ a1/a2/a3 รู้จักไฟล์เหล่านี้ (ใช้กรองเท่านั้น) */
export const A15A3B_FILES: readonly string[] = [
  A + "agent-book.ts", A + "agent-side.ts", T + "agency-booking.ts", T + "booking-screens.ts", T + "cancel-departure.ts", T + "index.ts", T + "manifest.ts", T + "money-actions.ts", T + "money.ts", T + "notify.ts", T + "report-core.ts", "scripts/fitness.mts", T + "agency-collect-core.ts", T + "notify-core.ts", // ORACLE-EDIT A1.5a4 รอบ 1: ไฟล์ของ a3b r2
];
/** ไฟล์ของรอบ a4 (ผู้สร้าง a4 · 55715fa9d) — ORACLE-EDIT A1.5a4 รอบ 1: ข้อขอบเขตของ a1/a2/a3/a3b รู้จักไฟล์เหล่านี้ (ใช้กรองเท่านั้น) */
export const A15A4_FILES: readonly string[] = [
  T + "agency-cancel.ts", T + "cancel-departure-core.ts", T + "cancel-departure.ts", T + "index.ts", T + "quota.ts", "prisma/migrations/20270204000000_trips_a15a4/migration.sql",
];
/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ A1.5 (ไม่ใช่โค้ดของผู้สร้าง · ใบ §2.4) */
export const A15_ORACLE: readonly string[] = [
  "scripts/qc-trips-a1.5a1.mts", "scripts/trips-lane-a15.mts", "scripts/qc-trips-a1.5a2.mts", // ผู้เขียนข้อสอบ A1.5a2 รอบ 0
  "scripts/qc-trips-a1.5a3.mts", // ผู้เขียนข้อสอบ A1.5a3 รอบ 0
  "scripts/qc-trips-a1.5a3b.mts", // ผู้เขียนข้อสอบ A1.5a3b รอบ 0
  "scripts/qc-trips-a1.5a4.mts", // ผู้เขียนข้อสอบ A1.5a4 รอบ 0
  "scripts/qc-trips-t1.6.mts", // ORACLE-EDIT A1.5a3 รอบ 1 (มติ B-1: 8 ข้อของการจองเอเจนซี่บนรอบที่ร้านยกเลิก)
  // ORACLE-EDIT A1.5a1 รอบ 0 (ใบ §2.4 แถว a1.1 · a1.4a1 · a1.4a2)
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.4a1.mts", "scripts/qc-trips-a1.4a2.mts", "scripts/qc-trips-a1.2.mts", // ORACLE-EDIT A1.5 (§2.4): ฟิกซ์เจอร์ M-11 ตาม CHECK manual_check
  // ผู้คุม (ใบ §2.4 แถว fitness · ด่านเจ้าของคำสั่งสมุด §5.1)
  "scripts/fitness.mts",
];

const groupOf = (path: string) => A15_FILES.find(([fs]) => fs.includes(path));
/** งบของกลุ่มไฟล์ A1.5a1 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function a15BudgetOk(path: string, add: number, del: number): boolean {
  const row = groupOf(path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add >= 0 && del >= 0 && add <= row[2] && del <= row[1];
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** ความต่างรวมของกลุ่มงบเทียบ merge-base (ไฟล์ untracked ⇒ null = ยังไม่ commit) */
export function a15GroupDiff(root: string, path: string): { add: number; del: number } | null {
  const row = groupOf(path);
  if (!row) return null;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return null;
    let add = 0, del = 0;
    for (const f of row[0]) {
      if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${f}`]).trim()) return null; // ต้อง commit แล้ว
      const ns = git(root, ["diff", "--numstat", mb, "--", `:(literal)${f}`]).trim().split(/\s+/);
      add += Number(ns[0] || 0); del += Number(ns[1] || 0);
    }
    return { add, del };
  } catch {
    return null;
  }
}

function rawLane(root: string, path: string): boolean {
  if (A15_ORACLE.includes(path)) return true;
  const d = a15GroupDiff(root, path);
  return !!d && a15BudgetOk(path, d.add, d.del);
}

/** ตัวควบคุม: ไฟล์นอกตาราง (ไฟล์ห้ามแตะ §5.2 · ไฟล์ a2–a4) ⇒ false · เกินงบ 1 ⇒ false · ขอบงบพอดี ⇒ true */
export function a15ControlOk(root: string): boolean {
  return !rawLane(root, T + "booking.ts") && !rawLane(root, T + "state.ts") && !rawLane(root, T + "money.ts") && !rawLane(root, T + "cancel-departure.ts")
    && !rawLane(root, A + "agent-money.ts") && !rawLane(root, A + "agent-money-core.ts") && !rawLane(root, "src/lib/core/permissions.ts") && !rawLane(root, T + "agency-booking.ts")
    && !rawLane(root, A + "accounts.ts") && !rawLane(root, "prisma/schema/trips.prisma")
    && a15BudgetOk(A15_MIGRATION, 44, 2) && !a15BudgetOk(A15_MIGRATION, 45, 0) && !a15BudgetOk("prisma/schema/agency.prisma", 0, 3)
    && a15BudgetOk(A15_CORE, 225, 0) && !a15BudgetOk(A15_CORE, 226, 0)
    && a15BudgetOk(A15_WRITER, 330, 0) && !a15BudgetOk(A15_WRITER, 331, 0) && !a15BudgetOk(A15_WRITER, 0, 1)
    && a15BudgetOk(T + "jobs.ts", 80, 4) && !a15BudgetOk(T + "jobs.ts", 81, 0) && !a15BudgetOk(T + "jobs.ts", 0, 5)
    && a15BudgetOk(T + "index.ts", 20, 2) && !a15BudgetOk(T + "index.ts", 21, 0) && !a15BudgetOk(T + "index.ts", 0, 3)
    && a15BudgetOk("src/lib/platform/minute-jobs.ts", 10, 1) && !a15BudgetOk("src/lib/platform/minute-jobs.ts", 11, 0) && !a15BudgetOk("src/lib/platform/minute-jobs.ts", 0, 2)
    && !a15BudgetOk(T + "booking.ts", 0, 0) && !a15BudgetOk(T + "agent-ledger-core.ts", -1, 0);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ A1.5a1 บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ A1.5 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromA15Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = a15ControlOk(root);
  return ctl && rawLane(root, path);
}
