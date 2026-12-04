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
/** ORACLE T1.6b2 รอบ 0 (4 ธ.ค. 2569): b1 รวมเข้า session/trips แล้วที่ merge 23f8a61b7 (พ่อแม่แรก = session/trips ก่อนรวม 2001d4d08)
 *  ⇒ ระยะ b2: งานของ b1 = ช่วง B1_PRE..B1_MERGE (ตรึง) · งานของ b2 = merge-base(HEAD, session/trips)..HEAD · ตาราง/งบของ b2 = T16B2_GROUPS */
export const T16B_B1_MERGE = "23f8a61b742be2b999836694b500db0027499f13";
export const T16B_B1_PRE = "2001d4d0891b24d45da6074991ab8423753a498e";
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
/** [ไฟล์ในกลุ่ม, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ T1.6b §8.1 ตาราง T1.6b2 + มติผู้คุมรอบ 9 (K1: booking-screens.ts รวม J5 เป็น −2/+25 · BookingDialogs.tsx −1/+14 · trips.json +14 ต่อไฟล์ · K3 ui-inventory ไม่มีงบ)
 *  🔴 ค่าชั่วคราวของผู้เขียนข้อสอบ (ถามผู้คุม · wo-notes): แถวที่ใบเขียนสองไฟล์คู่กัน = งบรวมของกลุ่ม · "BookingsTable.tsx · booking-screens.ts" ใช้งบใหม่ของรอบ 9 ทั้งกลุ่ม · "+14 ต่อไฟล์" ของ trips.json = งบรวม (ไม่ใช่ +10 +14)
 *  งบ = ผลรวม +/− ของทุกไฟล์ในกลุ่ม (เทียบ merge-base(HEAD, session/trips)) · Infinity = ไม่จำกัด */
export const T16B2_GROUPS: readonly (readonly [readonly string[], number, number])[] = [
  [[M + "public-booking.ts"], 0, 40],
  [[M + "index.ts"], 0, 2],
  [["src/lib/platform/trips-book-core.ts"], 0, 63], // มติรอบ 11 (ข้อสอบรอบ 1): +63
  [["src/lib/platform/trips-book.ts"], 4, 30],
  [["src/app/book/[shop]/my/[token]/page.tsx"], 2, 4],
  [["src/components/book/BookReservation.tsx"], 6, 75],
  [["src/messages/th/book.json"], 0, 24],
  [["src/messages/en/book.json"], 0, 24],
  [["src/components/trips/DepartureDialogs.tsx", M + "departure-screens.ts"], 3, 10], // มติรอบ 11: ลบ −3
  [["src/components/trips/DepartureCancel.tsx", "src/components/trips/DeparturePanel.tsx"], 2, 23], // มติรอบ 11 + ผู้คุม (ข้อสอบรอบ 1): +23/−2
  [["src/components/trips/BookingDialogs.tsx"], 2, 16], // มติรอบ 11 M2: +16/−2
  [["src/components/trips/BookingDrawer.tsx"], 1, 4], // มติรอบ 11 M1: ส่งต่อ prop cashReceipts เท่านั้น
  [["src/components/trips/BookingsTable.tsx", M + "booking-screens.ts"], 2, 25],
  [["src/messages/th/trips.json"], 0, 14],
  [["src/messages/en/trips.json"], 0, 14],
  [["scripts/trips-ui-inventory.json"], Infinity, Infinity],
];
/** ห้ามแตะในระยะ b2 (ใบ §8.1 "ห้ามแตะ" + มติรอบ 9 K1) — ใช้ในข้อความรายงาน (ไฟล์นอกตาราง b2 ถูกจับอยู่แล้ว) */
export const T16B2_FORBIDDEN: readonly RegExp[] = [/^prisma\//, /^src\/lib\/core\//, /^src\/lib\/modules\/trips\/(refund|money|booking|pdpa|cancel-departure|outbox-consumers|money-actions)\.ts$/,
  /^src\/lib\/modules\/trips\/(capacity[\w-]*|notify[\w-]*|trips-self[\w-]*)\.ts$/, /^src\/lib\/platform\/trips-self[\w-]*\.ts$/, /^src\/lib\/outbox-consumers\.ts$/, /^src\/app\/api\//];
/** ไฟล์ข้อสอบ/ตัวช่วยของผู้เขียนข้อสอบ/ผู้คุมในใบนี้ (+ ORACLE-EDIT ที่ผู้คุมสั่งภายหลังให้เติมที่นี่) */
export const T16B_ORACLE: readonly string[] = ["scripts/qc-trips-t1.6b.mts", "scripts/trips-lane-t16b.mts",
  // ORACLE-EDIT ผู้เขียนข้อสอบรอบ 1 (มติรอบ 2 ข.1–ข.4 + รอบ 3 ข.5): ข้อสอบ/ตัวช่วยเดิมที่แก้เพราะ b1 ลง (ไม่ใช่โค้ดของผู้สร้าง)
  "scripts/qc-trips-t1.6.mts", "scripts/trips-lane-t16a2.mts",
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-w1.2b.mts",
  "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts", "scripts/qc-trips-t1.8.mts",
  // ORACLE-EDIT ผู้เขียนข้อสอบรอบ 2 (ผู้คุม 3 ธ.ค.): ข้อขอบเขตของ a1.4a1 S-1/S-3 · t1.9 S-1/S-4 เติม fromT16bLane
  "scripts/qc-trips-a1.4a1.mts", "scripts/qc-trips-t1.9.mts",
  // ORACLE-EDIT ผู้เขียนข้อสอบ T1.6b2 รอบ 1 (มติรอบ 11): w1.2 S-10 เติม fromT16bLane
  "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-a1.4a2.mts",
  "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts",
];

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const gitOk = (root: string, args: string[]): boolean => { try { execFileSync("git", ["-C", root, ...args], { stdio: "ignore" }); return true; } catch { return false; } };

/** งบของไฟล์ b1 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function t16bBudgetOk(path: string, add: number, del: number): boolean {
  const row = T16B_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

/** ระยะของเลน: "b2" เมื่อ merge ของ b1 อยู่ใน session/trips และใน HEAD แล้ว · ไม่งั้น "b1" */
export function t16bPhase(root: string): "b1" | "b2" {
  return gitOk(root, ["merge-base", "--is-ancestor", T16B_B1_MERGE, "session/trips"]) && gitOk(root, ["merge-base", "--is-ancestor", T16B_B1_MERGE, "HEAD"]) ? "b2" : "b1";
}
/** ฐานของ b1: { sha, mode, head? } · mode = "a2-tip" (a2 ยังไม่รวม) | "merge-base" (a2 รวมแล้ว) | "fallback" (หา A2_TIP ไม่เจอ)
 *  | "b1-merged" (ORACLE T1.6b2: b1 รวมแล้ว ⇒ งานของ b1 = sha..head ตรึง · ไม่ปนงาน b2) */
export function t16bBaseOf(root: string): { sha: string; mode: "a2-tip" | "merge-base" | "fallback" | "b1-merged"; head?: string } | null {
  try {
    if (t16bPhase(root) === "b2") return { sha: T16B_B1_PRE, mode: "b1-merged", head: T16B_B1_MERGE };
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
  if (base.mode === "b1-merged") { // ORACLE T1.6b2: งานของ b1 ที่รวมแล้ว (ตรึง) — ตารางและงบ b1 เดิม
    for (const line of git(root, ["diff", "--numstat", base.sha, base.head ?? T16B_B1_MERGE]).split("\n").filter(Boolean)) {
      const [a, d, f] = line.split("\t"); if (!f || ignorable(f)) continue;
      const row = T16B_FILES.find(([x]) => x === f);
      if (!row) bad.push(`นอกตาราง b1: ${f} (+${a}/−${d})`); else if (!t16bBudgetOk(f, Number(a) || 0, Number(d) || 0)) bad.push(`เกินงบ ${f} +${a}/−${d} (ได้ +${row[2]}/−${row[1]})`);
    }
    return bad;
  }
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
  if (t16bPhase(root) === "b2") return rawLaneB2(root, path); // ORACLE T1.6b2: ระยะ b2 ⇒ ตาราง/งบ b2 เท่านั้น (b1 อยู่ใน session/trips แล้ว)
  if (!T16B_FILES.some(([f]) => f === path)) return false;
  try {
    const d = fileDelta(root, path);
    return !!d && t16bBudgetOk(path, d.add, d.del);
  } catch {
    return false;
  }
}

// ═══════════════ ORACLE T1.6b2 รอบ 0 — ตาราง/งบของ b2 ═══════════════
/** งบของกลุ่ม b2 (บริสุทธิ์ · ตัวควบคุมได้): path อยู่ในกลุ่มใด + ผลรวมของกลุ่มอยู่ในงบ · ไม่อยู่ในตาราง ⇒ false */
export function t16b2GroupOf(path: string): (readonly [readonly string[], number, number]) | null {
  return T16B2_GROUPS.find(([fs]) => fs.includes(path)) ?? null;
}
export function t16b2BudgetOk(path: string, add: number, del: number): boolean {
  const g = t16b2GroupOf(path);
  return !!g && Number.isFinite(add) && Number.isFinite(del) && add <= g[2] && del <= g[1];
}
/** ฐานของ b2 = merge-base(HEAD, session/trips) (ระยะ b2 เท่านั้น) */
export function t16b2BaseOf(root: string): string | null {
  if (t16bPhase(root) !== "b2") return null;
  try { return git(root, ["merge-base", "HEAD", "session/trips"]).trim() || null; } catch { return null; }
}
/** +/− รวมของกลุ่มที่ path อยู่ (committed เท่านั้น · เทียบฐานของ b2) · ยังไม่ commit/ไม่มีฐาน ⇒ null */
function groupDelta(root: string, path: string): { add: number; del: number } | null {
  const base = t16b2BaseOf(root); const g = t16b2GroupOf(path);
  if (!base || !g) return null;
  let add = 0, del = 0;
  for (const f of g[0]) {
    if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${f}`]).trim()) return null;
    const line = git(root, ["diff", "--numstat", base, "HEAD", "--", `:(literal)${f}`]).trim();
    if (!line) continue;
    const [a, d] = line.split("\t"); add += Number(a) || 0; del += Number(d) || 0;
  }
  return { add, del };
}
function rawLaneB2(root: string, path: string): boolean {
  if (!t16b2GroupOf(path)) return false;
  try { const d = groupDelta(root, path); return !!d && t16b2BudgetOk(path, d.add, d.del); } catch { return false; }
}
/** ขอบเขตของ b2 (qc-trips-t1.6b S2-1): ทุกไฟล์ที่ต่างจากฐาน b2 (committed + working tree + untracked) อยู่ในตาราง b2 และทุกกลุ่มอยู่ในงบ · ห้ามแตะ ⇒ รายงานชัด · ว่าง = ผ่าน */
export function t16b2ScopeProblems(root: string): string[] {
  const base = t16b2BaseOf(root);
  if (!base) return [`ยังไม่อยู่ในระยะ b2 (merge ของ b1 ${T16B_B1_MERGE.slice(0, 9)} ไม่อยู่ใน session/trips + HEAD)`];
  const bad: string[] = []; const sum = new Map<string, { add: number; del: number }>();
  for (const { f, add, del } of changedSince(root, base)) {
    if (ignorable(f) || sameAsSession(root, f)) continue;
    if (T16B2_FORBIDDEN.some((re) => re.test(f))) { bad.push(`ห้ามแตะ (b2): ${f} (+${add}/−${del})`); continue; }
    const g = t16b2GroupOf(f);
    if (!g) { bad.push(`นอกตาราง b2: ${f} (+${add}/−${del})`); continue; }
    const k = g[0].join(" · "); const c = sum.get(k) ?? { add: 0, del: 0 }; sum.set(k, { add: c.add + add, del: c.del + del });
  }
  for (const [k, c] of sum) { const g = t16b2GroupOf(k.split(" · ")[0] ?? ""); if (g && !t16b2BudgetOk(g[0][0] ?? "", c.add, c.del)) bad.push(`เกินงบ ${k} +${c.add}/−${c.del} (ได้ +${g[2]}/−${g[1]})`); }
  return bad;
}
/** ตัวควบคุมของตาราง b2 (บริสุทธิ์): ไฟล์ห้ามแตะ/นอกตาราง ⇒ false · เกินงบ 1 บรรทัด ⇒ false · พอดีงบ ⇒ true · กลุ่มคู่ใช้งบรวม */
export function t16b2ControlOk(): boolean {
  return !t16b2BudgetOk(M + "cancel-departure.ts", 0, 0) && !t16b2BudgetOk(M + "money.ts", 0, 0) && !t16b2BudgetOk(M + "refund.ts", 0, 0) && !t16b2BudgetOk("src/lib/platform/trips-self.ts", 0, 0)
    && t16b2BudgetOk(M + "public-booking.ts", 40, 0) && !t16b2BudgetOk(M + "public-booking.ts", 41, 0) && !t16b2BudgetOk(M + "public-booking.ts", 0, 1)
    && t16b2BudgetOk("src/lib/platform/trips-book.ts", 30, 4) && !t16b2BudgetOk("src/lib/platform/trips-book.ts", 31, 0) && !t16b2BudgetOk("src/lib/platform/trips-book.ts", 0, 5)
    && t16b2BudgetOk("src/components/book/BookReservation.tsx", 75, 6) && !t16b2BudgetOk("src/components/book/BookReservation.tsx", 76, 0)
    && t16b2BudgetOk(M + "booking-screens.ts", 25, 2) && !t16b2BudgetOk(M + "booking-screens.ts", 26, 0) && !t16b2BudgetOk("src/components/trips/BookingsTable.tsx", 0, 3)
    && t16b2BudgetOk("src/components/trips/BookingDialogs.tsx", 16, 2) && !t16b2BudgetOk("src/components/trips/BookingDialogs.tsx", 17, 0) && !t16b2BudgetOk("src/components/trips/BookingDialogs.tsx", 0, 3)
    && t16b2BudgetOk("src/components/trips/BookingDrawer.tsx", 4, 1) && !t16b2BudgetOk("src/components/trips/BookingDrawer.tsx", 5, 0) && !t16b2BudgetOk("src/components/trips/BookingDrawer.tsx", 0, 2)
    && t16b2BudgetOk("src/components/trips/DepartureDialogs.tsx", 10, 3) && !t16b2BudgetOk(M + "departure-screens.ts", 0, 4) && !t16b2BudgetOk("src/components/trips/DepartureDialogs.tsx", 11, 0)
    && t16b2BudgetOk("src/components/trips/DeparturePanel.tsx", 23, 2) && !t16b2BudgetOk("src/components/trips/DepartureCancel.tsx", 24, 0) && !t16b2BudgetOk("src/components/trips/DepartureCancel.tsx", 0, 3)
    && t16b2BudgetOk("src/lib/platform/trips-book-core.ts", 63, 0) && !t16b2BudgetOk("src/lib/platform/trips-book-core.ts", 64, 0) && !t16b2BudgetOk("src/lib/platform/trips-book-core.ts", 0, 1)
    && t16b2BudgetOk("src/messages/th/trips.json", 14, 0) && !t16b2BudgetOk("src/messages/en/trips.json", 15, 0) && !t16b2BudgetOk("src/messages/th/book.json", 25, 0)
    && t16b2BudgetOk("scripts/trips-ui-inventory.json", 10_000, 10_000) && !t16b2BudgetOk("scripts/visual-trips.mts", 1, 0)
    && T16B2_FORBIDDEN.some((re) => re.test(M + "cancel-departure.ts")) && T16B2_FORBIDDEN.some((re) => re.test("prisma/schema/trips.prisma")) && !T16B2_FORBIDDEN.some((re) => re.test(M + "public-booking.ts"));
}

/** ตัวควบคุม: ไฟล์นอกตาราง (refund.ts · money.ts · snapshot.ts · trips.prisma · rbac · trips-book.ts) ⇒ false · เกินงบ ⇒ false · ในงบพอดี ⇒ true */
export function t16bControlOk(root: string): boolean {
  const b2 = t16bPhase(root) === "b2"; // ORACLE T1.6b2: ระยะ b2 ⇒ trips-book.ts/public-booking.ts เป็นไฟล์ของ b2 (ในงบ) · cancel-departure.ts/jobs.ts ห้ามแตะ
  return !rawLane(root, M + "refund.ts") && !rawLane(root, M + "money.ts") && !rawLane(root, M + "snapshot.ts") && !rawLane(root, "prisma/schema/trips.prisma")
    && !rawLane(root, "src/lib/core/rbac.ts") && (b2 ? t16b2ControlOk() && !rawLane(root, M + "cancel-departure.ts") && !rawLane(root, M + "jobs.ts") : !rawLane(root, "src/lib/platform/trips-book.ts") && !rawLane(root, M + "public-booking.ts"))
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
