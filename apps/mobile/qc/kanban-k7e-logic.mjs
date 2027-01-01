// ข้อสอบตรรกะของใบ K7e: เก็บบอร์ดเข้าคลัง · บอร์ดในคลัง · กู้บอร์ด · บอร์ดถูกเก็บขณะเปิดอยู่ — hook จริงของจอวิ่งกับประตูแอป/คำสั่ง/บริการตัวจริง (kanban-shelf-server.mjs)
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7e-logic.mjs   → รุ่น production (worktree นี้): ไม่มีทางเข้าใหม่
//   รุ่นถัดไป (ข้อหลักทั้งหมด): SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json · K5_SRC=<สำเนาที่ใส่บั๊กจงใจ> (ต้องแดง)
import { createRequire } from "node:module";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryDb, shelfSeed, shelfServer, useDb } from "./kanban-shelf-server.mjs";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const MOBILE = join(HERE, "..");
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const S = await shelfServer(SERVER);
globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "บอร์ดงาน" }] }; // ระบบบอร์ดงานของร้าน (secretary/systems)
const NEXT = !!S.ops.find((o) => o.id === "boards.archivedList"); // รุ่นถัดไป = K3k แล้ว
const H = await reactHost({ build, src: SRC, mobile: MOBILE, files: ["useShelf", "shelfStore", "useSettings", "useBoard", "useLate", "useHome", "homeTab", "home", "useReports", "usePlan", "useCard", "useLookAgain", "planStore", "calView", "gate", "bus", "bar", "strings"] });
const F = H.M;

// ───────── ประตู ─────────
const net = { asked: [], cut: null, hold: null };
let db;
globalThis.fetch = async (url, o) => {
  const u = new URL(url);
  const q = { method: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] };
  net.asked.push(q);
  const how = net.cut?.(q);
  if (how === "off") throw new TypeError("fetch failed");
  let a;
  if (how?.json) a = { status: 200, ...how }; // คำตอบที่กำหนดเอง
  else if (how && how !== "lost") a = { status: how.status, json: { error: how.error } };
  else a = await S.call(q);
  if (net.hold) await net.hold(q);
  if (how === "lost") throw new TypeError("fetch failed");
  return { ok: a.status < 400, status: a.status, headers: new Headers(), json: async () => a.json };
};
const E500 = { status: 500, error: { code: "internal", message_th: "ระบบขัดข้อง ลองใหม่", message_en: "Something went wrong" } };
const E403 = (code = "scope_missing") => ({ status: 403, error: { code, message_th: "ยังไม่มีสิทธิ์", message_en: "No permission" } });
const gate = (match) => { let go; const p = new Promise((ok) => (go = ok)); net.hold = async (q) => { if (match(q)) await p; }; return async () => { net.hold = null; go(); await settle(); }; };
const isWrite = (q) => q.method !== "GET";
const writes = () => net.asked.filter(isWrite).map((q) => `${q.method} ${q.path}`);
const lists = () => net.asked.filter((q) => q.path === "/boards/archived").length;
const statusOf = (id) => db.T.kanbanBoard.find((b) => b.id === id).status;

// ───────── ตัวช่วย ─────────
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
const has = (s, part, what) => { if (!String(s ?? "").includes(part)) throw new Error(`${what}: "${s}" ไม่มี "${part}"`); };
const results = [], open = [];
async function test(name, fn, when = true) {
  if (!when) return;
  let t;
  db = memoryDb(shelfSeed()); useDb(db); globalThis.__who = "u1"; Object.assign(net, { asked: [], cut: null, hold: null }); F.resetGate(); F.takeNews("u:t"); await H.focus(true);
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), 20000); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false }); console.log(`FAIL  ${name} — ${e.message}`); if (process.env.DEBUG7) console.log(e.stack); } finally { clearTimeout(t); net.hold = null; for (const s of open.splice(0)) await s.unmount(); F.onLate("u:t", null, () => {})(); }
}
const mount = async (hook, args) => { const r = await H.mount(hook, args, 80); open.push(r); await settle(60); if (r.error) throw r.error; return r; };
const shelf = (o = {}) => mount(F.useShelf, { tenantId: "t", sys: "s1", ...o });
const B1 = { id: "b1", name: "งานร้าน ป่าตอง", systemId: "s1" }, B3 = { id: "b3", name: "ซ่อมบำรุงเรือ", systemId: "s1" }, B4 = { id: "b4", name: "โปรโมชันสงกรานต์", systemId: "s1" };
const ids = (r) => r.value.data.rows?.map((b) => b.id) ?? null;
/** จอตั้งค่าบอร์ดทั้งจอ: useSettings จริง + แผ่นถามจริง (แบบเดียวกับ shelfUi ArchiveBoardSheet) */
function useScreen({ boardId, asking, log }) {
  const ctl = F.useSettings({ boardId, sys: "s1", tenantId: "t", sameShop: true, parts: "all" });
  const d = ctl.data;
  const a = F.useArchiveBoard({ store: ctl.store, tenantId: "t", board: { id: boardId, name: d?.name ?? "", systemId: "s1", cards: d?.cards ?? 0 }, asking, can: d?.can.archive ?? false, onClose: () => log.push("close"), leave: () => log.push("leave") });
  return { ctl, d, a };
}
const settings = async (boardId = "b1", asking = false) => { const log = []; const r = await mount(useScreen, { boardId, asking: false, log }); if (asking) await r.set({ boardId, asking, log }); return { r, log, f: () => r.value, ask: (on) => r.set({ boardId, asking: on, log }) }; };

// ───────── สัญญา ─────────
await test("เส้นทาง: รุ่นถัดไป เก็บ/กู้/รายการ จับคู่คำสั่งถูกตัวและเปิดในประตูแอป · รุ่น production /boards/archived ตกไปเป็น boards.get แล้วได้ 404 ที่ไม่ใช่ข้อความของประตู", async () => {
  const a = await S.call({ method: "GET", path: "/boards/archived" });
  if (NEXT) eq([a.status, a.op, Object.keys(a.json.data[0]).sort()], [200, "boards.archivedList", ["archivedAt", "archivedByName", "cardCount", "id", "name"]], "รายการ");
  else { eq([a.status, a.op], [404, "boards.get"], "รายการ"); if (/No (API )?operation matches/.test(a.json.error.message_en)) throw new Error("ข้อความเปลี่ยน"); eq(S.access.open["boards.restore"], undefined, "กู้ปิด"); }
  for (const id of NEXT ? ["boards.archive", "boards.restore", "boards.archivedList"] : ["boards.archive"]) if (!S.access.open[id]) throw new Error(`${id} ปิด`);
});

// ───────── ใครเห็นอะไร ─────────
/** [ปุ่มเก็บบอร์ดในตั้งค่า b1, แถวท้ายแท็บบอร์ด, แถวเมนู ⋯, บอร์ดที่เห็นในคลัง] */
const SEES = { u1: [true, true, true, ["b3", "b4"]], u2: [true, true, true, ["b3"]], u3: [false, false, false, null], u4: [false, false, false, null], u5: [true, false, true, []] };
for (const [who, want] of Object.entries(SEES)) await test(`ตารางสิทธิ์ ${who}: ${NEXT ? "ตรงกับที่เซิร์ฟเวอร์ยอมจริง" : "รุ่น production ไม่มีปุ่มเก็บ ไม่มีทางเข้าคลัง ถามรายการครั้งเดียว"}`, async () => {
  globalThis.__who = who;
  const s = await settings(), h = await shelf();
  const shown = [s.f().d.can.archive, h.value.entry, h.value.known, ids(h)];
  eq(shown, NEXT ? want : [false, false, false, null], "จอ");
  if (!NEXT) { eq(h.value.data.blocked, "missing", "เหตุ"); await H.focus(false); await H.focus(true); await shelf(); eq(lists(), 1, "ไม่ถามซ้ำทั้งรอบที่เปิดแอป"); return; }
  if (h.value.data.blocked) { await shelf(); eq(lists(), 1, "ปิดแล้วไม่ถามซ้ำ"); }
  const did = await S.call({ method: "DELETE", path: "/boards/b1", key: "zz1", body: { confirm: true, reason: "ข้อสอบเก็บบอร์ด" } });
  eq(did.status, want[0] ? 200 : 403, "สิ่งที่เซิร์ฟเวอร์ยอม");
});
await test("ปุ่มเก็บขึ้นเมื่อ viewerCan.archiveBoard เป็น true เท่านั้น: ผู้ดูแลบอร์ดแต่เซิร์ฟเวอร์ไม่บอก/บอก false = ไม่มีปุ่ม และสั่งเก็บตรง ๆ = ล้ม ไม่ใช่สำเร็จเงียบ", async () => {
  globalThis.__who = "u4"; const s = await settings(); eq([s.f().d.role, s.f().d.can.archive], ["ADMIN", false], "จอ");
  let threw = false; await s.f().ctl.store.archive().catch(() => (threw = true)); eq([threw, writes(), statusOf("b1")], [true, [], "ACTIVE"], "สั่ง");
});

// ───────── เก็บ → ย้อนกลับ ─────────
await test("เก็บบอร์ด: ส่งครั้งเดียวแม้กดรัว · ข้อมูลตรงสัญญา · ออกจากจอหลังสำเร็จ · หน้าแรกได้แถบ + ทางเข้า · ย้อนกลับ = กู้จริง แล้วเปิดบอร์ดได้", async () => {
  const s = await settings("b1", true); eq([s.f().a.visible, s.f().d.cards], [true, 2], "แผ่น");
  const heard = []; const offs = [F.onChanged("shelf", "b1", () => heard.push("บอร์ดนี้")), F.onChanged("shelf", null, () => heard.push("ทุกบอร์ด")), F.onChanged("shelf", "b2", () => heard.push("บอร์ดอื่น"))]; void s.f().a.go(); void s.f().a.go(); await settle(60); offs.forEach((off) => off()); eq(heard, ["บอร์ดนี้", "ทุกบอร์ด"], "จออื่นรู้");
  eq([writes(), s.log, statusOf("b1")], [["DELETE /boards/b1"], ["leave"], "ARCHIVED"], "เก็บ"); const w = net.asked.find(isWrite); eq([w.body.confirm, w.body.reason.length >= 5, !!w.key], [true, true, true], "เนื้อคำขอ");
  await s.r.unmount(); let tab = 0; const h = await shelf({ onNews: () => tab++ });
  eq([tab, h.value.bar.text, h.value.bar.undo?.id, F.barButtons(h.value.bar, true)], [1, "เก็บ “งานร้าน ป่าตอง” เข้าคลังแล้ว", "b1", { act: "undo", close: false }], "แถบ"); eq(ids(h), ["b1", "b3", "b4"], "รายการ"); eq(h.value.data.rows[0].by, "ธนา", "ของจริงแทนแถวชั่วคราว");
  eq(h.value.act(), null, "ปุ่ม"); await settle(60); eq([statusOf("b1"), writes().at(-1), ids(h)], ["ACTIVE", "POST /boards/b1/restore", ["b3", "b4"]], "ย้อน");
  eq([h.value.bar.text, F.barButtons(h.value.bar, true)], ["กู้ “งานร้าน ป่าตอง” กลับมาแล้ว", { act: "shelfOpen", close: true }], "แถบหลังย้อน"); eq(h.value.act()?.id, "b1", "เปิดบอร์ด"); eq(writes().length, 2, "ไม่ส่งซ้ำ");
}, NEXT);
await test("แถวขึ้นทันทีหลังเก็บ แม้รายการจากเซิร์ฟเวอร์ยังไม่มา · ผลเก่าที่อ่านก่อนเก็บไม่ลบแถวนั้น · ข่าวใช้ครั้งเดียว เก่าเกิน 5 นาที = ทิ้ง · คนละร้านไม่เห็น", async () => {
  const kept = { ...B1, at: null, by: null, cards: 2 }; F.leaveNews("u:t", { board: kept, mine: true }); eq(F.takeNews("u:อื่น"), null, "คนละร้าน");
  const go = gate((q) => q.path === "/boards/archived"); const h = await shelf({ onNews() {} }); eq([ids(h), h.value.entry], [["b1"], true], "ก่อนรู้ผล"); await go(); eq(ids(h), ["b3", "b4"], "ของจริง (b1 ไม่ได้ถูกเก็บในข้อนี้)");
  let ok; const slow = new F.ShelfStore({ api: { systems: async () => [{ id: "s1", label: "" }], list: () => new Promise((x) => (ok = x)) }, shut: () => null, onData() {}, front: () => true }); const l = slow.load(); await settle(); slow.add(kept); ok([]); await l; eq(slow.data.rows.map((b) => b.id), ["b1"], "ผลที่เริ่มอ่านก่อนเก็บ");
  F.leaveNews("u:t", { board: kept, mine: true }, 0); eq(F.takeNews("u:t", F.NEWS_MS + 1), null, "หมดอายุ"); eq(F.takeNews("u:t"), null, "ครั้งเดียว");
}, NEXT);
await test("มีคนเก็บไปก่อนแล้ว (changed: false) = ไม่มีปุ่มย้อนกลับ (ไม่ย้อนของเขา)", async () => {
  const s = await settings("b1", true); await S.call({ method: "DELETE", path: "/boards/b1", key: "other-1", body: { confirm: true, reason: "คนอื่นเก็บก่อน" } });
  void s.f().a.go(); await settle(60); const h = await shelf({ onNews() {} }); eq([h.value.bar.text, h.value.bar.undo ?? null], ["เก็บ “งานร้าน ป่าตอง” เข้าคลังแล้ว", null], "แถบ");
}, NEXT);
await test("ระหว่างรอผล: ปิดแผ่นไม่ได้ ไม่มีการออกจากจอ · ถูกจออื่นทับ = ไม่พาใครออก แต่ข่าวรออยู่ที่หน้าแรก", async () => {
  const s = await settings("b1", true); const go = gate(isWrite); void s.f().a.go(); await settle(); eq([s.f().a.busy, s.f().a.visible], [true, true], "รอ"); s.f().a.close(); eq(s.log, [], "ปิดไม่ได้");
  await H.focus(false); await go(); await settle(60); eq([s.log, statusOf("b1")], [[], "ARCHIVED"], "จอไม่มีโฟกัส"); eq(F.takeNews("u:t")?.board.id, "b1", "ข่าว");
}, NEXT);
await test("เก็บล้ม: ข้อความอยู่ในแผ่น จอไม่ไปไหน บอร์ดอยู่ · กดอีกครั้ง = คีย์ใหม่ (เซิร์ฟเวอร์จำผลล้มไว้ตอบซ้ำ) แล้วสำเร็จ · ปิดแผ่นแล้วเปิดใหม่ข้อความหาย", async () => {
  const s = await settings("b1", true); net.cut = (q) => (isWrite(q) ? E500 : null); await s.f().a.go(); await settle(60);
  eq([s.f().a.error, s.f().a.busy, s.log, statusOf("b1"), F.takeNews("u:t")], ["ระบบขัดข้อง ลองใหม่", false, [], "ACTIVE", null], "ล้ม"); s.f().a.close(); eq(s.log, ["close"], "ปิดได้แล้ว");
  await s.ask(false); await s.ask(true); eq(s.f().a.error, null, "ล้างข้อความ"); net.cut = null; await s.f().a.go(); await settle(60); const k = net.asked.filter(isWrite).map((q) => q.key); eq([k.length, k[0] === k[1], statusOf("b1")], [2, false, "ARCHIVED"], "ครั้งสอง");
}, NEXT);
await test("เก็บสำเร็จแต่คำตอบหายทั้งสองครั้ง: ไม่บอกว่าสำเร็จ · จออ่านของจริงแล้วรู้ว่าอยู่ในคลัง (กู้ได้) · คีย์เดิม = ไม่เขียนซ้ำ", async () => {
  const s = await settings("b1", true); net.cut = (q) => (isWrite(q) ? "lost" : null); await s.f().a.go(); net.cut = null; await settle(80);
  const k = net.asked.filter(isWrite).map((q) => q.key); eq([k.length, k[0] === k[1], s.log.includes("leave")], [2, true, false], "ส่งซ้ำคีย์เดิม"); eq([s.f().d.archived, s.f().d.canRestore, s.f().a.visible], [true, true, false], "ของจริง"); eq(db.T.kanbanActivity.filter((a) => a.type === "BOARD_ARCHIVED" && a.boardId === "b1").length, 1, "ประวัติแถวเดียว");
}, NEXT);
await test("สิทธิ์ถูกถอดขณะแผ่นเปิด (403): แผ่นปิด ปุ่มหาย แถบบอกเหตุ ไม่ออกจากจอ ไม่ฝากข่าว", async () => {
  const s = await settings("b2", true); /* แอปจำการปฏิเสธไว้ต่อบอร์ด — ใช้คนละบอร์ดกับข้ออื่น */ net.cut = (q) => (isWrite(q) ? E403() : null); await s.f().a.go(); await settle(60);
  eq([s.f().d.can.archive, s.f().a.visible, s.log.includes("close"), s.log.includes("leave"), F.takeNews("u:t")], [false, false, true, false, null], "จอ"); has(s.f().ctl.bar?.text, "ยังไม่มีสิทธิ์เก็บบอร์ดนี้", "แถบ");
}, NEXT);
await test("ออกจากจอตั้งค่าก่อนรู้ผลแล้วล้ม: จอที่อยู่ข้างหน้าได้ยิน", async () => {
  const s = await settings("b1", true); const heard = []; const go = gate(isWrite); net.cut = (q) => (isWrite(q) ? E500 : null); void s.f().a.go(); await settle(); await s.r.unmount(); await mount(() => F.useLateFails("t", (x) => heard.push(x)), {}); await go(); await settle(60);
  eq(heard.length, 1, "จำนวน"); has(heard[0], "งานร้าน ป่าตอง", "บอกชื่อบอร์ด"); eq(F.takeNews("u:t"), null, "ไม่มีข่าวว่าสำเร็จ");
}, NEXT);

// ───────── บอร์ดในคลัง ─────────
await test("รายการ: ล่าสุดก่อน · ชื่อคนผ่าน people.ts (ไม่มีอีเมลหลุด) · ไม่รู้คนเก็บ = null · จำนวนการ์ดจริง", async () => {
  const h = await shelf(); eq(h.value.data.rows.map((b) => [b.id, b.by, b.cards]), [["b3", "พนักงานที่ยังไม่ตั้งชื่อ (u4)", 1], ["b4", null, 0]], "แถว");
  // เซิร์ฟเวอร์รุ่นนี้ปิดอีเมลให้แล้ว · แอปต้องกันเองด้วย (รุ่นอื่นเคยส่งอีเมลมาในช่องชื่อ)
  net.cut = (q) => (q.path === "/boards/archived" ? { status: 200, json: { data: [{ id: "b3", name: "ซ่อมบำรุงเรือ", archivedAt: null, archivedByName: "nid@example.com", cardCount: 1 }] } } : null); await h.value.refresh(); await settle(); eq(h.value.data.rows.length, 1, "แถว"); await settle(); if (JSON.stringify(h.value.data).includes("@")) throw new Error("อีเมลหลุด");
}, NEXT);
await test("กู้: แถวหายทันที มีแถบกำลังกู้ที่ไม่มีปุ่ม · กดรัว = คำสั่งเดียว · สำเร็จ = แถบเปิดบอร์ด · ประกาศให้จออื่นโหลดใหม่ครั้งเดียว · วาดไม่วน", async () => {
  const h = await shelf(); let heard = 0; const off = F.onChanged("shelf", null, () => heard++); const go = gate(isWrite); h.value.restore(B3); h.value.restore(B3); await settle();
  eq([ids(h), h.value.data.busy, h.value.bar.busy, F.barButtons(h.value.bar, true)], [["b4"], ["b3"], true, { act: null, close: false }], "ทันที"); await go(); await settle(60); off();
  eq([writes(), statusOf("b3"), h.value.bar.word, h.value.data.busy, heard], [["POST /boards/b3/restore"], "ACTIVE", "shelfOpen", [], 1], "สำเร็จ"); if (h.renders > 20) throw new Error(`วาด ${h.renders}`);
}, NEXT);
await test("กู้ล้ม: แถวกลับมาที่เดิม · แถบล้มมีทั้งลองอีกครั้งและกากบาท · ลองอีกครั้งหลังเซิร์ฟเวอร์ตอบล้ม = คีย์ใหม่ · สำเร็จแล้วแถบล้มหาย", async () => {
  const h = await shelf(); net.cut = (q) => (isWrite(q) ? E500 : null); h.value.restore(B3); await settle(80);
  eq([ids(h), h.value.bar, F.barButtons(h.value.fail, true), statusOf("b3")], [["b3", "b4"], null, { act: "tryAgain", close: true }, "ARCHIVED"], "ล้ม"); has(h.value.fail.text, "ยังไม่ได้กู้ “ซ่อมบำรุงเรือ”", "ข้อความ");
  net.cut = null; h.value.retryFail(); await settle(80); const k = net.asked.filter(isWrite).map((q) => q.key); eq([k[0] !== k[1], statusOf("b3"), h.value.fail, ids(h)], [true, "ACTIVE", null, ["b4"]], "ลองอีกครั้ง");
}, NEXT);
await test("ใบหนึ่งล้มอีกใบสำเร็จ: ผลสำเร็จไม่ทับผลล้ม · กดปิดได้ · สองใบล้ม = บอกครบ ไม่มีปุ่มลองที่กำกวม", async () => {
  const h = await shelf(); net.cut = (q) => (isWrite(q) && q.path.includes("b3") ? E500 : null); h.value.restore(B3); h.value.restore(B4); await settle(80); has(h.value.fail?.text, "ซ่อมบำรุงเรือ", "ล้มยังอยู่"); has(h.value.bar?.text, "โปรโมชันสงกรานต์", "สำเร็จ"); h.value.closeFail(); await settle(); eq(h.value.fail, null, "ปิดได้");
  net.cut = (q) => (isWrite(q) ? E500 : null); h.value.restore(B3); h.value.restore(B1); await settle(80); has(h.value.fail.text, "ซ่อมบำรุงเรือ", "ใบแรก"); has(h.value.fail.text, "งานร้าน ป่าตอง", "ใบสอง"); eq(F.barButtons(h.value.fail, true), { act: null, close: true }, "ปุ่ม");
}, NEXT);
await test("เน็ตหลุดระหว่างกู้: ส่งซ้ำหนึ่งครั้งคีย์เดิม · กดอีกครั้งใช้คีย์เดิม · ที่จริงกู้ไปแล้ว = แถวไม่กลับมาหลังอ่านของจริง", async () => {
  const h = await shelf(); net.cut = () => "off"; h.value.restore(B3); await settle(80); eq(ids(h), ["b3", "b4"], "กลับ"); has(h.value.fail.text, "เชื่อมต่อ", "เหตุ"); net.cut = null; h.value.retryFail(); await settle(80); eq([new Set(net.asked.filter(isWrite).map((q) => q.key)).size, statusOf("b3")], [1, "ACTIVE"], "คีย์");
  net.cut = (q) => (isWrite(q) ? "lost" : null); h.value.restore(B4); await settle(100); eq([statusOf("b4"), ids(h)], ["ACTIVE", []], "กู้ไปแล้วจริง");
}, NEXT);
await test("ผลเก่าห้ามทับผลใหม่: รายการที่เริ่มอ่านก่อนกู้มาถึงทีหลัง แถวที่กู้แล้วไม่โผล่กลับ · ถูกเก็บใหม่ทีหลัง = เห็นอีก", async () => {
  const h = await shelf(); let go; const p = new Promise((ok) => (go = ok)); let n = 0; net.hold = async (q) => { if (q.path === "/boards/archived" && !n++) await p; }; const slow = h.value.refresh(); await settle(); h.value.restore(B3); await settle(60); eq(ids(h), ["b4"], "กู้แล้ว"); go(); await slow; await settle(); eq(ids(h), ["b4"], "ผลเก่า");
  net.hold = null; Object.assign(db.T.kanbanBoard.find((b) => b.id === "b3"), { status: "ARCHIVED", archivedAt: new Date() }); await h.value.refresh(); await settle(); eq(ids(h), ["b3", "b4"], "เก็บใหม่");
}, NEXT);
await test("กู้ไม่ได้แล้ว (403 รายบอร์ด): แถวกลับ บอกให้ขอใคร ไม่มีปุ่มลองซ้ำ · ออกจากจอก่อนรู้ผลแล้วล้ม = จออื่นบอก ครั้งเดียว", async () => {
  const h = await shelf(); net.cut = (q) => (isWrite(q) ? E403("forbidden") : null); h.value.restore(B3); await settle(80); has(h.value.fail.text, "ให้เจ้าของร้านหรือผู้ดูแลบอร์ดกู้ให้", "ข้อความ"); eq([ids(h), F.barButtons(h.value.fail, true)], [["b3", "b4"], { act: null, close: true }], "จอ"); h.value.closeFail();
  const go = gate(isWrite); const heard = []; h.value.restore(B4); await settle(); await h.unmount(); await mount(() => F.useLateFails("t", (x) => heard.push(x)), {}); await go(); await settle(60); eq(heard.length, 1, "จำนวน"); has(heard[0], "โปรโมชันสงกรานต์", "ชื่อ");
}, NEXT);
await test("จอถูกทับตอนกู้ล้ม: แถบกำลังกู้ไม่ค้าง · ข้อความส่งต่อจออื่น", async () => {
  const h = await shelf(); const go = gate(isWrite); net.cut = (q) => (isWrite(q) ? E500 : null); h.value.restore(B3); await settle(); await H.focus(false); await go(); await settle(60); eq([h.value.bar, h.value.fail], [null, null], "ไม่ค้าง"); const heard = []; F.onLate("u:t", null, (l) => heard.push(...l.map((x) => x.text)))(); has(heard[0], "ซ่อมบำรุงเรือ", "ส่งต่อ");
}, NEXT);
await test("โหลดรายการ: เน็ตล้มครั้งแรก = จอลองใหม่ ไม่ใช่ปิดทางเข้า · มีรายการแล้วดึงลงล้ม = รายการอยู่ มีแถบปิดได้ · โหลดเงียบล้ม = ไม่กวน", async () => {
  net.cut = () => "off"; const h = await shelf(); eq([h.value.data.rows, h.value.data.error !== null, h.value.data.blocked, h.value.known, F.shutWhy("u:t", "shelf:s1")], [null, true, null, false, null], "ล้ม"); net.cut = null; h.value.retry(); await settle(60); eq([ids(h), h.value.data.error], [["b3", "b4"], null], "ลองใหม่");
  net.cut = () => "off"; await h.value.refresh(); await settle(); eq([ids(h), F.barButtons(h.value.fail, true)], [["b3", "b4"], { act: null, close: true }], "ดึงลง"); h.value.closeFail(); await settle(); await H.focus(false); await H.focus(true); await settle(60); eq(h.value.fail, null, "เงียบ");
}, NEXT);
await test("หลายระบบ: รวมทุกระบบ · ระบบหนึ่งปฏิเสธ = ข้าม · กู้ส่งไประบบของบอร์ดนั้น · ปฏิเสธครบทุกระบบ = ปิดทางเข้า", async () => {
  const mk = () => { const log = [], cut = {}; const st = new F.ShelfStore({ api: { systems: async () => [{ id: "s1", label: "หนึ่ง" }, { id: "s2", label: "สอง" }], list: async (s) => { log.push(s); if (cut[s]) throw Object.assign(new Error("x"), cut[s]); return (await S.call({ method: "GET", path: "/boards/archived", sys: s })).json.data.map((b) => ({ id: b.id, name: b.name, at: b.archivedAt, by: null, cards: b.cardCount })); }, restore: async (s, id) => log.push(`${s}:${id}`) }, newKey: () => "k", sleep: async () => {}, front: () => true, shut: () => null, onShut: (s, w) => log.push(`ปิด ${s} ${w}`), onData() {}, onNotice() {}, onLate() {}, onWritten() {} }); return { st, log, cut }; };
  const a = mk(); await a.st.load(); eq(a.st.data.rows.map((b) => `${b.systemId}:${b.id}`), ["s1:b3", "s1:b4", "s2:x1"], "รวม"); a.st.restore({ id: "x1", name: "บอร์ดระบบสอง", systemId: "s2" }); await settle(); if (!a.log.includes("s2:x1")) throw new Error("ผิดระบบ");
  const b = mk(); b.cut.s1 = { status: 403, code: "scope_missing" }; await b.st.load(); eq([b.st.data.rows.map((x) => x.id), b.st.data.blocked], [["x1"], null], "ข้าม"); b.cut.s2 = { status: 404, code: "not_found", detail: "ไม่พบบอร์ดนี้" }; /* คำตอบของรุ่นก่อน K3k */ const c = mk(); Object.assign(c.cut, b.cut); await c.st.load(); eq([c.st.data.rows, c.st.data.blocked], [null, "scope"], "ปิดครบ");
}, NEXT);

// ───────── บอร์ดถูกเก็บขณะเปิดอยู่ ─────────
const archiveByOther = async () => { const w = globalThis.__who; globalThis.__who = "u1"; const r = await S.call({ method: "DELETE", path: "/boards/b1", key: `other-${Math.random()}`, body: { confirm: true, reason: "คนอื่นเก็บบอร์ด" } }); eq(r.status, 200, "เตรียม"); globalThis.__who = w; };
function useBoardAt({ id }) { return F.useBoard(id, "s1", "t"); }
for (const [who, can] of [["u1", true], ["u2", true], ["u3", false]]) await test(`คนอื่นเก็บบอร์ดขณะเปิดอยู่ (${who}): เซิร์ฟเวอร์ตอบ 200 + ARCHIVED ⇒ จอบอร์ดรู้ ไม่วน · ปุ่มกู้ตามสิทธิ์จริง${NEXT ? "" : " (production ไม่บอก = ไม่มีปุ่มกู้)"}`, async () => {
  globalThis.__who = who; const b = await mount(useBoardAt, { id: "b1" }); await b.value.load(); await settle(60); eq(b.value.data.archived, undefined, "ปกติ"); await archiveByOther(); await b.value.load(true); await settle(60);
  eq([b.value.data.archived, b.value.error], [{ restore: NEXT ? can : null }, null], "จอ"); const n = b.renders; await settle(100); eq(b.renders, n, "นิ่ง");
  const s = await settings(); eq([s.f().d.archived, s.f().d.canRestore ?? null, s.f().d.can.archive], [true, NEXT ? can : null, false], "จอตั้งค่า");
});
await test("เพิ่มการ์ดในบอร์ดที่เพิ่งถูกเก็บ = เซิร์ฟเวอร์ปฏิเสธ แล้วจอเปลี่ยนเป็นข้อความเอง · กู้จากจอนั้น = บอร์ดกลับมาโดยไม่ต้องออก และแถบไม่มีปุ่มเปิดบอร์ดซ้ำ", async () => {
  const b = await mount(useBoardAt, { id: "b1" }); await b.value.load(); await settle(60); await archiveByOther(); let bad = null; await b.value.addCard("c1", "งานใหม่", "kx").catch((e) => (bad = e)); await settle(80); eq([bad?.status, b.value.data.archived], [409, { restore: true }], "ปฏิเสธ");
  const h = await shelf({ list: false }); eq(lists(), 0, "ไม่ถามรายการ"); h.value.restore(B1); await settle(100); eq([statusOf("b1"), b.value.data.archived, b.value.data.columns.length, h.value.bar.undo ?? null], ["ACTIVE", undefined, 2, null], "กลับมา");
}, NEXT);
await test("หลังเก็บ/กู้: จอที่ฟังโหลดใหม่ · ปฏิทินทิ้งเดือนอื่นที่จำไว้ (ไม่แวบงานของบอร์ดที่เก็บไป)", async () => {
  const seen = []; let cards = ["k1"]; const st = new F.PlanStore({ keyOf: (q) => q, load: async (q) => { await settle(5); return { q, cards: [...cards] }; }, apply: (d) => d, front: () => true, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onState: (s) => seen.push([s.q, s.data?.cards ?? null]), onNotice() {}, onLate() {}, blocked: () => false }, "ธ.ค.");
  await st.load(); st.ask("ม.ค."); await settle(40); cards = []; st.forget(); await settle(40); seen.length = 0; st.ask("ธ.ค."); await settle(40); if (seen.some(([q, c]) => q === "ธ.ค." && c?.length)) throw new Error("แวบของเก่า"); eq(seen.at(-1), ["ธ.ค.", []], "ของจริง");
});

// ───────── จอเดิมทุกจอได้ยินเรื่องเก็บ/กู้ (hook จริงของจอ · ลบการฟังตัวใดตัวหนึ่ง = ข้อของจอนั้นแดง) ─────────
/** คำตอบกำหนดเองของเรื่องที่ฐานในหน่วยความจำไม่รองรับ */
const CAL = (cards = []) => ({ json: { data: { days: { "2026-12-25": { cards, external: [] } }, unscheduled: [] } } });
const K1 = { id: "k1", title: "เติมถังอากาศ 12 ใบ", dueAt: "2026-12-25T05:00:00.000Z", columnName: "รอทำ", assignees: [], isOverdue: false, isDone: false };
const cardBack = { description: null, dueAt: K1.dueAt, startAt: null, status: "ACTIVE", checklists: [], comments: [], attachments: [], mirror: { isMirror: false }, watching: false, viewerCan: null };
const cardFull = { cardId: "k1", title: K1.title, board: { id: "b1", name: "งานร้าน ป่าตอง" }, column: { id: "c1" }, completedAt: null, assignees: [], labels: [] };
const own = (q) => (q.method !== "GET" ? null : q.path === "/cards/k1" ? { json: { data: cardBack } } : q.path === "/cards/k1/detail" ? { json: { data: cardFull } } : /\/labels$/.test(q.path) ? { json: { data: [] } } : /calendar$/.test(q.path) ? CAL([K1]) : /timeline$/.test(q.path) ? { json: { data: { rows: [{ key: "all", label: "", bars: [{ cardId: "k1", title: K1.title, startAt: null, dueAt: K1.dueAt, startDay: "2026-12-25", endDay: "2026-12-25", isOverdue: false, isDone: false, assignees: [] }] }], unscheduled: 0 } } } : /^\/reports\//.test(q.path) ? { json: { data: { rows: [] } } } : null);
const gets = (p) => net.asked.filter((q) => q.method === "GET" && q.path === p).length;
const took = async () => { await archiveByOther(); F.emitChanged("shelf", "b1"); await settle(80); };
const backAgain = async () => { Object.assign(db.T.kanbanBoard.find((b) => b.id === "b1"), { status: "ACTIVE", archivedAt: null }); F.emitChanged("shelf", "b1"); await settle(80); };
const homeAt = () => mount(F.useHome, { tenantId: "t", sys: "s1", beside: false, counts: false });
await test("หน้าแรกได้ยิน: บอร์ดที่เก็บหายจากรายการ กู้แล้วกลับมา โดยไม่ต้องออกจากจอ", async () => {
  const h = await homeAt(); const ids = () => h.value.data.boards?.map((b) => b.id); await h.value.load(); await settle(60); eq(ids(), ["b1", "b2"], "ก่อน"); await took(); eq(ids(), ["b2"], "เก็บ"); await backAgain(); eq(ids(), ["b1", "b2"], "กู้");
});
await test("รายงานได้ยิน: ตัวเลขและรายชื่อบอร์ดถูกอ่านใหม่", async () => {
  net.cut = own; const r = await mount(F.useReports, { tenantId: "t", sys: "s1", say() {} }); eq(r.value.boards?.map((b) => b.id), ["b1", "b2"], "ก่อน"); const n = gets("/reports/workload"); await took(); eq([r.value.boards.map((b) => b.id), gets("/reports/workload") - n], [["b2"], 1], "หลัง");
});
await test("ตั้งค่า/สมาชิก/ป้ายได้ยิน: คนอื่นเก็บ = อยู่ในคลัง · กู้จากจอนั้น = ใช้งานต่อได้ ไม่ค้าง", async () => {
  const s = await settings(); eq(s.f().d.archived, undefined, "ก่อน"); await took(); eq(s.f().d.archived, true, "เก็บ"); await backAgain(); eq(s.f().d.archived, undefined, "กู้");
});
await test("จอบอร์ดได้ยิน (จอรายการใช้ตัวเดียวกัน)", async () => { const b = await mount(useBoardAt, { id: "b1" }); await b.value.load(); await settle(60); await took(); eq(!!b.value.data.archived, true, "เก็บ"); await backAgain(); eq(b.value.data.archived, undefined, "กู้"); });
for (const [what, hook, args] of [["ปฏิทิน", () => F.useBoardCal, { boardId: "b1", sys: "s1", tenantId: "t" }], ["ไทม์ไลน์", () => F.useTimeline, { boardId: "b1", sys: "s1", tenantId: "t" }]]) {
  await test(`${what}ได้ยิน: บอร์ดถูกเก็บขณะเปิดค้าง = ข้อความอยู่ในคลัง ตั้งวันไม่ได้ · กู้แล้วกลับมาตั้งวันได้`, async () => {
    net.cut = own; const p = await mount(hook(), args); eq([p.value.shelved, p.value.can], [null, true], "ก่อน"); await took(); eq([p.value.shelved, p.value.can], [{ restore: NEXT ? true : null }, false], "เก็บ"); p.value.store.set({ cardId: "k1", title: K1.title, to: { dueAt: null }, was: { dueAt: K1.dueAt } }); await settle(60); eq(writes(), [], "ไม่เขียน"); await backAgain(); eq([p.value.shelved, p.value.can], [null, true], "กู้");
  });
  await test(`${what}: จอยังไม่รู้ว่าบอร์ดถูกเก็บ แล้วตั้งวัน = ไม่เขียน บอกเหตุ และจอเปลี่ยนเป็นข้อความเอง`, async () => {
    net.cut = own; const p = await mount(hook(), args); await archiveByOther(); p.value.store.set({ cardId: "k1", title: K1.title, to: { dueAt: null }, was: { dueAt: K1.dueAt } }); await settle(100); eq([writes(), !!p.value.shelved, p.value.fail?.again], [[], true, false], "จอ"); has(p.value.fail.text, "ยังไม่ได้เปลี่ยนวัน · บอร์ดนี้อยู่ในคลัง", "เหตุ");
  });
  await test(`${what}: เซิร์ฟเวอร์ไม่ให้อ่านงานของบอร์ดในคลัง (404) = ยังรู้ว่าอยู่ในคลัง ไม่ค้างที่ของเดิม · บอร์ดปกติอ่านไม่ได้ = จอผิดพลาดตามเดิม`, async () => {
    const no = (q) => (/(calendar|timeline)$/.test(q.path) ? { status: 404, error: { code: "not_found", message_th: "ไม่พบบอร์ดนี้", message_en: "x" } } : own(q));
    net.cut = own; const p = await mount(hook(), args); net.cut = no; await took(); eq([!!p.value.shelved, p.value.can], [true, false], "ในคลัง"); await p.unmount(); await backAgain(); const o = await mount(hook(), args); eq([o.value.shelved, o.value.state.data, o.value.state.error !== null], [null, null, true], "ปกติ");
  });
}
await test("ปฏิทินรวมได้ยิน: อ่านใหม่", async () => { net.cut = own; await mount(F.useAllCal, { sys: "s1", tenantId: "t" }); const n = gets("/calendar"); F.emitChanged("shelf", "b1"); await settle(80); eq(gets("/calendar") - n, 1, "ครั้ง"); });

// ───────── การ์ดของบอร์ดในคลัง (เปิดจาก "งานของฉัน" ของเซิร์ฟเวอร์ที่ยังไม่กรอง) ─────────
const cardAt = () => mount(F.useCard, { cardId: "k1", sys: "s1", tenantId: "t" });
await test("จอการ์ดของบอร์ดในคลัง: รู้จาก boards.get ของทั้งสองรุ่น · แก้อะไรไม่ได้เลยแม้แต่กู้การ์ด · กู้บอร์ดแล้วแก้ได้โดยไม่ต้องออก", async () => {
  net.cut = own; const k = await cardAt(); const on = () => Object.entries(k.value.data.can).filter(([, v]) => v).map(([x]) => x); eq(k.value.data.shelved, undefined, "ปกติ"); if (!on().includes("edit")) throw new Error("ปกติต้องแก้ได้"); k.value.openSheet("due"); await settle(); eq(k.value.sheet, "due", "แผ่น");
  await took(); eq([k.value.data.shelved, on(), k.value.sheet, k.value.systemId], [{ restore: NEXT ? true : null }, [], null, "s1"], "อยู่ในคลัง"); await backAgain(); eq([k.value.data.shelved, on().includes("edit")], [undefined, true], "กู้");
});
const SHUT = { status: 409, error: { code: "state_conflict", message_th: "บอร์ดนี้อยู่ในคลัง", message_en: "Archived" } };
await test("เซิร์ฟเวอร์ที่ไม่ให้อ่านการ์ดของบอร์ดในคลัง (409): การ์ดที่เปิดค้างเปลี่ยนเป็นข้อความอยู่ในคลัง · ปฏิทินที่เปิดค้างไม่เขียน · 409 เรื่องอื่นไม่ถือว่าอยู่ในคลัง · เปิดใหม่ = จอผิดพลาดพร้อมเหตุ", async () => {
  const no = (q) => (q.method === "GET" && /^\/cards\//.test(q.path) ? SHUT : own(q)); net.cut = own; const k = await cardAt(); net.cut = no; F.emitChanged("shelf", "b1"); await settle(80); eq([k.value.data.shelved, k.value.data.can.edit], [undefined, true], "บอร์ดยังใช้งานอยู่");
  net.cut = own; const c = await mount(F.useBoardCal, { boardId: "b1", sys: "s1", tenantId: "t" }); net.cut = no; await archiveByOther(); c.value.store.set({ cardId: "k1", title: K1.title, to: { dueAt: null }, was: { dueAt: K1.dueAt } }); await settle(100); eq([writes(), !!c.value.shelved], [[], true], "ปฏิทิน"); has(c.value.fail.text, "บอร์ดนี้อยู่ในคลัง", "เหตุ");
  F.emitChanged("shelf", "b1"); await settle(80); eq([!!k.value.data.shelved, k.value.data.can.edit], [true, false], "การ์ด"); const n = await cardAt(); eq([n.value.data, n.value.error?.text], [null, "บอร์ดนี้อยู่ในคลัง"], "เปิดใหม่");
});
await test("เปิดการ์ดได้แต่อ่านบอร์ดไม่ได้เพราะเน็ต: ไม่รู้ = ไม่เดาว่าอยู่ในคลัง", async () => { net.cut = (q) => (q.path === "/boards/b1" ? "off" : q.path === "/cards/k1/detail" ? { json: { data: { ...cardFull, role: "ADMIN", columns: [{ id: "c1", name: "รอทำ", isDoneColumn: false }] } } } : own(q)); const k = await cardAt(); eq([k.value.data?.card.title, k.value.data?.shelved], [K1.title, undefined], "การ์ด"); });
await test("บอร์ดที่เซิร์ฟเวอร์ไม่บอกสถานะ (รุ่นเก่า) หรือบอกค่าที่ไม่รู้จัก = บอร์ดปกติ ทั้งจอบอร์ด ตั้งค่า ปฏิทิน การ์ด", async () => {
  const real = await S.call({ method: "GET", path: "/boards/b1" });
  for (const status of [undefined, null, "PAUSED"]) {
    net.cut = (q) => (q.method === "GET" && q.path === "/boards/b1" ? { json: { data: { ...real.json.data, status } } } : own(q));
    const b = await mount(useBoardAt, { id: "b1" }); await b.value.load(); await settle(60); const s = await settings(), c = await mount(F.useBoardCal, { boardId: "b1", sys: "s1", tenantId: "t" }), k = await cardAt();
    eq([b.value.data.archived, s.f().d.archived, c.value.shelved, k.value.data.shelved, b.value.data.columns.length], [undefined, undefined, null, undefined, 2], `status ${status}`); for (const x of open.splice(0)) await x.unmount();
  }
});

// ───────── R2: เขียนแล้วได้ 409 เพราะบอร์ดเพิ่งถูกเก็บ (K3l) — ข้อความต้องตรงเหตุ ข้อความที่พิมพ์ไม่หาย ─────────
const NOT_SAVED = "ยังไม่ได้บันทึก · บอร์ดนี้อยู่ในคลัง";
/** คำตอบของด่าน K3l (`api/guards.ts` boardOpenOrRetry) หลังผ่าน `lib/api/idempotency.ts` — ไม่มี details */
const K3L = { status: 409, error: { code: "state_conflict", message_th: "บอร์ดนี้ถูกเก็บเข้าคลังแล้ว — กู้คืนบอร์ดก่อนจึงแก้ไขได้", message_en: "This board is archived. Restore the board first." } };
/** คนอื่นแก้ก่อน (`api/ops/cards.ts`) — รหัสเดียวกัน */
const EDITED = { status: 409, error: { code: "state_conflict", message_th: "มีคนแก้การ์ดนี้หลังจากที่อ่านไป", message_en: "Someone changed this card since you read it." } };
const YES = Object.fromEntries(["update", "move", "complete", "assign", "label", "comment", "archive", "restore", "moveToBoard"].map((k) => [k, true]));
const full2 = { ...cardFull, role: "ADMIN", viewerCan: YES, isMirror: false, contentVersion: "v1", columns: [{ id: "c1", name: "รอทำ", isDoneColumn: false }, { id: "c2", name: "เสร็จแล้ว", isDoneColumn: true }] };
const back2 = { ...cardBack, viewerCan: undefined, contentVersion: "v1", checklists: [{ id: "L1", title: "ขั้นตอน", items: [{ id: "s1", text: "ล้างถัง", done: false }] }] };
const own2 = (q) => (q.method === "GET" && q.path === "/cards/k1" ? { json: { data: back2 } } : q.path === "/cards/k1/detail" ? { json: { data: full2 } } : own(q));
/** เซิร์ฟเวอร์รุ่น K3l: การ์ดของบอร์ดในคลังอ่านและเขียนไม่ได้ */
const k3l = (q) => (statusOf("b1") === "ARCHIVED" && (isWrite(q) || /^\/cards\//.test(q.path)) ? K3L : own2(q));
/** จอการ์ด + ทุกข้อความที่เคยขึ้นแถบ */
/** `shop` ต่างกัน = ไม่ติดข้อความที่ส่งไม่สำเร็จของข้อก่อนหน้า (drafts.ts จำต่อคน+ร้าน+การ์ด) */
const cardSaid = async (shop = "t") => { const said = []; const r = await mount((p) => { const k = F.useCard(p); if (k.bar && said.at(-1) !== k.bar.text) said.push(k.bar.text); return k; }, { cardId: "k1", sys: "s1", tenantId: shop }); return { r, said }; };
const U2 = { userId: "u2", name: "สมชาย" }, LB = { id: "l1", name: "ด่วน" };
const CARD_WRITES = [
  ["ชื่อ", (s) => s.rename("ชื่อใหม่"), (s) => s.data.unsent.title?.text === "ชื่อใหม่"], ["รายละเอียด", (s) => s.describe("ข้อความใหม่"), (s) => s.data.unsent.detail?.text === "ข้อความใหม่"],
  ["กำหนดส่ง", (s) => s.setDue(null)], ["ผู้รับผิดชอบ", (s) => s.setPeople([U2])], ["ป้าย", (s) => s.setLabels([LB])],
  ["เพิ่มขั้นตอน", (s) => s.addStep("L1", "เติมลม", "ขั้นตอน"), (s) => s.data.unsent.steps[0]?.text === "เติมลม"], ["ติ๊กขั้นตอน", (s) => s.tick("s1", true)], ["ลบขั้นตอน", (s) => (s.removeStep("s1"), void s.flush())],
  ["ย้ายคอลัมน์", (s) => s.move("c2")], ["ทำเสร็จ", (s) => void s.toggleDone()], ["เก็บการ์ด", (s) => s.archive()], ["ทำสำเนา", (s) => s.duplicate()], ["ติดตาม", (s) => s.watch(true)],
  ["ย้ายไปบอร์ดอื่น", (s) => void s.moveToBoard({ boardId: "b2", column: { id: "c4", name: "ลูกค้าใหม่", isDoneColumn: false } }, "kk").catch(() => {})],
];
for (const [what, go, kept] of CARD_WRITES) await test(`ร1 จอการ์ด ${what}: บอร์ดเพิ่งถูกเก็บ (409) = "${NOT_SAVED}" ไม่เคยขึ้นว่ามีคนแก้ก่อน${kept ? " · ข้อความที่พิมพ์ยังอยู่" : ""}`, async () => {
  net.cut = k3l; const { r, said } = await cardSaid(); await archiveByOther(); go(r.value.store); await settle(120);
  if (!writes().filter((w) => !w.startsWith("DELETE /boards")).length) throw new Error("ไม่ได้ส่งคำสั่ง"); eq([said.at(-1), r.value.bar?.bad, !!r.value.bar?.undo, !!r.value.data.shelved], [NOT_SAVED, true, false, true], "จอ"); if (said.some((x) => /มีคนแก้/.test(x))) throw new Error(`ผิดเหตุ: ${said}`);
  if (kept && !kept(r.value.store)) throw new Error(`ข้อความหาย ${canon(r.value.store.data.unsent)}`);
});
await test("ร1 จอการ์ด ความเห็น: ข้อความกลับเข้าช่องพิมพ์ · บอกเหตุถูก", async () => { net.cut = k3l; const { r, said } = await cardSaid(); await archiveByOther(); r.value.setComment("ถังรั่ว"); await r.value.send(); await settle(120); eq([r.value.comment(), said.at(-1), !!r.value.data.shelved], ["ถังรั่ว", NOT_SAVED, true], "ช่อง"); });
await test("ร1 หลายคำสั่งค้างคิว: บอกครั้งเดียว · กู้บอร์ดแล้วข้อความที่พิมพ์ยังรออยู่ แถบอยู่ในคลังหายเอง", async () => {
  net.cut = k3l; const { r, said } = await cardSaid(); await archiveByOther(); r.value.store.rename("ชื่อใหม่"); r.value.store.describe("ข้อความใหม่"); await settle(160); eq([said.filter((x) => x === NOT_SAVED).length, r.value.store.data.unsent.title.text, r.value.store.data.unsent.detail.text], [1, "ชื่อใหม่", "ข้อความใหม่"], "ครั้งเดียว");
  await backAgain(); eq([r.value.data.shelved, r.value.data.can.edit, r.value.data.unsent.title.text, r.value.bar], [undefined, true, "ชื่อใหม่", null], "กู้");
});
await test("ร1 409 เพราะมีคนแก้ก่อนจริง (บอร์ดใช้งานอยู่) = ข้อความเดิม · อ่านของจริงไม่ได้ = คำของเซิร์ฟเวอร์ ไม่เดาว่ามีคนแก้ แล้วแก้ให้ตรงเมื่ออ่านได้ · ปิดจอก่อนรู้ = จออื่นบอก", async () => {
  net.cut = (q) => (isWrite(q) ? EDITED : own2(q)); const a = await cardSaid(); a.r.value.store.rename("ชื่อใหม่"); await settle(120); eq([a.r.value.bar.text.includes("มีคนแก้การ์ดนี้ก่อนหน้านี้"), a.r.value.data.can.edit], [true, true], "แก้ก่อน"); await a.r.unmount();
  let off = false; net.cut = (q) => (off && !isWrite(q) ? "off" : k3l(q)); const b = await cardSaid(); await archiveByOther(); off = true; b.r.value.store.rename("ชื่อสอง"); await settle(120); eq([b.r.value.bar.text, b.said.some((x) => /มีคนแก้/.test(x))], [K3L.error.message_th, false], "อ่านไม่ได้"); off = false; await b.r.value.reload(); await settle(60); eq(b.said.at(-1), NOT_SAVED, "อ่านได้แล้ว"); await b.r.unmount();
  Object.assign(db.T.kanbanBoard.find((x) => x.id === "b1"), { status: "ACTIVE", archivedAt: null }); const c = await cardSaid(); await archiveByOther(); const go = gate((q) => q.method === "GET"); c.r.value.store.rename("ชื่อสาม"); await settle(60); eq(c.said, [], "ยังไม่พูด"); const heard = []; await c.r.unmount(); F.onLate("u:t", null, (l) => heard.push(...l.map((x) => x.title)))(); await go(); eq(heard, [K1.title], "จออื่น");
});
await test("ร1 กำลังพิมพ์อยู่ตอนรู้ว่าบอร์ดถูกเก็บ: ช่องพิมพ์ถูกถอดแล้วส่งไม่ได้ = เก็บข้อความไว้ และบอก ไม่เงียบ", async () => {
  net.cut = own2; const { r } = await cardSaid(); await took(); eq(r.value.bar, null, "ก่อน"); r.value.store.rename("ชื่อใหม่", K1.title); await settle(); eq([r.value.bar?.text, r.value.data.unsent.title.text], [NOT_SAVED, "ชื่อใหม่"], "ชื่อ"); r.value.closeBar(); await settle(); r.value.store.addStep("L1", "เติมลม", "x"); await settle(); eq([r.value.bar?.text, r.value.data.unsent.steps[0].text], [NOT_SAVED, "เติมลม"], "ขั้นตอน"); eq(writes().filter((w) => !w.startsWith("DELETE /boards")), [], "ไม่ส่ง");
});
/** จอบอร์ด (จอรายการใช้ hook เดียวกัน) */
const boardSaid = async () => { const said = []; const r = await mount(() => { const b = F.useBoard("b1", "s1", "t"); if (b.bar && said.at(-1) !== b.bar.text) said.push(b.bar.text); return b; }, {}); await r.value.load(); await settle(60); return { r, said, s: r.value.store }; };
const quiet = (p) => void p.catch(() => {});
for (const [what, go] of [["ลาก/ย้าย", (s) => s.move("k1", "c2", 0)], ["เพิ่มการ์ด", (s) => quiet(s.addCard("c1", "ใหม่", "a"))], ["เพิ่มคอลัมน์", (s) => quiet(s.addColumn("ใหม่", "b"))], ["ชื่อคอลัมน์", (s) => quiet(s.renameColumn("c1", "ใหม่", "c"))], ["เลื่อนคอลัมน์", (s) => s.moveColumn("c1", 1)], ["เก็บคอลัมน์", (s) => s.archiveColumn("c2")], ["คอลัมน์งานเสร็จ", (s) => quiet(s.setDoneColumn("c1", true))]])
  await test(`ร1 จอบอร์ด ${what}: 409 เพราะบอร์ดในคลัง = "${NOT_SAVED}" หลังจอรู้ของจริง`, async () => { net.cut = k3l; const { r, said, s } = await boardSaid(); await archiveByOther(); go(s); await settle(120); if (!writes().filter((w) => w !== "DELETE /boards/b1").length) throw new Error("ไม่ได้ส่งคำสั่ง"); eq([said.at(-1), r.value.bar?.bad, !!r.value.data.archived], [NOT_SAVED, true, true], "จอ"); });
for (const [what, go, word] of [["ย้าย", (s) => s.moveMany(["k1", "k2"], "c2"), "ยังไม่ได้ย้าย"], ["ทำเสร็จ", (s) => s.finishMany(["k1", "k2"]), "ยังไม่ได้"], ["เก็บ", (s) => s.archiveMany(["k1", "k2"]), "ยังไม่ได้เก็บ"], ["ตั้งวัน", (s) => s.dueMany(["k1", "k2"], null, new Set(["k1", "k2"])), "ยังไม่ได้"]])
  await test(`ร1 จอรายการ ${what}หลายใบ: บอกจำนวนที่ไม่ได้ทำ + เหตุว่าบอร์ดถูกเก็บ`, async () => { net.cut = k3l; const { r, s } = await boardSaid(); await archiveByOther(); go(s); await settle(120); has(r.value.bar?.text, word, "จำนวน"); has(r.value.bar.text, "บอร์ดนี้ถูกเก็บเข้าคลังแล้ว", "เหตุ"); eq([r.value.bar.bad, !!r.value.data.archived], [true, true], "จอ"); });
await test("ร1 ย้อนกลับหลังบอร์ดถูกเก็บ: ใบเดียว = ยังไม่ได้บันทึก · ทั้งชุด = ยังไม่ได้เอากลับ + อยู่ในคลัง (ไม่อ้างหมดเวลา/มีคนแก้) · กู้บอร์ดแล้วลองอีกครั้งใช้รหัสเดิม", async () => {
  const real = await S.call({ method: "GET", path: "/boards/b1" }); const can = { ...(real.json.data.viewerCan ?? {}), moveCard: true, createCard: true, bulkUpdate: true, bulkArchive: true }; let there = false; const shown = () => ({ ...real.json.data, status: statusOf("b1"), viewerCan: can, columns: real.json.data.columns.map((x) => (there ? { ...x, cards: x.id === "c2" ? real.json.data.columns[0].cards : [] } : x)) });
  const k = (q) => (q.path === "/boards/b1" && !isWrite(q) ? { json: { data: shown() } } : isWrite(q) && statusOf("b1") !== "ARCHIVED" && q.path !== "/boards/b1" ? ((there = q.path !== "/undo"), { json: { data: { ok: true, skipped: [], remaining: [], undoToken: "TK", placedAt: "between", restored: 2 } } }) : k3l(q)); net.cut = k;
  const { r, said, s } = await boardSaid(); eq(s.data.sets, true, "ย้อนด้วยรหัส"); s.moveMany(["k1", "k2"], "c2"); await settle(100); has(r.value.bar.text, "ย้าย", "ก่อน"); await archiveByOther(); r.value.undo(); await settle(160); eq([said.at(-1), r.value.bar.again], ["ยังไม่ได้เอากลับ 2 งาน · บอร์ดนี้อยู่ในคลัง", true], "ทั้งชุด");
  await backAgain(); net.asked = []; r.value.undo(); await settle(160); eq([net.asked.filter(isWrite).map((q) => [q.path, q.body.token]), r.value.data.columns.map((c) => c.cards.length)], [[["/undo", "TK"]], [2, 0]], "ลองอีกครั้ง");
  s.move("k1", "c2", 0); await settle(80); await archiveByOther(); r.value.undo(); await settle(120); eq([said.at(-1), r.value.bar?.text], [NOT_SAVED, NOT_SAVED], "ใบเดียว"); await backAgain(); eq(r.value.bar, null, "กู้แล้วแถบหาย");
});

// ───────── R3: 409 กับ production วันนี้ (เซิร์ฟเวอร์ไม่บอกรุ่นเนื้อหา) — ข้อความและลำดับคำขอตรึงไว้ทั้งตาราง · ตารางนี้เขียวกับโค้ดก่อน R3 ด้วย ─────────
const bare = ({ contentVersion: _, ...x }) => x;
/** การ์ดของ production: ไม่มี contentVersion */
const prod = (q) => (q.method === "GET" && q.path === "/cards/k1" ? { json: { data: bare(back2) } } : q.path === "/cards/k1/detail" ? { json: { data: bare(full2) } } : own(q));
const WHY = (th, code = "state_conflict") => ({ status: 409, error: { code, message_th: th, message_en: "Conflict" } });
const FULL = WHY("คอลัมน์ “เสร็จแล้ว” เต็มแล้ว (5/5)"), OTHER = WHY("ทำรายการนี้ไม่ได้ตอนนี้");
const asks = () => net.asked.map((q) => `${q.method} ${q.path}`);
const CARD_READ = ["GET /cards/k1/detail", "GET /cards/k1", "GET /boards/b1"];
/** ค้างคำสั่งเขียนและการอ่านแยกกัน — ปล่อยทีละขั้น · การอ่านก่อนคำสั่งเขียนแรก (ชื่อการ์ดกับเซิร์ฟเวอร์ที่ไม่ส่งรุ่น · K7i R3 N2) ผ่านเลย */
const twoGates = () => { const w = {}, wait = { write: new Promise((ok) => (w.write = ok)), read: new Promise((ok) => (w.read = ok)) }; const early = net.asked.length; net.hold = (q) => (isWrite(q) ? wait.write : net.asked.slice(early).some(isWrite) ? wait.read : undefined); return async (k) => { w[k](); await settle(80); }; };
/** ยิงคำสั่งขณะการอ่านทุกตัวค้าง ⇒ ข้อความที่ขึ้นตอนนั้นมาจากคำตอบของคำสั่งล้วน ๆ แล้วปล่อยให้อ่านจนจบ */
async function shoot(x, go, answer, data = prod) {
  net.cut = (q) => (isWrite(q) ? answer(q) : data(q)); net.asked = []; x.said.length = 0; const free = twoGates(); go(x.s ?? x.r.value.store); await settle(); await free("write"); const first = [...x.said], sent = asks().filter((l) => !l.startsWith("GET")); await free("read"); net.hold = null;
  return { first, said: [...x.said], sent, asks: asks() };
}
const PROD_CARD = [
  ["ชื่อ (เหตุอื่น)", (s) => s.rename("ชื่อใหม่"), OTHER, ["PATCH /cards/k1"], [], (s) => s.data.unsent.title?.text === "ชื่อใหม่", CARD_READ],
  ["รายละเอียด (เหตุอื่น)", (s) => s.describe("ข้อความใหม่"), OTHER, ["PATCH /cards/k1"], ["บันทึกรายละเอียดแล้ว"], (s) => s.data.unsent.detail?.text === "ข้อความใหม่"],
  ["ย้ายเข้าคอลัมน์เต็ม", (s) => s.move("c2"), FULL, ["POST /cards/k1/move"], ["ย้ายไป “เสร็จแล้ว” แล้ว"], (s) => s.data.card.columnId === "c1"],
  ["ทำเสร็จ", (s) => void s.toggleDone(), FULL, ["POST /cards/k1/complete"], ["เสร็จแล้ว"], (s) => s.data.card.completedAt === null],
  ["เก็บการ์ด", (s) => s.archive(), OTHER, ["DELETE /cards/k1"], [], (s) => !s.data.card.archived],
  ["รหัสกันกดซ้ำชน", (s) => s.rename("ชื่อใหม่"), WHY("Idempotency-Key ซ้ำกับคำขออื่น", "idempotency_conflict"), ["PATCH /cards/k1"], [], (s) => s.data.unsent.title?.text === "ชื่อใหม่", CARD_READ],
];
for (const [what, go, answer, sent, before, kept, /** อ่านก่อนเขียน (ข้อความที่พิมพ์ ไม่มีรุ่นให้เทียบ) */ first = []] of PROD_CARD) await test(`น4 production จอการ์ด ${what}: ได้ 409 = คำของเซิร์ฟเวอร์ทันทีก่อนอ่านซ้ำ · ไม่เปลี่ยนเป็นเหตุอื่นทีหลัง · อ่านใหม่ชุดเดียวเท่าเดิม`, async () => {
  const k = (net.cut = prod, await cardSaid(`t-${what}`)); const got = await shoot(k, go, () => answer); const word = answer.error.code === "state_conflict" ? answer.error.message_th : "ทำรายการไม่สำเร็จ";
  eq([got.first.length, got.first.slice(0, -1).every((x, i) => x.includes(before[i])), got.first.at(-1).startsWith(word), got.said], [before.length + 1, true, true, got.first], `ข้อความ ${got.said}`); eq([got.sent, got.asks], [sent, [...first, ...sent, ...CARD_READ]], "คำขอ"); eq([kept(k.r.value.store), k.r.value.data.can.edit, k.r.value.bar.bad, !!k.r.value.bar.undo], [true, true, true, false], "จอ");
});
await test("น4 production สองคนแก้ชื่อพร้อมกัน (ไม่มีรุ่น): อ่านก่อนเขียนชื่อ พบชื่อของเขา = ไม่ทับ บอก ข้อความอยู่ · รายละเอียดที่ตามมายังส่ง ไม่อ่านเพิ่ม", async () => {
  net.cut = prod; const k = await cardSaid("t-สองคน"); const seen = []; const got = await shoot(k, (s) => { s.rename("ชื่อของเรา"); s.describe("ข้อความของเรา"); }, (q) => (seen.push(Object.keys(q.body).sort()), { json: { data: {} } }), (q) => (q.path === "/cards/k1/detail" ? { json: { data: { ...bare(full2), title: "ของอีกคน" } } } : prod(q)));
  eq([got.asks, seen], [[...CARD_READ, "PATCH /cards/k1", ...CARD_READ], [["description"]]], "คำขอ"); has(got.said.at(-1), "มีคนแก้การ์ดนี้ก่อนหน้านี้", "บอก"); eq([k.r.value.data.card.title, k.r.value.data.unsent.title?.text], ["ของอีกคน", "ชื่อของเรา"], "จอ");
});
const manyAble = async () => { const real = await S.call({ method: "GET", path: "/boards/b1" }); const can = { ...(real.json.data.viewerCan ?? {}), moveCard: true, createCard: true, bulkUpdate: true, bulkArchive: true }; return (q) => (q.path === "/boards/b1" && !isWrite(q) ? { json: { data: { ...real.json.data, status: statusOf("b1"), viewerCan: can } } } : own(q)); };
for (const [what, go, answer, sent, before, word] of [
  ["ลากเข้าคอลัมน์เต็ม", (s) => s.move("k1", "c2", 0), FULL, ["POST /cards/k1/move"], 1, FULL.error.message_th],
  ["ย้ายหลายใบ", (s) => s.moveMany(["k1", "k2"], "c2"), FULL, ["POST /boards/b1/cards/bulk"], 1, `ยังไม่ได้ย้าย 2 งาน · ${FULL.error.message_th}`],
  ["ทำเสร็จหลายใบ", (s) => s.finishMany(["k1", "k2"]), OTHER, ["POST /boards/b1/cards/bulk"], 1, `ยังไม่ได้ทำเสร็จ 2 งาน · ${OTHER.error.message_th}`],
]) await test(`น4 production จอบอร์ด ${what}: ได้ 409 = คำของเซิร์ฟเวอร์ทันที การ์ดกลับที่เดิม · อ่านบอร์ดครั้งเดียว`, async () => {
  const data = await manyAble(); net.cut = data; const b = await boardSaid(); const got = await shoot(b, go, () => answer, data); eq([got.first.at(-1), got.said.length, got.said.at(-1)], [word, got.first.length, word], "ข้อความ"); if (got.first.length > before + 1) throw new Error(`ข้อความเกิน ${got.first}`); eq([got.sent, got.asks], [sent, [...sent, "GET /boards/b1"]], "คำขอ"); eq(b.r.value.data.columns.map((c) => c.cards.map((x) => x.id)), [["k1", "k2"], []], "ที่เดิม");
});
await test("น4 production เพิ่มการ์ดได้ 409: เหตุไปที่แผ่น ไม่มีแถบ · อ่านบอร์ดครั้งเดียว", async () => {
  const data = await manyAble(); net.cut = data; const b = await boardSaid(); let bad = null; const got = await shoot(b, (s) => void s.addCard("c1", "ใหม่", "a").catch((e) => (bad = e)), () => OTHER, data); eq([bad?.status, bad?.detail, got.said, got.asks], [409, OTHER.error.message_th, [], ["POST /boards/b1/cards", "GET /boards/b1"]], "ผล");
});
await test("น4 คอลัมน์เต็มครั้งก่อน อ่านแล้วบอร์ดยังใช้งานอยู่ · บอร์ดถูกเก็บทีหลังโดยคนอื่น = จออยู่ในคลัง ไม่ขึ้นว่ายังไม่ได้บันทึกลอย ๆ (จอบอร์ดและจอการ์ด)", async () => {
  const data = await manyAble(); net.cut = data; const b = await boardSaid(); await shoot(b, (s) => s.move("k1", "c2", 0), () => FULL, data); b.r.value.closeBar(); await settle(); b.said.length = 0; net.cut = data; await took(); eq([!!b.r.value.data.archived, b.said, b.r.value.bar], [true, [], null], "บอร์ด"); await b.r.unmount();
  await backAgain(); for (const srv of [prod, own2]) { net.cut = srv; const k = await cardSaid(); await shoot(k, (s) => s.move("c2"), () => FULL, srv); k.r.value.closeBar(); await settle(); k.said.length = 0; net.cut = srv; await took(); eq([!!k.r.value.data.shelved, k.said, k.r.value.bar], [true, [], null], "การ์ด"); await k.r.unmount(); await backAgain(); }
});
await test("น4 การ์ดถูกย้ายออกจากบอร์ดที่อยู่ในคลัง แล้วอ่านบอร์ดใหม่ล้ม: ไม่ล็อกตามบอร์ดเก่า", async () => {
  for (const srv of [prod, own2]) { net.cut = srv; const { r } = await cardSaid(); await took(); eq(!!r.value.data.shelved, true, "ในคลัง"); net.cut = (q) => (q.path === "/cards/k1/detail" ? { json: { data: { ...srv(q).json.data, board: { id: "b2", name: "งานขาย" }, column: { id: "c4" }, columns: [{ id: "c4", name: "ลูกค้าใหม่", isDoneColumn: false }] } } } : q.path === "/boards/b2" && !isWrite(q) ? "off" : srv(q)); await r.value.reload(); await settle(60); eq([r.value.data.card.boardId, r.value.data.shelved, r.value.data.can.edit], ["b2", undefined, true], "บอร์ดใหม่"); await r.unmount(); net.cut = null; await backAgain(); }
});

// ───────── R3: เซิร์ฟเวอร์ที่บอกรุ่นเนื้อหา — แถบไม่บอกว่าบันทึกแล้วทั้งที่ยังไม่ได้ · เหตุที่มาช้าไม่ทับแถบย้อน · ปลดล็อกเมื่ออ่านการ์ดได้ ─────────
const SAVED = "บันทึกรายละเอียดแล้ว", CONFLICT = "มีคนแก้การ์ดนี้ก่อนหน้านี้";
/** แก้ชื่อได้ 409 · คำสั่งอื่นสำเร็จ */
const onlyText = (q) => (q.path === "/cards/k1" && q.method === "PATCH" ? EDITED : { json: { data: { ok: true, ...(/board$/.test(q.path) ? { boardId: "b2", boardName: "งานขาย", columnId: "c4", undoToken: "TB" } : {}) } } });
await test("น1 บันทึกรายละเอียดได้ 409: แถบ “บันทึกแล้ว · ย้อนกลับ” หายทันทีที่รู้ ก่อนอ่านจบ ข้อความรออยู่ · อ่านแล้วบอกเหตุ · ย้อนรายละเอียดได้ 409 = “เอากลับมาแล้ว” หายด้วย · แถบของเรื่องอื่นไม่โดน", async () => {
  net.cut = (q) => (isWrite(q) ? EDITED : own2(q)); const { r, said } = await cardSaid(); let go = twoGates(); r.value.store.describe("ข้อความใหม่"); await settle(); eq([r.value.bar?.text, !!r.value.bar?.undo], [SAVED, true], "กำลังส่ง"); await go("write"); eq([said, r.value.bar, r.value.data.unsent.detail?.text], [[SAVED], null, "ข้อความใหม่"], "รออ่าน"); await go("read"); net.hold = null; has(r.value.bar?.text, CONFLICT, "เหตุ"); await r.unmount();
  net.cut = (q) => (isWrite(q) ? { json: { data: { contentVersion: "v1" } } } : own2(q)); const b = await cardSaid(); b.r.value.store.describe("ข้อความสอง"); await settle(60); eq([b.r.value.bar?.text, !!b.r.value.bar?.undo], [SAVED, true], "สำเร็จ = แถบอยู่"); net.cut = (q) => (isWrite(q) ? EDITED : own2(q)); go = twoGates(); b.r.value.undo(); await settle(); await go("write"); eq([b.said, b.r.value.bar], [[SAVED, "เอากลับมาแล้ว"], null], "ย้อนล้ม"); await go("read"); net.hold = null; await b.r.unmount();
  net.cut = (q) => (isWrite(q) ? (q.body?.title ? EDITED : { json: { data: { contentVersion: "v1" } } }) : own2(q)); const c = await cardSaid(); go = gate((q) => q.method === "GET"); c.r.value.store.describe("ข้อความสาม"); c.r.value.store.rename("ชื่อใหม่"); await settle(60); eq([c.r.value.bar?.text, !!c.r.value.bar?.undo], [SAVED, true], "ชื่อล้ม รายละเอียดบันทึกแล้วจริง"); await go(); await c.r.unmount();
  net.cut = (q) => (isWrite(q) ? (q.method === "PATCH" ? EDITED : { json: { data: { ok: true } } }) : own2(q)); const d = await cardSaid(); go = twoGates(); d.r.value.store.describe("ข้อความสี่"); d.r.value.store.toggleDone(); await settle(); const id = d.r.value.bar?.id; await go("write"); eq([d.r.value.bar?.id === id, !!d.r.value.bar?.undo, d.r.value.bar?.text === SAVED], [true, true, false], "แถบของสิ่งที่กดทีหลังอยู่"); await go("read"); net.hold = null;
});
/** แก้ชื่อ (409) แล้วกดอย่างอื่นก่อนอ่านจบ */
const lateReason = async (then = (s) => void s.toggleDone(), srv = own2) => { let writesTo = onlyText; net.cut = (q) => (isWrite(q) && q.path !== "/boards/b1" ? writesTo(q) : srv(q)); const x = await cardSaid(); for (const w of ["title", "detail"]) x.r.value.store.discard(w); /* ข้อความค้างของข้อก่อนหน้า (จำข้ามจอ) */ net.asked = []; const go = gate((q) => q.method === "GET" && net.asked.some(isWrite)); x.r.value.store.rename("ชื่อใหม่"); await settle(40); then(x.r.value.store); await settle(40); const id = x.r.value.bar?.id; await go(); await settle(100); return { ...x, id, answer: (f) => (writesTo = f) }; };
await test("น2 เหตุที่มาช้าไม่ทับแถบย้อนที่เพิ่งกด (แถบเดิม เวลาเดิม) · แถบหมดเวลาเอง = เหตุขึ้นต่อ", async () => {
  const { r, said, id } = await lateReason(); eq([r.value.bar?.id === id, !!r.value.bar?.undo, said.length, r.value.data.unsent.title.text], [true, true, 1, "ชื่อใหม่"], "แถบย้อน"); await settle(5000); has(r.value.bar?.text, CONFLICT, "หมดเวลา"); eq([said.length, r.value.bar.bad, !!r.value.bar.undo], [2, true, false], "เหตุ"); r.value.closeBar(); await settle(); eq(r.value.bar, null, "บอกครั้งเดียว");
});
await test("น2 กดปิดแถบ = เหตุขึ้นต่อ · กดย้อน = ย้อนได้ แล้วเหตุขึ้นหลังข้อความของการย้อน · แถบย้อนใหม่มาแทน = รอต่อ", async () => {
  const a = await lateReason(); a.r.value.closeBar(); await settle(); has(a.r.value.bar?.text, CONFLICT, "ปิด"); await a.r.unmount();
  const b = await lateReason(); net.asked = []; b.r.value.undo(); await settle(80); eq([writes().length, b.r.value.data.card.columnId, b.said.some((x) => x.includes(CONFLICT))], [1, "c1", false], "ย้อน"); b.r.value.closeBar(b.r.value.bar.id); await settle(); has(b.r.value.bar?.text, CONFLICT, "หลังย้อน"); await b.r.unmount();
  const c = await lateReason(); c.r.value.store.move("c2"); await settle(60); eq([!!c.r.value.bar.undo, c.said.length], [true, 2], "แถบใหม่"); c.r.value.closeBar(); await settle(); has(c.r.value.bar?.text, CONFLICT, "ครบ");
});
await test("น2 ย้อนการย้ายข้ามบอร์ด (ผลมาทีหลัง): เหตุไม่แทรกก่อนผล แล้วขึ้นหลังแถบของผล", async () => {
  const { r, said } = await lateReason((s) => void s.moveToBoard({ boardId: "b2", column: { id: "c4", name: "ลูกค้าใหม่", isDoneColumn: false } }, "kk").catch(() => {})); eq([said.length, !!r.value.bar?.undo], [1, true], "ย้ายแล้ว"); const go = twoGates(); r.value.undo(); await settle(); eq(r.value.bar, null, "รอผล"); await go("write"); await go("read"); net.hold = null; eq([said.length, said.at(-1).includes(CONFLICT)], [2, false], "ผล"); r.value.closeBar(); await settle(); has(r.value.bar?.text, CONFLICT, "เหตุ");
});
await test("น2 แถบลบขั้นตอน: เหตุที่มาช้าไม่ทำให้ลบจริงก่อนเวลา ย้อนได้ แล้วเหตุขึ้น", async () => {
  const { r } = await lateReason((s) => s.removeStep("s1")); eq([writes().filter((w) => w.startsWith("DELETE")), !!r.value.bar?.undo], [[], true], "ยังไม่ลบ"); r.value.undo(); await settle(60); eq([writes().filter((w) => w.startsWith("DELETE")), r.value.data.card.checklists[0].items.length], [[], 1], "ย้อน"); has(r.value.bar?.text, CONFLICT, "เหตุ");
});
await test("น2 เหตุ “อยู่ในคลัง” ที่มาช้า: รอแถบย้อนเหมือนกัน ไม่หาย · กู้บอร์ดก่อนได้บอก = ไม่บอกเรื่องที่ไม่จริงแล้ว", async () => {
  const closing = (s) => { void s.toggleDone(); Object.assign(db.T.kanbanBoard.find((b) => b.id === "b1"), { status: "ARCHIVED", archivedAt: new Date() }); };
  const a = await lateReason(closing); eq([!!a.r.value.data.shelved, a.said.includes(NOT_SAVED), !!a.r.value.bar?.undo], [true, false, true], "รอ"); a.r.value.closeBar(); await settle(); eq(a.r.value.bar?.text, NOT_SAVED, "ขึ้น"); await a.r.unmount(); await backAgain();
  const b = await lateReason(closing); await backAgain(); b.r.value.closeBar(); await settle(); eq([b.r.value.bar, b.said.includes(NOT_SAVED)], [null, false], "กู้แล้ว");
});
await test("น2 production: ลำดับแถบเดิมทุกจังหวะ — คำของเซิร์ฟเวอร์ทันที แล้วแถบของสิ่งที่กดทีหลัง · บอร์ดถูกเก็บระหว่างนั้น = เหตุขึ้นทันทีตามเดิม (ไม่ต่อคิว)", async () => {
  const a = await lateReason(undefined, prod); eq([a.said, !!a.r.value.bar?.undo], [[EDITED.error.message_th, a.r.value.bar?.text], true], "ปกติ"); a.r.value.closeBar(); await settle(); eq(a.r.value.bar, null, "ไม่มีอะไรตามมา"); await a.r.unmount();
  const b = await lateReason((s) => { void s.toggleDone(); Object.assign(db.T.kanbanBoard.find((x) => x.id === "b1"), { status: "ARCHIVED", archivedAt: new Date() }); }, prod); eq([b.said.length, b.said[0], b.said.at(-1), b.r.value.bar?.text], [3, EDITED.error.message_th, NOT_SAVED, NOT_SAVED], "ถูกเก็บ");
});
await test("น2 ปิดจอก่อนได้บอกเหตุ = จออื่นบอก · บันทึกข้อความใหม่สำเร็จหรือทิ้งไปแล้ว = ไม่บอกว่ายังไม่ได้บันทึก · ไม่มีแถบย้อน = บอกทันทีเหมือนเดิม", async () => {
  const a = await lateReason(); await a.r.unmount(); const heard = []; F.onLate("u:t", null, (l) => heard.push(...l.map((x) => x.title)))(); eq(heard, [K1.title], "จออื่น");
  const b = await lateReason(); b.r.value.store.discard("title"); await settle(); b.r.value.closeBar(); await settle(); eq(b.r.value.bar, null, "ทิ้งแล้ว"); await b.r.unmount();
  const c = await lateReason((s) => s.watch(true)); has(c.r.value.bar?.text, CONFLICT, "ทันที");
});
await test("น3 เซิร์ฟเวอร์ที่ไม่ให้อ่านการ์ดของบอร์ดในคลัง: อ่านการ์ดได้อีก = ปลดล็อกแม้อ่านบอร์ดล้ม · เซิร์ฟเวอร์ที่อ่านได้เสมอ (production) = ยังล็อก แม้มีรุ่นเนื้อหา", async () => {
  const boardDown = (srv) => (q) => (q.path === "/boards/b1" && !isWrite(q) ? "off" : srv(q)); const active = () => Object.assign(db.T.kanbanBoard.find((b) => b.id === "b1"), { status: "ACTIVE", archivedAt: null });
  net.cut = k3l; const a = await cardSaid(); await took(); eq([!!a.r.value.data.shelved, a.r.value.data.can.edit], [true, false], "ในคลัง"); net.cut = boardDown(k3l); await a.r.value.reload(); await settle(60); eq([!!a.r.value.data.shelved, a.r.value.data.can.edit], [true, false], "ยังอยู่ในคลัง อ่านอะไรไม่ได้"); active(); await a.r.value.reload(); await settle(60); eq([a.r.value.data.shelved, a.r.value.data.can.edit], [undefined, true], "กู้จากเครื่องอื่น"); await a.r.unmount();
  for (const srv of [prod, own2]) { net.cut = srv; const b = await cardSaid(); await took(); net.cut = boardDown(srv); for (let i = 0; i < 2; i++) { await b.r.value.reload(); await settle(60); eq([!!b.r.value.data.shelved, b.r.value.data.can.edit], [true, false], "ยังล็อก"); } await b.r.unmount(); active(); }
});

// ───────── R2: จำว่าอยู่ในคลัง · การฟัง ─────────
await test("ร2 รู้แล้วว่าอยู่ในคลัง แล้วอ่านบอร์ดล้มเพราะเน็ต/500: ยังแก้ไม่ได้ สิทธิ์กู้เท่าเดิม · อ่านได้ว่าใช้งานอยู่ = แก้ได้ · กู้จากในแอป (bus) แล้วเน็ตล้ม = แก้ได้ · ใบอื่นไม่ติดไปด้วย", async () => {
  net.cut = own2; const { r } = await cardSaid(); await took(); const want = { restore: NEXT ? true : null }; eq(r.value.data.shelved, want, "ในคลัง");
  for (const how of ["off", E500]) { net.cut = (q) => (q.path === "/boards/b1" && !isWrite(q) ? how : own2(q)); await r.value.reload(); await settle(60); eq([r.value.data.shelved, r.value.data.can.edit, r.value.data.can.move], [want, false, false], "อ่านล้ม"); }
  Object.assign(db.T.kanbanBoard.find((b) => b.id === "b1"), { status: "ACTIVE", archivedAt: null }); net.cut = own2; await r.value.reload(); await settle(60); eq([r.value.data.shelved, r.value.data.can.edit], [undefined, true], "ใช้งานอยู่"); net.cut = (q) => (q.path === "/boards/b1" && !isWrite(q) ? "off" : own2(q)); await r.value.reload(); await settle(60); eq([r.value.data.shelved, r.value.data.can.edit], [undefined, true], "ล้มทีหลังไม่จำผิด");
  net.cut = own2; await took(); eq(!!r.value.data.shelved, true, "เก็บอีกครั้ง"); net.cut = (q) => (q.path === "/boards/b1" && !isWrite(q) ? "off" : own2(q)); F.emitChanged("shelf", "b2"); await r.value.reload(); await settle(60); eq(!!r.value.data.shelved, true, "กู้บอร์ดอื่น"); F.emitChanged("shelf", "b1"); await settle(80); eq([r.value.data.shelved, r.value.data.can.edit], [undefined, true], "กู้จากในแอป");
});
await test("ภาพรวมและค้นหาฟังผ่านตัวเดียวกัน: การ์ดถูกแก้ · เก็บ/กู้บอร์ด = ถามใหม่เรื่องละครั้ง · ปิดจอแล้วไม่ถาม · ทั้งสองจอเรียกใช้จริง", async () => {
  let n = 0; const look = { again: async () => void n++ }; const r = await mount(() => F.useLookAgain(look), {}); eq(n, 0, "เปิด"); F.emitChanged("shelf", "b1"); eq(n, 1, "เก็บ/กู้"); F.emitChanged("card", "b2"); eq(n, 2, "การ์ด"); F.emitChanged("board", "b1"); eq(n, 2, "เรื่องอื่น"); await r.unmount(); F.emitChanged("shelf", "b1"); F.emitChanged("card", "b1"); eq(n, 2, "ปิดแล้ว");
  for (const f of ["overview", "search"]) { const x = readFileSync(join(HERE, `../app/(app)/kanban/${f}.tsx`), "utf8"); has(x, "\n  useLookAgain(look);\n", f); }
});
await test("หนึ่งข่าว = อ่านครั้งเดียว (การ์ด · บอร์ด · ปฏิทิน · ไทม์ไลน์ ไม่ฟังซ้ำสองชั้น) · ปิดจอแล้วไม่อ่านอีก · 409 ตอนอ่านการ์ด = ถามสถานะบอร์ดหนึ่งครั้ง", async () => {
  net.cut = own2; const P = { boardId: "b1", sys: "s1", tenantId: "t" };
  for (const [what, hook, args, path, ev] of [["การ์ด", F.useCard, { cardId: "k1", sys: "s1", tenantId: "t" }, "/cards/k1/detail", ["shelf", "board", "home"]], ["บอร์ด", useBoardAt, { id: "b1" }, "/boards/b1", ["shelf", "card", "board"]], ["ปฏิทิน", F.useBoardCal, P, "/boards/b1/calendar", ["shelf", "card", "board", "home"]], ["ไทม์ไลน์", F.useTimeline, P, "/boards/b1/timeline", ["shelf", "card", "board", "home"]], ["ปฏิทินรวม", F.useAllCal, { sys: "s1", tenantId: "t" }, "/calendar", ["shelf", "card", "board", "home"]]]) {
    const r = await mount(hook, args); if (what === "บอร์ด") { await r.value.load(); await settle(60); }
    for (const e of ev) { const n = gets(path); F.emitChanged(e, "b1"); await settle(60); eq(gets(path) - n, 1, `${what} ${e}`); }
    await r.unmount(); const n = net.asked.length; for (const e of ev) F.emitChanged(e, "b1"); await settle(60); eq(net.asked.length - n, 0, `${what} ปิดแล้ว`);
  }
  const k = await cardAt(); net.cut = (q) => (/^\/cards\//.test(q.path) ? K3L : own2(q)); const n = gets("/boards/b1"); await k.value.reload(); await settle(60); eq(gets("/boards/b1") - n, 1, "ถามสถานะ");
});

// ───────── คำขอของหน้าแรก · 404 ของคลัง · แท็บ · จอว่าง ─────────
const OLD = { status: 404, error: { code: "not_found", message_th: "ไม่พบบอร์ดนี้", message_en: "The requested resource was not found." } };
const sysAsks = () => globalThis.__apiAsked?.filter((p) => p === "/api/mobile/secretary/systems").length ?? 0;
for (const sys of ["s1", null]) await test(`รู้แล้วว่าไม่มีคำสั่ง (${sys ?? "ทุกระบบ"}): สร้างหน้าแรกใหม่กี่ครั้งก็ไม่มีคำขอเพิ่ม ทั้งรายการระบบและรายการคลัง`, async () => {
  net.cut = (q) => (q.path === "/boards/archived" ? OLD : null); globalThis.__apiAsked = []; const a = await shelf({ sys }); eq([sysAsks(), lists(), a.value.data.blocked], [1, 1, "missing"], "ครั้งแรก"); await a.unmount();
  for (let i = 0; i < 3; i++) { const h = await shelf({ sys }); eq([h.value.entry, h.value.known, h.value.data.blocked], [false, false, "missing"], "ปิด"); await H.focus(false); await H.focus(true); await h.value.refresh(); await h.unmount(); } eq([sysAsks(), lists()], [1, 1], "ไม่มีคำขอเพิ่ม");
});
await test("404 ของคลัง: เฉพาะคำตอบของรุ่นเก่า/ไม่มีเส้นทาง = ปิดทั้งรอบแอป · 404 ของตัวกลางหรือเรื่องอื่น = ลองใหม่ครั้งถัดไป แล้วเปิดได้", async () => {
  for (const [what, a, shut] of [["รุ่นเก่า", OLD, true], ["ไม่มีเส้นทาง", { status: 404, error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No operation matches this path." } }, true], ["ตัวกลาง", { status: 404 }, false], ["เรื่องอื่น", { status: 404, error: { code: "not_found", message_th: "ไม่พบระบบนี้", message_en: "Not found" } }, false]]) {
    F.resetGate(); net.cut = (q) => (q.path === "/boards/archived" ? a : null); const h = await shelf(); eq([F.shutWhy("u:t", "shelf:s1"), h.value.known, h.value.data.error !== null], [shut ? "missing" : null, false, !shut], what);
    net.cut = (q) => (q.path === "/boards/archived" ? { json: { data: [{ id: "b3", name: "ซ่อมบำรุงเรือ", archivedAt: null, archivedByName: null, cardCount: 1 }] } } : null); await H.focus(false); await H.focus(true); await settle(60); eq([h.value.known, h.value.entry], [!shut, !shut], `${what} ครั้งถัดไป`); await h.unmount();
  }
});
await test("ไปหน้ารวมบอร์ดลงแท็บบอร์ดเสมอ แม้หน้าแรกเคยเปิดด้วยแท็บนั้นแล้วผู้ใช้สลับเอง · ไม่มีการพามา = แท็บที่ผู้ใช้เลือกอยู่ต่อ", async () => {
  const useTab = ({ first, at }) => F.useHomeTab(first, at); const a = F.boardsTab("s1"), b = F.boardsTab(null); eq([a.params.sys, "sys" in b.params, a.params.at !== b.params.at], ["s1", false, true], "ปลายทาง");
  const h = await mount(useTab, { first: "boards", at: a.params.at }); h.value[1]("tasks"); await settle(); await h.set({ first: "boards", at: a.params.at }); eq(h.value[0], "tasks", "ผู้ใช้เลือก"); await h.set({ first: "boards", at: b.params.at }); eq(h.value[0], "boards", "ถูกพามาอีกครั้ง");
});
await test("ไม่เหลือบอร์ดแต่มีในคลัง = ไม่บอกให้สร้างบอร์ดแรก · ร้านใหม่ข้อความเดิม", () => { const W = (s, m) => { const x = F.noBoardsText(s, m); return [F.kbTranslate("th", x.title), F.kbTranslate("th", x.sub)].join(" "); }; for (const m of [true, false]) { if (/แรก|ยังไม่มี/.test(W(true, m))) throw new Error(W(true, m)); has(W(true, m), "คลัง", "คลัง"); has(W(false, m), "บอร์ดแรก", "ร้านใหม่"); } });

// ───────── แถบย้อนของคำสั่งเดิมหายเองตามเวลาเดิม ─────────
/** จับตัวนับเวลาของแถบ (≥ 4 วินาที) แทนการรอจริง */
const clocks = () => { const real = globalThis.setTimeout; const l = []; globalThis.setTimeout = (fn, ms, ...a) => (ms >= 4000 && ms !== 15_000 && ms !== 30_000 ? (l.push({ fn, ms }), real(() => {}, 0)) : real(fn, ms, ...a)); return { l, off: () => (globalThis.setTimeout = real) }; };
await test("แถบย้อนของการลาก (จอบอร์ด) · ทำเสร็จ (หน้าแรก) · ย้ายจากจอการ์ด หายเองที่ 5 วินาที · แถบเก็บบอร์ด 12 วินาที", async () => {
  const T = clocks(); try {
    const done = async (what, r, ms) => { eq([!!r.value.bar?.undo, T.l.map((x) => x.ms)], [true, [ms]], what); T.l.splice(0)[0].fn(); await settle(); eq(r.value.bar, null, `${what} หาย`); };
    const ans = (q) => (isWrite(q) ? { json: { data: { ok: true, columnId: "c2", completedAt: null } } } : q.path === "/my-tasks" ? { json: { data: { groups: { overdue: [], today: [], week: [], later: [], none: [{ id: "k1", title: K1.title, dueAt: null, completedAt: null, boardId: "b1", boardName: "งานร้าน ป่าตอง", columnId: "c1", columnName: "รอทำ", role: "ADMIN" }] } } } } : own(q)); net.cut = ans;
    const b = await mount(useBoardAt, { id: "b1" }); await b.value.load(); await settle(60); T.l.length = 0; b.value.move("k1", "c2", 0); await settle(80); await done("ลาก", b, 5000); await b.unmount();
    const h = await homeAt(); await h.value.load(); await settle(60); T.l.length = 0; h.value.store.toggle("k1"); await settle(80); await done("ทำเสร็จ", h, 5000); await h.unmount();
    const k = await cardAt(); T.l.length = 0; k.value.store.move("c2"); await settle(80); await done("จอการ์ด", k, 5000); await k.unmount();
    F.leaveNews("u:t", { board: { ...B1, at: null, by: null, cards: 2 }, mine: true }); const s = await shelf({ onNews() {} }); await done("เก็บบอร์ด", s, 12_000);
  } finally { T.off(); }
});

// ───────── ชิ้นจอจริง (component ตัวจริง hook ของ React เป็นตัวแทน) ─────────
const ui = await (async () => {
  const dir = mkdtempSync(join(tmpdir(), "k7e-ui-")); const real = /^\.\/(bar|shelfUi|Shelved|homeTab|sheets|boardSheets|frame|strings|ui|colors|settingsUi|CardBody|PlanBits|TopBar|cardStore|due|richtext|model|net)$/;
  globalThis.__log = [];
  // ชื่อที่ไฟล์จริงดึงจากโมดูลที่ไม่ได้ตรวจ = ตัวว่าง
  const code = readdirSync(SRC).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(join(SRC, f), "utf8")).join("\n");
  const names = (path) => [...new Set([...code.matchAll(/^import \{([^}]*)\} from "([^"]+)";/gm)].filter((m) => m[2] === path).flatMap((m) => m[1].split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type ")).map((x) => x.split(" as ")[0])))];
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any });
  globalThis.__uiAny = any;
  await build({
    stdin: { contents: 'export * from "./shelfUi.tsx"; export { UndoBar } from "./sheets.tsx"; export { Blocked } from "./frame.tsx"; export { CardBody } from "./CardBody.tsx"; export { PlanFrame } from "./PlanBits.tsx";', resolveDir: SRC, loader: "ts" }, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: join(dir, "u.cjs"), logLevel: "error",
    plugins: [{ name: "ui", setup(b) {
      b.onResolve({ filter: /./ }, (a) => (a.kind === "entry-point" || real.test(a.path) || /\.tsx$/.test(a.path) ? null : { path: a.path, namespace: "stub" }));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: { "react/jsx-runtime": "exports.Fragment='F'; exports.jsx=exports.jsxs=(type,props)=>({type,props});", react: "exports.useEffect=()=>{}; exports.useState=(x)=>[typeof x==='function'?x():x,()=>{}]; exports.useRef=(x)=>({current:x}); exports.useCallback=(f)=>f; exports.useMemo=(f)=>f();", "react-native": "const n=(k)=>k; module.exports=new Proxy({StyleSheet:{create:(x)=>x,absoluteFill:{}},Platform:{OS:'android'}},{get:(t,k)=>t[k]??n(k)});", "@/src/i18n": "exports.useLang=()=>'th';", "expo-router": "exports.useRouter=()=>({push:(x)=>__log.push(['push',x]),dismissTo:(x)=>__log.push(['dismissTo',x])}); exports.Stack={Screen:'StackScreen'}; exports.useFocusEffect=()=>{};", "@/src/components/ui/text": "exports.Text='Text'; exports.TextInput='TextInput';", "@/src/components/secretary/openSystem": "exports.useOpenAsWeb=(s)=>({label:'เปิดแบบเว็บ',testID:'w',open:()=>__log.push(['web',s])});", "./useShelf": "exports.useArchiveBoard=()=>globalThis.__arch; exports.useShelf=()=>({data:{busy:[]},bar:null,fail:null,restore(){}});", "react-native-reanimated": "exports.__esModule=true; exports.default={View:'AnimatedView'};", "./HomeBody": "exports.Empty='Empty';", "./Empty": "exports.Empty='Empty';", "@/src/components/ui/page": "exports.useWideScreen=()=>false;", "react-native-safe-area-context": "exports.useSafeAreaInsets=()=>({bottom:0,top:0});" }[a.path] ?? names(a.path).map((n) => `exports.${n}=globalThis.__uiAny;`).join("") }));
    } }],
  });
  const M = createRequire(join(dir, "x.js"))(join(dir, "u.cjs")); rmSync(dir, { recursive: true, force: true });
  const flat = (e) => (e == null || typeof e === "boolean" ? [] : Array.isArray(e) ? e.flatMap(flat) : typeof e !== "object" ? [{ text: String(e) }] : typeof e.type === "function" && e.type !== any ? flat(e.type(e.props)) : [{ type: e.type, ...e.props, style: Object.assign({}, ...[e.props.style].flat(9).filter((x) => x && typeof x === "object")) }, ...flat(e.props.children)]);
  return { M, flat: (c, p) => flat({ type: M[c], props: p }) };
})();
const btn = (l, id) => l.find((x) => x.testID === id);
const press = (l, id) => { const b = btn(l, id); if (!b) throw new Error(`ไม่มีปุ่ม ${id}`); if (b.disabled) throw new Error(`ปุ่ม ${id} ปิดอยู่`); b.onPress(); };
const words = (l) => l.filter((x) => "text" in x && !x.testID).map((x) => x.text).join("|");
await test("น1 แถบจริง: ลองอีกครั้ง = มีกากบาทด้วยและทั้งสองปุ่มทำงาน · ย้อนกลับธรรมดาไม่มีกากบาท · กำลังส่ง = ไม่มีปุ่มเลย · เป้าแตะ ≥ 44", () => {
  const log = []; const bar = (b, canUndo = true) => ui.flat("UndoBar", { screen: "calendar", stacked: true, bar: { id: 1, text: "ข้อความ", ...b }, canUndo, onUndo: () => log.push("undo"), onClose: () => log.push("close"), wide: false, bottom: 0 });
  const again = bar({ bad: true, undo: {}, again: true }); press(again, "kanban.calendar.undo"); press(again, "kanban.calendar.toast-close"); eq(log, ["undo", "close"], "ลองอีกครั้ง"); has(words(again), "ลองอีกครั้ง", "คำ"); for (const id of ["undo", "toast-close"]) { const s = btn(again, `kanban.calendar.${id}`).style; if (s.height < 44 || s.minWidth < 44) throw new Error("เล็กกว่า 44"); }
  const plain = bar({ undo: {} }); eq([!!btn(plain, "kanban.calendar.undo"), !!btn(plain, "kanban.calendar.toast-close")], [true, false], "ย้อนกลับ"); const busy = bar({ busy: true, undo: {} }); eq(busy.filter((x) => x.onPress).length, 0, "กำลังส่ง"); eq(!!btn(bar({ undo: {} }, false), "kanban.calendar.toast-close"), true, "ย้อนไม่ได้ = ปิดได้");
});
await test("แผ่นถามก่อนเก็บจริง: บอกชื่อ จำนวน ผล และใครกู้ได้ · ปุ่มเด่น = ยังไม่เก็บ · กำลังเก็บ = ทั้งสองปุ่ม/ม่าน/ปัดกลับใช้ไม่ได้ · ล้ม = ข้อความในแผ่น", () => {
  const log = []; const show = (a) => { globalThis.__arch = { visible: true, busy: false, error: null, close: () => (a.busy ? undefined : log.push("close")), go: () => log.push("go"), ...a }; return ui.flat("ArchiveBoardSheet", { ctl: { store: {}, tenantId: "t" }, d: { name: "งานขาย", cards: 14, can: { archive: true } }, sys: "s1", boardId: "b1", asking: true, onClose() {} }); };
  const l = show({}); for (const x of ["เก็บ “งานขาย” เข้าคลังใช่ไหม", "14 ใบ", "จะหายจากรายการบอร์ดของทุกคน", "กฎและใบเตือนของบอร์ดหยุด", "เจ้าของร้าน"]) has(words(l), x, "ข้อความ"); const order = l.filter((x) => /confirm|cancel/.test(x.testID ?? "")).map((x) => x.testID); eq(order, ["kanban.board-menu.confirm", "kanban.board-menu.cancel"], "ซ้ายทำ ขวาไม่ทำ (เด่น)"); press(l, "kanban.board-menu.confirm"); press(l, "kanban.board-menu.cancel"); eq(log, ["go", "close"], "ปุ่ม"); eq(l.find((x) => x.type === "StackScreen").options.gestureEnabled, true, "ปัดได้");
  const w = show({ busy: true }); eq([btn(w, "kanban.board-menu.confirm").disabled, btn(w, "kanban.board-menu.cancel").disabled, w.find((x) => x.type === "StackScreen").options.gestureEnabled], [true, true, false], "ล็อก"); log.length = 0; press(w, "kanban.settings.archive-sheet-dim"); eq(log, [], "ม่าน"); has(words(show({ error: "ระบบขัดข้อง" })), "ระบบขัดข้อง", "ล้ม");
});
await test("จอของบอร์ดในคลังจริง: กู้ได้ = ปุ่มกู้เป็นปุ่มหลัก · กู้ไม่ได้/รุ่นก่อนไม่บอก = มีแต่ทางกลับ · ไม่มีปุ่มเปิดแบบเว็บทุกรุ่น (หน้าเว็บกู้ไม่ได้) · กำลังกู้กดซ้ำไม่ได้ · ดึงลงโหลดใหม่ได้ · เปิดแบบเว็บขึ้นเฉพาะเมื่อไม่มีคำสั่ง (ไม่ใช่ไม่มีสิทธิ์)", () => {
  const did = []; const note = (restore, busy = []) => ui.flat("ShelvedNote", { board: B1, restore, onRefresh: async () => void did.push("ดึงลง"), ctl: { data: { busy }, restore: (b) => did.push(b.id) } }); press(note(true), "kanban.shelved.restore"); eq(did, ["b1"], "กู้"); eq([!!btn(note(false), "kanban.shelved.restore"), !!btn(note(null), "kanban.shelved.restore"), btn(note(true, ["b1"]), "kanban.shelved.restore").disabled], [false, false, true], "ปุ่ม"); globalThis.__log.length = 0; press(note(false), "kanban.shelved.boards"); const [how, to] = globalThis.__log[0]; eq([how, to.pathname, to.params.tab, to.params.sys], ["dismissTo", "/kanban", "boards", "s1"], "ทางกลับ"); globalThis.__log.length = 0; press(note(false), "kanban.shelved.boards"); if (globalThis.__log[0][1].params.at === to.params.at) throw new Error("ไปหน้ารวมครั้งที่สองต้องต่างจากครั้งแรก");
  for (const r of [true, false, null]) { const l = note(r); eq([!!btn(l, "kanban.shelved.open-web"), /เว็บ/.test(words(l)), !!btn(l, "kanban.shelved.boards")], [false, false, true], `ไม่มีปุ่มเปิดแบบเว็บ (ทางตัน) ${r}`); } const old = btn(note(null), "kanban.shelved.text").sub; has(old, "ยังกู้จากแอปไม่ได้", "รุ่นก่อน"); if (/เว็บ|ทีมไม่เห็น/.test(old)) throw new Error("เว็บยังไม่มีปุ่มกู้บอร์ด ห้ามบอกว่ากู้ที่เว็บได้");
  for (const r of [true, false, null]) { did.length = 0; btn(note(r), "kanban.shelved.scroll").refreshControl.props.onRefresh(); eq(did, ["ดึงลง"], "ดึงลง"); }
  for (const [screen, missing] of [["rules", "rulesMissing"], ["reports", "repMissing"], ["archived-boards", "shelfMissing"]]) { const v = (why) => ui.flat("Blocked", { screen, sys: "s1", why, no: "repDenied", missing }); globalThis.__log.length = 0; press(v("missing"), `kanban.${screen}.open-web`); eq(globalThis.__log, [["web", "s1"]], screen); eq(!!btn(v("denied"), `kanban.${screen}.open-web`), false, "ไม่มีสิทธิ์"); }
});
await test("แถบของการกู้จริง: ปุ่มเปิดบอร์ดพาไปบอร์ด · ย้อนกลับไม่พาไปไหน · แถบล้มเรียกลองใหม่/ปิดของตัวเอง", () => {
  const log = []; const ctl = (o) => ({ fail: null, bar: null, act: () => null, retryFail: () => log.push("retry"), closeFail: () => log.push("closeFail"), closeBar: () => log.push("closeBar"), ...o }); const bars = (o) => ui.flat("ShelfBars", { ctl: ctl(o), bottom: 0, onOpen: (b) => log.push(`open ${b.id}`) });
  press(bars({ bar: { id: 1, text: "x", undo: B1, word: "shelfOpen" }, act: () => B1 }), "kanban.shelf.undo"); press(bars({ bar: { id: 1, text: "x", undo: B1 } }), "kanban.shelf.undo"); const f = bars({ fail: { id: 0, text: "x", bad: true, undo: B1, again: true } }); press(f, "kanban.shelf.undo"); press(f, "kanban.shelf.toast-close"); eq(log, ["open b1", "retry", "closeFail"], "ปุ่ม");
});

// ───────── R2: เนื้อจอจริงตัดสินจาก shelved ─────────
/** ข้อมูลการ์ดพอให้เนื้อจอจริงวาดได้ */
const NOCAN = Object.fromEntries(["move", "edit", "label", "comment", "archive", "copy", "watch", "toBoard", "complete", "people", "restore", "steps", "menu"].map((k) => [k, false]));
const CARD = { id: "k1", title: "เติมถังอากาศ", boardId: "b1", boardName: "งานร้าน ป่าตอง", columnId: "c1", completedAt: null, dueAt: null, archived: false, mirror: false, people: [], labels: [], text: "", lossy: false, checklists: [], comments: [], files: [] };
const ctlOf = (shelved, o = {}) => ({ pane: "card", data: { card: CARD, columns: [{ id: "c1", name: "รอทำ", isDoneColumn: false, cards: [] }], can: { ...NOCAN, edit: true, comment: true }, unsent: { title: null, detail: null, steps: [] }, uploads: [], now: 0, ...(shelved ? { shelved } : {}) }, labels: [], bar: null, error: null, tenantId: "t", systemId: "s1", rev: 0, stepAsk: 0, store: {}, comment: () => "", setPane() {}, openSheet() {}, reload: async () => {}, closeBar() {}, ...o });
const idsOf = (l) => new Set(l.map((x) => x.testID).filter(Boolean));
await test("ร4 จอการ์ดจริง: อยู่ในคลัง = ข้อความแทนเนื้อทั้งหมด ไม่มีชื่อ/ช่องความเห็นให้แก้ ทุกหน้าย่อย · ใช้งานอยู่ = เนื้อการ์ด · แถบของการ์ดไม่มีปุ่มย้อน", () => {
  for (const pane of ["card", "comments", "files"]) { const on = idsOf(ui.flat("CardBody", { ctl: ctlOf({ restore: true }, { pane, bar: { id: 1, text: "x", undo: {} } }), wide: false, onClose() {} })); eq([on.has("kanban.shelved"), on.has("kanban.shelved.restore"), [...on].filter((x) => /^kanban\.card\.(?!back|toast)/.test(x)), on.has("kanban.card.toast"), on.has("kanban.card.undo")], [true, true, [], true, false], `ในคลัง ${pane}`); }
  const live = idsOf(ui.flat("CardBody", { ctl: ctlOf(null), wide: false, onClose() {} })); eq([live.has("kanban.shelved"), live.has("kanban.card.due"), live.has("kanban.card.detail"), live.has("kanban.card.comment")], [false, true, true, true], "ใช้งานอยู่");
});
await test("ร4 ปฏิทิน/ไทม์ไลน์จริง: อยู่ในคลัง = ข้อความแทนตาราง ไม่มีปุ่ม ⋯ ไม่มีแผ่นตั้งวัน ไม่มีปุ่มย้อน · ใช้งานอยู่ = ครบ · ถูกปิดทางเข้า = ข้อความนั้นก่อน", () => {
  for (const screen of ["calendar", "timeline"]) {
    const show = (o) => idsOf(ui.flat("PlanFrame", { screen, title: "x", sys: "s1", onBack() {}, onMenu() {}, blocked: null, tenantId: "t", plan: { bar: { id: 1, text: "ตั้งแล้ว", undo: {} }, fail: null }, panel: { item: null, open: false }, card: {}, col: null, sheets: { type: "View", props: { testID: "แผ่น" } }, children: { type: "View", props: { testID: "ตาราง" } }, ...o })); const see = (s) => [s.has("kanban.shelved"), s.has("ตาราง"), s.has("แผ่น"), s.has(`kanban.${screen}.menu`), s.has(`kanban.${screen}.undo`)];
    eq(see(show({})), [false, true, true, true, true], `${screen} ใช้งานอยู่`); eq(see(show({ shelved: { board: B1, restore: null, onRefresh: async () => {} } })), [true, false, false, false, false], `${screen} ในคลัง`); const b = show({ blocked: "missing", shelved: { board: B1, restore: null, onRefresh: async () => {} } }); eq([b.has("kanban.shelved"), b.has("ตาราง"), b.has(`kanban.${screen}.open-web`)], [false, false, true], `${screen} ถูกปิด`);
  }
});
await test("ร3 แผงการ์ดของแท็บเล็ต: ไปหน้ารวมบอร์ด = ปิดแผงก่อนแล้วไป · จอการ์ดเต็มจอ = ไปอย่างเดียว ไม่ย้อนซ้อน · จอเต็มส่ง full จริง", () => {
  const go = (full) => { globalThis.__log.length = 0; press(ui.flat("CardBody", { ctl: ctlOf({ restore: null }), wide: true, ...(full ? { full } : {}), onClose: () => globalThis.__log.push(["ปิด"]) }), "kanban.shelved.boards"); return globalThis.__log.map((x) => x[0]); }; eq([go(false), go(true)], [["ปิด", "dismissTo"], ["dismissTo"]], "ลำดับ");
  const app = join(HERE, "../app/(app)/kanban"); for (const f of readdirSync(app, { recursive: true }).filter((x) => x.endsWith(".tsx"))) { const uses = [...readFileSync(join(app, f), "utf8").matchAll(/<CardBody ([^>]*)/g)].map((m) => /\bfull\b/.test(m[1])); if (uses.length) eq(uses, [f === "c/[cardId].tsx"], f); }
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k7e-logic", server: SERVER.split("/").at(-1), next: NEXT, total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
