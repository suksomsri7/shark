// trips-lane-t19.mts — ORACLE-EDIT (ผู้เขียนข้อสอบ T1.9a รอบ 1 · 2 ธ.ค. 2569 · คำสั่งผู้คุม): ไฟล์ของใบ T1.9a ที่อยู่บนเลน l3 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ T1.9a เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-t18.mts / trips-lane-w14b2.mts)
//   กติกา: path อยู่ในตาราง §2 ของใบ T1.9 รอบ a (ledger/trips-briefs/T1.9.md) + งบในตาราง (ตรงกับ A_FILES ของ scripts/qc-trips-t1.9.mts — S-1 ของใบตรวจว่าเท่ากัน)
//          และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   ฟิกซ์เจอร์ (trips-fixture.mts · seed-trips-qc.mts): ใบให้ "บล็อก // ── T1.9 setup ──" ไม่ให้ตัวเลข ⇒ งบชั่วคราวของผู้เขียนข้อสอบ (ลบ ≤ 2 · เพิ่ม ≤ 160/200)
//          + บรรทัดที่เพิ่มต้องมีป้ายบล็อก — รอผู้คุมยืนยันตัวเลข
//   ไฟล์รอบ b (จอ · ข้อความ · หน้า) ไม่อยู่ในตัวช่วยนี้ — เพิ่มเมื่อใบ T1.9b เริ่ม
//   ไฟล์ข้อสอบ/ตัวช่วยที่แก้ด้วย ORACLE-EDIT ในใบ T1.9 (T19_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ตัวควบคุมไม่ผ่าน ⇒ คืน false ทุกไฟล์ (ข้อขอบเขตของใบอื่นแดง ไม่เงียบ)
//   หลังรวม T1.9a เข้า session/trips ทุกไฟล์ตรงกับ session/trips ⇒ ตัวช่วยนี้ไม่มีผล (ข้อเดิมตัดด้วย same()/sameAsSession ของตัวเอง)
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";

const M = "src/lib/modules/trips/";
export const T19_FIXTURE_MARK = "// ── T1.9 setup ──";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ไฟล์ใหม่ = [ไฟล์, 0, จำนวนบรรทัดสูงสุด] · ใบ T1.9 §2 รอบ a · ORACLE-EDIT รอบ 2: มติผู้คุมรอบ 3 (onboarding.ts 600 · onboarding-core.ts 290) + มติรอบ 2 (งบฟิกซ์เจอร์) */
export const T19_FILES: readonly (readonly [string, number, number])[] = [
  [M + "onboarding-core.ts", 0, 290],
  [M + "onboarding.ts", 0, 600],
  [M + "onboarding-actions.ts", 0, 130],
  [M + "index.ts", 0, 12],
  ["src/components/trips/trips-shared.ts", 0, 15],
  ["scripts/trips-fixture.mts", 2, 160],
  ["scripts/seed-trips-qc.mts", 2, 200],
];
/** ไฟล์ฟิกซ์เจอร์ที่ต้องมีป้ายบล็อก T1.9 ในบรรทัดที่เพิ่ม */
export const T19_FIXTURE_FILES: readonly string[] = ["scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"];

/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ T1.9 (ไม่ใช่โค้ดของผู้สร้าง) */
export const T19_ORACLE: readonly string[] = [
  "scripts/qc-trips-t1.9.mts", "scripts/trips-lane-t19.mts",
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts",
  "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.4.mts", "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts",
  "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t0.8.mts",
  "scripts/qc-trips-t1.1.mts", "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t1.6.mts",
  "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-t1.8.mts",
  "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts",
];

/** งบของไฟล์ T1.9a (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function t19BudgetOk(path: string, add: number, del: number): boolean {
  const row = T19_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** บรรทัดที่เพิ่มในไฟล์ฟิกซ์เจอร์มีป้ายบล็อก T1.9 (ไม่มีบรรทัดเพิ่ม ⇒ true) */
export function t19FixtureMarked(addedLines: readonly string[]): boolean {
  const real = addedLines.filter((l) => l.trim() !== "");
  return real.length === 0 || real.some((l) => l.includes(T19_FIXTURE_MARK));
}

function rawLane(root: string, path: string): boolean {
  if (T19_ORACLE.includes(path)) return true;
  if (!T19_FILES.some(([f]) => f === path)) return false;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return false;
    if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return false; // ต้อง commit แล้ว
    const ns = git(root, ["diff", "--numstat", mb, "--", `:(literal)${path}`]).trim().split(/\s+/);
    if (!t19BudgetOk(path, Number(ns[0] || 0), Number(ns[1] || 0))) return false;
    if (T19_FIXTURE_FILES.includes(path)) {
      const added = git(root, ["diff", "-U0", mb, "--", `:(literal)${path}`]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
      if (!t19FixtureMarked(added)) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (บริการเดิม · จอรอบ b · core) ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true · ฟิกซ์เจอร์ไม่มีป้าย ⇒ false */
export function t19ControlOk(root: string): boolean {
  return !rawLane(root, M + "products.ts") && !rawLane(root, M + "prices.ts") && !rawLane(root, "src/components/trips/SetupWizard.tsx") && !rawLane(root, "src/lib/core/rbac.ts")
    && !rawLane(root, "src/lib/payment/service.ts")
    && !t19BudgetOk(M + "onboarding.ts", 601, 0) && !t19BudgetOk(M + "onboarding-core.ts", 291, 0) && !t19BudgetOk(M + "index.ts", 1, 1) && t19BudgetOk(M + "onboarding.ts", 600, 0) && t19BudgetOk(M + "onboarding-core.ts", 290, 0) && !t19BudgetOk(M + "screens.ts", 0, 0)
    && t19FixtureMarked([`  ${T19_FIXTURE_MARK}`, "x"]) && !t19FixtureMarked(["const x = 1;"]);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ T1.9a บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ T1.9 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromT19Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = t19ControlOk(root);
  return ctl && rawLane(root, path);
}
