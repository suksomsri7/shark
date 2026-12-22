// qc-hr-api-7-lib.mts — world + doors shared by qc-hr-api-7 (screen twins, full cycle) and qc-hr-api-7b (gates, stale, settings) — ticket HRAPI-7
//   Twin systems: A is driven only through the tool path (runTool → executeProposal ×2) · B through the REAL server actions of the screen (cookie of the same person).
//   Rows of both sides (profile, run, items, adjustments, journal entries + lines, outbox, audit) must be equal with ids replaced by labels.
import { type Any, type Who, cleanupFx, errText, jsonOf, makeFixtures, residueOf, tagOf } from "./qc-hr-lib.mjs";
import { nextScope, norm, settle } from "./qc-hr-api-svc-lib.mjs";

export const J = (s: unknown): Any => {
  try {
    return JSON.parse(String(s));
  } catch {
    return { __raw: String(s) };
  }
};
export const fd = (o: Record<string, unknown>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null) f.set(k, String(v));
  return f;
};
export const OP_IDS = [
  "salaryProfiles.put", "payrollRuns.create", "payrollRuns.recompute", "payrollRuns.delete", "payrollRuns.approve", "payrollRuns.pay", "payrollRuns.payAsCalculated", "payrollRuns.recalculatePayYear", "payrollRuns.reverse",
  "attendanceDeductions.sync", "workEntries.finalize", "payrollSettings.engine", "payrollSettings.book", "payrollSettings.payAccount", "payrollSettings.posting", "payrollSettings.attendancePay",
];
export const NORMAL_RISK = ["payrollRuns.create", "payrollRuns.recompute"];
/** every scope an API key can hold for payroll */
export const PAY_SCOPES = ["hr.payroll.write", "hr.payroll.pay", "hr.payrun.read", "hr.files.read", "hr.payroll.read", "hr.employee.read"];
/** identifiers that may never appear anywhere */
export const secretsOf = (tag: string) => ({ taxId: `9988776${String(Math.abs([...tag].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 1_000_000).padStart(6, "0")}`, nid: "1102000123454", bank: `qcBANK${tag}`, sso: `qcSSO${tag}` });

export async function boot(P: Any, coreHash: Any, suite: string, prefix: string) {
  const M = {
    REG: (await import("@/lib/modules/hr/api/registry")) as Any, RT: (await import("@/app/api/v1/hr/[...path]/route")) as Any, MCP: (await import("@/app/api/v1/mcp/route")) as Any,
    TOOLS: (await import("@/lib/ai/tools")) as Any, PROPS: (await import("@/lib/ai/proposals")) as Any, BR: (await import("@/lib/modules/hr/api/tools")) as Any, AIA: (await import("@/lib/ai/actor")) as Any, CONV: (await import("@/lib/ai/conversation-owner")) as Any,
    AK: (await import("@/lib/api-keys/service")) as Any, SC: (await import("@/lib/api-keys/scopes")) as Any, PAY: (await import("@/lib/modules/hr/payroll")) as Any, PG: (await import("@/lib/modules/hr/payroll-gated")) as Any, SYS: (await import("@/lib/modules/system/service")) as Any,
    ATT: (await import("@/lib/modules/hr/attendance-pay")) as Any, WE: (await import("@/lib/modules/hr/work-entries")) as Any,
    act: { ...((await import("@/lib/modules/hr/payroll-actions")) as Any), ...((await import("@/lib/modules/hr/payroll-pay-year-actions")) as Any), ...((await import("@/lib/modules/hr/attendance-pay-actions")) as Any), ...((await import("@/lib/modules/hr/work-entries-actions")) as Any) },
  };
  const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
  const SLUG = `${prefix}${Date.now()}${tag}`;
  const fx = makeFixtures(P, coreHash, SLUG);
  const inScope = await nextScope(suite);
  const LAW_KEY = `qc-api7-${tag}`;
  const SEC = secretsOf(tag);
  const TA = await fx.newTenant("", `QC API7 ${tag}`);
  const TB = await fx.newTenant("-b", `QC API7 อื่น ${tag}`);
  const [u1, u2] = [await fx.newUnit(TA, `สาขาเหนือ ${tag}`, "u1"), await fx.newUnit(TA, `สาขาใต้ ${tag}`, "u2")];
  const law = (jsonOf("scripts/fixtures/hr-h3.4-vectors.json")?.law ?? {}) as Any;
  for (const [k, kind, j] of [["sso", "SSO", "SSO"], ["tax", "TAX_BRACKET", "TAX_BRACKET"], ["ded", "DEDUCTION", "DEDUCTION"]] as const)
    await P.$executeRawUnsafe(`INSERT INTO "HrLawTable" (id, kind, "effectiveFrom", json, status, "sourceKey", note, "approvedByName", "approvedAt") VALUES ($1, $2::"HrLawKind", '2024-01-01'::date, $3::jsonb, 'ACTIVE'::"HrLawStatus", $1, 'qc api7 fixture', 'QC', now())`, `${LAW_KEY}-${k}`, kind, JSON.stringify(law[j] ?? {}));
  const labels = new Map<string, string>([[TA, "T"], [u1, "u1"], [u2, "u2"]]);
  const mk = async (t: string, r: Who["role"], ua: string[], p: Record<string, boolean>, tid = TA) => {
    const w = (await fx.mkUser(tid, t, `QC API7 ${t} ${tag}`, r, ua, p)) as Who;
    labels.set(w.id, `U:${t}`);
    return w;
  };
  const RUNKEYS = { "hr.payroll.read": true, "hr.payroll.create": true, "hr.payroll.approve": true, "hr.payroll.pay": true, "hr.payroll.reverse": true };
  const W = {
    owner: await mk("owner", "OWNER", [], {}), owner2: await mk("owner2", "OWNER", [], {}),
    mgrBlind: await mk("mgrblind", "MANAGER", ["*"], {}), mgrPay: await mk("mgrpay", "MANAGER", ["*"], { "hr.payroll.read": true }), mgrPay1: await mk("mgrpay1", "MANAGER", [u1], { "hr.payroll.read": true }),
    staffAll: await mk("staffall", "STAFF", ["*"], RUNKEYS), staffCreate: await mk("staffcreate", "STAFF", ["*"], { "hr.payroll.read": true, "hr.payroll.create": true }), staffRead: await mk("staffread", "STAFF", ["*"], { "hr.payroll.read": true }),
    staffAtt: await mk("staffatt", "STAFF", ["*"], { "hr.payroll.read": true, "hr.payadjust.request": true }), staff: await mk("staff", "STAFF", ["*"], { "hr.leave.request": true }),
    ownerB: await mk("ownerb", "OWNER", [], {}, TB),
  };
  type Sys = { id: string; engine: 1 | 2; book: string | null; fin: string | null; emp: Record<string, string>; tenant: string };
  /** HR system of the shop: engine + own book (or none) + three employees E1 (u1) E2 (u2) E3 (u1, linked to nobody) */
  async function system(name: string, engine: 1 | 2, withBook: boolean, tid = TA): Promise<Sys> {
    const owner = tid === TA ? W.owner : W.ownerB;
    const id = (await M.SYS.createSystem(tid, "HR", `${name} ${tag}`)).id as string;
    labels.set(id, "SYS");
    const s: Sys = { id, engine, book: null, fin: null, emp: {}, tenant: tid };
    if (engine === 2) await setEngine(id, 2);
    if (withBook) {
      s.book = (await M.SYS.createSystem(tid, "ACCOUNT", `สมุด ${name} ${tag}`)).id as string;
      labels.set(s.book, "BOOK");
      const r = await M.PAY.setPayrollBook({ tenantId: tid, systemId: id }, { role: "OWNER", userId: owner.id }, { accountSystemId: s.book });
      if (!r.ok) throw new Error(`setPayrollBook ${r.reason}`);
      s.fin = await finance(tid, s.book, `ธนาคาร ${name} 123-4-56789-0`);
      labels.set(s.fin, "FIN");
    }
    for (const [k, unitId, nm] of [["E1", tid === TA ? u1 : null, "กอไก่"], ["E2", tid === TA ? u2 : null, "ขอไข่"], ["E3", tid === TA ? u1 : null, "คอควาย"]] as const) {
      s.emp[k] = await fx.mkEmp(tid, id, `${nm} ${tag}`, { unitId, code: k, startDate: "2024-01-01", status: "ACTIVE" });
      labels.set(s.emp[k]!, k);
      await P.hrEmployee.update({ where: { id: s.emp[k]! }, data: { nationalId: SEC.nid, bankAccountNo: SEC.bank, bankAccountName: SEC.bank } }).catch(() => P.hrEmployee.update({ where: { id: s.emp[k]! }, data: { bankAccountNo: SEC.bank } }));
    }
    return s;
  }
  const finance = async (tid: string, book: string, name: string): Promise<string> => (await P.accountFinance.create({ data: { tenantId: tid, systemId: book, type: "BANK", name, ledgerAccountId: (await P.accountLedger.findFirst({ where: { systemId: book, code: "1010" } }))?.id ?? null } })).id;
  const setEngine = (id: string, v: 1 | 2) => P.$executeRawUnsafe(`UPDATE "AppSystem" SET settings = jsonb_set(COALESCE(settings, '{}'::jsonb), '{hrPayroll}', COALESCE(settings->'hrPayroll', '{}'::jsonb) || $2::jsonb) WHERE id = $1`, id, JSON.stringify({ engineVersion: v }));
  const profile = (s: Sys, k: string, base: number, more: Any = {}) => P.hrSalaryProfile.create({ data: { tenantId: s.tenant, systemId: s.id, employeeId: s.emp[k], baseSalarySatang: base, ssoEligible: true, personalDeductionJson: { spouse: false, children: 0 }, taxId: SEC.taxId, ...more } });
  const adjust = async (s: Sys, k: string, periodKey: string, kind: string, amountSatang: number, status = "APPROVED"): Promise<string> => (await P.hrPayAdjustment.create({ data: { tenantId: s.tenant, systemId: s.id, employeeId: s.emp[k], periodKey, kind, amountSatang, status, note: "รายการทดสอบ", requestedById: W.owner2.id, decidedById: status === "APPROVED" ? W.owner.id : null } })).id;

  // ── doors ──
  const OUT: { who: string; s: string }[] = [];
  const mem = (w: Who) => P.membership.findFirst({ where: { tenantId: w.tenantId, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[], sys: string, tid = TA, by = W.owner.id) => {
    const k = await M.AK.createApiKey({ tenantId: tid }, `QC API7 ${label} ${tag}`, { scopes, systemId: sys, createdById: by });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys, tenantId: tid };
  };
  type K = Awaited<ReturnType<typeof key>>;
  let n = 0;
  const rest = async (k: K, method: string, path: string, body: unknown) => {
    if (++n % 30 === 0) await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%${k.id}`);
    const r: Response = await M.RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json", "idempotency-key": `api7-${tag}-${n}` }, body: JSON.stringify(body ?? {}) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
    const s = await r.text();
    OUT.push({ who: `rest:${method} ${path}`, s });
    const b = J(s);
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, body: b };
  };
  const convs = new Map<string, string>();
  const isKey = (w: Who | K): w is K => "raw" in w;
  const convOf = async (w: Who | K): Promise<string> => {
    if (!convs.has(w.id)) {
      const actor = isKey(w) ? M.AIA.aiApiKeyActor({ tenantId: w.tenantId, keyId: w.id, scopes: w.scopes, systemId: w.sys }) : M.AIA.aiMemberActor(w.tenantId, w.id, await mem(w));
      convs.set(w.id, (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: w.tenantId, actor }), tenantId: w.tenantId, title: "qc api7" } })).id);
    }
    return convs.get(w.id)!;
  };
  const tool = async (w: Who | K, name: string, args: Any, systemId: string, conversationId?: string): Promise<Any> => {
    const actor = isKey(w) ? M.AIA.aiApiKeyActor({ tenantId: w.tenantId, keyId: w.id, scopes: w.scopes, systemId: w.sys }) : M.AIA.aiMemberActor(w.tenantId, w.id, await mem(w));
    const s = await M.TOOLS.runTool({ tenantId: w.tenantId, actor, conversationId: conversationId ?? (await convOf(w)), systemId }, name, args);
    OUT.push({ who: `tool:${name}`, s });
    return J(s);
  };
  const confirm1 = async (w: Who, id: string, two = false): Promise<Any> => M.PROPS.executeProposal(await mem(w), { tenantId: w.tenantId }, id, { userId: w.id, ...(two ? { confirm2x: true } : {}) });
  const confirm = async (w: Who, id: string): Promise<Any> => {
    const r = await confirm1(w, id);
    return r.needsSecondConfirm ? confirm1(w, id, true) : r;
  };
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  /** propose + both confirmations · between them nothing may be written */
  const run = async (w: Who, s: Sys, name: string, args: Any): Promise<{ ok: boolean; note: string; card: string; id: string; held: boolean }> => {
    const p = await tool(w, name, args, s.id);
    if (!p.proposalId) return { ok: false, note: String(p.error ?? JSON.stringify(p)), card: "", id: "", held: true };
    const card = String((await prop(p.proposalId)).summary);
    const before = await raw(s);
    const a = await confirm1(w, p.proposalId);
    if (!a.needsSecondConfirm) return { ok: a.ok, note: a.note, card, id: p.proposalId, held: false };
    const held = (await raw(s)) === before && (await prop(p.proposalId)).status === "PENDING";
    const r = await confirm1(w, p.proposalId, true);
    return { ok: r.ok, note: r.note, card, id: p.proposalId, held };
  };
  /** the real server action with the cookie of the person */
  const screen = async (w: Who, fn: () => Promise<Any>): Promise<{ ok: boolean; note: string; v: Any }> => {
    const r = await settle(() => inScope(w.cookie, fn));
    return { ok: r.kind === "value" ? r.value === undefined || r.value?.ok !== false : r.kind === "redirect", note: r.kind === "value" ? String(r.value?.reason ?? r.value?.note ?? "ok") : String(r.err), v: r.value };
  };

  // ── rows ──
  const journalOf = async (s: Sys) => {
    if (!s.book) return [];
    const es = (await P.accountJournalEntry.findMany({ where: { systemId: s.book }, include: { lines: { orderBy: [{ debit: "desc" }, { credit: "desc" }] } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })) as Any[];
    const code = new Map(((await P.accountLedger.findMany({ where: { systemId: s.book }, select: { id: true, code: true } })) as Any[]).map((l) => [l.id, l.code]));
    return es.map((e) => ({ status: e.status, book: e.book, date: e.date?.toISOString().slice(0, 10), refType: e.refType, memo: e.memo, reversal: !!e.reversalOfId, postedById: e.postedById ?? null, lines: e.lines.map((l: Any) => `${code.get(l.accountId)}:${l.debit}:${l.credit}`).sort() })).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
  };
  const rowsOf = async (s: Sys) => {
    const w = { where: { tenantId: s.tenant, systemId: s.id } };
    const [profiles, runs, items, adjs, outbox, sys, heads, days] = await Promise.all([
      P.hrSalaryProfile.findMany(w), P.hrPayrollRun.findMany({ ...w, orderBy: [{ periodKey: "asc" }, { createdAt: "asc" }] }), P.hrPayrollItem.findMany(w), P.hrPayAdjustment.findMany(w), P.outboxEvent.findMany(w), P.appSystem.findFirst({ where: { id: s.id }, select: { settings: true } }),
      P.hrAttendanceDeduction.findMany(w), P.hrAttendanceDay.findMany(w),
    ]);
    return { profiles, runs, items, adjs, outbox, settings: sys?.settings ?? null, heads, days, journal: await journalOf(s) };
  };
  /** exact rows (nothing written check) — audits excluded: a refusal is logged */
  const raw = async (s: Sys): Promise<string> => JSON.stringify(await rowsOf(s), (_k, v) => (typeof v === "bigint" ? Number(v) : v));
  /** rows with labels, sorted, + new service audits (hr.api.* / hr.ai.* belong to the tool path only) */
  const state = async (s: Sys, seen: Set<string> = new Set()): Promise<Record<string, string[]>> => {
    const r = await rowsOf(s);
    const l = new Map(labels);
    for (const [i, x] of (r.runs as Any[]).entries()) l.set(x.id, `RUN${i + 1}`);
    const audits = ((await P.auditLog.findMany({ where: { tenantId: s.tenant }, orderBy: { createdAt: "asc" } })) as Any[]).filter((a) => {
      const j = JSON.stringify([a.targetId, a.before, a.after]);
      return !seen.has(a.id) && String(a.action).startsWith("hr.") && !/^hr\.(api|ai)\./.test(a.action) && (j.includes(s.id) || (r.runs as Any[]).some((x) => j.includes(x.id)));
    }).map((a) => ({ action: a.action, actor: a.actorId, actorType: a.actorType, targetType: a.targetType, before: a.before, after: a.after }));
    const strip = (xs: Any[]) => xs.map((x) => norm(x, l).replace(/"computedAt":"[^"]+"/g, '"computedAt":"<t>"').replace(/hr\.payroll\.(paid|reversed)#[A-Za-z0-9<>]+/g, "hr.payroll.$1#<run>")).sort();
    return { profiles: strip(r.profiles), runs: strip(r.runs), items: strip(r.items), adjs: strip(r.adjs), outbox: strip((r.outbox as Any[]).map((o) => ({ type: o.type, payload: o.payload, key: o.idempotencyKey }))), settings: [norm((r.settings as Any)?.hrPayroll ?? {}, l), norm((r.settings as Any)?.hrAttendancePay ?? {}, l)], journal: strip(r.journal), audits: strip(audits) };
  };
  const diff = async (a: Sys, b: Sys, seen?: Set<string>): Promise<string[]> => {
    const [x, y] = [await state(a, seen), await state(b, seen)];
    return Object.keys(x).flatMap((k) => {
      if (JSON.stringify(x[k]) === JSON.stringify(y[k])) return [];
      const [p, q] = [x[k]!.filter((r) => !y[k]!.includes(r)), y[k]!.filter((r) => !x[k]!.includes(r))];
      return [`${k} ${x[k]!.length}/${y[k]!.length}: ${(p[0] ?? "∅").slice(0, 420)} ≠ ${(q[0] ?? "∅").slice(0, 420)}`];
    });
  };
  const runRow = async (s: Sys, periodKey: string, live = true): Promise<Any> => P.hrPayrollRun.findFirst({ where: { systemId: s.id, periodKey, ...(live ? { status: { not: "REVERSED" } } : {}) }, include: { items: true }, orderBy: { createdAt: "desc" } });

  async function cleanup(): Promise<string[]> {
    const left: string[] = [];
    const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
    for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
    const tables = ((await P.$queryRawUnsafe(`select distinct table_name AS t from information_schema.columns where table_schema = current_schema() and column_name='tenantId'`)) as Any[]).map((r) => String(r.t)).filter((t) => /^[A-Za-z_]+$/.test(t) && t !== "Tenant");
    for (const t of fx.tenants) {
      const purge = (sql: string) => P.$transaction([P.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', '${t}', true)`), P.$executeRawUnsafe(sql, t)]).catch(() => null);
      for (let pass = 0; pass < 4; pass++) {
        await purge(`UPDATE "AccountJournalEntry" SET "reversalOfId" = NULL WHERE "tenantId" = $1`);
        for (const x of tables) await purge(`DELETE FROM "${x}" WHERE "tenantId" = $1`);
      }
    }
    await P.$executeRawUnsafe(`DELETE FROM "HrLawTable" WHERE "sourceKey" LIKE 'qc-api7-%'`).catch(() => null);
    await cleanupFx(P, fx, SLUG);
    left.push(...(await residueOf(P, fx, SLUG, prefix)));
    for (const x of tables) {
      const r = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${x}" WHERE "tenantId" = ANY($1::text[])`, fx.tenants).catch(() => [{ n: -1 }])) as Any[];
      if (Number(r[0]?.n ?? 0) !== 0) left.push(`${x}=${r[0]?.n}`);
    }
    return left;
  }
  return { M, P, tag, SLUG, fx, SEC, TA, TB, u1, u2, W, labels, OUT, system, finance, setEngine, profile, adjust, mem, key, rest, tool, confirm, confirm1, prop, run, screen, raw, rowsOf, state, diff, journalOf, runRow, convOf, cleanup };
}
export type Boot = Awaited<ReturnType<typeof boot>>;
export type Sys = Awaited<ReturnType<Boot["system"]>>;
export const bahtOf = (satang: number): string => new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(satang / 100);
/** the money of a run row that every run card must repeat to the satang */
export const cardHas = (card: string, r: Any): string[] =>
  [["net", r.totalNetSatang], ["gross", r.totalGrossSatang], ["add", r.totalAddSatang], ["deduct", r.totalDeductSatang], ["ssoEe", r.totalSsoEmployeeSatang], ["ssoEr", r.totalSsoEmployerSatang], ["wht", r.totalWhtSatang]]
    .filter(([, v]) => !card.includes(`${bahtOf(v as number)} บาท`)).map(([k]) => k as string)
    .concat(card.includes(`พนักงาน: ${r.items.length} คน`) ? [] : ["people"], card.includes(r.periodKey) ? [] : ["period"], r.items.reduce((s: number, i: Any) => s + i.netSatang, 0) === r.totalNetSatang ? [] : ["Σitems≠total"]);
/** forbidden identifiers / field names anywhere in the text */
export function leaks(text: string, sec: Record<string, string>): string[] {
  const hits = Object.entries(sec).filter(([, v]) => text.includes(v)).map(([k]) => k);
  if (/"(taxId|nationalId|citizenId|ssoNo|ssoNumber|bankAccount\w*|accountNo|bankName)"\s*:/i.test(text)) hits.push("field");
  return hits;
}
export { errText };
