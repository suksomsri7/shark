// QC — HR V2 · ticket LEAVE-CAP (VIS-5e-FIX hunt F2 · owner ruling 8 Dec 2026, replaces the 7 Dec "end of the next leave year" cap) · notes ledger/wo-notes/hr-LEAVE-CAP-oracle.md (pass 2)
// ⚠️ Oracle under change control — builder: ask for an ORACLE-EDIT (check id · exact hunk · reason), never edit. Tenant qc-hr-leavecap-* · --list
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-leave-cap.mts
// Rule: a leave's START day may not be later than the same calendar day TEN YEARS after today (Asia/Bangkok); that day itself is allowed (29 Feb + 10 y ⇒ 28 Feb) ⇒ refusal TIME_RULE_TEXT.badDay.
//   No lower bound. The leave-year month (yearStartMonth) plays no part.
//   Contract judged here (leave-rules.ts, pure, clock injected): leaveStartAllowed(now: Date, from: string | Date): boolean
// Dates: pure vectors inject `now` · live vectors are fixed days whose result is the same on any real day from 2026-01-01 to 2088 (accepted = 2027-01 / 2031-03 — inside today+10y now, past days later,
//   and past days stay allowed · refused = 2099 / 2569 / 2574 — later than today+10y until 2089) ·
//   group W moves the clock of THIS process (Date only — mechanism of qc-hr-vis-5b.mts:17) around the calls, to judge the wiring of "today" (Bangkok, not UTC) at the ten-year boundary.
import { sweepTenants, sweepResidue } from "./qc-hr-h4.3-lib.mjs";
import { type Any, type Base, rd, errText, canon, stripComments, makeRegistry, failedKeys, srcFiles, fileAt, qc4Env, makeFixtures, tagOf, loadOpt, dk } from "./qc-hr-lib.mjs";
import { inScope, callAct } from "./qc-hr-leave-3-lib.mjs";

const SUITE = "qc-hr-leave-cap", PREFIX = "qc-hr-leavecap-";
const ARGV = process.argv.slice(2);
const FORCE = process.env.QC_FORCE === "1" || ARGV.includes("--force-run");
const BASE = process.env.QC_LEAVECAP_BASE || "bbf9becd17459811ea181ae1c328d92c12403ea9"; // session/hr when the ticket was cut (wording freeze S2)
const H = "src/lib/modules/hr/";
const BAD = "วันที่ไม่ถูกต้อง";
const SEV: Record<string, "CRITICAL" | "MAJOR" | "MINOR"> = { C: "CRITICAL", M: "MAJOR", m: "MINOR" };
const CHECKS = `
S1|static|C|G|[control] the refusal sentence exists today: TIME_RULE_TEXT.badDay = requestMsg.badDay (th) = «วันที่ไม่ถูกต้อง» · en present
S2|static|M|G|[scope] no new wording: LEAVE_TEXT · TIME_RULE_TEXT · hr.leave.requestMsg (th + en) identical to the base
S3|static|C|G|[control] entry-point inventory: 1 HrLeave writer (service.ts requestLeave) · callers = actions.ts · self.ts · api/ops/leave.ts · planLeaveRequest called by service.ts only · no raw INSERT
V1|pure|C|R|today 8 Dec 2026: 2036-12-08 allowed (today + 10 years, the day itself) · 2036-12-09 refused · the leave-year turn is no boundary (2028-01-01 · 2028-04-01 allowed)
V2|pure|C|R|refused: 2569-03-03 · 2574-03-03 · 2099-01-05 · 9999-12-31 · 2037-01-01
V3|pure|C|R|allowed: today · a day next month · a 2031 day · any past day (no lower bound)
V4|pure|C|R|Bangkok day turn: 8 Dec 23:59:59.999 +07 ⇒ last day 2036-12-08 · 9 Dec 00:00 +07 (still 8 Dec UTC) ⇒ last day 2036-12-09 · year turn 1 Jan 00:00 +07 ⇒ 2037-01-01
V5|pure|C|R|calendar: today 29 Feb 2028 ⇒ last allowed 2038-02-28 (2038-03-01 refused) · 28 Feb / 1 Mar 2028 · today 28 Feb 2026 ⇒ 2036-02-28 allowed, 2036-02-29 refused · 31 Dec
V6|pure|M|R|inputs: from as a @db.Date value = same answer · not a real day ⇒ throws «วันที่ไม่ถูกต้อง» · invalid now ⇒ never allowed
V7|pure|M|G|[control] leave-rules.ts reads no clock (no argument-less Date · Date.now) · imports only ./time-rules (or the date helper @/lib/ui/date)
C1|control|C|G|requestLeaveAction · staff own 2027-01-11 ⇒ { ok: true } · PENDING + request + submitted (rows as before)
C2|control|C|G|requestLeaveAction · manager on behalf 2027-01-12 ⇒ PENDING · filedById manager
C3|control|C|G|requestLeaveAction · OWNER own 2027-01-13 ⇒ APPROVED · USE in the ledger · hr.leave.decided · audit owner_auto
C4|control|M|G|selfRequestLeaveAction · staff 2027-01-14 PENDING · OWNER 2027-01-15 APPROVED
C5|control|M|G|requestLeave direct 2027-01-18 · system without a leave type 2027-01-19 · past day 2021-03-01 · 2031-03-03 · ysm-4 type 2031-04-01 ⇒ accepted
C6|control|M|G|REST POST /leaves 2027-01-20 ⇒ 2xx { id, status PENDING }
L1|live|C|R|requestLeaveAction · staff own · 2569 / 2574 / 2099 ⇒ { ok:false, code:"badDay", reason } · nothing written
L2|live|C|R|requestLeaveAction · manager on behalf · same ⇒ badDay · nothing written
L3|live|C|R|requestLeaveAction · OWNER own · same ⇒ badDay · no APPROVED leave · no ledger row · no audit
L4|live|C|R|selfRequestLeaveAction · staff + OWNER ⇒ { ok:false, reason } · nothing written
L5|live|C|R|requestLeave direct (staff · OWNER · legacy caller · ysm-4 type · system without a leave type) ⇒ HrLeaveRequestError «วันที่ไม่ถูกต้อง» · nothing written
L6|live|C|R|REST POST /leaves 2099 ⇒ the envelope of an existing requestLeave refusal (422) with this sentence · nothing written
O1|order|M|G|[control] earlier refusals still win on a far day: leaveRange · leaveTooLong · policyNf · employeeEnded · noPermission
O2|order|M|R|far start that also crosses a leave year (2099-12-31..2100-01-01) ⇒ badDay, not crossYear (the cap sits ahead of crossYear)
O3|order|M|R|far start of an employee with an end date ⇒ badDay, not outOfEmployment (the cap sits ahead of outOfEmployment)
O4|order|M|G|[control] inside the window nothing moves: crossYear 2026-12-31..2027-01-01 and 2031-12-31..2032-01-01 · outOfEmployment (after end 2027 / 2031 · before start 1999) · 2027-02-30 / 0099 ⇒ badDay
W0|clock|M|G|[control] the moved clock is read by this process and restored
W1|clock|C|R|today read in Bangkok: clock 1 Jan 2031 00:30 +07 (31 Dec 2030 UTC) ⇒ 2041-01-01 filed (today + 10 years) · 2041-01-02 refused
W2|clock|C|R|both sides of a Bangkok midnight: clock 14 Jun 2031 23:59 +07 ⇒ 2041-06-14 filed · 2041-06-15 refused · clock 15 Jun 2031 00:30 +07 (14 Jun UTC) ⇒ 2041-06-15 filed · 2041-06-16 refused · ysm-4 type: same days
Z1|house|C|G|no residue
`.trim().split("\n").map((l) => {
 const [id, g, sv, b, t] = l.split("|");
 return [`LEAVE-CAP-${id}`, g, SEV[sv], (b === "R" ? "RED" : "GREEN") as Base, t] as const;
});
const { chk, printList, finish } = makeRegistry(SUITE, "LEAVE-CAP-", CHECKS);
if (ARGV.includes("--list")) { printList(); process.exit(0); }
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "title", `${failedKeys(r)}${extra ? ` ${extra}` : ""}`);
const L = (xs: string[], n = 6) => (xs.length ? xs.slice(0, n).join(" ; ") + (xs.length > n ? ` (+${xs.length - n})` : "") : "ok");

// ═════════════════════════ static ═════════════════════════
const blockOf = (src: string | null, name: string) => new RegExp(`export const ${name} = \\{[\\s\\S]*?\\n\\} as const;`).exec(src ?? "")?.[0] ?? `∅${name}`;
const msgOf = (src: string | null) => { try { return canon(JSON.parse(src ?? "{}")?.hr?.leave?.requestMsg ?? null); } catch { return "∅json"; } };
{
 const th = JSON.parse(rd("src/messages/th/common.json") || "{}")?.hr?.leave?.requestMsg ?? {}, en = JSON.parse(rd("src/messages/en/common.json") || "{}")?.hr?.leave?.requestMsg ?? {};
 const inRules = /\n\s*badDay: "([^"\n]*)"/.exec(rd(`${H}time-rules.ts`))?.[1] ?? "∅";
 ck("S1", { rules: inRules === BAD, th: th.badDay === BAD, en: typeof en.badDay === "string" && en.badDay.length > 0, oneCode: Object.entries(th).filter(([, t]) => t === BAD).length === 1 }, `rules=«${inRules}» th=«${th.badDay}»`);
 const diff: string[] = [];
 for (const [f, n] of [[`${H}leave-rules.ts`, "LEAVE_TEXT"], [`${H}time-rules.ts`, "TIME_RULE_TEXT"]] as const) if (blockOf(rd(f), n) !== blockOf(fileAt(BASE, f), n) || blockOf(rd(f), n).startsWith("∅")) diff.push(n);
 for (const lc of ["th", "en"]) if (msgOf(rd(`src/messages/${lc}/common.json`)) !== msgOf(fileAt(BASE, `src/messages/${lc}/common.json`))) diff.push(`requestMsg.${lc}`);
 chk("S2", !diff.length, `identical to ${BASE.slice(0, 9)}`, L(diff));
 const files = srcFiles("src").map((f) => [f, stripComments(rd(f))] as const);
 const hit = (re: RegExp) => files.filter(([, s]) => re.test(s)).map(([f]) => f.replace("src/lib/modules/hr/", "")).sort();
 const writers = hit(/\bhrLeave\s*\.\s*(create|createMany|createManyAndReturn|upsert)\b/), nWrites = (files.find(([f]) => f === `${H}service.ts`)?.[1].match(/\bhrLeave\s*\.\s*(create|createMany|createManyAndReturn|upsert)\b/g) ?? []).length;
 const callers = hit(/(?<!function )\brequestLeave\s*\(/), planners = hit(/(?<!function )\bplanLeaveRequest\s*\(/), raw = hit(/INSERT\s+INTO\s+"?HrLeave"?[\s(]/i);
 ck("S3", { writer: writers.join() === "service.ts" && nWrites === 1, callers: callers.join() === "actions.ts,api/ops/leave.ts,leave-gated.ts,self.ts" /* ORACLE-EDIT (HRAPI-INT) 22 Dec ▸ + leave-gated.ts requestLeaveAs (HRAPI-SVC): the gated wrapper of the same writer, which holds the cap ◂ */, planner: planners.join() === "api/self-actor.ts,service.ts" /* ORACLE-EDIT (HRAPI-INT-2B) 22 Dec ▸ + api/self-actor.ts leavePlan (HRAPI-10-FIX F4): the same rules asked before a card is made — the planner writes nothing, and that file writes no leave ◂ */ && !/hrLeave\w*\.(create|update|upsert|delete)/.test(rd("src/lib/modules/hr/api/self-actor.ts")), raw: !raw.length }, `writers=${writers.join()}×${nWrites} callers=${callers.join()} planners=${planners.join()} raw=${raw.join() || "-"}`);
}

// ═════════════════════════ pure vectors (clock injected) ═════════════════════════
const RULES = await loadOpt(`${H}leave-rules.ts`, "@/lib/modules/hr/leave-rules");
const fn = RULES && !RULES.__err && typeof RULES.leaveStartAllowed === "function" ? (RULES.leaveStartAllowed as (now: Date, from: string | Date) => boolean) : null;
const bkk = (s: string) => new Date(`${s}+07:00`);
type Vec = [string, string | Date, boolean];
function vectors(id: string, vs: Vec[], extra: () => string[] = () => []) {
 if (!fn) return chk(id, false, "leaveStartAllowed(now, from) exported by leave-rules.ts", `function absent (${RULES?.__err ?? "no export leaveStartAllowed"})`);
 const bad: string[] = [];
 for (const [now, from, want] of vs) {
  let got: unknown;
  try { got = fn(bkk(now), from); } catch (e) { got = `throw ${errText(e).slice(0, 40)}`; }
  if (got !== want) bad.push(`now ${now} from ${from instanceof Date ? `Date(${dk(from)})` : from}: ${String(got)}, want ${want}`);
 }
 try { bad.push(...extra()); } catch (e) { bad.push(`extra ${errText(e)}`); }
 return chk(id, !bad.length, `${vs.length} vectors`, L(bad));
}
const N0 = "2026-12-08T12:00:00";
vectors("V1", [[N0, "2036-12-08", true], [N0, "2036-12-09", false], [N0, "2036-12-10", false], [N0, "2036-12-07", true], [N0, "2027-12-31", true], [N0, "2028-01-01", true], [N0, "2028-04-01", true], [N0, "2029-01-01", true]]);
vectors("V2", [[N0, "2569-03-03", false], [N0, "2574-03-03", false], [N0, "2099-01-05", false], [N0, "9999-12-31", false], [N0, "2037-01-01", false], [N0, "2046-12-08", false]]);
vectors("V3", [[N0, "2026-12-08", true], [N0, "2027-01-15", true], [N0, "2031-03-03", true], [N0, "2031-12-31", true], [N0, "2032-02-29", true], [N0, "2026-12-07", true], [N0, "2026-01-01", true], [N0, "2020-02-29", true], [N0, "1999-12-31", true], [N0, "0100-01-01", true]]);
vectors("V4", [["2026-12-08T23:59:59.999", "2036-12-08", true], ["2026-12-08T23:59:59.999", "2036-12-09", false], ["2026-12-09T00:00:00", "2036-12-09", true], ["2026-12-09T00:00:00", "2036-12-10", false], ["2026-12-09T06:59:59", "2036-12-09", true], ["2026-12-09T06:59:59", "2036-12-10", false],
 ["2026-12-31T23:59:59.999", "2036-12-31", true], ["2026-12-31T23:59:59.999", "2037-01-01", false], ["2027-01-01T00:00:00", "2037-01-01", true], ["2027-01-01T00:00:00", "2037-01-02", false]]);
vectors("V5", [["2028-02-29T12:00:00", "2038-02-28", true], ["2028-02-29T12:00:00", "2038-03-01", false], ["2028-02-28T12:00:00", "2038-02-28", true], ["2028-02-28T12:00:00", "2038-03-01", false], ["2028-03-01T12:00:00", "2038-03-01", true], ["2028-03-01T12:00:00", "2038-03-02", false],
 ["2026-02-28T12:00:00", "2036-02-28", true], ["2026-02-28T12:00:00", "2036-02-29", false], ["2026-03-01T12:00:00", "2036-02-29", true], ["2026-03-01T12:00:00", "2036-03-01", true], ["2026-03-01T12:00:00", "2036-03-02", false],
 ["2026-12-31T12:00:00", "2036-12-31", true], ["2026-12-31T12:00:00", "2037-01-01", false], ["2030-06-15T12:00:00", "2040-06-15", true], ["2030-06-15T12:00:00", "2040-06-16", false]]);
vectors("V6", [[N0, new Date("2036-12-08T00:00:00Z"), true], [N0, new Date("2036-12-09T00:00:00Z"), false], [N0, new Date("2031-03-03T00:00:00Z"), true]], () => {
 const bad: string[] = [];
 for (const from of ["2027-02-30", "", "2569-13-01", "31/12/2027"]) { let r = ""; try { r = `returned ${String(fn!(bkk(N0), from))}`; } catch (e) { r = e instanceof Error ? e.message : String(e); } if (r !== BAD) bad.push(`from «${from}»: ${r.slice(0, 50)}, want throw «${BAD}»`); }
 for (const from of ["2027-01-11", "2031-03-03", "2099-01-05"]) { let r: unknown; try { r = fn!(new Date(NaN), from); } catch { r = "throw"; } if (r === true) bad.push(`invalid now allowed ${from}`); }
 return bad;
});
{
 const src = stripComments(rd(`${H}leave-rules.ts`)), imports = [...src.matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]);
 ck("V7", { noClock: !/new Date\(\s*\)|Date\.now\s*\(/.test(src), imports: imports.length > 0 && imports.every((s) => s === "./time-rules" || s === "@/lib/ui/date") }, `imports=${imports.join()}`);
}

// ═════════════════════════ live ═════════════════════════
const { P, coreHash } = await qc4Env(SUITE);
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
let crashed = "";
const RealDate = Date;
/** Date of this process reads `iso` (ticking) while fn runs — qc-hr-vis-5b.mts:17 mechanism, scoped to the call */
async function atClock<R>(iso: string, f: () => Promise<R>): Promise<R> {
 const t0 = RealDate.parse(iso), r0 = RealDate.now();
 globalThis.Date = class extends RealDate { constructor(...a: Any[]) { if (a.length) super(...(a as [number])); else super(RealDate.now() - r0 + t0); } static now() { return RealDate.now() - r0 + t0; } static [Symbol.hasInstance](x: unknown) { return x instanceof RealDate; } } as unknown as DateConstructor;
 try { return await f(); } finally { globalThis.Date = RealDate; }
}
try {
 const SYS = (await import("@/lib/modules/system/service")) as Any, APPR = (await import("@/lib/modules/approval/service")) as Any, SVC = (await import("@/lib/modules/hr/service")) as Any;
 const ACT = (await import("@/lib/modules/hr/actions")) as Any, SELFA = (await import("@/lib/modules/hr/self-actions")) as Any, AK = (await import("@/lib/api-keys/service")) as Any, RT = (await import("@/app/api/v1/hr/[...path]/route" as string)) as Any;
 const T = await fx.newTenant("", "QC LEAVE-CAP"), U1 = await fx.newUnit(T, `QCLC สาขา ${tag}`, "u1");
 const S = (await SYS.createSystem(T, "HR", `HR ${tag}`)).id as string, S0 = (await SYS.createSystem(T, "HR", `HR0 ${tag}`)).id as string;
 await SYS.linkUnit(T, S, U1).catch(() => undefined); await SYS.linkUnit(T, S0, U1).catch(() => undefined);
 const mk = (k: string, r: "OWNER" | "MANAGER" | "STAFF", p: Record<string, boolean>) => fx.mkUser(T, k, `QCLC ${k} ${tag}`, r, [], p);
 const W = { owner: await mk("owner", "OWNER", {}), mgr: await mk("mgr", "MANAGER", {}), staff: await mk("staff", "STAFF", { "hr.leave.request": true }), nokey: await mk("nokey", "STAFF", {}) };
 const emp = (n: string, o: Any = {}, s = S) => fx.mkEmp(T, s, `QCLC ${n} ${tag}`, { unitId: U1, startDate: "2020-01-01", ...o });
 const E = { s: await emp("eS", { linkedUserId: W.staff.id }), x: await emp("eX"), o: await emp("eO", { linkedUserId: W.owner.id }), end: await emp("eEnd", { endDate: "2027-06-30" }), gone: await emp("eGone", { active: false }), w: await emp("eW"), w2: await emp("eW2"), w3: await emp("eW3"), end31: await emp("eEnd31", { endDate: "2031-06-30" }), r: await emp("eR"), d: await emp("eD"), nk: await emp("eNk", { linkedUserId: W.nokey.id }), z: await emp("e0", {}, S0) };
 const pol = async (category: string, name: string, o: Any = {}) => (await P.hrLeavePolicy.create({ data: { tenantId: T, systemId: S, category, name: `${name} ${tag}`, quotaDays: 30, paid: true, ...o } })).id as string;
 const polP = await pol("PERSONAL", "กิจ"), polV = await pol("VACATION", "พักร้อน", { yearStartMonth: 4 });
 await APPR.createPolicy({ tenantId: T }, { name: `QCLC ลา ${tag}`, entityType: "HrLeave", systemId: S, steps: [{ order: 1, approverRole: "OWNER" }] });
 const key = await AK.createApiKey({ tenantId: T }, `QCLC key ${tag}`, { scopes: ["hr.employee.read", "hr.roster.read", "hr.leave.read", "hr.leave.request", "hr.leave.decide"], systemId: S, createdById: W.owner.id });
 const PATH = `/app/sys/${S}/hr/leave`, c = (s = S) => ({ tenantId: T, systemId: s });

 // rows of the tenant, labelled — a refusal must add none
 const snap = async (): Promise<Map<string, string>> => {
  const m = new Map<string, string>();
  for (const l of (await P.hrLeave.findMany({ where: { tenantId: T } })) as Any[]) m.set(`l:${l.id}`, `leave:${l.status}:${dk(l.fromDate)}:${String(l.days ?? "∅")}:${l.filedById === null ? "self" : l.filedById === W.mgr.id ? "mgr" : "other"}`);
  for (const r of (await P.approvalRequest.findMany({ where: { tenantId: T } })) as Any[]) m.set(`a:${r.id}`, `appr:${r.status}:${r.requestedById === W.staff.id ? "staff" : r.requestedById === W.mgr.id ? "mgr" : r.requestedById === W.owner.id ? "owner" : "other"}`);
  for (const t of (await P.hrLeaveBalanceTxn.findMany({ where: { tenantId: T } })) as Any[]) m.set(`t:${t.id}`, `txn:${t.kind}:${String(t.days)}:${t.leaveYear}`);
  for (const o of (await P.outboxEvent.findMany({ where: { tenantId: T }, select: { id: true, type: true } })) as Any[]) m.set(`o:${o.id}`, `outbox:${o.type}`);
  for (const a of (await P.auditLog.findMany({ where: { tenantId: T }, select: { id: true, action: true } })) as Any[]) m.set(`u:${a.id}`, `audit:${a.action}`);
  return m;
 };
 const added = (a: Map<string, string>, b: Map<string, string>) => [...b].filter(([k]) => !a.has(k)).map(([, v]) => v).sort();
 type Out = { kind: "RET" | "THROW"; v: Any; text: string; rows: string[] };
 const run = async (f: () => Promise<unknown>): Promise<Out> => {
  const s0 = await snap();
  let o: Omit<Out, "rows">;
  try { const v = (await f()) as Any; o = { kind: "RET", v, text: canon(v ?? null).slice(0, 160) }; } catch (e) { o = { kind: "THROW", v: e, text: `${(e as Error)?.name}: ${(e as Error)?.message}`.slice(0, 160) }; }
  return { ...o, rows: added(s0, await snap()) };
 };
 const viaAct = (w: Any, from: string, o: Record<string, string> = {}, to = from) => run(async () => { const r = await callAct(w, ACT.requestLeaveAction, { systemId: S, policyId: polP, fromDate: from, toDate: to, reason: "qc เหตุผล", ...o }, PATH); if (r.threw) throw new Error(r.text); return r.value; });
 const viaSelf = (w: Any, from: string) => run(() => inScope(w.cookie, "/app/me/hr", () => SELFA.selfRequestLeaveAction({ policyId: polP, fromDate: from, toDate: from, reason: "qc" })));
 const viaSvc = (employeeId: string, from: string, o: Any = {}, to = from, s = S) => run(() => SVC.requestLeave(c(s), { employeeId, actorUserId: W.mgr.id, type: "PERSONAL", policyId: polP, fromDate: from, toDate: to, reason: "qc", halfDay: null, hours: null, ...o }));
 let idem = 0;
 const viaRest = (employeeId: string, from: string, to = from) => run(async () => { const res: Response = await RT.POST(new Request("http://x/api/v1/hr/leaves", { method: "POST", headers: { authorization: `Bearer ${key.rawKey}`, "idempotency-key": `qclc-${tag}-${++idem}`, "content-type": "application/json" }, body: JSON.stringify({ employeeId, policyId: polP, fromDate: from, toDate: to }) }), { params: Promise.resolve({ path: ["leaves"] }) }); return { status: res.status, body: await res.json().catch(() => null) }; });
 const show = (o: Out) => `${o.kind} ${o.text} rows=[${o.rows.join(",")}]`;
 const FAR: [string, string][] = [["2569-03-03", "2569-03-03"], ["2574-03-03", "2574-03-04"], ["2099-01-05", "2099-01-05"]];
 const actRefused = (o: Out) => o.kind === "RET" && canon(o.v) === canon({ ok: false, code: "badDay", reason: BAD }) && !o.rows.length;
 const svcRefused = (o: Out, text = BAD) => o.kind === "THROW" && o.v instanceof SVC.HrLeaveRequestError && (o.v as Error).message === text && !o.rows.length;
 const rowsAre = (o: Out, want: string[]) => canon(o.rows.filter((r) => !r.startsWith("txn:GRANT:"))) === canon([...want].sort());

 // ── controls: the normal request keeps its rows (GRANT of the year is written with the first leave of a type — not judged here) ──
 {
  const a = await viaAct(W.staff, "2027-01-11", { employeeId: E.x }); // a plain employee's posted employeeId is ignored
  ck("C1", { ok: a.kind === "RET" && canon(a.v) === canon({ ok: true }), rows: rowsAre(a, ["appr:PENDING:staff", "leave:PENDING:2027-01-11:1:self", "outbox:approval.request.submitted", "outbox:hr.leave.submitted"]) }, show(a));
  const b = await viaAct(W.mgr, "2027-01-12", { employeeId: E.x });
  ck("C2", { ok: b.kind === "RET" && b.v?.ok === true, rows: rowsAre(b, ["appr:PENDING:mgr", "leave:PENDING:2027-01-12:1:mgr", "outbox:approval.request.submitted", "outbox:hr.leave.submitted"]) }, show(b));
  const o = await viaAct(W.owner, "2027-01-13");
  ck("C3", { ok: o.kind === "RET" && o.v?.ok === true, rows: rowsAre(o, ["audit:hr.leave.owner_auto", "leave:APPROVED:2027-01-13:1:self", "outbox:hr.leave.decided", "txn:USE:-1:2027"]) }, show(o));
  const s1 = await viaSelf(W.staff, "2027-01-14"), s2 = await viaSelf(W.owner, "2027-01-15");
  ck("C4", { staff: s1.kind === "RET" && s1.v?.ok === true && rowsAre(s1, ["appr:PENDING:staff", "leave:PENDING:2027-01-14:1:self", "outbox:approval.request.submitted", "outbox:hr.leave.submitted"]), owner: s2.kind === "RET" && s2.v?.ok === true && rowsAre(s2, ["audit:hr.leave.owner_auto", "leave:APPROVED:2027-01-15:1:self", "outbox:hr.leave.decided", "txn:USE:-1:2027"]) }, `${show(s1)} | ${show(s2)}`);
  const d1 = await viaSvc(E.d, "2027-01-18"), d2 = await viaSvc(E.z, "2027-01-19", { policyId: null }, "2027-01-19", S0), d3 = await viaSvc(E.d, "2021-03-01"), d4 = await viaSvc(E.d, "2031-03-03"), d5 = await viaSvc(E.d, "2031-04-01", { policyId: polV, type: "VACATION" });
  ck("C5", { direct: d1.kind === "RET" && rowsAre(d1, ["appr:PENDING:mgr", "leave:PENDING:2027-01-18:1:mgr", "outbox:approval.request.submitted", "outbox:hr.leave.submitted"]), noType: d2.kind === "RET" && d2.rows.some((r) => r.startsWith("leave:PENDING:2027-01-19:")), past: d3.kind === "RET" && d3.rows.some((r) => r.startsWith("leave:PENDING:2021-03-01:")), y2031: d4.kind === "RET" && d4.rows.some((r) => r.startsWith("leave:PENDING:2031-03-03:")), ysm4: d5.kind === "RET" && d5.rows.some((r) => r.startsWith("leave:PENDING:2031-04-01:")) }, [d1, d2, d3, d4, d5].map(show).join(" | ").slice(0, 700));
  const r = await viaRest(E.r, "2027-01-20");
  ck("C6", { ok: r.kind === "RET" && r.v?.status >= 200 && r.v?.status < 300 && canon(r.v?.body).includes('"status":"PENDING"'), row: r.rows.some((x) => x.startsWith("leave:PENDING:2027-01-20:")) }, show(r));
 }

 // ── refused through every entry point · nothing written ──
 {
  const bad: string[] = [];
  for (const [f, t] of FAR) { const o = await viaAct(W.staff, f, {}, t); if (!actRefused(o)) bad.push(`${f}: ${show(o)}`); }
  chk("L1", !bad.length, `{ok:false, code:"badDay", reason:"${BAD}"} · 0 rows ×${FAR.length}`, L(bad, 3));
 }
 {
  const bad: string[] = [];
  for (const [f, t] of FAR) { const o = await viaAct(W.mgr, f, { employeeId: E.x }, t); if (!actRefused(o)) bad.push(`${f}: ${show(o)}`); }
  chk("L2", !bad.length, "badDay · 0 rows", L(bad, 3));
 }
 {
  const bad: string[] = [];
  for (const [f, t] of FAR) { const o = await viaAct(W.owner, f, {}, t); if (!actRefused(o)) bad.push(`${f}: ${show(o)}`); }
  const far = ((await P.hrLeave.findMany({ where: { tenantId: T, employeeId: E.o, fromDate: { gte: new Date("2037-01-01T00:00:00Z") } }, select: { status: true } })) as Any[]).length;
  ck("L3", { refused: !bad.length, noLeave: far === 0 }, `${L(bad, 3)} ownerLeavesAfter2036=${far}`);
 }
 {
  const bad: string[] = [];
  for (const [n, w] of [["staff", W.staff], ["owner", W.owner]] as const) for (const f of ["2569-03-10", "2099-01-12"]) { const o = await viaSelf(w, f); /* days of their own: on the base every far day is filed, a repeat would answer "overlap" */ if (!(o.kind === "RET" && o.v?.ok === false && o.v?.reason === BAD && !o.rows.length)) bad.push(`${n} ${f}: ${show(o)}`); }
  chk("L4", !bad.length, `{ok:false, reason:"${BAD}"} · 0 rows`, L(bad, 4));
 }
 {
  const bad: string[] = [];
  const cases: [string, () => Promise<Out>][] = [
   ["staff", () => viaSvc(E.s, "2569-03-17", { actorUserId: W.staff.id })], ["owner", () => viaSvc(E.o, "2099-01-19", { actorUserId: W.owner.id })], ["legacy caller", () => viaSvc(E.x, "2099-01-26", { actorUserId: undefined })],
   ["ysm-4 type", () => viaSvc(E.x, "2099-06-02", { policyId: polV, type: "VACATION" })], ["type by category", () => viaSvc(E.x, "2574-03-10", { policyId: null })], ["system without a leave type", () => viaSvc(E.z, "2099-01-05", { policyId: null }, "2099-01-05", S0)],
  ];
  for (const [n, f] of cases) { const o = await f(); if (!svcRefused(o)) bad.push(`${n}: ${show(o)}`); }
  chk("L5", !bad.length, `HrLeaveRequestError «${BAD}» · 0 rows ×${cases.length}`, L(bad, 6));
 }
 {
  const ctl = await viaRest(E.r, "2026-01-05", "2027-06-01"), far = await viaRest(E.r, "2099-01-05");
  const TOO_LONG = /\n\s*leaveTooLong: "([^"\n]*)"/.exec(rd(`${H}time-rules.ts`))?.[1] ?? "∅";
  const env = (o: Out, text: string) => canon(o.v?.body ?? null).split(text).join("«T»").replace(/"(request_?[iI]d|requestId|traceId|trace_id)":"[^"]*"/g, '"$1":"·"');
  const core = (o: Out) => o.rows.filter((r) => !r.startsWith("audit:"));
  ck("L6", { control: ctl.kind === "RET" && ctl.v?.status === 422 && canon(ctl.v?.body).includes(TOO_LONG) && !core(ctl).length, status: far.kind === "RET" && far.v?.status === 422, sentence: canon(far.v?.body ?? null).includes(BAD), envelope: env(far, BAD) === env(ctl, TOO_LONG), nothing: !core(far).length && canon(far.rows) === canon(ctl.rows) }, `control ${show(ctl)} | far ${show(far)}`);
 }

 // ── order ──
 {
  const T_ = (n: string) => new RegExp(`\\n\\s*${n}: "([^"\\n]*)"`).exec(rd(`${H}time-rules.ts`) + rd(`${H}leave-rules.ts`))?.[1] ?? `∅${n}`;
  const range = await viaSvc(E.x, "2099-01-05", {}, "2098-12-31"), long = await viaSvc(E.x, "2099-01-05", {}, "2101-01-05"), nf = await viaSvc(E.x, "2099-01-05", { policyId: `nope-${tag}` }), gone = await viaSvc(E.gone, "2099-01-05"), np = await viaAct(W.nokey, "2569-03-03");
  ck("O1", { leaveRange: svcRefused(range, T_("leaveRange")), leaveTooLong: svcRefused(long, T_("leaveTooLong")), policyNf: svcRefused(nf, T_("policyNf")), employeeEnded: svcRefused(gone, SVC.LEAVE_EMPLOYEE_ENDED), noPermission: np.kind === "RET" && np.v?.ok === false && np.v?.code === "noPermission" && !np.rows.length }, [range, long, nf, gone, np].map(show).join(" | ").slice(0, 600));
  const cross = await viaSvc(E.x, "2099-12-31", {}, "2100-01-01"), crossA = await viaAct(W.mgr, "2099-12-31", { employeeId: E.x }, "2100-01-01");
  ck("O2", { service: svcRefused(cross), action: actRefused(crossA) }, `${show(cross)} | ${show(crossA)}`);
  const ended = await viaSvc(E.end, "2099-01-05");
  ck("O3", { service: svcRefused(ended) }, show(ended));
  const cy = await viaSvc(E.x, "2026-12-31", {}, "2027-01-01"), cy31 = await viaSvc(E.x, "2031-12-31", {}, "2032-01-01"), after = await viaSvc(E.end, "2027-07-01"), after31 = await viaSvc(E.end31, "2031-07-01"), before = await viaSvc(E.x, "1999-12-30"), feb = await viaSvc(E.x, "2027-02-30"), y99 = await viaSvc(E.x, "0099-01-05");
  ck("O4", { crossYear: svcRefused(cy, T_("crossYear")), crossYear2031: svcRefused(cy31, T_("crossYear")), afterEnd: svcRefused(after, T_("outOfEmployment")), afterEnd2031: svcRefused(after31, T_("outOfEmployment")), beforeStart: svcRefused(before, T_("outOfEmployment")), feb30: svcRefused(feb), year99: svcRefused(y99) }, [cy, cy31, after, after31, before, feb, y99].map(show).join(" | ").slice(0, 600));
 }

 // ── today = Bangkok day of the server clock (clock of this process moved around the calls) ──
 {
  const B = "2030-12-31T17:30:00.000Z", M0 = "2031-06-14T16:59:00.000Z", M1 = "2031-06-14T17:30:00.000Z"; // 1 Jan 2031 00:30 +07 · 14 Jun 2031 23:59 +07 · 15 Jun 2031 00:30 +07 (all three: the UTC day is the day before / the same 14 Jun)
  const seen = await atClock(B, async () => [new Date().toISOString().slice(0, 13), new Date(Date.now()).toISOString().slice(0, 13), String(new Date("2027-01-11T00:00:00Z") instanceof Date)].join());
  const back = Math.abs(Date.now() - RealDate.now()) < 5 && globalThis.Date === RealDate;
  ck("W0", { moved: seen === "2030-12-31T17,2030-12-31T17,true", restored: back }, `seen=${seen} restored=${back}`);
  const filed = (o: Out, day: string) => o.kind === "RET" && o.rows.some((r) => r.startsWith(`leave:PENDING:${day}:`));
  const a1 = await atClock(B, () => viaSvc(E.w, "2041-01-01")), a2 = await atClock(B, () => viaSvc(E.w, "2041-01-02"));
  ck("W1", { lastDayFiled: filed(a1, "2041-01-01"), nextRefused: svcRefused(a2) }, `${show(a1)} | ${show(a2)}`);
  // one employee per clock: on the base every day is filed, a repeated day would answer "overlap"
  const b1 = await atClock(M0, () => viaSvc(E.w2, "2041-06-14")), b2 = await atClock(M0, () => viaSvc(E.w2, "2041-06-15")), c1 = await atClock(M1, () => viaSvc(E.w3, "2041-06-15")), c2 = await atClock(M1, () => viaSvc(E.w3, "2041-06-16"));
  const v = { policyId: polV, type: "VACATION" }; // leave year from April: the same ten-year days (2041-06-17 / -18 keep clear of the days above)
  const d1 = await atClock(M0, () => viaSvc(E.w2, "2041-06-15", v)), d2 = await atClock(M1, () => viaSvc(E.w, "2041-06-15", v)), d3 = await atClock(M1, () => viaSvc(E.w, "2041-06-16", v));
  ck("W2", { beforeFiled: filed(b1, "2041-06-14"), beforeNextRefused: svcRefused(b2), afterFiled: filed(c1, "2041-06-15"), afterNextRefused: svcRefused(c2), ysm4BeforeRefused: svcRefused(d1), ysm4AfterFiled: filed(d2, "2041-06-15"), ysm4AfterNextRefused: svcRefused(d3) }, [b1, b2, c1, c2, d1, d2, d3].map(show).join(" | ").slice(0, 800));
 }
} catch (x) {
 globalThis.Date = RealDate;
 crashed = errText(x);
 console.log(`CRASH ${crashed} ${(x as Error)?.stack?.split("\n").slice(1, 5).join(" | ")}`);
}
// ── cleanup + residue ──
const left: string[] = [];
try {
 await sweepTenants(P, fx.tenants);
 left.push(...(await sweepResidue(P, fx.tenants)));
 await P.tenant.deleteMany({ where: { id: { in: fx.tenants } } }).catch(() => null);
 const extra = ((await P.user.findMany({ where: { email: { startsWith: `${SLUG}-` } }, select: { id: true } }).catch(() => [])) as Any[]).map((u) => u.id as string);
 for (const uid of [...new Set([...fx.users, ...extra])]) {
  await P.session.deleteMany({ where: { userId: uid } }).catch(() => null);
  await P.appNotification.deleteMany({ where: { recipientUserId: uid } }).catch(() => null);
  await P.membership.deleteMany({ where: { userId: uid } }).catch(() => null);
  await P.user.deleteMany({ where: { id: uid } }).catch(() => null);
 }
 const n = async (sql: string) => Number((((await P.$queryRawUnsafe(sql, `${PREFIX}%`)) as Any[])[0]?.n) ?? -1);
 const tLeft = await n(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`), uLeft = await n(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`);
 if (tLeft !== 0) left.push(`tenant=${tLeft}`);
 if (uLeft !== 0) left.push(`user=${uLeft}`);
} catch (e) { left.push(`cleanup ${errText(e)}`); }
console.log(`RESIDUE ${left.length ? left.join(",") : "none"} (tenants=${fx.tenants.length} users=${fx.users.length})`);
chk("Z1", left.length === 0, "residue none", left.join(",") || "none");
process.exit(finish({ forced: FORCE, crashed, missing: [] }));
