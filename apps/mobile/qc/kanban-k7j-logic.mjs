// ข้อสอบตรรกะของใบ K7j (มติเจ้าของ 2 ม.ค. 2570): แท็บเล็ตเปิดแผงการ์ดแล้ว รายการ/ปฏิทิน/เส้นเวลาอยู่ตำแหน่งและความกว้างเดิม แผงทับด้านบน · โทรศัพท์ไม่เปลี่ยน
//   R1: จอจริงทั้ง 8 จอ + คำสั่งเซิร์ฟเวอร์จริงบนฐานในหน่วยความจำ — แตะแถวให้แผงเปิด แล้วไล่กรอบที่ครอบทุกชิ้นของหัวจอและเนื้อ (ไม่อ่านข้อความโค้ด)
//   hook และชิ้นรายการตัวจริงบน React จริง · ตำแหน่งที่วัด = ระยะซ้ายของสไตล์ + translateX ทุกชั้นที่ค่า progress นั้น
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k7j-logic.mjs · K5_SRC / K5_APP = สำเนาที่ใส่บั๊กจงใจ (ต้องแดง)
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { memoryDb, shelfSeed, shelfServer, useDb } from "./kanban-shelf-server.mjs";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const MOBILE = join(HERE, "..");
const SRC = resolve(process.env.K5_SRC ?? join(MOBILE, "src/features/kanban"));
const APP = resolve(process.env.K5_APP ?? join(MOBILE, "app/(app)/kanban"));
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const { sheetArea } = await import(pathToFileURL(join(MOBILE, "src/components/ui/shell.ts")).href);
const S = await shelfServer(ROOT);
globalThis.__DEV__ = false;
globalThis.__api = { items: [{ code: "KANBAN", href: "/app/sys/s1", label: "บอร์ดงาน" }] };
/** 8 จอที่มีแผงการ์ด: row = แถวของ k1 · ids = หัวจอ/แถบเครื่องมือที่ต้องเห็น · then = แตะต่อจนแผงเปิด */
const EIGHT = {
  home: { file: "index.tsx", row: "kanban.home.task.", ids: ["kanban.home.search", "kanban.home.menu", "kanban.home.tab.boards"] },
  overview: { file: "overview.tsx", row: "kanban.overview.row.", ids: ["kanban.overview.back", "kanban.overview.filter"] },
  search: { file: "search.tsx", row: "kanban.search.hit.", ids: ["kanban.search.back", "kanban.search.input", "kanban.search.person"], ready: async () => { await V.type("kanban.search.input", "งาน"); await settle(700); } },
  list: { file: "list/[boardId].tsx", row: "kanban.list.row.", ids: ["kanban.list.back", "kanban.list.filter", "kanban.list.menu", "kanban.list.narrow"] },
  archive: { file: "archive/[boardId].tsx", row: "kanban.archive.open.", keys: ["z1", "z2"], ids: ["kanban.archive.back", "kanban.archive.tab.columns", "kanban.archive.find", "kanban.archive.restore.z1"] },
  timeline: { file: "timeline/[boardId].tsx", row: "kanban.timeline.row.", ids: ["kanban.timeline.back", "kanban.timeline.menu", "kanban.timeline.prev", "kanban.timeline.next"], then: "kanban.range.open" },
  calendarAll: { file: "calendar/all.tsx", row: "kanban.calendar.row.", ids: ["kanban.calendar.back", "kanban.calendar.menu", "kanban.calendar.mode.week", "kanban.calendar.pick.board", "kanban.calendar.next"] },
  calendar: { file: "calendar/[boardId].tsx", row: "kanban.calendar.row.", ids: ["kanban.calendar.back", "kanban.calendar.menu", "kanban.calendar.mode.week", "kanban.calendar.next"] },
};
const H = await reactHost({ build, src: SRC, mobile: MOBILE, app: APP, files: ["panel", "gate"], shell: true, auth: "export const useAuth = () => globalThis.__me;", screens: ["CardPanel.tsx", "ListRows.tsx", "TimeRows.tsx", ...Object.values(EIGHT).map((x) => `app:${x.file}`)] });
const M = H.M, V = H.screen;

const results = [];
const test = async (name, fn) => {
  try { await fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false }); console.log(`✗ ${name} — ${e.message}`); }
};
const eq = (a, b, what = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`); };
const yes = (v, what) => { if (!v) throw new Error(what); };
/** สไตล์รวม · ส่วนที่ขยับได้ = ค่าขณะเรียก */
const flat = (x) => Object.assign({}, ...[x].flat(9).filter((y) => y && typeof y === "object").map((y) => (y.__live ? y.__live() : y)));
const slide = (s) => (flat(s).transform ?? []).reduce((n, t) => n + (t.translateX ?? 0), 0);

const TABLETS = [768, 800, 1024, 1180, 1366], PHONE = 390;
/** สิ่งที่ useCardPanel ให้ ที่ความกว้างจอนี้ · p = 0 ปิด · 1 เปิดสุด */
//   item = การ์ดยังอยู่ในแผง (เปิดอยู่หรือกำลังเลื่อนออก) · leaving = กดปิดแล้ว กำลังเลื่อนออก
const panelAt = (win, p, { item = p > 0, leaving = false } = {}) => { const area = sheetArea(win), width = M.panelWidth(area); return { area, width, cover: item && !leaving ? width : 0, tail: item && win >= 700 ? width : 0, progress: { value: p } }; };
const stand = (win) => { globalThis.__win = { width: win, height: 900 }; globalThis.__wide = win >= 700; globalThis.__anim = true; };
/** ตำแหน่ง+ความกว้างที่ hook ให้ (null = ไม่จำกัดคอลัมน์ ชิดขอบจอ) */
const hookAt = async (hook, win, p, how) => {
  stand(win);
  if (!hook) throw new Error("ไม่มี hook นี้");
  const r = await H.mount(hook, panelAt(win, p, how)); if (r.error) throw r.error;
  const s = flat(r.value), x = (s.marginLeft ?? 0) + slide(r.value), out = s.width === undefined && !x ? null : { x, width: s.width };
  await r.unmount();
  return out;
};

const ROW = (id, first, last) => ({ kind: "row", key: `r:${id}`, id, title: `งาน ${id}`, sub: "", chip: null, done: false, first, last });
const BAR = (id, first, last) => ({ ...ROW(id, first, last), when: "พ. 23", late: false, people: [], left: 0.2, width: 0.3, cutL: false, cutR: false, bar: { id } });
const LISTS = {
  ListRows: { row: "kanban.list.row", list: "kanban.list.list", props: { screen: "list", picked: null, lines: [ROW("a", true, false), ROW("b", false, true)] } },
  TimeRows: { row: "kanban.timeline.row", list: "kanban.timeline.list", props: { lines: [BAR("a", true, false), BAR("b", false, true)] } },
};
/** วาดรายการตัวจริงด้วย col จาก hook ตัวจริง แล้ววัด + อ่านแถวที่เน้น + แตะอีกใบ */
const listAt = async (name, win, p) => {
  stand(win);
  const L = LISTS[name], tapped = [], panel = panelAt(win, p);
  const Probe = () => M.createElement(M[name], { ...L.props, col: M.useListCol(panel), openId: p ? "a" : null, bottom: 32, refreshing: false, onRefresh() {}, onPress: (x) => tapped.push(x.id ?? x), empty: null });
  const r = await H.show(Probe);
  const moved = [...globalThis.__screen.nodes].reduce((n, k) => n + (k.type === "View" ? slide(k.props.style) : 0), 0);
  const s = flat(V.get(L.list).props.contentContainerStyle);
  const on = ["a", "b"].map((id) => V.get(`${L.row}.${id}`).props.accessibilityState.selected);
  await V.tap(`${L.row}.b`);
  await r.unmount();
  return { at: { x: (s.marginLeft ?? 0) + moved, width: s.width ?? null }, on, tapped };
};

await test("แท็บเล็ต 768–1366: แผงปิดกับเปิดสุด (และกลางทาง) รายการอยู่ตำแหน่งและความกว้างเดียวกันทุกพิกเซล", async () => {
  for (const win of TABLETS) { const shut = await hookAt(M.useListCol, win, 0); for (const p of [0.5, 1]) eq(await hookAt(M.useListCol, win, p), shut, `จอ ${win} progress ${p}`); }
});
await test("แท็บเล็ต: กลางพื้นที่เนื้อหา กว้างไม่เกิน 720 · จอ 768 = เต็มพื้นที่", async () => {
  const want = [{ x: 0, width: 688 }, { x: 0, width: 720 }, { x: 112, width: 720 }, { x: 190, width: 720 }, { x: 283, width: 720 }];
  for (const [i, win] of TABLETS.entries()) eq(await hookAt(M.useListCol, win, 1), want[i], `จอ ${win}`);
});
await test("โทรศัพท์ 390: ไม่มีคอลัมน์ ไม่มีการเลื่อน ทั้งแผงปิดและเปิด", async () => {
  for (const p of [0, 1]) eq([await hookAt(M.useListCol, PHONE, p), await hookAt(M.useBarCol, PHONE, p)], [null, null], `progress ${p}`);
});
for (const name of Object.keys(LISTS)) await test(`${name} ตัวจริง: เปิดแผงแล้วก้อนรายการไม่ขยับไม่แคบ · แถวที่เปิดยังเน้น · แตะใบอื่นได้`, async () => {
  for (const win of [...TABLETS, PHONE]) {
    const shut = await listAt(name, win, 0), open = await listAt(name, win, 1);
    eq(open.at, shut.at, `จอ ${win}`);
    eq([shut.on, open.on, shut.tapped, open.tapped], [[false, false], [true, false], ["b"], ["b"]], `จอ ${win} เน้น/แตะ`);
  }
});
await test("แถบแจ้งผล/ย้อนกลับ: แผงปิด = ตรงกับรายการ · แผงเปิด = อยู่ในส่วนที่ยังเห็นทั้งแถบ (ปุ่มย้อนกลับต้องกดได้) ไม่ใต้แผง", async () => {
  for (const win of TABLETS) {
    eq(await hookAt(M.useBarCol, win, 0), await hookAt(M.useListCol, win, 0), `จอ ${win} ปิด`);
    const { area, width } = panelAt(win, 1), b = await hookAt(M.useBarCol, win, 1);
    yes(b.x >= 0 && b.width >= M.LIST_MIN && b.x + b.width <= area - width, `จอ ${win} เปิด: ${JSON.stringify(b)} เห็นถึง ${area - width}`);
  }
});
// ───────── R1 (F5): แถบแจ้งผลเลื่อนพร้อมแผง ─────────
await test("แถบแจ้งผล: เลื่อนพร้อมแผงทั้งเปิดและปิด ไม่กระโดด · ไม่ถูกแผงบังที่จังหวะไหนเลย", async () => {
  const mid = (b) => b.x + b.width / 2, STEPS = Array.from({ length: 21 }, (_, i) => i / 20);
  for (const win of TABLETS) for (const leaving of [false, true]) {
    const { area, width } = panelAt(win, 1), rest = await hookAt(M.useBarCol, win, 0), at = [];
    for (const p of STEPS) {
      const b = await hookAt(M.useBarCol, win, p, { item: true, leaving });
      const edge = area - width + (1 - p) * (width + 24); // ขอบซ้ายของแผง (CardPanel: travel = width + 24)
      yes(b.x >= -0.5 && b.x + b.width <= edge + 0.5, `จอ ${win} ${leaving ? "ปิด" : "เปิด"} ${p}: แถบถึง ${b.x + b.width} แผงเริ่ม ${edge}`);
      at.push(b);
    }
    yes(Math.abs(mid(at[0]) - mid(rest)) <= 1, `จอ ${win}: เริ่มเลื่อนแล้วกระโดดจาก ${mid(rest)} ไป ${mid(at[0])}`);
    yes(at.every((b) => b.width === at[0].width), `จอ ${win}: กว้างเปลี่ยนระหว่างเลื่อน`);
    const go = mid(at[20]) - mid(at[0]), far = Math.max(...at.slice(1).map((b, i) => Math.abs(mid(b) - mid(at[i]))));
    yes(go < 0 && far <= Math.abs(go) / 20 + 0.01, `จอ ${win} ${leaving ? "ปิด" : "เปิด"}: ระยะรวม ${go} ก้าวใหญ่สุด ${far}`);
  }
});

// ───────── R1 (F3): จอจริงทั้ง 8 จอ ─────────
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url);
  if (u.host !== "x") throw new Error(`ออกเน็ต: ${url}`);
  const a = await S.call({ method: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), query: Object.fromEntries(u.searchParams), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], sys: o.headers["X-Shark-System"] });
  if (process.env.DEBUG7) console.log("   ", o.method, u.pathname, a.status, a.status >= 400 ? JSON.stringify(a.json) : "");
  return { ok: a.status < 400, status: a.status, headers: a.headers ?? new Headers(), json: async () => a.json };
};
const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), DUE = new Date(`${today}T23:30:00+07:00`);
function seed() {
  const s = shelfSeed(), [k1] = s.kanbanCard;
  s.membership.forEach((m) => (m.acceptedAt = k1.createdAt));
  const mk = (id, n, o = {}) => ({ ...k1, id, cardNo: n, title: `งาน ${id}`, position: `a${n}`, dueAt: DUE, startAt: null, assigneeUserId: "u2", createdById: "u1", reminderMinutesBefore: null, reminderSentAt: null, recurrenceRule: null, recurrenceParentId: null, mirrorOfId: null, ...o });
  s.kanbanCard = [mk("k1", 1), mk("k2", 2), mk("z1", 3, { status: "ARCHIVED", archivedAt: k1.createdAt }), mk("z2", 4, { status: "ARCHIVED", archivedAt: k1.createdAt })];
  s.kanbanCardAssignee = s.kanbanCard.map((c, i) => ({ id: `as${i}`, cardId: c.id, userId: "u2", tenantId: "t", assignedAt: k1.createdAt, createdAt: k1.createdAt }));
  for (const k of ["kanbanCardLabel", "kanbanChecklist", "kanbanChecklistItem", "kanbanCustomField", "kanbanCustomFieldValue", "kanbanCardTemplate", "kanbanBoardView", "kanbanComment", "kanbanAttachment"]) s[k] ??= [];
  return s;
}
const ups = (n) => { const out = []; for (let x = n.up; x; x = x.up) out.push(x); return out; };
/** กรอบแนวนอนของชิ้นหนึ่ง: ระยะซ้าย/เลื่อน/ความกว้างที่ตั้งเอง (≥ 200 = ระดับคอลัมน์ ไม่ใช่ไอคอน) */
const boxOf = (st) => { const s = flat(st), x = (s.marginLeft ?? 0) + slide(st); return typeof s.width === "number" && s.width >= 200 ? { x, width: s.width } : Math.abs(x) >= 40 ? { x } : null; };
/** คอลัมน์ทุกชั้นที่ครอบชิ้นนี้ นับจากในออกนอก */
const colsOf = (n) => ups(n).flatMap((u) => [boxOf(u.props.style), /^(ScrollView|FlatList)$/.test(u.type) ? boxOf(u.props.contentContainerStyle) : null]).filter(Boolean);
const isOver = (n) => { const s = flat(n.props.style); return n.type === "View" && n.props.pointerEvents === "box-none" && s.position === "absolute" && s.top === 0 && s.bottom === 0; };
/** ทุกชิ้นที่มีชื่อในหัวจอและเนื้อจอ — ไม่นับแผงการ์ด · แถบแจ้งผล · ปุ่ม + · ตัวเลื่อนทั้งจอ · แผ่นล่าง (อยู่นอก AiryScreen) */
const bodyOf = () => [...globalThis.__screen.nodes].filter((n) => {
  const id = n.props.testID, up = ups(n);
  return id && up.some((u) => u.type === "AiryScreen") && !up.some((u) => u.props.testID === "kanban.panel" || isOver(u)) && id !== "kanban.panel" && !(/^(ScrollView|FlatList)$/.test(n.type) && !n.props.horizontal) && flat(n.props.style).position !== "absolute";
});
const look = () => Object.fromEntries(bodyOf().map((n) => [n.props.testID, colsOf(n)]));
for (const [name, { row, keys = ["k1", "k2"], ids, ready, then }] of Object.entries(EIGHT)) await test(`จอจริง ${name}: แผงเปิดแล้วหัวจอ/แถบเครื่องมือ/แถวทุกชิ้นอยู่ในคอลัมน์รายการที่เดิม · แถบแจ้งผลอยู่ส่วนที่เห็น · โทรศัพท์ไม่มีคอลัมน์`, async () => {
  for (const win of [768, 1180, PHONE]) {
    stand(win); useDb(memoryDb(seed())); M.resetGate();
    Object.assign(globalThis, { __who: "u2", __lang: "th", __me: { user: { id: "u2", name: "u2" }, tenants: [{ tenantId: `j${win}`, role: "MANAGER" }], activeTenantId: `j${win}` }, __params: { boardId: "b1", sys: "s1" } });
    const went = []; Object.assign((globalThis.__router ??= {}), { push: (x) => went.push(x), replace() {}, back() {}, dismissTo() {}, canGoBack: () => true });
    const r = await H.show(M[`Screen${3 + Object.keys(EIGHT).indexOf(name)}`]);
    try {
      await settle(150); await ready?.();
      const must = [...ids, ...keys.map((k) => row + k)], lost = must.filter((id) => !V.has(id));
      if (lost.length) throw new Error(`จอ ${win}: ไม่พบ ${lost} · มี ${V.ids(/./)}`);
      const overs = () => [...globalThis.__screen.nodes].filter((n) => isOver(n) && ups(n).some((u) => u.type === "AiryScreen")).map((n) => { yes(n.anim, `จอ ${win}: แถบแจ้งผลต้องเป็น Animated.View (View ธรรมดาไม่ขยับตามค่าร่วม)`); return boxOf(n.props.style); });
      const shut = look(), { area, width } = panelAt(win, 1), at = (x) => { const b = M.listBox(x); return { x: b.left, width: b.width }; };
      eq(Object.entries(shut).filter(([, c]) => JSON.stringify(c) !== JSON.stringify(win === PHONE ? [] : [at(area)])), [], `จอ ${win} ปิด · ชิ้นที่ไม่อยู่ในคอลัมน์รายการ`);
      eq(overs(), [win === PHONE ? null : at(area)], `จอ ${win} ปิด · แถบแจ้งผล`);
      const open = async (k) => { await V.tap(row + k); if (then) { await settle(60); await V.tap(then); } await settle(150); };
      await open(keys[0]);
      if (win === PHONE) { eq([went.length, V.has("kanban.panel")], [1, false], "โทรศัพท์เปิดจอการ์ด"); continue; }
      yes(V.has("kanban.panel"), `จอ ${win}: แผงไม่เปิด`);
      const now = look();
      eq(must.filter((id) => !(id in now)), [], `จอ ${win} เปิด · ชิ้นที่หายไป`);
      eq(Object.entries(now).filter(([, c]) => JSON.stringify(c) !== JSON.stringify([at(area)])), [], `จอ ${win} เปิด · ชิ้นที่หลุดคอลัมน์รายการ`);
      eq(overs(), [at(area - width)], `จอ ${win} เปิด · แถบแจ้งผล`);
      await open(keys[1]);
      yes(V.has("kanban.panel"), `จอ ${win}: แตะใบอื่นแล้วแผงหาย`);
    } finally { await r.unmount(); }
  }
});

const bad = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "kanban-k7j-logic", total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((x) => x.name) })}`);
process.exit(bad.length ? 1 : 0);
