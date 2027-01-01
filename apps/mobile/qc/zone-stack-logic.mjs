// ข้อสอบตรรกะโครงจอใหม่ 2A/2B: สลับโซนไม่สไลด์ ไม่สะสม stack · เลือกไอคอนแถบล่าง — รัน: pnpm exec tsx apps/mobile/qc/zone-stack-logic.mjs
//   ใช้ StackRouter ตัวจริงของ expo-router (ตรรกะ stack) · animation จริงบนเครื่อง = ต้องลองเครื่องจริง
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { ZONE_HOMES, trimToHome, zoneAnimation, zoneListeners, zoneRouter } from "../src/lib/zone-stack.ts";
import { PHONE_PINS, splitPhoneNav } from "../src/components/secretary/navPins.ts";

const require = createRequire(import.meta.url);
const { StackRouter } = require("../node_modules/expo-router/build/react-navigation/routers/StackRouter.js");
let bad = 0;
const eq = (name, a, b) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) bad++;
  console.log(`${ok ? "  ok" : "FAIL"} ${name}${ok ? "" : ` ได้ ${JSON.stringify(a)} ต้องได้ ${JSON.stringify(b)}`}`);
};
const app = (f) => readFileSync(new URL(`../app/(app)/${f}`, import.meta.url), "utf8");

const readApp = app;
const HOMES = ["inbox", "calendar/index", "staff/index", "settings/index"];
const names = ["index", ...HOMES, "settings/account", "calendar/settings"];
const opts = { routeNames: names, routeParamList: {}, routeGetIdList: {} };
/** Stack จำลอง: ทุก action ผ่าน router จริง · จอใหม่ได้ focus แล้วเรียก listener ของโซน (trim = false ⇒ พฤติกรรมเดิม) */
function stack(first, trim) {
  const r = StackRouter({});
  let s = r.getRehydratedState({ routes: [{ name: first }] }, opts);
  const listen = zoneListeners(HOMES);
  const act = (type, payload) => {
    s = r.getStateForAction(s, { type, payload }, opts) ?? s;
    if (trim) listen({ navigation: { getState: () => s, reset: (x) => (s = r.getStateForAction(s, { type: "RESET", payload: x }, opts) ?? s) }, route: s.routes[s.index] }).focus();
  };
  return { go: (name) => act("NAVIGATE", { name }), push: (name) => act("PUSH", { name }), back: () => act("GO_BACK", {}), at: () => s.routes.map((x) => x.name), key: () => s.routes[s.index].key };
}
const tour = ["calendar/index", "staff/index", "settings/index", "inbox", "calendar/index"];
{
  const old = stack("inbox", false);
  tour.forEach(old.go);
  eq("เดิม: สลับ 5 ครั้ง = ค้าง 6 ชั้น (ตัวเทียบ)", old.at().length, 6);
  const now = stack("inbox", true);
  tour.forEach(now.go);
  eq("ใหม่: สลับ 5 ครั้ง = 1 ชั้น", now.at(), ["calendar/index"]);
  now.push("calendar/settings");
  eq("เข้าหน้าลึก = ซ้อนบนหน้าแรกของระบบ", now.at(), ["calendar/index", "calendar/settings"]);
  const deep = now.key();
  now.back();
  eq("ย้อนจากหน้าลึก = หน้าแรกของระบบเดิม", [now.at(), deep === now.key()], [["calendar/index"], false]);
  const k = now.key();
  now.go("calendar/index");
  eq("แตะเมนูของจอที่เปิดอยู่แล้ว = จอเดิม ไม่โหลดใหม่", [now.at().length, now.key() === k], [1, true]);
  now.push("calendar/settings");
  now.go("inbox");
  eq("สลับจากหน้าลึก = ไม่เหลือหน้าลึกค้าง", now.at(), ["inbox"]);
}
{
  const s = { index: 1, routes: [{ key: "a", name: "index" }, { key: "b", name: "inbox" }] };
  eq("ตัด: จอบนสุดคงคีย์เดิม (ไม่ถูกถอด)", trimToHome(s, "b", HOMES), { index: 0, routes: [s.routes[1]] });
  eq("ไม่ตัด: หน้าลึก · ไม่ใช่จอบน · ชั้นเดียว · ไม่มี state", [trimToHome({ index: 1, routes: [s.routes[1], { key: "c", name: "settings/account" }] }, "c", HOMES), trimToHome(s, "a", HOMES), trimToHome({ index: 0, routes: [s.routes[1]] }, "b", HOMES), trimToHome(undefined, "b", HOMES)], [null, null, null, null]);
  eq("animation: ปลายทางเมนู none · หน้าลึกสไลด์เดิม", [zoneAnimation(HOMES, "staff/index"), zoneAnimation(HOMES, "settings/account")], ["none", "slide_from_right"]);
}
{
  const missing = ["secretary", "customers", "kanban", "member", "crm/n"].filter((z) => !/screenListeners=\{zoneListeners\(HOMES\)\}/.test(app(`${z}/_layout.tsx`)) || !/zoneAnimation\(HOMES, route\.name\)/.test(app(`${z}/_layout.tsx`)));
  eq("ทุกโซนของเมนูต่อ zone-stack", missing, []);
  eq("crm ชั้นนอก: เข้าโซน n ไม่สไลด์", /zoneAnimation\(\["n"\], route\.name\)/.test(app("crm/_layout.tsx")), true);
}
{
  const t = (key, code, badge = 0) => ({ key, code, badge, label: key, icon: "x", fg: "", bg: "", href: "" });
  const all = [t("approvals", "APPROVALS", 4), t("calendar", "CALENDAR"), t("s-chat", "CHAT", 3), t("team", "TEAM"), t("s-pos", "POS"), t("s-kb", "KANBAN", 2), t("settings", "SETTINGS")];
  const k = (x) => x.map((y) => y.key);
  const a = splitPhoneNav(all, "approvals");
  eq("แถบ: เปิดตัวที่ปัก = 3 ตัว · ที่เหลือครบในแผ่น ⋯ ตามลำดับเดิม · จุดแจ้งจากตัวที่ซ่อน", [k(a.bar), k(a.rest), a.dot], [["approvals", "calendar", "s-chat"], ["team", "s-pos", "s-kb", "settings"], true]);
  const b = splitPhoneNav(all, "s-kb");
  eq("แถบ: เปิดระบบอื่น = ตัวที่ 4 · เลขของตัวที่เห็นบนแถบไม่นับเป็นจุด", [k(b.bar), b.dot], [["approvals", "calendar", "s-chat", "s-kb"], false]);
  const c = splitPhoneNav(all.filter((x) => x.code !== "CHAT"), null);
  eq("ร้านไม่เปิดแชท = เติมช่องถัดไป", k(c.bar), ["approvals", "calendar", "team"]);
  eq("ปักสามตัวตามที่กำหนด", PHONE_PINS, ["APPROVALS", "CALENDAR", "CHAT"]);
}
// ── ย้อนข้ามโซน: DrawerRouter + StackRouter ตัวจริงของ expo-router · โซนลูกรับ params แบบ useNavigationBuilder (โซนยังไม่ขึ้น = สร้างจาก params · ขึ้นแล้ว = NAVIGATE) ──
{
  const { DrawerRouter } = require("../node_modules/expo-router/build/react-navigation/routers/DrawerRouter.js");
  const SCREENS = {
    index: null, secretary: ["index", ...ZONE_HOMES.secretary, "calendar/settings"], customers: ["index", "[id]/index", "[id]/info"],
    member: ["index", "[customerId]", "giftcard"], kanban: ["index", "b/[boardId]", "c/[cardId]"], crm: ["index", "n"], "crm/n": ["index", "deals", "customers", "c/[contactId]"],
  };
  const homesOf = (z) => (z === "crm/n" ? ZONE_HOMES.crmN : (ZONE_HOMES[z] ?? []));
  const top = { routeNames: Object.keys(SCREENS).filter((x) => x !== "crm/n"), routeParamList: {}, routeGetIdList: {} };
  const inner = (z) => ({ routeNames: SCREENS[z], routeParamList: {}, routeGetIdList: {} });
  const trim = (st, z) => trimToHome(st, st.routes[st.index].key, homesOf(z)) ?? st;
  const swap = (st, child) => ({ ...st, routes: st.routes.map((x, i) => (i === st.index ? child : x)) });
  const kidOf = (z, t) => (z === "crm" && t.name === "n" ? "crm/n" : null);
  /** "now" = zoneRouter ของเรา · "first" = ค่าปริยายเดิมของ Drawer · "history" = backBehavior="history" เฉย ๆ */
  function app(mode) {
    const base = DrawerRouter(mode === "history" ? { backBehavior: "history" } : {});
    const d = mode === "now" ? { ...base, ...zoneRouter(base) } : base;
    let s = d.getInitialState(top);
    const used = new WeakSet();
    const local = new Map(); // state ที่ Stack เก็บไว้เองก่อน action แรก
    const stOf = (route) => route.state ?? local.get(route.key);
    const settle = (route, z) => {
      if (!SCREENS[z]) return route;
      const r = StackRouter({});
      const p = route.params;
      let st = stOf(route);
      const mounting = !st;
      if (mounting) st = r.getRehydratedState({ routes: [p?.screen ? { name: p.screen, params: p.params } : { name: "index" }] }, inner(z));
      else if (st.routeNames.length !== SCREENS[z].length) st = r.getStateForRouteNamesChange(st, { ...inner(z), routeKeyChanges: [] }); // useNavigationBuilder แทนรายชื่อจอจริงตอนเรนเดอร์
      if (!mounting && p?.screen && !used.has(p)) st = r.getStateForAction(st, { type: "NAVIGATE", payload: { name: p.screen, params: p.params } }, inner(z));
      if (p) used.add(p);
      const t = st.routes[st.index];
      if (kidOf(z, t)) st = swap(st, settle(t, kidOf(z, t)));
      if (mounting) { local.set(route.key, st); return route; } // ของจริง: Stack ที่เพิ่งขึ้นยังไม่ส่ง state ขึ้น Drawer
      return { ...route, state: trim(st, z) };
    };
    const nest = ([a, ...rest]) => ({ screen: a, params: rest.length ? nest(rest) : {} });
    /** router.push/navigate ไปอีกโซน (expo-router แปลงเป็น NAVIGATE ที่ Drawer พร้อม params ซ้อน) */
    const go = (zone, ...path) => {
      const n = d.getStateForAction(s, { type: "NAVIGATE", payload: { name: zone, params: nest(path) } }, top);
      s = swap(n, settle(n.routes[n.index], zone));
    };
    /** action ที่ Stack ลึกสุดของโซนที่เปิดอยู่ · null = ทำไม่ได้ (ส่งขึ้นไปชั้นนอก) */
    const inStack = (route, z, action) => {
      const st = stOf(route);
      if (!st) return null;
      const t = st.routes[st.index];
      const kid = kidOf(z, t) ? inStack(t, kidOf(z, t), action) : null;
      if (kid) return { ...route, state: swap(st, kid) };
      const n = StackRouter({}).getStateForAction(st, action, inner(z));
      return n ? { ...route, state: trim(n, z) } : null;
    };
    const act = (type, payload) => { const f = s.routes[s.index]; const r = inStack(f, f.name, { type, payload }); if (r) s = swap(s, r); return !!r; };
    const leaf = () => { const names = []; let r = s.routes[s.index]; for (;;) { names.push(r.name); const st = stOf(r); if (!st) return { at: names.join("/"), key: r.key }; r = st.routes[st.index]; } };
    const back = () => {
      if (!act("GO_BACK")) { const n = d.getStateForAction(s, { type: "GO_BACK" }, top); if (!n) return "ออกแอป"; s = n; }
      return leaf().at;
    };
    return { go, back, push: (name) => act("PUSH", { name, params: {} }), menu: (name) => act("NAVIGATE", { name, params: {} }), at: () => leaf().at, key: () => leaf().key, hist: () => s.history.length };
  }
  const CUST = "crm/n/customers";
  const first = app("first"); first.go("crm", "n", "customers"); first.go("member", "[customerId]");
  eq("ตัวเทียบ เดิม: CRM ลูกค้า → สมาชิก → ย้อน = หน้าหลัก (อาการที่รายงาน)", first.back(), "index");
  const hist = app("history"); hist.go("kanban", "index"); hist.go("member", "index"); hist.go("crm", "n", "customers");
  eq("ตัวเทียบ history เฉย ๆ: สลับเมนูแล้วย้อนไล่ผ่านโซนที่เคยสลับ (ผิด ข)", hist.back(), "member/index");
  hist.go("crm", "n", "customers"); hist.go("member", "[customerId]");
  eq("ตัวเทียบ history เฉย ๆ: โซนปลายทางเคยเปิด = ย้อนเจอหน้าแรกของโซนนั้นก่อน (ผิด ก)", hist.back(), "member/index");

  const a = app("now"); a.go("crm", "n", "customers"); const k = a.key(); a.go("member", "[customerId]");
  eq("ก: CRM ลูกค้า → สมาชิก → ย้อน = จอลูกค้าจอเดิม → หน้าหลัก → ออกแอป", [a.at(), a.back(), a.key() === k, a.back(), a.back()], ["member/[customerId]", CUST, true, "index", "ออกแอป"]);
  const b = app("now"); for (const z of ["member", "kanban", "customers"]) b.go(z, "index"); b.push("[id]/index"); b.push("[id]/info"); b.go("member", "[customerId]");
  eq("ก: แชท → ข้อมูลลูกค้า → สมาชิก (โซนสมาชิกเคยเปิดจากเมนู) → ย้อนทีละจอตามทางที่มา", [b.at(), b.back(), b.back(), b.back(), b.back()], ["member/[customerId]", "customers/[id]/info", "customers/[id]/index", "customers/index", "index"]);
  const c = app("now"); c.go("crm", "n", "customers"); c.go("member", "[customerId]"); c.push("giftcard");
  eq("ก: จอลึกต่อจอลึกในโซนปลายทาง ย้อนทีละชั้นแล้วกลับจอที่มา", [c.back(), c.back()], ["member/[customerId]", CUST]);
  const e = app("now"); e.go("member", "[customerId]"); e.back(); e.go("crm", "n", "deals"); e.go("member", "[customerId]"); const k1 = e.key(); e.back(); e.go("member", "[customerId]");
  eq("ก: เปิดคนที่สองหลังย้อน = จอใหม่ ไม่ซ้อนคนเก่า", [e.key() !== k1, e.back(), e.back()], [true, "crm/n/deals", "index"]);
  const g = app("now"); g.go("secretary", "calendar/index"); g.go("kanban", "c/[cardId]"); g.go("crm", "n", "c/[contactId]");
  eq("ก: ข้ามโซนสามทอด ย้อนทีละทอด", [g.back(), g.back(), g.back()], ["kanban/c/[cardId]", "secretary/calendar/index", "index"]);

  const m = app("now"); for (let i = 0; i < 3; i++) { m.go("secretary", "inbox"); m.menu("calendar/index"); m.go("kanban", "index"); m.go("member", "index"); m.go("crm", "n", "index"); m.go("customers", "index"); m.go("crm", "n", "deals"); }
  eq("ข: สลับเมนู 21 ครั้ง ประวัติไม่โต · ย้อนครั้งเดียว = หน้าหลัก", [m.at(), m.hist(), m.back(), m.back()], ["crm/n/deals", 2, "index", "ออกแอป"]);
  const n = app("now"); n.go("crm", "n", "customers"); n.go("member", "[customerId]"); n.menu("index");
  eq("ข: เข้าสมาชิกจาก CRM แล้วแตะเมนูสมาชิก → ย้อนครั้งเดียว = หน้าหลัก (ไม่กลับ CRM)", [n.at(), n.back()], ["member/index", "index"]);
  const q = app("now"); q.go("crm", "n", "customers"); q.go("member", "[customerId]"); q.go("kanban", "index"); q.go("member", "index");
  eq("ข: หลังข้ามโซนแล้วสลับเมนูต่อ = ไม่เหลือทางเก่า ไม่เหลือจอลึกค้าง", [q.at(), q.back()], ["member/index", "index"]);
  eq("Drawer ต่อ zoneRouter", /UNSTABLE_router=\{zoneRouter\}/.test(readApp("_layout.tsx")), true);
}
{
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  eq("ปุ่ม +: 54 ห่างขอบ 16 (ภาพร่าง shell-5)", ["FAB", "FAB_GAP"].map((x) => new RegExp(`export const ${x} = (\\d+);`).exec(src("components/ui/shell.ts"))?.[1]), ["54", "16"]);
  eq("ปุ่ม +: ไม่เหลือนิยามแยกของแต่ละระบบ", ["features/kanban/ui.tsx", "features/crm/ui.tsx", "components/member/parts.tsx", "components/secretary/PhoneHead.tsx"].filter((f) => /\bfab:|\bFAB = /.test(src(f))), []);
}
console.log(bad ? `\nแดง ${bad}` : "\nเขียวทั้งหมด");
process.exit(bad ? 1 : 0);
