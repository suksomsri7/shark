// trips-lane-w14b2.mts — ORACLE-EDIT (ผู้เขียนข้อสอบ W1.4b2 รอบ 6 · 2 ธ.ค. 2569 · คำสั่งผู้คุม ข้อ 2): ไฟล์ของใบ W1.4b2 ที่อยู่บนเลน l2 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ W1.4b2 เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-t18.mts ของ T1.8)
//   กติกา: path อยู่ในตาราง §2 ของใบ W1.4b2 (ledger/trips-briefs/W1.4b2.md) + งบตามมติผู้คุม รอบ 1–6 (ตรงกับ NEW_FILES/LIMITED ของ scripts/qc-trips-w1.4b2.mts — S-1 ของใบตรวจว่าเท่ากัน)
//          และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   ไฟล์ข้อสอบ/ตัวช่วยที่แก้ด้วย ORACLE-EDIT ในใบ W1.4b2 (W14B2_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ตัวควบคุมไม่ผ่าน ⇒ คืน false ทุกไฟล์ (ข้อขอบเขตของใบอื่นแดง ไม่เงียบ)
//   หลังรวม W1.4b2 เข้า session/trips ทุกไฟล์ตรงกับ session/trips ⇒ ตัวช่วยนี้ไม่มีผล (ข้อเดิมตัดด้วย sameAsSession ของตัวเอง)
// 🔴 ไม่ import อะไรนอก node: (ใช้ได้จากทุกข้อสอบ)
import { execFileSync } from "node:child_process";

const M = "src/lib/modules/trips/", C = "src/components/trips/";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ไฟล์ใหม่ = [ไฟล์, 0, จำนวนบรรทัดสูงสุด] · ใบ W1.4b2 §2 + มติผู้คุม รอบ 1–6 */
export const W14B2_FILES: readonly (readonly [string, number, number])[] = [
  [C + "LatePaymentDialog.tsx", 0, 235], [C + "LateMoneyBox.tsx", 0, 95],
  [M + "booking-screens.ts", 19, 110], [M + "booking-view-core.ts", 0, 52], [C + "BookingDrawer.tsx", 4, 24], [C + "BookingsScreen.tsx", 0, 14], [C + "BookingParts.tsx", 4, 27],
  [C + "BookingDialogs.tsx", 0, 38], [C + "DepartureCancel.tsx", 2, 11], ["src/lib/platform/trips-book-core.ts", 0, 20], ["src/lib/platform/trips-book.ts", 2, 16], ["src/components/book/BookReservation.tsx", 6, 42],
  ["src/messages/th/trips.json", 6, 114], ["src/messages/en/trips.json", 6, 114], ["src/messages/th/book.json", 2, 10], ["src/messages/en/book.json", 2, 10], ["scripts/visual-trips.mts", 2, 90],
  ["src/app/book/[shop]/my/[token]/page.tsx", 2, 8], [M + "refund.ts", 6, 54],
];

/** ไฟล์ข้อสอบ/ตัวช่วยข้อสอบที่แก้ด้วย ORACLE-EDIT ระหว่างใบ W1.4b2 (ไม่ใช่โค้ดของผู้สร้าง) */
export const W14B2_ORACLE: readonly string[] = [
  "scripts/qc-trips-w1.4b2.mts", "scripts/trips-lane-w14b2.mts",
  "scripts/qc-trips-t1.8.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.6.mts", "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4.mts",
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.4.mts",
  "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t0.8.mts", "scripts/qc-trips-t1.1.mts",
  "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts", "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2.mts",
  "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.3.mts",
];

/** งบของไฟล์ W1.4b2 (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function w14b2BudgetOk(path: string, add: number, del: number): boolean {
  const row = W14B2_FILES.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

function rawLane(root: string, path: string): boolean {
  if (W14B2_ORACLE.includes(path)) return true;
  if (!W14B2_FILES.some(([f]) => f === path)) return false;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return false;
    if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return false; // ต้อง commit แล้ว
    const ns = git(root, ["diff", "--numstat", mb, "--", `:(literal)${path}`]).trim().split(/\s+/);
    return w14b2BudgetOk(path, Number(ns[0] || 0), Number(ns[1] || 0));
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง (booking.ts · late-payment.ts ของ b1 · rbac) ⇒ false · เกินงบ ⇒ false · ในงบ ⇒ true */
export function w14b2ControlOk(root: string): boolean {
  return !rawLane(root, M + "booking.ts") && !rawLane(root, M + "late-payment.ts") && !rawLane(root, "src/lib/core/rbac.ts") && !rawLane(root, "scripts/trips-fixture.mts")
    && !w14b2BudgetOk(M + "refund.ts", 55, 0) && !w14b2BudgetOk(C + "BookingParts.tsx", 0, 5) && w14b2BudgetOk(M + "refund.ts", 54, 6) && !w14b2BudgetOk(M + "money.ts", 0, 0);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ W1.4b2 บนเลนและอยู่ในงบ (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ข้อสอบ ORACLE-EDIT ของใบ W1.4b2 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromW14b2Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = w14b2ControlOk(root);
  return ctl && rawLane(root, path);
}
