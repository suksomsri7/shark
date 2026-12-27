// ข้อสอบตรรกะของใบ K7h: แม่แบบการ์ด · มุมมองที่บันทึกไว้ · แถบข้อความไม่ทับเนื้อหา
//   จอจริงทั้งจอ (บอร์ด รายการ การ์ด ตั้งค่า แม่แบบ มุมมอง ภาพรวม) ด้วย React จริง แตะปุ่มจริง → ประตูแอป/คำสั่ง/บริการตัวจริงบนฐานในหน่วยความจำ (kanban-shelf-server.mjs)
//   ของแทนบนจอ: ชิ้นของ React Native · ของกลาง · กระดานลาก (BoardCanvas ⇒ รายการปุ่มธรรมดา ป้อน props ชุดเดียวกัน)
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7h-logic.mjs · K5_SRC=<สำเนาที่ใส่บั๊กจงใจ> (ต้องแดง) · ONLY=<คำในชื่อ>
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memoryDb, shelfSeed, shelfServer, useDb } from "./kanban-shelf-server.mjs";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const APP = resolve(process.env.K5_APP ?? join(HERE, "../app/(app)/kanban"));
const MOBILE = join(HERE, "..");
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const S = await shelfServer(ROOT);
const server = (f) => import(pathToFileURL(join(ROOT, "src/lib/modules/kanban", f)).href);
const { KANBAN_LIMITS } = await server("limits.ts");
const { filterBoardCards, describeSavedViewConfig } = await server("filters.ts");
globalThis.__DEV__ = false;
globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "บอร์ดงาน" }] };
const CANVAS = 'export const BoardCanvas = (p) => { globalThis.__canvas = p; return p.data.columns.map((c) => createElement(View, { key: c.id, testID: `col.${c.id}` }, c.cards.map((k) => createElement(Pressable, { key: k.id, testID: `card.${k.id}`, onPress: () => p.onOpen(k.id) }, createElement(Text, null, k.title))))); }; const View = make("View"), Pressable = make("Pressable"), Text = make("Text");';
const SCREENS = { board: "b/[boardId].tsx", list: "list/[boardId].tsx", settings: "settings/[boardId].tsx", templates: "templates/[boardId].tsx", views: "views/[boardId].tsx", overview: "overview.tsx" };
const have = Object.entries(SCREENS).filter(([, f]) => existsSync(join(APP, f)));
const H = await reactHost({
  build, src: SRC, mobile: MOBILE, app: APP, swap: { BoardCanvas: CANVAS },
  files: ["useCard", "useBoard", "boardStore", "cardStore", "settingsStore", "listView", "boardViews", "cardTemplates", "overview", "gate", "bus", "strings", "richtext"].filter((f) => existsSync(join(SRC, `${f}.ts`))),
  auth: "export const useAuth = () => globalThis.__me;",
  screens: ["cardSheets.tsx", "CardBody.tsx", ...have.map(([, f]) => `app:${f}`)],
});
const F = H.M, V = H.screen;
const screenOf = (name) => { const i = have.findIndex(([k]) => k === name); if (i < 0) throw new Error(`ยังไม่มีจอ ${name}`); return F[`Screen${i + 2}`]; };

// ───────── ประตู ─────────
const net = { asked: [], cut: null, hold: null, mend: null };
let db;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.host !== "x") throw new Error(`ออกเน็ต: ${url}`);
  const q = { method: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] };
  net.asked.push(q);
  const how = net.cut?.(q);
  if (how === "off") throw new TypeError("fetch failed");
  const a = how && how !== "lost" ? { status: how.status, json: { error: how.error } } : await S.call(q);
  if (net.hold) await net.hold(q);
  if (how === "lost") throw new TypeError("fetch failed");
  const json = net.mend?.(q, a.json) ?? a.json;
  return { ok: a.status < 400, status: a.status, headers: new Headers(), json: async () => json };
};
const E500 = { status: 500, error: { code: "internal", message_th: "ระบบขัดข้อง ลองใหม่", message_en: "Something went wrong" } };
const E403 = (code = "scope_missing") => ({ status: 403, error: { code, message_th: "ยังไม่มีสิทธิ์", message_en: "No permission" } });
const NOOP = { status: 404, error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No API operation matches this path." } };
const gate = (match) => { let go; const p = new Promise((ok) => (go = ok)); net.hold = async (q) => { if (match(q)) await p; }; return async () => { net.hold = null; go(); await settle(100); }; };
const isWrite = (q) => q.method !== "GET";
const sent = () => net.asked.filter(isWrite);
const writes = () => sent().map((q) => `${q.method} ${q.path}`);
let n = 0;
/** คนอื่นทำผ่านเซิร์ฟเวอร์จริง */
const other = async (who, method, path, body) => { const was = globalThis.__who; globalThis.__who = who; const a = await S.call({ method, path, body, key: `o${++n}` }); globalThis.__who = was; if (a.status >= 400) throw new Error(`${method} ${path} ${a.status} ${JSON.stringify(a.json)}`); return a.json.data; };

// ───────── ข้อมูล ─────────
const at = (s) => new Date(`${s.length > 10 ? s : `${s}T12:00:00`}+07:00`);
const DAY = 86_400_000;
/** u1 เจ้าของร้าน · u2 ผู้ดูแล b1 · u3 ผู้แก้ไข · u6 ผู้ดู · u7 ผู้แก้ไขที่ไม่มีสิทธิ์สร้างการ์ด · m1 = ใบสะท้อนของ k1 บน b1 (ต้นฉบับอยู่ b2) */
function seed() {
  const s = shelfSeed(); const staff = s.membership.find((m) => m.userId === "u3").permissions;
  for (const [id, perms, role] of [["u6", staff, "VIEWER"], ["u7", { "kanban.board.read": true }, "EDITOR"]]) {
    s.user.push({ id, name: id, email: `${id}@example.com` });
    s.membership.push({ id: `m-${id}`, tenantId: "t", userId: id, role: "STAFF", unitAccess: ["*"], permissions: perms, user: { id } });
    s.kanbanBoardMember.push({ id: `b1${id}`, boardId: "b1", userId: id, role, tenantId: "t", createdAt: at("2026-01-01") });
  }
  s.membership.forEach((m) => (m.acceptedAt = at("2026-01-01")));
  s.kanbanColumn.splice(1, 0, { ...s.kanbanColumn[0], id: "c1b", name: "กำลังทำ", position: "a0V", sortOrder: 1 });
  s.kanbanCard.forEach((c) => Object.assign(c, { reminderMinutesBefore: null, reminderSentAt: null, recurrenceRule: null, recurrenceParentId: null, createdById: "u1" }));
  const [k1, k2, k3] = s.kanbanCard; const soon = (d) => new Date(Date.now() + d * DAY);
  Object.assign(k1, { description: "<p>ใช้ถัง 12 ลิตร <strong>เช็กวาล์ว</strong></p>", dueAt: soon(-2), reminderMinutesBefore: 60, assigneeUserId: "u2" }); Object.assign(k2, { dueAt: soon(20) });
  s.kanbanCard = [k1, k2, k3, { ...k2, id: "k4", cardNo: 4, title: "ล้างแท็งก์", columnId: "c1b", dueAt: null, position: "a1" }, { ...k2, id: "k5", cardNo: 5, title: "งานเสร็จแล้วใบหนึ่ง", columnId: "c2", completedAt: soon(-1), dueAt: null, position: "a1" }, { ...k2, id: "s9", cardNo: 9, title: "ต้นฉบับ", boardId: "b2", columnId: "c4", position: "a1" }, { ...k2, id: "m1", cardNo: 6, title: "ต้นฉบับ", mirrorOfId: "s9", columnId: "c1b", dueAt: null, position: "a2" }];
  s.kanbanCardAssignee = [["k1", "u2"], ["k1", "u3"], ["k2", "u3"]].map(([cardId, userId], i) => ({ id: `as${i}`, cardId, userId, tenantId: "t", assignedAt: at(`2026-12-0${i + 1}`) })); k2.assigneeUserId = "u3";
  s.kanbanLabel = [["l0", "ด่วน", "AMBER"], ["l1", "เอกสาร", "BLUE"]].map(([id, name, color], i) => ({ id, name, color, sortOrder: i, boardId: "b1", tenantId: "t", systemId: "s1" }));
  s.kanbanCardLabel = [["k1", "l0"], ["k1", "l1"], ["k4", "l0"]].map(([cardId, labelId], i) => ({ id: `cl${i}`, cardId, labelId, tenantId: "t" })); k1.labels = ["ด่วน", "เอกสาร"]; s.kanbanCard.find((c) => c.id === "k4").labels = ["ด่วน"];
  s.kanbanChecklist = [{ id: "ch", cardId: "k1", tenantId: "t", title: "ก่อนออกเรือ", position: "a0" }];
  s.kanbanChecklistItem = [["i1", "นับถัง", true], ["i2", "วัดแรงดัน", false], ["i3", "ขนขึ้นรถ", false]].map(([id, text, done], i) => ({ id, checklistId: "ch", tenantId: "t", text, done, position: `a${i}`, assigneeUserId: null, dueAt: null }));
  s.kanbanCustomField = [["fa", "เบอร์ลูกค้า", "TEXT", {}], ["fb", "ยอดเงิน", "NUMBER", {}]].map(([id, name, type, options], i) => ({ id, tenantId: "t", boardId: "b1", name, type, options, showOnCard: false, sortOrder: i, createdAt: at("2026-01-01") }));
  s.kanbanCustomFieldValue = [{ id: "v1", tenantId: "t", cardId: "k1", fieldId: "fa", valueText: "081-234", valueNumber: null, valueDate: null, valueBool: null, valueOption: null }];
  s.kanbanCardTemplate = []; s.kanbanBoardView = [];
  return s;
}
const tpl = (id, name, title, o = {}) => ({ id, tenantId: "t", systemId: "s1", boardId: "b1", name, title, description: null, labelIds: [], checklists: [], fieldValues: {}, reminderMinutesBefore: null, sortOrder: db.T.kanbanCardTemplate.length, createdById: "u2", createdAt: at("2026-01-01"), updatedAt: at("2026-01-01"), ...o });
const putTpl = (...a) => { const t = tpl(...a); db.T.kanbanCardTemplate.push(t); return t; };
const TPLS = () => { putTpl("t1", "เตรียมทริป", "เติมถัง", { description: "<p>ใช้ถัง 12 ลิตร</p>", labelIds: ["l0", "หายไปแล้ว"], checklists: [{ title: "ก่อนออกเรือ", items: ["นับถัง", "วัดแรงดัน"] }], fieldValues: { fa: "โทรก่อน" }, reminderMinutesBefore: 60 }); putTpl("t2", "ใบเสนอราคา", "ทำใบเสนอราคา"); putTpl("t3", "ซ่อม", "ส่งซ่อม"); };
const view = (id, name, config, o = {}) => { const v = { id, tenantId: "t", systemId: "s1", boardId: "b1", ownerUserId: null, name, scope: "BOARD", config, sortOrder: db.T.kanbanBoardView.length, createdAt: at("2026-01-01"), updatedAt: at("2026-01-01"), ...o }; db.T.kanbanBoardView.push(v); return v; };
const mine = (who) => ({ scope: "PRIVATE", ownerUserId: who });
const row = (id) => db.T.kanbanCard.find((x) => x.id === id);
const vrow = (id) => db.T.kanbanBoardView.find((x) => x.id === id) ?? null;
const trow = (id) => db.T.kanbanCardTemplate.find((x) => x.id === id) ?? null;

// ───────── ตัวช่วย ─────────
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
const has = (s, part, what) => { if (!String(s ?? "").includes(part)) throw new Error(`${what}: "${String(s).slice(0, 400)}" ไม่มี "${part}"`); };
const hasnt = (s, part, what) => { if (String(s ?? "").includes(part)) throw new Error(`${what}: มี "${part}"`); };
const results = [], open = [];
let turn = 0, shop = "t0";
const as = (who, lang = "th") => { globalThis.__who = who; globalThis.__lang = lang; globalThis.__me = { user: { id: who, name: who }, tenants: [], activeTenantId: shop }; };
async function test(name, fn, ms = 40_000) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  let t; shop = `t${++turn}`; db = memoryDb(seed()); useDb(db); as("u2"); globalThis.__wide = false; Object.assign(net, { asked: [], cut: null, hold: null, mend: null }); F.resetGate(); globalThis.__nav = [];
  Object.assign((globalThis.__router ??= {}), { push: (x) => globalThis.__nav.push(x), replace: (x) => globalThis.__nav.push(x), back: () => globalThis.__nav.push("back"), dismissTo: (x) => globalThis.__nav.push(x), canGoBack: () => true });
  try { await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), ms); })]); results.push({ name, ok: true }); console.log(`ok    ${name}`); }
  catch (e) { results.push({ name, ok: false }); console.log(`FAIL  ${name} — ${e.message}`); if (process.env.DEBUG7) console.log(e.stack); }
  finally { clearTimeout(t); net.hold = null; for (const s of open.splice(0)) await s.unmount(); }
}
async function show(name, params = {}) { globalThis.__params = { boardId: "b1", sys: "s1", ...params }; const r = await H.show(screenOf(name)); open.push(r); await settle(100); return { r, close: async () => { open.splice(open.indexOf(r), 1); await r.unmount(); } }; }
/** จอการ์ด + แผ่นทุกแผ่น */
async function card(cardId = "k1", wide = false) { const o = { v: null }; const Card = () => { o.v = F.useCard({ cardId, sys: "s1", tenantId: shop }); return [F.createElement(F.CardBody, { key: 1, ctl: o.v, wide, onClose() {} }), F.createElement(F.CardSheets, { key: 2, ctl: o.v })]; }; const r = await H.show(Card); open.push(r); await settle(80); return { get v() { return o.v; }, close: async () => { open.splice(open.indexOf(r), 1); await r.unmount(); } }; }
const cardsIn = (col) => { const out = []; const walk = (c) => c.props.children; void walk; for (const c of globalThis.__canvas.data.columns) if (c.id === col) out.push(...c.cards); return out; };
const listed = () => V.ids(/^kanban\.list\.row\./).map((x) => x.slice(16));
const label = (id) => V.get(id)?.props.accessibilityLabel ?? "";
const disabled = (id) => !!V.get(id)?.props.disabled;

// ═════════ สัญญา ═════════
await test("สัญญา: ทุกคำสั่งเปิดในประตูแอป · เพดานชื่อเท่าเซิร์ฟเวอร์ · ไม่มีคำสั่งกู้แม่แบบ/มุมมอง (⇒ ลบต้องถาม) · คำตอบแม่แบบไม่มีรายละเอียด · จำนวนป้ายนับป้ายที่ถูกลบแล้วด้วย (⇒ แอปไม่แสดง)", async () => {
  for (const id of ["templates.cards.list", "templates.cards.create", "templates.cards.update", "templates.cards.delete", "templates.cards.reorder", "cards.createFromTemplate", "views.list", "views.create", "views.update", "views.delete", "views.reorder", "views.system.list", "boards.table"]) if (!S.access.open[id]) throw new Error(`${id} ปิด`);
  eq(S.ops.filter((o) => /^(templates\.cards|views)\.(restore|undo)/.test(o.id)), [], "กู้"); const ok = (id, x) => S.ops.find((o) => o.id === id).input.safeParse(x).success, k = (x) => "ก".repeat(x);
  eq([F.TPL_NAME_MAX, F.VIEW_NAME_MAX].map((m, i) => [ok(["templates.cards.create", "views.create"][i], { name: k(m), ...(i ? { config: {} } : {}) }), ok(["templates.cards.create", "views.create"][i], { name: k(m + 1), ...(i ? { config: {} } : {}) })]), [[true, false], [true, false]], "ชื่อ");
  TPLS(); const l = await other("u2", "GET", "/boards/b1/card-templates"); eq([Object.keys(l[0]).sort(), l[0].labelCount], [["checklistItemCount", "id", "labelCount", "name", "sortOrder", "title"], 2], "รูป");
});

// ═════════ ก. ใช้แม่แบบ ═════════
const addSheet = async () => { await show("board"); await V.tap("kanban.board.add"); };
await test("แผ่นเพิ่มการ์ด: มีแถวแม่แบบเฉพาะบอร์ดที่มีแม่แบบ · อ่านไม่ได้/ไม่มีคำสั่ง/403 = ไม่มีแถว และเพิ่มการ์ดธรรมดายังได้", async () => {
  await addSheet(); eq(V.has("kanban.add.template"), false, "ไม่มีแม่แบบ"); await V.type("kanban.add.title", "งานใหม่"); await V.tap("kanban.add.submit"); await settle(80); eq(cardsIn("c1").at(-1).title, "งานใหม่", "ธรรมดา");
  await open.splice(0)[0].unmount(); TPLS(); await addSheet(); eq(V.has("kanban.add.template"), true, "มี"); await open.splice(0)[0].unmount();
  for (const how of [E500, E403(), NOOP]) { net.cut = (q) => (/card-templates$/.test(q.path) ? how : null); await addSheet(); eq([V.has("kanban.add.template"), V.has("kanban.add.title")], [false, true], how.error.code); await open.splice(0)[0].unmount(); }
});
await test("สร้างจากแม่แบบ = สามแตะจากจอบอร์ด · การ์ดขึ้นท้ายคอลัมน์ทันที แผ่นปิด · ฐานได้ครบตามที่แผ่นบอก: ชื่อ รายละเอียด ป้ายที่ยังมี ขั้นตอนยังไม่ติ๊ก ช่องข้อมูล การเตือน · ไม่มีกำหนดส่ง คน", async () => {
  TPLS(); await show("board"); const go = gate(isWrite); await V.tap("kanban.board.add"); await V.tap("kanban.add.template"); has(V.text(), "เตรียมทริป", "รายการ"); has(V.text(), "2 ขั้นตอน", "จำนวนขั้นตอน"); hasnt(V.text(), "ป้าย 2", "ไม่บอกจำนวนป้าย"); const say = V.text(); for (const w of ["รายละเอียด", "ป้าย", "ขั้นตอน", "ข้อมูลเพิ่มเติม", "กำหนดส่ง"]) has(say, w, "บอกสิ่งที่ได้");
  await V.tap("kanban.template.pick.t1"); eq([cardsIn("c1").map((k) => k.title), V.has("kanban.template.pick.t1"), V.has("kanban.add.title"), writes()], [["เติมถังอากาศ 12 ใบ", "ต่อทะเบียนเรือ", "เติมถัง"], false, false, ["POST /card-templates/t1/cards"]], "ทันที"); await go();
  const made = db.T.kanbanCard.at(-1); eq([sent()[0].body, made.columnId, made.title, made.description, made.dueAt, made.reminderMinutesBefore, made.sourceType, made.assigneeUserId], [{ columnId: "c1" }, "c1", "เติมถัง", "<p>ใช้ถัง 12 ลิตร</p>", null, 60, "TEMPLATE", null], "ฐาน"); const L = db.T.kanbanChecklist.filter((x) => x.cardId === made.id); eq([db.T.kanbanCardLabel.filter((x) => x.cardId === made.id).map((x) => x.labelId), L.map((x) => x.title), db.T.kanbanChecklistItem.filter((x) => x.checklistId === L[0].id).map((x) => [x.text, x.done]), db.T.kanbanCustomFieldValue.filter((x) => x.cardId === made.id).map((x) => x.valueText)], [["l0"], ["ก่อนออกเรือ"], [["นับถัง", false], ["วัดแรงดัน", false]], ["โทรก่อน"]], "ของในการ์ด");
  await settle(100); eq([cardsIn("c1").at(-1).id, cardsIn("c1").length], [made.id, 3], "จอถือ id จริง"); has(V.text(), "เพิ่มการ์ดไว้ท้าย “รอทำ” แล้ว", "แถบ"); await V.tap(`card.${made.id}`); eq(globalThis.__nav.at(-1).params.cardId, made.id, "เปิดได้ทันที");
});
await test("การ์ดจากแม่แบบที่มีการเตือน: ยังไม่มีกำหนดส่ง ⇒ จอการ์ดไม่สัญญาว่าจะเตือน", async () => {
  TPLS(); await other("u2", "POST", "/card-templates/t1/cards", { columnId: "c1" }); const id = db.T.kanbanCard.at(-1).id; await card(id); hasnt(V.text(), "เตือน 1 ชั่วโมงก่อน", "ไม่สัญญา"); eq(V.has("kanban.card.mark.remind"), false, "ไม่มีป้าย");
});
await test("ชื่อที่พิมพ์ไว้ก่อนเลือกแม่แบบ: บอกในแผ่น ใช้เป็นชื่อการ์ด แล้วช่องว่าง · ล้ม = การ์ดหายจากคอลัมน์ บอกเหตุ ชื่อที่พิมพ์กลับมาในช่อง", async () => {
  TPLS(); await addSheet(); await V.type("kanban.add.title", "เติมถังทริปเต่า"); await V.tap("kanban.add.template"); has(V.text(), "เติมถังทริปเต่า", "บอก"); await V.tap("kanban.template.pick.t1"); await settle(120); eq([sent()[0].body, db.T.kanbanCard.at(-1).title], [{ columnId: "c1", title: "เติมถังทริปเต่า" }, "เติมถังทริปเต่า"], "ใช้ชื่อ"); await V.tap("kanban.board.add"); eq(V.value("kanban.add.title"), "", "ว่าง");
  await V.type("kanban.add.title", "อีกใบ"); net.cut = (q) => (isWrite(q) ? E500 : null); const go = gate(isWrite); await V.tap("kanban.add.template"); await V.tap("kanban.template.pick.t2"); eq(cardsIn("c1").at(-1).title, "อีกใบ", "ขึ้นก่อน"); await go(); await settle(100); eq(cardsIn("c1").map((k) => k.title), ["เติมถังอากาศ 12 ใบ", "ต่อทะเบียนเรือ", "เติมถังทริปเต่า"], "กลับ"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); await V.tap("kanban.board.add"); eq(V.value("kanban.add.title"), "อีกใบ", "ชื่อไม่หาย");
});
await test("กดรัว = ใบเดียว · คำตอบหาย = ส่งซ้ำคีย์เดิม ใบเดียว · ใบที่ยังไม่รู้ผลเปิดไม่ได้และลากไม่ได้ · ย้ายใบอื่นไปต่อท้ายใบนั้นแล้วลำดับถูก", async () => {
  TPLS(); await addSheet(); await V.tap("kanban.add.template"); const pick = V.get("kanban.template.pick.t2").props.onPress; pick(); pick(); await settle(150); eq([writes().length, db.T.kanbanCard.filter((c) => c.title === "ทำใบเสนอราคา").length], [1, 1], "รัว");
  let k = 0; net.cut = (q) => (isWrite(q) && ++k === 1 ? "lost" : null); await V.tap("kanban.board.add"); await V.tap("kanban.add.template"); await V.tap("kanban.template.pick.t3"); await settle(150); eq([new Set(sent().slice(1).map((q) => q.key)).size, sent().length, db.T.kanbanCard.filter((c) => c.title === "ส่งซ่อม").length], [1, 3, 1], "คีย์"); net.cut = null;
  const go = gate(isWrite); await V.tap("kanban.board.add"); await V.tap("kanban.add.template"); await V.tap("kanban.template.pick.t1"); const ghost = cardsIn("c1").at(-1).id; const e = globalThis.__canvas.data.epoch; await V.tap(`card.${ghost}`); eq(globalThis.__nav, [], "เปิดไม่ได้"); globalThis.__canvas.onDrop(ghost, "c1b", 0); await settle(20); eq([cardsIn("c1").at(-1).id, globalThis.__canvas.data.epoch > e], [ghost, true], "ลากแล้วกลับที่เดิม"); globalThis.__canvas.onDrop("k4", "c1", 99); await settle(20); await go(); await settle(150); const order = db.T.kanbanCard.filter((c) => c.columnId === "c1").sort((a, b) => (a.position < b.position ? -1 : 1)).map((c) => c.title); eq([order.slice(-2), cardsIn("c1").map((c) => c.title).slice(-2)], [["เติมถัง", "ล้างแท็งก์"], ["เติมถัง", "ล้างแท็งก์"]], "ลำดับ");
});
await test("แม่แบบถูกลบขณะแผ่นเปิดค้าง: กดเลือก = ไม่มีการ์ดผี บอกเหตุ แถวหายครั้งหน้า · บอร์ดถูกเก็บ = จอรู้ว่าอยู่ในคลัง · 403 = ปุ่ม + หาย", async () => {
  TPLS(); await addSheet(); await V.tap("kanban.add.template"); await other("u2", "DELETE", "/card-templates/t1"); await V.tap("kanban.template.pick.t1"); await settle(150); eq([cardsIn("c1").length, db.T.kanbanCard.length], [2, 7], "ไม่มีผี"); has(V.text(), "ไม่พบ", "เหตุ"); await V.tap("kanban.board.add"); await settle(60); await V.tap("kanban.add.template"); eq(V.ids(/template\.pick/), ["kanban.template.pick.t2", "kanban.template.pick.t3"], "รายการใหม่");
  net.cut = (q) => (isWrite(q) ? E403() : null); await V.tap("kanban.template.pick.t2"); await settle(120); eq([V.has("kanban.board.add"), cardsIn("c1").length], [false, 2], "403"); await open.splice(0)[0].unmount();
  net.cut = null; await addSheet(); await V.tap("kanban.add.template"); Object.assign(db.T.kanbanBoard.find((x) => x.id === "b1"), { status: "ARCHIVED", archivedAt: new Date() }); await V.tap("kanban.template.pick.t2"); await settle(200); eq([V.has("kanban.shelved"), V.has("kanban.add.title"), db.T.kanbanCard.length], [true, false, 7], "คลัง");
});
await test("จอรายการและแท็บเล็ตใช้แม่แบบได้: เลือกคอลัมน์ก่อน แล้วการ์ดลงคอลัมน์นั้น", async () => {
  TPLS(); globalThis.__wide = true; await show("board"); await V.tap("kanban.board.add"); await V.tap("kanban.add.column.1"); await V.tap("kanban.add.template"); has(V.text(), "กำลังทำ", "บอกคอลัมน์"); await V.tap("kanban.template.pick.t2"); await settle(120); eq(db.T.kanbanCard.at(-1).columnId, "c1b", "แท็บเล็ต"); await open.splice(0)[0].unmount(); globalThis.__wide = false;
  await show("list"); await V.tap("kanban.list.add"); await V.tap("kanban.add.template"); await V.tap("kanban.template.pick.t2"); await settle(150); eq([db.T.kanbanCard.at(-1).columnId, listed().includes(db.T.kanbanCard.at(-1).id)], ["c1", true], "รายการ");
});

// ═════════ ก. บันทึกการ์ดเป็นแม่แบบ ═════════
await test("บันทึกเป็นแม่แบบ: เฉพาะผู้ดูแลบอร์ด · ชื่อเสนอ = ชื่อการ์ด · คำที่บอกตรงกับที่เซิร์ฟเวอร์เก็บจริง · สำเร็จ = แถบบอก · ใช้และแก้ได้ทันที", async () => {
  await card(); await V.tap("kanban.card.menu"); await V.tap("kanban.menu.template"); eq(V.value("kanban.board-menu.name"), "เติมถังอากาศ 12 ใบ", "ชื่อ"); const say = V.text(); for (const w of ["รายละเอียด", "ป้าย", "ขั้นตอน", "ข้อมูลเพิ่มเติม", "ไม่เก็บ", "กำหนดส่ง", "ผู้รับผิดชอบ", "ไฟล์"]) has(say, w, "บอก");
  await V.type("kanban.board-menu.name", "ชุดเตรียมทริป"); await V.tap("kanban.board-menu.save"); await settle(120); const t = db.T.kanbanCardTemplate[0]; eq([sent()[0].body, t.name, t.title, t.description, t.labelIds, t.checklists, t.fieldValues, t.reminderMinutesBefore], [{ name: "ชุดเตรียมทริป" }, "ชุดเตรียมทริป", "เติมถังอากาศ 12 ใบ", row("k1").description, ["l0", "l1"], [{ title: "ก่อนออกเรือ", items: ["นับถัง", "วัดแรงดัน", "ขนขึ้นรถ"] }], { fa: "081-234" }, 60], "เก็บ"); has(V.text(), "บันทึกแม่แบบ “ชุดเตรียมทริป” แล้ว", "แถบ"); eq(V.has("kanban.board-menu.name"), false, "แผ่นปิด"); await open.splice(0)[0].unmount();
  await show("board"); await V.tap("kanban.board.add"); await V.tap("kanban.add.template"); has(V.text(), "ชุดเตรียมทริป", "ใช้ได้"); await open.splice(0)[0].unmount(); await show("templates"); await V.tap(`kanban.templates.row.${t.id}`); await V.type("kanban.templates.name", "ชุดใหม่"); await V.tap("kanban.templates.submit"); await settle(100); eq(t.name, "ชุดใหม่", "แก้ได้ทันที");
});
await test("บันทึกเป็นแม่แบบ: ไม่แก้ชื่อก็บันทึกได้ · ชื่อการ์ดยาวเกิน = ตัดให้พอดี 60 · ล้ม = แผ่นค้าง ที่พิมพ์อยู่ เหตุในแผ่น · กดรัว = แม่แบบเดียว · ครบ 30 = เหตุของเซิร์ฟเวอร์", async () => {
  row("k1").title = "ก".repeat(80); await card(); const op = async () => { await V.tap("kanban.card.menu"); await V.tap("kanban.menu.template"); }; await op(); eq(V.value("kanban.board-menu.name").length, 60, "60"); const go = V.get("kanban.board-menu.save").props.onPress; go(); go(); await settle(120); eq([writes(), db.T.kanbanCardTemplate.length], [["POST /cards/k1/card-templates"], 1], "รัว");
  net.cut = (q) => (isWrite(q) ? E500 : null); await op(); await V.type("kanban.board-menu.name", "อีกอัน"); await V.tap("kanban.board-menu.save"); await settle(80); eq(V.value("kanban.board-menu.name"), "อีกอัน", "ค้าง"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); net.cut = null; for (let i = 1; i < KANBAN_LIMITS.cardTemplatesPerBoard; i++) putTpl(`x${i}`, `x${i}`, "x"); await V.tap("kanban.board-menu.save"); await settle(80); has(V.text(), "สูงสุด 30", "เต็ม"); eq(db.T.kanbanCardTemplate.length, 30, "ไม่เกิน");
});
await test("แถว “บันทึกเป็นแม่แบบ” × บทบาท ตรงกับที่เซิร์ฟเวอร์ยอม · ใบสะท้อน = ไม่มีแถว (เซิร์ฟเวอร์รับแต่เก็บได้แค่ชื่อ) · การ์ดในคลัง/บอร์ดในคลัง = ไม่มี · 403 = แถวหาย บอก", async () => {
  for (const [who, ok] of [["u1", true], ["u2", true], ["u3", false], ["u6", false], ["u7", false]]) { as(who); await card(); const menu = V.has("kanban.card.menu"); if (menu) await V.tap("kanban.card.menu"); eq(V.has("kanban.menu.template"), ok, `จอ ${who}`); globalThis.__who = who; const a = await S.call({ method: "POST", path: "/cards/k1/card-templates", body: { name: "x" }, key: `r${who}` }); eq(a.status < 400, ok, `เซิร์ฟเวอร์ ${who}`); await open.splice(0)[0].unmount(); }
  as("u2"); db.T.kanbanCardTemplate = []; await card("m1"); await V.tap("kanban.card.menu"); eq(V.has("kanban.menu.template"), false, "สะท้อน"); const a = await other("u2", "POST", "/cards/m1/card-templates", { name: "เปลือก" }); eq([a.checklistItemCount, db.T.kanbanCardTemplate[0].description, db.T.kanbanCardTemplate[0].labelIds], [0, null, []], "เหตุที่ไม่มีแถว"); await open.splice(0)[0].unmount();
  Object.assign(row("k2"), { status: "ARCHIVED", archivedAt: new Date() }); await card("k2"); eq(V.has("kanban.card.menu") && (await V.tap("kanban.card.menu"), V.has("kanban.menu.template")), false, "คลัง"); await open.splice(0)[0].unmount();
  await card(); net.cut = (q) => (isWrite(q) ? E403("forbidden") : null); await V.tap("kanban.card.menu"); await V.tap("kanban.menu.template"); await V.tap("kanban.board-menu.save"); await settle(120); has(V.text(), "สิทธิ์", "บอก");
});

// ═════════ ก. จอจัดการแม่แบบ ═════════
await test("จอแม่แบบ: รายการ (ชื่อ · ชื่อการ์ด · จำนวนขั้นตอน) · ว่าง = บอกทางสร้าง · ไม่มีปุ่ม + · ผู้ดูแลแก้ได้ คนอื่นดูอย่างเดียว ตรงกับเซิร์ฟเวอร์ · 403/ไม่มีคำสั่ง = บอก และแถวในตั้งค่าหาย", async () => {
  await show("templates"); has(V.text(), "ยังไม่มีแม่แบบ", "ว่าง"); has(V.text(), "บันทึกเป็นแม่แบบ", "ทาง"); await open.splice(0)[0].unmount(); TPLS();
  for (const [who, ok] of [["u1", true], ["u2", true], ["u3", false], ["u6", false]]) { as(who); await show("templates"); eq([V.ids(/templates\.row/).length, !!V.get("kanban.templates.row.t1").props.onPress, V.has("kanban.templates.sort"), V.has("kanban.templates.add")], [3, ok, ok, false], who); const st = []; for (const [m, p, b] of [["PATCH", "/card-templates/t2", { name: "x" }], ["PUT", "/boards/b1/card-templates/order", { templateIds: ["t1", "t2", "t3"] }]]) st.push((await S.call({ method: m, path: p, body: b, key: `s${who}${m}` })).status < 400); eq(st, [ok, ok], `เซิร์ฟเวอร์ ${who}`); await open.splice(0)[0].unmount(); }
  as("u2"); await show("templates"); has(V.text(), "เติมถัง · 2 ขั้นตอน", "บรรทัดรอง"); await open.splice(0)[0].unmount(); for (const how of [E403(), NOOP]) { net.cut = (q) => (/card-templates$/.test(q.path) ? how : null); await show("templates"); eq(V.has("kanban.templates.denied"), true, "จอ"); await open.splice(0)[0].unmount(); await show("settings"); eq([V.has("kanban.settings.templates"), V.has("kanban.settings.views"), V.has("kanban.settings.labels")], [false, true, true], "แถว"); await open.splice(0)[0].unmount(); }
});
await test("แก้แม่แบบ: ส่งเฉพาะที่เปลี่ยน · ไม่แตะรายละเอียด = ไม่ส่ง ของเดิมอยู่ · เขียนรายละเอียดใหม่ = บอกก่อนว่าแทนของเดิม แล้วการ์ดใหม่ได้ข้อความนั้น · ไม่แก้ = ไม่ส่ง · ล้ม = แผ่นค้าง", async () => {
  TPLS(); await show("templates"); await V.tap("kanban.templates.row.t1"); eq([V.value("kanban.templates.name"), V.value("kanban.templates.title")], ["เตรียมทริป", "เติมถัง"], "เปิด"); await V.tap("kanban.templates.submit"); eq([writes(), V.has("kanban.templates.name")], [[], false], "ไม่แก้");
  await V.tap("kanban.templates.row.t1"); await V.type("kanban.templates.title", "เติมถังอากาศ"); await V.tap("kanban.templates.submit"); await settle(100); eq([sent().at(-1).body, trow("t1").description, trow("t1").title], [{ title: "เติมถังอากาศ" }, "<p>ใช้ถัง 12 ลิตร</p>", "เติมถังอากาศ"], "เฉพาะชื่อการ์ด");
  await V.tap("kanban.templates.row.t1"); await V.tap("kanban.templates.detail-open"); has(V.text(), "แทนของเดิม", "เตือน"); await V.tap("kanban.templates.submit"); await settle(60); eq(writes().length, 1, "เปิดแล้วเว้นว่าง = ไม่ส่ง"); await V.tap("kanban.templates.row.t1"); await V.tap("kanban.templates.detail-open"); await V.type("kanban.templates.detail", "ถัง 15 ลิตร\n<b>ห้ามลืม</b>"); await V.tap("kanban.templates.submit"); await settle(100); const c = await other("u2", "POST", "/card-templates/t1/cards", { columnId: "c1" }); await open.splice(0)[0].unmount(); const k = await card(c.id); eq(k.v.data.card.text, "ถัง 15 ลิตร\n<b>ห้ามลืม</b>", "การ์ดใหม่"); await open.splice(0)[0].unmount();
  await show("templates"); await V.tap("kanban.templates.row.t2"); await V.type("kanban.templates.name", "ใหม่"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.templates.submit"); await settle(80); eq([V.value("kanban.templates.name"), trow("t2").name], ["ใหม่", "ใบเสนอราคา"], "ค้าง"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); await V.type("kanban.templates.title", " "); eq(disabled("kanban.templates.submit"), true, "ว่างบันทึกไม่ได้");
});
await test("คนอื่นแก้แม่แบบเดียวกันก่อน: ช่องเดียวกัน = ไม่ส่ง บอก ให้ดูของเขา กดอีกครั้งจึงส่ง · คนละช่อง = ผ่าน ไม่ทับ · อ่านก่อนส่งล้ม = ไม่เขียน · ถูกลบแล้ว = บอก ไม่พัง", async () => {
  TPLS(); await show("templates"); const op = async (name) => { await V.tap("kanban.templates.row.t2"); await V.type("kanban.templates.name", name); }; await op("ของฉัน"); await other("u1", "PATCH", "/card-templates/t2", { name: "ของเขา" }); await V.tap("kanban.templates.submit"); await settle(100); eq([writes(), trow("t2").name, V.value("kanban.templates.name")], [[], "ของเขา", "ของฉัน"], "ไม่ทับ"); has(V.text(), "ของเขา", "บอกค่าล่าสุด"); await V.tap("kanban.templates.submit"); await settle(100); eq(trow("t2").name, "ของฉัน", "ครั้งที่สอง");
  await op("ฉันอีก"); await other("u1", "PATCH", "/card-templates/t2", { title: "ชื่อการ์ดของเขา" }); await V.tap("kanban.templates.submit"); await settle(100); eq([trow("t2").name, trow("t2").title], ["ฉันอีก", "ชื่อการ์ดของเขา"], "คนละช่อง");
  await op("อ่านไม่ได้"); net.asked = []; net.cut = (q) => (/card-templates$/.test(q.path) ? E500 : null); await V.tap("kanban.templates.submit"); await settle(80); eq([writes(), trow("t2").name, V.value("kanban.templates.name")], [[], "ฉันอีก", "อ่านไม่ได้"], "ไม่เขียน"); net.cut = null; await other("u1", "DELETE", "/card-templates/t2"); await V.tap("kanban.templates.submit"); await settle(150); eq([writes(), V.has("kanban.templates.row.t2"), V.has("kanban.templates.name")], [[], false, false], "ถูกลบ"); has(V.text(), "ถูกลบ", "บอก");
});
await test("ลบแม่แบบ: ถามก่อน ปุ่มเด่น = ยังไม่ลบ กลับฟอร์มพร้อมที่แก้ค้าง · ยืนยัน = หายทันที การ์ดเดิมอยู่ครบ · ล้ม = กลับมา บอกเหตุ · คนอื่นลบไปก่อน = ไม่ใช่ความล้มเหลว", async () => {
  TPLS(); await other("u2", "POST", "/card-templates/t1/cards", { columnId: "c1" }); await show("templates"); await V.tap("kanban.templates.row.t1"); await V.type("kanban.templates.name", "แก้ค้าง"); await V.tap("kanban.templates.drop"); eq(writes(), [], "ถาม"); has(V.text(), "การ์ดที่สร้างจากแม่แบบนี้ไปแล้วยังอยู่", "คำ"); await V.tap("kanban.board-menu.cancel"); eq(V.value("kanban.templates.name"), "แก้ค้าง", "กลับ"); const n0 = db.T.kanbanCard.length; await V.tap("kanban.templates.drop"); const go = gate(isWrite); await V.tap("kanban.board-menu.confirm"); eq(V.has("kanban.templates.row.t1"), false, "ทันที"); await go(); eq([trow("t1"), db.T.kanbanCard.length], [null, n0], "ฐาน");
  net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.templates.row.t2"); await V.tap("kanban.templates.drop"); await V.tap("kanban.board-menu.confirm"); await settle(120); eq(V.has("kanban.templates.row.t2"), true, "กลับ"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); net.cut = null; await V.tap("kanban.templates.row.t3"); await V.tap("kanban.templates.drop"); await other("u1", "DELETE", "/card-templates/t3"); await V.tap("kanban.board-menu.confirm"); await settle(120); eq(V.has("kanban.templates.row.t3"), false, "ลบแล้ว"); eq(V.has("kanban.templates.error") && V.text().includes("ไม่พบ"), false, "ไม่บอกว่าล้ม");
});
await test("เรียงแม่แบบด้วยปุ่มขึ้น/ลง: กดรัวลำดับถูกทั้งจอและฐาน · สุดขอบไม่มีปุ่ม · ส่งครบทุกตัว · ล้ม = กลับ · คนอื่นเพิ่มระหว่างนั้น = ไม่เพี้ยน", async () => {
  TPLS(); await show("templates"); await V.tap("kanban.templates.sort"); eq([V.has("kanban.templates.up.t1"), V.has("kanban.templates.down.t3")], [false, false], "ขอบ"); V.get("kanban.templates.up.t3").props.onPress(); V.get("kanban.templates.up.t3").props.onPress(); await settle(150); const ids = () => V.ids(/^kanban\.templates\.row\./).length && [...db.T.kanbanCardTemplate].sort((a, b) => a.sortOrder - b.sortOrder).map((x) => x.id).join(); eq([ids(), sent().map((q) => q.body.templateIds.length)], ["t3,t1,t2", [3, 3]], "ฐาน");
  putTpl("t9", "ของคนอื่น", "x"); await V.tap("kanban.templates.down.t3"); await settle(150); eq([ids(), V.has("kanban.templates.row.t9")], ["t3,t1,t2,t9", true], "ไม่เพี้ยน"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.templates.down.t3"); await settle(120); eq(ids(), "t3,t1,t2,t9", "ล้ม"); has(V.text(), "ระบบขัดข้อง", "เหตุ");
});

// ═════════ ข. มุมมอง: ล้วน ═════════
const CARDS = (() => { const s = seed(); return s.kanbanCard.filter((c) => c.boardId === "b1").map((c) => ({ ...c, assignees: s.kanbanCardAssignee.filter((a) => a.cardId === c.id) })); })();
await test("แปลง config ↔ สถานะของจอ: ของที่แอปสร้างผ่านตัวตรวจจริงและอ่านกลับได้เท่าเดิม · ของเว็บทุกแบบอ่านได้ ไม่โยน · ที่แอปทำไม่ได้ถูกบอกครบ", async () => {
  const none = F.LIST_START.narrow ?? F.NO_NARROW; const st = (o = {}, w = {}) => ({ ...F.LIST_START, ...o, narrow: { ...none, ...w } }); const states = [st({ group: "due" }), st({ group: "person", sort: "board" }), st({ group: "none", done: true }), st({}, { who: "me" }), st({}, { who: "none", due: "overdue" }), st({ done: true }, { who: { userId: "u3", name: "" }, due: "week", label: "ด่วน", column: "c1", q: "ถัง" }), st({ done: true }, { doneOnly: true }), st({}, { label: "none", due: "none" })];
  for (const s of states) { const c = F.configOf(s); const v = await other("u2", "POST", "/boards/b1/views", { name: "x", config: c }); eq([v.config, F.sameState(F.stateOf(v.config), s), F.gapsOf(v.config)], [c, true, []], canon(c)); await other("u2", "DELETE", `/views/${v.id}`); }
  for (const [c, gaps] of [[{ view: "board" }, []], [{ view: "calendar", filters: { due: "week" } }, ["calendar"]], [{ view: "timeline", zoom: "week", group: "label" }, ["timeline", "label"]], [{ view: "summary" }, ["summary"]], [{ view: "table", sort: "created" }, ["created"]], [{ view: "table", sort: "updated", group: "assignee" }, ["updated"]], [{ view: "table", filters: { board: "b1" } }, ["filter"]], [{ view: "table", hidden: ["วันที่"] }, ["other"]], [{ view: "table", filters: { อนาคต: "x" } }, ["filter"]]]) { eq(F.gapsOf(c), gaps, canon(c)); F.stateOf(c); }
  eq([F.stateOf({ view: "table" }).done, F.stateOf({ view: "table", filters: { status: "open" } }).done, F.stateOf({ view: "table", filters: { status: "done" } }).narrow.doneOnly, F.stateOf({ view: "table" }).group, F.stateOf({ view: "board" }).group, F.stateOf({ view: "table" }).sort], [true, false, true, "none", "column", "board"], "ความหมายเดียวกับเว็บ"); void describeSavedViewConfig;
});
await test("รวมก่อนส่ง: เปลี่ยนเฉพาะช่องที่ผู้ใช้เปลี่ยน ที่เหลือ (รวมช่องที่แอปไม่รู้จัก) คงของล่าสุดบนเซิร์ฟเวอร์ — ทุกคู่ของการแก้ × config แปลก", async () => {
  const odd = [{ view: "calendar", zoom: "week", sort: "created", group: "label", hidden: ["ก"], filters: { due: "week", board: "b1", ใหม่: { ลึก: 1 } } }, { view: "timeline", zoom: "quarter" }, { view: "table", sort: "updated", filters: { assignee: "u3", q: "ถัง", column: "c1" } }]; const edits = [[(s) => ({ ...s, group: "due" }), (c) => ({ ...c, group: "due" })], [(s) => ({ ...s, group: "none" }), (c) => { const { group: _, ...r } = c; return r; }], [(s) => ({ ...s, sort: "due" }), (c) => ({ ...c, sort: "due" })], [(s) => ({ ...s, narrow: { ...s.narrow, label: "ด่วน" } }), (c) => ({ ...c, filters: { ...c.filters, label: "ด่วน" } })], [(s) => ({ ...s, narrow: { ...s.narrow, due: null } }), (c) => { if (!c.filters?.due) return c; const { due: _, ...f } = c.filters; return { ...c, filters: f }; }], [(s) => ({ ...s, done: false }), (c) => ({ ...c, filters: { ...c.filters, status: "open" } })]];
  for (const c of odd) { const was = F.stateOf(c); eq(F.mergeConfig(c, was, was), c, "ไม่แตะ"); for (const [f, want] of edits) { const now = f(was); if (F.sameState(was, now)) continue; eq(F.mergeConfig(c, was, now), want(c), `${canon(c)} → ${canon(now)}`); } }
});

// ═════════ ข. จอรายการ ═════════
const VIEWS = () => { view("v1", "งานเลยกำหนด", { view: "table", filters: { due: "overdue", status: "open" }, sort: "due", group: "column" }); view("v2", "ของปุ๊ก", { view: "table", filters: { assignee: "u3" } }); view("v3", "ปฏิทินด่วน", { view: "calendar", zoom: "week", sort: "created", filters: { label: "ด่วน" } }); view("v4", "ส่วนตัวของฉัน", { view: "board", filters: { status: "open" } }, mine("u2")); view("v5", "ส่วนตัวของคนอื่น", { view: "board" }, mine("u3")); };
await test("จอรายการ: ไม่มีมุมมอง = หน้าตาเดิม ไม่มีแถวป้าย ไม่มีปุ่มบันทึก · มีมุมมอง = แถวป้ายที่คนนี้เห็น (ของคนอื่นไม่มี) · อ่านมุมมองไม่ได้/403 = จอยังใช้ได้ ไม่มีแถว", async () => {
  await show("list"); eq([V.ids(/list\.view\./), V.has("kanban.list.save-view"), listed().sort()], [[], false, ["k1", "k2", "k4", "m1"]], "เดิม"); await open.splice(0)[0].unmount(); VIEWS(); await show("list"); eq(V.ids(/^kanban\.list\.view\./), ["all", "v1", "v2", "v3", "v4"].map((x) => `kanban.list.view.${x}`), "ป้าย"); await open.splice(0)[0].unmount(); for (const how of [E500, E403(), NOOP]) { net.cut = (q) => (/\/views$/.test(q.path) ? how : null); await show("list"); eq([V.ids(/list\.view\./), listed().length], [[], 4], how.error.code); await open.splice(0)[0].unmount(); }
});
await test("แตะมุมมอง = รายการตรงกับที่เว็บกรองจริง (คนที่สองของการ์ดก็นับ) · แตะ “ทั้งหมด” = กลับ · การเรียงและจัดกลุ่มตามมุมมอง · ผลเก่าไม่ทับผลใหม่", async () => {
  VIEWS(); await show("list"); for (const id of ["v1", "v2", "v3", "v4"]) { await V.tap(`kanban.list.view.${id}`); await settle(100); const want = filterBoardCards(CARDS, vrow(id).config.filters ?? {}, { now: new Date(), userId: "u2" }).map((c) => c.id).sort(); eq(listed().sort(), want, id); eq(V.get(`kanban.list.view.${id}`).props.accessibilityState.selected, true, "ป้ายเลือกอยู่"); } await V.tap("kanban.list.view.v2"); await settle(80); eq(V.ids(/^kanban\.list\.group\./).length, 1, "ไม่จัดกลุ่ม"); await V.tap("kanban.list.view.all"); await settle(60); eq([listed().length, V.ids(/^kanban\.list\.group\./).length], [4, 2], "ทั้งหมด");
  const go = gate((q) => /table/.test(q.path) && q.query.due === "overdue"); await V.tap("kanban.list.view.v1"); await V.tap("kanban.list.view.v2"); await settle(80); eq(listed().sort(), ["k1", "k2"], "ของใหม่"); await go(); eq(listed().sort(), ["k1", "k2"], "ผลเก่าไม่ทับ");
});
await test("กรองไม่สำเร็จ = ไม่แสดงรายการที่ไม่ได้กรอง มีปุ่มลองใหม่ · ไม่มีงานตรง = บอกและมีทางล้าง · แก้การ์ดแล้วรายการตามของจริง", async () => {
  VIEWS(); await show("list"); net.cut = (q) => (/\/table$/.test(q.path) ? E500 : null); await V.tap("kanban.list.view.v2"); await settle(80); eq([listed(), V.has("kanban.list.filter-error")], [[], true], "ไม่หลอก"); net.cut = null; await V.tap("kanban.list.filter-error-retry"); await settle(80); eq(listed().sort(), ["k1", "k2"], "ลองใหม่");
  db.T.kanbanCardAssignee = db.T.kanbanCardAssignee.filter((a) => a.cardId !== "k2"); F.emitChanged("card", "b1"); await settle(150); eq(listed(), ["k1"], "ตามของจริง"); await V.tap("kanban.list.narrow"); await V.tap("kanban.list.f.due"); await V.tap("kanban.list.f.due.today"); await settle(80); await V.tap("kanban.list.filter-sheet-dim"); eq([listed(), V.has("kanban.list.no-match")], [[], true], "ว่าง"); await V.tap("kanban.list.narrow"); await V.tap("kanban.list.f.clear"); await settle(80); eq(listed().length, 5, "ล้าง (ยังแสดงงานเสร็จตามมุมมอง)");
});
await test("แผ่นกรอง: ผู้รับผิดชอบ กำหนดส่ง ป้าย คอลัมน์ ทีละข้อ ตรงกับเซิร์ฟเวอร์ · ป้ายบนจอบอกว่ากรองอะไร · คนที่ไม่รู้ชื่อไม่แสดงรหัส", async () => {
  await show("list"); const f = async (...ids) => { await V.tap("kanban.list.narrow"); for (const i of ids) await V.tap(i); await settle(80); if (V.has("kanban.list.filter-sheet-dim")) await V.tap("kanban.list.filter-sheet-dim"); }; await f("kanban.list.f.who", "kanban.list.person.me"); eq(listed(), ["k1"], "ของฉัน"); has(V.text(), "กรอง: ของฉัน", "ป้าย"); await f("kanban.list.f.who", "kanban.list.person.none"); eq(listed().sort(), ["k4", "m1"], "ไม่มีคน"); await f("kanban.list.f.label"); await f("kanban.list.f.label", "kanban.list.f.label.l0"); eq(listed(), ["k4"], "รวมกัน"); await f("kanban.list.f.clear"); await f("kanban.list.f.column", "kanban.list.f.column.c1"); eq(listed().sort(), ["k1", "k2"], "คอลัมน์"); await open.splice(0)[0].unmount(); view("vx", "คนนอก", { view: "table", filters: { assignee: "ckxxxx1234", column: "c-gone" } }); await show("list"); await V.tap("kanban.list.view.vx"); await settle(80); hasnt(V.text(), "ckxxxx1234", "รหัสคน"); hasnt(V.text(), "c-gone", "รหัสคอลัมน์");
});
await test("ปรับต่างจากมุมมอง = “บันทึกเป็นมุมมอง” (ทุกคน) + “อัปเดตมุมมองนี้” (เฉพาะคนแก้ได้) ตรงกับเซิร์ฟเวอร์ · ไม่ปรับ = ไม่มีปุ่ม · กลับเป็นค่าเดิม = ปุ่มหาย", async () => {
  VIEWS(); view("v6", "ส่วนตัวผู้ดู", { view: "table", filters: { due: "overdue" } }, mine("u6")); const adjust = async (g) => { await V.tap("kanban.list.group"); await V.tap(`kanban.list.group.${g}`); };
  for (const [who, own, team] of [["u1", null, true], ["u2", "v4", true], ["u3", "v5", false], ["u6", "v6", false]]) { as(who); await show("list"); eq(V.has("kanban.list.save-view"), false, "ไม่ปรับ"); await V.tap("kanban.list.view.v1"); await settle(60); eq([V.has("kanban.list.save-view"), V.has("kanban.list.update-view")], [false, false], "เพิ่งเลือก"); await adjust("due"); eq([V.has("kanban.list.save-view"), V.has("kanban.list.update-view")], [true, team], `ทั้งบอร์ด ${who}`); eq((await S.call({ method: "PATCH", path: "/views/v1", body: { name: "งานเลยกำหนด" }, key: `t${who}` })).status < 400, team, `เซิร์ฟเวอร์ ${who}`); await adjust("column"); eq(V.has("kanban.list.save-view"), false, "กลับ"); if (own) { await V.tap(`kanban.list.view.${own}`); await settle(60); await adjust("due"); eq(V.has("kanban.list.update-view"), true, `ของตัวเอง ${who}`); } await open.splice(0)[0].unmount(); }
});
await test("บันทึกมุมมองใหม่: ส่วนตัวเป็นค่าเริ่มต้น · ตัวเลือก “ทุกคนในบอร์ด” เฉพาะผู้ดูแล · บันทึกแล้วป้ายขึ้นและเลือกอยู่ แก้ต่อ/อัปเดต/เปลี่ยนชื่อ/ลบได้ทันที · เว็บอ่านความหมายเดียวกัน · กดรัว = อันเดียว", async () => {
  as("u6"); await show("list"); await V.tap("kanban.list.sort"); await V.tap("kanban.list.sort.board"); await V.tap("kanban.list.save-view"); eq([V.has("kanban.view-save.scope.BOARD"), disabled("kanban.view-save.submit")], [false, true], "ผู้ดู"); await V.type("kanban.view-save.name", "ลำดับบอร์ด"); const go = V.get("kanban.view-save.submit").props.onPress; go(); go(); await settle(150); const v = db.T.kanbanBoardView[0]; eq([writes(), v.scope, v.ownerUserId, v.config], [["POST /boards/b1/views"], "PRIVATE", "u6", { view: "table", sort: "position", group: "column", filters: { status: "open" } }], "ฐาน"); eq([V.get(`kanban.list.view.${v.id}`).props.accessibilityState.selected, V.has("kanban.list.save-view")], [true, false], "เลือกอยู่");
  await V.tap("kanban.list.group"); await V.tap("kanban.list.group.person"); await V.tap("kanban.list.update-view"); await settle(120); eq(v.config.group, "assignee", "อัปเดตทันที"); await open.splice(0)[0].unmount(); await show("views"); await V.tap(`kanban.views.row.${v.id}`); await V.type("kanban.views.name", "ชื่อใหม่"); await V.tap("kanban.views.submit"); await settle(100); eq([v.name, v.config.group], ["ชื่อใหม่", "assignee"], "เปลี่ยนชื่อไม่แตะตัวกรอง"); await V.tap(`kanban.views.row.${v.id}`); await V.tap("kanban.views.drop"); await V.tap("kanban.board-menu.confirm"); await settle(100); eq(db.T.kanbanBoardView, [], "ลบ"); await open.splice(0)[0].unmount();
  as("u2"); await show("list"); await V.tap("kanban.list.narrow"); await V.tap("kanban.list.f.due"); await V.tap("kanban.list.f.due.overdue"); await V.tap("kanban.list.filter-sheet-dim"); await V.tap("kanban.list.save-view"); await V.type("kanban.view-save.name", "ของทีม"); await V.tap("kanban.view-save.scope.BOARD"); await V.tap("kanban.view-save.submit"); await settle(120); eq([db.T.kanbanBoardView[0].scope, db.T.kanbanBoardView[0].config.filters], ["BOARD", { due: "overdue", status: "open" }], "ทั้งบอร์ด");
});
await test("บันทึกล้ม = แผ่นค้าง ชื่ออยู่ เหตุในแผ่น · ครบ 20 = เหตุของเซิร์ฟเวอร์ · ปิดแผ่นก่อนรู้ผลแล้วล้ม = บอกบนแถบ", async () => {
  await show("list"); await V.tap("kanban.list.sort"); await V.tap("kanban.list.sort.board"); await V.tap("kanban.list.save-view"); await V.type("kanban.view-save.name", "x"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.view-save.submit"); await settle(80); eq(V.value("kanban.view-save.name"), "x", "ค้าง"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); net.cut = null; for (let i = 0; i < KANBAN_LIMITS.viewsPerBoard; i++) view(`p${i}`, `p${i}`, { view: "table" }, mine("u2")); await V.tap("kanban.view-save.submit"); await settle(80); has(V.text(), "สูงสุด 20", "เต็ม"); net.cut = (q) => (isWrite(q) ? E500 : null); const go = gate(isWrite); void V.tap("kanban.view-save.submit"); await settle(30); await V.tap("kanban.list.view-sheet-dim"); await go(); await settle(60); has(V.text(), "ระบบขัดข้อง", "แถบ");
});
await test("มุมมองจากเว็บที่แอปทำได้บางส่วน: ใช้ส่วนที่ทำได้ บอกสั้น ๆ ว่าอะไรอยู่บนเว็บ · อัปเดตแล้วช่องเดิมทุกช่องยังอยู่ รวมช่องที่แอปไม่รู้จัก", async () => {
  VIEWS(); vrow("v3").config = { view: "calendar", zoom: "week", sort: "created", filters: { label: "ด่วน" } }; const extra = { hidden: ["ผู้รับผิดชอบ"], ใหม่: 1 }; net.mend = (q, j) => (/\/boards\/b1\/views$/.test(q.path) && q.method === "GET" ? { ...j, data: j.data.map((v) => (v.id === "v3" ? { ...v, config: { ...v.config, ...extra } } : v)) } : null);
  await show("list"); await V.tap("kanban.list.view.v3"); await settle(80); eq(listed().sort(), ["k1", "k4"], "กรองได้"); const note = V.get("kanban.list.view-note")?.text; has(note, "บนเว็บ", "บอก"); has(note, "ปฏิทิน", "ชนิด"); has(note, "สร้างล่าสุด", "เรียง"); await V.tap("kanban.list.narrow"); await V.tap("kanban.list.f.due"); await V.tap("kanban.list.f.due.overdue"); await V.tap("kanban.list.filter-sheet-dim"); await V.tap("kanban.list.update-view"); await settle(120); eq([sent()[0].body, vrow("v3").config], [{ config: { view: "calendar", zoom: "week", sort: "created", filters: { label: "ด่วน", due: "overdue" }, ...extra } }, { view: "calendar", zoom: "week", sort: "created", filters: { label: "ด่วน", due: "overdue" } }], "ช่องเดิมอยู่"); eq(V.has("kanban.list.update-view"), false, "จบ"); await V.tap("kanban.list.view.v1"); eq(V.has("kanban.list.view-note"), false, "มุมมองที่ใช้ได้ครบ = ไม่มีคำบอก");
});
await test("สองคนแก้มุมมองเดียวกัน: ไม่เขียนทับ บอก · กดอีกครั้ง = ของเขาอยู่ครบ + ช่องที่เราเปลี่ยน · อ่านก่อนส่งล้ม = ไม่เขียน · ส่งล้ม = ที่ปรับไว้ยังอยู่ · กดรัว = คำขอเดียว", async () => {
  VIEWS(); await show("list"); await V.tap("kanban.list.view.v1"); await settle(60); await V.tap("kanban.list.group"); await V.tap("kanban.list.group.due"); await other("u1", "PATCH", "/views/v1", { config: { view: "table", filters: { due: "overdue", label: "ด่วน" }, sort: "updated", group: "column" } }); await V.tap("kanban.list.update-view"); await settle(120); eq([writes(), vrow("v1").config.sort], [[], "updated"], "ไม่ทับ"); has(V.text(), "มีคนแก้มุมมองนี้", "บอก"); await V.tap("kanban.list.update-view"); await settle(150); eq(vrow("v1").config, { view: "table", filters: { due: "overdue", label: "ด่วน" }, sort: "updated", group: "due" }, "รวม"); eq(listed(), ["k1"], "จอใช้ของที่รวมแล้ว");
  await V.tap("kanban.list.group"); await V.tap("kanban.list.group.column"); net.asked = []; net.cut = (q) => (/\/boards\/b1\/views$/.test(q.path) ? E500 : null); await V.tap("kanban.list.update-view"); await settle(80); eq([writes(), V.has("kanban.list.update-view")], [[], true], "อ่านล้ม"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.list.update-view"); await settle(80); eq([vrow("v1").config.group, V.has("kanban.list.update-view")], ["due", true], "ส่งล้ม"); net.cut = null; net.asked = []; const go = V.get("kanban.list.update-view").props.onPress; go(); go(); await settle(150); eq([writes(), vrow("v1").config.group], [["PATCH /views/v1"], "column"], "รัว");
});
await test("มุมมองที่เลือกอยู่ถูกลบ/เปลี่ยนชื่อโดยคนอื่น: จอไม่พัง ตัวกรองยังอยู่ ป้ายหาย/ชื่อใหม่ · กดอัปเดตมุมมองที่เพิ่งถูกลบ = บอก ไม่เขียน", async () => {
  VIEWS(); await show("list"); await V.tap("kanban.list.view.v2"); await settle(60); await other("u1", "PATCH", "/views/v1", { name: "ชื่อจากคนอื่น" }); await V.tap("kanban.list.group"); await V.tap("kanban.list.group.column"); await other("u1", "DELETE", "/views/v2"); await V.tap("kanban.list.update-view"); await settle(120); eq([writes(), V.has("kanban.list.view.v2"), listed().sort(), V.has("kanban.list.save-view"), V.has("kanban.list.update-view")], [[], false, ["k1", "k2"], true, false], "ถูกลบ"); has(V.text(), "ถูกลบ", "บอก"); has(V.text(), "ชื่อจากคนอื่น", "ชื่อใหม่");
});
await test("โหมดเลือกหลายงานใช้กับรายการที่กรองแล้ว: เลือกทั้งหมด = เฉพาะที่เห็น · บอร์ดในคลัง = ไม่มีป้าย ไม่มีปุ่มบันทึก · เมนู ⋯ มี “จัดการมุมมอง” เมื่อมีมุมมอง (ผู้ดูก็ถึง)", async () => {
  VIEWS(); await show("list"); await V.tap("kanban.list.view.v1"); await settle(80); await V.hold("kanban.list.row.k1"); await V.tap("kanban.list.pick-all"); has(V.text(), "ทำกับ 1 งาน", "เท่าที่เห็น"); await open.splice(0)[0].unmount(); as("u6"); await show("list"); await V.tap("kanban.list.menu"); await V.tap("kanban.list.menu.views"); eq(globalThis.__nav.at(-1).pathname, "/kanban/views/[boardId]", "ทาง"); await open.splice(0)[0].unmount(); Object.assign(db.T.kanbanBoard.find((x) => x.id === "b1"), { status: "ARCHIVED", archivedAt: new Date() }); await show("list"); eq([V.has("kanban.shelved"), V.ids(/list\.view/), V.has("kanban.list.save-view")], [true, [], false], "คลัง");
});

// ═════════ ข. จอจัดการมุมมอง + ตั้งค่า + ภาพรวม ═════════
await test("จอมุมมอง: ทั้งบอร์ดก่อน แล้วของฉัน พร้อมคำว่าใครเห็น · ผู้ดูแลแก้ได้ทั้งหมด คนอื่นแก้ได้เฉพาะของตัวเอง ตรงกับเซิร์ฟเวอร์ · ว่าง = บอกทางสร้าง", async () => {
  await show("views"); has(V.text(), "ยังไม่มีมุมมอง", "ว่าง"); await open.splice(0)[0].unmount(); VIEWS(); for (const [who, can] of [["u2", ["v1", "v2", "v3", "v4"]], ["u3", ["v5"]], ["u6", []]]) { as(who); await show("views"); const ids = V.ids(/^kanban\.views\.row\./).map((x) => x.slice(17)); eq(ids.filter((id) => !!V.get(`kanban.views.row.${id}`).props.onPress), can, `จอ ${who}`); for (const id of ids) eq((await S.call({ method: "PATCH", path: `/views/${id}`, body: { name: vrow(id).name }, key: `m${who}${id}` })).status < 400, can.includes(id), `เซิร์ฟเวอร์ ${who} ${id}`); await open.splice(0)[0].unmount(); }
  as("u2"); await show("views"); has(V.text(), "ทุกคนในบอร์ด", "คำ"); has(V.text(), "เฉพาะฉัน", "คำ"); has(V.text(), "เลยกำหนด", "บอกเงื่อนไข"); hasnt(V.text(), "ส่วนตัวของคนอื่น", "ของคนอื่น");
});
await test("เปลี่ยนชื่อ/ลบ/เรียงมุมมอง: ชนกัน = บอก ไม่ทับ · อ่านล้ม = ไม่เขียน · ลบถามก่อน · เรียงเฉพาะในกลุ่มเดียวกัน ส่งเฉพาะกลุ่มนั้น (ผู้แก้ไขเรียงของตัวเองได้) · ล้ม = กลับ", async () => {
  VIEWS(); view("v7", "ส่วนตัวสอง", { view: "table" }, mine("u2")); await show("views"); await V.tap("kanban.views.row.v1"); await V.type("kanban.views.name", "ของฉัน"); await other("u1", "PATCH", "/views/v1", { name: "ของเขา" }); await V.tap("kanban.views.submit"); await settle(100); eq([writes(), vrow("v1").name], [[], "ของเขา"], "ชน"); has(V.text(), "ของเขา", "บอก"); await V.tap("kanban.views.submit"); await settle(100); eq(vrow("v1").name, "ของฉัน", "ครั้งที่สอง"); await V.tap("kanban.views.row.v1"); await V.type("kanban.views.name", "x"); net.asked = []; net.cut = (q) => (/\/views$/.test(q.path) && q.method === "GET" ? E500 : null); await V.tap("kanban.views.submit"); await settle(80); eq([writes(), vrow("v1").name], [[], "ของฉัน"], "อ่านล้ม"); net.cut = null; await V.tap("kanban.views.sheet-dim");
  await V.tap("kanban.views.row.v2"); await V.tap("kanban.views.drop"); eq(writes(), [], "ถาม"); await V.tap("kanban.board-menu.confirm"); await settle(100); eq(vrow("v2"), null, "ลบ"); net.asked = []; await V.tap("kanban.views.sort"); eq([V.has("kanban.views.down.v3"), V.has("kanban.views.up.v4")], [false, false], "ไม่ข้ามกลุ่ม"); await V.tap("kanban.views.up.v7"); await settle(100); eq([sent()[0].body.viewIds, db.T.kanbanBoardView.filter((v) => v.ownerUserId === "u2").sort((a, b) => a.sortOrder - b.sortOrder).map((v) => v.id)], [["v7", "v4"], ["v7", "v4"]], "เฉพาะกลุ่ม"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.views.up.v3"); await settle(120); eq(V.ids(/^kanban\.views\.row\./).slice(0, 2).length, 2, "อยู่ครบ"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); await open.splice(0)[0].unmount();
  net.cut = null; as("u3"); view("v8", "ของปุ๊กสอง", { view: "table" }, mine("u3")); await show("views"); await V.tap("kanban.views.sort"); await V.tap("kanban.views.up.v8"); await settle(100); eq([sent().at(-1).body.viewIds, vrow("v8").sortOrder < vrow("v5").sortOrder], [["v8", "v5"], true], "ผู้แก้ไข");
});
await test("ตั้งค่าบอร์ด: สองหัวข้อพร้อมจำนวน ไปถูกจอ · ผู้แก้ไขเห็นมุมมอง ไม่เห็นแม่แบบ · ลำดับแถวตามแบบ · จำนวนตามของจริงหลังสร้าง/ลบ", async () => {
  TPLS(); VIEWS(); await show("settings"); has(label("kanban.settings.templates"), "แม่แบบการ์ด 3", "แม่แบบ"); has(label("kanban.settings.views"), "มุมมองที่บันทึกไว้ 4", "มุมมอง"); eq(V.ids(/^kanban\.settings\.(labels|fields|templates|views|rules|archive)$/).map((x) => x.slice(16)), ["labels", "fields", "templates", "views", "rules", "archive"], "ลำดับ"); await V.tap("kanban.settings.templates"); await V.tap("kanban.settings.views"); eq(globalThis.__nav.map((x) => x.pathname), ["/kanban/templates/[boardId]", "/kanban/views/[boardId]"], "ทาง"); await open.splice(0)[0].unmount(); as("u3"); await show("settings"); eq([V.has("kanban.settings.templates"), label("kanban.settings.views").includes("4")], [false, true], "ผู้แก้ไข");
});
await test("ภาพรวมทุกบอร์ด: แถวป้ายมุมมองของภาพรวม (เฉพาะที่แอปกรองได้ครบ) · แตะ = กรองตาม · “ทั้งหมด” = ล้าง · ไม่มีมุมมอง = ไม่มีแถว", async () => {
  await show("overview"); eq(V.ids(/overview\.saved/), [], "ไม่มี"); await open.splice(0)[0].unmount(); view("o1", "งานของปุ๊ก", { view: "table", filters: { assignee: "u3" } }, { boardId: null }); view("o2", "ป้ายด่วน", { view: "table", filters: { label: "ด่วน" } }, { boardId: null }); await show("overview"); eq(V.ids(/overview\.saved/), ["kanban.overview.saved.all", "kanban.overview.saved.o1"], "ป้าย"); await V.tap("kanban.overview.saved.o1"); await settle(100); eq([net.asked.filter((q) => q.path === "/overview").at(-1).query.assignee, V.get("kanban.overview.saved.o1").props.accessibilityState.selected], ["u3", true], "กรอง"); await V.tap("kanban.overview.saved.all"); await settle(80); eq(net.asked.filter((q) => q.path === "/overview").at(-1).query.assignee, undefined, "ล้าง");
});

// ═════════ ค. แถบไม่ทับเนื้อหา ═════════
await test("จอการ์ด: แถบข้อความขึ้น = เผื่อท้ายเนื้อหาเท่าความสูงแถบ เลื่อนพ้นได้ · แถบหาย = กลับเท่าเดิม · ข้อความค้างของช่องที่หาย = เลื่อนไปให้เห็นเอง", async () => {
  const pad = () => Object.assign({}, ...[V.get("kanban.card.scroll").props.contentContainerStyle].flat(9).filter(Boolean)).paddingBottom; const k = await card(); const base = pad(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "089"); db.T.kanbanCustomField = db.T.kanbanCustomField.filter((x) => x.id !== "fa"); V.scrolls.length = 0; await V.tap("kanban.field.save"); await settle(150); V.get("kanban.card.error").props.onLayout({ nativeEvent: { layout: { height: 92 } } }); await settle(80); if (pad() < base + 92) throw new Error(`เผื่อ ${pad()} จาก ${base}`); eq(V.scrolls.includes("end"), true, "เลื่อนไปหา"); k.v.closeBar(); await settle(40); eq(pad(), base, "กลับ");
});

// ═════════ ง. กติกาจอ ═════════
await test("ไฟล์ใหม่ของใบนี้: ไม่มี Alert · ไม่มี AI ของเรา · ข้อความไทย/อังกฤษครบ ไม่เหลือไทยในอังกฤษ · ปุ่ม + ซ่อนเมื่อแผ่นเปิด (แท็บเล็ต) · เป้าแตะ ≥ 44", async () => {
  for (const f of [...readdirSync(SRC).map((x) => join(SRC, x)), ...have.map(([, x]) => join(APP, x))].filter((x) => /\.tsx?$/.test(x))) { const s = readFileSync(f, "utf8"); if (/\bAlert\b/.test(s)) throw new Error(`Alert ${f}`); } as("u2", "en"); TPLS(); VIEWS(); const thai = /[ก-๙]/; const names = new Set([...db.T.kanbanCardTemplate.flatMap((x) => [x.name, x.title]), ...db.T.kanbanBoardView.map((x) => x.name)]);
  const clean = (what) => { for (const x of V.text().split("\n")) { let y = x; for (const w of [...names, "ด่วน", "เอกสาร", "งานร้าน ป่าตอง", "รอทำ", "กำลังทำ", "เสร็จแล้ว"]) y = y.split(w).join(""); if (thai.test(y)) throw new Error(`${what}: ${x}`); } }; await show("templates"); clean("แม่แบบ"); await V.tap("kanban.templates.row.t1"); await V.tap("kanban.templates.detail-open"); clean("ฟอร์ม"); await V.tap("kanban.templates.drop"); clean("ลบ"); await open.splice(0)[0].unmount(); await show("views"); clean("มุมมอง"); await V.tap("kanban.views.row.v1"); clean("แก้"); await open.splice(0)[0].unmount();
  globalThis.__wide = true; await show("list"); await V.tap("kanban.list.view.v3"); await settle(60); has(V.get("kanban.list.view-note").text, "web", "อังกฤษ"); await V.tap("kanban.list.narrow"); eq(V.has("kanban.list.add"), false, "ปุ่ม +"); const small = []; for (const id of V.ids(/^kanban\.list\.(f\.|view\.|narrow|save-view|update-view)/)) { const st = Object.assign({}, ...[V.get(id).props.style].flat(9).filter((x) => x && typeof x === "object")); const h = st.height ?? st.minHeight ?? 39 + 2 * (st.paddingVertical ?? 0); if (h < 44) small.push(`${id} ${h}`); } eq(small, [], "เป้าแตะ");
});

const bad = results.filter((r) => !r.ok);
console.log(`${results.length - bad.length}/${results.length} ผ่าน`);
process.exit(bad.length ? 1 : 0);
