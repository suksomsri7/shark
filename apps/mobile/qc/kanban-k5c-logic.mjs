// ข้อสอบตรรกะล้วนของใบ K5c: ค้นหน่วง/ผลเก่าไม่ทับ · ตัวกรอง · เมนูบอร์ด+คอลัมน์ · สำเนา/ติดตาม · คลังเก็บ · สิทธิ์ · คำขอจริงของ api.ts เทียบทะเบียน op ทั้งสองรุ่น
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k5c-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   SERVER_ROOT = รากโค้ดเซิร์ฟเวอร์อีกรุ่น (ปริยาย = รีโปนี้) — อ่านทะเบียน/schema/ตารางประตูแอปอย่างเดียว ไม่แตะฐานข้อมูล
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
const dir = mkdtempSync(join(tmpdir(), "k5c-"));
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["lookup", "search", "archiveStore", "boardStore", "cardStore", "wire", "net", "model", "api"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const M = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { Lookup, NO_FILTER, isBlank, queriesOf, sortHits, runSearch, mergeLabels, ArchiveStore, BoardStore, CardStore, placeColumn, withDeadline, cardOf, archiveOf, manageApi, archiveApi, cardWrites, kanbanApi } = M;
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
const gen = KANBAN_OPS.some((o) => o.id === "cards.reopen") ? "new" : "old";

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

// ───────── ถามซ้ำ ─────────
function lookRig() {
  const timers = [], runs = [], states = [];
  const look = new Lookup({
    after: (ms, fn) => { const x = { ms, fn, on: true }; timers.push(x); return () => (x.on = false); },
    run: (q, signal) => new Promise((ok, no) => runs.push({ q, signal, ok, no })),
    onState: (s) => states.push(s),
  });
  return { look, timers, runs, tick: async () => { for (const x of timers.splice(0)) if (x.on) x.fn(); await flush(); }, st: () => look.state };
}
await test("พิมพ์รัว: รอหยุดพิมพ์ก่อน ส่งครั้งเดียวด้วยคำสุดท้าย", async () => {
  const r = lookRig(); for (const q of ["ถ", "ถั", "ถัง"]) r.look.ask(q, 350);
  eq([r.runs.length, r.timers.filter((x) => x.on).length, r.st().busy], [0, 1, true], "ยังไม่ส่ง"); await r.tick(); eq(r.runs.map((x) => x.q), ["ถัง"], "ส่ง");
});
await test("ถามใหม่ = ยกเลิกคำขอเก่าทันที · คำตอบเก่ามาทีหลัง (สำเร็จหรือล้ม) ไม่ทับ ไม่ขึ้นข้อผิดพลาด", async () => {
  const r = lookRig(); r.look.ask("ก"); await flush(); r.look.ask("ข"); await flush(); r.look.ask("ค"); await flush();
  eq(r.runs.map((x) => x.signal.aborted), [true, true, false], "ยกเลิก");
  r.runs[2].ok("Rค"); await flush(); r.runs[0].ok("Rก"); r.runs[1].no(new Error("aborted")); await flush();
  eq([r.st().q, r.st().result, r.st().error, r.st().busy], ["ค", "Rค", null, false], "ผล");
});
await test("พิมพ์คำใหม่ระหว่างรอ: ผลเดิมยังอยู่บนจอ · ผลเก่าที่มาระหว่างหน่วงก็ไม่ทับ · ล้างช่อง = ล้างผล และคำตอบที่ค้างไม่โผล่", async () => {
  const r = lookRig(); r.look.ask("ก"); await flush(); r.runs[0].ok("Rก"); await flush();
  r.look.ask("กข"); await flush(); r.look.ask("กขค", 350); eq([r.st().result, r.st().busy], ["Rก", true], "ค้างผลเดิม");
  r.runs[1].ok("Rกข"); await flush(); eq(r.st().result, "Rก", "ระหว่างหน่วง"); await r.tick(); r.look.clear(); r.runs[2].ok("Rกขค"); await flush();
  eq([r.st().q, r.st().result], [null, null], "ล้าง");
});
await test("ล้ม: คำถามใหม่ล้ม = ล้างผลของคำถามเก่า + ข้อผิดพลาด · โหลดซ้ำเงียบล้ม = ผลเดิมอยู่ต่อ", async () => {
  const r = lookRig(); r.look.ask("ก"); await flush(); r.runs[0].ok("Rก"); await flush();
  void r.look.again(); await flush(); r.runs[1].no(new Error("net")); await flush(); eq([r.st().result, r.st().error], ["Rก", null], "เงียบ");
  r.look.ask("ข"); await flush(); r.runs[2].no(err(500)); await flush(); eq([r.st().result, r.st().error.status], [null, 500], "คำถามใหม่");
});
await test("คำขอที่ถูกยกเลิก: fetch จริงถูกตัดด้วย (signal) และไม่ค้างเวลา", async () => {
  const stop = new AbortController(); let inner; const p = withDeadline(60_000, (s) => { inner = s; return new Promise(() => {}); }, stop.signal).catch((e) => e.message);
  stop.abort(); eq([await p, inner.aborted], ["stopped", true], "ตัด"); const done = new AbortController(); done.abort(); let ran = false; await withDeadline(1000, async () => (ran = true), done.signal).catch(() => {}); eq(ran, false, "ยกเลิกก่อนเริ่ม = ไม่ส่ง");
});

// ───────── ตัวกรอง ─────────
const hit = (id, o = {}) => ({ id, title: id, boardId: "b", boardName: "B", columnName: "C", dueAt: null, completedAt: null, ...o });
await test("ตัวกรอง → คำขอ: ว่าง = ไม่ถาม · ของฉัน/คน/ป้าย/สถานะ · สัปดาห์นี้ = วันนี้ + ที่เหลือของสัปดาห์", () => {
  eq([isBlank(NO_FILTER), isBlank({ ...NO_FILTER, q: "  " }), isBlank({ ...NO_FILTER, open: true })], [true, true, false], "ว่าง");
  eq(queriesOf({ q: " ถัง ", who: "me", due: null, open: true, label: "ด่วน" }), [{ take: "100", q: "ถัง", assignee: "me", label: "ด่วน", status: "open" }], "ครบช่อง");
  eq(queriesOf({ ...NO_FILTER, who: { userId: "u9", name: "x" }, due: "overdue" }), [{ take: "100", assignee: "u9", due: "overdue" }], "คน");
  eq(queriesOf({ ...NO_FILTER, due: "week" }).map((q) => q.due), ["today", "week"], "สัปดาห์");
});
await test(`คำขอค้นทุกแบบผ่าน schema ตัวจริง (รุ่น ${gen})`, () => {
  const { input } = KANBAN_OPS.find((o) => o.id === "search");
  for (const f of [{ q: "x".repeat(500) }, { who: "me", due: "week" }, { due: "overdue", open: true, label: "ก" }]) for (const q of queriesOf({ ...NO_FILTER, ...f })) eq(input.safeParse(q).success, true, JSON.stringify(f));
});
await test("เรียงผล: ค้างก่อนเสร็จ ใกล้กำหนดก่อน ไม่กำหนดท้าย · ใบซ้ำข้ามช่วงเหลือใบเดียว", () => {
  eq(sortHits([hit("none"), hit("done", { dueAt: "2026-01-01T00:00:00Z", completedAt: "2026-01-02T00:00:00Z" }), hit("late", { dueAt: "2026-02-02T00:00:00Z" }), hit("soon", { dueAt: "2026-02-01T00:00:00Z" }), hit("soon")]).map((x) => x.id), ["soon", "late", "none", "done"], "ลำดับ");
});
await test("หลายระบบ: ระบบที่เข้าไม่ได้ข้ามไป · ระบบเดียว 403 = ข้อผิดพลาด · 500 ไม่ถูกกลืน · ยอดรวมบวกกัน", async () => {
  const get = async (sys) => { if (sys === "x") throw err(403); if (sys === "e") throw err(500); return { items: [hit(sys)], total: 7 }; };
  const r = await runSearch([{ id: "a" }, { id: "x" }, { id: "c" }], { ...NO_FILTER, q: "q" }, get); eq([r.hits.map((h) => [h.id, h.systemId]), r.total], [[["a", "a"], ["c", "c"]], 14], "ข้าม");
  for (const [s, st] of [[["x"], 403], [["a", "e"], 500]]) eq(await runSearch(s.map((id) => ({ id })), { ...NO_FILTER, q: "q" }, get).catch((e) => e.status), st, s.join());
});
await test("ป้ายชื่อเดียวกันหลายบอร์ด = ตัวเลือกเดียว", () => eq(mergeLabels([[{ id: 1, name: "ข" }], [{ id: 2, name: "ก" }, { id: 3, name: "ข" }]]).map((l) => l.id), [2, 1], "รวม"));

// ───────── เมนูบอร์ด/คอลัมน์ ─────────
const kcard = (id) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null });
const board = (o, extra = {}) => ({ name: "บอร์ด", role: "ADMIN", columns: Object.entries(o).map(([id, ks]) => ({ id, name: id, isDoneColumn: false, cards: ks.map(kcard) })), ...extra });
async function boardRig(b) {
  const w = wires(["board", "move", "create"]);
  const m = wires(["rename", "archive", "flag", "addColumn", "renameColumn", "moveColumn", "archiveColumn", "restoreColumn"]);
  const notices = [], sleeps = []; let k = 0;
  const s = new BoardStore({ api: { ...w.api, manage: m.api }, newKey: () => `key${++k}`, nowMs: () => 0, sleep: (ms) => new Promise((ok) => sleeps.push({ ms, ok })), onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: () => {} });
  void s.load(); await flush(); await w.ok("board", b);
  return { s, w, m, notices, cols: () => s.data.columns.map((c) => c.id).join(""), kinds: () => notices.map((n) => n.kind).join(",") };
}
await test("สิทธิ์เมนู: ผู้ดู = ไม่มีเลย · ผู้แก้ไข = คอลัมน์ (ไม่มีเก็บ) · ผู้ดูแล = ครบ · ผู้ดูยิงตรงก็ไม่ส่ง", async () => {
  const want = { VIEWER: [false, false, false, false], EDITOR: [true, false, false, false], ADMIN: [true, true, true, true], ODD: [false, false, false, false] };
  for (const [role, w] of Object.entries(want)) { const r = await boardRig(board({ A: [], B: [] }, { role })); const { columns, dropColumn, rename, archive } = r.s.data.manage; eq([columns, dropColumn, rename, archive], w, role); }
  const v = await boardRig(board({ A: [], B: [] }, { role: "VIEWER" })); v.s.moveColumn("A", 1); v.s.archiveColumn("A"); await v.s.rename("x", "k"); await v.s.addColumn("x", "k"); eq([await v.s.archive("k"), v.m.waiting(), v.cols()], [false, "", "AB"], "ไม่ส่ง");
});
await test("เลื่อนคอลัมน์: ขึ้นจอทันที ส่งเพื่อนบ้านถูกข้าง · ขอบบอร์ดไม่ส่ง · ล้ม = กลับที่เดิม บอก และโหลดใหม่", async () => {
  const r = await boardRig(board({ A: ["a"], B: [], C: [] }));
  eq([r.s.moveColumn("A", -1), r.s.moveColumn("C", 1), r.m.waiting()], [-1, -1, ""], "ขอบ");
  eq([r.s.moveColumn("A", 1), r.cols()], [1, "BAC"], "ขวา"); await flush(); eq((await r.m.ok("moveColumn", { placedAt: "between" })).args.slice(0, 2), ["A", { afterColumnId: "B" }], "คำสั่ง"); eq([r.cols(), r.w.waiting()], ["BAC", ""], "ยืนยัน");
  eq(r.s.moveColumn("C", -1), 1, "ซ้าย"); await flush(); eq((await r.m.no("moveColumn", err(500))).args[1], { beforeColumnId: "A" }, "คำสั่งซ้าย"); eq([r.cols(), r.kinds(), r.w.waiting()], ["BAC", "failed", "board"], "ถอย");
});
await test("เลื่อนคอลัมน์คาบเกี่ยวกับย้ายการ์ดและผลโหลดเก่า: ส่งทีละคำสั่ง ของเก่าไม่ทับ", async () => {
  const b = board({ A: ["a"], B: [] }); const r = await boardRig(b); void r.s.load(); await flush();
  r.s.move("a", "B", 0); r.s.moveColumn("A", 1); await flush(); eq([r.m.waiting(), r.cols()], ["", "BA"], "รอคิว");
  await r.w.ok("move", { placedAt: "end" }); eq(r.m.waiting(), "moveColumn", "ต่อคิว"); await r.w.ok("board", b); eq(r.cols(), "BA", "ของเก่า"); await r.m.ok("moveColumn", { placedAt: "between" });
  eq([r.cols(), r.s.data.columns.map((c) => c.cards.length), r.w.waiting()], ["BA", [1, 0], "board"], "จบแล้วโหลดจริง");
});
await test("เก็บคอลัมน์: มีการ์ด/เหลือคอลัมน์เดียว = ไม่ส่ง · เก็บแล้วย้อน = กู้ + เลื่อนกลับที่เดิม · กดย้อนซ้ำไม่ส่งสองครั้ง", async () => {
  const r = await boardRig(board({ A: ["a"], B: [], C: [] })); r.s.archiveColumn("A"); const one = await boardRig(board({ Z: [] })); one.s.archiveColumn("Z"); eq([r.m.waiting(), one.m.waiting()], ["", ""], "ไม่ส่ง");
  r.s.archiveColumn("B"); await flush(); eq(r.cols(), "AC", "หาย"); await r.m.ok("archiveColumn");
  const { undo } = r.notices[0]; r.s.undo(undo); r.s.undo(undo); await flush(); eq([r.cols(), r.kinds()], ["ABC", "columnGone,columnBack"], "กลับ");
  await r.m.ok("restoreColumn"); eq((await r.m.ok("moveColumn", { placedAt: "between" })).args.slice(0, 2), ["B", { beforeColumnId: "C" }], "ที่เดิม"); eq([r.cols(), r.m.sent("restoreColumn").length], ["ABC", 1], "ครั้งเดียว");
});
await test("เก็บคอลัมน์ถูกปฏิเสธเพราะมีคนเพิ่งใส่การ์ด: คอลัมน์กลับมา บอกเหตุ", async () => {
  const r = await boardRig(board({ A: [], B: [] })); r.s.archiveColumn("A"); await flush(); await r.m.no("archiveColumn", err(409, "state_conflict")); eq([r.cols(), r.kinds()], ["AB", "columnGone,failed"], "ผล");
});
await test("เพิ่ม/เปลี่ยนชื่อ: ขึ้นจอเมื่อสำเร็จ · ล้ม = โยนให้แผ่น จอไม่เปลี่ยน · โหลดเก่าคาบเกี่ยวไม่ทำให้คอลัมน์ใหม่หาย", async () => {
  const r = await boardRig(board({ A: [] })); void r.s.load(); await flush();
  const p = r.s.addColumn("ใหม่", "k1"); await flush(); await r.m.ok("addColumn", { id: "N", name: "ใหม่" }); eq([await p, r.cols()], [1, "AN"], "เพิ่ม"); await r.w.ok("board", board({ A: [] })); eq(r.cols(), "AN", "ของเก่า");
  const q = r.s.renameColumn("A", "ก", "k2").catch((e) => e.status); await flush(); await r.m.no("renameColumn", err(500)); eq([await q, r.s.data.columns[0].name], [500, "A"], "ล้ม");
  const o = r.s.renameColumn("A", "ก", "k3"); await flush(); await r.m.ok("renameColumn"); await o; const n = r.s.rename("ชื่อใหม่", "k4"); await flush(); await r.m.ok("rename"); await n; eq([r.s.data.columns[0].name, r.s.data.name, r.kinds()], ["ก", "ชื่อใหม่", "columnAdded,renamed,renamed"], "ชื่อ");
});
await test("ขาดสิทธิ์รายข้อ = ปิดข้อนั้นข้อเดียว บอกครั้งเดียว โหลดใหม่ยังปิด · 403 ยศบอร์ด = ปิดทั้งเมนูและการ์ด", async () => {
  const r = await boardRig(board({ A: [], B: [] })); const p = r.s.rename("x", "k").catch(() => {}); await flush(); await r.m.no("rename", err(403, "scope_missing")); await p;
  await r.w.ok("board", board({ A: [], B: [] })); eq([r.s.data.manage, r.s.data.can, r.kinds()], [{ columns: true, dropColumn: true, rename: false, archive: true }, { move: true, create: true }, "denied"], "ข้อเดียว");
  r.s.moveColumn("A", 1); await flush(); await r.m.no("moveColumn", err(403, "forbidden")); eq([r.s.data.manage, r.s.data.can, r.cols()], [{ columns: false, dropColumn: false, rename: false, archive: false }, { move: false, create: false }, "AB"], "ทั้งหมด");
});
await test("เก็บบอร์ด: สำเร็จ = จอต้องออก · ล้ม = โยนให้แผ่น", async () => {
  const r = await boardRig(board({ A: [] })); const p = r.s.archive("k1").catch((e) => e.status); await flush(); await r.m.no("archive", err(500)); eq(await p, 500, "ล้ม"); const q = r.s.archive("k2"); await flush(); await r.m.ok("archive"); eq(await q, true, "สำเร็จ");
});
await test("ดาว: ไม่รู้ = ไม่แสดงแถว · แตะรัว = ค่าสุดท้ายชนะ ส่งตามลำดับ · อ่านคาบเกี่ยวการแตะไม่ทับ · ล้ม = กลับ", async () => {
  const r = await boardRig(board({ A: [] })); eq([r.s.data.starred, r.s.data.watching], [null, null], "ไม่รู้"); r.s.setFlag("starred", true); eq(r.m.waiting(), "", "ไม่ส่ง");
  await r.s.learnStar(async () => false); let late; const slow = r.s.learnStar(() => new Promise((ok) => (late = ok)));
  for (const on of [true, false, true]) r.s.setFlag("starred", on); await flush(); eq([r.s.data.starred, r.m.waiting()], [true, "flag"], "ทีละคำสั่ง");
  for (let i = 0; i < 3; i++) await r.m.ok("flag"); late(false); await slow; eq([r.m.sent("flag").map((c) => c.args[1]), r.s.data.starred], [[true, false, true], true], "ลำดับ");
  r.s.setFlag("starred", false); await flush(); await r.m.no("flag", err(500)); eq([r.s.data.starred, r.notices.at(-1).kind], [true, "failed"], "ล้ม"); await r.s.learnStar(async () => { throw err(500); }); eq(r.s.data.starred, true, "อ่านล้ม");
});
await test("รับแจ้งเตือนบอร์ด: แถวขึ้นเมื่อ boards.get บอก `watching` เท่านั้น (สองรุ่นวันนี้ยังไม่บอก)", async () => {
  const r = await boardRig(board({ A: [] }, { watching: false })); eq(r.s.data.watching, false, "รู้"); void r.s.load(); await flush(); r.s.setFlag("watching", true); await flush(); await r.m.ok("flag"); await r.w.ok("board", board({ A: [] }, { watching: false })); eq([r.s.data.watching, r.m.sent("flag")[0].args.slice(0, 2)], [true, ["watching", true]], "ผลโหลดเก่าไม่ทับ");
});
await test("วางคอลัมน์: เพื่อนบ้านหาย = ท้ายบอร์ด (กติกา moveColumn ของเซิร์ฟเวอร์)", () => {
  const l = board({ A: [], B: [], C: [] }).columns, ids = (x) => x.map((c) => c.id).join(""); eq([ids(placeColumn(l, l[0], { beforeColumnId: "C" })), ids(placeColumn(l, l[0], { afterColumnId: "?" })), ids(placeColumn(l, l[2], { beforeColumnId: "A" }))], ["BAC", "BCA", "CAB"], "ลำดับ");
});

// ───────── การ์ด: สำเนา ติดตาม เมนู ─────────
const FULL = { title: "T", board: { id: "b", name: "B" }, column: { id: "A" }, completedAt: null, assignees: [], labels: [] };
const BACK = { description: null, dueAt: null, status: "ACTIVE", checklists: [], comments: [], attachments: [], mirror: { isMirror: false }, watching: false };
async function cardRig({ back = {}, role = "EDITOR", board: bx = {}, info = {} } = {}) {
  const w = wires(["open", "move", "complete", "reopen", "update", "setDue", "setPeople", "setLabels", "archive", "restore", "addChecklist", "addStep", "tickStep", "dropStep", "comment", "duplicate", "dropCopy", "watch"]);
  const notices = [], written = []; let k = 0;
  const s = new CardStore({ api: w.api, newKey: () => `key${++k}`, nowMs: () => 0, sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: () => {}, onWritten: (b) => written.push(b) });
  const p = { card: { ...cardOf("c", FULL, { ...BACK, ...back }), ...info }, board: { ...board({ A: ["c", "d"] }, { role }), ...bx } };
  void s.load(); await flush(); await w.ok("open", p);
  return { ...w, s, p, notices, written, can: () => s.data.can, kinds: () => notices.map((n) => n.kind).join(",") };
}
await test("เมนูการ์ด: ผู้ดู = เหลือติดตาม · ไม่รู้สถานะติดตาม (คำตอบไม่มีช่อง) = ไม่มีเมนู · ในคลัง = ไม่มี · ใบสะท้อน = ไม่มีทำสำเนา · บอร์ดบอกสร้างไม่ได้ = ไม่มีทำสำเนา", async () => {
  const f = (c) => [c.menu, c.move, c.steps, c.watch, c.copy, c.archive];
  eq(f((await cardRig()).can()), [true, true, true, true, true, true], "ผู้แก้ไข"); eq(f((await cardRig({ role: "VIEWER" })).can()), [true, false, false, true, false, false], "ผู้ดู");
  eq(f((await cardRig({ role: "VIEWER", back: { watching: undefined } })).can()), [false, false, false, false, false, false], "ไม่รู้"); eq(f((await cardRig({ back: { status: "ARCHIVED" } })).can()), [false, false, false, false, false, false], "คลัง");
  eq((await cardRig({ back: { mirror: { isMirror: true } } })).can().copy, false, "สะท้อน"); eq((await cardRig({ board: { viewerCan: { moveCard: true, createCard: false } } })).can().copy, false, "บอร์ด");
});
await test("ทำสำเนา: กดรัวระหว่างรอ = ใบเดียว · บอกเมื่อสำเร็จ โหลดใหม่ · ย้อน = เก็บสำเนา (ไม่ใช่ใบที่เปิด)", async () => {
  const r = await cardRig(); r.s.duplicate(); r.s.duplicate(); await flush(); eq([r.sent("duplicate").length, r.kinds()], [1, ""], "ครั้งเดียว"); await r.ok("duplicate", { id: "c2" }); eq([r.kinds(), r.waiting(), r.written.length], ["copied", "open", 1], "สำเร็จ"); await r.ok("open", r.p);
  r.s.undo(r.notices[0].undo); await flush(); eq((await r.ok("dropCopy")).args[0], "c2", "ใบไหน"); eq([r.s.data.card.archived, r.kinds(), r.sent("archive").length], [false, "copied,copyGone", 0], "ใบที่เปิดไม่ถูกเก็บ");
});
await test("ทำสำเนาล้ม/403: บอกเหตุ กดใหม่ได้ · ขาดสิทธิ์ = แถวหาย อย่างอื่นยังทำได้ · ไม่มีสิทธิ์เก็บ = ไม่มีปุ่มย้อน", async () => {
  const r = await cardRig(); r.s.duplicate(); await flush(); await r.no("duplicate", err(500)); await r.ok("open", r.p); r.s.duplicate(); await flush(); await r.no("duplicate", err(403, "scope_missing")); eq([r.kinds(), r.can().copy, r.can().edit], ["failed,denied", false, true], "ผล");
  const q = await cardRig({ info: { viewer: { update: true, move: true, complete: true, archive: false, restore: false, comment: true, assign: true, label: true } } }); q.s.duplicate(); await flush(); await q.ok("duplicate", { id: "x" }); eq(q.notices, [{ kind: "copied" }], "ไม่มีย้อน");
});
await test("ติดตาม: ขึ้นจอทันที · ผู้ดูทำได้ · ล้ม = กลับ · ไม่ทำให้บอร์ดโหลดใหม่", async () => {
  const r = await cardRig({ role: "VIEWER" }); r.s.watch(true); await flush(); eq([r.s.data.card.watching, r.sent("watch")[0].args[0]], [true, true], "ทันที"); await r.no("watch", err(500)); eq([r.s.data.card.watching, r.kinds()], [false, "watching,failed"], "ล้ม"); r.s.watch(true); await flush(); await r.ok("watch"); eq(r.written, [], "เงียบ");
});

// ───────── คลังเก็บ ─────────
const ROWS = () => ({ cards: [{ id: "1", title: "ก", at: null, by: null, column: "A" }, { id: "2", title: "ข", at: null, by: null, column: "A" }], columns: [{ id: "k", name: "K", at: null, cards: 0 }] });
async function archRig(b = board({ A: [] })) {
  const w = wires(["board", "list", "restoreCard", "restoreColumn"]); const notices = [], written = [], timers = []; let k = 0;
  const s = new ArchiveStore({ api: w.api, newKey: () => `key${++k}`, sleep: async () => {}, after: (ms, fn) => { const x = { fn, on: true }; timers.push(x); return () => (x.on = false); }, onData: () => {}, onNotice: (n) => notices.push(n), onWritten: () => written.push(1) });
  void s.load(); await flush(); if (b) await w.ok("board", b); await w.ok("list", ROWS());
  return { ...w, s, notices, written, tick: async () => { for (const x of timers.splice(0)) if (x.on) x.fn(); await flush(); }, ids: () => s.data.rows?.cards.map((x) => x.id).join(""), kinds: () => notices.map((n) => n.kind).join(",") };
}
await test("คลัง สิทธิ์: ผู้ดู/ยังไม่รู้บทบาท = ไม่มีปุ่ม และยิงตรงไม่ส่ง · ผู้แก้ไข = การ์ด · ผู้ดูแล = คอลัมน์ด้วย", async () => {
  for (const [b, want] of [[board({ A: [] }, { role: "VIEWER" }), [false, false]], [null, [false, false]], [board({ A: [] }, { role: "EDITOR" }), [true, false]], [board({ A: [] }), [true, true]]]) { const r = await archRig(b); eq([r.s.data.can.cards, r.s.data.can.columns], want, b?.role ?? "ไม่รู้"); if (!want[0]) { r.s.restoreCard("1"); await flush(); eq([r.sent("restoreCard").length, r.ids()], [0, "12"], "ไม่ส่ง"); } }
});
await test("กู้คืน: แถวหายทันที กดซ้ำไม่ส่งสองครั้ง · บอกคอลัมน์ที่ไป · ผลโหลดที่เริ่มก่อนกู้สำเร็จห้ามพาแถวกลับ · ถูกเก็บใหม่ทีหลัง = เห็น", async () => {
  const r = await archRig(); void r.s.refresh(); await flush(); r.s.restoreCard("1"); r.s.restoreCard("1"); await flush(); eq([r.ids(), r.sent("restoreCard").length], ["2", 1], "ทันที");
  await r.ok("restoreCard", { columnId: "A" }); eq([r.notices, r.written.length], [[{ kind: "cardBack", col: "A" }], 1], "บอก"); await r.ok("list", ROWS()); eq(r.ids(), "2", "ผลเก่า");
  void r.s.refresh(); await flush(); await r.ok("list", ROWS()); eq(r.ids(), "12", "ถูกเก็บใหม่");
});
await test("กู้คืนล้ม: แถวกลับ บอกเหตุ โหลดใหม่ กดใหม่คีย์ใหม่ · ขาดสิทธิ์ = ปุ่มหาย · คอลัมน์แยกจากการ์ด", async () => {
  const r = await archRig(); r.s.restoreCard("1"); await flush(); await r.no("restoreCard", err(500)); eq([r.ids(), r.kinds(), r.waiting()], ["12", "failed", "list"], "ล้ม"); await r.ok("list", ROWS());
  r.s.restoreCard("1"); await flush(); await r.no("restoreCard", err(403, "scope_missing")); eq([r.s.data.can, r.kinds(), new Set(r.sent("restoreCard").map((c) => c.args[1])).size], [{ cards: false, columns: true }, "failed,denied", 2], "สิทธิ์");
  r.s.restoreColumn("k"); await flush(); await r.ok("restoreColumn"); eq([r.s.data.rows.columns.length, r.notices.at(-1).kind], [0, "columnBack"], "คอลัมน์");
});
await test("ค้นในคลัง: หน่วงพิมพ์ ผลเก่าไม่ทับ · กู้ระหว่างค้นแถวไม่โผล่กลับ · ปิดจอแล้วคำตอบไม่ถึงจอ", async () => {
  const r = await archRig(); r.s.find("ก", 350); r.s.find("กข", 350); await flush(); eq(r.sent("list").length, 1, "ยังไม่ส่ง"); await r.tick(); eq(r.sent("list")[1].args[0], "กข", "คำสุดท้าย"); r.s.restoreCard("2"); await flush(); await r.ok("list", ROWS()); eq(r.ids(), "1", "ระหว่างกู้");
  void r.s.refresh(); await flush(); const before = r.s.data; r.s.setAlive(false); await r.ok("list", { cards: [], columns: [] }); eq(r.s.data === before, true, "ปิดจอ");
});

// ───────── คำขอจริงของ api.ts กับทะเบียน op ─────────
const asked = [];
globalThis.fetch = async (url, o) => { const u = new URL(url); asked.push({ m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : {}, h: o.headers }); return { ok: true, json: async () => ({ data: u.pathname.endsWith("/archive") ? { cards: [], columns: [] } : [], total: 41 }) }; };
const opOf = (a) => KANBAN_OPS.filter((o) => o.method === a.m && new RegExp(`^${o.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(a.path)).map((o) => o.id);
await test(`ทุกคำสั่งของใบนี้: เส้นทางตรง op · เปิดในประตูแอป · ช่องที่ส่งไม่ถูกปิด · ผ่าน schema · มีคีย์+ร้าน+ระบบ (รุ่น ${gen})`, async () => {
  const scope = { tenantId: "t", systemId: "s" }, m = manageApi(() => scope, "b"), a = archiveApi(scope, "b"), w = cardWrites(() => scope, "c"), stop = new AbortController().signal;
  const run = [["boards.update", () => m.rename("x", "k")], ["boards.archive", () => m.archive("k")], ["boards.star", () => m.flag("starred", true, "k")], ["boards.watch", () => m.flag("watching", true, "k")], ["boards.unwatch", () => m.flag("watching", false, "k")], ["columns.create", () => m.addColumn("x", "k")], ["columns.update", () => m.renameColumn("x", "y", "k")], ["columns.move", () => m.moveColumn("x", { beforeColumnId: "z" }, "k")], ["columns.archive", () => m.archiveColumn("x", "k")], ["columns.restore", () => m.restoreColumn("x", "k")], ["boards.archived", () => a.list("ก", stop)], ["boards.archived", () => a.list("", stop)], ["cards.restore", () => a.restoreCard("c", "k")], ["columns.restore", () => a.restoreColumn("c", "k")], ["cards.duplicate", () => w.duplicate("k")], ["cards.archive", () => w.dropCopy("c2", "k")], ["cards.watch", () => w.watch(true, "k")], ["cards.unwatch", () => w.watch(false, "k")], ["templates.list", () => kanbanApi.templates(scope)], ["boards.create", () => kanbanApi.makeBoard(scope, { name: "x", visibility: "TENANT", template: "t1" }, "k")], ["search", () => kanbanApi.search(scope, queriesOf({ ...NO_FILTER, q: "x" })[0], stop)]];
  for (const [id, go] of run) {
    asked.length = 0; await go(); const q = asked[0], op = KANBAN_OPS.find((o) => o.id === id), rule = KANBAN_APP_ACCESS.open[id];
    eq([opOf(q).includes(id), !!rule], [true, true], id);
    const { confirm, ...input } = q.m === "GET" ? q.query : q.body; if (op.kind === "danger") eq(confirm, true, `${id} confirm`);
    if (op.input) eq(op.input.safeParse(input).success, true, `${id} schema`); else eq(input, {}, `${id} ไม่รับช่อง`);
    eq(Object.keys(input).filter((x) => rule.fields?.[x]?.length === 0), [], `${id} ช่องปิด`);
    eq([q.h["X-Shark-System"], q.h["x-tenant-id"], q.m === "GET" || q.h["Idempotency-Key"] === "k"], ["s", "t", true], `${id} หัวคำขอ`);
  }
  eq((await kanbanApi.search(scope, {}, stop)).total, 41, "ยอดรวมอยู่ข้าง data");
});
await test("ของที่ตั้งใจไม่ทำ ยังเป็นจริงอยู่: กู้บอร์ดปิดในประตูแอป · ย้ายการ์ดไม่มีช่องบอร์ดปลายทาง", () => {
  eq(["boards.restore" in KANBAN_APP_ACCESS.closed, KANBAN_OPS.find((o) => o.id === "cards.move").input.safeParse({ toColumnId: "x", toBoardId: "b" }).success], [true, false], "คำขอค้าง");
  eq(archiveOf({ cards: [{ id: "1", title: "ก", archivedAt: null, archivedBy: { name: "ธนา" }, columnName: null }], columns: [] }).cards[0], { id: "1", title: "ก", at: null, by: "ธนา", column: null }, "รูปแถว");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k5c-logic", server: gen, total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
