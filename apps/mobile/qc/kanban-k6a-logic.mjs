// ข้อสอบตรรกะล้วนของใบ K6a: รายการของบอร์ด + ทำหลายใบพร้อมย้อน · สรุปของบอร์ด · ภาพรวมทุกบอร์ด + มุมมองที่บันทึก · เทียบทะเบียน op ตัวจริง
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k6a-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   🔴 iso.sh ไม่ส่งต่อตัวแปร env — ใส่หลัง iso.sh: bash scripts/iso.sh env SERVER_ROOT=… K5_SRC=… pnpm exec tsx …
//   SERVER_ROOT = รากโค้ดเซิร์ฟเวอร์ (อ่านทะเบียน/schema/ตารางประตูแอปอย่างเดียว ไม่แตะฐานข้อมูล) · K5_SRC = โฟลเดอร์โค้ดที่ใส่บั๊กจงใจ
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const dir = mkdtempSync(join(tmpdir(), "k6a-"));
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["lookup", "search", "archiveStore", "boardStore", "cardStore", "wire", "net", "model", "menus", "bus", "strings", "movedText", "homeStore", "home", "api", "listView", "summary", "overview"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const M = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { losesDone, waitMs, sendKeyed, openCards, ownersOf, assignees, KanbanApiError, MAX_MANY, emitLate, onLate, BoardStore, MANY, EXACT, linesOf, LIST_START, listSections, pickActions, sameColumn, stillShown, summarize, weekLabel, OV_ALL, ovBlank, overviewQuery, filtersOf, runOverview, overviewSections, overviewOf, viewsOf, viewConfig, SavedViews, manyApi, readOverview, viewsApi, boardRows, boardCanOf, onChanged, emitChanged, kbTranslate, rowChip } = M;
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
const has = (id) => KANBAN_OPS.some((o) => o.id === id);
const gen = has("cards.moveToBoard") ? "k3d" : has("cards.reopen") ? "k3c" : "main";
const D = gen === "k3d";
const t = (k, v) => kbTranslate("th", k, v);

const err = (status, code = "x") => Object.assign(new Error(code), { status, code });
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const results = [];
const eq = (got, want, what) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
async function test(name, fn) {
  let t;
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), 8000); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false, why: e.message }); console.log(`FAIL  ${name} — ${e.message}`); } finally { clearTimeout(t); }
}
/** คำขอค้างจนข้อสอบสั่งตอบ */
function wires(kinds) {
  const calls = [];
  const ask = (kind) => (...args) => new Promise((ok, no) => calls.push({ kind, args, ok, no, open: true }));
  const take = (kind) => { const c = calls.find((x) => x.kind === kind && x.open); if (!c) throw new Error(`ไม่มีคำขอ ${kind} ค้างอยู่`); c.open = false; return c; };
  return {
    api: Object.fromEntries(kinds.map((x) => [x, ask(x)])),
    sent: (kind) => calls.filter((x) => x.kind === kind),
    waiting: () => calls.filter((x) => x.open).map((x) => x.kind).join(","),
    ok: async (kind, v = {}) => { const c = take(kind); c.ok(v); await flush(); return c; },
    no: async (kind, e) => { const c = take(kind); c.no(e); await flush(); return c; },
  };
}


const NOW = Date.parse("2024-12-24T09:00:00+07:00"); // อังคาร
const D1 = (s) => new Date(`${s}+07:00`).toISOString();
const kcard = (id, o = {}) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null, ...o });
const DONE = ["done", "done2"];
const cols = (o) => Object.entries(o).map(([id, ks]) => ({ id, name: `น.${id}`, isDoneColumn: DONE.includes(id), cards: ks.map((k) => (typeof k === "string" ? kcard(k, DONE.includes(id) ? { completedAt: D1("2024-12-20T10:00:00") } : {}) : k)) }));
const board = (o, extra = {}) => ({ name: "บอร์ด", role: "EDITOR", columns: cols(o), ...extra });
const many = (n, p = "c") => Array.from({ length: n }, (_, i) => `${p}${String(i).padStart(3, "0")}`);
const OK = { skipped: [] };
async function rig(b = board({ a: ["1", "2", "3"], b: ["4"], done: [] })) {
  const w = wires(["board", "move", "create"]), m = wires(["change", "archive", "restore"]);
  const notices = [], errors = []; let k = 0, written = 0;
  const s = new BoardStore({ api: { ...w.api, many: { ...m.api, change: (i, p, key) => m.api.change(i, p, key), archive: (i, key) => m.api.archive(i, key) } }, newKey: () => `key${++k}`, nowMs: () => NOW, sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: (e) => e && errors.push(e), onWritten: () => written++ });
  void s.load(); await flush(); await w.ok("board", b);
  return { s, w, m, notices, written: () => written, kinds: () => notices.map((n) => n.kind).join(","), view: () => Object.fromEntries(s.data.columns.map((c) => [c.id, c.cards.map((x) => x.id).join("")])), calls: (x) => m.sent(x).map((c) => c.args.slice(0, -1)) };
}

// ───────── จัดกลุ่ม/เรียง ─────────
const LIST = [
  { id: "todo", name: "รอทำ", isDoneColumn: false, cards: [kcard("none", { labels: ["ด่วน", "เอกสาร"] }), kcard("week", { dueAt: D1("2024-12-28T12:00:00"), assigneeUserId: "u1" }), kcard("late", { dueAt: D1("2024-12-22T08:00:00"), assigneeUserId: "u2", labels: ["ขาย"] }), kcard("today", { dueAt: D1("2024-12-24T18:00:00"), assigneeUserId: "u1" })] },
  { id: "empty", name: "ว่าง", isDoneColumn: false, cards: [] },
  { id: "end", name: "เสร็จ", isDoneColumn: true, cards: [kcard("fin", { dueAt: D1("2024-12-01T08:00:00"), completedAt: D1("2024-12-23T10:00:00"), assigneeUserId: "u2" })] },
];
const PEOPLE = { u1: "ธนา", u2: "สมชาย" };
const sec = (o, people = PEOPLE) => listSections(LIST, { ...LIST_START, ...o }, people, NOW, "th").filter((s) => s.rows.length).map((s) => [s.title, s.rows.map((r) => r.id).join(",")]);
await test("รายการ: ค่าเริ่ม = จัดตามคอลัมน์ เรียงตามกำหนด (ไม่กำหนดท้าย) ไม่มีงานเสร็จ · คอลัมน์ว่างไม่มีหัว · เรียงตามบอร์ดได้", () => {
  eq(sec({}), [["รอทำ", "late,today,week,none"]], "เริ่ม"); eq(sec({ sort: "board" }), [["รอทำ", "none,week,late,today"]], "ลำดับบอร์ด"); eq(sec({ done: true }), [["รอทำ", "late,today,week,none"], ["เสร็จ", "fin"]], "รวมเสร็จ");
});
await test("รายการ: จัดตามกำหนด = เลยกำหนด/วันนี้/สัปดาห์นี้/ไม่กำหนด/เสร็จแล้วแยกท้าย · ตามคน = เรียงชื่อ ไม่มีคนรับท้ายสุด · ยังไม่รู้ชื่อไม่แสดงรหัสคน", () => {
  eq(sec({ group: "due", done: true }), [["เลยกำหนด", "late"], ["วันนี้", "today"], ["สัปดาห์นี้", "week"], ["ไม่กำหนดวัน", "none"], ["เสร็จแล้ว", "fin"]], "กำหนด"); eq(listSections(LIST, { ...LIST_START, group: "due" }, PEOPLE, NOW, "th").filter((s) => s.late).map((s) => s.key), ["overdue"], "แดงกลุ่มเดียว");
  eq(sec({ group: "person" }), [["ธนา", "today,week"], ["สมชาย", "late"], ["ยังไม่มีคนรับ", "none"]], "คน"); eq(sec({ group: "person" }, {}).map((x) => x[0]), [t("someone"), t("someone"), "ยังไม่มีคนรับ"], "ไม่รู้ชื่อ"); eq(sec({ group: "person", done: true })[1], ["สมชาย", "late,fin"], "งานเสร็จอยู่ท้ายแม้กำหนดเก่ากว่า");
});
await test("รายการ: บรรทัดรองไม่ซ้ำกับหัวกลุ่ม · ชิปวันนี้บอกวันด้วย · หัว/แถวแรก/แถวท้ายถูก · จำนวนบนหัว = จำนวนแถว", () => {
  const row = (o, id) => listSections(LIST, { ...LIST_START, ...o }, PEOPLE, NOW, "th").flatMap((s) => s.rows).find((r) => r.id === id);
  eq([row({}, "late").sub, row({ group: "due" }, "late").sub, row({ group: "person" }, "late").sub, row({}, "none").sub], ["สมชาย · ขาย", "รอทำ · สมชาย · ขาย", "รอทำ · ขาย", "ด่วน · เอกสาร"], "บรรทัดรอง"); eq([row({}, "today").chip.text, row({}, "late").chip.text, row({}, "none").chip], ["วันนี้ 18:00", "เลย 2 วัน", null], "ชิป"); eq(row({ done: true }, "fin").chip, { text: "เสร็จ 23 ธ.ค.", tone: "done" }, "เสร็จ");
  const lines = linesOf(listSections(LIST, { ...LIST_START, done: true }, PEOPLE, NOW, "th")); eq(lines.map((l) => (l.kind === "head" ? `#${l.title}${l.n}` : `${l.first ? "[" : ""}${l.id}${l.last ? "]" : ""}`)), ["#รอทำ4", "[late", "today", "week", "none]", "#เสร็จ1", "[fin]"], "แบน"); eq(new Set(lines.map((l) => l.key)).size, lines.length, "คีย์ไม่ซ้ำ");
  eq([stillShown(new Set(["late", "fin", "gone"]), linesOf(listSections(LIST, LIST_START, PEOPLE, NOW, "th")))], [["late"]], "ใบที่ไม่แสดงแล้วไม่นับว่าเลือก");
});
await test("รายการ 400 ใบ: ทุกแบบจัดกลุ่มครบทุกใบ", () => {
  const big = [{ id: "x", name: "x", isDoneColumn: false, cards: many(400).map((id, i) => kcard(id, { assigneeUserId: `u${i % 7}`, dueAt: i % 3 ? new Date(NOW + (i - 200) * 3_600_000).toISOString() : null })) }]; for (const group of ["column", "due", "person"]) eq(linesOf(listSections(big, { ...LIST_START, group }, {}, NOW, "th")).filter((l) => l.kind === "row").length, 400, group);
});

// ───────── เลือกหลายใบ ─────────
const T = { many: true, drop: true };
await test("แถวของแผ่นเลือก: ครบตามแบบ ย้าย/มอบหมาย/ป้าย/กำหนดส่ง/ทำเสร็จ/เก็บ · ไม่มีรายชื่อคน (เซิร์ฟเวอร์รุ่นก่อน) = ไม่มีมอบหมาย · ไม่มีคอลัมน์งานเสร็จ/เสร็จหมดแล้ว = ไม่มีทำเสร็จ · คอลัมน์เดียว = ไม่มีย้าย", () => {
  const c = cols({ a: ["1"], b: ["2"], done: ["9"] }); eq(pickActions(c, ["1", "2"], T, true), ["move", "assign", "label", "due", "done", "drop"], "ครบ"); eq(pickActions(c, ["9"], T, false), ["move", "label", "due", "drop"], "เสร็จแล้ว รุ่นก่อน"); eq(pickActions(cols({ a: ["1"] }), ["1"], T, false), ["label", "due", "drop"], "คอลัมน์เดียว"); eq([pickActions(c, [], T, true), pickActions(c, ["1"], { many: false, drop: true }, true), pickActions(c, ["1"], { many: true, drop: false }, false)], [[], ["drop"], ["move", "label", "due", "done"]], "สิทธิ์");
  eq([sameColumn(c, ["1"]), sameColumn(c, ["1", "2"]), losesDone(c, ["1", "9"], "a"), losesDone(c, ["1", "9"], "done"), losesDone(cols({ a: [], done: ["9"], done2: [] }), ["9"], "done2")], ["a", null, 1, 0, 0], "คอลัมน์ร่วม/วันเสร็จหาย"); eq(losesDone([{ id: "a", name: "a", isDoneColumn: false, cards: [kcard("7", { completedAt: "x" })] }], ["7"], "a"), 0, "อยู่ปลายทางแล้ว ไม่ย้าย ไม่ถาม");
});
await test("ย้ายหลายใบ: ขึ้นจอทันที คำสั่งเดียว เรียงตามบอร์ดไม่ใช่ตามที่แตะ · ใบที่อยู่ปลายทางแล้วไม่ส่ง · แตะซ้ำไม่ส่งอีก · แถบค้างจนรู้ผล", async () => {
  const r = await rig(); eq(r.s.moveMany(["4", "3", "1"], "b"), 2, "จำนวน"); eq(r.view(), { a: "2", b: "413", done: "" }, "ทันที"); r.s.moveMany(["4", "3", "1"], "b"); await flush(); eq(r.calls("change"), [[["1", "3"], { toColumnId: "b" }]], "คำสั่ง"); await r.m.ok("change", OK);
  eq([r.view(), r.notices.map((n) => [n.kind, n.what, n.n, n.col, n.hold, n.stuck]), r.notices[0].undo === r.notices[1].undo, r.written(), r.w.waiting()], [{ a: "2", b: "413", done: "" }, [["many", "moved", 2, "น.b", true, 0], ["many", "moved", 2, "น.b", false, 0]], true, 1, ""], "จบ");
});
await test("ย้อนการย้าย (ชุดเล็ก): ทุกใบกลับที่เดิมลำดับเดิม ส่งทีละใบอ้างเพื่อนบ้าน · กดย้อนซ้ำไม่ส่งสองครั้ง · บอกความคืบหน้าแล้วจบครั้งเดียว", async () => {
  const r = await rig(board({ a: ["1", "2", "3", "5"], b: ["4"], done: [] })); r.s.moveMany(["1", "2", "5"], "b"); await flush(); await r.m.ok("change", OK); const u = r.notices[0].undo; r.s.undo(u); r.s.undo(u); eq(r.view(), { a: "1235", b: "4", done: "" }, "กลับทันที"); await flush();
  for (let i = 0; i < 3; i++) await r.w.ok("move", { placedAt: "between" }); eq([r.w.sent("move").map((c) => c.args.slice(0, 3)), r.notices.slice(2).map((n) => [n.kind, n.n, n.total]), r.notices.at(-1), r.view().a], [[["1", "a", { beforeCardId: "3" }], ["2", "a", { beforeCardId: "3" }], ["5", "a", { afterCardId: "3" }]], [["working", 0, 3], ["working", 1, 3], ["working", 2, 3], ["manyBack", undefined, undefined]], { kind: "manyBack", end: false, gone: false }, "1235"], "คำสั่ง");
});
await test("ทำเสร็จหลายใบ: ไปคอลัมน์งานเสร็จคอลัมน์แรก ได้เวลาเสร็จ · ใบที่เสร็จแล้วไม่ส่ง · ย้อน = ไม่เสร็จอีกครั้ง · ไม่มีคอลัมน์งานเสร็จ = ไม่ทำอะไร", async () => {
  const r = await rig(board({ a: ["1", "2"], done: ["9"], done2: ["8"] })); eq(r.s.finishMany(["1", "2", "9", "8"]), 2, "จำนวน"); await flush(); await r.m.ok("change", OK); eq([r.calls("change"), r.notices[0].what, r.s.data.columns[1].cards.map((k) => !!k.completedAt)], [[[["1", "2"], { toColumnId: "done" }]], "done", [true, true, true]], "ผล"); r.s.undo(r.notices[0].undo); eq(r.s.data.columns[0].cards.map((k) => [k.id, k.completedAt]), [["1", null], ["2", null]], "ย้อน");
  const n = await rig(board({ a: ["1"], b: [] })); eq([n.s.finishMany(["1"]), n.notices.length], [0, 0], "ไม่มีคอลัมน์");
});
await test("ค2 ย้ายงานที่เสร็จแล้วออก: บอกจำนวนที่ย้อนไม่ได้ การย้อนแตะเฉพาะใบที่วันเสร็จไม่หาย · ย้ายระหว่างคอลัมน์งานเสร็จ = วันเดิมอยู่ ย้อนได้ครบ · ทุกใบเสร็จแล้ว = ไม่มีปุ่มย้อน", async () => {
  const r = await rig(board({ a: ["1"], b: [], done: ["9"], done2: [] })); r.s.moveMany(["1", "9"], "b"); await flush(); await r.m.ok("change", OK); const n = r.notices.at(-1); eq([n.n, n.stuck, n.undo.cards.map((p) => p.card.id)], [2, 1, ["1"]], "ผสม"); r.s.undo(n.undo); await flush(); eq([r.w.sent("move").map((c) => c.args[0]), r.view()], [["1"], { a: "1", b: "9", done: "", done2: "" }], "ย้อน");
  const d = await rig(board({ a: [], done: ["9"], done2: [] })); d.s.moveMany(["9"], "done2"); eq([d.notices[0].stuck, d.s.data.columns[2].cards[0].completedAt], [0, D1("2024-12-20T10:00:00")], "วันเดิม"); const o = await rig(board({ a: [], done: ["9"] })); o.s.moveMany(["9"], "a"); eq([o.notices[0].stuck, "undo" in o.notices[0]], [1, false], "ไม่มีปุ่ม");
});
await test("เก็บหลายใบ: หายทันที คำสั่งเดียว · ย้อน = กู้ทีละใบตามลำดับแล้ววางที่เดิม · คืนที่ไม่ได้ (ย้ายล้ม) ไม่นับว่ากู้ล้ม แค่โหลดใหม่", async () => {
  const r = await rig(); eq(r.s.archiveMany(["3", "1"]), 2, "จำนวน"); eq(r.view().a, "2", "ทันที"); await flush(); eq(r.calls("archive"), [[["1", "3"]]], "คำสั่ง"); await r.m.ok("archive", OK); r.s.undo(r.notices[0].undo); eq(r.view().a, "123", "กลับทันที"); await flush();
  eq([r.calls("restore"), r.m.waiting()], [[["1"]], "restore"], "ทีละใบ"); await r.m.ok("restore", { columnId: "a" }); eq([r.w.sent("move")[0].args.slice(0, 3), r.m.waiting()], [["1", "a", { beforeCardId: "2" }], ""], "วางที่เดิมก่อนใบถัดไป"); await r.w.ok("move"); await r.m.ok("restore", { columnId: "a" }); eq(r.w.sent("move")[1].args.slice(0, 3), ["3", "a", { afterCardId: "2" }], "ใบสอง"); await r.w.no("move", err(409, "state_conflict"));
  eq([r.notices.at(-1), r.view().a, r.w.waiting()], [{ kind: "manyBack", end: false, gone: true }, "123", "board"], "จบ + โหลดจริง");
});
await test(`ชุดใหญ่: แบ่งทีละ ${MANY} ตามคิว บอก "กำลังทำ n จาก N" มีปุ่มย้อนตลอด · ส่วนที่สองล้ม = ส่วนแรกอยู่ปลายทาง ที่เหลือกลับที่เดิม · บอกจำนวนจริง ย้อนได้เฉพาะที่สำเร็จ · บอกจออื่นครั้งเดียวตอนจบ`, async () => {
  const ids = many(MANY + 10); const r = await rig(board({ a: ids, b: [] })); r.s.moveMany(ids, "b"); eq(r.s.data.columns[1].cards.length, ids.length, "ทันที"); await flush(); eq([r.m.sent("change").length, r.calls("change")[0][0].length], [1, MANY], "ทีละส่วน"); await r.m.ok("change", OK); eq([r.notices.map((n) => [n.kind, n.n, n.total, !!n.undo, n.back]), r.written()], [[["working", 0, 35, true, false], ["working", MANY, 35, true, false]], 0], "คืบหน้า"); await r.m.no("change", err(409, "state_conflict"));
  eq([r.s.data.columns.map((c) => c.cards.length), r.s.data.columns[0].cards[0].id, r.written()], [[10, MANY], ids[MANY], 1], "ผล"); const p = r.notices.at(-1); eq([p.kind, p.n, p.left, p.undo.cards.length, p.error.status, r.w.waiting()], ["partly", MANY, 10, MANY, 409, "board"], "บอก");
});
await test("ล้มทั้งชุด: ทุกใบกลับที่เดิม · เหตุของเซิร์ฟเวอร์ถึงจอเป็นข้อผิดพลาดปกติ ไม่มีปุ่มย้อน", async () => {
  const r = await rig(); r.s.moveMany(["1", "2"], "b"); await flush(); await r.m.no("change", err(409, "state_conflict")); eq([r.view(), r.notices.at(-1).kind, r.notices.at(-1).undo, r.s.data.bulk], [{ a: "123", b: "4", done: "" }, "failed", undefined, T], "ผล");
});
await test(`ย้อนชุดใหญ่กว่า ${EXACT}: คืนคอลัมน์เดิมด้วยคำสั่งชุด คอลัมน์ละคำสั่ง และบอกว่าไว้ท้ายคอลัมน์`, async () => {
  const [x, y] = [many(15, "x"), many(8, "y")]; const r = await rig(board({ a: x, b: y, c: [] })); r.s.moveMany([...x, ...y], "c"); await flush(); await r.m.ok("change", OK); r.s.undo(r.notices[0].undo); await flush(); await r.m.ok("change", OK); await r.m.ok("change", OK); eq([r.calls("change").slice(1).map((c) => [c[0].length, c[1]]), r.w.sent("move").length, r.notices.at(-1), r.s.data.columns.map((c) => c.cards.length)], [[[15, { toColumnId: "a" }], [8, { toColumnId: "b" }]], 0, { kind: "manyBack", end: true, gone: false }, [15, 8, 0]], "ผล");
});
await test("ค3 คีย์: เน็ตหลุด = ส่งซ้ำคีย์เดิม · สั่งซ้ำก่อนเห็นของจริง = คีย์เดิม · โหลดของจริงแล้ว/การกระทำอื่น/ปลายทางอื่น = คีย์ใหม่เสมอ", async () => {
  const r = await rig(); const key = (i) => r.m.sent("change")[i].args.at(-1); const lose = async () => { await flush(); await r.m.no("change", err(null)); await r.m.no("change", err(null)); }; const B = () => board({ a: ["1", "2", "3"], b: ["4"], done: [] });
  r.s.moveMany(["1", "2"], "b"); await lose(); await r.w.no("board", err(null)); eq([key(0) === key(1), r.view().a, r.notices.at(-1).kind], [true, "123", "failed"], "ส่งซ้ำ"); r.s.moveMany(["1", "2"], "b"); await lose(); eq(key(2), key(0), "ยังไม่เห็นของจริง"); r.s.moveMany(["1", "2"], "done"); await lose(); eq(key(4) === key(0), false, "ปลายทางอื่น"); r.s.labelMany(["1", "2"], [{ id: "l", name: "l" }]); await lose(); eq([key(6) === key(0), key(6) === key(4)], [false, false], "การกระทำอื่น");
  void r.s.load(); await flush(); for (;;) { if (!r.w.waiting()) break; await r.w.ok("board", B()); } r.s.moveMany(["1", "2"], "b"); await flush(); eq(key(8) === key(0), false, "เห็นของจริงแล้ว");
});
await test("ไม่มีสิทธิ์: 403 รายข้อ = ปิดเฉพาะเรื่องนั้นตลอดรอบ บอกครั้งเดียว ย้ายทีละใบยังได้ · 403 อื่น = ปิดหมด · เซิร์ฟเวอร์ไม่มีคำสั่ง = ปิดเหมือนกัน", async () => {
  const r = await rig(); r.s.moveMany(["1"], "b"); await flush(); await r.m.no("change", err(403, "scope_missing")); eq([r.s.data.bulk, r.s.data.can, r.kinds(), r.notices.at(-1).what, r.view().a], [{ many: false, drop: true }, { move: true, create: true }, "many,denied", "many", "123"], "รายข้อ"); await r.w.ok("board", board({ a: ["1", "2", "3"], b: ["4"], done: [] })); eq([r.s.data.bulk.many, r.s.moveMany(["1"], "b"), r.s.archiveMany(["1"])], [false, 0, 1], "โหลดใหม่ยังปิด");
  const o = await rig(); o.s.archiveMany(["1"]); await flush(); await o.m.no("archive", err(403, "forbidden")); eq(o.s.data.bulk, { many: false, drop: false }, "บทบาท"); const g = await rig(); g.s.moveMany(["1"], "b"); await flush(); await g.m.no("change", Object.assign(err(404, "not_found"), { messageEn: "No API operation matches this path." })); eq([g.s.data.bulk, g.kinds(), g.view().a], [{ many: false, drop: false }, "many,denied", "123"], "ไม่มีคำสั่ง");
});
await test("ผู้ดูอย่างเดียว: ไม่มีอะไรให้เลือก ยิงตรงทุกแบบไม่ส่ง", async () => {
  const r = await rig(board({ a: ["1"], b: [], done: [] }, { role: "VIEWER" })); const L1 = [{ id: "l", name: "l" }], P1 = [{ userId: "u", name: "u" }]; eq([r.s.data.bulk, r.s.moveMany(["1"], "b"), r.s.archiveMany(["1"]), r.s.finishMany(["1"]), r.s.dueMany(["1"], "x", new Set()), r.s.labelMany(["1"], L1), r.s.assignMany(["1"], P1, {}), r.m.waiting(), r.notices.length], [{ many: false, drop: false }, 0, 0, 0, 0, 0, 0, "", 0], "ผู้ดู");
});
await test("ผลโหลดเก่าไม่ทับ: โหลดที่เริ่มก่อน/ระหว่างคำสั่งหลายใบถูกทิ้ง แล้วโหลดใหม่เมื่อส่งครบ", async () => {
  const r = await rig(); void r.s.load(true); await flush(); r.s.archiveMany(["1", "2"]); await r.w.ok("board", board({ a: ["1", "2", "3"], b: ["4"], done: [] })); eq(r.view().a, "3", "ไม่ทับ"); await r.m.ok("archive", OK); eq(r.w.waiting(), "board", "โหลดใหม่"); await r.w.ok("board", board({ a: ["3"], b: ["4"], done: [] })); eq(r.view().a, "3", "จริง");
});
await test("ใบที่เซิร์ฟเวอร์ข้าม: นับและบอก ย้อนเฉพาะใบที่ทำจริง · คนอื่นเก็บไปก่อนแล้ว = ได้ผลตามสั่ง ไม่ใช่ล้ม", async () => {
  const r = await rig(); r.s.moveMany(["1", "2"], "b"); await flush(); await r.m.ok("change", { skipped: [{ id: "1", reason: "คอลัมน์เต็ม" }] }); const p = r.notices.at(-1); eq([p.kind, p.n, p.left, p.error, p.undo.cards.map((x) => x.card.id), r.w.waiting()], ["partly", 1, 1, null, ["2"], "board"], "ข้าม");
  const a = await rig(); a.s.archiveMany(["1", "2"]); await flush(); await a.m.ok("archive", { skipped: [{ id: "1", reason: "การ์ดนี้อยู่ในคลังอยู่แล้ว" }] }); eq([a.kinds(), a.w.waiting()], ["many,many", "board"], "เก็บไปแล้ว");
});
await test("ย้อนไม่ครบ: ล้มกลางทาง = บอกจำนวนที่เหลือพร้อมปุ่มทำต่อ ทำต่อแล้วครบ · ใบเดียวมีปัญหา (404) ใบอื่นทำต่อ · คอลัมน์เดิมไม่อยู่ = ย้อนไม่ได้", async () => {
  const r = await rig(); r.s.archiveMany(["1", "2", "3"]); await flush(); await r.m.ok("archive", OK); r.s.undo(r.notices[0].undo); await flush(); await r.m.ok("restore", { columnId: "a" }); await r.m.no("restore", err(500, "internal")); const p = r.notices.at(-1); eq([r.view().a, r.m.sent("restore").length, p.kind, p.left, p.again.cards.map((x) => x.card.id)], ["1", 2, "backLeft", 2, ["2", "3"]], "กลางทาง");
  await r.w.ok("board", board({ a: ["1"], b: ["4"], done: [] })); r.s.undo(p.again); await flush(); await r.m.ok("restore", { columnId: "a" }); await r.w.ok("move"); await r.m.ok("restore", { columnId: "a" }); await r.w.ok("move"); eq([r.view().a, r.notices.at(-1).kind], ["123", "manyBack"], "ทำต่อ");
  const o = await rig(); o.s.archiveMany(["1", "2", "3"]); await flush(); await o.m.ok("archive", OK); o.s.undo(o.notices[0].undo); await flush(); await o.m.no("restore", err(404, "not_found")); await o.m.ok("restore", { columnId: "a" }); await o.w.ok("move"); await o.m.ok("restore", { columnId: "a" }); await o.w.ok("move"); eq([o.view().a, o.notices.at(-1).left], ["23", 1], "ใบเดียว");
  const c = await rig(); c.s.archiveMany(["4"]); await flush(); await c.m.ok("archive", OK); void c.s.load(true); await flush(); await c.w.ok("board", board({ a: ["1"], done: [] })); c.s.undo(c.notices[0].undo); await flush(); eq([c.notices.at(-1).kind, c.m.sent("restore").length], ["undoGone", 0], "คอลัมน์หาย");
});
await test("กดย้อนระหว่างยังทำไม่จบ: แถบเป็นของการย้อน ผลของคำสั่งแรกไม่มาทับ · จบแล้วทุกใบอยู่ที่เดิม", async () => {
  const ids = many(30); const r = await rig(board({ a: ids, b: [] })); r.s.moveMany(ids, "b"); await flush(); r.s.undo(r.notices[0].undo); const at = r.notices.length; eq(r.s.data.columns.map((c) => c.cards.length), [30, 0], "ทันที"); await r.m.ok("change", OK); await r.m.ok("change", OK); eq(r.notices.slice(at).some((n) => !n.back && n.kind !== "manyBack"), false, "ไม่ทับ"); await r.m.ok("change", OK); await r.m.ok("change", OK); eq([r.s.data.columns.map((c) => c.cards.length), r.notices.at(-1).kind], [[30, 0], "manyBack"], "จบ");
});

// ───────── กำหนดส่ง · ป้าย · คน หลายใบ (ค5) ─────────
const card5 = () => board({ a: [kcard("1", { dueAt: "d1", labels: ["ด่วน"], assigneeUserId: "u1" }), kcard("2", { dueAt: "d2" }), kcard("3", { dueAt: "d1", labels: ["ด่วน", "ขาย"] })], b: ["4"], done: [] });
const look5 = (r) => r.s.data.columns[0].cards.map((k) => [k.dueAt, k.labels.join("+"), k.assigneeUserId]);
await test("ตั้งกำหนดส่งหลายใบ: ใบที่เป็นวันนั้นอยู่แล้วไม่ส่ง · ย้อน = คืนวันเดิมเป็นกลุ่มตามวัน · คนอื่นแก้วันไปแล้วไม่ทับ · ใบสะท้อน (ไม่รู้วันจริง) ไม่อยู่ในการย้อนและบอกจำนวน", async () => {
  const r = await rig(card5()); r.s.dueMany(["1", "2", "3"], "d2", new Set(["1", "2", "3"])); eq(look5(r).map((x) => x[0]), ["d2", "d2", "d2"], "ทันที"); await flush(); eq(r.calls("change"), [[["1", "3"], { dueAt: "d2" }]], "คำสั่ง"); await r.m.ok("change", OK); r.s.undo(r.notices[0].undo); await flush(); eq([r.calls("change")[1], look5(r).map((x) => x[0])], [[["1", "3"], { dueAt: "d1" }], ["d1", "d2", "d1"]], "ย้อน");
  const o = await rig(card5()); o.s.dueMany(["1", "2", "4"], null, new Set(["1", "2"])); await flush(); await o.m.ok("change", OK); const n = o.notices.at(-1); eq([n.n, n.stuck, n.undo.cards.length], [3, 1, 2], "ใบสะท้อน"); void o.s.load(true); await flush(); const b = card5(); b.columns[0].cards[0].dueAt = "คนอื่น"; b.columns[0].cards[1].dueAt = null; await o.w.ok("board", b); o.s.undo(n.undo); await flush(); eq(o.calls("change").slice(1), [[["2"], { dueAt: "d2" }]], "ไม่ทับคนอื่น");
});
await test("ติดป้ายหลายใบ: เพิ่มอย่างเดียว ใบที่มีครบแล้วไม่ส่ง · ย้อน = เอาออกเฉพาะป้ายที่ใบนั้นไม่เคยมี · ล้ม = ป้ายกลับบนจอ · มีครบทุกใบ = บอก ไม่ส่ง", async () => {
  const tags = [{ id: "l1", name: "ด่วน" }, { id: "l2", name: "ขาย" }]; const r = await rig(card5()); r.s.labelMany(["1", "2", "3"], tags); eq(look5(r).map((x) => x[1]), ["ด่วน+ขาย", "ด่วน+ขาย", "ด่วน+ขาย"], "ทันที"); await flush(); eq(r.calls("change"), [[["1", "2"], { addLabelIds: ["l1", "l2"] }]], "คำสั่ง"); await r.m.ok("change", OK); r.s.undo(r.notices[0].undo); await flush(); await r.m.ok("change", OK); await r.m.ok("change", OK); eq([r.calls("change").slice(1), look5(r).map((x) => x[1])], [[[["1"], { removeLabelIds: ["l2"] }], [["2"], { removeLabelIds: ["l1", "l2"] }]], ["ด่วน", "", "ด่วน+ขาย"]], "ย้อน");
  const f = await rig(card5()); f.s.labelMany(["2"], tags); await flush(); await f.m.no("change", err(409, "state_conflict")); eq([look5(f)[1][1], f.notices.at(-1).kind], ["", "failed"], "ล้ม"); eq([f.s.labelMany(["3"], tags), f.notices.at(-1).kind, f.m.sent("change").length], [0, "same", 1], "ครบแล้ว");
});
await test("มอบหมายหลายใบ: เพิ่มคน คนเดิมอยู่ครบ · ย้อน = เอาออกเฉพาะคนที่เพิ่งเพิ่มในใบนั้น ตามรายชื่อเต็มที่อ่านไว้ก่อน (ไม่ใช่แค่คนแรก)", async () => {
  const r = await rig(card5()); const P2 = [{ userId: "u2", name: "ข" }]; r.s.assignMany(["1", "2", "3"], P2, { 1: ["u1", "u2"], 2: [], 3: ["u9"] }); eq(look5(r).map((x) => x[2]), ["u1", "u2", "u2"], "ทันที"); await flush(); eq(r.calls("change"), [[["2", "3"], { addAssigneeUserIds: ["u2"] }]], "คำสั่ง"); await r.m.ok("change", OK); r.s.undo(r.notices[0].undo); await flush(); eq([r.calls("change")[1], look5(r).map((x) => x[2])], [[["2", "3"], { removeAssigneeUserIds: ["u2"] }], ["u1", null, null]], "ย้อน");
  const o = await rig(card5()); o.s.assignMany(["1"], [...P2, { userId: "u3", name: "ค" }], { 1: ["u1", "u2"] }); await flush(); await o.m.ok("change", OK); o.s.undo(o.notices[0].undo); await flush(); eq(o.calls("change")[1], [["1"], { removeAssigneeUserIds: ["u3"] }], "คนที่รับอยู่ก่อนเป็นคนที่สองไม่หลุด");
});

// ───────── เซิร์ฟเวอร์จำลองที่มีเพดาน (กรณีของผู้ตรวจ K6a-review.md) ─────────
/** นาฬิกาเดินเมื่อรอเท่านั้น · เพดานเขียน `limit` ครั้งต่อ 60 วินาที (หน้าต่างคงที่แบบ rate-limit-db.ts) · จำผลตามคีย์ */
function world(columns, { limit = 60, used = 0 } = {}) {
  const w = { cols: structuredClone(columns), arch: new Map(), notices: [], late: [], log: [], fail: null, heard: 0, waited: 0, max: 0 }; let clock = NOW, from = NOW, count = used, k = 0; const seen = new Map();
  const at = (id) => w.cols.find((c) => c.cards.some((x) => x.id === id)), take = (id) => { const c = at(id); return c.cards.splice(c.cards.findIndex((x) => x.id === id), 1)[0]; }, put = (x, c) => { x.completedAt = c.isDoneColumn ? (x.completedAt ?? new Date(clock).toISOString()) : null; c.cards.push(x); };
  const write = async (name, key, run) => { if (clock - from >= 60_000) { from = clock; count = 0; } w.max = Math.max(w.max, ++count); if (count > limit) throw Object.assign(err(429, "rate_limited"), { retryAfterSec: Math.ceil((from + 60_000 - clock) / 1000) }); if (seen.has(key)) return seen.get(key); w.log.push([name, key]); if (w.fail?.(name, w.log.length)) throw err(500, "internal"); const r = run(); seen.set(key, r); return r; };
  const api = { board: async () => ({ name: "บอร์ด", role: "EDITOR", columns: structuredClone(w.cols) }), create: async () => {}, move: (id, to, a, key) => write("move", key, () => { put(take(id), w.cols.find((c) => c.id === to)); return { placedAt: "between" }; }), many: { change: (ids, p, key) => write("bulk", key, () => { for (const id of ids) if (p.toColumnId) put(take(id), w.cols.find((c) => c.id === p.toColumnId)); else at(id).cards.find((x) => x.id === id).dueAt = p.dueAt; return OK; }), archive: (ids, key) => write("archive", key, () => { for (const id of ids) { const c = at(id); w.arch.set(id, [c, take(id)]); } return OK; }), restore: (id, key) => write("restore", key, () => { const [c, x] = w.arch.get(id); w.arch.delete(id); c.cards.push(x); return { columnId: c.id }; }) } };
  w.s = new BoardStore({ api, newKey: () => `k${++k}`, nowMs: () => clock, sleep: async (ms) => { clock += ms; w.waited += ms; }, onData: () => {}, onNotice: (n) => w.notices.push(n), onLoadError: () => {}, onWritten: () => w.heard++, onLate: (n) => w.late.push(n) }); w.count = (id) => w.cols.find((c) => c.id === id).cards.length; w.shown = (id) => w.s.data.columns.find((c) => c.id === id).cards.length; w.go = async () => { for (let i = 0; i < 40; i++) await flush(); }; return w;
}
await test(`ร1 เพดานเขียน 60/นาที: เก็บ ${MAX_MANY} ใบแล้วย้อน = คืนครบทุกใบโดยไม่ชนเพดานเลย · ตั้งวันคนละวัน ${MAX_MANY} ใบแล้วย้อนก็เช่นกัน`, async () => {
  const ids = many(MAX_MANY); const w = world(cols({ a: ids, done: [] })); await w.s.load(); w.s.archiveMany(ids); await w.go(); eq(w.arch.size, MAX_MANY, "เก็บ"); w.s.undo(w.notices.at(-1).undo); await w.go(); eq([w.arch.size, w.count("a"), w.shown("a"), w.notices.at(-1).kind, w.waited, w.max <= 60, w.heard], [0, MAX_MANY, MAX_MANY, "manyBack", 0, true, 2], "ย้อน");
  const d = world([{ id: "a", name: "a", isDoneColumn: false, cards: ids.map((id, i) => kcard(id, { dueAt: `d${i}` })) }]); await d.s.load(); d.s.dueMany(ids, "x", new Set(ids)); await d.go(); d.s.undo(d.notices.at(-1).undo); await d.go(); eq([d.cols[0].cards.every((x, i) => x.dueAt === `d${i}`), d.waited, d.max <= 60], [true, 0, true], "วัน");
});
await test("ร1 ใช้โควตาไปก่อนแล้ว: ชน 429 = รอตามที่เซิร์ฟเวอร์บอกแล้วทำต่อด้วยคีย์เดิมจนครบ ไม่ถือว่าล้ม · ระหว่างรอบอกผู้ใช้", async () => {
  const ids = many(MAX_MANY); const w = world(cols({ a: ids, done: [] }), { used: 40 }); await w.s.load(); w.s.archiveMany(ids); await w.go(); w.s.undo(w.notices.at(-1).undo); await w.go(); eq([w.arch.size, w.count("a"), w.notices.at(-1).kind, w.waited > 0, w.notices.some((n) => n.kind === "working" && n.back && n.wait), w.notices.some((n) => ["failed", "partly", "backLeft"].includes(n.kind))], [0, MAX_MANY, "manyBack", true, true, false], "ครบ"); eq(new Set(w.log.map((x) => x[1])).size, w.log.length, "ไม่มีคำสั่งไหนทำซ้ำ");
  const small = many(20); const s = world(cols({ a: [...small, "z"], done: [] }), { used: 30 }); await s.s.load(); s.s.archiveMany(small); await s.go(); s.s.undo(s.notices.at(-1).undo); await s.go(); eq([s.arch.size, s.log.filter((x) => x[0] === "restore").length, s.log.filter((x) => x[0] === "move").length, s.waited > 0], [0, 20, 20, true], "ชนระหว่างกู้กับวางที่เดิม");
});
await test(`ร1 เกิน ${MAX_MANY} ใบ: ไม่ตัดเงียบ ไม่ส่ง บอกเพดาน ทุกการกระทำ`, async () => {
  const ids = many(MAX_MANY + 1); const w = world(cols({ a: ids, b: [], done: [] })); await w.s.load(); eq([w.s.archiveMany(ids), w.s.moveMany(ids, "b"), w.s.finishMany(ids), w.s.dueMany(ids, "x", new Set(ids)), w.s.labelMany(ids, [{ id: "l", name: "l" }]), w.s.assignMany(ids, [{ userId: "u", name: "u" }], {})], [0, 0, 0, 0, 0, 0], "ไม่ทำ"); eq([w.log.length, w.notices.map((n) => n.kind), w.count("a")], [0, Array(6).fill("tooMany"), MAX_MANY + 1], "บอก"); eq(MAX_MANY + Math.ceil(MAX_MANY / MANY) <= 60 && EXACT * 2 + 1 <= 60, true, "ขาไป+ขาย้อนอยู่ในหนึ่งนาที");
});
await test("ร1 เซิร์ฟเวอร์สะดุดใบเดียวกลางการย้อน: บอกที่เหลือพร้อมปุ่ม กดแล้วครบ", async () => {
  const ids = many(40); const w = world(cols({ a: ids, done: [] })); await w.s.load(); w.s.archiveMany(ids); await w.go(); let once = true; w.fail = (n) => n === "restore" && w.arch.size === 20 && once && !(once = false); w.s.undo(w.notices.at(-1).undo); await w.go(); const p = w.notices.at(-1); eq([p.kind, p.left, w.arch.size], ["backLeft", 20, 20], "ค้าง"); w.s.undo(p.again); await w.go(); eq([w.arch.size, w.count("a"), w.notices.at(-1).kind], [0, 40, "manyBack"], "ครบ");
});
await test("ค1 ออกจากจอก่อนส่งครบ: ส่งต่อจนจบ · ล้ม = ส่งต่อให้จอข้างหน้าบอก · สำเร็จ = เงียบ", async () => {
  const ids = many(40); const w = world(cols({ a: ids, b: [] })); await w.s.load(); w.fail = (n, i) => i === 2; w.s.moveMany(ids, "b"); w.s.setAlive(false); await w.go(); eq([w.count("b"), w.count("a"), w.late.map((n) => [n.kind, n.n, n.left])], [25, 15, [["partly", 25, 15]]], "ล้ม"); const o = world(cols({ a: ids, b: [] })); await o.s.load(); o.s.moveMany(ids, "b"); o.s.setAlive(false); await o.go(); eq([o.count("b"), o.late.length, o.heard], [40, 0, 1], "สำเร็จ");
});
await test("ค3 (กรณีผู้ตรวจ) ทำแล้วแต่คำตอบหาย → โหลดเห็นของจริง → ย้ายกลับ → ย้ายไปอีก: จอกับของจริงตรงกัน", async () => {
  const w = world(cols({ a: ["1", "2"], b: [] })); await w.s.load(); const api = w.s.deps.api.many, real = api.change; let n = 0; api.change = async (...a) => { if (++n <= 2) { await real(...a); throw err(null); } return real(...a); }; const see = () => [w.shown("b"), w.count("b")]; w.s.moveMany(["1", "2"], "b"); await w.go(); eq(see(), [2, 2], "โหลด"); w.s.moveMany(["1", "2"], "a"); await w.go(); eq(see(), [0, 0], "กลับ"); w.s.moveMany(["1", "2"], "b"); await w.go(); eq(see(), [2, 2], "ไปอีก");
});
await test("429: รอตาม Retry-After ในช่วง 1–60 วินาที · ไม่บอก = 10 · คำสั่งที่ไม่ยอมรอ (การ์ดใบเดียว) = ข้อผิดพลาดเหมือนเดิม · รอไม่เกิน 5 รอบ", async () => {
  const e = (retryAfterSec) => Object.assign(err(429, "rate_limited"), { retryAfterSec }); eq([waitMs(e(7)), waitMs(e(500)), waitMs(e(undefined)), waitMs(err(500))], [7000, 60000, 10000, null], "เวลา"); let n = 0; const go = async () => { n++; throw e(1); }; eq([await sendKeyed(go, async () => {}).catch((x) => x.status), n], [429, 1], "ไม่รอ"); n = 0; await sendKeyed(go, async () => {}, () => {}).catch(() => {}); eq(n, 6, "ห้ารอบ");
});

// ───────── สรุป ─────────
await test("สรุป: ค้าง/เลยกำหนด/ไม่มีคนรับ นับจากภาพรวม (ใบสะท้อนบนบอร์ดไม่ถูกนับ เท่าหน้าแรก) · รายสัปดาห์จันทร์–อาทิตย์เวลาไทย 4 สัปดาห์ · คอลัมน์งานเสร็จไม่อยู่ในงานค้าง", () => {
  const fin = (id, at) => kcard(id, { completedAt: D1(at) }); const open = LIST.slice(0, 2).flatMap((c) => c.cards.map((k) => ({ id: k.id, columnId: c.id, dueAt: k.dueAt, owned: !!k.assigneeUserId }))); const s = summarize([{ ...LIST[0], cards: [...LIST[0].cards, kcard("ใบสะท้อน")] }, LIST[1], { ...LIST[2], cards: [...LIST[2].cards, fin("mon", "2024-12-23T00:00:00"), fin("sun", "2024-12-22T23:59:00"), fin("old", "2024-12-02T00:00:00"), fin("older", "2024-12-01T23:59:00")] }], open, NOW, "th");
  eq([s.open, s.late, s.doneWeek, s.noOwner], [4, 1, 2, 1], "ตัวเลข"); eq(s.weeks.map((w) => [w.label, w.n]), [["2–8 ธ.ค.", 1], ["9–15 ธ.ค.", 0], ["16–22 ธ.ค.", 1], ["สัปดาห์นี้", 2]], "สัปดาห์"); eq([s.weeks.map((w) => w.part), s.columns.map((c) => [c.label, c.n, c.part])], [[0.5, 0, 0.5, 1], [["รอทำ", 4, 1], ["ว่าง", 0, 0]]], "แถบ");
  const z = summarize([], [], NOW, "th"); eq([z.open, z.weeks.map((w) => w.part), z.columns], [0, [0, 0, 0, 0], []], "ว่าง"); eq([weekLabel("2024-12-30", "th"), weekLabel("2024-12-16", "en"), weekLabel("2024-12-30", "en")], ["30 ธ.ค.–5 ม.ค.", "16–22 Dec", "30 Dec–5 Jan"], "ข้ามเดือน");
});
await test("เมนูบอร์ด: ดูเป็นรายการ/ดูสรุป อยู่บนสุดของทุกคนรวมผู้ดู", async () => { const r = await rig(board({ a: [] }, { role: "VIEWER" })); eq(boardRows(r.s.data), ["list", "calendar", "timeline", "summary", "archived"], "ผู้ดู"); });

// ───────── ภาพรวม ─────────
const row = (id, dueAt, o = {}) => ({ id, title: id, boardId: "b", boardName: "งานร้าน", boardColor: "SLATE", dueAt, assignees: [{ userId: "u", name: "ธนา" }], ...o });
const PAGE = (o = {}) => overviewOf({ rows: [row("l1", D1("2024-12-22T08:00:00")), row("t1", D1("2024-12-24T18:00:00")), row("w1", D1("2024-12-27T18:00:00"))], total: 51, boards: [{ id: "b", name: "งานร้าน", count: 51 }], groups: [{ key: "overdue", rowIds: ["l1", "lx"] }, { key: "today", rowIds: ["t1"] }, { key: "week", rowIds: ["w1"] }], ...o });
await test("ภาพรวม: คำขอเดียวต่อระบบ ยอดกลุ่มนับทุกหน้า รายการเฉพาะเลยกำหนด+วันนี้ · บอกว่ายังแสดงไม่ครบ · ไม่มีงานตรงตัวกรอง (ไม่ส่ง groups) = ศูนย์", async () => {
  const seen = []; const d = await runOverview([{ id: "s" }], OV_ALL, async (sys, q) => (seen.push([sys, q]), PAGE())); eq(seen, [["s", { group: "due", sort: "due", pageSize: "200" }]], "คำขอ"); eq([d.open, d.late, d.today, d.more, d.boards], [51, 2, 1, true, [{ id: "b", name: "งานร้าน", systemId: "s" }]], "ยอด");
  const s = overviewSections(d, NOW, "th"); eq(s.map((x) => [x.title, x.n, !!x.late, x.rows.map((r) => [r.id, r.sub, r.chip.text])]), [["เลยกำหนด", 2, true, [["l1", "งานร้าน · ธนา", "เลย 2 วัน"]]], ["ครบกำหนดวันนี้", 1, false, [["t1", "งานร้าน · ธนา", "18:00"]]]], "กลุ่ม"); const z = await runOverview([{ id: "s" }], OV_ALL, async () => PAGE({ rows: [], total: 0, groups: undefined })); eq([z.open, z.late, z.more], [0, 0, false], "ว่าง");
});
await test("ภาพรวมหลายระบบ: บวกยอด เรียงด่วนสุดก่อนข้ามระบบ · ระบบที่เข้าไม่ได้ข้าม · 500 ไม่ถูกกลืน · เลือกบอร์ด = ถามเฉพาะระบบของบอร์ด", async () => {
  const get = async (sys) => { if (sys === "x") throw err(403); if (sys === "e") throw err(500); return sys === "a" ? PAGE() : PAGE({ rows: [row("l0", D1("2024-12-20T08:00:00"))], total: 3, groups: [{ key: "overdue", rowIds: ["l0"] }] }); };
  const d = await runOverview([{ id: "a" }, { id: "x" }, { id: "c" }], OV_ALL, get); eq([d.open, d.late, d.lateRows.map((r) => [r.id, r.systemId])], [54, 3, [["l0", "c"], ["l1", "a"]]], "รวม"); eq(await runOverview([{ id: "a" }, { id: "e" }], OV_ALL, get).catch((e) => e.status), 500, "500"); eq(await runOverview([{ id: "x" }], OV_ALL, get).catch((e) => e.status), 403, "ระบบเดียว"); eq(await runOverview([{ id: "x" }, { id: "x" }], OV_ALL, get).catch((e) => e.status), 403, "เข้าไม่ได้สักระบบ ≠ ศูนย์งาน"); const lost = (id) => runOverview([{ id: "a" }], { who: null, board: { id, name: "", systemId: "a" } }, get).then((x) => x.gone); eq([await lost("b"), await lost("หาย"), await lost("หาย,b")], [false, true, false], "บอร์ดที่เปิดไม่ได้แล้ว");
  const asked2 = []; await runOverview([{ id: "a" }, { id: "c" }], { who: "me", board: { id: "b9", name: "x", systemId: "c" } }, async (s, q) => (asked2.push([s, q.assignee, q.board]), PAGE())); eq(asked2, [["c", "me", "b9"]], "บอร์ด");
});
const V = (id, filters, o = {}) => ({ id, name: `ม.${id}`, scope: "PRIVATE", config: { view: "table", filters }, ...o });
await test("มุมมองที่บันทึก: แสดงเฉพาะที่แอปกรองตามได้ครบ (คน/บอร์ด) · ของทั้งทีมลบไม่ได้ · ไปกลับแล้วคำขอเดิม", () => {
  eq(viewsOf([V("1", { assignee: "me" }), V("2", { board: "a,b" }, { scope: "BOARD" }), V("3", { assignee: "u", label: "ด่วน" }), V("4", {}), V("5", undefined)], "s").map((v) => [v.id, v.mine, filtersOf(v.filter)]), [["1", true, { assignee: "me" }], ["2", false, { board: "a,b" }]], "อ่าน");
  const f = { who: { userId: "u2", name: "สมชาย" }, board: { id: "b", name: "งานร้าน", systemId: "s" } }; const [v] = viewsOf([{ id: "9", name: "x", scope: "PRIVATE", config: viewConfig(f) }], "s"); eq([overviewQuery(v.filter), v.filter.board.systemId, ovBlank(OV_ALL), ovBlank(f)], [overviewQuery(f), "s", true, false], "ไปกลับ");
});
function viewRig() { const w = wires(["list", "save", "drop"]); const notices = []; let data = null, k = 0; const s = new SavedViews({ api: w.api, newKey: () => `k${++k}`, sleep: async () => {}, onData: (l) => (data = l), onNotice: (n) => notices.push(n) }); return { ...w, s, notices, ids: () => data && data.map((v) => v.id).join(""), kinds: () => notices.map((n) => n.kind).join(",") }; }
await test("มุมมองที่บันทึก: ลบหายทันที แตะซ้ำไม่ส่งสองครั้ง · ล้ม = กลับมา คีย์เดิมเมื่อไม่รู้ผล · 404 = ถือว่าลบแล้ว · ย้อน = บันทึกใหม่ตามเดิม", async () => {
  const r = viewRig(); void r.s.load([{ id: "s" }]); await flush(); await r.ok("list", [V("1", { assignee: "me" }), V("2", { board: "b" })]); const [v1, v2] = viewsOf([V("1", { assignee: "me" }), V("2", { board: "b" })], "s"); r.s.drop(v1); r.s.drop(v1); eq(r.ids(), "2", "ทันที"); await flush(); eq(r.sent("drop").length, 1, "ครั้งเดียว"); await r.no("drop", err(null)); await r.no("drop", err(null)); eq([r.ids(), r.kinds()], ["12", "dropped,failed"], "กลับมา");
  r.s.drop(v1); await flush(); eq(r.sent("drop")[2].args[2], r.sent("drop")[0].args[2], "คีย์เดิม"); await r.ok("drop"); r.s.back(v1); await flush(); eq(r.sent("save")[0].args.slice(0, 3), ["s", "ม.1", { view: "table", filters: { assignee: "me" } }], "บันทึกใหม่"); await r.ok("save", V("7", { assignee: "me" })); eq([r.ids(), r.notices.at(-1).kind], ["27", "back"], "ย้อน"); r.s.drop(v2); await flush(); await r.no("drop", err(404, "not_found")); eq([r.ids(), r.notices.at(-1).kind], ["7", "dropped"], "404");
});
await test("มุมมองที่บันทึก: อ่านไม่ได้ = null (ซ่อน) · ผลอ่านที่เริ่มก่อนลบไม่เอาแถวกลับมา · บันทึกล้มโยนให้แผ่น", async () => {
  const r = viewRig(); void r.s.load([{ id: "s" }]); await flush(); await r.no("list", err(500)); eq(r.ids(), null, "ซ่อน"); void r.s.load([{ id: "s" }]); await flush(); await r.ok("list", [V("1", { assignee: "me" })]); void r.s.load([{ id: "s" }]); await flush(); r.s.drop(viewsOf([V("1", { assignee: "me" })], "s")[0]); await r.ok("list", [V("1", { assignee: "me" })]); eq(r.ids(), "", "ไม่กลับมา"); const q = viewRig(); void q.s.load([{ id: "s" }]); await flush(); await q.ok("list", []); void q.s.load([{ id: "s" }]); await flush(); void q.s.save("s", "x", { who: "me", board: null }, "k"); await flush(); await q.ok("save", V("8", { assignee: "me" })); await q.ok("list", []); eq(q.ids(), "8", "ที่เพิ่งบันทึกไม่หาย"); let e = null; void r.s.save("s", "x", { who: "me", board: null }, "k").catch((x) => (e = x)); await flush(); await r.no("save", err(422)); eq([e.status, r.kinds()], [422, "dropped"], "โยน");
});
await test("สองจอของบอร์ดเดียวกัน (รายการทับจอบอร์ด): จอหนึ่งบันทึก อีกจอโหลดใหม่ ตัวเองไม่ฟังตัวเอง", () => { const a = {}, b = {}; const got = []; const off = [onChanged("board", "x", () => got.push("a"), a), onChanged("board", "x", () => got.push("b"), b), onChanged("board", "x", () => got.push("card"))]; emitChanged("board", "x", a); emitChanged("board", "y", a); emitChanged("board", "x"); eq(got.join(), "b,card,a,b,card", "เสียง"); off.forEach((f) => f()); });

// ───────── คำขอจริงของ api.ts กับทะเบียน op ─────────
const asked = []; let answer = () => ({ data: OK });
globalThis.fetch = async (url, o) => { const u = new URL(url); const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : {}, h: o.headers }; asked.push(q); const a = answer(q); return { ok: !a.status, status: a.status ?? 200, headers: new Headers(a.head ?? {}), json: async () => a }; };
const scope = { tenantId: "t", systemId: "s" };
await test(`คำสั่งของสามจอ: เส้นทาง/ช่อง/คีย์/ระบบตรงทะเบียน และเปิดในประตูแอป (รุ่น ${gen})`, async () => {
  const w = manyApi(() => scope, "b1"), v = viewsApi("t"); const stop = new AbortController().signal; const f = { who: "me", board: { id: "b1", name: "", systemId: "s" } }; const OV = { data: { rows: [], total: 0, boards: [] } };
  const run = [["cards.bulk", () => w.change(["1", "2"], { toColumnId: "c" }, "k")], ["cards.bulk", () => w.change(["1"], { dueAt: null }, "k")], ["cards.bulk", () => w.change(["1"], { dueAt: "2024-12-24T11:00:00.000Z" }, "k")], ...["addLabelIds", "removeLabelIds", "addAssigneeUserIds", "removeAssigneeUserIds"].map((f2) => ["cards.bulk", () => w.change(["1"], { [f2]: ["x"] }, "k")]), ["cards.bulkArchive", () => w.archive(["1"], "k")], ["cards.restore", () => w.restore("1", "k")], ["overview", () => readOverview(scope, overviewQuery(f), stop), OV], ["views.system.list", () => v.list("s"), { data: [] }], ["views.system.create", () => v.save("s", "งานฉัน", viewConfig(f), "k")], ["views.delete", () => v.drop("s", "v1", "k")]];
  for (const [id, go, back] of run) {
    asked.length = 0; answer = () => back ?? { data: OK }; await go(); const q = asked[0], op = KANBAN_OPS.find((o) => o.id === id), door = KANBAN_APP_ACCESS.open[id]; const { confirm, ...body } = q.body; const input = q.m === "GET" ? q.query : op.kind === "danger" ? body : q.body;
    eq([op.method === q.m, new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path), !!door, op.input ? op.input.safeParse(input).success : Object.keys(input).length === 0], [true, true, true, true], id); eq([op.kind !== "danger" || confirm === true, Object.keys(input).filter((x) => door.fields?.[x]?.length === 0), q.h["X-Shark-System"], q.h["x-tenant-id"], q.m === "GET" || q.h["Idempotency-Key"] === "k"], [true, [], "s", "t", true], `${id} หัว`);
  }
  asked.length = 0; answer = () => OV; await readOverview(scope, overviewQuery(f), stop); eq(asked[0].query, { group: "due", sort: "due", pageSize: "200", assignee: "me", board: "b1" }, "ตัวกรองถึงเซิร์ฟเวอร์");
  asked.length = 0; const pages = { 1: ["1", "2"], 2: ["3"] }; answer = (q) => ({ data: { total: 3, boards: [], rows: (pages[q.query.page] ?? []).map((id) => ({ id, columnId: "c", title: id, boardName: "b", dueAt: null, assignees: id === "3" ? [] : [{ userId: "u", name: "u" }] })) } }); eq((await openCards(scope, "b1")).map((x) => [x.id, x.owned]), [["1", true], ["2", true], ["3", false]], "งานค้างทุกหน้า"); eq(await ownersOf(scope, "b1"), { 1: ["u"], 2: ["u"], 3: [] }, "ผู้รับผิดชอบทุกหน้า"); eq(asked.map((q) => [q.path, KANBAN_OPS.find((o) => o.id === (q.path === "/overview" ? "overview" : "boards.table")).input.safeParse(q.query).success]), [["/overview", true], ["/overview", true], ["/boards/b1/table", true], ["/boards/b1/table", true]], "คำขออ่าน");
  answer = () => ({ data: [{ userId: "u", name: "ธนา", x: 1 }] }); eq(await assignees(scope, "b1"), [{ userId: "u", name: "ธนา" }], "คนที่มอบได้"); answer = () => ({ status: 404, error: { code: "not_found", message_en: "No API operation matches this path." } }); eq(await assignees(scope, "b1"), null, "รุ่นก่อน = ไม่มีแถว");
  const lim = KANBAN_OPS.find((o) => o.id === "cards.bulk").input; eq([lim.safeParse({ cardIds: many(MANY), toColumnId: "c" }).success, lim.safeParse({ cardIds: [], toColumnId: "c" }).success], [true, false], "ขนาดชุด"); answer = () => ({ status: 429, head: { "retry-after": "42" }, error: { code: "rate_limited" } }); eq(await w.restore("1", "k").catch((e) => [e.status, e.retryAfterSec]), [429, 42], "Retry-After");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k6a-logic", server: gen, total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
