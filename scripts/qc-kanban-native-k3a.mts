// QC — บอร์ดงาน ใบ K3a (โครงการ native + API/MCP): (1) รายการกฎอัตโนมัติไม่เผยที่อยู่เว็บฮุคให้คนที่ไม่ใช่ผู้ตั้งกฎ (2) op ใหม่ `boards.assignees.list`
// เกณฑ์: ledger/native-plan/kanban-briefs/K3-risk-table.md ข้อ ร2 + ข้อ 3 · CONTRACT ข้อ 3
//
// ผู้เรียก 4 ทาง (โค้ดจริงทั้งหมด): `rest` = คีย์ API ที่ /api/v1/kanban · `app` = ประตูแอป · `prop` = คนยืนยันข้อเสนอ · `tool` = ทางที่เลขา/MCP เรียก (`runKanbanTool`)
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-nk3a-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-kanban-native-k3a.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 700) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-nk3a-${rand}`;
const HOOK = `hook-${rand}`; // ส่วนลับของที่อยู่เว็บฮุค — โฮสต์ .invalid ไม่มีทางยิงถึงใคร
const URL_ = `https://${HOOK}.invalid/T0KEN${rand}`;
const HIDDEN = `ลับ${rand}`;
const PHONE = "0812345678";
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; text: string };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { KANBAN_OPS } = (await import("@/lib/modules/kanban/api/registry" as string)) as { KANBAN_OPS: Any[] };
  const { KANBAN_APP_ACCESS } = (await import("@/lib/modules/kanban/api/app-access" as string)) as Any;
  const { appAccessProblems } = (await import("@/lib/api/app-access" as string)) as Any;
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run" as string)) as Any;
  const { mapError } = (await import("@/lib/api/respond" as string)) as Any;
  const { userActor, runKanbanTool } = (await import("@/lib/ai/kanban-ops" as string)) as Any;
  const { SKILLS } = (await import("@/lib/ai/skills" as string)) as { SKILLS: Any[] };
  const { assertAssignable } = (await import("@/lib/modules/kanban/cards" as string)) as Any;
  const boardOps = (await import("@/lib/modules/kanban/api/ops/boards" as string)) as Any;

  // ═══ ร้าน · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NK3A ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const SYS = (await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`)).id as string;
  const SYS2 = (await P.appSystem.create({ data: { tenantId: T, type: "KANBAN", name: `บอร์ดงานสอง ${rand}` } })).id as string;
  const SYSB = (await createSystem(TB, "KANBAN", `บอร์ดงาน b ${rand}`)).id as string;
  const ALL = Object.fromEntries([...new Set(KANBAN_OPS.map((o) => o.action as string))].map((a) => [a, true]));
  const perms = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
  type P1 = { id: string; role: string; permissions: Any; tok: string; email: string };
  const who = {} as Record<string, P1>;
  const mkPerson = async (key: string, role: string, permissions: Any, o: { tenantId?: string; accepted?: boolean; name?: string | null } = {}) => {
    const email = `${TAG}-${key}@qc.invalid`;
    const u = await P.user.create({ data: { email, name: o.name === undefined ? `คน ${key} ${rand}` : o.name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: o.tenantId ?? T, role, permissions, unitAccess: [], acceptedAt: o.accepted === false ? null : new Date() } });
    who[key] = { id: u.id, role, permissions, email, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("mgr", "MANAGER", {});
  await mkPerson("adm", "STAFF", ALL); // ผู้ดูแลบอร์ด + มีสิทธิ์ตั้งกฎ
  await mkPerson("admR", "STAFF", perms("kanban.board.read")); // ผู้ดูแลบอร์ด แต่ไม่มีสิทธิ์ตั้งกฎ
  await mkPerson("ed", "STAFF", ALL); // มีสิทธิ์ตั้งกฎ แต่เป็นแค่ผู้แก้ไขบอร์ด
  await mkPerson("vw", "STAFF", perms("kanban.board.read")); // ผู้ดู (บอร์ดทั้งร้าน)
  await mkPerson("bare", "STAFF", {});
  await mkPerson("invited", "STAFF", ALL, { accepted: false });
  await mkPerson("noname", "STAFF", {}, { name: null });
  await mkPerson("noname2", "STAFF", {}, { name: "  " });
  await mkPerson("mailname", "STAFF", {}, { name: `${TAG}-mailname@qc.invalid` });
  await mkPerson("telname", "STAFF", {}, { name: "081-234-5678" });
  await mkPerson("out", "OWNER", {}, { tenantId: TB });
  const uid = Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v.id])) as Record<string, string>;
  await P.userPhone.create({ data: { userId: uid.vw, phone: `+66${rand}${PHONE}`.slice(0, 20), verifiedAt: new Date() } }).catch(() => null);

  // ═══ บอร์ด + กฎ ═══
  const mkBoard = async (tenantId: string, systemId: string, name: string, visibility: string) => {
    const base = { tenantId, systemId };
    const b = await P.kanbanBoard.create({ data: { ...base, name: `${name} ${rand}`, visibility, cardNoSeq: 1 } });
    const col = await P.kanbanColumn.create({ data: { ...base, boardId: b.id, name: "รอทำ", position: "a0" } });
    const card = await P.kanbanCard.create({ data: { ...base, boardId: b.id, columnId: col.id, title: `งาน ${name}`, position: "a0V", cardNo: 1 } });
    const rule = (n: string, kind: string, enabled: boolean) => P.automationRule.create({ data: { ...base, boardId: b.id, name: n, kind, event: kind === "RULE" ? "kanban.card.created" : "", conditions: [], actions: [{ type: "webhook", params: { url: URL_ } }], actionType: "NOTIFY", actionConfig: {}, enabled } });
    const r = await rule("กฎยิงออก", "RULE", false);
    const btn = await rule("ปุ่มยิงออก", "CARD_BUTTON", true);
    return { id: b.id as string, col: col.id as string, card: card.id as string, rule: r.id as string, btn: btn.id as string };
  };
  const M = await mkBoard(T, SYS, "หลัก", "TENANT");
  const X = await mkBoard(T, SYS, HIDDEN, "PRIVATE");
  const S2 = await mkBoard(T, SYS2, "ระบบสอง", "TENANT");
  const Z = await mkBoard(TB, SYSB, "ร้านอื่น", "TENANT");
  await P.kanbanBoardMember.createMany({ data: [["adm", "ADMIN"], ["admR", "ADMIN"], ["ed", "EDITOR"]].map(([n, role]) => ({ tenantId: T, boardId: M.id, userId: uid[n!], role })) });
  await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: X.id, userId: uid.vw, role: "VIEWER" } }); // ผู้ดูที่ถูกเชิญเข้าบอร์ดลับ

  const mkKey = async (scopes: string[], tenantId = T, systemId = SYS) => { const k = await ak.createApiKey({ tenantId }, `${TAG} key`, { scopes, systemId, createdById: tenantId === T ? uid.owner : uid.out }); KEY_IDS.push(k.id); return { raw: k.rawKey as string }; };
  const kRead = await mkKey(expandBundles(["kanban-read"]));
  const kEdit = await mkKey(expandBundles(["kanban-edit"]));
  const kAdmin = await mkKey(expandBundles(["kanban-admin"]));
  const kAuto = await mkKey(["kanban.board.read", "kanban.automation.manage"]); // ตั้งกฎได้แต่ไม่ใช่ผู้ดูแลบอร์ด
  const kMem = await mkKey(["kanban.board.read", "kanban.board.member.manage"]); // ผู้ดูแลบอร์ดแต่ตั้งกฎไม่ได้
  const kSys2 = await mkKey(expandBundles(["kanban-admin"]), T, SYS2);
  const kFar = await mkKey(expandBundles(["kanban-admin"]), TB, SYSB);

  // ═══ ผู้เรียก ═══
  let seq = 0;
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text }; };
  const init = (method: string, headers: Record<string, string>, body: unknown) => {
    if (method !== "GET") headers["idempotency-key"] = `${TAG}-${++seq}`;
    if (body !== undefined) headers["content-type"] = "application/json";
    return { method, headers, body: body === undefined ? undefined : JSON.stringify(body) };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const rest = async (key: { raw: string }, method: string, path: string, body?: unknown) => shape(await v1[method](new Request(`http://x/api/v1/kanban${path}`, init(method, { authorization: `Bearer ${key.raw}` }, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const app = async (name: string, method: string, path: string, body?: unknown) => shape(await gw[method](new Request(`http://x/api/mobile/v1/kanban${path}`, init(method, { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS }, body)), { params: Promise.resolve({ module: "kanban", path: segs(path) }) }));
  const mctx = (name: string) => ({ role: who[name]!.role, unitAccess: [], permissions: who[name]!.permissions });
  const prop = async (name: string, opId: string, params: Any, input: unknown): Promise<Res> => {
    const op = KANBAN_OPS.find((o) => o.id === opId)!;
    const v = validateOpInput(op, input); if (!v.ok) return { status: 422, data: undefined, code: "validation", msg: cut(v.details), text: "" };
    try { const r = await runOpAsActor(op, userActor(T, SYS, mctx(name), uid[name]), { input: v.input, params, requestId: TAG }); return { status: 200, data: r.data, text: JSON.stringify(r.data) }; }
    catch (e) { const m = mapError(e); return { status: m.status, data: undefined, code: m.code, msg: m.message_th, text: JSON.stringify(m) }; }
  };
  /** ทางของเลขา/MCP · `name` = เชื่อมในนามคน · `null` = คีย์ API */
  const tool = async (name: string | null, toolName: string, args: Any, systemId = SYS): Promise<Any> => runKanbanTool(T, toolName, args, { systemId, viewer: name ? { userId: uid[name], membership: mctx(name) } : null });
  const why = (r: Res) => ({ s: r.status, c: r.code, m: r.msg });
  const leaks = (v: unknown) => JSON.stringify(v).includes(HOOK);
  /** ส่วนลับของที่อยู่ (หลังโดเมน) — โดเมนเห็นได้ตามกติกาของฐาน */
  const secret = (v: unknown) => JSON.stringify(v).includes(`T0KEN${rand}`);
  const NOBOARD = "nosuchboard000000000000";

  // ═══ 1 รายการกฎ ═══
  console.log("\n── 1 รายการกฎอัตโนมัติ ──");
  const rulesOf = (b: string) => `/boards/${b}/automation/rules`;
  {
    for (const [n, k] of [["kanban-read", kRead], ["kanban-edit", kEdit], ["ตั้งกฎได้แต่ไม่ใช่ผู้ดูแลบอร์ด", kAuto], ["ผู้ดูแลบอร์ดแต่ตั้งกฎไม่ได้", kMem]] as const) {
      const r = await rest(k, "GET", rulesOf(M.id));
      chk(`NK3A-1.REST.${n}`, `คีย์ ${n} → อ่านกฎได้ แต่ไม่มีที่อยู่เว็บฮุคในคำตอบ (รวม main: ตัวปิดของฐาน)`, r.status === 200 && r.data.length === 2 && !secret(r.text), { ...why(r), leak: secret(r.text) });
    }
    const a = await rest(kAdmin, "GET", rulesOf(M.id));
    chk("NK3A-1.REST.admin", "คีย์ kanban-admin → 200 เห็นกฎครบรวมปลายทาง (คนตั้งกฎต้องเห็นเหมือนหน้าเว็บ)", a.status === 200 && a.data?.length === 2 && leaks(a.data), why(a));
    const [s2, far] = [await rest(kSys2, "GET", rulesOf(M.id)), await rest(kFar, "GET", rulesOf(M.id))];
    const none = await rest(kAdmin, "GET", rulesOf(NOBOARD));
    chk("NK3A-1.REST.far", "คีย์ต่างระบบ / ต่างร้าน → 404 เหมือนบอร์ดที่ไม่มีจริง", none.status === 404 && same(why(s2), why(none)) && same(why(far), why(none)), [why(s2), why(far), why(none)]);

    for (const n of ["vw", "ed", "mgr", "admR"]) {
      const [t, p] = [await tool(n, "kanban_list_rules", { boardId: M.id }), await prop(n, "automation.rules.list", { id: M.id }, {})];
      chk(`NK3A-1.TOOL.${n}`, `เครื่องมือ kanban_list_rules ในนาม ${n} → อ่านได้ ไม่มีที่อยู่เว็บฮุค`, t.mode === "read" && t.result?.length === 2 && p.status === 200 && !secret(t) && !secret(p), [t, why(p)]);
    }
    const tk = await tool(null, "kanban_list_rules", { boardId: M.id });
    chk("NK3A-1.TOOL.key", "เครื่องมือผ่านคีย์ API → อ่านได้ ไม่มีที่อยู่เว็บฮุค", tk.mode === "read" && tk.result?.length === 2 && !secret(tk), tk);
    for (const n of ["owner", "adm"]) {
      const t = await tool(n, "kanban_list_rules", { boardId: M.id });
      chk(`NK3A-1.TOOL.${n}`, `เครื่องมือในนาม ${n} (คนที่เปิดหน้ากฎบนเว็บได้) → อ่านได้ แต่ผู้ช่วยไม่ได้ที่อยู่เว็บฮุค`, t.mode === "read" && t.result?.length === 2 && !secret(t), t);
    }
    const [x1, x0] = [await tool("adm", "kanban_list_rules", { boardId: X.id }), await tool("adm", "kanban_list_rules", { boardId: NOBOARD })];
    chk("NK3A-1.PRIV", "บอร์ดลับที่มองไม่เห็น = ข้อความเดียวกับบอร์ดที่ไม่มีจริง", x1.mode === "error" && same(x1, x0), [x1, x0]);
    const appOk = [await app("owner", "GET", rulesOf(M.id)), await app("adm", "GET", rulesOf(M.id))];
    const appNo: Res[] = []; for (const n of ["vw", "ed", "mgr", "admR", "bare"]) appNo.push(await app(n, "GET", rulesOf(M.id)));
    chk("NK3A-1.APP", "ประตูแอป: เจ้าของ/ผู้ดูแล 200 · ผู้ดู/ผู้แก้/ผู้จัดการ/ไม่มีสิทธิ์ 403 ไม่รั่ว", appOk.every((r) => r.status === 200 && leaks(r.data)) && appNo.every((r) => r.status === 403 && !leaks(r.text)), [...appOk, ...appNo].map(why));
  }

  // ═══ 1b op อื่นที่แตะกฎ/บันทึกการรัน ═══
  {
    const press = await prop("ed", "automation.buttons.run", { id: M.btn }, { cardId: M.card });
    const failed = await P.automationRun.findFirst({ where: { ruleId: M.btn } });
    chk("NK3A-1b.press", "ผู้แก้ไขกดปุ่มเว็บฮุคที่ยิงไม่ถึง → 422 ไม่บอกปลายทาง · มีแถวบันทึก FAILED", press.status === 422 && !leaks(press) && failed?.status === "FAILED", [why(press), failed]);
    const dry = { name: "ลอง", kind: "RULE", event: "kanban.card.created", actions: [{ type: "archive", params: {} }] };
    const bad: Any[] = [];
    const paths: [string, string, unknown?][] = [["GET", `/boards/${M.id}/automation/runs`], ["POST", `/boards/${M.id}/automation/rules/dry-run`, dry], ["PUT", `/automation/rules/${M.rule}/toggle`, { enabled: false }], ["PATCH", `/automation/rules/${M.rule}`, { name: "x" }]];
    for (const [m, p, b] of paths) {
      for (const k of [kRead, kEdit, kAuto]) { const r = await rest(k, m, p, b); if (r.status !== 403 || leaks(r.text)) bad.push([m, p, why(r)]); }
      for (const n of ["vw", "ed", "mgr"]) { const r = await app(n, m, p, b); if (r.status !== 403 || leaks(r.text)) bad.push([n, m, p, why(r)]); }
    }
    chk("NK3A-1b.ops", "runs.list · rules.dryRun · rules.toggle · rules.update: ผู้ดู/ผู้แก้/คีย์ที่ไม่ครบสองชั้น → 403 ทุกทาง ไม่รั่ว", bad.length === 0, bad);
    const seen: Any[] = [];
    for (const p of [`/boards/${M.id}`, `/cards/${M.card}`, `/boards/${M.id}/activity`, `/cards/${M.card}/activity`, `/boards/${M.id}/table`, "/overview"]) { const r = await rest(kEdit, "GET", p); if (r.status !== 200 || leaks(r.text)) seen.push([p, why(r)]); }
    chk("NK3A-1b.read", "คำตอบอ่านอื่นของบอร์ด/การ์ด/ประวัติ ไม่มีที่อยู่เว็บฮุค", seen.length === 0, seen);
  }

  // ═══ 2 รายชื่อคนที่มอบหมายงานได้ ═══
  console.log("\n── 2 boards.assignees.list ──");
  const op = KANBAN_OPS.find((o) => o.id === "boards.assignees.list");
  const list = (b: string, q = "") => `/boards/${b}/assignees${q}`;
  chk("NK3A-2.0", "ทะเบียนมี boards.assignees.list = อ่าน · GET /boards/{id}/assignees · kanban.board.read · id/path ไม่ซ้ำ", op?.kind === "read" && op.method === "GET" && op.path === "/boards/{id}/assignees" && op.action === "kanban.board.read" && new Set(KANBAN_OPS.map((o) => `${o.method} ${o.path}`)).size === KANBAN_OPS.length, op?.id ?? "ไม่มี op");
  chk("NK3A-2.0a", "ประตูแอป: อยู่ใน open พร้อมหลักฐาน · ตารางไม่มีข้อผิดพลาด", !!KANBAN_APP_ACCESS.open["boards.assignees.list"] && appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS).length === 0, appAccessProblems(KANBAN_OPS, KANBAN_APP_ACCESS));
  if (op) {
    const staff = ["owner", "mgr", "adm", "admR", "ed", "vw", "bare", "noname", "noname2", "mailname", "telname"];
    const expect = staff.map((n) => uid[n]!).sort();
    const got: [string, Res][] = [];
    for (const n of ["owner", "mgr", "adm", "ed", "vw"]) got.push([`app ${n}`, await app(n, "GET", list(M.id))]);
    for (const [n, k] of [["read", kRead], ["edit", kEdit], ["admin", kAdmin]] as const) got.push([`คีย์ ${n}`, await rest(k, "GET", list(M.id))]);
    got.push(["ข้อเสนอ/คน vw", await prop("vw", "boards.assignees.list", { id: M.id }, {})]);
    const wrong = got.filter(([, r]) => r.status !== 200 || !same((r.data as Any[]).map((x) => x.userId).sort(), expect));
    chk("NK3A-2.1", `เจ้าของ/ผู้จัดการ/ผู้ดูแล/ผู้แก้/ผู้ดู/คีย์อ่าน ได้พนักงานที่รับเข้าร้านแล้วครบ ${expect.length} คน (ไม่มีคนที่ยังไม่รับคำเชิญ/ร้านอื่น)`, wrong.length === 0, wrong.map(([n, r]) => [n, why(r), r.data?.length]));
    const rows = got[0]![1].data as Any[];
    chk("NK3A-2.2", "ช่องที่คืนมีแค่ userId + name · ไม่มีอีเมล/เบอร์โทรที่ใดในคำตอบ", got.every(([, r]) => r.data.every((x: Any) => same(Object.keys(x).sort(), ["name", "userId"])) && !/@|qc\.invalid/.test(r.text) && !/081.?234.?5678/.test(r.text)), cut(rows));
    const nameOf = (n: string) => rows.find((x) => x.userId === uid[n])?.name as string;
    const anon = ["noname", "noname2", "mailname", "telname"].map(nameOf);
    chk("NK3A-2.3", "คนที่ไม่ได้ตั้งชื่อ หรือใช้อีเมล/เบอร์เป็นชื่อ → มีชื่อแทนที่ไม่ว่างและแยกกันได้ · คนอื่นได้ชื่อจริง", anon.every((x) => !!x?.trim()) && new Set(anon).size === 4 && nameOf("vw") === `คน vw ${rand}`, anon);
    const sorted = rows.map((x) => x.name as string);
    chk("NK3A-2.4", "เรียงตามชื่อ (ไทย)", same(sorted, [...sorted].sort((a, b) => a.localeCompare(b, "th"))), sorted, "MINOR");

    // ตรงกับสิ่งที่ cards.assignees.set ยอมรับจริง
    const accepts = async (ids: string[]) => { try { await assertAssignable({ tenantId: T, systemId: SYS }, ids); return true; } catch { return false; } };
    const setAll = await rest(kEdit, "PUT", `/cards/${M.card}/assignees`, { userIds: rows.map((x) => x.userId) });
    const each: string[] = []; for (const n of ["invited", "out"]) { const r = await rest(kEdit, "PUT", `/cards/${M.card}/assignees`, { userIds: [uid[n]!] }); if (r.status < 400 || (await accepts([uid[n]!]))) each.push(n); }
    chk("NK3A-2.5", "ทุกคนในรายชื่อ cards.assignees.set รับจริง · คนที่ไม่อยู่ในรายชื่อถูกปฏิเสธจริง", setAll.status === 200 && setAll.data.assigneeUserIds.length === rows.length && (await accepts(rows.map((x) => x.userId))) && each.length === 0, [why(setAll), each]);
    const src = readFileSync("src/lib/modules/kanban/cards.ts", "utf8");
    chk("NK3A-2.6", "กติกา 'มอบหมายได้' ใน cards.ts เขียนไว้ที่เดียว", (src.match(/acceptedAt:/g) ?? []).length === 1, src.match(/acceptedAt:/g)?.length, "MAJOR");

    // การมองเห็นบอร์ด
    const none = await app("ed", "GET", list(NOBOARD));
    const outs = [await app("ed", "GET", list(X.id)), await app("adm", "GET", list(X.id)), await app("ed", "GET", list(Z.id)), await app("ed", "GET", list(S2.id))];
    chk("NK3A-2.7", "บอร์ดลับที่ไม่ได้อยู่ · บอร์ดร้านอื่น · บอร์ดอีกระบบ → 404 เหมือนไม่มีจริงทุกตัวอักษร", none.status === 404 && outs.every((r) => same(why(r), why(none))), [why(none), ...outs.map(why)]);
    const inX = [await app("vw", "GET", list(X.id)), await app("owner", "GET", list(X.id))];
    chk("NK3A-2.8", "ผู้ดูที่ถูกเชิญเข้าบอร์ดลับ + เจ้าของ → 200", inX.every((r) => r.status === 200 && r.data.length === expect.length), inX.map(why));
    const kn = await rest(kAdmin, "GET", list(NOBOARD));
    const kf = [await rest(kSys2, "GET", list(M.id)), await rest(kFar, "GET", list(M.id))];
    chk("NK3A-2.9", "คีย์ต่างระบบ / ต่างร้าน → 404 เหมือนไม่มีจริง", kn.status === 404 && kf.every((r) => same(why(r), why(kn))), [why(kn), ...kf.map(why)]);
    const b = await app("bare", "GET", list(M.id));
    chk("NK3A-2.10", "พนักงานที่ไม่มีสิทธิ์บอร์ดงานเลย → 403", b.status === 403, why(b));
    const q = await rest(kRead, "GET", list(M.id, `?q=${encodeURIComponent("คน VW")}`)); const qm = await rest(kRead, "GET", list(M.id, `?q=${encodeURIComponent("qc.invalid")}`)); const qb = await rest(kRead, "GET", list(M.id, "?email=1"));
    chk("NK3A-2.11", "?q= กรองจากชื่อ (ไม่สนตัวพิมพ์) · ค้นด้วยอีเมลไม่เจอใคร · ช่องแปลกปลอม 422", q.data?.length === 1 && q.data[0].userId === uid.vw && qm.status === 200 && qm.data.length === 0 && qb.status === 422, [q.data, qm.data, why(qb)]);

    // เครื่องมือของเลขา/MCP: ทะเบียนสกิล (ไฟล์กลาง) กับ op ต้องเปิด/ปิดพร้อมกัน · นิยามที่เตรียมไว้ต้องใช้ได้จริง
    const def = boardOps.BOARD_ASSIGNEES_TOOL as Any;
    const listed = SKILLS.some((s) => s.tools.includes(def?.name));
    chk("NK3A-2.12", `สถานะเครื่องมือ ${def?.name}: op ประกาศ = มีชื่อในสกิล (ตอนนี้ ${op.tool ? "เปิด" : "ยังไม่เปิด — รอเติมชื่อใน skills.ts"})`, !!def?.name && !!op.tool === listed, { tool: op.tool, listed });
    const before = op.tool; op.tool = def;
    try {
      const [v, k, e, h, h0] = [await tool("vw", def.name, { boardId: M.id }), await tool(null, def.name, { boardId: M.id, q: "คน ed " }), await tool("bare", def.name, { boardId: M.id }), await tool("ed", def.name, { boardId: X.id }), await tool("ed", def.name, { boardId: NOBOARD })];
      chk("NK3A-2.13", "ลองเปิดเครื่องมือในหน่วยความจำ: ผู้ดู/คีย์ได้รายชื่อทันที ไม่มีอีเมล · ไม่มีสิทธิ์ = ปฏิเสธ · บอร์ดลับ = เหมือนไม่มีจริง", v.mode === "read" && v.result.length === expect.length && !JSON.stringify(v).includes("@") && k.mode === "read" && k.result.length === 1 && e.mode === "error" && h.mode === "error" && same(h, h0), [v, k, e, h]);
    } finally { if (before) op.tool = before; else delete op.tool; }
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("k3a")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 2000));
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) { for (const t of left) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`)); left = await dirty(); }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("NK3A-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native kanban K3a =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
