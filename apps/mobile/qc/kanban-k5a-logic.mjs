// ข้อสอบตรรกะล้วนของจอการ์ด native K5a (cardStore.ts · richtext.ts · net.ts sendKeyed)
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k5a-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
// K5_SRC = โฟลเดอร์อื่น (ใช้พิสูจน์ว่าข้อสอบจับบั๊กที่จงใจใส่ได้)
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = resolve(process.env.K5_SRC ?? join(dirname(fileURLToPath(import.meta.url)), "../src/features/kanban"));
const load = (f) => import(pathToFileURL(join(SRC, f)).href);
const { CardStore } = await load("cardStore.ts");
const { htmlToEditable, plainOf, commentParts } = await load("richtext.ts");

const err = (status, code = "x") => Object.assign(new Error(code), { status, code });
const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const kcard = (id) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null });
const cols = (o) => Object.entries(o).map(([id, ks]) => ({ id, name: id, isDoneColumn: id === "done", cards: ks.map(kcard) }));
const info = (o = {}) => ({ id: "c", title: "T", boardId: "b", boardName: "B", columnId: "todo", completedAt: null, dueAt: null, archived: false, mirror: false, people: [], labels: [], text: "", lossy: false, checklists: [{ id: "l1", title: "L", items: [{ id: "s1", text: "a", done: false }, { id: "s2", text: "b", done: false }] }], comments: [], files: [], ...o });
const page = (o = {}, role = "EDITOR", columns = cols({ todo: ["x", "c", "y"], doing: ["z"], done: [] })) => ({ card: info(o), board: { name: "B", role, columns } });

function rig() {
  const calls = [], notices = [], loadErrors = [], sleeps = [], written = [];
  const ask = (kind) => (...args) => new Promise((ok, no) => calls.push({ kind, args, ok, no, open: true }));
  let k = 0;
  const kinds = ["open", "move", "complete", "update", "setDue", "setPeople", "setLabels", "archive", "restore", "addChecklist", "addStep", "tickStep", "dropStep", "comment"];
  const s = new CardStore({
    api: Object.fromEntries(kinds.map((x) => [x, ask(x)])),
    newKey: () => `key${++k}`,
    nowMs: () => Date.parse("2026-12-24T00:00:00Z"),
    sleep: (ms) => new Promise((ok) => sleeps.push({ ms, ok })),
    onData: () => {},
    onNotice: (n) => notices.push(n),
    onLoadError: (e) => loadErrors.push(e),
    onWritten: (b) => written.push(b),
  });
  const take = (kind) => { const c = calls.find((x) => x.kind === kind && x.open); if (!c) throw new Error(`ไม่มีคำขอ ${kind} ค้างอยู่`); c.open = false; return c; };
  return {
    s, calls, notices, loadErrors, sleeps, written,
    sent: (kind) => calls.filter((x) => x.kind === kind),
    waiting: () => calls.filter((x) => x.open).map((x) => x.kind).join(","),
    ok: async (kind, v = {}) => { const c = take(kind); c.ok(v); await flush(); return c; },
    no: async (kind, e) => { const c = take(kind); c.no(e); await flush(); return c; },
    start: async (p) => { void s.load(); await flush(); take("open").ok(p); await flush(); },
    kinds: () => notices.map((n) => n.kind).join(","),
    steps: () => s.data.card.checklists.map((l) => l.items.map((i) => i.text + (i.done ? "+" : "")).join(" ")).join("|"),
    where: () => s.data.columns.map((c) => `${c.id}:${c.cards.map((x) => x.id).join("")}`).join(" "),
  };
}
const results = [];
const eq = (got, want, what) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
async function test(name, fn) {
  let t;
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง (ไม่จบใน 2 วิ)")), 2000); })]);
    results.push({ name, ok: true });
    console.log(`ok    ${name}`);
  } catch (e) {
    results.push({ name, ok: false, why: e.message });
    console.log(`FAIL  ${name} — ${e.message}`);
  } finally { clearTimeout(t); }
}

// ───────── โหลดกับการเขียนคาบเกี่ยว ─────────
await test("ผลโหลดเก่ามาหลังบันทึกสำเร็จ: ห้ามทับ และโหลดใหม่เอง", async () => {
  const r = rig(); await r.start(page());
  void r.s.load(true); await flush(); // GET ออกไปก่อน
  r.s.rename("ใหม่"); await flush();
  await r.ok("update");
  await r.ok("open", page()); // คำตอบเก่า ชื่อเดิม
  eq(r.s.data.card.title, "ใหม่", "ชื่อบนจอ");
  await r.ok("open", page({ title: "ใหม่" }));
  eq(r.s.data.card.title, "ใหม่", "หลังโหลดใหม่");
});
await test("ผลโหลดมาระหว่างรอคำตอบ: ห้ามทับ แล้วโหลดใหม่เมื่อส่งครบ", async () => {
  const r = rig(); await r.start(page());
  r.s.tick("s1", true); await flush();
  void r.s.load(true); await flush();
  await r.ok("open", page());
  eq(r.steps(), "a+ b", "ระหว่างรอ");
  await r.ok("tickStep");
  eq([r.steps(), r.waiting()], ["a+ b", "open"], "ส่งครบแล้วโหลดใหม่");
});
await test("ถูกปฏิเสธ: คืนค่าเฉพาะรายการนั้น อีกรายการยังอยู่", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("ใหม่"); r.s.setDue("2026-12-25T00:00:00.000Z"); await flush();
  await r.no("update", err(422, "validation"));
  eq([r.s.data.card.title, r.s.data.card.dueAt, r.kinds()], ["T", "2026-12-25T00:00:00.000Z", "failed"], "ถอยเฉพาะชื่อ");
  await r.ok("setDue");
  eq(r.s.data.card.dueAt, "2026-12-25T00:00:00.000Z", "กำหนดส่ง");
  eq(r.written, ["b"], "บอกบอร์ดเฉพาะที่สำเร็จ");
});
await test("ไม่ได้คำตอบ: ส่งซ้ำ 1 ครั้งคีย์เดิม แล้วถอยพร้อมที่ค้างคิว", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("ก"); r.s.tick("s1", true); await flush();
  await r.no("update", new Error("Network request failed"));
  await r.no("update", new Error("Network request failed"));
  eq(r.sent("update").map((c) => c.args.at(-1)), ["key1", "key1"], "คีย์");
  eq([r.sent("tickStep").length, r.steps(), r.kinds()], [0, "a b", "failed"], "ที่ค้างคิวไม่ส่ง บอกครั้งเดียว");
});
await test("403 ขาดสิทธิ์รายข้อ: ปิดเฉพาะกลุ่ม · 403 อื่น: อ่านอย่างเดียว", async () => {
  const r = rig(); await r.start(page());
  r.s.setLabels([{ id: "p", name: "P" }]); await flush();
  await r.no("setLabels", err(403, "scope_missing"));
  eq([r.s.data.can.label, r.s.data.can.edit, r.s.data.card.labels, r.kinds()], [false, true, [], "denied"], "รายข้อ");
  await r.ok("open", page());
  eq(r.s.data.can.label, false, "โหลดใหม่ยังปิด");
  r.s.rename("ก"); await flush(); await r.no("update", err(403, "forbidden"));
  eq(Object.values(r.s.data.can).some(Boolean), false, "ปิดหมด");
});
await test("ผู้ดูอย่างเดียว: ไม่มีสิทธิ์สักข้อ และเรียกแล้วไม่ส่ง", async () => {
  const r = rig(); await r.start(page({}, "VIEWER"));
  r.s.rename("ก"); r.s.tick("s1", true); r.s.move("doing"); r.s.toggleDone(); r.s.archive(); r.s.addStep("l1", "x", "S"); r.s.removeStep("s1"); r.s.setDue(null); void r.s.comment("x", "me", "k"); await flush();
  eq([Object.values(r.s.data.can).some(Boolean), r.waiting(), r.notices.length], [false, "", 0], "ไม่มีอะไรเกิดขึ้น");
});

// ───────── ย้าย / ทำเสร็จ ─────────
await test("ย้ายแล้วย้อนกลับ: กลับที่เดิมด้วยเพื่อนบ้านเดิม · กดย้อนซ้ำไม่ส่งสองครั้ง", async () => {
  const r = rig(); await r.start(page());
  r.s.move("doing"); await flush();
  eq([r.where(), r.s.data.card.columnId], ["todo:xy doing:zc done:", "doing"], "ย้าย");
  await r.ok("move", { columnId: "doing", completedAt: null });
  const u = r.notices[0].undo;
  r.s.undo(u); r.s.undo(u); await flush();
  await r.ok("move", { columnId: "todo", completedAt: null });
  eq(r.sent("move").length, 2, "จำนวนคำสั่งย้าย");
  eq([r.where(), r.sent("move")[1].args.slice(0, 2)], ["todo:xcy doing:z done:", ["todo", { beforeCardId: "y" }]], "กลับที่เดิม");
});
await test("ทำเสร็จ: ไปคอลัมน์เสร็จ · กดซ้ำ = กลับที่เดิม · ไม่รู้ที่เดิม = ให้เลือก", async () => {
  const r = rig(); await r.start(page());
  eq(r.s.toggleDone(), "ok", "กดครั้งแรก"); await flush();
  eq([r.where(), !!r.s.data.card.completedAt, r.kinds()], ["todo:xy doing:z done:c", true, "completed"], "เสร็จ");
  await r.ok("complete");
  eq(r.s.toggleDone(), "ok", "กดซ้ำ"); await flush();
  eq([r.where(), r.s.data.card.completedAt], ["todo:xcy doing:z done:", null], "กลับ");
  const q = rig(); await q.start(page({ columnId: "done", completedAt: "2026-12-20T00:00:00Z" }, "EDITOR", cols({ todo: [], done: ["c"] })));
  eq([q.s.toggleDone(), q.waiting()], ["pick", ""], "เสร็จมาก่อนแล้ว");
});
await test("ทำเสร็จถูกปฏิเสธ (คอลัมน์เต็ม): การ์ดกลับที่เดิม", async () => {
  const r = rig(); await r.start(page());
  r.s.toggleDone(); await flush();
  await r.no("complete", err(409, "state_conflict"));
  eq([r.where(), r.s.data.card.completedAt, r.s.data.card.columnId], ["todo:xcy doing:z done:", null, "todo"], "ถอย");
});

// ───────── ขั้นตอน ─────────
await test("เพิ่มข้อแล้วติ๊กทันทีก่อนรู้ id จริง: คำสั่งติ๊กใช้ id จริง", async () => {
  const r = rig(); await r.start(page());
  r.s.addStep("l1", " c ", "S");
  const tmp = r.s.data.card.checklists[0].items[2].id;
  r.s.tick(tmp, true); await flush();
  eq([r.steps(), r.waiting()], ["a b c+", "addStep"], "จอ");
  await r.ok("addStep", { id: "real" });
  eq(r.steps(), "a b c+", "หลังได้ id จริง");
  const c = await r.ok("tickStep");
  eq([c.args.slice(0, 2), r.steps()], [["real", true], "a b c+"], "ส่ง id จริง");
});
await test("เพิ่มข้อล้ม: ข้อหายจากจอ และคำสั่งที่อ้างข้อนั้นไม่ส่ง", async () => {
  const r = rig(); await r.start(page());
  r.s.addStep("l1", "c", "S"); r.s.tick(r.s.data.card.checklists[0].items[2].id, true); await flush();
  await r.no("addStep", err(409, "state_conflict"));
  eq([r.steps(), r.sent("tickStep").length, r.kinds()], ["a b", 0, "failed"], "ผล");
});
await test("ยังไม่มีเช็กลิสต์: พิมพ์สองข้อติดกัน ได้ชุดเดียว", async () => {
  const r = rig(); await r.start(page({ checklists: [] }));
  r.s.addStep(null, "a", "S"); r.s.addStep(null, "b", "S"); await flush();
  eq(r.steps(), "a b", "ก่อนส่ง");
  await r.ok("addChecklist", { id: "L" });
  await r.ok("addStep", { id: "1" });
  eq(r.steps(), "a b", "ระหว่างทาง");
  const c = await r.ok("addStep", { id: "2" });
  eq([r.sent("addChecklist").length, c.args[0], r.steps(), r.s.data.card.checklists.length], [1, "L", "a b", 1], "ชุดเดียว");
});
await test("ลบข้อ: ยังไม่ส่งจนแถบหาย · ย้อนกลับ = ไม่ส่งเลย", async () => {
  const r = rig(); await r.start(page());
  r.s.removeStep("s1"); await flush();
  eq([r.steps(), r.waiting()], ["b", ""], "ซ่อนแล้ว ยังไม่ส่ง");
  r.s.undo(r.notices[0].undo); r.s.flush(); await flush();
  eq([r.steps(), r.sent("dropStep").length], ["a b", 0], "ย้อน");
  r.s.removeStep("s1"); r.s.flush(); await flush();
  await r.ok("dropStep");
  eq([r.steps(), r.sent("dropStep").length], ["b", 1], "ลบจริง");
});
await test("ลบสองข้อติดกัน: ข้อแรกส่งทันที ข้อหลังยังย้อนได้", async () => {
  const r = rig(); await r.start(page());
  r.s.removeStep("s1"); r.s.removeStep("s2"); await flush();
  eq([r.steps(), r.waiting()], ["", "dropStep"], "จอ");
  r.s.undo(r.notices[1].undo); await r.ok("dropStep");
  eq(r.steps(), "b", "เหลือข้อที่ย้อน");
});
await test("ออกจากจอทั้งที่ยังย้อนได้: คำสั่งลบยังถูกส่ง", async () => {
  const r = rig(); await r.start(page());
  r.s.removeStep("s1"); r.s.setAlive(false); r.s.flush(); await flush();
  eq(r.sent("dropStep").length, 1, "ส่ง");
});

// ───────── คน ป้าย คลัง ความเห็น ─────────
await test("การ์ดสะท้อน: ห้ามส่งคน/ป้าย (จะทับของต้นฉบับ)", async () => {
  const r = rig(); await r.start(page({ mirror: true }));
  r.s.setPeople([{ userId: "u", name: "u" }]); r.s.setLabels([{ id: "p", name: "P" }]); await flush();
  eq(r.waiting(), "", "ไม่ส่ง");
});
await test("ค่าเดิม = ไม่ส่ง (คนสลับลำดับ ป้ายเดิม ชื่อเดิม ชื่อว่าง)", async () => {
  const u = (x) => ({ userId: x, name: x });
  const r = rig(); await r.start(page({ people: [u("a"), u("b")], labels: ["P"], text: "t" }));
  r.s.setPeople([u("b"), u("a")]); r.s.setLabels([{ id: "p", name: "P" }]); r.s.rename("  "); r.s.rename("T "); r.s.describe("t\n"); r.s.setDue(null); await flush();
  eq(r.waiting(), "", "ไม่ส่ง");
});
await test("เก็บเข้าคลังแล้วเอากลับ: ระหว่างอยู่ในคลังแก้ไม่ได้", async () => {
  const r = rig(); await r.start(page());
  r.s.archive(); await flush(); await r.ok("archive");
  eq([r.s.data.card.archived, r.s.data.can.edit, r.s.data.can.restore], [true, false, true], "ในคลัง");
  r.s.restore(); await flush(); await r.ok("restore");
  eq([r.s.data.card.archived, r.s.data.can.edit, r.waiting()], [false, true, "open"], "กลับมา + โหลดลำดับจริง");
});
await test("ความเห็น: ขึ้นทันที ได้ id จริง · ล้ม = หายจากจอและโยนให้ช่องพิมพ์คืนข้อความ", async () => {
  const r = rig(); await r.start(page());
  const p = r.s.comment("hi", "me", "K"); await flush();
  eq(r.s.data.card.comments.map((c) => c.body), ["hi"], "ทันที");
  await r.ok("comment", { id: "m1", createdAt: "2026-12-24T00:00:01Z" }); await p;
  eq([r.s.data.card.comments[0].id, r.sent("comment")[0].args, r.kinds()], ["m1", ["hi", "K"], "commented"], "จริง");
  let threw = false; const q = r.s.comment("yo", "me", "K2").catch(() => { threw = true; }); await flush();
  await r.no("comment", err(500, "internal")); await q;
  eq([threw, r.s.data.card.comments.length], [true, 1], "ล้ม");
});

// ───────── ข้อความ ─────────
await test("รายละเอียด: ถอดแท็ก ไม่เหลือ HTML และไม่กู้แท็กจาก entity ซ้อน", async () => {
  eq(htmlToEditable("<p>ก<br>ข</p><ul><li>หนึ่ง</li><li>สอง</li></ul>").text, "ก\nข\n\n- หนึ่ง\n- สอง", "ย่อหน้า+รายการ");
  eq(htmlToEditable("<script>alert(1)</script><img src=x onerror=1>ok").text, "alert(1)ok", "แท็กแปลก");
  eq(htmlToEditable("&amp;lt;b&amp;gt; 5 &lt; 7 &#x0E01;").text, "&lt;b&gt; 5 < 7 ก", "ถอด entity ชั้นเดียว");
  eq(htmlToEditable(null), { text: "", lossy: false }, "ว่าง");
});
await test("รายละเอียด: หนา/เอียงคงเครื่องหมายในช่องแก้ แต่ไม่แสดงบนจอ · บอกเมื่อรูปแบบจะหาย", async () => {
  const d = htmlToEditable('<p><strong>หนา</strong> <em>เอียง</em> <a href="https://a.b/?x=1&amp;y=2" rel="noopener">https://a.b/?x=1&amp;y=2</a></p>');
  eq([d.text, d.lossy, plainOf(d.text)], ["**หนา** *เอียง* https://a.b/?x=1&y=2", false, "หนา เอียง https://a.b/?x=1&y=2"], "ไป-กลับ");
  eq([htmlToEditable("<h1>ก</h1>").lossy, htmlToEditable('<a href="https://x.y">กดที่นี่</a>').lossy], [true, true], "lossy");
});
await test("ความเห็น: @[ชื่อ](id) เป็นชื่อตัวหนา ไม่โชว์รหัสคน", async () => {
  eq(commentParts("ฝาก @[สมชาย](u2) ด้วย").map((p) => p.text + (p.mention ? "*" : "")), ["ฝาก ", "@สมชาย*", " ด้วย"], "ส่วน");
  eq(commentParts("ธรรมดา"), [{ text: "ธรรมดา", mention: false }], "ไม่มีการเรียก");
});

const bad = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "kanban-k5a-logic", src: SRC, total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((x) => x.name) })}`);
process.exit(bad.length ? 1 : 0);
