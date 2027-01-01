// ข้อสอบตรรกะของใบ K7c: ตัวสร้าง/แก้กฎอัตโนมัติ — ruleForm.ts · ruleFormStore.ts · ruleFormApi (api.ts) วิ่งกับโค้ดเซิร์ฟเวอร์จริง
// รัน (จากรากรีโป): pnpm exec tsx apps/mobile/qc/kanban-k7c-logic.mjs   → JSON_SUMMARY · exit 1 เมื่อมีข้อแดง
//   TSX_TSCONFIG_PATH=/root/projects/shark-native-kanban/tsconfig.json SERVER_ROOT=/root/projects/shark-native-kanban = ตรวจกับเซิร์ฟเวอร์รุ่นถัดไป · 🔴 ต้องมีทั้งสองตัว (ไม่มี TSX_TSCONFIG_PATH = `@/…` ของทะเบียนไปโหลดจาก worktree นี้ ผสมสองรุ่น) (ไม่ใส่ = production = worktree นี้) · K5_SRC=<สำเนา src/features/kanban ที่ใส่บั๊กจงใจ> (ต้องแดง)
//   🔴 คำตอบทุกตัวมาจากโค้ดเซิร์ฟเวอร์: automation.ts ตัวจริง (createRule · updateRule · listRules · dryRun · runAction) ถูก bundle ทั้งไฟล์ บนฐานจำลองในหน่วยความจำ
//      หน้าด่านก่อนถึง = สคีมาของคำสั่งในทะเบียนจริง · ข้อผิดพลาดผ่าน mapError ตัวจริง · แอปคุยผ่าน fetch ด้วย ruleFormApi ตัวเดียวกับจอ
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { reactHost, settle } from "./kanban-react-host.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../../..");
const SERVER = resolve(process.env.SERVER_ROOT ?? ROOT);
const SRC = resolve(process.env.K5_SRC ?? join(HERE, "../src/features/kanban"));
const { build } = createRequire(createRequire(join(ROOT, "package.json")).resolve("tsx/package.json"))("esbuild");
const dir = mkdtempSync(join(tmpdir(), "k7c-"));

// ───────── โค้ดแอป ─────────
const STUB = {
  react: "export const useCallback = (f) => f;",
  "@/src/i18n": "export const useLang = () => globalThis.__lang ?? 'th'; export const getLang = () => globalThis.__lang ?? 'th';",
  "@/src/lib/session": "export const getToken = async () => 'tok';",
  "@/src/api/client": "export class ApiError extends Error { constructor(s, c, d) { super(c); this.status = s; this.code = c; this.detail = d; } } export const BASE_URL = 'http://x'; export const api = async () => ({ items: [] });",
};
await build({
  stdin: { contents: ["ruleForm", "ruleFormStore", "gate", "strings", "net", "api"].map((f) => `export * from "./${f}.ts";`).join("\n"), resolveDir: SRC, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: join(dir, "app.mjs"), logLevel: "error",
  plugins: [{ name: "app", setup(b) {
    b.onResolve({ filter: /./ }, (a) => (a.path in STUB ? { path: a.path, namespace: "stub" } : null));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUB[a.path] }));
    b.onResolve({ filter: /^@\/src\// }, (a) => ({ path: join(HERE, "..", a.path.slice(2) + ".ts") }));
  } }],
});
// ───────── automation.ts ของเซิร์ฟเวอร์ทั้งไฟล์ — ของจริงทุกตัวที่เกี่ยวกับกฎ · โมดูลข้างเคียงที่เขียนการ์ดจริงเป็นตัวว่าง ─────────
const AUTO_FILE = join(SERVER, "src/lib/modules/kanban/automation.ts");
const REAL = ["lib/core/own-ai", "lib/automation/labels", "lib/core/mask-url", "lib/modules/kanban/webhook-mask", "lib/modules/kanban/limits", "lib/modules/kanban/access", "lib/modules/kanban/people"].map((f) => join(SERVER, "src", f));
const ANY = "const f = function () {}; const p = new Proxy(f, { get: (_, k) => (k === '__esModule' ? true : k === 'then' ? undefined : p), apply: () => p, construct: () => p }); module.exports = p;";
await build({
  entryPoints: [AUTO_FILE], bundle: true, format: "esm", platform: "node", outfile: join(dir, "server.mjs"), logLevel: "error",
  plugins: [{ name: "server", setup(b) {
    b.onLoad({ filter: /kanban\/automation\.ts$/ }, (a) => ({ contents: readFileSync(a.path, "utf8") + "\nexport { parseRuleInput, RuleInputSchema, ConditionSchema, ActionSchema, runAction };", loader: "ts" }));
    b.onResolve({ filter: /./ }, (a) => {
      if (a.kind === "entry-point") return null;
      if (a.path === "zod") return { path: createRequire(join(SERVER, "package.json")).resolve("zod") };
      if (a.importer.includes("node_modules")) return null;
      if (a.path.startsWith("node:")) return { path: a.path, external: true }; // ของ Node จริง (people.ts ใช้ node:async_hooks) ไม่ใช่ตัวว่าง
      const abs = a.path.startsWith("@/") ? join(SERVER, "src", a.path.slice(2)) : a.path.startsWith(".") ? resolve(dirname(a.importer), a.path) : a.path;
      if (abs.endsWith("kanban/db")) return { path: "db", namespace: "fake" };
      if (abs.endsWith("kanban/members")) return { path: "members", namespace: "fake" };
      if (REAL.includes(abs)) return { path: abs + (existsSync(abs + ".ts") ? ".ts" : "/index.ts") };
      return { path: a.path, namespace: "any" };
    });
    b.onLoad({ filter: /.*/, namespace: "any" }, () => ({ contents: ANY, loader: "js" }));
    b.onLoad({ filter: /.*/, namespace: "fake" }, (a) => ({ contents: a.path === "db" ? "export const prisma = globalThis.__db;" : "export const assertBoardRole = async () => ({ board: { name: 'งานร้าน' }, role: globalThis.__role ?? 'ADMIN' }); export const visibleCardTitles = async () => new Map();" }));
  } }],
});
// ───────── ฐานจำลอง ─────────
const T = { tenantId: "t", systemId: "s" };
let DB;
const fits = (row, where = {}) => Object.entries(where).every(([k, v]) => {
  if (k === "cardLabels") return DB.kanbanCardLabel.some((l) => l.cardId === row.id && l.labelId === v.some.labelId);
  const x = row[k];
  if (v && typeof v === "object" && !(v instanceof Date)) return (!("in" in v) || v.in.includes(x)) && (!("not" in v) || x !== v.not) && (!("gte" in v) || (x != null && x >= v.gte)) && (!("lte" in v) || (x != null && x <= v.lte));
  return x === v;
});
const table = (name) => ({
  findMany: async ({ where } = {}) => DB[name].filter((r) => fits(r, where)).map((r) => structuredClone(r)),
  findFirst: async ({ where } = {}) => { const r = DB[name].find((x) => fits(x, where)); return r ? structuredClone(r) : null; },
  create: async ({ data }) => { const r = { id: `${name}${DB[name].length + 1}`, ...structuredClone(data) }; DB[name].push(r); DB.writes.push([name, "create"]); return structuredClone(r); },
  update: async ({ where, data }) => { const r = DB[name].find((x) => fits(x, where)); Object.assign(r, structuredClone(data)); DB.writes.push([name, "update"]); return structuredClone(r); },
  groupBy: async () => [], count: async () => 0,
});
globalThis.__db = new Proxy({}, { get: (_, n) => table(n) });
const DAY = 86_400_000;
function fresh() {
  const at = (n) => new Date(Date.now() + n * DAY);
  const c = (id, title, columnId, o = {}) => ({ id, cardNo: Number(id.slice(1)), title, boardId: "b1", columnId, dueAt: null, completedAt: null, sourceType: "MANUAL", createdById: "u1", status: "ACTIVE", createdAt: at(-2), updatedAt: at(-1), ...T, ...o });
  DB = {
    writes: [], automationRule: [], automationRun: [],
    kanbanColumn: [["c1", "รอทำ", "b1"], ["c2", "กำลังทำ", "b1"], ["c3", "เสร็จแล้ว", "b1", true], ["x1", "ลูกค้าใหม่", "b2"]].map(([id, name, boardId, isDoneColumn = false]) => ({ id, name, boardId, isDoneColumn, status: "ACTIVE", ...T })),
    kanbanLabel: [["l1", "ด่วน"], ["l2", "เอกสาร"]].map(([id, name]) => ({ id, name, boardId: "b1", color: "RED", ...T })),
    kanbanCustomField: [["f1", "ลูกค้า", "TEXT"], ["f2", "ยอด", "NUMBER"], ["f3", "จ่ายแล้ว", "CHECKBOX"], ["f4", "ขนาด", "SELECT", { choices: ["เล็ก", "ใหญ่"] }], ["f5", "วันส่ง", "DATE"]].map(([id, name, type, options = {}]) => ({ id, name, type, options, boardId: "b1", tenantId: "t" })),
    kanbanBoard: [["b1", "งานร้าน"], ["b2", "งานขาย"]].map(([id, name]) => ({ id, name, status: "ACTIVE", ...T })),
    membership: [["u1", "ธนา"], ["u2", "สมชาย"]].map(([userId, name]) => ({ userId, tenantId: "t", acceptedAt: true, user: { name, email: `${userId}@x.co` } })),
    kanbanCard: [c("k1", "เติมถัง", "c3"), c("k2", "ต่อทะเบียนเรือ", "c3"), c("k3", "ถ่ายรูป", "c1", { dueAt: at(3) }), c("k4", "เก่ามาก", "c3", { updatedAt: at(-90) })],
    kanbanCardLabel: [{ cardId: "k1", labelId: "l1", tenantId: "t" }], kanbanCardAssignee: [], kanbanCustomFieldValue: [],
  };
}
fresh();
const M = await import(pathToFileURL(join(dir, "app.mjs")).href);
const S = await import(pathToFileURL(join(dir, "server.mjs")).href);
rmSync(dir, { recursive: true, force: true });
const from = (f) => import(pathToFileURL(join(SERVER, "src/lib", f)).href);
const { KANBAN_OPS } = await from("modules/kanban/api/registry.ts");
const { KANBAN_APP_ACCESS } = await from("modules/kanban/api/app-access.ts");
const { mapError } = await from("api/respond.ts");
const { detailsOfIssues } = await from("api/run.ts");
const { KANBAN_AUTOMATION_EVENTS } = await from("automation/labels.ts");
const { isMaskedWebhookUrl, maskWebhookUrl } = await from("core/mask-url.ts");
const SRC_AUTO = readFileSync(AUTO_FILE, "utf8");
const F = M;

// ───────── ประตู: คำขอของแอป → สคีมาของทะเบียน → โค้ดจริง → ซองคำตอบ ─────────
const ADMIN = { userId: "u1", role: "OWNER", unitAccess: ["*"], permissions: {} };
const op = (id) => KANBAN_OPS.find((o) => o.id === id);
const OPS = ["automation.rules.list", "automation.rules.create", "automation.rules.update", "automation.rules.dryRun"].map(op);
const net = { asked: [], cut: null, hold: null, assistant: false, seen: new Map() };
const LISTS = {
  "/boards/b1": () => ({ id: "b1", name: "งานร้าน", role: "ADMIN", columns: DB.kanbanColumn.filter((c) => c.boardId === "b1").map((c) => ({ ...c, cards: [] })) }),
  "/boards/b2": () => ({ id: "b2", name: "งานขาย", role: "VIEWER", columns: DB.kanbanColumn.filter((c) => c.boardId === "b2").map((c) => ({ ...c, cards: [] })) }),
  "/boards": () => DB.kanbanBoard, "/boards/b1/labels": () => DB.kanbanLabel, "/boards/b1/fields": () => DB.kanbanCustomField, "/boards/b1/card-templates": () => [{ id: "tp1", name: "ออกทริป" }],
  "/boards/b1/assignees": () => DB.membership.map((m) => ({ userId: m.userId, name: m.user.name })), "/boards/b1/members": () => DB.membership.map((m) => ({ userId: m.userId, name: m.user.name, tenantRole: "STAFF" })),
};
async function serve(q) {
  const o = OPS.find((x) => x.method === q.m && new RegExp(`^${x.path.replace(/\{\w+\}/g, "[^/]+")}$`).test(q.path));
  if (!o) { const l = LISTS[q.path]; if (l && q.m === "GET") return { data: structuredClone(l()) }; throw Object.assign(new Error("ไม่พบ"), { status: 404 }); }
  const id = q.path.split("/")[2 + (q.path.startsWith("/automation") ? 1 : 0)];
  let input = q.body;
  if (o.input) {
    const p = o.input.safeParse(q.body);
    if (!p.success) return { status: 422, error: { code: "validation", message_th: "ข้อมูลที่ส่งมาไม่ถูกต้องตามรูปแบบที่กำหนด", message_en: "Request payload failed validation.", details: detailsOfIssues(p.error.issues) } };
    input = p.data;
  }
  if (o.id === "automation.rules.list") return { data: await S.listRules(T, ADMIN, id, { hideWebhooks: net.assistant }) };
  if (o.id === "automation.rules.create") return { data: await S.createRule(T, ADMIN, { ...input, boardId: id }) };
  if (o.id === "automation.rules.update") return { data: await S.updateRule(T, ADMIN, id, input) };
  const { days, ...rule } = input;
  return { data: await S.dryRun(T, ADMIN, { ...rule, boardId: id }, { days }) };
}
globalThis.fetch = async (url, o) => {
  const u = new URL(url);
  const q = { m: o.method, path: u.pathname.replace("/api/mobile/v1/kanban", ""), body: o.body ? JSON.parse(o.body) : undefined, key: o.headers["Idempotency-Key"], h: o.headers };
  net.asked.push(q);
  const how = net.cut?.(q, net.asked.length);
  if (net.hold && q.m !== "GET") await net.hold(q);
  if (how === "off") throw new TypeError("fetch failed");
  let a;
  if (how && how !== "lost") a = how;
  else if (q.key && net.seen.has(q.key) && !q.path.endsWith("dry-run")) a = net.seen.get(q.key);
  else { try { a = await serve(q); } catch (e) { const m = mapError(e); a = { status: m.status, error: { code: m.code, message_th: m.message_th, message_en: m.message_en } }; } if (q.key) net.seen.set(q.key, a); }
  if (how === "lost") throw new TypeError("fetch failed");
  return { ok: !a.status, status: a.status ?? 200, headers: new Headers(), json: async () => JSON.parse(JSON.stringify(a)) };
};
const writes = () => net.asked.filter((q) => q.m !== "GET" && !q.path.endsWith("dry-run"));

// ───────── ตัวช่วย ─────────
const flush = async () => { for (let i = 0; i < 40; i++) await new Promise((ok) => setImmediate(ok)); };
const results = [];
const canon = (v) => JSON.stringify(v, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const eq = (got, want, what) => { const a = canon(got), b = canon(want); if (a !== b) throw new Error(`${what}: ได้ ${a} ควรเป็น ${b}`); };
async function test(name, fn) {
  let t;
  fresh(); Object.assign(net, { asked: [], cut: null, hold: null, assistant: false, seen: new Map() }); globalThis.__role = "ADMIN"; globalThis.__lang = "th"; M.resetGate();
  try {
    await Promise.race([fn(), new Promise((_, no) => { t = setTimeout(() => no(new Error("ค้าง")), 15000); })]);
    results.push({ name, ok: true }); console.log(`ok    ${name}`);
  } catch (e) { results.push({ name, ok: false, why: e.message }); console.log(`FAIL  ${name} — ${e.message}`); } finally { clearTimeout(t); }
}
let keyN = 0;
/** จอหนึ่งจอ (store ตัวเดียวกับที่ useRuleForm สร้าง) */
async function form(ruleId = null, { load = true } = {}) {
  const w = { front: true, states: [], saved: [], blocked: [], late: [] };
  w.s = new M.RuleFormStore({ ruleId, api: M.ruleFormApi(T, "b1"), t: () => (k, v) => M.kbTranslate(globalThis.__lang ?? "th", k, v), errorText: M.kbErrorText, newKey: () => `key${++keyN}`, sleep: async () => {}, onState: (s) => w.states.push(s), onBlocked: (e) => w.blocked.push(e), onSaved: (n, same) => w.saved.push([n, same]), front: () => w.front, onLateFail: (x) => w.late.push(x) });
  if (load) { await w.s.load(); await flush(); }
  w.d = () => w.s.state.draft;
  w.set = async (fn) => { w.s.set(fn); await flush(); };
  w.save = async () => { await w.s.save(); await flush(); };
  return w;
}
const rule = (o) => { const r = { id: `r${DB.automationRule.length + 1}`, ...T, boardId: "b1", name: "กฎเดิม", kind: "RULE", event: "kanban.card.created", conditions: [], actions: [{ type: "archive", params: {} }], scheduleCron: null, dueOffsetDays: null, enabled: true, ...o }; DB.automationRule.push(r); return r; };
const stored = (id) => { const r = DB.automationRule.find((x) => x.id === id); return { name: r.name, kind: r.kind, event: r.event, conditions: r.conditions, actions: r.actions, scheduleCron: r.scheduleCron, dueOffsetDays: r.dueOffsetDays }; };
const SECRET = "https://user:pw@hook.shop.example/in/T0P-SECRET?token=abc123";

// ───────── รายการของแอปครบตามเซิร์ฟเวอร์ ─────────
await test("รายการครบตามโค้ดเซิร์ฟเวอร์: เหตุการณ์ 8 · ชนิดกฎ 5 · เงื่อนไขทุก field×op · การกระทำ 13 · ที่มา 7 (อ่านจากสคีมาจริง) · ทุกตัวเข้าถึงได้จากจอ", () => {
  eq([...F.RULE_EVENTS].sort(), KANBAN_AUTOMATION_EVENTS.map((e) => e.value).sort(), "เหตุการณ์");
  const conds = S.ConditionSchema.options.flatMap((o) => (o.shape.op.options ?? [...(o.shape.op.values ?? [o.shape.op.value])]).map((x) => `${o.shape.field.value ?? [...o.shape.field.values][0]}:${x}`)).sort();
  const mine = [...F.COND_MAIN, ...F.COND_MORE].flatMap((k) => (k === "custom_field" ? F.FIELD_OPS.map((x) => `custom_field:${x}`) : [k])).sort(); eq(mine, conds, "เงื่อนไข"); eq(conds.length, 15, "จำนวน");
  eq([...new Set(Object.values(F.OPS_OF).flat())].sort(), [...F.FIELD_OPS].sort(), "ทุกการเทียบเลือกได้จากช่องชนิดใดชนิดหนึ่ง");
  eq([...F.ACT_TYPES].sort(), S.ActionSchema.options.map((o) => o.shape.type.value ?? [...o.shape.type.values][0]).sort(), "การกระทำ"); eq([F.ACT_MAIN.length, F.ACT_MORE.length], [4, 9], "หน้า/พับ");
  const src = S.ConditionSchema.options.find((o) => (o.shape.field.value ?? [...o.shape.field.values][0]) === "source"); eq([...F.SOURCES].sort(), [...src.shape.value.options].sort(), "ที่มา");
  // เหตุการณ์+ชนิดที่จอเลือกได้ = ครบ
  const seen = new Set(); let d = F.newDraft([]); for (const k of [...F.WHEN_MAIN, ...F.WHEN_MORE]) { const x = F.setWhen(d, k, []); seen.add(x.kind); if (x.kind === "RULE") seen.add(x.event); } for (const m of F.DUE_MODES) { const x = F.setDueMode(F.setWhen(d, "due", []), m); seen.add(x.kind); if (x.kind === "RULE") seen.add(x.event); } seen.add("BOARD_BUTTON");
  eq([...seen].sort(), [...S.KANBAN_RULE_KINDS, ...F.RULE_EVENTS].sort(), "เข้าถึงจากจอ");
});

// ───────── ทุกชนิดที่จอสร้างได้ → โค้ดจริง ─────────
const ACTS = {
  notify: [{ to: "admins" }, { to: "assignees", message: "ดูงาน {ชื่อการ์ด}" }, { to: "creator", message: "ก" }, { to: ["u1", "u2"], message: "ข" }], assign: [{ userId: "u2" }], move_column: [{ columnId: "c2" }], add_label: [{ labelId: "l1" }], remove_label: [{ labelId: "l2" }], unassign_all: [{}], archive: [{}],
  comment: [{ text: "ส่งแล้ว\nขอบคุณ" }], set_due: [{ days: "3" }, { days: "2", back: true, keep: true }, { days: "0", back: true, keep: false }], add_checklist: [{ items: "ข้อแรก\n\n ข้อสอง " }, { title: "ก่อนออกทริป", items: "ก" }, { templateId: "tp1", items: "ไม่ส่ง" }],
  open_approval: [{}, { baht: "0" }, { baht: "1234.56" }], create_card: [{ boardId: "b2", title: "ติดตาม {ชื่อการ์ด}" }, { boardId: "b2", toColumnId: "x1", title: "ก", userId: "u1" }, { boardId: "b1", title: "ก" }], webhook: [{ url: ` ${SECRET} ` }],
};
const WANT = { notify: { to: ["u1", "u2"], message: "ข" }, set_due: { offsetDays: 0, keepTime: false }, add_checklist: { templateId: "tp1" }, open_approval: { amountSatang: 123456 }, create_card: { boardId: "b1", title: "ก" }, webhook: { url: SECRET }, comment: { text: "ส่งแล้ว\nขอบคุณ" }, unassign_all: {}, archive: {}, assign: { userId: "u2" }, move_column: { columnId: "c2" }, add_label: { labelId: "l1" }, remove_label: { labelId: "l2" } };
await test("การกระทำ 13 ชนิด ทุกรูปที่ฟอร์มให้ได้: บันทึกผ่านโค้ดจริงสำเร็จ และที่เก็บลงฐาน = ที่ตั้งใจ (เงินเป็นสตางค์จำนวนเต็ม · บรรทัดว่างไม่เป็นข้อ · เว็บฮุคตัดช่องว่าง)", async () => {
  for (const type of F.ACT_TYPES) for (const p of ACTS[type]) {
    const w = await form(); await w.set((d) => F.editAct(F.setActType(d, d.acts[0].k, type), d.acts[0].k, p)); await w.save();
    if (!w.saved.length) throw new Error(`${type} ${JSON.stringify(p)}: ${JSON.stringify([w.s.state.problem, w.s.state.fail])}`);
    const got = DB.automationRule.at(-1); eq([got.actions.length, got.actions[0].type, got.kind, got.boardId], [1, type, "RULE", "b1"], type); if (p === ACTS[type].at(-1)) eq(got.actions[0].params, WANT[type], `${type} ช่อง`);
  }
  eq(DB.automationRule.find((r) => r.actions[0].type === "add_checklist").actions[0].params, { items: ["ข้อแรก", "ข้อสอง"] }, "ขั้นตอน"); eq(DB.automationRule.filter((r) => r.actions[0].type === "open_approval").map((r) => r.actions[0].params), [{}, { amountSatang: 0 }, { amountSatang: 123456 }], "เงิน");
});
await test("เงื่อนไข 15 แบบ (field×op) · ช่องข้อมูลตามชนิด · 20 ข้อพร้อมกัน: ผ่านโค้ดจริงและเก็บตรง", async () => {
  const C = [...F.COND_MAIN, ...F.COND_MORE].filter((k) => k !== "custom_field").map((k) => F.newCond(k, { label: "l1", assignee: k.endsWith("is") ? "u1" : "", column: "c1", source: "CHAT", due: k === "due:within_days" ? "7" : "" }[k.split(":")[0]]));
  const fields = [["f1", "eq", "บ. ทะเล", "string"], ["f1", "neq", "x", "string"], ["f1", "contains", "เล", "string"], ["f2", "gt", "1500.5", "number"], ["f2", "lt", "-3", "number"], ["f2", "eq", "๑๒", "number"], ["f3", "eq", "true", "boolean"], ["f3", "eq", "false", "boolean"], ["f4", "eq", "ใหญ่", "string"], ["f4", "neq", "เล็ก", "string"], ["f5", "contains", "2026-12", "string"]].map(([id, o, v, t]) => ({ ...F.newCond("custom_field", v, id, t), op: o }));
  const w = await form(); await w.set((d) => ({ ...d, conds: [...d.conds, ...C, ...fields].slice(0, 20) })); await w.save(); eq(w.saved.length, 1, `บันทึก ${JSON.stringify(w.s.state.problem)}`);
  const got = DB.automationRule[0].conditions; eq(got.length, 20, "20 ข้อ"); eq(got[0], { field: "column", op: "is", value: "c3" }, "คอลัมน์ของขั้น 1"); eq(got.find((c) => c.op === "within_days"), { field: "due", op: "within_days", value: 7 }, "จำนวนวัน"); eq(got.filter((c) => c.field === "custom_field").map((c) => c.value.value), ["บ. ทะเล", "x", "เล", 1500.5, -3, 12, true, false, "ใหญ่"], "ชนิดของค่า");
  const x = await form(); await x.set((d) => ({ ...d, conds: [...d.conds, ...C, ...fields] })); await x.save(); eq([x.saved.length, x.s.state.step, x.s.state.problem.key], [0, 2, "rbTooManyConds"], "เกิน 20 (21 ข้อ)");
});
await test("เมื่อไหร่ ครบทุกแบบ: เหตุการณ์ 8 · วันครบกำหนด ก่อน/วันนั้น/หลัง · ตามเวลา (ทุกวัน/บางวัน) · ปุ่มสองที่ → โค้ดจริงรับ และเก็บเฉพาะช่องของชนิดนั้น", async () => {
  const go = async (fn) => { const w = await form(); await w.set(fn); await w.save(); if (!w.saved.length) throw new Error(JSON.stringify([w.d().kind, w.s.state.problem, w.s.state.fail])); const r = DB.automationRule.at(-1); return [r.kind, r.event, r.scheduleCron, r.dueOffsetDays]; };
  const W = (k) => (d) => F.setWhen(d, k, DB.kanbanColumn);
  eq(await go(W("created")), ["RULE", "kanban.card.created", null, null], "การ์ดใหม่"); for (const k of F.WHEN_MORE) eq((await go(W(k)))[0], "RULE", k);
  const due = (m, days) => (d) => { const x = F.setDueMode(F.setWhen(d, "due", []), m); return { ...x, due: { ...x.due, days } }; };
  eq([await go(due("on", "9")), await go(due("before", "2")), await go(due("after", "30"))], [["DUE_DATE", "", null, 0], ["DUE_DATE", "", null, -2], ["DUE_DATE", "", null, 30]], "วันครบกำหนด"); eq([(await go(due("soon", "1")))[1], (await go(due("late", "1")))[1]], ["kanban.card.due_soon", "kanban.card.overdue"], "เหตุการณ์กำหนดส่ง");
  const sch = (c) => (d) => ({ ...F.setWhen(d, "schedule", []), cron: F.cronText(c) });
  eq([await go(sch({ minute: 0, hour: 8, days: null })), await go(sch({ minute: 0, hour: 23, days: [5, 1, 0] })), await go(sch({ minute: 0, hour: 0, days: [0, 1, 2, 3, 4, 5, 6] }))].map((x) => x[2]), ["0 8 * * *", "0 23 * * 0,1,5", "0 0 * * *"], "ตามเวลา");
  eq((await go(W("button")))[0], "CARD_BUTTON", "ปุ่ม"); eq((await go((d) => ({ ...F.setWhen(d, "button", []), kind: "BOARD_BUTTON" })))[0], "BOARD_BUTTON", "ปุ่มบอร์ด");
  for (const raw of ["0 8 * * *", "30 7 * * 1,3", "59 23 * * 6", "0 008 * * *", "0 8 * * 1,", " 5  9 * *  0,3,3 "]) { const a = F.cronOf(raw), b = S.parseKanbanCron(raw); eq([a.minute, a.hour, a.days], [b.minute, b.hour, b.weekdays], raw); } for (const raw of ["* 8 * * *", "0 24 * * *", "0 8 1 * *", "0 8 * 2 *", "0 8 * * 7", "0 8 * * a", "0 8 * *", "0 8 * * * *", "-1 8 * * *", "0 +8 * * *", "x", ""]) { eq(F.cronOf(raw), null, raw); let bad = false; try { S.parseKanbanCron(raw); } catch { bad = true; } eq(bad, true, `เซิร์ฟเวอร์ ${raw}`); }
  const bad = await form(); for (const n of ["", "0", "31", "x", "-2", "1.5"]) { await bad.set(due("before", n)); await bad.save(); eq([bad.saved.length, bad.s.state.step, bad.s.state.problem.key], [0, 1, "rbNeedDays30"], `วัน ${n}`); }
});

// ───────── ไป-กลับ ─────────
const FIX = () => [
  { event: "kanban.card.moved", conditions: [{ field: "label", op: "has", value: "l1" }, { field: "column", op: "is", value: "c3" }, { field: "column", op: "is", value: "c2" }], actions: [{ type: "notify", params: { to: "assignees", message: " เว้นหน้า " } }] },
  { event: "kanban.card.moved", conditions: [{ field: "column", op: "is_not", value: "c1" }], actions: [{ type: "notify", params: { to: ["u1"], message: "x" } }, { type: "webhook", params: { url: SECRET } }] },
  { event: "kanban.comment.added", conditions: [{ field: "assignee", op: "is", value: "u2" }, { field: "assignee", op: "is_empty" }, { field: "assignee", op: "is" }, { field: "due", op: "within_days", value: 0 }, { field: "due", op: "within_days" }, { field: "due", op: "overdue", value: 5 }, { field: "due", op: "none" }, { field: "source", op: "is", value: "AI" }], actions: [{ type: "unassign_all" }, { type: "archive", params: {} }, { type: "open_approval" }, { type: "open_approval", params: {} }, { type: "open_approval", params: { amountSatang: 1 } }] },
  { kind: "SCHEDULED", event: "", scheduleCron: "30 8 * * 3,1", actions: [{ type: "create_card", params: { boardId: "b2", columnId: "x1", title: "ก", assigneeUserId: "u1" } }, { type: "create_card", params: { boardId: "b2", title: "ข" } }] },
  { kind: "DUE_DATE", event: "", dueOffsetDays: -5, conditions: [{ field: "custom_field", op: "gt", value: { fieldId: "f2", value: 1.5 } }, { field: "custom_field", op: "eq", value: { fieldId: "f3", value: false } }, { field: "custom_field", op: "contains", value: { fieldId: "f1", value: "" } }, { field: "custom_field", op: "lt", value: { fieldId: "f5", value: "2026-01-01" } }], actions: [{ type: "set_due", params: { offsetDays: -3, keepTime: true } }, { type: "set_due", params: { offsetDays: 0 } }, { type: "set_due", params: { offsetDays: 9, keepTime: false } }] },
  { kind: "DUE_DATE", event: "", dueOffsetDays: 0, actions: [{ type: "move_column", params: { columnId: "c1" } }, { type: "assign", params: { userId: "u1" } }] },
  { kind: "CARD_BUTTON", event: "", actions: [{ type: "add_checklist", params: { title: "ก", items: ["1", "2"] } }, { type: "add_checklist", params: { templateId: "tp1", title: "มีทั้งคู่" } }, { type: "add_checklist", params: {} }, { type: "comment", params: { text: "มี https://drive.example/a?b=1" } }] },
  { kind: "BOARD_BUTTON", event: "", conditions: [{ field: "label", op: "not_has", value: "l2" }], actions: [{ type: "remove_label", params: { labelId: "l1" } }, { type: "add_label", params: { labelId: "l2" } }] },
];
await test("ไป-กลับ: เปิดกฎทุกรูปแล้วบันทึกโดยไม่แตะ = ไม่ส่งอะไร ฐานไม่ขยับ · แก้แค่ชื่อ = ส่งช่องชื่อช่องเดียว เนื้ออื่นเท่าเดิมทุกตัวอักษร", async () => {
  for (const f of FIX()) {
    const r = rule(f); const before = structuredClone(stored(r.id)); const w = await form(r.id); eq(w.s.dirty, false, "ยังไม่แก้"); eq(F.bodyOf(w.d(), w.s.words()).actions, before.actions, "ทั้งใบ (การกระทำ)"); eq(F.bodyOf(w.d(), w.s.words()).conditions, before.conditions, "ทั้งใบ (เงื่อนไข)");
    await w.save(); eq([w.saved, writes().length, stored(r.id)], [[["กฎเดิม", true]], 0, before], "ไม่แตะ");
    const x = await form(r.id); await x.set((d) => ({ ...d, name: "ชื่อใหม่" })); await x.save(); eq([x.saved, writes().map((q) => [q.m, q.body])], [[["ชื่อใหม่", false]], [["PATCH", { name: "ชื่อใหม่" }]]], "แก้ชื่อ"); eq(stored(r.id), { ...before, name: "ชื่อใหม่" }, "เนื้ออื่น"); net.asked = [];
  }
});
await test("ไป-กลับแบบประกอบใหม่: ทิ้งก้อนเดิมแล้วให้ฟอร์มสร้างเอง = เนื้อเท่าเดิม (ฟอร์มรู้จักทุกช่องที่ใช้จริง)", async () => {
  const same = [["notify", { to: ["u1"], message: "x" }], ["notify", { to: "creator", message: " เว้น " }], ["webhook", { url: SECRET }], ["unassign_all", {}], ["archive", {}], ["open_approval", {}], ["open_approval", { amountSatang: 100 }], ["open_approval", { amountSatang: 7 }], ["open_approval", { amountSatang: 0 }], ["create_card", { boardId: "b2", columnId: "x1", title: "ก", assigneeUserId: "u1" }], ["create_card", { boardId: "b2", title: "ข" }], ["set_due", { offsetDays: -3, keepTime: true }], ["set_due", { offsetDays: 0 }], ["set_due", { offsetDays: 9, keepTime: false }], ["add_checklist", { title: "ก", items: ["1", "2"] }], ["add_checklist", { templateId: "tp1" }], ["comment", { text: "ก\nข" }], ["move_column", { columnId: "c1" }], ["assign", { userId: "u1" }], ["add_label", { labelId: "l1" }], ["remove_label", { labelId: "l1" }]].map(([type, params]) => ({ type, params }));
  const conds = [{ field: "label", op: "not_has", value: "l1" }, { field: "assignee", op: "is", value: "u1" }, { field: "assignee", op: "is_empty" }, { field: "due", op: "within_days", value: 0 }, { field: "due", op: "overdue" }, { field: "source", op: "is", value: "FORM" }, { field: "custom_field", op: "gt", value: { fieldId: "f2", value: 1.5 } }, { field: "custom_field", op: "eq", value: { fieldId: "f3", value: false } }];
  const r = rule({ actions: same.slice(0, 20), conditions: conds }); const w = await form(r.id); const d = w.d(); const bare = { ...d, acts: [...d.acts, F.draftOf({ id: "z", name: "z", kind: "RULE", actions: same.slice(20) }).acts[0]].map((a) => ({ ...a, raw: null })), conds: d.conds.map((c) => ({ ...c, raw: null })) };
  eq(F.bodyOf(bare, w.s.words()).actions, same, "การกระทำ"); eq(F.bodyOf(bare, w.s.words()).conditions, conds, "เงื่อนไข"); for (const a of same) if (!S.ActionSchema.safeParse(a).success) throw new Error(JSON.stringify(a));
});
await test("แก้ข้อเดียว: ข้ออื่นส่งก้อนเดิมครบทุกช่อง · เปลี่ยนชนิดกฎส่งชนิด+ช่องของชนิดใหม่ · ช่องที่ไม่เปลี่ยนไม่ถูกส่ง", async () => {
  const r = rule(FIX()[4]); const w = await form(r.id); await w.set((d) => F.editAct(d, d.acts[1].k, { days: "4" })); await w.save(); eq(writes()[0].body, { actions: [{ type: "set_due", params: { offsetDays: -3, keepTime: true } }, { type: "set_due", params: { offsetDays: 4 } }, { type: "set_due", params: { offsetDays: 9, keepTime: false } }] }, "การกระทำ"); eq(stored(r.id).conditions, FIX()[4].conditions, "เงื่อนไขคงเดิม");
  net.asked = []; const x = await form(r.id); await x.set((d) => F.setWhen(d, "created", DB.kanbanColumn)); await x.save(); eq(writes()[0].body, { kind: "RULE", event: "kanban.card.created" }, "ชนิด"); eq([stored(r.id).kind, stored(r.id).event], ["RULE", "kanban.card.created"], "ฐาน");
  net.asked = []; const y = await form(r.id); await y.set((d) => ({ ...F.setWhen(d, "schedule", []), acts: [F.newAct("notify")] })); await y.save(); eq(Object.keys(writes()[0].body).sort(), ["actions", "kind", "scheduleCron"], "ตามเวลา");
});
await test("คอลัมน์ของ 'ย้ายเข้าคอลัมน์': ข้อแรกที่เซิร์ฟเวอร์อ่านเป็นปลายทาง (describeRule) = ข้อที่ขั้น 1 แสดง · เปลี่ยนแล้วลำดับเดิมไม่ขยับ · ออกจากเหตุการณ์นี้ไม่ค้างเป็นเงื่อนไข · กลับมาได้ค่าเดิม", async () => {
  const r = rule(FIX()[0]); const w = await form(r.id); eq(F.hoisted(w.d()).value, "c3", "ปลายทาง"); if (!S.describeRule(r, { columns: { c3: "เสร็จแล้ว" } }).startsWith("เมื่อการ์ดถูกย้ายเข้าคอลัมน์ “เสร็จแล้ว”")) throw new Error("ประโยคเซิร์ฟเวอร์เปลี่ยน");
  await w.set((d) => F.setHoist(d, "c1")); eq(F.bodyOf(w.d(), w.s.words()).conditions.map((c) => c.value), ["l1", "c1", "c2"], "ลำดับ"); await w.set((d) => F.setWhen(d, "created", [])); eq(w.d().conds.map((c) => c.value), ["l1", "c2"], "ออก"); await w.set((d) => F.setHoist(F.setWhen(F.dropCond(d, d.conds[1].k), "moved", []), null)); eq(w.d().conds.map((c) => c.value), ["l1"], "คอลัมน์ไหนก็ได้");
  const n = await form(); eq([F.whenKey(n.d()), F.hoisted(n.d()).value], ["moved", "c3"], "กฎใหม่เดาคอลัมน์เสร็จ"); await n.set((d) => F.setWhen(d, "created", DB.kanbanColumn)); eq(n.d().conds, [], "ไม่ค้าง"); await n.set((d) => F.setWhen(d, "moved", DB.kanbanColumn)); eq(F.hoisted(n.d()).value, "c3", "กลับ");
  const c = await form(rule({ conditions: [{ field: "column", op: "is", value: "c1" }] }).id); await c.set((d) => F.setWhen(d, "moved", DB.kanbanColumn)); eq(c.d().conds.map((x) => [x.value, !!x.hoist]), [["c1", false]], "มีเงื่อนไขคอลัมน์อยู่แล้ว ไม่เติมอีกคอลัมน์มาขัดกัน");
});

// ───────── เงิน ─────────
await test("บาท → สตางค์: ต่อสตริงเป็นจำนวนเต็ม ไม่คูณทศนิยมลอย · 0 · 0.01 · 1234.56 · ว่าง = ไม่ระบุยอด · ติดลบ/ทศนิยมเกิน 2/ไม่ใช่ตัวเลข/เกินที่เก็บได้ = ไม่รับ และไม่ส่งคำขอ", async () => {
  const T1 = { "0": 0, "0.01": 1, "1234.56": 123456, "": null, "  ": null, "1": 100, "1.5": 150, "1,234.56": 123456, "12,345,678": 1234567800, "๑๒.๕๐": 1250, "0.29": 29, "1.1": 110, "4.35": 435, "1.15": 115, "8.2": 820, "19.99": 1999, "2090.57": 209057, "007": 700, "21474836.47": 2147483647, "-1": "bad", "-0.01": "bad", "1.005": "bad", "1.234": "bad", "abc": "bad", "1e3": "bad", ".5": "bad", "1.": "bad", "1,23": "bad", "12,34.5": "bad", "1 000": "bad", "0x10": "bad", "NaN": "bad", "21474836.48": "big", "99999999999": "big" };
  for (const [k, v] of Object.entries(T1)) eq(F.bahtToSatang(k), v, `"${k}"`);
  for (let i = 0; i < 4000; i++) { const n = i < 2000 ? i : Math.floor(Math.random() * 2_147_483_647); eq(F.bahtToSatang(F.satangToBaht(n)), n, `ไป-กลับ ${n}`); }
  for (const b of ["-1", "1.005", "abc", "99999999999"]) { const w = await form(); await w.set((d) => F.editAct(F.setActType(d, d.acts[0].k, "open_approval"), d.acts[0].k, { baht: b })); await w.save(); eq([w.saved.length, writes().length, w.s.state.step, /^rb(Bad|Big)Baht$/.test(w.s.state.problem.key)], [0, 0, 3, true], b); }
  eq(/\*\s*100|parseFloat|toFixed/.test(readFileSync(join(SRC, "ruleForm.ts"), "utf8")), false, "ไม่มีการคูณ 100");
});

// ───────── เว็บฮุคที่ถูกปิดบัง ─────────
await test("เว็บฮุคปิดบัง: แก้ชื่อ/เวลา/เงื่อนไข = ไม่ส่งช่องการกระทำ ของจริงในฐานอยู่ครบ · แก้/เรียง/ลบ/เพิ่มการกระทำข้ออื่น = ไม่ให้บันทึก ไม่มีคำขอ · พิมพ์ที่อยู่เต็มใหม่ = บันทึกได้", async () => {
  net.assistant = true; // เซิร์ฟเวอร์ปิดบัง (คำตอบแบบ hideWebhooks ของ listRules จริง)
  const make = () => rule({ event: "kanban.card.moved", conditions: [{ field: "column", op: "is", value: "c3" }], actions: [{ type: "notify", params: { to: "admins", message: "x" } }, { type: "webhook", params: { url: SECRET } }] });
  const url = (r) => DB.automationRule.find((x) => x.id === r.id).actions.find((a) => a.type === "webhook")?.params.url;
  for (const fn of [(d) => ({ ...d, name: "ใหม่" }), (d) => F.setHoist(d, "c1"), (d) => F.setWhen(d, "created", []), (d) => F.addCond(d, F.newCond("label:has", "l1"))]) { const r = make(); const w = await form(r.id); eq(w.d().acts[1].url, "https://hook.shop.example/…", "ได้แบบปิดบัง"); net.asked = []; await w.set(fn); await w.save(); eq([w.saved.length, "actions" in writes()[0].body, url(r)], [1, false, SECRET], "คงเดิม"); }
  for (const [what, fn] of [["แก้ข้ออื่น", (d) => F.editAct(d, d.acts[0].k, { message: "y" })], ["เรียง", (d) => F.moveAct(d, d.acts[1].k, -1)], ["ลบข้ออื่น", (d) => F.dropAct(d, d.acts[0].k)], ["เพิ่มข้อ", (d) => ({ ...d, acts: [...d.acts, F.newAct("archive")] })], ["แตะช่องแล้วคืนค่าเดิม", (d) => F.editAct(d, d.acts[1].k, { url: "https://hook.shop.example/…" })], ["เข้ารหัสจุด", (d) => F.editAct(d, d.acts[1].k, { url: "https://hook.shop.example/%E2%80%A6" })], ["เติมท้าย", (d) => F.editAct(d, d.acts[1].k, { url: "https://hook.shop.example/…abc" })]]) {
    const r = make(); const w = await form(r.id); net.asked = []; await w.set(fn); await w.save(); eq([w.saved.length, writes().length, w.s.state.step, w.s.state.problem?.key, url(r)], [0, 0, 3, "rbMaskedUrl", SECRET], what); eq(w.d().acts.find((a) => a.k === w.s.state.problem.act).type, "webhook", `${what} ชี้ข้อ`);
  }
  const r = make(); const w = await form(r.id); await w.set((d) => F.editAct(F.moveAct(d, d.acts[1].k, -1), d.acts[1].k, { url: "https://new.example/x?k=1" })); await w.save(); eq([w.saved.length, stored(r.id).actions], [1, [{ type: "webhook", params: { url: "https://new.example/x?k=1" } }, { type: "notify", params: { to: "admins", message: "x" } }]], "พิมพ์ใหม่");
});
await test("ค่าปิดบังในข้อความอื่น (ความเห็น · ชื่อกฎ · การ์ดใหม่ · ค่าของเงื่อนไข ที่มีลิงก์): เซิร์ฟเวอร์ไม่จับ แอปต้องไม่ส่งทับ", async () => {
  net.assistant = true;
  const r = rule({ name: "ดู https://drive.example/s3cret", conditions: [{ field: "custom_field", op: "contains", value: { fieldId: "f1", value: "https://drive.example/c0nd" } }], actions: [{ type: "comment", params: { text: "ไฟล์ https://drive.example/s3cret?x=1 นะ" } }, { type: "archive", params: {} }] }); const before = structuredClone(stored(r.id));
  const w = await form(r.id); if (!w.d().acts[0].text.includes("/…")) throw new Error("เซิร์ฟเวอร์ไม่ปิดบังแล้ว?"); net.asked = []; await w.set((d) => F.dropAct(d, d.acts[1].k)); await w.save(); eq([writes().length, w.s.state.problem.key], [0, "rbMaskedText"], "ความเห็น");
  const c = await form(r.id); await c.set((d) => F.addCond(d, F.newCond("label:has", "l1"))); await c.save(); eq([writes().length, c.s.state.step, c.s.state.problem.key], [0, 2, "rbMaskedText"], "เงื่อนไข");
  const n = await form(r.id); await n.set((d) => ({ ...d, name: `${d.name} แก้` })); await n.save(); eq([writes().length, n.s.state.problem.key], [0, "rbMaskedText"], "ชื่อ"); eq(stored(r.id), before, "ฐานไม่ขยับ");
  const k = await form(r.id); await k.set((d) => F.setWhen(d, "completed", [])); await k.save(); eq([k.saved.length, writes()[0].body], [1, { event: "kanban.card.completed" }], "แก้เหตุการณ์ได้"); eq(stored(r.id).actions, before.actions, "การกระทำคงเดิม");
});
await test("ตัวจับค่าปิดบังของแอปกว้างกว่าหรือเท่ากับของเซิร์ฟเวอร์ทุกรูป · ที่อยู่จริงไม่โดน · ด่านสุดท้าย hasMasked จับทั้งก้อน", () => {
  const real = ["https://a.example/hook", "https://a.example/", "https://a.example/x?y=...", "https://xn--o3cw4h.example/a%20b", SECRET];
  for (const u of [...real.map(maskWebhookUrl), "https://…", " https://h/… ", "https://h/%E2%80%A6", "https://h/%e2%80%a6?x=1", "https://h:8/…#a", "HTTPS://H/…"]) { if (isMaskedWebhookUrl(u) && !F.isMaskedUrl(u)) throw new Error(`หลุด ${u}`); eq(F.isMaskedUrl(u), true, u); eq(F.hasMasked({ a: [{ type: "webhook", params: { url: u } }] }), true, `ก้อน ${u}`); }
  for (const u of real) eq([F.isMaskedUrl(u), F.hasMasked({ type: "webhook", params: { url: u } })], [false, false], u); eq([F.hasMasked("รอก่อน… แล้วโทร"), F.hasMasked("ดู https://a.example/b"), F.hasMasked(null), F.hasMasked({ x: 1 })], [false, false, false, false], "ข้อความปกติ");
});
await test("ที่อยู่เว็บฮุคไม่รั่ว: ไม่อยู่ในข้อความผิดพลาด/สรุป/ชื่อเดา/ผลลอง · ปิดจอแล้วไม่เหลือในตัวเก็บ · ไฟล์ของตัวสร้างไม่แตะที่เก็บถาวรและไม่พิมพ์ log", async () => {
  const w = await form(); await w.set((d) => F.editAct(F.setActType(d, d.acts[0].k, "webhook"), d.acts[0].k, { url: SECRET })); const words = w.s.words(); const say = [F.actSay(w.d().acts[0], words), F.whenSay(w.d(), words), F.autoName(w.d(), words)].join("|"); eq(/hook\.shop|SECRET|token/.test(say), false, "คำบนจอ");
  await w.s.tryRun(); await flush(); eq([w.s.state.dry.result.total > 0, /SECRET|hook\.shop/.test(JSON.stringify(w.s.state.dry))], [true, false], "ผลลอง");
  for (const cut of [{ status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } }, "off"]) { net.cut = (q) => (q.m === "POST" ? cut : null); await w.save(); if (!w.s.state.fail || /SECRET|hook\.shop/.test(w.s.state.fail)) throw new Error(`ข้อความ ${w.s.state.fail}`); }
  w.s.dispose(); eq(JSON.stringify(w.s.state).includes("SECRET"), false, "ปิดจอแล้วทิ้ง");
  for (const f of ["ruleForm.ts", "ruleFormStore.ts", "ruleSteps.tsx", "ruleSheets.tsx", "ruleUi.tsx", "useRuleForm.ts"]) if (/console\.|AsyncStorage|SecureStore|localStorage|Alert\b/.test(readFileSync(join(SRC, f), "utf8").replace(/^\s*\/\/.*$/gm, ""))) throw new Error(`${f} แตะที่เก็บ/log/Alert`);
});

// ───────── 422 ชี้ขั้น ─────────
await test("เซิร์ฟเวอร์ไม่รับ (คำตอบจริงผ่าน mapError) → พาไปขั้นที่ผิดพร้อมข้อความภาษาคนทั้งสองภาษา · ของที่หายจากบอร์ดชี้ข้อนั้น", async () => {
  const run = async (fn, gone) => { const w = await form(); await w.set(fn); gone(); await w.save(); const { step, problem, busy, fail } = w.s.state; eq([w.saved.length, busy, fail], [0, false, null], "ล้มแล้วกดต่อได้"); if (!problem) throw new Error("ไม่ชี้ขั้น"); for (const lang of ["th", "en"]) { const s = M.kbTranslate(lang, problem.key, problem.vars); if (lang === "en" ? /[฀-๿]/.test(s) : !/[฀-๿]/.test(s)) throw new Error(`${lang}: ${s}`); } eq(writes().length > 0, true, "ส่งไปจริง"); net.asked = []; fresh(); return [step, problem.key, w.d().acts.findIndex((a) => a.k === problem.act)]; };
  const no = (t, id) => () => { DB[t] = DB[t].filter((x) => x.id !== id); };
  eq(await run((d) => d, no("kanbanColumn", "c3")), [1, "rbGoneColumn", -1], "คอลัมน์ขั้น 1"); eq(await run((d) => F.addCond(F.setHoist(d, null), F.newCond("column:is_not", "c1")), no("kanbanColumn", "c1")), [2, "rbGoneColumn", -1], "คอลัมน์เงื่อนไข");
  const act = (t, p) => (d) => ({ ...F.setHoist(d, null), acts: [F.newAct("archive"), { ...F.newAct(t), ...p }] });
  eq(await run(act("move_column", { columnId: "c2" }), no("kanbanColumn", "c2")), [3, "rbGoneColumn", 1], "ย้ายไป"); eq(await run((d) => F.addCond(d, F.newCond("label:has", "l1")), no("kanbanLabel", "l1")), [2, "rbGoneLabel", -1], "ป้าย"); eq(await run(act("add_label", { labelId: "l1" }), no("kanbanLabel", "l1")), [3, "rbGoneLabel", 1], "ติดป้าย");
  eq(await run((d) => F.addCond(d, F.newCond("custom_field", "x", "f1")), no("kanbanCustomField", "f1")), [2, "rbGoneField", -1], "ช่องข้อมูล"); const out = () => { DB.membership = DB.membership.filter((x) => x.userId !== "u2"); }; eq(await run(act("assign", { userId: "u2" }), out), [3, "rbGonePerson", 1], "คน"); eq(await run(act("notify", { to: ["u1", "u2"], message: "x" }), out), [3, "rbGonePerson", 1], "แจ้งคน");
  eq(await run(act("create_card", { boardId: "b2", title: "x" }), no("kanbanBoard", "b2")), [3, "rbGoneTarget", 1], "บอร์ดปลายทาง"); eq(await run(act("create_card", { boardId: "b2", toColumnId: "x1", title: "x" }), no("kanbanColumn", "x1")), [3, "rbGoneTarget", 1], "คอลัมน์ปลายทาง");
  // เงื่อนไขกับการกระทำอ้างคนละป้าย: ชี้ข้อที่หายจริง
  const w = await form(); await w.set((d) => ({ ...F.addCond(d, F.newCond("label:has", "l1")), acts: [{ ...F.newAct("add_label"), labelId: "l9" }] })); await w.s.need("labels"); await flush(); await w.save(); eq([w.s.state.step, w.s.state.problem.key], [3, "rbGoneLabel"], "ป้ายที่หายจริง");
});
await test("ข้อความปฏิเสธทุกข้อของ parseRuleInput · parseKanbanCron · assertRefsBelongToBoard มีขั้นปลายทาง (ดึงจากโค้ดจริง) · 422 แบบสคีมาชี้ช่อง · ข้อความที่ไม่รู้จัก = แสดงที่ขั้น 4 ไม่เงียบ", async () => {
  const cut = (a, b) => SRC_AUTO.slice(SRC_AUTO.indexOf(a), SRC_AUTO.indexOf(b)); const code = cut("export function parseKanbanCron", "/** cron ตรงกับ") + cut("function parseRuleInput", "// ═══════════════════════════ ประโยคไทย");
  const msgs = [...code.matchAll(/(?:new Error|limitError)\((["'`])([\s\S]*?)\1\)/g)].map((m) => m[2].replace(/\$\{[^}]*\}/g, "20")); if (msgs.length < 16) throw new Error(`พบ ${msgs.length}`);
  const w = await form(); for (const m of msgs) { const e = mapError(new Error(m)); eq([e.status, e.message_th], [422, m], m); const p = F.placeOf(w.d(), m, [], () => false); if (!p && !m.startsWith("รูปแบบกฎไม่ถูกต้อง")) throw new Error(`ไม่มีขั้น: ${m}`); }
  eq(["name", "kind", "event", "scheduleCron", "dueOffsetDays", "conditions.3", "actions", "actions.0"].map((p) => F.placeOf(w.d(), "x", [p], () => false).step), [4, 1, 1, 1, 1, 2, 3, 3], "ช่อง"); eq(F.placeOf(w.d(), "อะไรก็ไม่รู้", [], () => false), null, "ไม่รู้จัก");
  net.cut = (q) => (q.m === "POST" ? { status: 422, error: { code: "validation", message_th: "ข้อมูลที่ส่งมาไม่ถูกต้องตามรูปแบบที่กำหนด", message_en: "x", details: [{ path: "conditions.0", message: "bad" }] } } : null); await w.save(); eq([w.s.state.step, w.s.state.problem.key], [2, "rbBadCond"], "details ผ่าน api.ts");
  net.cut = (q) => (q.m === "POST" ? { status: 422, error: { code: "unprocessable", message_th: "เรื่องใหม่ที่แอปไม่รู้จัก", message_en: "x" } } : null); const u = await form(); u.s.next(); u.s.next(); u.s.next(); await u.save(); eq([u.s.state.step, u.s.state.problem, u.s.state.fail], [4, null, "เรื่องใหม่ที่แอปไม่รู้จัก"], "ไม่เงียบ");
});

// ───────── เดิน/ถอย/ทิ้ง ─────────
await test("ขั้น: ถัดไป 4 ขั้นด้วยค่าเริ่ม (3 แตะถึงขั้น 4 แตะที่ 4 = บันทึก) · ช่องไม่ครบ = อยู่ขั้นเดิมมีข้อความ · ถอยทีละขั้นไม่เสียที่กรอก", async () => {
  const w = await form(); for (const n of [2, 3, 4]) { w.s.next(); eq(w.s.state.step, n, `ขั้น ${n}`); } w.s.next(); await flush(); eq(w.saved, [["เข้า เสร็จแล้ว → แจ้งเตือนคน", false]], "บันทึก");
  eq(DB.automationRule[0].actions, [{ type: "notify", params: { to: "admins", message: "{ชื่อการ์ด} ย้ายเข้า เสร็จแล้ว" } }], "แจ้งผู้ดูแล+เจ้าของ (boardAdminUserIds)"); if (!SRC_AUTO.includes('role: "OWNER", acceptedAt') || !SRC_AUTO.includes('to === "admins"')) throw new Error("ผู้รับของ admins เปลี่ยน");
  const x = await form(); x.s.next(); x.s.next(); await x.set((d) => F.setActType(d, d.acts[0].k, "assign")); x.s.next(); eq([x.s.state.step, x.s.state.problem.key], [3, "rbNeedPerson"], "ยังไม่เลือกคน"); await x.set((d) => F.editAct(d, d.acts[0].k, { userId: "u2" })); eq(x.s.state.problem, null, "แก้แล้วข้อความหาย"); x.s.next(); eq(x.s.state.step, 4, "ไปต่อ");
  const d0 = x.d(); eq([x.s.back(), x.s.back(), x.s.back(), x.s.state.step, x.d() === d0], ["moved", "moved", "moved", 1, true], "ถอย");
});
await test("ปิดที่ขั้น 1: ไม่ได้แก้ = ออกเลย · แก้แล้ว = ถามในจอ ร่างยังอยู่ · ย้อนอีกครั้ง = ปิดคำถาม · เดินหน้าถอยหลังเฉย ๆ ไม่นับว่าแก้", async () => {
  const w = await form(); w.s.next(); w.s.back(); eq([w.s.dirty, w.s.back()], [false, "leave"], "ไม่ได้แก้"); await w.set((d) => F.setWhen(d, "created", [])); eq([w.s.back(), w.s.state.ask, F.whenKey(w.d())], ["ask", true, "created"], "ถาม"); eq([w.s.back(), w.s.state.ask], ["stay", false], "กรอกต่อ");
  const e = await form(rule({}).id); eq(e.s.back(), "leave", "แก้กฎ ไม่ได้แตะ");
});
await test("หลายการกระทำ: เพิ่มแล้วเปิดแก้ทันที · ย้อนโดยไม่เลือก = ไม่เพิ่ม · ขึ้น/ลงสลับลำดับที่บันทึก · ปลายแถวไม่ขยับ · เกิน 20 ไม่รับ · ปุ่มหลักในจอแก้ = เสร็จ (ตรวจข้อนั้นก่อน)", async () => {
  const w = await form(); w.s.next(); w.s.next(); const a = F.newAct(); await w.set((d) => ({ ...d, acts: [...d.acts, a] })); w.s.edit(a.k); eq([w.s.inAct, w.s.openAct], [true, a.k], "เปิดแก้"); w.s.next(); eq([w.s.state.step, w.s.state.problem.key], [3, "rbNeedAct"], "ยังไม่เลือก"); eq([w.s.back(), w.d().acts.length, w.s.state.step], ["moved", 1, 3], "ไม่เพิ่ม");
  const b = F.newAct(); await w.set((d) => ({ ...d, acts: [...d.acts, b] })); w.s.edit(b.k); await w.set((d) => F.setActType(d, b.k, "comment")); w.s.next(); eq(w.s.state.problem.key, "rbNeedText", "ข้อความว่าง"); await w.set((d) => F.editAct(d, b.k, { text: "ก" })); w.s.next(); eq([w.s.inAct, w.s.state.step, w.s.openAct], [false, 3, null], "เสร็จ กลับรายการ");
  await w.set((d) => F.moveAct(d, b.k, -1)); eq([F.moveAct(w.d(), b.k, -1) === w.d(), F.moveAct(w.d(), w.d().acts[1].k, 1) === w.d()], [true, true], "ปลายแถว"); await w.save(); eq(DB.automationRule[0].actions.map((x) => x.type), ["comment", "notify"], "ลำดับ");
  const m = await form(); await m.set((d) => ({ ...d, acts: Array.from({ length: 21 }, () => F.newAct("archive")) })); await m.save(); eq([m.saved.length, m.s.state.problem.key], [0, "rbTooManyActs"], "เกิน 20"); await m.set((d) => ({ ...d, acts: [] })); await m.save(); eq(m.s.state.problem.key, "rbNeedAct", "ไม่มีเลย");
});
await test("กฎที่ไม่มีการ์ด (ตามเวลา · ปุ่มบนบอร์ด): การกระทำที่แอปบอกว่าใช้ไม่ได้ = ตัวที่ runAction จริงล้มเมื่อไม่มีการ์ด ตรงกันทุกชนิด · เงื่อนไขไม่มีผลกับปุ่ม/ตามเวลา ตรงกับโค้ด", async () => {
  const scope = { ...T, boardId: "b1", boardName: "ก", ruleId: "r", ruleName: "ก", actorUserId: null, actor: {} };
  const needs = async (a) => { try { await S.runAction(a, scope, null); return false; } catch (e) { return e.message.includes("ต้องทำกับการ์ด"); } };
  const w = await form(); for (const type of F.ACT_TYPES) for (const p of ACTS[type]) { const a = { ...F.newAct(type), ...p }; eq(F.fits("SCHEDULED", a), !(await needs(F.buildAct(w.d(), a, w.s.words()))), `${type} ${JSON.stringify(p.to ?? "")}`); eq([F.fits("RULE", a), F.fits("CARD_BUTTON", a), F.fits("BOARD_BUTTON", a)], [true, true, F.fits("SCHEDULED", a)], type); }
  if (!SRC_AUTO.includes('let card: RuleCard | null = null;\n  if (rule.kind === "CARD_BUTTON") {') || !SRC_AUTO.includes("await round.run(scope, readActions(rule.actions), null);")) throw new Error("ปุ่มบนบอร์ด/ตามเวลา เริ่มมีการ์ดแล้ว?");
  const part = (a, b) => SRC_AUTO.slice(SRC_AUTO.indexOf(a), SRC_AUTO.indexOf(b)); for (const [k, a, b] of [["RULE", "export async function runForKanbanEvent", "export async function sweepScheduledRules"], ["SCHEDULED", "export async function sweepScheduledRules", "export async function sweepDueDateRules"], ["DUE_DATE", "export async function sweepDueDateRules", "export async function buttonCardIsMirror"], ["CARD_BUTTON", "export async function runButton", "export async function assertButtonRunnable"]]) eq(F.usesConds(k), part(a, b).includes("matchesConditions("), k);
  await w.set((d) => F.setActType(F.setWhen(d, "schedule", []), d.acts[0].k, "archive")); await w.save(); eq([w.saved.length, w.s.state.step, w.s.state.problem.key], [0, 3, "rbNoCardAct"], "ไม่ให้สร้างกฎที่ล้มทุกครั้ง");
  const old = rule({ kind: "SCHEDULED", event: "", scheduleCron: "0 8 * * *" }); const e = await form(old.id); await e.set((d) => ({ ...d, name: "แก้ชื่อ" })); await e.save(); eq(e.saved.length, 1, "กฎเดิมจากเว็บที่เป็นแบบนั้นอยู่แล้ว แก้ชื่อได้");
});

// ───────── บันทึก ─────────
await test("กดบันทึกรัว = คำขอเดียว กฎเดียว · ระหว่างรอผล: ย้อน/ปิด/แก้/เปลี่ยนข้อ/ลอง ไม่มีผล · สำเร็จแล้วแตะซ้ำก็ไม่สร้างใบที่สอง", async () => {
  const w = await form(); let go; net.hold = () => new Promise((ok) => (go = ok)); const p = w.s.save(); void w.s.save(); w.s.next(); await flush(); eq([w.s.state.busy, writes().length], [true, 1], "คำขอเดียว"); const d = w.d(); w.s.set((x) => ({ ...x, name: "z" })); await w.s.tryRun(); eq([w.s.back(), w.d() === d, w.s.state.busy, w.s.state.step, net.asked.filter((q) => q.path.endsWith("dry-run")).length], ["stay", true, true, 1, 0], "ล็อก"); go(); await p; await flush(); void w.s.save(); await flush(); eq([DB.automationRule.length, w.saved.length, writes().length], [1, 1, 1], "กฎเดียว");
});
await test("เน็ตหลุดหลังเซิร์ฟเวอร์ทำไปแล้ว: ส่งซ้ำคีย์เดิม ได้กฎเดียว · ไม่ได้คำตอบเลย = บอกในจอ + เตือนว่าอาจบันทึกแล้ว · กดใหม่เนื้อเดิม = คีย์เดิม · แก้เนื้อแล้วกด = คีย์ใหม่", async () => {
  const w = await form(); let n = 0; net.cut = (q) => (q.m === "POST" && ++n === 1 ? "lost" : null); await w.save(); eq([w.saved.length, DB.automationRule.length, writes().length, new Set(writes().map((q) => q.key)).size], [1, 1, 2, 1], "ส่งซ้ำ");
  net.asked = []; const x = await form(); net.cut = (q) => (q.m === "POST" ? "off" : null); await x.save(); eq([x.s.state.busy, x.s.state.unsure, x.s.state.fail, x.saved.length], [false, true, M.kbTranslate("th", "offline"), 0], "ล้มเห็นในจอ"); net.cut = null; await x.save(); eq([x.saved.length, new Set(writes().map((q) => q.key)).size], [1, 1], "คีย์เดิม");
  net.asked = []; const y = await form(); net.cut = (q) => (q.m === "POST" ? "off" : null); await y.save(); net.cut = null; await y.set((d) => ({ ...d, name: "อีกชื่อ" })); await y.save(); eq(new Set(writes().map((q) => q.key)).size, 2, "คีย์ใหม่");
  net.asked = []; const z = await form(); net.cut = (q) => (q.m === "POST" ? { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } } : null); await z.save(); eq([z.s.state.unsure, z.s.state.fail], [false, "ขัดข้อง"], "ตอบว่าล้ม"); net.cut = null; await z.save(); eq([z.saved.length, new Set(writes().map((q) => q.key)).size], [1, 2], "ได้คำตอบแล้ว = คีย์ใหม่");
});
await test("403 / ไม่มีคำสั่ง / กฎถูกลบไปแล้ว: บอกในจอ + แจ้งผู้เรียกให้ปิดทางเข้า · ปิดจอระหว่างรอแล้วล้ม = ส่งข้อความต่อ ไม่เงียบ · สำเร็จหลังปิด = ไม่ส่งข้อความล้ม", async () => {
  const E = (status, code, en = "x") => ({ status, error: { code, message_th: "ไทย", message_en: en } }); const one = async (e) => { const w = await form(); net.cut = (q) => (q.m === "POST" ? e : null); await w.save(); net.cut = null; return [w.s.state.fail, w.blocked.length, w.s.state.busy, M.blockOf(w.blocked[0] ?? null)]; };
  eq(await one(E(403, "forbidden")), [M.kbTranslate("th", "cannotRules"), 1, false, "denied"], "403"); eq(await one(E(404, "not_found", "No API operation matches this path.")), [M.kbTranslate("th", "rulesMissing"), 1, false, "missing"], "ไม่มีคำสั่ง");
  const r = rule({}); const g = await form(r.id); DB.automationRule = []; await g.set((d) => ({ ...d, name: "x" })); await g.save(); eq([g.s.state.fail, g.saved.length], [M.kbTranslate("th", "ruleGone"), 0], "ถูกลบ"); eq((await form("nope")).s.state.phase, "gone", "เปิดกฎที่ไม่มี");
  for (const [e, late] of [[E(500, "internal"), 1], [null, 0]]) { const w = await form(); let go; net.hold = () => new Promise((ok) => (go = ok)); net.cut = (q) => (q.m === "POST" ? e : null); const p = w.s.save(); await flush(); w.s.dispose(); go(); await p; await flush(); eq(w.late.length, late, "ปิดจอ"); if (late && !(w.late[0].includes("ไม่สำเร็จ") && w.late[0].includes("เข้า เสร็จแล้ว"))) throw new Error(w.late[0]); net.hold = null; net.cut = null; }
});

// ───────── ลองย้อนหลัง ─────────
await test("ลอง: เซิร์ฟเวอร์จริงนับการ์ด · ไม่เขียนอะไรลงฐาน · ไม่มีการ์ดตรง = 0 · วันครบกำหนดมองไปข้างหน้า · ตามเวลา/ปุ่มไม่ส่งคำขอ (เซิร์ฟเวอร์คืนศูนย์เสมอ)", async () => {
  const w = await form(); await w.s.tryRun(); await flush(); eq([w.s.state.dry.result.total, w.s.state.dry.result.cards.map((c) => [c.no, c.title]), DB.writes, DB.automationRule.length], [2, [[1, "เติมถัง"], [2, "ต่อทะเบียนเรือ"]], [], 0], "ย้อน 30 วัน"); eq(net.asked.at(-1).body.days, 30, "30 วัน"); eq(Object.keys(w.s.state.dry.result.cards[0]).sort(), ["id", "no", "title"], "ไม่รับข้อความการกระทำ");
  await w.set((d) => F.addCond(d, F.newCond("label:has", "l2"))); eq(w.s.state.dry, null, "แก้แล้วผลเก่าหาย"); await w.s.tryRun(); await flush(); eq(w.s.state.dry.result, { total: 0, cards: [] }, "ไม่มี"); const u = await form(); await u.set((d) => F.setWhen(d, "due", [])); await u.s.tryRun(); await flush(); eq([u.s.state.dry.result.cards.map((c) => c.title), F.dryLook("DUE_DATE"), F.dryLook("RULE")], [["ถ่ายรูป"], "ahead", "back"], "ข้างหน้า");
  for (const kind of ["SCHEDULED", "CARD_BUTTON", "BOARD_BUTTON"]) { eq(F.dryLook(kind), null, kind); const r = await S.dryRun(T, ADMIN, { boardId: "b1", name: "x", kind, ...(kind === "SCHEDULED" ? { scheduleCron: "0 8 * * *" } : {}), actions: [{ type: "archive" }] }); eq(r, { matched: [], total: 0 }, `เซิร์ฟเวอร์ ${kind}`); } net.asked = []; await w.set((d) => F.setWhen(d, "button", [])); await w.s.tryRun(); await flush(); eq(net.asked.length, 0, "ไม่ส่ง");
});
await test("ลอง: ผลเก่าที่มาช้าไม่ทับหลังแก้ร่าง · กดรัว = ครั้งเดียว · ล้ม = ข้อความ ลองใหม่ได้ · ข้อมูลไม่ครบ = ชี้ขั้น · ของหาย (422) = ชี้ขั้น · ที่อยู่ปิดบังไม่ถูกส่ง", async () => {
  const w = await form(); let go; net.hold = () => new Promise((ok) => (go = ok)); const p = w.s.tryRun(); void w.s.tryRun(); await flush(); eq(net.asked.filter((q) => q.path.endsWith("dry-run")).length, 1, "ครั้งเดียว"); await w.set((d) => F.setHoist(d, "c1")); go(); await p; await flush(); eq(w.s.state.dry, null, "ผลเก่าไม่ขึ้น"); net.hold = null;
  net.cut = (q) => (q.path.endsWith("dry-run") ? { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } } : null); await w.s.tryRun(); await flush(); eq([w.s.state.dry.error, w.s.state.dry.busy], ["ขัดข้อง", false], "ล้ม"); net.cut = null; await w.s.tryRun(); await flush(); eq(w.s.state.dry.error, null, "ลองใหม่");
  DB.kanbanColumn = DB.kanbanColumn.filter((c) => c.id !== "c1"); await w.s.tryRun(); await flush(); eq([w.s.state.step, w.s.state.problem.key], [1, "rbGoneColumn"], "422"); await w.set((d) => F.setActType(d, d.acts[0].k, "assign")); await w.s.tryRun(); eq([w.s.state.step, w.s.state.problem.key], [3, "rbNeedPerson"], "ไม่ครบ");
  net.assistant = true; const r = rule({ actions: [{ type: "webhook", params: { url: SECRET } }] }); const m = await form(r.id); net.asked = []; await m.s.tryRun(); await flush(); eq([net.asked.length, m.s.state.dry.error], [0, M.kbTranslate("th", "rbDryMasked")], "ปิดบัง");
});


// ───────── R1: ค1–ค4 · ช่องวันที่ · กฎที่ไม่มีการ์ด ─────────
const FT = { f1: "TEXT", f2: "NUMBER", f3: "CHECKBOX", f4: "SELECT", f5: "DATE" };
const withField = async (cond) => { const r = rule({ conditions: [{ field: "custom_field", ...cond }] }); const w = await form(r.id); await w.s.need("fields"); await flush(); return { r, w, c: () => w.d().conds[0] }; };
/** การ์ดใบไหนตรงเงื่อนไขของร่างนี้ ตามตัวประเมินจริงของเซิร์ฟเวอร์ */
const hits = async (w) => { await w.s.tryRun(); await flush(); return w.s.state.dry.result.cards.map((x) => x.id).sort(); };
await test("ค2 ผลลอง: บอกว่า 'ตรงเงื่อนไข' ในการ์ดกลุ่มไหน ไม่อ้างว่ากฎจะทำงานกี่ครั้ง · ชนเพดานจริงของเซิร์ฟเวอร์ (take ของ dryRun) = 'N ใบขึ้นไป' รวมยอดที่เหลือ · เซิร์ฟเวอร์นับใบที่เหตุการณ์ไม่เกิดจริง และใบที่เสร็จแล้วของกฎกำหนดส่ง", async () => {
  const body = SRC_AUTO.slice(SRC_AUTO.indexOf("export async function dryRun("), SRC_AUTO.indexOf("รันจริงจาก event")); eq(Number(/take: (\d+)/.exec(body)[1]), F.DRY_MAX, "เพดานเท่าโค้ดจริง");
  const t = (l) => (k, v) => M.kbTranslate(l, k, v); const w = await form();
  for (const [k, word] of [["completed", "มีความเคลื่อนไหว"], ["created", "สร้างใน"], ["due", "ครบกำหนดใน"]]) { const d = F.setWhen(w.d(), k, []); const s = F.drySay(d, 12, t("th")); if (!s.includes("ตรงเงื่อนไข 12 ใบ") || !s.includes(word) || /ทำงานกับ|จะโดน|ขึ้นไป/.test(s)) throw new Error(s); if (/would run/i.test(F.drySay(d, 12, t("en")))) throw new Error("en"); }
  eq([199, 200, 201].map((n) => F.drySay(w.d(), n, t("th")).includes("ใบขึ้นไป")), [false, true, true], "เพดาน"); eq([F.dryCount(180, 200, t("th")), F.dryCount(5, 25, t("th")), F.dryCount(180, 200, t("en"))], ["180 ใบขึ้นไป", "5 ใบ", "at least 180 cards"], "ที่เหลือ"); for (const k of ["rbTriedBack", "rbTriedNew", "rbTriedAhead", "rbTryShow"]) if (/จะทำงาน|จะโดน/.test(M.kbTranslate("th", k))) throw new Error(k); if (!M.kbTranslate("th", "rbTriedNote").includes(String(F.DRY_MAX))) throw new Error("ข้อความไม่ตรงเพดาน");
  // เหตุที่ต้องใช้คำนี้: เซิร์ฟเวอร์จริงนับการ์ดที่ยังไม่เสร็จของกฎ "งานเสร็จ" และใบที่เสร็จแล้วของกฎกำหนดส่ง (คำขอเซิร์ฟเวอร์ 18 19 — แก้แล้วข้อนี้จะแดงให้กลับมาแก้คำ)
  await w.set((d) => F.setWhen(d, "completed", [])); eq(await hits(w), ["k1", "k2", "k3"], "ไม่ดูเหตุการณ์"); DB.kanbanCard.find((c) => c.id === "k3").completedAt = new Date(); await w.set((d) => F.setWhen(d, "due", [])); eq(await hits(w), ["k3"], "ใบที่เสร็จแล้ว");
  const big = await form(); DB.kanbanCard = Array.from({ length: 200 }, (_, i) => ({ ...DB.kanbanCard[0], id: `z${i}`, columnId: "c3" })); await big.s.tryRun(); await flush(); eq(F.drySay(big.d(), big.s.state.dry.result.total, t("th")).includes("200 ใบขึ้นไป"), true, "200 จริง");
});
await test("ค3 การ์ดที่ยังไม่เคยกรอก: เซิร์ฟเวอร์จริงไม่นับ 'ไม่ได้ติ๊ก'/'ไม่เท่ากับ' → จอบอกตรงข้อนั้น · แบบอื่นไม่บอกพร่ำเพรื่อ", async () => {
  const val = (cardId, fieldId, o) => ({ cardId, fieldId, tenantId: "t", valueText: null, valueNumber: null, valueDate: null, valueBool: null, valueOption: null, field: { type: FT[fieldId] }, ...o }); DB.kanbanCustomFieldValue = [val("k1", "f3", { valueBool: false }), val("k1", "f1", { valueText: "ก" })];
  const go = async (id, op, value, vtype) => { const w = await form(); await w.set((d) => ({ ...F.setWhen(d, "completed", []), conds: [{ ...F.newCond("custom_field", value, id, vtype), op }] })); return [await hits(w), F.skipsBlank(w.d().conds[0], FT[id])]; };
  eq([await go("f3", "eq", "false", "boolean"), await go("f1", "neq", "ข", "string")], [[["k1"], true], [["k1"], true]], "k2 k3 ไม่เคยกรอก = ไม่ตรง"); eq([await go("f3", "eq", "true", "boolean"), await go("f1", "contains", "ก", "string"), await go("f1", "eq", "ก", "string")].map((x) => x[1]), [false, false, false], "ไม่บอก");
  eq([F.skipsBlank({ ...F.newCond("custom_field", "false", "f3"), op: "eq" }, "CHECKBOX"), F.skipsBlank({ ...F.newCond("custom_field", "false", "f1"), op: "eq" }, "TEXT"), F.skipsBlank({ ...F.newCond("column:is_not", "c1") }, null)], [true, false, false], "ดูชนิดช่อง ไม่ใช่ตัวอักษร");
  const ui = readFileSync(join(SRC, "ruleSteps.tsx"), "utf8"); if (!/skipsBlank\(c, type\) \? <Hint[^>]+rbSkipsBlank/.test(ui)) throw new Error("จอไม่แสดง");
});
await test("ค4 กฎจากเว็บ (เว็บเก็บทุกค่าเป็นข้อความ): ช่องติ๊กเป็น ติ๊กไว้/ไม่ได้ติ๊ก ทั้งในข้อและกล่องสรุป · เปิดแล้วบันทึก/เลือกค่าเดิม = ก้อนเดิม · เลือกใหม่ = true/false จริง · ช่องตัวเลขที่เป็นข้อความพิมพ์ abc ไม่ผ่าน", async () => {
  const web = readFileSync(join(SERVER, "src/components/kanban/AutomationBuilder.tsx"), "utf8"); if (!web.includes("value: { fieldId: c.fieldId, value: c.value }")) throw new Error("เว็บเปลี่ยนวิธีเก็บ");
  const raw = { op: "eq", value: { fieldId: "f3", value: "true" } }; const a = await withField(raw); const say = () => F.condSay(a.c(), a.w.s.words()); eq([a.c().vtype, F.isTick(a.c(), a.w.s.words().kind("f3")), say()], ["string", true, "จ่ายแล้ว เท่ากับ ติ๊กไว้"], "แสดง");
  await a.w.set((d) => F.editField(d, d.conds[0].k, { value: "true" }, "CHECKBOX")); eq([a.w.s.dirty, a.c().raw !== null], [false, true], "เลือกค่าเดิมไม่ถือว่าแก้"); await a.w.save(); eq([a.w.saved[0][1], writes().length, stored(a.r.id).conditions[0].value], [true, 0, raw.value], "ไป-กลับ");
  const b = await withField(raw); await b.w.set((d) => F.editField(d, d.conds[0].k, { value: "false" }, "CHECKBOX")); eq(F.condSay(b.c(), b.w.s.words()), "จ่ายแล้ว เท่ากับ ไม่ได้ติ๊ก", "เปลี่ยน"); await b.w.save(); eq(stored(b.r.id).conditions[0], { field: "custom_field", op: "eq", value: { fieldId: "f3", value: false } }, "ชนิดจริง");
  const odd = await withField({ op: "eq", value: { fieldId: "f3", value: "ใช่" } }); eq(F.condSay(odd.c(), odd.w.s.words()), "จ่ายแล้ว เท่ากับ ใช่", "ค่าประหลาดแสดงตามจริง"); await odd.w.set((d) => F.editField(d, d.conds[0].k, { op: "neq" }, "CHECKBOX")); await odd.w.save(); eq([odd.w.saved.length, odd.w.s.state.problem.key], [0, "rbNeedValue"], "ไม่แปลงเงียบเป็นไม่ติ๊ก");
  const n = await withField({ op: "gt", value: { fieldId: "f2", value: "1500" } }); net.asked = []; await n.w.set((d) => F.editField(d, d.conds[0].k, { value: "abc" }, "NUMBER")); await n.w.save(); eq([writes().length, n.w.s.state.problem.key], [0, "rbNeedNumber"], "abc"); await n.w.set((d) => F.editField(d, d.conds[0].k, { value: "2000" }, "NUMBER")); await n.w.save(); eq(stored(n.r.id).conditions[0].value.value, 2000, "ตัวเลข");
  const ui = readFileSync(join(SRC, "ruleSteps.tsx"), "utf8"); if (/vtype === "boolean"/.test(ui) || !ui.includes(") : tick || (type")) throw new Error("จอยังตัดสินจากชนิดค่า ไม่ใช่ชนิดช่อง");
});
await test("ช่องวันที่: เลือก 'มีคำว่า' ได้อย่างเดียว และเซิร์ฟเวอร์จริงจับได้ · มากกว่า/น้อยกว่า/เท่ากับวัน ไม่มีทางตรง (จึงไม่ให้เลือก) · เลือกช่องเดิมซ้ำไม่ล้างค่า", async () => {
  eq(F.OPS_OF.DATE, ["contains"], "ตัวเทียบ"); DB.kanbanCustomFieldValue = [{ cardId: "k2", fieldId: "f5", tenantId: "t", valueText: null, valueNumber: null, valueDate: new Date("2026-12-05T00:00:00Z"), valueBool: null, valueOption: null }];
  const w = await form(); await w.set((d) => F.pickField(F.setWhen(d, "completed", []), undefined, "f5", "DATE")); eq([w.d().conds[0].op, w.d().conds[0].vtype], ["contains", "string"], "ค่าเริ่ม"); const k = w.d().conds[0].k; const go = async (p) => { await w.set((d) => F.editCond(d, k, p)); return hits(w); };
  eq([await go({ value: "2026-12" }), await go({ value: "2026-12-05" }), await go({ value: "2026-11" })], [["k2"], ["k2"], []], "มีคำว่า"); eq([await go({ op: "gt", value: "2020-01-01" }), await go({ op: "lt", value: "2030-01-01" }), await go({ op: "eq", value: "2026-12-05" })], [[], [], []], "ใช้ไม่ได้จริง");
  const d = w.d(); eq(F.pickField(d, k, "f5", "DATE") === d, true, "ช่องเดิม"); eq([F.pickField(d, k, "f3", "CHECKBOX").conds[0]].map((c) => [c.op, c.value, c.vtype]), [["eq", "true", "boolean"]], "เปลี่ยนช่อง");
});
await test("กฎที่ไม่มีการ์ด: ข้อความที่อ้าง {ชื่อการ์ด} (เซิร์ฟเวอร์ไม่แทนให้ตอนไม่มีการ์ด) = ไม่ให้ไปต่อพร้อมบอก · กฎเดิมจากเว็บเปิด/แก้ชื่อได้แต่จอเตือนข้อนั้น · กฎที่มีการ์ดไม่เตือน", async () => {
  if (!SRC_AUTO.includes('if (!card) return text.replaceAll("{บอร์ด}", scope.boardName);')) throw new Error("fillTemplate เปลี่ยน"); for (const v of F.CARD_VARS) if (!SRC_AUTO.includes(v)) throw new Error(v);
  const w = await form(); await w.set((d) => F.editAct(d, d.acts[0].k, { message: "ดู {ชื่อการ์ด}" })); eq(F.cardless(w.d(), w.d().acts[0], w.s.words()), null, "มีการ์ด"); await w.set((d) => F.setWhen(d, "schedule", [])); await w.save(); eq([w.saved.length, w.s.state.step, w.s.state.problem.key, w.s.state.problem.vars.card], [0, 3, "rbNoCardVar", "{ชื่อการ์ด}"], "ตามเวลา");
  await w.set((d) => F.editAct(F.setActType(d, d.acts[0].k, "create_card"), d.acts[0].k, { boardId: "b2", title: "ตาม {เลขการ์ด}" })); await w.save(); eq(w.s.state.problem.key, "rbNoCardVar", "ชื่อการ์ดใหม่"); await w.set((d) => F.editAct(d, d.acts[0].k, { title: "ตามงาน {บอร์ด}" })); await w.save(); eq(w.saved.length, 1, "แก้แล้วผ่าน");
  const old = await form(rule({ kind: "SCHEDULED", event: "", scheduleCron: "0 8 * * *", actions: [{ type: "notify", params: { to: "assignees", message: "x" } }] }).id); eq(F.cardless(old.d(), old.d().acts[0], old.s.words()).key, "rbNoCardWho", "เตือน"); await old.set((d) => ({ ...d, name: "ใหม่" })); await old.save(); eq(old.saved.length, 1, "แก้ชื่อได้");
});
await test("ค1 (store): สำเร็จแล้วไม่ล็อก — ย้อน = ออกได้ ไม่ถาม · กดซ้ำ/แก้/ลอง ไม่มีผล · ล้มตอนผู้ใช้อยู่จออื่น = ฝากข้อความ และจอนี้ใช้ต่อได้ · ล้มตอนอยู่จอนี้ = ไม่ฝากซ้ำ · ปิดจอ = ไม่เก็บก้อนคำขอ", async () => {
  const w = await form(); await w.set((d) => ({ ...d, name: "ก" })); await w.save(); eq([w.s.state.busy, w.s.state.done, w.s.back(), w.s.state.ask], [false, true, "leave", false], "สำเร็จ"); const n = net.asked.length, d = w.d(); w.s.next(); w.s.set((x) => ({ ...x, name: "z" })); await w.s.tryRun(); await flush(); eq([net.asked.length, w.d() === d, w.saved.length], [n, true, 1], "ไม่มีอะไรส่งได้อีก");
  for (const [front, late] of [[false, 1], [true, 0]]) for (const cut of ["off", { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } }]) { const x = await form(); x.front = front; net.cut = (q) => (q.m === "POST" ? cut : null); await x.save(); net.cut = null; eq([x.late.length, x.s.state.busy, !!x.s.state.fail, x.s.back()], [late, false, true, "leave"], `${front} ${typeof cut}`); }
  const y = await form(); net.cut = (q) => (q.m === "POST" ? "off" : null); await y.set((x) => F.editAct(F.setActType(x, x.acts[0].k, "webhook"), x.acts[0].k, { url: SECRET })); await y.save(); net.cut = null; eq(JSON.stringify(y.s.sent).includes("SECRET"), true, "ยังไม่รู้ผล = จำไว้ส่งซ้ำ"); y.s.dispose(); eq(y.s.sent, null, "ปิดจอ");
});

// ───────── React จริง: useRuleForm ตัวที่จอใช้ ─────────
const H = await reactHost({ build, src: SRC, mobile: join(HERE, ".."), files: ["useRuleForm", "bus", "ruleFormStore", "ruleForm"] });
const screen = async (o = {}) => { const s = { left: 0, changed: 0 }; const off = H.M.onChanged("board", "b1", () => s.changed++); await H.focus(true); H.M.takeWord("u:t:b1"); s.r = await H.mount(H.M.useRuleForm, { ruleId: null, boardId: "b1", boardName: "งานร้าน", sys: "s", tenantId: "t", leave: () => s.left++, ...o }, 60); s.f = () => s.r.value; s.word = () => H.M.takeWord("u:t:b1"); s.close = async () => { off(); await s.r.unmount(); }; return s; };
const slow = () => { const g = {}; net.hold = (q) => (q.path.endsWith("rules") ? new Promise((ok) => (g.go = ok)) : null); return g; };
const listen = () => { const got = []; const off = H.M.onLate("u:t", null, (l) => got.push(...l.map((x) => x.text))); off(); return got; };
await test("จอสร้างกฎด้วย React จริง: เปิด แก้ ถัดไป — จำนวนครั้งที่วาดมีเพดานและนิ่งเมื่อไม่มีใครทำอะไร · พ่อวาดซ้ำไม่โหลดซ้ำ · บันทึกตอนอยู่ข้างหน้า = ออกจากจอครั้งเดียว + ฝากคำ + บอกจออื่นให้โหลดใหม่", async () => {
  const s = await screen(); const n0 = s.r.renders; await settle(120); if (s.r.error || n0 > 8 || s.r.renders !== n0) throw new Error(`วาด ${n0}→${s.r.renders} ${s.r.error?.message ?? ""}`); eq(s.f().state.phase, "ready", "พร้อม"); const asked = net.asked.length; await s.r.set({ ruleId: null, boardId: "b1", boardName: "งานร้าน", sys: "s", tenantId: "t", leave: () => s.left++ }); eq([s.r.renders - n0, net.asked.length], [1, asked], "พ่อวาดซ้ำ");
  s.f().store.set((d) => H.M.setWhen(d, "created", [])); await settle(); eq(s.f().state.draft.event, "kanban.card.created", "ถึงจอ"); await s.f().store.save(); await settle(); eq([s.left, s.changed, s.word()?.key, DB.automationRule.length], [1, 1, "ruleSaved", 1], "บันทึก"); await s.close();
});
await test("ค1 React จริง: ไปจออื่นระหว่าง 'กำลังบันทึก…' แล้วสำเร็จ = ไม่สั่งถอยจอของคนอื่น มีคำฝากให้จอรายการ · กลับมาจอนี้ = ออกเอง ปุ่มไม่ค้าง · ปิดจอไปแล้ว (สลับร้าน) สำเร็จ = ไม่สั่งถอยเลย", async () => {
  let g = slow(); const s = await screen(); const p = s.f().store.save(); await settle(); eq([s.f().state.busy, s.left], [true, 0], "กำลังบันทึก"); await H.focus(false); g.go(); await p; await settle(); eq([s.left, s.f().state.busy, s.f().state.done, s.changed, s.word()?.key], [0, false, true, 1, "ruleSaved"], "อยู่จออื่น"); eq(s.f().store.back(), "leave", "ปิดเองได้"); await H.focus(true); eq([s.left, s.word()?.key], [1, "ruleSaved"], "กลับมา"); await s.close();
  g = slow(); const u = await screen(); const q = u.f().store.save(); await settle(); await u.r.unmount(); g.go(); await q; await settle(); eq([u.left, u.changed, u.word()?.key], [0, 1, "ruleSaved"], "ถอดไปแล้ว"); await u.close();
});
await test("ค1 React จริง: ล้มตอนอยู่จออื่น = ส่งต่อผ่านบัสให้จอที่อยู่ข้างหน้า · กลับมาจอนี้ก่อน = เห็นในจอ ไม่บอกซ้ำที่จอถัดไป · ปิดจอแล้วล้ม = บัสครั้งเดียว · อยู่จอนี้ = ไม่เข้าบัส", async () => {
  const bad = { status: 500, error: { code: "internal", message_th: "ขัดข้อง", message_en: "x" } }; const run = async (away, back) => { net.cut = (q) => (q.m === "POST" ? bad : null); const g = slow(); const s = await screen(); const p = s.f().store.save(); await settle(); if (away === "gone") await s.r.unmount(); else if (away) await H.focus(false); g.go(); await p; await settle(); if (back) await H.focus(true); const out = [listen().length, s.left, away === "gone" ? null : [s.f().state.busy, !!s.f().state.fail]]; net.cut = null; await s.close(); return out; };
  eq([await run(true, false), await run(true, true), await run("gone", false), await run(false, false)], [[1, 0, [false, true]], [0, 0, [false, true]], [1, 0, null], [0, 0, [false, true]]], "ปลายทาง");
});

// ───────── รายการให้เลือก · ข้อความ · ทะเบียน ─────────
await test("รายการให้เลือก: โหลดครั้งเดียวเมื่อใช้ · ล้มแล้วไม่ยิงเอง ลองใหม่ได้ · ชื่อที่ยังไม่รู้/ไม่อยู่บนบอร์ดมีคำบอก ไม่ใช่รหัส · คอลัมน์ของบอร์ดอื่นแยกตามบอร์ด · โหลดจอล้มลองใหม่ได้", async () => {
  const r = rule({ conditions: [{ field: "label", op: "has", value: "l9" }], actions: [{ type: "create_card", params: { boardId: "b2", columnId: "x1", title: "ก" } }] }); const w = await form(r.id); const n = w.s.words(); eq([n.name("labels", "l9"), n.name("boards", "b2"), n.name("cols:b2", "x1"), n.name("people", "u1")], ["ไม่อยู่บนบอร์ดแล้ว", "งานขาย", "ลูกค้าใหม่", "กำลังโหลด…"], "ชื่อ");
  const c = net.asked.length; await w.s.need("labels"); await w.s.need("labels", true); eq(net.asked.length, c, "ไม่ซ้ำ"); net.cut = (q) => (q.path.endsWith("/fields") ? "off" : null); await w.s.need("fields"); await w.s.need("fields"); eq([net.asked.length, w.s.slot("fields").error !== null], [c + 1, true], "ล้มแล้วไม่ยิงเอง"); net.cut = null; await w.s.need("fields", true); eq(w.s.slot("fields").items.map((x) => [x.type, x.choices.length]), [["TEXT", 0], ["NUMBER", 0], ["CHECKBOX", 0], ["SELECT", 2], ["DATE", 0]], "ลองใหม่");
  net.cut = () => "off"; const f = await form(r.id); eq([f.s.state.phase, f.s.back()], ["fail", "leave"], "โหลดล้ม"); net.cut = null; await f.s.load(); await flush(); eq(f.s.state.phase, "ready", "ลองใหม่");
  const x = await form(); await x.set((d) => F.setHoist(d, "c9")); eq(F.autoName(x.d(), x.s.words()).includes("ไม่อยู่บนบอร์ด"), false, "ชื่อเดาไม่ใส่คำแทน"); eq(F.autoMessage(x.d(), x.s.words()), "{ชื่อการ์ด} ถูกย้ายคอลัมน์", "ข้อความเดาไม่ใส่คำแทน");
});
await test("ข้อความ: ทุกคีย์ rb* สองภาษา ตัวแปรตรงกัน · อังกฤษไม่มีไทยปน · ไม่มีคำว่า Shark · ข้อความที่แอปเดาใช้ตัวแปรที่เซิร์ฟเวอร์แทนจริง (fillTemplate)", async () => {
  const keys = [...readFileSync(join(SRC, "strings.ts"), "utf8").matchAll(/^ {2}(rb\w+): "/gm)].map((m) => m[1]); const uniq = [...new Set(keys)]; eq([keys.length, uniq.length > 200], [uniq.length * 2, true], "คู่กัน");
  for (const k of uniq) { const [a, b] = ["th", "en"].map((l) => M.kbTranslate(l, k)); if (/shark/i.test(a + b)) throw new Error(k); if (/[฀-๿]/.test(b)) throw new Error(`en ${k}`); if (/[฀-๿]/.test(a) === false && !/^[{}\w ]+$/.test(a)) throw new Error(`th ${k}`); const v = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort(); eq(v(a), v(b), k); }
  if (!SRC_AUTO.includes(`const CARD_TITLE_VAR = "${F.CARD_VAR}"`)) throw new Error("ตัวแปรชื่อการ์ดเปลี่ยน");
  for (const lang of ["th", "en"]) { globalThis.__lang = lang; const w = await form(); for (const k of [...F.WHEN_MAIN, ...F.WHEN_MORE]) { const d = F.setWhen(w.d(), k, DB.kanbanColumn); const words = w.s.words(); const all = [F.autoName(d, words), F.autoMessage(d, words), F.whenSay(d, words)]; for (const s of all) if (!s || /\{(?!ชื่อการ์ด)/.test(s) || /undefined|rb[A-Z]/.test(s)) throw new Error(`${lang} ${k}: ${s}`); if (F.hasCard(d.kind) !== all[1].includes(F.CARD_VAR)) throw new Error(`${k} ตัวแปรการ์ด: ${all[1]}`); } }
});
await test("ทะเบียน: คำสั่งที่จอเรียกเปิดในประตูแอปทุกตัว รับทุกช่องที่ส่ง · สร้าง/แก้ = write (ไม่ต้อง confirm) · ลอง = อ่านอย่างเดียว · คำขอมีร้าน/ระบบ/คีย์", async () => {
  const open = KANBAN_APP_ACCESS.open; for (const id of ["automation.rules.list", "automation.rules.create", "automation.rules.update", "automation.rules.dryRun", "fields.list", "labels.list", "templates.cards.list", "boards.get", "boards.list"]) if (!open[id]) throw new Error(`ปิด ${id}`);
  for (const id of ["automation.rules.create", "automation.rules.update"]) { eq(open[id].input.split(" ").sort(), ["actions", "conditions", "dueOffsetDays", "event", "kind", "name", "scheduleCron"], id); eq([op(id).kind, open[id].fields ?? null], ["write", null], id); } eq([op("automation.rules.dryRun").kind, open["automation.rules.dryRun"].input.includes("days")], ["read", true], "ลอง"); eq([op("fields.list").path, op("templates.cards.list").path], ["/boards/{id}/fields", "/boards/{id}/card-templates"], "ทาง");
  const w = await form(); await w.save(); const q = writes()[0]; eq([q.m, q.path, q.h["x-tenant-id"], q.h["X-Shark-System"], !!q.key], ["POST", "/boards/b1/automation/rules", "t", "s", true], "คำขอ"); M.leaveWord("o:b1", "ruleSaved", "ก"); eq([M.takeWord("o:b2"), M.takeWord("o:b1"), M.takeWord("o:b1")], [null, { key: "ruleSaved", name: "ก" }, null], "คำฝากถึงรายการของบอร์ดเดิม ครั้งเดียว"); M.leaveWord("o:b1", "ruleSaved", "ก", 0); eq([M.takeWord("o:b1", M.WORD_MS + 1), M.takeWord("o:b1", 0)], [null, null], "ข่าวเก่าไม่ขึ้น");
});

const failed = results.filter((r) => !r.ok);
console.log("JSON_SUMMARY " + JSON.stringify({ suite: "kanban-k7c-logic", server: SERVER.split("/").at(-1), total: results.length, pass: results.length - failed.length, fail: failed.length, failed: failed.map((f) => f.name) }));
process.exit(failed.length ? 1 : 0);
