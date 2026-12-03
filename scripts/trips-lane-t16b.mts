// trips-lane-t16b.mts — ผู้เขียนข้อสอบ T1.6b1 รอบ 0 (3 ธ.ค. 2569): ไฟล์ของใบ T1.6b1 ที่อยู่บนเลน l1 (ยังไม่รวมเข้า session/trips)
//   แบบเดียวกับ trips-lane-t16a2.mts / trips-lane-t19.mts — ใช้ได้ 2 ทาง:
//   (1) ข้อขอบเขตของใบนี้ (qc-trips-t1.6b S-1): t16bScopeProblems(root) — ทุกไฟล์ที่ต่างจากฐานของ b1 ต้องอยู่ในตาราง §8.1 [b1] และอยู่ในงบ
//   (2) ข้อขอบเขตของใบอื่น (ORACLE-EDIT ที่คาดเมื่อ b1 ลง · ดู ledger/wo-notes/trips-T1.6b1.md): fromT16bLane(root, path) ⇒ ไฟล์ของ b1 ที่อยู่ในงบ ไม่นับเป็นการแตะของใบนั้น
//   🔴 ฐานของ b1 (ข้อกำกวม A1 ใน wo-notes · ค่าที่ข้อสอบใช้ชั่วคราว): ใบ §8.1 ให้ "เทียบ merge-base กับ session/trips" แต่บนเลนนี้ a2 ยังไม่รวม ⇒
//      merge-base เห็นงานของ a2 ปนกับ b1 ในไฟล์เดียวกัน (cancel-departure.ts · core · DepartureCancel.tsx · ข้อความ · index.ts · booking-screens.ts · jobs.ts)
//      ⇒ ระหว่างที่ a2 ยังไม่อยู่ใน session/trips: ฐาน = ปลายของ a2 ที่ผู้คุมรับ (A2_TIP · จุดแตกกิ่ง wip/trips-t1.6b) ⇒ ความต่าง = งานของ b1 ล้วน
//      หลัง a2 รวม (A2_TIP เป็นบรรพบุรุษของ session/trips): ฐาน = merge-base(HEAD, session/trips) ตามใบ
//      หา A2_TIP ไม่เจอ (โคลนตื้น) ⇒ ฐาน = merge-base และไฟล์ที่ fromT16a2Lane รับ (ส่วนของ a2 อยู่ในงบ a2) ไม่นับ — ทางสำรอง · รายงานใน S-1
//   ไฟล์ที่ตรงกับ session/trips ทุกตัวอักษร (มาจากการรวม session/trips เข้าเลน) ไม่นับ
//   ไฟล์ข้อสอบ/ตัวช่วยที่ผู้เขียนข้อสอบ/ผู้คุมแก้ในใบนี้ (T16B_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ · ledger/ scratchpad/ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก fromT16bLane ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ไม่ผ่าน ⇒ คืน false ทุกไฟล์ (ข้อของใบอื่นแดง ไม่เงียบ)
// 🔴 ไม่ import อะไรนอก node: และ ./trips-lane-t16a2 (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fromT16a2Lane } from "./trips-lane-t16a2.mjs";

/** ปลายของ T1.6a2 ที่ผู้คุมรับ (มติ a2-7) = จุดแตกกิ่ง wip/trips-t1.6b (merge session/trips → wip/trips-t1.6a2) */
export const T16B_A2_TIP = "4352d6c14a182782e664e497206a1ab2d8cf5a5b";
const M = "src/lib/modules/trips/";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ T1.6b §8.1 ตาราง T1.6b1 (ข้อความ th/en แยกไฟล์) + งบเพิ่มของมติผู้คุมรอบ 3–4
 *  ORACLE-EDIT ผู้เขียนข้อสอบรอบ 1 (3 ธ.ค. 2569 · มติรอบ 3 "งบเพิ่ม r2" + รอบ 4 M6 "งบลบ −16"): cancel-departure.ts +190→+225 / −6→−16 · jobs.ts +150→+175 ·
 *  DepartureCancel.tsx +80→+90 (ลบ −2 คงเดิม) · ข้อความ th/en +20→+24 ต่อไฟล์ · ไฟล์อื่นตาม §8.1 (core +45 · minute-jobs +8 · index +6 · booking-screens +4)
 *  ORACLE-EDIT ผู้เขียนข้อสอบรอบ 3 (มติรอบ 5 "งบเพิ่ม" Q1–Q4): cancel-departure.ts +225→+255 · core +45→+60 · DepartureCancel.tsx +90→+130 · ข้อความ th/en +24→+34 ต่อไฟล์ */
export const T16B_FILES: readonly (readonly [string, number, number])[] = [
  [M + "cancel-departure.ts", 16, 255],
  [M + "cancel-departure-core.ts", 0, 60],
  [M + "jobs.ts", 0, 175],
  ["src/lib/platform/minute-jobs.ts", 0, 8],
  [M + "index.ts", 0, 6],
  [M + "booking-screens.ts", 0, 4],
  ["src/components/trips/DepartureCancel.tsx", 2, 130],
  ["src/messages/th/trips.json", 0, 34],
  ["src/messages/en/trips.json", 0, 34],
];
/** ไฟล์ข้อสอบ/ตัวช่วยของผู้เขียนข้อสอบ/ผู้คุมในใบนี้ (+ ORACLE-EDIT ที่ผู้คุมสั่งภายหลังให้เติมที่นี่) */
export const T16B_ORACLE: readonly string[] = ["scripts/qc-trips-t1.6b.mts", "scripts/trips-lane-t16b.mts",
  // ORACLE-EDIT ผู้เขียนข้อสอบรอบ 1 (มติรอบ 2 ข.1–ข.4 + รอบ 3 ข.5): ข้อสอบ/ตัวช่วยเดิมที่แก้เพราะ b1 ลง (ไม่ใช่โค้ดของผู้สร้าง)
  "scripts/qc-trips-t1.6.mts", "scripts/trips-lane-t16a2.mts",
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-w1.2b.mts",
  "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts", "scripts/qc-trips-t1.8.mts",
  // ORACLE-EDIT ผู้เขียนข้อสอบรอบ 2 (ผู้คุม 3 ธ.ค.): ข้อขอบเขตของ a1.4a1 S-1/S-3 · t1.9 S-1/S-4 เติม fromT16bLane
  "scripts/qc-trips-a1.4a1.mts", "scripts/qc-trips-t1.9.mts",
];

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const gitOk = (root: string, args: string[]): boolean => { try { execFileSync("git", ["-C", root, ...args], { stdio: "ignore" }); return true; } catch { return false; } };

/** งบของไฟล์ b1 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function t16bBudgetOk(path: string, add: number, del: number): boolean {
  const row = T16B_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

/** ฐานของ b1: { sha, mode } · mode = "a2-tip" (a2 ยังไม่รวม) | "merge-base" (a2 รวมแล้ว) | "fallback" (หา A2_TIP ไม่เจอ) */
export function t16bBaseOf(root: string): { sha: string; mode: "a2-tip" | "merge-base" | "fallback" } | null {
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return null;
    if (!gitOk(root, ["cat-file", "-e", `${T16B_A2_TIP}^{commit}`])) return { sha: mb, mode: "fallback" };
    if (gitOk(root, ["merge-base", "--is-ancestor", T16B_A2_TIP, "session/trips"])) return { sha: mb, mode: "merge-base" };
    if (!gitOk(root, ["merge-base", "--is-ancestor", T16B_A2_TIP, "HEAD"])) return { sha: mb, mode: "fallback" };
    return { sha: T16B_A2_TIP, mode: "a2-tip" };
  } catch {
    return null;
  }
}
const sameAsSession = (root: string, f: string): boolean => {
  try { return git(root, ["diff", "--name-only", "session/trips", "--", `:(literal)${f}`]).trim() === "" && git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${f}`]).trim() === ""; } catch { return false; }
};
/** ทุกไฟล์ที่ต่างจากฐาน (committed + working tree + untracked) พร้อม +/− (ไฟล์ untracked = จำนวนบรรทัด) */
function changedSince(root: string, base: string): { f: string; add: number; del: number }[] {
  const out = new Map<string, { f: string; add: number; del: number }>();
  for (const line of git(root, ["diff", "--numstat", base]).split("\n").filter(Boolean)) {
    const [a, d, f] = line.split("\t");
    if (f) out.set(f, { f, add: Number(a) || 0, del: Number(d) || 0 });
  }
  for (const f of git(root, ["ls-files", "--others", "--exclude-standard"]).split("\n").filter(Boolean)) {
    let n = 0;
    try { n = readFileSync(`${root}/${f}`, "utf8").split("\n").length; } catch { n = 0; }
    out.set(f, { f, add: n, del: 0 });
  }
  return [...out.values()];
}
const ignorable = (f: string) => f.startsWith("ledger/") || f.startsWith("scratchpad/") || T16B_ORACLE.includes(f);

/** รายงานขอบเขตของ b1 (qc-trips-t1.6b S-1): ไฟล์นอกตาราง §8.1 [b1] · เกินงบ · ฐานหาไม่ได้ — ว่าง = ผ่าน */
export function t16bScopeProblems(root: string): string[] {
  const base = t16bBaseOf(root);
  if (!base) return ["หาฐานของ b1 ไม่ได้ (merge-base กับ session/trips)"];
  const bad: string[] = [];
  for (const { f, add, del } of changedSince(root, base.sha)) {
    if (ignorable(f) || sameAsSession(root, f)) continue;
    if (base.mode === "fallback" && fromT16a2Lane(root, f) && !T16B_FILES.some(([x]) => x === f)) continue; // ทางสำรอง: ไฟล์ของ a2 ล้วน (ในงบ a2) ไม่ใช่ของ b1
    const row = T16B_FILES.find(([x]) => x === f);
    if (!row) { bad.push(`นอกตาราง b1: ${f} (+${add}/−${del})`); continue; }
    if (base.mode !== "fallback" && !t16bBudgetOk(f, add, del)) bad.push(`เกินงบ ${f} +${add}/−${del} (ได้ +${row[2]}/−${row[1]})`);
  }
  if (base.mode === "fallback") bad.push(`ฐานสำรอง (หา A2_TIP ${T16B_A2_TIP.slice(0, 9)} ไม่เจอ) — งบต่อไฟล์ตรวจไม่ได้ เพราะไฟล์ที่ a2 และ b1 แตะร่วมนับรวมกัน (ผู้คุมตัดสิน)`);
  return bad;
}

/** ยอด +/− ของไฟล์ (committed เท่านั้น) เทียบฐานของ b1 · ยังไม่ commit ⇒ null */
function fileDelta(root: string, path: string): { add: number; del: number } | null {
  const base = t16bBaseOf(root);
  if (!base || base.mode === "fallback") return null;
  if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return null;
  const line = git(root, ["diff", "--numstat", base.sha, "HEAD", "--", `:(literal)${path}`]).trim();
  if (!line) return { add: 0, del: 0 };
  const [a, d] = line.split("\t");
  return { add: Number(a) || 0, del: Number(d) || 0 };
}
function rawLane(root: string, path: string): boolean {
  if (T16B_ORACLE.includes(path)) return true;
  if (!T16B_FILES.some(([f]) => f === path)) return false;
  try {
    const d = fileDelta(root, path);
    return !!d && t16bBudgetOk(path, d.add, d.del);
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (refund.ts · money.ts · snapshot.ts · trips.prisma · rbac · trips-book.ts) ⇒ false · เกินงบ ⇒ false · ในงบพอดี ⇒ true */
export function t16bControlOk(root: string): boolean {
  return !rawLane(root, M + "refund.ts") && !rawLane(root, M + "money.ts") && !rawLane(root, M + "snapshot.ts") && !rawLane(root, "prisma/schema/trips.prisma")
    && !rawLane(root, "src/lib/core/rbac.ts") && !rawLane(root, "src/lib/platform/trips-book.ts") && !rawLane(root, M + "public-booking.ts")
    && t16bBudgetOk(M + "jobs.ts", 175, 0) && !t16bBudgetOk(M + "jobs.ts", 176, 0) && !t16bBudgetOk(M + "jobs.ts", 0, 1)
    && t16bBudgetOk(M + "cancel-departure.ts", 255, 16) && !t16bBudgetOk(M + "cancel-departure.ts", 256, 0) && !t16bBudgetOk(M + "cancel-departure.ts", 0, 17)
    && t16bBudgetOk(M + "cancel-departure-core.ts", 60, 0) && !t16bBudgetOk(M + "cancel-departure-core.ts", 61, 0) && !t16bBudgetOk(M + "cancel-departure-core.ts", 0, 1)
    && t16bBudgetOk("src/lib/platform/minute-jobs.ts", 8, 0) && !t16bBudgetOk("src/lib/platform/minute-jobs.ts", 9, 0) && !t16bBudgetOk(M + "index.ts", 7, 0) && t16bBudgetOk(M + "index.ts", 6, 0)
    && !t16bBudgetOk(M + "booking-screens.ts", 5, 0) && t16bBudgetOk("src/components/trips/DepartureCancel.tsx", 130, 2) && !t16bBudgetOk("src/components/trips/DepartureCancel.tsx", 131, 0) && !t16bBudgetOk("src/components/trips/DepartureCancel.tsx", 0, 3)
    && t16bBudgetOk("src/messages/th/trips.json", 34, 0) && !t16bBudgetOk("src/messages/th/trips.json", 35, 0) && t16bBudgetOk("src/messages/en/trips.json", 34, 0) && !t16bBudgetOk("src/messages/en/trips.json", 35, 0) && !t16bBudgetOk("src/messages/en/trips.json", 0, 1)
    && !t16bBudgetOk(M + "refund.ts", 0, 0) && !t16bBudgetOk(M + "money.ts", 0, 0) && !t16bBudgetOk("src/components/trips/DepartureCancelMove.tsx", 1, 0);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ T1.6b1 บนเลนและอยู่ในงบ (เทียบฐานของ b1) หรือเป็นไฟล์ข้อสอบของใบนี้ · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้/ฐานสำรอง ⇒ false */
export function fromT16bLane(root: string, path: string): boolean {
  if (ctl === null) ctl = t16bControlOk(root);
  return ctl && rawLane(root, path);
}
