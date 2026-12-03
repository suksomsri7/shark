// trips-lane-w15.mts — ผู้เขียนข้อสอบ W1.5a รอบ 0 (2 ธ.ค. 2569 · ก่อนผู้สร้าง): ไฟล์ของใบ W1.5a ที่อยู่บนเลน l2 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ W1.5a เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-w14b2.mts)
//   กติกา: path อยู่ในตาราง §2.1 ของใบ W1.5 (ledger/trips-briefs/W1.5.md) + งบ (ตรงกับ SCOPE ของ scripts/qc-trips-w1.5a.mts — ข้อ S-1 ของใบตรวจว่าเท่ากัน)
//          และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   ไฟล์ข้อสอบ/ตัวช่วย/โพรบของผู้เขียนข้อสอบ W1.5 (W15_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ไม่ผ่าน ⇒ คืน false ทุกไฟล์ (ข้อขอบเขตของใบอื่นแดง ไม่เงียบ)
//   W1.5b: ตารางนี้ครอบเฉพาะ a — ผู้คุมต่อแถวของ b ตอน ORACLE-EDIT §4.3 · หลังรวมเข้า session/trips ทุกไฟล์ตรง session/trips ⇒ ตัวช่วยนี้ไม่มีผล
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";

const B = "src/components/book/";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ W1.5 §2.1 (W1.5a) · ไฟล์ที่ใบให้หลายจุด = ผลรวมของจุด */
export const W15A_FILES: readonly (readonly [string, number, number])[] = [
  ["src/proxy.ts", 3, 22], ["src/app/layout.tsx", 3, 12], [B + "BookShell.tsx", 2, 32],
  [B + "BookIndex.tsx", 1, 1], // :42
  [B + "BookProduct.tsx", 9, 11], // :19 :20 :120 :177 + มติรอบ 4 งบ G1 (ผู้สร้าง r2 · ORACLE-EDIT W1.5a รอบ 2)
  [B + "BookFull.tsx", 1, 1], // :12
  [B + "BookCheckout.tsx", 7, 8], // :40 (−1/+1) + :44,49,53,57,63,68 (ใบเขียน −5/+6 แต่ระบุ 6 บรรทัด + ค่าคงที่ id ⇒ −6/+7) — รวม −7/+8
  [B + "BookCalendar.tsx", 6, 6], // :15 :150 + มติ R2 (:131,138 · +4/−4 เพิ่ม · ORACLE-EDIT W1.5a รอบ 1)
  [B + "BookFlowParts.tsx", 4, 4] /* ใบ −3/+4 · ต้องแก้ 4 บรรทัด */, [B + "BookSelect.tsx", 3, 9] /* มติรอบ 4 งบ G1 (ORACLE-EDIT W1.5a รอบ 2) */,
];

/** ไฟล์ของผู้เขียนข้อสอบ W1.5 (โพรบ · ข้อสอบ · ตัวช่วยนี้) + ข้อสอบใบอื่นที่ต่อตัวช่วยนี้เข้าข้อขอบเขต (ORACLE-EDIT W1.5a รอบ 0) */
export const W15_ORACLE: readonly string[] = [
  "scripts/probe-trips-book.mts", "scripts/probe-trips-book-a11y.mts", "scripts/qc-trips-w1.5a.mts", "scripts/trips-lane-w15.mts",
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.4.mts",
  "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t0.8.mts", "scripts/qc-trips-t1.1.mts",
  "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t1.6.mts", "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts",
  "scripts/qc-trips-t1.8.mts", "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.4.mts",
  "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts",
];

/** งบของไฟล์ W1.5a (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function w15BudgetOk(path: string, add: number, del: number): boolean {
  const row = W15A_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

function rawLane(root: string, path: string): boolean {
  if (W15_ORACLE.includes(path)) return true;
  if (!W15A_FILES.some(([f]) => f === path)) return false;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return false;
    if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return false; // ต้อง commit แล้ว
    if (git(root, ["diff", "--name-only", "HEAD", "--", `:(literal)${path}`]).trim()) return false; // ยังแก้ค้างไม่ commit ⇒ นับ
    const ns = git(root, ["diff", "--numstat", mb, "HEAD", "--", `:(literal)${path}`]).trim().split(/\s+/);
    return w15BudgetOk(path, Number(ns[0] || 0), Number(ns[1] || 0));
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (ข้อมูล/บริการหน้าจอง · ไฟล์ของ b · core) ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true */
export function w15ControlOk(root: string): boolean {
  return !rawLane(root, "src/lib/platform/trips-public.ts") && !rawLane(root, B + "BookLive.tsx") && !rawLane(root, B + "BookReservation.tsx") && !rawLane(root, "src/app/globals.css")
    && !rawLane(root, "next.config.ts") && !w15BudgetOk("src/proxy.ts", 23, 0) && !w15BudgetOk(B + "BookSelect.tsx", 10, 3) && !w15BudgetOk(B + "BookSelect.tsx", 9, 4) && !w15BudgetOk(B + "BookProduct.tsx", 12, 9) && w15BudgetOk(B + "BookSelect.tsx", 9, 3) && w15BudgetOk("src/proxy.ts", 22, 3) && !w15BudgetOk("src/i18n/request.ts", 0, 0);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ W1.5a บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ของผู้เขียนข้อสอบ W1.5 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromW15Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = w15ControlOk(root);
  return ctl && rawLane(root, path);
}
