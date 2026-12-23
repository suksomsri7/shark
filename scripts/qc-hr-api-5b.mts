// QC — HRAPI-5-FIX: settings ops, second suite — real money of an open pay period, side doors, cross-branch confirm, card forgery, coordinates
//   T1–T10 = the missing tests of the independent review (ledger/wo-notes/hrapi-5-fix.md). Same doors as qc-hr-api-5: REST route · runTool → executeProposal · MCP.
// Run: bash scripts/iso.sh bash scripts/qc4.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-5b.mts
import { type Any, type Base, type Sev, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, rd, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { punchServiceUse } from "./hr-api-ratchet.mjs";

const SUITE = "qc-hr-api-5b";
const SLUG_PREFIX = "qc-hr-api5b-";
const CHECKS = `
T1a|[money] holiday: the draft payroll run of an open month keeps its total after the key was refused (403) and after it proposed; the owner confirms ⇒ the recomputed run pays holiday work; delete through the same path takes it away again
T1b|[money] sick-leave quota: refused key ⇒ a 3-day sick leave approved afterwards is fully paid; owner confirms quota 1 ⇒ the twin employee's same leave is paid 1 day, the run pays him less
T1c|[money] late grace: refused key ⇒ the late deduction of the open month is unchanged; owner confirms (card says how many closed days must be recomputed) ⇒ after recomputing the deduction is gone
T2|[money] side doors for a key: archive, create the same name unpaid, create an unpaid type for one branch, legal preset with other values ⇒ 403 human_confirmation_required, leave types unchanged · the preset as it is ⇒ 200
T3|the owner proposes a change of a branch-2 row in a shared room, the manager of branch 1 presses confirm ⇒ refused (SCOPE), PENDING, nothing written — every row op + the clock-in point
T4|moving a row: unitId is not a field of shifts.update / leavePolicies.update (422) · holidays.update to another branch or to the whole shop ⇒ refused for a branch manager at propose and at confirm · branch of another shop ⇒ refused
T5|blank ids: unitId " " and a blank path id ⇒ 422, no shop-wide row appears · real ids (cuid, uuid) pass
T6|PDPA: first switch-on of the shop-wide point, and of branch 2 after branch 1 was acknowledged ⇒ 403 both
T7|locks of the service: paid switch with approved leave in an approved month, quota below what was used ⇒ FAILED with the reason, nothing written
T8|lifecycle: a key cannot switch autoRevokePin / revokeAppAccess off over REST (403), can propose it, other fields stay direct
T9|card: typed names stay inside « », cannot imitate another line; control characters, line breaks and | are refused; overnight shift, 00:00 and total hours are written out; one line per checklist item with its position; reorder is told
T10|coordinates: absent from McpCallLog, card refused in a shared room and shown in the own chat, same answer for a right and a wrong guess
N8|clock-in point over REST by a key: not requiring the location, wider radius, weaker accuracy, touching a set location ⇒ 403 · tightening and on/off after the notice ⇒ 200
N1|cards: archive says how many coming roster entries / waiting leave requests use the item · paid switch counts approved leave of open months and goes stale when one is added · preset lists every day with its name
N3|a failed save of the labour settings is 503 (not 422) · unknown LINE branch is 404
R1|[static] no HR op file imports hr/clock or calls a punch-creating service (with positive controls)
Z1|no residue
`.trim().split("\n").map((l) => [`API5B-${l.split("|")[0]}`, "HRAPI-5-FIX", "CRITICAL" as Sev, "GREEN" as Base, l.split("|")[1]!] as const);
const { chk, finish } = makeRegistry(SUITE, "API5B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1200));

const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const imp = async (m: string) => (await import(m)) as Any;
const RT = await imp("@/app/api/v1/hr/[...path]/route");
const MCP = await imp("@/app/api/v1/mcp/route");
const TOOLS = await imp("@/lib/ai/tools");
const PROPS = await imp("@/lib/ai/proposals");
const AIA = await imp("@/lib/ai/actor");
const CONV = await imp("@/lib/ai/conversation-owner");
const SC = await imp("@/lib/api-keys/scopes");
const AK = await imp("@/lib/api-keys/service");
const REG = await imp("@/lib/modules/hr/api/registry");
const OPT = await imp("@/lib/modules/hr/api/op");
const SHARED = await imp("@/lib/modules/hr/api/ops/settings-shared");
const SET = await imp("@/lib/modules/hr/settings");
const CLK = await imp("@/lib/modules/hr/clock-settings");
const PAY = await imp("@/lib/modules/hr/payroll");
const SVC = await imp("@/lib/modules/hr/service");
const WE = await imp("@/lib/modules/hr/work-entries");
const ATT = await imp("@/lib/modules/hr/attendance-pay");
const JG = await imp("@/lib/modules/hr/judge");
const T = (await imp("@/lib/modules/hr/ai-rules")).HR_AI_TEXT.th;
const LABOR = (await imp("@/lib/modules/hr/labor-rules")).LABOR_TEXT;
const sysSvc = await imp("@/lib/modules/system/service");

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
const HUMAN = "403:human_confirmation_required";
const LAT = 13.456789;
const LNG = 100.987654;

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, u1, u2, uB, U } = S;
  const A = (await sysSvc.createSystem(TA, "HR", `ตั้งค่า ${tag}`)).id as string;
  await P.approvalPolicy.updateMany({ where: { tenantId: TA }, data: { active: false } }); // leave is decided directly in this suite
  const own = { userId: U.owner.id, role: "OWNER", unitAccess: [], permissions: {} };
  const mgr1 = await fx.mkUser(TA, "mgr1", `QC API5B mgr1 ${tag}`, "MANAGER", [u1], { "hr.employee.create": true });
  const bundle = (i: string) => (SC.API_SCOPE_BUNDLES as Any[]).find((x) => x.id === i).scopes as string[];
  const mkKey = async (s: string) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API5B ${s.slice(-4)} ${tag}`, { scopes: bundle("hr-admin"), systemId: s, createdById: U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes: bundle("hr-admin"), sys: s };
  };
  const K = await mkKey(A);
  type Key = typeof K;
  // ── doors ──
  let n = 0;
  const rest = async (k: Key, method: string, path: string, body: unknown = {}) => {
    if (++n % 30 === 0) await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%${k.id}`);
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json", "idempotency-key": `api5b-${tag}-${n}` }, body: JSON.stringify(body) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
    const b = J(await r.text());
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, data: b?.data, err: b?.error };
  };
  const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const convs = new Map<string, string>();
  const room = async (who: Any, others: Any[]) => {
    const cv = (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor: AIA.aiMemberActor(TA, who.id, await mem(who)) }), tenantId: TA, title: "qc api5b room" } })).id as string;
    const r = await P.aiRoom.create({ data: { tenantId: TA, conversationId: cv, startedById: who.id, title: "qc room" } });
    for (const x of others) await P.aiRoomMember.create({ data: { tenantId: TA, roomId: r.id, userId: x.id, addedById: who.id, seeHistory: true } });
    return cv;
  };
  const tool = async (who: Any, name: string, args: Any, conv?: string) => {
    const actor = who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who));
    if (!convs.has(who.id)) convs.set(who.id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api5b" } })).id);
    return J(await TOOLS.runTool({ tenantId: TA, actor, conversationId: conv ?? convs.get(who.id), systemId: who.sys ?? A }, name, args));
  };
  const isErr = (r: Any) => typeof r?.error === "string";
  const confirm = async (w: Any, id: string) => {
    const o = { userId: w.id };
    const r = await PROPS.executeProposal(await mem(w), { tenantId: TA }, id, o);
    return r.needsSecondConfirm ? PROPS.executeProposal(await mem(w), { tenantId: TA }, id, { ...o, confirm2x: true }) : r;
  };
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id: id ?? "" } }) as Promise<Any>;
  const card = async (r: Any) => String((await prop(r.proposalId))?.summary ?? `!${JSON.stringify(r)}`);
  const state = async (s = A) => {
    const w = { where: { systemId: s }, orderBy: { id: "asc" } };
    const drop = (rows: Any[]) => rows.map(({ updatedAt: _u, ...r }) => r);
    return canon([drop(await P.hrShift.findMany(w)), drop(await P.hrLeavePolicy.findMany(w)), drop(await P.hrHoliday.findMany(w)), drop(await P.hrClockSite.findMany(w)), (await P.appSystem.findFirst({ where: { id: s } })).settings]);
  };
  const wipe = async () => {
    for (const m of ["hrLeave", "hrRosterEntry", "hrShift", "hrLeavePolicy", "hrHoliday", "hrClockSite"]) await P[m].deleteMany({ where: { systemId: A } });
    await P.appSystem.update({ where: { id: A }, data: { settings: {} } });
  };
  const shift = async (unitId: string | null, name: string, o: Any = {}, s = A) => (await P.hrShift.create({ data: { tenantId: TA, systemId: s, unitId, name, startMin: 480, endMin: 1020, breakMin: 60, ...o } })).id as string;
  const policy = async (unitId: string | null, name: string, o: Any = {}, s = A) => (await P.hrLeavePolicy.create({ data: { tenantId: TA, systemId: s, unitId, category: "PERSONAL", name, quotaDays: "10", paid: true, ...o } })).id as string;
  const holiday = async (unitId: string | null, day: string, s = A) => (await P.hrHoliday.create({ data: { tenantId: TA, systemId: s, unitId, date: dbDate(day), name: `หยุด ${day}`, kind: "SHOP" } })).id as string;
  const emp = (s: string, name: string, o: Any = {}) => fx.mkEmp(TA, s, `${name} ${tag}`, { unitId: u1, startDate: "2025-01-01", ...o }) as Promise<string>;

  // ═════════════ T1 — real money: engine 2, one closed past month ═════════════
  {
    const M = (await sysSvc.createSystem(TA, "HR", `เงินจริง ${tag}`)).id as string;
    const cM = { tenantId: TA, systemId: M };
    const kM = await mkKey(M);
    const LAWJ = J(rd("scripts/fixtures/hr-h3.4-vectors.json")).law;
    for (const kind of ["SSO", "TAX_BRACKET", "DEDUCTION"]) await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2026-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc hr api 5b', 'QC', now())`, `${SLUG}-${kind}`, kind, JSON.stringify(LAWJ[kind]));
    const eng = await PAY.setPayrollEngine(cM, own, { engineVersion: 2 });
    if (!eng.ok) throw new Error(`engine2: ${eng.reason}`);
    const MONTH = "2026-10";
    const D = (d: number) => `${MONTH}-${String(d).padStart(2, "0")}`;
    const bk = (d: string, t: string) => new Date(`${d}T${t}:00+07:00`);
    const now = new Date();
    const sh = await shift(null, "เช้า", { startMin: 480, endMin: 960, breakMin: 0, graceMin: 15 }, M);
    const work = async (e: string, d: string, i: string, o: string, sid = sh) => {
      const r = (await P.hrRosterEntry.create({ data: { ...cM, employeeId: e, date: dbDate(d), shiftId: sid, unitId: u1, startMin: 480, endMin: 960, breakMin: 0, crossesMidnight: false, published: true, publishedAt: now, source: "MANUAL" } })).id;
      for (const [kind, at] of [["IN", i], ["OUT", o]]) await P.hrAttendance.create({ data: { ...cM, employeeId: e, kind, at: bk(d, at!), rosterEntryId: r, source: "KIOSK" } });
    };
    const worker = await emp(M, "ทำวันหยุด"); // engine 2 takes monthly staff only: work on a public holiday adds one day of pay (ม.62)
    const [sick1, sick2, late] = [await emp(M, "ป่วยหนึ่ง"), await emp(M, "ป่วยสอง"), await emp(M, "มาสาย")];
    for (const e of [worker, sick1, sick2, late]) await P.hrSalaryProfile.create({ data: { ...cM, employeeId: e, baseSalarySatang: 3_000_000, ssoEligible: false, personalDeductionJson: { spouse: false, children: 0 } } });
    for (const d of [5, 6, 7]) await work(worker, D(d), "08:00", "16:00");
    for (const d of [5, 6]) await work(late, D(d), "08:40", "16:00");
    const sick = await policy(null, "ลาป่วย", { category: "SICK", quotaDays: "30" }, M);
    const days = await WE.finalizeWorkEntryDays(cM, own, { periodKey: MONTH }, { now });
    const run = await PAY.createPayrollRunV2(cM, own, { periodKey: MONTH, payDate: bk(D(31), "12:00") }, { now, actor: { userId: U.owner.id, isOwner: true } });
    const re = () => PAY.recomputeDraftRun(cM, run.id, { userId: U.owner.id, isOwner: true }, { viewer: own, now });
    const gross = async () => Object.fromEntries(((await P.hrPayrollItem.findMany({ where: { runId: run.id } })) as Any[]).map((x) => [x.employeeId, x.grossSatang as number]));
    const recalc = async () => {
      const r = await re();
      return { ok: r.ok, note: r.reason ?? r.note, g: await gross() };
    };
    const g0 = await gross();
    // a) a public holiday on a day the employee worked
    const HOL = { date: D(6), name: "วันหยุดทดสอบ", kind: "PUBLIC" };
    const a1 = await rest(kM, "POST", "/holidays", HOL);
    const a2 = await rest(kM, "POST", "/holidays/preset", { year: 2026 });
    const p = await tool(kM, "hr_holidays_create", HOL);
    const w1 = await recalc();
    const y = await confirm(U.owner, p.proposalId);
    const w2 = await recalc();
    const hol = (await P.hrHoliday.findFirst({ where: { systemId: M } }))?.id as string;
    const d1 = await rest(kM, "DELETE", `/holidays/${hol}`);
    const d2 = await rest(kM, "PATCH", `/holidays/${hol}`, { kind: "SHOP" });
    const w3 = await recalc();
    const pd = await tool(kM, "hr_holidays_delete", { holidayId: hol });
    const yd = await confirm(U.owner, pd.proposalId);
    const w4 = await recalc();
    const all = [w1, w2, w3, w4].every((x) => x.ok);
    ck("T1a", {
      run: run.ok && g0[worker] === 3_000_000, refused: [a1, a2, d1, d2].every((x) => x.code === HUMAN), sameAfterKey: all && canon(w1.g) === canon(g0), card: /งวดเงินเดือนที่ยังไม่อนุมัติ/.test(await card(p)),
      paidAfterOwner: y.ok && w2.g[worker] === 3_100_000, keyCannotRemove: canon(w3.g) === canon(w2.g), removed: yd.ok && canon(w4.g) === canon(g0),
    }, `${JSON.stringify([days, run, a1.code, d1.code, y, yd])} gross ${g0[worker]} → ${w1.g[worker]} → ${w2.g[worker]} → ${w3.g[worker]} → ${w4.g[worker]} ${[w1, w2, w3, w4].map((x) => (x.ok ? "" : x.note)).join()}`);
    // b) sick quota
    const leave = async (e: string) => {
      const l = await SVC.requestLeave(cM, { employeeId: e, type: "SICK", policyId: sick, fromDate: D(12), toDate: D(14), actorUserId: U.owner.id });
      const row = await P.hrLeave.findFirst({ where: { id: l.id } });
      if (row.status !== "APPROVED") await SVC.decideLeave(cM, l.id, "APPROVED", U.owner.id);
      return (await P.hrLeave.findFirst({ where: { id: l.id } })).status as string;
    };
    const path = `/leave-policies/${sick}`;
    const b1 = [await rest(kM, "PATCH", path, { quotaDays: 1 }), await rest(kM, "PATCH", path, { quotaDays: null }), await rest(kM, "PATCH", path, { category: "OTHER" })];
    const pq = await tool(kM, "hr_leave_policies_update", { policyId: sick, quotaDays: 1 });
    const l1 = await leave(sick1);
    const yq = await confirm(U.owner, pq.proposalId);
    const l2 = await leave(sick2);
    const wq = await recalc();
    const cardQ = await card(pq);
    ck("T1b", { refused: b1.every((x) => x.code === HUMAN), leaves: l1 === "APPROVED" && l2 === "APPROVED", law: /คำเตือนกฎหมาย/.test(cardQ) && /30 วัน → 1 วัน/.test(cardQ), confirmed: yq.ok, full: wq.ok && wq.g[sick1] === 3_000_000, less: (wq.g[sick2] ?? 0) === 3_000_000 - 200_000 }, `${b1.map((x) => x.code)} ${l1} ${l2} ${JSON.stringify(yq)} ${wq.note} ${wq.g[sick1]} ${wq.g[sick2]} ${cardQ}`);
    // c) late grace → deduction of an open month
    const pol = await ATT.saveAttendancePayPolicy(cM, own, { enabled: true }, { now: bk(D(2), "12:00") });
    const deduct = async () => {
      const r = await ATT.attendanceDeductionPreview(cM, own, { periodKey: MONTH, employeeIds: [late] });
      return r.ok ? { satang: r.rows[0]?.lateSatang as number, min: r.rows[0]?.lateMin as number, code: r.rows[0]?.code } : { satang: -1, min: -1, code: r.reason };
    };
    await recalc();
    const q0 = await deduct();
    const c1 = await rest(kM, "PATCH", `/shifts/${sh}/times`, { graceMin: 60 });
    const c1b = await rest(kM, "PATCH", `/shifts/${sh}`, { graceMin: 60 });
    const pg = await tool(kM, "hr_shifts_set_times", { shiftId: sh, graceMin: 60 });
    await recalc();
    const q1 = await deduct();
    const cardG = await card(pg);
    const yg = await confirm(U.owner, pg.proposalId);
    const stale = (await P.hrAttendanceDay.findMany({ where: { systemId: M, employeeId: late, inAttendanceId: { not: null } } })) as Any[];
    const rec = [] as Any[];
    for (const r of stale) rec.push(await JG.recomputeAttendanceDay(cM, own, { dayId: r.id, reason: "ผ่อนผันใหม่" }, { now }));
    await recalc();
    const q2 = await deduct();
    ck("T1c", { policy: pol.ok, had: q0.satang > 0 && q0.min === 80, refused: c1.code === HUMAN && c1b.code === "422:validation", same: canon(q1) === canon(q0), count: /ต้องคิดผลใหม่ก่อนอนุมัติเงินเดือน 2 วัน/.test(cardG), confirmed: yg.ok, changed: rec.length === 2 && rec.every((r) => r.ok && r.changed) && q2.satang === 0 }, `${JSON.stringify([pol, q0, q1, q2, yg, rec, c1.code, c1b.code])} ${cardG}`);
    // approved month: those days no longer count
    await P.hrPayrollRun.update({ where: { id: run.id }, data: { status: "APPROVED" } });
    const later = await card(await tool(kM, "hr_shifts_set_times", { shiftId: sh, graceMin: 15 }));
    if (!/ไม่มีวันที่ปิดผลแล้วต้องคิดใหม่/.test(later)) throw new Error(`approved month still counted: ${later}`);
  }

  // ═════════════ T2 ═════════════
  {
    const sick = await policy(null, "ลาป่วย", { category: "SICK", quotaDays: "30" });
    const s0 = await state();
    const r = [
      await rest(K, "POST", `/leave-policies/${sick}/archive`), await rest(K, "POST", "/leave-policies", { name: "ลาป่วย", category: "SICK", paid: false }), await rest(K, "POST", "/leave-policies", { name: "ลาป่วยสาขา", category: "SICK", paid: false, unitId: u1 }),
      await rest(K, "POST", "/leave-policies/presets", { key: "military", paid: false }), await rest(K, "POST", "/leave-policies/presets", { key: "military", quotaDays: 1 }), await rest(K, "POST", "/leave-policies/presets", { key: "military", minServiceDays: 3000 }),
    ];
    const s1 = await state();
    const branch = await card(await tool(U.owner, "hr_leave_policies_create", { name: "ลาป่วยสาขา", category: "SICK", paid: false, unitId: u1 }));
    const ok = await rest(K, "POST", "/leave-policies/presets", { key: "military" });
    const viaTool = await tool(K, "hr_leave_policies_add_preset", { key: "paternity", paid: false });
    const y = await confirm(U.owner, viaTool.proposalId);
    const pat = await P.hrLeavePolicy.findFirst({ where: { systemId: A, name: { contains: "ภริยา" } } });
    ck("T2", { refused: r.every((x) => x.code === HUMAN), none: s0 === s1, told: /ก่อนประเภททั้งร้าน «ลาป่วย»/.test(branch) && /กฎหมายกำหนดให้ได้ค่าจ้าง/.test(branch), preset: ok.st === 200 && ok.data.paid === true, human: y.ok && pat?.paid === false }, `${r.map((x) => x.code)} ${ok.code} ${JSON.stringify(y)} ${branch}`);
    await wipe();
  }

  // ═════════════ T3 T4 ═════════════
  {
    const cv = await room(U.owner, [mgr1]);
    const rows = { shiftId: await shift(u2, "กะสอง"), policyId: await policy(u2, "ลาสอง"), holidayId: await holiday(u2, "2030-03-03"), unitId: u2 };
    const list: [string, Any][] = [
      ["hr_shifts_update", { shiftId: rows.shiftId, name: "แก้" }], ["hr_shifts_set_times", { shiftId: rows.shiftId, graceMin: 1 }], ["hr_shifts_archive", { shiftId: rows.shiftId }],
      ["hr_leave_policies_update", { policyId: rows.policyId, quotaDays: 5 }], ["hr_leave_policies_set_paid", { policyId: rows.policyId, paid: false }], ["hr_leave_policies_archive", { policyId: rows.policyId }],
      ["hr_holidays_update", { holidayId: rows.holidayId, name: "แก้" }], ["hr_holidays_delete", { holidayId: rows.holidayId }], ["hr_clock_sites_update", { unitId: u2, radiusM: 60 }],
      ["hr_shifts_create", { name: "ใหม่", startMin: 1, endMin: 60, unitId: u2 }], ["hr_leave_policies_create", { name: "ใหม่", category: "OTHER", unitId: u2 }], ["hr_holidays_create", { name: "ใหม่", date: "2030-04-04", unitId: u2 }],
    ];
    const s0 = await state();
    const press = async (id: string) => {
      const r = await confirm(mgr1, id);
      const code = ((await P.auditLog.findFirst({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: id }, orderBy: { createdAt: "desc" } })) as Any)?.after?.code;
      return !r.ok && r.note === T.no && code === "SCOPE" && (await prop(id))?.status === "PENDING" ? "" : `${JSON.stringify(r)} ${code} ${(await prop(id))?.status}`;
    };
    const bad: string[] = [];
    for (const [t, a] of list) {
      const p = await tool(U.owner, t, a, cv);
      const why = p.proposalId ? await press(p.proposalId) : `not proposed ${JSON.stringify(p)}`;
      if (why) bad.push(`${t}: ${why}`);
    }
    const mineRow = await holiday(u1, "2030-05-05");
    const mine = await tool(U.owner, "hr_holidays_update", { holidayId: mineRow, name: "ของสาขาหนึ่ง" }, cv); // positive control: the same person may press for his own branch
    const okMine = await confirm(mgr1, mine.proposalId);
    ck("T3", { all: bad.length === 0 && list.length === 12, control: okMine.ok }, `${bad.slice(0, 4).join(" | ")} ${JSON.stringify(okMine)}`);
    const s1 = await state();
    const sh1 = await shift(u1, "กะหนึ่ง");
    const pl1 = await policy(u1, "ลาหนึ่ง");
    const field = [await rest(K, "PATCH", `/shifts/${sh1}`, { unitId: u2 }), await rest(K, "PATCH", `/shifts/${sh1}`, { name: "x", unitId: null })];
    const fieldT = [await tool(U.owner, "hr_shifts_set_times", { shiftId: sh1, unitId: u2, graceMin: 1 }), await tool(U.owner, "hr_leave_policies_update", { policyId: pl1, unitId: u2 })];
    const mv = { u2: { holidayId: mineRow, unitId: u2 }, all: { holidayId: mineRow, unitId: null } };
    const asMgr = [await tool(mgr1, "hr_holidays_update", mv.u2), await tool(mgr1, "hr_holidays_update", mv.all)];
    const why = [] as string[];
    for (const a of Object.values(mv)) why.push(await press((await tool(U.owner, "hr_holidays_update", a, cv)).proposalId));
    const foreign = await tool(U.owner, "hr_holidays_update", { holidayId: mineRow, unitId: uB });
    const at = (await P.hrHoliday.findFirst({ where: { id: mineRow } })).unitId;
    ck("T4", { field: field.every((r) => r.code === "422:validation") && fieldT.every(isErr), propose: asMgr.every(isErr), confirm: why.every((x) => !x), foreign: isErr(foreign), kept: at === u1 && s0 !== s1 }, `${field.map((r) => r.code)} ${JSON.stringify([fieldT, asMgr, why, foreign, at])}`);
    await wipe();
  }

  // ═════════════ T5 T6 N8 ═════════════
  {
    const sid = await shift(u1, "กะ");
    const s0 = await state();
    const r = [await rest(K, "POST", "/shifts", { name: "ว่าง", startMin: 1, endMin: 60, unitId: " " }), await rest(K, "PATCH", "/settings/clock-sites/%20", { radiusM: 60 }), await rest(K, "PATCH", "/settings/clock-sites/ ", { radiusM: 60 }), await rest(K, "PATCH", "/shifts/%0A", { name: "x" })];
    const t = [await tool(U.owner, "hr_holidays_create", { name: "ว่าง", date: "2030-01-01", unitId: " " }), await tool(U.owner, "hr_leave_policies_create", { name: "ว่าง", category: "OTHER", unitId: " " }), await tool(U.owner, "hr_clock_sites_update", { unitId: " ", radiusM: 60 })];
    const ids = [sid, u1, "3f2504e0-4f89-11d3-9a0c-0305e82c3301", "all"];
    ck("T5", { rest: r.every((x) => x.code === "422:validation"), tool: t.every(isErr), none: (await state()) === s0, real: ids.every((x) => OPT.HR_ID.safeParse(x).success), blank: ["", " ", "a b", "ก", "x".repeat(65)].every((x) => !OPT.HR_ID.safeParse(x).success) }, `${r.map((x) => x.code)} ${JSON.stringify(t)}`);
    const on = { mobileEnabled: true, centerLat: LAT, centerLng: LNG };
    const p1 = await rest(K, "PATCH", "/settings/clock-sites/all", on);
    const save = await CLK.saveClockSite({ tenantId: TA, systemId: A }, own, { ...on, unitId: u1, acceptPdpaNotice: true });
    const p2 = [await rest(K, "PATCH", `/settings/clock-sites/${u2}`, on), await tool(U.owner, "hr_clock_sites_update", { unitId: u2, ...on }), await rest(K, "PATCH", "/settings/clock-sites/all", on)];
    ck("T6", { all: p1.code === HUMAN && p1.data === undefined, ack: save.ok, u2: p2[0]!.code === HUMAN && isErr(p2[1]) && p2[2]!.code === HUMAN, rows: (await P.hrClockSite.count({ where: { systemId: A } })) === 1 }, JSON.stringify([p1.code, save, p2]).slice(0, 500));
    const at = `/settings/clock-sites/${u1}`;
    const s1 = await state();
    const loose = [await rest(K, "PATCH", at, { gpsRequired: false }), await rest(K, "PATCH", at, { radiusM: 151 }), await rest(K, "PATCH", at, { minAccuracyM: 101 }), await rest(K, "PATCH", at, { centerLat: LAT + 0.5, centerLng: LNG }), await rest(K, "PATCH", at, { centerLat: LAT, centerLng: LNG }), await rest(K, "PATCH", at, { centerLat: null, centerLng: null }), await rest(K, "PATCH", `/settings/clock-sites/${u2}`, { gpsRequired: false }), await rest(K, "PATCH", `/settings/clock-sites/${u2}`, { radiusM: 2000 })];
    const kept = (await state()) === s1;
    const tight = [await rest(K, "PATCH", at, { radiusM: 100, minAccuracyM: 50 }), await rest(K, "PATCH", at, { mobileEnabled: false }), await rest(K, "PATCH", at, { mobileEnabled: true, gpsRequired: true })];
    const wide = await tool(K, "hr_clock_sites_update", { unitId: u1, radiusM: 400 });
    const y = await confirm(U.owner, wide.proposalId);
    ck("N8", { loose: loose.every((x) => x.code === HUMAN), kept, tight: tight.every((x) => x.st === 200), human: y.ok && (await P.hrClockSite.findFirst({ where: { systemId: A, unitId: u1 } })).radiusM === 400 }, `${loose.map((x) => x.code)} ${tight.map((x) => x.code)} ${JSON.stringify(y)}`);
    // ── T10 (the point of u1 is set at LAT/LNG) ──
    const mcp = async (name: string, args: Any) => J(await (await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${K.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: { ...args, intent: "ย้ายจุด" } } }) }))).text());
    const secret = { centerLat: 13.717171, centerLng: 100.525252 };
    const viaMcp = await mcp("hr_clock_sites_update", { unitId: u1, ...secret });
    const logs = JSON.stringify(await P.mcpCallLog.findMany({ where: { tenantId: TA, tool: "hr_clock_sites_update" } }));
    const cv = await room(U.owner, [mgr1]);
    const inRoom = await tool(U.owner, "hr_clock_sites_update", { unitId: u1, ...secret }, cv);
    const inRoom2 = await tool(U.owner, "hr_clock_sites_update", { unitId: u1, radiusM: 90 }, cv);
    const [right, wrong] = [await card(await tool(U.owner, "hr_clock_sites_update", { unitId: u1, centerLat: LAT, centerLng: LNG })), await card(await tool(U.owner, "hr_clock_sites_update", { unitId: u1, ...secret }))];
    const blur = (s: string) => s.replace(/[\d.]+/g, "#");
    ck("T10", { proposed: !!viaMcp.result?.structuredContent?.proposalId, logged: logs.includes("argsJson") && logs.includes("hr_private") && !logs.includes("centerLat") /* ORACLE-EDIT (HRAPI-SYNC): a private tool keeps no arguments at all */, masked: !/13\.71|100\.52/.test(logs), answer: !/13\.71|100\.52/.test(JSON.stringify(viaMcp)), room: isErr(inRoom) && /แชทส่วนตัว/.test(inRoom.error) && !JSON.stringify(inRoom).includes("13.71"), roomOther: !!inRoom2.proposalId, own: wrong.includes("13.717171"), guess: blur(right) === blur(wrong) && !/เท่าเดิม/.test(right) }, `${logs.slice(0, 300)} ${JSON.stringify(inRoom)} ${right}`);
    await wipe();
  }

  // ═════════════ T7 ═════════════
  {
    const e = await emp(A, "ใช้ลา");
    const p = await policy(null, "ลากิจ");
    const used = await policy(null, "ลาพักร้อน", { category: "VACATION" });
    await P.hrLeave.create({ data: { tenantId: TA, systemId: A, employeeId: e, policyId: p, type: "PERSONAL", fromDate: dbDate("2026-06-02"), toDate: dbDate("2026-06-02"), status: "APPROVED", days: 1 } });
    await P.hrPayrollRun.create({ data: { tenantId: TA, systemId: A, periodKey: "2026-06", payDate: new Date("2026-06-30T05:00:00Z"), status: "APPROVED" } });
    await P.hrLeaveBalanceTxn.create({ data: { tenantId: TA, systemId: A, employeeId: e, policyId: used, leaveYear: 2026, kind: "USE", days: "-5", effectiveDate: dbDate("2026-02-02"), sourceKey: `qc:${tag}` } });
    const s0 = await state();
    const [a, b] = [await tool(U.owner, "hr_leave_policies_set_paid", { policyId: p, paid: false }), await tool(U.owner, "hr_leave_policies_update", { policyId: used, quotaDays: 2 })];
    const r = [await confirm(U.owner, a.proposalId), await confirm(U.owner, b.proposalId)];
    const st = [(await prop(a.proposalId))?.status, (await prop(b.proposalId))?.status];
    ck("T7", { paid: !r[0].ok && r[0].note.includes(SET.SETTINGS_TEXT.paidLocked), quota: !r[1].ok && r[1].note.includes(SET.SETTINGS_TEXT.quotaBelowUsed), failed: st.every((x) => x === "FAILED"), none: (await state()) === s0 }, JSON.stringify([a, b, r, st]));
    // ── N1 ──
    const sh = await shift(null, "เช้า");
    const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    for (const d of ["2026-01-05", soon]) await P.hrRosterEntry.create({ data: { tenantId: TA, systemId: A, employeeId: e, date: dbDate(d), shiftId: sh, unitId: u1, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false } });
    await P.hrLeave.create({ data: { tenantId: TA, systemId: A, employeeId: e, policyId: used, type: "VACATION", fromDate: dbDate("2030-06-02"), toDate: dbDate("2030-06-02"), status: "PENDING", days: 1 } });
    const lv = (day: string) => P.hrLeave.create({ data: { tenantId: TA, systemId: A, employeeId: e, policyId: used, type: "VACATION", fromDate: dbDate(day), toDate: dbDate(day), status: "APPROVED", days: 1 } });
    await lv("2026-07-02");
    await lv("2026-06-03"); // approved month: not counted
    const c1 = await card(await tool(U.owner, "hr_shifts_archive", { shiftId: sh }));
    const c2 = await card(await tool(U.owner, "hr_leave_policies_archive", { policyId: used }));
    const sp = await tool(U.owner, "hr_leave_policies_set_paid", { policyId: used, paid: false });
    const c3 = await card(sp);
    await lv("2026-07-09");
    const late = await confirm(U.owner, sp.proposalId);
    const pre = await card(await tool(U.owner, "hr_holidays_apply_preset", { year: 2026 }));
    const days = J(rd("src/lib/modules/hr/holidays-th-2569.json")).days as { name: string }[];
    ck("N1", { shift: /ใช้กะนี้อยู่ 1 แถว/.test(c1), policy: /รออนุมัติของประเภทนี้ 1 ใบ/.test(c2), paid: /ยังไม่อนุมัติเงินเดือน 1 ใบ/.test(c3), stale: !late.ok && late.note.includes(T.stale), preset: days.every((d) => pre.includes(d.name)) && (pre.match(/^- เพิ่ม \d+ \S+ 2569/gm) ?? []).length === days.length && pre.length <= 1500 }, `${c1} | ${c2} | ${c3} | ${JSON.stringify(late)} | ${pre.length} ${pre}`);
    await P.hrLeaveBalanceTxn.deleteMany({ where: { systemId: A } });
    await wipe();
  }

  // ═════════════ T8 ═════════════
  {
    const r = [await rest(K, "PATCH", "/settings/lifecycle", { revokeAppAccess: false, autoRevokePin: false }), await rest(K, "PATCH", "/settings/lifecycle", { revokeAppAccess: false }), await rest(K, "PATCH", "/settings/lifecycle", { probationLeadDays: 9, autoRevokePin: false })];
    const none = canon((await P.appSystem.findFirst({ where: { id: A } })).settings) === "{}";
    const other = await rest(K, "PATCH", "/settings/lifecycle", { probationLeadDays: 9, revokeAppAccess: true });
    const p = await tool(K, "hr_lifecycle_policy_update", { revokeAppAccess: false });
    const y = await confirm(U.owner, p.proposalId);
    const again = await rest(K, "PATCH", "/settings/lifecycle", { revokeAppAccess: false, contractLeadDays: 8 }); // already off: nothing gets weaker
    ck("T8", { refused: r.every((x) => x.code === HUMAN), none, other: other.st === 200, human: y.ok, again: again.st === 200 && again.data.revokeAppAccess === false && again.data.autoRevokePin === true }, `${r.map((x) => x.code)} ${other.code} ${JSON.stringify(y)} ${again.code}`);
    await wipe();
  }

  // ═════════════ T9 N3 ═════════════
  {
    const sid = await shift(null, "ดึก");
    const fake = "เช้า (เท่าเดิม) · ผ่อนผันสาย: 15 นาที → 5 นาที";
    const c1 = await card(await tool(U.owner, "hr_shifts_update", { shiftId: sid, name: fake }));
    const c2 = await card(await tool(U.owner, "hr_shifts_update", { shiftId: sid, name: "ก» → 5 นาที «ข‮" }));
    const ctl = [await rest(K, "PATCH", `/shifts/${sid}`, { name: "เช้า\nผ่อนผัน" }), await rest(K, "PATCH", `/shifts/${sid}`, { code: "A\u0007" }), await rest(K, "PATCH", "/settings/lifecycle", { onboardingTemplate: [{ key: "a", title: "ชุด | 5", dueDays: 0 }] }), await rest(K, "PATCH", "/settings/lifecycle", { onboardingTemplate: [{ key: "a", title: "ชุด\nb", dueDays: 0 }] })];
    const night = await card(await tool(U.owner, "hr_shifts_set_times", { shiftId: sid, endMin: 60 }));
    const mid = await card(await tool(U.owner, "hr_shifts_create", { name: "ค่ำ", startMin: 960, endMin: 0 }));
    const same = await tool(U.owner, "hr_shifts_set_times", { shiftId: sid, endMin: 480 });
    const cur = (await imp("@/lib/modules/hr/lifecycle")).OFFBOARDING_TEMPLATE as Any[];
    const next = [cur[1], cur[0], { key: "uniform", title: "คืนชุด (ภายใน 3 วัน) / ตัด ถอนสิทธิ์บัญชี SHARK", dueDays: 3 }, ...cur.slice(2)].map((r) => ({ ...r }));
    const tpl = await card(await tool(U.owner, "hr_lifecycle_policy_update", { offboardingTemplate: next }));
    ck("T9", {
      name: c1.includes(`ชื่อ: «ดึก» → «${fake}»`), strip: c2.includes("ชื่อ: «ดึก» → «ก»» → 5 นาที ««ข[U+202E]»") /* ORACLE-EDIT (HRAPI-FINAL-FIX · L4): marks doubled, the invisible character made visible */, refused: ctl.every((x) => x.code === "422:validation"),
      night: /17:00 → 01:00/.test(night) && /08:00 ถึง 01:00 ของวันถัดไป \(ข้ามคืน\) · รวม 17 ชม\./.test(night), mid: /16:00 ถึง 24:00 \(เที่ยงคืนสิ้นวัน\) · รวม 8 ชม\./.test(mid), same: isErr(same),
      tpl: /เพิ่มเป็นข้อที่ 3: «คืนชุด \(ภายใน 3 วัน\) \/ ตัด ถอนสิทธิ์บัญชี SHARK» ภายใน 3 วัน$/m.test(tpl) && /เรียงข้อเดิมใหม่เป็น/.test(tpl) && !/— ตัด:/.test(tpl),
    }, [c1, c2, ctl.map((x) => x.code).join(), night, mid, JSON.stringify(same), tpl].join(" | "));
    const thrown = (f: () => void) => {
      try {
        f();
        return "none";
      } catch (e) {
        return String((e as Any).status ?? (e as Any).code);
      }
    };
    const a = thrown(() => SHARED.assertSaved({ ok: false, reason: LABOR.settingsFailed }));
    const l = await rest(K, "PUT", "/settings/line", { enabled: false, events: { ROSTER: true, LEAVE: true, OT: true, SWAP: true, SLIP: true }, mode: "DIGEST", digestAt: "18:00", monthlyCap: 10, unitId: S.RAND });
    ck("N3", { labor: a === "503", line: l.code === "404:not_found" }, `${a} ${l.code}`);
  }
  // ── R1 ──
  {
    const { readdirSync } = await import("node:fs");
    const files = readdirSync(new URL("../src/lib/modules/hr/api/ops/", import.meta.url)).filter((f) => f.endsWith(".ts"));
    const hits = files.flatMap((f) => punchServiceUse(f, rd(`src/lib/modules/hr/api/ops/${f}`)));
    const bad = ['import { clock } from "../../clock";', 'const m = await import("../../clock"); await m.mobileClock(a, {});', 'import { kioskClock as k } from "../../service";', 'import * as C from "@/lib/modules/hr/clock";', "await S.clock(ctx, input)", 'import { clockSelf } from "../../pos-seam";'];
    const good = ['import { saveClockSite } from "../../clock-settings";', 'import { CLOCK_POLICY_RANGE } from "../../clock-rules";', "// clock(ctx)", 'path: "/settings/clock"'];
    const paths = (REG.HR_OPS as Any[]).filter((o) => /^clock/.test(o.id)).map((o) => o.path).sort();
    ck("R1", { none: hits.length === 0 && files.length > 10, bad: bad.every((s) => punchServiceUse("x.ts", s).length > 0), good: good.every((s) => punchServiceUse("x.ts", s).length === 0), paths: canon(paths) === canon(["/settings/clock", "/settings/clock-sites/{unitId}"]) }, `${hits} ${paths}`);
  }
}

let crashed = "";
try {
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
await fx.rawRows(`DELETE FROM "HrLawTable" WHERE id LIKE $1 RETURNING id`, `${SLUG}-%`);
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
