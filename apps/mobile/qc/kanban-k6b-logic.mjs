// ข้อสอบตรรกะล้วนของใบ K6b: ทำ/ย้อนทั้งชุดด้วยคำสั่งชุดของเซิร์ฟเวอร์ K3f/g (ส่วนที่เหลือ ไม่รู้ผล ข้ามใบ หลายรหัสย้อน) · ถอยทางทีละใบกับรุ่นก่อน · ย้อนการย้ายใบเดียว · ตัวเลขสองทางเท่ากัน
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k6b-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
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
const dir = mkdtempSync(join(tmpdir(), "k6b-"));
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["lookup", "search", "archiveStore", "boardStore", "bar", "cardStore", "wire", "net", "model", "menus", "bus", "strings", "movedText", "homeStore", "home", "api", "listView", "summary", "overview"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const M = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { nextBar, BoardStore, CardStore, MAX_MANY, MAX_SETS, SET, becomesDone, mirrorsIn, knownDue, summarize, summaryOf, runOverview, OV_ALL, overviewOf, manyApi, undoSet, readSummary, kanbanApi, cardWrites, boardCanOf, asBefore, cardOf, sendKeyed } = M;
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
const has = (id) => KANBAN_OPS.some((o) => o.id === id);
const gen = KANBAN_OPS.find((o) => o.id === "cards.bulk").input.safeParse({ cardIds: ["1"], dueAt: null, skipProblems: true }).success ? "k3f" : has("cards.moveToBoard") ? "k3d" : has("cards.reopen") ? "k3c" : "main";
const F = gen === "k3f";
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


const NOW = Date.parse("2024-12-24T09:00:00+07:00");
const OLD = "2024-11-01T03:00:00.000Z";
const kcard = (id, o = {}) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null, ...o });
const DONE = ["done", "done2"];
const cols = (o) => Object.entries(o).map(([id, ks]) => ({ id, name: `น.${id}`, isDoneColumn: DONE.includes(id), cards: ks.map((k) => (typeof k === "string" ? kcard(k, DONE.includes(id) ? { completedAt: OLD } : {}) : k)) }));
const many = (n, p = "c") => Array.from({ length: n }, (_, i) => `${p}${String(i).padStart(3, "0")}`);
const NEW = { moveCard: true, createCard: true, bulkUpdate: true, bulkArchive: true };

/** เซิร์ฟเวอร์จำลองตามสัญญา K3f/g (ops/cards.ts · undo-set.ts) · old = รุ่นก่อน: ช่องใหม่ = 422 ไม่มีรหัสย้อน
 *  budget = ทำได้กี่ใบต่อคำขอ (ที่เหลือใน remaining) · cut(name, n) = "lost" ทำแล้วคำตอบหาย · "unknown" ทำครึ่งเดียวแล้วถูกตัด · "500" · "busy" ยังทำไม่เสร็จหนึ่งรอบ */
function world(columns, { old = false, budget = Infinity, can = NEW, wip = {}, cut, per = 0 } = {}) {
  const w = { cols: structuredClone(columns), arch: new Map(), notices: [], late: [], log: [], heard: 0, cut, budget, reads: 0 }; let k = 0, tk = 0, clock = NOW; const seen = new Map(), stuck = new Set(), busy = new Set(), tokens = new Map();
  const at = (id) => w.cols.find((c) => c.cards.some((x) => x.id === id)), find = (id) => at(id)?.cards.find((x) => x.id === id);
  const snap = (id) => { const c = at(id); const i = c.cards.findIndex((x) => x.id === id); return { col: c.id, next: c.cards.slice(i + 1).map((x) => x.id), card: structuredClone(c.cards[i]) }; };
  const pull = (id) => { const c = at(id); return c.cards.splice(c.cards.findIndex((x) => x.id === id), 1)[0]; };
  const go = (id, to) => { const x = pull(id), c = w.cols.find((q) => q.id === to); x.completedAt = c.isDoneColumn ? (x.completedAt ?? new Date(clock).toISOString()) : null; c.cards.push(x); };
  const back = (id, was) => { const c = w.cols.find((q) => q.id === was.col); if (at(id)) pull(id); const n = c.cards.findIndex((x) => was.next.includes(x.id)); c.cards.splice(n < 0 ? c.cards.length : n, 0, { ...structuredClone(was.card), title: was.card.title }); };
  const issue = (kind, trail) => { if (!trail.length || old) return null; const t2 = `T${++tk}`; tokens.set(t2, { kind, trail, exp: clock + 300_000 }); return t2; };
  const write = async (name, key, run) => {
    const n = w.log.push([name, key]); if (busy.has(key)) { busy.delete(key); throw err(409, "idempotency_in_progress"); } if (stuck.has(key)) throw err(409, "idempotency_outcome_unknown"); if (seen.has(key)) return seen.get(key);
    const how = w.cut?.(name, n); if (how === "500") throw err(500, "internal"); if (how === "off") throw err(null);
    const r = run(how === "unknown"); if (how === "unknown") { stuck.add(key); throw err(null); } seen.set(key, r); if (how === "lost") throw err(null); if (how === "busy") { busy.add(key); throw err(null); } return r;
  };
  const bulk = (name, patch) => (ids, key, skip) => write(name, key, (half) => {
    if (old && skip) throw err(422, "validation"); const skipped = [], trail = []; let updated = 0, remaining = []; const todo = [];
    for (const id of ids) { const x = find(id); if (!x) skipped.push({ id, reason: w.arch.has(id) && name === "archive" ? "การ์ดนี้อยู่ในคลังอยู่แล้ว" : "ไม่พบการ์ดนี้ในบอร์ดนี้" }); else if ((patch.addLabelIds || patch.addAssigneeUserIds) && x.mirror) skipped.push({ id, reason: "การ์ดสะท้อน — แก้ผู้รับผิดชอบหรือป้ายได้ที่ต้นฉบับ" }); else todo.push(id); }
    if (patch.toColumnId && wip[patch.toColumnId]) { const room = Math.max(0, wip[patch.toColumnId] - w.cols.find((c) => c.id === patch.toColumnId).cards.length); for (const id of todo.splice(room)) skipped.push({ id, reason: "คอลัมน์ปลายทางเต็มเพดานงาน" }); }
    if (!skip && skipped.length) throw err(409, "state_conflict");
    const stop = half ? Math.ceil(todo.length / 2) : Math.min(todo.length, w.budget); remaining = todo.slice(stop);
    for (const id of todo.slice(0, stop)) { const was = snap(id); clock += per; trail.push({ id, was }); if (w.half === id) { skipped.push({ id, reason: "มีคนแก้พร้อมกัน", partial: true }); find(id).dueAt = "ครึ่ง"; continue; } updated++; if (name === "archive") { w.arch.set(id, was); pull(id); continue; } if (patch.toColumnId) go(id, patch.toColumnId); const x = find(id); if ("dueAt" in patch) x.dueAt = patch.dueAt; if (patch.addLabelIds) x.labels = [...new Set([...x.labels, ...patch.addLabelIds])]; if (patch.removeLabelIds) x.labels = x.labels.filter((l) => !patch.removeLabelIds.includes(l)); if (patch.addAssigneeUserIds) x.assigneeUserId ??= patch.addAssigneeUserIds[0]; }
    for (const t2 of trail) t2.after = at(t2.id) ? JSON.stringify({ ...find(t2.id), title: 0, col: at(t2.id).id }) : "gone"; const undoToken = half ? null : issue(name === "archive" ? "cards.bulkArchive" : "cards.bulk", trail);
    return old ? { ok: true, updated, skipped } : { ok: true, updated, skipped, remaining, undoToken };
  });
  const api = {
    board: async () => { w.reads++; return { name: "บอร์ด", role: "EDITOR", viewerCan: old ? null : boardCanOf(can), columns: structuredClone(w.cols) }; }, create: async () => {},
    move: (id, to, a, key) => write("move", key, () => { const was = snap(id); go(id, to); if (a.beforeCardId || a.afterCardId) { const c = at(id), x = pull(id); const i = c.cards.findIndex((q) => q.id === (a.beforeCardId ?? a.afterCardId)); c.cards.splice(a.beforeCardId ? i : i + 1, 0, x); } const after = JSON.stringify({ ...find(id), title: 0, col: to }); return { placedAt: "between", columnId: to, completedAt: find(id).completedAt, ...(old ? {} : { undoToken: was.col === to ? null : issue("card.move", [{ id, was, after }]) }) }; }),
    undo: (t2, key) => write("undo", key, () => { const x = tokens.get(t2); if (!x || x.exp < clock) throw err(409, "state_conflict"); const skipped = []; let restored = 0; for (const c of x.trail) { const now = at(c.id) ? JSON.stringify({ ...find(c.id), title: 0, col: at(c.id).id }) : "gone"; if (now !== c.after || !w.cols.some((q) => q.id === c.was.col)) { if (x.kind === "card.move") throw err(409, "state_conflict"); skipped.push({ id: c.id, reason: "การ์ดนี้ถูกแก้หรือย้ายต่อหลังจากนั้นแล้ว — ไม่ได้ย้อน" }); } } tokens.delete(t2); const no = new Set(skipped.map((q) => q.id)); for (const c of [...x.trail].reverse()) if (!no.has(c.id)) { back(c.id, c.was); w.arch.delete(c.id); restored++; } return x.kind === "card.move" ? { ok: true, kind: x.kind, cardId: x.trail[0].id } : { ok: true, kind: x.kind, restored, skipped }; }),
    many: { change: (ids, p, key, skip) => bulk("bulk", p)(ids, key, skip), archive: bulk("archive", {}), restore: (id, key) => write("restore", key, () => { const was = w.arch.get(id); if (!was) return { columnId: at(id)?.id ?? "บอร์ดอื่น" }; w.arch.delete(id); w.cols.find((c) => c.id === was.col).cards.push(was.card); return { columnId: was.col }; }) },
  };
  w.tick = (ms) => { clock += ms; }; w.tokens = tokens; w.api = api; w.find = find; w.slept = 0;
  w.s = new BoardStore({ api, newKey: () => `k${++k}`, nowMs: () => clock, sleep: async (ms) => { w.slept += ms; clock += ms; }, onData: () => {}, onNotice: (n) => w.notices.push(n), onLoadError: () => {}, onWritten: () => w.heard++, onLate: (n) => w.late.push(n) });
  w.go = async () => { for (let i = 0; i < 60; i++) await flush(); }; w.last = () => w.notices.at(-1); w.names = () => w.log.map((x) => x[0]).join(); w.shown = () => JSON.stringify(w.s.data.columns.map((c) => [c.id, c.cards])); w.real = () => JSON.stringify(w.cols.map((c) => [c.id, c.cards.map(({ mirror, ...x }) => (mirror ? { ...x, mirror } : x))])); w.same = () => eq(w.shown(), w.real(), "จอ = ของจริง");
  w.open = async () => { await w.s.load(); return w; }; w.undo = async (n = w.last()) => { w.s.undo(n.undo ?? n.again); await w.go(); };
  return w;
}
const start = (c, o) => world(cols(c), o).open();

// ───────── ทางชุด ─────────
await test(`รุ่นใหม่ (มี viewerCan.bulkUpdate): เลือกได้ ${MAX_SETS} งาน · คำสั่งชุดละ ${SET} พร้อมข้ามใบที่ทำไม่ได้ · ย้อน = รหัสละคำขอ รอบหลังก่อน · คืนครบทุกอย่างรวมลำดับและวันที่เสร็จเดิม`, async () => {
  const w = await start({ a: many(120), b: ["z"], done: ["d1", "d2"] }); const before = w.real(); eq([w.s.data.sets, w.s.data.maxMany], [true, 200], "รุ่น"); w.s.moveMany([...many(120), "d1"], "b"); await w.go(); eq([w.names(), w.last().kind, w.last().n, w.last().stuck, w.last().undo.tokens.map((x) => x.token)], ["bulk,bulk,bulk", "many", 121, 0, ["T1", "T2", "T3"]], "ขาไป"); w.same();
  const at = w.notices.length; await w.undo(); eq([w.names(), w.notices.slice(at).map((n) => n.n ?? n.kind), w.last()], ["bulk,bulk,bulk,undo,undo,undo", [0, 21, 71, "manyBack"], { kind: "manyBack", end: false, gone: false }], "ย้อน"); eq(w.real(), before, "เหมือนเดิมทุกใบ (วันที่เสร็จ ลำดับ)"); w.same(); eq(w.tokens.size, 0, "ใช้ครบทุกรหัส");
});
await test("ครบเวลาของเซิร์ฟเวอร์: วนส่งส่วนที่เหลือด้วยคีย์ใหม่ทุกรอบจนหมด · เก็บรหัสย้อนทุกรอบ · บอกความคืบหน้าทุกรอบ · ย้อนครบ", async () => {
  const w = await start({ a: many(20), done: [] }, { budget: 7 }); const before = w.real(); w.s.archiveMany(many(20)); await w.go(); eq([w.names(), new Set(w.log.map((x) => x[1])).size, w.arch.size, w.notices.map((n) => (n.kind === "working" ? n.n : n.kind))], ["archive,archive,archive", 3, 20, ["many", 7, 14, "many"]], "วน"); eq(w.last().undo.tokens.map((x) => x.ids.length), [7, 7, 6], "รหัส"); w.same(); await w.undo(); eq([w.real() === before, w.last().kind, w.last().gone], [true, "manyBack", true], "ย้อน"); w.same();
});
await test("เซิร์ฟเวอร์ไม่คืบเลย (เหลือเท่าเดิม): ไม่วนไม่จบ ที่ยังไม่ได้ทำกลับที่เดิมและบอก", async () => { const w = await start({ a: many(4), b: [] }, { budget: 0 }); w.s.moveMany(many(4), "b"); await w.go(); eq([w.names(), w.last().kind, w.last().left], ["bulk", "partly", 4], "หยุด"); w.same(); });
await test("ถูกตัดแต่ทำครบแล้ว: ส่งซ้ำคีย์เดิมก่อน ได้คำตอบเดิมพร้อมรหัสย้อน · ยังทำไม่เสร็จ = รอแล้วถามคีย์เดิม ไม่ทำซ้ำ", async () => {
  for (const how of ["lost", "busy"]) { const w = await start({ a: many(5), b: [] }, { cut: (_, n) => (n === 1 ? how : null) }); w.s.moveMany(many(5), "b"); await w.go(); eq([new Set(w.log.map((x) => x[1])).size, w.last().kind, w.last().undo.tokens.length, w.cols[1].cards.length], [1, "many", 1, 5], how); w.same(); }
  let n = 0; await sendKeyed(async () => { if (++n < 20) throw err(409, "idempotency_in_progress"); }, async () => {}, undefined, 30); eq(n, 20, "รอได้นานพอสำหรับชุดใหญ่");
});
await test("ไม่รู้ผล (idempotency_outcome_unknown): โหลดบอร์ดจริง ส่งเฉพาะใบที่ยังไม่เปลี่ยนด้วยคีย์ใหม่ · ใบที่ทำไปแล้วไม่มีรหัสย้อน = บอกว่าย้อนช้า แล้วเอากลับทีละใบ", async () => {
  const w = await start({ a: many(6), b: [] }, { cut: (_, n) => (n === 1 ? "unknown" : null) }); w.s.moveMany(many(6), "b"); await w.go(); const before = JSON.stringify(cols({ a: many(6), b: [] }).map((c) => [c.id, c.cards])); eq([w.names(), w.log[0][1] === w.log[1][1], w.log[2][1] === w.log[0][1], w.cols[1].cards.length, w.last().kind, w.last().n, w.last().stuck, w.last().slow, w.last().undo.tokens[0].ids.length], ["bulk,bulk,bulk", true, false, 6, "many", 6, 0, 3, 3], "ส่งต่อ"); w.same(); await w.undo(); eq([w.real() === before, w.last().kind], [true, "manyBack"], "ใบที่ไม่มีรหัสก็กลับ (ทีละใบ)"); w.same();
  const d = await start({ a: many(4) }, { cut: (_, n) => (n === 1 ? "unknown" : null) }); d.s.archiveMany(many(4)); await d.go(); eq([d.arch.size, d.last().stuck, d.last().slow, "tail" in d.last(), d.log.length], [4, 0, 2, false, 3], "เก็บ"); await d.undo(); eq([d.arch.size, d.last().kind], [0, "manyBack"], "กู้ครบ"); const u = await start({ a: many(4) }, { cut: () => "unknown" }); u.s.archiveMany(many(4)); await u.go(); eq([["failed", "partly"].includes(u.last().kind), u.log.length], [true, 4], "ไม่รู้ผลซ้ำ = หยุดและบอก ไม่วน"); u.same();
});
await test("ข้ามใบที่ทำไม่ได้: คอลัมน์เต็มกลางชุด = เข้าเท่าที่รับได้ บอกจำนวนและเหตุ ย้อนเฉพาะที่เข้า · ใบที่ทำไปครึ่งเดียว บอกแยกและย้อนได้ด้วย", async () => {
  const w = await start({ a: many(6), b: ["z"] }, { wip: { b: 5 } }); const before = w.real(); w.s.moveMany(many(6), "b"); await w.go(); const p = w.last(); eq([p.kind, p.n, p.left, p.why, p.error, w.cols.map((c) => c.cards.length)], ["partly", 4, 2, "คอลัมน์ปลายทางเต็มเพดานงาน", null, [2, 5]], "เต็ม"); w.same(); await w.undo(); eq(w.real(), before, "ย้อน"); w.same();
  const h = await start({ a: many(3) }); h.half = "c001"; const was = h.real(); h.s.dueMany(many(3), "2025-01-01T00:00:00.000Z", new Set(many(3))); await h.go(); eq([h.last().left, h.last().half, h.last().undo.tokens[0].ids.length], [1, 1, 3], "ครึ่ง"); h.same(); await h.undo(); eq(h.real(), was, "ย้อนส่วนที่ทำไปครึ่ง");
});
await test("ย้อนได้บางใบ: ใบที่มีคนแก้ต่อถูกข้าม บอกจำนวนและเหตุ ไม่มีปุ่มลองอีก (รหัสใช้ไปแล้ว) · จอตามของจริง", async () => {
  const w = await start({ a: many(4), b: [] }); w.s.moveMany(many(4), "b"); await w.go(); w.find("c002").dueAt = "คนอื่นแก้"; await w.undo(); const n = w.last(); eq([n.kind, n.left, n.why, "again" in n, w.cols.map((c) => c.cards.length)], ["backLeft", 1, "การ์ดนี้ถูกแก้หรือย้ายต่อหลังจากนั้นแล้ว — ไม่ได้ย้อน", false, [3, 1]], "ข้าม"); w.same();
});
await test("ย้อนหลายรหัสแล้วสะดุดหนึ่งรหัส: ที่เหลือหยุด บอกจำนวน กดลองอีกครั้ง = ส่งเฉพาะรหัสที่ยังไม่ใช้ จนครบ", async () => {
  const w = await start({ a: many(130), done: [] }); const before = w.real(); w.s.archiveMany(many(130)); await w.go(); let once = true; w.cut = (name) => (name === "undo" && w.tokens.size === 2 && once ? ((once = false), "500") : null); await w.undo(); const n = w.last(); eq([n.kind, n.left, n.again.tokens.map((x) => x.token), w.arch.size], ["backLeft", 100, ["T1", "T2"], 100], "ค้าง"); w.same(); await w.undo(n); eq([w.last().kind, w.arch.size, w.real() === before], ["manyBack", 0, true], "ครบ"); w.same();
});
await test("ย้อนแล้วลำดับบนจอตรงทันที แม้เลือกแบบเว้นใบ และยังไม่ได้คำตอบ", async () => {
  const pick = many(160).filter((_, i) => i < 60 || i % 9); const w = await start({ a: many(160) }); const before = w.shown(); w.s.archiveMany(pick); await w.go(); w.s.undo(w.last().undo); eq(w.shown(), before, "ทันที"); await w.go(); w.same(); eq(w.shown(), before, "จบ");
  const l = await start({ a: many(160) }); l.s.archiveMany(pick); await Promise.resolve(); l.s.undo(l.last().undo); eq(l.shown(), before, "ระหว่างส่ง"); await l.go(); l.same();
});
await test("กดย้อนขณะยังส่งไม่จบ: จอกลับทันที คำสั่งที่ยังไม่ส่งไม่ถูกส่ง รอรหัสของคำสั่งที่ส่งไปแล้วจึงย้อน · คำสั่งนั้นล้มกลางทาง = ดูของจริงก่อนบอกว่ากลับแล้ว · กดซ้ำไม่ย้อนสองครั้ง", async () => {
  const w = await start({ a: many(130), done: ["d"] }); const before = w.real(); w.s.moveMany([...many(130), "d"], "done"); const { undo } = w.last(); await Promise.resolve(); w.s.undo(undo); w.s.undo(undo); eq([w.shown(), w.last().kind, w.last().back], [before, "working", true], "จอทันที"); await w.go(); eq([w.names(), w.real() === before, w.last().kind], ["bulk,undo", true, "manyBack"], "ย้อน"); w.same();
  const f = await start({ a: many(130) }, { cut: (name) => (name === "archive" ? "500" : null) }); f.s.archiveMany(many(130)); await Promise.resolve(); f.s.undo(f.last().undo); await f.go(); eq([f.names(), f.last().kind, f.reads > 1, f.arch.size], ["archive", "manyBack", true, 0], "ล้ม"); f.same();
  const l = await start({ a: many(130) }); l.s.archiveMany(many(130)); await Promise.resolve(); l.s.undo(l.last().undo); l.s.setAlive(false); await l.go(); eq([l.names(), l.arch.size, l.late], ["archive,undo", 0, []], "ออกจากจอ"); eq(l.notices.filter((n) => n.kind === "partly").length, 0, "ไม่มีแถบเพี้ยน");
});
await test("ค1 ชุดนานเกินอายุรหัสย้อน: บอกก่อนกดว่ากี่งานย้อนไม่ได้/ช้า · ใบที่รหัสหมดอายุเอากลับทีละส่วน ไม่ค้างเงียบ · วันที่เสร็จที่คืนไม่ได้ = บอกจำนวนและเหตุ ไม่ดึงกลับแบบวันผิด", async () => {
  const w = await start({ a: many(200), done: [] }, { per: 2000, budget: 23 }); w.s.archiveMany(many(200)); await w.go(); const n = w.last(); eq([n.kind, n.stuck, n.slow > 0 && n.slow < 200, w.arch.size], ["many", 0, true, 200], "ก่อนกด"); w.s.undo(n.undo); for (let i = 0; i < 12; i++) await w.go(); eq([w.arch.size, w.last().kind, w.cols[0].cards.length], [0, "manyBack", 200], "กลับครบ"); eq(w.notices.some((x) => x.step === "check"), true, "บอกว่ากำลังตรวจ"); w.same();
  const d = await start({ a: many(60), b: [], done: [...many(60, "d")] }, { per: 4000 }); d.s.moveMany([...many(60), ...many(60, "d")], "b"); await d.go(); const m = d.last(); eq([m.stuck, m.slow], [0, 50], "งานค้าง 50 ใบแรกช้า"); d.tick(250_000); await d.undo(); await d.go(); await d.go(); const l = d.last(); eq([l.kind, l.left, l.kept, l.error, "again" in l], ["backLeft", 40, 40, null, false], "ชุดที่สองหมดอายุด้วย: งานเสร็จ 40 ใบคืนวันไม่ได้"); eq([d.find("d000").completedAt, d.cols.find((c) => c.id === "b").cards.length, d.cols[2].cards.every((k) => k.completedAt === OLD), d.cols[0].cards.length], [null, 40, true, 60], "ของจริง"); d.same();
  const late = await start({ b: [], done: many(110, "d") }, { per: 6000 }); late.s.moveMany(many(110, "d"), "b"); await late.go(); eq([late.last().stuck, "slow" in late.last()], [50, false], "บอกก่อนกดว่าย้อนไม่ได้"); late.same();
});
await test("ค1 ทุกการกระทำที่รหัสหมดอายุ: วัน ป้าย คน กลับด้วยทางทีละส่วน · ใบที่คนอื่นแก้/กู้ไปแล้วไม่ถูกแตะ · วันของใบสะท้อน = บอก", async () => {
  const L = [{ id: "ด่วน", name: "ด่วน" }], P = [{ userId: "u", name: "u" }]; const run = async (act, tamper) => { const w = await start({ a: ["1", "2", kcard("3", { dueAt: "เดิม", labels: ["เก่า"] })], b: [] }); w.api.many = w.api.many; const ch = w.api.many.change; w.api.many.change = (ids, p, k, s) => (p.removeAssigneeUserIds ? (ids.forEach((id) => { const x = w.find(id); if (p.removeAssigneeUserIds.includes(x.assigneeUserId)) x.assigneeUserId = null; }), w.log.push(["unassign", k]), Promise.resolve({ ok: true, skipped: [], remaining: [], undoToken: null })) : ch(ids, p, k, s)); const before = w.real(); act(w.s); await w.go(); w.tick(400_000); tamper?.(w); await w.undo(); await w.go(); w.same(); return [w.real() === before, w.last().kind, w.last().left ?? 0]; }; const all = new Set(["1", "2", "3"]);
  eq([await run((s) => s.dueMany(["1", "2", "3"], "ใหม่", all)), await run((s) => s.labelMany(["1", "2", "3"], L)), await run((s) => s.assignMany(["1", "2", "3"], P, { 1: [], 2: [], 3: [] })), await run((s) => s.dueMany(["1", "2", "3"], "ใหม่", new Set(["1", "2"])))], [[true, "manyBack", 0], [true, "manyBack", 0], [true, "manyBack", 0], [false, "backLeft", 1]], "ครบ"); eq(await run((s) => s.dueMany(["1", "2", "3"], "ใหม่", all), (w) => (w.find("1").dueAt = "คนอื่น")), [false, "backLeft", 1], "คนอื่นแก้");
  const m = await start({ a: ["1", kcard("m", { mirror: true })] }); m.s.dueMany(["1", "m"], "ใหม่", new Set(["1"])); await m.go(); const { board } = m.api; m.api.board = async () => { const b = await board(); b.columns[0].cards[1].dueAt = null; return b; }; m.tick(400_000); await m.undo(); await m.go(); eq([m.last().kind, m.last().kept, m.find("1").dueAt], ["backLeft", 1, null], "ใบสะท้อนไม่บอกวัน = ไม่บอกว่ากลับแล้ว");
});
await test("ข1 แถบเตือนจากจอที่ปิดไปแล้วค้างอยู่: โหลดบอร์ดไม่ได้ = ไม่ทับ · ลาก/ย้อน/คอลัมน์/ดาว/ทั้งชุด/เพิ่มการ์ดที่ล้ม = ขึ้นเสมอ (การ์ดไม่เด้งกลับเงียบ ๆ) · ไม่มีแถบนั้น = ขึ้นทุกอย่าง", async () => {
  const late = { id: 1, text: "จอที่ปิดไปแล้ว", bad: true, late: true, long: true }; const shows = (n, old = late) => nextBar(old, n, { text: "ใหม่", bad: true }, 2).text === "ใหม่";
  const fails = async (act, o = {}) => { const w = await start({ a: ["1", "2"], b: [], done: [] }, { ...o, cut: () => "500" }); const at = w.notices.length; await act(w); await w.go(); const got = w.notices.slice(at).filter((n) => n.kind === "failed"); if (!got.length) throw new Error("ไม่มีแถบล้มเหลว"); return got.map((n) => [!!n.load, shows(n), shows(n, null), shows(n, { ...late, late: undefined })]); }; const heard = [[false, true, true, true]];
  eq([await fails((w) => w.s.move("1", "b", 0)), await fails((w) => w.s.move("1", "b", 0), { old: true }), await fails((w) => w.s.move("1", "a", 1)), await fails((w) => w.s.archiveMany(["1", "2"]))], [heard, heard, heard, heard], "คำสั่งของผู้ใช้");
  const u = await start({ a: ["1"], b: [] }); u.s.move("1", "b", 0); await u.go(); u.cut = () => "500"; u.s.undo(u.notices[0].undo); await u.go(); eq([u.last().kind, shows(u.last())], ["failed", true], "ย้อน");
  eq(await fails(async (w) => { w.api.board = async () => { throw err(null); }; await w.s.load(); }), [[true, false, true, true]], "โหลดบอร์ด"); const net = await fails((w) => { w.api.board = async () => { throw err(null); }; w.s.move("1", "b", 0); }); eq(net, heard, "เน็ตหลุดตอนลาก (โหลดซ้ำเบื้องหลังไม่ขึ้นแถบ)");
  eq(nextBar({ id: 7, text: "ใหม่", sticky: true }, { kind: "undone" }, { text: "ใหม่" }, 9).id, 7, "ข้อความเดิม = แถบเดิม");
});
/** เซิร์ฟเวอร์ทำแล้วแต่คำตอบหายทุกครั้งในช่วง [a, b) ของคำสั่งนั้น */
const deaf = (w, box, name, a, b, on) => { let c = 0; const f = box[name]; box[name] = async (...x) => { const i = c++; if (i < a || i >= b) return f(...x); if (i === a) on?.(); await f(...x).catch(() => {}); throw err(null); }; };
await test("ก1 ออกจากจอทันทีหลังกดย้อน: ทางช้าทำต่อจนจบทุกการกระทำ (รหัสหมดอายุ · คำตอบหาย) · เหลือที่ทำไม่ได้/ตรวจไม่ได้ = จอถัดไปบอก · ไม่แตะจอที่ปิดแล้ว", async () => {
  const more = async (w) => { for (let i = 0; i < 8; i++) await w.go(); }; const leave = async (n, act, o = {}) => { const w = await start({ a: many(n), b: [], done: ["d1"] }, o); act(w.s); await w.go(); w.tick(400_000); o.before?.(w); w.s.undo(w.last().undo); w.s.setAlive(false); const seen = w.notices.length, epoch = w.s.data.epoch; await more(w); eq([w.notices.length, w.s.data.epoch], [seen, epoch], "จอปิดแล้ว"); return w; };
  const drop = await leave(60, (s) => s.archiveMany(many(60))); eq([drop.arch.size, drop.cols[0].cards.length, drop.late], [0, 60, []], "เก็บ 60"); const few = await leave(8, (s) => s.archiveMany(many(6))); eq([few.arch.size, few.cols[0].cards.map((k) => k.id)], [0, many(8)], "เก็บ 6 ลำดับเดิม"); const move = await leave(30, (s) => s.moveMany(many(30), "b")); eq([move.cols.map((c) => c.cards.length), move.late], [[30, 0, 1], []], "ย้าย 30"); const near = await leave(8, (s) => s.moveMany(many(5), "b")); eq(near.cols[0].cards.map((k) => k.id), many(8), "ย้าย 5 ลำดับเดิม"); const due = await leave(3, (s) => s.dueMany(many(3), "ใหม่", new Set(many(3)))); eq(due.cols[0].cards.map((k) => k.dueAt), [null, null, null], "วัน");
  const x = await start({ a: many(200), done: [] }); deaf(x, x.api.many, "archive", 1, 3, () => { x.s.undo(x.last().undo); x.s.setAlive(false); }); x.s.archiveMany(many(200)); await more(x); eq([x.arch.size, x.late], [0, []], "คำตอบหาย + ออก");
  const off = await leave(60, (s) => s.archiveMany(many(60)), { before: (w) => (w.api.board = async () => { throw err(null); }) }); eq(off.late.map((n) => [n.kind, n.left]), [["backLeft", 60]], "ตรวจไม่ได้"); const hard = await leave(2, (s) => s.moveMany(["c000", "d1"], "b")); eq([hard.late.map((n) => [n.left, n.kept]), hard.cols.map((c) => c.cards.length)], [[[1, 1]], [2, 1, 0]], "วันที่เสร็จ"); const no = await leave(30, (s) => s.archiveMany(many(30)), { before: (w) => { const { restore } = w.api.many; let i = 0; w.api.many.restore = async (...a) => { if (++i > 10) throw err(403, "forbidden"); return restore(...a); }; } }); eq([no.arch.size, no.late.map((n) => [n.kind, n.left])], [20, [["backLeft", 20]]], "เสียสิทธิ์");
});
await test("ก2 ใบที่คนอื่นย้าย/เก็บ/แก้ต่อแล้ว: ไม่ดึงกลับ และบอกจำนวน (ทางช้าพูดเหมือนทางรหัส) · ไปบอร์ดอื่นแล้ว · คอลัมน์เดิมถูกเก็บ · ใบที่คนอื่นเอากลับให้แล้ว = กลับแล้ว", async () => {
  const run = async (n, act, touch, tick = 400_000) => { const w = await start({ a: many(n), b: [], done: [] }); act(w.s); await w.go(); w.tick(tick); touch(w); await w.undo(); for (let i = 0; i < 4; i++) await w.go(); w.same(); const l = w.last(); return [w, [l.kind, l.left, l.moved, "again" in l]]; }; const take = (w, c, id) => w.cols[c].cards.splice(w.cols[c].cards.findIndex((k) => k.id === id), 1)[0];
  for (const n of [60, 5]) { const [w, got] = await run(n, (s) => s.moveMany(many(n), "b"), (z) => { z.cols[2].cards.push(take(z, 1, "c001")); take(z, 1, "c002"); }); eq([got, w.cols[2].cards.length, w.cols[0].cards.length], [["backLeft", 2, 2, false], 1, n - 2], `ย้าย ${n}`); }
  eq((await run(5, (s) => s.moveMany(many(5), "b"), (z) => z.cols[2].cards.push(take(z, 1, "c001")), 0))[1], ["backLeft", 1, 1, false], "ทางรหัส"); eq((await run(30, (s) => s.archiveMany(many(30)), (z) => z.arch.delete("c003")))[1], ["backLeft", 1, 1, false], "ไปบอร์ดอื่น"); eq((await run(5, (s) => s.archiveMany(many(5)), (z) => { z.cols[0].cards.push(z.arch.get("c003").card); z.arch.delete("c003"); }))[1], ["manyBack", undefined, undefined, false], "มีคนกู้ให้แล้ว"); eq((await run(5, (s) => s.archiveMany(many(5)), (z) => { z.cols[1].cards.push(z.arch.get("c003").card); z.arch.delete("c003"); }))[1], ["backLeft", 1, 1, false], "มีคนกู้แล้วย้ายต่อ");
  const [w, got] = await run(5, (s) => s.archiveMany(many(5)), (z) => { z.cols = z.cols.slice(1); }); eq([got, w.last().why, w.arch.size], [["backLeft", 5, undefined, false], "คอลัมน์เดิมถูกเก็บเข้าคลังแล้ว", 5], "คอลัมน์เดิม");
  const slow = await start({ a: many(100) }, { per: 6000 }); slow.s.archiveMany(many(100)); await slow.go(); eq([slow.last().slow, slow.last().tail], [50, true], "บอกก่อนกดว่าไปท้ายคอลัมน์"); const lab = await start({ a: many(100) }, { per: 6000 }); lab.s.labelMany(many(100), [{ id: "ด่วน", name: "ด่วน" }]); await lab.go(); eq([lab.last().slow, "tail" in lab.last()], [50, false], "ป้ายไม่ย้ายที่");
});
await test("ค2 คำตอบของชุดหนึ่งหาย (เซิร์ฟเวอร์ทำแล้ว): กดย้อนระหว่างค้าง หรือกดหลังจบ ก็กลับครบ ไม่บอกว่ากลับแล้วก่อนตรวจของจริง · ตรวจไม่ได้ (เน็ตหลุด) = บอกจำนวน มีปุ่มลองอีกครั้ง", async () => {
  const early = await start({ a: many(200), done: [] }); const before = early.real(); deaf(early, early.api.many, "archive", 1, 3, () => early.s.undo(early.last().undo)); early.s.archiveMany(many(200)); for (let i = 0; i < 4; i++) await early.go(); eq([early.arch.size, early.last().kind, early.notices.filter((n) => n.kind === "manyBack").length], [0, "manyBack", 1], "ระหว่างค้าง"); eq([early.notices.some((n) => n.step === "last"), early.notices.some((n) => n.step === "check")], [true, true], "บอกว่ารอ/ตรวจ"); early.same();
  const after = await start({ a: many(200), done: [] }); deaf(after, after.api.many, "archive", 1, 3); after.s.archiveMany(many(200)); await after.go(); eq([after.last().kind, after.arch.size], ["partly", 100], "จบแบบไม่ครบ"); await after.undo(); for (let i = 0; i < 4; i++) await after.go(); eq([after.arch.size, after.last().kind], [0, "manyBack"], "หลังจบ"); after.same();
  const first = await start({ a: many(200), done: [] }); deaf(first, first.api.many, "archive", 0, 2, () => first.s.undo(first.last().undo)); first.s.archiveMany(many(200)); for (let i = 0; i < 4; i++) await first.go(); eq([first.arch.size, first.last().kind], [0, "manyBack"], "ชุดแรกหาย ไม่มีรหัสเลย"); first.same();
  const cutTwice = await start({ a: many(6) }, { cut: (_, n) => (n === 1 ? "unknown" : n === 3 ? "500" : null) }); cutTwice.s.archiveMany(many(6)); await cutTwice.go(); eq([cutTwice.last().kind, cutTwice.last().n, cutTwice.arch.size], ["partly", 3, 3], "ไม่รู้ผลแล้วล้ม"); await cutTwice.undo(); await cutTwice.go(); eq([cutTwice.arch.size, cutTwice.last().kind], [0, "manyBack"], "ยังมีปุ่มย้อน"); cutTwice.same();
  const off = await start({ a: many(100), done: [] }); deaf(off, off.api.many, "archive", 1, 3); off.s.archiveMany(many(100)); await off.go(); const { board } = off.api; off.api.board = async () => { throw err(null); }; await off.undo(); const n = off.last(); eq([n.kind, n.left, !!n.again, off.arch.size], ["backLeft", 50, true, 50], "ตรวจไม่ได้"); off.api.board = board; await off.undo(n); for (let i = 0; i < 4; i++) await off.go(); eq([off.arch.size, off.last().kind], [0, "manyBack"], "ลองอีกครั้ง"); off.same(); void before;
});
await test("ค3 ย้อนสำเร็จแล้วแต่คำตอบหาย: ลองอีกครั้ง = คีย์เดิม ได้ผลเดิม บอกว่ากลับครบ · เซิร์ฟเวอร์จำคีย์ไม่ได้แล้ว (ตอบว่ารหัสถูกใช้) = ดูของจริงแล้วบอกว่ากลับครบเหมือนกัน", async () => {
  for (const forgets of [false, true]) { const w = await start({ a: many(100), done: [] }); const before = w.real(); w.s.archiveMany(many(100)); await w.go(); deaf(w, w.api, "undo", 0, 2); await w.undo(); const n = w.last(); eq([n.kind, !!n.again, w.arch.size], ["backLeft", true, 50], "หาย"); await w.s.load(true); if (forgets) { const { undo } = w.api; w.api.undo = (t2, key) => undo(t2, `ใหม่${key}`); } await w.undo(n); await w.go(); eq([w.last().kind, w.real() === before, w.log.filter((x) => x[0] === "restore").length], ["manyBack", true, 0], `ครบ ${forgets}`); if (!forgets) eq(new Set(w.log.filter((x) => x[0] === "undo").map((x) => x[1])).size, 2, "คีย์ละรหัส"); w.same(); }
});
await test("ไม่มีอะไรเปลี่ยน (ไม่มีรหัสย้อน) = ไม่มีปุ่มย้อน · ล้มทั้งชุด = บอกการกระทำกับจำนวน", async () => {
  const w = await start({ a: ["1", "2"], b: [] }); w.api.many.archive = async () => ({ skipped: ["1", "2"].map((id) => ({ id, reason: "การ์ดนี้อยู่ในคลังอยู่แล้ว" })), remaining: [], undoToken: null }); w.s.archiveMany(["1", "2"]); await w.go(); eq([w.last().kind, "undo" in w.last()], ["many", false], "ว่าง");
  const f = await start({ a: ["1", "2"], b: [] }, { cut: () => "500" }); f.s.moveMany(["1", "2"], "b"); await f.go(); eq([f.last().kind, f.last().many, f.last().error.status], ["failed", { what: "moved", n: 2 }, 500], "ล้ม"); f.same(); f.s.setAlive(false); f.s.setAlive(true);
});
await test("ล3 ออกจากจอแล้วล้มทั้งชุด: จอถัดไปได้การกระทำและจำนวน", async () => { const w = await start({ a: many(3) }, { cut: () => "500" }); w.s.archiveMany(many(3)); w.s.setAlive(false); await w.go(); eq(w.late.map((n) => [n.kind, n.many]), [["failed", { what: "dropped", n: 3 }]], "ส่งต่อ"); });
await test("สิทธิ์ล่วงหน้า: ปุ่มตาม bulkUpdate/bulkArchive · ไม่มีช่อง (รุ่นก่อน) = บทบาทบอร์ดเหมือนเดิม · เกินเพดานของแต่ละรุ่น = บอก ไม่ส่ง", async () => {
  const bulk = async (o) => (await start({ a: ["1"] }, o)).s.data.bulk; eq([await bulk({}), await bulk({ can: { ...NEW, bulkArchive: false } }), await bulk({ can: { ...NEW, bulkUpdate: false, bulkArchive: false } }), await bulk({ old: true })], [{ many: true, drop: true }, { many: true, drop: false }, { many: false, drop: false }, { many: true, drop: true }], "ปุ่ม");
  const w = await start({ a: many(201), b: [] }); eq([w.s.moveMany(many(201), "b"), w.last().kind, w.s.moveMany(many(200), "b")], [0, "tooMany", 200], "เพดานใหม่"); const o = await start({ a: many(51), b: [] }, { old: true }); eq([o.s.data.maxMany, o.s.moveMany(many(51), "b"), o.last().kind], [MAX_MANY, 0, "tooMany"], "เพดานเดิม");
});

// ───────── ถอยทางเดิม ─────────
await test("รุ่นก่อน: ไม่ส่งช่องใหม่เลย ทำทางเดิม (ชุดละ 25 · ย้อนการเก็บทีละใบ) ครบเหมือนเดิม", async () => {
  const w = await start({ a: many(30), done: [] }, { old: true }); eq(w.s.data.sets, false, "รุ่น"); w.s.archiveMany(many(30)); await w.go(); eq([w.names(), "tokens" in w.last().undo], ["archive,archive", false], "ขาไป"); await w.undo(); eq([w.log.filter((x) => x[0] === "restore").length, w.arch.size, w.last().kind], [30, 0, "manyBack"], "ย้อน"); w.same();
});
await test("เซิร์ฟเวอร์ถอยรุ่นขณะแอปเปิดค้าง (422): ไม่มีอะไรถูกเขียน การ์ดกลับที่เดิม สั่งใหม่ = ทางเดิม สำเร็จ", async () => {
  const w = await start({ a: ["1", "2"], b: [] }, { old: true }); w.api.board = async () => ({ name: "บ", role: "EDITOR", viewerCan: boardCanOf(NEW), columns: structuredClone(w.cols) }); await w.s.load(); eq(w.s.data.sets, true, "คิดว่าใหม่"); w.api.board = async () => ({ name: "บ", role: "EDITOR", columns: structuredClone(w.cols) }); w.s.moveMany(["1", "2"], "b"); await w.go(); eq([w.last().kind, w.last().error.status, w.cols[0].cards.length], ["failed", 422, 2], "ปฏิเสธ"); w.s.moveMany(["1", "2"], "b"); await w.go(); eq([w.last().kind, w.cols[1].cards.length], ["many", 2], "ทางเดิม"); w.same();
});

// ───────── ใบสะท้อน (ล1) · วันของงานเสร็จ (ล2) · ถามก่อน (ล4) ─────────
await test("ล1 ใบสะท้อนในชุดติดป้าย/มอบหมาย: ข้ามและบอกจำนวน ใบอื่นทำครบ ทั้งรุ่นใหม่ (การ์ดบอกเอง) และรุ่นก่อน (เทียบภาพรวม) · เลือกแต่ใบสะท้อน = บอก ไม่ส่ง", async () => {
  const L = [{ id: "ด่วน", name: "ด่วน" }], P = [{ userId: "u", name: "u" }]; const C = cols({ a: ["1", kcard("m", { mirror: true }), "2"], done: ["d"] }); eq([[...mirrorsIn(C, ["1", "m", "2"], null)], [...mirrorsIn(cols({ a: ["1", "m", kcard("x", { dueAt: "d" })], done: ["d"] }), ["1", "m", "x", "d"], new Set(["1"]))]], [["m"], ["m"]], "หา");
  const w = await world(C).open(); w.s.labelMany(["1", "m", "2"], L, new Set(["m"])); await w.go(); eq([w.last().kind, w.last().n, w.last().mirrors, w.find("1").labels, w.find("m").labels, w.log.length], ["many", 2, 1, ["ด่วน"], [], 1], "ป้าย"); w.s.assignMany(["1", "m"], P, { 1: [], m: [] }, new Set(["m"])); await w.go(); eq([w.last().n, w.last().mirrors], [1, 1], "คน"); w.s.labelMany(["m"], L, new Set(["m"])); eq([w.last(), w.log.length], [{ kind: "onlyMirrors", n: 1 }, 2], "ล้วน");
  const o = await world(cols({ a: ["1", "m"] }), { old: true }).open(); o.s.labelMany(["1", "m"], L, new Set(["m"])); await o.go(); eq([o.last().kind, o.last().n, o.last().mirrors], ["many", 1, 1], "รุ่นก่อน");
});
await test("ล2 ตั้งกำหนดส่งงานที่เสร็จแล้ว: รุ่นก่อนย้อนได้เมื่อรู้ว่าเป็นการ์ดจริง (มีวัน ป้าย หรือคน) · รุ่นใหม่ย้อนได้ทุกใบรวมใบสะท้อน", async () => {
  const C = cols({ a: ["1"], done: [kcard("d", { completedAt: OLD, dueAt: "เดิม" }), kcard("bare", { completedAt: OLD })] }); const known = knownDue(C, new Set(["1"])); eq([...known], ["1", "d"], "รู้"); const w = await world(C, { old: true }).open(); w.s.dueMany(["1", "d", "bare"], "ใหม่", known); await w.go(); eq(w.last().stuck, 1, "เหลือใบที่แยกไม่ได้"); await w.undo(); eq([w.find("1").dueAt, w.find("d").dueAt, w.find("bare").dueAt], [null, "เดิม", "ใหม่"], "ย้อน");
  const n = await world(C).open(); const before = n.real(); n.s.dueMany(["1", "d", "bare"], "ใหม่", known); await n.go(); eq(n.last().stuck, 0, "รุ่นใหม่"); await n.undo(); eq(n.real(), before, "ครบ");
});
await test("ล4 ย้ายเข้าคอลัมน์งานเสร็จ = ถามแบบเดียวกับทำเสร็จ พร้อมจำนวนที่ยังไม่เสร็จ · เข้าคอลัมน์อื่น/เสร็จหมดแล้ว = ไม่ถามเรื่องนี้", () => { const c = cols({ a: ["1", "2"], b: [], done: ["d"], done2: [] }); eq([becomesDone(c, ["1", "2", "d"], "done"), becomesDone(c, ["1"], "b"), becomesDone(c, ["d"], "done2")], [2, 0, 0], "จำนวน"); });

// ───────── ย้อนการย้ายใบเดียว ─────────
await test("บอร์ด: ย้ายใบเดียวออกจากคอลัมน์งานเสร็จแล้วย้อน = ใช้รหัส คืนลำดับและวันที่เสร็จเดิม · กดย้อนก่อนได้คำตอบก็ใช้รหัส · จัดลำดับในคอลัมน์เดิม = ทางเดิม · กดซ้ำไม่ส่งสองครั้ง", async () => {
  for (const early of [false, true]) { const w = await start({ a: ["1"], done: ["d1", "d2", "d3"] }); const before = w.real(); w.s.move("d2", "a", 0); if (!early) await w.go(); const { undo } = w.notices[0]; w.s.undo(undo); w.s.undo(undo); eq(w.s.data.columns[1].cards.map((k) => [k.id, k.completedAt]), ["d1", "d2", "d3"].map((x) => [x, OLD]), "จอทันที"); await w.go(); eq([w.names(), w.real() === before, w.last().kind], ["move,undo", true, "undone"], `${early}`); w.same(); }
  const r = await start({ a: ["1", "2"], done: [] }); r.s.move("1", "a", 1); await r.go(); r.s.undo(r.notices[0].undo); await r.go(); eq(r.names(), "move,move", "ลำดับ");
});
await test("บอร์ด: ย้อนใบเดียวไม่ได้ (มีคนแก้ต่อ/หมดอายุ) = เหตุของเซิร์ฟเวอร์ จอตามของจริง · ไม่มีรหัส = ย้ายกลับเอง · รุ่นก่อน = ทางเดิม", async () => {
  const w = await start({ a: ["1"], b: [] }); w.s.move("1", "b", 0); await w.go(); w.find("1").dueAt = "คนอื่น"; w.s.undo(w.notices[0].undo); await w.go(); eq([w.last().kind, w.last().error.code], ["failed", "state_conflict"], "409"); w.same(); const n = await start({ a: ["1"], b: [] }); const mv = n.api.move; n.api.move = async (...x) => ({ ...(await mv(...x)), undoToken: null }); n.s.move("1", "b", 0); await n.go(); n.s.undo(n.notices[0].undo); await n.go(); eq([n.names(), n.cols[0].cards.length], ["move,move", 1], "ไม่มีรหัส"); n.same();
  const o = await start({ a: ["1"], done: ["d"] }, { old: true }); o.s.move("d", "a", 0); await o.go(); o.s.undo(o.notices[0].undo); await o.go(); eq([o.names(), o.reads], ["move,move", 1], "รุ่นก่อน (ไม่โหลดเพิ่ม)");
});
await test("จอการ์ด: ย้ายแล้วย้อนด้วยรหัส วันที่เสร็จเดิมกลับมา · รุ่นก่อน = ย้ายกลับเอง", async () => {
  const run = async (modern) => { const sent = []; const c = { ...kcard("d", { completedAt: OLD }) }; const card = { ...cardOf("d", { title: "d", board: { id: "b", name: "B" }, column: { id: "done" }, completedAt: OLD, assignees: [], labels: [], role: "EDITOR", viewerCan: { update: true, move: true, complete: true, archive: true, restore: false, comment: true, assign: true, label: true }, isMirror: false, contentVersion: "v" }, { description: null, dueAt: null, status: "ACTIVE", checklists: [], comments: [], attachments: [], mirror: { isMirror: false }, contentVersion: "v" }) }; const notices = [];
    const s = new CardStore({ api: { open: async () => ({ card, board: { name: "B", role: "EDITOR", viewerCan: modern ? boardCanOf(NEW) : null, columns: cols({ a: [], done: [c] }) } }), move: async (to, a, key) => (sent.push(["move", to]), { columnId: to, completedAt: to === "done" ? "วันนี้" : null, ...(modern ? { undoToken: "tk" } : {}) }), undoToken: async (t2) => (sent.push(["undo", t2]), { ok: true }) }, newKey: () => "k", nowMs: () => NOW, sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: () => {}, onWritten: () => {} });
    await s.load(); s.move("a"); await flush(); const { undo } = notices[0]; s.undo(undo); const now = [s.data.card.columnId, s.data.card.completedAt]; await flush(); return [sent, now]; };
  eq(await run(true), [[["move", "a"], ["undo", "tk"]], ["done", OLD]], "ใหม่"); const o = await run(false); eq(o, [[["move", "a"], ["move", "done"]], ["done", new Date(NOW).toISOString()]], "เก่า");
});

// ───────── ตัวเลขสองทาง ─────────
await test("สรุป: ช่องใหม่ของเซิร์ฟเวอร์กับที่จอคิดเองให้ตัวเลขชุดเดียวกัน · รุ่นก่อน (ไม่มีช่อง) = null ให้จอคิดเอง", () => {
  const D1 = (s) => new Date(`${s}+07:00`).toISOString(); const C = cols({ a: [kcard("1", { dueAt: D1("2024-12-20T08:00:00"), assigneeUserId: "u" }), kcard("2")], b: [kcard("3", { dueAt: D1("2024-12-30T08:00:00") })], done: [kcard("4", { completedAt: D1("2024-12-23T10:00:00") }), kcard("5", { completedAt: D1("2024-12-11T10:00:00") }), kcard("6", { completedAt: D1("2024-12-10T10:00:00") })] }); const open = C.flatMap((c) => c.cards.filter((k) => !k.completedAt).map((k) => ({ id: k.id, columnId: c.id, dueAt: k.dueAt, owned: !!k.assigneeUserId })));
  const weeks = ["2024-11-04", "2024-11-11", "2024-11-18", "2024-11-25", "2024-12-02", "2024-12-09", "2024-12-16", "2024-12-23"].map((weekStart, i) => ({ weekStart, created: 0, completed: [0, 0, 0, 0, 0, 2, 0, 1][i] })); const r = { openCount: 3, overdueCount: 1, unassignedOpenCount: 2, columns: C.map((c) => ({ id: c.id, name: c.name, isDoneColumn: c.isDoneColumn, cardCount: 9, openCount: c.cards.filter((k) => !k.completedAt).length })), throughput: weeks };
  eq(summaryOf(r, "th"), summarize(C, open, NOW, "th"), "เท่ากัน"); eq(summaryOf({ ...r, openCount: undefined }, "th"), null, "รุ่นก่อน");
});
await test("ภาพรวม: ยอดหลังกรองของเซิร์ฟเวอร์กับที่นับจากกลุ่มเท่ากัน · มีช่องใหม่ = ใช้ช่องใหม่", async () => {
  const page = { rows: [], total: 9, boards: [], groups: [{ key: "overdue", rowIds: ["1", "2"] }, { key: "today", rowIds: ["3"] }] }; const n = async (x) => { const d = await runOverview([{ id: "s" }], OV_ALL, async () => overviewOf({ ...page, ...x })); return [d.open, d.late, d.today]; }; eq([await n({}), await n({ filteredTotals: { open: 9, overdue: 2, dueToday: 1, dueWeek: 0 } }), await n({ filteredTotals: { open: 8, overdue: 4, dueToday: 5, dueWeek: 0 } })], [[9, 2, 1], [9, 2, 1], [8, 4, 5]], "ยอด");
});
await test("asBefore: ชื่อที่คนอื่นเพิ่งแก้ไม่ถูกทับ · คอลัมน์เดิมไม่อยู่ = ไม่แตะ", () => { const c = cols({ a: ["2"], b: [kcard("1", { title: "ใหม่", dueAt: "x" })] }); const p = { columnId: "a", index: 0, nextId: "2", prevId: null, card: kcard("1", { labels: ["ป"] }) }; const r = asBefore(c, p); eq([r[0].cards.map((k) => k.id), r[0].cards[0].title, r[0].cards[0].labels, r[0].cards[0].dueAt, r[1].cards.length], [["1", "2"], "ใหม่", ["ป"], null, 0], "กลับ"); eq(asBefore(c.slice(1), p)[0].cards.length, 1, "ไม่มีคอลัมน์"); });

// ───────── คำขอจริงกับทะเบียน ─────────
const asked = []; let answer = () => ({ data: { skipped: [] } });
globalThis.fetch = async (url, o) => { const u = new URL(url); const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), body: o.body ? JSON.parse(o.body) : {}, h: o.headers }; asked.push(q); const a = answer(q); return { ok: !a.status, status: a.status ?? 200, headers: new Headers(), json: async () => a }; };
const scope = { tenantId: "t", systemId: "s" };
await test(`ทะเบียนรุ่น ${gen}: ช่อง skipProblems ส่งเฉพาะเมื่อขอ และรุ่น K3f รับ/รุ่นก่อนปฏิเสธ (จึงห้ามลองส่ง) · undo · boards.summary อยู่ในประตูแอป`, async () => {
  const w = manyApi(() => scope, "b"); const check = async (id, run) => { asked.length = 0; await run(); const q = asked[0], op = KANBAN_OPS.find((o) => o.id === id); const { confirm, ...body } = q.body; eq([op.method === q.m, new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path), !!KANBAN_APP_ACCESS.open[id]], [true, true, true], id); return op.input ? op.input.safeParse(op.kind === "danger" ? body : q.body).success : true; };
  eq([await check("cards.bulk", () => w.change(["1"], { dueAt: null }, "k", false)), await check("cards.bulkArchive", () => w.archive(["1"], "k", false)), await check("undo", () => undoSet(scope, "tk", "k"))], [true, true, true], "ช่องเดิม"); eq([await check("cards.bulk", () => w.change(["1"], { toColumnId: "c" }, "k", true)), await check("cards.bulkArchive", () => w.archive(["1"], "k", true))], [F, F], "ช่องใหม่");
  answer = () => ({ data: { overdueCount: 0, columns: [] } }); eq([await check("boards.summary", () => readSummary(scope, "b")), await readSummary(scope, "b")], [true, null], "สรุปรุ่นก่อน"); const card = { id: "1", columnId: "a", title: "x", description: "ลับ", dueAt: null, completedAt: null, labels: [], assigneeUserId: null }; answer = () => ({ data: { id: "b", name: "B", role: "EDITOR", starred: false, viewerCan: NEW, columns: [{ id: "a", name: "A", isDoneColumn: false, cards: [{ ...card, isMirror: true }, { ...card, id: "2", isMirror: false }] }] } }); const b = await kanbanApi.board(scope, "b"); eq([b.columns[0].cards.map((k) => k.mirror ?? null), "description" in b.columns[0].cards[0], b.viewerCan.bulkArchive], [[true, null], false, true], "บอร์ด");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k6b-logic", server: gen, total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
