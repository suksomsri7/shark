// trips-lane-t18.mts — ORACLE-EDIT (ผู้เขียนข้อสอบ T1.8a รอบ 3 · 30 พ.ย. 2569 · คำสั่งผู้คุม ข้อ 4): ไฟล์ของใบ T1.8a ที่อยู่บนเลน (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบเก่าเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ T1.8 เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น
//   กติกา: path อยู่ในรายการ §3 ของใบ T1.8 (ledger/trips-briefs/T1.8.md · + งบมติรอบ 4 T2: jobs.ts +40 · notify.ts +30)
//   ORACLE-EDIT (ผู้เขียนข้อสอบ T1.8a รอบ 5 · 30 พ.ย. 2569): งบตามมติรอบ 5 (T1.8.md:272) — notify-customer.ts +31/−4 · notify-core.ts 240 · notify.ts 420 · jobs.ts +210 · booking-screens.ts +46 · BookingDrawer.tsx +48
//   ORACLE-EDIT (รอบ 6 · มติรอบ 6): BookingDrawer.tsx +60 · notify.ts 450 · notify-core.ts 270 · booking-screens.ts +56 · TripsSettings.tsx +30 · trips-settings.ts +45 · jobs.ts +220 · ข้อความ th/en +50 ต่อไฟล์ · defs/trips.ts +8/−4
//          และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบของ §3 ⇒ ไม่นับเป็นของใบเก่า · เกินงบ/นอกรายการ ⇒ ยังนับ (ข้อยังแดงตามเจตนาเดิม)
//   ไฟล์ข้อสอบที่ผู้เขียนข้อสอบ/ผู้คุมแก้ด้วย ORACLE-EDIT ในใบ T1.8 (T18_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   หลังรวม T1.8 เข้า session/trips ทุกไฟล์ตรงกับ session/trips ⇒ ตัวช่วยนี้ไม่มีผล (ข้อเดิมตัดด้วย same() ของตัวเอง)
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";

/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ T1.8 §3 + มติรอบ 4 T2 + มติรอบ 5 + มติรอบ 6 */
export const T18_FILES: readonly (readonly [string, number, number])[] = [
  ["src/lib/platform/notify-customer.ts", 4, 31],
  ["src/lib/core/settings/defs/trips.ts", 4, 8],
  ["src/lib/modules/trips/notify-core.ts", 0, 270],
  ["src/lib/modules/trips/notify.ts", 0, 450],
  ["src/lib/modules/trips/jobs.ts", 2, 220],
  ["src/lib/modules/trips/manifest.ts", 2, 30],
  ["src/lib/modules/trips/trips-settings.ts", 2, 45],
  ["src/lib/modules/trips/booking-screens.ts", 2, 56],
  ["src/lib/modules/trips/index.ts", 0, 8],
  ["src/lib/outbox-consumers.ts", 2, 4],
  ["src/lib/platform/minute-jobs.ts", 0, 8],
  ["src/components/trips/BookingDrawer.tsx", 2, 60],
  ["src/components/trips/TripsMsgPreview.tsx", 0, 90],
  ["src/components/trips/TripsSettings.tsx", 2, 30],
  ["src/messages/th/trips.json", 0, 50],
  ["src/messages/en/trips.json", 0, 50],
];

/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ T1.8 (ไม่ใช่โค้ดของผู้สร้าง) */
export const T18_ORACLE: readonly string[] = [
  "scripts/qc-trips-t1.8.mts", "scripts/qc-trips-t0.1.mts", "scripts/trips-lane-t18.mts",
  "scripts/qc-trips-w1.4.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.1.mts",
  "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t0.4c.mts",
  "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t0.8.mts",
  "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.1.mts", "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.5.mts",
  "scripts/qc-trips-t0.4.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.2.mts",
  "scripts/qc-trips-t1.6.mts", // รอบ 4 (รวมเลนกับ T1.6a1)
  "scripts/qc-trips-w1.4b.mts", // รอบ 6 (รวมเลนกับ W1.4b1 · ORACLE-EDIT ตัวอนุญาตของ T1.8)
];

/** งบของไฟล์ T1.8 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในรายการ ⇒ false */
export function t18BudgetOk(path: string, add: number, del: number): boolean {
  const row = T18_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

/** path เป็นไฟล์ของใบ T1.8 บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ T1.8 · git อ่านไม่ได้ ⇒ false (ปิดเมื่อพัง) */
export function fromT18Lane(root: string, path: string): boolean {
  if (T18_ORACLE.includes(path)) return true;
  if (!T18_FILES.some(([f]) => f === path)) return false;
  try {
    // งบนับเทียบ merge-base ของเลนกับ session/trips (ส่วนที่เลน T1.8 เพิ่มเอง) — session/trips เดินหน้า (เช่นรวม T1.6a1) ไม่ทำให้งบของ T1.8 เพี้ยน
    const mb = execFileSync("git", ["-C", root, "merge-base", "HEAD", "session/trips"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (!mb) return false;
    const ns = execFileSync("git", ["-C", root, "diff", "--numstat", mb, "--", path], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split(/\s+/);
    const untracked = execFileSync("git", ["-C", root, "ls-files", "--others", "--exclude-standard", "--", path], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (untracked) return false; // ไฟล์ของ T1.8 ต้อง commit แล้ว
    return t18BudgetOk(path, Number(ns[0] || 0), Number(ns[1] || 0));
  } catch {
    return false;
  }
}

/** ตัวควบคุมสำหรับข้อที่ใช้ตัวช่วยนี้: ไฟล์นอกรายการ ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true */
export function t18ControlOk(root: string): boolean {
  return !fromT18Lane(root, "src/lib/modules/trips/booking.ts") && !fromT18Lane(root, "src/lib/core/settings/registry.ts")
    && !t18BudgetOk("src/lib/modules/trips/notify.ts", 451, 0) && !t18BudgetOk("src/lib/core/settings/defs/trips.ts", 1, 5) && t18BudgetOk("src/lib/modules/trips/jobs.ts", 220, 2);
}
