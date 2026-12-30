// QC — ทางเข้าจอสมาชิก native และทางถอย "เปิดแบบเว็บ" (MENT-1…3) · ไม่ใช้ฐานข้อมูล ไม่ใช้เครือข่าย
// จอจริง (app/(app)/member/index.tsx · features/member/Home.tsx) + ของกลางจริง (openSystem.ts · native-systems.ts) · React/RN/ข้อมูล = ตัวแทน ⇒ แตะปุ่มได้ อ่านปลายทางได้ แต่ไม่ได้ตรวจหน้าตา
// แถวทะเบียน MEMBER และข้อกำหนดของระบบที่ ready อยู่ใน scripts/qc-native-switch.mts (NSW-7.x)
// รัน: pnpm exec tsx scripts/qc-member-entry.mts
import { createRequire } from "node:module";
import { join } from "node:path";
import { isDeepStrictEqual as same } from "node:util";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const APP = join(process.cwd(), "apps/mobile");
const rq = createRequire(import.meta.url);
const { build } = createRequire(rq.resolve("tsx"))("esbuild") as Any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [MENT-${id}] ${n}${ok ? "" : ` — act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};

// ───────── ตัวแทนของ React (ช่อง state ต่อหนึ่งจอ) + โลกของจอ ─────────
const G = globalThis as Any;
const W: Any = (G.__W = { params: {}, wide: false, tenant: "t1", sys: { systemId: "sm1", loading: false, error: null }, asked: [], nav: [], slots: [], at: 0 });
const any: Any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any });
G.__any = any;
const STUB: Record<string, string> = {
  react: `const W=__W; const slot=(init)=>{const i=W.at++; if(!(i in W.slots)) W.slots[i]=init(); return i;};
    exports.useState=(x)=>{const i=slot(()=>typeof x==="function"?x():x); return [W.slots[i],(v)=>{W.slots[i]=typeof v==="function"?v(W.slots[i]):v;}];};
    exports.useRef=(x)=>W.slots[slot(()=>({current:x}))]; exports.useEffect=()=>{}; exports.useCallback=(f)=>f; exports.useMemo=(f)=>f();`,
  "react/jsx-runtime": `exports.Fragment="F"; exports.jsx=exports.jsxs=(type,props,key)=>({type,props,key});`,
  "react-native": `module.exports=Object.create(new Proxy({StyleSheet:{create:(x)=>x,absoluteFill:{}}},{get:(t,k)=>t[k]??String(k)}));`,
  "react-native-reanimated": `module.exports={__esModule:true,default:{View:"AnimatedView"}};`,
  "expo-router": `exports.useLocalSearchParams=()=>__W.params; exports.useFocusEffect=()=>{}; exports.useRouter=()=>({canGoBack:()=>false,...Object.fromEntries(["navigate","push","replace","back"].map((k)=>[k,(x)=>__W.nav.push([k,x])]))});`,
  "@/src/i18n": `exports.useT=()=>(k)=>k;`,
  "@/src/lib/auth-context": `exports.useAuth=()=>({activeTenantId:__W.tenant,user:{id:"u1"}});`,
  "@/src/components/member/sheetLayer": `exports.useHeldWide=()=>[__W.wide,()=>{}]; exports.useSheetSlot=()=>({}); exports.SheetLayer="SheetLayer";`,
  "./strings": `exports.useMbT=()=>(k)=>k;`,
  "./util": `exports.useMemberSystem=(s)=>(__W.asked.push(s),{...__W.sys,reload(){}}); exports.recentScope=()=>""; exports.loadRecent=async()=>[]; exports.tierLine=()=>"";`,
};
const REAL: Record<string, string> = {
  "@/src/features/member/Home": "src/features/member/Home.tsx",
  "@/src/components/secretary/openSystem": "src/components/secretary/openSystem.ts",
  "@/src/lib/native-systems": "src/lib/native-systems.ts",
};
const out = await build({
  stdin: { contents: 'export { default as Index } from "./app/(app)/member/index.tsx"; export { MemberHome } from "@/src/features/member/Home";', resolveDir: APP, loader: "ts" },
  bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", logLevel: "error",
  plugins: [{ name: "stub", setup(b: Any) {
    b.onResolve({ filter: /./ }, (a: Any) => (a.kind === "entry-point" || a.path.startsWith("./app/") ? null : a.path in REAL ? { path: join(APP, REAL[a.path]!) } : { path: a.path, namespace: "stub" }));
    // ที่เหลือ: ชื่อขึ้นต้นตัวใหญ่ = ชิ้นจอ (ชื่อเป็นป้าย) · ชื่ออื่น = ตัวว่าง (Proxy เป็น prototype: esbuild คัดลอกเฉพาะคีย์จริง แต่คง prototype ไว้)
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a: Any) => ({ contents: STUB[a.path] ?? 'module.exports=Object.create(new Proxy({},{get:(_,k)=>/^[A-Z]/.test(String(k))?String(k):k==="__esModule"?undefined:__any}));', loader: "js" }));
  } }],
});
const mod: Any = { exports: {} };
// กล้อง (expo-camera) โหลดแบบเลือกได้ — ในชุดนี้ = ไม่มี
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, rq);
const { Index, MemberHome } = mod.exports;

const flat = (e: Any): Any[] => (e == null || typeof e !== "object" ? [] : Array.isArray(e) ? e.flatMap(flat) : [e, ...Object.values(e.props ?? {}).flatMap((v: Any) => (v && typeof v === "object" && (Array.isArray(v) || "type" in v) ? flat(v) : []))]);
/** เปิดจอใหม่ · แต่ละครั้งที่เรียก see() = วาดใหม่ด้วย state เดิม */
const home = (sys: Any, props: Any = {}) => {
  Object.assign(W, { sys: { systemId: null, loading: false, error: null, ...sys }, slots: [], nav: [] });
  const see = () => ((W.at = 0), flat(MemberHome({ onOpen() {}, onNew() {}, onFulfil() {}, onGift: (id: string) => W.nav.push(["gift", id]), ...props })));
  const btn = (id: string) => see().find((x) => x.props?.testID === id);
  return { btn, tap: (id: string) => { const b = btn(id); if (!b) throw new Error(`ไม่มี ${id}`); b.props.onPress(); } };
};
const web = (open: string) => (n: Any[]) => n.length === 1 && n[0][0] === "navigate" && n[0][1].pathname === "/" && n[0][1].params.open === open && /^\d+$/.test(n[0][1].params.t);

try {
  // ═══ 1 เมนู ⋯ ของหน้าแรก ═══
  for (const wide of [false, true]) {
    const h = home({ systemId: "sm1" }, { wide });
    const shut = !h.btn("sys-open-web");
    h.tap("member.home.menu");
    const row = h.btn("sys-open-web");
    const gift = !!h.btn("member.home.gift");
    h.tap("sys-open-web");
    chk(wide ? "1.2" : "1.1", `${wide ? "แท็บเล็ต" : "โทรศัพท์"}: เปิดแบบเว็บอยู่ในเมนู ⋯ (ไม่ใช่ปุ่มบนจอ) ใช้ป้ายกลาง · แตะ = หน้าเดียวกันของระบบนี้ใน WebView แล้วเมนูปิด`, shut && gift && row?.props.title === "sys.openWeb" && web("/app/sys/sm1")(W.nav) && !h.btn("sys-open-web"), { shut, gift, title: row?.props.title, nav: W.nav });
  }
  const states: [string, Any][] = [["กำลังหาระบบ", { loading: true }], ["หาระบบไม่ได้", { error: new Error("x") }], ["ร้านไม่มีระบบสมาชิก", {}]];
  const bad = states.filter(([, s]) => {
    const h = home(s);
    h.tap("member.home.menu");
    if (!h.btn("sys-open-web") || h.btn("member.home.gift")) return true;
    h.tap("sys-open-web");
    return !web("/app")(W.nav);
  }).map(([n]) => n);
  chk("1.3", `ยังไม่รู้ระบบ (ไม่มี ?sys=): เมนูยังเปิดได้ มีแต่ เปิดแบบเว็บ → หน้าหลักของร้าน ไม่พัง (${states.map((s) => s[0]).join(" · ")})`, bad.length === 0, bad);

  // ═══ 2 ?sys= จากไอคอนระบบ ถึงจอ ═══
  const index = (params: Any, wide = false, tenant = "t1") => {
    Object.assign(W, { params, wide, tenant, slots: [], at: 0 });
    let e = flat(Index());
    const box = e.find((x) => typeof x.type === "function" && x.type !== MemberHome); // แท็บเล็ต = จอห่อ (Wide)
    const key = (box ?? e.find((x) => x.type === MemberHome))?.key;
    if (box) e = flat(box.type(box.props));
    return { key, sys: e.find((x) => x.type === MemberHome)?.props.sys, first: box?.props.first };
  };
  for (const wide of [false, true]) {
    const [a, b, none, shop] = [index({ sys: "sm1" }, wide), index({ sys: "sm2" }, wide), index({}, wide), index({ sys: "sm1" }, wide, "t2")];
    chk(wide ? "2.2" : "2.1", `${wide ? "แท็บเล็ต" : "โทรศัพท์"}: ?sys= ถึงจอจริง · ไม่มี = จอหาระบบเอง · เปลี่ยนใบหรือเปลี่ยนร้าน = จอใหม่ (ของเดิมไม่ค้าง)`, same([a.sys, b.sys, none.sys], ["sm1", "sm2", undefined]) && !!a.key && new Set([a.key, b.key, none.key, shop.key]).size === 4, { a, b, none, shop });
  }
  chk("2.3", "แท็บเล็ต ?pick= เปิดแผงสมาชิกคนนั้นของระบบใน ?sys= · ไม่มี sys = ไม่เปิดแผง", same([index({ sys: "sm1", pick: "m1" }, true).first, index({ pick: "m1" }, true).first], [{ id: "m1", systemId: "sm1" }, null]));
  W.asked = [];
  home({ systemId: "sm1" }, { sys: "sm9" }).btn("x");
  chk("2.4", "หน้าแรกส่ง ?sys= ให้ตัวหาระบบ", same(W.asked, ["sm9"]), W.asked);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, String((e as Error)?.stack ?? e));
}
const fail = cks.filter((c) => !c.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "qc-member-entry", total: cks.length, pass: cks.length - fail.length, fail: fail.length, failed: fail.map((c) => c.id) })}`);
process.exit(fail.length ? 1 : 0);
