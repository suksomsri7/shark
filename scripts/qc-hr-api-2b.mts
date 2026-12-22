// QC — HRAPI-2 fix round (HRAPI-24-FIX): published shifts and leave that touch pay need a person · cards say what will happen · nothing leaks to keys
//   Money checks read the REAL pay (payOf: v2 draft run of the open month), not only the answer code.
// Run: bash scripts/iso.sh bash scripts/<qc-hr|qc4>.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-2b.mts
import { type Any, type Base, type Sev, addDay, canon, dbDate, errText, failedKeys, makeRegistry, vOf } from "./qc-hr-lib.mjs";
import { HUMAN, isErr, openDoors } from "./qc-hr-api-fix-lib.mjs";

const SUITE = "qc-hr-api-2b";
const CHECKS = `
B1|[pay] key moves today's PUBLISHED shift to a later one = 403 human_confirmation_required, lateness and pay lines unchanged · an unpublished draft stays direct · a person confirms = lateness gone from the pay of the open month
B2|[pay] key deletes today's published shift = 403, day type and pay lines unchanged · a person confirms = the worked day becomes a day off paid as holiday work
B3|the lock itself refuses: moveEntry/removeEntry with draftOnly on a published row (published while the key was asking) write nothing · the draft row passes
P1|person moves a published shift to somebody else: that employee sees it at once in "my week", nobody is notified · card: already published, effect on attendance at once, clock rows released, branch change · done text and liveNow say the same
P2|proposal of a create/update: the target shift's times change before confirming = FAILED, nothing written · same proposal without a change = written
P3|proposal of a delete: the row changes before confirming = FAILED, still there
L1|leaves.cancel by a key: PENDING future = direct · PENDING already started, and the owner's own APPROVED future leave = 403, still as before · a person confirms each: cancelled, days back
L2|[pay] a started PENDING leave holds the month (no pay run) and the key's 403 leaves it so; after the person cancels it the month runs and the day is absent
L3|leaves.cancel needs the leave scopes: a key with only hr.time.write = 403 scope_missing on REST and MCP · hr-leave scopes alone (keys issued before) = 403 too
L4|leaves.cancel card: kind, state, days back to the quota, effect on pay when started or approved · head line has no leave kind · the state changes before confirming = FAILED
W1|cancel by the employee the request belongs to (filed by somebody else): correction, overtime and leave are all cancelled
C1|correction CHANGE and VOID proposed and confirmed through the tool: old row voided, new row written, once
O1|the same overtime filed twice at the same moment with different idempotency keys = one row, the other OVERLAP · second request on one holiday = DUPLICATE
R1|room with other people: correction, overtime and leave-cancel proposals refused, nothing proposed · own chat = proposed
G1|generate and copy cards say how many shifts, how many people and what is skipped, equal to what is then written · an empty source week says 0 · a source row changed before confirming = FAILED
G2|generate and copy answer entryIds: the key deletes exactly its own work with them · skippedBy counts the closed holiday, the existing day, the past day and the archived shift
N1|a key without pay or leave scopes: "no pay rate" and "on leave" give the same generic code NOT_ELIGIBLE · copy and add never name a leave (leaveChecked false both with and without one) · a key with hr.leave.read gets the ON_LEAVE warning
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`API2B-${id}`, "HRAPI-24-FIX", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "API2B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1400));

const D = await openDoors(SUITE, "qc-hr-api2b-");
const { P, tag } = D;

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, u1, u2, sA, today, monday, tool, rest, confirm, prop, status, key, emp, payOf, paySystem } = W;
  const hint = (r: Any, code: string) => r.hint.includes(`code=${code}`);
  const K = await key("full");
  const RO = await D.imp("@/lib/modules/hr/roster");
  const SELF = await D.imp("@/lib/modules/hr/self");
  const row = (t: string, id: string) => P[t].findFirst({ where: { id } }) as Promise<Any>;
  const other = today === addDay(monday, 6) ? addDay(today, -1) : addDay(today, 1); // another day of this week

  // ── B1 B2 ──
  const scene = async (name: string) => {
    const S = await paySystem(name);
    const [early, late] = [await S.shift(480, 1020), await S.shift(600, 1140)];
    const e = await S.person();
    const id = await S.entry(e, today, early, 480, 1020);
    await S.entry(e, other, early, 480, 1020);
    await S.punch(e, "IN", `${today}T09:20`, id);
    await S.punch(e, "OUT", `${today}T17:00`, id);
    return { ...S, early, late, e, id };
  };
  {
    const S = await scene("สาย");
    const before = await payOf(S.sys, S.e, today);
    const r = await rest("PATCH", `/roster/entries/${S.id}`, S.key, { shiftId: S.late });
    const [kept, after] = [await row("hrRosterEntry", S.id), await payOf(S.sys, S.e, today)];
    const far = addDay(monday, 21);
    const draft = await S.entry(S.e, far, S.early, 480, 1020, false);
    const d = await rest("PATCH", `/roster/entries/${draft}`, S.key, { shiftId: S.late });
    const t = await tool(U.owner, "hr_roster_entries_update", { entryId: S.id, shiftId: S.late, hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const paid = await payOf(S.sys, S.e, today);
    ck("B1", { late: before.day?.late === 80 && before.state === "PAID", refused: r.code === HUMAN && /hr_roster_entries_update/.test(r.hint), row: kept.shiftId === S.early && kept.published === true, same: canon(after) === canon(before), draft: d.st === 200 && d.data.liveNow === false && (await row("hrRosterEntry", draft)).shiftId === S.late, confirmed: c.ok, changed: paid.day?.late === 0 && canon(paid) !== canon(before) }, JSON.stringify([before, r.code, after, d.code, c, paid]));
  }
  {
    const S = await scene("ลบ");
    const before = await payOf(S.sys, S.e, today);
    const r = await rest("DELETE", `/roster/entries/${S.id}`, S.key);
    const after = await payOf(S.sys, S.e, today);
    const t = await tool(U.owner, "hr_roster_entries_delete", { entryId: S.id, hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const paid = await payOf(S.sys, S.e, today);
    ck("B2", { worked: before.state === "PAID" && before.day?.dayClass === "WORKDAY" && !before.lines.some((l) => l.startsWith("HOLIDAY_WORK")), refused: r.code === HUMAN && !!(await prop(t.proposalId)), same: canon(after) === canon(before), card: /2 รายการ จะถูกปลด/.test(t.summary) && /ลบแล้วหายจากตารางของพนักงานทันที/.test(t.summary) && /คิดสาย ขาด และวันหยุดด้วยค่าใหม่ทันที/.test(t.summary), confirmed: c.ok && /มีผลกับการคิดเวลาทำงานทันที/.test(c.note) && (await row("hrRosterEntry", S.id)) === null, dayOff: (paid.day?.holidayWork ?? 0) > 0 && paid.lines.some((l) => l.startsWith("HOLIDAY_WORK")) && paid.gross !== before.gross }, JSON.stringify([before, r.code, after, c, paid, t.summary]));
  }
  // ── B3 ──
  {
    const S = await paySystem("ล็อก");
    const [a, b] = [await S.shift(480, 1020), await S.shift(600, 1140)];
    const e = await S.person();
    const [pub, dr] = [await S.entry(e, addDay(today, 9), a, 480, 1020), await S.entry(e, addDay(today, 10), a, 480, 1020, false)];
    const v = vOf(U.owner);
    const x = [await RO.moveEntry(S.ctx, v, pub, { shiftId: b }, { draftOnly: true }), await RO.removeEntry(S.ctx, v, pub, { draftOnly: true })];
    const y = [await RO.moveEntry(S.ctx, v, dr, { shiftId: b }, { draftOnly: true }), await RO.removeEntry(S.ctx, v, dr, { draftOnly: true })];
    ck("B3", { refused: x.every((r: Any) => !r.ok && r.reason === RO.ROSTER_TEXT.publishedLocked), kept: (await row("hrRosterEntry", pub))?.shiftId === a, draft: y.every((r: Any) => r.ok) && (await row("hrRosterEntry", dr)) === null }, JSON.stringify([x, y]));
  }

  // ── plain fixtures in system A ──
  const shift = async (name: string, a: number, b: number, o: Any = {}) => (await P.hrShift.create({ data: { tenantId: TA, systemId: sA, unitId: o.u ?? null, name: `${name} ${tag}`, startMin: a, endMin: b, breakMin: 60, active: o.active !== false } })).id as string;
  const [sh1, sh2, dead] = [await shift("กลาง", 600, 1080), await shift("บ่าย", 780, 1260), await shift("เลิกใช้", 500, 900)];
  const entry = async (e: string, day: string, o: Any = {}) => (await P.hrRosterEntry.create({ data: { tenantId: TA, systemId: sA, employeeId: e, date: dbDate(day), shiftId: o.sh ?? sh1, unitId: o.u ?? u1, startMin: 600, endMin: 1080, breakMin: 60, crossesMidnight: false, published: o.pub === true, publishedAt: o.pub ? new Date(Date.now() - 60_000) : null } })).id as string;
  const notes = () => P.appNotification.count({ where: { tenantId: TA } }) as Promise<number>;

  // ── P1 ──
  {
    const who = await W.mk("mine", "STAFF", [], {});
    const [a, b] = [await emp(), await emp({ unitId: u2, linkedUserId: who.id })];
    const day = addDay(monday, 9);
    const id = await entry(a, day, { pub: true });
    await P.hrAttendance.create({ data: { tenantId: TA, systemId: sA, employeeId: a, kind: "IN", at: new Date(`${today}T08:00:00+07:00`), source: "MOBILE", rosterEntryId: id } });
    const [n0, w0] = [await notes(), await SELF.myWeek({ tenantId: TA, userId: who.id }, { week: day })];
    const t = await tool(U.owner, "hr_roster_entries_update", { entryId: id, employeeId: b });
    const c = await confirm(U.owner, t.proposalId);
    const w1 = await SELF.myWeek({ tenantId: TA, userId: who.id }, { week: day });
    const has = (w: Any) => JSON.stringify(w).includes(`กลาง ${tag}`);
    ck("P1", { unseen: w0.ok && !has(w0), seen: w1.ok && has(w1), quiet: (await notes()) === n0, card: ["ประกาศแล้ว", "พนักงานเห็นกะใหม่ทันที", "ไม่มีการแจ้งเตือน", "คิดสาย ขาด และวันหยุดด้วยค่าใหม่ทันที", "1 รายการ จะถูกปลด", "สาขาของกะ", `สาขาใต้ ${tag}`, "วันอื่นในสัปดาห์"].every((x) => t.summary.includes(x)) && !/ต้องเผยแพร่ใหม่/.test(t.summary), done: c.ok && /เห็นทันที/.test(c.note) && !/ยังไม่ประกาศ/.test(c.note), unbound: (await P.hrAttendance.count({ where: { rosterEntryId: id } })) === 0 }, JSON.stringify([t.summary, c, w0, w1]));
  }
  // ── P2 P3 ──
  {
    const e = await emp();
    const s = await shift("ปรับได้", 600, 1080);
    const id = await entry(e, addDay(monday, 10));
    const mk = async () => [await tool(U.owner, "hr_roster_entries_create", { employeeId: e, date: addDay(monday, 11), shiftId: s }), await tool(U.owner, "hr_roster_entries_update", { entryId: id, shiftId: s })];
    const p = await mk();
    await P.hrShift.update({ where: { id: s }, data: { startMin: 720 } });
    const c = [await confirm(U.owner, p[0].proposalId), await confirm(U.owner, p[1].proposalId)];
    const st = [await status(p[0].proposalId), await status(p[1].proposalId)];
    const none = (await P.hrRosterEntry.count({ where: { employeeId: e } })) === 1 && (await row("hrRosterEntry", id)).shiftId === sh1;
    const q = await mk();
    const ok = [await confirm(U.owner, q[0].proposalId), await confirm(U.owner, q[1].proposalId)];
    ck("P2", { stale: c.every((x) => !x.ok) && st.join() === "FAILED,FAILED", none, control: ok.every((x) => x.ok) && (await row("hrRosterEntry", id)).startMin === 720 }, JSON.stringify([c, st, ok]));
    const d = await tool(U.owner, "hr_roster_entries_delete", { entryId: id });
    await P.hrRosterEntry.update({ where: { id }, data: { endMin: 1200 } });
    const dc = await confirm(U.owner, d.proposalId);
    ck("P3", { stale: !dc.ok && (await status(d.proposalId)) === "FAILED", there: !!(await row("hrRosterEntry", id)) }, JSON.stringify(dc));
  }

  // ── L1 L4 ──
  const leave = async (e: string, from: string, to: string, o: Any = {}) => (await P.hrLeave.create({ data: { tenantId: TA, systemId: o.sys ?? sA, employeeId: e, filedById: "filer" in o ? o.filer : U.owner.id, type: o.type ?? "SICK", days: 2, fromDate: dbDate(from), toDate: dbDate(to), status: o.status ?? "PENDING" } })).id as string;
  {
    const own = W.E.eOwn;
    const [fut, begun, appr] = [await leave(await emp(), addDay(today, 5), addDay(today, 6)), await leave(await emp(), addDay(today, -1), addDay(today, 1)), await leave(own, addDay(today, 5), addDay(today, 6), { status: "APPROVED" })];
    const r = [await rest("POST", `/leaves/${fut}/cancel`, K), await rest("POST", `/leaves/${begun}/cancel`, K), await rest("POST", `/leaves/${appr}/cancel`, K)];
    const st = [(await row("hrLeave", fut)).status, (await row("hrLeave", begun)).status, (await row("hrLeave", appr)).status];
    const t = [await tool(U.owner, "hr_leaves_cancel", { leaveId: begun }), await tool(U.owner, "hr_leaves_cancel", { leaveId: appr })];
    const c = [await confirm(U.owner, t[0].proposalId), await confirm(U.owner, t[1].proposalId)];
    const end = [(await row("hrLeave", begun)).status, (await row("hrLeave", appr)).status];
    ck("L1", { direct: r[0]!.st === 200, human: r.slice(1).every((x) => x.code === HUMAN && /hr_leaves_cancel/.test(x.hint)), state: st.join() === "CANCELLED,PENDING,APPROVED", confirmed: c.every((x) => x.ok), end: end.join() === "CANCELLED,CANCELLED" }, JSON.stringify([r.map((x) => x.code), st, t, c, end]));
    const f2 = await leave(await emp(), addDay(today, 7), addDay(today, 8));
    const p = await tool(U.owner, "hr_leaves_cancel", { leaveId: f2 });
    await P.hrLeave.update({ where: { id: f2 }, data: { status: "APPROVED", decidedById: W.U.mgr.id } });
    const raced = await confirm(U.owner, p.proposalId);
    const [h0, h1] = [String(t[0].summary), String(t[1].summary)];
    ck("L4", { kind: /- ประเภท: ลาป่วย/.test(h0) && !/ลาป่วย/.test(h0.split("\n")[0]!), begun: /รออนุมัติ → ยกเลิก/.test(h0) && /รวมวันที่เริ่มไปแล้ว/.test(h0) && /ขาดงาน/.test(h0), approved: /อนุมัติแล้ว → ยกเลิก/.test(h1) && /2 วัน คืนเข้าโควตา/.test(h1) && /กลับเป็นวันทำงานปกติ/.test(h1), future: !/ผลต่อค่าจ้าง/.test(p.summary), raced: !raced.ok && (await status(p.proposalId)) === "FAILED" && (await row("hrLeave", f2)).status === "APPROVED" }, JSON.stringify([h0, h1, p.summary, raced]));
  }
  // ── L2 ──
  {
    const S = await paySystem("ลา");
    const sh = await S.shift(480, 1020);
    const e = await S.person();
    await S.entry(e, today, sh, 480, 1020);
    const id = await leave(e, today, today, { sys: S.sys });
    const before = await payOf(S.sys, e, today);
    const r = await rest("POST", `/leaves/${id}/cancel`, S.key);
    const same = await payOf(S.sys, e, today);
    const t = await tool(U.owner, "hr_leaves_cancel", { leaveId: id, hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const after = await payOf(S.sys, e, today);
    ck("L2", { refused: r.code === HUMAN, same: canon(same) === canon(before), confirmed: c.ok, changed: canon(after) !== canon(before) && (after.day?.absent ?? 0) > 0 && after.state === "PAID" && before.state !== "PAID" }, JSON.stringify([before, r.code, same, c, after]));
  }
  // ── L3 ──
  {
    const [kt, kl] = [await key("timeonly", ["hr.leave.read", "hr.time.write"]), await key("leaveonly", ["hr.leave.read", "hr.leave.request", "hr.leave.decide"])];
    const id = await leave(await emp(), addDay(today, 5), addDay(today, 6));
    const r = [await rest("POST", `/leaves/${id}/cancel`, kt), await rest("POST", `/leaves/${id}/cancel`, kl)];
    const t = [await tool(kt, "hr_leaves_cancel", { leaveId: id }), await tool(kl, "hr_leaves_cancel", { leaveId: id })];
    ck("L3", { rest: r.every((x) => x.code === "403:scope_missing"), tool: t.every(isErr), kept: (await row("hrLeave", id)).status === "PENDING" }, JSON.stringify([r.map((x) => x.code), t]));
  }
  // ── W1 ──
  {
    const me = await W.mk("party", "STAFF", [u1], { "hr.employee.create": true, "hr.leave.request": true });
    const e = await emp({ linkedUserId: me.id });
    const base = { tenantId: TA, systemId: sA, employeeId: e };
    const at = (d: string, t: string) => new Date(`${d}T${t}:00+07:00`);
    const [y, f] = [addDay(today, -1), addDay(today, 3)];
    const cor = (await P.hrTimeCorrection.create({ data: { ...base, requestedByUserId: U.owner.id, kind: "IN", action: "ADD", day: dbDate(y), proposedAt: at(y, "09:00"), reason: "ลืม", status: "PENDING" } })).id as string;
    const ot = (await P.hrOtRequest.create({ data: { ...base, requestedByUserId: U.owner.id, date: dbDate(f), startAt: at(f, "18:00"), endAt: at(f, "20:00"), minutes: 120, timing: "BEFORE", status: "PENDING" } })).id as string;
    const lv = await leave(e, addDay(today, 30), addDay(today, 31));
    const t = [await tool(me, "hr_corrections_cancel", { correctionId: cor }), await tool(me, "hr_ot_requests_cancel", { otRequestId: ot }), await tool(me, "hr_leaves_cancel", { leaveId: lv })];
    const c = [];
    for (const x of t) c.push(await confirm(me, x.proposalId));
    ck("W1", { proposed: t.every((x) => !!x.proposalId), done: c.every((x) => x.ok), rows: [(await row("hrTimeCorrection", cor)).status, (await row("hrOtRequest", ot)).status, (await row("hrLeave", lv)).status].join() === "CANCELLED,CANCELLED,CANCELLED" }, JSON.stringify([t, c]));
    await P.hrEmployee.update({ where: { id: e }, data: { linkedUserId: null } });
  }
  // ── C1 ──
  {
    const e = await emp();
    const y = addDay(today, -2);
    const punch = async (k: string, t: string) => (await P.hrAttendance.create({ data: { tenantId: TA, systemId: sA, employeeId: e, kind: k, at: new Date(`${y}T${t}:00+07:00`), source: "MOBILE" } })).id as string;
    const [i, o] = [await punch("IN", "09:00"), await punch("OUT", "17:00")];
    const t1 = await tool(U.owner, "hr_corrections_create", { employeeId: e, action: "CHANGE", attendanceId: i, at: `${y}T08:30`, requestNote: "นาฬิกาเสีย" });
    const c1 = await confirm(U.owner, t1.proposalId);
    const again = await confirm(U.owner, t1.proposalId);
    const t2 = await tool(U.owner, "hr_corrections_create", { employeeId: e, action: "VOID", attendanceId: o, requestNote: "ลงผิดคน" });
    const c2 = await confirm(U.owner, t2.proposalId);
    const live = ((await P.hrAttendance.findMany({ where: { employeeId: e }, orderBy: { at: "asc" } })) as Any[]).map((x) => `${x.kind}${new Date(x.at.getTime() + 7 * 3_600_000).toISOString().slice(11, 16)}${x.voidedAt ? "x" : ""}`).join();
    ck("C1", { ok: c1.ok && c2.ok && !again.ok, rows: live === "IN08:30,IN09:00x,OUT17:00x" }, JSON.stringify([t1, c1, t2, c2, live]));
  }
  // ── O1 ──
  {
    const e = await emp();
    await P.hrSalaryProfile.create({ data: { tenantId: TA, systemId: sA, employeeId: e, payType: "MONTHLY", baseSalarySatang: 3_000_000 } });
    const day = addDay(today, 2);
    const b = { employeeId: e, date: day, start: "18:00", end: "20:00" };
    const two = await Promise.all([rest("POST", "/ot-requests", K, b), rest("POST", "/ot-requests", K, b)]);
    const n = await P.hrOtRequest.count({ where: { employeeId: e } });
    const hol = addDay(today, 4);
    await P.hrHoliday.create({ data: { tenantId: TA, systemId: sA, unitId: null, date: dbDate(hol), name: `หยุด ${tag}`, kind: "PUBLIC", shopOpen: true } });
    const h1 = await rest("POST", "/ot-requests", K, { ...b, date: hol, start: "09:00", end: "12:00" });
    const h2 = await rest("POST", "/ot-requests", K, { ...b, date: hol, start: "14:00", end: "16:00" });
    ck("O1", { one: n === 1 && two.filter((x) => x.st === 200).length === 1, overlap: two.some((x) => x.st === 409 && hint(x, "OVERLAP")), holiday: h1.st === 200 && h2.st === 409 && hint(h2, "DUPLICATE") }, JSON.stringify([two.map((x) => `${x.code} ${x.hint}`), n, h1.code, h2.code, h2.hint]));
    await P.hrHoliday.deleteMany({ where: { tenantId: TA, systemId: sA } });
  }
  // ── R1 ──
  {
    const r = await W.room(U.owner, [W.U.mgr]);
    const e = await emp();
    const lv = await leave(e, addDay(today, 20), addDay(today, 21));
    const calls: [string, Any][] = [["hr_corrections_create", { employeeId: e, action: "ADD", kind: "IN", at: `${addDay(today, -1)}T09:00`, requestNote: "ผ่าตัด" }], ["hr_ot_requests_create", { employeeId: e, date: addDay(today, 2), start: "18:00", end: "20:00", requestNote: "ผ่าตัด" }], ["hr_leaves_cancel", { leaveId: lv }]];
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const no = [];
    for (const [t, a] of calls) no.push(await tool(U.owner, t, a, { conv: r }));
    const n1 = await P.aiProposal.count({ where: { tenantId: TA } });
    const yes = [];
    for (const [t, a] of calls) yes.push(await tool(U.owner, t, a));
    ck("R1", { refused: no.every((x) => isErr(x) && /แชทส่วนตัว/.test(x.error)), none: n0 === n1, chat: yes.every((x) => !!x.proposalId) }, JSON.stringify([no, yes]));
  }
  // ── G1 G2 ──
  {
    const S = await paySystem("ชุด");
    const [w1, w2, w3] = [addDay(monday, 14), addDay(monday, 21), addDay(monday, 28)];
    const [a, off] = [await S.shift(600, 1080), await S.shift(500, 900)];
    const [e1, e2] = [await S.person(), await S.person()];
    for (const e of [e1, e2]) await S.weekly(e, 600, 1080, "2025-01-01");
    await S.entry(e1, addDay(w1, 1), a, 600, 1080, false);
    await P.hrHoliday.create({ data: { tenantId: TA, systemId: S.sys, unitId: null, date: dbDate(addDay(w1, 2)), name: `ปิด ${tag}`, kind: "PUBLIC", shopOpen: false } });
    const t = await tool(U.owner, "hr_roster_generate", { from: w1, to: addDay(w1, 6), hrSystemId: S.sys });
    const g = await rest("POST", "/roster/generate", S.key, { from: w1, to: addDay(w1, 6) });
    const ids = (g.data?.entryIds ?? []) as string[];
    const mine = ((await P.hrRosterEntry.findMany({ where: { systemId: S.sys, source: "TEMPLATE" }, select: { id: true } })) as Any[]).map((x) => x.id).sort();
    const stale = await confirm(U.owner, t.proposalId); // the key filled the week meanwhile
    const undo = [];
    for (const id of ids) undo.push((await rest("DELETE", `/roster/entries/${id}`, S.key)).st);
    const left = await P.hrRosterEntry.count({ where: { systemId: S.sys } });
    // copy: a closed holiday, an archived shift and an existing day in the target week
    await S.entry(e2, w1, off, 500, 900, false);
    await P.hrShift.update({ where: { id: off }, data: { active: false } });
    await S.entry(e2, addDay(w1, 3), a, 600, 1080, true);
    await S.entry(e2, addDay(w1, 4), a, 600, 1080, true);
    await S.entry(e2, addDay(w2, 4), a, 600, 1080, false);
    await P.hrHoliday.create({ data: { tenantId: TA, systemId: S.sys, unitId: null, date: dbDate(addDay(w2, 1)), name: `ปิด2 ${tag}`, kind: "PUBLIC", shopOpen: false } });
    const t2 = await tool(U.owner, "hr_roster_copy_week", { fromWeek: w1, toWeek: w2, hrSystemId: S.sys });
    const cp = await rest("POST", "/roster/copy-week", S.key, { fromWeek: w1, toWeek: w2 });
    const empty = await tool(U.owner, "hr_roster_copy_week", { fromWeek: addDay(monday, 70), toWeek: w3, hrSystemId: S.sys });
    const t3 = await tool(U.owner, "hr_roster_copy_week", { fromWeek: w1, toWeek: w3, hrSystemId: S.sys });
    const n3 = await P.hrRosterEntry.count({ where: { systemId: S.sys } });
    await P.hrRosterEntry.updateMany({ where: { systemId: S.sys, employeeId: e2, date: dbDate(addDay(w1, 3)) }, data: { date: dbDate(addDay(w1, 5)) } });
    const c3 = await confirm(U.owner, t3.proposalId);
    const past = await rest("POST", "/roster/generate", S.key, { from: addDay(today, -2), to: today });
    ck("G1", { gen: t.summary.includes(`${g.data?.created} กะ ของพนักงาน 2 คน`) && g.data?.created === 11 && /ข้าม: 3 รายการ/.test(t.summary) && /วันหยุดร้านปิด 2/.test(t.summary), stale: !stale.ok && (await status(t.proposalId)) === "FAILED", copy: t2.summary.includes(`${cp.data?.created} กะ ของพนักงาน 1 คน`) && cp.data?.created === 1, empty: /จำนวน: 0 กะ/.test(empty.summary), moved: !c3.ok && (await P.hrRosterEntry.count({ where: { systemId: S.sys } })) >= n3 && (await P.hrRosterEntry.count({ where: { systemId: S.sys, date: { gte: dbDate(w3) } } })) === 0 }, JSON.stringify([t.summary, g.data, stale, t2.summary, cp.data, empty.summary, c3]));
    ck("G2", { ids: canon([...ids].sort()) === canon(mine) && ids.length === 11 && g.data.entryIdsTruncated === false, undone: undo.every((x) => x === 200) && left === 1, gen: g.data?.skippedBy?.HOLIDAY === 2 && g.data.skippedBy.EXISTS === 1, copy: cp.data?.skippedBy?.HOLIDAY === 1 && cp.data.skippedBy.SHIFT_ARCHIVED === 1 && cp.data.skippedBy.EXISTS === 1 && cp.data.entryIds.length === 1, past: past.data?.skippedBy?.PAST === 4 }, JSON.stringify([ids.length, mine.length, undo, left, g.data?.skippedBy, cp.data?.skippedBy, past.data ?? past.err]));
  }
  // ── N1 ──
  {
    const blind = await key("blind", ["hr.employee.read", "hr.roster.read", "hr.roster.write", "hr.time.write"]);
    const seeing = await key("seeing", ["hr.employee.read", "hr.roster.read", "hr.leave.read", "hr.roster.write", "hr.time.write"]);
    const day = addDay(today, 2);
    const [bare, away, well] = [await emp(), await emp(), await emp()];
    for (const e of [away, well]) await P.hrSalaryProfile.create({ data: { tenantId: TA, systemId: sA, employeeId: e, payType: "MONTHLY", baseSalarySatang: 3_000_000 } });
    await leave(away, day, day, { status: "APPROVED", filer: null });
    const ot = (e: string, k: Any) => rest("POST", "/ot-requests", k, { employeeId: e, date: day, start: "18:00", end: "20:00" });
    const o = [await ot(bare, blind), await ot(away, blind)];
    const o2 = await ot(away, seeing);
    const add = (e: string, k: Any, sh: string) => rest("POST", "/roster/entries", k, { employeeId: e, date: day, shiftId: sh });
    const x = { away: await add(away, blind, sh1), well: await add(well, blind, sh1), sees: await add(away, seeing, sh2) };
    ck("N1", { same: o.every((r) => r.st === 422 && hint(r, "NOT_ELIGIBLE")) && canon({ ...o[0]!.err, requestId: 0 }) === canon({ ...o[1]!.err, requestId: 0 }), leaveKnown: hint(o2, "ON_LEAVE"), blind: [x.away, x.well].every((r) => r.st === 200 && r.data.leaveChecked === false && !JSON.stringify(r.data).includes("ON_LEAVE")), sees: x.sees.data?.leaveChecked === true && x.sees.data.warnings.some((w: Any) => w.rule === "ON_LEAVE") }, JSON.stringify([o.map((r) => r.text), o2.hint, x.away.data ?? x.away.err, x.sees.data ?? x.sees.err]));
  }
  void dead;
}

let crashed = "";
try { await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
const left = await D.close();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
