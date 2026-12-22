// QC — HRAPI-INT-2B: what only exists once main's OAuth connections and all 186 HR ops are together — the real hr_me_* tools through a connected app, what any outside caller gets back,
//   the call log of every tool on both lanes, HR requests in the shared approvals tools, the old hand-written tools without a conversation, and the wording of the key bundles.
//   Real path: DCR route → decideAuthorization → token route → POST /api/v1/mcp with the access token.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-int2b.mts
import { createHash, randomBytes } from "node:crypto";
import { type Any, type Base, type Sev, addDay, canon, dbDate, errText, failedKeys, makeRegistry, qc4Env, rd } from "./qc-hr-lib.mjs";
import { isErr, J, openDoors } from "./qc-hr-api-fix-lib.mjs";
import { twinClient } from "./qc-hr-api-connect-lib.mjs";

const SUITE = "qc-hr-api-int2b";
const CHECKS = `
C1|[db] an app connected with the HR self-service topic: the list holds every hr_me_* tool and nothing else of HR · it reads the person's own leave and slips · it files a request that only that person can confirm, and it runs as that person
C2|[db] hr_me_* is closed at the MCP door and again inside HR code for a connection without that topic, with other HR topics only, with the topic but no consent mark, and for one made before topics existed
A1|[db] what an outside caller (key or connected app) gets after proposing is the name of the work only: no leave type, note title, colleague, employee, amount or balance · the person's own card is whole
A2|[pure] every op of the registry: name only for outside callers, own private work = head of the card in the app, everything else = the whole card
L1|[db] call log of all HR tools, once by a key and once by a connected app: pay, private and self-service tools (judged here from the declarations) keep neither arguments nor the typed request, every other tool keeps both · the connection rows keep connection, client and person
L2|[db] the MCP layer itself breaks on the connection path: a support case opens, without what the user typed (main keeps it out for every connection), and the call log keeps it for a plain tool only
H1|[db] pending_leaves, hr_leave_balance, hr_labor_percent without a conversation: connected app without the HR topic refused, with it answered, disconnected app refused · in a room with other people refused for everybody · in the app without a conversation answered as before
P1|[db] approvals_pending: a connection without the HR topic is told only the other requests (count, ids, dates, amounts), also when self-service is ticked · with the HR or the time topic, and for people in the app, everything
P2|[db] approval_decide by a connection without the HR topic: the answer for an HR request (by id or by words) is the same as for something that does not exist, and confirming it never decides an HR request · an ordinary request still works · with the topic it finds the HR request
B1|[pure] key bundles with the switch on: every scope an op asks for is in a bundle the screen offers · with the switch off the three new ones stay hidden (today)
B2|[pure] the texts of the new bundles are true for the final registry: what a key does by itself, what it only proposes, and that files can be downloaded · Thai and English · the pay consent names account numbers and national ids
K1|[db] hr_api_keys_list and hr_api_keys_revoke never return a key, its start or its hash, and no HR tool can issue one
N1|[pure] numbers and channels stated in the docs are those of the registry: 186 ops, 182 tools
Z1|no residue
`.trim().split("\n").map((l) => { const [id, t] = l.split("|"); return [`APINT2B-${id}`, "HRAPI-INT-2B", "CRITICAL" as Sev, "GREEN" as Base, t!] as const; });
const { chk, finish } = makeRegistry(SUITE, "APINT2B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 2000));
await qc4Env(SUITE);
const imp = async (p: string) => (await import(p)) as Any;
const D = await openDoors(SUITE, "qc-hr-apint2b-");
const { P, tag, BR } = D;
const OPS = (await imp("@/lib/modules/hr/api/registry")).HR_OPS as Any[];
const [SK, TOOLS, AIA, AUTHZ, TOK, DCR, CFG, CON, GRANTS, LOG, BUN, SC, APR, AC] = [await imp("@/lib/ai/skills"), await imp("@/lib/ai/tools"), await imp("@/lib/ai/actor"), await imp("@/lib/oauth/authorize"), await imp("@/app/api/oauth/token/route"), await imp("@/app/api/oauth/register/route"), await imp("@/lib/oauth/config"), await imp("@/lib/modules/hr/api/consent"), await imp("@/lib/oauth/grants"), await imp("@/lib/mcp/call-log"), await imp("@/lib/modules/hr/api-bundles"), await imp("@/lib/api-keys/scopes"), await imp("@/lib/modules/approval/service"), await imp("@/lib/modules/hr/api/access")];
const op = (id: string): Any => OPS.find((o) => o.id === id);
const nm = (id: string): string => op(id).tool.name;
const MARK = CON.HR_CONSENT_MARK as string;
const IP = "198.51.100.78";
let clientId = "";
let twins = 0;
/** secret by declaration — written here on its own, not with the function under test */
const secretOp = (o: Any): boolean => {
  const p = o.hr.private;
  return o.hr.person === true || ["hr_payroll", "hr_self"].includes(o.tool.skill) || [o.action, ...o.hr.needs, ...(o.hr.personKeys ?? [])].some((k: string) => /^hr\.(payroll|payrun|payadjust|files)\./.test(k)) || !!o.hr.money || (p !== undefined && !(typeof p === "object" && "none" in p));
};
const HAND: Record<string, boolean> = { pending_leaves: true, hr_leave_balance: true, hr_labor_percent: true, hr_flag_pattern: true, hr_who_is_on_today: false, hr_late_report: false, hr_draft_roster: false };

function statics(): void {
  // ── A2 ──
  const bad = OPS.filter((o) => o.tool && o.kind !== "read").flatMap((o) => {
    const say = (card: string, secret: boolean) => BR.hrSayOf(o, card, `${o.label} · ZQ · รายละเอียด 1 บรรทัด\n- ยอด: ZQ`, "ZQ", secret) as string;
    return [say("name", true) === o.label && say("name", false) === o.label, o.hr.person ? say("full", true) === `${o.label} · ZQ` : say("full", true).includes("- ยอด: ZQ"), say("full", false).includes("- ยอด: ZQ")].every(Boolean) ? [] : [o.id];
  });
  ck("A2", { all: bad.length === 0, many: OPS.filter((o) => o.tool && o.kind !== "read").length > 100 }, bad.join(" "));
  // ── B1 B2 ──
  const scopesOf = (id: string): string[] => (SC.API_SCOPE_BUNDLES as Any[]).find((b) => b.id === id)?.scopes ?? [];
  const asked = [...new Set(OPS.filter((o) => !o.hr.person).flatMap((o) => [o.action, ...o.hr.needs]))] as string[];
  const within = (ids: readonly string[]) => new Set(ids.flatMap(scopesOf));
  const [onAll, offAll] = [BUN.offeredHrBundles(true) as string[], BUN.offeredHrBundles(false) as string[]];
  const lost = asked.filter((s) => !within(onAll).has(s));
  ck("B1", { on: canon([...onAll].sort()) === canon([...BUN.HR_ALL_BUNDLES].sort()), scopes: lost.length === 0, many: asked.length >= 15, off: canon(offAll) === canon(["hr-read", "hr-leave", "hr-payroll-read"]), today: BUN.HR_NEW_BUNDLES_VISIBLE === false && canon(BUN.HR_OFFERED_BUNDLES) === canon(offAll), control: asked.some((s) => !within(offAll).has(s)) }, `${asked.length} scopes · lost ${lost} · on ${onAll}`);
  const can = (id: string) => { const s = new Set(scopesOf(id)); return OPS.filter((o) => !o.hr.person && [o.action, ...o.hr.needs].every((x: string) => s.has(x))); };
  const direct = (id: string, less: string) => can(id).filter((o) => o.kind !== "read" && o.hr.channel === "rest+tool" && !can(less).includes(o)).map((o) => o.id).sort();
  const ask = (id: string) => new Set(can(id).filter((o) => o.hr.channel === "tool").map((o) => o.id as string));
  const t = Object.fromEntries(["th", "en"].map((l) => [l, JSON.parse(rd(`src/messages/${l}/common.json`)).hr.apiKeys])) as Record<string, Any>;
  const files = can("hr-payroll-manage").filter((o) => o.action === "hr.files.read");
  const txt = (l: string, b: string) => String(t[l]?.bundleDesc[b]);
  ck("B2", {
    // what the key does by itself — a new op here must be added to the text and to this list
    operate: canon(direct("hr-operate", "hr-leave")) === canon(["checklistTasks.update", "checklists.start", "corrections.cancel", "leaves.cancel", "otRequests.cancel", "otRequests.create", "roster.copyWeek", "roster.generate", "rosterEntries.create", "rosterEntries.delete", "rosterEntries.update"]) && /ฉบับร่าง/.test(txt("th", "hr-operate")) && /โอที/.test(txt("th", "hr-operate")) && /ยกเลิกคำขอ/.test(txt("th", "hr-operate")) && /รายการเข้างาน/.test(txt("th", "hr-operate")) && /checklists/.test(txt("en", "hr-operate")) && /draft roster/.test(txt("en", "hr-operate")),
    operateAsk: ["roster.publish", "corrections.create", "attendance.clockFor", "leaves.decide", "otRequests.decide", "swaps.decide"].every((x) => ask("hr-operate").has(x)) && /เสนอ/.test(txt("th", "hr-operate")) && /only proposed/.test(txt("en", "hr-operate")),
    noPay: ["hr-operate", "hr-admin"].every((b) => !can(b).some((o) => [o.action, ...o.hr.needs].some((s: string) => AC.isHrPayKey(s))) && /ไม่มีเงินเดือน/.test(txt("th", b)) && /no pay data/.test(txt("en", b))),
    admin: canon(direct("hr-admin", "hr-operate")) === canon(["attendanceAlerts.put", "clockSites.put", "employees.confirmProbation", "employees.create", "employees.update", "laborSettings.put", "leavePolicies.addPreset", "lifecyclePolicy.put", "lineLink.delete", "linePolicy.put", "notes.create", "shifts.archive", "shifts.create", "shifts.update"]) && ["ผ่านทดลองงาน", "บันทึกภายใน", "LINE", "ประเภทการลาสำเร็จรูป", "กะ", "จุดลงเวลา", "การแจ้งเตือน"].every((x) => txt("th", "hr-admin").includes(x)) && ["probation", "internal notes", "LINE", "ready-made legal leave types", "shifts", "clock-in points", "alerts"].every((x) => txt("en", "hr-admin").includes(x)),
    adminAsk: ["employees.offboard", "pin.clear", "apiKeys.revoke", "leavePolicies.create", "holidays.create", "schedule.put"].every((x) => ask("hr-admin").has(x)) && ["สิ้นสุดการจ้าง", "PIN", "เพิกถอนคีย์", "ประเภทการลา", "วันหยุด", "ตารางประจำ"].every((x) => txt("th", "hr-admin").includes(x)),
    pay: direct("hr-payroll-manage", "hr-payroll-read").length === 0 && ask("hr-payroll-manage").size > 30 && /ทำเองไม่ได้/.test(txt("th", "hr-payroll-manage")) && /must confirm every proposal/.test(txt("en", "hr-payroll-manage")),
    files: files.length === 4 && /ดาวน์โหลดไฟล์โอนเงิน/.test(txt("th", "hr-payroll-manage")) && !/ยังดาวน์โหลด/.test(txt("th", "hr-payroll-manage")) && /downloading bank transfer files/.test(txt("en", "hr-payroll-manage")) && !/cannot be downloaded/.test(txt("en", "hr-payroll-manage")),
    consent: /เลขบัญชีและเลขประจำตัวประชาชน/.test(t.th.consentManage) && /account numbers and national ids/.test(t.en.consentManage),
  }, JSON.stringify([direct("hr-operate", "hr-leave"), direct("hr-admin", "hr-operate"), direct("hr-payroll-manage", "hr-payroll-read"), files.map((o) => o.id)]).slice(0, 900));
  // ── N1 ──
  const tools = OPS.filter((o) => o.tool).length;
  const docs = [rd("docs/api/HR-API.md"), rd("skills/shark-hr-api/references/endpoints.md")];
  const by = (f: (o: Any) => boolean) => OPS.filter(f).length;
  const say = `${OPS.length} operations: ${by((o) => o.kind === "read" && o.hr.channel === "rest+tool")} reads and ${by((o) => o.kind !== "read" && o.hr.channel === "rest+tool")} writes a key calls directly over REST (all of them are MCP tools too), ${by((o) => o.hr.channel === "tool" && !o.hr.person)} that a key can only propose with an MCP tool and a person confirms, ${by((o) => o.hr.person === true)} that only an employee can do, ${by((o) => !o.tool)} REST-only files.`;
  ck("N1", { ops: OPS.length === 186, tools: tools === 182, docs: docs.every((d) => d.includes(say)) }, say);
}

async function db(): Promise<void> {
  const W = await D.world();
  const { U, TA, sA, E, today, tool, confirm, prop, status, key, room, chat, mem, polS } = W;
  await P.membership.updateMany({ where: { tenantId: TA, userId: U.staff.id }, data: { permissions: { "ai.chat.send": true } } });
  const CB = "https://claude.ai/api/mcp/auth_callback";
  clientId = J(await (await DCR.POST(new Request("http://x/api/oauth/register", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": IP }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [CB] }) }))).text()).client_id;
  const origin = CFG.oauthOrigin().origin as string;
  type G = { id: string; token: string; userId: string };
  const connect = async (who: Any, skills: string[] | null): Promise<G> => {
    const verifier = randomBytes(32).toString("base64url");
    const mine = await twinClient(P, clientId, ++twins); // ORACLE-EDIT (HRAPI-FINAL-FIX): a client of its own per connection — asking the same client again with less HR consent now cuts the earlier connection (F4)
    const r = await AUTHZ.decideAuthorization({ response_type: "code", client_id: mine, redirect_uri: CB, state: "s", code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256" }, { userId: who.id, tenantId: TA, allow: true, readOnly: false, skills, ip: IP });
    const code = new URL(r.url).searchParams.get("code")!;
    const t = J(await (await TOK.POST(new Request("http://x/api/oauth/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-for": IP }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: mine, redirect_uri: CB, code_verifier: verifier }).toString() }))).text());
    const g = await P.mcpOAuthGrant.findFirst({ where: { tenantId: TA, userId: who.id }, orderBy: { createdAt: "desc" } });
    return { id: g.id, token: t.access_token, userId: who.id };
  };
  let n = 0;
  const rpc = async (bearer: string, method: string, params: Any) => J(await (await D.MCP.POST(new Request(`${origin}/api/v1/mcp`, { method: "POST", headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method, params }) }))).text());
  const list = async (g: G): Promise<string[]> => ((await rpc(g.token, "tools/list", {}))?.result?.tools ?? []).map((t: Any) => t.name);
  const call = async (bearer: string, name: string, args: Any = {}) => { const b = await rpc(bearer, "tools/call", { name, arguments: args }); const s = b?.result?.structuredContent; return { err: s?.error?.code as string | undefined, msg: s?.error?.message as string | undefined, s, text: JSON.stringify(b?.result ?? b) }; };
  /** the HR code behind the door, called as the MCP server calls it for a connection */
  const inside = async (g: G, name: string, args: Any = {}, conversationId?: string) => J(await TOOLS.runTool({ tenantId: TA, actor: AIA.aiMemberActor(TA, g.userId, await mem({ id: g.userId })), systemId: sA, ...(conversationId ? { conversationId } : {}), external: { grantId: g.id, clientName: "Claude", channel: "mcp" } }, name, args));
  const inApp = async (w: Any, name: string, args: Any = {}, conversationId?: string) => J(await TOOLS.runTool({ tenantId: TA, actor: AIA.aiMemberActor(TA, w.id, await mem(w)), systemId: sA, ...(conversationId ? { conversationId } : {}) }, name, args));
  const relabel = (g: G, skills: string[] | null) => P.$executeRawUnsafe(`UPDATE "McpOAuthGrant" SET "skills" = $1::jsonb WHERE "id" = $2`, skills === null ? null : JSON.stringify(skills), g.id);
  const SELF = OPS.filter((o) => o.hr.person).map((o) => o.tool.name as string);
  const gSelf = await connect(U.staff, ["hr_self"]);
  const secret = `ค่าเทอมลูก${tag}`;

  // ── C1 A1 ──
  {
    const names = await list(gSelf);
    const reads = { bal: await call(gSelf.token, "hr_me_leave_balances_list"), slips: await call(gSelf.token, "hr_me_payslips_list"), today: await call(gSelf.token, "hr_me_today"), notes: await call(gSelf.token, "hr_me_notes_list") };
    const own = await tool(U.staff, "hr_me_leave_balances_list", {});
    const adv = await call(gSelf.token, "hr_me_advances_create", { amountBaht: 4321, note: secret, intent: `ขอเบิก 4321 ${secret}` });
    const row = await prop(adv.s?.proposalId ?? "");
    const boss = await confirm(U.owner, row?.id ?? "");
    await P.aiProposal.updateMany({ where: { id: row?.id }, data: { conversationId: (await P.mcpOAuthGrant.findUnique({ where: { id: gSelf.id } })).conversationId } });
    const st = await status(row?.id ?? "");
    const mine = await D.PROPS.executeProposal(await mem(U.staff), { tenantId: TA }, row?.id ?? "", { userId: U.staff.id, confirm2x: true });
    const made = await P.hrPayAdjustment.findFirst({ where: { tenantId: TA, employeeId: E.eS, kind: "ADVANCE" } });
    const log = await P.mcpCallLog.findFirst({ where: { tenantId: TA, tool: "hr_me_advances_create" } });
    ck("C1", {
      list: SELF.length === 29 && SELF.every((x) => names.includes(x)) && names.filter((x) => (x.startsWith("hr_") || x === "pending_leaves") && !SELF.includes(x)).length === 0, read: Object.values(reads).every((r) => !r.err && !!r.s), same: canon(reads.bal.s?.rows ?? reads.bal.s?.items) === canon(own.rows ?? own.items) && canon(own.rows ?? own.items ?? null) !== "null",
      payload: row?.payload?.requestedByUserId === U.staff.id && row?.payload?.viaGrantId === gSelf.id, boss: !boss.ok && st === "PENDING", person: mine.ok && made?.amountSatang === 432_100 && made?.requestedById === U.staff.id,
      log: !!log && log.oauthGrantId === gSelf.id && log.userId === U.staff.id && log.apiKeyId === null && !JSON.stringify([log.argsJson, log.intent]).includes(secret) && !/4321/.test(JSON.stringify([log.argsJson, log.intent])),
    }, JSON.stringify([names.filter((x) => x.startsWith("hr_")).length, Object.entries(reads).map(([k, r]) => [k, r.err, r.msg]), adv, boss, st, mine, log?.argsJson, log?.intent]).slice(0, 1500));

    const answers: [string, string, Any][] = [["advance", "me.advances.create", adv]];
    const lv = { policyId: polS, fromDate: addDay(today, 9), toDate: addDay(today, 9), reason: `ป่วย${secret}` };
    answers.push(["leave", "me.leaves.create", await call(gSelf.token, "hr_me_leaves_create", lv)]);
    const note = (await P.hrReviewNote.create({ data: { tenantId: TA, systemId: sA, employeeId: E.eS, kind: "WRITTEN_WARNING", title: `เรื่องสาย${tag}`, body: `เนื้อ${tag}`, visibleToEmployee: true, authorUserId: U.owner.id } })).id;
    answers.push(["note", "me.notes.ack", await call(gSelf.token, "hr_me_notes_ack", { noteId: note })]);
    const gBoss = await connect(U.owner, ["hr", "hr_time", "hr_payroll", "hr_settings"]);
    const k = await key("names", [...W.FULL, "hr.leave.request", "hr.leave.decide"]);
    const off = { employeeId: E.e2, reasonCode: "TERMINATED" }, up = { employeeId: E.e2, position: `ตำแหน่ง${tag}` };
    answers.push(["app offboard", "employees.offboard", await call(gBoss.token, "hr_employees_offboard", { ...off, hrSystemId: sA })], ["app plain work", "employees.update", await call(gBoss.token, "hr_employees_update", { ...up, hrSystemId: sA })]);
    answers.push(["key offboard", "employees.offboard", await call(k.raw, "hr_employees_offboard", off)], ["key plain work", "employees.update", await call(k.raw, "hr_employees_update", up)]);
    answers.push(["key leave", "leaves.create", await call(k.raw, "hr_leaves_create", { employeeId: E.e2, policyId: polS, fromDate: addDay(today, 11), toDate: addDay(today, 11) })]);
    const polName = (await P.hrLeavePolicy.findUnique({ where: { id: polS } })).name as string;
    const e2 = (await P.hrEmployee.findUnique({ where: { id: E.e2 } })).name as string;
    const bad: string[] = [];
    for (const [what, id, a] of answers) {
      const card = (await prop(a.s?.proposalId ?? ""))?.summary as string | undefined;
      if (a.s?.summary !== op(id).label) bad.push(`${what}: ${JSON.stringify(a.s ?? a.msg).slice(0, 200)}`);
      if ([polName, e2, `เรื่องสาย${tag}`, `เนื้อ${tag}`, secret, `ตำแหน่ง${tag}`, "4,321", "คงเหลือ", "เลิกจ้าง"].some((x) => a.text.includes(x))) bad.push(`${what}: content in ${a.text.slice(0, 300)}`);
      if (!card || card.split("\n").length < 2) bad.push(`${what}: card ${card}`);
    }
    const leaveCard = (await prop(answers[1]![2].s?.proposalId ?? ""))?.summary ?? "";
    ck("A1", { all: bad.length === 0, many: answers.length === 8, whole: leaveCard.includes(polName) && leaveCard.includes(`ป่วย${secret}`) }, bad.join(" | "));
  }
  // ── C2 ──
  {
    const g = await connect(U.staff, ["knowledge"]);
    const out: string[] = [];
    for (const [what, skills] of [["not ticked", ["knowledge"]], ["other HR topics", ["hr", "hr_time", MARK]], ["no mark", ["hr_self"]], ["before topics", null]] as [string, string[] | null][]) {
      await relabel(g, skills);
      const names = await list(g);
      const [a, b, c] = [await call(g.token, "hr_me_payslips_list"), await call(g.token, "hr_me_advances_create", { amountBaht: 10 }), await inside(g, "hr_me_payslips_list")];
      if (names.some((x) => x.startsWith("hr_me_")) || a.err !== "not_in_connection" || b.err !== "not_in_connection" || c.error !== CON.HR_GRANT_SKILL_TH) out.push(`${what}: ${[names.filter((x) => x.startsWith("hr_me_")).length, a.err, b.err, c.error]}`);
    }
    await relabel(g, ["hr_self", MARK]);
    ck("C2", { all: out.length === 0, control: !(await call(g.token, "hr_me_payslips_list")).err }, out.join(" | "));
  }
  // ── L1 ──
  {
    await P.mcpCallLog.deleteMany({ where: { tenantId: TA } });
    const say = `qcSAID${tag}`;
    const tools: [string, boolean][] = [...OPS.filter((o) => o.tool).map((o): [string, boolean] => [o.tool.name, secretOp(o)]), ...Object.entries(HAND)];
    for (const [name] of tools) for (const lane of [{ apiKeyId: "qckey", keyName: "k" }, { apiKeyId: null, keyName: "Claude", oauthGrantId: gSelf.id, oauthClientId: clientId, userId: U.staff.id }]) {
      if (!(await LOG.logMcpCall({ tenantId: TA, ...lane, endpoint: "leka", tool: name, write: false, ok: true, latencyMs: 1, intent: say, args: { words: say, amountSatang: 432_100 } }))) throw new Error(`log ${name}`);
    }
    const rows = (await P.mcpCallLog.findMany({ where: { tenantId: TA } })) as Any[];
    const bad = tools.flatMap(([name, secretly]) => {
      const rs = rows.filter((r) => r.tool === name);
      const kept = rs.map((r) => JSON.stringify([r.intent, r.argsJson]));
      const ok = rs.length === 2 && (secretly ? kept.every((x) => !x.includes(say) && !x.includes("432100")) : kept.every((x) => x.split(say).length === 3));
      return ok && canon(rs[0].argsJson) === canon(rs[1].argsJson) && rs[0].intent === rs[1].intent ? [] : [`${name}(${secretly ? "secret" : "plain"}): ${kept[0]?.slice(0, 120)}`];
    });
    const app = rows.filter((r) => r.apiKeyId === null);
    ck("L1", { all: bad.length === 0, count: tools.length === 182 + Object.keys(HAND).length && rows.length === tools.length * 2, both: tools.some((x) => x[1]) && tools.filter((x) => !x[1]).length > 30, who: app.length === tools.length && app.every((r) => r.oauthGrantId === gSelf.id && r.oauthClientId === clientId && r.userId === U.staff.id) }, `${tools.filter((x) => x[1]).length} secret of ${tools.length} · ${bad.slice(0, 8).join(" | ")}`);
  }
  // ── L2 ── (a skill whose definition breaks: thrown before any tool runs = the connection path's own catch)
  {
    await P.supportCase.deleteMany({ where: { tenantId: TA } });
    const s = (SK.SKILLS as Any[]).find((x) => x.id === "hr_self");
    const keep = Object.getOwnPropertyDescriptor(s, "systems")!;
    const said = (t: string) => `qcCASE${tag} ${t}`;
    const out: Any[] = [];
    let trip = false;
    Object.defineProperty(s, "systems", { configurable: true, enumerable: true, get() { if (trip) throw new TypeError(`qc surface ${tag} exploded`); return keep.value; } });
    try {
      trip = true;
      for (const t of ["hr_me_payslips_list", "kb_list_articles"]) out.push(await call(gSelf.token, t, { intent: said(t) }));
    } finally { trip = false; Object.defineProperty(s, "systems", keep); }
    const cases = JSON.stringify((await P.supportCase.findMany({ where: { tenantId: TA }, include: { messages: true } })) as Any[]);
    const logs = (await P.mcpCallLog.findMany({ where: { tenantId: TA, errorCode: "internal_error" } })) as Any[];
    const logOf = (t: string) => JSON.stringify(logs.filter((r) => r.tool === t));
    ck("L2", { broke: out.every((x) => x.err === "internal_error"), opened: cases.includes("hr_me_payslips_list"), hidden: !cases.includes(`qcCASE${tag}`), log: !logOf("hr_me_payslips_list").includes(`qcCASE${tag}`) && logOf("kb_list_articles").includes(said("kb_list_articles")) }, JSON.stringify([out.map((x) => [x.err, x.msg]), cases.slice(0, 500)]));
  }
  // ── H1 ──
  {
    const HANDS: [string, Any][] = [["pending_leaves", {}], ["hr_leave_balance", { hrSystemId: sA }], ["hr_labor_percent", { periodKey: "2026-06", hrSystemId: sA }]];
    const [no, yes, cut] = [await connect(U.owner, ["knowledge", "hr_self"]), await connect(U.owner, ["hr"]), await connect(U.owner, ["hr"])];
    await GRANTS.revokeConnection(TA, cut.id, { userId: U.owner.id, role: "OWNER" });
    const shared = await room(U.owner, [U.mgr]);
    const bad: string[] = [];
    for (const [t, a] of HANDS) {
      const r = { no: await inside(no, t, a), yes: await inside(yes, t, a), cut: await inside(cut, t, a), appRoom: await inside(yes, t, a, shared), room: await inApp(U.owner, t, a, shared), free: await inApp(U.owner, t, a), own: await inApp(U.owner, t, a, await chat(U.owner)) } as Record<string, Any>;
      const want = { no: CON.HR_GRANT_SKILL_TH, cut: CON.HR_GRANT_SKILL_TH, appRoom: BR.HR_PRIVATE_CHAT_TH, room: BR.HR_PRIVATE_CHAT_TH } as Record<string, string>;
      for (const [k, v] of Object.entries(r)) if (want[k] ? v.error !== want[k] : isErr(v)) bad.push(`${t}/${k}: ${JSON.stringify(v).slice(0, 160)}`);
    }
    ck("H1", { all: bad.length === 0 }, bad.join(" | "));
  }
  // ── P1 P2 ──
  {
    const ctx = { tenantId: TA };
    const pol = async (entityType: string) => APR.createPolicy(ctx, { name: `QC ${entityType} ${tag}`, entityType, steps: [{ order: 1, approverRole: "OWNER" }] });
    await pol("HrLeave"); await pol("QcOther");
    const ask = async (entityType: string, entityId: string, amountSatang?: number) => (await APR.submitForApproval(ctx, { entityType, entityId, requestedById: "u1", ...(amountSatang ? { amountSatang } : {}) })).requestId as string;
    const leave = (await P.hrLeave.create({ data: { tenantId: TA, systemId: sA, employeeId: E.e2, policyId: polS, type: "SICK", days: 1, fromDate: dbDate(addDay(today, 30)), toDate: dbDate(addDay(today, 30)), status: "PENDING" } })).id as string;
    const [hr, other, other2] = [await ask("HrLeave", leave, 987_600), await ask("QcOther", `qcoth1${tag}`, 1_200), await ask("QcOther", `qcoth2${tag}`)];
    const see = async (g: G) => call(g.token, "approvals_pending");
    const gs = { plain: await connect(U.owner, ["approvals"]), self: await connect(U.owner, ["approvals", "hr_self"]), pay: await connect(U.owner, ["approvals", "hr_payroll"]), hr: await connect(U.owner, ["approvals", "hr"]), time: await connect(U.owner, ["approvals", "hr_time"]) };
    const nOf = (s: Any): number => s?.["คำขอรออนุมัติทั้งหมด"];
    const r = Object.fromEntries(await Promise.all(Object.entries(gs).map(async ([k, g]) => [k, await see(g)] as const))) as Record<string, Any>;
    const app = await inApp(U.owner, "approvals_pending");
    const hidden = (x: Any) => !x.err && nOf(x.s) === 2 && ![leave, "HrLeave", "9876", hr].some((t) => x.text.includes(t)) && x.text.includes(`qcoth1${tag}`);
    ck("P1", { plain: hidden(r.plain), self: hidden(r.self), pay: hidden(r.pay), hr: nOf(r.hr.s) === 3 && r.hr.text.includes(leave), time: nOf(r.time.s) === 3 && r.time.text.includes(leave), app: nOf(app) === 3 && JSON.stringify(app).includes(leave) }, JSON.stringify([Object.entries(r).map(([k, x]) => [k, nOf(x.s), x.msg]), app]).slice(0, 700));
    const shape = (a: Any, ...drop: string[]) => drop.reduce((t, d) => t.split(d).join("X"), canon({ ...a.s, proposalId: 0, expiresAt: 0 }));
    const dec = (g: G, a: Any) => call(g.token, "approval_decide", { decision: "APPROVED", ...a });
    const [byId, noId, byWord, noWord, plain, seen] = [await dec(gs.plain, { requestId: hr }), await dec(gs.plain, { requestId: "cqcnotreal0001" }), await dec(gs.plain, { requestSummary: "HrLeave" }), await dec(gs.plain, { requestSummary: "NoSuchThing" }), await dec(gs.plain, { requestId: other2 }), await dec(gs.time, { requestSummary: "HrLeave" })];
    const press = async (a: Any) => D.PROPS.executeProposal(await mem(U.owner), { tenantId: TA }, a.s?.proposalId ?? "", { userId: U.owner.id, confirm2x: true });
    const [c1, c2, c3] = [await press(byId), await press(byWord), await press(plain)];
    const st = async (id: string) => (await P.approvalRequest.findUnique({ where: { id } })).status;
    const held = [await st(hr), await st(other2), await st(other)];
    const appDecide = await prop((await inApp(U.owner, "approval_decide", { decision: "APPROVED", requestId: hr }, await chat(U.owner))).proposalId ?? "");
    ck("P2", {
      id: !!byId.s?.proposalId && shape(byId, hr) === shape(noId, "cqcnotreal0001"), word: !!byWord.s?.proposalId && shape(byWord, "HrLeave") === shape(noWord, "NoSuchThing") && !byWord.text.includes(leave), kept: !c1.ok && !c2.ok && /ไม่พบคำขอที่รออนุมัติ/.test(c2.note) && held[0] === "PENDING", plain: c3.ok && held[1] === "APPROVED" && held[2] === "PENDING",
      seen: seen.text.includes(leave), app: appDecide?.payload?.notHr === undefined && appDecide?.payload?.expectedStep === 1,
    }, JSON.stringify([byId.s, noId.s, byWord.s, noWord.s, c1, c2, c3, held, seen.s, appDecide?.payload]).slice(0, 1500));
  }
  // ── K1 ──
  {
    const k = await key("secretkey");
    const row = await P.apiKey.findUnique({ where: { id: k.id } });
    const [l, r] = [await tool(U.owner, "hr_api_keys_list", {}), await tool(U.owner, "hr_api_keys_revoke", { keyId: k.id, reason: "ทดสอบเพิกถอน" })];
    const secrets = Object.entries(row as Record<string, unknown>).filter(([c, v]) => /hash|prefix|secret|token|raw/i.test(c) && typeof v === "string" && v.length > 5).map(([, v]) => String(v));
    const done = await confirm(U.owner, r.proposalId);
    const text = JSON.stringify([l, r, done]);
    ck("K1", { listed: JSON.stringify(l).includes(k.id), many: secrets.length >= 2, clean: ![k.raw, k.raw.slice(0, 14), ...secrets].some((x) => text.includes(x)), done: done.ok, issue: !OPS.some((o) => /createApiKey|issueHrApiKey/.test(String(o.handler))) && !/issueHrApiKey|createApiKey/.test(rd("src/lib/modules/hr/api/ops/api-keys.ts")) && !OPS.some((o) => /apiKeys\.(create|issue|reveal|rotate)/.test(o.id)) }, text.slice(0, 500));
  }
}

let crashed = "";
try { statics(); await db(); } catch (e) { crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 5).join(" ") : ""}`; console.log(`💥 ${crashed}`); }
for (const t of D.fx.tenants) for (const x of ["SupportMessage", "SupportCase", "AiTrainingSample", "AiLesson", "AiMemory", "ApprovalDecision", "ApprovalRequest", "ApprovalStep", "ApprovalPolicy", "McpOAuthToken", "McpOAuthCode", "McpOAuthGrant", "McpCallLog"]) await D.fx.rawRows(`DELETE FROM "${x}" WHERE "tenantId" = $1`, t).catch(() => null);
if (clientId) await P.mcpOAuthClient.deleteMany({ where: { clientId: { startsWith: clientId } } });
await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1 OR "key" LIKE $2`, `oauth:%${IP}%`, `oauth:%${clientId || "∅"}%`);
const left = await D.close();
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
