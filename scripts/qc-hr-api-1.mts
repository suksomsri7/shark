// QC — HRAPI-1 core reads: 16 new read ops + employees.list status=ENDED + CSV of reports.get (rulings R1–R4 R6, ledger/hr-briefs/hr-brief-HRAPI-COMMON.md)
//   Behaviour through the real doors: REST route · runTool (person and key) · /api/v1/mcp, on the lane DB. Fixture = seedH48 + rows of this ticket in two branches.
//   "Equal to the screen" = every field of the answer is compared with the result of the screen's own loader for the same viewer (never with our serializer).
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-1.mts
import { type Any, type Base, type Sev, HR_FORBIDDEN_DTO_KEYS, addDay, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, srt, tagOf } from "./qc-hr-lib.mjs";
import { BAD_KEY, HR_PAY, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";

const SUITE = "qc-hr-api-1";
const SLUG_PREFIX = "qc-hr-api1-";
const CHECKS = `
S1|C|[pure] the 16 ops: GET · read · rest+tool · hr_ tool names · scopes as ruled · ops on the scopes of already issued keys = the pinned 5
E1|C|[rest] employees.list status=ENDED = the "removed" loader (paged) · default list and ACTIVE unchanged (no ended) · profile of an ended employee still 404
G1|C|[rest+tool] every op: REST with a pay key = the screen loader of the OWNER, field by field · person OWNER tool = same loader incl. the texts the screen shows
G2|C|[tool] MANAGER of branch 1: every list only branch 1 · an employee / unit / leave of branch 2 answers like an unknown id
G3|C|[tool] MANAGER without the key: no HR notes, no reason for leaving, clock settings/lifecycle hidden · swap reason hidden (loader rules kept)
G4|C|[tool] STAFF without rights (also one holding API-only scopes) refused on all 16
P1|C|[rest+tool] pay-blind key and MANAGER: no satang anywhere, no ADJUSTMENT/CERT · pay key and branch-1 pay viewer see branch-1 money · 1 audit row per answer with money, none without
N1|C|[rest] other shop · other system · unknown · ended employee ⇒ identical 404 · unknown unit ⇒ 404 · bad dates, both/no day+week, bad cursor ⇒ 422
L1|C|[rest] keys issued before this ticket (hr-read, hr-payroll-read) gain only the 5 pinned reads · every other new op ⇒ 403 scope_missing
H1|C|[tool] shared AiRoom: labour cost, OT list and the full inbox refused to a pay viewer · inbox of one non-money type, corrections and settings answered · all answered in the private chat · HR notes refused · CERT refused · reasons of corrections and swaps withheld and said so
K1|C|[rest] key without the scope ⇒ 403 scope_missing on all 16 · issuer no longer OWNER ⇒ 403 forbidden · key of another system never sees these rows
Q1|C|[rest] requests.list: key sees only the types its scopes cover (rows, counts, partialTypes) · type outside the scope ⇒ 403 · cursor walk = the full list once each
C1|C|[rest] reports CSV = the file of the export button (time, payroll-month) · tax-month without the national id column · pay-blind OT has no money column · formula names neutralised · audited · pay report needs the pay scope
M1|C|[mcp] tools/call of 6 tools through the real handler = REST data · pay-blind key cannot reach money
F1|C|forbidden-field scan of every REST body and tool result (keys: also no reason/note/title/body; leave reason and coordinates for nobody)
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API1-${id}`, "HRAPI-1", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API1-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const mod = async (p: string) => (await import(p)) as Any;
const [REG, RT, MCP, TOOLS, AIA, CONV, AK] = [await mod("@/lib/modules/hr/api/registry"), await mod("@/app/api/v1/hr/[...path]/route"), await mod("@/app/api/v1/mcp/route"), await mod("@/lib/ai/tools"), await mod("@/lib/ai/actor"), await mod("@/lib/ai/conversation-owner"), await mod("@/lib/api-keys/service")];
const H = "@/lib/modules/hr/";
const [SVC, LIFE, LINE, JUDGE, CORR, WE, LAB, SWAP, OT, AVAIL, INBOX, LAW, SET, CLK, ATP, LN, REP, sysSvc] = [
  await mod(`${H}service`), await mod(`${H}lifecycle`), await mod(`${H}line-link`), await mod(`${H}judge`), await mod(`${H}correction`), await mod(`${H}work-entries`), await mod(`${H}labor`), await mod(`${H}swap`), await mod(`${H}ot`),
  await mod(`${H}availability`), await mod(`${H}inbox`), await mod(`${H}law`), await mod(`${H}settings`), await mod(`${H}clock-settings`), await mod(`${H}attendance-pay`), await mod(`${H}line-notify`), await mod(`${H}reports`), await mod("@/lib/modules/system/service"),
];
const CSV = await mod("@/lib/core/csv");

/** op id → tool · scope */
const NEW: Record<string, [string, string]> = {
  "schedule.get": ["hr_schedule_get", "hr.employee.read"], "lifecycle.get": ["hr_lifecycle_get", "hr.employee.write"], "lifecycle.due": ["hr_lifecycle_due", "hr.employee.write"], "lineLink.get": ["hr_line_link_get", "hr.employee.write"],
  "attendance.recomputeNeeded": ["hr_attendance_recompute_needed", "hr.roster.read"], "corrections.list": ["hr_corrections_list", "hr.requests.read"], "punches.list": ["hr_punches_list", "hr.roster.read"], "workEntries.days": ["hr_work_entries_days", "hr.payrun.read"],
  "labor.get": ["hr_labor_get", "hr.payrun.read"], "swaps.list": ["hr_swaps_list", "hr.requests.read"], "leaves.coverage": ["hr_leaves_coverage", "hr.leave.read"], "otRequests.list": ["hr_ot_requests_list", "hr.requests.read"],
  "requests.list": ["hr_requests_list", "hr.requests.read"], "settings.get": ["hr_settings_get", "hr.settings.read"], "holidays.list": ["hr_holidays_list", "hr.employee.read"], "law.get": ["hr_law_get", "hr.settings.read"],
};
/** new ops that keys issued earlier may use (same kind of data as before) */
const OLD_OK = ["schedule.get", "holidays.list", "attendance.recomputeNeeded", "punches.list", "leaves.coverage"]; // HRAPI-1-FIX F3: workEntries.days left the old scopes
const ADMIN = [...HR_READ, "hr.requests.read", "hr.settings.read", "hr.employee.write"];
const FULL = [...ADMIN, "hr.payroll.read", "hr.payrun.read"];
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
const OUT: { who: "key" | "person"; at: string; v: Any; s: string }[] = [];

/** answer field name → loader field name */
const ALIAS: Record<string, string> = { openTasks: "open", peakHour: "peak", month: "periodKey", reasonCode: "reason", posShifts: "evidence", noPayProfile: "noProfile", partialTypes: "truncated" };
const same = (a: Any, b: Any): boolean => {
  if (b instanceof Date) return typeof a === "string" && (a === b.toISOString() || (a.length === 10 && a === b.toISOString().slice(0, 10)));
  return a === b || (a === null && b === undefined);
};
/** every field of `out` equals the loader's `raw` · arrays: same length and order (`cut` = the 8 KB tool cap cut the tail: a non-empty head is enough) · `skip` = fields checked by hand */
function diff(out: Any, raw: Any, skip: readonly string[] = [], p = "", cut = false): string[] {
  if (Array.isArray(out)) {
    if (!Array.isArray(raw)) return [`${p}:not a list in the loader`];
    if (cut ? out.length > raw.length || (!out.length && raw.length) : out.length !== raw.length) return [`${p}:${out.length}≠${raw.length}`];
    return out.flatMap((x, i) => diff(x, raw[i], skip, `${p}[${i}]`, cut));
  }
  if (out && typeof out === "object") {
    if (!raw || typeof raw !== "object") return [`${p}:absent in the loader`];
    return Object.entries(out).flatMap(([k, v]) => {
      if (skip.includes(k)) return [];
      const r = raw[ALIAS[k] ?? k];
      return diff(v, k === "posShifts" && r ? r.posShifts : r, skip, `${p}.${k}`, cut);
    });
  }
  return same(out, raw) ? [] : [`${p}:${JSON.stringify(out)}≠${JSON.stringify(raw)}`];
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, u1, u2, uB, sA, sA2, cA, U, SEC, E, R, polP, runA, RAND } = S;
  const X = { nTitle: `qcNTITLE${tag}`, nBody: `qcNBODY${tag}`, off: `qcOFF${tag}`, corr: `qcCORR${tag}`, ot: `qcOTR${tag}`, swap: `qcSWAP${tag}`, adj: `qcADJ${tag}`, site: "13.765432", hol: `qcHOLN${tag}` };
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const base = { tenantId: TA, systemId: sA };
  const at = (day: string, hm: string) => new Date(`${day}T${hm}:00+07:00`);
  // people
  await P.hrWorkSchedule.createMany({ data: [{ ...base, employeeId: E.e1, weekday: 1, startMin: 540, endMin: 1080, graceMin: 10 }, { ...base, employeeId: E.e1, weekday: 0, dayOff: true }, { ...base, employeeId: E.e2, weekday: 2, startMin: 600, endMin: 1000, graceMin: 5 }] });
  await P.hrReviewNote.createMany({ data: [{ ...base, employeeId: E.e1, kind: "WRITTEN_WARNING", title: X.nTitle, body: X.nBody, authorUserId: U.owner.id, visibleToEmployee: true }, { ...base, employeeId: E.e2, kind: "NOTE", title: X.nTitle, body: X.nBody }] });
  await P.hrOnboardingTask.createMany({ data: [{ ...base, employeeId: E.e1, kind: "ONBOARDING", title: `บัตร ${tag}`, sortOrder: 0, dueDate: dbDate(today) }, { ...base, employeeId: E.e1, kind: "ONBOARDING", title: `สัญญา ${tag}`, sortOrder: 1, doneAt: new Date() }, { ...base, employeeId: E.e2, kind: "ONBOARDING", title: `บัตร ${tag}`, dueDate: dbDate(today) }, { ...base, employeeId: E.eEnd, kind: "OFFBOARDING", title: `คืนของ ${tag}`, dueDate: dbDate(today) }] });
  await P.hrEmployee.updateMany({ where: { id: { in: [E.e1, E.e2] } }, data: { contractEndAt: dbDate(addDay(today, 5)) } });
  await P.hrEmployee.update({ where: { id: E.eEnd }, data: { endDate: dbDate("2026-05-31"), offboardedAt: new Date("2026-05-31T03:00:00Z"), offboardReason: "TERMINATED", offboardNote: X.off } });
  await P.hrLineLink.create({ data: { ...base, employeeId: E.eS, issuedForUserId: U.staff.id, status: "PENDING", expiresAt: new Date(Date.now() + 3_600_000) } });
  // time
  const yest = addDay(today, -3);
  for (const [e, u] of [[E.e1, u1], [E.e2, u2]] as const) await P.hrAttendanceDay.create({ data: { ...base, employeeId: e, unitId: u, date: dbDate(yest), slotKey: `ros:gone${e.slice(-6)}`, status: "ON_TIME", judgedAt: new Date() } });
  const corr = (e: string, day: string, o: Any = {}) => P.hrTimeCorrection.create({ data: { ...base, employeeId: e, kind: "OUT", action: "CHANGE", day: dbDate(day), originalAt: at(day, "17:00"), proposedAt: at(day, "18:30"), reason: X.corr, evidenceJson: { posShifts: [{ shiftNo: 7, unitId: u1, openedAt: at(day, "08:00").toISOString(), closedAt: at(day, "18:20").toISOString(), forced: false }] }, ...o } });
  await corr(E.e1, "2026-06-10");
  await corr(E.e2, "2026-06-10");
  await corr(E.e1, "2026-06-09", { status: "APPROVED", decidedAt: new Date() });
  const lvE1 = await P.hrLeave.findFirst({ where: { tenantId: TA, employeeId: E.e1 } });
  await P.hrWorkDay.createMany({
    data: [E.e1, E.e2].flatMap((e) => [
      { ...base, employeeId: e, date: dbDate("2026-06-10"), periodKey: "2026-06", unitId: u1, dayClass: "WORKDAY", dayStatus: "WORKED", plannedMin: 480, workMin: 475, lateMin: 5, sourcesJson: {}, inputHash: "x", digest: "x", builtAt: new Date() },
      { ...base, employeeId: e, date: dbDate("2026-06-11"), periodKey: "2026-06", unitId: u1, dayClass: "WORKDAY", dayStatus: "LEAVE", paidLeaveMin: 480, leaveDays: "1.0", review: ["LEGACY_LEAVE"], sourcesJson: { leaveIds: [lvE1.id] }, inputHash: "x", digest: "x", builtAt: new Date() },
    ]) as Any,
  });
  const ot = (e: string, day: string, o: Any = {}) => P.hrOtRequest.create({ data: { ...base, employeeId: e, date: dbDate(day), startAt: at(day, "18:00"), endAt: at(day, "20:00"), minutes: 120, timing: "AFTER", reason: X.ot, ...o } });
  const paid = { status: "APPROVED", multiplierBp: 15000, paidMinutes: 120, amountSatang: 37_500, settledAt: new Date(), segmentsJson: [{ cls: "OT_WORKDAY", minutes: 120, multiplierBp: 15000, amountSatang: 37_500 }] };
  await ot(E.e1, "2026-06-10", paid);
  await ot(E.e2, "2026-06-10", paid);
  await ot(E.e1, today);
  await ot(E.e2, today);
  const shift = await P.hrRosterEntry.findFirst({ where: { id: R.p1 } });
  const ent = async (e: string, day: string, u: string) => (await P.hrRosterEntry.create({ data: { ...base, employeeId: e, date: dbDate(day), shiftId: shift.shiftId, unitId: u, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date() } })).id as string;
  const [far1, far2] = [await ent(E.e1, "2031-02-02", u1), await ent(E.e2, "2031-02-05", u2)];
  await P.hrShiftSwapRequest.createMany({ data: [{ ...base, requesterEmployeeId: E.e1, fromEntryId: far1, targetEmployeeId: E.eS, status: "PENDING", reason: X.swap }, { ...base, requesterEmployeeId: E.e2, fromEntryId: far2, targetEmployeeId: E.eS, status: "PENDING", reason: X.swap }] });
  const leave = async (e: string, day: string) => (await P.hrLeave.create({ data: { ...base, employeeId: e, policyId: polP, type: "PERSONAL", fromDate: dbDate(day), toDate: dbDate(day), status: "PENDING", reason: SEC.reason, days: 1 } })).id as string;
  const [lv2, lvOwn] = [await leave(E.e2, "2031-02-05"), await leave(E.eOwn, "2031-02-06")];
  await P.hrPayAdjustment.createMany({ data: [E.e1, E.e2].map((e) => ({ ...base, employeeId: e, periodKey: "2031-01", kind: "BONUS", amountSatang: 123_400, note: X.adj, requestedById: U.mgr.id })) as Any });
  await P.hrSalaryCertificate.create({ data: { ...base, employeeId: E.e1, status: "REQUESTED", purpose: "BANK", requestedById: U.staff.id, requestedAt: new Date() } });
  await P.hrHoliday.createMany({ data: [{ ...base, date: dbDate("2026-06-03"), name: `วันหยุดร้าน ${tag}`, kind: "SHOP", note: X.hol }, { ...base, unitId: u2, date: dbDate("2026-06-04"), name: `หยุดใต้ ${tag}`, kind: "SHOP" }] });
  await P.hrClockSite.createMany({ data: [{ ...base, unitId: u1, mobileEnabled: true, centerLat: X.site, centerLng: "100.512345", noticeAcceptedAt: new Date() }, { ...base, unitId: u2 }] });
  const sysRow = await P.appSystem.findFirst({ where: { id: sA }, select: { settings: true } });
  await P.appSystem.update({ where: { id: sA }, data: { settings: { ...((sysRow?.settings as Any) ?? {}), hrLabor: { targetTenths: 250, splhSatang: 50_000, minStaff: 1 }, lineNotify: { enabled: true, monthlyCap: 150 } } } });

  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(TA, t, `QC API1 ${t} ${tag}`, r, ua, p);
  const W: Record<string, Any> = { owner: U.owner, mgrA: await mk("mgra", "MANAGER", [u1], {}), payA: await mk("paya", "MANAGER", [u1], { "hr.payroll.read": true }), hrA: await mk("hra", "MANAGER", [u1], { "hr.employee.create": true }), staff: await mk("none", "STAFF", ["*"], {}), fake: await mk("apionly", "STAFF", ["*"], { "hr.employee.read": true, "hr.roster.read": true, "hr.payroll.write": true, "hr.time.decide": true }) };
  const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[], sys = sA) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API1 ${label} ${tag}`, { scopes, systemId: sys, createdById: U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys };
  };
  type K = Awaited<ReturnType<typeof key>>;
  // pay = everything · read = every new read scope but no pay scope · old / oldPay = the bundles issued before this ticket · miss[x] = everything except x
  const miss = Object.fromEntries(await Promise.all([...new Set(Object.values(NEW).map(([, x]) => x))].map(async (x) => [x, await key(`no${x.replace(/\W/g, "")}`, FULL.filter((y) => y !== x))] as const)));
  const K = { pay: await key("pay", FULL), read: await key("read", ADMIN), old: await key("old", HR_READ), oldPay: await key("oldpay", HR_PAY), noLv: await key("nolv", FULL.filter((x) => x !== "hr.leave.read")), other: await key("other", FULL, sA2) };
  // ── doors ──
  const unlimit = () => P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE 'hr:api:%' AND split_part("key", ':', 4) = ANY($1::text[])`, [...Object.values(K), ...Object.values(miss)].map((k) => (k as K).id));
  const rest = async (path: string, k: K, accept = "application/json") => {
    const r: Response = await RT.GET(new Request(`http://x/api/v1/hr${path}`, { headers: { authorization: `Bearer ${k.raw}`, accept } }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const text = await r.text();
    const b = J(text);
    if (r.status === 200) OUT.push({ who: "key", at: path, v: b.data ?? null, s: text });
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b, text, ct: r.headers.get("content-type") ?? "" };
  };
  const convs = new Map<string, string>();
  const tool = async (who: Any, name: string, args: Any = {}) => {
    const actor = who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who));
    if (!convs.has(who.id)) convs.set(who.id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api1" } })).id);
    const s = await TOOLS.runTool({ tenantId: TA, actor, conversationId: convs.get(who.id)!, systemId: sA }, name, args);
    const v = J(s);
    OUT.push({ who: who.raw ? "key" : "person", at: name, v, s });
    return v;
  };
  const isErr = (r: Any) => typeof r?.error === "string";
  const audits = (action: string) => P.auditLog.findMany({ where: { tenantId: TA, action }, orderBy: { createdAt: "desc" } }) as Promise<Any[]>;
  const V = async (w: Any) => ({ ...(await mem(w)), userId: w.id });
  const settingsOf = async (v: Any) => {
    const sites = await CLK.listClockSites(cA, v);
    return { normalMinutesPerDay: await WE.getNormalMinutesPerDay(cA), clock: await CLK.getClockPolicy(cA), clockSites: sites.items, attendance: await CLK.getAttendancePolicy(cA), overtime: await OT.getOtPolicy(cA), attendancePay: await ATP.getAttendancePayPolicy(cA), labor: (await LAB.getLaborSettings(cA, v)).settings, lineNotify: { ...(await LINE.linePolicyOf(cA)), sentThisMonth: await LN.lineSentThisMonth(cA) }, lifecycle: await LIFE.getLifecyclePolicy(cA) };
  };
  const wk = "2026-06-08";
  /** [op, path, tool args, loader(viewer), fields checked by hand] */
  const Q: [string, string, Any, (v: Any) => Promise<Any>, string[]?][] = [
    ["schedule.get", `/employees/${E.e1}/schedule`, { employeeId: E.e1 }, async () => ({ employeeId: E.e1, days: (await SVC.getSchedule(cA, E.e1)).map((d: Any, weekday: number) => (d ? { ...d, set: true } : { weekday, set: false, dayOff: false })) })],
    ["lifecycle.get", `/employees/${E.e1}/lifecycle`, { employeeId: E.e1 }, async (v) => { const n = (await LIFE.listReviewNotes(cA, v, E.e1))?.items ?? null; return { employeeId: E.e1, ...(await LIFE.loadLifecycleForViewer(cA, v, E.e1)), ...(await LIFE.listChecklist(cA, v, E.e1)), notes: n, noteCount: n?.length ?? null }; }],
    ["lifecycle.due", "/lifecycle/due", {}, async (v) => (await LIFE.lifecycleDue(cA, v)).items],
    ["lineLink.get", `/employees/${E.eS}/line`, { employeeId: E.eS }, async (v) => ({ employeeId: E.eS, ...(await LINE.employeeLineStatus(cA, v, { employeeId: E.eS })) })],
    ["attendance.recomputeNeeded", "/attendance/recompute-needed", {}, (v) => JUDGE.attendanceNeedsRecompute(cA, v)],
    ["corrections.list", "/corrections", {}, async (v) => (await CORR.listCorrections(cA, v, {})).items],
    ["punches.list", `/employees/${E.e1}/punches?from=2026-06-01&to=2026-06-30`, { employeeId: E.e1, from: "2026-06-01", to: "2026-06-30" }, (v) => CORR.correctablePunches(cA, v, { employeeIds: [E.e1], from: "2026-06-01", to: "2026-06-30" })],
    ["workEntries.days", `/work-entries?employeeId=${E.e1}&month=2026-06`, { employeeId: E.e1, month: "2026-06" }, async (v) => { const r = await WE.workEntryDays(cA, v, { employeeId: E.e1, periodKey: "2026-06" }); const sum = (k: string) => r.days.reduce((a: number, d: Any) => a + d[k], 0); const n = (s: string) => r.days.filter((d: Any) => d.dayStatus === s).length; return { ...r, totals: { days: r.days.length, byStatus: { WORKED: n("WORKED"), LEAVE: n("LEAVE") }, lateDays: r.days.filter((d: Any) => d.lateMin > 0).length, leaveDays: "1.0", minutes: Object.fromEntries(["plannedMin", "workMin", "lateMin", "paidLeaveMin"].map((k) => [k, sum(k)])) }, days: r.days.map((d: Any) => ({ ...d, minutes: d })) }; }],
    ["labor.get", `/labor?day=2026-06-10&unitId=${u1}`, { day: "2026-06-10", unitId: u1 }, (v) => LAB.laborDay(cA, v, { unitId: u1, day: "2026-06-10" }, { drafts: true })],
    ["labor.get", "/labor?week=2026-06-10", { week: "2026-06-10" }, async (v) => { const r = await LAB.laborWeek(cA, v, { unitId: null, week: wk }); return { ...r, paidMinutes: r.footer.paidMinutes, money: "costSatang" in r.footer ? r.footer : null }; }],
    ["swaps.list", "/swaps", {}, async (v) => (await SWAP.listSwapsForManager(cA, v, {})).items],
    ["leaves.coverage", `/leaves/${lvE1.id}/coverage`, { leaveId: lvE1.id }, async (v) => { const r = await AVAIL.leaveDutyHints(cA, v, { leaveId: lvE1.id }); return { leaveId: lvE1.id, incomplete: false, ...r, items: r.items.map((i: Any) => ({ ...i, candidateCount: i.candidates.length, candidates: i.candidates.slice(0, 5) })) }; }],
    ["otRequests.list", "/ot-requests?from=2026-06-01&to=2027-12-31", { from: "2026-06-01", to: "2027-12-31" }, async (v) => (await OT.otRequestList(cA, v, { from: "2026-06-01", to: "2027-12-31" })).items],
    ["requests.list", "/requests", { limit: 50 }, async (v) => { const r = await INBOX.listInbox(cA, v, {}); return { ...r, items: r.items.map((x: Any) => ({ ...x, impact: x.impact && { ...x.impact, shiftsAffected: x.impact.duty?.ok ? x.impact.duty.items.length : null } })) }; }],
    ["settings.get", "/settings", {}, settingsOf, ["hasLocation", "pdpaAccepted"]],
    ["holidays.list", "/holidays?year=2026", { year: 2026 }, (v) => SET.listHolidays(cA, { year: 2026, scope: v.role === "OWNER" ? { unitIds: "*" } : { unitIds: v.unitAccess } })],
    ["law.get", "/law", {}, () => LAW.loadLawView(today)],
  ];
  const strip = (r: Any) => { const { notice: _n, truncated: _t, cut: _c, ...x } = r; return "rows" in x ? x.rows : x; };

  // ── S1 ──
  {
    const ops = Object.keys(NEW).map((id) => (REG.HR_OPS as Any[]).find((o) => o.id === id));
    ck("S1", { all: ops.every(Boolean), shape: ops.every((o) => o.method === "GET" && o.kind === "read" && o.hr.channel === "rest+tool" && !o.hr.person && o.test === SUITE), names: ops.every((o) => o.tool.name === NEW[o.id]![0] && o.action === NEW[o.id]![1]), pinned: srt(Object.keys(NEW).filter((id) => HR_PAY.includes(NEW[id]![1]))) === srt(OLD_OK), covered: Object.keys(NEW).every((id) => Q.some(([q]) => q === id)) });
  }
  // ── E1 ──
  {
    const removed = await SVC.listRemovedEmployees(cA, 501, { unitIds: "*" });
    const [e, d, a, g] = [await rest("/employees?status=ENDED&pageSize=50", K.read), await rest("/employees?pageSize=50", K.read), await rest("/employees?status=ACTIVE&pageSize=50", K.read), await rest(`/employees/${E.eEnd}`, K.read)];
    const ids = (r: Any) => (r.body.data as Any[]).map((x) => x.id);
    const t = await tool(W.owner, "hr_employees_list", { status: "ENDED" });
    ck("E1", { same: removed.length > 0 && srt(ids(e)) === srt(removed.map((x: Any) => x.id)) && ids(e).includes(E.eEnd), page: e.body.page.total === removed.length, dflt: !ids(d).includes(E.eEnd) && ids(d).includes(E.e1) && !ids(a).includes(E.eEnd), profile: g.code === "404:not_found", tool: srt((t.rows as Any[]).map((x) => x.id)) === srt(ids(e)), ended: e.body.data.every((x: Any) => x.active === false) }, `${e.code} ${JSON.stringify(e.body).slice(0, 200)}`);
  }
  // ── G1 ──
  {
    const vo = await V(W.owner);
    const bad: string[] = [];
    const cuts: string[] = [];
    for (const [id, path, args, load, skip] of Q) {
      const raw = await load(vo);
      const r = await rest(path, K.pay);
      const d1 = r.st === 200 ? diff(r.body.data, raw, skip) : [r.code];
      const t = await tool(W.owner, NEW[id]![0], args);
      const cut = t.truncated === true;
      const d2 = isErr(t) ? [t.error] : diff(strip(t), raw, skip, "", cut);
      if (cut) cuts.push(`${id}:${t.cut?.list} ${t.cut?.shown}/${t.cut?.of}`);
      if (cut !== (typeof t.cut?.list === "string" && typeof t.cut?.message === "string")) bad.push(`${id}: cut without saying which list`);
      if (d1.length || d2.length) bad.push(`${id} rest:${d1.slice(0, 2)} tool:${d2.slice(0, 2)}`);
      const n = Array.isArray(r.body.data) ? r.body.data.length : 1;
      if (!n) bad.push(`${id}:empty (vacuous)`);
    }
    console.log(`   tool answers cut at 8 KB: ${cuts.join(" · ") || "none"}`);
    const [lf, co, sw, otr, rq, st, cv, we, rc] = [await tool(W.owner, "hr_lifecycle_get", { employeeId: E.e1 }), await tool(W.owner, "hr_corrections_list"), await tool(W.owner, "hr_swaps_list"), await tool(W.owner, "hr_ot_requests_list", { from: today, to: today }), await tool(W.owner, "hr_requests_list", { type: "ADJUSTMENT" }), (await rest("/settings", K.pay)).body.data, (await rest(`/leaves/${lvE1.id}/coverage`, K.pay)).body.data, (await rest(`/work-entries?employeeId=${E.e1}&month=2026-06`, K.pay)).body.data, (await rest("/attendance/recompute-needed", K.pay)).body.data];
    const k = (await rest(`/employees/${E.e1}/lifecycle`, K.pay)).body.data;
    const end = await rest(`/employees/${E.eEnd}/lifecycle`, K.pay);
    const weNo = (await rest(`/work-entries?employeeId=${E.e1}&month=2026-06`, K.noLv)).body.data;
    ck("G1", {
      equal: bad.length === 0, texts: lf.notes?.[0]?.body === X.nBody && co.rows[0].reason === X.corr && sw.rows[0].reason === X.swap && otr.rows[0].reason === X.ot && rq.items[0].detail.note === X.adj,
      key: !("noteCount" in k) && !("notes" in k), ended: end.st === 200 && end.body.data.offboard?.endDate === "2026-05-31" && end.body.data.offboarding.length === 1 && !("reasonCode" in end.body.data.offboard),
      site: st.clockSites.some((s: Any) => s.unitId === u1 && s.hasLocation && s.pdpaAccepted) && st.clockSites.some((s: Any) => s.unitId === u2 && !s.hasLocation), msg: st.lineNotify.enabled && st.lineNotify.monthlyCap === 150,
      cover: cv.items.length === 1 && cv.items[0].candidates.some((c: Any) => c.employeeId === E.eS), leaveName: we.days[1].leaveLabel?.includes(tag) && weNo.days[1].leaveLabel === "ลา", orphan: rc.count >= 2,
    }, bad.slice(0, 4).join(" | "));
  }
  // ── G2 G3 ──
  {
    const all = async (w: Any) => Object.fromEntries(await Promise.all(Q.filter(([id]) => /list|due|recompute/.test(id)).map(async ([id, , args]) => [id, await tool(w, NEW[id]![0], args)] as const))) as Record<string, Any>;
    const leak: string[] = [];
    const nm = `บุษบา ${tag}`;
    for (const w of [W.mgrA, W.hrA, W.payA]) for (const [id, r] of Object.entries(await all(w))) if (isErr(r) || JSON.stringify(r).includes(E.e2) || JSON.stringify(r).includes(nm)) leak.push(`${w.name}:${id}:${JSON.stringify(r).slice(0, 80)}`);
    const seen = await all(W.mgrA);
    const has = (id: string) => JSON.stringify(seen[id]).includes(E.e1);
    const hol = seen["holidays.list"].rows as Any[];
    const e2: [string, Any][] = [["hr_schedule_get", { employeeId: E.e2 }], ["hr_lifecycle_get", { employeeId: E.e2 }], ["hr_line_link_get", { employeeId: E.e2 }], ["hr_punches_list", { employeeId: E.e2, from: "2026-06-01", to: "2026-06-02" }], ["hr_work_entries_days", { employeeId: E.e2, month: "2026-06" }], ["hr_leaves_coverage", { leaveId: lv2 }], ["hr_swaps_list", { unitId: u2 }], ["hr_requests_list", { unitId: u2 }]];
    const wrong: string[] = [];
    for (const [n, a] of e2) {
      const r = await tool(W.mgrA, n, a);
      const x = await tool(W.mgrA, n, Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v === E.e2 || v === lv2 || v === u2 ? RAND : v])));
      if (!isErr(r) || canon(r) !== canon(x)) wrong.push(`${n}:${JSON.stringify(r).slice(0, 60)}`);
    }
    const [lb, lbx] = [await tool(W.payA, "hr_labor_get", { day: "2026-06-10", unitId: u2 }), await tool(W.payA, "hr_labor_get", { day: "2026-06-10", unitId: RAND })];
    ck("G2", { labor: isErr(lb) && canon(lb) === canon(lbx) && !isErr(await tool(W.payA, "hr_labor_get", { week: wk })) && isErr(await tool(W.mgrA, "hr_labor_get", { week: wk })), leak: leak.length === 0, own: ["lifecycle.due", "attendance.recomputeNeeded", "corrections.list", "swaps.list", "otRequests.list", "requests.list"].every(has), hol: hol.length === 1 && hol[0].unitId === null, e2: wrong.length === 0, e1: !isErr(await tool(W.mgrA, "hr_punches_list", { employeeId: E.e1, from: "2026-06-01", to: "2026-06-30" })) }, `${leak.slice(0, 3)} ${wrong.slice(0, 3)} ${canon(hol).slice(0, 100)}`);
    const [a, b, end, sA_, sH, swm, swh] = [await tool(W.mgrA, "hr_lifecycle_get", { employeeId: E.e1 }), await tool(W.hrA, "hr_lifecycle_get", { employeeId: E.e1 }), await tool(W.mgrA, "hr_lifecycle_get", { employeeId: E.eEnd }), await tool(W.mgrA, "hr_settings_get"), await tool(W.hrA, "hr_settings_get"), await tool(W.mgrA, "hr_swaps_list"), await tool(W.hrA, "hr_swaps_list")];
    ck("G3", { mgr: a.notes === null && a.noteCount === null && a.onboarding?.length === 2, hr: b.notes?.[0]?.title === X.nTitle, off: end.offboard && end.offboard.note === null && end.offboard.reasonCode === null, set: sA_.clockSites === null && sA_.lifecycle === null && sA_.overtime === null && sA_.normalMinutesPerDay > 0, setHr: sH.clockSites?.length === 1 && sH.clock === null && sH.lifecycle !== null, swap: !("reason" in swm.rows[0]) && swh.rows[0].reason === X.swap }, JSON.stringify([a, end, sA_]).slice(0, 300));
    const no: string[] = [];
    for (const w of [W.staff, W.fake]) for (const [id, , args] of Q) if (!isErr(await tool(w, NEW[id]![0], args)) && !(w === W.fake && id === "x")) no.push(`${w.name}:${id}`);
    ck("G4", { none: no.length === 0 }, no.join());
  }
  // ── P1 ──
  {
    await unlimit();
    const money = /"(amountSatang|costSatang|wageSatang|ssoSatang|salesSatang|segments)":(?!null)/;
    const paths = ["/ot-requests?from=2026-06-01&to=2026-06-30", `/labor?day=2026-06-10&unitId=${u1}`, "/labor?week=2026-06-08", "/requests"];
    const acts = ["hr.api.ot.read", "hr.api.labor.read", "hr.api.requests.read"];
    const n = async () => (await Promise.all(acts.map(audits))).map((x) => x.length);
    const n0 = await n();
    const blind = [];
    for (const p of paths.filter((x) => !x.startsWith("/labor"))) blind.push(await rest(p, K.read));
    const lab = await rest("/labor?week=2026-06-08", K.read);
    const mgr = [await tool(W.mgrA, "hr_ot_requests_list", { from: "2026-06-01", to: "2026-06-30" }), await tool(W.mgrA, "hr_requests_list", { limit: 50 })];
    const n1 = await n();
    const see = [];
    for (const p of paths) see.push(await rest(p, K.pay));
    const n2 = await n();
    const [po, pr] = [await tool(W.payA, "hr_ot_requests_list", { from: "2026-06-01", to: "2026-06-30" }), await tool(W.payA, "hr_requests_list", { type: "ADJUSTMENT" })];
    const last = (await audits("hr.api.ot.read"))[0];
    ck("P1", {
      labor: lab.code === "403:scope_missing", key: blind.every((r) => r.st === 200 && !money.test(r.text) && !/ADJUSTMENT|CERT/.test(r.text)), mgr: mgr.every((r) => !isErr(r) && !money.test(JSON.stringify(r)) && !(r.items ?? []).some((x: Any) => ["ADJUSTMENT", "CERT"].includes(x.type))), quiet: canon(n1) === canon(n0),
      pay: see.every((r) => r.st === 200 && money.test(r.text)) && see[3]!.body.data.items.some((x: Any) => x.type === "CERT"), audit: canon(n2) === canon([n1[0]! + 1, n1[1]! + 2, n1[2]! + 1]),
      payA: po.rows.length === 1 && po.rows[0].amountSatang === 37_500 && pr.items.length === 1 && pr.items[0].detail.amountSatang === 123_400, who: last.actorType === "USER" && last.actorId === W.payA.id && !JSON.stringify(last.after).includes("37500"),
    }, `${n0} ${n1} ${n2} ${blind.map((r) => r.code)} ${see.map((r) => `${r.code}${money.test(r.text)}`)} ${JSON.stringify([po, pr]).slice(0, 200)}`);
  }
  // ── N1 K1 ──
  {
    await unlimit();
    const per = (id: string) => [`/employees/${id}/schedule`, `/employees/${id}/lifecycle`, `/employees/${id}/line`, `/employees/${id}/punches?from=2026-06-01&to=2026-06-02`, `/work-entries?employeeId=${id}&month=2026-06`];
    const bytes = (r: Any) => canon({ ...r.body.error });
    const bad: string[] = [];
    const unk = await Promise.all(per(RAND).map((p) => rest(p, K.pay)));
    for (const id of [E.eB, E.eX, E.eEnd]) for (const [i, p] of per(id).entries()) {
      if (id === E.eEnd && i === 1) continue; // lifecycle answers for former employees (offboarding) — G1
      const r = await rest(p, K.pay);
      if (r.code !== "404:not_found" || bytes(r) !== bytes(unk[i])) bad.push(`${p}=${r.code}`);
    }
    for (const l of [S.lX, lvOwn, RAND]) if ((await rest(`/leaves/${l}/coverage`, K.pay)).code !== "404:not_found") bad.push(`coverage ${l}`);
    for (const p of ["/labor?day=2026-06-10&", "/swaps?", "/requests?"]) for (const u of [uB, RAND]) if ((await rest(`${p}unitId=${u}`, K.pay)).code !== "404:not_found") bad.push(`${p}${u}`);
    const v422 = [`/employees/${E.e1}/punches?from=2026-06-10&to=2026-06-01`, `/employees/${E.e1}/punches?from=2026-01-01&to=2026-06-01`, `/employees/${E.e1}/punches?from=2026-02-31&to=2026-03-01`, "/labor", "/labor?day=2026-06-10&week=2026-06-08", "/requests?cursor=%00", "/requests?limit=51", "/ot-requests?status=x", "/holidays?year=1", "/settings?x=1", `/work-entries?employeeId=${E.e1}&month=2026-13`];
    for (const p of v422) { const r = await rest(p, K.pay); if (r.code !== "422:validation") bad.push(`${p}=${r.code}`); }
    ck("N1", { all: bad.length === 0, unk: unk.every((r) => r.code === "404:not_found") }, bad.slice(0, 6).join(" "));
    await unlimit();
    const scope: string[] = [];
    for (const [id, path] of Q) {
      const need = NEW[id]![1];
      const k = miss[need] as K;
      const r = await rest(path, k);
      const t = await tool(k, NEW[id]![0], Q.find(([q]) => q === id)![2]);
      if (r.code !== "403:scope_missing" || !isErr(t)) scope.push(`${id}=${r.code}`);
    }
    const oth: string[] = [];
    for (const [id, path] of Q) { const r = await rest(path, K.other); if (r.text.includes(E.e1) || (/\{/.test((REG.HR_OPS as Any[]).find((o) => o.id === id).path) && r.st !== 404)) oth.push(`${id}=${r.code}`); }
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "MANAGER" } });
    const dem: string[] = [];
    for (const [id, path] of Q) { const r = await rest(path, K.pay); if (r.code !== "403:forbidden") dem.push(`${id}=${r.code}`); }
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.owner.id }, data: { role: "OWNER" } });
    ck("K1", { scope: scope.length === 0, other: oth.length === 0, demoted: dem.length === 0 }, `${scope.slice(0, 4)} | ${oth.slice(0, 4)} | ${dem.slice(0, 4)}`);
  }
  // ── L1 H1 ──
  {
    await unlimit();
    const bad: string[] = [];
    for (const [id, path] of Q) for (const k of [K.old, K.oldPay]) {
      const r = await rest(path, k);
      if (r.code !== (OLD_OK.includes(id) ? "200" : "403:scope_missing")) bad.push(`${id}=${r.code}`);
    }
    ck("L1", { all: bad.length === 0 }, bad.slice(0, 5).join(" "));
    const actor = AIA.aiMemberActor(TA, W.owner.id, await mem(W.owner));
    const room = (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc room" } })).id;
    await P.aiRoom.create({ data: { tenantId: TA, conversationId: room, startedById: W.owner.id, title: "qc room" } });
    const calls: [string, Any, boolean][] = [["hr_labor_get", { week: wk }, true], ["hr_ot_requests_list", {}, true], ["hr_requests_list", {}, true], ["hr_requests_list", { type: "ADJUSTMENT" }, true], ["hr_requests_list", { type: "CERT" }, true], ["hr_lifecycle_get", { employeeId: E.e1 }, true], ["hr_requests_list", { type: "SWAP" }, false], ["hr_swaps_list", {}, false], ["hr_corrections_list", {}, false], ["hr_settings_get", {}, false], ["hr_law_get", {}, false], ["hr_work_entries_days", { employeeId: E.e1, month: "2026-06" }, false]];
    const off: string[] = [];
    for (const [n, a, refused] of calls) {
      const inRoom = J(await TOOLS.runTool({ tenantId: TA, actor, conversationId: room, systemId: sA }, n, a));
      if (/corrections|swaps/.test(n) && (canon(inRoom.withheld?.fields) !== canon(["reason"]) || /"reason":/.test(JSON.stringify(inRoom.rows)) || !inRoom.rows.length)) off.push(`${n}: reason in the room`);
      if (isErr(inRoom) !== refused || (refused && !/แชทส่วนตัว/.test(inRoom.error)) || isErr(await tool(W.owner, n, a))) off.push(`${n}:${JSON.stringify(inRoom).slice(0, 80)}`);
    }
    ck("H1", { all: off.length === 0 }, off.slice(0, 3).join(" | "));
  }
  // ── Q1 ──
  {
    await unlimit();
    const full = (await rest("/requests", K.pay)).body.data;
    const rd = (await rest("/requests", K.read)).body.data;
    const nl = (await rest("/requests", K.noLv)).body.data;
    const walk: string[] = [];
    let cur: string | null = null;
    for (let i = 0; i < 40; i++) {
      const d: Any = (await rest(`/requests?limit=2${cur ? `&cursor=${cur}` : ""}`, K.read)).body.data;
      walk.push(...d.items.map((x: Any) => x.id));
      if (!(cur = d.nextCursor)) break;
    }
    const kinds = (d: Any) => [...new Set((d.items as Any[]).map((x) => x.type))];
    const codes = [await rest("/requests", K.old), await rest("/requests?type=ADJUSTMENT", K.read), await rest("/requests?type=LEAVE", K.noLv)].map((r) => r.code);
    ck("Q1", {
      full: srt(kinds(full)) === srt(["LEAVE", "OT", "SWAP", "CORRECTION", "ADJUSTMENT", "CERT"]), read: srt(kinds(rd)) === srt(["LEAVE", "OT", "SWAP", "CORRECTION"]) && rd.counts.total === rd.items.length && !("ADJUSTMENT" in rd.counts) && !("CERT" in rd.counts), noLeave: !kinds(nl).includes("LEAVE") && !("LEAVE" in nl.counts),
      walk: walk.length === rd.items.length && canon(walk) === canon(rd.items.map((x: Any) => x.id)), codes: codes.every((c) => c === "403:scope_missing"), own: !full.items.some((x: Any) => x.employeeId === E.eOwn), one: (await rest("/requests?type=OT", K.read)).body.data.items.every((x: Any) => x.type === "OT"),
    }, `${kinds(full)} | ${kinds(rd)} | ${walk.length}/${rd.items.length} | ${codes}`);
  }
  // ── C1 ──
  {
    await unlimit();
    await P.hrEmployee.update({ where: { id: E.e2 }, data: { name: `=HYPERLINK("http://x","a,b") ${tag}` } });
    await P.hrEmployee.update({ where: { id: E.eS }, data: { name: `＝1+1 ${tag}` } });
    for (const e of [E.e1, E.e2, E.eS]) await P.hrAttendanceDay.create({ data: { ...base, employeeId: e, unitId: u1, date: dbDate("2026-06-10"), slotKey: `ros:csv${e.slice(-6)}`, status: "LATE", lateMin: 5, workedMin: 475, judgedAt: new Date() } });
    const vo = await V(W.owner);
    const get = (r: string, k: K, p = "2026-06") => rest(`/reports/${r}?period=${p}`, k, "text/csv");
    const n0 = (await audits("hr.api.report.export")).length;
    const bad: string[] = [];
    for (const [r, p] of [["time", "2026-06"], ["payroll-month", "2026-06"], ["leave", "2031"]] as const) {
      const c = await get(r, K.pay, p);
      const f = await REP.exportReport(cA, vo, { report: r, period: p, format: "csv" });
      const want = f.ok ? CSV.parseCsv(Buffer.from(f.bytes).toString("utf8")) : null;
      const got = CSV.parseCsv(c.text);
      if (c.st !== 200 || !/^text\/csv/.test(c.ct) || !want || want.rows.length < (r === "time" ? 3 : 1) || canon(got) !== canon(want)) bad.push(`${r}:${c.code}:${f.reason ?? ""}:${canon(got).slice(0, 120)} <> ${canon(want).slice(0, 120)}`);
    }
    const [tax, taxJ, otB, otP, no, js] = [await get("tax-month", K.pay), await rest("/reports/tax-month?period=2026-06", K.pay), await get("ot", K.read), await get("ot", K.pay), await get("payroll-month", K.read), await rest("/reports/time?period=2026-06", K.read)];
    const time = (await get("time", K.pay)).text;
    const names = CSV.parseCsv(time).rows.flat().filter((x: string) => x.includes("HYPERLINK") || x.includes("＝"));
    const head = (t: string) => CSV.parseCsv(t).headers as string[];
    const ex = await audits("hr.api.report.export");
    ck("C1", {
      same: bad.length === 0, tax: !/เลขประจำตัว/.test(head(tax.text).join()) && head(tax.text).length === taxJ.body.data.columns.length && !tax.text.includes(SEC.nid), ot: !/บาท/.test(head(otB.text).join()) && /บาท/.test(head(otP.text).join()),
      inj: names.length === 2 && names.every((x: string) => x.startsWith("'")), scope: no.code === "403:scope_missing", json: js.st === 200 && !!js.body.data.rows, audit: ex.length === n0 + 7 && ex[0].actorId === K.pay.id && ex[0].after.format === "CSV" && !JSON.stringify(ex[0].after).includes(tag),
    }, `${bad.slice(0, 2)} names=${names} export=${ex.length - n0}`);
  }
  // ── M1 ──
  {
    await unlimit();
    let id = 0;
    const call = async (k: K, name: string, args: Any) => {
      const r: Response = await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method: "tools/call", params: { name, arguments: { ...args, intent: "qc" } } }) }));
      const s = await r.text();
      const v = J(s).result ?? J(s);
      OUT.push({ who: "key", at: `mcp:${name}`, v: v.structuredContent ?? null, s });
      return v;
    };
    const noNull = (v: Any): Any => (Array.isArray(v) ? v.map(noNull) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, noNull(x)])) : v);
    const bad: string[] = [];
    for (const n of ["schedule.get", "lifecycle.due", "corrections.list", "swaps.list", "leaves.coverage", "holidays.list"]) {
      const [, path, args] = Q.find(([q]) => q === n)!;
      const m = await call(K.read, NEW[n]![0], args);
      const r = await rest(path, K.read);
      if (m.isError !== false || canon(noNull(strip(m.structuredContent ?? {}))) !== canon(noNull(r.body.data))) bad.push(`${n}:${JSON.stringify(m).slice(0, 120)}`);
    }
    const [m1, m2, m3] = [await call(K.read, "hr_ot_requests_list", { from: "2026-06-01", to: "2026-06-30" }), await call(K.read, "hr_requests_list", { type: "ADJUSTMENT" }), await call(K.pay, "hr_ot_requests_list", { from: "2026-06-01", to: "2026-06-30" })];
    ck("M1", { same: bad.length === 0, blind: m1.isError === false && m1.structuredContent.rows.every((x: Any) => !x.amountSatang), adj: m2.isError === true, pay: m3.structuredContent.rows.some((x: Any) => x.amountSatang === 37_500) }, bad.slice(0, 3).join(" | "));
  }
  // ── F1 ──
  {
    const pii = [...HR_FORBIDDEN_DTO_KEYS.filter((k) => k !== "reason" && k !== "note"), "addressLine", "birthDate", "hasPin", "bankMasked", "href", "filedBy", "filedById", "centerLat", "centerLng", "deviceLogout", "chatContactId", "requestedByUserId", "authorUserId", "approvedByName", "photoRequired"];
    const texts = ["reason", "note", "notes", "reasonCode", "body"];
    const hits: string[] = [];
    const walk = (v: Any, w: string, ex: string[]): void => {
      if (Array.isArray(v)) v.forEach((x) => walk(x, w, ex));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (BAD_KEY(k, ex) && k !== "notice" && hits.push(`${w}.${k}`), k !== "values" && walk(x, w, ex));
    };
    for (const o of OUT) {
      walk(o.v, `${o.who}:${o.at}`, o.who === "key" ? [...pii, ...texts.filter((t) => t !== "notes" || !o.at.startsWith("/reports/"))] : pii); // report "notes" = fixed texts of the report itself
      for (const [k, s] of Object.entries({ ...SEC, site: X.site, hol: X.hol, ...(o.who === "key" ? { ...X } : {}) })) if (o.s.includes(String(s))) hits.push(`${o.who}:${o.at}~${k}`);
    }
    const control = OUT.some((o) => o.who === "person" && o.s.includes(X.nBody));
    ck("F1", { clean: hits.length === 0, many: OUT.length > 150, control }, `${OUT.length} outputs · ${[...new Set(hits)].slice(0, 8)}`);
  }
  void runA;
}

let crashed = "";
try {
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
