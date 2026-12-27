// รัน hook ของจอด้วย React จริง (react + react-dom ที่ติดตั้งอยู่แล้วใน apps/mobile) โดยไม่มีเบราว์เซอร์ — ใช้ใน kanban-k7b-logic.mjs · kanban-k7c-logic.mjs
//   hook ถูก bundle จากไฟล์จริงใน SRC (K5_SRC = สำเนาที่ใส่บั๊กจงใจ) · ตัวแทนมีแค่ของที่ไม่ใช่ React: ภาษา · คนที่ล็อกอิน · การโฟกัสของ expo-router
//   host.focus(true/false) = จอนี้อยู่ข้างหน้า/ถูกจออื่นทับ · mount(hook, args) → { renders, value, unmount }
import { createRequire } from "node:module";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** รอ ms แล้วให้คิวงานของ React เดินต่ออีกหลายรอบ (เครื่องช้า: ตัวจับเวลาครบก่อน React วาดเสร็จ) */
export const settle = async (ms = 30) => {
  await new Promise((ok) => setTimeout(ok, ms));
  for (let i = 0; i < 40; i++) await new Promise((ok) => setImmediate(ok));
};

/** `auth` = ตัวแทนของคนที่ล็อกอิน (ไม่ส่ง = ผู้ใช้ u เจ้าของร้าน) */
export async function reactHost({ build, src, mobile, files, auth }) {
  const need = createRequire(join(mobile, "package.json"));
  const STUB = {
    "expo-router": `import { useEffect, useSyncExternalStore } from "react";
      const F = (globalThis.__focus ??= { on: true, subs: new Set() });
      export const useIsFocused = () => useSyncExternalStore((f) => (F.subs.add(f), () => F.subs.delete(f)), () => F.on);
      export const useFocusEffect = (fn) => { const on = useIsFocused(); useEffect(() => (on ? fn() : undefined), [on, fn]); };
      const R = {}; export const useRouter = () => R;`,
    "react-native": "export const AppState = { addEventListener: () => ({ remove() {} }) }; export const Keyboard = { dismiss() {} }; export const Platform = { OS: 'ios' };",
    "@/src/i18n": "export const useLang = () => 'th'; export const getLang = () => 'th';",
    "@/src/lib/session": "export const getToken = async () => globalThis.__token ?? 'tok';",
    "@/src/lib/auth-context": auth ?? "const A = { user: { id: 'u' }, tenants: [{ tenantId: 't', role: 'OWNER' }] }; export const useAuth = () => A;",
    "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async (p) => { (globalThis.__apiAsked ??= []).push(p); return globalThis.__api ?? { items: [] }; };",
    // ตัวเลือกของเครื่อง: คำตอบ = globalThis.__pick(ชื่อคำสั่ง, ตัวเลือก)
    "expo-image-picker": "const f = (n) => async (o) => globalThis.__pick(n, o); export const requestCameraPermissionsAsync = f('permCamera'), requestMediaLibraryPermissionsAsync = f('permLibrary'), launchCameraAsync = f('camera'), launchImageLibraryAsync = f('library'); export const UIImagePickerPreferredAssetRepresentationMode = { Automatic: 'automatic', Compatible: 'compatible', Current: 'current' };",
    "expo-document-picker": "export const getDocumentAsync = async (o) => globalThis.__pick('document', o);",
    "expo-secure-store": "export const getItemAsync = async () => null; export const setItemAsync = async () => {}; export const deleteItemAsync = async () => {};",
  };
  const dir = mkdtempSync(join(tmpdir(), "kreact-"));
  await build({
    stdin: { contents: [...files.map((f) => `export * from "./${f}.ts";`), 'export { createElement } from "react"; export { createRoot } from "react-dom/client";'].join("\n"), resolveDir: src, loader: "ts" },
    bundle: true, format: "cjs", platform: "node", outfile: join(dir, "r.cjs"), logLevel: "error", define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "host", setup(b) {
      b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
      b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path], resolveDir: mobile }));
      b.onResolve({ filter: /^react(-dom)?($|\/)/ }, (a) => (a.importer.includes("node_modules") ? null : { path: need.resolve(a.path) }));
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
  return {
    M,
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
