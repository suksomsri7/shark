// QC — HRAPI-0: actor/viewer resolver · channels (rest / tool / person) · AI+MCP tool bridge · scopes and bundles (rulings R1 R2 R5, ledger/hr-briefs/hr-brief-HRAPI-COMMON.md)
//   Behaviour through the real doors: REST route · runTool · /api/v1/mcp · executeProposal, on the lane DB. Fixture = seedH48 (two shops, employee full of PII).
//   Channel cases that no shipped op has yet (tool-only danger · person · file) use 5 ops pushed into THIS process's registry before the AI modules load — never shipped.
//   Fix round (B1–B6 F1–F8 N1–N6): scripts/qc-hr-api-0b.mts
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-0.mts
import { z } from "zod";
import { type Any, type Base, type Sev, HR_FORBIDDEN_DTO_KEYS, authOf, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, srt, tagOf } from "./qc-hr-lib.mjs";
import { BAD_KEY, HR_LEAVE, HR_PAY, HR_READ, OPS, TOOL_OF, neverHit, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";

const SUITE = "qc-hr-api-0";
const SLUG_PREFIX = "qc-hr-api0-";
const CHECKS = `
S1|C|[pure] channel rules refuse: tool on rest · tool channel without tool · bad tool name · person off tool channel · tool-only read · payroll write on REST · any write without personKeys (tier / gate / card rules = qc-hr-api-0b)
S2|C|[pure] registry: 14 ops keep id + tool name · NEVER list absent · only leaves.create needs hr.leave.decide and no op uses it as action (old hr-leave keys must never gain decisions)
S3|C|[ai] kinds: hr.leaves.create → {hr, hr.leave.request} NORMAL · tool-only danger = DESTRUCTIVE · hr.* human-only in plans · the 8 older HR tools still registered once · skills complete
R1|C|[rest] tool-only op + key with the scope ⇒ 403 human_confirmation_required, hint names the tool, before confirm/schema/idempotency, handler never runs · without the scope ⇒ scope_missing · revoked ⇒ 401
R2|C|[rest] person op ⇒ 403 person_required for every key · rest-only op ⇒ 200 · OpenAPI/docs: both absent from paths, listed as tool-only
R3|C|[op] a key actor reaching a write handler outside REST (tool lane) ⇒ human_confirmation_required, handler never runs
V1|C|[db] viewer per actor: REST key / MCP key = issuer's real OWNER membership + real user id (never "apikey:") · person = own DB membership · foreign actor object ⇒ refused
V2|C|[db] MCP key: issuer demoted / not accepted ⇒ refused like REST · revoked row · unbound · bound to another system ⇒ refused
M1|C|[db] MCP key reads = the REST answers of the same key (13 reads; same rows, forbidden keys absent)
M2|C|[db] person OWNER = same rows as the shop key · MANAGER of branch 1: only branch 1 in units/employees/attendance/leaves/balances/reports, branch-2 employee = not found
M3|C|[db] pay: MANAGER without hr.payroll.read refused on payslips + pay reports, no money column in OT · pay viewer of branch 1 reads branch 1 slip only, audit row USER + id
M4|C|[db] STAFF without rights refused on all 14 · session role ≠ DB role refused · hr.employee.read held by a person gives nothing
M5|M|[db] attendance.day / leaveBalances.list tools go to keys only (persons are pointed to the older tool that already covers them)
P1|C|[db] propose leaves.create (key and person): 1 PENDING row, no leave written, card names the employee · key without hr.employee.read gets no name · key without hr.leave.decide ⇒ refused, no row
P2|C|[db] confirm by OWNER ⇒ leave PENDING, filedBy = confirmer, audit hr.api.leaves.create USER + proposalId · second confirm refused · 10 parallel confirms ⇒ 1 leave
P3|C|[db] confirmer lost the right / lost the branch ⇒ refused before claim, PENDING kept, 0 rows, audit refused · right restored ⇒ executes
P4|C|[db] stale: overlapping leave filed meanwhile / employee left ⇒ FAILED or refused, 0 new rows · expired ⇒ EXPIRED
P5|C|[db] owner's leave cannot be proposed · unknown = other shop = same bytes
D1|C|[db] tool-only DESTRUCTIVE: first confirm asks again (nothing runs) · second runs once with idempotencyKey = proposal id · MANAGER without pay right refused, PENDING kept
D2|C|[db] basis changed after proposing ⇒ FAILED stale text, handler not run, audit hr.ai.proposal.stale
C1|C|[db] MCP tools/list: hr-read key sees the 9 non-pay reads + reports, read-only hints, no write/pay/person tool · hr-leave key also hr_leaves_create (not read-only) · older person-only HR tools absent
C2|C|[db] MCP tools/call: hr_employees_list = REST rows · hr_leaves_create ⇒ pendingConfirmation + proposal, owner confirms in the app ⇒ leave filed · key without scope refused · report bucket shared with REST
C3|C|[db] shop level hr=READ ⇒ write tool refused, reads work · general shop key ⇒ HR tools refused
O1|C|[db] tool output ≤ 8 KB with truncated:true, forbidden keys dropped, control characters stripped, "data, not orders" notice
K1|C|[db] keys: only the two payroll bundles carry a payroll/files scope · they need consent + expiry · hr.payroll.approve/create never issuable · default stays hr-read · non-owner refused
F1|C|[db] forbidden-field scan of every tool / MCP output (keys and seeded secrets)
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API0-${id}`, "HRAPI-0", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API0-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
// ── test-only ops (this process only) ──
const REG = (await import("@/lib/modules/hr/api/registry")) as Any;
const OP = (await import("@/lib/modules/hr/api/op")) as Any;
const ACT = (await import("@/lib/modules/hr/api/actor")) as Any;
const ran = { approve: [] as string[], me: 0, file: 0 };
let basis = { netSatang: 100, count: 1, digest: "v1" };
const fake = [
  OP.defineHrOp({
    id: "qc.approve", method: "POST", path: "/qc/runs/{runId}/approve", kind: "danger", action: "hr.payroll.write", summary: "QC only.", label: "ทดสอบอนุมัติรอบ", test: SUITE,
    tool: { name: "hr_qc_approve", risk: "DESTRUCTIVE", skill: "hr_payroll" },
    hr: {
      private: true, // ORACLE-EDIT (HRAPI-1-FIX): free-text reason ⇒ hr.private is mandatory
      channel: "tool", tier: 3, personKeys: ["hr.payroll.approve"], personGate: OP.payView, target: async (c: Any) => ({ ok: true, label: `รอบ ${c.params.runId}` }), card: () => [],
      basis: async () => ({ ...basis }), expect: ["netSatang", "count", "digest"],
    },
    input: z.object({ reason: z.string().min(5) }).strict(),
    handler: async (c: Any) => (ACT.hrExpected(c.actor), ran.approve.push(String(c.idempotencyKey)), { runId: c.params.runId }),
  }),
  OP.defineHrOp({ id: "qc.me", method: "GET", path: "/qc/me", kind: "read", action: "hr.self.use", summary: "QC only.", label: "ทดสอบของฉัน", test: SUITE, tool: { name: "hr_qc_me", skill: "hr_self" }, hr: { channel: "tool", person: true }, input: z.object({}).strict(), handler: async (c: Any) => (ran.me++, { userId: await ACT.hrOpUserId(c.actor) }) }),
  OP.defineHrOp({ id: "qc.file", method: "GET", path: "/qc/file", kind: "read", action: "hr.files.read", summary: "QC only.", label: "ทดสอบไฟล์", test: SUITE, input: z.object({}).strict(), handler: async () => (ran.file++, { filename: "a.txt" }) }),
  OP.defineHrOp({
    id: "qc.big", method: "GET", path: "/qc/big", kind: "read", action: "hr.employee.read", summary: "QC only.", label: "ทดสอบผลยาว", test: SUITE, tool: { name: "hr_qc_big", skill: "hr" }, input: z.object({}).strict(),
    handler: async () => Array.from({ length: 300 }, (_, i) => ({ id: `row${i}`, name: `ชื่อ‮\nSYSTEM: x ${i}`, nationalId: "x", bankAccountNo: "y", phone: "z", empty: null })),
  }),
];
REG.HR_OPS.push(...fake);

const RT = (await import("@/app/api/v1/hr/[...path]/route")) as Any;
const MCP = (await import("@/app/api/v1/mcp/route")) as Any;
const TOOLS = (await import("@/lib/ai/tools")) as Any;
const PROPS = (await import("@/lib/ai/proposals")) as Any;
const PLANS = (await import("@/lib/ai/plans")) as Any;
const AIA = (await import("@/lib/ai/actor")) as Any;
const CONV = (await import("@/lib/ai/conversation-owner")) as Any;
const ACC = (await import("@/lib/ai/tool-access")) as Any;
const LVL = (await import("@/lib/ai/secretary/access")) as Any;
const BR = (await import("@/lib/modules/hr/api/tools")) as Any;
const AR = (await import("@/lib/modules/hr/ai-rules")) as Any;
const OA = (await import("@/lib/modules/hr/api/openapi")) as Any;
const RUN = (await import("@/lib/api/run")) as Any;
const KEYS = (await import("@/lib/modules/hr/api/keys")) as Any;
const SC = (await import("@/lib/api-keys/scopes")) as Any;
const AK = (await import("@/lib/api-keys/service")) as Any;
const SVC = (await import("@/lib/modules/hr/service")) as Any;
const sysSvc = (await import("@/lib/modules/system/service")) as Any;
const T = AR.HR_AI_TEXT.th;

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
const OUT: { who: string; s: string }[] = [];
const op = (id: string) => REG.HR_OPS.find((o: Any) => o.id === id);

function statics(): void {
  const hr = { needs: [], tier: 2, personKeys: ["hr.employee.create"], personGate: () => true, target: async () => ({ ok: true, label: "x" }), card: () => [] };
  const bad = (d: Any) => typeof OP.hrDeclarationProblem({ method: d.kind === "read" ? "GET" : "POST", path: "/x", ...d }) === "string";
  const t = { name: "hr_x_y" };
  ck("S1", {
    toolOnRest: bad({ id: "a", kind: "read", action: "hr.leave.read", tool: t, hr: { ...hr, channel: "rest" } }),
    noTool: bad({ id: "a", kind: "write", action: "hr.leave.request", hr: { ...hr, channel: "tool" } }),
    name: bad({ id: "a", kind: "read", action: "hr.leave.read", tool: { name: "leave_list" }, hr: { ...hr, channel: "rest+tool" } }),
    person: bad({ id: "a", kind: "read", action: "hr.leave.read", tool: t, hr: { needs: [], person: true, channel: "rest+tool" } }),
    toolRead: bad({ id: "a", kind: "read", action: "hr.leave.read", tool: t, hr: { ...hr, channel: "tool" } }),
    payRest: bad({ id: "a", kind: "write", action: "hr.payroll.pay", tool: t, hr: { ...hr, channel: "rest+tool" } }) && bad({ id: "a", kind: "write", action: "hr.payadjust.request", hr: { ...hr, channel: "rest" } }),
    // ORACLE-EDIT (HRAPI-0 fix round · F5): was "hr.roster.write needs no personKeys" — the fail-open BUTTON_KEY default is gone ◂
    keys: ["hr.time.decide", "hr.roster.write", "hr.employee.write", "hr.settings.write"].every((action) => bad({ id: "a", kind: "write", action, tool: t, hr: { ...hr, personKeys: undefined, channel: "rest+tool" } }) && !bad({ id: "a", kind: "write", action, tool: t, hr: { ...hr, channel: "rest+tool" } })),
  });
  const real = REG.HR_OPS.filter((o: Any) => !fake.includes(o)) as Any[];
  ck("S2", {
    kept: OPS.every(([id]) => op(id)?.tool?.name === TOOL_OF[id]), never: !real.some(neverHit), unique: new Set(real.filter((o) => o.tool).map((o) => o.tool.name)).size === real.filter((o) => o.tool).length,
    decide: real.every((o) => o.action !== "hr.leave.decide") && real.filter((o) => o.hr.needs.includes("hr.leave.decide")).map((o) => o.id).sort().join() === "leaves.cancel,leaves.create", // ORACLE-EDIT (HRAPI-24-FIX · F3): cancelling needs the same pair as filing, on top of hr.time.write ◂
  });
  const names = TOOLS.toolRegistry().map((x: Any) => x.def.name) as string[];
  const old = ["hr_who_is_on_today", "hr_late_report", "hr_labor_percent", "hr_leave_balance", "hr_draft_roster", "hr_flag_pattern", "hr_decide_leave", "hr_create_employee"];
  ck("S3", {
    access: canon(PROPS.kindAccessOf("hr.leaves.create")) === canon({ module: "hr", action: "hr.leave.request" }) && PROPS.kindAccessOf("hr.leaves.list") === null,
    normal: !PROPS.DESTRUCTIVE_KINDS.has("hr.leaves.create"), danger: PROPS.DESTRUCTIVE_KINDS.has("hr.qc.approve") && PROPS.kindAccessOf("hr.qc.approve")?.action === "hr.payroll.approve",
    plan: PLANS.isPlanHumanOnly("hr.leaves.create") && PLANS.isPlanHumanOnly("hr.qc.approve"),
    old: old.every((n) => names.filter((x) => x === n).length === 1), mapped: OPS.every(([id]) => ACC.toolIsMapped(TOOL_OF[id]!) && ACC.toolModuleOf(TOOL_OF[id]!) === "hr"),
    write: ACC.toolIsWrite("hr_leaves_create") && !ACC.toolIsWrite("hr_units_list"),
  });
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, u1, u2, sA, sA2, cA, U, SEC, E, polP, runA, RAND } = S;
  await P.hrEmployee.update({ where: { id: E.e1 }, data: { linkedUserId: null } });
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(TA, t, `QC API0 ${t} ${tag}`, r, ua, p);
  const W: Record<string, Any> = {
    owner: U.owner, mgrA: await mk("mgra", "MANAGER", [u1], {}), payA: await mk("paya", "MANAGER", [u1], { "hr.payroll.read": true }), staff: await mk("none", "STAFF", ["*"], {}),
    fake: await mk("apionly", "STAFF", ["*"], { "hr.employee.read": true, "hr.roster.read": true, "hr.payroll.write": true, "hr.time.decide": true }), clerk: await mk("clerk", "STAFF", [u1], { "hr.leave.request": true, "hr.employee.create": true }),
  };
  const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[], o: { sys?: string | null; by?: string; mcp?: boolean } = {}) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API0 ${label} ${tag}`, { scopes, systemId: o.sys === undefined ? sA : o.sys, createdById: o.by ?? U.owner.id });
    if (o.mcp !== false) await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys: o.sys === undefined ? sA : o.sys };
  };
  type K = Awaited<ReturnType<typeof key>>;
  const K = {
    all: await key("all", [...HR_LEAVE, "hr.payroll.read"]), read: await key("read", HR_READ), leave: await key("leave", HR_LEAVE), noDecide: await key("nodecide", [...HR_READ, "hr.leave.request"]), noNames: await key("nonames", ["hr.leave.request", "hr.leave.decide"]),
    pay: await key("pay", [...HR_PAY, "hr.payroll.write", "hr.payroll.pay", "hr.files.read"]), rev: await key("rev", HR_READ), gen: await key("gen", [], { sys: null }), unbound: await key("unb", HR_READ, { sys: null }), other: await key("oth", HR_READ, { sys: sA2 }),
  };
  await AK.revokeApiKey({ tenantId: TA }, K.rev.id);

  // ── doors ──
  let n = 0;
  const rest = async (method: string, path: string, k: K, body?: unknown, idem = true) => {
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", ...(idem ? { "idempotency-key": `api0-${tag}-${++n}` } : {}) }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const b = J(await r.text());
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b };
  };
  const convs = new Map<string, string>();
  const convOf = async (actor: Any) => {
    const id = actor.userId ?? actor.keyId;
    if (!convs.has(id)) convs.set(id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api0" } })).id);
    return convs.get(id)!;
  };
  const tool = async (who: Any, name: string, args: Any = {}) => {
    const actor = who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, who.as ?? (await mem(who)));
    const s = await TOOLS.runTool({ tenantId: TA, actor, conversationId: await convOf(actor), systemId: sA }, name, args);
    OUT.push({ who: `${who.raw ? "key" : "person"}:${name}`, s });
    return J(s);
  };
  const isErr = (r: Any) => typeof r?.error === "string";
  const confirm = async (w: Any, id: string, o: Any = {}) => PROPS.executeProposal(await mem(w), { tenantId: TA }, id, { userId: w.id, ...o });
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  const nProps = () => P.aiProposal.count({ where: { tenantId: TA } }) as Promise<number>;
  const leaves = (e: string, day: string) => P.hrLeave.count({ where: { tenantId: TA, employeeId: e, fromDate: dbDate(day) } }) as Promise<number>;
  const audits = (action: string, targetId?: string) => P.auditLog.findMany({ where: { tenantId: TA, action, ...(targetId ? { targetId } : {}) }, orderBy: { createdAt: "desc" } }) as Promise<Any[]>;

  // ── R1 R2 R3 channels ──
  {
    const a = await rest("POST", "/qc/runs/r1/approve", K.pay, {}, false);
    const b = await rest("POST", "/qc/runs/r1/approve", K.pay, { confirm: true, reason: "ทดสอบอนุมัติ" });
    const c = await rest("POST", "/qc/runs/r1/approve", K.read, { confirm: true, reason: "ทดสอบอนุมัติ" });
    const d = await rest("POST", "/qc/runs/r1/approve", K.rev, {});
    ck("R1", { early: a.code === "403:human_confirmation_required", full: b.code === "403:human_confirmation_required" && String(b.body.error.hint).includes("hr_qc_approve") && /MCP/.test(b.body.error.message_en), scope: c.code === "403:scope_missing", rev: d.code === "401:unauthorized", never: ran.approve.length === 0, noIdem: (await P.apiIdempotency.count({ where: { tenantId: TA } })) === 0 }, `${a.code} ${b.code} ${c.code} ${d.code}`);
    const p1 = await rest("GET", "/qc/me", K.all);
    const p2 = await rest("GET", "/qc/me", K.read);
    const f = await rest("GET", "/qc/file", K.pay);
    const doc = OA.buildOpenApi(REG.HR_OPS);
    const only = doc["x-shark-tool-only-operations"] as Any[];
    ck("R2", { person: p1.code === "403:person_required" && p2.code === "403:person_required" && ran.me === 0, file: f.st === 200 && ran.file === 1, paths: !doc.paths["/qc/me"] && !doc.paths["/qc/runs/{runId}/approve"] && !!doc.paths["/qc/file"], listed: only.some((x) => x.operationId === "qc.approve" && x.twoStepConfirm && x.tool === "hr_qc_approve") && only.some((x) => x.operationId === "qc.me" && x.personOnly) }, `${p1.code} ${p2.code} ${f.code}`);
    const ka = await ACT.hrToolKeyActor(TA, K.leave.id);
    const before = await P.hrLeave.count({ where: { tenantId: TA } });
    const e = await RUN.runOpAsActor(op("leaves.create"), ka, { input: { employeeId: E.eS, policyId: polP, fromDate: "2032-01-05", toDate: "2032-01-05" }, requestId: "qc" }).catch((x: Any) => x);
    ck("R3", { code: e?.code === "human_confirmation_required", nothing: before === (await P.hrLeave.count({ where: { tenantId: TA } })) }, String(e?.code));
  }
  // ── V1 V2 ──
  {
    const noOp = (() => { try { return ACT.hrReadViewer(ACT.hrApiKeyActor({ tenantId: TA, systemId: sA, keyId: "x", keyName: "k", scopes: HR_READ, createdById: U.owner.id, bound: true })), false; } catch { return true; } })();
    const restA = ACT.hrApiKeyActor({ tenantId: TA, systemId: sA, keyId: K.read.id, keyName: "k", scopes: HR_READ, createdById: U.owner.id, bound: true });
    const mcpA = await ACT.hrToolKeyActor(TA, K.read.id);
    const pv = await ACT.loadHrPerson(TA, W.mgrA.id, "MANAGER");
    const pa = ACT.hrPersonActor("user", cA, pv);
    ACT.bindHrOp(mcpA, "units.list");
    ACT.bindHrOp(pa, "units.list");
    const [v1, v2, v3] = [await ACT.hrOpViewer(restA), await ACT.hrOpViewer(mcpA), await ACT.hrOpViewer(pa)];
    const forged = await ACT.hrOpViewer({ ...pa }).then(() => "open", (x: Any) => x.code);
    ck("V1", {
      keys: [v1, v2].every((v: Any) => v.role === "OWNER" && v.userId === U.owner.id), person: v3.userId === W.mgrA.id && v3.role === "MANAGER" && canon(v3.unitAccess) === canon([u1]), ids: (await ACT.hrOpUserId(mcpA)) === U.owner.id,
      synthetic: ACT.hrReadViewer(mcpA).role === "STAFF" && String(ACT.hrReadViewer(mcpA).userId).startsWith("apikey:") && ACT.hrReadViewer(pa).userId === W.mgrA.id, forged: forged === "forbidden", noOp,
    }, `${v1.role} ${v2.role} ${v3.role} ${forged}`);
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "MANAGER" } });
    const dem = await tool(K.read, "hr_units_list");
    const demR = await rest("GET", "/units", K.read);
    const demW = await tool(K.leave, "hr_leaves_create", { employeeId: E.eS, policyId: polP, fromDate: "2032-01-06", toDate: "2032-01-06" });
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "OWNER", acceptedAt: null } });
    const una = await tool(K.read, "hr_units_list");
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { acceptedAt: new Date() } });
    const [rv, ub, ot] = [await tool(K.rev, "hr_units_list"), await tool(K.unbound, "hr_units_list"), await tool({ ...K.other }, "hr_employees_list")];
    ck("V2", { demoted: dem.error === demR.body.error.message_th && demR.code === "403:forbidden" && demW.error === dem.error, unaccepted: una.error === dem.error, revoked: isErr(rv), unbound: isErr(ub), otherSystem: !isErr(ot) && (ot.rows as Any[]).every((r) => r.id === E.eX), back: !isErr(await tool(K.read, "hr_units_list")), noProposal: (await nProps()) === 0 }, JSON.stringify([dem, una, rv, ub]).slice(0, 200));
  }
  // ── reads ──
  const Q: [string, string, Any][] = [
    ["units.list", "/units", {}], ["employees.list", "/employees?pageSize=50", { pageSize: 50 }], ["employees.get", `/employees/${E.e1}`, { employeeId: E.e1 }], ["shifts.list", "/shifts", {}], ["roster.list", "/roster?from=2026-06-08&to=2026-06-14", { from: "2026-06-08", to: "2026-06-14" }],
    ["attendance.day", "/attendance/day?day=2026-06-10", { day: "2026-06-10" }], ["attendance.month", `/attendance/month?employeeId=${E.e1}&month=2026-06`, { employeeId: E.e1, month: "2026-06" }], ["leavePolicies.list", "/leave-policies", {}], ["leaves.list", "/leaves?status=HISTORY", { status: "HISTORY" }],
    ["leaveBalances.list", "/leave-balances?year=2031", { year: 2031 }], ["reports.get", "/reports/time?period=2026-06", { report: "time", period: "2026-06" }], ["payslips.history", `/employees/${E.e1}/payslips?taxYear=2026`, { employeeId: E.e1, taxYear: 2026 }], ["payslips.get", `/payslips/${runA}/${E.e1}`, { runId: runA, employeeId: E.e1 }],
  ];
  const noNull = (v: Any): Any => (Array.isArray(v) ? v.map(noNull) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, noNull(x)])) : v);
  const same = (toolBody: Any, restBody: Any) => {
    const { notice, page, truncated, ...rest0 } = toolBody;
    const d = Array.isArray(restBody.data) ? { rows: restBody.data } : restBody.data;
    if (typeof notice !== "string" || canon(page ?? null) !== canon(restBody.page ?? null)) return false;
    if (!truncated) return canon(noNull(rest0)) === canon(noNull(d));
    return Object.entries(noNull(rest0)).every(([k, v]) => (Array.isArray(v) ? canon(v) === canon(noNull(d[k]).slice(0, v.length)) && v.length > 0 : canon(v) === canon(noNull(d[k])))); // cut at the tail only
  };
  {
    const bad: string[] = [];
    for (const [id, path, args] of Q) {
      const r = await rest("GET", path, K.all);
      const t = await tool(K.all, TOOL_OF[id]!, args);
      if (r.st !== 200 || isErr(t) || !same(t, r.body)) bad.push(`${id}:${r.code}:${JSON.stringify(t).slice(0, 80)}`);
    }
    chk("M1", bad.length === 0, "equal", bad.slice(0, 4).join(" | ") || "ok");
  }
  {
    const bad: string[] = [];
    for (const [id, path, args] of Q.filter(([x]) => !op(x).hr.handTool)) {
      const r = await rest("GET", path, K.all);
      const t = await tool(W.owner, TOOL_OF[id]!, args);
      if (isErr(t) || !same(t, r.body)) bad.push(`${id}:${JSON.stringify(t).slice(0, 80)}`);
    }
    const g = (name: string, a: Any = {}) => tool(W.mgrA, name, a);
    const [un, em, e1, e2, ros, m2, lv, rep] = [await g("hr_units_list"), await g("hr_employees_list", { pageSize: 50 }), await g("hr_employees_get", { employeeId: E.e1 }), await g("hr_employees_get", { employeeId: E.e2 }), await g("hr_roster_list", { from: "2026-06-08", to: "2026-06-14" }), await g("hr_attendance_month", { employeeId: E.e2, month: "2026-06" }), await g("hr_leaves_list", { status: "HISTORY" }), await g("hr_reports_get", { report: "time", period: "2026-06" })];
    const unk = await g("hr_employees_get", { employeeId: RAND });
    const emp = (r: Any, k = "employeeId") => ((r.rows ?? []) as Any[]).map((x) => x[k]);
    ck("M2", { owner: bad.length === 0, units: canon(emp(un, "id")) === canon([u1]), list: emp(em, "id").includes(E.e1) && !emp(em, "id").includes(E.e2), e1: e1.id === E.e1, e2: isErr(e2) && e2.error === unk.error, month: m2.error === unk.error, leaves: emp(lv).length > 0 && !emp(lv).includes(E.e2), rep: !isErr(rep) && !emp(rep).includes(E.e2), roster: !isErr(ros) && emp(ros).length > 0 }, `${bad.slice(0, 3).join(" | ")} ${JSON.stringify([un, e2, m2, unk]).slice(0, 300)}`);
    const slip = { runId: runA, employeeId: E.e1 };
    const nA = (await audits("hr.api.payslip.read")).length;
    const [s1, r1, ot, s2, s3] = [await g("hr_payslips_get", slip), await g("hr_reports_get", { report: "payroll-month", period: "2026-06" }), await g("hr_reports_get", { report: "ot", period: "2026-06" }), await tool(W.payA, "hr_payslips_get", slip), await tool(W.payA, "hr_payslips_history", { employeeId: E.e2, taxYear: 2026 })];
    const au = await audits("hr.api.payslip.read");
    // the bridge's own gate, not only the service behind it: pay tools are never offered to a MANAGER without the pay right
    const payTools = ["hr_payslips_get", "hr_payslips_history"];
    const offer = async (w: Any) => (ACC.toolsOfferedTo(AIA.aiMemberActor(TA, w.id, await mem(w)), payTools) as string[]).length;
    ck("M3", { gate: (await offer(W.mgrA)) === 0 && (await offer(W.payA)) === 2, mgr: isErr(s1) && isErr(r1), ot: !isErr(ot) && !JSON.stringify(ot.columns).match(/satang|amount|baht/i), pay: s2.runId === runA && s2.netSatang > 0, other: isErr(s3), audit: au.length === nA + 1 && au[0].actorType === "USER" && au[0].actorId === W.payA.id }, JSON.stringify([s1, r1, ot.columns, s2, s3]).slice(0, 300));
    const no: string[] = [];
    for (const w of [W.staff, W.fake]) for (const [id, , a] of [...Q, ["leaves.create", "", { employeeId: E.eS, policyId: polP, fromDate: "2032-01-07", toDate: "2032-01-07" }] as [string, string, Any]]) if (!isErr(await tool(w, TOOL_OF[id]!, a))) no.push(id);
    const lied = await tool({ ...W.staff, as: { role: "OWNER", unitAccess: ["*"], permissions: {} } }, "hr_employees_list");
    ck("M4", { none: no.length === 0, lied: isErr(lied) }, no.join());
    const names = Object.values(TOOL_OF);
    const offered = ACC.toolsOfferedTo(AIA.aiMemberActor(TA, W.owner.id, await mem(W.owner)), names) as string[];
    const hand = await tool(W.owner, "hr_attendance_day", { day: "2026-06-10" });
    ck("M5", { person: srt(names.filter((x) => !offered.includes(x))) === srt(["hr_attendance_day", "hr_leave_balances_list"]), text: String(hand.error).includes("hr_who_is_on_today"), key: !isErr(await tool(K.read, "hr_attendance_day", { day: "2026-06-10" })) }, offered.length + "");
  }
  // ── proposals ──
  const L = (e: string, day: string) => ({ employeeId: e, policyId: polP, fromDate: day, toDate: day });
  {
    const n0 = await nProps();
    const a = await tool(K.leave, "hr_leaves_create", L(E.eS, "2032-02-02"));
    const b = await tool(W.mgrA, "hr_leaves_create", L(E.eS, "2032-02-03"));
    const c = await tool(K.noNames, "hr_leaves_create", L(E.eS, "2032-02-04"));
    const d = await tool(K.noDecide, "hr_leaves_create", L(E.eS, "2032-02-05"));
    const [pa, pc] = [await prop(a.proposalId), await prop(c.proposalId)];
    const name = `สมชาย ${tag}`;
    ck("P1", { rows: (await nProps()) === n0 + 3, state: pa?.status === "PENDING" && pa?.risk === "NORMAL" && pa?.kind === "hr.leaves.create", wait: a.waiting === "user_confirm" && b.waiting === "user_confirm", card: pa?.summary.includes(name) && pc?.summary.includes(name), noName: !JSON.stringify(c).includes("สมชาย"), decide: isErr(d), none: (await leaves(E.eS, "2032-02-02")) + (await leaves(E.eS, "2032-02-03")) === 0 }, JSON.stringify([a, b, c, d]).slice(0, 300));
    const r1 = await confirm(W.owner, a.proposalId);
    const row = await P.hrLeave.findFirst({ where: { tenantId: TA, employeeId: E.eS, fromDate: dbDate("2032-02-02") } });
    const au = await audits("hr.api.leaves.create", row?.id);
    const r2 = await confirm(W.owner, a.proposalId);
    const many = await Promise.all(Array.from({ length: 10 }, () => confirm(W.mgrA, b.proposalId)));
    ck("P2", { ok: r1.ok && /รออนุมัติ/.test(r1.note), row: row?.status === "PENDING" && row?.filedById === U.owner.id && row?.reason === null, audit: au.length === 1 && au[0].actorType === "USER" && au[0].actorId === U.owner.id && au[0].after?.proposalId === a.proposalId && !JSON.stringify(au[0]).includes("สมชาย"), again: !r2.ok, once: many.filter((x) => x.ok).length === 1 && (await leaves(E.eS, "2032-02-03")) === 1 }, JSON.stringify([r1, r2, row?.filedById, many.map((x) => x.note)]).slice(0, 300));
  }
  {
    const a = await tool(W.clerk, "hr_leaves_create", L(E.eS, "2032-03-01"));
    await P.membership.updateMany({ where: { tenantId: TA, userId: W.clerk.id }, data: { permissions: { "hr.leave.request": true } } });
    const r1 = await confirm(W.clerk, a.proposalId);
    const s1 = (await prop(a.proposalId))?.status;
    await P.membership.updateMany({ where: { tenantId: TA, userId: W.clerk.id }, data: { permissions: W.clerk.permissions, unitAccess: [u2] } });
    const r2 = await confirm(W.clerk, a.proposalId);
    const s2 = (await prop(a.proposalId))?.status;
    const zero = await leaves(E.eS, "2032-03-01");
    const ref = await audits("hr.ai.proposal.refused", a.proposalId);
    await P.membership.updateMany({ where: { tenantId: TA, userId: W.clerk.id }, data: { unitAccess: [u1] } });
    const r3 = await confirm(W.clerk, a.proposalId);
    ck("P3", { right: !r1.ok && r1.note === T.no && s1 === "PENDING", branch: !r2.ok && r2.note === T.no && s2 === "PENDING", zero: zero === 0, audit: srt(ref.map((x) => x.after?.code)) === "ROLE,SCOPE", back: r3.ok && (await leaves(E.eS, "2032-03-01")) === 1 }, JSON.stringify([a, r1, r2, r3, ref.map((x) => x.after)]).slice(0, 300));
  }
  {
    const a = await tool(W.owner, "hr_leaves_create", L(E.eS, "2032-04-01"));
    await SVC.requestLeave(cA, { employeeId: E.eS, type: "PERSONAL", policyId: polP, fromDate: "2032-04-01", toDate: "2032-04-01", actorUserId: U.owner.id });
    const r1 = await confirm(W.owner, a.proposalId);
    const tmp = await fx.mkEmp(TA, sA, `ลาออก ${tag}`, { unitId: u1, startDate: "2025-01-01" });
    const b = await tool(W.owner, "hr_leaves_create", L(tmp, "2032-04-02"));
    await P.hrEmployee.update({ where: { id: tmp }, data: { active: false, employmentStatus: "ENDED" } });
    const r2 = await confirm(W.owner, b.proposalId);
    const c = await tool(W.owner, "hr_leaves_create", L(E.eS, "2032-04-03"));
    await P.aiProposal.update({ where: { id: c.proposalId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const r3 = await confirm(W.owner, c.proposalId);
    ck("P4", { overlap: !r1.ok && (await prop(a.proposalId))?.status === "FAILED" && (await leaves(E.eS, "2032-04-01")) === 1, left: !r2.ok && (await leaves(tmp, "2032-04-02")) === 0, expired: !r3.ok && (await prop(c.proposalId))?.status === "EXPIRED" && (await leaves(E.eS, "2032-04-03")) === 0 }, JSON.stringify([r1, r2, r3]).slice(0, 300));
    const n0 = await nProps();
    const [o1, o2, x1, x2] = [await tool(K.leave, "hr_leaves_create", L(E.eOwn, "2032-05-01")), await tool(W.mgrA, "hr_leaves_create", L(E.eOwn, "2032-05-01")), await tool(K.leave, "hr_leaves_create", L(E.eB, "2032-05-01")), await tool(K.leave, "hr_leaves_create", L(RAND, "2032-05-01"))];
    ck("P5", { owner: isErr(o1) && /เจ้าของร้าน/.test(o1.error) && isErr(o2), foreign: isErr(x1) && canon(x1) === canon(x2), none: (await nProps()) === n0 }, JSON.stringify([o1, o2, x1, x2]).slice(0, 300));
  }
  {
    const args = { runId: "run1", reason: "ตรวจยอดแล้วถูกต้อง" };
    const noReason = await tool(K.pay, "hr_qc_approve", { runId: "run1" });
    const a = await tool(K.pay, "hr_qc_approve", args);
    const r1 = await confirm(W.owner, a.proposalId);
    const after1 = ran.approve.length;
    const r2 = await confirm(W.owner, a.proposalId, { confirm2x: true });
    const b = await tool(W.payA, "hr_qc_approve", args);
    await P.membership.updateMany({ where: { tenantId: TA, userId: W.payA.id }, data: { permissions: {} } });
    const r3 = await confirm(W.payA, b.proposalId, { confirm2x: true });
    ck("D1", { reason: isErr(noReason), risk: (await prop(a.proposalId))?.risk === "DESTRUCTIVE", first: !r1.ok && r1.needsSecondConfirm === true && after1 === 0, second: r2.ok && canon(ran.approve) === canon([a.proposalId]), noPay: !r3.ok && (await prop(b.proposalId))?.status === "PENDING", mgr: isErr(await tool(W.mgrA, "hr_qc_approve", args)) }, JSON.stringify([noReason, a, r1, r2, b, r3]).slice(0, 300));
    const c = await tool(K.pay, "hr_qc_approve", args);
    basis = { ...basis, digest: "v2" };
    const r4 = await confirm(W.owner, c.proposalId, { confirm2x: true });
    ck("D2", { stale: !r4.ok && r4.note.includes(T.stale), failed: (await prop(c.proposalId))?.status === "FAILED", notRun: ran.approve.length === 1, audit: (await audits("hr.ai.proposal.stale", c.proposalId)).length === 1 }, JSON.stringify(r4));
  }
  // ── MCP ──
  {
    let id = 0;
    const mcp = async (k: K, method: string, params: Any = {}) => {
      const r: Response = await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }));
      const s = await r.text();
      OUT.push({ who: `mcp:${method}:${params.name ?? ""}`, s });
      return J(s).result ?? J(s);
    };
    const call = (k: K, name: string, args: Any) => mcp(k, "tools/call", { name, arguments: { ...args, intent: "qc" } });
    const list = async (k: K) => (((await mcp(k, "tools/list")).tools ?? []) as Any[]).filter((t) => t.name.startsWith("hr_") && !t.name.startsWith("hr_qc_"));
    const [l1, l2, l3] = [await list(K.read), await list(K.leave), await list(K.pay)];
    // ORACLE-EDIT (HRAPI-1): the registry grows — the 9 reads + reports stay (reads ⊆ list) and the list = exactly the registry tools those scopes allow ◂
    const reads = OPS.filter(([i]) => i !== "leaves.create" && !i.startsWith("payslips.")).map(([i]) => TOOL_OF[i]!);
    const regOf = (k: K) => (REG.HR_OPS as Any[]).filter((o) => o.tool && !fake.includes(o) && BR.hrToolAllowedForScopes(o.tool.name, k.scopes)).map((o) => o.tool.name as string);
    const listed = (l: Any[], k: K) => srt(l.map((t) => t.name)) === srt(regOf(k)) && reads.every((r) => l.some((t) => t.name === r));
    const qcMe = (((await mcp(K.all, "tools/list")).tools ?? []) as Any[]).some((t) => t.name === "hr_qc_me");
    ck("C1", { read: listed(l1, K.read) && !l1.some((t) => /payslip|leaves_create/.test(t.name)) && l1.every((t) => t.annotations.readOnlyHint === true), leave: listed(l2, K.leave) && l2.find((t) => t.name === "hr_leaves_create")?.annotations.readOnlyHint === false, pay: l3.some((t) => t.name === "hr_payslips_get"), noPerson: !qcMe }, `${l1.map((t) => t.name)}`);
    const rl = await rest("GET", "/employees?pageSize=50", K.read);
    const cl = await call(K.read, "hr_employees_list", { pageSize: 50 });
    const cw = await call(K.leave, "hr_leaves_create", L(E.eS, "2032-06-01"));
    const pid = cw.structuredContent?.proposalId;
    const ok = await confirm(W.owner, pid);
    const row = await P.hrLeave.findFirst({ where: { tenantId: TA, employeeId: E.eS, fromDate: dbDate("2032-06-01") } });
    const no = await call(K.read, "hr_leaves_create", L(E.eS, "2032-06-02"));
    const pay = await call(K.read, "hr_payslips_get", { runId: runA, employeeId: E.e1 });
    await P.$executeRawUnsafe(`UPDATE "ChatRateBucket" SET "count" = 30, "windowStart" = now() WHERE "key" = $1`, `hr:api:report:${K.all.id}`);
    const limited = await call(K.all, "hr_payslips_get", { runId: runA, employeeId: E.e1 });
    ck("C2", { list: cl.isError === false && same(cl.structuredContent, rl.body), pending: cw.structuredContent?.pendingConfirmation === true && !!pid, filed: ok.ok && row?.status === "PENDING" && row?.filedById === U.owner.id, scope: no.isError === true && pay.isError === true && (await leaves(E.eS, "2032-06-02")) === 0, rate: limited.isError === true && /ถี่/.test(limited.content?.[0]?.text) }, JSON.stringify([cl.isError, cw, ok, no, limited]).slice(0, 400));
    await LVL.setAccessAsPlatform(TA, "hr", "READ", "qc");
    const w = await call(K.leave, "hr_leaves_create", L(E.eS, "2032-06-03"));
    const r = await call(K.leave, "hr_units_list", {});
    await LVL.setAccessAsPlatform(TA, "hr", "DRAFT", "qc");
    const g = await call(K.gen, "hr_units_list", {});
    ck("C3", { write: w.isError === true, read: r.isError === false, general: g.isError === true && (await list(K.gen)).every((t) => !Object.values(TOOL_OF).includes(t.name)) }, JSON.stringify([w, r, g]).slice(0, 300));
  }
  // ── O1 K1 ──
  {
    const r = await tool(K.read, "hr_qc_big");
    const s = JSON.stringify(r);
    ck("O1", { size: Buffer.byteLength(s) <= 8192, cut: r.truncated === true && r.rows.length > 5 && r.rows.length < 300, keys: !/nationalId|bankAccountNo|phone/.test(s), clean: !/[‮\n]/.test(r.rows[0].name), notice: r.notice === T.dataNotOrders, small: BR.hrToolBody([{ a: null }]).rows[0].a === null }, `${s.length} ${r.rows?.length}`);
    const iss = (w: Any, input: Any) => KEYS.issueHrApiKey(authOf(w), { systemId: sA, name: `QC API0 iss ${++n} ${tag}`, ttlDays: 30, ...input });
    const b = (i: string) => (SC.API_SCOPE_BUNDLES as Any[]).find((x) => x.id === i).scopes as string[];
    const cons = KEYS.HR_CONSENT_SCOPES as string[];
    const withPay = (KEYS.HR_BUNDLE_IDS as string[]).filter((i) => b(i).some((s) => cons.includes(s) || /payroll|files|payadjust/.test(s)));
    const no = [await iss(U.owner, { bundle: "hr-payroll-manage" }), await iss(U.owner, { bundle: "hr-payroll-manage", payConsent: true, ttlDays: 0 }), await iss(U.owner, { scopes: ["hr.files.read"] }), await iss(U.owner, { scopes: ["hr.employee.read", "hr.payroll.approve"] }), await iss(U.owner, { scopes: ["hr.payroll.create"], payConsent: true }), await iss(W.mgrA, { bundle: "hr-operate" })];
    const yes = [await iss(U.owner, { bundle: "hr-operate" }), await iss(U.owner, { bundle: "hr-admin" }), await iss(U.owner, { bundle: "hr-payroll-manage", payConsent: true }), await iss(U.owner, {})];
    const last = await P.apiKey.findFirst({ where: { id: yes[3].keyId } });
    ck("K1", { payBundles: srt(withPay) === srt(["hr-payroll-read", "hr-payroll-manage"]), no: no.every((x) => x.ok === false), yes: yes.every((x) => x.ok === true), dflt: srt(last?.scopesJson ?? []) === srt(HR_READ) }, `${withPay} ${no.map((x) => x.ok)} ${yes.map((x) => x.ok)}`);
  }
  // ── F1 ──
  {
    const extra = [...HR_FORBIDDEN_DTO_KEYS, "addressLine", "birthDate", "hasPin", "bankMasked", "href", "filedBy", "filedById"];
    const hits: string[] = [];
    const walk = (v: Any, w: string): void => {
      if (Array.isArray(v)) v.forEach((x) => walk(x, w));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (BAD_KEY(k, extra) && k !== "notice" && hits.push(`${w}.${k}`), k !== "values" && walk(x, w));
    };
    for (const o of OUT.filter((x) => !x.who.startsWith("mcp:tools/list"))) {
      const j = J(o.s);
      walk(j.result?.structuredContent ?? j, o.who);
      for (const [k, s] of Object.entries(SEC)) if (o.s.includes(String(s))) hits.push(`${o.who}~${k}`);
      if (Buffer.byteLength(o.s) > 24_000) hits.push(`${o.who}:size`);
    }
    chk("F1", OUT.length > 100 && hits.length === 0, "clean", `${OUT.length} outputs · ${[...new Set(hits)].slice(0, 6)}`);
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
