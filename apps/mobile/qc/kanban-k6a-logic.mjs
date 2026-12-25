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
const { BoardStore, MANY, EXACT, linesOf, LIST_START, listSections, pickActions, sameColumn, stillShown, summarize, weekLabel, OV_ALL, ovBlank, overviewQuery, filtersOf, runOverview, overviewSections, overviewOf, viewsOf, viewConfig, SavedViews, manyApi, readOverview, viewsApi, boardRows, boardCanOf, onChanged, emitChanged, kbTranslate, rowChip } = M;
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
  const w = wires(["board", "move", "create"]), m = wires(["move", "archive", "restore"]);
  const notices = [], errors = []; let k = 0, written = 0;
  const s = new BoardStore({ api: { ...w.api, many: m.api }, newKey: () => `key${++k}`, nowMs: () => NOW, sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: (e) => e && errors.push(e), onWritten: () => written++ });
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
await test("แถวของแผ่นเลือก: เฉพาะที่ทำได้และมีผล · ไม่มีคอลัมน์งานเสร็จ/เสร็จหมดแล้ว = ไม่มีทำเสร็จ · คอลัมน์เดียว = ไม่มีย้าย · ไม่ได้เลือก = ไม่มีแผ่น", () => {
  const all = { many: true, drop: true }; const c = cols({ a: ["1"], b: ["2"], done: ["9"] }); eq(pickActions(c, ["1", "2"], all), ["done", "move", "drop"], "ครบ"); eq(pickActions(c, ["9"], all), ["move", "drop"], "เสร็จแล้ว"); eq(pickActions(cols({ a: ["1"] }), ["1"], all), ["drop"], "คอลัมน์เดียว"); eq([pickActions(c, [], all), pickActions(c, ["1"], { many: false, drop: true }), pickActions(c, ["1"], { many: true, drop: false })], [[], ["drop"], ["done", "move"]], "สิทธิ์");
  eq([sameColumn(c, ["1"]), sameColumn(c, ["1", "2"])], ["a", null], "คอลัมน์ร่วม");
});
await test("ย้ายหลายใบ: ขึ้นจอทันที คำสั่งเดียว เรียงตามบอร์ดไม่ใช่ตามที่แตะ · ใบที่อยู่ปลายทางแล้วไม่ส่ง · แตะซ้ำไม่ส่งอีก", async () => {
  const r = await rig(); eq(r.s.moveMany(["4", "3", "1"], "b"), 2, "จำนวน"); eq(r.view(), { a: "2", b: "413", done: "" }, "ทันที"); r.s.moveMany(["4", "3", "1"], "b"); await flush(); eq(r.calls("move"), [[["1", "3"], "b"]], "คำสั่ง"); await r.m.ok("move", OK);
  eq([r.view(), r.notices[0].what, r.notices[0].n, r.notices[0].col, r.notices.length, r.written(), r.w.waiting()], [{ a: "2", b: "413", done: "" }, "moved", 2, "น.b", 1, 1, ""], "จบ");
});
await test("ย้อนการย้าย (ชุดเล็ก): ทุกใบกลับที่เดิมลำดับเดิม ส่งทีละใบอ้างเพื่อนบ้าน · กดย้อนซ้ำไม่ส่งสองครั้ง · บอกครั้งเดียว", async () => {
  const r = await rig(board({ a: ["1", "2", "3", "5"], b: ["4"], done: [] })); r.s.moveMany(["1", "2", "5"], "b"); await flush(); await r.m.ok("move", OK); const u = r.notices[0].undo; r.s.undo(u); r.s.undo(u); eq(r.view(), { a: "1235", b: "4", done: "" }, "กลับทันที"); await flush();
  for (let i = 0; i < 3; i++) await r.w.ok("move", { placedAt: "between" }); eq([r.w.sent("move").map((c) => [c.args[0], c.args[1], c.args[2]]), r.kinds(), r.view().a], [[["1", "a", { beforeCardId: "3" }], ["2", "a", { beforeCardId: "3" }], ["5", "a", { afterCardId: "3" }]], "many,manyBack", "1235"], "คำสั่ง");
});
await test("ทำเสร็จหลายใบ: ไปคอลัมน์งานเสร็จคอลัมน์แรก ได้เวลาเสร็จ · ใบที่เสร็จแล้วไม่ส่ง · ย้อน = ไม่เสร็จอีกครั้ง · ไม่มีคอลัมน์งานเสร็จ = ไม่ทำอะไร", async () => {
  const r = await rig(board({ a: ["1", "2"], done: ["9"], done2: ["8"] })); eq(r.s.finishMany(["1", "2", "9", "8"]), 2, "จำนวน"); await flush(); await r.m.ok("move", OK); eq([r.calls("move"), r.notices[0].what, r.s.data.columns[1].cards.map((k) => !!k.completedAt)], [[[["1", "2"], "done"]], "done", [true, true, true]], "ผล"); r.s.undo(r.notices[0].undo); eq(r.s.data.columns[0].cards.map((k) => [k.id, k.completedAt]), [["1", null], ["2", null]], "ย้อน");
  const n = await rig(board({ a: ["1"], b: [] })); eq([n.s.finishMany(["1"]), n.notices.length], [0, 0], "ไม่มีคอลัมน์");
});
await test("เก็บหลายใบ: หายทันที คำสั่งเดียว · ย้อน = กู้ทีละใบตามลำดับแล้ววางที่เดิม · คืนที่ไม่ได้ (ย้ายล้ม) ไม่นับว่ากู้ล้ม แค่โหลดใหม่", async () => {
  const r = await rig(); eq(r.s.archiveMany(["3", "1"]), 2, "จำนวน"); eq(r.view().a, "2", "ทันที"); await flush(); eq(r.calls("archive"), [[["1", "3"]]], "คำสั่ง"); await r.m.ok("archive", OK); r.s.undo(r.notices[0].undo); eq([r.view().a, r.notices.at(-1)], ["123", { kind: "manyBack", end: false, gone: true }], "กลับทันที"); await flush();
  eq([r.calls("restore"), r.m.waiting()], [[["1"]], "restore"], "ทีละใบ"); await r.m.ok("restore", { columnId: "a" }); eq([r.w.sent("move")[0].args.slice(0, 3), r.m.waiting()], [["1", "a", { beforeCardId: "2" }], ""], "วางที่เดิมก่อนใบถัดไป"); await r.w.ok("move"); await r.m.ok("restore", { columnId: "a" }); eq(r.w.sent("move")[1].args.slice(0, 3), ["3", "a", { afterCardId: "2" }], "ใบสอง"); await r.w.no("move", err(409, "state_conflict"));
  eq([r.kinds(), r.view().a, r.w.waiting()], ["many,manyBack", "123", "board"], "จบ + โหลดจริง");
});
await test(`ชุดใหญ่: แบ่งทีละ ${MANY} ส่งตามคิว · ส่วนที่สองล้ม = ส่วนแรกอยู่ปลายทาง ที่เหลือกลับที่เดิมและไม่ส่งต่อ · บอกจำนวนจริงครั้งเดียว ย้อนได้เฉพาะที่สำเร็จ`, async () => {
  const ids = many(MANY * 2 + 10); const r = await rig(board({ a: ids, b: [] })); r.s.moveMany(ids, "b"); eq(r.s.data.columns[1].cards.length, ids.length, "ทันที"); await flush(); eq([r.m.sent("move").length, r.calls("move")[0][0].length], [1, MANY], "ทีละส่วน"); await r.m.ok("move", OK); await r.m.no("move", err(409, "state_conflict"));
  eq([r.m.sent("move").length, r.s.data.columns.map((c) => c.cards.length), r.s.data.columns[0].cards[0].id], [2, [MANY + 10, MANY], ids[MANY]], "ผล"); const p = r.notices.at(-1); eq([r.kinds(), p.n, p.left, p.undo.cards.length, p.error.status, r.w.waiting()], ["many,partly", MANY, MANY + 10, MANY, 409, "board"], "บอก");
});
await test("ล้มทั้งชุด: ทุกใบกลับที่เดิม · เหตุของเซิร์ฟเวอร์ถึงจอเป็นข้อผิดพลาดปกติ ไม่มีปุ่มย้อน", async () => {
  const r = await rig(); r.s.moveMany(["1", "2"], "b"); await flush(); await r.m.no("move", err(409, "state_conflict")); eq([r.view(), r.notices.at(-1).kind, r.notices.at(-1).undo, r.s.data.bulk], [{ a: "123", b: "4", done: "" }, "failed", undefined, { many: true, drop: true }], "ผล");
});
await test(`ย้อนชุดใหญ่กว่า ${EXACT}: คืนคอลัมน์เดิมด้วยคำสั่งชุด คอลัมน์ละคำสั่ง และบอกว่าไว้ท้ายคอลัมน์`, async () => {
  const [x, y] = [many(15, "x"), many(8, "y")]; const r = await rig(board({ a: x, b: y, c: [] })); r.s.moveMany([...x, ...y], "c"); await flush(); await r.m.ok("move", OK); r.s.undo(r.notices[0].undo); await flush(); await r.m.ok("move", OK); await r.m.ok("move", OK); eq([r.calls("move").slice(1).map((c) => [c[0].length, c[1]]), r.w.sent("move").length, r.notices.at(-1), r.s.data.columns.map((c) => c.cards.length)], [[[15, "a"], [8, "b"]], 0, { kind: "manyBack", end: true, gone: false }, [15, 8, 0]], "ผล");
});
await test("เน็ตหลุด: ส่งซ้ำเองครั้งเดียวคีย์เดิม · ผู้ใช้ทำซ้ำคำสั่งเดิม = คีย์เดิม · ชุดต่าง/รู้ผลแล้ว = คีย์ใหม่", async () => {
  const r = await rig(); const key = (i) => r.m.sent("move")[i].args.at(-1); const fail = async () => { await flush(); await r.m.no("move", err(null)); await r.m.no("move", err(null)); await r.w.ok("board", board({ a: ["1", "2", "3"], b: ["4"], done: [] })); };
  r.s.moveMany(["1", "2"], "b"); await fail(); eq([key(0) === key(1), r.view().a, r.notices.at(-1).kind], [true, "123", "failed"], "ส่งซ้ำ"); r.s.moveMany(["1", "2"], "b"); await fail(); eq(key(2), key(0), "ทำซ้ำ"); r.s.moveMany(["1", "3"], "b"); await flush(); eq(key(4) === key(0), false, "ชุดต่าง"); await r.m.ok("move", OK);
  r.s.moveMany(["2"], "b"); await flush(); await r.m.no("move", err(409, "state_conflict")); await r.w.ok("board", board({ a: ["2"], b: ["4", "1", "3"], done: [] })); r.s.moveMany(["2"], "b"); await flush(); eq(key(5) === key(6), false, "รู้ผลแล้ว");
});
await test("ไม่มีสิทธิ์: 403 รายข้อ = ปิดเฉพาะเรื่องนั้นตลอดรอบ บอกครั้งเดียว ย้ายทีละใบยังได้ · 403 อื่น = ปิดหมด · เซิร์ฟเวอร์ไม่มีคำสั่ง = ปิดเหมือนกัน", async () => {
  const r = await rig(); r.s.moveMany(["1"], "b"); await flush(); await r.m.no("move", err(403, "scope_missing")); eq([r.s.data.bulk, r.s.data.can, r.kinds(), r.notices.at(-1).what, r.view().a], [{ many: false, drop: true }, { move: true, create: true }, "many,denied", "many", "123"], "รายข้อ"); await r.w.ok("board", board({ a: ["1", "2", "3"], b: ["4"], done: [] })); eq([r.s.data.bulk.many, r.s.moveMany(["1"], "b"), r.s.archiveMany(["1"])], [false, 0, 1], "โหลดใหม่ยังปิด");
  const o = await rig(); o.s.archiveMany(["1"]); await flush(); await o.m.no("archive", err(403, "forbidden")); eq(o.s.data.bulk, { many: false, drop: false }, "บทบาท"); const g = await rig(); g.s.moveMany(["1"], "b"); await flush(); await g.m.no("move", Object.assign(err(404, "not_found"), { messageEn: "No API operation matches this path." })); eq([g.s.data.bulk, g.kinds(), g.view().a], [{ many: false, drop: false }, "many,denied", "123"], "ไม่มีคำสั่ง");
});
await test("ผู้ดูอย่างเดียว: ไม่มีอะไรให้เลือก ยิงตรงไม่ส่ง · ร้านเดิมที่ไม่ส่ง many (จอบอร์ดรุ่นข้อสอบเก่า) = ปิด", async () => {
  const r = await rig(board({ a: ["1"], b: [], done: [] }, { role: "VIEWER" })); eq([r.s.data.bulk, r.s.moveMany(["1"], "b"), r.s.archiveMany(["1"]), r.s.finishMany(["1"]), r.m.waiting()], [{ many: false, drop: false }, 0, 0, 0, ""], "ผู้ดู");
});
await test("ผลโหลดเก่าไม่ทับ: โหลดที่เริ่มก่อน/ระหว่างคำสั่งหลายใบถูกทิ้ง แล้วโหลดใหม่เมื่อส่งครบ", async () => {
  const r = await rig(); void r.s.load(true); await flush(); r.s.archiveMany(["1", "2"]); await r.w.ok("board", board({ a: ["1", "2", "3"], b: ["4"], done: [] })); eq(r.view().a, "3", "ไม่ทับ"); await r.m.ok("archive", OK); eq(r.w.waiting(), "board", "โหลดใหม่"); await r.w.ok("board", board({ a: ["3"], b: ["4"], done: [] })); eq(r.view().a, "3", "จริง");
});
await test("ใบที่เซิร์ฟเวอร์ข้าม: นับและบอก ย้อนเฉพาะใบที่ทำจริง · คนอื่นเก็บไปก่อนแล้ว = ได้ผลตามสั่ง ไม่ใช่ล้ม และไม่กู้ใบนั้นตอนย้อน", async () => {
  const r = await rig(); r.s.moveMany(["1", "2"], "b"); await flush(); await r.m.ok("move", { skipped: [{ id: "1", reason: "คอลัมน์เต็ม" }] }); const p = r.notices.at(-1); eq([p.kind, p.n, p.left, p.error, p.undo.cards.map((x) => x.card.id), r.w.waiting()], ["partly", 1, 1, null, ["2"], "board"], "ข้าม");
  const a = await rig(); a.s.archiveMany(["1", "2"]); await flush(); await a.m.ok("archive", { skipped: [{ id: "1", reason: "การ์ดนี้อยู่ในคลังอยู่แล้ว" }] }); eq([a.kinds(), a.w.waiting()], ["many", "board"], "เก็บไปแล้ว");
});
await test("กู้ทั้งชุดล้มกลางทาง: ใบที่กู้ไม่ได้หายจากจอ หยุดส่ง บอกจำนวน ไม่มีปุ่มย้อนซ้อน · คอลัมน์เดิมไม่อยู่ = ย้อนไม่ได้", async () => {
  const r = await rig(); r.s.archiveMany(["1", "2", "3"]); await flush(); await r.m.ok("archive", OK); r.s.undo(r.notices[0].undo); await flush(); await r.m.ok("restore", { columnId: "a" }); await r.m.no("restore", err(500, "internal")); const p = r.notices.at(-1); eq([r.view().a, r.m.sent("restore").length, p.kind, p.n, p.left, p.undo], ["1", 2, "partly", 1, 2, undefined], "กลางทาง");
  const c = await rig(); c.s.archiveMany(["4"]); await flush(); await c.m.ok("archive", OK); void c.s.load(true); await flush(); await c.w.ok("board", board({ a: ["1"], done: [] })); c.s.undo(c.notices[0].undo); await flush(); eq([c.notices.at(-1).kind, c.m.sent("restore").length], ["undoGone", 0], "คอลัมน์หาย");
});

// ───────── สรุป ─────────
await test("สรุป: ค้าง/เลยกำหนด/ไม่มีคนรับ นับเฉพาะงานค้าง · รายสัปดาห์จันทร์–อาทิตย์เวลาไทย 4 สัปดาห์ · คอลัมน์งานเสร็จไม่อยู่ในงานค้าง", () => {
  const fin = (id, at) => kcard(id, { completedAt: D1(at) }); const s = summarize([...LIST.slice(0, 2), { ...LIST[2], cards: [...LIST[2].cards, fin("mon", "2024-12-23T00:00:00"), fin("sun", "2024-12-22T23:59:00"), fin("old", "2024-12-02T00:00:00"), fin("older", "2024-12-01T23:59:00")] }], NOW, "th");
  eq([s.open, s.late, s.doneWeek, s.noOwner], [4, 1, 2, 1], "ตัวเลข"); eq(s.weeks.map((w) => [w.label, w.n]), [["2–8 ธ.ค.", 1], ["9–15 ธ.ค.", 0], ["16–22 ธ.ค.", 1], ["สัปดาห์นี้", 2]], "สัปดาห์"); eq([s.weeks.map((w) => w.part), s.columns.map((c) => [c.label, c.n, c.part])], [[0.5, 0, 0.5, 1], [["รอทำ", 4, 1], ["ว่าง", 0, 0]]], "แถบ");
  const z = summarize([], NOW, "th"); eq([z.open, z.weeks.map((w) => w.part), z.columns], [0, [0, 0, 0, 0], []], "ว่าง"); eq([weekLabel("2024-12-30", "th"), weekLabel("2024-12-16", "en"), weekLabel("2024-12-30", "en")], ["30 ธ.ค.–5 ม.ค.", "16–22 Dec", "30 Dec–5 Jan"], "ข้ามเดือน");
});
await test("เมนูบอร์ด: ดูเป็นรายการ/ดูสรุป อยู่บนสุดของทุกคนรวมผู้ดู", async () => { const r = await rig(board({ a: [] }, { role: "VIEWER" })); eq(boardRows(r.s.data), ["list", "summary", "archived"], "ผู้ดู"); });

// ───────── ภาพรวม ─────────
const row = (id, dueAt, o = {}) => ({ id, title: id, boardId: "b", boardName: "งานร้าน", boardColor: "SLATE", dueAt, assignees: [{ userId: "u", name: "ธนา" }], ...o });
const PAGE = (o = {}) => overviewOf({ rows: [row("l1", D1("2024-12-22T08:00:00")), row("t1", D1("2024-12-24T18:00:00")), row("w1", D1("2024-12-27T18:00:00"))], total: 51, boards: [{ id: "b", name: "งานร้าน", count: 51 }], groups: [{ key: "overdue", rowIds: ["l1", "lx"] }, { key: "today", rowIds: ["t1"] }, { key: "week", rowIds: ["w1"] }], ...o });
await test("ภาพรวม: คำขอเดียวต่อระบบ ยอดกลุ่มนับทุกหน้า รายการเฉพาะเลยกำหนด+วันนี้ · บอกว่ายังแสดงไม่ครบ · ไม่มีงานตรงตัวกรอง (ไม่ส่ง groups) = ศูนย์", async () => {
  const seen = []; const d = await runOverview([{ id: "s" }], OV_ALL, async (sys, q) => (seen.push([sys, q]), PAGE())); eq(seen, [["s", { group: "due", sort: "due", pageSize: "200" }]], "คำขอ"); eq([d.open, d.late, d.today, d.more, d.boards], [51, 2, 1, true, [{ id: "b", name: "งานร้าน", systemId: "s" }]], "ยอด");
  const s = overviewSections(d, NOW, "th"); eq(s.map((x) => [x.title, x.n, !!x.late, x.rows.map((r) => [r.id, r.sub, r.chip.text])]), [["เลยกำหนด", 2, true, [["l1", "งานร้าน · ธนา", "เลย 2 วัน"]]], ["ครบกำหนดวันนี้", 1, false, [["t1", "งานร้าน · ธนา", "18:00"]]]], "กลุ่ม"); const z = await runOverview([{ id: "s" }], OV_ALL, async () => PAGE({ rows: [], total: 0, groups: undefined })); eq([z.open, z.late, z.more], [0, 0, false], "ว่าง");
});
await test("ภาพรวมหลายระบบ: บวกยอด เรียงด่วนสุดก่อนข้ามระบบ · ระบบที่เข้าไม่ได้ข้าม · 500 ไม่ถูกกลืน · เลือกบอร์ด = ถามเฉพาะระบบของบอร์ด", async () => {
  const get = async (sys) => { if (sys === "x") throw err(403); if (sys === "e") throw err(500); return sys === "a" ? PAGE() : PAGE({ rows: [row("l0", D1("2024-12-20T08:00:00"))], total: 3, groups: [{ key: "overdue", rowIds: ["l0"] }] }); };
  const d = await runOverview([{ id: "a" }, { id: "x" }, { id: "c" }], OV_ALL, get); eq([d.open, d.late, d.lateRows.map((r) => [r.id, r.systemId])], [54, 3, [["l0", "c"], ["l1", "a"]]], "รวม"); eq(await runOverview([{ id: "a" }, { id: "e" }], OV_ALL, get).catch((e) => e.status), 500, "500"); eq(await runOverview([{ id: "x" }], OV_ALL, get).catch((e) => e.status), 403, "ระบบเดียว");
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
globalThis.fetch = async (url, o) => { const u = new URL(url); const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : {}, h: o.headers }; asked.push(q); const a = answer(q); return { ok: !a.status, status: a.status ?? 200, json: async () => a }; };
const scope = { tenantId: "t", systemId: "s" };
await test(`คำสั่งของสามจอ: เส้นทาง/ช่อง/คีย์/ระบบตรงทะเบียน และเปิดในประตูแอป (รุ่น ${gen})`, async () => {
  const w = manyApi(() => scope, "b1"), v = viewsApi("t"); const stop = new AbortController().signal; const f = { who: "me", board: { id: "b1", name: "", systemId: "s" } }; const OV = { data: { rows: [], total: 0, boards: [] } };
  const run = [["cards.bulk", () => w.move(["1", "2"], "c", "k")], ["cards.bulkArchive", () => w.archive(["1"], "k")], ["cards.restore", () => w.restore("1", "k")], ["overview", () => readOverview(scope, overviewQuery(f), stop), OV], ["views.system.list", () => v.list("s"), { data: [] }], ["views.system.create", () => v.save("s", "งานฉัน", viewConfig(f), "k")], ["views.delete", () => v.drop("s", "v1", "k")]];
  for (const [id, go, back] of run) {
    asked.length = 0; answer = () => back ?? { data: OK }; await go(); const q = asked[0], op = KANBAN_OPS.find((o) => o.id === id), door = KANBAN_APP_ACCESS.open[id]; const { confirm, ...body } = q.body; const input = q.m === "GET" ? q.query : op.kind === "danger" ? body : q.body;
    eq([op.method === q.m, new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path), !!door, op.input ? op.input.safeParse(input).success : Object.keys(input).length === 0], [true, true, true, true], id); eq([op.kind !== "danger" || confirm === true, Object.keys(input).filter((x) => door.fields?.[x]?.length === 0), q.h["X-Shark-System"], q.h["x-tenant-id"], q.m === "GET" || q.h["Idempotency-Key"] === "k"], [true, [], "s", "t", true], `${id} หัว`);
  }
  asked.length = 0; answer = () => OV; await readOverview(scope, overviewQuery(f), stop); eq(asked[0].query, { group: "due", sort: "due", pageSize: "200", assignee: "me", board: "b1" }, "ตัวกรองถึงเซิร์ฟเวอร์");
  const lim = KANBAN_OPS.find((o) => o.id === "cards.bulk").input; eq([lim.safeParse({ cardIds: many(MANY), toColumnId: "c" }).success, lim.safeParse({ cardIds: [], toColumnId: "c" }).success], [true, false], "ขนาดชุด");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k6a-logic", server: gen, total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
