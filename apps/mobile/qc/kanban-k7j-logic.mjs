// ข้อสอบตรรกะของใบ K7j (มติเจ้าของ 2 ม.ค. 2570): แท็บเล็ตเปิดแผงการ์ดแล้ว รายการ/ปฏิทิน/เส้นเวลาอยู่ตำแหน่งและความกว้างเดิม แผงทับด้านบน · โทรศัพท์ไม่เปลี่ยน
//   hook และชิ้นรายการตัวจริงบน React จริง · ตำแหน่งที่วัด = ระยะซ้ายของสไตล์ + translateX ทุกชั้นที่ค่า progress นั้น
// รัน (จากรากรีโป): bash scripts/iso.sh pnpm exec tsx apps/mobile/qc/kanban-k7j-logic.mjs · K5_SRC / K5_APP = สำเนาที่ใส่บั๊กจงใจ (ต้องแดง)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reactHost } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const MOBILE = join(HERE, "..");
const SRC = resolve(process.env.K5_SRC ?? join(MOBILE, "src/features/kanban"));
const APP = resolve(process.env.K5_APP ?? join(MOBILE, "app/(app)/kanban"));
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const { sheetArea } = await import(pathToFileURL(join(MOBILE, "src/components/ui/shell.ts")).href);
globalThis.__DEV__ = false;
const H = await reactHost({ build, src: SRC, mobile: MOBILE, app: APP, files: ["panel"], screens: ["CardPanel.tsx", "ListRows.tsx", "TimeRows.tsx"] });
const M = H.M, V = H.screen;

const results = [];
const test = async (name, fn) => {
  try { await fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false }); console.log(`✗ ${name} — ${e.message}`); }
};
const eq = (a, b, what = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} ได้ ${JSON.stringify(a)} ควรเป็น ${JSON.stringify(b)}`); };
const yes = (v, what) => { if (!v) throw new Error(what); };
const flat = (x) => Object.assign({}, ...[x].flat(9).filter((y) => y && typeof y === "object"));
const slide = (s) => (flat(s).transform ?? []).reduce((n, t) => n + (t.translateX ?? 0), 0);

const TABLETS = [768, 800, 1024, 1180, 1366], PHONE = 390;
/** สิ่งที่ useCardPanel ให้ ที่ความกว้างจอนี้ · p = 0 ปิด · 1 เปิดสุด */
const panelAt = (win, p) => { const area = sheetArea(win), width = M.panelWidth(area); return { area, width, cover: p ? width : 0, progress: { value: p } }; };
const stand = (win) => { globalThis.__win = { width: win, height: 900 }; globalThis.__wide = win >= 700; globalThis.__anim = true; };
/** ตำแหน่ง+ความกว้างที่ hook ให้ (null = ไม่จำกัดคอลัมน์ ชิดขอบจอ) */
const hookAt = async (hook, win, p) => {
  stand(win);
  if (!hook) throw new Error("ไม่มี hook นี้");
  const r = await H.mount(hook, panelAt(win, p)); if (r.error) throw r.error;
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
await test("ทั้ง 8 จอใช้คอลัมน์ร่วมตัวเดียว · แถบแจ้งผลทุกจอใช้คอลัมน์ของแถบ · ไม่มีจอไหนเลื่อนรายการเอง", () => {
  const screens = ["index.tsx", "overview.tsx", "search.tsx", "list/[boardId].tsx", "archive/[boardId].tsx", "timeline/[boardId].tsx", "calendar/all.tsx", "calendar/[boardId].tsx"].map((f) => [f, readFileSync(join(APP, f), "utf8")]);
  for (const [f, x] of screens) { yes(/const col = useListCol\(panel\);/.test(x), `${f} ไม่ใช้ useListCol`); yes(!/translateX|progress|listBox/.test(x), `${f} คิดตำแหน่งเอง`); }
  const bars = [...screens, ["PlanBits.tsx", readFileSync(join(SRC, "PlanBits.tsx"), "utf8")]].flatMap(([f, x]) => x.split("\n").filter((l) => /styles\.over,/.test(l)).map((l) => [f, l]));
  eq(bars.map(([f]) => f), ["index.tsx", "overview.tsx", "search.tsx", "list/[boardId].tsx", "archive/[boardId].tsx", "PlanBits.tsx"], "จอที่มีแถบ");
  for (const [f, l] of bars) yes(/styles\.overPhone, barCol\]/.test(l), `${f}: ${l.trim()}`);
});

const bad = results.filter((x) => !x.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "kanban-k7j-logic", total: results.length, pass: results.length - bad.length, fail: bad.length, failed: bad.map((x) => x.name) })}`);
process.exit(bad.length ? 1 : 0);
