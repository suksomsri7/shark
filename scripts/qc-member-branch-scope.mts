// QC — รอบ 16: งานหลังร้านที่แตะมูลค่า จำกัดตามสาขาเสมอ (ฐานจริง QC) · ทางบริการ + ทาง REST/แอป + ข้อเสนอ AI ที่คนกดยืนยัน
//   X = ข้ามระบบสมาชิกในร้านเดียวกัน (บั๊กเดิม) · W = หกงาน × ใคร × สวิตช์ · B = คนเคยซื้อ · R = สาขาที่แลก · S = ย้อนตราตัวเอง · U = สาขาที่ส่งมอบ · L = ทางเก่า
//   รอบ 16ข: Y = ของมูลค่าที่เหลือ + แก้ไข/รวม/ลบ · H = ย้ายสาขาสังกัด + ลูกค้าไม่มีสังกัด · D = แลกจากหน้าเว็บ/สวิตช์ปิด · K = หน้าขายจริง + งานของบิล · P = ผู้เสนอที่จำกัดสาขา
//   รอบ 16ค (ต่อท้าย Y): แผงแชทผูก/สมัครจากแชท · members.resolve · identities.link/unlink · นำเข้าไฟล์ · ลบข้อมูลที่ลูกค้าขอไว้ก่อน — ตามด้วยล็อกอินไลน์จริง
//
// ร้านชั่วคราว `qc-m16-<rand>-*` สร้างเองลบเองเมื่อจบ (ไม่แตะ seed) · ต้องมีคอลัมน์ RewardRedemption.redeemedUnitId แล้ว
// คู่กับชุดฐานปลอม scripts/qc-member-branch-scope-unit.mts
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-branch-scope.mts
// 🔴 ห้ามรันชุดนี้คู่กับชุดอื่นบนฐานเดียวกัน — ข้อความเข้าเรียก `scheduleDrain()` ซึ่งระบายคิวงานทั้งฐาน
//    ชุดนี้ปิดการระบายของโพรเซสตัวเองไว้ (ดู "ปิดการระบายคิว") จึงไม่แตะคิวของชุดอื่น แต่ชุดอื่นที่ระบายคิวยังหยิบงานของร้านชั่วคราวนี้ได้
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { createHash, createHmac, randomBytes } from "node:crypto";

// ปิดการระบายคิว: ช่อง "กำลังระบายอยู่" ของ core/after-drain.ts เป็นของกลางทั้งโพรเซส — จองไว้ด้วยงานที่ไม่มีวันจบ
//   ⇒ ทุก `scheduleDrain()` ถือว่ามีคนระบายให้แล้ว ไม่แตะคิวของใคร (ข้อ DRAIN พิสูจน์ · ชุดนี้ไม่มีข้อไหนรอผลจากคิว)
(globalThis as Any)[Symbol.for("shark.core.after-drain.state")] = { seq: 0, running: { startSeq: Infinity, done: new Promise<void>(() => {}) }, queued: null, warnedAt: 0 };

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 1500) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, name: string, ok: boolean, act: unknown) => {
  cks.push({ id: `M16-${id}`, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [M16-${id}] ${name}${ok ? "" : ` — ${cut(act)}`}`);
};
/** หมวดทั้งหมดตามลำดับที่รัน — ล้มกลางทางแล้วต้องบอกว่าหมวดไหนยังไม่ได้รัน (ตัวเลข "ผ่าน n/m" นับเฉพาะข้อที่รันแล้ว) */
const PLAN: [string, string][] = [["X", "ข้ามระบบสมาชิก"], ["W", "หกงาน"], ["R", "สาขาที่แลก"], ["S", "ย้อนตราตัวเอง"], ["A", "หลังอนุมัติ"], ["L", "ทางเก่า"], ["Y", "ของมูลค่าที่เหลือ"], ["Y2", "ผูกช่องทาง/นำเข้า/ลบข้อมูล"], ["H", "สาขาสังกัด"], ["D", "แลกของรางวัล"], ["K", "หน้าขาย"], ["P", "ผู้เสนอที่จำกัดสาขา"]];
let at = -1;
const begin = (id: string, title: string) => { at++; if (PLAN[at]?.[0] !== id) throw new Error(`หมวด ${id} ไม่ตรงลำดับใน PLAN`); console.log(`── ${id} ${title} ──`); };
let notRun: string[] = [];
const rand = randomBytes(4).toString("hex");
const TAG = `qc-m16-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const CONNS: string[] = [];
type Handler = (req: Request, ctx: { params: Promise<Any> }) => Promise<Response>;
type Out = { ok: boolean; status: number; msg: string; val?: Any };

try {
  {
    const { scheduleCoalescedDrain } = await import("@/lib/core/after-drain");
    let drained = 0;
    for (let i = 0; i < 2; i++) scheduleCoalescedDrain(async () => { drained++; });
    await new Promise((r) => setTimeout(r, 50));
    chk("DRAIN", "ชุดนี้ไม่ระบายคิวงานของฐาน", drained === 0, drained);
    if (drained) throw new Error("ปิดการระบายคิวไม่สำเร็จ — หยุดก่อนแตะฐาน");
  }
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Record<string, Handler>;
  const rest = (await import("@/app/api/v1/member/[...path]/route" as string)) as Record<string, Handler>;
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const { issueMobileToken } = await import("@/lib/mobile/auth");
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const { mapError } = (await import("@/lib/api/respond")) as Any;
  const { toMemberActor } = (await import("@/lib/modules/member")) as Any;
  const { setSeesAllBranches } = (await import("@/lib/modules/member/visibility")) as Any;
  const point = (await import("@/lib/modules/point")) as Any;
  const stamp = (await import("@/lib/modules/stamp")) as Any;
  const reward = (await import("@/lib/modules/reward")) as Any;
  const voucher = (await import("@/lib/modules/voucher")) as Any;
  const tiers = (await import("@/lib/modules/member/tiers")) as Any;
  const approval = (await import("@/lib/modules/approval/service")) as Any;
  const tools = (await import("@/lib/modules/member/api/tools" as string)) as Any;
  const oldPoint = (await import("@/lib/modules/point/service")) as Any;
  const oldReward = (await import("@/lib/modules/reward/service")) as Any;
  const profile = (await import("@/lib/modules/member/profile")) as Any;
  const subs = (await import("@/lib/modules/member/subscription")) as Any;
  const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry" as string)) as Any;

  let seq = 0;
  const run = async (f: () => Promise<Any>): Promise<Out> => { try { return { ok: true, status: 200, msg: "", val: await f() }; } catch (e) { const m = mapError(e); return { ok: false, status: m.status, msg: m.message_th }; } };
  const http = async (h: Handler, url: string, method: string, headers: Record<string, string>, params: Any, body?: unknown): Promise<Out> => {
    const r = await h(new Request(url, { method, headers: { ...headers, ...(method === "GET" ? {} : { "idempotency-key": `${TAG}-${++seq}`, "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve(params) });
    const b = (await r.json().catch(() => null)) as Any;
    return { ok: r.status === 200, status: r.status, msg: b?.error?.message_th ?? "", val: b?.data };
  };
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  /** ถังจำกัดอัตรา (แอป · เครื่องมือ) — ชุดนี้ยิงถี่กว่าคนจริง */
  const cool = async () => { for (const k of [...KEY_IDS, ...USERS, ...TENANTS]) await P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }).catch(() => null); };

  // ═══ ร้าน: สาขา ก ข ค · ระบบสมาชิกหลัก + ระบบสมาชิกที่สอง ═══
  const T = (await P.tenant.create({ data: { name: `QC M16 ${rand}`, slug: `${TAG}-a` } })).id as string;
  TENANTS.push(T);
  const mkUnit = async (s: string) => (await P.businessUnit.create({ data: { tenantId: T, type: "SHOP", name: `สาขา ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
  const [UA, UB, UC] = [await mkUnit("ก"), await mkUnit("ข"), await mkUnit("ค")];
  const sys: Record<string, string> = {};
  for (const type of ["MEMBER", "POINT", "REWARD"]) {
    sys[type] = (await createSystem(T, type, `${type} ${rand}`)).id;
    for (const u of [UA, UB, UC]) await linkUnit(T, sys[type], u);
  }
  for (const type of ["POS", "COUPON"]) {
    sys[type] = (await createSystem(T, type, `${type} ${rand}`)).id;
    for (const u of [UA, UB, UC]) await linkUnit(T, sys[type], u);
  }
  const SYS = sys.MEMBER!;
  const SYS2 = (await createSystem(T, "MEMBER", `สมาชิกสอง ${rand}`)).id as string;
  await P.pointSettings.create({ data: { tenantId: T, satangPerPoint: 2500, adjustApprovalOver: 500 } });
  type Who = { userId: string; role: string; unitAccess: string[]; permissions: Any; tok: string };
  const person = async (s: string, role: string, keys: string[], unitAccess: string[]): Promise<Who> => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    const permissions = Object.fromEntries(keys.map((k) => [k, true]));
    await P.membership.create({ data: { userId: u.id, tenantId: T, role, permissions, unitAccess, acceptedAt: new Date() } });
    return { userId: u.id, role, unitAccess, permissions, tok: (await issueMobileToken(u.id, { userAgent: TAG })).token };
  };
  const owner = await person("owner", "OWNER", [], []);
  const mgrA = await person("mgr-a", "MANAGER", [], [UA]);
  const mgrAll = await person("mgr-all", "MANAGER", [], ["*"]);
  const mgrB = await person("mgr-b", "MANAGER", [], [UB]);
  const mgrAC = await person("mgr-ac", "MANAGER", [], [UA, UC]);
  const bossA = await person("boss-a", "MANAGER", ["member.giftcard.manage", "member.privacy.manage", "member.customer.delete"], [UA]);
  const stamperA = await person("stamper-a", "STAFF", ["member.loyalty.stamp"], [UA]);
  const actorOf = (w: Who) => toMemberActor(w.userId, w);
  const ctxOf = (w: Who, systemId = SYS) => ({ tenantId: T, systemId, actorUserId: w.userId });
  const pctx = (w: Who) => ({ tenantId: T, systemId: sys.POINT, memberSystemId: SYS, actorUserId: w.userId });
  const rctx = (w: Who) => ({ tenantId: T, systemId: sys.REWARD, memberSystemId: SYS, pointSystemId: sys.POINT, actorUserId: w.userId });
  const k = await ak.createApiKey({ tenantId: T }, "QC M16", { scopes: expandBundles(["member-admin"]), systemId: SYS, createdById: owner.userId });
  KEY_IDS.push(k.id);
  const app = (w: Who, method: string, path: string, body?: unknown) => http(gw[method]!, `http://x/api/mobile/v1/member${path}`, method, { authorization: `Bearer ${w.tok}`, "x-tenant-id": T, "x-shark-system": SYS }, { module: "member", path: segs(path) }, body);
  const api = (method: string, path: string, body?: unknown) => http(rest[method]!, `http://x/api/v1/member${path}`, method, { authorization: `Bearer ${k.rawKey}`, "x-shark-system": SYS }, { path: segs(path) }, body);
  const must = (r: Out, what: string): Any => { if (!r.ok) throw new Error(`fixture ${what}: ${r.status} ${r.msg}`); return r.val; };
  const setAll = async (on: boolean) => { await setSeesAllBranches(ctxOf(owner), actorOf(owner), on); };
  /** ข้อเสนอ AI: เจ้าของให้ AI เสนอ แล้วคน `w` เป็นคนกดยืนยัน */
  /** `swap` = เปลี่ยนรหัสเป้าหมายในข้อเสนอที่บันทึกไว้ (รหัสที่ไม่มีจริง เสนอไม่ได้ตั้งแต่ต้น) */
  /** `by` = คนที่เสนอ (ปริยาย = เจ้าของ) */
  const aiConfirm = async (w: Who, tool: string, args: Any, swap?: [string, string], by: Who = { ...owner, unitAccess: ["*"] }): Promise<Out> => {
    const o = await tools.runMemberTool({ tenantId: T, systemId: SYS, userId: by.userId, role: by.role, unitAccess: by.unitAccess, permissions: by.permissions }, tool, args);
    if (o.mode !== "propose") throw new Error(`fixture เสนอ ${tool}: ${cut(o, 300)}`);
    return run(() => tools.dispatchMemberKind({ tenantId: T, systemId: SYS, userId: w.userId, role: w.role, unitAccess: w.unitAccess, permissions: w.permissions, proposalId: `${TAG}-p${++seq}` }, o.kind, swap ? JSON.parse(JSON.stringify(o.payload).replaceAll(swap[0], swap[1])) : o.payload));
  };

  let tel = 0;
  const mkMember = async (name: string, homeUnitId: string | null) => {
    const id = must(await api("POST", "/members", { firstName: `${name}${rand}`, phone: `08${String(10_000_000 + ((parseInt(rand, 16) + ++tel * 7919) % 89_999_999))}`, source: "WALK_IN", ...(homeUnitId ? { homeUnitId } : {}) }), `member ${name}`).customerId as string;
    must(await api("POST", `/members/${id}/points/credit`, { points: 400, reason: "ตั้งต้นข้อสอบ" }), "credit");
    return id;
  };
  const mA = await mkMember("ใกล้", UA);
  const mB = await mkMember("ไกล", UB);
  const mVisit = await mkMember("แวะ", UB);
  await P.memberActivity.create({ data: { tenantId: T, customerId: mVisit, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } });
  const mNone = await mkMember("ไร้สังกัด", null);
  const card = must(await api("POST", "/stamps/cards", { name: `บัตร ${rand}`, slots: 30, ruleKind: "MANUAL", rewardKind: "POINTS", rewardConfig: { points: 5 }, ruleConfig: { perDayMax: 30 } }), "card").id as string;
  const rw = must(await api("POST", "/rewards", { name: `แก้ว ${rand}`, kind: "ITEM", pointsCost: 1 }), "reward").id as string;
  const tierRow = async (key: string) => (await P.memberTierDef.create({ data: { tenantId: T, systemId: SYS, key: `${key}${rand}`, name: `${key} ${rand}`, color: "BLUE", sortOrder: 90 + ++seq } })).id as string;
  const tier1 = await tierRow("tone");

  const newEvent = async (m: string, unitId?: string) => must(await api("POST", `/members/${m}/stamps`, { cardId: card, ...(unitId ? { unitId } : {}) }), "stamp").eventId as string;
  /** ใบแลก: `unitId` = สาขาที่แลก · ไม่บอก = ว่าง (แบบแลกทางไลน์/ใบเก่า) */
  const newRed = async (m: string, unitId?: string) => (await reward.redeemV2(rctx(owner), actorOf(owner), { rewardId: rw, customerId: m, ...(unitId ? { unitId } : {}), idempotencyKey: `${TAG}-r${++seq}` })).redemptionId as string;
  const newVou = async (m: string) => must(await api("POST", "/vouchers", { customerIds: [m], origin: "API", adhoc: { kind: "FIXED", value: 5_000, validDays: 30 } }), "voucher") && ((await P.voucher.findFirst({ where: { customerId: m }, orderBy: { createdAt: "desc" } })).id as string);
  const redOf = (id: string) => P.rewardRedemption.findUnique({ where: { id } });

  /** มูลค่าทั้งร้าน + คำขออนุมัติ — ปฏิเสธแล้วต้องเท่าเดิมทุกตัว */
  const snap = async () => {
    const w = { tenantId: T };
    return JSON.stringify(await Promise.all([
      P.pointLedger.aggregate({ where: w, _sum: { delta: true }, _count: { _all: true } }), P.stampEvent.count({ where: w }), P.stampCardProgress.aggregate({ where: w, _sum: { stamps: true } }),
      P.rewardRedemption.groupBy({ by: ["status"], where: w, _count: { _all: true }, orderBy: { status: "asc" } }), P.voucher.groupBy({ by: ["status"], where: w, _count: { _all: true }, orderBy: { status: "asc" } }),
      P.customer.findMany({ where: w, select: { id: true, tierDefId: true, homeUnitId: true, status: true, ownerUserId: true, name: true }, orderBy: { id: "asc" } }), P.coupon.count({ where: w }), P.memberChannelIdentity.findMany({ where: w, select: { id: true, customerId: true, externalId: true, verified: true }, orderBy: { id: "asc" } }), P.memberPrivacyRequest.count({ where: w }),
      P.giftCard.findMany({ where: w, select: { id: true, status: true, ownerCustomerId: true }, orderBy: { id: "asc" } }), P.memberSubscription.groupBy({ by: ["status"], where: w, _count: { _all: true }, orderBy: { status: "asc" } }), P.memberTierHistory.count({ where: w }), P.approvalRequest.count({ where: w }), P.pointAdjustRequest.count({ where: w }),
    ]));
  };
  const GHOST = `c${rand}ghost`;

  // ═══ X ข้ามระบบสมาชิกในร้านเดียวกัน ═══
  begin("X", "ระบบสมาชิกอื่นในร้านเดียวกัน");
  {
    const c2 = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS2, name: `ระบบสอง${rand}`, memberCode: `Z${rand}`, status: "ACTIVE", homeUnitId: UA } });
    const card2 = await P.stampCard.create({ data: { tenantId: T, systemId: SYS2, name: "ระบบสอง", slots: 10, ruleKind: "MANUAL", ruleConfig: {}, rewardKind: "POINTS", rewardConfig: {} } });
    const prog2 = await P.stampCardProgress.create({ data: { tenantId: T, cardId: card2.id, customerId: c2.id, stamps: 3 } });
    const ev2 = (await P.stampEvent.create({ data: { tenantId: T, progressId: prog2.id, type: "ADD", count: 1, refType: "MANUAL", unitId: UA, idempotencyKey: `${TAG}-e2` } })).id as string;
    const vou = await newVou(mA);
    const tpl = await P.voucher.findUnique({ where: { id: vou } });
    const { id: _i, code: _c, createdAt: _d, updatedAt: _u, idempotencyKey: _k, ...copy } = tpl;
    const v2 = (await P.voucher.create({ data: { ...copy, originRef: copy.originRef ?? undefined, usedRef: undefined, systemId: SYS2, customerId: c2.id, code: `Q${rand}`.toUpperCase(), ...("idempotencyKey" in tpl ? { idempotencyKey: `${TAG}-v2` } : {}) } })).id as string;
    const s0 = await snap();
    const st = [await run(() => stamp.voidStampEvent(ctxOf(mgrAll), actorOf(mgrAll), { eventId: ev2 })), await run(() => stamp.voidStampEvent(ctxOf(owner), actorOf(owner), { eventId: ev2 })), await run(() => stamp.voidStampEvent(ctxOf(owner), actorOf(owner), { eventId: GHOST })), await api("POST", `/stamps/events/${ev2}/void`, {})];
    chk("X.1", "ผู้มีสิทธิ์จัดการของระบบสมาชิกหลัก ยกเลิกตราของระบบสมาชิกที่สอง → ไม่พบ · ตราไม่เปลี่ยน", st.every((r) => r.status === 404 && r.msg === st[2]!.msg) && (await snap()) === s0, [st, (await snap()) === s0]);
    const vs = [await run(() => voucher.cancel(ctxOf(mgrAll), actorOf(mgrAll), { voucherId: v2, reason: "ทดสอบ" })), await run(() => voucher.cancel(ctxOf(owner), actorOf(owner), { voucherId: v2, reason: "ทดสอบ" })), await run(() => voucher.cancel(ctxOf(owner), actorOf(owner), { voucherId: GHOST, reason: "ทดสอบ" })), await api("POST", `/vouchers/${v2}/cancel`, { reason: "ทดสอบ" })];
    chk("X.2", "ยกเลิก voucher ของระบบสมาชิกที่สอง → ไม่พบ · ใบยังใช้ได้", vs.every((r) => r.status === 404 && r.msg === vs[2]!.msg) && (await P.voucher.findUnique({ where: { id: v2 } })).status === "ACTIVE", vs);
    const adj = [await run(() => point.adjustWithApproval(pctx(owner), actorOf(owner), { customerId: c2.id, delta: 5, reason: "x" })), await run(() => tiers.setManualTier(ctxOf(owner), actorOf(owner), c2.id, { tierDefId: tier1, reason: "x" }))];
    chk("X.3", "ปรับแต้ม/ตั้งระดับให้สมาชิกของระบบสมาชิกที่สอง → ไม่พบ", adj.every((r) => r.status === 404) && (await P.pointLedger.count({ where: { customerId: c2.id } })) === 0, adj);
    const own = await run(() => stamp.voidStampEvent(ctxOf(owner, SYS2), actorOf(owner), { eventId: ev2 }));
    chk("X.4", "จากระบบสมาชิกที่สองเอง ยกเลิกได้ปกติ", own.ok, own);
  }

  // ═══ W หกงาน ═══
  begin("W", "หกงาน × สามทาง × สวิตช์");
  type Work = { id: string; name: string; make: (m: string) => Promise<string>; svc: (w: Who, id: string) => Promise<Any>; http?: (id: string) => [string, Any]; tool: [string, (id: string) => Any]; inApp?: boolean };
  const WORKS: Work[] = [
    { id: "point", name: "ปรับแต้ม", make: async (m) => m, svc: (w, id) => point.adjustWithApproval(pctx(w), actorOf(w), { customerId: id, delta: 5, reason: "ทดสอบ" }), http: (id) => [`/members/${id}/points/adjust`, { delta: 5, reason: "ทดสอบระบบ", confirm: true }], tool: ["member_points_credit", (id) => ({ customerId: id, points: 5, reason: "ทดสอบ" })] },
    { id: "stamp", name: "ยกเลิกตรา", make: (m) => newEvent(m), svc: (w, id) => stamp.voidStampEvent(ctxOf(w), actorOf(w), { eventId: id }), http: (id) => [`/stamps/events/${id}/void`, {}], tool: ["member_stamp_void", (id) => ({ eventId: id })], inApp: true },
    { id: "fulfil", name: "ส่งมอบของรางวัล", make: (m) => newRed(m), svc: (w, id) => reward.fulfilV2(rctx(w), actorOf(w), { redemptionId: id, unitId: w.unitAccess.find((u) => u !== "*") ?? UA }), http: (id) => [`/rewards/redemptions/${id}/fulfil`, {}], tool: ["member_reward_fulfil", (id) => ({ redemptionId: id })], inApp: true },
    { id: "cancel", name: "ยกเลิกการแลก", make: (m) => newRed(m), svc: (w, id) => reward.cancelV2(rctx(w), actorOf(w), { redemptionId: id, reason: "ทดสอบ" }), http: (id) => [`/rewards/redemptions/${id}/cancel`, { reason: "ทดสอบ" }], tool: ["member_reward_cancel", (id) => ({ redemptionId: id, reason: "ทดสอบ" })], inApp: true },
    { id: "voucher", name: "ยกเลิก voucher", make: (m) => newVou(m), svc: (w, id) => voucher.cancel(ctxOf(w), actorOf(w), { voucherId: id, reason: "ทดสอบ" }), http: (id) => [`/vouchers/${id}/cancel`, { reason: "ทดสอบ" }], tool: ["member_voucher_cancel", (id) => ({ voucherId: id, reason: "ทดสอบ" })] },
    { id: "tier", name: "ตั้งระดับ", make: async (m) => (await P.customer.update({ where: { id: m }, data: { tierDefId: null } }), m), svc: (w, id) => tiers.setManualTier(ctxOf(w), actorOf(w), id, { tierDefId: tier1, reason: "ทดสอบระบบ" }), http: (id) => [`/members/${id}/tier`, { tierDefId: tier1, reason: "ทดสอบระบบ", confirm: true }], tool: ["member_tier_set_manual", (id) => ({ customerId: id, tierDefId: tier1, reason: "ทดสอบระบบ" })] },
  ];
  await P.approvalPolicy.deleteMany({ where: { tenantId: T } });
  for (const w of WORKS) for (const on of [false, true]) {
    await cool();
    await setAll(on);
    const bad: unknown[] = [];
    const [far, visit] = [await w.make(mB), await w.make(mVisit)];
    const ghost: Record<string, Out> = { บริการ: await run(() => w.svc(mgrA, GHOST)), ...(w.inApp ? { แอป: await app(mgrA, "POST", ...w.http!(GHOST)) } : {}), "ข้อเสนอ AI": await aiConfirm(mgrA, w.tool[0], w.tool[1](far), [far, GHOST]) };
    // มีสายอนุมัติเปิดอยู่ระหว่างปฏิเสธ: ถ้าด่านอยู่ผิดที่ จะเกิดคำขอค้าง
    const pol = [await approval.createPolicy({ tenantId: T }, { name: "แต้ม", entityType: "member.point.adjust", steps: [{ order: 1, approverRole: "OWNER" }] }), await approval.createPolicy({ tenantId: T }, { name: "ระดับ", entityType: "member.tier.manual", steps: [{ order: 1, approverRole: "OWNER" }] })];
    const s0 = await snap();
    for (const id of [far, visit]) {
      const got: Record<string, Out> = { บริการ: await run(() => w.svc(mgrA, id)), ...(w.inApp ? { แอป: await app(mgrA, "POST", ...w.http!(id)) } : {}), "ข้อเสนอ AI": await aiConfirm(mgrA, w.tool[0], w.tool[1](id)) };
      if (w.id === "point") got["เกินเพดาน"] = await run(() => point.adjustWithApproval(pctx(mgrA), actorOf(mgrA), { customerId: id, delta: 900, reason: "ทดสอบ" }));
      for (const [way, r] of Object.entries(got)) { const g = ghost[way] ?? ghost["บริการ"]!; if (r.ok || r.msg !== g.msg || (way !== "ข้อเสนอ AI" && r.status !== 404) || !r.msg.startsWith("ไม่พบ")) bad.push([way, id === far ? "ไกล" : "เคยซื้อ", r, g.msg]); }
    }
    if ((await snap()) !== s0) bad.push("มูลค่า/คำขออนุมัติขยับ");
    for (const p of pol) await approval.setPolicyActive({ tenantId: T }, p.id, false);
    chk(`W.${w.id}.${on ? "เปิด" : "ปิด"}.1`, `${w.name} · สวิตช์${on ? "เปิด" : "ปิด"}: ผู้จัดการสาขา ก กับของสาขา ข (และคนที่แค่เคยซื้อที่ ก) → "ไม่พบ" ข้อความเท่าของที่ไม่มีจริง ทุกทาง · ไม่มีมูลค่าขยับ ไม่มีคำขออนุมัติค้าง`, bad.length === 0, bad);
    const oks: [string, Out][] = [];
    oks.push(["สาขา ก บริการ", await run(async () => w.svc(mgrA, await w.make(mA)))]);
    if (w.inApp) oks.push(["สาขา ก แอป", await app(mgrA, "POST", ...w.http!(await w.make(mA)))]);
    oks.push(["สาขา ก ข้อเสนอ AI", await aiConfirm(mgrA, w.tool[0], w.tool[1](await w.make(mA)))]);
    oks.push(["ผู้จัดการ ข บริการ", await run(() => w.svc(mgrB, far))]);
    oks.push(["เจ้าของ บริการ", await run(async () => w.svc(owner, await w.make(mB)))]);
    oks.push(["ผู้จัดการทุกสาขา", await run(async () => w.svc(mgrAll, await w.make(mB)))]);
    oks.push(["เจ้าของ ข้อเสนอ AI", await aiConfirm(owner, w.tool[0], w.tool[1](await w.make(mB)))]);
    oks.push(["คีย์ API", await api("POST", ...w.http!(await w.make(mB)))]);
    chk(`W.${w.id}.${on ? "เปิด" : "ปิด"}.2`, `${w.name} · สวิตช์${on ? "เปิด" : "ปิด"}: ของสาขาตัวเองได้ · เจ้าของ/ผู้จัดการทุกสาขา/คีย์ API ได้ทุกสาขา`, oks.every(([, r]) => r.ok), oks.filter(([, r]) => !r.ok));
  }

  // ═══ R สาขาที่แลก ═══
  begin("R", "สาขาที่แลก");
  {
    await cool();
    await setAll(true);
    const viaApp = async (m: string) => must(await app(mgrA, "POST", `/members/${m}/rewards/redeem`, { rewardId: rw }), "แลกในแอป").redemptionId as string;
    const [r1, r2] = [await viaApp(mB), await viaApp(mB)];
    const rec = (await redOf(r1)).redeemedUnitId;
    const [f, c] = [await app(mgrA, "POST", `/rewards/redemptions/${r1}/fulfil`, {}), await app(mgrA, "POST", `/rewards/redemptions/${r2}/cancel`, { reason: "ทดสอบ" })];
    chk("R.1", "แลกที่สาขา ก ให้ลูกค้าสังกัด ข แล้วส่งมอบ/ยกเลิกโดยคนสาขา ก → ได้ · บันทึกสาขาที่แลก", rec === UA && f.ok && c.ok && c.val?.refundedPoints === 1, [rec, f, c]);
    const [n1, atB] = [await newRed(mB), await newRed(mA, UB)];
    const ghost = await app(mgrA, "POST", `/rewards/redemptions/${GHOST}/fulfil`, {});
    const no = [await app(mgrA, "POST", `/rewards/redemptions/${n1}/fulfil`, {}), await app(mgrA, "POST", `/rewards/redemptions/${atB}/fulfil`, {})];
    chk("R.2", "ใบที่ไม่รู้สาขาที่แลก (ไลน์/ใบเก่า) ของลูกค้าสังกัด ข · ใบที่แลกที่สาขา ข → คนสาขา ก ไม่พบ", (await redOf(n1)).redeemedUnitId === null && no.every((r) => r.status === 404 && r.msg === ghost.msg), [no, ghost]);
    const list = (await app(mgrA, "GET", "/rewards/redemptions?status=PENDING&take=200")).val?.items as Any[];
    const mine = await newRed(mA);
    const list2 = (await app(mgrA, "GET", "/rewards/redemptions?status=PENDING&take=200")).val?.items as Any[];
    const press = [] as Any[];
    for (const x of list2) press.push(await app(mgrA, "POST", `/rewards/redemptions/${x.id}/fulfil`, {}));
    chk("R.3", "รายการรอรับของในแอป (สวิตช์เปิด): ไม่มีใบที่กดส่งมอบไม่ได้ · ทุกใบที่เห็นกดส่งมอบได้จริง", !list.some((x) => [n1, atB].includes(x.id)) && list2.some((x) => x.id === mine) && press.every((r) => r.ok), [list.length, list2.length, press.filter((r) => !r.ok)]);
    const cashier = { userId: mgrA.userId, role: "STAFF", unitAccess: [], permissions: { "member.customer.read": true, "member.customer.create": true, "member.loyalty.fulfil": true } }; // = pos/register-member.ts delegatedActor
    const pos = [await run(() => reward.fulfilV2(rctx(mgrA), cashier, { redemptionId: n1, unitId: UA })), await run(() => reward.fulfilV2(rctx(mgrA), cashier, { redemptionId: atB, unitId: UA }))];
    chk("R.4", "หน้าขายส่งมอบได้ทุกกรณี (ใบของสาขาอื่น · ใบไม่รู้สาขา)", pos.every((r) => r.ok), pos);
    const far = await newRed(mA);
    const wrong = [await run(() => reward.fulfilV2(rctx(mgrA), actorOf(mgrA), { redemptionId: far, unitId: UB })), await app(mgrA, "POST", `/rewards/redemptions/${far}/fulfil`, { unitId: UB }), await aiConfirm(mgrA, "member_reward_fulfil", { redemptionId: far, unitId: UB })];
    const still = (await redOf(far)).status;
    const good = await aiConfirm(mgrA, "member_reward_fulfil", { redemptionId: far });
    chk("R.5", "ส่งมอบโดยอ้างสาขาที่ไม่ได้ดูแล → 404 ทุกทาง (ข้อเสนอ AI = ข้อความเดียวกัน) · ข้อเสนอ AI ที่ไม่บอกสาขา บันทึกสาขาเดียวที่คนยืนยันดูแล", wrong.every((r) => !r.ok && r.msg.startsWith("ไม่พบสาขานี้")) && wrong[0]!.status === 404 && wrong[1]!.status === 404 && still === "PENDING" && good.ok && (await redOf(far)).fulfilledUnitId === UA, [wrong, still, good]);
  }

  // ═══ S ย้อนตราตัวเอง ═══
  begin("S", "ย้อนตราตัวเอง");
  {
    await cool();
    await setAll(true);
    const add = async (w: Who, m: string) => must(await app(w, "POST", `/members/${m}/stamps`, { cardId: card }), "ประทับในแอป").eventId as string;
    const [e1, e2] = [await add(stamperA, mB), await newEvent(mB)];
    await P.stampEvent.update({ where: { id: e1 }, data: { unitId: null } }); // ไม่รู้สาขา ⇒ ตกไปทางสาขาสังกัด (ข)
    await setAll(false);
    const [mine, hers] = [await app(stamperA, "POST", `/stamps/events/${e1}/void`, {}), await app(stamperA, "POST", `/stamps/events/${e2}/void`, {})];
    chk("S.1", "คนประทับสาขา ก ย้อนตราที่ตัวเองเพิ่งกดให้ลูกค้าสังกัด ข ได้ (แม้ปิดสวิตช์แล้ว) · ตราของคนอื่นไม่ได้", mine.ok && mine.val?.voided === 1 && !hers.ok, [mine, hers]);
    await setAll(true);
    const e3 = await add(mgrA, mB);
    await P.stampEvent.update({ where: { id: e3 }, data: { unitId: null, createdAt: new Date(Date.now() - 121_000) } });
    const e4 = await newEvent(mB, UA);
    const [late, atA] = [await app(mgrA, "POST", `/stamps/events/${e3}/void`, {}), await app(mgrA, "POST", `/stamps/events/${e4}/void`, {})];
    chk("S.2", "ผู้จัดการสาขา ก: ตราเก่าเกิน 2 นาทีของลูกค้าสังกัด ข ที่ไม่รู้สาขา → ไม่พบ · ตราที่ประทับที่สาขา ก → ได้", late.status === 404 && atA.ok, [late, atA]);
  }

  // ═══ A อนุมัติแล้วไม่ตรวจซ้ำ ═══
  begin("A", "หลังอนุมัติ");
  {
    await setAll(false);
    const pol = await approval.createPolicy({ tenantId: T }, { name: "แต้มสอง", entityType: "member.point.adjust", steps: [{ order: 1, approverRole: "OWNER" }] });
    const m = await mkMember("ขออนุมัติ", UA);
    const ask = await run(() => point.adjustWithApproval(pctx(mgrA), actorOf(mgrA), { customerId: m, delta: 900, reason: "ทดสอบ" }));
    await P.customer.update({ where: { id: m }, data: { homeUnitId: UB } });
    await approval.decide({ userId: owner.userId, role: "OWNER", unitAccess: [], permissions: {} }, { tenantId: T }, ask.val?.approvalRequestId ?? "-", { decision: "APPROVED" });
    await point.applyPointAdjustApproved({ approvalRequestId: ask.val?.approvalRequestId ?? "-", tenantId: T, approved: true });
    const got = await P.pointLedger.findFirst({ where: { customerId: m, delta: 900 } });
    await approval.setPolicyActive({ tenantId: T }, pol.id, false);
    chk("A.1", "ยื่นตอนลูกค้าอยู่สาขาตน แล้วลูกค้าย้ายสาขาก่อนอนุมัติ → อนุมัติแล้วแต้มเข้า (ไม่ตรวจสาขาซ้ำ)", ask.val?.pending === true && !!got, [ask, got]);
  }

  // ═══ L ทางเก่า ═══
  begin("L", "ทางเก่าที่ฐานจะย้ายผู้เรียกมา");
  {
    const a = actorOf(mgrA);
    const adj = (id: string, who: Any = a) => run(() => oldPoint.adjustPointsAs({ tenantId: T, systemId: sys.POINT, customerId: id, delta: 3, idempotencyKey: `${TAG}-l${++seq}` }, who));
    const old = (fn: string, id: string, who: Any = a) => run(async () => { const r = await oldReward[fn](T, sys.REWARD, id, who); if (!r.ok) throw new Error(r.reason); return r; });
    const [rB1, rB2, rA1, rA2] = [await newRed(mB), await newRed(mB), await newRed(mA), await newRed(mA)];
    const s0 = await snap();
    const no = [await adj(mB), await adj(mVisit), await adj(GHOST), await old("fulfillRedemptionAs", rB1), await old("fulfillRedemptionAs", GHOST), await old("cancelRedemptionAs", rB2), await old("cancelRedemptionAs", GHOST)];
    const quiet = (await snap()) === s0;
    const yes = [await adj(mA), await adj(mB, actorOf(owner)), await old("fulfillRedemptionAs", rA1), await old("cancelRedemptionAs", rA2), await old("cancelRedemptionAs", rB2, actorOf(owner))];
    chk("L.1", "ปรับแต้ม/ส่งมอบ/ยกเลิกการแลก ทางเก่า: นอกสาขา = ไม่พบเหมือนของที่ไม่มีจริง ไม่ขยับ · ในสาขา/เจ้าของได้", no.every((r) => !r.ok && r.msg.startsWith("ไม่พบ")) && no[0]!.msg === no[2]!.msg && no[3]!.msg === no[4]!.msg && no[5]!.msg === no[6]!.msg && quiet && yes.every((r) => r.ok), [no, quiet, yes]);
  }
  // ═══ Y ของมูลค่าที่เหลือ + แก้ไข/รวม/ลบ (รอบ 16ข) ═══
  begin("Y", "ส่วนที่เหลือของกฎ");
  const asUser = (w: Who) => ({ kind: "user", module: "member", tenantId: T, systemId: SYS, userId: w.userId, keyName: "ข้อเสนอ", scopes: [], membership: { role: w.role, unitAccess: w.unitAccess, permissions: w.permissions }, can: () => true });
  /** ลงมือแบบคนที่กดยืนยันข้อเสนอ — คำสั่งที่ยังไม่มีเครื่องมือ AI ก็ยิงได้ */
  const op = (id: string, w: Who, params: Any, input: Any) => run(() => (MEMBER_OPS as Any[]).find((o) => o.id === id).handler({ actor: asUser(w), params, input, idempotencyKey: `${TAG}-o${++seq}` }));
  let nSale = 0;
  const newSale = async (unitId: string, memberId?: string) => (await P.posSale.create({ data: { tenantId: T, unitId, systemId: sys.POS, ...(memberId ? { memberId } : {}), idempotencyKey: `${TAG}-sale-${++nSale}`, receiptNo: `M${rand}-${nSale}`, status: "PAID", subtotalSatang: 10_000, grandTotalSatang: 10_000 } })).id as string;
  const sha = (x: string) => createHash("sha256").update(x).digest("hex");
  let nCard = 0;
  /** บัตรของขวัญที่ขายจากสาขา `unitId` (ว่าง = ไม่มีบิล) */
  const newCard = async (unitId: string | null, ownerCustomerId: string, status = "ACTIVE") => {
    const number = `GC-${rand}${String(++nCard).padStart(3, "0")}`.toUpperCase();
    await P.giftCard.create({ data: { tenantId: T, systemId: SYS, number, pinHash: sha(`${number}:123456`), initialSatang: 5_000, balanceSatang: 5_000, ownerCustomerId, status, ...(unitId ? { saleId: await newSale(unitId) } : {}) } });
    return number;
  };
  const coupon = (await P.coupon.create({ data: { tenantId: T, systemId: sys.COUPON, code: `M${rand}`.toUpperCase(), name: "ลด", type: "FIXED", valueSatang: 100 } })).id as string;
  const plan = (await P.memberPlan.create({ data: { tenantId: T, systemId: SYS, name: "รายเดือน", priceSatang: 0, periodDays: 30 } })).id as string;
  const usedVou = async (m: string) => { const id = await newVou(m); await P.voucher.update({ where: { id }, data: { status: "USED", usedAt: new Date(), usedRef: { saleId: `${TAG}-x` } } }); return id; };
  const newSub = async (m: string) => (await P.memberSubscription.create({ data: { tenantId: T, systemId: SYS, customerId: m, planId: plan, status: "ACTIVE", startAt: new Date(), endAt: new Date(Date.now() + 9e8) } })).id as string;
  const same = async (m: string) => m;
  const near = await mkMember("คู่ใกล้", UA);
  type Rest = { id: string; name: string; who?: Who; make: (m: string) => Promise<string>; go: (w: Who, target: string) => Promise<Out> };
  const REST: Rest[] = [
    { id: "update", name: "แก้ข้อมูล", make: same, go: (w, m) => op("members.update", w, { id: m }, { ownerUserId: owner.userId }) },
    { id: "status", name: "ตั้งสถานะ", make: same, go: (w, m) => run(() => profile.setStatus(ctxOf(w), actorOf(w), m, "ACTIVE", "ทดสอบ")) },
    { id: "owner", name: "ตั้งผู้ดูแล", make: same, go: (w, m) => run(() => profile.setOwner(ctxOf(w), actorOf(w), m, null)) },
    { id: "link", name: "ผูกไลน์", make: same, go: (w, m) => op("members.identities.link", w, { id: m }, { channel: "LINE", externalId: `U${TAG}${++seq}` }) },
    { id: "issue", name: "ออก voucher", make: same, go: (w, m) => op("vouchers.issue", w, {}, { customerIds: [m], origin: "MANUAL", adhoc: { kind: "FIXED", value: 1_000, validDays: 7 } }) },
    { id: "coupon", name: "คูปองรายคน", make: same, go: (w, m) => op("coupons.issuePerMember", w, { id: coupon }, { customerIds: [m] }) },
    { id: "save", name: "เก็บคูปองเข้ากระเป๋า", make: same, go: (w, m) => op("coupons.saveToWallet", w, { id: m }, { couponId: coupon }) },
    { id: "release", name: "คืน voucher", make: usedVou, go: (w, v) => op("vouchers.release", w, { id: v }, {}) },
    { id: "sub", name: "สมัครแพ็กเกจ", make: async (m) => (await P.memberSubscription.deleteMany({ where: { tenantId: T, customerId: m } }), m), go: (w, m) => run(() => subs.subscribeAs(ctxOf(w), actorOf(w), { customerId: m, planId: plan })) },
    { id: "unsub", name: "ยกเลิกแพ็กเกจ", make: newSub, go: (w, id) => run(() => subs.cancelSubscriptionAs(ctxOf(w), actorOf(w), id)) },
    { id: "erase", name: "ลบข้อมูลถาวร", who: bossA, make: async (m) => (await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, name: `ลบ${rand}`, memberCode: `E${rand}${++seq}`, status: "ACTIVE", homeUnitId: m === mA ? UA : m === mNone ? null : UB, ...(m === mVisit ? { activities: { create: { tenantId: T, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } } } : {}) } })).id, go: (w, m) => op("privacy.erase", w, { id: m }, { reason: "ทดสอบระบบ" }) },
  ];
  await P.approvalPolicy.deleteMany({ where: { tenantId: T } });
  for (const x of REST) for (const on of [false, true]) {
    await cool();
    await setAll(on);
    const who = x.who ?? mgrA;
    const bad: unknown[] = [];
    const ghost = await x.go(who, GHOST);
    if (ghost.status !== 404) bad.push(["ไม่มีจริง", ghost]);
    const targets = [await x.make(mB), await x.make(mVisit), await x.make(mNone)];
    const s0 = await snap();
    for (const t of targets) { const r = await x.go(who, t); if (r.status !== 404 || r.msg !== ghost.msg) bad.push([["ไกล", "เคยซื้อ", "ไร้สังกัด"][targets.indexOf(t)], r]); }
    if ((await snap()) !== s0) bad.push("ข้อมูลขยับ");
    chk(`Y.${x.id}.${on ? "เปิด" : "ปิด"}.1`, `${x.name} · สวิตช์${on ? "เปิด" : "ปิด"}: ลูกค้าสาขา ข · ที่แค่เคยซื้อที่ ก · ที่ไม่มีสังกัด → 404 เท่าของที่ไม่มีจริง ไม่ขยับ`, bad.length === 0, bad);
    const oks: [string, Out][] = [["สาขา ก", await x.go(who, await x.make(mA))], ["เจ้าของ ข", await x.go(owner, targets[0]!)], ["เจ้าของ ไร้สังกัด", await x.go(owner, targets[2]!)], ["ผู้จัดการทุกสาขา", await x.go({ ...mgrAll, permissions: bossA.permissions }, await x.make(mVisit))]];
    chk(`Y.${x.id}.${on ? "เปิด" : "ปิด"}.2`, `${x.name} · สวิตช์${on ? "เปิด" : "ปิด"}: ของสาขาตัวเอง · เจ้าของ · ผู้จัดการทุกสาขา ได้`, oks.every(([, r]) => r.ok), oks.filter(([, r]) => !r.ok));
  }
  {
    await cool();
    const cards: [string, (w: Who, n: string) => Promise<Out>, string][] = [["ระงับ", (w, n) => op("giftcards.suspend", w, { number: n }, {}), "ACTIVE"], ["ปลดระงับ", (w, n) => op("giftcards.suspend", w, { number: n }, { suspended: false }), "SUSPENDED"], ["โอน", (w, n) => op("giftcards.transfer", w, { number: n }, { pin: "123456", toCustomerId: near }), "ACTIVE"]];
    for (const [name, go, st] of cards) {
      const [soldA, soldB, noSale] = [await newCard(UA, mB, st), await newCard(UB, mA, st), await newCard(null, mA, st)];
      const ghost = await go(bossA, "GC-00000000");
      const s0 = await snap();
      const no = [await go(bossA, soldB), await go(bossA, noSale)];
      const quiet = (await snap()) === s0;
      const yes = [await go(bossA, soldA), await go(owner, soldB), await go(owner, noSale)];
      chk(`Y.card.${name}`, `${name}บัตรของขวัญ: คนจำกัดสาขาทำได้เฉพาะบัตรที่ขายจากสาขาตน (ไม่ดูว่าเจ้าของบัตรสังกัดไหน) · บัตรสาขาอื่น/ไม่มีบิล = 404 เท่าเลขที่ไม่มีจริง · เจ้าของได้`, no.every((r) => r.status === 404 && r.msg === ghost.msg) && quiet && yes.every((r) => r.ok), [ghost, no, quiet, yes]);
    }
    const far = await mkMember("รวมไกล", UB);
    const merge = (w: Who, keepId: string, mergeId: string) => run(() => profile.mergeMembers(ctxOf(w), actorOf(w), { keepId, mergeId, confirm: "MERGE" }));
    const ghost = await merge(mgrA, near, GHOST);
    const s0 = await snap();
    const no = [await merge(mgrA, near, far), await merge(mgrA, far, near), await merge(mgrA, near, mVisit), await merge(mgrA, near, mNone)];
    const quiet = (await snap()) === s0;
    const yes = await merge(mgrA, near, await mkMember("รวมใกล้", UA));
    chk("Y.merge", "รวมสมาชิก: ทั้งสองฝั่งต้องสังกัดสาขาที่ดูแล — แต้ม/ตรา/voucher ไม่ข้ามสาขาผ่านการรวม · ในสาขาได้", no.every((r) => r.status === 404 && r.msg === ghost.msg) && quiet && yes.ok, [no, ghost, quiet, yes]);
    await setAll(false);
    const tag = [await app(mgrA, "PUT", `/members/${mVisit}/tags`, { add: ["ก"] }), await app(mgrA, "PUT", `/members/${mB}/tags`, { add: ["ก"] })];
    chk("Y.tags", "ติดแท็กในแอปคงเดิม: คนที่เคยซื้อที่สาขา ก ได้ · คนสาขา ข ไม่พบ", tag[0]!.ok && tag[1]!.status === 404, tag);
  }

  // ═══ Y (รอบ 16ค) ผูกช่องทาง · นำเข้าไฟล์ · ลบข้อมูลที่ลูกค้าขอไว้ก่อน ═══
  begin("Y2", "ผูกช่องทาง · นำเข้า · ลบข้อมูล");
  {
    await cool();
    await P.approvalPolicy.deleteMany({ where: { tenantId: T } });
    const { createRequire } = await import("node:module");
    const { resolve } = await import("node:path");
    const req = createRequire(import.meta.url);
    let me: Who = mgrA;
    const stub = (f: string, exports: Any) => { req.cache[f] = { id: f, filename: f, path: resolve(f, ".."), loaded: true, exports: { ...(req.cache[f]?.exports ?? {}), ...exports }, children: [], paths: [] } as never; };
    stub(resolve(import.meta.dirname, "../src/lib/core/context.ts"), { requireTenant: async () => ({ user: { id: me.userId }, active: { tenantId: T, tenant: { id: T }, role: me.role, unitAccess: me.unitAccess, permissions: me.permissions } }) });
    stub(req.resolve("next/cache"), { revalidatePath: () => {} });
    const chatA = (await import("@/lib/modules/member/chat-actions" as string)) as Any;
    const importA = (await import("@/lib/modules/member/import-actions" as string)) as Any;
    const { loginWithLine } = (await import("@/lib/modules/member/customer-session")) as Any;
    const privacy = (await import("@/lib/modules/member/privacy")) as Any;
    const { linkContact } = (await import("@/lib/modules/member")) as Any;
    const CHAT = (await createSystem(T, "CHAT", `แชท ${rand}`)).id as string;
    await P.chatSetting.upsert({ where: { systemId: CHAT }, create: { tenantId: T, systemId: CHAT, memberSystemId: SYS }, update: { memberSystemId: SYS } });
    // ร้านชั่วคราวยังไม่มีทะเบียนฟิลด์ (นำเข้าไฟล์และแก้อีเมลอ้างฟิลด์ระบบ) — ใส่เท่าที่ข้อนี้ใช้ ค่าเดียวกับ member-backfill-fields
    const sec = (await P.memberSection.create({ data: { tenantId: T, systemId: SYS, objectKey: "customer", key: "main", label: "ข้อมูลหลัก", isSystem: true } })).id as string;
    for (const [key, type, x] of [["phone", "TEXT", { unique: true }], ["email", "TEXT", { unique: true }], ["firstName", "TEXT", {}], ["homeUnitId", "LOOKUP", { options: { target: "UNIT" } }]] as [string, string, Any][]) await P.memberField.create({ data: { tenantId: T, systemId: SYS, objectKey: "customer", sectionId: sec, key, label: key, type, isSystem: true, systemKey: key, ...x } });
    const phoneOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { phone: true } })).phone as string;
    const newPhone = () => `08${String(10_000_000 + ((parseInt(rand, 16) + ++tel * 7919) % 89_999_999))}`;
    // บัญชีไลน์ของร้านชั่วคราว: ยิงเข้าเส้นรับข้อความตัวจริง (ลายเซ็นจริง) · ไม่ออกเน็ตไปถามโปรไฟล์ · ใช้สติกเกอร์เพื่อไม่ปลุกงานตอบนอกเวลา
    const secret = randomBytes(12).toString("hex");
    const CONN = (await P.chatChannelConnection.create({ data: { tenantId: T, systemId: CHAT, type: "LINE", displayName: `ไลน์ ${rand}`, externalAccountId: `${TAG}-line`, credentials: { channelAccessToken: `tok${rand}`, channelSecret: secret } } })).id as string;
    CONNS.push(CONN);
    ((await import("@/lib/modules/chat/adapter")) as Any).getAdapter("LINE").getProfile = async () => ({});
    const hookPost = ((await import("@/app/api/chat/webhook/[connectionId]/route" as string)) as Any).POST as Handler;
    const lineEvent = async (line: string, ev: Any) => {
      const raw = JSON.stringify({ events: [{ webhookEventId: `${TAG}-e${++seq}`, timestamp: Date.now(), source: { type: "user", userId: line }, ...ev }] });
      return (await hookPost(new Request("http://x", { method: "POST", body: raw, headers: { "x-line-signature": createHmac("sha256", secret).update(raw).digest("base64") } }), { params: Promise.resolve({ connectionId: CONN }) })).status;
    };
    const says = (line: string) => lineEvent(line, { type: "message", message: { id: `${TAG}-m${++seq}`, type: "sticker", packageId: "1", stickerId: "1" } });
    const heard = (contactId: string) => P.chatMessage.count({ where: { tenantId: T, direction: "IN", conversation: { contactId } } }) as Promise<number>;
    /** ห้องแชทใหม่ (บัญชีใหม่ทุกครั้ง) · `held` = บัญชีนี้ผูกกับใครอยู่แล้ว · ปริยาย = ไลน์ */
    const room = async (held?: string, phone?: string, channel = "LINE") => {
      const line = `U${TAG}${++seq}`;
      const c = (await P.chatContact.create({ data: { tenantId: T, systemId: CHAT, channel, ...(channel === "LINE" ? { channelConnectionId: CONN } : {}), externalUserId: line, displayName: `ห้อง ${rand}`, ...(phone ? { phone } : {}) } })).id as string;
      const v = (await P.chatConversation.create({ data: { tenantId: T, systemId: CHAT, channel, contactId: c, lastMessagePreview: "สวัสดี", lastMessageAt: new Date() } })).id as string;
      if (held) await P.memberChannelIdentity.create({ data: { tenantId: T, customerId: held, channel: "LINE", externalId: line, linkedBy: "MANUAL" } });
      return { line, c, v };
    };
    type Room = Awaited<ReturnType<typeof room>>;
    const act = (r: Any): Out => ({ ok: r.ok, status: r.ok ? 200 : 0, msg: r.reason ?? "", val: r.data });
    const pick = async (w: Who, r: Room, customerId: string) => { me = w; return act(await chatA.linkContactAction(r.v, { contactId: r.c, customerId, method: "MANUAL" })); };
    const auto = async (w: Who, r: Room) => { me = w; return act(await chatA.linkContactAction(r.v, { contactId: r.c, method: "AUTO" })); };
    const signup = async (w: Who, r: Room, phone: string) => { me = w; return act(await chatA.registerFromChatAction(r.v, { contactId: r.c, firstName: `แชท${rand}`, phone })); };
    /** เข้าสู่ระบบลูกค้าด้วยบัญชีไลน์นี้ → เป็นใคร (null = ไม่ได้ session) */
    const loginAs = async (line: string) => {
      const from = await P.customerSession.count({ where: { tenantId: T } });
      const r = await loginWithLine(`${TAG}-a`, { lineUserId: line });
      if (r.needsJoin) return null;
      if ((await P.customerSession.count({ where: { tenantId: T } })) !== from + 1) return "ไม่มีแถว session";
      return (await P.customerSession.findFirst({ where: { tenantId: T }, orderBy: { createdAt: "desc" } })).customerId as string;
    };
    const roomOf = async (r: Room) => (await P.chatContact.findUnique({ where: { id: r.c } })).customerId as string | null;

    const bad: unknown[] = [];
    for (const on of [false, true]) {
      await setAll(on);
      const g = await room();
      const ghost = await pick(mgrA, g, GHOST);
      for (const [n, m] of [["ไกล", mB], ["เคยซื้อ", mVisit], ["ไร้สังกัด", mNone]] as const) {
        const [a, b, held] = [await room(), await room(), await room(m)];
        const s0 = await snap();
        const got = [await pick(mgrA, a, m), await signup(mgrA, b, await phoneOf(m)), await pick(mgrA, held, mA), await signup(mgrA, held, newPhone())];
        const who = [await loginAs(a.line), await loginAs(b.line), await loginAs(held.line)];
        if (got.some((r) => r.ok) || got[0]!.msg !== ghost.msg || !got[2]!.msg.startsWith("ไม่พบ") || !got[3]!.msg.startsWith("ไม่พบ") || !got[1]!.msg.includes("ให้ผู้จัดการตรวจ") || (await snap()) !== s0 || JSON.stringify(who) !== JSON.stringify([null, null, m]) || (await roomOf(a)) || (await roomOf(b)) || (await roomOf(held))) bad.push([on, n, got, ghost, who]);
      }
    }
    chk("Y.chat.1", "แผงแชท (ผูกกับสมาชิก · สมัครใหม่จากแชทด้วยเบอร์ของเขา · แย่งไลน์ที่ผูกอยู่): คนจำกัดสาขากับลูกค้าสาขา ข/ที่แค่เคยซื้อ/ไม่มีสังกัด = ไม่ได้ ไม่ขยับ · ล็อกอินไลน์นั้นไม่ได้ session ของเขา", bad.length === 0, bad);
    await setAll(false);
    const [r1, r2, r3, r4, r5] = [await room(), await room(), await room(), await room(mB), await room()];
    const yes = [await pick(mgrA, r1, mA), await signup(mgrA, r2, newPhone()), await signup(mgrA, r3, await phoneOf(mA)), await pick(owner, r4, mNone), await signup(mgrAC, r5, newPhone())];
    const homes = [await P.customer.findUnique({ where: { id: yes[1]!.val?.customerId ?? GHOST } }), await P.customer.findUnique({ where: { id: yes[4]!.val?.customerId ?? GHOST } })];
    chk("Y.chat.2", "แผงแชท: ลูกค้าสาขาตน · คนใหม่ · คนเดิมสาขาตน · เจ้าของ = ได้ และล็อกอินไลน์ได้ · คนใหม่สังกัดสาขาเดียวที่ผู้กดดูแล (ดูแลสองสาขา = ว่าง)", yes.every((r) => r.ok) && (await loginAs(r1.line)) === mA && (await loginAs(r2.line)) === yes[1]!.val.customerId && (await loginAs(r3.line)) === mA && (await loginAs(r4.line)) === mNone && homes[0]?.homeUnitId === UA && homes[1]?.homeUnitId === null, [yes, homes.map((h) => h?.homeUnitId)]);
    const farPhone = await phoneOf(mB);
    const [a1, a2, a4] = [await room(undefined, farPhone), await room(undefined, farPhone, "WEBCHAT"), await room(undefined, farPhone)];
    const byHand = await auto(mgrA, a1);
    for (const x of [a2, a4]) await linkContact({ tenantId: T, systemId: SYS, actorUserId: null }, { contactId: x.c });
    chk("Y.chat.3", "จับคู่เองจากเบอร์ในห้อง: คนจำกัดสาขากดกับเบอร์ของคนสาขา ข = ไม่ผูก · งานอัตโนมัติ: แชทหน้าเว็บที่พนักงานไม่เคยผูก (เบอร์มาจากช่องทาง) = ผูกเหมือนเดิม · ไลน์ (ไม่เคยส่งเบอร์) = ไม่ผูกจากเบอร์", byHand.ok && byHand.val.customerId === null && (await loginAs(a1.line)) === null && (await roomOf(a2)) === mB && (await P.memberChannelIdentity.count({ where: { tenantId: T, channel: "WEBCHAT", externalId: a2.line, customerId: mB } })) === 1 && !(await roomOf(a4)) && (await loginAs(a4.line)) === null, [byHand, await roomOf(a2), await roomOf(a4)]);
    // ระบบแชทตัวจริง: ผูกด้วยเบอร์ของคนสาขา ข → ถอด → ลูกค้าส่งข้อความผ่านเส้นรับข้อความของไลน์ (เบอร์ยังค้างในห้อง)
    const chatSvc = (await import("@/lib/modules/chat/service")) as Any;
    const hand = (contactId: string, x: Any) => chatSvc.linkCustomer({ tenantId: T, systemId: CHAT, contactId, actorUserId: mgrA.userId, unitAccess: mgrA.unitAccess, ...x });
    /** ผูก → ถอด → ส่งสองข้อความ → [ขั้นตอนสำเร็จ, เบอร์ที่ค้าง, ลูกค้าของห้อง, จำนวนแถวผูก, ล็อกอินเป็นใคร] */
    const trick = async (contactId: string, line: string) => {
      const did = [(await hand(contactId, { phone: farPhone })).ok, (await hand(contactId, { customerId: null })).ok, (await says(line)) === 200, (await says(line)) === 200, (await heard(contactId)) === 2];
      const c = await P.chatContact.findUnique({ where: { id: contactId } });
      return [did.every(Boolean), c.phone === farPhone, c.customerId, await P.memberChannelIdentity.count({ where: { tenantId: T, externalId: line } }), await loginAs(line)];
    };
    const a3 = await room();
    const known = await trick(a3.c, a3.line);
    // ผู้ติดต่อที่ยังไม่มีห้อง: เกิดจากการกดปุ่มเมนูในไลน์
    const tapLine = `U${TAG}${++seq}`;
    const tapped = await lineEvent(tapLine, { type: "postback", postback: { data: "x=1" } });
    const tap = await P.chatContact.findFirst({ where: { tenantId: T, externalUserId: tapLine } });
    const noRoom = tap ? await P.chatConversation.count({ where: { tenantId: T, contactId: tap.id } }) : -1;
    const fresh = tap ? await trick(tap.id, tapLine) : null;
    chk("Y.chat.4", "ผูกห้องไลน์ด้วยเบอร์ของคนสาขา ข → ถอด → ลูกค้าส่งข้อความจริง (ทั้งห้องเดิม และผู้ติดต่อที่ยังไม่มีห้องเพราะแค่กดปุ่มเมนู): ไม่จับคู่จากเบอร์ที่ค้าง ไม่มีแถวผูก ล็อกอินไลน์ไม่ได้ session ของเขา", tapped === 200 && noRoom === 0 && [known, fresh].every((x) => JSON.stringify(x) === JSON.stringify([true, true, null, 0, null])), [known, tapped, noRoom, fresh]);
    const [m1, m2] = [await room(), await room()];
    me = mgrA; const mixed = act(await chatA.linkContactAction(m1.v, { contactId: m1.c, customerId: mB, method: "AUTO" }));
    me = mgrA; const mixedOwn = act(await chatA.linkContactAction(m2.v, { contactId: m2.c, customerId: mA, method: "AUTO" }));
    chk("Y.chat.5", "แผงแชทส่งแบบจับคู่เองพร้อมรหัสลูกค้าสาขา ข = ไม่ได้เท่าเลือกเอง · สาขาตนได้", !mixed.ok && mixed.msg.startsWith("ไม่พบ") && (await loginAs(m1.line)) === null && mixedOwn.ok && (await loginAs(m2.line)) === mA, [mixed, mixedOwn]);

    await cool();
    const line = () => `U${TAG}${++seq}`;
    const res = async (w: Who, phone: string, externalId: string) => op("members.resolve", w, {}, { channel: "LINE", externalId, phone });
    const [l1, l2, l3] = [line(), line(), line()];
    const s1 = await snap();
    const [rv, rb] = [await res(mgrA, await phoneOf(mVisit), l1), await res(mgrA, await phoneOf(mB), l2)];
    const still = (await snap()) === s1;
    const ra = await res(mgrA, await phoneOf(mA), l3);
    chk("Y.resolve", "members.resolve: คนที่แค่เคยซื้อ = บอกว่าเป็นใครแต่ไม่ผูก · คนสาขา ข = ไม่พบ · สาขาตน = ผูก · ล็อกอินไลน์ที่ไม่ได้ผูกไม่ได้ session", rv.val?.customerId === mVisit && !rv.val?.identityId && rb.ok && rb.val.customerId === null && still && (await loginAs(l1)) === null && (await loginAs(l2)) === null && ra.val?.customerId === mA && (await loginAs(l3)) === mA, [rv, rb, still, ra]);
    // ห้องที่ยังไม่บันทึกลูกค้า แต่ไลน์ของห้องผูกกับใครอยู่แล้ว
    const withRoom = async (w: Who, x: Room) => op("members.resolve", w, {}, { channel: "WHATSAPP", externalId: `wa-${TAG}-r${++seq}`, phone: await phoneOf(mA), contactId: x.c });
    const [q1, q2, q3] = [await room(mB), await room(mA), await room(mB)];
    const s3 = await snap();
    const w1 = await withRoom(mgrA, q1);
    const calm = (await snap()) === s3 && !(await roomOf(q1));
    const [w2, w3] = [await withRoom(mgrA, q2), await withRoom(owner, q3)];
    // ห้องกับไลน์ของห้องเป็นของคนละสาขา ทั้งสองทิศ
    const split: unknown[] = [];
    for (const [holder, line] of [[mA, mB], [mB, mA]] as const) {
      const x = await room(line);
      await P.chatContact.update({ where: { id: x.c }, data: { customerId: holder } });
      const s4 = await snap();
      const got = [await withRoom(mgrA, x), await pick(mgrA, x, near)];
      split.push([got[0]!.ok, !!got[0]!.val?.identityId, got[1]!.ok, (await snap()) === s4, (await roomOf(x)) === holder, (await loginAs(x.line)) === line]);
    }
    chk("Y.resolve.room", "members.resolve ที่แนบห้องแชท: ไลน์ของห้องเป็นของคนสาขา ข (ห้องยังว่าง) = ไม่ย้ายห้อง ไม่ผูก · ห้องกับไลน์คนละสาขา (ทั้งสองทิศ รวมกดผูกจากแผงแชท) = ไม่ขยับ · ห้องของสาขาตน/เจ้าของ = ได้", split.every((x) => JSON.stringify(x) === JSON.stringify([true, false, false, true, true, true])) && w1.ok && !w1.val.identityId && calm && !!w2.val?.identityId && (await roomOf(q2)) === mA && !!w3.val?.identityId && (await roomOf(q3)) === mA, [split, w1, calm, w2, w3]);

    const mail = `far_${rand}@qc.invalid`;
    await P.customer.update({ where: { id: mB }, data: { email: mail } });
    const twin = (await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, name: `แฝด${rand}`, memberCode: `T${rand}`, status: "ACTIVE", homeUnitId: UA, email: mail.toUpperCase() } })).id as string;
    const solo = (await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, name: `เดี่ยว${rand}`, memberCode: `S${rand}`, status: "ACTIVE", homeUnitId: UA, email: `Solo_${rand}@QC.invalid` } })).id as string;
    const [l4, l5] = [line(), line()];
    const s2 = await snap();
    const clash = await op("members.identities.link", mgrA, { id: twin }, { channel: "LINE", externalId: l4 });
    const clean = (await snap()) === s2 && (await P.memberChannelIdentity.count({ where: { tenantId: T, externalId: l4 } })) === 0;
    const mine = await op("members.identities.link", mgrA, { id: solo }, { channel: "LINE", externalId: l5 });
    const setMail = (m: string, email: string) => op("members.update", mgrA, { id: m }, { fields: { email } });
    const mails = [await setMail(mA, `Far_${rand}@QC.invalid`), await setMail(mA, `farX${rand}@qc.invalid`), await setMail(twin, `FAR_${rand}@qc.invalid`)];
    chk("Y.identities", "ผูกไลน์ให้สมาชิกที่อีเมลตรงกับคนอื่นแบบต่างตัวพิมพ์ = ปฏิเสธโดยไม่มีแถวค้าง ล็อกอินไม่ได้ · อีเมลตัวพิมพ์ใหญ่ที่ไม่ซ้ำใครผูกลงตัวเอง · ตั้งอีเมลซ้ำแบบต่างตัวพิมพ์ไม่ได้ (อักษร _ ไม่ใช่ตัวแทน) · ของเดิมที่ซ้ำอยู่แล้วยังแก้ได้", clash.status === 409 && clean && (await loginAs(l4)) === null && mine.val?.customerId === solo && (await loginAs(l5)) === solo && !mails[0]!.ok && mails[1]!.ok && mails[2]!.ok, [clash, clean, mine, mails]);

    const { updateCustomer } = (await import("@/lib/modules/member/service")) as Any;
    const twinMail = (await P.customer.findUnique({ where: { id: twin } })).email as string;
    const form = await run(() => updateCustomer({ tenantId: T }, actorOf(mgrA), twin, { name: `แฝดแก้${rand}`, email: twinMail }));
    const kept2 = await P.customer.findUnique({ where: { id: twin } });
    const taken = await run(() => updateCustomer({ tenantId: T }, actorOf(mgrA), solo, { email: mail.toUpperCase() }));
    chk("Y.mail", "หน้าแก้ข้อมูลแบบเดิม: บันทึกทั้งฟอร์มของคนที่อีเมลต่างจากคนสาขา ข แค่ตัวพิมพ์ = คงอีเมลเดิม ค้นด้วยอีเมลแล้วยังได้คนเดิม · เปลี่ยนไปซ้ำคนอื่นไม่ได้ และบอกว่าอีเมลซ้ำ", form.ok && kept2.name === `แฝดแก้${rand}` && kept2.email === twinMail && twinMail !== mail && (await profile.memberIdByContact(ctxOf(owner), { email: mail })) === mB && !taken.ok && taken.msg.includes("อีเมลนี้มีสมาชิกอื่น") && (await P.customer.findUnique({ where: { id: solo } })).email === `Solo_${rand}@QC.invalid`, [form, kept2.email, taken]);
    const pairs = () => P.partyMergeCandidate.count({ where: { tenantId: T } });
    const l6 = line();
    await P.memberChannelIdentity.create({ data: { tenantId: T, customerId: mB, channel: "LINE", externalId: l6, linkedBy: "MANUAL" } });
    const n0 = await pairs();
    const [noOne, his] = [await op("members.identities.link", mgrA, { id: GHOST }, { channel: "LINE", externalId: l6 }), await op("members.identities.link", mgrA, { id: mA }, { channel: "LINE", externalId: l6 })];
    const n1 = await pairs();
    const byOwner = await op("members.identities.link", owner, { id: mA }, { channel: "LINE", externalId: l6 });
    const mergedOne = (await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, name: `ถูกรวม${rand}`, memberCode: `G${rand}`, status: "MERGED", homeUnitId: UA, email: `gone_${rand}@qc.invalid` } })).id as string;
    const l7 = line();
    const dead = await op("members.identities.link", mgrA, { id: mergedOne }, { channel: "LINE", externalId: l7 });
    chk("Y.identities.2", "ผูกไลน์ที่เป็นของคนสาขา ข = ไม่พบ (ไม่บอกว่ามีคนผูกอยู่) ไม่เกิดคู่ซ้ำข้ามสาขา · เจ้าของ = 409 เหมือนเดิม · สมาชิกที่ถูกรวมไปแล้ว = ไม่พบ เท่าสมาชิกที่ไม่มีจริง", noOne.status === 404 && his.status === 404 && his.msg === noOne.msg && n1 === n0 && byOwner.status === 409 && (await loginAs(l6)) === mB && dead.status === 404 && dead.msg === noOne.msg && (await P.memberChannelIdentity.count({ where: { tenantId: T, externalId: l7 } })) === 0, [noOne, his, n0, n1, byOwner, dead]);

    const rowOf = async (m: string, systemId = SYS) => (await P.memberChannelIdentity.create({ data: { tenantId: T, customerId: m, channel: "WHATSAPP", externalId: `wa-${TAG}-${++seq}-${systemId.slice(-4)}`, linkedBy: "MANUAL" } })).id as string;
    const off = (w: Who, id: string) => op("members.identities.unlink", w, { id: mA, identityId: id }, {});
    const c2 = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS2, name: `ถอดระบบสอง${rand}`, memberCode: `Y${rand}`, status: "ACTIVE", homeUnitId: UA } });
    const far = [await rowOf(mB), await rowOf(mVisit), await rowOf(mNone), await rowOf(c2.id, SYS2)];
    const noRow = await off(mgrA, GHOST);
    const no = await Promise.all(far.map((id) => off(mgrA, id)));
    const kept = await P.memberChannelIdentity.count({ where: { id: { in: far } } });
    const ok = [await off(mgrA, await rowOf(mA)), await off(owner, far[0]!)];
    chk("Y.unlink", "ถอดช่องทาง: ลูกค้านอกสาขา/ระบบสมาชิกอื่น = 404 เท่าแถวที่ไม่มีจริง แถวยังอยู่ครบ · สาขาตน/เจ้าของ ถอดได้", no.every((r) => r.status === 404 && r.msg === noRow.msg) && kept === 4 && ok.every((r) => r.ok), [noRow, no, kept, ok]);

    await cool();
    const mover = await mkMember("ย้ายไฟล์", UA);
    const moverPhone = await phoneOf(mover);
    const file = async (w: Who, rows: Any[], onDuplicate: string, more: Any = {}) => { me = w; return act(await importA.importMembersAction({ systemId: SYS, rows, mapping: { p: "phone", n: "firstName", h: "homeUnitId", ...more }, options: { onDuplicate, fileName: `${TAG}.csv` } })); };
    const [p1, p2, p3, p4] = [newPhone(), newPhone(), newPhone(), newPhone()];
    const f1 = await file(mgrA, [{ p: p1, n: "หนึ่ง", h: UA }, { p: p2, n: "สอง", h: UB }, { p: moverPhone, n: "ย้าย", h: UB }, { p: await phoneOf(mB), n: "ขโมย", h: UA }, { p: p3, n: "ห้า", h: "" }], "update");
    const f2 = await file(owner, [{ p: p4, n: "เจ้าของ", h: "" }], "skip");
    const homeOfPhone = async (p: string) => (await P.customer.findFirst({ where: { tenantId: T, phone: p }, select: { homeUnitId: true } }))?.homeUnitId;
    chk("Y.import", "นำเข้าไฟล์: แถวที่ระบุสาขาที่ไม่ได้ดูแล (สร้างใหม่/แก้คนเดิม) และแถวของลูกค้าสาขา ข = แถวผิดพลาด แถวอื่นเดินต่อ มีสรุป+บันทึก · ไม่ระบุสาขา = สาขาเดียวที่ดูแล (เจ้าของ = ว่าง)", f1.ok && f1.val.created === 2 && f1.val.updated === 0 && f1.val.failed === 3 && f1.val.errors.map((e: Any) => e.row).join() === "2,3,4" && (await homeOfPhone(moverPhone)) === UA && (await homeOfPhone(p2)) === undefined && (await homeOfPhone(p3)) === UA && f2.val?.created === 1 && (await homeOfPhone(p4)) === null && (await P.auditLog.count({ where: { tenantId: T, action: "member.import" } })) === 2, [f1, f2]);
    const [p5, p6, p7, p8] = [newPhone(), newPhone(), newPhone(), newPhone()];
    const f3 = [await file(mgrA, [{ p: p5, n: "แรก", h: "", e: `a5_${rand}@qc.invalid` }, { p: moverPhone, n: "ซ้ำ", h: UA, e: mail.toUpperCase() }, { p: p6, n: "ท้าย", h: "", e: `a6_${rand}@qc.invalid` }], "update", { e: "email" }), await file(mgrA, [{ p: p7, n: "แรก", h: "", e: `a7_${rand}@qc.invalid` }, { p: moverPhone, n: "ซ้ำ", h: UA, e: mail }, { p: p8, n: "ท้าย", h: "", e: `a8_${rand}@qc.invalid` }], "update", { e: "email" })];
    chk("Y.import.2", "นำเข้าแบบแก้คนเดิม: แถวที่อีเมลซ้ำคนอื่น (ต่างตัวพิมพ์ · ตรงทุกตัวอักษร) = แถวผิดพลาดแถวเดียว แถวอื่นเดินต่อ มีสรุป · ลูกค้าคนนั้นไม่ถูกแก้", f3.every((r) => r.ok && r.val.created === 2 && r.val.updated === 0 && r.val.failed === 1 && r.val.errors[0].row === 2) && (await P.customer.findUnique({ where: { id: mover } })).firstName !== "ซ้ำ", f3);
    // ตั้งสาขาให้ลูกค้าเดิมด้วยไฟล์ "เบอร์ + ชื่อสาขา" / ช่องสาขาหลักของหน้านำเข้า
    const byFile = async (w: Who, rows: [string, string?][], homeUnitId?: string) => { me = w; return act(await importA.importMembersAction({ systemId: SYS, rows: rows.map(([p, h]) => ({ p, h: h ?? "" })), mapping: { p: "phone", h: "homeUnitId" }, options: { onDuplicate: "update", fileName: `${TAG}.csv`, ...(homeUnitId ? { homeUnitId } : {}) } })); };
    const homeOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { homeUnitId: true } })).homeUnitId as string | null;
    const [n1_, n2_] = [await mkMember("ตั้งสาขาหนึ่ง", null), await mkMember("ตั้งสาขาสอง", null)];
    const [t1, t2] = [await phoneOf(n1_), await phoneOf(n2_)];
    const denied = [await byFile(mgrA, [[t1, `สาขา ก ${rand}`], [moverPhone, `สาขา ก ${rand}`]]), await byFile(mgrA, [[t1]], UA), await byFile(mgrA, [[moverPhone, `สาขา ข ${rand}`]])];
    const homes0 = [await homeOf(n1_), await homeOf(mover)];
    const given = [await byFile(owner, [[t1, `  สาขา  ก ${rand.toUpperCase()} `], [t2, "สาขาที่ไม่มี"], [moverPhone, ""]]), await homeOf(n1_), await homeOf(n2_), await byFile(owner, [[t2]], UB), await homeOf(n2_)] as Any[];
    chk("Y.import.3", "นำเข้าแบบอัปเดตของเดิมเพื่อตั้งสาขา: เจ้าของตั้งให้ลูกค้าที่ยังไม่มีสาขาได้ทั้งด้วยชื่อสาขาในไฟล์และช่องสาขาหลัก · ชื่อที่ไม่พบ = แถวผิดพลาดบอกชื่อ แถวอื่นเดินต่อ · พนักงานจำกัดสาขาทำแบบเดียวกัน = แถวผิดพลาด สาขาไม่เปลี่ยน", denied.every((x) => x.ok && x.val.failed === 1 && x.val.errors[0].row === 1) && denied[0]!.val.updated === 1 && JSON.stringify(homes0) === JSON.stringify([null, UA]) && given[0].ok && given[0].val.updated === 2 && given[0].val.failed === 1 && given[0].val.errors[0].row === 2 && given[0].val.errors[0].message.includes("สาขาที่ไม่มี") && given[1] === UA && given[2] === null && given[3].val?.updated === 1 && given[4] === UB && (await homeOf(mover)) === UA, [denied, homes0, given]);

    // ช่องสาขาหลัก + อัปเดตของเดิม: เติมเฉพาะคนที่ยังไม่มีสาขา · ย้ายคนที่มีแล้ว = คอลัมน์สาขาในไฟล์เท่านั้น
    const [n3_, atB_, byCol] = [await mkMember("ยังว่าง", null), await mkMember("อยู่สาขา ข", UB), await mkMember("ย้ายด้วยคอลัมน์", UB)];
    const fill = await byFile(owner, [[await phoneOf(n3_)], [await phoneOf(atB_)], [await phoneOf(byCol), `สาขา ค ${rand}`]], UA);
    const homes1 = [await homeOf(n3_), await homeOf(atB_), await homeOf(byCol)];
    const trail = await P.auditLog.findFirst({ where: { tenantId: T, action: "member.updated", targetId: byCol }, orderBy: { createdAt: "desc" } });
    const n4_ = await mkMember("ข้าม", null);
    me = owner; const skipped = act(await importA.importMembersAction({ systemId: SYS, rows: [{ p: await phoneOf(n4_) }], mapping: { p: "phone" }, options: { onDuplicate: "skip", homeUnitId: UA, fileName: `${TAG}.csv` } }));
    chk("Y.import.4", "ช่องสาขาหลัก + อัปเดตของเดิม: คนที่ยังไม่มีสาขาได้สาขา ก · คนสาขา ข ไม่ย้าย · แถวที่ใส่คอลัมน์สาขาย้ายได้ และบันทึกเก็บสาขาเดิม · โหมดข้าม = สาขาคงว่าง", fill.ok && fill.val.updated === 3 && fill.val.failed === 0 && JSON.stringify(homes1) === JSON.stringify([UA, UB, UC]) && trail?.before?.homeUnitId === UB && trail?.after?.homeUnitId === UC && skipped.val?.skipped === 1 && (await homeOf(n4_)) === null, [fill, homes1, trail?.before, trail?.after, skipped]);

    const self = (id: string) => ({ userId: "", role: "CUSTOMER", unitAccess: [], permissions: {}, customerId: id });
    const erase = (w: Who, id: string) => run(() => privacy.requestErase(ctxOf(w), actorOf(w), id, "STAFF"));
    const ask = (id: string) => run(() => privacy.requestErase({ tenantId: T, systemId: SYS, actorUserId: null }, self(id), id, "LIFF"));
    const reqs = async (id: string) => ((await P.memberPrivacyRequest.findMany({ where: { tenantId: T, customerId: id } })) as Any[]).map((r) => `${r.type}:${r.status}`).join();
    const gone = async (id: string) => (await P.customer.findUnique({ where: { id } })).name === privacy.ERASED_NAME;
    const [e1, e2, e3] = [await mkMember("ลบหนึ่ง", UB), await mkMember("ลบสอง", UB), await mkMember("ลบสาม", UB)];
    const asked = [await ask(e1), await ask(e1)];
    const held = [await gone(e1), await reqs(e1)];
    const branch = await erase(bossA, e1);
    const boss = await erase(owner, e1);
    chk("Y.erase.1", "ลูกค้าขอลบเอง (ร้านไม่มีสายอนุมัติ) = ค้างรอร้าน · คนจำกัดสาขาอื่นกดไม่ได้ · เจ้าของกด = ลบจริง ปิดคำขอเดิม ไม่เกิดคำขอซ้อน", asked.every((r) => r.val?.status === "PENDING") && JSON.stringify(held) === JSON.stringify([false, "ERASE:PENDING"]) && branch.status === 404 && boss.val?.status === "DONE" && (await gone(e1)) && (await reqs(e1)) === "ERASE:DONE", [asked, held, branch, boss, await reqs(e1)]);
    await ask(e3);
    const pol = await approval.createPolicy({ tenantId: T }, { name: "ลบข้อมูล", entityType: "member.erase", steps: [{ order: 1, approverRole: "OWNER" }] });
    const first = await ask(e2);
    const again = await erase(owner, e2);
    const late = [await erase(owner, e3), await erase(owner, e3)];
    const mid = [await gone(e2), await reqs(e2), await gone(e3), await P.approvalRequest.count({ where: { tenantId: T, entityType: "member.erase" } })];
    await privacy.applyEraseApproved(ctxOf(owner), { requestId: first.val.requestId, approved: true });
    chk("Y.erase.2", "มีสายอนุมัติ: เจ้าของกดซ้ำ = คำขอเดิม รออนุมัติ ไม่ลบ · คำขอที่ค้างก่อนตั้งสาย = เข้าสายครั้งเดียว · อนุมัติแล้วลบและปิดคำขอที่ลูกค้าขอเอง", again.val?.requestId === first.val?.requestId && again.val?.status === "PENDING" && late.every((r) => r.val?.status === "PENDING" && r.val?.approvalRequestId) && JSON.stringify(mid) === JSON.stringify([false, "ERASE:PENDING", false, 2]) && (await gone(e2)) && (await reqs(e2)) === "ERASE:DONE", [first, again, late, mid, await reqs(e2)]);
    await approval.setPolicyActive({ tenantId: T }, pol.id, false);
    await P.customer.update({ where: { id: mB }, data: { email: null } });
  }

  // ═══ H ย้ายสาขาสังกัด ═══
  begin("H", "สาขาสังกัด");
  {
    await cool();
    const homeOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { homeUnitId: true } })).homeUnitId as string | null;
    const bad: unknown[] = [];
    for (const on of [false, true]) {
      await setAll(on);
      for (const m of [mVisit, mB, mNone]) {
        const was = await homeOf(m);
        for (const [way, r] of [["คำสั่ง", await op("members.update", mgrA, { id: m }, { homeUnitId: UA })], ["ฟิลด์", await op("members.update", mgrA, { id: m }, { fields: { homeUnitId: UA } })]] as [string, Out][]) if (r.status !== 404 || (await homeOf(m)) !== was) bad.push([on, way, m, r]);
      }
    }
    chk("H.1", "คนจำกัดสาขาย้ายลูกค้าที่เคยซื้อ/สาขาอื่น/ไม่มีสังกัด มาเป็นสาขาตัวเองไม่ได้ (ช่องตรง · ทางฟิลด์ · สวิตช์เปิดปิด)", bad.length === 0, bad);
    const after = [await run(() => point.adjustWithApproval(pctx(mgrA), actorOf(mgrA), { customerId: mVisit, delta: 5, reason: "ทดสอบ" })), await op("vouchers.issue", mgrA, {}, { customerIds: [mVisit], origin: "MANUAL", adhoc: { kind: "FIXED", value: 1_000, validDays: 7 } })];
    chk("H.2", "ลองย้ายแล้วทำงานมูลค่าต่อ → ยังไม่พบ", after.every((r) => r.status === 404), after);
    const mine = await mkMember("ย้ายเอง", UA);
    const [in1, out1] = [await op("members.update", mgrAC, { id: mine }, { homeUnitId: UC }), await op("members.update", mgrAC, { id: mine }, { homeUnitId: UB })];
    const own = await op("members.update", owner, { id: mNone }, { homeUnitId: UA });
    const can = await run(() => point.adjustWithApproval(pctx(mgrA), actorOf(mgrA), { customerId: mNone, delta: 5, reason: "ทดสอบ" }));
    await P.customer.update({ where: { id: mNone }, data: { homeUnitId: null } });
    chk("H.3", "ดูแลสองสาขา: ย้ายระหว่างสาขาที่ดูแลได้ ออกไปสาขาอื่นไม่ได้ · เจ้าของตั้งสาขาให้คนที่ยังไม่มี แล้วคนสาขานั้นทำงานต่อได้", in1.ok && !out1.ok && (await homeOf(mine)) === UC && own.ok && can.ok, [in1, out1, own, can]);
    const s0 = await snap();
    const none = [await run(() => point.adjustWithApproval(pctx(mgrA), actorOf(mgrA), { customerId: mNone, delta: 5, reason: "ทดสอบ" })), await run(() => tiers.setManualTier(ctxOf(mgrA), actorOf(mgrA), mNone, { tierDefId: tier1, reason: "ทดสอบ" }))];
    const quiet = (await snap()) === s0;
    chk("H.4", "ลูกค้าไม่มีสาขาสังกัด: คนจำกัดสาขาปรับแต้ม/ตั้งระดับไม่ได้ · เจ้าของได้", none.every((r) => r.status === 404) && quiet && (await run(() => point.adjustWithApproval(pctx(owner), actorOf(owner), { customerId: mNone, delta: 5, reason: "ทดสอบ" }))).ok, none);
  }

  // ═══ D แลกให้ลูกค้า: หน้าเว็บ · สวิตช์ปิด · อ้างสาขาอื่น ═══
  begin("D", "แลกของรางวัล");
  {
    await cool();
    const { createRequire } = await import("node:module");
    const { resolve } = await import("node:path");
    const req = createRequire(import.meta.url);
    let me: Who = mgrA;
    const stub = (f: string, exports: Any) => { req.cache[f] = { id: f, filename: f, path: resolve(f, ".."), loaded: true, exports: { ...(req.cache[f]?.exports ?? {}), ...exports }, children: [], paths: [] } as never; };
    stub(resolve(import.meta.dirname, "../src/lib/core/context.ts"), { requireTenant: async () => ({ user: { id: me.userId }, active: { tenantId: T, tenant: { id: T }, role: me.role, unitAccess: me.unitAccess, permissions: me.permissions } }) });
    stub(req.resolve("next/cache"), { revalidatePath: () => {} });
    const { redeemRewardAction } = (await import("@/lib/modules/reward/reward-actions" as string)) as Any;
    const web = async (w: Who, customerId: string, unitId?: string): Promise<Out> => { me = w; const r = await redeemRewardAction({ systemId: SYS, rewardId: rw, customerId, ...(unitId ? { unitId } : {}), idempotencyKey: `${TAG}-w${++seq}` }); return { ok: r.ok, status: r.ok ? 200 : 0, msg: r.reason ?? "", val: r.data }; };
    const viaApp = (w: Who, m: string, unitId?: string) => app(w, "POST", `/members/${m}/rewards/redeem`, { rewardId: rw, ...(unitId ? { unitId } : {}) });
    const svc = (w: Who, m: string, unitId?: string) => run(() => reward.redeemV2(rctx(w), actorOf(w), { rewardId: rw, customerId: m, ...(unitId ? { unitId } : {}), idempotencyKey: `${TAG}-v${++seq}` }));
    await setAll(false);
    const s0 = await snap();
    const g = { web: await web(mgrA, GHOST, UA), app: await viaApp(mgrA, GHOST, UA), svc: await svc(mgrA, GHOST, UA) };
    const off = { web: await web(mgrA, mB, UA), app: await viaApp(mgrA, mB, UA), svc: await svc(mgrA, mB, UA) };
    const wrong = { web: await web(mgrA, mA, UB), app: await viaApp(mgrA, mA, UB), svc: await svc(mgrA, mA, UB) };
    const pick = await web(mgrAC, mA);
    const quiet = (await snap()) === s0;
    chk("D.1", "สวิตช์ปิด: แลกให้ลูกค้าสาขา ข = ไม่พบเท่าคนที่ไม่มีจริง · อ้างสาขาที่ไม่ได้ดูแล = ไม่พบสาขา · ดูแลหลายสาขาไม่บอก = ให้เลือก (หน้าเว็บ · แอป · บริการ) · ไม่มีแต้มขยับ", (["web", "app", "svc"] as const).every((k) => !off[k].ok && off[k].msg === g[k].msg && !wrong[k].ok && wrong[k].msg.startsWith("ไม่พบสาขานี้")) && !pick.ok && pick.msg.includes("เลือกสาขา") && quiet, [g, off, wrong, pick, quiet]);
    const yes = [await web(mgrA, mVisit), await web(owner, mB), await web(mgrAC, mA, UC)];
    await setAll(true);
    yes.push(await web(mgrA, mB, UA));
    const units = await Promise.all(yes.map(async (r) => (r.val ? ((await redOf(r.val.redemptionId)).redeemedUnitId as string | null) : "-")));
    chk("D.2", "หน้าเว็บแลกได้: คนที่เคยซื้อ · เจ้าของ · สาขาที่เลือก · สวิตช์เปิด · บันทึกสาขาที่แลก", yes.every((r) => r.ok) && JSON.stringify(units) === JSON.stringify([UA, null, UC, UA]), [yes, units]);
    const old = (unitId?: string) => oldReward.redeemAs({ tenantId: T, rewardSystemId: sys.REWARD, pointSystemId: sys.POINT, rewardId: rw, customerId: mA, ...(unitId ? { unitId } : {}) }, actorOf(mgrA));
    const [o1, o2] = [await old(UB), await old(UA)];
    chk("D.3", "แลกทางเก่าอ้างสาขาที่ไม่ได้ดูแลไม่ได้ · สาขาตัวเองได้", o1.ok === false && String(o1.reason).startsWith("ไม่พบสาขานี้") && o2.ok === true, [o1, o2]);
    const waiting = await newRed(mA);
    const multi = [await op("rewards.fulfil", mgrAC, { id: waiting }, {}), await op("rewards.fulfil", mgrAC, { id: GHOST }, {})];
    const st = (await redOf(waiting)).status;
    const ok = await op("rewards.fulfil", mgrAC, { id: waiting }, { unitId: UC });
    chk("D.4", "ข้อเสนอส่งมอบของคนดูแลหลายสาขาที่ไม่บอกสาขา = 422 ให้ระบุ (ไม่เดาสาขาแรกของร้าน) · ใบไม่มีจริงตอบเหมือนกัน · บอกแล้วบันทึกสาขานั้น", multi.every((r) => r.status === 422 && r.msg === multi[0]!.msg && r.msg.includes("สาขา")) && st === "PENDING" && ok.ok && (await redOf(waiting)).fulfilledUnitId === UC, [multi, st, ok]);
    const zero = must(await api("POST", "/rewards", { name: `ฟรี ${rand}`, kind: "ITEM", pointsCost: 1, stock: 5 }), "reward0").id as string;
    await P.reward.update({ where: { id: zero }, data: { pointsCost: 0 } }); // ตั้ง 0 แต้มผ่านระบบไม่ได้แล้ว — แถวแบบนี้คือของเก่าที่ค้างในฐาน
    const free = (await reward.redeemV2(rctx(owner), actorOf(owner), { rewardId: zero, customerId: mA, idempotencyKey: `${TAG}-z` })).redemptionId as string;
    const c0 = await oldReward.cancelRedemptionAs(T, sys.REWARD, free, actorOf(mgrA));
    chk("D.5", "ยกเลิกทางเก่า ของรางวัล 0 แต้ม: ได้ คืนสต็อก ไม่มีรายการแต้ม", c0.ok === true && (await redOf(free)).status === "CANCELLED" && (await P.reward.findUnique({ where: { id: zero } })).stock === 5, c0);
  }

  // ═══ K หน้าขายจริง + งานของบิล ═══
  begin("K", "หน้าขาย");
  {
    await setAll(false);
    const { registerFulfilReward } = (await import("@/lib/modules/pos/register-member" as string)) as Any;
    const cashier = await person("cashier-a", "STAFF", ["pos.sale.create"], [UA]);
    const ring = (memberId: string, redemptionId: string) => registerFulfilReward({ tenantId: T, systemId: sys.POS, unitId: UA }, { userId: cashier.userId, role: cashier.role, unitAccess: cashier.unitAccess, permissions: cashier.permissions }, { memberId, redemptionId });
    const [line, atB] = [await newRed(mB), await newRed(mB, UB)];
    const got = [await ring(mB, line), await ring(mB, atB)];
    const rows = [await redOf(line), await redOf(atB)];
    chk("K.1", "แคชเชียร์สาขา ก (จำกัดสาขา ไม่มีสิทธิ์ส่งมอบ) ส่งมอบที่หน้าขายได้ทั้งใบที่แลกทางไลน์และใบที่แลกที่สาขา ข แม้ปิดสวิตช์ · บันทึกสาขา ก และชื่อแคชเชียร์", got.every((r: Any) => r.ok === true) && rows.every((r: Any) => r.status === "FULFILLED" && r.fulfilledUnitId === UA && r.fulfilledById === cashier.userId), [got, rows]);
    const doc = `${TAG}-doc`;
    const docB = `${doc}-b`;
    for (const [m, refId] of [[mA, doc], [mB, docB]] as const) await oldPoint.earn({ tenantId: T, systemId: sys.POINT, customerId: m, unitId: UA, amountSatang: 100_000, sourceModule: "POS", refType: "PosSale", refId, idempotencyKey: `${TAG}-earn-${refId}` });
    const rev = (w: Who, refId: string) => op("points.reverse", w, {}, { refType: "PosSale", refId });
    const ghost = await rev(mgrA, `${doc}-ghost`);
    const s0 = await snap();
    const far = await rev(mgrA, docB);
    const quiet = (await snap()) === s0;
    const ok = [await rev(mgrA, doc), await rev(owner, docB)];
    chk("K.2", "กลับแต้มของเอกสาร (points.reverse): เอกสารของลูกค้าสาขา ข = ไม่พบเท่าเอกสารที่ไม่มีจริง ไม่ขยับ · ของสาขาตน/เจ้าของได้", far.status === 404 && far.msg === ghost.msg && quiet && ok.every((r) => r.ok && r.val?.reversed === 1), [far, ghost, quiet, ok]);
    const saleId = await newSale(UB, mB);
    const ev = await newEvent(mB, UB);
    await P.stampEvent.update({ where: { id: ev }, data: { refType: "SALE", refId: saleId } });
    const [v1, v2] = [await stamp.voidStampsForSale(ctxOf(cashier), { saleId }), await stamp.voidStampsForSale(ctxOf(cashier), { saleId })];
    const vou = await newVou(mB);
    await P.voucher.update({ where: { id: vou }, data: { status: "USED", usedAt: new Date(), usedRef: { saleId } } });
    const rel = await voucher.releaseForSale(ctxOf(cashier), { saleId });
    chk("K.3", "ยกเลิกบิล (งานอัตโนมัติ): ตราของบิลถูกยกเลิกครั้งเดียว · voucher ของบิลกลับมาใช้ได้ แม้ลูกค้าสังกัดสาขาอื่น", v1.voided === 1 && v2.voided === 0 && rel.released === 1 && (await P.voucher.findUnique({ where: { id: vou } })).status === "ACTIVE", [v1, v2, rel]);
  }

  // ═══ P ผู้เสนอที่จำกัดสาขา ═══
  begin("P", "ผู้เสนอที่จำกัดสาขา");
  {
    await cool();
    await P.approvalPolicy.deleteMany({ where: { tenantId: T } });
    const bad: unknown[] = [];
    for (const on of [false, true]) {
      await setAll(on);
      for (const w of WORKS) {
        const [visit, mine] = [await w.make(mVisit), await w.make(mA)];
        const s0 = await snap();
        const no = await aiConfirm(mgrA, w.tool[0], w.tool[1](visit), undefined, mgrA).catch((e: Error) => ({ ok: false, status: 0, msg: e.message.includes("ไม่พบ") ? "ไม่พบ (เสนอไม่ได้)" : e.message }));
        if (no.ok || !no.msg.startsWith("ไม่พบ") || (await snap()) !== s0) bad.push([on, w.id, "เคยซื้อ", no]);
        const yes = await aiConfirm(mgrA, w.tool[0], w.tool[1](mine), undefined, mgrA).catch((e: Error) => ({ ok: false, status: 0, msg: e.message }));
        if (!yes.ok) bad.push([on, w.id, "สาขาตัวเอง", yes]);
      }
      const far = await tools.runMemberTool({ tenantId: T, systemId: SYS, userId: mgrA.userId, role: mgrA.role, unitAccess: mgrA.unitAccess, permissions: mgrA.permissions }, "member_points_credit", { customerId: mB, points: 5, reason: "ทดสอบ" });
      if (!on && far.mode !== "error") bad.push(["สวิตช์ปิด เสนอกับคนสาขา ข", far]);
    }
    chk("P.1", "คนจำกัดสาขาให้ AI เสนอแล้วกดยืนยันเอง (หกงาน × สวิตช์): ลูกค้าที่แค่เคยซื้อ = ไม่พบ ไม่ขยับ · ของสาขาตัวเอง = ได้ · สวิตช์ปิด เสนอกับคนสาขา ข ไม่ได้ตั้งแต่ต้น", bad.length === 0, bad);
  }
  if (at !== PLAN.length - 1) throw new Error("รันไม่ครบทุกหมวดใน PLAN");
} catch (e) {
  notRun = PLAN.slice(at + 1).map(([id, t]) => `${id} ${t}`);
  chk("CRASH", `จบโดยไม่ล้มกลางทาง — ล้มในหมวด ${at < 0 ? "เตรียมร้าน" : `${PLAN[at]![0]} (ข้อที่เหลือของหมวดนี้ไม่ได้รัน)`} · หมวดที่ยังไม่ได้รัน: ${notRun.join(" · ") || "ไม่มี"}`, false, e instanceof Error ? `${e.name}: ${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-member-branch-scope")).slice(0, 3).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  for (const k of [...KEY_IDS, ...USERS, ...TENANTS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (ids.length > 0) {
    const inList = ids.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select table_name from information_schema.columns where table_schema='public' and column_name='tenantId'`).catch(() => [])) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      for (const id of ids) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    if (CONNS.length) await del(() => P.chatWebhookLog.deleteMany({ where: { connectionId: { in: CONNS } } })); // ตารางนี้ไม่มี tenantId
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: ids } } }), await P.user.count({ where: { id: { in: USERS } } })];
    const logs = CONNS.length ? ((await P.chatWebhookLog.count({ where: { connectionId: { in: CONNS } } })) as number) : 0;
    chk("CLEAN", "เก็บกวาดครบ (รวมบันทึกรับข้อความของการเชื่อมต่อที่สร้าง)", left.length === 0 && tn === 0 && us === 0 && logs === 0, `${left.join(" ")} tenants=${tn} users=${us} webhookLogs=${logs}`);
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member รอบ 16 สาขาของมูลค่า (ฐานจริง) =====\n${cks.some((c) => c.id === "M16-CRASH") ? `🔴 ล้มกลางทาง — ตัวเลขนี้ไม่ใช่ผลทั้งชุด · ยังไม่ได้รัน: ${notRun.join(" · ") || "ส่วนที่เหลือของหมวดสุดท้าย"}\n` : ""}ผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id), ...(cks.some((c) => c.id === "M16-CRASH") ? { crashed: true, notRun } : {}) })}`);
process.exit(f.length > 0 ? 1 : 0);
