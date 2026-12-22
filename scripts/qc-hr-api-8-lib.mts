// qc-hr-api-8-lib.mts — world + doors shared by qc-hr-api-8 (tool = screen) and qc-hr-api-8b (gates, stale, state machine) — ticket HRAPI-8 (technique of qc-hr-api-7-lib)
//   Twin systems: A is driven only through the tool path (runTool → executeProposal) · B through the REAL server actions of the screen (cookie of the same person).
//   Rows of both sides (adjustments, stock charges, opening figures, runs, items, stock movements, outbox, audit) must be equal with ids replaced by labels.
import { type Any, type Who, cleanupFx, makeFixtures, residueOf, tagOf } from "./qc-hr-lib.mjs";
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
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) for (const x of v) f.append(k, String(x));
    else f.set(k, String(v));
  }
  return f;
};
export const WRITES = ["payAdjustments.create", "payAdjustments.approve", "payAdjustments.reject", "payAdjustments.delete", "payAdjustments.move", "payAdjustments.giveBack", "stockCharges.create", "stockCharges.withdraw", "stockCharges.withdrawMine", "stockCharges.repaid", "openingYtd.put", "openingYtd.none", "openingYtd.putBulk"];
export const READS = ["payAdjustments.giveBackPeriod", "stockCharges.mine"];
export const NORMAL_RISK = ["payAdjustments.create", "payAdjustments.reject", "payAdjustments.giveBack", "stockCharges.withdrawMine"];
export const PAY_SCOPES = ["hr.payroll.write", "hr.payroll.pay", "hr.payrun.read", "hr.files.read", "hr.payroll.read", "hr.employee.read"];
export const secretsOf = (tag: string) => ({ taxId: `9988776${String(Math.abs([...tag].reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 1_000_000).padStart(6, "0")}`, nid: "1102000123454", bank: `qcBANK${tag}` });
export const bahtOf = (satang: number): string => `${new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(satang / 100)} บาท`;
/** calendar now in Bangkok — opening figures and stock charges follow the real clock */
export const NOW = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
export const YEAR = Number(NOW.slice(0, 4));
export const nextP = (p: string, n = 1): string => { const [y, m] = p.split("-").map(Number); const t = y! * 12 + m! - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

export async function boot(P: Any, coreHash: Any, suite: string, prefix: string) {
  const M = {
    REG: (await import("@/lib/modules/hr/api/registry")) as Any, RT: (await import("@/app/api/v1/hr/[...path]/route")) as Any, MCP: (await import("@/app/api/v1/mcp/route")) as Any,
    TOOLS: (await import("@/lib/ai/tools")) as Any, PROPS: (await import("@/lib/ai/proposals")) as Any, BR: (await import("@/lib/modules/hr/api/tools")) as Any, AIA: (await import("@/lib/ai/actor")) as Any, CONV: (await import("@/lib/ai/conversation-owner")) as Any,
    AK: (await import("@/lib/api-keys/service")) as Any, SC: (await import("@/lib/api-keys/scopes")) as Any, PAY: (await import("@/lib/modules/hr/payroll")) as Any, PG: (await import("@/lib/modules/hr/payroll-gated")) as Any, SYS: (await import("@/lib/modules/system/service")) as Any,
    ST: (await import("@/lib/modules/hr/stock-charge")) as Any, OP: (await import("@/lib/modules/hr/payroll-opening")) as Any,
    act: { ...((await import("@/lib/modules/hr/payroll-actions")) as Any), ...((await import("@/lib/modules/hr/stock-charge-actions")) as Any), ...((await import("@/lib/modules/hr/payroll-opening-actions")) as Any) },
  };
  const tag = tagOf(String(Date.now())) + Math.random().toString(36).slice(2, 5).replace(/\d/g, "q");
  const SLUG = `${prefix}${Date.now()}${tag}`;
  const fx = makeFixtures(P, coreHash, SLUG);
  const inScope = await nextScope(suite);
  const SEC = secretsOf(tag);
  const TA = await fx.newTenant("", `QC API8 ${tag}`);
  const TB = await fx.newTenant("-b", `QC API8 อื่น ${tag}`);
  const [u1, u2] = [await fx.newUnit(TA, `สาขาเหนือ ${tag}`, "u1"), await fx.newUnit(TA, `สาขาใต้ ${tag}`, "u2")];
  const labels = new Map<string, string>([[TA, "T"], [u1, "u1"], [u2, "u2"]]);
  const mk = async (t: string, r: Who["role"], ua: string[], p: Record<string, boolean>, tid = TA) => {
    const w = (await fx.mkUser(tid, t, `QC API8 ${t} ${tag}`, r, ua, p)) as Who;
    labels.set(w.id, `U:${t}`);
    return w;
  };
  const [REQ, APR, REJ, READ, PAYK] = ["hr.payadjust.request", "hr.payadjust.approve", "hr.payadjust.reject", "hr.payroll.read", "hr.payroll.pay"];
  const on = (...k: string[]): Record<string, boolean> => Object.fromEntries(k.map((x) => [x!, true]));
  const W = {
    owner: await mk("owner", "OWNER", [], {}), owner2: await mk("owner2", "OWNER", [], {}),
    mgrBlind: await mk("mgrblind", "MANAGER", ["*"], {}), mgrPay: await mk("mgrpay", "MANAGER", ["*"], on(READ!)), mgrPay1: await mk("mgrpay1", "MANAGER", [u1], on(READ!)), mgrPay2: await mk("mgrpay2", "MANAGER", [u2], on(READ!)),
    req: await mk("req", "STAFF", ["*"], on(REQ!)), reqInv: await mk("reqinv", "STAFF", ["*"], on(REQ!, "inventory.movement.consume", "inventory.item.read")),
    apr: await mk("apr", "STAFF", ["*"], on(READ!, APR!)), rej: await mk("rej", "STAFF", ["*"], on(READ!, REJ!)), aprBlind: await mk("aprblind", "STAFF", ["*"], on(APR!, REJ!)),
    self: await mk("self", "STAFF", ["*"], on(READ!, APR!, REJ!, REQ!, PAYK!)), ytd: await mk("ytd", "STAFF", ["*"], on(READ!, PAYK!)), ytd1: await mk("ytd1", "STAFF", [u1], on(READ!, PAYK!)),
    staff: await mk("staff", "STAFF", ["*"], { "hr.leave.request": true }), ownerB: await mk("ownerb", "OWNER", [], {}, TB),
  };
  type Sys = { id: string; emp: Record<string, string>; tenant: string; item: string; inv: string };
  const inv: Record<string, string> = {};
  /** HR system + E1 (u1) E2 (u2) E3 (u1) ES (u1, with `link` tied to the account `self` — one employee per account and shop) + its own stock item (cost 123.45, 50 pieces) in the shop's inventory */
  async function system(name: string, engine: 1 | 2 = 1, tid = TA, link = false): Promise<Sys> {
    const id = (await M.SYS.createSystem(tid, "HR", `${name} ${tag}`)).id as string;
    labels.set(id, "SYS");
    inv[tid] ??= (await M.SYS.createSystem(tid, "INVENTORY", `คลัง ${tag}`)).id as string;
    labels.set(inv[tid]!, "INV");
    const item = (await P.invItem.create({ data: { tenantId: tid, systemId: inv[tid], sku: `S-${name}-${tag}`, name: `เสื้อพนักงาน`, costSatang: 12_345, onHand: 50, kind: "PRODUCT" } })).id as string;
    labels.set(item, "ITEM");
    if (engine === 2) await P.$executeRawUnsafe(`UPDATE "AppSystem" SET settings = COALESCE(settings, '{}'::jsonb) || $2::jsonb WHERE id = $1`, id, JSON.stringify({ hrPayroll: { engineVersion: 2 } }));
    const s: Sys = { id, emp: {}, tenant: tid, item, inv: inv[tid]! };
    for (const [k, unitId, nm, linked] of [["E1", u1, "กอไก่", null], ["E2", u2, "ขอไข่", null], ["E3", u1, "คอควาย", null], ["ES", u1, "งองู", W.self.id]] as const) {
      s.emp[k] = await fx.mkEmp(tid, id, `${nm} ${tag}`, { unitId: tid === TA ? unitId : null, code: k, startDate: "2024-01-01", status: "ACTIVE", linkedUserId: link ? linked : null });
      labels.set(s.emp[k]!, k);
      await P.hrEmployee.update({ where: { id: s.emp[k]! }, data: { nationalId: SEC.nid, bankAccountNo: SEC.bank } });
    }
    return s;
  }
  const profile = (s: Sys, k: string, base: number, more: Any = {}) => P.hrSalaryProfile.create({ data: { tenantId: s.tenant, systemId: s.id, employeeId: s.emp[k], baseSalarySatang: base, ssoEligible: true, personalDeductionJson: { spouse: false, children: 0 }, taxId: SEC.taxId, ...more } });
  const adjust = async (s: Sys, k: string, periodKey: string, kind: string, amountSatang: number, o: Any = {}): Promise<string> => (await P.hrPayAdjustment.create({ data: { tenantId: s.tenant, systemId: s.id, employeeId: s.emp[k], periodKey, kind, amountSatang, status: "PENDING", note: "รายการทดสอบ", requestedById: W.owner2.id, ...o } })).id;
  /** a bare run row (state fixtures only — real runs are made with makeRun) */
  const rawRun = async (s: Sys, periodKey: string, status: string, engineVersion = 1): Promise<string> => (await P.hrPayrollRun.create({ data: { tenantId: s.tenant, systemId: s.id, periodKey, payDate: new Date(`${periodKey}-28T00:00:00Z`), status, engineVersion } })).id;
  const own = (w: Who) => ({ role: w.role, unitAccess: w.unitAccess, permissions: w.permissions, userId: w.id });
  const makeRun = async (s: Sys, periodKey: string): Promise<Any> => {
    const r = await M.PG.createPayrollRunAs({ tenantId: s.tenant, systemId: s.id }, own(W.owner), { periodKey, payDate: `${periodKey}-28` });
    if (!r.ok) throw new Error(`makeRun ${r.code} ${r.reason}`);
    return P.hrPayrollRun.findFirst({ where: { id: r.runId }, include: { items: true } });
  };
  const netOf = async (s: Sys, k: string, periodKey: string): Promise<number | null> => (await P.hrPayrollItem.findFirst({ where: { systemId: s.id, employeeId: s.emp[k], run: { periodKey, status: { not: "REVERSED" } } } }))?.netSatang ?? null;

  // ── doors ──
  const OUT: { who: string; s: string }[] = [];
  const mem = (w: Who) => P.membership.findFirst({ where: { tenantId: w.tenantId, userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const key = async (label: string, scopes: string[], sys: string, tid = TA, by = W.owner.id) => {
    const k = await M.AK.createApiKey({ tenantId: tid }, `QC API8 ${label} ${tag}`, { scopes, systemId: sys, createdById: by });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys, tenantId: tid };
  };
  type K = Awaited<ReturnType<typeof key>>;
  let n = 0;
  const rest = async (k: K, method: string, path: string, body?: unknown) => {
    if (++n % 30 === 0) await P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%${k.id}`);
    const r: Response = await M.RT[method](new Request(`http://x/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json", "idempotency-key": `api8-${tag}-${n}` }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) }), { params: Promise.resolve({ path: path.split("/").filter(Boolean) }) });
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
      convs.set(w.id, (await P.aiConversation.create({ data: { id: M.CONV.newConversationId({ tenantId: w.tenantId, actor }), tenantId: w.tenantId, title: "qc api8" } })).id);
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
  /** put a proposal in front of another person (a proposal is normally only visible to its own conversation) */
  const handTo = async (w: Who, id: string) => P.aiProposal.update({ where: { id }, data: { conversationId: await convOf(w) } });
  /** propose + confirm · between the two confirmations nothing may be written */
  const run = async (w: Who, s: Sys, name: string, args: Any): Promise<{ ok: boolean; note: string; card: string; id: string; held: boolean; two: boolean }> => {
    const p = await tool(w, name, args, s.id);
    if (!p.proposalId) return { ok: false, note: String(p.error ?? JSON.stringify(p)), card: "", id: "", held: true, two: false };
    const card = String((await prop(p.proposalId)).summary);
    const before = await raw(s);
    const a = await confirm1(w, p.proposalId);
    if (!a.needsSecondConfirm) return { ok: a.ok, note: a.note, card, id: p.proposalId, held: false, two: false };
    const held = (await raw(s)) === before && (await prop(p.proposalId)).status === "PENDING";
    const r = await confirm1(w, p.proposalId, true);
    return { ok: r.ok, note: r.note, card, id: p.proposalId, held, two: true };
  };
  /** the real server action with the cookie of the person — ok = the screen says done (redirecting actions carry the outcome in the URL) */
  const screen = async (w: Who, fn: () => Promise<Any>): Promise<{ ok: boolean; note: string; v: Any }> => {
    const r = await settle(() => inScope(w.cookie, fn));
    if (r.kind === "redirect") {
      const m = /[?&](?:stock|ymsg)=([^&#;]+)/.exec(String(r.err));
      const code = decodeURIComponent(m?.[1] ?? "");
      return { ok: /^(ok\.|saved|bulk)/.test(code), note: code || String(r.err), v: null };
    }
    const v = r.value;
    return { ok: r.kind === "value" && v?.ok !== false && v?.status !== "error", note: r.kind === "value" ? String(v?.reason ?? v?.message ?? "ok") : String(r.err), v };
  };

  // ── rows ──
  const rowsOf = async (s: Sys) => {
    const w = { where: { tenantId: s.tenant, systemId: s.id } };
    const [adjs, charges, opening, runs, items, outbox, item] = await Promise.all([P.hrPayAdjustment.findMany(w), P.hrStockCharge.findMany(w), P.hrPayrollOpeningYtd.findMany(w), P.hrPayrollRun.findMany({ ...w, orderBy: [{ periodKey: "asc" }, { createdAt: "asc" }] }), P.hrPayrollItem.findMany(w), P.outboxEvent.findMany(w), P.invItem.findUnique({ where: { id: s.item }, select: { onHand: true } })]);
    const moves = await P.invMovement.findMany({ where: { tenantId: s.tenant, itemId: s.item } });
    return { adjs, charges, opening, runs, items, outbox, onHand: Number(item?.onHand ?? -1), moves };
  };
  /** exact rows (nothing-written check) — audits excluded: a refusal is logged */
  const raw = async (s: Sys): Promise<string> => JSON.stringify(await rowsOf(s), (_k, v) => (typeof v === "bigint" ? Number(v) : v));
  /** rows with labels, sorted, + service audits (hr.api.* / hr.ai.* belong to the tool path only) */
  const state = async (s: Sys): Promise<Record<string, string[]>> => {
    const r = await rowsOf(s);
    const l = new Map(labels);
    for (const [i, x] of (r.runs as Any[]).entries()) l.set(x.id, `RUN${i + 1}`);
    const mine = new Set([s.id, ...Object.values(s.emp), ...[...r.adjs, ...r.charges, ...r.runs].map((x: Any) => x.id as string)]);
    const audits = ((await P.auditLog.findMany({ where: { tenantId: s.tenant }, orderBy: { createdAt: "asc" } })) as Any[]).filter((a) => String(a.action).startsWith("hr.") && !/^hr\.(api|ai)\./.test(a.action) && (mine.has(String(a.targetId)) || [...mine].some((i) => JSON.stringify([a.before, a.after]).includes(i))))
      .map((a) => ({ action: a.action, actor: a.actorId, actorType: a.actorType, targetType: a.targetType, before: a.before, after: a.after }));
    const strip = (xs: Any[]) => xs.map((x) => norm(x, l).replace(/api-(<id>|c[a-z0-9]{24})|<uuid>/g, "<key>").replace(/refund:[^"]+/g, "refund:<ref>").replace(/hr\.stock_charge\.requested#[^"]+/g, "ev").replace(/"computedAt":"[^"]+"/g, '"computedAt":"<t>"')).sort();
    return { adjs: strip(r.adjs), charges: strip(r.charges), opening: strip(r.opening), runs: strip(r.runs), items: strip(r.items), outbox: strip((r.outbox as Any[]).map((o) => ({ type: o.type, payload: o.payload, key: o.idempotencyKey }))), stock: [String(r.onHand), ...strip((r.moves as Any[]).map((m) => ({ type: m.type, qty: m.qty, sourceModule: m.sourceModule, refType: m.refType })))], audits: strip(audits) };
  };
  const diff = async (a: Sys, b: Sys): Promise<string[]> => {
    const [x, y] = [await state(a), await state(b)];
    return Object.keys(x).flatMap((k) => {
      if (JSON.stringify(x[k]) === JSON.stringify(y[k])) return [];
      const [p, q] = [x[k]!.filter((r) => !y[k]!.includes(r)), y[k]!.filter((r) => !x[k]!.includes(r))];
      return [`${k} ${x[k]!.length}/${y[k]!.length}: ${(p[0] ?? "∅").slice(0, 420)} ≠ ${(q[0] ?? "∅").slice(0, 420)}`];
    });
  };
  async function cleanup(): Promise<string[]> {
    const left: string[] = [];
    const keyIds = ((await fx.rawRows(`SELECT "id" FROM "ApiKey" WHERE "tenantId" = ANY($1::text[])`, fx.tenants)) ?? []).map((r: Any) => String(r.id));
    for (const id of keyIds) await fx.rawRows(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, `%:${id}`);
    const tables = ((await P.$queryRawUnsafe(`select distinct table_name AS t from information_schema.columns where table_schema = current_schema() and column_name='tenantId'`)) as Any[]).map((r) => String(r.t)).filter((t) => /^[A-Za-z_]+$/.test(t) && t !== "Tenant");
    for (const t of fx.tenants) for (let pass = 0; pass < 4; pass++) for (const x of tables) await P.$executeRawUnsafe(`DELETE FROM "${x}" WHERE "tenantId" = $1`, t).catch(() => null);
    await cleanupFx(P, fx, SLUG);
    left.push(...(await residueOf(P, fx, SLUG, prefix)));
    for (const x of tables) {
      const r = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${x}" WHERE "tenantId" = ANY($1::text[])`, fx.tenants).catch(() => [{ n: -1 }])) as Any[];
      if (Number(r[0]?.n ?? 0) !== 0) left.push(`${x}=${r[0]?.n}`);
    }
    return left;
  }
  return { M, P, tag, SLUG, fx, SEC, TA, TB, u1, u2, W, labels, OUT, system, profile, adjust, rawRun, makeRun, netOf, own, mem, key, rest, tool, confirm, confirm1, prop, handTo, run, screen, raw, rowsOf, state, diff, convOf, cleanup };
}
export type Boot = Awaited<ReturnType<typeof boot>>;
export type Sys = Awaited<ReturnType<Boot["system"]>>;
/** forbidden identifiers / field names anywhere in the text */
export function leaks(text: string, sec: Record<string, string>): string[] {
  const hits = Object.entries(sec).filter(([, v]) => text.includes(v)).map(([k]) => k);
  if (/"(taxId|nationalId|citizenId|ssoNo|ssoNumber|bankAccount\w*|accountNo|bankName)"\s*:/i.test(text)) hits.push("field");
  return hits;
}
