// ข้อสอบตรรกะล้วนของจอบอร์ด native K4 — ไล่ลำดับเหตุการณ์ตาม ledger/native-plan/kanban-briefs/K4-review.md (ก1–ก4 ก6 ข1 ข4 ค5–ค7)
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k4-logic.mjs   → พิมพ์ JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
// K4_SRC = โฟลเดอร์อื่นที่มี boardStore/net/geometry/model (ใช้เทียบกับตรรกะก่อนแก้)
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = resolve(process.env.K4_SRC ?? join(dirname(fileURLToPath(import.meta.url)), "../src/features/kanban"));
const load = (f) => import(pathToFileURL(join(SRC, f)).href);
const { BoardStore } = await load("boardStore.ts");
const { addAttempt, withDeadline, unanswered } = await load("net.ts");
const G = await load("geometry.ts");
const { replayMove } = await load("model.ts");

// ───────── เซิร์ฟเวอร์ปลอม: ทุกคำขอค้างจนข้อสอบสั่งตอบ ─────────
const err = (status, code = "x") => Object.assign(new Error(code), { status, code });
const offline = () => new Error("Network request failed");
const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };
const card = (id) => ({ id, title: id, dueAt: null, completedAt: null, labels: [], assigneeUserId: null });
const board = (cols, extra = {}) => ({ name: "b", role: "EDITOR", columns: Object.entries(cols).map(([id, ks]) => ({ id, name: id, isDoneColumn: false, cards: ks.map(card) })), ...extra });
const view = (s) => Object.fromEntries((s.data?.columns ?? []).map((c) => [c.id, c.cards.map((k) => k.id).join("")]));

function rig() {
  const calls = [], notices = [], loadErrors = [], sleeps = [];
  const ask = (kind, args) => new Promise((ok, no) => calls.push({ kind, args, ok, no, open: true }));
  let k = 0;
  const s = new BoardStore({
    api: { board: () => ask("board", []), move: (...a) => ask("move", a), create: (...a) => ask("create", a) },
    newKey: () => `key${++k}`,
    nowMs: () => Date.parse("2026-12-24T00:00:00Z"),
    sleep: (ms) => new Promise((ok) => sleeps.push({ ms, ok })),
    onData: () => {},
    onNotice: (n) => notices.push(n),
    onLoadError: (e) => loadErrors.push(e),
  });
  const take = (kind) => { const c = calls.find((x) => x.kind === kind && x.open); if (!c) throw new Error(`ไม่มีคำขอ ${kind} ค้างอยู่`); c.open = false; return c; };
  const open = (kind) => calls.filter((x) => x.kind === kind && x.open).length;
  return {
    s, calls, notices, sleeps, open,
    sent: (kind) => calls.filter((x) => x.kind === kind),
    ok: async (kind, v) => { const c = take(kind); c.ok(v); await flush(); return c; },
    no: async (kind, e) => { const c = take(kind); c.no(e); await flush(); return c; },
    wake: async () => { sleeps.splice(0).forEach((x) => x.ok()); await flush(); },
    start: async (b) => { void s.load(); await flush(); const c = take("board"); c.ok(b); await flush(); },
    kinds: () => notices.map((n) => n.kind).join(","),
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

// ───────── ก1 ─────────
await test("ก1 ผลโหลดเก่ามาหลังย้ายสำเร็จ ห้ามทับ และต้องโหลดใหม่", async () => {
  const r = rig();
  await r.start(board({ A: ["a", "b"], B: ["x"] }));
  void r.s.load(); await flush();
  r.s.move("a", "B", 1); await flush();
  await r.ok("move", { placedAt: "between" });
  await r.ok("board", board({ A: ["a", "b"], B: ["x"] })); // อ่านไว้ก่อนย้าย
  eq(view(r.s), { A: "b", B: "xa" }, "จอ");
  eq(r.open("board"), 1, "คำขอโหลดใหม่");
  await r.ok("board", board({ A: ["b"], B: ["x", "a"] }));
  eq(view(r.s), { A: "b", B: "xa" }, "จอหลังโหลดใหม่");
});
await test("ก1 ผลโหลดเก่ามาหลังเพิ่มการ์ดสำเร็จ การ์ดใหม่ห้ามหาย", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: [] }));
  void r.s.load(); await flush();
  const p = r.s.addCard("A", "n", "k"); await flush();
  await r.ok("create", card("n")); await p;
  await r.ok("board", board({ A: ["a"], B: [] }));
  eq(view(r.s), { A: "an", B: "" }, "จอ");
});
await test("ก1 ผลโหลดมาระหว่างกำลังเพิ่มการ์ด: ทิ้ง แล้วโหลดใหม่เมื่อเพิ่มเสร็จ", async () => {
  const r = rig();
  await r.start(board({ A: ["a"] }));
  void r.s.load(); await flush();
  const p = r.s.addCard("A", "n", "k"); await flush();
  await r.ok("board", board({ A: ["a", "n"] }));
  await r.ok("create", card("n")); await p;
  eq(view(r.s), { A: "an" }, "การ์ดใบเดียว ไม่ซ้ำ");
  eq(r.open("board"), 1, "โหลดใหม่");
});
await test("ก1 โหลดเสร็จระหว่างลาก แล้ววางการ์ด: ของเก่าห้ามทับ", async () => {
  const r = rig();
  await r.start(board({ A: ["a", "b"], B: [] }));
  void r.s.load(); await flush();
  r.s.setBusy(true);
  await r.ok("board", board({ A: ["a", "b"], B: [] }));
  r.s.move("a", "B", 0); r.s.setBusy(false); await flush();
  eq(view(r.s), { A: "b", B: "a" }, "จอ");
  await r.ok("move", { placedAt: "end" });
  eq(view(r.s), { A: "b", B: "a" }, "จอหลังเซิร์ฟเวอร์ตอบ");
});

// ───────── ก2 ─────────
await test("ก2 เพื่อนบ้านหาย (placedAt end): การ์ดไปท้ายคอลัมน์ บอกผู้ใช้ และโหลดใหม่", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: ["x", "y"] }));
  r.s.move("a", "B", 0); await flush();
  eq(r.sent("move")[0].args[2], { beforeCardId: "x" }, "เพื่อนบ้านที่ส่ง");
  await r.ok("move", { placedAt: "end" });
  eq(view(r.s), { A: "", B: "xya" }, "จอ");
  eq(r.open("board"), 1, "โหลดใหม่");
  eq(r.kinds(), "moved,placedEnd", "ข้อความ");
});
await test("ก2 วางท้าย/คอลัมน์ว่างโดยตั้งใจ (ไม่ส่งเพื่อนบ้าน) ไม่ถือว่าผิดที่", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: [] }));
  r.s.move("a", "B", 0); await flush();
  await r.ok("move", { placedAt: "end" });
  eq(r.kinds(), "moved", "ข้อความ");
  eq(r.open("board"), 0, "ไม่โหลดซ้ำ");
});

// ───────── ก3 ─────────
const keys = () => { let n = 0; return addAttempt(() => `k${++n}`); };
await test("ก3 เปลี่ยนคอลัมน์ ข้อความเดิม = คีย์ใหม่", async () => {
  const a = keys(); const k1 = a.keyFor("A", "ซื้อของ"); a.settled(offline());
  if (a.keyFor("B", "ซื้อของ") === k1) throw new Error("ใช้คีย์เดิมกับคอลัมน์ใหม่ ⇒ 409 ตลอด");
});
await test("ก3 ได้คำตอบล้ม (403/404/422/500) แล้วกดใหม่ = คีย์ใหม่", async () => {
  for (const st of [403, 404, 422, 500]) {
    const a = keys(); const k1 = a.keyFor("A", "t"); a.settled(err(st, "forbidden"));
    if (a.keyFor("A", "t") === k1) throw new Error(`${st}: คีย์เดิม ⇒ ได้ผลล้มเดิม 24 ชม.`);
  }
});
await test("ก3 ยังไม่รู้ผล (เน็ตหลุด · 504 ไม่มีซอง · กำลังทำอยู่) = คีย์เดิม", async () => {
  for (const e of [offline(), err(504, "error"), err(200, "error"), err(409, "idempotency_in_progress")]) {
    const a = keys(); const k1 = a.keyFor("A", "t"); a.settled(e);
    eq(a.keyFor("A", "t"), k1, e.message);
  }
});
await test("ก3 ไม่รู้ผลถาวร (outcome_unknown) / สำเร็จ = คีย์ใหม่", async () => {
  for (const e of [err(409, "idempotency_outcome_unknown"), null]) {
    const a = keys(); const k1 = a.keyFor("A", "t"); a.settled(e ?? undefined);
    if (a.keyFor("A", "t") === k1) throw new Error("คีย์เดิม");
  }
});
await test("ก3 เพิ่มการ์ดล้ม ⇒ โหลดบอร์ดจริงก่อนผู้ใช้กดซ้ำ", async () => {
  const r = rig();
  await r.start(board({ A: ["a"] }));
  const p = r.s.addCard("A", "n", "k").catch(() => {}); await flush();
  await r.no("create", err(409, "idempotency_outcome_unknown")); await p;
  eq(r.open("board"), 1, "โหลดใหม่");
  await r.ok("board", board({ A: ["a", "n"] }));
  eq(view(r.s), { A: "an" }, "การ์ดที่สร้างไปแล้วโผล่");
});

// ───────── ก4 ─────────
await test("ก4 คำขอที่เงียบต้องจบเองตามเพดานเวลา + ยกเลิกคำขอ", async () => {
  let aborted = false;
  const e = await withDeadline(30, (sig) => new Promise(() => sig.addEventListener("abort", () => { aborted = true; }))).then(() => null, (x) => x);
  eq([!!e, e && unanswered(e), aborted], [true, true, true], "จบ/นับเป็นไม่ได้คำตอบ/ยกเลิก");
});
await test("ก4 ย้ายแล้วไม่ได้คำตอบ: ส่งซ้ำหนึ่งครั้งด้วยคีย์เดิม", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: [] }));
  r.s.move("a", "B", 0); await flush();
  await r.no("move", offline());
  eq(r.open("move"), 1, "ส่งซ้ำ");
  await r.ok("move", { placedAt: "end" });
  const [x, y] = r.sent("move");
  eq(x.args[3] === y.args[3], true, "คีย์เดียวกัน");
  eq(view(r.s), { A: "", B: "a" }, "จอ"); eq(r.kinds(), "moved", "ข้อความ");
});
await test("ก4 เน็ตตาย: ใบที่ค้างคิวไม่ส่งต่อ ถอยครบทุกใบ บอกครั้งเดียว", async () => {
  const r = rig();
  await r.start(board({ A: ["a", "b", "c"], B: [], C: [] }));
  r.s.move("a", "B", 0); r.s.move("a", "C", 0); r.s.move("b", "B", 0); await flush();
  await r.no("move", offline());
  if (r.open("move")) await r.no("move", offline());
  eq(r.open("move"), 0, "คำขอย้ายที่ยังค้าง");
  eq(view(r.s), { A: "abc", B: "", C: "" }, "จอถอยครบ");
  eq(r.notices.filter((n) => n.kind === "failed").length, 1, "จำนวนข้อความผิดพลาด");
});
await test("ก4 เซิร์ฟเวอร์ยังทำอยู่ (in_progress) ⇒ รอแล้วถามผลด้วยคีย์เดิม", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: [] }));
  r.s.move("a", "B", 0); await flush();
  await r.no("move", offline());
  await r.no("move", err(409, "idempotency_in_progress"));
  await r.wake();
  await r.ok("move", { placedAt: "end" });
  eq(view(r.s), { A: "", B: "a" }, "จอ");
});
await test("ค5 หลังเน็ตหลุด โหลดของจริงซ้ำเองจนได้", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: [] }));
  r.s.move("a", "B", 0); await flush();
  await r.no("move", offline()); await r.no("move", offline());
  await r.no("board", offline());
  eq(r.sleeps.length, 1, "ตั้งเวลาลองใหม่");
  await r.wake();
  await r.ok("board", board({ A: [], B: ["a"] })); // ที่จริงย้ายสำเร็จไปแล้ว
  eq(view(r.s), { A: "", B: "a" }, "จอ");
});

// ───────── ลำดับอื่นของการถอย ─────────
await test("ปฏิเสธใบหนึ่ง (คอลัมน์เต็ม) ใบอื่นที่ย้ายหลังยังอยู่", async () => {
  const r = rig();
  await r.start(board({ A: ["a", "b"], B: ["x"] }));
  r.s.move("a", "B", 1); r.s.move("b", "B", 2); await flush();
  await r.no("move", err(422, "wip_limit"));
  eq(view(r.s), { A: "a", B: "xb" }, "จอ");
  await r.ok("move", { placedAt: "end" });
  eq(view(r.s), { A: "a", B: "xb" }, "จอ");
});
await test("replayMove ใช้กติกาเพื่อนบ้านเดียวกับเซิร์ฟเวอร์", async () => {
  const cols = board({ A: ["a"], B: ["x", "y"] }).columns;
  const go = (anchors) => replayMove(cols, { cardId: "a", toColumnId: "B", anchors, at: "" })[1].cards.map((k) => k.id).join("");
  eq([go({ beforeCardId: "y" }), go({ afterCardId: "x" }), go({}), go({ beforeCardId: "gone" })], ["xay", "xay", "xya", "xya"], "ลำดับ");
});

// ───────── ข4 สิทธิ์ ─────────
await test("ข4 403 ครั้งแรก: ถอย ปิดการย้าย บอกครั้งเดียว ใบที่ค้างคิวไม่ส่ง และยังปิดหลังโหลดใหม่", async () => {
  const r = rig();
  const b0 = () => board({ A: ["a", "b"], B: [] });
  await r.start(b0());
  r.s.move("a", "B", 0); r.s.move("b", "B", 0); await flush();
  await r.no("move", err(403, "scope_missing"));
  eq([r.open("move"), view(r.s), r.s.data.can], [0, { A: "ab", B: "" }, { move: false, create: true }], "ค้าง/จอ/สิทธิ์");
  eq(r.notices.filter((n) => n.kind === "denied" || n.kind === "failed").length, 1, "บอกครั้งเดียว");
  await r.ok("board", b0());
  eq(r.s.data.can, { move: false, create: true }, "สิทธิ์หลังโหลดใหม่");
  r.s.move("a", "B", 0); await flush();
  eq([r.sent("move").length, view(r.s)], [1, { A: "ab", B: "" }], "ไม่ส่งอีก");
});
await test("ข4 403 แบบยศบอร์ด (forbidden) ปิดทั้งย้ายและเพิ่ม", async () => {
  const r = rig();
  await r.start(board({ A: ["a"] }));
  const p = r.s.addCard("A", "n", "k").catch(() => {}); await flush();
  await r.no("create", err(403, "forbidden")); await p;
  eq(r.s.data.can, { move: false, create: false }, "สิทธิ์"); eq(r.kinds(), "denied", "ข้อความ");
});
await test("ข4 viewerCan จาก boards.get: มี = ใช้ (ช่องหาย = ปิด) · ไม่มี = บทบาทบอร์ด", async () => {
  const can = async (x) => { const r = rig(); await r.start(board({ A: [] }, x)); return r.s.data.can; };
  eq(await can({ viewerCan: { moveCard: false, createCard: true } }), { move: false, create: true }, "มีครบ");
  eq(await can({ viewerCan: { moveCard: true } }), { move: true, create: false }, "ช่องหาย");
  eq(await can({}), { move: true, create: true }, "ไม่มีช่อง");
  eq(await can({ role: "VIEWER", viewerCan: { moveCard: true, createCard: true } }), { move: false, create: false }, "VIEWER");
  eq(await can({ role: undefined }), { move: false, create: false }, "บทบาทหาย");
});

// ───────── ค6 ค7 ย้อนกลับ ─────────
await test("ค6 กดย้อนกลับรัวสองครั้ง ส่งครั้งเดียว", async () => {
  const r = rig();
  await r.start(board({ A: ["a", "b"], B: ["x"] }));
  r.s.move("a", "B", 0); await flush(); await r.ok("move", { placedAt: "between" });
  const u = r.notices[0].undo;
  r.s.undo(u); r.s.undo(u); await flush();
  await r.ok("move", { placedAt: "between" });
  eq([r.sent("move").length, view(r.s)], [2, { A: "ab", B: "x" }], "จำนวนคำสั่ง/จอ");
});
await test("ค7 ย้อนกลับไม่ได้เพราะการ์ดหายไปแล้ว ⇒ บอกผู้ใช้", async () => {
  const r = rig();
  await r.start(board({ A: ["a"], B: [] }));
  r.s.move("a", "B", 0); await flush(); await r.ok("move", { placedAt: "end" });
  void r.s.load(); await flush(); await r.ok("board", board({ A: [], B: [] }));
  r.s.undo(r.notices[0].undo); await flush();
  eq(r.kinds(), "moved,undoGone", "ข้อความ");
});

// ───────── ก6 ข1 ตำแหน่ง ─────────
const keyOf = G.colKey ?? ((_i, id) => id); // ก่อนแก้: เก็บตามลำดับ
await test("ก6 คอลัมน์ถูกแทรกข้างหน้า: ยังยกใบที่นิ้วแตะ", async () => {
  const geoOf = (ids) => ({ epoch: 1, ids, tops: ids.map((_, i) => 14 + i * 100), hs: ids.map(() => 90), first: 14, end: 14 + ids.length * 100, pad: 0 });
  const ten = Array.from({ length: 10 }, (_, i) => `c${i}`);
  const scrolls = { [keyOf(1, "doing")]: 600 }; // เลื่อนไว้ตอนยังเป็นลำดับ 1
  const ids = ["inbox", "new", "doing"];
  const geo = { [keyOf(0, "inbox")]: geoOf(["i0"]), [keyOf(1, "new")]: geoOf(["n0"]), [keyOf(2, "doing")]: geoOf(ten) };
  // โทรศัพท์กว้าง 390 เปิดหน้า 2 ("กำลังทำ") · นิ้วที่ y = 50 ⇒ เนื้อหา 650 ⇒ ใบที่ 6
  const hit = G.hitCard(200, 50, false, 390, 780, ids, geo, scrolls);
  eq(hit && ten[hit.i], "c6", "การ์ดใต้นิ้ว");
});
await test("ข1 จับการ์ดในเขตขอบแล้วลากลง: ขอบยังไม่ทำงาน", async () => {
  const arm = G.armEdges(0, 32, 300, 30, 200, 390, 600); // จับที่ x=30 ลากลง 100
  eq([!!(arm & G.EDGE_LEFT), !!(arm & G.EDGE_RIGHT)], [false, true], "ซ้าย(เขตที่จับ)/ขวา(นอกเขต)");
});
await test("ข1 เคลื่อนเข้าหาขอบชัดเจน หรือออกจากเขตแล้วกลับมา: ขอบทำงาน", async () => {
  eq(!!(G.armEdges(0, 8, 200, 32, 200, 390, 600) & G.EDGE_LEFT), true, "เข้าหาขอบ 24");
  eq(!!(G.armEdges(0, 5, 200, 22, 200, 390, 600) & G.EDGE_LEFT), true, "จับชิดขอบมาก");
  const out = G.armEdges(0, 100, 200, 30, 200, 390, 600);
  eq(!!(G.armEdges(out, 30, 200, 30, 200, 390, 600) & G.EDGE_LEFT), true, "ออกแล้วกลับ");
});
await test("ช่องวาง: หัว กลาง ท้าย คอลัมน์ว่าง และข้ามใบที่ยก", async () => {
  const g = { epoch: 1, ids: ["a", "b", "c"], tops: [10, 110, 210], hs: [90, 90, 90], first: 10, end: 300, pad: 0 };
  const s = (top, skip = -1) => G.slotAt(g, skip, 100, top).slot;
  eq([s(0), s(100), s(500), s(10, 0), s(500, 0)], [0, 1, 3, 0, 2], "ลำดับ");
  eq(G.slotAt({ ...g, ids: [], tops: [], hs: [], end: 10 }, -1, 100, 300), { slot: 0, y: 10 }, "คอลัมน์ว่าง");
});

const bad = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "kanban-k4-logic", src: SRC, total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((x) => x.name) })}`);
process.exit(bad.length ? 1 : 0);
