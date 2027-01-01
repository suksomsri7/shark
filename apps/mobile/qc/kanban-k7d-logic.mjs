// ข้อสอบตรรกะของใบ K7d: ปฏิทินของบอร์ด · ไทม์ไลน์ · ปฏิทินงานรวม — calView · timeView · planStore · planApi · hook จริงของจอ (usePlan.ts) วิ่งกับโค้ดเซิร์ฟเวอร์จริง
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7d-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   รุ่นถัดไป: SERVER_ROOT=/root/projects/shark-native-kanban TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json (ต้องมีทั้งสองตัว) · K5_SRC=<สำเนา src/features/kanban ที่ใส่บั๊กจงใจ> (ต้องแดง)
//   🔴 คำตอบทุกตัวมาจาก listBoardCalendar · listBoardTimeline · listSystemCalendar · getCalendarEvents · updateCardFields · getCardDetail ตัวจริง บนฐานจำลองในหน่วยความจำ
//      ด่านก่อนถึง = สคีมาของคำสั่งในทะเบียนจริง + ช่องที่ประตูแอปรับ (app-access) · ข้อผิดพลาดผ่าน mapError จริง
process.env.TZ = "Pacific/Honolulu"; // เครื่องของผู้ใช้อยู่คนละเขตเวลากับร้าน — วันของงานต้องไม่เปลี่ยน
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { planServer, setDb } from "./kanban-plan-server.mjs";
import { reactHost, settle } from "./kanban-react-host.mjs";
import { screenTree, yoga } from "./kanban-yoga.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");

// ───────── ฐานจำลอง ─────────
const T = { tenantId: "t", systemId: "s" };
let DB;
const Z = (s) => new Date(`${s}+07:00`);
const NOW = Z("2026-12-23T09:00:00").getTime();
let clock = NOW;
const RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(clock); } static now() { return clock; } };
const C = (id, title, dueAt, o = {}) => ({ id, cardNo: 1, title, boardId: "b1", columnId: "c1", dueAt: dueAt && Z(dueAt), startAt: null, completedAt: null, status: "ACTIVE", assigneeUserId: null, labels: [], description: null, mirrorOfId: null, recurrenceRule: null, recurrenceParentId: null, reminderMinutesBefore: null, archivedAt: null, archivedById: null, ...T, ...o });
function fresh() {
  DB = {
    writes: [],
    kanbanBoard: [["b1", "งานร้าน ป่าตอง"], ["b2", "งานขาย"]].map(([id, name]) => ({ id, name, color: "SLATE", status: "ACTIVE", visibility: "TENANT", unitId: null, ...T })),
    kanbanColumn: [["c1", "รอทำ", "b1"], ["c2", "กำลังทำ", "b1"], ["c3", "เสร็จแล้ว", "b1"], ["x1", "ลูกค้าใหม่", "b2"]].map(([id, name, boardId]) => ({ id, name, boardId, status: "ACTIVE", ...T })),
    kanbanLabel: [{ id: "l1", name: "ด่วน", color: "RED", sortOrder: 0 }, { id: "l2", name: "เอกสาร", color: "BLUE", sortOrder: 1 }],
    kanbanCardLabel: [{ cardId: "k1", labelId: "l1", tenantId: "t" }, { cardId: "k1", labelId: "l2", tenantId: "t" }],
    kanbanCardAssignee: [["k1", "u1"], ["k1", "u2"], ["k2", "u2"], ["k3", "u1"]].map(([cardId, userId]) => ({ cardId, userId, tenantId: "t" })),
    user: [{ id: "u1", name: "ธนา", email: "a@x.co" }, { id: "u2", name: null, email: "somchai@x.co" }],
    kanbanCard: [
      C("k1", "เติมถังอากาศ 12 ใบ", "2026-12-23T18:00:00", { startAt: Z("2026-12-22T00:00:00") }), C("k2", "ตอบลูกค้าเรื่องคอร์ส", "2026-12-23T23:59:00", { columnId: "c2" }),
      C("k3", "ต่อทะเบียนเรือ", "2026-12-21T20:00:00"), C("k4", "เที่ยงคืนพอดี", "2026-12-24T00:00:00"),
      C("k5", "ปลายเดือน", "2026-12-31T23:59:59"), C("k6", "ต้นเดือน", "2027-01-01T00:00:00"),
      C("k7", "เสร็จแล้ว", "2026-12-23T10:00:00", { completedAt: Z("2026-12-22T10:00:00"), columnId: "c3" }),
      C("t1", "อบรมพนักงาน", null), C("t2", "จองรถ", null, { startAt: Z("2026-12-28T00:00:00") }), C("t3", "สะท้อน", null, { mirrorOfId: "m1" }), C("t4", "เสร็จไม่มีวัน", null, { completedAt: Z("2026-12-01T10:00:00") }),
      C("m1", "ต้นฉบับ", "2026-12-29T12:00:00", { boardId: "b2", columnId: "x1" }), C("s1", "ใบเสนอราคา", "2026-12-24T12:00:00", { boardId: "b2", columnId: "x1" }),
    ],
    businessUnit: [{ id: "un1" }], appSystem: [{ id: "hr1", type: "HR" }],
    appointment: [{ id: "a1", svc: "ดำน้ำ", customerName: "คุณเจน", startAt: Z("2026-12-23T10:00:00"), endAt: Z("2026-12-23T11:00:00"), status: "CONFIRMED", unitId: "un1" }],
    hotelReservation: [], hrEmployeeUnit: [],
    hrLeave: [{ id: "lv1", type: "SICK", emp: "นิด", fromDate: Z("2026-12-24T00:00:00"), toDate: Z("2026-12-25T00:00:00"), status: "APPROVED" }],
  };
  setDb(DB);
}
fresh();
const S = await planServer({ server: SERVER, root: ROOT });
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
const { mapError } = await from("api/respond.ts");
const OP = Object.fromEntries(["boards.calendar", "boards.timeline", "calendar", "cards.setDue", "cards.update", "cards.get", "boards.get"].map((id) => [id, KANBAN_OPS.find((o) => o.id === id)]));

// ───────── โค้ดแอป (hook จริง + ตัวล้วน) ─────────
const H = await reactHost({ build, src: SRC, mobile: join(HERE, ".."), files: ["usePlan", "useCard", "calView", "timeView", "planStore", "planFails", "lateText", "useLate", "weeks", "panel", "gate", "bus", "menus", "strings", "ruleForm", "ruleFormStore"] });
const F = H.M;

// ───────── ประตู ─────────
const net = { asked: [], cut: null, hold: null, seen: new Map() };
const actor = () => ({ userId: "u1", role: globalThis.__tenantRole ?? "OWNER", unitAccess: ["*"], permissions: globalThis.__perm ?? {} });
async function serve(q) {
  const o = Object.values(OP).find((x) => x.method === q.m && new RegExp(`^${x.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path));
  if (!o) throw Object.assign(new Error(`ไม่พบเส้นทาง ${q.m} ${q.path}`), { status: 404 });
  const id = q.path.split("/")[2];
  const raw = q.m === "GET" ? q.query : q.body;
  const open = KANBAN_APP_ACCESS.open[o.id];
  if (!open) return { status: 404, error: { code: "not_found", message_en: "No operation matches this path." } };
  const extra = Object.keys(raw ?? {}).filter((k) => !open.input.split(" ").includes(k));
  if (extra.length) throw new Error(`ประตูแอปไม่รับช่อง ${extra} ของ ${o.id}`);
  const p = o.input ? o.input.safeParse(raw ?? {}) : { success: true, data: {} };
  if (!p.success) return { status: 422, error: { code: "validation", message_th: "ข้อมูลที่ส่งมาไม่ถูกต้อง", message_en: JSON.stringify(p.error.issues) } };
  const i = p.data, now = new Date(), who = actor();
  const filters = Object.fromEntries(["q", "assignee", "label", "due", "status", "column"].filter((k) => i[k]).map((k) => [k, i[k]]));
  if (o.id === "boards.calendar") return { data: await S.listBoardCalendar(T, who, id, { from: new Date(i.from), to: new Date(i.to), now, filters, includeExternal: i.includeExternal === true }) };
  if (o.id === "boards.timeline") { const w = S.timelineWindow(i.zoom ?? "month", now, i.from); return { data: { ...(await S.listBoardTimeline(T, who, id, { from: w.from, to: w.to, now, filters, ...(i.group ? { group: i.group } : {}) })), zoom: i.zoom, from: w.fromDay } }; }
  if (o.id === "calendar") return { data: await S.listSystemCalendar(T, who, { ...(i.from ? { from: new Date(i.from), to: new Date(i.to) } : S.calendarMonthWindow(i.month, now)), now }) };
  if (o.id === "cards.get") return { data: await S.getCardDetail(T, id) };
  if (o.id === "boards.get") { if (!globalThis.__board(id)) throw Object.assign(new Error("ไม่พบบอร์ดนี้"), { status: 404 }); return { data: { id, name: globalThis.__board(id).name, role: globalThis.__role ?? "ADMIN", starred: false, columns: DB.kanbanColumn.filter((c) => c.boardId === id).map((c) => ({ id: c.id, name: c.name, isDoneColumn: c.id === "c3", cards: DB.kanbanCard.filter((k) => k.columnId === c.id).map((k) => ({ id: k.id, columnId: c.id, title: k.title, dueAt: k.dueAt, completedAt: k.completedAt, labels: [], assigneeUserId: null, ...(net.tellMirror ? { isMirror: k.mirrorOfId !== null } : {}) })) })) } }; }
  const d = (x) => (x === undefined ? undefined : x === null ? null : new Date(x));
  return { data: { id: (await S.updateCardFields(T, id, { ...(i.dueAt !== undefined ? { dueAt: d(i.dueAt) } : {}), ...(i.startAt !== undefined ? { startAt: d(i.startAt) } : {}) })).id } };
}
globalThis.fetch = async (url, o) => {
  const u = new URL(url);
  const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] };
  net.asked.push(q);
  const how = net.cut?.(q, net.asked.length);
  if (net.hold) await net.hold(q);
  const late = net.after?.(q); // คำตอบคิดเสร็จแล้ว (ข้อมูลตอนนี้) แต่ถึงแอปช้า
  if (how === "off") throw new TypeError("fetch failed");
  let a;
  if (how && how !== "lost") a = how;
  else if (q.key && net.seen.has(q.key)) a = net.seen.get(q.key);
  else { try { a = await serve(q); } catch (e) { if (process.env.DEBUG7) console.log("  !", q.m, q.path, e.stack?.slice(0, 500)); const m = mapError(e); a = { status: m.status, error: { code: m.code, message_th: m.message_th, message_en: m.message_en } }; if (/ประตูแอปไม่รับ|ไม่พบเส้นทาง/.test(e.message)) problems.push(e.message); } if (q.key) net.seen.set(q.key, a); }
  if (late) { a = JSON.parse(JSON.stringify(a)); await late; }
  if (how === "lost") throw new TypeError("fetch failed");
  return { ok: !a.status, status: a.status ?? 200, headers: new Headers(), json: async () => JSON.parse(JSON.stringify(a)) };
};
const problems = [];
const writes = () => net.asked.filter((q) => q.m !== "GET");
const gets = (re) => net.asked.filter((q) => q.m === "GET" && re.test(q.path));

const results = [];
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
async function test(name, fn) {
  let t;
  fresh(); clock = NOW; Object.assign(net, { asked: [], cut: null, hold: null, after: null, seen: new Map(), tellMirror: false }); problems.length = 0; globalThis.__role = "ADMIN"; globalThis.__tenantRole = undefined; globalThis.__perm = undefined; F.resetGate(); await H.focus(true);
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), 20000); })]);
    if (problems.length) throw new Error(problems.join(" · "));
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false, why: e.message }); console.log(`FAIL  ${name} — ${e.message}`); } finally { clearTimeout(t); for (const s of open.splice(0)) await s.unmount(); }
}
const open = [];
const mount = async (hook, args) => { const r = await H.mount(hook, args, 80); open.push(r); if (r.error) throw r.error; return r; };
const AT = { boardId: "b1", sys: "s", tenantId: "t" };
const cal = async (o = {}) => { const r = await mount(F.useBoardCal, { ...AT, ...o }); return { r, f: () => r.value }; };
const tl = async () => { const r = await mount(F.useTimeline, AT); return { r, f: () => r.value }; };
const titles = (c, day) => (c.data?.days[day]?.cards ?? []).map((x) => x.id);
/** ค้างคำตอบไว้จนสั่งปล่อย */
const gate = (match) => { let go; const p = new Promise((ok) => (go = ok)); net.hold = async (q) => { if (match(q)) await p; }; return async () => { net.hold = null; go(); await settle(); }; };
/** คำขออ่านครั้งแรกหลังจากนี้ได้คำตอบเก่าที่มาช้า */
const stale = () => { let go; const p = new Promise((ok) => (go = ok)); let n = 0; net.after = (q) => (q.path.endsWith("/calendar") && !n++ ? p : null); return async () => { go(); await settle(); }; };
const day = (iso) => `${iso}T00:00:00+07:00`;
const ms = (iso) => RealDate.parse(iso);

// ───────── ตาราง ─────────
await test("ตารางเดือน: เริ่มวันอาทิตย์ เต็มสัปดาห์ มีวันของเดือนข้างเคียง (ธ.ค. 2569 ตรงแบบ 29 30 … 1 2) · ก.พ. อธิกสุรทิน 2571 · เดือน 4/6 สัปดาห์ · คร่อมปี", () => {
  const g = (ym) => { const d = F.gridDays({ mode: "month", ym, day: `${ym}-01` }); return [d[0], d.at(-1), d.length]; };
  eq([g("2026-12"), g("2028-02"), g("2027-02"), g("2026-02"), g("2027-05"), g("2027-01")], [["2026-11-29", "2027-01-02", 35], ["2028-01-30", "2028-03-04", 35], ["2027-01-31", "2027-03-06", 35], ["2026-02-01", "2026-02-28", 28], ["2027-04-25", "2027-06-05", 42], ["2026-12-27", "2027-02-06", 42]], "ช่วง");
  eq(F.gridDays({ mode: "month", ym: "2028-02", day: "2028-02-01" }).includes("2028-02-29"), true, "29 ก.พ.");
  for (let y = 2026; y < 2030; y++) for (let m = 1; m <= 12; m++) { const d = F.gridDays({ mode: "month", ym: `${y}-${String(m).padStart(2, "0")}`, day: "" }); if (d.length % 7 || new RealDate(d[0]).getUTCDay() !== 0 || new Set(d).size !== d.length) throw new Error(`${y}-${m}`); }
  eq(F.windowOf(F.gridDays({ mode: "month", ym: "2026-12", day: "2026-12-01" })), { from: new RealDate(day("2026-11-29")).toISOString(), to: new RealDate(day("2027-01-03")).toISOString() }, "ช่วงที่ถาม = เที่ยงคืนไทย");
  eq(F.windowOf(F.gridDays({ mode: "week", ym: "", day: "2027-01-01" })), { from: new RealDate(day("2026-12-27")).toISOString(), to: new RealDate(day("2027-01-03")).toISOString() }, "สัปดาห์คร่อมปี");
});
await test("เดินเดือน/สัปดาห์: เดือนที่มีวันนี้เลือกวันนี้ เดือนอื่นวันที่ 1 · สัปดาห์คงวันเดิม · แตะวันจางไปเดือนนั้น · สลับโหมดคงวันที่เลือก · ชื่อช่วง พ.ศ./ค.ศ. ข้ามเดือน/ปี", () => {
  const T0 = "2026-12-23"; const s = F.navStart(T0);
  eq([F.navShift(s, 1, T0), F.navShift(F.navShift(s, 1, T0), -1, T0).day, F.navShift(F.navPick(s, "2026-12-05"), -1, T0).day], [{ mode: "month", ym: "2027-01", day: "2027-01-01" }, T0, "2026-11-01"], "เดือน");
  const w = F.navMode(F.navPick(s, "2026-12-31"), "week"); eq([w.ym, F.navShift(w, 1, T0).day, F.navShift(w, 1, T0).ym, F.navShift(w, -1, T0).day], ["2026-12", "2027-01-07", "2027-01", T0], "สัปดาห์ (มีวันนี้ = วันนี้)");
  eq(F.navPick(s, "2027-01-02").ym, "2027-01", "วันจาง"); eq(F.navMode({ ...w, day: "2027-01-02" }, "month").ym, "2027-01", "กลับเดือน");
  eq([F.navTitle(s, T0, "th"), F.navTitle(s, T0, "en"), F.navTitle(F.navMode(s, "week"), T0, "th"), F.navTitle(w, T0, "th"), F.navTitle(F.navMode(F.navPick(s, "2026-12-01"), "week"), T0, "en")], ["ธันวาคม 2569", "December 2026", "20 – 26 ธ.ค.", "27 ธ.ค. 2569 – 2 ม.ค. 2570", "29 Nov – 5 Dec"], "ชื่อช่วง");
  eq([F.dayTitle(T0, "th"), F.dayTitle(T0, "en")], ["พุธ 23 ธ.ค.", "Wednesday 23 Dec"], "หัววัน");
});

// ───────── ปฏิทินของบอร์ด ─────────
await test("ปฏิทินของบอร์ด (hook จริง + listBoardCalendar จริง · เครื่องอยู่ฮาวาย): 23:59 กับ 00:00 อยู่คนละวัน · สิ้นเดือน/ต้นปีอยู่ถูกวัน · งานเสร็จซ่อน · ขอเฉพาะช่องที่ประตูรับ · วาดไม่วน", async () => {
  const s = await cal(); const f = s.f();
  eq([titles(f, "2026-12-23"), titles(f, "2026-12-24"), titles(f, "2026-12-31"), titles(f, "2027-01-01"), titles(f, "2026-12-21")], [["k1", "k2"], ["k4"], ["k5"], ["k6"], ["k3"]], "วัน");
  eq(f.data.tray.map((x) => x.id), ["t1", "t2", "t3"], "ถาด (ไม่รวมงานเสร็จ)"); eq([f.nav.day, f.today, f.title, f.data.name, f.can], ["2026-12-23", "2026-12-23", "ธันวาคม 2569", "งานร้าน ป่าตอง", true], "จอ");
  eq(gets(/calendar/).map((q) => q.query), [{ from: new RealDate(day("2026-11-29")).toISOString(), to: new RealDate(day("2027-01-03")).toISOString(), status: "open" }], "คำขอเดียว"); if (s.r.renders > 12) throw new Error(`วาด ${s.r.renders}`);
  const c = (d) => f.cells.find((x) => x.day === d); eq([c("2026-12-23").dot, c("2026-12-21").dot, c("2026-12-22").dot, c("2027-01-01").off, c("2026-12-23").on], ["task", "late", "none", true, true], "จุด");
  eq([c("2026-12-23").label, c("2026-12-21").label, c("2026-12-22").label], ["วันนี้ พุธ 23 ธ.ค. 2 งาน", "จันทร์ 21 ธ.ค. 1 งาน เลยกำหนด 1", "อังคาร 22 ธ.ค. ไม่มีงาน"], "คำอ่านจอ");
});
await test("งานของวันที่เลือก: หัว \"พุธ 23 ธ.ค. · 2 งาน\" · ป้าย = เวลา / วันนี้ (ตั้งแค่วัน) / เลย N · คอลัมน์ · คน (ไม่มีอีเมลหลุด) · เรียงตามเวลา · งานเสร็จท้ายสุดเมื่อเปิดดู", async () => {
  const s = await cal(); const rows = () => s.f().lines.filter((x) => x.kind === "row").map((x) => [x.id, x.chip?.text ?? null, x.sub]);
  eq([s.f().lines[0].title, s.f().lines[0].n], ["พุธ 23 ธ.ค.", "2 งาน"], "หัว");
  const got = rows(); eq(got.map((x) => x.slice(0, 2)), [["k1", "18:00"], ["k2", "วันนี้"]], "ป้าย"); if (JSON.stringify(s.f().data).includes("@")) throw new Error("อีเมลหลุด"); eq(got[0][2].startsWith("รอทำ · ธนา · "), true, "คน");
  s.f().pick("2026-12-21"); await settle(); eq(rows(), [["k3", "เลย 1 วัน", "รอทำ · ธนา"]], "เลยกำหนด"); s.f().pick("2026-12-22"); await settle(); eq(s.f().lines, [], "วันว่าง");
  s.f().pick("2026-12-23"); s.f().setDone(true); await settle(); eq(rows().map((x) => x.slice(0, 2)), [["k1", "18:00"], ["k2", "วันนี้"], ["k7", "เสร็จแล้ว"]], "งานเสร็จ"); eq("status" in gets(/calendar/).at(-1).query, false, "ไม่กรองสถานะ"); eq(s.f().data.tray.map((x) => x.id), ["t1", "t2", "t3"], "งานเสร็จไม่อยู่ในถาด");
});
await test("งานจากระบบอื่น: ปิดไว้ = ไม่ขอ · เปิด = ชื่อตามที่เซิร์ฟเวอร์ส่ง + ป้ายที่มา · ใบลาเห็นเฉพาะคนที่เซิร์ฟเวอร์ให้ · ไม่ปนกับงาน · จุดคนละแบบ", async () => {
  const s = await cal(); eq(s.f().others, [], "ปิด"); s.f().setExt(true); await settle(); eq(gets(/calendar/).at(-1).query.includeExternal, "true", "ขอ");
  eq(s.f().others, [{ id: "APPOINTMENT:a1", title: "ดำน้ำ — คุณเจน", kind: "นัดหมาย", time: "10:00" }], "นัด"); eq(s.f().lines.some((x) => x.id === "a1"), false, "ไม่เป็นแถวการ์ด");
  s.f().pick("2026-12-24"); await settle(); eq(s.f().others.map((x) => [x.title, x.kind, x.time]), [["ลาป่วย — นิด", "วันลา", ""]], "ใบลา");
  DB.kanbanCard = DB.kanbanCard.filter((k) => k.id !== "k4"); await s.f().refresh(); await settle(); const c = s.f().cells.find((x) => x.day === "2026-12-24"); eq([c.dot, c.label], ["other", "พฤหัสบดี 24 ธ.ค. ไม่มีงาน จากระบบอื่น 1 รายการ"], "จุด");
  globalThis.__tenantRole = "STAFF"; globalThis.__perm = { kanban: true }; await s.f().refresh(); await settle(); if (JSON.stringify(s.f().data).includes("นิด")) throw new Error("คนไม่มีสิทธิ์เห็นใบลา");
});
await test("กรองคน: ส่ง assignee · ไม่ใช้ผลของคนก่อน", async () => {
  const s = await cal(); s.f().setWho("me"); await settle(); eq([gets(/calendar/).at(-1).query.assignee, titles(s.f(), "2026-12-23")], ["me", ["k1"]], "ของฉัน"); s.f().setWho({ userId: "u2", name: "สมชาย" }); await settle(); eq([gets(/calendar/).at(-1).query.assignee, titles(s.f(), "2026-12-23")], ["u2", ["k1", "k2"]], "คนอื่น");
});
await test("ผลเดือนเก่ามาช้าไม่ทับเดือนใหม่ (ทั้งสำเร็จและล้ม) · กลับเดือนเดิมเห็นของที่จำไว้ทันทีแล้วโหลดซ้ำ", async () => {
  const s = await cal(); const jan = (q) => q.path.endsWith("/calendar") && q.query.from === new RealDate(day("2026-12-27")).toISOString();
  let go = gate(jan); s.f().shift(1); await settle(); eq([s.f().title, s.f().data, s.f().seen.name], ["มกราคม 2570", null, "งานร้าน ป่าตอง"], "รอ (ชื่อบอร์ดไม่หาย)"); s.f().shift(1); await settle(); eq([s.f().title, !!s.f().data], ["กุมภาพันธ์ 2570", true], "ก.พ. มาก่อน"); await go(); eq([s.f().title, Object.keys(s.f().data.days)], ["กุมภาพันธ์ 2570", []], "ม.ค. มาช้า");
  net.cut = (q) => (jan(q) ? "off" : null); go = gate(jan); s.f().shift(-1); await settle(); s.f().shift(-1); await settle(); eq(titles(s.f(), "2026-12-23"), ["k1", "k2"], "ธ.ค."); await go(); eq([s.f().title, s.f().state.error, s.f().bar], ["ธันวาคม 2569", null, null], "ล้มมาช้า");
});
await test("เปิดไม่สำเร็จ = จอผิดพลาด + ลองใหม่ได้ · มีของเดิมแล้วดึงลงล้ม = ของเดิมอยู่ + บอกบนแถบ · กลับเข้าจอเงียบ ๆ", async () => {
  net.cut = () => "off"; const s = await cal(); eq([s.f().data, !!s.f().state.error], [null, true], "ล้ม"); net.cut = null; s.f().retry(); await settle(); eq([!!s.f().data, s.f().state.error], [true, null], "ลองใหม่");
  net.cut = () => "off"; await s.f().refresh(); await settle(); eq([!!s.f().data, s.f().bar?.bad, s.f().refreshing], [true, true, false], "ดึงลง"); s.f().closeBar(); await settle(); await H.focus(false); await H.focus(true); eq([!!s.f().data, s.f().bar], [true, null], "โฟกัสกลับ");
});

// ───────── ตั้งวัน ─────────
const DUE = "2026-12-26T11:00:00.000Z";
await test("ตั้งวันจากถาด: ขึ้นจอทันที + ไปวันนั้น · ระหว่างรอไม่มีปุ่มย้อนกลับ · สำเร็จ = แถบย้อนกลับ · ย้อน = กลับถาด (เซิร์ฟเวอร์ null จริง) · ส่งแค่ dueAt", async () => {
  const s = await cal(); const go = gate((q) => q.m === "POST"); s.f().schedule("t1", DUE); await settle();
  eq([titles(s.f(), "2026-12-26"), s.f().data.tray.map((x) => x.id), s.f().nav.day, s.f().bar], [["t1"], ["t2", "t3"], "2026-12-26", null], "ทันที"); await go(); await settle();
  eq([s.f().bar.text, !!s.f().bar.undo, titles(s.f(), "2026-12-26"), writes()[0].body, writes()[0].path], ["ตั้งกำหนดส่งแล้ว ส. 26 ธ.ค. 18:00", true, ["t1"], { dueAt: DUE }, "/cards/t1/due"], "สำเร็จ");
  s.f().undo(); await settle(80); eq([DB.kanbanCard.find((k) => k.id === "t1").dueAt, s.f().data.tray.map((x) => x.id), titles(s.f(), "2026-12-26"), s.f().bar.text, !!s.f().bar.undo], [null, ["t1", "t2", "t3"], [], "เอาวันเดิมกลับมาแล้ว", false], "ย้อน"); eq(new Set(writes().map((w) => w.key)).size, 2, "คีย์คนละตัว");
});
await test("ตั้งวันล้ม: 500 = กลับถาด + บอกชื่องาน · เน็ตหลุดหลังเซิร์ฟเวอร์ทำแล้ว = ส่งซ้ำคีย์เดิม ไม่ทำสองครั้ง · 403 = บอกสิทธิ์และปิดการแก้", async () => {
  const bad = { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } }; const s = await cal(); net.cut = (q) => (q.m === "POST" ? bad : null); s.f().schedule("t1", DUE); await settle(60);
  eq([s.f().data.tray.map((x) => x.id), titles(s.f(), "2026-12-26"), s.f().bar, s.f().fail.text.includes("อบรมพนักงาน"), s.f().fail.again], [["t1", "t2", "t3"], [], null, true, false], "500");
  let n = 0; net.asked = []; net.cut = (q) => (q.m === "POST" && !n++ ? "lost" : null); s.f().schedule("t1", DUE); await settle(60); eq([writes().length, new Set(writes().map((w) => w.key)).size, DB.writes.length, titles(s.f(), "2026-12-26"), !!s.f().bar.undo, s.f().fail], [2, 1, 1, ["t1"], true, null], "ส่งซ้ำ · ใบเดิมสำเร็จแล้ว ข้อความล้มหาย");
  net.cut = (q) => (q.m === "POST" ? { status: 403, error: { code: "scope_missing", message_th: "ไม่มีสิทธิ์", message_en: "x" } } : null); DB.kanbanCard.push(C("t9", "อีกใบ", null)); await s.f().refresh(); await settle(); s.f().schedule("t9", DUE); await settle(60); eq([s.f().fail.text, s.f().can, s.f().data.tray.some((x) => x.id === "t9")], ["คุณยังไม่มีสิทธิ์แก้การ์ดนี้", false, true], "403");
});
await test("ใบสะท้อนในถาด: ไม่เขียนทับกำหนดส่งของต้นฉบับ (รุ่น production ไม่บอกว่าเป็นใบสะท้อน ⇒ ถาม cards.get ก่อน) · รุ่นที่บอก = จอรู้ล่วงหน้า · วันเริ่มหลังวันที่เลือก = ไม่ส่ง บอกวิธีแก้", async () => {
  const s = await cal(); s.f().schedule("t3", DUE); await settle(60); eq([writes().length, DB.kanbanCard.find((k) => k.id === "m1").dueAt.toISOString(), s.f().fail.text, s.f().data.tray.some((x) => x.id === "t3")], [0, "2026-12-29T05:00:00.000Z", "“สะท้อน” เป็นงานจากบอร์ดอื่น แตะอีกครั้งเพื่อเปิดการ์ดแล้วดูหรือเปลี่ยนวันที่นั่น", true], "ไม่ทับ"); eq([s.f().mirrored("t3"), s.f().mirrored("t1")], [true, false], "แตะครั้งหน้าเปิดการ์ด");
  s.f().closeFail(); s.f().schedule("t2", DUE); await settle(60); eq([writes().length, s.f().fail.text.includes("“จองรถ” เริ่ม จ. 28 ธ.ค."), s.f().data.tray.some((x) => x.id === "t2")], [0, true, true], "วันเริ่ม"); s.f().schedule("t2", "2026-12-30T11:00:00.000Z"); await settle(60); eq([writes().length, titles(s.f(), "2026-12-30"), s.f().fail], [1, ["t2"], null], "หลังวันเริ่ม = ได้");
  net.tellMirror = true; await s.f().refresh(); await settle(); eq([...s.f().data.mirrors], ["t3"], "รุ่นถัดไป");
});
await test("ตั้งสองใบรัว ๆ: ส่งทีละใบตามลำดับ · ใบแรกล้มใบที่สองยังอยู่ · โหลดที่คาบเกี่ยวกับการเขียนไม่ดึงของเก่ากลับ", async () => {
  DB.kanbanCard.push(C("t8", "ใบสอง", null)); const s = await cal(); net.cut = (q) => (q.path === "/cards/t1/due" ? { status: 422, error: { code: "unprocessable", message_th: "ทำไม่ได้", message_en: "x" } } : null);
  const go = gate((q) => q.m === "POST"); const slow = s.f().refresh(); s.f().schedule("t1", DUE); s.f().schedule("t8", DUE); await settle(); eq(titles(s.f(), "2026-12-26"), ["t1", "t8"], "เห็นทั้งคู่ แม้มีโหลดคาบเกี่ยว"); await slow; eq(writes().length, 1, "ทีละใบ"); await go(); await settle(80);
  eq([titles(s.f(), "2026-12-26"), s.f().data.tray.some((x) => x.id === "t1"), writes().map((w) => w.path)], [["t8"], true, ["/cards/t1/due", "/cards/t8/due"]], "ผล");
});
await test("คำตอบเก่าที่มาช้า: ช่วงเดียวกันโหลดสองครั้ง ครั้งแรกมาทีหลัง = ทิ้ง · มาระหว่างใบที่สองยังรอผล = ใบแรกที่ตั้งสำเร็จแล้วไม่เด้งกลับ · ตั้งหลังเที่ยงคืนขึ้นถูกวันไทยระหว่างรอ", async () => {
  const s = await cal(); let go = stale(); const a = s.f().refresh(); await settle(); DB.kanbanCard.push(C("n1", "มาใหม่", "2026-12-22T10:00:00")); await s.f().refresh(); await settle(); eq(titles(s.f(), "2026-12-22"), ["n1"], "ใหม่"); await go(); await a; eq(titles(s.f(), "2026-12-22"), ["n1"], "ของเก่าทิ้ง");
  DB.kanbanCard.push(C("t8", "ใบสอง", null)); await s.f().refresh(); await settle(); go = stale(); const b = s.f().refresh(); await settle(); const free = gate((q) => q.path === "/cards/t8/due"); s.f().schedule("t1", DUE); s.f().schedule("t8", "2026-12-26T18:30:00.000Z"); await settle(); eq([titles(s.f(), "2026-12-26"), titles(s.f(), "2026-12-27"), DB.writes.length], [["t1"], ["t8"], 1], "ระหว่างรอ"); await go(); await b; eq([titles(s.f(), "2026-12-26"), titles(s.f(), "2026-12-27")], [["t1"], ["t8"]], "ไม่เด้ง"); await free(); await settle(60); eq([titles(s.f(), "2026-12-26"), titles(s.f(), "2026-12-27")], [["t1"], ["t8"]], "จบ");
});
await test("ล้มตอนผู้ใช้อยู่จออื่น/ปิดจอไปแล้ว = ส่งต่อจอที่อยู่ข้างหน้า ไม่เงียบ · จอบอร์ดข้างหลังได้ข่าวเมื่อสำเร็จ · การ์ดเปลี่ยนที่จออื่น = โหลดใหม่", async () => {
  const heard = []; const off = F.onLate("u:t", null, (l) => heard.push(...l)); let news = 0; const off2 = F.onChanged("board", "b1", () => news++);
  for (const how of ["away", "gone"]) { const s = await cal(); net.cut = (q) => (q.m === "POST" ? { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } } : null); const go = gate((q) => q.m === "POST"); s.f().schedule("t1", DUE); await settle(); if (how === "gone") await s.r.unmount(); else await H.focus(false); await go(); await settle(60); eq([heard.length, heard[0]?.text.includes("อบรมพนักงาน")], [1, true], how); heard.length = 0; await H.focus(true); net.cut = null; }
  eq(news, 0, "ล้มไม่ประกาศ"); const s = await cal(); s.f().schedule("t1", DUE); await settle(60); eq(news, 1, "ประกาศ"); const n = gets(/calendar/).length; F.emitChanged("card", "b1"); await settle(); eq(gets(/calendar/).length > n, true, "โหลดใหม่"); off(); off2();
});
await test("ผู้ดูอย่างเดียว: ตั้งวันไม่ได้ (ไม่ส่งอะไร) · สิทธิ์จาก viewerCan.bulkUpdate = false ก็ปิด", async () => { globalThis.__role = "VIEWER"; const s = await cal(); eq(s.f().can, false, "ผู้ดู"); s.f().schedule("t1", DUE); await settle(); eq(writes().length, 0, "ไม่ส่ง"); });
await test("เปิดค้างข้ามเที่ยงคืน: โหลดซ้ำแล้ว \"วันนี้\" เลื่อน · ไม่รู้ระบบ (ลิงก์ตรง) และไม่มีระบบเลย = จอผิดพลาด ไม่ค้าง", async () => {
  const s = await cal(); clock = Z("2026-12-24T00:00:30").getTime(); await H.focus(false); await H.focus(true); eq([s.f().today, s.f().cells.find((c) => c.day === "2026-12-23").dot], ["2026-12-24", "late"], "วันใหม่"); clock = NOW; const x = await cal({ sys: null }); eq([x.f().data, !!x.f().state.error], [null, true], "ลิงก์ตรง");
});

// ───────── ซ่อนทางเข้า ─────────
await test("ซ่อนทางเข้า: เซิร์ฟเวอร์ไม่มีคำสั่ง/ขาดสิทธิ์ระดับร้าน = ทุกบอร์ด · ไม่ได้อยู่บอร์ด = บอร์ดนั้น · เน็ตล้มไม่ปิด · ปฏิทินกับไทม์ไลน์ปิดแยกกัน · จอไม่วน", async () => {
  const none = { status: 404, error: { code: "not_found", message_th: "ไม่พบปลายทาง", message_en: "No operation matches this path." } }; const rows = (b) => F.boardRows({ manage: {}, role: "ADMIN", starred: null, watching: null }, (v) => !F.isShut("u:t", `${v}:${b}`)).slice(0, 3);
  eq(rows("b1"), ["list", "calendar", "timeline"], "เปิด"); net.cut = (q) => (q.path.endsWith("/timeline") ? none : null); const s = await tl(); eq([s.f().blocked, rows("b1"), rows("b2")], ["missing", ["list", "calendar", "summary"], ["list", "calendar", "summary"]], "ไม่มีคำสั่ง"); if (s.r.renders > 12) throw new Error(`วาด ${s.r.renders}`);
  net.cut = (q) => (q.path.endsWith("/calendar") ? { status: 403, error: { code: "forbidden", message_th: "ไม่ได้อยู่บอร์ด", message_en: "x" } } : null); const c = await cal(); eq([c.f().blocked, F.isShut("u:t", "calendar:b1"), F.isShut("u:t", "calendar:b2")], ["denied", true, false], "รายบอร์ด");
  F.resetGate(); net.cut = () => "off"; await cal(); eq(F.isShut("u:t", "calendar:b1"), false, "เน็ต"); net.cut = (q) => (q.path === "/calendar" ? { status: 403, error: { code: "scope_missing", message_th: "x", message_en: "x" } } : null); await mount(F.useAllCal, { sys: "s", tenantId: "t" }); eq([F.isShut("u:t", "calendarAll:s"), F.isShut("u:t", "rules:b1"), F.isShut("u:t", "reports")], [true, false, false], "ปฏิทินรวม");
  for (const id of ["boards.calendar", "boards.timeline", "calendar"]) if (!KANBAN_APP_ACCESS.open[id]) throw new Error(`${id} ไม่เปิดในประตูแอปรุ่นนี้`);
});

// ───────── ปฏิทินงานรวม ─────────
await test("ปฏิทินงานรวม (listSystemCalendar จริง): ทุกบอร์ดในคำขอเดียว · ท้ายช่วงไม่รวมเที่ยงคืนวันถัดไป · แถวบอกชื่อบอร์ด · เลือกบอร์ด/แสดงงานเสร็จไม่ถามใหม่", async () => {
  DB.kanbanCard.push(C("z1", "พ้นตาราง", "2027-01-03T00:00:00")); const r = await mount(F.useAllCal, { sys: "s", tenantId: "t" }); const f = () => r.value;
  eq([titles(f(), "2026-12-23"), titles(f(), "2026-12-24"), titles(f(), "2027-01-03")], [["k1", "k2"], ["k4", "s1"], []], "วัน"); const q = gets(/^\/calendar$/); eq([q.length, q[0].query.to], [1, new RealDate(ms(day("2027-01-03")) - 1).toISOString()], "คำขอ"); eq(f().boards.map((b) => b.id), ["b1", "b2"], "บอร์ด");
  f().pick("2026-12-24"); await settle(); eq(f().lines.filter((x) => x.kind === "row").map((x) => x.sub), ["งานร้าน ป่าตอง · รอทำ", "งานขาย · ลูกค้าใหม่"], "ชื่อบอร์ด"); f().setBoard("b2"); await settle(); eq([titles(f(), "2026-12-24"), titles(f(), "2026-12-23"), gets(/^\/calendar$/).length], [["s1"], [], 1], "เลือก"); f().setBoard(null); f().setDone(true); await settle(); eq([titles(f(), "2026-12-23"), gets(/^\/calendar$/).length], [["k1", "k2", "k7"], 1], "งานเสร็จ"); eq([f().state.can, f().data.tray], [false, []], "อ่านอย่างเดียว");
});

// ───────── ไทม์ไลน์ ─────────
const row = (f, id) => f.lines.find((x) => x.kind === "row" && x.id === id);
await test("ไทม์ไลน์ (listBoardTimeline จริง · เซิร์ฟเวอร์เริ่มวันจันทร์): สัปดาห์ อา–ส · ตำแหน่งแท่ง · จำนวนวันรวมหัวท้าย · งานวันเดียว · งานยาวที่ส่งเดือนหน้าไม่หาย · คำขอถูกช่อง", async () => {
  DB.kanbanCard.push(C("L1", "งานยาว", "2027-01-20T12:00:00", { startAt: Z("2026-12-18T00:00:00") }), C("L2", "พ้นสัปดาห์", "2026-12-28T12:00:00")); const s = await tl(); const f = s.f();
  eq([f.title, f.win.from, f.win.to, f.zoom, f.group], ["20 – 26 ธ.ค.", "2026-12-20", "2026-12-26", "week", "none"], "ช่วง"); eq(gets(/timeline/).map((q) => q.query), [{ zoom: "quarter", from: "2026-12-20", group: "column", status: "open" }], "คำขอ");
  eq(f.lines.map((x) => x.id), ["L1", "k3", "k1", "k2", "k4"], "เรียงตามวันเริ่ม ไม่มีหัวกลุ่ม"); const pos = (id) => { const x = row(f, id); return [Math.round(x.left * 7), Math.round(x.width * 7), x.cutL, x.cutR]; };
  eq([pos("k1"), pos("k2"), pos("k3"), pos("L1")], [[2, 2, false, false], [3, 1, false, false], [1, 1, false, false], [0, 7, true, true]], "แท่ง"); eq(["k1", "k2", "L1"].map((id) => row(f, id).when), ["อ. 22 – พ. 23 · 2 วัน", "พ. 23 · วันเดียว", "ศ. 18 ธ.ค. – พ. 20 ม.ค. · 34 วัน"], "ช่วงวัน"); eq([row(f, "k3").late, row(f, "k1").late, f.data.unscheduled], [true, false, 3], "เลย/ไม่มีวัน");
  if (JSON.stringify(f.data.rows).includes("@")) throw new Error("อีเมลหลุด");
});
await test("ไทม์ไลน์: ซูมเดือน/3 เดือน · ก่อน/ถัดไป · ซูมกลับเห็นวันนี้ · จัดกลุ่มคอลัมน์/คน/ป้าย (ใบเดียวอยู่หลายกลุ่มได้ คีย์ไม่ซ้ำ · กลุ่ม \"ไม่มี\" ตามภาษา · อีเมลไม่หลุด)", async () => {
  const s = await tl(); s.f().setZoom("month"); await settle(); eq([s.f().title, gets(/timeline/).at(-1).query.from, s.f().lines.map((x) => x.id)], ["ธันวาคม 2569", "2026-12-01", ["k3", "k1", "k2", "k4", "k5"]], "เดือน"); eq(row(s.f(), "k5").when, "พฤ. 31 ธ.ค. · วันเดียว", "มีเดือน");
  s.f().shift(1); await settle(); eq([s.f().title, s.f().lines.map((x) => x.id)], ["มกราคม 2570", ["k6"]], "ถัดไป"); s.f().goToday(); s.f().setZoom("quarter"); await settle(); eq([s.f().win.days, s.f().win.from], [91, "2026-12-21"], "13 สัปดาห์เริ่มจันทร์ = ช่วงของเซิร์ฟเวอร์"); s.f().setZoom("week"); await settle(); eq(s.f().title, "20 – 26 ธ.ค.", "กลับ");
  s.f().setGroup("column"); await settle(); eq(s.f().lines.map((x) => x.title), ["รอทำ", "ต่อทะเบียนเรือ", "เติมถังอากาศ 12 ใบ", "เที่ยงคืนพอดี", "กำลังทำ", "ตอบลูกค้าเรื่องคอร์ส"], "คอลัมน์"); s.f().setGroup("label"); await settle(); eq([s.f().lines.filter((x) => x.kind === "head").map((x) => x.title), new Set(s.f().lines.map((x) => x.key)).size === s.f().lines.length], [["ด่วน", "เอกสาร", "ไม่มีป้าย"], true], "ป้าย");
  s.f().setGroup("assignee"); await settle(); const heads = s.f().lines.filter((x) => x.kind === "head").map((x) => x.title); eq([heads.includes("ธนา"), heads.at(-1), heads.some((h) => h.includes("@")), heads.length], [true, "ยังไม่มีคนรับ", false, 3], "คน");
});
await test("แก้ช่วงวัน: ขึ้นจอทันที · ส่ง startAt+dueAt (คงเวลาเดิม · วันเริ่มใหม่ = เที่ยงคืนไทย) · ย้อนได้ทั้งสองค่า · ล้มแล้วกลับ · ไม่ได้แก้ = ไม่ส่ง", async () => {
  const s = await tl(); const bar = (id) => row(s.f(), id).bar; const go = gate((q) => q.m === "PATCH"); eq(s.f().setRange(bar("k2"), { start: "2026-12-21", end: "2026-12-25" }), true, "ส่ง"); await settle(); eq([row(s.f(), "k2").when, s.f().bar], ["จ. 21 – ศ. 25 · 5 วัน", null], "ทันที"); await go(); await settle(60);
  eq([writes()[0].path, writes()[0].body], ["/cards/k2", { startAt: "2026-12-20T17:00:00.000Z", dueAt: "2026-12-25T16:59:00.000Z" }], "เนื้อ"); eq([s.f().bar.text, !!s.f().bar.undo], ["แก้ช่วงวันแล้ว", true], "แถบ"); s.f().undo(); await settle(60); const k = DB.kanbanCard.find((x) => x.id === "k2"); eq([k.startAt, k.dueAt.toISOString(), row(s.f(), "k2").when], [null, "2026-12-23T16:59:00.000Z", "พ. 23 · วันเดียว"], "ย้อน");
  net.cut = (q) => (q.m === "PATCH" ? { status: 500, error: { code: "internal", message_th: "x", message_en: "x" } } : null); s.f().setRange(bar("k1"), { start: null }); await settle(60); eq([row(s.f(), "k1").when, !!s.f().fail], ["อ. 22 – พ. 23 · 2 วัน", true], "ล้ม"); net.cut = null; net.asked = []; eq([s.f().setRange(bar("k1"), {}), s.f().setRange(bar("k1"), { start: "2026-12-22" }), writes().length], [false, false, 0], "ไม่เปลี่ยน");
});
await test("วันเริ่มหลังกำหนดส่ง = ไม่ส่ง (จอบอกเอง) · วันเดียวกันแต่เวลาเริ่มเดิมช้ากว่า = เริ่มต้นวัน ผ่านเซิร์ฟเวอร์จริง · เอาวันเริ่มออกได้ · ปลายเดือนอธิกสุรทิน", async () => {
  const b = { startAt: "2026-12-22T08:00:00.000Z", dueAt: "2026-12-23T03:00:00.000Z" }; eq([F.rangeDraft(b, { start: "2026-12-24" }).bad, F.rangeDraft(b, { end: "2026-12-21" }).bad, F.rangeDraft(b, { start: "2026-12-23" })], [true, true, { start: "2026-12-23", end: "2026-12-23", startAt: "2026-12-22T17:00:00.000Z", dueAt: b.dueAt, bad: false, changed: true }], "ร่าง"); eq([F.rangeDraft(b, { start: null }).startAt, F.rangeDraft(b, {}).changed, F.rangeDraft(b, { end: "2028-02-29" }).dueAt], [null, false, "2028-02-29T03:00:00.000Z"], "ล้าง/เดิม");
  DB.kanbanCard.find((x) => x.id === "k1").startAt = new RealDate("2026-12-22T13:00:00.000Z"); const s = await tl(); eq(s.f().setRange(row(s.f(), "k1").bar, { start: "2026-12-26" }), false, "ผิดไม่ส่ง"); eq(writes().length, 0, "ศูนย์"); s.f().setRange(row(s.f(), "k1").bar, { start: "2026-12-23" }); await settle(60); eq([!!s.f().fail, row(s.f(), "k1").when], [false, "พ. 23 · วันเดียว"], "ผ่านจริง");
});

// ───────── แก้ตามผู้ตรวจ (R1) ─────────
const { monthCells } = await import(pathToFileURL(join(HERE, "../src/lib/cal-date.ts")).href);
const card = (id) => DB.kanbanCard.find((k) => k.id === id);
const at = (x) => x?.toISOString() ?? null;
const BOOM = { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } };
const PHONES = [320, 360, 375, 384, 390, 1080 / 2.75, 392.73, 393, 402, 1080 / 2.625, 412, 414, 420, 428, 430, 440, 768, 820];
await test("ร1 ตัดแถว: ทุกเดือนของ 2 ปี แถวละ 7 เสมอ (เดือน 4/5/6 แถว) · ไม่มีตารางวันไหนในบอร์ดงานใช้การตกแถวเอง/กว้าง 1 ใน 7 เป็นเปอร์เซ็นต์ หรือตารางของกลาง", () => {
  const seen = new Set(); for (const [y, m] of Array.from({ length: 24 }, (_, i) => [2026 + Math.floor(i / 12), (i % 12) + 1])) { const ym = `${y}-${String(m).padStart(2, "0")}`; const full = F.weekRows(F.gridDays({ mode: "month", ym, day: `${ym}-01` })); const mini = F.weekRows(monthCells(ym)); for (const r of [...full, ...mini]) if (r.length !== 7) throw new Error(`${ym} แถว ${r.length}`); if (full.flat().includes(null)) throw new Error(`${ym} มีช่องว่าง`); eq(full.length, mini.length, ym); for (const r of mini) r.forEach((d, i) => { if (d && new RealDate(d).getUTCDay() !== i) throw new Error(`${d} อยู่ช่อง ${i}`); }); seen.add(full.length); }
  eq([...seen].sort(), [4, 5, 6], "จำนวนแถว"); const files = [SRC, join(HERE, "../app/(app)/kanban")].flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));
  for (const f of files) { const x = readFileSync(f, "utf8"); if (/100 \/ 7|14\.28/.test(x)) throw new Error(`${f}: กว้าง 1/7`); if (/from "[^"]*components\/calendar/.test(x)) throw new Error(`${f}: ใช้ตารางของกลาง`); }
  const grid = readFileSync(join(SRC, "DayGrid.tsx"), "utf8"); if (/flexWrap|%["`']/.test(grid)) throw new Error("DayGrid ตกแถวเอง");
});
await test("ร1 ตัวจัดวางของ React Native จริง (Yoga): จอ 320–820 × ความหนาแน่น 2/2.75/3 และแท็บเล็ตแผงเปิด — ทุกแถว 7 ช่อง ไม่ตกบรรทัด ช่องวันตรงหัววัน · ช่อง ≥ 44 ตั้งแต่จอ 360 · แผ่นย่อหน้าตาเท่าของกลาง · ตัวคุม: แบบเดิมต้องแตก", async () => {
  const mobile = join(HERE, ".."), g = await screenTree({ build, src: SRC, mobile, entry: "DayGrid.tsx" }), old = await screenTree({ build, src: join(mobile, "src/components/calendar"), mobile, entry: "MonthGrid.tsx" }); const Y = yoga(mobile);
  try {
    const cells = (ym, mode = "month") => F.cellsOf(null, { mode, ym, day: `${ym}-05` }, "2026-12-23", "th"); const pick = { onPick() {} }; const sheet = (n) => ({ type: "View", style: { paddingHorizontal: 6 }, kids: [n] });
    const check = (t, what, scale, min) => { const head = t.kids[0].kids.map((k) => k.x); for (const r of t.kids) { eq([r.kids.length, new Set(r.kids.map((k) => k.y)).size], [7, 1], `${what} แถว`); r.kids.forEach((k, i) => { if (Math.abs(k.x - head[i]) > 0.01 || k.x + k.w > r.w + 1 / scale + 0.001 || (i && k.x < r.kids[i - 1].x + 1)) throw new Error(`${what} ช่อง ${i} ที่ ${k.x}`); if (min && r !== t.kids[0] && (k.w < min || k.h < 44)) throw new Error(`${what} ช่อง ${k.w}×${k.h}`); }); } };
    const panels = [768, 820, 834, 1024].flatMap((w) => { const area = w - 68; return [F.listBox(area, 0).width, F.listBox(area, F.panelWidth(area)).width]; });
    for (const scale of [2, 2.75, 3]) for (const [w, isPhone] of [...PHONES.map((x) => [x, true]), ...panels.map((x) => [x, false])]) {
      const big = Y.layout(g.tree(g.M.CalGrid, { cells: cells("2027-05"), ...pick }), w - 40, scale); eq(big.kids.length, 7, "หัว + 6 แถว"); check(big, `ปฏิทิน ${w}@${scale}`, scale, isPhone && w >= 360 ? 44 : 0); check(Y.layout(g.tree(g.M.CalGrid, { cells: cells("2026-12", "week"), ...pick }), w - 40, scale), `สัปดาห์ ${w}@${scale}`, scale);
      check(Y.layout(sheet(g.tree(g.M.MonthDays, { testID: "d", ym: "2026-12", selected: "2026-12-05", today: "2026-12-23", ...pick })), w - 40, scale).kids[0], `แผ่น ${w}@${scale}`, scale);
    }
    // ของกลางกับของเรา: กล่องทุกใบตรงกัน (ต่างได้เศษพิกเซล) ที่ความกว้างซึ่งของกลางไม่แตก
    const both = [g.tree(g.M.MonthDays, { testID: "d", ym: "2026-12", selected: "2026-12-05", today: "2026-12-23", ...pick }), old.tree(old.M.MonthGrid, { testID: "d", ym: "2026-12", selected: "2026-12-05", today: "2026-12-23", dots: {}, ...pick })];
    const boxes = (t) => { const out = {}; const go = (n, x, y) => { if (n.id && n.id !== "d") out[n.id] = [x + n.x, y + n.y, n.w, n.h, String(n.style.borderRadius), String(n.style.backgroundColor ?? "")]; if (n.type === "Text") out[`t${n.text}:${Math.round(y + n.y)}`] = [y + n.y, String(n.style.fontSize), n.style.fontWeight ?? null]; n.kids.forEach((k) => go(k, x + n.x, y + n.y)); }; go(t, 0, 0); return out; };
    for (const w of [375, 390, 393, 412]) { const [mine, his] = both.map((t) => Y.layout(sheet(t), w - 40, 3)); eq(mine.h, his.h, `สูง ${w}`); const [a, b] = [boxes(mine), boxes(his)]; eq(Object.keys(a).sort(), Object.keys(b).sort(), "testID"); for (const k in a) a[k].forEach((v, i) => { if (typeof v === "number" ? Math.abs(v - b[k][i]) > 1 : v !== b[k][i]) throw new Error(`${w} ${k}: ${a[k]} ≠ ${b[k]}`); }); }
    // ตัวคุม: ตัวรันนี้เห็นบั๊กจริง
    const perRow = (t) => t.kids.filter((k) => k.y === t.kids[0].y).length; /* ของกลาง (MonthGrid) ถูกแก้เป็นแถวละ 7 ตายตัวแล้ว (ฐาน 27 ธ.ค.) ⇒ เดิมคาดว่าแตก [6,6,6,7] ตอนนี้ต้องครบ 7 ทุกแถว · ตัวคุม "แบบเดิมแตก" ข้างล่างยังพิสูจน์ว่าตัวรันนี้เห็นบั๊กจริง */ const rows7 = (t) => t.kids.length >= 5 && t.kids.every((r) => r.kids.length === 7 && r.kids.every((k) => k.y === r.kids[0].y)); eq([360, 402, 430, 390].map((w) => rows7(Y.layout(sheet(both[1]), w - 40, 3).kids[0])), [true, true, true, true], "ของกลางแถวละ 7"); const was = { type: "View", style: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 8 }, kids: Array.from({ length: 14 }, () => ({ type: "View", style: { width: `${100 / 7}%`, height: 44 }, kids: [] })) }; eq([390, 1080 / 2.75, 393].map((w) => perRow(Y.layout(was, w - 40, 3))), [6, 6, 7], "แบบเดิมแตก");
  } finally { Y.close(); }
});
await test("ค1 ไทม์ไลน์ส่งเฉพาะช่องที่เปลี่ยน: คนอื่นแก้วันเริ่มระหว่างจอค้าง เราแก้แค่กำหนดส่ง = วันเริ่มของเขาอยู่ครบ (updateCardFields จริง) · เอาวันเริ่มออก = ส่ง null จริง กำหนดส่งคงเดิม · ย้อนคืนเฉพาะช่องนั้น", async () => {
  const s = await tl(); const bar = (id) => row(s.f(), id).bar; card("k1").startAt = Z("2026-12-20T00:00:00"); s.f().setRange(bar("k1"), { end: "2026-12-25" }); await settle(60);
  eq([writes()[0].body, at(card("k1").startAt), at(card("k1").dueAt), s.f().bar.text], [{ dueAt: "2026-12-25T11:00:00.000Z" }, "2026-12-19T17:00:00.000Z", "2026-12-25T11:00:00.000Z", "ตั้งกำหนดส่งแล้ว ศ. 25 ธ.ค. 18:00"], "กำหนดส่ง"); s.f().undo(); await settle(60); eq([writes()[1].body, at(card("k1").startAt), at(card("k1").dueAt)], [{ dueAt: "2026-12-23T11:00:00.000Z" }, "2026-12-19T17:00:00.000Z", "2026-12-23T11:00:00.000Z"], "ย้อน");
  card("k1").dueAt = Z("2026-12-24T18:00:00"); s.f().setRange(bar("k1"), { start: null }); await settle(60); eq([writes()[2].body, card("k1").startAt, at(card("k1").dueAt)], [{ startAt: null }, null, "2026-12-24T11:00:00.000Z"], "เอาออก"); s.f().undo(); await settle(60); eq([writes()[3].body, at(card("k1").startAt)], [{ startAt: "2026-12-19T17:00:00.000Z" }, "2026-12-19T17:00:00.000Z"], "คืนวันเริ่ม");
});
await test("ค2 ย้อนกลับ = ค่าที่อยู่บนเซิร์ฟเวอร์ก่อนเขียนจริง: 23 → 25 (ล้ม) → 26 (สำเร็จ) → ย้อน = 23 ทั้งที่กดใบที่สองระหว่างใบแรกรอผล · จอค้างค่าเก่า (คนอื่นแก้เป็น 24 ไปแล้ว) = ย้อนเป็น 24", async () => {
  const s = await tl(); let n = 0; net.cut = (q) => (q.m === "PATCH" && !n++ ? BOOM : null); const go = gate((q) => q.m === "PATCH"); s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-25" }); await settle(); s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-26" }); await settle(); eq(row(s.f(), "k2").bar.endDay, "2026-12-26", "ทันที"); await go(); await settle(80);
  eq([at(card("k2").dueAt), !!s.f().bar?.undo], ["2026-12-26T16:59:00.000Z", true], "ผล"); s.f().undo(); await settle(80); eq([at(card("k2").dueAt), row(s.f(), "k2").bar.endDay, s.f().bar.text], ["2026-12-23T16:59:00.000Z", "2026-12-23", "เอาวันเดิมกลับมาแล้ว"], "ย้อน");
  card("k2").dueAt = Z("2026-12-24T20:00:00"); s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-26" }); await settle(60); s.f().undo(); await settle(60); eq(at(card("k2").dueAt), "2026-12-24T13:00:00.000Z", "ค่าจริง ไม่ใช่ค่าบนจอ");
});
await test("ค3 ข้อความล้มไม่หาย: ใบแรกล้ม ใบสองสำเร็จ = เห็นทั้งคู่ ปิดแยกกัน · ล้มสองใบ = บอกจำนวนและชื่อครบ · ใบนั้นสำเร็จทีหลัง = ข้อความของใบนั้นหาย", async () => {
  DB.kanbanCard.push(C("t8", "ใบสอง", null), C("t9", "ใบสาม", null)); const s = await cal(); const bad = new Set(["/cards/t1/due", "/cards/t8/due"]); net.cut = (q) => (q.m === "POST" && bad.has(q.path) ? BOOM : null); s.f().schedule("t1", DUE); s.f().schedule("t9", DUE); await settle(80);
  eq([s.f().fail.text, s.f().bar.text, !!s.f().bar.undo], ["“อบรมพนักงาน” ยังไม่ได้เปลี่ยนวัน · ขัดข้อง", "ตั้งกำหนดส่งแล้ว ส. 26 ธ.ค. 18:00", true], "ทั้งคู่"); s.f().closeBar(); await settle(); eq([!!s.f().fail, s.f().bar], [true, null], "ปิดเฉพาะผลสำเร็จ"); s.f().schedule("t8", DUE); await settle(80); eq(s.f().fail.text, "เปลี่ยนวันไม่สำเร็จ 2 งาน: “อบรมพนักงาน” “ใบสอง” · ขัดข้อง", "รวม");
  bad.clear(); s.f().schedule("t1", DUE); await settle(80); eq(s.f().fail.text, "“ใบสอง” ยังไม่ได้เปลี่ยนวัน · ขัดข้อง", "เหลือใบเดียว"); s.f().closeFail(); await settle(); eq(s.f().fail, null, "ปิด"); const many = F.failText(Array.from({ length: 9 }, (_, i) => ({ cardId: `c${i}`, title: `งาน ${i}`, text: "x" })), (k, v) => F.kbTranslate("th", k, v)); eq([many.includes("9 งาน"), many.includes("“งาน 5”"), many.includes("และอีก 3 งาน")], [true, true, true], "เกินหก");
});
await test("ค3 ปิดจอแล้วล้มหลายใบ: ไม่มีจอฟัง = จอถัดไปบอกครบทุกใบ · มีจออื่นฟังอยู่ (มาทีละใบ) = ใบหลังไม่ทับใบก่อน · จอปฏิทินที่เปิดใหม่ไม่ให้ผลสำเร็จทับ", async () => {
  for (const how of ["nobody", "listening"]) {
    DB.kanbanCard.push(C(`u${how}`, "ใบสอง", null)); const s = await cal(); net.cut = (q) => (q.m === "POST" ? BOOM : null); const go = gate((q) => q.m === "POST"); s.f().schedule("t1", DUE); s.f().schedule(`u${how}`, DUE); await settle(); await s.r.unmount(); const said = []; const ear = () => mount(() => F.useLateFails("t", (x) => said.push(x)), {});
    if (how === "listening") await ear(); await go(); await settle(80); if (how === "nobody") await ear(); eq([said.at(-1), said.length], ["เปลี่ยนวันไม่สำเร็จ 2 งาน: “อบรมพนักงาน” “ใบสอง” · ขัดข้อง", how === "nobody" ? 1 : 2], how); for (const x of open.splice(0)) await x.unmount();
  }
  F.emitLate({ owner: "u:t", cardId: "plan:calendar:b1:t1", title: "อบรมพนักงาน", text: "ล้ม", dates: "" }); net.cut = null; const s = await mount((p) => { const c = F.useBoardCal(p); F.useLateFails("t", c.warn); return c; }, AT); eq(s.value.fail.text, "ล้ม", "จอใหม่"); DB.kanbanCard.push(C("t8", "ใบสอง", null)); await s.value.refresh(); await settle(); s.value.schedule("t8", DUE); await settle(60); eq([s.value.fail?.text, !!s.value.bar?.undo], ["ล้ม", true], "ไม่ทับ"); s.value.schedule("t1", DUE); await settle(60); eq(s.value.fail, null, "ใบนั้นสำเร็จ");
});
await test("ค4 ย้อนกลับไม่ทับคนอื่น: ตั้ง 26 → อีกคนแก้เป็น 30 → ย้อน = ไม่เขียน บอกว่ามีคนแก้แล้ว จอเห็น 30 (ปฏิทินและไทม์ไลน์) · คนอื่นแก้อีกช่อง = ย้อนได้ · ย้อนรอบก่อนถึงเซิร์ฟเวอร์แล้วแต่คำตอบหาย = ลองอีกครั้งไม่เขียนซ้ำ ไม่โทษคนอื่น", async () => {
  const s = await cal(); s.f().schedule("t1", DUE); await settle(60); card("t1").dueAt = Z("2026-12-30T18:00:00"); s.f().undo(); await settle(80); eq([writes().length, at(card("t1").dueAt), s.f().fail.text, s.f().bar, titles(s.f(), "2026-12-30"), s.f().data.tray.some((x) => x.id === "t1")], [1, "2026-12-30T11:00:00.000Z", "มีคนเปลี่ยนวันของ “อบรมพนักงาน” ไปแล้ว จึงไม่ได้ย้อนกลับ กำหนดส่งตอนนี้: พ. 30 ธ.ค. 18:00", null, ["t1"], false], "ปฏิทิน");
  const x = await tl(); net.asked = []; x.f().setRange(row(x.f(), "k2").bar, { end: "2026-12-24" }); await settle(60); card("k2").dueAt = Z("2026-12-25T18:00:00"); x.f().undo(); await settle(80); eq([writes().length, at(card("k2").dueAt), row(x.f(), "k2").bar.endDay, !!x.f().fail], [1, "2026-12-25T11:00:00.000Z", "2026-12-25", true], "ไทม์ไลน์");
  x.f().setRange(row(x.f(), "k2").bar, { end: "2026-12-26" }); await settle(60); card("k2").startAt = Z("2026-12-22T00:00:00"); x.f().undo(); await settle(60); eq([at(card("k2").dueAt), at(card("k2").startAt), x.f().bar.text], ["2026-12-25T11:00:00.000Z", "2026-12-21T17:00:00.000Z", "เอาวันเดิมกลับมาแล้ว"], "อีกช่อง");
  x.f().setRange(row(x.f(), "k1").bar, { end: "2026-12-26" }); await settle(60); net.cut = (q) => (q.m === "PATCH" ? "lost" : null); x.f().undo(); for (let i = 0; i < 80 && !x.f().fail; i++) await settle(100); eq([x.f().fail.again, at(card("k1").dueAt)], [true, "2026-12-23T11:00:00.000Z"], "คำตอบหาย"); net.cut = null; const n = writes().length; x.f().retryFail(); await settle(80); eq([writes().length - n, x.f().fail, x.f().bar.text], [0, null, "เอาวันเดิมกลับมาแล้ว"], "ลองอีกครั้ง");
});
// ───────── ข้อค้างจากผู้ตรวจรอบ R1 (ปิดใน K7e) ─────────
await test("น2 อ่านของจริงก่อนเขียน: เน็ตสะดุดครั้งเดียว = ลองซ้ำแล้วตั้งสำเร็จ · อ่านล้มสองครั้ง / 500 / 404 / 403 = ห้ามเขียนต่อแบบตาบอด (ทั้งตั้งและย้อน) ค่ากลับ บอกผู้ใช้", async () => {
  const s = await cal(); let n = 0; const read = (q) => q.m === "GET" && q.path === "/cards/t1"; net.cut = (q) => (read(q) && !n++ ? "off" : null); s.f().schedule("t1", DUE); await settle(80); eq([gets(/^\/cards\/t1$/).length, writes().length, at(card("t1").dueAt), s.f().fail], [2, 1, DUE, null], "สะดุดครั้งเดียว");
  const code = (status, c) => ({ status, error: { code: c, message_th: "x", message_en: "x" } });
  for (const [what, how, reads] of [["เน็ต", "off", 2], ["500", code(500, "internal"), 1], ["404", code(404, "not_found"), 1]]) {
    net.asked = []; net.cut = (q) => (read(q) ? how : null); s.f().undo(); await settle(80); eq([gets(/^\/cards\/t1$/).length, writes().length, at(card("t1").dueAt), !!s.f().fail], [reads, 0, DUE, true], `ย้อน ${what}`); net.cut = null; s.f().closeFail(); card("t1").dueAt = null; await s.f().refresh(); await settle();
    net.asked = []; net.cut = (q) => (read(q) ? how : null); s.f().schedule("t1", DUE); await settle(80); eq([writes().length, card("t1").dueAt, s.f().data.tray.some((x) => x.id === "t1"), !!s.f().fail], [0, null, true, true], `ตั้ง ${what}`); net.cut = null; s.f().closeFail(); await settle(); s.f().schedule("t1", DUE); await settle(80); eq(at(card("t1").dueAt), DUE, "กลับมาตั้งได้");
  }
  net.asked = []; net.cut = (q) => (read(q) ? code(403, "forbidden") : null); s.f().undo(); await settle(80); eq([writes().length, s.f().can], [0, false], "403");
});
await test("เทียบเวลาเป็นค่า ไม่ใช่ข้อความ: เซิร์ฟเวอร์ส่งเวลาเดียวกันคนละรูป (+07:00 · ไม่มีมิลลิวินาที) = ยังย้อนได้ ไม่โทษว่ามีคนแก้", async () => {
  for (const same of ["2026-12-26T18:00:00+07:00", "2026-12-26T11:00:00Z"]) { const saved = []; const notes = []; const st = new F.PlanStore({ keyOf: () => "k", load: async () => ({}), apply: (d) => d, save: async (e) => saved.push(e.to), truth: async () => ({ startAt: null, dueAt: same, mirror: false }), front: () => true, newKey: () => "k", nowMs: () => 0, sleep: async () => {}, onState() {}, onNotice: (x) => notes.push(x.kind), onLate() {}, blocked: () => false }, "q"); await st.load(); st.undo({ cardId: "a", title: "A", to: { dueAt: null }, was: { dueAt: DUE } }); await settle(); eq([saved, notes], [[{ dueAt: null }], ["undone"]], same); }
});
await test("น3 แก้ใบเดิมอีกครั้ง = ปุ่มย้อนของครั้งก่อนหายทันที (ทั้งตอนรู้ผลแล้วและตอนยังรอ) · ใบอื่นไม่กระทบ · ย้อนครั้งหลังได้ค่าก่อนครั้งหลัง", async () => {
  const s = await tl(); s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-24" }); await settle(60); eq(s.f().bar?.undo?.cardId, "k2", "มีปุ่ม"); const go = gate((q) => q.m === "PATCH"); s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-25" }); await settle(); eq(s.f().bar, null, "หายทันที"); await go(); await settle(60); s.f().undo(); await settle(80); eq([at(card("k2").dueAt), s.f().fail], ["2026-12-24T16:59:00.000Z", null], "ย้อนครั้งหลัง");
  s.f().closeBar(); const B = gate((q) => q.m === "PATCH"); let seen = 0; s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-26" }); await settle(); s.f().setRange(row(s.f(), "k2").bar, { end: "2026-12-27" }); await settle(); let first = null; net.after = (q) => (q.m === "PATCH" && ++seen === 2 ? new Promise((ok) => (first = ok)) : null); await B(); await settle(60); eq(s.f().bar, null, "ผลครั้งแรกไม่ให้ปุ่มย้อนระหว่างครั้งสองรอ"); net.after = null; first?.(); await settle(80); eq([!!s.f().bar?.undo, at(card("k2").dueAt)], [true, "2026-12-27T16:59:00.000Z"], "ครั้งสอง");
  s.f().setRange(row(s.f(), "k1").bar, { end: "2026-12-26" }); await settle(80); eq(s.f().bar.undo.cardId, "k1", "ใบอื่น");
});
await test("น4 ตั้งวันสำเร็จจากจอการ์ด (hook จริง useCard) = ข้อความล้มของใบนั้นในปฏิทินหาย · ใบอื่นอยู่ · บันทึกเรื่องอื่น/ตั้งล้ม = ไม่หาย · ข้อความที่ยังไม่มีจอฟังก็ทิ้ง", async () => {
  DB.kanbanCard.push(C("t8", "ใบสอง", null)); const s = await cal(); net.cut = (q) => (q.m === "POST" ? BOOM : null); s.f().schedule("t1", DUE); s.f().schedule("t8", DUE); await settle(80); eq(s.f().fail.text.includes("2 งาน"), true, "ล้มสองใบ");
  const full = { cardId: "t1", title: "อบรมพนักงาน", board: { id: "b1", name: "งานร้าน" }, column: { id: "c1" }, completedAt: null, assignees: [], labels: [] }; const own = (q) => (q.path.endsWith("/detail") ? { data: full } : q.path.endsWith("/labels") ? { data: [] } : q.m === "GET" && q.path === "/cards/t1" ? { data: { description: null, dueAt: at(card("t1").dueAt), status: "ACTIVE", checklists: [], comments: [], attachments: [], mirror: { isMirror: false } } } : null); // ความเห็น/ไฟล์เป็นตัวว่างในฐานจำลอง จึงตอบรูปเดียวกับ cards.get เอง
  net.cut = (q) => own(q) ?? (q.m === "POST" ? BOOM : null); const k = await mount((p) => F.useCard(p), { cardId: "t1", sys: "s", tenantId: "t" }); await settle(60); if (!k.value.data) throw new Error(`เปิดการ์ดไม่ได้ ${JSON.stringify(k.value.error)}`);
  k.value.store.setDue("2026-12-27T11:00:00.000Z"); await settle(80); eq(s.f().fail.text.includes("2 งาน"), true, "ตั้งล้ม = ยังอยู่"); F.emitChanged("card", "b1"); await settle(); eq(s.f().fail.text.includes("2 งาน"), true, "บันทึกเรื่องอื่น");
  net.cut = own; k.value.store.setDue("2026-12-28T11:00:00.000Z"); await settle(80); eq([at(card("t1").dueAt), s.f().fail.text], ["2026-12-28T11:00:00.000Z", "“ใบสอง” ยังไม่ได้เปลี่ยนวัน · ขัดข้อง"], "เหลือใบสอง");
  F.emitLate({ owner: "u:t", cardId: "plan:calendar:b9:t1", title: "x", text: "ล้ม", dates: "" }); F.emitDated("t1"); const heard = []; F.onLate("u:t", null, (l) => heard.push(...l))(); eq(heard, [], "ที่ค้างรอจอฟัง");
});
await test("น5 เปลี่ยนตัวกรองคนระหว่างรอผลตั้งวัน = ไม่แวบงานของคนอื่น (รอโหลดของจริง) · คนเดิม/ไม่กรอง ข้ามเดือน = ยังขึ้นทันที", async () => {
  const s = await cal(); const go = gate((q) => q.path === "/cards/t1/due" || (q.m === "GET" && q.query.assignee === "me")); s.f().schedule("t1", DUE); await settle(); s.f().setWho("me"); const seen = []; for (let i = 0; i < 5; i++) { await settle(5); seen.push(s.f().data && [titles(s.f(), "2026-12-26"), s.f().data.tray.map((x) => x.id)]); } eq(seen, [null, null, null, null, null], "ระหว่างรอ"); await go(); await settle(80); eq([titles(s.f(), "2026-12-26"), titles(s.f(), "2026-12-23")], [[], ["k1"]], "ของฉัน");
});
await test("ตั้งวันข้ามเดือน: งานขึ้นจอเดือนใหม่ทันที (ยังไม่โหลด ไม่บอกว่าวันอื่นว่าง) · เดือนใหม่โหลดเสร็จระหว่างเขียน = เห็นครบ ไม่รออีกรอบ · ล้ม = กลับถาด", async () => {
  const s = await cal(); const A = gate((q) => q.path === "/cards/t1/due" || (q.m === "GET" && q.query.from?.startsWith("2026-12-26"))); s.f().schedule("t1", "2027-01-05T11:00:00.000Z"); await settle(); const c = (d) => s.f().cells.find((x) => x.day === d);
  eq([s.f().title, titles(s.f(), "2027-01-05"), s.f().data.partial, c("2027-01-05").dot, c("2027-01-01").label, s.f().lines[0].n], ["มกราคม 2570", ["t1"], true, "task", "ศุกร์ 1 ม.ค.", ""], "ทันที"); await A(); await settle(80); eq([titles(s.f(), "2027-01-05"), titles(s.f(), "2027-01-01"), s.f().data.partial, s.f().lines[0].n], [["t1"], ["k6"], undefined, "1 งาน"], "จบ");
  s.f().undo(); await settle(80); s.f().pick("2026-12-23"); await settle(); net.cut = (q) => (q.m === "POST" ? BOOM : null); DB.kanbanCard.push(C("k66", "ก.พ.", "2027-02-10T12:00:00")); const B = gate((q) => q.m === "POST"); s.f().schedule("t1", "2027-02-10T11:00:00.000Z"); await settle(60); eq([titles(s.f(), "2027-02-10"), s.f().data.partial], [["k66", "t1"], undefined], "โหลดเสร็จระหว่างเขียน"); await B(); await settle(80); eq([titles(s.f(), "2027-02-10"), s.f().data.tray.some((x) => x.id === "t1"), !!s.f().fail], [["k66"], true, true], "ล้ม");
});
await test("ไทม์ไลน์ ↔ ปฏิทิน: จำนวน \"ยังไม่กำหนดวัน\" ตรงกับถาด ทั้งเปิดงานเสร็จและกรองคน · วันสุดท้ายที่บอกบนจอ = ปลายช่วงของเซิร์ฟเวอร์จริง (งานวันถัดไปไม่มีในคำตอบ)", async () => {
  DB.kanbanCardAssignee.push({ cardId: "t1", userId: "u1", tenantId: "t" }); const s = await tl(); s.f().setDone(true); await settle(); const c = await cal(); eq([s.f().data.unscheduled, c.f().data.tray.length, s.f().lines.some((x) => x.id === "k7")], [3, 3, true], "งานเสร็จ"); s.f().setWho("me"); await settle(); const mine = await cal({ who: "me" }); eq([s.f().data.unscheduled, mine.f().data.tray.length, mine.f().who], [1, 1, "me"], "ของฉัน");
  for (const zoom of ["week", "month", "quarter"]) { const w = F.timeWin(zoom, "2026-12-23"), last = F.lastDue(w); eq(new RealDate(+S.timelineWindow("quarter", new Date(), w.from).to).toISOString(), new RealDate(ms(`${last}T23:59:59.999+07:00`)).toISOString(), zoom); }
});

// ───────── ค้างจาก K7c ─────────
await test("กฎจากเว็บ: ช่วงรายการช่องยังโหลด/โหลดไม่ได้ ไม่ขึ้นคำว่า true และล็อกค่า · โหลดแล้วเป็นติ๊กไว้ · แจ้งเตือนคนที่ไม่มีการ์ดมีคำของตัวเอง (ไม่บอกให้ \"แจ้งผู้ดูแลแทน\" แบบขัดกัน)", async () => {
  const c = { k: 1, field: "custom_field", op: "eq", value: "true", fieldId: "f3", vtype: "string", raw: {} }; const t = (k, v) => F.kbTranslate("th", k, v); const w = (kind, waiting) => ({ t, kind: () => kind, waiting: () => waiting, sure: () => null, name: () => "จ่ายแล้ว" });
  eq([F.fieldWait(c, w(null, "loadingWord")), F.fieldWait(c, w(null, "rbNameUnknown")), F.fieldWait(c, w("CHECKBOX", null)), F.fieldWait(c, w(null, null))], ["กำลังโหลด…", "โหลดค่าไม่ได้", null, null], "ล็อก"); eq([F.condSay(c, w(null, "loadingWord")).includes("true"), F.condSay(c, w("CHECKBOX", null))], [false, "จ่ายแล้ว เท่ากับ ติ๊กไว้"], "สรุป");
  const st = new F.RuleFormStore({ ruleId: null, api: { list: () => new Promise(() => {}) }, t: () => t, onState() {}, front: () => true }); void st.need("fields"); eq([st.words().waiting("fields"), st.words().waiting("people")], ["loadingWord", "loadingWord"], "store"); const ui = readFileSync(join(SRC, "ruleSteps.tsx"), "utf8"); if (!ui.includes("{wait ? (")) throw new Error("จอไม่ได้ล็อกค่า");
  const d = { kind: "SCHEDULED", acts: [] }; eq([F.cardless(d, { k: 1, type: "notify", to: "assignees", message: "" }, w(null, null)), F.cardless(d, { k: 1, type: "archive" }, w(null, null)).key], [{ key: "rbNoCardWho" }, "rbNoCardAct"], "คำ"); if (/แทน.*แจ้งผู้ดูแล|แจ้งเตือนคน/.test(t("rbNoCardWho")) || !t("rbNoCardWho").includes("จะไม่สำเร็จ")) throw new Error("คำยังขัดกัน");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k7d-logic", server: SERVER.split("/").at(-1), total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
