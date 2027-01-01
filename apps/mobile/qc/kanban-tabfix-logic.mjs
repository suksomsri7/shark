// ข้อสอบตรรกะล้วนของแผงการ์ดเลื่อนข้าง + ปุ่ม + (panel.ts) — เจ้าของลองบนแท็บเล็ตจริง 24 ธ.ค.
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-tabfix-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = process.env.TABFIX_SRC ?? join(dirname(fileURLToPath(import.meta.url)), "../src/features/kanban");
const M = await import(pathToFileURL(join(SRC, "panel.ts")).href);
const results = [];
const test = (name, fn) => {
  try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false }); console.log(`✗ ${name} — ${e.message}`); }
};
const eq = (a, b, what = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`); };
const yes = (v, what) => { if (!v) throw new Error(what); };
const fab = (o) => M.fabShown({ canAdd: true, panelOpen: false, wide: true, sheetOpen: false, ...o });

test("ปุ่ม + : แผงการ์ดเปิด = ซ่อน", () => eq(fab({ panelOpen: true }), false));
test("ปุ่ม + : แผงปิด/กำลังเลื่อนออก = แสดง ทั้งโทรศัพท์และแท็บเล็ต", () => eq([fab({}), fab({ wide: false })], [true, true]));
test("ปุ่ม + : ผู้ดูอย่างเดียวไม่เห็น", () => eq([fab({ canAdd: false }), fab({ canAdd: false, wide: false })], [false, false]));
test("ปุ่ม + : ระหว่างลาก และแผ่นล่างบนแท็บเล็ต = ซ่อน · แผ่นบนโทรศัพท์ม่านคลุมอยู่แล้ว", () => eq([fab({ dragging: true }), fab({ sheetOpen: true }), fab({ sheetOpen: true, wide: false })], [false, false, true]));
test("แผง: ซ้ายเหลือให้เห็นคอลัมน์เต็มหนึ่งคอลัมน์เสมอ (ทุกความกว้างแท็บเล็ต 700–1348)", () => {
  for (let win = 700; win <= 1348; win++) {
    const area = win - 68, w = M.panelWidth(area);
    yes(area - w >= M.LIST_MIN, `จอ ${win}: เหลือ ${area - w}`);
    yes(w >= 338 && w <= M.PANEL_MAX, `จอ ${win}: แผง ${w}`);
  }
});
test("แผง: 1180 = ครึ่งจอ · 800 = 400", () => eq([M.panelWidth(1112), M.panelWidth(732)], [556, 400]));
// มติเจ้าของ 2 ม.ค. 2570 (K7j): รายการไม่ขยับเมื่อแผงเปิด (เดิม = ชิดซ้าย กว้างเท่าส่วนที่เหลือ) · ตัวคิดรับความกว้างพื้นที่อย่างเดียว ไม่รู้จักแผง
test("รายการ: กลางพื้นที่ ไม่เกิน 720 · แผงไม่เกี่ยว (รับค่าเดียว)", () => eq([M.listBox.length, M.listBox(1112), M.listBox(732), M.listBox(556), M.listBox(332)], [1, { left: 196, width: 720 }, { left: 6, width: 720 }, { left: 0, width: 556 }, { left: 0, width: 332 }]));
const col = (i) => 20 + i * 274;
const rv = (x, i, view = 556) => M.revealX(x, col(i), 262, 20, view);
test("บอร์ด: คอลัมน์ที่เห็นครบอยู่แล้วไม่ขยับ", () => eq([rv(0, 0), rv(0, 1), rv(274, 1)], [0, 20, 274]));
test("บอร์ด: การ์ดใต้แผงเลื่อนออกมาเห็นครบทั้งคอลัมน์ ทุกตำแหน่ง ทุกความกว้าง", () => {
  for (const view of [294, 332, 556, 640]) for (let i = 0; i < 8; i++) for (let x = 0; x < 2000; x += 37) {
    const to = rv(x, i, view);
    yes(to >= 0 && col(i) - to >= 0 && col(i) + 262 - to <= view, `view ${view} คอลัมน์ ${i} จาก ${x} → ${to}`);
    eq(rv(to, i, view), to, "เลื่อนซ้ำต้องนิ่ง");
  }
});
test("เปิด-ปิด: ปิด = เนื้อหาอยู่จนเลื่อนออกจบ", () => {
  let s = M.slideOpen("a");
  s = M.slideClose(s, true);
  eq(s, { item: "a", closing: true });
  eq(M.slideDone(s), { item: null, closing: false });
});
test("เปิดใบใหม่ระหว่างเลื่อนออก: คำว่า 'จบแล้ว' ของรอบก่อนต้องไม่ปิดใบใหม่", () => eq(M.slideDone(M.slideOpen("b")), { item: "b", closing: false }));
test("จอแคบ: ปิดทันที · ไม่มีการ์ด: ไม่ค้างสถานะกำลังปิด", () => eq([M.slideClose(M.slideOpen("a"), false), M.slideClose({ item: null, closing: false }, true)], [{ item: null, closing: false }, { item: null, closing: false }]));

const bad = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "kanban-tabfix-logic", total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((x) => x.name) })}`);
process.exit(bad.length ? 1 : 0);
