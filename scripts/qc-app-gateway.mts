// QC — ใบ B1: ทางเข้าทะเบียนกลางสำหรับแอป Lekha `/api/mobile/v1/<module>/<path…>` (APPGW-1…14)
// เกณฑ์: ledger/native-plan/base/B1-WORKORDER.md หัวข้อ "ข้อสอบ" · เขียนก่อนสร้างประตู (ยังไม่มี route = ล้มทุกข้อ ไม่ข้าม)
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

  const PHONE = `08${String(10_000_000 + (parseInt(rand, 16) % 89_999_999))}`;
  const SENS = `แพ้ยา${rand}`;
  const sec = must(await api("POST", "member", "/fields/sections", { bearer: KEY.member.raw, body: { key: "health", label: "สุขภาพ", sensitive: true } }), "section");
  const secId = (sec.id ?? sec.section?.id) as string;
  must(await api("POST", "member", "/fields", { bearer: KEY.member.raw, body: { sectionId: secId, key: "allergy", label: "แพ้อะไร", type: "TEXT", sensitive: true } }), "field");
  const memA = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { firstName: "สมใจ", phone: PHONE, homeUnitId: UA } }), "member A").customerId as string;
  const memFar = must(await api("POST", "member", "/members", { bearer: KEY.member.raw, body: { firstName: `ไกล${rand}`, phone: `09${PHONE.slice(2)}`, homeUnitId: UB } }), "member far").customerId as string;
  must(await api("PATCH", "member", `/members/${memA}`, { bearer: KEY.member.raw, body: { fields: { allergy: SENS } } }), "sensitive value");
  const memB = must(await api("POST", "member", "/members", { bearer: KEYB.member.raw, body: { firstName: SECRET, phone: `06${PHONE.slice(2)}` } }), "member B").customerId as string;
  const conA = must(await api("POST", "crm", "/contacts", { bearer: KEY.crm.raw, body: { firstName: `ผู้ติดต่อ ${rand}`, phone: `0811${PHONE.slice(4)}` } }), "contact A").contactId as string;
  const conB = must(await api("POST", "crm", "/contacts", { bearer: KEYB.crm.raw, body: { firstName: SECRET } }), "contact B").contactId as string;
  const accA = must(await api("POST", "account", "/contacts", { bearer: KEY.account.raw, body: { kind: "BOTH", name: `คู่ค้า ${rand}` } }), "acc contact A").id as string;
  const accB = must(await api("POST", "account", "/contacts", { bearer: KEYB.account.raw, body: { kind: "BOTH", name: SECRET } }), "acc contact B").id as string;
  const mkDoc = async (type: string) => must(await api("POST", "account", "/documents", { bearer: KEY.account.raw, body: { type, contactId: accA, lines: [{ description: "ทดสอบ", qty: 1, unitPriceSatang: 10_000 }] } }), `doc ${type}`).id as string;
  const docSale = await mkDoc("QUOTATION");
  const docExp = await mkDoc("EXPENSE");

  /** op อ่านตัวแทนโมดูลละ 1 + path ของแถวร้านอื่น */
  const READ: Record<Mod, string> = { kanban: "/boards", member: "/members", crm: "/contacts", account: "/contacts" };
  const FOREIGN: Record<Mod, string> = { kanban: `/boards/${boardB.id}`, member: `/members/${memB}`, crm: `/contacts/${conB}`, account: `/contacts/${accB}` };
  const WRITE: Record<Mod, { method: string; path: string; body: Any }> = {
    kanban: { method: "POST", path: `/boards/${boardOpen.id}/cards`, body: { columnId: colOpen, title: `เขียนจากแอป ${rand}` } },
    member: { method: "POST", path: "/members", body: { firstName: `เขียนจากแอป ${rand}`, phone: `0655${PHONE.slice(4)}`, homeUnitId: UA } },
    crm: { method: "POST", path: "/contacts", body: { firstName: `เขียนจากแอป ${rand}` } },
    account: { method: "POST", path: "/contacts", body: { kind: "CUSTOMER", name: `เขียนจากแอป ${rand}` } },
  };
  const both = { in: [T, TB, TS] };
  /** จำนวนแถวที่การเขียนใด ๆ ของชุดนี้จะขยับ (รวมแถวกันซ้ำ + audit) — ใช้พิสูจน์ "ไม่มีแถวถูกเขียน" */
  const rows = async () => {
    const [a, b, c, d, e, f, g, h] = await Promise.all([
      P.kanbanCard.count({ where: { board: { tenantId: both } } }),
      P.kanbanBoard.count({ where: { tenantId: both } }),
      P.customer.count({ where: { tenantId: both } }),
      P.crmContact.count({ where: { tenantId: both } }),
      P.accountContact.count({ where: { tenantId: both } }),
      P.accountDocument.count({ where: { tenantId: both } }),
      P.apiIdempotency.count({ where: { tenantId: both } }),
      P.auditLog.count({ where: { tenantId: both, NOT: { action: { contains: "sensitive" } } } }),
    ]);
    return [a, b, c, d, e, f, g, h].join("/");
  };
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
    const mg = await app("GET", "member", "/api-keys", at(tMgr, "member"));
    const mgOk = await app("GET", "member", READ.member, at(tMgr, "member"));
    chk("5.3", "MANAGER: อ่านสมาชิกได้ แต่ member.api.manage ที่ไม่ได้มอบ = 403", mgOk.status === 200 && denied(mg, 403, "scope_missing"), "200/403", `${mgOk.status} / ${sum(mg)}`);
    // ปุ่มเว็บของคีย์ API ต้องมีสิทธิ์แพลตฟอร์ม api.key.* อีกชั้น — แอปต้องไม่หลวมกว่า
    await setStaff(perms("member.api.manage"));
    const kBefore = await P.apiKey.count({ where: { tenantId: T } });
    const mk = await app("POST", "member", "/api-keys", at(tStaff, "member", { body: { name: "x", bundle: "member-admin" } }));
    const kAfter = await P.apiKey.count({ where: { tenantId: T } });
    chk("5.4", "ออกคีย์ API ต้องมี api.key.create ด้วย (เท่าปุ่มเว็บ) — มีแต่ member.api.manage = 403 ไม่มีคีย์ใหม่", denied(mk, 403) && kBefore === kAfter, "403", `${sum(mk)} keys ${kBefore}→${kAfter}`);
    await setStaff({});
  }

  // ═══ APPGW-6 ข้ามร้าน ═══
  {
    const before = await rows();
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
      ["member", "PATCH", `/members/${memB}`, { tags: ["x"] }],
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
    const a = before.split("/").slice(0, 6).join("/");
    const b = (await rows()).split("/").slice(0, 6).join("/");
    chk("6.3", "ไม่มีแถวธุรกิจใหม่จากคำขอที่ถูกปฏิเสธ", a === b, a, b);
  }

  // ═══ APPGW-7 ผลเท่ากับ REST ═══
  {
    const paths: [Mod, string][] = [
      ["kanban", "/boards"], ["kanban", `/boards/${boardPriv.id}`], ["kanban", `/cards/${cardPriv}`],
      ["member", "/members"], ["member", `/members/${memFar}`], ["member", "/fields/layout"],
      ["crm", "/contacts"], ["crm", `/contacts/${conA}`],
      ["account", "/contacts"], ["account", `/contacts/${accA}`], ["account", `/documents/${docSale}`], ["account", `/documents/${docExp}`],
    ];
    const bad: string[] = [];
    for (const [m, p] of paths) {
      const r = await api("GET", m, p, { bearer: KEY[m].raw });
      const a = await app("GET", m, p, at(tOwner, m));
      const same = r.status === 200 && a.status === 200 && isDeepStrictEqual(r.body?.data, a.body?.data) && isDeepStrictEqual(r.body?.page, a.body?.page);
      if (!same) {
        const diff = Object.keys({ ...(r.body?.data ?? {}), ...(a.body?.data ?? {}) }).filter((k) => !isDeepStrictEqual(r.body?.data?.[k], a.body?.data?.[k]));
        bad.push(`${m} ${p}: v1=${r.status} app=${a.status} ต่างที่ [${diff.join(",")}] ${diff.slice(0, 2).map((k) => `${cut(r.body?.data?.[k], 90)} ≠ ${cut(a.body?.data?.[k], 90)}`).join(" | ")}`);
      }
    }
    chk("7.1", `data (และ page) เท่ากันทุกตัวอักษร: คีย์เต็ม /api/v1 = OWNER ประตูแอป (${paths.length} op · 4 โมดูล)`, bad.length === 0, "เท่ากัน", bad.join(" ;; "));
    const h = await app("GET", "kanban", "/boards", at(tOwner, "kanban"));
    chk("7.2", "หัวคำตอบครบ (X-Request-Id ตรง body · X-RateLimit-Limit/Remaining)", h.headers.get("x-request-id") === h.body?.requestId && !!h.headers.get("x-ratelimit-limit") && !!h.headers.get("x-ratelimit-remaining"), "ครบ", [...h.headers.entries()].join(","), "MAJOR");
    const na = await app("PUT", "kanban", "/boards", at(tOwner, "kanban", { body: {} }));
    chk("7.3", "method ไม่รองรับ → 405 + Allow เหมือน REST", na.status === 405 && /GET/.test(na.headers.get("allow") ?? ""), "405", sum(na), "MAJOR");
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
    const m1 = await app("POST", "member", "/members", at(tOwner, "member", { body: { firstName: `หนึ่ง${rand}`, phone: `0621${PHONE.slice(4)}`, homeUnitId: UA }, idem: km }));
    const m2 = await app("POST", "member", "/members", at(tStaff, "member", { body: { firstName: `สอง${rand}`, phone: `0622${PHONE.slice(4)}`, homeUnitId: UA }, idem: km }));
    const m3 = await app("POST", "member", "/members", at(tOwner, "member", { body: { firstName: "กรอกไม่ครบ" }, idem: km }));
    chk("8.7", "สมัครสมาชิก: คีย์เดียวกันคนละคน = สมาชิกคนละคน · โหมด `key` คนเดิมเนื้อต่าง = คำตอบเดิม", m1.status === 200 && m2.status === 200 && !!m1.body?.data?.customerId && m1.body.data.customerId !== m2.body?.data?.customerId && m3.headers.get("idempotent-replayed") === "true" && m3.body?.data?.customerId === m1.body.data.customerId, "ต่างคน/replay", `${sum(m1)} | ${sum(m2)} | ${sum(m3)}`);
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
    const before = (await rows()).split("/").slice(0, 6).join("/");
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
    const mr = [await app("GET", "member", `/members/${memFar}`, at(tStaff, "member")), await app("PATCH", "member", `/members/${memFar}`, at(tStaff, "member", { body: { tags: ["แอบแก้"] } }))];
    const ml = await app("GET", "member", "/members", at(tStaff, "member"));
    const mids = (ml.body?.data?.items ?? []).map((x: Any) => x.id ?? x.customerId) as string[];
    chk("12.3", "สมาชิก: พนักงานสาขา A อ่าน/แก้สมาชิกสาขา B → 404 · รายชื่อไม่มีคนนั้น", mr.every((r) => denied(r, 404)) && ml.status === 200 && mids.includes(memA) && !mids.includes(memFar), "404", `${mr.map(sum).join(" | ")} ids=${mids.length} A=${mids.includes(memA)} far=${mids.includes(memFar)}`);
    const cr = [await app("GET", "crm", `/contacts/${conA}`, at(tStaff, "crm")), await app("PATCH", "crm", `/contacts/${conA}`, at(tStaff, "crm", { body: { firstName: "แอบแก้" } }))];
    const cl = await app("GET", "crm", "/contacts", at(tStaff, "crm"));
    const ca = await P.crmContact.findUnique({ where: { id: conA } });
    chk("12.4", "CRM: STAFF ไม่มีทีม อ่าน/แก้ผู้ติดต่อของคนอื่น → 404 · รายการไม่มีแถวนั้น", cr.every((r) => denied(r, 404)) && cl.status === 200 && !cl.text.includes(conA) && ca.firstName !== "แอบแก้", "404", `${cr.map(sum).join(" | ")} list=${cl.status} has=${cl.text.includes(conA)}`);
    const ar = [await app("GET", "account", `/documents/${docExp}`, at(tStaff, "account")), await app("GET", "account", `/documents/${docSale}`, at(tStaff, "account"))];
    const al = await app("GET", "account", "/documents", at(tStaff, "account"));
    chk("12.5", "บัญชี: มีสิทธิ์ดูฝั่งขายอย่างเดียว → เอกสารรายจ่าย 404 · รายการไม่มีใบนั้น · ใบเสนอราคา 200", denied(ar[0]!, 404) && ar[1]!.status === 200 && al.status === 200 && !al.text.includes(docExp) && al.text.includes(docSale), "404/200", `${ar.map((r) => cut(sum(r), 90)).join(" | ")} list=${al.status}`);
    // ส่งออกทั้งชุด: REST จำกัดคีย์ผู้ดูแล — คนที่มีแค่ crm.record.read ต้องไม่ได้ทางลัด
    await setStaff(perms("crm.record.read"));
    const objs = await app("GET", "crm", "/objects", at(tOwner, "crm"));
    const ex = await app("POST", "crm", "/objects/anything/records/export", at(tStaff, "crm", { body: { confirm: true, reason: "ขอส่งออกข้อมูล" } }));
    chk("12.6", "CRM: ส่งออกรายการทั้งชุดด้วยสิทธิ์อ่านอย่างเดียว → 403 (REST รับเฉพาะคีย์ผู้ดูแล · เว็บไม่มีปุ่มนี้)", objs.status === 200 && denied(ex, 403), "403", sum(ex));
    const after = (await rows()).split("/").slice(0, 6).join("/");
    chk("12.7", "ไม่มีแถวธุรกิจใหม่จากคำขอที่ถูกปฏิเสธ", before === after, before, after);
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
    const same = isDeepStrictEqual(r1.body?.data, a1.body?.data);
    chk("13.3", "โปรไฟล์ทั้งใบของ STAFF = คีย์สิทธิ์เดียวกันทุกตัวอักษร", same, "เท่ากัน", Object.keys(a1.body?.data ?? {}).filter((k) => !isDeepStrictEqual(r1.body?.data?.[k], a1.body?.data?.[k])).join(","), "MAJOR");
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

  // ═══ ข้อเท็จจริงนอกเขตไฟล์ของใบนี้ (พิมพ์ให้ผู้คุมเห็น ไม่นับคะแนน) ═══
  {
    const r = await app("POST", "account", "/documents", at(tOwner, "account", { body: { type: "QUOTATION", contactId: accA, lines: [{ description: "จากแอป", qty: 1, unitPriceSatang: 100 }] } }));
    const d = r.body?.data?.id ? await P.accountDocument.findUnique({ where: { id: r.body.data.id }, select: { source: true, createdById: true } }) : null;
    console.log(`  ℹ️  [APPGW-INFO] เอกสารบัญชีที่คนสร้างในแอป: status=${r.status} source=${d?.source} createdById=${d?.createdById === uOwner ? "คนที่ล็อกอิน" : d?.createdById}`);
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
    for (let pass = 0; pass < 4; pass++) for (const t of tables) await del(() => P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" IN (${inList})`));
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const left: string[] = [];
    for (const t of tables) {
      const r = (await P.$queryRawUnsafe(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" IN (${inList})`).catch(() => [{ n: 0 }])) as Any[];
      if (Number(r?.[0]?.n ?? 0) > 0) left.push(`${t}=${r[0].n}`);
    }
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
