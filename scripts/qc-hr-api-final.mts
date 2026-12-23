// QC — HRAPI-FINAL-FIX: HR data must not leave through the tools of other systems, and the last guards of the HR line — found by the independent review of 619765f27 (B1 F1 F2 F6 N1–N8).
//   What an app may see is judged by the DATA in the answer (names, leave ids, kind of leave, pay), never by the names of tools. Real path: DCR → consent → token → /api/v1/mcp.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-final.mts
import { z } from "zod";
import { type Any, type Base, type Sev, addDay, canon, dbDate, errText, failedKeys, makeRegistry, qc4Env, rd } from "./qc-hr-lib.mjs";
import { isErr, J, openDoors } from "./qc-hr-api-fix-lib.mjs";
import { type G, openConnections } from "./qc-hr-api-connect-lib.mjs";
import { CONSENT_PIN, consentPinProblems, moneyConsentProblems, speaksOfPay } from "./hr-api-ratchet.mjs";
import { readdirSync } from "node:fs";

const SUITE = "qc-hr-api-final";
const CHECKS = `
B1|[db] upcoming_schedule: a connection without the time topic (booking only · default choice · made before topics existed · other HR topics) gets no leave: no name, id, kind or date of it, and is told the part is left out · with the topic it gets it · people in the app as before
B2|[db] task boards: the cards the system opens from HR (find a stand-in "… sick leave …" · probation · leaving) and links to a leave or an employee do not reach a connection without the matching topic through any reading tool, nor through what it gets back after proposing · a card a person wrote stays · with the topics, and for people in the app, everything
B3|[db] calendar_agenda: own leave and pay days are not even counted for a connection without the self-service topic · with it they are
B4|[db] accounting: payroll runs, PND 1 and payroll journal lines are closed to a connection without the pay topic although the person sees them · other PND forms still work · with the topic open
X1|[db] (HRAPI-INT-3) pay and leave through other systems' readers: bank statement, cash book, reconciliation, change report (memo, amount, run id), filed PND 1, board card of an HR approval, lead assignment that skips people on leave — closed to a connection without the topic, open with it and in the app; other rows of the same answers stay
C3|[db] every reading tool a connection without HR topics is offered, called for real with data in all these systems: no employee name, leave id or kind of leave in any answer · the same sweep with the time topic does find them (the sweep can see)
A1|[db] approvals_pending and approval_decide hide every HR kind of request (each Hr* table name, those filed today and a future one) from a connection without the topic · another module's request stays
F2|[db] money needs the pay topic: labour cost and sales are not offered with the time topic · overtime and request lists come without amounts and say why · pay reports are refused with the staff topic alone · with the pay topic all of it · the person in the app unchanged
F2T|[pure] every tool that can carry money is in a topic whose consent text (Thai and English) speaks of pay · the texts name what the topics' tools return
F6|[db] hand-written tools: private ones (pattern of one employee, leave balances) are refused in a room with other people, one place decides
N1|[db] kind of leave in a room with other people: leave list, request inbox, month of an employee, day board, work entries and upcoming schedule come without it (and say so) · the yearly leave report is refused · in the own chat everything is there
N2|[db] server log of a secret tool that breaks: kind of error and reference only · of a plain tool: the message
N3|[db] leka_report_problem about a secret tool: no details and no typed request in the case or in the call log · about another tool both are kept
N4|[db] pressing confirm checks the connection a second time (when the room no longer tells): cut = refused and still PENDING, for a registry op and for a hand-written one · alive = runs
N5|[db] approval inbox: a manager of another branch who may see the room but would be refused at confirm is not told "can approve" and reads the numbers masked · the one who can confirm reads them · looking writes nothing
N6|[db] sending back approval_decide on an HR request (known, unknown or by words) stores no shop memory, lesson or training row · on another request it does
N7|[pure] tools per consent topic are pinned: an added or removed tool, or another consent mark, is reported
N8|[db] a caller of an unknown kind is refused by every HR tool and gets no HR data from other tools · an internal job is refused too
L3|[db] (live run) the note of a pay addition is on the card word for word, and what is stored is what the card showed, « » included · an outside caller still gets the name of the work only
L5|[db] (live run) words per kind of caller: an HR key without the right is told which right is missing, not to use an HR key · a person (in the app and through a connected app) is told about their account, never about a key
L6|[db] (live run) consent page: a staff member reads only what an app can really do with their rights · a manager reads the whole topic text · the numbers stay those of tools/list
L9|[db] ending employment: the card and the form both say the person's connected assistant apps are cut
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`APFIN-${id}`, "HRAPI-FINAL-FIX", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "APFIN-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2000));
await qc4Env(SUITE);
const imp = async (p: string) => (await import(p)) as Any;
const REG = await imp("@/lib/modules/hr/api/registry");
const OP = await imp("@/lib/modules/hr/api/op");
const boom = "salary 4567800 connection reset";
const fake = (["secret", "plain"] as const).map((k) => OP.defineHrOp({ summary: "QC only.", test: SUITE, id: `qf.boom.${k}`, method: "GET", path: `/qf/boom/${k}`, kind: "read", action: "hr.employee.read", label: "ทดสอบพัง", tool: { name: `hr_qf_boom_${k}`, skill: "hr_time" }, input: z.object({}).strict(), hr: k === "secret" ? { private: true } : {}, handler: async () => { throw new TypeError(`qf ${k} ${boom}`); } }));
REG.HR_OPS.push(...fake);
const D = await openDoors(SUITE, "qc-hr-apfin-");
const { P, tag, BR } = D;
const [SK, TOOLS, AIA, CON, APR, KSVC, KLINK, SYS, INBOX, TEACH, CALLER, GR] = [await imp("@/lib/ai/skills"), await imp("@/lib/ai/tools"), await imp("@/lib/ai/actor"), await imp("@/lib/modules/hr/api/consent"), await imp("@/lib/modules/approval/service"), await imp("@/lib/modules/kanban/service"), await imp("@/lib/modules/kanban/links"), await imp("@/lib/modules/system/service"), await imp("@/lib/ai/secretary/inbox"), await imp("@/lib/ai/secretary/teach"), await imp("@/lib/modules/hr/api/caller"), await imp("@/lib/oauth/grants")];
const REAL = CONSENT_PIN; // (pinned lists are judged before the fake tools join the topic)
const pinNow = consentPinProblems(CON.HR_CONSENT_MARK, SK.SKILLS);
for (const o of fake) (SK.SKILLS as Any[]).find((x) => x.id === "hr_time").tools.push(o.tool.name);
let C: Awaited<ReturnType<typeof openConnections>> | null = null;

function statics(): void {
  const text = CON.HR_CONSENT_TEXT as Record<string, { th: string; en: string }>;
  const ops = (REG.HR_OPS as Any[]).filter((o) => !o.id.startsWith("qf."));
  const say = (id: string, th: RegExp[], en: RegExp[]) => th.every((r) => r.test(text[id]!.th)) && en.every((r) => r.test(text[id]!.en));
  ck("F2T", {
    all: moneyConsentProblems(ops, text).length === 0, many: ops.filter((o) => o.tool && o.hr.money).length > 5, labor: ops.find((o) => o.id === "labor.get").tool.skill === "hr_payroll" && SK.SKILLS.find((s: Any) => s.id === "hr_payroll").tools.includes("hr_labor_get"),
    timeOnlyMaybe: ops.filter((o) => o.tool?.skill === "hr_time" && o.hr.money === true).length === 0,
    hr: say("hr", [/ยอดขาย/, /ค่าแรงรวม/, /มาสาย/, /ใบลาที่รออนุมัติ/, /ลาป่วย/], [/sales/, /labour cost/, /late/, /sick leave/]), time: say("hr_time", [/ลาป่วย/, /ต้องติ๊กหัวข้อเงินเดือน/], [/sick leave/, /need the payroll topic/]), pay: say("hr_payroll", [/ค่าแรงและยอดขาย/, /เงินเดือน/], [/labour cost and sales/, /Salaries/]), settings: say("hr_settings", [/เป้าค่าแรง/], [/labour cost target/]),
    control: moneyConsentProblems([{ id: "x", tool: { skill: "hr_time" }, hr: { money: true } }], { ...text, hr_time: { th: "กะ เวลา", en: "Shifts" } }).length === 1 && !speaksOfPay(undefined),
  }, moneyConsentProblems(ops, text).join(" | "));
  const more = (SK.SKILLS as Any[]).map((s) => (s.id === "hr" ? { id: "hr", tools: ["hr_x_new", ...s.tools.slice(1)] } : s));
  ck("N7", { same: pinNow.length === 0, change: consentPinProblems(CON.HR_CONSENT_MARK, more).length >= 2, mark: consentPinProblems("hr:consent-2", []).some((x) => x.includes("hr:consent-2")), five: Object.keys(REAL.skills).length === 5 && Object.values(REAL.skills).every((l) => l.length > 10) }, pinNow.join(" | "));
}

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, sA, E, u1, u2, today, tool, confirm, prop, status, key, room, chat, mem, polS, polP } = W;
  C = await openConnections(D, W, "198.51.100.79");
  const { connect, list, call, inside, relabel, grant } = C;
  const boss = await W.mk("fboss", "MANAGER", ["*"], { "hr.payroll.read": true, "kanban.report.view": true });
  const eBoss = await W.emp({ linkedUserId: boss.id });
  const HRS = ["hr", "hr_time", "hr_payroll", "hr_settings"];
  const app = async (w: Any, name: string, args: Any = {}, conversationId?: string) => J(await TOOLS.runTool({ tenantId: TA, actor: AIA.aiMemberActor(TA, w.id, await mem(w)), ...(conversationId ? { conversationId } : {}) }, name, args));

  // ── the shop: other systems that carry HR data ──
  const sys = async (type: string) => (await SYS.createSystem(TA, type, `${type} ${tag}`)).id as string;
  const [sK, sAcc] = [await sys("KANBAN"), await sys("ACCOUNT")];
  for (const t of ["BOOKING"]) await sys(t).catch(() => null);
  const e2 = (await P.hrEmployee.findUnique({ where: { id: E.e2 } })).name as string;
  const e1 = (await P.hrEmployee.findUnique({ where: { id: E.e1 } })).name as string;
  const sickDay = addDay(today, 3);
  const mkLeave = async (employeeId: string, o: Any = {}) => (await P.hrLeave.create({ data: { tenantId: TA, systemId: sA, employeeId, policyId: polS, type: "SICK", days: 1, fromDate: dbDate(sickDay), toDate: dbDate(sickDay), status: "PENDING", ...o } })).id as string;
  const leave = await mkLeave(E.e2);
  const own = await mkLeave(eBoss, { status: "APPROVED" });
  const kctx = { tenantId: TA, systemId: sK, actorUserId: null };
  const board = await KSVC.createBoard({ tenantId: TA, systemId: sK, name: `งานร้าน ${tag}`, visibility: "TENANT" });
  const mkCard = async (title: string, sourceKey: string, links: Any[] = []) => (await KLINK.createCardFromExternal(kctx, { boardId: board.id, title, dueAt: new Date(Date.now() - 86_400_000), assigneeUserIds: [boss.id], sourceType: "AUTOMATION", sourceKey, links })).cardId as string;
  const sick = `หาคนแทน: ${e2} ลาป่วย 1 ม.ค.`, prob = `ครบทดลองงาน: ${e1} · 2 ม.ค.`;
  const cards = { leave: await mkCard(sick, `hrleave:${leave}`, [{ linkType: "HR_LEAVE", linkId: leave, role: "SOURCE" }]), life: await mkCard(prob, `hrlife:${E.e1}:PROBATION_END:2033-01-02`), hand: await mkCard(`ซื้อถุงขยะ ${tag}`, `review:${tag}`, [{ linkType: "HR_LEAVE", linkId: leave }, { linkType: "HR_EMPLOYEE", linkId: E.e1 }]) };
  // HRAPI-INT-3 X1 ▸ the payroll of the month in the shop's book, a filed PND 1, a board card that follows an HR approval, a lead rule that hands to somebody on leave today ◂
  const x1 = await (async () => {
    const asg = await imp("@/lib/modules/crm/assignment");
    const book = { tenantId: TA, systemId: sAcc };
    const led = async (code: string, name: string, type: string) => ((await P.accountLedger.findFirst({ where: { ...book, code } })) ?? (await P.accountLedger.create({ data: { ...book, code, name, type } }))).id as string;
    const [bank, wages, sales] = [await led("1010", "เงินฝากธนาคาร", "ASSET"), await led("6000", "เงินเดือนและค่าจ้าง", "EXPENSE"), await led("4000", "รายได้จากการขาย", "INCOME")];
    const fin = (await P.accountFinance.create({ data: { ...book, type: "BANK", name: `ธนาคาร ${tag}`, ledgerAccountId: bank } })).id as string;
    const month = today.slice(0, 7);
    const entry = async (docNo: string, o: Any, dr: string, cr: string, amt: number) => (await P.accountJournalEntry.create({ data: { ...book, docNo, book: "PAYMENTS", journal: "PAYMENT", date: new Date(`${today}T12:00:00+07:00`), periodKey: month, source: "AUTO", ...o, lines: { create: [{ ...book, accountId: dr, debit: amt, note: o.memo }, { ...book, accountId: cr, credit: amt, note: o.memo }] } } })).id as string;
    const PAYNET = 4_567_891;
    const pay = await entry(`PV-${month}-0901`, { memo: `จ่ายเงินเดือนงวด ${month}`, refType: "hr-payroll", refId: W.runA }, wages, bank, PAYNET);
    const back = await entry(`PV-${month}-0902`, { memo: `กลับรายการ: จ่ายเงินเดือนงวด ${month}`, refType: "hr-payroll", refId: W.runA, reversalOfId: pay }, bank, wages, PAYNET);
    const rent = await entry(`PV-${month}-0903`, { memo: `ค่าเช่าร้าน ${tag}`, refType: null }, sales, bank, 765_432);
    for (const [form, tax, n] of [[1, 333_221, 7], [3, 11_300, 1]] as const) await P.accountWhtFiling.create({ data: { ...book, form, periodKey: month, totalBaseSatang: 0, totalTaxSatang: tax, certCount: n } });
    const req = (await APR.submitForApproval({ tenantId: TA }, { entityType: "HrLeave", entityId: own, requestedById: boss.id })).requestId as string;
    const appr = await mkCard("คำขออนุมัติ: ใบลา", `approval:${req}`, [{ linkType: "APPROVAL_REQUEST", linkId: req, role: "SOURCE" }]);
    await P.kanbanComment.create({ data: { tenantId: TA, cardId: appr, body: "ผลอนุมัติ: อนุมัติแล้ว", authorUserId: "system" } });
    const sCrm = await sys("CRM");
    await P.$executeRawUnsafe(`UPDATE "AppSystem" SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{crm}', COALESCE(settings->'crm', '{}'::jsonb) || '{"uiVersion":2}'::jsonb) WHERE id = $1`, sCrm);
    const away = await W.mk("faway", "MANAGER", ["*"], {});
    const eAway = await W.emp({ linkedUserId: away.id });
    await mkLeave(eAway, { status: "APPROVED", fromDate: dbDate(today), toDate: dbDate(today) });
    await asg.createRule({ tenantId: TA, systemId: sCrm, actorUserId: U.owner.id }, { userId: U.owner.id, role: "OWNER", unitAccess: ["*"], permissions: {} }, { name: "คนลา", mode: "FIXED", userIds: [away.id], active: true });
    return { fin, month, pay, back, rent, appr, req, away: away.id as string, sCrm, bahts: ["45,678.91", "45678.91", String(PAYNET)] };
  })();
  /** words that are HR's: names of employees, the leave, its kind · (HRAPI-INT-3) the payroll payment and filing in the book, the approval of a leave on the board */
  const marks = { names: [e1, e2], leave: [leave, own, x1.req, x1.appr], kind: ["SICK", "ลาป่วย", "คำขออนุมัติ: ใบลา"], pay: ["จ่ายเงินเดือนงวด", W.runA, ...x1.bahts, "3332.21", "3,332.21", "333221"] };
  const hits = (t: string, ...m: (keyof typeof marks)[]) => (m.length ? m : (Object.keys(marks) as (keyof typeof marks)[])).flatMap((k) => marks[k]).filter((x) => t.includes(x));

  const gs: Record<string, G> = { booking: await connect(boss, ["booking", "tasks", "account", "account_close", "account_wht", "account_ledger", "account_money", "account_reconcile", "crm", "crm_automation", "calendar", "approvals"]), dflt: await connect(boss, null), legacy: await connect(boss, ["knowledge"]), noTime: await connect(boss, ["hr", "hr_payroll", "hr_settings", "hr_self", "booking", "tasks", "calendar"]), time: await connect(boss, ["hr_time", "booking", "tasks", "calendar", "approvals"]), all: await connect(boss, [...HRS, "hr_self", "booking", "tasks", "calendar", "account", "account_close", "account_wht", "account_ledger", "account_money", "account_reconcile", "crm", "crm_automation"]) };
  await relabel(gs.legacy!, null);

  // ── B1 ──
  {
    const r = Object.fromEntries(await Promise.all(Object.entries(gs).map(async ([k, g]) => [k, JSON.stringify(await inside(g, "upcoming_schedule", { days: 90 }))] as const))) as Record<string, string>;
    const door = [await call(gs.booking!.token, "upcoming_schedule", { days: 90 }), await call(gs.legacy!.token, "upcoming_schedule", { days: 90 })];
    const inApp = JSON.stringify(await app(boss, "upcoming_schedule", { days: 90 }, await chat(boss)));
    const closed = ["booking", "dflt", "legacy", "noTime"];
    ck("B1", { inner: closed.every((k) => hits(r[k]!).length === 0 && r[k]!.includes("ข้ามวันลาของพนักงาน")), door: door.every((x) => !x.err && hits(x.text).length === 0), open: ["time", "all"].every((k) => r[k]!.includes(e2) && r[k]!.includes("SICK")), app: inApp.includes(e2) && inApp.includes("SICK") && !inApp.includes("ข้ามวันลา") }, JSON.stringify([r, door.map((d) => d.err), inApp]).slice(0, 1500));
  }
  // ── B2 ──
  {
    const reads: [string, Any][] = [["kanban_list_cards", { boardId: board.id }], ["kanban_get_board", { boardId: board.id }], ["kanban_search_cards", { q: "ลาป่วย" }], ["kanban_search_cards", { q: e2.split(" ")[0] }], ["kanban_search_cards", {}], ["kanban_overdue_report", {}], ["kanban_my_tasks", {}], ["kanban_my_tasks", { assignee: "fboss" }], ["kanban_card_detail", { cardId: cards.leave }], ["kanban_card_detail", { cardId: cards.life }], ["kanban_card_detail", { cardId: cards.hand }]];
    const see = async (g: G) => Promise.all(reads.map(async ([n, a]) => JSON.stringify(await inside(g, n, a))));
    const [none, noTime, time, all] = [await see(gs.booking!), await see(gs.noTime!), await see(gs.time!), await see(gs.all!)];
    const person = await Promise.all(reads.map(async ([n, a]) => JSON.stringify(await app(boss, n, a, await chat(boss)))));
    const wrote = async (g: G, conv: string) => { const r = await inside(g, "kanban_add_comment", { cardId: cards.leave, body: "รับทราบ" }, conv); return { r, row: await prop(r.proposalId ?? "") }; };
    const [w0, w1] = [await wrote(gs.booking!, await GR.grantConversation({ tenantId: TA, grantId: gs.booking!.id, clientName: "Claude", actor: AIA.aiMemberActor(TA, boss.id, await mem(boss)), conversationId: null })), await wrote(gs.all!, await chat(boss))];
    const direct = await inside(gs.booking!, "kanban_card_detail", { cardId: cards.leave });
    const bad = none.flatMap((t, i) => (hits(t).length || t.includes("หาคนแทน") || t.includes("ครบทดลองงาน") ? [`${reads[i]![0]}:${hits(t)}`] : []));
    const oracle = JSON.parse(none[2]!) as Any;
    ck("B2", {
      none: bad.length === 0, hand: [0, 1, 4, 5, 6, 10].every((i) => none[i]!.includes(`ซื้อถุงขยะ ${tag}`)), links: !/HR_LEAVE|HR_EMPLOYEE/.test(none[10]!), direct: direct.error === CON.HR_GRANT_SKILL_TH, oracle: !none[2]!.includes(cards.leave) && !/"total"/.test(none[2]!) && canon(oracle.data ?? oracle) === canon([]),
      half: noTime.every((t) => !t.includes("ลาป่วย") && !t.includes(leave)) && noTime[0]!.includes(prob) && time[0]!.includes(sick) && time.every((t) => !t.includes("ครบทดลองงาน")), all: all[0]!.includes(sick) && all[0]!.includes(prob) && all[10]!.includes("ใบลาของ"), person: person[0]!.includes(sick) && person[10]!.includes("ใบลาของ") && /"total"/.test(person[4]!),
      told: !!w0.r.proposalId && hits(JSON.stringify(w0.r)).length === 0 && w0.row?.summary?.includes(sick), toldAll: w1.r.summary?.includes(e2),
    }, JSON.stringify([bad, none[2], none[10], direct, w0.r, w1.r]).slice(0, 1800));
  }
  // ── B3 ──
  {
    const range = { fromDate: sickDay, toDate: sickDay };
    const [no, yes, mine] = [await inside(gs.booking!, "calendar_agenda", range), await inside(gs.all!, "calendar_agenda", range), await app(boss, "calendar_agenda", range)];
    ck("B3", { no: no.ok && !no.bySystem?.HR, fewer: yes.open === no.open + yes.bySystem?.HR, yes: yes.bySystem?.HR >= 1, app: canon(mine.bySystem) === canon(yes.bySystem) }, JSON.stringify([no, yes, mine]).slice(0, 900));
  }
  // ── B4 ──
  {
    const at = { form: "1", period: "2026-06" };
    const q = async (g: G | null, n: string, a: Any) => (g ? inside(g, n, a) : app(boss, n, a, await chat(boss)));
    const r = async (g: G | null) => ({ posts: await q(g, "account_posting_issues", {}), pnd1: await q(g, "account_wht_filing_state", at), pnd3: await q(g, "account_wht_filing_state", { ...at, form: "3" }) });
    const [no, yes, me] = [await r(gs.booking!), await r(gs.all!), await r(null)];
    const MASK = await imp("@/lib/modules/account/payroll-mask");
    const asker = { userId: boss.id, role: "OWNER", unitAccess: [], permissions: {} };
    const sees = (a: Any) => MASK.actorCanSeePayroll({ kind: "assistant", asker: a });
    const t = (x: Any) => JSON.stringify(x);
    ck("B4", { sys: !!sAcc, no: !t(no.posts).includes(W.runA) && !/totalNetSatang/.test(t(no.posts)) && t(no.posts).includes("no permission for pay data"), pnd1: isErr(no.pnd1) && /เงินเดือน/.test(no.pnd1.error) && !isErr(no.pnd3), yes: t(yes.posts).includes(W.runA) && !isErr(yes.pnd1), app: t(me.posts).includes(W.runA) && !isErr(me.pnd1), journal: sees(asker) === true && sees({ ...asker, payHidden: true }) === false }, t([no, yes.posts, yes.pnd1]).slice(0, 1500));
  }
  // ── X1 ──
  const X1ARGS: Record<string, Any> = { account_finance_statement: { financeAccountId: x1.fin, from: `${x1.month}-01`, to: addDay(today, 1) }, account_report: { kind: "cash-book", from: x1.month, to: x1.month }, account_reconcile_status: { financeAccountId: x1.fin, period: x1.month }, account_audit_changes: { from: `${x1.month}-01`, to: today }, account_wht_filings: {}, crm_assignment_simulate: { rows: [{}] } };
  {
    const names = [...Object.keys(X1ARGS), "kanban_list_cards", "kanban_card_detail"];
    const argOf = (n: string) => X1ARGS[n] ?? (n === "kanban_list_cards" ? { boardId: board.id } : { cardId: x1.appr });
    const see = async (f: (n: string, a: Any) => Promise<Any>) => Object.fromEntries(await Promise.all(names.map(async (n) => [n, JSON.stringify(await f(n, argOf(n)))] as const))) as Record<string, string>;
    const [no, noTime, yes, me] = [await see((n, a) => inside(gs.booking!, n, a)), await see((n, a) => inside(gs.noTime!, n, a)), await see((n, a) => inside(gs.all!, n, a)), await see(async (n, a) => app(boss, n, a, await chat(boss)))];
    const books = names.slice(0, 4);
    const leak = names.flatMap((n) => hits(no[n]!, "pay", "leave", "kind").map((h) => `${n}:${h}`));
    ck("X1", {
      closed: leak.length === 0, answered: books.every((n) => !isErr(J(no[n]!))) && !isErr(J(no.account_wht_filings!)), rows: books.every((n) => no[n]!.includes("เงินเดือน (รายละเอียดจำกัดสิทธิ์)")), rent: books.slice(0, 3).every((n) => no[n]!.includes(`ค่าเช่าร้าน ${tag}`) && no[n]!.includes("7654.32")),
      open: books.every((n) => hits(yes[n]!, "pay").length > 0) && books.every((n) => hits(me[n]!, "pay").length > 0), pnd1: !/"[^"]*":\s*1[,}]/.test(JSON.stringify(J(no.account_wht_filings!)).replace(/certCount[^,}]*/g, "").replace(/"จำนวน[^,}]*/g, "")) && no.account_wht_filings!.includes("113"), pndOpen: yes.account_wht_filings!.includes("3332.21"),
      card: isErr(J(no.kanban_card_detail!)) && yes.kanban_card_detail!.includes("ใบลา") && noTime.kanban_list_cards!.includes("คำขออนุมัติ: ใบลา"), lead: no.crm_assignment_simulate!.includes(x1.away) && !yes.crm_assignment_simulate!.includes(x1.away) && !me.crm_assignment_simulate!.includes(x1.away),
    }, JSON.stringify([leak, no, yes]).slice(0, 6000));
  }
  // ── C3 ──
  {
    const args: Record<string, Any> = { ...X1ARGS, upcoming_schedule: { days: 90 }, kanban_card_detail: { cardId: cards.hand }, calendar_agenda: { fromDate: today, toDate: addDay(today, 9) } };
    const GUESS: Record<string, Any> = { boardId: board.id, cardId: cards.leave, days: 90, from: today, to: addDay(today, 20), fromDate: today, toDate: addDay(today, 9), date: today, day: today, month: today.slice(0, 7), period: today.slice(0, 7), periodKey: today.slice(0, 7), year: Number(today.slice(0, 4)), q: "บุษบา", query: "บุษบา", form: "3", unitId: u1, assignee: "fboss" };
    const sweep = async (g: G) => {
      const offered = (await list(g)).filter((t: Any) => t.annotations?.readOnlyHint && !t.name.startsWith("leka_"));
      const out = { asked: 0, answered: 0, names: offered.map((t: Any) => t.name as string), found: [] as string[] };
      for (const t of offered) {
        const need = (t.inputSchema?.required ?? []) as string[];
        const props = Object.keys(t.inputSchema?.properties ?? {});
        const guess = (keys: string[]) => Object.fromEntries(keys.filter((k) => k in GUESS).map((k) => [k, GUESS[k]]));
        for (const a of [args[t.name] ?? guess(need), guess(props)]) {
          const s = JSON.stringify(await inside(g, t.name, a));
          out.asked++;
          if (!s.startsWith('{"error"')) out.answered++;
          const h = hits(s);
          if (h.length) out.found.push(`${t.name}: ${h.join(",")}`);
        }
      }
      return out;
    };
    const [d, l, b] = [await sweep(gs.dflt!), await sweep(gs.legacy!), await sweep(gs.booking!)];
    const eyes = await sweep(gs.time!);
    ck("C3", { dflt: d.found.length === 0, legacy: l.found.length === 0, picked: b.found.length === 0, many: d.answered > 25 && l.answered > 25, noHr: [d, l, b].every((x) => !x.names.some((n) => /^(hr_|pending_leaves)/.test(n))), eyes: eyes.found.some((x) => x.startsWith("upcoming_schedule")) && eyes.found.some((x) => x.startsWith("kanban_")) && eyes.found.some((x) => x.startsWith("hr_leaves_list")) && ["account_finance_statement", "account_report", "account_reconcile_status", "account_audit_changes"].every((n) => b.names.includes(n)) /* X1 shows that the same marks are found when the topic is open */ }, JSON.stringify([d.found, l.found, b.found, [d, l, b, eyes].map((x) => [x.names.length, x.asked, x.answered]), eyes.found.length]).slice(0, 1500));
  }
  // ── A1 ──
  {
    const models = readdirSync("prisma/schema").flatMap((f) => [...rd(`prisma/schema/${f}`).matchAll(/^model (Hr\w+)/gm)].map((m) => m[1]!));
    const kinds = ["HrLeave", "HrShiftSwapRequest", "HrTimeCorrection", "HrSomethingNew", "QcOther"];
    const reqs: Record<string, { id: string; entity: string }> = {};
    for (const k of kinds) {
      if (k !== "HrLeave") await APR.createPolicy({ tenantId: TA }, { name: `QC ${k} ${tag}`, entityType: k, steps: [{ order: 1, approverRole: "OWNER" }] });
      const entity = k === "HrLeave" ? leave : `qcent${k}${tag}`;
      reqs[k] = { entity, id: (await APR.submitForApproval({ tenantId: TA }, { entityType: k, entityId: entity, requestedById: "u1" })).requestId };
    }
    const [no, yes] = [await connect(U.owner, ["approvals"]), await connect(U.owner, ["approvals", "hr_time"])];
    const [p0, p1] = [JSON.stringify(await inside(no, "approvals_pending")), JSON.stringify(await inside(yes, "approvals_pending"))];
    const bad: string[] = [];
    const conv = await chat(U.owner);
    for (const k of kinds.slice(0, 4)) {
      const { id, entity } = reqs[k]!;
      if (p0.includes(entity) || p0.includes(k)) bad.push(`pending ${k}`);
      if (!p1.includes(entity)) bad.push(`control ${k}`);
      for (const a of [{ requestId: id }, { requestSummary: k }]) {
        const r = await inside(no, "approval_decide", { decision: "APPROVED", ...a }, conv);
        if (JSON.stringify(r).includes(entity)) bad.push(`decide tells ${k}`);
        const x = await D.PROPS.executeProposal(await mem(U.owner), { tenantId: TA }, r.proposalId ?? "", { userId: U.owner.id, confirm2x: true });
        if (x.ok || (await P.approvalRequest.findUnique({ where: { id } })).status !== "PENDING") bad.push(`decided ${k}`);
      }
    }
    const o = await inside(no, "approval_decide", { decision: "APPROVED", requestId: reqs.QcOther!.id }, conv);
    const oDone = await D.PROPS.executeProposal(await mem(U.owner), { tenantId: TA }, o.proposalId ?? "", { userId: U.owner.id, confirm2x: true });
    ck("A1", { all: bad.length === 0, other: p0.includes(reqs.QcOther!.entity) && oDone.ok, names: models.length >= 30 && models.every((m) => CALLER.isHrApprovalEntity(m)) && !["Quotation", "PosRefund", "Three"].some((m) => CALLER.isHrApprovalEntity(m)) }, JSON.stringify([bad, p0, oDone]).slice(0, 900));

    // ── N6 ── (the same requests)
    const actor = AIA.aiMemberActor(TA, U.owner.id, await mem(U.owner));
    const back = async (k: string, payload: Any) => {
      const id = (await P.aiProposal.create({ data: { tenantId: TA, conversationId: conv, kind: "approval_decide", summary: `อนุมัติคำขอ ${k}`, payload, expiresAt: new Date(Date.now() + 3_600_000) } })).id;
      const note = `โน้ต ${k} ${tag} ลาป่วยบ่อย`;
      const r = await TEACH.rejectWithNote({ tenantId: TA, actor }, id, { note, remember: "RULE" });
      const kept = [await P.aiMemory.count({ where: { tenantId: TA, content: { contains: `${k} ${tag}` } } }), await P.aiLesson.count({ where: { tenantId: TA, kind: "approval_decide", pattern: { contains: k.toLowerCase() } } }), await P.aiTrainingSample.count({ where: { tenantId: TA, proposalId: id } })];
      return { ok: r.ok && !!r.memoryId === kept[0] > 0, kept: kept.join() };
    };
    const n6 = { leave: await back("HrLeave", { decision: "REJECTED", requestId: reqs.HrLeave!.id }), swap: await back("HrShiftSwapRequest", { decision: "REJECTED", requestId: reqs.HrShiftSwapRequest!.id }), gone: await back("gonereq", { decision: "REJECTED", requestId: "cqcnotreal0001" }), words: await back("bywords", { decision: "REJECTED", requestSummary: "ใบลา" }), other: await back("qcother", { decision: "REJECTED", requestId: reqs.QcOther!.id }) };
    ck("N6", { hr: ["leave", "swap", "gone", "words"].every((k) => (n6 as Any)[k].ok && (n6 as Any)[k].kept === "0,0,0"), other: n6.other.ok && n6.other.kept === "1,1,1" }, JSON.stringify(n6));
  }
  // ── F2 ──
  {
    const at = (h: string) => new Date(`${today}T${h}:00+07:00`);
    await P.hrOtRequest.create({ data: { tenantId: TA, systemId: sA, employeeId: E.e1, date: dbDate(today), startAt: at("18:00"), endAt: at("20:00"), minutes: 120, timing: "AFTER", reason: `qcWHY${tag}` } });
    await P.hrPayAdjustment.create({ data: { tenantId: TA, systemId: sA, employeeId: E.e1, kind: "BONUS", amountSatang: 777_700, periodKey: "2033-01", status: "PENDING", requestedById: U.owner.id } });
    const names = async (g: G) => new Set((await list(g)).map((t: Any) => t.name as string));
    const [nTime, nAll] = [await names(gs.time!), await names(gs.all!)];
    const staffOnly = await connect(boss, ["hr"]);
    const timePay = await connect(boss, ["hr_time", "hr_payroll"]);
    const x = { hrSystemId: sA };
    const labor = [await call(gs.time!.token, "hr_labor_get", { day: today, ...x }), await inside(gs.time!, "hr_labor_get", { day: today, ...x }), await inside(timePay, "hr_labor_get", { day: today, ...x })];
    const ot = [await inside(gs.time!, "hr_ot_requests_list", x), await inside(timePay, "hr_ot_requests_list", x)];
    const req = [await inside(gs.time!, "hr_requests_list", x), await inside(timePay, "hr_requests_list", x), await inside(gs.time!, "hr_requests_list", { type: "ADJUSTMENT", ...x }), await app(boss, "hr_requests_list", x, await chat(boss))];
    const rep = [await inside(staffOnly, "hr_reports_get", { report: "payroll-month", period: "2026-06", ...x }), await inside(gs.all!, "hr_reports_get", { report: "payroll-month", period: "2026-06", ...x }), await inside(staffOnly, "hr_reports_get", { report: "time", period: "2026-06", ...x }), await app(boss, "hr_reports_get", { report: "payroll-month", period: "2026-06", ...x }, await chat(boss))];
    const s = (v: Any) => JSON.stringify(v);
    ck("F2", {
      offered: !nTime.has("hr_labor_get") && nAll.has("hr_labor_get") && nTime.has("hr_ot_requests_list"), labor: labor[0].err === "not_in_connection" && labor[1].error === CON.HR_GRANT_SKILL_TH && !isErr(labor[2]),
      ot: ot[0].rows?.length > 0 && ot[0].rows.every((r: Any) => r.amountSatang === null) && ot[0].payWithheld === CON.HR_GRANT_PAY_TH && ot[1].rows?.length === ot[0].rows.length && !ot[1].payWithheld,
      requests: !s(req[0]).includes("777700") && !("ADJUSTMENT" in (req[0].counts ?? { ADJUSTMENT: 1 })) && s(req[1]).includes("777700") && isErr(req[2]) && canon(req[3].counts) === canon(req[1].counts),
      reports: rep[0].error?.includes(CON.HR_GRANT_PAY_TH) && !isErr(rep[1]) && /Satang|gross/i.test(s(rep[1])) && !isErr(rep[2]) && !/Satang/.test(s(rep[2])) && !isErr(rep[3]),
    }, s([labor, ot, req, rep]).slice(0, 1900));
  }
  // ── F6 N1 ──
  {
    const shared = await room(boss, [U.mgr]);
    const mine = await chat(boss);
    const both = async (n: string, a: Any) => ({ room: await app(boss, n, a, shared), chat: await app(boss, n, a, mine) });
    const month = today.slice(0, 7);
    const [flag, bal] = [await both("hr_flag_pattern", { employeeId: E.e2, month, hrSystemId: sA }), await both("hr_leave_balance", { hrSystemId: sA })];
    ck("F6", { flag: flag.room.error === BR.HR_PRIVATE_CHAT_TH && flag.chat.error !== BR.HR_PRIVATE_CHAT_TH, bal: bal.room.error === BR.HR_PRIVATE_CHAT_TH && !isErr(bal.chat), one: ["hr_flag_pattern", "hr_leave_balance", "hr_labor_percent", "pending_leaves", "hr_leave_balances_list", "hr_labor_get"].every(BR.isHrSecretTool) && !["hr_who_is_on_today", "hr_late_report", "hr_draft_roster", "hr_shifts_list", "kanban_list_cards", "hrithik"].some(BR.isHrSecretTool) }, JSON.stringify([flag, bal.room]).slice(0, 700));

    // approved sick leave today + a shift ⇒ the boards show the kind of leave
    const day = today;
    await mkLeave(E.e2, { fromDate: dbDate(day), toDate: dbDate(day), status: "APPROVED" });
    const shN1 = (await P.hrShift.create({ data: { tenantId: TA, systemId: sA, unitId: u2, name: `กะวันนี้ ${tag}`, startMin: 480, endMin: 1020, breakMin: 60 } })).id;
    await P.hrRosterEntry.create({ data: { tenantId: TA, systemId: sA, employeeId: E.e2, date: dbDate(day), shiftId: shN1, unitId: u2, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date() } });
    const pol = (await P.hrLeavePolicy.findUnique({ where: { id: polS } })).name as string;
    const r: Record<string, { room: Any; chat: Any }> = { list: await both("hr_leaves_list", { hrSystemId: sA }), requests: await both("hr_requests_list", { type: "LEAVE", hrSystemId: sA }), month: await both("hr_attendance_month", { employeeId: E.e2, month, hrSystemId: sA }), today: await both("hr_who_is_on_today", { day, hrSystemId: sA }), work: await both("hr_work_entries_days", { employeeId: E.e2, month, hrSystemId: sA }), up: await both("upcoming_schedule", { days: 90 }), report: await both("hr_reports_get", { report: "leave", period: today.slice(0, 4), hrSystemId: sA }), pending: await both("pending_leaves", {}) };
    const says = (x: Any) => [pol, "SICK", "ลาป่วย"].some((w) => JSON.stringify(x).includes(w));
    const cut = ["list", "requests", "month", "today", "work", "up"];
    const quiet = cut.filter((k) => isErr(r[k]!.room) || says(r[k]!.room));
    const seen = cut.filter((k) => says(r[k]!.chat));
    ck("N1", { room: quiet.length === 0, chat: ["list", "requests", "month", "today", "up"].every((k) => seen.includes(k)), told: ["list", "requests", "month"].every((k) => r[k]!.room.withheld?.message), names: JSON.stringify(r.list!.room).includes(e2) && JSON.stringify(r.up!.room).includes(e2), report: r.report!.room.error === BR.HR_PRIVATE_CONTENT_TH && !isErr(r.report!.chat), pending: r.pending!.room.error === BR.HR_PRIVATE_CHAT_TH && !isErr(r.pending!.chat) }, JSON.stringify([quiet, seen, Object.fromEntries(Object.entries(r).map(([k, v]) => [k, JSON.stringify(v.room).slice(0, 220)]))]).slice(0, 1900));
  }
  // ── N2 N3 ──
  {
    const k = await key("fin");
    const lines: string[] = [];
    const keep = console.error;
    console.error = (...a: unknown[]) => void lines.push(a.map(String).join(" "));
    try { for (const n of ["hr_qf_boom_secret", "hr_qf_boom_plain"]) for (const b of [k.raw, gs.time!.token]) await call(b, n, {}); } finally { console.error = keep; }
    const of = (n: string) => lines.filter((l) => l.includes(n));
    ck("N2", { secret: of("hr_qf_boom_secret").length === 2 && of("hr_qf_boom_secret").every((l) => /ERR-[0-9A-F]{8}/.test(l) && l.includes("TypeError") && !/4567800|connection reset/.test(l)), plain: of("hr_qf_boom_plain").length === 2 && of("hr_qf_boom_plain").every((l) => l.includes("connection reset")) }, lines.join(" || ").slice(0, 900));

    await P.mcpCallLog.deleteMany({ where: { tenantId: TA } });
    const said = `qcDETAIL${tag}`;
    const report = async (b: string, t: string, i: number) => call(b, "leka_report_problem", { summary: `ใช้ไม่ได้ ${t} ${i} ${t.includes("kb_") ? "" : said}`, details: `${said} 35000`, tool: t, intent: `${said} ขึ้นเงินเดือน` });
    const out: Any[] = [];
    let i = 0;
    for (const b of [k.raw, gs.all!.token]) for (const t of ["hr_payslips_get", "hr_salary_guess", "mcp__leka__hr_salary_profiles_get", "kb_list_articles"]) { await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE 'mcp:fb:min:%'`); /* 3 a minute per connection */ out.push(await report(b, t, ++i)); }
    const cases = (await P.supportCase.findMany({ where: { tenantId: TA, subject: { contains: "[MCP]" } }, include: { messages: true } })) as Any[];
    const logs = (await P.mcpCallLog.findMany({ where: { tenantId: TA, tool: "leka_report_problem" } })) as Any[];
    const txt = (t: string, l: Any[]) => l.map((x) => JSON.stringify(x)).filter((x) => x.includes(t) || (t !== "kb_list_articles" && x.includes("_masked")));
    const hid = ["hr_payslips_get", "hr_salary_guess", "hr_salary_profiles_get"].flatMap((t) => txt(t, cases));
    ck("N3", { sent: out.every((x) => !x.err) && cases.length === 8, cases: hid.length === 6 && hid.every((x) => !x.includes(said) && !x.includes("ใช้ไม่ได้") && !x.includes("mcp__") && x.includes("ไม่เก็บข้อความที่พิมพ์มา")) /* HRAPI-INT-3 X7: the typed summary is a text too · a client's server prefix does not hide the tool */, plainCase: txt("kb_list_articles", cases).length === 2 && txt("kb_list_articles", cases).every((x) => x.includes(said)), logs: logs.length === 8 && logs.filter((l) => JSON.stringify([l.argsJson, l.intent]).includes(said)).length === 2 && logs.filter((l) => JSON.stringify(l.argsJson).includes("_masked")).length === 6 }, JSON.stringify([out.map((x) => x.err), cases.length, hid[0]?.slice(0, 400), logs.map((l) => [l.argsJson, l.intent])]).slice(0, 1500));
  }
  // ── N4 ──
  {
    const sh = (await P.hrShift.create({ data: { tenantId: TA, systemId: sA, name: `กะ ${tag}`, startMin: 600, endMin: 1080, breakMin: 60 } })).id as string;
    const make = async (g: G, d: number) => {
      const day = addDay(today, d);
      const a = await call(g.token, "hr_draft_roster", { from: day, to: day, hrSystemId: sA, entries: [{ employeeId: E.e1, date: day, shiftId: sh }] });
      const b = await call(g.token, "hr_employees_update", { employeeId: E.e1, position: `ตำแหน่ง ${d}`, hrSystemId: sA });
      for (const r of [a, b]) if (!r.s?.proposalId) throw new Error(`N4 ${r.text.slice(0, 300)}`);
      return [a.s.proposalId as string, b.s.proposalId as string];
    };
    /** the room no longer tells where it came from (the first layer is blind) */
    const blind = async (ids: string[]) => P.aiProposal.updateMany({ where: { id: { in: ids } }, data: { conversationId: await chat(boss) } });
    const press = async (id: string) => D.PROPS.executeProposal(await mem(boss), { tenantId: TA }, id, { userId: boss.id, confirm2x: true });
    const [dead, live] = [await connect(boss, HRS), await connect(boss, HRS)];
    const [x, y] = [await make(dead, 5), await make(live, 6)];
    const pay = await Promise.all([...x, ...y].map(async (id) => (await prop(id)).payload));
    await blind([...x, ...y]);
    await GR.revokeConnection(TA, dead.id, { userId: boss.id, role: "MANAGER" });
    const no = [await press(x[0]!), await press(x[1]!)];
    const st = [await status(x[0]!), await status(x[1]!)];
    const aud = await P.auditLog.findMany({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: { in: x } } });
    const ok = [await press(y[0]!), await press(y[1]!)];
    // a payload that names a connection of somebody else
    await P.aiProposal.updateMany({ where: { id: y[1]! }, data: { status: "PENDING", executedAt: null, payload: { ...(pay[3] as Any), requestedByUserId: U.owner.id } } });
    const forged = await press(y[1]!);
    ck("N4", { stored: pay.every((p: Any, i) => p.viaGrantId === (i < 2 ? dead.id : live.id) && p.requestedByUserId === boss.id), no: no.every((r) => !r.ok) && canon(st) === canon(["PENDING", "PENDING"]) && aud.length === 2 && /ถูกตัดการเชื่อม/.test(no[1]!.note), ok: ok.every((r) => r.ok), forged: !forged.ok }, JSON.stringify([no, st, ok, forged, aud.map((a: Any) => a.after)]).slice(0, 1200));
  }
  // ── N5 ──
  {
    const branch = await W.mk("fbranch", "MANAGER", [u2], {});
    const digits = "0123456780";
    const r = await room(U.mgr, [branch]);
    const p = await tool(U.mgr, "hr_employees_update", { employeeId: E.e1, position: `ช่าง ${digits}` }, { conv: r });
    const full = async (w: Any) => INBOX.inboxProposalFull(TA, await mem(w), w.id, p.proposalId);
    const box = async (w: Any) => ((await INBOX.inboxForUser(w.id, { tenantId: TA, take: 100 })) as Any[]).find((x) => x.id === p.proposalId);
    const before = await P.auditLog.count({ where: { tenantId: TA } });
    const [fb, fm, bb, bm] = [await full(branch), await full(U.mgr), await box(branch), await box(U.mgr)];
    const after = await P.auditLog.count({ where: { tenantId: TA } });
    const truth = await D.PROPS.executeProposal(await mem(branch), { tenantId: TA }, p.proposalId, { userId: branch.id, confirm2x: true });
    // hand-written work of another branch
    const sh = (await P.hrShift.findFirst({ where: { tenantId: TA, systemId: sA, name: `กะ ${tag}` } })).id;
    const day = addDay(today, 4);
    const h = await tool(U.mgr, "hr_draft_roster", { from: day, to: day, entries: [{ employeeId: E.e1, date: day, shiftId: sh }] }, { conv: r });
    const hb = [((await INBOX.inboxForUser(branch.id, { tenantId: TA, take: 100 })) as Any[]).find((x) => x.id === h.proposalId)?.canApprove, ((await INBOX.inboxForUser(U.mgr.id, { tenantId: TA, take: 100 })) as Any[]).find((x) => x.id === h.proposalId)?.canApprove];
    ck("N5", { made: !!p.proposalId && !!h.proposalId, branch: !!fb?.summary && !fb.summary.includes(digits) && bb?.canApprove === false, mgr: fm?.summary?.includes(digits) && bm?.canApprove === true, truth: !truth.ok && (await status(p.proposalId)) === "PENDING", silent: before === after, hand: canon(hb) === canon([false, true]) }, JSON.stringify([p, fb, bb?.canApprove, bm?.canApprove, truth, hb, h]).slice(0, 1200));
  }
  // ── N8 ──
  {
    const odd = { channel: "mcp", widgetId: "w1" };
    const half = { channel: "mcp", keyId: "k1", keyName: "x" }; // a key's mark on a person
    const tools: [string, Any][] = [["hr_units_list", {}], ["hr_payslips_get", { runId: W.runA, employeeId: E.e1 }], ["hr_who_is_on_today", {}], ["hr_leave_balance", {}], ["pending_leaves", {}], ["hr_me_get", {}]];
    const bad: string[] = [];
    for (const ext of [odd, half]) for (const [n, a] of tools) { const r = await inside(gs.all!, n, a, undefined, ext); if (r.error !== CON.HR_UNKNOWN_CALLER_TH) bad.push(`${n}: ${JSON.stringify(r).slice(0, 120)}`); }
    const up = JSON.stringify(await inside(gs.all!, "upcoming_schedule", { days: 90 }, undefined, odd));
    const ap = JSON.stringify(await inside(gs.all!, "kanban_list_cards", { boardId: board.id }, undefined, odd));
    const job = J(await TOOLS.runTool({ tenantId: TA, actor: AIA.aiSystemActor(TA, "scheduled-task") }, "pending_leaves", {}));
    const none = await CALLER.hrCallerOf({ tenantId: TA }, { skill: "hr", write: false });
    ck("N8", { all: bad.length === 0, up: hits(up).length === 0, board: hits(ap).length === 0, job: isErr(job), none: none.ok === false }, JSON.stringify([bad, up.slice(0, 200), job]).slice(0, 900));
  }
  // ── L3 ──
  {
    const note = `ค่าเดินทาง «พิเศษ» *รอบ 2*  ${tag}`;
    const a = { employeeId: E.e1, period: addDay(today, 40).slice(0, 7), kind: "BONUS", amountSatang: 123_450, note };
    const [mine, out] = [await tool(boss, "hr_pay_adjustments_create", a), await call(gs.all!.token, "hr_pay_adjustments_create", { ...a, hrSystemId: sA })];
    const card = (await prop(mine.proposalId ?? ""))?.summary ?? "";
    const done = await confirm(boss, mine.proposalId ?? "");
    const row = await P.hrPayAdjustment.findFirst({ where: { tenantId: TA, note } });
    ck("L3", { card: card.includes(`- หมายเหตุ: «ค่าเดินทาง ««พิเศษ»» *รอบ 2*[␣×2]${tag}»`) /* ORACLE-EDIT (HRAPI-INT-3 X3): two spaces in a row are shown, not left to wrap the line */, saved: done.ok && row?.amountSatang === 123_450, outside: out.s?.summary === "ยื่นรายการเพิ่ม/หักเงินเดือน" && !out.text.includes(tag) }, JSON.stringify([card, mine, done, out.s]).slice(0, 900));
  }
  // ── L5 ──
  {
    const k = await key("words", ["hr.employee.read", "hr.roster.read", "hr.leave.read"]);
    const [slip, draft, fine] = [await call(k.raw, "hr_payslips_get", { runId: W.runA, employeeId: E.e1 }), await call(k.raw, "hr_payroll_runs_create", { period: "2033-01", payDate: "2033-01-28" }), await call(k.raw, "hr_units_list", {})];
    const [gone, door] = [await call(k.raw, "hr_employees_get", { employeeId: "cqcnotreal0001" }), await call(k.raw, "hr_me_get", {})];
    const plain = await W.mk("fplain", "MANAGER", ["*"], {});
    const g = await connect(plain, ["hr", "hr_time"]);
    const people = [await call(g.token, "hr_employees_get", { employeeId: "cqcnotreal0001" }), await call(g.token, "hr_reports_get", { report: "payroll-month", period: "2026-06" })].map((r) => String(r.msg));
    people.push(String((await app(plain, "hr_employees_get", { employeeId: "cqcnotreal0001" }, await chat(plain))).error), String((await app(plain, "hr_reports_get", { report: "payroll-month", period: "2026-06", hrSystemId: sA }, await chat(plain))).error));
    ck("L5", { key: slip.err === "scope_missing" && /ยังไม่มีสิทธิ์/.test(slip.msg ?? "") && slip.msg!.includes("hr.payroll.read") && !/ต้องใช้คีย์ของระบบ/.test(slip.msg!), write: draft.err === "scope_missing" && /hr\.payr/.test(draft.msg ?? ""), fine: !fine.err, gone: /คีย์นี้ไม่มีสิทธิ์ดู/.test(gone.msg ?? ""), self: !!door.err && !/ยังไม่มีสิทธิ์ที่เครื่องมือ/.test(door.msg ?? ""), people: people.every((m) => m.length > 10 && m !== "undefined" && !/คีย์/.test(m)) && people.filter((m) => /บัญชีของคุณ|แอปนี้ไม่ได้รับอนุญาต/.test(m)).length === 4 }, JSON.stringify([slip.msg, draft.msg, gone.msg, door.msg, people]).slice(0, 1500));
  }
  // ── L6 ──
  {
    const CH = await imp("@/lib/oauth/skill-choice");
    await P.membership.updateMany({ where: { tenantId: TA, userId: U.staff.id }, data: { permissions: { "ai.chat.send": true, "hr.leave.request": true } } });
    const of = async (id: string) => Object.fromEntries(((await CH.skillChoicesFor(id, TA)).skills as Any[]).filter((s) => s.inHrGroup).map((s) => [s.id, s])) as Record<string, Any>;
    const [st, mg] = [await of(U.staff.id), await of(boss.id)];
    const t = st.hr_time;
    const g = await connect(U.staff, ["hr_time"]);
    const real = (await list(g)).map((x: Any) => x.name as string).filter((n) => n.startsWith("hr_") || n === "pending_leaves");
    const labels = real.map((n) => BR.hrToolLabel(n) as string);
    ck("L6", { staff: !!t && t.tools === real.length && t.tools <= 6 && /ตามสิทธิ์ของคุณในร้าน/.test(t.desc) && labels.every((l) => t.desc.includes(l)) && !/โอที|เข้าออก|ที่คุณดูแล/.test(t.desc) && /can only/.test(t.descEn) && !/overtime|you manage/.test(t.descEn), manager: mg.hr_time.desc.startsWith(CON.HR_CONSENT_TEXT.hr_time.th) && mg.hr_payroll.descEn.startsWith(CON.HR_CONSENT_TEXT.hr_payroll.en), self: st.hr_self?.desc.startsWith(CON.HR_CONSENT_TEXT.hr_self.th) }, JSON.stringify([t, real, Object.keys(st)]).slice(0, 900));
  }
  // ── L9 ──
  {
    const w = await W.mk("fleaver", "STAFF", [], { "ai.chat.send": true });
    const e = await W.emp({ linkedUserId: w.id });
    const p = await tool(U.owner, "hr_employees_offboard", { employeeId: e, reasonCode: "RESIGNED", revokeAccess: true });
    const card = (await prop(p.proposalId ?? ""))?.summary ?? "";
    const form = ["th", "en"].map((l) => String(JSON.parse(rd(`src/messages/${l}/common.json`)).hr?.lifecycle?.offboard?.payslips ?? rd(`src/messages/${l}/common.json`)));
    ck("L9", { card: card.includes("ตัดการเชื่อมต่อผู้ช่วยภายนอก"), th: /แอปผู้ช่วยภายนอก \(AI\) ที่บัญชีนี้เชื่อมไว้กับร้านจะถูกตัดทันที/.test(form[0]!), en: /assistant \(AI\) apps this account connected to the shop are disconnected at once/.test(form[1]!), shown: rd("src/lib/modules/hr/lifecycle-ui.tsx").includes('t("offboard.payslips")') }, card.slice(0, 500));
  }
  void [grant, polP];
}

let crashed = "";
try { statics(); await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 6).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
const lost: string[] = C ? await (C as Any).sweep() : [];
// HRAPI-INT-3 ▸ X1 writes journal rows: the ledger guard lets a shop's rows go only with the purge setting ◂
for (const t of D.fx.tenants as string[]) for (const q of [`UPDATE "AccountJournalEntry" SET "reversalOfId" = NULL WHERE "tenantId" = $1`, `DELETE FROM "AccountJournalLine" WHERE "tenantId" = $1`, `DELETE FROM "AccountJournalEntry" WHERE "tenantId" = $1`, `DELETE FROM "AccountFinance" WHERE "tenantId" = $1`, `DELETE FROM "AccountLedger" WHERE "tenantId" = $1`])
  await P.$transaction([P.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', '${t}', true)`), P.$executeRawUnsafe(q, t)]).catch((e: unknown) => console.log(`purge ${errText(e).slice(0, 160)}`));
const left = [...lost, ...(await D.close())];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
