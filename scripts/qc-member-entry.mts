// QC — ทางเข้าจอสมาชิก native และทางถอย "เปิดแบบเว็บ" (MENT-1…2) · ไม่มีสิทธิ์ (3) · ร้านเดิม (4) · สแกนข้ามระบบ (5) · ?pick= เปลี่ยน (6) · ไม่ใช้ฐานข้อมูล ไม่ใช้เครือข่าย
// จอจริง (app/(app)/member/index.tsx · features/member/Home.tsx) + ของกลางจริง (openSystem.ts · native-systems.ts) + ชั้นเรียกคำสั่งจริง (features/member/api.ts · คำตอบของเซิร์ฟเวอร์จำลองที่ fetch) · React/RN = ตัวแทน ⇒ แตะปุ่มได้ อ่านปลายทางได้ แต่ไม่ได้ตรวจหน้าตา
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
const W: Any = (G.__W = { params: {}, wide: false, tenant: "t1", sys: { systemId: "sm1", loading: false, error: null }, asked: [], nav: [], slots: [], at: 0, fx: [], recent: [], shown: [], scan: null });
const any: Any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.toPrimitive || k === "toString" ? () => "#000" : k === "then" ? undefined : any), apply: () => any });
G.__any = any;
const STUB: Record<string, string> = {
  react: `const W=__W; const slot=(init)=>{const i=W.at++; if(!(i in W.slots)) W.slots[i]=init(); return i;};
    exports.useState=(x)=>{const i=slot(()=>typeof x==="function"?x():x); const own=W.slots; return [own[i],(v)=>{own[i]=typeof v==="function"?v(own[i]):v;}];};
    exports.useRef=(x)=>W.slots[slot(()=>({current:x}))];
    const moved=(a,b)=>!a||!b||a.length!==b.length||a.some((x,i)=>!Object.is(x,b[i]));
    // effect เข้าคิวไว้เฉย ๆ — ข้อที่ต้องใช้ผลของมันสั่งรันเองผ่าน mount()
    exports.useEffect=exports.useLayoutEffect=(f,d)=>{const s=W.slots[slot(()=>({}))]; if(moved(s.d,d)){s.d=d; W.fx.push(()=>{s.off?.(); s.off=f();});}};
    const memo=(f,d)=>{const s=W.slots[slot(()=>({}))]; if(moved(s.d,d)){s.d=d; s.v=f();} return s.v;}; exports.useMemo=memo; exports.useCallback=(f,d)=>memo(()=>f,d);`,
  "react/jsx-runtime": `exports.Fragment="F"; exports.jsx=exports.jsxs=(type,props,key)=>({type,props,key});`,
  "react-native": `module.exports=Object.create(new Proxy({StyleSheet:{create:(x)=>x,absoluteFill:{}}},{get:(t,k)=>t[k]??String(k)}));`,
  "react-native-reanimated": `module.exports={__esModule:true,default:{View:"AnimatedView"}};`,
  "expo-router": `const R={canGoBack:()=>false,...Object.fromEntries(["navigate","push","replace","back","dismissTo"].map((k)=>[k,(x)=>__W.nav.push([k,x])]))};
    exports.useLocalSearchParams=()=>__W.params; exports.useFocusEffect=(f)=>require("react").useEffect(f,[f]); exports.useRouter=()=>R; exports.Stack={Screen:"StackScreen"};`,
  "@/src/i18n": `exports.useT=()=>(k)=>k;`,
  "@/src/lib/auth-context": `exports.useAuth=()=>({activeTenantId:__W.tenant,user:{id:"u1"}});`,
  "@/src/components/member/sheetLayer": `exports.useHeldWide=()=>[__W.wide,()=>{}]; exports.useSheetSlot=()=>({}); exports.SheetLayer="SheetLayer";`,
  "@/src/components/member/SidePanel": `exports.SidePanel="SidePanel"; exports.listColumn=()=>({}); exports.useSidePanel=(first)=>{const [item,set]=require("react").useState(first); const [show]=require("react").useState(()=>(x)=>{__W.shown.push(x);set(x);}); return {item,open:!!item,area:900,show,close(){}};};`,
  "@/src/components/member/parts": `module.exports=Object.create(new Proxy({useUnitNudge:()=>({hot:false,nudge(){}})},{get:(t,k)=>t[k]??(k==="__esModule"?undefined:String(k))}));`,
  "@/src/lib/session": `exports.getToken=async()=>"tok"; exports.getTenantId=async()=>__W.tenant;`,
  "@/src/api/client": `class ApiError extends Error{constructor(s,c,d){super(c);this.status=s;this.code=c;this.detail=d;}} exports.ApiError=ApiError; exports.BASE_URL="http://qc.invalid";
    exports.api=async(p)=>{ if(p.endsWith("/member/scan")&&__W.scan) return {member:{id:__W.scan}}; if(p.endsWith("/secretary/systems")) return {items:[{code:"MEMBER",href:"/app/sys/sm1"}]}; throw new ApiError(404,"not_found"); };`,
  "./strings": `exports.useMbT=()=>(k)=>k; exports.mbTranslate=(_l,k)=>k;`,
  "./util": `exports.useMemberSystem=(s)=>(__W.asked.push(s),{...__W.sys,reload(){}}); exports.recentScope=()=>""; exports.loadRecent=async()=>__W.recent; exports.tierLine=()=>"";
    exports.useUnits=()=>({items:[],unitId:null,blocked:false,needPick:false,reload(){}}); exports.useWhen=()=>()=>""; exports.fmtNum=String;`,
};
for (const k of ["strings", "util"]) STUB[`@/src/features/member/${k}`] = STUB[`./${k}`]!;
STUB["@/src/i18n"] += ' exports.getLang=()=>"th";';
const REAL: Record<string, string> = {
  "./api": "src/features/member/api.ts",
  "@/src/features/member/api": "src/features/member/api.ts",
  "@/src/features/member/shop": "src/features/member/shop.tsx",
  "@/src/features/member/Home": "src/features/member/Home.tsx",
  "@/src/components/secretary/openSystem": "src/components/secretary/openSystem.ts",
  "@/src/lib/native-systems": "src/lib/native-systems.ts",
};
const out = await build({
  stdin: { contents: 'export { default as Index } from "./app/(app)/member/index.tsx"; export { MemberHome } from "@/src/features/member/Home"; export { default as Detail } from "./app/(app)/member/[customerId].tsx"; export { default as New } from "./app/(app)/member/new.tsx"; export { default as Gift } from "./app/(app)/member/giftcard.tsx"; export { default as Fulfil } from "./app/(app)/member/fulfil.tsx";', resolveDir: APP, loader: "ts" },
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
const { Index, MemberHome, Detail, New, Gift, Fulfil } = mod.exports;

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
  const paint = (e: Any, path: string, seen: Set<string>): Any[] => {
    if (e == null || typeof e !== "object") return [];
    if (Array.isArray(e)) return e.flatMap((x, i) => paint(x, `${path}.${x?.key ?? i}`, seen));
    if (typeof e.type === "function") {
      const at = `${path}/${e.type.name}:${e.key ?? ""}`;
      seen.add(at);
      if (!live.has(at)) live.set(at, []);
      Object.assign(W, { slots: live.get(at), at: 0 });
      return paint(e.type(e.props), at, seen);
    }
    return [e, ...Object.entries(e.props ?? {}).flatMap(([k, v]: [string, Any]) => (v && typeof v === "object" && (Array.isArray(v) || "type" in v) ? paint(v, `${path}/${String(e.type)}.${k}`, seen) : []))];
  };
  const see = (): Any[] => {
    const seen = new Set<string>();
    const out2 = paint({ type: C, props }, "", seen);
    for (const k of [...live.keys()]) if (!seen.has(k)) live.delete(k);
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
  return { see, settle, btn, has: (...ids: string[]) => ids.map((id) => !!btn(id)) };
};
/** เซิร์ฟเวอร์จำลอง: ตารางของ path → สถานะ/ข้อมูล · จำทุกคำขอที่ยิง */
const calls: string[] = [];
let answer: (path: string) => [number, Any?] = () => [200];
G.fetch = async (url: string) => {
  const u = new URL(url);
  const path = u.pathname.replace("/api/mobile/v1/member", "") + u.search;
  calls.push(path);
  const [status, data] = answer(path);
  return new Response(JSON.stringify(status === 200 ? { data: data ?? { items: [] } } : { error: { code: "scope_missing", message_th: "x" } }), { status });
};
const world = (o: Any = {}) => {
  Object.assign(W, { params: {}, wide: false, tenant: "t1", sys: { systemId: "sm1", loading: false, error: null }, nav: [], fx: [], recent: [], shown: [], scan: null, ...o });
  calls.length = 0;
  answer = () => [200];
};
const homeProps = (o: Any = {}) => ({ onOpen: (id: string, s2: string) => W.nav.push(["open", id, s2]), onNew() {}, onFulfil() {}, onGift() {}, ...o });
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
  {
    const h = await guest((p) => p.startsWith("/rewards/"));
    chk("3.4", "มีสิทธิ์สมาชิกแต่ไม่มีสิทธิ์รายการแลก: ใช้จอได้ตามเดิม (แถวรายการแลกซ่อน)", same(h.has(...TOOLS, "member.home.empty", "member.home.load-error", "member.home.nothing"), [true, true, true, true, false, false]), h.has(...TOOLS));
    await guest(() => false);
    chk("3.5", "มีสิทธิ์ครบ: ไม่มีคำขอเพิ่มตอนเปิดจอ (รายการแลกครั้งเดียว)", calls.length === 1 && calls[0]!.startsWith("/rewards/redemptions"), calls);
    const down = await guest((p) => p.startsWith("/units/") || p.startsWith("/rewards/"), {}, 500);
    chk("3.6", "เซิร์ฟเวอร์ล่ม (ไม่ใช่ปฏิเสธ): ไม่บอกว่าไม่มีสิทธิ์", same(down.has(...TOOLS, "member.home.load-error"), [true, true, true, false]));
    const back = await guest(() => true);
    answer = () => [200];
    back.see().find((x) => x.props?.refreshControl)!.props.refreshControl.props.onRefresh();
    await back.settle();
    chk("3.7", "ได้สิทธิ์แล้วดึงลงรีเฟรช: จอกลับมาใช้ได้", same(back.has(...TOOLS, "member.home.load-error"), [true, true, true, false]));
  }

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
    chk(id, `${n}: รอรู้ร้านก่อนวาด · สลับร้าน = ถอดจอ ถอยไปหน้าแรกสมาชิกครั้งเดียว ไม่ยิงคำขอด้วยร้านใหม่`, same(cold, [false, 0]) && same(on, [true, 0]) && !h.has(shown)[0] && same(W.nav, [["dismissTo", "/member"]]) && calls.length === 0, { cold, on, still: h.has(shown)[0], nav: W.nav, calls });
  }
  {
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
  }

  // ═══ 5 ร้านที่มีระบบสมาชิกหลายใบ: สแกนได้คนของใบแรก ═══
  const scan = async (here: () => [number, Any?]) => {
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
  chk("5.1", "บัตรเป็นของระบบใบอื่น: ไม่เปิดจอสมาชิก · บอกว่าระบบนี้ยังสแกนไม่ได้", other.nav.length === 0 && other.msg === "scanOtherSys", other);
  const mine = await scan(() => [200, { items: [{ id: "m7", name: "ข" }] }]);
  const unsure = await scan(() => [500]);
  chk("5.2", "บัตรของระบบนี้ (หรือถามระบบไม่สำเร็จ): เปิดสมาชิกตามเดิม", [mine, unsure].every((x) => same(x.nav, [["open", "m7", "sm2"]]) && !x.msg), { mine, unsure });

  // ═══ 6 ?pick= เปลี่ยนขณะ ?sys= เดิม (แท็บเล็ต) ═══
  {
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
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, String((e as Error)?.stack ?? e));
}
const fail = cks.filter((c) => !c.ok);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "qc-member-entry", total: cks.length, pass: cks.length - fail.length, fail: fail.length, failed: fail.map((c) => c.id) })}`);
process.exit(fail.length ? 1 : 0);
