// trips-lane-t16a2.mts — ORACLE-EDIT (ผู้เขียนข้อสอบ T1.6a2 · 2 ธ.ค. 2569 · มติ a2-1 A5): ไฟล์ของใบ T1.6a2 ที่อยู่บนเลน (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ a2 (snapshot.ts · booking.ts · cancel-departure*.ts · DepartureCancel*.tsx · ข้อความ) เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น
//   (แบบเดียวกับ trips-lane-t18.mts / trips-lane-w14b2.mts)
//   กติกา: path อยู่ในตาราง [a2] ของใบ T1.6 §1 + มติ A5 (cancel-departure.ts a2 +240 · ข้อความ th/en +30 ต่อไฟล์) และความต่างเทียบ merge-base(HEAD, session/trips)
//          อยู่ในงบ ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   งบลบของไฟล์ "ใหม่ของ a1" (cancel-departure*.ts · DepartureCancel*.tsx) ใบไม่ระบุ ⇒ ผู้เขียนข้อสอบให้งบแก้บรรทัดเดิมเล็กน้อย (ดูตัวเลขด้านล่าง · ผู้คุมตัดสินได้)
//   ORACLE-EDIT รอบ 5 (มติ a2-6): cancel-departure.ts +275 · core +95 · DepartureCancel*.tsx +180/−16 · ข้อความ th/en +46 · ตัวควบคุมขอบงบใหม่
//   ORACLE-EDIT รอบ 2 (มติ a2-2 C1): jobs.ts +25 · money.ts +25/−2 · pdpa.ts +15 เข้าตาราง · refund.ts ยังไม่อยู่ (C1)
//   ไฟล์ข้อสอบ/ตัวช่วยที่แก้ด้วย ORACLE-EDIT ในใบ a2 (T16A2_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ไม่ผ่าน ⇒ คืน false ทุกไฟล์ (ข้อขอบเขตของใบอื่นแดง ไม่เงียบ)
//   หลังรวม a2 เข้า session/trips ทุกไฟล์ตรงกับ session/trips ⇒ ตัวช่วยนี้ไม่มีผล
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const M = "src/lib/modules/trips/", C = "src/components/trips/";
const isDepCancelTsx = (p: string) => /^src\/components\/trips\/DepartureCancel\w*\.tsx$/.test(p);
/** [ชื่อกลุ่ม, ตัวจับ path, ลบได้สูงสุด, เพิ่มได้สูงสุด] — งบรวมของทุกไฟล์ในกลุ่ม · ใบ T1.6 §1 [a2] + มติ a2-1 A5 */
export const T16A2_FILES: readonly (readonly [string, (p: string) => boolean, number, number])[] = [
  [M + "cancel-departure.ts", (p) => p === M + "cancel-departure.ts", 12, 275], // §1 a2 +180 → A5 +240 → a2-4 +260 → a2-6 +275 (K2)
  [M + "cancel-departure-core.ts", (p) => p === M + "cancel-departure-core.ts", 4, 95], // §1 a2 +50 → a2-4 +70 (ตัว normalize F1 · resolveFailureOf F3) → a2-6 +95 (K4)
  [M + "cancel-departure-actions.ts", (p) => p === M + "cancel-departure-actions.ts", 2, 10], // §1 a2 +10 ฟิลด์ consent
  [C + "DepartureCancel*.tsx", isDepCancelTsx, 16, 180], // §1 a2 +120 → a2-4 +150/−10 → a2-5 +170/−10 → a2-6 +180/−16 (K1 K5)
  [M + "booking.ts", (p) => p === M + "booking.ts", 0, 35], // §1 a2 (−0/+35) moveCancelledBookingInTx
  [M + "snapshot.ts", (p) => p === M + "snapshot.ts", 0, 25], // §1 a2 (−0/+25) rebaseSnapshotTravel
  ["src/messages/th/trips.json", (p) => p === "src/messages/th/trips.json", 2, 46], // A5 +30 → a2-4 +40 → a2-6 +46 (K3 K5)
  ["src/messages/en/trips.json", (p) => p === "src/messages/en/trips.json", 2, 46], // A5 +30 → a2-4 +40 → a2-6 +46 (K3 K5)
  [M + "index.ts", (p) => p === M + "index.ts", 0, 20], // facade (§1 a1 −0/+∞)
  ["scripts/trips-ui-inventory.json", (p) => p === "scripts/trips-ui-inventory.json", 0, 30], // testid ใหม่ (§1 a1 −0/+∞)
  // ORACLE-EDIT T1.6a2 รอบ 2 (มติ a2-2 C1): ไฟล์ที่ A2/A6 ต้องแตะ · refund.ts ไม่อยู่ในตาราง (C1: จำเป็น ⇒ รายงานก่อน)
  [M + "money.ts", (p) => p === M + "money.ts", 2, 25], // C1 +25 (งบลบ −2 ตามคำสั่งผู้คุมรอบ 2)
  [M + "pdpa.ts", (p) => p === M + "pdpa.ts", 0, 15], // C1 +15
  [M + "jobs.ts", (p) => p === M + "jobs.ts", 0, 25], // C1 +25 (ผู้สร้างรอบ 1 ไม่แตะ)
  // ORACLE-EDIT รอบ 4 (มติ a2-5): ที่ติดตั้งป้ายฝั่งแพ้/ย้ายแล้วเลยกำหนด (F2 F5)
  [C + "BookingDrawer.tsx", (p) => p === C + "BookingDrawer.tsx", 0, 2],
  [M + "booking-screens.ts", (p) => p === M + "booking-screens.ts", 0, 4],
];

/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ T1.6a2 (ไม่ใช่โค้ดของผู้สร้าง) */
export const T16A2_ORACLE: readonly string[] = [
  "scripts/qc-trips-t1.6.mts", "scripts/qc-trips-t1.6a2.draft.txt", "scripts/trips-lane-t16a2.mts",
  "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.4.mts", "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t0.6.mts",
  "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t0.8.mts", "scripts/qc-trips-t1.1.mts", "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.4.mts",
  "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-t1.8.mts", "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.2b.mts",
  "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-w1.4b2.mts",
];

const groupOf = (path: string) => T16A2_FILES.find(([, m]) => m(path));
/** งบของกลุ่มที่ path สังกัด (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false · add/del = ยอดรวมของกลุ่ม */
export function t16a2BudgetOk(path: string, add: number, del: number): boolean {
  const row = groupOf(path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[3] && del <= row[2];
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** ยอดรวม +/− ของกลุ่มที่ path สังกัด เทียบ merge-base (committed เท่านั้น · ไฟล์ที่ยังไม่ commit ⇒ null) */
function groupDelta(root: string, path: string): { add: number; del: number } | null {
  const row = groupOf(path);
  if (!row) return null;
  const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
  if (!mb) return null;
  if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return null; // ต้อง commit แล้ว
  let add = 0, del = 0;
  for (const line of git(root, ["diff", "--numstat", mb, "HEAD"]).split("\n").filter(Boolean)) {
    const [a, d, f] = line.split("\t");
    if (f && row[1](f)) { add += Number(a) || 0; del += Number(d) || 0; }
  }
  return { add, del };
}

function rawLane(root: string, path: string): boolean {
  if (T16A2_ORACLE.includes(path)) return true;
  try {
    const d = groupDelta(root, path);
    return !!d && t16a2BudgetOk(path, d.add, d.del);
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (capacity.ts · refund.ts · trips.prisma · rbac) ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true */
export function t16a2ControlOk(root: string): boolean {
  return !rawLane(root, M + "capacity.ts") && !rawLane(root, M + "refund.ts") && !rawLane(root, "prisma/schema/trips.prisma") && !rawLane(root, "src/lib/core/rbac.ts")
    && !t16a2BudgetOk(M + "money.ts", 26, 0) && !t16a2BudgetOk(M + "money.ts", 0, 3) && t16a2BudgetOk(M + "money.ts", 25, 2) && !t16a2BudgetOk(M + "pdpa.ts", 16, 0) && !t16a2BudgetOk(M + "pdpa.ts", 0, 1) && !t16a2BudgetOk(M + "jobs.ts", 26, 0)
    && !t16a2BudgetOk(M + "booking.ts", 36, 0) && !t16a2BudgetOk(M + "booking.ts", 0, 1) && t16a2BudgetOk(M + "booking.ts", 35, 0) && t16a2BudgetOk(C + "DepartureCancelMove.tsx", 120, 6)
    && !t16a2BudgetOk(C + "DepartureCancel.tsx", 181, 0) && !t16a2BudgetOk(C + "DepartureCancelMove.tsx", 0, 17) && t16a2BudgetOk(C + "DepartureCancelMove.tsx", 180, 16) && !t16a2BudgetOk(C + "DepartureCancelMove.tsx", 181, 0) && !t16a2BudgetOk(M + "refund.ts", 0, 0)
    && !t16a2BudgetOk(C + "BookingDrawer.tsx", 3, 0) && !t16a2BudgetOk(C + "BookingDrawer.tsx", 0, 1) && !t16a2BudgetOk(M + "booking-screens.ts", 5, 0) && !t16a2BudgetOk(M + "cancel-departure.ts", 276, 0) && t16a2BudgetOk(M + "cancel-departure.ts", 275, 12) && !t16a2BudgetOk(M + "cancel-departure-core.ts", 96, 0) && t16a2BudgetOk(M + "cancel-departure-core.ts", 95, 4) && !t16a2BudgetOk(M + "cancel-departure-core.ts", 0, 5)
    && !t16a2BudgetOk("src/messages/th/trips.json", 47, 0) && !t16a2BudgetOk("src/messages/en/trips.json", 47, 0) && t16a2BudgetOk("src/messages/en/trips.json", 46, 2)
    && !rawLane(root, C + "BookingsScreen.tsx") && !rawLane(root, C + "BookingParts.tsx");
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ T1.6a2 บนเลนและกลุ่มของมันอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ a2 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromT16a2Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = t16a2ControlOk(root);
  return ctl && rawLane(root, path);
}

/** ปลายของ T1.6a2 ที่ผู้คุมรับ (มติ a2-7) — รวมเข้า session/trips แล้วที่ 8aa92df29 (3 ธ.ค. 2569) */
export const T16A2_TIP = "4352d6c14a182782e664e497206a1ab2d8cf5a5b";
const gitOk = (root: string, args: string[]): boolean => { try { execFileSync("git", ["-C", root, ...args], { stdio: "ignore" }); return true; } catch { return false; } };
/**
 * ORACLE-EDIT ผู้เขียนข้อสอบ T1.6b1 รอบ 1 (มติรอบ 2 ข.3 · 3 ธ.ค. 2569): หลัง a2 รวมเข้า session/trips แล้ว merge-base(HEAD, session/trips) ของเลนอื่น (เช่น b1) ไม่ใช่ฐานของ a2 —
 *   ความต่างเป็นงานของใบอื่น (b1 แตะ cancel-departure.ts jobs.ts minute-jobs.ts …) ⇒ MV-1 จะตัดสินงานของ b1 ด้วยงบของ a2 (แดงผิดเจตนา)
 *   ⇒ เมื่อ T16A2_TIP เป็นบรรพบุรุษของ session/trips: ขอบเขตของ a2 = ช่วงคงที่ merge-base(T16A2_TIP, พ่อแรกของ commit ที่รวม a2) … T16A2_TIP (ไม่นับ working tree)
 *   ก่อนรวม (เลน a2 เอง): ตามเดิม (merge-base(HEAD, session/trips) + working tree + untracked) · งบ/ตารางตัวเดิม · ตัวควบคุม t16a2ScopeControlOk (แถวสังเคราะห์) ⇒ ตัวตัดสินยังจับไฟล์นอกตาราง/เกินงบ
 */
export function t16a2RangeOf(root: string): { base: string; tip: string; mode: "merged" | "lane" } | null {
  try {
    if (gitOk(root, ["cat-file", "-e", `${T16A2_TIP}^{commit}`]) && gitOk(root, ["merge-base", "--is-ancestor", T16A2_TIP, "session/trips"])) {
      const m = git(root, ["rev-list", "--first-parent", "--ancestry-path", "--reverse", `${T16A2_TIP}..session/trips`]).split("\n").filter(Boolean)[0];
      if (!m) return null;
      const base = git(root, ["merge-base", T16A2_TIP, `${m}^1`]).trim();
      return base ? { base, tip: T16A2_TIP, mode: "merged" } : null;
    }
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    return mb ? { base: mb, tip: "", mode: "lane" } : null;
  } catch {
    return null;
  }
}
/** ตัวตัดสินขอบเขตของ a2 (บริสุทธิ์): แถว [ไฟล์, +, −] ⇒ รายการปัญหา (นอกตาราง · กลุ่มเกินงบ) */
export function t16a2ProblemsOfRows(rows: readonly (readonly [string, number, number])[]): string[] {
  const bad: string[] = [];
  const sums = new Map<string, { add: number; del: number }>();
  for (const [f, add, del] of rows) {
    if (f.startsWith("ledger/") || f.startsWith("scratchpad/") || T16A2_ORACLE.includes(f)) continue;
    const row = groupOf(f);
    if (!row) { bad.push(`นอกตาราง a2: ${f}`); continue; }
    const s = sums.get(row[0]) ?? { add: 0, del: 0 };
    sums.set(row[0], { add: s.add + add, del: s.del + del });
  }
  for (const [g, s] of sums) { const row = T16A2_FILES.find(([n]) => n === g); if (row && (s.add > row[3] || s.del > row[2])) bad.push(`เกินงบ ${g} +${s.add}/−${s.del} (ได้ +${row[3]}/−${row[2]})`); }
  return bad;
}
/** ตัวควบคุมของตัวตัดสิน (แถวสังเคราะห์): ไฟล์นอกตาราง/เกินงบ ⇒ มีปัญหา · ในงบพอดี ⇒ ว่าง */
export function t16a2ScopeControlOk(): boolean {
  return t16a2ProblemsOfRows([["src/lib/platform/minute-jobs.ts", 7, 0]]).length === 1 && t16a2ProblemsOfRows([[M + "jobs.ts", 26, 0]]).length === 1
    && t16a2ProblemsOfRows([[M + "cancel-departure.ts", 179, 13]]).length === 1 && t16a2ProblemsOfRows([[M + "cancel-departure.ts", 275, 12], [M + "jobs.ts", 25, 0], ["ledger/x.md", 999, 0]]).length === 0;
}

/** รายงานขอบเขตของ a2 เอง (ใช้ใน qc-trips-t1.6 MV-1): ทุกไฟล์ที่ต่างจากฐานของ a2 (ดู t16a2RangeOf) ต้องอยู่ในตาราง/ORACLE/ledger/scratchpad และทุกกลุ่มอยู่ในงบ */
export function t16a2ScopeProblems(root: string): string[] {
  const rg = t16a2RangeOf(root);
  if (!rg) return ["หาฐานของ a2 ไม่ได้ (merge-base กับ session/trips)"];
  if (rg.mode === "merged") {
    const rows = git(root, ["diff", "--numstat", rg.base, rg.tip]).split("\n").filter(Boolean).map((l) => l.split("\t")).map(([a, d, f]) => [f ?? "", Number(a) || 0, Number(d) || 0] as const);
    return t16a2ProblemsOfRows(rows);
  }
  const rows: (readonly [string, number, number])[] = git(root, ["diff", "--numstat", rg.base]).split("\n").filter(Boolean).map((l) => l.split("\t")).map(([a, d, f]) => [f ?? "", Number(a) || 0, Number(d) || 0] as const);
  for (const f of git(root, ["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean)) { let n = 0; try { n = readFileSync(`${root}/${f}`, "utf8").split("\n").length; } catch { n = 0; } rows.push([f, n, 0]); }
  return t16a2ProblemsOfRows(rows);
}
