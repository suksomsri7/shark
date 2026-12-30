// QC — ใบ B1: ทางเข้าทะเบียนกลางสำหรับแอป Lekha `/api/mobile/v1/<module>/<path…>` (APPGW-1…14 · 16…21)
// เกณฑ์: ledger/native-plan/base/B1-WORKORDER.md หัวข้อ "ข้อสอบ" + "รอบแก้ B1-R1" (ประตูปิดเป็นค่าเริ่มต้นราย op) + "รอบแก้ B1-R2" · รอบ B1-R3 (โมดูลสมาชิก: APPGW-13.9…13.21 · 19.5) · B1-R4 (13.9b · 13.22…13.32)
//
// ยิงผ่าน handler ของ route จริง (ไม่มี server) บนฐาน QC · ทุกอย่างอยู่ในร้านชั่วคราว `qc-appgw-<rand>-*` ที่สร้างเองและลบเมื่อจบ
// ทุกข้อที่ปฏิเสธตรวจ 3 อย่าง: สถานะ · ไม่มีค่าลับของร้านอื่น/ข้อมูลร้านในคำตอบ · ไม่มีแถวใหม่
// APPGW-15 (ถดถอย) = รันชุดเดิมแยก: qc-kanban-k1.15 · qc-member-m1.11 · qc-crm-c1.10 · qc-account-api-core
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-app-gateway.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 1200) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, exp: string, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `APPGW-${id}`, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [APPGW-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};

const rand = randomBytes(4).toString("hex");
const TAG = `qc-appgw-${rand}`;
const SECRET = `ลับร้านบี${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const IPS: string[] = [];

type Handler = (req: Request, ctx: { params: Promise<Any> }) => Promise<Response>;
type Res = { status: number; body: Any; text: string; headers: Headers };
type Opts = { bearer?: string | null; tenant?: string | null; sys?: string | null; body?: unknown; idem?: string | null; headers?: Record<string, string> };
const MODULES = ["kanban", "member", "crm", "account"] as const;
type Mod = (typeof MODULES)[number];

try {
  const { ApiError } = await import("@/lib/api/respond");
  // ═══ route จริง ═══
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string).catch((e: Any) => {
    console.log(`  ⚠️  โหลดประตูแอปไม่ได้: ${cut(e?.message ?? e)}`);
    return null;
  })) as Record<string, Handler> | null;
  chk("0", "มี route /api/mobile/v1/[module]/[...path] ครบ 5 method", !!gw && ["GET", "POST", "PATCH", "PUT", "DELETE"].every((m) => typeof gw[m] === "function"), "มี", "ไม่มี");
  const rest: Record<string, Record<string, Handler>> = {};
  for (const m of MODULES) rest[m] = (await import(`@/app/api/v1/${m}/[...path]/route` as string)) as Any;

  let seq = 0;
  const fire = async (h: Handler | undefined, base: string, method: string, mod: string, path: string, params: (segs: string[]) => Any, o: Opts): Promise<Res> => {
    if (!h) return { status: 0, body: null, text: "(ไม่มี handler)", headers: new Headers() };
    const headers: Record<string, string> = { ...(o.headers ?? {}) };
    if (o.bearer) headers.authorization = `Bearer ${o.bearer}`;
    if (o.tenant) headers["x-tenant-id"] = o.tenant;
    if (o.sys) headers["x-shark-system"] = o.sys;
    if (method !== "GET" && o.idem !== null) headers["idempotency-key"] = o.idem ?? `${TAG}-${++seq}`;
    let body: string | undefined;
    if (o.body !== undefined) {
      body = JSON.stringify(o.body);
      headers["content-type"] = "application/json";
    }
    const segs = path.split("?")[0]!.split("/").filter(Boolean);
    const r = await h(new Request(`http://x${base}/${mod}${path}`, { method, headers, body }), { params: Promise.resolve(params(segs)) });
    const text = await r.text();
    let parsed: Any = null;
    try { parsed = JSON.parse(text); } catch { /* csv */ }
    return { status: r.status, body: parsed, text, headers: r.headers };
  };
  /** ยิงประตูแอป */
  const app = (method: string, mod: string, path: string, o: Opts = {}) => fire(gw?.[method], "/api/mobile/v1", method, mod, path, (path) => ({ module: mod, path }), o);
  /** โมดูลจำลอง (config/ผู้กระทำของบอร์ดงานจริง) ผ่าน `dispatchApp` ตัวจริง — สำหรับกลไกที่ยังไม่มี op จริงใช้ */
  const fakeOp = (id: string, method: string, path: string, x: Any = {}) => ({ id, method, path, kind: method === "GET" ? "read" : "write", action: "kanban.board.read", summary: id, label: id, test: "APPGW", handler: async () => ({ id }), ...x });
  const FAKE_OPS = [
    fakeOp("need-key", "GET", "/need-key"), fakeOp("secret", "POST", "/secret", { replaySecrets: ["link"], handler: async () => ({ id: "secret", link: `https://x/${SECRET}` }) }),
    fakeOp("wide", "GET", "/things/{id}"), fakeOp("narrow", "GET", "/things/special"), fakeOp("no-row", "GET", "/no-row"),
  ] as Any[];
  const row = (x: Any = {}) => ({ input: "", web: "a:1 b", ...x });
  /** สวิตช์ของ op จำลองที่มีเงื่อนไข (ข้อ 8.11) */
  const sw = { guard: true, rule: true };
  const refuseWhen = (ok: () => boolean) => () => { if (!ok()) throw new ApiError(404, "not_found", "ไม่พบรายการนี้", "Not found."); };
  FAKE_OPS.push(fakeOp("guarded", "POST", "/guarded", { handler: async () => ({ id: "guarded", v: rand }) }), fakeOp("ruled", "POST", "/ruled", { handler: async () => ({ id: "ruled", v: rand }) }));
  const FAKE_ACCESS = { open: { "need-key": row({ requires: [{ module: "api", action: "api.key.create" }] }), secret: row(), wide: row(), guarded: row({ guard: refuseWhen(() => sw.guard) }), ruled: row({ precondition: refuseWhen(() => sw.rule) }) }, closed: { narrow: "ทดสอบ" }, undecided: [] } as Any;
  const fakeGate = async (method: string, path: string, o: Opts, over: Any = {}) => {
    const real = (await loadAppModule("kanban"))!;
    const h = (req: Request, ctx: Any) => ctx.params.then(({ path: segs }: Any) => dispatchApp(async () => ({ ...real, ops: FAKE_OPS, access: FAKE_ACCESS, ...over }), method as Any, req, segs));
    return fire(h, "/api/mobile/v1", method, "kanban", path, (segs) => ({ path: segs }), o);
  };
  /** ยิง REST เดิม */
  const api = (method: string, mod: Mod, path: string, o: Opts = {}) => fire(rest[mod]![method], "/api/v1", method, mod, path, (path) => ({ path }), o);
  const code = (r: Res) => r.body?.error?.code as string | undefined;
  const sum = (r: Res) => `${r.status} ${code(r) ?? ""} ${cut(r.text, 160)}`;
  /** ซอง error ครบ + ไม่มีของลับ/ไม่มี data */
  const denied = (r: Res, status: number, c?: string) =>
    r.status === status && (!c || code(r) === c) && r.body?.data === undefined && typeof r.body?.requestId === "string" && /[ก-๙]/.test(r.body?.error?.message_th ?? "") && !r.text.includes(SECRET);

  // ═══ ร้านทดสอบ ═══
  const { createSystem } = await import("@/lib/modules/system/service");
  const { issueMobileToken, revokeMobileToken } = await import("@/lib/mobile/auth");
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const mkTenant = async (s: string, data: Any = {}) => {
    const t = await P.tenant.create({ data: { name: `QC AppGW ${s} ${rand}`, slug: `${TAG}-${s}`, ...data } });
    TENANTS.push(t.id);
    return t.id as string;
  };
  const T = await mkTenant("a");
  const TB = await mkTenant("b");
  const TS = await mkTenant("s", { status: "SUSPENDED" });
  const mkUnit = async (tid: string, s: string) => (await P.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: `สาขา ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
  const UA = await mkUnit(T, "ua");
  const UB = await mkUnit(T, "ub");
  const mkUser = async (s: string) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    return u.id as string;
  };
  const join = (userId: string, tenantId: string, role: string, permissions: Any = {}, unitAccess: string[] = [], accepted = true) =>
    P.membership.create({ data: { userId, tenantId, role, permissions, unitAccess, acceptedAt: accepted ? new Date() : null } });
  const token = async (userId: string) => (await issueMobileToken(userId, { userAgent: TAG })).token;
  const perms = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));

  const uOwner = await mkUser("owner");
  await join(uOwner, T, "OWNER");
  await join(uOwner, TB, "OWNER");
  await join(uOwner, TS, "OWNER");
  const uStaff = await mkUser("staff");
  const mStaff = await join(uStaff, T, "STAFF", {}, [UA]);
  const uStaff2 = await mkUser("staff2");
  await join(uStaff2, T, "STAFF", perms("kanban.board.read", "kanban.card.create"), [UA]);
  const uMgr = await mkUser("mgr");
  await join(uMgr, T, "MANAGER", {}, ["*"]);
  const uMgrA = await mkUser("mgr-a"); // ผู้จัดการที่ดูแลสาขา UA สาขาเดียว
  await join(uMgrA, T, "MANAGER", {}, [UA]);
  const tMgrA = await token(uMgrA);
  const uInvited = await mkUser("invited");
  await join(uInvited, T, "STAFF", { "kanban.*": true }, ["*"], false);
  const uOut = await mkUser("outsider");
  await join(uOut, TB, "OWNER");
  const [tOwner, tStaff, tStaff2, tMgr, tInvited, tOut] = await Promise.all([uOwner, uStaff, uStaff2, uMgr, uInvited, uOut].map(token)) as [string, string, string, string, string, string];
  const setStaff = (permissions: Any, unitAccess: string[] = [UA]) => P.membership.update({ where: { id: mStaff.id }, data: { permissions, unitAccess, role: "STAFF" } });

  const TYPE: Record<Mod, string> = { kanban: "KANBAN", member: "MEMBER", crm: "CRM", account: "ACCOUNT" };
  const SYS = {} as Record<Mod, string>;
  const SYSB = {} as Record<Mod, string>;
  for (const m of MODULES) {
    SYS[m] = (await createSystem(T, TYPE[m] as Any, `${m} ${rand}`)).id;
    SYSB[m] = (await createSystem(TB, TYPE[m] as Any, `${m} ${SECRET}`)).id;
  }
  const KANBAN2 = (await createSystem(T, "KANBAN", `kanban สอง ${rand}`)).id;
  const CRMV1 = (await createSystem(T, "CRM", `crm เดิม ${rand}`)).id;
  for (const id of [SYS.crm, SYSB.crm]) await P.appSystem.update({ where: { id }, data: { settings: { crm: { uiVersion: 2, bridgesEnabled: false } } } });

  const FULL: Record<Mod, string[]> = { kanban: ["kanban-admin"], member: ["member-admin"], crm: ["crm.admin"], account: ["read-only", "issue-and-collect", "accountant", "danger", "settings"] };
  const mkKey = async (tenantId: string, bundles: string[], systemId: string) => {
    const k = await ak.createApiKey({ tenantId }, `QC AppGW ${bundles.join("+")}`, { scopes: expandBundles(bundles), systemId, createdById: uOwner });
    KEY_IDS.push(k.id);
    return { id: k.id as string, raw: k.rawKey as string };
  };
  const KEY = {} as Record<Mod, { id: string; raw: string }>;
  const KEYB = {} as Record<Mod, { id: string; raw: string }>;
  for (const m of MODULES) {
    KEY[m] = await mkKey(T, FULL[m], SYS[m]);
    KEYB[m] = await mkKey(TB, FULL[m], SYSB[m]);
  }

  const must = (r: Res, what: string): Any => {
    if (r.status !== 200) throw new Error(`fixture ${what}: ${sum(r)}`);
    return r.body.data;
  };
  // ── ข้อมูลตั้งต้น (สร้างด้วยคีย์ผ่าน REST เดิม) ──
  const { createBoard } = await import("@/lib/modules/kanban/service");
  const boardPriv = await createBoard({ tenantId: T, systemId: SYS.kanban, name: `บอร์ดส่วนตัว ${rand}`, createdById: uOwner });
  const boardOpen = await createBoard({ tenantId: T, systemId: SYS.kanban, name: `บอร์ดรวม ${rand}`, visibility: "TENANT", createdById: uOwner });
  const boardB = await createBoard({ tenantId: TB, systemId: SYSB.kanban, name: `บอร์ด ${SECRET}`, visibility: "TENANT", createdById: uOwner });
  const firstCol = async (boardId: string) => (await P.kanbanColumn.findFirst({ where: { boardId }, orderBy: { position: "asc" } })).id as string;
  const colPriv = await firstCol(boardPriv.id);
  const colOpen = await firstCol(boardOpen.id);
  const colB = await firstCol(boardB.id);
  await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: boardOpen.id, userId: uStaff, role: "EDITOR" } }).catch(async () => {
    const { addMember } = (await import("@/lib/modules/kanban/members" as string)) as Any;
    await addMember({ tenantId: T, systemId: SYS.kanban, actorUserId: uOwner, actor: { userId: uOwner, role: "OWNER", unitAccess: ["*"], permissions: {} } }, boardOpen.id, uStaff, "EDITOR");
  });
  const cardPriv = must(await api("POST", "kanban", `/boards/${boardPriv.id}/cards`, { bearer: KEY.kanban.raw, body: { columnId: colPriv, title: `การ์ดส่วนตัว ${rand}` } }), "card priv").id as string;
  const cardOpen = must(await api("POST", "kanban", `/boards/${boardOpen.id}/cards`, { bearer: KEY.kanban.raw, body: { columnId: colOpen, title: `การ์ดรวม ${rand}` } }), "card open").id as string;
  const cardB = must(await api("POST", "kanban", `/boards/${boardB.id}/cards`, { bearer: KEYB.kanban.raw, body: { columnId: colB, title: `การ์ด ${SECRET}` } }), "card B").id as string;

  // ฟิลด์ระบบของสมาชิก (ร้านจริงได้จาก member-backfill-fields) — หน้าโปรไฟล์แสดงช่องส่วนบุคคลผ่านส่วนพวกนี้เท่านั้น
  {
    const base = { tenantId: T, systemId: SYS.member };
    const s0 = await P.memberSection.create({ data: { ...base, key: "general", label: "ข้อมูลทั่วไป", isSystem: true } });
    const F = [["firstName", "TEXT"], ["lastName", "TEXT"], ["nickname", "TEXT"], ["phone", "TEXT"], ["email", "TEXT"], ["birthDate", "DATE"], ["gender", "TEXT"], ["source", "TEXT"]];
    await P.memberField.createMany({ data: F.map(([key, type], i) => ({ ...base, sectionId: s0.id, key, label: key, type, isSystem: true, systemKey: key, sortOrder: i })) });
  }
  const PHONE = `08${String(10_000_000 + (parseInt(rand, 16) % 89_999_999))}`;
  const SENS = `แพ้ยา${rand}`;
  const sec = must(await api("POST", "member", "/fields/sections", { bearer: KEY.member.raw, body: { key: "health", label: "สุขภาพ", sensitive: true } }), "section");
  const secId = (sec.id ?? sec.section?.id) as string;
  must(await api("POST", "member", "/fields", { bearer: KEY.member.raw, body: { sectionId: secId, key: "allergy", label: "แพ้อะไร", type: "TEXT", sensitive: true } }), "field");
  const memA = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { firstName: "สมใจ", phone: PHONE, source: "WALK_IN", homeUnitId: UA } }), "member A").customerId as string;
  const memFar = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { firstName: `ไกล${rand}`, phone: `09${PHONE.slice(2)}`, source: "WALK_IN", homeUnitId: UB } }), "member far").customerId as string;
  must(await api("PATCH", "member", `/members/${memA}`, { bearer: KEY.member.raw, body: { fields: { allergy: SENS } } }), "sensitive value");
  const memB = must(await api("POST", "member", "/members", { bearer: KEYB.member.raw, body: { firstName: SECRET, phone: `06${PHONE.slice(2)}`, source: "WALK_IN" } }), "member B").customerId as string;
  const conA = must(await api("POST", "crm", "/contacts", { bearer: KEY.crm.raw, body: { firstName: `ผู้ติดต่อ ${rand}`, phone: `0811${PHONE.slice(4)}` } }), "contact A").contactId as string;
  const conB = must(await api("POST", "crm", "/contacts", { bearer: KEYB.crm.raw, body: { firstName: SECRET } }), "contact B").contactId as string;
  const accA = must(await api("POST", "account", "/contacts", { bearer: KEY.account.raw, body: { kind: "BOTH", name: `คู่ค้า ${rand}` } }), "acc contact A").id as string;
  const accB = must(await api("POST", "account", "/contacts", { bearer: KEYB.account.raw, body: { kind: "BOTH", name: SECRET } }), "acc contact B").id as string;
  const mkDoc = async (type: string) => must(await api("POST", "account", "/documents", { bearer: KEY.account.raw, body: { type, contactId: accA, lines: [{ description: "ทดสอบ", qty: 1, unitPriceSatang: 10_000 }] } }), `doc ${type}`).id as string;
  const docSale = await mkDoc("QUOTATION");
  const docExp = await mkDoc("EXPENSE");

  // ของที่ข้อ 9.3 ทำลาย (แยกจากของที่ข้ออื่นใช้เทียบ)
  const docVoid = await mkDoc("QUOTATION");
  must(await api("POST", "account", `/documents/${docVoid}/issue`, { bearer: KEY.account.raw, body: {} }), "issue quotation");
  const conDel = must(await api("POST", "crm", "/contacts", { bearer: KEY.crm.raw, body: { firstName: `ผู้ติดต่อเก็บ ${rand}` } }), "contact del").contactId as string;
  const segA = must(await api("POST", "member", "/segments", { bearer: KEY.member.raw, body: { name: `กลุ่ม ${rand}`, definition: { groups: [] } } }), "segment").id as string;
  const voucherFar = must(await api("POST", "member", "/vouchers", { bearer: KEY.member.raw, body: { customerIds: [memFar], origin: "API", adhoc: { kind: "FIXED", value: 5_000, validDays: 30 } } }), "voucher far");
  const vFar = (await P.voucher.findFirst({ where: { tenantId: T, customerId: memFar } }))?.id as string;
  if (!vFar) throw new Error(`fixture voucher: ${cut(voucherFar)}`);
  const { loadAppModule } = await import("@/lib/api/app-modules");
  const { appAccessProblems, appOpsOf, inputShapeOf } = await import("@/lib/api/app-access");
  const { dispatchApp } = await import("@/lib/api/app-gateway");
  /** ล้างถังเพดานอัตราของคนชุดนี้ (ชุดข้อสอบยิงถี่กว่าคนจริง — ข้อ 14 ทดสอบถังโดยเฉพาะ) */
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: USERS.map((u) => ({ key: { contains: u } })) } });

  /** op อ่านตัวแทนโมดูลละ 1 + path ของแถวร้านอื่น */
  const READ: Record<Mod, string> = { kanban: "/boards", member: "/members", crm: "/contacts", account: "/contacts" };
  const FOREIGN: Record<Mod, string> = { kanban: `/boards/${boardB.id}`, member: `/members/${memB}`, crm: `/contacts/${conB}`, account: `/contacts/${accB}` };
  const WRITE: Record<Mod, { method: string; path: string; body: Any }> = {
    kanban: { method: "POST", path: `/boards/${boardOpen.id}/cards`, body: { columnId: colOpen, title: `เขียนจากแอป ${rand}` } },
    member: { method: "POST", path: "/members", body: { firstName: `เขียนจากแอป ${rand}`, phone: `0655${PHONE.slice(4)}`, source: "WALK_IN", homeUnitId: UA } },
    crm: { method: "POST", path: "/contacts", body: { firstName: `เขียนจากแอป ${rand}` } },
    account: { method: "POST", path: "/contacts", body: { kind: "CUSTOMER", name: `เขียนจากแอป ${rand}` } },
  };
  const both = { in: [T, TB, TS] };
  /** จำนวนแถวธุรกิจที่การเขียนใด ๆ ของชุดนี้จะขยับ */
  const biz = async () =>
    (await Promise.all([
      P.kanbanCard.count({ where: { board: { tenantId: both } } }),
      ...(["kanbanBoard", "kanbanInboxItem", "kanbanComment", "customer", "voucher", "pointLedger", "memberConsent", "memberChannelIdentity", "memberAttribution", "memberSegment", "coupon", "crmContact", "accountContact", "accountDocument", "webhookEndpoint", "apiKey"] as const).map((t) => P[t].count({ where: { tenantId: both } })),
    ])).join("/");
  /** แถวธุรกิจ + แถวกันซ้ำ + audit — ใช้พิสูจน์ "ไม่มีแถวถูกเขียน" */
  const rows = async () => {
    const [a, g, h] = await Promise.all([
      biz(),
      P.apiIdempotency.count({ where: { tenantId: both } }),
      P.auditLog.count({ where: { tenantId: both, NOT: { action: { contains: "sensitive" } } } }),
    ]);
    return [a, g, h].join("/");
  };
  /** โปรไฟล์จาก REST → รูปที่แอปต้องได้ เมื่อทุกฟิลด์ดูได้และไม่มีช่องทางที่ผูก: ไทม์ไลน์ไม่มี `data` (เว็บไม่ส่ง) · โค้ด voucher `V-…` เหลือหัว 2 ท้าย 2 */
  const maskCodes = (v: string) => v.replace(/V-[A-Z0-9]{6}(?![A-Z0-9])/g, (c) => `V-xxxx${c.slice(-2)}`);
  const asWeb = ({ attribution: _a, profile: { partyId: _p, referredById: _r, ...profile } = {} as Any, ...d }: Any) => ({ ...d, profile, history: (d.history ?? []).map(({ data: _d, ...h }: Any) => ({ ...h, title: maskCodes(h.title), summary: maskCodes(h.summary) })) });
  const at = (tok: string | null, m: Mod, extra: Opts = {}): Opts => ({ bearer: tok, tenant: T, sys: SYS[m], ...extra });

  // ═══ APPGW-1 ตัวตน ═══
  {
    const before = await rows();
    const bad: string[] = [];
    const uTmp = await mkUser("tmp");
    await join(uTmp, T, "OWNER");
    const [tRev, tExp, tIdle] = await Promise.all([token(uTmp), token(uTmp), token(uTmp)]) as [string, string, string];
    const { sha256 } = await import("@/lib/core/hash");
    const alive = await app("GET", "kanban", READ.kanban, at(tRev, "kanban"));
    await revokeMobileToken(tRev);
    await P.session.update({ where: { tokenHash: sha256(tExp) }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await P.session.update({ where: { tokenHash: sha256(tIdle) }, data: { idleExpiresAt: new Date(Date.now() - 1000) } });
    for (const m of MODULES) {
      for (const [n, tok] of [["ไม่มี", null], ["มั่ว", `มั่ว${rand}`.replace(/[^\x20-\x7e]/g, "x")], ["revoke", tRev], ["หมดอายุ", tExp], ["idle", tIdle]] as const) {
        const r = await app("GET", m, READ[m], at(tok, m));
        if (!denied(r, 401, "unauthorized")) bad.push(`${m}/${n}: ${sum(r)}`);
        const w = await app(WRITE[m].method, m, WRITE[m].path, at(tok, m, { body: WRITE[m].body }));
        if (!denied(w, 401, "unauthorized")) bad.push(`${m}/${n}/write: ${sum(w)}`);
      }
    }
    chk("1.0", "ตัวเทียบ: session เดียวกันก่อนถูก revoke ใช้ได้ (200)", alive.status === 200, "200", sum(alive));
    chk("1.1", "ไม่มี/มั่ว/revoke/หมดอายุ/idle → 401 ทั้งอ่านและเขียน 4 โมดูล", bad.length === 0, "401 unauthorized", bad.join(" ;; "));
    chk("1.2", "ไม่มีแถวถูกเขียน", (await rows()) === before, before, await rows());
  }

  // ═══ APPGW-2 สองประตูไม่รับกุญแจของกัน ═══
  {
    const before = await rows();
    const bad: string[] = [];
    for (const m of MODULES) {
      const a = await app("GET", m, READ[m], at(KEY[m].raw, m));
      if (!denied(a, 401, "unauthorized")) bad.push(`key→app ${m}: ${sum(a)}`);
      const aw = await app(WRITE[m].method, m, WRITE[m].path, at(KEY[m].raw, m, { body: WRITE[m].body }));
      if (!denied(aw, 401)) bad.push(`key→app write ${m}: ${sum(aw)}`);
      const b = await api("GET", m, READ[m], at(tOwner, m));
      if (!denied(b, 401, "unauthorized")) bad.push(`session→v1 ${m}: ${sum(b)}`);
      const bw = await api(WRITE[m].method, m, WRITE[m].path, at(tOwner, m, { body: WRITE[m].body }));
      if (!denied(bw, 401)) bad.push(`session→v1 write ${m}: ${sum(bw)}`);
    }
    chk("2.1", "คีย์ API ที่ประตูแอป → 401 · session แอปที่ /api/v1 → 401 (4 โมดูล · อ่าน+เขียน)", bad.length === 0, "401", bad.join(" ;; "));
    chk("2.2", "ไม่มีแถวถูกเขียน", (await rows()) === before, before, await rows());
  }

  // ═══ APPGW-3 ร้าน ═══
  {
    const before = await rows();
    const bad: string[] = [];
    for (const m of MODULES) {
      const cases: [string, Opts][] = [
        ["ไม่ส่งร้าน", { bearer: tOwner, sys: SYS[m] }],
        ["ไม่ใช่สมาชิก", at(tOut, m)],
        ["ร้านไม่มีจริง", { bearer: tOwner, tenant: "ไม่มีร้าน".replace(/[^\x20-\x7e]/g, "x"), sys: SYS[m] }],
        ["คำเชิญค้าง", at(tInvited, m)],
        ["ร้านถูกระงับ", { bearer: tOwner, tenant: TS, sys: SYS[m] }],
      ];
      for (const [n, o] of cases) {
        const r = await app("GET", m, READ[m], o);
        if (!denied(r, 403)) bad.push(`${m}/${n}: ${sum(r)}`);
        const w = await app(WRITE[m].method, m, WRITE[m].path, { ...o, body: WRITE[m].body });
        if (!denied(w, 403)) bad.push(`${m}/${n}/write: ${sum(w)}`);
      }
    }
    chk("3.1", "ไม่ส่งร้าน · ไม่ใช่สมาชิก · คำเชิญค้าง · SUSPENDED → 403 (4 โมดูล · อ่าน+เขียน)", bad.length === 0, "403", bad.join(" ;; "));
    chk("3.2", "ไม่มีแถวถูกเขียน", (await rows()) === before, before, await rows());
  }

  // ═══ APPGW-4 ระบบ ═══
  {
    const before = await rows();
    const bad: string[] = [];
    const strip = (r: Res) => JSON.stringify({ s: r.status, e: r.body?.error });
    for (const m of MODULES) {
      const none = await app("GET", m, READ[m], at(tOwner, m, { sys: null }));
      if (!denied(none, 400, "system_required")) bad.push(`${m}/ไม่ส่ง: ${sum(none)}`);
      const wrongType = SYS[m === "kanban" ? "member" : "kanban"];
      const [ghost, other, wrong] = [await app("GET", m, READ[m], at(tOwner, m, { sys: `c${rand}notexist` })), await app("GET", m, READ[m], at(tOwner, m, { sys: SYSB[m] })), await app("GET", m, READ[m], at(tOwner, m, { sys: wrongType }))];
      if (!denied(ghost, 403, "system_mismatch")) bad.push(`${m}/ไม่มีจริง: ${sum(ghost)}`);
      if (strip(other) !== strip(ghost)) bad.push(`${m}/ร้านอื่น≠ไม่มีจริง: ${sum(other)}`);
      if (strip(wrong) !== strip(ghost)) bad.push(`${m}/ผิดชนิด≠ไม่มีจริง: ${sum(wrong)}`);
      const w = await app(WRITE[m].method, m, WRITE[m].path, at(tOwner, m, { sys: SYSB[m], body: WRITE[m].body }));
      if (!denied(w, 403)) bad.push(`${m}/ร้านอื่น/write: ${sum(w)}`);
    }
    chk("4.1", "ไม่ส่งระบบ → 400 · ระบบร้านอื่น/ผิดชนิด → 403 คำตอบเหมือนระบบที่ไม่มีจริงทุกตัวอักษร", bad.length === 0, "400/403", bad.join(" ;; "));
    chk("4.2", "ไม่มีแถวถูกเขียน", (await rows()) === before, before, await rows());
    // เงื่อนไขของโมดูลที่ REST ตรวจก่อนถึง op: CRM รุ่นเดิม = 409 (ping ผ่าน)
    const v1 = await app("GET", "crm", "/contacts", at(tOwner, "crm", { sys: CRMV1 }));
    const v1w = await app("POST", "crm", "/contacts", at(tOwner, "crm", { sys: CRMV1, body: WRITE.crm.body }));
    const v1p = await app("GET", "crm", "/ping", at(tOwner, "crm", { sys: CRMV1 }));
    chk("4.3", "ระบบ CRM รุ่นเดิม → 409 crm_v2_disabled เหมือน REST (ping ตอบ 200) · ไม่มีแถวใหม่", denied(v1, 409, "crm_v2_disabled") && denied(v1w, 409, "crm_v2_disabled") && v1p.status === 200 && (await rows()) === before, "409/409/200", `${sum(v1)} | ${sum(v1w)} | ${sum(v1p)}`);
  }

  // ═══ APPGW-5 สิทธิ์ ═══
  {
    const NEED: Record<Mod, { read: string; write: string }> = {
      kanban: { read: "kanban.board.read", write: "kanban.card.create" },
      member: { read: "member.customer.read", write: "member.customer.create" },
      crm: { read: "crm.contact.read", write: "crm.contact.create" },
      account: { read: "account.contact.view", write: "account.contact.manage" },
    };
    const bad: string[] = [];
    for (const m of MODULES) {
      await setStaff({});
      const before = await rows();
      const r0 = await app("GET", m, READ[m], at(tStaff, m));
      if (!denied(r0, 403, "scope_missing") || r0.text.includes(rand)) bad.push(`${m} อ่านไม่มีสิทธิ์: ${sum(r0)}`);
      const w0 = await app(WRITE[m].method, m, WRITE[m].path, at(tStaff, m, { body: WRITE[m].body }));
      if (!denied(w0, 403, "scope_missing")) bad.push(`${m} เขียนไม่มีสิทธิ์: ${sum(w0)}`);
      await setStaff(perms(NEED[m].read));
      const r1 = await app("GET", m, READ[m], at(tStaff, m));
      if (r1.status !== 200) bad.push(`${m} อ่านมีสิทธิ์: ${sum(r1)}`);
      const w1 = await app(WRITE[m].method, m, WRITE[m].path, at(tStaff, m, { body: WRITE[m].body }));
      if (!denied(w1, 403, "scope_missing")) bad.push(`${m} มีแต่สิทธิ์อ่านแล้วเขียน: ${sum(w1)}`);
      if ((await rows()) !== before) bad.push(`${m}: มีแถวใหม่ทั้งที่ถูกปฏิเสธ ${before} → ${await rows()}`);
      await setStaff(perms(NEED[m].read, NEED[m].write));
      const w2 = await app(WRITE[m].method, m, WRITE[m].path, at(tStaff, m, { body: WRITE[m].body }));
      if (w2.status !== 200) bad.push(`${m} เขียนมีสิทธิ์: ${sum(w2)}`);
      await setStaff({});
      const r2 = await app("GET", m, READ[m], at(tStaff, m));
      if (!denied(r2, 403, "scope_missing")) bad.push(`${m} ถอนสิทธิ์แล้ว: ${sum(r2)}`);
    }
    chk("5.1", "STAFF: ไม่มีสิทธิ์ 403 scope_missing (อ่าน/เขียน · ไม่มีแถวใหม่) → ให้สิทธิ์ 200 → ถอนสิทธิ์ 403 ทันที (session เดิม · 4 โมดูล)", bad.length === 0, "403→200→403", bad.join(" ;; "));
    const uGone = await mkUser("gone");
    const mGone = await join(uGone, T, "OWNER");
    const tGone = await token(uGone);
    const g1 = await app("GET", "kanban", READ.kanban, at(tGone, "kanban"));
    await P.membership.delete({ where: { id: mGone.id } });
    const g2 = await app("GET", "kanban", READ.kanban, at(tGone, "kanban"));
    chk("5.2", "ถอดออกจากร้านกลาง session → คำขอถัดไป 403", g1.status === 200 && denied(g2, 403), "200→403", `${g1.status} → ${sum(g2)}`);
    // MANAGER ไม่ได้คีย์เฉพาะเจ้าของโดยปริยาย (§6.1 ของสมาชิก) — ตัวตัดสินต้องเป็นของโมดูล ไม่ใช่ evaluate ทั่วไป
    const mgPath = "/fields/layout?includeArchived=true"; // ช่องนี้มีเฉพาะหน้าตั้งค่าฟิลด์ (member.settings.manage)
    const [mgOk, mg, owAll] = [await app("GET", "member", READ.member, at(tMgr, "member")), await app("GET", "member", mgPath, at(tMgr, "member")), await app("GET", "member", mgPath, at(tOwner, "member"))];
    chk("5.3", "MANAGER: อ่านสมาชิกได้ แต่ช่องที่ต้องมี member.settings.manage ที่ไม่ได้มอบ = 403 · เจ้าของ 200", mgOk.status === 200 && denied(mg, 403, "scope_missing") && owAll.status === 200, "200/403/200", `${mgOk.status} / ${sum(mg)} / ${owAll.status}`);
    // สิทธิ์แพลตฟอร์มเพิ่ม (`requires`) — ยังไม่มี op จริงที่ใช้ ⇒ ทดสอบกลไกด้วยโมดูลจำลองผ่านประตูตัวจริง
    await setStaff(perms("kanban.board.read"));
    const q1 = await fakeGate("GET", "/need-key", at(tStaff, "kanban"));
    await setStaff(perms("kanban.board.read", "api.key.create"));
    const q2 = await fakeGate("GET", "/need-key", at(tStaff, "kanban"));
    chk("5.4", "op ที่ประกาศสิทธิ์แพลตฟอร์มเพิ่ม: มีแต่สิทธิ์ของโมดูล = 403 · ครบทั้งสอง = 200", denied(q1, 403, "scope_missing") && q2.status === 200, "403/200", `${sum(q1)} / ${sum(q2)}`);
    // ปุ่มเว็บที่สิทธิ์ต่างจาก op ของคีย์ (L4/L5) — ประตูต้องตามปุ่มเว็บทั้งสองทิศ
    const l45: string[] = [];
    const lab = must(await api("POST", "kanban", `/boards/${boardOpen.id}/labels`, { bearer: KEY.kanban.raw, body: { name: `ป้าย${rand}`, color: "RED" } }), "label").id as string;
    const tryAs = async (keys: string[], method: string, path: string, body: Any) => {
      await setStaff(perms(...keys));
      return app(method, "kanban", path, at(tStaff, "kanban", { body }));
    };
    const want = (n: string, r: Res, ok: boolean) => { if (ok ? r.status !== 200 : !denied(r, 403, "scope_missing")) l45.push(`${n}: ${sum(r)}`); };
    const card5 = must(await api("POST", "kanban", `/boards/${boardOpen.id}/cards`, { bearer: KEY.kanban.raw, body: { columnId: colOpen, title: `การ์ดสิทธิ์ ${rand}` } }), "card 5").id as string;
    want("ย้ายคอลัมน์ด้วย card.move", await tryAs(["kanban.card.move"], "POST", `/columns/${colOpen}/move`, {}), false);
    want("ย้ายคอลัมน์ด้วย column.create", await tryAs(["kanban.column.create"], "POST", `/columns/${colOpen}/move`, {}), true);
    want("ติดป้ายด้วย card.update", await tryAs(["kanban.card.update"], "PUT", `/cards/${card5}/labels`, { labelIds: [lab] }), false);
    want("ติดป้ายด้วย label.manage", await tryAs(["kanban.label.manage"], "PUT", `/cards/${card5}/labels`, { labelIds: [lab] }), true);
    want("ติดป้ายตอนสร้างด้วย card.create", await tryAs(["kanban.card.create"], "POST", `/boards/${boardOpen.id}/cards`, { columnId: colOpen, title: "แอบสร้างป้าย", labels: ["ป้ายใหม่"] }), false);
    want("ความเห็นด้วย card.update", await tryAs(["kanban.card.update"], "POST", `/cards/${card5}/comments`, { body: "จากแอป" }), true);
    want("จดกล่องงานเข้าด้วย board.read", await tryAs(["kanban.board.read"], "POST", "/inbox", { title: "จดไว้" }), true);
    must(await api("DELETE", "kanban", `/cards/${card5}`, { bearer: KEY.kanban.raw, body: { confirm: true, reason: "ทดสอบกู้คืน" } }), "archive 5");
    want("กู้การ์ดด้วย card.delete", await tryAs(["kanban.card.delete"], "POST", `/cards/${card5}/restore`, {}), false);
    want("กู้การ์ดด้วย card.update", await tryAs(["kanban.card.update"], "POST", `/cards/${card5}/restore`, {}), true);
    if ((await P.kanbanLabel.count({ where: { tenantId: T, name: "ป้ายใหม่" } })) !== 0) l45.push("มีป้ายใหม่ทั้งที่ถูกปฏิเสธ");
    chk("5.5", "บอร์ดงาน: สิทธิ์ตามปุ่มเว็บไม่ใช่ของคีย์ (ย้ายคอลัมน์ · ติดป้าย · ความเห็น · กู้การ์ด · กล่องงานเข้า)", l45.length === 0, "ตรงเว็บ", l45.join(" ;; "));
    await cool();
    await setStaff({});
  }

  // ═══ APPGW-6 ข้ามร้าน ═══
  {
    const a = await biz();
    const bad: string[] = [];
    for (const m of MODULES) {
      const w = await app(WRITE[m].method, m, WRITE[m].path, at(tOwner, m, { body: { ...WRITE[m].body, tenantId: TB, systemId: SYSB[m] } }));
      if (!(denied(w, 422, "validation"))) bad.push(`${m} body tenantId/systemId: ${sum(w)}`);
      const q = await app("GET", m, `${READ[m]}?tenantId=${TB}&systemId=${SYSB[m]}`, at(tOwner, m));
      if (q.text.includes(SECRET) || ![200, 422].includes(q.status)) bad.push(`${m} query: ${sum(q)}`);
      const f = await app("GET", m, FOREIGN[m], at(tOwner, m));
      if (!denied(f, 404)) bad.push(`${m} id ร้านอื่น: ${sum(f)}`);
    }
    const FW: [Mod, string, string, Any][] = [
      ["kanban", "PATCH", `/cards/${cardB}`, { title: "ถูกแก้" }],
      ["kanban", "POST", `/boards/${boardB.id}/cards`, { columnId: colB, title: "ข้ามร้าน" }],
      ["member", "PUT", `/members/${memB}/tags`, { add: ["x"] }],
      ["crm", "PATCH", `/contacts/${conB}`, { firstName: "ถูกแก้" }],
      ["account", "PATCH", `/contacts/${accB}`, { name: "ถูกแก้" }],
    ];
    const snap = async () => JSON.stringify([await P.kanbanCard.findUnique({ where: { id: cardB } }), await P.customer.findUnique({ where: { id: memB } }), await P.crmContact.findUnique({ where: { id: conB } }), await P.accountContact.findUnique({ where: { id: accB } })], (_k, v) => (typeof v === "bigint" ? String(v) : v));
    const s0 = await snap();
    const auditB = await P.auditLog.count({ where: { tenantId: TB } });
    for (const [m, method, path, body] of FW) {
      const r = await app(method, m, path, at(tOwner, m, { body }));
      if (!denied(r, 404)) bad.push(`${m} ${method} ${path}: ${sum(r)}`);
    }
    if ((await snap()) !== s0 || (await P.auditLog.count({ where: { tenantId: TB } })) !== auditB) bad.push("แถวของร้าน B เปลี่ยน");
    chk("6.1", "tenantId/systemId ปลอมใน body → 422 · ใน query ไม่ข้ามร้าน · id ร้านอื่น → 404 ไม่รั่ว · แถวร้านอื่นไม่เปลี่ยน", bad.length === 0, "422/404", bad.join(" ;; "));
    const ctl = await app("GET", "kanban", `/boards/${boardB.id}`, { bearer: tOwner, tenant: TB, sys: SYSB.kanban });
    chk("6.2", "ตัวเทียบ: คนเดียวกันเปิดร้าน B ด้วยหัวของร้าน B → 200 เห็นบอร์ด", ctl.status === 200 && ctl.text.includes(SECRET), "200", sum(ctl));
    const b = await biz();
    chk("6.3", "ไม่มีแถวธุรกิจใหม่จากคำขอที่ถูกปฏิเสธ", a === b, a, b);
  }

  // ═══ APPGW-7 ผลเท่ากับ REST ═══
  {
    const paths: [Mod, string][] = [
      ["kanban", "/boards"], ["kanban", `/boards/${boardPriv.id}`], ["kanban", `/cards/${cardPriv}`],
      ["member", "/members"], ["member", `/members/${memFar}`], ["member", "/fields/layout"],
      ["crm", "/contacts"], ["crm", `/contacts/${conA}`],
      ["member", `/members/${memFar}/consents`], ["member", `/members/${memFar}/tier`], ["member", `/members/${memFar}/stamps`],
      ["account", "/contacts"], ["account", "/documents?type=QUOTATION"], ["account", `/contacts/${accA}`], ["account", `/documents/${docSale}`], ["account", `/documents/${docExp}`],
    ];
    const bad: string[] = [];
    for (const [m, p] of paths) {
      const r = await api("GET", m, p, { bearer: KEY[m].raw });
      const a = await app("GET", m, p, at(tOwner, m));
      if (p === `/members/${memFar}` && r.body?.data) r.body.data = asWeb(r.body.data); // ต่างจาก REST โดยตั้งใจ (ข้อ 13.4–13.7)
      if (m === "crm" && r.body?.data) { // ประตูแอปแคบกว่า REST โดยตั้งใจ: ไม่ส่งรหัส LINE/รหัสตัวตนกลาง บอกแค่ hasLine
        const d = r.body.data;
        const thin = ({ partyId, lineUserId, ...c }: Any) => { if (partyId === undefined || lineUserId === undefined) bad.push(`crm ${p}: REST ไม่มี partyId/lineUserId ให้เทียบ`); return { ...c, hasLine: !!lineUserId }; };
        const sections = (d.fields?.sections ?? []).map((s: Any) => ({ ...s, fields: s.fields.filter((f: Any) => f.key !== "lineUserId" && f.key !== "partyId") }));
        r.body.data = d.contact ? { ...d, contact: thin(d.contact), fields: { ...d.fields, sections } } : { ...d, items: d.items.map(thin) };
        if (/lineUserId|partyId/.test(a.text)) bad.push(`crm ${p}: ประตูแอปส่งรหัสดิบ`);
      }
      const same = r.status === 200 && a.status === 200 && isDeepStrictEqual(r.body?.data, a.body?.data) && isDeepStrictEqual(r.body?.page, a.body?.page);
      if (!same) {
        const diff = Object.keys({ ...(r.body?.data ?? {}), ...(a.body?.data ?? {}) }).filter((k) => !isDeepStrictEqual(r.body?.data?.[k], a.body?.data?.[k]));
        bad.push(`${m} ${p}: v1=${r.status} app=${a.status} ต่างที่ [${diff.join(",")}] ${diff.slice(0, 2).map((k) => `${cut(r.body?.data?.[k], 90)} ≠ ${cut(a.body?.data?.[k], 90)}`).join(" | ")}`);
      }
    }
    chk("7.1", `data (และ page) เท่ากันทุกตัวอักษร: คีย์เต็ม /api/v1 = OWNER ประตูแอป · ผู้ติดต่อ CRM แคบกว่า REST สองช่อง (${paths.length} op · 4 โมดูล)`, bad.length === 0, "เท่ากัน", bad.join(" ;; "));
    const h = await app("GET", "kanban", "/boards", at(tOwner, "kanban"));
    chk("7.2", "หัวคำตอบครบ (X-Request-Id ตรง body · X-RateLimit-Limit/Remaining)", h.headers.get("x-request-id") === h.body?.requestId && !!h.headers.get("x-ratelimit-limit") && !!h.headers.get("x-ratelimit-remaining"), "ครบ", [...h.headers.entries()].join(","), "MAJOR");
    const na = await app("PUT", "kanban", "/boards", at(tOwner, "kanban", { body: {} }));
    chk("7.3", "method ไม่รองรับ → 405 + Allow เหมือน REST", na.status === 405 && /GET/.test(na.headers.get("allow") ?? ""), "405", sum(na), "MAJOR");
    const bent: string[] = [];
    for (const m of MODULES) {
      const p = await app("GET", m, "/ping", at(tOwner, m));
      if (p.status !== 200 || (m !== "account" && p.body?.data?.role !== "OWNER") || ["scopes", "boardRole", "apiRole"].some((k) => k in (p.body?.data ?? {}))) bent.push(`${m}: ${sum(p)}`);
    }
    chk("7.4", "ping ทางแอป: บอกบทบาทในร้านจริง ไม่มีช่องของคีย์ (scopes/boardRole/apiRole)", bent.length === 0, "OWNER", bent.join(" ;; "), "MAJOR");
    const odd = await app("GET", "kanban", "/boards/%E0%A4%A", at(tOwner, "kanban"));
    chk("7.5", "path ถอดรหัสไม่ได้ → ซอง error มาตรฐาน ไม่ throw ออกจาก route", odd.status >= 400 && typeof odd.body?.requestId === "string" && !!odd.body?.error?.code, "ซอง", sum(odd), "MAJOR");
  }

  // ═══ APPGW-8 กันซ้ำ ═══
  {
    const path = `/boards/${boardOpen.id}/cards`;
    const mkBody = (t: string) => ({ columnId: colOpen, title: `${t} ${rand}` });
    const n = (t: string) => P.kanbanCard.count({ where: { boardId: boardOpen.id, title: `${t} ${rand}` } });
    const before = await rows();
    const no = await app("POST", "kanban", path, at(tOwner, "kanban", { body: mkBody("ไม่มีคีย์"), idem: null }));
    const noRest = await api("POST", "kanban", path, { bearer: KEY.kanban.raw, body: mkBody("ไม่มีคีย์"), idem: null });
    chk("8.1", "ไม่ส่ง Idempotency-Key → error เดียวกับ REST (400 idempotency_required) ไม่มีแถว", denied(no, 400, "idempotency_required") && isDeepStrictEqual(no.body?.error, noRest.body?.error) && (await rows()) === before, "400", `${sum(no)} vs ${sum(noRest)}`);
    const k = `${TAG}-idem-1`;
    const r1 = await app("POST", "kanban", path, at(tOwner, "kanban", { body: mkBody("ซ้ำ"), idem: k }));
    const r2 = await app("POST", "kanban", path, at(tOwner, "kanban", { body: mkBody("ซ้ำ"), idem: k }));
    const audits = await P.auditLog.count({ where: { tenantId: T, action: "kanban.api.cards.create", actorId: uOwner } });
    const auditsReq = await P.auditLog.count({ where: { tenantId: T, after: { path: ["requestId"], equals: r1.body?.requestId ?? "-" } } });
    chk("8.2", "ส่งซ้ำคีย์เดิม → คำตอบเดิม + Idempotent-Replayed · การ์ด 1 ใบ · audit 1 แถว", r1.status === 200 && r2.status === 200 && r2.headers.get("idempotent-replayed") === "true" && isDeepStrictEqual(r1.body, r2.body) && (await n("ซ้ำ")) === 1 && audits === 1 && auditsReq === 1, "replay", `${r1.status}/${r2.status} cards=${await n("ซ้ำ")} audits=${audits}/${auditsReq}`);
    const r3 = await app("POST", "kanban", path, at(tOwner, "kanban", { body: mkBody("เนื้อต่าง"), idem: k }));
    chk("8.3", "คีย์เดิมเนื้อต่าง → 409 idempotency_conflict ไม่มีการ์ด", denied(r3, 409, "idempotency_conflict") && (await n("เนื้อต่าง")) === 0, "409", sum(r3));
    await setStaff(perms("kanban.board.read", "kanban.card.create"));
    const p2 = await app("POST", "kanban", path, at(tStaff, "kanban", { body: mkBody("คนที่สอง"), idem: k }));
    const pb = await app("POST", "kanban", `/boards/${boardB.id}/cards`, { bearer: tOwner, tenant: TB, sys: SYSB.kanban, body: { columnId: colB, title: `ร้านสอง ${rand}` }, idem: k });
    const pk = await api("POST", "kanban", path, { bearer: KEY.kanban.raw, body: mkBody("คีย์ API"), idem: k });
    const fresh = [p2, pb, pk].every((r) => r.status === 200 && !r.headers.get("idempotent-replayed"));
    const idemRows = (await P.apiIdempotency.findMany({ where: { idemKey: k }, select: { keyId: true, tenantId: true } })) as { keyId: string; tenantId: string }[];
    chk("8.4", "คีย์เดียวกันจากอีกคน · อีกร้าน (คนเดิม) · คีย์ API → ทำงานใหม่ทั้งสาม ไม่ชนกัน · แถวกันซ้ำ 4 เจ้าของ", fresh && (await n("คนที่สอง")) === 1 && (await n("คีย์ API")) === 1 && idemRows.length === 4 && new Set(idemRows.map((x) => x.keyId)).size === 4, "4 แถว", `${sum(p2)} | ${sum(pb)} | ${sum(pk)} | ${JSON.stringify(idemRows)}`);
    const appRows = idemRows.filter((x) => x.keyId !== KEY.kanban.id);
    const clash = await P.apiKey.count({ where: { id: { in: appRows.map((x) => x.keyId) } } });
    chk("8.5", "เจ้าของแถวกันซ้ำของแอปไม่ใช่ id คีย์จริง", appRows.length === 3 && clash === 0 && appRows.every((x) => x.keyId.includes(":")), "u:…", JSON.stringify(appRows));
    // ระบบต่าง (หัว) + path/เนื้อ/คีย์เดียวกัน ต้องไม่ได้คำตอบของอีกระบบ
    const kb = `${TAG}-idem-sys`;
    const s1 = await app("POST", "kanban", "/boards", at(tOwner, "kanban", { body: { name: `สองระบบ ${rand}` }, idem: kb }));
    const s2 = await app("POST", "kanban", "/boards", at(tOwner, "kanban", { sys: KANBAN2, body: { name: `สองระบบ ${rand}` }, idem: kb }));
    chk("8.6", "คีย์เดิมแต่ระบบต่าง → ไม่ตอบผลของอีกระบบ (409 หรือทำใหม่)", s1.status === 200 && (denied(s2, 409) || (s2.status === 200 && s2.body?.data?.id !== s1.body?.data?.id)) && s2.headers.get("idempotent-replayed") !== "true", "ไม่ replay ข้ามระบบ", sum(s2), "MAJOR");
    // ชั้นบริการที่กันซ้ำด้วยคีย์เอง (createMember) ต้องไม่ข้ามคน
    await setStaff(perms("member.customer.create"));
    const km = `${TAG}-idem-mem`;
    const m1 = await app("POST", "member", "/members", at(tOwner, "member", { body: { firstName: `หนึ่ง${rand}`, phone: `0621${PHONE.slice(4)}`, source: "WALK_IN", homeUnitId: UA }, idem: km }));
    const m2 = await app("POST", "member", "/members", at(tStaff, "member", { body: { firstName: `สอง${rand}`, phone: `0622${PHONE.slice(4)}`, source: "WALK_IN", homeUnitId: UA }, idem: km }));
    const m3 = await app("POST", "member", "/members", at(tOwner, "member", { body: { firstName: "กรอกไม่ครบ", source: "WALK_IN" }, idem: km }));
    chk("8.7", "สมัครสมาชิก: คีย์เดียวกันคนละคน = สมาชิกคนละคน · โหมด `key` คนเดิมเนื้อต่าง = คำตอบเดิม", m1.status === 200 && m2.status === 200 && !!m1.body?.data?.customerId && m1.body.data.customerId !== m2.body?.data?.customerId && m3.headers.get("idempotent-replayed") === "true" && m3.body?.data?.customerId === m1.body.data.customerId, "ต่างคน/replay", `${sum(m1)} | ${sum(m2)} | ${sum(m3)}`);
    // เล่นซ้ำหลังถอนสิทธิ์ = ปฏิเสธ (ด่านตัวตนมาก่อนแถวกันซ้ำ) · ค่าลับคืนครั้งเดียวและไม่ลงฐาน
    await setStaff(perms("kanban.card.create"));
    const kv = `${TAG}-idem-revoked`;
    const v1r = await app("POST", "kanban", path, at(tStaff, "kanban", { body: mkBody("ถอนสิทธิ์"), idem: kv }));
    await setStaff({});
    const v2r = await app("POST", "kanban", path, at(tStaff, "kanban", { body: mkBody("ถอนสิทธิ์"), idem: kv }));
    chk("8.9", "ส่งซ้ำคีย์เดิมหลังถูกถอนสิทธิ์ → 403 ไม่ได้คำตอบเก่า", v1r.status === 200 && denied(v2r, 403, "scope_missing"), "200→403", `${sum(v1r)} → ${sum(v2r)}`);
    const ks = `${TAG}-idem-secret`;
    const [x1, x2] = [await fakeGate("POST", "/secret", at(tOwner, "kanban", { body: {}, idem: ks })), await fakeGate("POST", "/secret", at(tOwner, "kanban", { body: {}, idem: ks }))];
    const stored = JSON.stringify(await P.apiIdempotency.findFirst({ where: { idemKey: ks } }));
    const { ACCOUNT_OPS } = (await import("@/lib/modules/account/api/registry" as string)) as { ACCOUNT_OPS: Any[] };
    const inv = ACCOUNT_OPS.find((o) => o.id === "accountants.invite");
    chk("8.10", "ค่าลับ: ครั้งแรกได้ · เล่นซ้ำ null · ไม่ลงแถวกันซ้ำ · ลิงก์เชิญนักบัญชีประกาศเป็นค่าลับ", x1.body?.data?.link?.includes(SECRET) && x2.headers.get("idempotent-replayed") === "true" && x2.body?.data?.link === null && !stored.includes(SECRET) && inv?.replaySecrets?.includes("link"), "ค่า/null", `${x1.status} ${sum(x2)} secrets=${inv?.replaySecrets}`);
    // R2-L7: เล่นซ้ำของ op ที่มี guard — ต้องผ่าน guard ก่อนได้คำตอบเก่า · กติกาธุรกิจ (precondition) ไม่ขวางการตอบซ้ำ
    const FO = (idem: string) => at(tOwner, "kanban", { body: {}, idem });
    const g1 = await fakeGate("POST", "/guarded", FO(`${TAG}-g1`));
    sw.guard = false;
    const [g2, g3] = [await fakeGate("POST", "/guarded", FO(`${TAG}-g1`)), await fakeGate("POST", "/guarded", FO(`${TAG}-g2`))];
    const heldBad = await P.apiIdempotency.count({ where: { idemKey: `${TAG}-g2` } });
    sw.guard = true;
    const [g4, g5] = [await fakeGate("POST", "/guarded", FO(`${TAG}-g1`)), await fakeGate("POST", "/guarded", FO(`${TAG}-g2`))];
    const q1 = await fakeGate("POST", "/ruled", FO(`${TAG}-q1`));
    sw.rule = false;
    const [q2, q3] = [await fakeGate("POST", "/ruled", FO(`${TAG}-q1`)), await fakeGate("POST", "/ruled", FO(`${TAG}-q2`))];
    sw.rule = true;
    const rep = (x: Res) => x.headers.get("idempotent-replayed") === "true";
    chk("8.11", "guard ไม่ผ่านแล้ว: ส่งซ้ำคีย์เดิม = 404 ไม่ได้คำตอบเก่า · คำขอใหม่ = 404 ไม่จองแถวกันซ้ำ · กลับมาผ่าน = ตอบซ้ำ/ทำงานได้ · precondition: ซ้ำ = คำตอบเดิม ใหม่ = ปฏิเสธ", g1.status === 200 && denied(g2, 404) && !g2.text.includes(`"v"`) && denied(g3, 404) && heldBad === 0 && rep(g4) && g5.status === 200 && !rep(g5) && q1.status === 200 && rep(q2) && q2.status === 200 && denied(q3, 404), "404/ตอบซ้ำ", [g1, g2, g3, g4, g5, q1, q2, q3].map(sum).join(" | "));
    {
      const lab = must(await api("POST", "kanban", `/boards/${boardOpen.id}/labels`, { bearer: KEY.kanban.raw, body: { name: `ป้ายซ้ำ${rand}`, color: "BLUE" } }), "label g").id as string;
      const card = must(await api("POST", "kanban", path, { bearer: KEY.kanban.raw, body: mkBody("ป้ายซ้ำ") }), "card g").id as string;
      await setStaff(perms("kanban.label.manage"));
      const send = () => app("PUT", "kanban", `/cards/${card}/labels`, at(tStaff, "kanban", { body: { labelIds: [lab] }, idem: `${TAG}-real-guard` }));
      const n1 = await send();
      const role = (r: string) => P.kanbanBoardMember.updateMany({ where: { boardId: boardOpen.id, userId: uStaff }, data: { role: r } });
      await role("VIEWER");
      const n2 = await send();
      await role("EDITOR");
      const n3 = await send();
      chk("8.12", "op จริงที่มี guard (ติดป้าย): ถูกลดเป็นผู้ดูบอร์ดแล้วส่งซ้ำ → 403 ไม่ได้คำตอบเก่า · คืนบทบาท → ตอบซ้ำ", n1.status === 200 && denied(n2, 403) && n3.status === 200 && rep(n3), "200/403/ซ้ำ", [n1, n2, n3].map(sum).join(" | "));
      await setStaff({});
    }
    // ยิงพร้อมกัน
    const kc = `${TAG}-idem-race`;
    const race = await Promise.all(Array.from({ length: 5 }, () => app("POST", "kanban", path, at(tOwner, "kanban", { body: mkBody("พร้อมกัน"), idem: kc }))));
    chk("8.8", "ยิงพร้อมกัน 5 ครั้งคีย์เดียว → การ์ด 1 ใบ (ที่เหลือ 409 in_progress/replay)", (await n("พร้อมกัน")) === 1 && race.every((r) => r.status === 200 || code(r) === "idempotency_in_progress"), "1 ใบ", race.map((r) => `${r.status}${code(r) ?? ""}`).join(","));
    await setStaff({});
  }

  // ═══ APPGW-9 danger ═══
  {
    const st = async () => (await P.kanbanCard.findUnique({ where: { id: cardOpen } })).status as string;
    const before = await rows();
    const a = await app("DELETE", "kanban", `/cards/${cardOpen}`, at(tOwner, "kanban", { body: { reason: "ทดสอบเก็บการ์ด" } }));
    const a2 = await app("DELETE", "kanban", `/cards/${cardOpen}`, at(tOwner, "kanban", { body: { confirm: "true", reason: "ทดสอบเก็บการ์ด" } }));
    const b = await app("DELETE", "kanban", `/cards/${cardOpen}`, at(tOwner, "kanban", { body: { confirm: true } }));
    const bs = await app("DELETE", "kanban", `/cards/${cardOpen}`, at(tOwner, "kanban", { body: { confirm: true, reason: "สั้น" } }));
    chk("9.1", "ไม่มี confirm:true → 409 · ไม่มี/สั้น reason → 422 · ไม่มีอะไรเปลี่ยน", denied(a, 409, "confirm_required") && denied(a2, 409, "confirm_required") && denied(b, 422, "validation") && denied(bs, 422, "validation") && (await st()) === "ACTIVE" && (await rows()) === before, "409/409/422/422", [a, a2, b, bs].map(sum).join(" | "));
    const c = await app("DELETE", "kanban", `/cards/${cardOpen}`, at(tOwner, "kanban", { body: { confirm: true, reason: "ทดสอบเก็บการ์ดจากแอป" } }));
    const au = await P.auditLog.findFirst({ where: { tenantId: T, after: { path: ["requestId"], equals: c.body?.requestId ?? "-" } } });
    chk("9.2", "confirm + reason → 200 · การ์ด ARCHIVED · audit มี reason + via app", c.status === 200 && (await st()) === "ARCHIVED" && au?.after?.reason === "ทดสอบเก็บการ์ดจากแอป" && au?.after?.via === "app", "200", `${sum(c)} ${cut(au?.after)}`);
    // โมดูลอื่น: ลบกลุ่มลูกค้า · เก็บถาวรผู้ติดต่อ CRM · ยกเลิกเอกสารบัญชี
    const DG: [Mod, string, string, () => Promise<boolean>][] = [
      ["member", "DELETE", `/segments/${segA}`, async () => (await P.memberSegment.count({ where: { id: segA } })) === 0],
      ["crm", "POST", `/contacts/${conDel}/archive`, async () => !!(await P.crmContact.findUnique({ where: { id: conDel } })).archivedAt],
      ["account", "POST", `/documents/${docVoid}/void`, async () => (await P.accountDocument.findUnique({ where: { id: docVoid } })).status === "VOIDED"],
    ];
    const dbad: string[] = [];
    for (const [m, method, p, done] of DG) {
      const pre = await rows();
      const [n1, n2] = [await app(method, m, p, at(tOwner, m, { body: { reason: "ทดสอบคำสั่งอันตราย" } })), await app(method, m, p, at(tOwner, m, { body: { confirm: true } }))];
      await setStaff({});
      const n3 = await app(method, m, p, at(tStaff, m, { body: { confirm: true, reason: "ไม่มีสิทธิ์ทำ" } }));
      if (!denied(n1, 409, "confirm_required") || !denied(n2, 422, "validation") || !denied(n3, 403) || (await done()) || (await rows()) !== pre) dbad.push(`${m}: ${[n1, n2, n3].map(sum).join(" | ")}`);
      const y = await app(method, m, p, at(tOwner, m, { body: { confirm: true, reason: "ทดสอบคำสั่งอันตราย" } }));
      const ya = await P.auditLog.findFirst({ where: { tenantId: T, after: { path: ["requestId"], equals: y.body?.requestId ?? "-" } } });
      if (y.status !== 200 || !(await done()) || ya?.after?.via !== "app" || ya?.after?.reason !== "ทดสอบคำสั่งอันตราย") dbad.push(`${m} ยืนยันแล้ว: ${sum(y)} ${cut(ya?.after)}`);
    }
    chk("9.3", "danger ของสมาชิก/CRM/บัญชี: ไม่ confirm 409 · ไม่มีเหตุผล 422 · ไม่มีสิทธิ์ 403 (ไม่เปลี่ยน) · ครบ = 200 + audit", dbad.length === 0, "409/422/403/200", dbad.join(" ;; "));
    await setStaff({});
  }

  // ═══ APPGW-10 audit ═══
  {
    const bad: string[] = [];
    for (const m of MODULES) {
      const body = m === "member" ? { ...WRITE.member.body, firstName: `ออดิต${rand}`, phone: `0633${PHONE.slice(4)}` } : m === "account" ? { ...WRITE.account.body, name: `ออดิต ${rand}` } : WRITE[m].body;
      const r = await app(WRITE[m].method, m, WRITE[m].path, at(tOwner, m, { body }));
      const row = await P.auditLog.findFirst({ where: { tenantId: T, after: { path: ["requestId"], equals: r.body?.requestId ?? "-" } } });
      const opId = { kanban: "cards.create", member: "members.create", crm: "contacts.create", account: "contacts.create" }[m];
      if (r.status !== 200 || row?.actorType !== "USER" || row?.actorId !== uOwner || row?.after?.via !== "app" || row?.after?.opId !== opId) bad.push(`${m}: ${sum(r)} ${cut({ t: row?.actorType, a: row?.actorId === uOwner, after: row?.after })}`);
    }
    chk("10.1", "งานเขียน 4 โมดูล: actorType USER · actorId = คนที่ล็อกอิน · via app · opId ถูก", bad.length === 0, "ครบ", bad.join(" ;; "));
    const all = (await P.auditLog.findMany({ where: { tenantId: both, actorId: { in: USERS }, actorType: "USER" }, select: { action: true, after: true, before: true } })) as Any[];
    const ai = all.filter((a) => /ผู้ช่วย|ai-assistant|ai-proposal/.test(JSON.stringify(a)));
    chk("10.2", `ไม่มีแถว audit ของคนในแอปที่พูดถึงผู้ช่วย AI (${all.length} แถว)`, all.length > 0 && ai.length === 0, "0", ai.slice(0, 3));
    const ping = await app("GET", "kanban", "/ping", at(tOwner, "kanban"));
    chk("10.3", "ชื่อผู้กระทำ (keyName) ไม่ใช่ผู้ช่วย AI", ping.status === 200 && typeof ping.body?.data?.keyName === "string" && !/ผู้ช่วย|AI/.test(ping.body.data.keyName), "ไม่ใช่ AI", sum(ping));
    // บริบทการยืนยันคำเตือนกฎหมายใน run.ts — ทั้งสามช่องทาง
    const { runOpAsActor } = await import("@/lib/api/run");
    const { legalAmbient } = await import("@/lib/core/legal-ambient");
    const probe = { id: "probe", method: "POST", path: "/probe", kind: "write", action: "probe", summary: "probe", label: "probe", test: "APPGW-10", handler: async () => ({ via: legalAmbient()?.ack.via }) } as Any;
    const actor = (x: Any) => ({ tenantId: T, systemId: SYS.kanban, keyName: TAG, scopes: [], membership: { role: "OWNER", unitAccess: [], permissions: {} }, can: () => true, ...x }) as Any;
    const via = async (x: Any) => ((await runOpAsActor(probe, actor(x), { input: {}, requestId: `req_${TAG}` })).data as Any).via;
    const got = [await via({ kind: "user", userId: uOwner, via: "app" }), await via({ kind: "user", userId: uOwner }), await via({ kind: "apikey", keyId: KEY.kanban.id })];
    chk("10.4", "บริบท legal-ack: คนในแอป = app · คนยืนยันข้อเสนอ = ai-proposal (เดิม) · คีย์ = rest (เดิม)", isDeepStrictEqual(got, ["app", "ai-proposal", "rest"]), "app,ai-proposal,rest", got);
    // op บัญชีจริง: ที่มาของเอกสาร + ช่องทางของ "ยืนยันคำเตือนกฎหมาย" — แอป / คนยืนยันข้อเสนอ / คีย์
    {
      const mk = (o: "app" | "rest") => {
        const body = { type: "QUOTATION", contactId: accA, lines: [{ description: "ที่มา", qty: 1, unitPriceSatang: 100 }] };
        return o === "app" ? app("POST", "account", "/documents", at(tOwner, "account", { body })) : api("POST", "account", "/documents", { bearer: KEY.account.raw, body });
      };
      const { actorDocSource } = (await import("@/lib/modules/account/api/actor" as string)) as Any;
      const { userActor: accUser } = (await import("@/lib/ai/account-ops" as string)) as Any;
      const mem = { role: "OWNER", unitAccess: ["*"], permissions: {} };
      const person = accUser(T, SYS.account, mem, uOwner);
      const src: string[] = [];
      for (const o of ["app", "rest"] as const) {
        const r = await mk(o);
        const d = r.body?.data?.id ? await P.accountDocument.findUnique({ where: { id: r.body.data.id }, select: { source: true, createdById: true } }) : null;
        src.push(`${d?.source}/${d?.createdById === uOwner}`);
      }
      src.push(actorDocSource(person));
      chk("10.6", "เอกสารบัญชี: จากแอป source MANUAL + ผู้สร้าง = คนที่ล็อกอิน · คีย์ = API (เดิม) · ข้อเสนอ = AI (เดิม)", isDeepStrictEqual(src, ["MANUAL/true", "API/true", "AI"]), "MANUAL,API,AI", src);
      // ใบลดหนี้ไม่มีสาเหตุ = ต้องยืนยันคำเตือนก่อนออก (documents.issue ยังไม่เปิดในประตู ⇒ เรียกแกนเดียวกันตรง ๆ)
      const { ACCOUNT_OPS } = (await import("@/lib/modules/account/api/registry" as string)) as { ACCOUNT_OPS: Any[] };
      const issue = ACCOUNT_OPS.find((o) => o.id === "documents.issue");
      const vias: Any[] = [];
      for (const who of ["app", "ai-proposal", "rest"] as const) {
        const cn = must(await api("POST", "account", "/documents", { bearer: KEY.account.raw, body: { type: "CREDIT_NOTE", contactId: accA, lines: [{ description: "ลดหนี้", qty: 1, unitPriceSatang: 100 }] } }), "credit note").id as string;
        const ask = await api("POST", "account", `/documents/${cn}/issue`, { bearer: KEY.account.raw, body: {} });
        const codes = (ask.body?.error?.warnings ?? []).map((w: Any) => w.code);
        const since = new Date();
        if (who === "rest") must(await api("POST", "account", `/documents/${cn}/issue`, { bearer: KEY.account.raw, body: { acknowledge: codes } }), "issue rest");
        else await runOpAsActor(issue, who === "app" ? { ...person, via: "app" } : person, { input: { acknowledge: codes }, params: { id: cn }, requestId: `req_${TAG}` });
        const acks = (await P.auditLog.findMany({ where: { tenantId: T, action: "legal.warning.ack", createdAt: { gte: since } } })) as Any[];
        vias.push({ who, asked: codes.length > 0, n: acks.length > 0, ok: acks.length > 0 && acks.every((x) => JSON.stringify(x.after).includes(`"${who}"`)), all: acks.map((x) => cut(x.after, 200)) });
      }
      chk("10.7", "ยืนยันคำเตือนกฎหมายของ op บัญชีจริง: บันทึกช่องทาง app · ai-proposal (เดิม) · rest (เดิม)", vias.every((v) => v.asked && v.n && v.ok), "app/ai-proposal/rest", vias);
    }
    const restRow = await P.auditLog.findFirst({ where: { tenantId: T, actorType: "API_KEY", action: "kanban.api.cards.create" } });
    chk("10.5", "audit ของคีย์ API ไม่มีช่อง via เพิ่ม (ของเดิมไม่เปลี่ยน)", !!restRow && restRow.after?.via === undefined, "ไม่มี via", cut(restRow?.after));
  }

  // ═══ APPGW-11 นอกรายการ ═══
  {
    const before = await rows();
    const bad: string[] = [];
    for (const m of ["hr", "pos", "ไม่มี", "KANBAN", "mcp", "__proto__", "constructor", "toString", "teams"]) {
      for (const method of ["GET", "POST"]) {
        const r = await app(method, m, "/ping", { bearer: tOwner, tenant: T, sys: SYS.kanban, ...(method === "POST" ? { body: {} } : {}) });
        if (!denied(r, 404, "not_found")) bad.push(`${m} ${method}: ${sum(r)}`);
      }
    }
    chk("11.1", "hr · pos · ชื่อมั่ว → 404", bad.length === 0, "404", bad.join(" ;; "));
    const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry" as string)) as { MEMBER_OPS: Any[] };
    const { PORTAL_OPS } = (await import("@/lib/modules/crm/api/portal-lane" as string)) as { PORTAL_OPS: Any[] };
    const lane = MEMBER_OPS.filter((o) => o.auth !== "key");
    const slug = `${TAG}-a`;
    const bad2: string[] = [];
    for (const [m, list] of [["member", lane], ["crm", PORTAL_OPS]] as [Mod, Any[]][]) {
      for (const o of list) {
        const path = o.path.replace("{tenantSlug}", slug).replace(/\{[^}]+\}/g, "x");
        const r = await app(o.method, m, path, at(tOwner, m, o.method === "GET" ? {} : { body: {} }));
        if (!denied(r, 404, "not_found")) bad2.push(`${m} ${o.method} ${path}: ${sum(r)}`);
      }
    }
    chk("11.2", `op เลนลูกค้า/สาธารณะ (${lane.length}) + พอร์ทัล (${PORTAL_OPS.length}) → 404 ทุกตัว`, lane.length > 0 && PORTAL_OPS.length > 0 && bad2.length === 0, "404", bad2.join(" ;; "));
    const cs = await app("GET", "member", "/me", at(`cs_${rand}`, "member"));
    chk("11.3", "token ลูกค้า/พอร์ทัลใช้กับประตูแอปไม่ได้", denied(cs, 404) && denied(await app("GET", "member", "/members", at(`cs_${rand}`, "member")), 401) && denied(await app("GET", "crm", "/contacts", at(`cp_${rand}`, "crm")), 401), "404/401/401", sum(cs));
    chk("11.4", "ไม่มีแถวถูกเขียน", (await rows()) === before, before, await rows());
  }

  // ═══ APPGW-12 สิทธิ์ระดับแถว ═══
  {
    const all = perms("kanban.board.read", "kanban.card.create", "kanban.card.update", "kanban.card.delete", "member.customer.read", "member.customer.update", "crm.contact.read", "crm.contact.update", "account.doc.view", "account.doc.create");
    await setStaff(all);
    const before = await biz();
    const cardOther = must(await api("POST", "kanban", `/boards/${boardOpen.id}/cards`, { bearer: KEY.kanban.raw, body: { columnId: colOpen, title: `การ์ดเทียบ ${rand}` } }), "card cmp").id as string;
    const beforeK = await biz();
    // สาม op ที่บริการไม่ตรวจบทบาทบอร์ดให้ (มอบหมาย · ติดป้าย · สร้างด้วยคอลัมน์ของบอร์ดอื่น)
    await setStaff({ ...all, "kanban.label.manage": true, "kanban.board.member.manage": true });
    const asg = () => P.kanbanCardAssignee.count({ where: { cardId: cardPriv } });
    const asg0 = await asg();
    const kx = [
      await app("PUT", "kanban", `/cards/${cardPriv}/assignees`, at(tStaff, "kanban", { body: { userIds: [uStaff] } })),
      await app("PUT", "kanban", `/cards/${cardPriv}/labels`, at(tStaff, "kanban", { body: { labelIds: [] } })),
      await app("POST", "kanban", `/boards/${boardOpen.id}/cards`, at(tStaff, "kanban", { body: { columnId: colPriv, title: "แอบวางในบอร์ดส่วนตัว" } })),
    ];
    const okAsg = await app("PUT", "kanban", `/cards/${cardOther}/assignees`, at(tStaff, "kanban", { body: { userIds: [uStaff] } }));
    const mem1 = await app("GET", "kanban", `/boards/${boardOpen.id}/members`, at(tStaff, "kanban"));
    chk("12.8", "บอร์ดงาน: มอบหมาย/ติดป้ายการ์ด และสร้างการ์ดในคอลัมน์ ของบอร์ดที่มองไม่เห็น → 404 ไม่มีอะไรเปลี่ยน (การ์ดบอร์ดตัวเอง 200)", kx.every((r) => denied(r, 404)) && (await asg()) === asg0 && okAsg.status === 200 && (await biz()) === beforeK, "404", `${kx.map(sum).join(" | ")} own=${sum(okAsg)} ${beforeK}→${await biz()}`);
    chk("12.9", "บอร์ดงาน: รายชื่อสมาชิกบอร์ด (มีอีเมล) เห็นได้เฉพาะผู้ดูแลบอร์ดเหมือนหน้าตั้งค่า", denied(mem1, 403) && !mem1.text.includes("@qc.invalid"), "403", sum(mem1));
    await setStaff(all);
    const kr = [
      await app("GET", "kanban", `/boards/${boardPriv.id}`, at(tStaff, "kanban")),
      await app("GET", "kanban", `/cards/${cardPriv}`, at(tStaff, "kanban")),
      await app("POST", "kanban", `/boards/${boardPriv.id}/cards`, at(tStaff, "kanban", { body: { columnId: colPriv, title: "แอบเขียน" } })),
      await app("PATCH", "kanban", `/cards/${cardPriv}`, at(tStaff, "kanban", { body: { title: "แอบแก้" } })),
      await app("DELETE", "kanban", `/cards/${cardPriv}`, at(tStaff, "kanban", { body: { confirm: true, reason: "แอบลบการ์ด" } })),
    ];
    const list = await app("GET", "kanban", "/boards", at(tStaff, "kanban"));
    const seen = (list.body?.data ?? []).map((b: Any) => b.id) as string[];
    const cp = await P.kanbanCard.findUnique({ where: { id: cardPriv } });
    chk("12.1", "บอร์ดงาน: คนนอกบอร์ดส่วนตัว อ่าน/เขียน/แก้/ลบ → 404 · รายการไม่มีบอร์ดนั้น (เห็นบอร์ดรวม)", kr.every((r) => denied(r, 404)) && list.status === 200 && seen.includes(boardOpen.id) && !seen.includes(boardPriv.id) && cp.status === "ACTIVE" && cp.title.startsWith("การ์ดส่วนตัว"), "404 ทั้งหมด", `${kr.map(sum).join(" | ")} seen=${seen.length}`);
    // กล่องงานของคนอื่น: ปุ่มเว็บมีแต่ "งานของฉัน"
    await P.kanbanCard.update({ where: { id: cardPriv }, data: { assigneeUserId: uOwner } });
    const mine = await app("GET", "kanban", "/my-tasks", at(tOwner, "kanban"));
    const spy = await app("GET", "kanban", `/my-tasks?userId=${uOwner}`, at(tStaff, "kanban"));
    const self = await app("GET", "kanban", `/my-tasks?userId=${uStaff}`, at(tStaff, "kanban"));
    chk("12.2", "บอร์ดงาน: ขอ 'งานของฉัน' ของคนอื่นผ่าน userId → ถูกปฏิเสธ ไม่เห็นการ์ดบอร์ดส่วนตัว (ของตัวเอง 200)", mine.status === 200 && mine.text.includes(cardPriv) && denied(spy, 403) && !spy.text.includes(cardPriv) && self.status === 200, "403", `mine=${mine.status}/${mine.text.includes(cardPriv)} spy=${sum(spy)} self=${self.status}`);
    const mr = [await app("GET", "member", `/members/${memFar}`, at(tStaff, "member")), await app("PUT", "member", `/members/${memFar}/tags`, at(tStaff, "member", { body: { add: ["แอบแก้"] } }))];
    const ml = await app("GET", "member", "/members", at(tStaff, "member"));
    const mids = (ml.body?.data?.items ?? []).map((x: Any) => x.id ?? x.customerId) as string[];
    chk("12.3", "สมาชิก: พนักงานสาขา A อ่าน/แก้สมาชิกสาขา B → 404 · รายชื่อไม่มีคนนั้น", mr.every((r) => denied(r, 404)) && ml.status === 200 && mids.includes(memA) && !mids.includes(memFar), "404", `${mr.map(sum).join(" | ")} ids=${mids.length} A=${mids.includes(memA)} far=${mids.includes(memFar)}`);
    // เส้นลูกของสมาชิก: ทุก op ที่ path มี /members/{id} — เปิดแล้วต้องผ่านการมองเห็น · ยังไม่เปิด = 404 อยู่แล้ว
    // ลำดับของประตู: รูปแบบข้อมูล (422) → การมองเห็น (404) ⇒ พิสูจน์สองชั้น
    //   ก) คำขอเดียวกันถึงสมาชิกสาขาอื่น กับ id ที่ไม่มีจริง ได้คำตอบเดียวกัน (ครอบ op ใหม่ที่ยังไม่รู้รูปแบบข้อมูล)
    //   ข) ข้อมูลถูกรูปแบบ → 404 จริง · op เขียนที่เปิดแล้วต้องเป็น 404 ของ "สมาชิก" ไม่ใช่ของ id ปลอมใน body
    {
      await setStaff({ "member.*": true });
      const mm = (await loadAppModule("member"))!;
      const sub404: string[] = [];
      const open = new Set(appOpsOf(mm).map((o) => o.id));
      const farSnap = async () => {
        const one = { tenantId: T, customerId: memFar };
        return JSON.stringify([
          await P.customer.findUnique({ where: { id: memFar } }), await P.voucher.findUnique({ where: { id: vFar } }),
          ...(await Promise.all(["memberConsent", "memberAttribution", "memberChannelIdentity", "pointLedger", "pointLot", "stampEvent", "rewardRedemption"].map((t) => P[t].count({ where: t === "stampEvent" ? { tenantId: T } : one })))),
        ], (_k, v) => (typeof v === "bigint" ? String(v) : v));
      };
      const f0 = await farSnap();
      const lines = mm.ops.filter((o) => o.path.startsWith("/members/{id}"));
      const why = "ข้ามสาขา ทดสอบ";
      const emptyCart = { lines: [] };
      /** body น้อยที่สุดที่ถูกรูปแบบของ op ที่ไม่รับ body กลาง (id ข้างในเป็นของปลอม) — op เขียนที่เปิดใหม่ต้องมาเติมที่นี่ */
      const VALID: Record<string, Any> = {
        "members.update": {}, "members.setStatus": { status: "SUSPENDED" }, "members.setTags": { add: ["x"] }, "members.setOwner": { ownerUserId: null },
        "members.identities.link": { channel: "LINE", externalId: `U${rand}x` }, "members.merge": { confirm: true, mergeId: "x", reason: why },
        "consents.set": { channel: "SMS", granted: true }, "privacy.erase": { confirm: true, reason: why }, "sources.touch": { source: "WALK_IN" },
        "tiers.setManual": { confirm: true, tierDefId: "x", reason: why }, "points.earnPurchase": { amountSatang: 10_000 }, "points.credit": { points: 1, reason: why },
        "points.adjust": { confirm: true, delta: 1, reason: why }, "points.transfer": { toCustomerId: "x", points: 1, otp: "0000" }, "stamps.add": { cardId: "x" },
        "rewards.redeem": { rewardId: "x" }, "wallet.quote": { cart: emptyCart }, "wallet.apply": { saleId: "x", cart: emptyCart, choices: {} },
        "reviews.request": { refType: "PosSale", refId: "x" }, "coupons.saveToWallet": { couponId: "x" },
      };
      /** ส่วน error ทั้งก้อน (ไม่มี requestId) + สถานะ */
      const answer = (r: Res) => JSON.stringify([r.status, r.body?.error ?? r.text]);
      const noMember = (await app("GET", "member", `/members/${memFar}`, at(tStaff, "member"))).body?.error?.message_th as string | undefined;
      const table: string[] = [];
      for (const o of lines) {
        const ask = async (id: string, body?: Any) => app(o.method, "member", o.path.replace("{id}", id).replace(/\{[^}]+\}/g, "x"), at(tStaff, "member", body === undefined ? {} : { body }));
        const pair = async (kind: string, body?: Any) => {
          const [far, none] = [await ask(memFar, body), await ask(`cx_nonexistent_${rand}`, body)];
          if (answer(far) !== answer(none)) sub404.push(`${o.id} ${kind}: สาขาอื่น ${sum(far)} ≠ ไม่มีจริง ${sum(none)}`);
          return { far, txt: `${far.status}/${none.status}` };
        };
        const wide = await pair("body กลาง", o.method === "GET" ? undefined : { confirm: true, reason: why });
        const valid = VALID[o.id];
        const strict = valid === undefined ? null : await pair("body ถูกรูปแบบ", valid);
        table.push(`${o.id}${open.has(o.id) ? "*" : ""} ${wide.txt}${strict ? ` ${strict.txt}` : ""}`);
        // 422 ของ body กลางยอมรับได้เฉพาะเมื่อมี body ถูกรูปแบบมาพิสูจน์ 404 ต่อ
        if (!denied(wide.far, 404, "not_found") && !(strict && denied(wide.far, 422, "validation"))) sub404.push(`${o.id} body กลาง: ${sum(wide.far)}`);
        const last = (strict ?? wide).far;
        if (strict && !denied(last, 404, "not_found")) sub404.push(`${o.id} body ถูกรูปแบบ: ${sum(last)}`);
        if (open.has(o.id) && last.status === 404 && (!noMember || last.body?.error?.message_th !== noMember)) sub404.push(`${o.id}: 404 ไม่ใช่ของสมาชิก: ${sum(last)}`);
        // op ที่ยังไม่เปิดตอบ 404 ก่อนอ่าน body ⇒ ตรวจรูปแบบกับ schema ตรง ๆ ไม่งั้นวันที่เปิดจะไม่ได้พิสูจน์อะไร
        const { confirm: _c, ...plain } = valid ?? {};
        if (valid && o.input && !o.input.safeParse(o.kind === "danger" ? plain : valid).success) sub404.push(`${o.id}: body ในข้อสอบไม่ตรง schema แล้ว`);
      }
      console.log(`     12.10 (* = เปิดในประตูแอป · สาขาอื่น/ไม่มีจริง · body กลาง แล้ว body ถูกรูปแบบ) ${table.join(" · ")}`);
      const seen: string[] = [];
      for (const o of lines.filter((x) => open.has(x.id) && x.method === "GET")) {
        const r = await app("GET", "member", o.path.replace("{id}", memA), at(tStaff, "member"));
        if (r.status !== 200) seen.push(`${o.id}: ${sum(r)}`);
      }
      chk("12.10", `สมาชิก: เส้นลูกทุกเส้น (${lines.length}) ของสมาชิกคนละสาขา ตอบเหมือน id ที่ไม่มีจริงทุกตัวอักษร · ข้อมูลถูกรูปแบบ → 404 ไม่พบสมาชิก · ข้อมูลไม่เปลี่ยน · ของสาขาตัวเอง op อ่านที่เปิด 200`, lines.length > 20 && sub404.length === 0 && seen.length === 0 && (await farSnap()) === f0, "404/200", `${sub404.join(" ;; ")} || ${seen.join(" ;; ")} same=${(await farSnap()) === f0}`);
      await setStaff(all);
      await cool();
    }
    const cr = [await app("GET", "crm", `/contacts/${conA}`, at(tStaff, "crm")), await app("PATCH", "crm", `/contacts/${conA}`, at(tStaff, "crm", { body: { firstName: "แอบแก้" } }))];
    const cl = await app("GET", "crm", "/contacts", at(tStaff, "crm"));
    const ca = await P.crmContact.findUnique({ where: { id: conA } });
    chk("12.4", "CRM: STAFF ไม่มีทีม อ่าน/แก้ผู้ติดต่อของคนอื่น → 404 · รายการไม่มีแถวนั้น", cr.every((r) => denied(r, 404)) && cl.status === 200 && !cl.text.includes(conA) && ca.firstName !== "แอบแก้", "404", `${cr.map(sum).join(" | ")} list=${cl.status} has=${cl.text.includes(conA)}`);
    const ar = [await app("GET", "account", `/documents/${docExp}`, at(tStaff, "account")), await app("GET", "account", `/documents/${docSale}`, at(tStaff, "account"))];
    const [al, alx, aln] = [await app("GET", "account", "/documents?type=QUOTATION", at(tStaff, "account")), await app("GET", "account", "/documents?type=EXPENSE", at(tStaff, "account")), await app("GET", "account", "/documents", at(tStaff, "account"))];
    chk("12.5", "บัญชี: มีสิทธิ์ดูฝั่งขายอย่างเดียว → เอกสารรายจ่าย 404 · รายการรายจ่าย 403 · ไม่ระบุชนิด 422 · ใบเสนอราคา 200", denied(ar[0]!, 404) && denied(alx, 403) && denied(aln, 422) && ar[1]!.status === 200 && al.status === 200 && !al.text.includes(docExp) && al.text.includes(docSale), "404/200", `${ar.map((r) => cut(sum(r), 90)).join(" | ")} list=${al.status}`);
    // ส่งออกทั้งชุด: REST จำกัดคีย์ผู้ดูแล — คนที่มีแค่ crm.record.read ต้องไม่ได้ทางลัด
    await setStaff(perms("crm.record.read"));
    const ex = await app("POST", "crm", "/objects/anything/records/export", at(tStaff, "crm", { body: { confirm: true, reason: "ขอส่งออกข้อมูล" } }));
    chk("12.6", "CRM: ส่งออกรายการทั้งชุด → 404 (REST รับเฉพาะคีย์ผู้ดูแล · เว็บไม่มีปุ่มนี้)", denied(ex, 404, "not_found"), "404", sum(ex));
    const after = await biz();
    chk("12.7", "ไม่มีแถวธุรกิจใหม่จากคำขอที่ถูกปฏิเสธ (นอกจากการ์ดเทียบ 1 ใบ)", beforeK === after && before !== after, beforeK, after);
    await setStaff({});
  }

  // ═══ APPGW-13 ข้อมูลส่วนบุคคล ═══
  {
    const kRead = await mkKey(T, ["member-read"], SYS.member);
    await setStaff(perms("member.customer.read"), ["*"]);
    const [ra, aa] = [await api("GET", "member", "/members", { bearer: kRead.raw }), await app("GET", "member", "/members", at(tStaff, "member"))];
    chk("13.1", "รายชื่อสมาชิก: STAFF เห็นเบอร์แบบปิดเหมือนคีย์อ่าน (data เท่ากัน · ไม่มีเบอร์เต็ม)", ra.status === 200 && aa.status === 200 && isDeepStrictEqual(ra.body.data, aa.body.data) && !aa.text.includes(PHONE) && /phoneMasked/.test(aa.text), "เท่ากัน", `${ra.status}/${aa.status} raw=${aa.text.includes(PHONE)}`);
    const [r1, a1, o1] = [await api("GET", "member", `/members/${memA}`, { bearer: kRead.raw }), await app("GET", "member", `/members/${memA}`, at(tStaff, "member")), await app("GET", "member", `/members/${memA}`, at(tOwner, "member"))];
    const health = (r: Res) => (r.body?.data?.sections ?? []).find((s: Any) => s.key === "health");
    chk("13.2", "โปรไฟล์: ส่วนอ่อนไหวปิดสำหรับ STAFF เหมือนคีย์อ่าน (ไม่มีค่า) · เจ้าของร้านเห็น (ตัวเทียบ)", r1.status === 200 && a1.status === 200 && !r1.text.includes(SENS) && !a1.text.includes(SENS) && isDeepStrictEqual(health(r1), health(a1)) && o1.text.includes(SENS), "ปิด/ปิด/เห็น", `rest=${r1.status}/${r1.text.includes(SENS)} staff=${a1.status}/${a1.text.includes(SENS)} owner=${o1.status}/${o1.text.includes(SENS)} ${cut(health(a1), 120)}`);
    const same = isDeepStrictEqual(asWeb(r1.body?.data ?? {}), a1.body?.data);
    chk("13.3", "โปรไฟล์ทั้งใบของ STAFF = คีย์สิทธิ์เดียวกันทุกตัวอักษร (ไม่มีฟิลด์ระบบที่อ่อนไหว · ยกเว้น history.data)", same, "เท่ากัน", Object.keys(a1.body?.data ?? {}).filter((k) => !isDeepStrictEqual(r1.body?.data?.[k], a1.body?.data?.[k])).join(","), "MAJOR");
    // R2-M1 · R2-M2: เบอร์ + วันเกิดเป็นฟิลด์อ่อนไหว → ค่าดิบต้องไม่อยู่ที่ไหนในคำตอบ
    {
      const P2 = `07${PHONE.slice(2)}`;
      const EXT = `U${rand}${"ab12".repeat(5)}`;
      const vip = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { firstName: `อ่อนไหว${rand}`, phone: P2, email: `${TAG}-vip@qc.invalid`, birthDate: "1990-02-13", gender: "FEMALE", source: "WALK_IN", homeUnitId: UA } }), "vip").customerId as string;
      must(await api("POST", "member", `/members/${vip}/identities`, { bearer: KEY.member.raw, body: { channel: "LINE", externalId: EXT, displayName: "คุณไลน์" } }), "vip line");
      await P.memberChannelIdentity.create({ data: { tenantId: T, customerId: vip, channel: "WHATSAPP", externalId: `66${P2.slice(1)}`, displayName: `+66 ${P2.slice(1)}`, verified: true, linkedBy: "MANUAL" } });
      must(await api("POST", "member", "/vouchers", { bearer: KEY.member.raw, body: { customerIds: [vip], origin: "API", adhoc: { kind: "FIXED", value: 5_000, validDays: 30 } } }), "vip voucher");
      const CODE = (await P.voucher.findFirst({ where: { tenantId: T, customerId: vip } })).code as string;
      const { recordOnce } = (await import("@/lib/modules/member" as string)) as Any;
      await recordOnce({ tenantId: T }, { customerId: vip, module: "voucher", type: "VOUCHER_USED", refType: "Voucher", refId: "v1", summary: `ใช้ voucher ${CODE} ส่วนลด ฿50.00`, data: { code: CODE } });
      await recordOnce({ tenantId: T }, { customerId: vip, module: "chat", type: "CHANNEL_LINKED", refId: "c1", summary: "ผูกช่องทาง", data: { channel: "LINE", externalId: EXT, phone: P2 } });
      const read = (tok: string) => app("GET", "member", `/members/${vip}`, at(tok, "member"));
      const phones = [P2, P2.slice(1), `${P2.slice(0, 3)}-${P2.slice(3, 6)}-${P2.slice(6)}`];
      const births = ["1990-02-13", "13 ก.พ. 2533", "2533"];
      const always = [EXT, CODE, `66${P2.slice(1)}`, `+66 ${P2.slice(1)}`];
      const found = (r: Res, list: string[]) => list.filter((x) => r.text.includes(x));
      const prof = (r: Res) => r.body?.data?.profile ?? {};
      await setStaff(perms("member.customer.read"));
      const open1 = await read(tStaff);
      chk("13.4", "ตัวเทียบ: ก่อนตั้งอ่อนไหว STAFF ได้เบอร์/อีเมล/วันเกิดเท่าที่หน้าเว็บแสดง · id ช่องทางและโค้ด voucher ปิดบังเสมอ", open1.status === 200 && prof(open1).phone === P2 && !!prof(open1).birthDate && prof(open1).email && prof(open1).gender === "FEMALE" && found(open1, [EXT, CODE]).length === 0 && open1.body.data.identities.length === 2 && open1.body.data.history.length >= 2, "เห็น", `${sum(open1)} ${cut(prof(open1), 400)} found=${found(open1, [EXT, CODE])}`);
      const setSens = (sensitive: boolean) => P.memberField.updateMany({ where: { systemId: SYS.member, key: { in: ["phone", "birthDate"] } }, data: { sensitive } });
      await setSens(true);
      const [st, ow, mg, raw] = [await read(tStaff), await read(tOwner), await read(tMgr), await api("GET", "member", `/members/${vip}`, { bearer: kRead.raw })];
      const leak = found(st, [...phones, ...births, ...always]);
      const hidden = (st.body?.data?.sections ?? []).flatMap((x: Any) => x.fields).filter((f: Any) => f.hidden).map((f: Any) => f.key).sort();
      chk("13.5", "ตั้งเบอร์+วันเกิดเป็นอ่อนไหว → STAFF: ค้นค่าดิบทั้งก้อนไม่เจอ (เบอร์ 3 รูป · วันเกิด 3 รูป · id ช่องทาง · โค้ด) · ช่องอื่นยังอยู่", st.status === 200 && leak.length === 0 && prof(st).phone === null && prof(st).birthDate === null && prof(st).email === prof(open1).email && isDeepStrictEqual(hidden, ["birthDate", "phone"]), "ไม่เจอ", `${st.status} เจอ=${leak} hidden=${hidden} ${cut(prof(st), 500)}`);
      chk("13.6", "ตัวเทียบ: เจ้าของ/ผู้จัดการ (นโยบายปริยายให้ดู) ยังได้เบอร์และวันเกิด แต่ id ช่องทาง/โค้ดยังปิดบัง · REST ด้วยคีย์อ่านไม่เปลี่ยน", [ow, mg].every((r) => r.status === 200 && prof(r).phone === P2 && !!prof(r).birthDate && found(r, [EXT, CODE]).length === 0) && raw.status === 200 && prof(raw).phone === P2 && raw.text.includes(EXT), "เห็น", `${cut(prof(ow), 200)} | ${cut(prof(mg), 200)} | rest ext=${raw.text.includes(EXT)} phone=${prof(raw).phone}`);
      await P.memberSection.updateMany({ where: { systemId: SYS.member, key: "general" }, data: { sensitive: true } });
      const sec1 = await read(tStaff);
      await P.memberSection.updateMany({ where: { systemId: SYS.member, key: "general" }, data: { sensitive: false } });
      chk("13.7", "ทั้งส่วนอ่อนไหว → ทุกช่องส่วนบุคคลของ profile เป็น null", sec1.status === 200 && ["firstName", "lastName", "nickname", "phone", "email", "birthDate", "gender", "source"].every((k) => k in prof(sec1) && prof(sec1)[k] === null) && found(sec1, [...phones, ...births, ...always, `${TAG}-vip@`]).length === 0, "null", cut(prof(sec1), 500));
      await setStaff(perms("member.loyalty.stamp"));
      const [sp, sv, ss] = [await read(tStaff), await app("GET", "member", `/members/${vip}/vouchers`, at(tStaff, "member")), await app("GET", "member", `/members/${vip}/stamps`, at(tStaff, "member"))];
      chk("13.8", "STAFF ที่มีแค่ member.loyalty.stamp: เส้น voucher 403 · ไม่ได้โค้ด voucher จากเส้นไหน", denied(sv, 403, "scope_missing") && ss.status === 200 && [sp, sv, ss].every((r) => !r.text.includes(CODE)), "403", `${sum(sp)} | ${sum(sv)} | ${sum(ss)}`);
      console.log(`  ℹ️  [APPGW-13] ตัวอย่างคำตอบหลังกรอง (STAFF · เบอร์+วันเกิดอ่อนไหว): ${JSON.stringify({ profile: prof(st), identities: st.body?.data?.identities, history: st.body?.data?.history })}`);
      await setSens(false);
    }

    // ═══ B1-R3 ═══
    {
      await cool();
      const { profileAsOnWeb, vouchersAsOnWeb } = (await import("@/lib/modules/member/api/app-profile" as string)) as Any;
      const personCtx = { actor: { kind: "user", module: "member", tenantId: T, systemId: SYS.member, userId: uOwner, scopes: [], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true }, input: {}, params: {} } as Any;
      /** ชื่อช่องทุกชั้น เช่น `profile.tier.key` · แถวในรายการ = `[]` */
      const paths = (v: Any, at0 = ""): string[] =>
        Array.isArray(v) ? v.flatMap((x) => paths(x, `${at0}[]`)) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => { const p = at0 ? `${at0}.${k}` : k; return [p, ...paths(x, p)]; }) : [];
      const ALIEN = `แปลกปลอม${rand}`;
      /** ใส่ช่องที่ไม่มีใครรู้จักในทุก object ทุกชั้น */
      const poison = (v: Any): Any => (Array.isArray(v) ? [...v.map(poison)] : v && typeof v === "object" ? { ...Object.fromEntries(Object.entries(v).map(([k, x]) => [k, poison(x)])), zzAlien: ALIEN, zzNested: { deep: ALIEN } } : v);
      const tier = { id: "t1", key: "gold", name: "ทอง", color: "#aa0" };
      const FULL360 = {
        profile: { id: "m1", memberCode: "M-1", name: "สมใจ", firstName: "สมใจ", lastName: "ดี", nickname: "ใจ", phone: "0810001111", phoneMasked: "081-xxx-1111", email: "a@b.co", birthDate: "1990-01-01T00:00:00.000Z", gender: "FEMALE", status: "ACTIVE", tags: ["vip"], ownerUserId: "u1", ownerName: "ผู้ดูแล", owner: { name: "ผู้ดูแล" }, homeUnitId: "b1", homeUnit: { id: "b1", name: "กะตะ" }, partyId: "p1", source: "WALK_IN", referralCode: "R1", referredById: "m0", createdAt: "2026-01-01T00:00:00.000Z", tier },
        sections: [{ id: "s1", key: "general", label: "ทั่วไป", sensitive: false, isSystem: true, sortOrder: 0, columns: 2, visible: true, fields: [...["firstName", "lastName", "nickname", "phone", "email", "birthDate", "gender", "source"].map((key) => ({ id: `f-${key}`, key, label: key, type: "TEXT", hidden: false, value: "ค่า", display: "ค่า" })), { id: "f-odd", key: "odd", label: "odd", type: "TEXT", hidden: false, value: { raw: ALIEN }, display: "-" }] }],
        stats: { spent12mSatang: 1, visits12m: 1, points: 1, totalSpentSatang: 1, visitCount: 1, lastActivityAt: null, vouchers: 0, reviewAvg: null },
        tier: { current: tier, next: tier, progressToNext: { field: "spent12m", current: 1, target: 2, pct: 50 } },
        identities: [{ id: "i1", channel: "LINE", channelLabel: "ไลน์", externalId: "U1234567890", displayName: "ใจ", verified: true, linkedBy: "AUTO", linkedAt: "x", lastSeenAt: null }],
        consents: [{ channel: "SMS", channelLabel: "SMS", granted: true, source: "STAFF", policyVersion: 1, grantedAt: "x", revokedAt: null }],
        attribution: { first: { touch: "FIRST", source: "WALK_IN", linkId: "l", campaignId: "c", staffUserId: "u", referrerCustomerId: "m0", unitId: "b1", occurredAt: "x" }, last: null },
        connections: { chat: 0, crm: 0, account: 0, kanbanCards: 0 }, counters: { reviewAvg: null, visits: 0 },
        history: [{ id: "h1", at: "x", kind: "chat", module: "chat", type: "MESSAGE", title: "แชท", summary: "", badge: null, data: { a: 1 }, ref: { type: "X", id: "1", href: null }, unit: { id: "b1", name: "กะตะ" }, actor: { id: "u1", name: "คน" } }],
        mergedIntoId: null, referrals: { code: "R1", referred: 0, converted: 0 },
      };
      const NAMES_GET = [
        "connections", "connections.account", "connections.chat", "connections.crm", "connections.kanbanCards", "consents", ...["channel", "channelLabel", "granted", "grantedAt", "policyVersion", "revokedAt", "source"].map((k) => `consents[].${k}`),
        "counters", "counters.reviewAvg", "counters.visits", "history", ...["actor", "actor.id", "actor.name", "at", "badge", "id", "kind", "module", "ref", "ref.href", "ref.id", "ref.type", "summary", "title", "type", "unit", "unit.id", "unit.name"].map((k) => `history[].${k}`),
        "identities", ...["channel", "channelLabel", "displayName", "externalId", "id", "lastSeenAt", "linkedAt", "linkedBy", "verified"].map((k) => `identities[].${k}`), "mergedIntoId", "profile",
        ...["birthDate", "createdAt", "email", "firstName", "gender", "homeUnit", "homeUnit.id", "homeUnit.name", "homeUnitId", "id", "lastName", "memberCode", "name", "nickname", "owner", "owner.name", "ownerName", "ownerUserId", "phone", "phoneMasked", "referralCode", "source", "status", "tags", "tier", "tier.color", "tier.id", "tier.key", "tier.name"].map((k) => `profile.${k}`),
        "referrals", "referrals.code", "referrals.converted", "referrals.referred", "sections", ...["columns", "fields", "fields[].display", "fields[].hidden", "fields[].id", "fields[].key", "fields[].label", "fields[].type", "fields[].value", "id", "isSystem", "key", "label", "sensitive", "sortOrder", "visible"].map((k) => `sections[].${k}`),
        "stats", ...["lastActivityAt", "points", "reviewAvg", "spent12mSatang", "totalSpentSatang", "visitCount", "visits12m", "vouchers"].map((k) => `stats.${k}`),
        "tier", ...["current", "next"].flatMap((t) => [t, ...["color", "id", "key", "name"].map((k) => `${t}.${k}`)]).map((k) => `tier.${k}`), "tier.progressToNext", ...["current", "field", "pct", "target"].map((k) => `tier.progressToNext.${k}`),
      ].sort();
      const clean = await profileAsOnWeb(FULL360, personCtx);
      const dirty = await profileAsOnWeb(poison(FULL360), personCtx);
      const got = [...new Set(paths(dirty))].sort();
      chk("13.9", "ตัวกรอง members.get: ช่องแปลกปลอมทุกชั้นไม่ออก · ผลเท่ากับตอนไม่มีช่องแปลก", !JSON.stringify(dirty).includes(ALIEN) && !JSON.stringify(dirty).includes("zz") && isDeepStrictEqual(clean, dirty), "ไม่ออก", cut(dirty, 600));
      chk("13.10", `ชื่อช่องที่ members.get คืน (${NAMES_GET.length}) ตรงรายชื่อที่ตรึงไว้ · ไม่มี partyId/referredById/attribution`, isDeepStrictEqual(got, NAMES_GET), "ตรง", `เกิน=${got.filter((k) => !NAMES_GET.includes(k))} ขาด=${NAMES_GET.filter((k) => !got.includes(k))}`);

      // M2: สมาชิกที่ไม่มีชื่อ (name = เบอร์/อีเมล) + ประวัติผูกช่องทางที่ displayName เป็นเบอร์
      const P3 = `061${PHONE.slice(3)}`;
      const P4 = `052/${PHONE.slice(3, 6)}/${PHONE.slice(6)}9`.slice(0, 12);
      const MAIL = `${TAG}-nameless@qc.invalid`;
      const anon = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { phone: P3, email: `${TAG}-anon@qc.invalid`, source: "WALK_IN", homeUnitId: UA } }), "anon").customerId as string;
      const anonMail = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { email: MAIL, source: "WALK_IN", homeUnitId: UA } }), "anon mail").customerId as string;
      const anonSlash = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { phone: P4, source: "WALK_IN", homeUnitId: UA } }), "anon slash").customerId as string;
      const spaced = `+66 ${P3.slice(1, 3)} ${P3.slice(3, 6)} ${P3.slice(6)}`;
      must(await api("POST", "member", `/members/${anon}/identities`, { bearer: KEY.member.raw, body: { channel: "WHATSAPP", externalId: `66${P3.slice(1)}`, displayName: spaced } }), "anon wa");
      const { recordOnce } = (await import("@/lib/modules/member" as string)) as Any;
      await recordOnce({ tenantId: T }, { customerId: anon, module: "chat", type: "CHANNEL_LINKED", refId: "c2", summary: `ผูกช่องทาง WhatsApp: ${spaced}`, data: { channel: "WHATSAPP", displayName: spaced } });
      await recordOnce({ tenantId: T }, { customerId: anon, module: "chat", type: "MESSAGE", refId: "c3", summary: "ข้อความ", data: { channel: "LINE", preview: `โทรมา ${P3.slice(0, 3)}-${P3.slice(3, 6)}-${P3.slice(6)} หรือ ${TAG.toUpperCase()}-ANON@QC.INVALID นะ` } });
      await recordOnce({ tenantId: T }, { customerId: anonMail, module: "chat", type: "CHAT_LINKED", refId: "c4", summary: `ผูกกับ ${MAIL.toUpperCase()}`, data: { channel: "LINE" } });
      const bare = (t: string) => t.toLowerCase().replace(/[\s()./+-]/g, "");
      const RAW = [P3, P3.slice(1), P4, P4.slice(1), MAIL, `${TAG}-anon@qc.invalid`].map(bare);
      const seen = (r: Res) => RAW.filter((x) => bare(r.text).includes(x));
      const sens = (sensitive: boolean) => P.memberField.updateMany({ where: { systemId: SYS.member, key: { in: ["phone", "email"] } }, data: { sensitive } });
      const LOOK: [string, string][] = [["get", `/members/${anon}`], ["get อีเมล", `/members/${anonMail}`], ["get ทับ", `/members/${anonSlash}`], ["list", "/members?take=100"], ["search", `/members/search?q=${TAG}`], ["brief", `/members/brief?ids=${anon},${anonMail},${anonSlash}`]];
      await setStaff(perms("member.customer.read"));
      const before = await Promise.all(LOOK.map(([, p]) => app("GET", "member", p, at(tStaff, "member"))));
      chk("13.11", "ตัวเทียบ: ก่อนตั้งอ่อนไหว STAFF เห็นชื่อที่เป็นเบอร์/อีเมลทุกเส้น (เท่าหน้าเว็บ)", before.every((r) => r.status === 200 && seen(r).length > 0), "เห็น", before.map((r, i) => `${LOOK[i]![0]} ${r.status} ${seen(r)}`).join(" | "));
      await sens(true);
      const [after, own] = [await Promise.all(LOOK.map(([, p]) => app("GET", "member", p, at(tStaff, "member")))), await Promise.all(LOOK.map(([, p]) => app("GET", "member", p, at(tOwner, "member"))))];
      chk("13.12", "ตั้งเบอร์+อีเมลเป็นอ่อนไหว → STAFF: ค้นค่าดิบทั้งก้อนไม่เจอ (get · list · search · brief · สมาชิกไม่มีชื่อ · ประวัติผูกช่องทาง · ตัวพิมพ์ใหญ่ · ตัวคั่น)", after.every((r) => r.status === 200 && seen(r).length === 0), "ไม่เจอ", after.map((r, i) => `${LOOK[i]![0]} ${r.status} ${seen(r)}`).join(" | "));
      const nm = after[0]!.body?.data?.profile;
      const listed = (after[3]!.body?.data?.items ?? []).find((x: Any) => x.id === anon);
      const texts = (after[0]!.body?.data?.history ?? []).map((h: Any) => `${h.title} ${h.summary}`).join(" | ");
      chk("13.13", "ชื่อที่ถูกปิด = รหัสสมาชิก (ทุกเส้นตรงกัน) · ข้อความประวัติเหลือส่วนอื่นครบ", !!nm?.memberCode && nm.name === nm.memberCode && listed?.name === nm.memberCode && texts.includes("ผูกช่องทาง WhatsApp") && texts.includes("โทรมา"), "รหัส", `${nm?.name}/${nm?.memberCode} list=${listed?.name} ${texts}`);
      chk("13.14", "ตัวเทียบ: เจ้าของยังเห็นชื่อที่เป็นเบอร์/อีเมลทุกเส้น · REST ด้วยคีย์อ่านไม่เปลี่ยน", own.every((r) => r.status === 200 && seen(r).length > 0) && (await api("GET", "member", `/members/${anon}`, { bearer: kRead.raw })).body?.data?.profile?.name === P3, "เห็น", own.map((r, i) => `${LOOK[i]![0]} ${seen(r).length}`).join(" | "));
      console.log(`  ℹ️  [APPGW-13] members.get ของ STAFF (เบอร์+อีเมลอ่อนไหว · สมาชิกไม่มีชื่อ): ${JSON.stringify(after[0]!.body?.data)}`);

      // M3: กรองด้วยฟิลด์อ่อนไหว = ถามค่าได้ทีละคำถาม
      await P.memberField.updateMany({ where: { systemId: SYS.member, key: { in: ["allergy", "phone", "gender"] } }, data: { filterable: true } });
      await P.memberField.updateMany({ where: { systemId: SYS.member, key: "gender" }, data: { type: "SELECT" } }); // เท่าร้านจริง (คอลัมน์ enum กรองแบบ TEXT ไม่ได้)
      const list = (tok: string, q: string) => app("GET", "member", `/members?${q}`, at(tok, "member"));
      const enc = encodeURIComponent;
      const mkView = async (filters: Any) => (await P.memberSavedView.create({ data: { tenantId: T, systemId: SYS.member, name: `มุมมอง ${rand}`, scope: "TEAM", ownerUserId: uOwner, filters, columns: [] } })).id as string;
      const [vSens, vOk] = [await mkView({ f: { allergy: SENS } }), await mkView({ f: { gender: "FEMALE" } })];
      const ASK: [string, string][] = [["ส่วนอ่อนไหว", `f.allergy=${enc(SENS)}`], ["ฟิลด์อ่อนไหว", `f.phone=${enc(`=${P3}`)}`], ["มุมมองที่บันทึกไว้", `viewId=${vSens}`]];
      const [sNo, oYes, mNo] = [await Promise.all(ASK.map(([, q]) => list(tStaff, q))), await Promise.all(ASK.map(([, q]) => list(tOwner, q))), await list(tStaff, `f.nope=1`)];
      chk("13.15", "members.list: STAFF กรองด้วยฟิลด์ที่ดูไม่ได้ (ส่วน · ฟิลด์ · ผ่านมุมมอง) → 403 ไม่มีจำนวน", sNo.every((r) => denied(r, 403, "scope_missing") && !r.text.includes("total")), "403", sNo.map(sum).join(" | "));
      chk("13.16", "ตัวเทียบ: เจ้าของกรองได้และเจอ 1 คน", oYes.every((r) => r.status === 200 && r.body.data.total === 1), "1", oYes.map((r) => `${r.status} ${r.body?.data?.total}`).join(" | "));
      const [sOk, sView, odd] = [await list(tStaff, "f.gender=FEMALE&take=5"), await list(tStaff, `viewId=${vOk}`), await list(tStaff, "gender=FEMALE")];
      chk("13.17", "STAFF ยังกรองด้วยฟิลด์ธรรมดาได้ (ตรงและผ่านมุมมอง) · ช่องที่ไม่ประกาศ → 422 · ฟิลด์ที่ไม่มีจริง → 422", sOk.status === 200 && sOk.body.data.total >= 1 && sView.status === 200 && sView.body.data.total === sOk.body.data.total && denied(odd, 422, "validation") && mNo.status === 422, "200/200/422/422", [sOk, sView, odd, mNo].map(sum).join(" | "));
      await P.memberField.updateMany({ where: { systemId: SYS.member, key: "source" }, data: { sensitive: true } });
      const [srcS, srcO] = [await list(tStaff, "source=WALK_IN"), await list(tOwner, "source=WALK_IN")];
      await P.memberField.updateMany({ where: { systemId: SYS.member, key: "source" }, data: { sensitive: false } });
      chk("13.18", "ตั้งที่มาเป็นอ่อนไหว → STAFF กรอง `source` ไม่ได้ · เจ้าของได้", denied(srcS, 403, "scope_missing") && srcO.status === 200, "403/200", `${sum(srcS)} | ${srcO.status}`);

      // ═══ B1-R4 ═══ (STAFF ดูเบอร์/อีเมลไม่ได้อยู่ · P3 = เบอร์ของ anon)
      {
        await cool();
        const MAILA = `${TAG}-anon@qc.invalid`;
        /** ค่าดิบอยู่ในคำตอบไหม — ตัดตัวคั่น/รูปเต็มความกว้าง/เลขไทยออกก่อนเทียบ */
        const strip = (t: string) => t.normalize("NFKC").replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50)).toLowerCase().replace(/[^a-z0-9ก-๙"]/g, "");
        const rawIn = (t: string) => [P3.slice(1), MAIL.split("@")[0]!, MAILA.split("@")[0]!].map(strip).filter((x) => strip(t).includes(x));

        // 13.9 ด้วยผู้เรียกที่มีค่าถูกปิดจริง
        const staffCtx = { ...personCtx, actor: { ...personCtx.actor, userId: uStaff, membership: { role: "STAFF", unitAccess: ["*"], permissions: { "member.customer.read": true } } } };
        const HIDE = structuredClone(FULL360) as Any;
        HIDE.profile.name = "0810001111";
        for (const f of HIDE.sections[0].fields) if (["phone", "email"].includes(f.key)) Object.assign(f, { hidden: true, value: null, display: "ซ่อน" });
        HIDE.history[0].summary = "โทร 081-000-1111 หรือ a@b.co";
        const hid = await profileAsOnWeb(poison(HIDE), staffCtx);
        const hidGot = [...new Set(paths(hid))].sort();
        chk("13.9b", "ตัวกรอง members.get กับผู้เรียกที่ถูกปิดเบอร์/อีเมล: ช่องแปลกไม่ออก · รายชื่อช่องเท่าเดิม · ค่าดิบไม่ออก", !JSON.stringify(hid).includes(ALIEN) && isDeepStrictEqual(hidGot, NAMES_GET) && hid.profile.name === "M-1" && hid.profile.phone === null && !/081-?000-?1111|a@b\.co/.test(JSON.stringify(hid)), "ไม่ออก", cut({ p: hid.profile, h: hid.history }, 700));

        // 1 โค้ด voucher ในแถวของโมดูลอื่น
        const JC = "V-QWERTY";
        const jr = (await P.memberActivity.create({ data: { tenantId: T, customerId: anonMail, module: "journey", type: "JOURNEY_STEP", refType: "AutomationRun", refId: `run-${rand}`, summary: `Journey "วันเกิด" — ออก voucher (${JC})`, data: { step: 0, type: "ISSUE_VOUCHER" } } })).id as string;
        const [js, jo] = [await app("GET", "member", `/members/${anonMail}`, at(tStaff, "member")), await app("GET", "member", `/members/${anonMail}`, at(tOwner, "member"))];
        const jrow = (r: Res) => (r.body?.data?.history ?? []).find((h: Any) => h.id === jr);
        chk("13.22", "แถว JOURNEY_STEP: โค้ด voucher ปิดบังทุกบทบาท ข้อความที่เหลือครบ", [js, jo].every((r) => r.status === 200 && !r.text.includes(JC) && /V-xxxxTY/.test(JSON.stringify(jrow(r))) && JSON.stringify(jrow(r)).includes("วันเกิด")), "ปิดบัง", `${JSON.stringify(jrow(js))} | ${JSON.stringify(jrow(jo))}`);

        // B1-R5: `data.code` ของโมดูลอื่นไม่ใช่โค้ดที่ใช้แลก (แถวซื้อออนไลน์ = เลขออเดอร์) → ออกเต็ม
        const OC = `WEB${rand.toUpperCase()}`;
        const shopRow = (await P.memberActivity.create({ data: { tenantId: T, customerId: anonMail, module: "pos", type: "PURCHASE", refType: "ShopOrder", refId: `so-${rand}`, summary: `ซื้อออนไลน์ ${OC} · ฿590.00`, data: { code: OC, netSatang: 59_000 } } })).id as string;
        const so = [await app("GET", "member", `/members/${anonMail}`, at(tOwner, "member")), await app("GET", "member", `/members/${anonMail}`, at(tStaff, "member"))];
        const sRow = (r: Res) => JSON.stringify((r.body?.data?.history ?? []).find((h: Any) => h.id === shopRow) ?? null);
        chk("13.22b", "แถว ShopOrder: เลขออเดอร์ออกเต็มทุกบทบาท · แถว journey ในคำตอบเดียวกันยังปิดโค้ด voucher", so.every((r) => r.status === 200 && sRow(r).includes(OC) && !r.text.includes(JC) && /V-xxxxTY/.test(r.text)), "เต็ม", so.map(sRow).join(" | "));

        // 2 ด่านตัวกรองหลบไม่ได้
        const vSrc = await mkView({ source: "WALK_IN" });
        const DODGE = [`viewId=${vSens}&f.__proto__=x`, `viewId=${vSens}&f.gender=FEMALE`, `viewId=${vSens}&f.gender=`];
        const [dg, dv, od] = [await Promise.all(DODGE.map((q) => list(tStaff, q))), await Promise.all(["__proto__", "constructor", "prototype", "toString", ""].map((k) => list(tStaff, `f.${k}=x`))), await list(tOwner, `f.__proto__=x`)];
        chk("13.23", "viewId ของมุมมองที่กรองฟิลด์อ่อนไหว คู่กับ f.* ใด ๆ → 403/422 ไม่มีจำนวน · f.<ไม่ใช่ฟิลด์> (__proto__ constructor prototype toString ว่าง) → 422 ที่ด่าน (เจ้าของก็เช่นกัน)", dg.every((r) => [403, 422].includes(r.status) && r.body?.data === undefined) && denied(dg[1]!, 403, "scope_missing") && [...dv, od].every((r) => denied(r, 422, "validation")), "403/422", [...dg, ...dv, od].map((r) => `${r.status} ${code(r) ?? ""}`).join(" | "));
        await P.memberField.updateMany({ where: { systemId: SYS.member, key: "source" }, data: { sensitive: true } });
        const [svS, svX, svO] = [await list(tStaff, `viewId=${vSrc}`), await list(tStaff, `viewId=${vSrc}&f.gender=FEMALE`), await list(tOwner, `viewId=${vSrc}`)];
        await P.memberField.updateMany({ where: { systemId: SYS.member, key: "source" }, data: { sensitive: false } });
        chk("13.23b", "ที่มาเป็นอ่อนไหว: กรอง source ผ่านมุมมอง → 403 (คู่ f.* ก็เช่นกัน) · เจ้าของ 200", denied(svS, 403, "scope_missing") && denied(svX, 403, "scope_missing") && svO.status === 200, "403/403/200", [svS, svX, svO].map((r) => r.status).join("/"));

        // 3 คำสั่งเขียน
        await setStaff(perms("member.customer.read", "member.customer.update", "member.customer.create"));
        const post = (tok: string, body: Any, idem?: string) => app("POST", "member", "/members", at(tok, "member", { body, ...(idem ? { idem } : {}) }));
        const kT = `${TAG}-r4-tags`;
        const kD = `${TAG}-r4-dup`;
        const tag = () => app("PUT", "member", `/members/${anon}/tags`, at(tStaff, "member", { body: {}, idem: kT }));
        const dupReq = () => post(tStaff, { email: MAILA, firstName: "ลอง", source: "WALK_IN", homeUnitId: UA }, kD);
        const wr = [await tag(), await tag(), await dupReq(), await dupReq()];
        const kept = JSON.stringify((await P.apiIdempotency.findMany({ where: { tenantId: T, idemKey: { in: [kT, kD] } } })).map((x: Any) => x.responseJson));
        chk("13.24", "setTags {} และ create (คนซ้ำที่มองเห็น): ไม่มีเบอร์/อีเมลดิบ ทั้งครั้งแรก ตอบซ้ำ และแถวกันซ้ำ · ชื่อ = รหัสสมาชิก", wr.every((r) => r.status === 200 && rawIn(r.text).length === 0) && wr[0]!.body.data.name === nm.memberCode && wr[2]!.body.data.duplicate?.name === nm.memberCode && wr[1]!.headers.get("idempotent-replayed") !== null && kept.length > 100 && rawIn(kept).length === 0, "ไม่เจอ", `${wr.map((r) => `${r.status} ${rawIn(r.text)}`).join(" | ")} kept=${rawIn(kept)} ${cut(wr[2]!.body, 400)}`);
        const tagO = await app("PUT", "member", `/members/${anon}/tags`, at(tOwner, "member", { body: {} }));
        chk("13.24b", "ตัวเทียบ: เจ้าของยังได้ชื่อที่เป็นเบอร์จาก setTags", tagO.status === 200 && tagO.body.data.name === P3, P3, sum(tagO));

        // 5 คนซ้ำที่มองไม่เห็น (สาขาอื่น)
        const farPhone = `09${PHONE.slice(2)}`;
        const c0 = await biz();
        const [fd, fd2, fo, fr] = [await post(tStaff, { phone: farPhone, firstName: "ลอง", source: "WALK_IN", homeUnitId: UA }), await post(tMgrA, { phone: farPhone, firstName: "ลอง", source: "WALK_IN", homeUnitId: UA }), await post(tOwner, { phone: farPhone, firstName: "ลอง", source: "WALK_IN" }), await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { phone: farPhone, firstName: "ลอง", source: "WALK_IN" } })];
        const noCard = (r: Res) => denied(r, 409, "duplicate") && !r.text.includes(memFar) && !r.text.includes(`ไกล${rand}`) && r.body.error.message_th === "เบอร์/อีเมลนี้เป็นสมาชิกอยู่แล้ว ให้ผู้จัดการตรวจ";
        chk("13.27", "create ซ้ำกับสมาชิกสาขาอื่น: STAFF/ผู้จัดการสาขา → 409 ข้อความกลาง ไม่มีการ์ด/id · เจ้าของได้การ์ด · REST เท่าเดิม (มี partyId) · ไม่มีแถวใหม่", noCard(fd) && noCard(fd2) && fo.status === 200 && fo.body.data.duplicate?.id === memFar && !("partyId" in fo.body.data) && fr.status === 200 && fr.body.data.duplicate?.id === memFar && "partyId" in fr.body.data && (await biz()) === c0, "409/409/200/200", [fd, fd2, fo, fr].map(sum).join(" | "));
        const nu = await post(tStaff, { phone: `0533${PHONE.slice(4)}`, firstName: "คนใหม่", source: "WALK_IN", homeUnitId: UA });
        chk("13.27b", "create คนใหม่ → 200 คืนเฉพาะ created customerId memberCode", nu.status === 200 && isDeepStrictEqual(Object.keys(nu.body.data).sort(), ["created", "customerId", "memberCode"]), "3 ช่อง", sum(nu));

        // 4 รูปแบบเบอร์/อีเมล
        const { coverContact } = (await import("@/lib/modules/member/api/app-contact" as string)) as Any;
        const [A, B, C3] = ["089", "999", "8888"];
        const HID = { phone: ["0899998888"], email: ["somchai99@gmail.com"] };
        const th = (t: string) => t.replace(/\d/g, (d) => String.fromCharCode(0x0e50 + Number(d)));
        const wide = (t: string) => t.replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
        const COVER: [string, string][] = [
          ["ตรง", "0899998888"], ["ขีด", `${A}-${B}-${C3}`], ["+66", "+66 89 999 8888"], ["+66 (0)", "+66 (0)89-999-8888"], ["0066", "0066899998888"], ["ไม่มี 0 นำ", "899998888"], ["ไม่มี 0 นำ+ขีด", "89-999-8888"], ["ตัวคั่น 5 ตัว", `${A} --- ${B} ... ${C3}`], ["ทับ", `${A}/${B}/${C3}`], ["จุลภาค", `${A},${B},${C3}`],
          ["เลขไทย", th("089-999-8888")], ["เต็มความกว้าง", wide("0899998888")], ["อักษรล่องหน", "089\u200b999\u200b8888"], ["ติดตัวอักษร", "Tel0899998888"], ["ติดไทย", "โทร0899998888นะ"], ["คำนำหน้าขีด", "A-0899998888"],
          ["อีเมล", "somchai99@gmail.com"], ["ตัวใหญ่", "SOMCHAI99@Gmail.COM"], ["@ เต็มความกว้าง", "somchai99＠gmail.com"], ["(at)", "somchai99(at)gmail.com"], ["[at] (dot)", "somchai99 [at] gmail (dot) com"], ["วรรคก่อน @", "somchai99 @gmail.com"], ["วรรคสองข้าง", "somchai99 @ gmail.com"], ["ส่วนหน้าอย่างเดียว", "ไลน์ somchai99 ครับ"],
        ];
        // เบอร์/อีเมลเก่า (ไม่ตรงค่าปัจจุบัน)
        const OLD: [string, string][] = [["เบอร์เก่า", "0812223333"], ["เบอร์เก่าติดตัวอักษร", "Tel0812223333"], ["เบอร์เก่าขีดนำ", "A-0812223333"], ["เบอร์เก่าไม่มี 0", "812223333"], ["เบอร์เก่าเลขไทย", th("0812223333")], ["เบอร์นอก", "+1 415 555 2671"], ["เบอร์บ้าน", "02-234-5678"], ["เบอร์บ้านติดตัวอักษร", "Tel022345678"], ["เบอร์นอก 00", "001 415 555 2671"], ["อีเมลเก่า", "old.mail@shop.co.th"], ["อีเมลเก่า (at)", "old.mail(at)shop.co.th"], ["อีเมลเก่า ＠", "old.mail＠shop.co.th"]];
        const KEEP = ["สมใจ ดีมาก", "ทำบุญที่วัด ๙ วัน", "ซื้อบิล R-2026-000123 · ฿1,234,567.00", "INV-0123456789", "R-0000123456", "POS-0241220001", "20261224001", "9 ธ.ค. 2569 10:30", "2026-12-24 10:30", "Somchai", "แต้ม 1,200 → 3,400"];
        const digits = (t: string) => strip(t).replace(/\D/g, "");
        const okCover = (src: string, isMail: boolean) => { const o = coverContact(src, HID) as string; return isMail ? !/somchai99|oldmail|old\.mail/i.test(o.normalize("NFKC")) : digits(o).length <= 4; };
        const missed = [...COVER.map(([n, t], i) => [n, t, i >= 16] as const), ...OLD.map(([n, t], i) => [n, t, /@|\(at\)|＠/.test(t)] as const)].filter(([, t, mail]) => !okCover(t, mail)).map(([n, t]) => `${n}→${coverContact(t, HID)}`);
        const harmed = KEEP.filter((t) => coverContact(t, HID) !== t).map((t) => `${t}→${coverContact(t, HID)}`);
        chk("13.25", `ตัวปิดเบอร์/อีเมล: ${COVER.length + OLD.length} รูปแบบถูกปิด · ข้อความธรรมดา ${KEEP.length} แบบไม่ถูกแตะ`, missed.length === 0 && harmed.length === 0, "ปิดครบ", `หลุด: ${missed.join(" ; ")} || เสีย: ${harmed.join(" ; ")}`);
        const [q1, q2, q3] = [P3.slice(0, 3), P3.slice(3, 6), P3.slice(6)];
        const loc = MAILA.split("@")[0]!;
        await recordOnce({ tenantId: T }, { customerId: anon, module: "chat", type: "CHAT_LINKED", refId: "c9", summary: [th(P3), wide(P3), `${q1} ---- ${q2} ---- ${q3}`, `Tel${P3}`, `A-${P3}`, P3.slice(1), `${loc}＠qc.invalid`, `${loc}(at)qc.invalid`, `${loc} @qc.invalid`, `ไอดี ${loc}`].join(" ¦ "), data: { channel: "LINE" } });
        const pg = await app("GET", "member", `/members/${anon}`, at(tStaff, "member"));
        const c9 = JSON.stringify((pg.body?.data?.history ?? []).find((h: Any) => String(h.summary).includes("¦")) ?? null);
        chk("13.25b", "รูปแบบเดียวกันในประวัติผ่านประตูจริง (เลขไทย · เต็มความกว้าง · คั่นยาว · Tel · A- · ไม่มี 0 · ＠ · (at) · วรรค @ · ส่วนหน้า) → ไม่เจอ", pg.status === 200 && c9 !== "null" && rawIn(pg.text).length === 0, "ไม่เจอ", `${rawIn(pg.text)} ${c9}`);

        // 4 LOOKUP ไปสมาชิกอื่น + 6 คอลัมน์ในรายชื่อ
        const gen = (await P.memberSection.findFirst({ where: { systemId: SYS.member, key: "general" } })).id as string;
        for (const f of [{ key: "buddy", label: "คู่ดำน้ำ", type: "LOOKUP", options: { target: "CUSTOMER" }, showInList: true }, { key: "memo", label: "โน้ต", type: "TEXT", showInList: true }]) must(await api("POST", "member", "/fields", { bearer: KEY.member.raw, body: { sectionId: gen, ...f } }), f.key);
        must(await api("PATCH", "member", `/members/${memA}`, { bearer: KEY.member.raw, body: { fields: { buddy: anon } } }), "buddy near");
        must(await api("PATCH", "member", `/members/${anonMail}`, { bearer: KEY.member.raw, body: { fields: { buddy: memFar } } }), "buddy far");
        must(await api("PATCH", "member", `/members/${anon}`, { bearer: KEY.member.raw, body: { fields: { memo: `โทรกลับ ${q1}-${q2}-${q3}` } } }), "memo");
        const fieldOf = (r: Res, key: string) => (r.body?.data?.sections ?? []).flatMap((x: Any) => x.fields).find((f: Any) => f.key === key);
        const [bn, bf, bo] = [await app("GET", "member", `/members/${memA}`, at(tStaff, "member")), await app("GET", "member", `/members/${anonMail}`, at(tStaff, "member")), await app("GET", "member", `/members/${anonMail}`, at(tOwner, "member"))];
        chk("13.26", "LOOKUP ไปสมาชิกอื่น: ปลายทางที่เห็น = ชื่อผ่านตัวปิดของปลายทาง · ปลายทางที่มองไม่เห็น = ไม่มีชื่อ ไม่มี id · เจ้าของเห็น", fieldOf(bn, "buddy")?.display === nm.memberCode && fieldOf(bn, "buddy")?.value === anon && rawIn(bn.text).length === 0 && fieldOf(bf, "buddy")?.value === null && !bf.text.includes(memFar) && !bf.text.includes(`ไกล${rand}`) && fieldOf(bo, "buddy")?.value === memFar && bo.text.includes(`ไกล${rand}`), "ปิด", [bn, bf, bo].map((r) => JSON.stringify(fieldOf(r, "buddy"))).join(" | "));
        const [ls, lo] = [await list(tStaff, "take=100"), await list(tOwner, "take=100")];
        const li = (r: Res, id: string) => (r.body?.data?.items ?? []).find((x: Any) => x.id === id);
        chk("13.28", "members.list: คอลัมน์กำหนดเองที่มีเบอร์ของสมาชิก/LOOKUP ไม่ปล่อยค่าดิบ · เจ้าของเห็น", ls.status === 200 && rawIn(ls.text).length === 0 && /โทรกลับ/.test(li(ls, anon)?.listFields?.memo ?? "") && !ls.text.includes(memFar) && li(ls, memA)?.listFields?.buddy === nm.memberCode && li(lo, anon)?.listFields?.memo === `โทรกลับ ${q1}-${q2}-${q3}`, "ปิด", `${JSON.stringify(li(ls, anon)?.listFields)} ${JSON.stringify(li(ls, memA)?.listFields)} far=${ls.text.includes(memFar)} raw=${rawIn(ls.text)} owner=${JSON.stringify(li(lo, anon)?.listFields)}`);
        const { namesAsAllowed } = (await import("@/lib/modules/member/api/app-profile" as string)) as Any;
        const lrow = { id: "m1", memberCode: "M-1", name: "สมใจ", phoneMasked: "x", tier: { key: "gold", name: "ทอง", color: "#aa0" }, spent12mSatang: 1, visits12m: 1, lastActivityAt: null, points: 1, tags: ["vip"], homeUnit: { id: "b1", name: "กะตะ" }, listFields: { memo: "ก" }, upgradeHint: { nextTierName: "ทอง", shortfallSatang: 1 } };
        const NAMES_L = ["items", ...["homeUnit", "homeUnit.id", "homeUnit.name", "id", "lastActivityAt", "listFields", "listFields.memo", "memberCode", "name", "phoneMasked", "points", "spent12mSatang", "tags", "tier", "tier.color", "tier.key", "tier.name", "upgradeHint", "upgradeHint.nextTierName", "upgradeHint.shortfallSatang", "visits12m"].map((k) => `items[].${k}`), "page", "take", "total"].sort();
        const lOut = await namesAsAllowed(poison({ items: [lrow], total: 1, page: 1, take: 50 }), staffCtx);
        // listFields เป็นช่องที่ร้านตั้งชื่อเอง: ค่าข้อความผ่านได้ (ชื่อช่องมาจากฟิลด์ของร้าน) — ค่าที่ไม่ใช่ข้อความไม่ออก
        delete lOut.items[0].listFields.zzAlien;
        const lGot = [...new Set(paths(lOut))].sort();
        chk("13.29", "ตัวกรอง list/search/brief: ช่องแปลกปลอมไม่ออก · ชื่อช่องตรงรายชื่อที่ตรึงไว้", isDeepStrictEqual(lGot, NAMES_L) && !JSON.stringify(lOut).includes(ALIEN), "ตรง", `เกิน=${lGot.filter((k) => !NAMES_L.includes(k))} ขาด=${NAMES_L.filter((k) => !lGot.includes(k))}`);

        // 6 เรียงตามชื่อ
        const vName = (await P.memberSavedView.create({ data: { tenantId: T, systemId: SYS.member, name: `เรียงชื่อ ${rand}`, scope: "TEAM", ownerUserId: uOwner, filters: {}, columns: [], sort: "name" } })).id as string;
        const srt = [await list(tStaff, "sort=name"), await list(tStaff, `viewId=${vName}`), await list(tStaff, `viewId=${vName}&sort=-createdAt`), await list(tOwner, "sort=name")];
        await sens(false);
        const srt2 = await list(tStaff, "sort=name");
        await sens(true);
        chk("13.30", "เรียงตามชื่อ: คนที่ดูเบอร์/อีเมลไม่ได้ → 403 (ตรงและผ่านมุมมอง) · เรียงแบบอื่นได้ · เจ้าของ/ร้านที่ไม่ตั้งอ่อนไหวได้", denied(srt[0]!, 403, "scope_missing") && denied(srt[1]!, 403, "scope_missing") && srt[2]!.status === 200 && srt[3]!.status === 200 && srt2.status === 200, "403/403/200/200/200", [...srt, srt2].map((r) => r.status).join("/"));

        // 7 ผู้จัดการจำกัดสาขา × นโยบาย "เฉพาะสาขาเดียวกัน"
        const pf = (await P.memberField.findFirst({ where: { systemId: SYS.member, key: "phone" } })).id as string;
        await P.memberSensitivePolicy.create({ data: { tenantId: T, systemId: SYS.member, targetType: "FIELD", targetId: pf, roles: ["OWNER", "MANAGER"], hrPositions: [], hrDepartments: [], sameUnitOnly: true, logAccess: false } });
        const P6 = `0588${PHONE.slice(4)}`;
        const visitor = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { phone: P6, source: "WALK_IN", homeUnitId: UB } }), "visitor").customerId as string;
        await P.memberActivity.create({ data: { tenantId: T, customerId: visitor, module: "pos", type: "PURCHASE", summary: "ซื้อ", unitId: UA } });
        const MG: [string, string][] = [["get", `/members/${visitor}`], ["list", "/members?take=100"], ["brief", `/members/brief?ids=${visitor},${anon}`]];
        const [ma, mw] = [await Promise.all(MG.map(([, p]) => app("GET", "member", p, at(tMgrA, "member")))), await app("GET", "member", `/members/brief?ids=${visitor},${anon}`, at(tMgr, "member"))];
        const nameIn = (r: Res, id: string) => (r.body?.data?.items ?? [r.body?.data?.profile]).find((x: Any) => x?.id === id)?.name;
        await P.memberSensitivePolicy.deleteMany({ where: { tenantId: T, targetId: pf } });
        chk("13.31", "ผู้จัดการจำกัดสาขา + เบอร์ดูได้เฉพาะสาขาเดียวกัน: ลูกค้าสาขาอื่นที่มาใช้บริการ = ชื่อถูกปิด · ลูกค้าสาขาตน = เห็น · ผู้จัดการทั้งร้านเห็น", ma.every((r) => r.status === 200 && !r.text.includes(P6) && !!nameIn(r, visitor)) && nameIn(ma[1]!, anon) === P3 && nameIn(ma[2]!, anon) === P3 && nameIn(mw, visitor) === P6, "ปิด/เห็น", `${ma.map((r) => `${r.status} ${nameIn(r, visitor)}/${nameIn(r, anon)}`).join(" | ")} ทั้งร้าน=${nameIn(mw, visitor)}`);
        chk("13.32", "คำตอบของคำสั่งเขียนไม่มี partyId", [wr[0]!, wr[2]!, nu, tagO].every((r) => !r.text.includes("partyId")), "ไม่มี", "มี");
        await setStaff(perms("member.customer.read"));
        await cool();
      }
      await sens(false);

      // vouchers.forMember
      const NAMES_V = ["items", ...["code", "expiresAt", "id", "kind", "name", "origin", "status", "usedAt", "value"].map((k) => `items[].${k}`), "total"].sort();
      const v0 = { items: [{ id: "v1", code: "V-ABCDEF", name: "ลด 50", customerId: "m1", customerName: "0810001111", kind: "FIXED", value: 5000, config: { unitIds: ["b1"] }, origin: "API", status: "ACTIVE", issuedAt: "x", expiresAt: "x", usedAt: null }], total: 1 };
      const vOut = await vouchersAsOnWeb(poison(v0), personCtx);
      const vGot = [...new Set(paths(vOut))].sort();
      chk("13.19", "ตัวกรอง vouchers.forMember: ชื่อช่องตรงรายชื่อที่ตรึงไว้ · ช่องแปลกปลอม/โค้ดเต็มไม่ออก", isDeepStrictEqual(vGot, NAMES_V) && !JSON.stringify(vOut).includes(ALIEN) && vOut.items[0].code === "V-xxxxEF", "ตรง", `${vGot} ${cut(vOut, 300)}`);
      must(await api("POST", "member", "/vouchers", { bearer: KEY.member.raw, body: { customerIds: [anon], origin: "API", adhoc: { kind: "FIXED", value: 5_000, validDays: 30 } } }), "anon voucher");
      const vCode = (await P.voucher.findFirst({ where: { tenantId: T, customerId: anon } })).code as string;
      await setStaff(perms("member.promo.read"));
      const [vs, vo, vf, vm, vmf, vr] = [await app("GET", "member", `/members/${anon}/vouchers`, at(tStaff, "member")), await app("GET", "member", `/members/${anon}/vouchers`, at(tOwner, "member")), await app("GET", "member", `/members/${memFar}/vouchers`, at(tStaff, "member")), await app("GET", "member", `/members/${anon}/vouchers`, at(tMgrA, "member")), await app("GET", "member", `/members/${memFar}/vouchers`, at(tMgrA, "member")), await api("GET", "member", `/members/${anon}/vouchers`, { bearer: KEY.member.raw })];
      chk("13.20", "vouchers.forMember: STAFF/เจ้าของ/ผู้จัดการสาขาได้รายการ โค้ดปิดบังทุกบทบาท · คนละสาขา 404 (STAFF + ผู้จัดการสาขา) · REST ยังได้โค้ดเต็ม", [vs, vo, vm].every((r) => r.status === 200 && r.body.data.total === 1 && !r.text.includes(vCode)) && denied(vf, 404, "not_found") && denied(vmf, 404, "not_found") && vr.text.includes(vCode), "ปิดบัง", [vs, vo, vm, vf, vmf, vr].map(sum).join(" | "));
      console.log(`  ℹ️  [APPGW-13] vouchers.forMember ของ STAFF: ${JSON.stringify(vs.body?.data)}`);

      // ผู้จัดการที่ดูแลสาขาเดียว
      const FAR = ["", "/consents", "/tier", "/stamps"];
      const [near, far] = [await Promise.all(FAR.map((x) => app("GET", "member", `/members/${memA}${x}`, at(tMgrA, "member")))), await Promise.all(FAR.map((x) => app("GET", "member", `/members/${memFar}${x}`, at(tMgrA, "member"))))];
      const [mList, mBrief, mSearch, mTag, mAll] = [await list(tMgrA, "take=100"), await app("GET", "member", `/members/brief?ids=${memA},${memFar}`, at(tMgrA, "member")), await app("GET", "member", `/members/search?q=${enc(`ไกล${rand}`)}`, at(tMgrA, "member")), await app("PUT", "member", `/members/${memFar}/tags`, at(tMgrA, "member", { body: { add: ["แอบ"] } })), await list(tMgr, "take=100")];
      chk("13.21", "ผู้จัดการที่จำกัดสาขา: สมาชิกสาขาตน 200 · สาขาอื่น 404 (get · consents · tier · stamps · setTags) · ไม่โผล่ใน list/brief/search · ผู้จัดการทั้งร้านเห็น (ตัวเทียบ)", near.every((r) => r.status === 200) && [...far, mTag].every((r) => denied(r, 404, "not_found")) && [mList, mBrief, mSearch].every((r) => r.status === 200 && !r.text.includes(memFar)) && mList.text.includes(memA) && mBrief.text.includes(memA) && mAll.text.includes(memFar), "200/404", [...near, ...far, mTag, mList, mBrief, mSearch, mAll].map((r) => `${r.status}${r.text.includes(memFar) ? "+ไกล" : ""}`).join(" "));
    }
    await setStaff({});
  }

  // ═══ APPGW-14 เพดาน ═══
  {
    const g = () => app("GET", "kanban", "/boards", at(tStaff2, "kanban"));
    const r0 = await g();
    const bk = (await P.chatRateBucket.findMany({ where: { key: { contains: uStaff2 } } })) as Any[];
    const limit = Number(r0.headers.get("x-ratelimit-limit"));
    const readB = bk.filter((b) => /:read:/.test(b.key));
    chk("14.1", "ถังอยู่บนฐาน 1 ถังต่อ คน×ร้าน×โมดูล×ชนิด · เพดานอ่าน = ของโมดูล (300)", r0.status === 200 && readB.length === 1 && readB[0].key.includes(T) && limit === 300, "1 ถัง 300", `${bk.map((b) => b.key).join(",")} limit=${limit}`);
    if (readB[0]) await P.chatRateBucket.update({ where: { key: readB[0].key }, data: { count: limit - 1, windowStart: new Date() } });
    const last = await g();
    const over = await g();
    chk("14.2", "ครั้งที่ 300 ผ่าน · 301 → 429 rate_limited + Retry-After", last.status === 200 && denied(over, 429, "rate_limited") && /^\d+$/.test(over.headers.get("retry-after") ?? ""), "200/429", `${last.status} / ${sum(over)} ra=${over.headers.get("retry-after")}`);
    const other = await app("GET", "kanban", "/boards", at(tOwner, "kanban"));
    const key = await api("GET", "kanban", "/boards", { bearer: KEY.kanban.raw });
    const write = await app("POST", "kanban", `/boards/${boardOpen.id}/cards`, at(tStaff2, "kanban", { body: { columnId: colOpen, title: `คนละถัง ${rand}` } }));
    const mod = await app("GET", "member", "/members", at(tStaff2, "member"));
    chk("14.3", "ถังของคนหนึ่งไม่กินของคนอื่น/คีย์ · ถังเขียนและโมดูลอื่นแยก (ไม่ใช่ 429)", other.status === 200 && key.status === 200 && write.status !== 429 && mod.status !== 429, "ไม่ 429", `${other.status}/${key.status}/${write.status}/${mod.status}`);
    await cool();
    // คนเดียวกันคนละร้าน = คนละถัง · คำตอบปฏิเสธเรื่องระบบก็กินถัง (ไล่เดา id ระบบฟรีไม่ได้)
    const inB = () => app("GET", "kanban", "/boards", { bearer: tOwner, tenant: TB, sys: SYSB.kanban });
    await app("GET", "kanban", "/boards", at(tOwner, "kanban"));
    await P.chatRateBucket.updateMany({ where: { key: { contains: `${uOwner}:${T}` } }, data: { count: 100_000, windowStart: new Date() } });
    const [fullA, freeB] = [await app("GET", "kanban", "/boards", at(tOwner, "kanban")), await inB()];
    const guess = await app("GET", "kanban", "/boards", at(tOwner, "kanban", { sys: `c${rand}guess` }));
    chk("14.5", "คนเดียวกันร้าน A เต็ม → 429 · ร้าน B ยังใช้ได้ · เดา id ระบบตอนถังเต็ม → 429 ไม่ใช่ 403", denied(fullA, 429, "rate_limited") && freeB.status === 200 && denied(guess, 429), "429/200/429", `${sum(fullA)} / ${freeB.status} / ${sum(guess)}`);
    await cool();
    const ip = `203.0.113.${Math.floor(Math.random() * 250) + 1}-${rand}`;
    IPS.push(ip);
    const tries: number[] = [];
    for (let i = 0; i < 31; i++) tries.push((await app("GET", "kanban", "/boards", at(`bad-${rand}`, "kanban", { headers: { "x-real-ip": ip } }))).status);
    const good = await app("GET", "kanban", "/boards", at(tOwner, "kanban", { headers: { "x-real-ip": ip } }));
    chk("14.4", "token ผิด 30 ครั้ง/นาที/IP → 401 · ครั้งที่ 31 → 429 · token ถูกจาก IP เดียวกันยังใช้ได้", tries.slice(0, 30).every((s) => s === 401) && tries[30] === 429 && good.status === 200, "401×30,429,200", `${tries.join(",")} good=${good.status}`);
  }

  // ═══ เพิ่มเติม: เพดานขนาด body ของ CRM ต้องเท่า REST ═══
  {
    const big = { firstName: "x".repeat(1024 * 1024 + 10) };
    const [r, a] = [await api("POST", "crm", "/contacts", { bearer: KEY.crm.raw, body: big }), await app("POST", "crm", "/contacts", at(tOwner, "crm", { body: big }))];
    chk("6.4", "CRM: body เกิน 1 MB → 413 เหมือน REST", r.status === 413 && a.status === 413 && code(a) === code(r), "413", `${r.status}/${sum(a)}`, "MAJOR");
  }

  // ═══ APPGW-16 ปิดเป็นค่าเริ่มต้น ═══
  {
    await cool();
    const before = await rows();
    const bad: string[] = [];
    const tally: string[] = [];
    let fired = 0;
    for (const m of MODULES) {
      const mod = (await loadAppModule(m))!;
      const open = mod.access.open as Any;
      const problems = appAccessProblems(mod.ops, mod.access);
      if (problems.length) bad.push(`${m} ตาราง: ${problems.slice(0, 5).join(", ")}`);
      tally.push(`${m} เปิด ${Object.keys(open).length} · ปิด ${Object.keys(mod.access.closed).length} · ยังไม่ตัดสิน ${mod.access.undecided.length} / ${mod.ops.length}`);
      const none = await app("GET", m, `/zz-${rand}`, at(tOwner, m));
      for (const o of mod.ops) {
        if (Object.hasOwn(open, o.id)) continue;
        fired++;
        const r = await app(o.method, m, o.path.replace(/\{[^}]+\}/g, "x"), at(tOwner, m, o.method === "GET" ? {} : { body: { confirm: true, reason: "ยิงของที่ปิดไว้" } }));
        if (!denied(r, 404, "not_found") || !isDeepStrictEqual(r.body?.error, none.body?.error)) bad.push(`${m} ${o.id}: ${sum(r)}`);
      }
    }
    for (const t of tally) console.log(`  ℹ️  [APPGW-16] ${t}`);
    chk("16.1", `op ที่ปิด/ยังไม่ตัดสินทุกตัว (${fired}) → 404 เหมือน path ที่ไม่มีจริงทุกตัวอักษร · ทุก op มีแถวในตาราง`, fired > 500 && bad.length === 0, "404", bad.slice(0, 12).join(" ;; "));
    chk("16.2", "ไม่มีแถวถูกเขียน", (await rows()) === before, before, await rows());
    const [nr, nw, wd] = [await fakeGate("GET", "/no-row", at(tOwner, "kanban")), await fakeGate("GET", "/things/special", at(tOwner, "kanban")), await fakeGate("GET", "/things/abc", at(tOwner, "kanban"))];
    const probs = appAccessProblems(FAKE_OPS, FAKE_ACCESS);
    chk("16.3", "op ใหม่ที่ไม่มีแถว → 404 และตัวตรวจจับได้ · path ของ op ที่ปิดไม่ตกไปเข้า op ที่ path กว้างกว่า", denied(nr, 404) && denied(nw, 404) && wd.status === 200 && isDeepStrictEqual(probs, ["no-row: ยังไม่มีแถวในตาราง"]), "404/404/200", `${sum(nr)} | ${sum(nw)} | ${wd.status} ${probs}`);
  }

  // ═══ APPGW-17 ข้อค้นพบของผู้ตรวจ ถูกปิดจริง ═══
  {
    await cool();
    const cart = { lines: [{ qty: 1, netSatang: 10_000 }], netSatang: 10_000 };
    const LINE = `U${rand}attacker`;
    const snap = async () => JSON.stringify([
      await P.customer.findMany({ where: { id: { in: [memA, memFar] } }, orderBy: { id: "asc" } }),
      await P.voucher.findMany({ where: { tenantId: T }, orderBy: { id: "asc" } }),
      await P.memberChannelIdentity.count({ where: { tenantId: T } }), await P.memberConsent.count({ where: { tenantId: T } }), await P.pointLedger.count({ where: { tenantId: T } }), await P.coupon.count({ where: { tenantId: T } }), await P.memberAttribution.count({ where: { tenantId: T } }),
    ], (_k, v) => (typeof v === "bigint" ? String(v) : v));
    const s0 = await snap();
    const b0 = await rows();
    const bad: string[] = [];
    const hit = async (n: string, tok: string, m: Mod, method: string, path: string, body?: Any) => {
      const r = await app(method, m, path, at(tok, m, body === undefined ? {} : { body }));
      if (!denied(r, 404, "not_found")) bad.push(`${n}: ${sum(r)}`);
    };
    await hit("S1 ผู้จัดการลบสมาชิกถาวร", tMgr, "member", "POST", `/members/${memA}/privacy/erase`, { confirm: true, reason: "ลูกค้าขอลบข้อมูล" });
    await setStaff({ "member.*": true });
    await hit("S2 ตัดสิทธิ์ด้วยบิลปลอม", tStaff, "member", "POST", `/members/${memFar}/wallet/apply`, { saleId: "ไม่มีจริง", cart, choices: { voucherIds: [vFar] } });
    const S3: [string, string, Any?][] = [
      ["GET", `/members/${memFar}/points`], ["GET", `/members/${memFar}/points/ledger`],
      ["PUT", `/members/${memFar}/consents`, { channel: "SMS", granted: true, source: "STAFF" }],
      ["POST", `/vouchers/${vFar}/redeem`, { saleId: "x" }], ["POST", `/vouchers/${vFar}/release`, {}],
      ["POST", `/members/${memFar}/touch`, { source: "WALK_IN" }], ["POST", `/members/${memFar}/reviews/request`, {}],
      ["GET", `/members/${memFar}/consents`], ["GET", `/members/${memFar}/tier`], ["GET", `/members/${memFar}/stamps`], ["GET", `/members/${memFar}/vouchers`],
    ];
    for (const [method, path, body] of S3) await hit(`S3 ${method} ${path.replace(memFar, "{ไกล}").replace(vFar, "{v}")}`, tStaff, "member", method, path, body);
    await hit("M1 จับคู่ตัวตน", tStaff, "member", "POST", "/members/resolve", { channel: "LINE", externalId: LINE, phone: PHONE });
    await hit("M1 ผูกช่องทาง", tStaff, "member", "POST", `/members/${memA}/identities`, { channel: "LINE", externalId: LINE });
    await setStaff(perms("account.expense.issue", "account.expense.view"));
    await hit("M2 ออกใบรับสินค้า", tStaff, "account", "POST", `/goods-receipts/${docExp}/issue`, {});
    await setStaff(perms("member.promo.manage"));
    await hit("M3 สร้างคูปอง", tStaff, "member", "POST", "/coupons", { code: `HACK${rand}`, name: "x", type: "PERCENT", percent: 100 });
    await hit("M3 ดูคูปอง", tStaff, "member", "GET", "/coupons");
    chk("17.1", "S1 · S2 · S3 · M1 · M2 · M3: ยิงตามเหตุการณ์ของผู้ตรวจ → 404 ทุกข้อ", bad.length === 0, "404", bad.join(" ;; "));
    chk("17.2", "ข้อมูลสมาชิก/voucher/ตัวตน/ความยินยอม/แต้ม/คูปองไม่เปลี่ยน · ไม่มีแถวใหม่", (await snap()) === s0 && (await rows()) === b0, "ไม่เปลี่ยน", `${b0} → ${await rows()} snap=${(await snap()) === s0}`);
    // ตัวเทียบ: คำขอชุดเดียวกันทำงานจริงที่ REST ด้วยคีย์ผู้ดูแล (ไม่ใช่ 404 เพราะยิงผิดรูป)
    const c1 = await api("POST", "member", "/members/resolve", { bearer: KEY.member.raw, body: { channel: "LINE", externalId: LINE, phone: PHONE } });
    const c2 = await api("PUT", "member", `/members/${memFar}/consents`, { bearer: KEY.member.raw, body: { channel: "SMS", granted: true, source: "STAFF" } });
    const c3 = await api("GET", "member", `/members/${memFar}/points/ledger`, { bearer: KEY.member.raw });
    chk("17.3", "ตัวเทียบ: คำขอเดียวกันที่ REST ด้วยคีย์ผู้ดูแลทำงาน (ของเดิมไม่เปลี่ยน)", c1.status === 200 && c1.body?.data?.customerId === memA && c2.status === 200 && c3.status === 200, "200", `${sum(c1)} | ${sum(c2)} | ${sum(c3)}`);
    await setStaff({});
  }

  // ═══ APPGW-18 บอร์ดงาน: ทุก op ที่เปิด = สิทธิ์ของปุ่มเว็บ ═══
  {
    const { readFileSync } = await import("node:fs");
    const mod = (await loadAppModule("kanban"))!;
    const ops = appOpsOf(mod);
    const ALL = [...new Set(mod.ops.flatMap((o) => [o.action, ...(o.altActions ?? [])]))];
    /**
     * เฉลยอิสระ: อ่านสิทธิ์จากซอร์สของปุ่มเว็บตาม `web` ของแถว
     *   server action = คีย์ที่ assert · หน้าเว็บ = ด่าน `if (!ตัวตัดสิน(actor)) notFound()` ที่อยู่ในไฟล์หน้านั้นจริง แล้วอ่านคีย์จากตัวตัดสิน
     *   หน้าที่ไม่มีด่านในไฟล์ = null (แถวต้องประกาศ `pageCan` เอง)
     */
    const JUDGES = ["access.ts", "automation.ts"].map((f) => readFileSync(`src/lib/modules/kanban/${f}`, "utf8"));
    const judgeKeys = (fn: string): string[] | null => {
      const src = JUDGES.find((x) => x.includes(`export function ${fn}(`));
      if (!src) return null;
      const from = src.indexOf(`export function ${fn}(`);
      return [...new Set([...src.slice(from, src.indexOf("\n}", from)).matchAll(/"(kanban(?:\.\w+){2,})"/g)].map((x) => x[1]!))];
    };
    const webKeys = (ref: string): string[] | null => {
      const [, file, symbol] = /^(\S+):\d+ (\S+)$/.exec(ref) ?? [];
      const src = readFileSync(`src/${file}`, "utf8");
      if (!src.includes(symbol!)) return null;
      if (file!.endsWith("access.ts")) return judgeKeys(symbol!);
      if (file!.endsWith("page.tsx")) {
        const gates = [...src.matchAll(/if \(!(\w+)\(actor\)\) notFound\(\)/g)].map((x) => x[1]!);
        return gates.length === 1 ? judgeKeys(gates[0]!) : null;
      }
      const at = src.indexOf(`export async function ${symbol}(`);
      if (at < 0) return null;
      const body = src.slice(at, src.indexOf("\nexport ", at + 10) < 0 ? undefined : src.indexOf("\nexport ", at + 10));
      const any = /assertKanbanCanAny\(auth, \[([^\]]+)\]/.exec(body)?.[1];
      if (any) return [...any.matchAll(/"([^"]+)"/g)].map((x) => x[1]!);
      const one = /assertKanbanCan\(auth, "([^"]+)"\)/.exec(body)?.[1] ?? /scope\(input\.systemId, "([^"]+)"\)/.exec(body)?.[1];
      if (one) return [one];
      if (/scope\(input\.systemId, MANAGE\)/.test(body)) return [/const MANAGE = "([^"]+)"/.exec(src)![1]!];
      return /canReadKanban\(actor\)/.test(body) ? ["kanban.board.read"] : null;
    };
    const mism: string[] = [];
    const stated: string[] = [];
    const deny: string[] = [];
    const allow: string[] = [];
    const biz0 = await biz();
    let n = 0;
    for (const o of ops) {
      const rule = (mod.access.open as Any)[o.id];
      const readable = webKeys(rule.web);
      const need: string[] | null = readable ?? rule.pageCan ?? null;
      if (rule.pageCan) stated.push(o.id);
      if (readable && rule.pageCan) mism.push(`${o.id}: หน้านี้มีด่านให้อ่าน (${readable.join("|")}) ห้ามประกาศ pageCan ทับ`);
      const door = [o.action, ...(o.altActions ?? [])];
      if (!need || !isDeepStrictEqual([...need].sort(), [...door].sort())) mism.push(`${o.id}: ประตู ${door.join("|")} ≠ เว็บ ${need?.join("|") ?? "อ่านไม่ได้"}`);
      if (!need) continue;
      if (n++ % 20 === 0) await cool();
      const path = o.path.replace(/\{[^}]+\}/g, "x");
      const opt = o.method === "GET" ? {} : { body: {} };
      // มีทุกคีย์ของบอร์ดงาน ยกเว้นคีย์ของปุ่มนี้ (อ่าน = มีคีย์ใดก็ได้ ⇒ ต้องไม่มีสักคีย์)
      await setStaff(need.includes("kanban.board.read") ? {} : perms(...ALL.filter((k) => !need.includes(k))));
      const r0 = await app(o.method, "kanban", path, at(tStaff, "kanban", opt));
      if (!denied(r0, 403, "scope_missing")) deny.push(`${o.id}: ${sum(r0)}`);
      await setStaff(perms(need[need.length - 1]!));
      const r1 = await app(o.method, "kanban", path, at(tStaff, "kanban", opt));
      if (code(r1) === "scope_missing" || r1.status === 429 || r1.status >= 500) allow.push(`${o.id}: ${sum(r1)}`);
    }
    console.log(`  ℹ️  [APPGW-18] แถวที่หน้าเว็บไม่มีด่านในไฟล์ ใช้สิทธิ์ที่ประกาศในแถว (pageCan): ${stated.join(", ")}`);
    chk("18.1", `สิทธิ์ที่ประตูตรวจ = สิทธิ์ในซอร์สของปุ่มเว็บ ทั้ง ${ops.length} op ที่เปิด`, ops.length > 70 && mism.length === 0, "ตรง", mism.join(" ;; "));
    chk("18.2", "STAFF ที่ไม่มีสิทธิ์ของปุ่มเว็บ (มีคีย์อื่นครบ) → 403 ทุก op ที่เปิด", n === ops.length && deny.length === 0, "403", deny.join(" ;; "));
    chk("18.3", "STAFF ที่มีสิทธิ์ของปุ่มเว็บพอดี → ผ่านด่านสิทธิ์ทุก op ที่เปิด", allow.length === 0, "ไม่ใช่ scope_missing", allow.join(" ;; "));
    chk("18.4", "ไม่มีแถวธุรกิจใหม่ (id ปลอม/เนื้อว่าง)", (await biz()) === biz0, biz0, await biz());
    await setStaff({});
    await cool();
  }

  // ═══ APPGW-19 ตารางผูกกับรูปของ op ═══
  {
    const { z } = await import("zod");
    const O = (id: string, input?: Any) => fakeOp(id, "POST", `/${id}`, { input }) as Any;
    const T1 = (open: Any, closed: Any = {}) => ({ open, closed, undecided: [] }) as Any;
    const base = z.object({ title: z.string(), dueAt: z.string().nullish() }).strict();
    const shapes = [inputShapeOf(undefined), inputShapeOf(base), inputShapeOf(base.refine(() => true)), inputShapeOf(z.union([base, z.object({ a: z.number() }).strict()])), inputShapeOf(z.object({ q: z.string() }).catchall(z.string())), inputShapeOf(z.string())];
    chk("19.1", "ลายนิ้วมือของสคีมา: ไม่มี · strict · refine · union · catchall · อ่านไม่ออก", isDeepStrictEqual(shapes, ["", "dueAt title", "dueAt title", "a dueAt title", "* q", "?"]), "ครบ", shapes);
    const decided = T1({ x: row({ input: "dueAt title" }) });
    const same = appAccessProblems([O("x", base)], decided);
    const more = appAccessProblems([O("x", base.extend({ force: z.boolean().optional() }).strict())], decided);
    const less = appAccessProblems([O("x", z.object({ title: z.string() }).strict())], decided);
    const loose = appAccessProblems([O("x", base.catchall(z.string()))], decided);
    chk("19.2", "op จำลองที่เปิดอยู่: รูปเดิม = เขียว · เพิ่มช่อง/หายช่อง/รับช่องอื่น = แดงพร้อมชื่อช่อง", same.length === 0 && more.length === 1 && more[0]!.includes("+force") && less.length === 1 && less[0]!.includes("-dueAt") && loose.length === 1 && loose[0]!.includes("+*"), "แดง", { same, more, less, loose });
    const clash = T1({ x: row() }, { x: "ปิดไว้" });
    const viaGate = await fakeGate("POST", "/x", at(tOwner, "kanban", { body: {} }), { ops: [O("x")], access: clash });
    const ctl = await fakeGate("POST", "/x", at(tOwner, "kanban", { body: {} }), { ops: [O("x")], access: T1({ x: row() }) });
    chk("19.3", "id อยู่ทั้งเปิดและปิด → ประตู 404 (ปิดชนะ) + ตัวตรวจแดง (ตัวเทียบเปิดอย่างเดียว 200)", denied(viaGate, 404, "not_found") && ctl.status === 200 && appAccessProblems([O("x")], clash).some((p) => p.includes("มีหลายแถว")), "404", `${sum(viaGate)} ${ctl.status}`);
    const dup = appAccessProblems([O("x"), O("x")], T1({ x: row() }));
    const wf = appAccessProblems([O("x")], T1({ x: row({ filter: (d: unknown) => d }) }));
    chk("19.4", "op id ซ้ำในทะเบียน = แดง · filter บน op เขียน = รับ (ทำงานก่อนเก็บแถวกันซ้ำ — 13.24)", dup.length === 1 && dup[0]!.includes("ซ้ำในทะเบียน") && wf.length === 0, "แดง/เขียว", { dup, wf });
    const wide = z.object({ q: z.string().optional() }).catchall(z.string());
    const W = (input: string) => ({ ops: [O("x", wide)], access: T1({ x: row({ input }) }) }) as Any;
    const [star, pre] = [appAccessProblems(W("* q").ops, W("* q").access), appAccessProblems(W("f.* q").ops, W("f.* q").access)];
    const send = (body: Any) => fakeGate("POST", "/x", at(tOwner, "kanban", { body }), W("f.* q"));
    const [okP, noP] = [await send({ q: "a", "f.a": "1" }), await send({ q: "a", other: "1" })];
    chk("19.5", "op ที่รับช่องไม่ประกาศ: แถว `*` เปล่า = แดง · `f.*` = เขียว รับเฉพาะ q กับ f.… (ช่องอื่น 422)", star.length === 1 && pre.length === 0 && okP.status === 200 && denied(noP, 422, "validation"), "แดง/เขียว/200/422", { star, pre, a: sum(okP), b: sum(noP) });
  }

  // ═══ APPGW-20 บัญชี: นโยบายผู้ติดต่อซ้ำเท่าเว็บ ═══
  {
    await cool();
    const policy = (dupContactPolicy: string) => P.accountSettings.upsert({ where: { systemId: SYS.account }, create: { tenantId: T, systemId: SYS.account, dupContactPolicy }, update: { dupContactPolicy } });
    const NAME = `คู่ค้าซ้ำ ${rand}`;
    const TEL = `0644${PHONE.slice(4)}`;
    const first = must(await api("POST", "account", "/contacts", { bearer: KEY.account.raw, body: { kind: "CUSTOMER", name: NAME, phone: TEL } }), "dup base").id as string;
    const other = must(await api("POST", "account", "/contacts", { bearer: KEY.account.raw, body: { kind: "CUSTOMER", name: `รายอื่น ${rand}` } }), "dup other").id as string;
    const post = (body: Any, idem?: string) => app("POST", "account", "/contacts", at(tOwner, "account", { body: { kind: "CUSTOMER", ...body }, ...(idem ? { idem } : {}) }));
    const patch = (id: string, body: Any) => app("PATCH", "account", `/contacts/${id}`, at(tOwner, "account", { body }));
    const n = () => P.accountContact.count({ where: { systemId: SYS.account } });
    const rep20 = (r: Res) => r.headers.get("idempotent-replayed") === "true";
    await policy("BLOCK");
    const n0 = await n();
    const bad = [await post({ name: NAME.toUpperCase() }, `${TAG}-dup-again`), await post({ name: `ชื่อใหม่ ${rand}`, phone: `${TEL.slice(0, 3)}-${TEL.slice(3)}` }), await patch(other, { name: NAME }), await patch(other, { phone: TEL })];
    const after = await P.accountContact.findUnique({ where: { id: other } });
    chk("20.1", "นโยบาย 'ห้าม': สร้าง/แก้ให้ชื่อหรือเบอร์ซ้ำ → 409 duplicate · ไม่มีแถวใหม่ รายเดิมไม่เปลี่ยน", bad.every((r) => denied(r, 409, "duplicate")) && (await n()) === n0 && after.name === `รายอื่น ${rand}` && !after.phone, "409", `${bad.map(sum).join(" | ")} n=${n0}→${await n()}`);
    const k = `${TAG}-dup-replay`;
    const own = [await patch(first, { note: "แก้ของตัวเอง" }), await patch(other, { note: "ไม่ซ้ำ" }), await post({ name: `ไม่ซ้ำ ${rand}` }, k), await post({ name: `ไม่ซ้ำ ${rand}` }, k)];
    chk("20.2", "ไม่ชนตัวเอง · ไม่ซ้ำ = 200 · ส่งซ้ำคีย์เดิมหลังสร้างสำเร็จ = คำตอบเดิม (ไม่ถูกมองว่าซ้ำกับรายที่เพิ่งสร้าง)", own.every((r) => r.status === 200) && own[3]!.headers.get("idempotent-replayed") === "true" && own[3]!.body?.data?.id === own[2]!.body?.data?.id && (await n()) === n0 + 1, "200", own.map(sum).join(" | "));
    const rest1 = await api("POST", "account", "/contacts", { bearer: KEY.account.raw, body: { kind: "CUSTOMER", name: NAME } });
    await policy("WARN");
    const again = await post({ name: NAME.toUpperCase() }, `${TAG}-dup-again`);
    const warn = await post({ name: NAME });
    const { contactDuplicateBlocks, checkContactDuplicates } = (await import("@/lib/modules/account/service" as string)) as Any;
    const judge = contactDuplicateBlocks(await checkContactDuplicates(T, SYS.account, { name: NAME }));
    chk("20.3", "REST ของคีย์ไม่เปลี่ยน (นโยบาย 'ห้าม' ยังสร้างได้ + warnings) · นโยบาย 'เตือน' ทางแอป = สร้างได้ + warnings · คีย์กันซ้ำที่เคยได้ 409 ใช้ต่อได้", again.status === 200 && !rep20(again) && rest1.status === 200 && rest1.body.data.warnings.length > 0 && warn.status === 200 && warn.body.data.warnings.length > 0 && judge === null, "200", `${sum(rest1)} | ${sum(warn)} | ${sum(again)}`);
  }

  // ═══ APPGW-21 บอร์ดงาน: ทุก op ที่เปิด × บอร์ดส่วนตัว × คนนอกบอร์ดที่มีคีย์ครบ ═══
  {
    await cool();
    const mod = (await loadAppModule("kanban"))!;
    const ops = appOpsOf(mod);
    const HID = `ลับบอร์ด${rand}`;
    const mk = async (name: string, visibility: string) => {
      const b0 = { tenantId: T, systemId: SYS.kanban };
      const b = await P.kanbanBoard.create({ data: { ...b0, name: `บอร์ด ${name}`, visibility, cardNoSeq: 3 } });
      const B = { ...b0, boardId: b.id };
      const col = (x: string, position: string, m: Any = {}) => P.kanbanColumn.create({ data: { ...B, name: `${x} ${name}`, position, ...m } });
      const [todo, doing, arch] = [await col("รอทำ", "a0"), await col("กำลังทำ", "a1"), await col("คลัง", "a3", { status: "ARCHIVED", archivedAt: new Date() })];
      const [done, spare] = [await col("เสร็จ", "a2", { isDoneColumn: true }), await col("ว่าง", "a4")];
      const card = (i: number, m: Any = {}) => P.kanbanCard.create({ data: { ...B, columnId: todo.id, title: `การ์ด${i} ${name}`, position: `a${i}V`, cardNo: i, dueAt: new Date(Date.now() - 86_400_000), ...m } });
      const [c1, c2, c3] = [await card(1), await card(2), await card(3, { status: "ARCHIVED", archivedAt: new Date() })];
      const C = { tenantId: T, cardId: c1.id };
      const label = await P.kanbanLabel.create({ data: { ...B, name: `ป้าย ${name}`, color: "RED" } });
      const list = await P.kanbanChecklist.create({ data: { ...C, title: `เช็ค ${name}`, position: "a0" } });
      const item = await P.kanbanChecklistItem.create({ data: { tenantId: T, checklistId: list.id, text: `ข้อ ${name}`, position: "a0" } });
      const comment = await P.kanbanComment.create({ data: { ...C, authorUserId: uStaff, body: `ความเห็น ${name}` } }); // คนนอกเคยเขียนไว้เองตอนยังอยู่ในบอร์ด
      const file = await P.kanbanAttachment.create({ data: { ...C, fileId: `f${rand}`, name: `ไฟล์ ${name}.png`, contentType: "image/png", bytes: 1, uploadedById: uStaff } });
      const link = await P.kanbanCardLink.create({ data: { ...b0, cardId: c1.id, linkType: "URL", linkId: `https://x/${rand}/${b.id}`, label: `ลิงก์ ${name}` } });
      const tpl = await P.kanbanCardTemplate.create({ data: { ...B, name: `แม่แบบ ${name}`, title: `งาน ${name}` } });
      const field = await P.kanbanCustomField.create({ data: { tenantId: T, boardId: b.id, name: `ฟิลด์ ${name}`, type: "TEXT" } });
      const view = await P.kanbanBoardView.create({ data: { ...B, name: `มุมมอง ${name}`, scope: "BOARD", ownerUserId: null, config: { view: "board" } } });
      const mkRule = (kind: string) => P.automationRule.create({ data: { ...B, name: `กฎ ${kind} ${name}`, kind, event: kind === "RULE" ? "kanban.card.created" : "", conditions: [], actions: [{ type: "comment", params: { text: "x" } }], actionType: "NOTIFY", actionConfig: {}, enabled: kind !== "RULE" } });
      const [rule, btn] = [await mkRule("RULE"), await mkRule("CARD_BUTTON")];
      const undo = await P.kanbanUndoToken.create({ data: { ...b0, userId: uStaff, kind: "card.archive", payload: { cardId: c3.id }, expiresAt: new Date(Date.now() + 3_600_000) } });
      return { b: b.id, todo: todo.id, doing: doing.id, done: done.id, spare: spare.id, arch: arch.id, c1: c1.id, c2: c2.id, c3: c3.id, label: label.id, list: list.id, item: item.id, comment: comment.id, file: file.id, link: link.id, tpl: tpl.id, field: field.id, view: view.id, rule: rule.id, btn: btn.id, undo: undo.id } as Record<string, string>;
    };
    const X = await mk(HID, "PRIVATE");
    const M = await mk(`เทียบ${rand}`, "PRIVATE"); // คนนี้เป็นผู้ดูแล — ตัวเทียบว่าคำขอเดียวกันใช้ได้จริง
    await P.kanbanBoardMember.create({ data: { tenantId: T, boardId: M.b, userId: uStaff, role: "ADMIN" } });
    // K3k: รายการบอร์ดในคลัง — ลับ (ต้องไม่เห็น) กับของที่ตัวเองดูแล (ตัวเทียบ)
    for (const [n, mine0] of [[HID, false], [`เทียบ${rand}`, true]] as const) await P.kanbanBoard.create({ data: { tenantId: T, systemId: SYS.kanban, name: `ในคลัง ${n}`, visibility: "PRIVATE", status: "ARCHIVED", archivedAt: new Date(), ...(mine0 ? { members: { create: { tenantId: T, userId: uStaff, role: "ADMIN" } } } : {}) } });
    // เคยถูกมอบหมาย + เคยติดตาม ก่อนออกจากบอร์ด — ต้องไม่ใช่ทางลัดกลับเข้าไป
    await P.kanbanCardAssignee.create({ data: { tenantId: T, cardId: X.c1, userId: uStaff } });
    await P.kanbanCard.update({ where: { id: X.c1 }, data: { assigneeUserId: uStaff } });
    await P.kanbanWatcher.createMany({ data: [["CARD", X.c2], ["BOARD", X.b], ["COLUMN", X.doing]].map(([targetType, targetId]) => ({ tenantId: T, systemId: SYS.kanban, targetType, targetId, userId: uStaff })) });
    // ตัวเทียบของข้อ 21.3: ของแบบเดียวกันบนบอร์ดตัวเอง
    await P.kanbanCardAssignee.create({ data: { tenantId: T, cardId: M.c2, userId: uStaff } });
    await P.kanbanCard.update({ where: { id: M.c2 }, data: { assigneeUserId: uStaff } });
    await P.kanbanCardLabel.create({ data: { tenantId: T, cardId: M.c2, labelId: M.label } });
    await P.kanbanWatcher.create({ data: { tenantId: T, systemId: SYS.kanban, targetType: "BOARD", targetId: M.b, userId: uStaff } });
    const mine = await P.kanbanInboxItem.create({ data: { tenantId: T, systemId: SYS.kanban, ownerUserId: uStaff, title: `กล่อง ${rand}` } });
    must(await app("PATCH", "kanban", "/settings/integrations", at(tOwner, "kanban", { body: { cardFromForm: { enabled: true, boardId: X.b, columnId: X.todo } } })), "integration → X");
    const ALL = [...new Set(mod.ops.flatMap((o) => [o.action, ...(o.altActions ?? [])]))];
    await setStaff(perms(...ALL, "api.key.create", "api.key.revoke"));

    /** `{id}` ของ path → ของบนบอร์ด (ตามคำนำหน้า) */
    const idOf = (path: string, z: Record<string, string>): string | null => {
      const PRE: [string, string][] = [["/boards/", z.b!], ["/columns/", z.todo!], ["/cards/", z.c1!], ["/checklists/", z.list!], ["/checklist-items/", z.item!], ["/comments/", z.comment!], ["/attachments/", z.file!], ["/views/", z.view!], ["/fields/", z.field!], ["/card-templates/", z.tpl!], ["/automation/rules/", z.rule!], ["/automation/buttons/", z.btn!], ["/labels/", z.label!]];
      return PRE.find(([p]) => path.startsWith(`${p}{id}`))?.[1] ?? null;
    };
    const RULE_BODY = { name: "กฎทดสอบ", kind: "RULE", event: "kanban.card.created", actions: [{ type: "comment", params: { text: "x" } }] };
    /** เนื้อที่ถูกรูปของ op เขียน (id ทุกตัวชี้บอร์ดเดียวกับ path) */
    const bodyOf = (id: string, z: Record<string, string>): Any => ({
      "boards.update": { name: "แก้ชื่อ" }, "boards.members.add": { userId: uOwner }, "boards.members.update": { role: "VIEWER" }, "cards.moveToBoard": { boardId: boardOpen.id }, "cards.assignees.change": { add: [uStaff] }, "cards.assignees.add": { userId: uStaff }, "cards.labels.add": { labelId: z.label }, "cards.labels.change": { add: [z.label] }, "labels.update": { color: "BLUE" }, "boards.star": { starred: true }, "boards.saveAsTemplate": { name: `ขโมย ${rand}` }, "columns.create": { name: "คอลัมน์ใหม่" }, "columns.update": { name: "แก้คอลัมน์" },
      "columns.move": { afterColumnId: z.doing }, "columns.move-all": { toColumnId: z.doing }, "cards.create": { columnId: z.todo, title: "แอบสร้าง" }, "cards.update": { title: "แอบแก้" },
      "cards.move": { toColumnId: z.doing }, "cards.mirror": { toBoardId: boardOpen.id }, "cards.assignees.set": { userIds: [uStaff] }, "cards.labels.set": { labelIds: [z.label] }, "cards.fields.set": { value: "x" },
      "cards.recurrence.set": { rule: null }, "cards.setDue": { dueAt: null }, "labels.create": { name: "ป้ายใหม่", color: "BLUE" }, "checklists.create": { title: "เช็คใหม่" }, "checklists.update": { title: "แก้เช็ค" },
      "checklist-items.create": { text: "ข้อใหม่" }, "checklist-items.update": { done: true }, "comments.create": { body: "แอบเขียน" }, "comments.update": { body: "แอบแก้" },
      "attachments.create": { filename: "a.png", contentType: "image/png", dataBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" }, "cards.cover": { attachmentId: z.file },
      "views.create": { name: "มุมใหม่", scope: "BOARD", config: { view: "board" } }, "views.update": { name: "แก้มุม" }, "views.reorder": { viewIds: [z.view] }, "fields.create": { name: "ฟิลด์ใหม่", type: "TEXT" }, "fields.update": { name: "แก้ฟิลด์" }, "fields.reorder": { fieldIds: [z.field] },
      "templates.cards.create": { name: "แม่แบบใหม่" }, "templates.cards.update": { name: "แก้แม่แบบ" }, "templates.cards.reorder": { templateIds: [z.tpl] }, "cards.createFromTemplate": { columnId: z.todo },
      "automation.rules.create": RULE_BODY, "automation.rules.dryRun": RULE_BODY, "automation.rules.toggle": { enabled: false }, "automation.rules.update": { name: "แก้กฎ" }, "automation.buttons.run": { cardId: z.c1 },
      "cards.bulk": { cardIds: [z.c1], toColumnId: z.doing }, "cards.bulkArchive": { cardIds: [z.c1] }, "cards.links.add": { linkType: "URL", linkId: "https://x/แอบ" }, "cards.links.remove": { linkRowId: z.link },
    })[id] ?? {};
    const Q: Record<string, string> = { "boards.calendar": `?from=${new Date(Date.now() - 30 * 86_400_000).toISOString()}&to=${new Date().toISOString()}` };
    const fireAt = (o: Any, id: string, z: Record<string, string>) =>
      app(o.method, "kanban", o.path.replace("{id}", id).replace("{fieldId}", z.field).replace("{userId}", uOwner).replace("{labelId}", z.label) + (Q[o.id] ?? ""), at(tStaff, "kanban", o.method === "GET" ? {} : { body: { ...bodyOf(o.id, z), ...(o.kind === "danger" ? { confirm: true, reason: "คนนอกบอร์ดลองยิง" } : {}) } }));

    const TABLES = ["KanbanBoard", "KanbanColumn", "KanbanCard", "KanbanLabel", "KanbanCardLabel", "KanbanCardAssignee", "KanbanBoardMember", "KanbanBoardStar", "KanbanChecklist", "KanbanChecklistItem", "KanbanComment", "KanbanAttachment", "KanbanCardLink", "KanbanActivity", "KanbanBoardTemplate", "KanbanUndoToken", "KanbanBoardView", "KanbanCustomField", "KanbanCardFieldValue", "KanbanCardTemplate", "KanbanInboxItem", "KanbanWatcher", "AutomationRule", "AutomationRun", "AppSystem", "ApiKey", "FileAsset"];
    const real = new Set(((await P.$queryRawUnsafe(`select distinct table_name from information_schema.columns where table_schema='public' and column_name='tenantId'`)) as Any[]).map((r) => r.table_name as string));
    const TB2 = TABLES.filter((t) => real.has(t));
    /** ลายนิ้วมือทุกแถวของตารางบอร์ดงานในร้านทดสอบ (+ แถวกันซ้ำของคนนี้ · audit) */
    const snap = async () => {
      const q = [...TB2.map((t) => `SELECT '${t}' AS k, md5(coalesce(string_agg(x::text, '|' ORDER BY x::text), '')) AS h FROM "${t}" x WHERE "tenantId" = '${T}'`), `SELECT 'AuditLog' AS k, count(*)::text AS h FROM "AuditLog" WHERE "tenantId" = '${T}'`];
      return Object.fromEntries(((await P.$queryRawUnsafe(q.join(" UNION ALL "))) as Any[]).map((r) => [r.k, r.h])) as Record<string, string>;
    };
    const changed = (a: Record<string, string>, b: Record<string, string>) => Object.keys(a).filter((k) => a[k] !== b[k]).join(",");
    const xIds = Object.values(X);
    const leaks = (r: Res) => r.text.includes(HID) || xIds.some((id) => r.text.includes(id));

    // (ก) op ที่ path ชี้ของบนบอร์ด: id จริงของบอร์ดลับ = 404 คำตอบเดียวกับ id ที่ไม่มีจริง
    const s0 = await snap();
    const bad: string[] = [];
    /** ตอบ 404 แล้ว แต่ประโยคไม่เหมือน id ที่ไม่มีจริง (คนที่ถือ id จริงอยู่แล้วแยกออกว่าของมีอยู่) — รายงาน ไม่ทำให้ล้ม */
    const wording: string[] = [];
    const onBoard = ops.filter((o) => idOf(o.path, X) !== null);
    for (const [i, o] of onBoard.entries()) {
      if (i % 20 === 0) await cool();
      const [r, ghost] = [await fireAt(o, idOf(o.path, X)!, X), await fireAt(o, `c${rand}ghost`, X)];
      if (!denied(r, 404, "not_found") || leaks(r)) bad.push(`${o.id}: ${sum(r)}`);
      else if (!isDeepStrictEqual(r.body.error, ghost.body?.error)) wording.push(o.id);
      if (ghost.status !== 404) bad.push(`${o.id} id ไม่มีจริง: ${sum(ghost)}`);
    }
    const s1 = await snap();
    console.log(`  ℹ️  [APPGW-21.1] 404 แต่ข้อความต่างจาก id ที่ไม่มีจริง (${wording.length}): ${wording.join(", ")}`);
    chk("21.1", `op ที่ชี้ของบนบอร์ด (${onBoard.length}) × id จริงของบอร์ดส่วนตัว → 404 ทุกตัว ไม่มีชื่อ/id ของบอร์ดในคำตอบ`, onBoard.length > 80 && bad.length === 0, "404", bad.join(" ;; "));
    chk("21.2", `ไม่มีแถวเปลี่ยน (${TB2.length} ตาราง + audit)`, TB2.length > 20 && changed(s0, s1) === "", "ไม่เปลี่ยน", changed(s0, s1));

    // (ข) op ที่ไม่มี id บอร์ดใน path: รายการ/รายงานต้องไม่มีของบอร์ดลับ แม้ขอเจาะจง
    await cool();
    const month = new Date().toISOString().slice(0, 7);
    /** คำขอรายการ/รายงาน — z = ของบอร์ดที่ขอเจาะจง · name = คำค้น */
    const listsOf = (z: Record<string, string>, name: string): Record<string, string[]> => ({
      "ping": [""], "boards.list": [""], "boards.archivedList": [""], "templates.list": [""], "inbox.list": [""], "my-tasks": ["", `?userId=${uStaff}`], "watching.list": [""], "views.system.list": [""], "settings.notify.get": [""], "settings.integrations.get": [""], "settings.apiKeys.list": [""],
      "search": [`?q=${encodeURIComponent(name)}`, `?board=${encodeURIComponent(name)}`, `?label=${encodeURIComponent(`ป้าย ${name}`)}`, `?assignee=${uStaff}`], "overview": ["", `?board=${z.b}`, `?column=${z.todo}`, `?assignee=${uStaff}`], "calendar": [`?month=${month}`, `?month=${month}&board=${z.b}`],
      ...Object.fromEntries(["overdue", "workload", "throughput", "aging"].map((k) => [`reports.${k}`, ["", `?boardId=${z.b}`]])), "reports.export.csv": ["overdue", "workload", "throughput", "aging"].flatMap((k) => [`?kind=${k}`, `?kind=${k}&boardId=${z.b}`]),
    });
    const LISTS = listsOf(X, HID);
    /** คำตอบที่ไม่มีชื่อ/id ของบอร์ดโดยรูป (ค่าตั้ง · กล่องส่วนตัว · จำนวนต่อคน/ต่อช่วง) — ตัวเทียบใช้ไม่ได้ */
    const NO_BOARD_TEXT: string[] = [
      ...["ping", "templates.list", "views.system.list", "inbox.list", "settings.notify.get", "settings.apiKeys.list"],
      ...["workload", "throughput"].flatMap((k) => [`reports.${k}`, `reports.${k}?boardId={บอร์ดตัวเอง}`, `reports.export.csv?kind=${k}`, `reports.export.csv?kind=${k}&boardId={บอร์ดตัวเอง}`]),
    ];
    const OWN = listsOf(M, `เทียบ${rand}`);
    const bad2: string[] = [];
    /** คำขอที่ไม่เห็นของบอร์ดตัวเอง (ตัวเทียบ) */
    const blind: string[] = [];
    const mIds = Object.values(M);
    /** ตัด id ที่ผู้เรียกส่งเอง (สะท้อนกลับในตัวกรองได้) */
    const unecho = (text: string, q: string, z: Record<string, string>) => [z.b!, z.todo!, z.label!].filter((id) => q.includes(id)).reduce((t, id) => t.replaceAll(id, ""), text);
    let shots = 0;
    for (const o of ops.filter((x) => LISTS[x.id])) {
      for (const [i, q] of LISTS[o.id]!.entries()) {
        if (shots++ % 12 === 0) await cool();
        const r = await app("GET", "kanban", o.path + q, at(tStaff, "kanban"));
        // ขอเจาะจงบอร์ดลับ = ว่างหรือ 404
        const text = unecho(r.text, q, X);
        const hit = text.includes(HID) || xIds.some((id) => text.includes(id));
        if (hit || ![200, 404].includes(r.status) || (q === "" && r.status !== 200)) bad2.push(`${o.id}${q}: ${hit ? "รั่ว " : ""}${sum(r)}`);
        // ตัวเทียบ: คำขอรูปเดียวกันกับบอร์ดของตัวเองต้องเห็นของจริง
        const mq = OWN[o.id]![i]!;
        const own = mq === q ? r : await app("GET", "kanban", o.path + mq, at(tStaff, "kanban"));
        const ownText = unecho(own.text, mq, M);
        if (own.status !== 200 || !(ownText.includes(`เทียบ${rand}`) || mIds.some((id) => ownText.includes(id)))) blind.push(`${o.id}${mq.replace(M.b!, "{บอร์ดตัวเอง}")}`);
      }
    }
    chk("21.3", `op รายการ/รายงาน (${Object.keys(LISTS).length}) → ไม่มีชื่อ/id ของบอร์ดส่วนตัว (เคยถูกมอบหมาย+ติดตามไว้)`, bad2.length === 0, "ไม่เจอ", bad2.join(" ;; "));
    chk("21.3b", "ตัวเทียบของ 21.3: คำขอชุดเดียวกันเห็นของบอร์ดตัวเอง ยกเว้นรายชื่อที่คำตอบไม่มีชื่อ/id บอร์ดโดยรูป", isDeepStrictEqual([...blind].sort(), [...NO_BOARD_TEXT].sort()), NO_BOARD_TEXT.join(" · "), blind.join(" · "));

    // (ค) ชี้บอร์ดลับผ่านเนื้อคำขอ (path เป็นของบอร์ดตัวเอง หรือไม่มี id)
    await cool();
    const s2 = await snap();
    const CROSS: [string, string, string, Any][] = [
      ["cards.mirror", "POST", `/cards/${M.c1}/mirror`, { toBoardId: X.b }], ["cards.mirror", "POST", `/cards/${M.c1}/mirror`, { toBoardId: X.b, toColumnId: X.todo }], ["cards.move", "POST", `/cards/${M.c1}/move`, { toColumnId: X.todo }],
      ["columns.move-all", "POST", `/columns/${M.todo}/move-all`, { toColumnId: X.todo }], ["cards.create", "POST", `/boards/${M.b}/cards`, { columnId: X.todo, title: "ข้ามบอร์ด" }], ["cards.createFromTemplate", "POST", `/card-templates/${M.tpl}/cards`, { columnId: X.todo }],
      ["cards.bulk", "POST", `/boards/${M.b}/cards/bulk`, { cardIds: [X.c1], toColumnId: M.doing }], ["cards.bulk", "POST", `/boards/${M.b}/cards/bulk`, { cardIds: [M.c1], toColumnId: X.todo }], ["cards.bulkArchive", "POST", `/boards/${M.b}/cards/bulk-archive`, { cardIds: [X.c1], confirm: true, reason: "ข้ามบอร์ด" }],
      ["cards.labels.set", "PUT", `/cards/${M.c1}/labels`, { labelIds: [X.label] }], ["cards.cover", "PUT", `/cards/${M.c1}/cover`, { attachmentId: X.file }], ["cards.links.remove", "DELETE", `/cards/${M.c1}/links`, { linkRowId: X.link }], ["cards.fields.set", "PUT", `/cards/${M.c1}/fields/${X.field}`, { value: "x" }],
      ["automation.buttons.run", "POST", `/automation/buttons/${M.btn}/run`, { cardId: X.c1 }], ["inbox.move", "POST", `/inbox/${mine.id}/move`, { boardId: X.b, columnId: X.todo }], ["inbox.move", "POST", `/inbox/${mine.id}/move`, { boardId: M.b, columnId: X.todo }],
      ["settings.integrations.set", "PATCH", "/settings/integrations", { cardFromForm: { enabled: true, boardId: X.b, columnId: X.todo } }], ["settings.integrations.set", "PATCH", "/settings/integrations", { cardFromForm: { columnId: X.doing, boardId: X.b } }], ["undo", "POST", "/undo", { token: X.undo }],
    ];
    /** op ที่ปฏิเสธด้วยรหัสอื่น แต่ข้อความบอกว่าเป็นด่านข้ามบอร์ดจริง — ที่เหลือต้อง 403/404 (422 ผิดรูป = ล้ม) */
    const SAYS: Record<string, [number, RegExp]> = { "cards.move": [409, /ข้ามบอร์ด/], "columns.move-all": [422, /ข้ามบอร์ด/], "cards.labels.set": [422, /ไม่ได้อยู่ในบอร์ดเดียวกับ/], undo: [409, /เลิกทำไม่ได้แล้ว/] };
    const codes: string[] = [];
    const bad3: string[] = [];
    for (const [id, method, path, body] of CROSS) {
      const r = await app(method, "kanban", path, at(tStaff, "kanban", { body }));
      codes.push(`${id} ${r.status}`);
      if (![403, 404].includes(r.status) && !(SAYS[id]?.[0] === r.status && SAYS[id]![1].test(r.body?.error?.message_th ?? ""))) bad3.push(`${id} ${path}: ${sum(r)}`);
      else if (leaks(r) || code(r) === "scope_missing") bad3.push(`${id} ${path}: ${sum(r)}`);
    }
    const s3 = await snap();
    console.log(`  ℹ️  [APPGW-21.4] ${codes.join(" · ")}`);
    // undo ใช้โทเคนครั้งเดียว: ยอมให้แถวโทเคนถูกทำเครื่องหมายใช้แล้ว แต่ไม่ให้ตารางอื่นเปลี่ยน
    const moved = changed(s2, s3).split(",").filter((t) => t && t !== "KanbanUndoToken");
    chk("21.4", `ชี้ของบอร์ดส่วนตัวผ่านเนื้อคำขอ (${CROSS.length} ทาง · ${new Set(CROSS.map((x) => x[0])).size} op) → ปฏิเสธด้วยด่านจริง (403/404 หรือข้อความข้ามบอร์ด) ไม่ใช่ผิดรูป · ไม่รั่ว ไม่มีแถวเปลี่ยน`, bad3.length === 0 && moved.length === 0, "4xx", `${bad3.join(" ;; ")} เปลี่ยน=${moved}`);

    // (ง) ที่เหลือไม่มีทางชี้บอร์ดใด — รายชื่อตายตัว: op ใหม่ที่ไม่เข้ากลุ่มไหน = ล้ม
    const NO_BOARD = ["boards.create", "inbox.dismiss", "inbox.quickAdd", "inbox.reopen", "settings.apiKeys.create", "settings.apiKeys.revoke", "settings.notify.set", "units.list", "views.system.create"];
    const seen = new Set([...onBoard.map((o) => o.id), ...Object.keys(LISTS), ...CROSS.map((x) => x[0])]);
    const rest0 = ops.map((o) => o.id).filter((id) => !seen.has(id)).sort();
    console.log(`  ℹ️  [APPGW-21] ${ops.length} op: path ชี้บอร์ด ${onBoard.length} · รายการ/รายงาน ${Object.keys(LISTS).length} · ชี้ผ่านเนื้อ (ไม่ซ้ำกลุ่มแรก) ${[...new Set(CROSS.map((x) => x[0]))].filter((id) => !onBoard.some((o) => o.id === id)).length} · ไม่ชี้บอร์ด ${rest0.length}`);
    chk("21.5", `ทุก op ที่เปิด (${ops.length}) ถูกจัดกลุ่มและยิงแล้ว · ที่ชี้บอร์ดไม่ได้ ${NO_BOARD.length} ตัวตรงรายชื่อ`, isDeepStrictEqual(rest0, NO_BOARD), NO_BOARD.join(","), rest0);

    // ตัวเทียบ: คำขอรูปเดียวกันบนบอร์ดที่เป็นผู้ดูแล ต้องไม่ใช่ 404/403/422 (พิสูจน์ว่า 404 ข้างบนมาจากการมองไม่เห็น ไม่ใช่ยิงผิดรูป)
    const ctl: string[] = [];
    const LAST = ["comments.delete", "attachments.delete", "checklist-items.delete", "checklists.delete", "templates.cards.delete", "fields.delete", "views.delete", "automation.rules.delete", "cards.bulkArchive", "cards.archive", "cards.restore", "cards.moveToBoard", "labels.delete", "columns.archive", "columns.restore", "boards.archive", "boards.restore"];
    const FIRST = ["fields.reorder", "templates.cards.reorder", "views.reorder"]; // ต้องส่งครบทุกตัวของบอร์ด ⇒ ก่อน op ที่สร้างเพิ่ม
    const pick = (ids: string[]) => ids.map((id) => onBoard.find((o) => o.id === id)!).filter(Boolean);
    const order = [...pick(FIRST), ...onBoard.filter((o) => !LAST.includes(o.id) && !FIRST.includes(o.id)), ...pick(LAST)];
    for (const [i, o] of order.entries()) {
      if (i % 20 === 0) await cool();
      const r = await fireAt(o, o.id === "columns.restore" ? M.arch! : o.id === "columns.archive" ? M.spare! : o.id === "cards.moveToBoard" ? M.c2! : idOf(o.path, M)!, M);
      if (r.status !== 200) ctl.push(`${o.id}: ${sum(r)}`);
    }
    chk("21.6", `ตัวเทียบ: คำขอชุดเดียวกัน (${order.length}) โดยคนเดียวกันบนบอร์ดที่เป็นผู้ดูแล → 200`, ctl.length === 0, "200", ctl.join(" ;; "));
    await setStaff({});
    await cool();
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, "จบ", e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-app-gateway")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  // งานปลุกคิวหลังเขียนของ CRM รันแบบไม่รอ — ให้เวลาจบก่อนลบ
  await new Promise((r) => setTimeout(r, 3000));
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  for (const k of [...KEY_IDS, ...USERS, ...IPS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (ids.length > 0) {
    const inList = ids.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select table_name from information_schema.columns where table_schema='public' and column_name='tenantId'`).catch(() => [])) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));
    /** ตารางที่ยังมีแถวของร้านทดสอบ (คำสั่งเดียวทั้งฐาน) */
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      // สมุดรายวัน/audit ของบัญชีลบได้เฉพาะ "การลบร้าน" (trigger ledger_guard) ⇒ ใช้ทางเดียวกับการลบร้านของระบบ เจาะจงร้านทดสอบทีละร้าน
      for (const id of ids) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us, ss] = [await P.tenant.count({ where: { id: { in: ids } } }), await P.user.count({ where: { id: { in: USERS } } }), await P.session.count({ where: { userId: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดครบ (ร้าน · คน · session · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0 && ss === 0, "0", `${left.join(" ")} tenants=${tn} users=${us} sessions=${ss}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC App Gateway (B1) =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
