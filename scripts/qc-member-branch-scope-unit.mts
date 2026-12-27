// QC — รอบ 16: งานหลังร้านที่แตะมูลค่า จำกัดตามสาขาเสมอ (ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   G = จุดกลาง `mayHandleValue` · A = ปรับแต้ม · S = ยกเลิกตรา · R = ส่งมอบ/ยกเลิกการแลก/แลก · V = ยกเลิก voucher · T = ตั้งระดับ
//   L = ทางเก่าที่บังคับ actor · C = แก้ข้อมูลหน้าเดิม · P = ด่านทางแอป + รายการรอรับของ
//   H = สาขาสังกัด (ย้าย/แก้ไข/รวม) · D = ปุ่มแลกของหน้าเว็บ · Y = ออก/คืน voucher · คูปองรายคน · บัตรของขวัญ · ลบข้อมูล · แพ็กเกจ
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
const REL: Record<string, Record<string, [string, string]>> = {
  stampEvent: { progress: ["stampCardProgress", "progressId"] },
  stampCardProgress: { card: ["stampCard", "cardId"] },
  rewardRedemption: { reward: ["reward", "rewardId"] },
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

console.log(`\n===== รอบ 16 สาขาของมูลค่า (ฐานปลอม) =====\nผ่าน ${n - fails.length}/${n}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: n, passed: n - fails.length, findings: fails })}`);
process.exit(fails.length > 0 ? 1 : 0);
