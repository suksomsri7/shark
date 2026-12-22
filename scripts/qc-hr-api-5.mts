// QC — HRAPI-5: settings ops (S2–S18 + P40) — shifts · leave types · holidays · clock-in points/rounds · attendance · OT · labour target · lifecycle · LINE · normal hours
//   Every op runs through the real doors (REST route · runTool → executeProposal · MCP). "Same as the screen" = twin systems: A through the op, B through the REAL server action
//   (cookie session of the same user) — the settings rows of both systems must end up equal, and both sides must agree on who is refused.
// Run: bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/qc-hr-api-5.mts
import { type Any, type Base, type Sev, HR_FORBIDDEN_DTO_KEYS, canon, cleanupFx, dbDate, errText, failedKeys, makeFixtures, makeRegistry, qc4Env, rd, residueOf, srt, tagOf } from "./qc-hr-lib.mjs";
import { BAD_KEY, HR_READ, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";
import { cardGaps } from "./hr-api-card-test.mjs";

const SUITE = "qc-hr-api-5";
const SLUG_PREFIX = "qc-hr-api5-";
const CHECKS = `
S1|C|[pure] 22 writes + 2 reads registered · writes use hr.settings.write, reads hr.settings.read, skill hr_settings, explicit personKeys + channel + tier · every write has target + card · no input field named reason
S2|C|[pure] ORACLE-EDIT (HRAPI-5-FIX · B1 B2 N9) every setting that changes how pay is calculated (holidays, leave types, shift times and grace, how a day is judged, clock-in window, OT rounding, normal hours) is tier 3, tool-only, two-step, with basis · every other write is rest+tool, tier 2
S3|M|[pure] suggested names of the legal leave types = the names of the settings form
E1|C|[db] effect = the screen: each op on system A and the real server action on system B leave equal settings rows
E2|C|[db] answers carry the stored values; replay with the same Idempotency-Key = same answer, marked, no second write
G1|C|[db] viewer matrix OWNER / MANAGER all / MANAGER one branch / STAFF+key all / STAFF+key one branch / STAFF: the tool + confirm path agrees with the real action on every op and row scope
G2|C|[db] a person without the right cannot confirm: refused, nothing written, proposal stays PENDING · the owner then confirms once · second confirm refused
G3|C|[db] OWNER-only: normal hours and switching the automatic revocations off are refused for a MANAGER at propose and at confirm
R1|C|[rest] key without hr.settings.write (old read / leave / operate keys) ⇒ 403 scope_missing on all 24 ops · key of another HR system ⇒ 403/404 · nothing written
R2|C|[rest] every money setting over REST ⇒ 403 human_confirmation_required naming the tool, nothing written
N1|C|[db] row of another system, another shop and an unknown id ⇒ the same 404 bytes on every row op (REST) and the same refusal (tool) · foreign branch ⇒ 404
C1|C|[db] card: changing any one input field changes the text of the confirmation card (every op, every field)
C2|C|[db] a change too long for the card is not proposed · the card of a move says a place was already set and shows the proposed place, never the stored coordinates
F1|C|[db] refusals are errors, never success: duplicate 409 · in-use 409 · out of rules 422 · empty patch / unknown field / legacy fields 422 — nothing written
F2|C|[db] refused at confirm (somebody added the same thing meanwhile: duplicate, or stale when the op has a basis) ⇒ proposal FAILED, not EXECUTED, nothing written
B1|C|[db] stale: the current value changed after proposing ⇒ FAILED, nothing written — every op that changes or removes something
P1|C|[db] PDPA: first switch-on of mobile clock-in is refused on REST and tool (a person ticks it on the screen); after that the op can switch it
A1|C|[db] audit: one service row by the real user + one API row (key / confirmer with proposalId), no names, no coordinates
M1|C|[db] MCP: hr-admin key lists the 24 tools, reads run, a write returns pendingConfirmation and is applied when the owner confirms · hr-read key sees none
Z0|C|[db] forbidden-field scan of every answer (keys + stored coordinates + seeded secrets)
Z1|C|no residue
`.trim().split("\n").map((l) => {
  const [id, sv, t] = l.split("|");
  return [`API5-${id}`, "HRAPI-5", (sv === "C" ? "CRITICAL" : "MAJOR") as Sev, "GREEN" as Base, t] as const;
});
const { chk, finish } = makeRegistry(SUITE, "API5-", CHECKS);
const ck = (id: string, r: Record<string, unknown>, extra = "") => chk(id, Object.values(r).every(Boolean), "all true", `${failedKeys(r)} ${extra}`.slice(0, 900));

const { AsyncLocalStorage } = await import("node:async_hooks");
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const { P, coreHash } = await qc4Env(SUITE); // AsyncLocalStorage must exist before anything of Next loads
const REG = (await import("@/lib/modules/hr/api/registry")) as Any;
const RT = (await import("@/app/api/v1/hr/[...path]/route")) as Any;
const MCP = (await import("@/app/api/v1/mcp/route")) as Any;
const TOOLS = (await import("@/lib/ai/tools")) as Any;
const PROPS = (await import("@/lib/ai/proposals")) as Any;
const BR = (await import("@/lib/modules/hr/api/tools")) as Any;
const AIA = (await import("@/lib/ai/actor")) as Any;
const CONV = (await import("@/lib/ai/conversation-owner")) as Any;
const SC = (await import("@/lib/api-keys/scopes")) as Any;
const AK = (await import("@/lib/api-keys/service")) as Any;
const OPS5 = (await import("@/lib/modules/hr/api/ops/settings")) as Any;
const POL5 = (await import("@/lib/modules/hr/api/ops/settings-policies")) as Any;
const T = ((await import("@/lib/modules/hr/ai-rules")) as Any).HR_AI_TEXT.th;
const CLK = (await import("@/lib/modules/hr/clock-settings")) as Any;
const sysSvc = (await import("@/lib/modules/system/service")) as Any;
const act = {
  ...((await import("@/lib/modules/hr/settings-actions")) as Any),
  ...((await import("@/lib/modules/hr/leave-presets-actions")) as Any),
  ...((await import("@/lib/modules/hr/attendance-actions")) as Any),
  ...((await import("@/lib/modules/hr/ot-actions")) as Any),
  ...((await import("@/lib/modules/hr/labor-actions")) as Any),
  ...((await import("@/lib/modules/hr/lifecycle-actions")) as Any),
  ...((await import("@/lib/modules/hr/line-actions")) as Any),
  ...((await import("@/lib/modules/hr/work-entries-actions")) as Any),
};

/** Next request scope in process (same technique as qc-hr-h1.2 / h0.3) so requireTenant() reads the cookie of the acting user */
const wk = (await import("next/dist/server/app-render/work-async-storage.external.js" as string)) as Any;
const wu = (await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string)) as Any;
const nc = (await import("next/dist/server/web/spec-extension/cookies.js" as string)) as Any;
async function screen(cookie: string, fn: () => Promise<Any>): Promise<{ ok: boolean; note: string }> {
  const req = new Request("http://qc.local/app", { headers: { cookie, "user-agent": SUITE, "x-forwarded-for": "203.0.113.55" } });
  const jar = new nc.RequestCookies(req.headers);
  const w = { route: "/app", page: "/app/page", forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const u = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname: "/app", search: "" } };
  try {
    const r = await wk.workAsyncStorage.run(w, () => wu.workUnitAsyncStorage.run(u, fn));
    return { ok: r?.ok === true, note: String(r?.reason ?? "ok") };
  } catch (e) {
    const d = String((e as Any)?.digest ?? "");
    return d.startsWith("NEXT_REDIRECT") ? { ok: /life=ok/.test(d), note: d } : { ok: false, note: errText(e) };
  }
}
const fd = (o: Record<string, unknown>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) f.set(k, String(v));
  return f;
};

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
const OUT: { who: string; s: string }[] = [];
const MINE: Any[] = [...OPS5.SETTINGS_ROW_OPS, ...POL5.SETTINGS_POLICY_OPS];
const WRITES = MINE.filter((o) => o.kind !== "read");
const op = (id: string) => MINE.find((o) => o.id === id);
const MONEY = ["shifts.setTimes", "leavePolicies.create", "leavePolicies.update", "leavePolicies.setPaid", "leavePolicies.archive", "holidays.create", "holidays.update", "holidays.delete", "holidays.applyPreset", "clockPolicy.put", "attendancePolicy.put", "otPolicy.put", "normalMinutes.put"];
const LAT = 13.456789;
const LNG = 100.987654;

function statics(): void {
  const src = rd("src/lib/modules/hr/api/ops/settings.ts") + rd("src/lib/modules/hr/api/ops/settings-policies.ts");
  const names = J(rd("src/messages/th/common.json")).hr.settings.lawPresets.k;
  ck("S1", {
    n: WRITES.length === 22 && MINE.length === 24, reg: MINE.every((o) => REG.HR_OPS.includes(o)), action: MINE.every((o) => o.action === (o.kind === "read" ? "hr.settings.read" : "hr.settings.write") && o.tool.skill === "hr_settings"),
    keys: MINE.every((o) => canon(o.hr.personKeys) === canon(["hr.employee.create"])), channel: (src.match(/^ {4}channel: "/gm) ?? []).length + (src.match(/hr: \{ channel: "/g) ?? []).length === 24,
    card: WRITES.every((o) => typeof o.hr.target === "function" && typeof o.hr.card === "function"), reason: MINE.every((o) => !("reason" in (o.input?.shape ?? {}))),
  }, `${WRITES.length}/${MINE.length}`);
  ck("S2", { money: MONEY.every((i) => op(i).hr.tier === 3 && op(i).hr.channel === "tool" && op(i).tool.risk === "DESTRUCTIVE" && typeof op(i).hr.basis === "function"), rest: WRITES.filter((o) => !MONEY.includes(o.id)).every((o) => o.hr.tier === 2 && o.hr.channel === "rest+tool"), kinds: MONEY.every((i) => PROPS.DESTRUCTIVE_KINDS.has(`hr.${i}`)) });
  chk("S3", canon(names) === canon(OPS5.PRESET_NAME_TH), "same", JSON.stringify(names).slice(0, 200));
}

async function db(): Promise<void> {
  const S = await seedH48(P, fx, sysSvc, tag);
  const { TA, TB, u1, u2, uB, sB, U, SEC, RAND } = S;
  const sys = async (n: string) => (await sysSvc.createSystem(TA, "HR", `${n} ${tag}`)).id as string;
  const [A, B, X] = [await sys("ตั้งค่า เอ"), await sys("ตั้งค่า บี"), await sys("ตั้งค่า อื่น")];
  const kb = await P.kanbanBoard.create({ data: { tenantId: TA, systemId: (await sysSvc.createSystem(TA, "KANBAN", `งาน ${tag}`)).id, name: `บอร์ดบุคคล ${tag}` } }) as Any;
  const mk = (t: string, r: "OWNER" | "MANAGER" | "STAFF", ua: string[], p: Record<string, boolean>) => fx.mkUser(TA, t, `QC API5 ${t} ${tag}`, r, ua, p);
  const W: Record<string, Any> = {
    owner: U.owner, mgrAll: await mk("mgrall", "MANAGER", ["*"], {}), mgr1: await mk("mgr1", "MANAGER", [u1], {}), keyAll: await mk("keyall", "STAFF", ["*"], { "hr.employee.create": true }),
    key1: await mk("key1", "STAFF", [u1], { "hr.employee.create": true }), staff: await mk("none", "STAFF", ["*"], { "hr.leave.request": true }),
  };
  const co = await mk("co", "OWNER", [], {}); // second owner, demoted and restored by G2/G3
  const bundle = (i: string) => (SC.API_SCOPE_BUNDLES as Any[]).find((x) => x.id === i).scopes as string[];
  const key = async (label: string, scopes: string[], s: string) => {
    const k = await AK.createApiKey({ tenantId: TA }, `QC API5 ${label} ${tag}`, { scopes, systemId: s, createdById: U.owner.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys: s };
  };
  type K = Awaited<ReturnType<typeof key>>;
  const K = { admin: await key("admin", bundle("hr-admin"), A), read: await key("read", HR_READ, A), leave: await key("leave", bundle("hr-leave"), A), operate: await key("oper", bundle("hr-operate"), A), other: await key("other", bundle("hr-admin"), X) };

  // ── doors ──
  let n = 0;
  const unlimit = () => P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE ANY($1::text[])`, Object.values(K).map((k) => `%${k.id}`));
  const rest = async (k: K, method: string, path: string, body?: unknown, idem?: string) => {
    if (++n % 40 === 0) await unlimit();
    const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": idem ?? `api5-${tag}-${n}` }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
    const s = await r.text();
    OUT.push({ who: `rest:${method} ${path}`, s });
    const b = J(s);
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b, replay: r.headers.get("Idempotent-Replayed") === "true" };
  };
  const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const convs = new Map<string, string>();
  const tool = async (who: Any, name: string, args: Any, systemId = A) => {
    const actor = who.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(TA, who.id, await mem(who));
    if (!convs.has(who.id)) convs.set(who.id, (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor }), tenantId: TA, title: "qc api5" } })).id);
    const s = await TOOLS.runTool({ tenantId: TA, actor, conversationId: convs.get(who.id), systemId }, name, args);
    OUT.push({ who: `tool:${name}`, s });
    return J(s);
  };
  const isErr = (r: Any) => typeof r?.error === "string";
  const confirm = async (w: Any, id: string) => {
    const o = { userId: w.id };
    const r = await PROPS.executeProposal(await mem(w), { tenantId: TA }, id, o);
    return r.needsSecondConfirm ? PROPS.executeProposal(await mem(w), { tenantId: TA }, id, { ...o, confirm2x: true }) : r;
  };
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  const pathOf = (o: Any, params: Any) => o.path.replace(/\{(\w+)\}/g, (_: string, k: string) => params[k]) as string;

  /** every settings row of one system without ids/times (twin comparison) · notice time → yes/no */
  const state = async (s: string): Promise<Any> => {
    const w = { where: { systemId: s } };
    const strip = (rows: Any[]) => rows.map(({ id: _i, systemId: _s, tenantId: _t, createdAt: _c, updatedAt: _u, noticeAcceptedAt, ...r }) => canon({ ...r, ...(noticeAcceptedAt === undefined ? {} : { notice: !!noticeAcceptedAt }) })).sort();
    const [sh, lp, ho, cs, sy] = await Promise.all([P.hrShift.findMany(w), P.hrLeavePolicy.findMany(w), P.hrHoliday.findMany(w), P.hrClockSite.findMany(w), P.appSystem.findFirst({ where: { id: s } })]);
    return { shifts: strip(sh), policies: strip(lp), holidays: strip(ho), sites: strip(cs), settings: canon(sy.settings ?? {}) };
  };
  const same = async () => {
    const [a, b] = [await state(A), await state(B)];
    return Object.keys(a).filter((k) => canon(a[k]) !== canon(b[k])).map((k) => `${k}: ${canon(a[k]).slice(0, 260)} ≠ ${canon(b[k]).slice(0, 260)}`);
  };
  const wipe = async (s: string) => {
    for (const m of ["hrShift", "hrLeavePolicy", "hrHoliday", "hrClockSite"]) await P[m].deleteMany({ where: { systemId: s } });
    await P.appSystem.update({ where: { id: s }, data: { settings: {} } });
  };
  // ── targets (raw rows, same content on both systems) ──
  const shiftOf = async (s: string, unitId: string | null, name: string, tid = TA) => (await P.hrShift.create({ data: { tenantId: tid, systemId: s, unitId, name, startMin: 480, endMin: 1020, breakMin: 60 } })).id as string;
  const polOf = async (s: string, unitId: string | null, name: string, tid = TA) => (await P.hrLeavePolicy.create({ data: { tenantId: tid, systemId: s, unitId, category: "PERSONAL", name, quotaDays: "10", paid: true } })).id as string;
  const holOf = async (s: string, unitId: string | null, day: string, tid = TA) => (await P.hrHoliday.create({ data: { tenantId: tid, systemId: s, unitId, date: dbDate(day), name: `หยุด ${day}`, kind: "SHOP" } })).id as string;
  type Case = { op: string; row?: "shift" | "policy" | "holiday"; params?: (id: string, u: string | null) => Any; input: (u: string | null, q: string) => Any; screen: (s: string, id: string, u: string | null, q: string) => Promise<Any>; wideOnly?: boolean; alt: Any; before?: (s: string) => Promise<unknown> };
  const LINE = { enabled: true, events: { ROSTER: true, LEAVE: false, OT: true, SWAP: true, SLIP: false }, mode: "DIGEST", digestAt: "18:00", monthlyCap: 500, unitId: null };
  const LIFE = (await import("@/lib/modules/hr/lifecycle")) as Any;
  const TPL = [...LIFE.ONBOARDING_TEMPLATE.filter((r: Any) => r.key !== "roster").map((r: Any) => (r.key === "sso" ? { ...r, dueDays: 5 } : { ...r })), { key: "shirt", title: "รับเสื้อ", dueDays: 0 }];
  const TPO = LIFE.OFFBOARDING_TEMPLATE.filter((r: Any) => r.key !== "certificate").map((r: Any) => ({ ...r }));
  const tplText = (t: Any[]) => t.map((r) => `${r.key} | ${r.title} | ${r.dueDays}`).join("\n");
  const wide = { wideOnly: true };
  const uf = (u: string | null) => (u ? { unitId: u } : {});
  /** the screen has one form for judging + alerts: the person changes some boxes, the rest is submitted as shown */
  const attForm = async (s: string, patch: Any) => {
    const v = { ...((await CLK.getAttendancePolicy({ tenantId: TA, systemId: s })) as Any), ...patch };
    return act.saveAttendancePolicyAction(fd({ systemId: s, ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === true ? "on" : x === false ? undefined : (x ?? "")])) }));
  };
  const CASES: Case[] = [
    { op: "shifts.create", input: (u, q) => ({ name: `ค่ำ ${q}`, startMin: 960, endMin: 0, breakMin: 30, graceMin: 5, code: "N1", colour: "shift-3", sortOrder: 4, ...uf(u) }), screen: (s, _i, u, q) => act.createShiftAction(fd({ systemId: s, name: `ค่ำ ${q}`, start: "16:00", end: "00:00", breakMin: 30, graceMin: 5, code: "N1", colour: "shift-3", sortOrder: 4, ...uf(u) })), alt: { name: "อื่น", startMin: 600, endMin: 1200, breakMin: 45, graceMin: 9, code: "Z", colour: "shift-9", sortOrder: 8, unitId: u1, crossesMidnight: { value: true, $with: { endMin: 60 } } } },
    { op: "shifts.update", row: "shift", params: (id) => ({ shiftId: id }), input: (_u, q) => ({ name: `แก้ ${q}`, colour: "shift-2", sortOrder: 3, code: null }), screen: (s, id, _u, q) => act.updateShiftAction(fd({ systemId: s, id, name: `แก้ ${q}`, colour: "shift-2", sortOrder: 3, code: "" })), alt: { name: "อื่น", code: "Z", colour: "shift-9", sortOrder: 8 } },
    { op: "shifts.setTimes", row: "shift", params: (id) => ({ shiftId: id }), input: () => ({ endMin: 1080, graceMin: 0 }), screen: (s, id) => act.updateShiftAction(fd({ systemId: s, id, endMin: 1080, graceMin: 0 })), alt: { startMin: 600, endMin: 1200, breakMin: 45, graceMin: 9, crossesMidnight: { value: true, $with: { endMin: 60 } } } },
    { op: "shifts.archive", row: "shift", params: (id) => ({ shiftId: id }), input: () => ({}), screen: (s, id) => act.archiveShiftAction(fd({ systemId: s, id })), alt: {} },
    { op: "leavePolicies.create", input: (u, q) => ({ name: `ลาบวช ${q}`, category: "OTHER", paid: false, quotaDays: 15.5, carryMaxDays: 2, carryExpiresMonthDay: "03-31", minServiceDays: 90, allowHalfDay: false, firstYearProrata: true, attachmentAfterDays: 2, yearStartMonth: 4, ...uf(u) }), screen: (s, _i, u, q) => act.createLeavePolicyAction(fd({ systemId: s, name: `ลาบวช ${q}`, category: "OTHER", paid: "false", quotaDays: "15.5", carryMaxDays: "2", carryExpiresMonthDay: "03-31", minServiceDays: "90", allowHalfDay: "false", firstYearProrata: "on", attachmentAfterDays: "2", yearStartMonth: "4", ...uf(u) })), alt: { name: "อื่น", category: "SICK", paid: true, quotaDays: 20, carryMaxDays: 1, carryExpiresMonthDay: "06-30", minServiceDays: 30, allowHalfDay: true, firstYearProrata: false, attachmentAfterDays: 7, yearStartMonth: 9, unitId: u1 } },
    { op: "leavePolicies.update", row: "policy", params: (id) => ({ policyId: id }), input: (_u, q) => ({ name: `ลาแก้ ${q}`, quotaDays: 12, carryMaxDays: 3.5, attachmentAfterDays: null }), screen: (s, id, _u, q) => act.updateLeavePolicyAction(fd({ systemId: s, id, name: `ลาแก้ ${q}`, quotaDays: "12", carryMaxDays: "3.5", attachmentAfterDays: "" })), alt: { name: "อื่น", category: "SICK", quotaDays: 20, carryMaxDays: 1, carryExpiresMonthDay: "06-30", minServiceDays: 30, allowHalfDay: false, firstYearProrata: true, attachmentAfterDays: 7, yearStartMonth: 9 } },
    { op: "leavePolicies.setPaid", row: "policy", params: (id) => ({ policyId: id }), input: () => ({ paid: false }), screen: (s, id) => act.updateLeavePolicyAction(fd({ systemId: s, id, paid: "false" })), alt: { paid: true } },
    { op: "leavePolicies.archive", row: "policy", params: (id) => ({ policyId: id }), input: () => ({}), screen: (s, id) => act.archiveLeavePolicyAction(fd({ systemId: s, id })), alt: {} },
    { op: "leavePolicies.addPreset", ...wide, before: (s) => P.hrLeavePolicy.deleteMany({ where: { systemId: s, name: { contains: "ทหาร" } } }), input: () => ({ key: "military", quotaDays: 45, minServiceDays: 10, attachmentAfterDays: 1 }), screen: (s) => act.addLeavePresetAction(fd({ systemId: s, preset: "military", name: "ลารับราชการทหาร", quotaDays: "45", paid: "true", minServiceDays: "10", attachmentAfterDays: "1" })), alt: { key: "paternity", name: "ลาทหารเกณฑ์", quotaDays: null, paid: false, minServiceDays: 3, attachmentAfterDays: null } },
    { op: "holidays.create", input: (u, q) => ({ date: `2031-0${1 + (q.length % 8)}-${String(10 + (q.charCodeAt(q.length - 1) % 18))}`, name: `หยุดร้าน ${q}`, kind: "SHOP", shopOpen: true, ...uf(u) }), screen: (s, _i, u, q) => act.upsertHolidayAction(fd({ systemId: s, date: `2031-0${1 + (q.length % 8)}-${String(10 + (q.charCodeAt(q.length - 1) % 18))}`, name: `หยุดร้าน ${q}`, kind: "SHOP", shopOpen: "on", ...uf(u) })), before: (s) => P.hrHoliday.deleteMany({ where: { systemId: s, date: { gte: dbDate("2031-01-01"), lt: dbDate("2032-01-01") } } }), alt: { date: "2031-12-25", name: "อื่น", kind: "PUBLIC", shopOpen: false, unitId: u1 } },
    { op: "holidays.update", row: "holiday", params: (id) => ({ holidayId: id }), input: (_u, q) => ({ name: `เลื่อน ${q}`, kind: "PUBLIC", shopOpen: true }), screen: (s, id, _u, q) => act.upsertHolidayAction(fd({ systemId: s, id, name: `เลื่อน ${q}`, kind: "PUBLIC", shopOpen: "on" })), alt: { date: "2031-12-25", name: "อื่น", kind: "SHOP", shopOpen: false, unitId: u1 } },
    { op: "holidays.delete", row: "holiday", params: (id) => ({ holidayId: id }), input: () => ({}), screen: (s, id) => act.deleteHolidayAction(fd({ systemId: s, id })), alt: {} },
    { op: "holidays.applyPreset", ...wide, input: () => ({ year: 2569 }), screen: (s) => act.applyHolidayPresetAction(fd({ systemId: s, year: 2569 })), alt: { year: 2570 } },
    { op: "clockSites.put", params: (_i, u) => ({ unitId: u ?? "all" }), input: () => ({ mobileEnabled: false, gpsRequired: true, centerLat: LAT, centerLng: LNG, radiusM: 120, minAccuracyM: 80 }), screen: (s, _i, u) => act.saveClockSiteAction(fd({ systemId: s, gpsRequired: "on", centerLat: LAT, centerLng: LNG, radiusM: 120, minAccuracyM: 80, ...uf(u) })), alt: { mobileEnabled: null, gpsRequired: false, centerLat: 14.1, centerLng: 101.2, radiusM: 300, minAccuracyM: 90 } },
    { op: "clockPolicy.put", ...wide, input: () => ({ earlyInMin: 60, closeGraceMin: 300 }), screen: (s) => act.saveClockPolicyAction(fd({ systemId: s, earlyInMin: 60, closeGraceMin: 300 })), alt: { earlyInMin: 90, closeGraceMin: 120 } },
    { op: "attendancePolicy.put", ...wide, input: () => ({ absentAfterMin: 90, earlyOutGraceMin: 5, otStepMin: 30, flagEarlyOut: false }), screen: (s) => attForm(s, { absentAfterMin: 90, earlyOutGraceMin: 5, otStepMin: 30, flagEarlyOut: false }), alt: { absentAfterMin: null, earlyOutGraceMin: 8, otStepMin: 5, flagEarlyOut: true } },
    { op: "attendanceAlerts.put", ...wide, input: () => ({ notInAlertMin: 20, alertsOn: true, alertEmployee: true }), screen: (s) => attForm(s, { notInAlertMin: 20, alertsOn: true, alertEmployee: true }), alt: { notInAlertMin: 25, alertsOn: false, alertEmployee: false } },
    { op: "otPolicy.put", ...wide, input: () => ({ afterHours: 48, maxAheadDays: 14, otRoundMin: 15 }), screen: (s) => act.saveOtPolicyAction(fd({ systemId: s, afterHours: 48, maxAheadDays: 14, otRoundMin: 15 })), alt: { afterHours: 12, maxAheadDays: 20, otRoundMin: 30 } },
    { op: "laborSettings.put", ...wide, input: () => ({ targetTenths: 305, splhSatang: 65_000, minStaff: 2 }), screen: (s) => act.saveLaborSettingsAction(fd({ systemId: s, targetPct: "30.5", splhBaht: "650", minStaff: "2" })), alt: { targetTenths: 250, splhSatang: null, minStaff: 3 } },
    { op: "lifecyclePolicy.put", ...wide, input: () => ({ probationLeadDays: 20, assignTo: "OWNER", kanban: { enabled: true, boardId: kb.id }, onboardingTemplate: TPL, autoRevokePin: true }), screen: (s) => act.saveLifecyclePolicyAction(fd({ systemId: s, probationLeadDays: 20, contractLeadDays: 30, assignTo: "OWNER", kanbanEnabled: "on", boardId: kb.id, autoRevokePin: "on", revokeAppAccess: "on", onboardingTemplate: tplText(TPL), offboardingTemplate: tplText(LIFE.OFFBOARDING_TEMPLATE) })), alt: { probationLeadDays: 7, contractLeadDays: 60, assignTo: "UNIT_MANAGER", kanban: { enabled: false, boardId: kb.id }, onboardingTemplate: TPL.slice(1), autoRevokePin: false, revokeAppAccess: false, offboardingTemplate: TPO } },
    { op: "linePolicy.put", ...wide, input: () => LINE, screen: (s) => act.saveLinePolicyAction(fd({ systemId: s, enabled: "on", ev_ROSTER: "on", ev_OT: "on", ev_SWAP: "on", mode: "DIGEST", digestAt: "18:00", monthlyCap: 500, unitId: "" })), alt: { enabled: false, events: { ...LINE.events, SLIP: true }, mode: "IMMEDIATE", digestAt: "09:30", monthlyCap: 77, unitId: u1 } },
    { op: "normalMinutes.put", ...wide, input: () => ({ normalMinutesPerDay: 450 }), screen: (s) => act.saveNormalMinutesAction(fd({ systemId: s, normalMinutesPerDay: 450 })), alt: { normalMinutesPerDay: 420 } },
  ];
  /** the whole lifecycle form in one request (REST only — too long for one confirmation card, see C2) */
  const LIFE_FULL: Case = { op: "lifecyclePolicy.put", ...wide, input: () => ({ probationLeadDays: 20, contractLeadDays: 45, assignTo: "OWNER", kanban: { enabled: true, boardId: kb.id }, onboardingTemplate: TPL, autoRevokePin: true, revokeAppAccess: true, offboardingTemplate: TPO }), screen: (s) => act.saveLifecyclePolicyAction(fd({ systemId: s, probationLeadDays: 20, contractLeadDays: 45, assignTo: "OWNER", kanbanEnabled: "on", boardId: kb.id, autoRevokePin: "on", revokeAppAccess: "on", onboardingTemplate: tplText(TPL), offboardingTemplate: tplText(TPO) })), alt: { probationLeadDays: 7, contractLeadDays: 60, assignTo: "UNIT_MANAGER", kanban: { enabled: false, boardId: kb.id }, onboardingTemplate: TPL.slice(1), autoRevokePin: false, revokeAppAccess: false, offboardingTemplate: TPO } };
  const target = async (c: Case, s: string, u: string | null, q: string) => (c.row === "shift" ? shiftOf(s, u, `เดิม ${q}`) : c.row === "policy" ? polOf(s, u, `เดิม ${q}`) : c.row === "holiday" ? holOf(s, u, `2030-0${1 + (q.length % 9)}-${String(10 + (q.charCodeAt(q.length - 1) % 18))}`) : "");
  const prep = async (c: Case, u: string | null, q: string) => {
    for (const s of [A, B]) {
      if (c.row === "holiday") await P.hrHoliday.deleteMany({ where: { systemId: s, date: { lt: dbDate("2031-01-01"), gte: dbDate("2030-01-01") } } });
      await c.before?.(s);
    }
    return [await target(c, A, u, q), await target(c, B, u, q)] as const;
  };
  const toolName = (c: Case) => op(c.op).tool.name as string;

  // ── E1 E2 ──
  {
    const bad: string[] = [];
    const rep: string[] = [];
    if (srt(CASES.map((c) => c.op)) !== srt(WRITES.map((o) => o.id))) bad.push("cases ≠ ops");
    for (const c of [...CASES, LIFE_FULL]) for (const u of c.wideOnly ? [null] : [null, u2]) {
      const q = `${u ? "b" : "a"}${CASES.indexOf(c) + 1}`;
      const [ia, ib] = await prep(c, u, q);
      const d0 = await same();
      if (d0.length) bad.push(`${c.op}:start ${d0[0]}`);
      const o = op(c.op);
      const params = c.params?.(ia, u) ?? {};
      const scr = await screen(W.owner.cookie, () => c.screen(B, ib, u, q));
      let data: Any = null;
      if (o.hr.channel === "tool") {
        const p = await tool(W.owner, toolName(c), { ...params, ...c.input(u, q) });
        const r = p.proposalId ? await confirm(W.owner, p.proposalId) : { ok: false, note: p.error };
        if (!r.ok) bad.push(`${c.op}:${r.note}`);
      } else {
        const ik = `api5-e-${tag}-${q}`;
        const r = await rest(K.admin, o.method, pathOf(o, params), c.input(u, q), ik);
        data = r.body.data;
        if (r.st !== 200) bad.push(`${c.op}:${r.code} ${r.body.error?.message_th} ${JSON.stringify(r.body.error?.details ?? "")}`);
        const s1 = canon(await state(A));
        const r2 = await rest(K.admin, o.method, pathOf(o, params), c.input(u, q), ik);
        if (r2.st !== 200 || !r2.replay || canon(r2.body.data) !== canon(data) || canon(await state(A)) !== s1) rep.push(`${c.op}:${r2.code}:${r2.replay}`);
        // the answer repeats what was sent (coordinates excepted)
        for (const [k, v] of Object.entries(c.input(u, q))) {
          const got = data?.[k];
          if (/^center|^key$|^year$/.test(k) || (c.op === "shifts.create" && k === "endMin")) continue;
          if (canon(typeof got === "string" && typeof v === "number" ? Number(got) : got) !== canon(v)) rep.push(`${c.op}.${k}=${canon(got)}`);
        }
      }
      if (!scr.ok) bad.push(`${c.op}:screen ${scr.note}`);
      const d = await same();
      if (d.length) bad.push(`${c.op}/${u ? "branch" : "shop"}: ${d[0]}`);
    }
    chk("E1", bad.length === 0, "equal", bad.slice(0, 5).join(" | ") || `${CASES.length} ops`);
    chk("E2", rep.length === 0, "echo + replay", rep.slice(0, 6).join(" | ") || "ok");
  }
  // ── G1 matrix ──
  {
    const bad: string[] = [];
    const seen = { yes: 0, no: 0 };
    for (const [who, w] of Object.entries(W)) for (const c of CASES) for (const u of c.wideOnly ? [null] : [null, u1, u2]) {
      await wipe(A);
      await wipe(B);
      const q = `ม${CASES.indexOf(c)}`;
      const [ia, ib] = await prep(c, u, q);
      const scr = await screen(w.cookie, () => c.screen(B, ib, u, q));
      const p = await tool(w, toolName(c), { ...(c.params?.(ia, u) ?? {}), ...c.input(u, q) });
      const r = p.proposalId ? await confirm(w, p.proposalId) : { ok: false };
      seen[r.ok ? "yes" : "no"]++;
      const d = await same();
      if (r.ok !== scr.ok || d.length) bad.push(`${who}/${c.op}/${u === u1 ? "u1" : u ? "u2" : "shop"}: screen ${scr.ok} tool ${r.ok} ${p.error ?? r.note ?? ""} ${d[0] ?? ""}`);
    }
    ck("G1", { same: bad.length === 0, both: seen.yes > 60 && seen.no > 60 }, `${seen.yes}/${seen.no} ${bad.slice(0, 5).join(" | ")}`);
    await wipe(A);
    await wipe(B);
  }
  // ── G2 G3 ──
  {
    const bad: string[] = [];
    for (const c of CASES) {
      const q = `ก${CASES.indexOf(c)}`;
      const [ia] = await prep(c, null, q);
      // the person who proposed loses the right / is limited to one branch before pressing confirm (own proposal ⇒ visibility cannot mask the check)
      const w = co;
      const setM = (role: string, unitAccess: string[], permissions: Any) => P.membership.updateMany({ where: { tenantId: TA, userId: w.id }, data: { role, unitAccess, permissions } });
      await setM("OWNER", [], {});
      const p = await tool(w, toolName(c), { ...(c.params?.(ia, null) ?? {}), ...c.input(null, q) });
      if (!p.proposalId) {
        bad.push(`${c.op}: ${p.error}`);
        continue;
      }
      const s0 = canon(await state(A));
      await setM("STAFF", ["*"], { "hr.leave.request": true });
      const r1 = await confirm(w, p.proposalId);
      await setM("MANAGER", [u1], { "hr.employee.create": true });
      const r2 = await confirm(w, p.proposalId);
      const r5 = await confirm(W.staff, p.proposalId);
      const still = (await prop(p.proposalId)).status;
      const s1 = canon(await state(A));
      const ref = ((await P.auditLog.findMany({ where: { tenantId: TA, action: "hr.ai.proposal.refused", targetId: p.proposalId } })) as Any[]).map((x) => x.after?.code);
      await setM("OWNER", [], {});
      const many = await Promise.all([0, 1, 2, 3].map(() => confirm(w, p.proposalId)));
      const s2 = canon(await state(A));
      const r4 = await confirm(w, p.proposalId);
      if (r1.ok || r2.ok || r5.ok || !/สิทธิ์/.test(r1.note) || r2.note !== T.no || still !== "PENDING" || s0 !== s1 || !ref.length) bad.push(`${c.op}: refused? ${r1.note}/${r2.note}/${still}/${s0 === s1}/${ref}`);
      if (many.filter((x) => x.ok).length !== 1 || s2 === s1 || r4.ok || canon(await state(A)) !== s2 || (await prop(p.proposalId)).status !== "EXECUTED") bad.push(`${c.op}: owner ${JSON.stringify(many)} again ${r4.ok}`);
    }
    chk("G2", bad.length === 0, "ok", bad.slice(0, 5).join(" | ") || "ok");
    await wipe(A);
    await wipe(B);
    const m1 = await tool(W.mgrAll, "hr_normal_minutes_update", { normalMinutesPerDay: 400 });
    const k1 = await tool(W.keyAll, "hr_normal_minutes_update", { normalMinutesPerDay: 400 });
    const role = (r: string) => P.membership.updateMany({ where: { tenantId: TA, userId: co.id }, data: { role: r, unitAccess: ["*"], permissions: { "hr.employee.create": true } } });
    const p1 = await tool(co, "hr_normal_minutes_update", { normalMinutesPerDay: 400 });
    const off = await tool(W.keyAll, "hr_lifecycle_policy_update", { revokeAppAccess: false });
    const p2 = await tool(co, "hr_lifecycle_policy_update", { autoRevokePin: false });
    await role("MANAGER");
    const [r1, r2] = [await confirm(co, p1.proposalId), await confirm(co, p2.proposalId)];
    const kept = [(await prop(p1.proposalId)).status, (await prop(p2.proposalId)).status];
    const none = canon((await P.appSystem.findFirst({ where: { id: A } })).settings) === "{}";
    await role("OWNER");
    const r3 = await confirm(co, p2.proposalId);
    ck("G3", { propose: isErr(m1) && isErr(k1) && isErr(off) && /เจ้าของร้าน/.test(off.error), confirm: !r1.ok && !r2.ok && r1.note === T.no && r2.note === T.no, kept: kept.every((x) => x === "PENDING"), none, owner: r3.ok }, JSON.stringify([m1, k1, off, r1, r2, r3, kept]).slice(0, 500));
    await wipe(A);
  }
  // ── R1 R2 ──
  {
    const bad: string[] = [];
    const s0 = canon(await state(A));
    const x0 = canon(await state(X));
    await unlimit();
    for (const o of MINE) {
      const c = CASES.find((y) => y.op === o.id);
      const path = pathOf(o, c?.params?.(RAND, null) ?? {});
      for (const k of [K.read, K.leave, K.operate]) {
        const r = await rest(k, o.method, path, c?.input(null, "x"));
        if (r.code !== "403:scope_missing") bad.push(`${o.id}:${r.code}`);
        if (!isErr(await tool(k, o.tool.name, { ...(c?.params?.(RAND, null) ?? {}), ...(c?.input(null, "x") ?? {}) }))) bad.push(`${o.id}:tool`);
      }
    }
    const own = await shiftOf(A, null, `ของเอ ${tag}`);
    const o1 = await rest(K.other, "PATCH", `/shifts/${own}`, { name: "แย่ง" });
    await P.hrShift.delete({ where: { id: own } });
    ck("R1", { scope: bad.length === 0, other: o1.code === "404:not_found", none: s0 === canon(await state(A)) && x0 === canon(await state(X)) }, `${o1.code} ${bad.slice(0, 5).join(" ")}`);
    const rows: Record<string, string> = { shift: await shiftOf(A, null, `เงิน ${tag}`), policy: await polOf(A, null, `เงิน ${tag}`), holiday: await holOf(A, null, "2030-09-09") };
    const s1 = canon(await state(A));
    const rs = [] as Any[];
    for (const id of MONEY) {
      const c = CASES.find((y) => y.op === id)!;
      rs.push({ id, r: await rest(K.admin, op(id).method, pathOf(op(id), c.params?.(rows[c.row ?? ""] ?? "", null) ?? {}), c.input(null, "ง")) });
    }
    // the same fields through the direct twin of the op are unknown fields, not a side door
    const side = [await rest(K.admin, "PATCH", `/shifts/${rows.shift}`, { graceMin: 240 }), await rest(K.admin, "PATCH", `/shifts/${rows.shift}`, { endMin: 1080 }), await rest(K.admin, "PATCH", "/settings/attendance/alerts", { flagEarlyOut: false })];
    ck("R2", { code: rs.every((x) => x.r.code === "403:human_confirmation_required"), hint: rs.every((x) => String(x.r.body.error.hint).includes(op(x.id).tool.name)), side: side.every((r) => r.code === "422:validation"), none: s1 === canon(await state(A)) }, `${rs.map((x) => `${x.id} ${x.r.code}`).join()} ${side.map((r) => r.code)}`);
  }
  // ── N1 ──
  {
    const bad: string[] = [];
    for (const c of CASES.filter((x) => x.row)) {
      const ids = [await target(c, X, null, `x${CASES.indexOf(c)}`), c.row === "shift" ? await shiftOf(sB, null, `บี ${c.op}`, TB) : c.row === "policy" ? await polOf(sB, null, `บี ${c.op}`, TB) : await holOf(sB, null, `2029-0${1 + (CASES.indexOf(c) % 9)}-11`, TB), RAND];
      const o = op(c.op);
      const rs: string[] = [];
      const ts: string[] = [];
      for (const id of ids) {
        if (o.hr.channel !== "tool") rs.push(canon({ ...(await rest(K.admin, o.method, pathOf(o, c.params!(id, null)), c.input(null, "n"))).body, requestId: 0 }));
        ts.push(canon(await tool(W.owner, o.tool.name, { ...c.params!(id, null), ...c.input(null, "n") })));
      }
      if (new Set(rs).size > 1 || (rs[0] && !rs[0].includes('"not_found"'))) bad.push(`${c.op}:rest ${rs[0]}`);
      if (new Set(ts).size !== 1 || !isErr(J(ts[0]))) bad.push(`${c.op}:tool ${ts[0]}`);
    }
    const f = [await rest(K.admin, "POST", "/shifts", { name: "ก", startMin: 1, endMin: 9, unitId: uB }), await rest(K.admin, "POST", "/shifts", { name: "ก", startMin: 1, endMin: 9, unitId: RAND }), await rest(K.admin, "PATCH", `/settings/clock-sites/${uB}`, { radiusM: 100 }), await rest(K.admin, "PUT", "/settings/line", { ...LINE, unitId: uB })];
    const ft = await tool(W.owner, "hr_shifts_create", { name: "ก", startMin: 1, endMin: 9, unitId: uB });
    ck("N1", { rows: bad.length === 0, unit: f.every((r) => r.code === "404:not_found"), bytes: canon(f[0]!.body.error) === canon(f[1]!.body.error), tool: isErr(ft) }, `${f.map((r) => r.code)} ${bad.slice(0, 3).join(" | ")}`);
  }
  // ── C1 C2 ──
  {
    const bad: string[] = [];
    let fields = 0;
    const cards: string[] = [];
    await wipe(A);
    for (const c of CASES) {
      const q = `ด${CASES.indexOf(c)}`;
      const [ia] = await prep(c, null, q);
      const params = c.params?.(ia, null) ?? {};
      if (c.op === "clockSites.put") await P.hrClockSite.create({ data: { tenantId: TA, systemId: A, unitId: null, centerLat: LAT + 1, centerLng: LNG, noticeAcceptedAt: new Date() } });
      const o = op(c.op);
      const tc = { tenantId: TA, systemId: A, person: { userId: U.owner.id, role: "OWNER" }, ownChat: true, conversationId: "x" };
      const base = { ...params, ...c.input(null, q) };
      const alts = c.op === "clockSites.put" ? { ...c.alt, mobileEnabled: true } : c.alt;
      if (srt(Object.keys(o.input.shape)) !== srt(Object.keys(alts))) bad.push(`${c.op}: fields`);
      fields += Object.keys(o.input.shape).length;
      for (const g of await cardGaps(BR, tc, o, base, alts)) bad.push(`${c.op} ${g}`);
      const byKey = await tool(K.admin, toolName(c), base);
      const full = String((await prop(byKey.proposalId))?.summary);
      cards.push(full);
      if (!full.startsWith(o.label) || (o.hr.basis && !/^(holidays\.applyPreset|\w+\.create)$/.test(c.op) && Object.keys(c.input(null, q)).length && !/→|เท่าเดิม/.test(full)) || JSON.stringify(byKey).includes("→")) bad.push(`${c.op}: ${full} / ${JSON.stringify(byKey)}`);
    }
    ck("C1", { ok: bad.length === 0, n: fields > 70 }, `${fields} fields · ${bad.slice(0, 5).join(" | ")}`);
    const long = Array.from({ length: 20 }, (_, i) => ({ key: `k${i}`, title: `รายการยาวมากสำหรับทดสอบการ์ดยืนยัน ${i} ${"ก".repeat(40)}`, dueDays: i }));
    const l = await tool(W.owner, "hr_lifecycle_policy_update", { onboardingTemplate: long });
    const lr = await rest(K.admin, "PATCH", "/settings/lifecycle", { onboardingTemplate: long });
    await P.hrClockSite.create({ data: { tenantId: TA, systemId: A, unitId: null, centerLat: LAT, centerLng: LNG } }).catch(() => P.hrClockSite.updateMany({ where: { systemId: A, unitId: null }, data: { centerLat: LAT, centerLng: LNG } }));
    const mv = await tool(K.admin, "hr_clock_sites_update", { unitId: "all", centerLat: LAT + 0.01, centerLng: LNG });
    const ms = String((await prop(mv.proposalId))?.summary);
    ck("C2", { long: isErr(l) && /แบ่งเสนอ/.test(l.error), rest: lr.st === 200, move: /ตำแหน่งที่ตั้งไว้แล้ว → /.test(ms) && !ms.includes(String(LAT)) && ms.includes(String(LAT + 0.01)) }, `${JSON.stringify(l)} ${lr.code} ${ms}`);
    if (process.env.QC_SHOW_CARDS) console.log(cards.join("\n\n"));
    await wipe(A);
  }
  // ── F1 F2 ──
  {
    const s = await shiftOf(A, null, "เช้า");
    const pol = await polOf(A, null, "ลากิจ");
    await holOf(A, null, "2030-05-05");
    const e = await fx.mkEmp(TA, A, `ใช้ลา ${tag}`, { unitId: u1, startDate: "2025-01-01" });
    await P.hrLeave.create({ data: { tenantId: TA, systemId: A, employeeId: e, policyId: pol, type: "PERSONAL", fromDate: dbDate("2026-06-02"), toDate: dbDate("2026-06-02"), status: "PENDING", days: 1 } });
    const s0 = canon(await state(A));
    const want: [string, string, Any, string][] = [
      ["POST", "/shifts", { name: "เช้า", startMin: 480, endMin: 960 }, "409:duplicate"],
      ["POST", "/shifts", { name: "ผิด", startMin: 480, endMin: 480 }, "422:unprocessable"],
      ["PATCH", `/shifts/${s}`, {}, "422:validation"],
      ["PATCH", `/shifts/${s}`, { name: "x", tenantId: TB }, "422:validation"],
      ["POST", "/leave-policies/presets", { key: "personal" }, "409:duplicate"],
      ["POST", "/leave-policies/presets", { key: "childcare" }, "422:unprocessable"],
      ["PATCH", "/settings/clock-sites/all", { centerLat: 13 }, "422:validation"],
            ["PUT", "/settings/labor", { targetTenths: 280, splhSatang: 10_050, minStaff: 1 }, "422:validation"],
      ["PUT", "/settings/line", { enabled: true }, "422:validation"],
      ["PATCH", "/settings/lifecycle", { kanban: { enabled: true, boardId: RAND } }, "422:unprocessable"],
      ["PATCH", "/settings/lifecycle", { onboardingTemplate: [TPL[0], TPL[0]] }, "422:validation"],
    ];
    const bad: string[] = [];
    for (const [m, p, b, w] of want) {
      const r = await rest(K.admin, m, p, b);
      if (r.code !== w || !/[ก-๙]/.test(String(r.body.error?.message_th))) bad.push(`${m} ${p} ${JSON.stringify(b).slice(0, 60)}: ${r.code} ${r.body.error?.message_th ?? JSON.stringify(r.body).slice(0, 80)}`);
    }
    // tool-only ops: refused while proposing, or by the service at confirm (FAILED) — with the reason, never written
    const X5 = ((await import("@/lib/modules/hr/settings")) as Any).SETTINGS_TEXT;
    const viaTool: [string, Any, string | null][] = [
      ["hr_leave_policies_create", { name: "ลากิจ", category: "OTHER" }, X5.policyDup],
      ["hr_leave_policies_create", { name: "ลาอื่น", category: "OTHER", allowHours: true }, null],
      ["hr_leave_policies_update", { policyId: pol, quotaDays: 2, carryMaxDays: 5 }, X5.carryMaxDays],
      ["hr_leave_policies_update", { policyId: pol, yearStartMonth: 5 }, X5.yearStartLocked],
      ["hr_holidays_create", { date: "2030-05-05", name: "ซ้ำ" }, X5.holidayDup],
      ["hr_holidays_create", { date: "2030-02-30", name: "ไม่มีวัน" }, null],
      ["hr_holidays_apply_preset", { year: 2040 }, ""],
      ["hr_clock_policy_update", { earlyInMin: 999 }, null],
      ["hr_shifts_set_times", { shiftId: s, startMin: 600, endMin: 600 }, ""],
    ];
    for (const [t, a, th] of viaTool) {
      const p = await tool(W.owner, t, a);
      const c = p.proposalId ? await confirm(W.owner, p.proposalId) : null;
      const said = c ? String(c.note) : String(p.error);
      const good = c ? !c.ok && (await prop(p.proposalId)).status === "FAILED" : isErr(p);
      if (!good || (th === null && c) || (th && !said.includes(th)) || !/[ก-๙]/.test(said)) bad.push(`${t} ${JSON.stringify(a).slice(0, 60)}: ${JSON.stringify(c ?? p).slice(0, 160)}`);
    }
    ck("F1", { codes: bad.length === 0, none: s0 === canon(await state(A)) }, bad.slice(0, 5).join(" | "));
    const ps = [await tool(W.owner, "hr_shifts_create", { name: "บ่าย", startMin: 720, endMin: 1200 }), await tool(W.owner, "hr_leave_policies_create", { name: "ลาบวช", category: "OTHER" }), await tool(W.owner, "hr_holidays_create", { date: "2030-06-06", name: "หยุด" }), await tool(W.owner, "hr_leave_policies_add_preset", { key: "sick" })];
    await shiftOf(A, null, "บ่าย");
    await polOf(A, null, "ลาบวช");
    await holOf(A, null, "2030-06-06");
    await P.hrLeavePolicy.create({ data: { tenantId: TA, systemId: A, category: "SICK", name: "ลาป่วยร้าน" } });
    const s1 = canon(await state(A));
    const rs = [] as Any[];
    for (const p of ps) rs.push({ ...(await confirm(W.owner, p.proposalId)), st: (await prop(p.proposalId)).status });
    ck("F2", { failed: rs.every((r) => !r.ok && r.st === "FAILED"), text: rs.every((r, i) => (i === 1 || i === 2 ? String(r.note).includes(T.stale) : /อยู่แล้ว/.test(r.note))), none: s1 === canon(await state(A)) }, JSON.stringify(rs).slice(0, 500));
    await P.hrLeave.deleteMany({ where: { systemId: A } });
    await P.hrEmployee.deleteMany({ where: { systemId: A } });
    await wipe(A);
  }
  // ── B1 ──
  {
    const bad: string[] = [];
    let cnt = 0;
    for (const c of CASES.filter((x) => op(x.op).hr.basis)) {
      const q = `บ${CASES.indexOf(c)}`;
      await wipe(A);
      const [ia] = await prep(c, null, q);
      const p = await tool(K.admin, toolName(c), { ...(c.params?.(ia, null) ?? {}), ...c.input(null, q) });
      if (c.op === "leavePolicies.create") await polOf(A, u1, "บวชของสาขา").then((id) => P.hrLeavePolicy.update({ where: { id }, data: { category: "OTHER" } }));
      else if (c.op === "holidays.create") await holOf(A, u1, c.input(null, q).date);
      else if (c.row === "shift") await P.hrShift.update({ where: { id: ia }, data: { breakMin: 11 } });
      else if (c.row === "policy") await P.hrLeavePolicy.update({ where: { id: ia }, data: { minServiceDays: 11 } });
      else if (c.row === "holiday") await P.hrHoliday.update({ where: { id: ia }, data: { name: "เปลี่ยนแล้ว" } });
      else if (c.op === "holidays.applyPreset") await holOf(A, null, "2026-01-01");
      else if (c.op === "clockSites.put") await P.hrClockSite.create({ data: { tenantId: TA, systemId: A, unitId: null, radiusM: 77 } });
      else await P.appSystem.update({ where: { id: A }, data: { settings: { hrClock: { earlyInMin: 11, closeGraceMin: 240 }, hrAttendance: { notInAlertMin: 11 }, hrOt: { afterHours: 11 }, hrLabor: { minStaff: 11 }, hrLifecycle: { probationLeadDays: 11 }, lineNotify: { monthlyCap: 11 }, hrWork: { normalMinutesPerDay: 411 } } } });
      const s0 = canon(await state(A));
      const r = await confirm(W.owner, p.proposalId);
      cnt++;
      if (r.ok || !String(r.note).includes(T.stale) || (await prop(p.proposalId)).status !== "FAILED" || canon(await state(A)) !== s0) bad.push(`${c.op}: ${r.ok} ${r.note} ${p.error ?? ""}`);
    }
    // row removed after proposing
    await wipe(A);
    const h = await holOf(A, null, "2030-07-07");
    const p = await tool(W.owner, "hr_holidays_delete", { holidayId: h });
    await P.hrHoliday.delete({ where: { id: h } });
    const g = await confirm(W.owner, p.proposalId);
    ck("B1", { stale: bad.length === 0, n: cnt === WRITES.length - 2, gone: !g.ok && (await prop(p.proposalId)).status === "FAILED" }, `${cnt} ${bad.slice(0, 4).join(" | ")} ${g.note}`);
    await wipe(A);
  }
  // ── P1 A1 ──
  {
    const path = `/settings/clock-sites/${u1}`;
    const place = { centerLat: LAT, centerLng: LNG };
    const r1 = await rest(K.admin, "PATCH", path, { mobileEnabled: true, ...place });
    const t1 = await tool(W.owner, "hr_clock_sites_update", { unitId: u1, mobileEnabled: true, ...place });
    const f1 = await rest(K.admin, "PATCH", path, { mobileEnabled: true, acceptPdpaNotice: true, ...place });
    const zero = (await P.hrClockSite.count({ where: { systemId: A } })) === 0;
    const r2 = await rest(K.admin, "PATCH", path, place);
    const scr = await screen(W.owner.cookie, () => act.saveClockSiteAction(fd({ systemId: A, unitId: u1, mobileEnabled: "on", gpsRequired: "on", ...place, radiusM: 150, minAccuracyM: 100, acceptPdpaNotice: "on" })));
    const r3 = await rest(K.admin, "PATCH", path, { mobileEnabled: false });
    const r4 = await rest(K.admin, "PATCH", path, { mobileEnabled: true });
    const gate = await tool(W.mgrAll, "hr_clock_sites_update", { unitId: "all", radiusM: 100 });
    ck("P1", { rest: r1.code === "403:human_confirmation_required", tool: isErr(t1) && /PDPA/.test(t1.error), noField: f1.code === "422:validation", zero, place: r2.st === 200 && r2.body.data.locationSet === true && r2.body.data.privacyAcknowledged === false, screen: scr.ok, off: r3.body.data?.mobileEnabled === false, on: r4.body.data?.mobileEnabled === true && r4.body.data?.privacyAcknowledged === true, mgr: isErr(gate) }, `${r1.code} ${JSON.stringify(t1)} ${f1.code} ${r2.code} ${scr.note} ${r3.code} ${r4.code}`);
    const t0 = new Date();
    await new Promise((r) => setTimeout(r, 20));
    const a = await rest(K.admin, "POST", "/shifts", { name: `ตรวจประวัติ ${tag}`, startMin: 60, endMin: 120 });
    const p = await tool(W.keyAll, "hr_shifts_archive", { shiftId: a.body.data.id });
    const arch = await confirm(W.keyAll, p.proposalId);
    const c0 = await rest(K.admin, "PATCH", path, { centerLat: LAT + 0.02, centerLng: LNG }); // moving a place already set = a person confirms
    const c = await rest(K.admin, "PATCH", path, { radiusM: 90 });
    const au = (await P.auditLog.findMany({ where: { tenantId: TA, createdAt: { gt: t0 } } })) as Any[];
    const by = (x: string) => au.filter((r) => r.action === x);
    ck("A1", {
      svc: by("hr.settings.shift.create").length === 1 && by("hr.settings.shift.create")[0].actorId === U.owner.id && by("hr.settings.shift.archive")[0]?.actorId === W.keyAll.id,
      api: by("hr.api.shifts.create")[0]?.actorType === "API_KEY" && by("hr.api.shifts.create")[0]?.targetId === a.body.data.id && by("hr.api.shifts.archive")[0]?.actorId === W.keyAll.id && by("hr.api.shifts.archive")[0]?.after?.proposalId === p.proposalId,
      site: c0.code === "403:human_confirmation_required" && c.st === 200 && by("hr.api.clockSites.put").length === 1, clean: !JSON.stringify(au).includes("ตรวจประวัติ") && !JSON.stringify(au).includes("13.47"),
    }, `${JSON.stringify([p, arch])} ${JSON.stringify(au.map((r) => [r.action, r.actorType, r.targetType]))}`.slice(0, 700));
    await wipe(A);
  }
  // ── M1 ──
  {
    let id = 0;
    const mcp = async (k: K, method: string, params: Any = {}) => {
      const r: Response = await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) }));
      const s = await r.text();
      if (method === "tools/call") OUT.push({ who: `mcp:${params.name}`, s });
      return J(s).result ?? J(s);
    };
    const call = (k: K, name: string, args: Any) => mcp(k, "tools/call", { name, arguments: { ...args, intent: "qc" } });
    const names = MINE.map((o) => o.tool.name);
    const list = async (k: K) => ((await mcp(k, "tools/list")).tools ?? []) as Any[];
    const [l1, l2] = [await list(K.admin), await list(K.read)];
    const mine = l1.filter((t) => names.includes(t.name));
    const ro = srt(mine.filter((t) => t.annotations.readOnlyHint).map((t) => t.name));
    const pr = await call(K.admin, "hr_leave_presets_list", {});
    const bo = await call(K.admin, "hr_lifecycle_boards_list", {});
    const w = await call(K.admin, "hr_clock_policy_update", { earlyInMin: 45 });
    const before = canon((await P.appSystem.findFirst({ where: { id: A } })).settings);
    const ok = await confirm(W.owner, w.structuredContent?.proposalId);
    const after = (await P.appSystem.findFirst({ where: { id: A } })).settings as Any;
    ck("M1", { all: mine.length === 24, ro: ro === srt(["hr_leave_presets_list", "hr_lifecycle_boards_list"]), none: !l2.some((t) => names.includes(t.name)), presets: pr.structuredContent?.rows?.length === 9 && pr.structuredContent.rows[0].name === "ลาป่วย", boards: bo.structuredContent?.rows?.some((r: Any) => r.id === kb.id), pending: w.structuredContent?.pendingConfirmation === true && before === "{}", applied: ok.ok && after.hrClock?.earlyInMin === 45 }, `${mine.length} ${ro} ${JSON.stringify([pr.isError, bo, w]).slice(0, 400)}`);
  }
  // ── Z0 ──
  {
    const extra = [...HR_FORBIDDEN_DTO_KEYS, "centerLat", "centerLng", "noticeAcceptedById", "noticeAcceptedAt", "tenantId", "systemId"];
    const hits: string[] = [];
    const walk = (v: Any, w: string): void => {
      if (Array.isArray(v)) v.forEach((x) => walk(x, w));
      else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (BAD_KEY(k, extra) && k !== "notice" && hits.push(`${w}.${k}`), walk(x, w));
    };
    for (const o of OUT) {
      const j = J(o.s);
      walk(j.result?.structuredContent ?? j.data ?? j, o.who);
      for (const [k, s] of Object.entries(SEC)) if (o.s.includes(String(s))) hits.push(`${o.who}~${k}`);
    }
    chk("Z0", OUT.length > 500 && hits.length === 0, "clean", `${OUT.length} answers · ${[...new Set(hits)].slice(0, 6)}`);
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
