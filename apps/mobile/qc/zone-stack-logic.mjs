// ข้อสอบตรรกะโครงจอใหม่ 2A/2B: สลับโซนไม่สไลด์ ไม่สะสม stack · เลือกไอคอนแถบล่าง — รัน: pnpm exec tsx apps/mobile/qc/zone-stack-logic.mjs
//   ใช้ StackRouter ตัวจริงของ expo-router (ตรรกะ stack) · animation จริงบนเครื่อง = ต้องลองเครื่องจริง
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { trimToHome, zoneAnimation, zoneListeners } from "../src/lib/zone-stack.ts";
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
console.log(bad ? `\nแดง ${bad}` : "\nเขียวทั้งหมด");
process.exit(bad ? 1 : 0);
