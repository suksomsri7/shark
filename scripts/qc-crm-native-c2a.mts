// QC — CRM ใบ C2a (โครงการ native + API/MCP) · ชุด 1: คำสั่งที่จอ "ดีล" และ "ดีลรายตัว" เรียกผ่านประตูแอป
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
  await mkPerson("out", "OWNER", {}, { tenantId: TB });
  const uid = Object.fromEntries(Object.entries(who).map(([k, v]) => [k, v.id])) as Record<string, string>;
  const team = async (tenantId: string, name: string, members: string[]) => { const t = await P.team.create({ data: { tenantId, name: `${name} ${rand}` } }); for (const m of members) await P.teamMember.create({ data: { tenantId, teamId: t.id, userId: uid[m]! } }); return t.id as string; };
  const TA = await team(T, "ทีมก", ["a", "ax"]);
  const TEAMB = await team(T, "ทีมข", ["b"]);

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
  // ดีลที่ a ดูแลแต่ผู้ติดต่ออยู่ทีมอื่น (ชื่อผู้ติดต่อ/บริษัทต้องไม่หลุด)
  const dMix = await mkDeal({}, W, `ดีลปน ${rand}`, cH, own);
  await P.crmDeal.update({ where: { id: dMix }, data: { companyId: coH } });

  const mkKey = async (bundle: string) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${bundle}`, { scopes: expandBundles([bundle]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id); return k.rawKey as string; };
  const kAdmin = await mkKey("crm.admin");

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
  const snap = async () => {
    const inT = `('${T}','${TB}')`;
    const q = [...TABLES.map((t) => `SELECT '${t}' AS k, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x WHERE "tenantId" IN ${inT}`),
      `SELECT 'OutboxEvent' AS k, md5(coalesce(string_agg(id, '|' ORDER BY id), '')) AS h FROM "OutboxEvent" WHERE "tenantId" IN ${inT}`];
    return Object.fromEntries(((await P.$queryRawUnsafe(q.join(" UNION ALL "))) as Any[]).map((r) => [r.k, r.h])) as Record<string, string>;
  };
  const diff = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]).join(",");
  const deal = (id: string) => P.crmDeal.findUnique({ where: { id } }) as Promise<Any>;

  // ════════ รายการคำขอมาตรฐานของ op ที่ชี้แถวหนึ่ง: [op, method, path ตาม id, body] ════════
  const D = { confirm: true, reason: "ทดสอบเหตุผล" };
  type Aim = { d: string; a: string; c: string; st: Record<string, string>; p: string };
  const AIM: [string, string, (x: Aim) => string, (x: Aim) => Any][] = [
    ["deals.get", "GET", (x) => `/deals/${x.d}`, () => undefined],
    ["deals.update", "PATCH", (x) => `/deals/${x.d}`, () => ({ title: `แก้ชื่อ ${rand}` })],
    ["deals.move", "PUT", (x) => `/deals/${x.d}/stage`, (x) => ({ stageId: x.st["เสนอ"] })],
    ["deals.reopen", "POST", (x) => `/deals/${x.d}/reopen`, () => ({ ...D })],
    ["deals.reassign", "PUT", (x) => `/deals/${x.d}/owner`, () => ({ ownerUserId: uid.ax })],
    ["deals.nextStep.set", "PUT", (x) => `/deals/${x.d}/next-step`, () => ({ nextStep: `โทรกลับ ${rand}` })],
    ["activities.complete", "POST", (x) => `/activities/${x.a}/complete`, () => ({})],
    ["activities.reschedule", "PUT", (x) => `/activities/${x.a}/schedule`, () => ({ dueAt: new Date(Date.now() + 86_400_000).toISOString() })],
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
  ];
  const SET1 = [...AIM.map((x) => x[0]), ...FLAT.map((x) => x[0])].sort();
  const mine: Aim = { d: dA, a: aA, c: cA, st: W.st, p: W.p };
  const fired = (id: string) => { const a = AIM.find((x) => x[0] === id); return a ? { method: a[1], path: a[2](mine), body: a[3](mine) } : (([, method, path, body]) => ({ method, path, body }))(FLAT.find((x) => x[0] === id)!); };

  // ════════════════════════════ T1 ปิดเป็นค่าเริ่มต้น ════════════════════════════
  {
    const probs = appAccessProblems(CRM_OPS, CRM_APP_ACCESS) as string[];
    chk("C7.1-S1.1", `ทุก op ของ CRM (${CRM_OPS.length}) มีแถวในตารางประตูแอป · ช่อง input ตรงตอนตัดสิน`, probs.length === 0, probs.slice(0, 6));
    const notOpen = SET1.filter((id) => !open[id]);
    chk("C7.1-S1.2", `op ของจอดีลทั้ง ${SET1.length} ตัวเปิดที่ประตูแอป`, notOpen.length === 0, notOpen);
    const shut = CRM_OPS.filter((o) => !open[o.id]);
    const s0 = await snap(); const none = await app("owner", "GET", `/zz-${rand}`); const bad: Any[] = [];
    for (const o of shut) { const r = await app("owner", o.method, o.path.replace(/\{[^}]+\}/g, dA), { ...D }); if (!same(why(r), why(none))) bad.push([o.id, why(r)]); }
    chk("C7.1-S1.3", `op ที่ปิด/ยังไม่ตัดสิน (${shut.length}) = 404 เหมือน path ที่ไม่มีจริง แม้เป็นเจ้าของร้าน · ข้อมูลไม่เปลี่ยน`, none.status === 404 && bad.length === 0 && same(s0, await snap()), bad);
  }

  // ════════════════════════════ T2 สิทธิ์เท่าเว็บ ════════════════════════════
  {
    // คีย์ของประตู = คีย์ที่ server action ของหลักฐานตรวจ (อ่านจากซอร์ส) · หลักฐานที่เป็นหน้าอ่าน = คีย์อ่านที่ประกาศไว้ตรงนี้
    const READ: Record<string, string> = { "deals.list": "crm.deal.read", "deals.board": "crm.deal.read", "deals.get": "crm.deal.read", "pipelines.list": "crm.deal.read", "deals.lostReasons.list": "crm.deal.read", "deals.stageFields.list": "crm.deal.read", "deals.owners.list": "crm.deal.read", "activities.list": "crm.activity.read", "activities.due.list": "crm.activity.read", "contacts.search": "crm.contact.read" };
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
    chk("C7.1-S2.3", `มีทุกคีย์ยกเว้นคีย์ของปุ่มนั้น = 403 (${SET1.length - skip.length} op เขียน) · ข้อมูลไม่เปลี่ยน`, SET1.length - skip.length === 9 && bad2.length === 0 && same(s0, await snap()), { bad2, skip });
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
    chk("C7.1-S2.6", "เปิดดีลพร้อมรายการสินค้าโดยไม่มีสิทธิ์รายการสินค้า = 403 ไม่มีดีลเกิด", ln.status === 403 && same(s1, await snap()), why(ln));
    const cat = await app("ax", "PATCH", `/deals/${dA}`, { forecastCategory: "COMMIT" });
    const archO = await app("owner", "GET", "/pipelines?includeArchived=true");
    chk("C7.1-S2.7", "ตัวเทียบ: คนที่มีคีย์พยากรณ์ตั้งหมวดได้ · เจ้าของเห็นสายงานที่เก็บแล้วได้", cat.status === 200 && (await deal(dA)).forecastCategory === "COMMIT" && archO.status === 200, [why(cat), why(archO)]);
  }

  // ════════════════════════════ T3 ขอบเขตแถว ════════════════════════════
  {
    const far: [string, Aim][] = [["ทีมอื่น", { d: dH, a: aH, c: cH, st: W.st, p: W.p }], ["ระบบอีกใบ", { d: d2, a: a2, c: c2, st: W2.st, p: W2.p }], ["ร้านอื่น", { d: dB, a: aB, c: cB, st: WB.st, p: WB.p }]];
    const ghost: Aim = { d: `none${rand}`, a: `none${rand}`, c: `none${rand}`, st: W.st, p: W.p };
    const s0 = await snap(); const bad: Any[] = [];
    // ผู้จัดการไม่ถูกจำกัดทีม ⇒ ใช้กับ "ระบบอีกใบ/ร้านอื่น" · คนทีม ก ที่มีทุกคีย์ ⇒ ทุกกลุ่ม
    for (const [who0, list] of [["ax", far], ["mgr", far.slice(1)]] as const) for (const [id, method, path, body] of AIM) {
      if (id === "deals.reopen" && who0 === "ax") continue; // พนักงานถูกปฏิเสธก่อนถึงแถว (403 เท่ากันทุก id) — ตรวจแยกข้างล่าง
      const none = await app(who0, method, path(ghost), body(ghost));
      for (const [g, x] of list) { const r = await app(who0, method, path(x), body(x)); if (r.status !== 404 || r.msg !== none.msg || leak(r)) bad.push([who0, id, g, why(r), why(none)]); }
    }
    const ro = [await app("ax", "POST", `/deals/${dH}/reopen`, { ...D }), await app("ax", "POST", `/deals/${ghost.d}/reopen`, { ...D })];
    chk("C7.1-S3.1", "ชี้ตรงด้วย id: ทีมอื่น · ระบบ CRM อีกใบ · ร้านอื่น = 404 ข้อความเดียวกับไม่มีจริง ทุก op · ข้อมูลไม่เปลี่ยน", bad.length === 0 && same(why(ro[0]!), why(ro[1]!)) && same(s0, await snap()), { bad, d: diff(s0, await snap()) });

    const bad2: Any[] = [];
    const lists = ["/deals", "/deals/board", `/deals/board?pipelineId=${W.p}`, `/deals?contactId=${cH}`, `/deals?companyId=${coH}`, `/deals?owner=${uid.b}`, `/deals?q=${encodeURIComponent(SECRET)}`, "/activities", "/activities?scope=team", "/activities/due", "/activities/due?scope=team", `/activities?dealId=${dH}`, `/activities?contactId=${cH}`, `/contacts/search?q=${encodeURIComponent(SECRET)}`, "/contacts/search?q=09", "/pipelines", "/deals/lost-reasons", "/deals/owners", "/deals/stage-fields"];
    for (const p of lists) { const r = await app("a", "GET", p); if (r.status !== 200 || leak(r) || [dH, aH, d2, a2, dB, aB].some((x) => r.text.includes(x))) bad2.push([p, why(r), r.text.slice(Math.max(0, r.text.indexOf(SECRET) - 80), r.text.indexOf(SECRET) + 40)]); }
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
    chk("C7.1-S3.3", `ชี้ผ่านเนื้อคำขอเขียน (${body.length} ทาง) = 404 · ข้อมูลไม่เปลี่ยน`, bad3.length === 0 && same(s1, await snap()), { bad3, d: diff(s1, await snap()) });
    const h2 = await app("ax", "GET", `/deals/${dA}`, undefined, undefined, { "x-shark-system": SYS2 }); const hb = await app("ax", "GET", `/deals/${dB}`, undefined, undefined, { "x-shark-system": SYSB }); const h0 = await app("ax", "GET", `/deals/${dA}`, undefined, undefined, { "x-shark-system": "" });
    chk("C7.1-S3.4", "หัวระบบของ CRM อีกใบ + id ของใบนี้ = 404 · หัวระบบของร้านอื่น = 403 · ไม่ส่งหัวระบบ = 400", h2.status === 404 && hb.status === 403 && h0.status === 400, [h2, hb, h0].map(why));
    const mx = [await app("a", "GET", `/deals/${dMix}`), await app("a", "GET", "/deals"), await app("a", "GET", "/deals/board")];
    chk("C7.1-S3.5", "ดีลที่เห็นแต่ผู้ติดต่อ/บริษัทอยู่ทีมอื่น: ไม่มีชื่อผู้ติดต่อ/บริษัทนั้นในรายตัว รายการ กระดาน", mx.every((r) => r.status === 200 && r.text.includes(dMix) && !leak(r)) && mx[0]!.data.contact.name === "ผู้ติดต่อที่มองไม่เห็น" && mx[0]!.data.company === null, mx.map(why));
  }

  // ════════════════════════════ T4 ข้อมูลส่วนบุคคล ════════════════════════════
  {
    const ow = await app("a", "GET", "/deals/owners"); const ids = ((ow.data?.items ?? []) as Any[]).map((x) => x.id).sort();
    const want = ["owner", "mgr", "a", "ax", "b", "noname", "mail"].map((k) => uid[k]).sort();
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
    const bad = w.filter(([, r]) => r.status !== 200 || raw(r)).map(([k, r]) => [k, why(r), raw(r)]);
    const own2 = await app("owner", "GET", `/deals/${dP}`);
    chk("C7.1-S4.6", `เบอร์/อีเมลที่พนักงานดูไม่ได้ ไม่ออกในคำตอบของทุก op (${w.length}) รวมคำตอบของคำสั่งเขียน · เจ้าของยังเห็น`, bad.length === 0 && raw(own2), bad);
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

  // ════════════════════════════ T9 บันทึกตรวจสอบ ════════════════════════════
  {
    const rows = (await P.auditLog.findMany({ where: { tenantId: T, action: { startsWith: "crm.api." }, NOT: { actorType: "API_KEY" } } })) as Any[];
    const writes = SET1.filter((id) => CRM_OPS.find((o) => o.id === id)?.kind !== "read"); const miss = writes.filter((id) => !rows.some((r) => r.action === `crm.api.${id}`));
    chk("C7.1-S9.1", `คำสั่งเขียนทุกตัว (${writes.length}) ลงบันทึก: ช่องทาง app + คนที่กดจริง`, writes.length === 9 && miss.length === 0 && rows.every((r) => r.actorType === "USER" && r.after?.via === "app" && USERS.includes(r.actorId)), { miss, odd: rows.filter((r) => r.after?.via !== "app").map((r) => r.action) });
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
