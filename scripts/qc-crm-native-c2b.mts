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
  if (!ok) for (const t of trouble.splice(0)) console.log(`  ▸ [${id}] ${troubleLine(t)}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrm2-${rand}`;
const SECRET = `ลับ${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
type Res = { status: number; data: Any; code?: string; msg?: string; hint?: string; text: string; headers: Headers; req: string };
type Call = (method: string, path: string, body?: unknown) => Promise<Res>;
const { GENERIC_ACTION_FAILED } = (await import("@/lib/core/errors" as string)) as { GENERIC_ACTION_FAILED: string };

// ── ธงสิทธิ์: แยก "ธงผิดจริง" ออกจาก "ฐานสะดุด" (C2b-review2 ส่วน ก) ──
/** สะดุดเท่านั้น: 503 · 409 "ไม่รู้ผล" (รูปของ 503 ในคำสั่งเขียน) · 422 ข้อความกลาง (SQL ดิบล้ม/ตารางหายชั่วครู่ — และบั๊กที่โยน error ดิบ) · 500/403/404/409/422 อื่น = คำตอบจริง */
const stumbled = (r: Res) => r.status === 503 || (r.status === 409 && r.code === "idempotency_outcome_unknown") || (r.status === 422 && r.msg === GENERIC_ACTION_FAILED);
/** คำขอที่สะดุดแล้วไม่มีใครลองใหม่สำเร็จ — ข้อที่ล้มพิมพ์ออกมาเอง (C2b-review3 R3-6) · ไม่เปลี่ยนผลของข้อไหน */
const trouble: { who: string; r: Res; after: string }[] = [];
const noted = (who: string, r: Res): Res => { if (stumbled(r)) trouble.push({ who, r, after: cks.at(-1)?.id ?? "เริ่ม" }); return r; };
const troubleLine = (t: (typeof trouble)[number]) => `คน: ${t.who} · คำสั่ง: ${t.r.req} · HTTP ${t.r.status} · ตอบ: ${t.r.text} · (ยิงหลังข้อ ${t.after}) — น่าจะเป็นเหตุภายนอกบนฐานร่วม · ถ้ารันซ้ำแล้วล้มข้อเดิม = บั๊กจริง`;
const stumbles: string[] = [];
/** ลองใหม่เฉพาะคำขอที่ฐานสะดุด (อ่าน 3 ครั้ง · คำสั่ง 2 ครั้ง) และพิมพ์ทุกครั้ง · คำตอบจริงทุกแบบส่งต่อทันที ไม่มีการลองใหม่ */
const steady = (label: string, call: Call, log: (x: string) => void = (x) => { stumbles.push(x); console.log(`  ⚠️ ฐานสะดุด (ลองใหม่): ${x}`); }): Call => async (m, p, b) => {
  const failed = new Set<Res>();
  for (let i = 1; ; i++) {
    const r = await call(m, p, b);
    if (!stumbled(r)) { for (let k = trouble.length - 1; k >= 0; k--) if (failed.has(trouble[k]!.r)) trouble.splice(k, 1); return r; }
    failed.add(r);
    log(`${label} · ${r.req} · ครั้งที่ ${i} · HTTP ${r.status} · ${r.text}`);
    if (i >= (m === "GET" ? 3 : 2)) return r;
    await new Promise((ok) => setTimeout(ok, 1_000 * i));
  }
};
type Bad = { kind: "ธงผิดจริง" | "ฐานสะดุดไม่หาย" | "อ่านจอไม่ได้"; who: string; flag: string; value: unknown; req: string; status: number | string; body: string };
const badOf = (who: string, flag: string, value: unknown, r: Res, kind: Bad["kind"] = stumbled(r) ? "ฐานสะดุดไม่หาย" : "ธงผิดจริง"): Bad => ({ kind, who, flag, value, req: r.req, status: r.status, body: r.text });
/** true ⇒ ไม่ 403 · false ⇒ 403 · ไม่มีธง / ตอบ ≥ 500 / ลองครบแล้วยังสะดุด = ไม่ผ่านเสมอไม่ว่าธงเป็นอะไร */
const judge = (who: string, flag: string, value: unknown, r: Res): Bad[] => (typeof value !== "boolean" || (value === true) === (r.status === 403) || r.status >= 500 || stumbled(r) ? [badOf(who, flag, value, r)] : []);
/** พิมพ์ทุกแถวเต็ม ๆ ไม่ตัด แล้วคืนสรุปจำนวนต่อชนิดให้บรรทัดผล */
const tell = (id: string, bad: Bad[]) => {
  for (const b of bad) console.log(`  ▸ [${id}] ${b.kind} · คน: ${b.who} · ธง: ${b.flag} = ${String(b.value)} · คำสั่ง: ${b.req} · HTTP ${b.status} · ตอบ: ${b.body}`);
  return Object.fromEntries([...new Set(bad.map((b) => b.kind))].map((k) => [k, bad.filter((b) => b.kind === k).length]));
};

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

  const KEY_NAME = new Map<string, string>();
  const mkKey = async (bundle: string) => { const k = await ak.createApiKey({ tenantId: T }, `${TAG} ${bundle}`, { scopes: expandBundles([bundle]), systemId: SYS, createdById: uid.owner }); KEY_IDS.push(k.id); KEY_NAME.set(k.rawKey, `คีย์ ${bundle}`); return k.rawKey as string; };
  const kAdmin = await mkKey("crm.admin");
  const [kRead, kOp] = [await mkKey("crm.readonly"), await mkKey("crm.operate")];

  // ═══ ผู้เรียก ═══
  let seq = 0, calls = 0;
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const shape = async (r: Response, req: string): Promise<Res> => { const text = await r.text(); let b: Any = null; try { b = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ } return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, hint: b?.error?.hint, text, headers: r.headers, req }; };
  const init = async (method: string, headers: Record<string, string>, body: unknown, idem?: string | null) => {
    if (++calls % 25 === 0) await cool();
    if (method !== "GET" && idem !== null) headers["idempotency-key"] = idem ?? `${TAG}-${++seq}`;
    if (body !== undefined && method !== "GET") headers["content-type"] = "application/json";
    return { method, headers, body: body === undefined || method === "GET" ? undefined : JSON.stringify(body) };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const app = async (name: string, method: string, path: string, body?: unknown, idem?: string | null, extra: Record<string, string> = {}) => noted(name, await shape(await gw[method](new Request(`http://x/api/mobile/v1/crm${path}`, await init(method, { authorization: `Bearer ${who[name]!.tok}`, "x-tenant-id": T, "x-shark-system": SYS, ...extra }, body, idem)), { params: Promise.resolve({ module: "crm", path: segs(path) }) }), `${method} ${path} (แอป)`));
  const rest = async (raw: string, method: string, path: string, body?: unknown) => noted(KEY_NAME.get(raw) ?? "คีย์", await shape(await v1[method](new Request(`http://x/api/v1/crm${path}`, await init(method, { authorization: `Bearer ${raw}` }, body)), { params: Promise.resolve({ path: segs(path) }) }), `${method} ${path} (คีย์)`));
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
    const mineX = { owner: uid.a!, teamId: TA, contact: cA, company: coA };
    const prove = async (label: string, raw: Call, me: string, x: typeof mineX = mineX) => {
      const call = steady(label, raw);
      const [own, row] = [{ owner: x.owner, teamId: x.teamId }, { ownerUserId: x.owner, teamId: x.teamId }];
      const [dO, dDel, dW] = [await copyDeal(dA, row), await copyDeal(dA, row), await copyDeal(dA, { ...row, kind: "WON", stageId: W.st["ชนะ"], closedAt: new Date() })];
      const [c, co] = [await mkContact({}, `ธง ${label} ${rand}`, own), await mkCo({}, `ธง ${label} ${rand}`, row)]; const cl = await mkContact({}, `ผูก ${label} ${rand}`, own);
      const aT = await mkAct({}, `งาน ${label}`, { dealId: dO, owner: me });
      const [g, gw0, gb, gc, gm, gco, ga, gp] = [await call("GET", `/deals/${dO}`), await call("GET", `/deals/${dW}`), await call("GET", "/deals/board"), await call("GET", `/contacts/${c}`), await call("GET", `/contacts/${cM}`), await call("GET", `/companies/${co}`), await call("GET", "/activities"), await call("GET", `/activities/calls/prompt?contactId=${c}`)];
      const can = (r: Res) => (r.data?.viewerCan ?? {}) as Record<string, boolean>; const bad: Bad[] = []; const flags: Record<string, unknown> = {}; const st: Record<string, number> = {};
      const keep = { ownerUserId: x.owner };
      const run = async (scr: string, page: Res, cmds: [string, () => Promise<Res>][]) => {
        if (page.status !== 200) { bad.push(badOf(label, `${scr}.*`, "ไม่มีธง", page, stumbled(page) ? "ฐานสะดุดไม่หาย" : "อ่านจอไม่ได้")); return; }
        const f = can(page) as Record<string, unknown>;
        for (const [k, fire] of cmds) { const r = await fire(); flags[`${scr}.${k}`] = f[k]; st[`${scr}.${k}`] = r.status; bad.push(...judge(label, `${scr}.${k}`, f[k], r)); }
      };
      const deal = `/deals/${dO}`;
      await Promise.all([
        run("deal", g, [
          ["move", () => call("PUT", `${deal}/stage`, { stageId: W.st["เสนอ"] })], ["completeTask", () => call("POST", `/activities/${aT}/complete`, {})], ["note", () => call("POST", "/activities", { type: "NOTE", title: "โน้ต", dealId: dO })],
          ["edit", () => call("PATCH", deal, { title: `แก้ ${rand}` })], ["reopen", () => call("POST", `${deal}/reopen`, { ...D })], ["lines", () => call("PUT", `${deal}/lines`, { lines: [{ name: "คอร์ส", qty: 1, unitPriceSatang: 100 }] })],
          ["quote", () => call("POST", `${deal}/quotation`, {})], ["invoice", () => call("POST", `${deal}/invoice`, {})], ["forecast", () => call("PATCH", deal, { forecastCategory: "COMMIT" })],
          ["changePipeline", () => call("PUT", `${deal}/pipeline`, { pipelineId: P2 })], ["reassign", () => call("PUT", `${deal}/owner`, keep)], ["delete", () => call("DELETE", `/deals/${dDel}`, { ...D })],
        ]),
        run("won", gw0, [["move", () => call("PUT", `/deals/${dW}/stage`, { stageId: W.st["แพ้"], lostReasonId: W.lr })], ["reopen", () => call("POST", `/deals/${dW}/reopen`, { ...D })]]),
        run("board", gb, [["create", () => call("POST", "/deals", { pipelineId: W.p, contactId: x.contact, title: `เปิด ${rand}` })]]),
        run("contact", gc, [
          ["update", () => call("PATCH", `/contacts/${c}`, { jobTitle: "ครู" })], ["linkCompany", () => call("PATCH", `/contacts/${cl}`, { companyId: x.company })], ["setLeadStatus", () => call("PUT", `/contacts/${c}/lead-status`, { leadStatus: "CONTACTED" })], ["setConsents", () => call("PUT", `/contacts/${c}/consents`, { channel: "EMAIL", granted: true })],
          ["setOwner", () => call("PUT", `/contacts/${c}/owner`, { userId: x.owner })], ["archive", () => call("POST", `/contacts/${c}/archive`, { ...D })], ["restore", () => call("POST", `/contacts/${c}/restore`, { ...D })],
        ]),
        // สมาชิกอยู่ทีม ก — คนทีมอื่นมองไม่เห็น
        gm.status === 404 && x !== mineX ? Promise.resolve() : run("member", gm, [["setConsents", () => call("PUT", `/contacts/${cM}/consents`, { channel: "SMS", granted: true })]]),
        run("company", gco, [
          ["update", () => call("PATCH", `/companies/${co}`, { industry: "ดำน้ำ" })], ["setOwner", () => call("PUT", `/companies/${co}/owner`, { userId: x.owner })], ["setParent", () => call("PUT", `/companies/${co}/parent`, { parentCompanyId: null })],
          ["archive", () => call("POST", `/companies/${co}/archive`, { ...D })], ["restore", () => call("POST", `/companies/${co}/restore`, { ...D })],
        ]),
      ]);
      // ธงตัวเดียวกันบนจออื่นต้องตรงกัน (รายการงาน · กระดาน · แผ่นบันทึกสาย)
      if (ga.status !== 200) bad.push(badOf(label, "activities.*", "ไม่มีธง", ga, stumbled(ga) ? "ฐานสะดุดไม่หาย" : "อ่านจอไม่ได้"));
      const pair: [string, Res, unknown, Res, unknown][] = [["activities.complete", ga, can(ga).complete, g, can(g).completeTask], ["activities.create", ga, can(ga).create, g, can(g).note], ["board.move", gb, can(gb).move, g, can(g).move], ...(gp.status === 200 ? [["prompt", gp, gp.data?.canUpdateContact, gc, can(gc).update] as [string, Res, unknown, Res, unknown]] : [])];
      for (const [k, r1, p, r2, q] of pair) if (r1.status === 200 && r2.status === 200 && (typeof p !== "boolean" || p !== q)) bad.push(badOf(label, `${k} (อีกจอ ${r2.req} = ${String(q)})`, p, r1));
      if (stumbled(gp) || (g.status === 200 && (gp.status === 403) !== (can(g).note === false))) bad.push(badOf(label, "prompt 403 = ไม่มีธง deal.note", can(g).note, gp));
      return { bad, flags, st };
    };
    { // ตัวเทียบของตัวตรวจเอง: สะดุดแล้วหาย = ผ่านพร้อมคำเตือน · ธงผิดจริงและของหลุด = จบที่ครั้งแรก ไม่ลองใหม่
      const fake = (...seqOf: [number, string?, string?][]) => { const c = { n: 0, call: (async (m: string, p: string) => { const [status, msg, code] = seqOf[Math.min(c.n++, seqOf.length - 1)]!; return { status, data: null, msg, code, text: `ตอบ ${status}`, headers: new Headers(), req: `${m} ${p}` }; }) as Call }; return c; };
      const go = async (value: unknown, m: string, ...q: [number, string?, string?][]) => { const f = fake(...q); const w: string[] = []; const res = await steady("เทียบ", f.call, (x) => w.push(x))(m, "/x"); return [f.n, w.length, judge("เทียบ", "x", value, res).map((b) => b.kind).join()]; };
      const LOST: [number, string, string] = [409, "ไม่รู้ผล", "idempotency_outcome_unknown"]; const VAGUE: [number, string] = [422, GENERIC_ACTION_FAILED];
      const got = [await go(true, "GET", [503], [422, GENERIC_ACTION_FAILED], [200]), await go(true, "PUT", [403], [200]), await go(false, "PUT", [200], [403]), await go(false, "PUT", [409], [403]), await go(false, "PUT", [422, "ยอดไม่ถูกต้อง"], [403]), await go(true, "PUT", [500], [200]), await go(undefined, "PUT", [200]), await go(false, "PUT", [503], [403]), await go(false, "PUT", [503]), await go(true, "GET", [503]), await go(true, "GET", VAGUE), await go(true, "PUT", VAGUE), await go(false, "PUT", VAGUE), await go(false, "PUT", LOST, [403]), await go(true, "PUT", LOST, [200]), await go(true, "PUT", LOST), await go(false, "PUT", LOST), await go(false, "PUT", [409, "มีคนแก้ไปแล้ว", "state_conflict"], [403])];
      chk("C7.2-S1.0", "ตัวตรวจธงแยกเหตุถูก: ลองใหม่เฉพาะฐานสะดุด (503 · 409 ไม่รู้ผล · 422 ข้อความกลาง) และเตือนทุกครั้ง · ธงไม่ตรงผล/500/ไม่มีธง = ล้มทันทีไม่ลองใหม่ · สะดุดไม่หาย = ล้มไม่ว่าธงเป็นอะไร", same(got, [[3, 2, ""], [1, 0, "ธงผิดจริง"], [1, 0, "ธงผิดจริง"], [1, 0, "ธงผิดจริง"], [1, 0, "ธงผิดจริง"], [1, 0, "ธงผิดจริง"], [1, 0, "ธงผิดจริง"], [2, 1, ""], [2, 2, "ฐานสะดุดไม่หาย"], [3, 3, "ฐานสะดุดไม่หาย"], [3, 3, "ฐานสะดุดไม่หาย"], [2, 2, "ฐานสะดุดไม่หาย"], [2, 2, "ฐานสะดุดไม่หาย"], [2, 1, ""], [2, 1, ""], [2, 2, "ฐานสะดุดไม่หาย"], [2, 2, "ฐานสะดุดไม่หาย"], [1, 0, "ธงผิดจริง"]]), got);
      // ตัวบอกเหตุของข้อนอกกลุ่มธง: สะดุดแล้วหาย = ไม่จด · ไม่หาย = จดคน/คำสั่ง/HTTP/คำตอบ · คำตอบจริง = ไม่จด
      const had = trouble.splice(0); const via = (f: { call: Call }): Call => async (m, p, b) => noted("คนเทียบ", await f.call(m, p, b));
      await steady("เทียบ", via(fake(VAGUE, [200])), () => undefined)("GET", "/หาย"); await via(fake([403]))("PUT", "/จริง"); const none = trouble.length; await via(fake(VAGUE))("PUT", "/ค้าง"); await via(fake(LOST))("PUT", "/ไม่รู้ผล"); const lines = trouble.splice(0).map(troubleLine); trouble.push(...had);
      chk("C7.2-S1.14", "ข้อนอกกลุ่มธงที่ล้มบอกคำขอที่สะดุด (คน · คำสั่ง · HTTP · คำตอบ · น่าจะเป็นเหตุภายนอกบนฐานร่วม) · คำขอที่ลองใหม่แล้วหายและคำตอบจริงไม่ถูกอ้าง", none === 0 && lines.length === 2 && ["คน: คนเทียบ", "PUT /ค้าง", "HTTP 422", "ตอบ: ตอบ 422", "น่าจะเป็นเหตุภายนอกบนฐานร่วม"].every((x) => lines[0]!.includes(x)) && lines[1]!.includes("PUT /ไม่รู้ผล · HTTP 409"), { none, lines });
    }
    const seenBy: Record<string, { bad: Bad[]; flags: Record<string, unknown>; st: Record<string, number> }> = {};
    for (const [n, call, me] of [["owner", by("owner"), uid.owner], ["mgr", by("mgr"), uid.mgr], ["a", by("a"), uid.a], ["ax", by("ax"), uid.ax], ["fin", by("fin"), uid.fin], ["ro", by("ro"), uid.ro], ["คีย์ admin", key(kAdmin), uid.owner], ["คีย์ operate", key(kOp), uid.owner], ["คีย์ readonly", key(kRead), uid.owner]] as [string, Call, string][]) seenBy[n] = await prove(n, call, me);
    const bad = Object.values(seenBy).flatMap((x) => x.bad); const vals = (n: string) => Object.values(seenBy[n]!.flags); const nf = vals("owner").length;
    chk("C7.2-S1.1", `ธงทุกตัว (${nf} ธง × 9 ผู้เรียก) ตรงกับผลจริง: true = คำสั่งไม่ตอบ 403 · false = ตอบ 403 (เจ้าของ ผู้จัดการ พนักงานมี/ไม่มีสิทธิ์ คีย์ API 3 ชุด)`, bad.length === 0, tell("C7.2-S1.1", bad));
    chk("C7.2-S1.2", "ตัวเทียบ: เจ้าของได้ true ทุกธง · คนอ่านอย่างเดียวและคีย์อ่านอย่างเดียวได้ false ทุกธง · พนักงานได้ทั้งสองแบบ", vals("owner").every((v) => v === true) && vals("ro").every((v) => v === false) && vals("คีย์ readonly").every((v) => v === false) && vals("a").includes(true) && vals("a").includes(false), { o: seenBy.owner!.flags, a: seenBy.a!.flags });
    const f = (n: string, k: string) => seenBy[n]!.flags[k];
    chk("C7.2-S1.3", "กฎที่ไม่ใช่แค่คีย์: ดีลที่ปิดแล้วพนักงานย้าย/เปิดใหม่ไม่ได้แม้มีทุกคีย์ · ใบแจ้งหนี้ต้องมีสิทธิ์บัญชี · ความยินยอมของสมาชิกต้องมีสิทธิ์สมาชิก และคีย์ CRM แตะไม่ได้", f("ax", "deal.move") === true && f("ax", "won.move") === false && f("ax", "won.reopen") === false && f("mgr", "won.move") === true && f("a", "deal.quote") === true && f("a", "deal.invoice") === false && f("fin", "deal.invoice") === true && f("a", "contact.setConsents") === true && f("a", "member.setConsents") === false && f("fin", "member.setConsents") === true && f("คีย์ admin", "member.setConsents") === false, { ax: seenBy.ax!.flags, a: seenBy.a!.flags, fin: seenBy.fin!.flags, k: seenBy["คีย์ admin"]!.flags });
    // ร้านนี้ไม่มีระบบบัญชี (ออกเอกสารไม่ได้) และดีลที่ยังเปิดไม่มีอะไรให้เปิดใหม่ ⇒ สามธงนี้ไม่ได้ 200
    const notDone = Object.entries(seenBy.owner!.st).filter(([k, v]) => !["deal.reopen", "deal.quote", "deal.invoice"].includes(k) && !(v >= 200 && v < 300));
    chk("C7.2-S1.7", "ธง true ของเจ้าของ = คำสั่งทำสำเร็จจริง (2xx) ไม่ใช่แค่ไม่ใช่ 403 · ยกเว้นออกเอกสารบัญชีและเปิดดีลที่ยังเปิดอยู่", notDone.length === 0, notDone);
    // มีทุกคีย์ยกเว้นทีละคีย์: ธงที่ดับต้องเป็นของคำสั่งที่ใช้คีย์นั้นจริง
    const bad2: Bad[] = []; const dark: string[] = []; const off: Record<string, string[]> = {};
    for (const k of ["crm.deal.move", "crm.deal.create", "crm.deal.update", "crm.deal.lines", "crm.deal.quote", "crm.deal.forecast", "crm.deal.delete", "crm.deal.reassign", "crm.activity.create", "crm.activity.complete", "crm.contact.update", "crm.contact.delete", "crm.company.update", "crm.company.delete"]) {
      const { [k]: _k, ...less } = ALLK; await setPerms("v", less); const r = await prove(`ขาด ${k}`, by("v"), uid.v!); bad2.push(...r.bad);
      off[k] = Object.keys(r.flags).filter((x) => r.flags[x] === false && f("ax", x) === true); if (off[k]!.length === 0) dark.push(k);
    }
    // L5: แก้ลูกค้าได้แต่ผูกบริษัทไม่ได้ (ขาดคีย์แก้บริษัท) — ธงแยกกัน และการแก้ที่มีบริษัทเดิมส่งกลับมาด้วยไม่โดน 403
    { const { ["crm.company.update"]: _u, ...less } = ALLK; await setPerms("v", less); const c = await mkContact({}, `ธงบริษัท ${rand}`, { ...own, companyId: coA }); const vc = (await app("v", "GET", `/contacts/${c}`)).data?.viewerCan; const r = [await app("v", "PATCH", `/contacts/${c}`, { jobTitle: "ครู", companyId: coA }), await app("v", "PATCH", `/contacts/${c}`, { jobTitle: "ช่าง", companyId: null })];
      chk("C7.2-S1.8", "แก้ลูกค้าได้แต่ผูกบริษัทไม่ได้: update = true · linkCompany = false · ส่งบริษัทเดิมกลับมา = 200 · เปลี่ยนบริษัท = 403 ไม่มีช่องไหนถูกเขียน", vc?.update === true && vc?.linkCompany === false && r[0]!.status === 200 && r[1]!.status === 403 && (await contactOf(c)).jobTitle === "ครู", [vc, r.map(why)]); }
    await setPerms("v", ALLK);
    chk("C7.2-S1.4", "พนักงานที่ขาดคีย์ทีละตัว (14 คีย์): ธงดับตรงกับคำสั่งที่ตอบ 403 จริง และแต่ละคีย์ดับธงอย่างน้อยหนึ่งตัว", bad2.length === 0 && dark.length === 0, { เหตุ: tell("C7.2-S1.4", bad2), คีย์ที่ไม่มีธงดับ: dark, off });
    const far = [await app("a", "GET", `/deals/${dH}`), await app("a", "GET", `/contacts/${cH}`), await app("a", "GET", `/companies/${coH}`)];
    chk("C7.2-S1.5", "คนนอกทีมเปิดรายตัว = 404 ไม่ได้ธง", far.every((r) => r.status === 404 && !r.text.includes("viewerCan")), far.map(why));
    // เห็นของคนอื่นไหม — เทียบกับรายการจริง
    const cX = await mkContact({}, `ของเพื่อน ${rand}`, { owner: uid.ax!, teamId: TA }); const dX = await mkDeal({}, W, `ของเพื่อน ${rand}`, cX, { owner: uid.ax, teamId: TA }); const coX = await mkCo({}, `ของเพื่อน ${rand}`, { ownerUserId: uid.ax, teamId: TA });
    const cS = await mkContact({}, `ของคนเดียว ${rand}`, { owner: uid.solo! }); const see: Record<string, Any> = {};
    for (const n of ["owner", "mgr", "a", "solo"]) { const [b, c, co] = [await app(n, "GET", "/deals/board"), await app(n, "GET", "/contacts?take=100"), await app(n, "GET", "/companies?take=100")]; see[n] = { flag: [b.data?.viewerCan?.seesOthers, c.data?.seesOthers, co.data?.seesOthers], real: [b.text.includes(dX), c.text.includes(cX), co.text.includes(coX)], own: c.text.includes(cS) }; }
    chk("C7.2-S1.6", "seesOthers ตรงกับที่เห็นจริง: เจ้าของ/ผู้จัดการ/คนในทีม = true และมีของเพื่อนในรายการ · คนไม่มีทีม = false และเห็นแค่ของตัวเอง", ["owner", "mgr", "a"].every((n) => same(see[n].flag, [true, true, true]) && same(see[n].real, [true, true, true])) && same(see.solo.flag, [false, false, false]) && same(see.solo.real, [false, false, false]) && see.solo.own, see);
    // L6: ทีมที่มีคนเดียว — ไม่มีของคนอื่น = false · ทีมมีของที่ไม่มีผู้ดูแล = true (ไม่บอก = หาไม่เจอ)
    const T1 = await team(T, "ทีมเดี่ยว", ["solo"]); const mine1 = { ownerUserId: uid.solo, teamId: T1 }; await mkCo({}, `ทีมเดี่ยว ${rand}`, mine1); await P.crmContact.update({ where: { id: cS }, data: { teamId: T1 } });
    const flag1 = async () => [(await app("solo", "GET", `/deals/board?pipelineId=${W.p}`)).data?.viewerCan?.seesOthers, (await app("solo", "GET", "/contacts?take=100")).data?.seesOthers, (await app("solo", "GET", "/companies?take=100")).data?.seesOthers];
    const f0 = await flag1(); const free = { owner: null, teamId: T1 }; const [cF, coF] = [await mkContact({}, `ไม่มีผู้ดูแล ${rand}`, free), await mkCo({}, `ไม่มีผู้ดูแล ${rand}`, { ownerUserId: null, teamId: T1 })]; const dF = await copyDeal(dA, { contactId: cF, ownerUserId: null, teamId: T1 }); const f1 = await flag1(); const seen1 = [(await app("solo", "GET", "/deals/board")).text.includes(dF), (await app("solo", "GET", "/contacts?take=100")).text.includes(cF), (await app("solo", "GET", "/companies?take=100")).text.includes(coF)];
    await P.crmDeal.delete({ where: { id: dF } }); const f2 = await flag1(); await P.teamMember.deleteMany({ where: { teamId: T1 } });
    chk("C7.2-S1.9", "ทีมที่มีตัวเองคนเดียว: seesOthers = false ทั้งสามรายการ · มีของทีมที่ไม่มีผู้ดูแล = true และเห็นจริง · คิดแยกรายการ (ลบดีล = เฉพาะดีลกลับเป็น false)", same(f0, [false, false, false]) && same(f1, [true, true, true]) && same(seen1, [true, true, true]) && same(f2, [false, true, true]), { f0, f1, seen1, f2 });

    // ── กลุ่มที่ผู้ตรวจอิสระพิสูจน์ไว้ (C2b-review ข้อ 1) — เข้าชุดถาวร ──
    const lead = await prove("หัวหน้าทีม ข", by("lead"), uid.lead!, { owner: uid.b!, teamId: TEAMB, contact: cH, company: coH });
    chk("C7.2-S1.10", "หัวหน้าทีมกับของลูกทีม: ทุกธงตรงกับผลจริง", lead.bad.length === 0 && lead.flags["deal.move"] === true && lead.flags["won.reopen"] === false, { เหตุ: tell("C7.2-S1.10", lead.bad), flags: lead.flags });
    const units = (ids: string[]) => P.membership.updateMany({ where: { tenantId: T, userId: { in: [uid.mgr, uid.a, uid.fin] } }, data: { unitAccess: ids } });
    await units([`unit-${rand}`]); const lim: Bad[] = [];
    for (const n of ["mgr", "a", "fin"]) lim.push(...(await prove(`จำกัดสาขา ${n}`, by(n), uid[n]!)).bad);
    await P.team.update({ where: { id: TEAMB }, data: { unitIds: [`unit-other-${rand}`] } });
    const far1 = steady("จำกัดสาขา mgr", by("mgr")); const [ub, uc, ud, ut, ua] = [await far1("GET", "/deals/board"), await far1("GET", "/companies?take=100"), await far1("GET", `/deals/${dH}`), await far1("GET", `/activities?dealId=${dH}`), await far1("GET", "/activities?take=100")];
    await P.team.update({ where: { id: TEAMB }, data: { unitIds: [] } }); await units([]);
    chk("C7.2-S1.11", "จำกัดสาขา (ผู้จัดการ · พนักงาน · พนักงานบัญชี): ทุกธงตรงกับผลจริง", lim.length === 0, tell("C7.2-S1.11", lim));
    // ของหลุด = ข้อของตัวเอง: ดูเนื้อคำตอบแรกที่ได้จริง ไม่มีการลองใหม่เมื่อเจอของต่างสาขา
    const out1: Bad[] = [["กระดาน", ub, dH] as const, ["บริษัท", uc, coH] as const, ["งาน", ua, aH] as const].flatMap(([k, r, id]) => (r.text.includes(id) ? [badOf("mgr", `ของต่างสาขาหลุดใน${k} (${id})`, "ต้องไม่มี", r, "ธงผิดจริง")] : r.status !== 200 ? [badOf("mgr", `${k} อ่านไม่ได้ จึงพิสูจน์ไม่ได้`, "ต้อง 200", r, stumbled(r) ? "ฐานสะดุดไม่หาย" : "อ่านจอไม่ได้")] : []));
    for (const [k, r] of [["ดีล", ud], ["งานของดีล", ut]] as const) if (r.status !== 404) out1.push(badOf("mgr", `เปิด${k}ต่างสาขา`, "ต้อง 404", r, stumbled(r) ? "ฐานสะดุดไม่หาย" : "ธงผิดจริง"));
    chk("C7.2-S1.13", "จำกัดสาขา: ของทีมต่างสาขาไม่หลุดในกระดาน/บริษัท/งาน และเปิดรายตัว = 404", out1.length === 0, tell("C7.2-S1.13", out1));
    const pol = await P.crmVisibilityPolicy.create({ data: { tenantId: T, systemId: SYS, role: "STAFF", pipelineId: W.p, entity: "DEAL", visibility: "OWN" } });
    const dY = await copyDeal(dX, { pipelineId: P2, stageId: ((await P.crmStage.findFirst({ where: { pipelineId: P2 } })) as Any).id });
    const aS = steady("นโยบายสาย", by("a")); const [p1, p2, pf] = [await aS("GET", `/deals/board?pipelineId=${W.p}`), await aS("GET", `/deals/board?pipelineId=${P2}`), await aS("GET", `/activities?dealId=${dX}`)]; const po = await prove("นโยบายสาย", by("a"), uid.a!);
    await P.crmVisibilityPolicy.delete({ where: { id: pol.id } }); await P.crmDeal.delete({ where: { id: dY } });
    chk("C7.2-S1.12", "นโยบายราย pipeline (สายหลัก = เห็นเฉพาะของตัวเอง): seesOthers และรายการแยกตามสาย · ดีลที่ถูกบัง = 404 · ทุกธงตรงกับผลจริง", p1.data?.viewerCan?.seesOthers === false && !p1.text.includes(dX) && p2.data?.viewerCan?.seesOthers === true && p2.text.includes(dY) && pf.status === 404 && po.bad.length === 0, { b: [[why(p1), p1.data?.viewerCan], [why(p2), p2.data?.viewerCan]], pf: why(pf), เหตุ: tell("C7.2-S1.12", po.bad) });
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


  const sensitive = (on: boolean) => P.memberField.updateMany({ where: { tenantId: T, systemId: SYS, objectKey: "contact", key: { in: ["phone", "email"] }, isSystem: true }, data: { sensitive: on } });
  const { runCrmTool: tool, dispatchCrmKind } = (await import("@/lib/modules/crm/api/tools" as string)) as Any;
  const asPerson = (n: string) => ({ tenantId: T, systemId: SYS, userId: uid[n], role: who[n]!.role, unitAccess: ["*"], permissions: who[n]!.permissions });

  // ════════════════════════════ 3 ตัวเลขบริษัทที่คนเปิดเห็น ════════════════════════════
  {
    const coS = await mkCo({}, `ยอด ${rand}`, { ownerUserId: uid.a, teamId: TA });
    for (const c of [cA, cH]) await companies.addContact(cx(), act("owner"), coS, { contactId: c });
    const d1 = await copyDeal(dA, { companyId: coS, valueSatang: 100_000, kind: "OPEN" }); await copyDeal(dA, { companyId: coS, valueSatang: 5_000, kind: "WON", stageId: W.st["ชนะ"], closedAt: new Date() }); await copyDeal(dH, { companyId: coS, valueSatang: 7_777_700 });
    const row = async (call: Call) => ((await call("GET", `/companies?take=100&q=${encodeURIComponent(`ยอด ${rand}`)}`)).data?.items as Any[])?.find((x) => x.id === coS)?.seen;
    const [sa, so, sr, sk] = [await row(by("a")), await row(by("owner")), await row(by("ro")), await row(key(kAdmin))]; const mineS = { contactCount: 1, openDealCount: 1, openValueSatang: 100_000 }; const allS = { contactCount: 2, openDealCount: 2, openValueSatang: 7_877_700 };
    chk("C7.2-S3.1", "รายชื่อบริษัท: จำนวนคน/ดีลเปิด/ยอดเปิด นับเฉพาะที่คนเปิดเห็น (คนและดีลของทีมอื่นไม่อยู่ในตัวเลข) · เจ้าของและคีย์ผู้ดูแลได้ทั้งหมด", same(sa, mineS) && same(sr, mineS) && same(so, allS) && same(sk, allS), { sa, so, sr, sk, d1 });
    const [ga, go] = [await app("a", "GET", `/companies/${coS}`), await app("owner", "GET", `/companies/${coS}`)]; await sensitive(true); const gs = await app("a", "GET", `/companies/${coS}`); await sensitive(false);
    chk("C7.2-S3.2", "บริษัทรายตัว: ยอดดีลเปิดและเบอร์คนในบริษัทเท่าที่คนเปิดเห็น · เบอร์อ่อนไหว = ปิด", ga.data?.kpis?.openValueSatang === 100_000 && go.data?.kpis?.openValueSatang === 7_877_700 && ga.data.contacts.length === 1 && ga.data.contacts[0].phone === PHONE && go.data.contacts.length === 2 && go.data.contacts.every((x: Any) => x.phone) && !leak(ga) && gs.status === 200 && !gs.text.includes(PHONE.slice(3)) && /x/.test(gs.data.contacts[0].phone), { ga: [ga.data?.kpis, ga.data?.contacts], gs: gs.data?.contacts });
    const web = await companies.listCompanies(cx(SYS, "a"), act("a"), {}); const web3 = await companies.getCompany360(cx(SYS, "a"), act("a"), coS);
    chk("C7.2-S3.3", "ผลของบริการที่หน้าเว็บใช้ไม่เปลี่ยนรูป (ไม่มีช่อง seen · ยอดเปิด · เบอร์)", web.items.every((x: Any) => !("seen" in x)) && !("openValueSatang" in web3.kpis) && web3.contacts.every((x: Any) => !("phone" in x)), Object.keys(web3.kpis));
  }

  // ════════════════════════════ 5 ที่เก็บเข้าคลัง ════════════════════════════
  {
    const [c1, cz, co1, coz] = [await mkContact({}, `คลัง ${rand}`, own), await mkContact({}, `คลังทีมอื่น ${rand}`, hid), await mkCo({}, `คลัง ${rand}`, { ownerUserId: uid.a, teamId: TA }), await mkCo({}, `คลังทีมอื่น ${rand}`, hidOwner())];
    for (const id of [c1, cz]) await contacts.archiveContact(cx(), act("owner"), id, D); for (const id of [co1, coz]) await companies.archiveCompany(cx(), act("owner"), id, D);
    const bad: Any[] = [];
    for (const [base, mineId, farId, liveId] of [["/contacts", c1, cz, cA], ["/companies", co1, coz, coA]] as const) for (const sort of ["", "&sort=name", "&sort=-createdAt"]) {
      if (base === "/companies" && !sort) continue;
      const [plain, all, only, ow] = [await app("a", "GET", `${base}?take=100${sort}`), await app("a", "GET", `${base}?take=100&includeArchived=true${sort}`), await app("a", "GET", `${base}?take=100&archivedOnly=true${sort}`), await app("owner", "GET", `${base}?take=100&archivedOnly=true${sort}`)];
      const has = (r: Res, id: string) => ((r.data?.items ?? []) as Any[]).some((x) => x.id === id);
      if (has(plain, mineId) || !has(all, mineId) || !has(all, liveId) || !has(only, mineId) || has(only, liveId) || [all, only].some((r) => has(r, farId)) || !has(ow, farId) || !(only.data?.items as Any[])?.every((x) => x.archivedAt)) bad.push([base, sort, [plain, all, only, ow].map((r) => [r.status, r.data?.items?.length])]);
    }
    chk("C7.2-S5.1", "รายการที่เก็บเข้าคลัง: ปกติไม่โผล่ · includeArchived รวม · archivedOnly เฉพาะที่เก็บ · ของทีมอื่นยังมองไม่เห็น (ทุกทางเรียงลำดับ)", bad.length === 0, bad);
    const back = [await app("mgr", "POST", `/contacts/${c1}/restore`, { ...D }), await app("mgr", "POST", `/companies/${co1}/restore`, { ...D })]; const after = await app("a", "GET", "/contacts?take=100&archivedOnly=true");
    chk("C7.2-S5.2", "กู้คืนจากรายการนั้นแล้วหายจากรายการที่เก็บ", back.every((r) => r.status === 200) && !after.text.includes(c1), back.map(why));
  }

  // ════════════════════════════ 6 เพิ่มบริษัทที่ชื่อคล้ายกัน ════════════════════════════
  {
    const nm = `ร้านดำน้ำทะเลใต้${rand}`; const base = await mkCo({}, nm, { ownerUserId: uid.a, teamId: TA }); const far = await mkCo({}, `โรงแรมริมหาด${SECRET}`, hidOwner()); const count = () => P.crmCompany.count({ where: { tenantId: T } });
    const post = (b: Any) => app("a", "POST", "/companies", b); const n0 = await count(); const look = await post({ name: nm, force: false }); const n1 = await count();
    chk("C7.2-S6.1", "force: false เจอชื่อคล้ายกัน = ยังไม่เพิ่ม (created false · ไม่มีแถวใหม่) พร้อมชื่อบริษัทที่คล้าย", look.status === 200 && look.data.created === false && look.data.companyId === null && look.data.company === null && look.data.candidates.some((x: Any) => x.companyId === base && x.name === nm && x.reason === "NAME") && n1 === n0, look.data);
    const [yes, plain, none, hiddenSame] = [await post({ name: nm, force: true }), await post({ name: nm }), await post({ name: `ไม่ซ้ำใคร ${randomBytes(6).toString("hex")}`, force: false }), await post({ name: `โรงแรมริมหาด${SECRET}`, force: false })];
    chk("C7.2-S6.2", "force: true และไม่ส่ง force = เพิ่มพร้อม candidates เหมือนเดิม · ไม่มีที่คล้าย + force: false = เพิ่ม · ที่คล้ายแต่ของทีมอื่น = ไม่บอกว่ามี", [yes, plain].every((r) => r.data?.created === true && r.data.candidates.length > 0) && none.data?.created === true && hiddenSame.data?.created === true && hiddenSame.data.candidates.length === 0 && !hiddenSame.text.includes(far), [yes, plain, none, hiddenSame].map((r) => [r.status, r.data?.created, r.data?.candidates]));
    const card = await tool(asPerson("a"), "crm_create_company", { name: nm, force: false }); const n2 = await count(); const said = await dispatchCrmKind({ ...asPerson("a"), proposalId: `${TAG}-co` }, card.kind, card.payload);
    chk("C7.2-S6.3", "เลขา: การ์ดบอกว่าจะยังไม่เพิ่มถ้ามีชื่อคล้าย · กดยืนยันแล้วไม่ได้เพิ่ม = ไม่บอกว่าเรียบร้อย", /ถ้ามีบริษัทชื่อคล้ายกันจะยังไม่เพิ่ม/.test(card.summary) && !/force/.test(card.summary) && /ยังไม่ได้เพิ่ม/.test(said) && !/เรียบร้อย/.test(said) && (await count()) === n2, { s: card.summary, said });
  }

  // ════════════════════════════ 7 ความยินยอม ════════════════════════════
  {
    const c = await mkContact({}, `ยินยอม ${rand}`, own); const view = async (n: string, id: string) => (await app(n, "GET", `/contacts/${id}`)).data?.consent; const ch = (v: Any, k: string) => { const x = v?.channels?.find((y: Any) => y.channel === k); return { granted: x?.granted, at: x?.at }; };
    const v0 = await view("a", c); await app("a", "PUT", `/contacts/${c}/opt-out`, { optOut: true, source: "STAFF" }); const v1 = await view("a", c); await app("a", "PUT", `/contacts/${c}/opt-out`, { optOut: false, source: "STAFF" }); const v2 = await view("a", c);
    chk("C7.2-S7.1", "ลูกค้ารายคนบอกแถวข่าวสารล่าสุด (มี/ไม่มี · ที่มา · เวลา): ไม่เคย = null · ขอไม่รับ = false · กลับมารับ = true", v0?.marketing === null && v1?.marketing?.granted === false && v1.marketing.source === "STAFF" && !!v1.marketing.at && v2?.marketing?.granted === true && v2.marketing.at > v1.marketing.at, [v0?.marketing, v1?.marketing, v2?.marketing]);
    const story = async (n: string, id: string, k: string, rowsOf: () => Promise<number>) => {
      const put = (granted: boolean, expected?: Any) => app(n, "PUT", `/contacts/${id}/consents`, { channel: k, granted, ...(expected ? { expected } : {}) });
      const e0 = ch(await view(n, id), k); const first = await put(true, e0); const e1 = ch(await view(n, id), k); const off = await put(false, e1); const on = await put(true, { granted: false, at: off.data?.at }); const r0 = await rowsOf();
      // คำขอเก่าที่ค้างในเครือข่ายมาถึงทีหลัง: ค่าเดิมเท่ากับค่าปัจจุบัน (ยินยอม) แต่คนละครั้ง
      const late = await put(false, e1); const late2 = await put(true, e0); const r1 = await rowsOf(); const now = ch(await view(n, id), k); const race = await Promise.all([put(false, now), put(false, now)]); const old = await put(true);
      return { ok: e0.granted === null && [first, off, on, old].every((r) => r.status === 200 && r.data.at) && first.data.at === e1.at && [late, late2].every((r) => r.status === 409 && r.code === "state_conflict" && r.hint === "current: granted") && r0 === r1 && now.granted === true && race.map((r) => r.status).sort().join() === "200,409", d: { e0, e1, s: [first, off, on, late, late2, ...race, old].map((r) => ({ ...why(r), h: r.hint, at: r.data?.at })), r0, r1, now } };
    };
    const crm = await story("a", c, "EMAIL", () => P.crmContactConsent.count({ where: { contactId: c } }));
    chk("C7.2-S7.2", "ความยินยอมพร้อม expected (ค่า + เวลาที่เห็น): ตรง = บันทึก · คำขอเก่าที่มาถึงทีหลังแม้ค่าบังเอิญเท่ากัน = 409 ไม่มีแถวใหม่ · ยิงพร้อมกัน = ได้ทางเดียว · ไม่ส่ง expected = เหมือนเดิม", crm.ok, crm.d);
    const memId = (await contactOf(cM)).memberCustomerId as string; const mem = await story("mgr", cM, "LINE", async () => (await P.memberConsent.findFirst({ where: { customerId: memId, channel: "LINE" } }))?.updatedAt?.getTime() ?? 0);
    chk("C7.2-S7.3", "ลูกค้าที่ผูกสมาชิก: กติกาเดียวกันที่ความยินยอมของสมาชิก · ไม่มีแถวฝั่ง CRM · มีบันทึกตรวจสอบของสมาชิก", mem.ok && (await P.crmContactConsent.count({ where: { contactId: cM, channel: "LINE" } })) === 0 && (await P.auditLog.count({ where: { tenantId: T, action: "member.privacy.consent", targetId: memId } })) >= 4, mem.d);
    const card = await tool(asPerson("mgr"), "crm_set_contact_consent", { contactId: c, channel: "SMS", granted: true, expected: { granted: null } });
    chk("C7.2-S7.4", "เลขา: การ์ดความยินยอมบอกเงื่อนไขเป็นไทย เป้าหมายจริงมาก่อนค่าที่พิมพ์ · คำตอบถึงผู้เรียกไม่มีชื่อลูกค้า", card.mode === "propose" && /บันทึกเฉพาะเมื่อสถานะยังเป็น "ยังไม่เคยบันทึก"/.test(card.summary) && card.summary.split("\n")[1]?.includes(`ยินยอม ${rand}`) && !card.publicHead.includes(rand) && !/expected/.test(card.summary), card);
  }

  // ════════════════════════════ 8 กระดาน ════════════════════════════
  {
    const w8 = await world(T, SYS, "owner", "กระดาน"); await P.crmPipeline.update({ where: { id: W.p }, data: { isDefault: true } }); const q = `?pipelineId=${w8.p}`;
    const month0 = new Date(Date.UTC(new Date(Date.now() + 7 * 3_600_000).getUTCFullYear(), new Date(Date.now() + 7 * 3_600_000).getUTCMonth(), 1) - 7 * 3_600_000);
    const mk = (from: string, x: Any) => copyDeal(from, { pipelineId: w8.p, stageId: w8.st["เริ่ม"], kind: "OPEN", companyId: null, ...x }); const won = { kind: "WON", stageId: w8.st["ชนะ"] };
    const o1 = await mk(dA, { valueSatang: 1_000 }); await mk(dA, { valueSatang: 2_000, stageId: w8.st["เสนอ"] }); await mk(dH, { valueSatang: 500_000 });
    const w1 = await mk(dA, { ...won, valueSatang: 70, wonValueSatang: 90, closedAt: new Date(month0.getTime() + 1000) }); await mk(dA, { ...won, valueSatang: 7, wonValueSatang: null, closedAt: new Date() }); await mk(dA, { ...won, valueSatang: 40_000, closedAt: new Date(month0.getTime() - 1000) }); await mk(dH, { ...won, valueSatang: 600_000, closedAt: new Date() });
    const [a1, ow, only] = [await app("a", "GET", `/deals/board${q}`), await app("owner", "GET", `/deals/board${q}`), await app("owner", "GET", `/deals/board${q}&owner=${uid.b}`)];
    chk("C7.2-S8.1", "กระดานมียอดดีลเปิดทั้งสาย + ยอดชนะเดือนนี้ (ปฏิทินไทย · มูลค่าที่ชนะ) เท่าที่คนเปิดเห็น · ตัวกรองมีผลกับยอดด้วย · เดือนก่อนไม่นับ", same(a1.data?.totals, { openCount: 2, openSumSatang: 3_000, wonThisMonthCount: 2, wonThisMonthSatang: 97 }) && same(ow.data?.totals, { openCount: 3, openSumSatang: 503_000, wonThisMonthCount: 3, wonThisMonthSatang: 600_097 }) && same(only.data?.totals, { openCount: 1, openSumSatang: 500_000, wonThisMonthCount: 1, wonThisMonthSatang: 600_000 }), [a1.data?.totals, ow.data?.totals, only.data?.totals]);
    const hidden = await mkAct({}, `ลับของเพื่อน ${rand}`, { dealId: o1, owner: uid.b, type: "TASK" }); await P.crmActivity.update({ where: { id: hidden }, data: { dueAt: new Date(day(-5)) } });
    const late = await mkAct({}, `ช้ากว่า ${rand}`, { dealId: o1, owner: uid.a }); await P.crmActivity.update({ where: { id: late }, data: { dueAt: new Date(day(3)) } }); const near = await mkAct({}, `นัดใกล้ ${rand}`, { dealId: o1, owner: uid.a, type: "MEETING" }); await P.crmActivity.update({ where: { id: near }, data: { dueAt: null, startAt: new Date(day(1)), doneAt: null } });
    const card = (r: Res, id: string) => ((r.data?.columns ?? []) as Any[]).flatMap((x) => x.cards).find((x: Any) => x.id === id); const [b2, b3, li] = [await app("a", "GET", `/deals/board${q}`), await app("owner", "GET", `/deals/board${q}`), await app("a", "GET", `/deals${q}&take=100`)]; const inList = (id: string) => (li.data?.items as Any[]).find((x) => x.id === id);
    chk("C7.2-S8.2", "การ์ดมีวันที่ปิด + งานนัดถัดไปที่เร็วสุดเท่าที่คนเปิดเห็น (กระดานและรายการเหมือนกัน) · งานของเพื่อนไม่หลุด · เจ้าของเห็นงานนั้น", card(b2, o1)?.nextActivity?.id === near && card(b2, o1).nextActivity.type === "MEETING" && !b2.text.includes("ลับของเพื่อน") && card(b3, o1)?.nextActivity?.id === hidden && card(b2, o1).closedAt === null && !!card(b2, w1)?.closedAt && same(inList(o1)?.nextActivity, card(b2, o1).nextActivity) && inList(w1)?.closedAt === card(b2, w1).closedAt && inList(w1)?.nextActivity === null, { a: card(b2, o1), o: card(b3, o1)?.nextActivity, w: card(b2, w1) });
    const base = Object.fromEntries(Object.entries((await P.crmDeal.findUnique({ where: { id: o1 } })) as Any).filter(([k, v]) => k !== "id" && v !== null)); const t0 = new Date();
    await P.crmDeal.createMany({ data: Array.from({ length: 75 }, (_, i) => ({ ...base, stageId: w8.st["เสนอ"], title: `ยาว ${i}`, stageEnteredAt: new Date(t0.getTime() - Math.floor(i / 10) * 1000) })) });
    const b4 = await app("a", "GET", `/deals/board${q}`); const col = (b4.data?.columns as Any[]).find((x) => x.stageId === w8.st["เสนอ"]); const got = new Set<string>(col.cards.map((x: Any) => x.id)); let cur = col.nextCursor as string | null, dup = 0, pages = 0;
    while (cur && pages < 5) { const r = await app("a", "GET", `/deals${q}&stage=${w8.st["เสนอ"]}&sort=-stageEnteredAt&take=10&cursor=${cur}`); for (const x of (r.data?.items ?? []) as Any[]) { if (got.has(x.id)) dup++; got.add(x.id); } cur = r.data?.nextCursor ?? null; pages++; }
    chk("C7.2-S8.3", "ขั้นที่เกิน 60 ใบ: โหลดต่อด้วย nextCursor ของคอลัมน์ได้ครบ ไม่ซ้ำ ไม่ตกหล่น (เวลาเข้าขั้นเท่ากันหลายใบ) · ขั้นที่ไม่เกิน = null", col.count === 76 && col.cards.length === 60 && got.size === 76 && dup === 0 && pages === 2 && (b4.data.columns as Any[]).filter((x) => x.count <= 60).every((x) => x.nextCursor === null), { n: col.count, c: col.cards.length, got: got.size, dup, pages });
  }

  // ════════════════════════════ 11 แก้รายการพร้อม expected + คำขอที่ค้าง ════════════════════════════
  const policy = async (entityType: string) => { const p = await P.approvalPolicy.create({ data: { tenantId: T, name: `${entityType} ${rand}`, entityType, active: true } }); await P.approvalStep.create({ data: { tenantId: T, policyId: p.id, order: 1, approverRole: "OWNER" } }); };
  const asks = (id: string, entityType: string) => P.approvalRequest.findMany({ where: { tenantId: T, entityType, entityId: { startsWith: `${id}:` } }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  {
    await policy("crm.discount"); const d1 = await copyDeal(dA, { valueSatang: 0 }); const line = (n: number, discountBp = 0) => ({ lines: [{ name: "คอร์ส", qty: n, unitPriceSatang: 1_000, discountBp }] }); const put = (n: string, b: Any) => app(n, "PUT", `/deals/${d1}/lines`, b); const get = async (n = "a") => (await app(n, "GET", `/deals/${d1}`)).data; const rowOf = async () => { const x = (await P.crmDeal.findUnique({ where: { id: d1 }, include: { lines: true } })) as Any; return [x.valueSatang, x.lines.map((l: Any) => String(l.qty)), x.pendingApprovalRequestId]; };
    const g0 = await get(); await app("a", "PATCH", `/deals/${d1}`, { title: `ชื่อใหม่ ${rand}` }); const g1 = await get(); const r1 = await put("a", { ...line(2), expected: g0.linesRev }); const before = await rowOf(); const r2 = await put("ax", { ...line(9), expected: g0.linesRev }); const r3 = await put("ax", { ...line(9, 5_000), expected: g0.linesRev }); const g2 = await get();
    chk("C7.2-S11.1", "ตั้งรายการพร้อม expected: แก้ชื่อดีลไม่ทำให้รหัสเปลี่ยน · มีคนแก้รายการแล้ว = 409 พร้อมรหัสปัจจุบัน ไม่เขียน · ส่วนลดเกินเพดานด้วยรหัสเก่า = 409 และไม่มีคำขออนุมัติเกิด", typeof g0.linesRev === "string" && g0.linesRev === g1.linesRev && r1.status === 200 && [r2, r3].every((r) => r.status === 409 && r.code === "state_conflict" && r.hint === `current: ${g2.linesRev}`) && same(before, await rowOf()) && (await asks(d1, "crm.discount")).length === 0, [r1, r2, r3].map((r) => ({ ...why(r), h: r.hint })));
    const ask = await put("a", { ...line(3, 5_000), expected: g2.linesRev }); const g3 = await get("ax"); const over = await put("ax", { ...line(1), expected: g2.linesRev }); const req = (await asks(d1, "crm.discount"))[0]; const ap = g3.approvals?.[0];
    chk("C7.2-S11.2", "มีคำขอส่วนลดค้าง: ดีลบอกใบที่รอ (ใครขอ) ไม่บอกรายการ/ตัวเลข · คนที่เปิดดูก่อนยื่น บันทึกทับไม่ได้ (409) คำขอยังอยู่", ask.status === 409 && ask.code === "approval_required" && g3.approvals?.length === 1 && ap.kind === "DISCOUNT" && ap.status === "PENDING" && ap.requestId === req?.id && ap.byName === who.a!.name && ap.toOwnerUserId === null && !JSON.stringify(g3.approvals, (k, v) => (/(^id|Id|Name)$/.test(k) ? undefined : v)).includes("1000") && over.status === 409 && over.code === "state_conflict" && (await rowOf())[2] === req.id && req.status === "PENDING", { ask: why(ask), ap: g3.approvals, over: why(over) });
    await P.approvalRequest.update({ where: { id: req.id }, data: { status: "REJECTED" } }); const { applyDiscountDecision } = deals; await applyDiscountDecision({ tenantId: T, requestId: req.id, entityId: req.entityId, approved: false }); const g4 = await get();
    const race = await Promise.all([put("a", { ...line(4), expected: g4.linesRev }), put("ax", { ...line(5), expected: g4.linesRev })]); const plain = await put("a", line(6));
    chk("C7.2-S11.3", "คำขอไม่ผ่าน: ดีลบอกว่าไม่ผ่าน · สองคนบันทึกพร้อมกันด้วยรหัสเดียวกัน = สำเร็จคนเดียว · ไม่ส่ง expected = ทับได้เหมือนเดิม", g4.approvals?.[0]?.status === "REJECTED" && race.map((r) => r.status).sort().join() === "200,409" && plain.status === 200 && (await rowOf())[0] === 6_000, { a: g4.approvals, race: race.map(why), plain: why(plain) });
    const done = await get();
    chk("C7.2-S11.5", "ส่วนลดไม่ผ่านแล้วตั้งรายการใหม่สำเร็จ: ดีลไม่ขึ้นว่า \"ไม่ผ่าน\" ค้างอีก", done.approvals?.length === 0, done.approvals);
    // G1: ก ยื่นเกินเพดาน → ข เปิดดีลล่าสุดแล้วบันทึกทับ → ผู้อนุมัติมาตัดสินทีหลัง
    const ask2 = await put("a", { ...line(7, 5_000), expected: done.linesRev }); const h1 = await get("ax"); const over2 = await put("ax", { ...line(8), expected: h1.linesRev }); const h2 = await get("ax"); const h2o = await get("owner"); const req2 = (await asks(d1, "crm.discount")).at(-1);
    await P.approvalRequest.update({ where: { id: req2.id }, data: { status: "REJECTED" } }); await applyDiscountDecision({ tenantId: T, requestId: req2.id, entityId: req2.entityId, approved: false }); const h3 = await get("ax");
    chk("C7.2-S11.6", "คำขอส่วนลดที่ถูกบันทึกทับแล้ว ไม่ขึ้นว่ายังรอ (ตรงกับ hasPendingLines) และไม่ขึ้นว่าไม่ผ่านเมื่อถูกตัดสินทีหลัง · ก่อนทับยังขึ้นว่ารอ", ask2.status === 409 && h1.deal.hasPendingLines === true && h1.approvals?.length === 1 && h1.approvals[0].requestId === req2.id && over2.status === 200 && req2.status === "PENDING" && [h2, h2o, h3].every((g) => g.deal.hasPendingLines === false && same(g.approvals, [])), { ask2: why(ask2), h1: h1.approvals, over2: why(over2), h2: [h2.deal?.hasPendingLines, h2.approvals], h3: h3.approvals });
    // ยื่นทับกันสองใบ: ขึ้นเฉพาะใบที่ดีลรออยู่จริง
    const a1 = await put("a", line(2, 5_000)); const a2 = await put("ax", line(3, 5_000)); const h4 = await get(); const last = (await rowOf())[2];
    chk("C7.2-S11.7", "ยื่นส่วนลดสองครั้งซ้อนกัน = ขึ้นใบเดียวคือใบที่ดีลรออยู่", a1.status === 409 && a2.status === 409 && h4.approvals?.length === 1 && h4.approvals[0].requestId === last && h4.approvals[0].byUserId === uid.ax, { a: h4.approvals, last });
    // N5 · N2: แถวบันทึกหายไปก็ยังบอกว่ารอ · ผู้ยื่นถอนเอง (ปุ่มของหน้าคำขอของฉัน) = บอกว่าถอนแล้วตราบที่รายการยังพักอยู่ · ตั้งใหม่ = เงียบ
    await P.auditLog.deleteMany({ where: { tenantId: T, targetId: d1, action: "crm.deal.lines.pending" } }); const w0 = await get();
    const { cancelRequest } = (await import("@/lib/modules/approval/service" as string)) as Any; const gone = await cancelRequest({ tenantId: T }, last); const w1 = await get(); const redo = await put("a", line(2)); const w2 = await get();
    chk("C7.2-S11.8", "ดีลที่พักรายการไว้มีแถวของใบนั้นเสมอ: แถวบันทึกหาย = ยังขึ้นว่ารอ (ผู้ขอจากคำขอ) · ผู้ยื่นถอนเอง = CANCELLED · ตั้งรายการใหม่แล้ว = ว่าง", w0.deal.hasPendingLines === true && same(w0.approvals.map((r: Any) => [r.requestId, r.status, r.byUserId, r.byName]), [[last, "PENDING", uid.ax, who.ax!.name]]) && gone === true && w1.deal.hasPendingLines === true && same(w1.approvals.map((r: Any) => [r.requestId, r.kind, r.status, r.toOwnerUserId]), [[last, "DISCOUNT", "CANCELLED", null]]) && redo.status === 200 && w2.deal.hasPendingLines === false && same(w2.approvals, []), { w0: w0.approvals, gone, w1: [w1.deal?.hasPendingLines, w1.approvals], redo: why(redo), w2: w2.approvals });
    const card = await tool(asPerson("ax"), "crm_set_deal_lines", { dealId: d1, ...line(1), expected: g4.linesRev });
    chk("C7.2-S11.4", "เลขา: การ์ดตั้งรายการบอกเงื่อนไขเป็นไทย ไม่มีรหัสดิบ", card.mode === "propose" && /บันทึกเฉพาะเมื่อรายการยังไม่ถูกแก้/.test(card.summary) && !card.summary.includes(g4.linesRev) && !/expected/.test(card.summary), card);
  }

  // ════════════════════════════ 12 คำขอโอนใบเดียว ════════════════════════════
  {
    await policy("crm.reassign"); await P.membership.updateMany({ where: { userId: uid.v, tenantId: T }, data: { permissions: { ...ALLK, "crm._maxReassignPerDay": 0 } } });
    const d1 = await copyDeal(dA, { ownerUserId: uid.v }); const give = (n: string, to: string) => app(n, "PUT", `/deals/${d1}/owner`, { ownerUserId: uid[to] }); const idOf = (r: Res) => /approvalRequestId=(\S+)/.exec(r.hint ?? "")?.[1];
    const first = await Promise.all([give("v", "b"), give("v", "b"), give("v", "b")]); const again = await give("v", "b"); const n1 = (await asks(d1, "crm.reassign")).length; const g = (await app("a", "GET", `/deals/${d1}`)).data;
    chk("C7.2-S12.1", "โอนเกินเพดานซ้ำด้วยรหัสกันซ้ำใหม่ (พร้อมกัน 3 + ตามหลัง 1) = คำขอใบเดิมใบเดียว และข้อความบอกว่าไม่ได้ส่งใหม่ · ดีลบอกคำขอโอนที่ค้างว่าถึงใคร", [...first, again].every((r) => r.status === 409 && r.code === "approval_required" && idOf(r) === idOf(again)) && !!idOf(again) && n1 === 1 && /ไม่ได้ส่งใหม่/.test(again.msg ?? "") && g?.approvals?.length === 1 && g.approvals[0].kind === "REASSIGN" && g.approvals[0].status === "PENDING" && g.approvals[0].toOwnerUserId === uid.b && g.approvals[0].ownerName === who.b!.name && g.approvals[0].byUserId === uid.v && g.deal.ownerUserId === uid.v, { r: [...first, again].map((r) => ({ ...why(r), h: r.hint })), n1, a: g?.approvals });
    const other = await give("v", "lead"); const rejected = idOf(again)!; await P.approvalRequest.update({ where: { id: rejected }, data: { status: "REJECTED" } }); const renew = await give("v", "b"); const rows = await asks(d1, "crm.reassign"); const pend = await P.auditLog.count({ where: { tenantId: T, targetId: d1, action: "crm.deal.reassign.pending" } });
    chk("C7.2-S12.2", "ผู้รับคนละคน = คำขอคนละใบ · ใบที่ไม่ผ่านแล้วไม่ถูกใช้ซ้ำ (ขอใหม่ได้) · ทุกคำขอมีแถวบันทึกที่จำผู้รับไว้", idOf(other) !== rejected && idOf(renew) !== rejected && idOf(renew) !== idOf(other) && rows.length === 3 && pend === 3, { n: rows.length, pend });
    const me = { ...act("v"), permissions: { ...ALLK, "crm._maxReassignPerDay": 0 } }; const web = async () => deals.reassignDeal(cx(SYS, "v"), me, d1, { ownerUserId: uid.b }).then(() => "ok", (e: Any) => e.approvalRequestId as string); const [x, y] = [await web(), await web()];
    chk("C7.2-S12.3", "บริการแบบที่หน้าเว็บเรียก (ไม่ส่งธง) ยังยื่นใบใหม่ทุกครั้งเหมือนเดิม", !!x && x !== y && (await asks(d1, "crm.reassign")).length === 5, [x, y]);
    // G2: คนละผู้ขอ = คนละใบ · แต่ละคนยิงซ้ำได้ใบของตัวเอง
    await P.membership.updateMany({ where: { userId: { in: [uid.v, uid.ax] }, tenantId: T }, data: { permissions: { ...ALLK, "crm._maxReassignPerDay": 0 } } });
    const d2 = await copyDeal(dA, { ownerUserId: uid.v }); const give2 = (n: string, to: string) => app(n, "PUT", `/deals/${d2}/owner`, { ownerUserId: uid[to] });
    const [v1, x1, v2, x2] = [await give2("v", "b"), await give2("ax", "b"), await give2("v", "b"), await give2("ax", "b")]; const two = await asks(d2, "crm.reassign"); const ga = (await app("a", "GET", `/deals/${d2}`)).data?.approvals as Any[]; const notesOf = (n: string) => P.auditLog.count({ where: { tenantId: T, targetId: d2, actorId: uid[n], action: "crm.deal.reassign.pending" } });
    chk("C7.2-S12.4", "คนที่สองขอโอนดีลเดียวกันให้คนเดียวกัน = ได้ใบใหม่ของตัวเอง ข้อความไม่บอกว่าเคยส่ง และมีแถวบันทึกของตัวเอง · แต่ละคนยิงซ้ำ = ใบเดิมของตัวเอง · ดีลบอกทั้งสองใบว่าใครขอ", [v1, x1, v2, x2].every((r) => r.status === 409 && r.code === "approval_required" && !!idOf(r)) && idOf(x1) !== idOf(v1) && !/เคยส่ง|ไม่ได้ส่งใหม่/.test(x1.msg ?? "") && idOf(v2) === idOf(v1) && idOf(x2) === idOf(x1) && /ไม่ได้ส่งใหม่/.test(x2.msg ?? "") && two.length === 2 && two.find((r) => r.id === idOf(x1))?.requestedById === uid.ax && (await notesOf("v")) === 1 && (await notesOf("ax")) === 1 && ga?.length === 2 && ga.map((r) => r.byUserId).sort().join() === [uid.v, uid.ax].sort().join(), { r: [v1, x1, v2, x2].map((r) => ({ ...why(r), h: r.hint })), n: two.length, ga });
    // L2: เรื่องจบแล้วไม่ค้างแสดง — อนุมัติแล้วแต่ดีลยังไม่ย้าย = บอก · ผู้จัดการโอนให้แล้ว = เงียบ · โอนต่อไปคนอื่น = ยังเงียบ
    const list2 = async () => ((await app("owner", "GET", `/deals/${d2}`)).data?.approvals as Any[])?.map((r) => r.status).join(); await P.approvalRequest.update({ where: { id: idOf(x1) }, data: { status: "APPROVED" } }); const l1 = await list2(); await give2("owner", "b"); const l2 = await list2(); await give2("owner", "lead"); const l3 = await list2();
    chk("C7.2-S12.5", "คำขอโอนที่อนุมัติแล้วขึ้นจนกว่าดีลจะถูกโอนจริง · หลังโอนให้ผู้รับแล้วไม่มีใบไหนค้างแสดง · โอนต่อไปคนอื่น ใบที่จบแล้วไม่กลับมา (ใบที่ยังรอจริงกลับมาขึ้นว่ารอ)", l1 === "APPROVED,PENDING" && l2 === "" && l3 === "PENDING", { l1, l2, l3 });
    // H1: ใบเก่ากว่าของคนแรกอนุมัติแล้ว ไม่ถูกใบใหม่ของคนอื่น (หรือของตัวเอง) บัง จนกว่าดีลจะย้ายจริง
    const d3 = await copyDeal(dA, { ownerUserId: uid.v }); const give3 = (n: string, to: string, d = d3) => app(n, "PUT", `/deals/${d}/owner`, { ownerUserId: uid[to] }); const decide = (r: Res | string, status: string) => P.approvalRequest.update({ where: { id: typeof r === "string" ? r : idOf(r) }, data: { status, decidedAt: new Date() } });
    const see3 = async (n = "a", d = d3) => { const r = await app(n, "GET", `/deals/${d}`); return r.status === 200 ? (r.data.approvals as Any[]).map((x) => `${x.byUserId === uid.v ? "v" : x.byUserId === uid.ax ? "ax" : "?"}>${x.toOwnerUserId === uid.b ? "b" : x.toOwnerUserId === uid.lead ? "lead" : "?"}:${x.status}`).join(" ") : `HTTP ${r.status}`; };
    const [q1, q2] = [await give3("v", "b"), await give3("ax", "b")]; await decide(q1, "APPROVED"); const t1 = [await see3(), await see3("owner"), await see3("b")]; await decide(q2, "REJECTED"); const t2 = await see3(); const q3 = await give3("v", "b"); const t3 = await see3(); await decide(q3, "CANCELLED"); const q4 = await give3("ax", "lead"); const t4 = await see3(); await decide(q4, "CANCELLED"); const t5 = await see3(); await give3("owner", "b"); const t6 = await see3("owner"); await give3("owner", "lead"); const t7 = await see3("owner");
    chk("C7.2-S12.6", "สองคนขอโอนดีลเดียวกัน ใบเก่ากว่าได้รับอนุมัติ: ดีลยังบอก \"อนุมัติแล้ว\" ทั้งตอนใบใหม่รอ ไม่ผ่าน ผู้ขอเดิมขอซ้ำ และถูกถอน · ใบไม่ผ่านขึ้นเฉพาะใบล่าสุดของผู้ขอนั้น (ใบที่ถอนไม่นับ) · คนที่มองไม่เห็นดีล = 404 · โอนจริงแล้ว = เงียบ และไม่กลับมาเมื่อโอนต่อ", same([t1, t2, t3, t4, t5, t6, t7], [["ax>b:PENDING v>b:APPROVED", "ax>b:PENDING v>b:APPROVED", "HTTP 404"], "ax>b:REJECTED v>b:APPROVED", "v>b:PENDING ax>b:REJECTED v>b:APPROVED", "ax>lead:PENDING v>b:APPROVED", "ax>b:REJECTED v>b:APPROVED", "", ""]), { t1, t2, t3, t4, t5, t6, t7, q: [q1, q2, q3, q4].map((r) => ({ ...why(r), h: r.hint })) });
    // โอนกันในทีมระหว่างรอ แล้วใบเดิมเพิ่งได้รับอนุมัติ = ดีลยังไม่ไปถึงผู้รับ ต้องบอก
    const d4 = await copyDeal(dA, { ownerUserId: uid.v }); const q5 = await give3("v", "b", d4); await give3("owner", "a", d4); await decide(q5, "APPROVED"); const m1 = await see3("owner", d4); await give3("owner", "b", d4); const m2 = await see3("owner", d4);
    chk("C7.2-S12.7", "ดีลถูกโอนในทีมระหว่างรอ แล้วคำขอเดิมได้รับอนุมัติทีหลัง: ยังบอกว่าอนุมัติแล้วแต่ดีลยังไม่ย้าย · โอนให้ผู้รับแล้ว = เงียบ", m1 === "v>b:APPROVED" && m2 === "", { m1, m2, q5: why(q5) });
    // N1: ผู้รับเป็นผู้ดูแลเดิมที่ย้ายทีมไปแล้ว ดีลค้างทีมเก่า ⇒ คำขอยังรอจริง
    const d5 = await copyDeal(dA, { ownerUserId: uid.b }); const q6 = await give3("v", "b", d5); const z1 = await see3("v", d5); await decide(q6, "APPROVED"); const z2 = await see3("v", d5); const mv = await give3("owner", "b", d5); const z3 = await see3("owner", d5); const team5 = ((await P.crmDeal.findUnique({ where: { id: d5 } })) as Any).teamId;
    chk("C7.2-S12.8", "ขอดึงดีลตามผู้ดูแลที่ย้ายทีมไปแล้ว (ผู้รับ = ผู้ดูแลเดิม ดีลยังอยู่ทีมเก่า): ขึ้นว่ารอ / อนุมัติแล้ว จนกว่าดีลจะย้ายทีมจริง", q6.status === 409 && !!idOf(q6) && z1 === "v>b:PENDING" && z2 === "v>b:APPROVED" && mv.status === 200 && team5 === TEAMB && z3 === "", { q6: why(q6), z1, z2, mv: why(mv), team5, z3 });
    // R3-3: โอนกันในทีมระหว่างรอ แล้วใบเดิมไม่ผ่าน = ผู้ขอต้องรู้ผล (ใบล่าสุดของผู้ขอ) · โอนหลังตัดสิน = เงียบ
    const d6 = await copyDeal(dA, { ownerUserId: uid.v }); const q7 = await give3("v", "b", d6); const mid6 = await give3("owner", "a", d6); await decide(q7, "REJECTED"); const u1 = await see3("owner", d6); const q8 = await give3("v", "lead", d6); const u2 = await see3("owner", d6); await decide(q8, "REJECTED"); const u3 = await see3("owner", d6); await give3("owner", "v", d6); const u4 = await see3("owner", d6);
    chk("C7.2-S12.9", "ดีลถูกโอนในทีมระหว่างรอ แล้วคำขอเดิมไม่ผ่าน: ยังบอกว่าไม่ผ่าน · ขอใหม่แล้วใบเก่าหลีกให้ใบล่าสุดของผู้ขอนั้น · มีการโอนหลังตัดสิน = เงียบ", mid6.status === 200 && same([u1, u2, u3, u4], ["v>b:REJECTED", "v>lead:PENDING", "v>lead:REJECTED", ""]), { q7: why(q7), mid6: why(mid6), q8: why(q8), u1, u2, u3, u4 });
    // R3-4: อนุมัติแล้วแต่ทำตามไม่ได้แล้ว
    await mkPerson("gone", "STAFF", DEF); uid.gone = who.gone!.id; const d7 = await copyDeal(dA, { ownerUserId: uid.v }); const q9 = await give3("v", "gone", d7); await decide(q9, "APPROVED"); const st7 = async () => ((await app("owner", "GET", `/deals/${d7}`)).data?.approvals as Any[])?.map((x) => x.status).join(); const kindTo = (data: Any) => P.crmDeal.update({ where: { id: d7 }, data }); const memb = { userId_tenantId: { userId: uid.gone!, tenantId: T } };
    const k0 = await st7(); await kindTo({ kind: "WON", stageId: W.st["ชนะ"], closedAt: new Date() }); const k1 = await st7(); await kindTo({ kind: "LOST", stageId: W.st["แพ้"], closedAt: new Date() }); const k2 = await st7(); await kindTo({ kind: "OPEN", stageId: W.st["เริ่ม"], closedAt: null }); const k3 = await st7();
    await P.membership.update({ where: memb, data: { acceptedAt: null } }); const k4 = await st7(); await P.membership.update({ where: memb, data: { acceptedAt: new Date() } }); const k5 = await st7(); await P.membership.delete({ where: memb }); const k6 = await st7();
    chk("C7.2-S12.10", "อนุมัติให้โอนแล้วแต่ทำตามไม่ได้แล้ว = ไม่ขึ้นค้าง: ดีลชนะ · ดีลแพ้ · ผู้รับยังไม่รับคำเชิญ · ผู้รับออกจากร้าน (ตัวเทียบ: ดีลเปิด + ผู้รับอยู่ = ขึ้น)", same([k0, k1, k2, k3, k4, k5, k6], ["APPROVED", "", "", "APPROVED", "", "APPROVED", ""]), { q9: why(q9), k: [k0, k1, k2, k3, k4, k5, k6] });
    // R3-5: ผู้ขอไม่มีชื่อ · ผู้รับไม่มีชื่อ/ชื่อเป็นอีเมล — ไม่มีผู้เรียกไหนได้อีเมลพนักงาน
    await P.membership.updateMany({ where: { userId: { in: [uid.noname, uid.mail] }, tenantId: T }, data: { permissions: { ...ALLK, "crm._maxReassignPerDay": 0 } } });
    const d8 = await copyDeal(dA, { ownerUserId: uid.noname }); const q10 = await give3("noname", "mail", d8); await P.crmDeal.update({ where: { id: d8 }, data: { ownerUserId: uid.mail } }); const q11 = await give3("mail", "noname", d8); await P.crmDeal.update({ where: { id: d8 }, data: { ownerUserId: uid.v } });
    const ways: Record<string, Any> = { แอป: (await app("owner", "GET", `/deals/${d8}`)).data?.approvals, บริการ: await deals.dealApprovals(cx(), act("owner"), d8) }; for (const [k, raw] of [["คีย์ readonly", kRead], ["คีย์ operate", kOp], ["คีย์ admin", kAdmin]] as const) ways[k] = (await rest(raw, "GET", `/deals/${d8}`)).data?.approvals;
    chk("C7.2-S12.11", "ชื่อผู้ขอ/ผู้รับในคำขอที่ค้าง: ไม่ได้ตั้งชื่อหรือตั้งชื่อเป็นอีเมล = \"ผู้ใช้\" ทุกผู้เรียก (แอป · บริการ · คีย์ API 3 ชุด) ไม่มีอีเมลพนักงาน", [q10, q11].every((r) => r.status === 409 && !!idOf(r)) && Object.values(ways).every((v: Any) => v?.length === 2 && v.every((x: Any) => x.byName === "ผู้ใช้" && x.ownerName === "ผู้ใช้" && !!x.byUserId && !!x.toOwnerUserId) && !JSON.stringify(v).includes("@")), { q: [q10, q11].map(why), ways });
    await P.membership.updateMany({ where: { userId: { in: [uid.noname, uid.mail] }, tenantId: T }, data: { permissions: DEF } });
    await P.membership.updateMany({ where: { userId: { in: [uid.v, uid.ax] }, tenantId: T }, data: { permissions: ALLK } });
  }

  // ════════════════════════════ 14 คำว่า pipeline · 9 ที่มา ════════════════════════════
  {
    const { salesLineWord } = (await import("@/lib/modules/crm/api/http-errors" as string)) as Any; const dn = await copyDeal(dA); const dw = await copyDeal(dA, { kind: "WON", stageId: W.st["ชนะ"], closedAt: new Date() });
    const e = [await app("ax", "PUT", `/deals/${dn}/pipeline`, { pipelineId: P2 }), await app("mgr", "PUT", `/deals/${dw}/pipeline`, { pipelineId: P2 }), await app("mgr", "PUT", `/deals/${dn}/pipeline`, { pipelineId: `none${rand}` }), await app("a", "PUT", `/deals/${dn}/stage`, { stageId: W2.st["เสนอ"] }), await app("mgr", "PUT", `/deals/${dn}/stage`, { stageId: ((await P.crmStage.findFirst({ where: { pipelineId: P2 } })) as Any).id })];
    const web = await deals.changePipeline(cx(SYS, "ax"), act("ax"), dn, { pipelineId: P2 }).then(() => "", (x: Any) => x.message as string); const labels = CRM_OPS.filter((o) => /pipeline/i.test(o.label)).map((o) => o.id);
    chk("C7.2-S14.1", "ข้อความผิดพลาดและชื่อคำสั่งทางแอป/API ไม่มีคำว่า pipeline (ใช้ สายงานขาย) · ชื่อที่ร้านตั้งในเครื่องหมายคำพูดไม่ถูกแก้ · ข้อความของหน้าเว็บเหมือนเดิม", e.every((r) => r.status >= 400 && r.status < 500 && !/pipeline/i.test(r.msg ?? "")) && e.filter((r) => /สายงานขาย/.test(r.msg ?? "")).length >= 3 && /pipeline/.test(web) && labels.length === 0 && salesLineWord('ย้ายไป "Pipeline A" ข้าม pipeline ไม่ได้') === 'ย้ายไป "Pipeline A" ข้ามสายงานขายไม่ได้', { e: e.map(why), web, labels });
    const nc = await app("a", "POST", "/contacts", { firstName: `ที่มา ${rand}`, phone: `08${String(10_000_000 + (parseInt(rand, 16) % 80_000_000))}` }); const nd = await app("a", "POST", "/deals", { pipelineId: W.p, contactId: nc.data?.contactId, title: `ที่มา ${rand}` }); const cv = await app("mgr", "POST", `/contacts/${nc.data?.contactId}/convert`, { deal: { pipelineId: W.p, title: `แปลง ${rand}` } }); const rows = (await P.crmDeal.findMany({ where: { id: { in: [nd.data?.dealId, cv.data?.dealId] } } })) as Any[];
    chk("C7.2-S9.1", "ที่มาทางแอป: ลูกค้า = CRM · ดีลเปิดเอง = ไม่ระบุ · ดีลจากการแปลง = ที่มาของลูกค้า (ไม่มีเส้นไหนเป็น API)", (await contactOf(nc.data?.contactId)).sourceKind === "CRM" && rows.find((x) => x.id === nd.data.dealId)?.sourceKind === null && rows.find((x) => x.id === cv.data.dealId)?.sourceKind === "CRM" && (await P.crmDeal.count({ where: { tenantId: T, sourceKind: "API" } })) === (await P.auditLog.count({ where: { tenantId: T, action: "crm.api.deals.create", actorType: "API_KEY" } })), { nc: why(nc), nd: why(nd), cv: why(cv), rows: rows.map((x) => x.sourceKind) });
  }

  // ════════════════════════════ 16 ที่มาของความยินยอม ════════════════════════════
  {
    await P.approvalPolicy.updateMany({ where: { tenantId: T }, data: { active: false } });
    const crmSrc = async (c: string, channel: string) => (await P.crmContactConsent.findFirst({ where: { contactId: c, channel }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }))?.source; const memSrc = async (id: string, channel: string) => (await P.memberConsent.findFirst({ where: { customerId: id, channel } }))?.source; const track = async (c: string) => ((await P.auditLog.findFirst({ where: { tenantId: T, targetId: c, action: "crm.contact.tracking_opt_out" }, orderBy: { createdAt: "desc" } }))?.after as Any)?.source;
    const fresh = (l: string) => mkContact({}, `ที่มา ${l} ${rand}`, own); const member = async (n: string) => { const c = await fresh(n); await P.crmContactConsent.create({ data: { tenantId: T, systemId: SYS, contactId: c, channel: "SMS", granted: true, source: "WEB_FORM" } }); return c; }; const mid = async (c: string) => (await contactOf(c)).memberCustomerId as string;
    const confirm = async (n: string, name: string, args: Any) => { const o = await tool(asPerson(n), name, args); if (o.mode !== "propose") throw new Error(`fixture: ${name} ${cut(o)}`); await dispatchCrmKind({ ...asPerson(n), proposalId: `${TAG}-p${++seq}` }, o.kind, o.payload); return o.summary as string; };
    const got: Record<string, Any> = {}; const cards: string[] = [];
    { // คีย์ REST อ้างค่าอื่น
      const c = await fresh("คีย์"); const st: number[] = []; const kFull = await ak.createApiKey({ tenantId: T }, `${TAG} conv`, { scopes: [...expandBundles(["crm.admin"]), "member.customer.create"], systemId: SYS, createdById: uid.owner }); KEY_IDS.push(kFull.id);
      st.push((await rest(kAdmin, "PUT", `/contacts/${c}/opt-out`, { optOut: true, source: "STAFF" })).status, (await rest(kAdmin, "PUT", `/contacts/${c}/tracking-opt-out`, { optOut: true, source: "CUSTOMER_SELF" })).status, (await rest(kAdmin, "PUT", `/contacts/${c}/consents`, { channel: "EMAIL", granted: true })).status);
      const m = await member("คีย์แปลง"); const cv = await rest(kFull.rawKey, "POST", `/contacts/${m}/convert`, { member: { systemId: MEM } }); st.push(cv.status); const made = await memSrc(await mid(m), "SMS"); st.push((await rest(kAdmin, "PUT", `/contacts/${m}/opt-out`, { optOut: true, source: "STAFF" })).status);
      const [k1, k2] = [await fresh("เก็บ"), await fresh("ถูกรวม")]; await P.crmContact.update({ where: { id: k2 }, data: { marketingOptOut: true } }); st.push((await rest(kAdmin, "POST", `/contacts/${k1}/merge`, { mergeId: k2, ...D })).status);
      got.key = { st, v: [await crmSrc(c, "MARKETING"), await track(c), await crmSrc(c, "EMAIL"), made, await memSrc(await mid(m), "SMS"), await crmSrc(m, "MARKETING"), await crmSrc(k1, "MARKETING")] };
    }
    { // ข้อเสนอของ AI ที่คนกดยืนยัน
      const c = await fresh("ข้อเสนอ"); cards.push(await confirm("mgr", "crm_set_contact_opt_out", { contactId: c, optOut: true, source: "STAFF" }), await confirm("mgr", "crm_set_tracking_opt_out", { contactId: c, optOut: true, source: "STAFF" }), await confirm("mgr", "crm_set_contact_consent", { contactId: c, channel: "EMAIL", granted: true }));
      const m = await member("ข้อเสนอแปลง"); await contacts.convertContact(cx(), act("owner"), m, { idempotencyKey: `${TAG}-w0`, member: { systemId: MEM } }); await confirm("mgr", "crm_set_contact_consent", { contactId: m, channel: "SMS", granted: false }); const linked = await memSrc(await mid(m), "SMS"); await confirm("mgr", "crm_set_contact_consent", { contactId: m, channel: "SMS", granted: true }); await confirm("mgr", "crm_set_contact_opt_out", { contactId: m, optOut: true });
      got.proposal = [await crmSrc(c, "MARKETING"), await track(c), await crmSrc(c, "EMAIL"), linked, await memSrc(await mid(m), "SMS")];
    }
    { // จอแอป
      const c = await fresh("แอป"); await app("mgr", "PUT", `/contacts/${c}/opt-out`, { optOut: true, source: "STAFF" }); await app("mgr", "PUT", `/contacts/${c}/tracking-opt-out`, { optOut: true, source: "STAFF" }); await app("mgr", "PUT", `/contacts/${c}/consents`, { channel: "EMAIL", granted: true });
      const m = await member("แอปแปลง"); await app("mgr", "POST", `/contacts/${m}/convert`, { member: { systemId: MEM } }); const made = await memSrc(await mid(m), "SMS"); await app("mgr", "PUT", `/contacts/${m}/consents`, { channel: "SMS", granted: true }); const linked = await memSrc(await mid(m), "SMS"); await app("mgr", "PUT", `/contacts/${m}/opt-out`, { optOut: true, source: "STAFF" });
      got.app = [await crmSrc(c, "MARKETING"), await track(c), await crmSrc(c, "EMAIL"), made, linked, await memSrc(await mid(m), "SMS")];
    }
    { // บริการแบบที่ปุ่มเว็บเรียก
      const [x, me] = [cx(SYS, "mgr"), act("mgr")]; const c = await fresh("เว็บ"); await contacts.setOptOut(x, me, c, { optOut: true, source: "STAFF" }); const m = await member("เว็บแปลง"); await contacts.convertContact(x, me, m, { idempotencyKey: `${TAG}-w1`, member: { systemId: MEM } }); const made = await memSrc(await mid(m), "SMS"); await contacts.setOptOut(x, me, m, { optOut: true, source: "STAFF" });
      const [k1, k2] = [await fresh("เว็บเก็บ"), await fresh("เว็บถูกรวม")]; await P.crmContact.update({ where: { id: k2 }, data: { marketingOptOut: true } }); await contacts.mergeContacts(cx(), act("owner"), { keepId: k1, mergeId: k2, ...D }); got.web = [await crmSrc(c, "MARKETING"), made, await memSrc(await mid(m), "SMS"), await crmSrc(k1, "MARKETING")];
    }
    chk("C7.2-S16.1", "คีย์ REST: ไม่รับข่าวสาร · ไม่ให้ติดตาม · ความยินยอม · แปลงเป็นสมาชิก · ขอไม่รับของคนที่เป็นสมาชิก · รวมคนซ้ำ บันทึกที่มาเป็น API ทั้งฝั่ง CRM และสมาชิก แม้ส่ง source เป็นอย่างอื่น", got.key.st.every((x: number) => x === 200) && got.key.v.every((v: Any) => v === "API"), got.key);
    chk("C7.2-S16.2", "ข้อเสนอของ AI ที่คนกดยืนยัน = API ทั้งฝั่ง CRM และสมาชิก แม้ AI ส่ง source: STAFF · การ์ดบอกที่มาที่จะบันทึกจริง ไม่แสดงค่าที่ AI อ้าง", got.proposal.every((v: Any) => v === "API") && cards.every((x) => /บันทึกที่มาเป็น ระบบภายนอก/.test(x) && !/STAFF|source/.test(x)), { p: got.proposal, cards });
    chk("C7.2-S16.3", "ตัวเทียบ: จอแอปและบริการแบบที่ปุ่มเว็บเรียก ยังบันทึกเป็นพนักงาน (STAFF) ทุกเส้น", [...got.app, ...got.web].every((v: Any) => v === "STAFF"), got);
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
console.log(`คำเตือนฐานสะดุดระหว่างตรวจธง: ${stumbles.length} ครั้ง${stumbles.length ? " (รายละเอียดอยู่ในบรรทัด ⚠️)" : ""}`);
for (const t of trouble) console.log(`  ⚠️ สะดุดแต่ไม่มีข้อไหนล้มตามหลัง: ${troubleLine(t)}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id), infraRetries: stumbles.length })}`);
process.exit(f.length > 0 ? 1 : 0);
