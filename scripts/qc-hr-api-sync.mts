// QC — HRAPI-SYNC: HR operations for the callers that came with main's MCP OAuth (a person connects an outside app) — the caller matrix of hr/api/caller.ts,
//   consent (hr/api/consent.ts), what goes back to the app, what is logged, who confirms, dead connections, offboarding, and what the platform keeps of HR cards.
//   Real path: DCR route → decideAuthorization → token route → POST /api/v1/mcp with the access token. Fake ops (self-service seam) live in this process only.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-sync.mts
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { type Any, type Base, type Sev, addDay, canon, errText, failedKeys, makeRegistry, qc4Env, rd } from "./qc-hr-lib.mjs";
import { HR_PAY } from "./qc-hr-h4.8-lib.mjs";
import { isErr, J, openDoors } from "./qc-hr-api-fix-lib.mjs";
import { blockRevoke, twinClient } from "./qc-hr-api-connect-lib.mjs";

const SUITE = "qc-hr-api-sync";
const CHECKS = `
M1|caller matrix, pay read (payslip): own private chat yes · room with other people no · API key over MCP yes · connected app with the pay topic yes (audit names the person and the connection) · connected app without it no — at the MCP door and again inside HR code
M2|caller matrix, private staff matters (overtime requests with reasons): connected app reads the text the person reads in the own chat · the same call placed in a room with other people is stripped or refused
C1|consent page data: 4 HR topics shown apart, never ticked, Thai and English text that says pay / reasons, other systems unchanged · numbers on the page = the real tools/list
C2|consent result: nothing sent = no HR topic · picked = stored with the mark · a topic the person cannot use, the mark alone or a made-up id is dropped
C3|old connections (systems null, or "hr" ticked before this page) get no HR tool in the list and every call is refused, other systems still work · the list of connections does not show HR for them
V1|the viewer is the person, not the owner: a branch manager's app sees exactly what that manager sees in the app (staff of one branch), has no tool that reads pay, and cannot read a payslip
W1|a proposal by a connected app: the app gets only the name of the work (ORACLE-EDIT (HRAPI-INT-2B): no target name), our card is whole, payload and room name the person and the connection, the approvals box marks it external and wants the whole card · another person cannot confirm · the person can, and the app has no tool to confirm
W2|hand-written HR proposals: the app gets only the name of the work and how many were skipped
R1|read-only connection: no writing HR tool in the list, call refused at the door, and refused again inside HR code
S1|self-service seam: an app reads and proposes for the person it is connected to · the owner cannot confirm it · the person can and it runs as that person · person ops never open to a key
L1|call log: HR pay, private and own-record tools keep neither arguments nor what the user typed, on the connection path and the key path · a plain HR tool keeps both · an internal error of a secret tool opens a case without what the user typed
D1|dead origin: proposal of a disconnected app and of a revoked key are refused once with the platform's text, stay PENDING, and HR writes no second refusal · a key that only lost its scope is refused by HR's own check
O1|ORACLE-EDIT (HRAPI-FINAL-FIX · F5): ending employment cuts the person's connected apps in the same transaction (token refused at once) and the card says so · keeping the app access keeps them and the card says nothing · when the cut fails nothing is written: the person still works here, the access is still there, nothing is half done · the same for removing a member on the staff page
O2|coming back: after the end of employment and after a removal the access is given back — the old connection stays dead (token, refresh, inside HR code), also one that an earlier silent failure had left open · a new connection works
O3|an account's connections are cut one by one: a row the database refuses is counted and does not stop the next one
G1|a connection row of another shop, of another person, and one that was cut: refused inside HR code
G2|same app connected again with less HR consent (a topic less · no HR topic · read-only instead of proposing): the older connection dies with it, token and refresh · the same or more consent, another client, another person: untouched
G3|the person loses the pay right after connecting: refused on the next call · removed from the shop: token refused
L3|a made-up HR tool name (key path and connection path): the call log keeps neither the arguments nor the typed request · a made-up name of another module keeps both
T1|sending an HR card back: a training row (and the note) is kept only when the work has no pay and nothing private (ORACLE-EDIT (HRAPI-INT-2B): pay/private = no row at all) · "remember as a rule" for pay or private work stores no shop memory and no lesson
I1|digits that start with 0 on a short HR card: the row is masked but asks for the whole card, and the person who may approve reads them there · another module's short masked card keeps main's rule
U1|names shown to people: server label for hr.* kinds · mobile two-step wording is neutral for hr.* and unchanged for others · web button is below the whole text, not sticky
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`APSYNC-${id}`, "HRAPI-SYNC", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "APSYNC-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 1800));

await qc4Env(SUITE);
const imp = async (p: string) => (await import(p)) as Any;
const REG = await imp("@/lib/modules/hr/api/registry");
const OP = await imp("@/lib/modules/hr/api/op");
const ACT = await imp("@/lib/modules/hr/api/actor");
// ── test-only ops (before the assistant loads the registry) ──
const ran: Any[] = [];
const base = { summary: "QC only.", test: SUITE };
const fake = [
  OP.defineHrOp({ ...base, id: "qs.meGet", method: "GET", path: "/qs/me", kind: "read", action: "hr.self.use", label: "ทดสอบของฉัน", tool: { name: "hr_me_qs_get", skill: "hr_self" }, input: z.object({}).strict(), hr: { person: true, channel: "tool" }, handler: async (c: Any) => ({ employeeId: (await ACT.hrSelfEmployee(c.actor)).employeeId, netSatang: 100 }) }),
  OP.defineHrOp({ ...base, id: "qs.meSave", method: "POST", path: "/qs/me", kind: "write", action: "hr.self.use", label: "ทดสอบยื่นเอง", tool: { name: "hr_me_qs_save", skill: "hr_self" }, input: z.object({ day: z.string() }).strict(), hr: { person: true, channel: "tool", tier: 2, target: async (c: Any) => ({ ok: true, label: (await ACT.hrSelfEmployee(c.actor)).name }), card: (i: Any) => [OP.line("day", "วันที่", i.day)] }, handler: async (c: Any) => (ran.push(await ACT.hrOpUserId(c.actor)), { id: "me" }) }),
  OP.defineHrOp({ ...base, id: "qs.code", method: "POST", path: "/qs/code", kind: "write", action: "hr.settings.write", label: "ตั้งเลข", tool: { name: "hr_qs_code", skill: "hr_time" }, input: z.object({ acct: z.string() }).strict(), hr: { channel: "rest+tool", tier: 2, personKeys: ["hr.employee.create"], target: async () => ({ ok: true, label: "ทดสอบ" }), card: (i: Any) => [OP.line("acct", "เลขบัญชี", i.acct)] }, handler: async () => ({ id: "c" }) }),
  ...(["secret", "plain"] as const).map((k) => OP.defineHrOp({ ...base, id: `qs.boom.${k}`, method: "GET", path: `/qs/boom/${k}`, kind: "read", action: "hr.employee.read", label: "ทดสอบพัง", tool: { name: `hr_qs_boom_${k}`, skill: "hr_time" }, input: z.object({}).strict(), hr: k === "secret" ? { private: true } : {}, handler: async () => { throw new TypeError(`qs ${k} connection reset`); } })),
];
REG.HR_OPS.push(...fake);

const D = await openDoors(SUITE, "qc-hr-apsync-");
const { P, tag, BR } = D;
const SK = await imp("@/lib/ai/skills");
for (const o of fake) {
  let s = (SK.SKILLS as Any[]).find((x) => x.id === o.tool.skill);
  if (!s) (SK.SKILLS as Any[]).push((s = { id: o.tool.skill, label: "งานบุคคล: ของฉัน", summary: "My HR: qc.", tools: [], systems: ["HR"], listed: false, keywords: "qc" }));
  s.tools.push(o.tool.name);
}
const [TOOLS, AIA, AUTHZ, TOK, DCR, CFG, CHOICE, GRANTS, INBOX, TEACH, DTO, CON, KRP] = [await imp("@/lib/ai/tools"), await imp("@/lib/ai/actor"), await imp("@/lib/oauth/authorize"), await imp("@/app/api/oauth/token/route"), await imp("@/app/api/oauth/register/route"), await imp("@/lib/oauth/config"), await imp("@/lib/oauth/skill-choice"), await imp("@/lib/oauth/grants"), await imp("@/lib/ai/secretary/inbox"), await imp("@/lib/ai/secretary/teach"), await imp("@/lib/ai/secretary/dto"), await imp("@/lib/modules/hr/api/consent"), await imp("@/lib/ai/key-room-pending")];
const STAFF = await imp("@/lib/staff/service");
const MARK = CON.HR_CONSENT_MARK as string;
const IP = "198.51.100.77";
let clientId = "";
let twins = 0;

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, sA, E, runA, today, tool, confirm, prop, status, key, emp, room, mem, polP } = W;
  await P.membership.updateMany({ where: { tenantId: TA, userId: U.staff.id }, data: { permissions: { "ai.chat.send": true } } });
  const [payer, branch] = [await W.mk("spayer", "MANAGER", ["*"], { "hr.payroll.read": true }), await W.mk("sbranch", "MANAGER", [W.u2], {})];

  // ── the real way to a connection ──
  const CB = "https://claude.ai/api/mcp/auth_callback";
  clientId = J(await (await DCR.POST(new Request("http://x/api/oauth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": IP }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [CB] }) }))).text()).client_id;
  const origin = CFG.oauthOrigin().origin as string;
  type G = { id: string; token: string; refresh: string; userId: string; skills: string[]; clientId: string };
  const connect = async (who: Any, skills: string[] | null, o: { readOnly?: boolean; client?: string } = {}): Promise<G> => {
    const verifier = randomBytes(32).toString("base64url");
    const mine = o.client ?? (await twinClient(P, clientId, ++twins)); // ORACLE-EDIT (HRAPI-FINAL-FIX): a client of its own per connection — asking the same client again with less HR consent now cuts the earlier connection (F4)
    const r = await AUTHZ.decideAuthorization({ response_type: "code", client_id: mine, redirect_uri: CB, state: "s", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }, { userId: who.id, tenantId: TA, allow: true, readOnly: o.readOnly === true, skills, ip: IP });
    const code = new URL(r.url).searchParams.get("code")!;
    const t = J(await (await TOK.POST(new Request("http://x/api/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": IP }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: mine, redirect_uri: CB, code_verifier: verifier }).toString() }))).text());
    const g = await P.mcpOAuthGrant.findFirst({ where: { tenantId: TA, userId: who.id }, orderBy: { createdAt: "desc" } });
    return { id: g.id, token: t.access_token, refresh: t.refresh_token, userId: who.id, skills: g.skills, clientId: mine };
  };
  let n = 0;
  const rpc = async (bearer: string, method: string, params: Any) => {
    const r: Response = await D.MCP.POST(new Request(`${origin}/api/v1/mcp`, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) }));
    return { st: r.status, body: J(await r.text()) };
  };
  const list = async (g: { token: string }): Promise<string[]> => ((await rpc(g.token, "tools/list", {})).body?.result?.tools ?? []).map((t: Any) => t.name);
  const call = async (g: { token?: string; raw?: string }, name: string, args: Any = {}) => {
    const r = await rpc((g.token ?? g.raw)!, "tools/call", { name, arguments: args });
    const s = r.body?.result?.structuredContent;
    return { st: r.st, err: s?.error?.code as string | undefined, msg: s?.error?.message as string | undefined, s, text: JSON.stringify(r.body?.result ?? r.body) };
  };
  /** the HR code behind the door, called as the MCP server calls it for a connection (second guard) */
  const inside = async (g: G, name: string, args: Any, conversationId?: string) => {
    const who = { id: g.userId };
    return J(await TOOLS.runTool({ tenantId: TA, actor: AIA.aiMemberActor(TA, g.userId, await mem(who)), systemId: sA, ...(conversationId ? { conversationId } : {}), external: { grantId: g.id, clientName: "Claude", channel: "mcp" } }, name, args));
  };
  const HRS = ["hr", "hr_time", "hr_payroll", "hr_settings"];
  const gPay = await connect(payer, HRS);
  const gHrOnly = await connect(payer, ["hr"]);
  const slip = { runId: runA, employeeId: E.e1, hrSystemId: sA };
  const slipArgs = { runId: runA, employeeId: E.e1 };

  // ── M1 ──
  {
    const kPay = await key("pay", HR_PAY);
    const a = { chat: await tool(payer, "hr_payslips_get", slipArgs), room: await tool(payer, "hr_payslips_get", slipArgs, { conv: await room(payer, [U.mgr]) }) };
    const viaKey = await call(kPay, "hr_payslips_get", slipArgs);
    const viaApp = await call(gPay, "hr_payslips_get", slip);
    const without = await call(gHrOnly, "hr_payslips_get", slip);
    const without2 = await inside(gHrOnly, "hr_payslips_get", slipArgs);
    const inRoom = await inside(gPay, "hr_payslips_get", slipArgs, await room(payer, [U.mgr]));
    const aud = (await P.auditLog.findMany({ where: { tenantId: TA, action: "hr.api.payslip.read", actorId: payer.id }, orderBy: { createdAt: "desc" } })) as Any[];
    ck("M1", {
      chat: a.chat.netSatang > 0, room: a.room.error === BR.HR_PRIVATE_CHAT_TH, key: viaKey.s?.netSatang > 0, app: !viaApp.err && viaApp.s?.netSatang === a.chat.netSatang, door: without.err === "not_in_connection", inner: without2.error === CON.HR_GRANT_SKILL_TH, appInRoom: inRoom.error === BR.HR_PRIVATE_CHAT_TH,
      audit: aud.some((x) => x.after?.viaGrantId === gPay.id) && aud.some((x) => !x.after?.viaGrantId), labor: !isErr(await inside(gHrOnly, "hr_labor_percent", { periodKey: "2026-06" })),
    }, JSON.stringify([a, viaKey.err, viaApp.msg, without.err, without2, inRoom, aud.map((x) => x.after)]).slice(0, 900));
  }
  // ── M2 ──
  {
    const args = { hrSystemId: sA };
    const at = (h: string) => new Date(`${today}T${h}:00+07:00`);
    await P.hrOtRequest.create({ data: { tenantId: TA, systemId: sA, employeeId: E.e1, date: new Date(`${today}T00:00:00Z`), startAt: at("18:00"), endAt: at("20:00"), minutes: 120, timing: "AFTER", reason: `qcWHY${tag}` } });
    const [ownR, appR] = [await tool(payer, "hr_ot_requests_list", args), await call(gPay, "hr_ot_requests_list", args)];
    const shared = await inside(gPay, "hr_ot_requests_list", args, await room(payer, [U.mgr]));
    const same = (x: Any, y: Any) => canon({ ...x, notice: 0 }) === canon({ ...y, notice: 0 });
    const guard = await inside(gPay, "hr_leaves_create", { employeeId: E.e1, policyId: polP, fromDate: addDay(today, 9), toDate: addDay(today, 9) }, await room(payer, [U.mgr]));
    ck("M2", { reason: JSON.stringify(ownR).includes(`qcWHY${tag}`) && same(ownR, appR.s) && !appR.s?.withheld, shared: isErr(shared) || (!!shared.withheld && !JSON.stringify(shared).includes(`qcWHY${tag}`)), write: guard.error === BR.HR_PRIVATE_CONTENT_TH }, JSON.stringify([ownR, appR.msg, shared, guard]).slice(0, 900));
  }
  // ── C1 C2 C3 ──
  {
    const ch = await CHOICE.skillChoicesFor(payer.id, TA);
    const hr = (ch.skills as Any[]).filter((s) => s.inHrGroup);
    const rest = (ch.skills as Any[]).filter((s) => !s.inHrGroup);
    const page = ch.base.tools + hr.filter((s) => HRS.includes(s.id)).reduce((a: number, s: Any) => a + s.tools, 0);
    const real = (await list(gPay)).length;
    const form = rd("src/app/oauth/authorize/ConsentForm.tsx");
    const by = Object.fromEntries(hr.map((s) => [s.id, `${s.desc} | ${s.descEn}`]));
    const staffChoices = ((await CHOICE.skillChoicesFor(U.staff.id, TA)).skills as Any[]).map((s) => s.id);
    ck("C1", {
      ids: HRS.every((x) => hr.some((s) => s.id === x)), off: hr.every((s) => !s.defaultOn) && !ch.defaults.some((x: string) => CON.isHrSkillId(x)), others: rest.some((s) => s.defaultOn) && rest.every((s) => !s.descEn),
      text: /เงินเดือน/.test(by.hr_payroll) && /Salaries/.test(by.hr_payroll) && /เหตุผล/.test(by.hr_time) && /reasons/.test(by.hr_time) && [/สลิปเงินเดือน/, /หนังสือรับรอง/, /ใบเตือน/, /เหตุผล/, /เวลาเข้าออก/, /เพื่อนร่วมงาน/].every((x) => x.test(CON.HR_CONSENT_TEXT.hr_self.th)) /* ORACLE-EDIT (HRAPI-INT-2B): the text names everything hr_me_* reads */, number: page === real,
      form: form.includes('data-testid="oauth-consent-skill-group-hr"') && form.includes("HR_CONSENT_NOTICE.th") && form.includes("HR_CONSENT_NOTICE.en") && /ส่งออกจากเลขา/.test(CON.HR_CONSENT_NOTICE.th) && !/setPicked[^;]*inHrGroup/.test(form), staff: staffChoices.includes("hr_self") && !staffChoices.includes("hr_payroll"),
    }, JSON.stringify([page, real, by, ch.defaults, staffChoices]).slice(0, 900));
    const [none, staffTry, markOnly] = [await connect(payer, null), await connect(U.staff, ["hr_payroll", "hr_self", "hr_nope"]), await connect(payer, [MARK, "knowledge"])];
    ck("C2", { none: !none.skills.some((x) => x.startsWith("hr")), picked: gPay.skills.includes(MARK) && HRS.every((x) => gPay.skills.includes(x)), alone: canon(gHrOnly.skills.filter((x) => x.startsWith("hr")).sort()) === canon(["hr", MARK].sort()), staff: canon([...staffTry.skills].sort()) === canon(["hr_self", MARK].sort()), mark: canon(markOnly.skills) === canon(["knowledge"]), noneList: !(await list(none)).some((x) => x.startsWith("hr_")) }, JSON.stringify([none.skills, gPay.skills, gHrOnly.skills, staffTry.skills, markOnly.skills]));
    const old = await connect(payer, HRS);
    const out: Any[] = [];
    for (const skills of [null, ["hr", "hr_payroll", "knowledge"]]) {
      await P.$executeRawUnsafe(`UPDATE "McpOAuthGrant" SET "skills" = $1::jsonb WHERE "id" = $2`, skills === null ? null : JSON.stringify(skills), old.id);
      const names = await list(old);
      const [a, b, c] = [await call(old, "hr_payslips_get", slip), await call(old, "hr_who_is_on_today", {}), await inside(old, "hr_units_list", {})];
      const view = ((await GRANTS.listConnections(TA, { userId: payer.id, role: "MANAGER" })) as Any[]).find((x) => x.id === old.id);
      out.push({ hr: names.filter((x) => x.startsWith("hr_") || x === "pending_leaves").length, kb: names.includes("kb_list_articles"), a: a.err, b: b.err, c: c.error === CON.HR_GRANT_SKILL_TH, systems: view?.systems });
    }
    ck("C3", { all: out.every((x) => x.hr === 0 && x.kb && x.a === "not_in_connection" && x.b === "not_in_connection" && x.c), view: out[0].systems === null && !out[1].systems.some((x: string) => /บุคคล|พนักงาน/.test(x)), viewNew: ((await GRANTS.listConnections(TA, { userId: payer.id, role: "MANAGER" })) as Any[]).find((x) => x.id === gPay.id).systems.length === 4, settings: rd("src/app/app/settings/api/OAuthConnections.tsx").includes("ยกเว้นงานบุคคล") }, JSON.stringify(out));
  }
  // ── V1 ──
  {
    const g = await connect(branch, HRS);
    const args = { hrSystemId: sA };
    const [app, own, boss] = [await call(g, "hr_employees_list", args), await tool(branch, "hr_employees_list", args), await tool(U.owner, "hr_employees_list", args)];
    const ids = (r: Any) => ((r?.rows ?? []) as Any[]).map((x) => x.id ?? x.employeeId).sort();
    const names = await list(g);
    const p = await call(g, "hr_payslips_get", slip);
    ck("V1", { same: ids(app.s).length > 0 && canon(ids(app.s)) === canon(ids(own)), narrower: ids(app.s).length < ids(boss).length && ids(app.s).includes(E.e2) && !ids(app.s).includes(E.e1), noPay: !names.some((x) => x !== "hr_pay_adjustments_create" /* ORACLE-EDIT (HRAPI-INT-2B): ticket 8 — the request form needs only the request key, a manager may file; amounts from the wage stay hidden */ && /^hr_(payslips|salary|pay_adjustments|bank_files|filings|payroll_runs_(list|get|employee))/.test(x)) && names.includes("hr_employees_list"), slip: p.err === "not_in_connection" || p.err === "not_allowed" }, JSON.stringify([ids(app.s), ids(own), ids(boss).length, p.err, app.msg]));
  }
  // ── W1 W2 ──
  {
    const e = await emp();
    const name = (await P.hrEmployee.findUnique({ where: { id: e } })).name as string;
    const r = await call(gPay, "hr_employees_offboard", { employeeId: e, reasonCode: "TERMINATED", hrSystemId: sA });
    const row = await prop(r.s?.proposalId ?? "");
    const item = ((await INBOX.inboxForUser(payer.id, { tenantId: TA, take: 100 })) as Any[]).find((x) => x.id === row?.id);
    const full = await INBOX.inboxProposalFull(TA, await mem(payer), payer.id, row?.id ?? "");
    const dtoRow = item ? DTO.inboxItemDto(item) : null;
    const other = await D.PROPS.executeProposal(await mem(U.owner), { tenantId: TA }, row?.id ?? "", { userId: U.owner.id, confirm2x: true });
    const ownersBox = ((await INBOX.inboxForUser(U.owner.id, { tenantId: TA, take: 100 })) as Any[]).some((x) => x.id === row?.id);
    const [st, second] = [await status(row?.id ?? ""), await D.PROPS.executeProposal(await mem(payer), { tenantId: TA }, row?.id ?? "", { userId: payer.id })];
    const done = await D.PROPS.executeProposal(await mem(payer), { tenantId: TA }, row?.id ?? "", { userId: payer.id, confirm2x: true });
    const names = await list(gPay);
    const grant = await P.mcpOAuthGrant.findUnique({ where: { id: gPay.id } });
    ck("W1", {
      head: r.s?.summary === "สิ้นสุดการจ้าง" && !r.text.includes(name.split(" ")[0]!), hidden: !/เลิกจ้าง|วันสุดท้าย|เงินเดือน|PIN/.test(r.text), card: /เหตุผล: เลิกจ้าง/.test(row?.summary) && row.summary.split("\n").length > 5, full: full?.summary === row?.summary,
      payload: row?.payload?.requestedByUserId === payer.id && row?.payload?.viaGrantId === gPay.id && !row?.payload?.proposedByKeyId, room: row?.conversationId === grant?.conversationId, box: item?.origin?.kind === "external_app" && item?.requiresFullView === true && item?.canApprove === true && dtoRow?.kindLabel === "สิ้นสุดการจ้าง",
      other: !other.ok && !ownersBox && st === "PENDING", second: second.needsSecondConfirm === true, person: done.ok && (await P.hrEmployee.findUnique({ where: { id: e } })).active === false, noConfirmTool: !names.some((x) => /confirm_proposal|approve_proposal|execute/.test(x)),
    }, JSON.stringify([r.s, row?.payload, item, other, done]).slice(0, 1200));
    const sh = (await P.hrShift.create({ data: { tenantId: TA, systemId: sA, name: `กะร่าง ${tag}`, startMin: 600, endMin: 1080, breakMin: 60 } })).id as string;
    const e2 = await emp();
    const n2 = (await P.hrEmployee.findUnique({ where: { id: e2 } })).name as string;
    const d = await call(gPay, "hr_draft_roster", { from: addDay(today, 1), to: addDay(today, 2), hrSystemId: sA, entries: [{ employeeId: e2, date: addDay(today, 1), shiftId: sh }] });
    const dRow = await prop(d.s?.proposalId ?? "");
    const mine = await tool(payer, "hr_draft_roster", { from: addDay(today, 3), to: addDay(today, 4), hrSystemId: sA, entries: [{ employeeId: e2, date: addDay(today, 3), shiftId: sh }] });
    ck("W2", { head: d.s?.summary === "ร่างตารางกะ" && !d.text.includes(n2) && typeof d.s.skippedCount === "number", card: dRow?.summary?.includes(n2.split(" ")[0]), inApp: /ร่างตารางกะ 1 ช่อง/.test(mine.summary ?? "") }, JSON.stringify([d.s, d.msg, mine]).slice(0, 700));
  }
  // ── R1 ──
  {
    const g = await connect(payer, HRS, { readOnly: true });
    const names = await list(g);
    const writes = BR.hrToolInfos().filter((t: Any) => t.write).map((t: Any) => t.name) as string[];
    const args = { employeeId: E.e1, policyId: polP, fromDate: addDay(today, 9), toDate: addDay(today, 9) };
    const n0 = await P.aiProposal.count({ where: { tenantId: TA } });
    const [door, inner] = [await call(g, "hr_leaves_create", args), await inside(g, "hr_leaves_create", args, await W.chat(payer))];
    ck("R1", { reads: names.includes("hr_payslips_get"), none: !names.some((x) => writes.includes(x)), control: (await list(gPay)).some((x) => writes.includes(x)), door: door.err === "insufficient_scope", inner: inner.error === CON.HR_GRANT_READ_ONLY_TH, nothing: (await P.aiProposal.count({ where: { tenantId: TA } })) === n0 }, JSON.stringify([door.err, inner]));
  }
  // ── S1 ──
  const gSelf = await connect(U.staff, ["hr_self"]);
  {
    const [r, w] = [await call(gSelf, "hr_me_qs_get", {}), await call(gSelf, "hr_me_qs_save", { day: "2033-01-01", hrSystemId: sA })];
    const row = await prop(w.s?.proposalId ?? "");
    const ownerTry = await BR.hrOpPreClaim({ tenantId: TA, proposalId: row?.id, userId: U.owner.id, role: "OWNER" }, row?.kind, row?.payload);
    const seen = await D.PROPS.executeProposal(await mem(U.owner), { tenantId: TA }, row?.id ?? "", { userId: U.owner.id, confirm2x: true });
    const ok = await D.PROPS.executeProposal(await mem(U.staff), { tenantId: TA }, row?.id ?? "", { userId: U.staff.id, confirm2x: true });
    const byKey = await call(await key("self", [...W.FULL, "hr.self.use"]), "hr_me_qs_get", {});
    ck("S1", { read: r.s?.employeeId === E.eS && r.s?.netSatang === 100, payload: row?.payload?.requestedByUserId === U.staff.id && row?.payload?.viaGrantId === gSelf.id, owner: ownerTry === BR.HR_SELF_ONLY_TH && !seen.ok, self: ok.ok && canon(ran) === canon([U.staff.id]), key: !!byKey.err, only: (await list(gSelf)).filter((x) => x.startsWith("hr_")).every((x) => x.startsWith("hr_me_")) }, JSON.stringify([r.msg, r.s, w.s, w.msg, ownerTry, ok, byKey.err]));
  }
  // ── L1 ──
  {
    await P.mcpCallLog.deleteMany({ where: { tenantId: TA } });
    const say = `qcSAID${tag}`;
    const k = await key("log", [...W.FULL, "hr.leave.request", "hr.leave.decide"]);
    const lv = { employeeId: E.e1, policyId: polP, fromDate: addDay(today, 12), toDate: addDay(today, 12), hrSystemId: sA, intent: say };
    await call(gPay, "hr_payslips_get", { ...slip, intent: say });
    await call(gPay, "hr_leaves_create", lv);
    await call(gSelf, "hr_me_qs_get", { intent: say });
    await call(gPay, "hr_shifts_list", { hrSystemId: sA, intent: say });
    const { hrSystemId: _h, ...lvKey } = lv;
    await call(k, "hr_leaves_create", lvKey);
    const boom = [await call(k, "hr_qs_boom_secret", { intent: say }), await call(k, "hr_qs_boom_plain", { intent: say })];
    const logs = (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[];
    const of = (t: string, oauth: boolean) => logs.find((x) => x.tool === t && (x.apiKeyId === null) === oauth);
    const hush = (x: Any, m: string) => !!x && canon(x.argsJson) === canon({ _masked: m }) && x.intent && !String(x.intent).includes(say);
    const cases = (await P.supportCase.findMany({ where: { tenantId: TA }, include: { messages: true } })) as Any[];
    const caseOf = (t: string) => JSON.stringify(cases.find((c) => c.subject.includes(t)) ?? null);
    const slipLog = of("hr_payslips_get", true);
    ck("L1", {
      pay: hush(slipLog, "hr_payroll"), who: slipLog?.oauthGrantId === gPay.id && slipLog?.userId === payer.id && slipLog?.oauthClientId === gPay.clientId, priv: hush(of("hr_leaves_create", true), "hr_private"), self: hush(of("hr_me_qs_get", true), "hr_payroll") /* ORACLE-EDIT (HRAPI-INT-2B): self-service counts as pay (ticket 10) — nothing kept, only the marker text differs */, key: hush(of("hr_leaves_create", false), "hr_private"),
      plain: String(of("hr_shifts_list", true)?.intent).includes(say) && JSON.stringify(of("hr_shifts_list", true)?.argsJson).includes("hrSystemId"), boom: boom.every((x) => x.err === "internal_error"), secretCase: caseOf("hr_qs_boom_secret") !== "null" && !caseOf("hr_qs_boom_secret").includes(say), plainCase: caseOf("hr_qs_boom_plain").includes(say),
    }, JSON.stringify([logs.map((x) => [x.tool, x.apiKeyId ? "key" : "app", x.argsJson, x.intent]), boom.map((x) => x.err), cases.map((c) => c.subject)]).slice(0, 1200));
  }
  // ── D1 ──
  {
    const g = await connect(payer, HRS);
    const args = { employeeId: E.e1, policyId: polP, fromDate: addDay(today, 14), toDate: addDay(today, 14) };
    const a = await call(g, "hr_leaves_create", { ...args, hrSystemId: sA });
    await GRANTS.revokeConnection(TA, g.id, { userId: payer.id, role: "MANAGER" });
    const ra = await D.PROPS.executeProposal(await mem(payer), { tenantId: TA }, a.s?.proposalId ?? "", { userId: payer.id, confirm2x: true });
    const k = await key("dead", [...W.FULL, "hr.leave.request", "hr.leave.decide"]);
    const mk = async (d: number) => (await call(k, "hr_leaves_create", { ...args, fromDate: addDay(today, d), toDate: addDay(today, d) })).s?.proposalId as string;
    const [b, c] = [await mk(15), await mk(16)];
    const boss = (id: string) => D.PROPS.executeProposal({ role: "OWNER", unitAccess: [], permissions: {} }, { tenantId: TA }, id, { userId: U.owner.id, confirm2x: true });
    await P.apiKey.update({ where: { id: k.id }, data: { scopesJson: ["hr.employee.read"] } });
    const rc = await boss(c);
    await P.apiKey.update({ where: { id: k.id }, data: { revokedAt: new Date() } });
    const rb = await boss(b);
    const refusals = async (id: string) => P.auditLog.count({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: id } });
    ck("D1", {
      app: !ra.ok && ra.note === (await KRP.originRevokedNote(TA, (await prop(a.s?.proposalId)).conversationId)) && /ตัดการเชื่อม/.test(ra.note) && (await status(a.s.proposalId)) === "PENDING" && (await refusals(a.s.proposalId)) === 0,
      key: !rb.ok && /เพิกถอน/.test(rb.note) && rb.note === (await KRP.originRevokedNote(TA, (await prop(b)).conversationId)) && (await status(b)) === "PENDING" && (await refusals(b)) === 0, scope: !rc.ok && /หมดสิทธิ์/.test(rc.note) && (await status(c)) === "PENDING" && (await refusals(c)) === 1,
    }, JSON.stringify([ra, rb, rc]));
  }
  // ── O1 ──
  {
    const LINE = "ตัดการเชื่อมต่อผู้ช่วยภายนอก";
    const person = async (t: string) => {
      const who = await W.mk(t, "STAFF", [], { "ai.chat.send": true });
      const id = await emp({ linkedUserId: who.id });
      return { who, id, g: await connect(who, ["hr_self"]) };
    };
    const [cut, keep] = [await person("socut"), await person("sokeep")];
    const off = async (id: string, revokeAccess: boolean) => { const p = await tool(U.owner, "hr_employees_offboard", { employeeId: id, reasonCode: "RESIGNED", revokeAccess }); return { p, card: (await prop(p.proposalId))?.summary as string, r: await confirm(U.owner, p.proposalId) }; };
    const alive = async (g: G) => (await rpc(g.token, "ping", {})).st;
    const before = [await alive(cut.g), await alive(keep.g)];
    const [a, b] = [await off(cut.id, true), await off(keep.id, false)];
    const gr = (id: string) => P.mcpOAuthGrant.findUnique({ where: { id } }) as Promise<Any>;
    const [ga, gb] = [await gr(cut.g.id), await gr(keep.g.id)];
    // the cut fails inside the write (the database refuses this one row)
    const stuck = await person("sostuck");
    let undo = await blockRevoke(P, stuck.g.id, tag);
    let held: Any, staffHeld: Any;
    const accepted = async (id: string) => !!(await P.membership.findFirst({ where: { tenantId: TA, userId: id } })).acceptedAt;
    const mid = async (id: string) => (await P.membership.findFirst({ where: { tenantId: TA, userId: id }, select: { id: true } })).id as string;
    try {
      const o = await off(stuck.id, true);
      held = { r: o.r, active: (await P.hrEmployee.findUnique({ where: { id: stuck.id } })).active, accepted: await accepted(stuck.who.id), revoked: !!(await gr(stuck.g.id)).revokedAt, alive: await alive(stuck.g) };
      const threw = await STAFF.revokeStaffAccess({ tenantId: TA, actorUserId: U.owner.id, membershipId: await mid(stuck.who.id) }).then((r: Any) => !r.ok, () => true);
      staffHeld = { threw, accepted: await accepted(stuck.who.id), revoked: !!(await gr(stuck.g.id)).revokedAt };
    } finally { await undo(); }
    ck("O1", {
      before: before.join() === "200,200", cut: a.r.ok && !!ga.revokedAt && ga.revokeReason === "membership_removed" && (await alive(cut.g)) === 401, card: a.card?.includes(LINE) && !a.card.includes(`${LINE}แล้ว`), kept: b.r.ok && !gb.revokedAt && (await alive(keep.g)) === 200 && !b.card?.includes(LINE),
      atomic: held.r.ok === false && held.active && held.accepted && !held.revoked && held.alive === 200 && staffHeld.threw && staffHeld.accepted && !staffHeld.revoked,
    }, JSON.stringify([before, a, ga?.revokeReason, b.r, gb?.revokedAt, held, staffHeld]).slice(0, 1100));
  }
  // ── O2 O3 G1 G2 G3 L3 (HRAPI-FINAL-FIX) ──
  {
    const st = async (g: G) => (await rpc(g.token, "ping", {})).st;
    const refreshed = async (g: G) => (await TOK.POST(new Request("http://x/api/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": IP }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: g.refresh, client_id: g.clientId }).toString() }))).status as number;
    const row = (g: G) => P.mcpOAuthGrant.findUnique({ where: { id: g.id } }) as Promise<Any>;
    const who = async (t: string) => { const w = await W.mk(t, "STAFF", [], { "ai.chat.send": true }); return { w, e: await emp({ linkedUserId: w.id }), g: await connect(w, ["hr_self"]) }; };
    const member = async (id: string) => (await P.membership.findFirst({ where: { tenantId: TA, userId: id }, select: { id: true } })).id as string;
    const back = async (id: string) => STAFF.restoreStaffAccess({ tenantId: TA, actorUserId: U.owner.id, membershipId: await member(id) });
    const link = (e: string, id: string) => P.hrEmployee.update({ where: { id: e }, data: { linkedUserId: id, active: true, employmentStatus: "ACTIVE" } });
    const [x, y] = [await who("so2off"), await who("so2staff")];
    const p = await tool(U.owner, "hr_employees_offboard", { employeeId: x.e, reasonCode: "RESIGNED", revokeAccess: true });
    const offed = await confirm(U.owner, p.proposalId);
    const removed = await STAFF.revokeStaffAccess({ tenantId: TA, actorUserId: U.owner.id, membershipId: await member(y.w.id) });
    const cut = [await row(x.g), await row(y.g)].map((r) => r.revokeReason);
    const aud = await P.auditLog.count({ where: { tenantId: TA, action: "mcp.oauth.revoke", targetId: { in: [x.g.id, y.g.id] } } });
    const restored = [await back(x.w.id), await back(y.w.id)];
    for (const z of [x, y]) await link(z.e, z.w.id);
    const old = [await st(x.g), await st(y.g), await refreshed(x.g), await refreshed(y.g)];
    const old2 = [await inside(x.g, "hr_me_get", {}), await inside(y.g, "hr_me_get", {})];
    // as an earlier release could leave it: the person was removed, the row was not cut
    const reopen = async (g: G) => { await P.$executeRawUnsafe(`UPDATE "McpOAuthGrant" SET "revokedAt" = NULL, "createdAt" = now() - interval '2 days' WHERE "id" = $1`, g.id); await P.$executeRawUnsafe(`UPDATE "McpOAuthToken" SET "revokedAt" = NULL WHERE "grantId" = $1`, g.id); };
    await reopen(x.g); await reopen(y.g);
    const ghost = [await st(x.g), await refreshed(y.g)];
    const buried = [await row(x.g), await row(y.g)].every((r) => !!r.revokedAt);
    const fresh = await connect(x.w, ["hr_self"]);
    const again = await call(fresh, "hr_me_get", {});
    ck("O2", { off: offed.ok && removed.ok, cut: canon(cut) === canon(["membership_removed", "membership_removed"]), aud: aud === 2, restored: restored.every((r: Any) => r.ok), old: canon(old) === canon([401, 401, 400, 400]), inner: old2.every((r) => r.error === CON.HR_GRANT_SKILL_TH), ghost: canon(ghost) === canon([401, 400]) && buried, fresh: !again.err }, JSON.stringify([offed, removed, cut, aud, restored, old, old2, ghost, buried, again.msg]).slice(0, 1200));

    const z = await W.mk("so3", "STAFF", [], { "ai.chat.send": true });
    const zs = [await connect(z, ["hr_self"]), await connect(z, ["hr_self"]), await connect(z, ["hr_self"])];
    const undo = await blockRevoke(P, zs[1]!.id, tag);
    let n3: Any;
    try { n3 = await GRANTS.revokeUserGrants(null, z.id, { actorId: z.id, reason: "account_deleted" }); } finally { await undo(); }
    const live = (await Promise.all(zs.map(row))).map((r) => !r.revokedAt);
    ck("O3", { count: canon(n3) === canon({ revoked: 2, failed: 1 }), rows: canon(live) === canon([false, true, false]) }, JSON.stringify([n3, live]));
    await P.$executeRawUnsafe(`DELETE FROM "OpsEvent" WHERE "source" = 'oauth' AND "detail" LIKE $1`, `%${zs[1]!.id}%`);

    // G1
    await P.membership.updateMany({ where: { tenantId: W.TB, userId: U.ownerB.id }, data: { permissions: {} } });
    const foreign = await P.mcpOAuthGrant.create({ data: { ...(await row(gPay)), id: undefined, tenantId: W.TB, userId: payer.id, conversationId: null, skills: gPay.skills } });
    const others = await connect(U.owner, HRS);
    const dead = await connect(payer, HRS);
    await GRANTS.revokeConnection(TA, dead.id, { userId: payer.id, role: "MANAGER" });
    const try1 = async (id: string) => [await inside({ ...gPay, id }, "hr_payslips_get", slipArgs), await inside({ ...gPay, id }, "hr_who_is_on_today", {}), await inside({ ...gPay, id }, "hr_leaves_create", { employeeId: E.e1, policyId: polP, fromDate: addDay(today, 9), toDate: addDay(today, 9) }, await W.chat(payer))];
    const r1 = { foreign: await try1(foreign.id), others: await try1(others.id), dead: await try1(dead.id), none: await try1("cqcnotreal0001") };
    ck("G1", { all: Object.values(r1).every((l) => l.every((r) => r.error === CON.HR_GRANT_SKILL_TH)), control: !isErr(await inside(gPay, "hr_payslips_get", slipArgs)) }, JSON.stringify(r1).slice(0, 900));

    // G2
    const c = (await connect(payer, HRS)).clientId;
    const res: Record<string, Any> = {};
    const step = async (k: string, skills: string[], o: Any, wantCut: boolean) => {
      const a = await connect(payer, ["hr", "hr_payroll", "knowledge"], { client: c });
      const b = await connect(o.who ?? payer, skills, { client: o.client ?? c, readOnly: o.readOnly });
      const [ra, rb] = [await row(a), await row(b)];
      const tok = [await st(a), await refreshed(a)];
      const audited = await P.auditLog.count({ where: { tenantId: TA, action: "mcp.oauth.revoke", targetId: a.id } });
      res[k] = wantCut ? ra.revokeReason === "hr_consent_narrowed" && canon(tok) === canon([401, 400]) && !rb.revokedAt && audited === 1 : !ra.revokedAt && tok[0] === 200 && !rb.revokedAt;
      await P.mcpOAuthGrant.updateMany({ where: { id: { in: [a.id, b.id] } }, data: { revokedAt: new Date() } });
    };
    await step("less", ["hr", "knowledge"], {}, true);
    await step("none", ["knowledge"], {}, true);
    await step("readOnly", ["hr", "hr_payroll", "knowledge"], { readOnly: true }, true);
    await step("same", ["hr", "hr_payroll"], {}, false);
    await step("more", ["hr", "hr_payroll", "hr_time"], {}, false);
    await step("otherClient", ["knowledge"], { client: (await connect(payer, ["knowledge"])).clientId }, false);
    // HRAPI-INT-3 (X6) ▸ the app was removed and added again: a new client id, the same name and callback host = the same app; another name = another app (step otherClient)
    const newId = await twinClient(P, c, 900, true);
    await step("registeredAgain", ["knowledge"], { client: newId }, true);
    await step("registeredAgainSame", ["hr", "hr_payroll"], { client: newId }, false);
    await step("otherPerson", ["knowledge"], { who: U.owner }, false);
    ck("G2", res, JSON.stringify(res));

    // G3
    const v = await W.mk("sg3", "MANAGER", ["*"], { "hr.payroll.read": true });
    const gv = await connect(v, HRS);
    const ok1 = await call(gv, "hr_payslips_get", slip);
    await P.membership.updateMany({ where: { tenantId: TA, userId: v.id }, data: { permissions: {} } });
    const [no1, in1] = [await call(gv, "hr_payslips_get", slip), await inside(gv, "hr_payslips_get", slipArgs)];
    const demoted = await STAFF.revokeStaffAccess({ tenantId: TA, actorUserId: U.owner.id, membershipId: await member(v.id) });
    const gone = await call(gv, "hr_payslips_get", slip);
    ck("G3", { before: !ok1.err, right: !!no1.err && isErr(in1) && !no1.text.includes("netSatang"), removed: demoted.ok && gone.st === 401 }, JSON.stringify([ok1.msg, no1.err, in1, gone.st]));

    // L3
    await P.mcpCallLog.deleteMany({ where: { tenantId: TA } });
    const said = `qcMADEUP${tag}`;
    const k = await key("l3");
    for (const name of ["hr_salary_update", "HR-Pay-Set", "hrSalaryUpdate", "zz_salary_update"]) for (const g of [gPay, k]) await call(g, name, { employeeId: E.e1, baseSalarySatang: 3_500_000, intent: said });
    const logs = (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[];
    const keeps = (n: string) => logs.filter((l) => l.tool === n).map((l) => JSON.stringify([l.argsJson, l.intent]));
    ck("L3", { all: logs.length === 8 && logs.every((l) => l.errorCode === "unknown_tool"), hidden: ["hr_salary_update", "HR-Pay-Set", "hrSalaryUpdate"].every((n) => keeps(n).length === 2 && keeps(n).every((t) => !t.includes("3500000") && !t.includes(said) && !t.includes(E.e1))), control: keeps("zz_salary_update").every((t) => t.includes("3500000") && t.includes(said)) }, JSON.stringify(logs.map((l) => [l.tool, l.errorCode, l.argsJson, l.intent])).slice(0, 900));
  }
  // ── T1 ──
  {
    const actor = AIA.aiMemberActor(TA, U.owner.id, await mem(U.owner));
    const send = async (name: string, args: Any) => { const p = await tool(U.owner, name, args); const r = await TEACH.rejectWithNote({ tenantId: TA, actor }, p.proposalId, { note: `ข้อความตีกลับ ${tag} ${name}`, remember: "RULE" }); return { p, r, s: await P.aiTrainingSample.findFirst({ where: { tenantId: TA, proposalId: p.proposalId } }), l: await P.aiLesson.findFirst({ where: { tenantId: TA, kind: (await prop(p.proposalId))?.kind } }) }; };
    const secret = await send("hr_leaves_create", { employeeId: E.e1, policyId: polP, fromDate: addDay(today, 18), toDate: addDay(today, 18) });
    const facts = await P.aiMemory.count({ where: { tenantId: TA } });
    const plain = await send("hr_qs_code", { acct: "55" });
    ck("T1", { secret: secret.r.ok && !secret.r.memoryId && secret.s === null && !secret.l && facts === 0, plain: plain.r.ok && !!plain.r.memoryId && plain.s?.editedReply?.includes("ข้อความตีกลับ") && canon(plain.s.stepsJson) === canon({ before: null, after: null }) && plain.l?.example === "", kinds: ["hr.payrollRuns.confirmBranch", "hr.notes.create", "hr.unknown.op", "hr_flag_pattern"].every(BR.isHrSecretKind) && !BR.isHrSecretKind("hr.roster.generate") && !BR.isHrSecretKind("kanban.cards.create") }, JSON.stringify([secret.p, secret.r, secret.s?.editedReply, secret.l, plain.p, plain.r, plain.s?.editedReply]).slice(0, 900));
  }
  // ── I1 ──
  {
    const acct = "0123456780";
    const p = await tool(U.owner, "hr_qs_code", { acct });
    const other = await P.aiProposal.create({ data: { tenantId: TA, conversationId: await W.chat(U.owner), kind: "kanban_create_card", summary: `การ์ด ${acct}`, payload: {}, expiresAt: new Date(Date.now() + 3_600_000) } });
    const box = (await INBOX.inboxForUser(U.owner.id, { tenantId: TA, take: 100 })) as Any[];
    const [row, ctl] = [box.find((x) => x.id === p.proposalId), box.find((x) => x.id === other.id)];
    const m = await mem(U.owner);
    const full = await INBOX.inboxProposalFull(TA, m, U.owner.id, p.proposalId);
    ck("I1", { fixture: (await prop(p.proposalId)).summary.length < 120, row: !row.summary.includes(acct) && row.requiresFullView === true && !row.origin, gate: (await INBOX.needsFullView(TA, m, U.owner.id, p.proposalId)) === true, full: full.summary.includes(acct), other: !ctl.summary.includes(acct) && ctl.requiresFullView === false && (await INBOX.needsFullView(TA, m, U.owner.id, other.id)) === false }, JSON.stringify([row, ctl?.requiresFullView, full]).slice(0, 700));
  }
}

function statics(): void {
  const [pc, fc, ac, web] = [rd("apps/mobile/src/components/chat/ProposalCard.tsx"), rd("apps/mobile/src/components/secretary/FullCardSheet.tsx"), rd("apps/mobile/src/components/secretary/ApprovalCard.tsx"), rd("src/components/app-shell/AiChat.tsx")];
  const card = web.slice(web.indexOf("allProposals.map("));
  ck("U1", {
    label: DTO.kindLabelsOf("hr.employees.offboard").kindLabel === "สิ้นสุดการจ้าง" && DTO.kindLabelsOf("hr_draft_roster").kindLabel === "ร่างตารางกะ" && !DTO.kindLabelsOf("kanban.cards.create").kindLabel,
    chat: /isNeutralTwoStep\(proposal\.kind\) \? `ผู้ช่วยขอยืนยันสองชั้น/.test(pc) && pc.includes("ผู้ช่วยขอยืนยันการลบ/ยกเลิกถาวร"), sheet: /neutral \? t\("sec\.room\.c2\.bodyNeutral"/.test(fc) && fc.includes('t("sec.room.c2.body")'), tag: ac.includes('"sec.room.ap.cls.twoStep"') && ac.includes('"ต้องยืนยันอีกครั้งเพื่อดำเนินการ"'),
    words: ["th", "en"].every((l) => { const s = rd(`apps/mobile/src/i18n/${l}.ts`); return s.includes('"sec.room.c2.bodyNeutral"') && s.includes('"sec.room.ap.cls.twoStep"'); }) && rd("apps/mobile/src/i18n/th.ts").includes("ยืนยันอีกครั้งเพื่อดำเนินการ: {job}"),
    below: card.indexOf("whitespace-pre-wrap break-words text-sm\">{p.summary}") > 0 && card.indexOf("onConfirm(p)") > card.indexOf("{p.summary}") && !/sticky|line-clamp|truncate/.test(card.slice(0, card.indexOf("onConfirm(p)"))),
  });
}

let crashed = "";
try { statics(); await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
for (const t of D.fx.tenants) for (const x of ["SupportMessage", "SupportCase", "AiTrainingSample", "AiLesson", "AiMemory", "McpOAuthToken", "McpOAuthCode", "McpOAuthGrant", "McpCallLog"]) await D.fx.rawRows(`DELETE FROM "${x}" WHERE "tenantId" = $1`, t).catch(() => null);
if (clientId) await P.mcpOAuthClient.deleteMany({ where: { clientId: { startsWith: clientId } } });
await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1 OR "key" LIKE $2`, "oauth:%198.51.100.77%", `oauth:%${clientId || "∅"}%`);
const left = await D.close();
const cl = await P.mcpOAuthClient.count({ where: { clientId: { startsWith: clientId || "∅" } } });
if (cl) left.push(`McpOAuthClient=${cl}`);
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
