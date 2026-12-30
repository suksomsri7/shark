// ข้อสอบตรรกะของใบ K7g: เตือนก่อน · ทำซ้ำ · ช่องข้อมูลเพิ่มเติม — `useCard` `useSettings` จริงด้วย React จริง วิ่งกับประตูแอป/คำสั่ง/บริการตัวจริงบนฐานในหน่วยความจำ (kanban-shelf-server.mjs)
//   คำบอก "ครั้งถัดไป" เทียบกับตัวกวาดจริงของเซิร์ฟเวอร์ (sweepRecurringCards · sweepDueSoonReminders) เดินนาฬิกาทีละรอบ cron
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7g-logic.mjs
//   อีกโฟลเดอร์เซิร์ฟเวอร์: SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json · K5_SRC=<สำเนาที่ใส่บั๊กจงใจ> (ต้องแดง)
import { clockBack, clockTo, HOURS } from "./kanban-clock.mjs";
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
const H = await reactHost({ build, src: SRC, mobile: MOBILE, files: ["useCard", "useSettings", "settingsStore", "cardStore", "repeat", "fieldValue", "wire", "gate", "bus", "strings"].filter((f) => existsSync(join(SRC, `${f}.ts`))), auth: "export const useAuth = () => globalThis.__me;", screens: ["cardSheets.tsx", "CardBody.tsx", "app:fields/[boardId].tsx"] });
const F = H.M;

// ───────── ประตู ─────────
const net = { asked: [], cut: null, hold: null, pre: null };
let db;
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.host !== "x") throw new Error(`ออกเน็ต: ${url}`);
  const q = { method: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] };
  net.asked.push(q);
  if (net.pre) await net.pre(q); // คำขอยังไม่ถึงเซิร์ฟเวอร์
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
/** เนื้อคำขอโดยไม่นับด่านรุ่นของช่องข้อมูล (เซิร์ฟเวอร์ K3s ขึ้นไปส่งรุ่นมา แอปจึงส่งกลับ — ข้อสอบ K7i) */
const plain = ({ ifContentVersion: _, ...b }) => b;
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
  db = memoryDb(seed()); useDb(db); as("u3"); Object.assign(net, { asked: [], cut: null, hold: null, pre: null }); F.resetGate(); H.screen.scrolls.length = 0;
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), ms); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false }); console.log(`FAIL  ${name} — ${e.message}`); if (process.env.DEBUG7) console.log(e.stack); } finally { clearTimeout(t); clockBack(); net.hold = null; for (const s of open.splice(0)) await s.unmount(); }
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
await test("คำใต้ตัวเลือกเตือน: บอกเวลา · เลยเวลาแล้ว = รอบถัดไป · นานเกินที่ระบบเตือนได้ · งานเสร็จแล้ว · ไม่เตือน = ไม่มีคำ", async () => {
  const d = +at("2026-12-31T18:00:00"), now = +at("2026-12-28T09:00:00"); const n = (m, t = now, done = false) => F.remindNote(d, m, t, done, "th");
  has(n(60), "พฤ. 31 ธ.ค. 17:00", "ปกติ"); has(n(10080), "อ. 29 ธ.ค. 18:00", "เร็วสุด 2 วันก่อน"); has(n(10080), "มากสุด 2 วัน", "บอกเพดาน"); has(n(1440, +at("2026-12-31T08:20:00")), "รอบถัดไป ราว พฤ. 31 ธ.ค. 09:00", "เลย"); has(n(60, now, true), "เสร็จแล้ว", "เสร็จ"); eq(n(null), null, "ไม่เตือน");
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
  k.v.store.setPlan({ rule: null }); await settle(60); eq(writes(), [], "สั่งตรงก็ไม่ส่ง"); const a = await S.call({ method: "PUT", path: "/cards/m1/recurrence", body: { rule: null }, key: "y" }); eq([[200, 409].includes(a.status), row("k1").recurrenceRule], [true, "FREQ=DAILY"], "เหตุที่ปิด: ต้นฉบับไม่เปลี่ยน (รุ่นก่อน K3s ตอบ 200 · K3s ตอบ 409)");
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
  const got = val("k1", id)[col]; eq([got instanceof Date ? got.toISOString() : got, k.f(id).value, plain(sent()[0].body), writes(), k.v.bar], [want, want, { value: v }, [`PUT /cards/k1/fields/${id}`], null], "ผล");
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
  const k = await card(); db.T.kanbanCustomField = db.T.kanbanCustomField.filter((x) => x.id !== "fa"); k.v.openSheet("field", "fa"); await settle(); eq(k.v.sheet, "field", "เปิด"); await k.v.store.setField("fa", "x", true); await settle(80); eq([k.f("fa"), k.v.sheet], [undefined, null], "หาย"); has(k.v.bar.text, "ไม่มีบนการ์ดนี้แล้ว", "บอก");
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
  const dir = mkdtempSync(join(tmpdir(), "k7g-ui-")), real = /^\.\/(planRows|repeat|fieldValue|timeView|strings)$|cal-date$/;
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any }); globalThis.__uiAny = any;
  await build({ stdin: { contents: 'export * from "./planRows.tsx";', resolveDir: SRC, loader: "ts" }, bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: join(dir, "u.cjs"), logLevel: "error", plugins: [{ name: "ui", setup(b) {
    b.onResolve({ filter: /cal-date$/ }, () => ({ path: join(MOBILE, "src/lib/cal-date.ts") }));
    b.onResolve({ filter: /./ }, (a) => (a.kind === "entry-point" || real.test(a.path) || /\.tsx?$/.test(a.path) ? null : { path: a.path, namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: { "react/jsx-runtime": "exports.Fragment='F'; exports.jsx=exports.jsxs=(type,props)=>({type,props});", react: "exports.useCallback=(f)=>f; exports.useState=(x)=>[typeof x==='function'?x():x,()=>{}];", "react-native": "exports.View='View'; exports.Pressable='Pressable'; exports.StyleSheet={create:(x)=>x};", "@/src/i18n": "exports.useLang=()=>'th'; exports.getLang=()=>'th';", "@/src/components/ui/text": "exports.Text='Text';", "@/src/components/airy": "exports.Icon='Icon';", "@/src/theme/index": "exports.useTheme=()=>({c:globalThis.__uiAny});" }[a.path] ?? "" }));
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

// ───────── R1: แผ่นจริงทั้งแผ่นด้วย React จริง แตะปุ่มจริง → คำสั่งจริง → ฐาน ─────────
const V = H.screen;
/** จอการ์ด + แผ่นทุกแผ่น */
async function board(cardId = "k1") { const o = { v: null }; const Card = () => { o.v = F.useCard({ cardId, sys: "s1", tenantId: shop }); return F.createElement(Two, { ctl: o.v }); }; const Two = ({ ctl }) => [F.createElement(F.CardBody, { key: 1, ctl, wide: false, onClose() {} }), F.createElement(F.CardSheets, { key: 2, ctl })]; const r = await H.show(Card); open.push(r); await settle(60); return { get v() { return o.v; }, get c() { return o.v.data.card; }, f: (id) => o.v.data.card.fields.find((x) => x.id === id), r, unmount: () => { open.splice(open.indexOf(r), 1); return r.unmount(); } }; }
async function fieldsScreen() { globalThis.__params = { boardId: "b1", sys: "s1" }; const was = globalThis.__me; globalThis.__me = { ...was, activeTenantId: shop }; const r = await H.show(F.Screen2); open.push(r); await settle(60); return r; }
/** วันไทยที่ห่างจากวันนี้ n วัน */
const dayIn = (n) => bkkDay(Date.now() + n * DAY), dueIn = (n, t = "18:00:00") => at(`${dayIn(n)}T${t}`);
const sheetDue = async () => { await V.tap("kanban.card.due"); if (!V.has("kanban.due.save")) throw new Error("แผ่นไม่เปิด"); };
await test("แผ่นกำหนดส่งจริง: ไม่แตะ = ไม่ส่ง · แตะเตือน+ทำซ้ำแล้วบันทึก = ถึงฐานทั้งคู่ แผ่นปิด · เลื่อนวันด้วยชิป = วันไปด้วยในคำขอเดียว", async () => {
  row("k1").dueAt = dueIn(10); const k = await board(); await sheetDue(); await V.tap("kanban.due.save"); eq([writes(), V.has("kanban.due.save")], [[], false], "ไม่แตะ");
  await sheetDue(); await V.tap("kanban.due.remind"); await V.tap("kanban.due.remind.60"); await V.tap("kanban.due.repeat"); await V.tap("kanban.due.repeat.daily"); await V.tap("kanban.due.save"); await settle(120); eq([writes(), row("k1").reminderMinutesBefore, row("k1").recurrenceRule, k.v.sheet], [["PATCH /cards/k1", "PUT /cards/k1/recurrence"], 60, "FREQ=DAILY", null], "บันทึก");
  net.asked = []; await sheetDue(); await V.tap("kanban.due.tomorrow"); await V.tap("kanban.due.remind"); await V.tap("kanban.due.remind.1440"); await V.tap("kanban.due.save"); await settle(120); eq([writes(), row("k1").dueAt.toISOString(), row("k1").reminderMinutesBefore], [["PATCH /cards/k1"], dueIn(1).toISOString(), 1440], "พร้อมวัน"); has(V.text(), "เตือน 1 วันก่อน", "ป้าย");
  net.asked = []; await sheetDue(); await V.tap("kanban.due.clear"); await settle(120); eq([writes(), row("k1").dueAt], [["POST /cards/k1/due"], null], "เอาออก"); has(V.text(), "หยุดไว้จนกว่าจะมีกำหนดส่ง", "หยุด");
});
await test("แผ่นข้อความจริง: กดบันทึกโดยไม่แก้ = ไม่ส่งและไม่ทับของคนอื่น · แก้แล้วบันทึก · ล้ม = แผ่นค้าง ที่พิมพ์อยู่ เหตุในแผ่น · ลองอีกครั้งผ่าน", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "เดิม" }, key: "s" }); const k = await board(); await V.tap("kanban.card.field.fa"); eq(V.value("kanban.field.input"), "เดิม", "เปิด"); await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "ของคนอื่น" }, key: "o" }); await k.v.reload(); await settle(40); await V.tap("kanban.field.save"); await settle(60); eq([writes(), val("k1", "fa").valueText, V.has("kanban.field.input")], [[], "ของคนอื่น", false], "ไม่ทับ");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ใหม่"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.field.save"); await settle(80); eq([V.value("kanban.field.input"), val("k1", "fa").valueText, k.v.bar], ["ใหม่", "ของคนอื่น", null], "ล้ม"); has(V.text(), "ระบบขัดข้อง", "เหตุ"); net.cut = null; await V.tap("kanban.field.save"); await settle(80); eq([val("k1", "fa").valueText, V.has("kanban.field.input")], ["ใหม่", false], "ผ่าน");
});
await test("แผ่นตัวเลขจริง: พิมพ์ผิดรูป = บอก ไม่ส่ง · 1,234.5 ถึงฐานเป็น 1234.5 · ไม่แก้ = ไม่ส่ง", async () => {
  await board(); await V.tap("kanban.card.field.fb"); await V.type("kanban.field.input", "1,5"); await V.tap("kanban.field.save"); eq(writes(), [], "ผิด"); has(V.text(), "ใส่ได้เฉพาะตัวเลข", "บอก"); await V.type("kanban.field.input", "1,234.5"); await V.tap("kanban.field.save"); await settle(80); eq(Number(val("k1", "fb").valueNumber), 1234.5, "ฐาน"); has(V.text(), "฿1,234.50", "จอ"); await V.tap("kanban.card.field.fb"); eq(V.value("kanban.field.input"), "1234.5", "ไม่มีจุลภาค"); await V.tap("kanban.field.save"); await settle(40); eq(writes().length, 1, "ไม่แก้");
});
await test("แผ่นวันที่จริง: แตะวัน = เที่ยงคืนไทยถึงเซิร์ฟเวอร์ แผ่นปิด · ข้ามปี · แตะวันเดิม = ไม่ส่ง", async () => {
  await board(); await V.tap("kanban.card.field.fc"); await V.tap("kanban.field.next-year"); const ym = `${Number(dayIn(0).slice(0, 4)) + 1}${dayIn(0).slice(4, 7)}`; await V.tap(`kanban.field.day-${ym}-15`); await settle(80); eq([plain(sent()[0].body), val("k1", "fc").valueDate.toISOString(), V.has("kanban.field.next-year")], [{ value: at(`${ym}-15T00:00:00`).toISOString() }, at(`${ym}-15T00:00:00`).toISOString(), false], "ส่ง"); await V.tap("kanban.card.field.fc"); await V.tap(`kanban.field.day-${ym}-15`); await settle(40); eq(writes().length, 1, "วันเดิม");
});
await test("แผ่นตัวเลือก/ช่องติ๊กจริง: คำเก่าที่ถูกเอาออกยังอยู่ในรายการพร้อมเหตุ และเลือกอันใหม่ได้ · ติ๊ก/ไม่ติ๊ก · ล้มแล้วค่าเดิมกลับ บอกบนแถบ", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fd", body: { value: "สูง" }, key: "s" }); db.T.kanbanCustomField.find((x) => x.id === "fd").options = { choices: ["ด่วน", "ปกติ"] }; const k = await board(); await V.tap("kanban.card.field.fd"); has(V.text(), "ไม่อยู่ในตัวเลือกแล้ว", "คำเก่า"); eq(V.get("kanban.field.pick.0").props.accessibilityState.checked, true, "เลือกอยู่"); await V.tap("kanban.field.pick.2"); await settle(80); eq(val("k1", "fd").valueOption, "ปกติ", "ใหม่");
  await V.tap("kanban.card.field.fe"); await V.tap("kanban.field.pick.0"); await settle(80); eq(val("k1", "fe").valueBool, true, "ติ๊ก"); net.cut = (q) => (isWrite(q) ? E500 : null); await V.tap("kanban.card.field.fe"); await V.tap("kanban.field.pick.1"); await settle(80); eq(k.f("fe").value, true, "กลับ"); has(k.v.bar.text, "ระบบขัดข้อง", "แถบ");
});
await test("ช่อง/การ์ดหาย (404): จอโหลดของจริงใหม่เอง", async () => {
  const k = await board(); Object.assign(db.T.kanbanCustomField.find((x) => x.id === "fb"), { name: "ชื่อใหม่จากคนอื่น" }); db.T.kanbanCustomField = db.T.kanbanCustomField.filter((x) => x.id !== "fa"); await k.v.store.setField("fa", "x", true).catch(() => {}); await settle(100); eq(k.f("fb").name, "ชื่อใหม่จากคนอื่น", "โหลดใหม่");
});
await test("ฟอร์มช่องจริง: สร้างตัวเลือก · ชื่อซ้ำ/ไม่มีตัวเลือก = บอก ไม่ส่ง · แก้หน่วยทศนิยมคงอยู่ · แก้แค่ชื่อ = ไม่ส่ง options · ไม่แก้ = ไม่ส่ง", async () => {
  as("u2"); await fieldsScreen(); await V.tap("kanban.fields.add"); await V.type("kanban.fields.name", "ยอดเงิน"); await V.tap("kanban.fields.submit"); has(V.text(), "มีช่องชื่อนี้", "ซ้ำ"); await V.type("kanban.fields.name", "ที่มา"); await V.tap("kanban.fields.kind.SELECT"); await V.tap("kanban.fields.submit"); has(V.text(), "อย่างน้อย 1 ข้อ", "ไม่มีตัวเลือก"); eq(writes(), [], "ไม่ส่ง"); await V.type("kanban.fields.choices", "หน้าร้าน\n\nLINE"); await V.tap("kanban.fields.show-switch"); await V.tap("kanban.fields.submit"); await settle(80); eq([sent()[0].body, V.has("kanban.fields.submit")], [{ name: "ที่มา", type: "SELECT", options: { choices: ["หน้าร้าน", "LINE"] }, showOnCard: true }, false], "สร้าง");
  net.asked = []; await V.tap("kanban.fields.row.fb"); await V.type("kanban.fields.unit", "ดอลลาร์"); await V.tap("kanban.fields.submit"); await settle(100); eq([sent().map((q) => plain(q.body)), db.T.kanbanCustomField[1].options], [[{ options: { unit: "ดอลลาร์", decimals: 2 } }], { unit: "ดอลลาร์", decimals: 2 }], "หน่วย"); net.asked = []; await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "ด่วนแค่ไหน"); await V.tap("kanban.fields.submit"); await settle(100); eq(sent().map((q) => plain(q.body)), [{ name: "ด่วนแค่ไหน" }], "แค่ชื่อ"); net.asked = []; await V.tap("kanban.fields.row.fa"); await V.tap("kanban.fields.submit"); await settle(80); eq([writes(), V.has("kanban.fields.submit")], [[], false], "ไม่แก้");
});
await test("ฟอร์มแก้ชื่อขณะคนอื่นเพิ่มตัวเลือก: ไม่ส่ง options จึงไม่ทับ", async () => {
  as("u2"); await fieldsScreen(); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "ใหม่"); db.T.kanbanCustomField[3].options = { choices: ["สูง", "กลาง", "ต่ำ", "ด่วนมาก"] }; F.emitChanged("board", "b1"); await settle(80); await V.tap("kanban.fields.submit"); await settle(100); eq([sent().map((q) => plain(q.body)), db.T.kanbanCustomField[3].options.choices.length], [[{ name: "ใหม่" }], 4], "ไม่ทับ");
});
await test("แผ่นถามลบจริง: กดลบ = ถามก่อน ยังไม่ส่ง · ปุ่มเด่นยังไม่ลบ = กลับฟอร์ม · ยืนยัน = ลบ ค่าหาย แถวหาย", async () => {
  as("u2"); await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "x" }, key: "s" }); await fieldsScreen(); await V.tap("kanban.fields.row.fa"); await V.tap("kanban.fields.drop"); await settle(40); eq([writes(), V.has("kanban.board-menu.confirm")], [[], true], "ถาม"); has(V.text(), "บนการ์ดทุกใบจะหายไปด้วย", "คำ"); await V.tap("kanban.board-menu.cancel"); eq([writes(), V.has("kanban.fields.submit")], [[], true], "ยังไม่ลบ"); await V.tap("kanban.fields.drop"); await V.tap("kanban.board-menu.confirm"); await settle(100); eq([writes(), val("k1", "fa"), V.has("kanban.fields.row.fa")], [["DELETE /fields/fa"], null, false], "ลบ");
});

// ───────── R1: M1 เตือนไปแล้ว · M2 ใบซ้ำเตือนวันส่ง ─────────
const solo = () => { db.T.kanbanCard = db.T.kanbanCard.filter((c) => c.id === "k1"); db.T.kanbanCardAssignee = [{ cardId: "k1", userId: "u3", tenantId: "t", createdAt: at("2026-01-01") }]; row("k1").assigneeUserId = "u3"; };
/** รอบที่ตัวกวาดจริงส่ง */
const hist = async (id, a, b) => { const o = []; for (let t = Math.ceil(a / HOUR) * HOUR; t <= b; t += HOUR) if (await sweepDueSoonReminders(new Date(t), { cardIds: [id] })) o.push(t); return o; };
/** เวลาที่คำใต้ตัวเลือกบอก และบอกแบบไม่มีเงื่อนไขไหม */
const IF = "ถ้ากำหนดส่งนี้ยังไม่เคยเตือน", said = (x) => ({ sure: /จะเตือน/.test(x) && !x.includes(IF), at: /(\d+) ([ก-๙.]+) (\d\d:\d\d)/.exec(x)?.[0] ?? null }), spoken = (ms) => { const d = new Date(ms + 7 * HOUR); return `${d.getUTCDate()} ${["ม.ค.", "ก.พ."][d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, "0")}:00`; };
const DUE = +at("2027-01-15T18:00:00");
await test("R1-1 สี่กรณีของผู้ตรวจ + เปิดแผ่นใหม่หลังบันทึก: วันเดิมในช่วง 2 วัน = มีเงื่อนไขทุกครั้ง ไม่ชี้ขาดทิศไหน", async () => {
  const setup = () => { db = memoryDb(seed()); useDb(db); solo(); Object.assign(row("k1"), { dueAt: new Date(DUE), reminderMinutesBefore: 1440 }); };
  setup(); await hist("k1", DUE - 30 * HOUR, DUE - 20 * HOUR); const now = DUE - 20 * HOUR + 60_000; let k = await card(); k.v.store.setPlan({ remind: 60 }); await settle(100); await k.v.reload(); const again = F.remindNote(DUE, k.c.remind, now, false, "th", Date.parse(k.c.dueAt)); eq([said(again), await hist("k1", now, DUE + 9 * HOUR)], [{ sure: false, at: "15 ม.ค. 17:00" }, []], "A เปิดใหม่");
  setup(); await hist("k1", DUE - 30 * HOUR, DUE - 20 * HOUR); k = await card(); k.v.store.setPlan({ remind: null }); await settle(100); eq(said(F.remindNote(DUE, 60, now, false, "th", DUE)), { sure: false, at: "15 ม.ค. 17:00" }, "B"); k.v.store.setPlan({ remind: 60 }); await settle(100); eq(await hist("k1", now, DUE + 9 * HOUR), [], "B จริง");
  setup(); const late = DUE - 5 * HOUR + 60_000, c = F.remindNote(DUE, 1440, late, false, "th", DUE); eq([said(c), await hist("k1", late, DUE)], [{ sure: false, at: "15 ม.ค. 14:00" }, [DUE - 4 * HOUR]], "C จะส่งจริงรอบถัดไป"); has(c, "เตือนไปแล้วจะเตือนอีกเมื่อเลื่อนกำหนดส่ง", "C บอกทั้งสองทาง"); if (/น่าจะ|probably/.test(c + F.remindNote(DUE, 1440, late, false, "en", DUE))) throw new Error("ชี้ขาด");
  eq(said(F.remindNote(+at("2027-01-15T17:59:00"), 60, now, false, "th", +at("2027-01-15T17:59:41"))).sure, false, "D วินาที"); has(F.remindNote(DUE, 60, now, false, "en", DUE), "if", "อังกฤษ");
});
await test("R1-1 ทุกครั้งที่บอกเวลาแบบไม่มีเงื่อนไข ตัวกวาดจริงส่งตรงนั้น: เคยเตือน/ไม่เคย × ค่าเดิม × ค่าใหม่ × เวลาที่เปิดแผ่น × เลื่อนวันหรือไม่ · มีเงื่อนไข = ถ้าไม่เคยเตือน ส่งตรงนั้น", async () => {
  let sure = 0, cond = 0; for (const before of [null, 60, 1440, 2880]) for (const ran of [true, false]) for (const h of [-60, -49, -47, -30, -20, -5, -1, 2]) for (const [min, move] of [[0, 0], [60, 0], [1440, 0], [2880, 0], [60, 1], [1440, 24], [60, 72], [2880, 26]]) {
    db = memoryDb(seed()); useDb(db); solo(); const now = DUE + h * HOUR + 60_000; Object.assign(row("k1"), { dueAt: new Date(DUE), reminderMinutesBefore: before }); if (ran) await hist("k1", DUE - 80 * HOUR, now - 60_000);
    const sentBefore = !!row("k1").reminderSentAt; const due = DUE + move * HOUR; const body = { ...(move ? { dueAt: new Date(due).toISOString() } : {}), reminderMinutesBefore: min }; const a = await S.call({ method: "PATCH", path: "/cards/k1", body, key: `${Math.random()}` }); if (a.status !== 200) throw new Error("บันทึกไม่ได้");
    const x = said(F.remindNote(due, min, now, false, "th", DUE)), got = await hist("k1", now, due + 30 * HOUR), what = `${before} ${ran} ${h} → ${min} +${move}`; if (!x.at) throw new Error(`ไม่บอกเวลา ${what}`);
    if (x.sure) { sure++; eq(x.at, got.length ? spoken(got[0]) : null, what); } else { cond++; if (move) throw new Error(`เลื่อนวันแล้วยังมีเงื่อนไข ${what}`); if (!sentBefore) eq(x.at, got.length ? spoken(got[0]) : null, what); }
  } if (sure < 200 || cond < 100) throw new Error(`น้อยไป ${sure} ${cond}`);
}, 120_000);
await test("R1-1 ในแผ่นจริง (ตรึงนาฬิกา 05:00 · 11:30 · 19:30): วันเดิมพรุ่งนี้ = มีเงื่อนไขเมื่ออาจเตือนไปแล้ว (เซิร์ฟเวอร์ไม่บอก หรือเพิ่งผ่านรอบ) ทั้งก่อนบันทึกและเปิดใหม่ · เลื่อนไปสัปดาห์หน้า = ไม่มีเงื่อนไข · เลื่อนกลับวันเดิม = เหมือนเดิม", async () => {
  const note = () => V.get("kanban.due.remind-note").text, fold = async () => { if (!V.has("kanban.due.remind.60")) await V.tap("kanban.due.remind"); };
  for (const hour of HOURS) {
    clockTo(hour); db = memoryDb(seed()); useDb(db); Object.assign(row("k1"), { dueAt: new Date(+dueIn(1) + 25_000), reminderMinutesBefore: 1440 }); const told = (await S.call({ method: "GET", path: "/cards/k1" })).json.data.reminderSentAt !== undefined;
    /** ตั้ง 1 วันก่อน 18:00 ของพรุ่งนี้ = รอบ 18:00 วันนี้ (วินาทีที่เกินดันไปรอบ 19:00) */
    const ask = (want, what) => eq(note().includes(IF), want, `${hour} ${what}`);
    const k = await board(); await sheetDue(); await fold(); await V.tap("kanban.due.remind.60"); ask(!told || hour === "19:30", "ก่อนบันทึก"); await V.tap("kanban.due.save"); await settle(120); await sheetDue(); await fold(); ask(!told, "เปิดใหม่ (60 นาที ยังไม่ถึงรอบ)");
    await V.tap("kanban.due.nextWeek"); await fold(); ask(false, "เลื่อน"); await V.tap("kanban.due.tomorrow"); await fold(); ask(!told, "กลับ"); await k.unmount();
  }
});
await test("M2 ทำซ้ำ + เตือน: เวลาที่บอกว่าใบใหม่จะเตือน = ที่ตัวกวาดจริงส่ง (สร้างตีสาม → เตือนรอบถัดไป) · เตือน 1 ชั่วโมงของกำหนดบ่าย = ไม่มีคำเตือนนี้", async () => {
  for (const [time, min] of [["18:00", 1440], ["18:00", 2880], ["09:30", 1440], ["18:00", 60], ["04:30", 60], ["02:00", 0], ["18:00", 0]]) { db = memoryDb(seed()); useDb(db); solo(); Object.assign(row("k1"), { dueAt: at(`2027-01-14T${time}:00`), reminderMinutesBefore: min, recurrenceRule: "FREQ=DAILY", title: "แม่" }); const born = +at("2027-01-15T03:00:00"); eq(await R.sweepRecurringCards(new Date(born), { parentIds: ["k1"] }), 1, "สร้าง"); const c = db.T.kanbanCard.find((x) => x.recurrenceParentId === "k1"); for (const f of ["completedAt", "reminderSentAt", "mirrorOfId", "assigneeUserId"]) c[f] ??= null; c.status ??= "ACTIVE"; const got = await hist(c.id, born + 60_000, born + 30 * HOUR); const late = F.bornLate(+at(`2027-01-14T${time}:00`), min), told = (await S.call({ method: "GET", path: "/cards/k1" })).json.data.reminderSentAt; const x = F.repeatLate(+at(`2027-01-14T${time}:00`), min, told, "th");
    if (!late) { eq([got, x], [[F.remindAt(+c.dueAt, min, born).at], null], `ปกติ ${time} ${min}`); } else { /* รุ่นก่อน K3s = ตีสี่ · K3s/K3t = เวลาของร้าน (ไม่ตั้ง = 08:00) ส่งก่อนนั้น = ไม่มีใบ */ eq(got.map((g) => new Date(g + 7 * HOUR).toISOString().slice(11, 16)), told === undefined ? ["04:00"] : time >= "08:00" ? ["08:00"] : [], `ช้า ${time} ${min}`); has(x, told === undefined ? "เช้ามืดวันนั้น" : "ตามเวลาของร้าน", "คำ"); } eq(late, min >= 1440 || time === "02:00", `มีคำเตือน ${time} ${min}`); }
});
await test("M2 ในแผ่นจริง: ทำซ้ำ + เตือน 1 วัน = บอกใต้แถวทำซ้ำแม้ไม่กาง · เปลี่ยนเตือนเป็น 1 ชั่วโมง = คำนั้นหาย", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(10), reminderMinutesBefore: 1440, recurrenceRule: "FREQ=DAILY" }); await board(); await sheetDue(); has(V.get("kanban.due.repeat-note")?.text, "จึงไม่ได้เตือนล่วงหน้า", "บอก"); await V.tap("kanban.due.remind"); await V.tap("kanban.due.remind.60"); if (/ไม่ได้เตือนล่วงหน้า/.test(V.get("kanban.due.repeat-note")?.text ?? "")) throw new Error("ยังอยู่");
});

// ───────── R1: วันเริ่ม ─────────
await test("แถววันเริ่ม: ลำดับตามแบบ (เวลา เตือนก่อน วันเริ่ม ทำซ้ำ) · ไม่ระบุ → เลือกวัน → บันทึก = คำขอเดียวกับวัน+เตือน พร้อมรุ่น · เอาวันเริ่มออกได้", async () => {
  row("k1").dueAt = dueIn(5); const k = await board(); const v = k.c.version; await sheetDue(); eq(V.ids(/^kanban\.due\.(time|remind|start|repeat)$/), ["kanban.due.time", "kanban.due.remind", "kanban.due.start", "kanban.due.repeat"], "ลำดับ"); has(V.get("kanban.due.start").props.accessibilityLabel, "ไม่ระบุ", "ว่าง"); await V.tap("kanban.due.remind"); await V.tap("kanban.due.remind.60"); await V.tap("kanban.due.start"); const d = dayIn(5); for (let i = 0; i < 2 && !V.has(`kanban.due.start.day-${d}`); i++) await V.tap("kanban.due.start.next"); await V.tap(`kanban.due.start.day-${d}`); await V.tap("kanban.due.save"); await settle(120);
  eq([writes(), sent()[0].body, row("k1").startAt.toISOString()], [["PATCH /cards/k1"], { startAt: at(`${d}T00:00:00`).toISOString(), reminderMinutesBefore: 60, ifContentVersion: v }, at(`${d}T00:00:00`).toISOString()], "ส่ง"); await sheetDue(); await V.tap("kanban.due.start"); await V.tap("kanban.due.start.clear"); await V.tap("kanban.due.save"); await settle(120); eq([row("k1").startAt, k.c.startAt], [null, null], "เอาออก");
});
await test("วันเริ่มหลังกำหนดส่ง: บอกในแผ่น บันทึกไม่ได้ ไม่ส่ง (ทั้งเลือกวันเริ่มช้าไป และเลื่อนกำหนดส่งมาก่อน) · วันเดียวกันแต่เวลาเริ่มเดิมช้ากว่า = เริ่มต้นวัน (ตรรกะเดียวกับไทม์ไลน์)", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(5), startAt: dueIn(3, "20:00:00") }); await board(); await sheetDue(); await V.tap("kanban.due.tomorrow"); has(V.text(), "วันเริ่มต้องไม่หลังกำหนดส่ง", "บอก"); eq(V.get("kanban.due.save").props.disabled, true, "กดไม่ได้"); eq(writes(), [], "ไม่ส่ง"); await V.tap("kanban.due.start"); await V.tap("kanban.due.start.clear"); await V.tap("kanban.due.save"); await settle(120); eq([row("k1").startAt, row("k1").dueAt.toISOString()], [null, dueIn(1).toISOString()], "แก้แล้วส่ง");
  Object.assign(row("k1"), { dueAt: dueIn(1), startAt: dueIn(0, "20:00:00") }); const k = (await board()); await sheetDue(); await V.tap("kanban.due.today"); await V.tap("kanban.due.time"); await V.tap("kanban.due.hour.18"); await V.tap("kanban.due.save"); await settle(120); eq([row("k1").startAt.toISOString(), row("k1").dueAt.toISOString()], [dueIn(0, "00:00:00").toISOString(), dueIn(0).toISOString()], "วันเดียวกัน"); void k;
});
await test("วันเริ่ม: 409 ไม่เขียนทับ · ล้มแล้วกลับ · ไทม์ไลน์ได้ข่าว · เซิร์ฟเวอร์ไม่ส่ง startAt = ไม่มีแถว", async () => {
  row("k1").dueAt = dueIn(5); const k = await card(); let dated = 0; const off = F.onDated(() => dated++); row("k1").startAt = dueIn(2); k.v.store.setPlan({ startAt: dueIn(1).toISOString() }); await settle(150); eq([row("k1").startAt.toISOString(), k.c.startAt, dated], [dueIn(2).toISOString(), dueIn(2).toISOString(), 0], "409"); has(k.v.bar.text, "มีคนแก้การ์ดนี้", "บอก"); k.v.store.setPlan({ startAt: dueIn(1).toISOString() }); await settle(100); eq([k.c.startAt, dated], [dueIn(1).toISOString(), 1], "ผ่าน"); net.cut = (q) => (isWrite(q) ? E500 : null); k.v.store.setPlan({ startAt: null }); await settle(100); eq(k.c.startAt, dueIn(1).toISOString(), "กลับ"); off();
});

// ───────── R1: ข้อระดับต่ำ ─────────
await test("L1 วันบันทึกแล้วแต่ทำซ้ำล้ม: บอกแยกว่าอะไรบันทึกแล้ว พร้อมเหตุ · ทำซ้ำอย่างเดียวล้ม = เหตุอย่างเดียว", async () => {
  row("k1").dueAt = dueIn(5); const k = await card(); net.cut = (q) => (/recurrence/.test(q.path) ? E500 : null); k.v.store.setPlan({ remind: 60, rule: "FREQ=DAILY" }); await settle(120); has(k.v.bar.text, "บันทึกวันและการเตือนแล้ว แต่ตั้งทำซ้ำไม่สำเร็จ", "แยก"); has(k.v.bar.text, "ระบบขัดข้อง", "เหตุ"); eq([k.c.remind, k.c.rule], [60, null], "จอ"); k.v.store.setPlan({ rule: "FREQ=DAILY" }); await settle(120); if (k.v.bar.text.includes("บันทึกวันและการเตือนแล้ว")) throw new Error("พูดเกินจริง");
});
await test("L3 กฎที่หยุดไว้ (ไม่มีกำหนดส่ง): เลือกไม่ซ้ำโดยไม่แตะวัน = ส่งแต่กฎ การ์ดยังไม่มีกำหนดส่ง · แตะวันด้วย = ส่งทั้งคู่", async () => {
  Object.assign(row("k1"), { dueAt: null, recurrenceRule: "FREQ=DAILY" }); await board(); await sheetDue(); await V.tap("kanban.due.repeat"); await V.tap("kanban.due.repeat.none"); await V.tap("kanban.due.save"); await settle(120); eq([writes(), row("k1").dueAt, row("k1").recurrenceRule], [["PUT /cards/k1/recurrence"], null, null], "แต่กฎ"); row("k1").recurrenceRule = "FREQ=DAILY"; net.asked = []; const k = await board(); void k; await sheetDue(); await V.tap("kanban.due.tomorrow"); await V.tap("kanban.due.repeat"); await V.tap("kanban.due.repeat.none"); await V.tap("kanban.due.save"); await settle(120); eq([writes(), row("k1").dueAt?.toISOString()], [["POST /cards/k1/due", "PUT /cards/k1/recurrence"], dueIn(1).toISOString()], "ทั้งคู่");
});
await test("L4 แท็บเล็ต: ช่องที่เปิดแก้อยู่ถูกคนอื่นลบ = แผ่นหาย ปุ่ม + กลับมา", async () => {
  as("u2"); globalThis.__wide = true; try { await fieldsScreen(); eq(V.has("kanban.fields.add"), true, "ก่อน"); await V.tap("kanban.fields.row.fa"); eq(V.has("kanban.fields.add"), false, "แผ่นเปิด"); db.T.kanbanCustomField = db.T.kanbanCustomField.filter((x) => x.id !== "fa"); F.emitChanged("board", "b1"); await settle(100); eq([V.has("kanban.fields.submit"), V.has("kanban.fields.add")], [false, true], "กลับมา"); } finally { globalThis.__wide = false; }
});
await test("L5 ปุ่มวัน อา–ส กว้าง ≥ 44 บนจอ 360 (แผ่นเว้นข้างละ 20)", async () => {
  row("k1").dueAt = dueIn(5); await board(); await sheetDue(); await V.tap("kanban.due.repeat"); await V.tap("kanban.due.repeat.weekly"); const flat = (x) => Object.assign({}, ...[x].flat(9).filter((y) => y && typeof y === "object")); const w = flat(V.get("kanban.due.repeat.days").props.style), d = flat(V.get("kanban.due.repeat.day.MO").props.style); eq([d.flex, w.flexWrap ?? null, (320 - 6 * w.gap) / 7 >= 44, d.height >= 44], [1, null, true, true], "กว้าง");
});
await test("L7 ข้อความที่พิมพ์ไม่หาย: บอร์ดถูกเก็บระหว่างบันทึก แล้วกู้กลับ = แถวบอกว่ายังไม่ได้บันทึก เปิดแผ่นเห็นที่พิมพ์ · บันทึกผ่านแล้วหาย · ปิดแผ่นเองโดยไม่บันทึก = ทิ้ง", async () => {
  const k = await board(); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ยาวมาก"); const b = db.T.kanbanBoard.find((x) => x.id === "b1"); Object.assign(b, { status: "ARCHIVED", archivedAt: new Date() }); await V.tap("kanban.field.save"); await settle(200); eq([!!k.v.data.shelved, V.has("kanban.field.input")], [true, false], "ในคลัง"); Object.assign(b, { status: "ACTIVE", archivedAt: null }); await k.v.reload(); await settle(80); has(V.text(), "ยังไม่ได้บันทึก แตะเพื่อแก้ต่อ", "แถว"); await V.tap("kanban.card.field.fa"); eq(V.value("kanban.field.input"), "ยาวมาก", "กลับมา"); await V.tap("kanban.field.save"); await settle(100); eq(val("k1", "fa").valueText, "ยาวมาก", "บันทึก"); if (V.text().includes("แตะเพื่อแก้ต่อ")) throw new Error("ยังค้าง");
  await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "ไม่เอา"); await V.tap("kanban.field.sheet-dim"); await V.tap("kanban.card.field.fa"); eq(V.value("kanban.field.input"), "ยาวมาก", "ปิดเอง");
});
await test("R1-5 ช่องหายระหว่างบันทึก: ที่พิมพ์ไม่ไปช่องความเห็น (มีร่างหรือไม่ก็ตาม) อยู่เป็นแถวใต้ข้อมูลเพิ่มเติมให้คัดลอก กากบาทเอาออก · ปิดเปิดการ์ดยังอยู่", async () => {
  for (const draft of ["", "ร่าง"]) { db = memoryDb(seed()); useDb(db); shop = `${shop}x`; let k = await board(); k.v.setComment(draft); await V.tap("kanban.card.field.fa"); await V.type("kanban.field.input", "สำคัญ"); db.T.kanbanCustomField = draft ? [] : db.T.kanbanCustomField.filter((x) => x.id !== "fa"); await V.tap("kanban.field.save"); await settle(120); has(k.v.bar.text, "ช่องนี้ไม่มีบนการ์ดนี้แล้ว", "คำ"); eq([k.v.comment(), V.has("kanban.card.lost-field")], [draft, true], "ไม่ย้าย"); has(V.text(), "สำคัญ", "เห็น"); await k.unmount(); k = await board(); eq(V.has("kanban.card.lost-field"), true, "ยังอยู่"); await V.tap("kanban.card.lost-field-drop"); eq(V.has("kanban.card.lost-field"), false, "เอาออก"); await k.unmount(); }
});
await test("R1-5 ย้อนการล้างค่าหลังช่องหาย: ค่าเดิม (เบอร์ลูกค้า) ไม่ไปช่องความเห็น ไม่ค้างเป็นแถว · บอกว่าช่องไม่อยู่แล้ว", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "081-234" }, key: "s" }); const k = await board(); k.v.store.clearField("fa"); await settle(80); db.T.kanbanCustomField = db.T.kanbanCustomField.filter((x) => x.id !== "fa"); k.v.undo(); await settle(150); eq([k.v.comment(), V.has("kanban.card.lost-field")], ["", false], "ไม่หลุด"); has(k.v.bar.text, "ช่องนี้ไม่มีบนการ์ดนี้แล้ว", "บอก"); if (V.text().includes("081-234")) throw new Error("ค่าหลุดบนจอ");
});
await test("R1-2 ย้อนการล้างค่าขณะคนอื่นกรอกใหม่แล้ว (จอยังไม่รู้): อ่านก่อน ไม่ทับ บอกผู้ใช้ จอได้ค่าของเขา · อ่านไม่ได้ = ไม่ส่ง กดลองอีกครั้งได้ · กดย้อนทันทีก่อนการล้างเสร็จ = ได้ค่าเดิมกลับ", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "เดิม" }, key: "s" }); let k = await card(); k.v.store.clearField("fa"); await settle(80); await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "ของคนอื่น" }, key: "o" }); const n = writes().length; k.v.undo(); await settle(150); eq([val("k1", "fa").valueText, k.f("fa").value, writes().length], ["ของคนอื่น", "ของคนอื่น", n], "ไม่ทับ"); has(k.v.bar.text, "มีคนกรอก", "บอก");
  await k.v.store.setField("fa", "สอง"); k.v.store.clearField("fa"); await settle(80); net.cut = (q) => (q.method === "GET" ? E500 : null); const m = writes().length; k.v.undo(); await settle(120); eq([writes().length, val("k1", "fa"), !!k.v.bar.undo, k.v.bar.again], [m, null, true, true], "อ่านไม่ได้"); net.cut = null; k.v.undo(); await settle(120); eq([val("k1", "fa").valueText, k.f("fa").value], ["สอง", "สอง"], "ลองใหม่"); eq(k.v.comment(), "", "ค่าที่ย้อนไม่ไปช่องความเห็น"); const go = gate((q) => isWrite(q) && q.body?.value === null); k.v.store.clearField("fa"); await settle(); k.v.undo(); await settle(); eq(k.f("fa").value, "สอง", "จอทันที"); await go(); await settle(80); eq([val("k1", "fa")?.valueText, k.f("fa").value], ["สอง", "สอง"], "ย้อนทันที");
});
await test("R1-2 ล้างตัวเลือกที่ไม่มีแล้ว: ถามก่อน บอกว่าย้อนไม่ได้ · ยืนยัน = ล้าง ไม่มีปุ่มย้อน · ตัวเลือกถูกเอาออกหลังล้าง = ย้อนไม่ได้ บอกตรง ๆ", async () => {
  await S.call({ method: "PUT", path: "/cards/k1/fields/fd", body: { value: "สูง" }, key: "s" }); const f = db.T.kanbanCustomField.find((x) => x.id === "fd"); f.options = { choices: ["ก", "ข"] }; const k = await board(); await V.tap("kanban.card.field.fd"); await V.tap("kanban.field.clear"); eq([writes(), V.has("kanban.board-menu.confirm")], [[], true], "ถาม"); has(V.text(), "เอากลับมาไม่ได้", "คำ"); await V.tap("kanban.board-menu.cancel"); eq([V.has("kanban.field.pick.0"), writes()], [true, []], "ไม่ล้าง"); await V.tap("kanban.field.clear"); await V.tap("kanban.board-menu.confirm"); await settle(80); eq([val("k1", "fd"), k.v.bar?.undo ?? null], [null, null], "ไม่มีย้อน");
  await k.v.store.setField("fd", "ก"); k.v.store.clearField("fd"); await settle(80); f.options = { choices: ["ข"] }; k.v.undo(); await settle(120); has(k.v.bar.text, "ไม่อยู่ในตัวเลือกแล้ว", "หลังล้าง"); eq(k.v.bar.undo ?? null, null, "ไม่วน");
});
await test("R1-3 อ่านก่อนส่งล้ม (500/เน็ต): ไม่ส่ง ของคนอื่นไม่หาย เหตุอยู่ในแผ่น ที่พิมพ์ยังอยู่ · อ่านได้อีกครั้ง = ส่งได้ · คำสั่งของเราเองที่ค้างคิว ไม่ถือว่าคนอื่นแก้", async () => {
  as("u2"); await fieldsScreen(); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "สูง\nรอ"); db.T.kanbanCustomField[3].options = { choices: ["สูง", "กลาง", "ต่ำ", "ด่วนมาก"] }; for (const how of [E500, "off"]) { net.cut = (q) => (q.method === "GET" ? how : null); await V.tap("kanban.fields.submit"); await settle(80); eq([writes(), db.T.kanbanCustomField[3].options.choices.length, V.value("kanban.fields.choices")], [[], 4, "สูง\nรอ"], "ไม่ส่ง"); } has(V.text(), "เชื่อมต่อไม่ได้", "เหตุ"); net.cut = null; await V.tap("kanban.fields.submit"); await settle(100); has(V.text(), "รวมของเขาให้แล้ว", "ชนแล้วรวม");
  const s = await settings(); const now = s.l[3]; let go; const slow = new Promise((ok) => (go = ok)); net.pre = async (q) => { if (q.method === "PATCH") await slow; }; const first = s.s.editField("fd", { ...now, options: { choices: ["1"] } }, now); await settle(60); setTimeout(() => ((net.pre = null), go()), 60); void first; await s.s.editField("fd", { ...now, options: { choices: ["2"] } }, { ...now, options: { choices: ["1"] } }); await settle(80); eq(db.T.kanbanCustomField[3].options, { choices: ["2"] }, "ของเราเอง");
});
await test("R1-6 ชนกันแล้วปิดฟอร์มไปก่อน: แถบไม่พูดว่ารวมให้แล้ว", async () => {
  as("u2"); await fieldsScreen(); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "สูง\nรอ"); db.T.kanbanCustomField[3].options = { choices: ["สูง", "ด่วนมาก"] }; const go = gate((q) => q.path === "/boards/b1/fields"); await V.tap("kanban.fields.submit"); await V.tap("kanban.fields.sheet-dim"); await go(); await settle(80); eq(writes(), [], "ไม่ส่ง"); has(V.text(), "มีคนแก้ช่องนี้ก่อนหน้านี้", "บอก"); if (V.text().includes("รวมของเขาให้แล้ว")) throw new Error("พูดเกินจริง");
});
await test("R1-4 ไม่มีกำหนดส่ง: เอาวันเริ่มออก/ตั้งวันเริ่มอย่างเดียว = ไม่ตั้งกำหนดส่งให้ · วันเริ่มอนาคต เปิดมาไม่แดง บันทึกได้ เอากฎที่หยุดไว้ออกได้ · เลือกเตือนโดยไม่แตะวัน = ใช้วันที่แสดงอยู่ (ไม่ก่อนวันเริ่ม) · แตะวันก่อนวันเริ่มเอง = แดง", async () => {
  Object.assign(row("k1"), { dueAt: null, startAt: dueIn(-3, "00:00:00") }); await board(); await sheetDue(); await V.tap("kanban.due.start"); await V.tap("kanban.due.start.clear"); await V.tap("kanban.due.save"); await settle(120); eq([sent().map((q) => Object.keys(q.body).sort()), row("k1").dueAt, row("k1").startAt], [[["ifContentVersion", "startAt"]], null, null], "ออก");
  Object.assign(row("k1"), { startAt: dueIn(9, "09:30:00"), recurrenceRule: "FREQ=DAILY" }); net.asked = []; await board(); await sheetDue(); eq([V.has("kanban.due.bad"), !!V.get("kanban.due.save").props.disabled], [false, false], "เปิดมา"); await V.tap("kanban.due.repeat"); await V.tap("kanban.due.repeat.none"); await V.tap("kanban.due.save"); await settle(120); eq([writes(), row("k1").dueAt, row("k1").startAt.toISOString()], [["PUT /cards/k1/recurrence"], null, dueIn(9, "09:30:00").toISOString()], "กฎ"); net.asked = []; await sheetDue(); await V.tap("kanban.due.remind"); await V.tap("kanban.due.remind.60"); await V.tap("kanban.due.save"); await settle(120); eq([row("k1").dueAt?.toISOString(), row("k1").reminderMinutesBefore, writes()], [dueIn(9).toISOString(), 60, ["PATCH /cards/k1"]], "เตือน"); row("k1").dueAt = null; await board(); await sheetDue(); await V.tap("kanban.due.tomorrow"); eq(V.has("kanban.due.bad"), true, "แตะเอง");
});
await test("R1-6 จอการ์ดแสดงวันเริ่มใต้กำหนดส่ง พร้อมคำอ่านจอ · ไม่มี = ไม่มีบรรทัด · ผู้ดูก็เห็น", async () => {
  Object.assign(row("k1"), { dueAt: dueIn(5), startAt: at("2027-03-05T00:00:00") }); as("u6"); const k = await board(); has(V.text(), "เริ่ม ศ. 5 มี.ค.", "ผู้ดู"); has(V.get("kanban.card.due").props.accessibilityLabel, "เริ่ม ศ. 5 มี.ค.", "อ่านจอ"); row("k1").startAt = null; await k.v.reload(); await settle(40); eq(V.has("kanban.card.mark.start"), false, "ไม่มี");
});
await test("L9 ล้างค่า = แถบย้อนกลับ ตั้งค่าเดิมกลับได้จริงทุกชนิด · มีคนกรอกใหม่ไปแล้ว (จอรู้แล้ว) = ไม่ทับ", async () => {
  const vals = { fa: "ก", fb: 12.5, fc: at("2027-05-05T00:00:00").toISOString(), fd: "กลาง", fe: true }; for (const [id, value] of Object.entries(vals)) await S.call({ method: "PUT", path: `/cards/k1/fields/${id}`, body: { value }, key: `s${id}` }); const k = await board();
  for (const [id, value] of Object.entries(vals)) { await V.tap(`kanban.card.field.${id}`); await V.tap("kanban.field.clear"); await settle(60); eq([val("k1", id), V.has("kanban.field.clear"), !!k.v.bar?.undo], [null, false, true], `ล้าง ${id}`); has(k.v.bar.text, "ล้าง", "คำ"); await V.tap("kanban.card.undo"); await settle(60); eq(k.f(id).value, value, `ย้อน ${id}`); eq(!!val("k1", id), true, "ฐาน"); }
  await V.tap("kanban.card.field.fa"); await V.tap("kanban.field.clear"); await settle(60); await S.call({ method: "PUT", path: "/cards/k1/fields/fa", body: { value: "คนอื่น" }, key: "z" }); await k.v.store.load(true); await settle(40); await V.tap("kanban.card.undo"); await settle(60); eq(val("k1", "fa").valueText, "คนอื่น", "ไม่ทับ");
});
await test("L10 กางแถวทำซ้ำ/วันเริ่ม = เลื่อนให้แถวนั้นขึ้นมาเห็นคำอธิบาย", async () => {
  row("k1").dueAt = dueIn(5); await board(); await sheetDue(); V.scrolls.length = 0; const lay = V.get("kanban.due.repeat-box").props.onLayout; lay({ nativeEvent: { layout: { y: 300 } } }); await V.tap("kanban.due.repeat"); V.get("kanban.due.scroll").props.onContentSizeChange(300, 900); await settle(20); eq(V.scrolls.at(-1)?.y, 300, "เลื่อน"); V.scrolls.length = 0; V.get("kanban.due.scroll").props.onContentSizeChange(300, 950); eq(V.scrolls.length, 0, "ครั้งเดียวต่อการกาง");
});
await test("L11 กดลบแล้วยังไม่ลบ = ที่แก้ค้างไว้ยังอยู่ · ปิดแผ่นแล้วเปิดใหม่ = ค่าจริง", async () => {
  as("u2"); await fieldsScreen(); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.name", "ค้างไว้"); await V.type("kanban.fields.choices", "ก\nข"); await V.tap("kanban.fields.drop"); await V.tap("kanban.board-menu.cancel"); eq([V.value("kanban.fields.name"), V.value("kanban.fields.choices")], ["ค้างไว้", "ก\nข"], "อยู่"); await V.tap("kanban.fields.sheet-dim"); await V.tap("kanban.fields.row.fd"); eq(V.value("kanban.fields.name"), "ความเร่งด่วน", "ค่าจริง");
});
await test("L2 คนอื่นแก้ตัวเลือกระหว่างแผ่นเปิด (จอยังไม่รู้): กดบันทึก = ไม่ทับ บอก และรวมของเขาให้ดู · กดอีกครั้งได้ครบทั้งสองคน · ของที่เราเอาออกไม่กลับมา", async () => {
  as("u2"); await fieldsScreen(); await V.tap("kanban.fields.row.fd"); await V.type("kanban.fields.choices", "สูง\nกลาง\nไม่รีบ"); db.T.kanbanCustomField[3].options = { choices: ["สูง", "กลาง", "ต่ำ", "ด่วนมาก"] }; await V.tap("kanban.fields.submit"); await settle(120); eq([writes(), V.value("kanban.fields.choices")], [[], "สูง\nกลาง\nด่วนมาก\nไม่รีบ"], "ไม่ทับ"); has(V.text(), "มีคนแก้ช่องนี้", "บอก"); await V.tap("kanban.fields.submit"); await settle(120); eq([db.T.kanbanCustomField[3].options.choices, V.has("kanban.fields.submit")], [["สูง", "กลาง", "ด่วนมาก", "ไม่รีบ"], false], "ครบ");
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
