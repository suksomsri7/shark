// ข้อสอบตรรกะของใบ K7i: ตามหลัง K3s/K3t (คำเตือนของงานซ้ำ · เตือนไปแล้ว · เหตุที่ตั้งทำซ้ำไม่ได้ · ด่านรุ่นของช่องข้อมูล) · เปิดแบบเว็บสองจุด · ใบเดิมไม่ใช่ใบใหม่
//   จอจริงด้วย React จริง แตะปุ่มจริง → ประตูแอป/คำสั่ง/บริการ/ตัวกวาดตัวจริงบนฐานในหน่วยความจำ
//   🔴 รันสองเซิร์ฟเวอร์: รุ่นบน main (worktree นี้) และรุ่นถัดไป — ข้อที่ต้องมีช่องใหม่ขึ้น "ข้าม" กับรุ่นเดิม ไม่นับว่าผ่าน
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7i-logic.mjs · K5_SRC / K5_APP = สำเนาที่ใส่บั๊กจงใจ (ต้องแดง) · ONLY=<คำในชื่อ>
//   SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json
import { clockBack, clockTo, HOURS } from "./kanban-clock.mjs";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memoryDb, shelfSeed, shelfServer, useDb } from "./kanban-shelf-server.mjs";
import { pace, reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const APP = resolve(process.env.K5_APP ?? join(HERE, "../app/(app)/kanban"));
const MOBILE = join(HERE, "..");
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const S = await shelfServer(SERVER);
const server = (f) => import(pathToFileURL(join(SERVER, "src/lib/modules/kanban", f)).href);
const R = await server("recurrence.ts");
const { sweepDueSoonReminders } = await server("reminders.ts");
/** เซิร์ฟเวอร์รุ่น K3s ขึ้นไป */
const NEW = S.ops.find((o) => o.id === "cards.fields.set").input.safeParse({ value: "x", ifContentVersion: "a" }).success;
globalThis.__DEV__ = false;
globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "บอร์ดงาน" }] };
const CANVAS = 'export const BoardCanvas = (p) => { globalThis.__canvas = p; return p.data.columns.map((c) => createElement(View, { key: c.id, testID: `col.${c.id}` }, c.cards.map((k) => createElement(Pressable, { key: k.id, testID: `card.${k.id}`, onPress: () => p.onOpen(k.id) }, createElement(Text, null, k.title))))); }; const View = make("View"), Pressable = make("Pressable"), Text = make("Text");';
const SCREENS = { fields: "fields/[boardId].tsx", board: "b/[boardId].tsx", list: "list/[boardId].tsx", views: "views/[boardId].tsx", home: "index.tsx", reports: "reports.tsx" };
const H = await reactHost({
  build, src: SRC, mobile: MOBILE, app: APP, swap: { BoardCanvas: CANVAS }, openWeb: true,
  files: ["useCard", "useSettings", "settingsStore", "cardStore", "repeat", "fieldValue", "wire", "gate", "bus", "strings"],
  auth: "export const useAuth = () => globalThis.__me;",
  screens: ["cardSheets.tsx", "CardBody.tsx", ...Object.values(SCREENS).map((f) => `app:${f}`)],
});
const F = H.M, V = H.screen;
const screenOf = (name) => F[`Screen${Object.keys(SCREENS).indexOf(name) + 2}`];

// ───────── ประตู ─────────
/** pre = ก่อนคำขอถึงเซิร์ฟเวอร์ (คนอื่นแทรกระหว่างอ่านกับเขียน) */
const net = { asked: [], /** คำขอที่ยังไม่จบ */ busy: 0, hold: null, pre: null, bare: false, /** แก้คำตอบก่อนถึงแอป */ fix: null,
  /** ส่งคำสั่งเขียนไปแล้วตั้งแต่ตั้ง `cut` ครั้งนี้ */ wrote: false, how: null, get cut() { return this.how; }, set cut(f) { this.how = f; this.wrote = false; } };
let db;
globalThis.fetch = (url, o = {}) => { net.busy++; return answer(url, o).finally(() => net.busy--); };
const answer = async (url, o) => {
  const u = new URL(url);
  if (u.host !== "x") throw new Error(`ออกเน็ต: ${url}`);
  const q = { method: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] };
  net.asked.push(q);
  if (net.pre) await net.pre(q);
  const how = net.cut?.(q);
  if (isWrite(q)) net.wrote = true;
  if (how === "off") throw new TypeError("fetch failed");
  if (how === "twice") await S.call(q); // ชั้นเครือข่ายของเครื่องส่งซ้ำเองด้วยคีย์เดิม แอปเห็นคำตอบเดียวซึ่งเป็นคำตอบเดิม
  const a = how && how !== "lost" && how !== "twice" ? { status: how.status, json: { error: how.error } } : await S.call(q);
  net.fix?.(q, a.json);
  if (net.hold) await net.hold(q);
  if (how === "lost") throw new TypeError("fetch failed");
  if (process.env.DEBUG7) console.log("   ", q.method, q.path, JSON.stringify(q.body ?? ""), a.status, a.status >= 400 ? JSON.stringify(a.json) : "");
  return { ok: a.status < 400, status: a.status, headers: net.bare ? new Headers() : (a.headers ?? new Headers()), json: async () => a.json };
};
const E500 = { status: 500, error: { code: "internal", message_th: "ระบบขัดข้อง ลองใหม่", message_en: "Something went wrong" } };
const E403 = { status: 403, error: { code: "scope_missing", message_th: "ยังไม่มีสิทธิ์", message_en: "No permission" } };
const gate = (match) => { let go; const p = new Promise((ok) => (go = ok)); net.hold = async (q) => { if (match(q)) await p; }; return async () => { net.hold = null; go(); await settle(100); }; };
const isWrite = (q) => q.method !== "GET";
const LOST = (q) => (isWrite(q) ? "lost" : null), OFF = (q) => (isWrite(q) ? "off" : null);
const sent = () => net.asked.filter(isWrite);
const writes = () => sent().map((q) => `${q.method} ${q.path}`);
let n = 0;
/** คนอื่นทำผ่านเซิร์ฟเวอร์จริง */
const other = async (who, method, path, body) => { const was = globalThis.__who; globalThis.__who = who; const a = await S.call({ method, path, body, key: `o${++n}` }); globalThis.__who = was; if (a.status >= 400) throw new Error(`${method} ${path} ${a.status} ${JSON.stringify(a.json)}`); return a.json.data; };

// ───────── ข้อมูล ─────────
const at = (s) => new Date(`${s.length > 10 ? s : `${s}T12:00:00`}+07:00`);
const DAY = 86_400_000, HOUR = 3_600_000;
const bkkDay = (d) => new Date(+d + 7 * HOUR).toISOString().slice(0, 10);
const dayIn = (k) => bkkDay(Date.now() + k * DAY), dueIn = (k, t = "18:00:00") => at(`${dayIn(k)}T${t}`);
const hhmm = (ms) => new Date(ms + 7 * HOUR).toISOString().slice(11, 16);
const FIELDS = [["fa", "เบอร์ลูกค้า", "TEXT", {}], ["fb", "ยอดเงิน", "NUMBER", { unit: "บาท", decimals: 2 }], ["fc", "หมดอายุ", "DATE", {}], ["fd", "ความเร่งด่วน", "SELECT", { choices: ["สูง", "กลาง", "ต่ำ"] }], ["fe", "จ่ายมัดจำแล้ว", "CHECKBOX", {}]];
/** u1 เจ้าของร้าน · u2 ผู้จัดการ/ผู้ดูแล b1 · u3 พนักงาน/ผู้แก้ไข · u6 พนักงาน/ผู้ดู · kid = ใบที่เกิดจากงานซ้ำ k2 · m1 = ใบสะท้อนของ k1 บน b2 */
function seed() {
  const s = shelfSeed(); const staff = s.membership.find((m) => m.userId === "u3").permissions;
  s.user.push({ id: "u6", name: "u6", email: "u6@example.com" });
  s.membership.push({ id: "m-u6", tenantId: "t", userId: "u6", role: "STAFF", unitAccess: ["*"], permissions: staff, user: { id: "u6" } });
  s.kanbanBoardMember.push({ id: "b1u6", boardId: "b1", userId: "u6", role: "VIEWER", tenantId: "t", createdAt: at("2026-01-01") }, { id: "b2u3", boardId: "b2", userId: "u3", role: "EDITOR", tenantId: "t", createdAt: at("2026-01-01") });
  s.membership.forEach((m) => (m.acceptedAt = at("2026-01-01")));
  s.kanbanCard.forEach((c) => Object.assign(c, { reminderMinutesBefore: null, reminderSentAt: null, recurrenceRule: null, recurrenceParentId: null, recurrenceKey: null, createdById: "u1", assigneeUserId: "u3" }));
  const [k1, k2] = s.kanbanCard;
  s.kanbanCard.push({ ...k1, id: "m1", cardNo: 9, boardId: "b2", columnId: "c4", mirrorOfId: "k1", dueAt: null, position: "a9" }, { ...k2, id: "kid", cardNo: 10, recurrenceParentId: "k2", position: "a8" });
  s.kanbanCardAssignee = s.kanbanCard.filter((c) => !c.mirrorOfId).map((c, i) => ({ id: `as${i}`, cardId: c.id, userId: "u3", tenantId: "t", assignedAt: at("2026-01-01"), createdAt: at("2026-01-01") }));
  s.kanbanCustomField = FIELDS.map(([id, name, type, options], i) => ({ id, tenantId: "t", boardId: "b1", name, type, options, showOnCard: i === 0, sortOrder: i, createdAt: at("2026-01-01") }));
  s.kanbanCustomFieldValue = []; s.kanbanCardTemplate = []; s.kanbanBoardView = []; s.kanbanDigestSent = [];
  return s;
}
const view = (id, name, o = {}) => db.T.kanbanBoardView.push({ id, tenantId: "t", systemId: "s1", boardId: "b1", ownerUserId: null, name, scope: "BOARD", config: { view: "table", group: "column", filters: { due: "overdue" } }, sortOrder: db.T.kanbanBoardView.length, createdAt: at("2026-01-01"), updatedAt: at("2026-01-01"), ...o });
const row = (id) => db.T.kanbanCard.find((x) => x.id === id);
const val = (cardId, fieldId) => db.T.kanbanCustomFieldValue.find((x) => x.cardId === cardId && x.fieldId === fieldId) ?? null;
const fld = (id) => db.T.kanbanCustomField.find((x) => x.id === id);

// ───────── ตัวช่วย ─────────
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
const has = (s, part, what) => { if (!String(s ?? "").includes(part)) throw new Error(`${what}: "${String(s).slice(0, 500)}" ไม่มี "${part}"`); };
const hasnt = (s, part, what) => { if (String(s ?? "").includes(part)) throw new Error(`${what}: มี "${part}" ใน "${String(s).slice(0, 300)}"`); };
const results = [], open = [], skipped = [];
let turn = 0, shop = "t0";
const as = (who, lang = "th") => { globalThis.__who = who; globalThis.__lang = lang; globalThis.__me = { user: { id: who, name: who }, tenants: [{ tenantId: shop, role: { u1: "OWNER", u2: "MANAGER" }[who] ?? "STAFF" }], activeTenantId: shop }; };
/** on: "new" = ต้องมีเซิร์ฟเวอร์รุ่นถัดไป · "old" = เฉพาะรุ่นบน main */
async function test(name, fn, on = "both", ms = 60_000) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  if (on === "new" ? !NEW : on === "old" && NEW) { skipped.push(name); console.log(`ข้าม  ${name}`); return; }
  let t; shop = `t${++turn}`; db = memoryDb(seed()); useDb(db); as("u2"); globalThis.__wide = false; Object.assign(net, { asked: [], cut: null, hold: null, pre: null, bare: false }); F.resetGate(); globalThis.__nav = [];
  Object.assign((globalThis.__router ??= {}), { push: (x) => globalThis.__nav.push(x), navigate: (x) => globalThis.__nav.push(x), replace: (x) => globalThis.__nav.push(x), back: () => globalThis.__nav.push("back"), dismissTo: (x) => globalThis.__nav.push(x), canGoBack: () => true });
  try { await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), ms); })]); results.push({ name, ok: true }); console.log(`ok    ${name}`); }
  catch (e) { results.push({ name, ok: false }); console.log(`FAIL  ${name} — ${e.message}`); if (process.env.DEBUG7) console.log(e.stack); }
  finally { clearTimeout(t); clockBack(); pace.scale = 1; net.hold = net.pre = net.cut = net.fix = null; for (const s of open.splice(0)) await s.unmount(); }
}
const wipe = async () => { for (const s of open.splice(0)) await s.unmount(); };
async function show(name, params = {}) { globalThis.__params = { boardId: "b1", sys: "s1", ...params }; const r = await H.show(screenOf(name)); open.push(r); await settle(120); return r; }
/** จอการ์ด + แผ่นทุกแผ่น */
async function card(cardId = "k1") { const o = { v: null }; const Card = () => { o.v = F.useCard({ cardId, sys: "s1", tenantId: shop }); return [F.createElement(F.CardBody, { key: 1, ctl: o.v, wide: false, onClose() {} }), F.createElement(F.CardSheets, { key: 2, ctl: o.v })]; }; const r = await H.show(Card); open.push(r); await settle(80); return { get v() { return o.v; }, get c() { return o.v.data.card; }, f: (id) => o.v.data.card.fields.find((x) => x.id === id) }; }
const cardsIn = (col) => globalThis.__canvas.data.columns.find((c) => c.id === col).cards;
const sheetDue = async () => { await V.tap("kanban.card.due"); if (!V.has("kanban.due.save")) throw new Error("แผ่นไม่เปิด"); };
/** กางแถวเตือน (แตะอยู่แล้ว = ไม่หุบ) */
const unfold = async () => { if (!V.has("kanban.due.remind.none")) await V.tap("kanban.due.remind"); };
const note = () => V.get("kanban.due.remind-note")?.text ?? "", rnote = () => V.get("kanban.due.repeat-note")?.text ?? "";
/** รอบที่ตัวกวาดจริงส่ง (ต้นชั่วโมง) */
const hist = async (id, a, b) => { const o = []; for (let t = Math.ceil(a / HOUR) * HOUR; t <= b; t += HOUR) if (await sweepDueSoonReminders(new Date(t), { cardIds: [id] })) o.push(t); return o; };
const IF = "ถ้ากำหนดส่งนี้ยังไม่เคยเตือน", DIM = "เช้ามืดวันนั้น", SHOP = "ตามเวลาของร้าน", MAY = "อาจไม่มีใบเตือน", WENT = "เตือนไปแล้ว ";

// ═════════ 1. คำเตือนของงานซ้ำ ═════════
await test("1 คำใต้แถวทำซ้ำเทียบกับตัวกวาดจริง: ใบที่เลยเวลาเตือนตั้งแต่เกิด = คำของรุ่นนั้น (เดิม: เช้ามืด · ใหม่: ตามเวลาของร้าน และไม่มีใบเมื่อส่งเช้ากว่านั้น) · ยังไม่เลย = ไม่มีคำ ใบออกตรงตามที่ตั้ง (ไทย/อังกฤษ)", async () => {
  for (const [time, min] of [["18:00", 1440], ["18:00", 2880], ["09:30", 1440], ["08:00", 1440], ["07:30", 1440], ["18:00", 60], ["04:30", 60], ["02:00", 0], ["18:00", 0]]) {
    db = memoryDb(seed()); useDb(db); db.T.kanbanCard = db.T.kanbanCard.filter((c) => c.id === "k1"); const born = +at(`${dayIn(10)}T03:00:00`), what = `${time} ${min}`;
    Object.assign(row("k1"), { dueAt: dueIn(9, `${time}:00`), reminderMinutesBefore: min, recurrenceRule: "FREQ=DAILY" }); eq(await R.sweepRecurringCards(new Date(born), { parentIds: ["k1"] }), 1, "สร้าง");
    const c = db.T.kanbanCard.find((x) => x.recurrenceParentId === "k1"); for (const f of ["completedAt", "reminderSentAt", "mirrorOfId", "assigneeUserId"]) c[f] ??= null; c.status ??= "ACTIVE"; const got = (await hist(c.id, born + 60_000, born + 30 * HOUR)).map(hhmm); const late = min >= 1440 || time === "02:00";
    for (const [lang, dim, shopT, may] of [["th", DIM, SHOP, MAY], ["en", "early that same morning", "at the shop’s hours", "there may be no reminder"]]) { as("u3", lang); await card(); await sheetDue(); const x = rnote(); hasnt(x, "04:00", what);
      if (!late) { hasnt(x, dim, what); hasnt(x, shopT, what); } else if (NEW) { has(x, shopT, what); has(x, "08:00", what); has(x, may, what); hasnt(x, dim, what); } else { has(x, dim, what); hasnt(x, shopT, what); hasnt(x, "08:00", what); } await wipe(); }
    if (!late) eq(got.length, 1, `ออกหนึ่งใบ ${what}`); else eq(got, !NEW ? ["04:00"] : time >= "08:00" ? ["08:00"] : [], `ตัวกวาด ${what}`);
  }
}, "both", 120_000);
await test("1 ในแผ่นจริง: เปลี่ยนเตือนเป็น 1 ชั่วโมง = คำนั้นหาย · กลับเป็น 1 วัน = กลับมา · ไม่มีคำไหนในแอปพูด 04:00", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(10), reminderMinutesBefore: 1440, recurrenceRule: "FREQ=DAILY" }); as("u3"); await card(); await sheetDue(); const w = NEW ? SHOP : DIM; has(rnote(), w, "บอกแม้ไม่กาง"); await unfold(); await V.tap("kanban.due.remind.60"); hasnt(rnote(), w, "หาย"); await V.tap("kanban.due.remind.1440"); has(rnote(), w, "กลับ"); hasnt(readFileSync(join(SRC, "strings.ts"), "utf8"), "04:00", "ข้อความ");
});
await test("1 ใบที่เกิดจากงานซ้ำและรอใบเตือนอยู่: ไม่สัญญา “รอบถัดไป” ซึ่งไม่จริง · บอกว่าออกตามเวลาของร้าน · เลือกเตือนใหม่ในแผ่น = ยังไม่สัญญาเวลา (R3 N5)", async () => {
  clockTo("10:00"); const due = dueIn(0, "23:30:00"); Object.assign(row("kid"), { dueAt: due, reminderMinutesBefore: 2880, recurrenceKey: `k2.${dayIn(0)}`, createdAt: dueIn(0, "03:00:00") }); as("u3"); await card("kid"); await sheetDue(); await unfold(); has(note(), SHOP, "รอเวลาร้าน"); hasnt(note(), "รอบถัดไป", "ไม่สัญญา"); hasnt(note(), IF, "ไม่ต้องเดา"); await V.tap("kanban.due.remind.1440"); hasnt(note(), "รอบถัดไป", "คนแก้: ค่านี้อาจเป็นค่าตอนเกิด"); has(note(), "ออกต้นชั่วโมงถัดไป", "บอกแบบมีเงื่อนไข");
}, "new");

// ═════════ 2. เตือนไปแล้ว ═════════
await test("2 ตัวกวาดจริงส่งแล้ว: แผ่นบอก “เตือนไปแล้ว” พร้อมเวลาจริงแม้ไม่กาง · เปลี่ยนแค่เตือนก่อน = ยังบอกเท่าเดิม และเซิร์ฟเวอร์ไม่ส่งอีกจริง · เลื่อนวัน = จะเตือนแบบไม่มีเงื่อนไข · เลื่อนแล้วบันทึก เปิดใหม่ = ไม่บอกว่าเตือนแล้ว (ไทย/อังกฤษ)", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(1), reminderMinutesBefore: 1440 }); const [when] = await hist("k1", +dueIn(0) - HOUR, +dueIn(0) + HOUR); eq(hhmm(when), "18:00", "ส่งจริง");
  as("u3", "en"); await card(); await sheetDue(); has(note(), "Already reminded", "อังกฤษ"); has(note(), "18:00", "เวลา"); await wipe(); as("u3"); const k = await card(); await sheetDue(); eq(V.has("kanban.due.remind.none"), false, "ยังไม่กาง"); has(note(), WENT, "ไม่กางก็เห็น"); has(note(), "18:00", "เวลาจริง"); hasnt(note(), "จะเตือนราว", "ไม่สัญญา"); hasnt(note(), IF, "ไม่เดา");
  await unfold(); await V.tap("kanban.due.remind.60"); has(note(), WENT, "แค่เตือนก่อน"); hasnt(note(), "จะเตือนราว", "ไม่สัญญา"); await V.tap("kanban.due.save"); await settle(150); eq([row("k1").reminderMinutesBefore, await hist("k1", when + HOUR, +dueIn(1) + 3 * HOUR)], [60, []], "ไม่ส่งอีกจริง"); await sheetDue(); has(note(), WENT, "เปิดใหม่");
  await V.tap("kanban.due.nextWeek"); await unfold(); has(note(), "จะเตือนราว", "เลื่อนวัน"); hasnt(note(), IF, "ไม่มีเงื่อนไข"); hasnt(note(), WENT, "รอบใหม่"); const go = gate((q) => q.method === "GET"); await V.tap("kanban.due.save"); await settle(100); await sheetDue(); hasnt(note(), WENT, "ก่อนโหลดใหม่"); await go(); hasnt(note(), WENT, "หลังโหลดใหม่"); eq((await hist("k1", when + HOUR, Date.parse(k.c.dueAt))).length, 1, "รอบใหม่ส่งจริง");
}, "new");
await test("2 ไม่เตือนแล้วไม่มีคำ · ทำเสร็จแล้วบอกว่าเสร็จ (ไม่ใช่เตือนไปแล้ว) · เอากำหนดส่งออกแล้วตั้งใหม่ = รอบใหม่", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(1), reminderMinutesBefore: 1440, reminderSentAt: new Date(Date.now() - HOUR) }); as("u3"); const k = await card(); await sheetDue(); await unfold(); await V.tap("kanban.due.remind.none"); eq(note(), "", "ไม่เตือน"); await V.tap("kanban.due.clear"); await settle(120); await sheetDue(); await V.tap("kanban.due.tomorrow"); await unfold(); await V.tap("kanban.due.remind.60"); hasnt(note(), WENT, "รอบใหม่"); has(note(), "จะเตือน", "รอบใหม่"); await wipe();
  Object.assign(row("k1"), { dueAt: dueIn(1), reminderMinutesBefore: 1440, reminderSentAt: new Date(Date.now() - HOUR), completedAt: new Date() }); await card(); await sheetDue(); await unfold(); has(note(), "เสร็จแล้ว", "เสร็จ"); hasnt(note(), WENT, "ไม่ปน"); void k;
}, "new");
await test("2 ทุกคำที่บอกเวลาแบบไม่มีเงื่อนไข ตัวกวาดจริงส่งตรงนั้น (เคยเตือน/ไม่เคย × ค่าเดิม × ค่าใหม่ × เวลาเปิดแผ่น × เลื่อนวัน) · “เตือนไปแล้ว” = ไม่มีใบอีกจริง", async () => {
  const DUE = +at("2027-01-15T18:00:00"); let sure = 0, went = 0, cond = 0; const said = (x) => /(\d+ [ก-๙.]+ \d\d:\d\d)/.exec(x)?.[1] ?? null, spoken = (ms) => `${new Date(ms + 7 * HOUR).getUTCDate()} ม.ค. ${hhmm(ms)}`;
  for (const before of [null, 60, 1440]) for (const ran of [true, false]) for (const h of [-60, -47, -30, -20, -5, -1]) for (const [min, move] of [[0, 0], [60, 0], [1440, 0], [2880, 0], [60, 24], [1440, 72]]) {
    db = memoryDb(seed()); useDb(db); db.T.kanbanCard = db.T.kanbanCard.filter((c) => c.id === "k1"); const now = DUE + h * HOUR + 60_000, due = DUE + move * HOUR, what = `${before} ${ran} ${h} → ${min} +${move}`; Object.assign(row("k1"), { dueAt: new Date(DUE), reminderMinutesBefore: before }); if (ran) await hist("k1", DUE - 80 * HOUR, now - 60_000);
    const seen = (await S.call({ method: "GET", path: "/cards/k1" })).json.data; if (seen.reminderSentAt === undefined) throw new Error("ไม่มีช่อง"); const x = F.remindNote(due, min, now, false, "th", DUE, { reminded: seen.reminderSentAt, min: before });
    await S.call({ method: "PATCH", path: "/cards/k1", body: { ...(move ? { dueAt: new Date(due).toISOString() } : {}), reminderMinutesBefore: min }, key: `${Math.random()}` }); const got = await hist("k1", now, due + 30 * HOUR);
    if (x.startsWith(WENT)) { went++; eq(got, [], what); } else if (!x.includes(IF)) { sure++; eq(said(x), got.length ? spoken(got[0]) : null, what); } else { cond++; if (move) throw new Error(`เลื่อนแล้วยังมีเงื่อนไข ${what}`); }
  }
  // จออ่านการ์ดไว้ก่อนรอบเตือน แล้วเปิดแผ่นหลังรอบนั้น: "ยังไม่เตือน" ที่ถืออยู่อาจเก่าแล้ว = มีเงื่อนไข
  has(F.remindNote(DUE, 60, DUE - HOUR / 2, false, "th", DUE, { reminded: null, min: 60 }), IF, "เพิ่งผ่านรอบ"); hasnt(F.remindNote(DUE, 60, DUE - 2 * HOUR, false, "th", DUE, { reminded: null, min: 60 }), IF, "ยังไม่ถึงรอบ");
  if (went < 12 || sure < 80) throw new Error(`น้อยไป ${went} ${sure} ${cond}`);
}, "new", 180_000);
await test("2 เซิร์ฟเวอร์ไม่บอก = พฤติกรรมเดิม: มีเงื่อนไข ไม่มีคำว่าเตือนไปแล้ว", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(1), reminderMinutesBefore: 1440, reminderSentAt: new Date() }); as("u3"); await card(); await sheetDue(); eq(V.has("kanban.due.remind-note"), false, "ไม่กาง = ไม่มีคำ"); await unfold(); has(note(), IF, "มีเงื่อนไข"); hasnt(note(), WENT, "ไม่ชี้ขาด");
}, "old");

// ═════════ 3. ตั้งทำซ้ำไม่ได้ ═════════
await test("3 จอยังไม่รู้ว่าใบนี้เป็นใบลูก/ใบสะท้อน แล้วตั้งทำซ้ำ: บอกเหตุเป็นภาษาคน ไม่ใช่คำทั่วไป · จอรู้ตาม ปุ่มหาย เหตุอยู่ใต้แถว ไม่ส่งซ้ำ (ไทย/อังกฤษ)", async () => {
  for (const [kind, lang, w, why] of [["born", "th", "ถูกสร้างจากงานซ้ำ", "ตั้งทำซ้ำได้ที่ใบนั้น"], ["mirror", "th", "การ์ดสะท้อน", "การ์ดต้นทาง"], ["born", "en", "repeating card", "Set repeat there"], ["mirror", "en", "mirror", "original card"]]) {
    db = memoryDb(seed()); useDb(db); Object.assign(row("k1"), { dueAt: dueIn(5) }); Object.assign(row("k2"), { dueAt: dueIn(5) }); as("u3", lang); net.asked = []; const k = await card(); await sheetDue(); await V.tap("kanban.due.repeat"); await V.tap("kanban.due.repeat.daily"); Object.assign(row("k1"), kind === "born" ? { recurrenceParentId: "k2" } : { mirrorOfId: "k2" }); await V.tap("kanban.due.save"); await settle(200);
    has(k.v.bar?.text, w, `${kind} ${lang}`); for (const g of ["ทำรายการไม่สำเร็จ", "That did not work"]) hasnt(k.v.bar.text, g, "คำทั่วไป"); eq([row("k1").recurrenceRule, writes(), k.v.data.can.repeat, k.c.rule], [null, ["PUT /cards/k1/recurrence"], false, null], "ไม่ลง"); await sheetDue(); has(rnote(), why, "เหตุใต้แถว"); eq(V.get("kanban.due.repeat").type, "View", "กดไม่ได้"); await wipe();
  }
}, "new");
await test("3 รู้อยู่แล้วจากข้อมูลบนจอ = ไม่เสนอปุ่ม ไม่ส่งคำขอ (ใบลูก · ใบสะท้อน)", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(5), recurrenceRule: "FREQ=DAILY" }); Object.assign(row("kid"), { dueAt: dueIn(5) }); as("u3"); for (const id of ["kid", "m1"]) { const k = await card(id); await sheetDue(); eq(V.get("kanban.due.repeat").type, "View", id); k.v.store.setPlan({ rule: "FREQ=WEEKLY;BYDAY=MO" }); await settle(60); eq(writes(), [], id); await wipe(); }
});

// ═════════ 4. ด่านรุ่น ═════════
await test("4 กรอกช่องทุกชนิด: ส่งรุ่นที่เห็น · ครั้งถัดไปใช้รุ่นจากคำตอบ · แตะรัวหลายค่าไม่ชนกันเอง · ไม่มีแถบผิดพลาด", async () => {
  as("u3"); const k = await card(); const v0 = k.f("fd").version; if (!v0) throw new Error("ไม่มีรุ่น"); for (const x of ["สูง", "กลาง", "สูง", "ต่ำ"]) void k.v.store.setField("fd", x).catch(() => {}); await settle(250); eq([val("k1", "fd").valueOption, k.f("fd").value, k.v.bar, sent().length, sent()[0].body.ifContentVersion], ["ต่ำ", "ต่ำ", null, 4, v0], "รัว"); eq(sent().every((q) => !!q.body.ifContentVersion), true, "มีรุ่นทุกครั้ง");
  net.asked = []; for (const [id, x, y] of [["fa", "ก", "ข"], ["fb", 1.5, 2], ["fc", at("2027-05-05T00:00:00").toISOString(), at("2027-05-06T00:00:00").toISOString()], ["fe", true, false]]) { await k.v.store.setField(id, x); await k.v.store.setField(id, y); await settle(30); eq([k.f(id).value, k.v.bar], [y, null], id); } eq(new Set(sent().map((q) => q.body.ifContentVersion)).size, 8, "คนละรุ่น");
}, "new");
await test("4 แผ่นพิมพ์: มีคนกรอกก่อน = ไม่ทับ บอกว่าเขากรอกอะไร ที่พิมพ์ยังอยู่ · กดอีกครั้ง = ใช้ของเรา · จอโหลดของเขาแล้วระหว่างแผ่นเปิดก็ยังบอกก่อน (ไทย/อังกฤษ)", async () => {
  for (const [lang, seen, w] of [["th", false, "มีคนแก้ช่องนี้เป็น “ของคนอื่น” ก่อนหน้านี้"], ["th", true, "“ของคนอื่น”"], ["en", false, "Someone set this field to “ของคนอื่น” first"]]) {
    db = memoryDb(seed()); useDb(db); as("u3", lang); net.asked = []; const k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ของฉัน"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของคนอื่น" }); if (seen) { await k.v.reload(); await settle(60); }
    await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.value("kanban.field.input"), k.f("fa").value], ["ของคนอื่น", "ของฉัน", "ของคนอื่น"], "ไม่ทับ"); has(V.text(), w, "บอก"); hasnt(V.text(), "`", "ไม่มีคำเทคนิค"); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["ของฉัน", false], "ใช้ของเรา"); await wipe();
  }
}, "new");
await test("4 ชนที่ช่องหนึ่ง คำสั่งอื่นที่รอคิวอยู่ยังถูกส่ง (ไม่ใช่เน็ตหลุด)", async () => {
  as("u3"); const k = await card(); await other("u2", "PUT", "/cards/k1/fields/fd", { value: "ต่ำ" }); void k.v.store.setField("fd", "สูง").catch(() => {}); void k.v.store.setField("fa", "ตามมา").catch(() => {}); await settle(250); eq([val("k1", "fd").valueOption, val("k1", "fa")?.valueText, k.f("fa").value], ["ต่ำ", "ตามมา", "ตามมา"], "ผล"); has(k.v.bar?.text, "“ต่ำ”", "แถบ"); hasnt(k.v.bar.text, "2", "ไม่นับใบที่รอคิว");
}, "new");
await test("4 แผ่นพิมพ์ชนแล้วพิมพ์กลับเป็นค่าเดิมก่อนหน้า = ตั้งใจใช้ค่านั้น ไม่ถูกมองว่าไม่ได้แก้", async () => {
  as("u3"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เดิม" }); await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ใหม่"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของเขา" }); await V.tap("kanban.field.save"); await settle(150); await V.type("kanban.field.input", "เดิม"); await V.tap("kanban.field.save"); await settle(150); eq(val("k1", "fa").valueText, "เดิม", "ลงจริง");
}, "new");
await test("4 แผ่นตัวเลือก/ล้างค่า: มีคนแก้ก่อน = ไม่ทับ จอเป็นของเขา แถบบอก · เขาล้างไปแล้ว = บอกว่าถูกล้าง · แตะอีกครั้งลงจริง", async () => {
  as("u3"); await other("u2", "PUT", "/cards/k1/fields/fd", { value: "สูง" }); const k = await card(); await V.tap("kanban.card.field.fd"); await other("u2", "PUT", "/cards/k1/fields/fd", { value: "ต่ำ" }); await V.tap("kanban.field.pick.1"); await settle(200); eq([val("k1", "fd").valueOption, k.f("fd").value], ["ต่ำ", "ต่ำ"], "ไม่ทับ"); has(k.v.bar?.text, "“ต่ำ”", "แถบ"); eq(k.v.bar.bad, true, "ชนิด"); await V.tap("kanban.card.field.fd"); await V.tap("kanban.field.pick.1"); await settle(150); eq(val("k1", "fd").valueOption, "กลาง", "ลงจริง");
  await V.tap("kanban.card.field.fd"); await other("u2", "PUT", "/cards/k1/fields/fd", { value: "สูง" }); await V.tap("kanban.field.clear"); await settle(200); eq([val("k1", "fd").valueOption, k.f("fd").value], ["สูง", "สูง"], "ล้าง = ไม่ทับ"); has(k.v.bar?.text, "“สูง”", "แถบล้าง"); eq(k.v.bar.undo ?? null, null, "ไม่มีย้อนของที่ไม่ได้ล้าง"); await other("u2", "PUT", "/cards/k1/fields/fd", { value: null }); await V.tap("kanban.card.field.fd"); await V.tap("kanban.field.pick.2"); await settle(200); eq(val("k1", "fd"), null, "เขาล้าง"); has(k.v.bar?.text, "มีคนล้างช่องนี้", "คำ");
}, "new");
await test("4 คำตอบหายทั้งสองครั้งแต่ลงไปแล้ว → กดบันทึกอีกครั้ง: สำเร็จ ไม่โทษว่ามีคนแก้ · ไปไม่ถึง = กดอีกครั้งลงจริง", async () => {
  as("u3"); const k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "หนึ่ง"); net.cut = LOST; await V.tap("kanban.field.save"); await settle(120); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["หนึ่ง", true], "ลงแล้วแต่ไม่รู้"); net.cut = null; await V.tap("kanban.field.save"); await settle(150); eq([V.has("kanban.field.input"), val("k1", "fa").valueText, k.f("fa").value, k.v.bar], [false, "หนึ่ง", "หนึ่ง", null], "จบ"); hasnt(V.text(), "มีคน", "ไม่โทษ");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ตาบอด"); net.cut = (q) => (isWrite(q) ? "lost" : net.wrote ? "off" : null); await V.tap("kanban.field.save"); await settle(120); eq(val("k1", "fa").valueText, "ตาบอด", "ลงแล้ว จอโหลดใหม่ไม่ได้"); net.cut = null; await V.tap("kanban.field.save"); await settle(150); eq([V.has("kanban.field.input"), k.f("fa").value], [false, "ตาบอด"], "จบ (จอไม่เคยเห็นของจริง)"); hasnt(V.text(), "มีคน", "ไม่โทษ");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "สอง"); net.cut = OFF; await V.tap("kanban.field.save"); await settle(120); net.cut = null; await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["สอง", false], "ลงจริง");
});
await test("4 ชนแล้วอ่านของล่าสุดไม่ได้: ไม่เขียน ที่พิมพ์อยู่ บอกว่ามีคนแก้ (ไม่มีคำเทคนิค ไทย/อังกฤษ) · กดอีกครั้งก็ยังไม่ทับ จนกว่าจะเห็นของเขา", async () => {
  for (const [lang, w] of [["th", "มีคนแก้"], ["en", "Someone changed"]]) { db = memoryDb(seed()); useDb(db); as("u3", lang); await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ของฉัน"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของเขา" }); net.cut = (q) => (isWrite(q) ? null : "off"); for (let i = 0; i < 2; i++) { await V.tap("kanban.field.save"); await settle(120); eq([val("k1", "fa").valueText, V.value("kanban.field.input")], ["ของเขา", "ของฉัน"], "ไม่ทับ"); has(V.text(), w, "บอก"); hasnt(V.text(), "`", "เทคนิค"); } net.cut = null; await V.tap("kanban.field.save"); await settle(150); has(V.text(), "“ของเขา”", "เห็นของเขา"); eq(val("k1", "fa").valueText, "ของเขา", "ยังไม่ทับ"); await V.tap("kanban.field.save"); await settle(150); eq(val("k1", "fa").valueText, "ของฉัน", "ยืนยันแล้ว"); await wipe(); }
}, "new");
await test("4 ล้างค่าแล้วเปิดกรอกใหม่ก่อนรู้ผล: คำสั่งของเราเองไม่ถูกมองว่าคนอื่นแก้", async () => {
  as("u3"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เดิม" }); const k = await card(); const go = gate((q) => isWrite(q) && q.body?.value === null); await V.tap("kanban.card.field.fa"); await V.tap("kanban.field.clear"); await settle(40); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ใหม่"); await go(); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["ใหม่", false], "ลง"); hasnt(V.text(), "มีคน", "ไม่โทษ"); void k;
});
await test("4 ย้อนการล้างค่า: มีคนกรอกแทรกระหว่างอ่านกับเขียน = ไม่ทับ · กดลองอีกครั้ง = บอกว่ามีคนกรอกใหม่แล้ว", async () => {
  as("u3"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เดิม" }); const k = await card(); k.v.store.clearField("fa"); await settle(100); let once = true; net.pre = async (q) => { if (isWrite(q) && q.body?.value === "เดิม" && once) { once = false; await other("u2", "PUT", "/cards/k1/fields/fa", { value: "แทรก" }); } }; k.v.undo(); await settle(200); eq([val("k1", "fa").valueText, k.f("fa").value], ["แทรก", "แทรก"], "ไม่ทับ"); eq(!!k.v.bar?.bad, true, "บอก"); if (k.v.bar.undo) { k.v.undo(); await settle(150); } has(k.v.bar.text, "มีคนกรอก", "สุดท้าย"); eq(val("k1", "fa").valueText, "แทรก", "ยังอยู่");
}, "new");
await test("4 แก้ตัวเลือกของช่อง: ส่งรุ่นที่เพิ่งอ่าน · มีคนแทรกระหว่างอ่านกับเขียน = ไม่ทับ บอก · กดอีกครั้งรวมของเขาให้ดู · กดอีกครั้งได้ครบทั้งสองคน", async () => {
  await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "สูง\nกลาง\nต่ำ\nไม่รีบ"); let once = true; net.pre = async (q) => { if (q.method === "PATCH" && once) { once = false; await other("u1", "PATCH", "/fields/fd", { options: { choices: ["สูง", "กลาง", "ต่ำ", "ด่วนมาก"] } }); } };
  await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").options.choices, !!sent()[0].body.ifContentVersion, V.has("kanban.fields.submit")], [["สูง", "กลาง", "ต่ำ", "ด่วนมาก"], true, true], "ไม่ทับ"); has(V.text(), "มีคนแก้", "บอก"); for (let i = 0; i < 2 && V.has("kanban.fields.submit"); i++) { await V.tap("kanban.fields.submit"); await settle(200); } eq([fld("fd").options.choices, V.has("kanban.fields.submit")], [["สูง", "กลาง", "ต่ำ", "ด่วนมาก", "ไม่รีบ"], false], "ครบ");
}, "new");
await test("4 แก้ตัวเลือก คำตอบหายแต่ลงแล้ว → กดอีกครั้ง: จบ ไม่โทษว่ามีคนแก้ ไม่ส่งซ้ำ · ไปไม่ถึง = คีย์เดิม ลงจริง", async () => {
  await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "ก\nข"); net.cut = LOST; await V.tap("kanban.fields.submit"); await settle(150); eq([fld("fd").options.choices, V.has("kanban.fields.submit")], [["ก", "ข"], true], "ลงแล้วแต่ไม่รู้"); net.cut = null; net.asked = []; await V.tap("kanban.fields.submit"); await settle(200); eq([writes(), V.has("kanban.fields.submit"), fld("fd").options.choices], [[], false, ["ก", "ข"]], "จบ"); hasnt(V.text(), "มีคนแก้", "ไม่โทษ");
  net.asked = []; await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "ค"); net.cut = (q) => (q.method === "PATCH" ? "off" : q.path === "/boards/b1/fields" && sent().length ? "off" : null); await V.tap("kanban.fields.submit"); await settle(150); net.cut = null; await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").options.choices, new Set(sent().map((q) => q.key)).size], [["ค"], 1], "คีย์เดิม");
});
await test("4 แก้ตัวเลือก คำตอบหาย โหลดใหม่ไม่ได้ แล้วคนอื่นเปลี่ยนกลับ: คีย์เดิมได้ผลเก่า = ไม่จบแบบสำเร็จทั้งที่ฐานไม่ใช่ · กดต่อจนลงจริง", async () => {
  const keep = fld("fd").options; await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "สูง\nกลาง\nต่ำ\nใหม่"); let reads = 0; net.cut = (q) => (isWrite(q) ? "lost" : q.path === "/boards/b1/fields" && ++reads > 1 ? "off" : null); await V.tap("kanban.fields.submit"); await settle(150); eq(fld("fd").options.choices.length, 4, "ลงแล้วแต่ไม่รู้");
  await other("u1", "PATCH", "/fields/fd", { options: keep }); net.cut = null; const before = sent().length; await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").options.choices.length, V.has("kanban.fields.submit"), sent().length > before], [3, true, true], "ไม่อ้างว่าสำเร็จ"); for (let i = 0; i < 2 && V.has("kanban.fields.submit"); i++) { await V.tap("kanban.fields.submit"); await settle(200); } eq([fld("fd").options.choices, V.has("kanban.fields.submit")], [["สูง", "กลาง", "ต่ำ", "ใหม่"], false], "ลงจริง");
});
await test("4 แก้ชื่อช่อง: คนอื่นเปลี่ยนชื่อก่อน = บอกชื่อของเขา ไม่ทับ กดอีกครั้งใช้ของเรา · คนอื่นแก้แค่ตัวเลือก = ชื่อเราลง ของเขาอยู่ครบ", async () => {
  await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "ชื่อฉัน"); await other("u1", "PATCH", "/fields/fd", { name: "ชื่อเขา" }); await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").name, V.value("kanban.fields.name")], ["ชื่อเขา", "ชื่อฉัน"], "ไม่ทับ"); has(V.text(), "“ชื่อเขา”", "บอก"); await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").name, V.has("kanban.fields.submit")], ["ชื่อฉัน", false], "ของเรา");
  await V.tap("kanban.fields.row.fa"); await V.type("kanban.fields.name", "โทร"); await other("u1", "PATCH", "/fields/fa", { showOnCard: false }); await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fa").name, fld("fa").showOnCard, V.has("kanban.fields.submit")], ["โทร", false, false], "ไม่ชน");
});
await test("4 แก้ช่องแต่อ่านของจริงไม่ได้ = ไม่เขียน (รวมแก้แค่ชื่อ) ที่พิมพ์ยังอยู่", async () => {
  await show("fields"); await V.tap("kanban.fields.row.fa"); await V.type("kanban.fields.name", "โทร"); net.cut = (q) => (isWrite(q) ? null : "off"); await V.tap("kanban.fields.submit"); await settle(150); eq([writes(), fld("fa").name, V.value("kanban.fields.name")], [[], "เบอร์ลูกค้า", "โทร"], "ไม่ส่ง");
});
await test("4 เซิร์ฟเวอร์ไม่ส่งรุ่น = ไม่ส่ง ifContentVersion (ช่องเกินจะถูกปฏิเสธ) · กรอกและแก้ช่องได้ตามเดิม", async () => {
  as("u3"); const k = await card(); await k.v.store.setField("fd", "สูง"); await k.v.store.setField("fd", "กลาง"); eq([sent().map((q) => q.body), val("k1", "fd").valueOption], [[{ value: "สูง" }, { value: "กลาง" }], "กลาง"], "กรอก"); await wipe(); as("u2"); net.asked = []; await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "ก"); await V.tap("kanban.fields.submit"); await settle(150); eq([sent().map((q) => q.body), fld("fd").options.choices], [[{ options: { choices: ["ก"] } }], ["ก"]], "แก้ช่อง");
}, "old");

// ═════════ 5. เปิดแบบเว็บ ═════════
const PATH_RE = (() => { const m = /OPEN_PATH_RE = \/(.+)\/;/.exec(readFileSync(join(MOBILE, "app/(app)/index.tsx"), "utf8")); return new RegExp(m[1]); })();
/** พาธที่แตะแล้วไปจริง · หน้านั้นมีจริงในโค้ดเว็บและมีของที่ป้ายบอก โดยไม่ต้องมี ?… */
const opened = (page, comp) => { const x = globalThis.__nav.at(-1); eq([x?.pathname, x?.params?.open], ["/", `/app/sys/s1${page}`], "ไป"); if (!PATH_RE.test(x.params.open)) throw new Error("WebView ไม่รับพาธนี้"); const f = join(ROOT, "src/app/app/sys/[id]", page, "page.tsx"); if (!existsSync(f)) throw new Error(`ไม่มีหน้า ${f}`); has(readFileSync(f, "utf8"), `<${comp}`, "หน้าใช้ชิ้นนี้"); };
const uses = (comp, testid) => has(readFileSync(join(ROOT, `src/components/kanban/${comp}.tsx`), "utf8"), `data-testid="${testid}"`, comp);
await test("5ก ส่งออกรายงาน: เมนู ⋯ ของจอรายงาน → หน้ารายงานบนเว็บที่มีปุ่มส่งออกจริง · บอกตรง ๆ ว่าเปิดแบบเว็บ และเก็บไฟล์ในเบราว์เซอร์ (ไทย/อังกฤษ)", async () => {
  for (const [lang, w, more] of [["th", "เปิดแบบเว็บ · ", "เบราว์เซอร์"], ["en", "Open web version · ", "browser"]]) { as("u1", lang); globalThis.__nav = []; net.asked = []; await show("reports"); await V.tap("kanban.reports.menu"); eq(V.has("kanban.reports.menu.export"), true, "แถว"); has(V.text(), w, "ป้าย"); has(V.text(), more, "ไฟล์"); await V.tap("kanban.reports.menu.export"); opened("/kanban/reports", "ReportsPage"); uses("ReportsPage", "reports-export"); eq([writes(), V.has("kanban.reports.menu.export")], [[], false], "ไม่เรียก op แผ่นปิด"); await wipe(); }
});
await test("5ก ไม่มีสิทธิ์ดูรายงาน (403) หรือยังไม่รู้ = ไม่มีเมนูส่งออก", async () => {
  as("u3"); const go = gate((q) => /^\/reports/.test(q.path)); await show("reports"); eq(V.has("kanban.reports.menu"), false, "ยังไม่รู้"); await go(); eq([V.has("kanban.reports.denied"), V.has("kanban.reports.menu")], [true, false], "ไม่มีสิทธิ์"); await wipe(); as("u1"); shop = `${shop}y`; as("u1"); net.cut = (q) => (/^\/reports/.test(q.path) ? E500 : null); await show("reports"); eq(V.has("kanban.reports.menu"), false, "อ่านไม่ได้");
});
await test("5ข แม่แบบบอร์ด: เมนู ⋯ ของหน้าแรก → หน้ารวมบอร์ดบนเว็บที่มีแถวแม่แบบจริง · เฉพาะคนที่สร้างบอร์ดได้ · ป้ายบอกว่าเปิดแบบเว็บ", async () => {
  as("u1"); await show("home", { sys: "s1", tab: "boards" }); await V.tap("kanban.home.menu"); eq([V.has("kanban.home.menu.templates"), V.has("sys-open-web")], [true, true], "แถว"); has(V.text(), "แม่แบบบอร์ด\nเปิดแบบเว็บ", "ชื่อ + เปิดแบบเว็บ"); await V.tap("kanban.home.menu.templates"); opened("/kanban/boards", "BoardsHome"); uses("TemplatePicker", "template-use"); has(readFileSync(join(ROOT, "src/components/kanban/BoardsHome.tsx"), "utf8"), "<TemplatePicker", "หน้าใช้แถวแม่แบบ"); await wipe();
  for (const who of ["u3", "u6"]) { as(who); await show("home", { sys: "s1", tab: "boards" }); eq(V.has("kanban.boards.create"), false, `${who} สร้างไม่ได้`); await V.tap("kanban.home.menu"); eq([V.has("kanban.home.menu.templates"), V.has("sys-open-web")], [false, true], who); await wipe(); }
});

// ═════════ 6. เปลี่ยนชื่อมุมมอง ═════════
const rename = async (x) => { if (!V.has("kanban.views.name")) await V.tap("kanban.views.row.v1"); if (x !== undefined) await V.type("kanban.views.name", x); await V.tap("kanban.views.submit"); await settle(180); };
const vname = () => db.T.kanbanBoardView.find((v) => v.id === "v1").name;
await test("6 เปลี่ยนชื่อมุมมอง: คำตอบหายแต่ลงแล้ว → กดอีกครั้ง = จบ ไม่ส่งซ้ำ ไม่โทษใคร · คนอื่นเปลี่ยนต่อ = บอกชื่อของเขา ไม่ทับ กดอีกครั้งลงจริง", async () => {
  view("v1", "งานเลยกำหนด"); await show("views"); net.cut = LOST; await rename("ชื่อใหม่"); eq([vname(), V.has("kanban.views.name")], ["ชื่อใหม่", true], "ลงแล้วแต่ไม่รู้"); net.cut = null; net.asked = []; await rename(); eq([writes(), V.has("kanban.views.name")], [[], false], "จบ"); hasnt(V.text(), "มีคนเปลี่ยน", "ไม่โทษ");
  net.cut = LOST; await rename("ของฉัน"); net.cut = null; await other("u1", "PATCH", "/views/v1", { name: "ของเขา" }); await rename(); eq([vname(), V.value("kanban.views.name")], ["ของเขา", "ของฉัน"], "ไม่ทับ"); has(V.text(), "“ของเขา”", "บอก"); await rename(); eq([vname(), V.has("kanban.views.name")], ["ของฉัน", false], "ลงจริง");
});
await test("6 คำตอบหาย โหลดใหม่ไม่ได้ แล้วคนอื่นเปลี่ยนกลับเป็นชื่อเดิม: คีย์เดิมได้ผลเก่า = ห้ามจบแบบสำเร็จทั้งที่ฐานไม่ใช่ · กดอีกครั้งลงจริง", async () => {
  view("v1", "เดิม"); await show("views"); net.cut = (q) => (isWrite(q) ? "lost" : q.path === "/boards/b1" ? "off" : null); await rename("ใหม่"); eq(vname(), "ใหม่", "ลงแล้วแต่ไม่รู้"); await other("u1", "PATCH", "/views/v1", { name: "เดิม" }); net.cut = (q) => (q.path === "/boards/b1" ? "off" : null); await rename(); eq([vname(), V.has("kanban.views.name")], ["เดิม", true], "ไม่อ้างว่าสำเร็จ"); net.cut = null; await rename(); eq([vname(), V.has("kanban.views.name")], ["ใหม่", false], "ลงจริง");
});

await test("6 คำตอบหาย โหลดใหม่ไม่ได้ คนอื่นเปลี่ยนเป็นชื่ออื่น: บอกชื่อเขาแล้วกดอีกครั้งเดียวต้องลงจริง (ไม่ใช้คีย์เก่าที่จะได้ผลเก่า)", async () => {
  const blind = (q) => (q.path === "/boards/b1" ? "off" : null); view("v1", "เดิม"); await show("views"); net.cut = (q) => LOST(q) ?? blind(q); await rename("ใหม่"); await other("u1", "PATCH", "/views/v1", { name: "ของเขา" }); net.cut = blind; await rename(); has(V.text(), "“ของเขา”", "บอก"); await rename(); eq([vname(), V.has("kanban.views.name")], ["ใหม่", false], "ครั้งเดียว");
});

// ═════════ 7. เพิ่มการ์ดธรรมดา ═════════
const again = "การ์ดนี้ถูกเพิ่มไว้แล้ว", addedTo = "เพิ่มการ์ดไว้ท้าย";
const add = async (x) => { if (!V.has("kanban.add.title")) await V.tap("kanban.board.add"); if (x !== undefined) await V.type("kanban.add.title", x); await V.tap("kanban.add.submit"); await settle(200); };
const T = (x) => db.T.kanbanCard.filter((c) => c.title === x);
await test("7 คำตอบหาย การ์ดลงแล้ว กดเพิ่มซ้ำ: ใบเดียว บอกว่าถูกเพิ่มไว้แล้ว (ไม่พูดเรื่องแม่แบบ) · เพิ่มอีกครั้ง = ใบใหม่จริง · หัวคำตอบหายก็ยังรู้ (ไทย/อังกฤษ)", async () => {
  for (const [lang, bare, w, no, tpl] of [["th", false, again, addedTo, "แม่แบบ"], ["en", true, "already added", "Added to the end", "template"]]) { db = memoryDb(seed()); useDb(db); as("u2", lang); net.bare = bare; await show("board"); net.cut = LOST; await add("งานหนึ่ง"); net.cut = null; eq([T("งานหนึ่ง").length, V.value("kanban.add.title")], [1, "งานหนึ่ง"], "ลงแล้วแต่ไม่รู้"); await add(); eq([T("งานหนึ่ง").length, cardsIn("c1").filter((c) => c.title === "งานหนึ่ง").length, V.has("kanban.add.title")], [1, 1, false], "ใบเดียว"); has(V.text(), w, "ความจริง"); hasnt(V.text(), no, "ไม่อ้าง"); const bar = V.text().split("\n").find((x) => x.includes(w)); hasnt(bar, tpl, "คำของแม่แบบ"); await add("งานหนึ่ง"); eq(T("งานหนึ่ง").length, 2, "ใบใหม่"); has(V.text(), no, "เพิ่มจริง"); await wipe(); }
});
await test("7 ใบนั้นถูกเก็บเข้าคลังไปแล้ว: ไม่อ้างว่าเพิ่มแล้ว ไม่มีใบผีบนจอ · คำขอแรกไปไม่ถึง = เพิ่มแล้วจริง ไม่ใช่ถูกเพิ่มไว้แล้ว · จอรายการก็เหมือนกัน", async () => {
  await show("board"); net.cut = LOST; await add("ผี"); net.cut = null; Object.assign(T("ผี")[0], { status: "ARCHIVED", archivedAt: new Date() }); await add(); has(V.text(), again, "ความจริง"); hasnt(V.text(), addedTo, "ไม่อ้าง"); eq(cardsIn("c1").some((c) => c.title === "ผี"), false, "ไม่มีผี");
  const blind = (q) => (q.path === "/boards/b1" ? "off" : null); net.cut = (q) => LOST(q) ?? blind(q); await add("ผีสอง"); Object.assign(T("ผีสอง")[0], { status: "ARCHIVED", archivedAt: new Date() }); net.cut = blind; await add(); net.cut = null; eq(cardsIn("c1").some((c) => c.title === "ผีสอง"), false, "จอไม่เคยเห็นใบนั้น = ไม่วางผี"); has(V.text(), again, "ความจริง");
  net.cut = OFF; await add("ไม่ถึง"); net.cut = null; await add(); eq([T("ไม่ถึง").length, new Set(sent().slice(-2).map((q) => q.key)).size], [1, 1], "คีย์เดิม"); has(V.text(), addedTo, "จริง"); hasnt(V.text(), again, "ไม่ใช่ของเก่า"); await wipe();
  await show("list"); await V.tap("kanban.list.add"); await V.type("kanban.add.title", "จากรายการ"); net.cut = LOST; await V.tap("kanban.add.submit"); await settle(150); net.cut = null; await V.tap("kanban.add.submit"); await settle(200); eq(T("จากรายการ").length, 1, "ใบเดียว"); has(V.text(), again, "จอรายการ");
});

// ═════════ R1 ═════════
const shut = () => V.tap("kanban.field.sheet-dim"), theirs = (x) => `“${x}”`, blame = (k, what) => { hasnt(V.text(), "มีคน", what); hasnt(k.v.bar?.text, "มีคน", what); };
/** คำสั่งลงแต่คำตอบหาย และหลังจากนั้นอ่านอะไรไม่ได้ (อ่านก่อนเขียนของเซิร์ฟเวอร์ที่ไม่ส่งรุ่นยังผ่าน) */
const BLIND = (q) => (isWrite(q) ? "lost" : net.wrote ? "off" : null), DEAD = () => "off";
await test("R1 M1 พิมพ์แล้วบันทึกไม่ได้ ปิดแผ่น · คนอื่นกรอก จอโหลดใหม่ · เปิดแผ่น (ข้อความค้างกลับมา) กดบันทึก: ไม่ทับ บอกว่าเขากรอกอะไร จอเป็นของเขา · กดอีกครั้ง = ใช้ของเรา · ปิดทั้งการ์ดแล้วเปิดใหม่ก็เหมือนกัน (ไทย/อังกฤษ)", async () => {
  for (const [lang, whole] of [["th", false], ["en", true]]) {
    db = memoryDb(seed()); useDb(db); as("u3", lang); let k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ของฉัน"); net.cut = OFF; await V.tap("kanban.field.save"); await settle(120); await shut(); net.cut = null; eq([val("k1", "fa"), V.has("kanban.field.input")], [null, false], "ยังไม่ลง แผ่นปิด");
    if (whole) await wipe(); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของเขา" }); if (whole) k = await card(); else { await k.v.reload(); await settle(80); } eq(k.f("fa").value, "ของเขา", "จอเห็นของเขา");
    await V.tap("kanban.card.field.fa"); eq(V.value("kanban.field.input"), "ของฉัน", "ข้อความค้าง"); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.value("kanban.field.input"), k.f("fa").value], ["ของเขา", "ของฉัน", "ของเขา"], "ไม่ทับ"); has(V.text(), lang === "th" ? "มีคนแก้ช่องนี้เป็น “ของเขา”" : "Someone set this field to “ของเขา” first", "บอก");
    await shut(); await V.tap("kanban.card.field.fa"); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has("kanban.field.input"), k.v.keptField("fa")], ["ของฉัน", false, null], "เห็นของเขาแล้ว ปิดเปิดอีกรอบ = ใช้ของเรา"); await wipe();
  }
});
await test("R1 M1 ข้อความค้างโดยไม่มีใครแก้ = กดครั้งเดียวลง ไม่โทษใคร · ช่องตัวเลขก็ไม่ทับ", async () => {
  as("u3"); const k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ของฉัน"); net.cut = OFF; await V.tap("kanban.field.save"); await settle(120); await shut(); net.cut = null; await k.v.reload(); await settle(60); await V.tap("kanban.card.field.fa"); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa")?.valueText, V.has("kanban.field.input")], ["ของฉัน", false], "ลง"); blame(k, "ไม่โทษ");
  await V.tap("kanban.card.field.fb"); await V.type("kanban.field.input", "12"); net.cut = OFF; await V.tap("kanban.field.save"); await settle(120); await shut(); net.cut = null; await other("u2", "PUT", "/cards/k1/fields/fb", { value: 99 }); await k.v.reload(); await settle(80); await V.tap("kanban.card.field.fb"); await V.tap("kanban.field.save"); await settle(150); eq([Number(val("k1", "fb").valueNumber), k.f("fb").value], [99, 99], "ตัวเลขไม่ทับ"); has(V.text(), "มีคนแก้ช่องนี้เป็น", "บอก");
});
await test("R1 M1 ชื่อการ์ดที่พิมพ์ค้าง: คนอื่นเปลี่ยนชื่อ จอโหลดใหม่ แล้วแตะแก้ต่อ = ไม่ทับ บอกว่ามีคนแก้ ข้อความยังอยู่ · แตะอีกครั้งลงจริง · รายละเอียดเดิมถามก่อนอยู่แล้ว", async () => {
  const typed = async (x) => { if (!V.has("kanban.card.title-input")) await V.tap("kanban.card.title"); if (x) await V.type("kanban.card.title-input", x); V.get("kanban.card.title-input").props.onBlur(); await settle(180); };
  as("u3"); const k = await card(); net.cut = OFF; await typed("ชื่อฉัน"); net.cut = null; await other("u2", "PATCH", "/cards/k1", { title: "ชื่อเขา" }); await k.v.reload(); await settle(80); eq([k.c.title, k.v.data.unsent.title?.text], ["ชื่อเขา", "ชื่อฉัน"], "ค้าง"); await typed(); eq([row("k1").title, k.v.data.unsent.title?.text], ["ชื่อเขา", "ชื่อฉัน"], "ไม่ทับ"); has(k.v.bar?.text, "มีคนแก้การ์ดนี้ก่อน", "บอก"); await typed(); eq([row("k1").title, k.v.data.unsent.title], ["ชื่อฉัน", null], "ลงจริง");
  net.cut = LOST; await typed("ชื่อสอง"); net.cut = null; eq(row("k1").title, "ชื่อสอง", "ลงแล้วแต่ไม่รู้"); await k.v.reload(); await settle(80); if (k.v.data.unsent.title) { await typed("ชื่อสาม"); eq([row("k1").title, k.v.data.unsent.title], ["ชื่อสาม", null], "ของเราเอง ไม่ถูกมองว่าคนอื่นแก้"); } else throw new Error("ไม่ค้าง");
});
await test("R1 M2 ใบลูกรอใบเตือน: บอกว่าถ้ากำหนดส่งก่อนร้านเปิดอาจไม่มีใบเตือน ตรงกับตัวกวาดจริง (07:30 ไม่ออก · 18:00 ออก 08:00) · เลยกำหนดส่งแล้ว = ไม่พูดถึงใบเตือน (ไทย/อังกฤษ)", async () => {
  const kid = (d, time) => { db = memoryDb(seed()); useDb(db); Object.assign(row("kid"), { dueAt: dueIn(d, `${time}:00`), reminderMinutesBefore: 1440, recurrenceKey: `k2.${dayIn(d)}`, createdAt: dueIn(d, "03:00:00") }); };
  for (const [lang, shopT, may] of [["th", SHOP, MAY], ["en", "at the shop’s hours", "there may be no reminder"]]) for (const [time, want] of [["07:30", []], ["18:00", ["08:00"]]]) { clockTo("05:00"); kid(0, time); as("u3", lang); await card("kid"); await sheetDue(); await unfold(); has(note(), shopT, time); has(note(), may, time); has(note(), "08:00", time); eq((await hist("kid", Date.now(), Date.now() + 40 * HOUR)).map(hhmm), want, `ตัวกวาด ${time}`); await wipe(); }
  for (const [hour, d, time] of [["11:30", 0, "07:30"], ["19:30", 0, "18:00"], ["11:30", -1, "07:30"], ["11:30", -3, "18:00"]]) { clockTo(hour); kid(d, time); if (d) db.T.kanbanActivity = []; as("u3"); await card("kid"); await sheetDue(); await unfold(); eq(note(), "", `เลยแล้ว ${d} ${time}`); if (d < -1) { await V.tap("kanban.due.remind.2880"); hasnt(note(), "จะเตือน", "เลยเกินวัน: ตัวกวาดข้าม"); await V.tap("kanban.due.save"); await settle(120); eq(await hist("kid", Date.now(), Date.now() + 40 * HOUR), [], "ไม่ออกจริง"); } await wipe(); }
}, "new");
await test("R1 L1 คำตอบหายและโหลดไม่ได้ แล้วเลือก/พิมพ์ค่าอื่น: ของเราเอง = ลงเลย ไม่โทษคนอื่น · พิมพ์กลับเป็นค่าก่อนหน้า = ลงจริง ไม่ปิดเฉย ๆ", async () => {
  as("u3"); const k = await card(); await V.tap("kanban.card.field.fd"); net.cut = BLIND; await V.tap("kanban.field.pick.0"); await settle(120); eq(val("k1", "fd").valueOption, "สูง", "ลงแล้วแต่ไม่รู้"); net.cut = null; await V.tap("kanban.card.field.fd"); await V.tap("kanban.field.pick.1"); await settle(200); eq([val("k1", "fd").valueOption, k.f("fd").value], ["กลาง", "กลาง"], "เลือกใหม่"); blame(k, "ไม่โทษ");
  await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เดิม" }); await k.v.reload(); await settle(60); await V.tap("kanban.card.field.fa"); for (const [cut, x] of [[BLIND, "หนึ่ง"], [LOST, "สอง"]]) { await V.type("kanban.field.input", x); net.cut = cut; await V.tap("kanban.field.save"); await settle(150); net.cut = null; } await V.type("kanban.field.input", "เดิม"); await V.tap("kanban.field.save"); await settle(200); eq([val("k1", "fa").valueText, k.f("fa").value, V.has("kanban.field.input")], ["เดิม", "เดิม", false], "พิมพ์กลับ"); blame(k, "ไม่โทษ");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "สาม"); net.cut = BLIND; await V.tap("kanban.field.save"); await settle(150); net.cut = null; eq([val("k1", "fa").valueText, k.f("fa").value], ["สาม", "เดิม"], "จอยังเป็นค่าเดิม"); await V.type("kanban.field.input", "เดิม"); await V.tap("kanban.field.save"); await settle(200); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["เดิม", false], "จอเป็นค่านั้นอยู่แล้วก็ต้องส่ง"); blame(k, "ไม่โทษ");
});
await test("R1 L1 ไม่หลวมเกิน: ครั้งก่อนของเราไม่รู้ผล แต่ที่อยู่บนเซิร์ฟเวอร์เป็นของคนอื่น = ยังบอก ไม่ทับ · ครั้งที่ไปไม่ถึง แล้วคนอื่นกรอกค่าเดียวกันภายหลัง = ของเขา", async () => {
  as("u3"); const k = await card(); net.cut = BLIND; await k.v.store.setField("fd", "สูง").catch(() => {}); await settle(80); net.cut = null; await other("u2", "PUT", "/cards/k1/fields/fd", { value: "ต่ำ" }); await V.tap("kanban.card.field.fd"); await V.tap("kanban.field.pick.1"); await settle(200); eq([val("k1", "fd").valueOption, k.f("fd").value], ["ต่ำ", "ต่ำ"], "ไม่ทับ"); has(k.v.bar?.text, theirs("ต่ำ"), "บอก");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "เหมือนกัน"); net.cut = OFF; await V.tap("kanban.field.save"); await settle(150); net.cut = null; await k.v.reload(); await settle(60); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เหมือนกัน" }); await V.type("kanban.field.input", "ของฉัน"); await V.tap("kanban.field.save"); await settle(200); if (NEW) { eq(val("k1", "fa").valueText, "เหมือนกัน", "ไม่ทับ"); has(V.text(), theirs("เหมือนกัน"), "บอก"); }
});
await test("R1 คนอื่นตั้งค่าเดียวกับเราไปก่อน = ได้ตามที่ต้องการแล้ว จบ ไม่บอกว่ามีคนแก้ (ค่าช่องบนการ์ด · ตัวเลือกของช่อง)", async () => {
  as("u3"); const k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ตรงกัน"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ตรงกัน" }); await V.tap("kanban.field.save"); await settle(200); eq([val("k1", "fa").valueText, k.f("fa").value, V.has("kanban.field.input")], ["ตรงกัน", "ตรงกัน", false], "จบ"); blame(k, "ไม่บอก"); await wipe();
  as("u2"); await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "ก\nข"); await other("u1", "PATCH", "/fields/fd", { options: { choices: ["ก", "ข"] } }); net.asked = []; await V.tap("kanban.fields.submit"); await settle(200); eq([writes(), V.has("kanban.fields.submit"), fld("fd").options.choices], [[], false, ["ก", "ข"]], "ตัวเลือก"); hasnt(V.text(), "มีคน", "ไม่บอก");
});
await test("R1 L1 คำสั่งกลางคิวล้ม (500): คำสั่งถัดไปของเราไม่ชนกับคำสั่งก่อนหน้าของเราเอง", async () => {
  as("u3"); const k = await card(); net.cut = (q) => (isWrite(q) && q.body?.value === "กลาง" ? E500 : null); for (const x of ["สูง", "กลาง", "ต่ำ"]) void k.v.store.setField("fd", x).catch(() => {}); await settle(300); eq([val("k1", "fd").valueOption, k.f("fd").value], ["ต่ำ", "ต่ำ"], "ลงจริง"); hasnt(k.v.bar?.text, "มีคน", "ไม่โทษ");
});
await test("R1 L1 ชื่อและตัวเลือกของช่อง: คำตอบหายและโหลดไม่ได้ แล้วเปลี่ยนใจเป็นค่าอื่น/กลับเป็นค่าเดิม = ลงเลย ไม่โทษคนอื่น · ของที่คนอื่นแก้พร้อมกันยังอยู่ · ชื่อมุมมองก็เหมือนกัน", async () => {
  let first = true; const cut = (q) => { if (isWrite(q)) { first = false; return "lost"; } return first ? null : "off"; };
  await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "หนึ่ง"); net.cut = cut; await V.tap("kanban.fields.submit"); await settle(150); eq(fld("fd").name, "หนึ่ง", "ลงแล้วแต่ไม่รู้"); net.cut = null; await V.type("kanban.fields.name", "สอง"); await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").name, V.has("kanban.fields.submit")], ["สอง", false], "ชื่อ"); hasnt(V.text(), "มีคน", "ไม่โทษ");
  first = true; await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "สาม"); net.cut = cut; await V.tap("kanban.fields.submit"); await settle(150); net.cut = null; await other("u1", "PATCH", "/fields/fd", { options: { choices: ["สูง", "กลาง", "ต่ำ", "ของเขา"] } }); await V.type("kanban.fields.name", "สอง"); await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").name, fld("fd").options.choices.length, V.has("kanban.fields.submit")], ["สอง", 4, false], "กลับเป็นชื่อเดิม ตัวเลือกของเขาอยู่");
  first = true; await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "ก"); net.cut = cut; await V.tap("kanban.fields.submit"); await settle(150); net.cut = null; await V.type("kanban.fields.choices", "ข"); await V.tap("kanban.fields.submit"); await settle(200); eq([fld("fd").options.choices, V.has("kanban.fields.submit")], [["ข"], false], "ตัวเลือก"); hasnt(V.text(), "มีคน", "ไม่โทษ"); await wipe();
  view("v1", "งานเลยกำหนด"); await show("views"); first = true; net.cut = (q) => (isWrite(q) ? "lost" : q.path === "/boards/b1" ? "off" : null); await rename("หนึ่ง"); net.cut = null; await rename("สอง"); eq([vname(), V.has("kanban.views.name")], ["สอง", false], "มุมมอง"); hasnt(V.text(), "มีคน", "ไม่โทษ");
});
await test("R1 L2 คำในแผ่นไม่สัญญาว่าจะเตือนอีกเฉพาะเมื่อเลื่อนกำหนดส่ง: เตือนไปแล้ว คนใหม่ได้ใบโดยไม่เลื่อนวันจริง (ตัวกวาดจริง) · เลื่อนวัน = เตือนตามกำหนดใหม่จริง (ไทย/อังกฤษ)", async () => {
  clockTo("19:30"); const asg = (u) => ({ id: `z${u}`, cardId: "k1", userId: u, tenantId: "t", assignedAt: at("2026-01-01"), createdAt: at("2026-01-01") }); db.T.kanbanCardAssignee = db.T.kanbanCardAssignee.filter((a) => a.cardId !== "k1"); Object.assign(row("k1"), { assigneeUserId: null, createdById: "u1", dueAt: dueIn(1), reminderMinutesBefore: 1440 }); eq((await hist("k1", +dueIn(0) - HOUR, +dueIn(0) + HOUR)).map(hhmm), ["18:00"], "ใบแรกถึงผู้สร้าง");
  for (const [lang, no, yes] of [["th", "จะเตือนอีก", "ถ้าเลื่อนกำหนดส่ง จะเตือนตามกำหนดใหม่"], ["en", "only when", "If you move the due date, the reminder follows the new date"]]) { as("u2", lang); await card(); await sheetDue(); await unfold(); hasnt(note(), no, lang); has(note(), yes, lang); await wipe(); }
  db.T.kanbanCardAssignee.push(asg("u3")); row("k1").assigneeUserId = "u3"; if (NEW) eq((await hist("k1", Date.now(), Date.now() + 3 * HOUR)).length, 1, "คนใหม่ได้ใบโดยไม่เลื่อนวัน"); await other("u1", "PATCH", "/cards/k1", { dueAt: dueIn(4).toISOString() }); eq((await hist("k1", Date.now(), +dueIn(4))).map((x) => [bkkDay(x), hhmm(x)]), [[dayIn(3), "18:00"]], "ตามกำหนดใหม่");
  for (const s of ["จะเตือนอีกเมื่อเลื่อนกำหนดส่ง", "only when the due date changes"]) hasnt(readFileSync(join(SRC, "strings.ts"), "utf8"), s, "ไม่เหลือในแอป");
});
await test("R1 L3 คำตอบหาย จอโหลดเห็นของเรา แล้วคนอื่นแก้ต่อ → กดซ้ำ: ไม่ปิดแบบสำเร็จ บอกและแสดงค่าจริง · กดอีกครั้งลงจริง · ยังเป็นของเรา = จบ ไม่เขียนซ้ำเป็นอย่างอื่น · อ่านไม่ได้ = ไม่อ้างว่าสำเร็จ", async () => {
  as("u3"); const k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "หนึ่ง"); net.cut = LOST; await V.tap("kanban.field.save"); await settle(150); net.cut = null; eq([k.f("fa").value, V.has("kanban.field.input")], ["หนึ่ง", true], "จอเห็นของเรา แผ่นค้าง"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของเขา" }); await V.tap("kanban.field.save"); await settle(200); eq([val("k1", "fa").valueText, V.value("kanban.field.input"), k.f("fa").value], ["ของเขา", "หนึ่ง", "ของเขา"], "ไม่ทับ จอเป็นค่าจริง"); has(V.text(), theirs("ของเขา"), "บอก"); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["หนึ่ง", false], "ลงจริง");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "สอง"); net.cut = LOST; await V.tap("kanban.field.save"); await settle(150); net.cut = DEAD; await V.tap("kanban.field.save"); await settle(120); eq(V.has("kanban.field.input"), true, "ต่อไม่ได้ = ยังไม่จบ"); net.cut = null; await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has("kanban.field.input"), k.f("fa").value], ["สอง", false, "สอง"], "จบ"); blame(k, "ไม่โทษ");
});
await test("R1 เลือกเตือนก่อนในแผ่นหลังเวลาเตือนที่เก็บอยู่เพิ่งผ่าน: มีเงื่อนไข (คิดจากค่าที่เซิร์ฟเวอร์เก็บ ไม่ใช่ที่เพิ่งเลือก) · ก่อนรอบนั้น = ไม่มีเงื่อนไข", async () => {
  for (const [hour, want] of [["11:30", false], ["19:30", true]]) for (const pick of [0, 60]) { clockTo(hour); db = memoryDb(seed()); useDb(db); Object.assign(row("k1"), { dueAt: dueIn(1), reminderMinutesBefore: 1440 }); as("u3"); await card(); await sheetDue(); await unfold(); await V.tap(`kanban.due.remind.${pick}`); eq(note().includes(IF), want, `${hour} ${pick}`); await wipe(); }
}, "new");
await test("R1 เลื่อนวันพร้อมเปลี่ยนเตือนก่อน/วันเริ่ม: “เตือนไปแล้ว” หายทันทีที่บันทึก ก่อนโหลดใหม่ · แค่เลื่อนวันในแผ่นโดยไม่กางแถว = ไม่มีคำใต้แถว", async () => {
  for (const how of ["remind", "start"]) { clockTo("19:30"); db = memoryDb(seed()); useDb(db); Object.assign(row("k1"), { dueAt: dueIn(1), reminderMinutesBefore: 1440, reminderSentAt: dueIn(0) }); as("u3"); await card(); await sheetDue(); has(note(), WENT, "ก่อน"); await V.tap("kanban.due.nextWeek"); eq(V.has("kanban.due.remind-note"), false, "ไม่กาง = ไม่มีคำ"); if (how === "remind") { await unfold(); await V.tap("kanban.due.remind.60"); } else { await V.tap("kanban.due.start"); await V.tap(V.ids(/^kanban\.due\.start\.day-/)[0]); }
    const go = gate((q) => q.method === "GET"); await V.tap("kanban.due.save"); await settle(100); eq(sent().at(-1).path, "/cards/k1", "คำขอเดียว"); await sheetDue(); eq(V.has("kanban.due.remind-note"), false, `${how} ก่อนโหลดใหม่`); await go(); await wipe(); }
}, "new");
await test("R1 409 เหตุอื่น (รุ่นของช่องยังเท่าเดิม) = คำของเซิร์ฟเวอร์ ไม่โทษว่ามีคนแก้ช่อง · ข้อความยาวของคนอื่นถูกตัด", async () => {
  as("u3"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของเดิม" }); const k = await card(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ของฉัน"); net.cut = (q) => (isWrite(q) ? { status: 409, error: { code: "state_conflict", message_th: "การ์ดกำลังถูกย้าย ลองใหม่", message_en: "Card is moving" } } : null); await V.tap("kanban.field.save"); await settle(150); has(V.text(), "การ์ดกำลังถูกย้าย", "เหตุจริง"); blame(k, "ไม่โทษ"); net.cut = null;
  const long = "ยาว".repeat(120); await other("u2", "PUT", "/cards/k1/fields/fa", { value: long }); await V.tap("kanban.field.save"); await settle(150); const line = V.get("kanban.board-menu.error").text; has(line, `“${long.slice(0, 60)}…”`, "ตัด"); if (line.length > 200) throw new Error(`ยาว ${line.length}`);
}, "new");
await test("R1 ย้อนการล้างกำลังส่งอยู่ แล้วเปิดกรอก: รุ่นหลังย้อนเป็นของเราเอง ไม่โทษใคร · คำสั่งที่จบแล้วไม่ค้างเป็นรุ่นเก่า (คนอื่นแก้ จอเห็นแล้ว เลือกใหม่ = ลงครั้งเดียว)", async () => {
  as("u3"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เดิม" }); const k = await card(); k.v.store.clearField("fa"); await settle(120); const go = gate((q) => isWrite(q) && q.body?.value === "เดิม"); k.v.undo(); await settle(80); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ใหม่"); await go(); await V.tap("kanban.field.save"); await settle(200); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["ใหม่", false], "ลงครั้งเดียว"); blame(k, "ไม่โทษ");
  for (const id of ["fd", "fa"]) { const [a, b, c] = id === "fd" ? ["สูง", "ต่ำ", "กลาง"] : ["ก", "ข", "ค"]; if (id === "fd") await k.v.store.setField(id, a); else { k.v.store.clearField(id); await settle(80); k.v.undo(); } await settle(150); await other("u2", "PUT", `/cards/k1/fields/${id}`, { value: b }); await k.v.reload(); await settle(80); eq(k.f(id).value, b, "เห็นแล้ว"); await k.v.store.setField(id, c).catch(() => {}); await settle(150); eq([val("k1", id).valueOption ?? val("k1", id).valueText, k.f(id).value], [c, c], `${id} ลงครั้งเดียว`); hasnt(k.v.bar?.text, "มีคน", id); }
});
await test("R1 ร้านหลายระบบบอร์ดงาน: “แม่แบบบอร์ด” เปิดระบบที่สร้างบอร์ดได้ ไม่ใช่ระบบแรก", async () => {
  const was = globalThis.__api; globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "หน้าร้าน" }, { code: "KANBAN", href: "/app/sys/s2", label: "คลังของ" }] };
  try { as("u1"); net.fix = (q, j) => { if (q.method === "GET" && q.path === "/boards") j.viewerCan = { ...(j.viewerCan ?? {}), createBoard: q.sys === "s2" }; }; await show("home", { sys: undefined, tab: "boards" }); await V.tap("kanban.home.menu"); has(V.text(), "แม่แบบบอร์ด · คลังของ", "ชื่อระบบ"); await V.tap("kanban.home.menu.templates"); eq(globalThis.__nav.at(-1)?.params?.open, "/app/sys/s2/kanban/boards", "ระบบที่สร้างได้"); } finally { globalThis.__api = was; }
});
await test("R1 จดงานจากหน้าแรก คำตอบหายแล้วกดซ้ำ: ใบเดียว บอกว่าถูกจดไว้แล้ว ไม่อ้างว่าเพิ่งเก็บ · จดอีกครั้ง = ใบใหม่จริง · ไปไม่ถึง = เก็บแล้วจริง · ทั้งลงบอร์ดและงานเข้า · ใบเดิมถูกเก็บเข้าคลังแล้ว = ไม่วางแถวผี (ไทย/อังกฤษ)", async () => {
  const jot = async (x) => { if (!V.has("kanban.quick.title")) await V.tap("kanban.home.add"); if (x !== undefined) await V.type("kanban.quick.title", x); await V.tap("kanban.quick.save"); await settle(220); };
  const toBoard = async () => { await V.tap("kanban.home.add"); await V.tap("kanban.quick.place"); await settle(80); await V.tap("kanban.place.board.b1"); await settle(100); await V.tap("kanban.place.column.0"); };
  for (const [lang, w, no] of [["th", "งานนี้ถูกจดไว้แล้ว", "เก็บไว้ที่ “"], ["en", "already saved", "Saved in “"]]) {
    db = memoryDb(seed()); useDb(db); as("u2", lang); await show("home", { sys: "s1", tab: "tasks" }); await toBoard(); net.bare = lang === "en"; net.cut = LOST; await jot("งานหนึ่ง"); net.cut = null; eq([T("งานหนึ่ง").length, V.value("kanban.quick.title")], [1, "งานหนึ่ง"], "ลงแล้วแต่ไม่รู้"); await jot(); eq([T("งานหนึ่ง").length, V.has("kanban.quick.title")], [1, false], "ใบเดียว"); has(V.text(), w, "ความจริง"); hasnt(V.text(), no, "ไม่อ้าง"); await jot("งานหนึ่ง"); eq(T("งานหนึ่ง").length, 2, "ใบใหม่"); has(V.text(), no, "เก็บจริง"); hasnt(V.text(), w, "ไม่ใช่ของเก่า"); net.bare = false;
    net.cut = OFF; await jot("ไม่ถึง"); net.cut = null; await jot(); eq(T("ไม่ถึง").length, 1, "ลงครั้งเดียว"); has(V.text(), no, "จริง"); hasnt(V.text(), w, "ไม่ใช่ของเก่า");
    const blind = (q) => (q.method === "GET" ? "off" : null); net.cut = (q) => LOST(q) ?? blind(q); await jot("ผี"); Object.assign(T("ผี")[0], { status: "ARCHIVED", archivedAt: new Date() }); net.cut = blind; await jot(); has(V.text(), w, "ความจริง"); eq(V.text().split("\n").filter((x) => x === "ผี").length, 0, "ไม่มีผี"); net.cut = null; await wipe();
  }
  as("u2"); db.T.kanbanInboxItem ??= []; const I = (x) => db.T.kanbanInboxItem.filter((c) => c.title === x); shop = `${shop}i`; as("u2"); await show("home", { sys: "s1", tab: "inbox" }); net.cut = LOST; await jot("จดเข้า"); net.cut = null; eq(I("จดเข้า").length, 1, "ลงแล้ว"); I("จดเข้า")[0].status ??= "OPEN"; await jot(); eq([I("จดเข้า").length, V.has("kanban.quick.title")], [1, false], "รายการเดียว"); has(V.text(), "งานเข้า 1\n", "รายการมาจากของจริง"); has(V.text(), "งานนี้ถูกจดไว้แล้ว", "งานเข้า"); hasnt(V.text(), "จดไว้ในงานเข้าแล้ว", "ไม่อ้าง"); await jot("จดเข้า"); eq(I("จดเข้า").length, 2, "ใหม่จริง"); has(V.text(), "จดไว้ในงานเข้าแล้ว", "จริง");
});

// ═════════ R2: การ์ดงานบุคคลเป็นแม่แบบไม่ได้ (K3v) ═════════
const HR = "การ์ดนี้มาจากงานบุคคล จึงบันทึกเป็นเทมเพลตไม่ได้", HR_EN = "Cards that come from HR records cannot be saved as a template";
const E409HR = { status: 409, error: { code: "state_conflict", message_th: HR, message_en: `${HR_EN}. Nothing was saved.` } };
const menuUp = async () => { await V.tap("kanban.card.menu"); return V.has("kanban.menu.template"); };
const askTpl = async (name) => { eq(await menuUp(), true, "แถวในเมนู"); await V.tap("kanban.menu.template"); if (name) await V.type("kanban.board-menu.name", name); };
const bare = (q, j) => { if (/^\/cards\/[^/]+(\/|$)/.test(q.path) && j.data?.viewerCan) delete j.data.viewerCan.saveAsTemplate; };
const noBlame = () => { for (const x of ["มีคนแก้", "ก่อนหน้านี้", "changed", "Someone"]) hasnt(V.text(), x, "ไม่โทษใคร"); };
/** แถบแจ้งผิดพลาดของจอการ์ด (นอกแผ่น) บอกคำนี้ ครั้งเดียวบนจอ */
const onBar = (x) => { eq([V.has("kanban.card.error"), V.text().split(x).length - 1], [true, 1], "แถบ"); };
const tpls = () => db.T.kanbanCardTemplate.length;
/** ใบที่มาจากงานบุคคลทุกแบบที่เซิร์ฟเวอร์ตัดสิน: ต้นทางสี่ชนิด · ลูกงานซ้ำ · สำเนา */
const HRS = [["k1", () => (row("k1").sourceKey = "hrleave:l1")], ["k1", () => (row("k1").sourceKey = "hrlife:e1")], ["k1", () => (row("k1").sourceKey = "hrtask:t1")], ["k1", () => (row("k1").sourceKey = "approval:gone")], ["kid", () => (row("k2").sourceKey = "hrlife:e1")], ["k1", () => { row("k2").sourceKey = "hrleave:l1"; db.T.kanbanActivity.push({ id: "dup", tenantId: "t", boardId: "b1", cardId: "k1", type: "CARD_CREATED", data: { duplicatedFromCardId: "k2" }, createdAt: at("2026-01-01") }); }]];
await test("R2-1 เซิร์ฟเวอร์บอกว่าบันทึกเป็นแม่แบบไม่ได้: ไม่มีแถวในเมนู และเปิดแผ่นทางอื่นก็ไม่ได้ · ตรงกับคำตอบจริงของคำสั่ง · แถวอื่นอยู่ครบ จอไม่บอกเหตุเอง · การ์ดทั่วไปยังมี", async () => {
  for (const who of ["u1", "u2"]) for (const [id, make] of HRS) {
    db = memoryDb(seed()); useDb(db); make(); as(who); const k = await card(id); eq(k.c.viewer?.saveAsTemplate, false, `ช่องของเซิร์ฟเวอร์ ${id}`); eq(await menuUp(), false, `${who} ${make}`); eq([V.has("kanban.menu.move"), V.has("kanban.menu.copy"), V.has("kanban.menu.archive")], [true, true, true], "แถวอื่น"); for (const x of ["บุคคล", "HR", "เทมเพลต"]) hasnt(V.text(), x, "ไม่บอกเหตุเอง");
    k.v.openSheet("template"); await settle(40); eq(V.has("kanban.board-menu.name"), false, "ทางอื่น"); await k.v.store.saveTemplate("x", "z"); eq(sent().length, 0, "ไม่ส่ง");
    const a = await S.call({ method: "POST", path: `/cards/${id}/card-templates`, body: { name: "x" }, key: `hr${++n}` }); eq([a.status, a.json.error?.message_th], [409, HR], "คำสั่งจริง"); await wipe();
  }
  db = memoryDb(seed()); useDb(db); row("k1").title = "ลาพักร้อน: สมชาย"; as("u2"); const k = await card(); eq(k.c.viewer?.saveAsTemplate, true, "การ์ดทั่วไป"); await askTpl("ปกติ"); await V.tap("kanban.board-menu.save"); await settle(120); eq([tpls(), V.has("kanban.board-menu.name")], [1, false], "บันทึกได้");
}, "new");
await test("R2-2 เซิร์ฟเวอร์ไม่ส่งช่อง = เหมือนเดิม: แถวยังอยู่ บันทึกได้ · คำสั่งตอบ 409 = คำของเซิร์ฟเวอร์ในแผ่น แผ่นค้าง ชื่อที่พิมพ์อยู่ ไม่โทษว่ามีคนแก้ ไม่ส่งซ้ำเอง (ไทย/อังกฤษ) · ปิดแผ่นแล้วแถวยังอยู่", async () => {
  net.fix = bare; { const k = await card(); eq(k.c.viewer && "saveAsTemplate" in k.c.viewer, false, "ไม่มีช่อง"); await askTpl("ชุดหนึ่ง"); await V.tap("kanban.board-menu.save"); await settle(120); eq([tpls(), V.has("kanban.board-menu.name")], [1, false], "ลง"); has(V.text(), "บันทึกแม่แบบ “ชุดหนึ่ง” แล้ว", "แถบ"); await wipe(); }
  for (const [lang, want] of [["th", HR], ["en", HR_EN]]) {
    db = memoryDb(seed()); useDb(db); as("u2", lang); net.asked = []; row("k1").sourceKey = "hrlife:e1"; await card(); net.cut = NEW ? null : (q) => (isWrite(q) ? E409HR : null); await askTpl("ชุดสอง"); await V.tap("kanban.board-menu.save"); await settle(250);
    eq([V.get("kanban.board-menu.error").text.includes(want), V.value("kanban.board-menu.name"), writes(), tpls()], [true, "ชุดสอง", ["POST /cards/k1/card-templates"], 0], `ในแผ่น ${lang}`); noBlame(); eq(V.has("kanban.card.error"), false, "ไม่มีแถบซ้อน"); await V.tap("kanban.save-template.sheet-dim"); net.cut = null; eq(await menuUp(), true, "ไม่เดาเอง"); await wipe();
  }
});
await test("R2-3 เปิดการ์ดไว้ตอนที่ยังบันทึกได้ แล้วกลายเป็นไม่ได้: กดบันทึก = คำของเซิร์ฟเวอร์ยังอ่านได้หลังจอโหลดใหม่ (แผ่นปิดเพราะทำไม่ได้แล้ว คำย้ายไปอยู่บนแถบ) · คำขอเดียว · แถวหาย (ไทย/อังกฤษ)", async () => {
  for (const [lang, want] of [["th", HR], ["en", HR_EN]]) {
    db = memoryDb(seed()); useDb(db); as("u2", lang); net.asked = []; const k = await card(); await askTpl("ชุดสาม"); row("k1").sourceKey = "hrleave:l1"; await V.tap("kanban.board-menu.save"); await settle(250);
    eq([V.has("kanban.board-menu.name"), writes(), tpls()], [false, ["POST /cards/k1/card-templates"], 0], `แผ่นปิด ${lang}`); onBar(want); eq(k.v.bar.long, true, "คำอังกฤษยาวเกินสามบรรทัดที่จอ 360"); noBlame(); hasnt(V.text(), lang === "th" ? "บันทึกแม่แบบ “" : "Saved the template", "ไม่อ้างว่าสำเร็จ"); eq(await menuUp(), false, "แถวหาย"); await wipe();
  }
}, "new");
await test("R2-4 โหลดใหม่ไม่ได้หลัง 409 = คำอยู่ในแผ่นต่อ แล้วขึ้นแถบเมื่อโหลดได้ · ผู้ใช้อ่านแล้วปิดแผ่นเอง = ไม่บอกซ้ำ · ปิดแผ่นก่อนคำตอบมา = แถบบอกครั้งเดียว · จอโหลดเจอเองโดยไม่ได้กด = แผ่นปิดเฉย ๆ ไม่มีคำ", async () => {
  const start = async () => { db = memoryDb(seed()); useDb(db); as("u2"); const k = await card(); await askTpl("ชุดสี่"); row("k1").sourceKey = "hrtask:t1"; return k; };
  const DEAF = (q) => (q.method === "GET" ? "off" : null);
  let k = await start(); net.cut = DEAF; await V.tap("kanban.board-menu.save"); await settle(200); eq([V.get("kanban.board-menu.error").text, V.value("kanban.board-menu.name")], [HR, "ชุดสี่"], "ในแผ่น"); net.cut = null; await k.v.reload(); await settle(80); eq(V.has("kanban.board-menu.name"), false, "ปิด"); onBar(HR); await wipe();
  k = await start(); const go = gate((q) => q.method === "GET"); await V.tap("kanban.board-menu.save"); await settle(100); eq(V.get("kanban.board-menu.error").text, HR, "อ่านแล้ว"); await V.tap("kanban.save-template.sheet-dim"); await go(); eq(V.has("kanban.card.error"), false, "ไม่บอกซ้ำ"); eq(await menuUp(), false, "แถวหาย"); await wipe();
  k = await start(); const late = gate(isWrite); await V.tap("kanban.board-menu.save"); await settle(60); await V.tap("kanban.save-template.sheet-dim"); await late(); await settle(150); onBar(HR); await wipe();
  k = await start(); await k.v.reload(); await settle(80); eq([V.has("kanban.board-menu.name"), V.has("kanban.card.error")], [false, false], "เงียบ"); hasnt(V.text(), "บุคคล", "ไม่เดาเหตุ"); await wipe();
  db = memoryDb(seed()); useDb(db); as("u2"); k = await card(); await askTpl("ชุดห้า"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.board-menu.save"); await settle(200); has(V.get("kanban.board-menu.error").text, "ระบบขัดข้อง", "ล้มเพราะเหตุอื่น"); net.cut = null; row("k1").sourceKey = "hrtask:t1"; await k.v.reload(); await settle(80); eq([V.has("kanban.board-menu.name"), V.has("kanban.card.error")], [false, false], "เหตุเก่าที่จบแล้วไม่ถูกยกมาบอก");
}, "new");

// ═════════ R3: ข้อพบผู้ตรวจรอบ 2 ═════════
/** เซิร์ฟเวอร์ที่ไม่ส่งรุ่นของอะไรเลย */
const UNV = (_, j) => { const walk = (x) => { if (!x || typeof x !== "object" || x instanceof Date) return; delete x.contentVersion; Object.values(x).forEach(walk); }; walk(j); };
const VERS = [["ส่งรุ่น", null], ["ไม่ส่งรุ่น", UNV]];
const TI = "kanban.card.title-input", CLASH = "มีคนแก้การ์ดนี้ก่อน";
const titleOpen = async (x) => { if (!V.has(TI)) await V.tap("kanban.card.title"); if (x !== undefined) await V.type(TI, x); };
const titleDone = async (ms = 180) => { V.get(TI).props.onBlur(); await settle(ms); };
const titled = async (x) => { await titleOpen(x); await titleDone(); };
/** คำสั่งเขียนค้างจนกว่าจะปล่อย (แล้วล้ม/สำเร็จตาม net.cut) */
const stall = () => { let go; const p = new Promise((ok) => (go = ok)); net.pre = async (q) => { if (isWrite(q)) await p; }; return async (ms = 250) => { go(); await settle(ms); net.pre = null; }; };
const F500 = (q) => (isWrite(q) ? E500 : null), D500 = (q) => (isWrite(q) ? E500 : net.wrote ? "off" : null);
const HOWS = [["เน็ตหลุด", OFF], ["คำตอบหาย", LOST], ["คำตอบหาย โหลดไม่ได้", BLIND], ["500", F500], ["500 โหลดไม่ได้", D500]];
const fresh = (fix = null, who = "u3") => { db = memoryDb(seed()); useDb(db); shop = `t${++turn}`; as(who); Object.assign(net, { asked: [], cut: null, pre: null, hold: null, fix }); };
await test("R3 N1 ชื่อการ์ด: ครั้งแรกค้าง แตะแก้ต่อ ครั้งแรกล้ม (เน็ตหลุด · คำตอบหาย · 500 · โหลดใหม่ได้/ไม่ได้) → แตะออก = ลงจริง ไม่โทษใคร ไม่มีข้อความค้าง · เซิร์ฟเวอร์ส่งรุ่นและไม่ส่งรุ่น", async () => {
  for (const [ver, fix] of VERS) for (const [name, how] of HOWS) {
    const what = `${ver} ${name}`; fresh(fix); const k = await card(); const go = stall(); net.cut = how; await titleOpen("หนึ่ง"); await titleDone(60); await titleOpen("สอง"); await go(); eq(row("k1").title === "หนึ่ง", how === LOST || how === BLIND, `ครั้งแรก ${what}`); eq(V.value(TI), "สอง", "ช่องยังอยู่"); net.cut = null; net.asked = []; await titleDone(); eq([row("k1").title, k.c.title, k.v.data.unsent.title], ["สอง", "สอง", null], what); blame(k, what); if (!sent().length) throw new Error(`ไม่ส่ง ${what}`); await wipe();
  }
});
await test("R3 N1 สองครั้งต่อคิวกัน เน็ตหลุดทั้งคู่ (ครั้งหลังไม่ได้ส่ง): ข้อความล่าสุดค้างไว้ แตะแก้ต่อแล้วออก = ลง ไม่โทษใคร · แก้จากข้อความค้างซ้ำอีกครั้งก็ลง", async () => {
  for (const [ver, fix] of VERS) { fresh(fix); const k = await card(); const go = stall(); net.cut = OFF; await titleOpen("หนึ่ง"); await titleDone(60); await titleOpen("สอง"); await titleDone(60); await go(); eq([row("k1").title === "สอง", k.v.data.unsent.title?.text], [false, "สอง"], `ค้าง ${ver}`); net.cut = null; await V.tap("kanban.card.title-unsaved"); eq(V.value(TI), "สอง", "ข้อความค้าง"); await titleDone(); eq([row("k1").title, k.v.data.unsent.title], ["สอง", null], ver); blame(k, ver); await wipe(); }
  for (const [ver, fix] of VERS) { fresh(fix); const k = await card(); const go = stall(); net.cut = OFF; await titleOpen("หนึ่ง"); await titleDone(60); await titleOpen("สอง"); await titleDone(60); await titleOpen("สาม"); await go(); net.cut = null; await titleDone(); eq([row("k1").title, k.v.data.unsent.title], ["สาม", null], `พิมพ์ครั้งที่สามค้างอยู่ตอนล้ม ${ver}`); blame(k, ver); await wipe(); }
});
await test("R3 N1 ยังไม่ทับของคนอื่นจริง: ครั้งแรกล้มแล้วคนอื่นตั้งชื่อ (จอโหลดแล้ว/ยังไม่โหลด) = บอกก่อน ข้อความยังอยู่ · แตะอีกครั้งใช้ของเรา", async () => {
  for (const [ver, fix] of VERS) for (const [name, how] of HOWS) for (const loaded of [true, false]) {
    const what = `${ver} ${name} ${loaded ? "โหลดแล้ว" : "ยังไม่โหลด"}`; fresh(fix); const k = await card(); const go = stall(); net.cut = how; await titleOpen("หนึ่ง"); await titleDone(60); await titleOpen("สอง"); await go(); net.cut = null; await other("u2", "PATCH", "/cards/k1", { title: "ของเขา" }); if (loaded) { await k.v.reload(); await settle(80); }
    await titleDone(); eq([row("k1").title, k.c.title, k.v.data.unsent.title?.text], ["ของเขา", "ของเขา", "สอง"], `ไม่ทับ ${what}`); has(k.v.bar?.text, CLASH, what); await titled(); eq([row("k1").title, k.v.data.unsent.title], ["สอง", null], `ใช้ของเรา ${what}`); await wipe();
  }
}, "both", 120_000);
await test("R3 N1 คำตอบหาย แล้วคนอื่นแก้รายละเอียดด้วย: รุ่นเปลี่ยนเพราะเขาจริง = ยังบอก ไม่ทับรายละเอียดของเขา", async () => {
  fresh(); const k = await card(); net.cut = BLIND; await titled("หนึ่ง"); net.cut = null; await other("u2", "PATCH", "/cards/k1", { description: "ของเขา" }); await titled("สอง"); has(k.v.bar?.text, CLASH, "บอก"); eq([row("k1").title, k.c.text, k.v.data.unsent.title?.text], ["หนึ่ง", "ของเขา", "สอง"], "ไม่ทับ"); await titled(); eq([row("k1").title, k.c.text], ["สอง", "ของเขา"], "ลง");
});
await test("R3 V5 V6 N6 ชื่อที่เคยส่งไม่ถูกจำว่าเป็นของเราเกินจริง: 500 · ไม่ได้ส่ง · ไปไม่ถึงแล้วโหลดเห็นของจริง · บันทึกครั้งถัดไปสำเร็จ — แล้วคนอื่นตั้งเป็นคำเดียวกัน = ของเขา ไม่ทับ", async () => {
  for (const [ver, fix] of VERS) {
    const end = async (k, x, what) => { await other("u2", "PATCH", "/cards/k1", { title: x }); await k.v.reload(); await settle(80); await titleOpen("สาม"); await titleDone(); eq([row("k1").title, k.v.data.unsent.title?.text], [x, "สาม"], `${what} ${ver}`); has(k.v.bar?.text, CLASH, what); await wipe(); };
    fresh(fix); let k = await card(); net.cut = D500; await titled("หนึ่ง"); net.cut = null; await end(k, "หนึ่ง", "500");
    fresh(fix); k = await card(); const go = stall(); net.cut = (q) => "off"; await titleOpen("หนึ่ง"); await titleDone(60); await titled("สอง"); await go(); net.cut = null; await end(k, "สอง", "ไม่ได้ส่ง");
    fresh(fix); k = await card(); net.cut = OFF; await titled("หนึ่ง"); net.cut = null; await k.v.reload(); await settle(80); await end(k, "หนึ่ง", "ไปไม่ถึง โหลดแล้ว");
    fresh(fix); k = await card(); net.cut = LOST; await titled("หนึ่ง"); net.cut = null; await k.v.reload(); await settle(60); await titled("สอง"); eq(row("k1").title, "สอง", "ครั้งถัดไป"); await titleOpen("สาม"); await end(k, "หนึ่ง", "สำเร็จแล้ว");
    fresh(fix); k = await card(); const first = k.c.title; net.cut = LOST; await titled("หนึ่ง"); net.cut = null; await k.v.reload(); await settle(60); k.v.store.discard("title"); await settle(20); eq(k.c.title, "หนึ่ง", "ลงแล้ว จอเห็นแล้ว"); await titleOpen("สาม"); await end(k, first, "เขาตั้งกลับเป็นชื่อก่อนหน้า");
  }
});
await test("R3 N1 ชื่อการ์ดลงแล้วแต่คำตอบหายและโหลดไม่ได้ แล้วแก้รายละเอียด: รุ่นที่เปลี่ยนเป็นของเราเอง = รายละเอียดลง ไม่โทษใคร จอเห็นชื่อจริง", async () => {
  fresh(); const k = await card(); net.cut = BLIND; await titled("หนึ่ง"); net.cut = null; eq(k.c.title === "หนึ่ง", false, "จอยังไม่รู้"); k.v.store.describe("ของฉัน"); await settle(200); has(row("k1").description, "ของฉัน", "ลง"); eq([k.c.title, k.c.text, k.v.data.unsent.detail], ["หนึ่ง", "ของฉัน", null], "จอ"); blame(k, "ไม่โทษ");
});
await test("R3 N2 เซิร์ฟเวอร์ไม่ส่งรุ่น: คนอื่นแก้โดยจอยังไม่โหลด = อ่านก่อนเขียน ไม่ทับ บอกของเขา · กดอีกครั้งใช้ของเรา (ค่าช่องพิมพ์ใหม่ · ข้อความค้าง · ช่องตัวเลข · ชื่อการ์ด) · ไม่มีใครแก้ = กดครั้งเดียวลง", async () => {
  const I = "kanban.field.input", SAVE = async () => { await V.tap("kanban.field.save"); await settle(170); };
  for (const [id, mine, his, get] of [["fa", "ของฉัน", "ของเขา", () => val("k1", "fa")?.valueText], ["fb", "12", 99, () => Number(val("k1", "fb")?.valueNumber)]]) for (const kept of [false, true]) {
    const what = `${id} ${kept}`; fresh(UNV); const k = await card(); await V.tap(`kanban.card.field.${id}`); await V.type(I, mine); if (kept) { net.cut = OFF; await SAVE(); await shut(); net.cut = null; } await other("u2", "PUT", `/cards/k1/fields/${id}`, { value: his }); if (kept) await V.tap(`kanban.card.field.${id}`);
    net.asked = []; await SAVE(); eq([get(), V.value(I), writes()], [his, mine, []], `ไม่ทับ ${what}`); has(V.text(), "มีคนแก้ช่องนี้เป็น", what); await SAVE(); eq([String(get()), V.has(I)], [mine, false], `ของเรา ${what}`); blame(k, what); eq(sent().every((q) => !("ifContentVersion" in q.body)), true, "ไม่ส่งรุ่น"); await wipe();
  }
  fresh(UNV); let k = await card(); await V.tap("kanban.card.field.fa"); await V.type(I, "ก"); await SAVE(); eq([val("k1", "fa").valueText, V.has(I)], ["ก", false], "ครั้งเดียว"); await titled("ชื่อก"); eq(row("k1").title, "ชื่อก", "ครั้งเดียว"); await titleOpen("ชื่อข"); await other("u2", "PATCH", "/cards/k1", { title: "ชื่อเขา" }); net.asked = []; await titleDone(); eq([row("k1").title, writes(), k.v.data.unsent.title?.text, k.c.title], ["ชื่อเขา", [], "ชื่อข", "ชื่อเขา"], "ชื่อไม่ทับ"); has(k.v.bar?.text, CLASH, "ชื่อ"); await titled(); eq(row("k1").title, "ชื่อข", "ชื่อของเรา");
  await titleOpen("ตรงกัน"); await other("u2", "PATCH", "/cards/k1", { title: "ตรงกัน" }); net.asked = []; await titleDone(); eq([writes(), row("k1").title, k.c.title, k.v.data.unsent.title], [[], "ตรงกัน", "ตรงกัน", null], "ตั้งตรงกันพอดี = จบ");
});
await test("R3 N2 V3 เซิร์ฟเวอร์ไม่ส่งรุ่นและอ่านของจริงไม่ได้ = ไม่เขียน ข้อความยังอยู่ กดซ้ำก็ยังไม่เขียน · อ่านได้แล้วค่อยลง (ค่าช่อง · ชื่อการ์ด)", async () => {
  fresh(UNV); const k = await card(), NOREAD = (q) => (isWrite(q) ? null : "off"); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ของฉัน"); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "ของเขา" }); net.asked = []; net.cut = NOREAD; for (let i = 0; i < 2; i++) { await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.value("kanban.field.input"), writes()], ["ของเขา", "ของฉัน", []], "ช่องไม่เขียน"); } net.cut = null; await V.tap("kanban.field.save"); await settle(150); has(V.text(), theirs("ของเขา"), "บอก"); await V.tap("kanban.field.save"); await settle(150); eq(val("k1", "fa").valueText, "ของฉัน", "ลง");
  await titleOpen("ชื่อฉัน"); net.asked = []; net.cut = NOREAD; await titleDone(); eq([writes(), k.v.data.unsent.title?.text], [[], "ชื่อฉัน"], "ชื่อไม่เขียน"); await titled(); eq([writes(), k.v.data.unsent.title?.text], [[], "ชื่อฉัน"], "ชื่อไม่เขียน ครั้งสอง"); net.cut = null; await titled(); eq([row("k1").title, k.v.data.unsent.title], ["ชื่อฉัน", null], "ชื่อลง"); blame(k, "ไม่โทษ");
});
await test("R3 N2 เซิร์ฟเวอร์ที่ส่งรุ่น: ด่านรุ่นเดิม ไม่มีคำขออ่านเพิ่มก่อนเขียน (ชื่อการ์ด · ค่าช่องเมื่อช่องมีรุ่น)", async () => {
  as("u3"); await card(); await titleOpen("ชื่อใหม่"); net.asked = []; await titleDone(); eq([net.asked[0].method, net.asked[0].path, !!net.asked[0].body.ifContentVersion], ["PATCH", "/cards/k1", true], "ชื่อ"); if (NEW) { await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ก"); net.asked = []; await V.tap("kanban.field.save"); await settle(120); eq([net.asked[0].method, !!net.asked[0].body.ifContentVersion], ["PUT", true], "ช่อง"); }
  await wipe(); fresh(UNV); await card(); await V.tap("kanban.card.field.fd"); net.asked = []; await V.tap("kanban.field.pick.0"); await settle(120); eq([net.asked[0].method, val("k1", "fd").valueOption], ["PUT", "สูง"], "ไม่มีรุ่น แตะเลือก: ไม่อ่านเพิ่ม");
});
await test("R3 N3 บันทึกช่องค้างอยู่ ปิดแผ่น เปิดใหม่ กดบันทึกซ้ำ: รอผลครั้งแรก แผ่นไม่ปิดก่อน ไม่ส่งซ้ำ · ครั้งแรกล้ม = แผ่นค้าง ข้อความอยู่ ปิดแล้วเปิดก็ยังอยู่ กดอีกครั้งลง · ครั้งแรกสำเร็จ = แผ่นปิด ไม่มีข้อความค้าง", async () => {
  const I = "kanban.field.input", again = async (x) => { await V.tap("kanban.field.save"); await settle(60); await shut(); await settle(40); eq(V.has(I), false, "ปิดแผ่น"); await V.tap("kanban.card.field.fa"); if (x) await V.type(I, x); await V.tap("kanban.field.save"); await settle(60); };
  for (const [ver, fix] of VERS) for (const [name, how] of [...HOWS, ["สำเร็จ", null]]) {
    const what = `${ver} ${name}`; fresh(fix); const k = await card(); const go = stall(); net.cut = how; await V.tap("kanban.card.field.fa"); await V.type(I, "ยาวๆ"); await again(); eq(V.has(I), true, `ยังไม่รู้ผล แผ่นต้องค้าง ${what}`); await go(); if (!how) { eq([val("k1", "fa").valueText, V.has(I), k.v.keptField("fa"), sent().length], ["ยาวๆ", false, null, 1], what); await wipe(); continue; }
    eq([V.value(I), !!V.get("kanban.board-menu.error"), new Set(sent().map((q) => q.key)).size], ["ยาวๆ", true, 1], `ล้ม ${what}`); await shut(); eq(k.v.keptField("fa")?.text, "ยาวๆ", `แถวบนการ์ด ${what}`); net.cut = null; await V.tap("kanban.card.field.fa"); eq(V.value(I), "ยาวๆ", what); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, V.has(I), k.v.keptField("fa")], ["ยาวๆ", false, null], `ลง ${what}`); blame(k, what); await wipe();
  }
  for (const [ver, fix] of VERS) { // เปลี่ยนใจพิมพ์อย่างอื่นขณะครั้งแรกค้าง: ครั้งแรกของเราเองลง ไม่ถูกมองว่าคนอื่นแก้ · ครั้งหลังล้ม = ข้อความครั้งหลังไม่ถูกครั้งแรกล้างทิ้ง
    fresh(fix); let k = await card(); let go = stall(); await V.tap("kanban.card.field.fa"); await V.type(I, "แรก"); await again("หลัง"); await go(); eq([val("k1", "fa").valueText, V.has(I), k.v.keptField("fa")], ["หลัง", false, null], `ลงทั้งคู่ ${ver}`); blame(k, ver); await wipe();
    fresh(fix); k = await card(); go = stall(); await V.tap("kanban.card.field.fa"); await V.type(I, "แรก"); await V.tap("kanban.field.save"); await settle(60); await shut(); await go(); eq([val("k1", "fa").valueText, k.v.keptField("fa")], ["แรก", null], `ปิดแผ่นก่อนรู้ผลแล้วสำเร็จ = ไม่มีข้อความค้าง ${ver}`); await wipe();
    fresh(fix); k = await card(); go = stall(); net.cut = (q) => (isWrite(q) && q.body.value === "หลัง" ? E500 : null); await V.tap("kanban.card.field.fa"); await V.type(I, "แรก"); await again("หลัง"); await shut(); await go(); eq([val("k1", "fa").valueText, k.v.keptField("fa")?.text], ["แรก", "หลัง"], `ข้อความครั้งหลังอยู่ ${ver}`); net.cut = null; await V.tap("kanban.card.field.fa"); await V.tap("kanban.field.save"); await settle(150); eq([val("k1", "fa").valueText, k.v.keptField("fa")], ["หลัง", null], `ลง ${ver}`); blame(k, ver); await wipe();
  }
}, "both", 120_000);
/** ใบลูกจริงจากตัวกวาดงานซ้ำ ส่งวันนี้ */
const bornKid = async (time, min) => { fresh(); db.T.kanbanCard = db.T.kanbanCard.filter((c) => c.id === "k1"); Object.assign(row("k1"), { dueAt: dueIn(-1, `${time}:00`), reminderMinutesBefore: min, recurrenceRule: "FREQ=DAILY", reminderSentAt: new Date() }); eq(await R.sweepRecurringCards(dueIn(0, "03:00:00"), { parentIds: ["k1"] }), 1, "สร้าง"); const c = db.T.kanbanCard.find((x) => x.recurrenceParentId === "k1"); for (const f of ["completedAt", "reminderSentAt", "mirrorOfId", "assigneeUserId"]) c[f] ??= null; c.status ??= "ACTIVE"; return c; };
const round = async (id) => (await hist(id, Date.now(), Date.now() + 20 * HOUR)).map(hhmm);
await test("R3 N5 ใบลูกที่คนแก้การเตือน (หรือเวลาส่ง) แล้วแก้กลับช่วงเช้ามืด: ไม่สัญญา “ราว 06:00” เพราะตัวกวาดจริงรอเวลาร้าน 08:00 · แก้แล้วไม่ได้แก้กลับ = คำเดียวกันยังจริง (ออกต้นชั่วโมงถัดไป) · เลยกำหนดส่งแล้ว = ไม่มีคำ (ไทย/อังกฤษ)", async () => {
  for (const [lang, no, shopT, soon] of [["th", "ราว", SHOP, "ออกต้นชั่วโมงถัดไป"], ["en", "around", "at the shop’s hours", "at the next full hour"]]) {
    clockTo("05:00"); let c = await bornKid("18:00", 1440); await other("u1", "PATCH", `/cards/${c.id}`, { reminderMinutesBefore: 2880 }); as("u3", lang); await card(c.id); await sheetDue(); await unfold(); await V.tap("kanban.due.remind.1440"); hasnt(note(), no, "แก้กลับ"); has(note(), shopT, "แก้กลับ"); has(note(), soon, "แก้กลับ"); await V.tap("kanban.due.save"); await settle(150); eq([c.reminderMinutesBefore, await round(c.id)], [1440, ["08:00"]], "ตัวกวาดรอเวลาร้าน"); await wipe();
    c = await bornKid("18:00", 1440); as("u3", lang); await card(c.id); await sheetDue(); await unfold(); await V.tap("kanban.due.remind.2880"); hasnt(note(), no, "แก้"); has(note(), soon, "แก้"); await V.tap("kanban.due.save"); await settle(150); const [first] = await round(c.id); eq(["05:00", "06:00"].includes(first), true, `ต้นชั่วโมงถัดไป ${first}`); await wipe();
    c = await bornKid("18:00", 1440); await other("u1", "PATCH", `/cards/${c.id}`, { dueAt: dueIn(0, "19:00:00").toISOString() }); c.reminderSentAt = new Date(); as("u3", lang); hasnt(F.remindNote(+dueIn(0), 1440, Date.now(), false, lang, +dueIn(0, "19:00:00"), { reminded: c.reminderSentAt.toISOString(), min: 1440, born: true }), no, "เวลากลับ แม้เตือนรอบก่อนไปแล้ว");
    clockTo("19:30"); c = await bornKid("18:00", 1440); as("u3", lang); await card(c.id); await sheetDue(); await unfold(); await V.tap("kanban.due.remind.2880"); eq(note(), "", "เลยกำหนดแล้ว"); await wipe();
  }
}, "new");
await test("R3 V9 ใบลูกที่คนเลื่อนไปวันอื่นซึ่งเลยมาแล้วหลายวัน = การ์ดธรรมดา: บอกว่าออกรอบถัดไป และตัวกวาดส่งจริงตรงนั้น", async () => {
  clockTo("11:30"); const c = await bornKid("18:00", 1440), day = dayIn(-3); as("u3"); await card(c.id); await sheetDue(); await unfold(); if (!V.has(`kanban.due.day-${day}`)) await V.tap("kanban.due.pick"); if (!V.has(`kanban.due.day-${day}`)) await V.tap("kanban.due.prev"); await V.tap(`kanban.due.day-${day}`); await unfold(); has(note(), "รอบถัดไป", "บอก"); has(note(), "12:00", "เวลา"); hasnt(note(), SHOP, "ไม่ใช่ของงานซ้ำแล้ว"); await V.tap("kanban.due.save"); await settle(150); eq([bkkDay(+c.dueAt), await round(c.id)], [day, ["12:00"]], "ส่งจริง");
}, "new");
await test("R3 V12 V13 จดงานลงบอร์ด: กดครั้งแรกแต่ชั้นเครือข่ายส่งซ้ำเอง (ได้คำตอบเดิม) = เก็บแล้วจริง ไม่พูดว่าถูกจดไว้แล้ว · กดซ้ำแล้วพบว่าเป็นใบเดิม = จอของบอร์ดนั้นที่เปิดอยู่ข้าง ๆ โหลดใหม่ (แผงการ์ด)", async () => {
  const jot = async (x) => { if (!V.has("kanban.quick.title")) await V.tap("kanban.home.add"); if (x !== undefined) await V.type("kanban.quick.title", x); await V.tap("kanban.quick.save"); await settle(220); };
  as("u2"); const k = await card(); await show("home", { sys: "s1", tab: "tasks" }); await V.tap("kanban.home.add"); await V.tap("kanban.quick.place"); await settle(80); await V.tap("kanban.place.board.b1"); await settle(100); await V.tap("kanban.place.column.0");
  net.cut = (q) => (isWrite(q) ? "twice" : null); await jot("ส่งซ้ำเอง"); eq([T("ส่งซ้ำเอง").length, V.has("kanban.quick.title")], [1, false], "ลงใบเดียว"); has(V.text(), "เก็บไว้ที่ “", "เพิ่งเก็บ"); hasnt(V.text(), "งานนี้ถูกจดไว้แล้ว", "ไม่ใช่ของเก่า");
  net.cut = LOST; await jot("ข้างหลัง"); net.cut = null; eq(T("ข้างหลัง").length, 1, "ลงแล้ว"); await other("u1", "PATCH", "/cards/k1", { title: "เขาแก้" }); eq(k.c.title === "เขาแก้", false, "แผงยังไม่รู้"); await jot(); has(V.text(), "งานนี้ถูกจดไว้แล้ว", "ของเดิม"); eq(k.c.title, "เขาแก้", "แผงการ์ดโหลดใหม่");
});
await test("R3 V20 แก้ชื่อช่อง คำตอบหาย คนอื่นเปลี่ยนเป็นชื่ออื่น จอโหลดใหม่ไม่ได้ตลอด: บอกชื่อเขาแล้วกดอีกครั้งเดียวลงจริง (ไม่ใช้คีย์เก่าที่ได้ผลเก่า)", async () => {
  /** กดหนึ่งครั้ง: อ่านก่อนส่งได้ครั้งเดียว โหลดใหม่หลังจากนั้นไม่ได้ */ const press = async (lose) => { let reads = 0; net.cut = (q) => (isWrite(q) ? (lose ? "lost" : null) : q.path === "/boards/b1" && ++reads > 1 ? "off" : null); await V.tap("kanban.fields.submit"); await settle(200); }; as("u2"); await show("fields"); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "ของฉัน"); await press(true); eq(fld("fd").name, "ของฉัน", "ลงแล้วแต่ไม่รู้"); await other("u1", "PATCH", "/fields/fd", { name: "ของเขา" }); await press(); has(V.text(), theirs("ของเขา"), "บอก"); eq(fld("fd").name, "ของเขา", "ไม่ทับ"); await press(); eq([fld("fd").name, V.has("kanban.fields.submit")], ["ของฉัน", false], "ครั้งเดียว");
});

// ═════════ R4: ข้อพบผู้ตรวจรอบ 3 — คำสั่งค้าง/ล้มแล้วผู้ใช้แก้ต่อ ไล่เป็นตาราง ═════════
//   จำนวนครั้งที่แก้รวด 1–5 × แบบล้ม 9 × เซิร์ฟเวอร์ส่งรุ่น/ไม่ส่งรุ่น × ทำอะไรต่อ (แตะข้อความค้าง · พิมพ์ต่อ · ปิดการ์ดแล้วเปิดใหม่ ก่อน/หลังรู้ผล) × มีคนอื่นแก้ไหม
/** รอจนไม่มีคำขอค้าง (ไม่พึ่งความเร็วเครื่อง) */
const idle = async () => { for (let free = 0; free < 2; ) { await settle(6); free = net.busy ? 0 : free + 1; } };
const WORDS = ["หนึ่ง", "สอง", "สาม", "สี่", "ห้า"], TIMES = [1, 2, 3, 4, 5], MORE = "ต่อท้าย";
/** แบบล้ม: คืน `cut` ใหม่ต่อกรณี (บางแบบนับครั้ง) */
const FAILS = [...HOWS.map(([name, how]) => [name, () => how]),
  ["ครั้งแรกสำเร็จ ครั้งถัดไปคำตอบหาย โหลดไม่ได้", () => { let w = 0; return (q) => (isWrite(q) ? (++w === 1 ? null : "lost") : w > 1 ? "off" : null); }],
  ["500 แล้วเน็ตหลุดทั้งหมด", () => { let w = 0; return (q) => (isWrite(q) && ++w === 1 ? E500 : w ? "off" : null); }],
  ["สองครั้งแรกสำเร็จ ครั้งถัดไปคำตอบหาย โหลดไม่ได้", () => { let w = 0; return (q) => (isWrite(q) ? (++w <= 2 ? null : "lost") : w > 2 ? "off" : null); }],
  ["สำเร็จ", () => () => null]];
/** ช่องที่แก้รวดได้: chain = แก้ครั้งหนึ่งแล้วออกจากช่อง · open = เปิดช่อง (มีข้อความค้าง = ข้อความนั้น) · done = ออก/บันทึก */
const KINDS = {
  title: { get: () => row("k1").title, kept: (k) => k.v.data.unsent.title?.text ?? null, his: (x) => other("u2", "PATCH", "/cards/k1", { title: x }), open: async (x) => { if (!V.has(TI)) await V.tap(V.has("kanban.card.title-unsaved") ? "kanban.card.title-unsaved" : "kanban.card.title"); if (x !== undefined) await V.type(TI, x); }, text: () => V.value(TI), done: async () => { V.get(TI).props.onBlur(); await settle(8); } },
  detail: { get: () => (row("k1").description ?? "").replace(/<[^>]+>/g, ""), kept: (k) => k.v.data.unsent.detail?.text ?? null, his: (x) => other("u2", "PATCH", "/cards/k1", { description: x }), open: async (x) => { if (!V.has("kanban.detail.input")) await V.tap("kanban.card.detail"); if (x !== undefined) await V.type("kanban.detail.input", x); }, text: () => V.value("kanban.detail.input"), done: () => V.tap("kanban.detail.save") },
  field: { get: () => val("k1", "fa")?.valueText ?? "", kept: (k) => k.v.keptField("fa")?.text ?? null, his: (x) => other("u2", "PUT", "/cards/k1/fields/fa", { value: x }), open: async (x) => { if (!V.has("kanban.field.input")) await V.tap("kanban.card.field.fa"); if (x !== undefined) await V.type("kanban.field.input", x); }, text: () => V.value("kanban.field.input"), done: () => V.tap("kanban.field.save"), after: async () => { await shut(); await settle(8); } },
};
const ENDS = ["แตะข้อความค้าง", "พิมพ์ต่อ", "ปิดก่อนรู้ผล เปิดใหม่ แตะข้อความค้าง", "ปิดก่อนรู้ผล เปิดใหม่ พิมพ์ต่อ", "ปิดหลังรู้ผล เปิดใหม่ แตะข้อความค้าง", "ปิดหลังรู้ผล เปิดใหม่ พิมพ์ต่อ", "ล้มทีละครั้ง แก้จากข้อความค้าง", "ล้มทีละครั้ง ปิดการ์ดทุกครั้ง แก้จากข้อความค้าง"];
/** หนึ่งกรณี · his = คนอื่นแก้หลังเรารู้ผล: null · "ยังไม่โหลด" · "โหลดแล้ว" · โยนเหตุที่ผิด */
async function oneCase(kind, fix, how, times, end, his) {
  const K = KINDS[kind]; fresh(fix); row("k1").description = "<p>เดิม</p>"; let k = await card(); const slow = end.startsWith("ล้มทีละครั้ง"), go = slow ? idle : stall(); net.cut = how(); const last = WORDS[times - 1], typing = end.includes("พิมพ์ต่อ"), want = typing ? MORE : last;
  for (const x of WORDS.slice(0, times)) { await K.open(x); await K.done(); if (slow) await idle(); if (!slow || V.has("kanban.field.input")) await K.after?.(); if (end.includes("ปิดการ์ดทุกครั้ง")) { const cut = net.cut, wrote = net.wrote; net.how = null; await wipe(); k = await card(); net.how = cut; net.wrote = wrote; } }
  if (end === "พิมพ์ต่อ") await K.open(MORE);
  if (end.startsWith("ปิดก่อน")) { await wipe(); k = await card(); }
  await go(0); await idle(); net.cut = null;
  const mine = K.get() === want; if (his) { await K.his("ของเขา"); if (his === "โหลดแล้ว" && !end.startsWith("ปิดหลัง")) { await k.v.reload(); await idle(); } }
  if (end.startsWith("ปิดหลัง")) { await wipe(); k = await card(); }
  const landed = !his && K.get() === want && K.kept(k) === null;
  if (landed) { if (K.kept(k) === null && V.text().includes("ยังไม่ได้บันทึก แตะ")) throw new Error("แถวบอกว่ายังไม่ได้บันทึกทั้งที่ลงแล้ว"); }
  else {
    if (end !== "พิมพ์ต่อ" && !typing && K.kept(k) !== last) throw new Error(`ข้อความหาย: ค้าง ${K.kept(k)}`);
    const saw = his === "โหลดแล้ว" && end !== "พิมพ์ต่อ" && K.kept(k) === null; // ไม่มีข้อความค้าง และเปิดช่องหลังเห็นของเขาแล้ว = ตั้งใจเขียนแทน
    await K.open(typing && end !== "พิมพ์ต่อ" ? MORE : undefined); eq(K.text(), want, "ในช่อง"); await K.done(); await idle();
    if (his && !saw) {
      eq(K.get(), "ของเขา", "ทับของเขา"); if (mine && K.kept(k) === null) return; /* ของเราลงไปแล้วก่อนเขาแก้ และจอรู้แล้ว = ไม่มีอะไรต้องบันทึก */ if (![V.text(), k.v.bar?.text].some((x) => x?.includes("มีคนแก้"))) throw new Error("ไม่บอกว่ามีคนแก้"); let n = 0;
      for (; K.get() !== want && n < 2; n++) { await K.open(); eq(K.text(), want, "ข้อความยังอยู่"); await K.done(); await idle(); } if (n !== 1 && !(kind === "detail" && n === 2)) throw new Error(`บอกแล้วต้องแตะอีกครั้งเดียว ได้ ${n}`); // รายละเอียด: แผ่นถามในแผ่นอีกครั้งก่อนทับ (ของเดิม K5b)
    }
  }
  if (!his) { const s = [V.text(), k.v.bar?.text].find((x) => x?.includes("มีคน")); if (s) throw new Error("โทษคนอื่น"); }
  eq([K.get(), K.kept(k)], [want, null], "ลงจริง ไม่มีค้าง");
}
/** สองวันในเดือนเดียวกัน */
const twoDays = () => [`${dayIn(0).slice(0, 8)}10`, `${dayIn(0).slice(0, 8)}20`];
/** รันทั้งตาราง แล้วบอกทุกกรณีที่ผิด */
async function table(kind, cases) { pace.scale = 0.1; const bad = []; let n = 0; for (const [vi, fi, times, end, his] of cases) { n++; const [ver, fix] = VERS[vi], [name, how] = FAILS[fi]; try { await oneCase(kind, fix, how, times, end, his); } catch (e) { bad.push(`${ver} | ${name} | ${times} ครั้ง | ${end}${his ? ` | เขาแก้ ${his}` : ""} → ${e.message}`); } await wipe(); } console.log(`      ตาราง ${kind}: ${n - bad.length}/${n} กรณี`); if (process.env.ROWS) for (const b of bad) console.log(`      × ${b}`); if (bad.length) throw new Error(`${bad.length}/${n} กรณีผิด เช่น ${bad[0]}`); }
const each = (...ls) => ls.reduce((a, l) => a.flatMap((x) => l.map((y) => [...x, y])), [[]]);
const FI = FAILS.map((_, i) => i), OK = FAILS.length - 1;
/** แก้เท่านี้ครั้งแล้วยังไม่ล้มเลย */
const fine = (f, n) => f === OK || (f === 5 && n === 1) || (f === 7 && n <= 2);
/** มีคนอื่นแก้: แบบสำเร็จไม่มีข้อความค้าง ⇒ เฉพาะพิมพ์ต่อ */
const THEIRS = each([0, 1], FI, [1, 2, 3, 5], ["แตะข้อความค้าง", "พิมพ์ต่อ", "ปิดก่อนรู้ผล เปิดใหม่ แตะข้อความค้าง", "ปิดก่อนรู้ผล เปิดใหม่ พิมพ์ต่อ", "ปิดหลังรู้ผล เปิดใหม่ แตะข้อความค้าง", "ล้มทีละครั้ง แก้จากข้อความค้าง"], ["ยังไม่โหลด", "โหลดแล้ว"]).filter(([, f, n, end, his]) => !fine(f, n) || end.endsWith("พิมพ์ต่อ")).filter(([, , , end, his]) => !end.startsWith("ปิดหลัง") || his === "โหลดแล้ว");
for (const [kind, name] of [["title", "ชื่อการ์ด"], ["detail", "รายละเอียด"], ["field", "ค่าช่องข้อมูล"]]) {
  await test(`R4 P1 ตาราง${name}: แก้รวด 1–5 ครั้งขณะค้าง × แบบล้ม × ส่งรุ่น/ไม่ส่งรุ่น × ทำต่อ/ปิดการ์ดแล้วเปิดใหม่ = ลงจริง ไม่โทษใคร ไม่มีของค้าง`, () => table(kind, each([0, 1], FI, TIMES, ENDS, [null])), "both", 900_000);
  // รายละเอียดกับเซิร์ฟเวอร์ที่ไม่ส่งรุ่นและไม่มีครั้งที่ล้ม = ยังไม่อ่านก่อนเขียน (ข้อจำกัดเดิมตั้งแต่ R3)
  await test(`R4 P1 ตาราง${name}: กรณีเดียวกันแต่คนอื่นแก้จริง (จอโหลดแล้ว/ยังไม่โหลด) = ไม่ทับ บอก ข้อความยังอยู่ แตะอีกครั้งเดียวใช้ของเรา`, () => table(kind, THEIRS.filter(([v, f, n]) => kind !== "detail" || !v || !fine(f, n))), "both", 900_000);
}
await test("R4 P1 ตัวเลือกของช่อง (แตะเลือก): เลือกรวด 1–5 ครั้งขณะค้างแล้วล้มทุกแบบ เลือกใหม่ = ลงจริง ไม่โทษใคร", async () => {
  pace.scale = 0.1; const C3 = ["สูง", "กลาง", "ต่ำ"], bad = []; let n = 0; for (const [[ver, fix], [name, how], times] of each(VERS, FAILS, TIMES)) { n++; fresh(fix); const k = await card(), go = stall(); net.cut = how(); for (let i = 0; i < times; i++) { await V.tap("kanban.card.field.fd"); await V.tap(`kanban.field.pick.${i % 3}`); } await go(0); await idle(); net.cut = null; const want = C3[times % 3]; await V.tap("kanban.card.field.fd"); await V.tap(`kanban.field.pick.${times % 3}`); await idle(); if (val("k1", "fd")?.valueOption !== want || k.f("fd").value !== want || `${V.text()}${k.v.bar?.text}`.includes("มีคน")) bad.push(`${ver} ${name} ${times}: ${val("k1", "fd")?.valueOption} ${k.v.bar?.text}`); await wipe(); }
  if (bad.length) throw new Error(`${bad.length}/${n} ผิด เช่น ${bad[0]}`);
}, "both", 300_000);
await test("R4 P1 รายละเอียดที่ตัวหนังสือเท่าเดิมแต่คนอื่นใส่หัวข้อ (แก้ในแอปไม่ได้) = ของเขา ไม่ทับ: เราล้มก่อนหน้า (ไม่ส่งรุ่น) · ชื่อเราลงแต่ไม่รู้ผล (ส่งรุ่น)", async () => {
  const H = "<h2>เดิม</h2>"; fresh(UNV); row("k1").description = "<p>เดิม</p>"; let k = await card(); net.cut = D500; await KINDS.detail.open("ของเรา"); await KINDS.detail.done(); await idle(); net.cut = null; row("k1").description = H; net.asked = []; await KINDS.detail.open(); await KINDS.detail.done(); await idle(); eq([row("k1").description, writes(), k.v.data.unsent.detail?.text], [H, [], "ของเรา"], "รายละเอียด"); has(k.v.bar?.text, CLASH, "บอก"); await wipe();
  fresh(); row("k1").description = "<p>เดิม</p>"; k = await card(); net.cut = BLIND; await titled("หนึ่ง"); net.cut = null; row("k1").description = H; net.asked = []; await KINDS.detail.open("ของเรา"); await KINDS.detail.done(); await idle(); eq([row("k1").description, k.v.data.unsent.detail?.text], [H, "ของเรา"], "ส่งรุ่น"); has(k.v.bar?.text, CLASH, "บอก");
});
await test("R4 P1 ปิดการ์ดขณะค้าง: ครั้งแรกลง ครั้งที่สองล้ม แล้วคนอื่นตั้งกลับเป็นของเดิม (จอใหม่โหลดแล้ว) = ของเขา บอก ไม่ทับ (ชื่อ · รายละเอียด)", async () => {
  for (const [ver, fix] of VERS) for (const kind of ["title", "detail"]) { const K = KINDS[kind]; fresh(fix); row("k1").description = "<p>เดิม</p>"; await card(); const first = K.get(), go = stall(); let w = 0; net.cut = (q) => (isWrite(q) && ++w === 2 ? E500 : null); for (const x of ["หนึ่ง", "สอง"]) { await K.open(x); await K.done(); } await wipe(); const k = await card(); await go(0); await idle(); net.cut = null; eq([K.get(), K.kept(k)], ["หนึ่ง", "สอง"], "ก่อน"); await K.his(first); await k.v.reload(); await idle(); net.asked = []; await K.open(); await K.done(); await idle(); eq([writes(), K.get()], [[], first], `${kind} ${ver}`); has(`${V.text()}${k.v.bar?.text}`, "มีคนแก้", `${kind} ${ver}`); await wipe(); }
});
await test("R4 P1 ครั้งก่อนไม่รู้ผล แล้วครั้งนี้ได้ 409 โดยไม่มีอะไรต่าง (เหตุอื่นของเซิร์ฟเวอร์) = ไม่ส่งซ้ำ ข้อความยังอยู่", async () => { fresh(); const k = await card(); net.cut = (q) => (isWrite(q) || net.wrote ? "off" : null); await titled("หนึ่ง"); net.cut = (q) => (isWrite(q) ? { status: 409, error: { code: "state_conflict", message_th: "การ์ดกำลังถูกย้าย", message_en: "moving" } } : null); net.asked = []; await V.tap("kanban.card.title-unsaved"); await titleDone(); eq([writes().length, k.v.data.unsent.title?.text], [1, "หนึ่ง"], "ครั้งเดียว"); });
await test("R4 P4 เปิดดูแล้วออกโดยไม่พิมพ์ ไม่ส่งอะไร แม้จอยังเป็นของก่อนที่เราเพิ่งบันทึกจากจอก่อนหน้า (ชื่อ · รายละเอียด)", async () => {
  for (const [ver, fix] of VERS) for (const kind of ["title", "detail", "field"]) { const K = KINDS[kind]; fresh(fix); row("k1").description = "<p>เดิม</p>"; await card(); const go = stall(); await K.open("หนึ่ง"); await K.done(); await K.after?.(); await wipe(); const k = await card(); await go(0); await idle(); eq(K.get(), "หนึ่ง", "ลงแล้ว"); net.asked = []; await K.open(); await K.done(); await idle(); eq([writes(), K.get(), K.kept(k)], [[], "หนึ่ง", null], `${kind} ${ver}`); hasnt(`${V.text()}${k.v.bar?.text}`, "มีคน", kind); await wipe(); }
});
await test("R4 P4 ตัวเลือก/วันที่ที่อาจลงแล้ว แล้วแตะค่าที่จอแสดงอยู่: ส่งจริง ฐานเป็นค่าที่ผู้ใช้เห็น · ไม่มีครั้งที่ค้าง = แตะค่าเดิมไม่ส่งอะไร", async () => {
  for (const [ver, fix] of VERS) { const day = twoDays(), iso = (d) => at(`${d}T00:00:00`).toISOString();
    fresh(fix); await other("u2", "PUT", "/cards/k1/fields/fd", { value: "สูง" }); await other("u2", "PUT", "/cards/k1/fields/fc", { value: iso(day[0]) }); const k = await card(); const pickDay = async (d) => { await V.tap("kanban.card.field.fc"); await V.tap(`kanban.field.day-${d}`); await idle(); };
    await V.tap("kanban.card.field.fd"); net.asked = []; await V.tap("kanban.field.pick.0"); await pickDay(day[0]); eq(net.asked.length, 0, `ไม่ส่ง ${ver}`);
    const first = canon([val("k1", "fd").valueOption, val("k1", "fc").valueDate]); for (const act of [async (i) => { await V.tap("kanban.card.field.fd"); await V.tap(`kanban.field.pick.${i}`); await idle(); }, (i) => pickDay(day[i])]) { net.cut = BLIND; await act(1); net.cut = null; eq(canon([val("k1", "fd").valueOption, val("k1", "fc").valueDate]) === first, false, `ลงแล้วแต่ไม่รู้ ${ver}`); await act(0); eq(canon([val("k1", "fd").valueOption, val("k1", "fc").valueDate]), first, `กลับ ${ver}`); } hasnt(`${V.text()}${k.v.bar?.text}`, "มีคน", ver); await wipe(); }
});
await test("R4 P1 ล้างค่าแล้วกดย้อนกลับขณะค้าง: การล้างลง การย้อนล้ม/ไม่ได้ส่ง แล้วกรอกต่อจากแผ่นที่เปิดไว้ = ลงครั้งเดียว ไม่โทษใคร", async () => {
  for (const [ver, fix] of VERS) for (const [name, cut] of [["500", () => { let w = 0; return (q) => (isWrite(q) && ++w === 2 ? E500 : null); }], ["คำตอบการล้างหาย", () => LOST], ["อ่านก่อนย้อนไม่ได้", () => (q) => (!isWrite(q) && net.wrote ? "off" : null)], ["กรอกก่อนล้างสำเร็จ คำตอบการล้างหาย", () => { let w = 0; return (q) => (isWrite(q) ? (++w === 2 ? "lost" : null) : w >= 2 ? "off" : null); }]]) {
    fresh(fix); await other("u2", "PUT", "/cards/k1/fields/fa", { value: "เดิม" }); const k = await card(), go = stall(); net.cut = cut(); if (name.startsWith("กรอกก่อน")) void k.v.store.setField("fa", "ก่อนล้าง").catch(() => {}); k.v.store.clearField("fa"); await settle(10); k.v.undo(); await settle(10); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ใหม่"); await go(0); await idle(); net.cut = null; eq(val("k1", "fa")?.valueText ?? null, null, `ล้างแล้ว ${name}`); await V.tap("kanban.field.save"); await idle(); eq([val("k1", "fa")?.valueText, V.has("kanban.field.input")], ["ใหม่", false], `${ver} ${name}`); hasnt(V.text(), "มีคน", `${ver} ${name}`); await wipe();
  }
});
await test("R4 P1 ชื่อและรายละเอียดลงทั้งคู่แต่ไม่รู้ผล แล้วแก้ต่ออย่างละครั้ง: รุ่นที่เปลี่ยนเป็นของเราเอง = ลงทั้งคู่ ไม่โทษใคร · คนอื่นแก้กำหนดส่งด้วย = บอก ไม่ทับ", async () => {
  for (const his of [false, true]) { fresh(); row("k1").description = "<p>เดิม</p>"; const k = await card(); net.cut = BLIND; await KINDS.title.open("หนึ่ง"); await KINDS.title.done(); await idle(); net.cut = BLIND; row("k1").description = "<p>ก</p>"; k.v.store.describe("ก"); await idle(); net.cut = null; row("k1").title = "หนึ่ง"; const due = dueIn(6); if (his) await other("u2", "PATCH", "/cards/k1", { dueAt: due.toISOString() }); await KINDS.title.open("สอง"); await KINDS.title.done(); await idle(); if (his) { has(k.v.bar?.text, CLASH, "บอก"); eq([row("k1").title, +row("k1").dueAt, k.v.data.unsent.title?.text], ["หนึ่ง", +due, "สอง"], "ไม่ทับ"); } else { blame(k, "ชื่อ"); eq([row("k1").title, KINDS.detail.get()], ["สอง", "ก"], "ชื่อลง"); await KINDS.detail.open("ข"); await KINDS.detail.done(); await idle(); eq([row("k1").title, KINDS.detail.get(), k.v.data.unsent.detail], ["สอง", "ข", null], "รายละเอียดลง"); blame(k, "รายละเอียด"); } await wipe(); }
});
await test("R4 P4 ชื่อ/รายละเอียดที่อาจลงแล้ว แล้วพิมพ์กลับเป็นของเดิม: ส่งจริง ฐานเป็นอย่างที่ผู้ใช้เห็น ไม่โทษใคร · รู้ว่าไม่ได้ลง (500) = ไม่ส่ง ไม่มีข้อความค้าง · คนอื่นแก้ = ไม่ทับ", async () => {
  pace.scale = 0.1; const bad = []; let n = 0;
  for (const [kind, v, f, times, way, his] of each(["title", "detail"], [0, 1], [0, 1, 2, 3, 4, 5, 6], [1, 2, 3], ["พิมพ์ระหว่างค้าง ออกหลังล้ม", "แก้รวดจบด้วยของเดิม", "แก้จากข้อความค้าง"], [false, true])) {
    if (his && kind === "detail" && v && f === 5 && times === 1) continue; // ไม่มีครั้งที่ล้ม: รายละเอียดยังไม่อ่านก่อนเขียน (ข้อจำกัดเดิม)
    n++; const K = KINDS[kind], [ver, fix] = VERS[v], [name, how] = FAILS[f]; fresh(fix); row("k1").description = "<p>เดิม</p>"; const k = await card(), first = K.get(), go = stall(), what = `${kind} ${ver} | ${name} | ${times} | ${way}${his ? " | เขาแก้" : ""}`; net.cut = how(); for (const x of WORDS.slice(0, times)) { await K.open(x); await K.done(); }
    try {
      if (way[0] === "พ") await K.open(first); else if (way.startsWith("แก้รวด")) { await K.open(first); await K.done(); } await go(0); await idle(); net.cut = null; if (his) { await K.his("ของเขา"); } net.asked = [];
      if (!his && way.startsWith("แก้รวด") && (f === 3 || f === 4)) eq(K.kept(k), null, "ข้อความค้างลวง");
      if (way.startsWith("แก้จาก") && K.kept(k) === null) { if (his) continue; } // ครั้งแรกสำเร็จ
      const was = K.get(); if (way.startsWith("แก้รวด")) { if (K.kept(k) !== null) { await K.open(); eq(K.text(), first, "ค้าง"); await K.done(); } } else { await K.open(first); await K.done(); } await idle();
      if (his) { if (K.get() !== "ของเขา" && !(way.startsWith("แก้รวด") && was !== "ของเขา")) throw new Error("ทับของเขา"); continue; }
      await k.v.reload(); await idle(); eq([K.get(), kind === "title" ? k.c.title : k.c.text, K.kept(k)], [first, first, null], "ผล"); if (`${V.text()}${k.v.bar?.text}`.includes("มีคน")) throw new Error("โทษ"); if ((f === 3 || f === 4) && v === 0 && sent().length) throw new Error("500 ส่งโดยไม่จำเป็น");
    } catch (e) { bad.push(`${what} → ${e.message}`); } finally { await wipe(); }
  }
  console.log(`      ตาราง P4: ${n - bad.length}/${n} กรณี`); if (process.env.ROWS) for (const b of bad) console.log(`      × ${b}`); if (bad.length) throw new Error(`${bad.length}/${n} ผิด เช่น ${bad[0]}`);
}, "both", 600_000);
await test("R4 P3 แถวของช่อง: เปิดแผ่นใหม่ขณะคำสั่งแรกค้าง แล้วคำสั่งแรกสำเร็จ ปิดแผ่นโดยไม่กด = ไม่บอกว่ายังไม่ได้บันทึก · ล้ม = ยังบอก · พิมพ์อย่างอื่นไว้ = ข้อความไม่หาย · ปิดการ์ดเปิดใหม่ก็เหมือนกัน", async () => {
  const I = "kanban.field.input", ROW = "ยังไม่ได้บันทึก แตะ", begin = async (fix, how) => { fresh(fix); const k = await card(), go = stall(); net.cut = how; await V.tap("kanban.card.field.fa"); await V.type(I, "ยาว"); await V.tap("kanban.field.save"); await shut(); await settle(10); return [k, async () => { await go(0); await idle(); net.cut = null; }]; };
  for (const [ver, fix] of VERS) for (const closing of ["ก่อนรู้ผล", "หลังรู้ผล"]) {
    let [k, go] = await begin(fix, null); await V.tap("kanban.card.field.fa"); eq(V.value(I), "ยาว", "เปิดใหม่"); if (closing === "ก่อนรู้ผล") { await shut(); await settle(10); await go(); } else { await go(); eq(V.has(I), true, "แผ่นยังเปิด"); await shut(); await settle(20); } eq([val("k1", "fa").valueText, k.v.keptField("fa")], ["ยาว", null], `${ver} ${closing}`); hasnt(V.text(), ROW, `แถว ${ver} ${closing}`); await wipe();
    [k, go] = await begin(fix, null); await V.tap("kanban.card.field.fa"); await V.type(I, "ยาวกว่า"); if (closing === "ก่อนรู้ผล") { await shut(); await settle(10); await go(); } else { await go(); await shut(); await settle(20); } eq([val("k1", "fa").valueText, k.v.keptField("fa")?.text], ["ยาว", "ยาวกว่า"], `พิมพ์ต่อ ${ver}`); has(V.text(), ROW, "แถวพิมพ์ต่อ"); await V.tap("kanban.card.field.fa"); await V.tap("kanban.field.save"); await idle(); eq([val("k1", "fa").valueText, k.v.keptField("fa")], ["ยาวกว่า", null], `พิมพ์ต่อลง ${ver}`); blame(k, ver); await wipe();
    for (const how of [OFF, F500]) { [k, go] = await begin(fix, how); await V.tap("kanban.card.field.fa"); if (closing === "ก่อนรู้ผล") { await shut(); await settle(10); await go(); } else { await go(); await shut(); await settle(20); } eq([val("k1", "fa"), k.v.keptField("fa")?.text], [null, "ยาว"], `ล้ม ${ver} ${closing}`); has(V.text(), ROW, "แถวล้ม"); await wipe(); }
  }
  for (const [ver, fix] of VERS) { const [, go] = await begin(fix, null); await wipe(); const k = await card(); has(V.text(), ROW, "ยังไม่รู้ผล"); await go(); eq([val("k1", "fa").valueText, k.v.keptField("fa")], ["ยาว", null], `การ์ดเปิดใหม่ ${ver}`); hasnt(V.text(), ROW, `แถวของการ์ดที่เปิดใหม่ ${ver}`); await wipe(); }
});
await test("R4 P2 ใบลูกที่เลื่อนไปวันอื่น/เอากำหนดส่งออก แล้วตั้งกลับวันเดิมช่วงเช้ามืด: ไม่สัญญา “ราว 06:00” ตัวกวาดจริงรอ 08:00 · เลยกำหนดส่งแล้ว = ไม่มีคำ · วันส่งข้างหน้า = สัญญารอบถัดไปตามเดิมและส่งจริง (ไทย/อังกฤษ)", async () => {
  const away = { พรุ่งนี้: () => ({ dueAt: dueIn(1).toISOString() }), มะรืน: () => ({ dueAt: dueIn(2).toISOString() }), เอาออก: () => ({ dueAt: null }) };
  for (const [lang, no, shopT, soon] of [["th", "ราว", SHOP, "ออกต้นชั่วโมงถัดไป"], ["en", "around", "at the shop’s hours", "at the next full hour"]]) for (const [how, body] of Object.entries(away)) {
    clockTo("05:00"); const c = await bornKid("18:00", 1440), due = +c.dueAt; await other("u1", "PATCH", `/cards/${c.id}`, body()); as("u3", lang); const k = await card(c.id); hasnt(F.remindNote(due, 1440, Date.now(), false, lang, k.c.dueAt ? +new Date(k.c.dueAt) : null, { reminded: k.c.reminded, min: k.c.remind, born: !!k.c.bornFrom }), no, `คำ ${how}`);
    await sheetDue(); await V.tap("kanban.due.today"); if (how === "เอาออก") { await unfold(); await V.tap("kanban.due.remind.1440"); hasnt(note(), no, how); } if (how === "เอาออก") k.v.store.setPlan({ dueAt: new Date(due).toISOString(), remind: 1440 }); else { await unfold(); await V.tap("kanban.due.remind.1440"); hasnt(note(), no, how); has(note(), shopT, how); has(note(), soon, how); await V.tap("kanban.due.save"); } await idle(); eq([+c.dueAt, c.reminderMinutesBefore, await round(c.id)], [due, 1440, ["08:00"]], `ตัวกวาด ${how}`); await wipe();
  }
  clockTo("19:30"); for (const saved of [null, +dueIn(1)]) eq(F.remindNote(+dueIn(0), 1440, Date.now(), false, "th", saved, { reminded: null, min: 1440, born: true }), null, "เลยกำหนดแล้ว");
  clockTo("05:00"); const c = await bornKid("18:00", 2880); await other("u1", "PATCH", `/cards/${c.id}`, { dueAt: dueIn(3).toISOString() }); as("u3"); await card(c.id); await sheetDue(); await V.tap("kanban.due.tomorrow"); await unfold(); has(note(), "06:00", "ข้างหน้า"); hasnt(note(), SHOP, "ข้างหน้า"); await V.tap("kanban.due.save"); await idle(); eq(["05:00", "06:00"].includes((await round(c.id))[0]), true, "ส่งรอบถัดไปจริง");
}, "new");
// ───────── R4 P5: บั๊กของผู้ตรวจที่ชุดเดิมไม่จับ ─────────
const I9 = "kanban.field.input";
await test("R4 X4 ไม่ส่งรุ่น: เราล้ม 500 แล้วเขาตั้งชื่อเดียวกับที่เราเคยส่ง จอไม่รู้ = ของเขา ไม่ทับ บอก", async () => { fresh(UNV); const k = await card(); net.cut = D500; await titled("หนึ่ง"); net.cut = null; await other("u2", "PATCH", "/cards/k1", { title: "หนึ่ง" }); await V.tap("kanban.card.title-unsaved"); await V.type(TI, "สอง"); await titleDone(); eq(row("k1").title, "หนึ่ง", "ของเขา"); has(k.v.bar?.text, CLASH, "บอก"); });
await test("R4 X7 ชื่อเราลงแต่ไม่รู้ผล คนอื่นตั้งกำหนดส่ง แล้วเราตั้งกำหนดส่ง: ไม่ทับเงียบ", async () => { fresh(); const k = await card(); net.cut = BLIND; await titled("หนึ่ง"); net.cut = null; const his = dueIn(5); await other("u2", "PATCH", "/cards/k1", { dueAt: his.toISOString() }); k.v.store.setPlan({ dueAt: dueIn(2).toISOString(), remind: 60 }); await idle(); eq(+row("k1").dueAt, +his, "ของเขา"); has(k.v.bar?.text, "มีคนแก้", "บอก"); });
await test("R4 X12 ชื่อค้างจาก 500 · รายละเอียดโดน 409 เพราะเขาแก้ชื่อ · แตะชื่อค้าง = บอกก่อน ไม่ทับ", async () => { fresh(); const k = await card(); net.cut = D500; await titled("หนึ่ง"); net.cut = null; await other("u2", "PATCH", "/cards/k1", { title: "ของเขา" }); k.v.store.describe("ร"); await idle(); await V.tap("kanban.card.title-unsaved"); await titleDone(); eq(row("k1").title, "ของเขา", "ไม่ทับในแตะแรก"); });
await test("R4 X13 ชื่อได้ 409 แล้วอ่านของจริงไม่ได้ · โหลดได้ทีหลัง · แตะ: บอกก่อน ไม่ทับ", async () => { fresh(); const k = await card(); await other("u2", "PATCH", "/cards/k1", { title: "ของเขา" }); net.cut = (q) => (isWrite(q) ? null : "off"); await titled("ของเรา"); net.cut = null; await k.v.reload(); await idle(); await V.tap("kanban.card.title-unsaved"); await titleDone(); eq(row("k1").title, "ของเขา", "ไม่ทับ"); has(k.v.bar?.text, CLASH, "บอก"); });
await test("R4 X15 ใบลูกเลื่อนไปอีกสามวัน (บันทึกแล้ว) ยังไม่ถึงเวลาเตือน = บอกเวลาตรง ไม่ใช้คำของงานซ้ำ", async () => { const d = +dueIn(3), x = F.remindNote(d, 1440, Date.now(), false, "th", d, { reminded: null, min: 1440, born: true }); hasnt(x, SHOP, "คำ"); has(x, "18:00", "เวลา"); });
await test("R4 X16 แก้ต่อจากข้อความค้างแล้วสำเร็จ = ไม่มีข้อความค้าง", async () => { fresh(); const k = await card(); net.cut = OFF; await V.tap("kanban.card.field.fa"); await V.type(I9, "ก"); await V.tap("kanban.field.save"); await idle(); await shut(); net.cut = null; await V.tap("kanban.card.field.fa"); await V.type(I9, "ข"); await V.tap("kanban.field.save"); await idle(); eq([val("k1", "fa")?.valueText, k.v.keptField("fa")], ["ข", null], "ค้าง"); });
await test("R4 X8 ไม่ส่งรุ่น: ชื่อโดนคนอื่นแก้ คำสั่งอื่นที่ต่อคิวยังลง", async () => { fresh(UNV); const k = await card(); await other("u2", "PATCH", "/cards/k1", { title: "ของเขา" }); k.v.store.rename("ของเรา"); void k.v.store.setField("fa", "ก", true).catch(() => {}); await idle(); eq(val("k1", "fa")?.valueText, "ก", "ช่อง"); });
await test("R4 X10 ช่อง: ครั้งแรกจบ ครั้งที่สองยังค้าง เปิดแผ่นพิมพ์ครั้งที่สาม แล้วครั้งที่สองลง = ครั้งที่สามลง ไม่โทษใคร", async () => {
  for (const [ver, fix] of VERS) { fresh(fix); const k = await card(), st = k.v.store; const open = {}; net.pre = async (q) => { if (isWrite(q) && "กข".includes(q.body.value)) await new Promise((ok) => (open[q.body.value] = ok)); }; void st.setField("fa", "ก", true).catch(() => {}); void st.setField("fa", "ข", true).catch(() => {}); await settle(20); open["ก"](); await settle(40); await V.tap("kanban.card.field.fa"); await V.type(I9, "ค"); open["ข"](); await idle(); await V.tap("kanban.field.save"); await idle(); eq([val("k1", "fa").valueText, V.has(I9)], ["ค", false], ver); blame(k, ver); await wipe(); }
});
await test("R4 X2 ไม่ส่งรุ่น: บอกแล้วว่ามีคนแก้ โหลดไม่ได้ แล้วเขาเปลี่ยนเป็นคำเดียวกับที่เราเคยส่ง = ของเขา ไม่ทับ", async () => { fresh(UNV); const k = await card(); net.cut = (q) => "off"; net.cut = (q) => (isWrite(q) ? "off" : net.wrote ? "off" : null); await titled("หนึ่ง"); await other("u2", "PATCH", "/cards/k1", { title: "ของเขา" }); let reads = 0; net.cut = (q) => (isWrite(q) ? null : q.path.startsWith("/cards/") && ++reads <= 2 ? null : q.path.startsWith("/boards/") && reads <= 2 ? null : "off"); await V.tap("kanban.card.title-unsaved"); await V.type(TI, "สอง"); await titleDone(); has(k.v.bar?.text, "มีคนแก้", "บอก"); eq([row("k1").title, k.c.title === "ของเขา"], ["ของเขา", false], "จอยังไม่ได้โหลด"); net.cut = null; await other("u2", "PATCH", "/cards/k1", { title: "หนึ่ง" }); for (let i = 0; i < 2 && k.v.data.unsent.title; i++) { await titled(); if (row("k1").title !== "หนึ่ง") break; if (k.c.title === "หนึ่ง") break; } eq([row("k1").title, k.v.data.unsent.title?.text], ["หนึ่ง", "สอง"], "ของเขา"); });
await test("R4 X3 เซิร์ฟเวอร์ยังทำคำสั่งชื่ออยู่ (รอจนเลิกรอ) แล้วลงจริง โหลดไม่ได้: แก้ต่อ = ลง ไม่โทษใคร", async () => {
  for (const [ver, fix] of VERS) { fresh(fix); const k = await card(); let done = false; net.pre = async (q) => { if (isWrite(q) && !done) { done = true; await S.call(q); } }; net.cut = (q) => (isWrite(q) ? { status: 409, error: { code: "idempotency_in_progress", message_th: "กำลังทำ", message_en: "busy" } } : net.wrote ? "off" : null); await titleOpen("หนึ่ง"); await titleDone(20); for (let i = 0; i < 100 && !k.v.data.unsent.title; i++) await settle(100); net.pre = net.cut = null; eq([row("k1").title, k.v.data.unsent.title?.text], ["หนึ่ง", "หนึ่ง"], "ลงแล้วแต่ไม่รู้"); await V.tap("kanban.card.title-unsaved"); await V.type(TI, "สอง"); await titleDone(); eq([row("k1").title, k.v.data.unsent.title], ["สอง", null], ver); blame(k, ver); await wipe(); }
});
await test("R4 X6 ชื่อเราลงแต่ไม่รู้ผล แล้วการ์ดถูกเก็บเข้าคลัง: แก้ต่อไม่ลงการ์ดในคลัง ไม่ส่งซ้ำ ข้อความยังอยู่", async () => { fresh(); const k = await card(); net.cut = BLIND; await titled("หนึ่ง"); net.cut = null; Object.assign(row("k1"), { status: "ARCHIVED", archivedAt: new Date() }); net.asked = []; await V.tap("kanban.card.title-unsaved"); await V.type(TI, "สอง"); await titleDone(); eq([row("k1").title, writes().length, k.v.data.unsent.title?.text], ["หนึ่ง", 1, "สอง"], "ผล"); });
await test("R4 X17 ไม่ส่งรุ่น: พบว่าที่ส่งไว้ลงแล้ว = เลิกถือชื่อก่อนส่ง · คนอื่นตั้งกลับเป็นชื่อก่อนหน้า = ของเขา ไม่ทับ", async () => { fresh(UNV); const k = await card(), first = k.c.title; net.cut = BLIND; await titled("หนึ่ง"); net.cut = null; net.asked = []; await V.tap("kanban.card.title-unsaved"); await titleDone(); eq([writes(), k.c.title, k.v.data.unsent.title], [[], "หนึ่ง", null], "ลงแล้ว"); await titleOpen("สอง"); await other("u2", "PATCH", "/cards/k1", { title: first }); await k.v.reload(); await idle(); await titleDone(); eq([row("k1").title, k.v.data.unsent.title?.text], [first, "สอง"], "ของเขา"); has(k.v.bar?.text, CLASH, "บอก"); });

// ═════════ ทั้งใบ ═════════
await test("ข้อความใหม่มีครบสองภาษา ตัวแปรตรงกัน · ไม่มี Alert · ไม่มี flexWrap + เปอร์เซ็นต์ ในไฟล์ที่แตะ", async () => {
  const s = readFileSync(join(SRC, "strings.ts"), "utf8"); const cut = s.indexOf("const en"); const get = (x) => new Map([...x.matchAll(/^  (\w+): "((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], m[2]])); const [a, b] = [get(s.slice(0, cut)), get(s.slice(cut))];
  for (const k of ["remindWent", "remindBorn", "repeatRemindShop", "repeatRemindDim", "fieldTaken", "fieldTakenEmpty", "changedFirst", "addedBeforeCard", "notedBefore", "remindAgain", "exportReports", "exportNote", "boardTemplates"]) { if (!a.get(k) || !b.get(k)) throw new Error(`ขาด ${k}`); eq((b.get(k).match(/\{\w+\}/g) ?? []).sort(), (a.get(k).match(/\{\w+\}/g) ?? []).sort(), k); if (/shark|\bAI\b/i.test(a.get(k) + b.get(k))) throw new Error(k); }
  for (const f of ["planRows.tsx", "fieldSheets.tsx", "fieldForm.tsx", "WebMenu.tsx", "frame.tsx"]) { const x = readFileSync(join(SRC, f), "utf8"); if (/\bAlert\b/.test(x)) throw new Error(f); for (const m of x.matchAll(/\{[^{}]*flexWrap[^{}]*\}/g)) if (/%/.test(m[0])) throw new Error(`${f} wrap+%`); }
});

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} ผ่าน · ข้าม ${skipped.length} · เซิร์ฟเวอร์ ${SERVER.split("/").pop()} (${NEW ? "รุ่นถัดไป" : "รุ่นบน main"})`);
process.exit(bad.length ? 1 : 0);
