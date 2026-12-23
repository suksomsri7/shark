// QC — HRAPI-0 fix round: review findings B1–B6 F1–F8 N1–N6 + missing tests (a)–(m) (/tmp/hr-api/hrapi-0-review.md · controller rulings)
//   Same doors and fixture as qc-hr-api-0. Fake ops live in THIS process's registry only — never shipped.
// Run: bash scripts/iso.sh bash scripts/<qc-hr|qc4>.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-0b.mts
import { z } from "zod";
import { type Any, type Base, type Sev, canon, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { HR_LEAVE, HR_PAY, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { legacyScopeProblems, ungatedWriters } from "./hr-api-ratchet.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";

const SUITE = "qc-hr-api-0b";
const SLUG_PREFIX = "qc-hr-api0b-";
const CHECKS = `
A1|C|[pure] (a)(B1) MANAGER without pay view fails every hr.payroll.*/hr.payadjust.* key and an hr.payroll.pay op even with no personGate · pay viewer passes · noPayGate only for a pay-adjust request with a reason · ready-made gates
A2|C|[pure] (B1) payroll / payadjust / files write (scope in action, needs or personKeys) without personGate refuses to load
B1|C|[pure] (b)(B2) write without channel / tier refused · settings.write and employee.write tier 3 on the default or rest+tool channel refused · payroll scope hidden in needs or personKeys = tier 3
B2|C|[pure] (c)(B2) POST declared as read refused unless preview · GET write refused · altActions, optional idempotency, csvAlways refused
B3|C|[pure] (B2 B6) tier 3 needs target, card, basis and an explicit risk (NORMAL only with a reason) · approve/pay/reverse need hr.expect
B4|C|[pure] (B3 B5 F7) tool write needs target + card · person ⇔ hr.self.use, no personKeys · never-exposable keys · reserved / path input names
C1|C|[db] (f)(B3) leaves.create card: employee, leave type, dates, half day / hours — every input field changes the card (person and key)
C2|C|[db] (B3) card missing a field ⇒ nothing proposed · ORACLE-EDIT (HRAPI-FINAL-FIX · L3): a typed text the card does not show in full ⇒ nothing proposed · too long ⇒ refused, not cut · old → new shown · key callers do not get the old value
C3|C|[db] (N1) card names the HR system when the shop has more than one, not when it has one
C4|M|[db] (B3) ORACLE-EDIT (HRAPI-SYNC · main's full-card rule): the row of the approval inbox is cut at 200 characters for every kind, a long hr.* card asks for the whole card (requiresFullView + server gate) and the full reader gives all of it
D1|C|[db] (d)(F1) assistant actor cannot run any write handler (runOpAsActor direct)
E1|C|[db] (e)(B4) handler returning ok:false ⇒ REST 409/422/404 with the service code, no success audit · proposal FAILED with the service text, not EXECUTED
E2|C|[db] (B4) doneTh function gets the raw result: partial-success note reaches the card
G1|C|[db] (g)(B5) self write: linked STAFF without any key confirms own card in the private chat, runs as that person · unlinked person refused · other person in an AiRoom refused, PENDING kept, requester executes · ORACLE-EDIT (HRAPI-INT · platform item 4) STAFF in an AiRoom: the card is made, the shop OWNER in that room cannot confirm it (PENDING kept, audit REQUESTER), the staff member confirms their own
H1|C|[db] (h)(F2) payslips, OT report with money and labour percent refused in an AiRoom (even alone), in another room kind and in a legacy conversation · allowed in the private chat · non-money report allowed · key callers unaffected · no pay-read audit for a refusal
H2|C|[db] (F2) undeclared money keys and cards with amounts are refused in an AiRoom too
I1|C|[db] (i) tampered payload (foreign systemId, other opId, changed figures, both/no proposer) ⇒ refused, PENDING, handler never runs
J1|C|[db] (j)(F8) proposing key revoked / expired / scope removed / issuer demoted ⇒ refused, PENDING · restored ⇒ executes · ORACLE-EDIT (HRAPI-SYNC): revoked / expired are refused by the platform (dead origin, before the HR check, no second refusal row), scope / issuer by HR · ORACLE-EDIT (HRAPI-FINAL-FIX): each refusal names its own reason, and HR's own check (asked directly, as if the platform had not answered) refuses a revoked, expired, narrowed, moved or missing key and a demoted issuer
K1|C|[db] (k) key whose issuer owns another shop only ⇒ refused on REST and tools
L1|C|[pure] (l)(F4) legacy scopes = pinned op ids, control catches a new op and a write · ungated writer names control
M1|C|[db] (m)(F3) free-text reason of a non-danger op stands on the card for the person who confirms (ORACLE-EDIT (HRAPI-FINAL-FIX · L3): was hidden there while it was saved) and is absent from AuditLog, AiActionLog and McpCallLog · danger reason present in card and audit · hr_payroll tool args and intent not logged
N1|C|[db] (B6) expected figures seen on the card reach the handler · changed after proposing ⇒ FAILED · moved while the card was built ⇒ not proposed · hrExpected without a proposal throws
O1|C|[db] (F6 F7) hrReadViewer throws in a new op · blocked keys stripped from REST and tools, exposes opens by name
P1|C|[db] (N2 N3 N6) longest list not called rows keeps the other rows · database error ⇒ "try again" text, code ERROR, PENDING · issuing screen hides the 3 new bundles, server knows them
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API0B-${id}`, "HRAPI-0", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API0B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const REG = (await import("@/lib/modules/hr/api/registry")) as Any;
const OP = (await import("@/lib/modules/hr/api/op")) as Any;
const ACT = (await import("@/lib/modules/hr/api/actor")) as Any;
const real = [...REG.HR_OPS] as Any[];

// ── test-only ops ──
const ran: Record<string, Any[]> = { save: [], self: [], pay: [], sick: [], refuse: [] };
let store = { name: "เดิม", rate: 100 };
let figures = { netSatang: 3_000_000, count: 2, digest: "d1" };
let refusal: Any = null;
let onTarget: (() => void) | null = null;
let boom = false;
const T1 = async () => ({ ok: true, label: "ของทดสอบ" });
const w = (d: Any) => OP.defineHrOp({ method: "POST", kind: "write", action: "hr.settings.write", summary: "QC only.", label: `ทดสอบ ${d.id}`, test: SUITE, input: z.object({}).strict(), ...d, hr: { channel: "rest+tool", tier: 2, personKeys: ["hr.employee.create"], target: T1, card: () => [], ...(d.hr ?? {}) } });
const fake = [
  w({
    id: "qb.save", path: "/qb/save", tool: { name: "hr_qb_save", skill: "hr_settings" }, input: z.object({ name: z.string(), rate: z.number().int().optional(), tags: z.array(z.string()).optional() }).strict(),
    hr: {
      target: async () => { if (boom) throw new Error("connection reset"); return { ok: true, label: "ของทดสอบ" }; },
      card: (i: Any) => [OP.change("name", "ชื่อ", store.name, i.name), ...(i.rate === undefined || i.rate === 666 ? [] : [OP.change("rate", "อัตรา", store.rate, i.rate)]), ...(i.tags ? [OP.line("tags", "ป้าย", i.tags.join(", "))] : [])],
      doneTh: (d: Any) => d.note,
    },
    handler: async (c: Any) => (ran.save.push(c.input), { id: "x1", note: "บันทึกแล้ว แต่ยังไม่ส่งต่อบัญชี" }),
  }),
  w({ id: "qb.sick", path: "/qb/sick", action: "hr.time.write", tool: { name: "hr_qb_sick", skill: "hr_time" }, input: z.object({ day: z.string(), reason: z.string(), bad: z.boolean().optional() }).strict(), hr: { private: true, card: (i: Any) => [OP.line("day", "วันที่", i.day), i.bad ? OP.line(["reason", "bad"], "เหตุผล", "มีข้อความ — ไม่แสดงบนการ์ด") : OP.textLine("reason", "เหตุผล", i.reason)] }, handler: async (c: Any) => (ran.sick.push(c.input), { id: "s1" }) }),
  w({ id: "qb.refuse", path: "/qb/refuse", tool: { name: "hr_qb_refuse", skill: "hr_settings" }, handler: async () => (ran.refuse.push(1), refusal) }),
  w({ id: "qb.adjust", path: "/qb/adjust", action: "hr.payroll.write", tool: { name: "hr_qb_adjust", skill: "hr_payroll" }, input: z.object({ amountSatang: z.number().int() }).strict(), hr: { channel: "tool", tier: 3, personKeys: ["hr.payadjust.approve"], personGate: OP.payView, basis: async () => "b", risk: { level: "NORMAL", reason: "ยกเลิกได้จนกว่ารอบจะอนุมัติ" }, card: (i: Any) => [OP.line("amountSatang", "ยอด", OP.bahtTh(i.amountSatang))] }, handler: async () => ({ id: "a1" }) }),
  w({ id: "qb.money", path: "/qb/money", tool: { name: "hr_qb_money", skill: "hr_settings" }, input: z.object({ amt: z.number().int() }).strict(), hr: { card: (i: Any) => [OP.line("amt", "เพดาน", OP.bahtTh(i.amt))] }, handler: async () => ({ id: "m1" }) }),
  w({
    id: "qb.pay", path: "/qb/runs/{runId}/pay", kind: "danger", action: "hr.payroll.pay", tool: { name: "hr_qb_pay", skill: "hr_payroll" }, input: z.object({ reason: z.string().min(5) }).strict(),
    hr: { channel: "tool", tier: 3, private: true, personKeys: ["hr.payroll.pay"], personGate: OP.gates(OP.payView, OP.allBranches), basis: async () => ({ ...figures }), expect: ["netSatang", "count", "digest"], target: async (c: Any) => { onTarget?.(); return { ok: true, label: `รอบ ${c.params.runId}` }; }, card: () => [OP.line([], "ยอดสุทธิ", OP.bahtTh(figures.netSatang))] },
    handler: async (c: Any) => { const e = ACT.hrExpected(c.actor); ran.pay.push({ e, key: c.idempotencyKey }); return { runId: c.params.runId }; },
  }),
  OP.defineHrOp({ id: "qb.self", method: "POST", path: "/qb/me/save", kind: "write", action: "hr.self.use", summary: "QC only.", label: "ทดสอบของฉัน", test: SUITE, tool: { name: "hr_qb_self", skill: "hr_self" }, input: z.object({ day: z.string() }).strict(), hr: { person: true, channel: "tool", tier: 2, target: async (c: Any) => ({ ok: true, label: (await ACT.hrSelfEmployee(c.actor)).name }), card: (i: Any) => [OP.line("day", "วันที่", i.day)] }, handler: async (c: Any) => (ran.self.push({ user: await ACT.hrOpUserId(c.actor), emp: (await ACT.hrSelfEmployee(c.actor)).employeeId }), { id: "me1" }) }),
  OP.defineHrOp({ id: "qb.leak", method: "GET", path: "/qb/leak", kind: "read", action: "hr.employee.read", summary: "QC only.", label: "ทดสอบช่อง", test: SUITE, tool: { name: "hr_qb_leak", skill: "hr" }, hr: { exposes: ["note"], private: { strip: ["note"] } }, input: z.object({}).strict(), handler: async () => ({ id: "l1", note: "ป้าย", reason: "r", accountNo: "1", nested: [{ taxId: "2", url: "u", ip: "3", reviewNote: "4", fileUrl: "5", ok: 1 }] }) }),
  OP.defineHrOp({ id: "qb.synthetic", method: "GET", path: "/qb/synthetic", kind: "read", action: "hr.employee.read", summary: "QC only.", label: "ทดสอบผู้ดู", test: SUITE, tool: { name: "hr_qb_synthetic", skill: "hr" }, input: z.object({}).strict(), handler: async (c: Any) => ({ role: ACT.hrReadViewer(c.actor).role }) }),
  OP.defineHrOp({ id: "qb.cost", method: "GET", path: "/qb/cost", kind: "read", action: "hr.employee.read", summary: "QC only.", label: "ทดสอบเงิน", test: SUITE, tool: { name: "hr_qb_cost", skill: "hr" }, input: z.object({}).strict(), handler: async () => ({ rows: [{ id: "c", costSatang: 5 }] }) }),
];
REG.HR_OPS.push(...fake);

const RT = (await import("@/app/api/v1/hr/[...path]/route")) as Any;
const MCP = (await import("@/app/api/v1/mcp/route")) as Any;
const TOOLS = (await import("@/lib/ai/tools")) as Any;
const PROPS = (await import("@/lib/ai/proposals")) as Any;
const AIA = (await import("@/lib/ai/actor")) as Any;
const CONV = (await import("@/lib/ai/conversation-owner")) as Any;
const INBOX = (await import("@/lib/ai/secretary/inbox")) as Any;
const BR = (await import("@/lib/modules/hr/api/tools")) as Any;
const GATE = (await import("@/lib/modules/hr/api/access")) as Any;
const RUN = (await import("@/lib/api/run")) as Any;
// MCP offers only tools of a skill the shop has: add the fakes to the shipped skills of this process
const SK = (await import("@/lib/ai/skills")) as Any;
for (const o of fake) (SK.SKILLS as Any[]).find((x) => x.id === (o.tool.skill === "hr_payroll" ? "hr_payroll" : "hr_time"))?.tools.push(o.tool.name);
const KEYS = (await import("@/lib/modules/hr/api/keys")) as Any;
const BUN = (await import("@/lib/modules/hr/api-bundles")) as Any;
const AK = (await import("@/lib/api-keys/service")) as Any;
const sysSvc = (await import("@/lib/modules/system/service")) as Any;
const { HR_AI_TEXT } = (await import("@/lib/modules/hr/ai-rules")) as Any;
const T = HR_AI_TEXT.th;

const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const J = (s: unknown): Any => {
  try {
    return JSON.parse(String(s));
  } catch {
    return { __raw: String(s) };
  }
};
const op = (id: string) => REG.HR_OPS.find((o: Any) => o.id === id);

function statics(): void {
  const v = (role: string, permissions: Any = {}, unitAccess: string[] = ["*"]) => ({ role, permissions, unitAccess, userId: "u1" });
  const [mgr, payer, owner] = [v("MANAGER"), v("MANAGER", { "hr.payroll.read": true }), v("OWNER")];
  const keys = ["hr.payroll.create", "hr.payroll.approve", "hr.payroll.pay", "hr.payroll.reverse", "hr.payadjust.request", "hr.payadjust.approve", "hr.payadjust.reject", "hr.payroll.read", "hr.payrun.read"];
  const bareOp = { action: "hr.payroll.pay", hr: { channel: "tool", person: false, needs: [], personKeys: ["hr.payroll.pay"] } };
  const reqOp = { action: "hr.payroll.write", hr: { channel: "tool", person: false, needs: [], personKeys: ["hr.payadjust.request"], noPayGate: "หน้าจอขอปรับเงินไม่บังคับให้เห็นเงินเดือน" } };
  ck("A1", {
    mgr: keys.every((k) => GATE.hrPersonCan(mgr, k) === false), payer: keys.every((k) => GATE.hrPersonCan(payer, k) === true), owner: keys.every((k) => GATE.hrPersonCan(owner, k) === true),
    bare: !GATE.hrPersonCanOp(mgr, bareOp) && GATE.hrPersonCanOp(payer, bareOp), request: GATE.hrPersonCanOp(mgr, reqOp), scopes: ["hr.settings.write", "hr.roster.write", "hr.employee.write", "hr.self.use"].every((k) => !GATE.hrPersonCan(owner, k)),
    gates: !OP.gates(OP.payView, OP.allBranches)({ ...payer, unitAccess: ["b1"] }) && OP.gates(OP.payView, OP.allBranches)(payer) && !OP.gates()(owner) && !OP.ownerOnly(payer) && OP.ownerOnly(owner), leave: GATE.hrPersonCan(mgr, "hr.leave.decide"),
  });
  const t = { name: "hr_x_y" };
  const base = { needs: [], tier: 2, channel: "rest+tool", personKeys: ["hr.employee.create"], target: T1, card: () => [] };
  const d = (o: Any, hr: Any = {}) => OP.hrDeclarationProblem({ id: "x", method: "POST", path: "/x", kind: "write", action: "hr.settings.write", tool: t, ...o, hr: { ...base, ...hr } }) as string | null;
  const says = (r: string | null, re: RegExp) => typeof r === "string" && re.test(r);
  const pay3 = { channel: "tool", tier: 3, personKeys: ["hr.payroll.create"], personGate: OP.payView, basis: async () => "x" };
  const D = { tool: { ...t, risk: "DESTRUCTIVE" } };
  ck("A2", {
    ok: d({}) === null && d({ action: "hr.payroll.write", ...D }, pay3) === null,
    action: ["hr.payroll.write", "hr.files.read", "hr.payadjust.approve"].every((action) => says(d({ action, ...D }, { ...pay3, personGate: undefined }), /personGate/)),
    needs: says(d(D, { ...pay3, personKeys: ["hr.employee.create"], needs: ["hr.payroll.write"], personGate: undefined }), /personGate/), person: says(d(D, { ...pay3, personGate: undefined }), /personGate/),
    marker: d({ action: "hr.payroll.write", ...D }, { ...pay3, personKeys: ["hr.payadjust.request"], personGate: undefined, noPayGate: "หน้าจอไม่บังคับให้เห็นเงินเดือน" }) === null,
    markerShort: says(d(D, { ...pay3, personKeys: ["hr.payadjust.request"], personGate: undefined, noPayGate: "x" }), /noPayGate/), markerOther: says(d(D, { ...pay3, personGate: undefined, noPayGate: "หน้าจอไม่บังคับให้เห็นเงินเดือน" }), /noPayGate/),
  });
  ck("B1", {
    channel: says(d({}, { channel: undefined }), /channel/), tier: says(d({}, { tier: undefined }), /tier/), badTier: says(d({}, { tier: 4 }), /tier/),
    t3: ["hr.settings.write", "hr.employee.write"].every((action) => says(d({ action, ...D }, { tier: 3, basis: async () => "x" }), /tier 3 ต้องเป็น channel/) && says(d({ action, ...D }, { tier: 3, channel: undefined, basis: async () => "x" }), /channel/)),
    hidden: says(d(D, { ...pay3, tier: 2, personKeys: ["hr.employee.create"], needs: ["hr.payroll.write"] }), /tier 3/) && says(d(D, { ...pay3, tier: 2 }), /tier 3/),
  });
  ck("B2", {
    postRead: says(d({ kind: "read" }), /read/), preview: d({ kind: "read" }, { preview: true }) === null, getWrite: says(d({ method: "GET" }), /GET/), previewWrite: says(d({}, { preview: true }), /preview/),
    alt: says(d({ altActions: ["hr.payroll.write"] }), /altActions/), idem: says(d({ idempotency: "optional" }), /idempotency/) && d({ idempotency: "key" }) === null, csv: says(d({ csvAlways: true }), /csvAlways/),
  });
  const p = { action: "hr.payroll.write" };
  ck("B3", {
    basis: says(d({ ...p, ...D }, { ...pay3, basis: undefined }), /basis/), target: says(d({ ...p, ...D }, { ...pay3, target: undefined }), /target/), card: says(d({ ...p, ...D }, { ...pay3, card: undefined }), /card/),
    risk: says(d(p, pay3), /ความเสี่ยง/) && d(p, { ...pay3, risk: { level: "NORMAL", reason: "ยกเลิกได้จนกว่าจะอนุมัติ" } }) === null && says(d(p, { ...pay3, risk: { level: "NORMAL", reason: "" } }), /risk/) && says(d({ ...p, ...D }, { ...pay3, risk: { level: "NORMAL", reason: "ยกเลิกได้จนกว่าจะอนุมัติ" } }), /risk/),
    expect: ["approve", "pay", "reverse"].every((x) => says(d({ ...p, ...D }, { ...pay3, personKeys: [`hr.payroll.${x}`] }), /expect/)) && d({ ...p, ...D }, { ...pay3, personKeys: ["hr.payroll.pay"], expect: ["netSatang"] }) === null,
  });
  ck("B4", {
    target: says(d({}, { target: undefined }), /target/), card: says(d({}, { card: undefined }), /card/), restOnly: d({ tool: undefined }, { channel: "rest", target: undefined, card: undefined }) === null,
    person: says(d({}, { person: true, channel: "tool", personKeys: undefined }), /hr\.self\.use/) && says(d({ action: "hr.self.use" }), /person/) && says(d({ action: "hr.self.use" }, { person: true, channel: "tool" }), /personKeys/) && d({ action: "hr.self.use" }, { person: true, channel: "tool", personKeys: undefined }) === null,
    never: says(d({}, { exposes: ["nationalId"] }), /exposes/) && d({}, { exposes: ["note"], private: true }) === null, /* ORACLE-EDIT (HRAPI-1-FIX): hr.private is mandatory with exposed free text */ names: says(d({ input: z.object({ requestedByUserId: z.string() }) }), /requestedByUserId/) && says(d({ path: "/x/{runId}", input: z.object({ runId: z.string() }) }), /runId/),
    throws: (() => { try { w({ id: "qb.bad", path: "/qb/bad", tool: t, hr: { tier: undefined } }); return false; } catch (e) { return /qb\.bad/.test(errText(e)); } })(),
  });
  const extra = (o: Any) => legacyScopeProblems([...real, { hr: { needs: [] }, kind: "read", ...o }]);
  ck("L1", { now: legacyScopeProblems(real).length === 0, read: extra({ id: "n.read", action: "hr.leave.read" }).length === 1, write: extra({ id: "n.write", action: "hr.leave.request", kind: "write" }).length === 2, needs: extra({ id: "n.needs", action: "hr.time.write", hr: { needs: ["hr.payroll.read"] } }).length === 1, fresh: extra({ id: "n.new", action: "hr.requests.read" }).length === 0, writers: ungatedWriters("ops/a.ts", "import { decideLeave as d } from '../../service'").length === 1 && ungatedWriters("ops/leave.ts", "requestLeave(ctx)").length === 0 && ungatedWriters("ops/a.ts", "requestLeaveAs(ctx); const x = { clock: 1 }").length === 0 }, legacyScopeProblems(real).join());
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, TB, u1, sA, sB, U, E, polP, polS, runA } = S;
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>, tid = TA) => fx.mkUser(tid, t, `QC API0B ${t} ${tag}`, r, ua, p);
  const [owner2, mgr, payer, loose] = [await mk("owner2", "OWNER", [], {}), await mk("mgr2", "MANAGER", ["*"], {}), await mk("payer", "MANAGER", ["*"], { "hr.payroll.read": true }), await mk("loose", "STAFF", ["*"], {})];
  const staff = U.staff; // linked to E.eS, STAFF, no permission at all
  const eMgr = await fx.mkEmp(TA, sA, `ผู้จัดการ ${tag}`, { linkedUserId: mgr.id, unitId: u1, startDate: "2025-01-01" });
  const mem = (x: Any) => P.membership.findFirst({ where: { tenantId: x.tenantId ?? TA, userId: x.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[], o: { by?: string; exp?: Date } = {}) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API0B ${label} ${tag}`, { scopes, systemId: sA, createdById: o.by ?? U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys: sA };
  };
  const ADMIN = [...HR_LEAVE, "hr.settings.write", "hr.time.write"];
  const K = { admin: await key("admin", ADMIN), pay: await key("pay", [...HR_PAY, "hr.payroll.write", "hr.payroll.pay"]), foreign: await key("foreign", HR_READ, { by: U.ownerB.id }) };

  // ── doors ──
  let n = 0;
  const rest = async (method: string, path: string, k: Any, body?: unknown) => {
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": `api0b-${tag}-${++n}` }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const b = J(await r.text());
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b };
  };
  const convs = new Map<string, string>();
  const newConv = async (actor: Any, id?: string) => (await P.aiConversation.create({ data: { id: id ?? CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api0b" } })).id as string;
  const actorOf = async (who: Any) => (who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who)));
  const chat = async (who: Any) => {
    if (!convs.has(who.id)) convs.set(who.id, await newConv(await actorOf(who)));
    return convs.get(who.id)!;
  };
  /** ห้องเลขา: ผู้เปิด + สมาชิก */
  const room = async (who: Any, others: Any[] = []) => {
    const id = await newConv(await actorOf(who));
    const r = await P.aiRoom.create({ data: { tenantId: TA, conversationId: id, startedById: who.id, title: "qc room" } });
    for (const o of others) await P.aiRoomMember.create({ data: { tenantId: TA, roomId: r.id, userId: o.id, addedById: who.id, seeHistory: true } });
    return id;
  };
  const tool = async (who: Any, name: string, args: Any = {}, conv?: string) => J(await TOOLS.runTool({ tenantId: TA, actor: await actorOf(who), conversationId: conv ?? (await chat(who)), systemId: sA }, name, args));
  const confirm = async (x: Any, id: string, o: Any = { confirm2x: true }) => PROPS.executeProposal(await mem(x), { tenantId: TA }, id, { userId: x.id, ...o });
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  const nProps = () => P.aiProposal.count({ where: { tenantId: TA } }) as Promise<number>;
  const audits = (where: Any) => P.auditLog.findMany({ where: { tenantId: TA, ...where }, orderBy: { createdAt: "desc" } }) as Promise<Any[]>;
  const refusedCode = async (id: string) => (await audits({ action: "hr.ai.proposal.refused", targetId: id }))[0]?.after?.code;
  const isErr = (r: Any) => typeof r?.error === "string";
  const tcOf = (who: Any) => (who.raw ? { tenantId: TA, systemId: sA, key: { keyId: who.id }, person: null } : { tenantId: TA, systemId: sA, key: null, person: { userId: who.id, role: who.role }, ownChat: true, conversationId: "qc-card-helper" });

  // ── C1–C4 cards ──
  {
    const lv = { employeeId: E.eS, policyId: polP, fromDate: "2033-01-10", toDate: "2033-01-10" };
    const alts = { employeeId: E.e1, policyId: polS, type: { value: "SICK", $with: { policyId: polS } }, fromDate: "2033-01-09", toDate: "2033-01-11", halfDay: "PM", hours: 3 };
    const g1 = await cardGaps(BR, tcOf(U.owner), op("leaves.create"), lv, alts);
    const g2 = await cardGaps(BR, tcOf(K.admin), op("leaves.create"), lv, alts);
    const am = await BR.runHrTool(tcOf(U.owner), "hr_leaves_create", { ...lv, halfDay: "AM" });
    const byType = await BR.runHrTool(tcOf(U.owner), "hr_leaves_create", { ...lv, policyId: undefined, type: "SICK" });
    ck("C1", { person: g1.length === 0, key: g2.length === 0, text: ["สมชาย", "รหัส «A03»" /* ORACLE-EDIT (HRAPI-INT · typed values in «…») */, "ลากิจ", "ครึ่งวันเช้า", "10 ม.ค. 2576"].every((x) => am.summary?.includes(x)), type: byType.summary?.includes("ลาป่วย") && byType.summary?.includes("เต็มวัน") }, JSON.stringify([g1, g2, am.summary]).slice(0, 500));
    const n0 = await nProps();
    const [miss, leak, long] = [await tool(U.owner, "hr_qb_save", { name: "ใหม่", rate: 666 }), await tool(U.owner, "hr_qb_sick", { day: "2033-01-01", reason: "ผ่าตัดไส้ติ่ง", bad: true }), await tool(U.owner, "hr_qb_save", { name: "ก".repeat(1600) })];
    const n1 = await nProps();
    const ok = await tool(U.owner, "hr_qb_save", { name: "ใหม่", rate: 120 });
    const byKey = await tool(K.admin, "hr_qb_save", { name: "ใหม่กว่า", rate: 130 });
    const [cOk, cKey] = [(await prop(ok.proposalId))?.summary, (await prop(byKey.proposalId))?.summary];
    const gaps = await cardGaps(BR, tcOf(U.owner), op("qb.save"), { name: "ก", rate: 1, tags: ["x"] }, { name: "ข", rate: 2, tags: ["x", "y"] });
    ck("C2", { miss: isErr(miss) && /rate/.test(miss.error), leak: isErr(leak) && !leak.error.includes("ไส้ติ่ง"), long: isErr(long) && /แบ่งเสนอ/.test(long.error), none: n1 === n0, change: cOk?.includes("ชื่อ: เดิม → ใหม่") && cOk?.includes("อัตรา: 100 → 120") && cOk.split("\n").length === 3 && /รายละเอียด 2 บรรทัด/.test(cOk), say: ok.summary === cOk, key: cKey?.includes("100 → 130") && !JSON.stringify({ ...byKey, proposalId: "" }).includes("100") /* ORACLE-EDIT (HRAPI-1-FIX): a random proposalId may contain "100" */ && !JSON.stringify(byKey).includes("เดิม"), gaps: gaps.length === 0 }, JSON.stringify([miss, leak, long, cOk, byKey, gaps]).slice(0, 600));
    const kB = await AK.createApiKey({ tenantId: TB }, `QC API0B b ${tag}`, { scopes: ADMIN, systemId: sB, createdById: U.ownerB.id });
    const one = await BR.runHrTool({ tenantId: TB, systemId: sB, key: { keyId: kB.id }, person: null }, "hr_qb_save", { name: "บี" });
    ck("C3", { many: cOk?.includes(`ระบบ «HR A ${tag}»` /* ORACLE-EDIT (HRAPI-INT · typed) */), one: one.mode === "propose" && !one.summary.includes("ระบบ") }, `${cOk} | ${one.summary ?? one.error}`);
    const long2 = await tool(U.owner, "hr_qb_save", { name: `${"ข".repeat(400)}จบ` });
    const other = await P.aiProposal.create({ data: { tenantId: TA, conversationId: await chat(U.owner), kind: "kanban_create_card", summary: "ค".repeat(400), payload: {}, expiresAt: new Date(Date.now() + 3_600_000) } });
    const box = (await INBOX.inboxForUser(U.owner.id, { tenantId: TA, take: 100 })) as Any[];
    const hrRow = box.find((x) => x.id === long2.proposalId);
    const whole = await INBOX.inboxProposalFull(TA, await mem(U.owner), U.owner.id, long2.proposalId);
    ck("C4", { hr: hrRow?.summary.length === 200 && hrRow.requiresFullView === true && hrRow.summaryTruncated === true, gate: (await INBOX.needsFullView(TA, await mem(U.owner), U.owner.id, long2.proposalId)) === true, whole: whole?.summary.includes("จบ") && whole.summary === (await prop(long2.proposalId)).summary, other: box.find((x) => x.id === other.id)?.summary.length === 200 }, `${box.length}`);
  }
  // ── D1 ──
  {
    const pv = await ACT.loadHrPerson(TA, U.owner.id, "OWNER");
    const n0 = await P.hrLeave.count({ where: { tenantId: TA } });
    const out: string[] = [];
    for (const [id, input] of [["leaves.create", { employeeId: E.eS, policyId: polP, fromDate: "2033-02-01", toDate: "2033-02-01" }], ["qb.save", { name: "x" }], ["qb.pay", { reason: "ทดสอบ" }]] as [string, Any][]) out.push(await RUN.runOpAsActor(op(id), ACT.hrPersonActor("assistant", { tenantId: TA, systemId: sA }, pv, op(id)), { input, params: { runId: "r" }, requestId: "qc" }).then(() => "ran", (e: Any) => e.code));
    ck("D1", { code: out.every((x) => x === "human_confirmation_required"), none: ran.save.length === 0 && ran.pay.length === 0 && n0 === (await P.hrLeave.count({ where: { tenantId: TA } })) }, out.join());
  }
  // ── E1 E2 ──
  {
    const n0 = (await audits({ action: "hr.api.qb.refuse" })).length;
    const res: Any[] = [];
    for (const r of [{ ok: false, code: "ALREADY_PAID", note: "รอบนี้จ่ายไปแล้ว" }, { ok: false, reason: "ข้อมูลไม่ครบ" }, { ok: false, code: "NOT_FOUND", reason: "ไม่มีรอบนี้" }, { ok: false, code: "FORBIDDEN", reason: "ไม่ใช่สาขาของคุณ" }]) {
      refusal = r;
      res.push(await rest("POST", "/qb/refuse", K.admin, {}));
    }
    refusal = { ok: false, code: "ALREADY_PAID", note: "รอบนี้จ่ายไปแล้ว" };
    const a = await tool(U.owner, "hr_qb_refuse");
    const r = await confirm(U.owner, a.proposalId);
    const row = await prop(a.proposalId);
    ck("E1", { codes: res.map((x) => x.code).join() === "409:state_conflict,422:unprocessable,404:not_found,403:forbidden", detail: res[0].body.error.hint === "code=ALREADY_PAID" && res[0].body.error.message_th === "รอบนี้จ่ายไปแล้ว", ran: ran.refuse.length === 5, audit: (await audits({ action: "hr.api.qb.refuse" })).length === n0, prop: !r.ok && row.status === "FAILED" && r.note === "รอบนี้จ่ายไปแล้ว" }, JSON.stringify([res.map((x) => x.body), r, row?.status]).slice(0, 500));
    const b = await tool(U.owner, "hr_qb_save", { name: "ใหม่" });
    const rb = await confirm(U.owner, b.proposalId);
    const direct = await rest("POST", "/qb/save", K.admin, { name: "ตรง" });
    ck("E2", { note: rb.ok && rb.note === "บันทึกแล้ว แต่ยังไม่ส่งต่อบัญชี" && (await prop(b.proposalId)).resultNote === rb.note, strip: direct.st === 200 && canon(direct.body.data) === canon({ id: "x1" }) }, JSON.stringify([rb, direct.body]));
  }
  // ── G1 ──
  {
    const a = await tool(staff, "hr_qb_self", { day: "2033-03-01" });
    const r1 = await confirm(staff, a.proposalId);
    const un = await tool(loose, "hr_qb_self", { day: "2033-03-01" });
    const shared = await room(mgr, [U.owner]);
    const b = await tool(mgr, "hr_qb_self", { day: "2033-03-02" }, shared);
    const r2 = await confirm(U.owner, b.proposalId);
    const [st2, code2] = [(await prop(b.proposalId))?.status, await refusedCode(b.proposalId)];
    const before = ran.self.length;
    const r3 = await confirm(mgr, b.proposalId);
    const staffRoom = await room(staff, [U.owner]);
    const n0 = await nProps();
    const c = await tool(staff, "hr_qb_self", { day: "2033-03-03" }, staffRoom);
    const rcO = await confirm(U.owner, c.proposalId ?? "");
    const [stC, codeC] = [(await prop(c.proposalId ?? ""))?.status, await refusedCode(c.proposalId ?? "")];
    const SGATE = (await import("@/lib/ai/secretary/approval-gate")) as Any; // loaded here: after the test ops joined the registry (HRAPI-INT) ◂
    const gateOf = (who: Any) => SGATE.approvalGate(TA, { role: who.role, unitAccess: ["*"], permissions: {} }, { kind: "hr.qb.self", conversationId: staffRoom, payload: { requestedByUserId: staff.id } }, who.id);
    const gates = [(await gateOf(staff)).ok, (await gateOf(U.owner)).ok, (await SGATE.approvalGate(TA, { role: "STAFF", unitAccess: ["*"], permissions: {} }, { kind: "hr.qb.self", conversationId: staffRoom, payload: {} }, staff.id)).ok, (await SGATE.approvalGate(TA, { role: "STAFF", unitAccess: ["*"], permissions: { "hr.*": true } }, { kind: "hr.qb.save", conversationId: staffRoom, payload: { requestedByUserId: staff.id } }, staff.id)).ok].join();
    const rcS = await confirm(staff, c.proposalId ?? "");
    const staffRan = ran.self.at(-1)?.user === staff.id;
    const d = await tool(mgr, "hr_qb_self", { day: "2033-03-04" });
    await P.hrEmployee.update({ where: { id: eMgr }, data: { linkedUserId: null } });
    const r4 = await confirm(mgr, d.proposalId);
    const st4 = (await prop(d.proposalId))?.status;
    await P.hrEmployee.update({ where: { id: eMgr }, data: { linkedUserId: mgr.id } });
    ck("G1", { staff: r1.ok && ran.self[0]?.user === staff.id && ran.self[0]?.emp === E.eS, unlinked: isErr(un) && /ผูก/.test(un.error), other: !r2.ok && /เจ้าตัว/.test(r2.note) && st2 === "PENDING" && code2 === "REQUESTER" && before === 1, requester: r3.ok && ran.self[1]?.user === mgr.id && ran.self[1]?.emp === eMgr, room: !!c.proposalId && (await nProps()) === n0 + 2 && !rcO.ok && stC === "PENDING" && codeC === "REQUESTER" && rcS.ok && staffRan, gates: gates === "true,false,false,false", unlinkedLater: !r4.ok && st4 === "PENDING" && ran.self.length === 3, payload: (await prop(a.proposalId)).payload.requestedByUserId === staff.id }, JSON.stringify([gates, c, rcO, stC, codeC, rcS, a, r1, un, b, r2, st2, code2, r3, d, r4]).slice(0, 900));
  }
  // ── H1 H2 ──
  {
    const slip = { runId: runA, employeeId: E.e1 };
    const alone = await room(U.owner);
    const shared = await room(payer, [mgr]);
    const legacy = await newConv(null, `clegacy${tag}${Date.now()}`);
    const n0 = (await audits({ action: { in: ["hr.api.payslip.read", "hr.api.payslip.history", "hr.api.report.read"] } })).length;
    const no = [await tool(U.owner, "hr_payslips_get", slip, alone), await tool(payer, "hr_payslips_get", slip, shared), await tool(payer, "hr_payslips_history", { employeeId: E.e1, taxYear: 2026 }, shared), await tool(U.owner, "hr_reports_get", { report: "payroll-month", period: "2026-06" }, alone), await tool(U.owner, "hr_reports_get", { report: "ot", period: "2026-06" }, alone), await tool(U.owner, "hr_payslips_get", slip, legacy), await tool(U.owner, "hr_payslips_get", slip, await chat(payer)), await tool(U.owner, "hr_labor_percent", { periodKey: "2026-06" }, alone)];
    const n1 = (await audits({ action: { in: ["hr.api.payslip.read", "hr.api.payslip.history", "hr.api.report.read"] } })).length;
    const yes = [await tool(U.owner, "hr_payslips_get", slip), await tool(payer, "hr_payslips_get", slip), await tool(U.owner, "hr_reports_get", { report: "ot", period: "2026-06" }), await tool(mgr, "hr_reports_get", { report: "ot", period: "2026-06" }, await room(mgr)), await tool(U.owner, "hr_reports_get", { report: "time", period: "2026-06" }, alone), await tool(U.owner, "hr_labor_percent", { periodKey: "2026-06" })];
    const viaKey = J(await TOOLS.runTool({ tenantId: TA, actor: await actorOf(K.pay), systemId: sA }, "hr_payslips_get", slip));
    ck("H1", { no: no.every((x) => x.error === BR.HR_PRIVATE_CHAT_TH), yes: yes.every((x) => !isErr(x)), audit: n1 === n0, key: viaKey.netSatang > 0 }, JSON.stringify([no.map((x) => x.error ?? "OPEN"), yes.map((x) => x.error ?? "ok"), viaKey.error]).slice(0, 700));
    const p0 = await nProps();
    const h2 = [await tool(U.owner, "hr_qb_cost", {}, alone), await tool(U.owner, "hr_qb_money", { amt: 500 }, alone), await tool(U.owner, "hr_qb_adjust", { amountSatang: 100 }, alone), await tool(U.owner, "hr_qb_pay", { runId: "r1", reason: "จ่ายตามรอบ" }, alone)];
    const p1 = await nProps();
    const ok2 = [await tool(U.owner, "hr_qb_cost"), await tool(U.owner, "hr_qb_money", { amt: 500 }), await tool(U.owner, "hr_qb_adjust", { amountSatang: 100 })];
    ck("H2", { no: h2.every((x) => x.error === BR.HR_PRIVATE_CHAT_TH), none: p1 === p0, yes: ok2.every((x) => !isErr(x)), card: /1\.00 บาท/.test(ok2[2].summary) }, JSON.stringify([h2, ok2]).slice(0, 500));
  }
  // ── I1 ──
  {
    const make = async () => (await tool(U.owner, "hr_qb_pay", { runId: "r1", reason: "จ่ายตามรอบ" })).proposalId as string;
    const out: string[] = [];
    const tamper: [string, (p: Any) => Any][] = [
      ["system", (p) => ({ ...p, systemId: sB })], ["op", (p) => ({ ...p, opId: "qb.save" })], ["figures", (p) => ({ ...p, expect: { ...p.expect, netSatang: 1 } })], ["both", (p) => ({ ...p, proposedByKeyId: K.pay.id })], ["none", (p) => ({ ...p, requestedByUserId: undefined })], ["input", (p) => ({ ...p, input: { reason: "x" } })],
    ];
    const n0 = ran.pay.length;
    for (const [name, f] of tamper) {
      const id = await make();
      await P.aiProposal.update({ where: { id }, data: { payload: JSON.parse(JSON.stringify(f((await prop(id)).payload))) } });
      const r = await confirm(U.owner, id);
      if (r.ok || (await prop(id)).status !== "PENDING") out.push(`${name}:${r.note}`);
    }
    const good = await confirm(U.owner, await make());
    ck("I1", { all: out.length === 0, never: ran.pay.length === n0 + 1, control: good.ok }, `${out.join(" | ")} ${good.note}`);
  }
  // ── J1 K1 ──
  {
    const make = async () => (await tool(K.admin, "hr_qb_save", { name: "คีย์" })).proposalId as string;
    const [a, b, c, d] = [await make(), await make(), await make(), await make()];
    const set = (data: Any) => P.apiKey.update({ where: { id: K.admin.id }, data });
    const res: string[] = [];
    const tryIt = async (id: string, who: Any = U.owner) => {
      const r = await confirm(who, id);
      res.push(`${r.ok}:${(await prop(id)).status}:${await refusedCode(id)}`);
      return r;
    };
    await set({ revokedAt: new Date() });
    const r1 = await tryIt(a);
    await set({ revokedAt: null, expiresAt: new Date(Date.now() - 1000) });
    const r2 = await tryIt(b);
    await set({ expiresAt: null, scopesJson: HR_READ });
    await tryIt(c);
    await set({ scopesJson: ADMIN });
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "MANAGER" } });
    await tryIt(d, owner2);
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "OWNER" } });
    // HR's own check, without the platform's in front of it: every branch of the key check
    const row = await prop(a);
    const ask = async (payload: Any = row.payload) => BR.hrOpPreClaim({ tenantId: TA, proposalId: a, userId: owner2.id, role: "OWNER" }, row.kind, payload) as Promise<string | null>;
    const KEYNOTE = /^คีย์ API ที่เสนอรายการนี้ถูกเพิกถอน หมดอายุ หรือหมดสิทธิ์แล้ว/;
    const own: Record<string, string | null> = {};
    const under = async (k: string, data: Any, undo: Any) => { await set(data); own[k] = await ask(); await set(undo); };
    const sysOf = (await P.apiKey.findUnique({ where: { id: K.admin.id } })).systemId as string;
    const otherSys = (await P.appSystem.findFirst({ where: { tenantId: TA, type: "HR", id: { not: sysOf } } }))?.id ?? null;
    own.fine = await ask();
    await under("revoked", { revokedAt: new Date() }, { revokedAt: null });
    await under("expired", { expiresAt: new Date(Date.now() - 1000) }, { expiresAt: null });
    await under("narrowed", { scopesJson: HR_READ }, { scopesJson: ADMIN });
    await under("moved", { systemId: otherSys }, { systemId: sysOf });
    own.missing = await ask({ ...row.payload, proposedByKeyId: "cqcnokey0001" });
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "MANAGER" } });
    own.issuer = await ask();
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "OWNER" } });
    const codes = ((await P.auditLog.findMany({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: a } })) as Any[]).map((x) => x.after?.code);
    const back = await confirm(owner2, d);
    ck("J1", { named: /ถูกเพิกถอนแล้ว/.test(r1.note) && !/หมดอายุ/.test(r1.note) && /หมดอายุแล้ว/.test(r2.note) && !/เพิกถอน/.test(r2.note), direct: own.fine === null && ["revoked", "expired", "narrowed", "moved", "missing", "issuer"].every((k) => KEYNOTE.test(String(own[k]))) && codes.length === 6 && codes.every((c) => c === "KEY"), all: res.length === 4 && res.join() === "false:PENDING:undefined,false:PENDING:undefined,false:PENDING:KEY,false:PENDING:KEY", text: /คีย์ API/.test(r1.note), back: back.ok }, `${res.join()} ${back.note} ${JSON.stringify([r1.note, r2.note, own, codes])}`);
    const [fr, ft] = [await rest("GET", "/units", K.foreign), await tool(K.foreign, "hr_units_list")];
    ck("K1", { rest: fr.code === "403:forbidden", tool: isErr(ft) }, `${fr.code} ${JSON.stringify(ft).slice(0, 80)}`);
  }
  // ── M1 ──
  {
    const secret = `ผ่าตัดไส้ติ่ง${tag}`;
    let id = 0;
    const mcp = async (k: Any, name: string, args: Any) => J(await (await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: args } }) }))).text()).result;
    const a = await mcp(K.admin, "hr_qb_sick", { day: "2033-05-01", reason: secret, intent: "ยื่นเรื่อง" });
    const pid = a?.structuredContent?.proposalId;
    const r = await confirm(U.owner, pid);
    const b = await mcp(K.pay, "hr_qb_adjust", { amountSatang: 4_567_800, intent: "ปรับเงินเดือนเป็น 45678 บาท" });
    const rAdj = await confirm(U.owner, b?.structuredContent?.proposalId);
    const g = await tool(U.owner, "hr_qb_pay", { runId: "r9", reason: "จ่ายตามรอบเดือนนี้" });
    const rg = await confirm(U.owner, g.proposalId);
    const logs = (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[];
    const [aud, act] = [await audits({}), (await P.aiActionLog.findMany({ where: { tenantId: TA } })) as Any[]];
    const has = (v: unknown, s: string) => JSON.stringify(v).includes(s);
    const sick = logs.find((l) => l.tool === "hr_qb_sick");
    const adj = logs.find((l) => l.tool === "hr_qb_adjust");
    ck("M1", {
      ran: r.ok && ran.sick.at(-1)?.reason === secret, card: (await prop(pid))?.summary?.includes(`«${secret}»`) && !has(a, secret), audit: aud.length > 0 && !has(aud, secret), act: act.length > 0 && !has(act, secret),
      log: !!sick && !has(logs, secret) && canon(sick.argsJson) === canon({ _masked: "hr_private" }) /* ORACLE-EDIT (HRAPI-SYNC): private tools keep no arguments at all */, pay: !!adj && canon(adj.argsJson) === canon({ _masked: "hr_payroll" }) && !has(adj, "45678") && !has(adj, "4567800"), adj: rAdj.ok,
      danger: rg.ok && has((await prop(g.proposalId)).summary, "จ่ายตามรอบเดือนนี้") && has(await audits({ action: "hr.api.qb.pay" }), "จ่ายตามรอบเดือนนี้"),
    }, JSON.stringify([a, r, b, rAdj, sick?.argsJson, adj?.argsJson, adj?.intent, rg]).slice(0, 600));
  }
  // ── N1 ──
  {
    const args = { runId: "r2", reason: "จ่ายตามรอบ" };
    const a = await tool(U.owner, "hr_qb_pay", args);
    const r1 = await confirm(U.owner, a.proposalId);
    const seen = ran.pay.at(-1);
    const b = await tool(U.owner, "hr_qb_pay", args);
    figures = { ...figures, netSatang: 9_900_000 };
    const r2 = await confirm(U.owner, b.proposalId);
    const st2 = (await prop(b.proposalId)).status;
    const n0 = await nProps();
    onTarget = () => { figures = { ...figures, digest: `m${figures.digest}` }; };
    const c = await tool(U.owner, "hr_qb_pay", args);
    onTarget = null;
    const bare = (() => { try { ACT.hrExpected(ACT.hrPersonActor("user", { tenantId: TA, systemId: sA }, { role: "OWNER", unitAccess: [], permissions: {}, userId: U.owner.id })); return false; } catch { return true; } })();
    const mgrNo = await tool(mgr, "hr_qb_pay", args);
    ck("N1", { card: /30,000\.00 บาท/.test(a.summary), got: r1.ok && canon(seen?.e) === canon({ netSatang: 3_000_000, count: 2, digest: "d1" }) && seen?.key === a.proposalId, stale: !r2.ok && st2 === "FAILED" && r2.note.includes(T.stale), moved: isErr(c) && (await nProps()) === n0, bare, mgrNo: isErr(mgrNo) }, JSON.stringify([a, r1, seen, r2, c, mgrNo]).slice(0, 600));
  }
  // ── O1 P1 ──
  {
    const want = { id: "l1", note: "ป้าย", nested: [{ ok: 1 }] };
    const [r, t, s] = [await rest("GET", "/qb/leak", K.admin), await tool(K.admin, "hr_qb_leak"), await tool(K.admin, "hr_qb_synthetic")];
    const { notice, ...body } = t;
    ck("O1", { rest: canon(r.body.data) === canon(want), tool: !!notice && canon(body) === canon(want), synth: isErr(s) && (await rest("GET", "/qb/synthetic", K.admin)).st >= 400 }, JSON.stringify([r.body, t, s]).slice(0, 400));
    const big = BR.hrToolBody({ rows: [{ id: "keep" }], people: Array.from({ length: 400 }, (_, i) => ({ id: `p${i}`, name: "ชื่อยาวพอสมควร" })) });
    const a = await tool(U.owner, "hr_qb_save", { name: "ฐานล่ม" });
    boom = true;
    const e = await confirm(U.owner, a.proposalId);
    boom = false;
    const st = (await prop(a.proposalId)).status;
    ck("P1", { rows: canon(big.rows) === canon([{ id: "keep" }]) && big.people.length > 5 && big.people.length < 400 && big.truncated === true && !("otherRows" in big), db: !e.ok && /ชั่วคราว/.test(e.note) && st === "PENDING" && (await refusedCode(a.proposalId)) === "ERROR", hidden: BUN.HR_NEW_BUNDLES_VISIBLE === true || canon(BUN.HR_OFFERED_BUNDLES) === canon(["hr-read", "hr-leave", "hr-payroll-read"]), server: canon([...BUN.HR_ALL_BUNDLES].sort()) === canon([...KEYS.HR_BUNDLE_IDS].sort()) }, JSON.stringify([e, st, big.rows, big.people?.length, BUN.HR_OFFERED_BUNDLES]).slice(0, 400));
  }
}

let crashed = "";
try {
  statics();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
