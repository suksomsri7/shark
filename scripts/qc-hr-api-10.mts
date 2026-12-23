// QC — HRAPI-10 employee self-service: reads (me.*), key refusal, linked-employee gate, isolation, private-room rule (brief HRAPI-10/11)
//   Every read is compared with the loader of the screen (/app/me/hr) for that person. Writes: qc-hr-api-10b.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-10.mts
import { type Any, type Base, type Sev, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { v1Item } from "./qc-hr-h3.8-lib.mjs";
import { at, isErr, J, mods, snap, world } from "./qc-hr-api-10-lib.mjs";

const SUITE = "qc-hr-api-10";
const SLUG_PREFIX = "qc-hr-api10-";
const CHECKS = `
S1|C|[pure] registry: 29 me.* ops, all person-only on channel tool under hr.self.use · no op takes an employee id except the colleague of a swap · NEVER rows (clock, LINE code, PDF, PIN) absent
R1|C|[db] me.get = mySelf + LINE status of the screen · no LINE name · a broken LINE link is not ended by reading
R2|C|[db] me.today / me.week / me.shifts.list / me.punches.list = the screen's loaders · no position, device, site, note · week outside the range and punches over 62 days say so
R3|C|[db] me.leaveBalances.list / me.leaves.preview = the screen's loaders
R4|C|[db] me.requests.list = myRequests of the screen for all five kinds · only own rows · status filter, paging and counts · no reason
R5|C|[db] me.swaps.targets / me.stockCharges.list / me.notes.list = the screen's loaders · hidden notes absent · long body says it is cut
R6|C|[db] me.payslips.list / get / certs = the screen's loaders · no bank · each answer leaves one pay-read audit row without figures
K1|C|[db] API key with every scope: all 29 ops answer 403 person_required over REST, and the same refusal as tools · nothing written · MCP tools/list hides them
U1|C|[db] person without an employee link: every op refuses (never empty data)
I1|C|[db] other people's run, shift entry ids = same answer as unknown ids · another shop's system refused
I2|C|[db] two HR systems: the database refuses a second link of the account · works on the linked system only, naming the other is refused · linked only in the second system: works there without naming it
I3|C|[db] same account linked in two shops: each shop shows its own employee only
E1|C|[db] ended employee: reads give the history the screen shows · every write refused, nothing proposed
P1|C|[db] room with other people: leave, notes, requests, money refused · shifts and day allowed · no pay-read audit for a refusal
F1|C|[db] forbidden-field scan of every read of a PII-rich employee
R7|C|[db] me.week tells what each leave is: waiting vs approved, half day, hours; two leaves on one day both appear · me.today shows yesterday's overnight shift only while it runs
R8|C|[db] me.requests.list corrections: 201 requests filed for somebody else do not push out the person's own old one
R9|C|[db] me.certs.list: withholding certificate of the person only, no tax id
G1|C|[db] pending_leaves / hr_leave_balance (hand-written tools): refused in a room with other people, answered in the person's own chat · a person linked in the second HR system gets own leave
C1|M|[db] long results are cut honestly (cut + no hasMore), small pages walk to the end
Z1|C|no residue
`.trim().split("\n").map((l) => { const [id, sv, t] = l.split("|"); return [`API10-${id}`, "HRAPI-10", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const; });
const { chk, finish } = makeRegistry(SUITE, "API10-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const M = await mods();
const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
const SLUG = `${SLUG_PREFIX}${Date.now()}${tag}`;
const fx = makeFixtures(P, coreHash, SLUG);
const cj = (v: unknown) => canon(JSON.parse(JSON.stringify(v)));
const hm = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
/** args that pass validation, for "every op" loops */
const ARGS = (x: Any): Record<string, Any> => ({
  "me.leaves.preview": { policyId: x.polQ, fromDate: x.day(20), toDate: x.day(20) }, "me.swaps.targets": { fromEntryId: "x" }, "me.payslips.get": { runId: "x" },
  "me.advances.create": { amountBaht: 100 }, "me.advances.cancel": { advanceId: "x" }, "me.salaryCerts.request": { purpose: "BANK" }, "me.salaryCerts.cancel": { certId: "x" },
  "me.leaves.create": { policyId: x.polQ, fromDate: x.day(20), toDate: x.day(20) }, "me.leaves.cancel": { leaveId: "x" }, "me.ot.create": { date: x.day(2), start: "18:00", end: "20:00" }, "me.ot.cancel": { otId: "x" },
  "me.swaps.create": { fromEntryId: "x", targetEmployeeId: "y" }, "me.swaps.respond": { swapId: "x", accept: true }, "me.swaps.cancel": { swapId: "x" },
  "me.corrections.create": { action: "ADD", kind: "IN", date: x.day(-1), time: "09:00", reason: "ลืมลงเวลา" }, "me.corrections.cancel": { correctionId: "x" }, "me.notes.ack": { noteId: "x" },
});

async function run(): Promise<void> {
  const x = await world(P, fx, M, tag, SUITE);
  const { W, e, base, TA, TB, sA, sA2, day, tool, sa, audits } = x as Any;
  const args = ARGS(x);
  const S = W.S;
  // ── S1 ──
  {
    const ids = x.mine.map((o: Any) => o.id) as string[];
    const shape = (o: Any) => Object.keys(o.input?.shape ?? {});
    ck("S1", {
      n: ids.length === 29, person: x.mine.every((o: Any) => o.hr.person && o.hr.channel === "tool" && o.action === "hr.self.use" && o.tool?.skill === "hr_self"),
      empId: x.mine.every((o: Any) => !shape(o).some((k: string) => /employeeId|userId|systemId|tenantId/i.test(k) && !(o.id === "me.swaps.create" && k === "targetEmployeeId")) && !/employee/i.test(o.path)),
      // ORACLE-EDIT (HRAPI-INT-2): the merged registry holds two approved neighbours — clearing a PIN (ticket 4: DELETE, tool only, never sets or shows one) and the PDF downloads (ticket 9: hr.files.read, REST only, no tool); anything else on such a path is still refused ◂
      never: !(M.REG.HR_OPS as Any[]).some((o) => /clock-in|line-code|line\/code/i.test(o.path) || (/\/pin$/i.test(o.path) && !(o.method === "DELETE" && o.hr.channel === "tool")) || (/pdf/i.test(o.path) && !(o.action === "hr.files.read" && o.hr.channel === "rest" && !o.tool))) && !ids.some((i) => /clock|pin|pdf|code/i.test(i)),
    }, `${ids.length}`);
  }
  // ── data of S (and of others, to prove they stay out) ──
  const [today0, d3, d5, d9] = [x.today, day(3), day(5), day(9)];
  const ent = { t: await x.entry(e.S, today0), a: await x.entry(e.S, d3), b: await x.entry(e.S, d5), pT: await x.entry(e.P, today0), p5: await x.entry(e.P, d5, x.EVE), m9: await x.entry(e.M, d9), draft: await x.entry(e.S, day(6), { published: false, publishedAt: null }) };
  const pIn = await x.punch(e.S, "IN", at(day(-1), "08:03"));
  await x.punch(e.S, "OUT", at(day(-1), "17:01"));
  await x.punch(e.P, "IN", at(day(-1), "08:11"));
  const REASON = `ปวดท้องลับ${tag}`;
  const leave = (employeeId: string, o: Any = {}) => P.hrLeave.create({ data: { ...base, employeeId, policyId: x.polS, type: "SICK", fromDate: dbDate(d5), toDate: dbDate(d5), status: "PENDING", reason: REASON, days: 1, ...o } });
  await leave(e.S);
  await leave(e.S, { fromDate: dbDate(day(-20)), toDate: dbDate(day(-20)), status: "APPROVED", policyId: x.polQ, type: "VACATION" });
  const lvP = await leave(e.P);
  const ot = (employeeId: string, o: Any = {}) => P.hrOtRequest.create({ data: { ...base, employeeId, date: dbDate(day(-2)), startAt: at(day(-2), "18:00"), endAt: at(day(-2), "20:00"), minutes: 120, timing: "BEFORE", status: "APPROVED", amountSatang: 37_500, paidMinutes: 120, reason: REASON, ...o } });
  await ot(e.S); await ot(e.P);
  const swap = (from: string, a: string, b: string, o: Any = {}) => P.hrShiftSwapRequest.create({ data: { ...base, requesterEmployeeId: a, fromEntryId: from, targetEmployeeId: b, status: "AWAITING_PEER", reason: REASON, ...o } });
  await swap(ent.m9, e.M, e.S);
  await swap(ent.a, e.S, e.P, { status: "REJECTED" });
  await swap(ent.pT, e.P, e.M, { status: "CANCELLED" });
  await P.hrTimeCorrection.create({ data: { ...base, employeeId: e.S, attendanceId: pIn, kind: "IN", action: "CHANGE", day: dbDate(day(-1)), proposedAt: at(day(-1), "08:00"), originalAt: at(day(-1), "08:03"), reason: REASON, status: "PENDING", requestedByUserId: S.id } });
  await P.hrTimeCorrection.create({ data: { ...base, employeeId: e.P, kind: "OUT", action: "ADD", day: dbDate(day(-1)), proposedAt: at(day(-1), "17:00"), reason: REASON, status: "PENDING", requestedByUserId: W.P.id } });
  const adv = (employeeId: string, o: Any = {}) => P.hrPayAdjustment.create({ data: { ...base, employeeId, periodKey: today0.slice(0, 7), kind: "ADVANCE", amountSatang: 150_000, note: REASON, status: "PENDING", ...o } });
  await adv(e.S, { requestedById: S.id }); await adv(e.P, { requestedById: W.P.id, amountSatang: 777_700 });
  const LONG = "ข".repeat(900);
  const [nS, nHidden] = [await x.note(e.S), await x.note(e.S, { visibleToEmployee: false, title: `ลับจากพนักงาน ${tag}` })];
  await x.note(e.S, { kind: "REVIEW", title: "ประเมิน", body: LONG, score: 4, periodLabel: "2026-H1", acknowledgedAt: new Date() });
  await x.note(e.P, { title: `ของคนอื่น ${tag}` });
  const it = v1Item(3_000_000, [], { add: 0, deduct: 0, gross: 3_000_000, ssoBase: 1_500_000, ee: 75_000, wht: 50_000 });
  const run1 = async (periodKey: string, status: string, who: string[]) => {
    const r = await P.hrPayrollRun.create({ data: { ...base, periodKey, payDate: at(`${periodKey}-28`, "12:00"), status, engineVersion: 1, totalGrossSatang: it.grossSatang, totalSsoEmployeeSatang: it.ssoEmployeeSatang, totalSsoEmployerSatang: it.ssoEmployerSatang, totalWhtSatang: it.whtSatang, totalNetSatang: it.netSatang, totalAddSatang: 0 } });
    for (const id of who) await P.hrPayrollItem.create({ data: { ...base, runId: r.id, employeeId: id, ...it } });
    return r.id as string;
  };
  const R = { a: await run1("2026-03", "PAID", [e.S, e.P]), old: await run1("2025-11", "PAID", [e.S, e.X]), b: await run1("2026-04", "APPROVED", [e.S]), draft: await run1("2026-05", "DRAFT", [e.S]), other: await run1("2026-02", "PAID", [e.P]) };
  await P.hrSalaryCertificate.create({ data: { ...base, employeeId: e.S, status: "REQUESTED", purpose: "VISA", requestedById: S.id, requestedAt: new Date() } });
  await P.hrSalaryCertificate.create({ data: { ...base, employeeId: e.P, status: "REQUESTED", purpose: "BANK", requestedById: W.P.id, requestedAt: new Date() } });
  const me = await sa(S);

  // ── R1 ──
  {
    const link = await P.hrLineLink.create({ data: { ...base, employeeId: e.S, issuedForUserId: S.id, status: "ACTIVE", connectionId: "qc", chatContactId: `qcc${tag}`, expiresAt: new Date(Date.now() + 6e5), linkedAt: new Date(), createdAt: new Date() } });
    const r = await tool(S, "hr_me_get");
    const [s, l] = [await M.SELF.mySelf(me), await M.LINE.myLineStatus(me)];
    await P.hrLineLink.update({ where: { id: link.id }, data: { issuedForUserId: W.P.id } });
    const n0 = (await audits({ action: "hr.line.unlink" })).length;
    const r2 = await tool(S, "hr_me_get");
    const st = (await P.hrLineLink.findFirst({ where: { id: link.id } })).status;
    ck("R1", { same: r.name === s.name && r.position === s.position && r.unitName === s.unitName && r.active === s.active && canon(r.line) === canon({ state: l.state, linkedAt: l.linkedAt, shopEnabled: l.shopEnabled }) && l.state === "ACTIVE", keys: Object.keys(r).sort().join() === "active,line,name,notice,position,unitName", readonly: r2.line.state !== "ACTIVE" && st === "ACTIVE" && (await audits({ action: "hr.line.unlink" })).length === n0 }, JSON.stringify([r, r2, st]));
    await P.hrLineLink.delete({ where: { id: link.id } });
  }
  // ── R2 ──
  {
    const [t, w, sh, pu] = [await tool(S, "hr_me_today"), await tool(S, "hr_me_week", { week: d5 }), await tool(S, "hr_me_shifts_list"), await tool(S, "hr_me_punches_list")];
    const [lt, lw, ls, lp] = [await M.SELF.myToday(me), await M.SELF.myWeek(me, { week: d5 }), await M.SELF.myShiftsAhead(me), await M.SELF.myCorrectablePunches(me, {})];
    const dayOk = canon(t.shift) === canon({ shiftName: lt.shift.shiftName, start: "08:00", end: "17:00", crossesMidnight: false, breakMin: 60, unitName: lt.shift.unitName }) && t.clock.state === (lt.clock.ok ? lt.clock.state : null) && t.colleagues.length === 1 && t.colleagues[0].name === lt.colleagues[0].name;
    const weekOk = canon(w.days) === canon(lw.days.map((d: Any) => ({ date: d.date, shifts: d.entries.map((y: Any) => ({ shiftName: y.shiftName, start: hm(y.startMin), end: hm(y.endMin), crossesMidnight: y.crossesMidnight, unitName: y.unitName })), leaves: (d.leave?.all ?? []).map((l: Any) => ({ label: l.label, status: l.status, half: l.half, hours: l.hours })), holiday: d.holiday }))) && w.days.some((d: Any) => d.leaves[0]?.label.includes("ลาป่วย") && d.leaves[0].status === "PENDING");
    const shOk = canon(sh.rows) === canon(ls.items.map((y: Any) => ({ entryId: y.entryId, date: y.date, shiftName: y.shiftName, start: hm(y.startMin), end: hm(y.endMin) }))) && sh.rows.length === 3 && !sh.rows.some((y: Any) => y.entryId === ent.draft);
    const puOk = pu.rows.length === 2 && pu.rows.every((y: Any, i: number) => y.id === lp.items[i].id && y.at === lp.items[i].at) && pu.rows[0].time === "08:03" && pu.rows[0].day === day(-1);
    const [far, wide, back] = [await tool(S, "hr_me_week", { week: day(200) }), await tool(S, "hr_me_punches_list", { from: day(-100), to: day(-1) }), await tool(S, "hr_me_punches_list", { from: day(-1), to: day(-3) })];
    ck("R2", { today: dayOk, week: weekOk, shifts: shOk, punches: puOk, clean: !/หมายเหตุลับ|13\.777|radius|gps|deviceId|"site"/i.test(JSON.stringify([t, w, sh, pu])), far: /4 สัปดาห์/.test(far.error ?? ""), wide: /62 วัน/.test(wide.error ?? ""), back: isErr(back) }, JSON.stringify([t, sh, pu, far, wide]).slice(0, 700));
  }
  // ── R3 ──
  {
    const [b, by, p] = [await tool(S, "hr_me_leave_balances_list"), await tool(S, "hr_me_leave_balances_list", { year: 2027 }), await tool(S, "hr_me_leaves_preview", { policyId: x.polQ, fromDate: d3, toDate: d5 })];
    const [lb, lby, lp] = [await M.SELF.myBalances(me, {}), await M.SELF.myBalances(me, { year: 2027 }), await M.SELF.myLeavePreview(me, { policyId: x.polQ, fromDate: d3, toDate: d5 })];
    const pick = (r: Any) => Object.fromEntries(["policyId", "name", "category", "unlimited", "granted", "carried", "used", "adjusted", "expired", "balance", "pending", "available"].map((k) => [k, r[k]]));
    const q = b.rows.find((y: Any) => y.policyId === x.polQ);
    const bad = await tool(S, "hr_me_leaves_preview", { policyId: x.polQ, fromDate: d5, toDate: d3 });
    const pv = (a: Any) => tool(S, "hr_me_leaves_preview", { policyId: x.polS, fromDate: d3, toDate: d3, ...a });
    const [unk, foreign, half, hours, free, over] = [await pv({ policyId: "nope" }), await pv({ policyId: x.polPg }), await pv({ halfDay: "AM" }), await pv({ hours: 2 }), await pv({}), await pv({ policyId: x.polQ, halfDay: "AM", hours: 2 })];
    const nP0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const mk = (a: Any) => tool(S, "hr_me_leaves_create", { policyId: x.polS, fromDate: d3, toDate: d3, ...a });
    const cr = [await mk({ policyId: "nope" }), await mk({ policyId: x.polPg }), await mk({ halfDay: "AM" }), await mk({ hours: 2 })];
    ck("R3", {
      refused: isErr(unk) && canon(unk) === canon(foreign) && /ครึ่งวัน/.test(half.error ?? "") && /ชั่วโมง/.test(hours.error ?? "") && isErr(over), sameRule: cr.every((r, i) => canon(r) === canon([unk, foreign, half, hours][i])) && (await P.aiProposal.count({ where: { tenantId: TA } })) === nP0, unlimited: free.unlimited === true && free.availableAfter === null && p.unlimited === false && p.availableAfter !== null, bal: cj(b.rows.map(pick)) === cj(lb.items.map(pick)) && b.rows.length >= 3, year: cj(by.rows.map(pick)) === cj(lby.items.map(pick)), flags: q?.allowHalfDay === true && q?.allowHours === true, preview: p.days === lp.days && p.availableAfter === lp.availableAfter && canon(p.shifts) === canon(lp.shifts) && p.shifts.length === 2, bad: isErr(bad) }, JSON.stringify([q, p, bad, unk, foreign, half, hours, free, cr]).slice(0, 900));
  }
  // ── R4 ──
  {
    const [r, l] = [await tool(S, "hr_me_requests_list"), await M.SELF.myRequests(me)];
    const one = async (type: string) => (await tool(S, "hr_me_requests_list", { type }))[type];
    const same = [cj(await one("leaves")) === cj(l.leaves.map((y: Any) => ({ ...y, unpaidDays: y.unpaidDays ?? null }))), cj(await one("ot")) === cj(l.ot), cj(await one("swaps")) === cj(l.swaps), cj(await one("corrections")) === cj(l.corrections), cj(await one("advances")) === cj(l.advances)];
    const [wait, closed, p2] = [await tool(S, "hr_me_requests_list", { status: "WAITING" }), await tool(S, "hr_me_requests_list", { status: "CLOSED" }), await tool(S, "hr_me_requests_list", { type: "leaves", pageSize: 1, page: 2 })];
    const aud = await audits({ action: "hr.api.me.requests" });
    const nLeave = aud.length; await tool(S, "hr_me_requests_list", { type: "leaves" });
    ck("R4", {
      audit: aud.length > 0 && aud.every((y: Any) => y.actorId === S.id && y.targetId === e.S && Object.keys(y.after).sort().join() === "by,count,employeeId" && y.after.count <= 2) && (await audits({ action: "hr.api.me.requests" })).length === nLeave,
      same: same.every(Boolean), counts: canon(r.counts) === canon({ leaves: 2, ot: 1, swaps: 2, corrections: 1, advances: 1 }), wait: canon(wait.counts) === canon({ leaves: 1, ot: 0, swaps: 1, corrections: 1, advances: 1 }), closed: canon(closed.counts) === canon({ leaves: 1, ot: 1, swaps: 1, corrections: 0, advances: 0 }),
      page: p2.leaves.length === 1 && p2.leaves[0].id === l.leaves[1].id && p2.page.hasMore === false && p2.page.total === 2, mine: !JSON.stringify(r).includes(lvP.id) && !JSON.stringify(r).includes("777700"), reason: !JSON.stringify([r, wait, closed]).includes(REASON), respond: r.swaps.some((y: Any) => y.role === "TARGET" && y.canRespond),
    }, `${same} ${JSON.stringify([r.counts, wait.counts, closed.counts, p2]).slice(0, 500)}`);
  }
  // ── R5 ──
  {
    const t = await tool(S, "hr_me_swaps_targets", { fromEntryId: ent.b });
    const lt = await M.SELF.mySwapTargets(me, { fromEntryId: ent.b });
    const ad = await P.hrPayAdjustment.create({ data: { ...base, employeeId: e.S, periodKey: today0.slice(0, 7), kind: "DEDUCTION", amountSatang: 45_000, status: "APPROVED", note: "เสื้อ" } });
    await P.hrStockCharge.create({ data: { ...base, employeeId: e.S, kind: "DAMAGE", requestKey: `qc${tag}`, consentRef: "qc", consentRecordedById: W.O.id, adjustmentId: ad.id, itemName: "แก้ว", description: `คำอธิบายลับ${tag}`, qty: 2, amountSatang: 45_000, consentAt: dbDate(today0), requestedById: W.O.id, claimOpen: false } }).catch((err: unknown) => console.log("  ⚠ stock fixture:", errText(err)));
    const [st, ls] = [await tool(S, "hr_me_stock_charges_list"), await M.SELF.myStockRequests(me)];
    const [n, ln] = [await tool(S, "hr_me_notes_list"), (await M.SELF.myDocuments(me)).notes];
    const noteOk = n.rows.length === 2 && n.rows.every((y: Any, i: number) => y.id === ln[i].id && y.title === ln[i].title && y.score === ln[i].score) && n.rows.find((y: Any) => y.id === nS)?.body.includes("มาสาย") && n.rows.find((y: Any) => y.kind === "REVIEW")?.bodyCut === false && n.rows.find((y: Any) => y.kind === "REVIEW")?.body === LONG && !JSON.stringify(n).includes(nHidden);
    ck("R5", { nullStatus: (await P.hrEmployee.findFirst({ where: { id: e.O } })).employmentStatus === null && t.rows.some((y: Any) => y.employeeId === e.O), stockAudit: (await audits({ action: "hr.api.me.stockCharges" })).length === 1, targets: canon(t.rows) === canon(lt.items) && t.rows.some((y: Any) => y.employeeId === e.P && y.entryId === ent.p5), stock: st.rows.length === 1 && ls.items.length === 1 && st.rows[0].id === ls.items[0].id && st.rows[0].amountSatang === 45_000 && st.rows[0].status === ls.items[0].status && !JSON.stringify(st).includes("คำอธิบายลับ"), notes: noteOk }, JSON.stringify([t.rows, st, n]).slice(0, 700));
  }
  // ── R6 ──
  {
    const n0 = await audits({ action: { startsWith: "hr.api.me." } });
    const [l, l25, g, c] = [await tool(S, "hr_me_payslips_list"), await tool(S, "hr_me_payslips_list", { taxYear: 2025 }), await tool(S, "hr_me_payslips_get", { runId: R.a }), await tool(S, "hr_me_certs_list")];
    const [sl, s1, sc, tc] = [await M.SLIP.mySlips(me), await M.SLIP.mySlip(me, { runId: R.a }), await M.SLIP.listMySalaryCertificates(me), await M.FIL.listMyTaxCertificates(me)];
    const y = sl.years[0];
    const rows = (await audits({ action: { startsWith: "hr.api.me." } })).slice(0, 4);
    const none = await tool(S, "hr_me_payslips_list", { taxYear: 2020 });
    const [un, su] = [await tool(S, "hr_me_payslips_get", { runId: R.b }), await M.SLIP.mySlip(me, { runId: R.b })];
    ck("R6", {
      unpaid: un.unpaid === true && un.payDate === null && un.plannedPayDate === su.payDate && un.netSatang === su.netSatang && g.unpaid === false && g.payDate === s1.payDate && g.plannedPayDate === null, code: !("code" in g.employee) && !("code" in un.employee),
      list: l.year.taxYear === y.taxYear && l.year.netSatang === y.netSatang && l.year.count === y.count && cj(l.year.slips) === cj(y.slips.map((s: Any) => ({ runId: s.runId, periodKey: s.periodKey, payDate: s.unpaid ? null : s.payDate, plannedPayDate: s.unpaid ? s.payDate : null, /* ORACLE-EDIT (HRAPI-INT-3): same meaning as one slip */ netSatang: s.netSatang, unpaid: s.unpaid }))) && l.year.slips.some((s: Any) => s.unpaid) && l.otherYears.length === 1 && l.otherYears[0].taxYear === 2025,
      y25: l25.year.slips.length === 1 && l25.year.slips[0].runId === R.old, get: g.netSatang === s1.netSatang && g.earningsSatang === s1.earningsSatang && g.deductions.length === s1.deductions.length && g.employee.name === s1.employee.name, bank: s1.bankMasked && !/bank/i.test(JSON.stringify(g)),
      certs: c.salary.length === 1 && c.salary[0].id === sc.items[0].id && c.salary[0].purpose === "VISA" && c.tax.length === tc.items.length, audit: rows.length === 4 && (await audits({ action: { startsWith: "hr.api.me." } })).length >= n0.length + 4 && rows.every((r: Any) => r.actorId === S.id && !/satang|300|net/i.test(JSON.stringify(r.after).replace(/c[a-z0-9]{24}/g, "<id>") /* ORACLE-EDIT (HRAPI-INT-2B): a random id may hold "300" */)), none: isErr(none),
    }, JSON.stringify([l, g, c, none, rows.length]).slice(0, 900));
  }
  // ── K1 ──
  {
    const scopes = [...new Set((M.REG.HR_OPS as Any[]).flatMap((o) => [o.action, ...o.hr.needs]))].filter((s) => s !== "hr.self.use") as string[];
    const k = await M.AK.createApiKey({ tenantId: TA }, `QC API10 ${tag}`, { scopes, systemId: sA, createdById: W.O.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    const key = { id: k.id, raw: k.rawKey, scopes, sys: sA };
    const before = await snap(P, TA);
    const nP = await P.aiProposal.count({ where: { tenantId: TA } });
    const bad: string[] = [];
    let n = 0;
    for (const o of x.mine as Any[]) {
      const path = o.path.replace(/\{\w+\}/g, "x");
      const segs = path.split("/").filter(Boolean);
      const body = Object.fromEntries(Object.entries(args[o.id] ?? {}).filter(([kk]) => !o.path.includes(`{${kk}}`)));
      const q = o.method === "GET" && Object.keys(body).length ? `?${new URLSearchParams(body as Any)}` : "";
      const r: Response = await M.RT[o.method](new Request(`http://x/api/v1/hr${path}${q}`, { method: o.method, headers: { authorization: `Bearer ${key.raw}`, ...(o.method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": `api10-${tag}-${++n}` }) }, ...(o.method === "GET" ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: segs }) });
      const b = J(await r.text());
      if (r.status !== 403 || b?.error?.code !== "person_required") bad.push(`${o.id} rest ${r.status}:${b?.error?.code}`);
      const t = await tool(key, o.tool.name, args[o.id] ?? {});
      if (!isErr(t)) bad.push(`${o.id} tool ${JSON.stringify(t).slice(0, 80)}`);
      const direct = await M.BR.runHrTool({ tenantId: TA, systemId: sA, key: { keyId: key.id }, person: null }, o.tool.name, args[o.id] ?? {});
      if (direct.mode !== "error" || !/ของพนักงานแต่ละคน/.test(direct.error)) bad.push(`${o.id} bridge ${JSON.stringify(direct).slice(0, 80)}`);
    }
    const MCP = (await import("@/app/api/v1/mcp/route" as string)) as Any;
    const rpc = async (method: string, params: Any) => J(await (await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${key.raw}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }))).text());
    const list = await rpc("tools/list", {});
    const call = await rpc("tools/call", { name: "hr_me_advances_create", arguments: { amountBaht: 4321, note: "ค่าผ่าตัดลับ", intent: "เบิก 4321 ไปผ่าตัดลับ" } });
    const log = (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[];
    const same = JSON.stringify([...(await snap(P, TA))].filter(([kk]) => !kk.startsWith("AuditLog"))) === JSON.stringify([...before].filter(([kk]) => !kk.startsWith("AuditLog")));
    ck("K1", { all: bad.length === 0, none: same && (await P.aiProposal.count({ where: { tenantId: TA } })) === nP, list: Array.isArray(list.result?.tools) && !JSON.stringify(list.result.tools).includes("hr_me_"), call: !!call.error || call.result?.isError === true, log: !JSON.stringify(log).includes("ผ่าตัดลับ") && !JSON.stringify(log).includes("4321") }, `${bad.slice(0, 5).join(" | ")} ${JSON.stringify(call).slice(0, 300)} log=${JSON.stringify(log.map((y) => [y.tool, y.argsJson, y.intent])).slice(0, 200)}`);
  }
  // ── U1 ──
  {
    const bad: string[] = [];
    for (const o of x.mine as Any[]) { const r = await tool(W.L, o.tool.name, args[o.id] ?? {}); if (!isErr(r) || !/ยังไม่ได้ผูกกับพนักงาน/.test(r.error)) bad.push(`${o.id}:${JSON.stringify(r).slice(0, 90)}`); }
    ck("U1", { all: bad.length === 0, none: (await P.aiProposal.count({ where: { tenantId: TA } })) === 0 }, bad.slice(0, 4).join(" | "));
  }
  // ── I1 ──
  {
    const g = (runId: string) => tool(S, "hr_me_payslips_get", { runId });
    const t = (fromEntryId: string) => tool(S, "hr_me_swaps_targets", { fromEntryId });
    const [a, b, c, u] = [await g(R.other), await g(R.draft), await g(x.runB), await g("nope")];
    const [d, f, h, v] = [await t(ent.p5), await t(ent.draft), await t(ent.m9), await t("nope")];
    const foreign = [await tool(S, "hr_me_get", { hrSystemId: x.sB }), await tool(S, "hr_me_get", { hrSystemId: "nope" })];
    ck("I1", { slip: isErr(u) && [a, b, c].every((y) => canon(y) === canon(u)), entry: isErr(v) && [d, f, h].every((y) => canon(y) === canon(v)), system: foreign.every(isErr) && canon(foreign[0]) === canon(foreign[1]) }, JSON.stringify([a, b, c, u, d, v, foreign]).slice(0, 600));
  }
  // ── I2 ──
  {
    const pol2 = await P.hrLeavePolicy.create({ data: { tenantId: TA, systemId: sA2, category: "OTHER", name: `ระบบสอง ${tag}`, quotaDays: null } });
    const lv = (employeeId: string, systemId: string, policyId: string) => P.hrLeave.create({ data: { tenantId: TA, systemId, employeeId, policyId, type: "OTHER", fromDate: dbDate(d9), toDate: dbDate(d9), status: "PENDING", days: 1 } });
    const [l1, l2, lz] = [await lv(e.D, sA, x.polP), await lv(e.D2, sA2, pol2.id), await lv(e.Z, sA2, pol2.id)];
    const [d, dA, d2] = [await tool(W.D, "hr_me_requests_list"), await tool(W.D, "hr_me_requests_list", { hrSystemId: sA }), await tool(W.D, "hr_me_requests_list", { hrSystemId: sA2 })];
    const twice = await P.hrEmployee.update({ where: { id: e.D2 }, data: { linkedUserId: W.D.id } }).then(() => "linked", (err: Any) => String(err?.code));
    const w2 = await tool(W.D, "hr_me_leaves_cancel", { hrSystemId: sA2, leaveId: l2.id });
    const w2b = await tool(W.D, "hr_me_leaves_cancel", { leaveId: l2.id });
    const [z, zA] = [await tool(W.Z, "hr_me_requests_list"), await tool(W.Z, "hr_me_requests_list", { hrSystemId: sA })];
    ck("I2", { first: d.leaves?.length === 1 && d.leaves[0].id === l1.id && canon(d) === canon(dA), second: isErr(d2) && twice === "P2002", write: isErr(w2) && isErr(w2b), only2: z.leaves?.length === 1 && z.leaves[0].id === lz.id, wrong: isErr(zA) }, JSON.stringify([d, d2, w2, w2b, z, zA]).slice(0, 700));
  }
  // ── I3 ──
  {
    await P.membership.create({ data: { userId: S.id, tenantId: TB, role: "STAFF", unitAccess: [], permissions: {}, acceptedAt: new Date() } });
    const eB2 = await fx.mkEmp(TB, x.sB, `สมชายร้านบี ${tag}`, { linkedUserId: S.id, startDate: "2025-01-01" });
    const actor = M.AIA.aiMemberActor(TB, S.id, { role: "STAFF", unitAccess: [], permissions: {} });
    const conv = (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: TB, actor }), tenantId: TB, title: "b" } })).id;
    const inB = async (name: string, a: Any = {}) => J(await M.TOOLS.runTool({ tenantId: TB, actor, conversationId: conv, systemId: x.sB }, name, a));
    const [gB, rB, sB1, gA] = [await inB("hr_me_get"), await inB("hr_me_requests_list"), await inB("hr_me_payslips_get", { runId: R.a }), await tool(S, "hr_me_get")];
    ck("I3", { b: gB.name === `สมชายร้านบี ${tag}`, empty: canon(rB.counts) === canon({ leaves: 0, ot: 0, swaps: 0, corrections: 0, advances: 0 }), slip: isErr(sB1), a: gA.name === `สมชาย ${tag}`, id: !!eB2 }, JSON.stringify([gB, rB, sB1, gA]).slice(0, 400));
  }
  // ── E1 ──
  {
    const mx = await sa(W.X);
    const nP = await P.aiProposal.count({ where: { tenantId: TA } });
    const [g, l, sl, t] = [await tool(W.X, "hr_me_get"), await tool(W.X, "hr_me_requests_list"), await tool(W.X, "hr_me_payslips_get", { runId: R.old }), await tool(W.X, "hr_me_today")];
    const bad: string[] = [];
    for (const o of (x.mine as Any[]).filter((y) => y.kind !== "read")) { const r = await tool(W.X, o.tool.name, args[o.id] ?? {}); if (!isErr(r)) bad.push(o.id); }
    const s = await M.SLIP.mySlip(mx, { runId: R.old });
    ck("E1", { get: g.active === false && g.name.startsWith("เอ็กซ์"), req: l.counts?.leaves === 0, slip: sl.netSatang === s.netSatang && s.ok, today: t.clock?.state === null && !!t.clock?.message, writes: bad.length === 0 && (await P.aiProposal.count({ where: { tenantId: TA } })) === nP }, `${bad} ${JSON.stringify([g, l, sl, t]).slice(0, 500)}`);
  }
  // ── P1 ──
  {
    const rm = await x.room(S, [W.P]);
    const n0 = (await audits({ action: { startsWith: "hr.api.me." } })).length;
    const priv = ["hr_me_week", "hr_me_leave_balances_list", "hr_me_leaves_preview", "hr_me_requests_list", "hr_me_stock_charges_list", "hr_me_notes_list", "hr_me_payslips_list", "hr_me_payslips_get", "hr_me_certs_list", "hr_me_leaves_create", "hr_me_leaves_cancel", "hr_me_corrections_create", "hr_me_advances_create", "hr_me_advances_cancel", "hr_me_notes_ack", "hr_me_salary_certs_request", "hr_me_salary_certs_cancel", "hr_me_swaps_targets", "hr_me_punches_list", "hr_me_ot_create", "hr_me_ot_cancel", "hr_me_swaps_create", "hr_me_swaps_respond", "hr_me_swaps_cancel", "hr_me_corrections_cancel"];
    const bad: string[] = [];
    for (const n of priv) { const o = (x.mine as Any[]).find((y) => y.tool.name === n); const r = await tool(S, n, { ...(args[o.id] ?? {}), ...(n === "hr_me_payslips_get" ? { runId: R.a } : {}) }, rm); if (!isErr(r) || !/แชทส่วนตัว/.test(r.error)) bad.push(`${n}:${JSON.stringify(r).slice(0, 80)}`); }
    const otR = await tool(W.M, "hr_me_ot_create", args["me.ot.create"], await x.room(W.M, [W.P]));
    const open = [await tool(S, "hr_me_get", {}, rm), await tool(S, "hr_me_today", {}, rm), await tool(S, "hr_me_shifts_list", {}, rm)];
    const tP = await tool(S, "hr_me_today");
    ck("P1", { refused: bad.length === 0, reason: isErr(otR) && /แชทส่วนตัว/.test(otR.error), open: !open.some(isErr), mates: !("colleagues" in open[1]) && open[1].withheld?.fields?.includes("colleagues") && tP.colleagues?.length === 1 && !JSON.stringify(open[1]).includes("ปรีดา"), audit: (await audits({ action: { startsWith: "hr.api.me." } })).length === n0 }, `${bad.join(" | ")} ${JSON.stringify(open.filter(isErr))}`);
  }
  // ── F1 ──
  {
    const out: string[] = [];
    const more: Record<string, Any> = { "me.payslips.get": { runId: R.a }, "me.swaps.targets": { fromEntryId: ent.b } };
    for (const o of (x.mine as Any[]).filter((y) => y.kind === "read")) out.push(`${o.id} ${JSON.stringify(await tool(S, o.tool.name, more[o.id] ?? args[o.id] ?? {}))}`);
    const all = out.join("\n");
    const keys = [...all.matchAll(/"(\w+)":/g)].map((m) => m[1]!).filter((k) => /national|citizen|taxId|sso(No|Number)|bank|account|phone|email|address|birth|emergency|photo|^lat$|^lng$|device|linkedUser|lineUser|lineName|displayName|^code$|href|^url$|^reason$|^note$|pin/i.test(k));
    ck("F1", { ok: !out.some((o) => o.includes('{"error"')), values: ![x.X.nid, x.X.bank, x.X.phone, x.X.email, x.X.addr, x.X.dev, x.X.lat, REASON, "หมายเหตุลับ"].some((v) => all.includes(v)), keys: keys.length === 0, own: !all.includes(`"employeeId":"${e.S}"`) }, `${keys.join()} ${out.filter((o) => o.includes('{"error"')).join().slice(0, 300)}`);
  }
  // ── R7 ──
  {
    const d10 = day(10);
    const two = [await leave(e.S, { fromDate: dbDate(d10), toDate: dbDate(d10), policyId: x.polQ, type: "VACATION", hours: 2, days: 0.3 }), await leave(e.S, { fromDate: dbDate(d10), toDate: dbDate(d10), policyId: x.polQ, type: "VACATION", halfDay: "PM", days: 0.5, status: "APPROVED" })];
    const w = await tool(S, "hr_me_week", { week: d10 });
    const got = w.days?.find((d: Any) => d.date === d10)?.leaves;
    await P.hrLeave.deleteMany({ where: { id: { in: two.map((l) => l.id) } } });
    // เมื่อวาน 23:50 → วันนี้ 23:49 (ยังไม่เลิก) · ของผู้จัดการเลิกไปแล้วตั้งแต่ 00:01
    await x.entry(e.P, day(-1), { startMin: 1430, endMin: 1429, crossesMidnight: true, breakMin: 0 });
    await x.entry(e.M, day(-1), { startMin: 1430, endMin: 1, crossesMidnight: true, breakMin: 0 });
    const [run2, over] = [await tool(W.P, "hr_me_today"), await tool(W.M, "hr_me_today")];
    ck("R7", { two: canon(got) === canon([{ label: `พักร้อน ${tag}`, status: "APPROVED", half: "PM", hours: null }, { label: `พักร้อน ${tag}`, status: "PENDING", half: null, hours: 2 }]), night: run2.overnightShift?.start === "23:50" && run2.overnightShift.crossesMidnight === true && !!run2.shift, over: over.overnightShift === null }, JSON.stringify([got, run2.overnightShift, over.overnightShift, over.error]));
  }
  // ── R8 ──
  {
    const row = (employeeId: string, o: Any) => ({ ...base, employeeId, kind: "IN", action: "ADD", day: dbDate(day(-3)), proposedAt: at(day(-3), "08:00"), reason: REASON, status: "REJECTED", requestedByUserId: W.M.id, ...o });
    const own1 = await P.hrTimeCorrection.create({ data: row(e.M, { createdAt: new Date(Date.now() - 86_400_000) }) });
    await P.hrTimeCorrection.createMany({ data: Array.from({ length: 201 }, () => row(e.P, {})) });
    const r = await tool(W.M, "hr_me_requests_list", { type: "corrections" });
    await P.hrTimeCorrection.deleteMany({ where: { tenantId: TA, requestedByUserId: W.M.id } });
    ck("R8", { own: r.corrections?.length === 1 && r.corrections[0].id === own1.id && r.counts.corrections === 1 && r.truncated === undefined }, JSON.stringify(r).slice(0, 400));
  }
  // ── R9 ──
  {
    const cert = (employeeId: string, n: number) => P.hrTaxCertificate.create({ data: { ...base, employeeId, taxYear: 2025, kind: "ANNUAL", docSeq: n, docNo: `WT-${tag}-${n}`, formSeq: n, contentJson: { taxId: x.X.nid }, contentSha256: "x", issuedAt: new Date(), issuedById: W.O.id } });
    await cert(e.S, 1); await cert(e.P, 2);
    const c = await tool(S, "hr_me_certs_list");
    await P.hrTaxCertificate.deleteMany({ where: { tenantId: TA } });
    ck("R9", { own: c.tax?.length === 1 && c.tax[0].docNo === `WT-${tag}-1`, keys: Object.keys(c.tax?.[0] ?? {}).sort().join() === "docNo,id,issuedAt,kind,taxYear", id: !JSON.stringify(c).includes(x.X.nid) }, JSON.stringify(c).slice(0, 400));
  }
  // ── G1 ──
  {
    const [rm, rmM] = [await x.room(S, [W.P]), await x.room(W.M, [W.P])];
    const no = [await tool(S, "pending_leaves", {}, rm), await tool(S, "hr_leave_balance", {}, rm), await tool(W.M, "pending_leaves", {}, rmM), await tool(W.M, "hr_leave_balance", {}, rmM)];
    const [mineP, mineB, team, z] = [await tool(S, "pending_leaves"), await tool(S, "hr_leave_balance"), await tool(W.M, "pending_leaves"), await tool(W.Z, "pending_leaves")];
    const rows = (r: Any) => (r["ใบลารออนุมัติ"] ?? []) as Any[];
    ck("G1", { refused: no.every((r) => isErr(r) && /แชทส่วนตัว/.test(r.error)), clean: !JSON.stringify(no).includes("SICK"), own: rows(mineP).length === 1 && rows(mineP)[0]["พนักงาน"].startsWith("สมชาย"), bal: !isErr(mineB) && mineB.rows?.length === 1, team: rows(team).some((r) => r["รหัสใบลา"] === lvP.id), second: rows(z).length === 1 && rows(z)[0]["พนักงาน"].startsWith("ซีต้า") }, JSON.stringify([no, mineP, mineB, z]).slice(0, 900));
  }
  // ── C1 ──
  {
    for (let i = 0; i < 10; i++) await x.note(e.S, { title: `ยาว ${i}`, body: LONG });
    const big = await tool(S, "hr_me_notes_list", { pageSize: 10 });
    const ids: string[] = [];
    for (let p = 1; p < 20; p++) { const r = await tool(S, "hr_me_notes_list", { page: p, pageSize: 2 }); ids.push(...r.rows.map((y: Any) => y.id)); if (!r.page.hasMore) break; }
    await x.note(e.S, { title: "ยาวมาก", body: `${"ข".repeat(3999)}จ` });
    const huge = (await tool(S, "hr_me_notes_list", { page: 1, pageSize: 1 })).rows?.[0];
    ck("C1", { huge: huge?.title === "ยาวมาก" && huge.bodyCut === true && huge.bodyChars === 4000 && huge.body.length > 1500 && huge.body.length < 4000 && !huge.body.includes("จ"), cut: big.cut?.list === "rows" && big.cut.shown === big.rows.length && big.rows.length < 10 && !("hasMore" in (big.page ?? {})), walk: ids.length === 12 && new Set(ids).size === 12 }, JSON.stringify([big.cut, big.page, ids.length, huge?.bodyChars, huge?.body?.length]));
  }
}

let crashed = "";
try { await run(); } catch (err) { console.log(String(err).slice(-600)); crashed = `${errText(err)} ${err instanceof Error ? (err.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
