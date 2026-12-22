// qc-hr-api-fix-lib.mts — shared harness of qc-hr-api-2b / -3b / -4b (HRAPI-24-FIX): real doors (REST route · runTool · executeProposal) on the lane DB
//   + payOf(): the REAL pay of an open month — builds work entries and a v2 draft run with a clock set after the month, reads the day and the pay lines, removes the draft again.
import { type Any, addDay, canon, cleanupFx, dbDate, makeFixtures, qc4Env, rd, residueOf, tagOf, vOf, weekdayOf, type Who } from "./qc-hr-lib.mjs";
import { HR_LEAVE, seedH48 } from "./qc-hr-h4.8-lib.mjs";
import { sweepResidue, sweepTenants } from "./qc-hr-h4.3-lib.mjs";

export const J = (s: unknown): Any => { try { return JSON.parse(String(s)); } catch { return { __raw: String(s) }; } };
export const isErr = (r: Any): boolean => typeof r?.error === "string";
export const HUMAN = "403:human_confirmation_required";
export type PayView = { state: string; day: { status: string; dayClass: string; late: number; absent: number; work: number; holidayWork: number; review: string[] } | null; lines: string[]; gross: number | null };

export async function openDoors(suite: string, slugPrefix: string) {
  const { P, coreHash } = await qc4Env(suite);
  const imp = async (p: string) => (await import(p)) as Any;
  const [REG, RT, MCP, TOOLS, PROPS, AIA, CONV, AK, BR, PAY, sysSvc] = [await imp("@/lib/modules/hr/api/registry"), await imp("@/app/api/v1/hr/[...path]/route"), await imp("@/app/api/v1/mcp/route"), await imp("@/lib/ai/tools"), await imp("@/lib/ai/proposals"), await imp("@/lib/ai/actor"), await imp("@/lib/ai/conversation-owner"), await imp("@/lib/api-keys/service"), await imp("@/lib/modules/hr/api/tools"), await imp("@/lib/modules/hr/payroll"), await imp("@/lib/modules/system/service")];
  const WE = await imp("@/lib/modules/hr/work-entries");
  const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
  const slug = `${slugPrefix}${Date.now()}${tag}`;
  const fx = makeFixtures(P, coreHash, slug);
  const OUT: string[] = [];
  const op = (id: string) => REG.HR_OPS.find((o: Any) => o.id === id);

  // pay runs of engine v2 need ACTIVE law rows (a global table): own rows, removed at the end (same way as qc-hr-api-svc)
  const LAW = J(rd("scripts/fixtures/hr-h3.4-vectors.json")).law as Any;
  for (const kind of ["SSO", "TAX_BRACKET", "DEDUCTION"]) await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2026-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, $4, 'QC', now())`, `${slug}-${kind}`, kind, JSON.stringify(LAW[kind]), suite);

  const close = async (): Promise<string[]> => {
    await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE $1`, `${slug}-%`);
    const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
    for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
    for (const t of fx.tenants) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `hr-setpin:${t}:%`);
    for (const t of ["HrReviewNote", "HrOnboardingTask"]) for (const tid of fx.tenants) await fx.rawRows(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tid);
    await sweepTenants(P, fx.tenants);
    await cleanupFx(P, fx, slug);
    return [...(await residueOf(P, fx, slug, slugPrefix)), ...(await sweepResidue(P, fx.tenants))];
  };

  const world = async () => {
    const S = await seedH48(P, fx, sysSvc, tag);
    const { TA, TB, u1, u2, sA, U } = S;
    const mk = (t: string, r: Who["role"], ua: string[], p: Record<string, boolean>): Promise<Who> => fx.mkUser(TA, t, `QC FIX ${t} ${tag}`, r, ua, p);
    const mem = (w: Any) => P.membership.findFirst({ where: { tenantId: TA, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
    const FULL = [...HR_LEAVE, "hr.requests.read", "hr.roster.write", "hr.time.write", "hr.time.decide", "hr.employee.write", "hr.settings.read", "hr.settings.write"];
    type K = { id: string; raw: string; scopes: string[]; sys: string };
    const key = async (label: string, scopes: string[] = FULL, sys = sA): Promise<K> => {
      const k = await AK.createApiKey({ tenantId: TA }, `QC FIX ${label} ${tag}`, { scopes, systemId: sys, createdById: U.owner.id });
      await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
      return { id: k.id, raw: k.rawKey, scopes, sys };
    };
    let n = 0;
    const rest = async (method: string, path: string, k: K, body: unknown = {}) => {
      await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE 'hr:api:%' AND "key" LIKE $1`, `%:${k.id}`);
      const r: Response = await RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": `fix-${tag}-${++n}` }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body) }) }), { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
      const text = await r.text();
      OUT.push(text);
      const b = J(text);
      return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, hint: String(b?.error?.hint ?? ""), data: b?.data, err: b?.error, text };
    };
    const actorOf = async (w: Any) => (w.raw ? AIA.aiApiKeyActor({ tenantId: TA, keyId: w.id, scopes: w.scopes, systemId: w.sys }) : AIA.aiMemberActor(TA, w.id, await mem(w)));
    const conv = async (w: Any): Promise<string> => (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: TA, actor: await actorOf(w) }), tenantId: TA, title: "qc fix" } })).id;
    const chats = new Map<string, string>();
    const chat = async (w: Any): Promise<string> => { if (!chats.has(w.id)) chats.set(w.id, await conv(w)); return chats.get(w.id)!; };
    const room = async (w: Any, others: Any[] = []): Promise<string> => {
      const c = await conv(w);
      const r = await P.aiRoom.create({ data: { tenantId: TA, conversationId: c, startedById: w.id, title: "qc room" } });
      for (const x of others) await P.aiRoomMember.create({ data: { tenantId: TA, roomId: r.id, userId: x.id, addedById: w.id, seeHistory: true } });
      return c;
    };
    const tool = async (w: Any, name: string, args: Any, o: { conv?: string; sys?: string } = {}) => {
      const s = await TOOLS.runTool({ tenantId: TA, actor: await actorOf(w), conversationId: o.conv ?? (await chat(w)), systemId: o.sys ?? w.sys ?? sA }, name, args);
      OUT.push(String(s));
      return J(s);
    };
    /** the person presses confirm; the proposal is first moved to a chat this person can see (who may SEE a chat is the platform's rule, not under test) */
    const confirm = async (w: Any, id: string, o: Any = { confirm2x: true }) => {
      await P.aiProposal.updateMany({ where: { id }, data: { conversationId: await chat(w) } });
      return PROPS.executeProposal(await mem(w), { tenantId: TA }, id ?? "", { userId: w.id, ...o });
    };
    const prop = (id: string) => P.aiProposal.findFirst({ where: { id: id ?? "∅" } }) as Promise<Any>;
    const status = async (id: string) => (await prop(id))?.status as string | undefined;

    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
    const monday = addDay(today, -((weekdayOf(today) + 6) % 7));
    /** a fresh HR system on payroll engine v2 with nobody in it — one per money scene */
    const paySystem = async (name: string, unit = u1) => {
      const sys = (await sysSvc.createSystem(TA, "HR", `${name} ${tag}`)).id as string;
      const s = (await P.appSystem.findFirst({ where: { id: sys } })) as Any;
      await P.appSystem.update({ where: { id: sys }, data: { settings: { ...(s.settings ?? {}), hrPayroll: { engineVersion: 2 } } } });
      const shift = async (a: number, b: number, u: string | null = null) => (await P.hrShift.create({ data: { tenantId: TA, systemId: sys, unitId: u, name: `กะ ${a} ${tag}`, startMin: a, endMin: b, breakMin: 0 } })).id as string;
      let e = 0;
      const person = async (o: Any = {}) => {
        const id = (await fx.mkEmp(TA, sys, `คนเงิน ${name} ${++e} ${tag}`, { unitId: unit, startDate: "2025-01-01", ...o })) as string;
        await P.hrSalaryProfile.create({ data: { tenantId: TA, systemId: sys, employeeId: id, payType: "MONTHLY", baseSalarySatang: 3_000_000, ssoEligible: false } });
        return id;
      };
      const entry = async (emp: string, day: string, sh: string, a: number, b: number, pub = true) => (await P.hrRosterEntry.create({ data: { tenantId: TA, systemId: sys, employeeId: emp, date: dbDate(day), shiftId: sh, unitId: unit, startMin: a, endMin: b, breakMin: 0, crossesMidnight: false, published: pub, publishedAt: pub ? new Date(Date.now() - 60_000) : null } })).id as string;
      const punch = async (emp: string, kind: string, at: string, rosterEntryId?: string) => (await P.hrAttendance.create({ data: { tenantId: TA, systemId: sys, employeeId: emp, kind, at: new Date(`${at}:00+07:00`), source: "MOBILE", ...(rosterEntryId ? { rosterEntryId } : {}) } })).id as string;
      /** weekly schedule Mon–Sun, in force since `since` */
      const weekly = async (emp: string, a: number, b: number, since: string, graceMin = 0) => { for (let d = 0; d < 7; d++) await P.hrWorkSchedule.create({ data: { tenantId: TA, systemId: sys, employeeId: emp, weekday: d, startMin: a, endMin: b, graceMin, createdAt: new Date(`${since}T00:00:00+07:00`) } }); };
      return { sys, ctx: { tenantId: TA, systemId: sys }, shift, person, entry, punch, weekly, key: await key(`pay ${name}`, FULL, sys) };
    };
    /** the pay of one employee for the month of `day`, as a v2 draft run would pay it once the month is over */
    const payOf = async (sys: string, emp: string, day: string, o: { keepDays?: boolean } = {}): Promise<PayView> => {
      const periodKey = day.slice(0, 7);
      const first = `${periodKey}-01`;
      const next = addDay(first, 32).slice(0, 7);
      const last = addDay(`${next}-01`, -1);
      const now = new Date(`${next}-03T12:00:00+07:00`);
      const ctx = { tenantId: TA, systemId: sys };
      await WE.finalizeWorkEntryDays(ctx, vOf(U.owner), { periodKey }, { now }); // the button that closes the days of the month
      const r = await PAY.createPayrollRunV2(ctx, vOf(U.owner), { periodKey, payDate: new Date(`${last}T12:00:00+07:00`) }, { now });
      const d = (await P.hrWorkDay.findFirst({ where: { systemId: sys, employeeId: emp, date: dbDate(day) } })) as Any;
      const it = r.ok ? ((await P.hrPayrollItem.findFirst({ where: { runId: r.id, employeeId: emp } })) as Any) : null;
      const out: PayView = {
        state: r.ok ? (it ? "PAID" : "EXCLUDED") : `REFUSED:${r.code}`,
        day: d ? { status: d.dayStatus, dayClass: d.dayClass, late: d.lateMin, absent: d.absentMin, work: d.workMin, holidayWork: d.holidayWorkMin, review: [...(d.review ?? [])].sort() } : null,
        lines: ((it?.snapshotJson?.lines ?? []) as Any[]).filter((l) => l.day === day).map((l) => `${l.code}:${l.minutes}:${l.amountSatang}`).sort(),
        gross: it?.grossSatang ?? null,
      };
      // back to "nothing built": the next reading starts from the same sources
      if (r.ok) { await P.hrPayrollItem.deleteMany({ where: { runId: r.id } }); await P.hrPayrollRun.deleteMany({ where: { id: r.id } }); }
      await P.hrWorkEntry.deleteMany({ where: { systemId: sys } });
      await P.hrWorkDay.deleteMany({ where: { systemId: sys } });
      if (!o.keepDays) await P.hrAttendanceDay.deleteMany({ where: { systemId: sys } }); // keepDays: the days stay closed as the nightly job left them
      return out;
    };
    let seq = 0;
    const emp = async (o: Any = {}) => (await fx.mkEmp(TA, sA, `พนักงาน ${++seq} ${tag}`, { unitId: u1, startDate: "2025-01-01", ...o })) as string;
    const snap = async (tables: string[]) => canon(await Promise.all(tables.map((t) => P[t].findMany({ where: { tenantId: { in: [TA, TB] } }, orderBy: { id: "asc" } }))));
    return { ...S, mk, mem, key, FULL, rest, tool, confirm, prop, status, conv, chat, room, paySystem, payOf, emp, snap, today, monday, u2 };
  };
  return { P, fx, tag, slug, OUT, op, imp, BR, MCP, PROPS, PAY, close, world };
}
