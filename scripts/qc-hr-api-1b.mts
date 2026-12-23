// QC — HRAPI-1-FIX: independent review of HRAPI-1 (B1–B3 F1–F9 N1–N11 · missing tests T1–T12) + the "private content" rule of the foundation (ops declare `hr.private`)
//   Same doors and fixture as qc-hr-api-1 (REST route · runTool · /api/v1/mcp on the lane DB). Fake ops live in THIS process's registry only — never shipped.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-1b.mts
import { z } from "zod";
import { type Any, type Base, type Sev, addDay, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { HR_PAY, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";

const SUITE = "qc-hr-api-1b";
const SLUG_PREFIX = "qc-hr-api1b-";
const CHECKS = `
D1|C|[pure] (B1) free text in hr.exposes or in a write input (by name, nested, or longer than 100) without hr.private refuses to load, naming the op and the field · strip on a write, incomplete strip, short reason refused · control: declared ones load
D2|C|[pure] (N1) second layer drops body, reasonCode, lineNotify unless exposed by name · lines, linkedAt, status stay
D3|C|[pure] (F4 F7) a cut result names the list, shown and of, and has no nextCursor / hasMore · a small result keeps them · (F8) the two heavy readers are in the report rate bucket
T1|C|[tool] (B1) shared AiRoom: HR notes refused to the OWNER · reasons of corrections, swaps, OT and the inbox withheld from a MANAGER and said so · private chat shows them
S1|C|[tool] (B1) card with free text: private op refused in the room and not proposed, proposed in the private chat with the text on the card · {none} op and the real lifecycle settings proposed in the room
T2|C|[tool] (B2) room: CERT refused · SWAP counts have no money types and total = sum of the types shown · CORRECTION has monthClosed null · control: pay key sees it closed
T3|C|[rest+mcp] (B3) status=ENDED with old keys ⇒ scope_missing on both doors · with hr.employee.write ⇒ 200 · people unaffected
T4|C|[tool] (F1) one-day loan: manager gets only that day's rows · loan over on the last day ⇒ not found · OWNER gets all
T5|C|[rest] (F2) recompute-needed: old key never gets a former employee, count = rows · OWNER in the app still does
T6|C|[rest+tool] (F3 F4) work entries: old keys 403 · a full month is not cut · totals = the screen's month summary · zero minutes left out
T7|C|[rest] (F5) lineLink.get of a broken ACTIVE link ⇒ NONE, row still ACTIVE, no audit · valid ACTIVE ⇒ linkedAt · control: the screen loader does close it
T8|C|[tool] (F6) MANAGER without pay view: no ADJUSTMENT/CERT keys in counts · asking for them refused, not empty
T9|C|[tool] (F7) long requests over 8 KB: cut said, no nextCursor · smaller limit walks every id once
T10|C|[rest+mcp+tool] (F9) coverage needs hr.roster.read too · at most 5 substitutes with the full count · manager of one side sees only that branch's shift and people
T11|C|[rest+tool] (N7) truncated at the caps: corrections, OT, swaps, punches, lifecycle.due, recompute-needed
T12|C|[tool] pay viewer limited to a branch: OT of a borrowed employee shown with amountSatang null · own staff with amount
N6|C|[rest+tool] corrections.list?employeeId unknown, other shop, never in the branch ⇒ 404 · a borrowed employee ⇒ rows
N10|C|[rest+tool] labor.headcount: MANAGER without pay view gets the numbers of the roster screen · no sales, cost or sales state · other branch refused · a key gets published shifts only and never a need (HRAPI-24-FIX)
N11|C|[rest] (N2 N11) an inbox answer with only certificate requests is audited · lifecycle for keys has no note count
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API1B-${id}`, "HRAPI-1-FIX", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API1B-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`);

const { P, coreHash } = await qc4Env(SUITE);
const mod = async (p: string) => (await import(p)) as Any;
const [REG, OP, OUTP] = [await mod("@/lib/modules/hr/api/registry"), await mod("@/lib/modules/hr/api/op"), await mod("@/lib/modules/hr/api/output")];
// ── test-only ops ──
const w = (d: Any) => OP.defineHrOp({ method: "POST", kind: "write", action: "hr.settings.write", summary: "QC only.", label: `ทดสอบ ${d.id}`, test: SUITE, handler: async () => ({ id: "x" }), ...d, hr: { channel: "rest+tool", tier: 2, personKeys: ["hr.employee.create"], target: async () => ({ ok: true, label: "ของทดสอบ" }), ...(d.hr ?? {}) } });
const textCard = (i: Any) => [OP.line("kind", "ชนิด", i.kind), OP.textLine("reason", "เหตุผล", i.reason)];
const textInput = z.object({ kind: z.string().max(20), reason: z.string().max(400) }).strict();
REG.HR_OPS.push(
  w({ id: "qp.warn", path: "/qp/warn", tool: { name: "hr_qp_warn", skill: "hr" }, input: textInput, hr: { private: true, card: textCard } }),
  w({ id: "qp.rule", path: "/qp/rule", tool: { name: "hr_qp_rule", skill: "hr_settings" }, input: textInput, hr: { private: { none: "ข้อความของกติกาทั้งร้าน ไม่ใช่เรื่องของคน" }, card: textCard } }),
);
const [RT, MCP, TOOLS, AIA, CONV, AK, BR, sysSvc] = [await mod("@/app/api/v1/hr/[...path]/route"), await mod("@/app/api/v1/mcp/route"), await mod("@/lib/ai/tools"), await mod("@/lib/ai/actor"), await mod("@/lib/ai/conversation-owner"), await mod("@/lib/api-keys/service"), await mod("@/lib/modules/hr/api/tools"), await mod("@/lib/modules/system/service")];
const H = "@/lib/modules/hr/";
const [LINE, WE, LAB, CORR, AVAIL] = [await mod(`${H}line-link`), await mod(`${H}work-entries`), await mod(`${H}labor`), await mod(`${H}correction`), await mod(`${H}availability`)];
const FULL = [...HR_READ, "hr.requests.read", "hr.settings.read", "hr.employee.write", "hr.payroll.read", "hr.payrun.read"];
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
const isErr = (r: Any) => typeof r?.error === "string";
const ROOM_RE = /แชทส่วนตัว/;

function statics(): void {
  const T = { name: "hr_x_y" };
  const base = { tier: 2, channel: "rest+tool", personKeys: ["hr.employee.create"], target: async () => ({ ok: true }), card: () => [] };
  const wr = (input: Any, hr: Any = {}) => OP.hrDeclarationProblem({ id: "x", method: "POST", path: "/x", kind: "write", action: "hr.settings.write", tool: T, input, hr: { ...base, ...hr } }) as string | null;
  const rd = (hr: Any) => OP.hrDeclarationProblem({ id: "x", method: "GET", path: "/x", kind: "read", action: "hr.employee.read", tool: T, hr }) as string | null;
  const says = (r: string | null, re: RegExp) => typeof r === "string" && /hr\.private/.test(r) && re.test(r);
  const thrown = (() => { try { w({ id: "qp.bad", path: "/qp/bad", tool: T, input: textInput, hr: { card: textCard } }); return ""; } catch (e) { return errText(e); } })();
  const none = { none: "ข้อความของร้าน ไม่ใช่เรื่องของคน" };
  ck("D1", {
    name: says(wr(z.object({ reviewNote: z.string().nullable().optional() })), /reviewNote/), nested: says(wr(z.object({ rows: z.array(z.object({ title: z.string().max(20) })) })), /title/), long: says(wr(z.object({ why: z.string().max(500) })), /why/), code: says(wr(z.object({ reasonCode: z.enum(["TERMINATED"]) })), /reasonCode/),
    exposes: says(rd({ exposes: ["note"] }), /note/) && says(rd({ exposes: ["reasonCode"] }), /reasonCode/), op: /qp\.bad/.test(thrown) && /hr\.private/.test(thrown) && /reason/.test(thrown),
    stripWrite: says(wr(textInput, { private: { strip: ["reason"] } }), /strip/), stripMiss: says(rd({ exposes: ["note", "reason"], private: { strip: ["note"] } }), /reason/), short: says(rd({ exposes: ["note"], private: { none: "x" } }), /none/), junk: says(rd({ exposes: ["note"], private: {} }), /strip/),
    ok: wr(textInput, { private: true }) === null && wr(textInput, { private: none }) === null && wr(textInput, { private: () => true }) === null && rd({ exposes: ["note"], private: { strip: ["note"] } }) === null && rd({ exposes: ["lineNotify"] }) === null,
    plain: wr(z.object({ name: z.string().max(60), day: z.string().regex(/^\d+$/), kind: z.enum(["A"]) })) === null,
  }, `${thrown} | ${wr(z.object({ name: z.string().max(60) }))}`);
  const raw = { id: "1", body: "b", reasonCode: "TERMINATED", lineNotify: { enabled: true }, lines: [1], linkedAt: "x", status: "s" };
  ck("D2", { cut: canon(OUTP.stripBlocked(raw)) === canon({ id: "1", lines: [1], linkedAt: "x", status: "s" }), open: canon(OUTP.stripBlocked(raw, ["body", "reasonCode", "lineNotify"])) === canon(raw) });
  const items = Array.from({ length: 60 }, (_, i) => ({ id: `i${i}`, text: "ก".repeat(100) }));
  const big = BR.hrToolBody({ items, counts: { total: 60 }, nextCursor: "c1" }, { page: { total: 60, hasMore: true } });
  const small = BR.hrToolBody({ items: items.slice(0, 2), nextCursor: "c1" }, { page: { total: 60, hasMore: true } });
  ck("D3", { list: big.cut?.list === "items" && big.cut.shown === big.items.length && big.cut.of === 60 && big.items.length < 60 && /ไม่ครบ/.test(big.cut.message), cursor: !("nextCursor" in big) && !("hasMore" in big.page) && big.page.total === 60 && big.truncated === true, size: Buffer.byteLength(JSON.stringify(big)) <= 8000,  rate: ["requests.list", "attendance.recomputeNeeded", "labor.get", "labor.headcount"].every((id) => REG.HR_OPS.find((o: Any) => o.id === id)?.rate === "report"), small: small.nextCursor === "c1" && small.page.hasMore === true && !("cut" in small) }, JSON.stringify(big.cut));
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, u1, u2, sA, cA, U, E, R, polP, RAND } = S;
  const base = { tenantId: TA, systemId: sA };
  const X = { note: `qcNOTEBODY${tag}`, why: `qcWHY${tag}` };
  const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const at = (day: string, hm: string) => new Date(`${day}T${hm}:00+07:00`);
  const emp = (nm: string, o: Any = {}) => fx.mkEmp(TA, sA, `${nm} ${tag}`, { startDate: "2025-01-01", unitId: u1, ...o }) as Promise<string>;
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(TA, t, `QC API1B ${t} ${tag}`, r, ua, p);
  const W: Record<string, Any> = { owner: U.owner, mgrA: await mk("mgra", "MANAGER", [u1], {}), hrA: await mk("hra", "MANAGER", [u1], { "hr.employee.create": true }), payA: await mk("paya", "MANAGER", [u1], { "hr.payroll.read": true }) };
  const eL = await emp("ยืมตัว", { unitId: u2 }); // home branch 2, lent to branch 1 on 2026-06-10 only
  await P.hrEmployeeUnit.create({ data: { ...base, employeeId: eL, unitId: u1, fromDate: dbDate("2026-06-10"), toDate: dbDate("2026-06-10") } });
  const mem = (x: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: x.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const V = async (x: Any) => ({ ...(await mem(x)), userId: x.id });
  const key = async (label: string, scopes: string[]) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API1B ${label} ${tag}`, { scopes, systemId: sA, createdById: U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys: sA };
  };
  const K = { full: await key("full", FULL), old: await key("old", HR_READ), oldPay: await key("oldpay", HR_PAY), noRoster: await key("noroster", FULL.filter((x) => x !== "hr.roster.read")) };
  // ── doors ──
  const unlimit = () => P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE 'hr:api:%' AND split_part("key", ':', 4) = ANY($1::text[])`, Object.values(K).map((k) => k.id));
  const rest = async (path: string, k: Any) => {
    const r: Response = await RT.GET(new Request(`http://x/api/v1/hr${path}`, { headers: { authorization: `Bearer ${k.raw}` } }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const text = await r.text();
    const b = J(text);
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b, text };
  };
  let n = 0;
  const mcp = async (k: Any, name: string, args: Any) => J(await (await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++n, method: "tools/call", params: { name, arguments: { ...args, intent: "qc" } } }) }))).text()).result;
  const actorOf = async (who: Any) => AIA.aiMemberActor(TA, who.id, await mem(who));
  const conv = async (who: Any) => (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor: await actorOf(who) }), tenantId: TA, title: "qc api1b" } })).id as string;
  const [chats, rooms] = [new Map<string, string>(), new Map<string, string>()];
  const run = async (who: Any, name: string, args: Any, conversationId: string) => J(await TOOLS.runTool({ tenantId: TA, actor: await actorOf(who), conversationId, systemId: sA }, name, args));
  const tool = async (who: Any, name: string, args: Any = {}) => {
    if (!chats.has(who.id)) chats.set(who.id, await conv(who));
    return run(who, name, args, chats.get(who.id)!);
  };
  const inRoom = async (who: Any, name: string, args: Any = {}) => {
    if (!rooms.has(who.id)) {
      const id = await conv(who);
      await P.aiRoom.create({ data: { tenantId: TA, conversationId: id, startedById: who.id, title: "qc room" } });
      rooms.set(who.id, id);
    }
    return run(who, name, args, rooms.get(who.id)!);
  };
  const audits = (action: string) => P.auditLog.findMany({ where: { tenantId: TA, action }, orderBy: { createdAt: "desc" } }) as Promise<Any[]>;

  // ── rows ──
  await P.hrReviewNote.create({ data: { ...base, employeeId: E.e1, kind: "WRITTEN_WARNING", title: X.note, body: X.note, score: 2, authorUserId: U.owner.id } });
  const corr = (e: string, day: string, o: Any = {}) => ({ ...base, employeeId: e, kind: "OUT", action: "CHANGE", day: dbDate(day), originalAt: at(day, "17:00"), proposedAt: at(day, "18:30"), reason: X.why, ...o });
  await P.hrTimeCorrection.createMany({ data: [corr(E.e1, "2026-06-10"), corr(eL, "2026-06-10")] });
  const shift = await P.hrRosterEntry.findFirst({ where: { id: R.p1 } });
  const ent = async (e: string, day: string, u: string) => (await P.hrRosterEntry.create({ data: { ...base, employeeId: e, date: dbDate(day), shiftId: shift.shiftId, unitId: u, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: true, publishedAt: new Date() } })).id as string;
  const far = await ent(E.e1, "2031-02-10", u1);
  await P.hrShiftSwapRequest.create({ data: { ...base, requesterEmployeeId: E.e1, fromEntryId: far, targetEmployeeId: E.eS, status: "PENDING", reason: X.why } });
  const ot = (e: string, day: string, o: Any = {}) => ({ ...base, employeeId: e, date: dbDate(day), startAt: at(day, "18:00"), endAt: at(day, "20:00"), minutes: 120, timing: "AFTER", reason: X.why, ...o });
  const paid = { status: "APPROVED", multiplierBp: 15000, paidMinutes: 120, amountSatang: 37_500, settledAt: new Date(), segmentsJson: [{ cls: "OT_WORKDAY", minutes: 120, multiplierBp: 15000, amountSatang: 37_500 }] };
  await P.hrOtRequest.createMany({ data: [ot(E.e1, "2026-06-10", paid), ot(eL, "2026-06-10", paid), ot(E.e1, today)] });
  await P.hrPayAdjustment.create({ data: { ...base, employeeId: E.e1, periodKey: "2031-01", kind: "BONUS", amountSatang: 123_400, note: X.why, requestedById: W.mgrA.id } });
  await P.hrSalaryCertificate.create({ data: { ...base, employeeId: E.e1, status: "REQUESTED", purpose: "BANK", requestedById: U.staff.id, requestedAt: new Date() } });
  const sysRow = await P.appSystem.findFirst({ where: { id: sA }, select: { settings: true } });
  await P.appSystem.update({ where: { id: sA }, data: { settings: { ...((sysRow?.settings as Any) ?? {}), hrLabor: { targetTenths: 250, splhSatang: 50_000, minStaff: 1 } } } });

  // ── T1 S1 ──
  {
    const life = { employeeId: E.e1 };
    const [lr, lp] = [await inRoom(W.owner, "hr_lifecycle_get", life), await tool(W.owner, "hr_lifecycle_get", life)];
    const calls: [string, Any][] = [["hr_corrections_list", {}], ["hr_swaps_list", {}], ["hr_ot_requests_list", { from: "2026-06-01", to: "2026-06-30" }], ["hr_requests_list", {}]];
    const bad: string[] = [];
    for (const [name, a] of calls) {
      const [r, p] = [await inRoom(W.hrA, name, a), await tool(W.hrA, name, a)];
      const rows = r.rows ?? r.items ?? [];
      if (isErr(r) || !rows.length || JSON.stringify(r).includes(X.why) || !r.withheld?.fields?.includes("reason") || !ROOM_RE.test(r.withheld?.message ?? "")) bad.push(`${name} room ${JSON.stringify(r).slice(0, 100)}`);
      if (isErr(p) || !JSON.stringify(p).includes(X.why) || "withheld" in p) bad.push(`${name} chat ${JSON.stringify(p).slice(0, 100)}`);
    }
    ck("T1", { room: ROOM_RE.test(lr.error ?? "") && !JSON.stringify(lr).includes(X.note), chat: lp.notes?.[0]?.body === X.note && lp.noteCount === 1, lists: bad.length === 0 }, bad.join(" | "));
    const count = () => P.aiProposal.count({ where: { tenantId: TA } }) as Promise<number>;
    const args = { kind: "เตือน", reason: X.why };
    const c0 = await count();
    const refused = await inRoom(W.owner, "hr_qp_warn", args);
    const c1 = await count();
    const [ok, rule, life2] = [await tool(W.owner, "hr_qp_warn", args), await inRoom(W.owner, "hr_qp_rule", args), await inRoom(W.owner, "hr_lifecycle_policy_update", { onboardingTemplate: [{ key: "card", title: "บัตรพนักงาน", dueDays: 3 }] })];
    const cards = (await P.aiProposal.findMany({ where: { tenantId: TA } })) as Any[];
    ck("S1", { refused: ROOM_RE.test(refused.error ?? ""), none: c1 === c0, chat: !!ok.proposalId, rule: !!rule.proposalId, settings: !!life2.proposalId, text: cards.length === 3 && /* ORACLE-EDIT (HRAPI-FINAL-FIX · L3): what will be saved is on the card */ [ok, rule].every((r) => cards.find((x) => x.id === r.proposalId)?.summary.includes(`«${X.why}»`)) && !cards.some((x) => /มีข้อความ \d+/.test(x.summary)) }, JSON.stringify([refused, ok, rule, life2]).slice(0, 500));
  }
  // ── T2 T8 ──
  {
    const [cert, sw, cr, pk] = [await inRoom(W.owner, "hr_requests_list", { type: "CERT" }), await inRoom(W.owner, "hr_requests_list", { type: "SWAP" }), await inRoom(W.owner, "hr_requests_list", { type: "CORRECTION" }), await rest("/requests?type=CORRECTION", K.full)];
    const sum = (c: Any) => Object.entries(c ?? {}).filter(([k]) => /^[A-Z]+$/.test(k)).reduce((a, [, v]) => a + Number(v), 0);
    const all = await tool(W.owner, "hr_requests_list", { limit: 5 });
    ck("T2", {
      cert: ROOM_RE.test(cert.error ?? ""), counts: sw.items?.length === 1 && !("ADJUSTMENT" in sw.counts) && !("CERT" in sw.counts) && sw.counts.total === sum(sw.counts) && sw.counts.decidable <= sw.counts.total && !/ADJUSTMENT|CERT/.test(JSON.stringify(sw)),
      control: all.counts.ADJUSTMENT === 1 && all.counts.CERT === 1 && all.counts.total === sw.counts.total + 2, month: cr.items?.length === 2 && cr.items.every((x: Any) => (x.impact?.monthClosed ?? null) === null), key: pk.body.data.items.every((x: Any) => x.impact.monthClosed === true),
    }, JSON.stringify([cert, sw.counts, all.counts, cr.items?.[0]?.impact]).slice(0, 500));
    const [m, a, c, p] = [await tool(W.mgrA, "hr_requests_list"), await tool(W.mgrA, "hr_requests_list", { type: "ADJUSTMENT" }), await tool(W.mgrA, "hr_requests_list", { type: "CERT" }), await tool(W.payA, "hr_requests_list", { type: "ADJUSTMENT" })];
    ck("T8", { keys: !isErr(m) && !("ADJUSTMENT" in m.counts) && !("CERT" in m.counts) && m.counts.total === sum(m.counts) && m.counts.total > 0, adj: isErr(a) && !("items" in a), cert: isErr(c), pay: p.items?.length === 1 }, JSON.stringify([m.counts, a, c]).slice(0, 400));
  }
  // ── T3 ──
  {
    const r = [await rest("/employees?status=ENDED", K.old), await rest("/employees?status=ENDED", K.oldPay)].map((x) => x.code);
    const m = [await mcp(K.old, "hr_employees_list", { status: "ENDED" }), await mcp(K.oldPay, "hr_employees_list", { status: "ENDED" })];
    const [ok, okM, act, person] = [await rest("/employees?status=ENDED", K.full), await mcp(K.full, "hr_employees_list", { status: "ENDED" }), await rest("/employees?status=ACTIVE", K.old), await tool(W.mgrA, "hr_employees_list", { status: "ENDED" })];
    ck("T3", { rest: r.every((x) => x === "403:scope_missing"), mcp: m.every((x) => x?.isError === true && !JSON.stringify(x).includes(E.eEnd)), ok: ok.st === 200 && ok.text.includes(E.eEnd) && okM.isError === false && JSON.stringify(okM).includes(E.eEnd), act: act.st === 200, person: JSON.stringify(person.rows).includes(E.eEnd) }, `${r} ${ok.code} ${JSON.stringify(m[0]).slice(0, 200)}`);
  }
  // ── T4 N6 ──
  {
    await P.hrAttendance.createMany({ data: ["2026-06-08", "2026-06-10", "2026-06-12"].flatMap((d) => [{ ...base, employeeId: eL, kind: "IN", at: at(d, "00:30") }, { ...base, employeeId: eL, kind: "OUT", at: at(d, "17:00") }]) as Any });
    const span = { employeeId: eL, from: "2026-04-09", to: "2026-06-10" };
    const [a, late, own, raw] = [await tool(W.mgrA, "hr_punches_list", span), await tool(W.mgrA, "hr_punches_list", { ...span, from: "2026-06-01", to: "2026-06-12" }), await tool(W.owner, "hr_punches_list", { ...span, from: "2026-06-01", to: "2026-06-30" }), await CORR.correctablePunches(cA, await V(W.mgrA), { employeeIds: [eL], from: span.from, to: span.to })];
    ck("T4", { day: a.rows?.length === 2 && a.rows[0].at === at("2026-06-10", "00:30").toISOString(), over: isErr(late), owner: own.rows?.length === 6, control: raw.length === 4 }, JSON.stringify([a, late]).slice(0, 300));
    const c404 = [await rest(`/corrections?employeeId=${RAND}`, K.full), await rest(`/corrections?employeeId=${E.eB}`, K.full)].map((x) => x.code);
    const [other, lent, mine] = [await tool(W.mgrA, "hr_corrections_list", { employeeId: E.e2 }), await tool(W.mgrA, "hr_corrections_list", { employeeId: eL }), await rest(`/corrections?employeeId=${E.e1}`, K.full)];
    ck("N6", { unknown: c404.every((x) => x === "404:not_found"), other: isErr(other), lent: lent.rows?.length === 1, mine: mine.body.data.length === 1 }, `${c404} ${JSON.stringify(other).slice(0, 100)}`);
  }
  // ── T5 ──
  {
    const day = addDay(today, -3);
    await P.hrAttendanceDay.createMany({ data: [E.e1, E.eEnd].map((e) => ({ ...base, employeeId: e, unitId: u1, date: dbDate(day), slotKey: "ros:gone", status: "ON_TIME", judgedAt: new Date() })) as Any });
    const [r, p] = [await rest("/attendance/recompute-needed", K.old), await tool(W.owner, "hr_attendance_recompute_needed")];
    ck("T5", { key: r.st === 200 && !r.text.includes(E.eEnd) && !r.text.includes("พ้นสภาพ") && r.body.data.count === r.body.data.days.length && r.body.data.days.some((x: Any) => x.employeeId === E.e1), person: JSON.stringify(p).includes(E.eEnd) && p.count === r.body.data.count + 1 }, r.text.slice(0, 300));
  }
  // ── T6 ──
  {
    const days = Array.from({ length: 30 }, (_, i) => addDay("2026-06-01", i));
    await P.hrWorkDay.createMany({ data: days.map((d, i) => ({ ...base, employeeId: E.e1, date: dbDate(d), periodKey: "2026-06", unitId: u1, dayClass: "WORKDAY", dayStatus: i % 10 === 9 ? "ABSENT" : "WORKED", plannedMin: 480, workMin: i % 10 === 9 ? 0 : 470, absentMin: i % 10 === 9 ? 480 : 0, lateMin: i % 3 ? 0 : 7, otWorkdayMin: i % 5 ? 0 : 60, sourcesJson: {}, inputHash: "x", digest: "x", builtAt: new Date() })) as Any });
    const q = `/work-entries?employeeId=${E.e1}&month=2026-06`;
    const old = [await rest(q, K.old), await rest(q, K.oldPay)].map((x) => x.code);
    const t = await tool(W.owner, "hr_work_entries_days", { employeeId: E.e1, month: "2026-06" });
    const s = (await WE.workEntryPreview(cA, await V(W.owner), { periodKey: "2026-06" })).rows.find((x: Any) => x.employeeId === E.e1).summary;
    const M = t.totals?.minutes ?? {};
    const sums = Object.keys(s).filter((k) => /Min$/.test(k));
    ck("T6", { old: old.every((x) => x === "403:scope_missing"), key: (await rest(q, K.full)).body.data?.state === "FROZEN", whole: t.days?.length === 30 && !t.truncated && !t.cut, totals: t.totals?.days === 30 && t.totals.byStatus.WORKED === s.worked && t.totals.byStatus.ABSENT === s.absent && t.totals.lateDays === s.lateCount && s.lateCount === 10 && t.totals.leaveDays === s.leaveDays && sums.length > 4 && sums.every((k) => (M[k] ?? 0) === s[k]), zero: !("unplannedMin" in t.days[0].minutes) && t.days[0].minutes.lateMin === 7 }, `${old} ${JSON.stringify([t.totals, s]).slice(0, 500)}`);
  }
  // ── T7 ──
  {
    const link = await P.hrLineLink.create({ data: { ...base, employeeId: E.eS, issuedForUserId: U.staff.id, status: "ACTIVE", connectionId: `qcc${tag}`, chatContactId: `qc${tag}`, linkedAt: new Date("2026-06-01T00:00:00Z"), expiresAt: new Date(Date.now() + 3_600_000) } });
    const path = `/employees/${E.eS}/line`;
    const good = await rest(path, K.full);
    await P.hrEmployee.update({ where: { id: E.eS }, data: { linkedUserId: null } });
    const n0 = (await audits("hr.line.unlink")).length;
    const [r, t] = [await rest(path, K.full), await tool(W.owner, "hr_line_link_get", { employeeId: E.eS })];
    const row = await P.hrLineLink.findFirst({ where: { id: link.id } });
    const n1 = (await audits("hr.line.unlink")).length;
    await LINE.employeeLineStatus(cA, await V(W.owner), { employeeId: E.eS });
    const after = await P.hrLineLink.findFirst({ where: { id: link.id } });
    await P.hrEmployee.update({ where: { id: E.eS }, data: { linkedUserId: U.staff.id } });
    ck("T7", { good: good.body.data?.state === "ACTIVE" && good.body.data.linkedAt === "2026-06-01T00:00:00.000Z", none: r.body.data?.state === "NONE" && t.state === "NONE", kept: row.status === "ACTIVE" && n1 === n0, control: after.status === "ENDED" }, JSON.stringify([good.body, r.body, row.status]));
  }
  // ── T10 ──
  {
    const lv = (await P.hrLeave.create({ data: { ...base, employeeId: E.e1, policyId: polP, type: "PERSONAL", fromDate: dbDate("2031-03-03"), toDate: dbDate("2031-03-04"), status: "PENDING", days: 2 } })).id as string;
    await ent(E.e1, "2031-03-03", u1);
    await ent(E.e1, "2031-03-04", u2);
    const far2 = await emp("ฝั่งใต้", { unitId: u2 });
    for (let i = 0; i < 7; i++) await emp(`ว่าง${i}`);
    await unlimit();
    const raw = await AVAIL.leaveDutyHints(cA, await V(W.owner), { leaveId: lv });
    const [no, noM, k, m] = [await rest(`/leaves/${lv}/coverage`, K.noRoster), await mcp(K.noRoster, "hr_leaves_coverage", { leaveId: lv }), await rest(`/leaves/${lv}/coverage`, K.full), await tool(W.mgrA, "hr_leaves_coverage", { leaveId: lv })];
    const it = k.body.data?.items ?? [];
    ck("T10", { rest: no.code === "403:scope_missing", mcp: noM?.isError === true, two: it.length === 2, cap: it.every((x: Any) => x.candidates.length <= 5) && it[0]?.candidates.length === 5 && it[0].candidateCount === raw.items[0].candidates.length && it[0].candidateCount > 5, mgr: m.items?.length === 1 && m.items[0].unitId === u1 && !JSON.stringify(m).includes(far2) && !JSON.stringify(m).includes(E.e2), control: JSON.stringify(it[1]).includes(far2) }, `${no.code} ${JSON.stringify(noM).slice(0, 120)} ${JSON.stringify([it, m]).slice(0, 400)}`);
  }
  // ── T12 ──
  {
    const r = await tool(W.payA, "hr_ot_requests_list", { from: "2026-06-01", to: "2026-06-30" });
    const of = (e: string) => (r.rows ?? []).find((x: Any) => x.employeeId === e);
    ck("T12", { own: of(E.e1)?.amountSatang === 37_500, lent: !!of(eL) && (of(eL).amountSatang ?? null) === null && (of(eL).segments ?? null) === null }, JSON.stringify(r).slice(0, 400));
  }
  // ── N10 ──
  {
    const v = await V(W.mgrA);
    const [d, wk, no, x, k] = [await tool(W.mgrA, "hr_labor_headcount", { day: "2026-06-10" }), await tool(W.mgrA, "hr_labor_headcount", { week: "2026-06-10" }), await tool(W.mgrA, "hr_labor_headcount", { day: "2026-06-10", unitId: u2 }), await tool(W.mgrA, "hr_labor_get", { day: "2026-06-10" }), await rest("/labor/headcount?day=2026-06-10", K.old)];
    // HRAPI-24-FIX ▸ the same day for a key: before, with one more draft, and after that draft is published ◂
    const at9 = (r: Any): number => (r.body.data.hours as Any[]).find((h) => h.hour === 9)?.scheduled ?? 0;
    const kw = await rest("/labor/headcount?week=2026-06-10", K.old), k0 = await rest("/labor/headcount?day=2026-06-10", K.old);
    const extra = await P.hrRosterEntry.create({ data: { ...base, employeeId: E.eOwn, date: dbDate("2026-06-10"), shiftId: shift.shiftId, unitId: u1, startMin: 480, endMin: 1020, breakMin: 60, crossesMidnight: false, published: false } });
    const [k1, p1] = [await rest("/labor/headcount?day=2026-06-10", K.old), await tool(W.mgrA, "hr_labor_headcount", { day: "2026-06-10" })];
    await P.hrRosterEntry.update({ where: { id: extra.id }, data: { published: true, publishedAt: new Date() } });
    const k2 = await rest("/labor/headcount?day=2026-06-10", K.old);
    await P.hrRosterEntry.delete({ where: { id: extra.id } });
    const [rd, rw] = [await LAB.laborDay(cA, v, { unitId: null, day: "2026-06-10" }, { drafts: true }), await LAB.laborWeek(cA, v, { unitId: null, week: "2026-06-08" })];
    const want = rd.demand.hours.filter((h: Any) => h.scheduled > 0 || (h.needed ?? 0) > 0).map((h: Any) => `${h.hour}:${h.scheduled}:${h.needed ?? null}`);
    ck("N10", {
      day: want.length > 5 && canon(d.hours?.map((h: Any) => `${h.hour}:${h.scheduled}:${h.needed ?? null}`)) === canon(want), week: wk.days?.length === 7 && wk.days.every((y: Any, i: number) => y.day === rw.days[i].day && (y.scheduledAtPeak ?? null) === rw.days[i].scheduledAtPeak && (y.neededAtPeak ?? null) === rw.days[i].neededAtPeak),
      bare: ![d, wk, k.body.data].some((y) => /satang|"sales|cost|money|pct|name/i.test(JSON.stringify(y))), other: isErr(no), labor: isErr(x), key: k.st === 200,
      // HRAPI-24-FIX: for a key — no need, no draft; a person still counts the draft ◂
      keyNeed: k.body.data.publishedOnly === true && k.body.data.hours.length > 0 && k.body.data.hours.every((h: Any) => h.needed === null && h.scheduled > 0) && kw.body.data.days.every((y: Any) => y.neededAtPeak === null),
      keyDraft: [at9(k0), at9(k1), at9(k2)].join() === `${at9(k)},${at9(k)},${at9(k) + 1}` && at9({ body: { data: p1 } }) === at9({ body: { data: d } }) + 1,
    }, JSON.stringify([d, wk, no, k.code]).slice(0, 500));
  }
  // ── N11 ──
  {
    await unlimit();
    const n0 = (await audits("hr.api.requests.read")).length;
    const r = await rest("/requests?type=CERT", K.full);
    const rows = await audits("hr.api.requests.read");
    const lf = (await rest(`/employees/${E.e1}/lifecycle`, K.full)).text;
    ck("N11", { cert: r.body.data?.items.length === 1 && rows.length === n0 + 1 && rows[0].after.certCount === 1 && rows[0].after.count === 0 && rows[0].actorId === K.full.id, life: !/noteCount|"notes"|reasonCode/.test(lf) && !lf.includes(X.note) }, `${r.code} ${rows.length - n0} ${JSON.stringify(rows[0]?.after)}`);
  }
  // ── T9 ──
  {
    await P.hrTimeCorrection.createMany({ data: Array.from({ length: 12 }, (_, i) => corr(E.e1, addDay("2026-07-01", i), { reason: "ย".repeat(450) })) });
    const a = { type: "CORRECTION" };
    const first = await tool(W.owner, "hr_requests_list", { ...a, limit: 12 });
    const ids: string[] = [];
    let cur: string | undefined;
    for (let i = 0; i < 20; i++) {
      const r = await tool(W.owner, "hr_requests_list", { ...a, limit: 3, ...(cur ? { cursor: cur } : {}) });
      ids.push(...(r.items ?? []).map((x: Any) => x.id));
      if (r.cut || !(cur = r.nextCursor)) break;
    }
    ck("T9", { cut: first.cut?.list === "items" && first.cut.shown === first.items.length && first.cut.of === 12 && first.items.length < 12, cursor: !("nextCursor" in first), walk: ids.length === 14 && new Set(ids).size === 14 }, `${JSON.stringify(first.cut)} walk=${ids.length}`);
  }
  // ── T11 ── (last: thousands of rows)
  {
    await unlimit();
    const many = async (model: string, rows: Any[]) => { for (let i = 0; i < rows.length; i += 2_500) await P[model].createMany({ data: rows.slice(i, i + 2_500) }); };
    const seq = (len: number) => Array.from({ length: len }, (_, i) => i);
    await many("hrTimeCorrection", seq(400).map((i) => corr(E.e1, addDay("2028-01-01", i), { status: "CANCELLED" })));
    await many("hrOtRequest", seq(500).map((i) => ot(E.e1, "2028-01-01", { status: "CANCELLED", startAt: new Date(at("2028-01-01", "01:00").getTime() + i * 60_000) })));
    await many("hrShiftSwapRequest", seq(500).map(() => ({ ...base, requesterEmployeeId: E.e1, fromEntryId: far, targetEmployeeId: E.eS, status: "CANCELLED" })));
    await many("hrAttendance", seq(5_001).map((i) => ({ ...base, employeeId: E.eS, kind: "IN", at: new Date(at("2028-02-01", "00:00").getTime() + i * 60_000) })));
    await many("hrOnboardingTask", seq(2_000).map((i) => ({ ...base, employeeId: E.e1, kind: "ONBOARDING", title: `งาน ${i}` })));
    await many("hrAttendanceDay", seq(20_000).map((i) => ({ ...base, employeeId: E.e1, unitId: u1, date: dbDate(addDay(today, -1 - (i % 30))), slotKey: `ros:m${i}`, status: "ON_TIME", judgedAt: new Date() })));
    const calls: [string, string, string, Any][] = [
      ["corrections", "/corrections", "hr_corrections_list", {}], ["ot", "/ot-requests?from=2028-01-01&to=2028-01-31", "hr_ot_requests_list", { from: "2028-01-01", to: "2028-01-31" }], ["swaps", "/swaps", "hr_swaps_list", {}],
      ["punches", `/employees/${E.eS}/punches?from=2028-02-01&to=2028-02-28`, "hr_punches_list", { employeeId: E.eS, from: "2028-02-01", to: "2028-02-28" }], ["due", "/lifecycle/due", "hr_lifecycle_due", {}], ["recompute", "/attendance/recompute-needed", "hr_attendance_recompute_needed", {}],
    ];
    const bad: string[] = [];
    for (const [id, path, name, args] of calls) {
      const [r, t] = [await rest(path, K.full), await tool(W.owner, name, args)];
      if (r.st !== 200 || r.body.truncated !== true) bad.push(`${id} rest ${r.code} ${r.body.truncated}`);
      if (t.truncated !== true || t.cut?.list !== (id === "recompute" ? "days" : "rows")) bad.push(`${id} tool ${JSON.stringify(t.cut)}`);
    }
    ck("T11", { all: bad.length === 0 }, bad.join(" | "));
  }
}

let crashed = "";
try {
  statics();
  await db();
} catch (e) {
  crashed = `${errText(e)} ${e instanceof Error ? (e.stack ?? "").split("\n").slice(1, 4).join(" ") : ""}`;
  console.log(`💥 ${crashed}`);
}
const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
await sweepTenants(P, fx.tenants);
await cleanupFx(P, fx, SLUG);
const left = [...(await residueOf(P, fx, SLUG, SLUG_PREFIX)), ...(await sweepResidue(P, fx.tenants))];
chk("Z1", left.length === 0, "none", left.join(",") || "none");
process.exitCode = finish({ forced: true, crashed, missing: [] });
await P.$disconnect?.();
