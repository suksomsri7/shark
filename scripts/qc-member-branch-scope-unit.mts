// QC — รอบ 16: งานหลังร้านที่แตะมูลค่า จำกัดตามสาขาเสมอ (ไม่ต่อฐาน · ฐานปลอมในหน่วยความจำ)
//   G = จุดกลาง `mayHandleValue` · A = ปรับแต้ม · S = ยกเลิกตรา · R = ส่งมอบ/ยกเลิกการแลก/แลก · V = ยกเลิก voucher · T = ตั้งระดับ
//   L = ทางเก่าที่บังคับ actor · C = แก้ข้อมูลหน้าเดิม · P = ด่านทางแอป + รายการรอรับของ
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
  if (op === "update") { const r = found()[0]; if (!r) throw new Error(`ไม่มีแถว ${m}`); return put(r, a.data); }
  if (op === "updateMany") { const f = found(); f.forEach((r) => put(r, a.data)); return { count: f.length }; }
  throw new Error(`ฐานปลอมไม่รู้จัก ${m}.${op}`);
} });
const fake: Any = new Proxy({}, { get: (_t, k: string) => (k === "then" ? undefined : k === "$extends" ? () => fake : k === "$queryRaw" || k === "$queryRawUnsafe" ? async () => [] : k === "$executeRaw" || k === "$executeRawUnsafe" ? async () => 0 : k === "$transaction" ? async (f: Any) => (typeof f === "function" ? f(fake) : Promise.all(f)) : table(k)) });
(globalThis as Any).prisma = fake;
for (const [k, v] of Object.entries({ DATABASE_URL: "postgresql://none.invalid/none", DIRECT_URL: "postgresql://none.invalid/none", SESSION_SECRET: "x".repeat(40), SHARK_AI_MOCK: "1" })) process.env[k] = v;

// ═══ โลกทดสอบ: ร้านเดียว · ระบบสมาชิก sys (หลัก) + sys2 · สาขา ua ub uc ═══
const NOW = Date.now();
const reset = (allBranches = false, policy = false) => {
  writes = [];
  const c = (id: string, homeUnitId: string | null, memberSystemId = "sys") => ({ id, tenantId: "t", memberSystemId, homeUnitId, name: `ชื่อ ${id}`, memberCode: id, phone: null, email: null, marketingConsent: false, consentAt: null, partyId: "p", status: "ACTIVE", tierDefId: "tdOld" });
  const red = (id: string, customerId: string, redeemedUnitId: string | null, status = "PENDING") => ({ id, tenantId: "t", systemId: "rwd", rewardId: "rw", customerId, redeemedUnitId, status, pointsCost: 0, code: id, qrCode: `q-${id}`, expiresAt: new Date(NOW + 9e8), createdAt: new Date(NOW), updatedAt: new Date(NOW) });
  const ev = (id: string, progressId: string, unitId: string | null, byUserId = "someone", ago = 0, x: Any = {}) => ({ id, tenantId: "t", progressId, type: "ADD", refType: "MANUAL", refId: null, count: 1, unitId, byUserId, createdAt: new Date(NOW - ago), ...x });
  const v = (id: string, customerId: string, systemId = "sys", status = "ACTIVE") => ({ id, tenantId: "t", systemId, customerId, status, originRef: null });
  T = {
    appSystem: [{ id: "sys", tenantId: "t", type: "MEMBER", settings: { member: { visibility: { allBranches } } } }, { id: "sys2", tenantId: "t", type: "MEMBER", settings: { member: { visibility: { allBranches } } } }],
    appSystemUnit: [...["ua", "ub", "uc"].flatMap((unitId) => [["MEMBER", "sys"], ["POINT", "pt"], ["REWARD", "rwd"]].map(([type, systemId]) => ({ tenantId: "t", unitId, type, systemId }))), { tenantId: "t", unitId: "u2", type: "MEMBER", systemId: "sys2" }],
    businessUnit: ["ua", "ub", "uc"].map((id) => ({ id, tenantId: "t", name: id, status: "ACTIVE" })),
    customer: [c("mA", "ua"), c("mB", "ub"), c("mVisit", "ub"), c("mNone", null), c("mSys2", "ua", "sys2")],
    memberActivity: [{ id: "a1", tenantId: "t", customerId: "mVisit", unitId: "ua", module: "pos" }],
    pointSettings: [{ tenantId: "t", satangPerPoint: 2500, active: true, expiryMode: "NEVER", expiryMonths: 12, adjustApprovalOver: 100, remindDays: [] }],
    pointBalance: ["mA", "mB", "mVisit", "mNone", "mSys2"].map((customerId) => ({ tenantId: "t", systemId: "pt", customerId, systemId_: 0, balance: 50 })),
    pointLedger: [["d-A", "mA"], ["d-B", "mB"], ["d-AB", "mA"], ["d-AB", "mB"]].map(([refId, customerId], i) => ({ id: `led${i}`, tenantId: "t", systemId: "pt", customerId, unitId: "ua", delta: 5, type: "EARN", refType: "PosSale", refId, lotId: null, idempotencyKey: `seed${i}`, createdAt: new Date(NOW) })),
    approvalPolicy: policy ? ["member.point.adjust", "member.tier.manual"].map((entityType) => ({ id: entityType, tenantId: "t", entityType, active: true, unitId: null, systemId: null, minAmountSatang: null, maxAmountSatang: null, steps: [{ order: 1, approverRole: "OWNER" }] })) : [],
    stampCard: [{ id: "card", tenantId: "t", systemId: "sys" }, { id: "card2", tenantId: "t", systemId: "sys2" }],
    stampCardProgress: [["pA", "mA"], ["pB", "mB"], ["pVisit", "mVisit"], ["pNone", "mNone"]].map(([id, customerId]) => ({ id, tenantId: "t", cardId: "card", customerId, stamps: 5, completedAt: null })).concat([{ id: "p2", tenantId: "t", cardId: "card2", customerId: "mSys2", stamps: 5, completedAt: null }]),
    stampEvent: [
      ev("eA", "pA", null), ev("eB", "pB", null), ev("eVisit", "pVisit", null), ev("eNone", "pNone", null), ev("eSys2", "p2", null), ev("eSys2ua", "p2", "ua"),
      ev("eBatA", "pB", "ua"), ev("eAatB", "pA", "ub"), ev("eOwnNow", "pB", null, "me", 30_000), ev("eOwnLate", "pB", null, "me", 121_000), ev("eOwnUsed", "pB", null, "me", 1_000, { count: 9 }),
      ev("eDone", "pB", null, "someone", 0, { type: "USE" }), ev("eSale", "pA", "ua", "x", 0, { refType: "SALE", refId: "sale1" }), ev("eSale2", "p2", "u2", "x", 0, { refType: "SALE", refId: "sale1" }),
    ],
    reward: [{ id: "rw", tenantId: "t", systemId: "rwd", name: "แก้ว", active: true, unitIds: [], tierDefIds: [], stock: 10, pointsCost: 0, stampsCost: null, stampCardId: null, pickupDays: 7, perMemberMonthly: null, startAt: null, endAt: null, kind: "ITEM" }],
    rewardRedemption: [red("rA", "mA", null), red("rB", "mB", null), red("rVisit", "mVisit", null), red("rNone", "mNone", null), red("rSys2", "mSys2", null), red("rBatA", "mB", "ua"), red("rAatB", "mA", "ub"), red("rBdone", "mB", null, "FULFILLED"), red("rBgone", "mB", null, "CANCELLED")],
    voucher: [v("vA", "mA"), v("vB", "mB"), v("vVisit", "mVisit"), v("vNone", "mNone"), v("vSys2", "mSys2", "sys2"), v("vBused", "mB", "sys", "USED"), v("vBgone", "mB", "sys", "CANCELLED")],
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
  const [fresh, late, other, sys2] = [await own("eOwnNow"), await own("eOwnLate"), await own("eB"), await own("eSys2")];
  chk("S2.1", "ตราที่กดเองใน 2 นาที: ย้อนได้แม้ลูกค้าสังกัดสาขาอื่น · เลยเวลา/ของคนอื่น = 403 · ระบบสมาชิกอื่น = ไม่พบ", fresh.ok && late.status === 403 && other.status === 403 && sys2.status === 404, [fresh, late, other, sys2]);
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
  chk("L4.2", "งานของระบบ ({ system }) ไม่ถูกจำกัดสาขา", all.every((x) => x.ok && x.val.ok !== false), all);
});

console.log("\n── C หน้าเดิม /app/members/[id] ──");
await section("C", async () => {
  const save = async (a: Any, id: string, sw = false) => { reset(sw); const r = await run(() => members.updateCustomer({ tenantId: "t" }, a, id, { name: "ใหม่" })); return { ...r, saved: T.customer!.some((c) => c.name === "ใหม่") }; };
  const [near, visit, far, farOn, ghost, boss] = [await save(A, "mA"), await save(A, "mVisit"), await save(A, "mB"), await save(A, "mB", true), await save(A, "ghost"), await save(FREE["เจ้าของ"], "mB")];
  chk("C.1", "แก้ข้อมูลหน้าเดิม: กฎเดียวกับ updateMember (สาขาตน/เคยใช้บริการ) · สาขาอื่น = ไม่พบแม้สวิตช์เปิด · เจ้าของได้", near.saved && visit.saved && boss.saved && [far, farOn].every((x) => !x.ok && !x.saved && x.msg === ghost.msg), [near, visit, far, farOn, ghost, boss]);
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

console.log(`\n===== รอบ 16 สาขาของมูลค่า (ฐานปลอม) =====\nผ่าน ${n - fails.length}/${n}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: n, passed: n - fails.length, findings: fails })}`);
process.exit(fails.length > 0 ? 1 : 0);
