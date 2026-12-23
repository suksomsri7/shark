// QC — HRAPI-4 fix round (HRAPI-24-FIX): what changes pay or an employee's rights needs a person · cards say the truth · history shows old and new values
//   Money checks read the REAL pay (payOf: v2 draft run of the open month), not only the answer code.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-4b.mts
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { type Any, type Base, type Sev, addDay, canon, dbDate, errText, failedKeys, makeRegistry, rd, ROOT, stripComments, weekdayOf } from "./qc-hr-lib.mjs";
import { HUMAN, isErr, openDoors } from "./qc-hr-api-fix-lib.mjs";

const SUITE = "qc-hr-api-4b";
const CHECKS = `
M1|[pay] schedule.put by a key = 403, lateness and pay of a past day of the open month unchanged · a person confirms (two steps) = that past day is judged with the new times and pays differently, a closed day turns STALE · the card says it works backwards and since when
M2|setSchedule fails at the third day = the old week is still complete (one transaction) · the same call without the bad row replaces the week
U1|[pay] update by a key with startDate = 403, still in the pay run · a person confirms = out of the run of the open month
U2|[pay] update by a key with unitId = 403, pay of a past day unchanged · a person confirms = the new branch's holiday pays that past day · name by a key = 403
U3|a key sends startDate together with free fields = 403 and nothing of it written · the free fields alone (also probationEndAt, contractEndAt) = 200 · ACTIVE → PROBATION by a key = 403, by a person = done · cards name the effect
U4|unitId " " and " u1 " in create and update = 422, branch kept
A1|audit row of update and schedule: old and new value of exactly the changed fields, by key and by person, nothing sensitive
R1|[pay] restore by a key = 403 · a person keeps the old end date = working but left out of the pay run, card + done text + answer say so · a person clears it = in the run · somebody without an end date = in the run, card says so
N1|notes by a key: warning, written warning, review and a visible NOTE = 403, nothing written · internal NOTE = 200
N2|card of a warning shows the whole text line by line; what is stored is what was shown, author = the person who confirmed · a key that proposes never gets the text back
N3|text over the card limit = refused with the limit named, not cut · ORACLE-EDIT (HRAPI-FINAL-FIX · L4): marks such as * [ ] stand on the card as typed
N4|room with other people: note, offboard and PIN proposals refused · own chat = proposed
O1|offboard card: engine v1 = full month and only a flag, v2 = pro rata · role of the account, LINE, push device, checklist, open requests by kind, clocked-in days after the last day, clocked in now
O2|offboard: role of the linked account changes while waiting = FAILED, still employed · shop that keeps PIN and access: card and result say kept · waiting shift swap counted and cancelled
S1|self and loan: a proposal of somebody else about me (note, offboard) cannot be confirmed by me · a manager who only borrows the employee cannot confirm restore, schedule, note or offboard: still PENDING
P1|pin.clear: card says the employee is clocked in now · the 11th clear within ten minutes fails with the waiting time, PIN kept
K1|apiKeys.revoke: two keys with the same name show different prefixes to the person, a proposing key sees none · owner demoted while waiting = refused, still PENDING
F1|hr_create_employee: not in any skill, still callable by a person without a phone, refuses a phone and every API key (also in a plan) · an old proposal with a phone creates the employee without it
F2|[static] no op file imports a PIN writer
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`API4B-${id}`, "HRAPI-24-FIX", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "API4B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1500));

const D = await openDoors(SUITE, "qc-hr-api4b-");
const { P, tag } = D;

{
  const dir = "src/lib/modules/hr/api/ops";
  const bad = readdirSync(join(ROOT, dir)).filter((f) => /\b(setPin|hashPin|clearPinInTx|setPinAction)\b/.test(stripComments(rd(`${dir}/${f}`))));
  chk("F2", bad.length === 0, "none", bad.join() || "none");
}

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, u1, u2, sA, today, tool, rest, confirm, prop, status, key, emp, payOf, paySystem } = W;
  const K = await key("full");
  const HR = await D.imp("@/lib/modules/hr/service");
  const row = (id: string) => P.hrEmployee.findUnique({ where: { id } }) as Promise<Any>;
  const y = addDay(today, -1); // a past day; its month is open in every fresh system
  const WEEK = (a: number, b: number) => Array.from({ length: 7 }, (_, weekday) => ({ weekday, startMin: a, endMin: b }));

  // ── M1 ──
  {
    const S = await paySystem("ตาราง");
    const e = await S.person();
    const since = addDay(y, -40);
    await S.weekly(e, 480, 1020, since);
    await S.punch(e, "IN", `${y}T09:20`);
    await S.punch(e, "OUT", `${y}T17:00`);
    const before = await payOf(S.sys, e, y);
    const args = { graceMin: 0, days: WEEK(600, 1020) };
    const r = await rest("PUT", `/employees/${e}/schedule`, S.key, args);
    const same = await payOf(S.sys, e, y);
    const closed = await payOf(S.sys, e, y, { keepDays: true }); // the days of the month are closed with the old times
    const t = await tool(U.owner, "hr_schedule_set", { employeeId: e, ...args, hrSystemId: S.sys });
    const one = await confirm(U.owner, t.proposalId, {});
    const c = await confirm(U.owner, t.proposalId);
    const stale = await payOf(S.sys, e, y);
    const after = await payOf(S.sys, e, y);
    ck("M1", { late: before.day?.late === 80, refused: r.code === HUMAN && /hr_schedule_set/.test(r.hint), same: canon(same) === canon(before), two: !one.ok && one.needsSecondConfirm === true, done: c.ok, changed: after.day?.late === 0 && canon(after) !== canon(before), stale: !closed.day?.review.includes("STALE") && !!stale.day?.review.includes("STALE"), card: /มีผลย้อนหลังทุกวันตั้งแต่/.test(t.summary) && /ต้องคิดผลใหม่/.test(t.summary) && /ค่าทำงานวันหยุด/.test(t.summary) }, JSON.stringify([before, r.code, same, one, c, after, closed.day, stale, t.summary]));
  }
  // ── M2 ──
  {
    const e = await emp();
    const rows = (o: Any[] = []) => [1, 2, 3, 4].map((weekday, i) => ({ weekday, dayOff: false, startMin: 500, endMin: 900, graceMin: 5, ...(o[i] ?? {}) }));
    for (let d = 0; d < 7; d++) await P.hrWorkSchedule.create({ data: { ...W.cA, employeeId: e, weekday: d, startMin: 480, endMin: 1020, graceMin: 3 } });
    const all = async () => canon(((await P.hrWorkSchedule.findMany({ where: { employeeId: e }, orderBy: { weekday: "asc" } })) as Any[]).map((x) => [x.weekday, x.startMin, x.endMin, x.graceMin]));
    const w0 = await all();
    const boom = await HR.setSchedule(W.cA, e, rows([{}, {}, { graceMin: 9_000_000_000 }])).then(() => "ok", () => "threw");
    const w1 = await all();
    const ok = await HR.setSchedule(W.cA, e, rows());
    const w2 = await all();
    ck("M2", { threw: boom === "threw", kept: w1 === w0, control: ok.ok && w2 === canon([1, 2, 3, 4].map((d) => [d, 500, 900, 5])) }, `${boom} ${w1} ${w2}`);
  }
  // ── U1 U2 ──
  {
    const S = await paySystem("วันเริ่ม");
    const sh = await S.shift(480, 1020);
    const e = await S.person();
    const id = await S.entry(e, y, sh, 480, 1020);
    await S.punch(e, "IN", `${y}T08:00`, id); await S.punch(e, "OUT", `${y}T17:00`, id);
    const before = await payOf(S.sys, e, y);
    const far = addDay(today, 60);
    const r = await rest("PATCH", `/employees/${e}`, S.key, { startDate: far });
    const same = await payOf(S.sys, e, y);
    const t = await tool(U.owner, "hr_employees_update", { employeeId: e, startDate: far, hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const after = await payOf(S.sys, e, y);
    ck("U1", { paid: before.state === "PAID" && (before.gross ?? 0) > 0, refused: r.code === HUMAN && /hr_employees_update/.test(r.hint), same: canon(same) === canon(before), done: c.ok, out: after.state !== "PAID" && after.gross === null, card: /ไม่อยู่ในรอบจ่ายงวดนั้น/.test(t.summary) }, JSON.stringify([before, r.code, same, c, after, t.summary]));
  }
  {
    const S = await paySystem("สาขา");
    const e = await S.person();
    await S.weekly(e, 480, 1020, addDay(y, -40));
    await P.hrHoliday.create({ data: { ...S.ctx, unitId: u2, date: dbDate(y), name: `วันของสาขาใต้ ${tag}`, kind: "PUBLIC", shopOpen: false } });
    await S.punch(e, "IN", `${y}T08:00`); await S.punch(e, "OUT", `${y}T17:00`);
    const before = await payOf(S.sys, e, y);
    const r = await rest("PATCH", `/employees/${e}`, S.key, { unitId: u2 });
    const rn = await rest("PATCH", `/employees/${e}`, S.key, { name: "ผู้รับเงินคนใหม่" });
    const same = await payOf(S.sys, e, y);
    const nm = (await row(e)).name;
    const t = await tool(U.owner, "hr_employees_update", { employeeId: e, unitId: u2, hrSystemId: S.sys });
    const c = await confirm(U.owner, t.proposalId);
    const after = await payOf(S.sys, e, y);
    ck("U2", { refused: r.code === HUMAN && rn.code === HUMAN && nm.startsWith("คนเงิน"), same: canon(same) === canon(before), done: c.ok, changed: before.lines.length === 0 && after.lines.some((l) => l.startsWith("HOLIDAY_WORK")) && after.gross !== before.gross, card: /รวมวันที่ผ่านไปแล้ว/.test(t.summary) }, JSON.stringify([before, r.code, rn.code, same, c, after]));
  }
  // ── U3 U4 A1 ──
  {
    const e = await emp({ position: "ครัว", status: "ACTIVE" });
    const b0 = canon(await row(e));
    const no = await rest("PATCH", `/employees/${e}`, K, { nickname: "ฟ้า", startDate: "2025-02-01" });
    const b1 = canon(await row(e));
    const ok = await rest("PATCH", `/employees/${e}`, K, { nickname: "ฟ้า", position: "ครัว", probationEndAt: "2027-01-31", contractEndAt: "2027-12-31" });
    const x = await row(e);
    const pr = await rest("PATCH", `/employees/${e}`, K, { employmentStatus: "PROBATION" });
    const st = (await row(e)).employmentStatus;
    const t = await tool(U.owner, "hr_employees_update", { employeeId: e, employmentStatus: "PROBATION", name: `ชื่อใหม่ ${tag}`, unitId: u2 });
    const c = await confirm(U.owner, t.proposalId);
    const z = await row(e);
    ck("U3", { none: no.code === HUMAN && b0 === b1 && /startDate/.test(no.err?.message_en ?? no.text), free: ok.st === 200 && x.nickname === "ฟ้า" && x.probationEndAt.toISOString().startsWith("2027-01-31") && x.contractEndAt.toISOString().startsWith("2027-12-31"), prob: pr.code === HUMAN && st === "ACTIVE", person: c.ok && z.employmentStatus === "PROBATION" && z.unitId === u2 && z.name === `ชื่อใหม่ ${tag}`, card: /ชื่อผู้รับเงินในไฟล์ธนาคาร/.test(t.summary) && /ผลของสาขา/.test(t.summary) }, JSON.stringify([no.text, ok.code, pr.code, c, t.summary]));
    const bad = [];
    for (const unitId of [" ", ` ${u1} `]) bad.push((await rest("PATCH", `/employees/${e}`, K, { unitId })).code, (await rest("POST", "/employees", K, { name: "ลอง", unitId })).code);
    ck("U4", { refused: bad.every((q) => q === "422:validation"), kept: (await row(e)).unitId === u2 }, bad.join());
    const aud = (await P.auditLog.findMany({ where: { tenantId: TA, targetId: e, action: "hr.api.employees.update.changes" }, orderBy: { createdAt: "asc" } })) as Any[];
    await confirm(U.owner, (await tool(U.owner, "hr_schedule_set", { employeeId: e, graceMin: 7, days: WEEK(510, 1050) })).proposalId);
    const sch = (await P.auditLog.findFirst({ where: { tenantId: TA, targetId: e, action: "hr.api.schedule.put.changes" } })) as Any;
    ck("A1", { two: aud.length === 2, key: aud[0]?.actorType === "API_KEY" && aud[0].actorId === K.id && canon(aud[0].before) === canon({ nickname: null, probationEndAt: null, contractEndAt: null }) && aud[0].after.nickname === "ฟ้า" && !("position" in aud[0].after), person: aud[1]?.actorId === U.owner.id && aud[1].before.unitId === u1 && aud[1].after.unitId === u2 && aud[1].after.employmentStatus === "PROBATION", sched: sch?.after?.graceMin === 7 && sch.after.days.length === 7 }, JSON.stringify([aud.map((q) => [q.actorType, q.before, q.after]), sch?.after]));
  }
  // ── R1 ──
  {
    const S = await paySystem("กู้คืน");
    const sh = await S.shift(480, 1020);
    const old = addDay(`${y.slice(0, 7)}-01`, -20); // last day in an earlier month
    const gone = async (o: Any) => { const e = await S.person({ active: false, status: "ACTIVE", ...o }); const id = await S.entry(e, y, sh, 480, 1020); await S.punch(e, "IN", `${y}T08:00`, id); await S.punch(e, "OUT", `${y}T17:00`, id); return e; };
    const [a, b, c] = [await gone({ endDate: old }), await gone({ endDate: old }), await gone({})];
    const r = await rest("POST", `/employees/${a}/restore`, S.key, { clearEndDate: true });
    const off = (await row(a)).active === false;
    const go = async (e: string, clearEndDate: boolean) => { const t = await tool(U.owner, "hr_employees_restore", { employeeId: e, clearEndDate, hrSystemId: S.sys }); const q = await confirm(U.owner, t.proposalId); return { t, q, pay: await payOf(S.sys, e, y), row: await row(e) }; };
    const [keep, clear, none] = [await go(a, false), await go(b, true), await go(c, true)];
    ck("R1", { refused: r.code === HUMAN && off, keep: keep.q.ok && keep.row.active && !!keep.row.endDate && keep.pay.state !== "PAID", keepCard: /ยังไม่ได้ค่าจ้าง/.test(keep.t.summary) && /คงไว้/.test(keep.t.summary) && /ยังไม่อยู่ในรอบเงินเดือน/.test(keep.q.note), clear: clear.q.ok && clear.row.endDate === null && clear.pay.state === "PAID" && (clear.pay.gross ?? 0) > 0, clearCard: /ล้างออก/.test(clear.t.summary) && /กลับเข้ารอบจ่าย/.test(clear.t.summary) && !/ยังไม่อยู่ในรอบเงินเดือน/.test(clear.q.note), none: none.q.ok && none.pay.state === "PAID" && /วันสิ้นสุดงานเดิม: ไม่มี/.test(none.t.summary) && /กลับเข้ารอบจ่าย/.test(none.t.summary) }, JSON.stringify([r.code, keep.t.summary, keep.q, keep.pay, clear.q, clear.pay, none.pay, none.t.summary]));
  }
  // ── N1–N4 ──
  {
    const e = await emp();
    const T = { title: `หัวเรื่อง${tag}`, body: `มาสายสามครั้ง ${tag}\nวันที่ 1 ถึง 3 (เกิน 30 นาที)\n\nต้องปรับปรุงภายใน 30 วัน` };
    const n = () => P.hrReviewNote.count({ where: { employeeId: e } }) as Promise<number>;
    const codes = [];
    for (const x of [{ kind: "VERBAL_WARNING" }, { kind: "VERBAL_WARNING", visibleToEmployee: false }, { kind: "WRITTEN_WARNING" }, { kind: "REVIEW", periodLabel: "2026-Q3" }, { kind: "NOTE", visibleToEmployee: true }]) codes.push((await rest("POST", `/employees/${e}/notes`, K, { ...T, ...x })).code);
    const n0 = await n();
    const plain = await rest("POST", `/employees/${e}/notes`, K, { kind: "NOTE", ...T });
    ck("N1", { human: codes.every((c) => c === HUMAN), none: n0 === 0, note: plain.st === 200 && plain.data.visibleToEmployee === false && (await n()) === 1 }, `${codes} ${plain.code}`);
    const viaKey = await tool(K, "hr_notes_create", { employeeId: e, kind: "WRITTEN_WARNING", ...T });
    const card = (await prop(viaKey.proposalId))?.summary as string;
    const c = await confirm(U.owner, viaKey.proposalId);
    const saved = (await P.hrReviewNote.findFirst({ where: { employeeId: e, kind: "WRITTEN_WARNING" } })) as Any;
    ck("N2", { card: T.body.split("\n").filter(Boolean).every((l) => card.includes(l)) && card.includes(T.title) && /ผู้กดยืนยันเป็นผู้เขียน/.test(card), stored: c.ok && saved?.body === T.body && saved.title === T.title && saved.authorUserId === U.owner.id && saved.visibleToEmployee === true, key: !!viaKey.proposalId && !JSON.stringify(viaKey).includes(tag + "\\n") && !JSON.stringify(viaKey).includes(T.title) && !JSON.stringify(viaKey).includes("มาสายสามครั้ง") }, JSON.stringify([card, c, viaKey]));
    const long = await tool(U.owner, "hr_notes_create", { employeeId: e, kind: "VERBAL_WARNING", title: "ยาว", body: "ก".repeat(1001) });
    const edge = await tool(U.owner, "hr_notes_create", { employeeId: e, kind: "VERBAL_WARNING", title: "พอดี", body: "ก".repeat(1000) });
    const odd = await tool(U.owner, "hr_notes_create", { employeeId: e, kind: "VERBAL_WARNING", title: "อักขระ", body: "ห้าม *ดัง* [นี้]" });
    ck("N3", { long: isErr(long) && /1,000 ตัวอักษร/.test(long.error) && /1001/.test(long.error), edge: !!edge.proposalId && edge.summary.includes("ก".repeat(1000)), odd: !!odd.proposalId && odd.summary.includes("«ห้าม *ดัง* [นี้]»") /* ORACLE-EDIT (HRAPI-FINAL-FIX · L4): the card shows them now, so nothing is refused for them */ }, JSON.stringify([long, odd, edge.error]));
    const r = await W.room(U.owner, [W.U.mgr]);
    const calls: [string, Any][] = [["hr_notes_create", { employeeId: e, kind: "NOTE", ...T }], ["hr_employees_offboard", { employeeId: e, reasonCode: "TERMINATED" }], ["hr_pin_clear", { employeeId: e, reason: "ลืมรหัสผ่าน" }]];
    const no = [], yes = [];
    for (const [t, a] of calls) { no.push(await tool(U.owner, t, a, { conv: r })); yes.push(await tool(U.owner, t, a)); }
    ck("N4", { refused: no.every((x) => isErr(x) && /แชทส่วนตัว/.test(x.error)), chat: yes.every((x) => !!x.proposalId) }, JSON.stringify([no, yes.map((x) => x.error ?? "ok")]));
  }
  // ── O1 O2 ──
  const settings = async (sys: string, patch: Any) => { const s = (await P.appSystem.findFirst({ where: { id: sys } })) as Any; await P.appSystem.update({ where: { id: sys }, data: { settings: { ...(s.settings ?? {}), ...patch } } }); };
  {
    const S = await paySystem("สิ้นสุด");
    const who = await W.mk("offmgr", "MANAGER", [u1], {});
    const e = await S.person({ linkedUserId: who.id });
    const base = { ...S.ctx, employeeId: e };
    await P.hrLineLink.create({ data: { ...base, issuedForUserId: who.id, status: "ACTIVE", connectionId: `qcC${tag}`, chatContactId: `qcX${tag}`, linkedAt: new Date(), expiresAt: new Date(Date.now() + 3_600_000) } });
    await P.pushDevice.create({ data: { userId: who.id, tenantId: TA, expoToken: `ExponentPushToken[qc-${tag}]`, platform: "ios" } });
    const f = addDay(today, 3);
    await P.hrOtRequest.create({ data: { ...base, date: dbDate(f), startAt: new Date(`${f}T18:00:00+07:00`), endAt: new Date(`${f}T20:00:00+07:00`), minutes: 120, timing: "BEFORE", status: "PENDING" } });
    await P.hrTimeCorrection.create({ data: { ...base, kind: "IN", action: "ADD", day: dbDate(y), proposedAt: new Date(`${y}T09:00:00+07:00`), reason: "ลืม", status: "PENDING" } });
    const adj = (await P.hrPayAdjustment.create({ data: { ...base, periodKey: y.slice(0, 7), kind: "DEDUCTION", amountSatang: 10_000, status: "PENDING" } })).id as string;
    await P.hrPayAdjustment.create({ data: { ...base, periodKey: y.slice(0, 7), kind: "BONUS", amountSatang: 20_000, status: "APPROVED" } });
    await P.hrStockCharge.create({ data: { ...base, kind: "DAMAGE", requestKey: `qc-${tag}`, adjustmentId: adj, amountSatang: 10_000, consentRef: "x", consentAt: dbDate(y), consentRecordedById: U.owner.id, requestedById: U.owner.id } });
    await S.punch(e, "IN", `${y}T08:00`); await S.punch(e, "OUT", `${y}T17:00`);
    await P.hrAttendance.create({ data: { ...base, kind: "IN", at: new Date(Date.now() - 60_000), source: "MOBILE" } });
    const end = addDay(today, -4);
    const args = { employeeId: e, endDate: end, reasonCode: "TERMINATED", hrSystemId: S.sys };
    const v2 = (await tool(U.owner, "hr_employees_offboard", args)).summary as string;
    await settings(S.sys, { hrPayroll: { engineVersion: 1 } });
    const v1 = (await tool(U.owner, "hr_employees_offboard", args)).summary as string;
    const days = new Date(Date.now() - 60_000 + 7 * 3_600_000).toISOString().slice(0, 10) === y ? 1 : 2;
    const both = ["(ผู้จัดการ)", "ถอดเครื่องที่รับแจ้งเตือน 1 เครื่อง", "LINE: เลิกผูกทันที", "เริ่มรายการออกจากงาน", "โอที 1", "แก้เวลา 1", "ปรับเงินที่ยังไม่เข้ารอบ 1", "หักค่าของ 1", `หลังวันสุดท้าย ${days} วัน`, "กำลังลงเวลาอยู่ตั้งแต่"];
    ck("O1", { v2: /ตามสัดส่วนถึงวันสุดท้ายนี้/.test(v2 ?? "") && !/เต็มเดือน/.test(v2 ?? ""), v1: /จ่ายงวดสุดท้ายเต็มเดือน แค่ติดธง/.test(v1 ?? "") && !/สัดส่วน/.test(v1 ?? ""), all: both.every((x) => v1?.includes(x) && v2?.includes(x)), fits: Array.from(v1 ?? "").length <= 1500 }, `${both.filter((x) => !v1?.includes(x))} ${v1}`);
    const t = await tool(U.owner, "hr_employees_offboard", args);
    await P.membership.updateMany({ where: { tenantId: TA, userId: who.id }, data: { role: "STAFF" } });
    const c = await confirm(U.owner, t.proposalId);
    const stale = !c.ok && (await status(t.proposalId)) === "FAILED" && (await row(e)).active;
    // a shop that keeps the clock-in code and the app access
    await settings(S.sys, { hrLifecycle: { autoRevokePin: false, revokeAppAccess: false } });
    const mate = await S.person();
    const sh = await S.shift(480, 1020);
    const mine = await S.entry(e, addDay(today, 5), sh, 480, 1020);
    const sw = (await P.hrShiftSwapRequest.create({ data: { ...S.ctx, requesterEmployeeId: e, fromEntryId: mine, targetEmployeeId: mate, status: "PENDING" } })).id as string;
    const PIN = await D.imp("@/lib/modules/hr/pin");
    await PIN.setPin(S.ctx, e, "573914");
    const t2 = await tool(U.owner, "hr_employees_offboard", args);
    const c2 = await confirm(U.owner, t2.proposalId);
    const z = await row(e);
    const swap = (await P.hrShiftSwapRequest.findFirst({ where: { id: sw } })) as Any;
    const m = (await P.membership.findFirst({ where: { tenantId: TA, userId: who.id } })) as Any;
    ck("O2", { stale, kept: /เก็บไว้ — บัญชี/.test(t2.summary) && /PIN ลงเวลา: ร้านตั้งให้เก็บไว้/.test(t2.summary) && c2.ok && z.pinHash !== null && !!m.acceptedAt && z.linkedUserId === who.id, swap: /คำขอสลับกะที่ค้าง 1 รายการ/.test(t2.summary) && (!swap || swap.status === "CANCELLED") }, JSON.stringify([c, t2.summary, c2, swap?.status]));
    await P.hrEmployee.update({ where: { id: e }, data: { linkedUserId: null } });
    await P.pushDevice.deleteMany({ where: { userId: who.id } });
  }
  // ── S1 ──
  {
    const me = await W.mk("self", "MANAGER", [u1], { "hr.employee.create": true });
    const mine = await emp({ linkedUserId: me.id });
    const lent = await emp({ unitId: u2 });
    const gone = await emp({ unitId: u2, active: false, status: "ACTIVE", endDate: addDay(today, -30) });
    for (const e of [lent, gone]) await P.hrEmployeeUnit.create({ data: { ...W.cA, employeeId: e, unitId: u1, fromDate: dbDate("2025-01-01") } });
    const T = { title: "ข้อความ", body: "เนื้อความ" };
    const calls: [string, string, Any][] = [["self note", "hr_notes_create", { employeeId: mine, kind: "NOTE", ...T }], ["self offboard", "hr_employees_offboard", { employeeId: mine, reasonCode: "OTHER", revokeAccess: false }], ["loan note", "hr_notes_create", { employeeId: lent, kind: "NOTE", ...T }], ["loan offboard", "hr_employees_offboard", { employeeId: lent, reasonCode: "OTHER" }], ["loan schedule", "hr_schedule_set", { employeeId: lent, graceMin: 1, days: WEEK(500, 900) }], ["loan restore", "hr_employees_restore", { employeeId: gone, clearEndDate: true }]];
    const bad: string[] = [];
    for (const [label, name, args] of calls) {
      const t = await tool(U.owner, name, args);
      const c = await confirm(me, t.proposalId);
      if (!t.proposalId || c.ok || (await status(t.proposalId)) !== "PENDING") bad.push(`${label} ${t.error ?? ""} ${JSON.stringify(c)}`);
    }
    ck("S1", { all: !bad.length, rows: (await row(mine)).active && (await row(lent)).active && !(await row(gone)).active }, bad.join(" · "));
    await P.hrEmployee.update({ where: { id: mine }, data: { linkedUserId: null } });
  }
  // ── P1 ──
  {
    const who = await W.mk("pinner", "MANAGER", ["*"], { "hr.employee.create": true });
    const PIN = await D.imp("@/lib/modules/hr/pin");
    const es: string[] = [];
    for (let i = 0; i < 11; i++) { const e = await emp(); await PIN.setPin(W.cA, e, String(210_357 + i * 7_919)); es.push(e); }
    await P.hrAttendance.create({ data: { ...W.cA, employeeId: es[0]!, kind: "IN", at: new Date(Date.now() - 3_600_000), source: "KIOSK" } });
    const cards: string[] = [], res: Any[] = [];
    for (const e of es) { const t = await tool(who, "hr_pin_clear", { employeeId: e, reason: "ลืมรหัสลงเวลา" }); cards.push(t.summary ?? t.error); res.push({ ...(await confirm(who, t.proposalId)), id: t.proposalId }); }
    const last = res[10];
    ck("P1", { clocked: /กำลังลงเวลาอยู่/.test(cards[0]!) && !/กำลังลงเวลาอยู่/.test(cards[1]!), ten: res.slice(0, 10).every((r) => r.ok), eleventh: !last.ok && /รออีก \d+ วินาที/.test(last.note) && (await status(last.id)) === "FAILED" && (await row(es[10]!)).pinHash !== null }, JSON.stringify([cards[0], last]));
  }
  // ── K1 ──
  {
    const [a, b] = [await key("twin", ["hr.employee.read"]), await key("twin", ["hr.employee.read"])];
    const pre = async (id: string) => ((await P.apiKey.findUnique({ where: { id } })) as Any).prefix.split("_").pop() as string;
    const [pa, pb] = [await pre(a.id), await pre(b.id)];
    const t = [await tool(U.owner, "hr_api_keys_revoke", { keyId: a.id, reason: "เลิกใช้แล้ว" }), await tool(U.owner, "hr_api_keys_revoke", { keyId: b.id, reason: "เลิกใช้แล้ว" })];
    const k = await tool(K, "hr_api_keys_revoke", { keyId: a.id, reason: "เลิกใช้แล้ว" });
    const o2 = await W.mk("owner2", "OWNER", [], {});
    const t2 = await tool(o2, "hr_api_keys_revoke", { keyId: b.id, reason: "เลิกใช้แล้ว" });
    await P.membership.updateMany({ where: { tenantId: TA, userId: o2.id }, data: { role: "MANAGER" } });
    const c = await confirm(o2, t2.proposalId);
    ck("K1", { differ: pa !== pb && t[0].summary.includes(pa) && t[1].summary.includes(pb) && !t[0].summary.includes(pb), key: !!k.proposalId && !JSON.stringify(k).includes(pa), demoted: !c.ok && (await status(t2.proposalId)) === "PENDING" && ((await P.apiKey.findUnique({ where: { id: b.id } })) as Any).revokedAt === null }, JSON.stringify([t.map((x) => x.summary), k, c]));
  }
  // ── F1 ──
  {
    const SK = await D.imp("@/lib/ai/skills");
    const TA2 = await D.imp("@/lib/ai/tool-access");
    const AIA = await D.imp("@/lib/ai/actor");
    const nm = (x: string) => `มือเก่า ${x} ${tag}`;
    const ok = await tool(U.owner, "hr_create_employee", { name: nm("ก") });
    const phone = await tool(U.owner, "hr_create_employee", { name: nm("ข"), phone: "0812345678" });
    const byKey = await tool(K, "hr_create_employee", { name: nm("ค") });
    const general = AIA.aiApiKeyActor({ tenantId: TA, keyId: K.id, scopes: [], systemId: null });
    const c = await confirm(U.owner, ok.proposalId);
    const old = (await P.aiProposal.create({ data: { tenantId: TA, conversationId: await W.chat(U.owner), kind: "hr_create_employee", summary: "เก่า", payload: { name: nm("ง"), phone: "0812345678" }, expiresAt: new Date(Date.now() + 3_600_000) } })).id as string;
    const c2 = await confirm(U.owner, old);
    const made = (await P.hrEmployee.findMany({ where: { tenantId: TA, name: { startsWith: "มือเก่า" } } })) as Any[];
    ck("F1", { skill: SK.skillOfTool("hr_create_employee") === null && SK.RETIRED_TOOLS.has("hr_create_employee"), person: !!ok.proposalId && c.ok, phone: isErr(phone), key: isErr(byKey) && TA2.toolVerdict(general, "hr_create_employee").ok === false && TA2.actorCanConfirmKind(general, "hr_create_employee") === false && TA2.actorCanConfirmKind(general, "inventory_receive") === true, old: c2.ok && made.length === 2 && made.every((x) => x.phone === null) }, JSON.stringify([ok, phone, byKey, c, c2, made.length]));
  }
  void weekdayOf; void sA;
}

let crashed = "";
try { await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
const left = await D.close();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
