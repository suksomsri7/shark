// QC — ใบ B2a: ตารางชั้นความเสี่ยงต่อคำสั่ง (RISK-1…9) · เกณฑ์: ledger/native-plan/base/B2-WORKORDER.md ข้อ 3.1 + 5 · CONTRACT ข้อ 3 และ 8.6
//
// RISK-1…7 ไม่ใช้ฐาน · RISK-8 ยิง REST / ประตูแอป / MCP จริงบนฐาน QC ในร้านชั่วคราว แล้วเทียบคำตอบเมื่อถอด/พลิกชั้น
//   (B2b เริ่มบังคับ: เครื่องมืออ่านของผู้ช่วย/MCP ชั้น ≥ 3 = ข้อเสนอ · REST คีย์และประตูแอปไม่อ่านชั้น)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-risk-tiers.mts
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { z } from "zod";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;

const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 1200) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `RISK-${id}`, ok });
  console.log(`  ${ok ? "✅" : "❌"} [RISK-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-risk-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];

try {
  const { tierOf, withRisk } = (await import("@/lib/api/risk" as string)) as Any;
  const { riskProblems, undeclaredOf, toolInputNotEnforced } = (await import("@/lib/api/risk-problems" as string)) as Any;
  const { loadRiskModules, RISK_COMPLETE } = (await import("./risk-modules.mts" as string)) as Any;
  const mods = (await loadRiskModules()) as Any[];
  const mod = (name: string) => mods.find((m) => m.name === name)!;
  const kb = mod("kanban");
  const { KANBAN_OPS, matchOp } = (await import("@/lib/modules/kanban/api/registry" as string)) as Any;
  const kop = (id: string) => KANBAN_OPS.find((o: Any) => o.id === id)!;

  // ═══ RISK-1 ครบทุกคำสั่ง + ค่าปลอดภัยเมื่อไม่ประกาศ ═══
  chk("1.1", `บอร์ดงาน: ทุกคำสั่งในทะเบียน (${KANBAN_OPS.length}) มีชั้น และเป็นโมดูลที่ต้องครบ`, KANBAN_OPS.length >= 126 && RISK_COMPLETE.includes("kanban") && undeclaredOf(kb.ops, kb.table).length === 0 && KANBAN_OPS.every((o: Any) => [1, 2, 3, 4].includes(o.risk?.tier)), undeclaredOf(kb.ops, kb.table));
  chk("1.2", "ไม่ประกาศ / ชั้นเพี้ยน = ชั้น 4 ทุกแบบ", [{}, { risk: undefined }, { risk: {} }, { risk: { tier: 0 } }, { risk: { tier: "1" } }, { risk: { tier: 5 } }, { risk: null }].every((o) => tierOf(o) === 4));
  const badMods = mods.flatMap((m) => riskProblems(m).map((p: string) => `${m.name}:${p}`));
  chk("1.3", `ตารางทุกโมดูล (${mods.map((m) => m.name).join(" ")}) ประกาศถูกรูป`, badMods.length === 0 && ["kanban", "member", "coupon", "crm", "account"].every((n) => mods.some((m) => m.name === n)), badMods.slice(0, 8));
  const { APP_MODULES, loadAppModule } = (await import("@/lib/api/app-modules" as string)) as Any;
  const missOpen: string[] = [];
  for (const n of APP_MODULES) {
    const m = await loadAppModule(n);
    for (const id of Object.keys(m.access.open)) if (![1, 2, 3, 4].includes(m.ops.find((o: Any) => o.id === id)?.risk?.tier)) missOpen.push(`${n}:${id}`);
  }
  chk("1.4", "ทุกคำสั่งที่เปิดในประตูแอป (ทุกโมดูล) มีชั้นแล้ว", missOpen.length === 0, missOpen);
  chk("1.5", "คำสั่งที่ยังไม่ประกาศของโมดูลอื่นถูกนับ ไม่แดง และตอนรันเป็นชั้น 4", ["member", "crm", "account"].every((n) => { const u = undeclaredOf(mod(n).ops, mod(n).table); return u.length > 0 && u.every((id: string) => tierOf(mod(n).ops.find((o: Any) => o.id === id)) === 4); }));
  chk("1.6", "โมดูลที่ต้องครบ: เอาแถวออกหนึ่งแถว ⇒ ถูกจับ", (() => { const rows = { ...kb.table.rows }; delete rows["cards.move"]; return riskProblems({ ...kb, table: { ...kb.table, rows } }).some((p: string) => p.startsWith("cards.move:")); })());

  // ═══ RISK-2 ชั้นของบอร์ดงานเทียบเกณฑ์ CONTRACT ข้อ 3 (ตัวเทียบอิสระจากตาราง) ═══
  const T4 = /members\.(add|update|remove)$|apiKeys\.|^automation\.rules\.(create|update|toggle|delete)$|^automation\.buttons\.|^boards\.email\.|export\.csv$|\.delete$|integrations\.set$|^boards\.archive$/;
  const low = KANBAN_OPS.filter((o: Any) => T4.test(o.id) && o.risk.tier !== 4).map((o: Any) => `${o.id}=${o.risk.tier}`);
  chk("2.1", "สิทธิ์ · คีย์ · กฎอัตโนมัติ · ที่อยู่ลับ · ส่งออก · ลบถาวร = ชั้น 4 ทั้งหมด", low.length === 0 && KANBAN_OPS.filter((o: Any) => T4.test(o.id)).length > 20, low);
  const vsKind = KANBAN_OPS.filter((o: Any) => (o.kind === "danger" && o.risk.tier < 3) || (o.kind === "write" && o.risk.tier < 2)).map((o: Any) => o.id);
  chk("2.2", "ชั้นไม่ขัดกับชนิดของคำสั่ง (danger ≥ 3 · เขียน ≥ 2)", vsKind.length === 0, vsKind);
  chk("2.3", "ยังไม่มีคำสั่งไหนทำทันทีได้ (ค่าเริ่มต้น = ไม่)", mods.every((m) => m.table.immediateReady === null && Object.values(m.table.rows).every((r: Any) => r.immediate === undefined)));
  chk("2.4", "ชั้นตามค่า input: แก้สีบอร์ด/เพดานคอลัมน์ = 2 · ส่ง visibility/unitId (รวม null) = 4 · ไม่บอก input = ชั้นสูงสุดที่เป็นได้", tierOf(kop("boards.update"), { input: { color: "#fff" } }) === 2 && tierOf(kop("boards.update"), { input: { visibility: "TENANT" } }) === 4 && tierOf(kop("boards.update"), { input: { unitId: null } }) === 4 && tierOf(kop("boards.update")) === 4 && tierOf(kop("columns.update"), { input: { isDoneColumn: false } }) === 4 && tierOf(kop("columns.update"), { input: { wipLimit: 3 } }) === 2);
  chk("2.5", "ชั้นตามสภาพข้อมูล: ย้ายการ์ด = ชั้นสูงไว้ก่อน จนผู้เรียกยืนยันว่าไม่ใช่การ์ดแจ้งซ่อมหอ", tierOf(kop("cards.move"), { input: { toColumnId: "x" } }) > 2 && tierOf(kop("cards.move"), { input: { toColumnId: "x" }, cleared: new Set(["dormRepairCard", "doneColumn", "linkedCard"]) }) > 2 && tierOf(kop("cards.move"), { input: { toColumnId: "x" }, cleared: new Set(["dormRepairCard", "doneColumn", "linkedCard", "outboundEffect"]) }) === 2 && tierOf(kop("cards.move"), { input: {}, cleared: new Set(["อย่างอื่น"]) }) > 2);

  // ═══ RISK-3…6 การประกาศผิดรูปทุกแบบถูกจับ (ทะเบียนจำลอง) ═══
  const op = (id: string, kind: string, input?: Any, tool?: Any) => ({ id, method: kind === "read" ? "GET" : "POST", path: `/${id}`, kind, action: "a", summary: id, label: id, test: "RISK", ...(input ? { input } : {}), ...(tool ? { tool: { name: `x_${id}`, ...tool } } : {}), handler: async () => ({}) });
  const S = z.object({ name: z.string(), at: z.string().optional(), on: z.boolean().optional() }).strict();
  const OPS = [op("r", "read"), op("w", "write", S), op("back", "write"), op("d", "danger", S), op("cut", "write", S, { omit: ["at"] })];
  const good: Any = { r: { tier: 1, why: "อ่าน" }, w: { tier: 2, why: "แก้", undo: "back" }, back: { tier: 2, why: "ย้อน", undo: "w" }, d: { tier: 4, why: "ลบ" }, cut: { tier: 3, why: "ส่ง", toolInput: { omit: ["at"] } } };
  const IMM = { row: "lib/api/risk.ts:1 tierOf", input: "at name on", test: "RISK-7.1", review: "ledger/native-plan/CONTRACT.md" };
  const base: Any = { name: "x", ops: OPS, table: { rows: good, immediateReady: null }, complete: true, open: new Set(["w", "back"]), undoableKinds: new Set(["x.w"]), evidenceOk: () => true };
  const probs = (rows: Any, over: Any = {}, table: Any = {}) => riskProblems({ ...base, ...over, table: { ...base.table, rows: { ...good, ...rows }, ...table } }) as string[];
  const w = (x: Any) => ({ w: { ...good.w, ...x } });
  chk("3.0", "ตัวเทียบ: ตารางจำลองที่ถูก = ไม่มีปัญหา", probs({}).length === 0, probs({}));
  const caught = (id: string, n: string, cases: [string, Any, Any?, Any?][]) => {
    const missed = cases.filter(([, rows, over, table]) => probs(rows, over, table).length === 0).map(([l]) => l);
    chk(id, `${n} (${cases.length} แบบ)`, missed.length === 0, missed);
  };
  caught("3.1", "แถวผิดรูปถูกจับ", [
    ["ชื่อคำสั่งไม่มีในทะเบียน", { nope: { tier: 1, why: "x" } }],
    ["ชั้น 0", w({ tier: 0 })], ["ชั้น 5", w({ tier: 5 })], ["ชั้นเป็นข้อความ", w({ tier: "2" })],
    ["ไม่มีเหตุผล", w({ why: " " })], ["ช่องสะกดผิด", w({ imediate: IMM })],
    ["เขียน = ชั้น 1", w({ tier: 1 })], ["danger = ชั้น 2", { d: { tier: 2, why: "x", undo: "back" } }],
    ["ชั้น 2 ไม่มีคำสั่งย้อน", { w: { tier: 2, why: "x" } }], ["คำสั่งย้อนไม่มีจริง", w({ undo: "ghost" })], ["คำสั่งย้อนเป็นคำสั่งอ่าน", w({ undo: "r" })], ["คำสั่งย้อนว่าง", w({ undo: [] })],
  ]);
  const by = (x: Any) => w({ byInput: [{ field: "at", sent: true, tier: 4, why: "ตั้งเวลา", ...x }] });
  chk("3.2", "ตัวเทียบ: ชั้นตามค่า input ที่ถูกทั้ง 3 แบบ + ตามสภาพข้อมูล = ไม่มีปัญหา", probs(by({})).length + probs(w({ byInput: [{ field: "on", in: [true], tier: 3, why: "x" }, { field: "on", notIn: [false], tier: 4, why: "x" }] })).length + probs(w({ byState: [{ check: "dormRepair", tier: 3, why: "x" }] })).length === 0);
  caught("3.3", "ชั้นตามค่า input / สภาพข้อมูลผิดรูปถูกจับ", [
    ["ช่องไม่มีใน input", by({ field: "ghost" })], ["ไม่สูงกว่าชั้นหลัก", by({ tier: 2 })], ["ชั้นเกิน", by({ tier: 9 })], ["ไม่มีเหตุผล", by({ why: "" })],
    ["ไม่บอกเงื่อนไข", by({ sent: undefined })], ["สองเงื่อนไขพร้อมกัน", by({ in: ["x"] })], ["รายการค่าว่าง", by({ sent: undefined, in: [] })], ["รายการว่าง", w({ byInput: [] })],
    ["สภาพ: ไม่มีชื่อตัวตรวจ", w({ byState: [{ check: "", tier: 3, why: "x" }] })], ["สภาพ: ไม่สูงกว่าชั้นหลัก", w({ byState: [{ check: "a1", tier: 1, why: "x" }] })],
  ]);
  chk("4.1", "ตัวเทียบ: ตัดช่อง/บังคับค่าที่ถูก = ไม่มีปัญหา", probs(w({ toolInput: { omit: ["at"], force: { on: false } } })).length === 0, probs(w({ toolInput: { omit: ["at"], force: { on: false } } })));
  caught("4.2", "การตัดช่อง/บังคับค่าของเครื่องมือผิดรูปถูกจับ", [
    ["ตัดช่องที่ไม่มี", w({ toolInput: { omit: ["ghost"] } })], ["ตัดช่องบังคับกรอก", w({ toolInput: { omit: ["name"] } })], ["บังคับช่องที่ไม่มี", w({ toolInput: { force: { ghost: 1 } } })],
    ["บังคับค่าผิดชนิด", w({ toolInput: { force: { on: "no" } } })], ["ทั้งตัดและบังคับ", w({ toolInput: { omit: ["on"], force: { on: false } } })], ["ว่างเปล่า", w({ toolInput: {} })],
    ["เครื่องมือตัดช่องแต่ตารางไม่บอก", { cut: { tier: 3, why: "x" } }], ["เครื่องมือกับตารางไม่ตรงกัน", { cut: { tier: 3, why: "x", toolInput: { omit: ["on"] } } }],
  ]);
  chk("4.3", "รายงานการตัดช่องที่ประกาศแล้วแต่ยังไม่บังคับ — มีของบอร์ดงาน (force · includeExternal)", ["cards.move", "boards.calendar"].every((id) => toolInputNotEnforced(kb).includes(id)), toolInputNotEnforced(kb));
  const ready = { immediateReady: "ผู้ตรวจอิสระ" };
  chk("5.1", "ตัวเทียบ: ทำทันทีได้เมื่อครบ — ชั้น 2 · มีคำสั่งย้อน · หลักฐานครบ", probs(w({ immediate: IMM }), {}, ready).length === 0, probs(w({ immediate: IMM }), {}, ready));
  caught("5.2", "ทำทันทีได้โดยไม่เข้าเงื่อนไขถูกจับ", [
    ["ชั้น 2 ไม่มีคำสั่งย้อน", { w: { tier: 2, why: "x", immediate: IMM } }, {}, ready], ["ชั้น 3", w({ tier: 3, immediate: IMM }), {}, ready], ["ชั้น 4", w({ tier: 4, immediate: IMM }), {}, ready],
    ["คำสั่งอ่าน", { r: { tier: 2, why: "x", undo: "back", immediate: { ...IMM, input: "" } } }, { open: new Set(["r"]), undoableKinds: new Set(["x.r"]) }, ready],
    ["โมดูลยังไม่พร้อม", w({ immediate: IMM })], ["ปิดในประตูแอป", w({ immediate: IMM }), { open: new Set() }, ready], ["ไม่มีตัวย้อน", w({ immediate: IMM }), { undoableKinds: new Set() }, ready],
    ["หลายแถวต่อคำสั่ง", w({ many: true, immediate: IMM }), {}, ready], ["ช่อง input เปลี่ยน", w({ immediate: { ...IMM, input: "name" } }), {}, ready], ["หลักฐานไม่มีจริง", w({ immediate: IMM }), { evidenceOk: () => false }, ready],
    ...(["row", "test", "review"] as const).map((k) => [`ไม่มี ${k}`, w({ immediate: { ...IMM, [k]: "" } }), {}, ready] as [string, Any, Any, Any]),
  ]);
  const only2 = probs({ w: { tier: 2, why: "x", immediate: IMM } }, {}, ready);
  chk("5.3", "ข้อความบอกเหตุ: ทำทันทีได้แต่ไม่มีคำสั่งย้อน", only2.some((p) => p.includes("ย้อน")), only2);

  // ═══ RISK-6 ตัวอ่านชั้น ═══
  const wi = { risk: { tier: 2, why: "x", byInput: [{ field: "on", notIn: [false], tier: 4, why: "x" }, { field: "n", in: [5], tier: 3, why: "x" }] } };
  const tw = (input: Any) => tierOf(wi, { input });
  chk("6.1", "notIn: ไม่ส่งช่อง = เข้าเงื่อนไข · in: ต้องตรงค่า · input ไม่ใช่ก้อนข้อมูล = ชั้นสูงสุด", tw({}) === 4 && tw({ on: true }) === 4 && tw({ on: false }) === 2 && tw({ on: false, n: 5 }) === 3 && tw({ on: false, n: 6 }) === 2 && tw(null) === 4 && tw("x") === 4 && tw([]) === 4 && tierOf(wi, {}) === 4 && tierOf(wi, { input: undefined }) === 4);
  chk("6.2", "ช่องบน prototype ไม่ใช่ค่าที่ส่งมา และเงื่อนไขที่อ่านไม่ออก = เข้าเงื่อนไข", tierOf({ risk: { tier: 2, why: "x", byInput: [{ field: "toString", sent: true, tier: 4, why: "x" }] } }, { input: {} }) === 2 && tierOf({ risk: { tier: 2, why: "x", byInput: [{ field: "a", tier: 4, why: "x" }] } }, { input: {} }) === 4);
  const own = [{ ...op("w", "write"), risk: { tier: 1, why: "แอบประกาศเอง" } }, op("toString", "read")] as Any[];
  withRisk(own, { rows: { w: { tier: 3, why: "ตาราง" } }, immediateReady: null });
  chk("6.3", "ตารางเป็นแหล่งเดียว: ชั้นที่ op ประกาศเองถูกทับ · ชื่อที่ชนกับของในตัวภาษาไม่ได้ชั้น", tierOf(own[0]) === 3 && own[1].risk === undefined && tierOf(own[1]) === 4);
  chk("6.4", "op ที่ตัวจับคู่ path คืน = ตัวเดียวกับที่ติดชั้น", matchOp("POST", ["cards", "x", "move"])?.op?.risk === kb.table.rows["cards.move"]);

  // ═══ RISK-8 ใครอ่านชั้นบ้าง ═══
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const rest = (await import("@/app/api/v1/kanban/[...path]/route" as string)) as Any;
  const mcp = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { KANBAN_SCOPE_KEYS } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const T = (await P.tenant.create({ data: { name: `QC Risk ${rand}`, slug: TAG } })).id as string;
  TENANTS.push(T);
  const U = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `คน ${rand}` } })).id as string;
  USERS.push(U);
  await P.membership.create({ data: { userId: U, tenantId: T, role: "OWNER", permissions: {}, unitAccess: ["*"], acceptedAt: new Date() } });
  const made = await createSystem(T, "KANBAN", `บอร์ดงาน ${rand}`);
  const sys = ((made?.id as string | undefined) ?? (await P.appSystem.findFirst({ where: { tenantId: T, type: "KANBAN" } }))?.id) as string;
  const key = await ak.createApiKey({ tenantId: T, actorUserId: U }, "คีย์ข้อสอบ", { scopes: [...KANBAN_SCOPE_KEYS], systemId: sys });
  await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
  const token = (await issueMobileToken(U, { userAgent: TAG })).token as string;
  let n = 0;
  const http = async (h: Any, url: string, method: string, auth: string, params: Any, body?: Any, headers: Any = {}) => {
    const r = (await h[method](new Request(`http://x${url}`, { method, headers: { authorization: `Bearer ${auth}`, "content-type": "application/json", accept: "application/json, text/event-stream", ...(method === "GET" ? {} : { "idempotency-key": `${TAG}-${++n}` }), ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve(params) })) as Response;
    return { status: r.status, text: await r.text() };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const viaKey = (m: string, p: string, b?: Any) => http(rest, `/api/v1/kanban${p}`, m, key.rawKey, { path: segs(p) }, b);
  const viaApp = (m: string, p: string, b?: Any) => http(gw, `/api/mobile/v1/kanban${p}`, m, token, { module: "kanban", path: segs(p) }, b, { "x-tenant-id": T, "x-shark-system": sys });
  // ตัวอย่าง "คำสั่งที่ปิด": ปิด cards.create ในสำเนาของตาราง แล้วยิงผ่านประตูตัวจริง (`dispatchApp`) — ไม่ผูกกับว่าโมดูลปิดคำสั่งไหนอยู่ (แบบเดียวกับ K2C-B2)
  // คู่เทียบ = ตัวอย่าง "แอป เขียน": คำขอรูปเดียวกันบนตารางจริงสำเร็จ ⇒ 404 ที่ได้มาจากการปิดเท่านั้น
  const { dispatchApp } = (await import("@/lib/api/app-gateway" as string)) as Any;
  const SHUT = "cards.create";
  const shutFaults: string[] = [];
  const viaShut = async (path: string, b: Any) => {
    const real = await loadAppModule("kanban");
    if (!real.access.open[SHUT] || matchOp("POST", segs(path))?.op?.id !== SHUT) shutFaults.push(`${SHUT} ไม่ได้เปิดอยู่ในตารางจริง หรือ path ไม่ตรงคำสั่ง`);
    const { [SHUT]: _gone, ...open } = real.access.open;
    void _gone;
    const shut = { ...real, access: { ...real.access, open, closed: { ...real.access.closed, [SHUT]: "ปิดจำลองของข้อสอบ" } } };
    const fire = (p: string, idem: string) => http({ POST: (req: Request) => dispatchApp(async () => shut, "POST", req, segs(p)) }, `/api/mobile/v1/kanban${p}`, "POST", token, {}, b, { "x-tenant-id": T, "x-shark-system": sys, "idempotency-key": idem });
    const idem = `${TAG}-shut-${++n}`;
    const state = async () => JSON.stringify([await P.kanbanCard.count({ where: { tenantId: T } }), await P.kanbanCard.count({ where: { tenantId: T, title: b.title } }), await P.apiIdempotency.count({ where: { tenantId: T, idemKey: idem } })]);
    const before = await state();
    const res = await fire(path, idem);
    const after = await state();
    if (after !== before || !after.endsWith(",0,0]")) shutFaults.push(`คำสั่งที่ปิดเขียนข้อมูล ${before} → ${after}`);
    const none = await fire(`/zz-${rand}`, `${idem}-none`);
    if (none.status !== res.status || norm(none.text) !== norm(res.text)) shutFaults.push(`คำสั่งที่ปิดตอบไม่เหมือน path ที่ไม่มีจริง: ${cut(res.text, 200)} ≠ ${cut(none.text, 200)}`);
    return res;
  };
  const viaMcp = (method: string, params: Any = {}) => http(mcp, "/api/v1/mcp", "POST", key.rawKey, {}, { jsonrpc: "2.0", id: 1, method, params });
  const tool = (name: string, args: Any = {}) => viaMcp("tools/call", { name, arguments: args });
  const board = JSON.parse((await viaKey("POST", "/boards", { name: `บอร์ด ${rand}`, visibility: "TENANT" })).text).data;
  const cols = JSON.parse((await viaKey("POST", `/boards/${board.id}/columns`, { name: "รอทำ" })).text).data;
  const round = async () => {
    const out: Record<string, { status: number; text: string }> = {};
    const add = async (k: string, p: Promise<{ status: number; text: string }>) => { out[k] = await p; return out[k]!; };
    await add("REST อ่าน", viaKey("GET", "/boards"));
    const made1 = await add("REST เขียน", viaKey("POST", `/boards/${board.id}/cards`, { columnId: cols.id, title: "งาน" }));
    const card = JSON.parse(made1.text).data?.id as string;
    await add("REST อ่านชั้น 4 (ส่งออก)", viaKey("GET", `/boards/${board.id}/export`));
    await add("REST danger ไม่ยืนยัน", viaKey("DELETE", `/cards/${card}`, {}));
    await add("REST danger", viaKey("DELETE", `/cards/${card}`, { confirm: true, reason: "ข้อสอบชั้นความเสี่ยง" }));
    await add("แอป อ่าน", viaApp("GET", "/boards"));
    const made2 = await add("แอป เขียน", viaApp("POST", `/boards/${board.id}/cards`, { columnId: cols.id, title: "งาน" }));
    const card2 = JSON.parse(made2.text).data?.id as string;
    await add("แอป อ่านชั้น 4 (คีย์)", viaApp("GET", "/settings/api-keys"));
    await add("แอป คำสั่งที่ปิด", viaShut(`/boards/${board.id}/cards`, { columnId: cols.id, title: `ปิดอยู่ ${rand}` }));
    await add("แอป danger", viaApp("DELETE", `/cards/${card2}`, { confirm: true, reason: "ข้อสอบชั้นความเสี่ยง" }));
    await add("MCP รายการเครื่องมือ", viaMcp("tools/list"));
    await add("MCP อ่าน", tool("kanban_list_boards"));
    await add("MCP อ่านชั้น 4 ที่เปิดอยู่เดิม", tool("kanban_list_rules", { boardId: board.id }));
    await add("MCP เขียน", tool("kanban_create_card", { boardId: board.id, columnId: cols.id, title: "งานจาก AI" }));
    out["ข้อเสนอที่รอ"] = { status: 0, text: String(await P.aiProposal.count({ where: { tenantId: T, status: "PENDING" } })) };
    await P.aiProposal.deleteMany({ where: { tenantId: T } });
    return out;
  };
  // สิ่งที่ต่างทุกคำขอโดยธรรมชาติ: รหัสแถว · เวลา · รหัสคำขอ · เลขการ์ด · โทเคนเลิกทำ
  const norm = (s: string) => s.replace(/\bc[a-z0-9]{24}\b/g, "<id>").replace(/\d{4}-\d\d-\d\dT\d\d:\d\d[\d:.]*Z?/g, "<t>").replace(/(\\?"requestId\\?":\\?")[^"\\]+/g, "$1<r>").replace(/(\\?"(?:cardNo|cardCount)\\?":)\d+/g, "$1<n>").replace(/(\\?"undoToken\\?":\\?")[^"\\]+/g, "$1<u>").replace(/#\d+/g, "#<n>").replace(/\d{1,2}\/\d{1,2}\/\d{4} \d{1,2}:\d\d/g, "<t>").replace(/(\\n)\d+,/g, "$1<n>,"); // สองตัวท้าย = เวลา/เลขการ์ดในไฟล์ CSV
  const saved = KANBAN_OPS.map((o: Any) => o.risk);
  await round(); // รอบอุ่นเครื่อง (ห้องของคีย์ · แคช)
  const a = await round();
  KANBAN_OPS.forEach((o: Any) => { delete o.risk; });
  const b = await round();
  KANBAN_OPS.forEach((o: Any, i: number) => { o.risk = { tier: saved[i].tier >= 3 ? 1 : 4, why: "พลิก" }; });
  const c = await round();
  KANBAN_OPS.forEach((o: Any, i: number) => { o.risk = saved[i]; });
  const want: Record<string, number> = { "REST อ่าน": 200, "REST อ่านชั้น 4 (ส่งออก)": 200, "REST danger ไม่ยืนยัน": 409, "REST danger": 200, "แอป อ่าน": 200, "แอป อ่านชั้น 4 (คีย์)": 200, "แอป คำสั่งที่ปิด": 404, "แอป danger": 200, "MCP รายการเครื่องมือ": 200, "MCP อ่าน": 200, "MCP อ่านชั้น 4 ที่เปิดอยู่เดิม": 200, "MCP เขียน": 200 };
  const wrong = Object.entries(want).filter(([k, s]) => a[k]!.status !== s).map(([k]) => `${k}: ${a[k]!.status} ${cut(a[k]!.text, 200)}`);
  if (![200, 201].includes(a["REST เขียน"]!.status) || ![200, 201].includes(a["แอป เขียน"]!.status)) wrong.push("เขียนไม่สำเร็จ");
  if (/"isError":true/.test(a["MCP อ่าน"]!.text + a["MCP อ่านชั้น 4 ที่เปิดอยู่เดิม"]!.text + a["MCP เขียน"]!.text)) wrong.push(`MCP error ${cut(a["MCP เขียน"]!.text, 300)}`);
  wrong.push(...new Set(shutFaults));
  chk("8.1", `ตัวเทียบ: คำขอตัวอย่าง ${Object.keys(a).length} แบบตอบตามที่ควร · คำสั่งที่ปิดในประตูแอป = 404 เหมือน path ที่ไม่มีจริง ไม่เขียนอะไร · MCP เขียน = ข้อเสนอที่รอ 1 ใบ`, wrong.length === 0 && a["ข้อเสนอที่รอ"]!.text === "1", [wrong, a["ข้อเสนอที่รอ"]]);
  const diff = (x: typeof a, y: typeof a) => Object.keys(x).filter((k) => x[k]!.status !== y[k]!.status || norm(x[k]!.text) !== norm(y[k]!.text)).map((k) => `${k}: ${cut(norm(x[k]!.text), 250)} ≠ ${cut(norm(y[k]!.text), 250)}`);
  // อ่านทาง MCP คือทางเดียวที่ดูชั้น (B2b) — เทียบแยก
  const MCP_READ = "MCP อ่าน";
  const others = (x: typeof a) => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith(MCP_READ) && k !== "ข้อเสนอที่รอ"));
  chk("8.2", "ถอดชั้นออกทั้งหมด: REST คีย์ · ประตูแอป · รายการเครื่องมือ · MCP เขียน ตอบเหมือนเดิม", diff(others(a), others(b)).length === 0, diff(others(a), others(b)));
  chk("8.3", "พลิกชั้นทุกตัว: ทางเดิมทั้งหมดนั้นยังตอบเหมือนเดิม ⇒ ไม่อ่านชั้น", diff(others(a), others(c)).length === 0, diff(others(a), others(c)));
  chk("8.4", "เครื่องมืออ่านทาง MCP: มีชั้น 1 = ตอบทันที · ไม่มีชั้น/ชั้น 4 = ไม่ได้ข้อมูล (ข้อเสนอเต็มทาง: qc-mcp-read-guard RG-8.4)", a[MCP_READ]!.text.includes(board.id) && [b, c].every((x) => /เสนอ/.test(x[MCP_READ]!.text) && !x[MCP_READ]!.text.includes(board.id)), [a[MCP_READ], b[MCP_READ], c[MCP_READ]]);
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-risk-tiers")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  if (ids.length > 0) {
    await new Promise((r) => setTimeout(r, 1500));
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    let left = tables;
    for (let pass = 0; pass < 8 && left.length > 0; pass++) {
      const still: string[] = [];
      for (const t of left) try { await P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, ids); } catch { still.push(t); }
      left = still;
    }
    try { await P.tenant.deleteMany({ where: { id: { in: ids } } }); await P.user.deleteMany({ where: { id: { in: USERS } } }); } catch { /* รายงานข้างล่าง */ }
    const [tn, us] = [await P.tenant.count({ where: { id: { in: ids } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดร้านและคนทดสอบครบ", tn === 0 && us === 0, `${left.join(" ")} ${tn} ${us}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Risk Tiers (B2a) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
