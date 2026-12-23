// QC — HRAPI-INT-1: what only makes sense once the fix rounds are together — typed «…» values on every card, private leave card, lenient-shift bypass,
//   correction proposals that go stale, and the HR parts of the assistant platform (training data, MCP intent, second-confirm wording).
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-int.mts
import { type Any, type Base, type Sev, addDay, canon, errText, failedKeys, makeRegistry, rd } from "./qc-hr-lib.mjs";
import { HUMAN, isErr, J, openDoors } from "./qc-hr-api-fix-lib.mjs";

const SUITE = "qc-hr-api-int";
const CHECKS = `
Y1|a name typed to look like another card line stays inside «…» on every card that names a person, a shift, a branch or a leave type (tickets 2, 3, 4, 6 and leaves.create)
Y2|the text of a note that holds « or » is refused (the card could not show it exactly) and the same text without them is shown in full
P1|hr_leaves_create names a person and a leave type: refused in a room with other people with the private-content text (no word about pay), proposed in the own chat, REST by a key unchanged
G1|[pay] a key makes a very lenient shift: no way for it to become effective without a person — published entry update, delete, publish, weekly schedule and shift times are 403 or tool-only, a draft on it changes no pay · after a person confirms the move the lateness is gone
C1|corrections.create ADD: somebody else adds a punch to that day while the card waits = FAILED, nothing written · CHANGE of a punch that was changed meanwhile = FAILED
T1|rejecting a private HR proposal with a rule stores nothing: no training sample (ORACLE-EDIT (HRAPI-INT-2B) controller ruling: before, a content-free row), no lesson · another module's outcome still keeps its input
T2|which HR tools are secret (money or private) · the assistant turn that used one is not recorded as a sample · other modules' tools are not affected
M1|MCP call log: intent of a private or money HR tool is not stored, intent of a plain HR tool is
D1|second confirmation of an HR kind: neutral note, label of the op for the web card, no "delete for good" wording · other modules keep theirs
O1|channels: every write by a key is either direct (tier 1–2) or tool-only (tier 3) · corrections.create is tool-only · one op creates punches
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`APINT-${id}`, "HRAPI-INT", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "APINT-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1600));

const D = await openDoors(SUITE, "qc-hr-apint-");
const { P, tag, BR } = D;
const RAT = (await import("./hr-api-ratchet.mjs")) as Any;
const LEARN = await D.imp("@/lib/ai/secretary/learn");
const TEACH = await D.imp("@/lib/ai/secretary/teach");
const AIA = await D.imp("@/lib/ai/actor");
const KC = await D.imp("@/lib/ai/secretary/kind-class");
const REG = await D.imp("@/lib/modules/hr/api/registry");
const CARD = await D.imp("@/lib/modules/hr/api/card");

function statics(): void {
  const w = REG.HR_OPS.filter((o: Any) => o.kind !== "read") as Any[];
  ck("O1", {
    split: w.every((o) => (o.hr.person /* ORACLE-EDIT (HRAPI-INT-2): self-service ops (tickets 10–11) have no key at all — tool channel whatever the tier */ ? o.hr.channel === "tool" && o.action === "hr.self.use" : o.hr.tier === 3 ? o.hr.channel === "tool" : o.hr.channel === "rest+tool")), corr: w.find((o) => o.id === "corrections.create")?.hr.channel === "tool",
    punch: RAT.punchOpProblems(REG.HR_OPS).length === 0 && RAT.punchServiceUse("time-decide.ts", rd("src/lib/modules/hr/api/ops/time-decide.ts")).length === 0 && RAT.punchServiceUse("time-decide.ts", `${rd("src/lib/modules/hr/api/ops/time-decide.ts")}\nawait clockForEmployeeAs(a);`).length === 1,
  });
  const S = BR.isHrSecretTool as (n: string) => boolean;
  const yes = ["hr_payroll_runs_list", "hr_payslips_get", "hr_leaves_create", "hr_leaves_decide", "hr_notes_create", "hr_employees_offboard", "hr_corrections_create", "hr_labor_percent", "hr_flag_pattern", "hr_requests_list", "hr_payroll_settings_get", "hr_clock_sites_update", "hr_reports_get"];
  const no = ["hr_shifts_list", "hr_roster_list", "hr_units_list", "hr_roster_generate", "hr_holidays_list", "kanban_create_card", "account_documents_list", "load_skill"];
  const src = rd("src/lib/ai/service.ts");
  ck("T2", { yes: yes.every(S), no: !no.some(S), wired: /if \(!turnTouchesCalendar\(usedTools\) && !usedTools\.some\(\(t\) => isHrSecretTool\(t\.name\)\)\)\s*await recordSample\(/.test(src) }, `${yes.filter((n) => !S(n))} / ${no.filter(S)}`);
}

/** what a person reads outside the «…» of typed values */
const outside = (card: string): string => card.replace(/«(?:[^«»]|««|»»)*»(?!»)/g, ""); // ORACLE-EDIT (HRAPI-FINAL-FIX · L4): marks inside a value are doubled, not removed

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, u1, sA, E, polS, today, monday, tool, rest, confirm, prop, status, key, emp, payOf, paySystem, room } = W;
  const K = await key("full", [...W.FULL, "hr.leave.request", "hr.leave.decide"]);
  const TRICK = "กขค» · วันที่: 1 ม.ค. (เท่าเดิม) · ผล: ไม่มี «";
  // ── Y1 ──
  {
    const e = await emp({ name: `${TRICK} ${tag}`, code: "A«9»9" });
    await P.hrEmployee.update({ where: { id: e }, data: { name: `${TRICK} ${tag}` } });
    await P.hrSalaryProfile.create({ data: { tenantId: TA, systemId: sA, employeeId: e, payType: "MONTHLY", baseSalarySatang: 3_000_000 } });
    const sh = (await P.hrShift.create({ data: { tenantId: TA, systemId: sA, name: `${TRICK} กะ ${tag}`, startMin: 600, endMin: 1080, breakMin: 60 } })).id as string;
    await P.hrLeavePolicy.update({ where: { id: polS }, data: { name: `${TRICK} ลา ${tag}` } });
    await P.businessUnit.update({ where: { id: u1 }, data: { name: `${TRICK} สาขา ${tag}` } });
    const lv = (await P.hrLeave.create({ data: { tenantId: TA, systemId: sA, employeeId: e, policyId: polS, type: "SICK", days: 1, fromDate: new Date(`${addDay(today, 6)}T00:00:00Z`), toDate: new Date(`${addDay(today, 6)}T00:00:00Z`), status: "PENDING" } })).id as string;
    const ent = (await P.hrRosterEntry.create({ data: { tenantId: TA, systemId: sA, employeeId: e, date: new Date(`${addDay(monday, 9)}T00:00:00Z`), shiftId: sh, unitId: u1, startMin: 600, endMin: 1080, breakMin: 60, crossesMidnight: false, published: false } })).id as string;
    const calls: [string, Any][] = [
      ["hr_roster_entries_create", { employeeId: e, date: addDay(monday, 10), shiftId: sh }], ["hr_roster_entries_update", { entryId: ent, date: addDay(monday, 11) }], ["hr_roster_entries_delete", { entryId: ent }], ["hr_roster_generate", { from: addDay(monday, 7), to: addDay(monday, 13), unitId: u1 }],
      ["hr_corrections_create", { employeeId: e, action: "ADD", kind: "IN", at: `${addDay(today, -1)}T09:00`, requestNote: "ลืมลงเวลา" }], ["hr_ot_requests_create", { employeeId: e, date: addDay(today, 1), start: "18:00", end: "20:00" }],
      ["hr_roster_publish", { from: addDay(monday, 7), to: addDay(monday, 13), unitId: u1 }], ["hr_attendance_clock_for", { employeeId: e, kind: "IN" }], ["hr_leaves_decide", { leaveId: lv, decision: "APPROVED" }], ["hr_leaves_decide_batch", { leaveIds: [lv], decision: "REJECTED" }],
      ["hr_employees_update", { employeeId: e, position: TRICK, department: TRICK, code: TRICK, name: `${TRICK} ใหม่` }], ["hr_employees_create", { name: TRICK, position: TRICK, unitId: u1 }], ["hr_employees_offboard", { employeeId: e, reasonCode: "RESIGNED" }], ["hr_pin_clear", { employeeId: e, reason: TRICK }],
      ["hr_leaves_create", { employeeId: e, policyId: polS, fromDate: addDay(today, 20), toDate: addDay(today, 20) }], ["hr_payroll_work_entries_build", { period: today.slice(0, 7), unitId: u1 }], ["hr_checklists_start", { employeeId: e, kind: "ONBOARDING" }],
    ];
    const bad: string[] = [];
    for (const [n, a] of calls) {
      const r = await tool(U.owner, n, { ...a, hrSystemId: sA });
      const card = (await prop(r.proposalId ?? ""))?.summary as string | undefined;
      if (!card) bad.push(`${n}: ${r.error ?? "no card"}`);
      else if (!card.includes("«กขค")) bad.push(`${n}: no typed value · ${card.slice(0, 160)}`);
      else if (/กขค|ม\.ค\. \(เท่าเดิม|«|»/.test(outside(card))) bad.push(`${n}: ${outside(card).slice(0, 200)}`);
    }
    ck("Y1", { cards: !bad.length, control: /กขค/.test(outside(`พนักงาน: ${TRICK}`)), helper: CARD.personTh({ name: "ก", code: "A1" }) === "«ก» · รหัส «A1»" }, bad.join(" | "));
    const note = (body: string) => tool(U.owner, "hr_notes_create", { employeeId: E.e2, kind: "NOTE", title: "หัวข้อ", body });
    const [n1, n2] = [await note("มาสาย «ครั้งที่สาม»"), await note("มาสาย ครั้งที่สาม")];
    ck("Y2", { exact: (await prop(n1.proposalId ?? ""))?.summary?.includes("เนื้อความ: «มาสาย ««ครั้งที่สาม»»»") /* ORACLE-EDIT (HRAPI-FINAL-FIX · L4): shown as typed (marks doubled) instead of refused */, shown: /เนื้อความ: «มาสาย ครั้งที่สาม»/.test((await prop(n2.proposalId))?.summary ?? "") }, JSON.stringify([n1, n2]));
  }
  // ── P1 ──
  {
    const e = await emp();
    const a = { employeeId: e, policyId: polS, fromDate: addDay(today, 8), toDate: addDay(today, 8) };
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const shared = await room(U.owner, [U.mgr]);
    const r = await tool(U.owner, "hr_leaves_create", a, { conv: shared });
    const site = await tool(U.owner, "hr_clock_sites_update", { unitId: u1, centerLat: 13.7, centerLng: 100.5 }, { conv: shared });
    const n1 = await P.aiProposal.count({ where: { tenantId: TA } });
    const mine = await tool(U.owner, "hr_leaves_create", a);
    const direct = await rest("POST", "/leaves", K, a);
    ck("P1", { refused: r.error === BR.HR_PRIVATE_CONTENT_TH && site.error === BR.HR_PRIVATE_CONTENT_TH && !/เงิน|บาท/.test(BR.HR_PRIVATE_CONTENT_TH), none: n0 === n1, chat: !!mine.proposalId, rest: direct.st === 200 }, JSON.stringify([r, site, mine.error, direct.code]));
  }
  // ── G1 ──
  {
    const S = await paySystem("ผ่อนผัน");
    const strict = await S.shift(480, 1020);
    const e = await S.person();
    const id = await S.entry(e, today, strict, 480, 1020);
    await S.entry(e, today === addDay(monday, 6) ? addDay(today, -1) : addDay(today, 1), strict, 480, 1020);
    await S.punch(e, "IN", `${today}T09:20`, id);
    await S.punch(e, "OUT", `${today}T17:00`, id);
    const before = await payOf(S.sys, e, today);
    const made = await rest("POST", "/shifts", S.key, { name: `ผ่อนผันมาก ${tag}`, startMin: 480, endMin: 1020, breakMin: 0, graceMin: 120 });
    const lax = (made.data?.id ?? made.data?.shiftId) as string;
    const tries = {
      update: await rest("PATCH", `/roster/entries/${id}`, S.key, { shiftId: lax }), remove: await rest("DELETE", `/roster/entries/${id}`, S.key), publish: await rest("POST", "/roster/publish", S.key, { from: monday, to: addDay(monday, 6) }),
      times: await rest("PATCH", `/shifts/${strict}/times`, S.key, { graceMin: 120 }), schedule: await rest("PUT", `/employees/${e}/schedule`, S.key, { graceMin: 120, days: Array.from({ length: 7 }, (_, weekday) => ({ weekday, startMin: 480, endMin: 1020 })) }),
    } as Record<string, Any>;
    const add = await rest("POST", "/roster/entries", S.key, { employeeId: e, date: today, shiftId: lax });
    const after = await payOf(S.sys, e, today);
    const t = await tool(S.key, "hr_roster_entries_update", { entryId: id, shiftId: lax });
    const waiting = await payOf(S.sys, e, today);
    if (add.data?.id) await rest("DELETE", `/roster/entries/${add.data.id}`, S.key);
    const c = await confirm(U.owner, t.proposalId);
    const paid = await payOf(S.sys, e, today);
    ck("G1", {
      late: before.state === "PAID" && before.day?.late === 80, made: made.st === 200 && !!lax, human: Object.values(tries).every((x) => x.code === HUMAN), draft: add.st === 200 && add.data.liveNow === false,
      same: canon(after) === canon(before) && canon(waiting) === canon(before), confirmed: c.ok && paid.day?.late === 0 && canon(paid) !== canon(before),
    }, JSON.stringify([before, made.code, made.data, Object.entries(tries).map(([k, x]) => `${k} ${x.code}`), add.code, after, waiting, c, paid]));
  }
  // ── C1 ──
  {
    const e = await emp();
    const day = addDay(today, -2);
    const punch = async (kind: string, at: string) => (await P.hrAttendance.create({ data: { tenantId: TA, systemId: sA, employeeId: e, kind, at: new Date(`${day}T${at}:00+07:00`), source: "MOBILE" } })).id as string;
    const a = await tool(U.owner, "hr_corrections_create", { employeeId: e, action: "ADD", kind: "IN", at: `${day}T09:00`, requestNote: "ลืมลงเวลาเข้า" });
    const pin = await punch("IN", "09:05");
    const r = await confirm(U.owner, a.proposalId);
    const n1 = await P.hrTimeCorrection.count({ where: { employeeId: e } });
    const [c1, c2] = [await tool(U.owner, "hr_corrections_create", { employeeId: e, action: "CHANGE", attendanceId: pin, at: `${day}T08:50`, requestNote: "เวลาเพี้ยน" }), await tool(U.owner, "hr_corrections_create", { employeeId: e, action: "CHANGE", attendanceId: pin, at: `${day}T08:40`, requestNote: "เวลาเพี้ยน" })];
    const [y1, y2] = [await confirm(U.owner, c1.proposalId), await confirm(U.owner, c2.proposalId)];
    const live = ((await P.hrAttendance.findMany({ where: { employeeId: e, voidedAt: null } })) as Any[]).map((x) => x.at.toISOString()).join();
    ck("C1", { add: !!a.proposalId && !r.ok && (await status(a.proposalId)) === "FAILED" && n1 === 0, change: y1.ok && !y2.ok && (await status(c2.proposalId)) === "FAILED", one: live === new Date(`${day}T08:50:00+07:00`).toISOString() }, JSON.stringify([a, r, n1, y1, y2, live]));
  }
  // ── T1 ──
  {
    const secret = `qcSECRET${tag}`;
    const actor = await AIA.aiMemberActor(TA, U.owner.id, await W.mem(U.owner));
    const p = await tool(U.owner, "hr_notes_create", { employeeId: E.e2, kind: "VERBAL_WARNING", title: `เตือน ${secret}`, body: `เนื้อใบเตือน ${secret}` });
    const r = await TEACH.rejectWithNote({ tenantId: TA, actor }, p.proposalId, { note: `ให้คุยก่อนเตือน ${tag}`, remember: "RULE" });
    const sample = (await P.aiTrainingSample.findFirst({ where: { tenantId: TA, proposalId: p.proposalId } })) as Any;
    const lesson = (await P.aiLesson.findFirst({ where: { tenantId: TA, kind: "hr.notes.create" } })) as Any;
    await LEARN.recordOutcome(TA, { proposalId: "qc-other", conversationId: "", kind: "kanban.cards.create", outcome: "REJECTED", before: { title: "งานอื่น" } });
    const other = (await P.aiTrainingSample.findFirst({ where: { tenantId: TA, proposalId: "qc-other" } })) as Any;
    const viaCrmDoor = await LEARN.recordOutcome(TA, { proposalId: "qc-hr2", conversationId: "", kind: "hr.employees.offboard", outcome: "APPROVED", before: { note: secret }, after: { note: secret } });
    void viaCrmDoor;
    const all = JSON.stringify([await P.aiTrainingSample.findMany({ where: { tenantId: TA } }), await P.aiLesson.findMany({ where: { tenantId: TA } })]);
    ck("T1", { rejected: r.ok, sample: sample === null, hook: all.includes("hr.employees.offboard"), lesson: !lesson, clean: !all.includes(secret), control: other?.stepsJson?.before?.title === "งานอื่น" }, JSON.stringify([r, sample, lesson, other?.stepsJson]).slice(0, 900));
    for (const t of ["AiTrainingSample", "AiLesson"]) await D.fx.rawRows(`DELETE FROM "${t}" WHERE "tenantId" = $1`, TA);
  }
  // ── M1 ──
  {
    const e = await emp();
    let n = 0;
    const call = async (name: string, args: Any) => {
      const r: Response = await D.MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${K.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: { ...args, intent: `qcINTENT${tag} ${name}` } } }) }));
      return J(await r.text());
    };
    await call("hr_leaves_create", { employeeId: e, policyId: polS, fromDate: addDay(today, 9), toDate: addDay(today, 9) });
    await call("hr_shifts_list", {});
    const log = (await P.mcpCallLog.findMany({ where: { tenantId: TA, tool: { in: ["hr_leaves_create", "hr_shifts_list"] } } })) as Any[];
    const of = (t: string) => log.find((x) => x.tool === t)?.intent as string | null;
    ck("M1", { hidden: !!log.length && !String(of("hr_leaves_create")).includes("qcINTENT"), plain: String(of("hr_shifts_list")).includes("qcINTENT") }, JSON.stringify(log.map((x) => [x.tool, x.intent])));
  }
  // ── D1 ──
  {
    const e = await emp();
    const p = await tool(U.owner, "hr_employees_offboard", { employeeId: e, reasonCode: "RESIGNED" });
    const r = await confirm(U.owner, p.proposalId, {});
    const kind = (await prop(p.proposalId))?.kind as string;
    const rules = { "chat.send": { enabled: true, limitSatang: null }, "money.limit": { enabled: true, limitSatang: null }, "pii.export": { enabled: true, limitSatang: null } };
    const ui = rd("src/components/app-shell/AiChat.tsx");
    ck("D1", { second: !r.ok && r.needsSecondConfirm === true && r.note === "ต้องยืนยันอีกครั้งเพื่อดำเนินการ", label: BR.hrOpKindLabel(kind) === "สิ้นสุดการจ้าง" && BR.hrOpKindLabel("void_sale") === null, why: !/ลบ\/ยกเลิกถาวร/.test(KC.whyApproval(kind, {}, rules)) && /2 ชั้น/.test(KC.whyApproval(kind, {}, rules)), other: /ลบ\/ยกเลิกถาวร/.test(KC.whyApproval("void_sale", {}, rules)), web: /p\.neutralConfirm\s*\?\s*"ยืนยันอีกครั้งเพื่อดำเนินการ"/.test(ui) && ui.includes("ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร") }, JSON.stringify([r, kind, KC.whyApproval(kind, {}, rules), KC.whyApproval("void_sale", {}, rules)]));
  }
}

let crashed = "";
try { statics(); await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
for (const t of D.fx.tenants) for (const x of ["AiTrainingSample", "AiLesson", "AiMemory"]) await D.fx.rawRows(`DELETE FROM "${x}" WHERE "tenantId" = $1`, t).catch(() => null);
const left = await D.close();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
