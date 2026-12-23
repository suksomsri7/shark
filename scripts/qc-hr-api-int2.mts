// QC — HRAPI-INT-2A: checks that only make sense once tickets 0–11 are in one registry — the merged registry as a whole, one amount followed through four tickets,
//   a self-service request decided by somebody else, and the platform files all tickets share (inbox, MCP support cases).
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-int2.mts
import { readdirSync } from "node:fs";
import { type Any, type Base, type Sev, addDay, cleanupFx, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, rd, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { ACCT, world } from "./qc-hr-api-9-lib.mjs";
import * as RAT from "./hr-api-ratchet.mjs";

const SUITE = "qc-hr-api-int2";
const SLUG_PREFIX = "qc-hr-apint2-";
const CHECKS = `
D1|[pure] every op of the merged registry satisfies the declaration rules when they are run again on the registered op
D2|[pure] op id, tool name and method + path shape are unique · every path filled with ids is matched to its own op, not to a neighbour's
D3|[pure] every tool is in exactly the one skill its op names, no skill lists an HR tool that does not exist, and every hr_* tool named in a summary, hint or message exists
D4|[pure] ratchet: scopes keys already hold gained no op, no op file names an ungated writer or a punch service, one op creates punches
D5|[pure] every op with a file body has no tool and channel rest · every self-service op, pay op and hand-written private tool counts as secret for training data and MCP intent
R1|[db] a key with every scope of the registry calls every tool-only op directly over REST: 403 human_confirmation_required, self-service ops 403 person_required, nothing written, no proposal
M1|[db] one bonus through four tickets: filed and approved by tool (8), run created, approved and paid by tool (7), bank file made by tool and downloaded by a key (9), read by the employee (10): run row, card, file and slip agree to the satang
M2|[db] the bank file of that run holds one line for that person, with that person's account
L1|[db] leave filed by the employee (10) is decided by another person through hr_leaves_decide (3): the employee sees it approved, the quota is used once
L2|[db] the person who filed it cannot decide it even with the decide key: his own card is refused before it is claimed (stays PENDING, ticket 3 rule), and so is a card a key proposed · another person can still press it
B1|[db] the full-card reader shows the digits only to a person who may approve the card, everybody else in the room keeps the masked text · the inbox row stays masked and asks for the full card · other modules' rows stay masked (ORACLE-EDIT (HRAPI-INT-2B): main's inbox)
C1|[db] an HR pay tool that throws inside MCP: neither the support case nor the call log keeps the intent the client typed · an ordinary HR tool keeps it
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`APINT2-${id}`, "HRAPI-INT-2", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "APINT2-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1600));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const REG = (await import("@/lib/modules/hr/api/registry")) as Any;
const OPM = (await import("@/lib/modules/hr/api/op")) as Any;
const BR = (await import("@/lib/modules/hr/api/tools")) as Any;
const SK = (await import("@/lib/ai/skills")) as Any;
const TOOLS = (await import("@/lib/ai/tools")) as Any;
const OPS = REG.HR_OPS as Any[];
const op = (id: string): Any => OPS.find((o) => o.id === id);
const nm = (id: string): string => op(id).tool.name;
const dup = (xs: string[]): string[] => xs.filter((x, i) => xs.indexOf(x) !== i);
const filled = (path: string, v = "cqcnotreal0001"): string => path.replace(/\{\w+\}/g, v);
const PERSON = "403:person_required";
const HUMAN = "403:human_confirmation_required";

function statics(): void {
  const bad = OPS.flatMap((o) => { const p = OPM.hrDeclarationProblem(o) as string | null; return p ? [`${o.id}: ${p}`] : []; });
  // positive control: the judge does refuse a tier 3 op that a key could call directly
  const broken = OPM.hrDeclarationProblem({ ...op("payrollRuns.approve"), hr: { ...op("payrollRuns.approve").hr, channel: "rest+tool" } });
  ck("D1", { all: bad.length === 0, many: OPS.length > 150, control: typeof broken === "string" }, `${OPS.length} ${bad.slice(0, 5).join(" | ")}`);
  const mis = OPS.filter((o) => { const m = REG.matchOp(o.method, filled(o.path).split("/").filter(Boolean)); return m?.op.id !== o.id; }).map((o) => `${o.method} ${o.path}`);
  const d = { ids: dup(OPS.map((o) => o.id)), tools: dup(OPS.flatMap((o) => (o.tool ? [o.tool.name] : []))), paths: dup(OPS.map((o) => `${o.method} ${o.path.replace(/\{\w+\}/g, "{}")}`)) };
  ck("D2", { ids: !d.ids.length, tools: !d.tools.length, paths: !d.paths.length, match: mis.length === 0 }, JSON.stringify({ ...d, mis }));
  const skills = SK.SKILLS as Any[];
  const wrong = OPS.filter((o) => o.tool).filter((o) => { const at = skills.filter((s) => s.tools.includes(o.tool.name)).map((s) => s.id); return at.length !== 1 || at[0] !== (o.tool.skill ?? "hr"); }).map((o) => o.tool.name);
  const real = new Set((TOOLS.toolRegistry() as Any[]).map((t) => t.def.name as string));
  const ghosts = skills.flatMap((s) => (s.tools as string[]).filter((t) => t.startsWith("hr_") && !real.has(t)));
  const dir = "src/lib/modules/hr/api";
  const files = [...readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => `${dir}/${f}`), ...readdirSync(`${dir}/ops`).map((f) => `${dir}/ops/${f}`)];
  const said = new Set(files.flatMap((f) => [...rd(f).matchAll(/\bhr_[a-z0-9]+(?:_[a-z0-9]+)+\b/g)].map((m) => m[0])));
  const unknown = [...said].filter((t) => !real.has(t) && !skills.some((s) => s.id === t));
  ck("D3", { skill: wrong.length === 0, ghosts: ghosts.length === 0, named: unknown.length === 0, read: said.size > 100 }, `${wrong} | ${ghosts} | ${unknown}`);
  const opFiles = readdirSync(`${dir}/ops`).map((f) => [f, rd(`${dir}/ops/${f}`)] as const);
  const rat = [...RAT.legacyScopeProblems(OPS), ...opFiles.flatMap(([f, s]) => [...RAT.ungatedWriters(f, s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1")), ...RAT.punchServiceUse(f, s)]), ...RAT.punchOpProblems(OPS)];
  ck("D4", { clean: rat.length === 0, files: opFiles.length > 25 }, rat.slice(0, 6).join(" | "));
  const body = OPS.filter((o) => o.hr.exposes?.includes("contentBase64"));
  const secret = OPS.filter((o) => o.tool && (o.hr.person || o.tool.skill === "hr_payroll") && !BR.isHrSecretTool(o.tool.name)).map((o) => o.tool.name);
  ck("D5", { files: body.length === 4 && body.every((o) => !o.tool && o.hr.channel === "rest" && o.action === "hr.files.read"), secret: secret.length === 0, hand: ["pending_leaves", "hr_leave_balance", "hr_labor_percent"].every((t) => real.has(t) && BR.isHrSecretTool(t)), control: !BR.isHrSecretTool("hr_shifts_list") }, `${body.map((o) => o.id)} ${secret}`);
}

const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const baht = (satang: number): string => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(satang / 100);
const okId = (r: Any, what: string): string => { if (typeof r?.proposalId !== "string") throw new Error(`${what}: ${JSON.stringify(r).slice(0, 500)}`); return r.proposalId; };

async function db(): Promise<void> {
  const w = await world(P, fx, tag, SUITE);
  const { W, TA, X, u1, FAR } = w;
  const E1 = FAR.x.E.e1 as string;
  const scopes = [...new Set(OPS.flatMap((o) => [o.action, ...o.hr.needs]))].filter((s) => s !== OPM.HR_SELF_ACTION) as string[];
  const K = await w.mkKey("all scopes", scopes, X);
  const tool = (who: Any, id: string, args: Any) => w.tool(who, nm(id), args, { systemId: X });
  /** propose → confirm (twice when asked) · returns card + note */
  const run = async (who: Any, by: Any, id: string, args: Any): Promise<{ card: string; note: string }> => {
    const pid = okId(await tool(who, id, args), id);
    const card = (await w.prop(pid)).summary as string;
    const r = await w.confirm(by, pid);
    if (!r.ok) throw new Error(`${id}: ${r.note}`);
    return { card, note: r.note as string };
  };

  // ── R1 ──
  {
    const only = OPS.filter((o) => o.hr.channel === "tool");
    const before = await w.frozen(X);
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const bad: string[] = [];
    for (const o of only) {
      const r = await w.rest(K, o.method, filled(o.path), o.method === "GET" ? undefined : {});
      if (r.code !== (o.hr.person ? PERSON : HUMAN)) bad.push(`${o.id}=${r.code}`);
    }
    const control = await w.rest(K, "GET", "/units");
    ck("R1", { all: bad.length === 0, many: only.length > 90, key: control.st === 200, unwritten: (await w.frozen(X)) === before, none: (await P.aiProposal.count({ where: { tenantId: TA } })) === n0 }, `${only.length} ops · ${bad.slice(0, 8).join(" ")}`);
  }

  const emp1 = (await fx.mkUser(TA, "emp1", `QC int2 emp ${tag}`, "STAFF", [u1], {})) as Any;
  await P.hrEmployee.update({ where: { id: E1 }, data: { linkedUserId: emp1.id } });

  // ── M1 M2 ──
  {
    const [period, BONUS] = ["2026-11", 123_457];
    await run(K, W.owner, "payAdjustments.create", { employeeId: E1, period, kind: "BONUS", amountSatang: BONUS });
    const adj = (await P.hrPayAdjustment.findFirst({ where: { systemId: X, employeeId: E1, periodKey: period } })) as Any;
    await run(K, W.co, "payAdjustments.approve", { adjustmentId: adj.id });
    await run(K, W.owner, "payrollRuns.create", { period, payDate: "2026-11-30" });
    const row = (await P.hrPayrollRun.findFirst({ where: { systemId: X, periodKey: period } })) as Any;
    const appr = await run(K, W.co, "payrollRuns.approve", { runId: row.id });
    await run(K, W.co, "payrollRuns.pay", { runId: row.id });
    const file = await run(K, W.owner, "bankFiles.create", { runId: row.id, format: "CSV" });
    const item = (await P.hrPayrollItem.findFirst({ where: { runId: row.id, employeeId: E1 } })) as Any;
    const items = await P.hrPayrollItem.count({ where: { runId: row.id } });
    const net = Number(item.netSatang);
    const bf = (await P.hrBankFile.findFirst({ where: { runId: row.id } })) as Any;
    const dl = await w.rest(K, "GET", `/payroll/bank-files/${bf.id}/content`);
    const text = Buffer.from(String(dl.body?.data?.contentBase64 ?? ""), "base64").toString("utf8");
    const mine = text.split(/\r?\n/).filter((l) => l.includes(ACCT.e1));
    const slip = await tool(emp1, "me.payslips.get", { runId: row.id });
    const st = (await P.hrPayrollRun.findUnique({ where: { id: row.id } })).status;
    ck("M1", {
      bonus: Array.isArray(slip.earnings) && slip.earnings.some((l: Any) => l.amountSatang === BONUS), sum: slip.earningsSatang - slip.deductionsSatang === slip.netSatang, slip: slip.netSatang === net && slip.status === "PAID", base: slip.earningsSatang === 6_000_000 + BONUS,
      run: items === 1 && Number(row.totalNetSatang) === net, card: appr.card.includes(`${baht(net)} บาท`), file: file.card.includes(`${baht(net)} บาท`), row: bf.totalSatang === net && bf.itemCount === 1, paid: st === "PAID",
    }, `net=${net} slip=${JSON.stringify(slip).slice(0, 700)} file=${file.card.slice(0, 300)}`);
    const cells = (mine[0] ?? "").replace(/"/g, "").split(",").map((c) => c.trim());
    ck("M2", { got: dl.st === 200, one: mine.length === 1, amount: cells.includes((net / 100).toFixed(2)) }, `${dl.code} ${mine.length} ${mine[0]?.replace(ACCT.e1, "…")} net=${net}`);
  }

  // ── L1 L2 ──
  {
    const pol = (await P.hrLeavePolicy.create({ data: { tenantId: TA, systemId: X, category: "VACATION", name: `พักร้อน ${tag}`, quotaDays: 6 } })).id as string;
    const day = addDay(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10), 20);
    const file = async (d: string) => {
      const pid = okId(await tool(emp1, "me.leaves.create", { policyId: pol, fromDate: d, toDate: d, reason: `ธุระ ${tag}` }), "me.leaves.create");
      const r = await w.confirm(emp1, pid);
      if (!r.ok) throw new Error(`me.leaves.create ${r.note}`);
      return (await P.hrLeave.findFirst({ where: { systemId: X, employeeId: E1, status: "PENDING" }, orderBy: { createdAt: "desc" } })) as Any;
    };
    const lv = await file(day);
    const dec = await run(W.mgrAll, W.mgrAll, "leaves.decide", { leaveId: lv.id, decision: "APPROVED" });
    const after = (await P.hrLeave.findUnique({ where: { id: lv.id } })) as Any;
    const sees = await tool(emp1, "me.requests.list", {});
    const bal = await tool(emp1, "me.leaveBalances.list", { year: Number(day.slice(0, 4)) });
    const used = (await P.hrLeaveBalanceTxn.findMany({ where: { systemId: X, employeeId: E1 } })) as Any[];
    ck("L1", { approved: after.status === "APPROVED", card: dec.card.includes("เอกชัย"), once: used.filter((t) => t.leaveId === lv.id).length === 1, seen: JSON.stringify(sees).includes(lv.id) && /"status":"APPROVED"/.test(JSON.stringify(sees)), left: bal.rows?.length === 1 && bal.rows[0].used === "1.0" && bal.rows[0].balance === "5.0" }, `${after.status} ${JSON.stringify(sees).slice(0, 500)} ${JSON.stringify(bal).slice(0, 300)} txn=${JSON.stringify(used).slice(0, 300)}`);
    const two = await file(addDay(day, 7));
    await w.setMem(emp1, "MANAGER", ["*"], {});
    const own = await tool(emp1, "leaves.decide", { leaveId: two.id, decision: "APPROVED" });
    const op1 = okId(own, "own decide");
    const mineRef = await w.confirm(emp1, op1);
    const kp = okId(await tool(K, "leaves.decide", { leaveId: two.id, decision: "APPROVED" }), "key decide");
    // a key's proposal is visible to the shop owner only; the engine must refuse the requester himself whoever shows him the card
    const direct = await BR.hrOpPreClaim({ tenantId: TA, proposalId: kp, userId: emp1.id, role: "MANAGER" }, (await w.prop(kp)).kind, (await w.prop(kp)).payload);
    const conf = await w.confirm(emp1, kp);
    const still = (await P.hrLeave.findUnique({ where: { id: two.id } })).status;
    const other = await w.confirm(W.owner, kp);
    ck("L2", { own: !mineRef.ok && (await w.prop(op1)).status === "PENDING", gate: typeof direct === "string", confirm: !conf.ok && (await w.prop(kp)).status !== "FAILED", pending: still === "PENDING", control: other.ok && (await P.hrLeave.findUnique({ where: { id: two.id } })).status === "APPROVED" }, `${JSON.stringify(mineRef)} ${direct} ${JSON.stringify(conf)} ${still} ${JSON.stringify(other)}`);
    await w.setMem(emp1, "STAFF", [u1], {});
  }

  // ── B1 ──
  {
    const INBOX = (await import("@/lib/ai/secretary/inbox")) as Any;
    const actor = w.AIA.aiMemberActor(TA, W.owner.id, await w.mem(W.owner));
    const conv = await w.convOf(actor, W.owner.id, TA, true);
    const room = (await P.aiRoom.findFirst({ where: { conversationId: conv } })) as Any;
    await P.aiRoomMember.create({ data: { tenantId: TA, roomId: room.id, userId: emp1.id, addedById: W.owner.id, seeHistory: true } });
    const ZERO = "0812345678";
    // ORACLE-EDIT (HRAPI-FINAL-FIX · N5): "may approve" is now the check of the confirm button itself ⇒ the HR row needs a payload that could be confirmed
    const hrSys = (await P.appSystem.findFirst({ where: { tenantId: TA, type: "HR" }, orderBy: { createdAt: "asc" } })).id;
    const shiftIn = { name: "กะ B1", startMin: 600, endMin: 1080 };
    const mk = async (kind: string) => (await P.aiProposal.create({ data: { tenantId: TA, conversationId: conv, kind, summary: `ทดสอบ ${kind} เลข ${ZERO}`, payload: kind === "hr.shifts.create" ? { opId: "shifts.create", input: shiftIn, params: {}, systemId: hrSys, requestedByUserId: W.owner.id } : {}, status: "PENDING", expiresAt: new Date(Date.now() + 3_600_000) } })).id as string;
    const [h, o] = [await mk("hr.shifts.create"), await mk("create_item")];
    const see = async (u: Any, id: string) => ((await INBOX.inboxForUser(u.id, { tenantId: TA, take: 100 })) as Any[]).find((x) => x.id === id);
    const full = async (u: Any, id: string) => INBOX.inboxProposalFull(TA, await w.mem(u), u.id, id);
    const [oh, oo, sh, fo, fs] = [await see(W.owner, h), await see(W.owner, o), await see(emp1, h), await full(W.owner, h), await full(emp1, h)];
    ck("B1", { owner: oh?.canApprove === true && String(fo?.summary).includes(ZERO), row: !oh?.summary.includes(ZERO) && oh?.requiresFullView === true, member: !!sh && sh.canApprove === false && !sh.summary.includes(ZERO) && !!fs?.summary && !fs.summary.includes(ZERO), other: !!oo && !oo.summary.includes(ZERO) }, JSON.stringify([oh, oo, sh, fo, fs].map((x) => [x?.canApprove, x?.summary])));
  }

  // ── C1 ──
  {
    const patched = [op("payrollRuns.list"), op("units.list")];
    const orig = patched.map((o) => o.handler);
    for (const o of patched) o.handler = async () => { throw new TypeError(`qcboom ${tag} exploded`); };
    try {
      for (const o of patched) await w.mcp(K, "tools/call", { name: o.tool.name, arguments: { intent: `qcINTENT${tag} ${o.tool.name}` } });
    } finally {
      patched.forEach((o, i) => { o.handler = orig[i]; });
    }
    const cases = (await P.supportCase.findMany({ where: { tenantId: TA } })) as Any[];
    const msgs = (await fx.rawRows(`SELECT to_jsonb(m)::text AS j FROM "SupportMessage" m WHERE m."tenantId" = $1`, TA)) as Any[] | null;
    const log = (await P.mcpCallLog.findMany({ where: { tenantId: TA, errorCode: "internal_error" } })) as Any[];
    const all = JSON.stringify([cases, msgs, log]);
    const has = (t: string) => all.includes(`qcINTENT${tag} ${t}`);
    ck("C1", { two: cases.length === 2 && log.length === 2, hidden: !has(patched[0].tool.name), control: has(patched[1].tool.name) && JSON.stringify([cases, msgs]).includes(`qcINTENT${tag}`) }, `cases=${cases.length} log=${log.length} msgs=${msgs?.length} ${JSON.stringify(log.map((x) => [x.tool, x.intent]))}`);
  }
}

let crashed = "";
try {
  statics();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const keys = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keys) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
for (const t of fx.tenants) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${t}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
