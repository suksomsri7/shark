// ข้อสอบตรรกะล้วนของใบ K7a: ตั้งค่าบอร์ด · สมาชิก · ป้าย (settingsStore.ts · settingsApi) กับเซิร์ฟเวอร์จำลองสามรุ่น และคำขอจริงเทียบทะเบียน/ประตูแอปของรุ่นที่ชี้
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k7a-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   🔴 iso.sh ไม่ส่งต่อตัวแปร env — ใส่หลัง iso.sh: bash scripts/iso.sh env SERVER_ROOT=… K5_SRC=… pnpm exec tsx …
//   SERVER_ROOT = รากโค้ดเซิร์ฟเวอร์ (อ่านทะเบียน/schema/ตารางประตูแอปอย่างเดียว) · K5_SRC = โฟลเดอร์โค้ดที่ใส่บั๊กจงใจ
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
const dir = mkdtempSync(join(tmpdir(), "k7a-"));
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["settingsStore", "wire", "people", "menus", "strings", "net", "api"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const M = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { SettingsStore, lastAdmin, sameName, settingsApi, boardCanOf, boardRows, kbTranslate, personName, cardOf, archiveOf, overviewOf, kanbanApi, assignees, accessPreview, accessWords, unitShown } = M;
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");

const err = (status, code = "x", messageEn) => Object.assign(new Error(code), { status, code, messageEn });
const UNKNOWN = () => err(404, "not_found", "No API operation matches this path.");
const flush = async () => { for (let i = 0; i < 80; i++) await Promise.resolve(); };
const results = [];
const eq = (got, want, what) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
async function test(name, fn) {
  let t;
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), 8000); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false, why: e.message }); console.log(`FAIL  ${name} — ${e.message}`); } finally { clearTimeout(t); }
}

const K3H = { rename: true, archive: true, createColumn: true, bulkUpdate: true };
const FULL = { ...K3H, setVisibility: true, setUnit: true, manageMembers: true, createLabel: true, editLabel: true, deleteLabel: true };
const P = (id, role, shop = "STAFF") => ({ userId: id, name: `น.${id}`, role, shop });
const TEAM = () => [P("own", "ADMIN", "OWNER"), P("me", "ADMIN"), P("a", "EDITOR"), P("b", "VIEWER")];
const LABELS = () => [{ id: "l1", name: "ด่วน", color: "AMBER", cards: 4 }, { id: "l2", name: "เอกสาร", color: "BLUE", cards: 0 }];

/** เซิร์ฟเวอร์จำลอง · can = ช่องที่เซิร์ฟเวอร์บอก (null = รุ่นก่อน K3) · hold = คำขอค้างจนสั่งตอบ · กันซ้ำด้วยคีย์ · กติกาผู้ดูแลคนสุดท้ายเหมือน members.ts */
function world({ can = FULL, role = "ADMIN", me = "me", shut = new Set(), hold = false, parts } = {}) {
  const w = { db: { name: "งานร้าน", role, viewerCan: boardCanOf(can), sees: "PRIVATE", unitId: null, unitName: null, members: TEAM(), labels: LABELS(), units: [{ id: "u1", name: "สาขา u1" }] }, log: [], notices: [], late: [], errors: [], gone: 0, heard: 0, reads: 0, slept: [], draws: 0, shut, wait: [], cut: null, readFail: null };
  let k = 0, n = 0; const seen = new Map();
  const gate = () => (w.hold ? new Promise((ok, no) => w.wait.push({ ok, no })) : Promise.resolve());
  w.hold = hold;
  const write = (what, args, key, run) => { w.log.push([what, ...args, key]); const how = w.cut?.(what, w.log.length); return (async () => { await gate(); if (how instanceof Error) throw how; if (seen.has(key) && how !== "lost") return seen.get(key); const r = seen.has(key) ? seen.get(key) : run(); seen.set(key, r); if (how === "lost") throw err(null); return r; })(); };
  const guard = (id) => { const a = w.db.members.filter((m) => m.role === "ADMIN"); if (a.length === 1 && a[0].userId === id) throw err(422, "validation"); };
  const api = {
    read: async () => { w.reads++; const snap = structuredClone(w.db); if (w.holdRead) await new Promise((ok, no) => w.wait.push({ ok, no, read: true })); if (w.readFail) throw w.readFail; return snap; },
    rename: (name, key) => write("rename", [name], key, () => void (w.db.name = name)),
    sees: (x, key) => write("sees", [x], key, () => void (w.db.sees = x)),
    unit: (x, key) => write("unit", [x], key, () => void Object.assign(w.db, { unitId: x, unitName: x && `สาขา ${x}` })),
    addMember: (id, r, key) => write("add", [id, r], key, () => void w.db.members.push(P(id, r, "MANAGER"))),
    setRole: (id, r, key) => write("role", [id, r], key, () => { if (r !== "ADMIN") guard(id); w.db.members.find((m) => m.userId === id).role = r; if (id === me) w.db.role = r; }),
    dropMember: (id, key) => write("drop", [id], key, () => { guard(id); w.db.members = w.db.members.filter((m) => m.userId !== id); if (id === me) w.readFail = err(404, "not_found"); }),
    addLabel: (l, key) => write("label+", [l.name, l.color], key, () => { if (w.db.labels.some((x) => x.name === l.name)) throw err(409, "state_conflict"); const r = { id: `s${++n}`, ...l }; w.db.labels.push({ ...r, cards: 0 }); return r; }),
    editLabel: (id, l, key) => write("label=", [id, l], key, () => void Object.assign(w.db.labels.find((x) => x.id === id), l)),
    dropLabel: (id, key) => write("label-", [id], key, () => void (w.db.labels = w.db.labels.filter((x) => x.id !== id))),
  };
  w.s = new SettingsStore({ api, me, shut, newKey: () => `k${++k}`, sleep: async (ms) => void w.slept.push(ms), onData: (d) => { w.d = d; w.draws++; }, onNotice: (x) => w.notices.push(x), onLoadError: (e) => w.errors.push(e), onGone: () => w.gone++, onWritten: () => w.heard++, onLate: (x, b) => w.late.push([x, b]) });
  w.free = async (e) => { const x = w.wait.shift(); if (e) x.no(e); else x.ok(); await flush(); };
  w.open = async () => { await w.s.load(); await flush(); return w; };
  w.names = () => w.log.map((x) => x[0]).join();
  w.keys = () => w.log.map((x) => x.at(-1));
  w.same = () => { const { role: r, can: _c, ...d } = w.d, { role: r2, viewerCan: _v, ...x } = w.db; eq([r, d], [r2, x], "จอ = ของจริง"); };
  return w;
}
const open = (o) => world(o).open();
const on = (d) => Object.entries(d.can).filter(([, v]) => v).map(([k]) => k).join();
const role = (w, id) => w.d.members.find((m) => m.userId === id)?.role;

// ───────── สิทธิ์ตามรุ่นเซิร์ฟเวอร์ ─────────
await test("รุ่นก่อน (ไม่มี viewerCan) และ K3h: เปิดเฉพาะเปลี่ยนชื่อและเพิ่มป้าย · คำสั่งที่ประตูแอปปิดไม่ขึ้นและสั่งตรงก็ไม่ส่ง", async () => {
  for (const can of [null, K3H]) {
    const w = await open({ can }); eq(on(w.d), "rename,labelAdd", "ผู้ดูแล");
    w.s.setSees("TENANT"); w.s.setUnit({ id: "u", name: "u" }); w.s.setRole("a", "VIEWER"); w.s.dropMember("a"); w.s.dropLabel("l1"); void w.s.addMembers([{ userId: "z", name: "z", shop: "" }], "EDITOR"); await w.s.editLabel("l1", { name: "x", color: "RED" }); await flush();
    eq([w.log, w.notices], [[], []], "ไม่ส่ง"); w.same();
    eq(on((await open({ can, role: "EDITOR" })).d), "labelAdd", "ผู้แก้ไข"); eq(on((await open({ can, role: "VIEWER" })).d), "", "ผู้ดู");
  }
});
await test("เซิร์ฟเวอร์บอกว่าเปิดแล้ว: ขึ้นครบตามบทบาท · บอก false ทีละช่อง = ปิดช่องนั้น · ผู้ดูไม่มีอะไรแม้เซิร์ฟเวอร์บอก true", async () => {
  eq(on((await open()).d), "rename,sees,unit,members,labelAdd,labelEdit,labelDrop", "ผู้ดูแล"); eq(on((await open({ role: "EDITOR" })).d), "labelAdd,labelEdit,labelDrop", "ผู้แก้ไข"); eq(on((await open({ role: "VIEWER" })).d), "", "ผู้ดู");
  const map = { rename: "rename", setVisibility: "sees", setUnit: "unit", manageMembers: "members", createLabel: "labelAdd", editLabel: "labelEdit", deleteLabel: "labelDrop" };
  for (const [key, what] of Object.entries(map)) eq((await open({ can: { ...FULL, [key]: false } })).d.can[what], false, key);
});
await test("เมนูบอร์ด: แถวตั้งค่าบอร์ดขึ้นกับผู้แก้ไขและผู้ดูแล ไม่ขึ้นกับผู้ดู", () => {
  const manage = {}; eq(["ADMIN", "EDITOR", "VIEWER"].map((r) => boardRows({ manage, role: r, starred: null, watching: null }).includes("settings")), [true, true, false], "แถว");
});

// ───────── optimistic / คืนค่า ─────────
await test("ทุกคำสั่ง: ขึ้นจอก่อนได้คำตอบ · สำเร็จแล้วจอเท่าของจริง · บอกจออื่น · ไม่มีแถบรบกวน", async () => {
  const w = await open({ hold: true });
  w.s.setSees("TENANT"); w.s.setUnit({ id: "u1", name: "สาขา u1" }); w.s.setRole("a", "VIEWER"); w.s.dropMember("b"); void w.s.editLabel("l2", { name: "บิล", color: "RED" }); w.s.dropLabel("l1"); void w.s.addLabel({ name: "ใหม่", color: "GREEN" });
  eq([w.d.sees, w.d.unitName, role(w, "a"), role(w, "b") ?? null, w.d.labels.map((l) => [l.name, l.color])], ["TENANT", "สาขา u1", "VIEWER", null, [["บิล", "RED"], ["ใหม่", "GREEN"]]], "จอทันที"); await flush(); eq(w.log.length, 1, "ส่งทีละคำสั่ง");
  for (let i = 0; i < 7; i++) await w.free();
  eq([w.names(), w.heard, w.notices.length, new Set(w.keys()).size], ["sees,unit,role,drop,label=,label-,label+", 7, 0, 7], "ส่ง"); w.same();
  eq(w.log[4][2], { name: "บิล", color: "RED" }, "เนื้อ"); w.hold = false; await w.s.editLabel("l2", { name: "บิล", color: "BLUE" }); eq(w.log.at(-1)[2], { color: "BLUE" }, "ส่งเฉพาะช่องที่เปลี่ยน"); const n = w.log.length; await w.s.editLabel("l2", { name: "บิล", color: "BLUE" }); w.s.setSees("TENANT"); w.s.setRole("a", "VIEWER"); eq(w.log.length, n, "ไม่เปลี่ยน = ไม่ส่ง");
});
await test("เซิร์ฟเวอร์ปฏิเสธคำสั่งกลาง: คืนเฉพาะคำสั่งนั้น คำสั่งอื่นยังอยู่ · บอกครั้งเดียว · อ่านของจริงใหม่", async () => {
  const w = await open(); w.cut = (x) => (x === "role" ? err(422, "validation") : null); w.s.setSees("TENANT"); w.s.setRole("a", "ADMIN"); w.s.dropMember("b"); await flush();
  eq([w.d.sees, role(w, "a"), role(w, "b") ?? null, w.notices.map((x) => x.kind), w.reads], ["TENANT", "EDITOR", null, ["failed"], 2], "ผล"); w.same();
});
await test("ชื่อที่พิมพ์ (บอร์ด/ป้าย): ล้ม = แผ่นได้ข้อผิดพลาด ไม่ขึ้นแถบซ้ำ จอคืนของเดิม · สำเร็จ = จบเงียบ", async () => {
  const w = await open(); w.cut = () => err(409, "state_conflict"); const got = await Promise.allSettled([w.s.rename("ใหม่"), w.s.addLabel({ name: "ก", color: "RED" }), w.s.editLabel("l1", { name: "ข", color: "RED" })]); await flush();
  eq([got.map((x) => x.status), got.every((x) => x.reason?.status === 409), w.notices], [["rejected", "rejected", "rejected"], true, []], "ล้ม"); w.same(); w.cut = null; await w.s.rename("ใหม่"); await flush(); eq([w.d.name, w.db.name], ["ใหม่", "ใหม่"], "สำเร็จ");
});
await test("ผลโหลดเก่าไม่ทับการแก้ที่ยังไม่ตอบ และไม่ทับการแก้ที่จบระหว่างโหลด", async () => {
  const w = await open(); w.holdRead = true; const l = w.s.load(); await flush(); w.holdRead = false; w.s.setSees("TENANT"); await flush(); eq(w.d.sees, "TENANT", "ระหว่างโหลด"); await w.free(); await l; await flush(); eq(w.d.sees, "TENANT", "ผลเก่ามาทีหลัง"); w.same();
  const p = await open({ hold: true }); p.s.setRole("a", "ADMIN"); await flush(); await p.s.load(); eq(role(p, "a"), "ADMIN", "โหลดเสร็จก่อนคำตอบ"); await p.free(); await flush(); eq([role(p, "a"), p.reads], ["ADMIN", 3], "โหลดซ้ำเมื่อส่งครบ"); p.same();
});

// ───────── กดซ้ำ · คีย์กันซ้ำ ─────────
await test("แตะรัวเหมือนเดิม = คำสั่งเดียว · สลับไปมา = ส่งครบทุกครั้งคนละคีย์ จบที่ค่าสุดท้าย", async () => {
  const w = await open({ hold: true }); const l = { name: "ซ้ำ", color: "RED" }; const two = [w.s.addLabel(l), w.s.addLabel(l)]; w.s.dropMember("b"); w.s.dropMember("b"); await flush(); await w.free(); await w.free(); await Promise.all(two); eq([w.names(), w.d.labels.filter((x) => x.name === "ซ้ำ").length], ["label+,drop", 1], "รัว");
  for (const r of ["VIEWER", "ADMIN", "VIEWER"]) w.s.setRole("a", r); await flush(); for (let i = 0; i < 3; i++) await w.free(); eq([w.log.slice(2).map((x) => x[2]), new Set(w.keys()).size, w.db.members.find((m) => m.userId === "a").role], [["VIEWER", "ADMIN", "VIEWER"], 5, "VIEWER"], "สลับ"); w.same();
});
await test("คำตอบหาย: ส่งซ้ำคีย์เดิมเอง ไม่ทำสองครั้ง · เน็ตไม่กลับ = คืนค่า บอก แล้วกดซ้ำใช้คีย์เดิม · ทำอย่างอื่นกับชิ้นนั้นก่อน = คีย์ใหม่", async () => {
  const w = await open(); w.cut = (_, n) => (n === 1 ? "lost" : null); await w.s.addLabel({ name: "ก", color: "RED" }); await flush(); eq([new Set(w.keys()).size, w.log.length, w.db.labels.length], [1, 2, 3], "ส่งซ้ำ"); w.same();
  const o = await open(); o.cut = () => err(null); o.readFail = err(null); o.s.setRole("a", "VIEWER"); await flush(); eq([role(o, "a"), o.notices.map((x) => x.kind)], ["EDITOR", ["failed"]], "คืนค่า"); o.cut = null; o.s.setRole("a", "VIEWER"); await flush(); eq([new Set(o.keys()).size, o.db.members[2].role], [1, "VIEWER"], "คีย์เดิม");
  const x = await open(); x.cut = (_, n) => (n <= 2 ? "lost" : null); x.readFail = err(null); x.s.setRole("a", "VIEWER"); await flush(); x.s.setRole("a", "ADMIN"); await flush(); x.s.setRole("a", "VIEWER"); await flush(); eq([new Set(x.keys()).size, x.db.members[2].role], [3, "VIEWER"], "คีย์ใหม่ (ไม่ได้ผลเก่ากลับมา)");
  const y = await open(); y.cut = (_, n) => (n <= 2 ? "lost" : null); y.s.setRole("a", "VIEWER"); await flush(); await flush(); y.same(); y.db.members[2].role = "EDITOR"; await y.s.load(); y.s.setRole("a", "VIEWER"); await flush(); eq([new Set(y.keys()).size, y.db.members[2].role], [2, "VIEWER"], "เห็นของจริงแล้ว ครั้งต่อไป = คำสั่งใหม่"); y.same();
});
await test("เน็ตหลุด: คำสั่งที่ค้างคิวไม่ส่งต่อ คืนครบ บอกครั้งเดียว · อ่านของจริงซ้ำเองจนได้", async () => {
  const w = await open(); w.cut = () => err(null); w.readFail = err(null); let left = 3; const sleep = w.s.deps.sleep; w.s.deps.sleep = async (ms) => { await sleep(ms); if (!--left) w.readFail = null; }; w.s.setSees("TENANT"); w.s.setRole("a", "VIEWER"); w.s.dropLabel("l1"); await flush(); await flush();
  eq([w.names(), w.notices.length, w.slept.length], ["sees,sees", 1, 3], "หยุด"); w.same();
});

// ───────── ถูกปฏิเสธสิทธิ์ ─────────
await test("403 ขาดสิทธิ์รายข้อ / เซิร์ฟเวอร์ไม่รู้จักคำสั่ง: ปิดข้อนั้นตลอดรอบ (จอใหม่ก็ปิด) บอกครั้งเดียว ข้ออื่นยังได้ · ที่ค้างคิวชนิดเดียวกันไม่ส่ง", async () => {
  for (const e of [err(403, "scope_missing"), UNKNOWN(), err(405, "method_not_allowed")]) {
    const w = await open(); w.cut = (x) => (x === "role" ? e : null); w.s.setRole("a", "VIEWER"); w.s.setRole("b", "EDITOR"); await flush(); await flush();
    eq([w.names(), w.notices, w.d.can.members, w.d.can.labelDrop], ["role", [{ kind: "denied", what: "members" }], false, true], e.code); w.same(); eq((await open({ shut: w.shut })).d.can.members, false, "เข้าจอใหม่");
  }
});
await test("403 เพราะบทบาทเปลี่ยน: ปิดทั้งจอ บอกครั้งเดียว · จอใหม่ถามเซิร์ฟเวอร์ใหม่", async () => {
  const w = await open(); w.cut = () => err(403, "forbidden"); w.s.dropLabel("l1"); await flush(); eq([on(w.d), w.notices, w.d.labels.length], ["", [{ kind: "denied", what: "labelDrop" }], 2], "ปิด"); eq(on((await open({ shut: w.shut })).d).length > 0, true, "จอใหม่");
});

// ───────── สมาชิก ─────────
await test("ผู้ดูแลคนสุดท้ายในรายชื่อ: ลดหรือเอาออกไม่ได้ ไม่ส่งคำขอ (กติกาเดียวกับเซิร์ฟเวอร์) · นับจากที่เห็นบนจอรวมที่ยังไม่ตอบ", async () => {
  const w = await open({ hold: true }); w.db.members = [P("me", "ADMIN"), P("a", "ADMIN"), P("own", "EDITOR", "OWNER")]; await w.s.load(); eq([lastAdmin(w.d.members, "me"), lastAdmin(null, "me")], [false, false], "สองคน"); w.s.setRole("a", "VIEWER"); eq(lastAdmin(w.d.members, "me"), true, "เหลือคนเดียวทันที"); w.s.setRole("me", "EDITOR"); w.s.dropMember("me"); await flush(); await w.free(); eq([w.names(), w.notices], ["role", []], "ไม่ส่ง"); w.same();
});
await test("ลดสิทธิ์ตัวเอง: ต้องถามก่อน (เจ้าของร้านไม่ต้อง) · สำเร็จแล้วอ่านบทบาทใหม่ ปุ่มหายเอง", async () => {
  const w = await open(); eq([w.s.losesAdmin("me", "EDITOR"), w.s.losesAdmin("me", null), w.s.losesAdmin("me", "ADMIN"), w.s.losesAdmin("a", "VIEWER"), (await open({ me: "own" })).s.losesAdmin("own", "VIEWER")], [true, true, false, false, false], "ถาม"); w.s.setRole("me", "EDITOR"); await flush(); await flush(); eq([w.d.role, on(w.d)], ["EDITOR", "labelAdd,labelEdit,labelDrop"], "บทบาทใหม่"); w.same();
});
await test("เอาตัวเองออกจากบอร์ดลับ: เปิดไม่ได้อีก = พาออกจากจอครั้งเดียว ไม่ขึ้นข้อผิดพลาด · จอที่ยังไม่มีข้อมูลเจอ 404 = หน้าผิดพลาด", async () => {
  const w = await open(); w.s.dropMember("me"); await flush(); await flush(); eq([w.gone, w.notices, w.names()], [1, [], "drop"], "ออก"); const f = world(); f.readFail = err(404, "not_found"); await f.open(); eq([f.gone, f.errors.length], [0, 1], "เปิดครั้งแรก");
});
await test("เพิ่มหลายคน: ทีละคำขอ คนละคีย์ · คนที่อยู่แล้วไม่ส่ง (กันลดสิทธิ์โดยไม่ตั้งใจ) · บางคนไม่ได้ = บอกชื่อครั้งเดียว · สำเร็จแล้วอ่านบทบาทในร้าน", async () => {
  const who = (id) => ({ userId: id, name: `น.${id}`, shop: "" }); const w = await open({ hold: true }); void w.s.addMembers([who("me"), who("x"), who("y"), who("z")], "VIEWER"); eq(w.d.members.slice(4).map((m) => [m.userId, m.role, m.shop]), [["x", "VIEWER", ""], ["y", "VIEWER", ""], ["z", "VIEWER", ""]], "จอทันที"); w.cut = (_, n) => (n === 2 ? err(422, "validation") : null); await flush(); for (let i = 0; i < 3; i++) await w.free(); await flush();
  eq([w.names(), w.notices.map((n) => [n.kind, n.names]), role(w, "y") ?? null, w.d.members.find((m) => m.userId === "x").shop], ["add,add,add", [["failed", ["น.y"]]], null, "MANAGER"], "ผล"); w.same();
  const o = await open(); o.cut = () => err(null); await o.s.addMembers([who("x"), who("y")], "EDITOR"); await flush(); eq([o.names(), o.notices.map((n) => n.names)], ["add,add", [["น.x", "น.y"]]], "เน็ตหลุด"); const d = await open(); d.cut = () => err(403, "scope_missing"); await d.s.addMembers([who("x"), who("y")], "EDITOR"); await flush(); eq([d.names(), d.notices.map((n) => n.kind)], ["add", ["denied"]], "ไม่มีสิทธิ์");
});

// ───────── ป้าย ─────────
await test("ชื่อป้ายซ้ำ: เทียบแบบเดียวกับเซิร์ฟเวอร์ (ตรงทุกตัวอักษร) ไม่นับตัวเอง", () => eq([sameName(LABELS(), "ด่วน"), sameName(LABELS(), "ด่วน", "l1"), sameName(LABELS(), "ด่วนมาก"), sameName(null, "ด่วน")], [true, false, false, false], "ซ้ำ"));

// ───────── จอปิดไปก่อน ─────────
await test("ออกจากจอทั้งที่คำสั่งยังไม่ตอบ: ส่งต่อจนจบ · ล้ม = จอถัดไปบอกพร้อมชื่อบอร์ด (รวมแผ่นที่เคยรอผลเอง) · ไม่วาดจอเก่า ไม่โหลดซ้ำ", async () => {
  const w = await open({ hold: true }); w.s.setSees("TENANT"); w.s.dropLabel("l1"); w.s.rename("ใหม่").catch(() => {}); await flush(); w.s.setAlive(false); const [n, r] = [w.draws, w.reads]; await w.free(); await w.free(err(422, "validation")); await w.free(err(409, "state_conflict")); await flush();
  eq([w.names(), w.db.sees, w.notices, w.late.map(([x, b]) => [x.kind, b]), w.draws, w.reads], ["sees,label-,rename", "TENANT", [], [["failed", "งานร้าน"], ["failed", "งานร้าน"]], n, r], "ผล");
});

// ───────── คำขอจริงกับทะเบียน ─────────
const asked = []; let answer = () => ({ data: {} });
globalThis.fetch = async (url, o) => { const u = new URL(url); const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), body: o.body ? JSON.parse(o.body) : {}, h: o.headers }; asked.push(q); const a = answer(q); return { ok: !a.status, status: a.status ?? 200, headers: new Headers(), json: async () => a }; };
const scope = { tenantId: "t", systemId: "s" };
const opOf = (id) => KANBAN_OPS.find((o) => o.id === id);
const opFits = (id, q) => { const op = opOf(id); const { confirm, ...body } = q.body; return [op.method === q.m, new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path), op.input ? op.input.safeParse(op.kind === "danger" ? body : q.body).success : true, op.kind === "danger" ? confirm === true : confirm === undefined]; };
await test("คำขอเขียนทุกตัวตรงทาง/method/schema ของทะเบียนจริง มีคีย์กันซ้ำ ร้าน และระบบ", async () => {
  const a = settingsApi(scope, "b", "all"); const run = [["boards.update", (k) => a.rename("ก", k)], ["boards.update", (k) => a.sees("TENANT", k)], ["boards.update", (k) => a.unit(null, k)], ["boards.members.add", (k) => a.addMember("u", "EDITOR", k)], ["boards.members.update", (k) => a.setRole("u", "ADMIN", k)], ["boards.members.remove", (k) => a.dropMember("u", k)], ["labels.create", (k) => a.addLabel({ name: "ก", color: "AMBER" }, k)], ["labels.update", (k) => a.editLabel("l", { color: "RED" }, k)], ["labels.delete", (k) => a.dropLabel("l", k)]];
  for (const [id, go] of run) { asked.length = 0; await go(`key-${id}`); eq([opFits(id, asked[0]), asked[0].h["Idempotency-Key"], asked[0].h["x-tenant-id"], asked[0].h["X-Shark-System"]], [[true, true, true, true], `key-${id}`, "t", "s"], id); }
});
const K3I = KANBAN_OPS.some((o) => o.id === "boards.access.preview");
await test(`ประตูแอปของรุ่นนี้ (${K3I ? "K3i" : "ก่อน K3i"}): ที่แอปถือว่าเปิด (อ่าน · ชื่อ · เพิ่มป้าย) เปิดจริง · ที่แอปซ่อนไว้: ก่อน K3i ปิด / K3i เปิดครบทุกตัวแต่ยังไม่ส่งช่องสิทธิ์ให้แอป`, async () => {
  eq(["boards.get", "boards.list", "boards.members.list", "labels.list", "boards.update", "labels.create"].filter((id) => !KANBAN_APP_ACCESS.open[id]), [], "เปิด"); const five = ["boards.members.add", "boards.members.update", "boards.members.remove", "labels.update", "labels.delete"]; eq(five.filter((id) => KANBAN_APP_ACCESS.open[id]), K3I ? five : [], "ที่ซ่อน"); const f = KANBAN_APP_ACCESS.open["boards.update"].fields; eq([f.visibility.length > 0, f.unitId.length > 0, f.name ?? null], [K3I, K3I, null], "ช่อง");
  if (K3I) eq((await from("modules/kanban/api/viewer-can.ts")).BOARD_SETTINGS_BUTTONS.on, false, "สวิตช์ปุ่ม (แดง = เปิดให้ผู้ใช้แล้ว)");
});
await test("อ่าน: ผู้ดูแลได้ครบ อีเมลไม่หลุดเข้าแอป · ไม่ใช่ผู้ดูแล = ไม่ขอรายชื่อ · ชื่อสาขาจากรายการบอร์ด · จอรวมบางส่วนล้ม = ว่าง · จอเฉพาะเรื่องล้ม = ข้อผิดพลาด", async () => {
  const reply = (role2, bad = "") => (q) => (bad && q.path.endsWith(bad) ? { status: 500, error: { code: "internal" } } : q.path === "/boards/b" ? { data: { id: "b", name: "ก", role: role2, visibility: "TENANT", unitId: "u1", columns: [], viewerCan: { ...K3H, ขยะ: 1 } } } : q.path === "/boards" ? { data: [{ id: "b", name: "ก", unitId: "u1", unitName: "ป่าตอง", cardCount: 0, starred: false }] } : /\/(fields|card-templates|views)$/.test(q.path) ? { data: [] } : q.path.endsWith("/members") ? { data: [{ userId: "u", name: "น", email: "ลับ@x", role: "ADMIN", tenantRole: "OWNER" }] } : { data: [{ id: "l", name: "ด่วน", color: "AMBER", sortOrder: 0, cardCount: 2 }, { id: "m", name: "เก่า", color: "RED" }] });
  answer = reply("ADMIN"); asked.length = 0; const all = await settingsApi(scope, "b", "all").read(); eq(all, { name: "ก", role: "ADMIN", viewerCan: K3H.rename ? { rename: true, archive: true, createColumn: true, bulkUpdate: true } : 0, sees: "TENANT", unitId: "u1", unitName: "ป่าตอง", members: [{ userId: "u", name: "น", role: "ADMIN", shop: "OWNER" }], labels: [{ id: "l", name: "ด่วน", color: "AMBER", cards: 2 }, { id: "m", name: "เก่า", color: "RED", cards: null }], fields: [], templates: [], views: [] }, "ครบ");
  eq(asked.every((q) => q.m === "GET"), true, "อ่านอย่างเดียว"); answer = reply("EDITOR"); asked.length = 0; eq([(await settingsApi(scope, "b", "members").read()).members, asked.map((q) => q.path)], [null, ["/boards/b"]], "ผู้แก้ไข"); answer = reply("ADMIN", "/members"); eq((await settingsApi(scope, "b", "all").read()).members, null, "จอรวม"); eq(await settingsApi(scope, "b", "members").read().then(() => "ได้", (e) => e.status), 500, "จอสมาชิก"); answer = reply("ADMIN", "/labels"); eq(await settingsApi(scope, "b", "labels").read().then(() => "ได้", (e) => e.status), 500, "จอป้าย");
});
await test("ชื่อสาขา: boards.get บอก (แม้เป็น null) = ไม่อ่านรายการบอร์ด · รุ่นก่อน = อ่านรายการบอร์ดตามเดิม", async () => {
  const run = async (more) => { asked.length = 0; answer = (q) => ({ data: q.path === "/boards/b" ? { id: "b", name: "ก", role: "EDITOR", unitId: "u1", columns: [], ...more } : q.path === "/boards" ? [{ id: "b", unitName: "จากรายการ" }] : [] }); const r = await settingsApi(scope, "b", "all").read(); return [r.unitName, asked.some((q) => q.path === "/boards")]; };
  eq([await run({ unitName: "ป่าตอง" }), await run({ unitName: null }), await run({})], [["ป่าตอง", false], [null, false], ["จากรายการ", true]], "ทาง");
});
await test("แถวสาขา: ถามรายชื่อเฉพาะผู้ดูแลที่เปลี่ยนได้ · โหลดไม่ได้ (403/ล้ม) = ซ่อนแถว จอยังเปิดได้ · ไม่มีสาขา = ดูได้ไม่มีปุ่ม (เว้นแต่บอร์ดยังผูกสาขาเก่า)", async () => {
  const run = async (role2, can, units) => { asked.length = 0; answer = (q) => (q.path === "/units" ? units : { data: q.path === "/boards/b" ? { id: "b", name: "ก", role: role2, unitId: null, unitName: null, columns: [], viewerCan: can } : [] }); const r = await settingsApi(scope, "b", "all").read(); return [asked.some((q) => q.path === "/units"), r.units === undefined ? "ไม่ถาม" : r.units, unitShown(r)]; };
  const U = [{ id: "u1", name: "ป่าตอง" }]; eq([await run("ADMIN", K3H, { data: U }), await run("EDITOR", FULL, { data: U }), await run("ADMIN", FULL, { data: U }), await run("ADMIN", FULL, { status: 403, error: { code: "scope_missing" } }), await run("ADMIN", FULL, { status: 500 })], [[false, "ไม่ถาม", true], [false, "ไม่ถาม", true], [true, U, true], [true, null, false], [true, null, false]], "อ่าน");
  const can = async (units, unitId = null) => { const w = world(); Object.assign(w.db, { units, unitId }); await w.open(); return w.d.can.unit; }; eq([await can(U), await can(null), await can([]), await can([], "เก่า"), await can(undefined)], [true, false, false, true, false], "ปุ่ม"); eq(unitShown({ unitId: "u", unitName: null }), false, "ไม่รู้ชื่อ");
});
await test("ดูผลก่อนเปลี่ยนว่าใครเห็น: คำขอตรงทะเบียน (รุ่นที่มี) · ไม่มีคำสั่ง ล้ม หรือคำตอบไม่ครบ = null ไม่โยน · รู้แล้วว่าไม่มีคำสั่ง = ไม่ถามอีก", async () => {
  const P1 = { losing: 3, gaining: 0, losingAssignees: 1, mirrorsElsewhere: 2 }; const urls = []; const f0 = globalThis.fetch; globalThis.fetch = (u, o) => (urls.push(new URL(u).search), f0(u, o)); answer = () => ({ data: P1 }); asked.length = 0;
  eq([await accessPreview(scope, "b", { visibility: "PRIVATE" }), await accessPreview(scope, "b", { unitId: null }), await accessPreview(scope, "b", { unitId: "u1" }), urls], [P1, P1, P1, ["?visibility=PRIVATE", "?unitId=none", "?unitId=u1"]], "คำขอ"); globalThis.fetch = f0; if (K3I) { const op = opOf("boards.access.preview"); eq([op.method, op.path, urls.every((u) => op.input.safeParse(Object.fromEntries(new URLSearchParams(u))).success), !!KANBAN_APP_ACCESS.open[op.id]], [asked[0].m, "/boards/{id}/access-preview", true, true], "ทะเบียน"); }
  const say = async (a) => { answer = () => a; return accessPreview(scope, "b", { visibility: "TENANT" }); }; eq([await say({ status: 500 }), await say({ status: 403, error: { code: "scope_missing" } }), await say({ data: { losing: 1 } }), await say({ data: null }), await say({ status: 404, error: { code: "not_found", message_en: "No API operation matches this path." } })], [null, null, null, null, null], "ล้ม"); const n = asked.length; eq([await say({ data: P1 }), asked.length], [null, n], "ไม่ถามซ้ำ");
  const w = (p) => accessWords(p).map((x) => kbTranslate("th", x.key, { n: x.n })); eq([w(null), w(P1), w({ losing: 0, gaining: 5, losingAssignees: 0, mirrorsElsewhere: 2 }), w({ losing: 0, gaining: 0, losingAssignees: 0, mirrorsElsewhere: 2 })], [[], ["3 คนจะเปิดบอร์ดนี้ไม่ได้อีก", "ในนั้น 1 คนยังมีงานค้างในบอร์ดนี้", "การ์ดที่สะท้อนไปบอร์ดอื่น 2 ใบ คนของบอร์ดนั้นยังเห็นต่อ"], ["5 คนจะเปิดบอร์ดนี้ได้เพิ่ม"], ["ไม่มีใครเสียหรือได้การมองเห็นเพิ่ม"]], "คำ");
});
await test("ข้อความ: สองภาษาครบทุกคีย์ที่จอประกอบชื่อเอง ไม่มีชื่อระบบเก่า", () => {
  const keys = [...["ADMIN", "EDITOR", "VIEWER"].flatMap((r) => [`access${r}`, `access${r}Sub`]), ...["SLATE", "BLUE", "GREEN", "AMBER", "RED", "PURPLE"].map((x) => `color${x}`)]; for (const lang of ["th", "en"]) for (const k of keys) if (!kbTranslate(lang, k)) throw new Error(`${lang} ${k}`);
});

await test("คนที่ยังไม่ตั้งชื่อ: อีเมล/เบอร์/รหัสที่เซิร์ฟเวอร์ใส่มาในช่องชื่อไม่ถึงจอทุกทาง (สมาชิก · แผ่นเลือกคน · การ์ด · ความเห็น · ไฟล์ · คลัง · ภาพรวม) · ชื่อปกติไม่ถูกแตะ", async () => {
  const W = "พนักงานที่ยังไม่ตั้งชื่อ"; eq([personName("a@b.co", "user1234"), personName("๐๘๑-234 5678", "user1234"), personName("user1234", "user1234"), personName(null, "user1234"), personName(" ", "user1234"), personName("a@b.co")], [...Array(5).fill(`${W} (1234)`), W], "แทน"); eq(["นิด @ป่าตอง", "สมชาย 2", " ธนา "].map((n) => personName(n, "user1234")), ["นิด @ป่าตอง", "สมชาย 2", "ธนา"], "คงเดิม");
  const bad = { userId: "user1234", name: "puk@shop.co" }; const clean = (what, x) => { const j = JSON.stringify(x); if (j.includes("@")) throw new Error(`${what} มีอีเมล ${j}`); if (!j.includes(W)) throw new Error(`${what} ไม่มีคำแทน ${j}`); };
  answer = (q) => ({ data: q.path.endsWith("/table") ? { rows: [{ id: "1", assignees: [bad] }] } : q.path === "/boards/b" ? { id: "b", name: "ก", role: "ADMIN", columns: [] } : q.path.endsWith("/labels") ? [] : [{ ...bad, email: "puk@shop.co", role: "EDITOR", tenantRole: "STAFF" }] });
  clean("สมาชิก", (await settingsApi(scope, "b", "members").read()).members); clean("ผู้รับผิดชอบ", await kanbanApi.assignable(scope, "b")); clean("ชื่อบนบอร์ด", await kanbanApi.people(scope, "b")); clean("เพิ่มคน", await assignees(scope, "b"));
  const old = answer; answer = (q) => (q.path.endsWith("/assignees") ? { status: 404, error: { code: "not_found", message_en: "No API operation matches this path." } } : old(q)); clean("ผู้รับผิดชอบ (รุ่นก่อน)", await kanbanApi.assignable(scope, "b"));
  const at = "2024-01-01T00:00:00Z"; const c = cardOf("c", { title: "t", board: { id: "b", name: "B" }, column: { id: "x" }, completedAt: null, assignees: [bad], labels: [] }, { description: null, dueAt: null, status: "ACTIVE", checklists: [], comments: [{ id: "m", body: "x", author: bad, createdAt: at, automationRuleId: null, aiGenerated: false }], attachments: [{ id: "f", name: "f", contentType: "image/png", url: "u", isCover: false, uploadedBy: { name: bad.name }, createdAt: at }], mirror: { isMirror: false } }); clean("การ์ด", c.people); clean("ความเห็น", c.comments); clean("ไฟล์", c.files);
  clean("คลัง", archiveOf({ cards: [{ id: "1", title: "t", archivedAt: at, archivedBy: { name: bad.name }, columnName: null }], columns: [] })); clean("ภาพรวม", overviewOf({ rows: [{ id: "1", title: "t", boardName: "B", columnId: "x", dueAt: null, assignees: [{ name: bad.name }] }], total: 1, boards: [] }));
});
await test("เมนูบอร์ด: ไม่มีแถวเปลี่ยนชื่อซ้ำ · ทุกคนที่เปลี่ยนชื่อได้เข้าตั้งค่าบอร์ดได้", async () => { for (const can of [null, K3H, FULL]) for (const r of ["ADMIN", "EDITOR", "VIEWER"]) { const d = (await open({ can, role: r })).d; const rows = boardRows({ manage: { rename: d.can.rename }, role: r, starred: null, watching: null }); eq([rows.includes("rename"), !d.can.rename || rows.includes("settings")], [false, true], r); } });
await test("ลบป้าย: อ่านจาก viewerCan.deleteLabel อย่างเดียว — ไม่มีช่อง/ปิด = ซ่อนทั้งผู้แก้ไขและผู้ดูแล แม้แก้ป้ายได้", async () => { const { deleteLabel: _, ...rest } = FULL; for (const r of ["ADMIN", "EDITOR"]) for (const can of [null, K3H, rest, { ...FULL, deleteLabel: false }]) { const w = await open({ can, role: r }); w.s.dropLabel("l1"); await flush(); eq([w.d.can.labelDrop, w.log.length], [false, 0], r); } eq((await open()).d.can.labelDrop, true, "เปิด"); });

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k7a-logic", server: SERVER.split("/").at(-1), total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
