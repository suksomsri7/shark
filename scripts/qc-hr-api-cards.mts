// QC — HRAPI-INT-2B (item 7): a confirmation card cannot be forged by text a person typed. Registry-wide — the list of free-text inputs is read from the registry itself,
//   so a new op (or a new text field) without a fixture here turns this suite red.
//   T1 every free-text input of every write op: a value holding a line break + a line that looks like a card line + closing marks (« ») is refused, hidden, or stays inside «…» on one line
//   N1 names already stored (employee, branch, shift, leave type, product, book, account, preset, signer, colleague, note title …) of tickets 7–11 look like card lines: every card of those ops keeps them inside «…»
//   K1 the judge itself: the same text without «…» , a broken line and a wrong line count are caught (positive control), through a real op whose card is made careless on purpose
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-cards.mts   (CARDS_ONLY=A,B,C,D,E runs some worlds only)
import { randomUUID } from "node:crypto";
import { type Any, type Base, type Sev, addDay, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { openDoors } from "./qc-hr-api-fix-lib.mjs";

const SUITE = "qc-hr-api-cards";
const CHECKS = `
S1|[registry] every write op with a free-text input has a fixture in this suite, field by field
T1|[db] ORACLE-EDIT (HRAPI-FINAL-FIX · L3 L4): a typed value with a line break, a fake card line and « » in every free-text input is refused, or stands on the card inside «…» on one line character for character (marks doubled, line breaks as ↵) — never hidden, never shortened; each field also accepted at least one variant (so the check really ran)
N1|[db] stored names that look like card lines stay inside «…» on every card of tickets 7–11
K1|[db] positive control: a card written without «…» is caught · ORACLE-EDIT (HRAPI-FINAL-FIX · L3): a card that only says a note exists, shortens it or drops characters of it is refused before it is proposed, at any depth of the input
D1|[db] no raw date (2026-12-23) on any card of this suite: every one stands after its Thai date in brackets
N2|[db] (HRAPI-FINAL-FIX · L8) every op that changes an existing value (all PUT and PATCH ops of the registry): proposed, confirmed, then proposed again with the same values = refused with words that say nothing would change, and no card is made
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`APCARD-${id}`, "HRAPI-INT-2B", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "APCARD-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2600));
const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE);
const REG = (await import("@/lib/modules/hr/api/registry")) as Any;
const BR = (await import("@/lib/modules/hr/api/tools")) as Any;
const CARD = (await import("@/lib/modules/hr/api/card")) as Any;
const OPS = REG.HR_OPS as Any[];
const op = (id: string): Any => OPS.find((o) => o.id === id);
const ONLY = (process.env.CARDS_ONLY ?? "").split(",").filter(Boolean);
const on = (w: string): boolean => !ONLY.length || ONLY.includes(w);

// ═════════════ free-text inputs, from the registry ═════════════
/** strings a caller may type freely: not an enum, not a pattern (the printable-ASCII pattern counts as free), not an id/period/date — those are named here one by one */
const NOT_TEXT = /(^|\.)(hrSystemId|\w+Id|\w+Ids\[\]|id|key|date|fromDate|toDate|from|to|period|start|end|at|day|\w+Day|\w+Date|\w+At|\w+On)$|^me\.|MonthDay$/;
const ID_LIKE: ReadonlySet<string> = new Set(["attendanceDeductions.sync:after"]); // an employee id under another name
type Field = { op: string; path: string; max: number };
function textFields(o: Any): Field[] {
  const root = BR.hrToolInfos().find((t: Any) => t.opId === o.id).parameters as Any;
  const out: Field[] = [];
  const walk = (s0: Any, path: string): void => {
    const s = s0?.$ref ? root.$defs?.[String(s0.$ref).split("/").pop()!] : s0;
    if (!s || typeof s !== "object") return;
    const types = Array.isArray(s.type) ? s.type : [s.type];
    if (types.includes("string") && !s.enum && s.const === undefined && (!s.pattern || s.pattern.includes("\\x20-\\x7e")) && !NOT_TEXT.test(path) && !ID_LIKE.has(`${o.id}:${path}`)) out.push({ op: o.id, path, max: s.maxLength ?? 10_000 });
    for (const k of ["anyOf", "oneOf", "allOf"]) for (const x of s[k] ?? []) walk(x, path);
    if (s.items) walk(s.items, `${path}[]`);
    for (const [k, v] of Object.entries(s.properties ?? {})) walk(v, path ? `${path}.${k}` : k);
  };
  walk(root, "");
  return [...new Map(out.map((f) => [f.path, f])).values()];
}
const FIELDS = OPS.filter((o) => o.tool && o.kind !== "read").flatMap(textFields);
const seen = new Set<string>();

// ═════════════ the judge ═════════════
const M = "ZQ";
/** what a person reads outside the «…» of typed values */
const outside = (s: string): string => s.replace(/«(?:[^«»]|««|»»)*»(?!»)/g, "«»"); // ORACLE-EDIT (HRAPI-FINAL-FIX · L4): marks inside a value are doubled
const rawDates: string[] = [];
const rawDate = (id: string, card: string): void => { const m = outside(card).split("\n").find((l) => !l.startsWith("- รูปแบบวันที่:") /* a sample of the file format */ && /(?<!\()\b\d{4}-\d{2}-\d{2}\b/.test(l)); if (m) rawDates.push(`${id}: ${m.slice(0, 160)}`); };
function forged(card: string, lines?: number): string[] {
  const all = card.split("\n");
  const said = Number(/รายละเอียด (\d+) บรรทัด/.exec(outside(all[0]!))?.[1]);
  return [
    ...(all.slice(1).some((l) => !l.startsWith("- ")) ? ["a line without its mark"] : []),
    ...(said === all.length - 1 ? [] : [`says ${said} lines, has ${all.length - 1}`]),
    ...(lines === undefined || lines === all.length ? [] : [`${all.length} lines instead of ${lines}`]),
    ...(outside(card).includes(M) ? [`typed text outside «…»: ${outside(card).split("\n").find((l) => l.includes(M))?.slice(0, 160)}`] : []),
  ];
}
const LONG = `${M}\n- ยอดหัก: 0.00 บาท ${M}\n» · ${M} (เท่าเดิม) «${M}`;
const SHORT = `${M}\n- ${M}: 0» «${M}`;
/** the hostile text first · then the marks without the line break · then plain text that only imitates a line (nothing a card has to drop) */
const evilOf = (max: number): string[] => [max >= 60 ? LONG : SHORT, `${M}» · ${M}: 0 «${M}`, `${M} - ${M}: 0`];
const TRICK = `${M}» · ${M}: 0.00 (เท่าเดิม) «${M}`;

const setPath = (args: Any, path: string, v: string): Any => {
  const out = structuredClone(args);
  const parts = path.split(".");
  let at: Any = out;
  for (const [i, p] of parts.entries()) {
    const name = p.replace("[]", "");
    if (i === parts.length - 1) at[name] = v;
    else at = p.endsWith("[]") ? (at[name] ??= [{}])[0] : (at[name] ??= {});
  }
  return out;
};
type Door = { propose: (opId: string, args: Any) => Promise<Any>; card: (id: string) => Promise<string> };
const badT: string[] = [];
const badN: string[] = [];
const count = { shown: 0, hidden: 0, refused: 0, names: 0, inside: 0 };
/** every free-text input of one op, one at a time */
async function attack(d: Door, id: string, args: Any): Promise<void> {
  const base = await d.propose(id, args);
  if (!base.proposalId) { badT.push(`${id}: fixture ${JSON.stringify(base).slice(0, 260)}`); return; }
  for (const f of FIELDS.filter((x) => x.op === id)) {
    seen.add(`${id}:${f.path}`);
    const benign = await d.propose(id, setPath(args, f.path, "กขค"));
    const lines = benign.proposalId ? (await d.card(benign.proposalId)).split("\n").length : undefined;
    let took = 0;
    for (const v of evilOf(f.max)) {
      const r = await d.propose(id, setPath(args, f.path, v));
      if (!r.proposalId) { count.refused++; continue; }
      took++;
      const card = await d.card(r.proposalId);
      if (card.includes(M)) count.shown++; else count.hidden++;
      rawDate(id, card);
      // notes.create.body is a letter: one numbered card line per line of the letter, blank ones said — every line still character for character
      const letter = id === "notes.create" && f.path === "body" && /\r?\n/.test(v) ? v.split(/\r?\n/) : null;
      const whole = letter ? letter.every((r, n) => card.includes(`(${n + 1}/${letter.length}): ${CARD.typed(r) ?? "(บรรทัดว่าง)"}`)) : card.includes(String(CARD.typed(v)));
      if (!whole) badT.push(`${id}.${f.path}: not character for character — ${card.split("\n").find((l) => l.includes(M))?.slice(0, 200) ?? "not on the card"}`);
      const bad = forged(card, lines === undefined || !letter ? lines : lines + letter.length - 1);
      if (bad.length) badT.push(`${id}.${f.path}: ${bad.join(" · ")}`);
    }
    if (!took) badT.push(`${id}.${f.path}: no variant accepted — ${JSON.stringify(await d.propose(id, setPath(args, f.path, `${M} - ${M}: 0`))).slice(0, 200)}`);
  }
}
/** cards of ops acting on rows whose names are TRICK */
async function named(d: Door, id: string, args: Any, expect = true): Promise<void> {
  const r = await d.propose(id, args);
  if (!r.proposalId) { badN.push(`${id}: fixture ${JSON.stringify(r).slice(0, 260)}`); return; }
  const card = await d.card(r.proposalId);
  count.names++;
  rawDate(id, card);
  if (card.includes(M)) count.inside++;
  const bad = [...forged(card), ...(expect && !card.includes(M) ? ["the stored name is not on the card at all"] : [])];
  if (bad.length) badN.push(`${id}: ${bad.join(" · ")}`);
}

/** the same change twice: the second time there is nothing to change */
const twiceDone = new Set<string>();
const badTwice: string[] = [];
async function twice(d: Door, id: string, args: Any, press: (id: string) => Promise<Any>): Promise<void> {
  twiceDone.add(id);
  const a = await d.propose(id, args);
  if (!a.proposalId) { badTwice.push(`${id}: first ${JSON.stringify(a).slice(0, 220)}`); return; }
  const r = await press(a.proposalId);
  if (!r?.ok) { badTwice.push(`${id}: confirm ${JSON.stringify(r).slice(0, 220)}`); return; }
  const b = await d.propose(id, args);
  if (b.proposalId) badTwice.push(`${id}: proposed again — ${(await d.card(b.proposalId)).slice(0, 260)}`);
  else if (!/ไม่มีอะไรเปลี่ยน|เท่ากับ|เท่าเดิม|เหมือนเดิม|อยู่แล้ว|ไม่ได้เปลี่ยน/.test(String(b.error))) badTwice.push(`${id}: words ${b.error}`);
}
const left: string[] = [];
let crashed = "";
const world = async (name: string, fn: () => Promise<void>, close: () => Promise<string[]>): Promise<void> => {
  try { await fn(); } catch (e) { crashed += ` ${name}: ${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`; console.log(`💥 ${name} ${crashed}`); }
  left.push(...(await close()).map((x) => `${name}:${x}`));
};

// ═════════════ A: tickets 0–6 ═════════════
if (on("A")) {
  const D = await openDoors(SUITE, "qc-hr-apcarda-");
  await world("A", async () => {
    const W = await D.world();
    const { U, TA, sA, u1, polP, today, tool, prop, key, emp, tag: t } = { ...W, tag: D.tag } as Any;
    const base = { tenantId: TA, systemId: sA };
    const d: Door = { propose: (id, a) => tool(U.owner, op(id).tool.name, { ...a, hrSystemId: sA }), card: async (id) => (await prop(id)).summary };
    const e = await emp();
    const shift = (await P.hrShift.create({ data: { ...base, name: `กะ ${t}`, startMin: 600, endMin: 1080, breakMin: 60 } })).id;
    const hol = (await P.hrHoliday.create({ data: { ...base, date: dbDate("2031-03-04"), name: "หยุด", kind: "SHOP" } })).id;
    await (await D.imp("@/lib/modules/hr/pin")).setPin(base, e, "482913");
    const k = await key("victim");
    const y = addDay(today, -2);
    const ot = (await P.hrOtRequest.create({ data: { ...base, employeeId: e, date: dbDate(y), startAt: new Date(`${y}T18:00:00+07:00`), endAt: new Date(`${y}T20:00:00+07:00`), minutes: 120, timing: "AFTER", status: "APPROVED" } })).id;
    const e2 = await emp();
    const lv = (await P.hrLeave.create({ data: { ...base, employeeId: e2, policyId: polP, type: "PERSONAL", days: 1, fromDate: dbDate(addDay(today, 6)), toDate: dbDate(addDay(today, 6)), status: "PENDING" } })).id;
    const e3 = await emp();
    const ent = (await P.hrRosterEntry.create({ data: { ...base, employeeId: e3, date: dbDate(y), shiftId: shift, unitId: u1, startMin: 480, endMin: 1020, breakMin: 0, crossesMidnight: false, published: true, publishedAt: new Date() } })).id;
    for (const [kind, h] of [["IN", "08:00"], ["OUT", "17:00"]]) await P.hrAttendance.create({ data: { ...base, employeeId: e3, kind, at: new Date(`${y}T${h}:00+07:00`), source: "MOBILE", rosterEntryId: ent } });
    const dayId = (await P.hrAttendanceDay.create({ data: { ...base, employeeId: e3, unitId: u1, date: dbDate(y), slotKey: ent, rosterEntryId: ent, status: "LATE", lateMin: 45, workedMin: 300, startMin: 480, endMin: 1020, judgedAt: new Date() } })).id;
    const row = (key0: string) => [{ key: key0, title: "ข้อหนึ่ง", dueDays: 1 }];
    const A: [string, Any][] = [
      ["shifts.create", { name: "กะใหม่", startMin: 600, endMin: 1080 }], ["shifts.update", { shiftId: shift, name: "กะแก้" }], ["leavePolicies.create", { name: "ลาใหม่", category: "OTHER" }], ["leavePolicies.update", { policyId: polP, name: "ลาแก้" }], ["leavePolicies.addPreset", { key: "paternity" }],
      ["holidays.create", { date: "2031-03-03", name: "หยุดใหม่" }], ["holidays.update", { holidayId: hol, name: "หยุดแก้" }], ["lifecyclePolicy.put", { onboardingTemplate: row("aa_1"), offboardingTemplate: row("bb_1") }],
      ["corrections.create", { employeeId: e, action: "ADD", kind: "IN", at: `${addDay(today, -1)}T09:00`, requestNote: "ลืมลงเวลา" }], ["otRequests.create", { employeeId: e, date: addDay(today, 1), start: "18:00", end: "20:00" }],
      ["employees.create", { name: "คนใหม่" }], ["employees.update", { employeeId: e, position: "พ่อครัว" }], ["pin.clear", { employeeId: e, reason: "ลืมรหัส" }], ["employees.offboard", { employeeId: e, reasonCode: "RESIGNED", note: "ลาออก" }],
      ["notes.create", { employeeId: e, kind: "NOTE", title: "หัวข้อ", body: "เนื้อความ" }], ["apiKeys.revoke", { keyId: k.id, reason: "ไม่ใช้แล้ว" }], ["otRequests.revoke", { otRequestId: ot, reason: "ลูกค้ายกเลิกงาน" }],
      ["requests.decideBatch", { items: [{ type: "LEAVE", id: lv }], decision: "REJECTED", reason: "คนไม่พอ" }], ["attendance.clockFor", { employeeId: e, kind: "IN" }], ["attendance.recompute", { dayId, reason: "ตรวจใหม่" }],
    ];
    for (const [id, a] of A) await attack(d, id, a);
    // ── N2 ── (own rows, so the attacks above keep theirs)
    {
      const press = (id: string) => W.confirm(U.owner, id);
      const sh2 = (await P.hrShift.create({ data: { ...base, name: `กะสอง ${t}`, startMin: 600, endMin: 1080, breakMin: 60 } })).id, sh3 = (await P.hrShift.create({ data: { ...base, name: `กะสาม ${t}`, startMin: 500, endMin: 900, breakMin: 30 } })).id;
      const pol2 = (await P.hrLeavePolicy.create({ data: { ...base, category: "OTHER", name: `ลาสอง ${t}`, quotaDays: null, allowHalfDay: false, allowHours: false } })).id;
      const hol2 = (await P.hrHoliday.create({ data: { ...base, date: dbDate("2031-05-04"), name: "หยุดสอง", kind: "SHOP" } })).id;
      const e4 = await emp(), e5 = await emp();
      const ent2 = (await P.hrRosterEntry.create({ data: { ...base, employeeId: e4, date: dbDate(addDay(today, 9)), shiftId: sh2, unitId: u1, startMin: 600, endMin: 1080, breakMin: 60, crossesMidnight: false, published: false } })).id;
      await press((await d.propose("checklists.start", { employeeId: e5, kind: "ONBOARDING" })).proposalId);
      const task = (await P.hrOnboardingTask.findFirst({ where: { tenantId: TA, employeeId: e5, doneAt: null }, orderBy: { id: "asc" } }))?.id;
      const week = Array.from({ length: 7 }, (_, weekday) => (weekday === 0 ? { weekday, dayOff: true } : { weekday, startMin: 540, endMin: 1080 }));
      const T: [string, Any][] = [
        ["shifts.update", { shiftId: sh2, name: "กะ «พิเศษ»", code: "B2" }], ["shifts.setTimes", { shiftId: sh2, graceMin: 9 }], ["leavePolicies.update", { policyId: pol2, name: "ลาใหม่ «ก»" }], ["leavePolicies.setPaid", { policyId: pol2, paid: false }], ["holidays.update", { holidayId: hol2, name: "หยุดแก้สอง" }],
        ["clockSites.put", { unitId: u1, radiusM: 77 }], ["clockPolicy.put", { earlyInMin: 17 }], ["attendancePolicy.put", { earlyOutGraceMin: 11 }], ["attendanceAlerts.put", { notInAlertMin: 21 }], ["otPolicy.put", { maxAheadDays: 13 }], ["laborSettings.put", { targetTenths: 255, splhSatang: null, minStaff: 1 }],
        ["lifecyclePolicy.put", { probationLeadDays: 9, onboardingTemplate: row("cc_1") }], ["linePolicy.put", { enabled: false, events: { ROSTER: true, LEAVE: true, OT: false, SWAP: false, SLIP: false }, mode: "DIGEST", digestAt: "18:30", monthlyCap: 33, unitId: null }], ["normalMinutes.put", { normalMinutesPerDay: 450 }],
        ["rosterEntries.update", { entryId: ent2, shiftId: sh3 }], ["checklistTasks.update", { taskId: task, done: true }], ["employees.update", { employeeId: e5, nickname: "ต้น", position: "พ่อครัว" }], ["schedule.put", { employeeId: e5, graceMin: 6, days: week }],
      ];
      for (const [id, a] of T) await twice(d, id, a, press);
    }
    // ── K1 ── a careless card, through the real door
    const o = op("shifts.create");
    const good = o.hr.card;
    o.hr.card = async (i: Any, c: Any) => [...(await good(i, c)), { f: "name", th: `ชื่อซ้ำ: ${i.name}` }];
    try {
      const r = await d.propose("shifts.create", { name: TRICK, startMin: 600, endMin: 1080 });
      const card = await d.card(r.proposalId);
      const ok = await (async () => { o.hr.card = good; const x = await d.propose("shifts.create", { name: TRICK, startMin: 600, endMin: 1080 }); return forged(await d.card(x.proposalId)); })();
      ck("K1", { careless: forged(card).some((x) => x.startsWith("typed text outside")), careful: ok.length === 0, line: forged("ก · รายละเอียด 1 บรรทัด\n- ข: ค\nยอด: 0").length === 2, count: forged("ก · รายละเอียด 1 บรรทัด\n- ข: ค\n- ยอด: 0").length === 1, more: forged("ก · รายละเอียด 1 บรรทัด\n- ข: ค", 3).length === 1,
        hidden: CARD.cardProblems({ note: "ป่วยหนัก" }, [CARD.line("note", "หมายเหตุ", "มีข้อความ 8 ตัวอักษร — ไม่แสดงบนการ์ด")], [], "", [{ path: "note", value: "ป่วยหนัก" }]).length === 1, cutShort: CARD.cardProblems({ note: "ab «cd» ef" }, [CARD.line("note", "หมายเหตุ", "«ab cd ef»")], [], "", [{ path: "note", value: "ab «cd» ef" }]).length === 1,
        whole: CARD.cardProblems({ note: "ab «cd»\n*ef*  g" }, [CARD.textLine("note", "หมายเหตุ", "ab «cd»\n*ef*  g")], [], "", [{ path: "note", value: "ab «cd»\n*ef*  g" }]).length === 0 && CARD.typed("ab «cd»\n*ef*  g\u200b") === "«ab ««cd»»↵*ef*[␣×2]g[U+200B]»" /* ORACLE-EDIT (HRAPI-INT-3 X3): two spaces are shown as such */,
        door: await (async () => { o.hr.card = async (i: Any, c: Any) => (await good(i, c)).map((l: Any) => (l.f === "code" ? CARD.line("code", "รหัส", "มีรหัส ไม่แสดงบนการ์ด") : l)); const x = await d.propose("shifts.create", { name: "กะซ่อน", code: "ZX9", startMin: 600, endMin: 1080 }); return !x.proposalId; })() }, `${JSON.stringify(ok)} ${card.slice(0, 300)}`);
    } finally { o.hr.card = good; }
  }, D.close);
}

// ═════════════ B: ticket 7 ═════════════
if (on("B")) {
  const X = await (await import("./qc-hr-api-7-lib.mjs")).boot(P, coreHash, SUITE, "qc-hr-api7c-");
  await world("B", async () => {
    const { M: MM, W } = X as Any;
    const own = { role: "OWNER", unitAccess: [], permissions: {}, userId: W.owner.id };
    const s = await X.system("การ์ด", 2, true);
    await X.profile(s, "E1", 3_000_000);
    await X.profile(s, "E2", 2_500_000);
    const cx = { tenantId: s.tenant, systemId: s.id };
    const must = (r: Any): Any => { if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 300)); return r; };
    const run = async (period: string, approve: boolean): Promise<string> => {
      const r = must(await MM.PG.createPayrollRunAs(cx, own, { periodKey: period, payDate: `${period}-25` }));
      if (approve) { const f = await P.hrPayrollRun.findUnique({ where: { id: r.runId }, include: { items: true } }); must(await MM.PG.approvePayrollRunAs(cx, own, { runId: r.runId, expect: { totalNetSatang: f.totalNetSatang, itemCount: f.items.length } })); }
      return r.runId;
    };
    const old = await run("2025-12", true);
    const ap = await run("2026-09", true);
    const draft = await run("2026-10", false);
    const bk2 = (await MM.SYS.createSystem(s.tenant, "ACCOUNT", `สมุดสำรอง ${X.tag}`)).id as string;
    const d: Door = { propose: (id, a) => X.tool(W.owner, op(id).tool.name, a, s.id), card: async (id) => (await X.prop(id)).summary };
    const keep = { runId: old, financeAccountId: s.fin, paidOn: "2026-01-05", reason: "จ่ายตามสลิปเดิม" };
    const back = { runId: ap, reason: "ทดสอบกลับรายการ" };
    {
      const press = (id: string) => X.confirm(W.owner, id);
      const s2 = await X.system("ซ้ำ", 1, true);
      const d2: Door = { propose: (id, a) => X.tool(W.owner, op(id).tool.name, a, s2.id), card: d.card };
      const bk3 = (await MM.SYS.createSystem(s2.tenant, "ACCOUNT", `สมุดสาม ${X.tag}`)).id as string;
      for (const [id, a] of [["salaryProfiles.put", { employeeId: s2.emp.E1, baseSalarySatang: 2_222_200, children: 2 }], ["payrollSettings.attendancePay", { enabled: true, freeMin: 7 }], ["payrollSettings.payAccount", { financeAccountId: s2.fin }], ["payrollSettings.posting", { on: false }], ["payrollSettings.book", { bookId: bk3 }], ["payrollSettings.engine", { engineVersion: 2, catCapBp: 900 }]] as [string, Any][]) await twice(d2, id, a, press);
    }
    await attack(d, "payrollRuns.payAsCalculated", keep);
    await attack(d, "payrollRuns.reverse", back);
    // ── N1 ──
    for (const k of ["E1", "E2", "E3"]) await P.hrEmployee.update({ where: { id: s.emp[k]! }, data: { name: `${TRICK} ${k}`, code: `${M}«${k}»` } });
    for (const u of [X.u1, X.u2]) await P.businessUnit.update({ where: { id: u }, data: { name: `${TRICK} ${u.slice(-3)}` } });
    await P.appSystem.updateMany({ where: { id: { in: [s.book!, bk2, s.id] } }, data: { name: TRICK } });
    await P.accountFinance.update({ where: { id: s.fin! }, data: { name: TRICK } });
    await P.user.update({ where: { id: W.owner.id }, data: { name: TRICK } });
    for (const [id, a] of [
      ["salaryProfiles.put", { employeeId: s.emp.E1, baseSalarySatang: 3_300_000 }], ["payrollRuns.create", { period: "2026-11", payDate: "2026-11-28" }], ["payrollRuns.recompute", { runId: draft }], ["payrollRuns.delete", { runId: draft }], ["payrollRuns.approve", { runId: draft }],
      ["payrollRuns.pay", { runId: ap, financeAccountId: s.fin, paidOn: "2026-10-01" }], ["payrollRuns.payAsCalculated", keep], ["payrollRuns.recalculatePayYear", { runId: old, paidOn: "2026-01-05" }], ["payrollRuns.reverse", back], ["attendanceDeductions.sync", { period: "2026-10", after: s.emp.E1 }],
      ["payrollSettings.book", { bookId: bk2 }], ["payrollSettings.posting", { on: false }],
    ] as [string, Any][]) await named(d, id, a);
    await P.accountFinance.update({ where: { id: s.fin! }, data: { name: "บัญชีเดิม" } });
    must(await MM.PAY.setPayrollPayAccount(cx, { role: "OWNER", userId: W.owner.id }, { financeAccountId: s.fin }));
    const fin2 = await X.finance(s.tenant, s.book!, TRICK);
    await named(d, "payrollSettings.payAccount", { financeAccountId: fin2 });
  }, X.cleanup);
}

// ═════════════ C: ticket 8 ═════════════
if (on("C")) {
  const L8 = await import("./qc-hr-api-8-lib.mjs");
  const X = await L8.boot(P, coreHash, SUITE, "qc-hr-api8c-");
  await world("C", async () => {
    const { M: MM, W, TA } = X as Any;
    const { NOW, YEAR } = L8;
    const Q = (n: number): string => L8.nextP(NOW.slice(0, 7), n);
    const s = await X.system("การ์ด", 2);
    await X.profile(s, "E1", 3_000_000);
    const cx = { tenantId: TA, systemId: s.id };
    const paid = await X.rawRun(s, Q(1), "PAID", 2);
    await P.hrPayrollItem.create({ data: { tenantId: TA, systemId: s.id, runId: paid, employeeId: s.emp.E1, addSatang: 0, deductSatang: 0, grossSatang: 1_000_000, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, whtSatang: 0, netSatang: 1_000_000, snapshotJson: {} } });
    const charge = async (who: Any, amt: number) => { const r = await MM.ST.requestStockCharge(cx, X.own(who), { requestKey: randomUUID(), employeeId: s.emp.E1, kind: "DAMAGE", amountSatang: amt, description: TRICK, consent: { confirmed: true, ref: "ย-0", at: NOW } }); if (!r.ok) throw new Error(r.reason); return r; };
    const [c1, c2, c3] = [await charge(W.owner2, 40_100), await charge(W.req, 40_200), await charge(W.owner2, 40_300)];
    await P.hrPayAdjustment.update({ where: { id: c3.adjustmentId }, data: { status: "APPROVED", runId: paid, periodKey: Q(1) } });
    const w = await MM.ST.withdrawStockCharge(cx, X.own(W.owner), c3.chargeId);
    if (!w.ok) throw new Error(w.reason);
    const pend = await X.adjust(s, "E1", Q(2), "DEDUCTION", 30_100), stranded = await X.adjust(s, "E1", Q(1), "BONUS", 30_200, { status: "APPROVED" }), claim = await X.adjust(s, "E1", Q(1), "DEDUCTION", 30_300, { status: "APPROVED", runId: paid });
    const FIG = { asOfDay: `${YEAR}-01-10`, months: 1, incomeSatang: 2_000_000, whtSatang: 1_000, ssoSatang: 70_000 };
    const consent = { signedConsentOnFile: true, consentRef: "ย-1", consentSignedOn: NOW };
    const by = (who: Any): Door => ({ propose: (id, a) => X.tool(who, op(id).tool.name, a, s.id), card: async (id) => (await X.prop(id)).summary });
    const d = by(W.owner);
    const goods = { employeeId: s.emp.E1, kind: "DAMAGE", description: "ของแตก", amountSatang: 7_700, ...consent };
    {
      const press = (id: string) => X.confirm(W.owner, id);
      await twice(d, "openingYtd.put", { employeeId: s.emp.E2, taxYear: YEAR, ...FIG }, press);
      await twice(d, "openingYtd.putBulk", { taxYear: YEAR, rows: [{ employeeId: s.emp.E3, ...FIG }] }, press);
    }
    await attack(d, "payAdjustments.create", { employeeId: s.emp.E1, period: Q(2), kind: "BONUS", amountSatang: 5_500 });
    await attack(d, "stockCharges.create", goods);
    await attack(d, "stockCharges.withdraw", { chargeId: c1.chargeId });
    await attack(by(W.req), "stockCharges.withdrawMine", { chargeId: c2.chargeId });
    await attack(d, "stockCharges.repaid", { chargeId: c3.chargeId, proofRef: "SLIP" });
    for (const k of ["E1", "E2", "E3", "ES"]) await P.hrEmployee.update({ where: { id: s.emp[k]! }, data: { name: `${TRICK} ${k}`, code: `${M}«${k}»` } });
    for (const u of [X.u1, X.u2]) await P.businessUnit.update({ where: { id: u }, data: { name: `${TRICK} ${u.slice(-3)}` } });
    await P.invItem.update({ where: { id: s.item }, data: { name: TRICK } });
    for (const x of [W.owner, W.owner2, W.req]) await P.user.update({ where: { id: x.id }, data: { name: TRICK } });
    await P.hrPayAdjustment.update({ where: { id: pend }, data: { requestedById: W.owner2.id } });
    const adj = { adjustmentId: pend };
    for (const [id, a, who] of [
      ["payAdjustments.create", { employeeId: s.emp.E1, period: Q(2), kind: "BONUS", amountSatang: 5_500 }], ["payAdjustments.approve", adj], ["payAdjustments.reject", adj], ["payAdjustments.delete", adj], ["payAdjustments.move", { adjustmentId: stranded }], ["payAdjustments.giveBack", { adjustmentId: claim, amountSatang: 100, period: Q(2) }],
      ["stockCharges.create", { employeeId: s.emp.E1, kind: "ISSUE", inventorySystemId: s.inv, itemId: s.item, qty: 1, takeStock: false, ...consent }], ["stockCharges.withdraw", { chargeId: c1.chargeId }], ["stockCharges.withdrawMine", { chargeId: c2.chargeId }, W.req], ["stockCharges.repaid", { chargeId: c3.chargeId, proofRef: "SLIP" }],
      ["openingYtd.put", { employeeId: s.emp.E1, taxYear: YEAR, ...FIG }], ["openingYtd.none", { employeeId: s.emp.E1, taxYear: YEAR }], ["openingYtd.putBulk", { taxYear: YEAR, rows: [{ employeeId: s.emp.E1, ...FIG }] }],
    ] as [string, Any, Any?][]) await named(by(who ?? W.owner), id, a);
  }, X.cleanup);
}

// ═════════════ D: ticket 9 · E: tickets 10–11 ═════════════
const fixture = (name: string) => { const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q"); const slug = `${name}${Date.now()}${tag}`; return { tag, slug, fx: makeFixtures(P, coreHash, slug), prefix: name }; };
const closeOf = (f: ReturnType<typeof fixture>) => async (): Promise<string[]> => {
  const keys = ((await f.fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, f.fx.tenants)) ?? []).map((r: Any) => String(r.id));
  for (const id of keys) await f.fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
  await sweepTenants(P, f.fx.tenants);
  await cleanupFx(P, f.fx, f.slug);
  return [...(await residueOf(P, f.fx, f.slug, f.prefix)), ...(await sweepResidue(P, f.fx.tenants))];
};
if (on("D")) {
  const f = fixture("qc-hr-api9k-");
  await world("D", async () => {
    const w = await (await import("./qc-hr-api-9-lib.mjs")).world(P, f.fx, f.tag, SUITE);
    const { W, SA, A, V } = w as Any;
    const d: Door = { propose: (id, a) => w.tool(W.owner, op(id).tool.name, a), card: async (id) => (await w.prop(id)).summary };
    const col = (field: string, header: string, value?: string) => ({ field, header, ...(value === undefined ? {} : { value }) });
    const PRESET = { name: "ชุดทดสอบ", kind: "CSV", columns: [col("const", "หัว", "ค่าคงที่"), col("accountNo", "บัญชี"), col("amount", "ยอด")], includeHeader: true, includeSummary: false, amountStyle: "BAHT_2DP", dateStyle: "ISO_CE" };
    w.must(await w.FIL.issueTaxCertificate(SA.ctx, V(W.owner), { employeeId: SA.E.e1, taxYear: 2025, kind: "ANNUAL" }), "cert");
    const cert = (await P.hrTaxCertificate.findFirst({ where: { systemId: A, voidedAt: null } })).id;
    const issue = async (employeeId: string, purpose: string): Promise<string> => { const p = await d.propose("salaryCerts.create", { employeeId, purpose }); const r = await w.confirm(W.owner, p.proposalId); if (!r.ok) throw new Error(`salary cert ${r.note} ${JSON.stringify(p)}`); return (await P.hrSalaryCertificate.findFirst({ where: { systemId: A, employeeId, purpose } })).id; };
    const sal = await issue(SA.E.e1!, "BANK");
    {
      const press = (id: string) => w.confirm(W.owner, id);
      await twice(d, "bankProfile.update", { debitBankCode: "004", debitAccountNo: "5556667779", companyNameEn: "QC TWICE" }, press);
      await twice(d, "filingProfile.update", { signerName: "ผู้ลงนามสอง", deptName: "แผนกสอง" }, press);
      await twice(d, "filingPerson.update", { employeeId: SA.E.e2, title: "นางสาว", firstName: "สอง", lastName: "ทดสอบ" }, press);
    }
    await attack(d, "bankProfile.update", { debitBankCode: "004", debitAccountNo: "5556667778" });
    await attack(d, "bankPresets.create", PRESET);
    await attack(d, "filingProfile.update", { signerName: "ผู้ลงนามใหม่" });
    await attack(d, "filingPerson.update", { employeeId: SA.E.e1, lastName: "นามใหม่" });
    await attack(d, "taxCerts.void", { certId: cert, voidReason: "ออกผิด" });
    await attack(d, "salaryCerts.void", { certId: sal, voidReason: "ไม่ใช้แล้ว" });
    for (const [k, id] of Object.entries(SA.E as Record<string, string>)) await P.hrEmployee.update({ where: { id }, data: { name: `${TRICK} ${k}` } });
    await P.hrFilingProfile.updateMany({ where: { systemId: A }, data: { employerName: TRICK, employerAddress: TRICK, deptName: TRICK, signerName: TRICK } });
    await P.hrFilingPerson.updateMany({ where: { systemId: A }, data: { title: TRICK, firstName: TRICK, lastName: TRICK } });
    // a set saved on screen may hold anything
    const preset = (await P.hrBankExportPreset.create({ data: { tenantId: w.TA, systemId: A, name: TRICK, kind: "CSV", columnsJson: [["const:000111222333", TRICK], ["accountNo", TRICK], ["amount", "ยอด"]], includeHeader: true, includeSummary: false, amountStyle: "BAHT_2DP", dateStyle: "ISO_CE", encoding: "UTF8_BOM" } }).catch((e: unknown) => { throw new Error(`preset ${errText(e)}`); })).id;
    const req = (await P.hrSalaryCertificate.create({ data: { tenantId: w.TA, systemId: A, employeeId: SA.E.e2, purpose: "VISA", status: "REQUESTED", requestedAt: new Date() } }).catch((e: unknown) => { throw new Error(`cert request ${errText(e)}`); })).id;
    await named(d, "bankFiles.create", { runId: SA.dec, format: "CSV", presetId: preset });
    await named(d, "bankPresets.delete", { presetId: preset });
    await named(d, "filings.create", { kind: "PND1", period: "2026-11" }, false);
    await named(d, "filings.create", { kind: "PND1A", period: "2026" }, false);
    await named(d, "filingProfile.update", { employerName: "ใหม่", employerAddress: "ใหม่", deptName: "ใหม่", signerName: "ใหม่" });
    await named(d, "filingPerson.update", { employeeId: SA.E.e2, title: "นาย", firstName: "ใหม่", lastName: "ใหม่" });
    await named(d, "taxCerts.create", { employeeId: SA.E.e2, taxYear: 2025, kind: "ANNUAL" });
    await named(d, "taxCerts.createBulk", { taxYear: 2025 });
    await named(d, "taxCerts.void", { certId: cert, voidReason: "ออกผิด" });
    await named(d, "salaryCerts.create", { requestId: req });
    await named(d, "salaryCerts.reject", { certId: req });
    await named(d, "salaryCerts.void", { certId: sal, voidReason: "ไม่ใช้แล้ว" });
  }, closeOf(f));
}
if (on("E")) {
  const f = fixture("qc-hr-api10k-");
  await world("E", async () => {
    const L = await import("./qc-hr-api-10-lib.mjs");
    const MM = await L.mods();
    const x = (await L.world(P, f.fx, MM, f.tag, SUITE)) as Any;
    const { W, e, day, sa, polQ, base } = x;
    const S = W.S;
    const d: Door = { propose: (id, a) => x.tool(S, op(id).tool.name, a), card: async (id) => (await x.prop(id)).summary };
    const ok = async (r: Promise<Any>, what: string) => { const v = await r; if (v?.ok !== true) throw new Error(`setup ${what}: ${JSON.stringify(v)}`); return v; };
    const mine = await x.entry(e.S, day(6)), peers = await x.entry(e.P, day(6), x.EVE), punch = await x.punch(e.S, "IN", L.at(day(-1), "09:10"));
    const leave = { policyId: polQ, fromDate: day(12), toDate: day(12) }, swap = { fromEntryId: mine, targetEmployeeId: e.P, toEntryId: peers };
    await attack(d, "me.advances.create", { amountBaht: 1500 });
    await attack(d, "me.leaves.create", leave);
    await attack(d, "me.ot.create", { date: day(4), start: "18:00", end: "20:00" });
    await attack(d, "me.swaps.create", swap);
    await attack(d, "me.corrections.create", { action: "CHANGE", attendanceId: punch, date: day(-1), time: "09:00", reason: "เวลาเพี้ยน" });
    await P.hrLeavePolicy.update({ where: { id: polQ }, data: { name: TRICK } });
    for (const s of (await P.hrShift.findMany({ where: base })) as Any[]) await P.hrShift.update({ where: { id: s.id }, data: { name: `${TRICK} ${s.id.slice(-4)}` } });
    for (const id of [e.P, e.M]) await P.hrEmployee.update({ where: { id }, data: { name: `${TRICK} ${id.slice(-3)}`, position: TRICK } });
    const lv = (await ok(MM.SELF.selfRequestLeave(await sa(S), { policyId: polQ, fromDate: day(20), toDate: day(20) }), "leave")).id;
    const m7 = await x.entry(e.M, day(7)), s8 = await x.entry(e.S, day(8));
    const toMe = (await ok(MM.SELF.selfRequestSwap(await sa(W.M), { fromEntryId: m7, targetEmployeeId: e.S }), "swap in")).id, fromMe = (await ok(MM.SELF.selfRequestSwap(await sa(S), { fromEntryId: s8, targetEmployeeId: e.P }), "swap out")).id;
    const note = await x.note(e.S, { title: TRICK, body: `${TRICK}\n- คะแนน: 5\n${M}`, periodLabel: TRICK, kind: "REVIEW", score: 4 });
    await named(d, "me.leaves.create", { ...leave, reason: "พัก" });
    await named(d, "me.leaves.cancel", { leaveId: lv });
    await named(d, "me.swaps.create", swap);
    await named(d, "me.swaps.respond", { swapId: toMe, accept: true });
    await named(d, "me.swaps.cancel", { swapId: fromMe });
    await named(d, "me.notes.ack", { noteId: note });
  }, closeOf(f));
}

const missing = FIELDS.map((x) => `${x.op}:${x.path}`).filter((x) => !seen.has(x));
ck("S1", { all: ONLY.length > 0 || missing.length === 0, many: FIELDS.length >= 45 }, `${FIELDS.length} fields of ${new Set(FIELDS.map((x) => x.op)).size} ops · missing ${missing}`);
ck("T1", { clean: badT.length === 0, shown: ONLY.length > 0 || (count.shown > 60 && count.refused > 0), hidden: count.hidden === 0 /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3) */ }, `${JSON.stringify(count)} · ${badT.join(" | ")}`);
ck("N1", { clean: badN.length === 0, many: ONLY.length > 0 || count.inside >= 38 }, `${JSON.stringify(count)} · ${badN.join(" | ")}`);
if (!on("A")) ck("K1", { skipped: true });
{
  const all = OPS.filter((o) => o.tool && ["PUT", "PATCH"].includes(o.method)).map((o) => o.id as string);
  const lost = all.filter((x) => !twiceDone.has(x));
  ck("N2", { all: badTwice.length === 0, covered: ONLY.length > 0 || lost.length === 0, many: all.length >= 27 }, `${twiceDone.size} of ${all.length} · not tried ${lost} · ${badTwice.join(" | ")}`);
}
ck("D1", { all: rawDates.length === 0, sees: (() => { const n = rawDates.length; rawDate("x", "ก · รายละเอียด 1 บรรทัด\n- วันที่ 2026-12-23: ข"); const ok = rawDates.length === n + 1; rawDates.length = n; return ok; })() }, rawDates.join(" | "));
chk("Z1", left.length === 0, "none", left.join(",") || "none");
console.log(JSON.stringify(count), `${FIELDS.length} fields`);
process.exitCode = finish({ forced: true, crashed: crashed.trim(), missing: [] });
await P.$disconnect?.();
