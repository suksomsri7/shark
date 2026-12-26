// QC — CRM ใบ C2a (โครงการ native + API/MCP) · คำสั่งที่จอ CRM ใช้ทุกวันเรียกผ่านประตูแอป (ชุด 1 = ดีล · ชุด 2 = เงิน งาน สาย ลูกค้า บริษัท)
// เกณฑ์: ledger/native-plan/crm/briefs/C2a.md (T1–T9) + CONTRACT 8.1
// รหัสข้อ: `C7.1-S<n>` = ข้อ T<n> ของใบงาน (รูปรหัสที่ C1.10-S0.2 บังคับกับทุก op ของ CRM)
//
// ผู้เรียก (route จริงทั้งหมด): `app` = /api/mobile/v1/crm ด้วย session แอป · `rest` = คีย์ API ที่ /api/v1/crm
// ทุกอย่างอยู่ในร้านชั่วคราว `qc-ncrm-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-c2a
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
const TAG = `qc-ncrm-${rand}`;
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
  const { appAccessProblems } = (await import("@/lib/api/app-access" as string)) as Any;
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
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `QC NCRM ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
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
  await mkPerson("out", "OWNER", {}, { tenantId: TB });
  const uid = Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v.id])) as Record<string, string>;
  const team = async (tenantId: string, name: string, members: string[]) => { const t = await P.team.create({ data: { tenantId, name: `${name} ${rand}` } }); for (const m of members) await P.teamMember.create({ data: { tenantId, teamId: t.id, userId: uid[m]! } }); return t.id as string; };
  const TA = await team(T, "ทีมก", ["a", "ax"]);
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
  const deal = (id: string) => P.crmDeal.findUnique({ where: { id } }) as Promise<Any>;

  // ════════ รายการคำขอมาตรฐานของ op ที่ชี้แถวหนึ่ง: [op, method, path ตาม id, body] ════════
  const D = { confirm: true, reason: "ทดสอบเหตุผล" };
  type Aim = { d: string; a: string; c: string; co: string; st: Record<string, string>; p: string };
  const AIM: [string, string, (x: Aim) => string, (x: Aim) => Any][] = [
    ["deals.get", "GET", (x) => `/deals/${x.d}`, () => undefined],
    ["deals.update", "PATCH", (x) => `/deals/${x.d}`, () => ({ title: `แก้ชื่อ ${rand}` })],
    ["deals.move", "PUT", (x) => `/deals/${x.d}/stage`, (x) => ({ stageId: x.st["เสนอ"] })],
    ["deals.reopen", "POST", (x) => `/deals/${x.d}/reopen`, () => ({ ...D })],
    ["deals.reassign", "PUT", (x) => `/deals/${x.d}/owner`, () => ({ ownerUserId: uid.ax })],
    ["deals.nextStep.set", "PUT", (x) => `/deals/${x.d}/next-step`, () => ({ nextStep: `โทรกลับ ${rand}` })],
    ["activities.complete", "POST", (x) => `/activities/${x.a}/complete`, () => ({})],
    ["activities.reschedule", "PUT", (x) => `/activities/${x.a}/schedule`, () => ({ dueAt: new Date(Date.now() + 86_400_000).toISOString() })],
    // ── ชุด 2 ──
    ["deals.lines.set", "PUT", (x) => `/deals/${x.d}/lines`, () => ({ lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 100_000 }] })],
    ["deals.quote", "POST", (x) => `/deals/${x.d}/quotation`, () => ({})],
    ["deals.invoice", "POST", (x) => `/deals/${x.d}/invoice`, () => ({})],
    ["deals.delete", "DELETE", (x) => `/deals/${x.d}`, () => ({ ...D })],
    ["deals.pipeline.set", "PUT", (x) => `/deals/${x.d}/pipeline`, (x) => ({ pipelineId: x.p })],
    ["activities.get", "GET", (x) => `/activities/${x.a}`, () => undefined],
    ["activities.update", "PATCH", (x) => `/activities/${x.a}`, () => ({ body: `เพิ่ม ${rand}` })],
    ["activities.delete", "DELETE", (x) => `/activities/${x.a}`, () => ({ ...D })],
    ["activities.taskCard.open", "POST", (x) => `/activities/${x.a}/task-card`, () => ({ boardId: board })],
    ["contacts.setLeadStatus", "PUT", (x) => `/contacts/${x.c}/lead-status`, () => ({ leadStatus: "CONTACTED" })],
    ["contacts.assign", "PUT", (x) => `/contacts/${x.c}/owner`, () => ({ userId: uid.ax })],
    ["contacts.setOptOut", "PUT", (x) => `/contacts/${x.c}/opt-out`, () => ({ optOut: true, source: "STAFF" })],
    ["contacts.setTrackingOptOut", "PUT", (x) => `/contacts/${x.c}/tracking-opt-out`, () => ({ optOut: true, source: "STAFF" })],
    ["contacts.consents.set", "PUT", (x) => `/contacts/${x.c}/consents`, () => ({ channel: "EMAIL", granted: true })],
    ["contacts.convert", "POST", (x) => `/contacts/${x.c}/convert`, () => ({ deal: { pipelineId: W.p, title: `แปลง ${rand}` } })],
    ["contacts.restore", "POST", (x) => `/contacts/${x.c}/restore`, () => ({ ...D })],
    ["companies.get", "GET", (x) => `/companies/${x.co}`, () => undefined],
    ["companies.update", "PATCH", (x) => `/companies/${x.co}`, () => ({ industry: `ดำน้ำ ${rand}` })],
    ["companies.setOwner", "PUT", (x) => `/companies/${x.co}/owner`, () => ({ userId: uid.ax })],
    ["companies.setParent", "PUT", (x) => `/companies/${x.co}/parent`, () => ({ parentCompanyId: null })],
    ["companies.contacts.add", "POST", (x) => `/companies/${x.co}/contacts`, () => ({ contactId: cA })],
    ["companies.contacts.remove", "DELETE", (x) => `/companies/${x.co}/contacts/${x.c}`, () => undefined],
    ["companies.archive", "POST", (x) => `/companies/${x.co}/archive`, () => ({ ...D })],
    ["companies.restore", "POST", (x) => `/companies/${x.co}/restore`, () => ({ ...D })],
  ];
  /** op ที่ไม่ชี้แถวเดียว: [op, method, path, body] */
  const FLAT: [string, string, string, Any][] = [
    ["deals.list", "GET", "/deals", undefined],
    ["deals.board", "GET", "/deals/board", undefined],
    ["deals.create", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: `เปิดดีล ${rand}` }],
    ["pipelines.list", "GET", "/pipelines", undefined],
    ["deals.lostReasons.list", "GET", "/deals/lost-reasons", undefined],
    ["deals.stageFields.list", "GET", "/deals/stage-fields", undefined],
    ["deals.owners.list", "GET", "/deals/owners", undefined],
    ["activities.list", "GET", "/activities", undefined],
    ["activities.due.list", "GET", "/activities/due", undefined],
    ["activities.log", "POST", "/activities", { type: "NOTE", title: `โน้ต ${rand}`, dealId: dA }],
    ["contacts.search", "GET", `/contacts/search?q=${encodeURIComponent(`ลูกค้าก ${rand}`)}`, undefined],
    // ── ชุด 2 ──
    ["deals.stale.list", "GET", "/deals/stale", undefined],
    ["search", "GET", `/search?q=${encodeURIComponent(rand)}`, undefined],
    ["contacts.brief", "GET", `/contacts/brief?ids=${cA}`, undefined],
    ["activities.calls.prompt", "GET", `/activities/calls/prompt?contactId=${cA}`, undefined],
    ["activities.calls.log", "POST", "/activities/calls", { contactId: cA, direction: "OUT", outcome: "รับสาย" }],
    ["companies.list", "GET", "/companies", undefined],
    ["companies.create", "POST", "/companies", { name: `บริษัทใหม่ ${rand}` }],
  ];
  const kindOf = (id: string) => CRM_OPS.find((o) => o.id === id)?.kind as string | undefined;
  const SET1 = [...AIM.map((x) => x[0]), ...FLAT.map((x) => x[0])].sort();
  const mine: Aim = { d: dA, a: aA, c: cA, co: coA, st: W.st, p: W.p };
  const fired = (id: string) => { const a = AIM.find((x) => x[0] === id); return a ? { method: a[1], path: a[2](mine), body: a[3](mine) } : (([, method, path, body]) => ({ method, path, body }))(FLAT.find((x) => x[0] === id)!); };

  // ════════════════════════════ T1 ปิดเป็นค่าเริ่มต้น ════════════════════════════
  {
    const probs = appAccessProblems(CRM_OPS, CRM_APP_ACCESS) as string[];
    chk("C7.1-S1.1", `ทุก op ของ CRM (${CRM_OPS.length}) มีแถวในตารางประตูแอป · ช่อง input ตรงตอนตัดสิน`, probs.length === 0, probs.slice(0, 6));
    const notOpen = SET1.filter((id) => !open[id]);
    chk("C7.1-S1.2", `op ของใบ C2a ทั้ง ${SET1.length} ตัวเปิดที่ประตูแอป`, notOpen.length === 0, notOpen);
    const shut = CRM_OPS.filter((o) => !open[o.id]);
    const s0 = await snap(); const none = await app("owner", "GET", `/zz-${rand}`); const bad: Any[] = [];
    for (const o of shut) { const r = await app("owner", o.method, o.path.replace(/\{[^}]+\}/g, dA), { ...D }); if (!same(why(r), why(none))) bad.push([o.id, why(r)]); }
    chk("C7.1-S1.3", `op ที่ปิด/ยังไม่ตัดสิน (${shut.length}) = 404 เหมือน path ที่ไม่มีจริง แม้เป็นเจ้าของร้าน · ข้อมูลไม่เปลี่ยน`, none.status === 404 && bad.length === 0 && same(s0, await snap()), bad);
  }

  // ════════════════════════════ T2 สิทธิ์เท่าเว็บ ════════════════════════════
  {
    // คีย์ของประตู = คีย์ที่ server action ของหลักฐานตรวจ (อ่านจากซอร์ส) · หลักฐานที่เป็นหน้าอ่าน = คีย์อ่านที่ประกาศไว้ตรงนี้
    const READ: Record<string, string> = { "deals.list": "crm.deal.read", "deals.board": "crm.deal.read", "deals.get": "crm.deal.read", "pipelines.list": "crm.deal.read", "deals.lostReasons.list": "crm.deal.read", "deals.stageFields.list": "crm.deal.read", "deals.owners.list": "crm.deal.read", "activities.list": "crm.activity.read", "activities.due.list": "crm.activity.read", "contacts.search": "crm.contact.read", "deals.stale.list": "crm.deal.read", "activities.get": "crm.activity.read", search: "crm.contact.read", "contacts.brief": "crm.contact.read", "companies.list": "crm.company.read", "companies.get": "crm.company.read" };
    const mism: Any[] = []; const keyOf: Record<string, string> = {};
    for (const id of SET1.filter((x) => open[x])) {
      const op = CRM_OPS.find((o) => o.id === id)!; const [, file, fn] = /^(\S+):\d+ (\S+)/.exec(open[id].web)!;
      const src = readFileSync(`src/${file}`, "utf8"); const at = src.indexOf(`function ${fn}`);
      const want = READ[id] ?? /(?:session\(systemId, |assertCanCrm\([^,]+, )"([^"]+)"/.exec(src.slice(at))?.[1];
      const got = (open[id].can ?? [op.action]) as string[]; keyOf[id] = got[0]!;
      if (!src.includes(fn!) || got.length !== 1 || got[0] !== want) mism.push([id, got, want]);
    }
    chk("C7.1-S2.1", "คีย์ที่ประตูตรวจ = คีย์ที่ปุ่มเว็บของงานเดียวกันตรวจ (อ่านจากซอร์ส)", Object.keys(keyOf).length === SET1.length && mism.length === 0, { mism, n: Object.keys(keyOf).length });
    const s0 = await snap(); const bad: Any[] = [];
    for (const id of SET1) { const f = fired(id); const r = await app("nocrm", f.method, f.path, f.body); if (r.status !== 403 || r.code !== "scope_missing") bad.push([id, why(r)]); }
    chk("C7.1-S2.2", "คนของร้านที่ไม่มีสิทธิ์ CRM = 403 ทุก op · ข้อมูลไม่เปลี่ยน", bad.length === 0 && same(s0, await snap()), bad);
    // มีทุกคีย์ CRM ยกเว้นคีย์ของ op นั้น = 403 (คีย์อ่าน 3 ตัวได้โดยนัยจากคีย์อื่น — กติกาเดียวกับเว็บ จึงข้าม)
    const m = await P.membership.findFirst({ where: { userId: uid.nocrm, tenantId: T } }); const bad2: Any[] = []; const skip: string[] = [];
    for (const id of SET1) {
      const k = keyOf[id] ?? "crm.none"; if (["crm.deal.read", "crm.activity.read", "crm.contact.read"].includes(k)) { skip.push(id); continue; }
      const { [k]: _k, ...rest0 } = ALLK; await P.membership.update({ where: { id: m.id }, data: { permissions: rest0 } });
      const f = fired(id); const r = await app("nocrm", f.method, f.path, f.body); if (r.status !== 403 || r.code !== "scope_missing") bad2.push([id, why(r)]);
    }
    await P.membership.update({ where: { id: m.id }, data: { permissions: perms("kanban.board.read") } });
    chk("C7.1-S2.3", `มีทุกคีย์ยกเว้นคีย์ของปุ่มนั้น = 403 (${SET1.length - skip.length} op ที่ไม่ได้สิทธิ์อ่านโดยนัย) · ข้อมูลไม่เปลี่ยน`, SET1.length - skip.length === 36 && bad2.length === 0 && same(s0, await snap()), { bad2, skip });
    // พนักงานค่าเริ่มต้น: ทำได้เท่าที่ปุ่มเว็บให้
    const ok: Any[] = [];
    for (const id of ["deals.list", "deals.board", "deals.get", "pipelines.list", "deals.lostReasons.list", "deals.stageFields.list", "deals.owners.list", "activities.list", "activities.due.list", "contacts.search", "deals.nextStep.set", "activities.log", "activities.reschedule", "deals.create", "deals.update"]) { const f = fired(id); const r = await app("a", f.method, f.path, f.body); if (r.status !== 200) ok.push([id, why(r)]); }
    chk("C7.1-S2.4", "พนักงานสิทธิ์ค่าเริ่มต้น: อ่าน/เปิดดีล/แก้ดีล/บันทึก/เลื่อนงาน ของทีมตัวเองได้ (200)", ok.length === 0, ok);
    const s1 = await snap();
    const no = {
      reassign: await app("a", "PUT", `/deals/${dA}/owner`, { ownerUserId: uid.ax }), reopen: await app("a", "POST", `/deals/${dA}/reopen`, { ...D }),
      cat: await app("a", "PATCH", `/deals/${dA}`, { title: "ห้ามติด", forecastCategory: "COMMIT" }), arch: await app("a", "GET", "/pipelines?includeArchived=true"),
      team: await app("owner", "PUT", `/deals/${dA}/owner`, { ownerUserId: uid.ax, teamId: TEAMB }), collab: await app("a", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: "ห้ามเกิด", collaboratorUserIds: [uid.b] }),
    };
    chk("C7.1-S2.5", "ที่ปุ่มเว็บไม่ให้: โอนดีล 403 · เปิดดีลใหม่ 403 · หมวดความมั่นใจ 403 (ชื่อที่ส่งมาพร้อมกันต้องไม่ถูกบันทึก) · สายงานที่เก็บแล้ว 403 · เลือกทีม/ผู้ร่วมดูแล (เว็บไม่มีช่อง) 422 · ข้อมูลไม่เปลี่ยน",
      no.reassign.status === 403 && no.reopen.status === 403 && no.cat.status === 403 && no.arch.status === 403 && no.team.status === 422 && no.collab.status === 422 && same(s1, await snap()), { r: Object.entries(no).map(([k, r]) => [k, why(r)]), d: diff(s1, await snap()) });
    await P.membership.updateMany({ where: { userId: uid.ax, tenantId: T }, data: { permissions: perms("crm.deal.create", "crm.contact.read") } });
    const ln = await app("ax", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: "ห้ามเกิด", lines: [{ name: "x", qty: 1, unitPriceSatang: 100 }] });
    await P.membership.updateMany({ where: { userId: uid.ax, tenantId: T }, data: { permissions: ALLK } });
    chk("C7.1-S2.6", "เปิดดีลพร้อมรายการสินค้าโดยไม่มีสิทธิ์รายการสินค้า = 403 ไม่มีดีลเกิด", ln.status === 403 && same(s1, await snap()), { ln: why(ln), d: diff(s1, await snap()) });
    const cat = await app("ax", "PATCH", `/deals/${dA}`, { forecastCategory: "COMMIT" });
    const archO = await app("owner", "GET", "/pipelines?includeArchived=true");
    chk("C7.1-S2.7", "ตัวเทียบ: คนที่มีคีย์พยากรณ์ตั้งหมวดได้ · เจ้าของเห็นสายงานที่เก็บแล้วได้", cat.status === 200 && (await deal(dA)).forecastCategory === "COMMIT" && archO.status === 200, [why(cat), why(archO)]);
  }

  // ════════════════════════════ T3 ขอบเขตแถว ════════════════════════════
  {
    const far: [string, Aim][] = [["ทีมอื่น", { d: dH, a: aH, c: cH, co: coH, st: W.st, p: W.p }], ["ระบบอีกใบ", { d: d2, a: a2, c: c2, co: co2, st: W2.st, p: W2.p }], ["ร้านอื่น", { d: dB, a: aB, c: cB, co: coB, st: WB.st, p: WB.p }]];
    const ghost: Aim = { d: `none${rand}`, a: `none${rand}`, c: `none${rand}`, co: `none${rand}`, st: W.st, p: W.p };
    const s0 = await snap(); const bad: Any[] = [];
    // ผู้จัดการไม่ถูกจำกัดทีม ⇒ ใช้กับ "ระบบอีกใบ/ร้านอื่น" · คนทีม ก ที่มีทุกคีย์ ⇒ ทุกกลุ่ม
    for (const [who0, list] of [["ax", far], ["mgr", far.slice(1)]] as const) for (const [id, method, path, body] of AIM) {
      if ((id === "deals.reopen" || id === "deals.pipeline.set") && who0 === "ax") continue; // พนักงานถูกปฏิเสธก่อนถึงแถว (403 เท่ากันทุก id) — ตรวจแยกข้างล่าง
      const none = await app(who0, method, path(ghost), body(ghost));
      for (const [g, x] of list) { const r = await app(who0, method, path(x), body(x)); if (r.status !== 404 || r.msg !== none.msg || leak(r)) bad.push([who0, id, g, why(r), why(none)]); }
    }
    const ro = [await app("ax", "POST", `/deals/${dH}/reopen`, { ...D }), await app("ax", "POST", `/deals/${ghost.d}/reopen`, { ...D })];
    chk("C7.1-S3.1", "ชี้ตรงด้วย id: ทีมอื่น · ระบบ CRM อีกใบ · ร้านอื่น = 404 ข้อความเดียวกับไม่มีจริง ทุก op · ข้อมูลไม่เปลี่ยน", bad.length === 0 && same(why(ro[0]!), why(ro[1]!)) && same(s0, await snap()), { bad, d: diff(s0, await snap()) });

    const bad2: Any[] = [];
    const lists = ["/deals", "/deals/board", `/deals/board?pipelineId=${W.p}`, `/deals?contactId=${cH}`, `/deals?companyId=${coH}`, `/deals?owner=${uid.b}`, `/deals?q=${encodeURIComponent(SECRET)}`, "/activities", "/activities?scope=team", "/activities/due", "/activities/due?scope=team", `/activities?dealId=${dH}`, `/activities?contactId=${cH}`, `/contacts/search?q=${encodeURIComponent(SECRET)}`, "/contacts/search?q=09", "/pipelines", "/deals/lost-reasons", "/deals/owners", "/deals/stage-fields", "/deals/stale", `/deals/stale?owner=${uid.b}`, `/search?q=${encodeURIComponent(SECRET)}`, `/contacts/brief?ids=${cH},${c2},${cB}`, "/companies", `/companies?q=${encodeURIComponent(SECRET)}`, `/companies?owner=${uid.b}`];
    for (const p of lists) { const r = await app("a", "GET", p); if (r.status !== 200 || leak(r) || [dH, aH, d2, a2, dB, aB, co2, coB, ...(/^\/(companies|search)/.test(p) ? [coH] : [])].some((x) => r.text.includes(x))) bad2.push([p, why(r), r.text.slice(Math.max(0, r.text.indexOf(SECRET) - 80), r.text.indexOf(SECRET) + 40)]); }
    const seen = [await app("a", "GET", "/deals"), await app("a", "GET", "/activities"), await app("owner", "GET", `/deals?q=${encodeURIComponent(SECRET)}`)];
    chk("C7.1-S3.2", `รายการ/กระดาน/ค้นหา/ตัวกรองด้วย id ที่มองไม่เห็น (${lists.length} คำขอ): ไม่มีของทีมอื่น ระบบอื่น ร้านอื่น`, bad2.length === 0 && seen[0]!.text.includes(dA) && seen[1]!.text.includes(aA) && seen[2]!.text.includes(dH), bad2);

    const s1 = await snap(); const bad3: Any[] = [];
    const body: [string, string, string, Any][] = [
      ...[cH, c2, cB].map((c): [string, string, string, Any] => ["deals.create ผู้ติดต่อ", "POST", "/deals", { pipelineId: W.p, contactId: c, title: "ห้ามเกิด" }]),
      ["deals.create บริษัท", "POST", "/deals", { pipelineId: W.p, contactId: cA, companyId: coH, title: "ห้ามเกิด" }],
      ...[W2.p, WB.p].map((p): [string, string, string, Any] => ["deals.create สายงาน", "POST", "/deals", { pipelineId: p, contactId: cA, title: "ห้ามเกิด" }]),
      ...[W2.st["เสนอ"], WB.st["เสนอ"]].map((s): [string, string, string, Any] => ["deals.move ขั้น", "PUT", `/deals/${dA}/stage`, { stageId: s }]),
      ...[W2.lr, WB.lr].map((l): [string, string, string, Any] => ["deals.move เหตุผล", "PUT", `/deals/${dA}/stage`, { stageId: W.st["แพ้"], lostReasonId: l }]),
      ...[{ dealId: dH }, { dealId: d2 }, { dealId: dB }, { contactId: cH }, { contactId: cB }, { companyId: coH }].map((t): [string, string, string, Any] => ["activities.log", "POST", "/activities", { type: "NOTE", title: "ห้ามเกิด", ...t }]),
    ];
    for (const [id, method, path, b] of body) { const r = await app("ax", method, path, b); if (r.status !== 404 || leak(r)) bad3.push([id, b, why(r)]); }
    // ชุด 2: ของที่ชี้ผ่านเนื้อ (บริษัทแม่ที่ใช้ไม่ได้ = 422 ตามบริการ)
    const also: [string, string, string, Any, number][] = [
      ["deals.pipeline.set", "PUT", `/deals/${dA}/pipeline`, { pipelineId: W2.p }, 404], ["contacts.convert บริษัท", "POST", `/contacts/${cA}/convert`, { company: { id: coH } }, 404], ["contacts.convert สายงาน", "POST", `/contacts/${cA}/convert`, { deal: { pipelineId: W2.p, title: "x" } }, 404],
      ["companies.contacts.add", "POST", `/companies/${coA}/contacts`, { contactId: cH }, 404], ["companies.contacts.add", "POST", `/companies/${coA}/contacts`, { contactId: c2 }, 404], ["companies.create", "POST", "/companies", { name: "ห้ามเกิด", parentCompanyId: coH }, 422], ["companies.setParent", "PUT", `/companies/${coA}/parent`, { parentCompanyId: coH }, 422],
      ["activities.calls.log", "POST", "/activities/calls", { contactId: cH, direction: "OUT", outcome: "รับสาย" }, 404], ["activities.calls.log", "POST", "/activities/calls", { dealId: dH, direction: "OUT", outcome: "รับสาย" }, 404], ["activities.calls.prompt", "GET", `/activities/calls/prompt?contactId=${cH}`, undefined, 404], ["activities.calls.prompt", "GET", `/activities/calls/prompt?contactId=${cA}&dealId=${dH}`, undefined, 404], ["activities.taskCard.open", "POST", `/activities/${aA}/task-card`, { boardId: `none${rand}` }, 404],
    ];
    for (const [id, method, path, b, st] of also) { const r = await app(id === "deals.pipeline.set" ? "mgr" : "ax", method, path, b); if (r.status !== st || leak(r)) bad3.push([id, b, why(r)]); }
    chk("C7.1-S3.3", `ชี้ผ่านเนื้อคำขอ (${body.length + also.length} ทาง) = 404/422 · ข้อมูลไม่เปลี่ยน`, bad3.length === 0 && same(s1, await snap()), { bad3, d: diff(s1, await snap()) });
    const h2 = await app("ax", "GET", `/deals/${dA}`, undefined, undefined, { "x-shark-system": SYS2 }); const hb = await app("ax", "GET", `/deals/${dB}`, undefined, undefined, { "x-shark-system": SYSB }); const h0 = await app("ax", "GET", `/deals/${dA}`, undefined, undefined, { "x-shark-system": "" });
    chk("C7.1-S3.4", "หัวระบบของ CRM อีกใบ + id ของใบนี้ = 404 · หัวระบบของร้านอื่น = 403 · ไม่ส่งหัวระบบ = 400", h2.status === 404 && hb.status === 403 && h0.status === 400, [h2, hb, h0].map(why));
    const mx = [await app("a", "GET", `/deals/${dMix}`), await app("a", "GET", "/deals"), await app("a", "GET", "/deals/board")];
    chk("C7.1-S3.5", "ดีลที่เห็นแต่ผู้ติดต่อ/บริษัทอยู่ทีมอื่น: ไม่มีชื่อผู้ติดต่อ/บริษัทนั้นในรายตัว รายการ กระดาน", mx.every((r) => r.status === 200 && r.text.includes(dMix) && !leak(r)) && mx[0]!.data.contact.name === "ผู้ติดต่อที่มองไม่เห็น" && mx[0]!.data.company === null, mx.map(why));
  }

  // ════════════════════════════ T4 ข้อมูลส่วนบุคคล ════════════════════════════
  {
    const ow = await app("a", "GET", "/deals/owners"); const ids = ((ow.data?.items ?? []) as Any[]).map((x) => x.id).sort();
    const want = ["owner", "mgr", "a", "ax", "b", "noname", "mail", "lead"].map((k) => uid[k]).sort();
    chk("C7.1-S4.1", "รายชื่อผู้ดูแลได้ = คนที่รับคำเชิญแล้วและใช้ CRM ได้เท่านั้น · มีแค่ id ชื่อ และธงว่าเป็นตัวเอง · ไม่มีอีเมล/เบอร์พนักงานแม้คนที่ไม่มีชื่อหรือตั้งชื่อเป็นอีเมล",
      ow.status === 200 && same(ids, want) && !/@/.test(ow.text) && (ow.data.items as Any[]).every((x) => same(Object.keys(x).sort(), ["id", "me", "name"]) && x.name) && (ow.data.items as Any[]).filter((x) => x.me).map((x) => x.id).join() === uid.a, { got: ow.data, n: want.length });
    await P.crmDeal.update({ where: { id: dA }, data: { ownerUserId: uid.noname, collaboratorUserIds: [uid.noname] } });
    const nn = [await app("a", "GET", "/deals"), await app("a", "GET", "/deals/board"), await app("a", "GET", `/deals/${dA}`)];
    await P.crmDeal.update({ where: { id: dA }, data: { ownerUserId: uid.a, collaboratorUserIds: [] } });
    chk("C7.1-S4.2", "ดีลที่ผู้ดูแลไม่มีชื่อ: ไม่ใช้อีเมลพนักงานแทนชื่อ (รายการ · กระดาน · รายตัว)", nn.every((r) => r.status === 200 && r.text.includes(dA) && !r.text.includes("@qc.invalid")), nn.map((r) => [why(r), r.text.match(/[^"]*@qc\.invalid/)?.[0]]));
    const s = await app("a", "GET", `/contacts/search?q=${encodeURIComponent(`ลูกค้าก ${rand}`)}`); const row = (s.data?.items ?? [])[0];
    chk("C7.1-S4.3", "ค้นลูกค้า: คนที่ดูเบอร์ได้เห็นเบอร์/อีเมลเหมือนหน้ารายชื่อ · ไม่มีรหัส LINE และรหัสตัวตนกลาง (เว็บไม่แสดง)", s.status === 200 && row?.id === cA && row.phone === PHONE && !/lineUserId|partyId/.test(s.text) && !s.text.includes(`U${rand}`), row);

    // ร้านตั้งเบอร์/อีเมลเป็นข้อมูลอ่อนไหว ⇒ พนักงานดูไม่ได้ (นโยบายปริยาย: เจ้าของ/ผู้จัดการ)
    const flag = (sensitive: boolean) => P.memberField.updateMany({ where: { tenantId: T, systemId: SYS, objectKey: "contact", key: { in: ["phone", "email"] }, isSystem: true }, data: { sensitive } });
    if ((await flag(true)).count !== 2) throw new Error("fixture: ไม่พบฟิลด์ระบบ phone/email ของผู้ติดต่อ");
    const digits = PHONE.slice(3); const mail = `mine-${rand}@qc.invalid`;
    const raw = (r: Res) => r.text.includes(digits) || r.text.includes(mail);
    const q = async (n0: string, term: string) => app(n0, "GET", `/contacts/search?q=${encodeURIComponent(term)}`);
    const [byName, byPhone, byTail, byMail, byMail2] = [await q("a", `ลูกค้าก ${rand}`), await q("a", PHONE), await q("a", PHONE.slice(-4)), await q("a", mail), await q("a", `mine-${rand}`)];
    const hits = (r: Res) => ((r.data?.items ?? []) as Any[]).some((x) => x.id === cA);
    chk("C7.1-S4.4", "เบอร์/อีเมลเป็นข้อมูลอ่อนไหว: ค้นด้วยชื่อได้แต่ค่าถูกปิด · ค้นด้วยเบอร์เต็ม/สี่ตัวท้าย/อีเมล ไม่เจอ (ยืนยันเบอร์ไม่ได้)", hits(byName) && !raw(byName) && [byPhone, byTail, byMail, byMail2].every((r) => r.status === 200 && !hits(r) && !raw(r)), { name: byName.data, h: [byPhone, byTail, byMail, byMail2].map(hits) });
    const oq = [await q("owner", PHONE.slice(-4)), await q("mgr", mail)];
    chk("C7.1-S4.5", "ตัวเทียบ: เจ้าของ/ผู้จัดการยังค้นด้วยเบอร์/อีเมลได้และเห็นค่าเต็ม", oq.every((r) => hits(r) && raw(r)), oq.map((r) => r.data));
    // เบอร์ที่โผล่ในข้อความ (ชื่อดีล · โน้ต · ชื่อลูกค้า) ของทุก op รวมคำตอบของคำสั่งเขียน
    await P.crmContact.update({ where: { id: cA }, data: { name: PHONE, firstName: PHONE } });
    const dP = (await app("owner", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: `โทร ${PHONE}`, ownerUserId: uid.a, nextStep: `ส่งที่ ${mail}` })).data?.dealId as string;
    const w: [string, Res][] = [
      ["deals.list", await app("a", "GET", "/deals")], ["deals.board", await app("a", "GET", "/deals/board")], ["deals.get", await app("a", "GET", `/deals/${dP}`)],
      ["deals.update", await app("a", "PATCH", `/deals/${dP}`, { tags: ["ก"] })], ["deals.move", await app("a", "PUT", `/deals/${dP}/stage`, { stageId: W.st["เสนอ"] })], ["deals.nextStep.set", await app("a", "PUT", `/deals/${dP}/next-step`, { nextStep: `ส่ง ${mail} หรือ ${PHONE}` })],
      ["deals.create", await app("a", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: `โทรหา ${PHONE}` })], ["activities.log", await app("a", "POST", "/activities", { type: "TASK", title: `โทร ${PHONE}`, body: mail, dealId: dP, dueAt: new Date(Date.now() - 86_400_000).toISOString() })],
    ];
    const aP = w.at(-1)![1].data?.activityId as string;
    w.push(["activities.list", await app("a", "GET", "/activities")], ["activities.due.list", await app("a", "GET", "/activities/due")], ["activities.reschedule", await app("a", "PUT", `/activities/${aP}/schedule`, { dueAt: new Date().toISOString() })], ["activities.complete", await app("a", "POST", `/activities/${aP}/complete`, {})]);
    // ชุด 2: ค้นทุกชนิด · รายชื่อ · ลูกค้ารายคน · บริษัท · บันทึกสาย
    await companies.addContact(cx(), act("owner"), coA, { contactId: cA });
    w.push(["contacts.get", await app("a", "GET", `/contacts/${cA}`)], ["contacts.list", await app("a", "GET", "/contacts")], ["contacts.setLeadStatus", await app("a", "PUT", `/contacts/${cA}/lead-status`, { leadStatus: "QUALIFIED" })], ["contacts.update", await app("a", "PATCH", `/contacts/${cA}`, { jobTitle: "ผู้จัดการ" })], ["contacts.brief", await app("a", "GET", `/contacts/brief?ids=${cA}`)],
      ["activities.calls.log", await app("a", "POST", "/activities/calls", { contactId: cA, direction: "OUT", outcome: "รับสาย", body: `กลับที่ ${PHONE}` })], ["activities.calls.prompt", await app("a", "GET", `/activities/calls/prompt?contactId=${cA}&dealId=${dP}`)], ["activities.get", await app("a", "GET", `/activities/${aP}`)], ["activities.update", await app("a", "PATCH", `/activities/${aP}`, { body: `เบอร์ ${PHONE}` })],
      ["companies.get", await app("a", "GET", `/companies/${coA}`)], ["search", await app("a", "GET", `/search?q=${encodeURIComponent("โทร")}`)], ["deals.lines.set", await app("a", "PUT", `/deals/${dP}/lines`, { lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 100 }] })]);
    const probe = [await app("a", "GET", `/search?q=${PHONE.slice(-4)}`), await app("a", "GET", `/search?q=${encodeURIComponent(mail)}`), await app("a", "GET", `/contacts?q=${PHONE.slice(-4)}`), await app("a", "GET", `/contacts?q=${encodeURIComponent(mail)}`)];
    await P.crmContact.update({ where: { id: cA }, data: { name: `ลูกค้าก ${rand}`, firstName: `ลูกค้าก ${rand}` } });
    const probe2 = [await app("a", "GET", `/search?q=${PHONE.slice(-4)}`), await app("a", "GET", `/contacts?q=${PHONE}`)]; const ctl = [await app("owner", "GET", `/search?q=${PHONE}`), await app("owner", "GET", `/contacts?q=${PHONE}`), await app("a", "GET", `/contacts?q=${encodeURIComponent(`ลูกค้าก ${rand}`)}`)];
    chk("C7.1-S4.8", "ค้นทุกชนิดและรายชื่อลูกค้าด้วยเบอร์/อีเมลที่ปิดไว้ ไม่เจอลูกค้าคนนั้น · ตัวเทียบ: เจ้าของค้นด้วยเบอร์เจอ พนักงานค้นด้วยชื่อเจอ", [probe[1]!, probe[3]!, ...probe2].every((r) => r.status === 200 && !r.text.includes(cA)) && probe.every((r) => !raw(r)) && ctl.every((r) => r.text.includes(cA)), [...probe, ...probe2, ...ctl].map((r) => [r.status, r.text.includes(cA)]));
    const bad = w.filter(([, r]) => r.status !== 200 || raw(r)).map(([k, r]) => [k, why(r), raw(r)]);
    const own2 = await app("owner", "GET", `/deals/${dP}`);
    chk("C7.1-S4.6", `เบอร์/อีเมลที่พนักงานดูไม่ได้ ไม่ออกในคำตอบของทุก op (${w.length}) รวมคำตอบของคำสั่งเขียน · เจ้าของยังเห็น`, bad.length === 0 && raw(own2), bad);
    // R1-G1: ผลที่ได้ต้องแยกไม่ออกระหว่างคำค้นที่ "ตรง" กับ "ไม่ตรง" เบอร์/อีเมล แม้ไล่ take=1 · nextCursor · จำนวนผล
    //   คน 3 คน (ใหม่ → เก่า): เป้าหมาย 2 คนที่เบอร์มี HIT · ตัวล่อเก่ากว่าที่ชื่อมีทั้ง HIT และ MISS (เดิม take=1 แล้วตัวล่อหาย = เบอร์ตรง)
    const known = PHONE.slice(3, 8); const titled = await app("a", "GET", `/deals?take=1&q=${known}`); console.log(`  ℹ️ [C7.1-S4.9] ชื่อดีลที่คนพิมพ์เบอร์ไว้ยังค้นเจอด้วยเลข (มติผู้คุม: จด ไม่แก้) — เจอ ${titled.data?.items?.length} ดีล`);
    const HIT = known.replace(/\d/g, (d) => String((Number(d) + 3) % 10)); // เลขที่ไม่อยู่ในชื่อดีลไหน — ข้อนี้พิสูจน์คอลัมน์เบอร์/อีเมลของลูกค้า/บริษัท
    const MISS = HIT.replace(/\d/g, (d) => String((Number(d) + 5) % 10)); const local = `zq${rand}`;
    const bait = await mkContact({}, `ล่อ ${HIT} กับ ${MISS} และ ${local}y ${local}n`, own);
    const t1 = await mkContact({}, `เป้าหนึ่ง`, { ...own, phone: `082${HIT}11`, email: `${local}y1@qc.invalid` }); const t2 = await mkContact({}, `เป้าสอง`, { ...own, phone: `083${HIT}22`, email: `${local}y2@qc.invalid` });
    const named = await mkContact({}, `คุณ082${HIT}99`, own);
    const coP = await mkCo({}, `บริษัทเบอร์ ${rand}`, { ownerUserId: uid.a, teamId: TA, phone: `02${HIT}77`, email: `${local}y3@qc.invalid` });
    const same1: Any[] = []; let pairs = 0;
    for (const [hit, miss] of [[HIT, MISS], [`${local}y`, `${local}n`]] as const) for (const path of ["/contacts?take=1", "/contacts?take=2", "/contacts?take=1&sort=name", "/contacts?take=1&sort=createdAt", "/contacts?", "/contacts/search?take=1", "/contacts/search?", "/search?take=1", "/search?", "/deals?take=1", "/deals/board?", "/companies?take=1"]) {
      const [h, m] = [await app("a", "GET", `${path}&q=${hit}`), await app("a", "GET", `${path}&q=${miss}`)]; pairs++;
      if (h.status !== 200 || !same([h.status, h.data], [m.status, m.data]) || [t1, t2, named, coP].some((x) => h.text.includes(x))) same1.push([path, hit === HIT ? "เบอร์" : "อีเมล", cut(h.data, 160), cut(m.data, 160)]);
    }
    const walk = await app("a", "GET", `/contacts?take=1&q=${HIT}`); const byNm = await app("a", "GET", `/contacts?q=${encodeURIComponent("เป้าหนึ่ง")}`); const byNm2 = await app("a", "GET", `/contacts/search?q=${encodeURIComponent("คุณ")}`);
    const seesAll = [await app("owner", "GET", `/contacts?q=${HIT}`), await app("owner", "GET", `/contacts/search?q=${local}y`), await rest(kAdmin, "GET", `/contacts?q=${HIT}`)];
    chk("C7.1-S4.9", `ดูเบอร์/อีเมลไม่ได้: คำค้นที่ตรงกับไม่ตรงได้คำตอบเหมือนกันทุกช่อง (${pairs} คู่ · take/nextCursor/เรียงลำดับ/จำนวน · ไม่รวมเบอร์ที่คนพิมพ์ในชื่อดีล) · ค้นด้วยชื่อยังเจอ · เจ้าของและคีย์ REST ค้นด้วยเบอร์ได้เหมือนเดิม`,
      same1.length === 0 && walk.data?.items?.[0]?.id === bait && walk.data.nextCursor === null && byNm.text.includes(t1) && byNm2.text.includes(named) && seesAll.every((r) => r.text.includes(t1) && r.text.includes(t2)), { same1, walk: walk.data, n: [byNm, byNm2, ...seesAll].map((r) => [r.status, r.data?.items?.length]) });
    await flag(false);
    await P.crmContact.update({ where: { id: cA }, data: { name: `ลูกค้าก ${rand}`, firstName: `ลูกค้าก ${rand}` } });
    await P.crmDeal.update({ where: { id: dA }, data: { pendingLines: { lines: [{ name: `ร่าง${rand}`, qty: 1, unitPriceSatang: 100 }], discountBp: 0 } } });
    await P.crmDealStageHistory.updateMany({ where: { dealId: dA }, data: { note: `โน้ตย้าย${rand}` } });
    const [g, gr] = [await app("a", "GET", `/deals/${dA}`), await rest(kAdmin, "GET", `/deals/${dA}`)];
    await P.crmDeal.update({ where: { id: dA }, data: { pendingLines: (await import("@prisma/client")).Prisma.DbNull } });
    chk("C7.1-S4.7", "ดีลรายตัวทางแอปไม่ส่งสิ่งที่หน้าเว็บไม่แสดง (รายการที่รออนุมัติ · โน้ตในประวัติขั้น) แต่ยังบอกว่ามีของรออนุมัติ · คีย์ REST ได้เหมือนเดิม", g.status === 200 && !g.text.includes(`ร่าง${rand}`) && !g.text.includes(`โน้ตย้าย${rand}`) && g.data.deal.hasPendingLines === true && gr.text.includes(`ร่าง${rand}`) && gr.text.includes(`โน้ตย้าย${rand}`), { g: why(g), gr: why(gr) });
  }

  // ════════════════════════════ T5 เงินบนกระดาน ════════════════════════════
  {
    const mineRows = (await P.crmDeal.findMany({ where: { systemId: SYS, OR: [{ ownerUserId: { in: [uid.a, uid.ax] } }, { teamId: TA }] } })) as Any[]; const allRows = (await P.crmDeal.findMany({ where: { systemId: SYS } })) as Any[];
    const sum = (rows: Any[]) => rows.reduce((x, d) => x + d.valueSatang, 0);
    const [b, bo] = [await app("a", "GET", "/deals/board"), await app("owner", "GET", "/deals/board")]; const tot = (r: Res) => (r.data?.columns ?? []).reduce((x: number, c: Any) => x + c.sumSatang, 0); const cnt = (r: Res) => (r.data?.columns ?? []).reduce((x: number, c: Any) => x + c.count, 0);
    chk("C7.1-S5.1", "ยอดรวม/จำนวนต่อคอลัมน์นับเฉพาะดีลที่คนเรียกเห็น (ดีลทีมอื่นไม่อยู่ในยอด) · เจ้าของได้ยอดทั้งร้าน", tot(b) === sum(mineRows) && cnt(b) === mineRows.length && tot(bo) === sum(allRows) && sum(allRows) - sum(mineRows) >= 7_777_700, { b: tot(b), mine: sum(mineRows), bo: tot(bo), all: sum(allRows) });
    const r = await app("a", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: `เงิน ${rand}`, valueSatang: 1, lines: [{ name: "คอร์ส", qty: 2, unitPriceSatang: 150_000 }] });
    chk("C7.1-S5.2", "เปิดดีลพร้อมรายการ: มูลค่าคิดที่เซิร์ฟเวอร์จากรายการ ค่ายอดที่ส่งมาไม่มีผล", r.status === 200 && r.data.deal.valueSatang === 300_000 && (await deal(r.data.dealId)).valueSatang === 300_000, why(r));
    const idem = `${TAG}-dup`; const b2 = { pipelineId: W.p, contactId: cA, title: `กดซ้ำ ${rand}` };
    const [i1, i2, i3] = [await app("a", "POST", "/deals", b2, idem), await app("a", "POST", "/deals", b2, idem), await app("a", "POST", "/deals", { ...b2, title: "ต่างเนื้อ" }, idem)]; const i0 = await app("a", "POST", "/deals", b2, null);
    chk("C7.1-S5.3", "รหัสกันกดซ้ำเดิม = ดีลใบเดิมใบเดียว · เนื้อต่าง = 409 · ไม่ส่งรหัส = 400", i1.status === 200 && same(i1.data, i2.data) && i3.status === 409 && i3.code === "idempotency_conflict" && i0.status === 400 && (await P.crmDeal.count({ where: { title: b2.title, tenantId: T } })) === 1, [i1, i2, i3, i0].map(why));
  }

  // ════════════════════════════ T6 ย้ายขั้น ════════════════════════════
  {
    const lr = await app("a", "GET", "/deals/lost-reasons"); const sf = await app("a", "GET", "/deals/stage-fields"); const items = (sf.data?.items ?? []) as Any[];
    const [dbReasons, pl] = [(await P.crmLostReason.findMany({ where: { systemId: SYS, active: true } })) as Any[], await app("a", "GET", "/pipelines")];
    chk("C7.1-S6.1", "จออ่านเหตุผลที่แพ้ได้ (เฉพาะที่ใช้อยู่) · ช่องที่ขั้นบังคับมีป้ายและบอกว่ากรอกในแผ่นได้ไหม · ขั้นใน pipelines.list บอกสิ่งที่บังคับ",
      lr.status === 200 && same((lr.data.items as Any[]).map((x) => x.id).sort(), dbReasons.map((x) => x.id).sort()) && (lr.data.items as Any[]).some((x) => x.id === W.lr) && !lr.text.includes(W.lrOff) && ["expectedCloseAt", "LINES", "QUOTATION", "ownerUserId"].every((k) => items.some((x) => x.key === k && x.label && typeof x.fillable === "boolean")) && items.find((x) => x.key === "expectedCloseAt")?.fillable === true && items.find((x) => x.key === "LINES")?.fillable === false && (pl.data?.items as Any[])?.find((x) => x.id === W.p)?.stages.some((s: Any) => s.requireLines && s.requireFields.includes("expectedCloseAt")), { lr: lr.data, sf: sf.data });
    const d1 = await mkDeal({}, W, `ย้าย ${rand}`, cA, own); const mv = (n0: string, body: Any, id = d1, idem?: string) => app(n0, "PUT", `/deals/${id}/stage`, body, idem);
    const s0 = await snap(); const [l0, l1] = [await mv("a", { stageId: W.st["แพ้"] }), await mv("a", { stageId: W.st["แพ้"], lostReasonId: W.lrOff })];
    chk("C7.1-S6.2", "ไปขั้นแพ้โดยไม่มีเหตุผล หรือเหตุผลที่เลิกใช้ = 422 · ดีลไม่ขยับ", l0.status === 422 && l1.status === 422 && same(s0, await snap()), [l0, l1].map(why));
    const key = `${TAG}-need`; const need = { stageId: W.st["ต้องครบ"] }; const q0 = await mv("a", need, d1, key);
    chk("C7.1-S6.3", "ขั้นที่บังคับข้อมูล = 409 stage_requirements พร้อมรายการช่องที่ขาด · ดีลไม่ขยับ", q0.status === 409 && q0.code === "stage_requirements" && /expectedCloseAt/.test(q0.hint ?? "") && /LINES/.test(q0.hint ?? "") && same(s0, await snap()), { ...why(q0), h: q0.hint });
    await P.crmDealLine.create({ data: { tenantId: T, dealId: d1, name: "คอร์ส", qty: 1, unitPriceSatang: 100_000, sortOrder: 0 } });
    const q1 = await mv("a", { ...need, requireFieldsValues: { expectedCloseAt: "2027-03-31" } }); const row1 = await deal(d1);
    await P.crmDeal.update({ where: { id: d1 }, data: { stageId: W.st["เริ่ม"] } }); const q2 = await mv("a", need, d1, key);
    chk("C7.1-S6.4", "กรอกช่องที่ขาดในคำขอเดียวแล้วย้ายได้ · รหัสกันกดซ้ำของครั้งที่ถูกปฏิเสธใช้ต่อได้หลังแก้เหตุ", q1.status === 200 && row1.stageId === W.st["ต้องครบ"] && row1.expectedCloseAt?.toISOString().startsWith("2027-03-31") && q2.status === 200, [why(q1), why(q2)]);
    const w1 = await mv("a", { stageId: W.st["ชนะ"] }); const won = await deal(d1); const s1 = await snap();
    const back = [await mv("a", { stageId: W.st["เริ่ม"] }), await mv("mgr", { stageId: W.st["เริ่ม"] }), await app("a", "POST", `/deals/${d1}/reopen`, { ...D }), await app("mgr", "POST", `/deals/${d1}/reopen`, { reason: "ทดสอบเหตุผล" }), await app("mgr", "POST", `/deals/${d1}/reopen`, { confirm: true, reason: "สั้น" }), await app("mgr", "POST", `/deals/${d1}/reopen`, { ...D, stageId: W.st["แพ้"] })];
    chk("C7.1-S6.5", "ออกจากชนะ: พนักงาน 403 · ผู้จัดการย้ายตรง 409 confirm_required · เปิดใหม่โดยพนักงาน 403 · ไม่ยืนยัน 409 · เหตุผลสั้น 422 · ไปขั้นปิด 422 · ข้อมูลไม่เปลี่ยน", w1.status === 200 && won.kind === "WON" && same(back.map((r) => r.status), [403, 409, 403, 409, 422, 422]) && back[1]!.code === "confirm_required" && same(s1, await snap()), back.map(why));
    const rk = `${TAG}-reopen`; const r1 = await app("mgr", "POST", `/deals/${d1}/reopen`, { ...D }, rk); const r2 = await app("mgr", "POST", `/deals/${d1}/reopen`, { ...D }, rk); const re = await deal(d1);
    chk("C7.1-S6.6", "ผู้จัดการเปิดดีลใหม่ได้เมื่อยืนยัน + เหตุผล · กดซ้ำนับครั้งเดียว · เหตุผลอยู่ในบันทึกตรวจสอบ", r1.status === 200 && r2.status === 200 && re.kind === "OPEN" && re.stageId === W.st["เริ่ม"] && re.reopenedCount === 1 && (await P.auditLog.count({ where: { tenantId: T, targetId: d1, action: "crm.api.deals.reopen", after: { path: ["reason"], equals: D.reason } } })) === 1, [why(r1), why(r2), re.kind, re.reopenedCount]);
    const lost = await mv("a", { stageId: W.st["แพ้"], lostReasonId: W.lr, lostNote: `ราคา ${rand}` }); const lg = await app("a", "GET", `/deals/${d1}`);
    chk("C7.1-S6.7", "ไปขั้นแพ้พร้อมเหตุผลได้ · ดีลรายตัวแสดงเหตุผล", lost.status === 200 && lg.data?.lostReason?.id === W.lr && lg.data.deal.lostNote === `ราคา ${rand}`, [why(lost), lg.data?.lostReason]);
  }

  // ════════════════════════════ T7 โอนผู้ดูแล ════════════════════════════
  {
    const d1 = await mkDeal({}, W, `โอน ${rand}`, cA, own); const s0 = await snap(); const bad: Any[] = [];
    for (const k of ["out", "invited", "nocrm"]) { const r = await app("mgr", "PUT", `/deals/${d1}/owner`, { ownerUserId: uid[k] }); if (r.status !== 422) bad.push(["reassign", k, why(r)]); const c = await app("mgr", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: "ห้ามเกิด", ownerUserId: uid[k] }); if (c.status !== 422) bad.push(["create", k, why(c)]); }
    const gone = await P.membership.findFirst({ where: { userId: uid.noname, tenantId: T } }); await P.membership.delete({ where: { id: gone.id } });
    const g = await app("mgr", "PUT", `/deals/${d1}/owner`, { ownerUserId: uid.noname }); const { id: _i, ...again } = gone; await P.membership.create({ data: { ...again } });
    chk("C7.1-S7.1", "ผู้รับที่ใช้ไม่ได้ (คนร้านอื่น · คำเชิญยังไม่รับ · ไม่มีสิทธิ์ CRM · ถูกถอนจากร้าน) = 422 ทั้งโอนและเปิดดีล · ข้อมูลไม่เปลี่ยน", bad.length === 0 && g.status === 422 && same(s0, await snap()), { bad, g: why(g) });
    const key = `${TAG}-give`; const r1 = await app("ax", "PUT", `/deals/${d1}/owner`, { ownerUserId: uid.b }, key); const row = await deal(d1); const r2 = await app("ax", "PUT", `/deals/${d1}/owner`, { ownerUserId: uid.b }, key);
    chk("C7.1-S7.2", "โอนข้ามทีมแล้วตัวเองมองไม่เห็นดีล: ส่งซ้ำด้วยรหัสเดิมได้คำตอบเดิม ไม่ใช่ 404", r1.status === 200 && row.ownerUserId === uid.b && same(r1.data, r2.data) && (await app("ax", "GET", `/deals/${d1}`)).status === 404, [why(r1), why(r2)]);
    const r3 = await app("mgr", "PUT", `/deals/${d1}/owner`, { ownerUserId: null });
    chk("C7.1-S7.3", "เอาผู้ดูแลออกได้ (เท่าตัวเลือกว่างของเว็บ)", r3.status === 200 && (await deal(d1)).ownerUserId === null, why(r3));
  }

  // ════════════════════════════ งาน/กิจกรรม (ผลจริง) ════════════════════════════
  {
    const lg = await app("a", "POST", "/activities", { type: "CALL", title: `โทรแล้ว ${rand}`, direction: "OUT", dealId: dA, startAt: new Date().toISOString(), nextTask: { title: `ตาม ${rand}`, dueAt: new Date(Date.now() + 86_400_000).toISOString() } });
    const nt = lg.data?.nextTaskId as string; const du = await app("a", "GET", "/activities/due?status=pending&scope=mine"); const at = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const rs = await app("a", "PUT", `/activities/${nt}/schedule`, { dueAt: at }); const cp = await app("a", "POST", `/activities/${nt}/complete`, {}); const row = await P.crmActivity.findUnique({ where: { id: nt } });
    chk("C7.1-S8.1", "บันทึกกิจกรรมพร้อมงานถัดไป → อยู่ในงานค้าง → เลื่อน → เสร็จ (ผลในฐานตรง)", lg.status === 200 && du.text.includes(nt) && rs.status === 200 && row.dueAt.toISOString() === at && cp.status === 200 && row.doneAt && row.completedById === uid.a, [lg, du, rs, cp].map(why));
  }

  // ════════════════════════════ ชุด 2 · เงินของดีล ════════════════════════════
  {
    const ACC = (await createSystem(T, "ACCOUNT", `บัญชี ${rand}`)).id as string;
    await P.accountSettings.upsert({ where: { systemId: ACC }, create: { tenantId: T, systemId: ACC, orgName: TAG, vatRegistered: true, vatRateBp: 700 }, update: { vatRegistered: true, vatRateBp: 700 } });
    await P.accountSystemLink.deleteMany({ where: { tenantId: T, linkedKind: "CRM", linkedId: SYS } }); await P.accountSystemLink.create({ data: { tenantId: T, systemId: ACC, linkedKind: "CRM", linkedId: SYS } });
    const d1 = await mkDeal({}, W, `เงิน ${rand}`, cA, own); const L = [{ name: "คอร์ส", qty: 2, unitPriceSatang: 150_000, discountBp: 1000 }, { name: "ค่าเรือ", qty: 1, unitPriceSatang: 80_000 }];
    const s0 = await snap(); const cheat = [await app("a", "PUT", `/deals/${d1}/lines`, { lines: L, valueSatang: 1 }), await app("a", "PUT", `/deals/${d1}/lines`, { lines: [{ ...L[0], amountSatang: 1 }] }), await app("a", "POST", `/deals/${d1}/quotation`, { grandTotal: 1 }), await app("ax", "POST", `/deals/${d1}/invoice`, { valueSatang: 1 })];
    chk("C7.1-S5.4", "ส่งยอดรวม/ยอดบรรทัด/ยอดเอกสารมาเอง = 422 ทุกคำสั่งเงิน · ข้อมูลไม่เปลี่ยน", cheat.every((r) => r.status === 422) && same(s0, await snap()), cheat.map(why));
    const ls = await app("a", "PUT", `/deals/${d1}/lines`, { lines: L, discountBp: 500 }); const want = Math.round((270_000 + 80_000) * 0.95); const row = await deal(d1); const g = await app("a", "GET", `/deals/${d1}`);
    chk("C7.1-S5.5", "รายการสินค้า: มูลค่าดีลคิดที่เซิร์ฟเวอร์จาก จำนวน × ราคา − ส่วนลดบรรทัด − ส่วนลดท้าย · ดีลรายตัวตรงกัน", ls.status === 200 && row.valueSatang === want && ls.data.deal.valueSatang === want && g.data.subtotalSatang === 350_000 && g.data.discountSatang === 350_000 - want, { v: row.valueSatang, want, sub: g.data?.subtotalSatang });
    const [q1, q2, q3] = [await app("a", "POST", `/deals/${d1}/quotation`, { validDays: 30 }, `${TAG}-q`), await app("a", "POST", `/deals/${d1}/quotation`, { validDays: 30 }, `${TAG}-q`), await app("a", "POST", `/deals/${d1}/quotation`, {})];
    const docs = (await P.accountDocument.findMany({ where: { tenantId: T, docType: "QUOTATION", refId: d1 } })) as Any[];
    chk("C7.1-S5.6", "ออกใบเสนอราคา: พนักงานทำได้เท่าปุ่มเว็บ · รหัสเดิมและกดใหม่ = ใบเดิมใบเดียว · ยอดในใบ = มูลค่าดีล (+VAT ตามสมุด)", q1.status === 200 && q1.data.created === true && same(q1.data, q2.data) && q3.status === 200 && q3.data.documentId === q1.data.documentId && docs.length === 1 && [want, Math.round(want * 1.07)].includes(Number(docs[0].grandTotal)), { r: [q1, q2, q3].map(why), t: docs.map((d) => Number(d.grandTotal)), want });
    const s1 = await snap(); const no = [await app("a", "POST", `/deals/${d1}/invoice`, {}), await app("ax", "POST", `/deals/${d1}/invoice`, {})]; const s1b = await snap(); const inv0 = await P.accountDocument.count({ where: { tenantId: T, docType: "INVOICE" } });
    const [i1, i2, i3] = [await app("owner", "POST", `/deals/${d1}/invoice`, {}, `${TAG}-i`), await app("owner", "POST", `/deals/${d1}/invoice`, {}, `${TAG}-i`), await app("owner", "POST", `/deals/${d1}/invoice`, {})]; const inv = await P.accountDocument.count({ where: { tenantId: T, docType: "INVOICE" } });
    chk("C7.1-S5.7", "ออกใบแจ้งหนี้: ไม่มีสิทธิ์สร้างเอกสารบัญชี = 403 ไม่มีเอกสารเกิด · เจ้าของออกได้ กดซ้ำได้ใบเดิมใบเดียว", no.every((r) => r.status === 403) && same(s1, s1b) && inv0 === 0 && i1.status === 200 && i1.data.created === true && same(i1.data, i2.data) && i3.data?.documentId === i1.data.documentId && inv === 1, { no: no.map(why), i: [i1, i2, i3].map(why), inv, inv0, d: diff(s1, s1b) });
    // R1: ยิงพร้อมกัน — รหัสเดิมได้ดีล/ใบเสนอราคาเดียว · ใบแจ้งหนี้คนละรหัสได้ใบเดียวต่อดีล
    const dq = await mkDeal({}, W, `พร้อมกัน ${rand}`, cA, own); await app("a", "PUT", `/deals/${dq}/lines`, { lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 100_000 }] });
    const five = [0, 1, 2, 3, 4]; const cb = { pipelineId: W.p, contactId: cA, title: `พร้อมกันห้า ${rand}` };
    const pc = await Promise.all(five.map(() => app("a", "POST", "/deals", cb, `${TAG}-par`))); const pq = await Promise.all(five.map(() => app("a", "POST", `/deals/${dq}/quotation`, {}, `${TAG}-parq`))); const pi = await Promise.all(five.map(() => app("owner", "POST", `/deals/${dq}/invoice`, {})));
    const nd = await P.crmDeal.count({ where: { tenantId: T, title: cb.title } }); const docsOf = (rs: Res[]) => new Set(rs.filter((r) => r.status === 200).map((r) => r.data.documentId)).size; const qn = await P.accountDocument.count({ where: { tenantId: T, docType: "QUOTATION", refId: dq } }); const in2 = await P.accountDocument.count({ where: { tenantId: T, docType: "INVOICE" } });
    chk("C7.1-S5.9", "ยิงพร้อมกัน 5 คำขอ: เปิดดีลรหัสเดิม = ดีลเดียว · ใบเสนอราคารหัสเดิม = ใบเดียว · ใบแจ้งหนี้คนละรหัส = ใบเดียวต่อดีล", nd === 1 && docsOf(pq) === 1 && qn === 1 && docsOf(pi) === 1 && in2 === inv + 1, { nd, qn, in2, s: [pc, pq, pi].map((x) => x.map((r) => [r.status, r.code])) });
    const dq2 = await mkDeal({}, W, `ใบซ้ำ ${rand}`, cA, own); await Promise.all(five.map(() => app("a", "POST", `/deals/${dq2}/quotation`, {})));
    console.log(`  ℹ️ [C7.1-S5.9] บั๊กของบริการเดิม (จดไว้ ไม่ใช่ข้อผ่าน): ใบเสนอราคา 5 คำขอพร้อมกันคนละรหัส = ${await P.accountDocument.count({ where: { tenantId: T, docType: "QUOTATION", refId: dq2 } })} ใบ (ควรเป็น 1)`);
    // R2-N1: ใบแจ้งหนี้ออกก่อนใบเสนอราคา ⇒ บริการเดิมลบร่างใบเสนอราคาแล้วคืนรหัสใบแจ้งหนี้ — ประตูแอปต้องปฏิเสธก่อนเขียน
    const NO_QUOTE = "ดีลนี้ออกใบแจ้งหนี้แล้ว ออกใบเสนอราคาเพิ่มไม่ได้"; const issued = (id: string) => P.outboxEvent.count({ where: { tenantId: T, idempotencyKey: { startsWith: `crm.deal.quotation.issued#${id}#` } } }) as Promise<number>; const docsFor = (id: string) => P.accountDocument.findMany({ where: { tenantId: T, refId: id }, select: { id: true, docType: true }, orderBy: { id: "asc" } }) as Promise<Any[]>;
    const di = await mkDeal({}, W, `ใบแจ้งหนี้ก่อน ${rand}`, cA, own); const bi = await app("owner", "POST", `/deals/${di}/invoice`, {}); const inA = bi.data?.documentId as string; const s4 = await calm(); const cnt4 = await P.accountDocument.count({ where: { tenantId: T } });
    const nq = [await app("a", "POST", `/deals/${di}/quotation`, { validDays: 30 }, `${TAG}-inv1st`), await app("owner", "POST", `/deals/${di}/quotation`, {})]; const s4b = await snap(); const rdi = await deal(di); const ddi = await docsFor(di);
    chk("C7.1-S5.11", "ออกใบแจ้งหนี้ก่อน แล้วออกใบเสนอราคา = 422 พร้อมข้อความไทย · ไม่มีเอกสารใหม่ · ใบเสนอราคาของดีลยังว่าง · ไม่มีเหตุการณ์ออกใบเสนอราคา · ไม่มีแถวไหนเปลี่ยน", bi.status === 200 && nq.every((r) => r.status === 422 && r.code === "validation" && r.msg === NO_QUOTE) && same(s4, s4b) && cnt4 === (await P.accountDocument.count({ where: { tenantId: T } })) && rdi.quotationDocId === null && rdi.invoiceDocId === inA && same(ddi, [{ id: inA, docType: "INVOICE" }]) && (await issued(di)) === 0, { bi: why(bi), nq: nq.map(why), q: nq.map((r) => r.data), d: diff(s4, s4b), ddi, qd: rdi.quotationDocId, ev: await issued(di) });
    // ดีลที่ปุ่มเว็บทำพังไปแล้ว (ช่องใบเสนอราคาชี้ใบแจ้งหนี้) = ยังไม่มีใบเสนอราคาจริง ⇒ ปฏิเสธเหมือนกัน · ยกเลิกใบแจ้งหนี้แล้ว = ออกได้ด้วยรหัสใหม่ (422 ถูกจำกับรหัสเดิม 24 ชม. ตามสัญญากันซ้ำ)
    await P.crmDeal.update({ where: { id: di }, data: { quotationDocId: inA } }); const bent = await app("a", "POST", `/deals/${di}/quotation`, {}); const kept = (await deal(di)).quotationDocId === inA && (await docsFor(di)).length === 1;
    await P.crmDeal.update({ where: { id: di }, data: { quotationDocId: null } }); await P.accountDocument.update({ where: { id: inA }, data: { status: "CANCELLED" } }); const replay = await app("a", "POST", `/deals/${di}/quotation`, { validDays: 30 }, `${TAG}-inv1st`); const again = await app("a", "POST", `/deals/${di}/quotation`, { validDays: 30 }); const fresh = (await docsFor(di)).find((d) => d.id === again.data?.documentId);
    const dhi = await mkDeal({}, W, `ดีลซ่อน${SECRET}`, cH, hid); const hi = await app("owner", "POST", `/deals/${dhi}/invoice`, {}); const unseen = await app("a", "POST", `/deals/${dhi}/quotation`, {}); const none = await app("a", "POST", `/deals/ไม่มีดีลนี้/quotation`, {});
    chk("C7.1-S5.12", "ช่องใบเสนอราคาชี้ใบแจ้งหนี้อยู่ = 422 ไม่เขียนเพิ่ม · ใบแจ้งหนี้ถูกยกเลิกแล้ว = ออกใบเสนอราคาได้ · ดีลที่มองไม่เห็นแม้มีใบแจ้งหนี้ = 404 เหมือนดีลที่ไม่มีจริง", bent.status === 422 && bent.msg === NO_QUOTE && kept && replay.status === 422 && replay.msg === NO_QUOTE && again.status === 200 && again.data.created === true && fresh?.docType === "QUOTATION" && (await deal(di)).quotationDocId === fresh.id && hi.status === 200 && unseen.status === 404 && !leak(unseen) && same([unseen.code, unseen.msg], [none.code, none.msg]), { r: [bent, replay, again, hi, unseen, none].map(why), kept, fresh });
    // ลำดับปกติ (d1: เสนอราคา → แจ้งหนี้): กดใหม่ได้ใบเดิม · รหัสเดิมได้คำตอบเดิม · เหตุการณ์เดียว
    const [n1q, n2q] = [await app("a", "POST", `/deals/${d1}/quotation`, {}), await app("a", "POST", `/deals/${d1}/quotation`, { validDays: 30 }, `${TAG}-q`)];
    chk("C7.1-S5.13", "ลำดับปกติ (เสนอราคาก่อน แล้วแจ้งหนี้): ออกใบเสนอราคาอีกครั้งยังได้ใบเดิม · รหัสเดิมได้คำตอบเดิม · เหตุการณ์ออกใบเสนอราคามีครั้งเดียว", n1q.status === 200 && n1q.data.documentId === q1.data.documentId && n1q.data.created === false && same(n2q.data, q1.data) && (await deal(d1)).quotationDocId === q1.data.documentId && (await issued(d1)) === 1, { r: [n1q, n2q].map(why), ev: await issued(d1) });
    // R1-L2: ส่วนลดเกินเพดาน (พนักงาน 10%) — เปิดดีลพร้อมรายการ = ปฏิเสธ · ตั้งรายการ = 409 หลังยื่นคำขอ
    const { createPolicy } = (await import("@/lib/modules/approval/service" as string)) as Any; for (const e of ["crm.discount", "crm.reassign"]) await createPolicy({ tenantId: T }, { name: `${e} ${rand}`, entityType: e, steps: [{ order: 1, approverRole: "OWNER" }] });
    const dd = await mkDeal({}, W, `ลดเกิน ${rand}`, cA, own); const over = { lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 200_000, discountBp: 3000 }] }; const reqs = (type: string, id: string) => P.approvalRequest.count({ where: { tenantId: T, entityType: type, entityId: { startsWith: `${id}:` } } }) as Promise<number>;
    const s3 = await snap(); const oc = await app("a", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: "ห้ามเกิด", ...over }); const oc2 = await app("ax", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: "ห้ามเกิด", ...over }); const same3 = same(s3, await snap());
    const [o1, o2] = [await app("a", "PUT", `/deals/${dd}/lines`, over, `${TAG}-disc`), await app("a", "PUT", `/deals/${dd}/lines`, over, `${TAG}-disc`)]; const r1n = await reqs("crm.discount", dd); const rd = await deal(dd);
    chk("C7.1-S5.10", "ส่วนลดเกินเพดาน: เปิดดีลพร้อมรายการ = 422 ไม่มีดีลเกิด · ตั้งรายการ = 409 approval_required พร้อมรหัสคำขอ · มูลค่า/รายการเดิมไม่ขยับ · กดซ้ำรหัสเดิม = คำขอเดียว", oc.status === 422 && oc2.status === 422 && same3 && o1.status === 409 && o1.code === "approval_required" && /approvalRequestId=/.test(o1.hint ?? "") && same([o2.status, o2.code, o2.hint], [o1.status, o1.code, o1.hint]) && r1n === 1 && rd.valueSatang === 100_000 && rd.pendingLines !== null && (await P.crmDealLine.count({ where: { dealId: dd } })) === 0, { r: [oc, oc2, o1, o2].map(why), h: o1.hint, r1n, v: rd.valueSatang, same3 });
    const o3 = await app("a", "PUT", `/deals/${dd}/lines`, over); console.log(`  ℹ️ [C7.1-S5.10] รหัสใหม่ เนื้อเดิม: ${o3.status} ${o3.code} · คำขออนุมัติรวม ${await reqs("crm.discount", dd)} ใบ (พฤติกรรมของบริการเดิม = ปุ่มเว็บ)`);
    await P.membership.updateMany({ where: { userId: uid.ax, tenantId: T }, data: { permissions: { ...ALLK, "crm._maxReassignPerDay": 0 } } });
    const dr = await mkDeal({}, W, `โอนเกิน ${rand}`, cA, own); const [g1, g2] = [await app("ax", "PUT", `/deals/${dr}/owner`, { ownerUserId: uid.b }, `${TAG}-cap`), await app("ax", "PUT", `/deals/${dr}/owner`, { ownerUserId: uid.b }, `${TAG}-cap`)]; const r2n = await reqs("crm.reassign", dr); const rr = await deal(dr);
    chk("C7.1-S7.4", "โอนข้ามทีมเกินเพดานต่อวัน = 409 approval_required · ดีลไม่ขยับ · กดซ้ำรหัสเดิม = คำขอเดียว", g1.status === 409 && g1.code === "approval_required" && same([g2.status, g2.code, g2.hint], [g1.status, g1.code, g1.hint]) && r2n === 1 && rr.ownerUserId === uid.a && rr.teamId === TA, { r: [g1, g2].map(why), r2n });
    const g3 = await app("ax", "PUT", `/deals/${dr}/owner`, { ownerUserId: uid.b }); console.log(`  ℹ️ [C7.1-S7.4] รหัสใหม่ เนื้อเดิม: ${g3.status} ${g3.code} · คำขออนุมัติรวม ${await reqs("crm.reassign", dr)} ใบ`);
    await P.membership.updateMany({ where: { userId: uid.ax, tenantId: T }, data: { permissions: ALLK } });
    const d2x = await mkDeal({}, W, `ลบ ${rand}`, cA, own); const s2 = await snap();
    const bad = [await app("a", "DELETE", `/deals/${d2x}`, { ...D }), await app("mgr", "DELETE", `/deals/${d2x}`, { reason: "ทดสอบเหตุผล" }), await app("mgr", "DELETE", `/deals/${d1}`, { ...D })]; const same2 = same(s2, await snap());
    const ok = await app("mgr", "DELETE", `/deals/${d2x}`, { ...D });
    chk("C7.1-S5.8", "ลบดีล: พนักงาน 403 · ไม่ยืนยัน 409 · มีเอกสารบัญชีผูกอยู่ 409 · ผู้จัดการยืนยันแล้วลบได้", same(bad.map((r) => r.status), [403, 409, 409]) && same2 && ok.status === 200 && (await deal(d2x)) === null, [...bad, ok].map(why));
  }

  // ════════════════════════════ ชุด 2 · งาน · บันทึกสาย · สายงาน ════════════════════════════
  {
    const pr = await app("a", "GET", `/activities/calls/prompt?contactId=${cA}&dealId=${dA}`);
    chk("C7.1-S10.1", "แผ่นบันทึกสาย: ชื่อลูกค้า ชื่อดีล ผลสายของร้าน ทิศทาง · ไม่มีเบอร์", pr.status === 200 && pr.data.contact.id === cA && pr.data.deal.id === dA && pr.data.outcomes.includes("รับสาย") && same(pr.data.directions, ["OUT", "IN"]) && !pr.text.includes(PHONE), pr.data);
    const key = `${TAG}-call`; const b = { contactId: cA, dealId: dA, direction: "OUT", outcome: "รับสาย", durationSec: 120, body: `คุยแล้ว ${rand}`, nextTask: { title: `ส่งราคา ${rand}`, dueAt: new Date(Date.now() + 86_400_000).toISOString() } };
    const n0 = await P.crmActivity.count({ where: { systemId: SYS } }); const [c1, c2x] = [await app("a", "POST", "/activities/calls", b, key), await app("a", "POST", "/activities/calls", b, key)]; const n1 = await P.crmActivity.count({ where: { systemId: SYS } }); const row = await P.crmActivity.findUnique({ where: { id: c1.data?.activityId ?? "x" } });
    const bad = [await app("a", "POST", "/activities/calls", { ...b, outcome: "ไม่มีในรายการ" }), await app("a", "POST", "/activities/calls", { ...b, recording: "x" }), await app("a", "POST", "/activities/calls", { ...b, contactId: null, dealId: null })];
    chk("C7.1-S10.2", "บันทึกสาย: กดซ้ำ = แถวเดียว + งานถัดไปหนึ่งงาน · เวลาเริ่ม = ตอนวางสาย − ความยาว · ผลสายนอกรายการ/ไฟล์เสียง/ไม่ระบุว่าใคร = 422", c1.status === 200 && same(c1.data, c2x.data) && n1 - n0 === 2 && row?.type === "CALL" && row.dealId === dA && row.doneAt && Math.abs(Date.now() - 120_000 - row.startAt.getTime()) < 60_000 && bad.every((r) => r.status === 422), { c: [c1, c2x, ...bad].map(why), n: n1 - n0 });
    await P.apiIdempotency.deleteMany({ where: { tenantId: T, idemKey: key } }); const again = await app("a", "POST", "/activities/calls", b, key);
    chk("C7.1-S10.4", "รหัสเดิมหลังแถวกันซ้ำหมดอายุ ยังไม่เกิดสายที่สอง", again.status === 200 && again.data.activityId === c1.data?.activityId && (await P.crmActivity.count({ where: { systemId: SYS } })) === n1, why(again));
    const p2 = await pipes.createPipeline(cx(), act("owner"), { name: `สายสอง ${rand}`, stages: [{ name: "รับเรื่อง" }] }); const d1 = await mkDeal({}, W, `ข้ามสาย ${rand}`, cA, own);
    const [st, mg] = [await app("ax", "PUT", `/deals/${d1}/pipeline`, { pipelineId: p2.id }), await app("mgr", "PUT", `/deals/${d1}/pipeline`, { pipelineId: p2.id })];
    chk("C7.1-S10.3", "ย้ายดีลไปสายงานอื่น: พนักงาน 403 (เท่าเว็บ) · ผู้จัดการได้ ไปขั้นเปิดแรก", st.status === 403 && mg.status === 200 && (await deal(d1)).stageId === p2.stages[0].id, [st, mg].map(why));
    const note = (await app("a", "POST", "/activities", { type: "NOTE", title: `โน้ต ${rand}`, dealId: dA })).data.activityId as string; const pin = await app("a", "PATCH", `/activities/${note}`, { pinned: true }); const pinned = (await P.crmActivity.findUnique({ where: { id: note } })).pinned; const un = await app("a", "PATCH", `/activities/${note}`, { pinned: false });
    const other = await app("mgr", "PATCH", `/activities/${aA}`, { body: "ผู้จัดการแก้ได้" }); const card = await app("owner", "POST", `/activities/${aA}/task-card`, { boardId: board }); const col = await app("owner", "POST", `/activities/${aA}/task-card`, { boardId: board, columnId: "x" });
    const dl = [await app("a", "DELETE", `/activities/${note}`, { reason: "ทดสอบเหตุผล" }), await app("a", "DELETE", `/activities/${note}`, { ...D })];
    chk("C7.1-S10.5", "ปักหมุด/เลิกปักหมุดโน้ต · เปิดการ์ดงาน (เลือกคอลัมน์ = 422 เว็บไม่มีช่อง) · ลบงานต้องยืนยัน", pin.status === 200 && pinned && un.status === 200 && other.status === 200 && card.status === 200 && col.status === 422 && dl[0]!.status === 409 && dl[1]!.status === 200 && (await P.crmActivity.count({ where: { id: note } })) === 0, [pin, un, other, card, col, ...dl].map(why));
  }

  // ════════════════════════════ ชุด 2 · ลูกค้า ════════════════════════════
  {
    const c1 = await mkContact({}, `คนใหม่ ${rand}`, own); const row = () => P.crmContact.findUnique({ where: { id: c1 } }) as Promise<Any>;
    const ls = await app("a", "PUT", `/contacts/${c1}/lead-status`, { leadStatus: "CONTACTED" }); const s0 = await snap(); const bad: Any[] = [];
    for (const k of ["out", "invited", "nocrm"]) { const r = await app("mgr", "PUT", `/contacts/${c1}/owner`, { userId: uid[k] }); if (r.status !== 422) bad.push([k, why(r)]); }
    const same0 = same(s0, await snap()); const as = await app("a", "PUT", `/contacts/${c1}/owner`, { userId: uid.ax });
    chk("C7.1-S11.1", "ตั้งสถานะลูกค้าใหม่ได้ · เปลี่ยนผู้ดูแล: คนที่ใช้ CRM ไม่ได้ = 422 ข้อมูลไม่เปลี่ยน · คนในรายชื่อ = ได้", ls.status === 200 && bad.length === 0 && same0 && as.status === 200 && (await row()).ownerUserId === uid.ax && (await row()).leadStatus === "CONTACTED", { bad, r: [ls, as].map(why) });
    const op = [await app("a", "PUT", `/contacts/${c1}/opt-out`, { optOut: true }), await app("a", "PUT", `/contacts/${c1}/opt-out`, { optOut: true, source: "CUSTOMER_SELF" }), await app("a", "PUT", `/contacts/${c1}/opt-out`, { optOut: true, source: "STAFF" }), await app("a", "PUT", `/contacts/${c1}/tracking-opt-out`, { optOut: true, source: "API" }), await app("a", "PUT", `/contacts/${c1}/tracking-opt-out`, { optOut: true, source: "STAFF" })];
    const cn = [await app("a", "PUT", `/contacts/${c1}/consents`, { channel: "EMAIL", granted: true }), await app("a", "PUT", `/contacts/${c1}/consents`, { channel: "EMAIL", granted: false }), await app("a", "PUT", `/contacts/${c1}/consents`, { channel: "EMAIL", granted: true, source: "CUSTOMER_SELF" }), await app("a", "PUT", `/contacts/${c1}/consents`, { channel: "ไม่มีช่องนี้", granted: true })];
    const hist = (await P.crmContactConsent.findMany({ where: { contactId: c1 } })) as Any[];
    chk("C7.1-S11.3", "ความยินยอม: ที่มาเป็นพนักงานเสมอ (อ้างว่าลูกค้าทำเอง/ระบบภายนอก = 422) · ให้และถอนเก็บเป็นหลักฐานคนละแถวพร้อมชื่อคนบันทึก", same(op.map((r) => r.status), [422, 422, 200, 422, 200]) && same(cn.map((r) => r.status), [200, 200, 422, 422]) && hist.length >= 3 && hist.every((h) => h.source === "STAFF" && h.createdById === uid.a) && (await row()).marketingOptOut && (await row()).trackingOptOut, { op: op.map(why), cn: cn.map(why), h: hist.map((h) => [h.channel, h.source]) });
    const ar = [await app("a", "POST", `/contacts/${c1}/archive`, { ...D }), await app("a", "POST", `/contacts/${c1}/restore`, { ...D }), await app("mgr", "POST", `/contacts/${c1}/archive`, { ...D })]; const gone = !!(await row()).archivedAt; const rs = [await app("mgr", "POST", `/contacts/${c1}/restore`, { reason: "ทดสอบเหตุผล" }), await app("mgr", "POST", `/contacts/${c1}/restore`, { ...D })];
    chk("C7.1-S11.4", "เก็บถาวร/กู้คืนลูกค้า: พนักงาน 403 ทั้งคู่ · ไม่ยืนยัน 409 · ผู้จัดการกู้คืนได้", same(ar.map((r) => r.status), [403, 403, 200]) && gone && same(rs.map((r) => r.status), [409, 200]) && (await row()).archivedAt === null, [...ar, ...rs].map(why));
    const cv = [await app("a", "POST", `/contacts/${c1}/convert`, { deal: { pipelineId: W.p, title: `แปลง ${rand}` } }), await app("mgr", "POST", `/contacts/${c1}/convert`, { deal: { pipelineId: W.p, title: `แปลง ${rand}` } }, `${TAG}-cv`), await app("mgr", "POST", `/contacts/${c1}/convert`, { deal: { pipelineId: W.p, title: `แปลง ${rand}` } }, `${TAG}-cv`)];
    chk("C7.1-S11.5", "แปลงลูกค้าใหม่: พนักงานค่าเริ่มต้น 403 (เท่าเว็บ) · ผู้จัดการได้ · กดซ้ำได้ดีลเดียว", cv[0]!.status === 403 && cv[1]!.status === 200 && same(cv[1]!.data, cv[2]!.data) && (await P.crmDeal.count({ where: { contactId: c1 } })) === 1, cv.map(why));
  }

  // ════════════════════════════ R1 · ที่มา · ผู้รับ · โอนข้ามทีม · รหัสภายใน · คีย์ REST ของคำสั่งใหม่ ════════════════════════════
  {
    const s0 = await snap(); const bad: Any[] = [];
    for (const k of ["out", "invited", "nocrm"]) { const r = await app("mgr", "POST", "/contacts", { firstName: "ห้ามเกิด", ownerUserId: uid[k] }); if (r.status !== 422) bad.push([k, why(r)]); }
    const same0 = same(s0, await snap()); const au = await app("mgr", "POST", "/contacts", { firstName: `อัตโนมัติ ${rand}`, ownerUserId: "auto" }); const nc = await app("a", "POST", "/contacts", { firstName: `จากแอป ${rand}` }); const rc = await rest(kAdmin, "POST", "/contacts", { firstName: `จากคีย์ ${rand}` }); const nd = await app("a", "POST", "/deals", { pipelineId: W.p, contactId: cA, title: `ที่มาแอป ${rand}` }); const rdl = await rest(kAdmin, "POST", "/deals", { pipelineId: W.p, contactId: cA, title: `ที่มาคีย์ ${rand}` });
    chk("C7.1-S11.6", "เพิ่มลูกค้าโดยให้คนที่ใช้ CRM ไม่ได้ดูแล = 422 ไม่มีแถวเกิด · `auto` ยังใช้ได้", bad.length === 0 && same0 && au.status === 200, { bad, same0, au: why(au) });
    const [c, k, d, kd] = [await P.crmContact.findUnique({ where: { id: nc.data?.contactId ?? "x" } }), await P.crmContact.findUnique({ where: { id: rc.data?.contactId ?? "x" } }), await deal(nd.data?.dealId ?? "x"), await deal(rdl.data?.dealId ?? "x")];
    chk("C7.1-S11.7", "ที่มา: ลูกค้า/ดีลที่เปิดจากแอป = เท่าปุ่มเว็บ (CRM / ไม่ระบุ) ไม่ใช่ระบบภายนอก · คีย์ REST ยังเป็น API", c?.sourceKind === "CRM" && d && d.sourceKind === null && k?.sourceKind === "API" && kd?.sourceKind === "API", [c?.sourceKind, d?.sourceKind, k?.sourceKind, kd?.sourceKind]);
    const cg = await mkContact({}, `โอนข้าม ${rand}`, own); const cn = await mkContact({}, `โอนว่าง ${rand}`, own); const st = await app("a", "PUT", `/contacts/${cg}/lead-status`, { leadStatus: "NURTURE" }); const key = `${TAG}-cg`; const [as1, as2] = [await app("a", "PUT", `/contacts/${cg}/owner`, { userId: uid.b }, key), await app("a", "PUT", `/contacts/${cg}/owner`, { userId: uid.b }, key)]; const as3 = await app("a", "PUT", `/contacts/${cn}/owner`, { userId: null });
    const row = await P.crmContact.findUnique({ where: { id: cg } });
    chk("C7.1-S11.8", "มอบลูกค้าให้คนทีมอื่น/เอาผู้ดูแลออก: ตอบสำเร็จ กดซ้ำได้คำตอบเดิม · คำตอบของคำสั่งที่ใบนี้เปิดไม่มีรหัส LINE/รหัสตัวตนกลาง", [st, as1, as2, as3].every((r) => r.status === 200 && r.data.contact && !/lineUserId|partyId/.test(r.text)) && same(as1.data, as2.data) && row.ownerUserId === uid.b, [st, as1, as2, as3].map((r) => [why(r), r.text.match(/lineUserId|partyId/)?.[0]]));
    const kRest = await rest(kAdmin, "PUT", `/contacts/${cn}/lead-status`, { leadStatus: "NEW" });
    // คำสั่งใหม่ทาง REST: คีย์อ่านอย่างเดียว/คีย์ทำรายการ
    const NEW: [string, string, Any][] = [["GET", "/deals/lost-reasons", undefined], ["GET", "/deals/stage-fields", undefined], ["GET", "/deals/owners", undefined], ["PUT", `/contacts/${cn}/consents`, { channel: "EMAIL", granted: true }], ["POST", "/activities/calls", { contactId: cn, direction: "OUT", outcome: "รับสาย" }], ["PUT", `/companies/${coA}/parent`, { parentCompanyId: null }], ["PUT", `/deals/${dA}/pipeline`, { pipelineId: W.p }], ["POST", `/deals/${dA}/reopen`, { ...D }], ["POST", `/contacts/${cn}/restore`, { ...D }], ["POST", `/companies/${coA}/restore`, { ...D }]];
    const [ro, op]: Res[][] = [[], []]; const s1 = await snap(); for (const [m, p, b] of NEW) ro.push(await rest(kRead, m, p, b)); const sameR = same(s1, await snap()); for (const [m, p, b] of NEW) op.push(await rest(kOp, m, p, b)); const src = await P.crmContactConsent.findFirst({ where: { contactId: cn, channel: "EMAIL" }, orderBy: { createdAt: "desc" } });
    chk("C7.1-S11.9", "คำสั่งใหม่ทาง REST: คีย์อ่านอย่างเดียวอ่านได้ เขียนไม่ได้สักตัว · คีย์ทำรายการเขียนได้ ยกเว้นงานของผู้ดูแล (เปิดดีลใหม่ ย้ายสายงาน กู้คืน = 403) · ความยินยอมทางคีย์มีที่มา API · คีย์ยังได้ lineUserId/partyId เหมือนเดิม", same(ro.map((r) => r.status), [200, 200, 200, 403, 403, 403, 403, 403, 403, 403]) && sameR && same(op.map((r) => r.status), [200, 200, 200, 200, 200, 200, 403, 403, 403, 403]) && src?.source === "API" && "lineUserId" in (kRest.data?.contact ?? {}) && "partyId" in kRest.data.contact, { ro: ro.map((r) => r.status), op: op.map((r) => r.status), src: src?.source, k: why(kRest) });
    // หัวหน้าทีม ข: เห็นของทีมตัวเอง ไม่เห็นทีม ก
    const ld = [await app("lead", "GET", `/deals/${dH}`), await app("lead", "GET", "/activities?scope=team"), await app("lead", "GET", `/deals/${dA}`), await app("lead", "GET", `/contacts/${cA}`)];
    chk("C7.1-S3.6", "หัวหน้าทีม: เห็นดีลและงานของลูกทีม · ของทีมอื่น = 404 และไม่อยู่ในรายการ", same(ld.map((r) => r.status), [200, 200, 404, 404]) && ld[1]!.text.includes(aH) && !ld[1]!.text.includes(aA), ld.map(why));
    // แปลงลูกค้าแบบสมัครสมาชิก + บริษัทใหม่ แล้วบันทึกความยินยอมของคนที่ผูกสมาชิก
    const MEM = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string; const cv = await mkContact({}, `จะเป็นสมาชิก ${rand}`, own); const cb = { member: { systemId: MEM }, company: { new: { name: `บริษัทแปลง ${rand}` }, role: "OTHER" } }; const v = [await app("mgr", "POST", `/contacts/${cv}/convert`, cb, `${TAG}-mem`), await app("mgr", "POST", `/contacts/${cv}/convert`, cb, `${TAG}-mem`)]; const vr = await P.crmContact.findUnique({ where: { id: cv } });
    const mc0 = await app("a", "PUT", `/contacts/${cv}/consents`, { channel: "EMAIL", granted: true }); const mc = await app("mgr", "PUT", `/contacts/${cv}/consents`, { channel: "EMAIL", granted: true }); const mcRow = vr.memberCustomerId ? await P.memberConsent.findFirst({ where: { tenantId: T, customerId: vr.memberCustomerId, channel: "EMAIL" }, orderBy: { createdAt: "desc" } }) : null;
    chk("C7.1-S11.10", "แปลงเป็นสมาชิก + บริษัทใหม่ในครั้งเดียว · กดซ้ำได้ชุดเดิม · ความยินยอมของลูกค้าที่ผูกสมาชิกเขียนที่ระบบสมาชิก (ไม่มีสิทธิ์แก้ความยินยอมของสมาชิก = 403)", v[0]!.status === 200 && same(v[0]!.data, v[1]!.data) && vr.memberCustomerId === v[0]!.data.customerId && vr.companyId === v[0]!.data.companyId && !!vr.companyId && mc0.status === 403 && mc.status === 200 && mcRow?.granted === true, { v: v.map(why), mc: [mc0, mc].map(why), vr: [vr.memberCustomerId, vr.companyId], mcRow });
    // S3 (ผู้ตรวจอิสระ) ▸ คีย์ API แตะความยินยอมของสมาชิกไม่ได้ (คีย์ชุดผู้ดูแลถูกมองเป็นผู้จัดการในระบบสมาชิก)
    const cons = () => P.memberConsent.count({ where: { tenantId: T, customerId: vr.memberCustomerId } }); const k0 = await cons(); const kc = [await rest(kAdmin, "PUT", `/contacts/${cv}/consents`, { channel: "EMAIL", granted: false }), await rest(kOp, "PUT", `/contacts/${cv}/consents`, { channel: "EMAIL", granted: false }), await rest(kAdmin, "PUT", `/contacts/${cn}/consents`, { channel: "SMS", granted: true })];
    chk("C7.1-S11.11", "คีย์ API ตั้งความยินยอมของลูกค้าที่ผูกสมาชิกไม่ได้ทั้งชุดผู้ดูแลและชุดทำรายการ (403 · ไม่มีแถวใหม่) · ลูกค้าที่ไม่ผูกสมาชิกยังทำได้", same(kc.map((r) => r.status), [403, 403, 200]) && (await cons()) === k0 && !(await P.crmContactConsent.findFirst({ where: { contactId: cv, channel: "EMAIL", source: "API" } })), kc.map(why));
    // S7 ▸ ประตูแอปแคบกว่า REST
    const RAW = /lineUserId|partyId/; const nw = await app("mgr", "POST", "/contacts", { firstName: `ช่องแคบ ${rand}`, phone: `0899${rand.slice(0, 2)}0000`.replace(/[a-f]/g, "1") }); const nid = nw.data?.contactId ?? "x"; await P.crmContact.updateMany({ where: { id: nid }, data: { lineUserId: `Uraw${rand}` } });
    const thin = [nw, await app("mgr", "GET", "/contacts"), await app("mgr", "GET", `/contacts/${nid}`), await app("mgr", "PATCH", `/contacts/${nid}`, { jobTitle: "ผู้จัดการ" }), await app("mgr", "PUT", `/contacts/${nid}/tags`, { add: ["ทดสอบ"] })]; const full = [await rest(kAdmin, "GET", "/contacts"), await rest(kAdmin, "GET", `/contacts/${nid}`)];
    chk("C7.1-S4.10", "รายชื่อ · รายคน · เพิ่ม · แก้ · แท็ก ทางแอปไม่ส่งรหัส LINE และรหัสตัวตนกลาง บอกแค่ว่าผูก LINE แล้ว (hasLine) · REST ยังได้เท่าเดิม", thin.every((r) => r.status === 200 && !RAW.test(r.text) && !r.text.includes(`Uraw${rand}`)) && thin[2]!.data.contact?.hasLine === true && nw.data.contact?.hasLine === false && full.every((r) => r.status === 200 && r.text.includes(`Uraw${rand}`) && /partyId/.test(r.text)), thin.map((r) => [why(r), r.text.match(RAW)?.[0]]));
    // CRM รุ่นเดิม: ประตูตอบ 409 ไม่ใช่ข้อมูล
    await P.appSystem.update({ where: { id: SYS2 }, data: { settings: { crm: { uiVersion: 1 } } } }); const old = [await app("owner", "GET", "/deals", undefined, undefined, { "x-shark-system": SYS2 }), await app("owner", "PUT", `/companies/${co2}/owner`, { userId: null }, undefined, { "x-shark-system": SYS2 })]; await P.appSystem.update({ where: { id: SYS2 }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });
    chk("C7.1-S1.4", "ระบบ CRM รุ่นเดิม = 409 crm_v2_disabled ทั้งอ่านและเขียน", old.every((r) => r.status === 409 && r.code === "crm_v2_disabled"), old.map(why));
  }

  // ════════════════════════════ ชุด 2 · บริษัท ════════════════════════════
  {
    const mk = await app("a", "POST", "/companies", { name: `ทะเลใต้ ${rand}`, industry: "ท่องเที่ยว", ownerUserId: uid.a }); const c1 = mk.data?.companyId as string; const row = () => P.crmCompany.findUnique({ where: { id: c1 } }) as Promise<Any>;
    const s0 = await calm(); const bad = [await app("a", "POST", "/companies", { name: "ห้ามเกิด", teamId: TEAMB }), await app("a", "POST", "/companies", { name: "ห้ามเกิด", ownerUserId: uid.out }), await app("a", "PUT", `/companies/${c1}/owner`, { userId: uid.nocrm })]; const s0b = await snap(); const same0 = same(s0, s0b);
    const reads = [mk, await app("a", "GET", "/companies"), await app("a", "GET", `/companies/${c1}`), await app("a", "PATCH", `/companies/${c1}`, { industry: "ดำน้ำ" })];
    chk("C7.1-S12.1", "เพิ่ม/อ่าน/แก้บริษัท: พนักงานทำได้ · เลือกทีม (เว็บไม่มีช่อง) หรือผู้ดูแลที่ใช้ CRM ไม่ได้ = 422 · ไม่คืนรหัสตัวตนกลาง/รหัสผู้ติดต่อบัญชี", reads.every((r) => r.status === 200 && r.text.includes(c1) && !/partyId|accountContactId/.test(r.text)) && bad.every((r) => r.status === 422) && same0 && (await row()).industry === "ดำน้ำ", { r: reads.map((r) => [r.status, r.text.includes(c1), r.text.match(/.{40}(partyId|accountContactId).{30}/)?.[0]]), bad: bad.map((r) => r.status), same0, d: diff(s0, s0b), ind: (await row()).industry });
    const ow = await app("a", "PUT", `/companies/${c1}/owner`, { userId: uid.ax }); const ad = await app("a", "POST", `/companies/${c1}/contacts`, { contactId: cA, role: "DECISION_MAKER" }); const linked = await P.crmCompanyContact.findFirst({ where: { companyId: c1, contactId: cA, endedAt: null } }); const rm = await app("a", "DELETE", `/companies/${c1}/contacts/${cA}`); const left = await P.crmCompanyContact.count({ where: { companyId: c1, contactId: cA, endedAt: null } });
    chk("C7.1-S12.2", "ตั้งผู้ดูแล · เพิ่ม/เอาลูกค้าออกจากบริษัท (ผลในฐานตรง · ตัวลูกค้ายังอยู่)", ow.status === 200 && (await row()).ownerUserId === uid.ax && ad.status === 200 && linked?.role === "DECISION_MAKER" && rm.status === 200 && left === 0 && (await P.crmContact.count({ where: { id: cA } })) === 1, [ow, ad, rm].map(why));
    const pa = [await app("a", "PUT", `/companies/${c1}/parent`, { parentCompanyId: coA }), await app("a", "PUT", `/companies/${coA}/parent`, { parentCompanyId: c1 }), await app("a", "PUT", `/companies/${c1}/parent`, { parentCompanyId: null })];
    chk("C7.1-S12.3", "ตั้งบริษัทแม่ · วนกลับหาตัวเอง = 422 · เอาออกได้", same(pa.map((r) => r.status), [200, 422, 200]) && pa[0]!.data.parentCompanyId === coA && (await row()).parentCompanyId === null, pa.map(why));
    const ar = [await app("a", "POST", `/companies/${c1}/archive`, { ...D }), await app("a", "POST", `/companies/${c1}/restore`, { ...D }), await app("mgr", "POST", `/companies/${c1}/archive`, { reason: "ทดสอบเหตุผล" }), await app("mgr", "POST", `/companies/${c1}/archive`, { ...D })]; const gone = !!(await row()).archivedAt; const rs = await app("mgr", "POST", `/companies/${c1}/restore`, { ...D });
    chk("C7.1-S12.4", "เก็บถาวร/กู้คืนบริษัท: พนักงาน 403 · ไม่ยืนยัน 409 · ผู้จัดการทำได้", same(ar.map((r) => r.status), [403, 403, 409, 200]) && gone && rs.status === 200 && (await row()).archivedAt === null, [...ar, rs].map(why));
  }

  // ════════════════════════════ R1-G2 · โอนบริษัทแล้วตัวเองมองไม่เห็น ════════════════════════════
  {
    const aud = async (id: string) => (await P.auditLog.findMany({ where: { tenantId: T, action: "crm.api.companies.setOwner", targetId: id } })) as Any[]; const got: Any[] = []; let ok = true;
    for (const [label, to] of [["คนทีมอื่น", uid.b], ["ไม่มีผู้ดูแล", null]] as const) {
      const co = await mkCo({}, `โอนบริษัท ${label} ${rand}`, { ownerUserId: uid.a, teamId: null }); const key = `${TAG}-co-${to ?? "none"}`;
      const [r1, r2] = [await app("a", "PUT", `/companies/${co}/owner`, { userId: to }, key), await app("a", "PUT", `/companies/${co}/owner`, { userId: to }, key)]; const row = await P.crmCompany.findUnique({ where: { id: co } }); const after = await app("a", "GET", `/companies/${co}`); const rows = await aud(co);
      const fine = r1.status === 200 && same(r1.data, r2.data) && (row.ownerUserId ?? null) === to && rows.length === 1 && rows[0].after?.via === "app" && rows[0].actorId === uid.a && (after.status === 404 ? same(r1.data, { companyId: co, visible: false }) : same(r1.data, { companyId: co, ownerUserId: to, visible: true })); ok &&= fine; got.push([label, why(r1), r1.data, after.status, rows.length]);
    }
    const co = await mkCo({}, `โอนในทีม ${rand}`, { ownerUserId: uid.a, teamId: TA }); const [v, k, w0] = [await app("a", "PUT", `/companies/${co}/owner`, { userId: uid.ax }), await rest(kAdmin, "PUT", `/companies/${co}/owner`, { userId: uid.b }), await app("a", "PUT", `/companies/${coH}/owner`, { userId: uid.a })];
    chk("C7.1-S12.5", "โอนบริษัทให้ทีมอื่น/เอาผู้ดูแลออกแล้วตัวเองมองไม่เห็น: ตอบสำเร็จพร้อมธง · กดซ้ำได้คำตอบเดิม · มีบันทึก via app แถวเดียว · บริษัทที่มองไม่เห็นตั้งแต่แรกยัง 404 · คีย์ REST ได้รูปคำตอบเดิม", ok && got.some((x) => x[3] === 404) && same(v.data, { companyId: co, ownerUserId: uid.ax, visible: true }) && same(k.data, { companyId: co, ownerUserId: uid.b }) && w0.status === 404 && !leak(w0), { got, v: v.data, k: k.data, w0: why(w0) });
  }

  // ════════════════════════════ ตารางชั้นความเสี่ยง (ข้อ ค) ════════════════════════════
  {
    const md = readFileSync("ledger/native-plan/crm/RISK-TIERS.md", "utf8"); const rows = [...md.matchAll(/^\| `([^`]+)` \| ([1-4]) \| ([^|]+) \| ([^|]+) \|/gm)].map((m) => ({ id: m[1]!, tier: Number(m[2]), why: m[3]!.trim(), undo: m[4]!.trim() }));
    const ids = new Set(CRM_OPS.map((o) => o.id)); const bad = [...CRM_OPS.filter((o) => rows.filter((r) => r.id === o.id).length !== 1).map((o) => `${o.id}: แถว ≠ 1`), ...rows.filter((r) => !ids.has(r.id)).map((r) => `${r.id}: ไม่มี op นี้`), ...rows.filter((r) => kindOf(r.id) !== "read" && r.tier === 1).map((r) => `${r.id}: เขียนแต่ชั้น 1`), ...rows.filter((r) => kindOf(r.id) === "danger" && r.tier < 3).map((r) => `${r.id}: danger ต่ำกว่า 3`), ...rows.filter((r) => r.tier === 2 && !ids.has(r.undo.replace(/`/g, ""))).map((r) => `${r.id}: ชั้น 2 ไม่มีคำสั่งย้อน`), ...rows.filter((r) => !r.why).map((r) => `${r.id}: ไม่มีเหตุผล`)];
    chk("C7.1-S13.1", `ตารางชั้นความเสี่ยงครบทุก op (${CRM_OPS.length}) · ชั้น 2 มีคำสั่งย้อนที่มีจริง · danger ≥ 3`, rows.length === CRM_OPS.length && bad.length === 0, bad);
    const { CRM_RISK } = (await import("@/lib/modules/crm/api/risk-tiers" as string)) as Any; const off = rows.filter((r) => CRM_RISK.rows[r.id] && CRM_RISK.rows[r.id].tier !== r.tier).map((r) => `${r.id}: เอกสาร ${r.tier} โค้ด ${CRM_RISK.rows[r.id].tier}`);
    const FIRES = ["deals.move", "deals.update", "deals.nextStep.set", "contacts.create", "contacts.update", "contacts.setTags", "contacts.setLeadStatus", "companies.create", "companies.update", "companies.setParent"].filter((id) => !(CRM_RISK.rows[id]?.tier >= 3));
    chk("C7.1-S13.2", "ตารางในเอกสารตรงกับโค้ดทุกแถวที่ประกาศ · คำสั่งที่ยิงเหตุการณ์ปลุกกฎอัตโนมัติ (กฎส่งของออกนอกได้) = ชั้น 3 ขึ้นไป · เก็บ/กู้คืนลูกค้าและบริษัทชั้นเดียวกัน", off.length === 0 && FIRES.length === 0 && ["contacts.archive", "contacts.restore", "companies.archive", "companies.restore"].every((id) => CRM_RISK.rows[id].tier === 4), { off, FIRES });
  }

  // ════════════════════════════ T9 บันทึกตรวจสอบ ════════════════════════════
  {
    const rows = (await P.auditLog.findMany({ where: { tenantId: T, action: { startsWith: "crm.api." }, NOT: { actorType: "API_KEY" } } })) as Any[];
    const writes = SET1.filter((id) => kindOf(id) !== "read"); const miss = writes.filter((id) => !rows.some((r) => r.action === `crm.api.${id}`));
    chk("C7.1-S9.1", `คำสั่งเขียนทุกตัว (${writes.length}) ลงบันทึก: ช่องทาง app + คนที่กดจริง`, writes.length === 33 && miss.length === 0 && rows.every((r) => r.actorType === "USER" && r.after?.via === "app" && USERS.includes(r.actorId)), { miss, odd: rows.filter((r) => r.after?.via !== "app").map((r) => r.action) });
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("c2a")).slice(0, 3).join(" ")}` : String(e));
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
    chk("C7.1-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM C2a =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
