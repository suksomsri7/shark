// รัน hook ของจอด้วย React จริง (react + react-dom ที่ติดตั้งอยู่แล้วใน apps/mobile) โดยไม่มีเบราว์เซอร์ — ใช้ใน kanban-k7b-logic.mjs · kanban-k7c-logic.mjs
//   hook ถูก bundle จากไฟล์จริงใน SRC (K5_SRC = สำเนาที่ใส่บั๊กจงใจ) · ตัวแทนมีแค่ของที่ไม่ใช่ React: ภาษา · คนที่ล็อกอิน · การโฟกัสของ expo-router
//   host.focus(true/false) = จอนี้อยู่ข้างหน้า/ถูกจออื่นทับ · mount(hook, args) → { renders, value, unmount }
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** รอ ms แล้วให้คิวงานของ React เดินต่ออีกหลายรอบ (เครื่องช้า: ตัวจับเวลาครบก่อน React วาดเสร็จ) */
/** ตัวคูณเวลารอ — ข้อสอบที่ไล่หลายร้อยกรณีลดลงได้ เพราะรอด้วย "ไม่มีคำขอค้าง" ไม่ใช่เวลา */
export const pace = { scale: 1 };
export const settle = async (ms = 30) => {
  await new Promise((ok) => setTimeout(ok, ms * pace.scale));
  for (let i = 0; i < 40; i++) await new Promise((ok) => setImmediate(ok));
};

/** ขนาดจอ = globalThis.__win (ปริยาย 390×844) · globalThis.__anim = true ⇒ สไตล์ที่ขยับได้คืนค่าจริงตามค่าร่วมตอนวาด · `__live()` = ค่าขณะเรียก (K7j) */
/** `auth` = ตัวแทนของคนที่ล็อกอิน (ไม่ส่ง = ผู้ใช้ u เจ้าของร้าน) */
/** ชิ้นจอจริง (K7g R1): `screens` = ไฟล์ .tsx (ใน SRC หรือ "app:<ทางใต้ app/(app)/kanban>") ⇒ เรนเดอร์ด้วย React จริง มี state/effect จริง แล้วแตะผ่าน host.screen
 *  ของแทนมีแค่ชิ้นของ React Native และของกลาง (@/src/components · ธีม): ทุกชิ้นจด props ล่าสุดไว้ ไม่มี DOM · `up` = ชิ้นที่ครอบอยู่ (ไล่ตำแหน่งได้) · `anim` = เป็นชิ้นของ Animated (สไตล์ที่ขยับได้มีผลจริง) */
const UI = `import { useRef, useLayoutEffect, useContext, createContext, createElement, Fragment } from "react";
  const Up = (globalThis.__up ??= createContext(null));
  const S = (globalThis.__screen ??= { nodes: new Set(), scrolls: [] });
  const words = (c) => (c == null || typeof c === "boolean" ? "" : Array.isArray(c) ? c.map(words).join("") : typeof c === "object" ? words(c.props?.children) : String(c));
  const make = (type, anim = false) => (props) => {
    const n = useRef(null); n.current ??= { type, anim }; n.current.up = useContext(Up); n.current.props = props; n.current.text = type === "Text" ? words(props.children) : "";
    useLayoutEffect(() => { const me = n.current; S.nodes.add(me); return () => void S.nodes.delete(me); }, []);
    useLayoutEffect(() => { if (props.ref && typeof props.ref === "object") props.ref.current = { focus() {}, scrollTo: (o) => S.scrolls.push(o), scrollToEnd: () => S.scrolls.push("end") }; });
    return type === "Text" ? null : createElement(Up.Provider, { value: n.current }, props.children);
  };`;
const RN = `${UI} export const View = make("View"), Pressable = make("Pressable"), ScrollView = make("ScrollView"), Image = make("Image"), ActivityIndicator = () => null, RefreshControl = () => null;
  const Flat = make("FlatList"); export const FlatList = (p) => createElement(Flat, p, p.ListHeaderComponent, p.data?.length ? p.data.map((item, index) => createElement(Fragment, { key: p.keyExtractor ? p.keyExtractor(item, index) : index }, p.renderItem({ item, index }))) : p.ListEmptyComponent, p.ListFooterComponent);
  const off = () => ({ remove() {} }); export const AppState = { addEventListener: off }, BackHandler = { addEventListener: off }, Keyboard = { dismiss() {}, addListener: off }, Platform = { OS: "android", select: (x) => x.android ?? x.default }, AccessibilityInfo = { announceForAccessibility() {} }, Linking = { openURL: async () => {}, openSettings: async () => {} };
  export const StyleSheet = { create: (x) => x, absoluteFill: {}, hairlineWidth: 1, flatten: (x) => Object.assign({}, ...[x].flat(9).filter((y) => y && typeof y === "object")) }; export const useWindowDimensions = () => globalThis.__win ?? { width: 390, height: 844 };`;
const COMMON = {
  "@/src/components/ui/text": `${UI} export const Text = make("Text"), TextInput = make("TextInput");`,
  "@/src/components/ui/page": "export const useWideScreen = () => globalThis.__wide === true; export const PAGE_MAX_WIDTH = 1100;",
  "@/src/components/airy": `${UI} export const Icon = () => null, Loading = make("Loading"), AiryScreen = make("AiryScreen");`,
  "@/src/components/lekaa/core": `${UI} export const KeyboardFrame = make("KeyboardFrame"), useLekaaSuppress = () => {}, useLekaaFabHidden = () => {};`,
  "@/src/components/secretary/SettingRow": `${UI} export const Toggle = make("Toggle");`,
  "@/src/components/ui/rail": "export const RAIL_W = 72;",
  // K7h: จอบอร์ด/รายการ/ภาพรวมทั้งจอ (แผงข้างของแท็บเล็ต)
  "react-native-reanimated": `${UI} const A = { View: make("View", true), ScrollView: make("ScrollView", true) }; export default A; export const useSharedValue = (v) => useRef({ value: v }).current, useAnimatedStyle = (f) => (globalThis.__anim ? { ...f(), __live: f } : {}), withTiming = (v, _o, done) => (done && setTimeout(() => done(true), 0), v);`,
  "react-native-worklets": "export const scheduleOnRN = (f, ...a) => f(...a);",
  "react-native-safe-area-context": "export const useSafeAreaInsets = () => ({ top: 0, bottom: 0, left: 0, right: 0 });",
};
/** ของกลางที่ไม่ได้ระบุ: ชื่อไหนก็ได้ = ค่าที่เรียก/อ่านต่อได้เรื่อย ๆ เป็นสตริงว่างเมื่อแปลง */
const ANY = "const any = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive || k === 'toString' ? () => '#000' : k === 'then' || k === '$$typeof' ? undefined : any), apply: () => any }); module.exports = Object.create(new Proxy({}, { get: (_, k) => (k === '__esModule' ? true : k === 'useTheme' ? () => ({ c: any }) : any) }));";
/** `swap` = {ชื่อไฟล์ใน src: โค้ดแทน} — ชิ้นที่ไม่มีทางวาดนอกเครื่อง (กระดานลาก) */
/** `openWeb` = ใช้ `useOpenAsWeb` ตัวจริงของฐาน (K7i: พาธที่เปิดต้องเป็นของจริง) · เพื่อนข้าง ๆ ในโฟลเดอร์เดียวกันยังเป็นของแทน */
/** `shell` = ระยะโครงจอตัวจริง (@/src/components/ui/shell) ⇒ วัดความกว้างพื้นที่เนื้อหาของจอจริงได้ (K7j R1) */
export async function reactHost({ build, src, mobile, app = join(mobile, "app/(app)/kanban"), files, auth, screens = [], swap = {}, openWeb = false, shell = false }) {
  const need = createRequire(join(mobile, "package.json"));
  const STUB = {
    "expo-router": `import { useEffect, useSyncExternalStore } from "react";
      const F = (globalThis.__focus ??= { on: true, subs: new Set() });
      export const useIsFocused = () => useSyncExternalStore((f) => (F.subs.add(f), () => F.subs.delete(f)), () => F.on);
      export const useFocusEffect = (fn) => { const on = useIsFocused(); useEffect(() => (on ? fn() : undefined), [on, fn]); };
      const R = (globalThis.__router ??= {}); export const useRouter = () => R; export const Stack = { Screen: () => null }; export const useLocalSearchParams = () => globalThis.__params ?? {};`,
    "react-native": "export const AppState = { addEventListener: () => ({ remove() {} }) }; export const Keyboard = { dismiss() {} }; export const Platform = { OS: 'ios' };",
    "@/src/i18n": "export const useLang = () => globalThis.__lang ?? 'th'; export const getLang = () => globalThis.__lang ?? 'th'; export const useT = () => (k) => (k === 'sys.openWeb' ? (globalThis.__lang === 'en' ? 'Open web version' : 'เปิดแบบเว็บ') : k);",
    "@/src/lib/session": "export const getToken = async () => globalThis.__token ?? 'tok';",
    "@/src/lib/auth-context": auth ?? "const A = { user: { id: 'u' }, tenants: [{ tenantId: 't', role: 'OWNER' }] }; export const useAuth = () => A;",
    "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async (p) => { (globalThis.__apiAsked ??= []).push(p); return globalThis.__api ?? { items: [] }; };",
    // ตัวเลือกของเครื่อง: คำตอบ = globalThis.__pick(ชื่อคำสั่ง, ตัวเลือก)
    "expo-image-picker": "const f = (n) => async (o) => globalThis.__pick(n, o); export const requestCameraPermissionsAsync = f('permCamera'), requestMediaLibraryPermissionsAsync = f('permLibrary'), launchCameraAsync = f('camera'), launchImageLibraryAsync = f('library'); export const UIImagePickerPreferredAssetRepresentationMode = { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' };",
    "expo-document-picker": "export const getDocumentAsync = async (o) => globalThis.__pick('document', o);",
    "expo-secure-store": "export const getItemAsync = async () => null; export const setItemAsync = async () => {}; export const deleteItemAsync = async () => {};",
  };
  if (screens.length) Object.assign(STUB, COMMON, { "react-native": RN });
  const at = (f) => (f.startsWith("app:") ? join(app, f.slice(4)) : `./${f}`);
  const dir = mkdtempSync(join(tmpdir(), "kreact-"));
  await build({
    stdin: { contents: [...files.map((f) => `export * from "./${f}.ts";`), ...screens.map((f, i) => (f.startsWith("app:") ? `export { default as Screen${i} } from ${JSON.stringify(at(f))};` : `export * from "${at(f)}";`)), 'export { createElement } from "react"; export { createRoot } from "react-dom/client";'].join("\n"), resolveDir: src, loader: "ts" },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", outfile: join(dir, "r.cjs"), logLevel: "error", define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "host", setup(b) {
      if (openWeb) {
        const real = join(mobile, "src/components/secretary/openSystem.ts");
        b.onResolve({ filter: /secretary\/openSystem$/ }, () => ({ path: real }));
        b.onResolve({ filter: /^\.\// }, (a) => (a.importer === real ? { path: a.path, namespace: "any" } : null));
      }
      if (shell) b.onResolve({ filter: /^@\/src\/components\/ui\/shell$/ }, () => ({ path: join(mobile, "src/components/ui/shell.ts") }));
      b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path], resolveDir: mobile }));
      b.onResolve({ filter: /^(@\/src\/features\/kanban|\.)\// }, (a) => (a.path.split("/").pop() in swap ? { path: a.path.split("/").pop(), namespace: "swap" } : null));
      b.onLoad({ filter: /.*/, namespace: "swap" }, (a) => ({ contents: `${UI}\n${swap[a.path]}`, resolveDir: mobile }));
      b.onResolve({ filter: /^react(-dom)?($|\/)/ }, (a) => (a.importer.includes("node_modules") ? null : { path: need.resolve(a.path) }));
      b.onResolve({ filter: /^@\/src\/features\/kanban\// }, (a) => { const f = join(src, a.path.split("/").pop()); return { path: existsSync(`${f}.ts`) ? `${f}.ts` : `${f}.tsx` }; });
      if (screens.length) b.onResolve({ filter: /^(@\/src\/(components|theme)\/|expo-|react-native-)/ }, (a) => ({ path: a.path, namespace: "any" }));
      b.onLoad({ filter: /.*/, namespace: "any" }, () => ({ contents: ANY }));
      b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(mobile, a.path.slice(2) + ".ts") }));
    } }],
  });
  // react-dom ต้องการแค่กล่องเปล่า: hook คืน null จึงไม่มีการสร้างชิ้น DOM เลย
  globalThis.window ??= {};
  globalThis.window.HTMLIFrameElement ??= class {};
  const on = { addEventListener() {}, removeEventListener() {} };
  const document = { nodeType: 9, activeElement: null, defaultView: globalThis.window, ...on };
  document.ownerDocument = null;
  const M = need(join(dir, "r.cjs"));
  rmSync(dir, { recursive: true, force: true });
  const F = (globalThis.__focus ??= { on: true, subs: new Set() });
  const S = (globalThis.__screen ??= { nodes: new Set(), scrolls: [] });
  const get = (id) => [...S.nodes].filter((n) => n.props.testID === id).at(-1) ?? null;
  const need1 = (id) => { const n = get(id); if (!n) throw new Error(`ไม่มี ${id} บนจอ`); return n; };
  return {
    M,
    screen: {
      get,
      has: (id) => !!get(id),
      /** กดค้าง */
      hold: async (id) => { need1(id).props.onLongPress({ nativeEvent: { pageY: 0 } }); await settle(20); },
      /** ข้อความทั้งหมดบนจอ */
      text: () => [...S.nodes].filter((n) => n.type === "Text").map((n) => n.text).join("\n"),
      ids: (re) => [...S.nodes].map((n) => n.props.testID).filter((x) => x && re.test(x)),
      scrolls: S.scrolls,
      tap: async (id) => { const n = need1(id); const f = n.type === "Toggle" ? () => n.props.onChange(!n.props.value) : n.props.onPress; if (!f || n.props.disabled) throw new Error(`แตะ ${id} ไม่ได้`); f(); await settle(20); },
      type: async (id, x) => { need1(id).props.onChangeText(x); await settle(10); },
      value: (id) => need1(id).props.value,
    },
    /** เรนเดอร์ชิ้นจอจริง */
    async show(type, props = {}) {
      const box = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", textContent: "", ownerDocument: document, ...on };
      const r = { error: null }; const root = M.createRoot(box, { onUncaughtError: (e) => (r.error = e) });
      root.render(M.createElement(type, props)); await settle(60); if (r.error) throw r.error;
      r.unmount = async () => { root.unmount(); await settle(); };
      return r;
    },
    focus: async (x) => { F.on = x; F.subs.forEach((f) => f()); await settle(); },
    /** `cap` = วาดเกินนี้ = วนไม่หยุด โยนเพื่อไม่ให้ข้อสอบค้าง */
    async mount(hook, args, cap = 500) {
      const box = { nodeType: 1, tagName: "DIV", nodeName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", textContent: "", ownerDocument: document, ...on };
      const r = { renders: 0, value: null, error: null };
      const Probe = (p) => { if (++r.renders > cap) throw new Error("วาดไม่หยุด"); r.value = hook(p); return null; };
      const root = M.createRoot(box, { onUncaughtError: (e) => (r.error = e) });
      root.render(M.createElement(Probe, args));
      r.set = async (next) => { root.render(M.createElement(Probe, next)); await settle(); };
      r.unmount = async () => { root.unmount(); await settle(); };
      await settle();
      return r;
    },
  };
}
