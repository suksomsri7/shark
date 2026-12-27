// ข้อสอบ "จอเดียวคุยได้สองรุ่นเซิร์ฟเวอร์" (K3a+K3b) — wire.ts · cardStore.ts · homeStore.ts เมื่อมี/ไม่มีคำสั่งชุดใหม่
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k3wire-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   SERVER_ROOT = รากโค้ดเซิร์ฟเวอร์ที่จะเทียบ (ปริยาย = รีโปนี้) · SERVER_GEN=old|new (ปริยาย: ดูเองจากทะเบียน op) — ใช้ประตูแอปและ schema ตัวจริง ไม่แตะฐานข้อมูล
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
const dir = mkdtempSync(join(tmpdir(), "k3w-"));
await build({
  stdin: { contents: ["wire", "cardStore", "homeStore", "home"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /^(react|@\/src\/i18n)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useCallback = (f) => f; export const useLang = () => 'th'; export const getLang = () => 'th';" }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const { isUnknownOp, createCaps, cardOf, torn, updateBody, tasksOf, boardOf, CardStore, HomeStore, byBranch, newTaskOf } = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { dispatchApp } = await from("api/app-gateway.ts");
const { loadAppModule } = await from("api/app-modules.ts");
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { fail, mapError } = await from("api/respond.ts");
const { KanbanNotFoundError } = await from("modules/kanban/access.ts");

const err = (status, code = "x", messageEn) => Object.assign(new Error(code), { status, code, messageEn });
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
/** คำขอที่ store ยิง: ตอบด้วยมือ */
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

// ───────── ประตูแอปตัวจริง ─────────
const NEW_OPS = [["cards.assignees.change", "PATCH", ["cards", "c1", "assignees"], 405], ["cards.labels.change", "PATCH", ["cards", "c1", "labels"], 405], ["cards.reopen", "POST", ["cards", "c1", "reopen"], 404], ["inbox.reopen", "POST", ["inbox", "i1", "reopen"], 404], ["boards.assignees.list", "GET", ["boards", "b1", "assignees"], 404]];
const gen = process.env.SERVER_GEN ?? (KANBAN_OPS.some((o) => o.id === "cards.reopen") ? "new" : "old");
/** คำตอบของประตู → ข้อผิดพลาดแบบที่ api.ts สร้าง */
const thrown = async (res) => { const j = await res.json(); return err(res.status, j.error.code, j.error.message_en); };
await test(`ประตูแอปตัวจริง (รุ่น ${gen}): คำสั่งใหม่ 5 ตัว ${gen === "old" ? "ตอบ 405/404 ที่แอปอ่านว่า “ไม่รู้จัก”" : "อยู่ในทะเบียนและเปิดในแอปครบ"}`, async () => {
  if (gen === "new") return eq(NEW_OPS.map(([op, m]) => KANBAN_OPS.find((o) => o.id === op)?.method === m), NEW_OPS.map(() => true), "ทะเบียน");
  for (const [op, m, path, status] of NEW_OPS) {
    const e = await thrown(await dispatchApp(() => loadAppModule("kanban"), m, new Request("http://x/", { method: m, ...(m === "GET" ? {} : { body: "{}" }) }), path));
    eq([op, e.status, isUnknownOp(e)], [op, status, true], "รหัส");
  }
});
await test("404 ของจริง (ไม่พบการ์ด) รหัสเดียวกับไม่มีเส้นทาง แต่ห้ามนับเป็น “ไม่รู้จัก”", async () => {
  const m = mapError(new KanbanNotFoundError("ไม่พบการ์ดนี้"));
  eq([m.status, m.code, isUnknownOp(await thrown(fail(m.status, m.code, m.message_th, m.message_en, "r")))], [404, "not_found", false], "การ์ด");
  eq([err(404, "not_found"), err(404, "error"), err(405, "error"), err(403, "scope_missing"), err(409, "state_conflict"), err(422, "validation"), new Error("net")].map(isUnknownOp), Array(7).fill(false), "อื่น ๆ");
});
await test("เนื้อ cards.update ผ่าน schema ตัวจริงของรุ่นนั้น · ช่องใหม่ถูกรุ่นก่อนปฏิเสธจริง", () => {
  const input = KANBAN_OPS.find((o) => o.id === "cards.update").input;
  const ok = (b) => input.safeParse(b).success;
  const version = gen === "new" ? "v:1" : undefined;
  eq([{ title: "ก" }, { description: "ข <b>" }, { description: null }, { description: "ก", unmark: true }].map((p) => ok(updateBody({ ...p, version }))), [true, true, true, true], "ที่แอปส่ง");
  eq(ok(updateBody({ description: "ข", version: "v:1" })), gen === "new", "ช่องใหม่");
  eq(KANBAN_OPS.find((o) => o.id === "inbox.quickAdd").input.safeParse({ title: "ก", note: "ข" }).success, gen === "new", "note");
});

// ───────── ลองใหม่แล้วถอย ─────────
await test("ถอยเฉพาะ “ไม่รู้จัก” · จำผลต่อคำสั่ง · 403/404 การ์ด/409/422/500/เน็ตหลุด = โยนต่อ ไม่ถอย", async () => {
  const caps = createCaps(); const log = [];
  const go = (op, e) => caps.withFallback(op, async () => { log.push("new"); if (e) throw e; return "N"; }, async () => { log.push("old"); return "O"; }).catch((x) => x.code ?? "net");
  for (const e of [err(403, "scope_missing"), err(404, "not_found", "The requested resource was not found."), err(409, "state_conflict"), err(422, "validation"), err(500, "internal"), Object.assign(new Error("net"), { code: undefined })]) await go("cards.reopen", e);
  eq(log, Array(6).fill("new"), "ไม่ถอย"); log.length = 0;
  const gone = err(405, "method_not_allowed");
  eq([await go("cards.reopen", gone), await go("cards.reopen", null), await go("cards.labels.change", null), log.join()], ["O", "O", "N", "new,old,old,new"], "จำเฉพาะคำสั่งนั้น");
});
await test("ช่องในคำสั่งเดิม: ไม่มีรุ่นเนื้อหา = เนื้อแบบเดิมเป๊ะ · มี = แนบรุ่น + ข้อความล้วน", () => {
  eq(updateBody({ title: "ก" }), { title: "ก" }, "เดิม ชื่อ");
  eq(updateBody({ description: "5 <b>" }), { description: "<p>5 &lt;b&gt;</p>" }, "เดิม แปลงให้");
  eq(updateBody({ description: null, version: "2|x/y" }), { ifContentVersion: "2|x/y", description: null }, "ลบ");
  eq(updateBody({ description: "5 <b>", version: "v" }), { ifContentVersion: "v", description: "5 <b>", descriptionFormat: "text" }, "ใหม่");
  eq(updateBody({ description: "ก", unmark: true, version: "v" }), { ifContentVersion: "v", description: "<p>ก</p>" }, "เอาตัวหนาออก");
});

// ───────── ตัวแปลงคำตอบ ─────────
const BACK = { description: "<p>ก</p>", dueAt: null, status: "ACTIVE", checklists: [{ id: "l", title: "L", items: [{ id: "s", text: "a", done: false }] }], comments: [], attachments: [], mirror: { isMirror: false } };
const FULL = { title: "T", board: { id: "b", name: "B" }, column: { id: "todo" }, completedAt: null, assignees: [{ userId: "u", name: "U" }], labels: ["P"] };
const CAN = (o = {}) => ({ update: true, move: true, complete: true, archive: true, restore: false, comment: true, assign: true, label: true, ...o });
const NEWFULL = { ...FULL, labels: [{ id: "p", name: "P", color: "BLUE" }], role: "EDITOR", viewerCan: CAN(), columns: [{ id: "todo", name: "todo", isDoneColumn: false }], contentVersion: "v1", isMirror: false };
await test("การ์ด: รูปเก่า/ใหม่ได้ข้อมูลจอชุดเดียวกัน · ช่องใหม่มีเฉพาะรุ่นใหม่ · viewerCan null = ไม่รู้", () => {
  const a = cardOf("c", FULL, BACK), b = cardOf("c", NEWFULL, { ...BACK, contentVersion: "v1" });
  eq(["sourceKnown", "tags", "role", "viewer", "version", "labelBoardId"].filter((k) => k in a), [], "รุ่นเก่า");
  const { sourceKnown, tags, role, viewer, version, ...same } = b;
  eq(same, a, "ส่วนร่วม"); eq([sourceKnown, tags[0].id, role, viewer.move, version], [true, "p", "EDITOR", true, "v1"], "ส่วนใหม่");
  eq("viewer" in cardOf("c", { ...NEWFULL, viewerCan: null, role: null }, BACK), false, "null");
  eq([torn(FULL, BACK), torn(NEWFULL, { ...BACK, contentVersion: "v1" }), torn(NEWFULL, { ...BACK, contentVersion: "v2" })], [false, false, true], "คนละรุ่น");
});
await test("งานของฉัน / รายการบอร์ด: ช่องใหม่มี = ใช้ · ไม่มีหรือ null = ไม่รู้", () => {
  const t = { id: "a", title: "A", boardId: "b", boardName: "B", columnName: "C", dueAt: null };
  const g = (x) => ({ groups: { overdue: [x], today: [], week: [], later: [], none: [] } });
  eq([t, { ...t, viewerCan: { complete: false, update: true } }, { ...t, viewerCan: null }].map((x) => tasksOf(g(x))[0].can ?? "-"), ["-", false, "-"], "งาน");
  const b = { id: "b", name: "B", unitId: "u", cardCount: 3, starred: false };
  eq(boardOf(b), { id: "b", name: "B", unitId: "u", starred: false, cardCount: 3 }, "บอร์ดเก่า");
  const n = boardOf({ ...b, unitName: "ป่าตอง", openCount: 2, overdueCount: 1, viewerCan: { createCard: true } });
  eq([n.unitName, n.count, n.can], ["ป่าตอง", { open: 2, late: 1 }, true], "บอร์ดใหม่");
  const rows = [{ id: 1, unitId: "u", unitName: "ป่าตอง" }, { id: 2, unitId: "k", unitName: "กะตะ" }, { id: 3, unitId: null }, { id: 4, unitId: "u", unitName: "ป่าตอง" }];
  eq(byBranch(rows).map((x) => `${x.name}:${x.rows.map((r) => r.id)}`), ["ป่าตอง:1,4", "กะตะ:2"], "แยกสาขา");
  eq(byBranch(rows.map(({ unitName, ...x }) => x)).map((x) => `${x.name}:${x.rows.map((r) => r.id)}`), ["null:1,2,4"], "ไม่รู้ชื่อสาขา");
});

// ───────── จอการ์ด ─────────
const kcard = (id) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null });
const cols = (o) => Object.entries(o).map(([id, ks]) => ({ id, name: id, isDoneColumn: id === "done", cards: ks.map(kcard) }));
const info = (o = {}) => ({ ...cardOf("c", NEWFULL, { ...BACK, contentVersion: "v1" }), ...o });
const page = (o = {}, role = "EDITOR", columns = cols({ todo: ["x", "c"], doing: [], done: [] })) => ({ card: info(o), board: { name: "B", role, columns } });
async function cardRig(p) {
  const w = wires(["open", "move", "complete", "reopen", "update", "setDue", "setPeople", "setLabels", "archive", "restore", "addChecklist", "addStep", "tickStep", "dropStep", "comment"]);
  const notices = []; let k = 0;
  const s = new CardStore({ api: w.api, newKey: () => `key${++k}`, nowMs: () => Date.parse("2026-12-24T00:00:00Z"), sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onLoadError: () => {}, onWritten: () => {} });
  void s.load(); await flush(); await w.ok("open", p);
  return { ...w, s, notices, kinds: () => notices.map((n) => n.kind).join(",") };
}
await test("ตัวควบคุมตาม viewerCan ตั้งแต่แรก: ปิดรายข้อ · เปิดแม้บอร์ดบอกย้ายไม่ได้ (ของการ์ดมาก่อน)", async () => {
  const r = await cardRig(page({ viewer: CAN({ label: false, archive: false, complete: false }) }));
  const { move, complete, edit, people, label, comment, archive, restore, steps } = r.s.data.can;
  eq([move, complete, edit, people, label, comment, archive, restore, steps], [true, false, true, true, false, true, false, false, true], "สิทธิ์");
  r.s.toggleDone(); await flush(); eq(r.waiting(), "", "ทำเสร็จไม่ได้ = ไม่ส่ง");
  const q = await cardRig(page({ viewer: CAN({ move: false }) }));
  eq([q.s.data.can.move, q.s.data.can.complete], [false, true], "ย้ายไม่ได้แต่ทำเสร็จได้"); q.s.toggleDone(); await flush(); eq(q.waiting(), "complete", "ส่ง");
});
await test("เก็บเข้าคลังในรอบนี้: ปุ่มเอากลับยังขึ้น (viewerCan ที่โหลดมาเป็นของตอนยังไม่เก็บ) · เปิดมาในคลัง = ตาม restore", async () => {
  const r = await cardRig(page()); r.s.archive(); await flush(); await r.ok("archive");
  eq([r.s.data.can.restore, r.s.data.can.edit], [true, false], "เพิ่งเก็บ");
  eq((await cardRig(page({ archived: true, viewer: CAN({ restore: false }) }))).s.data.can.restore, false, "ในคลัง");
});
await test("การ์ดสะท้อนรุ่นใหม่: แก้คน/ป้าย/ขั้นตอนได้ · รุ่นก่อน: ปิดทั้งสาม", async () => {
  const r = await cardRig(page({ mirror: true }));
  eq([r.s.data.can.people, r.s.data.can.label, r.s.data.can.steps], [true, true, true], "ใหม่");
  r.s.setPeople([{ userId: "u", name: "U" }, { userId: "z", name: "Z" }], [{ userId: "u", name: "U" }]); await flush();
  eq((await r.ok("setPeople")).args[0], { all: ["u", "z"], add: ["z"], remove: [] }, "คน");
  const o = await cardRig(page({ mirror: true, sourceKnown: undefined, viewer: undefined, tags: undefined }));
  eq([o.s.data.can.people, o.s.data.can.label, o.s.data.can.steps, o.s.data.can.edit], [false, false, false, true], "เก่า");
});
await test("ป้ายที่ไม่อยู่ในรายการของบอร์ดแต่การ์ดบอก id มา: เพิ่มป้ายอื่นได้ ไม่หลุด", async () => {
  const r = await cardRig(page()); r.s.setLabels([{ id: "q", name: "Q" }], []); await flush();
  eq((await r.ok("setLabels")).args[0], { all: ["p", "q"], add: ["q"], remove: [] }, "ชุด");
});
await test("ชุดคนที่เซิร์ฟเวอร์ตอบไม่ตรงกับที่จอคิด (มีคนแก้พร้อมกัน) = โหลดใหม่ · ตรง/รุ่นก่อน = ไม่โหลด", async () => {
  for (const [res, want] of [[{ changed: true, assigneeUserIds: ["u", "k", "z"] }, "open"], [{ changed: true, assigneeUserIds: ["z", "u"] }, ""], [{ ok: true, assigneeUserIds: ["?"] }, ""]]) {
    const r = await cardRig(page()); r.s.setPeople([{ userId: "u", name: "U" }, { userId: "z", name: "Z" }]); await flush(); await r.ok("setPeople", res);
    eq(r.waiting(), want, JSON.stringify(res));
  }
});
await test("รุ่นเนื้อหา: แก้สองช่องติดกัน ช่องหลังอ้างรุ่นที่เพิ่งได้ · ส่งซ้ำ = เนื้อและคีย์เดิม · ตั้งวันเลื่อนรุ่นเมื่อชื่อ/รายละเอียดตรงกับที่จอถือ", async () => {
  const r = await cardRig(page()); r.s.rename("ใหม่"); r.s.describe("ข"); r.s.setDue("2026-12-25T00:00:00.000Z"); r.s.rename("ใหม่กว่า"); await flush();
  await r.no("update", new Error("net")); await r.ok("update", { contentVersion: "v2" });
  eq(r.sent("update").slice(0, 2).map((c) => [c.args[0].version, c.args[1]]), [["v1", "key1"], ["v1", "key1"]], "ส่งซ้ำ");
  eq((await r.ok("update", { contentVersion: "v3" })).args[0], { description: "ข", version: "v2" }, "รายละเอียด");
  await r.ok("setDue", { contentVersion: "v4", title: "ใหม่", description: "<p>ข</p>" }); eq((await r.ok("update", { contentVersion: "v5" })).args[0], { title: "ใหม่กว่า", version: "v4" }, "หลังตั้งวัน");
});
/** การ์ดบนเซิร์ฟเวอร์ปลอม: ตั้งวันไม่ตรวจรุ่น แต่ตอบรุ่น+เนื้อหาล่าสุด · แก้ข้อความตรวจรุ่น (กติกา api/ops/cards.ts) */
async function cardServer(r, db) {
  for (let i = 0; i < 10 && r.waiting(); i++) {
    for (const kind of r.waiting().split(",")) {
      if (kind === "open") await r.ok("open", page({ title: db.title, text: db.text, version: `v${db.v}` }));
      else if (kind === "setDue") { db.v++; await r.ok("setDue", { contentVersion: `v${db.v}`, title: db.title, description: `<p>${db.text}</p>` }); }
      else {
        const { version, title, description } = r.sent("update").find((c) => c.open).args[0];
        if (version !== `v${db.v}`) { await r.no("update", err(409, "state_conflict")); continue; }
        db.v++; if (title !== undefined) db.title = title; if (description !== undefined) db.text = description;
        await r.ok("update", { contentVersion: `v${db.v}` });
      }
    }
  }
}
await test("ข1 A เปิด → B แก้รายละเอียด → A ตั้งกำหนดส่ง → A แก้รายละเอียด: ของ B ไม่ถูกทับ (ในคิวเดียวกัน = 409 · หลังโหลด = ถามก่อน)", async () => {
  for (const wait of [false, true]) {
    const db = { title: "T", text: "ก", v: 1 }, r = await cardRig(page({ title: "T" }));
    Object.assign(db, { text: "ของ B", v: 2 });
    r.s.setDue("2026-12-25T00:00:00.000Z"); await flush();
    if (wait) { await cardServer(r, db); eq([r.s.data.card.text, r.s.describe("ของ A", "ก")], ["ของ B", "changed"], "โหลดแล้วถามก่อน"); }
    else { r.s.describe("ของ A", "ก"); await flush(); await cardServer(r, db); eq([r.kinds(), r.s.data.unsent.detail.text], ["described,conflict", "ของ A"], "409"); }
    eq([db.text, r.s.data.card.text], ["ของ B", "ของ B"], "ของ B ยังอยู่");
  }
});
await test("ข1 ชื่อก็เหมือนกัน · คำตอบไม่มีชื่อ/รายละเอียดให้เทียบ = ไม่รับรุ่นใหม่ โหลดใหม่ · ไม่มีใครแก้ = ไม่โหลด แก้ต่อได้", async () => {
  const db = { title: "ของ B", text: "ก", v: 2 }, r = await cardRig(page({ title: "T" }));
  r.s.setDue("2026-12-25T00:00:00.000Z"); r.s.rename("ของ A", "T"); await flush(); await cardServer(r, db); eq([db.title, r.s.data.unsent.title.text], ["ของ B", "ของ A"], "ชื่อ");
  const q = await cardRig(page()); q.s.setDue("2026-12-25T00:00:00.000Z"); await flush(); await q.ok("setDue", { contentVersion: "v2" }); eq([q.s.data.card.version, q.waiting()], ["v1", "open"], "ไม่มีให้เทียบ");
  const one = { title: "T", text: "ก", v: 1 }, a = await cardRig(page({ title: "T" })); a.s.setDue("2026-12-25T00:00:00.000Z"); await flush(); await cardServer(a, one); eq([a.sent("open").length, a.s.data.card.version], [1, "v2"], "คนเดียว");
  a.s.describe("ใหม่"); await flush(); await cardServer(a, one); eq([one.text, a.kinds()], ["ใหม่", "described"], "แก้ต่อ");
});
await test("409 จากรุ่นเนื้อหา: ข้อความอยู่ใน “ยังไม่ได้บันทึก” · โหลดการ์ดใหม่ · บันทึกซ้ำถามก่อนทับ แล้วส่งด้วยรุ่นล่าสุด", async () => {
  const r = await cardRig(page()); r.s.describe("ของฉัน"); await flush();
  await r.no("update", err(409, "state_conflict"));
  eq([r.kinds(), r.s.data.unsent.detail, r.waiting()], ["described", { text: "ของฉัน", was: "ก" }, "open"], "เก็บไว้ · ยังไม่บอกเหตุ (บอร์ดในคลังใช้รหัสเดียวกัน — K7e R2)");
  await r.ok("open", page({ text: "ของเขา", version: "v9" })); eq(r.kinds(), "described,conflict", "อ่านของจริงแล้วจึงบอก");
  eq([r.s.data.card.text, r.s.data.unsent.detail.text, r.s.describe("ของฉัน", "ก")], ["ของเขา", "ของฉัน", "changed"], "ถามก่อน");
  r.s.describe("ของฉัน", "ก", true); await flush();
  eq((await r.ok("update", { contentVersion: "v10" })).args[0], { description: "ของฉัน", version: "v9" }, "ทับโดยตั้งใจ"); eq(r.s.data.unsent.detail, null, "ไม่ค้าง");
});
await test("409 ของชื่อ: ชื่อใหม่ของเขาขึ้นจอ ชื่อที่พิมพ์ยังรออยู่ · 422 ยังเป็นข้อผิดพลาดธรรมดา", async () => {
  const r = await cardRig(page()); r.s.rename("ของฉัน"); await flush(); await r.no("update", err(409, "state_conflict")); await r.ok("open", page({ title: "ของเขา", version: "v2" }));
  eq([r.s.data.card.title, r.s.data.unsent.title.text, r.kinds()], ["ของเขา", "ของฉัน", "conflict"], "ชื่อ");
  const q = await cardRig(page()); q.s.rename("x"); await flush(); await q.no("update", err(422, "validation")); eq(q.kinds(), "failed", "422");
});
await test("เอาตัวหนาออกอย่างเดียว: บอกให้ส่งแบบที่เซิร์ฟเวอร์ไม่มองว่า “ไม่ได้แก้”", async () => {
  const r = await cardRig(page({ text: "**ก** ข" })); r.s.describe("ก ข"); await flush(); eq((await r.ok("update")).args[0].unmark, true, "เอาออก");
  const q = await cardRig(page({ text: "**ก** ข" })); q.s.describe("ก ค"); await flush(); eq("unmark" in (await q.ok("update")).args[0], false, "แก้คำ");
});
const DONE = () => page({ columnId: "done", completedAt: "2026-12-01T00:00:00Z" }, "EDITOR", cols({ todo: [], doing: [], done: ["c"] }));
await test("เสร็จมานาน แตะวงกลม: cards.reopen ไปคอลัมน์ที่เซิร์ฟเวอร์บอก ย้อนได้ · ไม่มีคำสั่ง = เปิดแผ่นเลือก และครั้งหน้าไม่ลองอีก · 409 = คงเป็นเสร็จ", async () => {
  const r = await cardRig(DONE()); eq(r.s.toggleDone(), "ok", "ส่ง"); await flush(); eq(r.s.data.card.completedAt, null, "ทันที");
  await r.ok("reopen", { columnId: "doing", columnName: "กำลังทำ" });
  eq([r.s.data.card.columnId, r.kinds(), r.notices[0].undo.origin.columnId], ["doing", "moved", "done"], "ไปคอลัมน์เดิม");
  const o = await cardRig(DONE()); o.s.toggleDone(); await flush(); await o.ok("reopen", null);
  eq([o.kinds(), !!o.s.data.card.completedAt, o.s.toggleDone(), o.sent("reopen").length], ["pickColumn", true, "pick", 1], "ถอย");
  const f = await cardRig(DONE()); f.s.toggleDone(); await flush(); await f.no("reopen", err(409, "state_conflict"));
  eq([!!f.s.data.card.completedAt, f.kinds()], [true, "failed"], "คอลัมน์เต็ม");
});

// ───────── หน้าแรก ─────────
const task = (id, o = {}) => ({ id, title: id, boardId: "b", boardName: "B", columnName: "todo", dueAt: null, ...o });
const item = (id, at = "2026-12-24T00:00:00Z") => ({ id, title: id, note: null, source: "MANUAL", createdAt: at });
const board = (id, o = {}) => ({ id, name: id, unitId: null, starred: false, cardCount: 1, ...o });
async function homeRig({ modern = true, tasks = [], inbox = [], boards = [board("b", { count: { open: 1, late: 0 }, can: true })], owner = false, counts = false } = {}) {
  const w = wires(["systems", "tasks", "inbox", "boards", "counts", "board", "complete", "undo", "dismiss", "reopen", "place", "note", "create"]);
  const notices = [];
  let k = 0;
  const s = new HomeStore({ api: { ...w.api, canReopen: () => modern, canNote: () => modern }, owner, me: "me", newKey: () => `key${++k}`, nowMs: () => 0, sleep: async () => {}, onData: () => {}, onNotice: (n) => notices.push(n), onWritten: () => {} });
  void s.load(); if (counts) void s.loadCounts(); await flush(); await w.ok("systems", [{ id: "s", label: "S" }]);
  await w.ok("tasks", tasks); await w.ok("inbox", inbox); await w.ok("boards", boards);
  return { ...w, s, notices, inbox: () => s.data.inbox.map((x) => x.id).join(""), kinds: () => notices.map((n) => n.kind).join(",") };
}
await test("วงกลม/ปุ่มลงบอร์ดของพนักงานขึ้นจาก viewerCan ทันที ไม่โหลดบอร์ดสักใบ · 403 ยังปิดได้", async () => {
  const r = await homeRig({ tasks: [task("a", { can: true }), task("v", { can: false, boardId: "v" })], inbox: [item("i")], boards: [board("b", { can: true }), board("v", { can: false })] });
  eq([r.s.data.tasks.map((x) => x.tick), r.s.data.boards.map((x) => x.add), r.sent("board").length], [[true, false], [true, false], 0], "สิทธิ์");
  r.s.complete("a"); await flush(); await r.no("complete", err(403, "forbidden")); eq(r.s.data.tasks[0].tick, false, "ถูกปฏิเสธ");
});
await test("จำนวนค้าง: มากับรายการบอร์ด = ไม่เรียก overview · รุ่นก่อน = เรียกหลังรู้รายการ", async () => {
  const r = await homeRig({ counts: true, boards: [board("b", { count: { open: 5, late: 2 } })] }); eq([r.s.data.counts, r.sent("counts").length], [{ b: { open: 5, late: 2 } }, 0], "ใหม่");
  void r.s.loadCounts(); await flush(); eq(r.sent("counts").length, 0, "เปิดแท็บซ้ำ");
  const o = await homeRig({ counts: true, boards: [board("b")] }); eq([o.s.data.counts, o.sent("counts").length], [null, 1], "เก่า"); await o.ok("counts", { b: { open: 1, late: 0 } }); eq(o.s.data.counts.b.open, 1, "ได้จำนวน");
});
await test("ทิ้งงานเข้า รุ่นใหม่: ส่งทันที · ย้อน = inbox.reopen หลังทิ้งสำเร็จ กลับที่เดิม · กดซ้ำไม่ส่งสองครั้ง", async () => {
  const r = await homeRig({ inbox: [item("i", "2026-12-24T02:00:00Z"), item("j"), item("k", "2026-12-23T00:00:00Z")] });
  r.s.dismiss("j"); await flush(); eq([r.inbox(), r.waiting()], ["ik", "dismiss"], "ส่งเลย"); eq(r.s.flush(), false, "ออกจากจอไม่มีอะไรค้าง");
  const u = r.notices[0].undo; r.s.undo(u); r.s.undo(u); await flush(); eq([r.inbox(), r.sent("reopen").length], ["ijk", 0], "รอทิ้งจบก่อน");
  await r.ok("dismiss"); eq(r.sent("reopen").map((c) => c.args.slice(0, 2)), [["s", "j"]], "เปิดคืนครั้งเดียว"); await r.ok("reopen"); eq([r.inbox(), r.kinds()], ["ijk", "dismissed"], "จบ");
});
await test("ก1 งานเข้า ทิ้ง/ย้อนรัว 3 4 5 ครั้งก่อนคำตอบแรก: ลำดับที่ส่งสลับกันพอดี เซิร์ฟเวอร์ลงท้ายตรงกับจอ", async () => {
  for (const n of [3, 4, 5]) {
    const r = await homeRig({ inbox: [item("i")] }); const log = [];
    for (let i = 0; i < n; i++) { if (i % 2) r.s.undo(r.notices.filter((x) => x.undo).at(-1).undo); else r.s.dismiss("i"); await flush(); }
    while (/dismiss|reopen/.test(r.waiting())) { const [kind, extra] = r.waiting().split(",").filter((x) => x !== "inbox"); eq(extra, undefined, "ทีละคำสั่ง"); log.push(kind); await r.ok(kind); }
    eq([log.join(">"), r.inbox()], [Array.from({ length: n }, (_, i) => (i % 2 ? "reopen" : "dismiss")).join(">"), n % 2 ? "" : "i"], `${n} ครั้ง`);
  }
});
await test("ทิ้งงานเข้า รุ่นใหม่: ทิ้งล้ม = กลับมา · ทิ้งล้มแต่กดย้อนไปแล้ว = เงียบ ไม่ส่ง reopen · เปิดคืนล้ม = หายและบอก", async () => {
  const a = await homeRig({ inbox: [item("i")] }); a.s.dismiss("i"); await flush(); await a.no("dismiss", err(500, "internal")); eq([a.inbox(), a.kinds()], ["i", "dismissed,failed"], "ล้ม");
  const b = await homeRig({ inbox: [item("i")] }); b.s.dismiss("i"); b.s.undo(b.notices[0].undo); await flush(); await b.no("dismiss", err(500, "internal")); eq([b.inbox(), b.sent("reopen").length, b.kinds()], ["i", 0, "dismissed"], "ย้อนก่อน");
  const c = await homeRig({ inbox: [item("i")] }); c.s.dismiss("i"); await flush(); await c.ok("dismiss"); c.s.undo(c.notices[0].undo); await flush(); await c.no("reopen", err(409, "state_conflict")); eq([c.inbox(), c.kinds()], ["", "dismissed,failed"], "เปิดคืนล้ม");
});
await test("ทิ้งงานเข้า รุ่นก่อน: ยังหน่วงเหมือนเดิม", async () => {
  const r = await homeRig({ modern: false, inbox: [item("i")] }); r.s.dismiss("i"); await flush(); eq([r.inbox(), r.waiting()], ["", ""], "ยังไม่ส่ง"); eq([r.s.flush(), (await flush(), r.waiting())], [true, "dismiss"], "แถบหาย");
});
await test("รู้รุ่นจากคำตอบอ่าน: ยังไม่เห็นช่องใหม่ = ไม่รับ note ไม่ทิ้งทันที · inbox.reopen ไม่มีจริง = กลับไปหน่วง", async () => {
  const c = createCaps(); eq([c.note(), c.inboxReopen()], [false, false], "เริ่ม"); c.saw(true); eq([c.note(), c.inboxReopen()], [true, true], "ใหม่");
  await c.withFallback("inbox.reopen", async () => { throw err(405, "method_not_allowed"); }, async () => {}); eq([c.note(), c.inboxReopen()], [true, false], "ไม่มีคำสั่ง");
});
await test("จดงานเข้าพร้อมรายละเอียด: รุ่นใหม่ส่ง note · รุ่นก่อนยังกันไว้", async () => {
  const f = { title: "ก", dueAt: null, assigneeUserId: null, detail: "ยาว" };
  eq([newTaskOf(null, f, true).description, newTaskOf(null, f, false)], ["ยาว", "titleOnly"], "แผ่น");
  const r = await homeRig(); const p = r.s.add(null, newTaskOf(null, f, true), "K"); await flush(); eq((await r.ok("note", item("n"))).args, ["s", "ก", "K", "ยาว"], "คำขอ"); await p;
});

const bad = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k3wire-logic", server: gen, total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((r) => r.name) }));
process.exit(bad.length ? 1 : 0);
