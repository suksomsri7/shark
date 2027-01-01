// mobile-module.mts — โหลดไฟล์ของแอปมือถือ (apps/mobile) มารันในข้อสอบของเซิร์ฟเวอร์ (HRAPI-FINAL-FIX L1 L2)
//   มัดด้วย esbuild ตัวที่มากับ tsx: ไฟล์ในแอปที่อยู่ใน `real` = ของจริง · react-native / expo / ตัวเรียก API = ตัวแทนว่าง (ฟังก์ชันล้วนที่ทดสอบไม่เรียกใช้ · ชื่อที่ import แบบระบุชื่อก็เป็นฟังก์ชันว่าง เรียกตอนโหลดโมดูลได้)
import { createRequire } from "node:module";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const APP = resolve("apps/mobile");
export async function mobileModule<T>(file: string, real: readonly RegExp[]): Promise<T> {
  const here = createRequire(resolve("package.json"));
  const esbuild = createRequire(here.resolve("tsx"))("esbuild") as { build: (o: unknown) => Promise<{ outputFiles: { text: string }[] }> };
  const plugin = {
    name: "app",
    setup(b: { onResolve: (f: unknown, g: (a: { path: string; importer: string }) => unknown) => void; onLoad: (f: unknown, g: () => unknown) => void }) {
      b.onResolve({ filter: /.*/ }, (a) => {
        if (!a.importer) return undefined;
        const base = a.path.startsWith("@/") ? join(APP, a.path.slice(2)) : a.path.startsWith(".") ? resolve(dirname(a.importer), a.path) : null;
        const hit = base ? [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((p) => /\.tsx?$/.test(p) && existsSync(p)) : undefined;
        return hit && real.some((r) => r.test(hit.slice(APP.length + 1))) ? { path: hit } : { path: a.path, namespace: "stub" };
      });
      b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "const f = function () { return f; }; const p = new Proxy(f, { get: (_t, k) => (k === '__esModule' ? false : f), getPrototypeOf: () => p }); module.exports = p;", loader: "js" }));
    },
  };
  const out = await esbuild.build({ entryPoints: [join(APP, file)], bundle: true, write: false, format: "cjs", platform: "node", logLevel: "silent", plugins: [plugin], jsx: "automatic" });
  const mod = { exports: {} as unknown };
  new Function("module", "exports", "require", out.outputFiles[0]!.text)(mod, mod.exports, here);
  return mod.exports as T;
}
