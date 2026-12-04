// trips-lane-t19.mts — ORACLE-EDIT (ผู้เขียนข้อสอบ T1.9a รอบ 1 · 2 ธ.ค. 2569 · คำสั่งผู้คุม): ไฟล์ของใบ T1.9a ที่อยู่บนเลน l3 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ T1.9a เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-t18.mts / trips-lane-w14b2.mts)
//   กติกา: path อยู่ในตาราง §2 ของใบ T1.9 รอบ a (ledger/trips-briefs/T1.9.md) + งบในตาราง (ตรงกับ A_FILES ของ scripts/qc-trips-t1.9.mts — S-1 ของใบตรวจว่าเท่ากัน)
//          และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   ฟิกซ์เจอร์ (trips-fixture.mts · seed-trips-qc.mts): ใบให้ "บล็อก // ── T1.9 setup ──" ไม่ให้ตัวเลข ⇒ งบชั่วคราวของผู้เขียนข้อสอบ (ลบ ≤ 2 · เพิ่ม ≤ 160/200)
//          + บรรทัดที่เพิ่มต้องมีป้ายบล็อก — รอผู้คุมยืนยันตัวเลข
//   ORACLE-EDIT T1.9b รอบ 0 (ผู้เขียนข้อสอบ · 3 ธ.ค. 2569): ไฟล์รอบ b (จอ · ข้อความ · หน้า · ทะเบียนปุ่ม · ฉากภาพ) = T19B_FILES (ตาราง §2 รอบ b · ตรงกับ B_FILES ของ scripts/qc-trips-t1.9b.mts — S-3 ของใบตรวจว่าเท่ากัน)
//          งบที่ใบไม่ให้ตัวเลข (ลบของ visual-trips · ทะเบียนปุ่ม) = งบชั่วคราวของผู้เขียนข้อสอบ — รอผู้คุมยืนยัน (ledger/wo-notes/trips-T1.9b.md)
//   ORACLE-EDIT T1.9b รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 5 R1 · รอบ 6 T1 T3): ข้อความ ≤ +260/−0 · onboarding-core.ts ≤ +16/−2 · onboarding.ts ≤ +20/−2 (อยู่ใน T19B_FILES · ตัวควบคุมพิสูจน์ขอบ)
//   ORACLE-EDIT T1.9b รอบ 2 (ผู้เขียนข้อสอบ · มติรอบ 8 งบใหม่ + รอบ 9 W2): จอ ≤ +260 ต่อไฟล์ · SetupParts ≤ +230 · setup/page ≤ +80 · ข้อความ ≤ +275 · onboarding.ts ≤ +62/−6 · onboarding-core.ts ≤ +30/−4 · ไฟล์ใหม่ onboarding-labels.ts ≤ +40 (V11)
//   ORACLE-EDIT T1.9b รอบ 3 (ผู้เขียนข้อสอบ · มติรอบ 10/11): onboarding.ts รวม ≤ +75/−8 · T19_ORACLE + qc-trips-a1.4a1.mts (แก้โดยผู้เขียนข้อสอบ 59e3139d2)
//   ORACLE-EDIT T1.9b รอบ 4 (ผู้เขียนข้อสอบ · มติรอบ 12–13): จอ Setup*.tsx ≤ +300 ต่อไฟล์ · SetupParts ≤ +270 · ข้อความ ≤ +290 ต่อไฟล์ · onboarding.ts รวม ≤ +100/−10 (core +30/−4 · labels +40 · ProductsScreen +6/−0 คงเดิม)
//   ORACLE-EDIT T1.9b รอบ 5 (ผู้เขียนข้อสอบ · มติรอบ 14): onboarding.ts รวม ≤ +115/−10 · onboarding-core.ts รวม ≤ +40/−4 (อื่นคงเดิม)
//   ORACLE-EDIT T1.9b รอบ 6 (ผู้เขียนข้อสอบ · มติรอบ 15): onboarding.ts รวม ≤ +135/−12 · core ≤ +50/−4 · จอตัวช่วย +45 ต่อไฟล์บนเพดานเดิม (ผลรวมส่วนเพิ่ม r9 ≤ 45 ตรวจที่ t1.9b S-1) · trips.json +8 ต่อไฟล์ (≤ +298)
//   ORACLE-EDIT T1.9b รอบ 7 (ผู้เขียนข้อสอบ · มติรอบ 16): จอตัวช่วย +6 (ต่อไฟล์ 351 · Parts 321 · หน้า 131 · ผลรวมส่วนเพิ่มตั้งแต่มติรอบ 15 ≤ 51) · trips.json +2 (≤ +300)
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
const C = "src/components/trips/";
const A = "src/app/app/u/[unitSlug]/";
/** ORACLE-EDIT T1.9b รอบ 0: [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ T1.9 §2 รอบ b (ไฟล์ใหม่ = [ไฟล์, 0, จำนวนบรรทัดสูงสุด]) · visual-trips −2 และทะเบียนปุ่ม 0/600 = งบชั่วคราว (ใบไม่ให้ตัวเลข) */
export const T19B_FILES: readonly (readonly [string, number, number])[] = [
  [A + "trips/setup/page.tsx", 0, 131], // ORACLE-EDIT T1.9b รอบ 6: มติรอบ 15 (+45)
  // ORACLE-EDIT T1.9b รอบ 2: มติรอบ 8 (งบใหม่ · จอ ≤ +260 · Parts ≤ +230 · หน้า ≤ +80 · ข้อความ ≤ +275)
  [A + "trips/page.tsx", 2, 10],
  [A + "page.tsx", 0, 1],
  [A + "trips/products/page.tsx", 0, 6],
  [C + "ProductsScreen.tsx", 0, 6],
  [C + "SetupWizard.tsx", 0, 351], // ORACLE-EDIT T1.9b รอบ 6: มติรอบ 15 จอ +45 (ผลรวมส่วนเพิ่ม r9 ≤ 45 ที่ t1.9b S-1) · // ORACLE-EDIT T1.9b รอบ 4: มติรอบ 12 (จอ ≤ +300 · Parts ≤ +270 · ข้อความ ≤ +290)
  [C + "SetupStepType.tsx", 0, 351],
  [C + "SetupStepProduct.tsx", 0, 351],
  [C + "SetupStepPay.tsx", 0, 351],
  [C + "SetupStepLink.tsx", 0, 351],
  [C + "SetupParts.tsx", 0, 321],
  ["src/messages/th/trips.json", 0, 300], // ORACLE-EDIT T1.9b รอบ 6: มติรอบ 15 (+8)
  // ORACLE-EDIT T1.9b รอบ 1: มติรอบ 6 T1 · รอบ 2: มติรอบ 8 (≤ +275/−0 ต่อไฟล์) · รอบ 4: มติรอบ 12 (≤ +290)
  ["src/messages/en/trips.json", 0, 300],
  ["scripts/trips-ui-inventory.json", 0, 600],
  ["scripts/visual-trips.mts", 2, 50],
  // ORACLE-EDIT T1.9b รอบ 1: ข้อยกเว้นรอบ b ของบริการ (มติรอบ 5 R1 + รอบ 6 T3 · รวมทั้งรอบ เทียบ merge-base หลังรวม T1.9a)
  // ORACLE-EDIT T1.9b รอบ 2: มติรอบ 8 (onboarding-core.ts รวม ≤ +30/−4) + รอบ 9 W2 (onboarding.ts รวม ≤ +62/−6) + ไฟล์ใหม่บริสุทธิ์ของ V11 (≤ +40)
  [M + "onboarding-core.ts", 4, 50], // ORACLE-EDIT T1.9b รอบ 6: มติรอบ 15 (≤ +50/−4) · // ORACLE-EDIT T1.9b รอบ 5: มติรอบ 14 (core รวม ≤ +40/−4)
  [M + "onboarding.ts", 12, 135], // ORACLE-EDIT T1.9b รอบ 6: มติรอบ 15 (≤ +135/−12) · // ORACLE-EDIT T1.9b รอบ 5: มติรอบ 14 (รวม ≤ +115/−10) · ORACLE-EDIT T1.9b รอบ 3: มติรอบ 10 (รวม ≤ +75/−8) · รอบ 4: มติรอบ 12–13 (รวม ≤ +100/−10)
  [M + "onboarding-labels.ts", 0, 40],
];
/** งบของไฟล์ T1.9b (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function t19bBudgetOk(path: string, add: number, del: number): boolean {
  const row = T19B_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}
/** ไฟล์ฟิกซ์เจอร์ที่ต้องมีป้ายบล็อก T1.9 ในบรรทัดที่เพิ่ม */
export const T19_FIXTURE_FILES: readonly string[] = ["scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"];

/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ T1.9 (ไม่ใช่โค้ดของผู้สร้าง) */
export const T19_ORACLE: readonly string[] = [
  "scripts/qc-trips-t1.9.mts", "scripts/qc-trips-t1.9b.mts", "scripts/trips-lane-t19.mts", // ORACLE-EDIT T1.9b รอบ 0: + ข้อสอบรอบ b
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts",
  "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.4.mts", "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts",
  "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t0.8.mts",
  "scripts/qc-trips-t1.1.mts", "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t1.6.mts",
  "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-t1.8.mts",
  "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts",
  "scripts/qc-trips-a1.4a1.mts", // ORACLE-EDIT T1.9b รอบ 3: แก้โดยผู้เขียนข้อสอบ (59e3139d2 · fromT19Lane) ไม่ใช่ผู้สร้าง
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
  const isB = T19B_FILES.some(([f]) => f === path); // ORACLE-EDIT T1.9b รอบ 0
  if (!T19_FILES.some(([f]) => f === path) && !isB) return false;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return false;
    if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return false; // ต้อง commit แล้ว
    const ns = git(root, ["diff", "--numstat", mb, "--", `:(literal)${path}`]).trim().split(/\s+/);
    if (!(isB ? t19bBudgetOk : t19BudgetOk)(path, Number(ns[0] || 0), Number(ns[1] || 0))) return false;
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
  // ORACLE-EDIT T1.9b รอบ 0: SetupWizard.tsx เป็นไฟล์ของรอบ b แล้ว ⇒ ตัวควบคุม "นอกตาราง" ใช้ BookingsScreen.tsx / trips/layout.tsx แทน + งบรอบ b (เกิน ⇒ false · ในงบ ⇒ true)
  return !rawLane(root, M + "products.ts") && !rawLane(root, M + "prices.ts") && !rawLane(root, "src/components/trips/BookingsScreen.tsx") && !rawLane(root, "src/app/app/u/[unitSlug]/trips/layout.tsx") && !rawLane(root, "src/lib/core/rbac.ts")
    && !t19bBudgetOk(C + "ProductsScreen.tsx", 7, 0) && !t19bBudgetOk(C + "ProductsScreen.tsx", 1, 1) && t19bBudgetOk(C + "ProductsScreen.tsx", 6, 0) && !t19bBudgetOk("src/messages/th/trips.json", 10, 1) && !t19bBudgetOk(C + "BookingsScreen.tsx", 0, 0)
    && !rawLane(root, "src/lib/payment/service.ts")
    // ORACLE-EDIT T1.9b รอบ 1: ขอบงบใหม่ (R1+T3 · T1) — เกิน ⇒ false · พอดี ⇒ true
    // ORACLE-EDIT T1.9b รอบ 2 (มติรอบ 8 + 9): ขอบงบใหม่ — เกินหนึ่งบรรทัด ⇒ false · พอดี ⇒ true · ไฟล์อื่นใต้ trips/ ⇒ false
    // ORACLE-EDIT T1.9b รอบ 5 (มติรอบ 14): core รวม ≤ +40/−4 — เกินหนึ่งบรรทัด ⇒ false · พอดี ⇒ true
    && !t19bBudgetOk(M + "onboarding-core.ts", 51, 0) && !t19bBudgetOk(M + "onboarding-core.ts", 50, 5) && t19bBudgetOk(M + "onboarding-core.ts", 50, 4) /* รอบ 6 */
    // ORACLE-EDIT T1.9b รอบ 3 (มติรอบ 10): onboarding.ts รวม ≤ +75/−8 · รอบ 4 (มติรอบ 13): ≤ +100/−10 — เกินหนึ่งบรรทัด ⇒ false · พอดี ⇒ true
    // ORACLE-EDIT T1.9b รอบ 5 (มติรอบ 14): onboarding.ts รวม ≤ +115/−10
    && !t19bBudgetOk(M + "onboarding.ts", 136, 0) && !t19bBudgetOk(M + "onboarding.ts", 135, 13) && t19bBudgetOk(M + "onboarding.ts", 135, 12) /* รอบ 6 */
    && !t19bBudgetOk(M + "onboarding-labels.ts", 41, 0) && !t19bBudgetOk(M + "onboarding-labels.ts", 40, 1) && t19bBudgetOk(M + "onboarding-labels.ts", 40, 0) && !t19bBudgetOk(M + "onboarding-label.ts", 1, 0)
    // ORACLE-EDIT T1.9b รอบ 4 (มติรอบ 12): จอ +300 · Parts +270 · ข้อความ +290 — เกินหนึ่งบรรทัด ⇒ false · พอดี ⇒ true
    && !t19bBudgetOk(C + "SetupWizard.tsx", 352, 0) && t19bBudgetOk(C + "SetupWizard.tsx", 351, 0) && !t19bBudgetOk(C + "SetupStepLink.tsx", 352, 0) && t19bBudgetOk(C + "SetupStepProduct.tsx", 351, 0) && !t19bBudgetOk(C + "SetupStepProduct.tsx", 351, 1)
    && !t19bBudgetOk(C + "SetupStepType.tsx", 352, 0) && !t19bBudgetOk(C + "SetupStepPay.tsx", 352, 0) && !t19bBudgetOk(C + "SetupStepProduct.tsx", 352, 0)
    && !t19bBudgetOk(C + "SetupParts.tsx", 322, 0) && t19bBudgetOk(C + "SetupParts.tsx", 321, 0) && !t19bBudgetOk(A + "trips/setup/page.tsx", 132, 0) && t19bBudgetOk(A + "trips/setup/page.tsx", 131, 0)
    && !t19bBudgetOk("src/messages/th/trips.json", 301, 0) && t19bBudgetOk("src/messages/th/trips.json", 300, 0) && !t19bBudgetOk("src/messages/en/trips.json", 301, 0) && t19bBudgetOk("src/messages/en/trips.json", 300, 0) && !t19bBudgetOk("src/messages/en/trips.json", 1, 1)
    && !t19BudgetOk(M + "onboarding.ts", 601, 0) && !t19BudgetOk(M + "onboarding-core.ts", 291, 0) && !t19BudgetOk(M + "index.ts", 1, 1) && t19BudgetOk(M + "onboarding.ts", 600, 0) && t19BudgetOk(M + "onboarding-core.ts", 290, 0) && !t19BudgetOk(M + "screens.ts", 0, 0)
    && t19FixtureMarked([`  ${T19_FIXTURE_MARK}`, "x"]) && !t19FixtureMarked(["const x = 1;"]);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ T1.9a บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ T1.9 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromT19Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = t19ControlOk(root);
  return ctl && rawLane(root, path);
}
