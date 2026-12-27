// ข้อสอบตรรกะของใบ K7g: เตือนก่อน · ทำซ้ำ · ช่องข้อมูลเพิ่มเติม — `useCard` `useSettings` จริงด้วย React จริง วิ่งกับประตูแอป/คำสั่ง/บริการตัวจริงบนฐานในหน่วยความจำ (kanban-shelf-server.mjs)
//   คำบอก "ครั้งถัดไป" เทียบกับตัวกวาดจริงของเซิร์ฟเวอร์ (sweepRecurringCards · sweepDueSoonReminders) เดินนาฬิกาทีละรอบ cron
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7g-logic.mjs
//   อีกโฟลเดอร์เซิร์ฟเวอร์: SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json · K5_SRC=<สำเนาที่ใส่บั๊กจงใจ> (ต้องแดง)
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memoryDb, shelfSeed, shelfServer, useDb } from "./kanban-shelf-server.mjs";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const MOBILE = join(HERE, "..");
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const S = await shelfServer(SERVER);
const server = (f) => import(pathToFileURL(join(SERVER, "src/lib/modules/kanban", f)).href);
const R = await server("recurrence.ts");
const { sweepDueSoonReminders } = await server("reminders.ts");
const { KANBAN_LIMITS } = await server("limits.ts");
const read = (f) => readFileSync(join(SERVER, f), "utf8");
globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "บอร์ดงาน" }] };
globalThis.__me = { user: { id: "u3", name: "ปุ๊ก" }, tenants: [] };
const H = await reactHost({ build, src: SRC, mobile: MOBILE, files: ["useCard", "useSettings", "settingsStore", "cardStore", "repeat", "fieldValue", "wire", "gate", "bus", "strings"].filter((f) => existsSync(join(SRC, `${f}.ts`))), auth: "export const useAuth = () => globalThis.__me;" });
const F = H.M;

// ───────── ประตู ─────────
const net = { asked: [], cut: null, hold: null };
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
  return { ok: a.status < 400, status: a.status, headers: new Headers(), json: async () => a.json };
};
const E500 = { status: 500, error: { code: "internal", message_th: "ระบบขัดข้อง ลองใหม่", message_en: "Something went wrong" } };
const E403 = (code = "scope_missing") => ({ status: 403, error: { code, message_th: "ยังไม่มีสิทธิ์", message_en: "No permission" } });
const NOOP = { status: 404, error: { code: "not_found", message_th: "ไม่พบปลายทางนี้", message_en: "No API operation matches this path." } };
const gate = (match) => { let go; const p = new Promise((ok) => (go = ok)); net.hold = async (q) => { if (match(q)) await p; }; return async () => { net.hold = null; go(); await settle(80); }; };
const isWrite = (q) => q.method !== "GET";
const sent = () => net.asked.filter(isWrite);
const writes = () => sent().map((q) => `${q.method} ${q.path}`);

// ───────── ข้อมูล ─────────
const at = (s) => new Date(`${s.length > 10 ? s : `${s}T12:00:00`}+07:00`);
const FIELDS = [["fa", "เบอร์ลูกค้า", "TEXT", {}], ["fb", "ยอดเงิน", "NUMBER", { unit: "บาท", decimals: 2 }], ["fc", "หมดอายุ", "DATE", {}], ["fd", "ความเร่งด่วน", "SELECT", { choices: ["สูง", "กลาง", "ต่ำ"] }], ["fe", "จ่ายมัดจำแล้ว", "CHECKBOX", {}]];
/** u6 = ผู้ดู · u7 = ผู้แก้ไขที่ไม่มีสิทธิ์แก้การ์ด · m1 บนบอร์ด b2 = ใบสะท้อนของ k1 · kid = ใบที่เกิดจากงานซ้ำ k2 */
function seed() {
  const s = shelfSeed();
  const staff = s.membership.find((m) => m.userId === "u3").permissions;
  for (const [id, perms, role] of [["u6", staff, "VIEWER"], ["u7", { "kanban.board.read": true }, "EDITOR"]]) {
    s.user.push({ id, name: id, email: `${id}@example.com` });
    s.membership.push({ id: `m-${id}`, tenantId: "t", userId: id, role: "STAFF", unitAccess: ["*"], permissions: perms, user: { id } });
    s.kanbanBoardMember.push({ id: `b1${id}`, boardId: "b1", userId: id, role, tenantId: "t", createdAt: at("2026-01-01") });
  }
  s.membership.forEach((m) => (m.acceptedAt = at("2026-01-01")));
  s.kanbanBoardMember.push({ id: "b2u3", boardId: "b2", userId: "u3", role: "EDITOR", tenantId: "t", createdAt: at("2026-01-01") });
  s.kanbanCard.forEach((c) => Object.assign(c, { reminderMinutesBefore: null, reminderSentAt: null, recurrenceRule: null, recurrenceParentId: null, createdById: "u1" }));
  const [k1, k2] = s.kanbanCard;
  s.kanbanCard.push({ ...k1, id: "m1", cardNo: 9, boardId: "b2", columnId: "c4", mirrorOfId: "k1", dueAt: null, position: "a9" }, { ...k2, id: "kid", cardNo: 10, recurrenceParentId: "k2", position: "a8" });
  s.kanbanCustomField = FIELDS.map(([id, name, type, options], i) => ({ id, tenantId: "t", boardId: "b1", name, type, options, showOnCard: i === 0, sortOrder: i, createdAt: at("2026-01-01") }));
  s.kanbanCustomFieldValue = [];
  return s;
}

// ───────── ตัวช่วย ─────────
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
const has = (s, part, what) => { if (!String(s ?? "").includes(part)) throw new Error(`${what}: "${s}" ไม่มี "${part}"`); };
const results = [], open = [];
let turn = 0, shop = "t0";
async function test(name, fn, ms = 30_000) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;
  let t; shop = `t${++turn}`;
  db = memoryDb(seed()); useDb(db); as("u3"); Object.assign(net, { asked: [], cut: null, hold: null }); F.resetGate();
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), ms); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false }); console.log(`FAIL  ${name} — ${e.message}`); if (process.env.DEBUG7) console.log(e.stack); } finally { clearTimeout(t); net.hold = null; for (const s of open.splice(0)) await s.unmount(); }
}
const as = (who) => { globalThis.__who = who; globalThis.__me = { user: { id: who, name: who }, tenants: [] }; };
async function card(cardId = "k1", cap = 200, sys = "s1") {
  const r = await H.mount(F.useCard, { cardId, sys, tenantId: shop }, cap); open.push(r); await settle(60);
  if (r.error) throw r.error; if (!r.value.data) throw new Error(`เปิดการ์ดไม่ได้: ${r.value.error?.text}`);
  return { r, get v() { return r.value; }, get d() { return r.value.data; }, get c() { return r.value.data.card; }, f: (id) => r.value.data.card.fields.find((x) => x.id === id), unmount: () => { open.splice(open.indexOf(r), 1); return r.unmount(); } };
}
async function settings(parts = "fields", boardId = "b1") {
  const r = await H.mount(F.useSettings, { boardId, sys: "s1", tenantId: shop, sameShop: true, parts }, 300); open.push(r); await settle(60);
  if (r.error) throw r.error;
  return { r, get v() { return r.value; }, get d() { return r.value.data; }, get l() { return r.value.data.fields; }, get s() { return r.value.store; }, one: (n) => r.value.data.fields.find((x) => x.name === n) };
}
const row = (id) => db.T.kanbanCard.find((x) => x.id === id);
const val = (cardId, fieldId) => db.T.kanbanCustomFieldValue.find((x) => x.cardId === cardId && x.fieldId === fieldId) ?? null;
const DAY = 86_400_000, HOUR = 3_600_000;
const bkkDay = (d) => new Date(+d + 7 * HOUR).toISOString().slice(0, 10);

// ───────── สัญญา ─────────
await test("สัญญา: ทุกคำสั่งเปิดในประตูแอป · ไม่มีคำสั่งกู้ช่องข้อมูล และคำตอบไม่มีรหัสย้อน (⇒ ไม่มีแถบย้อน ลบต้องถาม) · เพดานเท่าเซิร์ฟเวอร์", async () => {
  for (const id of ["cards.update", "cards.setDue", "cards.recurrence.set", "cards.fields.set", "fields.list", "fields.create", "fields.update", "fields.delete", "fields.reorder"]) if (!S.access.open[id]) throw new Error(`${id} ปิด`);
  eq(S.ops.filter((o) => /^fields\.(restore|undo)/.test(o.id)), [], "กู้"); eq(F.FIELDS_MAX, KANBAN_LIMITS.customFieldsPerBoard, "จำนวนช่อง");
  const f = S.ops.find((o) => o.id === "fields.create").input, base = { name: "ก", type: "TEXT" }, ok = (x) => f.safeParse(x).success;
  const n = (k) => "ก".repeat(k), sel = (choices) => ({ ...base, type: "SELECT", options: { choices } });
  eq([ok({ ...base, name: n(F.FIELD_NAME_MAX) }), ok({ ...base, name: n(F.FIELD_NAME_MAX + 1) }), ok(sel([n(F.CHOICE_MAX)])), ok(sel([n(F.CHOICE_MAX + 1)])), ok(sel(Array.from({ length: F.CHOICES_MAX }, (_, i) => `${i}`))), ok(sel(Array.from({ length: F.CHOICES_MAX + 1 }, (_, i) => `${i}`))), ok({ ...base, type: "NUMBER", options: { unit: n(F.UNIT_MAX) } }), ok({ ...base, type: "NUMBER", options: { unit: n(F.UNIT_MAX + 1) } })], [true, false, true, false, true, false, true, false], "เพดาน");
  const v = S.ops.find((o) => o.id === "cards.fields.set").input; eq([v.safeParse({ value: n(F.TEXT_MAX) }).success, v.safeParse({ value: n(F.TEXT_MAX + 1) }).success], [true, false], "ข้อความ");
  eq([...F.FIELD_KINDS].sort(), ["CHECKBOX", "DATE", "NUMBER", "SELECT", "TEXT"], "ชนิด"); for (const type of F.FIELD_KINDS) if (!ok({ ...base, type, ...(type === "SELECT" ? { options: { choices: ["ก"] } } : {}) })) throw new Error(type);
});

// ───────── เตือนก่อน ─────────
await test("ตัวเลือกเตือน = ของหน้าเว็บ ยกเว้น 1 สัปดาห์ที่เซิร์ฟเวอร์กวาดไม่ถึง · ช่วงกวาดในโค้ดเซิร์ฟเวอร์ตรงกับที่แอปถือ · ค่านอกรายการอยู่ในตัวเลือก", async () => {
  const web = [...read("src/components/kanban/CardBack.tsx").split("REMINDER_OPTIONS")[1].split("];")[0].matchAll(/value: "(\d*)"/g)].map((m) => (m[1] === "" ? null : Number(m[1])));
  eq(web, [...F.REMIND, 10080], "เว็บ"); eq(Number(/DUE_SOON_SCAN_MINUTES = (\d+)/.exec(read("src/lib/modules/kanban/reminders.ts"))[1]), F.REMIND_REACH, "ช่วงกวาด");
  eq([F.remindOptions(60), F.remindOptions(null), F.remindOptions(2160)], [[...F.REMIND], [...F.REMIND], [...F.REMIND, 2160]], "ตัวเลือก");
  eq([null, 0, 10, 60, 90, 1440, 2160, 2880, 10080, 20160, 1501].map((x) => F.remindText(x, "th")), ["ไม่เตือน", "ตรงเวลา", "10 นาที", "1 ชั่วโมง", "1 ชั่วโมง 30 นาที", "1 วัน", "1 วัน 12 ชั่วโมง", "2 วัน", "1 สัปดาห์", "2 สัปดาห์", "1 วัน 1 ชั่วโมง 1 นาที"], "คำ");
  eq([F.remindSay(60, "th"), F.remindSay(0, "th"), F.remindSay(1440, "en")], ["เตือน 1 ชั่วโมงก่อน", "เตือนตรงเวลา", "Remind 1 day before"], "บนการ์ด");
});
await test("เวลาเตือนที่บอก = รอบ cron แรกที่ตัวกวาดจริงส่ง (ทุกตัวเลือก + ค่าแปลก × กำหนดส่งตรง/ไม่ตรงชั่วโมง)", async () => {
  for (const due of ["2027-01-15T18:00:00", "2027-01-15T18:30:00", "2027-01-15T00:10:00", "2027-01-15T23:59:00"]) for (const min of [...F.REMIND.slice(1), 10, 90, 10080]) {
    db = memoryDb(seed()); useDb(db); const d = at(due); Object.assign(row("k1"), { dueAt: d, reminderMinutesBefore: min }); const from = +at("2027-01-06T00:00:00");
    let first = null; for (let t = from; t <= +d + 3 * HOUR && first === null; t += HOUR) { await sweepDueSoonReminders(new Date(t), { cardIds: ["k1"] }); if (db.T.outboxEvent?.some((e) => e.type === "kanban.card.due_soon")) first = t; }
    const mine = F.remindAt(+d, min, from); eq([new Date(mine.at).toISOString(), mine.past], [first && new Date(first).toISOString(), false], `${due} ก่อน ${min}`);
  }
}, 90_000);
await test("คำใต้ตัวเลือกเตือน: บอกเวลา · เลยเวลาแล้ว · นานเกินที่ระบบเตือนได้ · งานเสร็จแล้ว · ไม่เตือน = ไม่มีคำ", async () => {
  const d = +at("2026-12-31T18:00:00"), now = +at("2026-12-28T09:00:00"); const n = (m, t = now, done = false) => F.remindNote(d, m, t, done, "th");
  has(n(60), "พฤ. 31 ธ.ค. 17:00", "ปกติ"); has(n(10080), "อ. 29 ธ.ค. 18:00", "เร็วสุด 2 วันก่อน"); has(n(10080), "มากสุด 2 วัน", "บอกเพดาน"); has(n(1440, +at("2026-12-31T08:00:00")), "ถึงเวลาเตือนแล้ว", "เลย"); has(n(60, now, true), "เสร็จแล้ว", "เสร็จ"); eq(n(null), null, "ไม่เตือน");
});
await test("ตั้งเตือน: cards.update พร้อมรุ่นเนื้อหา · ขึ้นจอทันที · ฐานตรง · ไม่ส่งช่องอื่น · ไม่มีแถบย้อน", async () => {
  const k = await card(); const v = k.c.version; const go = gate(isWrite); k.v.store.setPlan({ remind: 60 }); await settle(); eq([k.c.remind, writes()], [60, ["PATCH /cards/k1"]], "ทันที"); await go();
  eq([sent()[0].body, row("k1").reminderMinutesBefore, k.c.remind, k.v.bar], [{ reminderMinutesBefore: 60, ifContentVersion: v }, 60, 60, null], "ผล"); if (k.c.version === v) throw new Error("รุ่นไม่ขยับ");
  k.v.store.setPlan({ remind: null }); await settle(80); eq([row("k1").reminderMinutesBefore, writes().length], [null, 2], "เอาออก"); k.v.store.setPlan({ remind: null }); k.v.store.setPlan({}); await settle(60); eq(writes().length, 2, "ค่าเดิม = ไม่ส่ง");
});
await test("เปลี่ยนวันพร้อมเตือน = คำขอเดียว · วันอย่างเดียว = cards.setDue เดิม · เอากำหนดส่งออก = เตือนหายทั้งจอและฐาน · ค่าแปลกคงอยู่เมื่อแก้อย่างอื่น", async () => {
  row("k1").reminderMinutesBefore = 2160; const k = await card(); const d = at("2026-12-30T18:00:00").toISOString(); eq(k.c.remind, 2160, "อ่านค่าแปลก");
  k.v.store.setPlan({ dueAt: d }); await settle(100); eq([writes(), sent()[0].body, k.c.remind, row("k1").reminderMinutesBefore], [["POST /cards/k1/due"], { dueAt: d }, 2160, 2160], "วันอย่างเดียว");
  const d2 = at("2026-12-31T09:00:00").toISOString(); k.v.store.setPlan({ dueAt: d2, remind: 0 }); await settle(100); const b = sent()[1]; eq([b.path, b.body.dueAt, b.body.reminderMinutesBefore, !!b.body.ifContentVersion, writes().length, row("k1").dueAt.toISOString()], ["/cards/k1", d2, 0, true, 2, d2], "พร้อมกัน");
  k.v.store.setPlan({ remind: 60 }); await settle(80); const go = gate(isWrite); k.v.store.setDue(null); await settle(); eq([k.c.dueAt, k.c.remind], [null, null], "ทันที"); await go(); eq([k.c.dueAt, k.c.remind, row("k1").dueAt, row("k1").reminderMinutesBefore], [null, null, null, null], "เอาออก");
});
await test("409: คนอื่นแก้ก่อน ⇒ ไม่เขียนทับ (วันและเตือน) · จอโหลดค่าล่าสุดของเขา · บอกว่ายังไม่ได้บันทึก · ทำซ้ำที่มากับชุดเดียวกันไม่ถูกส่ง · ตั้งอีกครั้งผ่าน", async () => {
  const k = await card(); Object.assign(row("k1"), { reminderMinutesBefore: 1440, dueAt: at("2026-12-29T10:00:00") });
  k.v.store.setPlan({ dueAt: at("2027-01-05T18:00:00").toISOString(), remind: 0, rule: "FREQ=DAILY" }); await settle(150);
  eq([row("k1").reminderMinutesBefore, row("k1").dueAt.toISOString(), row("k1").recurrenceRule, writes()], [1440, at("2026-12-29T10:00:00").toISOString(), null, ["PATCH /cards/k1"]], "ฐาน");
  eq([k.c.remind, k.c.dueAt, k.c.rule], [1440, at("2026-12-29T10:00:00").toISOString(), null], "จอ"); has(k.v.bar?.text, "ดูค่าล่าสุดแล้วตั้งอีกครั้ง", "แถบ"); eq([k.v.bar.bad, !!k.v.bar.undo], [true, false], "ชนิดแถบ");
  k.v.store.setPlan({ remind: 0 }); await settle(100); eq(row("k1").reminderMinutesBefore, 0, "ครั้งใหม่");
});
await test("คนอื่นเปลี่ยนการเตือนระหว่างที่เราเลื่อนวัน: เลื่อนวันแล้วจออ่านของจริง ⇒ ตั้งเตือนครั้งถัดไปไม่ทับโดยไม่เห็น", async () => {
  const k = await card(); row("k1").reminderMinutesBefore = 1440; k.v.store.setPlan({ dueAt: at("2027-01-05T18:00:00").toISOString() }); await settle(150); eq([k.c.remind, row("k1").reminderMinutesBefore], [1440, 1440], "เห็นของเขา");
});
await test("ล้ม (500): วัน เตือน ทำซ้ำ กลับเป็นของเดิม พร้อมเหตุ · ทำซ้ำไม่ถูกส่งเมื่อวันไม่ผ่าน", async () => {
  const k = await card(); net.cut = (q) => (q.method === "PATCH" ? E500 : null); const was = k.c.dueAt; const go = gate(isWrite); k.v.store.setPlan({ dueAt: at("2027-01-05T18:00:00").toISOString(), remind: 60, rule: "FREQ=DAILY" }); await settle(); eq([k.c.remind, k.c.rule], [60, "FREQ=DAILY"], "ทันที"); await go(); await settle(60);
  eq([k.c.dueAt, k.c.remind, k.c.rule, writes()], [was, null, null, ["PATCH /cards/k1"]], "กลับ"); has(k.v.bar.text, "ระบบขัดข้อง", "เหตุ");
});
await test("คำตอบหาย: ส่งซ้ำคีย์เดิม ฐานเขียนครั้งเดียว · กดรัวหลายค่า = ค่าสุดท้ายชนะ ทุกคำขออ้างรุ่นล่าสุด ไม่ชนกันเอง", async () => {
  const k = await card(); let n = 0; net.cut = (q) => (isWrite(q) && ++n === 1 ? "lost" : null); k.v.store.setPlan({ remind: 60 }); await settle(100); eq([new Set(sent().map((q) => q.key)).size, sent().length, row("k1").reminderMinutesBefore, k.c.remind], [1, 2, 60, 60], "คีย์");
  for (const m of [0, 1440, 2880]) k.v.store.setPlan({ remind: m }); await settle(200); eq([row("k1").reminderMinutesBefore, k.c.remind, k.v.bar], [2880, 2880, null], "รัว");
});
await test("วันก่อนวันเริ่ม: เหตุของเซิร์ฟเวอร์ถึงผู้ใช้ ค่าเดิมกลับ", async () => {
  row("k1").startAt = at("2026-12-24"); const k = await card(); k.v.store.setPlan({ dueAt: at("2026-12-20").toISOString(), remind: 60 }); await settle(120); has(k.v.bar.text, "วันเริ่ม", "เหตุ"); eq([k.c.remind, row("k1").reminderMinutesBefore], [null, null], "กลับ");
});

// ───────── ทำซ้ำ: กฎ ─────────
const DUES = ["2026-12-25T18:00:00", "2027-01-31T09:30:00", "2028-02-29T00:05:00", "2027-02-28T23:59:00", "2026-12-30T06:59:00"];
const offered = (day) => [...["daily", "weekly", "biweekly", "monthly"].map((kind) => ({ kind })), { kind: "weekly", days: ["MO", "WE", "FR"] }, { kind: "biweekly", days: ["TU", "SU"] }, { kind: "weekly", days: ["MO", "TU", "WE", "TH", "FR", "SA", "SU"] }].map((p) => ({ p, ...F.repeatDraft(null, p, day) }));
await test("กฎทุกแบบที่เสนอผ่านตัวตรวจจริง · อ่านกลับได้ตัวเลือกเดิม · แบบของหน้าเว็บอ่านออกและหน้าเว็บอ่านของแอปออก", async () => {
  const recur = read("src/components/kanban/CardBack.tsx"); const web = [...recur.split("recurOptionOf =")[1].split("};")[0].matchAll(/if \(\/(.+?)\/\.test\(rule\)\) return "(\w+)"/g)].map((m) => [new RegExp(m[1]), m[2]]); eq(web.length, 4, "แบบของเว็บ");
  for (const due of DUES) { const day = due.slice(0, 10); for (const x of offered(day)) {
    const p = R.parseRecurrenceRule(x.rule), mine = F.readRule(x.rule); eq([p.freq, p.interval, p.byDay ?? [], p.byMonthDay ?? 0], [mine.freq, mine.every, mine.days, mine.date], x.rule);
    eq(F.repeatDraft(x.rule, null, day).kind, x.p.kind, `อ่านกลับ ${x.rule}`); eq(F.repeatDraft(x.rule, x.p, day).changed, false, "แตะค่าเดิม"); if (!x.p.days) eq(web.find(([re]) => re.test(x.rule))?.[1], x.p.kind, `เว็บ ${x.rule}`);
    const sch = S.ops.find((o) => o.id === "cards.recurrence.set").input; if (!sch.safeParse({ rule: x.rule }).success) throw new Error("รูปคำขอ");
  } }
  for (const bad of ["", "FREQ=YEARLY", "FREQ=WEEKLY", "FREQ=WEEKLY;BYDAY=XX", "FREQ=MONTHLY;BYMONTHDAY=32", "FREQ=MONTHLY", "FREQ=DAILY;INTERVAL=0", "FREQ=DAILY;INTERVAL=1.5", "DAILY"]) { let ok = true; try { R.parseRecurrenceRule(bad); } catch { ok = false; } eq([ok, F.readRule(bad)], [false, null], `ผิด ${bad}`); }
});
await test("ครั้งถัดไปที่บอก = วันที่ตัวกวาดจริงสร้างการ์ด (เดิน cron ตีสามทีละวัน) · กำหนดส่งของใบใหม่ตรงวันและเวลา · ข้ามเดือน/สิ้นเดือน/ปีอธิกสุรทิน/ใกล้เที่ยงคืน", async () => {
  const extra = ["FREQ=DAILY;INTERVAL=3", "FREQ=WEEKLY;INTERVAL=3;BYDAY=MO,TH", "FREQ=MONTHLY;BYMONTHDAY=31", "FREQ=MONTHLY;BYMONTHDAY=30", "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=31", "FREQ=MONTHLY;BYMONTHDAY=1"]; let n = 0;
  for (const due of DUES) for (const rule of new Set([...offered(due.slice(0, 10)).map((x) => x.rule), ...extra])) for (const now of [+at(due) - 3 * DAY, +at(`${due.slice(0, 10)}T02:59:00`), +at(`${due.slice(0, 10)}T03:01:00`), +at(due) + 40 * DAY, +at(`${bkkDay(+at(due) + 9 * DAY)}T01:00:00`)]) {
    db = memoryDb(seed()); useDb(db); db.T.kanbanCard = [Object.assign(row("k1"), { dueAt: at(due), recurrenceRule: rule })]; let made = null;
    let tick = Math.floor(now / DAY) * DAY + 20 * HOUR; if (tick <= now) tick += DAY; if (tick - DAY > now) tick -= DAY;
    for (let i = 0; i < 130 && !made; i++, tick += DAY) if (await R.sweepRecurringCards(new Date(tick), { parentIds: ["k1"] })) made = db.T.kanbanCard.find((c) => c.recurrenceParentId === "k1");
    const day = F.nextRepeat(rule, +at(due), now); eq(day, made && bkkDay(made.dueAt), `${rule} ส่ง ${due} ตอนนี้ ${new Date(now).toISOString()}`); eq(new Date(+made.dueAt + 7 * HOUR).toISOString().slice(11, 16), due.slice(11, 16), "เวลา"); n++;
  }
  if (n < 200) throw new Error(`น้อยไป ${n}`);
}, 120_000);
await test("ยังไม่ถึงกำหนดส่ง: ตรงกับ nextOccurrence ของเซิร์ฟเวอร์ · cron รายวันยังเป็น 20:00 UTC และรายชั่วโมงยังต้นชั่วโมง (คำบอกในแอปอิงสองค่านี้)", async () => {
  for (const due of DUES) for (const x of offered(due.slice(0, 10))) eq(F.nextRepeat(x.rule, +at(due), +at(due) - 5 * DAY), bkkDay(R.nextOccurrence(x.rule, at(due))), `${x.rule} ${due}`);
  const c = JSON.parse(read("vercel.json")).crons; eq([c.find((x) => x.path === "/api/cron/tick").schedule, c.find((x) => x.path === "/api/cron/hourly").schedule], ["0 20 * * *", "0 * * * *"], "cron"); has(read("src/lib/platform/cron.ts"), "sweepRecurringCards(now)", "อยู่ในรอบวัน");
});
await test("ร่างในแผ่น: วันที่ไม่ได้แตะตามวันส่งที่เลือก · วันสุดท้ายเอาออกไม่ได้ · กฎนอกรายการคงไว้จนกว่าจะเลือกใหม่ · รายเดือนเดิมไม่ขยับเองเมื่อเลื่อนวัน", async () => {
  eq([F.repeatDraft(null, { kind: "weekly" }, "2026-12-25").rule, F.repeatDraft(null, { kind: "weekly" }, "2026-12-28").rule, F.repeatDraft(null, { kind: "monthly" }, "2026-12-28").rule], ["FREQ=WEEKLY;BYDAY=FR", "FREQ=WEEKLY;BYDAY=MO", "FREQ=MONTHLY;BYMONTHDAY=28"], "ตามวันส่ง");
  eq([F.flipDay(["MO"], "MO"), F.flipDay(["FR"], "MO"), F.flipDay(["MO", "FR"], "FR"), F.flipDay(["FR"], "SU")], [["MO"], ["MO", "FR"], ["MO"], ["FR", "SU"]], "แตะวัน");
  for (const r of ["FREQ=DAILY;INTERVAL=3", "FREQ=WEEKLY;INTERVAL=4;BYDAY=MO", "FREQ=MONTHLY;INTERVAL=2;BYMONTHDAY=5", "FREQ=MONTHLY;BYMONTHDAY=15", "อะไรก็ไม่รู้"]) { const d = F.repeatDraft(r, null, "2026-12-28"); eq([d.kind, d.rule, d.changed], ["kept", r, false], r); }
  eq(F.repeatDraft("BYDAY=MO;FREQ=WEEKLY", { kind: "weekly" }, "2026-12-25").changed, false, "ความหมายเดิม"); eq(F.repeatDraft("FREQ=WEEKLY;BYDAY=MO,WE", { kind: "biweekly" }, "2026-12-25").rule, "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE", "คงวันที่เลือกไว้");
  eq(["FREQ=DAILY", "FREQ=DAILY;INTERVAL=2", "FREQ=WEEKLY;BYDAY=MO", "FREQ=WEEKLY;BYDAY=MO,WE,SU", "FREQ=WEEKLY;INTERVAL=2;BYDAY=TH", "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA,SU", "FREQ=MONTHLY;BYMONTHDAY=15", "FREQ=MONTHLY;INTERVAL=3;BYMONTHDAY=1", null].map((r) => F.repeatText(r, "th")), ["ทุกวัน", "ทุก 2 วัน", "ทุกวันจันทร์", "ทุกวัน จ. พ. อา.", "ทุก 2 สัปดาห์ วันพฤหัสบดี", "ทุกวัน", "ทุกเดือน วันที่ 15", "ทุก 3 เดือน วันที่ 1", "ไม่ซ้ำ"], "คำ");
  has(F.repeatNote("FREQ=MONTHLY;BYMONTHDAY=31", +at("2027-01-31T09:30:00"), +at("2027-01-20"), "th"), "อา. 28 ก.พ.", "สิ้นเดือน"); has(F.repeatNote("FREQ=MONTHLY;BYMONTHDAY=31", +at("2027-01-31T09:30:00"), +at("2027-01-20"), "th"), "วันสุดท้ายของเดือน", "บอกเดือนสั้น"); has(F.repeatNote("FREQ=DAILY", +at("2027-01-31T09:30:00"), +at("2027-01-20"), "th"), "กำหนดส่ง 09:30", "เวลา");
});

// ───────── ทำซ้ำ: การ์ด ─────────
await test("ตั้งทำซ้ำ: cards.recurrence.set · ขึ้นจอทันที · ล้างได้ · ล้มแล้วกลับ + เหตุ · ไม่มีแถบย้อน · ค่าเดิม = ไม่ส่ง", async () => {
  const k = await card(); const go = gate(isWrite); k.v.store.setPlan({ rule: "FREQ=WEEKLY;BYDAY=MO" }); await settle(); eq(k.c.rule, "FREQ=WEEKLY;BYDAY=MO", "ทันที"); await go(); eq([writes(), sent()[0].body, row("k1").recurrenceRule, k.v.bar], [["PUT /cards/k1/recurrence"], { rule: "FREQ=WEEKLY;BYDAY=MO" }, "FREQ=WEEKLY;BYDAY=MO", null], "ผล");
  k.v.store.setPlan({ rule: "FREQ=WEEKLY;BYDAY=MO" }); await settle(60); eq(writes().length, 1, "ค่าเดิม"); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.store.setPlan({ rule: null }); await settle(100); eq(k.c.rule, "FREQ=WEEKLY;BYDAY=MO", "กลับ"); has(k.v.bar.text, "ระบบขัดข้อง", "เหตุ"); net.cut = null; k.v.store.setPlan({ rule: null }); await settle(100); eq([k.c.rule, row("k1").recurrenceRule], [null, null], "ล้าง");
});
await test("การ์ดยังไม่มีกำหนดส่ง: วันไปก่อน กฎตามหลัง ผ่านทั้งคู่ (สลับกัน = เซิร์ฟเวอร์ปฏิเสธ) · เอากำหนดส่งออก กฎยังอยู่บนการ์ดตามเซิร์ฟเวอร์", async () => {
  row("k1").dueAt = null; const alone = await S.call({ method: "PUT", path: "/cards/k1/recurrence", body: { rule: "FREQ=DAILY" }, key: "x" }); if (alone.status < 400) throw new Error("เซิร์ฟเวอร์รับกฎโดยไม่มีวัน");
  const k = await card(); k.v.store.setPlan({ dueAt: at("2026-12-30T18:00:00").toISOString(), remind: 60, rule: "FREQ=DAILY" }); await settle(150); eq([writes(), row("k1").recurrenceRule, row("k1").reminderMinutesBefore, k.v.bar], [["PATCH /cards/k1", "PUT /cards/k1/recurrence"], "FREQ=DAILY", 60, null], "ลำดับ");
  k.v.store.setDue(null); await settle(120); eq([k.c.rule, row("k1").recurrenceRule], ["FREQ=DAILY", "FREQ=DAILY"], "กฎยังอยู่"); eq(await R.sweepRecurringCards(at("2027-01-03T03:00:00"), { parentIds: ["k1"] }), 0, "แต่ไม่ทำงาน");
});
await test("ใบสะท้อน: เห็นกฎ/เตือน/ช่องของต้นฉบับ · ตั้งเตือนและกรอกช่องผ่านใบนี้ลงที่ต้นฉบับ · ไม่มีปุ่มทำซ้ำ (เซิร์ฟเวอร์ตอบว่าล้างแล้วทั้งที่ต้นฉบับยังซ้ำ)", async () => {
  Object.assign(row("k1"), { recurrenceRule: "FREQ=DAILY", reminderMinutesBefore: 60 }); const k = await card("m1"); eq([k.c.rule, k.c.remind, k.d.can.repeat, k.c.fields.length, k.d.can.fields], ["FREQ=DAILY", 60, false, 5, true], "เห็น");
  k.v.store.setPlan({ rule: null }); await settle(60); eq(writes(), [], "สั่งตรงก็ไม่ส่ง"); const a = await S.call({ method: "PUT", path: "/cards/m1/recurrence", body: { rule: null }, key: "y" }); eq([a.status, row("k1").recurrenceRule], [200, "FREQ=DAILY"], "เหตุที่ปิด");
  k.v.store.setPlan({ remind: 1440 }); await k.v.store.setField("fa", "081"); await settle(100); eq([row("k1").reminderMinutesBefore, val("k1", "fa").valueText, k.c.remind], [1440, "081", 1440], "ลงต้นฉบับ");
});
await test("ใบที่เกิดจากงานซ้ำ: บอกชื่อใบแม่ · ไม่มีปุ่มทำซ้ำ (เซิร์ฟเวอร์รับแต่ตัวกวาดข้ามใบลูก) · มองไม่เห็นใบแม่ = ไม่บอกชื่อ", async () => {
  const k = await card("kid"); eq([k.c.bornFrom, k.d.can.repeat], [{ title: "ต่อทะเบียนเรือ" }, false], "ลูก"); Object.assign(row("kid"), { recurrenceRule: "FREQ=DAILY" }); eq(await R.sweepRecurringCards(at("2027-01-03T03:00:00"), { parentIds: ["kid"] }), 0, "ไม่ซ้ำจริง");
  Object.assign(row("k2"), { boardId: "b9" }); await k.v.reload(); await settle(60); eq(k.c.bornFrom, { title: null }, "ซ่อนชื่อ");
});
await test("เซิร์ฟเวอร์ไม่มีคำสั่งทำซ้ำ = บอก แล้วซ่อนปุ่ม ส่วนอื่นยังแก้ได้", async () => {
  const k = await card(); net.cut = (q) => (/recurrence/.test(q.path) ? NOOP : null); k.v.store.setPlan({ rule: "FREQ=DAILY" }); await settle(120); has(k.v.bar.text, "เปิดแบบเว็บ", "บอก"); eq([k.d.can.repeat, k.c.rule, k.d.can.edit], [false, null, true], "ซ่อน");
});

// ───────── สิทธิ์ ─────────
async function real(who, q) { const keep = db; const d = memoryDb(seed()); useDb(d); const w = globalThis.__who; globalThis.__who = who; const a = await S.call({ key: `k${Math.random()}`, ...q }); globalThis.__who = w; useDb(keep); return a.status < 400; }
for (const [who, may, admin] of [["u1", true, true], ["u2", true, true], ["u3", true, false], ["u4", true, true], ["u6", false, false], ["u7", false, false]]) await test(`ตารางสิทธิ์ ${who}: ปุ่มที่แสดงตรงกับที่เซิร์ฟเวอร์ยอมจริงทุกคำสั่ง`, async () => {
  as(who); const k = await card();
  const c = [await real(who, { method: "PATCH", path: "/cards/k1", body: { reminderMinutesBefore: 60 } }), await real(who, { method: "PUT", path: "/cards/k1/recurrence", body: { rule: "FREQ=DAILY" } }), await real(who, { method: "PUT", path: "/cards/k1/fields/fa", body: { value: "x" } })];
  eq([k.d.can.edit, k.d.can.repeat, k.d.can.fields], c, "การ์ด"); eq(c, [may, may, may], "ตาราง"); eq(k.c.fields.length, 5, "ผู้ดูก็เห็นค่า");
  if (!may) { k.v.store.setPlan({ remind: 60, rule: "FREQ=DAILY" }); await k.v.store.setField("fa", "x"); k.v.openSheet("field", "fa"); await settle(60); eq([writes(), k.c.remind], [[], null], "สั่งตรงก็ไม่ส่ง"); }
  const s = await settings(); const f = [await real(who, { method: "POST", path: "/boards/b1/fields", body: { name: "ใหม่", type: "TEXT" } }), await real(who, { method: "PATCH", path: "/fields/fa", body: { name: "ใหม่" } }), await real(who, { method: "DELETE", path: "/fields/fa" }), await real(who, { method: "PUT", path: "/boards/b1/fields/order", body: { fieldIds: ["fb", "fa", "fc", "fd", "fe"] } })];
  eq(f, [admin, admin, admin, admin], "เซิร์ฟเวอร์"); eq([s.d.can.fields, s.l.length], [admin, 5], "จอช่องข้อมูล"); const all = await settings("all"); eq(Array.isArray(all.d.fields), admin, "แถวในตั้งค่าเฉพาะผู้ดูแล");
});

// ───────── ค่าของช่อง ─────────
await test("ค่าที่แสดง: ตัวเลขและวันที่ตรงกับ display ของเซิร์ฟเวอร์ · ว่าง = ขีด · อังกฤษใช้ปี ค.ศ. · ชนิดที่ไม่รู้จัก = คำของเซิร์ฟเวอร์ แก้ไม่ได้", async () => {
  const put = async (id, value) => (await S.call({ method: "PUT", path: `/cards/k1/fields/${id}`, body: { value }, key: `${Math.random()}` })).json.data; const mine = (r) => F.fieldText(F.cardFieldOf(r), "th");
  for (const options of [{ unit: "บาท", decimals: 2 }, { unit: "บาท" }, { unit: "กก." }, {}, { decimals: 0 }, { decimals: 4 }, { decimals: 1 }]) { db.T.kanbanCustomField.find((x) => x.id === "fb").options = options; for (const n of [0, 5, 1234, 1234.5, -1234567.891, 0.05, 1.5, 999.999, 100]) { const r = await put("fb", n); eq(mine(r), r.display, `${n} ${JSON.stringify(options)}`); } }
  for (const d of ["2027-01-01", "2026-12-31", "2028-02-29"]) { const r = await put("fc", F.dateValue(d)); eq([mine(r), F.dateValue(d)], [r.display, `${bkkDay(+at(`${d}T00:00:00`) - DAY)}T17:00:00.000Z`], d); }
  eq([null, true, false].map((value) => F.fieldText({ kind: "CHECKBOX", options: {}, value }, "th")), ["—", "ติ๊กแล้ว", "ยังไม่ติ๊ก"], "ติ๊ก"); eq(F.fieldText({ kind: "DATE", options: {}, value: F.dateValue("2027-01-05") }, "en"), "5 Jan 2027", "อังกฤษ");
  const odd = F.cardFieldOf({ fieldId: "x", name: "y", type: "USER", value: "u1", display: "สมชาย" }); eq([odd.kind, F.fieldText(odd, "th")], [null, "สมชาย"], "ไม่รู้จัก");
});
await test("ที่พิมพ์ → ค่าที่ส่ง: เลขไทย จุลภาคถูกที่ · จุลภาคแบบทศนิยม ตัวอักษร ทศนิยมเกิน ยาวเกิน = ไม่ส่ง · ว่าง = ล้าง · ทุกค่าที่ผ่านเซิร์ฟเวอร์รับและเก็บตรง", async () => {
  const ok = [["1,234.50", 1234.5], ["๑๒๓.๕", 123.5], ["-5", -5], ["0", 0], ["-0", 0], [" 12 ", 12], [".5", 0.5], ["5.", 5], ["007", 7], ["1.2300000", 1.23], ["99999999999999", 99999999999999], ["", null], ["  ", null]]; for (const [x, want] of ok) { const r = F.typedNumber(x); eq([r.ok, r.value, Object.is(r.value, -0)], [true, want, false], x); if (want !== null) { const a = await S.call({ method: "PUT", path: "/cards/k1/fields/fb", body: { value: r.value }, key: `n${Math.random()}` }); eq([a.status, a.json.data.value], [200, want], `เซิร์ฟเวอร์ ${x}`); } }
  for (const [x, why] of [["1,5", "fieldNotNumber"], ["1,23,456", "fieldNotNumber"], ["abc", "fieldNotNumber"], ["1e5", "fieldNotNumber"], [".", "fieldNotNumber"], ["-", "fieldNotNumber"], ["1.2.3", "fieldNotNumber"], ["Infinity", "fieldNotNumber"], ["1.23456", "fieldDecimals"], ["999999999999999", "fieldBig"], ["9999999999999.123", "fieldBig"]]) eq(F.typedNumber(x), { ok: false, why }, x);
  eq([F.typedText("  สวัสดี \n"), F.typedText(" "), F.typedText("ก".repeat(501)).ok], [{ ok: true, value: "สวัสดี" }, { ok: true, value: null }, false], "ข้อความ");
  eq([F.typedChoices("สูง\n กลาง \n\nสูง"), F.typedChoices(" \n"), F.typedChoices(Array.from({ length: 51 }, (_, i) => i).join("\n")), F.typedChoices("ก".repeat(61))], [{ ok: true, choices: ["สูง", "กลาง"] }, { ok: false, why: "choicesNone" }, { ok: false, why: "choicesMany" }, { ok: false, why: "choiceLong" }], "ตัวเลือก");
});
const VALUES = { fa: ["081-234", "valueText", "081-234"], fb: [1500.5, "valueNumber", 1500.5], fc: [new Date("2027-03-04T17:00:00Z").toISOString(), "valueDate", "2027-03-04T17:00:00.000Z"], fd: ["กลาง", "valueOption", "กลาง"], fe: [true, "valueBool", true] };
for (const [id, name, type] of FIELDS) await test(`กรอก ${type}: ขึ้นจอทันที · ฐานตรง · ล้างได้ · ค่าเดิม = ไม่ส่ง · ผิดชนิดเซิร์ฟเวอร์ไม่รับและค่าเดิมกลับ`, async () => {
  const [v, col, want] = VALUES[id]; const k = await card(); eq([k.f(id).name, k.f(id).kind, k.f(id).value], [name, type, null], "ว่าง"); const go = gate(isWrite); void k.v.store.setField(id, v); await settle(); eq(k.f(id).value, v, "ทันที"); await go();
  const got = val("k1", id)[col]; eq([got instanceof Date ? got.toISOString() : got, k.f(id).value, sent()[0].body, writes(), k.v.bar], [want, want, { value: v }, [`PUT /cards/k1/fields/${id}`], null], "ผล");
  await k.v.store.setField(id, v); eq(writes().length, 1, "ค่าเดิม"); const wrong = { TEXT: 5, NUMBER: "ห้า", DATE: "ไม่ใช่วัน", SELECT: "ไม่มีข้อนี้", CHECKBOX: "ใช่" }[type]; let err = null; await k.v.store.setField(id, wrong, true).catch((e) => (err = e)); await settle(80); eq([!!err, k.f(id).value, k.v.bar], [true, want, null], "ผิดชนิด (แผ่นแสดงเหตุเอง)");
  await k.v.store.setField(id, null); await settle(60); eq([val("k1", id), k.f(id).value], [null, null], "ล้าง"); await k.v.reload(); await settle(40); eq(k.f(id).value, null, "โหลดใหม่");
});
await test("กรอกล้ม (500): ค่าเดิมกลับ บอกบนแถบ (แผ่นที่ปิดไปแล้ว) หรือโยนให้แผ่นที่ค้างอยู่ ไม่บอกซ้ำสองที่ · คำตอบหาย = คีย์เดิม", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fd", body: { value: "สูง" }, key: "s" }); const k = await card(); net.cut = (q) => (isWrite(q) ? E500 : null); await k.v.store.setField("fd", "ต่ำ").catch(() => {}); await settle(80); eq(k.f("fd").value, "สูง", "กลับ"); has(k.v.bar.text, "ระบบขัดข้อง", "แถบ"); k.v.closeBar(); await settle(); let err = null; await k.v.store.setField("fa", "x", true).catch((e) => (err = e)); await settle(80); eq([err?.status, k.v.bar], [500, null], "แผ่นค้าง");
  let n = 0; net.cut = (q) => (isWrite(q) && ++n === 1 ? "lost" : null); net.asked = []; await k.v.store.setField("fa", "y"); await settle(60); eq([sent().length, new Set(sent().map((q) => q.key)).size, k.f("fa").value], [2, 1, "y"], "คีย์");
});
await test("กดรัว: ค่าสุดท้ายชนะทั้งจอและฐาน · ผลโหลดที่อ่านก่อนเขียนไม่ทับค่าใหม่", async () => {
  const k = await card(); for (const x of ["สูง", "กลาง", "ต่ำ"]) void k.v.store.setField("fd", x); await settle(150); eq([k.f("fd").value, val("k1", "fd").valueOption], ["ต่ำ", "ต่ำ"], "รัว");
  const go = gate((q) => q.method === "GET" && q.path === "/cards/k1"); void k.v.reload(); await settle(); await k.v.store.setField("fd", "สูง"); await settle(); eq(k.f("fd").value, "สูง", "ระหว่างโหลด"); await go(); eq(k.f("fd").value, "สูง", "โหลดเก่าไม่ทับ");
});
await test("ช่องถูกลบขณะการ์ดเปิดค้าง: กรอก = บอกว่าช่องถูกลบ เอาออกจากจอ ไม่พัง · แผ่นที่เปิดอยู่ปิดเอง · บอร์ดไม่มีช่อง = ไม่มีรายการ", async () => {
  const k = await card(); db.T.kanbanCustomField = db.T.kanbanCustomField.filter((x) => x.id !== "fa"); k.v.openSheet("field", "fa"); await settle(); eq(k.v.sheet, "field", "เปิด"); await k.v.store.setField("fa", "x", true); await settle(80); eq([k.f("fa"), k.v.sheet], [undefined, null], "หาย"); has(k.v.bar.text, "ถูกลบไปแล้ว", "บอก");
  db.T.kanbanCustomField = []; await k.v.reload(); await settle(60); eq([k.c.fields, k.d.can.fields], [[], false], "ไม่มีช่อง");
});
await test("ตัวเลือกที่ถูกเอาออกไปแล้ว: การ์ดยังแสดงคำเดิม", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fd", body: { value: "สูง" }, key: "s" }); db.T.kanbanCustomField.find((x) => x.id === "fd").options = { choices: ["ด่วน", "ปกติ"] }; const k = await card(); eq([F.fieldText(k.f("fd"), "th"), k.f("fd").options.choices], ["สูง", ["ด่วน", "ปกติ"]], "คงอยู่");
});

// ───────── จอช่องข้อมูล ─────────
await test("สร้างทุกชนิด → แก้ → กรอกค่าบนการ์ดที่เปิดค้าง → ลบ ต่อเนื่องทันทีโดยไม่โหลดใหม่เอง · การ์ดที่เปิดค้างเห็นตามทุกขั้น", async () => {
  as("u2"); const k = await card(), s = await settings(); let n = 5;
  for (const kind of F.FIELD_KINDS) { const f = { name: `ใหม่ ${kind}`, kind, show: false, ...(kind === "SELECT" ? { options: { choices: ["ก", "ข"] } } : kind === "NUMBER" ? { options: { unit: "ใบ" } } : {}) }; await s.s.addField(f); await settle(80); const made = s.one(f.name); eq([/^new-/.test(made.id), made.kind, made.show, k.c.fields.length], [false, kind, false, ++n], kind);
    await s.s.editField(made.id, { name: `${f.name} แก้`, show: true }); await k.v.store.setField(made.id, { TEXT: "ค่า", NUMBER: 3, DATE: F.dateValue("2027-01-01"), SELECT: "ข", CHECKBOX: true }[kind]); await settle(80); eq([s.one(`${f.name} แก้`)?.show, F.fieldText(k.f(made.id), "th"), k.f(made.id).name], [true, { TEXT: "ค่า", NUMBER: "3 ใบ", DATE: "1 ม.ค. 2570", SELECT: "ข", CHECKBOX: "ติ๊กแล้ว" }[kind], `${f.name} แก้`], `แก้ ${kind}`); }
  const id = s.l[5].id; s.s.dropField(id); await settle(120); eq([s.l.length, k.f(id), val("k1", id), k.v.error], [9, undefined, null, null], "ลบ ค่าหายจริง"); eq([s.v.bar, k.v.bar], [null, null], "ไม่มีข้อผิดพลาด");
});
await test("แก้: ส่งเฉพาะที่เปลี่ยน · หน่วยใหม่ไม่ทำทศนิยมหาย · ไม่แก้ = ไม่ส่ง · ชื่อซ้ำ = เหตุของเซิร์ฟเวอร์และชื่อเดิมกลับ", async () => {
  as("u2"); const s = await settings(); const b = s.l[1]; await s.s.editField("fb", { name: b.name, show: b.show }); eq(writes(), [], "ไม่แก้"); await s.s.editField("fb", { name: b.name, show: b.show, options: { unit: "ดอลลาร์", decimals: 2 } }); eq([sent()[0].body, db.T.kanbanCustomField[1].options], [{ options: { unit: "ดอลลาร์", decimals: 2 } }, { unit: "ดอลลาร์", decimals: 2 }], "หน่วย");
  let err = null; await s.s.editField("fa", { name: "ยอดเงิน", show: true }).catch((e) => (err = e)); await settle(80); has(err?.detail, "มีฟิลด์ชื่อ", "ซ้ำ"); eq([s.l[0].name, F.sameName(s.l, "ยอดเงิน", "fa"), F.sameName(s.l, "ยอดเงิน", "fb")], ["เบอร์ลูกค้า", true, false], "กลับ");
});
await test("เรียงลำดับ: กดรัวหลายครั้ง = ลำดับสุดท้ายถูกทั้งจอ ฐาน และการ์ด · สุดขอบ = ไม่ส่ง · ทุกคำขอส่งครบทุกช่อง · ล้มแล้วกลับ + เหตุ", async () => {
  as("u2"); const k = await card(), s = await settings(); const ids = () => s.l.map((x) => x.id).join(); s.s.shiftField("fe", -1); s.s.shiftField("fe", -1); s.s.shiftField("fa", 1); await settle(); eq(ids(), "fb,fa,fe,fc,fd", "จอทันที"); await settle(200);
  eq([ids(), [...db.T.kanbanCustomField].sort((a, b) => a.sortOrder - b.sortOrder).map((x) => x.id).join(), k.c.fields.map((x) => x.id).join(), sent().map((q) => q.body.fieldIds.length)], ["fb,fa,fe,fc,fd", "fb,fa,fe,fc,fd", "fb,fa,fe,fc,fd", [5, 5, 5]], "ผล"); const n = writes().length; s.s.shiftField("fb", -1); s.s.shiftField("fd", 1); await settle(40); eq(writes().length, n, "สุดขอบ");
  net.cut = (q) => (isWrite(q) ? E500 : null); s.s.shiftField("fb", 1); await settle(100); eq(ids(), "fb,fa,fe,fc,fd", "กลับ"); has(s.v.bar.text, "ระบบขัดข้อง", "เหตุ");
});
await test("เรียงขณะคนอื่นเพิ่มช่อง: เซิร์ฟเวอร์ไม่รับรายการไม่ครบ ⇒ ลำดับไม่เพี้ยน จอโหลดช่องใหม่มา", async () => {
  as("u2"); const s = await settings(); db.T.kanbanCustomField.push({ ...db.T.kanbanCustomField[0], id: "fz", name: "ของคนอื่น", sortOrder: 5 }); s.s.shiftField("fa", 1); await settle(150); eq([s.l.map((x) => x.id).join(), !!s.v.bar?.bad], ["fa,fb,fc,fd,fe,fz", true], "จอ");
});
await test("ช่องที่กำลังสร้าง: ยังไม่มี id จริง เลื่อน/ลบไม่ได้ · กดสร้างรัว = ช่องเดียว · คำตอบหาย = ไม่ได้ช่องซ้ำ", async () => {
  as("u2"); const s = await settings(); const go = gate(isWrite); const f = { name: "ก", kind: "TEXT", show: false }; void s.s.addField(f); void s.s.addField(f); await settle(); const id = s.l.at(-1).id; eq([F.isFresh(s.l.at(-1)), s.l.length], [true, 6], "กำลังสร้าง"); s.s.shiftField(id, -1); s.s.shiftField("fe", 1); await settle(); await go(); eq(writes(), ["POST /boards/b1/fields"], "คำสั่งเดียว");
  let n = 0; net.cut = (q) => (isWrite(q) && ++n === 1 ? "lost" : null); await s.s.addField({ ...f, name: "ข" }); await settle(80); eq(db.T.kanbanCustomField.filter((x) => x.name === "ข").length, 1, "ไม่ซ้ำ");
});
await test("ครบ 20 ช่อง: เซิร์ฟเวอร์ไม่รับช่องที่ 21 และเหตุถึงแผ่น", async () => {
  as("u2"); for (let i = 5; i < 20; i++) db.T.kanbanCustomField.push({ ...db.T.kanbanCustomField[0], id: `x${i}`, name: `x${i}`, sortOrder: i }); const s = await settings(); let err = null; await s.s.addField({ name: "เกิน", kind: "TEXT", show: false }).catch((e) => (err = e)); await settle(60); has(err?.detail, "สูงสุด 20", "เหตุ"); eq(s.l.length, 20, "ไม่เพิ่ม");
});
await test("เซิร์ฟเวอร์ไม่ให้ดู/ไม่มีคำสั่ง: จอช่องข้อมูลบอกว่าไม่มีสิทธิ์ แถวในตั้งค่าหาย ส่วนอื่นของตั้งค่ายังใช้ได้ · เน็ตสะดุด = ไม่ใช่ไม่มีสิทธิ์", async () => {
  as("u2"); for (const how of [E403(), E403("forbidden"), NOOP]) { net.cut = (q) => (/\/fields$/.test(q.path) ? how : null); const s = await settings(), a = await settings("all"); eq([s.d.noFields, s.d.fields, s.d.can.fields, a.d.noFields, a.d.labels !== null, a.d.can.fields], [true, null, false, true, true, false], how.error.code); }
  net.cut = (q) => (/\/fields$/.test(q.path) ? E500 : null); const s = await settings(), a = await settings("all"); eq([s.d, !!s.v.error, a.d.noFields, a.d.fields], [null, true, undefined, null], "500");
});
await test("สิทธิ์ถูกลดขณะจอเปิด: 403 = บอก ปิดปุ่ม ค่าเดิมกลับ", async () => {
  as("u2"); const s = await settings(); net.cut = (q) => (isWrite(q) ? E403("forbidden") : null); s.s.dropField("fa"); await settle(100); eq([s.l.length, s.d.can.fields], [5, false], "กลับ"); has(s.v.bar.text, "ช่องข้อมูล", "บอก");
});
await test("บอร์ดถูกเก็บขณะเปิดการ์ด: เตือน/ทำซ้ำ/กรอกช่อง ไม่ถูกเขียน จอรู้ว่าอยู่ในคลัง ปุ่มหาย ไม่วน · จอช่องข้อมูลรู้ด้วย", async () => {
  for (const [i, run] of [(k) => k.v.store.setPlan({ remind: 60 }), (k) => k.v.store.setPlan({ rule: "FREQ=DAILY" }), (k) => void k.v.store.setField("fa", "x").catch(() => {})].entries()) {
    db = memoryDb(seed()); useDb(db); const k = await card(); const b = db.T.kanbanBoard.find((x) => x.id === "b1"); Object.assign(b, { status: "ARCHIVED", archivedAt: new Date() }); run(k); await settle(150); eq([!!k.d.shelved, k.d.can.edit, k.d.can.repeat, k.d.can.fields, row("k1").reminderMinutesBefore, row("k1").recurrenceRule, val("k1", "fa")], [true, false, false, false, null, null, null], `คำสั่ง ${i}`); const n = net.asked.length; await settle(200); eq(net.asked.length, n, "ไม่วน"); await k.unmount();
  }
  as("u2"); const s = await settings(); eq(s.d.archived, true, "จอช่อง");
});
await test("การ์ดในคลัง: อ่านได้ ไม่มีปุ่ม", async () => {
  Object.assign(row("k1"), { status: "ARCHIVED", archivedAt: new Date(), recurrenceRule: "FREQ=DAILY" }); const k = await card(); eq([k.c.fields.length, k.c.rule, k.d.can.edit, k.d.can.repeat, k.d.can.fields], [5, "FREQ=DAILY", false, false, false], "จอ");
});
await test("ปิดการ์ดก่อนรู้ผล: คำสั่งยังส่งจนจบ ล้มแล้วจออื่นได้ข่าว ไม่พัง", async () => {
  const k = await card(); const late = []; const off = F.onLate(`u3:${shop}`, null, (l) => late.push(...l)); const go = gate(isWrite); net.cut = (q) => (isWrite(q) ? E500 : null); void k.v.store.setField("fa", "x").catch(() => {}); await settle(); await k.unmount(); await go(); await settle(60); off(); eq(late.map((l) => l.title), ["เติมถังอากาศ 12 ใบ"], "ข่าว");
});
await test("จอวัน (บอร์ด ปฏิทิน ไทม์ไลน์ รายการ) ได้ข่าวเมื่อวัน/เตือนเปลี่ยนสำเร็จ และไม่ได้ข่าวเมื่อล้ม", async () => {
  const k = await card(); let n = 0, dated = 0; const offs = [F.onChanged("card", "b1", () => n++), F.onDated(() => dated++)]; k.v.store.setPlan({ dueAt: at("2026-12-30").toISOString(), remind: 60 }); await settle(100); eq([n, dated], [1, 1], "สำเร็จ"); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.store.setPlan({ dueAt: at("2026-12-31").toISOString() }); await settle(100); eq([n, dated], [1, 1], "ล้ม"); offs.forEach((f) => f());
});

// ───────── ชิ้นจอจริงของแผ่น ─────────
const ui = await (async () => {
  const dir = mkdtempSync(join(tmpdir(), "k7g-ui-")), real = /^\.\/(planRows|repeat|fieldValue|strings)$|cal-date$/;
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any }); globalThis.__uiAny = any;
  await build({ stdin: { contents: 'export * from "./planRows.tsx";', resolveDir: SRC, loader: "ts" }, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: join(dir, "u.cjs"), logLevel: "error", plugins: [{ name: "ui", setup(b) {
    b.onResolve({ filter: /cal-date$/ }, () => ({ path: join(MOBILE, "src/lib/cal-date.ts") }));
    b.onResolve({ filter: /./ }, (a) => (a.kind === "entry-point" || real.test(a.path) || /\.tsx?$/.test(a.path) ? null : { path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: { "react/jsx-runtime": "exports.Fragment='F'; exports.jsx=exports.jsxs=(type,props)=>({type,props});", react: "exports.useCallback=(f)=>f;", "react-native": "exports.View='View'; exports.Pressable='Pressable'; exports.StyleSheet={create:(x)=>x};", "@/src/i18n": "exports.useLang=()=>'th'; exports.getLang=()=>'th';", "@/src/components/ui/text": "exports.Text='Text';", "@/src/components/airy": "exports.Icon='Icon';", "@/src/theme/index": "exports.useTheme=()=>({c:globalThis.__uiAny});" }[a.path] ?? "" }));
  } }] });
  const M = createRequire(join(dir, "x.js"))(join(dir, "u.cjs")); rmSync(dir, { recursive: true, force: true });
  const flat = (e) => (e == null || typeof e === "boolean" ? [] : Array.isArray(e) ? e.flatMap(flat) : typeof e !== "object" ? [{ text: String(e) }] : typeof e.type === "function" ? flat(e.type(e.props)) : [{ type: e.type, ...e.props, style: Object.assign({}, ...[e.props.style].flat(9).filter((x) => x && typeof x === "object")) }, ...flat(e.props.children)]);
  return { M, see: (p) => flat({ type: M.PlanRows, props: p }) };
})();
await test("แผ่นกำหนดส่ง: แตะตัวเลือกจริง → ค่าที่ส่ง · ทำซ้ำรายสัปดาห์เลือกหลายวัน · เปลี่ยนวันส่งแล้วกฎที่ยังไม่แตะวันตามไป · ไม่แตะ = ไม่ส่ง", async () => {
  const c = { remind: null, rule: null, dueAt: null, completedAt: null, mirror: false }; let pick = { repeat: null }, op = null; const p = (o = {}) => ({ card: c, canRepeat: true, day: "2026-12-25", min: 1080, now: +at("2026-12-23T09:00:00"), open: op, setOpen: (x) => (op = x), pick, setPick: (x) => (pick = x), ...o }); const tap = (id, o) => { const x = ui.see(p(o)).find((y) => y.testID === id); if (!x?.onPress) throw new Error(`แตะไม่ได้ ${id}`); x.onPress(); }; const plan = (day = "2026-12-25") => ui.M.planOf(c, pick, day);
  eq(plan(), {}, "ไม่แตะ"); tap("kanban.due.remind"); eq(op, "remind", "กาง"); tap("kanban.due.remind.60"); eq(plan(), { remind: 60 }, "เตือน"); tap("kanban.due.remind.none"); eq(plan(), {}, "กลับเป็นค่าเดิม"); op = "repeat"; tap("kanban.due.repeat.weekly"); eq([plan().rule, plan("2026-12-28").rule], ["FREQ=WEEKLY;BYDAY=FR", "FREQ=WEEKLY;BYDAY=MO"], "ตามวันส่ง");
  tap("kanban.due.repeat.day.MO"); tap("kanban.due.repeat.day.FR"); tap("kanban.due.repeat.day.MO"); eq(plan().rule, "FREQ=WEEKLY;BYDAY=MO", "เหลือวันเดียวเอาออกไม่ได้"); tap("kanban.due.repeat.biweekly"); has(plan().rule, "INTERVAL=2", "สองสัปดาห์"); tap("kanban.due.repeat.monthly"); eq(plan("2026-12-31").rule, "FREQ=MONTHLY;BYMONTHDAY=31", "รายเดือน"); tap("kanban.due.repeat.none"); eq(plan(), {}, "ไม่ซ้ำ");
});
await test("แผ่นกำหนดส่ง: ค่าเตือนนอกรายการและกฎนอกรายการแสดงเป็นตัวที่เลือกอยู่ · ใบสะท้อน/ใบลูก ดูได้อย่างเดียวพร้อมเหตุ · เซิร์ฟเวอร์ไม่บอก = ไม่มีแถว · เป้าแตะ ≥ 44 · คำอธิบาย ≥ 16", async () => {
  const base = { canRepeat: true, day: "2026-12-25", min: 1080, now: +at("2026-12-23T09:00:00"), setOpen() {}, pick: { repeat: null }, setPick() {} }; const see = (card, o) => ui.see({ ...base, open: null, card: { completedAt: null, mirror: false, ...card }, ...o }); const on = (l) => l.filter((x) => x.accessibilityState?.checked).map((x) => x.testID);
  let l = see({ remind: 2160, rule: "FREQ=DAILY;INTERVAL=3" }, { open: "remind" }); eq(on(l), ["kanban.due.remind.2160"], "เตือนแปลก"); if (!l.some((x) => x.accessibilityLabel === "เตือนก่อน 1 วัน 12 ชั่วโมง")) throw new Error("คำอ่านจอ"); l = see({ remind: null, rule: "FREQ=DAILY;INTERVAL=3" }, { open: "repeat" }); eq(on(l), ["kanban.due.repeat.kept"], "กฎแปลก");
  l = see({ remind: 60, rule: "FREQ=DAILY", mirror: true }, { canRepeat: false }); eq([l.find((x) => x.testID === "kanban.due.repeat").type, l.some((x) => String(x.children).includes("การ์ดต้นทาง"))], ["View", true], "สะท้อน"); l = see({ remind: 60, rule: null, bornFrom: { title: "ล้างแท็งก์" } }, { canRepeat: false }); if (!l.some((x) => String(x.children).includes("ล้างแท็งก์"))) throw new Error("ใบลูก"); eq(see({}).filter((x) => x.testID), [], "ไม่บอก");
  for (const o of ["remind", "repeat"]) { l = see({ remind: 60, rule: "FREQ=WEEKLY;BYDAY=MO" }, { open: o }); for (const x of l.filter((y) => y.onPress)) { const h = x.style.height ?? x.style.minHeight ?? 2 * (x.style.paddingVertical ?? 0) + 39; if (h < 44) throw new Error(`${x.testID} สูง ${h}`); } const n = l.find((x) => /-note$/.test(x.testID ?? "")); eq(n.style.fontSize >= 16, true, "คำอธิบาย"); if (l.some((x) => x.style?.flexWrap && Object.values(x.style).some((v) => /%$/.test(v)))) throw new Error("wrap+%"); }
});

// ───────── ทั้งใบ ─────────
await test("วาดไม่วน: การ์ดที่มีช่องข้อมูล/เตือน/ซ้ำ และจอช่องข้อมูลนิ่ง · แก้หนึ่งครั้งวาดไม่กี่ครั้ง", async () => {
  Object.assign(row("k1"), { reminderMinutesBefore: 60, recurrenceRule: "FREQ=DAILY" }); as("u2"); const k = await card("k1", 60), s = await settings(); const n = [k.r.renders, s.r.renders]; await settle(250); eq([k.r.renders, s.r.renders], n, "นิ่ง"); await k.v.store.setField("fa", "z"); await settle(80); if (k.r.renders - n[0] > 10) throw new Error(`วาด ${k.r.renders - n[0]}`);
});
await test("ข้อความใหม่มีครบสองภาษา ตัวแปรตรงกัน ไม่มีคำของ AI เรา · โค้ดของใบนี้ไม่ใช้ Alert", async () => {
  const s = readFileSync(join(SRC, "strings.ts"), "utf8"); const [th, en] = [s.slice(0, s.indexOf("const en")), s.slice(s.indexOf("const en"))]; const get = (x) => new Map([...x.matchAll(/^  (\w+): "((?:[^"\\]|\\.)*)"/gm)].map((m) => [m[1], m[2]])); const [a, b] = [get(th), get(en)]; const mine = [...a.keys()].slice([...a.keys()].indexOf("remindRow")); if (mine.length < 80) throw new Error("ไม่เจอชุดข้อความ");
  for (const k of mine) { if (!b.get(k)) throw new Error(`ไม่มีอังกฤษ ${k}`); eq((b.get(k).match(/\{\w+\}/g) ?? []).sort(), (a.get(k).match(/\{\w+\}/g) ?? []).sort(), k); if (/shark|AI\b/i.test(a.get(k) + b.get(k))) throw new Error(k); }
  for (const f of ["planRows.tsx", "fieldSheets.tsx", "fieldForm.tsx"]) if (/\bAlert\b/.test(readFileSync(join(SRC, f), "utf8"))) throw new Error(f);
});

const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} ผ่าน · เซิร์ฟเวอร์ ${SERVER.split("/").pop()}`);
process.exit(bad.length ? 1 : 0);
