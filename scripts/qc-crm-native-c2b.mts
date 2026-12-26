// QC — CRM ใบ C2b (โครงการ native + API/MCP) · ธงสิทธิ์ · expected · เบอร์/ยอดที่คนเปิดเห็น · คำขออนุมัติที่ค้าง
// เกณฑ์: ledger/native-plan/crm/briefs/C2b.md · รหัสข้อ `C7.2-S<n>` = ข้อ n ของใบงาน
//
// ผู้เรียก (route จริงทั้งหมด): `app` = /api/mobile/v1/crm ด้วย session แอป · `rest` = คีย์ API ที่ /api/v1/crm · `tool` = เครื่องมือของเลขา
// ทุกอย่างอยู่ในร้านชั่วคราว "C2bทดสอบ …" (slug `qc-ncrm2-<rand>-*`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c2b
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm2-${rand}`;
const SECRET = `ลับ${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; hint?: string; text: string; headers: Headers };

try {
  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/crm/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { CRM_OPS } = (await import("@/lib/modules/crm/api/registry" as string)) as { CRM_OPS: Any[] };
  const { CRM_APP_ACCESS } = (await import("@/lib/modules/crm/api/app-access" as string)) as Any;
  const { CRM_ROLE_DEFAULTS } = (await import("@/lib/modules/crm/access" as string)) as Any;
  const deals = (await import("@/lib/modules/crm/deals" as string)) as Any;
  const pipes = (await import("@/lib/modules/crm/pipelines" as string)) as Any;
  const reasons = (await import("@/lib/modules/crm/lost-reasons" as string)) as Any;
  const contacts = (await import("@/lib/modules/crm/contacts" as string)) as Any;
  const companies = (await import("@/lib/modules/crm/companies" as string)) as Any;
  const acts = (await import("@/lib/modules/crm/activities" as string)) as Any;
  const { drainAll } = (await import("@/lib/outbox-consumers" as string)) as Any;
  const open = CRM_APP_ACCESS.open as Record<string, Any>;

  // ═══ ร้าน · ระบบ · คน · ทีม ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `C2bทดสอบ ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const mkSys = async (tid: string, name: string) => { const id = (await createSystem(tid, "CRM", name)).id as string; await P.appSystem.update({ where: { id }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } }); return id; };
  const SYS = await mkSys(T, `งานขาย ${rand}`);
  const SYS2 = await mkSys(T, `งานขายสอง ${SECRET}`);
  const SYSB = await mkSys(TB, `งานขาย ${SECRET}`);
  const perms = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
  const DEF = perms(...(CRM_ROLE_DEFAULTS.STAFF as string[]));
  const ALLK = perms(...[...new Set(CRM_OPS.map((o) => o.action as string))].filter((k) => k.startsWith("crm.")), "crm.deal.forecast", "crm.deal.reassign", "crm.deal.delete");
  const who = {} as Record<string, { id: string; role: string; permissions: Any; tok: string; name: string }>;
  const mkPerson = async (key: string, role: string, permissions: Any, o: { tenantId?: string; accepted?: boolean; name?: string | null; phone?: string } = {}) => {
    const name = o.name === undefined ? `คน${key} ${rand}` : o.name;
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: o.tenantId ?? T, role, permissions, unitAccess: [], acceptedAt: o.accepted === false ? null : new Date() } });
    who[key] = { id: u.id, role, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token, name: name ?? "" };
  };
  await mkPerson("owner", "OWNER", {});
  await mkPerson("mgr", "MANAGER", {});
  await mkPerson("a", "STAFF", DEF); // ทีม ก · สิทธิ์พนักงานค่าเริ่มต้น
  await mkPerson("ax", "STAFF", ALLK); // ทีม ก · ทุกคีย์ CRM (แต่การมองเห็นยังเป็นพนักงาน)
  await mkPerson("b", "STAFF", DEF); // ทีม ข
  await mkPerson("noname", "STAFF", DEF, { name: null }); // ไม่มีชื่อ ⇒ ห้ามได้อีเมลแทนชื่อ
  await mkPerson("mail", "STAFF", DEF, { name: `${TAG}-boss@qc.invalid` }); // ชื่อเป็นอีเมล
  await mkPerson("nocrm", "STAFF", perms("kanban.board.read")); // เป็นคนของร้าน แต่ไม่มีสิทธิ์ CRM
  await mkPerson("invited", "STAFF", DEF, { accepted: false });
  await mkPerson("lead", "STAFF", DEF); // หัวหน้าทีม ข
  await mkPerson("ro", "STAFF", perms("crm.contact.read", "crm.company.read", "crm.deal.read", "crm.activity.read")); // ทีม ก · อ่านอย่างเดียว
  await mkPerson("fin", "STAFF", { ...DEF, "account.doc.create": true, "member.customer.update": true }); // ทีม ก · + สร้างเอกสารบัญชี + แก้ข้อมูลสมาชิก
  await mkPerson("v", "STAFF", ALLK); // ทีม ก · สิทธิ์เปลี่ยนไปเรื่อย ๆ (ขาดทีละคีย์)
  await mkPerson("solo", "STAFF", DEF); // ไม่อยู่ทีมไหน
  await mkPerson("out", "OWNER", {}, { tenantId: TB });
  const uid = Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v.id])) as Record<string, string>;
  const team = async (tenantId: string, name: string, members: string[]) => { const t = await P.team.create({ data: { tenantId, name: `${name} ${rand}` } }); for (const m of members) await P.teamMember.create({ data: { tenantId, teamId: t.id, userId: uid[m]! } }); return t.id as string; };
  const TA = await team(T, "ทีมก", ["a", "ax", "ro", "fin", "v"]);
  const TEAMB = await team(T, "ทีมข", ["b", "lead"]);
  await P.teamMember.updateMany({ where: { teamId: TEAMB, userId: uid.lead }, data: { role: "LEAD" } });

  // ═══ pipeline · เหตุผล · ลูกค้า · ดีล · กิจกรรม (ผ่านบริการจริง) ═══
  const act = (n: string, tenantId = T) => ({ userId: uid[n], role: who[n]!.role, unitAccess: [], permissions: who[n]!.permissions, tenantId });
  const cx = (systemId = SYS, n = "owner", tenantId = T) => ({ tenantId, systemId, actorUserId: uid[n]! });
  const PHONE = `081${String(1_000_000 + (parseInt(rand, 16) % 8_999_999))}`;
  const world = async (tenantId: string, systemId: string, by: string, label: string) => {
    const c = cx(systemId, by, tenantId), o = act(by, tenantId);
    const p = await pipes.createPipeline(c, o, { name: `สาย ${label}`, stages: [{ name: "เริ่ม" }, { name: "เสนอ" }, { name: "ต้องครบ", requireFields: ["expectedCloseAt"], requireLines: true }, { name: "ชนะ", kind: "WON" }, { name: "แพ้", kind: "LOST" }], isDefault: true });
    const st = Object.fromEntries((p.stages as Any[]).map((s) => [s.name, s.id])) as Record<string, string>;
    const lr = await reasons.createLostReason(c, o, { label: `แพงไป ${label}` });
    const lrOff = await reasons.createLostReason(c, o, { label: `เลิกใช้ ${label}` });
    await P.crmLostReason.update({ where: { id: lrOff.id }, data: { active: false } });
    return { p: p.id as string, st, lr: lr.id as string, lrOff: lrOff.id as string };
  };
  const W = await world(T, SYS, "owner", "หลัก");
  const W2 = await world(T, SYS2, "owner", SECRET);
  const WB = await world(TB, SYSB, "out", SECRET);
  let n = 0;
  const mkContact = async (w: { tenantId?: string; systemId?: string; by?: string }, name: string, x: { owner?: string | null; teamId?: string | null; phone?: string; email?: string; companyId?: string } = {}) => {
    const r = await contacts.createContact(cx(w.systemId, w.by, w.tenantId), act(w.by ?? "owner", w.tenantId), { firstName: name, phone: x.phone ?? `09${String(10_000_000 + ((parseInt(rand, 16) + ++n * 7919) % 89_999_999))}`, email: x.email ?? `c${++n}-${rand}@qc.invalid`, sourceKind: "CRM", force: true });
    await P.crmContact.update({ where: { id: r.contact.id }, data: { ownerUserId: x.owner === undefined ? null : x.owner, teamId: x.teamId ?? null, lineUserId: `U${rand}${n}`, ...(x.companyId ? { companyId: x.companyId } : {}) } });
    return r.contact.id as string;
  };
  const mkDeal = async (w: { tenantId?: string; systemId?: string; by?: string }, wd: { p: string; st: Record<string, string> }, title: string, contactId: string, x: Any = {}) => {
    const d = await deals.createDeal(cx(w.systemId, w.by, w.tenantId), act(w.by ?? "owner", w.tenantId), { pipelineId: wd.p, title, contactId, valueSatang: x.value ?? 100_000 });
    await P.crmDeal.update({ where: { id: d.id }, data: { ownerUserId: x.owner ?? null, teamId: x.teamId ?? null } });
    return d.id as string;
  };
  const mkAct = async (w: { tenantId?: string; systemId?: string; by?: string }, title: string, x: Any) => {
    const r = await acts.logActivity(cx(w.systemId, w.by, w.tenantId), act(w.by ?? "owner", w.tenantId), { type: x.type ?? "TASK", title, ...(x.dealId ? { dealId: x.dealId } : { contactId: x.contactId }), dueAt: new Date(Date.now() - 86_400_000 * 2).toISOString(), body: x.body });
    await P.crmActivity.update({ where: { id: r.id }, data: { ownerUserId: x.owner } });
    return r.id as string;
  };
  const own = { owner: uid.a!, teamId: TA };
  const hid = { owner: uid.b!, teamId: TEAMB };
  // ของทีม ก (มองเห็น)
  const cA = await mkContact({}, `ลูกค้าก ${rand}`, { ...own, phone: PHONE, email: `mine-${rand}@qc.invalid` });
  const dA = await mkDeal({}, W, `ดีลก ${rand}`, cA, own);
  const aA = await mkAct({}, `งานก ${rand}`, { dealId: dA, owner: uid.a });
  // ของทีม ข (มองไม่เห็นสำหรับ a/ax) · ระบบ CRM อีกใบ · ร้านอื่น
  const coH = (await companies.createCompany(cx(), act("owner"), { name: `บริษัท ${SECRET}` })).company.id as string;
  await P.crmCompany.update({ where: { id: coH }, data: hidOwner() });
  function hidOwner() { return { ownerUserId: uid.b!, teamId: TEAMB }; }
  const cH = await mkContact({}, `ลูกค้า${SECRET}`, hid);
  const dH = await mkDeal({}, W, `ดีล${SECRET}`, cH, { ...hid, value: 7_777_700 });
  const aH = await mkAct({}, `งาน${SECRET}`, { dealId: dH, owner: uid.b });
  const c2 = await mkContact({ systemId: SYS2 }, `ลูกค้า${SECRET}`);
  const d2 = await mkDeal({ systemId: SYS2 }, W2, `ดีล${SECRET}`, c2);
  const a2 = await mkAct({ systemId: SYS2 }, `งาน${SECRET}`, { dealId: d2, owner: uid.a });
  const cB = await mkContact({ tenantId: TB, systemId: SYSB, by: "out" }, `ลูกค้า${SECRET}`);
  const dB = await mkDeal({ tenantId: TB, systemId: SYSB, by: "out" }, WB, `ดีล${SECRET}`, cB);
  const aB = await mkAct({ tenantId: TB, systemId: SYSB, by: "out" }, `งาน${SECRET}`, { dealId: dB, owner: uid.out });
  const mkCo = async (w: { tenantId?: string; systemId?: string; by?: string }, name: string, x: Any = {}) => { const c = (await companies.createCompany(cx(w.systemId, w.by, w.tenantId), act(w.by ?? "owner", w.tenantId), { name })).company; await P.crmCompany.update({ where: { id: c.id }, data: x }); return c.id as string; };
  const coA = await mkCo({}, `บริษัทก ${rand}`, { ownerUserId: uid.a, teamId: TA });
  const co2 = await mkCo({ systemId: SYS2 }, `บริษัทสอง ${SECRET}`);
  const coB = await mkCo({ tenantId: TB, systemId: SYSB, by: "out" }, `บริษัท ${SECRET}`);
  const board = (await ((await import("@/lib/modules/kanban/service" as string)) as Any).createBoard({ tenantId: T, systemId: (await createSystem(T, "KANBAN", `บอร์ด ${rand}`)).id, name: `บอร์ด ${rand}`, visibility: "TENANT", createdById: uid.owner })).id as string;
  // ดีลที่ a ดูแลแต่ผู้ติดต่ออยู่ทีมอื่น (ชื่อผู้ติดต่อ/บริษัทต้องไม่หลุด)
  const dMix = await mkDeal({}, W, `ดีลปน ${rand}`, cH, own);
  await P.crmDeal.update({ where: { id: dMix }, data: { companyId: coH } });

  const mkKey = async (bundle: string) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${bundle}`, { scopes: expandBundles([bundle]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id); return k.rawKey as string; };
  const kAdmin = await mkKey("crm.admin");
  const [kRead, kOp] = [await mkKey("crm.readonly"), await mkKey("crm.operate")];

  // ═══ ผู้เรียก ═══
  let seq = 0, calls = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, hint: b?.error?.hint, text, headers: r.headers }; };
  const init = async (method: string, headers: Record<string, string>, body: unknown, idem?: string | null) => {
    if (++calls % 25 === 0) await cool();
    if (method !== "GET" && idem !== null) headers["idempotency-key"] = idem ?? `${TAG}-${++seq}`;
    if (body !== undefined && method !== "GET") headers["content-type"] = "application/json";
    return { method, headers, body: body === undefined || method === "GET" ? undefined : JSON.stringify(body) };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const app = async (name: string, method: string, path: string, body?: unknown, idem?: string | null, extra: Record<string, string> = {}) => shape(await gw[method](new Request(`http://x/api/mobile/v1/crm${path}`, await init(method, { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS, ...extra }, body, idem)), { params: Promise.resolve({ module: "crm", path: segs(path) }) }));
  const rest = async (raw: string, method: string, path: string, body?: unknown) => shape(await v1[method](new Request(`http://x/api/v1/crm${path}`, await init(method, { authorization: `Bearer ${raw}` }, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const why = (r: Res) => ({ s: r.status, c: r.code, m: r.msg });
  const leak = (r: Res) => r.text.includes(SECRET);

  /** ลายนิ้วมือของตารางที่ op CRM เขียนได้ (สองร้าน) — พิสูจน์ "ไม่มีแถวไหนเปลี่ยน" */
  const TABLES = ["CrmContact", "CrmCompany", "CrmCompanyContact", "CrmDeal", "CrmDealLine", "CrmDealStageHistory", "CrmDealContact", "CrmActivity", "CrmPipeline", "CrmStage", "CrmLostReason", "CustomRecordValue", "ApprovalRequest", "AccountDocument", "Party", "MemberConsent"];
  // เหตุการณ์ของข้อมูลตั้งต้นถูกระบายเบื้องหลัง (ผู้รับเขียนแถวเพิ่มเอง) ⇒ รอให้คิวของร้านทดสอบว่างก่อนถ่ายทุกครั้ง
  const settle = async () => { for (let i = 0; i < 12 && (await P.outboxEvent.count({ where: { tenantId: { in: [T, TB] }, status: "PENDING", availableAt: { lte: new Date() } } })) > 0; i++) { await drainAll().catch(() => undefined); await new Promise((r) => setTimeout(r, 500)); } };
  const snap = async () => {
    await settle();
    const inT = `('${T}','${TB}')`;
    const q = [...TABLES.map((t) => `SELECT '${t}' AS k, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x WHERE "tenantId" IN ${inT}`),
      `SELECT 'OutboxEvent' AS k, md5(coalesce(string_agg(id, '|' ORDER BY id), '')) AS h FROM "OutboxEvent" WHERE "tenantId" IN ${inT}`];
    return Object.fromEntries(((await P.$queryRawUnsafe(q.join(" UNION ALL "))) as Any[]).map((r) => [r.k, r.h])) as Record<string, string>;
  };
  /** รอจนถ่ายสองครั้งติดกันได้เท่ากัน (ผู้รับเหตุการณ์ของคำสั่งก่อนหน้าเขียนจบแล้ว) — ใช้เป็นภาพ "ก่อน" */
  const calm = async () => { let a = await snap(); for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 1500)); const b = await snap(); if (same(a, b)) break; a = b; } return a; };
  const diff = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]).join(",");

  const D = { confirm: true, reason: "ทดสอบเหตุผล" };
  const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
  /** สำเนาแถวดีลสด ๆ (ไม่ผ่านบริการ — ใช้เป็นเป้าที่ทิ้งได้) */
  const copyDeal = async (id: string, x: Any = {}) => { const row = Object.fromEntries(Object.entries((await P.crmDeal.findUnique({ where: { id } })) as Any).filter(([k, v]) => k !== "id" && v !== null)); return (await P.crmDeal.create({ data: { ...row, title: `สำเนา ${rand}`, ...x } })).id as string; };
  const contactOf = (id: string) => P.crmContact.findUnique({ where: { id } }) as Promise<Any>;
  type Call = (method: string, path: string, body?: unknown) => Promise<Res>;
  const by = (n: string): Call => (m, p, b) => app(n, m, p, b);
  const key = (k: string): Call => (m, p, b) => rest(k, m, p, b);

  // ลูกค้าที่ผูกสมาชิก (ความยินยอมอยู่ที่ระบบสมาชิก)
  const MEM = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  const cM = await mkContact({}, `สมาชิก ${rand}`, own);
  const conv = await app("mgr", "POST", `/contacts/${cM}/convert`, { member: { systemId: MEM } });
  if (conv.status !== 200) throw new Error(`fixture: แปลงเป็นสมาชิกไม่ได้ ${cut(why(conv))}`);
  const P2 = (await pipes.createPipeline(cx(), act("owner"), { name: `สายสอง ${rand}`, stages: [{ name: "เริ่ม" }] })).id as string;

  // ════════════════════════════ 1 ธงสิทธิ์ = ผลจริงของคำสั่ง ════════════════════════════
  {
    const setPerms = (n: string, p: Any) => P.membership.updateMany({ where: { userId: uid[n], tenantId: T }, data: { permissions: p } });
    /** อ่านธงทุกจอของคนนี้ แล้วยิงคำสั่งจริงทีละธง: true ⇒ ไม่ 403 · false ⇒ 403 */
    const prove = async (label: string, call: Call, me: string) => {
      const [dO, dDel, dW] = [await copyDeal(dA), await copyDeal(dA), await copyDeal(dA, { kind: "WON", stageId: W.st["ชนะ"], closedAt: new Date() })];
      const [c, co] = [await mkContact({}, `ธง ${label} ${rand}`, own), await mkCo({}, `ธง ${label} ${rand}`, { ownerUserId: uid.a, teamId: TA })];
      const aT = await mkAct({}, `งาน ${label}`, { dealId: dO, owner: me });
      const [g, gw0, gb, gc, gm, gco, ga, gp] = [await call("GET", `/deals/${dO}`), await call("GET", `/deals/${dW}`), await call("GET", "/deals/board"), await call("GET", `/contacts/${c}`), await call("GET", `/contacts/${cM}`), await call("GET", `/companies/${co}`), await call("GET", "/activities"), await call("GET", `/activities/calls/prompt?contactId=${c}`)];
      const can = (r: Res) => (r.data?.viewerCan ?? {}) as Record<string, boolean>; const bad: Any[] = []; const flags: Record<string, unknown> = {};
      const keep = { ownerUserId: uid.a };
      const run = async (scr: string, f: Record<string, unknown>, cmds: [string, () => Promise<Res>][]) => {
        for (const [k, fire] of cmds) { const r = await fire(); flags[`${scr}.${k}`] = f[k]; if (typeof f[k] !== "boolean" || (f[k] === true) === (r.status === 403) || r.status >= 500) bad.push([label, `${scr}.${k}`, f[k], why(r)]); }
      };
      const deal = `/deals/${dO}`;
      await Promise.all([
        run("deal", can(g), [
          ["move", () => call("PUT", `${deal}/stage`, { stageId: W.st["เสนอ"] })], ["completeTask", () => call("POST", `/activities/${aT}/complete`, {})], ["note", () => call("POST", "/activities", { type: "NOTE", title: "โน้ต", dealId: dO })],
          ["edit", () => call("PATCH", deal, { title: `แก้ ${rand}` })], ["reopen", () => call("POST", `${deal}/reopen`, { ...D })], ["lines", () => call("PUT", `${deal}/lines`, { lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 100 }] })],
          ["quote", () => call("POST", `${deal}/quotation`, {})], ["invoice", () => call("POST", `${deal}/invoice`, {})], ["forecast", () => call("PATCH", deal, { forecastCategory: "COMMIT" })],
          ["changePipeline", () => call("PUT", `${deal}/pipeline`, { pipelineId: P2 })], ["reassign", () => call("PUT", `${deal}/owner`, keep)], ["delete", () => call("DELETE", `/deals/${dDel}`, { ...D })],
        ]),
        run("won", can(gw0), [["move", () => call("PUT", `/deals/${dW}/stage`, { stageId: W.st["แพ้"], lostReasonId: W.lr })], ["reopen", () => call("POST", `/deals/${dW}/reopen`, { ...D })]]),
        run("board", can(gb), [["create", () => call("POST", "/deals", { pipelineId: W.p, contactId: cA, title: `เปิด ${rand}` })]]),
        run("contact", can(gc), [
          ["update", () => call("PATCH", `/contacts/${c}`, { jobTitle: "ครู" })], ["setLeadStatus", () => call("PUT", `/contacts/${c}/lead-status`, { leadStatus: "CONTACTED" })], ["setConsents", () => call("PUT", `/contacts/${c}/consents`, { channel: "EMAIL", granted: true })],
          ["setOwner", () => call("PUT", `/contacts/${c}/owner`, { userId: uid.a })], ["archive", () => call("POST", `/contacts/${c}/archive`, { ...D })], ["restore", () => call("POST", `/contacts/${c}/restore`, { ...D })],
        ]),
        run("member", can(gm), [["setConsents", () => call("PUT", `/contacts/${cM}/consents`, { channel: "SMS", granted: true })]]),
        run("company", can(gco), [
          ["update", () => call("PATCH", `/companies/${co}`, { industry: "ดำน้ำ" })], ["setOwner", () => call("PUT", `/companies/${co}/owner`, { userId: uid.a })], ["setParent", () => call("PUT", `/companies/${co}/parent`, { parentCompanyId: null })],
          ["archive", () => call("POST", `/companies/${co}/archive`, { ...D })], ["restore", () => call("POST", `/companies/${co}/restore`, { ...D })],
        ]),
      ]);
      // ธงตัวเดียวกันบนจออื่นต้องตรงกัน (รายการงาน · กระดาน · แผ่นบันทึกสาย)
      const pair: [string, unknown, unknown][] = [["activities.complete", can(ga).complete, can(g).completeTask], ["activities.create", can(ga).create, can(g).note], ["board.move", can(gb).move, can(g).move], ...(gp.status === 200 ? [["prompt", gp.data?.canUpdateContact, can(gc).update] as [string, unknown, unknown]] : [])];
      for (const [k, x, y] of pair) if (typeof x !== "boolean" || x !== y) bad.push([label, k, x, y]);
      if ((gp.status === 403) !== (can(g).note === false)) bad.push([label, "prompt 403", gp.status, can(g).note]);
      return { bad, flags };
    };
    const seenBy: Record<string, { bad: Any[]; flags: Record<string, unknown> }> = {};
    for (const [n, call, me] of [["owner", by("owner"), uid.owner], ["mgr", by("mgr"), uid.mgr], ["a", by("a"), uid.a], ["ax", by("ax"), uid.ax], ["fin", by("fin"), uid.fin], ["ro", by("ro"), uid.ro], ["คีย์ admin", key(kAdmin), uid.owner], ["คีย์ operate", key(kOp), uid.owner], ["คีย์ readonly", key(kRead), uid.owner]] as [string, Call, string][]) seenBy[n] = await prove(n, call, me);
    const bad = Object.values(seenBy).flatMap((x) => x.bad); const vals = (n: string) => Object.values(seenBy[n]!.flags); const nf = vals("owner").length;
    chk("C7.2-S1.1", `ธงทุกตัว (${nf} ธง × 9 ผู้เรียก) ตรงกับผลจริง: true = คำสั่งไม่ตอบ 403 · false = ตอบ 403 (เจ้าของ ผู้จัดการ พนักงานมี/ไม่มีสิทธิ์ คีย์ API 3 ชุด)`, bad.length === 0, bad);
    chk("C7.2-S1.2", "ตัวเทียบ: เจ้าของได้ true ทุกธง · คนอ่านอย่างเดียวและคีย์อ่านอย่างเดียวได้ false ทุกธง · พนักงานได้ทั้งสองแบบ", vals("owner").every((v) => v === true) && vals("ro").every((v) => v === false) && vals("คีย์ readonly").every((v) => v === false) && vals("a").includes(true) && vals("a").includes(false), { o: seenBy.owner!.flags, a: seenBy.a!.flags });
    const f = (n: string, k: string) => seenBy[n]!.flags[k];
    chk("C7.2-S1.3", "กฎที่ไม่ใช่แค่คีย์: ดีลที่ปิดแล้วพนักงานย้าย/เปิดใหม่ไม่ได้แม้มีทุกคีย์ · ใบแจ้งหนี้ต้องมีสิทธิ์บัญชี · ความยินยอมของสมาชิกต้องมีสิทธิ์สมาชิก และคีย์ CRM แตะไม่ได้", f("ax", "deal.move") === true && f("ax", "won.move") === false && f("ax", "won.reopen") === false && f("mgr", "won.move") === true && f("a", "deal.quote") === true && f("a", "deal.invoice") === false && f("fin", "deal.invoice") === true && f("a", "contact.setConsents") === true && f("a", "member.setConsents") === false && f("fin", "member.setConsents") === true && f("คีย์ admin", "member.setConsents") === false, { ax: seenBy.ax!.flags, a: seenBy.a!.flags, fin: seenBy.fin!.flags, k: seenBy["คีย์ admin"]!.flags });
    // มีทุกคีย์ยกเว้นทีละคีย์: ธงที่ดับต้องเป็นของคำสั่งที่ใช้คีย์นั้นจริง
    const bad2: Any[] = []; const off: Record<string, string[]> = {};
    for (const k of ["crm.deal.move", "crm.deal.create", "crm.deal.update", "crm.deal.lines", "crm.deal.quote", "crm.deal.forecast", "crm.deal.delete", "crm.deal.reassign", "crm.activity.create", "crm.activity.complete", "crm.contact.update", "crm.contact.delete", "crm.company.update", "crm.company.delete"]) {
      const { [k]: _k, ...less } = ALLK; await setPerms("v", less); const r = await prove(`ขาด ${k}`, by("v"), uid.v!); bad2.push(...r.bad);
      off[k] = Object.keys(r.flags).filter((x) => r.flags[x] === false && f("ax", x) === true); if (off[k]!.length === 0) bad2.push([k, "ไม่มีธงดับ"]);
    }
    await setPerms("v", ALLK);
    chk("C7.2-S1.4", "พนักงานที่ขาดคีย์ทีละตัว (14 คีย์): ธงดับตรงกับคำสั่งที่ตอบ 403 จริง และแต่ละคีย์ดับธงอย่างน้อยหนึ่งตัว", bad2.length === 0, { bad2, off });
    const far = [await app("a", "GET", `/deals/${dH}`), await app("a", "GET", `/contacts/${cH}`), await app("a", "GET", `/companies/${coH}`)];
    chk("C7.2-S1.5", "คนนอกทีมเปิดรายตัว = 404 ไม่ได้ธง", far.every((r) => r.status === 404 && !r.text.includes("viewerCan")), far.map(why));
    // เห็นของคนอื่นไหม — เทียบกับรายการจริง
    const cX = await mkContact({}, `ของเพื่อน ${rand}`, { owner: uid.ax!, teamId: TA }); const dX = await mkDeal({}, W, `ของเพื่อน ${rand}`, cX, { owner: uid.ax, teamId: TA }); const coX = await mkCo({}, `ของเพื่อน ${rand}`, { ownerUserId: uid.ax, teamId: TA });
    const cS = await mkContact({}, `ของคนเดียว ${rand}`, { owner: uid.solo! }); const see: Record<string, Any> = {};
    for (const n of ["owner", "mgr", "a", "solo"]) { const [b, c, co] = [await app(n, "GET", "/deals/board"), await app(n, "GET", "/contacts?take=100"), await app(n, "GET", "/companies?take=100")]; see[n] = { flag: [b.data?.viewerCan?.seesOthers, c.data?.seesOthers, co.data?.seesOthers], real: [b.text.includes(dX), c.text.includes(cX), co.text.includes(coX)], own: c.text.includes(cS) }; }
    chk("C7.2-S1.6", "seesOthers ตรงกับที่เห็นจริง: เจ้าของ/ผู้จัดการ/คนในทีม = true และมีของเพื่อนในรายการ · คนไม่มีทีม = false และเห็นแค่ของตัวเอง", ["owner", "mgr", "a"].every((n) => same(see[n].flag, [true, true, true]) && same(see[n].real, [true, true, true])) && same(see.solo.flag, [false, false, false]) && same(see.solo.real, [false, false, false]) && see.solo.own, see);
  }

  // ════════════════════════════ 2 expected ของสถานะลูกค้า ════════════════════════════
  {
    const c = await mkContact({}, `สถานะ ${rand}`, own); const put = (n: string, b: Any, idem?: string) => app(n, "PUT", `/contacts/${c}/lead-status`, b, idem);
    const r1 = await put("a", { leadStatus: "CONTACTED", expected: "NEW" }); const s0 = await calm(); const idem = `${TAG}-stale`;
    const r2 = await put("ax", { leadStatus: "QUALIFIED", expected: "NEW" }, idem); const r2b = await put("ax", { leadStatus: "CONTACTED", expected: "NEW" }); const s1 = await snap(); const bad = await put("a", { leadStatus: "QUALIFIED", expected: "โทรแล้ว" });
    chk("C7.2-S2.1", "ส่งค่าเดิมที่คาดไว้ตรง = 200 · ไม่ตรง = 409 state_conflict + ค่าปัจจุบันใน hint (แม้ปลายทางเท่าค่าปัจจุบัน) · ไม่มีอะไรถูกเขียน · ค่านอกรายการ 422", r1.status === 200 && [r2, r2b].every((r) => r.status === 409 && r.code === "state_conflict" && r.hint === "current: CONTACTED") && /ติดต่อแล้ว/.test(r2.msg ?? "") && same(s0, s1) && bad.status === 422, { r: [r1, r2, r2b, bad].map((r) => ({ ...why(r), h: r.hint })), d: diff(s0, s1) });
    await put("a", { leadStatus: "NEW" }); const again = await put("ax", { leadStatus: "QUALIFIED", expected: "NEW" }, idem);
    chk("C7.2-S2.2", "409 ไม่ค้างกับรหัสกันกดซ้ำ (สถานะกลับมาตรงแล้วส่งรหัสเดิมได้) · ไม่ส่ง expected = เขียนทับได้เหมือนเดิม", again.status === 200 && (await contactOf(c)).leadStatus === "QUALIFIED" && (await put("a", { leadStatus: "NURTURE" })).status === 200, why(again));
    const race = await Promise.all(["CONTACTED", "QUALIFIED", "UNQUALIFIED", "NEW"].map((s, i) => put(i % 2 ? "a" : "ax", { leadStatus: s, expected: "NURTURE" })));
    chk("C7.2-S2.3", "ยิงพร้อมกัน 4 ทางด้วยค่าที่คาดไว้เดียวกัน = สำเร็จทางเดียว ที่เหลือ 409", race.filter((r) => r.status === 200).length === 1 && race.filter((r) => r.status === 409).length === 3, race.map(why));
  }

  // ════════════════════════════ 4 เบอร์ลูกค้าในงานและดีล ════════════════════════════
  {
    const aHid = await mkAct({}, `งานลูกค้าลับ ${rand}`, { dealId: dMix, owner: uid.a }); // กิจกรรมของ a บนดีลที่ผู้ติดต่ออยู่ทีมอื่น
    const src = ["activities", "insights", "deals", "companies"].map((f) => readFileSync(`src/lib/modules/crm/api/ops/${f}.ts`, "utf8")).join("\n"); const uses = ["activities.list", "activities.due.list", "deals.get"];
    chk("C7.2-S4.1", "คำสั่งที่แนบเบอร์ทุกตัวมีตัวปิดข้อมูลในตารางประตูแอป และเบอร์มาจากทางเดียว (phonesFor)", uses.every((id) => typeof open[id]?.filter === "function") && !/phone: true/.test(src), uses.map((id) => [id, !!open[id]?.filter]));
    const rows = (r: Res) => (r.data?.items ?? []) as Any[]; const of = (r: Res, id: string) => rows(r).find((x) => x.id === id);
    const [l, d, g, gm] = [await app("a", "GET", "/activities?take=100"), await app("a", "GET", "/activities/due?take=100"), await app("a", "GET", `/deals/${dA}`), await app("a", "GET", `/deals/${dMix}`)];
    const hiddenPhone = (await contactOf(cH)).phone as string;
    chk("C7.2-S4.2", "คนที่เห็นลูกค้าได้เบอร์จริงในรายการงาน งานถึงกำหนด และดีล · ลูกค้าของทีมอื่น = null ทั้งในงานและดีล", of(l, aA)?.contactPhone === PHONE && of(d, aA)?.contactPhone === PHONE && g.data?.contact?.phone === PHONE && of(l, aHid)?.contactPhone === null && of(l, aHid)?.contactName === null && gm.data?.contact?.phone === null && ![l, d, gm].some((r) => r.text.includes(hiddenPhone)), { l: of(l, aA), h: of(l, aHid), g: g.data?.contact, gm: gm.data?.contact });
    const kNo = await ak.createApiKey({ tenantId: T }, `${TAG} noread`, { scopes: ["crm.activity.read", "crm.deal.read"], systemId: SYS, createdById: uid.owner }); KEY_IDS.push(kNo.id);
    const no = [await rest(kNo.rawKey, "GET", "/activities?take=100"), await rest(kNo.rawKey, "GET", `/deals/${dA}`)]; const ro = await rest(kRead, "GET", "/activities?take=100"); const ad = await rest(kAdmin, "GET", "/activities?take=100");
    chk("C7.2-S4.3", "คีย์ API ที่อ่านผู้ติดต่อไม่ได้ = ไม่มีเบอร์ · คีย์อ่านอย่างเดียว = ปิดเบอร์ · คีย์ผู้ดูแล = เบอร์จริง", no.every((r) => r.status === 200 && !r.text.includes(PHONE)) && no[1]!.data.contact.phone === null && of(ro, aA)?.contactPhone && !ro.text.includes(PHONE) && of(ad, aA)?.contactPhone === PHONE, { no: no.map(why), ro: of(ro, aA)?.contactPhone, ad: of(ad, aA)?.contactPhone });
    const flag = (sensitive: boolean) => P.memberField.updateMany({ where: { tenantId: T, systemId: SYS, objectKey: "contact", key: { in: ["phone", "email"] }, isSystem: true }, data: { sensitive } });
    if ((await flag(true)).count !== 2) throw new Error("fixture: ไม่พบฟิลด์ระบบ phone/email");
    const digits = PHONE.slice(3); const s = [await app("a", "GET", "/activities?take=100"), await app("a", "GET", "/activities/due?take=100"), await app("a", "GET", `/deals/${dA}`), await rest(kOp, "GET", "/activities?take=100"), await rest(kOp, "GET", `/deals/${dA}`)]; const o = [await app("owner", "GET", "/activities?take=100"), await app("mgr", "GET", `/deals/${dA}`)];
    await flag(false);
    chk("C7.2-S4.4", "ร้านตั้งเบอร์เป็นข้อมูลอ่อนไหว: พนักงานและคีย์ operate ไม่ได้เบอร์จริงจากช่องใหม่ (ได้แบบปิด) · เจ้าของ/ผู้จัดการยังได้", s.every((r) => r.status === 200 && !r.text.includes(digits)) && of(s[0]!, aA)?.contactPhone?.includes("x") && s[2]!.data.contact.phone?.includes("x") && o.every((r) => r.text.includes(PHONE)), s.map((r) => [r.status, r.text.includes(digits)]));
    const { runCrmTool } = (await import("@/lib/modules/crm/api/tools" as string)) as Any; const tctx = (n: string) => ({ tenantId: T, systemId: SYS, userId: uid[n], role: who[n]!.role, unitAccess: ["*"], permissions: who[n]!.permissions });
    const t = [await runCrmTool(tctx("a"), "crm_deal_360", { dealId: dA }), await runCrmTool(tctx("ro"), "crm_deal_360", { dealId: dA }), await runCrmTool(tctx("a"), "crm_set_lead_status", { contactId: cA, leadStatus: "QUALIFIED", expected: "NEW" })];
    chk("C7.2-S4.5", "เลขา/MCP: ธงเป็นของคนที่ถาม (ไม่ใช่ของผู้ช่วย) · เบอร์ปิดเสมอ · การ์ดตั้งสถานะบอกเงื่อนไข expected เป็นภาษาไทย", t[0].mode === "read" && t[0].result.viewerCan.move === true && t[0].result.viewerCan.reopen === false && t[1].result?.viewerCan?.move === false && !JSON.stringify(t).includes(digits) && t[2].mode === "propose" && /เปลี่ยนเฉพาะเมื่อสถานะยังเป็น "ใหม่"/.test(t[2].summary) && !/expected/.test(t[2].summary), t.map((x) => cut(x.result?.viewerCan ?? x.summary ?? x, 400)));
  }

  // ════════════════════════════ 13 กรองงานด้วยของที่มองไม่เห็น ════════════════════════════
  {
    const bad: Any[] = [];
    for (const base of ["/activities", "/activities/due"]) for (const [k, ids] of [["contactId", [cH, c2, cB]], ["dealId", [dH, d2, dB]]] as const) {
      const none = await app("a", "GET", `${base}?${k}=none${rand}`); if (none.status !== 404 || none.code !== "not_found") bad.push([base, k, why(none)]);
      for (const id of ids) { const r = await app("a", "GET", `${base}?${k}=${id}`); if (!same(why(r), why(none)) || leak(r)) bad.push([base, k, why(r)]); }
    }
    const ok = [await app("a", "GET", `/activities?dealId=${dA}`), await app("a", "GET", `/activities?contactId=${cA}`), await app("owner", "GET", `/activities?dealId=${dH}`)];
    chk("C7.2-S13.1", "กรองงานด้วยลูกค้า/ดีลของทีมอื่น ระบบอื่น ร้านอื่น = 404 ข้อความเดียวกับไม่มีจริง · ของที่เห็น = 200 มีงาน", bad.length === 0 && ok.every((r) => r.status === 200 && r.data.items.length > 0), { bad, ok: ok.map((r) => [r.status, r.data?.items?.length]) });
    const old = [await rest(kAdmin, "GET", `/activities?dealId=none${rand}`), await rest(kAdmin, "GET", `/activities?contactId=${cB}`)]; const svc = await acts.listActivities(cx(SYS, "a"), act("a"), { dealId: dH });
    chk("C7.2-S13.2", "คีย์ REST และบริการที่หน้าเว็บใช้ ยังตอบรายการว่างเหมือนเดิม", old.every((r) => r.status === 200 && same(r.data.items, [])) && same(svc, { items: [], nextCursor: null }), old.map(why));
  }


} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c2b")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 4000)); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) {
      // สมุดรายวัน/audit ของบัญชีลบได้เฉพาะทาง "ลบร้าน" (trigger ledger_guard) — เจาะจงร้านทดสอบทีละร้าน
      for (const id of TENANTS) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("C7.2-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C2b =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
