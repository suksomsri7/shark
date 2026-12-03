// trips-lane-a14.mts — ผู้เขียนข้อสอบ A1.4a1 รอบ 0 (3 ธ.ค. 2569): ไฟล์ของใบ A1.4 รอบ a1 ที่อยู่บนเลน l4 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ A1.4a1 เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-t19.mts)
//   กติกา: path อยู่ในตาราง §5.2 รอบ a1 ของใบ A1.4 (ledger/trips-briefs/A1.4.md · ข้อยกเว้นไฟล์ห้ามแตะ §10) + งบในตาราง
//          (ตรงกับ A14_FILES ของ scripts/qc-trips-a1.4a1.mts — S-2 ของใบตรวจว่าเท่ากัน) และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ
//          ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   งบ "ลบ" ของไฟล์เดิม: ใบให้เฉพาะงบเพิ่ม (+N) ⇒ งบลบเป็นค่าชั่วคราวของผู้เขียนข้อสอบ (รอผู้คุมยืนยัน · wo-notes/trips-A1.4a1.md)
//   กลุ่มงบร่วม: migration + คอมเมนต์ "SQL มือ" ใน agency.prisma/trips.prisma ใช้งบเดียว 30 บรรทัด (§5.2 แถวแรก)
//   ไฟล์รอบ a2 (capacity-service.ts · requests.ts · agent-sell.ts) และรอบ b (จอ · ข้อความ) ไม่อยู่ในตัวช่วยนี้ — เพิ่มเมื่อรอบนั้นเริ่ม
//   ไฟล์ข้อสอบ/ตัวช่วยที่แก้ด้วย ORACLE-EDIT ในใบ A1.4 (A14_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ตัวควบคุมไม่ผ่าน ⇒ คืน false ทุกไฟล์
//   หลังรวม A1.4a1 เข้า session/trips ทุกไฟล์ตรงกับ session/trips ⇒ ตัวช่วยนี้ไม่มีผล
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";

const T = "src/lib/modules/trips/";
const A = "src/lib/modules/agency/";
export const A14_MIGRATION = "prisma/migrations/20270202000000_agency_a14/migration.sql";
/** [ไฟล์ทั้งหมดในกลุ่มงบ, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ A1.4 §5.2 รอบ a1 (+ ข้อยกเว้น §10) · ไฟล์ใหม่ลบ 0 */
export const A14_FILES: readonly (readonly [readonly string[], number, number])[] = [
  [[A14_MIGRATION, "prisma/schema/agency.prisma", "prisma/schema/trips.prisma"], 4, 30],
  [[T + "quota.ts"], 0, 500], // มติ §12: r2 +20
  [[T + "capacity.ts"], 40, 170],
  [[T + "capacity-core.ts"], 4, 50],
  [[T + "jobs.ts"], 6, 140], // มติ §12: r2 +10
  [[T + "departures.ts"], 6, 37], // มติ §12: r2 +12
  [[T + "departure-desk.ts"], 6, 48], // มติ §11 H2: งบ +40 · มติ §12: r2 +8
  [[T + "index.ts"], 35, 35],
  [[A + "allotment-core.ts"], 0, 220],
  [[A + "allotment.ts"], 0, 645], // มติ §12: r2 +25
  [[A + "entry.ts"], 4, 105], // มติ §12: r2 +15
  [[A + "rates.ts"], 2, 2],
  [[A + "index.ts"], 2, 40],
  [[A + "agent-side.ts"], 0, 0], // มติ §11 H13: = 0 ในรอบ a1
  [["src/lib/platform/minute-jobs.ts"], 2, 22],
  [["src/lib/core/permissions.ts"], 1, 4],
  [["src/lib/outbox-consumers.ts"], 1, 5],
  [["src/lib/automation/labels.ts"], 1, 5],
  [["src/lib/webhooks/labels.ts"], 1, 5],
];
/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ A1.4 (ไม่ใช่โค้ดของผู้สร้าง · §2.3 + §5.1 ด่าน fitness) */
export const A14_ORACLE: readonly string[] = [
  "scripts/qc-trips-a1.4a1.mts", "scripts/trips-lane-a14.mts", "scripts/fitness.mts",
  "scripts/qc-trips-t0.1.mts", "scripts/qc-trips-t0.4.mts", "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t0.5.mts", "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.7.mts",
  "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.6.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-p0.1.mts",
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts",
  "scripts/probe-trips-t0.4-storm.mts", "scripts/probe-trips-t0.4-races.mts",
  // ORACLE-EDIT A1.4a1 รอบ 1 (ผู้เขียนข้อสอบ · มติ §11): ชุดถดถอยที่เติม fromA14Lane ในตัวกรองเลน
  "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.8.mts", "scripts/qc-trips-t1.1.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-t1.8.mts", "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts",
  // ORACLE-EDIT A1.4a1 รอบ 2 (ผู้เขียนข้อสอบ · มติ §13): ชุดที่เติม fromA14Lane ในข้อขอบเขต (ชุดอื่นของ §13 อยู่ในรายการข้างบนแล้ว)
  "scripts/qc-trips-t1.9.mts",
];

const groupOf = (path: string) => A14_FILES.find(([fs]) => fs.includes(path));
/** งบของกลุ่มไฟล์ A1.4a1 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function a14BudgetOk(path: string, add: number, del: number): boolean {
  const row = groupOf(path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

function rawLane(root: string, path: string): boolean {
  if (A14_ORACLE.includes(path)) return true;
  const row = groupOf(path);
  if (!row) return false;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return false;
    let add = 0, del = 0;
    for (const f of row[0]) {
      if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${f}`]).trim()) return false; // ต้อง commit แล้ว
      const ns = git(root, ["diff", "--numstat", mb, "--", `:(literal)${f}`]).trim().split(/\s+/);
      add += Number(ns[0] || 0); del += Number(ns[1] || 0);
    }
    return a14BudgetOk(path, add, del);
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (ไฟล์ห้ามแตะ §5.2 · รอบ a2/b) ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true */
export function a14ControlOk(root: string): boolean {
  return !rawLane(root, T + "cancel-departure.ts") && !rawLane(root, T + "booking.ts") && !rawLane(root, T + "money.ts") && !rawLane(root, T + "capacity-service.ts")
    && !rawLane(root, A + "accounts.ts") && !rawLane(root, "src/lib/platform/sellables.ts") && !rawLane(root, "src/components/trips/DeparturePanel.tsx")
    && !a14BudgetOk(T + "quota.ts", 501, 0) && !a14BudgetOk(T + "capacity.ts", 171, 0) && !a14BudgetOk(A + "rates.ts", 3, 0) && !a14BudgetOk(A14_MIGRATION, 31, 0)
    // ORACLE-EDIT A1.4a1 รอบ 2 (มติ §12 งบ r2): ขอบใหม่ของทุกไฟล์ที่ได้งบเพิ่ม — ในงบพอดี ⇒ true · เกิน 1 ⇒ false
    && !a14BudgetOk(A + "allotment.ts", 646, 0) && !a14BudgetOk(T + "departures.ts", 38, 0) && !a14BudgetOk(T + "departure-desk.ts", 49, 0) && !a14BudgetOk(T + "jobs.ts", 141, 0) && !a14BudgetOk(A + "entry.ts", 106, 0)
    && a14BudgetOk(T + "departures.ts", 37, 6) && a14BudgetOk(T + "departure-desk.ts", 48, 6) && a14BudgetOk(T + "jobs.ts", 140, 6) && a14BudgetOk(A + "entry.ts", 105, 4)
    && a14BudgetOk(T + "quota.ts", 500, 0) && a14BudgetOk(A + "allotment.ts", 645, 0) && !a14BudgetOk(T + "departures-core.ts", 0, 0);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ A1.4a1 บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ A1.4 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromA14Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = a14ControlOk(root);
  return ctl && rawLane(root, path);
}
