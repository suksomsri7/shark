// ข้อสอบตรรกะโครงจอใหม่ 2A/2B: สลับโซนไม่สไลด์ ไม่สะสม stack · เลือกไอคอนแถบล่าง — รัน: pnpm exec tsx apps/mobile/qc/zone-stack-logic.mjs
//   ใช้ StackRouter ตัวจริงของ expo-router (ตรรกะ stack) · animation จริงบนเครื่อง = ต้องลองเครื่องจริง
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { holdsCallLog } from "../src/lib/call-hold.ts";
import { badgeStore } from "../src/lib/badge-store.ts";
import { PHONE_PINS, splitPhoneNav } from "../src/components/secretary/navPins.ts";

const require = createRequire(import.meta.url);
// require ทั้งคู่ = อินสแตนซ์เดียวกับที่ zone-stack อ่านสวิตช์ (import จาก .mjs ได้คนละอินสแตนซ์)
const { NO_HOMES, ZONE_HOMES, heldUnder, holdRoute, onHolds, setZoneShop, trimToHome, zoneAnimation, zoneListeners, zoneRouter } = require("../src/lib/zone-stack.ts");
const { setOwnAi } = require("../src/lib/own-ai-core.ts");
const { StackRouter: PlainStack } = require("../node_modules/expo-router/build/react-navigation/routers/StackRouter.js");
// ตัวที่ <Stack> ของ expo-router ใช้จริง = StackRouter + stackRouterOverride (layouts/StackClient.js) — ไฟล์นั้นพึ่ง React Native จึงรันด้วยตัวแทนของชิ้นที่ไม่ใช่ตรรกะ
const stackRouterOverride = (() => {
  const at = new URL("../node_modules/expo-router/build/layouts/StackClient.js", import.meta.url);
  const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => "" : any), apply: () => any });
  const real = { "nanoid/non-secure": 1, "../navigationParams": 1 };
  const own = createRequire(at);
  const mod = { exports: {} };
  new Function("require", "exports", "module", readFileSync(at, "utf8"))((id) => (real[id] ? own(id) : any), mod.exports, mod);
  return mod.exports.stackRouterOverride;
})();
const StackRouter = (o) => { const base = PlainStack(o); return { ...base, ...stackRouterOverride(base) }; };
let bad = 0;
const eq = (name, a, b) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) bad++;
  console.log(`${ok ? "  ok" : "FAIL"} ${name}${ok ? "" : ` ได้ ${JSON.stringify(a)} ต้องได้ ${JSON.stringify(b)}`}`);
};
const app = (f) => readFileSync(new URL(`../app/(app)/${f}`, import.meta.url), "utf8");

const readApp = app;
const HOMES = ZONE_HOMES.secretary;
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
    member: ["index", "[customerId]", "giftcard", "new"], kanban: ["index", "b/[boardId]", "c/[cardId]"], crm: ["index", "tasks", "call-log", "n"], "crm/n": ["index", "deals", "customers", "c/[contactId]"],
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
    let d = mode === "now" ? { ...base, ...zoneRouter(base) } : base;
    let s = d.getInitialState(top);
    const used = new WeakSet();
    const local = new Map(); // state ที่ Stack เก็บไว้เองก่อน action แรก
    const stOf = (route) => (route.state?.stale === false ? route.state : local.get(route.key)); // โครงจากลิงก์ (ยังไม่มีคีย์) ค้างที่ Drawer จนมี action แรก
    const settle = (route, z) => {
      if (!SCREENS[z]) return route;
      const r = StackRouter({});
      const p = route.params;
      let st = stOf(route);
      const mounting = !st;
      if (mounting) st = r.getRehydratedState(route.state ?? { routes: [p?.screen ? { name: p.screen, params: p.params } : { name: "index" }] }, inner(z));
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
      if (!n) return null;
      const cut = trim(n, z);
      const kid2 = kidOf(z, cut.routes[cut.index]);
      if (kid2) settle(cut.routes[cut.index], kid2); // จอใหม่มี Stack ข้างใน = ขึ้นพร้อมกัน
      return { ...route, state: cut };
    };
    const act = (type, payload) => { const f = s.routes[s.index]; const r = inStack(f, f.name, { type, payload }); if (r) s = swap(s, r); return !!r; };
    const leaf = () => { const names = []; let r = s.routes[s.index]; for (;;) { names.push(r.name); const st = stOf(r); if (!st) return { at: names.join("/"), key: r.key }; r = st.routes[st.index]; } };
    const back = () => {
      if (!act("GO_BACK")) { const n = d.getStateForAction(s, { type: "GO_BACK" }, top); if (!n) return "ออกแอป"; s = n; }
      return leaf().at;
    };
    /** เปิดแอปจากลิงก์ตรง */
    const link = (zone, name) => { s = d.getRehydratedState({ routes: [{ name: zone, state: { routes: [{ name }] } }] }, top); s = swap(s, settle(s.routes[s.index], zone)); };
    const leafKey = () => leaf().key;
    const outer = (...path) => act("NAVIGATE", { name: path[0], params: path.length > 1 ? nest(path.slice(1)) : {} });
    return { go, back, link, leafKey, outer, use: (m) => { d = m === "now" ? { ...base, ...zoneRouter(base) } : base; }, push: (name) => act("PUSH", { name, params: {} }), menu: (name) => act("NAVIGATE", { name, params: {} }), at: () => leaf().at, key: () => leaf().key, hist: () => s.history.length };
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
  // ── R2: จอ CRM เดิมที่แจ้งเตือนเปิดไว้ ──
  for (const old of ["index", "tasks", "call-log"]) {
    const o1 = app("now"); o1.go("crm", old); o1.go("kanban", "index"); o1.go("crm", "n", "index");
    eq(`R2: แจ้งเตือนเปิดจอ CRM เดิม (${old}) → ระบบอื่น → CRM ในเมนู → ย้อนครั้งเดียว = หน้าหลัก`, [o1.at(), o1.back()], ["crm/n/index", "index"]);
    const o2 = app("now"); o2.go("crm", old); o2.outer("n", "deals");
    eq(`R2: อยู่จอ CRM เดิม (${old}) แตะ CRM ในเมนูตรง ๆ → ย้อนครั้งเดียว = หน้าหลัก`, [o2.at(), o2.back()], ["crm/n/deals", "index"]);
  }
  // ── R2: จอที่ห้ามถอด ──
  {
    const p = app("now"); p.go("member", "index"); p.push("giftcard"); const gift = p.leafKey(); const free = holdRoute(gift);
    p.menu("index");
    eq("R2 PIN: แตะเมนูสมาชิกทับจอ PIN = จอ PIN ยังอยู่ใต้ ย้อนแล้วได้จอเดิม", [p.at(), p.back(), p.leafKey() === gift], ["member/index", "member/giftcard", true]);
    p.go("customers", "index"); p.push("[id]/index"); p.go("member", "[customerId]");
    eq("R2 PIN: แชท → สมาชิก ทับจอ PIN = จอ PIN เดิมยังอยู่ใต้", [p.at(), p.back(), p.leafKey() === gift], ["member/[customerId]", "member/giftcard", true]);
    free();
    p.go("customers", "index"); p.push("[id]/index"); p.go("member", "[customerId]");
    eq("R2 PIN: ปิดแผ่นแล้ว (เลิกห้ามถอด) = กลับจอที่มาตามปกติ", [p.at(), p.back()], ["member/[customerId]", "customers/[id]/index"]);
    const z = app("first"); z.go("member", "giftcard"); const g2 = z.leafKey(); const free2 = holdRoute(g2);
    z.use("now"); z.go("customers", "index"); z.go("member", "[customerId]");
    eq("R2 PIN: Stack ที่ยังไม่ส่ง state ขึ้น Drawer (มองไม่เห็นข้างใน) = ซ้อนทับ ไม่แทน", [z.at(), z.back(), z.leafKey() === g2], ["member/[customerId]", "member/giftcard", true]);
    free2();
    const l = app("now"); l.link("member", "giftcard"); const g3 = l.leafKey(); const free3 = holdRoute(g3);
    l.go("customers", "index"); l.go("member", "[customerId]");
    eq("R2 PIN: จอ PIN ที่เปิดจากลิงก์ตรง (Drawer เห็นแค่โครงไม่มีคีย์) = ไม่แทน", [l.at(), l.back(), l.leafKey() === g3], ["member/[customerId]", "member/giftcard", true]);
    free3();
    const twice = [holdRoute("x"), holdRoute("x")]; twice[0](); twice[0]();
    const st = { index: 1, routes: [{ key: "x", name: "giftcard" }, { key: "h", name: "index" }] };
    eq("R2 PIN: สองเหตุห้ามถอดจอเดียว เลิกเหตุเดียว = ยังห้าม", [trimToHome(st, "h", ["index"]), (twice[1](), trimToHome(st, "h", ["index"])?.routes.length)], [null, 1]);
  }
  // ── R2: ข้ามร้าน ──
  {
    setZoneShop("A"); const h = app("now"); h.go("secretary", "staff/index"); h.push("calendar/settings"); setZoneShop("B"); h.go("customers", "[id]/index");
    eq("R2 ข้ามร้าน: แจ้งเตือนร้าน B ขณะอยู่จอลึกร้าน A → ย้อน = หน้าหลัก ไม่ใช่จอร้าน A", [h.at(), h.back()], ["customers/[id]/index", "index"]);
    setZoneShop("A"); const h2 = app("now"); h2.go("secretary", "calendar/index"); h2.go("kanban", "c/[cardId]"); setZoneShop("B");
    eq("R2 ข้ามร้าน: สลับร้านขณะอยู่จอลึกที่เปิดจากโซนอื่น → ย้อน = หน้าหลัก", h2.back(), "index");
    setZoneShop("B"); const h3 = app("now"); h3.go("secretary", "calendar/index"); h3.go("kanban", "c/[cardId]");
    eq("R2 ข้ามร้าน: ร้านเดิมตลอด = กลับจอที่มาเหมือนเดิม", h3.back(), "secretary/calendar/index");
  }
  // ── R2: เปิด AI ของเรา = Drawer เดิมทุกอย่าง ──
  {
    setOwnAi(true);
    const walk = (x) => { const out = []; x.go("member", "index"); x.go("crm", "n", "customers"); x.go("member", "[customerId]"); out.push(x.at(), x.hist(), x.back(), x.back(), x.back()); x.go("secretary", "inbox"); x.menu("calendar/index"); out.push(x.at(), x.back(), x.back()); return out; };
    eq("R2 เปิด AI ของเรา: zoneRouter ให้ผลเท่า Drawer เดิมทุกก้าว", walk(app("now")), walk(app("first")));
    setOwnAi(false);
    eq("R2 ปิด AI ของเรา: เส้นทางเดียวกันต่างจาก Drawer เดิม (ตัวเทียบ)", JSON.stringify(walk(app("now"))) !== JSON.stringify(walk(app("first"))), true);
    const gate = { "secretary": "secretary", "customers": "customers", "kanban": "kanban", "member": "member", "crm/n": "crmN" };
    eq("R2 เปิด AI ของเรา: layout ทุกโซนไม่มีปลายทางเมนู (ไม่ตัด stack · สไลด์เดิม)", Object.entries(gate).filter(([z, k]) => !readApp(`${z}/_layout.tsx`).includes(`const HOMES = useOwnAi() ? NO_HOMES : ZONE_HOMES.${k};`)).map(([z]) => z), []);
    const outer = readApp("crm/_layout.tsx");
    eq("R2 เปิด AI ของเรา: CRM ชั้นนอกด้วย", [outer.includes("zoneListeners(own ? NO_HOMES : ZONE_HOMES.crm)"), outer.includes('own ? "slide_from_right" : zoneAnimation'), outer.includes("const own = useOwnAi();")], [true, true, true]);
    eq("R2 เปิด AI ของเรา: NO_HOMES ว่างจริง", [NO_HOMES.length, zoneAnimation(NO_HOMES, "index")], [0, "slide_from_right"]);
    // จอโทรศัพท์ทุกจอที่มีแถบล่าง: ต้องผ่าน shell (ปิด AI ของเรา + ไม่ใช่จอกว้าง) เท่านั้น
    const phone = ["index.tsx", "customers/index.tsx", "kanban/index.tsx", "member/index.tsx", "crm/n/index.tsx", "crm/n/deals.tsx", "crm/n/customers.tsx", "secretary/index.tsx", "secretary/calendar/index.tsx", "secretary/help/index.tsx", "secretary/settings/index.tsx", "secretary/staff/index.tsx"];
    const loose = phone.filter((f) => { const x = readApp(f); return !x.includes("const shell = !useOwnAi() && !wide;") || x.split("\n").some((y) => /navBar=\{|navBar:|<BizDot \/>/.test(y) && !y.includes("shell ?")) || (f === "index.tsx" && !x.includes("const nav = shell && ")); });
    eq("R2 เปิด AI ของเรา: แถบล่าง/หัวจอใหม่ของโทรศัพท์ทุกจออยู่หลังสวิตช์เดียวกัน", loose, []);
  }
  // ── R2: รายการปลายทางเมนูตรงกับของจริง ──
  {
    const dir = { secretary: "secretary", customers: "customers", kanban: "kanban", member: "member", crmN: "crm/n" };
    const gone = Object.entries(dir).flatMap(([k, z]) => ZONE_HOMES[k].filter((n) => !existsSync(new URL(`../app/(app)/${z}/${n}.tsx`, import.meta.url))).map((n) => `${z}/${n}`));
    eq("R2 HOMES: ทุกชื่อมีไฟล์จอจริง", gone, []);
    const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
    const menu = [...src("components/secretary/navSystems.ts").matchAll(/"(\/secretary\/[a-z]+)"/g)].map((m) => m[1]).concat("/secretary/settings", "/customers", [...src("lib/native-systems.ts").matchAll(/path: "([^"]+)"/g)].map((m) => m[1]));
    const all = Object.entries(dir).flatMap(([k, z]) => ZONE_HOMES[k].map((n) => `/${z}/${n}`.replace(/\/index$/, "")));
    eq("R2 HOMES: ทุกปลายทางของเมนู (navSystems · native-systems) อยู่ในรายการ", [...new Set(menu)].filter((p) => !all.includes(p)), []);
  }
  eq("Drawer ต่อ zoneRouter", /UNSTABLE_router=\{zoneRouter\}/.test(readApp("_layout.tsx")), true);
}
{
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  eq("ปุ่ม +: 54 ห่างขอบ 16 (ภาพร่าง shell-5)", ["FAB", "FAB_GAP"].map((x) => new RegExp(`export const ${x} = (\\d+);`).exec(src("components/ui/shell.ts"))?.[1]), ["54", "16"]);
  eq("ปุ่ม +: ไม่เหลือนิยามแยกของแต่ละระบบ", ["features/kanban/ui.tsx", "features/crm/ui.tsx", "components/member/parts.tsx", "components/secretary/PhoneHead.tsx"].filter((f) => /\bfab:|\bFAB = /.test(src(f))), []);
}
// ── R2: แถบล่าง ──
{
  const t = (key, code, badge = 0) => ({ key, code, badge, label: key, icon: "x", fg: "", bg: "", href: "" });
  const early = [t("approvals", "APPROVALS"), t("calendar", "CALENDAR"), t("team", "TEAM"), t("settings", "SETTINGS")];
  const w = splitPhoneNav(early, "team", false);
  eq("R2 แถบ: รายการระบบยังไม่มา = เว้นช่อง 3 ไว้ ไม่เอาทีมมาใส่ · ระบบที่เปิดอยู่ยังเป็นตัวท้าย", [w.pins.map((x) => x.key), w.gap, w.open?.key], [["approvals", "calendar"], 1, "team"]);
  const done = splitPhoneNav(early, null, true);
  eq("R2 แถบ: มาแล้วและไม่มีแชท = เติมทีม ไม่เว้นช่อง", [done.pins.map((x) => x.key), done.gap], [["approvals", "calendar", "team"], 0]);
  const nav = readFileSync(new URL("../src/components/secretary/PhoneNav.tsx", import.meta.url), "utf8");
  const tail = nav.slice(nav.indexOf('testID="sec-nav-more"'), nav.indexOf("<Sheet "));
  const after = tail.slice(tail.indexOf("/>") + 2).trim();
  eq("R2 แถบ: ช่องขวาสุดเป็น View เปล่า กดไม่ได้", after.replace(/\s+/g, " "), "<View style={styles.slot} /> </View>");
  eq("R2 แถบ: ตอนแผ่นคลุม ซ่อนจากโปรแกรมอ่านจอและแตะไม่ได้", ['pointerEvents={covered ? "none" : "auto"}', "aria-hidden={covered}", "accessibilityElementsHidden={covered}", 'importantForAccessibility={covered ? "no-hide-descendants" : "auto"}'].filter((x) => !nav.includes(x)), []);
  eq("R2 แถบ: แผ่น ⋯ เริ่มด้วยหน้าหลัก", nav.includes("{[home, ...rest].map("), true);
}
// ── R2: เลขค้างของเมนูไม่ข้ามร้าน ──
{
  const ZERO = { n: 0 };
  const b = badgeStore(ZERO);
  b.enter("u|A"); b.begin()({ n: 4 });
  const a4 = b.get().n;
  b.enter("u|A");
  const kept = b.get().n;
  const lateA = b.begin();
  b.enter("u|B");
  const onB = b.get().n;
  lateA({ n: 4 });
  eq("R2 ป้าย: ได้เลข · โซนใหม่ร้านเดิมคงเลข · สลับร้านล้างทันที · คำตอบร้านเก่ามาช้าถูกทิ้ง", [a4, kept, onB, b.get().n], [4, 4, 0, 0]);
  b.begin()({ n: 2 }); b.enter("v|B");
  eq("R2 ป้าย: เปลี่ยนผู้ใช้ร้านเดิม = ล้าง", b.get().n, 0);
  const api = readFileSync(new URL("../src/api/secretary.ts", import.meta.url), "utf8");
  eq("R2 ป้าย: โซนแจ้งทั้งผู้ใช้และร้าน", api.includes('badges.enter(`${userId ?? ""}|${activeTenantId ?? ""}`)'), true);
}
// ── R3 ──
{
  const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
  // แถบ "มีรหัส PIN ที่ยังไม่ได้ปิด"
  const st = { index: 2, routes: [{ key: "g", name: "giftcard" }, { key: "f", name: "fulfil" }, { key: "h", name: "index" }] };
  let rang = 0; const offSub = onHolds(() => rang++);
  const g = holdRoute("g", { pin: true, who: "u|A" });
  eq("R3 แถบ PIN: ของร้านและผู้ใช้นี้ = ขึ้น พร้อมจำนวนจอที่ต้องถอย", heldUnder(st, "h", "u|A"), { back: 2, pin: true });
  eq("R3 แถบ PIN: อีกร้าน · อีกผู้ใช้ · จอที่ไม่ได้อยู่เหนือ · ไม่มี stack = ไม่ขึ้น", [heldUnder(st, "h", "u|B"), heldUnder(st, "h", "v|A"), heldUnder(st, "g", "u|A"), heldUnder(undefined, "h", "u|A")], [null, null, null, null]);
  const f = holdRoute("f", { who: "u|A" });
  eq("R3 แถบ: ชนิดอื่นที่ใกล้กว่า = คำกลาง", heldUnder(st, "h", "u|A"), { back: 1, pin: false });
  f(); g(); offSub();
  eq("R3 แถบ: ปิดแล้ว = หาย และแจ้งแถบทุกครั้งที่เปลี่ยน", [heldUnder(st, "h", "u|A"), rang], [null, 4]);
  // จอชั้นใน (CRM: จอห้ามถอดอยู่ใน Stack n ใต้ชั้นนอก)
  const inner = holdRoute("deep");
  eq("R3 ห้ามถอด: จอชั้นในห้ามถอด = จอชั้นนอกที่ครอบอยู่ก็ไม่ถูกตัด", trimToHome({ index: 1, routes: [{ key: "n", name: "n", state: { index: 0, routes: [{ key: "deep", name: "new-deal" }] } }, { key: "h", name: "index" }] }, "h", ["index"]), null);
  inner();
  // ทะเบียนจอห้ามถอด: รายการตายตัว (เพิ่ม/เอาออก = ต้องมาแก้ที่นี่ด้วย)
  const must = {
    "ด่านร้านเดิมของสมาชิก": [src("features/member/shop.tsx"), 'useHoldRoute(busy, pin, `${user?.id ?? ""}|${tenantId}`);'],
    "บัตรของขวัญ": [readApp("member/giftcard.tsx"), "useEffect(() => keep(work, locked), [keep, work, locked]);"],
    "รอรับของรางวัล": [readApp("member/fulfil.tsx"), "keep(busy);"],
    "สมาชิกรายคน": [readApp("member/[customerId].tsx"), 'keep(h === "sheet" || h === "undo");'],
    "บันทึกสาย CRM": [readApp("crm/call-log.tsx"), "useHoldRoute(holdsCallLog({ saved, busy, unsure, note, nextTask }));"],
  };
  eq("R3 ห้ามถอด: ทุกจอในรายการยังประกาศตัว", Object.entries(must).filter(([, [x, y]]) => !x.split("\n").some((l) => l.trim().startsWith(y))).map(([k]) => k), []);
  const same = ["giftcard", "fulfil", "[customerId]"].filter((x) => !readApp(`member/${x}.tsx`).includes("<SameShop>"));
  eq("R3 ห้ามถอด: จอสมาชิกทั้งสามอยู่ใต้ด่านร้านเดิม", same, []);
  const L = { saved: false, busy: false, unsure: false, note: "", nextTask: "" };
  eq("R3 บันทึกสาย: ว่าง=ถอดได้ · พิมพ์/งานถัดไป/กำลังส่ง/ไม่รู้ผล=ห้าม · บันทึกแล้ว=ถอดได้", [L, { ...L, note: " " }, { ...L, note: "ก" }, { ...L, nextTask: "ก" }, { ...L, busy: true }, { ...L, unsure: true }, { ...L, note: "ก", unsure: true, saved: true }].map(holdsCallLog), [false, false, true, true, true, true, false]);
  const auth = src("lib/auth-context.tsx");
  const sw = auth.slice(auth.indexOf("const switchTenant = useCallback"), auth.indexOf("const refreshMe"));
  eq("R3 สลับร้าน: แจ้ง zoneRouter ก่อนเปลี่ยน state", [/^\s*setZoneShop\(tenantId\);/m.test(sw), sw.indexOf("setZoneShop(tenantId)") < sw.indexOf("setActive(tenantId)")], [true, true]);
  const scr = src("components/airy/Screen.tsx");
  eq("R3 คีย์บอร์ด: เปิดอยู่ = ไม่มีแถบล่าง (จอแอป + หน้าเว็บ) ฟังครบทั้ง iOS/Android", [
    scr.includes("const typing = useKeyboardOpen(!!navBar);") && scr.includes("const nav = !!navBar && !typing;") && scr.includes("{nav ? ("),
    readApp("index.tsx").includes("const typing = useKeyboardOpen(shell);") && readApp("index.tsx").includes("const nav = shell && !hideOrb && !typing;") && readApp("index.tsx").includes("{nav ? <PhoneNavCtx"),
    ["keyboardWillShow", "keyboardDidShow", "keyboardWillHide", "keyboardDidHide"].filter((x) => !scr.includes(x)), scr.includes("return on && open;"),
  ], [true, true, [], true]);
}
console.log(bad ? `\nแดง ${bad}` : "\nเขียวทั้งหมด");
process.exit(bad ? 1 : 0);
