// qc-hr-api-9-lib.mts — ร้านทดสอบ + ประตูจริงของข้อสอบใบ HRAPI-9 (9 = งานเขียน · 9b = ดาวน์โหลด) · ไม่มีอะไรรันตอน import
//   ระบบ HR "คู่แฝด" A (ทาง API/ข้อเสนอ) และ B (server action จริงของหน้าจอ) ในร้านเดียวกัน — พนักงาน/บัญชี/รอบเหมือนกันทุกตัว รอบสร้างผ่านบริการ (สร้าง → อนุมัติ → จ่าย)
import type { Any, Who } from "./qc-hr-lib.mjs";
import { fd, nextScope, settle } from "./qc-hr-api-svc-lib.mjs";
import { canon } from "./qc-hr-lib.mjs";

export const J = (s: unknown): Any => {
  try {
    return JSON.parse(String(s));
  } catch {
    return { __raw: String(s) };
  }
};
export const RP = { "hr.payroll.read": true, "hr.payroll.pay": true };
/** ผู้จ่ายเงินทดสอบ (เลขถูกหลักตรวจสอบ — ชุดเดียวกับ qc-hr-h3.6) */
export const PAYER = { taxId: "0105555000013", branchNo: "000000", employerName: "บริษัท คิวซี เก้า จำกัด", employerAddress: "1 ถนนทดสอบ แขวงทุ่งพญาไท เขตราชเทวี กรุงเทพมหานคร 10400", deptName: "สำนักงานใหญ่", lto: false, branchType: "", rdUserId: "QCREF00000000000036", rdFormFlag: 1, ssoAccountNo: "9876543210", ssoBranchNo: "000000", ssoEncoding: "TIS620", ssoWageMode: "CLAMPED", rdSlashMode: "DASH", signerName: "นายผู้ลงนาม ทดสอบ", certPrefix: "HR50" };
export const ACCT = { e1: "0123456789", e2: "2345678901", e4: "3456789012", e5: "4567890123", debit: "5556667778", debit2: "8887776665" };
export const NID = { e1: "1102000123454", e2: "3100600999991", e4: "1500100123451", e5: "3900100123453" };

export async function world(P: Any, fx: Any, tag: string, suite: string) {
  const m = async (p: string): Promise<Any> => (await import(p)) as Any;
  const inScope = await nextScope(suite);
  const RT = await m("@/app/api/v1/hr/[...path]/route");
  const MCP = await m("@/app/api/v1/mcp/route");
  const TOOLS = await m("@/lib/ai/tools");
  const PROPS = await m("@/lib/ai/proposals");
  const BR = await m("@/lib/modules/hr/api/tools");
  const AIA = await m("@/lib/ai/actor");
  const CONV = await m("@/lib/ai/conversation-owner");
  const AK = await m("@/lib/api-keys/service");
  const SC = await m("@/lib/api-keys/scopes");
  const REG = await m("@/lib/modules/hr/api/registry");
  const sysSvc = await m("@/lib/modules/system/service");
  const PG = await m("@/lib/modules/hr/payroll-gated");
  const BANK = await m("@/lib/modules/hr/bank-files/service");
  const FIL = await m("@/lib/modules/hr/filings/service");
  const SLIP = await m("@/lib/modules/hr/payslip");
  const act = { ...(await m("@/lib/modules/hr/bank-files/actions")), ...(await m("@/lib/modules/hr/filings/actions")), ...(await m("@/lib/modules/hr/payslip-actions")) };

  const TA = (await fx.newTenant("", "QC HR API9")) as string;
  const TB = (await fx.newTenant("-b", "QC HR API9 ร้านอื่น")) as string;
  const u1 = (await fx.newUnit(TA, `สาขาหนึ่ง ${tag}`, "u1")) as string;
  const u2 = (await fx.newUnit(TA, `สาขาสอง ${tag}`, "u2")) as string;
  const sys = async (t: string, n: string) => (await sysSvc.createSystem(t, "HR", `${n} ${tag}`)).id as string;
  const [A, B, X, Y] = [await sys(TA, "เอ"), await sys(TA, "บี"), await sys(TA, "เอกซ์"), await sys(TB, "วาย")];
  const mk = (t: string, r: Who["role"], ua: string[], p: Record<string, boolean>, tid = TA): Promise<Who> => fx.mkUser(tid, t, `QC9 ${t} ${tag}`, r, ua, p);
  const W = {
    owner: await mk("owner", "OWNER", [], {}),
    pay: await mk("pay", "STAFF", ["*"], RP),
    mgrAll: await mk("mgrall", "MANAGER", ["*"], {}),
    mgrRead: await mk("mgrread", "MANAGER", ["*"], { "hr.payroll.read": true }),
    pay1: await mk("pay1", "MANAGER", [u1], RP),
    readOnly: await mk("readonly", "STAFF", ["*"], { "hr.payroll.read": true }),
    co: await mk("co", "OWNER", [], {}),
    ownerB: await mk("ownerb", "OWNER", [], {}, TB),
  };
  const V = (w: Who) => ({ role: w.role, unitAccess: w.unitAccess, permissions: w.permissions, userId: w.id });
  const must = (r: Any, what: string): Any => {
    if (!r?.ok) throw new Error(`fixture ${what}: ${JSON.stringify(r).slice(0, 300)}`);
    return r;
  };

  /** พนักงาน 5 คน: e1 กสิกร · e2 กรุงไทย (ผูกบัญชีผู้ใช้ pay ในระบบ A/B คนละคน → ใช้ทดสอบ "ของตัวเอง") · e3 ไม่มีบัญชี+ไม่มีเลขบัตร · e4 ธนาคารที่ระบบไม่รู้จัก · e5 ออกจากงาน 30 พ.ย. 2569 */
  const people = async (tid: string, s: string, owner: Who, n = 5) => {
    const c = { tenantId: tid, systemId: s };
    const E: Record<string, string> = {};
    const add = async (k: string, nm: string, o: Any = {}, up: Any = {}) => {
      E[k] = await fx.mkEmp(tid, s, `${nm} ${tag}`, { code: k.toUpperCase(), startDate: "2024-01-01", position: "พนักงานขาย", ...(tid === TA ? { unitId: u1 } : {}), ...o });
      await P.hrEmployee.update({ where: { id: E[k] }, data: { subdistrict: "ทุ่งพญาไท", district: "ราชเทวี", province: "กรุงเทพมหานคร", postcode: "10400", ...up } });
      must(await PG.setSalaryProfileAs(c, V(owner), { employeeId: E[k], baseSalarySatang: { e1: 6_000_000, e2: 3_000_000, e3: 1_500_000, e4: 2_000_000, e5: 1_800_000 }[k], ssoEligible: k !== "e4" }), `salary ${k}`);
    };
    await add("e1", "เอกชัย", {}, { bankName: "KBank", bankAccountNo: ACCT.e1, bankAccountName: "EKACHAI ONE", nationalId: NID.e1 });
    if (n > 1) {
      await add("e2", "บุษบา", {}, { bankName: "กรุงไทย", bankAccountNo: ACCT.e2, bankAccountName: "BUSABA TWO", nationalId: NID.e2 });
      await add("e3", "ชัยวัฒน์");
      await add("e4", "ดำรง", { unitId: u2 }, { bankName: "ธนาคารในฝัน", bankAccountNo: ACCT.e4, bankAccountName: "DAMRONG FOUR", nationalId: NID.e4 });
      await add("e5", "ห้าวหาญ", { endDate: "2026-11-30" }, { bankName: "KBank", bankAccountNo: ACCT.e5, bankAccountName: "HAOHAN FIVE", nationalId: NID.e5 });
    }
    must(await FIL.saveFilingProfile(c, V(owner), PAYER), "filing profile");
    const name: Record<string, [string, string, string]> = { e1: ["นาย", "เอกชัย", "หนึ่งดี"], e2: ["นางสาว", "บุษบา", "สองใจ"], e4: ["นาย", "ดำรง", "สี่ทิศ"], e5: ["นาย", "ห้าวหาญ", "ใจกล้า"] };
    for (const [k, [title, firstName, lastName]] of Object.entries(name)) if (E[k]) must(await FIL.saveFilingPerson(c, V(owner), { employeeId: E[k], title, firstName, lastName, houseNo: k === "e1" ? "99" : "99/1" }), `person ${k}`);
    return E;
  };
  const runOf = async (tid: string, s: string, owner: Who, periodKey: string, payDate: string, until: "APPROVED" | "PAID") => {
    const c = { tenantId: tid, systemId: s };
    const r = must(await PG.createPayrollRunAs(c, V(owner), { periodKey, payDate }), `run ${periodKey}`);
    const row = await P.hrPayrollRun.findFirst({ where: { id: r.runId } });
    const itemCount = await P.hrPayrollItem.count({ where: { runId: r.runId } });
    must(await PG.approvePayrollRunAs(c, V(owner), { runId: r.runId, expect: { totalNetSatang: Number(row.totalNetSatang), itemCount } }), `approve ${periodKey}`);
    if (until === "PAID") must(await PG.payPayrollRunAs(c, V(owner), { runId: r.runId, paidOn: payDate, acknowledgeOtherTaxYear: true /* HOTFIX-1223: an engine-1 run planned for last year needs it */ }), `pay ${periodKey}`);
    return r.runId as string;
  };
  const side = async (s: string) => {
    const E = await people(TA, s, W.owner);
    return { sys: s, ctx: { tenantId: TA, systemId: s }, E, dec25: await runOf(TA, s, W.owner, "2025-12", "2025-12-30", "PAID"), nov: await runOf(TA, s, W.owner, "2026-11", "2026-11-30", "PAID"), dec: await runOf(TA, s, W.owner, "2026-12", "2026-12-21", "APPROVED") };
  };
  const SA = await side(A);
  const SB = await side(B);
  // ร้านอื่น + ระบบอื่นของร้านเดียวกัน: คนเดียว รอบเดียว (เป้าหมาย "ไม่ใช่ของคุณ")
  const EX = await people(TA, X, W.owner, 1);
  const EY = await people(TB, Y, W.ownerB, 1);
  const FAR = { x: { sys: X, ctx: { tenantId: TA, systemId: X }, owner: W.owner, E: EX, run: await runOf(TA, X, W.owner, "2025-12", "2025-12-30", "PAID") }, y: { sys: Y, ctx: { tenantId: TB, systemId: Y }, owner: W.ownerB, E: EY, run: await runOf(TB, Y, W.ownerB, "2025-12", "2025-12-30", "PAID") } };

  // ── คีย์ ──
  const bundle = (i: string) => (SC.API_SCOPE_BUNDLES as Any[]).find((x) => x.id === i).scopes as string[];
  const key = async (label: string, scopes: string[], s: string, by = W.owner) => {
    const k = await AK.createApiKey({ tenantId: by.tenantId }, `QC9 ${label} ${tag}`, { scopes, systemId: s, createdById: by.id });
    await P.apiKey.update({ where: { id: k.id }, data: { mcpEnabledAt: new Date() } });
    return { id: k.id as string, raw: k.rawKey as string, scopes, sys: s, tid: by.tenantId };
  };
  const K = { full: await key("full", bundle("hr-payroll-manage"), A) };
  const keyIds: string[] = [K.full.id];
  const mkKey = async (label: string, scopes: string[], s = A, by = W.owner) => {
    const k = await key(label, scopes, s, by);
    keyIds.push(k.id);
    return k;
  };
  type K = typeof K.full;

  // ── ประตู ──
  let n = 0;
  const OUT: { who: string; s: string }[] = [];
  const unlimit = () => P.$executeRawUnsafe(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE ANY($1::text[])`, keyIds.map((k) => `%${k}%`));
  const rest = async (k: K, method: string, path: string, body?: unknown, idem?: string) => {
    if (++n % 8 === 0) await unlimit();
    const url = new URL(`http://x/api/v1/hr${path}`);
    const r: Response = await RT[method](new Request(url, { method, headers: { authorization: `Bearer ${k.raw}`, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": idem ?? `api9-${tag}-${n}` }) }, ...(method === "GET" ? {} : { body: JSON.stringify(body ?? {}) }) }), { params: Promise.resolve({ path: url.pathname.replace("/api/v1/hr", "").split("/").filter(Boolean) }) });
    const s = await r.text();
    OUT.push({ who: `rest:${method} ${path}`, s });
    const b = J(s);
    return { st: r.status, code: `${r.status}${b?.error?.code ? `:${b.error.code}` : ""}`, hint: String(b?.error?.hint ?? ""), body: b, headers: r.headers, raw: s };
  };
  const mem = (w: Any) => P.membership.findFirst({ where: { userId: w.id }, select: { role: true, unitAccess: true, permissions: true } }) as Promise<Any>;
  const setMem = (w: Any, role: string, unitAccess: string[], permissions: Any) => P.membership.updateMany({ where: { userId: w.id }, data: { role, unitAccess, permissions } });
  const convs = new Map<string, string>();
  const convOf = async (actor: Any, id: string, tid: string, room = false) => {
    const k = `${id}${room ? ":room" : ""}`;
    if (!convs.has(k)) {
      const c = (await P.aiConversation.create({ data: { id: CONV.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "qc api9" } })).id as string;
      if (room) await P.aiRoom.create({ data: { tenantId: tid, conversationId: c, startedById: id, title: "qc room" } });
      convs.set(k, c);
    }
    return convs.get(k)!;
  };
  const tool = async (who: Any, name: string, args: Any, o: { systemId?: string; room?: boolean } = {}) => {
    const tid = who.raw ? who.tid : who.tenantId;
    const actor = who.raw ? AIA.aiApiKeyActor({ tenantId: tid, keyId: who.id, scopes: who.scopes, systemId: who.sys }) : AIA.aiMemberActor(tid, who.id, await mem(who));
    if (++n % 8 === 0) await unlimit();
    const s = await TOOLS.runTool({ tenantId: tid, actor, conversationId: await convOf(actor, who.id, tid, o.room), systemId: o.systemId ?? A }, name, args);
    OUT.push({ who: `tool:${name}`, s });
    return J(s);
  };
  const confirm1 = async (w: Any, id: string, two = false) => PROPS.executeProposal(await mem(w), { tenantId: w.tenantId }, id, { userId: w.id, ...(two ? { confirm2x: true } : {}) });
  const confirm = async (w: Any, id: string) => {
    const r = await confirm1(w, id);
    return r.needsSecondConfirm ? confirm1(w, id, true) : r;
  };
  const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
  let rpc = 0;
  const mcp = async (k: K, method: string, params: Any = {}) => {
    const r: Response = await MCP.POST(new Request("http://x/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${k.raw}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rpc, method, params }) }));
    const s = await r.text();
    OUT.push({ who: `mcp:${method}:${params.name ?? ""}`, s });
    return J(s).result ?? J(s);
  };
  /** หน้าจอจริง (server action + คุกกี้) — ผลอ่านจากปลายทางที่ redirect หรือค่าที่คืน */
  const screen = (w: Who, fn: () => Promise<Any>) => inScope(w.cookie, () => settle(fn));

  /** แถวที่ใบนี้เขียน ของระบบหนึ่ง — ตัด id/เวลา/ผู้ทำ · รหัส → ชื่อ เพื่อเทียบคู่แฝด */
  const TABLES = ["hrBankProfile", "hrBankExportPreset", "hrBankFile", "hrFilingProfile", "hrFilingFile", "hrFilingPerson", "hrTaxCertificate", "hrSalaryCertificate"] as const;
  const labels = new Map<string, string>();
  for (const [S, l] of [[SA, "S"], [SB, "S"]] as const) {
    labels.set(S.sys, l);
    for (const [k, id] of Object.entries(S.E)) labels.set(id, k);
    for (const k of ["dec25", "nov", "dec"] as const) labels.set(S[k], `run:${k}`);
  }
  const rows = async (s: string): Promise<Record<string, string[]>> => {
    const lab = new Map(labels);
    for (const p of (await P.hrBankExportPreset.findMany({ where: { systemId: s } })) as Any[]) lab.set(p.id, `preset:${p.name}`);
    const out: Record<string, string[]> = {};
    for (const t of TABLES) {
      const all = (await P[t].findMany({ where: { systemId: s } })) as Any[];
      out[t] = all
        .map(({ id: _i, tenantId: _t, systemId: _s, contentSha256: _c, contentJson, fileName, ...r }) => {
          for (const k of Object.keys(r)) if (/At$/.test(k)) r[k] = r[k] ? "<t>" : null;
          // เนื้อหาหนังสือรับรองเงินเดือนอ้าง runId ของระบบตัวเอง — แทนด้วยป้าย (sha จึงต่างกันได้ ตัดออก)
          return canon({ ...r, ...(contentJson === undefined ? {} : { contentJson }), ...(fileName === undefined ? {} : { fileName: String(fileName).replace(/\d{12}(?=\.)/, "<stamp>") }) }).replace(/c[a-z0-9]{24}/g, (id) => lab.get(id) ?? "<id>");
        })
        .sort();
    }
    return out;
  };
  const diff = async (skip: readonly string[] = []) => {
    const [a, b] = [await rows(A), await rows(B)];
    return TABLES.filter((t) => !skip.includes(t) && canon(a[t]) !== canon(b[t])).map((t) => {
      const [x, y] = [a[t]!.filter((r) => !b[t]!.includes(r)), b[t]!.filter((r) => !a[t]!.includes(r))];
      return `${t}: ${String(x[0]).slice(0, 420)} ≠ ${String(y[0]).slice(0, 420)}`;
    });
  };
  /** ทุกแถวของระบบ (รวมรอบ/เลขที่เอกสาร) — ใช้ยืนยันว่า "ไม่มีอะไรถูกเขียน" */
  const frozen = async (s: string) => {
    const w = { where: { systemId: s }, orderBy: { id: "asc" } };
    const parts = await Promise.all([...TABLES, "hrPayrollRun", "accountDocSequence"].map((t) => P[t].findMany(w)));
    return canon(JSON.parse(JSON.stringify(parts, (_k, v) => (typeof v === "bigint" ? Number(v) : v))));
  };
  const setK = (o: Record<string, unknown>) => fd(o as Any);
  return { TA, TB, A, B, X, Y, u1, u2, W, V, K, mkKey, bundle, SA, SB, FAR, rest, tool, confirm, confirm1, prop, mcp, screen, act, rows, diff, frozen, fd: setK, OUT, keyIds, mem, setMem, convOf, unlimit, must, REG, BR, PROPS, BANK, FIL, SLIP, PG, AIA };
}
export type World = Awaited<ReturnType<typeof world>>;
