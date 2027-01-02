// QC — CRM ใบ ง-E3+E4 · คำสั่งขอลบ/ยกเลิก/รายการรอลบ (ทะเบียน → ประตูแอป · REST · ข้อเสนอของ AI/MCP) + ปุ่มเว็บรอ 7 วัน + มติ ก-2 (ค่าอ่อนไหวของสมาชิก)
// เกณฑ์: ledger/native-plan/crm/briefs/D-erase-wait-design.md ข้อ 6–7 · D-E1E2-review.md · D-E3E4-notes.md
//   C7.3-S1 ขอลบ · S2 ยกเลิก · S3 รายการ + สถานะในจอลูกค้า · S4 AI/MCP · S5 ก-2 · S6 ปุ่มเว็บ · S7 ข้อต่ำของผู้ตรวจ
//
// ผู้เรียก (route จริง): `app` = /api/mobile/v1/crm ด้วย session แอป · `rest` = คีย์ API ที่ /api/v1/crm · ผู้ช่วย = `runTool` → `executeProposal`
// 🔴 เครื่องมือ AI ของสามคำสั่งนี้ยังไม่ผูกกับ op (รอไฟล์ของห้องฐาน) ⇒ ชุดนี้ผูกให้เองในโพรเซสก่อนโหลด `lib/ai/*` (พิมพ์บอกไว้) — พิสูจน์ทางข้อเสนอด้วยตัวจริงที่จะผูก
// เวลา = `deps.__testClock` แบบเดียวกับ d1 · ตัวรันทุกครั้งจำกัด `tenantIds` · ทุกอย่างอยู่ในร้านชั่วคราว (slug `qc-ncrmd2-<rand>-*`) ที่สร้างเองและลบเมื่อจบ
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-crm-native-d2
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
delete process.env.OPS_ALERT_EMAIL; // S7.1 ตั้งเองเฉพาะช่วงของมัน
if ((process.env.SESSION_SECRET ?? "").length < 32) process.env.SESSION_SECRET = `qc-ncrmd2-${"s".repeat(40)}`;
// ห้ามมีจดหมายออกจริง: กุญแจปลอม + ดักทางออกไปผู้ให้บริการ · `hang` = ผู้ให้บริการรับสายแต่ไม่ตอบ (S7.1)
process.env.RESEND_API_KEY = "re_qc_fake";
const mailed: string[] = [];
const wiped: string[] = []; // ที่อยู่ของวัตถุที่ถูกสั่งลบผ่านทางจริงของที่เก็บ (งานปลุกคิวอาจเดินตัวรับก่อนข้อสอบ)
let hang = false;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (u: Any, init?: Any) => {
  if (/bunny(cdn\.com|\.net)/i.test(String(u?.url ?? u))) { if (init?.method === "DELETE") wiped.push(String(u?.url ?? u)); return new Response("{}", { status: 200 }); } // งานปลุกคิวลบไฟล์ของสมาชิกเอง — ห้ามแตะที่เก็บจริง
  if (!/resend\.com/i.test(String(u?.url ?? u))) return realFetch(u, init);
  mailed.push(String(init?.body ?? ""));
  if (hang) return new Promise<Response>(() => undefined);
  return new Response(JSON.stringify({ id: `qc-${mailed.length}` }), { status: 200, headers: { "Content-Type": "application/json" } });
}) as typeof fetch;
import { createHash, randomBytes } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const js = (v: unknown): string => JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v);
const cut = (v: unknown, n = 1300) => (typeof v === "string" ? v : js(v)).slice(0, n);
const chk = (id: string, n: string, ok: unknown, act: unknown = "", s: Sev = "CRITICAL") => { cks.push({ id, ok: !!ok, sev: s }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`); };
const same = (a: unknown, b: unknown) => isDeepStrictEqual(a, b);
const J = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const rand = randomBytes(4).toString("hex");
const TAG = `qc-ncrmd2-${rand}`;
const TENANTS: string[] = [], USERS: string[] = [], KEY_IDS: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DAY = 86_400_000;
type Res = { status: number; data: Any; code?: string; msg?: string; text: string };
const call = async (fn: () => Promise<unknown>): Promise<{ ok: boolean; v: Any; code?: string; status?: number; msg?: string }> => { try { return { ok: true, v: await fn() }; } catch (e) { const x = e as Any; return { ok: false, v: null, code: x?.code ?? x?.name, status: x?.status, msg: String(x?.message_th ?? x?.message ?? e).slice(0, 300) }; } };
const part = async (name: string, f: () => Promise<void>) => {
  try { await f(); } catch (e) { chk(`CRASH-${name}`, `ตอน ${name} จบโดยไม่ล้มกลางทาง`, false, e instanceof Error ? `${e.name}: …${e.message.slice(-600)} ${e.stack?.split("\n").filter((l) => l.includes("qc-crm-native-d2")).slice(0, 3).join(" ")}` : String(e)); }
  // ตอนที่จบแล้วต้องไม่ทิ้งคำขอไว้ให้ตัวรันของตอนถัดไปหยิบ
  if (TENANTS.length) await P.crmImportJob.updateMany({ where: { tenantId: { in: TENANTS }, kind: "CONTACT_ERASE", status: { in: ["QUEUED", "RUNNING", "FAILED"] } }, data: { status: "CANCELLED", leaseUntil: null } });
};

// ── ขอบเขตคำขอของ Next (เทคนิคเดียวกับ c1.11) — server action อ่าน session ด้วย cookies() ──
(globalThis as Any).AsyncLocalStorage ??= AsyncLocalStorage;
const nextWork = (await import("next/dist/server/app-render/work-async-storage.external.js" as string)) as Any;
const nextWorkUnit = (await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string)) as Any;
const nextCookies = (await import("next/dist/server/web/spec-extension/cookies.js" as string)) as Any;
async function inAction<T>(cookie: string, pathname: string, fn: () => Promise<T>): Promise<T> {
  const req = new Request(`http://qc.local${pathname}`, { headers: { cookie, "user-agent": TAG } });
  const jar = new nextCookies.RequestCookies(req.headers);
  const work = { route: pathname, page: `${pathname}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const unit = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname, search: "" } };
  return nextWork.workAsyncStorage.run(work, () => nextWorkUnit.workUnitAsyncStorage.run(unit, fn));
}

try {
  // ═══ ทะเบียน + ผูกเครื่องมือ (ก่อนโหลด lib/ai) ═══
  const { CRM_OPS } = (await import("@/lib/modules/crm/api/registry" as string)) as { CRM_OPS: Any[] };
  const { ERASE_TOOLS } = (await import("@/lib/modules/crm/api/ops/contact-privacy" as string)) as { ERASE_TOOLS: Record<string, Any> };
  const op = (id: string) => CRM_OPS.find((o) => o.id === id) as Any;
  const [REQ, CAN, LIST] = ["contacts.privacy.eraseRequest", "contacts.privacy.eraseCancel", "contacts.privacy.eraseList"] as const;
  const bound = [REQ, CAN, LIST].filter((id) => op(id)?.tool);
  for (const id of [REQ, CAN, LIST]) if (op(id) && !op(id).tool) op(id).tool = ERASE_TOOLS[id];
  console.log(`[เครื่องมือ] ผูกในโค้ดแล้ว ${bound.length}/3${bound.length < 3 ? " — ที่เหลือชุดนี้ผูกให้เอง (รอไฟล์ของห้องฐาน: skills.ts · kind-tables.ts)" : ""}`);

  const { createSystem } = (await import("@/lib/modules/system/service" as string)) as Any;
  const { issueMobileToken } = (await import("@/lib/mobile/auth" as string)) as Any;
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const v1 = (await import("@/app/api/v1/crm/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const mcpRoute = (await import("@/app/api/v1/mcp/route" as string)) as Any;
  const shared = (await import("@/lib/modules/crm/privacy-shared" as string)) as Any;
  const CRM = (await import("@/lib/modules/crm" as string)) as Any;
  const { tierOf } = (await import("@/lib/api/risk" as string)) as Any;
  const { DESTRUCTIVE_KINDS } = (await import("@/lib/ai/kind-tables" as string)) as Any;
  const { SKILLS } = (await import("@/lib/ai/skills" as string)) as { SKILLS: Any[] };
  for (const id of [REQ, CAN, LIST]) { const name = op(id).tool.name as string; if (!SKILLS.some((x) => x.tools.includes(name))) SKILLS.find((x) => x.id === "crm_records")!.tools.push(name); } // บ้านของเครื่องมือ = ที่แพตช์ใส่ให้
  const aiTools = (await import("@/lib/ai/tools" as string)) as Any;
  const props = (await import("@/lib/ai/proposals" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const { newConversationId } = (await import("@/lib/ai/conversation-owner" as string)) as Any;
  const member = (await import("@/lib/modules/member" as string)) as Any;
  const webActions = (await import("@/lib/modules/crm/privacy-actions" as string)) as Any;
  const { eraseWait: W, privacy: PRIV, companies, portal } = CRM;

  // ═══ ร้าน · ระบบ · คน ═══
  const mkTenant = async (s: string) => { const t = await P.tenant.create({ data: { name: `ง3ทดสอบ ${s} ${rand}`, slug: `${TAG}-${s}` } }); TENANTS.push(t.id); return t.id as string; };
  const mkSys = async (t: string, crm: Any) => { const id = (await createSystem(t, "CRM", `งานขาย ${rand}`)).id as string; await P.appSystem.update({ where: { id }, data: { settings: { crm } } }); return id; };
  const T = await mkTenant("a"), TB = await mkTenant("b");
  const SYS = await mkSys(T, { uiVersion: 2, bridgesEnabled: false, portal: { enabled: true, loginMethods: ["EMAIL_OTP"], showDeals: false, allowIssue: false, issueBoardId: null } });
  const SYS2 = await mkSys(T, { uiVersion: 2, bridgesEnabled: false }), SYSB = await mkSys(TB, { uiVersion: 2, bridgesEnabled: false });
  const MEM = (await createSystem(T, "MEMBER", `สมาชิก ${rand}`)).id as string;
  type Person = { id: string; role: string; permissions: Any; tok: string; cookie: string; name: string };
  const who = {} as Record<string, Person>;
  const mkUser = async (k: string, t: string, role: string, permissions: Any, name = `คน${k} ${rand}`) => {
    const u = await P.user.create({ data: { email: `${TAG}-${k}@qc.invalid`, name } }); USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: t, role, permissions, unitAccess: ["*"], acceptedAt: new Date() } });
    const raw = randomBytes(32).toString("hex"); await P.session.create({ data: { userId: u.id, tokenHash: createHash("sha256").update(raw).digest("hex"), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), userAgent: TAG } });
    who[k] = { id: u.id, role, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token, cookie: `shark_session=${raw}; __Host-shark_session=${raw}; shark_tenant=${t}`, name };
  };
  const DEL = { "crm.contact.read": true, "crm.contact.delete": true };
  await mkUser("owner", T, "OWNER", {}); await mkUser("mgr", T, "MANAGER", {}); // ผู้จัดการโดยปริยาย: ลบผู้ติดต่อได้ ลบสมาชิกไม่ได้
  await mkUser("sale", T, "STAFF", { "crm.contact.read": true }); await mkUser("del", T, "STAFF", DEL); await mkUser("mail", T, "OWNER", {}, `${TAG}-boss@qc.invalid`);
  await mkUser("port", T, "STAFF", { ...DEL, "crm.company.read": true, "crm.portal.manage": true }); await mkUser("ownerb", TB, "OWNER", {});
  const act = (k: string) => ({ userId: who[k]!.id, role: who[k]!.role, unitAccess: ["*"], permissions: who[k]!.permissions });
  const cx = (k = "owner", systemId = SYS, tenantId = T) => ({ tenantId, systemId, actorUserId: who[k]!.id });
  const key = await ak.createApiKey({ tenantId: T }, `${TAG} admin`, { scopes: expandBundles(["crm.admin"]), systemId: SYS, createdById: who.owner!.id }); KEY_IDS.push(key.id);
  await P.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });

  let n = 0;
  const mk = async (x: Any = {}) => {
    n += 1; const name = `ลูกค้าเลขที่${n} ${rand}`, phone = `08${String(10_000_000 + ((parseInt(rand, 16) + n * 7919) % 89_999_999))}`, email = `e${n}-${rand}@qc.invalid`;
    const partyId = x.partyId ?? (await P.party.create({ data: { tenantId: x.tenantId ?? T, name, kind: "PERSON", phone, email } })).id;
    return (await P.crmContact.create({ data: { tenantId: T, systemId: SYS, name, firstName: name, phone, email, ownerUserId: who.sale!.id, lastActivityAt: new Date(), ...x, partyId } })) as Any;
  };
  const WHY = `ลูกค้าขอลบทางโทรศัพท์ ${TAG}`;
  const D = { confirm: true, reason: WHY };
  const jobsOf = (contactId: string) => P.crmImportJob.findMany({ where: { kind: "CONTACT_ERASE", options: { path: ["contactId"], equals: contactId } }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
  const openOf = async (contactId: string) => (await jobsOf(contactId)).filter((j) => ["QUEUED", "RUNNING", "FAILED"].includes(j.status));
  const contactOf = (id: string) => P.crmContact.findUnique({ where: { id } }) as Promise<Any>;
  const erasedRows = (id: string) => P.auditLog.count({ where: { action: "crm.contact.erase", targetId: id } }) as Promise<number>;
  const intact = async (c: Any) => { const r = await contactOf(c.id); return r.name === c.name && r.phone === c.phone && r.email === c.email && r.archivedAt === null && (await erasedRows(c.id)) === 0; };
  const gone = async (c: Any) => (await contactOf(c.id)).name === shared.CRM_ERASED_NAME && (await erasedRows(c.id)) === 1;
  const deleted: string[] = [];
  const deps = { del: async (p: string) => { deleted.push(p); } };
  const run = (at: Date, x: Any = {}) => W.runDueErasures({ tenantIds: [T], deps: { ...deps, __testClock: at }, ...x }) as Promise<Any>;
  /** ขอผ่านบริการด้วยนาฬิกาของข้อสอบ (ตั้งฉาก "ขอไว้นานแล้ว") */
  const askAt = (k: string, contactId: string, at: Date) => W.requestContactErase(cx(k), act(k), { contactId, confirm: true, reason: WHY, via: "QC" }, { __testClock: at }) as Promise<Any>;
  /** วันของคำขอที่เกิดจากเวลาจริงช่วง [a,b] — ข้ามเที่ยงคืนระหว่างข้อสอบได้ */
  const duesOf = (a: number, b: number) => [a, b].map((t) => shared.eraseDueAt(new Date(t)).toISOString()) as string[];

  let seq = 0;
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const shape = async (r: Response): Promise<Res> => { const text = await r.text(); const b = J(text); return { status: r.status, data: b?.data, code: b?.error?.code, msg: b?.error?.message_th, text }; };
  const init = (method: string, headers: Record<string, string>, body?: unknown, idem?: string) => ({ method, headers: { ...headers, ...(method === "GET" ? {} : { "content-type": "application/json", "idempotency-key": idem ?? `${TAG}-${++seq}` }) }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) });
  const cool = () => P.chatRateBucket.deleteMany({ where: { OR: [...USERS, ...KEY_IDS].map((x) => ({ key: { contains: x } })) } });
  const app = async (k: string, method: string, path: string, body?: unknown, o: { idem?: string; sys?: string; tenant?: string } = {}) => { if (seq % 20 === 19) await cool(); return shape(await gw[method](new Request(`http://x/api/mobile/v1/crm${path}`, init(method, { authorization: `Bearer ${who[k]!.tok}`, "x-tenant-id": o.tenant ?? T, "x-shark-system": o.sys ?? SYS }, body, o.idem)), { params: Promise.resolve({ module: "crm", path: segs(path) }) })); };
  const rest = async (method: string, path: string, body?: unknown) => shape(await v1[method](new Request(`http://x/api/v1/crm${path}`, init(method, { authorization: `Bearer ${key.rawKey}` }, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const why = (r: Res) => ({ s: r.status, c: r.code, m: r.msg });
  const ER = (id: string) => `/contacts/${id}/privacy/erase-request`, EC = (id: string) => `/contacts/${id}/privacy/erase-cancel`, EL = "/contacts/privacy/erase-requests";
  const NO = { reason: "ลูกค้าเปลี่ยนใจไม่ลบแล้ว" };

  // ════════════════════════════ S1 ขอลบ ════════════════════════════
  const DTO = ["already", "canCancel", "cancelUntil", "contactId", "eraseAfter", "eraseOn", "memberEraseNeedsApproval", "memberLinked", "memberWillErase", "overdue", "requestId", "requestedAt", "requestedById", "requestedByName", "state"];
  await part("S1", async () => {
    chk("C7.3-S1.0", "ชั้นความเสี่ยง: ขอ/ยกเลิก = 4 · รายการ = 1 · ขอลบเป็น danger (ต้อง confirm + เหตุผล) · ขอลบยืนยันสองชั้น", tierOf(op(REQ)) === 4 && tierOf(op(CAN)) === 4 && tierOf(op(LIST)) === 1 && op(REQ).kind === "danger" && DESTRUCTIVE_KINDS.has(`crm.${REQ}`) && !DESTRUCTIVE_KINDS.has(`crm.${CAN}`), [REQ, CAN, LIST].map((id) => [id, op(id)?.kind, op(id)?.risk]));
    const c = await mk(); const t0 = Date.now(); const r = await app("owner", "POST", ER(c.id), D); const dues = duesOf(t0, Date.now());
    const [j] = await jobsOf(c.id); const rows = await P.auditLog.findMany({ where: { tenantId: T, targetId: c.id, action: { in: ["crm.contact.erase_requested", `crm.api.${REQ}`] } } }) as Any[];
    chk("C7.3-S1.1", "ขอจากแอป: 200 · ทุกช่องที่จอใช้ครบ · วันลบ/ยกเลิกถึง = นับจากเวลาจริง · มีคำขอเดียว ทางแอป · ข้อมูลลูกค้ายังอยู่ · หลักฐานเป็นคนกด", r.status === 200 && same(Object.keys(r.data ?? {}).sort(), DTO) && r.data.state === "WAITING" && dues.includes(r.data.eraseAfter) && same({ cancelUntil: r.data.cancelUntil, eraseOn: r.data.eraseOn }, shared.eraseDays(new Date(r.data.eraseAfter))) && r.data.already === false && r.data.canCancel === true && r.data.memberLinked === false && r.data.requestedById === who.owner!.id && r.data.requestedByName === who.owner!.name && (await jobsOf(c.id)).length === 1 && j.status === "QUEUED" && j.options.via === "app" && (await intact(c)) && rows.length === 2 && rows.every((x) => x.actorId === who.owner!.id), { r: why(r), data: r.data, j, rows: rows.map((x) => [x.action, x.actorId]) });

    const mine = await mk(), hid = await mk({ ownerUserId: who.owner!.id }), c2 = await mk({ systemId: SYS2 }), cB = await mk({ tenantId: TB, systemId: SYSB, ownerUserId: null });
    const ghost = await app("del", "POST", ER(`cqc${rand}nothing`), D); const far = [await app("del", "POST", ER(hid.id), D), await app("owner", "POST", ER(c2.id), D), await app("owner", "POST", ER(cB.id), D), await app("ownerb", "POST", ER(hid.id), D, { tenant: TB, sys: SYSB })]; const noKey = await app("sale", "POST", ER(mine.id), D);
    chk("C7.3-S1.2", "ไม่มีคีย์ลบ = 403 · มองไม่เห็น/ระบบอื่น/ร้านอื่น = 404 ข้อความเดียวกับรหัสที่ไม่มีจริง · ไม่มีคำขอเกิดเลย", noKey.status === 403 && ghost.status === 404 && far.every((x) => x.status === 404 && same(why(x), why(ghost))) && (await Promise.all([mine, hid, c2, cB].map((x) => jobsOf(x.id)))).every((x) => x.length === 0), { noKey: why(noKey), ghost: why(ghost), far: far.map(why) });
    const k = [await rest("POST", ER(hid.id), D), await rest("POST", EC(c.id), NO)], kl = await rest("GET", EL);
    chk("C7.3-S1.3", "คีย์ API ผู้ดูแล: ขอ/ยกเลิก = 403 ไม่มีผล · อ่านรายการได้ แต่ canCancel = false", k.every((x) => x.status === 403) && (await jobsOf(hid.id)).length === 0 && (await openOf(c.id)).length === 1 && kl.status === 200 && kl.data.items.length === 1 && kl.data.items.every((x: Any) => x.canCancel === false), { k: k.map(why), kl: kl.data });

    const past = new Date(Date.now() - 40 * DAY).toISOString(); const odd: Any[] = [];
    for (const x of [{ deps: { __testClock: past } }, { __testClock: past }, { now: past }, { dueAt: past }, { options: { dueAt: past } }, { memberAllowed: true }, { via: "x" }]) { const q = await app("owner", "POST", ER(mine.id), { ...D, ...x }); odd.push([Object.keys(x)[0], q.status]); }
    const queued0 = (await jobsOf(mine.id)).length; const t1 = Date.now();
    // ข้ามสคีมาไปเลย (ถ้าวันหนึ่งสคีมาหลวม): ตัว handler ต้องไม่ส่งช่องแปลกปลอมต่อให้บริการ
    const actor = { kind: "user", via: "app", module: "crm", tenantId: T, systemId: SYS, userId: who.owner!.id, keyName: "qc", scopes: [], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true };
    const raw = await call(() => op(REQ).handler({ actor, params: { id: mine.id }, input: { reason: WHY, deps: { __testClock: new Date(past) }, __testClock: new Date(past), now: new Date(past) }, requestId: "qc", idempotencyKey: null })); const [jm] = await jobsOf(mine.id);
    chk("C7.3-S1.4", "ส่งเวลา/deps/ช่องแปลกปลอมมา: 422 ไม่มีคำขอ · แม้ข้ามสคีมา วันลบก็นับจากเวลาจริง ไม่ถอย", odd.every((x) => x[1] === 422) && queued0 === 0 && raw.ok && duesOf(t1, Date.now()).includes(jm?.options?.dueAt) && jm.options.memberAllowed === true, { odd, queued0, raw, due: jm?.options?.dueAt });

    const same1 = await mk(); const idem = `${TAG}-same`; const [a1, a2] = [await app("owner", "POST", ER(same1.id), D, { idem }), await app("owner", "POST", ER(same1.id), D, { idem })]; const a3 = await app("owner", "POST", ER(same1.id), D);
    chk("C7.3-S1.5", "กดซ้ำ: รหัสเดิม = คำตอบเดิมทุกช่อง · รหัสใหม่ = คำขอเดิม (already) วันเดิม · มีคำขอเดียว", a1.status === 200 && same(a1.data, a2.data) && a3.data?.already === true && a3.data.requestId === a1.data.requestId && a3.data.eraseAfter === a1.data.eraseAfter && (await jobsOf(same1.id)).length === 1, { a1: a1.data, a2: a2.data, a3: a3.data });
    const q = await mk(); const bad = [await app("owner", "POST", ER(q.id), { reason: WHY }), await app("owner", "POST", ER(q.id), { confirm: "true", reason: WHY }), await app("owner", "POST", ER(q.id), { confirm: true, reason: "ลบ" }), await app("owner", "POST", ER(q.id), { confirm: true, reason: "     " })];
    chk("C7.3-S1.6", "ไม่ยืนยัน = 409 · เหตุผลสั้น/ว่าง = 422 · ไม่มีคำขอ", same(bad.map((x) => x.status), [409, 409, 422, 422]) && (await jobsOf(q.id)).length === 0, bad.map(why));
    const cust = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `สมาชิกก ${rand}`, phone: `0911${rand.slice(0, 6).replace(/[a-f]/g, "1")}` } }); const L = await mk({ memberCustomerId: cust.id });
    const [pm, po] = [(await app("mgr", "GET", `/contacts/${L.id}`)).data?.erasePreview, (await app("owner", "GET", `/contacts/${L.id}`)).data?.erasePreview]; const [m1, o1] = [await app("mgr", "POST", ER(L.id), D), await app("owner", "POST", ER(L.id), D)];
    chk("C7.3-S1.7", "ลูกค้าเป็นสมาชิก: แผ่นยืนยันบอกล่วงหน้าตรงสิทธิ์ (ผู้จัดการ = ไม่ลบสมาชิก · เจ้าของ = ลบ) · ผู้จัดการขอก่อน เจ้าของขอซ้ำ = คำขอเดิม ไม่ยกระดับ บอกว่าใครขอไว้", pm?.memberLinked === true && pm?.memberWillErase === false && po?.memberWillErase === true && m1.data?.memberLinked === true && m1.data?.memberWillErase === false && o1.data?.already === true && o1.data?.memberWillErase === false && o1.data?.requestedById === who.mgr!.id && o1.data?.requestId === m1.data?.requestId, { pm, po, m1: m1.data, o1: o1.data });

    // R1 ส-1: จอลูกค้าของคนที่มีสิทธิ์ลบ เรียกผ่าน route จริงทุกแบบ (เดิม 500 เพราะ ctx เต็มหลุดลง where)
    const plain = await mk({ ownerUserId: who.del!.id }), tied = await mk({ ownerUserId: who.del!.id, memberCustomerId: cust.id }); const pages: Any[] = [];
    for (const k of ["owner", "mgr", "del"]) for (const x of [plain, tied]) { const g = await app(k, "GET", `/contacts/${x.id}`); pages.push([k, x === tied, g.status, g.data?.contact?.id === x.id, g.data?.viewerCan?.eraseRequest, g.data?.erasePreview?.memberLinked, g.data?.erasePreview?.memberWillErase, g.msg]); }
    chk("C7.3-S1.8", "เปิดลูกค้ารายคนด้วยผู้มีสิทธิ์ลบ (เจ้าของ · ผู้จัดการ · พนักงาน × ผูก/ไม่ผูกสมาชิก) = 200 พร้อมแผ่นยืนยันล่วงหน้าที่ถูกต้อง", pages.every((g) => g[2] === 200 && g[3] === true && g[4] === true && g[5] === g[1] && g[6] === (g[1] && g[0] === "owner")), pages);
    const policy = await P.approvalPolicy.create({ data: { tenantId: T, name: `member.erase ${TAG}`, entityType: "member.erase", active: true, steps: { create: [{ tenantId: T, order: 1, approverRole: "OWNER" }] } } });
    const [gp, gm] = [(await app("owner", "GET", `/contacts/${tied.id}`)).data?.erasePreview, (await app("mgr", "GET", `/contacts/${tied.id}`)).data?.erasePreview]; const rp = await app("owner", "POST", ER(tied.id), D); const rn = await app("owner", "POST", ER(plain.id), D); const lp = (await app("owner", "GET", `${EL}?contactId=${tied.id}`)).data?.items?.[0];
    await P.approvalPolicy.update({ where: { id: policy.id }, data: { active: false } }); const off = (await app("owner", "GET", `/contacts/${tied.id}`)).data?.erasure;
    chk("C7.3-S1.9", "ร้านมีสายอนุมัติลบสมาชิก: คำตอบบอกว่าส่วนของสมาชิกต้องอนุมัติก่อน (ล่วงหน้า · ตอนขอ · รายการ) · ไม่ผูก/ไม่มีสิทธิ์ลบสมาชิก/ปิดสายอนุมัติแล้ว = false", gp?.memberWillErase === true && gp.memberEraseNeedsApproval === true && gm?.memberEraseNeedsApproval === false && rp.data?.memberEraseNeedsApproval === true && rn.data?.memberEraseNeedsApproval === false && lp?.memberEraseNeedsApproval === true && off?.memberWillErase === true && off?.memberEraseNeedsApproval === false, { gp, gm, rp: rp.data, rn: rn.data, lp, off });

    // R7: รวมด้วยคำสั่งจริง แล้วจอของคนที่ถูกรวมต้องไม่เสนอให้ขอลบ (เดิมเสนอแล้วกดได้ 422) — สิทธิ์ล้วนยังเป็น true
    const [keep, lost] = [await mk(), await mk()]; const before = (await app("owner", "GET", `/contacts/${lost.id}`)).data; const mg = await call(() => CRM.contacts.mergeContacts(cx(), act("owner"), { keepId: keep.id, mergeId: lost.id, confirm: true, reason: `คนเดียวกัน ${TAG}` })); // ประตูแอปยังไม่เปิดคำสั่งรวม
    const [gk, gl] = [await app("owner", "GET", `/contacts/${keep.id}`), await app("owner", "GET", `/contacts/${lost.id}`)]; const rl = await app("owner", "POST", ER(lost.id), D);
    chk("C7.3-S1.10", "ผู้ติดต่อที่ถูกรวมกับอีกคนแล้ว: ไม่มีแผ่นยืนยันล่วงหน้า (ก่อนรวมมี) ตรงกับคำสั่งขอที่ตอบ 422 ให้ไปขอที่คนที่เก็บไว้ · ธงสิทธิ์ไม่เปลี่ยน · คนที่เก็บไว้ยังขอได้ปกติ", !!before?.erasePreview && mg.ok && (await contactOf(lost.id)).mergedIntoId === keep.id && gl.status === 200 && gl.data.erasePreview === null && gl.data.erasure === null && gl.data.viewerCan.eraseRequest === true && rl.status === 422 && /ถูกรวมเข้ากับอีกคนแล้ว/.test(rl.msg ?? "") && (await jobsOf(lost.id)).length === 0 && gk.status === 200 && gk.data.erasePreview?.memberLinked === false && !!gk.data.erasePreview.eraseOn, { before: before?.erasePreview, mg: [mg.ok, mg.code, mg.msg], gl: [gl.status, gl.data?.erasePreview, gl.data?.viewerCan], rl: why(rl), gk: gk.data?.erasePreview });
  });

  // ════════════════════════════ S2 ยกเลิก ════════════════════════════
  await part("S2", async () => {
    const c = await mk(); await app("mgr", "POST", ER(c.id), D); const noWhy = await app("owner", "POST", EC(c.id), { reason: "" }); const r = await app("owner", "POST", EC(c.id), NO); const [j] = await jobsOf(c.id); const g = await app("owner", "GET", `/contacts/${c.id}`);
    chk("C7.3-S2.1", "ยกเลิก: ต้องมีเหตุผล · สำเร็จแล้วคำขอปิด ข้อมูลครบ จอลูกค้ากลับปกติ (ขอใหม่ได้)", noWhy.status === 422 && r.status === 200 && same(r.data, { requestId: j.id, contactId: c.id, cancelled: true }) && j.status === "CANCELLED" && (await intact(c)) && g.data?.erasure === null && g.data?.erased === false && !!g.data?.erasePreview, { noWhy: why(noWhy), r: r.data, j, e: g.data?.erasure });
    const none = await app("owner", "POST", EC(c.id), NO); const z = await mk(); const q = await askAt("owner", z.id, new Date(Date.now() - 20 * DAY)); await run(new Date()); const [zc, za] = [await app("owner", "POST", EC(z.id), NO), await app("owner", "POST", ER(z.id), D)]; const gz = await app("owner", "GET", `/contacts/${z.id}`);
    chk("C7.3-S2.2", "สถานะไม่ตรง = 409 ข้อความไทยเดิม ไม่ใช่ 500: ไม่มีคำขอ · ลบไปแล้ว (ยกเลิก/ขอใหม่) · จอลูกค้าบอกว่าลบแล้วพร้อมวันเวลา", none.status === 409 && none.code === "state_conflict" && /ไม่มีคำขอลบที่รออยู่/.test(none.msg ?? "") && (await gone(z)) && [zc, za].every((x) => x.status === 409 && x.code === "state_conflict" && /ลบไปแล้ว|ถูกลบข้อมูลส่วนบุคคลไปแล้ว/.test(x.msg ?? "")) && gz.data?.erased === true && !Number.isNaN(Date.parse(gz.data?.erasedAt)) && gz.data?.erasure === null && gz.data?.erasePreview === null, { q, none: why(none), zc: why(zc), za: why(za), gz: [gz.data?.erased, gz.data?.erasedAt, gz.data?.erasure] });

    const late = await mk(); await askAt("owner", late.id, new Date(Date.now() - 12 * DAY)); const [jl] = await jobsOf(late.id); await P.crmImportJob.update({ where: { id: jl.id }, data: { result: { attempts: 1 } } }); const gl = (await app("owner", "GET", `/contacts/${late.id}`)).data;
    const failed = await mk(); await askAt("owner", failed.id, new Date(Date.now() - 12 * DAY)); const [jf] = await jobsOf(failed.id); await P.crmImportJob.update({ where: { id: jf.id }, data: { status: "FAILED", error: "RETRY_EXHAUSTED" } }); const gf = (await app("owner", "GET", `/contacts/${failed.id}`)).data;
    const [xl, xf] = [await app("owner", "POST", EC(late.id), NO), await app("owner", "POST", EC(failed.id), NO)];
    chk("C7.3-S2.3", "เลยวัน \"ยกเลิกได้ถึง\" แล้วแต่ยังลองซ้ำ/ลบไม่สำเร็จ: จอยังบอกว่ายกเลิกได้ (ไม่ตัดตามวัน) · สถานะเลยกำหนด/ล้มเหลวถูก · ยกเลิกสำเร็จ ข้อมูลครบ", gl.erasure?.state === "WAITING" && gl.erasure.overdue === true && Date.parse(`${gl.erasure.cancelUntil}T23:59:59+07:00`) < Date.now() && gl.erasure.canCancel === true && gl.viewerCan.eraseCancel === true && gf.erasure?.state === "FAILED" && gf.erasure.canCancel === true && xl.status === 200 && xf.status === 200 && (await intact(late)) && (await intact(failed)), { gl: gl.erasure, gf: gf.erasure, xl: why(xl), xf: why(xf) });
    const h = await mk({ ownerUserId: who.owner!.id }), s = await mk(); for (const x of [h, s]) await app("owner", "POST", ER(x.id), D); const no = [await app("del", "POST", EC(h.id), NO), await app("sale", "POST", EC(s.id), NO), await app("ownerb", "POST", EC(h.id), NO, { tenant: TB, sys: SYSB })];
    chk("C7.3-S2.4", "ยกเลิกไม่ได้: มองไม่เห็น 404 · ไม่มีคีย์ 403 · ร้านอื่น 404 — คำขอยังรออยู่", same(no.map((x) => x.status), [404, 403, 404]) && (await openOf(h.id)).length === 1 && (await openOf(s.id)).length === 1, no.map(why));
    const byDel = await mk({ ownerUserId: who.del!.id }); await app("del", "POST", ER(byDel.id), D); await P.crmContact.update({ where: { id: byDel.id }, data: { ownerUserId: who.sale!.id } }); const t0 = new Date(); await app("mgr", "POST", EC(byDel.id), NO); const told = (await P.appNotification.findMany({ where: { tenantId: T, title: "ยกเลิกคำขอลบข้อมูลลูกค้าแล้ว", createdAt: { gte: t0 } } })) as Any[];
    chk("C7.3-S2.5", "คนอื่นยกเลิกคำขอ: ผู้ขอเดิมได้แจ้งด้วย (นอกจากเจ้าของร้าน/ผู้ดูแล) ไม่มีชื่อลูกค้า · ผู้ยกเลิกไม่ต้องแจ้งตัวเอง", told.some((x) => x.recipientUserId === who.del!.id) && told.some((x) => x.recipientUserId === who.owner!.id) && !told.some((x) => x.recipientUserId === who.mgr!.id) && told.every((x) => !`${x.title}${x.body}`.includes(byDel.name)), told);
  });

  // ════════════════════════════ S3 รายการ · สถานะในจอลูกค้า ════════════════════════════
  await part("S3", async () => {
    const [a, b, f, e, h] = [await mk({ ownerUserId: who.del!.id }), await mk(), await mk(), await mk(), await mk({ ownerUserId: who.owner!.id })]; const o2 = await mk({ systemId: SYS2 }); const oB = await mk({ tenantId: TB, systemId: SYSB, ownerUserId: null });
    for (const x of [a, b, h]) await app("owner", "POST", ER(x.id), D); await app("owner", "POST", ER(o2.id), D, { sys: SYS2 }); await app("ownerb", "POST", ER(oB.id), D, { tenant: TB, sys: SYSB });
    await askAt("owner", f.id, new Date(Date.now() - 12 * DAY)); await askAt("mail", e.id, new Date(Date.now() - 2 * DAY)); await P.crmImportJob.update({ where: { id: (await jobsOf(f.id))[0].id }, data: { status: "FAILED" } }); await P.crmImportJob.update({ where: { id: (await jobsOf(e.id))[0].id }, data: { status: "RUNNING", leaseUntil: new Date(Date.now() + 60_000) } });
    const l = await app("owner", "GET", EL); const items = (l.data?.items ?? []) as Any[]; const by = new Map(items.map((x) => [x.contactId, x]));
    chk("C7.3-S3.1", "รายการ: เฉพาะคำขอค้างของระบบนี้ (ไม่มีระบบอื่น/ร้านอื่น) · สถานะ รอ/กำลังลบ/ลบไม่สำเร็จ + เลยกำหนด · ครบทุกช่อง · ไม่มีเหตุผลที่พิมพ์", l.status === 200 && same([...by.keys()].sort(), [a, b, f, e, h].map((x) => x.id).sort()) && by.get(a.id).state === "WAITING" && by.get(f.id).state === "FAILED" && by.get(f.id).overdue === true && by.get(e.id).state === "ERASING" && items.every((x) => same(Object.keys(x).sort(), [...DTO.filter((k) => k !== "already"), "contactName"].sort()) && x.canCancel === true) && by.get(a.id).contactName === a.name && !l.text.includes(WHY), l.data);
    const [ld, ls, lb, one] = [await app("del", "GET", EL), await app("sale", "GET", EL), await app("ownerb", "GET", EL, undefined, { tenant: TB, sys: SYSB }), await app("owner", "GET", `${EL}?contactId=${b.id}`)];
    chk("C7.3-S3.2", "เห็นตามสิทธิ์: ไม่มีคีย์ลบ = 403 · มีคีย์แต่เห็นเฉพาะลูกค้าของตัวเอง · ร้านอื่นเห็นของตัวเอง · กรองรายคนได้", ls.status === 403 && same(ld.data?.items.map((x: Any) => x.contactId), [a.id]) && same(lb.data?.items.map((x: Any) => x.contactId), [oB.id]) && same(one.data?.items.map((x: Any) => x.contactId), [b.id]), { ld: ld.data, ls: why(ls), lb: lb.data, one: one.data });
    const p1 = await app("owner", "GET", `${EL}?take=2`), p2 = await app("owner", "GET", `${EL}?take=100&cursor=${p1.data?.nextCursor}`);
    chk("C7.3-S3.3", "แบ่งหน้าไม่ซ้ำไม่ขาด · ชื่อผู้ขอที่ตั้งเป็นอีเมลไม่หลุด", p1.data?.items.length === 2 && same([...p1.data.items, ...p2.data.items].map((x: Any) => x.contactId), items.map((x) => x.contactId)) && by.get(e.id).requestedById === who.mail!.id && !l.text.includes("@qc.invalid"), { p1: p1.data, p2: p2.data, e: by.get(e.id) });
    const [cs, go, gs, gd] = [await app("sale", "GET", "/contacts?take=100"), await app("owner", "GET", `/contacts/${b.id}`), await app("sale", "GET", `/contacts/${b.id}`), await app("del", "GET", `/contacts/${a.id}`)]; const badge = new Map((cs.data?.items ?? []).map((x: Any) => [x.id, x.awaitingErase])); const calm = await mk(); const gc = await app("sale", "GET", `/contacts/${calm.id}`);
    const hiddenKeys = ["requestId", "requestedById", "requestedByName", "memberEraseNeedsApproval", "memberLinked", "memberWillErase"];
    chk("C7.3-S3.4", "ป้าย \"รอลบ\" ในรายชื่อ + แถบในจอลูกค้า: คนไม่มีสิทธิ์ลบเห็นว่ารอลบและวัน แต่ไม่เห็นผู้ขอ/เรื่องสมาชิก ไม่มีปุ่ม · คนมีสิทธิ์เห็นครบ · คนที่ไม่รอลบ = ไม่มี", badge.get(b.id) === true && [...badge.values()].every((v) => typeof v === "boolean") && go.data?.erasure?.requestedByName === who.owner!.name && gs.data?.erasure?.eraseOn === go.data.erasure.eraseOn && gs.data.erasure.canCancel === false && hiddenKeys.every((k) => gs.data.erasure[k] === null) && !gs.text.includes(WHY) && gs.data.viewerCan.eraseRequest === false && gs.data.viewerCan.eraseCancel === false && gd.data?.viewerCan?.eraseCancel === true && gc.data?.erasure === null && gc.data?.erasePreview === null, { b: badge.get(b.id), go: go.data?.erasure, gs: [gs.data?.erasure, gs.data?.viewerCan], gc: [gc.data?.erasure, gc.data?.erasePreview] });
    const later = await mk(); await app("owner", "POST", ER(later.id), D); const cu = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `ผูกทีหลัง ${rand}`, phone: `0922${rand.slice(0, 6).replace(/[a-f]/g, "3")}` } }); await P.crmContact.update({ where: { id: later.id }, data: { memberCustomerId: cu.id } }); const gl = (await app("owner", "GET", `/contacts/${later.id}`)).data?.erasure;
    chk("C7.3-S3.6", "ผูกสมาชิกหลังขอลบ: จอเห็นว่าผูกแล้ว แต่คำขอนี้ไม่ลบสมาชิก (ตัดสินตอนขอ)", gl?.memberLinked === true && gl?.memberWillErase === false && gl?.memberEraseNeedsApproval === false, gl);
    const kg = await rest("GET", `/contacts/${b.id}`);
    chk("C7.3-S3.5", "ธงของคีย์ API: ขอ/ยกเลิก = false (ตรงกับ 403 จริง) · ไม่มีแผ่นยืนยันล่วงหน้า", kg.data?.viewerCan?.eraseRequest === false && kg.data?.viewerCan?.eraseCancel === false && kg.data?.erasure?.canCancel === false && kg.data?.erasePreview === null, [kg.data?.viewerCan, kg.data?.erasure]);
  });

  // ════════════════════════════ S4 AI / MCP ════════════════════════════
  await part("S4", async () => {
    const conv = {} as Record<string, string>; const actorOf = (k: string) => aiMemberActor(T, who[k]!.id, { role: who[k]!.role, unitAccess: ["*"], permissions: who[k]!.permissions });
    const tool = async (k: string, name: string, args: Any, more: Any = {}) => { const a = actorOf(k); if (!conv[k]) { conv[k] = newConversationId({ tenantId: T, actor: a }); await P.aiConversation.create({ data: { id: conv[k], tenantId: T, title: TAG } }); } return J(await aiTools.runTool({ tenantId: T, actor: a, conversationId: conv[k], ...more }, name, args)); };
    const press = (k: string, id: string, confirm2x: boolean) => props.executeProposal({ role: who[k]!.role, unitAccess: ["*"], permissions: who[k]!.permissions }, { tenantId: T }, id, { userId: who[k]!.id, confirm2x }) as Promise<Any>;
    const prop = (id: string) => P.aiProposal.findFirst({ where: { id } }) as Promise<Any>;
    const [RQ, CQ, LQ] = [REQ, CAN, LIST].map((id) => op(id).tool.name as string) as [string, string, string];

    // ตัว op เอง: ผู้เรียกที่ไม่มีคนกด = ปฏิเสธก่อนถึงบริการ (ทาง "ทำทันที" ข้ามด่านกลางได้ จึงต้องกันที่นี่)
    const base = { module: "crm", tenantId: T, systemId: SYS, userId: who.owner!.id, keyName: "qc", scopes: [], membership: { role: "OWNER", unitAccess: ["*"], permissions: {} }, can: () => true }; const c0 = await mk(), c1 = await mk(); await app("owner", "POST", ER(c1.id), D); const direct: Any[] = [];
    for (const [label, a] of [["ผู้ช่วย", { ...base, kind: "assistant" }], ["ผู้ช่วยในนามคน", { ...base, kind: "user", via: "assistant" }], ["ทำทันที", { ...base, kind: "user", via: "mcp-auto" }]] as [string, Any][]) for (const [o, id] of [[REQ, c0.id], [CAN, c1.id]] as const) { const r = await call(() => op(o).handler({ actor: a, params: { id }, input: { reason: WHY }, requestId: "qc", idempotencyKey: null })); direct.push([label, o, r.ok, r.status, r.code]); }
    const human = await call(() => op(CAN).handler({ actor: { ...base, kind: "user" }, params: { id: c1.id }, input: { reason: WHY }, requestId: "qc", idempotencyKey: null }));
    chk("C7.3-S4.1", "ผู้ช่วย · ผู้ช่วยในนามคน · mcp-auto เรียกขอ/ยกเลิกตรง ๆ = 403 ต้องมีคนยืนยัน ไม่มีผล · ตัวเทียบ: คนกดยืนยันข้อเสนอ = ผ่าน", direct.length === 6 && direct.every((d) => d[2] === false && d[3] === 403 && d[4] === "human_confirmation_required") && (await jobsOf(c0.id)).length === 0 && human.ok && human.v.cancelled === true, { direct, human });

    const c = await mk(); const p = await tool("owner", RQ, { contactId: c.id, reason: WHY }); const pid = String(p.proposalId ?? ""); const row = pid ? await prop(pid) : null; const none0 = (await jobsOf(c.id)).length;
    chk("C7.3-S4.2", "AI ขอลบ = ข้อเสนอรอคน (ไม่มีคำขอเกิด) · การ์ดบอกชื่อลูกค้า ว่ายังไม่ลบทันที รอ 7 วัน · ขอบเขตตามจริง (ไม่ลบสมาชิก = ระบบนี้ · ลบสมาชิก = ผู้ติดต่อของเขาทุกระบบ) ทั้งการ์ดและคำอธิบายเครื่องมือ · บรรทัดที่กลับไปถึง AI ไม่มีชื่อ", !!pid && row?.status === "PENDING" && row?.risk === "DESTRUCTIVE" && none0 === 0 && row.summary.includes(c.name) && /ยังไม่ลบทันที รอ 7 วัน/.test(row.summary) && /ถ้าไม่ได้ลบสมาชิกด้วย.*เฉพาะข้อมูลในระบบ CRM นี้/.test(row.summary) && /เมื่อสมาชิกถูกลบ.*ทุกระบบ CRM ของร้าน/.test(row.summary) && !/(other CRM systems of the shop are not touched|this CRM system only)/.test(`${op(REQ).summary} ${op(REQ).tool.hint}`) && [op(REQ).summary, op(REQ).tool.hint].every((x) => /every CRM system of the shop/.test(x)) && row.summary.includes(WHY) && !js(p).includes(c.name), { p, row, none0 });
    const y1 = await press("owner", pid, false); const mid = (await jobsOf(c.id)).length; const t0 = Date.now(); const y2 = await press("owner", pid, true); const [j] = await jobsOf(c.id); const y3 = await press("owner", pid, true);
    chk("C7.3-S4.3", "คนยืนยัน: กดครั้งแรก = ถามอีกครั้ง ยังไม่มีคำขอ · ครบสองชั้น = คำขอเดียว นับ 7 วันจากตอนยืนยัน ในชื่อคนกด · กดซ้ำไม่เกิดเพิ่ม", y1.ok === false && y1.needsSecondConfirm === true && mid === 0 && y2.ok === true && j?.status === "QUEUED" && j.createdById === who.owner!.id && duesOf(t0, Date.now()).includes(j.options.dueAt) && y3.ok === false && (await jobsOf(c.id)).length === 1 && (await intact(c)), { y1, mid, y2, j, y3 });
    const again = await tool("owner", RQ, { contactId: c.id, reason: WHY }); const ya = await press("owner", String(again.proposalId), true);
    const q = await tool("owner", CQ, { contactId: c.id, reason: NO.reason }); const still = (await openOf(c.id)).length; const yq = await press("owner", String(q.proposalId), false); const after = (await openOf(c.id)).length;
    chk("C7.3-S4.4", "ขอซ้ำผ่าน AI = บอกว่าใช้คำขอเดิม · AI ยกเลิก = ข้อเสนอ คำขอยังรออยู่จนคนกดยืนยัน (ชั้นเดียว)", ya.ok && /คำขอเดิม/.test(ya.note) && !!q.proposalId && still === 1 && yq.ok === true && after === 0 && (await intact(c)), { ya, q, still, yq, after });

    const dead = await mk(); await askAt("owner", dead.id, new Date(Date.now() - 12 * DAY)); await P.crmImportJob.update({ where: { id: (await jobsOf(dead.id))[0].id }, data: { status: "FAILED", error: "RETRY_EXHAUSTED" } }); const pf = await tool("owner", RQ, { contactId: dead.id, reason: WHY }); const yf = await press("owner", String(pf.proposalId), true);
    chk("C7.3-S4.8", "AI ขอซ้ำกับคำขอที่ล้มถาวร: คนยืนยันได้รู้ว่าลบไม่สำเร็จและต้องยกเลิกแล้วขอใหม่ ไม่ใช่ \"จะถูกลบ\" · ไม่มีคำขอใหม่", yf.ok === true && /ลบไม่สำเร็จ/.test(yf.note) && /ยกเลิก.*ขอลบใหม่/.test(yf.note) && !/จะถูกลบถาวร/.test(yf.note) && (await jobsOf(dead.id)).length === 1, { pf, yf });
    const g360 = await tool("owner", "crm_contact_360", { contactId: dead.id }); chk("C7.3-S4.9", "เครื่องมือเดิม crm_contact_360 ของเจ้าของยังเปิดลูกค้าได้ (ทั้งที่มีคำขอและไม่มี)", !g360.error && g360.erasure?.state === "FAILED" && !(await tool("owner", "crm_contact_360", { contactId: c0.id })).error, g360);
    await app("owner", "POST", EC(dead.id), NO);
    const h = await mk({ ownerUserId: who.owner!.id }), d = await mk({ ownerUserId: who.del!.id }); const [s1, s2, s3] = [await tool("sale", RQ, { contactId: d.id, reason: WHY }), await tool("del", RQ, { contactId: h.id, reason: WHY }), await tool("del", RQ, { contactId: `cqc${rand}none`, reason: WHY })]; const pd = await tool("owner", RQ, { contactId: d.id, reason: WHY }); const bySale = await press("sale", String(pd.proposalId), true).catch((e: unknown) => ({ ok: false, note: String(e) })); const noOne = await props.executeProposal({ role: "OWNER", unitAccess: ["*"], permissions: {} }, { tenantId: T }, String(pd.proposalId), { confirm2x: true }).catch((e: unknown) => ({ ok: false, note: String(e) })) as Any;
    chk("C7.3-S4.5", "ไม่มีคีย์ลบ = เสนอไม่ได้ · มองไม่เห็นลูกค้า = ไม่พบ ข้อความเดียวกับรหัสไม่มีจริง · คนไม่มีสิทธิ์กดยืนยันแทนไม่ได้ · ไม่รู้ว่าใครกด = ไม่ทำ · ไม่มีคำขอเกิด", !!s1.error && !s1.proposalId && !!s2.error && s2.error === s3.error && !bySale.ok && !noOne.ok && (await jobsOf(d.id)).length === 0 && (await jobsOf(h.id)).length === 0, { s1, s2, s3, bySale, noOne });

    await app("owner", "POST", ER(d.id), D); await app("owner", "POST", ER(h.id), D); const [rl, rd, rs] = [await tool("owner", LQ, {}), await tool("del", LQ, {}), await tool("sale", LQ, {})]; const bad = await tool("owner", RQ, { contactId: d.id, reason: WHY, now: "2020-01-01", deps: {} });
    chk("C7.3-S4.6", "AI อ่านรายการรอลบได้เท่าที่คนที่ถามเห็น · ไม่มีเหตุผลที่พิมพ์ · ไม่มีคีย์ = ปฏิเสธ · ช่องแปลกปลอม = ไม่เสนอ", rl.items?.length === 2 && same(rd.items?.map((x: Any) => x.contactId), [d.id]) && !js(rl).includes(WHY) && !!rs.error && !!bad.error && !bad.proposalId, { rl, rd, rs, bad });

    let rid = 0; const mcp = async (method: string, params: Any = {}) => { await cool(); return J(await (await mcpRoute.POST(new Request("http://qc.local/api/v1/mcp", { method: "POST", headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: ++rid, method, params }) }))).text()); };
    const list = ((await mcp("tools/list"))?.result?.tools ?? []) as Any[]; const m = await mk(); const mc = await mcp("tools/call", { name: RQ, arguments: { contactId: m.id, reason: WHY } }); const mp = await P.aiProposal.findFirst({ where: { tenantId: T, kind: `crm.${REQ}`, status: "PENDING", payload: { path: ["contactId"], equals: m.id } } }) as Any;
    const yes = list.filter((t) => /confirm|execute_proposal|approve_proposal/i.test(t.name)).map((t) => t.name);
    chk("C7.3-S4.7", "MCP (คีย์ภายนอก): เครื่องมือขอลบมีป้ายอันตราย · เรียกแล้วได้แค่ข้อเสนอ ไม่มีคำขอ · คำตอบไม่มีชื่อลูกค้า · ไม่มีเครื่องมือยืนยันข้อเสนอให้ AI", list.find((t) => t.name === RQ)?.annotations?.destructiveHint === true && !!mp && (await jobsOf(m.id)).length === 0 && !js(mc).includes(m.name) && yes.length === 0, { ann: list.find((t) => t.name === RQ)?.annotations, mc: cut(mc, 400), mp: mp?.id, yes });
  });

  // ════════════════════════════ S5 ก-2: ค่าอ่อนไหวของระเบียนสมาชิก ════════════════════════════
  await part("S5", async () => {
    /** `bySection` = ตัวช่องไม่ติดธง แต่อยู่ในส่วนที่ตั้งเป็นอ่อนไหว (R2-3) */
    const field = async (sys: string, parentType: string, bySection = false) => {
      const objectKey = `o${bySection ? "s" : ""}${parentType.toLowerCase()}${rand}`; const ob = await P.customObject.create({ data: { tenantId: T, systemId: sys, key: objectKey, label: `วัตถุ ${parentType}`, labelPlural: `วัตถุ ${parentType}`, parentType, titleFieldKey: "t" } });
      const sec = await P.memberSection.create({ data: { tenantId: T, systemId: sys, objectKey, key: "s", label: "ส่วน" } }); const hush = bySection ? await P.memberSection.create({ data: { tenantId: T, systemId: sys, objectKey, key: "health", label: "สุขภาพ", sensitive: true } }) : null;
      const f = async (key: string, type: string, secret: boolean) => (await P.memberField.create({ data: { tenantId: T, systemId: sys, sectionId: secret && hush ? hush.id : sec.id, objectKey, key, label: key, type, sensitive: secret && !hush } })).id as string;
      return { ob: ob.id as string, secret: await f("secret", "TEXT", true), file: await f("file", "FILE", true), open: await f("open", "TEXT", false), sys, parentType };
    };
    const O = { CUSTOMER: await field(SYS, "CUSTOMER"), CONTACT: await field(SYS, "CONTACT"), DEAL: await field(SYS, "DEAL"), OTHER: await field(SYS2, "CONTACT"), HEALTH: await field(SYS, "CUSTOMER", true) };
    const pipe = await P.crmPipeline.create({ data: { tenantId: T, systemId: SYS, name: `สาย ${rand}`, isDefault: true, stages: { create: [{ tenantId: T, systemId: SYS, sortOrder: 0, name: "ใหม่", kind: "OPEN", probability: 10 }] } }, include: { stages: true } });
    /** ไฟล์แนบของระเบียน (ปุ่มแนบไฟล์ในจอระเบียน — คนละอย่างกับช่องชนิดไฟล์) · R5 */
    const clipOn = async (tenantId: string, systemId: string, recordId: string) => {
      n += 1; const path = `t/${tenantId}/private/${TAG}-clip-${n}.jpg`; const f = await P.fileAsset.create({ data: { tenantId, kind: "ATTACHMENT", path, cdnUrl: `private://${path}`, contentType: "image/jpeg", bytes: 3 } });
      await P.crmFileLink.create({ data: { tenantId, systemId, entityType: "RECORD", entityId: recordId, fileId: f.id, name: "บัตรประชาชน.jpg", size: 3, mime: "image/jpeg" } }); return { id: f.id as string, path };
    };
    /** เหลืออะไรของไฟล์แนบ+ชื่อ: l = ลิงก์ · a = ทะเบียนไฟล์ · b = วัตถุในที่เก็บ (ยังไม่ถูกสั่งลบ) · t = ชื่อเดิม (- = คำกลาง · ? = อย่างอื่น) */
    const KEPT = "labt", GONE = "----";
    const clip = async (r: { id: string; clip: { id: string; path: string } }) => { const title = (await P.customRecord.findUnique({ where: { id: r.id } }))?.title; return `${(await P.crmFileLink.count({ where: { entityType: "RECORD", entityId: r.id } })) ? "l" : "-"}${(await P.fileAsset.count({ where: { id: r.clip.id } })) ? "a" : "-"}${deleted.includes(r.clip.path) || wiped.some((u) => u.endsWith(r.clip.path)) ? "-" : "b"}${title === "ระเบียน" ? "t" : title === shared.CRM_ERASED_RECORD_TITLE ? "-" : "?"}`; };
    const clips = (...rs: { id: string; clip: { id: string; path: string } }[]) => Promise.all(rs.map(clip));
    const rec = async (o: (typeof O)["CUSTOMER"], parentId: string, partyId: string) => {
      const r = await P.customRecord.create({ data: { tenantId: T, systemId: o.sys, objectId: o.ob, parentType: o.parentType, parentId, partyId, title: "ระเบียน" } }); n += 1;
      const file = await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: `t/${T}/private/${TAG}-${n}.pdf`, cdnUrl: `private://t/${T}/private/${TAG}-${n}.pdf`, contentType: "application/pdf", bytes: 3 } });
      for (const v of [{ fieldId: o.secret, valueText: "แพ้ยา" }, { fieldId: o.file, valueFileId: file.id }, { fieldId: o.open, valueText: "ทั่วไป" }]) await P.customRecordValue.create({ data: { tenantId: T, recordType: "CUSTOM", recordId: r.id, ...v } });
      return { id: r.id as string, file: file.id as string, o, clip: await clipOn(T, o.sys, r.id) };
    };
    /** เหลืออะไร: s = ค่าอ่อนไหว · f = ไฟล์ (ทั้งค่าและตัวไฟล์) · o = ค่าทั่วไป */
    const left = async (r: { id: string; file: string; o: (typeof O)["CUSTOMER"] }) => { const v = (await P.customRecordValue.findMany({ where: { recordId: r.id } })) as Any[]; const file = (await P.fileAsset.count({ where: { id: r.file } })) as number; const has = (x: string) => v.some((q) => q.fieldId === x); return `${has(r.o.secret) ? "s" : "-"}${has(r.o.file) && file === 1 ? "f" : !has(r.o.file) && file === 0 ? "-" : "?"}${has(r.o.open) ? "o" : "-"}`; };
    const scene = async () => {
      n += 1; const phone = `09${String(10_000_000 + ((parseInt(rand, 16) + n * 104_729) % 89_999_999))}`; const party = await P.party.create({ data: { tenantId: T, name: `สมาชิกเลขที่${n} ${rand}`, kind: "PERSON", phone } });
      const cust = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: party.name, phone, partyId: party.id } }); const c = await mk({ memberCustomerId: cust.id, partyId: party.id, phone }); const twin = await mk({ systemId: SYS2, partyId: party.id });
      const deal = await P.crmDeal.create({ data: { tenantId: T, systemId: SYS, pipelineId: pipe.id, stageId: pipe.stages[0].id, contactId: c.id, title: `ดีล ${n}`, valueSatang: 100, kind: "OPEN", collaboratorUserIds: [] } });
      return { c, cust, twin, M: await rec(O.CUSTOMER, cust.id, party.id), C: await rec(O.CONTACT, c.id, party.id), D: await rec(O.DEAL, deal.id, party.id), X: await rec(O.OTHER, twin.id, party.id) };
    };
    const state = async (s: Awaited<ReturnType<typeof scene>>) => ({ member: (await P.customer.findUnique({ where: { id: s.cust.id } })).status as string, M: await left(s.M), C: await left(s.C), D: await left(s.D), X: await left(s.X) });
    const erase = async (k: string, s: Awaited<ReturnType<typeof scene>>) => { const r = await app(k, "POST", ER(s.c.id), D); await run(new Date(Date.parse(r.data.eraseAfter) + 1000)); return r.data; };

    const A = await scene(); const ra = await erase("mgr", A); const sa = await state(A); const ca = await clips(A.M, A.X, A.C);
    chk("C7.3-S5.1", "ผู้ขอลบสมาชิกไม่ได้: ค่าอ่อนไหว+ไฟล์ของระเบียนสมาชิกยังอยู่ สมาชิกยังอยู่ · ของลูกค้าคนนี้หายครบ (ระเบียนของเขาทุกค่า · ระเบียนของดีลเขาเฉพาะอ่อนไหว) · ของลูกค้าอีกระบบที่ใช้ตัวตนร่วมไม่ถูกแตะ", ra.memberWillErase === false && (await gone(A.c)) && same(sa, { member: "ACTIVE", M: "sfo", C: "---", D: "--o", X: "sfo" }) && (await intact(A.twin)), { ra, sa });
    const ev = (s: { cust: Any }, d: Any = deps) => call(() => PRIV.onMemberErased({ tenantId: T, payload: { customerId: s.cust.id, partyId: s.cust.partyId } }, d)); // = ที่ outbox เรียกเมื่อ member.erased (ฉีดที่เก็บไฟล์ปลอม)
    // สมาชิกอีกคนที่ใช้ตัวตน (Party) เดียวกัน + ประวัติค่าของช่องอ่อนไหว/ช่องทั่วไป
    const buddy = async (s: Awaited<ReturnType<typeof scene>>) => { n += 1; const c = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `ร่วมตัวตน ${n}`, phone: `07${String(10_000_000 + ((parseInt(rand, 16) + n * 31_337) % 89_999_999))}`, partyId: s.cust.partyId } }); return rec(O.CUSTOMER, c.id, s.cust.partyId); };
    const hist = async (s: Awaited<ReturnType<typeof scene>>) => { for (const fieldId of [O.CUSTOMER.secret, O.CUSTOMER.open]) await P.customRecordValueHistory.create({ data: { tenantId: T, recordId: s.M.id, fieldId, oldValue: "เดิม", newValue: "ใหม่" } }); }; const histOf = async (s: Awaited<ReturnType<typeof scene>>) => ((await P.customRecordValueHistory.findMany({ where: { recordId: s.M.id } })) as Any[]).map((h) => h.fieldId);
    const B = await scene(); const Bb = await buddy(B); const rb = await erase("owner", B); const eb = await ev(B); const sb = await state(B); const cb = await clips(B.M, Bb, B.X);
    chk("C7.3-S5.2", "ผู้ขอลบสมาชิกได้ ร้านไม่มีสายอนุมัติ: สมาชิกถูกลบ แล้วค่าอ่อนไหวของระเบียนเขาหาย · สมาชิกอื่นและลูกค้าอีกระบบที่ใช้แค่ตัวตนร่วม (ไม่ได้ผูกสมาชิกคนนี้) ไม่ถูกแตะ", rb.memberWillErase === true && (await gone(B.c)) && eb.ok && same(sb, { member: "CLOSED", M: "--o", C: "---", D: "--o", X: "sfo" }) && (await left(Bb)) === "sfo", { rb, eb, sb, buddy: await left(Bb) });

    // ผู้ติดต่อหายไปก่อน (ฉาก A) → เดือนถัดไปเจ้าของลบสมาชิกจากหน้าสมาชิก
    await hist(A); const Ab = await buddy(A); const er = await member.eraseMemberById(T, A.cust.id, { actorUserId: who.owner!.id }); const sent = (await P.outboxEvent.findMany({ where: { tenantId: T, type: "member.erased", idempotencyKey: `member.erased.event#${A.cust.id}` } })) as Any[]; const e1 = await ev(A); const a1 = await state(A); const ca1 = await clips(A.M, Ab, A.X); const h1 = await histOf(A); const audits = () => P.auditLog.count({ where: { tenantId: T, action: "crm.member_records.erased", targetId: A.cust.id } }) as Promise<number>; const n1 = await audits(); const many = await Promise.all([ev(A), ev(A), ev(A)]); const a2 = await state(A); const ca2 = await clips(A.M, Ab, A.X);
    chk("C7.3-S5.6", "ลบผู้ติดต่อไปก่อนโดยไม่ลบสมาชิก แล้วลบสมาชิกจากหน้าสมาชิกทีหลัง: ค่าอ่อนไหว ไฟล์ และประวัติค่าของช่องอ่อนไหวหาย · ค่าทั่วไปอยู่ · สมาชิกอื่นที่ใช้ตัวตนร่วมไม่โดน · มีเหตุการณ์ member.erased จริงหนึ่งใบ", er.erased === true && sent.length === 1 && sent[0].payload?.customerId === A.cust.id && e1.ok && same(a1, { member: "CLOSED", M: "--o", C: "---", D: "--o", X: "sfo" }) && same(h1, [O.CUSTOMER.open]) && (await left(Ab)) === "sfo", { er, sent: sent.length, e1, a1, h1, buddy: await left(Ab) });
    chk("C7.3-S5.7", "เหตุการณ์มาซ้ำ/พร้อมกัน: ไม่ล้ม ผลเท่าเดิม ไม่มีหลักฐานแถวใหม่", many.every((x) => x.ok) && same(a2, a1) && n1 >= 1 && (await audits()) === n1, { many, a2, n1, n2: await audits() });

    // ร้านมีสายอนุมัติ
    const pol = await P.approvalPolicy.create({ data: { tenantId: T, name: `member.erase s5 ${TAG}`, entityType: "member.erase", active: true, steps: { create: [{ tenantId: T, order: 1, approverRole: "OWNER" }] } } });
    const reqOf = (s: { cust: Any }) => P.memberPrivacyRequest.findFirst({ where: { tenantId: T, customerId: s.cust.id }, orderBy: { createdAt: "desc" } }) as Promise<Any>; const decide = async (s: { cust: Any }, approved: boolean) => member.applyEraseApproved({ tenantId: T, systemId: MEM, actorUserId: who.owner!.id }, { requestId: (await reqOf(s)).id, approved });
    const keep = { member: "ACTIVE", M: "sfo", C: "---", D: "--o", X: "sfo" }; const [G, H] = [await scene(), await scene()]; await erase("owner", G); await erase("owner", H); const [g0, h0, rg] = [await state(G), await state(H), await reqOf(G)]; const cw = await clips(G.M, H.M);
    await decide(G, false); const g1 = await state(G); await decide(H, true); const eh = await ev(H); const hx = await state(H); const cd = await clips(G.M, H.M); await P.approvalPolicy.update({ where: { id: pol.id }, data: { active: false } });
    chk("C7.3-S5.8", "ร้านมีสายอนุมัติลบสมาชิก: ผู้ติดต่อลบแล้วแต่ยื่นลบสมาชิกยังรออนุมัติ = ค่าอ่อนไหว+ไฟล์ของสมาชิกยังอยู่ครบ", (await gone(G.c)) && (await gone(H.c)) && rg?.status === "PENDING" && same(g0, keep) && same(h0, keep), { g0, h0, rg });
    chk("C7.3-S5.9", "ผู้อนุมัติปฏิเสธ = สมาชิกและค่ายังอยู่ · อนุมัติ = สมาชิกถูกลบ ค่า+ไฟล์หาย", same(g1, keep) && eh.ok && same(hx, { ...keep, member: "CLOSED", M: "--o" }), { g1, eh, hx });

    // ที่เก็บไฟล์ล้ม → เหตุการณ์ต้องล้ม (ส่งใหม่) โดยยังจำไฟล์ไว้ · ระเบียนของสมาชิกที่ถูกรวมเข้ามา และสมาชิกที่ไม่มีผู้ติดต่อ CRM
    const K = await scene(); await P.crmContact.update({ where: { id: K.c.id }, data: { memberCustomerId: null } }); n += 1; const old = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `ถูกรวม ${n}`, phone: `06${String(10_000_000 + ((parseInt(rand, 16) + n * 31_337) % 89_999_999))}`, status: "MERGED", mergedIntoId: K.cust.id } }); const Ko = await rec(O.CUSTOMER, old.id, K.cust.partyId);
    await P.customer.update({ where: { id: K.cust.id }, data: { status: "CLOSED" } }); const bad = await ev(K, { del: async () => { throw new Error("storage down"); } }); const k1 = [await left(K.M), await left(Ko)], ck1 = await clips(K.M, Ko); const good = await ev(K); const k2 = [await left(K.M), await left(Ko)], ck2 = await clips(K.M, Ko, K.C);
    chk("C7.3-S5.10", "ที่เก็บไฟล์ล้ม: ค่าข้อความหายแล้ว ไฟล์ยังจำไว้ ตัวรับล้มให้ส่งใหม่ · ส่งใหม่สำเร็จ = ไฟล์หาย · ครอบสมาชิกที่ไม่มีผู้ติดต่อ CRM และคนที่ถูกรวมเข้ามาในเขา · ผู้ติดต่อที่ไม่ได้ผูกไม่โดน", !bad.ok && same(k1, ["-fo", "-fo"]) && good.ok && same(k2, ["--o", "--o"]) && (await intact(K.c)) && (await left(K.C)) === "sfo", { bad, k1, good, k2 });

    const E = await scene(); const me = await PRIV.eraseContact({ tenantId: T, systemId: SYS, actorUserId: null }, null, { contactId: E.c.id, confirm: true, reason: "สมาชิกถูกลบ", source: "MEMBER" }, deps); const se = await state(E); const ce = await clips(E.M);
    chk("C7.3-S5.3", "ตัวลบผู้ติดต่อตามสมาชิก (ครึ่งหลังของตัวรับ): ลูกค้าหายทันที · ไม่แตะระเบียนของสมาชิกเอง (เป็นของครึ่งแรก) · ลูกค้าอีกระบบที่ใช้ตัวตนร่วมแต่ไม่ได้ผูกสมาชิก = ตัวเขาอยู่ครบ แต่ค่าอ่อนไหวที่อ้างตัวตนนั้นหาย (พฤติกรรมเดิมของทางนี้)", me.erased === true && (await gone(E.c)) && same(se, { member: "ACTIVE", M: "sfo", C: "---", D: "--o", X: "--o" }) && (await intact(E.twin)), { me, se });
    const F = await scene(); await P.crmContact.update({ where: { id: F.c.id }, data: { memberCustomerId: null } }); await erase("owner", F); const sf = await state(F); const cf = await clips(F.M, F.X);
    chk("C7.3-S5.4", "ลูกค้าไม่ได้ผูกสมาชิก แต่ตัวตนเดียวกันเป็นของสมาชิก/ลูกค้าคนอื่น: เจ้าของขอลบก็ไม่แตะของคนอื่น", (await gone(F.c)) && same(sf, { member: "ACTIVE", M: "sfo", C: "---", D: "--o", X: "sfo" }), sf);
    // R2-1: ลูกค้าในระบบ CRM อื่นที่ **ผูกสมาชิกคนเดียวกัน** (ต่างจาก twin ซึ่งใช้แค่ตัวตนร่วม)
    const linked = async (s: Awaited<ReturnType<typeof scene>>) => { const c = await mk({ systemId: SYS2, memberCustomerId: s.cust.id, partyId: s.cust.partyId }); return { c, R: await rec(O.OTHER, c.id, s.cust.partyId) }; };
    const Q = await scene(); const Ql = await linked(Q); const rq = await erase("mgr", Q); const sq = [await intact(Ql.c), await left(Ql.R)]; const cq = await clips(Q.M, Ql.R);
    const U = await scene(); const Ul = await linked(U); const ru = await erase("owner", U); const eu = await ev(U); await call(() => PRIV.completeErasure(T, Ul.c.id, deps)); const su = [await gone(Ul.c), await left(Ul.R), await intact(U.twin)];
    chk("C7.3-S5.11", "สองระบบ CRM ผูกสมาชิกคนเดียวกัน: ขอลบที่ไม่ลบสมาชิก = ลูกค้าอีกระบบและระเบียนของเขาไม่ถูกแตะ · ขอลบที่ลบสมาชิกด้วย = ลูกค้าอีกระบบที่ผูกสมาชิกคนนั้นถูกลบตามทั้งหมด · คนที่ใช้แค่ตัวตนร่วมไม่ถูกลบ", rq.memberWillErase === false && (await gone(Q.c)) && same(sq, [true, "sfo"]) && ru.memberWillErase === true && (await gone(U.c)) && eu.ok && same(su, [true, "---", true]), { rq, sq, ru, eu, su });

    // R2-2: คนที่เคยถูกรวมแล้วร้านเปิดกลับ = สมาชิกที่ยังใช้งาน (สายที่ต่อจากเขาก็เป็นของเขา) · คนที่ปิด/ถูกรวมอยู่ = ของคนที่ถูกลบ
    const V = await scene(); await P.crmContact.update({ where: { id: V.c.id }, data: { memberCustomerId: null } });
    const { ERASED_MEMBER_NAME } = (await import("@/lib/modules/party" as string)) as { ERASED_MEMBER_NAME: string };
    const into = async (status: string, mergedIntoId: string, name?: string, proof = false) => { n += 1; const c = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: name ?? `สาย ${status} ${n}`, status, mergedIntoId } }); if (proof) await P.memberActivity.create({ data: { tenantId: T, customerId: c.id, module: "member", type: "PDPA_ERASED", summary: "ลบข้อมูลส่วนบุคคลตามคำขอ PDPA" } }); return { id: c.id as string, R: await rec(O.CUSTOMER, c.id, V.cust.partyId) }; };
    const back = await into("ACTIVE", V.cust.id), held = await into("SUSPENDED", V.cust.id), his = await into("MERGED", back.id), shut = await into("CLOSED", V.cust.id, ERASED_MEMBER_NAME, true), deep = await into("MERGED", shut.id); // shut = ถูกลบไปก่อนจริง (CLOSED + ชื่อที่ระบบเขียนทับ + แถว PDPA_ERASED ที่ตัวลบสมาชิกเขียน)
    const own = await into("CLOSED", V.cust.id); // ร้านปิดบัญชีเอง ไม่เคยถูกลบ
    const under = await into("MERGED", own.id), typed = await into("CLOSED", V.cust.id, ERASED_MEMBER_NAME), anew = await into("CLOSED", V.cust.id, undefined, true); // รวมเข้าคนที่ร้านปิดเอง · ร้านพิมพ์ชื่อนี้เอง ไม่มีหลักฐานการลบ · ลบแล้วเปิดกลับใส่ชื่อใหม่แล้วปิดเอง
    const tv = new Date();
    await hist({ ...V, M: back.R }); await P.customer.update({ where: { id: V.cust.id }, data: { status: "CLOSED" } }); const evv = await ev(V); const keptAll = await Promise.all([back, held, his].map((x) => left(x.R))), lost = await Promise.all([V.M, shut.R, deep.R].map(left)), hb = (await histOf({ ...V, M: back.R })).length, cv = await clips(back.R, held.R, his.R, V.M, shut.R, deep.R);
    chk("C7.3-S5.12", "สมาชิกที่เคยถูกรวมแล้วเปิดกลับ/ระงับอยู่ (และคนที่รวมเข้าเขา): ลบคนที่เคยเก็บไว้ไม่ลบค่า ไฟล์ ประวัติของเขา · ตัวเทียบ: คนที่ถูกรวมจริง แม้ผ่านคนกลางที่ถูกลบไปก่อน = หาย", evv.ok && same(keptAll, ["sfo", "sfo", "sfo"]) && hb === 2 && same(lost, ["--o", "--o", "--o"]), { evv, keptAll, lost, hb });
    // R4-1 (ปิดหนี้ R3-1): แยกไม่ได้ว่ารวมถูกหรือรวมผิด ⇒ ข้าม + WARN ให้คนตัดสิน (ข้ามผิดลบตามทีหลังได้ ลบผิดกู้ไม่ได้)
    const kin = [own, under, typed, anew]; const kinLeft = await Promise.all(kin.map((x) => left(x.R))), kinClip = await clips(...kin.map((x) => x.R)); const vw = ((await P.opsEvent.findMany({ where: { tenantId: T, level: "WARN", source: "crm.privacy", createdAt: { gte: tv } } })) as Any[]).filter((w) => String(w.detail).includes(V.cust.id));
    chk("C7.3-S5.14", "คนในสายที่ร้านปิดบัญชีเอง (ไม่เคยถูกลบ) และคนที่รวมเข้าเขา · ชื่อเหมือนแต่ไม่มีหลักฐานการลบ · เคยลบแล้วมีข้อมูลใหม่: ค่าอ่อนไหว ไฟล์ ชื่อระเบียนอยู่ครบ · มี WARN รหัสล้วน ไม่มีชื่อ", evv.ok && kinLeft.every((x) => x === "sfo") && kinClip.every((x) => x === KEPT) && vw.length === 1 && [own, typed, anew].every((x) => String(vw[0].detail).includes(x.id)) && ![shut, deep, back, held].some((x) => String(vw[0].detail).includes(x.id)) && !/สาย |ลูกค้าที่ถูกลบ/.test(String(vw[0].detail)), { kinLeft, kinClip, vw });

    // R2-3: ช่องไม่ติดธง แต่อยู่ในส่วนที่ตั้งเป็นอ่อนไหว = จอปิดค่า ⇒ ต้องถูกลบด้วย (ค่า ไฟล์ ประวัติ)
    const W3 = await scene(); const Hr = await rec(O.HEALTH, W3.cust.id, W3.cust.partyId); for (const fieldId of [O.HEALTH.secret, O.HEALTH.open]) await P.customRecordValueHistory.create({ data: { tenantId: T, recordId: Hr.id, fieldId, oldValue: "เดิม", newValue: "ใหม่" } });
    await P.customer.update({ where: { id: W3.cust.id }, data: { status: "CLOSED" } }); const ew = await ev(W3); const hh = ((await P.customRecordValueHistory.findMany({ where: { recordId: Hr.id } })) as Any[]).map((x) => x.fieldId);
    chk("C7.3-S5.13", "ช่องธรรมดาในส่วนที่ตั้งเป็นอ่อนไหว: สมาชิกถูกลบ = ค่า ไฟล์ และประวัติหาย · ช่องในส่วนธรรมดาอยู่", ew.ok && (await left(Hr)) === "--o" && same(hh, [O.HEALTH.open]), { ew, left: await left(Hr), hh });

    // ── R5 (มติ 2 ม.ค. รอบ 6): ไฟล์แนบของระเบียนสมาชิก + ชื่อระเบียน — จับค่าไว้ในฉากข้างบนทีละจังหวะ ──
    chk("C7.3-S5.15", "สมาชิกถูกลบจริง (ขอผ่านผู้ติดต่อ · ลบจากหน้าสมาชิกทีหลัง · ได้รับอนุมัติ): ไฟล์แนบของระเบียนหายทั้งลิงก์ ทะเบียนไฟล์ และวัตถุในที่เก็บ · ชื่อระเบียนเป็นคำกลาง · ค่าทั่วไปยังอยู่ · สมาชิกอื่นที่ใช้ตัวตนร่วมและลูกค้าอีกระบบไม่โดน", same(cb, [GONE, KEPT, KEPT]) && same(ca1, [GONE, KEPT, KEPT]) && cd[1] === GONE && [sb.M, a1.M, hx.M].every((x) => x.endsWith("o")), { cb, ca1, cd, M: [sb.M, a1.M, hx.M] });
    chk("C7.3-S5.16", "สมาชิกยังไม่ถูกลบ = ไฟล์แนบและชื่อระเบียนของเขาอยู่ครบ: ผู้ขอลบสมาชิกไม่ได้ · รออนุมัติ · ถูกปฏิเสธ · ผู้ติดต่อไม่ได้ผูกสมาชิก · ผูกสมาชิกเดียวกันในอีกระบบ · ตัวลบผู้ติดต่อตามสมาชิกเอง · ตัวเทียบ: ระเบียนของผู้ติดต่อที่ถูกลบหายครบ", same(ca, [KEPT, KEPT, GONE]) && same(cw, [KEPT, KEPT]) && cd[0] === KEPT && same(cf, [KEPT, KEPT]) && same(cq, [KEPT, KEPT]) && same(ce, [KEPT]), { ca, cw, cd, cf, cq, ce });
    chk("C7.3-S5.17", "สายรวม: สมาชิกที่เปิดกลับ/ระงับ/รวมเข้าเขา = ไฟล์แนบและชื่ออยู่ครบ · คนที่ถูกลบและคนที่ถูกรวมเข้ามาจริง = หายครบ · เหตุการณ์ซ้ำ/พร้อมกัน = ผลเท่าเดิม", same(cv, [KEPT, KEPT, KEPT, GONE, GONE, GONE]) && many.every((x) => x.ok) && same(ca2, ca1), { cv, ca1, ca2 });
    chk("C7.3-S5.18", "ที่เก็บไฟล์ล้ม: ชื่อเป็นคำกลางแล้ว แต่ลิงก์+ทะเบียนไฟล์ยังอยู่ให้ลองใหม่ ตัวรับล้ม · ส่งใหม่ = หายครบ · ระเบียนของผู้ติดต่อที่ไม่ได้ผูกไม่โดน", !bad.ok && same(ck1, ["lab-", "lab-"]) && good.ok && same(ck2, [GONE, GONE, KEPT]), { bad, ck1, good, ck2 });
    // ร้านที่ไม่มีช่องอ่อนไหวเลยสักช่อง (ทางออกเร็วเดิมต้องไม่ข้ามไฟล์แนบ/ชื่อ) + เหตุการณ์ของร้านอื่นแตะไม่ได้
    const MB = (await createSystem(TB, "MEMBER", `สมาชิกข ${rand}`)).id as string; const cB = await P.customer.create({ data: { tenantId: TB, memberSystemId: MB, name: `สมาชิกร้านข ${rand}`, status: "CLOSED" } }); const oB = await P.customObject.create({ data: { tenantId: TB, systemId: SYSB, key: `ob${rand}`, label: "วัตถุ", labelPlural: "วัตถุ", parentType: "CUSTOMER", titleFieldKey: "t" } });
    const rB = await P.customRecord.create({ data: { tenantId: TB, systemId: SYSB, objectId: oB.id, parentType: "CUSTOMER", parentId: cB.id, title: "ระเบียน" } }); const RB = { id: rB.id as string, clip: await clipOn(TB, SYSB, rB.id) };
    for (const m of [P.memberField, P.memberSection]) await m.updateMany({ where: { tenantId: TB }, data: { sensitive: false } });
    const secretB = (await P.memberField.count({ where: { tenantId: TB, sensitive: true } })) + (await P.memberSection.count({ where: { tenantId: TB, sensitive: true } })); const evOn = (tenantId: string) => call(() => PRIV.onMemberErased({ tenantId, payload: { customerId: cB.id } }, deps)); const x1 = await evOn(T), cx1 = await clip(RB), x2 = await evOn(TB), cx2 = await clip(RB);
    chk("C7.3-S5.19", "ร้านที่ไม่มีช่องอ่อนไหวเลย: ไฟล์แนบและชื่อระเบียนยังหาย · เหตุการณ์ของร้านอื่นที่ถือรหัสสมาชิกนี้ = ไม่แตะ", secretB === 0 && x1.ok && cx1 === KEPT && x2.ok && cx2 === GONE, { secretB, x1, cx1, x2, cx2 });

    // ── R6 ──
    const die = (id: string) => P.customer.update({ where: { id }, data: { status: "CLOSED" } });
    const Y = await scene(); const Yb = await buddy(Y); const twinFile = await P.fileAsset.create({ data: { tenantId: T, kind: "ATTACHMENT", path: Y.M.clip.path, cdnUrl: `private://${Y.M.clip.path}`, contentType: "image/jpeg", bytes: 3 } }); await P.crmFileLink.create({ data: { tenantId: T, systemId: SYS, entityType: "RECORD", entityId: Yb.id, fileId: twinFile.id, name: "ใช้ร่วม.jpg", size: 3, mime: "image/jpeg" } });
    await die(Y.cust.id); const ey = await ev(Y); const cy = await clip(Y.M), twinLeft = [await P.fileAsset.count({ where: { id: twinFile.id } }), await P.crmFileLink.count({ where: { fileId: twinFile.id } })];
    chk("C7.3-S5.20", "วัตถุเดียวกันมีทะเบียนไฟล์อีกแถวของระเบียนคนอื่นใช้อยู่: ลบเฉพาะลิงก์+ทะเบียนของสมาชิกที่ถูกลบ · วัตถุ ทะเบียน และลิงก์ของอีกคนอยู่ครบ", ey.ok && cy === "--b-" && same(twinLeft, [1, 1]) && (await clip(Yb)) === KEPT, { ey, cy, twinLeft, Yb: await clip(Yb) });
    // ย้ายระเบียนไปให้สมาชิกอื่นขณะกำลังลบไฟล์ของช่อง (จังหวะที่ตัวลบที่เก็บถูกเรียกครั้งแรก) แล้วแนบไฟล์ใหม่
    const Z = await scene(); const other = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `รับย้าย ${rand}` } }); await die(Z.cust.id); let fresh: { id: string; path: string } | null = null;
    const ez = await ev(Z, { del: async (p: string) => { deleted.push(p); if (!fresh) { await P.customRecord.update({ where: { id: Z.M.id }, data: { parentId: other.id } }); fresh = await clipOn(T, SYS, Z.M.id); } } }); const zf = fresh as { id: string; path: string } | null;
    chk("C7.3-S5.21", "ระเบียนถูกย้ายไปสมาชิกอื่นระหว่างลบ: ไฟล์แนบเดิมและไฟล์ที่แนบหลังย้ายไม่ถูกลบ · ตัวรับไม่ล้ม", ez.ok && !!zf && (await clip(Z.M)) === "lab-" && (await P.crmFileLink.count({ where: { entityId: Z.M.id } })) === 2 && (await P.fileAsset.count({ where: { id: zf.id } })) === 1 && !deleted.includes(zf.path), { ez, zf, c: await clip(Z.M) });
    // เปลี่ยนช่องชื่อของวัตถุ = คำนวณชื่อทุกระเบียนใหม่ (ไว้ท้ายสุด เพราะแตะทุกฉาก) · A = ถูกลบผ่านตัวลบสมาชิกจริง · deep = ถูกรวมเข้าคนที่ถูกลบจริง
    const titleOf = async (r: { id: string }) => (await P.customRecord.findUnique({ where: { id: r.id } })).title as string; const NEUTRAL = shared.CRM_ERASED_RECORD_TITLE as string; await P.customRecord.update({ where: { id: Bb.id }, data: { title: NEUTRAL } }); // ชื่อตรงโดยบังเอิญของสมาชิกที่ยังอยู่
    const keyOf = async (o: (typeof O)["CUSTOMER"]) => (await P.customObject.findUnique({ where: { id: o.ob } })).key as string; const [kM, kC] = [await keyOf(O.CUSTOMER), await keyOf(O.CONTACT)]; const ups = [await call(() => CRM.objects.update(cx(), act("owner"), kM, { titleFieldKey: "open" })), await call(() => CRM.objects.update(cx(), act("owner"), kC, { titleFieldKey: "open" }))];
    const t1 = await Promise.all([A.M, deep.R, A.C, Ab, Bb].map(titleOf)); const ed = await call(() => CRM.objects.records.update(cx(), act("owner"), kM, A.M.id, { values: { open: "แก้ทีหลัง" } })); const ed2 = await call(() => CRM.objects.records.update(cx(), act("owner"), kM, Ab.id, { values: { open: "แก้ทีหลัง" } })); const t2 = await Promise.all([A.M, Ab].map(titleOf));
    chk("C7.3-S5.22", "เปลี่ยนช่องชื่อของวัตถุ/แก้ช่องชื่อ: ระเบียนของสมาชิก (และคนที่รวมเข้าเขา) กับผู้ติดต่อที่ถูกลบจริงยังเป็นคำกลาง · ตัวเทียบ: ระเบียนของสมาชิกที่ยังอยู่คำนวณใหม่ แม้ชื่อเดิมบังเอิญตรงคำกลาง", ups.every((x) => x.ok && !x.v.warning) && same(t1, [NEUTRAL, NEUTRAL, NEUTRAL, "ทั่วไป", "ทั่วไป"]) && ed.ok && ed2.ok && same(t2, [NEUTRAL, "แก้ทีหลัง"]), { ups, t1, ed, ed2, t2 });
  });

  await part("S5b", async () => {
    const ob = await P.customObject.create({ data: { tenantId: T, systemId: SYS, key: `od2${rand}`, label: "ของดีล", labelPlural: "ของดีล", parentType: "DEAL", titleFieldKey: "t" } }); const sec = await P.memberSection.create({ data: { tenantId: T, systemId: SYS, objectKey: ob.key, key: "s", label: "ส่วน" } }); const fd = await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec.id, objectKey: ob.key, key: "secret", label: "ลับ", type: "TEXT", sensitive: true } });
    const pipe = await P.crmPipeline.create({ data: { tenantId: T, systemId: SYS, name: `สายสอง ${rand}`, stages: { create: [{ tenantId: T, systemId: SYS, sortOrder: 0, name: "ใหม่", kind: "OPEN", probability: 10 }] } }, include: { stages: true } });
    const [c, other] = [await mk(), await mk()]; const moved = await P.crmDeal.create({ data: { tenantId: T, systemId: SYS, pipelineId: pipe.id, stageId: pipe.stages[0].id, contactId: other.id, title: "ดีลย้ายคน", valueSatang: 1, kind: "OPEN", collaboratorUserIds: [] } });
    const rec = async (parentId: string) => { const r = await P.customRecord.create({ data: { tenantId: T, systemId: SYS, objectId: ob.id, parentType: "DEAL", parentId, partyId: c.partyId, title: "ระเบียน" } }); await P.customRecordValue.create({ data: { tenantId: T, recordType: "CUSTOM", recordId: r.id, fieldId: fd.id, valueText: "ลับ" } }); return r.id as string; };
    const [lost, kept] = [await rec(`cqc${rand}gone`), await rec(moved.id)]; const t0 = new Date(); const r = await app("owner", "POST", ER(c.id), D); await run(new Date(Date.parse(r.data.eraseAfter) + 1000)); const has = async (id: string) => (await P.customRecordValue.count({ where: { recordId: id } })) as number; const warn = (await P.opsEvent.findMany({ where: { tenantId: T, level: "WARN", createdAt: { gte: t0 } } })) as Any[];
    chk("C7.3-S5.5", "ระเบียนที่ถือตัวตนของเขาแต่ดีลหายไปแล้ว = ลบค่าอ่อนไหว · ดีลย้ายไปเป็นของคนอื่น = ไม่ลบ แต่มี WARN (รหัสล้วน)", (await gone(c)) && (await has(lost)) === 0 && (await has(kept)) === 1 && warn.some((w) => String(w.detail).includes(kept)) && warn.every((w) => !`${w.message}${w.detail}`.includes(c.name)), { lost: await has(lost), kept: await has(kept), warn });
  });

  // ════════════════════════════ S6 ปุ่มเว็บ (server action จริง) ════════════════════════════
  await part("S6", async () => {
    const web = (k: string, contactId: string, x: Any = D) => inAction(who[k]!.cookie, `/app/sys/${SYS}/crm/contacts/${contactId}`, () => webActions.eraseContactAction(SYS, contactId, x)) as Promise<Any>;
    const c = await mk(); const t0 = Date.now(); const r = await web("owner", c.id); const [j] = await jobsOf(c.id); const r2 = await web("owner", c.id);
    chk("C7.3-S6.1", "กดลบบนเว็บ = คำขอรอ 7 วัน ไม่ลบทันที · ข้อความบอกวันลบและยกเลิกได้ถึง · กดซ้ำ = คำขอเดิม", r.ok === true && r.erased === false && r.counts === null && /ยังไม่ลบทันที/.test(r.message) && /ในระบบนี้/.test(r.message) && !/ทุกระบบ|ทั้งร้าน/.test(r.message) && /ยกเลิกได้ในแอป Lekha/.test(r.message) && j?.status === "QUEUED" && j.options.via === "WEB" && duesOf(t0, Date.now()).includes(j.options.dueAt) && (await intact(c)) && r2.ok && /คำขอเดิม/.test(r2.message) && (await jobsOf(c.id)).length === 1, { r, j, r2 });
    const cust = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `สมาชิกเว็บ ${rand}`, phone: `0899${rand.slice(0, 6).replace(/[a-f]/g, "2")}` } }); const L = await mk({ memberCustomerId: cust.id }); const lm = await web("mgr", L.id); const [jl] = await jobsOf(L.id);
    chk("C7.3-S6.2", "ผู้จัดการกดบนเว็บ: ลบสมาชิกตามไม่ได้เหมือนในแอป และข้อความบอกชัด · สมาชิกไม่ถูกแตะ", lm.ok && /จะไม่ถูกลบ/.test(lm.message) && jl.options.memberAllowed === false && (await P.customer.findUnique({ where: { id: cust.id } })).status === "ACTIVE", { lm, jl });
    const [q, hid] = [await mk(), await mk({ ownerUserId: who.owner!.id })]; const no = [await web("owner", q.id, { confirm: false, reason: WHY }), await web("sale", q.id), await web("del", hid.id), await web("owner", q.id, { confirm: true, reason: "ลบ" })];
    chk("C7.3-S6.3", "เว็บปฏิเสธเหมือนเดิม: ไม่ยืนยัน · ไม่มีคีย์ · มองไม่เห็น · เหตุผลสั้น — ไม่มีคำขอ", no.every((x) => x.ok === false && /[ก-๙]/.test(x.error)) && (await jobsOf(q.id)).length === 0 && (await jobsOf(hid.id)).length === 0, no);
    await run(new Date(Date.parse(j.options.dueAt) + 1000)); const r3 = await web("owner", c.id);
    chk("C7.3-S6.4", "หน้าเว็บที่เปิดค้างไว้หลังลบจริงแล้ว: กดอีก = กวาดซ้ำเหมือนเดิม ไม่มีคำขอใหม่ ไม่มีหลักฐานลบแถวที่สอง", (await gone(c)) && r3.ok === true && /ก่อนหน้านี้แล้ว/.test(r3.message) && (await jobsOf(c.id)).length === 1, r3);
    const f = await mk(), od = await mk(), er = await mk(); for (const x of [f, od, er]) await askAt("owner", x.id, new Date(Date.now() - 12 * DAY)); await P.crmImportJob.update({ where: { id: (await jobsOf(f.id))[0].id }, data: { status: "FAILED", error: "RETRY_EXHAUSTED" } }); await P.crmImportJob.update({ where: { id: (await jobsOf(er.id))[0].id }, data: { status: "RUNNING", leaseUntil: new Date(Date.now() + 600_000) } });
    const [mf, mo, me] = [await web("owner", f.id), await web("owner", od.id), await web("owner", er.id)]; const say = (x: Any) => String(x.ok ? x.message : x.error); const lies = (x: Any) => /จะถูกลบถาวรเช้ามืด|ถึงสิ้นวันที่/.test(say(x));
    chk("C7.3-S6.5", "กดลบซ้ำกับคำขอที่ไม่ปกติ: ล้มถาวร = บอกว่าลบไม่สำเร็จ ให้ยกเลิกในแอปแล้วขอใหม่ · เลยกำหนด = บอกว่ายังไม่ได้ลบ ระบบจะลองอีก · กำลังลบ = บอกตามจริง — ไม่มีข้อไหนสัญญาวันที่ที่ผ่านไปแล้ว · ล้ม/เลยกำหนดไม่อยู่ในกล่องสำเร็จ (ok: false)", same([mf.ok, mo.ok, me.ok], [false, false, true]) && /ลบไม่สำเร็จ/.test(say(mf)) && /ยกเลิก.*ขอลบใหม่/.test(say(mf)) && /ยังไม่ได้ลบ/.test(say(mo)) && /ลองอีก/.test(say(mo)) && /กำลังลบ/.test(me.message) && ![mf, mo, me].some(lies), { mf, mo, me });
    const pol = await P.approvalPolicy.create({ data: { tenantId: T, name: `member.erase web ${TAG}`, entityType: "member.erase", active: true, steps: { create: [{ tenantId: T, order: 1, approverRole: "OWNER" }] } } }); const cu = await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `สมาชิกอนุมัติ ${rand}`, phone: `0933${rand.slice(0, 6).replace(/[a-f]/g, "4")}` } }); const ap = await mk({ memberCustomerId: cu.id }); const ma = await web("owner", ap.id); await P.approvalPolicy.update({ where: { id: pol.id }, data: { active: false } });
    chk("C7.3-S6.6", "ร้านมีสายอนุมัติลบสมาชิก: ปุ่มเว็บบอกว่ายื่นลบสมาชิกและต้องอนุมัติก่อน ไม่บอกว่าจะถูกลบแน่", ma.ok && /อนุมัติ/.test(ma.message) && !/สมาชิกที่ผูกไว้จะถูกลบด้วย/.test(ma.message) && /เมื่อสมาชิกถูกลบ.*ทุกระบบ CRM ของร้าน/.test(ma.message), ma);

    // R2-1 + R2-6: ข้อความเรื่องสมาชิกตรงกับสิ่งที่จะเกิดจริง รวมกรณีที่ผูกเปลี่ยนคนระหว่างรอ
    const cu2 = async (x: string) => (await P.customer.create({ data: { tenantId: T, memberSystemId: MEM, name: `สมาชิก${x} ${rand}` } })).id as string; const [was, now] = [await cu2("เดิม"), await cu2("ใหม่")]; const sw = await mk({ memberCustomerId: was }); const w1 = await web("owner", sw.id);
    await P.crmContact.update({ where: { id: sw.id }, data: { memberCustomerId: now } }); const w2 = await web("owner", sw.id); const g2 = (await app("owner", "GET", `/contacts/${sw.id}`)).data?.erasure; const l2 = (await app("owner", "GET", `${EL}?contactId=${sw.id}`)).data?.items?.[0]; await P.crmContact.update({ where: { id: sw.id }, data: { memberCustomerId: was } }); const g3 = (await app("owner", "GET", `/contacts/${sw.id}`)).data?.erasure; await P.crmContact.update({ where: { id: sw.id }, data: { memberCustomerId: now } });
    // ผูกกลับคนเดิมแล้วลบจริง (ผู้ติดต่ออีกคน) · R3-2: คนที่ถูกรวมเข้ามาระหว่างรอผูกสมาชิกอีกคน = ลบเฉพาะคนที่จดไว้ตอนขอ
    const [b1, b2, p1, p2] = [await cu2("กลับ1"), await cu2("กลับ2"), await cu2("บาง1"), await cu2("บาง2")]; const bk = await mk({ memberCustomerId: b1 }), pt = await mk({ memberCustomerId: p1 }); await web("owner", bk.id); const w3 = await web("owner", pt.id);
    for (const m of [b2, b1]) await P.crmContact.update({ where: { id: bk.id }, data: { memberCustomerId: m } }); await mk({ memberCustomerId: p2, mergedIntoId: pt.id }); const w4 = await web("owner", pt.id);
    const last = Math.max(...(await Promise.all([bk, pt].map((x) => jobsOf(x.id)))).map(([x]) => Date.parse(x.options.dueAt))); const statusOf = async (id: string) => (await P.customer.findUnique({ where: { id } })).status as string;
    const [js1] = await jobsOf(sw.id); await run(new Date(Math.max(last, Date.parse(js1.options.dueAt)) + 1000)); const sb = [await statusOf(b1), await statusOf(b2)], sp = [await statusOf(p1), await statusOf(p2)]; const st = [(await P.customer.findUnique({ where: { id: was } })).status, (await P.customer.findUnique({ where: { id: now } })).status];
    chk("C7.3-S6.7", "ลบสมาชิกด้วย = บอกว่าผู้ติดต่อของสมาชิกคนนี้ในทุกระบบ CRM ถูกลบตาม · ผูกเปลี่ยนคนแล้วขอซ้ำ = บอกว่าข้อมูลสมาชิกจะไม่ถูกลบ (ปุ่มเว็บ · จอลูกค้า · รายการ) และไม่ถูกลบจริงทั้งสองคน · ผูกกลับคนเดิม = ลบคนเดิมจริง ไม่ลบอีกคน", w1.ok && /สมาชิกที่ผูกไว้จะถูกลบด้วย/.test(w1.message) && /เมื่อสมาชิกถูกลบ.*ทุกระบบ CRM ของร้าน/.test(w1.message) && w2.ok && /จะไม่ถูกลบตามคำขอนี้/.test(w2.message) && !/จะถูกลบด้วย|ทุกระบบ/.test(w2.message) && g2?.memberLinked === true && g2.memberWillErase === false && l2?.memberWillErase === false && g3?.memberWillErase === true && (await gone(sw)) && same(st, ["ACTIVE", "ACTIVE"]) && (await gone(bk)) && same(sb, ["CLOSED", "ACTIVE"]), { w1, w2, g2, l2, g3, st, sb });
    chk("C7.3-S6.8", "ในสายมีสมาชิกหลายคนแต่จะลบแค่คนที่ผูกตอนขอ: ขอครั้งแรกพูดตรง ๆ · ขอซ้ำหลังมีคนเพิ่ม = บอกว่าเฉพาะที่ผูกตั้งแต่ตอนขอ ไม่เหมารวม · ลบจริงแค่คนนั้น", /สมาชิกที่ผูกไว้จะถูกลบด้วย/.test(w3.message) && w4.ok && /เฉพาะสมาชิกที่ผูกไว้ตั้งแต่ตอนขอ/.test(w4.message) && /ผูกเพิ่มทีหลังจะไม่ถูกลบ/.test(w4.message) && !/ข้อมูลสมาชิกที่ผูกไว้จะถูกลบด้วย/.test(w4.message) && (await gone(pt)) && same(sp, ["CLOSED", "ACTIVE"]), { w3, w4, sp });
  });

  // ════════════════════════════ S7 ข้อต่ำของผู้ตรวจ ════════════════════════════
  await part("S7", async () => {
    const stuck = await mk(), due = await mk(); await askAt("owner", stuck.id, new Date(Date.now() - 30 * DAY)); await P.crmImportJob.update({ where: { id: (await jobsOf(stuck.id))[0].id }, data: { status: "FAILED", error: "RETRY_EXHAUSTED" } }); await askAt("owner", due.id, new Date(Date.now() - 9 * DAY));
    // ให้ทีมงานได้อีเมลแน่ ๆ ในรอบนี้ (ตัวจำกัดชั่วโมงละฉบับเป็นแถวกลางของฐาน QC — เลื่อนเวลาเดิมถอยไป ไม่ลบ)
    await P.opsAlertState.updateMany({ where: { source: "crm.privacy" }, data: { lastAlertAt: new Date(Date.now() - 2 * 3_600_000) } });
    const m0 = mailed.length, t0 = new Date(); process.env.OPS_ALERT_EMAIL = `${TAG}@qc.invalid`; hang = true; let s: Any = null; const started = Date.now();
    try { s = await Promise.race([run(new Date(), { deadline: Date.now() + 20_000 }), sleep(40_000).then(() => "ค้าง")]); } finally { hang = false; delete process.env.OPS_ALERT_EMAIL; }
    const ms = Date.now() - started; const ev = (await P.opsEvent.count({ where: { tenantId: T, level: "ERROR", source: "crm.privacy", createdAt: { gte: t0 } } })) as number;
    chk("C7.3-S7.1", "ผู้ให้บริการอีเมลรับสายแต่ไม่ตอบ: คืนนั้นยังลบคำขอที่ครบกำหนดได้ในงบ 20 วินาที · ยังลงเหตุการณ์ ERROR หนึ่งแถว · ตัวเทียบ: มีการส่งอีเมลที่ค้างจริง", s !== "ค้าง" && s?.erased === 1 && (await gone(due)) && mailed.length > m0 && ev === 1 && ms < 20_000, { s, ms, mails: mailed.length - m0, ev });
    const held = await mk({ ownerUserId: who.owner!.id }); const co = (await companies.createCompany(cx(), act("owner"), { name: `บริษัทพอร์ทัล ${rand}` })).company; await P.crmCompany.update({ where: { id: co.id }, data: { ownerUserId: who.port!.id } }); await companies.addContact(cx(), act("owner"), co.id, { contactId: held.id }); await app("owner", "POST", ER(held.id), D);
    const inv = (k: string) => call(() => portal.invite(cx(k), act(k), { companyId: co.id, contactId: held.id })); const [ip, io, see] = [await inv("port"), await inv("owner"), await app("port", "GET", `/contacts/${held.id}`)];
    chk("C7.3-S7.2", "เชิญพอร์ทัลโดยคนที่เห็นบริษัทแต่ไม่เห็นลูกค้าคนนั้น: ถูกปฏิเสธโดยไม่บอกว่ารอลบ · คนที่เห็นได้เหตุผลจริง", see.status === 404 && !ip.ok && ip.code === "VALIDATION" && !/รอลบ/.test(ip.msg ?? "") && !io.ok && /รอลบ/.test(io.msg ?? "") && (await P.crmPortalAccess.count({ where: { contactId: held.id } })) === 0, { see: why(see), ip, io });
  });
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("d2")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(4000); // งานปลุกคิวหลังเขียนรันแบบไม่รอ — ให้จบก่อนลบ
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (TENANTS.length > 0) {
    const inList = TENANTS.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE'`)) as Any[]).map((r) => r.table_name as string);
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let i = 0; i < 6 && left.length > 0; i++) {
      for (const id of TENANTS) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of TENANTS) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: TENANTS } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("D2-CLEAN", "เก็บกวาดครบ (ร้าน · คน · ทุกตารางที่มี tenantId)", left.length === 0 && tn === 0 && us === 0, `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC native CRM D2 =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
