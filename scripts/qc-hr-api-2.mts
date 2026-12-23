// QC — HRAPI-2: day-to-day writes over REST and the tool/MCP bridge (roster edits, corrections, overtime, cancel requests, checklist tick)
//   Real doors only: REST route · runTool · /api/v1/mcp · executeProposal. "Same as the screen" = rows compared with the function the screen's action calls, run on a twin record.
// Run: bash scripts/iso.sh bash scripts/<qc-hr|qc4>.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-2.mts
import { type Any, type Base, type Sev, addDay, authOf, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf, vOf, weekdayOf } from "./qc-hr-lib.mjs";
import { HR_LEAVE, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";

const SUITE = "qc-hr-api-2";
const SLUG_PREFIX = "qc-hr-api2-";
const IDS = ["roster.generate", "roster.copyWeek", "rosterEntries.create", "rosterEntries.update", "rosterEntries.delete", "corrections.create", "corrections.cancel", "otRequests.create", "otRequests.cancel", "leaves.cancel", "checklists.start", "checklistTasks.update"];
const GENERIC = `
rest|REST by a key: rows = what the screen's function writes on a twin (actor = key issuer) · same Idempotency-Key = same answer, no second write
deny|key without the scope = 403 scope_missing · id of another system / shop / unknown = 404 with the same bytes · nothing written
tool|proposal confirmed by a person without the right (and by one without the branch, or not a party) = refused, nothing written, still PENDING · by the entitled person = written once · confirm again = no second write
who|viewer matrix on the tool door: OWNER / MANAGER own branch / STAFF with the right propose · MANAGER on the other branch and STAFF without the right are refused, no proposal
card|every input field changes the card (person and key)
`.trim().split("\n");
const CHECKS = [
  ...IDS.flatMap((id) => GENERIC.map((l) => { const [k, t] = l.split("|"); return [`API2-${id}.${k}`, "HRAPI-2", "CRITICAL" as Sev, "GREEN" as Base, `${id}: ${t}`] as const; })),
  ...`
S1|C|[pure] ORACLE-EDIT (HRAPI-5-FIX · HRAPI-24-FIX · HRAPI-INT) 12 ops: tier 1, rest+tool, scope hr.roster.write / hr.time.write only, personKeys declared · corrections.create = tier 3, tool only, basis + declared risk, no extra scope · leaves.cancel also needs both leave scopes · no swaps.create
R1|C|[db] roster state: past day, duplicate, archived shift, half a time pair, 32 days, same week, past week = refused with a stable code, nothing written
R2|C|[db] move or delete of a published entry: becomes unpublished / disappears, no publish event, no notice · open swap request cancelled and announced on the card
R3|C|[db] entry changed after proposing = FAILED stale, not written · working-hour warnings come back (REST) and appear after confirming, they do not block
R4|C|[db] MANAGER of one branch: generate and copy without unitId touch only that branch
C1|C|[db] ORACLE-EDIT (HRAPI-5-FIX) correction by a key: REST = 403 human_confirmation_required and no punch moves · proposed through the tool = still nothing · the owner confirms = APPROVED, punch changed · confirmed by a MANAGER = PENDING, punches untouched · CHANGE and VOID keep the old row voided · punch changed after proposing = FAILED
C2|C|[db] correction refusals: approved payroll month, future, 36 days back, wrong order, wrong field for the action = error, nothing written · punch of another employee = 404
O1|C|[db] overtime refusals: overlap, too late, no pay rate, outside employment = error, nothing written · STAFF without hr.payadjust.request refused · warnWeek after 36 h
D1|C|[db] cancel of a decided or already cancelled request (correction, overtime, leave) = 409 with code ALREADY_DECIDED, never done · confirm after someone decided = FAILED
D2|C|[db] leave filed through leaves.create by a key: the same key cancels it (leave + approval request CANCELLED) · employee with an own account: 403 as on the screen, still PENDING
E1|C|[db] own checklist cannot be started or ticked · MANAGER without the explicit key cannot start · OFFBOARDING of a working employee refused · started again = created 0 · employee on loan: the loan branch ticks but cannot start · tick and untick store the person
M1|C|[db] MCP: a key gets a pending proposal and nothing is written, the owner confirms in the app, roster row created by the confirmer · read-only key does not see the tools
F1|C|[db] free text and private fields: requestNote stored, absent from every answer, card, AuditLog, AiActionLog and McpCallLog · forbidden keys absent from every answer
Z1|C|no residue
`.trim().split("\n").map((l) => { const [id, , t] = l.split("|"); return [`API2-${id}`, "HRAPI-2", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; }),
];
const { chk, finish } = makeRegistry(SUITE, "API2-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const REG = (await import("@/lib/modules/hr/api/registry")) as Any;
const RT = (await import("@/app/api/v1/hr/[...path]/route")) as Any;
const MCP = (await import("@/app/api/v1/mcp/route")) as Any;
const TOOLS = (await import("@/lib/ai/tools")) as Any;
const PROPS = (await import("@/lib/ai/proposals")) as Any;
const AIA = (await import("@/lib/ai/actor")) as Any;
const CONV = (await import("@/lib/ai/conversation-owner")) as Any;
const BR = (await import("@/lib/modules/hr/api/tools")) as Any;
const AK = (await import("@/lib/api-keys/service")) as Any;
const RB = (await import("@/lib/modules/hr/roster-board")) as Any;
const COR = (await import("@/lib/modules/hr/correction")) as Any;
const OT = (await import("@/lib/modules/hr/ot")) as Any;
const LIFE = (await import("@/lib/modules/hr/lifecycle")) as Any;
const SVC = (await import("@/lib/modules/hr/service")) as Any;
const SW = (await import("@/lib/modules/hr/swap")) as Any;
const sysSvc = (await import("@/lib/modules/system/service")) as Any;

const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const J = (s: unknown): Any => { try { return JSON.parse(String(s)); } catch { return { __raw: String(s) }; } };
const op = (id: string) => REG.HR_OPS.find((o: Any) => o.id === id);
const OUT: string[] = [];
const FORBIDDEN = /^(nationalId|taxId|bank\w*|phone\w*|email|address\w*|lat|lng|deviceId|photo\w*|reason|requestNote|note|linkedUserId|filedById|requestedByUserId|evidenceJson)$/i;
const deepKeys = (v: Any): string[] => (Array.isArray(v) ? v.flatMap(deepKeys) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...deepKeys(x)]) : []);

function statics(): void {
  const mine = IDS.map(op) as Any[];
  ck("S1", {
    all: mine.every(Boolean) && mine.every((o) => (o.id === "corrections.create" ? o.hr.tier === 3 && o.hr.channel === "tool" && typeof o.hr.basis === "function" && !!o.hr.risk : o.hr.tier === 1 && o.hr.channel === "rest+tool") && o.kind === "write" && o.hr.personKeys?.length && ["hr.roster.write", "hr.time.write"].includes(o.action)),
    needs: mine.filter((o) => o.hr.needs.length).map((o) => `${o.id}:${o.hr.needs}`).join() === "leaves.cancel:hr.leave.request,hr.leave.decide", // ORACLE-EDIT (HRAPI-INT) ◂
    absent: !op("swaps.create"), ascii: mine.every((o) => /^[\x20-\x7e]+$/.test(o.summary)),
  });
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, TB, u1, u2, uB, sA, sA2, sB, cA, U, E, polP } = S;
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(TA, t, `QC API2 ${t} ${tag}`, r, ua, p);
  const W: Record<string, Any> = {
    owner: U.owner, mgr: await mk("mgr1", "MANAGER", [u1], {}), mgr2: await mk("mgr2", "MANAGER", [u2], {}), none: await mk("none", "STAFF", ["*"], {}),
    mgrK: await mk("mgrk1", "MANAGER", [u1], { "hr.employee.create": true }), mgrK2: await mk("mgrk2", "MANAGER", [u2], { "hr.employee.create": true }),
    clerk: await mk("clerk", "STAFF", [u1], { "hr.employee.create": true, "hr.payadjust.request": true, "hr.leave.request": true, "hr.leave.decide": true }),
  };
  const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[]) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API2 ${label} ${tag}`, { scopes, systemId: sA, createdById: U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys: sA };
  };
  const FULL = [...HR_LEAVE, "hr.requests.read", "hr.roster.write", "hr.time.write", "hr.time.decide"];
  const KR = await key("read", HR_READ);

  // ── doors ──
  let n = 0;
  const rest = async (method: string, path: string, k: Any, body: unknown = {}, idem = `api2-${tag}-${++n}`) => {
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json", "idempotency-key": idem }, body: JSON.stringify(body) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
    const text = await r.text();
    OUT.push(text);
    const b = J(text);
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, hint: String(b?.error?.hint ?? ""), data: b?.data, err: b?.error };
  };
  const convs = new Map<string, string>();
  const setPerms = (w: Any, permissions: Any) => P.membership.updateMany({ where: { tenantId: TA, userId: w.id }, data: { permissions } });
  const refusedCode = async (id: string) => ((await P.auditLog.findFirst({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: id ?? "" }, orderBy: { createdAt: "desc" } })) as Any)?.after?.code;
  const room = async (who: Any, others: Any[]) => {
    const actor = AIA.aiMemberActor(TA, who.id, await mem(who));
    const cv = (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api2 room" } })).id as string;
    const r = await P.aiRoom.create({ data: { tenantId: TA, conversationId: cv, startedById: who.id, title: "qc room" } });
    for (const x of others) await P.aiRoomMember.create({ data: { tenantId: TA, roomId: r.id, userId: x.id, addedById: who.id, seeHistory: true } });
    return cv;
  };
  const tool = async (who: Any, name: string, args: Any, conv?: string) => {
    const actor = who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who));
    if (!convs.has(who.id)) convs.set(who.id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api2" } })).id);
    const s = await TOOLS.runTool({ tenantId: TA, actor, conversationId: conv ?? convs.get(who.id)!, systemId: sA }, name, args);
    OUT.push(s);
    return J(s);
  };
  const confirm = async (w: Any, id: string) => PROPS.executeProposal(await mem(w), { tenantId: TA }, id, { userId: w.id });
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  const nProps = () => P.aiProposal.count({ where: { tenantId: TA } }) as Promise<number>;
  const isErr = (r: Any) => typeof r?.error === "string";
  const tcOf = (who: Any) => (who.raw ? { tenantId: TA, systemId: sA, key: { keyId: who.id }, person: null } : { tenantId: TA, systemId: sA, key: null, person: { userId: who.id, role: who.role }, ownChat: true, conversationId: "qc-card-helper" });
  const TABLES = ["hrRosterEntry", "hrTimeCorrection", "hrAttendance", "hrOtRequest", "hrLeave", "hrOnboardingTask", "hrShiftSwapRequest"];
  /** every row the ops of this ticket can touch, both shops */
  const snap = async () => canon(await Promise.all(TABLES.map((t) => P[t].findMany({ where: { tenantId: { in: [TA, TB] } }, orderBy: { id: "asc" } }))));

  // ── fixtures ──
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const monday = addDay(today, -((weekdayOf(today) + 6) % 7));
  let week = 2;
  const nextWeek = () => addDay(monday, 7 * ++week); // a fresh Monday
  let seq = 0;
  const emp = async (unitId: string = u1, o: Any = {}) => fx.mkEmp(TA, sA, `พนักงาน ${++seq} ${tag}`, { unitId, startDate: "2025-01-01", ...o });
  const shift = async (unitId: string | null, name: string, a: number, b: number, x: Any = {}) => (await P.hrShift.create({ data: { tenantId: x.t ?? TA, systemId: x.s ?? sA, unitId, name: `${name} ${tag}`, startMin: a, endMin: b, breakMin: 60, ...(x.active === false ? { active: false } : {}) } })).id as string;
  const [sh1, sh2, shU2, shOff, shLong, shX, shB] = [await shift(null, "กลาง", 600, 1080), await shift(u1, "บ่าย", 780, 1260), await shift(u2, "ใต้", 480, 1020), await shift(null, "เลิกใช้", 500, 900, { active: false }), await shift(null, "ยาว", 360, 1200), await shift(null, "อื่น", 600, 1080, { s: sA2 }), await shift(null, "บี", 600, 1080, { t: TB, s: sB })];
  const entry = async (e: string, day: string, o: Any = {}) => (await P.hrRosterEntry.create({ data: { tenantId: o.t ?? TA, systemId: o.s ?? sA, employeeId: e, date: dbDate(day), shiftId: o.sh ?? sh1, unitId: o.u ?? u1, startMin: 600, endMin: 1080, breakMin: 60, crossesMidnight: false, published: o.pub === true, publishedAt: o.pub ? new Date(Date.now() - 60_000) : null } })).id as string;
  const sched = async (e: string) => { for (let d = 0; d < 7; d++) await P.hrWorkSchedule.create({ data: { tenantId: TA, systemId: sA, employeeId: e, weekday: d, startMin: 600, endMin: 1080 } }); };
  const punch = async (e: string, k: string, at: string, o: Any = {}) => (await P.hrAttendance.create({ data: { tenantId: o.t ?? TA, systemId: o.s ?? sA, employeeId: e, kind: k, at: new Date(`${at}:00+07:00`), source: "MOBILE" } })).id as string;
  const pay = async (e: string) => P.hrSalaryProfile.create({ data: { tenantId: TA, systemId: sA, employeeId: e, payType: "MONTHLY", baseSalarySatang: 3_000_000 } });
  const task = async (e: string, o: Any = {}) => (await P.hrOnboardingTask.create({ data: { tenantId: o.t ?? TA, systemId: o.s ?? sA, employeeId: e, kind: "ONBOARDING", title: `ส่งเอกสาร ${tag}`, ...(o.done ? { doneAt: new Date() } : {}) } })).id as string;
  const yest = (k = 1) => addDay(today, -k);
  await sched(await emp(u1));
  await sched(await emp(u2));

  // ── one description per op ──
  // make(filer, unit) = a fresh target · foreign = targets of another system / shop / unknown · twin = the screen's function on another fresh target · rows = what must be equal
  type M = { p?: Record<string, string>; b?: Any; e?: string; f?: Any };
  const strip = (r: Any, drop: string[] = []) => { const { id: _i, createdAt: _c, updatedAt: _u, employeeId: _e, ...x } = r ?? {}; for (const k of drop) delete x[k]; return x; };
  type Case = { make: (filer: Any, unit: string) => Promise<M>; foreign: () => Promise<M[]>; twin: (m: M) => Promise<unknown>; rows: (m: M, res?: Any) => Promise<unknown>; alts: (m: M) => Promise<Any>; base?: (m: M) => Any; filer?: boolean; explicit?: boolean };
  const range = async (from: string, to: string, unitId?: string) => ((await P.hrRosterEntry.findMany({ where: { tenantId: TA, systemId: sA, date: { gte: dbDate(from), lte: dbDate(to) }, ...(unitId ? { unitId } : {}) } })) as Any[]).map((r) => ({ ...strip(r, ["date"]), who: r.employeeId, dow: weekdayOf(r.date.toISOString().slice(0, 10)) })).sort((a, b) => canon(a).localeCompare(canon(b)));
  const row = async (t: string, id: string) => P[t].findFirst({ where: { id } }) as Promise<Any>;
  const must = async (r: Promise<Any>) => { const x = await r; if (!x?.ok) throw new Error(`twin refused: ${canon(x)}`); return x; };
  const oV = vOf(U.owner);
  const auth = authOf(U.owner);
  const T0 = "T09:00";
  const cancelFixture = async (kind: "corr" | "ot" | "leave", filer: Any, unit = u1, o: Any = {}) => {
    const e = o.e ?? (await emp(unit));
    const who = { requestedByUserId: filer?.id ?? null };
    const base = { tenantId: o.t ?? TA, systemId: o.s ?? sA, employeeId: e };
    const status = o.status ?? "PENDING";
    if (kind === "corr") return (await P.hrTimeCorrection.create({ data: { ...base, ...who, kind: "IN", action: "ADD", day: dbDate(yest()), proposedAt: new Date(`${yest()}${T0}:00+07:00`), reason: "ลืม", status } })).id as string;
    if (kind === "ot") return (await P.hrOtRequest.create({ data: { ...base, ...who, date: dbDate(addDay(today, 3)), startAt: new Date(`${addDay(today, 3)}T18:00:00+07:00`), endAt: new Date(`${addDay(today, 3)}T20:00:00+07:00`), minutes: 120, timing: "BEFORE", status } })).id as string;
    return (await P.hrLeave.create({ data: { ...base, filedById: filer?.id ?? null, type: "PERSONAL", fromDate: dbDate(addDay(today, 40)), toDate: dbDate(addDay(today, 41)), status, ...(o.decidedById ? { decidedById: o.decidedById } : {}) } })).id as string;
  };
  const cancelCase = (kind: "corr" | "ot" | "leave", param: string, table: string, screen: (id: string) => Promise<Any>): Case => ({
    filer: true,
    make: async (f, unit) => ({ p: { [param]: await cancelFixture(kind, f, unit) } }),
    foreign: async () => [{ p: { [param]: await cancelFixture(kind, U.owner, u1, { e: E.eX, s: sA2 }) } }, { p: { [param]: await cancelFixture(kind, U.owner, u1, { e: E.eB, s: sB, t: TB }) } }, { p: { [param]: S.RAND } }, { p: { [param]: await cancelFixture(kind, W.mgr) } }],
    twin: async (m) => must(screen(m.p![param]!)),
    rows: async (m) => strip(await row(table, m.p![param]!), ["decidedAt"]),
    alts: async () => ({}),
  });
  const cases: Record<string, Case> = {
    "roster.generate": {
      make: async (_f, unit) => { const w = nextWeek(); return { b: { from: w, to: addDay(w, 6), unitId: unit } }; },
      foreign: async () => { const w = nextWeek(); return [{ b: { from: w, to: w, unitId: uB } }, { b: { from: w, to: w, unitId: S.RAND } }]; },
      twin: async (m) => must(RB.rosterOpCore(auth, { ...m.b, systemId: sA, kind: "generate" })),
      rows: async (m) => range(m.b.from, m.b.to), alts: async (m) => ({ from: addDay(m.b.from, 1), to: addDay(m.b.to, -1), unitId: u2 }),
    },
    "roster.copyWeek": {
      make: async (_f, unit) => { const [a, b] = [nextWeek(), nextWeek()]; const e = await emp(unit); await entry(e, a, { u: unit }); await entry(e, addDay(a, 2), { u: unit, pub: true }); return { b: { fromWeek: a, toWeek: b, unitId: unit }, e }; },
      foreign: async () => [{ b: { fromWeek: nextWeek(), toWeek: nextWeek(), unitId: uB } }],
      twin: async (m) => must(RB.rosterOpCore(auth, { ...m.b, systemId: sA, kind: "copy" })),
      rows: async (m) => ((await range(m.b.toWeek, addDay(m.b.toWeek, 6))) as Any[]).map((r) => ({ ...r, who: 0 })), alts: async (m) => ({ fromWeek: addDay(m.b.fromWeek, -7), toWeek: addDay(m.b.toWeek, 7), unitId: u2 }),
    },
    "rosterEntries.create": {
      make: async (_f, unit) => ({ b: { employeeId: await emp(unit), date: addDay(monday, 15), shiftId: sh1, startMin: 540, endMin: 1000 } }),
      foreign: async () => { const d = { date: addDay(monday, 15), shiftId: sh1 }; const e = await emp(); return [{ b: { ...d, employeeId: E.eX } }, { b: { ...d, employeeId: E.eB } }, { b: { ...d, employeeId: S.RAND } }, { b: { ...d, employeeId: e, shiftId: shX } }, { b: { ...d, employeeId: e, shiftId: shB } }]; },
      twin: async (m) => must(RB.rosterOpCore(auth, { ...m.b, systemId: sA, kind: "add" })),
      rows: async (m) => ((await P.hrRosterEntry.findMany({ where: { employeeId: m.b.employeeId } })) as Any[]).map((r) => strip(r)),
      alts: async (m) => ({ employeeId: await emp(), date: addDay(m.b.date, 1), shiftId: sh2, startMin: 545, endMin: 1005 }),
    },
    "rosterEntries.update": {
      make: async (_f, unit) => { const e = await emp(unit); return { p: { entryId: await entry(e, addDay(monday, 16), { u: unit }) /* ORACLE-EDIT (HRAPI-24-FIX · B1): was published — a key may only touch a draft now; published rows = qc-hr-api-2b ◂ */ }, b: { date: addDay(monday, 17), employeeId: await emp(unit), shiftId: unit === u1 ? sh2 : shU2 } }; },
      foreign: async () => [{ p: { entryId: await entry(E.eX, addDay(monday, 16), { s: sA2, sh: shX }) }, b: { date: addDay(monday, 18) } }, { p: { entryId: await entry(E.eB, addDay(monday, 16), { t: TB, s: sB, sh: shB, u: uB }) }, b: { date: addDay(monday, 18) } }, { p: { entryId: S.RAND }, b: { date: addDay(monday, 18) } }, { p: { entryId: await entry(await emp(), addDay(monday, 16)) }, b: { employeeId: E.eB } }],
      twin: async (m) => must(RB.rosterOpCore(auth, { ...m.b, ...m.p, systemId: sA, kind: "move" })),
      rows: async (m) => { const r = await row("hrRosterEntry", m.p!.entryId!); return { ...strip(r, ["publishedAt"]), kept: r.publishedAt !== null, to: r.employeeId === m.b.employeeId }; },
      alts: async (m) => ({ employeeId: await emp(), date: addDay(m.b.date, 1), shiftId: shLong }),
    },
    "rosterEntries.delete": {
      make: async (_f, unit) => ({ p: { entryId: await entry(await emp(unit), addDay(monday, 16), { u: unit }) } }), // ORACLE-EDIT (HRAPI-24-FIX · B1): was published ◂
      foreign: async () => [{ p: { entryId: await entry(E.eX, addDay(monday, 19), { s: sA2, sh: shX }) } }, { p: { entryId: await entry(E.eB, addDay(monday, 19), { t: TB, s: sB, sh: shB, u: uB }) } }, { p: { entryId: S.RAND } }],
      twin: async (m) => must(RB.rosterOpCore(auth, { ...m.p, systemId: sA, kind: "remove" })),
      rows: async (m) => ({ gone: (await row("hrRosterEntry", m.p!.entryId!)) === null, audit: ((await P.auditLog.findMany({ where: { tenantId: TA, targetId: m.p!.entryId!, action: "hr.roster.entry.remove" } })) as Any[]).map((a) => [a.actorId, a.after.wasPublished]) }), alts: async () => ({}),
    },
    "corrections.create": {
      make: async (_f, unit) => ({ b: { employeeId: await emp(unit), action: "ADD", kind: "IN", at: `${yest()}T09:10`, requestNote: `ลืมลงเวลา ${tag}` } }),
      foreign: async () => { const b = { action: "ADD", kind: "IN", at: `${yest()}T09:10`, requestNote: "ลืมลงเวลา" }; return [{ b: { ...b, employeeId: E.eX } }, { b: { ...b, employeeId: E.eB } }, { b: { ...b, employeeId: S.RAND } }]; },
      twin: async (m) => { const { requestNote, at, ...x } = m.b; return must(COR.requestCorrection(cA, oV, { ...x, at: new Date(`${at}:00+07:00`), reason: requestNote })); },
      rows: async (m) => ({ c: ((await P.hrTimeCorrection.findMany({ where: { employeeId: m.b.employeeId } })) as Any[]).map((r) => ({ ...strip(r, ["decidedAt", "resultAttendanceId"]), res: !!r.resultAttendanceId })), a: ((await P.hrAttendance.findMany({ where: { employeeId: m.b.employeeId } })) as Any[]).map((r) => strip(r, ["correctionId"])) }),
      alts: async (m) => { const p = await punch(m.b.employeeId, "IN", `${yest(2)}T08:00`); return { employeeId: await emp(), action: { value: "CHANGE", $with: { kind: undefined, attendanceId: p } }, kind: "OUT", attendanceId: { value: p, $with: { action: "VOID", kind: undefined, at: undefined } }, at: `${yest()}T09:11`, requestNote: "อีกเหตุผลหนึ่ง" }; },
    },
    "corrections.cancel": cancelCase("corr", "correctionId", "hrTimeCorrection", (id) => COR.cancelCorrection(cA, oV, id)),
    "otRequests.create": {
      make: async (_f, unit) => { const e = await emp(unit); await pay(e); return { b: { employeeId: e, date: addDay(today, 2), start: "18:00", end: "20:30", requestNote: `ลูกค้าเยอะ ${tag}` } }; },
      foreign: async () => { const b = { date: addDay(today, 2), start: "18:00", end: "20:30" }; return [{ b: { ...b, employeeId: E.eX } }, { b: { ...b, employeeId: E.eB } }, { b: { ...b, employeeId: S.RAND } }]; },
      twin: async (m) => { const { requestNote, ...x } = m.b; return must(OT.requestOt(cA, oV, { ...x, reason: requestNote })); },
      rows: async (m) => ((await P.hrOtRequest.findMany({ where: { employeeId: m.b.employeeId } })) as Any[]).map((r) => strip(r)),
      alts: async (m) => ({ employeeId: await emp(), date: addDay(m.b.date, 1), start: "18:15", end: "01:00", requestNote: "งานด่วน" }),
    },
    "otRequests.cancel": cancelCase("ot", "otRequestId", "hrOtRequest", (id) => OT.cancelOtRequest(cA, oV, id, { hideForeign: true })),
    "leaves.cancel": cancelCase("leave", "leaveId", "hrLeave", (id) => SVC.cancelLeave(cA, id, { actorUserId: U.owner.id, hideForeign: true })),
    "checklists.start": {
      explicit: true, // a MANAGER needs hr.employee.create given explicitly (canSeeLifecycle)
      make: async (_f, unit) => ({ p: { employeeId: await emp(unit, { status: "ENDED", active: false, endDate: yest(2) }) }, b: { kind: "OFFBOARDING" } }),
      foreign: async () => [{ p: { employeeId: E.eX }, b: { kind: "ONBOARDING" } }, { p: { employeeId: E.eB }, b: { kind: "ONBOARDING" } }, { p: { employeeId: S.RAND }, b: { kind: "ONBOARDING" } }],
      twin: async (m) => must(LIFE.startChecklist(cA, oV, m.p!.employeeId!, "OFFBOARDING")),
      rows: async (m) => ((await P.hrOnboardingTask.findMany({ where: { employeeId: m.p!.employeeId! }, orderBy: [{ sortOrder: "asc" }, { templateKey: "asc" }] })) as Any[]).map((r) => strip(r)), alts: async () => ({ kind: "ONBOARDING" }),
    },
    "checklistTasks.update": {
      make: async (_f, unit) => ({ p: { taskId: await task(await emp(unit)) }, b: { done: true } }),
      foreign: async () => [{ p: { taskId: await task(E.eX, { s: sA2 }) }, b: { done: true } }, { p: { taskId: await task(E.eB, { t: TB, s: sB }) }, b: { done: true } }, { p: { taskId: S.RAND }, b: { done: true } }],
      twin: async (m) => must(LIFE.setTaskDone(cA, oV, m.p!.taskId!, true)),
      rows: async (m) => { const r = await row("hrOnboardingTask", m.p!.taskId!); return { ...strip(r, ["doneAt"]), done: !!r.doneAt }; }, alts: async () => ({ done: false }),
    },
  };
  const pathOf = (o: Any, m: M) => o.path.replace(/\{(\w+)\}/g, (_: string, k: string) => m.p?.[k] ?? "");

  for (const id of IDS) {
    const o = op(id) as Any;
    const c = cases[id]!;
    const K = await key(id, FULL);
    const [M1, M2] = c.explicit ? [W.mgrK, W.mgrK2] : [W.mgr, W.mgr2];
    const args = (m: M) => ({ ...(m.p ?? {}), ...(m.b ?? {}) });
    // rest — a tool-only op (ORACLE-EDIT HRAPI-5-FIX): the key is refused, its proposal confirmed by the owner writes what the screen writes
    if (o.hr.channel === "tool") {
      const m = await c.make(U.owner, u1);
      const t = await c.make(U.owner, u1);
      await c.twin(t);
      const s0 = await snap();
      const r = await rest(o.method, pathOf(o, m), K, m.b ?? {});
      const p = await tool(K, o.tool.name, args(m));
      const s1 = await snap();
      const yes = await confirm(U.owner, p.proposalId ?? "");
      const [mine, screen, s2] = [await c.rows(m), await c.rows(t), await snap()];
      const again = await confirm(U.owner, p.proposalId ?? "");
      ck(`${id}.rest`, { refused: r.code === "403:human_confirmation_required", hint: r.hint.includes(o.tool.name), nothing: s0 === s1, yes: yes.ok && s2 !== s1, same: canon(mine) === canon(screen), once: !again.ok && (await snap()) === s2 }, `${r.code} ${JSON.stringify([p, yes, again]).slice(0, 300)} | ${canon(mine).slice(0, 500)} | ${canon(screen).slice(0, 500)}`);
    } else {
      const m = await c.make(U.owner, u1);
      const t = await c.make(U.owner, u1);
      await c.twin(t);
      const idem = `same-${id}-${tag}`;
      const r = await rest(o.method, pathOf(o, m), K, m.b ?? {}, idem);
      const [mine, screen, s1] = [await c.rows(m, r), await c.rows(t), await snap()];
      const again = await rest(o.method, pathOf(o, m), K, m.b ?? {}, idem);
      ck(`${id}.rest`, { ok: r.st === 200, same: canon(mine) === canon(screen), wrote: canon(mine).length > 10, replay: again.st === 200 && canon(again.data) === canon(r.data), once: (await snap()) === s1, audit: (await P.auditLog.count({ where: { tenantId: TA, action: `hr.api.${id}`, targetId: { not: null } } })) >= 1 }, `${r.code} ${r.err?.message_th ?? ""} | ${canon(mine).slice(0, 700)} | ${canon(screen).slice(0, 700)}`);
    }
    // deny
    {
      const m = await c.make(U.owner, u1);
      const f = await c.foreign();
      const s0 = await snap();
      const no = await rest(o.method, pathOf(o, m), KR, m.b ?? {});
      const out: Any[] = [];
      const viaTool = o.hr.channel === "tool";
      for (const x of f) out.push(viaTool ? { code: "tool", hint: "", err: await tool(K, o.tool.name, args(x)) } : await rest(o.method, pathOf(o, x), K, x.b ?? {}));
      ck(`${id}.deny`, { scope: no.code === "403:scope_missing", nf: out.every((x) => (viaTool ? isErr(x.err) : x.code === "404:not_found")), bytes: new Set(out.map((x) => canon(x.err))).size === 1, none: (await snap()) === s0 }, `${no.code} ${out.map((x) => `${x.code} ${x.hint}`).join()}`);
    }
    // tool: propose → no right / no branch → right again → replay (real refusals: the proposer's own card after losing the right, and a shared room for the other manager)
    {
      const m = await c.make(W.clerk, u1);
      const far = await c.make(M1, u1);
      const s0 = await snap();
      const a = await tool(W.clerk, o.tool.name, args(m));
      // ORACLE-EDIT (HRAPI-24-FIX): private ops cannot be proposed in a shared room any more — propose in the own chat, then let the other manager see the card ◂
      const shared = await room(M1, [M2, U.owner]);
      const b = await tool(M1, o.tool.name, args(far), o.hr.private === true ? undefined : shared);
      if (o.hr.private === true) await P.aiProposal.updateMany({ where: { id: b.proposalId ?? "" }, data: { conversationId: shared } });
      await setPerms(W.clerk, {});
      const n1 = await confirm(W.clerk, a.proposalId ?? "");
      await setPerms(W.clerk, W.clerk.permissions);
      const n2 = await confirm(M2, b.proposalId ?? ""); // manager of branch 2: other branch, or not a party to the request
      const [pa, pb, s1] = [await prop(a.proposalId ?? ""), await prop(b.proposalId ?? ""), await snap()];
      const why = [/ยังไม่มีสิทธิ์ทำรายการนี้/.test(n1.note), await refusedCode(b.proposalId)]; // rights: the proposal table refuses before the bridge · branch / party: the bridge (audit code SCOPE)
      const yes = await confirm(W.clerk, a.proposalId ?? "");
      const s2 = await snap();
      const again = await confirm(W.clerk, a.proposalId ?? "");
      const many = await Promise.all([1, 2, 3].map(() => confirm(W.clerk, a.proposalId ?? "")));
      const yb = await confirm(M1, b.proposalId ?? "");
      ck(`${id}.tool`, { proposed: !!a.proposalId && !!b.proposalId, refused: !n1.ok && !n2.ok, why: why.join() === "true,SCOPE", pending: pa?.status === "PENDING" && pb?.status === "PENDING", nothing: s0 === s1, yes: yes.ok && s2 !== s1, replay: !again.ok && many.every((x: Any) => !x.ok), once: (await P.auditLog.count({ where: { tenantId: TA, action: `hr.api.${id}`, actorId: W.clerk.id } })) === 1, executed: (await prop(a.proposalId ?? ""))?.status === "EXECUTED", other: yb.ok }, JSON.stringify([why, n1, n2, yes, again, yb, a, b]).slice(0, 1100));
    }
    // who
    {
      const res: string[] = [];
      for (const [name, w, unit, want] of [["owner", U.owner, u2, true], ["mgr-own", M1, u1, true], ["clerk", W.clerk, u1, true], ["mgr-other", M1, u2, false], ["clerk-other", W.clerk, u2, false], ["none", W.none, u1, false]] as const) {
        const other = c.filer && !want && name !== "none" ? U.owner : w; // "own request" ops: the refused person is not a party
        const m = await c.make(other, unit);
        const [s0, p0] = [await snap(), await nProps()];
        const r = await tool(w, o.tool.name, args(m));
        const good = want ? !!r.proposalId : isErr(r) && (await nProps()) === p0;
        if (!good || (await snap()) !== s0) res.push(`${name}:${JSON.stringify(r).slice(0, 160)}`);
      }
      ck(`${id}.who`, { all: res.length === 0 }, res.join(" | "));
    }
    // card
    {
      const m = await c.make(U.owner, u1);
      const alts = await c.alts(m);
      const named = (g: string[]) => g.length === 0;
      const g1 = await cardGaps(BR, tcOf(U.owner), o, args(m), alts);
      const g2 = await cardGaps(BR, tcOf(K), o, args(m), alts);
      ck(`${id}.card`, { person: named(g1), key: named(g2) }, [...g1, ...g2].join(" | ").slice(0, 600));
    }
  }

  const K = await key("extra", FULL);
  const K2 = await key("extra2", FULL);
  const hint = (r: Any, code: string) => r.hint.includes(`code=${code}`);
  // ── R1 ──
  {
    const e = await emp();
    const old = await entry(e, yest());
    const day = addDay(monday, 20);
    await entry(e, day);
    const s0 = await snap();
    const c = (b: Any) => rest("POST", "/roster/entries", K, { employeeId: e, date: day, shiftId: sh1, ...b });
    const r = { past: await c({ date: yest() }), dup: await c({}), off: await c({ shiftId: shOff }), other: await c({ shiftId: shU2 }), half: await c({ shiftId: sh2, startMin: 500 }), note: await c({ shiftId: sh2, note: "x" }), days: await rest("POST", "/roster/generate", K, { from: day, to: addDay(day, 31) }), week: await rest("POST", "/roster/copy-week", K, { fromWeek: day, toWeek: day }), pastWeek: await rest("POST", "/roster/copy-week", K, { fromWeek: day, toWeek: addDay(monday, -14) }), pastDel: await rest("DELETE", `/roster/entries/${old}`, K), empty: await rest("PATCH", `/roster/entries/${old}`, K, {}) };
    const t = [await tool(U.owner, "hr_roster_entries_create", { employeeId: e, date: yest(), shiftId: sh1 }), await tool(U.owner, "hr_roster_entries_delete", { entryId: old })];
    ck("R1", { past: r.past.code === "422:unprocessable" && hint(r.past, "PAST"), dup: r.dup.code === "409:state_conflict" && hint(r.dup, "DUPLICATE"), off: hint(r.off, "SHIFT_ARCHIVED"), other: hint(r.other, "SHIFT_OTHER_BRANCH"), half: r.half.code === "422:validation", note: r.note.code === "422:validation", days: r.days.code === "422:validation", week: r.week.code === "422:validation", pastWeek: hint(r.pastWeek, "PAST"), pastDel: hint(r.pastDel, "PAST"), empty: r.empty.code === "422:validation", tool: t.every((x) => isErr(x) && /ย้อนหลัง/.test(x.error)), none: (await snap()) === s0 }, JSON.stringify([Object.entries(r).map(([k, x]) => `${k} ${x.code} ${x.hint}`), t]).slice(0, 900));
  }
  // ── R2 ──
  {
    const [x, y] = [await emp(u1, { linkedUserId: W.clerk.id }), await emp(u1, { linkedUserId: W.none.id })];
    const mkSwap = async (day: string) => { const id = await entry(x, day, { pub: true }); const r = await SW.requestSwap(cA, vOf(W.clerk), { fromEntryId: id, targetEmployeeId: y }); if (!r.ok) throw new Error(`swap ${r.reason}`); return { id, swap: r.id as string }; };
    const [a, b] = [await mkSwap(addDay(monday, 22)), await mkSwap(addDay(monday, 23))];
    const ev = () => P.outboxEvent.count({ where: { tenantId: TA, type: "hr.roster.published" } });
    const notes = () => P.appNotification.count({ where: { tenantId: TA } });
    const [e0, n0] = [await ev(), await notes()];
    const p = await tool(U.owner, "hr_roster_entries_delete", { entryId: b.id });
    // ORACLE-EDIT (HRAPI-24-FIX · B1): the published move goes through a person ◂
    const mp = await tool(U.owner, "hr_roster_entries_update", { entryId: a.id, date: addDay(monday, 24) });
    const mv = await confirm(U.owner, mp.proposalId);
    const ok = await confirm(U.owner, p.proposalId);
    const [ra, rb, sa, sb] = [await row("hrRosterEntry", a.id), await row("hrRosterEntry", b.id), await row("hrShiftSwapRequest", a.swap), await row("hrShiftSwapRequest", b.swap)];
    ck("R2", { move: mv.ok && ra.published === false && ra.publishedAt !== null, swap: sa?.status === "CANCELLED" && (!sb || sb.status === "CANCELLED"), del: ok.ok && rb === null, card: /1 คำขอ จะถูกยกเลิก/.test(p.summary) && /ประกาศแล้ว/.test(p.summary), quiet: (await ev()) === e0 && (await notes()) === n0 }, JSON.stringify([mv, p, ok, sa?.status, sb?.status]).slice(0, 700));
    await P.hrEmployee.updateMany({ where: { id: { in: [x, y] } }, data: { linkedUserId: null } });
  }
  // ── R3 ──
  {
    const e = await emp();
    const id = await entry(e, addDay(monday, 25));
    const p = await tool(U.owner, "hr_roster_entries_update", { entryId: id, date: addDay(monday, 26) });
    await P.hrRosterEntry.update({ where: { id }, data: { shiftId: sh2, startMin: 780, endMin: 1260 } });
    const r = await confirm(U.owner, p.proposalId);
    const kept = await row("hrRosterEntry", id);
    const long = await rest("POST", "/roster/entries", K, { employeeId: e, date: addDay(monday, 27), shiftId: shLong });
    const q = await tool(U.owner, "hr_roster_entries_create", { employeeId: await emp(), date: addDay(monday, 27), shiftId: shLong });
    const rq = await confirm(U.owner, q.proposalId);
    ck("R3", { stale: !r.ok && (await prop(p.proposalId)).status === "FAILED" && kept.date.toISOString().startsWith(addDay(monday, 25)), warn: long.st === 200 && long.data.warnings.some((w: Any) => w.rule === "MAX_DAY" && w.employeeId === e), told: rq.ok && /เตือน/.test(rq.note) && /ยังไม่ประกาศ/.test(rq.note) }, JSON.stringify([r, long.data ?? long.err, rq]).slice(0, 600));
  }
  // ── R4 ──
  {
    const [g, a, b] = [nextWeek(), nextWeek(), nextWeek()];
    const p = await tool(W.mgr, "hr_roster_generate", { from: g, to: addDay(g, 6) });
    const r1 = await confirm(W.mgr, p.proposalId);
    const [e1, e2] = [await emp(u1), await emp(u2)];
    await entry(e1, a);
    await entry(e2, a, { u: u2, sh: shU2 });
    const q = await tool(W.mgr, "hr_roster_copy_week", { fromWeek: a, toWeek: b });
    const r2 = await confirm(W.mgr, q.proposalId);
    const units = async (w: string) => [...new Set(((await P.hrRosterEntry.findMany({ where: { tenantId: TA, date: { gte: dbDate(w), lte: dbDate(addDay(w, 6)) } } })) as Any[]).map((x) => x.unitId))];
    const [ug, ub] = [await units(g), await units(b)];
    ck("R4", { ok: r1.ok && r2.ok, gen: canon(ug) === canon([u1]), copy: canon(ub) === canon([u1]) }, JSON.stringify([r1, r2, ug.length, ub.length]));
  }
  // ── C1 C2 ──
  {
    const e = await emp();
    const [pin, pout] = [await punch(e, "IN", `${yest(3)}T09:00`), await punch(e, "OUT", `${yest(3)}T17:00`)];
    const live = async () => ((await P.hrAttendance.findMany({ where: { employeeId: e }, orderBy: { at: "asc" } })) as Any[]).map((x) => `${x.kind}${new Date(x.at.getTime() + 7 * 3_600_000).toISOString().slice(11, 16)}${x.voidedAt ? "x" : ""}`).join();
    const viaKey = async (b: Any) => {
      const x = { employeeId: e, requestNote: "ทดสอบแก้เวลา", ...b };
      const [l0, direct, prop1] = [await live(), await rest("POST", "/corrections", K, x), await tool(K, "hr_corrections_create", x)];
      const still = (await live()) === l0 && (await P.hrTimeCorrection.count({ where: { employeeId: e, status: { not: "PENDING" } } }));
      return { direct: direct.code, still, id: prop1.proposalId as string, err: prop1.error };
    };
    const c1 = await viaKey({ action: "CHANGE", attendanceId: pin, at: `${yest(3)}T08:30` });
    const c1b = await viaKey({ action: "CHANGE", attendanceId: pin, at: `${yest(3)}T08:40` }); // confirmed after the first one: the punch it was about is gone
    const y1 = await confirm(U.owner, c1.id);
    const l1 = await live();
    const y1b = await confirm(U.owner, c1b.id);
    const l1b = await live();
    const c2 = await viaKey({ action: "VOID", attendanceId: pout });
    const y2 = await confirm(U.owner, c2.id);
    const l2 = await live();
    const keyDone = ((await P.hrTimeCorrection.findMany({ where: { employeeId: e } })) as Any[]).map((x) => x.status).join();
    const p = await tool(W.mgr, "hr_corrections_create", { employeeId: e, action: "ADD", kind: "OUT", at: `${yest(3)}T17:30`, requestNote: "ลืมออก" });
    const r = await confirm(W.mgr, p.proposalId);
    const pend = (await P.hrTimeCorrection.findMany({ where: { employeeId: e, status: "PENDING" } })) as Any[];
    ck("C1", { direct: [c1, c1b, c2].every((x) => x.direct === "403:human_confirmation_required" && x.still !== false && !!x.id), change: y1.ok && /มีผลทันที/.test(y1.note) && l1 === "IN08:30,IN09:00x,OUT17:00", stale: !y1b.ok && l1b === l1 && (await prop(c1b.id)).status === "FAILED", void: y2.ok && l2 === "IN08:30,IN09:00x,OUT17:00x", both: keyDone === "APPROVED,APPROVED", mgr: r.ok && /รออนุมัติ/.test(r.note) && pend.length === 1 && pend[0].requestedByUserId === W.mgr.id && (await live()) === l2, card: /แก้เวลาทันที/.test(p.summary) }, JSON.stringify([c1, y1, l1, c1b, y1b, c2, y2, l2, keyDone, r]).slice(0, 900));
    const f = await emp();
    const old = await punch(f, "IN", `${yest(40)}T09:00`);
    const paidDay = `${addDay(`${today.slice(0, 7)}-01`, -1)}`; // last day of the previous month
    await P.hrPayrollRun.create({ data: { tenantId: TA, systemId: sA, periodKey: paidDay.slice(0, 7), payDate: new Date(), status: "APPROVED" } });
    const s0 = await snap();
    /** refused while proposing, or by the service when the owner confirms: the reason, never a write */
    const post = async (b: Any) => {
      const p2 = await tool(K2, "hr_corrections_create", { employeeId: f, action: "ADD", kind: "IN", at: `${yest()}T09:00`, requestNote: "ทดสอบ", ...b });
      if (isErr(p2)) return { at: "propose", th: String(p2.error) };
      const c2 = await confirm(U.owner, p2.proposalId ?? "");
      return { at: c2.ok ? "WRITTEN" : "confirm", th: String(c2.note), st: (await prop(p2.proposalId ?? ""))?.status };
    };
    const TX = ((await import("@/lib/modules/hr/correction-rules")) as Any).CORRECTION_TEXT;
    const v = { paid: await post({ at: `${paidDay}T09:00` }), future: await post({ at: `${addDay(today, 1)}T09:00` }), order: await post({ kind: "OUT" }), noKind: await post({ kind: undefined }), extra: await post({ attendanceId: old }), short: await post({ requestNote: "ก" }), foreign: await post({ action: "VOID", kind: undefined, at: undefined, attendanceId: pin }), bad: await post({ at: "2026-02-31T09:00" }), tooOld: await post({ action: "VOID", kind: undefined, at: undefined, attendanceId: old }) } as Record<string, Any>;
    const within = Date.parse(paidDay) >= Date.parse(yest(35)); // the previous month's last day is always inside 35 days
    const said = (x: Any, t: string) => x.at === "confirm" && x.st === "FAILED" && x.th.includes(t);
    ck("C2", { paid: within && (said(v.paid, TX.period) || said(v.paid, TX.paid)), future: said(v.future, TX.future), order: said(v.order, TX.order), shape: [v.noKind, v.extra, v.short, v.bad, v.foreign].every((x) => x.at === "propose"), old: v.tooOld.at !== "WRITTEN", none: (await snap()) === s0 }, JSON.stringify(Object.entries(v).map(([k, x]) => `${k} ${x.at} ${x.th}`)));
  }
  // ── O1 ──
  {
    const e = await emp();
    await pay(e);
    const day = addDay(monday, 7);
    const post = (b: Any) => rest("POST", "/ot-requests", K2, { employeeId: e, date: day, start: "06:00", end: "20:00", ...b });
    for (const k of [0, 1]) await post({ date: addDay(day, k) });
    const w = await post({ date: addDay(day, 2) });
    const bare = await emp();
    const gone = await emp(u1, { endDate: yest(10) });
    await pay(gone);
    await setPerms(W.clerk, { "hr.employee.create": true });
    const noKey = await tool(W.clerk, "hr_ot_requests_create", { employeeId: e, date: addDay(day, 4), start: "18:00", end: "19:00" });
    await setPerms(W.clerk, W.clerk.permissions);
    const s0 = await snap();
    const v = { overlap: await post({ start: "10:00", end: "11:00" }), late: await post({ date: yest(20) }), rate: await post({ employeeId: bare }), out: await post({ employeeId: gone }), short: await post({ start: "21:00", end: "21:05" }) };
    ck("O1", { key: isErr(noKey) && /สิทธิ์/.test(noKey.error), warn: w.st === 200 && w.data.warnWeek === true && w.data.status === "PENDING", overlap: v.overlap.code === "409:state_conflict" && hint(v.overlap, "OVERLAP"), late: hint(v.late, "LATE"), rate: hint(v.rate, "NOT_ELIGIBLE") /* ORACLE-EDIT (HRAPI-24-FIX · NOTE 7): no pay fact to a key without a pay scope ◂ */, out: hint(v.out, "OUT_OF_EMPLOYMENT"), short: hint(v.short, "TOO_SHORT"), none: (await snap()) === s0 }, JSON.stringify([w.data ?? w.err, ...Object.entries(v).map(([k, x]) => `${k} ${x.code} ${x.hint}`)]).slice(0, 700));
  }
  // ── D1 D2 ──
  {
    const bad: string[] = [];
    const list = [["corr", "corrections", "correctionId", "hr_corrections_cancel", "hrTimeCorrection"], ["ot", "ot-requests", "otRequestId", "hr_ot_requests_cancel", "hrOtRequest"], ["leave", "leaves", "leaveId", "hr_leaves_cancel", "hrLeave"]] as const;
    for (const [kind, path, param, name, table] of list) {
      for (const status of ["APPROVED", "REJECTED", "CANCELLED"]) {
        const id = await cancelFixture(kind, U.owner, u1, { status, decidedById: W.mgr.id });
        const r = await rest("POST", `/${path}/${id}/cancel`, K2);
        const t = await tool(U.owner, name, { [param]: id });
        if (r.code !== "409:state_conflict" || !hint(r, "ALREADY_DECIDED") || !isErr(t) || (await row(table, id)).status !== status) bad.push(`${kind} ${status} ${r.code} ${r.hint} ${JSON.stringify(t).slice(0, 80)}`);
      }
      const id = await cancelFixture(kind, U.owner);
      const p = await tool(U.owner, name, { [param]: id });
      await P[table].update({ where: { id }, data: { status: "REJECTED", ...(kind === "leave" ? { decidedById: W.mgr.id } : {}) } });
      const c = await confirm(U.owner, p.proposalId);
      if (c.ok || (await prop(p.proposalId)).status !== "FAILED" || (await row(table, id)).status !== "REJECTED") bad.push(`${kind} raced ${JSON.stringify(c)}`);
    }
    ck("D1", { all: bad.length === 0 }, bad.join(" | "));
    const day = addDay(today, 60);
    const linked = await rest("POST", "/leaves", K2, { employeeId: E.eS, policyId: polP, fromDate: day, toDate: day });
    const lc = await rest("POST", `/leaves/${linked.data?.id}/cancel`, K2);
    const lt = await tool(U.owner, "hr_leaves_cancel", { leaveId: linked.data?.id });
    const f = await rest("POST", "/leaves", K2, { employeeId: E.e2, policyId: polP, fromDate: day, toDate: day });
    const lid = f.data?.id as string;
    const reqs0 = await P.approvalRequest.count({ where: { entityType: "HrLeave", entityId: lid, status: "PENDING" } });
    const c = await rest("POST", `/leaves/${lid}/cancel`, K2);
    const reqs = (await P.approvalRequest.findMany({ where: { entityType: "HrLeave", entityId: lid } })) as Any[];
    ck("D2", { linked: linked.st === 200 && lc.code === "403:forbidden" && isErr(lt) && (await row("hrLeave", linked.data.id)).status === "PENDING", filed: f.st === 200 && reqs0 === 1, done: c.st === 200 && c.data.status === "CANCELLED", rows: (await row("hrLeave", lid))?.status === "CANCELLED" && reqs.length === 1 && reqs[0].status === "CANCELLED" }, JSON.stringify([f.data ?? f.err, c.data ?? c.err, reqs.map((x) => x.status)]));
  }
  // ── E1 ──
  {
    const own = await task(E.eOwn);
    const work = await emp();
    const loan = await emp(u2);
    await P.hrEmployeeUnit.create({ data: { tenantId: TA, systemId: sA, employeeId: loan, unitId: u1, fromDate: dbDate(yest(5)) } });
    const lt = await task(loan);
    const start = (e: string, kind = "ONBOARDING") => rest("POST", `/employees/${e}/checklists`, K2, { kind });
    const st = { own: await start(E.eOwn), off: await start(work, "OFFBOARDING"), on: await start(work), again: await start(work) };
    const who = { mgr: await tool(W.mgr, "hr_checklists_start", { employeeId: work, kind: "ONBOARDING" }), loanStart: await tool(W.mgrK, "hr_checklists_start", { employeeId: loan, kind: "ONBOARDING" }), loanTick: await tool(W.mgr, "hr_checklist_tasks_update", { taskId: lt, done: true }) };
    const t = await task(await emp());
    const r = await rest("PATCH", `/checklist-tasks/${own}`, K2, { done: true });
    const rt = await tool(U.owner, "hr_checklist_tasks_update", { taskId: own, done: true });
    const a = await rest("PATCH", `/checklist-tasks/${t}`, K2, { done: true });
    const r1 = await row("hrOnboardingTask", t);
    const b = await rest("PATCH", `/checklist-tasks/${t}`, K2, { done: false });
    const r2 = await row("hrOnboardingTask", t);
    ck("E1", { startOwn: st.own.code === "403:forbidden", working: hint(st.off, "STILL_EMPLOYED"), started: st.on.st === 200 && st.on.data.created > 0 && st.again.st === 200 && st.again.data.created === 0, mgr: isErr(who.mgr), loan: isErr(who.loanStart) && !!who.loanTick.proposalId, own: r.code === "403:forbidden" && isErr(rt) && (await row("hrOnboardingTask", own)).doneAt === null, on: a.st === 200 && !!r1.doneAt && r1.doneById === U.owner.id, off: b.st === 200 && r2.doneAt === null && r2.doneById === null }, JSON.stringify([r.code, rt, a.code, b.code, st.own.code, st.off.hint, st.on.data, st.again.data, who]).slice(0, 700));
  }
  // ── M1 F1 ──
  {
    let id = 0;
    const mcp = async (k: Any, method: string, params: Any) => { const s = await (await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }))).text(); if (method !== "tools/list") OUT.push(s); return J(s).result; };
    const names = async (k: Any) => { const out: string[] = []; let cursor: string | undefined; do { const r = await mcp(k, "tools/list", cursor ? { cursor } : {}); out.push(...(r?.tools ?? []).map((t: Any) => t.name)); cursor = r?.nextCursor; } while (cursor); return out; };
    const mine = IDS.map((x) => op(x).tool.name);
    const [full, read] = [await names(K), await names(KR)];
    const e = await emp();
    const s0 = await snap();
    const a = await mcp(K, "tools/call", { name: "hr_roster_entries_create", arguments: { employeeId: e, date: addDay(monday, 28), shiftId: sh1 } });
    const s1 = await snap();
    const pid = a?.structuredContent?.proposalId;
    const c = await confirm(U.owner, pid ?? "");
    const made = (await P.hrRosterEntry.findMany({ where: { employeeId: e } })) as Any[];
    ck("M1", { listed: mine.every((x) => full.includes(x)), hidden: !mine.some((x) => read.includes(x)), pending: !!pid && s0 === s1, ok: c.ok && made.length === 1 && made[0].createdById === U.owner.id && made[0].published === false }, JSON.stringify([mine.filter((x) => !full.includes(x)), a, c]).slice(0, 700));
    const secret = `ผ่าตัดไส้ติ่ง${tag}`;
    const day = `${yest()}T09:05`;
    const [e1, e2, e3] = [await emp(), await emp(), await emp()];
    await pay(e2);
    const own = await tool(U.owner, "hr_corrections_create", { employeeId: e1, action: "ADD", kind: "IN", at: day, requestNote: secret });
    const oc = await confirm(U.owner, own.proposalId ?? "");
    const x = [await rest("POST", "/ot-requests", K2, { employeeId: e2, date: addDay(today, 2), start: "18:00", end: "20:00", requestNote: secret })];
    const viaKey = await mcp(K2, "tools/call", { name: "hr_corrections_create", arguments: { employeeId: e3, action: "ADD", kind: "IN", at: day, requestNote: secret } });
    const kp = viaKey?.structuredContent?.proposalId;
    const kc = await confirm(U.owner, kp ?? "");
    const stored = [...((await P.hrTimeCorrection.findMany({ where: { reason: secret } })) as Any[]), ...((await P.hrOtRequest.findMany({ where: { reason: secret } })) as Any[])];
    const has = (v: unknown) => JSON.stringify(v).includes(secret);
    const logs = { audit: await P.auditLog.findMany({ where: { tenantId: TA } }), act: await P.aiActionLog.findMany({ where: { tenantId: TA } }), mcp: await P.mcpCallLog.findMany({ where: { tenantId: TA } }), card: [(await prop(kp ?? ""))?.summary] } as Record<string, Any[]>;
    const keys = new Set(OUT.flatMap((s) => { const j = J(s); return [...deepKeys(j.data), ...deepKeys(j.error === undefined ? j : null)]; }));
    ck("F1", { sent: x.every((r) => r.st === 200) && oc.ok && kc.ok && stored.length === 3, answers: OUT.filter((s) => s.includes(secret)).every((s) => s.includes(own.proposalId)) && !JSON.stringify(viaKey).includes(secret) /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): only the person who typed it reads it back, on their own card */, audit: logs.audit!.length > 0 && !has(logs.audit), act: !has(logs.act), mcp: logs.mcp!.length > 0 && !has(logs.mcp), card: String(logs.card![0]).includes(`«${secret}»`) /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): the person who confirms reads what is saved */, keys: ![...keys].some((k) => FORBIDDEN.test(k)), secrets: !OUT.some((s) => Object.values(S.SEC as Record<string, string>).some((v) => s.includes(v))) }, `${x.map((r) => `${r.code} ${r.err?.message_th ?? ""}`).join()} ${kc.note} ${stored.length} ${[...keys].filter((k) => FORBIDDEN.test(k)).join()}`);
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
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
