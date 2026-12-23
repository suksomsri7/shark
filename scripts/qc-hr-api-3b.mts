// QC — HRAPI-3 fix round (HRAPI-24-FIX): deciding, publishing and clocking for others — the person sees what it does to pay, and only an entitled person can press
//   Money checks read the REAL pay (payOf: v2 draft run of the open month), not only the answer code.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-3b.mts
import { type Any, type Base, type Sev, addDay, canon, dbDate, errText, failedKeys, makeRegistry, vOf } from "./qc-hr-lib.mjs";
import { HUMAN, isErr, openDoors } from "./qc-hr-api-fix-lib.mjs";

const SUITE = "qc-hr-api-3b";
const CHECKS = `
B1|[pay] roster.publish by a key = 403 for next week, this week and the past, drafts kept · a person confirms ONE shift of next week for somebody on a fixed schedule: the other days of that week turn into days off in the pay run · the card counts that person and says it takes effect at once, on waiting leave too
B2|card of publish made by an all-branch person, pressed by a manager of one branch whose rows are the only drafts = stale, not published · proposed by that manager and pressed by them = published
D1|dayId: attendance.day and attendance.month slots and recompute-needed give the ids that recompute takes; the shift moved after closing = listed with its id, recomputed through it, then no longer listed
L1|leave cards: unpaid type, sick leave over the quota (how many days unpaid), days counted again with today's holidays, balance · the batch marks the unpaid ones per item
L2|the balance is used by another leave, or the type is switched to unpaid, while the card waits = FAILED, still PENDING · nothing of the preview is stored (no grant row)
L3|[pay] an approved unpaid leave through the card = that day leaves the pay of the open month
L4|revoke card says the days become working days (past days too) · in a month with approved payroll = refused, balance not given back
L5|a leave that now counts 0 days: card warns, the batch reports ZERO_DAYS_CANCELLED for that item and approves the other
Q1|a leave, a correction and a swap enter an approval chain while the card waits = nothing written
V1|batch over two branches pressed by the manager of one = refused, PENDING, no item changed · somebody with only the leave key cannot press a batch with a correction
V2|swap with shifts in two branches: manager of one branch = refused · the co-worker who receives the shift = refused, still PENDING
S1|swap card: takes effect at once, both branches, today's shift with clock rows on it · clocking in on the shift while the card waits = FAILED
O1|overtime: ids of another system or shop = refused on the tool and 404 in the op · the filer (not the owner) presses approve = refused, still PENDING, somebody else can press · card: becomes pay from minutes really worked, measured minutes
O2|revoking settled overtime, unpaid and already inside an approved run: pay rows end like the screen's service on a twin
C1|clock for somebody: the row carries the minute shown on the card, not the time of the press · after more than 15 minutes = FAILED, nothing recorded
C2|clock for oneself: a manager cannot propose or press, the owner can · card warns on a second IN, on OUT without IN and on an approved leave
R1|recompute card shows old and new result · nothing would change = not proposed · a punch added while the card waits = FAILED · an orphan row = the card says it is removed and the answer says so
H1|persons decide leave with hr_leaves_decide (dates, type, pay on the card); hr_decide_leave is in no skill but still callable
F1|batch card: first line counts per type, two-step · 20 leaves fit on one card, or are refused as too long, never cut · failed items beyond the third reason are named by number
X1|proposal seen in the secretary room: no raw input (reject reason, clock note, recompute reason) and not editable for hr kinds; other kinds unchanged
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`API3B-${id}`, "HRAPI-24-FIX", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "API3B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1600));

const D = await openDoors(SUITE, "qc-hr-api3b-");
const { P, tag } = D;

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, TB, u1, u2, sA, sA2, sB, today, monday, tool, rest, confirm, prop, status, key, emp, payOf, paySystem, E } = W;
  const [SVC, OT, SWP, LV] = [await D.imp("@/lib/modules/hr/service"), await D.imp("@/lib/modules/hr/ot"), await D.imp("@/lib/modules/hr/swap"), await D.imp("@/lib/modules/hr/leave")];
  const JUDGE = await D.imp("@/lib/modules/hr/judge");
  void SWP; void LV;
  const K = await key("full");
  const own = vOf(U.owner);
  const mgr1 = await W.mk("m1", "MANAGER", [u1], { "hr.employee.create": true, "hr.leave.decide": true });
  const leaveOnly = await W.mk("leaveonly", "STAFF", ["*"], { "hr.leave.decide": true });
  const row = (t: string, id: string) => P[t].findFirst({ where: { id } }) as Promise<Any>;
  // the shop of seedH48 routes leave through an approval chain; decisions here are direct
  await P.approvalPolicy.updateMany({ where: { tenantId: TA }, data: { active: false } });
  const y = addDay(today, -1);
  const next = addDay(monday, 7);
  const shA = (await P.hrShift.create({ data: { ...W.cA, unitId: null, name: `กะกลาง ${tag}`, startMin: 480, endMin: 1020, breakMin: 0 } })).id as string;
  const entry = async (e: string, day: string, o: Any = {}) => (await P.hrRosterEntry.create({ data: { ...W.cA, employeeId: e, date: dbDate(day), shiftId: shA, unitId: o.u ?? u1, startMin: 480, endMin: 1020, breakMin: 0, crossesMidnight: false, published: o.pub !== false, publishedAt: o.pub !== false ? new Date(Date.now() - 60_000) : null } })).id as string;

  // ── B1 ──
  {
    const S = await paySystem("เผยแพร่");
    const sh = await S.shift(480, 1020);
    const e = await S.person();
    await S.weekly(e, 480, 1020, addDay(today, -40));
    const [d0, d1] = [addDay(next, 1), addDay(next, 2)]; // Tuesday gets the shift, Wednesday is watched
    await S.punch(e, "IN", `${d1}T08:00`); await S.punch(e, "OUT", `${d1}T17:00`);
    const draft = await S.entry(e, d0, sh, 480, 1020, false);
    const before = await payOf(S.sys, e, d1);
    const codes = [];
    for (const [from, to] of [[next, addDay(next, 6)], [monday, addDay(monday, 6)], [addDay(monday, -7), addDay(monday, -1)], [addDay(next, 28), addDay(next, 34)]]) codes.push((await rest("POST", "/roster/publish", S.key, { from, to })).code);
    const kept = (await row("hrRosterEntry", draft)).published === false;
    const same = await payOf(S.sys, e, d1);
    const t = await tool(U.owner, "hr_roster_publish", { from: next, to: addDay(next, 6), hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const after = await payOf(S.sys, e, d1);
    ck("B1", { human: codes.every((x) => x === HUMAN), kept, same: canon(same) === canon(before) && before.day?.dayClass === "WORKDAY", done: c.ok, dayOff: (after.day?.holidayWork ?? 0) > 0 && after.gross !== before.gross, card: /1 คนได้กะแรกของสัปดาห์/.test(t.summary) && /ใบลาที่รออนุมัติ/.test(t.summary) && /คิดสาย ขาด วันหยุด/.test(t.summary) }, JSON.stringify([codes, before, same, c, after, t.summary ?? t]));
  }
  // ── B2 ──
  {
    const S = await paySystem("ขอบเขต");
    const sh = await S.shift(480, 1020);
    const e = await S.person();
    const id = await S.entry(e, addDay(next, 1), sh, 480, 1020, false);
    const range = { from: next, to: addDay(next, 6), hrSystemId: S.sys };
    const a = await tool(U.owner, "hr_roster_publish", range);
    const no = await confirm(mgr1, a.proposalId);
    const kept = (await row("hrRosterEntry", id)).published === false;
    const b = await tool(mgr1, "hr_roster_publish", range);
    const yes = await confirm(mgr1, b.proposalId);
    ck("B2", { stale: !no.ok && kept && (await status(a.proposalId)) === "FAILED", own: yes.ok && (await row("hrRosterEntry", id)).published === true }, JSON.stringify([no, yes, a.summary, b.summary ?? b]));
  }
  // ── D1 ──
  {
    const S = await paySystem("รหัสวัน");
    const sh = await S.shift(480, 1020);
    const e = await S.person();
    const id = await S.entry(e, y, sh, 480, 1020);
    await S.entry(e, y === monday ? addDay(y, 1) : addDay(y, -1), sh, 480, 1020);
    await S.punch(e, "IN", `${y}T08:00`, id); await S.punch(e, "OUT", `${y}T17:00`, id);
    await payOf(S.sys, e, y, { keepDays: true }); // closes the days
    const stored = (await P.hrAttendanceDay.findFirst({ where: { systemId: S.sys, employeeId: e, date: dbDate(y) } })) as Any;
    await P.hrAttendanceDay.deleteMany({ where: { systemId: S.sys, id: { not: stored?.id ?? "" } } });
    const day = await rest("GET", `/attendance/day?day=${y}`, S.key), month = await rest("GET", `/attendance/month?employeeId=${e}&month=${y.slice(0, 7)}`, S.key);
    const n0 = await rest("GET", "/attendance/recompute-needed", S.key);
    await P.hrRosterEntry.delete({ where: { id } });
    const n1 = await rest("GET", "/attendance/recompute-needed", S.key);
    const did = n1.data?.days?.[0]?.dayId as string;
    const t = await tool(S.key, "hr_attendance_recompute", { dayId: did, reason: "ลบกะแล้ว" });
    const c = await confirm(U.owner, t.proposalId);
    const n2 = await rest("GET", "/attendance/recompute-needed", S.key);
    ck("D1", { day: day.text.includes(`"dayId":"${stored?.id}"`), month: month.text.includes(`"dayId":"${stored?.id}"`), clean: n0.data?.count === 0, listed: n1.data?.count === 1 && did === stored?.id && canon(n1.data.days[0].dayIds) === canon([did]), done: c.ok, gone: n2.data?.count === 0 }, JSON.stringify([stored?.id, day.code, month.code, n0.data, n1.data, t, c, n2.data]));
  }

  // ── leave ──
  const pol = async (o: Any = {}) => (await P.hrLeavePolicy.create({ data: { tenantId: TA, systemId: o.sys ?? sA, category: o.cat ?? "SICK", name: `${o.name ?? "ป่วยโควตา"} ${tag}`, quotaDays: "quota" in o ? o.quota : 3, paid: o.paid !== false, allowHalfDay: true, allowHours: false } })).id as string;
  const leave = async (e: string, policyId: string, from: string, to: string, o: Any = {}) => (await P.hrLeave.create({ data: { tenantId: TA, systemId: o.sys ?? sA, employeeId: e, policyId, type: o.type ?? "SICK", fromDate: dbDate(from), toDate: dbDate(to), days: o.days, status: "PENDING", reason: `SECRETWHY${tag}` } })).id as string;
  const far = "2027-06-07"; // a Monday inside one leave year
  {
    const [sick, unpaid] = [await pol(), await pol({ cat: "PERSONAL", name: "กิจไม่จ่าย", paid: false, quota: null })];
    const e = await emp();
    const a = await leave(e, sick, far, addDay(far, 4), { days: 5 });
    const b = await leave(e, unpaid, addDay(far, 14), addDay(far, 14), { days: 1, type: "PERSONAL" });
    await P.hrHoliday.create({ data: { ...W.cA, unitId: null, date: dbDate(addDay(far, 1)), name: `หยุดใหม่ ${tag}`, kind: "PUBLIC", shopOpen: false } });
    const [ta, tb] = [await tool(U.owner, "hr_leaves_decide", { leaveId: a, decision: "APPROVED" }), await tool(U.owner, "hr_leaves_decide", { leaveId: b, decision: "APPROVED" })];
    const batch = await tool(U.owner, "hr_leaves_decide_batch", { leaveIds: [a, b], decision: "APPROVED" });
    ck("L1", { over: /ค่าจ้าง: ได้รับค่าจ้างบางส่วน — เกินวันที่เหลือ 1 วัน ไม่ได้ค่าจ้าง/.test(ta.summary), days: /รวม 4 วัน \(ตอนยื่นนับได้ 5 วัน\)/.test(ta.summary), balance: /วันลาคงเหลือของประเภทนี้: 3 วัน/.test(ta.summary), unpaid: /ไม่ได้รับค่าจ้างในวันลา/.test(tb.summary), batch: /1\. ใบลา[^\n]*ไม่ได้ค่าจ้าง 1 วัน/.test(batch.summary) && /2\. ใบลา[^\n]*ไม่ได้ค่าจ้าง/.test(batch.summary) }, JSON.stringify([ta.summary ?? ta, tb.summary ?? tb, batch.summary ?? batch]));
    const e2 = await emp();
    const [p1, p2] = [await leave(e2, sick, addDay(far, 21), addDay(far, 22), { days: 2 }), await leave(e2, sick, addDay(far, 28), addDay(far, 29), { days: 2 })];
    const w = await tool(U.owner, "hr_leaves_decide", { leaveId: p2, decision: "APPROVED" });
    const grants = await P.hrLeaveBalanceTxn.count({ where: { employeeId: e2 } });
    await SVC.decideLeave(W.cA, p1, "APPROVED", U.mgr.id, { from: "PENDING" });
    const c = await confirm(U.owner, w.proposalId);
    const kept = (await row("hrLeave", p2)).status;
    const w2 = await tool(U.owner, "hr_leaves_decide", { leaveId: p2, decision: "APPROVED" });
    await P.hrLeavePolicy.update({ where: { id: sick }, data: { paid: false } });
    const c2 = await confirm(U.owner, w2.proposalId);
    await P.hrLeavePolicy.update({ where: { id: sick }, data: { paid: true } });
    ck("L2", { preview: grants === 0, balance: !c.ok && (await status(w.proposalId)) === "FAILED" && kept === "PENDING", shown: /เกินวันที่เหลือ 1 วัน/.test(w2.summary), paid: !c2.ok && (await status(w2.proposalId)) === "FAILED" && (await row("hrLeave", p2)).status === "PENDING" }, JSON.stringify([grants, w.summary, c, w2.summary, c2]));
    await P.hrHoliday.deleteMany({ where: { systemId: sA } });
  }
  // ── L3 L4 ──
  {
    const S = await paySystem("ลาจ่าย");
    const sh = await S.shift(480, 1020);
    const e = await S.person();
    await S.entry(e, y, sh, 480, 1020);
    const p = await pol({ sys: S.sys, cat: "PERSONAL", name: "ไม่จ่าย", paid: false, quota: null });
    const l = await leave(e, p, y, y, { days: 1, sys: S.sys, type: "PERSONAL" });
    const before = await payOf(S.sys, e, y);
    const t = await tool(U.owner, "hr_leaves_decide", { leaveId: l, decision: "APPROVED", hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const after = await payOf(S.sys, e, y);
    ck("L3", { card: /ไม่ได้รับค่าจ้างในวันลา/.test(t.summary), done: c.ok, changed: canon(after) !== canon(before) && (after.gross ?? 0) > 0 && (after.gross ?? 0) < 3_000_000 && after.lines.some((x) => x.startsWith("UNPAID_LEAVE")) && after.day?.status !== before.day?.status }, JSON.stringify([t.summary ?? t, before, c, after]));
    const rv = await tool(U.owner, "hr_leaves_revoke", { leaveId: l, hrSystemId: S.sys });
    const run = (await P.hrPayrollRun.create({ data: { ...S.ctx, periodKey: y.slice(0, 7), payDate: new Date(), status: "APPROVED" } })).id as string;
    const n0 = await P.hrLeaveBalanceTxn.count({ where: { employeeId: e } });
    const rc = await confirm(U.owner, rv.proposalId);
    ck("L4", { card: /กลับเป็นวันทำงานปกติ รวมวันที่ผ่านไปแล้ว/.test(rv.summary) && /ขาดงาน/.test(rv.summary) && /คืนวันลา/.test(rv.summary), refused: !rc.ok && (await status(rv.proposalId)) === "FAILED" && (await row("hrLeave", l)).status === "APPROVED" && (await P.hrLeaveBalanceTxn.count({ where: { employeeId: e } })) === n0 }, JSON.stringify([rv.summary ?? rv, rc]));
    await P.hrPayrollRun.delete({ where: { id: run } });
  }
  // ── L5 ──
  {
    const p = await pol({ cat: "PERSONAL", name: "กิจ", quota: 10 });
    const [a, b] = [await emp(), await emp()];
    const [la, lb] = [await leave(a, p, addDay(far, 35), addDay(far, 35), { days: 1, type: "PERSONAL" }), await leave(b, p, addDay(far, 36), addDay(far, 36), { days: 1, type: "PERSONAL" })];
    await P.hrHoliday.create({ data: { ...W.cA, unitId: null, date: dbDate(addDay(far, 35)), name: `ศูนย์ ${tag}`, kind: "PUBLIC", shopOpen: false } });
    const t = await tool(U.owner, "hr_leaves_decide_batch", { leaveIds: [la, lb], decision: "APPROVED" });
    const c = await confirm(U.owner, t.proposalId);
    ck("L5", { card: /1\. ใบลา[^\n]*0 วัน/.test(t.summary), said: /สำเร็จบางส่วน/.test(c.note) && /รายการที่ 1/.test(c.note), rows: (await row("hrLeave", la)).status === "CANCELLED" && (await row("hrLeave", lb)).status === "APPROVED" }, JSON.stringify([t.summary ?? t, c]));
    await P.hrHoliday.deleteMany({ where: { systemId: sA } });
  }
  // ── Q1 ──
  const corr = async (e: string, day: string, o: Any = {}) => (await P.hrTimeCorrection.create({ data: { ...W.cA, employeeId: e, kind: "IN", action: "ADD", day: dbDate(day), proposedAt: new Date(`${day}T08:00:00+07:00`), reason: "ลืม", status: "PENDING", ...o } })).id as string;
  const swap = async (a: string, b: string, from: string, to: string | null) => (await P.hrShiftSwapRequest.create({ data: { ...W.cA, requesterEmployeeId: a, fromEntryId: from, targetEmployeeId: b, toEntryId: to, status: "PENDING", peerDecidedAt: new Date() } })).id as string;
  {
    const p = await pol({ cat: "PERSONAL", name: "สาย", quota: null });
    const [a, b] = [await emp(), await emp()];
    const l = await leave(a, p, addDay(far, 42), addDay(far, 42), { days: 1, type: "PERSONAL" });
    const c = await corr(a, addDay(today, -3));
    const [ea, eb] = [await entry(a, addDay(next, 10)), await entry(b, addDay(next, 11))];
    const s = await swap(a, b, ea, eb);
    const t = [await tool(U.owner, "hr_leaves_decide", { leaveId: l, decision: "APPROVED" }), await tool(U.owner, "hr_corrections_decide", { correctionId: c, decision: "APPROVED" }), await tool(U.owner, "hr_swaps_decide", { swapId: s, decision: "APPROVED" })];
    const policy = (await P.approvalPolicy.create({ data: { tenantId: TA, name: `สาย ${tag}`, entityType: "HrTimeCorrection", active: false, steps: { create: [{ tenantId: TA, order: 1, approverRole: "OWNER" }] } } })).id as string;
    for (const [entityType, entityId] of [["HrLeave", l], ["HrTimeCorrection", c], ["HrShiftSwapRequest", s]]) await P.approvalRequest.create({ data: { tenantId: TA, policyId: policy, entityType, entityId, idempotencyKey: `approval-${entityType}-${entityId}`, systemId: sA, status: "PENDING", requestedById: U.mgr.id } });
    const r = [];
    for (const x of t) r.push(await confirm(U.owner, x.proposalId));
    ck("Q1", { proposed: t.every((x) => !!x.proposalId), refused: r.every((x) => !x.ok && /ข้อมูลเปลี่ยนไปหลังผู้ช่วยเสนอ/.test(x.note)), rows: [(await row("hrLeave", l)).status, (await row("hrTimeCorrection", c)).status, (await row("hrShiftSwapRequest", s)).status].join() === "PENDING,PENDING,PENDING" && (await row("hrRosterEntry", ea)).employeeId === a }, JSON.stringify([t.map((x) => x.error ?? "ok"), r]));
  }
  // ── V1 ──
  {
    const p = await pol({ cat: "PERSONAL", name: "ชุด", quota: null });
    const [a, b] = [await emp(), await emp({ unitId: u2 })];
    const ids = [await leave(a, p, addDay(far, 49), addDay(far, 49), { days: 1, type: "PERSONAL" }), await leave(b, p, addDay(far, 49), addDay(far, 49), { days: 1, type: "PERSONAL" })];
    const t = await tool(U.owner, "hr_leaves_decide_batch", { leaveIds: ids, decision: "APPROVED" });
    const c = await confirm(mgr1, t.proposalId);
    const cor = await corr(a, addDay(today, -2));
    const m = await tool(U.owner, "hr_requests_decide_batch", { items: [{ type: "LEAVE", id: ids[0] }, { type: "CORRECTION", id: cor }], decision: "APPROVED" });
    const mc = await confirm(leaveOnly, m.proposalId);
    ck("V1", { branch: !c.ok && (await status(t.proposalId)) === "PENDING", mixed: !!m.proposalId && !mc.ok && (await status(m.proposalId)) === "PENDING", rows: (await row("hrLeave", ids[0]!)).status === "PENDING" && (await row("hrLeave", ids[1]!)).status === "PENDING" && (await row("hrTimeCorrection", cor)).status === "PENDING" }, JSON.stringify([c, m.error, mc]));
  }
  // ── V2 S1 ──
  {
    const peer = await W.mk("peer", "MANAGER", ["*"], { "hr.employee.create": true });
    const [a, b] = [await emp(), await emp({ unitId: u2, linkedUserId: peer.id })];
    const [ea, eb] = [await entry(a, today), await entry(b, addDay(next, 13), { u: u2 })];
    await P.hrAttendance.create({ data: { ...W.cA, employeeId: a, kind: "IN", at: new Date(`${today}T08:00:00+07:00`), source: "MOBILE", rosterEntryId: ea } });
    const s = await swap(a, b, ea, eb);
    const t = await tool(U.owner, "hr_swaps_decide", { swapId: s, decision: "APPROVED" });
    const [c1, c2] = [await confirm(mgr1, t.proposalId), await confirm(peer, t.proposalId)];
    ck("V2", { branch: !c1.ok, peer: !c2.ok, pending: (await status(t.proposalId)) === "PENDING" && (await row("hrRosterEntry", ea)).employeeId === a }, JSON.stringify([t.error, c1, c2]));
    await P.hrAttendance.create({ data: { ...W.cA, employeeId: a, kind: "OUT", at: new Date(`${today}T08:05:00+07:00`), source: "MOBILE", rosterEntryId: ea } });
    const c3 = await confirm(U.owner, t.proposalId);
    ck("S1", { card: ["เปลี่ยนเจ้าของทันที", `กะผู้ขอ «สาขาเหนือ ${tag}»`, `กะเพื่อน «สาขาใต้ ${tag}»` /* ORACLE-EDIT (HRAPI-INT · typed) ◂ */, "เป็นกะของวันนี้", "ลงเวลาไว้แล้ว 1 ครั้ง", "เพื่อนตอบรับเมื่อ"].every((x) => t.summary?.includes(x)), stale: !c3.ok && (await status(t.proposalId)) === "FAILED" && (await row("hrRosterEntry", ea)).employeeId === a }, JSON.stringify([t.summary ?? t, c3]));
    await P.hrEmployee.update({ where: { id: b }, data: { linkedUserId: null } });
  }
  // ── O1 O2 ──
  const ot = async (e: string, day: string, o: Any = {}) => (await P.hrOtRequest.create({ data: { tenantId: o.t ?? TA, systemId: o.s ?? sA, employeeId: e, date: dbDate(day), startAt: new Date(`${day}T18:00:00+07:00`), endAt: new Date(`${day}T20:00:00+07:00`), minutes: 120, timing: "AFTER", status: "PENDING", requestedByUserId: o.by ?? null } })).id as string;
  const closedDay = async (e: string, out: string, worked: number) => {
    const en = await entry(e, y); // overtime waits for a day with a shift
    const id: string[] = [];
    for (const [kind, t] of [["IN", "08:00"], ["OUT", out]]) id.push((await P.hrAttendance.create({ data: { ...W.cA, employeeId: e, kind, at: new Date(`${y}T${t}:00+07:00`), source: "MOBILE", rosterEntryId: en } as Any })).id);
    const d = await P.hrAttendanceDay.create({ data: { ...W.cA, employeeId: e, unitId: u1, date: dbDate(y), slotKey: en, rosterEntryId: en, startMin: 480, endMin: 1020, crossesMidnight: false, status: "ON_TIME", workedMin: worked, inAttendanceId: id[0], outAttendanceId: id[1], judgedAt: new Date() } });
    await JUDGE.recomputeAttendanceDay(W.cA, own, { dayId: d.id, reason: "ปิดวันของข้อสอบ" }); // the real judge fills the rest
  };
  const monthly = (e: string) => P.hrSalaryProfile.create({ data: { ...W.cA, employeeId: e, payType: "MONTHLY", baseSalarySatang: 3_000_000 } });
  {
    const filer = await W.mk("filer", "MANAGER", ["*"], { "hr.employee.create": true, "hr.payadjust.approve": true, "hr.payroll.read": true });
    const other = await W.mk("other", "MANAGER", ["*"], { "hr.employee.create": true, "hr.payadjust.approve": true, "hr.payroll.read": true });
    const bad: string[] = [];
    for (const id of [await ot(E.eX, y, { s: sA2 }), await ot(E.eB, y, { t: TB, s: sB }), W.RAND]) for (const [n, a] of [["hr_ot_requests_decide", { otRequestId: id, decision: "APPROVED" }], ["hr_ot_requests_revoke", { otRequestId: id, reason: "ทดสอบข้ามร้าน" }]] as [string, Any][]) { const r = await tool(U.owner, n, a); if (!isErr(r)) bad.push(`${n} ${id}`); }
    const e = await emp();
    await monthly(e);
    const id = await ot(e, y, { by: filer.id });
    await closedDay(e, "19:30", 690);
    const t = await tool(U.owner, "hr_ot_requests_decide", { otRequestId: id, decision: "APPROVED" });
    const c = await confirm(filer, t.proposalId);
    const st = [await status(t.proposalId), (await row("hrOtRequest", id)).status];
    const c2 = await confirm(other, t.proposalId);
    ck("O1", { foreign: !bad.length, filer: !c.ok && st.join() === "PENDING,PENDING", other: c2.ok && (await row("hrOtRequest", id)).status === "APPROVED", card: /กลายเป็นค่าแรงในงวดที่ยังไม่อนุมัติ คิดจากนาทีที่ทำจริง/.test(t.summary) && /ลงเวลาจริงในช่วงนี้: 90 นาที/.test(t.summary) }, JSON.stringify([bad, c, st, c2, t.summary ?? t]));
  }
  {
    const money = async (e: string) => canon([((await P.hrPayAdjustment.findMany({ where: { employeeId: e }, orderBy: { createdAt: "asc" } })) as Any[]).map((x) => [x.kind, x.amountSatang, x.status, !!x.runId, x.periodKey]), ((await P.hrOtRequest.findMany({ where: { employeeId: e } })) as Any[]).map((x) => [x.status, x.paidMinutes, x.amountSatang])]);
    const bad: string[] = [], seen: string[] = [];
    for (const inRun of [false, true]) {
      const pair: [string, string][] = [];
      const run = inRun ? ((await P.hrPayrollRun.create({ data: { ...W.cA, periodKey: y.slice(0, 7), payDate: new Date(), status: "DRAFT" } })).id as string) : null;
      for (let i = 0; i < 2; i++) {
        const e = await emp();
        await monthly(e);
        const id = await ot(e, y);
        await closedDay(e, "20:00", 720);
        const ap = await OT.decideOtRequest(W.cA, own, id, "APPROVED");
        if (!ap.ok || !ap.settled) bad.push(`approve ${JSON.stringify(ap)}`);
        if (run) await P.hrPayAdjustment.updateMany({ where: { employeeId: e }, data: { runId: run } });
        pair.push([e, id]);
      }
      if (run) await P.hrPayrollRun.update({ where: { id: run }, data: { status: "APPROVED" } });
      const s = await OT.revokeOtRequest(W.cA, own, pair[0]![1], { reason: "ลูกค้ายกเลิกงาน" });
      const t = await tool(U.owner, "hr_ot_requests_revoke", { otRequestId: pair[1]![1], reason: "ลูกค้ายกเลิกงาน" });
      const c = await confirm(U.owner, t.proposalId);
      const [ma, mb] = [await money(pair[0]![0]), await money(pair[1]![0])];
      seen.push(ma);
      if (!s.ok || !c.ok || ma !== mb || !/CANCELLED/.test(mb)) bad.push(`${inRun} ${JSON.stringify([s, c])} ${ma} ${mb}`);
      if (run) { await P.hrPayAdjustment.updateMany({ where: { runId: run }, data: { runId: null } }); await P.hrPayrollRun.delete({ where: { id: run } }); }
    }
    ck("O2", { twins: !bad.length, differ: seen[0] !== seen[1] }, `${bad.join(" · ")} ${seen}`);
  }
  // ── C1 C2 ──
  {
    const e = await emp();
    const t = await tool(U.owner, "hr_attendance_clock_for", { employeeId: e, kind: "IN", note: `จดไว้ ${tag}` });
    const p = await prop(t.proposalId);
    const shown = p.payload.expect.at as string;
    // the card is five minutes old when it is pressed (the stored time and its fingerprint move together, as a real wait would leave them)
    const age = async (id: string, minutes: number) => { const q = await prop(id); const x = q.payload; const at = new Date(Date.parse(x.expect.at) - minutes * 60_000).toISOString(); const expect = { ...x.expect, at }; const { createHash } = await import("node:crypto"); const basis = createHash("sha256").update(JSON.stringify(Object.keys(expect).sort().map((k) => [k, expect[k]]))).digest("base64url"); await P.aiProposal.update({ where: { id }, data: { payload: { ...x, expect, basis } } }); return at; };
    const at = await age(t.proposalId, 5);
    const c = await confirm(U.owner, t.proposalId);
    const a = (await P.hrAttendance.findMany({ where: { employeeId: e } })) as Any[];
    const e2 = await emp();
    const t2 = await tool(U.owner, "hr_attendance_clock_for", { employeeId: e2, kind: "IN" });
    await age(t2.proposalId, 16);
    const c2 = await confirm(U.owner, t2.proposalId);
    ck("C1", { shown: !!shown && /เวลาที่เสนอ/.test(t.summary) && /ภายใน 15 นาที/.test(t.summary), row: c.ok && a.length === 1 && a[0].at.toISOString() === at, expired: !c2.ok && /หมดอายุ/.test(c2.note) && (await status(t2.proposalId)) === "FAILED" && (await P.hrAttendance.count({ where: { employeeId: e2 } })) === 0 }, JSON.stringify([t.summary ?? t, c, a[0]?.at, at, c2]));
    const me = await W.mk("selfclock", "MANAGER", [u1], { "hr.employee.create": true });
    const mine = await emp({ linkedUserId: me.id });
    const s1 = await tool(me, "hr_attendance_clock_for", { employeeId: mine, kind: "IN" });
    const s2 = await tool(U.owner, "hr_attendance_clock_for", { employeeId: mine, kind: "IN" });
    const sc = await confirm(me, s2.proposalId);
    const o1 = await tool(U.owner, "hr_attendance_clock_for", { employeeId: E.eOwn, kind: "OUT" });
    const oc = await confirm(U.owner, o1.proposalId);
    const again = await tool(U.owner, "hr_attendance_clock_for", { employeeId: e, kind: "IN" });
    await P.hrLeave.create({ data: { ...W.cA, employeeId: e2, type: "PERSONAL", fromDate: dbDate(today), toDate: dbDate(today), status: "APPROVED" } });
    const lv = await tool(U.owner, "hr_attendance_clock_for", { employeeId: e2, kind: "IN" });
    ck("C2", { self: isErr(s1) && /ตัวเอง/.test(s1.error), press: !sc.ok && (await status(s2.proposalId)) === "PENDING" && (await P.hrAttendance.count({ where: { employeeId: mine } })) === 0, owner: oc.ok, out: /ลงออกงานทั้งที่ไม่มีรอบที่เข้างานอยู่/.test(o1.summary), again: /ลงเข้างานซ้ำ/.test(again.summary), leave: /ใบลาที่อนุมัติแล้ว/.test(lv.summary) }, JSON.stringify([s1, sc, oc, o1.summary, again.summary, lv.summary]));
    await P.hrEmployee.update({ where: { id: mine }, data: { linkedUserId: null } });
  }
  // ── R1 ──
  {
    const e = await emp();
    const day = addDay(today, -2);
    const id = await entry(e, day);
    const punch = (k: string, t: string) => P.hrAttendance.create({ data: { ...W.cA, employeeId: e, kind: k, at: new Date(`${day}T${t}:00+07:00`), source: "MOBILE", rosterEntryId: id } });
    await punch("IN", "08:00"); await punch("OUT", "17:00");
    const d = (await P.hrAttendanceDay.create({ data: { ...W.cA, employeeId: e, unitId: u1, date: dbDate(day), slotKey: id, rosterEntryId: id, status: "LATE", lateMin: 45, workedMin: 300, startMin: 480, endMin: 1020, judgedAt: new Date() } })).id as string;
    const t = await tool(U.owner, "hr_attendance_recompute", { dayId: d, reason: "ตรวจใหม่" });
    await P.hrAttendance.updateMany({ where: { employeeId: e, kind: "IN" }, data: { at: new Date(`${day}T09:00:00+07:00`) } });
    const stale = await confirm(U.owner, t.proposalId);
    const t2 = await tool(U.owner, "hr_attendance_recompute", { dayId: d, reason: "ตรวจใหม่" });
    const c2 = await confirm(U.owner, t2.proposalId);
    const now = await row("hrAttendanceDay", d);
    const none = await tool(U.owner, "hr_attendance_recompute", { dayId: d, reason: "ตรวจใหม่" });
    await P.hrAttendance.deleteMany({ where: { employeeId: e } });
    await P.hrRosterEntry.delete({ where: { id } });
    const t3 = await tool(U.owner, "hr_attendance_recompute", { dayId: d, reason: "กะถูกลบ" });
    const c3 = await confirm(U.owner, t3.proposalId);
    ck("R1", { card: /ผลตอนนี้: สาย · สาย 45/.test(t.summary) && /ผลใหม่: ตรงเวลา · สาย 0/.test(t.summary), stale: !stale.ok && (await status(t.proposalId)) === "FAILED", second: c2.ok && now?.lateMin === 60 && /สาย 60/.test(t2.summary) && /ผลของวันนั้นเปลี่ยน/.test(c2.note), none: isErr(none) && /เหมือนเดิม/.test(none.error), orphan: /จะถูกลบ/.test(t3.summary) && c3.ok && /ถูกลบ/.test(c3.note) && (await row("hrAttendanceDay", d)) === null }, JSON.stringify([t.summary ?? t, stale, t2.summary ?? t2, c2, none, t3.summary ?? t3, c3]));
  }
  // ── H1 F1 X1 ──
  {
    const SK = await D.imp("@/lib/ai/skills");
    const DTO = await D.imp("@/lib/ai/secretary/dto");
    const p = await pol({ cat: "PERSONAL", name: "ยี่สิบ", quota: null });
    const one = await leave(await emp(), p, addDay(far, 56), addDay(far, 56), { days: 1, type: "PERSONAL" });
    const t = await tool(U.owner, "hr_leaves_decide", { leaveId: one, decision: "APPROVED" });
    const old = await tool(U.owner, "hr_decide_leave", { leaveId: one, decision: "APPROVED" });
    ck("H1", { person: !!t.proposalId && /วันที่ลา/.test(t.summary) && /ค่าจ้าง/.test(t.summary) && /ยี่สิบ/.test(t.summary), retired: SK.skillOfTool("hr_decide_leave") === null && !!old.proposalId }, JSON.stringify([t, old]));
    const ids: string[] = [];
    for (let i = 0; i < 20; i++) ids.push(await leave(await emp(), p, addDay(far, 63 + i), addDay(far, 63 + i), { days: 1, type: "PERSONAL" }));
    const big = await tool(U.owner, "hr_leaves_decide_batch", { leaveIds: ids, decision: "APPROVED" });
    const few = await tool(U.owner, "hr_leaves_decide_batch", { leaveIds: ids.slice(0, 6), decision: "APPROVED" });
    const lines = String(few.summary).split("\n");
    const first = await confirm(U.owner, few.proposalId, {});
    // five items fail for five different reasons — every number must be named
    const cr = await corr(await emp(), addDay(today, -5));
    const RD = await import("node:fs").then((f) => f.readFileSync("src/lib/modules/hr/api/ops/requests-decide.ts", "utf8"));
    ck("F1", { big: big.proposalId ? ids.length === String(big.summary).split("\n").filter((l) => /^- \d+\./.test(l)).length : /ยาวเกินกว่าจะแสดง/.test(big.error), first: /^- อนุมัติ 6 รายการ: ใบลา 6$/.test(lines[1] ?? ""), two: !first.ok && first.needsSecondConfirm === true && (await prop(few.proposalId)).risk === "DESTRUCTIVE", numbers: /เหตุอื่น/.test(RD) }, JSON.stringify([big.error ?? "fits", lines.slice(0, 3), first]));
    const secret = `ผ่าตัด${tag}`;
    const x = [await tool(U.owner, "hr_requests_decide_batch", { items: [{ type: "CORRECTION", id: cr }], decision: "REJECTED", reason: secret }), await tool(U.owner, "hr_attendance_clock_for", { employeeId: await emp(), kind: "IN", note: secret })];
    const dto = [];
    for (const q of x) dto.push(DTO.proposalDto(await prop(q.proposalId)));
    const plain = DTO.proposalDto({ id: "x", kind: "account.documents.create", risk: "NORMAL", summary: "s", payload: { opId: "documents.create", input: { a: 1 } }, createdAt: new Date(), expiresAt: new Date() });
    ck("X1", { hidden: dto.every((q) => !("input" in q) && q.editable === false && !JSON.stringify({ ...q, summary: 0 }).includes(secret) /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): the card itself shows the text to the person who confirms */), control: plain.editable === true && plain.input?.a === 1 }, JSON.stringify([x.map((q) => q.error ?? "ok"), dto]));
  }
  void K; void sA;
}

let crashed = "";
try { await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
const left = await D.close();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
