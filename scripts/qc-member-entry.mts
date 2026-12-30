// QC — ทางเข้าจอสมาชิก native และทางถอย "เปิดแบบเว็บ" (MENT-1…2) · ไม่มีสิทธิ์ (3) · ร้านเดิม (4) · สแกนข้ามระบบ (5) · ?pick= เปลี่ยน (6) · สลับร้านขณะมีงานเงินค้าง (7) · ?sys= ของร้านอื่น (8) · กองจอจริง (9 · StackRouter ตัวจริงของ expo-router) · เปิดจากแชทไม่มี ?sys= (10) · แผงแท็บเล็ต (11) · แถบแจ้งผลไม่ใช่งานค้าง (12) · ไม่ใช้ฐานข้อมูล ไม่ใช้เครือข่าย
// จอจริง (app/(app)/member/index.tsx · features/member/Home.tsx) + ของกลางจริง (openSystem.ts · native-systems.ts) + ชั้นเรียกคำสั่งจริง (features/member/api.ts · คำตอบของเซิร์ฟเวอร์จำลองที่ fetch) + util.ts จริง (pinBind/หาระบบ/สาขา) + giftcards/giftpin จริง · ข้อ 7 ใช้ Detail/redeem/sheets จริงด้วย · React/RN = ตัวแทน ⇒ แตะปุ่มได้ อ่านปลายทางได้ แต่ไม่ได้ตรวจหน้าตา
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
const W: Any = (G.__W = { params: {}, wide: false, tenant: "t1", sys: { systemId: "sm1", loading: false, error: null }, asked: [], nav: [], slots: [], at: 0, fx: [], recent: [], shown: [], scan: null, tenants: [], store: {}, route: null, stack: null });
const any: Any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any });
G.__any = any;
const STUB: Record<string, string> = {
  react: `const W=__W; const slot=(init)=>{const i=W.at++; if(!(i in W.slots)) W.slots[i]=init(); return i;};
    exports.useState=(x)=>{const i=slot(()=>typeof x==="function"?x():x); const own=W.slots; return [own[i],(v)=>{own[i]=typeof v==="function"?v(own[i]):v;}];};
    exports.createContext=(x)=>{const c={v:x}; c.Provider=function Provider(p){c.v=p.value; return p.children;}; return c;}; exports.useContext=(c)=>c.v; exports.useSyncExternalStore=(_s,get)=>get();
    exports.useRef=(x)=>W.slots[slot(()=>({current:x}))];
    const moved=(a,b)=>!a||!b||a.length!==b.length||a.some((x,i)=>!Object.is(x,b[i]));
    // effect เข้าคิวไว้เฉย ๆ — ข้อที่ต้องใช้ผลของมันสั่งรันเองผ่าน mount()
    exports.useEffect=exports.useLayoutEffect=(f,d)=>{const s=W.slots[slot(()=>({}))]; if(moved(s.d,d)){s.d=d; W.fx.push(()=>{s.off?.(); s.off=f();});}};
    const memo=(f,d)=>{const s=W.slots[slot(()=>({}))]; if(moved(s.d,d)){s.d=d; s.v=f();} return s.v;}; exports.useMemo=memo; exports.useCallback=(f,d)=>memo(()=>f,d);`,
  "react/jsx-runtime": `exports.Fragment="F"; exports.jsx=exports.jsxs=(type,props,key)=>({type,props,key});`,
  "react-native": `module.exports=Object.create(new Proxy({StyleSheet:{create:(x)=>x,absoluteFill:{}},BackHandler:{addEventListener:()=>({remove(){}})}},{get:(t,k)=>t[k]??String(k)}));`,
  "react-native-reanimated": `module.exports={__esModule:true,default:{View:"AnimatedView"}};`,
  // จอเดี่ยว = จดคำสั่งลง W.nav (W.depth = มีจอข้างใต้กี่จอ) · จอในกองจริง (W.route) = สั่งกองผ่าน W.act
  "expo-router": `const W=__W; const R={canGoBack:()=>false,...Object.fromEntries(["navigate","push","replace","back","dismissTo"].map((k)=>[k,(x)=>W.nav.push([k,x])]))};
    const N={getState:()=>({key:"s",index:W.depth}),dispatch:(a)=>W.nav.push(a.type==="POP"&&a.payload.count===1&&a.target==="s"?["pop"]:[a.type,a]),setParams:(x)=>{W.params={...W.params,...x};}};
    const go=(x)=>{ if(x!=="/member") throw new Error("ปลายทางไม่รู้จัก "+x); return {name:"index",params:{}}; };
    const RS={canGoBack:()=>W.stack.index>0,back:()=>W.act({type:"GO_BACK"}),dismiss:(n=1)=>W.act({type:"POP",payload:{count:n}}),dismissTo:(x)=>W.act({type:"POP_TO",payload:go(x)}),replace:(x)=>W.act({type:"REPLACE",payload:go(x)}),push:(x)=>W.nav.push(["push",x]),navigate:(x)=>W.nav.push(["navigate",x])};
    const NS=new Map(); const nav=(r)=>{ if(!NS.has(r.key)) NS.set(r.key,{getState:()=>W.stack,dispatch:(a)=>W.act({source:r.key,...a}),setParams(){}}); return NS.get(r.key); };
    exports.useLocalSearchParams=()=>W.route?.params??W.params; exports.useRouter=()=>W.route?RS:R; exports.useNavigation=()=>W.route?nav(W.route):N; exports.Stack={Screen:"StackScreen"};
    exports.useFocusEffect=(f)=>{const r=W.route; const front=!r||W.stack.routes[W.stack.index].key===r.key; require("react").useEffect(()=>front?f():undefined,[f,front]);};`,
  "expo-secure-store": `exports.getItemAsync=async(k)=>__W.store[k]??null; exports.setItemAsync=async(k,v)=>{__W.store[k]=v;};`,
  "@/src/i18n": `exports.useT=()=>(k)=>k; exports.useLang=()=>"th";`,
  "@/src/lib/auth-context": `exports.useAuth=()=>({activeTenantId:__W.tenant,user:{id:"u1"},tenants:__W.tenants,switchTenant:async(x)=>{__W.tenant=x;}});`,
  "@/src/components/member/sheetLayer": `exports.useHeldWide=()=>[__W.wide,()=>{}]; exports.useSheetSlot=()=>({}); exports.SheetLayer="SheetLayer";`,
  "@/src/components/member/SidePanel": `exports.SidePanel="SidePanel"; exports.listColumn=()=>({}); exports.useSidePanel=(first)=>{const [item,set]=require("react").useState(first); const [show]=require("react").useState(()=>(x)=>{__W.shown.push(x);set(x);}); return {item,open:!!item,area:900,show,close:()=>set(null)};};`,
  "@/src/components/member/parts": `module.exports=Object.create(new Proxy({useUnitNudge:()=>({hot:false,nudge(){}})},{get:(t,k)=>t[k]??(k==="__esModule"?undefined:String(k))}));`,
  "@/src/lib/session": `exports.getToken=async()=>"tok"; exports.getTenantId=async()=>__W.attached??__W.tenant;`,
  "@/src/api/client": `class ApiError extends Error{constructor(s,c,d){super(c);this.status=s;this.code=c;this.detail=d;}} exports.ApiError=ApiError; exports.BASE_URL="http://qc.invalid";
    exports.api=async(p)=>{ if(p.endsWith("/member/scan")&&__W.scan) { const r=await __W.scan; if(r instanceof Error) throw r; return {member:{id:r}}; } if(p.endsWith("/secretary/systems")){ for(let i=0;i<2;i++) await new Promise((r)=>setTimeout(r,0)); return {items:[{code:"MEMBER",href:"/app/sys/"+(__W.own?.[__W.tenant]??"sm1")}]}; } throw new ApiError(404,"not_found"); };`,
  "./strings": `const T=(k)=>k; exports.useMbT=()=>T; exports.mbTranslate=(_l,k)=>k;`,
  // util จริงทั้งไฟล์ (pinBind ต้องเป็นตัวจริง) · W.sys ≠ null = บังคับสถานะของการหาระบบ
  "./util": `const R=require("real-util"); module.exports={...R, useMemberSystem:(s)=>{const st=R.useMemberSystem(s); __W.asked.push(s); return __W.sys?{...__W.sys,reload(){}}:st;}, loadRecent:async()=>__W.recent, tierLine:()=>""};`,
};
for (const k of ["strings", "util"]) STUB[`@/src/features/member/${k}`] = STUB[`./${k}`]!;
STUB["@/src/i18n"] += ' exports.getLang=()=>"th";';
const REAL: Record<string, string> = {
  "real-util": "src/features/member/util.ts",
  "@/src/features/member/giftcards": "src/features/member/giftcards.tsx",
  "./giftpin": "src/features/member/giftpin.tsx",
  "./api": "src/features/member/api.ts",
  "@/src/features/member/api": "src/features/member/api.ts",
  "@/src/features/member/shop": "src/features/member/shop.tsx",
  "@/src/features/member/Home": "src/features/member/Home.tsx",
  "@/src/components/secretary/openSystem": "src/components/secretary/openSystem.ts",
  "@/src/lib/native-systems": "src/lib/native-systems.ts",
};
/** รวมจอเป็นก้อนเดียว · ก้อนที่สอง (ข้อ 7) ใช้สมาชิกรายคนและแผ่นของจริง */
const bundle = async (real: Record<string, string>): Promise<Any> => {
  const out = await build({
  stdin: { contents: 'export { default as Index } from "./app/(app)/member/index.tsx"; export { MemberHome } from "@/src/features/member/Home"; export { default as Detail } from "./app/(app)/member/[customerId].tsx"; export { default as New } from "./app/(app)/member/new.tsx"; export { default as Gift } from "./app/(app)/member/giftcard.tsx"; export { default as Fulfil } from "./app/(app)/member/fulfil.tsx";', resolveDir: APP, loader: "ts" },
  bundle: true, write: false, format: "cjs", platform: "node", jsx: "automatic", logLevel: "error",
  plugins: [{ name: "stub", setup(b: Any) {
    b.onResolve({ filter: /./ }, (a: Any) => (a.kind === "entry-point" || a.path.startsWith("./app/") ? null : a.path in real ? { path: join(APP, real[a.path]!) } : { path: a.path, namespace: "stub" }));
    // ที่เหลือ: ชื่อขึ้นต้นตัวใหญ่ = ชิ้นจอ (ชื่อเป็นป้าย) · ชื่ออื่น = ตัวว่าง (Proxy เป็น prototype: esbuild คัดลอกเฉพาะคีย์จริง แต่คง prototype ไว้)
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a: Any) => ({ contents: STUB[a.path] ?? 'module.exports=Object.create(new Proxy({},{get:(_,k)=>/^[A-Z]/.test(String(k))?String(k):k==="__esModule"?undefined:__any}));', loader: "js" }));
  } }],
});
const mod: Any = { exports: {} };
// กล้อง (expo-camera) โหลดแบบเลือกได้ — ในชุดนี้ = ไม่มี
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, rq);
return mod.exports;
};
const { Index, MemberHome, Detail, New, Gift, Fulfil } = await bundle(REAL);
const Full = await bundle({ ...REAL, "@/src/features/member/Detail": "src/features/member/Detail.tsx", "./redeem": "src/features/member/redeem.tsx", "./rights": "src/features/member/rights.tsx", "./sheets": "src/features/member/sheets.tsx" });

const flat = (e: Any): Any[] => (e == null || typeof e !== "object" ? [] : Array.isArray(e) ? e.flatMap(flat) : [e, ...Object.values(e.props ?? {}).flatMap((v: Any) => (v && typeof v === "object" && (Array.isArray(v) || "type" in v) ? flat(v) : []))]);
/** เปิดจอใหม่ · แต่ละครั้งที่เรียก see() = วาดใหม่ด้วย state เดิม */
const home = (sys: Any, props: Any = {}) => {
  Object.assign(W, { sys: { systemId: null, loading: false, error: null, ...sys }, slots: [], nav: [] });
  const see = () => ((W.at = 0), flat(MemberHome({ onOpen() {}, onNew() {}, onFulfil() {}, onGift: (id: string) => W.nav.push(["gift", id]), ...props })));
  const btn = (id: string) => see().find((x) => x.props?.testID === id);
  return { btn, tap: (id: string) => { const b = btn(id); if (!b) throw new Error(`ไม่มี ${id}`); b.props.onPress(); } };
};
// ───────── ตัววาดทั้งต้นไม้ (ข้อ 3–6): จอย่อยมี state ของตัวเอง ถูกถอด = state หาย · effect ทำงานจริง ─────────
const mount = (C: Any, props: Any = {}) => {
  const live = new Map<string, Any[]>();
  let hidden = new Set<Any>(); // อยู่ใต้ display:none = มองไม่เห็น
  const paint = (e: Any, path: string, seen: Set<string>, off = false): Any[] => {
    if (e == null || typeof e !== "object") return [];
    if (Array.isArray(e)) return e.flatMap((x, i) => paint(x, `${path}.${x?.key ?? i}`, seen, off));
    if (typeof e.type === "function") {
      const at = `${path}/${e.type.name}:${e.key ?? ""}`;
      seen.add(at);
      if (!live.has(at)) live.set(at, []);
      Object.assign(W, { slots: live.get(at), at: 0 });
      return paint(e.type(e.props), at, seen, off);
    }
    if (e.props?.style?.display === "none") off = true;
    if (off) hidden.add(e);
    return [e, ...Object.entries(e.props ?? {}).flatMap(([k, v]: [string, Any]) => (v && typeof v === "object" && (Array.isArray(v) || "type" in v) ? paint(v, `${path}/${String(e.type)}.${k}`, seen, off) : []))];
  };
  const see = (): Any[] => {
    W.route = null;
    const seen = new Set<string>();
    hidden = new Set();
    const out2 = paint({ type: C, props }, "", seen);
    for (const k of [...live.keys()]) if (!seen.has(k)) (live.get(k)!.forEach((x) => x?.off?.()), live.delete(k)); // ถอดจอ = ทำความสะอาด effect
    return out2;
  };
  /** วาด + รัน effect + รอคำตอบ จนนิ่ง */
  const settle = async () => {
    for (let i = 0; i < 6; i++) {
      see();
      W.fx.splice(0).forEach((f: Any) => f());
      await new Promise((r) => setTimeout(r, 0));
    }
  };
  const btn = (id: string) => see().find((x) => x.props?.testID === id);
  /** testID นี้มองเห็นอยู่ไหม */
  const shows = (id: string) => { const b = btn(id); return !!b && !hidden.has(b); };
  return { see, settle, btn, shows, has: (...ids: string[]) => ids.map((id) => !!btn(id)) };
};
/** เซิร์ฟเวอร์จำลอง: ตารางของ path → สถานะ/ข้อมูล · จำทุกคำขอที่ยิง */
const calls: string[] = [];
type Ans = [number, Any?, string?] | Promise<[number, Any?, string?]>; // สถานะ · ข้อมูล (หรือ details เมื่อปฏิเสธ) · รหัส
let answer: (path: string, o: Any) => Ans = () => [200];
G.fetch = async (url: string, o: Any = {}) => {
  const u = new URL(url);
  const path = u.pathname.replace("/api/mobile/v1/member", "") + u.search;
  calls.push(path);
  const [status, data, code] = await answer(path, { method: o.method ?? "GET", tenant: o.headers?.["x-tenant-id"], sys: o.headers?.["X-Shark-System"], key: o.headers?.["Idempotency-Key"] });
  return new Response(JSON.stringify(status === 200 ? { data: data ?? { items: [] } } : { error: { code: code ?? "scope_missing", message_th: `srv:${code ?? "x"}`, details: data } }), { status });
};
const world = (o: Any = {}) => {
  Object.assign(W, { params: {}, wide: false, tenant: "t1", sys: { systemId: "sm1", loading: false, error: null }, nav: [], fx: [], recent: [], shown: [], scan: null, own: null, depth: 1, attached: null, store: {}, route: null, stack: null, tenants: [{ tenantId: "t1", name: "ร้านหนึ่ง" }, { tenantId: "t2", name: "ร้านสอง" }], ...o });
  calls.length = 0;
  answer = () => [200];
};
const homeProps = (o: Any = {}) => ({ onOpen: (id: string, s2: string) => W.nav.push(["open", id, s2]), onNew() {}, onFulfil() {}, onGift() {}, ...o });
const web = (open: string) => (n: Any[]) => n.length === 1 && n[0][0] === "navigate" && n[0][1].pathname === "/" && n[0][1].params.open === open && /^\d+$/.test(n[0][1].params.t);

/** ข้อหนึ่งล้มกลางทางไม่พาข้ออื่นล้มตาม */
let parts = 0;
const part = async (f: () => Promise<void>) => { const n = ++parts; try { await f(); } catch (e) { chk(`CRASH-${n}`, "จบโดยไม่ล้มกลางทาง", false, String((e as Error)?.stack ?? e)); } };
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

  // ═══ 3 ไม่มีสิทธิ์อ่านสมาชิก ═══
  const TOOLS = ["member.home.search", "member.home.scan", "member.home.new"];
  const guest = async (deny: (p: string) => boolean, o: Any = {}, status = 403) => {
    world(o);
    answer = (p) => (deny(p) ? [status] : [200, p.startsWith("/members/brief") ? { items: [{ id: "m1", name: "ก" }] } : undefined]);
    const h = mount(MemberHome, homeProps({ wide: W.wide }));
    await h.settle();
    return h;
  };
  for (const [id, n, o] of [["3.1", "โทรศัพท์ · ยังไม่เคยเปิดใคร", {}], ["3.2", "แท็บเล็ต · ยังไม่เคยเปิดใคร", { wide: true }], ["3.3", "เคยเปิดสมาชิกไว้แล้วถูกถอนสิทธิ์", { recent: ["m1"] }]] as [string, string, Any][]) {
    const h = await guest(() => true, o);
    const err = h.btn("member.home.load-error");
    const tools = h.has(...TOOLS);
    h.btn("member.home.menu").props.onPress();
    const menu = h.has("sys-open-web", "member.home.gift");
    h.btn("sys-open-web")?.props.onPress();
    chk(id, `เซิร์ฟเวอร์ปฏิเสธการอ่านสมาชิก (${n}): ขึ้น ไม่มีสิทธิ์ · ไม่มีช่องค้น/สแกน/+ · เมนู ⋯ เหลือ เปิดแบบเว็บ และใช้ได้`, err?.props.denied === true && err.props.message === "denied" && same(tools, [false, false, false]) && same(menu, [true, false]) && web("/app/sys/sm1")(W.nav), { err: err?.props, tools, menu, nav: W.nav });
  }
  await part(async () => {
    const h = await guest((p) => p.startsWith("/rewards/"));
    chk("3.4", "มีสิทธิ์สมาชิกแต่ไม่มีสิทธิ์รายการแลก: ใช้จอได้ตามเดิม (แถวรายการแลกซ่อน)", same(h.has(...TOOLS, "member.home.empty", "member.home.load-error", "member.home.nothing"), [true, true, true, true, false, false]), h.has(...TOOLS));
    await guest(() => false);
    chk("3.5", "มีสิทธิ์ครบ: ไม่มีคำขอเพิ่มตอนเปิดจอ (รายการแลกครั้งเดียว)", calls.length === 1 && calls[0]!.startsWith("/rewards/redemptions"), calls);
    const down = await guest((p) => p.startsWith("/units/") || p.startsWith("/rewards/"), {}, 500);
    chk("3.6", "เซิร์ฟเวอร์ล่ม (ไม่ใช่ปฏิเสธ): ไม่บอกว่าไม่มีสิทธิ์", same(down.has(...TOOLS, "member.home.load-error"), [true, true, true, false]));
    const half = await guest((p) => p.startsWith("/rewards/"), {}, 403);
    answer = (p) => (p.startsWith("/rewards/") ? [403] : [500]);
    half.see().find((x) => x.props?.refreshControl)!.props.refreshControl.props.onRefresh();
    await half.settle();
    chk("3.8", "รายการแลกถูกปฏิเสธ แต่ถามสิทธิ์สมาชิกไม่สำเร็จ (500): ไม่ตัดสินว่าไม่มีสิทธิ์", same(half.has(...TOOLS, "member.home.load-error"), [true, true, true, false]), half.btn("member.home.load-error")?.props);
    {
      // รอบเก่า (ถูกปฏิเสธ) ตอบช้ากว่ารอบใหม่ (มีสิทธิ์แล้ว)
      world({ recent: ["m1"] });
      const late: Any[] = [];
      answer = (p) => (p.startsWith("/members/brief") ? new Promise((r) => late.push(r)) : [200]);
      const h2 = mount(MemberHome, homeProps());
      await h2.settle();
      answer = (p) => [200, p.startsWith("/members/brief") ? { items: [{ id: "m1", name: "ก" }] } : undefined];
      h2.see().find((x) => x.props?.refreshControl)!.props.refreshControl.props.onRefresh();
      await h2.settle();
      late[0]([403]);
      await h2.settle();
      chk("3.9", "คำปฏิเสธของรอบเก่ามาทีหลังรอบใหม่ที่ผ่านแล้ว: ถูกทิ้ง จอใช้ได้", late.length === 1 && same(h2.has(...TOOLS, "member.home.recent.m1", "member.home.load-error"), [true, true, true, true, false]));
      const gone = async (msg: string) => {
        world();
        answer = () => [403, [{ path: "X-Tenant-Id", message: msg }], "forbidden"];
        const h3 = mount(MemberHome, homeProps({ sys: "sm1", onSys: (t: Any, ok: boolean) => W.nav.push(["sys", t, ok]) }));
        await h3.settle();
        const e = h3.btn("member.home.load-error")?.props;
        return [e?.message, e?.denied, ...h3.has(...TOOLS), W.nav.length];
      };
      const [sus, out3] = [await gone("suspended"), await gone("not_member")];
      chk("3.10", "ร้านถูกระงับ/ถูกถอดจากร้าน: แสดงเหตุของเซิร์ฟเวอร์ (ไม่ใช่ ไม่มีสิทธิ์) · ไม่มีเครื่องมือ · ไม่ทิ้ง ?sys=", same(sus, ["srv:forbidden", true, false, false, false, 0]) && same(out3, sus), { sus, out3 });
    }
    const back = await guest(() => true);
    answer = () => [200];
    back.see().find((x) => x.props?.refreshControl)!.props.refreshControl.props.onRefresh();
    await back.settle();
    chk("3.7", "ได้สิทธิ์แล้วดึงลงรีเฟรช: จอกลับมาใช้ได้", same(back.has(...TOOLS, "member.home.load-error"), [true, true, true, false]));
  });

  // ═══ 4 จอย่อยเป็นของร้านที่เปิดอยู่ตอนเข้าจอ ═══
  for (const [id, n, C, shown] of [["4.1", "สมาชิกรายคน", Detail, "member.detail.screen"], ["4.2", "สมัครสมาชิก", New, "member.new"], ["4.3", "บัตรของขวัญ", Gift, "member.gift"], ["4.4", "รอรับของรางวัล", Fulfil, "member.fulfil"]] as [string, string, Any, string][]) {
    world({ params: { sys: "sm1", customerId: "m1" }, tenant: null });
    const h = mount(C);
    await h.settle();
    const cold = [h.has(shown)[0], W.nav.length];
    W.tenant = "t1";
    await h.settle();
    const on = [h.has(shown)[0], W.nav.length];
    W.tenant = "t2";
    calls.length = 0;
    await h.settle();
    const [left, quiet] = [W.nav, calls.length === 0];
    world({ params: { sys: "sm1", customerId: "m1" }, depth: 0 });
    const alone = mount(C);
    await alone.settle();
    W.tenant = "t2";
    await alone.settle();
    chk(id, `${n}: รอรู้ร้านก่อนวาด · สลับร้าน = ถอดจอ ถอยเฉพาะจอนี้ครั้งเดียว (ไม่มีจอข้างใต้ = เปิดหน้าแรกสมาชิกแทน) ไม่ยิงคำขอด้วยร้านใหม่`, same(cold, [false, 0]) && same(on, [true, 0]) && !h.has(shown)[0] && same(left, [["pop"]]) && same(W.nav, [["replace", "/member"]]) && quiet, { cold, on, still: h.has(shown)[0], left, alone: W.nav, calls });
  }
  await part(async () => {
    world({ params: { sys: "sm1" } });
    const h = mount(New);
    await h.settle();
    h.btn("member.new.name").props.onChangeText("สมชาย");
    await h.settle();
    const typed = h.btn("member.new.name")?.props.value;
    W.tenant = "t2";
    await h.settle();
    W.tenant = "t1";
    await h.settle();
    chk("4.5", "สมัครสมาชิก: ชื่อที่พิมพ์ในร้านเดิมไม่ค้างหลังสลับร้าน", typed === "สมชาย" && h.btn("member.new.name")?.props.value === "", { typed, after: h.btn("member.new.name")?.props.value });
  });

  // ═══ 5 ร้านที่มีระบบสมาชิกหลายใบ: สแกนได้คนของใบแรก ═══
  const scan = async (here: () => Ans) => {
    world({ sys: { systemId: "sm2", loading: false, error: null }, scan: "m7" });
    const h = mount(MemberHome, homeProps({ sys: "sm2" }));
    await h.settle();
    answer = (p) => (p === "/members/brief?ids=m7" ? here() : [200]);
    h.btn("member.home.search").props.onChangeText("SHARK-MC:abc");
    h.btn("member.home.search").props.onSubmitEditing();
    await h.settle();
    return { nav: W.nav, msg: h.btn("member.home.msg")?.props.text };
  };
  const other = await scan(() => [200]);
  chk("5.1", "บัตรเป็นของระบบใบอื่น: ไม่เปิดจอสมาชิก · บอกว่าเป็นของสมาชิกอีกระบบหนึ่ง", other.nav.length === 0 && other.msg === "scanOtherMember", other);
  const mine = await scan(() => [200, { items: [{ id: "m7", name: "ข" }] }]);
  const unsure = await scan(() => [500]);
  chk("5.2", "บัตรของระบบนี้ (หรือถามระบบไม่สำเร็จ): เปิดสมาชิกตามเดิม", [mine, unsure].every((x) => same(x.nav, [["open", "m7", "sm2"]]) && !x.msg), { mine, unsure });

  await part(async () => {
    // ผลสแกนที่มาช้า: ควบคุมลำดับคำตอบเอง
    const start = async (props: Any = {}) => {
      world({ sys: { systemId: "sm2", loading: false, error: null } });
      const p: Any = homeProps({ sys: "sm2", ...props });
      const h = mount(MemberHome, p);
      await h.settle();
      const go = (code: string) => {
        let done: Any;
        W.scan = new Promise((r) => (done = r));
        h.btn("member.home.search").props.onChangeText(`SHARK-MC:${code}`);
        h.btn("member.home.search").props.onSubmitEditing();
        return done;
      };
      const here = (id: string): Ans => [200, { items: [{ id, name: "ค" }] }];
      answer = (p2) => (p2.startsWith("/members/brief?ids=") ? here(p2.split("=")[1]!) : [200]);
      return { h, p, go, looking: () => h.has("member.home.scan-looking")[0] };
    };
    const a = await start();
    const one = a.go("a");
    await a.h.settle();
    const during = a.looking();
    const two = a.go("b");
    two("m2");
    await a.h.settle();
    const first = [...W.nav];
    const after = a.looking();
    one("m1");
    await a.h.settle();
    chk("5.3", "สแกนรัวสองใบ ใบแรกตอบช้า: เปิดเฉพาะใบล่าสุดครั้งเดียว · ระหว่างรอขึ้น กำลังค้น แล้วหายเมื่อรู้ผล", during && !after && !a.looking() && same(first, [["open", "m2", "sm2"]]) && same(W.nav, first), { during, after, nav: W.nav });
    const b = await start();
    const slow = b.go("a");
    await b.h.settle();
    b.p.sheetOpen = true;
    await b.h.settle();
    slow("m1");
    await b.h.settle();
    chk("5.4", "ผลสแกนมาช้าหลังเปิดแผ่นของคนอื่นแล้ว: ไม่สลับคน ไม่ค้าง กำลังค้น", W.nav.length === 0 && !b.looking(), W.nav);
    const c = await start();
    let brief: Any;
    answer = (p2) => (p2.startsWith("/members/brief?ids=") ? new Promise((r) => (brief = r)) : [200]);
    c.go("a")("m1");
    await c.h.settle();
    const wait = c.looking();
    c.p.sheetOpen = true;
    await c.h.settle();
    brief?.([200]);
    await c.h.settle();
    chk("5.5", "เปิดแผ่นระหว่างถามว่าเป็นบัตรของระบบนี้ไหม: คำตอบที่มาช้าไม่เปลี่ยนจอ/ข้อความ", wait && W.nav.length === 0 && !c.h.btn("member.home.msg")?.props.text && !c.looking(), { wait, msg: c.h.btn("member.home.msg")?.props.text });
    const d = await start();
    d.go("a")(new Error("x"));
    await d.h.settle();
    chk("5.6", "สแกนไม่สำเร็จ: ขึ้นข้อความ ไม่ค้าง กำลังค้น", !!d.h.btn("member.home.msg")?.props.text && !d.looking());
  });

  // ═══ 6 ?pick= เปลี่ยนขณะ ?sys= เดิม (แท็บเล็ต) ═══
  await part(async () => {
    world({ params: { sys: "sm1", pick: "m1" }, wide: true });
    const h = mount(Index);
    const at = () => h.see().find((x) => x.type === "MemberDetail")?.props;
    await h.settle();
    const start = [at()?.id, W.shown.length];
    h.btn("member.home.search").props.onChangeText("สม");
    W.params = { sys: "sm1", pick: "m2" };
    await h.settle();
    chk("6.1", "แผงเปลี่ยนเป็นคนใหม่ · จอไม่เริ่มใหม่ (คำค้นยังอยู่)", same(start, ["m1", 0]) && same([at()?.id, at()?.systemId], ["m2", "sm1"]) && h.btn("member.home.search")?.props.value === "สม", { start, now: at()?.id, q: h.btn("member.home.search")?.props.value });
    at().onHold("sheet");
    W.params = { sys: "sm1", pick: "m3" };
    await h.settle();
    const held = at()?.id;
    at().onHold(null);
    await h.settle();
    chk("6.2", "แผ่นของคนเดิมเปิดอยู่: รอปิดแผ่นก่อนจึงเปลี่ยนแผง", held === "m2" && at()?.id === "m3", { held, now: at()?.id });
    W.shown = [];
    W.params = { sys: "sm1" };
    await h.settle();
    chk("6.3", "ไม่มี ?pick= แล้ว: แผงที่เปิดอยู่คงเดิม", at()?.id === "m3" && W.shown.length === 0, { now: at()?.id });
    const go = async (pick: string) => ((W.params = { sys: "sm1", pick }), await h.settle(), at()?.id);
    await go("m2");
    at().onHold("toast");
    const wait = await go("m3");
    at().onHold(null);
    await h.settle();
    chk("6.4", "แถบแจ้งผล/ย้อนกลับของคนเดิมเปิดอยู่: รอให้ปิดก่อน", wait === "m2" && at()?.id === "m3", { wait, now: at()?.id });
    at().onBack();
    await h.settle();
    const shut = at()?.id;
    chk("6.5", "ปิดแผงแล้วขอคนเดิมซ้ำ: เปิดได้", shut === undefined && (await go("m3")) === "m3", { shut, now: at()?.id });
    const two = [await go("m2"), await go("m3"), await go("m2")];
    W.shown = [];
    at().onHold("sheet");
    await h.settle();
    at().onHold(null);
    await h.settle();
    chk("6.6", "สลับไปมาได้ทุกครั้ง · ปิดแผ่นแล้วไม่เปิดคนเดิมซ้ำเอง", same(two, ["m2", "m3", "m2"]) && W.shown.length === 0, { two, shown: W.shown });
    W.shown = [];
    at().onHold("toast");
    await go("m3");
    at().onBack();
    await h.settle();
    chk("6.7", "คนใหม่ยังรออยู่แล้วพนักงานปิดแผงคนเดิม: คนใหม่ยังไม่ถูกลืม", W.params.pick === "m3", W.params);
  });
  // ═══ 7 สลับร้านขณะมีงานเงินค้าง (เซิร์ฟเวอร์จำลองที่จำรหัสกันกดซ้ำ · util/api/giftcards/giftpin/Detail/redeem จริง) ═══
  const shop = (o: Any, on: Record<string, (q: Any) => Any>) => {
    world({ sys: null, ...o });
    const wrote: string[] = [];
    let open: Any = () => {};
    const gate = o.wait ? new Promise((r) => (open = r)) : null;
    const asked: string[] = [];
    answer = async (p, q) => {
      if (q.tenant !== "t1") return [403, undefined, "system_mismatch"];
      const hit = Object.keys(on).find((k) => p.startsWith(k));
      asked.push(q.sys);
      if (q.method === "POST" && !p.endsWith("/quote-earn")) {
        wrote.push(q.key);
        await gate;
      }
      if (hit) return [200, on[hit]!(q)];
      return [200, p.startsWith("/units/") ? { items: [{ id: "b1", name: "สาขา" }] } : undefined];
    };
    return { wrote, asked, open: () => open() };
  };
  const GIFT = { "/giftcards/settings": () => ({ enabled: true, posReady: true, reloadable: true, denominations: [], can: { sell: true, reissuePin: true } }), "/giftcards/g1/pin": () => ({ giftCardId: "g1", cardNumber: "GC-12345678", numberMasked: "GC-****5678", pin: "8765" }), "/giftcards": () => ({ giftCardId: "g1", cardNumber: "GC-12345678", numberMasked: "GC-****5678", pin: "4321" }) };
  const press = async (h: Any, ...ids: string[]) => { for (const id of ids) { h.btn(id)?.props.onPress(); await h.settle(); } }; // ไม่มีปุ่ม = ข้าม (ข้อที่ตรวจผลจะล้มเอง)
  /** กลับร้านหนึ่ง: กดปุ่มของด่านถ้ามี */
  const comeBack = async (h: Any) => (h.btn("member.keep.back") ? press(h, "member.keep.back") : ((W.tenant = "t1"), h.settle()));
  const sell = async (h: Any) => {
    await press(h, "member.gift.sell");
    h.btn("member.sell.amount").props.onChangeText("500");
    await h.settle();
    await press(h, "member.sell.next", "member.sell.submit");
  };
  const pinOf = (h: Any, id: string) => (h.shows(id) ? h.btn(id).props.children : null);
  /** ไปร้านสอง (จอหน้าแรกของร้านสองอยู่ในกองด้วยเมื่อ below) */
  const away = async (h: Any, below: Any) => ((W.tenant = "t2"), await h.settle(), below && (await below.settle()));
  for (const [id, n, below, params] of [["7.1", "มีหน้าแรกอยู่ในกอง", true, { sys: "sm1" }], ["7.2", "จอนี้จอเดียว", false, { sys: "sm1" }], ["7.3", "เปิดจากลิงก์ไม่มี ?sys=", false, {}]] as [string, string, boolean, Any][]) {
    const s = shop({ params, own: { t1: "sm1", t2: "sm2" } }, GIFT);
    const h = mount(Gift);
    const under = below ? mount(Index) : null;
    await h.settle();
    await sell(h);
    const before = pinOf(h, "member.sell.pin");
    await away(h, under);
    const gone = [pinOf(h, "member.sell.pin"), h.shows("member.keep.back"), h.btn("member.keep.back")?.props.label, W.nav.length];
    await comeBack(h);
    const after = [W.tenant, pinOf(h, "member.sell.pin"), h.shows("member.keep.back")];
    h.btn("member.sell.sheet")?.props.onClose();
    await h.settle();
    const still = pinOf(h, "member.sell.pin");
    await press(h, "member.sell.close");
    chk(id, `ขายบัตร PIN แสดงอยู่ แล้วสลับร้าน (${n}): ซ่อนระหว่างอยู่ร้านอื่น · ปุ่มกลับร้านเดิม · กลับมา PIN ยังอยู่ ปิดได้จากปุ่มจดแล้วเท่านั้น`, before === "4321" && same(gone, [null, true, "keepBack", 0]) && same(after, ["t1", "4321", false]) && still === "4321" && !h.btn("member.sell.sheet") && s.wrote.length === 1, { before, gone, after, still, wrote: s.wrote });
  }
  const flight = async (C: Any, params: Any, on: Any, doit: (h: Any) => Promise<void>, look: (h: Any) => Any, below: boolean, early: boolean) => {
    const s = shop({ params, wait: true }, on);
    const h = mount(C);
    const under = below ? mount(Index) : null;
    await h.settle();
    await doit(h);
    await away(h, under);
    const hid = [h.shows("member.keep.back"), W.nav.length];
    if (early) (W.tenant = "t1"), await h.settle();
    s.open();
    await h.settle();
    W.tenant = "t1";
    await h.settle();
    return { h, s, hid, got: look(h) };
  };
  const boxOf = (h: Any) => ({ pin: pinOf(h, "member.sell.pin"), box: h.shows("member.sell.recheck") });
  for (const [id, below] of [["7.4", true], ["7.5", false]] as [string, boolean][]) await part(async () => {
    const r = await flight(Gift, { sys: "sm1" }, GIFT, sell, boxOf, below, false);
    await press(r.h, "member.sell.recheck");
    chk(id, `ขายบัตรค้างส่ง → สลับร้าน → คำตอบมาถึงตอนอยู่ร้านอื่น (${below ? "มี" : "ไม่มี"}จอสมาชิกของร้านใหม่) → กลับมา: กล่องตรวจอีกครั้งยังอยู่ และใช้รหัสเดิม`, same(r.got, { pin: null, box: true }) && same(r.hid, [true, 0]) && r.s.wrote.length === 2 && r.s.wrote[0] === r.s.wrote[1], { ...r.got, hid: r.hid, wrote: r.s.wrote });
  });
  await part(async () => {
    const r = await flight(Gift, { sys: "sm1" }, GIFT, sell, boxOf, true, true);
    chk("7.6", "ขายบัตรค้างส่ง → สลับร้านแล้วกลับก่อนคำตอบมา: PIN แสดงตามปกติ", same(r.got, { pin: "4321", box: false }), r.got);
    if (r.h.btn("member.sell.close")) await press(r.h, "member.sell.close");
  });
  const reissue = async (h: Any) => {
    h.btn("member.pin.reason").props.onChangeText("ลูกค้าทำหาย");
    await h.settle();
    await press(h, "member.pin.submit");
  };
  const pinBox = (h: Any) => ({ pin: pinOf(h, "member.pin.pin"), box: h.shows("member.pin.recheck") });
  await part(async () => {
    const P = { sys: "sm1", open: "pin", card: "g1", masked: "GC-****5678" };
    shop({ params: P }, GIFT);
    const h = mount(Gift);
    await h.settle();
    await reissue(h);
    const before = pinBox(h);
    await away(h, null);
    const mid = pinBox(h);
    await comeBack(h);
    chk("7.7", "ออก PIN ใหม่ (giftpin) แสดงอยู่ แล้วสลับร้าน: ซ่อน · กลับมา PIN ยังอยู่", before.pin === "8765" && mid.pin === null && same(pinBox(h), before) && W.nav.length === 0, { before, mid, now: pinBox(h) });
    const a = await flight(Gift, P, GIFT, reissue, pinBox, false, false);
    const b = await flight(Gift, P, GIFT, async (x) => press(x, "member.pin.recheck"), pinBox, false, true);
    chk("7.8", "ออก PIN ใหม่ค้างส่ง → คำตอบมาตอนอยู่ร้านอื่น = กล่องตรวจอีกครั้ง · กลับก่อนคำตอบ = PIN แสดง", same(a.got, { pin: null, box: true }) && same(b.got, { pin: "8765", box: false }) && a.s.wrote[0] === b.s.wrote[0], { a: a.got, b: b.got });
  });
  await part(async () => {
    const QUEUE = { "/rewards/redemptions/r1/fulfil": () => ({ already: false }), "/rewards/redemptions": () => ({ items: [{ id: "r1", code: "C1", rewardName: "แก้ว", memberName: "ก", createdAt: "2026-12-30T00:00:00Z" }] }) };
    const r = await flight(Fulfil, { sys: "sm1" }, QUEUE, (h) => press(h, "member.fulfil.item.r1", "member.fulfil.deliver"), () => null, false, false);
    const h = mount(Fulfil);
    await h.settle();
    const box = h.shows("member.fulfil.recheck");
    await press(h, "member.fulfil.recheck");
    chk("7.9", "ส่งมอบค้างส่ง → สลับร้าน → คำตอบมาตอนอยู่ร้านอื่น: จอไม่ถูกถอดจนคำตอบมา แล้วถอยหน้าแรก · เปิดจอใหม่ในร้านเดิม กล่องตรวจอีกครั้งยังอยู่ รหัสเดิม", same(r.hid, [true, 0]) && same(W.nav, [["pop"]]) && box && r.s.wrote.length === 2 && r.s.wrote[0] === r.s.wrote[1], { hid: r.hid, nav: W.nav, box, wrote: r.s.wrote });
  });
  await part(async () => {
    const CARD = { "/members/m1/rewards/redeem": () => ({ redemptionId: "r9", qrCode: "Q9", code: "R-9" }), "/members/m1/wallet": () => ({ points: { balance: 100 }, can: { redeem: true, sellGiftCard: true } }), "/members/m1/stamps": () => ({ items: [] }), "/members/m1": () => ({ profile: { id: "m1", name: "ก" }, stats: { points: 100 } }), "/rewards": () => ({ items: [{ id: "w1", name: "แก้ว", pointsCost: 10 }] }) };
    const look = (h: Any) => ({ code: pinOf(h, "member.redeem.code"), box: h.shows("member.redeem.recheck") });
    const doit = (h: Any) => press(h, "member.detail.redeem", "member.redeem.item.w1", "member.redeem.submit");
    const P = { sys: "sm1", customerId: "m1" };
    const early = await flight(Full.Detail, P, CARD, doit, look, false, true);
    await press(early.h, "member.redeem.finish");
    const late = await flight(Full.Detail, P, CARD, doit, look, false, false);
    await press(late.h, "member.redeem.recheck");
    chk("7.10", "แลกรางวัลค้างส่ง (จอสมาชิกจริง) → กลับก่อนคำตอบ = รหัสรับของขึ้น · คำตอบมาตอนอยู่ร้านอื่น = กล่องตรวจอีกครั้ง รหัสเดิม", same(early.got, { code: "R-9", box: false }) && same(late.got, { code: null, box: true }) && same(late.hid, [true, 0]) && late.s.wrote[0] === late.s.wrote[1] && look(late.h).code === "R-9", { early: early.got, late: late.got, hid: late.hid, wrote: late.s.wrote });
  });
  await part(async () => {
    const JOIN = { "/members": () => ({ created: true, customerId: "m77" }) };
    const fill = async (h: Any) => {
      h.btn("member.new.name").props.onChangeText("สมชาย");
      await h.settle();
      h.btn("member.new.phone").props.onChangeText("0812345678");
      await h.settle();
      await press(h, "member.new.submit");
    };
    const moved = () => W.nav.filter((x: Any) => x[0] === "replace").length;
    for (const [id, early] of [["7.11", true], ["7.12", false]] as [string, boolean][]) {
      const r = await flight(New, { sys: "sm1" }, JOIN, fill, () => moved(), false, early);
      const h = mount(New); // เปิดจอสมัครใหม่ในร้านเดิม
      await h.settle();
      const box = h.shows("member.new.recheck");
      if (box) await press(h, "member.new.recheck");
      chk(id, `สมัครสมาชิกค้างส่ง → สลับร้าน (จอถูกถอด) → คำตอบมา${early ? "หลังกลับร้านเดิมแล้ว" : "ตอนอยู่ร้านอื่น"}: ไม่พาจออื่นไปที่สมาชิกใหม่ · เปิดจอสมัครอีกครั้งตรวจด้วยรหัสเดิมแล้วจึงไป`, r.got === 0 && box && moved() === 1 && r.s.wrote.length === 2 && r.s.wrote[0] === r.s.wrote[1], { moved: r.got, box, wrote: r.s.wrote, nav: W.nav });
    }
  });
  await part(async () => {
    shop({ params: { sys: "sm1" }, tenants: [{ tenantId: "t2", name: "ร้านสอง" }] }, GIFT);
    const h = mount(Gift);
    await h.settle();
    await press(h, "member.gift.sell");
    await away(h, null);
    chk("7.13", "ถูกถอดจากร้านเดิมแล้ว (กลับไปไม่ได้): ไม่ค้างจอ ถอยหน้าแรก", !h.btn("member.keep.back") && !h.btn("member.gift") && same(W.nav, [["pop"]]), W.nav);
  });
  await part(async () => {
    const s = shop({ params: { sys: "sm1" }, wait: true }, GIFT);
    const h = mount(Gift);
    await h.settle();
    await sell(h);
    const all = W.tenants;
    W.tenants = [{ tenantId: "t2", name: "ร้านสอง" }];
    await away(h, null);
    const gone = !h.btn("member.gift");
    s.open();
    await h.settle();
    Object.assign(W, { tenants: all, tenant: "t1" });
    const again = mount(Gift);
    await again.settle();
    await press(again, "member.gift.sell");
    chk("7.14", "จอถูกถอดทั้งที่ขายบัตรค้างส่ง (ถูกถอดจากร้านชั่วคราว) แล้วคำตอบมาทีหลัง: รายการค้างไม่ถูกล้าง — ด่านผูกร้านใหม่ก่อนถอดจอ", gone && again.shows("member.sell.recheck") && s.wrote.length === 1, { gone, wrote: s.wrote });
  });

  // ═══ 8 ?sys= ค้างจากร้านก่อน (เจ้าของสองร้าน) ═══
  for (const [wide, visited] of [[false, true], [true, true], [false, false], [true, false]] as [boolean, boolean][]) {
    world({ sys: null, wide, params: { sys: "sm1" }, own: { t1: "sm1", t2: "sm2" }, tenant: visited ? "t1" : "t2" });
    answer = (_p, q) => (q.sys === (q.tenant === "t1" ? "sm1" : "sm2") ? [200] : [403, undefined, "system_mismatch"]);
    const h = mount(Index);
    await h.settle();
    const asked: string[] = [];
    const inner = answer;
    answer = (p, q) => (asked.push(q.sys), inner(p, q));
    W.tenant = "t2";
    await h.settle();
    await h.settle();
    const in2 = [...asked];
    const at2 = h.has(...TOOLS, "member.home.load-error", "member.home.empty");
    await press(h, "member.home.menu", "sys-open-web");
    const two = web("/app/sys/sm2")(W.nav);
    W.tenant = "t1";
    W.nav = [];
    await h.settle();
    await h.settle();
    await press(h, "member.home.menu", "sys-open-web");
    chk(`8.${(wide ? 2 : 1) + (visited ? 0 : 2)}`, `${wide ? "แท็บเล็ต" : "โทรศัพท์"} · ${visited ? "เคยเปิดร้านหนึ่งแล้วสลับไปร้านสอง (ไม่ยิงด้วยระบบเก่าเลย)" : "เปิดมาด้วยระบบของร้านอื่น"}: ไม่บอกว่าไม่มีสิทธิ์ ใช้ระบบของร้านปัจจุบัน เปิดแบบเว็บชี้ระบบของร้านนั้น · กลับร้านเดิมใช้ ?sys= ได้อีก`, same(at2, [true, true, true, false, true]) && two && (!visited || (in2.length > 0 && !in2.includes("sm1"))) && web("/app/sys/sm1")(W.nav), { at2, two, in2, nav: W.nav });
  }
  await part(async () => {
    // จอยังถือร้านเดิม แต่คำขอแนบร้านใหม่ไปแล้ว (ระหว่างสลับร้าน)
    world({ sys: null, params: { sys: "sm1" }, own: { t1: "sm1", t2: "sm2" }, attached: "t2" });
    answer = (_p, q) => (q.sys === (q.tenant === "t1" ? "sm1" : "sm2") ? [200] : [403, undefined, "system_mismatch"]);
    const h = mount(MemberHome, homeProps({ sys: "sm1", onSys: (t: Any, ok: boolean) => W.nav.push([t, ok]) }));
    await h.settle();
    const during = [...W.nav];
    const inner = answer;
    answer = (p, q) => ((W.attached = "t1"), inner(p, q)); // ร้านที่แนบเปลี่ยนกลางคัน
    W.nav = [];
    W.attached = "t2";
    h.see().find((x) => x.props?.refreshControl)!.props.refreshControl.props.onRefresh();
    await h.settle();
    chk("8.5", "ระบบนี้ของร้านไหน = จำตามร้านที่คำขอแนบจริง · ร้านที่แนบเปลี่ยนกลางคัน = ไม่จำ", during.length > 0 && during.every((x) => same(x, ["t2", false])) && W.nav.length === 0, { during, mid: W.nav });
  });

  // ═══ 9 กองจอจริง: จอของร้านอื่นถอยเฉพาะตัวเอง ═══
  const { StackRouter } = rq(join(APP, "node_modules/expo-router/build/react-navigation/routers/StackRouter.js")) as Any;
  const SCREENS: Record<string, Any> = { index: Full.Index, "[customerId]": Full.Detail, giftcard: Full.Gift, new: Full.New, fulfil: Full.Fulfil };
  const stacked = (...first: [string, Any][]) => {
    const router = StackRouter({});
    const opt = { routeNames: Object.keys(SCREENS), routeParamList: {}, routeGetIdList: {} };
    let n = 0;
    const route = ([name, params]: [string, Any]) => ({ key: `${name}-${++n}`, name, params });
    W.stack = { stale: false, type: "stack", key: "s", index: first.length - 1, routeNames: opt.routeNames, preloadedRoutes: [], routes: first.map(route) };
    W.act = (a: Any) => {
      const next = router.getStateForAction(W.stack, a, opt);
      if (next) W.stack = next.stale === false ? next : router.getRehydratedState(next, opt);
    };
    const Route = ({ r }: Any) => ((W.route = r), { type: "View", props: { style: W.stack.routes[W.stack.index].key === r.key ? {} : { display: "none" }, children: { type: SCREENS[r.name], props: {}, key: r.key } } });
    const h: Any = mount(function Stack() { return W.stack.routes.map((r: Any) => ({ type: Route, props: { r }, key: r.key })); });
    return { ...h, push: async (name: string, params: Any) => ((W.stack = { ...W.stack, index: W.stack.index + 1, routes: [...W.stack.routes, route([name, params])] }), h.settle()), at: () => W.stack.routes.map((r: Any) => r.name).join(" > ") };
  };
  const CARD: Record<string, (q: Any) => Any> = {
    "/members/m1/rewards/redeem": () => ({ redemptionId: "r9", qrCode: "Q9", code: "R-9" }),
    "/members/m1/points/earn-purchase": () => ({ points: 5, balanceAfter: 105 }),
    "/members/m1/wallet": () => ({ points: { balance: 100 }, can: { redeem: true, sellGiftCard: true } }),
    "/members/m1/stamps": (q) => (q.method === "POST" ? { stamps: 3, eventId: "e1", undoUntil: new Date(Date.now() + 600_000).toISOString() } : { items: [{ cardId: "c1", stamps: 2, slots: 10 }] }),
    "/members/m1": () => ({ profile: { id: "m1", name: "ก" }, stats: { points: 100 } }),
    "/stamps/cards": () => ({ items: [{ id: "c1", name: "กาแฟ", slots: 10 }] }),
    "/points/quote-earn": () => ({ points: 5, base: { satang: 50000, points: 5 }, breakdown: [], satangPerPoint: 10000 }),
    "/rewards": () => ({ items: [{ id: "w1", name: "แก้ว", pointsCost: 10 }] }),
  };
  const OWN = { t1: "sm1", t2: "sm2" };
  const redeem = (h: Any) => press(h, "member.detail.redeem", "member.redeem.item.w1", "member.redeem.submit");
  const stamp = (h: Any) => press(h, "member.detail.stamp", "member.stamp.submit");
  const earn = async (h: Any) => {
    await press(h, "member.detail.earn");
    h.btn("member.earn.amount").props.onChangeText("500");
    await h.settle();
    await new Promise((r) => setTimeout(r, 380)); // หน่วงของการขอจำนวนแต้มล่วงหน้า
    await h.settle();
    await press(h, "member.earn.submit");
  };
  const to = async (h: Any, t: string) => ((W.tenant = t), await h.settle(), await h.settle());
  for (const [id, n, mid] of [["9.1", "", []], ["9.2", " (มีหน้าแรกคั่น)", [["index", {}]]]] as [string, string, [string, Any][]][]) await part(async () => {
    shop({ own: OWN }, GIFT);
    const h = stacked(["index", { sys: "sm1" }], ["giftcard", { sys: "sm1" }]);
    await h.settle();
    await sell(h);
    const pin = pinOf(h, "member.sell.pin");
    await to(h, "t2");
    for (const [name, params] of mid) await h.push(name, params);
    await h.push("[customerId]", { customerId: "m5" }); // จากแชทลูกค้าของร้านสอง
    const over = [h.at(), pinOf(h, "member.sell.pin")];
    await to(h, "t1");
    if (mid.length) (W.act({ type: "GO_BACK" }), await h.settle());
    chk(id, `PIN ของร้านหนึ่งซ่อนอยู่ใต้จอสมาชิกของร้านสอง${n} → กลับร้านหนึ่ง: ถอยเฉพาะจอของร้านสอง PIN ยังแสดง`, pin === "4321" && over[1] === null && h.at() === "index > giftcard" && pinOf(h, "member.sell.pin") === "4321", { pin, over, now: h.at(), pinNow: pinOf(h, "member.sell.pin") });
  });
  await part(async () => {
    shop({ own: OWN }, CARD);
    const h = stacked(["index", { sys: "sm1" }], ["[customerId]", { sys: "sm1", customerId: "m1" }]);
    await h.settle();
    await stamp(h);
    const undo = h.btn("member.detail.toast")?.props.action;
    await to(h, "t2");
    const kept = h.shows("member.keep.back");
    await h.push("[customerId]", { customerId: "m5" });
    await to(h, "t1");
    chk("9.3", "แถบ ย้อนกลับ ของร้านหนึ่งอยู่ใต้จอของร้านสอง → กลับร้านหนึ่ง: แถบยังอยู่", !!undo && kept && h.at() === "index > [customerId]" && h.shows("member.detail.toast") && h.btn("member.detail.toast").props.action === undo, { undo, kept, at: h.at() });
  });
  await part(async () => {
    shop({ own: OWN }, CARD);
    const h = stacked(["index", { sys: "sm1" }], ["[customerId]", { sys: "sm1", customerId: "m1" }], ["giftcard", { sys: "sm1", customerId: "m1" }]);
    await h.settle();
    await to(h, "t2");
    const many = h.at();
    shop({ own: OWN }, CARD);
    const one = stacked(["[customerId]", { customerId: "m1" }]);
    await one.settle();
    await to(one, "t2");
    chk("9.4", "จอของร้านเดิมซ้อนกันหลายจอไม่มีงานค้าง: ถอยทีละจอจนถึงหน้าแรก · จอเดียวในกอง = แทนที่ด้วยหน้าแรก", many === "index" && one.at() === "index", { many, one: one.at() });
  });

  // ═══ 10 สมาชิกรายคนไม่มี ?sys= (จากแชทลูกค้า) ═══
  const JOBS: [string, string, (h: Any) => Promise<void>, string, string][] = [["แลกรางวัล", "redeem", redeem, "member.redeem.recheck", "member.detail.redeem"], ["ให้แต้ม", "earn", earn, "member.earn.recheck", "member.detail.earn"], ["ประทับตรา", "stamp", stamp, "member.stamp.recheck", "member.detail.stamp"]];
  await part(async () => {
    shop({ params: { customerId: "m1" }, own: OWN }, CARD);
    const h = mount(Full.Detail);
    await h.settle();
    await redeem(h);
    const before = pinOf(h, "member.redeem.code");
    await to(h, "t2");
    const mid = pinOf(h, "member.redeem.code");
    await to(h, "t1");
    const recent = Object.keys(W.store).filter((k) => k.startsWith("lekha_member_recent_"));
    chk("10.1", "รหัสรับของแสดงอยู่ → สลับร้านไปกลับ: ซ่อนแล้วกลับมาเหมือนเดิม", before === "R-9" && mid === null && pinOf(h, "member.redeem.code") === "R-9" && W.nav.length === 0, { before, mid, now: pinOf(h, "member.redeem.code") });
    chk("10.2", "เปิดล่าสุด บันทึกใต้ร้านเดิม+ระบบเดิมเท่านั้น แม้โหลดระหว่าง/หลังสลับร้าน", same(recent, ["lekha_member_recent_u1_t1_sm1"]) && W.store[recent[0]!] === '["m1"]', W.store);
  });
  for (const [k, [n, , doit, box]] of JOBS.entries()) for (const early of [false, true]) await part(async () => {
    const s = shop({ params: { customerId: "m1" }, own: OWN, wait: true }, CARD);
    const h = mount(Full.Detail);
    await h.settle();
    await doit(h);
    await to(h, "t2");
    if (early) await to(h, "t1");
    s.open();
    await h.settle();
    await to(h, "t1");
    const shown = h.shows(box);
    const result = k === 0 ? pinOf(h, "member.redeem.code") : h.btn("member.detail.toast")?.props.text;
    if (shown) await press(h, box);
    const keys = new Set(s.wrote).size;
    chk(`10.${3 + k * 2 + (early ? 1 : 0)}`, `${n}ค้างส่ง → สลับร้าน → ${early ? "กลับก่อนคำตอบมา: ผลขึ้นจอ" : "คำตอบมาตอนอยู่ร้านอื่น → กลับมา: กล่องตรวจอีกครั้งยังอยู่ รหัสเดิม"}`, keys === 1 && (early ? !shown && !!result && s.wrote.length === 1 : shown && !result && s.wrote.length === 2), { shown, result, wrote: s.wrote });
  });

  // ═══ 11 แผงสมาชิกบนแท็บเล็ต ═══
  for (const [k, [n, , doit, box, open]] of JOBS.entries()) await part(async () => {
    const s = shop({ params: { sys: "sm1", pick: "m1" }, wide: true, own: OWN, wait: true }, CARD);
    const h = mount(Full.Index);
    await h.settle();
    await doit(h);
    await to(h, "t2");
    await to(h, "t1");
    s.open();
    await h.settle();
    await press(h, open);
    const shown = h.shows(box);
    if (shown) await press(h, box);
    chk(`11.${k + 1}`, `${n}ค้างส่งในแผง → สลับร้านไปกลับ → คำตอบมา: เปิดแผ่นอีกครั้งเห็นกล่องตรวจอีกครั้ง รหัสเดิม แล้วรู้ผล`, shown && s.wrote.length === 2 && s.wrote[0] === s.wrote[1] && !h.shows(box), { shown, after: h.shows(box), wrote: s.wrote });
  });

  // ═══ 12 แถบแจ้งผลธรรมดาไม่ใช่งานค้าง · จอบัตรใช้ ?sys= ═══
  await part(async () => {
    shop({ params: { sys: "sm1", customerId: "m1" }, own: OWN }, CARD);
    const h = mount(Full.Detail);
    await h.settle();
    await earn(h);
    const toast = h.btn("member.detail.toast")?.props;
    await to(h, "t2");
    chk("12.1", "ให้แต้มเสร็จ แถบแจ้งผลยังแสดง → สลับร้าน: ไม่บอกว่างานค้าง ถอยออกตามปกติ", !!toast?.text && !toast.action && !h.btn("member.keep.back") && same(W.nav, [["pop"]]), { toast: toast?.text, nav: W.nav });
  });
  await part(async () => {
    const s = shop({ params: { sys: "sm7" }, own: OWN }, { "/giftcards/GC-12345678/balance": () => ({ numberMasked: "GC-****5678", balanceSatang: 100, status: "ACTIVE", reloadable: true }), "/giftcards/GC-12345678/reload": () => ({ balanceAfter: 50100 }), ...GIFT });
    const h = mount(Gift);
    await h.settle();
    h.btn("member.gift.number").props.onChangeText("12345678");
    await h.settle();
    await press(h, "member.gift.check", "member.gift.reload");
    h.btn("member.reload.amount").props.onChangeText("500");
    await h.settle();
    await press(h, "member.reload.next");
    await to(h, "t2");
    const work = h.shows("member.keep.back");
    await to(h, "t1");
    await press(h, "member.reload.submit");
    const toast = !!h.btn("member.gift.toast");
    await to(h, "t2");
    chk("12.2", "บัตรของขวัญ: แผ่นเติมเงินเปิดอยู่ = งานค้าง · เติมเสร็จเหลือแถบแจ้งผล = ไม่ใช่งานค้าง", work && toast && !h.btn("member.keep.back") && same(W.nav, [["pop"]]), { work, toast, nav: W.nav });
    chk("12.3", "บัตรของขวัญ: ทุกคำขอใช้ระบบใน ?sys= (ไม่ใช่ใบแรกของร้าน)", s.asked.length > 0 && s.asked.every((x) => x === "sm7"), s.asked);
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, String((e as Error)?.stack ?? e));
}
const fail = cks.filter((c) => !c.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "qc-member-entry", total: cks.length, pass: cks.length - fail.length, fail: fail.length, failed: fail.map((c) => c.id) })}`);
process.exit(fail.length ? 1 : 0);
