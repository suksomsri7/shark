// trips-lane-a14.mts — ผู้เขียนข้อสอบ A1.4a1 รอบ 0 (3 ธ.ค. 2569): ไฟล์ของใบ A1.4 รอบ a1 ที่อยู่บนเลน l4 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ A1.4a1 เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-t19.mts)
//   กติกา: path อยู่ในตาราง §5.2 รอบ a1 ของใบ A1.4 (ledger/trips-briefs/A1.4.md · ข้อยกเว้นไฟล์ห้ามแตะ §10) + งบในตาราง
//          (ตรงกับ A14_FILES ของ scripts/qc-trips-a1.4a1.mts — S-2 ของใบตรวจว่าเท่ากัน) และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ
//          ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   งบ "ลบ" ของไฟล์เดิม: ใบให้เฉพาะงบเพิ่ม (+N) ⇒ งบลบเป็นค่าชั่วคราวของผู้เขียนข้อสอบ (รอผู้คุมยืนยัน · wo-notes/trips-A1.4a1.md)
//   กลุ่มงบร่วม: migration + คอมเมนต์ "SQL มือ" ใน agency.prisma/trips.prisma ใช้งบเดียว 30 บรรทัด (§5.2 แถวแรก)
//   ไฟล์รอบ a2 (capacity-service.ts · requests.ts · agent-sell.ts …) อยู่ในตาราง A14A2_FILES ข้างล่าง (รอบ a2) · รอบ b (จอ · ข้อความ) ยังไม่อยู่ — เพิ่มเมื่อรอบนั้นเริ่ม
//   ไฟล์ข้อสอบ/ตัวช่วยที่แก้ด้วย ORACLE-EDIT ในใบ A1.4 (A14_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ตัวควบคุมไม่ผ่าน ⇒ คืน false ทุกไฟล์
//   หลังรวม A1.4a1 เข้า session/trips ทุกไฟล์ตรงกับ session/trips ⇒ ตัวช่วยนี้ไม่มีผล
// ── รอบ a2 (ผู้เขียนข้อสอบ A1.4a2 รอบ 0 · 3 ธ.ค. 2569) ──
//   ฐานขอบเขต: a1 รวมเข้า session/trips แล้ว (073e74387) ⇒ merge-base(HEAD, session/trips) = สถานะหลัง a1 ⇒ ความต่างที่วัด = งาน a2 เท่านั้น
//   ⇒ ไฟล์ในตาราง a2 (A14A2_FILES · ใบ §5.2 แถว a2 + ส่วนที่เหลือของแถว "a1/a2") ใช้งบ a2 · ไฟล์ของ a1 อย่างเดียว (departures · desk · allotment* · entry · rates ·
//      migration/prisma) ต้องไม่เปลี่ยน (ความต่าง 0) · นอกทั้งสองตาราง ⇒ นับเสมอ (ข้อของใบอื่นยังแดง)
//   งบแถว "a1/a2" = งบแถว − ที่ a1 ใช้จริง (numstat 6d515c241..2178d3e1c) · งบลบ = ค่าชั่วคราวของผู้เขียนข้อสอบ (รอผู้คุม · wo-notes/trips-A1.4a2.md)
//   ตัวควบคุม a2 ในตัว (a14a2ControlOk) — ไม่ผ่าน ⇒ fromA14Lane คืน false ทุกไฟล์
//   ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): jobs.ts a2 +80 · agency/allotment.ts +30 · allotment-core.ts +15 ย้ายเข้าตาราง a2 (ไม่เป็น "ไฟล์ a1 อย่างเดียว" แล้ว)
//   ORACLE-EDIT A1.4a2 รอบ 2 (มติ §17 งบ r2): capacity +20 · capacity-service +15 · quota +10 · requests ≤ 275 · agent-sell +25 · jobs รวม +80 คงเดิม
//   ORACLE-EDIT A1.4a2 รอบ 3 (มติ §19 งบ r3): agent-sell +15 (360) · quota +12 (282) · requests +5 (280)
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
/** [ไฟล์ในกลุ่มงบ, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ A1.4 §5.2 รอบ a2 (เทียบ merge-base หลังรวม a1) · ไฟล์ใหม่ลบ 0 */
export const A14A2_FILES: readonly (readonly [readonly string[], number, number])[] = [
  [[T + "quota.ts"], 20, 282], // มติ §19 r3 +12 ⇒ 282 · §5.2 a2 +260 · ORACLE-EDIT A1.4a2 รอบ 2 (มติ §17 งบ r2): +10 ⇒ 270
  [[T + "capacity.ts", T + "agent-hold.ts"], 30, 200], // มติ §17 r2 +20 ⇒ 200 · §5.2 a2 +180 (แยก «trips/agent-hold.ts» ได้ · กลุ่มงบเดียว) · ลบ = 40 − 10 ที่ a1 ใช้
  [[T + "capacity-core.ts"], 4, 32], // a1/a2 +50 − a1 18
  [[T + "jobs.ts"], 6, 80], // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): งบ a2 +80 (runRequestsReconcile) · ลบ 6 (ค่าชั่วคราวเดิม) · มติ §17: รวม +80 คงเดิม (r2 ไม่ได้งบเพิ่ม)
  [[T + "capacity-service.ts"], 6, 85], // §5.2 a2 +70 · มติ §17 r2 +15 ⇒ 85
  [[T + "index.ts"], 4, 16], // ±35 − a1 (+19 −4)
  [[A + "requests.ts"], 0, 280], // มติ §19 r3 +5 ⇒ 280 · ใหม่ §5.6 · มติ §17 r2: ≤ 275 บรรทัด (ไฟล์ใหม่ ⇒ +บรรทัด = ความยาวไฟล์)
  [[A + "agent-sell.ts"], 0, 360], // มติ §19 r3 +15 ⇒ 360 · ใหม่ §5.5 · มติ §17 r2 +25 ⇒ 345
  [[A + "index.ts"], 2, 21], // +40 − a1 19
  [[A + "agent-side.ts"], 0, 8], // +8 (a1 = 0 · มติ H13)
  [["src/lib/platform/minute-jobs.ts"], 2, 10], // +22 − a1 12
  [["src/lib/core/permissions.ts"], 1, 2], // +4 − a1 2
  [["src/lib/outbox-consumers.ts"], 1, 4], // +5 − a1 1
  [["src/lib/automation/labels.ts"], 1, 4], // +5 − a1 1
  [["src/lib/webhooks/labels.ts"], 1, 5], // +5 − a1 0
  [[A + "allotment.ts"], 2, 30], // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): งบ a2 +30 (ต่อสายบริการร้าน: ต่ออายุ hold เอเจนซี่ · หยุดขายมีผล) · ลบ 2 = ค่าชั่วคราวของผู้เขียนข้อสอบ
  [[A + "allotment-core.ts"], 1, 15], // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): งบ a2 +15 · ลบ 1 = ค่าชั่วคราว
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
  // ผู้เขียนข้อสอบ A1.4a2 รอบ 0
  "scripts/qc-trips-a1.4a2.mts",
];

const groupOf = (path: string) => A14_FILES.find(([fs]) => fs.includes(path));
/** งบของกลุ่มไฟล์ A1.4a1 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function a14BudgetOk(path: string, add: number, del: number): boolean {
  const row = groupOf(path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

const groupOf2 = (path: string) => A14A2_FILES.find(([fs]) => fs.includes(path));
/** กติกา a2 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้): ในตาราง a2 ⇒ งบ a2 · ไฟล์ของ a1 อย่างเดียว ⇒ ต้องไม่เปลี่ยน · นอกตาราง ⇒ false */
export function a14a2FileOk(path: string, add: number, del: number): boolean {
  if (!Number.isFinite(add) || !Number.isFinite(del)) return false;
  const r2 = groupOf2(path);
  if (r2) return add <= r2[2] && del <= r2[1];
  return !!groupOf(path) && add === 0 && del === 0;
}
/** กลุ่มงบที่ใช้วัด path (ตาราง a2 ก่อน · ไม่งั้นกลุ่ม a1) */
const budgetGroupOf = (path: string) => groupOf2(path) ?? groupOf(path);

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

function rawLane(root: string, path: string): boolean {
  if (A14_ORACLE.includes(path)) return true;
  const row = budgetGroupOf(path);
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
    return a14a2FileOk(path, add, del); // A1.4a2: a1 อยู่ในฐานแล้ว ⇒ วัดด้วยกติกา a2 (ตาราง a2 / ไฟล์ a1 ต้องไม่เปลี่ยน)
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (ไฟล์ห้ามแตะ §5.2 · รอบ a2/b) ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true */
export function a14ControlOk(root: string): boolean {
  return !rawLane(root, T + "cancel-departure.ts") && !rawLane(root, T + "booking.ts") && !rawLane(root, T + "money.ts") && !rawLane(root, T + "state.ts") // A1.4a2: capacity-service.ts อยู่ในตาราง a2 แล้ว ⇒ ตัวควบคุมใช้ state.ts (ห้ามแตะทุกรอบ) แทน
    && !rawLane(root, A + "accounts.ts") && !rawLane(root, "src/lib/platform/sellables.ts") && !rawLane(root, "src/components/trips/DeparturePanel.tsx")
    && !a14BudgetOk(T + "quota.ts", 501, 0) && !a14BudgetOk(T + "capacity.ts", 171, 0) && !a14BudgetOk(A + "rates.ts", 3, 0) && !a14BudgetOk(A14_MIGRATION, 31, 0)
    // ORACLE-EDIT A1.4a1 รอบ 2 (มติ §12 งบ r2): ขอบใหม่ของทุกไฟล์ที่ได้งบเพิ่ม — ในงบพอดี ⇒ true · เกิน 1 ⇒ false
    && !a14BudgetOk(A + "allotment.ts", 646, 0) && !a14BudgetOk(T + "departures.ts", 38, 0) && !a14BudgetOk(T + "departure-desk.ts", 49, 0) && !a14BudgetOk(T + "jobs.ts", 141, 0) && !a14BudgetOk(A + "entry.ts", 106, 0)
    && a14BudgetOk(T + "departures.ts", 37, 6) && a14BudgetOk(T + "departure-desk.ts", 48, 6) && a14BudgetOk(T + "jobs.ts", 140, 6) && a14BudgetOk(A + "entry.ts", 105, 4)
    && a14BudgetOk(T + "quota.ts", 500, 0) && a14BudgetOk(A + "allotment.ts", 645, 0) && !a14BudgetOk(T + "departures-core.ts", 0, 0);
}

/** ตัวควบคุมรอบ a2: ขอบงบ a2 พอดี ⇒ true · เกิน 1 ⇒ false · ไฟล์ a1 อย่างเดียวที่เปลี่ยน ⇒ false · ไฟล์ห้ามแตะ/จอ ⇒ false */
export function a14a2ControlOk(root: string): boolean {
  // ORACLE-EDIT A1.4a2 รอบ 2 (มติ §17 งบ r2): quota 270 · capacity(+agent-hold) 200 · capacity-service 85 · requests ≤ 275 · agent-sell 345 · jobs คง 80 — พอดี ⇒ true · เกิน 1 ⇒ false
  // ORACLE-EDIT A1.4a2 รอบ 3 (มติ §19 งบ r3): quota 282 · requests 280 · agent-sell 360 — พอดี ⇒ true · เกิน 1 ⇒ false
  return a14a2FileOk(T + "quota.ts", 282, 20) && !a14a2FileOk(T + "quota.ts", 283, 0) && !a14a2FileOk(T + "quota.ts", 0, 21)
    && a14a2FileOk(T + "agent-hold.ts", 200, 0) && a14a2FileOk(T + "capacity.ts", 200, 30) && !a14a2FileOk(T + "capacity.ts", 201, 0)
    && a14a2FileOk(T + "capacity-service.ts", 85, 6) && !a14a2FileOk(T + "capacity-service.ts", 86, 0)
    && a14a2FileOk(A + "requests.ts", 280, 0) && !a14a2FileOk(A + "requests.ts", 281, 0)
    && a14a2FileOk(A + "agent-sell.ts", 360, 0) && !a14a2FileOk(A + "agent-sell.ts", 361, 0)
    // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): ขอบงบใหม่ jobs +80 · allotment +30 · allotment-core +15 — พอดี ⇒ true · เกิน 1 ⇒ false · ไฟล์ a1 อย่างเดียว (entry · rates) ยังต้องไม่เปลี่ยน
    && a14a2FileOk(T + "jobs.ts", 80, 6) && !a14a2FileOk(T + "jobs.ts", 81, 0) && !a14a2FileOk(T + "jobs.ts", 0, 7)
    && a14a2FileOk(A + "allotment.ts", 30, 2) && !a14a2FileOk(A + "allotment.ts", 31, 0) && !a14a2FileOk(A + "allotment.ts", 0, 3)
    && a14a2FileOk(A + "allotment-core.ts", 15, 1) && !a14a2FileOk(A + "allotment-core.ts", 16, 0)
    && !a14a2FileOk(A + "entry.ts", 1, 0) && !a14a2FileOk(A + "rates.ts", 1, 0) && a14a2FileOk(A + "entry.ts", 0, 0)
    && !a14a2FileOk(A + "agent-side.ts", 9, 0) && !a14a2FileOk("src/lib/core/permissions.ts", 3, 0)
    && a14a2FileOk(T + "departures.ts", 0, 0) && !a14a2FileOk(T + "departures.ts", 1, 0) && !a14a2FileOk(A14_MIGRATION, 1, 0)
    && !a14a2FileOk(T + "booking.ts", 0, 0) && !a14a2FileOk("src/lib/platform/agent-auth.ts", 0, 0) && !a14a2FileOk("src/components/trips/DeparturePanel.tsx", 0, 0)
    && !rawLane(root, T + "cancel-departure-core.ts") && !rawLane(root, "src/lib/platform/sellables.ts");
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ A1.4a1 บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ A1.4 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromA14Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = a14ControlOk(root) && a14a2ControlOk(root);
  return ctl && rawLane(root, path);
}
