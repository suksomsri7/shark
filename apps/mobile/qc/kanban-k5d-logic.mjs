// ข้อสอบตรรกะล้วนของใบ K5d: ย้ายข้ามบอร์ด+ย้อน · สิทธิ์/ดาวจาก boards.get · สร้างบอร์ดตามสิทธิ์+สาขา · ค้นด้วย boardId/this_week · ย้อนคน/ป้าย · เทียบทะเบียน op สามรุ่น
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k5d-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   SERVER_ROOT = รากโค้ดเซิร์ฟเวอร์: รีโปนี้ (production) · K3c · K3d/e — อ่านทะเบียน/schema/ตารางประตูแอปอย่างเดียว ไม่แตะฐานข้อมูล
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
const dir = mkdtempSync(join(tmpdir(), "k5d-"));
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["lookup", "search", "archiveStore", "boardStore", "cardStore", "wire", "net", "model", "menus", "bus", "strings", "movedText", "homeStore", "home", "api"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const M = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { NO_FILTER, isBlank, queriesOf, runSearch, CardStore, BoardStore, HomeStore, cardOf, boardCanOf, createCaps, isUnknownOp, movedNews, movedText, kbTranslate, kanbanApi, homeApi, cardWrites, searchById } = M;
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

const inputOf = (id) => KANBAN_OPS.find((o) => o.id === id).input;

// ───────── ย้ายข้ามบอร์ด ─────────
const kcard = (id) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null });
const cols = (o) => Object.entries(o).map(([id, ks]) => ({ id, name: id, isDoneColumn: id === "done", cards: ks.map(kcard) }));
const CAN = (o = {}) => ({ update: true, move: true, complete: true, archive: true, restore: false, comment: true, assign: true, label: true, moveToBoard: true, ...o });
const L = (id, name) => ({ id, name, color: "BLUE" });
const FULL = (o = {}) => ({ title: "T", board: { id: "b1", name: "B1" }, column: { id: "todo" }, completedAt: null, assignees: [{ userId: "u", name: "ธนา" }], labels: [L("p", "ด่วน")], role: "EDITOR", viewerCan: CAN(), contentVersion: "v1", isMirror: false, ...o });
const BACK = { description: null, dueAt: null, status: "ACTIVE", checklists: [], comments: [], attachments: [], mirror: { isMirror: false }, contentVersion: "v1", watching: false };
const page = (o = {}, columns = cols({ todo: ["c"], done: [] })) => ({ card: cardOf("c", FULL(o), BACK), board: { name: "B", role: "EDITOR", columns } });
async function cardRig(p = page()) {
  const w = wires(["open", "move", "complete", "setPeople", "setLabels", "toBoard", "undoToken"]);
  const notices = [], written = []; let k = 0;
  const s = new CardStore({ api: w.api, newKey: () => `key${++k}`, nowMs: () => 0, sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: () => {}, onWritten: (b) => written.push(b) });
  void s.load(); await flush(); await w.ok("open", p);
  return { ...w, s, notices, written, kinds: () => notices.map((n) => n.kind).join(",") };
}
const TO = { boardId: "b2", column: { id: "x1", name: "รอทำ", isDoneColumn: false } };
const MOVED = { boardId: "b2", boardName: "งานขาย", columnId: "x1", completedAt: null, createdLabels: [], droppedLabels: [], hiddenFields: [], unseenAssignees: [], activeMirrors: 0, undoToken: "tk" };
const THERE = () => page({ board: { id: "b2", name: "งานขาย" }, column: { id: "x1" }, labels: [L("p2", "ด่วน")] }, cols({ x1: ["c"], x2: [] }));
await test("แถวย้ายไปบอร์ดอื่น: ขึ้นเมื่อเซิร์ฟเวอร์บอกว่าได้เท่านั้น · ไม่บอก (รุ่นก่อน) / ใบสะท้อน (เซิร์ฟเวอร์ตอบเท็จ) / ในคลัง = ไม่มี และยิงตรงไม่ส่ง", async () => {
  const can = async (o, back) => { const r = await cardRig(back ? { card: cardOf("c", FULL(o), { ...BACK, ...back }), board: page().board } : page(o)); void r.s.moveToBoard(TO, "k"); await flush(); return [r.s.data.can.toBoard, r.waiting()]; };
  eq([await can({}), await can({ viewerCan: CAN({ moveToBoard: undefined }) }), await can({ viewerCan: CAN({ moveToBoard: false }), isMirror: true }), await can({ viewerCan: undefined }), await can({}, { status: "ARCHIVED" })], [[true, "toBoard"], [false, ""], [false, ""], [false, ""], [false, ""]], "ปุ่ม");
});
await test("ย้ายสำเร็จ: จอเป็นการ์ดของบอร์ดใหม่ทันที แล้วโหลดของจริง · บอกทั้งบอร์ดเดิมและบอร์ดใหม่ · ย้อนได้ด้วย token · ป้ายใช้ id ของบอร์ดใหม่", async () => {
  const r = await cardRig(); const p = r.s.moveToBoard(TO, "k1"); await flush(); eq(r.sent("toBoard")[0].args, ["b2", "x1", "k1"], "คำสั่ง"); await r.ok("toBoard", MOVED); await p;
  const { card, columns } = r.s.data; eq([card.boardId, card.boardName, card.columnId, columns.map((c) => c.id), r.waiting()], ["b2", "งานขาย", "x1", ["x1"], "open"], "ทันที"); eq([[...r.written].sort(), r.notices.at(-1).undo], [["b1", "b2"], { kind: "board", token: "tk", from: "b1" }], "บอก");
  await r.ok("open", THERE()); r.s.setLabels([], undefined); await flush(); eq(r.sent("setLabels")[0].args[0].remove, ["p2"], "ป้ายบอร์ดใหม่");
});
await test("ย้อนการย้าย: ส่ง token ครั้งเดียว กลับบอร์ดเดิม · 409 = เหตุของเซิร์ฟเวอร์ · ไม่รู้ผล = ข้อผิดพลาดปกติ · เน็ตหลุด = ข้อผิดพลาด · ไม่มี token = ไม่มีปุ่มย้อน", async () => {
  const go = async (o = {}) => { const r = await cardRig(); const p = r.s.moveToBoard(TO, "k1"); await flush(); await r.ok("toBoard", { ...MOVED, ...o }); await p; await r.ok("open", THERE()); return r; };
  const a = await go(); const { undo } = a.notices.at(-1); a.s.undo(undo); a.s.undo(undo); await flush(); eq([a.sent("undoToken").length, a.sent("undoToken")[0].args[0]], [1, "tk"], "ครั้งเดียว"); await a.ok("undoToken"); eq([a.kinds(), a.written.includes("b1"), a.waiting()], ["movedBoard,undone", true, "open"], "กลับ"); await a.ok("open", page()); eq(a.s.data.card.boardId, "b1", "บอร์ดเดิม");
  const b = await go(); b.s.undo(b.notices.at(-1).undo); await flush(); await b.no("undoToken", Object.assign(err(409, "state_conflict"), { detail: "เลิกทำไม่ได้ — คอลัมน์เต็ม (5/5)" })); eq([b.notices.at(-1).kind, b.notices.at(-1).error?.detail, b.waiting()], ["boardStays", "เลิกทำไม่ได้ — คอลัมน์เต็ม (5/5)", "open"], "409");
  const u = await go(); u.s.undo(u.notices.at(-1).undo); await flush(); await u.no("undoToken", err(409, "idempotency_outcome_unknown")); eq([u.notices.at(-1).kind, u.notices.at(-1).error.code], ["failed", "idempotency_outcome_unknown"], "ไม่รู้ผล ไม่ใช่ย้อนไม่ได้");
  const c = await go(); c.s.undo(c.notices.at(-1).undo); await flush(); await c.no("undoToken", err(500)); eq(c.notices.at(-1).kind, "failed", "500"); eq("undo" in (await go({ undoToken: null })).notices.at(-1), false, "ไม่มี token");
});
await test("ย้ายล้ม: โยนให้แผ่นแสดง การ์ดอยู่ที่เดิม · 403 = แถวหายตลอดรอบ บอกครั้งเดียว อย่างอื่นยังทำได้", async () => {
  const r = await cardRig(); let e = null; void r.s.moveToBoard(TO, "k").catch((x) => (e = x)); await flush(); await r.no("toBoard", err(409, "state_conflict")); eq([e?.status, r.s.data.card.boardId, r.s.data.can.toBoard, r.written], [409, "b1", true, []], "409"); await r.ok("open", page());
  void r.s.moveToBoard(TO, "k").catch(() => {}); await flush(); await r.no("toBoard", err(403, "scope_missing")); await r.ok("open", page()); eq([r.s.data.can.toBoard, r.s.data.can.move, r.s.data.can.menu, r.notices.at(-1)], [false, true, true, { kind: "denied", what: "toBoard" }], "403");
});
await test("ข้อความหลังย้าย: ไม่มีเรื่อง = ประโยคสั้น · มี = ใครเปิดไม่ได้ก่อน แล้วของที่ไม่ตามไป · ชื่อเกินสองบอกจำนวน · นับไม่ได้ (null) / รุ่นไม่มีช่อง = ไม่พูด", () => {
  const say = (o) => movedText(t, "งานขาย", movedNews({ ...MOVED, ...o })); eq(say({}), { text: "ย้ายไปบอร์ด “งานขาย” แล้ว", long: false }, "สั้น");
  eq(say({ unseenAssignees: [1, 2, 3].map((n) => ({ userId: `${n}`, name: `คน${n}` })), droppedLabels: ["ด่วน"], hiddenFields: ["ขนาดถัง"], activeMirrors: 1, createdLabels: [{ id: "1", name: "ลูกค้า" }] }).text, "ย้ายไปบอร์ด “งานขาย” แล้ว\nคน1, คน2 และอีก 1 จะเปิดงานนี้ไม่ได้แล้ว\nป้าย ด่วน ไม่ได้ตามไป\nช่อง ขนาดถัง ซ่อนอยู่จนกว่าจะย้ายกลับ\nยังแสดงบนบอร์ดอื่นอีก 1 บอร์ด\nเพิ่มป้าย ลูกค้า ให้บอร์ดนั้น", "ครบ");
  eq([say({ unseenAssignees: null }).long, movedText(t, "x", movedNews({ boardId: "b", boardName: "x", columnId: "c", completedAt: null, undoToken: null })).long], [false, false], "ไม่รู้");
});

// ───────── แก้ตามผู้ตรวจ (K5d-review.md) ─────────
await test("ค1 บอร์ดปลายทางไม่รับ (403 ที่ไม่ใช่สิทธิ์รายข้อ): การ์ดยังแก้ได้ทุกอย่าง แถวบอร์ดอื่นยังอยู่ ไม่ขึ้นว่าไม่มีสิทธิ์ · โยนให้แผ่นบอกและโหลดใหม่", async () => {
  const r = await cardRig(); const { can } = r.s.data; let e = null; void r.s.moveToBoard(TO, "k").catch((x) => (e = x)); await flush(); await r.no("toBoard", err(403, "forbidden")); eq([e?.status, r.waiting(), r.kinds()], [403, "open", "failed"], "บอก"); await r.ok("open", page()); eq(r.s.data.can, can, "สิทธิ์เดิมทุกช่อง");
  r.s.rename("ใหม่"); eq(r.s.data.card.title, "ใหม่", "แก้ต่อได้");
});
await test("ค2 ข้อความย้อนไม่ได้: ของเซิร์ฟเวอร์มาก่อน · ไม่มี/เป็นข้อความเทคนิค = ประโยคที่ไม่เดาว่าการ์ดอยู่บอร์ดไหน", () => {
  const api = (detail) => new M.KanbanApiError(409, "state_conflict", detail); eq(M.kbErrorText(api("เลิกทำไม่ได้ — คอลัมน์เต็ม (5/5)"), "boardUndoGone"), "เลิกทำไม่ได้ — คอลัมน์เต็ม (5/5)", "เซิร์ฟเวอร์");
  for (const x of [undefined, "ใช้ POST /cards/{id}/move"]) eq(M.kbErrorText(api(x), "boardUndoGone"), t("boardUndoGone"), `${x}`); eq(/บอร์ดใหม่/.test(t("boardUndoGone")), false, "ไม่เดา"); eq(M.kbErrorText(api(undefined)), t("failed"), "ที่อื่นเหมือนเดิม");
});
await test("ค3 ผลแก้คน/ป้ายมาถึงขณะแถบลบขั้นตอนยังย้อนได้: ไม่มีแถบมาแทนและยังไม่ลบ · แถบลบจบ (หมดเวลา/กดย้อน) แล้วแถบย้อนคนจึงขึ้น · ไม่มีการลบค้าง = ขึ้นทันที", async () => {
  const STEPS = { checklists: [{ id: "l", title: "x", items: [{ id: "s1", text: "ก", done: false }] }] }; const P = (userId) => ({ userId, name: userId });
  const go = async () => { const p = page(); p.card = cardOf("c", FULL(), { ...BACK, ...STEPS }); const w = await cardRig(p); w.s.deps.api.dropStep = (...a) => (w.dropped = a, Promise.resolve()); w.s.setPeople([P("z")], [P("u")]); await flush(); w.s.removeStep("s1"); await w.ok("setPeople", { changed: true, assigneeUserIds: ["z"], added: ["z"], removed: ["u"] }); return w; };
  const a = await go(); eq([a.kinds(), a.dropped], ["stepGone", undefined], "แถบเดิมอยู่"); a.s.flush(); await flush(); eq([a.kinds(), a.dropped?.[0]], ["stepGone,peopleChanged", "s1"], "หมดเวลา"); a.s.flush(); eq(a.kinds(), "stepGone,peopleChanged", "ครั้งเดียว");
  const b = await go(); b.s.undo(b.notices[0].undo); await flush(); eq([b.kinds(), b.dropped, b.s.data.card.checklists[0].items.length], ["stepGone,peopleChanged", undefined, 1], "ย้อน"); const c = await go(); c.s.setAlive(false); c.s.flush(); eq(c.kinds(), "stepGone", "ปิดจอแล้วไม่ขึ้น");
});
await test("ค4 ประโยคใต้ผลค้น = ขอบเขตจริง: ร้านระบบเดียว/ค้นทุกระบบ = ทุกบอร์ด · เปิดจากระบบเดียวในหลายระบบ = บอกชื่อระบบ ทั้งตอนมีผล ไม่มีผล และชิปบอร์ด", () => {
  const { scopeWords, limitedTo, systemsShown } = M; const S = [{ id: "a", label: "งานร้าน" }, { id: "b", label: "คลังสินค้า" }]; const say = (all, sys, board) => { const w = scopeWords(board, limitedTo(all, systemsShown(all, sys))); return [t(w.note, w.vars), t(w.none, w.vars)]; };
  eq([say(S.slice(0, 1), "a", false), say(S, null, false), say(S, "zz", false)], Array(3).fill([t("searchNote"), t("noHitsSub")]), "ไม่จำกัด"); eq(say(S, "b", false), ["ค้นจากทุกบอร์ดใน “คลังสินค้า” ที่คุณเห็นได้ · แตะป้ายด้านบนเพื่อกรอง", "ค้นเฉพาะใน “คลังสินค้า” ลองคำอื่น หรือเอาตัวกรองออก"], "จำกัด");
  eq([say(S, "b", true)[0], say(S.slice(0, 1), "a", true)[0]], ["ค้นเฉพาะบอร์ดนี้ · แตะชื่อบอร์ดด้านบนเพื่อค้นทุกบอร์ดใน “คลังสินค้า”", t("searchNoteBoard")], "ชิปบอร์ด");
});
await test("จ1 ย้ายแล้วคำตอบหาย: บอร์ดเดิมได้ข่าวให้โหลดใหม่ · กดซ้ำคีย์เดิมหลังการ์ดโหลดมาอยู่บอร์ดใหม่ = บอกบอร์ดเดิม และย้อนกลับไปบอร์ดเดิม", async () => {
  const r = await cardRig(); void r.s.moveToBoard(TO, "k").catch(() => {}); await flush(); await r.no("toBoard", err(null)); await r.no("toBoard", err(null)); eq(r.written, ["b1"], "ไม่รู้ผล"); await r.ok("open", THERE()); void r.s.moveToBoard(TO, "k"); await flush(); await r.ok("toBoard", MOVED); eq([r.written.includes("b1"), r.written.filter((x) => x === "b1").length, r.notices.at(-1).undo.from], [true, 2, "b1"], "สำเร็จ");
});
await test("จ5 เซิร์ฟเวอร์ถอยรุ่นขณะค้นในบอร์ดเดียว: จำนวนที่พบ = เฉพาะบอร์ดนั้น", async () => {
  const hit = (id, boardId) => ({ id, title: id, boardId, boardName: "B", columnName: "C", dueAt: null, completedAt: null }); const r = await runSearch([{ id: "s" }], { ...NO_FILTER, q: "x", board: { id: "b1", name: "B" } }, async (_, q) => { if (q.boardId) throw err(422); return { items: [hit("1", "b1"), hit("2", "b9"), hit("3", "b9")], total: 3 }; }, () => true); eq([r.total, r.more], [1, false], "ยอด");
});

// ───────── ย้อนคน/ป้าย ─────────
await test("แก้คน/ป้าย: เซิร์ฟเวอร์บอก added/removed = มีย้อนกลับเฉพาะส่วนที่เปลี่ยนจริง ของที่คนอื่นเพิ่มระหว่างนั้นอยู่ครบ · รุ่นก่อนไม่บอก / ไม่มีอะไรเปลี่ยน = ไม่มีแถบ", async () => {
  const P = (userId, name = userId) => ({ userId, name }); const r = await cardRig(); r.s.setPeople([P("z", "สมชาย")], [P("u", "ธนา")]); await flush(); await r.ok("setPeople", { changed: true, assigneeUserIds: ["z"], added: ["z"], removed: ["u"] });
  eq(r.notices, [{ kind: "peopleChanged", undo: { kind: "people", add: [P("u", "ธนา")], remove: [P("z", "สมชาย")] } }], "แถบ"); void r.s.load(true); await flush(); await r.ok("open", page({ assignees: [P("z", "สมชาย"), P("k", "ปุ๊ก")] }));
  r.s.undo(r.notices[0].undo); await flush(); const c = await r.ok("setPeople", { changed: true, assigneeUserIds: ["k", "u"], added: ["u"], removed: ["z"] }); eq([c.args[0].add, c.args[0].remove, r.kinds()], [["u"], ["z"], "peopleChanged,detailBack"], "ย้อน");
  const l = await cardRig(); l.s.setLabels([{ id: "q", name: "ลูกค้า" }], [{ id: "p", name: "ด่วน" }]); await flush(); await l.ok("setLabels", { changed: true, labelIds: ["q"], added: ["q"], removed: ["p"] }); l.s.undo(l.notices[0].undo); await flush(); const d = l.sent("setLabels")[1].args[0]; eq([d.add, d.remove, l.s.data.card.labels], [["p"], ["q"], ["ด่วน"]], "ป้าย");
  for (const res of [{ ok: true, assigneeUserIds: ["z"], added: ["z"] }, { changed: false, assigneeUserIds: ["z"], added: [], removed: [] }, null]) { const o = await cardRig(); o.s.setPeople([P("z")], [P("u")]); await flush(); await o.ok("setPeople", res); eq(o.kinds(), "", JSON.stringify(res)); }
});

// ───────── เมนูบอร์ด ─────────
const MENU = { moveCard: true, createCard: true, restoreCard: true, createColumn: true, renameColumn: true, configureColumn: true, moveColumn: true, archiveColumn: true, restoreColumn: true, rename: true, archive: true };
async function boardRig(extra = {}, role = "ADMIN") {
  const w = wires(["board", "move", "create"]), m = wires(["flag"]); let k = 0; const b = (o = {}) => ({ name: "B", role, columns: cols({ a: [], b: [] }), ...extra, ...o });
  const s = new BoardStore({ api: { ...w.api, manage: m.api }, newKey: () => `k${++k}`, nowMs: () => 0, sleep: async () => {}, onData: () => {}, onNotice: () => {}, onLoadError: () => {} });
  void s.load(); await flush(); await w.ok("board", b()); return { s, w, m, b };
}
await test("ดาวและรับแจ้งเตือนจาก boards.get: รู้ทันทีไม่ต้องถามรายการบอร์ด · ผลที่เริ่มก่อนแตะไม่ทับ · รุ่นก่อนยังถามทางเดิม · watching null = ไม่แสดง", async () => {
  const r = await boardRig({ starred: true, watching: false }); eq([r.s.data.starred, r.s.data.watching], [true, false], "รู้"); let asked = 0; await r.s.learnStar(async () => (asked++, false)); eq([asked, r.s.data.starred], [0, true], "ไม่ถาม");
  void r.s.load(); await flush(); r.s.setFlag("starred", false); await flush(); await r.m.ok("flag"); await r.w.ok("board", r.b()); eq(r.s.data.starred, false, "ไม่ทับ"); void r.s.load(); await flush(); await r.w.ok("board", r.b({ starred: true })); eq(r.s.data.starred, true, "อ่านใหม่");
  const o = await boardRig(); eq([o.s.data.starred, o.s.data.watching], [null, null], "รุ่นก่อน"); await o.s.learnStar(async () => true); eq(o.s.data.starred, true, "ทางเดิม");
});
await test("สวิตช์คอลัมน์เสร็จตาม configureColumn · ไม่มีช่องนี้ = renameColumn + ผู้ดูแล", async () => {
  const on = async (o, role) => { const { manage } = (await boardRig({ viewerCan: boardCanOf({ ...MENU, ...o }) }, role)).s.data; return [manage.doneColumn, manage.renameColumn]; };
  eq([await on({}), await on({ configureColumn: false }), await on({ configureColumn: undefined }), await on({ configureColumn: undefined, renameColumn: false }), await on({}, "EDITOR")], [[true, true], [false, true], [true, true], [false, false], [false, true]], "ปุ่ม");
});

// ───────── ค้นหา ─────────
const BD = { id: "b1", name: "งานร้าน" };
await test(`คำขอค้น: รุ่นที่รับ = คำขอเดียว this_week + boardId + เรียงตามกำหนด · รุ่นก่อน = สองช่วงแบบเดิม ไม่มีช่องใหม่ · schema ตัวจริงรับตามนั้น (รุ่น ${gen})`, () => {
  const f = { ...NO_FILTER, q: "ถัง", due: "week", board: BD }; eq(queriesOf(f, true), [{ take: "100", q: "ถัง", sort: "due", boardId: "b1", due: "this_week" }], "ใหม่"); eq(queriesOf(f), [{ take: "100", q: "ถัง", due: "today" }, { take: "100", q: "ถัง", due: "week" }], "เดิม");
  eq([isBlank({ ...NO_FILTER, board: BD }), isBlank(f)], [true, false], "ชิปบอร์ดอย่างเดียวไม่ค้น"); const ok = (q) => inputOf("search").safeParse(q).success; eq([queriesOf(f).every(ok), queriesOf(f, true).every(ok)], [true, D], "schema");
});
await test("ค้น: truncated = มีมากกว่านี้ (รุ่นก่อนดูจากยอดรวม) · ช่องใหม่ได้ 422 (เซิร์ฟเวอร์ถอยรุ่น) = ถามแบบเดิมแล้วกรองบอร์ดเอง · 422 จริงของแบบเดิมไม่ถูกกลืน", async () => {
  const hit = (id, boardId = "b1") => ({ id, title: id, boardId, boardName: "B", columnName: "C", dueAt: null, completedAt: null }); const f = { ...NO_FILTER, q: "x", board: BD };
  const run = (get, byId) => runSearch([{ id: "s" }], f, get, () => byId); eq([(await run(async () => ({ items: [hit("1")], total: 1, truncated: true }), true)).more, (await run(async () => ({ items: [hit("1")], total: 9 }), false)).more, (await run(async () => ({ items: [hit("1")], total: 1 }), false)).more], [true, true, false], "มากกว่า");
  const seen = []; const r = await run(async (_, q) => { seen.push(q); if (q.boardId) throw err(422, "validation"); return { items: [hit("1"), hit("2", "b9")], total: 2 }; }, true); eq([seen.length, r.hits.map((h) => h.id)], [2, ["1"]], "ถอย"); eq(await run(async () => { throw err(422); }, false).catch((e) => e.status), 422, "422 จริง");
});

// ───────── สร้างบอร์ด ─────────
await test("ปุ่มสร้างบอร์ด: ระบบแรกที่เซิร์ฟเวอร์บอกว่าสร้างได้ · ไม่บอก = ไม่รู้ (จอถอยไปใช้บทบาทร้าน) · ได้คำตอบว่าไม่ได้ทุกใบ = เท็จ", async () => {
  const go = async (can) => { const s = new HomeStore({ api: { systems: async () => [{ id: "a", label: "A" }, { id: "b", label: "B" }], tasks: async () => [], inbox: async () => [], boards: async () => [], counts: async () => ({}), canMake: (x) => can[x] ?? null }, owner: true, me: "m", newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onData: () => {}, onNotice: () => {}, onWritten: () => {} }); await s.load(); return s.data.make; };
  eq([await go({ a: false, b: true }), await go({}), await go({ a: false, b: false })], [{ systemId: "b", can: true }, { systemId: "a", can: null }, { systemId: "a", can: false }], "ระบบ");
});

// ───────── คำขอจริงของ api.ts กับทะเบียน op ─────────
const asked = []; let answer = () => ({ data: [] });
globalThis.fetch = async (url, o) => { const u = new URL(url); const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : {}, h: o.headers }; asked.push(q); const a = answer(q); return { ok: !a.status, status: a.status ?? 200, json: async () => a }; };
const NOPATH = { status: 404, error: { code: "not_found", message_th: "ไม่พบปลายทาง", message_en: "No API operation matches this path." } };
const scope = { tenantId: "t", systemId: "s" };
await test(`คำสั่งใหม่: เส้นทาง/ช่อง/คีย์ตรงทะเบียนและเปิดในประตูแอป เมื่อเซิร์ฟเวอร์มี · ไม่มี = เป็นคำสั่งที่จอไม่เรียก (รุ่น ${gen})`, async () => {
  answer = () => ({ data: {} }); const w = cardWrites(() => scope, "c"); const run = [["cards.moveToBoard", () => w.toBoard("b2", "x1", "k")], ["undo", () => w.undoToken("tk", "k")], ["units.list", () => kanbanApi.units(scope).catch(() => {})], ["boards.create", () => kanbanApi.makeBoard(scope, { name: "x", visibility: "PRIVATE", unitId: "u1" }, "k")]];
  for (const [id, go] of run) {
    asked.length = 0; await go(); const q = asked[0]; const op = KANBAN_OPS.find((o) => o.id === id); if (!op) { eq([D, ["cards.moveToBoard", "units.list"].includes(id)], [false, true], `${id} ไม่มี`); continue; }
    eq([op.method === q.m, new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path), !!KANBAN_APP_ACCESS.open[id]], [true, true, true], id); if (op.input) eq(op.input.safeParse(q.body).success, true, `${id} schema`);
    eq([Object.keys(q.body).filter((x) => KANBAN_APP_ACCESS.open[id].fields?.[x]?.length === 0), q.h["X-Shark-System"], q.m === "GET" || q.h["Idempotency-Key"] === "k"], [[], "s", true], `${id} หัว`);
  }
});
await test("สาขา: มี = เฉพาะ id/ชื่อ · 403 = ไม่มีให้เลือก · 500 โยนต่อ · รุ่นก่อน (ไม่มีเส้นทาง) = ไม่มีให้เลือก และไม่ถามซ้ำ", async () => {
  answer = () => ({ data: [{ id: "u1", name: "ป่าตอง", secret: 1 }] }); eq(await kanbanApi.units(scope), [{ id: "u1", name: "ป่าตอง" }], "มี"); answer = () => ({ status: 403, error: { code: "scope_missing" } }); eq(await kanbanApi.units(scope), [], "403"); answer = () => ({ status: 500, error: { code: "internal" } }); eq(await kanbanApi.units(scope).catch((e) => e.status), 500, "500");
  answer = () => NOPATH; eq(await kanbanApi.units(scope), [], "ไม่มีเส้นทาง"); asked.length = 0; await kanbanApi.units(scope); eq(asked.length, 0, "ไม่ถามซ้ำ");
});
await test("รู้รุ่นจากคำตอบอ่าน: รายการบอร์ด/บอร์ด/ค้นที่มีช่องใหม่ = ใช้ช่องใหม่ได้ · ค้นแล้วไม่มี truncated = กลับทางเดิม · สิทธิ์สร้างบอร์ดอยู่ข้าง data", async () => {
  const row = { id: "b", name: "B", unitId: null, cardCount: 0, starred: false }; const api = homeApi("t"); answer = () => ({ data: [row] }); await api.boards("s"); eq([searchById(), api.canMake("s")], [false, null], "รุ่นก่อน"); answer = () => ({ data: [row], viewerCan: { createBoard: false } }); await api.boards("s"); eq([searchById(), api.canMake("s")], [true, false], "รุ่นใหม่");
  answer = () => ({ data: [], total: 0 }); await kanbanApi.search(scope, { q: "x" }, new AbortController().signal); eq(searchById(), false, "ถอยรุ่น"); const open = (viewerCan) => ({ data: { ...row, role: "ADMIN", starred: true, watching: null, viewerCan, columns: [] } }); answer = () => open({ moveCard: true, createCard: true }); const o = await kanbanApi.board(scope, "b"); eq([searchById(), "starred" in o, "watching" in o], [false, false, false], "K3c: starred ยังเชื่อไม่ได้");
  answer = () => open(MENU); eq([(await kanbanApi.board(scope, "b")).starred, searchById()], [true, true], "K3d");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k5d-logic", server: gen, total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
