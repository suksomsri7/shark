// โค้ดเซิร์ฟเวอร์จริงของปฏิทิน/ไทม์ไลน์ บนฐานจำลองในหน่วยความจำ — ใช้ทั้งข้อสอบ (kanban-k7d-logic.mjs) และตัวถ่ายภาพ (shoot-kanban-k4.mjs) ⇒ คำตอบจำลองไม่ใช่รูปที่เดาเอง
//   ของจริง: listBoardCalendar · listBoardTimeline · timelineWindow · listSystemCalendar · calendarMonthWindow · getCalendarEvents · updateCardFields · getCardDetail · resolveMirror · ตัวกรอง · สิทธิ์
//   ของแทน: prisma (ตารางในหน่วยความจำ) · ด่านบทบาทบอร์ด (globalThis.__role) · โมดูลข้างเคียง (ประวัติ แจ้งเตือน ไฟล์ ความเห็น) = ตัวว่าง
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

let DB = {};
/** ฐานที่คำขอต่อจากนี้ใช้ */
export const setDb = (db) => void (DB = db);
const OPS_W = { in: (x, v) => v.includes(x), not: (x, v) => x !== v, gte: (x, v) => x != null && x >= v, lte: (x, v) => x != null && x <= v, lt: (x, v) => x != null && x < v, gt: (x, v) => x != null && x > v };
const fits = (row, where = {}) => Object.entries(where).every(([k, v]) => {
  if (k === "AND") return v.every((w) => fits(row, w));
  if (k === "OR") return v.some((w) => fits(row, w));
  if (k === "members") return false;
  const x = row[k];
  if (v && typeof v === "object" && !(v instanceof Date)) return Object.entries(v).every(([o, y]) => OPS_W[o](x, y));
  return v === undefined || x === v;
});
const withInc = (name, r, include) => { const o = structuredClone(r); if (name === "kanbanCard") o.board = { name: "งานร้าน" }; if (include?.label) o.label = DB.kanbanLabel.find((l) => l.id === r.labelId); if (include?.service) o.service = { name: r.svc }; if (include?.employee) o.employee = { name: r.emp }; if (include?.roomType) o.roomType = { name: r.room }; return o; };
const table = (name) => ({
  findMany: async ({ where, include } = {}) => (DB[name] ?? []).filter((r) => fits(r, where)).map((r) => withInc(name, r, include)),
  findFirst: async ({ where } = {}) => { const r = (DB[name] ?? []).find((x) => fits(x, where)); return r ? { ...structuredClone(r), board: { name: "งานร้าน" } } : null; },
  update: async ({ where, data }) => { const r = DB[name].find((x) => fits(x, where)); Object.assign(r, structuredClone(data)); DB.writes.push([r.id, structuredClone(data)]); return structuredClone(r); },
  updateMany: async () => ({ count: 0 }), create: async () => ({}), groupBy: async () => [], count: async () => 0,
});
globalThis.__db = new Proxy({}, { get: (_, n) => (n === "$transaction" ? (fn) => fn(globalThis.__db) : table(n)) });
globalThis.__board = (id) => DB.kanbanBoard.find((b) => b.id === id && b.status === "ACTIVE");
globalThis.__card = (id) => DB.kanbanCard.find((c) => c.id === id);

export async function planServer({ server: SERVER, root: ROOT }) {
  process.env.SESSION_SECRET ??= "k7d-logic-test-only-not-a-secret-0000"; // รุ่นถัดไปคิดเลขรุ่นของการ์ดจากค่านี้ (ค่าทดสอบ)
  const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
  const dir = mkdtempSync(join(tmpdir(), "k7d-"));
  const REAL = ["calendar", "timeline", "system-calendar", "filters", "access", "mirror", "cards", "people", "limits"].map((f) => `lib/modules/kanban/${f}`).concat("lib/modules/calendar/service", "lib/core/rbac", "lib/core/linear-text").map((f) => join(SERVER, "src", f));
  // โมดูลข้างเคียงที่ใบนี้ไม่ได้ตรวจ (บันทึกประวัติ แจ้งเตือน ไฟล์ ความเห็น …) = ตัวว่างที่เรียกได้ทุกชื่อ
  const any = new Proxy(function () {}, { get: (_, k) => (k === "then" || k === "toJSON" || k === Symbol.iterator ? undefined : any), apply: () => any, construct: () => any });
  globalThis.__any = any;
  const fake = (abs) => (abs.endsWith("kanban/db") || abs.endsWith("lib/core/db") ? "db" : abs.endsWith("kanban/members") ? "members" : null);
  const absOf = (path, at) => (path.startsWith("@/") ? join(SERVER, "src", path.slice(2)) : path.startsWith(".") ? resolve(at, path) : path);
  await build({
    stdin: { contents: ["calendar", "timeline", "system-calendar"].map((f) => `export * from "./${f}";`).join("\n") + '\nexport { updateCardFields, getCardDetail } from "./cards";', resolveDir: join(SERVER, "src/lib/modules/kanban"), loader: "ts" },
    bundle: true, format: "esm", platform: "node", outfile: join(dir, "server.mjs"), logLevel: "error",
    plugins: [{ name: "server", setup(b) {
      b.onResolve({ filter: /./ }, (a) => {
        if (a.kind === "entry-point" || a.path.startsWith("node:") || a.importer.includes("node_modules")) return null;
        const abs = absOf(a.path, a.resolveDir);
        if (fake(abs)) return { path: fake(abs), namespace: "fake" };
        return REAL.includes(abs) ? { path: abs + ".ts" } : { path: a.path, external: true }; // ที่เหลือเป็น import type (ถูกตัดทิ้ง)
      });
      b.onLoad({ filter: /\.ts$/, namespace: "file" }, (a) => ({
        loader: "ts",
        contents: readFileSync(a.path, "utf8").replace(/^import \{([^}]*)\} from "([^"]+)";/gm, (whole, names, path) => { const abs = absOf(path, dirname(a.path)); return path.startsWith("node:") || fake(abs) || REAL.includes(abs) ? whole : `const { ${names.split(",").map((x) => x.trim()).filter((x) => x && !x.startsWith("type ")).map((x) => x.replace(/ as /, ": ")).join(", ")} } = (globalThis as any).__any;`; }),
      }));
      b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({
        contents: a.path === "db"
          ? "export const prisma = globalThis.__db; export const tenantDb = () => globalThis.__db;"
          : `const role = () => globalThis.__role ?? "ADMIN"; const need = (r) => { const o = ["VIEWER", "EDITOR", "ADMIN"]; if (o.indexOf(role()) < o.indexOf(r)) throw Object.assign(new Error("ไม่มีสิทธิ์แก้การ์ดในบอร์ดนี้"), { status: 403 }); };
             export const assertBoardRole = async (_c, id, r) => { if (!globalThis.__board(id)) throw Object.assign(new Error("ไม่พบบอร์ดนี้"), { status: 404 }); need(r); return { board: { name: "งานร้าน" }, role: role() }; };
             export const assertCardRole = async (_c, id, r) => { const k = globalThis.__card(id); if (!k) throw Object.assign(new Error("ไม่พบการ์ดนี้"), { status: 404 }); need(r); return { boardId: k.boardId, role: role() }; };
             export const loadActor = async () => null; export const visibleCardTitles = async () => new Map(); export const assertBoardOpen = async () => {};`,
      }));
    } }],
  });
  const S = await import(pathToFileURL(join(dir, "server.mjs")).href);
  rmSync(dir, { recursive: true, force: true });
  return S;
}
