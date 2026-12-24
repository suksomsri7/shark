// ข้อสอบตรรกะล้วนของหน้าแรกบอร์ดงาน native K5b (home.ts · homeStore.ts)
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
  stdin: { contents: `export * from "${SRC}/home.ts"; export { HomeStore } from "${SRC}/homeStore.ts"; export { addAttempt } from "${SRC}/net.ts";`, resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /^(react|@\/src\/i18n)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useCallback = (f) => f; export const useLang = () => 'th';" }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
const { HomeStore, groupOf, groupTasks, taskChip, agoText, addAttempt } = await import(pathToFileURL(join(dir, "m.mjs")).href);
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
    tasks: () => s.data.tasks?.map((x) => x.id).join(""),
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
await test("ติ๊กเสร็จ: หายจากจอทันที · สำเร็จแล้วบอกจอการ์ด และโหลดใหม่ (งานทำซ้ำ)", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  r.s.complete("a"); await flush();
  eq([r.tasks(), r.kinds(), r.sent("complete").length], ["b", "completed", 1], "ทันที");
  await r.ok("complete", { undoToken: "tk" });
  eq([r.tasks(), r.written, r.waiting("tasks")], ["b", ["b"], 1], "หลังตอบ");
});
await test("ผลโหลดเก่ามาหลังติ๊กสำเร็จ: ห้ามเอางานกลับมา", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b")] });
  void r.s.load(true); await flush();
  r.s.complete("a"); await flush();
  await r.ok("complete", { undoToken: "tk" });
  const old = [task("a"), task("b")];
  while (r.waiting("tasks") > 1) await r.ok("tasks", old);
  eq(r.tasks(), "b", "ของเก่าถูกทิ้ง");
  await r.ok("tasks", [task("b")]);
  eq(r.tasks(), "b", "ของจริง");
});
await test("ติ๊กไม่สำเร็จ (409 ไม่มีคอลัมน์เสร็จ): งานกลับมาที่เดิม บอกเหตุ · อีกงานที่ติ๊กไว้ไม่กระทบ", async () => {
  const r = rig(); await r.start({ tasks: [task("a"), task("b"), task("c")] });
  r.s.complete("a"); r.s.complete("b"); await flush();
  eq(r.sent("complete").length, 2, "ส่งพร้อมกันได้");
  await r.no("complete", err(409, "state_conflict"));
  eq([r.tasks(), r.kinds()], ["ac", "completed,completed,failed"], "a กลับมา b ยังหาย");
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
  r.s.undo(r.notices.at(-1).undo); await flush();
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
  eq([r.sent("complete").length, r.tasks()], [1, ""], "รอ undo");
  await r.ok("undo"); eq(r.sent("complete").length, 2, "ส่งต่อ");
  await r.ok("complete", { undoToken: "t2" }); eq(r.tasks(), "", "จบ = เสร็จ");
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
