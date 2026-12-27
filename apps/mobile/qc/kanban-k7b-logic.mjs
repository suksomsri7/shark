// ข้อสอบตรรกะล้วนของใบ K7b: กฎอัตโนมัติ (รายการ · สวิตช์ · ลบ · ประวัติ) และรายงาน — rulesStore.ts · reports.ts · gate.ts · wire/api กับทะเบียนจริง
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7b-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   🔴 ต้องผ่าน `pnpm exec tsx` เท่านั้น — สั่งด้วย `node` ตรงล้มเพราะข้อสอบนำเข้าไฟล์ .ts ของเซิร์ฟเวอร์ (ทะเบียนคำสั่ง · describeRule · serialize)
//   ตัวแปรสภาพแวดล้อม (ใส่หน้า pnpm): SERVER_ROOT=/root/projects/shark-native-kanban (ตรวจกับเซิร์ฟเวอร์รุ่นถัดไป · ไม่ใส่ = production = worktree นี้) · K5_SRC=<โฟลเดอร์สำเนา src/features/kanban ที่ใส่บั๊กจงใจ> (ข้อสอบต้องแดง)
//   ถ้าห่อด้วย iso.sh: iso.sh ไม่ส่งต่อ env — ใส่หลัง iso.sh: bash scripts/iso.sh env SERVER_ROOT=… K5_SRC=… pnpm exec tsx …
//   🔴 คำตอบจำลองสร้างจากรูปของเซิร์ฟเวอร์จริง: boardRow (serialize.ts) · describeRule/describeAction (automation.ts) · เทมเพลตข้อความล้ม executeActions (ตรวจว่ายังอยู่ในโค้ดเซิร์ฟเวอร์ ไม่งั้นแดง) · รูป overview (overview.ts)
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const dir = mkdtempSync(join(tmpdir(), "k7b-"));
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["rulesStore", "rulesPick", "reportsStore", "pillsScroll", "reports", "gate", "wire", "people", "strings", "net", "api"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const M = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { ReportsStore, pillScrollTo, settleMenu, sheetBack, rulesMenuShut, closeRulesMenu, RulesStore, RunsStore, rulesPick, dropEnd, sentenceOf, shutWhy, shutEntry, whenText, ruleOf, runOf, runsOf, safeReason, rulesApi, runsApi, reportsApi, blockOf, shutBy, isShut, resetGate, openRows, openBars, lateRows, people, loadBars, weeks, ageBars, ageCols, kbTranslate, REPORT_TABS, TAB_KEY } = M;
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
const { describeRule, describeAction } = await from("modules/kanban/automation.ts");
const { boardRow } = await from("modules/kanban/api/serialize.ts");
const serverSrc = (f) => readFileSync(join(SERVER, "src/lib/modules/kanban", f), "utf8");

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

const R = (id, name, enabled, runs = 0) => ({ id, name, kind: "RULE", enabled, runs, sentence: `เมื่อ… ให้ทำ ${name}` });
const RULES = () => [R("r1", "งานเสร็จแล้วแจ้งเจ้าของ", true, 3), R("r2", "งานด่วนมอบให้ผู้จัดการ", true, 2), R("r3", "ปุ่มลัด", false, 1)];

/** เซิร์ฟเวอร์จำลอง · hold = คำขอเขียนค้างจนสั่งตอบ · cut(what, n) = ทำให้คำขอที่ n ล้ม/หาย · กันซ้ำด้วยคีย์ */
function world({ hold = false } = {}) {
  const w = { db: RULES(), log: [], notices: [], blocked: [], errors: [], data: [], slept: [], wait: [], cut: null, reads: 0, readFail: null, written: 0, hold };
  let k = 0; const seen = new Map();
  const gate = () => (w.hold ? new Promise((ok, no) => w.wait.push({ ok, no })) : Promise.resolve());
  const write = (what, args, key, run) => { w.log.push([what, ...args, key]); const how = w.cut?.(what, w.log.length); return (async () => { await gate(); if (how instanceof Error) throw how; if (seen.has(key) && how !== "lost") return seen.get(key); const r = seen.has(key) ? seen.get(key) : run(); seen.set(key, r); if (how === "lost") throw err(null); return r; })(); };
  const api = {
    list: async () => { w.reads++; if (w.readFail) throw w.readFail; return structuredClone(w.db); },
    toggle: (id, on, key) => write("toggle", [id, on], key, () => { const r = w.db.find((x) => x.id === id); if (!r) throw err(404, "not_found"); r.enabled = on; }),
    drop: (id, key) => write("drop", [id], key, () => { if (!w.db.some((x) => x.id === id)) throw err(404, "not_found"); w.db = w.db.filter((x) => x.id !== id); }),
  };
  w.s = new RulesStore({ api, newKey: () => `k${++k}`, sleep: async (ms) => void w.slept.push(ms), onData: (d) => w.data.push(d), onNotice: (x) => w.notices.push(x), onLoadError: (e) => w.errors.push(e), onBlocked: (e) => w.blocked.push(e), onWritten: () => w.written++ });
  w.free = async (e) => { const x = w.wait.shift(); if (e) x.no(e); else x.ok(); await flush(); };
  w.open = async () => { await w.s.load(); await flush(); return w; };
  w.on = () => Object.fromEntries(w.s.data.map((r) => [r.id, r.enabled]));
  w.keys = () => w.log.map((x) => x.at(-1));
  return w;
}
const open = (o) => world(o).open();

// ───────── รายการ + แปลงคำตอบ ─────────
await test("รายการกฎ: เอาเฉพาะช่องที่จอใช้ · ไม่เก็บเงื่อนไข/การกระทำ (มีที่อยู่เว็บฮุค) · ประโยคจากเซิร์ฟเวอร์แสดงตามนั้น · รุ่นก่อนไม่มีประโยค/จำนวน = null", () => {
  const raw = { id: "a", name: "ก", kind: "SCHEDULED", enabled: true, runsThisMonth: 4, sentence: " ทุกวัน 08:00 ให้ทำ ยิงเว็บฮุคไป https://x.example/hook?token=SECRET ", conditions: [{ field: "x" }], actions: [{ type: "webhook", params: { url: "https://x.example/hook?token=SECRET" } }], scheduleCron: "0 8 * * *" };
  const r = ruleOf(raw); eq(Object.keys(r).sort(), ["enabled", "id", "kind", "name", "runs", "sentence"], "ช่อง"); eq([r.runs, r.kind, r.sentence.startsWith("ทุกวัน")], [4, "SCHEDULED", true], "ค่า");
  if (JSON.stringify(r).includes("actions") || JSON.stringify(r).includes("conditions")) throw new Error("เก็บการกระทำเข้าแอป");
  eq(ruleOf({ id: "b", name: "ข", enabled: false }), { id: "b", name: "ข", kind: "RULE", enabled: false, runs: null, sentence: null }, "รุ่นก่อน"); eq(ruleOf({ id: "c", name: "ค", kind: "ZZZ", enabled: true }).kind, "RULE", "ชนิดแปลก");
});
await test("เปิดจอ: อ่านรายการครั้งเดียว · ล้ม = ข้อผิดพลาดบนจอ ลองใหม่ได้ · 403/ไม่รู้จักคำสั่ง = ปิดทางเข้า (onBlocked) และไม่มีรายการ", async () => {
  const w = await open(); eq([w.s.data.map((r) => r.id), w.reads, w.errors], [["r1", "r2", "r3"], 1, [null]], "อ่าน");
  const f = world(); f.readFail = err(500, "internal"); await f.open(); eq([f.s.data, f.errors.length, f.blocked.length], [null, 1, 0], "ล้ม"); f.readFail = null; await f.s.load(); await flush(); eq(f.s.data.length, 3, "ลองใหม่");
  for (const e of [err(403, "scope_missing"), UNKNOWN()]) { const x = world(); x.readFail = e; await x.open(); eq([x.s.data, x.blocked.length, x.s.can], [null, 1, false], "ปิด"); }
});

// ───────── สวิตช์ ─────────
await test("สวิตช์: ขึ้นจอก่อนได้คำตอบ · สำเร็จแล้วจอเท่าของจริง · บอกจออื่น · ไม่มีแถบรบกวน", async () => {
  const w = await open({ hold: true }); w.s.toggle("r3"); eq(w.on().r3, true, "ทันที"); await flush(); await w.free(); eq([w.log.map((x) => x.slice(0, 3)), w.written, w.notices, w.on().r3, w.db.find((x) => x.id === "r3").enabled], [[["toggle", "r3", true]], 1, [], true, true], "ส่ง");
  w.hold = false; w.s.toggle("r1"); await flush(); eq([w.on().r1, w.db[0].enabled], [false, false], "ปิดกฎ");
});
await test("สวิตช์ล้ม: กลับค่าเดิม + บอกเหตุพร้อมชื่อกฎ ครั้งเดียว · กฎอื่นไม่กระทบ · อ่านของจริงใหม่หลังล้ม", async () => {
  const w = await open(); w.cut = () => err(500, "internal"); const r0 = w.reads; w.s.toggle("r1"); w.s.toggle("r3"); await flush();
  eq([w.on(), w.notices.map((n) => [n.kind, n.rule]), w.reads > r0], [{ r1: true, r2: true, r3: false }, [["failed", "งานเสร็จแล้วแจ้งเจ้าของ"], ["failed", "ปุ่มลัด"]], true], "กลับ");
});
await test("แตะรัว: ความตั้งใจล่าสุดชนะ · แตะสองครั้งก่อนส่ง = กลับที่เดิมไม่ส่งเลย · แตะระหว่างที่คำสั่งแรกยังค้าง = ส่งตามลำดับ ผลสุดท้ายตรงที่แตะ", async () => {
  const w = await open({ hold: true }); w.s.toggle("r1"); w.s.toggle("r1"); await flush(); eq([w.log.length, w.on().r1, w.wait.length], [0, true, 0], "ไม่ส่ง");
  const x = await open({ hold: true }); x.s.toggle("r2"); await flush(); x.s.toggle("r2"); await flush(); await x.free(); await x.free(); await flush();
  eq([x.log.map((q) => [q[1], q[2]]), x.on().r2, x.db[1].enabled], [[["r2", false], ["r2", true]], true, true], "ลำดับ");
});
await test("เน็ตหลุดกลางทาง: ส่งซ้ำด้วยคีย์เดิม (เซิร์ฟเวอร์ทำครั้งเดียว) · ทำอย่างอื่นกับกฎนั้นแล้วคีย์ใหม่", async () => {
  const w = await open(); w.cut = (what, n) => (n === 1 ? "lost" : null); w.s.toggle("r3"); await flush(); eq([w.log.length, new Set(w.keys()).size, w.db[2].enabled, w.notices], [2, 1, true, []], "ส่งซ้ำ");
  w.cut = () => err(500, "internal"); w.s.toggle("r1"); await flush(); w.cut = null; w.s.toggle("r1"); await flush(); eq(new Set(w.keys()).size, 3, "คำสั่งใหม่ = คีย์ใหม่");
});
await test("เซิร์ฟเวอร์ปฏิเสธสวิตช์: 403 = ปิดสวิตช์ทั้งจอ + บอกครั้งเดียว + สั่งปิดทางเข้า · กฎที่หายไปแล้ว (404) = บอกว่าถูกลบ", async () => {
  const w = await open(); w.cut = () => err(403, "scope_missing"); w.s.toggle("r1"); await flush(); eq([w.on().r1, w.notices.map((n) => n.kind), w.blocked.length, w.s.can], [true, ["denied"], 1, false], "ปฏิเสธ"); w.cut = null; w.s.toggle("r2"); await flush(); eq([w.log.length, w.on().r2], [1, true], "ไม่ส่งต่อ");
  const u = await open(); u.cut = () => UNKNOWN(); u.s.toggle("r1"); await flush(); eq([u.blocked.length, u.s.can], [1, false], "ไม่มีคำสั่ง");
  const g = await open(); g.cut = () => err(404, "not_found"); g.s.toggle("r1"); await flush(); eq(g.notices.map((n) => [n.kind, n.rule]), [["gone", "งานเสร็จแล้วแจ้งเจ้าของ"]], "ถูกลบ");
});

// ───────── ลบ ─────────
await test("ลบกฎ: รอผลจริง (ย้อนไม่ได้) · สำเร็จ = หายจากจอ · ล้ม = ยังอยู่ + คืนข้อผิดพลาดให้แผ่นแสดง · 404 = ถือว่าลบแล้ว · 403 = ปิด", async () => {
  const w = await open(); eq([await w.s.drop("r2"), w.s.data.map((r) => r.id), w.db.length, w.written], [null, ["r1", "r3"], 2, 1], "สำเร็จ");
  w.cut = () => err(500, "internal"); const e = await w.s.drop("r1"); eq([e.status, w.s.data.map((r) => r.id)], [500, ["r1", "r3"]], "ล้ม"); w.cut = null;
  eq([await w.s.drop("r1"), w.s.data.map((r) => r.id)], [null, ["r3"]], "ลองใหม่");
  const g = await open(); g.cut = () => err(404, "not_found"); eq([await g.s.drop("r1"), g.s.data.length], [null, 2], "404");
  const d = await open(); d.cut = () => err(403, "scope_missing"); const x = await d.s.drop("r1"); eq([x.status, d.s.can, d.blocked.length], [403, false, 1], "403"); eq((await d.s.drop("r2")).status, 403, "ไม่ส่งต่อ"); eq(d.log.length, 1, "ส่งครั้งเดียว");
  const h = await open(); h.cut = (what, n) => (n === 1 ? "lost" : null); eq([await h.s.drop("r1"), new Set(h.keys()).size], [null, 1], "หลุดแล้วส่งซ้ำคีย์เดิม");
});
await test("ลบหลังสวิตช์ที่ค้างอยู่: ส่งตามลำดับ (สวิตช์ก่อน ลบทีหลัง) · ไม่โหลดทับระหว่างเขียน", async () => {
  const w = await open({ hold: true }); w.s.toggle("r1"); const p = w.s.drop("r1"); await flush(); await w.free(); await w.free(); await p; eq([w.log.map((x) => x[0]), w.s.data.map((r) => r.id)], [["toggle", "drop"], ["r2", "r3"]], "ลำดับ");
});

// ───────── ประวัติ ─────────
const RUN = (i, o = {}) => ({ id: `n${i}`, rule: "กฎ", ok: true, at: "2024-12-24T09:00:00+07:00", card: null, fail: null, why: null, ...o });
function runWorld(pages) {
  const w = { calls: [], states: [], pages };
  w.s = new RunsStore({ api: { page: async (c) => { w.calls.push(c); const p = w.pages[w.calls.length - 1]; if (p instanceof Error) throw p; return p; } }, onState: (s) => w.states.push(s) });
  return w;
}
await test("ประวัติ: หน้าแรก + โควตา · เลื่อนโหลดเพิ่มตาม nextCursor · แถวซ้ำข้ามหน้าไม่ขึ้นสองที · หมดแล้วไม่ถามอีก", async () => {
  const w = runWorld([{ items: [RUN(1), RUN(2)], nextCursor: "c1", usage: { used: 6, limit: 1000 } }, { items: [RUN(2), RUN(3)], nextCursor: null, usage: { used: 7, limit: 1000 } }]);
  await w.s.load(); eq([w.s.state.items.length, w.s.state.more, w.s.state.usage], [2, true, { used: 6, limit: 1000 }], "แรก"); await Promise.all([w.s.next(), w.s.next()]);
  eq([w.calls, w.s.state.items.map((x) => x.id), w.s.state.more, w.s.state.usage.used], [[null, "c1"], ["n1", "n2", "n3"], false, 7], "ถัดไป"); await w.s.next(); eq(w.calls.length, 2, "หมดแล้ว");
});
await test("ประวัติล้ม: หน้าแรกล้ม = ไม่มีรายการ+ข้อผิดพลาด โหลดใหม่ได้ · หน้าถัดไปล้ม = รายการเดิมอยู่ ลองใหม่ได้ ไม่ข้ามหน้า", async () => {
  const w = runWorld([err(500, "internal"), { items: [RUN(1)], nextCursor: "c1", usage: null }, err(500, "internal"), { items: [RUN(2)], nextCursor: null, usage: null }]);
  await w.s.load(); eq([w.s.state.items, w.s.state.error.status], [null, 500], "แรกล้ม"); await w.s.load(); eq(w.s.state.error, null, "ใหม่");
  await w.s.next(); eq([w.s.state.items.length, w.s.state.error.status, w.s.state.busy], [1, 500, false], "ถัดไปล้ม"); await w.s.next(true); eq([w.s.state.items.map((x) => x.id), w.calls], [["n1", "n2"], [null, null, "c1", "c1"]], "ลองหน้าเดิม");
});
await test("แถวประวัติ: สำเร็จ/ล้มเป็นคำ · ล้ม = ขั้นที่ + ชื่อขั้น + เหตุที่ปลอดภัย · เว็บฮุคไม่บอกเหตุ · ข้อความระบบ/ที่อยู่ไม่ถึงจอ · กฎที่ลบแล้วเป็น null", () => {
  const f = (detail, o = {}) => runOf({ id: "x", ruleName: "กฎ", status: "FAILED", detail, createdAt: "2024-12-24T09:00:00Z", ...o });
  eq(f("การกระทำที่ 2 (ย้ายไปคอลัมน์): คอลัมน์เต็ม (5/5)"), { ...f("การกระทำที่ 2 (ย้ายไปคอลัมน์): คอลัมน์เต็ม (5/5)"), ok: false, fail: { step: 2, what: "ย้ายไปคอลัมน์" }, why: "คอลัมน์เต็ม (5/5)" }, "ขั้น");
  eq(f("การกระทำที่ 1 (ยิงเว็บฮุคไป): connect ECONNREFUSED 10.0.0.5:443 https://hook.example/x"), { ...f("การกระทำที่ 1 (ยิงเว็บฮุคไป): x"), fail: { step: 1, what: "webhook" }, why: null }, "เว็บฮุค");
  for (const bad of ["Error: boom at foo (/app/x.js:1)", "ดู https://x.example/a", "บรรทัด 1\nบรรทัด 2", "x".repeat(200), "Prisma failed"]) eq(f(`การกระทำที่ 3 (แจ้งเตือน): ${bad}`).why, null, bad.slice(0, 20));
  eq(safeReason(" ปลายทางไม่รับ "), "ปลายทางไม่รับ", "ปกติ"); eq([f(null).fail, f(null).why], [null, null], "ไม่มีรายละเอียด");
  const ok = runOf({ id: "y", ruleName: "กฎที่ถูกลบไปแล้ว", status: "OK", detail: "ทำสำเร็จ https://secret.example/t", cardTitle: "ใบ 1", createdAt: "2024-12-24T09:00:00Z" }); eq([ok.ok, ok.rule, ok.card, ok.why, ok.fail, JSON.stringify(ok).includes("secret")], [true, null, "ใบ 1", null, null, false], "สำเร็จ");
  eq(runsOf({ items: [], nextCursor: null, usage: { used: "x" } }).usage, null, "โควตาไม่ครบ"); eq(runsOf({ items: [], nextCursor: "c", usage: { used: 3, limit: 9 } }), { items: [], nextCursor: "c", usage: { used: 3, limit: 9 } }, "โควตา");
});
await test("เวลาของแถว: วันนี้ · เมื่อวาน · วันที่ — เวลาไทยทั้งสองภาษา", () => {
  const now = Date.parse("2024-12-24T12:00:00+07:00"); eq([whenText("2024-12-24T09:05:00+07:00", now, "th"), whenText("2024-12-23T23:30:00+07:00", now, "th"), whenText("2024-12-20T08:00:00+07:00", now, "th"), whenText("2024-12-24T09:05:00+07:00", now, "en")], ["วันนี้ 09:05", "เมื่อวาน 23:30", "20 ธ.ค. 08:00", "Today 09:05"], "เวลา");
});

// ───────── ทางเข้า / สิทธิ์ ─────────
await test("ทางเข้า: 403 = ไม่มีสิทธิ์ · ไม่รู้จักคำสั่ง = รุ่นเซิร์ฟเวอร์ · เน็ตหลุด/5xx = ไม่ใช่การปิด · ปิดแล้วจำ · ไม่มีคำสั่ง = ทุกบอร์ดของร้าน · ไม่ข้ามคนหรือร้าน", () => {
  eq([blockOf(err(403, "scope_missing")), blockOf(err(403, "forbidden")), blockOf(UNKNOWN()), blockOf(err(500)), blockOf(err(null)), blockOf(err(404, "not_found", "ไม่พบบอร์ด")), blockOf(err(405, "method_not_allowed"))], ["scope", "denied", "missing", null, null, null, "missing"], "แยก (scope_missing = ขาดสิทธิ์ระดับร้าน · forbidden = ไม่ใช่ผู้ดูแลบอร์ดนี้)");
  resetGate(); shutBy("u:t", "rules:b1", "denied"); eq([isShut("u:t", "rules:b1"), isShut("u:t", "rules:b2"), isShut("u2:t", "rules:b1"), isShut("u:t2", "rules:b1")], [true, false, false, false], "เฉพาะบอร์ด");
  shutBy("u:t", "rules:b9", "missing"); eq([isShut("u:t", "rules:b2"), isShut("u:t", "rules:*"), isShut("u:t", "reports")], [true, true, false], "ทั้งร้าน"); shutBy("u:t", "reports", "denied"); eq(isShut("u:t", "reports"), true, "รายงาน"); resetGate();
});

// ───────── คำขอจริงกับทะเบียน ─────────
const asked = []; let answer = () => ({ data: {} });
globalThis.fetch = async (url, o) => { const u = new URL(url); const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), search: u.searchParams, body: o.body ? JSON.parse(o.body) : {}, h: o.headers }; asked.push(q); const a = answer(q); return { ok: !a.status, status: a.status ?? 200, headers: new Headers(), json: async () => a }; };
const scope = { tenantId: "t", systemId: "s" };
const opOf = (id) => KANBAN_OPS.find((o) => o.id === id);
const opFits = (id, q, extra = {}) => { const op = opOf(id); const { confirm, ...body } = q.body; const input = { ...body, ...Object.fromEntries(q.search), ...extra }; return [op.method === q.m, new RegExp(`^${op.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path), op.input ? op.input.safeParse(input).success : true, op.kind === "danger" ? confirm === true : confirm === undefined]; };
await test("คำขอตรงทาง/method/schema ของทะเบียนจริง · มีคีย์กันซ้ำ ร้าน ระบบ · ลบส่ง confirm + เหตุผล · ไม่มีคำขอเขียนอื่นนอกสวิตช์กับลบ", async () => {
  const a = rulesApi(scope, "b1"); answer = (q) => ({ data: q.m === "GET" ? [{ id: "r", name: "ก", enabled: true, kind: "RULE", runsThisMonth: 1, sentence: "ส", actions: [{ type: "webhook" }] }] : { ok: true } });
  const run = [["automation.rules.list", () => a.list(), "GET"], ["automation.rules.toggle", () => a.toggle("r", true, "key-t"), "PUT"], ["automation.rules.delete", () => a.drop("r", "key-d"), "DELETE"]];
  for (const [id, go, m] of run) { asked.length = 0; const r = await go(); eq(opFits(id, asked[0]), [true, true, true, true], id); eq([asked[0].m, asked[0].h["x-tenant-id"], asked[0].h["X-Shark-System"], m === "GET" || !!asked[0].h["Idempotency-Key"]], [m, "t", "s", true], `${id} หัว`); if (id.endsWith("list")) eq(Object.keys(r[0]).sort(), ["enabled", "id", "kind", "name", "runs", "sentence"], "แปลง"); }
  asked.length = 0; await a.drop("r", "k"); eq(asked[0].body, { confirm: true, reason: "ลบกฎจากแอป Lekha" }, "เนื้อลบ"); eq(asked[0].body.reason.length >= 5, true, "เหตุผลยาวพอ");
  asked.length = 0; answer = () => ({ data: { items: [], nextCursor: null, usage: { used: 1, limit: 2 } } }); await runsApi(scope, "b1").page("cur"); eq(opFits("automation.runs.list", asked[0]), [true, true, true, true], "ประวัติ"); eq([asked[0].search.get("cursor"), asked[0].search.get("take")], ["cur", "30"], "cursor"); asked.length = 0; await runsApi(scope, "b1").page(null); eq(asked[0].search.has("cursor"), false, "หน้าแรกไม่มี cursor");
  for (const [id, go] of [["reports.overdue", () => reportsApi.overdue(scope, "b")], ["reports.workload", () => reportsApi.workload(scope, "b")], ["reports.throughput", () => reportsApi.throughput(scope, "b", 8)], ["reports.aging", () => reportsApi.aging(scope, "b")]]) { asked.length = 0; await go(); eq(opFits(id, asked[0]), [true, true, true, true], id); eq(asked[0].search.get("boardId"), "b", `${id} บอร์ด`); }
  asked.length = 0; await reportsApi.workload(scope, null); eq(asked[0].search.has("boardId"), false, "ทุกบอร์ดไม่ส่ง boardId"); asked.length = 0; await reportsApi.throughput(scope, null, 8); eq(asked[0].search.get("weeks"), "8", "สัปดาห์");
});
await test("ประตูแอปของรุ่นนี้: คำสั่งที่จอเรียกเปิดทั้งหมด · ส่งออก CSV ไม่ถูกเรียก · กฎ: รายการต้องผู้ดูแลบอร์ด+สิทธิ์ (guard) · ประวัติต้องมีสิทธิ์ตั้งกฎ", async () => {
  const need = ["automation.rules.list", "automation.rules.toggle", "automation.rules.delete", "automation.runs.list", "reports.overdue", "reports.workload", "reports.throughput", "reports.aging"];
  eq(need.filter((id) => !KANBAN_APP_ACCESS.open[id]), [], "เปิด"); eq(opOf("automation.rules.delete").kind, "danger", "ลบ = danger"); eq(!!KANBAN_APP_ACCESS.open["automation.rules.list"].guard, true, "guard"); eq(KANBAN_APP_ACCESS.open["automation.rules.list"].can, ["kanban.automation.manage"], "สิทธิ์");
  const src = (await import("node:fs")).readFileSync(join(SRC, "api.ts"), "utf8"); eq(/reports\/export|\/export/.test(src), false, "ไม่เรียกส่งออก"); // สร้าง/แก้/ทดลองกฎเข้ามาในใบ K7c (ข้อสอบ kanban-k7c-logic.mjs)
});

// ───────── รายงาน ─────────
// ───────── ก1: แท็บ "ค้าง" ───────── รูปคำตอบสร้างจากเซิร์ฟเวอร์จริง: boardRow (serialize.ts) = ไม่มี openCount · รุ่นถัดไปเติม openCount/overdueCount ใน boards.list (ops/boards.ts) · overview (overview.ts: boards[].count = ค้างทั้งหมดไม่ขึ้นกับตัวกรอง · groups[{key: boardId, rowIds}] = เฉพาะบอร์ดที่มีการ์ดตรงตัวกรอง)
const OPEN_WORLD = [{ id: "a", name: "ก", open: 8, late: 2 }, { id: "b", name: "ข", open: 4, late: 0 }, { id: "c", name: "ค", open: 0, late: 0 }];
const boardsSrc = serverSrc("api/ops/boards.ts");
const SERVER_SENDS_OPEN = /openCount: n\?\.open/.test(boardsSrc); // รุ่นถัดไปส่งเอง · production ไม่ส่ง
const boardsAnswer = (list) => list.map((b) => ({ ...boardRow({ id: b.id, name: b.name, description: null, color: "blue", unitId: null, visibility: "TENANT", status: "ACTIVE", starred: false, createdAt: new Date(), updatedAt: new Date(), _count: { cards: b.open } }), ...(SERVER_SENDS_OPEN ? { openCount: b.open, overdueCount: b.late } : {}) }));
const overviewAnswer = (list, q) => { const only = q.search.get("board"); const pool = only ? list.filter((b) => b.id === only) : list; return { rows: [], total: pool.reduce((n, b) => n + b.late, 0), page: 1, pageSize: 1, boards: list.map((b) => ({ id: b.id, name: b.name, color: "blue", count: b.open })), ...(q.search.get("group") === "board" ? { groups: pool.filter((b) => b.late > 0).map((b) => ({ key: b.id, label: b.name, rowIds: Array.from({ length: b.late }, (_, i) => `${b.id}${i}`) })) } : {}), totals: { open: 12, overdue: 2, dueToday: 0, dueWeek: 0 } }; };
const openRun = async (list, overview = null) => { asked.length = 0; answer = (q) => (q.path === "/boards" ? { data: boardsAnswer(list), viewerCan: { createBoard: true } } : q.path === "/overview" ? (overview ? overview(q) : { data: overviewAnswer(list, q) }) : { data: {} }); const r = await reportsApi.open(scope); return { r, paths: asked.map((q) => q.path) }; };
await test("แท็บค้าง (ก1): boards.list ไม่ส่งตัวเลข (production) ⇒ ถอยไปใช้ overview ต่อบอร์ด · รุ่นที่ส่งเอง = ไม่ถามซ้ำ · เลือกบอร์ดแล้วตัวเลขเปลี่ยนตามบอร์ดจริง", async () => {
  const x = await openRun(OPEN_WORLD); eq(x.paths, SERVER_SENDS_OPEN ? ["/boards"] : ["/boards", "/overview"], "คำขอ");
  const all = openRows(x.r.boards, null, x.r.counts); eq(all, [{ id: "a", name: "ก", open: 8, late: 2 }, { id: "b", name: "ข", open: 4, late: 0 }, { id: "c", name: "ค", open: 0, late: 0 }], "ทุกบอร์ด");
  eq([openRows(x.r.boards, "a", x.r.counts)[0].late, openRows(x.r.boards, "b", x.r.counts)[0].late, openRows(x.r.boards, "a", x.r.counts)[0].open], [2, 0, 8], "เลือกบอร์ดแล้วเปลี่ยน");
  if (!SERVER_SENDS_OPEN) { eq(opFits("overview", asked[1]), [true, true, true, true], "overview ตรงทะเบียน"); eq([asked[1].search.get("group"), asked[1].search.get("due")], ["board", "overdue"], "ตัวกรอง"); eq(x.r.counts, { a: { open: 8, late: 2 }, b: { open: 4, late: 0 }, c: { open: 0, late: 0 } }, "counts"); }
  else eq(x.r.counts, null, "รุ่นที่ส่งเอง ไม่ใช้ counts");
  eq(openBars(all).map((b) => [b.n, b.part]), [[8, 1], [4, 0.5], [0, 0]], "แท่ง");
});
await test("แท็บค้าง: ร้านที่ไม่มีบอร์ด = [] (จอว่างปกติ ไม่ใช่ null/ข้อความ 'เซิร์ฟเวอร์รุ่นนี้…') · ไม่ยิง overview เปล่า ๆ · ไม่มีตัวเลขเลย (ไม่มีคำสั่ง/ไม่มีสิทธิ์) = null ไม่เดา · เซิร์ฟเวอร์ล้ม = โยนให้จอแสดงผิดพลาด", async () => {
  const e = await openRun([]); eq([e.paths, openRows(e.r.boards, null, e.r.counts)], [["/boards"], []], "ไม่มีบอร์ด");
  eq([openRows([], "x", null), openRows([{ id: "a", name: "ก", openCount: 1 }], "zzz", null)], [[], []], "บอร์ดที่เลือกไม่อยู่ในรายการ = ว่าง");
  if (!SERVER_SENDS_OPEN) {
    const m = await openRun(OPEN_WORLD, () => ({ status: 404, error: { code: "not_found", message_en: "No API operation matches this path." } })); eq([m.r.counts, openRows(m.r.boards, null, m.r.counts)], [null, null], "ไม่มีคำสั่ง");
    const d = await openRun(OPEN_WORLD, () => ({ status: 403, error: { code: "scope_missing", message_en: "x" } })); eq(openRows(d.r.boards, null, d.r.counts), null, "ไม่มีสิทธิ์");
    let thrown = null; try { await openRun(OPEN_WORLD, () => ({ status: 500, error: { code: "internal", message_en: "x" } })); } catch (x) { thrown = x; } eq(thrown?.status, 500, "5xx โยนต่อ");
  }
  eq([openRows([{ id: "a", name: "ก" }], null), openRows([{ id: "a", name: "ก", openCount: 1 }, { id: "b", name: "ข" }], null), openRows([{ id: "a", name: "ก", openCount: 1 }, { id: "b", name: "ข" }], null, { a: { open: 1, late: 0 } })], [null, null, null], "ขาดตัวเลขของบอร์ดใด = null ไม่เดา");
});
await test("ภาระงาน: แท่งตามจำนวนค้าง ใหญ่สุด = เต็ม · ยังไม่มีคนรับ = คำแทน แตะไม่ได้ · ชื่อที่เป็นอีเมล/เบอร์ไม่ถึงจอ", () => {
  const p = people({ rows: [{ userId: "u1", name: "ธนา", open: 12, overdue: 3, dueWeek: 2, done30d: 9 }, { userId: "u2", name: "puk@shop.co", open: 6, overdue: 0, dueWeek: 1, done30d: 0 }, { userId: "none", name: "ไม่มีผู้รับผิดชอบ", open: 3, overdue: 1, dueWeek: 0, done30d: 0 }] }, "th");
  eq(p.map((x) => [x.name, x.userId]), [["ธนา", "u1"], ["พนักงานที่ยังไม่ตั้งชื่อ (u2)", "u2"], ["ยังไม่มีคนรับ", null]], "ชื่อ"); eq(loadBars(p).map((b) => [b.n, b.part]), [[12, 1], [6, 0.5], [3, 0.25]], "แท่ง"); eq(p[0], { key: "u1", userId: "u1", name: "ธนา", open: 12, late: 3, week: 2, done: 9 }, "ตัวเลขตามเซิร์ฟเวอร์");
  eq(people({ rows: [] }, "en"), [], "ว่าง"); eq(people({ rows: [{ userId: "none", name: "", open: 1, overdue: 0, dueWeek: 0, done30d: 0 }] }, "en")[0].name, "Unassigned", "อังกฤษ");
});
await test("เลยกำหนด · ผลงาน · อายุงาน: แปลงตรงตามเซิร์ฟเวอร์ (ไม่คิดซ้ำ) · สัปดาห์ล่าสุด = สัปดาห์นี้ (ขึ้นก่อน) · ช่วงอายุไม่รู้จักข้าม", () => {
  eq(lateRows({ total: 3, rows: [{ cardId: "c1", title: "ก", boardName: "บ", columnName: "รอ", daysOverdue: 4, assignees: [{ userId: "u1", name: "ธนา" }, { userId: "u2", name: "a@b.co" }] }, { cardId: "c2", title: "ข", boardName: "บ", columnName: "รอ", daysOverdue: 0 }] }), [{ id: "c1", title: "ก", sub: "บ · รอ · ธนา · พนักงานที่ยังไม่ตั้งชื่อ (u2)", days: 4 }, { id: "c2", title: "ข", sub: "บ · รอ", days: 0 }], "แถว");
  const w = weeks({ weeks: Array.from({ length: 10 }, (_, i) => ({ weekStart: `2024-${i < 5 ? "10" : "11"}-${String(7 + (i % 5) * 7).padStart(2, "0")}`, created: i, completed: i * 2 })) }, "th"); eq([w.length, w[0].label, w[0].completed, w[0].partCompleted, w.at(-1).created], [8, "สัปดาห์นี้", 18, 1, 2], "สัปดาห์ (ล่าสุดขึ้นก่อน — สัปดาห์นี้อยู่จอแรก)");
  const a = { buckets: [{ key: "0-7", count: 6 }, { key: "8-14", count: 3 }, { key: "15-30", count: 0 }, { key: "31+", count: 1 }, { key: "99", count: 5 }], byColumn: [{ boardName: "บ", columnName: "รอ", open: 4, avgDays: 12.34, maxDays: 40 }] };
  eq(ageBars(a, "th").map((b) => [b.label, b.n, b.part]), [["ไม่เกิน 7 วัน", 6, 1], ["8–14 วัน", 3, 0.5], ["15–30 วัน", 0, 0], ["เกิน 30 วัน", 1, 1 / 6]], "ช่วง"); eq(ageCols(a, "th"), [{ key: "0", title: "บ · รอ", open: 4, line: "เฉลี่ย 12.3 วัน · นานสุด 40 วัน" }], "คอลัมน์");
});
await test("ข้อความ: สองภาษาครบทุกคีย์ที่จอใช้ · ทุกแท็บมีชื่อ · ไม่มีคำว่า Shark · ไม่มีปุ่มสร้าง/ส่งออกในข้อความ", () => {
  const keys = [...REPORT_TABS.map((k) => TAB_KEY[k]), ...["RULE", "CARD_BUTTON", "BOARD_BUTTON", "SCHEDULED", "DUE_DATE"].map((k) => `ruleKind${k}`), "ageB0", "ageB1", "ageB2", "ageB3", "rulesTitle", "reportsTitle", "runOk", "runFail", "runWebhook", "noRules", "noRulesSub", "rulesNote", "dropRuleNote", "repWorkloadHint", "cannotRules"];
  for (const lang of ["th", "en"]) for (const k of keys) { const s = kbTranslate(lang, k); if (!s) throw new Error(`${lang} ${k}`); if (/shark/i.test(s)) throw new Error(`Shark ใน ${k}`); }
  for (const lang of ["th", "en"]) for (const k of ["rulesNote", "noRulesSub"]) if (/ส่งออก|export/i.test(kbTranslate(lang, k))) throw new Error(`${k} พูดถึงสิ่งที่ยังทำไม่ได้`);
});

// ───────── ก2: เลือกบอร์ดโหมด pick + 403 ───────── (ประตูแอป: ขาดสิทธิ์ระดับร้าน = 403 scope_missing app-gateway.ts:102 · ไม่ใช่ผู้ดูแลบอร์ด = 403 forbidden)
/** จำลอง RulesShell + useRules.onBlocked: เปิดบอร์ดที่เลือก → อ่านรายการ → ถูกปฏิเสธ = shutBy → เลือกอีกใบ (ใช้ rulesPick/blockOf/shutBy ตัวจริง) */
function walk({ boards, first = "pick", fail, sys = "kb1", keep = false }) {
  if (!keep) resetGate(); const owner = "u:t"; const why = (w) => shutWhy(owner, w); let calls = 0, p;
  for (let i = 0; i < 60; i++) { p = rulesPick({ boards, first, picked: null, why }); if (!p.current || p.note) break; calls++; const e = fail(p.current); const b = e && blockOf(e); if (!b) break; shutBy(owner, `rules:${p.current}`, b); }
  settleMenu(p.allShut, owner, sys); // ตัวเดียวกับที่ useRulesPick (จอ) เรียก
  return { calls, note: p.note, current: p.current, menuHidden: rulesMenuShut(owner, sys) };
}
const BS = [{ id: "b1", name: "ก" }, { id: "b2", name: "ข" }, { id: "b3", name: "ค" }];
await test("เลือกบอร์ด (ก2): ขาดสิทธิ์ตั้งกฎระดับร้าน (scope_missing) = ถามครั้งเดียว · จอ 'ไม่มีสิทธิ์' (ไม่ใช่ 'ไม่มีบอร์ด') · แถวเมนูหายทันที", () => {
  eq(walk({ boards: BS, fail: () => err(403, "scope_missing") }), { calls: 1, note: "denied", current: null, menuHidden: true }, "ร้านมี 3 บอร์ด ยิงครั้งเดียว");
});
await test("เลือกบอร์ด (ก2): ถูกปฏิเสธรายบอร์ด (forbidden) ครบทุกใบ = จอ 'ไม่มีสิทธิ์' + แถวเมนูหาย · ใบแรกปฏิเสธใบสองได้ = เข้าใบสอง ไม่ปิดเมนู · ไม่มีคำสั่ง = 'ยังใช้ในแอปไม่ได้' ถามครั้งเดียว", () => {
  eq(walk({ boards: BS, fail: () => err(403, "forbidden") }), { calls: 3, note: "denied", current: null, menuHidden: true }, "ปฏิเสธครบ");
  eq(walk({ boards: BS, fail: (id) => (id === "b1" ? err(403, "forbidden") : null) }), { calls: 2, note: null, current: "b2", menuHidden: false }, "ใบสองได้");
  eq(walk({ boards: BS, fail: () => UNKNOWN() }), { calls: 1, note: "missing", current: null, menuHidden: true }, "ไม่มีคำสั่ง");
});
await test("เลือกบอร์ด: ร้านไม่มีบอร์ด = 'none' (จอว่างบอกขั้นถัดไป) · ยังโหลดรายชื่อไม่เสร็จ = ยังไม่ตัดสิน · เข้าจากตั้งค่าบอร์ดแล้วโดนปฏิเสธ = ไม่มีสิทธิ์ · ปฏิเสธใบหนึ่งไม่กระทบอีกใบ", () => {
  eq(walk({ boards: [], fail: () => null }), { calls: 0, note: "none", current: null, menuHidden: false }, "ไม่มีบอร์ด");
  eq(rulesPick({ boards: null, first: "pick", picked: null, why: () => null }).note, null, "กำลังโหลด");
  eq(walk({ boards: BS, first: "b2", fail: () => err(403, "forbidden") }), { calls: 1, note: "denied", current: null, menuHidden: false }, "ระบุบอร์ด");
  resetGate(); shutBy("u:t", "rules:b1", "denied"); eq(rulesPick({ boards: BS, first: "b2", picked: null, why: (w) => shutWhy("u:t", w) }).current, "b2", "อีกใบยังใช้ได้"); resetGate();
});

// ───────── ข1: จอกฎวาดใหม่ไม่หยุด — React จริง + hook ตัวที่จอใช้ ─────────
const H = await reactHost({ build, src: SRC, mobile: join(HERE, ".."), files: ["useRulesPick", "gate"] });
const rulesScreen = readFileSync(join(HERE, "../app/(app)/kanban/rules/[boardId].tsx"), "utf8");
await test("ปิดเมนูซ้ำ (ข1): settleMenu ด้วยผลเดิมคืน true ครั้งแรกครั้งเดียว · ระบบอื่น/คนอื่นนับแยก · ยังไม่ครบทุกบอร์ด = false", () => {
  resetGate(); eq([1, 2, 3].map(() => settleMenu(true, "u:t", "kb1")), [true, false, false], "ซ้ำ"); eq([settleMenu(true, "u:t", "kb2"), settleMenu(true, "u2:t", "kb1"), settleMenu(false, "u3:t", "kb1")], [true, true, false], "แยก"); shutBy("u4:t", "rules:b1", "scope"); eq(settleMenu(true, "u4:t", "kb1"), false, "ปิดทั้งร้านอยู่แล้ว"); resetGate();
});
await test("จอกฎด้วย React จริง (ข1): ทุกบอร์ดตอบ 403 = วาดไม่เกิน 3 ครั้งแล้วนิ่ง เมนูปิด · วาดซ้ำจากพ่อ (ก้อนรายชื่อใหม่ทุกครั้ง) ก็ไม่วน · เปิดได้/สิทธิ์ระดับร้าน/ยังโหลด = ครั้งเดียว · จอใช้ hook นี้จริง", async () => {
  const at = (boards, first = "pick") => ({ boards, first, picked: null, owner: "u:t", sys: "kb1" });
  H.M.resetGate(); for (const b of BS) H.M.shutBy("u:t", `rules:${b.id}`, "denied");
  const a = await H.mount(H.M.useRulesPick, at(BS)); await settle(150); if (a.error || a.renders > 3) throw new Error(`วาด ${a.renders} ครั้ง ${a.error?.message ?? ""}`); eq([a.value.note, a.value.allShut, H.M.rulesMenuShut("u:t", "kb1"), H.M.rulesMenuShut("u:t", "kb2")], ["denied", true, true, false], "ผล");
  const n = a.renders; for (let i = 0; i < 5; i++) await a.set(at(structuredClone(BS))); eq(a.renders - n, 5, "วาดเท่าที่พ่อสั่ง"); await a.unmount();
  H.M.resetGate(); const b = await H.mount(H.M.useRulesPick, at(BS)); eq([b.renders, b.value.current], [1, "b1"], "เปิดได้"); H.M.shutBy("u:t", "rules:b1", "denied"); b.value.redraw(); await settle(); eq([b.renders, b.value.current], [2, "b2"], "ใบถัดไป"); H.M.shutBy("u:t", "rules:b2", "scope"); b.value.redraw(); await settle(150); eq([b.renders, b.value.note], [3, "denied"], "ระดับร้าน"); await b.unmount();
  H.M.resetGate(); const c = await H.mount(H.M.useRulesPick, at(null)); eq([c.renders, c.value.note], [1, null], "กำลังโหลด"); await c.unmount();
  if (!rulesScreen.includes("useRulesPick({ boards, first, picked, owner, sys })") || /settleMenu|rulesPick\(/.test(rulesScreen)) throw new Error("จอไม่ได้ใช้ hook ตัวนี้");
});

await test("ปิดแถวเมนูกฎ (น3): ปิดเฉพาะระบบนี้ของคนนี้ร้านนี้ · แถวกฎในตั้งค่าบอร์ด (ต่อบอร์ด) ไม่ถูกปิด · บอร์ดที่สร้างทีหลังเปิดได้ · ไม่ค้างข้ามคน/ร้าน/ระบบ · ปฏิเสธระดับร้านปิดทั้งร้านถูกต้อง", () => {
  walk({ boards: BS, fail: () => err(403, "forbidden") }); // ผู้ใช้ u:t ร้านนี้ ระบบ kb1: ทุกบอร์ดปฏิเสธครบ
  eq([rulesMenuShut("u:t", "kb1"), rulesMenuShut("u:t", "kb2"), rulesMenuShut("u2:t", "kb1"), rulesMenuShut("u:t2", "kb1")], [true, false, false, false], "เมนูปิดเฉพาะระบบนี้/คนนี้/ร้านนี้");
  eq([isShut("u:t", "rules:b-new"), isShut("u:t", "rules:b4"), shutWhy("u:t", "rules:b-new")], [false, false, null], "บอร์ดที่สร้างทีหลัง/ใบอื่น ยังเปิดได้ (แถวตั้งค่าบอร์ดไม่หาย)");
  eq(rulesPick({ boards: [...BS, { id: "b-new", name: "ใหม่" }], first: "pick", picked: null, why: (w) => shutWhy("u:t", w) }).current, "b-new", "บอร์ดใหม่ถูกเลือกได้");
  walk({ boards: BS, fail: () => err(403, "scope_missing") }); // ขาดสิทธิ์ระดับร้าน = ปิดทั้งร้านตามเดิม (ไม่ใช่ปิดกว้างเกิน)
  eq([rulesMenuShut("u:t", "kb2"), rulesMenuShut("u2:t", "kb2")], [true, false], "ระดับร้านครอบทุกระบบของคนนี้ ไม่ครอบคนอื่น");
  resetGate(); closeRulesMenu("u:t", "kb1"); eq([isShut("u:t", "rules:b1"), isShut("u:t", "rules:*"), rulesMenuShut("u:t", "kb1")], [false, false, true], "แยกคีย์");
  resetGate();
});

// ───────── ก3: ลบกฎแล้วปิดแผ่น ─────────
await test("ผลลบกฎ (ก3): แผ่นของกฎนั้นยังเปิด = ปิดเมื่อสำเร็จ / ล้มแสดงในแผ่น · ปิดแผ่นไปแล้วหรือเปิดกฎใบอื่นอยู่ = ไม่ปิดแผ่นใบอื่น และผลล้มขึ้นแถบ (ไม่เงียบ ไม่ไปโผล่ในกฎใบอื่น)", () => {
  eq([dropEnd(null, "r1", "r1"), dropEnd(null, "r1", "r2"), dropEnd(null, "r1", null)], [{ close: true, fail: null }, { close: false, fail: null }, { close: false, fail: null }], "สำเร็จ");
  eq([dropEnd(err(500), "r1", "r1"), dropEnd(err(500), "r1", "r2"), dropEnd(err(500), "r1", null)], [{ close: false, fail: "sheet" }, { close: false, fail: "bar" }, { close: false, fail: "bar" }], "ล้ม");
});
await test("ลบกฎ (น1): ระหว่างรอผล (busy) ปุ่มยกเลิก/ย้อนไม่พาออกจากขั้นถามแบบเงียบ · ผลล้มไม่ขึ้นในแผ่นที่มองไม่เห็นข้อความ = ขึ้นแถบเสมอ", () => {
  eq([sheetBack(true, true), sheetBack(true, false), sheetBack(false, false), sheetBack(false, true)], ["stay", "ask", "close", "close"], "ย้อน");
  // ผลล้มกับแผ่นเปิดที่กฎใบนี้แต่ไม่ได้อยู่ขั้นถาม (ไม่มีช่องแสดงข้อความ) = แถบ
  eq([dropEnd(err(500), "r1", "r1", true), dropEnd(err(500), "r1", "r1", false), dropEnd(err(500), "r1", null, true)].map((x) => x.fail), ["sheet", "bar", "bar"], "ล้มไม่เงียบ");
  eq(dropEnd(null, "r1", "r1", false), { close: true, fail: null }, "สำเร็จยังปิดแผ่น");
});
await test("ลบกฎ (ก3): ล้มขณะแผ่นปิด = ได้ข้อผิดพลาดกลับให้ผู้เรียกแจ้ง (store ไม่เงียบเอง) · กฎยังอยู่บนจอ · ผลของกฎใบหนึ่งไม่ทำให้อีกใบเปลี่ยน", async () => {
  const w = await open({ hold: true }); const p = w.s.drop("r1"); await flush(); w.s.toggle("r2"); await flush(); await w.free(err(500, "internal")); await w.free(); await p; await flush();
  const e = await p; eq([e.status, w.s.data.map((r) => r.id), w.on().r2], [500, ["r1", "r2", "r3"], false], "ล้มแล้วกฎยังอยู่ · สวิตช์ของอีกใบเดินตามปกติ"); eq(w.notices.filter((n) => n.kind === "failed" && n.rule === "งานเสร็จแล้วแจ้งเจ้าของ").length, 0, "store ไม่ประกาศผลลบเอง (ผู้เรียกแจ้งตามแผ่นที่เปิดอยู่)");
});

// ───────── ก4 + ควรแก้ 1: ข้อความล้มของประวัติ / อีเมลในประโยค (รูปจริงของเซิร์ฟเวอร์) ─────────
const AUTO = serverSrc("automation.ts");
await test("รูปข้อความล้มของเซิร์ฟเวอร์ยังเป็นแบบที่แอปจับ (automation.ts executeActions: `${prefix}การกระทำที่ ${i+1} (${actionKindLabel}): ${why}` · prefix = `${detailPrefix} · ` · กฎ DUE_DATE ใช้ dayKey `due:YYYY-MM-DD`)", () => {
  for (const needle of ["const detail = `${prefix}การกระทำที่ ${i + 1} (${actionKindLabel(action)}): ${why}`", "const prefix = detailPrefix ? `${detailPrefix} · ` : \"\"", "const dayKey = `due:${bkkDateStr(today)}`", "return s.split(\" \")[0] ?? a.type", "throw new Error(`ปลายทางตอบรหัส ${res.status}`)"]) if (!AUTO.includes(needle)) throw new Error(`โค้ดเซิร์ฟเวอร์เปลี่ยน ข้อสอบต้องปรับ: ${needle}`);
});
/** สร้างข้อความล้มด้วยเทมเพลตเดียวกับเซิร์ฟเวอร์ + ชื่อขั้นจาก describeAction ตัวจริง */
const serverFail = (prefix, i, action, why) => `${prefix ? `${prefix} · ` : ""}การกระทำที่ ${i + 1} (${describeAction(action).split(" ")[0]}): ${why}`;
const MOVE = { type: "move_column", params: { columnId: "c1" } }, HOOK = { type: "webhook", params: { url: "https://hook.shop.example/x?token=SECRET" } }, NOTI = { type: "notify", params: { to: "assignees", message: "ครบกำหนดแล้ว" } };
const failOf = (detail) => runOf({ id: "x", ruleName: "กฎ", status: "FAILED", detail, createdAt: "2026-12-26T09:00:00Z" });
await test("ประวัติล้ม (ก4): กฎตามวันครบกำหนด (ขึ้นต้น due:…) แยกขั้น/ชื่อขั้น/เหตุได้เหมือนกฎอื่น · ไม่มี 'due:' หลุดถึงจอ", () => {
  const f = failOf(serverFail("due:2026-12-26", 0, MOVE, "คอลัมน์เต็ม (5/5)")); eq([f.fail, f.why], [{ step: 1, what: "ย้ายไปคอลัมน์" }, "คอลัมน์เต็ม (5/5)"], "due + ย้าย");
  eq(JSON.stringify(failOf(serverFail("due:2026-12-26", 1, NOTI, "ร้านนี้ยังไม่มีเจ้าของที่จะลงชื่อความเห็นอัตโนมัติได้"))).includes("due:"), false, "ไม่มี due:");
  const g = failOf(serverFail("", 1, NOTI, "การกระทำนี้ต้องทำกับการ์ด แต่กฎนี้ไม่ได้ผูกกับการ์ดใบไหน")); eq([g.fail, g.why], [{ step: 2, what: "แจ้งเตือนผู้รับผิดชอบ" }, "การกระทำนี้ต้องทำกับการ์ด แต่กฎนี้ไม่ได้ผูกกับการ์ดใบไหน"], "ไม่มี prefix");
});
await test("ประวัติล้ม (ก4): เว็บฮุคไม่บอกเหตุทุกรูป (มี/ไม่มี due: · ปลายทางตอบรหัส · ข้อความเครือข่ายดิบ · จับรูปไม่ได้แต่พูดถึงเว็บฮุค) · ไม่มีโฮสต์/URL/ข้อความระบบถึงจอ", () => {
  for (const prefix of ["", "due:2026-12-26"]) for (const why of ["ปลายทางตอบรหัส 500", "TypeError: fetch failed", "getaddrinfo EAI_AGAIN hook.shop.example", "connect ECONNREFUSED 10.0.0.5:443", "ที่อยู่เว็บฮุคนี้ใช้ไม่ได้ hook.shop.example"]) { const f = failOf(serverFail(prefix, 0, HOOK, why)); eq([f.fail, f.why], [{ step: 1, what: "webhook" }, null], `${prefix}|${why}`); }
  eq([failOf("เว็บฮุคตอบช้า hook.shop.example").why, failOf("due:2026-12-26 · ยิงเว็บฮุคล้ม").fail, failOf("ปลายทางเว็บฮุคของร้านไม่ตอบกลับ").why, failOf("ปลายทางเว็บฮุคของร้านไม่ตอบกลับ").fail], [null, null, null, null], "จับรูปไม่ได้แต่มีคำว่าเว็บฮุค (แม้เป็นไทยล้วน)");
});
await test("เหตุที่ล้มเป็นรายการอนุญาต (ก4): ไทยล้วนสั้น ๆ เท่านั้น · อักษรละติน/โฮสต์/IP/พอร์ต/@/หลายบรรทัด/ยาวเกิน = ไม่ขึ้นจอ · ข้อความไทยของเซิร์ฟเวอร์จริงผ่านตรงตัว", () => {
  for (const bad of ["fetch failed", "TypeError: fetch failed", "getaddrinfo EAI_AGAIN hook.shop.example", "ปลายทาง hook.shop.example ไม่ตอบ", "ต่อ 10.0.0.5 ไม่ได้", "ต่อ localhost:3000 ไม่ได้", "ติดต่อ a@b.co ไม่ได้", "บรรทัด 1\nบรรทัด 2", "ก".repeat(141), "Prisma error ขัดข้อง", "ล้ม `x`", "ดู https://x.example/a"]) eq(safeReason(bad), null, bad.slice(0, 24));
  // ข้อความไทยที่เซิร์ฟเวอร์เขียนเอง: ทุก throw new Error("…") ในส่วน runAction + ข้อความของด่านเว็บฮุคที่ไม่มีอักษรละติน ต้องผ่านตรงตัวหรือถูกกรองเพราะมีอักษรละตินเท่านั้น
  const body = AUTO.slice(AUTO.indexOf("async function runAction"), AUTO.indexOf("async function executeActions")); const msgs = [...body.matchAll(/throw new Error\("([^"$]+)"\)/g)].map((m) => m[1]); if (msgs.length < 5) throw new Error(`พบข้อความเซิร์ฟเวอร์แค่ ${msgs.length}`);
  for (const m of msgs) { const r = safeReason(m); if (r !== null && r !== m) throw new Error(`แก้ข้อความ: ${m}`); if (r === null && !/[A-Za-z@]|\d[.:]\d/.test(m) && m.length <= 140) throw new Error(`ข้อความไทยล้วนไม่ควรถูกกรอง: ${m}`); }
  eq(safeReason("ปลายทางตอบรหัส 500"), "ปลายทางตอบรหัส 500", "รหัสสถานะ");
});
await test("ประโยคของกฎ (ควรแก้ 1): อีเมลที่เซิร์ฟเวอร์ใส่แทนชื่อคนที่ยังไม่ตั้งชื่อ ไม่ถึงจอ · ที่อยู่เว็บฮุคที่มี user:pass@host ไม่ถูกแตะ · ประโยคอื่นคงเดิม", () => {
  const names = { users: { u1: "puk@shop.co", u2: "ธนา" }, columns: { c1: "รอตรวจ" } };
  const asg = (u) => ({ name: "มอบหมาย", kind: "RULE", event: "kanban.card.moved", conditions: [], actions: [{ type: "assign", params: { userId: u } }] });
  const raw = describeRule(asg("u1"), names); if (!raw.includes("puk@shop.co")) throw new Error("เซิร์ฟเวอร์ไม่ใส่อีเมลในประโยคแล้ว? ข้อสอบต้องปรับ");
  const shown = ruleOf({ id: "r", name: "ก", kind: "RULE", enabled: true, sentence: raw }).sentence; eq([shown.includes("@"), shown.includes("พนักงานที่ยังไม่ตั้งชื่อ"), shown.startsWith("เมื่อ")], [false, true, true], "อีเมล");
  const named = describeRule(asg("u2"), names); eq(ruleOf({ id: "r", name: "ก", sentence: named }).sentence, named, "ชื่อปกติคงเดิม");
  const hook = describeRule({ name: "ฮุค", kind: "RULE", event: "kanban.card.moved", conditions: [], actions: [{ type: "webhook", params: { url: "https://u:pw@hook.shop.example/x?t=1" } }] }, names); eq(sentenceOf(hook), hook, "URL ไม่แตะ");
  eq(sentenceOf(`${describeRule(asg("u1"), names)} และ ${describeAction({ type: "webhook", params: { url: "https://u:pw@h.example/x" } })}`).includes("https://u:pw@h.example/x"), true, "อีเมล + URL ในประโยคเดียว");
});

await test("ประโยคของกฎ (น2): ไม่กลืนอักษรไทยที่ติดกับอีเมล · ไม่แตะข้อความใน “…” ที่ผู้ใช้พิมพ์เอง · มอบหมาย/แจ้งเตือนเจาะจงคน/เว็บฮุค user:pass@host (ประโยคจาก describeRule/describeAction ของเซิร์ฟเวอร์จริง)", () => {
  const names = { users: { u1: "puk@shop.co", u2: "ธนา" }, columns: {} };
  const rule = (actions) => describeRule({ name: "ก", kind: "RULE", event: "kanban.card.moved", conditions: [], actions }, names);
  const NO = "พนักงานที่ยังไม่ตั้งชื่อ";
  const notify = rule([{ type: "notify", params: { to: ["u1"], message: "ดูงานนี้" } }]);
  if (!notify.includes("แจ้งเตือนpuk@shop.co")) throw new Error(`รูปประโยคเซิร์ฟเวอร์เปลี่ยน: ${notify}`);
  eq(sentenceOf(notify), notify.replace("puk@shop.co", NO), "แจ้งเตือนเจาะจงคน คำกริยาอยู่");
  const both = rule([{ type: "notify", params: { to: ["u1", "u2"], message: "ดู" } }]); eq(sentenceOf(both).includes("แจ้งเตือน"), true, "สองคน");
  const comment = rule([{ type: "comment", params: { text: "ส่งใบเสนอราคาไปที่ sale@shop.co" } }]); eq(sentenceOf(comment), comment, "ความเห็นที่มีอีเมล ไม่แตะ");
  const msg = rule([{ type: "notify", params: { to: "admins", message: "ติดต่อ a.b@x.co หน่อย" } }]); eq(sentenceOf(msg), msg, "ข้อความแจ้งเตือนในเครื่องหมายคำพูดไม่แตะ");
  const asg = rule([{ type: "assign", params: { userId: "u1" } }]); eq(sentenceOf(asg), asg.replace("puk@shop.co", NO), "มอบหมาย");
  const hook = rule([{ type: "webhook", params: { url: "https://u:pw@hook.shop.example/x?t=1" } }]); eq(sentenceOf(hook), hook, "เว็บฮุค user:pass@host");
  eq(sentenceOf("แจ้งเตือนคุณแม่puk@shop.coและ"), `แจ้งเตือนคุณแม่${NO}และ`, "อักษรไทยหน้า @ ไม่ถูกกลืน");
});

// ───────── น4 น5: ที่เก็บผลรายงาน (ReportsStore ตัวเดียวกับที่ useReports ใช้) ─────────
function repWorld() {
  const w = { loads: [], waits: [], said: [], draws: 0, blockedCalls: 0 };
  w.s = new ReportsStore({ load: (t, b) => new Promise((ok, no) => { w.loads.push([t, b]); w.waits.push({ ok, no }); }), blocked: (e) => (w.blockedCalls++, blockOf(e) !== null), say: (e) => w.said.push(e), onChange: () => w.draws++ });
  return w;
}
await test("รายงาน (น5): ผลรุ่นเก่าที่มาช้าไม่ทับผลรุ่นใหม่ · ผลล้มของรุ่นเก่าไม่ทับผลดีรุ่นใหม่ · รุ่นเดียวกันไม่ยิงซ้ำ", async () => {
  const w = repWorld(); const a = w.s.ask("overdue", null); await flush(); w.s.bump(); const b = w.s.ask("overdue", null); await flush();
  eq(w.loads.length, 2, "สองคำขอ"); w.waits[1].ok({ total: 1 }); await b; w.waits[0].ok({ total: 99 }); await a;
  eq([w.s.slotOf("overdue", null).data, w.s.slotOf("overdue", null).gen], [{ total: 1 }, 1], "เลขเก่าไม่ทับ");
  const w2 = repWorld(); const c = w2.s.ask("aging", null); await flush(); w2.s.bump(); const d = w2.s.ask("aging", null); await flush(); w2.waits[1].ok({ ok: 2 }); await d; w2.waits[0].no(err(500)); await c;
  eq([w2.s.slotOf("aging", null).data, w2.s.slotOf("aging", null).error], [{ ok: 2 }, null], "ผลล้มเก่าไม่ทับ");
  await w2.s.ask("aging", null); await w2.s.ask("aging", null); eq(w2.loads.length, 2, "ไม่ยิงซ้ำ");
  const w3 = repWorld(); const e1 = w3.s.ask("open", null); await flush(); w3.waits[0].ok({ n: 1 }); await e1; w3.s.bump(); const e2 = w3.s.ask("open", null); await flush();
  eq(w3.s.slotOf("open", null).data, { n: 1 }, "ผลเดิมอยู่จนผลใหม่มา"); w3.waits[1].no(err(500)); await e2; eq([w3.s.slotOf("open", null).data, w3.said.length], [{ n: 1 }, 1], "ล้มตอนมีผลเดิม = ตัวเลขเดิม + แถบ");
});
await test("รายงาน (น4): การ์ดบันทึกขณะจออยู่ข้างหน้า = โหลดใหม่ทันที · อยู่ข้างหลัง = จำไว้โหลดตอนกลับมา (ครั้งเดียว)", async () => {
  const w = repWorld(); w.s.setFocused(true); w.s.changed(); eq(w.s.gen, 1, "ข้างหน้าโหลดใหม่ทันที");
  w.s.setFocused(false); w.s.changed(); w.s.changed(); eq(w.s.gen, 1, "ข้างหลังยังไม่โหลด"); w.s.setFocused(true); eq(w.s.gen, 2, "กลับมาโหลดครั้งเดียว"); w.s.setFocused(false); w.s.setFocused(true); eq(w.s.gen, 2, "ไม่โหลดซ้ำ");
  const x = w.s.ask("workload", "b1"); await flush(); w.waits[0].ok({ rows: [] }); await x; w.s.changed(); const x2 = w.s.ask("workload", "b1"); await flush(); w.waits[1].ok({ rows: [1] }); await x2; eq([w.loads.length, w.s.slotOf("workload", "b1").gen, w.s.slotOf("workload", "b1").data], [2, 3, { rows: [1] }], "ผลเก่าถูกถามใหม่ตามรุ่น");
  const y = repWorld(); y.s.dispose(); const z = y.s.ask("open", null); await flush(); y.waits[0].ok(1); await z; eq(y.s.slotOf("open", null), null, "ออกจากจอแล้วไม่เขียน");
  const bl = repWorld(); const q = bl.s.ask("open", null); await flush(); bl.waits[0].no(err(403, "scope_missing")); await q; eq([bl.s.slotOf("open", null), bl.blockedCalls], [null, 1], "403 = ปิดทางเข้า ไม่เก็บเป็นผลล้ม");
  const r = repWorld(); const f = r.s.ask("open", null); await flush(); r.waits[0].no(err(500)); await f; r.s.retry("open", null); const g = r.s.ask("open", null); await flush(); eq(r.loads.length, 2, "ลองใหม่ยิงอีกครั้ง"); r.waits[1].ok({ n: 3 }); await g; eq(r.s.slotOf("open", null).data, { n: 3 }, "ลองใหม่ได้ผล");
});
await test("แถบป้าย (น7): เลื่อนเฉพาะเมื่อป้ายที่เลือกไม่อยู่ในจอเต็มใบ · ป้ายแรกที่ซ้ายสุด/อยู่ในจอ = ไม่ขยับ · ป้ายถูกตัดครึ่ง/อยู่นอกจอ = เลื่อนเข้า", () => {
  const v = (x, w, view = 360, offset = 0) => pillScrollTo({ x, w, view, offset });
  eq([v(0, 80), v(100, 90), v(270, 90)], [null, null, null], "อยู่ในจอเต็มใบ");
  eq([v(300, 90), v(500, 80), v(0, 80, 360, 200)], [280, 480, 0], "ถูกตัด/อยู่นอกจอ → เลื่อนเข้า");
  eq(v(500, 80, 0, 0), null, "ยังไม่รู้ความกว้างจอ ไม่เลื่อน");
});

// ───────── ควรแก้ 11: หน้าถัดไปของประวัติล้ม ─────────
await test("ประวัติ: หน้าถัดไปล้มแล้วการเลื่อนไม่ยิงซ้ำรัว (ต้องแตะลองใหม่) · ลองใหม่ใช้ cursor เดิม · แตะรัวสองที = ยิงครั้งเดียว", async () => {
  const w = runWorld([{ items: [RUN(1)], nextCursor: "c1", usage: null }, err(500, "internal"), { items: [RUN(2)], nextCursor: null, usage: null }]);
  await w.s.load(); await w.s.next(); eq([w.calls, w.s.state.error?.status], [[null, "c1"], 500], "ล้ม");
  await w.s.next(); await w.s.next(); await w.s.next(); eq(w.calls.length, 2, "เลื่อนซ้ำ = ไม่ยิง");
  await Promise.all([w.s.next(true), w.s.next(true)]); eq([w.calls, w.s.state.items.map((x) => x.id), w.s.state.error], [[null, "c1", "c1"], ["n1", "n2"], null], "ลองใหม่ cursor เดิม");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k7b-logic", server: SERVER.split("/").at(-1), total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
