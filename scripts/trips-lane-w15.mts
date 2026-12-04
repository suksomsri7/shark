// trips-lane-w15.mts — ผู้เขียนข้อสอบ W1.5a รอบ 0 (2 ธ.ค. 2569 · ก่อนผู้สร้าง): ไฟล์ของใบ W1.5a ที่อยู่บนเลน l2 (ยังไม่รวมเข้า session/trips)
//   ข้อขอบเขตของใบอื่นเทียบ BASE/session/trips ⇒ เห็นไฟล์ของ W1.5a เป็น "นอกขอบเขต" ทั้งที่ไม่ใช่งานของใบนั้น (แบบเดียวกับ trips-lane-w14b2.mts)
//   กติกา: path อยู่ในตาราง §2.1 ของใบ W1.5 (ledger/trips-briefs/W1.5.md) + งบ (ตรงกับ SCOPE ของ scripts/qc-trips-w1.5a.mts — ข้อ S-1 ของใบตรวจว่าเท่ากัน)
//          และความต่างเทียบ merge-base(HEAD, session/trips) อยู่ในงบ ⇒ ไม่นับเป็นของใบอื่น · เกินงบ/นอกตาราง/ยังไม่ commit ⇒ ยังนับ (ข้อของใบอื่นยังแดงตามเจตนาเดิม)
//   ไฟล์ข้อสอบ/ตัวช่วย/โพรบของผู้เขียนข้อสอบ W1.5 (W15_ORACLE) ไม่ใช่โค้ดของผู้สร้าง ⇒ ไม่นับ
//   ตัวควบคุม (positive control) ในตัว: ครั้งแรกที่เรียก ตรวจว่าตัวช่วยปฏิเสธไฟล์นอกตาราง/เกินงบ — ไม่ผ่าน ⇒ คืน false ทุกไฟล์ (ข้อขอบเขตของใบอื่นแดง ไม่เงียบ)
//   W1.5b (ผู้เขียนข้อสอบ W1.5b รอบ 0 · 3 ธ.ค. 2569): + W15B_FILES (ใบ §2.3 + หนี้ 3 ข้อของมติรอบ 7 — งบหนี้เป็นค่าชั่วคราวของผู้เขียนข้อสอบ รอผู้คุมยืนยัน · wo-notes trips-W1.5b)
//     ตัวตัดสินเลนรับไฟล์ของ a หรือ b · ไฟล์ที่อยู่ทั้งสองตาราง (BookProduct · BookSelect) งบ = a + b (a ยังไม่รวมเข้า session/trips ⇒ เทียบ merge-base ยังเห็นงานของ a ด้วย)
//     w15BudgetOk = งบของ a เท่านั้น (ความหมายเดิม · w1.3 L10-1 ใช้) · w15bBudgetOk = งบของ b · w15LaneBudgetOk = งบรวมที่ตัวตัดสินเลนใช้
//     ตัวควบคุมย้ายไปใช้ไฟล์นอกทั้งสองตาราง (trips-book.ts · BookReservation · globals.css · next.config · i18n) + เกินงบ a/b/รวม
//   W1.5b รอบ 2 (ผู้เขียนข้อสอบ · มติรอบ 10): งบ r3 — BookLive ≤ 170 · trips-public +90/−8 · page +20/−2 · visual +36/−0 (ไฟล์อื่นเท่าเดิม)
//   W1.5b รอบ 3 (ผู้เขียนข้อสอบ · มติรอบ 12/13): + BookLiveRefresh.tsx (ไฟล์ใหม่ ≤ 40 บรรทัด · ส่วนรีเฟรชที่โหลดเมื่อจำเป็น) · visual +40/−0
//   W1.5b รอบ 4 (ผู้เขียนข้อสอบ · มติรอบ 14): BookLive ≤ 200 · BookLiveRefresh ≤ 50 · trips-public +105/−8 · BookSelect +16/−8 (ปุ่มจอง R3)
//   หลังรวมเข้า session/trips ทุกไฟล์ตรง session/trips ⇒ ตัวช่วยนี้ไม่มีผล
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

const BK_T = "src/app/book/[shop]/t/[productSlug]/";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ W1.5 §2.3 (W1.5b) + หนี้มติรอบ 7 (ชั่วคราว · ★) — ต้องเท่ากับ SCOPE_B ของ scripts/qc-trips-w1.5b.mts (ข้อ PC-1 ตรวจ) */
export const W15B_FILES: readonly (readonly [string, number, number])[] = [
  ["src/lib/platform/trips-public-core.ts", 0, 45], ["src/lib/platform/trips-public.ts", 8, 105] /* มติรอบ 9: −8 · มติรอบ 10: +90 · มติรอบ 14: +15 (R1 ชั้นเซิร์ฟเวอร์ · productVM) */, [BK_T + "live/route.ts", 0, 45], [BK_T + "page.tsx", 2, 20] /* มติรอบ 10: +20/−2 */,
  [B + "BookProduct.tsx", 3, 9] /* ใบ −0/+6 + ★หนี้ 3 (ผังที่ 1440 ปิด JS) −3/+3 */, [B + "BookLive.tsx", 0, 200] /* มติรอบ 10: ≤ 170 · มติรอบ 14: +30 ⇒ ≤ 200 */,
  ["src/messages/th/book.json", 2, 13] /* ใบ +9 + ★หนี้ 2 (ข้อความเตือน) +1 + ★หนี้ 1 เผื่อ 2 · มติรอบ 9: +13 */, ["src/messages/en/book.json", 10, 22] /* ใบ +9 + ★หนี้ 1 (พหูพจน์ ICU ≤ 10 ข้อความ −10/+10) + ★หนี้ 2 +1 + เผื่อ 2 */,
  ["scripts/visual-trips.mts", 0, 40] /* มติรอบ 10: +36 · มติรอบ 12: +40 */, ["scripts/probe-trips-book.mts", 0, 80],
  [B + "book-i18n.ts", 3, 25] /* ★หนี้ 1: ตัวจัดรูปพหูพจน์ ICU ใน bookT */, [B + "BookSelect.tsx", 8, 16] /* ★หนี้ 2: เตือนจำนวนคนเกินที่ว่าง · มติรอบ 14: ปุ่มจอง +6 (R3) */,
  [B + "BookLiveRefresh.tsx", 0, 50] /* มติรอบ 12 O1: ส่วนรีเฟรชของตัวเกาะ (ไฟล์ใหม่ ≤ 40) · มติรอบ 14: +10 */,
];
/** งบรวมที่ตัวตัดสินเลนใช้ (a ยังไม่รวม ⇒ ไฟล์ที่อยู่ทั้งสองตารางเห็นงานของ a + b) */
const laneRows = (): (readonly [string, number, number])[] => {
  const m = new Map<string, [number, number]>();
  for (const [f, d, a] of [...W15A_FILES, ...W15B_FILES]) { const c = m.get(f) ?? [0, 0]; m.set(f, [c[0] + d, c[1] + a]); }
  return [...m.entries()].map(([f, [d, a]]) => [f, d, a] as const);
};

/** ไฟล์ของผู้เขียนข้อสอบ W1.5 (โพรบ · ข้อสอบ · ตัวช่วยนี้) + ข้อสอบใบอื่นที่ต่อตัวช่วยนี้เข้าข้อขอบเขต (ORACLE-EDIT W1.5a รอบ 0) */
export const W15_ORACLE: readonly string[] = [
  "scripts/probe-trips-book.mts", "scripts/probe-trips-book-a11y.mts", "scripts/qc-trips-w1.5a.mts", "scripts/trips-lane-w15.mts",
  "scripts/qc-trips-w1.5b.mts", "scripts/trips-w15-v8.mts", // W1.5b รอบ 0
  "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.2.mts", "scripts/qc-trips-a1.3.mts", "scripts/qc-trips-t0.2.mts", "scripts/qc-trips-t0.3.mts", "scripts/qc-trips-t0.4.mts",
  "scripts/qc-trips-t0.4c.mts", "scripts/qc-trips-t0.4d.mts", "scripts/qc-trips-t0.6.mts", "scripts/qc-trips-t0.7.mts", "scripts/qc-trips-t0.8.mts", "scripts/qc-trips-t1.1.mts",
  "scripts/qc-trips-t1.2.mts", "scripts/qc-trips-t1.3.mts", "scripts/qc-trips-t1.4.mts", "scripts/qc-trips-t1.6.mts", "scripts/qc-trips-t1.7.mts", "scripts/qc-trips-t1.7a2.mts",
  "scripts/qc-trips-t1.8.mts", "scripts/qc-trips-w1.1.mts", "scripts/qc-trips-w1.2.mts", "scripts/qc-trips-w1.2b.mts", "scripts/qc-trips-w1.3.mts", "scripts/qc-trips-w1.4.mts",
  "scripts/qc-trips-w1.4b.mts", "scripts/qc-trips-w1.4b2.mts",
  "scripts/qc-trips-t1.9.mts", // W1.5b รอบ 1: ORACLE-EDIT t1.9 S-1 (มติรอบ 6)
  "scripts/qc-trips-a1.4a1.mts", // W1.5b รอบ 1 (ถดถอยเลน): ORACLE-EDIT a1.4a1 S-1/S-3 (fromW15Lane ในตัวกรองขอบเขต)
];

const okIn = (rows: readonly (readonly [string, number, number])[], path: string, add: number, del: number): boolean => {
  const row = rows.find(([f]) => f === path);
  return !!row && Number.isFinite(add) && Number.isFinite(del) && add <= row[2] && del <= row[1];
};
/** งบของไฟล์ W1.5a (บริสุทธิ์ · ใช้เป็นตัวควบคุมได้) — ไม่อยู่ในตาราง ⇒ false */
export function w15BudgetOk(path: string, add: number, del: number): boolean {
  return okIn(W15A_FILES, path, add, del);
}
/** งบของไฟล์ W1.5b (บริสุทธิ์) — ไม่อยู่ในตาราง b ⇒ false */
export function w15bBudgetOk(path: string, add: number, del: number): boolean {
  return okIn(W15B_FILES, path, add, del);
}
/** งบรวม a + b ที่ตัวตัดสินเลนใช้ (บริสุทธิ์) */
export function w15LaneBudgetOk(path: string, add: number, del: number): boolean {
  return okIn(laneRows(), path, add, del);
}

const git = (root: string, args: string[]): string => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

function rawLane(root: string, path: string): boolean {
  if (W15_ORACLE.includes(path)) return true;
  if (!laneRows().some(([f]) => f === path)) return false;
  try {
    const mb = git(root, ["merge-base", "HEAD", "session/trips"]).trim();
    if (!mb) return false;
    if (git(root, ["ls-files", "--others", "--exclude-standard", "--", `:(literal)${path}`]).trim()) return false; // ต้อง commit แล้ว
    if (git(root, ["diff", "--name-only", "HEAD", "--", `:(literal)${path}`]).trim()) return false; // ยังแก้ค้างไม่ commit ⇒ นับ
    const ns = git(root, ["diff", "--numstat", mb, "HEAD", "--", `:(literal)${path}`]).trim().split(/\s+/);
    return w15LaneBudgetOk(path, Number(ns[0] || 0), Number(ns[1] || 0));
  } catch {
    return false;
  }
}

/** ตัวควบคุม: ไฟล์นอกตาราง a และ b (บริการจอง · คอมโพเนนต์ที่ห้ามแตะ · globals · next.config · i18n · actions) ⇒ false · เกินงบ a/b/รวม ⇒ false · ในงบ ⇒ true
 *  (W1.5b รอบ 0: trips-public.ts / BookLive.tsx เป็นไฟล์ของ b แล้ว ⇒ ย้ายตัวควบคุมไปไฟล์ที่ห้ามแตะของ §2.5) */
export function w15ControlOk(root: string): boolean {
  return !rawLane(root, "src/lib/platform/trips-book.ts") && !rawLane(root, B + "BookReservation.tsx") && !rawLane(root, B + "BookPrices.tsx") && !rawLane(root, "src/app/globals.css")
    && !rawLane(root, "next.config.ts") && !rawLane(root, "src/i18n/request.ts") && !rawLane(root, "src/app/book/[shop]/actions.ts") && !rawLane(root, BK_T + "live/loading.tsx")
    && !w15BudgetOk("src/proxy.ts", 23, 0) && !w15BudgetOk(B + "BookSelect.tsx", 10, 3) && !w15BudgetOk(B + "BookSelect.tsx", 9, 4) && !w15BudgetOk(B + "BookProduct.tsx", 12, 9) && w15BudgetOk(B + "BookSelect.tsx", 9, 3) && w15BudgetOk("src/proxy.ts", 22, 3) && !w15BudgetOk("src/i18n/request.ts", 0, 0)
    && !w15BudgetOk("src/lib/platform/trips-public.ts", 1, 0) && w15bBudgetOk("src/lib/platform/trips-public.ts", 80, 3) && !w15bBudgetOk("src/lib/platform/trips-public.ts", 106, 0) && !w15bBudgetOk(B + "BookLive.tsx", 201, 0) && !w15bBudgetOk(BK_T + "live/route.ts", 46, 0)
    && !w15bBudgetOk("src/proxy.ts", 1, 0)
    // มติรอบ 9 (ผู้เขียนข้อสอบ W1.5b รอบ 1): งบใหม่ผ่านพอดี · เกินหนึ่งบรรทัดแดง
    && w15bBudgetOk("src/messages/th/book.json", 13, 2) && !w15bBudgetOk("src/messages/th/book.json", 14, 2) && !w15bBudgetOk("src/messages/th/book.json", 13, 3)
    && w15bBudgetOk("src/lib/platform/trips-public.ts", 80, 8) && !w15bBudgetOk("src/lib/platform/trips-public.ts", 80, 9)
    // มติรอบ 12 (ผู้เขียนข้อสอบ W1.5b รอบ 3): visual +40/−0 · BookLiveRefresh.tsx ≤ 40 — พอดีผ่าน · เกินหนึ่งบรรทัดแดง · ไฟล์อื่นใต้ book ที่ไม่อยู่ในตารางยังแดง
    && w15bBudgetOk("scripts/visual-trips.mts", 40, 0) && !w15bBudgetOk("scripts/visual-trips.mts", 41, 0) && !w15bBudgetOk("scripts/visual-trips.mts", 40, 1)
    // มติรอบ 14 (ผู้เขียนข้อสอบ W1.5b รอบ 4): BookSelect +16/−8 (ปุ่มจอง R3 +6) — พอดีผ่าน · เกินหนึ่งบรรทัดแดง · งบรวมเลน a+b = +25/−11
    && w15bBudgetOk(B + "BookSelect.tsx", 16, 8) && !w15bBudgetOk(B + "BookSelect.tsx", 17, 8) && !w15bBudgetOk(B + "BookSelect.tsx", 16, 9) && w15LaneBudgetOk(B + "BookSelect.tsx", 25, 11) && !w15LaneBudgetOk(B + "BookSelect.tsx", 26, 11)
    && w15bBudgetOk(B + "BookLiveRefresh.tsx", 50, 0) && !w15bBudgetOk(B + "BookLiveRefresh.tsx", 51, 0) && !w15bBudgetOk(B + "BookLiveRefresh.tsx", 50, 1) && !w15bBudgetOk(B + "BookLiveRefresh2.tsx", 1, 0) && !w15bBudgetOk(B + "BookLiveRouter.tsx", 1, 0)
    // มติรอบ 10 (ผู้เขียนข้อสอบ W1.5b รอบ 2): BookLive ≤ 170 · trips-public +90/−8 · page +20/−2 · visual +36/−0 — พอดีผ่าน · เกินหนึ่งบรรทัดแดง
    && w15bBudgetOk(B + "BookLive.tsx", 200, 0) && w15bBudgetOk("src/lib/platform/trips-public.ts", 105, 8) && !w15bBudgetOk("src/lib/platform/trips-public.ts", 105, 9)
    && w15bBudgetOk(BK_T + "page.tsx", 20, 2) && !w15bBudgetOk(BK_T + "page.tsx", 21, 2) && !w15bBudgetOk(BK_T + "page.tsx", 20, 3) && w15LaneBudgetOk(B + "BookProduct.tsx", 20, 12) && !w15LaneBudgetOk(B + "BookProduct.tsx", 21, 12) && !w15LaneBudgetOk(B + "BookProduct.tsx", 20, 13) && w15LaneBudgetOk("src/proxy.ts", 22, 3) && !w15LaneBudgetOk("src/proxy.ts", 23, 3);
}

let ctl: boolean | null = null;
/** path เป็นไฟล์ของใบ W1.5a/W1.5b บนเลนและอยู่ในงบรวม (เทียบ merge-base กับ session/trips) หรือเป็นไฟล์ของผู้เขียนข้อสอบ W1.5 · ตัวควบคุมไม่ผ่าน/git อ่านไม่ได้ ⇒ false */
export function fromW15Lane(root: string, path: string): boolean {
  if (ctl === null) ctl = w15ControlOk(root);
  return ctl && rawLane(root, path);
}
