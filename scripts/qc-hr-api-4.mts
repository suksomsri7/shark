// QC — HRAPI-4 employee master: create / update / restore / weekly schedule / PIN clear / LINE unlink / offboard / probation / notes / API key list + revoke
//   Behaviour through the real doors on the lane DB: REST route · runTool + executeProposal (person and key) · /api/v1/mcp.
//   Twin technique: the REAL server action of the screen (cookie of the user, in-process Next request scope) runs on one employee, the API op on its twin; every column must end equal.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-4.mts
import { type Any, type Base, type Sev, type Who, addDay, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { BAD_KEY, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";
import { fd, nextScope, norm, settle } from "./qc-hr-api-svc-lib.mjs";

const SUITE = "qc-hr-api-4";
const SLUG_PREFIX = "qc-hr-api4-";
const CHECKS = `
S1|C|[pure] the 11 ops: scope, tier, channel, risk as ruled · no input field for contact, identity, address, bank, pay, PIN or account link · no op sets a PIN or issues a key
S2|C|[rest] every sensitive field name sent to create and update = 422, nothing written
T1|C|create: REST = createEmployeeAction (row for row) · same Idempotency-Key twice = one employee, same answer
T2|C|update: REST = saveEmployeeProfileAction on the same fields · one field sent = only that column moves · null clears · empty body 422
T3|C|restore: REST = restoreEmployeeAction · still working = 409 (screen shows no button) · still ENDED = 409 · full way back ENDED → status → restore
T4|C|schedule: REST = setWorkScheduleAction (all 7 days) · fewer than 7 days or no grace = 422 (nothing dropped)
T5|C|LINE unlink: REST = adminUnlinkLineAction · no link = unlinked false, nothing written
T6|C|notes: REST = addReviewNoteAction for all 4 kinds · REVIEW without quarter, score on NOTE, hidden written warning = 422
T7|C|probation: REST = confirmProbationAction · not on probation = 409 · update cannot jump PROBATION → ACTIVE
T8|C|offboard: tool + confirm = offboardEmployeeAction (row, account access, link, leave, shifts, checklist, audit of the service) · app access really closed
T9|C|PIN clear: tool + confirm = setPinAction("") · the employee cannot verify with the old PIN afterwards
T10|C|key revoke: tool + confirm = revokeHrApiKeyAction · list = the key card without prefix
B1|C|every op leaves every sensitive column of every employee byte-identical (compared around each write above)
R1|C|[rest] key without the write scope 403 · tier 3 direct 403 human_confirmation_required · other shop / other system / unknown id the same 404 · nothing written
V1|C|[tool] MANAGER of one branch: home employee yes · other branch and loaned employee no · destination branch outside = no · STAFF with the key in the branch yes · STAFF without = no
V2|C|[tool] MANAGER by role only: no probation, no notes · employee themself: no offboard, probation, notes · keys: owner only
V3|C|[tool] account rules of offboarding: owner's account never · manager's account and keeping access only by the owner
C1|C|[tool] all 10 writes: confirm by a person without the right = refused, still PENDING, nothing written → confirm by an entitled person = written once → replay = nothing more
C2|C|[tool] state changed while waiting ⇒ FAILED, nothing written (update, restore, schedule, PIN, LINE, offboard, probation, key)
C3|C|[tool] offboard, PIN clear and key revoke ask for the second confirmation and write nothing before it
G1|C|every input field of every write changes the card (cardGaps none) · consequences are on the cards
K1|C|revoked key: REST 401, tools refused, its waiting proposal cannot be confirmed · a key cannot propose its own revocation · other system's key not found
F1|C|no forbidden field or value in any answer, card (note texts, offboard remark), audit row, action log or MCP call-log row
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API4-${id}`, "HRAPI-4", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API4-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const inScope = await nextScope(SUITE); // before any action is imported
const mod = async (p: string) => (await import(p)) as Any;
const H = "@/lib/modules/hr/";
const [REG, RT, MCP, TOOLS, PROPS, AIA, CONV, AK, BR, sysSvc] = [await mod(`${H}api/registry`), await mod("@/app/api/v1/hr/[...path]/route"), await mod("@/app/api/v1/mcp/route"), await mod("@/lib/ai/tools"), await mod("@/lib/ai/proposals"), await mod("@/lib/ai/actor"), await mod("@/lib/ai/conversation-owner"), await mod("@/lib/api-keys/service"), await mod(`${H}api/tools`), await mod("@/lib/modules/system/service")];
const [ACTS, LACT, LINEA, KEYA, PIN, KEYS] = [await mod(`${H}actions`), await mod(`${H}lifecycle-actions`), await mod(`${H}line-actions`), await mod(`${H}api-key-actions`), await mod(`${H}pin`), await mod(`${H}api/keys`)];

/** op id → method path · tool · scope · tier · channel · destructive */
const TABLE: Record<string, [string, string, string, number, string, boolean]> = {
  "employees.create": ["POST /employees", "hr_employees_create", "hr.employee.write", 2, "rest+tool", false],
  "employees.update": ["PATCH /employees/{employeeId}", "hr_employees_update", "hr.employee.write", 2, "rest+tool", false],
  "employees.restore": ["POST /employees/{employeeId}/restore", "hr_employees_restore", "hr.employee.write", 3, "tool", false], // ORACLE-EDIT (HRAPI-24-FIX · F2) ◂
  "schedule.put": ["PUT /employees/{employeeId}/schedule", "hr_schedule_set", "hr.employee.write", 3, "tool", true], // ORACLE-EDIT (HRAPI-24-FIX · B1) ◂
  "pin.clear": ["DELETE /employees/{employeeId}/pin", "hr_pin_clear", "hr.employee.write", 3, "tool", true],
  "lineLink.delete": ["DELETE /employees/{employeeId}/line", "hr_line_link_delete", "hr.employee.write", 2, "rest+tool", false],
  "employees.offboard": ["POST /employees/{employeeId}/offboard", "hr_employees_offboard", "hr.employee.write", 3, "tool", true],
  "employees.confirmProbation": ["POST /employees/{employeeId}/probation/confirm", "hr_employees_confirm_probation", "hr.employee.write", 2, "rest+tool", false],
  "notes.create": ["POST /employees/{employeeId}/notes", "hr_notes_create", "hr.employee.write", 2, "rest+tool", true], // ORACLE-EDIT (HRAPI-24-FIX · B3): two-step for a person ◂
  "apiKeys.list": ["GET /api-keys", "hr_api_keys_list", "hr.settings.read", 0, "rest+tool", false],
  "apiKeys.revoke": ["DELETE /api-keys/{keyId}", "hr_api_keys_revoke", "hr.settings.write", 3, "tool", true],
};
const SENS = ["phone", "email", "gender", "birthDate", "maritalStatus", "addressLine", "subdistrict", "district", "province", "postcode", "nationalId", "ssoNumber", "houseRegAddress", "bankName", "bankAccountNo", "bankAccountName", "emergencyName", "emergencyPhone", "emergencyRelation", "note"] as const;
const NOT_INPUT = [...SENS, "photo", "pin", "pinCode", "pinHash", "linkedUserId", "userId", "salary", "baseSalarySatang", "taxId", "endDate", "active", // ORACLE-EDIT (HRAPI-24-FIX · B2): probationEndAt / contractEndAt are accepted now ◂
  "nationality", "otherBenefits", "docs"];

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
const OUT: { at: string; v: Any; s: string }[] = [];

function statics(): void {
  const bad: string[] = [];
  for (const [id, [mp, tool, scope, tier, channel, des]] of Object.entries(TABLE)) {
    const o = op(id);
    if (!o) { bad.push(`${id}:absent`); continue; }
    const got = [`${o.method} ${o.path}`, o.tool?.name, o.action, o.hr.tier ?? 0, o.hr.channel, o.kind === "danger" || o.tool?.risk === "DESTRUCTIVE"];
    if (canon(got) !== canon([mp, tool, scope, tier, channel, des])) bad.push(`${id}:${got}`);
    const fields = Object.keys(o.input?.shape ?? {});
    // offboard: endDate (last day) and note (private remark) are the screen's own fields of that panel
    const no = NOT_INPUT.filter((f) => fields.includes(f) && !(id === "employees.offboard" && (f === "endDate" || f === "note")));
    if (no.length) bad.push(`${id}:accepts ${no}`);
  }
  const all = REG.HR_OPS as Any[];
  ck("S1", { table: !bad.length, noPinSet: !all.some((o) => o.method !== "DELETE" && o.kind !== "read" && /pin/i.test(o.path)), noKeyIssue: !all.some((o) => o.method === "POST" && /key/i.test(o.path)), unique: new Set(all.map((o) => o.tool?.name).filter(Boolean)).size === all.filter((o) => o.tool).length, hand: !all.some((o) => o.tool?.name === "hr_create_employee") }, bad.join(" "));
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, TB, u1, u2, sA, sA2, sB, U, E, polP } = S;
  const ctxA = { tenantId: TA, systemId: sA };
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const X = { title: `qcTITLE${tag}`, body: `qcBODY${tag}`, off: `qcOFFNOTE${tag}` };
  const mk = (t: string, r: Who["role"], ua: string[], p: Record<string, boolean>): Promise<Who> => fx.mkUser(TA, t, `QC API4 ${t} ${tag}`, r, ua, p);
  const W = {
    mgr1: await mk("mgr1", "MANAGER", [u1], {}), mgr1key: await mk("mgr1key", "MANAGER", [u1], { "hr.employee.create": true }), hrStaff: await mk("hrstaff", "STAFF", [u1], { "hr.employee.create": true }),
    nobody: await mk("nobody", "STAFF", ["*"], { "hr.leave.read": true }), owner2: await mk("owner2", "OWNER", [], {}),
  };
  const mem = (x: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: x.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;

  // ── people with every sensitive column filled ──
  let seq = 0;
  const secret: Record<string, string> = {};
  const emp = async (o: Any = {}): Promise<string> => {
    const n = ++seq;
    const { data, ...rest } = o;
    const id = await fx.mkEmp(TA, sA, `คน ${n} ${tag}`, { unitId: u1, startDate: "2025-01-01", status: "ACTIVE", position: "ครัว", code: `Q${n}`, ...rest });
    const s = (k: string) => (secret[k] = `qcS${k}${tag}`);
    await P.hrEmployee.update({ where: { id }, data: { nickname: "เล่น", department: "หลังร้าน", employmentType: "FULL_TIME", phone: s("ph"), email: s("em"), gender: "MALE", birthDate: dbDate("1990-02-03"), maritalStatus: "SINGLE", addressLine: s("ad"), subdistrict: s("sd"), district: s("di"), province: s("pr"), postcode: "10110", nationalId: "1102000123454", ssoNumber: s("ss"), houseRegAddress: s("ho"), bankName: s("bn"), bankAccountNo: s("ba"), bankAccountName: s("bo"), emergencyName: s("en"), emergencyPhone: s("ep"), emergencyRelation: s("er"), note: s("no"), ...data } });
    return id;
  };
  const pair = async (o: Any = {}): Promise<[string, string]> => [await emp(o), await emp(o)];
  const row = (id: string) => P.hrEmployee.findUnique({ where: { id } }) as Promise<Any>;
  const labels = new Map<string, string>();
  /** the whole trace of one employee without ids/times */
  const trace = async (id: string, extra: Any = null): Promise<string> => {
    const e = await row(id);
    const where = { tenantId: TA, employeeId: id };
    const [sched, notes, tasks, leaves, roster, line, audit, party] = await Promise.all([
      P.hrWorkSchedule.findMany({ where, orderBy: { weekday: "asc" } }), P.hrReviewNote.findMany({ where, orderBy: { createdAt: "asc" } }), P.hrOnboardingTask.findMany({ where, orderBy: [{ kind: "asc" }, { sortOrder: "asc" }] }), P.hrLeave.findMany({ where, orderBy: { fromDate: "asc" } }),
      P.hrRosterEntry.findMany({ where, orderBy: { date: "asc" } }), P.hrLineLink.findMany({ where, select: { status: true, endReason: true } }), P.auditLog.findMany({ where: { tenantId: TA, targetId: id, action: { not: { startsWith: "hr.api." } } }, orderBy: { createdAt: "asc" }, select: { action: true, after: true, actorId: true, actorType: true } }), Promise.resolve(!!e?.partyId),
    ]);
    const { code: _c, name: _n, ...rest } = e ?? {};
    return norm({ rest, party, sched, notes, tasks, leaves: leaves.map((l: Any) => [l.fromDate, l.status]), roster: roster.map((r: Any) => r.date), line, audit, extra }, new Map([...labels, [id, "ME"]]));
  };
  const cutDiff = (a: string, b: string): string => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a === b ? "" : `…${a.slice(Math.max(0, i - 60), i + 80)} | …${b.slice(Math.max(0, i - 60), i + 80)}`; };
  /** every sensitive column of every employee of both shops */
  const sensAll = async (): Promise<Map<string, string>> => new Map(((await P.hrEmployee.findMany({ where: { tenantId: { in: [TA, TB] } } })) as Any[]).map((e) => [e.id, canon(Object.fromEntries(SENS.map((k) => [k, e[k]])))]));
  const sensBad: string[] = [];
  const guarded = async <T,>(label: string, fn: () => Promise<T>): Promise<T> => {
    const b = await sensAll();
    const r = await fn();
    const a = await sensAll();
    for (const [id, v] of b) if (a.get(id) !== v) sensBad.push(`${label}:${id}`);
    return r;
  };
  /** everything this ticket can write, of both shops */
  const world = async (): Promise<string> => {
    const w = { where: { tenantId: { in: [TA, TB] } }, orderBy: { id: "asc" } };
    const rows = await Promise.all([P.hrEmployee, P.hrWorkSchedule, P.hrReviewNote, P.hrOnboardingTask, P.hrLeave, P.hrRosterEntry, P.hrLineLink, P.membership].map((m: Any) => m.findMany(w)));
    return canon([rows, await P.apiKey.findMany({ ...w, select: { id: true, revokedAt: true } })]);
  };

  // ── doors ──
  const ADMIN = [...HR_READ, "hr.employee.write", "hr.settings.read", "hr.settings.write"];
  type K = { id: string; raw: string; scopes: string[]; sys: string };
  const mkKey = async (label: string, scopes: string[], o: { sys?: string; tid?: string; by?: string } = {}): Promise<K> => {
    const k = await AK.createApiKey({ tenantId: o.tid ?? TA }, `QC API4 ${label} ${tag}`, { scopes, systemId: o.sys ?? sA, createdById: o.by ?? U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id, raw: k.rawKey, scopes, sys: o.sys ?? sA };
  };
  const admin = await mkKey("admin", ADMIN);
  const reader = await mkKey("reader", HR_READ);
  const secrets: string[] = [admin.raw, reader.raw];
  let n = 0;
  const rest = async (method: string, path: string, k: K, body?: unknown, idem?: string) => {
    await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE 'hr:api:%' AND "key" LIKE $1`, `%:${k.id}`);
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": idem ?? `api4-${tag}-${++n}` }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const s = await r.text();
    const b = J(s);
    OUT.push({ at: `${method} ${path}`, v: b?.data ?? null, s });
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, hint: b?.error?.hint as string | undefined, body: b, s };
  };
  const convs = new Map<string, string>();
  const actorOf = async (who: Any) => (who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who)));
  const chat = async (who: Any) => {
    if (!convs.has(who.id)) convs.set(who.id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor: await actorOf(who) }), tenantId: TA, title: "qc api4" } })).id);
    return convs.get(who.id)!;
  };
  const tool = async (who: Any, name: string, args: Any = {}) => {
    const s = await TOOLS.runTool({ tenantId: TA, actor: await actorOf(who), conversationId: await chat(who), systemId: sA }, name, args);
    const v = J(s);
    OUT.push({ at: `tool ${name}`, v, s: String(s) });
    return v;
  };
  const confirm = async (x: Any, id: string, o: Any = { confirm2x: true }) => PROPS.executeProposal(await mem(x), { tenantId: TA }, id, { userId: x.id, ...o });
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id: id ?? "∅" } }) as Promise<Any>;
  const isErr = (r: Any) => typeof r?.error === "string";
  const screen = (who: Any, fn: () => Promise<Any>) => inScope(who.cookie, () => settle(fn));
  /** ORACLE-EDIT (HRAPI-24-FIX): the owner proposes in the own chat and confirms (both steps) ◂ */
  const viaPerson = async (name: string, args: Any): Promise<Any> => { const t = await tool(U.owner, name, args); return t.proposalId ? confirm(U.owner, t.proposalId) : { ok: false, note: t.error }; };
  const same: string[] = [];
  const twin = async (label: string, a: string, w: string, extraA: Any = null, extraW: Any = null): Promise<boolean> => { const [x, y] = [await trace(a, extraA), await trace(w, extraW)]; if (x !== y) same.push(`${label}: ${cutDiff(x, y)}`); return x === y; };
  labels.set(u1, "u1"); labels.set(u2, "u2"); labels.set(U.owner.id, "OWNER"); labels.set(sA, "SYS");

  // ── S2 ──
  {
    const e = await emp();
    const w0 = await world();
    const bad: string[] = [];
    for (const f of [...NOT_INPUT, "pinSetAt"]) for (const [m, p, b] of [["POST", "/employees", { name: "ห้าม" }], ["PATCH", `/employees/${e}`, { nickname: "x" }]] as const) { const r = await rest(m, p, admin, { ...b, [f]: "x" }); if (r.code !== "422:validation") bad.push(`${m} ${f}=${r.code}`); }
    ck("S2", { refused: !bad.length, same: w0 === (await world()) }, bad.slice(0, 6).join(" "));
  }
  // ── T1 ──
  {
    const name = `ใหม่ ${tag}`;
    const a = await screen(U.owner, () => ACTS.createEmployeeAction(fd({ systemId: sA, name, position: " บาริสต้า ", phone: "", unitId: u2 })));
    const r = await guarded("create", () => rest("POST", "/employees", admin, { name: ` ${name} `, position: " บาริสต้า ", unitId: u2 }, `api4-${tag}-same`));
    const again = await rest("POST", "/employees", admin, { name: ` ${name} `, position: " บาริสต้า ", unitId: u2 }, `api4-${tag}-same`);
    const rows = (await P.hrEmployee.findMany({ where: { systemId: sA, name }, orderBy: { createdAt: "asc" } })) as Any[];
    const flat = rows.map((x) => norm({ ...x, party: !!x.partyId }, labels));
    const badUnit = await rest("POST", "/employees", admin, { name: "x", unitId: S.uB });
    const aud = await P.auditLog.findFirst({ where: { tenantId: TA, action: "hr.api.employees.create", targetId: rows[1]?.id ?? "∅" } }); // ORACLE-EDIT (HR-SCREENFIX-1223): the screen's own creation has the same history row now (B7)
    ck("T1", { screen: a.kind === "value", st: r.st === 200, two: rows.length === 2, equal: flat[0] === flat[1], shape: canon(r.body.data) === canon({ employeeId: rows[1]?.id, unitId: u2 }), replay: canon(again.body.data) === canon(r.body.data), badUnit: badUnit.st === 422 && badUnit.hint === "code=BRANCH_NOT_FOUND", audit: aud?.targetId === rows[1]?.id && aud?.actorId === admin.id }, `${JSON.stringify([a, r.body, again.code, badUnit.body]).slice(0, 300)} n=${rows.length} ${cutDiff(flat[0] ?? "", flat[1] ?? "")}`);
  }
  // ── T2 ──
  {
    const [a, w] = await pair();
    const to = { name: `แก้แล้ว ${tag}`, nickname: "ใหม่", code: "Z9", position: "หัวหน้า", department: "หน้าร้าน", employmentType: "PART_TIME", startDate: "2025-03-01", unitId: u2, employmentStatus: "PROBATION" };
    const ra = await row(a);
    // the real form always sends gender / maritalStatus (selects); keep them so only the fields in scope move
    const s = await screen(U.owner, () => ACTS.saveEmployeeProfileAction(sA, a, { status: "idle" }, fd({ ...to, gender: ra.gender, maritalStatus: ra.maritalStatus })));
    // ORACLE-EDIT (HRAPI-24-FIX · B2): name / startDate / unitId / PROBATION go through a person ◂
    const r = await guarded("update", () => viaPerson("hr_employees_update", { employeeId: w, ...to }));
    const [xa, xw] = [await row(a), await row(w)];
    const eq = await twin("update", a, w);
    const names = xa.name === xw.name && xw.name === to.name && xa.code === xw.code;
    // one field = one column
    const b0 = await row(w);
    const one = await guarded("update1", () => rest("PATCH", `/employees/${w}`, admin, { department: "ครัวร้อน" }));
    const b1 = await row(w);
    const moved = Object.keys(b0).filter((k) => canon(b0[k]) !== canon(b1[k]));
    const clr = await viaPerson("hr_employees_update", { employeeId: w, nickname: null, code: null, startDate: null });
    const b2 = await row(w);
    const empty = await rest("PATCH", `/employees/${w}`, admin, {});
    ck("T2", { screen: s.value?.status === "ok", rest: r.ok, eq, names, one: one.st === 200 && moved.filter((k) => k !== "updatedAt").join() === "department", clear: clr.ok && b2.nickname === null && b2.code === null && b2.startDate === null && b2.position === to.position, empty: empty.code === "422:validation" }, `${JSON.stringify([s, r, clr, empty.code]).slice(0, 300)} moved=${moved} ${same.join()}`);
  }
  // ── T3 ──
  {
    const [a, w] = await pair({ status: "PROBATION", active: false, endDate: "2026-01-31" });
    const s = await screen(U.owner, () => ACTS.restoreEmployeeAction(fd({ systemId: sA, employeeId: a, oldEndDate: "keep" /* ORACLE-EDIT (HR-SCREENFIX-1223): the screen now asks about the old end date (B5) */ })));
    const r = await guarded("restore", () => viaPerson("hr_employees_restore", { employeeId: w, clearEndDate: false })); // ORACLE-EDIT (HRAPI-24-FIX · F2) ◂
    const eq = await twin("restore", a, w);
    const work = await emp({ status: "PROBATION" });
    const [no1, st1] = [await tool(U.owner, "hr_employees_restore", { employeeId: work, clearEndDate: false }), (await row(work)).employmentStatus];
    const gone = await emp({ status: "ENDED", active: false, endDate: "2026-01-31" });
    const no2 = await tool(U.owner, "hr_employees_restore", { employeeId: gone, clearEndDate: false });
    const [p1, p2] = [await rest("PATCH", `/employees/${gone}`, admin, { employmentStatus: "ACTIVE" }), await viaPerson("hr_employees_restore", { employeeId: gone, clearEndDate: false })];
    const back = await row(gone);
    ck("T3", { screen: s.kind === "value", rest: r.ok, eq, active: (await row(w)).active, working: isErr(no1) && /ยังทำงานอยู่/.test(no1.error) && st1 === "PROBATION", ended: isErr(no2) && /สิ้นสุดการจ้าง/.test(no2.error), way: p1.st === 200 && p2.ok && back.active && back.employmentStatus === "ACTIVE" }, `${JSON.stringify([s, r, no1, no2, p1.code, p2])} ${same.join()}`);
  }
  // ── T4 ──
  const WEEK = [{ weekday: 0, set: false }, { weekday: 1, startMin: 510, endMin: 1050 }, { weekday: 2, startMin: 540, endMin: 1080 }, { weekday: 3, dayOff: true }, { weekday: 4, startMin: 540, endMin: 780 }, { weekday: 5, set: false }, { weekday: 6, set: false }];
  {
    const [a, w] = await pair();
    for (const e of [a, w]) await P.hrWorkSchedule.createMany({ data: [{ ...ctxA, employeeId: e, weekday: 0, startMin: 60, endMin: 120, graceMin: 3 }, { ...ctxA, employeeId: e, weekday: 1, startMin: 60, endMin: 120, graceMin: 3 }] });
    const s = await screen(U.owner, () => ACTS.setWorkScheduleAction(fd({ systemId: sA, employeeId: a, graceMin: "7", "on-1": "on", "start-1": "08:30", "end-1": "17:30", "on-2": "on", "start-2": "09:00", "end-2": "18:00", "on-3": "on", "off-3": "on", "on-4": "on", "start-4": "09:00", "end-4": "13:00" })));
    const r = await guarded("schedule", () => viaPerson("hr_schedule_set", { employeeId: w, graceMin: 7, days: WEEK })); // ORACLE-EDIT (HRAPI-24-FIX · B1) ◂
    const eq = await twin("schedule", a, w);
    const got = await rest("GET", `/employees/${w}/schedule`, admin);
    const w0 = await world();
    const bad = [];
    for (const b of [{ graceMin: 7, days: WEEK.slice(0, 6) }, { days: WEEK }, { graceMin: 7, days: [...WEEK.slice(0, 6), WEEK[1]] }, { graceMin: 7, days: [{ weekday: 0, startMin: 600, endMin: 500 }, ...WEEK.slice(1)] }]) bad.push(await tool(U.owner, "hr_schedule_set", { employeeId: w, ...b }));
    ck("T4", { screen: s.kind === "value", rest: r.ok, eq, read: got.body.data?.days?.[0]?.set === false && got.body.data?.days?.[1]?.startMin === 510 && got.body.data?.days?.[4]?.graceMin === 7, bad: bad.every(isErr), same: w0 === (await world()) }, `${JSON.stringify([s, r, bad])} ${same.join()}`);
  }
  // ── T5 ──
  const linkLine = async (e: string, who: Who) => P.hrLineLink.create({ data: { ...ctxA, employeeId: e, issuedForUserId: who.id, status: "ACTIVE", connectionId: `qcCONN${tag}`, chatContactId: `qcCONTACT${tag}${++seq}`, linkedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000) } });
  {
    const [la, lw] = [await mk("linea", "STAFF", [], {}), await mk("linew", "STAFF", [], {})];
    labels.set(la.id, "LU"); labels.set(lw.id, "LU");
    const [a, w] = [await emp({ linkedUserId: la.id }), await emp({ linkedUserId: lw.id })];
    await linkLine(a, la); await linkLine(w, lw);
    const s = await screen(U.owner, () => LINEA.adminUnlinkLineAction(fd({ systemId: sA, employeeId: a })));
    const r = await guarded("line", () => rest("DELETE", `/employees/${w}/line`, admin, {}));
    const eq = await twin("line", a, w);
    const ended = await P.hrLineLink.findFirst({ where: { employeeId: w } });
    const w0 = await world();
    const none = await rest("DELETE", `/employees/${w}/line`, admin, {});
    ck("T5", { screen: s.value?.ok === true, rest: r.st === 200 && r.body.data?.unlinked === true, ended: ended.status !== "ACTIVE" && ended.endReason === "ADMIN", eq, none: none.st === 200 && none.body.data?.unlinked === false, same: w0 === (await world()) }, `${JSON.stringify([s, r.body, ended?.status, none.body])} ${same.join()}`);
  }
  // ── T6 ──
  {
    const [a, w] = await pair();
    const N = [{ kind: "NOTE" }, { kind: "NOTE", visibleToEmployee: true }, { kind: "VERBAL_WARNING", visibleToEmployee: false }, { kind: "WRITTEN_WARNING" }, { kind: "REVIEW", periodLabel: "2026-Q3", score: 4 }] as Any[];
    const st: string[] = [];
    for (const x of N) {
      const s = await screen(U.owner, () => LACT.addReviewNoteAction(fd({ systemId: sA, employeeId: a, kind: x.kind, title: X.title, body: X.body, periodLabel: x.periodLabel ?? "", score: x.score ? String(x.score) : "", visibleToEmployee: x.visibleToEmployee === undefined ? "" : x.visibleToEmployee ? "yes" : "no" })));
      // ORACLE-EDIT (HRAPI-24-FIX · B3): only the internal NOTE is direct; the other kinds are confirmed by a person ◂
      const direct = x.kind === "NOTE" && !x.visibleToEmployee;
      const r = await guarded("notes", async () => (direct ? rest("POST", `/employees/${w}/notes`, admin, { ...x, title: X.title, body: X.body }) : { st: (await viaPerson("hr_notes_create", { employeeId: w, ...x, title: X.title, body: X.body })).ok ? 200 : 0, body: null as Any }));
      const saved = await P.hrReviewNote.findFirst({ where: { employeeId: w }, orderBy: { createdAt: "desc" } });
      st.push(`${/life=ok/.test(s.err ?? "")}/${r.st}/${direct ? r.body.data?.visibleToEmployee === saved?.visibleToEmployee && r.body.data?.noteId === saved?.id : saved?.kind === x.kind}`);
    }
    const rows = async (e: string) => norm((await P.hrReviewNote.findMany({ where: { employeeId: e }, orderBy: { createdAt: "asc" } })) as Any[], new Map([...labels, [e, "ME"]]));
    const [ra, rw] = [await rows(a), await rows(w)];
    const w0 = await world();
    const T = { title: "t", body: "b" };
    const bad = [{ kind: "REVIEW", ...T }, { kind: "NOTE", score: 3, ...T }, { kind: "WRITTEN_WARNING", visibleToEmployee: false, ...T }, { kind: "NOTE", title: "", body: "b" }, { kind: "PRAISE", ...T }];
    const codes: string[] = [];
    for (const b of bad) codes.push((await rest("POST", `/employees/${w}/notes`, admin, b)).code);
    ck("T6", { calls: st.every((x) => x === "true/200/true"), eq: ra === rw && ra.length > 200, bad: codes.every((c) => c === "422:validation"), same: w0 === (await world()) }, `${st} ${codes} ${cutDiff(ra, rw)}`);
  }
  // ── T7 ──
  {
    const [a, w] = await pair({ status: "PROBATION" });
    const jump = await rest("PATCH", `/employees/${w}`, admin, { employmentStatus: "ACTIVE" });
    const st0 = (await row(w)).employmentStatus;
    const s = await screen(U.owner, () => LACT.confirmProbationAction(fd({ systemId: sA, employeeId: a })));
    const r = await guarded("probation", () => rest("POST", `/employees/${w}/probation/confirm`, admin, {}));
    const eq = await twin("probation", a, w);
    const again = await rest("POST", `/employees/${w}/probation/confirm`, admin, {});
    const own = await rest("POST", `/employees/${E.eOwn}/probation/confirm`, admin, {});
    ck("T7", { jump: jump.code === "409:state_conflict" && st0 === "PROBATION", screen: /life=ok/.test(s.err ?? ""), rest: r.st === 200, eq, now: (await row(w)).employmentStatus === "ACTIVE", again: again.code === "409:state_conflict", own: own.code === "403:forbidden" }, `${JSON.stringify([jump.code, s, r.body, again.code, own.code])} ${same.join()}`);
  }
  // ── T8 ──
  const future = addDay(today, 10);
  const shiftId = (await P.hrRosterEntry.findUnique({ where: { id: S.R.p1 } })).shiftId as string;
  const ent = (e: string, day: string) => P.hrRosterEntry.create({ data: { ...ctxA, employeeId: e, date: dbDate(day), shiftId, unitId: u1, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date() } });
  const leave = (e: string, from: string, to: string) => P.hrLeave.create({ data: { ...ctxA, employeeId: e, policyId: polP, type: "PERSONAL", fromDate: dbDate(from), toDate: dbDate(to), status: "PENDING", days: 1 } });
  {
    const [ua, uw] = [await mk("offa", "STAFF", [], { "hr.leave.request": true }), await mk("offw", "STAFF", [], { "hr.leave.request": true })];
    labels.set(ua.id, "OU"); labels.set(uw.id, "OU");
    const [a, w] = [await emp({ linkedUserId: ua.id }), await emp({ linkedUserId: uw.id })];
    for (const e of [a, w]) { await ent(e, future); await ent(e, addDay(today, -3)); await leave(e, future, future); await leave(e, addDay(today, -1), addDay(today, 1)); }
    const end = addDay(today, -1);
    const s = await screen(U.owner, () => LACT.offboardEmployeeAction(fd({ systemId: sA, employeeId: a, endDate: end, reason: "RESIGNED", note: X.off, revokeAccess: "on" })));
    const t = await tool(admin, "hr_employees_offboard", { employeeId: w, endDate: end, reasonCode: "RESIGNED", note: X.off, revokeAccess: true });
    const pr = await prop(t.proposalId);
    const c = await guarded("offboard", () => confirm(U.owner, t.proposalId));
    const acc = async (u: Who) => { const m = await P.membership.findFirst({ where: { tenantId: TA, userId: u.id } }); return { open: !!m.acceptedAt, role: m.role }; };
    const ids = (await P.auditLog.findMany({ where: { tenantId: TA, targetId: { in: [a, w] }, action: "hr.employee.offboard" } })) as Any[];
    const strip = (x: Any) => ({ ...x.after, leaveIds: x.after.leaveIds?.length, rosterIds: x.after.rosterIds?.length, employeeId: 0 });
    const eq = await twin("offboard", a, w, await acc(ua), await acc(uw));
    const e = await row(w);
    const gone = await tool(uw, "hr_leave_balance", {}).catch((x: unknown) => ({ error: errText(x) }));
    ck("T8", {
      screen: /life=ok/.test(s.err ?? ""), propose: !!t.proposalId, done: c.ok === true, eq, row: !e.active && e.employmentStatus === "ENDED" && e.linkedUserId === null && e.offboardReason === "RESIGNED" && e.offboardNote === X.off && e.offboardedById === U.owner.id,
      closed: (await acc(uw)).open === false && isErr(gone), audit: ids.length === 2 && canon(strip(ids[0])) === canon(strip(ids[1])),
      card: ["ลาออก", "ใบลา 1 ใบ", "กะในตาราง 1 วัน", "คร่อมวันสุดท้าย 1 ใบ", "ถอนทันที", uw.name, "ล้างทันที", "เงินเดือน", "ไม่กลับมา"].every((x) => pr?.summary.includes(x)) && pr?.summary.includes(`«${X.off}»`) /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): the remark that is saved stands on the card */, say: !JSON.stringify(t).includes(uw.name),
    }, `${JSON.stringify([s, t, c, pr?.summary]).slice(0, 900)} ${same.join()}`);
  }
  // ── T9 ──
  const setPin = async (e: string, pin: string) => { const r = await PIN.setPin(ctxA, e, pin); if (!r.ok) throw new Error(`setPin ${r.reason}`); };
  {
    const [a, w] = await pair();
    await setPin(a, "482913"); await setPin(w, "482914");
    const before = await PIN.verifyPinForEmployee(ctxA, w, "482914");
    const s = await screen(U.owner, () => ACTS.setPinAction(sA, a, { status: "idle" }, fd({ pin: "" })));
    const t = await tool(U.owner, "hr_pin_clear", { employeeId: w, reason: "ลืมรหัส ขอตั้งใหม่" });
    const c = await guarded("pin", () => confirm(U.owner, t.proposalId));
    const eq = await twin("pin", a, w);
    const after = await PIN.verifyPinForEmployee(ctxA, w, "482914");
    ck("T9", { before: before.ok, screen: s.value?.status === "ok", done: c.ok, eq, row: (await row(w)).pinHash === null, after: !after.ok, card: /ตั้ง PIN ใหม่ที่หน้าจอ/.test(t.summary ?? "") && /ตั้งไว้แล้ว/.test(t.summary ?? ""), quiet: !JSON.stringify([t, c]).includes("482914") }, `${JSON.stringify([before, s, t, c, after]).slice(0, 600)} ${same.join()}`);
  }
  // ── T10 ──
  {
    const [ka, kw] = [await mkKey("ka", HR_READ), await mkKey("kw", HR_READ)];
    secrets.push(ka.raw, kw.raw);
    const s = await screen(U.owner, () => KEYA.revokeHrApiKeyAction({ systemId: sA, keyId: ka.id }));
    const t = await tool(U.owner, "hr_api_keys_revoke", { keyId: kw.id, reason: "เลิกใช้แอปนี้แล้ว" });
    const c = await guarded("revoke", () => confirm(U.owner, t.proposalId));
    const rows = (await P.apiKey.findMany({ where: { id: { in: [ka.id, kw.id] } } })) as Any[];
    const aud = (await P.auditLog.findMany({ where: { tenantId: TA, action: "hr.apikey.revoke" } })) as Any[];
    const scr = await screen(U.owner, () => KEYA.listHrApiKeysAction({ systemId: sA }));
    const l = await rest("GET", "/api-keys", admin);
    const tl = await tool(U.owner, "hr_api_keys_list");
    const strip = (x: Any) => ({ id: x.id, name: x.name, bundle: x.bundle, pay: x.pay ?? x.canUsePayData, createdAt: x.createdAt, expiresAt: x.expiresAt, revokedAt: x.revokedAt });
    const [sk, lk] = [(scr.value?.keys ?? []) as Any[], (l.body.data?.keys ?? []) as Any[]];
    ck("T10", { screen: s.value?.ok === true, done: c.ok, both: rows.every((x) => !!x.revokedAt), audit: aud.length === 2 && aud.every((x) => x.actorId === U.owner.id), list: sk.length >= 4 && canon(sk.map(strip)) === canon(lk.map(strip)), status: lk.find((x) => x.id === kw.id)?.status === "REVOKED" && lk.find((x) => x.id === admin.id)?.status === "ACTIVE", keys: lk.every((x) => canon(Object.keys(x).sort()) === canon(["bundle", "canUsePayData", "createdAt", "expiresAt", "id", "lastUsedAt", "name", "revokedAt", "status"])), prefix: sk.every((x) => !l.s.includes(x.prefix) && !JSON.stringify(tl).includes(x.prefix)), tool: tl.keys?.length === lk.length }, `${JSON.stringify([s, t, c, l.body]).slice(0, 700)}`);
  }

  // ── R1 ──
  {
    const e = await emp({ status: "PROBATION" });
    const kF = await mkKey("foreignkey", ADMIN, { sys: sA2 });
    const CALLS: [string, string, string, Any][] = [["employees.update", "PATCH", "", { nickname: "x" }], ["lineLink.delete", "DELETE", "/line", {}], ["employees.confirmProbation", "POST", "/probation/confirm", {}], ["notes.create", "POST", "/notes", { kind: "NOTE", title: "t", body: "b" }]];
    const T3: [string, string, Any][] = [["DELETE", `/employees/${e}/pin`, { confirm: true, reason: "ลองยิงตรง" }], ["POST", `/employees/${e}/offboard`, { reasonCode: "OTHER" }], ["POST", `/employees/${e}/restore`, { clearEndDate: true }], ["PUT", `/employees/${e}/schedule`, { graceMin: 1, days: WEEK }], // ORACLE-EDIT (HRAPI-24-FIX) ◂
      ["DELETE", `/api-keys/${reader.id}`, { confirm: true, reason: "ลองยิงตรง" }]];
    const w0 = await world();
    const bad: string[] = [];
    for (const [id, m, p, b] of CALLS) {
      const no = await rest(m, `/employees/${e}${p}`, reader, b);
      if (no.code !== "403:scope_missing") bad.push(`${id} scope=${no.code}`);
      const nf = [E.eB, E.eX, S.RAND].map((x: string) => rest(m, `/employees/${x}${p}`, admin, b));
      const got = await Promise.all(nf);
      const bodies = got.map((x) => canon({ ...x.body?.error, requestId: 0 }));
      if (got.some((x) => x.code !== "404:not_found") || new Set(bodies).size !== 1) bad.push(`${id} nf=${got.map((x) => x.code)}`);
      const fk = await rest(m, `/employees/${e}${p}`, kF, b);
      if (fk.code !== "404:not_found") bad.push(`${id} sys=${fk.code}`);
    }
    if ((await rest("POST", "/employees", reader, { name: "x" })).code !== "403:scope_missing") bad.push("create scope");
    if ((await rest("GET", "/api-keys", reader)).code !== "403:scope_missing") bad.push("list scope");
    for (const [m, p, b] of T3) {
      const r = await rest(m, p, admin, b), r2 = await rest(m, p, reader, b);
      if (r.code !== "403:human_confirmation_required" || !/hr_/.test(r.hint ?? "")) bad.push(`${m} ${p}=${r.code}`);
      if (r2.code !== "403:scope_missing") bad.push(`${m} ${p} reader=${r2.code}`);
    }
    for (const [name, args] of [["hr_pin_clear", { reason: "ลองข้ามร้าน" }], ["hr_employees_offboard", { reasonCode: "OTHER" }]] as [string, Any][]) for (const x of [E.eB, E.eX]) if (!isErr(await tool(admin, name, { employeeId: x, ...args }))) bad.push(`${name} foreign`);
    ck("R1", { codes: !bad.length, same: w0 === (await world()) }, bad.join(" · "));
  }

  // ── args that can be proposed for one employee ──
  const ON: Record<string, (e: string) => Any> = {
    "employees.update": (e) => ({ employeeId: e, nickname: "ลองแก้" }), "employees.restore": (e) => ({ employeeId: e, clearEndDate: false }), "schedule.put": (e) => ({ employeeId: e, graceMin: 9, days: WEEK }), "pin.clear": (e) => ({ employeeId: e, reason: "ลืมรหัสลงเวลา" }),
    "lineLink.delete": (e) => ({ employeeId: e }), "employees.offboard": (e) => ({ employeeId: e, reasonCode: "OTHER" }), "employees.confirmProbation": (e) => ({ employeeId: e }), "notes.create": (e) => ({ employeeId: e, kind: "NOTE", title: X.title, body: X.body }),
  };
  /** an employee in the state each op needs */
  const ready = async (id: string, o: Any = {}): Promise<string> => {
    if (id === "employees.restore") return emp({ status: "PROBATION", active: false, endDate: "2026-01-31", ...o });
    if (id === "employees.confirmProbation") return emp({ status: "PROBATION", ...o });
    if (id === "lineLink.delete") { const u = o.linkedUserId ? null : await mk(`lk${++seq}`, "STAFF", [], {}); const e = await emp({ linkedUserId: u?.id, ...o }); await linkLine(e, u ?? ({ id: o.linkedUserId } as Who)); return e; }
    const e = await emp(o);
    if (id === "pin.clear") await setPin(e, String(100000 + ++seq * 7919).slice(-6));
    return e;
  };
  const nameOf = (id: string) => TABLE[id]![1];
  // ── V1 V2 V3 ──
  {
    const bad: string[] = [];
    const loan = (e: string) => P.hrEmployeeUnit.create({ data: { ...ctxA, employeeId: e, unitId: u1, fromDate: dbDate("2025-01-01") } });
    const made: [string, string, string, string][] = [];
    for (const id of Object.keys(ON)) {
      const [home, other, lent] = [await ready(id), await ready(id, { unitId: u2 }), await ready(id, { unitId: u2 })];
      await loan(lent);
      made.push([id, home, other, lent]);
    }
    const w0 = await world();
    for (const [id, home, other, lent] of made) {
      const strict = id === "employees.confirmProbation" || id === "notes.create";
      for (const [who, label, okHome] of [[W.mgr1, "mgr1", !strict], [W.mgr1key, "mgr1key", true], [W.hrStaff, "hrStaff", true], [W.nobody, "nobody", false]] as [Who, string, boolean][]) {
        const r = await tool(who, nameOf(id), ON[id]!(home));
        if (!isErr(r) !== okHome || (okHome && !r.proposalId)) bad.push(`${id} ${label} home=${r.error ?? "OPEN"}`);
        for (const [e, t] of [[other, "other"], [lent, "lent"]] as const) { const x = await tool(who, nameOf(id), ON[id]!(e)); if (!isErr(x)) bad.push(`${id} ${label} ${t}=OPEN`); }
      }
    }
    const cr = async (who: Who, unitId?: string) => isErr(await tool(who, "hr_employees_create", { name: `ลอง ${tag}`, ...(unitId ? { unitId } : {}) }));
    const create = [await cr(W.mgr1, u1), await cr(W.mgr1, u2), await cr(W.mgr1), await cr(W.hrStaff, u1), await cr(W.nobody, u1), await cr(U.owner)].join() === "false,true,true,false,true,false";
    const e = await emp();
    const move = isErr(await tool(W.mgr1, "hr_employees_update", { employeeId: e, unitId: u2 })) && isErr(await tool(W.mgr1, "hr_employees_update", { employeeId: e, unitId: null })) && !isErr(await tool(U.owner, "hr_employees_update", { employeeId: e, unitId: u2 }));
    const w1 = J(await world()), w00 = J(w0);
    ck("V1", { matrix: !bad.length, create, move, same: w1[0].slice(1).every((x: Any, i: number) => canon(x) === canon(w00[0][i + 1])) && w1[0][0].length === w00[0][0].length + 1 }, bad.slice(0, 8).join(" · "));

    const self = W.mgr1key;
    const mine = await emp({ linkedUserId: self.id, status: "PROBATION" });
    const selfNo: string[] = [];
    for (const id of ["employees.offboard", "employees.confirmProbation", "notes.create"]) { const r = await tool(self, nameOf(id), ON[id]!(mine)); if (!isErr(r)) selfNo.push(id); }
    // a proposal of somebody else about me: I cannot confirm it
    const aboutMe = await tool(U.owner, "hr_employees_confirm_probation", { employeeId: mine });
    const cMe = await confirm(self, aboutMe.proposalId);
    const k0 = [await tool(W.mgr1key, "hr_api_keys_list"), await tool(W.nobody, "hr_api_keys_list"), await tool(W.mgr1key, "hr_api_keys_revoke", { keyId: reader.id, reason: "ไม่ใช่เจ้าของ" })];
    ck("V2", { self: !selfNo.length, confirmSelf: !cMe.ok && (await prop(aboutMe.proposalId)).status === "PENDING" && (await row(mine)).employmentStatus === "PROBATION", keys: k0.every(isErr) }, `${selfNo} ${JSON.stringify([cMe, k0])}`.slice(0, 400));
    await P.hrEmployee.update({ where: { id: mine }, data: { linkedUserId: null } });

    const mgrAcc = await mk("mgracc", "MANAGER", [u1], {});
    const stAcc = await mk("stacc", "STAFF", [], {});
    const [eMgr, eSt] = [await emp({ linkedUserId: mgrAcc.id }), await emp({ linkedUserId: stAcc.id })];
    const eO = await emp({ linkedUserId: W.owner2.id });
    const off = (who: Any, e: string, more: Any = {}) => tool(who, "hr_employees_offboard", { employeeId: e, reasonCode: "OTHER", ...more });
    const r = [await off(U.owner, eO), await off(W.mgr1, eMgr), await off(U.owner, eMgr), await off(W.mgr1, eSt, { revokeAccess: false }), await off(W.mgr1, eSt), await off(U.owner, eSt, { revokeAccess: false })];
    const viaMgr = await confirm(W.mgr1, r[2].proposalId);
    const keep = await confirm(U.owner, r[5].proposalId);
    const m = await P.membership.findFirst({ where: { tenantId: TA, userId: stAcc.id } });
    ck("V3", { open: r.map(isErr).join() === "true,true,false,true,false,false", mgrConfirm: !viaMgr.ok && (await prop(r[2].proposalId)).status === "PENDING" && (await row(eMgr)).active, keep: keep.ok && /ยังเข้าร้านได้/.test(keep.note) && !!m.acceptedAt && (await row(eSt)).linkedUserId === stAcc.id, card: /เก็บไว้/.test(r[5].summary) }, JSON.stringify([r.map((x) => x.error ?? "ok"), viaMgr, keep]).slice(0, 600));
  }

  // ── C1 C3 ──
  {
    const bad: string[] = [], two: string[] = [];
    const run = async (id: string, args: Any, denied: Who[]) => {
      const t = await tool(admin, nameOf(id), args);
      if (!t.proposalId) return void bad.push(`${id} propose=${t.error}`);
      const w0 = await world();
      for (const d of denied) { const x = await confirm(d, t.proposalId); if (x.ok || (await prop(t.proposalId)).status !== "PENDING") bad.push(`${id} denied by ${d.name} ok=${x.ok}`); }
      if (TABLE[id]![5]) { const x = await confirm(U.owner, t.proposalId, {}); if (x.ok || x.needsSecondConfirm !== true || (await prop(t.proposalId)).status !== "PENDING") two.push(`${id}:${JSON.stringify(x)}`); }
      else if ((await prop(t.proposalId)).risk === "DESTRUCTIVE") two.push(`${id}: destructive`);
      if (w0 !== (await world())) bad.push(`${id} wrote before confirm`);
      const ok = await guarded(id, () => confirm(U.owner, t.proposalId));
      const w1 = await world();
      if (!ok.ok || w1 === w0 || (await prop(t.proposalId)).status !== "EXECUTED") bad.push(`${id} run=${JSON.stringify(ok)}`);
      const again = await confirm(U.owner, t.proposalId);
      if (again.ok || w1 !== (await world())) bad.push(`${id} replay`);
    };
    for (const id of Object.keys(ON)) await run(id, ON[id]!(await ready(id, { unitId: u2 })), [W.nobody, W.mgr1]);
    await run("employees.create", { name: `จากข้อเสนอ ${tag}`, unitId: u2 }, [W.nobody, W.mgr1]);
    const kv = await mkKey("victim", HR_READ);
    await run("apiKeys.revoke", { keyId: kv.id, reason: "ทดสอบเพิกถอน" }, [W.nobody, W.mgr1key]);
    ck("C1", { all: !bad.length }, bad.join(" · ").slice(0, 700));
    ck("C3", { second: !two.length }, two.join(" · ").slice(0, 400));
  }
  // ── C2 ──
  {
    const bad: string[] = [];
    const stale = async (id: string, args: Any, change: () => Promise<unknown>) => {
      const t = await tool(U.owner, nameOf(id), args);
      if (!t.proposalId) return void bad.push(`${id} propose=${t.error}`);
      await change();
      const w0 = await world();
      const c = await confirm(U.owner, t.proposalId);
      if (c.ok || (await prop(t.proposalId)).status !== "FAILED" || w0 !== (await world())) bad.push(`${id} ${JSON.stringify(c)}`);
    };
    const upd = (id: string, data: Any) => P.hrEmployee.update({ where: { id }, data });
    let e = await ready("employees.update"); await stale("employees.update", ON["employees.update"]!(e), () => upd(e, { position: "ย้ายแล้ว" }));
    e = await ready("employees.restore"); await stale("employees.restore", ON["employees.restore"]!(e), () => upd(e, { active: true }));
    e = await ready("schedule.put"); await stale("schedule.put", ON["schedule.put"]!(e), () => P.hrWorkSchedule.create({ data: { ...ctxA, employeeId: e, weekday: 6, startMin: 1, endMin: 2 } }));
    e = await ready("pin.clear"); await stale("pin.clear", ON["pin.clear"]!(e), () => setPin(e, "731955"));
    e = await ready("pin.clear"); await stale("pin.clear", ON["pin.clear"]!(e), () => upd(e, { active: false, employmentStatus: "ENDED" }));
    e = await ready("lineLink.delete"); await stale("lineLink.delete", ON["lineLink.delete"]!(e), () => P.hrLineLink.updateMany({ where: { employeeId: e }, data: { status: "ENDED", endedAt: new Date(), endReason: "SELF" } }));
    e = await ready("employees.offboard"); await stale("employees.offboard", ON["employees.offboard"]!(e), () => leave(e, future, future));
    e = await ready("employees.offboard"); await stale("employees.offboard", ON["employees.offboard"]!(e), () => upd(e, { active: false, employmentStatus: "ENDED" }));
    e = await ready("employees.confirmProbation"); await stale("employees.confirmProbation", ON["employees.confirmProbation"]!(e), () => upd(e, { employmentStatus: "ACTIVE" }));
    const kv = await mkKey("gone", HR_READ); await stale("apiKeys.revoke", { keyId: kv.id, reason: "เพิกถอนซ้ำกัน" }, () => P.apiKey.update({ where: { id: kv.id }, data: { revokedAt: new Date() } }));
    ck("C2", { all: !bad.length }, bad.join(" · ").slice(0, 700));
  }
  // ── G1 ──
  {
    const tc = { tenantId: TA, systemId: sA, key: null, person: { userId: U.owner.id, role: "OWNER" }, ownChat: true, conversationId: "qc-card-helper" };
    const W2 = WEEK.map((d) => (d.weekday === 5 ? { weekday: 5, startMin: 600, endMin: 700 } : d));
    const ka = await mkKey("card", HR_READ);
    const e = await emp();
    const off = await emp();
    const spec: [string, Any, Any][] = [
      ["employees.create", { name: "ก", position: "ข", unitId: u1 }, { name: "ค", position: "ง", unitId: u2 }],
      ["employees.update", { employeeId: e, name: "ก", nickname: "ก", code: "1", position: "ก", department: "ก", employmentType: "DAILY", startDate: "2025-01-02", probationEndAt: "2027-01-01", contractEndAt: "2027-02-01", unitId: u1, employmentStatus: "ACTIVE" }, { name: "ข", nickname: null, code: "2", position: "ข", department: "ข", employmentType: "CONTRACT", startDate: null, probationEndAt: null, contractEndAt: "2027-02-02", unitId: u2, employmentStatus: "PROBATION" }],
      ["employees.restore", ON["employees.restore"]!(await ready("employees.restore")), { clearEndDate: true }],
      ["schedule.put", ON["schedule.put"]!(e), { graceMin: 10, days: W2 }],
      ["pin.clear", ON["pin.clear"]!(e), { reason: "เหตุผลอื่น" }],
      ["lineLink.delete", ON["lineLink.delete"]!(await ready("lineLink.delete")), {}],
      ["employees.offboard", { employeeId: off, reasonCode: "OTHER", note: "ก" }, { reasonCode: "RESIGNED", endDate: addDay(today, -2), note: "ข", revokeAccess: false }],
      ["employees.confirmProbation", ON["employees.confirmProbation"]!(await ready("employees.confirmProbation")), {}],
      ["notes.create", { employeeId: e, kind: "REVIEW", title: "ก", body: "ก", periodLabel: "2026-Q1", score: 1, visibleToEmployee: true }, { kind: { value: "NOTE", $with: { periodLabel: undefined, score: undefined } }, title: "ข", body: "ข", periodLabel: "2026-Q2", score: 2, visibleToEmployee: false }],
      ["apiKeys.revoke", { keyId: ka.id, reason: "เหตุผลหนึ่ง" }, { reason: "เหตุผลสอง" }],
    ];
    const gaps: string[] = [];
    for (const [id, base, alts] of spec) gaps.push(...(await cardGaps(BR, tc, op(id), base, alts)).map((g) => `${id}.${g}`));
    const c = async (id: string, args: Any) => (await BR.runHrTool(tc, nameOf(id), args)).summary as string;
    const [u, k] = [await c("employees.update", { employeeId: e, position: "หัวหน้า" }), await c("apiKeys.revoke", { keyId: ka.id, reason: "เหตุผลหนึ่ง" })];
    ck("G1", { gaps: !gaps.length, all: spec.length === 10, change: u?.includes("ตำแหน่ง: «ครัว» → «หัวหน้า»") /* ORACLE-EDIT (HRAPI-INT · typed) ◂ */, key: k?.includes("หยุดทำงานทันที") && k?.includes(`QC API4 card ${tag}`) && !k.includes(ka.raw) /* ORACLE-EDIT (HRAPI-24-FIX · N2): the person sees the prefix, never the key ◂ */ }, `${gaps.join(" · ")} ${u} ${k}`.slice(0, 700));
  }
  // ── K1 ──
  {
    const kv = await mkKey("dying", ADMIN);
    secrets.push(kv.raw);
    const e = await emp();
    const self = await tool(kv, "hr_api_keys_revoke", { keyId: kv.id, reason: "ปิดตัวเอง" });
    const waiting = await tool(kv, "hr_employees_update", { employeeId: e, nickname: "ค้าง" });
    const alive = await rest("GET", "/api-keys", kv);
    const t = await tool(admin, "hr_api_keys_revoke", { keyId: kv.id, reason: "คีย์รั่ว" });
    const c = await confirm(U.owner, t.proposalId);
    const dead = [await rest("GET", "/employees", kv), await rest("PATCH", `/employees/${e}`, kv, { nickname: "x" })];
    const deadTool = await tool(kv, "hr_employees_list").catch((x: unknown) => ({ error: errText(x) }));
    const cw = await confirm(U.owner, waiting.proposalId);
    const again = await tool(U.owner, "hr_api_keys_revoke", { keyId: kv.id, reason: "ซ้ำอีกครั้ง" });
    const other = await mkKey("othersys", HR_READ, { sys: sA2 });
    const foreign = [await tool(U.owner, "hr_api_keys_revoke", { keyId: other.id, reason: "ข้ามระบบ" }), await tool(admin, "hr_api_keys_revoke", { keyId: S.RAND, reason: "ไม่มีจริง" })];
    const okey = await P.apiKey.findUnique({ where: { id: other.id } });
    ck("K1", { self: isErr(self) && /ตัวเอง/.test(self.error), alive: alive.st === 200, done: c.ok, dead: dead.every((x) => x.st === 401), tool: isErr(deadTool), waiting: !cw.ok && /คีย์/.test(cw.note) && (await prop(waiting.proposalId)).status === "PENDING" && (await row(e)).nickname === "เล่น", again: isErr(again) && /เพิกถอนไปแล้ว/.test(again.error), foreign: foreign.every((x) => isErr(x) && /^ไม่พบข้อมูลนี้ในระบบงานบุคคล/.test(x.error)) /* ORACLE-EDIT (HRAPI-FINAL-FIX · L5): a person and a key are told in their own words */ && okey.revokedAt === null }, JSON.stringify([self, c, dead.map((x) => x.code), deadTool, cw, again, foreign]).slice(0, 700));
  }
  ck("B1", { same: !sensBad.length }, sensBad.slice(0, 5).join(" "));

  // ── F1 ──
  {
    let id = 0;
    const e = await emp({ status: "PROBATION" });
    const call = async (name: string, args: Any) => {
      const r: Response = await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${admin.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: { ...args, intent: "qc" } } }) }));
      const s = await r.text();
      OUT.push({ at: `mcp ${name}`, v: (J(s).result ?? {}).structuredContent ?? null, s });
      return J(s).result ?? J(s);
    };
    const ms = [await call("hr_notes_create", { employeeId: e, kind: "NOTE", title: X.title, body: X.body }), await call("hr_employees_offboard", { employeeId: e, reasonCode: "OTHER", note: X.off }), await call("hr_api_keys_list", {}), await call("hr_employees_update", { employeeId: e, nickname: "ผ่าน MCP" })];
    const pii = [...SENS, "pinCode", "pinHash", "hasPin", "pinSetAt", "prefix", "keyHash", "rawKey", "scopes", "createdById", "linkedUserId", "title", "body", "reason"];
    const vals: [string, string][] = [...Object.entries(secret), ["nid", "1102000123454"], ["note title", X.title], ["note body", X.body], ["offboard note", X.off], ...secrets.map((s, i): [string, string] => [`key${i}`, s])];
    const hits: string[] = [];
    const walk = (v: Any, at: string): void => {
      if (Array.isArray(v)) v.forEach((x) => walk(x, at));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (BAD_KEY(k, pii) && k !== "notice" && hits.push(`${at}.${k}`), walk(x, at));
    };
    const scan = (at: string, s: string) => { for (const [k, v] of vals) if (s.includes(v)) hits.push(`${at}~${k}`); };
        const props = (await P.aiProposal.findMany({ where: { tenantId: TA } })) as Any[];
    // ORACLE-EDIT (HRAPI-24-FIX · B3): the card of a note shows its text to the person who confirms (private chat only) — nowhere else ◂
    for (const p of props) scan(`card ${p.kind}`, `${p.kind === "hr.notes.create" || p.kind === "hr.employees.offboard" /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): + the remark of ending employment */ ? p.summary.replaceAll(X.title, "").replaceAll(X.body, "").replaceAll(X.off, "") : p.summary} ${p.resultNote ?? ""}`);
    const personOut = OUT.filter((o) => (o.at === "tool hr_notes_create" || o.at === "tool hr_employees_offboard") && o.v?.summary);
    for (const o of personOut) o.s = o.s.replaceAll(X.title, "").replaceAll(X.body, "").replaceAll(X.off, "");
    for (const o of OUT) { walk(o.v, o.at); scan(o.at, o.s); }
    const [aud, act, log] = [(await P.auditLog.findMany({ where: { tenantId: TA } })) as Any[], (await P.aiActionLog.findMany({ where: { tenantId: TA } })) as Any[], (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[]];
    for (const a of aud) scan(`audit ${a.action}`, JSON.stringify([a.before, a.after]));
    for (const a of act) scan(`actionlog ${a.kind ?? ""}`, JSON.stringify(a));
    for (const l of log) scan(`mcplog ${l.toolName ?? l.tool ?? ""}`, JSON.stringify(l));
    ck("F1", { clean: !hits.length, mcp: ms.every((m) => m.isError === false), log: log.length >= 4, many: OUT.length > 150 && props.length > 40, control: canon(props.map((p) => p.payload)).includes(X.body) }, `${OUT.length} answers ${props.length} proposals ${aud.length} audit ${act.length} action ${log.length} mcp · ${[...new Set(hits)].slice(0, 10)} ${JSON.stringify(ms).slice(0, 200)}`);
  }
  void KEYS; void sB; void W.owner2;
}

let crashed = "";
try {
  statics();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
for (const t of fx.tenants) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `hr-setpin:${t}:%`);
for (const t of ["HrReviewNote", "HrOnboardingTask"]) for (const tid of fx.tenants) await fx.rawRows(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tid);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
