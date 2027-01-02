// QC — รอบ 16: งานหลังร้านที่แตะมูลค่า จำกัดตามสาขาเสมอ (ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   G = จุดกลาง `mayHandleValue` · A = ปรับแต้ม · S = ยกเลิกตรา · R = ส่งมอบ/ยกเลิกการแลก/แลก · V = ยกเลิก voucher · T = ตั้งระดับ
//   L = ทางเก่าที่บังคับ actor · C = แก้ข้อมูลหน้าเดิม · P = ด่านทางแอป + รายการรอรับของ
//   H = สาขาสังกัด (ย้าย/แก้ไข/รวม) · D = ปุ่มแลกของหน้าเว็บ · Y = ออก/คืน voucher · คูปองรายคน · บัตรของขวัญ · ลบข้อมูล · แพ็กเกจ
//   รอบ 16ค: Z = ผูก/ถอดช่องทาง (แผงแชท · resolve · identities) · I = นำเข้าไฟล์ · E = ลบข้อมูลที่ลูกค้าขอไว้ก่อน · W = ปุ่มหน้าเว็บส่งคนกดจริง
// คู่กับชุดฐานจริง scripts/qc-member-branch-scope.mts · รัน: pnpm exec tsx scripts/qc-member-branch-scope-unit.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const fails: string[] = [];
let n = 0;
const chk = (id: string, name: string, ok: unknown, detail: unknown = "") => {
  n++;
  if (!ok) fails.push(id);
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ${(typeof detail === "string" ? detail : JSON.stringify(detail) ?? "").slice(0, 1400)}`}`);
};

// ═══ ฐานปลอม: ตาราง → แถว · รองรับเงื่อนไขที่บริการเหล่านี้ใช้จริง ═══
let T: Record<string, Any[]> = {};
let writes: string[] = [];
let ids = 0;
/** "ตาราง.คำสั่ง" ที่ให้ล้มเหมือนฐานมีปัญหา */
let BOOM = "";
const REL: Record<string, Record<string, [string, string]>> = {
  stampEvent: { progress: ["stampCardProgress", "progressId"] },
  stampCardProgress: { card: ["stampCard", "cardId"] },
  rewardRedemption: { reward: ["reward", "rewardId"] },
  chatConversationEvent: { conversation: ["chatConversation", "conversationId"] },
};
const isObj = (v: Any) => v && typeof v === "object" && !(v instanceof Date) && !Array.isArray(v);
const same = (a: Any, b: Any) => (a instanceof Date ? a.getTime() : (a ?? null)) === (b instanceof Date ? b.getTime() : (b ?? null));
const COND = ["in", "not", "gt", "gte", "lt", "lte", "notIn", "startsWith", "equals"];
const hit = (m: string, r: Any, w: Any): boolean => Object.entries(w ?? {}).every(([k, v]: [string, Any]) => {
  if (v === undefined) return true;
  if (k === "AND") return (Array.isArray(v) ? v : [v]).every((x: Any) => hit(m, r, x));
  if (k === "OR") return v.some((x: Any) => hit(m, r, x));
  if (k === "activities") return (T.memberActivity ?? []).some((x) => x.customerId === r.id && hit("memberActivity", x, v.some));
  const rel = REL[m]?.[k];
  if (rel) { const p = (T[rel[0]] ?? []).find((x) => x.id === r[rel[1]]); return !!p && hit(rel[0], p, v); }
  if (!isObj(v)) return same(r[k], v);
  if (Array.isArray(v.path)) return same(v.path.reduce((o: Any, x: string) => o?.[x], r[k]), v.equals); // ช่อง JSON
  if (v.mode === "insensitive") return typeof r[k] === "string" && r[k].toLowerCase() === String(v.equals ?? "\u0000").replace(/\\(.)/g, "$1").toLowerCase(); // ciEquals
  if (!Object.keys(v).some((x) => COND.includes(x))) return hit(m, r, v); // คีย์ผสมแบบ a_b
  return Object.entries(v).every(([o, x]: [string, Any]) => (o === "in" ? x.includes(r[k]) : o === "notIn" ? !x.includes(r[k]) : o === "not" ? !same(r[k], x) : o === "gt" ? r[k] > x : o === "gte" ? r[k] >= x : o === "lt" ? r[k] < x : o === "lte" ? r[k] <= x : o === "equals" ? same(r[k], x) : String(r[k]).startsWith(x)));
});
const out = (m: string, r: Any, a: Any): Any => {
  if (!r) return null;
  const o = { ...r };
  for (const [k, [t, fk]] of Object.entries(REL[m] ?? {})) { const p = (T[t] ?? []).find((x) => x.id === r[fk]); if (p && (a?.include?.[k] || a?.select?.[k])) o[k] = out(t, p, a.include?.[k] ?? a.select?.[k]); }
  return o;
};
const put = (r: Any, d: Any) => { for (const [k, v] of Object.entries(d ?? {}) as [string, Any][]) if (v !== undefined) r[k] = isObj(v) && "increment" in v ? (r[k] ?? 0) + v.increment : isObj(v) && "decrement" in v ? r[k] - v.decrement : v; return r; };
const table = (m: string) => new Proxy({}, { get: (_t, op: string) => async (a: Any = {}) => {
  const rows = (T[m] ??= []);
  const found = () => rows.filter((r) => hit(m, r, a.where));
  if (op === "findMany") return found().map((r) => out(m, r, a)).slice(0, a.take ?? 1e9);
  if (op.startsWith("find")) return out(m, found()[0], a);
  if (op === "count") return found().length;
  if (op === "aggregate") return { _sum: {}, _count: { _all: found().length } };
  if (op === "groupBy") return [];
  if (BOOM === `${m}.${op}`) throw new Error("ฐานล่ม");
  writes.push(`${m}.${op}`);
  const make = (d: Any) => { const r = put({ id: `n${++ids}`, createdAt: new Date(), updatedAt: new Date() }, d); rows.push(r); return r; };
  if (op === "create") return out(m, make(a.data), a);
  if (op === "createMany") return { count: a.data.map(make).length };
  if (op === "upsert") { const r = found()[0]; return r ? put(r, a.update) : make(a.create); }
  if (op.startsWith("delete")) { const f = found(); T[m] = rows.filter((r) => !f.includes(r)); return { count: f.length }; }
  if (op === "update") { const r = found()[0]; if (!r) throw new Error(`ไม่มีแถว ${m}`); return put(r, a.data); }
  if (op === "updateMany") { const f = found(); f.forEach((r) => put(r, a.data)); return { count: f.length }; }
  throw new Error(`ฐานปลอมไม่รู้จัก ${m}.${op}`);
} });
const fake: Any = new Proxy({}, { get: (_t, k: string) => (k === "then" ? undefined : k === "$extends" ? () => fake : k === "$queryRaw" || k === "$queryRawUnsafe" ? async (q: Any) => (String(q).includes('UPDATE "GiftCard"') ? [{ pinFailedCount: 1 }] : []) : k === "$executeRaw" || k === "$executeRawUnsafe" ? async () => 1 : k === "$transaction" ? async (f: Any) => (typeof f === "function" ? f(fake) : Promise.all(f)) : table(k)) });
(globalThis as Any).prisma = fake;
const { createHash } = await import("node:crypto");
const sha256 = (x: string) => createHash("sha256").update(x).digest("hex");
// server action ของหน้าเว็บ: ใส่คนล็อกอินปลอมแทน `requireTenant` (ของจริงอ่านคุกกี้) — ตัว action กับบริการเป็นของจริง
const { createRequire } = await import("node:module");
const { resolve } = await import("node:path");
const req = createRequire(import.meta.url);
let SESSION: Any = null;
const put_ = (f: string, exports: Any) => { req.cache[f] = { id: f, filename: f, path: resolve(f, ".."), loaded: true, exports, children: [], paths: [] } as never; };
put_(resolve(import.meta.dirname, "../src/lib/core/context.ts"), { requireTenant: async () => ({ user: { id: SESSION.userId }, active: { tenantId: "t", tenant: { id: "t" }, ...SESSION } }) });
put_(req.resolve("next/cache"), { revalidatePath: () => {}, revalidateTag: () => {} });
for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://none.invalid/none", DIRECT_URL: "postgresql://none.invalid/none", SESSION_SECRET: "x".repeat(40), SHARK_AI_MOCK: "1" })) process.env[k] = v;

// ═══ โลกทดสอบ: ร้านเดียว · ระบบสมาชิก sys (หลัก) + sys2 · สาขา ua ub uc ═══
const NOW = Date.now();
const reset = (allBranches = false, policy = false) => {
  writes = [];
  const c = (id: string, homeUnitId: string | null, memberSystemId = "sys") => ({ id, tenantId: "t", memberSystemId, homeUnitId, name: `ชื่อ ${id}`, memberCode: id, phone: null, email: null, marketingConsent: false, consentAt: null, partyId: "p", status: "ACTIVE", tierDefId: "tdOld" });
  const red = (id: string, customerId: string, redeemedUnitId: string | null, status = "PENDING") => ({ id, tenantId: "t", systemId: "rwd", rewardId: "rw", customerId, redeemedUnitId, status, pointsCost: 1, code: id, qrCode: `q-${id}`, expiresAt: new Date(NOW + 9e8), createdAt: new Date(NOW), updatedAt: new Date(NOW) });
  const ev = (id: string, progressId: string, unitId: string | null, byUserId = "someone", ago = 0, x: Any = {}) => ({ id, tenantId: "t", progressId, type: "ADD", refType: "MANUAL", refId: null, count: 1, unitId, byUserId, createdAt: new Date(NOW - ago), ...x });
  const v = (id: string, customerId: string, systemId = "sys", status = "ACTIVE") => ({ id, tenantId: "t", systemId, customerId, status, originRef: null, expiresAt: new Date(NOW + 9e8), usedRef: status === "USED" ? { saleId: "sale9" } : null });
  const gc = (number: string, saleId: string | null, ownerCustomerId: string, status = "ACTIVE", kind = "GIFT") => ({ id: `id-${number}`, tenantId: "t", systemId: "sys", number, kind, status, saleId, ownerCustomerId, balanceSatang: 5000, expiresAt: null, pinHash: sha256(`${number}:123456`), pinFailedCount: 0, pinLockedUntil: null });
  const sub = (id: string, customerId: string) => ({ id, tenantId: "t", systemId: "sys", customerId, planId: "plan", status: "ACTIVE" });
  T = {
    appSystem: [{ id: "sys", tenantId: "t", type: "MEMBER", settings: { member: { visibility: { allBranches } } } }, { id: "sys2", tenantId: "t", type: "MEMBER", settings: { member: { visibility: { allBranches } } } }],
    appSystemUnit: [...["ua", "ub", "uc"].flatMap((unitId) => [["MEMBER", "sys"], ["POINT", "pt"], ["REWARD", "rwd"], ["COUPON", "cpn"]].map(([type, systemId]) => ({ tenantId: "t", unitId, type, systemId }))), { tenantId: "t", unitId: "u2", type: "MEMBER", systemId: "sys2" }],
    businessUnit: ["ua", "ub", "uc"].map((id) => ({ id, tenantId: "t", name: id, status: "ACTIVE" })),
    customer: [c("mA", "ua"), c("mA2", "ua"), c("mB", "ub"), c("mVisit", "ub"), c("mNone", null), c("mSys2", "ua", "sys2")],
    memberActivity: [{ id: "a1", tenantId: "t", customerId: "mVisit", unitId: "ua", module: "pos" }],
    pointSettings: [{ tenantId: "t", satangPerPoint: 2500, active: true, expiryMode: "NEVER", expiryMonths: 12, adjustApprovalOver: 100, remindDays: [] }],
    pointBalance: ["mA", "mB", "mVisit", "mNone", "mSys2"].map((customerId) => ({ tenantId: "t", systemId: "pt", customerId, systemId_: 0, balance: 50 })),
    pointLedger: [["d-A", "mA"], ["d-B", "mB"], ["d-AB", "mA"], ["d-AB", "mB"]].map(([refId, customerId], i) => ({ id: `led${i}`, tenantId: "t", systemId: "pt", customerId, unitId: "ua", delta: 5, type: "EARN", refType: "PosSale", refId, lotId: null, idempotencyKey: `seed${i}`, createdAt: new Date(NOW) })),
    approvalPolicy: policy ? ["member.point.adjust", "member.tier.manual", "member.merge", "member.erase", "member.voucher.issue"].map((entityType) => ({ id: entityType, tenantId: "t", entityType, active: true, unitId: null, systemId: null, minAmountSatang: null, maxAmountSatang: null, steps: [{ order: 1, approverRole: "OWNER" }] })) : [],
    stampCard: [{ id: "card", tenantId: "t", systemId: "sys" }, { id: "card2", tenantId: "t", systemId: "sys2" }],
    stampCardProgress: [["pA", "mA"], ["pB", "mB"], ["pVisit", "mVisit"], ["pNone", "mNone"]].map(([id, customerId]) => ({ id, tenantId: "t", cardId: "card", customerId, stamps: 5, completedAt: null })).concat([{ id: "p2", tenantId: "t", cardId: "card2", customerId: "mSys2", stamps: 5, completedAt: null }]),
    stampEvent: [
      ev("eA", "pA", null), ev("eB", "pB", null), ev("eVisit", "pVisit", null), ev("eNone", "pNone", null), ev("eSys2", "p2", null), ev("eSys2ua", "p2", "ua"),
      ev("eBatA", "pB", "ua"), ev("eAatB", "pA", "ub"), ev("eOwnNow", "pB", null, "me", 30_000), ev("eOwnLate", "pB", null, "me", 121_000), ev("eOwnUsed", "pB", null, "me", 1_000, { count: 9 }),
      ev("eDone", "pB", null, "someone", 0, { type: "USE" }), ev("eSale", "pA", "ua", "x", 0, { refType: "SALE", refId: "sale1" }), ev("eSale2", "p2", "u2", "x", 0, { refType: "SALE", refId: "sale1" }),
    ],
    reward: [{ id: "rw", tenantId: "t", systemId: "rwd", name: "แก้ว", active: true, unitIds: [], tierDefIds: [], stock: 10, pointsCost: 0, stampsCost: null, stampCardId: null, pickupDays: 7, perMemberMonthly: null, startAt: null, endAt: null, kind: "ITEM" }],
    rewardRedemption: [red("rA", "mA", null), red("rB", "mB", null), red("rVisit", "mVisit", null), red("rNone", "mNone", null), red("rSys2", "mSys2", null), red("rBatA", "mB", "ua"), red("rAatB", "mA", "ub"), red("rBdone", "mB", null, "FULFILLED"), red("rBgone", "mB", null, "CANCELLED")],
    voucher: [v("vA", "mA"), v("vB", "mB"), v("vVisit", "mVisit"), v("vNone", "mNone"), v("vSys2", "mSys2", "sys2"), v("vBused", "mB", "sys", "USED"), v("vBgone", "mB", "sys", "CANCELLED"), v("uA", "mA", "sys", "USED"), v("uVisit", "mVisit", "sys", "USED"), v("uNone", "mNone", "sys", "USED"), v("uSys2", "mSys2", "sys2", "USED")],
    giftCard: [gc("GC-A", "gsA", "mB"), gc("GC-B", "gsB", "mA"), gc("GC-NONE", null, "mA"), gc("GC-SA", "gsA", "mB", "SUSPENDED"), gc("GC-SB", "gsB", "mA", "SUSPENDED"), gc("GC-SC", "gsA", "mA", "ACTIVE", "STORE_CREDIT")],
    posSale: [{ id: "gsA", tenantId: "t", unitId: "ua" }, { id: "gsB", tenantId: "t", unitId: "ub" }],
    giftCardSettings: [], coupon: [{ id: "cp", tenantId: "t", systemId: "cpn", code: "SALE", name: "ลด", type: "FIXED", valueSatang: 100, applicableUnitIds: [], active: true }],
    memberPlan: [{ id: "plan", tenantId: "t", systemId: "sys", name: "รายเดือน", priceSatang: 0, periodDays: 30, active: true }],
    memberSubscription: [sub("sA", "mA2"), sub("sB", "mB"), sub("sVisit", "mVisit"), sub("sNone", "mNone")],
    memberPrivacyRequest: [], membership: [{ tenantId: "t", userId: "boss" }], auditLog: [], outboxEvent: [], memberSection: [{ id: "sec", tenantId: "t", systemId: "sys", objectKey: "customer", key: "main", label: "หลัก", columns: 1, sortOrder: 0 }], memberField: [{ id: "fHome", tenantId: "t", systemId: "sys", objectKey: "customer", sectionId: "sec", sortOrder: 0, key: "homeUnitId", systemKey: "homeUnitId", isSystem: true, label: "สาขาหลัก", type: "LOOKUP", options: { target: "UNIT" }, archivedAt: null, required: false, unique: false, trackHistory: false }],
    memberTierDef: [{ id: "td", tenantId: "t", systemId: "sys", key: "gold", name: "ทอง", archivedAt: null, legacyTier: "GOLD" }, { id: "tdOld", tenantId: "t", systemId: "sys", key: "member", name: "ทั่วไป", archivedAt: null }],
    memberTierHistory: [], pointLot: [], user: [], approvalRequest: [], pointAdjustRequest: [],
  };
};
reset();

const vis = (await import("@/lib/modules/member/visibility")) as Any;
const adj = (await import("@/lib/modules/point/adjust")) as Any;
const pts = (await import("@/lib/modules/point/service")) as Any;
const point = (await import("@/lib/modules/point")) as Any;
const stamp = (await import("@/lib/modules/stamp")) as Any;
const rwd = (await import("@/lib/modules/reward")) as Any;
const rwdOld = (await import("@/lib/modules/reward/service")) as Any;
const voucher = (await import("@/lib/modules/voucher")) as Any;
const tiers = (await import("@/lib/modules/member/tiers")) as Any;
const members = (await import("@/lib/modules/member/service")) as Any;
const appL = (await import("@/lib/modules/member/api/app-loyalty")) as Any;
const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
const { mapError } = (await import("@/lib/api/respond")) as Any;
const profile = (await import("@/lib/modules/member/profile")) as Any;
const list_ = (await import("@/lib/modules/member/list")) as Any;
const importer = (await import("@/lib/modules/member/import")) as Any;
const privacy = (await import("@/lib/modules/member/privacy")) as Any;
const subs = (await import("@/lib/modules/member/subscription")) as Any;
const gift = (await import("@/lib/modules/giftcard")) as Any;
const rewardActions = (await import("@/lib/modules/reward/reward-actions")) as Any;
const privacyActions = (await import("@/lib/modules/member/privacy-actions")) as Any;
const { memberActorForKey } = (await import("@/lib/modules/member/api/actor")) as Any;

const perm = { "member.*": true };
const FREE: Record<string, Any> = {
  เจ้าของ: { userId: "boss", role: "OWNER", unitAccess: ["ua"], permissions: {} },
  "ไม่จำกัด *": { userId: "mgr", role: "MANAGER", unitAccess: ["*"], permissions: perm },
  "ไม่จำกัด []": { userId: "stf", role: "STAFF", unitAccess: [], permissions: perm },
  "คีย์ API": memberActorForKey({ keyId: "k", scopes: ["member.*"], createdById: "boss" }),
};
const A = { userId: "me", role: "MANAGER", unitAccess: ["ua"], permissions: perm };
const staffA = { ...A, role: "STAFF" };
const ctx = { tenantId: "t", systemId: "sys", actorUserId: "me" };
const pctx = { tenantId: "t", systemId: "pt", memberSystemId: "sys", actorUserId: "me" };
const rctx = { tenantId: "t", systemId: "rwd", memberSystemId: "sys", pointSystemId: "pt", actorUserId: "me" };
type Out = { ok: boolean; status: number; msg: string; val?: Any };
const run = async (f: () => Promise<Any>): Promise<Out> => { try { return { ok: true, status: 200, msg: "", val: await f() }; } catch (e) { return { ok: false, status: mapError(e).status, msg: mapError(e).message_th }; } };
const must = (f: Any, name: string): Any => { if (typeof f !== "function") throw new Error(`ยังไม่มีฟังก์ชัน ${name}`); return f; };
const section = async (id: string, f: () => Promise<void>) => { try { await f(); } catch (e) { chk(`${id}.X`, "หมวดนี้รันไม่จบ", false, (e as Error).stack ?? String(e)); } };

console.log("\n── G จุดกลาง mayHandleValue ──");
await section("G", async () => {
  const may = must(vis.mayHandleValue, "mayHandleValue");
  const bad: string[] = [];
  let cases = 0;
  for (const sw of [false, true]) {
    reset(sw);
    for (const [who, a] of [...Object.entries(FREE), ["จำกัด ก", staffA], ["ผู้จัดการจำกัด ก", A]] as [string, Any][]) {
      for (const m of ["mA", "mB", "mVisit", "mNone", "mSys2", "ghost"]) for (const u of ["ua", "ub", null, undefined]) {
        cases++;
        const want = who in FREE ? true : u ? u === "ua" : m === "mA";
        const got = await may(ctx, a, { customerId: m, ...(u === undefined ? {} : { recordUnitId: u }) });
        if (got !== want) bad.push(`${who}/${m}/${u}/สวิตช์${sw} ได้ ${got}`);
      }
    }
  }
  chk("G.1", `ตาราง ${cases} กรณี: ไม่จำกัดสาขา = ได้เสมอ · จำกัด = สาขาของรายการ หรือสาขาสังกัด (ไม่นับเคยซื้อ · ไม่มีสังกัด/คนละระบบ = ไม่ได้) · สวิตช์ไม่มีผล`, bad.length === 0, bad);
});

/** งานหนึ่งอย่าง × เป้าหมาย: ไม่ได้ = 404 ข้อความเท่า "ไม่มีจริง" + ไม่มีการเขียน · ได้ = มีการเขียน */
const table6 = async (id: string, what: string, act: (a: Any, target: string) => Promise<Any>, t: { ok: string[]; no: string[]; ghost: string; free: string[]; otherSystem?: string[] }) => section(id, async () => {
  const bad: string[] = [];
  for (const sw of [false, true]) for (const policy of [false, true]) {
    reset(sw, policy);
    const ghost = await run(() => act(A, t.ghost));
    if (ghost.status !== 404) bad.push(`ไม่มีจริง → ${ghost.status} ${ghost.msg}`);
    for (const x of t.no) { reset(sw, policy); const r = await run(() => act(A, x)); if (r.status !== 404 || r.msg !== ghost.msg || writes.length) bad.push(`จำกัด ก × ${x} สวิตช์${sw}: ${r.status} ${r.msg} เขียน ${writes}`); }
    for (const x of t.ok) { reset(sw, policy); const r = await run(() => act(A, x)); if (!r.ok || !writes.length) bad.push(`จำกัด ก × ${x} ต้องได้: ${r.status} ${r.msg}`); }
    for (const [who, a] of Object.entries(FREE)) {
      for (const x of t.free) { reset(sw, policy); const r = await run(() => act(a, x)); if (!r.ok || !writes.length) bad.push(`${who} × ${x} ต้องได้: ${r.status} ${r.msg}`); }
      for (const x of t.otherSystem ?? []) { reset(sw, policy); const r = await run(() => act(a, x)); if (r.status !== 404 || writes.length) bad.push(`${who} × ${x} (ระบบสมาชิกอื่น): ${r.status} ${r.msg} เขียน ${writes}`); }
    }
  }
  chk(`${id}.1`, `${what}: นอกสาขา = "ไม่พบ" ข้อความเท่าของที่ไม่มีจริง ไม่มีการเขียน/คำขออนุมัติ · ในสาขา/ไม่จำกัดสาขา = ได้ · สวิตช์เปิดปิดเท่ากัน${t.otherSystem ? " · ระบบสมาชิกอื่นในร้านเดียวกัน = ไม่พบแม้เจ้าของ" : ""}`, bad.length === 0, bad);
});

const memberTargets = { ok: ["mA"], no: ["mB", "mVisit", "mNone", "mSys2"], ghost: "ghost", free: ["mA", "mB", "mVisit", "mNone"], otherSystem: ["mSys2"] };
console.log("\n── A ปรับแต้ม · T ตั้งระดับ ──");
await table6("A", "ปรับแต้มมือ (ในเพดาน)", (a, m) => adj.adjustWithApproval(pctx, a, { customerId: m, delta: 5, reason: "ทดสอบ" }), memberTargets);
await table6("A2", "ปรับแต้มเกินเพดาน (เข้าสายอนุมัติ)", (a, m) => adj.adjustWithApproval(pctx, a.role === "STAFF" ? { ...a, role: "MANAGER" } : a, { customerId: m, delta: 500, reason: "ทดสอบ" }), memberTargets);
await section("A3", async () => {
  reset();
  const [far, ghost] = [await run(() => adj.adjustWithApproval(pctx, staffA, { customerId: "mB", delta: 500, reason: "x" })), await run(() => adj.adjustWithApproval(pctx, staffA, { customerId: "ghost", delta: 500, reason: "x" }))];
  chk("A3.1", "พนักงานเกินเพดาน กับคนนอกสาขา → ไม่พบ (ไม่ใช่ข้อความเพดาน)", far.status === 404 && far.msg === ghost.msg, [far, ghost]);
  reset();
  const { memberSystemId: _drop, ...bare } = pctx;
  const [ok, other] = [await run(() => adj.adjustWithApproval(bare, FREE["เจ้าของ"], { customerId: "mB", delta: 5, reason: "x" })), await run(() => adj.adjustWithApproval(bare, FREE["เจ้าของ"], { customerId: "mSys2", delta: 5, reason: "x" }))];
  chk("A3.2", "ผู้เรียกไม่บอกระบบสมาชิก: หาจากสาขาที่ผูกกับระบบแต้ม · คนของระบบอื่น = ไม่พบ", ok.ok && other.status === 404, [ok, other]);
  const rev = must(point.reverseDocumentAs, "reverseDocumentAs");
  const r = async (a: Any, refId: string) => { reset(); return run(() => rev(pctx, a, { refType: "PosSale", refId, idempotencyKey: `x-${refId}` })); };
  const [mine, hers, both, none] = [await r(A, "d-A"), await r(A, "d-B"), await r(A, "d-AB"), await r(A, "ไม่มี")];
  chk("A3.3", "กลับแต้มของเอกสาร: ทุกคนในเอกสารต้องสังกัดสาขาตน · มีคนสาขาอื่นปน/ไม่มีเอกสาร = ไม่พบเหมือนกัน", mine.val?.reversed === 1 && [hers, both, none].every((x) => x.status === 404 && x.msg === none.msg), [mine, hers, both, none]);
  const [o1, o2] = [await r(FREE["เจ้าของ"], "d-AB"), await r(FREE["คีย์ API"], "ไม่มี")];
  chk("A3.4", "กลับแต้มของเอกสาร: เจ้าของ/คีย์ API ได้ผลเดิม (ไม่มีเอกสาร = 0)", o1.val?.reversed === 2 && o2.val?.reversed === 0, [o1, o2]);
});
await table6("T", "ตั้งระดับด้วยมือ", (a, m) => tiers.setManualTier(ctx, a, m, { tierDefId: "td", reason: "ทดสอบ" }), memberTargets);

console.log("\n── S ยกเลิกตรา ──");
await table6("S", "ยกเลิกตรา", (a, e) => stamp.voidStampEvent(ctx, a, { eventId: e }), { ok: ["eA", "eBatA"], no: ["eB", "eVisit", "eNone", "eAatB", "eDone", "eSys2", "eSys2ua"], ghost: "ghost", free: ["eA", "eB", "eAatB", "eBatA", "eNone"], otherSystem: ["eSys2", "eSys2ua"] });
await section("S2", async () => {
  const own = async (e: string, a: Any = { ...staffA, permissions: { "member.loyalty.stamp": true } }) => { reset(); return run(() => stamp.voidOwnStamp(ctx, a, { eventId: e })); };
  const [fresh, late, other, sys2, none, near] = [await own("eOwnNow"), await own("eOwnLate"), await own("eB"), await own("eSys2"), await own("ghost"), await own("eA")];
  chk("S2.1", "ตราที่กดเองใน 2 นาที: ย้อนได้แม้ลูกค้าสังกัดสาขาอื่น · เลยเวลา = 403 · ของคนอื่นนอกสาขา/ระบบสมาชิกอื่น = ไม่พบ เท่ากับไม่มีจริง · ของคนอื่นในสาขา = 403 (จอบอกให้ตามผู้จัดการ)", fresh.ok && late.status === 403 && [other, sys2, none].every((x) => x.status === 404 && x.msg === none.msg) && near.status === 403, [fresh, late, other, sys2, none, near]);
  const mgr = async (e: string) => { reset(); return run(() => stamp.voidStampEvent(ctx, A, { eventId: e })); };
  const [m1, m2, m3] = [await mgr("eOwnNow"), await mgr("eOwnLate"), await mgr("eOwnUsed")];
  chk("S2.2", "ผู้จัดการสาขา ก กดเองเมื่อกี้ให้ลูกค้าสาขา ข (ไม่ได้บอกสาขา) → ย้อนได้ · เลย 2 นาที = ไม่พบ · ตราถูกใช้แล้ว = 409", m1.ok && m2.status === 404 && m3.status === 409, [m1, m2, m3]);
  reset();
  const vs = await stamp.voidStampsForSale(ctx, { saleId: "sale1" });
  chk("S2.3", "ยกเลิกบิล (งานอัตโนมัติ) ยังยกเลิกตราของบิลครบทุกระบบสมาชิกเหมือนเดิม", vs.voided === 2, vs);
});

console.log("\n── R ส่งมอบ / ยกเลิกการแลก / แลก ──");
const redT = { ok: ["rA", "rBatA"], no: ["rB", "rVisit", "rNone", "rAatB", "rSys2", "rBdone", "rBgone"], ghost: "ghost", free: ["rA", "rB", "rAatB", "rBatA", "rNone"] };
await table6("R", "ส่งมอบของรางวัล", (a, r) => rwd.fulfilV2(rctx, a, { redemptionId: r, unitId: "ua" }), redT);
await table6("R2", "ยกเลิกการแลก", (a, r) => rwd.cancelV2(rctx, a, { redemptionId: r, reason: "ทดสอบ" }), redT);
await section("R3", async () => {
  reset();
  const [u1, u2, w] = [await run(() => rwd.fulfilV2(rctx, A, { redemptionId: "rA", unitId: "ub" })), await run(() => rwd.fulfilV2(rctx, A, { redemptionId: "rA", unitId: "" })), writes.length];
  const pos = { userId: "cashier", role: "STAFF", unitAccess: [], permissions: { "member.customer.read": true, "member.loyalty.fulfil": true } }; // รูปเดียวกับ pos/register-member.ts delegatedActor
  const viaPos = await run(() => rwd.fulfilV2(rctx, pos, { redemptionId: "rB", unitId: "ua" }));
  chk("R3.1", "อ้างสาขาที่ไม่ได้ดูแล/ไม่บอกสาขา → 404 ไม่เปลี่ยน · หน้าขาย (ผู้กระทำแทน) ส่งมอบใบของสาขาอื่นได้", u1.status === 404 && u2.status === 404 && w === 0 && viaPos.ok, [u1, u2, w, viaPos]);
  const unitOf = async (a: Any, unitId?: string | null) => { reset(true); const r = await run(() => rwd.redeemV2(rctx, a, { rewardId: "rw", customerId: "mB", ...(unitId === undefined ? {} : { unitId }), idempotencyKey: "k" })); return r.ok ? (T.rewardRedemption!.find((x) => x.id === r.val.redemptionId)!.redeemedUnitId ?? null) : r.msg; };
  const got = [await unitOf(A, "ua"), await unitOf(A), await unitOf({ ...A, unitAccess: ["ua", "uc"] }), await unitOf(FREE["เจ้าของ"]), await unitOf(FREE["คีย์ API"], "ub"), await unitOf({ userId: "", role: "CUSTOMER", unitAccess: [], permissions: {}, customerId: "mB" })];
  chk("R3.2", "บันทึกสาขาที่แลก: ที่ส่งมา → สาขาเดียวที่ดูแล → ว่าง (ไม่ใส่สาขาสังกัดของสมาชิกแทน) · ลูกค้าแลกเอง = ว่าง", JSON.stringify(got) === JSON.stringify(["ua", "ua", null, null, "ub", null]), got);
});

console.log("\n── V voucher ──");
await table6("V", "ยกเลิก voucher", (a, v) => voucher.cancel(ctx, a, { voucherId: v, reason: "ทดสอบ" }), { ok: ["vA"], no: ["vB", "vVisit", "vNone", "vSys2", "vBused", "vBgone"], ghost: "ghost", free: ["vA", "vB", "vVisit", "vNone"], otherSystem: ["vSys2"] });

console.log("\n── L ทางเก่า (บังคับ actor) ──");
await table6("L", "ปรับแต้มทางเก่า", (a, m) => must(pts.adjustPointsAs, "adjustPointsAs")({ tenantId: "t", systemId: "pt", customerId: m, delta: 5, idempotencyKey: `l-${++ids}` }, a), memberTargets);
const soft = (f: () => Promise<Any>) => async () => { const r = await f(); if (!r.ok) throw new Error(r.reason); return r; };
await table6("L2", "ส่งมอบทางเก่า", (a, r) => soft(() => must(rwdOld.fulfillRedemptionAs, "fulfillRedemptionAs")("t", "rwd", r, a))(), { ...redT, free: ["rA", "rB", "rAatB", "rSys2"] });
await table6("L3", "ยกเลิกการแลกทางเก่า", (a, r) => soft(() => must(rwdOld.cancelRedemptionAs, "cancelRedemptionAs")("t", "rwd", r, a))(), { ...redT, free: ["rA", "rB", "rAatB", "rSys2"] });
await section("L4", async () => {
  const redeem = must(rwdOld.redeemAs, "redeemAs");
  const go = async (sw: boolean, a: Any, customerId: string) => { reset(sw); T.reward![0].pointsCost = 1; const r = await redeem({ tenantId: "t", rewardSystemId: "rwd", pointSystemId: "pt", rewardId: "rw", customerId }, a); return r.ok ? (T.rewardRedemption!.at(-1)!.redeemedUnitId ?? null) : `ไม่ได้ ${writes.length} ${r.reason}`; };
  const [near, visit, far0, far1, ghost, boss, sys] = [await go(false, A, "mA"), await go(false, A, "mVisit"), await go(false, A, "mB"), await go(true, A, "mB"), await go(false, A, "ghost"), await go(false, FREE["เจ้าของ"], "mB"), await go(false, { system: "ทดสอบ" }, "mB")];
  chk("L4.1", "แลกทางเก่า = งานเคาน์เตอร์ ตามสวิตช์เดิม (ปิด = คนสาขาอื่นไม่พบ · เปิด = ได้) · บันทึกสาขาที่แลก", near === "ua" && visit === "ua" && far1 === "ua" && String(far0).startsWith("ไม่ได้ 0") && far0 === ghost && boss === null && sys === null, [near, visit, far0, far1, ghost, boss, sys]);
  reset();
  const s = { system: "ทดสอบ" };
  const all = [await run(() => pts.adjustPointsAs({ tenantId: "t", systemId: "pt", customerId: "mB", delta: 5, idempotencyKey: "s1" }, s)), await run(() => rwdOld.fulfillRedemptionAs("t", "rwd", "rB", s)), await run(() => rwdOld.cancelRedemptionAs("t", "rwd", "rAatB", s))];
  const at = async (a: Any, unitId?: string) => { reset(true); T.reward![0].pointsCost = 1; const r = await redeem({ tenantId: "t", rewardSystemId: "rwd", pointSystemId: "pt", rewardId: "rw", customerId: "mA", ...(unitId ? { unitId } : {}) }, a); return r.ok ? T.rewardRedemption!.at(-1)!.redeemedUnitId ?? null : `ไม่ได้ ${writes.length}`; };
  const units = [await at(A, "ua"), await at(A, "ub"), await at({ ...A, unitAccess: ["ua", "uc"] }, "uc"), await at({ ...A, unitAccess: ["ua", "uc"] }), await at(FREE["เจ้าของ"], "ub"), await at({ system: "ทดสอบ" }, "ub")];
  chk("L4.3", "แลกทางเก่าโดยอ้างสาขาที่ไม่ได้ดูแล → ไม่ได้ ไม่เขียน · สาขาที่ดูแล/เจ้าของ/งานของระบบ = บันทึกตามที่บอก", JSON.stringify(units) === JSON.stringify(["ua", "ไม่ได้ 0", "uc", null, "ub", "ub"]), units);
  const cancel0 = async (stamps: boolean) => { reset(); const r = T.rewardRedemption!.find((x) => x.id === "rA")!; r.pointsCost = 0; if (stamps) T.stampEvent!.push({ id: "use", tenantId: "t", progressId: "pA", type: "USE", count: 3, refType: "REWARD", refId: "rA", idempotencyKey: "reward:rA", createdAt: new Date(NOW) }); const x = await rwdOld.cancelRedemptionAs("t", "rwd", "rA", FREE["เจ้าของ"]); return [x.ok, T.rewardRedemption!.find((y) => y.id === "rA")!.status, T.reward![0].stock, T.pointLedger!.length - 4, x.reason ?? ""]; };
  const [free0, withStamps] = [await cancel0(false), await cancel0(true)];
  chk("L4.4", "ยกเลิกทางเก่า ของรางวัล 0 แต้ม: ยกเลิกได้ คืนสต็อก ไม่มีรายการแต้ม · ใบที่ตัดตราไป = ไม่ยกเลิกเงียบ ๆ (ทางนี้คืนตราไม่ได้) บอกให้ไปหน้ารับของ", free0[0] === true && free0[1] === "CANCELLED" && free0[2] === 11 && free0[3] === 0 && withStamps[0] === false && String(withStamps[4]).includes("ตรา"), [free0, withStamps]);
  reset();
  chk("L4.2", "งานของระบบ ({ system }) ไม่ถูกจำกัดสาขา", all.every((x) => x.ok && x.val.ok !== false), all);
});

console.log("\n── C หน้าเดิม /app/members/[id] ──");
await section("C", async () => {
  const save = async (a: Any, id: string, sw = false) => { reset(sw); const r = await run(() => members.updateCustomer({ tenantId: "t" }, a, id, { name: "ใหม่" })); return { ...r, saved: T.customer!.some((c) => c.name === "ใหม่") }; };
  const [near, visit, far, farOn, ghost, boss] = [await save(A, "mA"), await save(A, "mVisit"), await save(A, "mB"), await save(A, "mB", true), await save(A, "ghost"), await save(FREE["เจ้าของ"], "mB")];
  chk("C.1", "แก้ข้อมูลหน้าเดิม: กฎเดียวกับ updateMember (สังกัดสาขาตน) · สาขาอื่น/แค่เคยใช้บริการ = ไม่พบแม้สวิตช์เปิด · เจ้าของได้", near.saved && boss.saved && [visit, far, farOn].every((x) => !x.ok && !x.saved && x.msg === ghost.msg), [near, visit, far, farOn, ghost, boss]);
});

console.log("\n── P ทางแอป ──");
await section("P", async () => {
  const api = (a: Any) => ({ kind: "user", via: "app", module: "member", tenantId: "t", systemId: "sys", userId: a.userId, keyName: "แอป", scopes: [], membership: { role: a.role, unitAccess: a.unitAccess, permissions: a.permissions }, can: (k: string) => a.role === "OWNER" || a.permissions["member.*"] === true || a.permissions[k] === true });
  const g = async (guard: string, a: Any, id: string, sw = true, input: Any = {}) => { reset(sw); return run(() => must(appL[guard], guard)({ actor: api(a), params: { id }, input })); };
  const bad: string[] = [];
  for (const sw of [false, true]) for (const [guard, no, ok] of [["stampVoidGuard", ["eB", "eVisit", "eAatB", "eSys2"], ["eA", "eBatA", "eOwnNow"]], ["fulfilGuard", ["rB", "rVisit", "rAatB", "rBdone"], ["rA", "rBatA"]], ["cancelGuard", ["rB", "rVisit", "rAatB", "rBgone"], ["rA", "rBatA"]]] as [string, string[], string[]][]) {
    const ghost = await g(guard, A, "ghost", sw);
    for (const x of no) { const r = await g(guard, A, x, sw); if (r.status !== 404 || r.msg !== ghost.msg) bad.push(`${guard} ${x} ${sw}: ${r.status} ${r.msg}`); }
    for (const x of ok) { const r = await g(guard, A, x, sw); if (!r.ok) bad.push(`${guard} ${x} ${sw} ต้องผ่าน: ${r.msg}`); const b = await g(guard, FREE["เจ้าของ"], x, sw, { unitId: "ua" }); if (!b.ok) bad.push(`${guard} เจ้าของ ${x}: ${b.msg}`); }
  }
  chk("P.1", "ด่านก่อนแถวกันซ้ำ (ยกเลิกตรา · ส่งมอบ · ยกเลิกการแลก) ถามกฎเดียวกับบริการ · ไม่พบ = ข้อความเดียวกับไม่มีจริง", bad.length === 0, bad);
  const stamper = { ...staffA, permissions: { "member.loyalty.stamp": true } };
  const [mine, hers, inBranch] = [await g("stampVoidGuard", stamper, "eOwnNow", false), await g("stampVoidGuard", stamper, "eB", false), await g("stampVoidGuard", stamper, "eA", false)];
  chk("P.2", "คนที่มีแค่สิทธิ์ประทับ: ตราที่กดเองเมื่อกี้ผ่านด่านแม้ลูกค้าสาขาอื่น (สวิตช์ปิด) · ตราของคนอื่นนอกสาขา = ไม่พบ · ในสาขา = ให้บริการตอบ 403", mine.ok && hers.status === 404 && inBranch.ok, [mine, hers, inBranch]);
  const list = async (a: Any, sw: boolean, f: Any = {}) => { reset(sw); return (await rwd.listRedemptionsV2(rctx, { visibleTo: a, ...f })).map((r: Any) => r.id).sort().join(" "); };
  const [offP, onP, on, boss] = [await list(A, false, { status: "PENDING" }), await list(A, true, { status: "PENDING" }), await list(A, true), await list(FREE["เจ้าของ"], true, { status: "PENDING" })];
  chk("P.3", "รายการรอรับของ: มีเฉพาะใบที่คนนี้กดส่งมอบได้ (สวิตช์เปิดก็ไม่โชว์ใบสาขาอื่น) · ใบที่จบแล้วยังตามการมองเห็นเดิม · เจ้าของเห็นครบ", offP === "rA" && onP === "rA rBatA" && on === "rA rBatA rBdone rBgone" && boss === "rA rAatB rB rBatA rNone rVisit", [offP, onP, on, boss]);
  const op = (id: string) => MEMBER_OPS.find((o: Any) => o.id === id);
  const confirm = (a: Any) => ({ ...api(a), via: undefined });
  reset(true);
  const f = await run(() => op("rewards.fulfil").handler({ actor: confirm({ ...A, unitAccess: ["uc"], permissions: perm }), params: { id: "rA" }, input: {} }));
  T.customer!.find((c) => c.id === "mA")!.homeUnitId = "uc";
  const f2 = await run(() => op("rewards.fulfil").handler({ actor: confirm({ ...A, unitAccess: ["uc"] }), params: { id: "rA" }, input: {} }));
  const row = T.rewardRedemption!.find((x) => x.id === "rA");
  chk("P.4", "ข้อเสนอ AI ที่คนกดยืนยัน (ไม่บอกสาขา): นอกสาขา = ไม่พบ · ในสาขา = บันทึกสาขาเดียวที่คนนั้นดูแล ไม่ใช่สาขาแรกของร้าน", f.status === 404 && f2.ok && row.fulfilledUnitId === "uc", [f, f2, row]);
});

console.log("\n── H สาขาสังกัด: แก้ไข · ย้าย · รวม ──");
const api = (a: Any) => ({ kind: "user", via: undefined, module: "member", tenantId: "t", systemId: "sys", userId: a.userId, keyName: "ข้อเสนอ", scopes: [], membership: { role: a.role, unitAccess: a.unitAccess, permissions: a.permissions }, can: () => true });
const call = (id: string, a: Any, params: Any, input: Any) => MEMBER_OPS.find((o: Any) => o.id === id).handler({ actor: api(a), params, input, idempotencyKey: `u-${++ids}` });
await table6("H", "แก้ข้อมูลสมาชิก (members.update)", (a, m) => call("members.update", a, { id: m }, { ownerUserId: "boss" }), memberTargets);
await table6("H2", "ระงับสมาชิก", (a, m) => profile.setStatus(ctx, a, m, "SUSPENDED", "ทดสอบ"), memberTargets);
await table6("H3", "ตั้งผู้ดูแลสมาชิก", (a, m) => profile.setOwner(ctx, a, m, "boss"), memberTargets);
await section("H4", async () => {
  const move = async (a: Any, m: string, input: Any) => { reset(); const was = T.customer!.find((c) => c.id === m)!.homeUnitId; const r = await run(() => call("members.update", a, { id: m }, input)); return { r, was, now: T.customer!.find((c) => c.id === m)!.homeUnitId }; };
  const bad: unknown[] = [];
  const two = { ...staffA, unitAccess: ["ua", "uc"] };
  for (const by of ["ช่อง", "ฟิลด์"]) {
    const put = (u: string | null) => (by === "ช่อง" ? { homeUnitId: u } : { fields: { homeUnitId: u } });
    for (const m of ["mVisit", "mB", "mNone"]) for (const a of [staffA, A]) { const x = await move(a, m, put("ua")); if (x.r.ok || x.r.status !== 404 || x.now !== x.was) bad.push([by, "ดึงมาสาขาตัวเอง", m, x]); }
    const away = await move(two, "mA", put("ub")); if (away.r.ok || away.now !== "ua") bad.push([by, "ย้ายไปสาขาที่ไม่ได้ดูแล", away]);
    const inside = await move(two, "mA", put("uc")); if (!inside.r.ok || inside.now !== "uc") bad.push([by, "ย้ายระหว่างสาขาที่ดูแล", inside]);
    for (const [who, a] of Object.entries(FREE)) for (const m of ["mVisit", "mNone", "mA"]) { const x = await move(a, m, put("uc")); if (!x.r.ok || x.now !== "uc") bad.push([by, who, m, x]); }
  }
  chk("H4.1", "ย้ายสาขาสังกัด: คนจำกัดสาขาดึงลูกค้าที่เคยแวะ/สาขาอื่น/ไม่มีสังกัด มาเป็นของตัวเองไม่ได้ (ทั้งช่องตรงและทางฟิลด์) · ย้ายได้เฉพาะระหว่างสาขาที่ดูแล · เจ้าของ/ไม่จำกัดได้", bad.length === 0, bad);
  // E1 ของผู้ตรวจ: ย้ายแล้วทำงานมูลค่า
  reset();
  await run(() => call("members.update", staffA, { id: "mVisit" }, { homeUnitId: "ua" }));
  const after = [await run(() => adj.adjustWithApproval(pctx, staffA, { customerId: "mVisit", delta: 5, reason: "x" })), await run(() => voucher.cancel(ctx, staffA, { voucherId: "vVisit", reason: "x" }))];
  chk("H4.2", "ย้ายลูกค้าที่เคยแวะมาสาขาตัวเองก่อน แล้วปรับแต้ม/ยกเลิก voucher → ยังไม่พบ", after.every((x) => x.status === 404), after);
  const join = async (a: Any, input: Any) => { reset(); const r = await run(() => profile.createMember(ctx, a, { firstName: "ใหม่", phone: "0812345678", source: "WALK_IN", ...input })); return { ...r, home: T.customer!.find((c) => c.firstName === "ใหม่")?.homeUnitId ?? null, made: T.customer!.some((c) => c.firstName === "ใหม่") }; };
  const [mine, far1, far2, boss] = [await join(staffA, { homeUnitId: "ua" }), await join(staffA, { homeUnitId: "ub" }), await join(staffA, { homeUnitId: "ua", fields: { homeUnitId: "ub" } }), await join(FREE["เจ้าของ"], { homeUnitId: "ub" })];
  chk("H4.3", "สมัครใหม่: คนจำกัดสาขาตั้งสาขาตัวเองได้ · สาขาอื่นไม่ได้ทั้งช่องตรงและทางฟิลด์ (ไม่สร้าง) · เจ้าของได้", mine.home === "ua" && !far1.ok && !far1.made && !far2.ok && !far2.made && boss.home === "ub", [mine, far1, far2, boss]);
  reset();
  T.memberField = [["phone", "PHONE"], ["firstName", "TEXT"]].map(([key, type]) => ({ id: key, tenantId: "t", systemId: "sys", objectKey: "customer", sectionId: "sec", sortOrder: 0, key, systemKey: key, isSystem: true, label: key, type, options: {}, archivedAt: null, required: false, unique: false, trackHistory: false }));
  T.customer!.find((c) => c.id === "mVisit")!.phone = "0811111111"; T.customer!.find((c) => c.id === "mA")!.phone = "0822222222";
  const im = await run(() => importer.importMembers(ctx, A, { rows: [{ p: "0811111111", n: "แก้" }, { p: "0822222222", n: "แก้" }], mapping: { p: "phone", n: "firstName" }, options: { onDuplicate: "update" } }));
  chk("H4.4", "นำเข้าไฟล์แบบแก้คนเดิม: แถวของลูกค้าสาขาอื่น/แค่เคยแวะ = แถวผิดพลาด ไม่แก้ · แถวอื่นเดินต่อ", im.val?.updated === 1 && im.val?.failed === 1 && im.val?.errors[0]?.row === 1 && T.customer!.find((c) => c.id === "mVisit")!.firstName !== "แก้" && T.customer!.find((c) => c.id === "mA")!.firstName === "แก้", im);
});
await section("H5", async () => {
  const merge = async (a: Any, keepId: string, mergeId: string, policy = true) => { reset(true, policy); return { ...(await run(() => profile.mergeMembers(ctx, a, { keepId, mergeId, confirm: "MERGE" }))), wrote: writes.length }; };
  const ghost = await merge(A, "mA", "ghost");
  const bad: unknown[] = [];
  for (const x of ["mB", "mVisit", "mNone", "mSys2"]) for (const [k, m] of [[x, "mA"], ["mA", x]] as const) { const r = await merge(A, k, m); if (r.status !== 404 || r.msg !== ghost.msg || r.wrote) bad.push([k, m, r]); }
  const [near, free] = [await merge(A, "mA", "mA2"), await merge(FREE["ไม่จำกัด *"], "mB", "mVisit")];
  chk("H5.1", "รวมสมาชิก: ทั้งสองฝั่งต้องสังกัดสาขาที่ดูแล (โอนแต้ม/ตรา/voucher ข้ามสาขาผ่านการรวมไม่ได้) · ไม่มีคำขออนุมัติค้าง · ในสาขา/ไม่จำกัด = ยื่นได้", bad.length === 0 && near.val?.pending === true && free.val?.pending === true, [bad, near, free]);
  const tag = async (m: string) => { reset(); return run(() => profile.setTags(ctx, staffA, m, { add: ["ก"] })); };
  const bulk = async () => { reset(); return run(() => list_.bulkSetTags(ctx, staffA, ["mA", "mVisit", "mB", "mNone"], { add: ["ก"] })); };
  const [t1, t2, t3, t4, b] = [await tag("mA"), await tag("mVisit"), await tag("mB"), await tag("mNone"), await bulk()];
  chk("H5.2", "ติดแท็ก (ไม่ใช่มูลค่า) คงเดิม: สาขาตน/เคยใช้บริการ = ได้ · นอกนั้นไม่พบ · แบบหลายคนนับตรงกัน", t1.ok && t2.ok && t3.status === 404 && t4.status === 404 && b.val?.updated === 2 && b.val?.skipped === 2, [t1, t2, t3, t4, b]);
  reset();
  const see = [await run(() => profile.loadVisibleMember(ctx, staffA, "mVisit")), await run(() => profile.briefFor(ctx, staffA, ["mVisit"], { ownBranches: true }))];
  chk("H5.3", "การมองเห็นไม่เปลี่ยน: ยังเปิดดูคนที่เคยใช้บริการได้เต็ม", see[0]!.val?.own === true && see[1]!.val?.length === 1, see);
  const link = async (m: string) => { reset(); T.customer!.forEach((c) => { c.phone = `08${c.id}`; }); return run(() => call("members.identities.link", staffA, { id: m }, { channel: "LINE", externalId: "Uxyz12345" })); };
  const [l1, l2] = [await link("mVisit"), await link("ghost")];
  chk("H5.4", "ผูกบัญชีไลน์ให้ลูกค้าที่แค่เคยแวะ → ไม่พบ (ผูกได้ = สวมเป็นลูกค้าคนนั้นแล้วใช้แต้มได้)", l1.status === 404 && l1.msg === l2.msg, [l1, l2]);
});

console.log("\n── D ปุ่มแลกของหน้าเว็บ (redeemRewardAction) ──");
await section("D", async () => {
  const go = async (sw: boolean, a: Any, customerId: string, unitId?: string) => { reset(sw); SESSION = a; const r = await rewardActions.redeemRewardAction({ systemId: "sys", rewardId: "rw", customerId, ...(unitId ? { unitId } : {}), idempotencyKey: `d${++ids}` }); return r.ok ? `ได้ ${T.rewardRedemption!.find((x) => x.id === r.data.redemptionId)!.redeemedUnitId}` : `ไม่ได้ ${writes.length} ${r.reason}`; };
  const two = { ...staffA, unitAccess: ["ua", "uc"] };
  const got = { far: await go(false, staffA, "mB", "ua"), ghost: await go(false, staffA, "ghost", "ua"), farOn: await go(true, staffA, "mB", "ua"), visit: await go(false, staffA, "mVisit", "ua"), wrong: await go(true, staffA, "mA", "ub"), sole: await go(false, staffA, "mA"), two: await go(false, two, "mA"), two2: await go(false, two, "mA", "uc"), boss: await go(false, FREE["เจ้าของ"], "mB", "ub"), bossNone: await go(false, FREE["เจ้าของ"], "mB") };
  const raw = async (sw: boolean, customerId: string, unitId?: string) => { reset(sw); const r = await run(() => rwd.redeemV2(rctx, staffA, { rewardId: "rw", customerId, ...(unitId ? { unitId } : {}), idempotencyKey: `v${++ids}` })); return { ...r, wrote: writes.length }; };
  const v2 = [await raw(false, "mB", "ua"), await raw(false, "ghost", "ua"), await raw(true, "mA", "ub"), await raw(false, "mVisit", "ua"), await raw(true, "mB")];
  chk("D.2", "บริการแลกเอง (ทุกทางที่เรียกมา): คนจำกัดสาขากับลูกค้าที่มองไม่เห็น/อ้างสาขาอื่น = ไม่พบ ไม่เขียน", v2.slice(0, 3).every((x) => x.status === 404 && !x.wrote) && v2[0]!.msg === v2[1]!.msg && v2[3]!.ok && v2[4]!.ok, v2);
  chk("D.1", "แลกให้ลูกค้าจากหน้าเว็บ = กฎเดียวกับแอป: สวิตช์ปิด คนสาขาอื่น = ไม่พบเหมือนไม่มีจริง · อ้างสาขาอื่นไม่ได้ · หลายสาขาต้องเลือก · เจ้าของเดิม", got.far.startsWith("ไม่ได้ 0 ไม่พบ") && got.far === got.ghost && got.farOn === "ได้ ua" && got.visit === "ได้ ua" && got.wrong.startsWith("ไม่ได้ 0 ไม่พบสาขา") && got.sole === "ได้ ua" && got.two.startsWith("ไม่ได้ 0") && got.two.includes("เลือกสาขา") && got.two2 === "ได้ uc" && got.boss === "ได้ ub" && got.bossNone === "ได้ null", got);
});

console.log("\n── Y ของมีมูลค่าที่เหลือ ──");
await table6("Y1", "ออก voucher", (a, m) => voucher.issue(ctx, a, { customerIds: [m], origin: "MANUAL", adhoc: { kind: "FIXED", value: 500, validDays: 30 } }), memberTargets);
await table6("Y2", "ออกคูปองรายคน", (a, m) => call("coupons.issuePerMember", a, { id: "cp" }, { customerIds: [m] }), memberTargets);
await table6("Y3", "เก็บคูปองเข้ากระเป๋าสมาชิก", (a, m) => call("coupons.saveToWallet", a, { id: m }, { couponId: "cp" }), memberTargets);
await table6("Y4", "คืน voucher ที่ใช้แล้ว", (a, v) => call("vouchers.release", a, { id: v }, {}), { ok: ["uA"], no: ["vBused", "uVisit", "uNone", "uSys2", "vB"], ghost: "ghost", free: ["uA", "vBused", "uVisit", "uNone"], otherSystem: ["uSys2"] });
await table6("Y5", "ระงับบัตรของขวัญ", (a, n) => call("giftcards.suspend", a, { number: n }, {}), { ok: ["GC-A"], no: ["GC-B", "GC-NONE", "GC-SB", "GC-SC"], ghost: "GC-GHOST", free: ["GC-A", "GC-B", "GC-NONE"], otherSystem: ["GC-SC"] });
await table6("Y6", "ปลดระงับบัตรของขวัญ", (a, n) => call("giftcards.suspend", a, { number: n }, { suspended: false }), { ok: ["GC-SA"], no: ["GC-SB", "GC-B"], ghost: "GC-GHOST", free: ["GC-SA", "GC-SB"] });
await table6("Y7", "โอนเจ้าของบัตรของขวัญ", (a, n) => call("giftcards.transfer", a, { number: n }, { pin: "123456", toCustomerId: "mA2" }), { ok: ["GC-A"], no: ["GC-B", "GC-NONE", "GC-SB"], ghost: "GC-GHOST", free: ["GC-A", "GC-B", "GC-NONE"] });
await table6("Y8", "ลบข้อมูลสมาชิกถาวร", (a, m) => call("privacy.erase", a, { id: m }, { reason: "ทดสอบระบบ" }), memberTargets);
const plain = { ...memberTargets, otherSystem: undefined };
await table6("Y9", "สมัครแพ็กเกจให้ลูกค้า", (a, m) => { T.memberSubscription = []; return must(subs.subscribeAs, "subscribeAs")(ctx, a, { customerId: m, planId: "plan" }); }, plain);
await table6("Y10", "ยกเลิกแพ็กเกจของลูกค้า", (a, s) => must(subs.cancelSubscriptionAs, "cancelSubscriptionAs")(ctx, a, s), { ok: ["sA"], no: ["sB", "sVisit", "sNone"], ghost: "ghost", free: ["sA", "sVisit", "sNone"] });
await section("Y11", async () => {
  reset();
  const rel = await voucher.releaseForSale(ctx, { saleId: "sale9" });
  chk("Y11.1", "ยกเลิกบิล (งานอัตโนมัติ) คืน voucher ทุกใบของบิลในระบบสมาชิกนี้เหมือนเดิม ไม่ถามสาขา", rel.released === 4, rel);
  const self = async (m: string, no: string) => { reset(); const me = { userId: "", role: "CUSTOMER", unitAccess: [], permissions: {}, customerId: m }; return [await run(() => privacy.requestErase(ctx, me, m, "LIFF")), await run(() => gift.transfer(ctx, me, { number: no, pin: "123456", toCustomerId: "mA2" }))]; };
  const [s1, s2] = [await self("mB", "GC-A"), await self("mA", "GC-NONE")];
  chk("Y11.2", "ลูกค้าขอลบข้อมูลตัวเอง/โอนบัตรตัวเอง: ได้เหมือนเดิม (บัตรไม่มีบิลก็ได้)", [...s1, ...s2].every((x) => x.ok), [s1, s2]);
  reset();
  const crm = await run(() => privacy.requestEraseFromCrm("t", "mB", { actorUserId: "me" }));
  T.customer!.find((c) => c.id === "mNone")!.homeUnitId = "u-closed";
  const boss = [await run(() => privacy.requestErase(ctx, FREE["เจ้าของ"], "mNone", "STAFF")), (reset(), await run(() => privacy.requestErase(ctx, FREE["ไม่จำกัด *"], "mNone", "STAFF")))];
  chk("Y11.3", "ลบข้อมูล: ทาง CRM ไม่ถามสาขา · สมาชิกไม่มีสังกัด/สังกัดสาขาที่ไม่มีพนักงาน → เจ้าของและคนไม่จำกัดสาขาลบได้", crm.val?.status === "DONE" && boss.every((x) => x.ok), [crm, boss]);
  const web = async (kw: string) => { reset(); T.customer!.find((c) => c.id === "mVisit")!.phone = "0811111111"; SESSION = { ...staffA }; return privacyActions.requestEraseAction({ systemId: "sys", keyword: kw }); };
  const [far, ghost, near] = [await web("mVisit"), await web("ghost"), await web("mA")];
  chk("Y11.4", "หน้าความเป็นส่วนตัว: รหัสของลูกค้าสาขาอื่นตอบเหมือนรหัสที่ไม่มีจริง", !far.ok && far.reason.replace("mVisit", "?") === ghost.reason.replace("ghost", "?") && near.ok, [far, ghost, near]);
});
await section("Y12", async () => {
  const two = { ...staffA, unitAccess: ["ua", "uc"] };
  const go = async (a: Any, input: Any, id = "rA") => { reset(); const r = await run(() => call("rewards.fulfil", a, { id }, input)); return { ...r, at: T.rewardRedemption!.find((x) => x.id === id)?.fulfilledUnitId ?? null, wrote: writes.length }; };
  const [none, noneGhost, uc, sole, boss] = [await go(two, {}), await go(two, {}, "ghost"), await go(two, { unitId: "uc" }), await go(staffA, {}), await go(FREE["เจ้าของ"], {})];
  chk("Y12.1", "ส่งมอบผ่านข้อเสนอ: ดูแลหลายสาขาไม่บอกสาขา = 422 ให้ระบุสาขา ไม่เดาสาขาแรก (ใบไม่มีจริงตอบเหมือนกัน) · บอกแล้วได้ · สาขาเดียว = สาขานั้น · เจ้าของเดิม", none.status === 422 && none.msg.includes("สาขา") && none.wrote === 0 && noneGhost.msg === none.msg && uc.at === "uc" && sole.at === "ua" && boss.ok, [none, noneGhost, uc, sole, boss]);
});

console.log("\n── Z ผูกช่องทาง: ผูกได้ = ล็อกอินเป็นลูกค้าคนนั้นได้ (แผงแชท · resolve · identities · ถอด) ──");
const chatA = (await import("@/lib/modules/member/chat-actions")) as Any;
const bridge = (await import("@/lib/modules/member/chat-bridge")) as Any;
const custSession = (await import("@/lib/modules/member/customer-session")) as Any;
const cust = (id: string) => T.customer!.find((c) => c.id === id)!;
const field = (key: string, type = "TEXT", x: Any = {}) => ({ id: `f-${key}`, tenantId: "t", systemId: "sys", objectKey: "customer", sectionId: "sec", sortOrder: 0, key, systemKey: key, isSystem: true, label: key, type, options: {}, archivedAt: null, required: false, unique: key === "phone" || key === "email", trackHistory: false, ...x });
/** ห้องแชทไลน์ "Umine" ที่ยังไม่ผูก · เบอร์: mA 0811 · mB 0855 · mVisit 0866 · mNone 0877 */
const world = (sw = false, policy = false) => {
  reset(sw, policy);
  T.tenant = [{ id: "t", slug: "shop" }]; T.memberChannelIdentity = []; T.customerSession = []; T.partyMergeCandidate = [];
  T.memberField = [field("phone"), field("email"), field("firstName"), field("homeUnitId", "LOOKUP", { options: { target: "UNIT" } })];
  T.chatContact = [{ id: "ct", tenantId: "t", channel: "LINE", externalUserId: "Umine", displayName: "ทดสอบ", phone: null, email: null, customerId: null, partyId: null }];
  T.chatConversation = [{ id: "cv", tenantId: "t", systemId: "chat", contactId: "ct" }]; T.chatConversationEvent = []; T.chatSetting = [{ systemId: "chat", memberSystemId: "sys" }];
  Object.entries({ mA: "0811111111", mB: "0855555555", mVisit: "0866666666", mNone: "0877777777" }).forEach(([id, phone]) => { cust(id).phone = phone; });
  cust("mB").email = "b_1@x.com";
  writes = [];
};
const idRow = (customerId: string, x: Any = {}) => ({ id: `id-${customerId}`, tenantId: "t", customerId, channel: "LINE", externalId: "Umine", displayName: null, contactId: null, verified: false, linkedBy: "MANUAL", linkedAt: new Date(NOW), lastSeenAt: null, ...x });
const loginAs = async () => { const r = await custSession.loginWithLine("shop", { lineUserId: "Umine" }); return r.needsJoin ? null : T.customerSession!.at(-1)?.customerId ?? "?"; };
const owners = () => T.memberChannelIdentity!.map((r) => r.customerId).join();
await section("Z1", async () => {
  const link = async (a: Any, customerId: string, o: Any = {}) => { world(o.sw); if (o.held) T.memberChannelIdentity = [idRow(o.held)]; if (o.room) T.chatContact![0].customerId = o.room; SESSION = a; const r = await chatA.linkContactAction("cv", { contactId: "ct", customerId, method: "MANUAL" }); return { ok: r.ok, reason: r.reason ?? "", wrote: writes.length, login: await loginAs(), room: T.chatContact![0].customerId }; };
  const bad: unknown[] = [];
  for (const sw of [false, true]) {
    const ghost = await link(staffA, "ghost", { sw });
    for (const m of ["mB", "mVisit", "mNone", "mSys2"]) { const r = await link(staffA, m, { sw }); if (r.ok || r.wrote || r.login || r.reason !== ghost.reason || !r.reason.startsWith("ไม่พบ")) bad.push([sw, m, r, ghost.reason]); }
    for (const held of ["mB", "mVisit", "mNone"]) { const r = await link(staffA, "mA", { sw, held }); if (r.ok || r.wrote || r.login !== held || !r.reason.startsWith("ไม่พบ")) bad.push([sw, "ย้ายแถวของ", held, r]); }
    const room = await link(staffA, "mA", { sw, room: "mB" }); if (room.ok || room.wrote || !room.reason.startsWith("ไม่พบ")) bad.push([sw, "ห้องที่ผูก mB อยู่", room]);
  }
  chk("Z1.1", "แผงแชท \"ผูกกับสมาชิก\": คนจำกัดสาขาผูกให้ลูกค้าที่ไม่ได้สังกัดสาขาตนไม่ได้ (รวมแค่เคยแวะ) และแย่งไลน์/ห้องที่เป็นของลูกค้าสาขาอื่นไม่ได้ · \"ไม่พบ\" ไม่เขียน ล็อกอินไม่ได้ · สวิตช์ไม่มีผล", bad.length === 0, bad);
  const yes = [await link(staffA, "mA"), await link(staffA, "mA2", { held: "mA" }), await link(FREE["เจ้าของ"], "mB"), await link(FREE["ไม่จำกัด *"], "mA", { held: "mB" }), await link(FREE["ไม่จำกัด []"], "mNone", { room: "mB" })];
  chk("Z1.2", "แผงแชทผูก: ลูกค้าสาขาตน (รวมย้ายระหว่างคนในสาขาตน) · เจ้าของ/ไม่จำกัดสาขา = ได้เหมือนเดิม", yes.every((r) => r.ok) && yes.map((r) => r.login).join() === "mA,mA2,mB,mA,mNone", yes);
  const auto = async (a: Any, phone: string, room?: string) => { world(); T.chatContact![0].phone = phone; if (room) T.chatContact![0].customerId = room; SESSION = a; const r = await chatA.linkContactAction("cv", { contactId: "ct", method: "AUTO" }); return [r.ok, r.data?.customerId ?? null, await loginAs()]; };
  const autos = [await auto(staffA, "0855555555"), await auto(staffA, "0866666666"), await auto(staffA, "0811111111"), await auto(FREE["เจ้าของ"], "0855555555"), await auto(staffA, "", "mB")];
  const robot = async (channel: string) => { world(); Object.assign(T.chatContact![0], { phone: "0855555555", channel }); await bridge.linkContact({ ...ctx, actorUserId: null }, { contactId: "ct" }); return T.memberChannelIdentity!.map((r) => `${r.channel}:${r.customerId}`).join(); };
  const robots = [await robot("WEBCHAT"), await robot("LINE")];
  chk("Z1.3", "แผงแชทแบบจับคู่เอง (AUTO) กดโดยคน: เบอร์ของคนสาขาอื่น = ไม่ผูก · สาขาตน/เจ้าของ = ผูก · งานอัตโนมัติในห้องที่พนักงานไม่เคยผูก: แชทหน้าเว็บ (เบอร์มาจากช่องทาง) = ผูกตามเบอร์เหมือนเดิม · ไลน์ (ไม่เคยส่งเบอร์ เบอร์จึงมาจากคนพิมพ์) = ไม่ผูก", JSON.stringify(autos) === JSON.stringify([[true, null, null], [true, null, null], [true, "mA", "mA"], [true, "mB", "mB"], [true, null, null]]) && JSON.stringify(robots) === JSON.stringify(["WEBCHAT:mB", ""]), [autos, robots]);
  // ส่งแบบ "จับคู่เอง" พร้อมรหัสลูกค้ามาด้วย = เลือกคนเอง ⇒ ด่านเดียวกับ MANUAL
  const mixed: unknown[] = [];
  for (const [a, id, o] of [[staffA, "mB", {}], [staffA, "mVisit", {}], [staffA, "mA", { held: "mB" }], [staffA, "mA", {}], [FREE["เจ้าของ"], "mB", {}]] as [Any, string, Any][]) { world(); if (o.held) T.memberChannelIdentity = [idRow(o.held)]; SESSION = a; const r = await chatA.linkContactAction("cv", { contactId: "ct", customerId: id, method: "AUTO" }); mixed.push([r.ok, await loginAs(), T.chatContact![0].customerId]); }
  chk("Z1.4", "แผงแชทส่ง AUTO พร้อมรหัสลูกค้า: ใช้ด่านเดียวกับเลือกเอง — ลูกค้า/ไลน์ของสาขาอื่นไม่ได้ · สาขาตน/เจ้าของได้", JSON.stringify(mixed) === JSON.stringify([[false, null, null], [false, null, null], [false, "mB", null], [true, "mA", "mA"], [true, "mB", "mB"]]), mixed);
});
await section("Z6", async () => {
  // ระบบแชทตัวจริงทั้งเส้น: พนักงานผูกด้วยเบอร์ → ถอด → ลูกค้าส่งข้อความ → จับคู่เอง
  const chat = (await import("@/lib/modules/chat/service")) as Any;
  const open = () => { world(); T.appSystem!.push({ id: "chat", tenantId: "t", type: "CHAT", active: true }); Object.assign(T.chatContact![0], { systemId: "chat", channelConnectionId: "cn" }); Object.assign(T.chatConversation![0], { lastMessageAt: new Date(), channel: "LINE", unitId: null, status: "OPEN" }); T.chatChannelConnection = [{ id: "cn", tenantId: "t", systemId: "chat", type: "LINE" }]; };
  const byHand = (x: Any) => chat.linkCustomer({ tenantId: "t", systemId: "chat", contactId: "ct", actorUserId: "me", unitAccess: ["ua"], ...x });
  const inbound = async (x: Any = {}, type = "LINE") => (await chat.receiveExternalInbound({ connection: { id: "cn", tenantId: "t", systemId: "chat", type, defaultUnitId: null }, externalUserId: "Umine", body: "สวัสดี", ...x })).ok;
  const web = () => { T.chatContact![0].channel = "WEBCHAT"; T.chatConversation![0].channel = "WEBCHAT"; T.chatChannelConnection![0].type = "WEBCHAT"; };
  open();
  const steps = [(await byHand({ phone: "0855555555" })).ok, (await byHand({ customerId: null })).ok, T.chatContact![0].phone, await inbound(), await inbound()];
  chk("Z6.1", "ห้องที่พนักงานเคยผูกด้วยเบอร์ลูกค้าสาขาอื่นแล้วถอด: ข้อความเข้าไม่จับคู่จากเบอร์ที่ค้าง — ไม่มีแถวผูก ห้องว่าง ล็อกอินไลน์ไม่ได้", steps[0] && steps[1] && steps[3] && steps[4] && T.memberChannelIdentity!.length === 0 && !T.chatContact![0].customerId && (await loginAs()) === null, [steps, T.memberChannelIdentity]);
  open(); web(); T.chatConversation!.push({ id: "cv2", tenantId: "t", systemId: "chat", contactId: "other" }); T.chatConversationEvent = [{ id: "e1", tenantId: "t", conversationId: "cv2", type: "CUSTOMER_LINKED" }, { id: "e2", tenantId: "t", conversationId: "cv", type: "ASSIGNED" }, { id: "e3", tenantId: "อื่น", conversationId: "cv", type: "CUSTOMER_LINKED" }];
  const fresh = [await inbound({ phone: "0855555555" }, "WEBCHAT"), owners(), T.chatContact![0].customerId, T.chatContact![0].linkedBy];
  chk("Z6.2", "แชทหน้าเว็บที่พนักงานไม่เคยผูก (เหตุการณ์ของห้องอื่น/ชนิดอื่นไม่นับ) + เบอร์มาจากช่องทางเอง = จับคู่เองเหมือนเดิม", JSON.stringify(fresh) === JSON.stringify([true, "mB", "mB", "PHONE"]), fresh);
  open(); await byHand({ phone: "0855555555" }); await byHand({ customerId: null }); T.memberChannelIdentity = [idRow("mA")];
  const known = [await inbound(), T.chatContact![0].customerId, owners()];
  open(); await byHand({ phone: "0855555555" }); await byHand({ customerId: null }); SESSION = FREE["เจ้าของ"];
  const boss = await chatA.linkContactAction("cv", { contactId: "ct", method: "AUTO" });
  // อีเมลมาจากช่องทางเสมอ (ไม่มีทางให้พนักงานพิมพ์) ⇒ ห้องที่เคยผูกมือยังจับคู่ด้วยอีเมลได้
  const byMail = async (setup: () => void, type: string) => { open(); setup(); T.chatContact![0].email = "b_1@x.com"; const did = [(await byHand({ phone: "0811111111" })).ok, (await byHand({ customerId: null })).ok]; return [...did, await inbound({}, type), T.chatContact![0].customerId, T.chatContact![0].linkedBy]; };
  const mails = [await byMail(web, "WEBCHAT"), await byMail(() => {}, "LINE")];
  chk("Z6.4", "ห้องที่เคยผูกมือแล้วถอด: อีเมลที่มาจากช่องทางยังจับคู่เองได้ (ทิ้งเฉพาะเบอร์)", mails.every((m) => JSON.stringify(m) === JSON.stringify([true, true, true, "mB", "EMAIL"])), mails);
  // ผู้ติดต่อไลน์ที่ยังไม่มีห้อง: กดปุ่มเมนูในไลน์ (postback) → ผูกด้วยเบอร์ → ถอด (ไม่มีเหตุการณ์เพราะยังไม่มีห้อง) → ข้อความแรก · เส้นรับข้อความตัวจริงทั้งหมด
  const line = ((await import("@/lib/modules/chat/adapter")) as Any).getAdapter("LINE");
  const real = { verifyWebhook: line.verifyWebhook, getProfile: line.getProfile };
  Object.assign(line, { verifyWebhook: () => true, getProfile: async () => ({}) });
  try {
    const { POST } = (await import("@/app/api/chat/webhook/[connectionId]/route")) as Any;
    let no = 0;
    const hook = async (ev: Any) => (await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ events: [{ webhookEventId: `ev${++no}`, timestamp: Date.now(), source: { type: "user", userId: "Umine" }, ...ev }] }) }), { params: Promise.resolve({ connectionId: "cn" }) })).status;
    open(); T.chatContact = []; T.chatConversation = []; T.chatWebhookLog = []; Object.assign(T.chatChannelConnection![0], { status: "ACTIVE", credentials: {}, meta: {}, defaultUnitId: null });
    const press = [await hook({ type: "postback", postback: { data: "x=1" } }), T.chatContact!.length, T.chatConversation!.length];
    const made = { contactId: T.chatContact![0]?.id };
    const did = [(await byHand({ ...made, phone: "0855555555" })).ok, (await byHand({ ...made, customerId: null })).ok, T.chatConversationEvent!.length];
    const said = [await hook({ type: "message", message: { id: "m1", type: "text", text: "สวัสดี" } }), T.chatConversation!.length, T.chatMessage?.length ?? 0];
    chk("Z6.5", "ผู้ติดต่อไลน์ที่ยังไม่มีห้อง (กดปุ่มเมนู): ผูกด้วยเบอร์ลูกค้าสาขาอื่น → ถอด → ข้อความแรก = ไม่มีแถวผูก ห้องว่าง ล็อกอินไลน์ไม่ได้ (เส้นรับข้อความตัวจริง)", JSON.stringify([press, did, said]) === JSON.stringify([[200, 1, 0], [true, true, 0], [200, 1, 1]]) && T.memberChannelIdentity!.length === 0 && !T.chatContact![0].customerId && (await loginAs()) === null, [press, did, said, T.memberChannelIdentity, T.chatContact]);
  } finally { Object.assign(line, real); }
  chk("Z6.3", "ห้องที่เคยผูกมือ: ไลน์ที่ผูกกับใครอยู่แล้วยังตามคนนั้น (ไม่ใช้เบอร์ค้าง) · เจ้าของกดจับคู่เอง = ใช้เบอร์ในห้องได้", JSON.stringify(known) === JSON.stringify([true, "mA", "mA"]) && boss.ok && boss.data.customerId === "mB", [known, boss]);
});
await section("Z7", async () => {
  const two = { ...staffA, unitAccess: ["ua", "ub"] };
  const bad: string[] = [];
  for (const [who, a, mine] of [["ก", staffA, ["mA"]], ["ก+ข", two, ["mA", "mB", "mVisit"]], ["เจ้าของ", FREE["เจ้าของ"], ["mA", "mB", "mVisit", "mNone"]]] as [string, Any, string[]][])
    for (const room of [null, "mA", "mB", "mVisit", "mNone"]) for (const row of [null, "mA", "mB", "mVisit", "mNone"]) {
      world(); if (row) T.memberChannelIdentity = [idRow(row)];
      const got = await vis.mayTakeRoom(ctx, a, { channel: "LINE", externalUserId: "Umine", customerId: room });
      if (got !== [room, row].every((x) => !x || mine.includes(x))) bad.push(`${who} ห้อง=${room} ไลน์=${row} → ${got}`);
    }
  chk("Z7.1", "ย้ายห้องแชทได้เมื่อทั้งเจ้าของห้อง **และ** เจ้าของไลน์สังกัดสาขาตน (คนละสาขากัน ทั้งสองทิศ = ไม่ได้)", bad.length === 0, bad);
  const split = async (room: string, row: string) => { world(); T.memberChannelIdentity = [idRow(row)]; T.chatContact![0].customerId = room; SESSION = staffA; const r = await chatA.linkContactAction("cv", { contactId: "ct", customerId: "mA2", method: "MANUAL" }); return [r.ok, T.chatContact![0].customerId, owners()]; };
  const got = [await split("mA", "mB"), await split("mB", "mA"), await split("mA", "mA")];
  chk("Z7.2", "แผงแชท: ห้องเป็นของคนสาขาตนแต่ไลน์เป็นของคนสาขาอื่น (และกลับกัน) = ผูกใหม่ไม่ได้ ไม่ขยับ", JSON.stringify(got) === JSON.stringify([[false, "mA", "mB"], [false, "mB", "mA"], [true, "mA2", "mA2"]]), got);
  // แถวของร้านอื่น/ช่องทางอื่นที่รหัสเดียวกัน วางไว้ก่อนแถวจริง
  const seen = async (rows: Any[]) => { world(); T.memberChannelIdentity = rows; return vis.mayTakeRoom(ctx, staffA, { channel: "LINE", externalUserId: "Umine", customerId: null }); };
  const decoy = [await seen([idRow("mA", { id: "x1", tenantId: "อื่น" }), idRow("mB")]), await seen([idRow("mA", { id: "x2", channel: "WHATSAPP" }), idRow("mB")]), await seen([idRow("mB", { id: "x3", channel: "WHATSAPP" })]), await seen([idRow("mB", { id: "x4", tenantId: "อื่น" }), idRow("mA")])];
  chk("Z7.3", "หาเจ้าของไลน์เฉพาะแถวของร้านนี้และช่องทางของห้องนี้", JSON.stringify(decoy) === JSON.stringify([false, false, true, true]), decoy);
});
await section("Z2", async () => {
  const go = async (a: Any, phone: string, o: Any = {}) => { world(o.sw); if (o.held) T.memberChannelIdentity = [idRow(o.held)]; const before = T.customer!.length; SESSION = a; const r = await chatA.registerFromChatAction("cv", { contactId: "ct", firstName: "ใหม่", phone }); return { ok: r.ok, reason: r.reason ?? "", made: T.customer!.length - before, wrote: writes.length, login: await loginAs(), home: T.customer!.find((c) => c.firstName === "ใหม่")?.homeUnitId ?? null }; };
  const bad: unknown[] = [];
  for (const sw of [false, true]) for (const p of ["0855555555", "0866666666", "0877777777"]) { const r = await go(staffA, p, { sw }); if (r.ok || r.wrote || r.login || !r.reason.includes("ให้ผู้จัดการตรวจ")) bad.push([sw, p, r]); }
  const held = await go(staffA, "0899999999", { held: "mB" });
  if (held.ok || held.made || held.login !== "mB") bad.push(["ไลน์นี้เป็นของ mB แต่สมัครเบอร์ใหม่", held]);
  chk("Z2.1", "สมัครใหม่จากแชทด้วยเบอร์ของลูกค้าสาขาอื่น/ไม่มีสังกัด: ไม่ผูก ไม่เขียน บอกให้ผู้จัดการตรวจ · ห้องที่ไลน์เป็นของลูกค้าสาขาอื่น = ไม่สร้างคนใหม่มาแย่ง", bad.length === 0, bad);
  const two = { ...staffA, unitAccess: ["ua", "uc"] };
  const yes = [await go(staffA, "0899999999"), await go(staffA, "0811111111"), await go(two, "0899999999"), await go(FREE["เจ้าของ"], "0899999999"), await go(FREE["เจ้าของ"], "0855555555")];
  chk("Z2.2", "สมัครจากแชท: คนใหม่/คนเดิมสาขาตน = ผูกให้ · เจ้าของผูกคนเดิมได้ทุกสาขา · สังกัดของคนใหม่ = สาขาเดียวที่ผู้กดดูแล (หลายสาขา/เจ้าของ = ว่างเหมือนเดิม)", yes.every((r) => r.ok && r.login) && JSON.stringify(yes.map((r) => [r.made, r.home])) === JSON.stringify([[1, "ua"], [0, null], [1, null], [1, null], [0, null]]) && yes[4]!.login === "mB", yes);
});
await section("Z3", async () => {
  const go = async (a: Any, input: Any, o: Any = {}) => { world(o.sw); if (o.held) T.memberChannelIdentity = [idRow(o.held)]; const r = await run(() => call("members.resolve", a, {}, { channel: "LINE", externalId: "Umine", ...input })); return { status: r.status, id: r.val?.customerId ?? null, by: r.val?.matchedBy ?? null, linked: !!r.val?.identityId, wrote: writes.length, login: await loginAs() }; };
  const visit = [await go(staffA, { phone: "0866666666" }), await go(staffA, { phone: "0866666666" }, { held: "mVisit" }), await go(staffA, { verified: true }, { held: "mVisit" })];
  chk("Z3.1", "members.resolve กับคนที่แค่เคยแวะ: ยังตอบว่าเป็นใคร (อ่านเหมือนเดิม) แต่ไม่ผูก ไม่เขียนแถว", visit.every((r) => r.id === "mVisit" && !r.linked && !r.wrote) && visit.map((r) => r.by).join() === "PHONE,PHONE,CHANNEL_ID" && visit[0]!.login === null, visit);
  const clash = await go(staffA, { phone: "0811111111" }, { held: "mVisit" });
  const far = [await go(staffA, { phone: "0855555555" }), await go(staffA, { phone: "0811111111" }, { held: "mB" })];
  chk("Z3.2", "members.resolve: ไลน์ของคนที่แค่เคยแวะ + เบอร์คนสาขาตน = 409 ไม่เขียนอะไร · คนสาขาอื่น = ไม่พบเหมือนเดิม", clash.status === 409 && !clash.wrote && clash.login === "mVisit" && far.every((r) => r.status === 200 && r.id === null && !r.wrote), [clash, far]);
  const yes = [await go(staffA, { phone: "0811111111" }), await go(FREE["เจ้าของ"], { phone: "0866666666" })];
  chk("Z3.3", "members.resolve: สาขาตน/เจ้าของ ผูกได้เหมือนเดิม", yes[0]!.login === "mA" && yes[1]!.login === "mVisit" && yes.every((r) => r.linked), yes);
  const room = async (a: Any, held: string | null) => { world(); T.chatContact![0].customerId = held; const r = await run(() => call("members.resolve", a, {}, { channel: "WHATSAPP", externalId: "w1", phone: "0811111111", contactId: "ct" })); return [r.val?.customerId, !!r.val?.identityId, T.chatContact![0].customerId]; };
  const rooms = [await room(staffA, "mB"), await room(staffA, "mVisit"), await room(staffA, null), await room(staffA, "mA2"), await room(FREE["เจ้าของ"], "mB")];
  chk("Z3.4", "members.resolve ที่แนบห้องแชท: ห้องที่ผูกกับลูกค้าสาขาอื่นอยู่ = ไม่ย้ายห้อง ไม่ผูก · ห้องว่าง/ห้องของสาขาตน/เจ้าของ = ได้", JSON.stringify(rooms) === JSON.stringify([["mA", false, "mB"], ["mA", false, "mVisit"], ["mA", true, "mA"], ["mA", true, "mA"], ["mA", true, "mA"]]), rooms);
  // ห้องที่ยังไม่บันทึกลูกค้า แต่ไลน์ของห้องผูกกับลูกค้าอยู่แล้ว
  const byRow = async (a: Any, held: string) => { world(); T.memberChannelIdentity = [idRow(held)]; const r = await run(() => call("members.resolve", a, {}, { channel: "WHATSAPP", externalId: "w1", phone: "0811111111", contactId: "ct" })); return [r.val?.customerId, !!r.val?.identityId, T.chatContact![0].customerId, owners()]; };
  const rows = [await byRow(staffA, "mB"), await byRow(staffA, "mVisit"), await byRow(staffA, "mA2"), await byRow(FREE["เจ้าของ"], "mB")];
  chk("Z3.5", "members.resolve ที่แนบห้องแชท: ไลน์ของห้องเป็นของลูกค้าสาขาอื่น (ห้องยังว่าง) = ไม่ย้ายห้อง ไม่ผูก เท่าแผงแชท · สาขาตน/เจ้าของ = ได้", JSON.stringify(rows) === JSON.stringify([["mA", false, null, "mB"], ["mA", false, null, "mVisit"], ["mA", true, "mA", "mA2,mA"], ["mA", true, "mA", "mB,mA"]]), rows);
  // ชนกัน: ใครได้รู้ว่ามีคนผูกอยู่ และใครทำให้เกิดคู่ "อาจเป็นคนเดียวกัน"
  const hit409 = async (a: Any, op: string, held: string, to: string) => { world(); ["mA", "mA2", "mB", "mVisit"].forEach((id) => { cust(id).partyId = `p-${id}`; }); T.party = ["mA", "mA2", "mB", "mVisit"].map((id) => ({ id: `p-${id}`, tenantId: "t", name: id })); T.memberChannelIdentity = [idRow(held)]; const at = { channel: "LINE", externalId: "Umine" }; const r = await run(() => (op === "link" ? call("members.identities.link", a, { id: to }, at) : call("members.resolve", a, {}, { ...at, phone: cust(to).phone }))); return { status: r.status, msg: r.msg, pairs: T.partyMergeCandidate!.length, owners: owners() }; };
  const ghost = await run(() => call("members.identities.link", staffA, { id: "ghost" }, { channel: "LINE", externalId: "Umine" }));
  const farRow = await hit409(staffA, "link", "mB", "mA");
  chk("Z3.6", "ผูกไลน์ที่เป็นของลูกค้าสาขาอื่น: ตอบไม่พบเหมือนไม่มีจริง ไม่บอกว่ามีคนผูกอยู่ ไม่เกิดคู่ซ้ำข้ามสาขา", ghost.status === 404 && farRow.status === 404 && farRow.msg === ghost.msg && farRow.pairs === 0 && farRow.owners === "mB", [ghost, farRow]);
  const visits = [await hit409(staffA, "link", "mVisit", "mA"), await hit409(staffA, "resolve", "mVisit", "mA"), await hit409(staffA, "resolve", "mA", "mVisit")];
  const same_ = [await hit409(staffA, "link", "mA2", "mA"), await hit409(staffA, "resolve", "mA", "mA"), await hit409(FREE["เจ้าของ"], "link", "mB", "mA"), await hit409(FREE["ไม่จำกัด *"], "resolve", "mB", "mA"), await hit409(FREE["คีย์ API"], "link", "mB", "mA")];
  chk("Z3.7", "ชนกับคนที่แค่เคยแวะ (มองเห็นได้) = 409 แต่ไม่เกิดคู่ซ้ำข้ามสาขา · ในสาขาตน/เจ้าของ/ไม่จำกัด/คีย์ = 409 และตั้งคู่ซ้ำเหมือนเดิม", visits.every((r) => r.status === 409 && r.pairs === 0) && JSON.stringify(same_.map((r) => [r.status, r.pairs])) === JSON.stringify([[409, 1], [200, 0], [409, 1], [409, 1], [409, 1]]), [visits, same_]);
});
await section("Z4", async () => {
  const link = (m: string) => run(() => call("members.identities.link", staffA, { id: m }, { channel: "LINE", externalId: "Umine" }));
  const setMail = (m: string, email: string) => run(() => profile.updateMember(ctx, staffA, m, { fields: { email } }));
  // ข้อมูลที่ซ้ำอยู่ก่อนแล้ว: mA ไม่มีเบอร์ อีเมลต่างตัวพิมพ์กับ mB
  world(); cust("mA").phone = null; cust("mA").email = "B_1@x.com";
  const dup = await link("mA");
  chk("Z4.1", "ผูกไลน์ให้สมาชิกที่อีเมลไปตรงกับคนอื่น (ต่างตัวพิมพ์) = ปฏิเสธก่อนเขียน ไม่มีแถวค้างของอีกคน ล็อกอินไม่ได้", !dup.ok && T.memberChannelIdentity!.length === 0 && !writes.length && (await loginAs()) === null, [dup, T.memberChannelIdentity, writes]);
  world(); cust("mA").phone = null; cust("mA").email = "Me@X.com";
  const odd = await link("mA");
  chk("Z4.2", "สมาชิกที่อีเมลมีตัวพิมพ์ใหญ่ (ไม่ซ้ำใคร) ผูกได้ ลงที่ตัวเขาเอง", odd.ok && odd.val.customerId === "mA" && (await loginAs()) === "mA", odd);
  world();
  const near = await setMail("mA", "B_1@X.com");
  const wild = await setMail("mA", "bX1@x.com");
  const lit = await setMail("mA", "b%@x.com");
  chk("Z4.3", "ตั้งอีเมลที่ซ้ำคนอื่นแบบต่างตัวพิมพ์ไม่ได้ · อักษร _ % ในอีเมลไม่ถูกตีความเป็นตัวแทน", !near.ok && near.msg !== "" && wild.ok && lit.ok, [near, wild, lit]);
  world(); cust("mA").email = "B_1@x.com";
  const keep = [await run(() => profile.updateMember(ctx, staffA, "mA", { fields: { email: "B_1@x.com", firstName: "แก้ได้" } })), await setMail("mA", "b_1@X.com"), await setMail("mA", "b_1@x.com")];
  chk("Z4.4", "ข้อมูลเดิมที่ซ้ำอยู่แล้วยังแก้ช่องอื่นได้ (อีเมลไม่เปลี่ยนคน = ไม่ตรวจ) · เปลี่ยนให้ตรงกันทุกตัวอักษรยังไม่ได้เหมือนเดิม", keep[0]!.ok && cust("mA").firstName === "แก้ได้" && keep[1]!.ok && !keep[2]!.ok, keep);
  world(); cust("mB").email = "Mix_1@X.com";
  const old = await run(() => members.updateCustomer({ tenantId: "t" }, staffA, "mA", { email: "mix_1@x.com" }));
  chk("Z4.5", "หน้าแก้ข้อมูลแบบเดิม: อีเมลซ้ำคนอื่นแบบต่างตัวพิมพ์ = ไม่ได้เหมือนกัน", !old.ok, old);
  const save = (patch: Any) => run(() => members.updateCustomer({ tenantId: "t" }, staffA, "mA", patch));
  const twins = () => { world(); cust("mA").email = "B_1@x.com"; };
  twins(); const who = await profile.memberIdByContact(ctx, { email: "b_1@x.com" });
  const whole = await save({ name: "แก้ชื่อ", phone: "0811111111", email: "B_1@x.com" }); const after = [cust("mA").email, cust("mA").name, await profile.memberIdByContact(ctx, { email: "b_1@x.com" })];
  const lower = await save({ email: " b_1@X.com " }); after.push(cust("mA").email);
  chk("Z4.6", "หน้าแก้ข้อมูลแบบเดิม: บันทึกทั้งฟอร์มโดยอีเมลต่างแค่ตัวพิมพ์ = คงอีเมลเดิมไว้ ไม่เขียนตัวเล็กทับ (สองคนไม่กลายเป็นอีเมลเดียวกัน ค้นแล้วได้คนเดิม) · ช่องอื่นบันทึกได้", who === "mB" && whole.ok && lower.ok && JSON.stringify(after) === JSON.stringify(["B_1@x.com", "แก้ชื่อ", "mB", "B_1@x.com"]), [who, whole, lower, after]);
  twins(); cust("mB").email = "Other@x.com";
  const moved = [await save({ email: "OTHER@x.com" }), await save({ email: "New@X.com" })]; const now_ = cust("mA").email; moved.push(await save({ email: "" }));
  chk("Z4.7", "หน้าแก้ข้อมูลแบบเดิม: เปลี่ยนอีเมลจริง = ตรวจซ้ำไม่สนตัวพิมพ์ แล้วเก็บเป็นตัวเล็กเหมือนเดิม · ล้างค่าได้", !moved[0]!.ok && moved[1]!.ok && now_ === "new@x.com" && moved[2]!.ok && cust("mA").email === null, [moved, now_, cust("mA").email]);
  const dead = async (held?: string, email: string | null = "gone@x.com") => { world(); cust("mA").status = "MERGED"; cust("mA").phone = null; cust("mA").email = email; if (held) T.memberChannelIdentity = [idRow(held)]; const r = await link("mA"); return [r.status, r.msg, writes.length, owners()]; };
  world(); const none = (await link("ghost")).msg;
  const deads = [await dead(), await dead("mA2"), await dead(undefined, null)];
  world(); Object.assign(cust("mA"), { status: "MERGED", email: "gone@x.com" });
  const old_ = [await run(() => call("members.resolve", FREE["เจ้าของ"], {}, { channel: "LINE", externalId: "Umine", phone: "0811111111" })), await run(() => call("members.resolve", FREE["เจ้าของ"], {}, { channel: "LINE", externalId: "Umine", email: "gone@x.com" }))].map((x) => x.val?.customerId ?? null);
  chk("Z4.8", "ผูกไลน์ให้สมาชิกที่ถูกรวมไปแล้ว = ไม่พบ เท่าสมาชิกที่ไม่มีจริง ไม่เขียน (แม้ไม่มีเบอร์/อีเมล) · จับคู่จากเบอร์/อีเมลเดิมของเขาไม่ได้", JSON.stringify(deads) === JSON.stringify([[404, none, 0, ""], [404, none, 0, "mA2"], [404, none, 0, ""]]) && old_.every((x) => x === null) && !T.memberChannelIdentity!.length, [none, deads, old_]);
  world(); T.memberField!.push(field("line2", "TEXT", { isSystem: false, systemKey: null, unique: true, label: "เลขบัตร" })); T.memberFieldValue = [{ id: "fv", tenantId: "t", customerId: "mB", fieldId: "f-line2", valueText: "777" }];
  const rest = [await setMail("mA", "b_1@x.com"), await setMail("mA", "B_1@X.com"), await run(() => profile.updateMember(ctx, staffA, "mA", { fields: { line2: "777" } }))];
  chk("Z4.9", "ค่าซ้ำตอนแก้สมาชิก: รหัสสถานะและข้อความที่ผู้เรียกเห็นเหมือนเดิม", JSON.stringify(rest.map((r) => [r.status, r.msg])) === JSON.stringify([[422, 'มีสมาชิกคนอื่นใช้ email "b_1@x.com" อยู่แล้ว — ตรวจว่าเป็นคนเดียวกันหรือไม่'], [422, 'มีสมาชิกคนอื่นใช้ email "B_1@X.com" อยู่แล้ว — ตรวจว่าเป็นคนเดียวกันหรือไม่'], [409, 'มีสมาชิกคนอื่นใช้ค่า "777" ในฟิลด์ "เลขบัตร" อยู่แล้ว — ฟิลด์นี้ตั้งไว้ว่าห้ามซ้ำ']]), rest);
});
await section("Z5", async () => {
  const go = async (a: Any, owner: string, id = `id-${owner}`) => { world(); T.memberChannelIdentity = [idRow(owner)]; const r = await run(() => call("members.identities.unlink", a, { id: owner, identityId: id }, {})); return { ...r, left: T.memberChannelIdentity!.length }; };
  const ghost = await go(A, "mB", "ghost");
  const no = [await go(A, "mB"), await go(A, "mVisit"), await go(A, "mNone"), await go(A, "mSys2"), await go(FREE["เจ้าของ"], "mSys2")];
  const yes = [await go(A, "mA"), await go(FREE["เจ้าของ"], "mB"), await go(FREE["ไม่จำกัด *"], "mNone")];
  chk("Z5.1", "ถอดไลน์: ลูกค้านอกสาขา/คนละระบบสมาชิก = ไม่พบเท่าแถวที่ไม่มีจริง แถวยังอยู่ · สาขาตน/เจ้าของ/ไม่จำกัด = ได้", ghost.status === 404 && no.every((r) => r.status === 404 && r.msg === ghost.msg && r.left === 1) && yes.every((r) => r.ok && r.left === 0), [ghost, no, yes]);
});

console.log("\n── I นำเข้าไฟล์ ──");
const importA = (await import("@/lib/modules/member/import-actions")) as Any;
await section("I1", async () => {
  const map = { p: "phone", n: "firstName", h: "homeUnitId" };
  const go = async (a: Any, rows: Any[], onDuplicate: string, homeUnitId?: string) => { world(); SESSION = a; const r = await importA.importMembersAction({ systemId: "sys", rows, mapping: map, options: { onDuplicate, ...(homeUnitId ? { homeUnitId } : {}) } }); return { ...(r.data ?? { reason: r.reason }), at: r.data?.errors?.map((e: Any) => e.row).join() ?? "", audit: T.auditLog!.filter((x) => x.action === "member.import").length, homes: T.customer!.filter((c) => /^ใหม่/.test(c.firstName ?? "")).map((c) => c.homeUnitId) }; };
  const fresh = (h: string[]) => h.map((x, i) => ({ p: `089000000${i}`, n: `ใหม่${i}`, h: x }));
  const made = await go(A, fresh(["ua", "ub", "ua"]), "skip");
  const moved = await go(A, [{ p: "0890000001", n: "ใหม่1", h: "ua" }, { p: "0811111111", n: "ย้าย", h: "ub" }, { p: "0890000003", n: "ใหม่3", h: "ua" }], "update");
  chk("I1.1", "แถวที่ระบุสาขาที่ไม่ได้ดูแล (สร้างใหม่ · แก้คนเดิม) = แถวผิดพลาดแถวเดียว แถวอื่นเดินต่อ มีสรุปและบันทึก · ลูกค้าเดิมไม่ถูกย้าย/แก้", made.created === 2 && made.failed === 1 && made.at === "2" && made.audit === 1 && moved.created === 2 && moved.updated === 0 && moved.at === "2" && moved.audit === 1 && cust("mA").homeUnitId === "ua" && cust("mA").firstName !== "ย้าย", [made, moved]);
  world(); SESSION = A;
  const pv = await importA.previewImportAction({ systemId: "sys", rows: fresh(["ua", "ub"]), mapping: map });
  chk("I1.2", "ตรวจไฟล์ก่อนนำเข้าบอกแถวเดียวกันว่าผิด", pv.data?.ok === 1 && pv.data?.err === 1 && pv.data.sample[1].status === "err", pv);
  const sole = [await go(A, fresh([""]), "skip"), await go({ ...A, unitAccess: ["ua", "uc"] }, fresh([""]), "skip"), await go(FREE["เจ้าของ"], fresh(["", "ub"]), "skip"), await go({ ...A, unitAccess: ["ua", "uc"] }, fresh(["", "ua"]), "skip", "uc")];
  chk("I1.3", "ไม่ระบุสาขา: ดูแลสาขาเดียว = สังกัดสาขานั้น · หลายสาขา/เจ้าของ = ว่างเหมือนเดิม · ที่ระบุมา (ทั้งไฟล์/รายแถว) = ตามที่ระบุ", JSON.stringify(sole.map((r) => r.homes)) === JSON.stringify([["ua"], [null], [null, "ub"], ["uc", "ua"]]), sole);
  const boom = async (table: string, onDuplicate: string, phone: string) => { world(); SESSION = A; BOOM = table; const r = await importA.importMembersAction({ systemId: "sys", rows: [{ p: phone, n: "x", h: "ua" }], mapping: map, options: { onDuplicate } }).finally(() => { BOOM = ""; }); return [r.ok, r.data ?? null]; };
  const err = [await boom("customer.update", "update", "0811111111"), await boom("customer.create", "skip", "0890000001")];
  const noPerm = await go({ ...staffA, permissions: { "member.customer.import": true, "member.customer.read": true } }, fresh(["ua"]), "skip");
  chk("I1.4", "ข้อผิดพลาดที่ไม่ใช่เรื่องสาขา (ฐานล่ม · ไม่มีสิทธิ์สร้างสมาชิก) ยังโผล่ ไม่ถูกกลืนเป็นแถวผิดพลาด", err.every((x) => x[0] === false) && !!noPerm.reason, [err, noPerm]);
  const dupFile = async (mail: string, card = "", own?: string) => { world(); if (own) cust("mA").email = own; T.memberField!.push(field("card", "TEXT", { isSystem: false, systemKey: null, unique: true, label: "เลขบัตร" })); T.memberFieldValue = [{ id: "fv", tenantId: "t", customerId: "mB", fieldId: "f-card", valueText: "777" }]; SESSION = A; const r = await importA.importMembersAction({ systemId: "sys", rows: [{ p: "0890000001", n: "ใหม่1" }, { p: "0811111111", n: "สอง", e: mail }, { p: "0890000003", n: "ใหม่3", c: card }, { p: "0890000004", n: "ใหม่4" }], mapping: { p: "phone", n: "firstName", e: "email", c: "card" }, options: { onDuplicate: "update" } }); return [r.ok, r.data?.created, r.data?.updated, r.data?.failed, r.data?.errors?.map((e: Any) => `${e.row}:${e.message.includes("อยู่แล้ว")}`).join(), T.auditLog!.filter((x) => x.action === "member.import").length, cust("mA").firstName ?? null]; };
  const dups = [await dupFile("B_1@x.com"), await dupFile("b_1@x.com"), await dupFile("mine@x.com", "777"), await dupFile("mine@x.com", "778"), await dupFile("b_1@x.com", "", "B_1@x.com")];
  chk("I1.5", "แถวที่อีเมล/ฟิลด์ห้ามซ้ำไปตรงกับคนอื่น (ต่างตัวพิมพ์ · ตรงทุกตัวอักษร · แถวสร้างใหม่) = แถวผิดพลาดแถวเดียว แถวอื่นเดินต่อ มีสรุปและบันทึก", JSON.stringify(dups) === JSON.stringify([[true, 3, 0, 1, "2:true", 1, null], [true, 3, 0, 1, "2:true", 1, null], [true, 2, 1, 1, "3:true", 1, "สอง"], [true, 3, 1, 0, "", 1, "สอง"], [true, 3, 0, 1, "2:true", 1, null]]), dups);
});

await section("I2", async () => {
  const shop = () => { world(); T.businessUnit = [["ua", "สาขาป่าตอง"], ["ub", "Kata Beach"], ["uc", "ซ้ำ"], ["u2", "ซ้ำ"], ["uz", "ร้านระบบอื่น"], ["uold", "ปิดแล้ว", "ARCHIVED"]].map(([id, name, status]) => ({ id, tenantId: "t", name, status: status ?? "ACTIVE" })).concat([{ id: "ux", tenantId: "อื่น", name: "ร้านคนอื่น", status: "ACTIVE" }]); for (const unitId of ["u2", "uold"]) T.appSystemUnit!.push({ tenantId: "t", unitId, type: "MEMBER", systemId: "sys" }); };
  const go = async (a: Any, rows: Any[], homeUnitId?: string, onDuplicate = "update") => { shop(); SESSION = a; const r = await importA.importMembersAction({ systemId: "sys", rows, mapping: { p: "phone", h: "homeUnitId", n: "firstName" }, options: { onDuplicate, ...(homeUnitId ? { homeUnitId } : {}) } }); return { ok: r.ok, reason: r.reason ?? "", up: r.data?.updated, made: r.data?.created, errs: (r.data?.errors ?? []).map((e: Any) => `${e.row}:${e.message}`), homes: ["mA", "mB", "mNone"].map((m) => cust(m).homeUnitId).join() }; };
  const tel = { mA: "0811111111", mB: "0855555555", mNone: "0877777777" };
  const boss = FREE["เจ้าของ"];
  const two = { ...staffA, role: "MANAGER", unitAccess: ["ua", "ub"] };
  const byName = [await go(boss, [{ p: tel.mNone, h: "สาขาป่าตอง" }]), await go(boss, [{ p: tel.mNone, h: "  kata   BEACH " }]), await go(boss, [{ p: tel.mNone, h: "ua" }]), await go(boss, [{ p: tel.mA, h: "Kata Beach" }]), await go(two, [{ p: tel.mA, h: "Kata Beach" }])];
  chk("I2.1", "นำเข้าแบบอัปเดตของเดิม \"เบอร์ + ชื่อสาขา\": เจ้าของตั้งสาขาให้ลูกค้าที่ยังไม่มี/ย้ายได้ (ไม่สนตัวพิมพ์ ช่องว่างเกิน · รหัสภายในยังใช้ได้) · คนดูแลสองสาขาย้ายระหว่างสาขาตนได้", byName.every((r) => r.ok && r.up === 1 && !r.errs.length) && JSON.stringify(byName.map((r) => r.homes)) === JSON.stringify(["ua,ub,ua", "ua,ub,ub", "ua,ub,ua", "ub,ub,", "ub,ub,"]), byName);
  const limited = [await go(A, [{ p: tel.mNone, h: "สาขาป่าตอง" }, { p: tel.mA, n: "เดินต่อ", h: "สาขาป่าตอง" }]), await go(A, [{ p: tel.mA, h: "Kata Beach" }]), await go(A, [{ p: tel.mB, h: "สาขาป่าตอง" }])];
  chk("I2.2", "คนจำกัดสาขาทำแบบเดียวกัน: ลูกค้าไม่มีสาขา/สาขาอื่น/ย้ายออก = แถวผิดพลาด สาขาไม่เปลี่ยน แถวอื่นเดินต่อ", limited.every((r) => r.ok && r.errs.length === 1 && r.errs[0].startsWith("1:") && r.homes === "ua,ub,") && limited[0]!.up === 1 && limited[1]!.up === 0, limited);
  const wrong = await go(boss, [{ p: tel.mNone, h: "ป่าตองง" }, { p: tel.mNone, h: "ซ้ำ" }, { p: tel.mNone, h: "ร้านระบบอื่น" }, { p: tel.mNone, h: "ปิดแล้ว" }, { p: tel.mNone, h: "ร้านคนอื่น" }, { p: tel.mNone, h: "ux" }, { p: "0890000009", h: "ป่าตองง" }, { p: tel.mA, n: "เดินต่อ", h: "" }]);
  chk("I2.3", "ชื่อสาขาที่ไม่พบ/ซ้ำกัน/ของระบบสมาชิกอื่น/ปิดแล้ว/ของร้านอื่น = แถวผิดพลาดบอกชื่อนั้น ไม่หยุดทั้งไฟล์ ไม่สร้างลูกค้า · ช่องว่าง = ไม่แตะสาขา", wrong.ok && wrong.up === 1 && wrong.made === 0 && wrong.errs.length === 7 && ["ป่าตองง", "ซ้ำ", "ร้านระบบอื่น", "ปิดแล้ว", "ร้านคนอื่น", "ux", "ป่าตองง"].every((x, i) => wrong.errs[i].startsWith(`${i + 1}:`) && wrong.errs[i].includes(`"${x}"`)) && wrong.homes === "ua,ub,", wrong);
  shop(); SESSION = boss; const pv = await importA.previewImportAction({ systemId: "sys", rows: [{ p: tel.mNone, h: "สาขาป่าตอง" }, { p: tel.mNone, h: "ป่าตองง" }], mapping: { p: "phone", h: "homeUnitId" } });
  chk("I2.4", "ขั้นตรวจไฟล์บอกชื่อสาขาที่ไม่พบตั้งแต่ก่อนนำเข้า ไม่เขียนอะไร", pv.ok && pv.data.warn === 1 && pv.data.err === 1 && pv.data.sample[1].message.includes("ป่าตองง") && cust("mNone").homeUnitId === null, pv);
  const picked = [await go(boss, [{ p: tel.mNone }], "ua"), await go(boss, [{ p: tel.mNone, h: "Kata Beach" }], "ua"), await go(boss, [{ p: tel.mNone, h: "" }, { p: tel.mB, h: "" }], "ua"), await go(boss, [{ p: tel.mNone, n: "x" }]), await go(A, [{ p: tel.mNone }, { p: tel.mA }], "ua"), await go(two, [{ p: tel.mA }], "ub"), await go(boss, [{ p: tel.mNone }], "kata beach")];
  chk("I2.5", "ช่อง \"สาขาหลัก\" ของหน้านำเข้า + อัปเดตของเดิม: เติมให้เฉพาะลูกค้าที่ยังไม่มีสาขา คนที่มีแล้วไม่ย้าย (คอลัมน์ในไฟล์ชนะ) · ไม่เลือก = ไม่แตะ · คนจำกัดสาขาตั้งให้ลูกค้าไม่มีสาขาไม่ได้", JSON.stringify(picked.map((r) => [r.up, r.errs.length, r.homes])) === JSON.stringify([[1, 0, "ua,ub,ua"], [1, 0, "ua,ub,ub"], [2, 0, "ua,ub,ua"], [1, 0, "ua,ub,"], [1, 1, "ua,ub,"], [1, 0, "ua,ub,"], [1, 0, "ua,ub,ub"]]), picked);
  const off = [await go(boss, [{ p: "0890000009" }], "ux"), await go(boss, [{ p: tel.mNone }], "ghost")];
  chk("I2.6", "เลือกสาขาที่ไม่มีในร้านในช่อง \"สาขาหลัก\" = บอกตั้งแต่ต้น ไม่เขียนอะไร", off.every((r) => !r.ok && r.reason.includes("สาขา") && r.homes === "ua,ub,"), off);
  shop(); T.memberField!.push(field("fav", "LOOKUP", { isSystem: false, systemKey: null, label: "สาขาที่ไปบ่อย", options: { target: "UNIT" } })); SESSION = boss;
  const other = await importA.importMembersAction({ systemId: "sys", rows: [{ p: tel.mA, f: "ghost" }, { p: "0890000009", f: "ghost" }, { p: tel.mB, f: "ub" }], mapping: { p: "phone", f: "fav" }, options: { onDuplicate: "update" } });
  chk("I2.7", "ฟิลด์อื่นที่อ้างรายการที่ไม่มีจริง = แถวผิดพลาด แถวอื่นเดินต่อ", other.ok && other.data.updated === 1 && other.data.errors.map((e: Any) => e.row).join() === "1,2" && other.data.errors.every((e: Any) => e.message.includes("สาขาที่ไปบ่อย")), other);
  const rest = await run(() => profile.updateMember(ctx, boss, "mA", { fields: { fav: "ghost" } }));
  chk("I2.8", "แก้สมาชิกรายคนด้วยรายการที่ไม่มีจริง: รหัสสถานะและข้อความเหมือนเดิม", JSON.stringify([rest.status, rest.msg]) === JSON.stringify([404, 'ไม่พบสาขาที่เลือกไว้ในฟิลด์ "สาขาที่ไปบ่อย" ภายในร้านนี้ — เลือกใหม่จากรายการ']), rest);
  // ช่องสาขาหลัก = เติมคนที่ยังว่าง · ย้ายคนที่มีสาขาแล้ว = คอลัมน์สาขาในไฟล์ของแถวนั้นเท่านั้น
  const mix = await go(boss, [{ p: tel.mB, n: "ข", h: "" }, { p: tel.mNone, h: "" }, { p: tel.mA, h: "Kata Beach" }], "ua");
  const logOf = (id: string) => T.auditLog!.filter((x) => x.targetId === id && x.action === "member.updated").map((x) => [x.before ?? null, x.after]);
  chk("I2.9", "เจ้าของเลือกช่องสาขา ก + อัปเดตของเดิม: คนสาขา ข ไม่ย้าย (ข้อมูลอื่นแก้ได้) · คนไม่มีสาขาได้สาขา ก · แถวที่ใส่คอลัมน์สาขาย้ายได้ · บันทึกเก็บสาขาเดิมเฉพาะแถวที่เปลี่ยนสาขา", mix.ok && mix.up === 3 && !mix.errs.length && mix.homes === "ub,ub,ua" && cust("mB").firstName === "ข" && JSON.stringify(logOf("mA")) === JSON.stringify([[{ homeUnitId: "ua" }, { changedKeys: ["homeUnitId"], homeUnitId: "ub" }]]) && JSON.stringify(logOf("mNone")) === JSON.stringify([[{ homeUnitId: null }, { changedKeys: ["homeUnitId"], homeUnitId: "ua" }]]) && JSON.stringify(logOf("mB")) === JSON.stringify([[null, { changedKeys: ["firstName"] }]]), [mix, logOf("mA"), logOf("mNone"), logOf("mB")]);
  shop(); SESSION = boss; const skip = await importA.importMembersAction({ systemId: "sys", rows: [{ p: tel.mNone, n: "x" }], mapping: { p: "phone", n: "firstName" }, options: { onDuplicate: "skip", homeUnitId: "ua" } });
  chk("I2.10", "โหมดข้าม + ช่องสาขาหลัก: ลูกค้าเดิมที่ยังไม่มีสาขา = ข้าม 1 คน สาขาคงว่าง ข้อมูลไม่ถูกแก้", skip.ok && skip.data.skipped === 1 && skip.data.updated === 0 && cust("mNone").homeUnitId === null && !cust("mNone").firstName, [skip, cust("mNone")]);
  const loose = async (h: string) => { shop(); T.appSystemUnit = T.appSystemUnit!.filter((x) => x.type !== "MEMBER"); SESSION = boss; const r = await importA.importMembersAction({ systemId: "sys", rows: [{ p: tel.mNone, h }], mapping: { p: "phone", h: "homeUnitId" }, options: { onDuplicate: "update" } }); return [r.data?.updated, r.data?.failed, cust("mNone").homeUnitId]; };
  const free = [await loose("สาขาป่าตอง"), await loose("ร้านระบบอื่น"), await loose("ปิดแล้ว"), await loose("ร้านคนอื่น")];
  chk("I2.11", "ระบบสมาชิกที่ไม่ผูกสาขาใดเลย: ใส่ชื่อสาขาไหนของร้านก็ได้ · สาขาที่ปิดแล้ว/ของร้านอื่น = ไม่พบ", JSON.stringify(free) === JSON.stringify([[1, 0, "ua"], [1, 0, "uz"], [0, 1, null], [0, 1, null]]), free);
  // สระอำ: ตัวเดียว (U+0E33) · แยก "ํ" + "า" · แยกแล้ววรรณยุกต์อยู่หลัง "ํ" — ทดสอบทั้งฝั่งไฟล์และฝั่งชื่อสาขาที่ร้านตั้ง
  const AM = ["บางน\u0E49\u0E33", "บางน\u0E49\u0E4D\u0E32", "บางน\u0E4D\u0E49\u0E32"];
  const spell = async (unitName: string, h: string) => { shop(); T.businessUnit!.find((u) => u.id === "ua").name = unitName; SESSION = boss; const r = await importA.importMembersAction({ systemId: "sys", rows: [{ p: tel.mNone, h }], mapping: { p: "phone", h: "homeUnitId" }, options: { onDuplicate: "update" } }); return r.data?.updated === 1 && cust("mNone").homeUnitId === "ua"; };
  const am: boolean[] = []; for (const u of AM) for (const h of AM) am.push(await spell(u, h));
  am.push(await spell("สาขาตลาดคำ", "สาขาตลาดค\u0E4D\u0E32"));
  chk("I2.12", "ชื่อสาขาที่มีสระอำ: พิมพ์แบบตัวเดียวหรือแบบแยกตัว (มี/ไม่มีวรรณยุกต์) = สาขาเดียวกัน ทั้งในไฟล์และในชื่อที่ร้านตั้ง · คำอื่นยังไม่พบ", am.every(Boolean) && !(await spell("บางน้ำ", "บางนา")), am);
});

console.log("\n── E ลบข้อมูล: ลูกค้าขอไว้ก่อน แล้วร้านกดลบ ──");
await section("E1", async () => {
  const me = (m: string) => ({ userId: "", role: "CUSTOMER", unitAccess: [], permissions: {}, customerId: m });
  const state = () => T.memberPrivacyRequest!.map((r) => `${r.type}:${r.status}`).join();
  const erased = (m: string) => cust(m).name === privacy.ERASED_NAME && cust(m).phone === null;
  world(); await privacy.requestErase(ctx, me("mB"), "mB", "LIFF");
  const twice = await run(() => privacy.requestErase(ctx, me("mB"), "mB", "LIFF"));
  const before = [erased("mB"), state()];
  const boss = await run(() => privacy.requestErase(ctx, FREE["เจ้าของ"], "mB", "STAFF"));
  chk("E1.1", "ไม่มีสายอนุมัติ: ลูกค้าขอเอง = ค้างรอร้าน (ขอซ้ำไม่ลบ) · เจ้าของกดลบ = ลบจริง ปิดคำขอค้างของลูกค้า ไม่เกิดคำขอซ้อน", JSON.stringify(before) === JSON.stringify([false, "ERASE:PENDING"]) && twice.val?.status === "PENDING" && boss.val?.status === "DONE" && erased("mB") && state() === "ERASE:DONE", [before, twice, boss, state()]);
  world(); await privacy.requestErase(ctx, me("mB"), "mB", "LIFF");
  const no = [await run(() => privacy.requestErase(ctx, staffA, "mB", "STAFF")), await run(() => privacy.requestErase(ctx, { ...FREE["ไม่จำกัด []"], permissions: { "member.customer.read": true } }, "mB", "STAFF"))];
  chk("E1.2", "คนจำกัดสาขาอื่น/คนไม่มีสิทธิ์ลบ กดไม่ได้ คำขอของลูกค้ายังค้าง", no[0]!.status === 404 && no[1]!.status === 403 && !erased("mB") && state() === "ERASE:PENDING", [no, state()]);
  world(); await privacy.requestErase(ctx, me("mB"), "mB", "LIFF"); T.memberPrivacyRequest!.push({ id: "old", tenantId: "t", customerId: "mB", type: "DELETE", status: "APPROVED", createdAt: new Date(NOW - 9e6) });
  await privacy.eraseMember(ctx, "mB", { requestId: "old" });
  const both = state();
  world(); await privacy.requestErase(ctx, me("mA"), "mA", "LIFF"); await privacy.requestErase(ctx, me("mB"), "mB", "LIFF"); await privacy.eraseMember(ctx, "mB");
  chk("E1.3", "ลบแล้วปิดคำขอค้างของคนนั้นครบทั้งสองชนิด · คำขอของคนอื่นไม่ถูกแตะ", both === "ERASE:DONE,DELETE:DONE" && state() === "ERASE:PENDING,ERASE:DONE", [both, state()]);
  world(false, true); const own = await run(() => privacy.requestErase(ctx, me("mB"), "mB", "LIFF"));
  const wait = await run(() => privacy.requestErase(ctx, FREE["เจ้าของ"], "mB", "STAFF"));
  const mid = [erased("mB"), state(), T.approvalRequest!.length];
  await privacy.applyEraseApproved(ctx, { requestId: own.val.requestId, approved: true });
  chk("E1.4", "มีสายอนุมัติ: เจ้าของกดซ้ำ = คืนคำขอเดิม รออนุมัติ ไม่ลบ ไม่ยื่นซ้อน · อนุมัติแล้วลบและปิดคำขอ (ชนิดที่ลูกค้าขอเอง)", wait.val?.status === "PENDING" && wait.val?.requestId === own.val?.requestId && wait.val?.approvalRequestId === own.val?.approvalRequestId && JSON.stringify(mid) === JSON.stringify([false, "ERASE:PENDING", 1]) && erased("mB") && state() === "ERASE:DONE", [own, wait, mid, state()]);
  world(); await privacy.requestErase(ctx, me("mB"), "mB", "LIFF"); T.approvalPolicy = [{ id: "pe", tenantId: "t", entityType: "member.erase", active: true, unitId: null, systemId: null, minAmountSatang: null, maxAmountSatang: null, steps: [{ order: 1, approverRole: "OWNER" }] }];
  const late = [await run(() => privacy.requestErase(ctx, FREE["เจ้าของ"], "mB", "STAFF")), await run(() => privacy.requestErase(ctx, FREE["เจ้าของ"], "mB", "STAFF"))];
  chk("E1.5", "ร้านเพิ่งตั้งสายอนุมัติหลังลูกค้าขอ: เจ้าของกด = คำขอเดิมเข้าสายอนุมัติครั้งเดียว ไม่ลบทันที", late.every((r) => r.val?.status === "PENDING" && r.val?.approvalRequestId) && T.approvalRequest!.length === 1 && !erased("mB") && state() === "ERASE:PENDING", [late, state()]);
  world(false, true); await privacy.requestErase(ctx, me("mB"), "mB", "LIFF"); T.approvalPolicy = [];
  const off = await run(() => privacy.requestErase(ctx, FREE["เจ้าของ"], "mB", "STAFF"));
  chk("E1.6", "คำขอเข้าสายอนุมัติแล้วร้านถอดสายทีหลัง: กดลบ = ยังรอผลอนุมัติใบเดิม ไม่ลบข้ามสาย", off.val?.status === "PENDING" && !erased("mB") && state() === "ERASE:PENDING", [off, state()]);
});

console.log("\n── W ปุ่มหน้าเว็บส่งคนกดจริง ──");
await section("W1", async () => {
  const subA = (await import("@/lib/modules/member/subscription-actions")) as Any;
  const custA = (await import("@/lib/modules/member/customer-actions")) as Any;
  const dupA = (await import("@/lib/modules/member/duplicates-actions")) as Any;
  const form = (o: Record<string, string>) => { const f = new FormData(); Object.entries(o).forEach(([k, v]) => f.set(k, v)); return f; };
  const join = async (a: Any, customerId: string) => { reset(); T.memberSubscription = []; SESSION = a; const r = await run(() => subA.subscribeAction(form({ systemId: "sys", customerId, planId: "plan" }))); return [r.status, T.memberSubscription!.length]; };
  const quit = async (a: Any, subId: string) => { reset(); SESSION = a; const r = await run(() => subA.cancelSubscriptionAction(form({ systemId: "sys", subId }))); return [r.status, T.memberSubscription!.find((x) => x.id === subId)?.status]; };
  const got = [await join(staffA, "mB"), await join(staffA, "mVisit"), await join(staffA, "mA"), await join(FREE["เจ้าของ"], "mB"), await quit(staffA, "sB"), await quit(staffA, "sA"), await quit(FREE["เจ้าของ"], "sB")];
  chk("W1.1", "แพ็กเกจ (สมัคร/ยกเลิก): คนจำกัดสาขากับลูกค้าสาขาอื่น = ไม่พบ ไม่เขียน · สาขาตน/เจ้าของได้", JSON.stringify(got) === JSON.stringify([[404, 0], [404, 0], [200, 1], [200, 1], [404, "ACTIVE"], [200, "CANCELLED"], [200, "CANCELLED"]]), got);
  const edit = async (a: Any, customerId: string) => { reset(); SESSION = a; const r = await custA.updateCustomerAction({ status: "idle" }, form({ customerId, name: "ใหม่" })); return [r.status, r.message ?? "", cust(customerId)?.name === "ใหม่"]; };
  const [far, visit, ghost, near, boss] = [await edit(staffA, "mB"), await edit(staffA, "mVisit"), await edit(staffA, "ghost"), await edit(staffA, "mA"), await edit(FREE["เจ้าของ"], "mB")];
  chk("W1.2", "แก้ข้อมูลหน้าเดิม: ใช้สาขาของคนที่กดจริง", [far, visit].every((x) => x[0] === "error" && !x[2] && x[1] === ghost![1]) && near![2] === true && boss![2] === true, [far, visit, ghost, near, boss]);
  const pairs = async (a: Any, sw = false) => { reset(sw); ["mA", "mA2", "mB", "mVisit"].forEach((id) => { cust(id).partyId = `p-${id}`; }); T.partyMergeCandidate = [["mA", "mA2"], ["mA", "mVisit"], ["mA2", "mB"]].map(([x, y]) => ({ id: `${x}+${y}`, tenantId: "t", status: "OPEN", partyAId: `p-${x}`, partyBId: `p-${y}`, reason: "PHONE" })); SESSION = a; const r = await dupA.findDuplicatesAction({ systemId: "sys" }); return r.ok ? r.data.map((x: Any) => x.id).join(" ") : r.reason; };
  const seen = [await pairs(A), await pairs(A, true), await pairs(FREE["เจ้าของ"])];
  chk("W1.3", "หน้าตัวซ้ำ: คนจำกัดสาขาเห็นเฉพาะคู่ที่กดรวมได้จริง (คนที่แค่เคยแวะไม่นับ) · เจ้าของเห็นครบ", seen[0] === "mA+mA2" && seen[1] === "mA+mA2" && seen[2] === "mA+mA2 mA+mVisit mA2+mB", seen);
});
await section("W2", async () => {
  reset(); const c = await run(() => call("coupons.issuePerMember", A, { id: "cp" }, { customerIds: ["mA", " mA ", "mA", "mA2"] }));
  const made = T.coupon!.length - 1;
  reset(); const v0 = T.voucher!.length; const v = await run(() => call("vouchers.issue", A, {}, { customerIds: ["mA", "mA", "mA2"], origin: "MANUAL", adhoc: { kind: "FIXED", value: 500, validDays: 30 } }));
  chk("W2.1", "ชื่อผู้รับซ้ำ: คูปองรายคน/voucher ออกคนละหนึ่งใบ", c.ok && made === 2 && v.ok && T.voucher!.length - v0 === 2, [c, made, v, T.voucher!.length - v0]);
});

console.log(`\n===== รอบ 16 สาขาของมูลค่า (ฐานปลอม) =====\nผ่าน ${n - fails.length}/${n}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: n, passed: n - fails.length, findings: fails })}`);
process.exit(fails.length > 0 ? 1 : 0);
