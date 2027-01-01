// ข้อสอบตรรกะล้วนของจอการ์ด native K5a (cardStore.ts · richtext.ts · net.ts sendKeyed)
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k5a-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
// K5_SRC = โฟลเดอร์อื่น (ใช้พิสูจน์ว่าข้อสอบจับบั๊กที่จงใจใส่ได้)
// due.ts พึ่งไฟล์ข้อความที่ผูกกับ React ⇒ รวมไฟล์ด้วย esbuild (วิธีเดียวกับ kanban-k5b-logic.mjs)
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = resolve(process.env.K5_SRC ?? join(dirname(fileURLToPath(import.meta.url)), "../src/features/kanban"));
const load = (f) => import(pathToFileURL(join(SRC, f)).href);
const { CardStore } = await load("cardStore.ts");
const { htmlToEditable, plainOf, commentParts, toStored, outgoing } = await load("richtext.ts");
const opt = (f) => (existsSync(join(SRC, f)) ? load(f) : {});
const { blankNotes, takeComment, returnComment, leaveDetail } = await opt("drafts.ts");
const { emitLate, onLate } = await load("bus.ts");
const HERE = dirname(fileURLToPath(import.meta.url));
const { dueDraft } = await (async () => {
  const { build } = createRequire(createRequire(join(HERE, "../../../package.json")).resolve("tsx/package.json"))("esbuild");
  const dir = mkdtempSync(join(tmpdir(), "k5a-"));
  await build({ entryPoints: [join(SRC, "due.ts")], bundle: true, format: "esm", platform: "node", outfile: join(dir, "m.mjs"), logLevel: "error", plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /^(react|@\/src\/i18n)$/ }, (a) => ({ path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useCallback = (f) => f; export const useLang = () => 'th'; export const getLang = () => 'th';" }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }] });
  const m = await import(pathToFileURL(join(dir, "m.mjs")).href);
  rmSync(dir, { recursive: true, force: true });
  return m;
})();
const { descriptionFromInput } = await import(pathToFileURL(join(HERE, "../../../src/lib/modules/kanban/sanitize.ts")).href);

const err = (status, code = "x") => Object.assign(new Error(code), { status, code });
const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
const kcard = (id) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null });
const cols = (o) => Object.entries(o).map(([id, ks]) => ({ id, name: id, isDoneColumn: id === "done", cards: ks.map(kcard) }));
const info = (o = {}) => ({ id: "c", title: "T", boardId: "b", boardName: "B", columnId: "todo", completedAt: null, dueAt: null, archived: false, mirror: false, people: [], labels: [], text: "", lossy: false, checklists: [{ id: "l1", title: "L", items: [{ id: "s1", text: "a", done: false }, { id: "s2", text: "b", done: false }] }], comments: [], files: [], ...o });
const page = (o = {}, role = "EDITOR", columns = cols({ todo: ["x", "c", "y"], doing: ["z"], done: [] })) => ({ card: info(o), board: { name: "B", role, columns } });

function rig() {
  const calls = [], notices = [], loadErrors = [], sleeps = [], written = [], late = [];
  const notes = blankNotes?.();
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
    notes,
    onLateFail: (t) => late.push(t),
  });
  const take = (kind) => { const c = calls.find((x) => x.kind === kind && x.open); if (!c) throw new Error(`ไม่มีคำขอ ${kind} ค้างอยู่`); c.open = false; return c; };
  return {
    s, calls, notices, loadErrors, sleeps, written, late, notes,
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
/** เซิร์ฟเวอร์จำลองนี้ไม่ส่งรุ่น ⇒ แก้ชื่อการ์ดต้องอ่านก่อนเขียน (K7i R3 N2): ตอบการอ่านนั้น */
const readFirst = async (r, p = page()) => { eq(r.calls.some((x) => x.kind === "update" && x.open), false, "ยังไม่เขียนก่อนอ่าน"); const c = r.calls.filter((x) => x.kind === "open" && x.open).at(-1); if (!c) throw new Error("ไม่อ่านก่อนเขียน"); c.open = false; c.ok(p); await flush(); };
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
  r.s.rename("ใหม่"); await flush(); await readFirst(r);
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
  r.s.rename("ใหม่"); r.s.setDue("2026-12-25T00:00:00.000Z"); await flush(); await readFirst(r);
  await r.no("update", err(422, "validation"));
  eq([r.s.data.card.title, r.s.data.card.dueAt, r.kinds()], ["T", "2026-12-25T00:00:00.000Z", "failed"], "ถอยเฉพาะชื่อ");
  await r.ok("setDue");
  eq(r.s.data.card.dueAt, "2026-12-25T00:00:00.000Z", "กำหนดส่ง");
  eq(r.written, ["b"], "บอกบอร์ดเฉพาะที่สำเร็จ");
});
await test("ไม่ได้คำตอบ: ส่งซ้ำ 1 ครั้งคีย์เดิม แล้วถอยพร้อมที่ค้างคิว", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("ก"); r.s.tick("s1", true); await flush(); await readFirst(r);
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
  r.s.rename("ก"); await flush(); await readFirst(r); await r.no("update", err(403, "forbidden"));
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

// ═════════ รอบแก้หลังผู้ตรวจ (K5a-review.md) ═════════
const NET = () => new Error("Network request failed");
const P = (x) => ({ userId: x, name: x });
const L = (n) => ({ id: `id-${n}`, name: n });
const all = (c) => (Array.isArray(c.args[0]) ? c.args[0] : c.args[0].all); // คำสั่งตั้งทั้งชุด
const lost = async (r, kind) => { await r.no(kind, NET()); await r.no(kind, NET()); };

await test("ก1 ป้าย: การ์ดมีป้ายที่ไม่อยู่ในรายการ ⇒ กดเสร็จโดยไม่แตะ = ไม่ส่ง", async () => {
  const r = rig(); await r.start(page({ labels: ["A", "X"] }));
  r.s.setLabels([L("A")], [L("A")]); await flush();
  eq([r.waiting(), r.s.data.card.labels], ["", ["A", "X"]], "ไม่ส่ง");
  const q = rig(); await q.start(page({ labels: ["X"] }));
  q.s.setLabels([], []); await flush();
  eq([q.waiting(), q.s.data.card.labels], ["", ["X"]], "รายการว่าง");
});
await test("ก1 ป้าย: เพิ่มป้ายทั้งที่มีป้ายไม่รู้จักติดอยู่ ⇒ ไม่ส่งชุดที่ขาด บอกผู้ใช้ แล้วโหลดใหม่", async () => {
  const r = rig(); await r.start(page({ labels: ["A", "X"] }));
  r.s.setLabels([L("A"), L("B")], [L("A")]); await flush();
  eq([r.sent("setLabels").length, r.s.data.card.labels, r.kinds(), r.waiting()], [0, ["A", "X"], "labelsChanged", "open"], "กันไว้");
});
await test("ก2 ป้าย: คนอื่นติดป้ายระหว่างแผ่นเปิด ⇒ ส่งรวมของเขา + ของเรา", async () => {
  const r = rig(); await r.start(page({ labels: ["A"] }));
  r.s.setLabels([L("A"), L("C")], [L("A")]); await flush(); await r.ok("setLabels"); // แอปเคยเห็นป้าย C
  void r.s.load(true); await flush(); await r.ok("open", page({ labels: ["A", "C"] }));
  r.s.setLabels([L("B")], [L("A")]); await flush();
  const c = await r.ok("setLabels");
  eq([all(c), r.s.data.card.labels], [["id-C", "id-B"], ["C", "B"]], "เอา A ออก เพิ่ม B คง C");
});
await test("ก2 คน: เปิดแผ่นด้วยค่าเก่า ไม่แตะอะไร = ไม่ส่ง · เพิ่มคน = ไม่เอาคนที่เพิ่งเพิ่มออก", async () => {
  const r = rig(); await r.start(page({ people: [P("a")] }));
  void r.s.load(true); await flush(); await r.ok("open", page({ people: [P("a"), P("b")] }));
  r.s.setPeople([P("a")], [P("a")]); await flush();
  eq(r.waiting(), "", "ไม่แตะ");
  r.s.setPeople([P("a"), P("c")], [P("a")]); await flush();
  const c = await r.ok("setPeople");
  eq([all(c), c.args[0].add, c.args[0].remove], [["a", "b", "c"], ["c"], []], "ชุดที่ส่ง + ส่วนต่าง");
  eq(r.s.data.card.people.map((p) => p.userId), ["a", "b", "c"], "จอ");
});
await test("ก2 คน: สองคำสั่งค้างคิว คำสั่งแรกล้ม ⇒ คำสั่งหลังไม่พาของที่ล้มไปด้วย", async () => {
  const r = rig(); await r.start(page({ people: [P("a")] }));
  r.s.setPeople([P("a"), P("b")], [P("a")]); r.s.setPeople([P("a"), P("b"), P("c")], [P("a"), P("b")]); await flush();
  await r.no("setPeople", err(422, "validation"));
  eq(all(await r.ok("setPeople")), ["a", "c"], "ชุดที่ส่ง");
});
await test("ก2 รายละเอียด: ไม่แก้ = ไม่ส่งแม้ค่าบนการ์ดเปลี่ยนไปแล้ว · แก้ = ถามก่อนทับ", async () => {
  const r = rig(); await r.start(page({ text: "เดิม" }));
  void r.s.load(true); await flush(); await r.ok("open", page({ text: "ของ B" }));
  r.s.describe("เดิม", "เดิม"); await flush();
  eq(r.waiting(), "", "ไม่แก้");
  eq([r.s.describe("เดิม+", "เดิม"), (await flush(), r.waiting())], ["changed", ""], "ถามก่อน");
  eq([r.s.describe("เดิม+", "เดิม", true), (await flush(), r.waiting())], ["ok", "update"], "ยืนยันแล้วส่ง");
});
await test("ก3 ส่งล้ม: ชื่อ รายละเอียด ขั้นตอน กลับมาครบ รวมที่ค้างคิว และแถบบอกจำนวน", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("ชื่อใหม่"); r.s.describe("ยาว ๆ"); r.s.addStep("l1", "ข้อใหม่", "S"); await flush(); await readFirst(r);
  await lost(r, "update");
  const u = r.s.data.unsent;
  eq([u.title.text, u.detail.text, u.steps.map((s) => s.text), r.notices.at(-1).n], ["ชื่อใหม่", "ยาว ๆ", ["ข้อใหม่"], 3], "ของที่คืน");
  eq([r.s.data.card.title, r.s.data.card.text, r.steps()], ["T", "", "a b"], "การ์ดแสดงของจริง");
  await r.ok("open", page());
  r.s.rename(u.title.text, u.title.was); await flush(); await readFirst(r);
  eq(r.s.data.unsent.title, null, "ส่งใหม่แล้วไม่ค้าง"); await r.ok("update");
  eq([r.s.data.card.title, r.s.data.unsent.title], ["ชื่อใหม่", null], "สำเร็จ");
});
await test("ก3 ขั้นตอน: ลองใหม่หลังไม่รู้ผลใช้คีย์เดิม (ไม่ได้ข้อซ้ำ) · หลังถูกปฏิเสธใช้คีย์ใหม่", async () => {
  const r = rig(); await r.start(page());
  r.s.addStep("l1", "c", "S"); await flush(); await lost(r, "addStep");
  // จริง ๆ บันทึกไปแล้ว: โหลดใหม่เห็นข้อ c
  await r.ok("open", page({ checklists: [{ id: "l1", title: "L", items: [{ id: "new", text: "c", done: false }] }] }));
  r.s.retryStep(r.s.data.unsent.steps[0].id, "S"); await flush();
  const c = await r.ok("addStep", { id: "new" });
  eq([c.args.at(-1) === r.sent("addStep")[0].args.at(-1), r.steps(), r.s.data.unsent.steps.length], [true, "c", 0], "คีย์เดิม ข้อเดียว");
  r.s.addStep("l1", "d", "S"); await flush(); const d = await r.no("addStep", err(422, "validation"));
  await r.ok("open", page());
  r.s.retryStep(r.s.data.unsent.steps[0].id, "S"); await flush();
  eq(r.sent("addStep").at(-1).args.at(-1) === d.args.at(-1), false, "คีย์ใหม่");
});
await test("ก3 ปิดจอก่อนรู้ผลแล้วล้ม: ข้อความอยู่ในที่เก็บ และบอกจออื่น", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("ชื่อใหม่"); r.s.setAlive(false); await flush(); await readFirst(r); await lost(r, "update");
  eq([r.notes.title.text, r.late, r.kinds()], ["ชื่อใหม่", ["T"], ""], "ผล");
});
await test("ก3 ถูกปิดสิทธิ์ (403) ระหว่างพิมพ์: ข้อความไม่หาย", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("ก"); await flush(); await readFirst(r); await r.no("update", err(403, "forbidden"));
  r.s.describe("ข"); await flush();
  eq([r.s.data.unsent.title.text, r.s.data.unsent.detail.text, r.sent("update").length], ["ก", "ข", 1], "เก็บไว้ ไม่ส่ง");
  r.s.discard("title"); r.s.discard("detail");
  eq([r.s.data.unsent.title, r.s.data.unsent.detail], [null, null], "ไม่เอาแล้ว");
});
await test("ก3 พิมพ์ชื่อใหม่ทับระหว่างที่อันเก่าล้ม: ไม่คืนอันเก่า", async () => {
  const r = rig(); await r.start(page());
  r.s.rename("หนึ่ง"); r.s.rename("สอง"); await flush(); await readFirst(r); await r.no("update", err(422, "validation")); await readFirst(r);
  eq([r.s.data.unsent.title, r.s.data.card.title], [null, "สอง"], "ผล");
  await r.ok("update"); eq(r.s.data.card.title, "สอง", "สำเร็จ");
});
await test("ก3 จออื่นรับข่าว: ไม่มีใครฟัง = รอไว้ · จอของการ์ดใบนั้นได้ก่อน · คนละคน/ร้านไม่เห็น", async () => {
  const got = [];
  emitLate({ owner: "u:t", cardId: "c1", title: "หนึ่ง" });
  const other = onLate("u2:t", null, (l) => got.push(["other", l.length]));
  const board = onLate("u:t", null, (l) => got.push(["board", l.map((x) => x.title)]));
  const card = onLate("u:t", "c2", (l) => got.push(["card", l.map((x) => x.title)]));
  emitLate({ owner: "u:t", cardId: "c2", title: "สอง" });
  other(); board(); card();
  eq(got, [["board", ["หนึ่ง"]], ["card", ["สอง"]]], "ผู้รับ");
});
await test("ข1 กดย้อนกลับหลังคำสั่งลบส่งไปแล้ว: บอกว่าไม่ทัน ไม่เงียบ", async () => {
  const r = rig(); await r.start(page());
  r.s.removeStep("s1");
  eq([r.s.flush(), r.s.flush()], [true, false], "flush บอกว่าเพิ่งส่ง");
  r.s.undo(r.notices[0].undo);
  eq([r.kinds(), r.notices.at(-1).step], ["stepGone,undoGone", true], "แจ้ง");
});
/** ผ่านแอปแล้วบันทึกโดยแก้เพิ่มหนึ่งบรรทัด — ใช้ตัวแปลงจริงของเซิร์ฟเวอร์ */
const trip = (html) => descriptionFromInput(outgoing(htmlToEditable(html).text));
await test("ข2 รายละเอียด: แบบที่แอปให้แก้ ต้องไป-กลับผ่านเซิร์ฟเวอร์แล้วเหมือนเดิม", async () => {
  for (const text of ["บรรทัดเดียว", "ก\nข\n\nค", "- หนึ่ง\n- สอง", "**หนา** กับ *เอียง*", "ดู https://a.b/?x=1&y=2 นะ", "5 < 7 & \"คำ\" 'x'", "หัว\n- ก\n- ข", "ใช้ <b> กับ <p> ในโค้ด\n\n- ก\n- ข"]) {
    const html = descriptionFromInput(outgoing(text)), d = htmlToEditable(html);
    eq([d.lossy, d.text, trip(html)], [false, text, html], text);
  }
});
await test("ข2 รายละเอียด: แบบที่รักษาไม่ได้ ⇒ อ่านอย่างเดียว แสดงเลขลำดับ/ชั้น ไม่มีเครื่องหมายค้าง", async () => {
  const cases = { "<ol><li>ก</li><li>ข</li></ol>": "1. ก\n2. ข", "<ul><li>ก<ul><li>ข</li></ul></li><li>ค</li></ul>": "- ก\n  - ข\n- ค", "<p><strong>ก<br>ข</strong></p>": "ก\nข", "<h2>หัว</h2><p>เนื้อ</p>": "หัว\n\nเนื้อ", '<p><a href="https://x.y">กด</a></p>': "กด", "<p>2*3*4</p>": "2*3*4", "<p><s>เก่า</s></p>": "เก่า" };
  for (const [html, text] of Object.entries(cases)) eq(htmlToEditable(html), { text, lossy: true }, html);
});
await test("ข2 รายละเอียด: ต่างแค่การเขียนแท็ก (br คู่ · b/i · ไม่มี p) ยังแก้ได้", async () => {
  for (const html of ["<p>ก<br><br>ข</p>", "<p><b>ก</b> <i>ข</i></p>", "ข้อความเปล่า", "<p>ก</p><p></p><p>ข&nbsp;ค</p>", "<ul><li><p>ก</p></li></ul>"]) eq(htmlToEditable(html).lossy, false, html);
});
await test("ข2 สูตรแปลงในแอป = renderDescription ของเซิร์ฟเวอร์ · การ์ดที่ล็อกไว้ store ก็ไม่ส่ง", async () => {
  for (const x of ["ก\n\n\nข", " - ก\n * ข", "**ก** *ข* **", "https://a.b/x_(y)", "ก & <ข>", "***ก***"]) eq(toStored(x), descriptionFromInput(x), x);
  const r = rig(); await r.start(page({ text: "1. ก", lossy: true }));
  eq([r.s.describe("1. ก แก้"), (await flush(), r.waiting())], ["changed", ""], "ไม่ส่ง");
});
await test("K5b ข1 รายละเอียดที่ไม่มีแท็ก (หลายบรรทัด ลิงก์ รายการพิมพ์เอง) แก้ได้ และข้อความตรงตามที่เก็บ", async () => {
  for (const x of ["บรรทัด 1\nบรรทัด 2", "ดู https://a.co", "- ก\n- ข", "1. ก\n2. ข\n\n\nค", "2*3*4 และ <a@b.co> 5 < 7"]) eq(htmlToEditable(x), { text: x, lossy: false }, x);
  eq(htmlToEditable(" R&amp;D\r\nข ").text, "R&D\nข", "รหัสอักขระ/ขึ้นบรรทัดแบบเดิม");
  eq(descriptionFromInput(outgoing(`${htmlToEditable("- ก\n- ข").text}\n- ค`)), "<ul><li>ก</li><li>ข</li><li>ค</li></ul>", "แก้แล้วเซิร์ฟเวอร์เก็บถูก");
  eq(["<ol><li>ก</li></ol>", "<h2>ก</h2>"].map((x) => htmlToEditable(x).lossy), [true, true], "รูปแบบจริงยังล็อก");
});
await test("K5b ข2 ปิดแผ่นรายละเอียด: แก้ = บันทึก · ลบจนว่างจากที่มีข้อความ = ถาม · เดิมว่าง = ผ่าน · มีคนแก้ = เก็บไว้", () => {
  const from = { text: "เดิม", was: "เดิม" };
  eq([leaveDetail("ใหม่", from, false), leaveDetail(" \n", from, false), leaveDetail("", { text: "", was: "" }, false), leaveDetail("ใหม่", from, true), leaveDetail("", from, true), leaveDetail("", { text: "ค้าง", was: "" }, false)], ["save", "ask", "save", "keep", "ask", "ask"], "ผล");
});
await test("K5b ข2 บันทึกรายละเอียดแล้วย้อนกลับได้ (รวมลบทั้งช่อง) · กดซ้ำไม่ส่งซ้ำ", async () => {
  const r = rig(); await r.start(page({ text: "เดิม\nสอง" }));
  r.s.describe("", "เดิม\nสอง"); await flush();
  eq((await r.ok("update")).args[0], { description: null }, "ลบ");
  const u = r.notices.at(-1).undo; r.s.undo(u); r.s.undo(u); await flush();
  eq([r.s.data.card.text, r.kinds(), r.sent("update").length, (await r.ok("update")).args[0]], ["เดิม\nสอง", "described,detailBack", 2, { description: "เดิม\nสอง" }], "คืน");
});
await test("K5b ข2 ย้อนกลับรายละเอียด: มีคนแก้ต่อไปแล้ว = ไม่ทับ บอก · ต่างแค่ช่องว่างหลังโหลดใหม่ = ย้อนได้", async () => {
  const r = rig(); await r.start(page({ text: "เดิม" }));
  r.s.describe("ก\n  ข"); await flush(); await r.ok("update"); const u = r.notices.at(-1).undo;
  void r.s.load(true); await flush(); await r.ok("open", page({ text: "ก\nข" }));
  r.s.undo(u); await flush(); eq([r.s.data.card.text, r.waiting()], ["เดิม", "update"], "ช่องว่าง"); await r.ok("update");
  r.s.describe("ค", "เดิม"); await flush(); await r.ok("update"); const v = r.notices.at(-1).undo;
  void r.s.load(true); await flush(); await r.ok("open", page({ text: "ของ B" }));
  r.s.undo(v); await flush(); eq([r.s.data.card.text, r.waiting(), r.notices.at(-1)], ["ของ B", "", { kind: "undoGone", detail: true }], "ของคนอื่น");
});
await test("K5b ข2 กดย้อนกลับก่อนบันทึกจบแล้วเน็ตหลุด: การ์ดเป็นข้อความเดิม ไม่มีของค้างลวง", async () => {
  const r = rig(); await r.start(page({ text: "เดิม" }));
  r.s.describe("ใหม่"); await flush(); r.s.undo(r.notices[0].undo); await flush(); await lost(r, "update");
  eq([r.s.data.card.text, r.s.data.unsent.detail, r.sent("update").length], ["เดิม", null, 2], "ผล");
});
await test("ข3 การ์ดสะท้อน: ขั้นตอนอ่านอย่างเดียว ชื่อ/กำหนดส่งยังแก้ได้", async () => {
  const r = rig(); await r.start(page({ mirror: true }));
  r.s.tick("s1", true); r.s.removeStep("s1"); r.s.addStep("l1", "x", "S"); await flush();
  eq([r.waiting(), r.steps(), r.s.data.can.steps, r.s.data.can.edit], ["", "a b", false, true], "ผล");
});
await test("ข4 กำหนดส่งเริ่มต้นไม่เลยกำหนด: ก่อน 18:00 วันนี้ · หลัง 18:00 พรุ่งนี้ · เลือกวันนี้ตอนดึก = ทั้งวัน", async () => {
  const at = (h) => Date.parse(`2026-12-24T${h}:00+07:00`);
  eq(dueDraft(null, {}, at("09:00")), { day: "2026-12-24", min: 1080, changed: true }, "เช้า");
  eq(dueDraft(null, {}, at("20:00")), { day: "2026-12-25", min: 1080, changed: true }, "ค่ำ");
  eq(dueDraft(null, { day: "2026-12-24" }, at("20:00")), { day: "2026-12-24", min: 1439, changed: true }, "เลือกวันนี้");
  eq(dueDraft(null, { day: "2026-12-24", min: 1200 }, at("19:00")).min, 1200, "เวลาที่เลือกเอง");
  const cur = "2026-12-20T02:00:00.000Z"; // 20 ธ.ค. 09:00
  eq(dueDraft(cur, {}, at("20:00")), { day: "2026-12-20", min: 540, changed: false }, "ไม่แตะ");
  eq(dueDraft("2026-12-24T02:00:00.000Z", {}, at("20:00")), { day: "2026-12-24", min: 540, changed: false }, "เลยกำหนดวันนี้อยู่แล้ว ไม่แตะ = ไม่เลื่อนให้");
  eq(dueDraft(cur, { day: "2026-12-24" }, at("20:00")).min, 1439, "เลื่อนมาวันนี้ เวลาเดิมผ่านแล้ว");
  eq(dueDraft("2026-12-26T02:00:00.000Z", { min: 600 }, at("20:00")), { day: "2026-12-26", min: 600, changed: true }, "แตะแค่เวลา ใช้วันล่าสุดของการ์ด");
});
await test("ข5 การ์ดหาย/ถูกถอดจากบอร์ดขณะเปิดอยู่: ปิดเนื้อหาแม้โหลดเงียบ · เน็ตหลุดยังอยู่", async () => {
  for (const code of [403, 404]) {
    const r = rig(); await r.start(page());
    void r.s.load(true); await flush(); await r.no("open", err(code));
    r.s.rename("x", "T"); r.s.addStep("l1", "y", "S"); await flush(); // ช่องพิมพ์ถูกถอดพร้อมเนื้อหา
    eq([r.s.data, r.loadErrors.at(-1)?.status, r.waiting()], [null, code, ""], `${code}`);
    if (r.notes) eq([r.notes.title.text, r.notes.steps[0].text], ["x", "y"], "ข้อความที่พิมพ์ค้าง");
    void r.s.load(); await flush(); await r.ok("open", page()); eq(r.s.data.card.title, "T", "ได้สิทธิ์คืน");
  }
  const r = rig(); await r.start(page());
  void r.s.load(true); await flush(); await r.no("open", NET());
  eq(r.s.data?.card.title, "T", "เน็ตหลุด");
});
await test("ข6 ชื่อถูกคนอื่นเปลี่ยนระหว่างเราเปิดช่องไว้เฉย ๆ: ไม่ส่งชื่อเก่าทับ", async () => {
  const r = rig(); await r.start(page());
  void r.s.load(true); await flush(); await r.ok("open", page({ title: "ของ B" }));
  r.s.rename("T", "T"); await flush();
  eq([r.waiting(), r.s.data.card.title], ["", "ของ B"], "ไม่ส่ง");
});
await test("ข7 ร่างความเห็น: ล้มขณะพิมพ์ข้อความใหม่ = ต่อกัน ไม่ทิ้งฝั่งไหน", async () => {
  const n = blankNotes(); let k = 0; const key = () => `k${++k}`;
  n.comment = " เก่า "; const a = takeComment(n, key);
  n.comment = "ใหม่"; returnComment(n, a, NET());
  eq(n.comment, "เก่า\nใหม่", "ต่อกัน");
});
await test("ข8 ความเห็น: แตะส่งรัว = ครั้งเดียว · ไม่รู้ผลใช้คีย์เดิม · ถูกปฏิเสธ/ตั้งใจส่งซ้ำ = คีย์ใหม่", async () => {
  const n = blankNotes(); let k = 0; const key = () => `k${++k}`;
  n.comment = "ok"; const a = takeComment(n, key);
  eq([a.key, takeComment(n, key)], ["k1", null], "แตะซ้ำ");
  n.comment = "ok"; eq(takeComment(n, key).key, "k2", "ตั้งใจส่งอีกครั้ง");
  returnComment(n, a, NET()); eq(takeComment(n, key).key, "k1", "ไม่รู้ผล");
  returnComment(n, a, err(422, "validation")); eq(takeComment(n, key).key, "k3", "ถูกปฏิเสธ");
});
await test("ข8 ความเห็น id เดียวกันจากคีย์ซ้ำ: จอมีแถวเดียว", async () => {
  const r = rig(); await r.start(page());
  void r.s.comment("hi", "me", "K"); void r.s.comment("hi", "me", "K"); await flush();
  await r.ok("comment", { id: "m1", createdAt: null }); await r.ok("comment", { id: "m1", createdAt: null });
  eq(r.s.data.card.comments.map((c) => c.id), ["m1"], "แถว");
});
await test("ค4 สร้างชุดสำเร็จแต่ข้อล้ม: ลองใหม่ไม่ได้ชุดที่สอง", async () => {
  const r = rig(); await r.start(page({ checklists: [] }));
  r.s.addStep(null, "a", "S"); await flush();
  await r.ok("addChecklist", { id: "L" }); await r.no("addStep", err(422, "validation"));
  r.s.addStep(null, "b", "S"); await flush();
  eq([r.sent("addChecklist").length, r.sent("addStep").at(-1).args[0]], [1, "L"], "ชุดเดิม");
});
await test("ค5 ย้ายกลับแล้วเพื่อนบ้านหาย: เซิร์ฟเวอร์วางท้ายคอลัมน์ จอตามและบอก", async () => {
  const r = rig(); await r.start(page());
  r.s.move("doing"); await flush(); await r.ok("move", { columnId: "doing", completedAt: null, placedAt: "end" });
  eq(r.kinds(), "moved", "ย้ายไปท้ายอยู่แล้ว ไม่ต้องบอก");
  r.s.undo(r.notices[0].undo); await flush(); await r.ok("move", { columnId: "todo", completedAt: null, placedAt: "end" });
  eq([r.where(), r.notices.at(-1).kind], ["todo:xyc doing:z done:", "placedEnd"], "ท้ายคอลัมน์");
});
await test("ค6 viewerCan ที่ไม่มีช่อง moveCard = ปิด (เหมือนจอบอร์ด)", async () => {
  const p = page(); p.board.viewerCan = {};
  const r = rig(); await r.start(p);
  eq([r.s.data.can.move, r.s.data.can.edit], [false, true], "ผล");
});

const bad = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "kanban-k5a-logic", src: SRC, total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((x) => x.name) })}`);
process.exit(bad.length ? 1 : 0);
