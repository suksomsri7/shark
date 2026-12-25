// ข้อสอบตรรกะล้วนของหน้าแรกบอร์ดงาน native K5b (home.ts · homeStore.ts · lastPlace.ts)
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k5b-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
// K5B_SRC = โฟลเดอร์อื่น (ใช้พิสูจน์ว่าข้อสอบจับบั๊กที่จงใจใส่ได้)
// home.ts พึ่งไฟล์ข้อความที่ผูกกับ React ⇒ รวมไฟล์ด้วย esbuild แล้วแทน react/i18n ด้วยตัวเปล่า
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(process.env.K5B_SRC ?? join(HERE, "../src/features/kanban"));
const { build } = createRequire(createRequire(join(HERE, "../../../package.json")).resolve("tsx/package.json"))("esbuild");
const dir = mkdtempSync(join(tmpdir(), "k5b-"));
await build({
  stdin: { contents: `export * from "${SRC}/home.ts"; export { HomeStore } from "${SRC}/homeStore.ts"; export { addAttempt } from "${SRC}/net.ts"; export * from "${SRC}/lastPlace.ts";`, resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /^(react|react-native|expo-secure-store|@\/src\/i18n)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useCallback = (f) => f; export const useLang = () => 'th'; export const Platform = { OS: 'ios' }; const m = (globalThis.__box ??= new Map()); export const getItemAsync = async (k) => m.get(k) ?? null; export const setItemAsync = async (k, v) => void m.set(k, v); export const deleteItemAsync = async (k) => void m.delete(k);" }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const { HomeStore, groupOf, groupTasks, taskChip, agoText, addAttempt, usablePlace, newTaskOf, readPlace, savePlace, clearPlaces } = await import(pathToFileURL(join(dir, "m.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const { dueBucketOf } = await import(pathToFileURL(join(HERE, "../../../src/lib/modules/kanban/filters.ts")).href);

const err = (status, code = "x") => Object.assign(new Error(code), { status, code });
const NET = () => new Error("Network request failed");
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const ms = (s) => Date.parse(s);
const task = (id, o = {}) => ({ id, title: id, boardId: "b", boardName: "B", columnName: "todo", dueAt: null, ...o });
const item = (id, o = {}) => ({ id, title: id, note: null, source: "MANUAL", createdAt: "2026-12-24T00:00:00Z", ...o });
const board = (id) => ({ id, name: id, unitId: null, starred: false, cardCount: 1 });
const open = (role, viewerCan) => ({ name: "B", role, viewerCan, columns: [{ id: "c1", name: "todo", isDoneColumn: false, cards: [] }] });
const TO = { systemId: "s", boardId: "b", boardName: "B", columnId: "c1", columnName: "todo" };
const NEW = { title: "ใหม่", dueAt: null, assigneeUserId: "me", description: null };

function rig({ owner = true } = {}) {
  const calls = [], notices = [], sleeps = [], written = [];
  const ask = (kind) => (...args) => new Promise((ok, no) => calls.push({ kind, args, ok, no, open: true }));
  let k = 0;
  const kinds = ["systems", "tasks", "inbox", "boards", "counts", "board", "complete", "undo", "dismiss", "place", "note", "create"];
  const s = new HomeStore({
    api: Object.fromEntries(kinds.map((x) => [x, ask(x)])), owner, me: "me",
    newKey: () => `key${++k}`, nowMs: () => ms("2026-12-24T02:00:00Z"),
    sleep: (n) => new Promise((ok) => sleeps.push({ ms: n, ok })),
    onData: () => {}, onNotice: (n) => notices.push(n), onWritten: (b) => written.push(b),
  });
  const take = (kind) => { const c = calls.find((x) => x.kind === kind && x.open); if (!c) throw new Error(`ไม่มีคำขอ ${kind} ค้างอยู่`); c.open = false; return c; };
  const r = {
    s, notices, sleeps, written,
    sent: (kind) => calls.filter((x) => x.kind === kind),
    waiting: (kind) => calls.filter((x) => x.kind === kind && x.open).length,
    ok: async (kind, v = {}) => { const c = take(kind); c.ok(v); await flush(); return c; },
    no: async (kind, e) => { const c = take(kind); c.no(e); await flush(); return c; },
    start: async ({ tasks = [], inbox = [], boards = [board("b")], systems = [{ id: "s", label: "S" }] } = {}) => {
      void s.load(); await flush(); await r.ok("systems", systems);
      if (!systems.length) return;
      await r.ok("tasks", tasks); await r.ok("inbox", inbox); await r.ok("boards", boards);
    },
    /** "+" = เพิ่งติ๊ก ยังอยู่ที่เดิม */
    tasks: () => s.data.tasks?.map((x) => x.id + (x.done ? "+" : "")).join(""),
    barGone: async () => { s.settle?.(); await flush(); },
    inbox: () => s.data.inbox?.map((x) => x.id).join(""),
    kinds: () => notices.map((n) => n.kind).join(","),
  };
  return r;
}
const results = [];
const eq = (got, want, what) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
async function test(name, fn) {
  let t;
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง (ไม่จบใน 2 วิ)")), 2000); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false, why: e.message }); console.log(`FAIL  ${name} — ${e.message}`); } finally { clearTimeout(t); }
}

// ───────── จัดกลุ่มวัน (เวลาไทยเสมอ ไม่ว่าเครื่องตั้งเขตไหน) ─────────
await test("กลุ่มวันตรงกับสูตรเซิร์ฟเวอร์ทุกคู่ (3 สัปดาห์ × ทุก 7 ชม. 13 นาที)", async () => {
  let n = 0;
  for (let now = ms("2026-12-20T00:00:00+07:00"); now < ms("2027-01-05T00:00:00+07:00"); now += 26_000_000) {
    for (let due = now - 3 * 86_400_000; due < now + 10 * 86_400_000; due += 25_980_000) {
      const iso = new Date(due).toISOString();
      const want = dueBucketOf({ id: "x", title: "x", dueAt: iso, completedAt: null }, now) ?? "later";
      if (groupOf(iso, now) !== want) throw new Error(`${iso} ณ ${new Date(now).toISOString()}: ได้ ${groupOf(iso, now)} ควรเป็น ${want}`);
      n++;
    }
  }
  if (n < 2000) throw new Error(`เทียบแค่ ${n} คู่`);
});
await test("ใกล้เที่ยงคืนไทย: 23:59 วันนี้ → เลยกำหนดเมื่อขึ้นวันใหม่ · 00:30 พรุ่งนี้ → วันนี้", () => {
  const a = "2026-12-24T23:59:00+07:00", b = "2026-12-25T00:30:00+07:00";
  const before = ms("2026-12-24T23:58:00+07:00"), after = ms("2026-12-25T00:01:00+07:00");
  eq([groupOf(a, before), groupOf(b, before), groupOf(a, after), groupOf(b, after)], ["today", "week", "overdue", "today"], "กลุ่ม");
});
await test("สัปดาห์ = จันทร์–อาทิตย์: วันอาทิตย์ งานพรุ่งนี้อยู่ ถัดไป · วันจันทร์ งานวันอาทิตย์อยู่ สัปดาห์นี้", () => {
  eq([groupOf("2026-12-28T10:00:00+07:00", ms("2026-12-27T09:00:00+07:00")), groupOf("2026-12-27T10:00:00+07:00", ms("2026-12-21T09:00:00+07:00"))], ["later", "week"], "กลุ่ม");
});
await test("ไม่กำหนดวัน/วันที่เสีย = ไม่กำหนดวัน · กลุ่มว่างไม่แสดง · เรียงตามกำหนดส่ง แล้วลำดับเซิร์ฟเวอร์", () => {
  const now = ms("2026-12-24T09:00:00+07:00");
  const g = groupTasks([{ ...task("a"), ord: 1 }, { ...task("b"), ord: 0 }, { ...task("c", { dueAt: "2026-12-24T18:00:00+07:00" }), ord: 2 }, { ...task("d", { dueAt: "2026-12-24T17:00:00+07:00" }), ord: 3 }], now);
  eq(g.map((x) => `${x.key}:${x.rows.map((r) => r.id).join("")}`), ["today:dc", "none:ba"], "กลุ่ม");
  eq(groupOf("xx", now), "none", "วันที่เสีย");
});
await test("ชิปวันที่: เวลา / วันนี้ / พรุ่งนี้ / พฤ. 26 / ไกลกว่านั้น / เลยกำหนด", () => {
  const now = ms("2024-12-24T09:00:00+07:00");
  const T = (d, lang = "th") => taskChip(d, now, lang)?.text ?? null;
  eq([T("2024-12-24T18:00:00+07:00"), T("2024-12-24T23:59:00+07:00"), T("2024-12-25T10:00:00+07:00"), T("2024-12-26T12:00:00+07:00"), T("2025-01-02T12:00:00+07:00"), T("2024-12-22T08:00:00+07:00"), T(null), T("2024-12-26T12:00:00+07:00", "en")],
    ["18:00", "วันนี้", "พรุ่งนี้", "พฤ. 26", "2 ม.ค.", "เลย 2 วัน", null, "Thu 26"], "ชิป");
});
await test("เวลาของงานเข้า: นาที/ชั่วโมง/เมื่อวาน/วันที่ · ข้ามเที่ยงคืนยังนับนาที", () => {
  const now = ms("2026-12-24T10:00:00+07:00");
  const A = (d, n = now) => agoText(d, n, "th");
  eq([A("2026-12-24T09:46:00+07:00"), A("2026-12-24T08:00:00+07:00"), A("2026-12-23T23:00:00+07:00"), A("2026-12-21T10:00:00+07:00"), A("2026-12-23T23:50:00+07:00", ms("2026-12-24T00:10:00+07:00")), A("2026-12-24T10:00:30+07:00")],
    ["14 นาทีที่แล้ว", "2 ชั่วโมงที่แล้ว", "เมื่อวาน", "21 ธ.ค.", "20 นาทีที่แล้ว", "เมื่อสักครู่"], "เวลา");
});

// ───────── ติ๊กเสร็จ / ย้อนกลับ ─────────
await test("ติ๊กเสร็จ: แถวอยู่ที่เดิมแบบเสร็จแล้ว · สำเร็จแล้วบอกจอการ์ด · แถบหาย = แถวหายและโหลดใหม่ (งานทำซ้ำ)", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  r.s.complete("a"); await flush();
  eq([r.tasks(), r.kinds(), r.sent("complete").length], ["a+b", "completed", 1], "ทันที");
  await r.ok("complete", { undoToken: "tk" });
  eq([r.tasks(), r.written, r.waiting("tasks")], ["a+b", ["b"], 0], "หลังตอบ");
  await r.barGone(); eq([r.tasks(), r.waiting("tasks")], ["b", 1], "แถบหาย");
});
await test("ผลโหลดเก่ามาหลังติ๊กสำเร็จ: ห้ามเอางานกลับมา", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  void r.s.load(true); await flush();
  r.s.complete("a"); await flush();
  await r.ok("complete", { undoToken: "tk" });
  const old = [task("a"), task("b")];
  await r.ok("tasks", old); eq([r.tasks(), r.waiting("tasks")], ["a+b", 0], "ของเก่าถูกทิ้ง แถวไม่ขยับ");
  void r.s.load(true); await flush(); await r.barGone();
  while (r.waiting("tasks") > 1) await r.ok("tasks", old);
  eq(r.tasks(), "b", "แถบหาย");
  await r.ok("tasks", [task("b")]);
  eq(r.tasks(), "b", "ของจริง");
});
await test("ติ๊กไม่สำเร็จ (409 ไม่มีคอลัมน์เสร็จ): งานกลับมาที่เดิม บอกเหตุ · อีกงานที่ติ๊กไว้ไม่กระทบ", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b"), task("c")] });
  r.s.complete("a"); r.s.complete("b"); await flush();
  eq(r.sent("complete").length, 2, "ส่งพร้อมกันได้");
  await r.no("complete", err(409, "state_conflict"));
  eq([r.tasks(), r.kinds()], ["ab+c", "completed,completed,failed"], "a กลับมา b ยังเสร็จ");
});
await test("เน็ตหลุด: ส่งซ้ำ 1 ครั้งคีย์เดิม แล้วคืนงาน", async () => {
  const r = rig(); await r.start({ tasks: [task("a")] });
  r.s.complete("a"); await flush();
  await r.no("complete", NET()); await r.no("complete", NET());
  eq([r.sent("complete").map((c) => c.args.at(-1)), r.tasks(), r.kinds()], [["key1", "key1"], "a", "completed,failed"], "คีย์");
});
await test("ย้อนกลับหลังสำเร็จ: กลับมาที่เดิมทันที ส่ง undo ด้วยรหัสของครั้งนั้น คีย์ใหม่", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b"), task("c")] });
  r.s.complete("b"); await flush(); await r.ok("complete", { undoToken: "tk" });
  r.s.undo(r.notices.at(-1).undo); await flush(); eq(r.tasks(), "abc", "ไม่มีแถวเสร็จค้าง");
  eq([groupTasks(r.s.data.tasks, 0)[0].rows.map((x) => x.id).join(""), r.kinds()], ["abc", "completed,undone"], "จอ");
  eq(r.sent("undo").map((c) => c.args), [["s", "tk", "key2"]], "คำสั่ง");
  await r.ok("undo"); eq(r.tasks().length, 3, "ยังอยู่");
});
await test("ย้อนกลับก่อนได้คำตอบ: รอทำเสร็จจบก่อนจึงส่ง undo · กดซ้ำไม่ส่งสองครั้ง", async () => {
  const r = rig(); await r.start({ tasks: [task("a")] });
  r.s.complete("a"); await flush();
  const u = r.notices[0].undo; r.s.undo(u); r.s.undo(u); await flush();
  eq([r.tasks(), r.sent("undo").length], ["a", 0], "ยังไม่ส่ง");
  await r.ok("complete", { undoToken: "tk" });
  eq([r.tasks(), r.sent("undo").length], ["a", 1], "ส่งหนึ่งครั้ง");
  await r.ok("undo"); eq([r.tasks(), r.sent("undo").length], ["a", 1], "จบ");
});
await test("ย้อนกลับ แต่ทำเสร็จไม่เคยสำเร็จ: ไม่ส่ง undo ไม่ขึ้นข้อผิดพลาด", async () => {
  const r = rig(); await r.start({ tasks: [task("a")] });
  r.s.complete("a"); await flush(); r.s.undo(r.notices[0].undo);
  await r.no("complete", err(409, "state_conflict"));
  eq([r.tasks(), r.sent("undo").length, r.kinds()], ["a", 0, "completed,undone"], "จอ");
});
await test("ย้อนกลับถูกปฏิเสธ (คอลัมน์เดิมเต็ม): งานหายจากจออีกครั้งและบอกเหตุ", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  r.s.complete("a"); await flush(); await r.ok("complete", { undoToken: "tk" });
  r.s.undo(r.notices[0].undo); await flush(); await r.no("undo", err(409, "state_conflict"));
  eq([r.tasks(), r.notices.at(-1).kind], ["b", "failed"], "จอ");
});
await test("ย้อนแล้วติ๊กใหม่ทันที: ส่งตามลำดับ complete → undo → complete", async () => {
  const r = rig(); await r.start({ tasks: [task("a")] });
  r.s.complete("a"); await flush(); await r.ok("complete", { undoToken: "t1" });
  r.s.undo(r.notices[0].undo); await flush(); r.s.complete("a"); await flush();
  eq([r.sent("complete").length, r.tasks()], [1, "a+"], "รอ undo");
  await r.ok("undo"); eq(r.sent("complete").length, 2, "ส่งต่อ");
  await r.ok("complete", { undoToken: "t2" }); await r.barGone(); eq(r.tasks(), "", "จบ = เสร็จ");
});

await test("ก1 แตะวงกลมสองครั้งที่จุดเดิม: งานถัดไปไม่เสร็จตาม — ครั้งที่สองคือย้อนกลับใบเดิม", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  const under = () => r.s.data.tasks[0].id; // แถวที่อยู่ใต้นิ้ว
  r.s.toggle(under()); await flush(); r.s.toggle(under()); await flush();
  await r.ok("complete", { undoToken: "ta" });
  eq([r.tasks(), r.sent("complete").map((c) => c.args[1]), r.sent("undo").map((c) => c.args[1])], ["ab", ["a"], ["ta"]], "คำสั่ง");
});
await test("ก1 แตะวงกลมรัว 3 4 5 ครั้งก่อนคำตอบแรก: ลำดับที่ส่งสลับกันพอดี เซิร์ฟเวอร์ลงท้ายตรงกับจอ", async () => {
  for (const n of [3, 4, 5]) {
    const r = rig(); await r.start({ tasks: [task("a")] }); const log = [];
    for (let i = 0; i < n; i++) { r.s.toggle("a"); await flush(); }
    for (let t = 1; r.waiting("complete") || r.waiting("undo"); ) {
      eq(r.waiting("complete") + r.waiting("undo"), 1, "ทีละคำสั่ง");
      if (r.waiting("complete")) { log.push("complete"); await r.ok("complete", { undoToken: `t${t++}` }); }
      else { const c = await r.ok("undo"); log.push("undo"); eq(c.args[1], `t${t - 1}`, "รหัสของครั้งล่าสุด"); }
    }
    eq([log.join(">"), r.tasks()], [Array.from({ length: n }, (_, i) => (i % 2 ? "undo" : "complete")).join(">"), n % 2 ? "a+" : "a"], `${n} ครั้ง`);
  }
});
await test("ก1 แตะสามครั้ง คำสั่งแรกล้ม: ไม่มีอะไรให้ย้อน ครั้งที่สามยังส่ง จอเสร็จตรงกัน", async () => {
  const r = rig(); await r.start({ tasks: [task("a")] });
  for (let i = 0; i < 3; i++) { r.s.toggle("a"); await flush(); }
  await r.no("complete", err(409, "state_conflict")); eq([r.waiting("undo"), r.waiting("complete"), r.tasks()], [0, 1, "a+"], "ส่งต่อ");
  await r.ok("complete", { undoToken: "t" }); await r.barGone(); eq(r.tasks(), "", "เสร็จ");
});
await test("ก1 ติ๊กสามใบติดกัน: ย้อนได้ทุกใบ รวมใบแรก · แถบหาย = ที่เหลือออกพร้อมกัน", async () => {
  const r = rig(); await r.start({ tasks: ["a", "b", "c", "d"].map((x) => task(x)) });
  for (const x of ["a", "b", "c"]) { r.s.toggle(x); await flush(); await r.ok("complete", { undoToken: `t${x}` }); }
  eq(r.tasks(), "a+b+c+d", "ยังอยู่ครบ");
  r.s.toggle("a"); await flush(); await r.ok("undo"); r.s.undo(r.notices[1].undo); await flush(); await r.ok("undo");
  eq([r.tasks(), r.sent("undo").map((c) => c.args[1]), r.waiting("tasks")], ["abc+d", ["ta", "tb"], 0], "ย้อนสองใบ");
  await r.barGone(); eq([r.tasks(), r.waiting("tasks")], ["abd", 1], "แถบหาย");
});
await test("ก1 แถบหายก่อนได้คำตอบ: แถวออกจากจอ · ล้ม = กลับมา · สำเร็จ = หายถาวร", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  r.s.toggle("a"); r.s.toggle("b"); await flush(); await r.barGone(); eq([r.tasks(), r.waiting("tasks")], ["", 0], "ออก");
  await r.no("complete", err(409, "state_conflict")); await r.ok("complete", { undoToken: "t" });
  eq([r.tasks(), r.notices.at(-1).kind, r.waiting("tasks")], ["a", "failed", 1], "ผล");
});
await test("ก1 ติ๊กล้มขณะอีกใบยังค้างแถบ: ใบที่ล้มกลับเป็นยังไม่เสร็จ ไม่โหลดจนแถบหาย", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  r.s.toggle("a"); r.s.toggle("b"); await flush(); await r.no("complete", err(409, "x")); await r.ok("complete", { undoToken: "t" });
  eq([r.tasks(), r.waiting("tasks")], ["ab+", 0], "ค้าง"); await r.barGone(); eq([r.tasks(), r.waiting("tasks")], ["a", 1], "จบ");
});

// ───────── สิทธิ์ (fail-closed) ─────────
await test("ไม่ใช่เจ้าของร้าน: ยังไม่รู้บทบาท = ไม่มีวงกลม · ผู้ดู = ไม่มี · ผู้แก้ไข = มี · ถามบอร์ดละครั้ง", async () => {
  const r = rig({ owner: false }); await r.start({ tasks: [task("a"), task("a2"), task("v", { boardId: "bv" })], boards: [] });
  eq(r.s.data.tasks.map((x) => x.tick), [false, false, false], "ยังไม่รู้");
  r.s.complete("a"); await flush(); eq([r.sent("complete").length, r.sent("board").length], [0, 2], "กดไม่ได้");
  await r.ok("board", open("EDITOR")); await r.ok("board", open("VIEWER"));
  eq(r.s.data.tasks.map((x) => x.tick), [true, true, false], "รู้แล้ว");
});
await test("ถามบทบาทไม่ได้ (เน็ต) = ยังไม่มีวงกลม และถามใหม่คราวหน้า", async () => {
  const r = rig({ owner: false }); await r.start({ tasks: [task("a")], boards: [] });
  await r.no("board", NET()); eq(r.s.data.tasks[0].tick, false, "ปิดไว้");
  void r.s.load(true); await flush(); await r.ok("tasks", [task("a")]); await r.ok("board", open("ADMIN"));
  eq(r.s.data.tasks[0].tick, true, "คราวหน้า");
});
await test("viewerCan ของเซิร์ฟเวอร์มาก่อนบทบาท", async () => {
  const r = rig({ owner: false }); await r.start({ tasks: [task("a")], boards: [] });
  await r.ok("board", open("EDITOR", { createCard: true })); eq(r.s.data.tasks[0].tick, false, "ช่องหาย = ปิด");
});
await test("403 ขาดสิทธิ์รายข้อ = ปิดวงกลมทุกแถว · 403 ยศบอร์ด = ปิดเฉพาะบอร์ดนั้น", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b", { boardId: "b2" })] });
  r.s.complete("a"); await flush(); await r.no("complete", err(403, "forbidden"));
  eq([r.s.data.tasks.map((x) => x.tick), r.kinds()], [[false, true], "completed,denied"], "ยศบอร์ด");
  r.s.complete("b"); await flush(); await r.no("complete", err(403, "scope_missing"));
  eq(r.s.data.tasks.map((x) => x.tick), [false, false], "รายข้อ");
});
await test("ปุ่มลงบอร์ด: ถามทีละบอร์ดจนเจอที่เพิ่มได้ แล้วหยุด", async () => {
  const r = rig({ owner: false }); await r.start({ inbox: [item("i")], boards: ["b1", "b2", "b3"].map(board) });
  await r.ok("board", open("VIEWER")); await r.ok("board", open("EDITOR"));
  eq([r.s.data.boards.map((x) => x.add), r.sent("board").length], [[false, true, null], 2], "หยุดที่ b2");
});

// ───────── งานเข้า ─────────
await test("ทิ้ง: หายทันที ยังไม่ส่ง · ย้อนกลับ = ไม่ส่งเลย", async () => {
  const r = rig(); await r.start({ inbox: [item("i"), item("j")] });
  r.s.dismiss("i"); await flush(); eq([r.inbox(), r.sent("dismiss").length], ["j", 0], "ซ่อน");
  r.s.undo(r.notices[0].undo); r.s.flush(); await flush(); eq([r.inbox(), r.sent("dismiss").length], ["ij", 0], "กลับมา");
});
await test("ทิ้งต่อกัน: ใบแรกส่งจริงตอนทิ้งใบที่สอง · แถบหาย = ส่งใบที่สอง · โหลดระหว่างรอไม่เอากลับมา", async () => {
  const r = rig(); await r.start({ inbox: [item("i"), item("j")] });
  r.s.dismiss("i"); r.s.dismiss("j"); await flush(); eq([r.sent("dismiss").map((c) => c.args[1]), r.inbox()], [["i"], ""], "ใบแรก");
  await r.ok("dismiss");
  void r.s.load(true); await flush(); await r.ok("inbox", [item("j")]); eq(r.inbox(), "", "ใบที่ถือไว้ยังซ่อน");
  r.s.flush(); await flush(); eq(r.sent("dismiss").length, 2, "ใบที่สอง");
  await r.no("dismiss", err(500, "internal")); eq([r.inbox(), r.notices.at(-1).kind], ["j", "failed"], "ล้ม = กลับมา");
});
await test("ทิ้งรายการที่ถูกจัดการไปแล้ว (404) = หายไปเฉย ๆ", async () => {
  const r = rig(); await r.start({ inbox: [item("i")] });
  r.s.dismiss("i"); r.s.flush(); await flush(); await r.no("dismiss", err(404, "not_found"));
  eq([r.inbox(), r.kinds()], ["", "dismissed"], "จอ");
});
await test("ลงบอร์ด: หายทันที บอกผลเมื่อสำเร็จ แล้วโหลดงานของฉันใหม่ · ล้ม = กลับมา", async () => {
  const r = rig(); await r.start({ inbox: [item("i"), item("j")] });
  r.s.place("i", TO); await flush(); eq([r.inbox(), r.kinds()], ["j", ""], "ทันที");
  await r.ok("place"); eq([r.kinds(), r.written, r.waiting("tasks")], ["placed", ["b"], 1], "สำเร็จ");
  r.s.place("j", TO); await flush(); await r.no("place", err(422, "unprocessable")); eq([r.inbox(), r.notices.at(-1).kind], ["j", "failed"], "ล้ม");
});

// ───────── จดงาน ─────────
await test("จดเข้างานเข้า: ขึ้นบนสุด · ผลโหลดเก่าไม่ทำให้หาย", async () => {
  const r = rig(); await r.start({ inbox: [item("i")] });
  void r.s.load(true); await flush();
  const p = r.s.add(null, NEW, "k"); await flush(); await r.ok("note", item("n")); await p;
  await r.ok("inbox", [item("i")]); eq([r.inbox(), r.sent("note")[0].args], ["ni", ["s", "ใหม่", "k"]], "ของเก่าถูกทิ้ง");
});
await test("จดลงบอร์ดให้ตัวเอง = ขึ้นในงานของฉัน · ให้คนอื่น = ไม่ขึ้น", async () => {
  const r = rig(); await r.start();
  let p = r.s.add(TO, NEW, "k1"); await flush(); await r.ok("create", { id: "n1" }); await p;
  p = r.s.add(TO, { ...NEW, assigneeUserId: "u2" }, "k2"); await flush(); await r.ok("create", { id: "n2" }); await p;
  eq([r.tasks(), r.kinds()], ["n1", "added,added"], "จอ");
});
await test("จดไม่สำเร็จ: โยนให้แผ่นแสดง · 403 ขาดสิทธิ์ = ปิดปุ่มจดงาน · ขาดสิทธิ์เฉพาะรายละเอียด = ไม่ปิด", async () => {
  const r = rig(); await r.start();
  const go = async (task, e) => { const p = r.s.add(TO, task, "k").then(() => "ok", (x) => x.code); await flush(); await r.no("create", e); return p; };
  eq([await go(NEW, err(422, "validation")), r.s.data.canAdd], ["validation", true], "422");
  eq([await go({ ...NEW, description: "x" }, err(403, "scope_missing")), r.s.data.canAdd], ["scope_missing", true], "รายละเอียด");
  eq([await go(NEW, err(403, "scope_missing")), r.s.data.canAdd], ["scope_missing", false], "403");
});
await test("คีย์กันซ้ำของแผ่นจดงาน: ไม่รู้ผล = คีย์เดิม · แก้กำหนดส่ง/ปลายทาง = คีย์ใหม่ · ได้คำตอบล้ม = คีย์ใหม่", () => {
  let n = 0; const a = addAttempt(() => `k${++n}`);
  const body = (due) => JSON.stringify({ ...NEW, dueAt: due });
  const k1 = a.keyFor("c1", body(null)); a.settled(NET());
  eq([a.keyFor("c1", body(null)) === k1, a.keyFor("c1", body("x")) === k1, a.keyFor("inbox", body("x")) === k1], [true, false, false], "คีย์");
  const k4 = a.keyFor("c1", body(null)); a.settled(err(422, "validation")); eq(a.keyFor("c1", body(null)) === k4, false, "หลังได้คำตอบ");
});

await test("ก2 ที่เก็บที่จำไว้: ใช้ได้เมื่ออยู่ในรายการล่าสุดและเพิ่มการ์ดได้ · เก็บเข้าคลัง/หมดสิทธิ์/ยังไม่รู้/คนละระบบ = งานเข้า", () => {
  const b = { ...board("b"), systemId: "s", name: "ชื่อใหม่", add: true };
  eq(usablePlace(TO, [b]), { ...TO, boardName: "ชื่อใหม่" }, "ใช้ได้ ชื่อล่าสุด");
  eq([usablePlace(TO, []), usablePlace(TO, null), usablePlace(TO, [{ ...b, add: false }]), usablePlace(TO, [{ ...b, add: null }]), usablePlace(TO, [{ ...b, systemId: "s2" }]), usablePlace(null, [b])], [null, null, null, null, null, null], "ใช้ไม่ได้");
});
await test("ก2 จดลงบอร์ดที่จำไว้แล้วโดน 403: บอร์ดนั้นใช้ไม่ได้ทันที", async () => {
  const r = rig(); await r.start(); eq(usablePlace(TO, r.s.data.boards)?.boardId, "b", "ก่อน");
  const p = r.s.add(TO, NEW, "k").catch(() => {}); await flush(); await r.no("create", err(403, "forbidden")); await p;
  eq(usablePlace(TO, r.s.data.boards), null, "หลัง");
});
await test("ก3 ที่เก็บล่าสุดแยกคนและร้าน · คนอื่นเปิด = ของคนก่อนถูกลบจากเครื่อง · รูปแบบเก่าไม่ใช้ · ออกจากระบบ = ล้าง", async () => {
  const box = globalThis.__box, T2 = { ...TO, boardId: "b2" };
  await savePlace("u1", "t1", TO); await savePlace("u1", "t2", T2);
  eq([(await readPlace("u1", "t1")).boardId, (await readPlace("u1", "t2")).boardId, await readPlace("u1", "t3"), await readPlace("", "t1")], ["b", "b2", null, null], "แยกร้าน");
  await savePlace("u1", "t2", null); eq([await readPlace("u1", "t2"), (await readPlace("u1", "t1")).boardId], [null, "b"], "งานเข้า");
  eq([await readPlace("u2", "t1"), box.size], [null, 0], "คนอื่น");
  await savePlace("u2", "t1", T2); await savePlace("u1", "t1", TO); eq([await readPlace("u1", "t2"), JSON.stringify([...box]).includes("u2")], [null, false], "เขียนทับ ไม่เหลือของคนก่อน");
  await clearPlaces(); eq(box.size, 0, "ล้าง");
  box.set("shark_kb_place", JSON.stringify({ tenantId: "t1", place: TO })); eq([await readPlace("u1", "t1"), box.size], [null, 0], "รูปแบบเก่า");
});
await test("ก4 ประกอบงานใหม่: งานเข้า+รายละเอียด = ยังไม่ให้ส่ง · ช่องว่างล้วน/ไม่มี = ส่งแค่ชื่อ · บอร์ด = ครบทุกช่อง", () => {
  const f = { title: " ก ", dueAt: "2026-12-24T16:59:00.000Z", assigneeUserId: "me", detail: " ยาว " };
  eq(newTaskOf(null, f), "titleOnly", "งานเข้า");
  const only = { title: "ก", dueAt: null, assigneeUserId: null, description: null };
  eq([newTaskOf(null, { ...f, detail: " \n" }), newTaskOf(null, { ...f, detail: null })], [only, only], "แค่ชื่อ");
  eq(newTaskOf(TO, f), { title: "ก", dueAt: f.dueAt, assigneeUserId: "me", description: "ยาว" }, "บอร์ด");
});

// ───────── โหลด ─────────
await test("ส่วนหนึ่งล้ม ส่วนอื่นยังใช้ได้ · โหลดซ้ำสำเร็จ = ข้อผิดพลาดหาย", async () => {
  const r = rig(); void r.s.load(); await flush(); await r.ok("systems", [{ id: "s", label: "S" }]);
  await r.no("tasks", err(500, "internal")); await r.ok("inbox", [item("i")]); await r.ok("boards", []);
  eq([r.s.data.tasks, !!r.s.data.errors.tasks, r.inbox()], [null, true, "i"], "แยกกัน");
  void r.s.load(true); await flush(); await r.ok("tasks", [task("a")]); eq([r.tasks(), r.s.data.errors.tasks ?? null], ["a", null], "หาย");
});
await test("หาระบบไม่ได้ = ทุกแท็บบอกข้อผิดพลาด · ร้านไม่มีระบบ = systems ว่าง ไม่มีปุ่มจด", async () => {
  const r = rig(); void r.s.load(); await flush(); await r.no("systems", NET());
  eq(Object.keys(r.s.data.errors).sort(), ["boards", "inbox", "tasks"], "ข้อผิดพลาด");
  const q = rig(); await q.start({ systems: [] }); eq([q.s.data.systems, q.s.data.canAdd], [[], false], "ไม่มีระบบ");
});
await test("หลายระบบ: ระบบที่เข้าไม่ได้ (403) ข้ามไป · แถวจำระบบของตัวเอง", async () => {
  const r = rig(); void r.s.load(); await flush(); await r.ok("systems", [{ id: "s1", label: "1" }, { id: "s2", label: "2" }]);
  await r.no("tasks", err(403, "scope_missing")); await r.ok("tasks", [task("a")]);
  eq(r.s.data.tasks.map((x) => x.id + x.systemId), ["as2"], "งาน");
  r.s.complete("a"); await flush(); eq(r.sent("complete")[0].args.slice(0, 2), ["s2", "a"], "ส่งถูกระบบ");
});

const failed = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((x) => x.name) })}`);
process.exit(failed.length ? 1 : 0);
