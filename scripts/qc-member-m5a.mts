// QC — ใบ M5a: คำสั่งชุดแรกของจอแอปสมาชิก ผ่านทางเข้าแอป `/api/mobile/v1/member/*` (M5A-0…23 · รอบ 2: 7 และ 13–17 · รอบ 3: 18–22 · รอบ 4: 23 + 21.4 · ปิดบังเบอร์ข้ามสาขา: 24)
// เกณฑ์: ledger/native-plan/CONTRACT.md ข้อ 8.1 · คู่มือจอ: ledger/native-plan/member/M5A-COMMANDS.md
//
// ยิงผ่าน handler ของ route จริง (ไม่มี server) บนฐาน QC · ร้านชั่วคราว `qc-m5a-<rand>-*` สร้างเองลบเองเมื่อจบ
// ทุกข้อที่ปฏิเสธตรวจ: สถานะ · ไม่มีชื่อ/รหัสของสาขาอื่น/ร้านอื่นในคำตอบ · ยอดแต้ม/ตรา/สถานะใบแลกไม่ขยับ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-m5a.mts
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
const cut = (v: unknown, n = 900) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, exp: string, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `M5A-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [M5A-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};

const rand = randomBytes(4).toString("hex");
const TAG = `qc-m5a-${rand}`;
const FAR = `ไกลบี${rand}`; // ชื่อสมาชิกสาขา ข — ห้ามโผล่ให้คนสาขา ก
const ALIEN = `ลับร้านอื่น${rand}`; // ชื่อสมาชิกร้านอื่น
const PIN = "4321";
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
/** id ที่ทะเบียน op อ้าง (`op.test` · fitness F13.7) — M5.1 = ใบ M5a · S<n> = หมวดของชุดนี้ (M5A-<n>.*) */
console.log(`op ใหม่ที่ชุดนี้ครอบ: ${["M5.1-S7", "M5.1-S16", "M5.1-S17"].join(" ")}`);

type Handler = (req: Request, ctx: { params: Promise<Any> }) => Promise<Response>;
type Res = { status: number; body: Any; text: string };
type Who = { tok: string; tenant: string; sys: string };

try {
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Record<string, Handler>;
  const rest = (await import("@/app/api/v1/member/[...path]/route" as string)) as Record<string, Handler>;
  const oldStamp = (await import("@/app/api/mobile/member/stamp/route" as string)) as Any;
  let seq = 0;
  const fire = async (h: Handler, url: string, method: string, headers: Record<string, string>, params: Any, body?: unknown, idem?: string): Promise<Res> => {
    const hd: Record<string, string> = { ...headers };
    if (method !== "GET") hd["idempotency-key"] = idem ?? `${TAG}-${++seq}`;
    if (body !== undefined) hd["content-type"] = "application/json";
    const r = await h(new Request(url, { method, headers: hd, body: body === undefined ? undefined : JSON.stringify(body) }), { params: Promise.resolve(params) });
    const text = await r.text();
    let parsed: Any = null;
    try { parsed = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
    return { status: r.status, body: parsed, text };
  };
  const segs = (path: string) => path.split("?")[0]!.split("/").filter(Boolean);
  const app = (w: Who, method: string, path: string, body?: unknown, idem?: string) =>
    fire(gw[method]!, `http://x/api/mobile/v1/member${path}`, method, { authorization: `Bearer ${w.tok}`, "x-tenant-id": w.tenant, "x-shark-system": w.sys }, { module: "member", path: segs(path) }, body, idem);
  const api = (k: { raw: string; sys: string }, method: string, path: string, body?: unknown, idem?: string) =>
    fire(rest[method]!, `http://x/api/v1/member${path}`, method, { authorization: `Bearer ${k.raw}`, "x-shark-system": k.sys }, { path: segs(path) }, body, idem);
  const code = (r: Res) => r.body?.error?.code as string | undefined;
  const sum = (r: Res) => `${r.status} ${code(r) ?? ""} ${cut(r.text, 240)}`;
  const clean = (r: Res) => !r.text.includes(FAR) && !r.text.includes(ALIEN);
  const denied = (r: Res, status: number, c?: string) => r.status === status && (!c || code(r) === c) && r.body?.data === undefined && /[ก-๙]/.test(r.body?.error?.message_th ?? "") && clean(r);
  const must = (r: Res, what: string): Any => {
    if (r.status !== 200) throw new Error(`fixture ${what}: ${sum(r)}`);
    return r.body.data;
  };
  const keysOf = (o: Any) => Object.keys(o ?? {}).sort().join(" ");

  // ═══ ร้านทดสอบ ═══
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const { issueMobileToken } = await import("@/lib/mobile/auth");
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const mkTenant = async (s: string) => {
    const t = await P.tenant.create({ data: { name: `QC M5A ${s} ${rand}`, slug: `${TAG}-${s}` } });
    TENANTS.push(t.id);
    return t.id as string;
  };
  const mkUnit = async (tid: string, s: string) => (await P.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: `สาขา ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
  const mkUser = async (s: string) => {
    const u = await P.user.create({ data: { email: `${TAG}-${s}@qc.invalid`, name: `คน ${s} ${rand}` } });
    USERS.push(u.id);
    return u.id as string;
  };
  const uOwner = await mkUser("owner");
  const mkShop = async (s: string, unitNames: string[], loyaltyUnits: (units: string[]) => string[] = (u) => u) => {
    const t = await mkTenant(s);
    const units: string[] = [];
    for (const n of unitNames) units.push(await mkUnit(t, `${s}-${n}`));
    const sys: Record<string, string> = {};
    for (const type of ["MEMBER", "POINT", "REWARD"]) {
      sys[type] = (await createSystem(t, type, `${type} ${rand}`)).id;
      for (const u of type === "MEMBER" ? units : loyaltyUnits(units)) await linkUnit(t, sys[type], u);
    }
    await P.membership.create({ data: { userId: uOwner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    const k = await ak.createApiKey({ tenantId: t }, `QC M5A ${s}`, { scopes: expandBundles(["member-admin"]), systemId: sys.MEMBER, createdById: uOwner });
    KEY_IDS.push(k.id);
    await P.pointSettings.create({ data: { tenantId: t, satangPerPoint: 2500, adjustApprovalOver: 500 } });
    return { t, units, sys: sys as { MEMBER: string; POINT: string; REWARD: string }, key: { raw: k.rawKey as string, sys: sys.MEMBER! } };
  };
  const S = await mkShop("a", ["ก", "ข", "ค"]);
  const [UA, UB, UC] = S.units as [string, string, string];
  const X = await mkShop("x", ["อื่น"]);
  const tokenOf = async (userId: string) => (await issueMobileToken(userId, { userAgent: TAG })).token;
  const tOwner = await tokenOf(uOwner);
  const owner: Who = { tok: tOwner, tenant: S.t, sys: S.sys.MEMBER };
  const person = async (s: string, role: string, keys: string[], unitAccess: string[]): Promise<Who & { userId: string }> => {
    const userId = await mkUser(s);
    await P.membership.create({ data: { userId, tenantId: S.t, role, permissions: Object.fromEntries(keys.map((k) => [k, true])), unitAccess, acceptedAt: new Date() } });
    return { tok: await tokenOf(userId), tenant: S.t, sys: S.sys.MEMBER, userId };
  };
  const ALL = ["member.customer.read", "member.customer.create", "member.loyalty.read", "member.loyalty.stamp", "member.loyalty.fulfil", "member.loyalty.manage", "member.point.read", "member.point.adjust"];
  const staffA = await person("staff-a", "STAFF", ALL, [UA]);
  const mgrA = await person("mgr-a", "MANAGER", [], [UA]);
  const mgr = await person("mgr", "MANAGER", [], ["*"]);
  const staffBC = await person("staff-bc", "STAFF", ALL, [UB, UC]);
  const stamper = await person("stamper", "STAFF", ["member.loyalty.stamp"], [UA]);
  const reader = await person("reader", "STAFF", ["member.loyalty.read"], [UA]);
  const fulfiller = await person("fulfiller", "STAFF", ["member.loyalty.fulfil"], [UA]);
  const nobody = await person("nobody", "STAFF", [], [UA]);
  const kanbanOnly = await person("kanban", "STAFF", ["kanban.board.read"], [UA]);

  const phone = (i: number) => `08${String(10_000_000 + ((parseInt(rand, 16) + i * 7919) % 89_999_999))}`;
  const mkMember = async (k: typeof S.key, firstName: string, homeUnitId: string, i: number) => must(await api(k, "POST", "/members", { firstName, phone: phone(i), source: "WALK_IN", homeUnitId }), `member ${firstName}`).customerId as string;
  const memA = await mkMember(S.key, `ใกล้${rand}`, UA, 1);
  const memFar = await mkMember(S.key, FAR, UB, 2);
  const memVisit = await mkMember(S.key, `แวะมา${rand}`, UB, 3); // สาขาหลัก ข แต่เคยซื้อที่ ก
  await P.memberActivity.create({ data: { tenantId: S.t, customerId: memVisit, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } });
  const memX = await mkMember(X.key, ALIEN, X.units[0]!, 4);

  const mkCard = async (k: typeof S.key, name: string, x: Any = {}) =>
    must(await api(k, "POST", "/stamps/cards", { name: `${name} ${rand}`, slots: 10, ruleKind: "MANUAL", rewardKind: "POINTS", rewardConfig: { points: 5 }, ...x, ruleConfig: { perDayMax: 20, ...(x.ruleConfig ?? {}) } }), `card ${name}`).id as string;
  const cardPin = await mkCard(S.key, "มีพิน", { ruleConfig: { staffPin: PIN } });
  const cardFree = await mkCard(S.key, "ไม่มีพิน");
  const cardUnit = await mkCard(S.key, "เฉพาะสาขา ก", { unitIds: [UA] });
  const cardClosedToStaff = await mkCard(S.key, "ห้ามพนักงาน", { ruleConfig: { allowStaffScan: false, staffPin: PIN } });
  const cardShort = await mkCard(S.key, "สั้น", { slots: 3 });
  const cardX = await mkCard(X.key, "ร้านอื่น");

  const mkReward = async (k: typeof S.key, name: string, x: Any = {}) => must(await api(k, "POST", "/rewards", { name: `${name} ${rand}`, kind: "ITEM", pointsCost: 10, stock: 50, ...x }), `reward ${name}`).id as string;
  const rwAny = await mkReward(S.key, "แก้ว");
  const rwOnlyB = await mkReward(S.key, "เฉพาะสาขา ข", { unitIds: [UB] });
  const rwX = await mkReward(X.key, "ของร้านอื่น");
  for (const [k, id] of [[S.key, memA], [S.key, memFar], [S.key, memVisit], [X.key, memX]] as const) must(await api(k, "POST", `/members/${id}/points/credit`, { points: 400, reason: "ตั้งต้น" }), "credit");
  const redeem = async (k: typeof S.key, member: string, reward: string, unitId?: string) => {
    must(await api(k, "POST", `/members/${member}/rewards/redeem`, { rewardId: reward, ...(unitId ? { unitId } : {}) }), "redeem");
    const row = await P.rewardRedemption.findFirst({ where: { customerId: member }, orderBy: { createdAt: "desc" } });
    return { id: row.id as string, code: row.code as string, qr: row.qrCode as string };
  };
  must(await api(S.key, "POST", "/vouchers", { customerIds: [memA], origin: "API", adhoc: { kind: "FIXED", value: 5_000, validDays: 30 } }), "voucher");
  const vCode = (await P.voucher.findFirst({ where: { customerId: memA } })).code as string;

  const balance = async (customerId: string) => (await P.pointLedger.aggregate({ where: { customerId }, _sum: { delta: true } }))._sum.delta ?? 0;
  const stampsOf = async (customerId: string, cardId: string) => (await P.stampCardProgress.findFirst({ where: { customerId, cardId, completedAt: null } }))?.stamps ?? 0;
  const statusOf = async (id: string) => (await P.rewardRedemption.findUnique({ where: { id } })).status as string;
  /** ทุกแถวธุรกิจของสองร้านที่คำสั่งชุดนี้แตะได้ */
  const snap = async () => {
    const w = { tenantId: { in: [S.t, X.t] } };
    const [l, e, a, r] = await Promise.all([P.pointLedger.count({ where: w }), P.stampEvent.count({ where: w }), P.pointAdjustRequest.count({ where: w }), P.rewardRedemption.findMany({ where: w, select: { id: true, status: true, fulfilledUnitId: true }, orderBy: { id: "asc" } })]);
    return JSON.stringify([l, e, a, r]);
  };
  const cool = () => P.chatRateBucket.deleteMany({ where: { AND: [{ OR: USERS.map((u) => ({ key: { contains: u } })) }, { NOT: { key: { contains: "staff-pin" } } }] } });

  // ═══ 0 ตาราง ═══
  {
    const { MEMBER_APP_ACCESS: t } = await import("@/lib/modules/member/api/app-access");
    const { MEMBER_OPS } = await import("@/lib/modules/member/api/registry");
    const { appAccessProblems } = await import("@/lib/api/app-access");
    const want = ["members.search", "members.brief", "members.get", "members.create", "fields.layout", "stamps.progress", "stamps.cards.list", "stamps.add", "stamps.void", "points.quoteEarn", "points.earnPurchase", "units.mine", "settings.visibility.get", "rewards.redemptions.list", "rewards.redemptions.lookup", "rewards.fulfil", "rewards.cancel", "wallet.get"];
    const missing = want.filter((id) => !t.open[id] || t.closed[id]);
    chk("0.1", `คำสั่งของจอชุดแรก ${want.length} ตัวอยู่ใน open`, missing.length === 0, "ครบ", missing);
    const notYet = ["points.credit", "settings.visibility.set", "wallet.apply", "points.adjust", "points.expiring", "reviews.list", ...MEMBER_OPS.map((o: Any) => o.id).filter((id: string) => id.startsWith("vouchers.") && id !== "vouchers.forMember")].filter((id) => t.open[id]);
    chk("0.2", "ของชุดถัดไป (ให้แต้มตามจำนวน · ตั้งค่าการเห็นข้ามสาขา · voucher นอกจากดูของสมาชิกแบบปิดโค้ด · หักแต้ม · ใกล้หมดอายุ · รีวิว) ยังปิด", notYet.length === 0, "ปิด", notYet);
    const p = appAccessProblems(MEMBER_OPS, t);
    chk("0.3", "ตารางตรงกับทะเบียน", p.length === 0, "ไม่มีปัญหา", p);
  }

  // ═══ 1 ค้น/ดูสมาชิก ═══
  {
    const q = encodeURIComponent(rand);
    const [st, no, kb, own] = [await app(stamper, "GET", `/members/search?q=${q}&take=20`), await app(nobody, "GET", `/members/search?q=${q}`), await app(kanbanOnly, "GET", `/members/search?q=${q}`), await app(owner, "GET", `/members/search?q=${q}&take=20`)];
    const ids = (r: Res) => (r.body?.data?.items ?? []).map((i: Any) => i.id).sort();
    chk("1.1", "พนักงานที่มีแค่สิทธิ์ประทับตราค้นสมาชิกได้ เห็นเฉพาะสาขาตน + คนที่เคยมาใช้บริการ · เบอร์ปิดบัง", st.status === 200 && isDeepStrictEqual(ids(st), [memA, memVisit].sort()) && st.body.data.total === 2 && clean(st) && !st.text.includes(phone(1)), "2 คน", sum(st));
    chk("1.2", "ไม่มีคีย์ member.* เลย → 403 · เจ้าของเห็นครบ 3 คน", denied(no, 403) && denied(kb, 403) && ids(own).length === 3, "403/403/3", [sum(no), sum(kb), ids(own).length]);
    const br = await app(stamper, "GET", `/members/brief?ids=${memA},${memFar},${memX}`);
    chk("1.3", "brief: ได้เฉพาะคนที่มองเห็น", br.status === 200 && isDeepStrictEqual(ids(br), [memA]) && clean(br), "memA", sum(br));
    const bad: string[] = [];
    for (const id of [memFar, memX, `c${rand}ghost`]) for (const p of [`/members/${id}`, `/members/${id}/wallet`, `/members/${id}/stamps`]) {
      const r = await app(staffA, "GET", p);
      if (!denied(r, 404, "not_found")) bad.push(`${p}: ${sum(r)}`);
    }
    chk("1.4", "โปรไฟล์ · กระเป๋าสิทธิ์ · ตราสะสม ของสาขา ข / ร้านอื่น / ไม่มีจริง → 404", bad.length === 0, "404", bad);
  }

  // ═══ 2 กระเป๋าสิทธิ์ ═══
  await cool();
  const redA = await redeem(S.key, memA, rwAny);
  const redFar = await redeem(S.key, memFar, rwAny);
  const redVisit = await redeem(S.key, memVisit, rwAny, UA); // รอบ 16: ลูกค้าสังกัด ข ที่แลกที่สาขา ก — ใบเป็นของสาขาที่แลก คนสาขา ก จึงเห็นในรอรับ/ส่งมอบ/ยกเลิกได้ (เดิมได้เพราะ "เคยแวะ")
  const redX = await redeem(X.key, memX, rwX);
  {
    const [o, r, f, v, n] = [await app(owner, "GET", `/members/${memA}/wallet`), await app(reader, "GET", `/members/${memA}/wallet`), await app(fulfiller, "GET", `/members/${memA}/wallet`), await app(staffA, "GET", `/members/${memVisit}/wallet`), await app(nobody, "GET", `/members/${memA}/wallet`)];
    const d = o.body?.data;
    chk("2.1", "เจ้าของเห็นยอดแต้มจริง + รางวัลรอรับพร้อมรหัส", o.status === 200 && d?.points?.balance === (await balance(memA)) && d.rewardsPending?.[0]?.redemptionId === redA.id && d.rewardsPending[0].qrCode === redA.qr, "ตรงฐาน", sum(o));
    chk("2.2", "ไม่มีโค้ด voucher ในคำตอบของใครเลย (หน้าเว็บไม่แสดง)", [o, r, f].every((x) => x.status === 200 && x.body.data.vouchers?.length === 1 && !x.text.includes(vCode)), "ไม่มี", [sum(o), sum(r)]);
    chk("2.3", "ไม่มีสิทธิ์ส่งมอบ → รหัสรับของเป็น null · มีสิทธิ์ → เห็น", r.body?.data?.rewardsPending?.[0]?.qrCode === null && !r.text.includes(redA.qr) && f.body?.data?.rewardsPending?.[0]?.qrCode === redA.qr, "null/เห็น", [r.body?.data?.rewardsPending, f.body?.data?.rewardsPending]);
    chk("2.4", "ช่องในคำตอบ = รายการที่ตกลงเท่านั้น", keysOf(d) === "can coupons giftCards points rewardsPending stamps tierBenefits vouchers" && keysOf(d?.vouchers?.[0]) === "expiresAt id kind minSatang name status value" && keysOf(d?.rewardsPending?.[0]) === "expiresAt qrCode redemptionId rewardName", "allowlist", [keysOf(d), keysOf(d?.vouchers?.[0])]);
    chk("2.5", "คนที่เคยมาใช้บริการที่สาขา ก (บ้านอยู่ ข) เห็นได้ · ไม่มีสิทธิ์สมาชิก → 403", v.status === 200 && denied(n, 403), "200/403", [sum(v), sum(n)]);
  }

  // ═══ 3 บัตรสะสมตรา + ความคืบหน้า ═══
  {
    const [st, n] = [await app(stamper, "GET", "/stamps/cards"), await app(nobody, "GET", "/stamps/cards")];
    const items = (st.body?.data?.items ?? []) as Any[];
    const pin = items.find((c) => c.id === cardPin);
    chk("3.1", "พนักงานประทับตราเห็นรายการบัตร (เท่าจอเดิม) · รู้ว่าใบไหนต้องใช้ PIN แต่ไม่เห็นเลข PIN", st.status === 200 && items.length === 5 && pin?.pinRequired === true && pin.ruleConfig?.staffPin === null && !st.text.includes(PIN) && !items.some((c) => c.id === cardX), "5 ใบ", sum(st));
    const p = await app(stamper, "GET", `/members/${memA}/stamps`);
    chk("3.2", "ความคืบหน้าของสมาชิกที่เห็นได้ · ไม่มีสิทธิ์ → 403", p.status === 200 && (p.body.data.items as Any[]).some((c) => c.cardId === cardPin && c.stamps === 0) && denied(n, 403), "200/403", [sum(p), sum(n)]);
  }

  // ═══ 4 ประทับตรา ═══
  await cool();
  {
    const add = (w: Who, m: string, body: Any, idem?: string) => app(w, "POST", `/members/${m}/stamps`, body, idem);
    const s0 = await snap();
    const [rd, no] = [await add(reader, memA, { cardId: cardFree }), await add(nobody, memA, { cardId: cardFree })];
    chk("4.1", "ไม่มีสิทธิ์ประทับ → 403", denied(rd, 403, "scope_missing") && denied(no, 403), "403", [sum(rd), sum(no)]);
    const bad: string[] = [];
    for (const m of [memFar, memX, `c${rand}ghost`]) {
      const r = await add(stamper, m, { cardId: cardFree });
      if (!denied(r, 404, "not_found")) bad.push(`${m}: ${sum(r)}`);
    }
    const alienCard = await add(stamper, memA, { cardId: cardX });
    if (!denied(alienCard, 404)) bad.push(`การ์ดร้านอื่น: ${sum(alienCard)}`);
    const alienUnit = [await add(stamper, memA, { cardId: cardFree, unitId: UB }), await add(owner, memA, { cardId: cardFree, unitId: X.units[0] })];
    if (!alienUnit.every((r) => denied(r, 404))) bad.push(`สาขาที่ไม่ได้ดูแล/ร้านอื่น: ${alienUnit.map(sum)}`);
    chk("4.2", "สมาชิกสาขา ข · ร้านอื่น · การ์ดร้านอื่น · สาขาที่ไม่ได้ดูแล → 404", bad.length === 0, "404", bad);
    const cnt = [await add(stamper, memA, { cardId: cardFree, count: 5 }), await add(owner, memA, { cardId: cardFree, count: 20 })];
    chk("4.3", "ส่ง count มา → 422 (ครั้งละ 1 ดวงเท่าจอเดิม)", cnt.every((r) => denied(r, 422, "validation")), "422", cnt.map(sum));
    const K = `${TAG}-pin-1`;
    const np = [await add(stamper, memA, { cardId: cardPin }, K), await add(owner, memA, { cardId: cardPin }), await add(stamper, memA, { cardId: cardPin, byPin: "ab" })];
    chk("4.4", "ใบที่ตั้ง PIN: ไม่ส่ง PIN / ไม่ใช่ตัวเลข → 409 pin_required (เจ้าของก็เช่นกัน)", np.every((r) => denied(r, 409, "state_conflict") && r.body.error.hint === "pin_required"), "409", np.map(sum));
    const wrong = await add(stamper, memA, { cardId: cardPin, byPin: "9999" }, K);
    chk("4.5", "PIN ผิด → 409 pin_incorrect · ไม่บอกเลขจริง", denied(wrong, 409, "state_conflict") && wrong.body.error.hint === "pin_incorrect" && !wrong.text.includes(PIN), "409", sum(wrong));
    chk("4.6", "ที่ปฏิเสธทั้งหมดไม่มีแถวเปลี่ยน", (await snap()) === s0, s0.slice(0, 80), (await snap()).slice(0, 80));
    const ok1 = await add(stamper, memA, { cardId: cardPin, byPin: PIN }, K);
    const again = await add(stamper, memA, { cardId: cardPin, byPin: PIN }, K);
    const ev = ok1.body?.data?.eventId ? await P.stampEvent.findUnique({ where: { id: ok1.body.data.eventId } }) : null;
    chk("4.7", "PIN ถูก (รหัสกันซ้ำเดิมใช้ต่อได้) → ประทับ 1 ดวง · ส่งซ้ำรหัสเดิม = ผลเดียว · บันทึกคน + สาขาของคนนั้น", ok1.status === 200 && again.status === 200 && again.body.data.eventId === ok1.body.data.eventId && (await stampsOf(memA, cardPin)) === 1 && ev?.byUserId === stamper.userId && ev.unitId === UA && ev.count === 1, "1 ดวง", [sum(ok1), sum(again), ev]);
    const [free, unit, visit, own] = [await add(stamper, memA, { cardId: cardFree }), await add(stamper, memA, { cardId: cardUnit }), await add(stamper, memVisit, { cardId: cardFree }), await add(owner, memFar, { cardId: cardFree, unitId: UB })];
    chk("4.8", "ใบไม่ตั้ง PIN ประทับได้เลย · ใบเฉพาะสาขา ก ใช้สาขาของพนักงานเอง · เจ้าของประทับข้ามสาขาได้", free.status === 200 && unit.status === 200 && own.status === 200, "200", [sum(free), sum(unit), sum(own)]);
    chk("4.9", "คนบ้านสาขา ข ที่เคยมาสาขา ก: ผลเท่าจอเดิม (ชั้นบริการไม่ให้พนักงานคนละสาขาหลักประทับ → 404)", denied(visit, 404), "404", sum(visit), "MAJOR");
    const closed = await add(stamper, memA, { cardId: cardClosedToStaff, byPin: PIN });
    chk("4.10", "ใบที่ไม่ให้พนักงานประทับ → 409", denied(closed, 409), "409", sum(closed));
    // ครบใบ = จ่ายรางวัลครั้งเดียว
    const b0 = await balance(memA);
    const rs = [await add(staffA, memA, { cardId: cardShort }), await add(staffA, memA, { cardId: cardShort }), await add(staffA, memA, { cardId: cardShort }, `${TAG}-last`), await add(staffA, memA, { cardId: cardShort }, `${TAG}-last`)];
    chk("4.11", "ครบใบ (3/3) → completed + รางวัล 5 แต้มครั้งเดียว แม้ส่งดวงสุดท้ายซ้ำ", rs[2]!.body?.data?.completed === true && isDeepStrictEqual(rs[3]!.body?.data, rs[2]!.body?.data) && (await balance(memA)) === b0 + 5, "+5", [rs.map(sum), await balance(memA), b0]);

    // เดา PIN
    await cool();
    const mk = await person("guesser", "STAFF", ["member.loyalty.stamp"], [UA]);
    const tries: number[] = [];
    for (let i = 0; i < 6; i++) tries.push((await add(mk, memA, { cardId: cardPin, byPin: String(1000 + i) })).status);
    const locked = await add(mk, memA, { cardId: cardPin, byPin: PIN });
    const old = await fire((req) => oldStamp.POST(req), "http://x/api/mobile/member/stamp", "POST", { authorization: `Bearer ${mk.tok}`, "x-tenant-id": S.t }, {}, { customerId: memA, cardId: cardPin, pin: PIN, requestId: `${TAG}-old-1`.replace(/[^A-Za-z0-9_-]/g, "") });
    chk("4.12", "เดา PIN ผิด 5 ครั้ง → ครั้งต่อไป 429 แม้ PIN ถูก · จอเดิมนับถังเดียวกัน", isDeepStrictEqual(tries, [409, 409, 409, 409, 409, 429]) && denied(locked, 429, "rate_limited") && old.status === 400 && (await stampsOf(memA, cardPin)) === 1, "409×5 429", [tries, sum(locked), sum(old)]);
    await cool();
    const race = await person("racer", "STAFF", ["member.loyalty.stamp"], [UA]);
    const par = await Promise.all(Array.from({ length: 12 }, (_, i) => add(race, memA, { cardId: cardPin, byPin: String(2000 + i) })));
    chk("4.13", "ยิงเดา PIN พร้อมกัน 12 ครั้ง ได้ลองจริงไม่เกิน 5", par.filter((r) => r.status === 409).length === 5 && par.filter((r) => r.status === 429).length === 7, "5/7", par.map((r) => r.status));
  }

  // ═══ 5 ยกเลิกตรา ═══
  await cool();
  {
    const evA = must(await api(S.key, "POST", `/members/${memA}/stamps`, { cardId: cardFree }), "stamp A").eventId as string;
    const evFar = must(await api(S.key, "POST", `/members/${memFar}/stamps`, { cardId: cardFree }), "stamp far").eventId as string;
    const evX = must(await api(X.key, "POST", `/members/${memX}/stamps`, { cardId: cardX }), "stamp X").eventId as string;
    // ระบบสมาชิกที่สองในร้านเดียวกัน — id เหตุการณ์ของอีกระบบต้องมองไม่เห็นจากระบบนี้
    const sys2 = (await createSystem(S.t, "MEMBER", `สมาชิกสอง ${rand}`)).id as string;
    const card2 = await P.stampCard.create({ data: { tenantId: S.t, systemId: sys2, name: "ระบบสอง", slots: 5, ruleKind: "MANUAL", ruleConfig: {}, rewardKind: "POINTS", rewardConfig: {} } });
    const cus2 = await P.customer.create({ data: { tenantId: S.t, memberSystemId: sys2, name: FAR, memberCode: `Z${rand}`, status: "ACTIVE" } });
    const prog2 = await P.stampCardProgress.create({ data: { tenantId: S.t, cardId: card2.id, customerId: cus2.id, stamps: 1 } });
    const ev2 = (await P.stampEvent.create({ data: { tenantId: S.t, progressId: prog2.id, type: "ADD", count: 1, idempotencyKey: `${TAG}-e2` } })).id as string;
    const s0 = await snap();
    const v = (w: Who, id: string, idem?: string) => app(w, "POST", `/stamps/events/${id}/void`, {}, idem);
    const [noMgr, ...hidden] = [await v(stamper, evA), await v(mgrA, evFar), await v(staffA, evFar), await v(owner, evX), await v(owner, ev2), await v(owner, `c${rand}ghost`)];
    chk("5.1", "มีแค่สิทธิ์ประทับ ยกเลิกตราที่คนอื่นประทับ → 403", denied(noMgr!, 403, "scope_missing"), "403", sum(noMgr!));
    chk("5.2", "เหตุการณ์ตราของสาขา ข · ร้านอื่น · ระบบสมาชิกอื่น · ไม่มีจริง → 404 ข้อความเดียวกัน", hidden.every((r) => denied(r, 404, "not_found")) && new Set(hidden.map((r) => r.body?.error?.message_th)).size === 1, "404", hidden.map(sum));
    chk("5.3", "ไม่มีแถวเปลี่ยน", (await snap()) === s0, "เท่าเดิม", "เปลี่ยน");
    const n0 = await stampsOf(memA, cardFree);
    const [a, b] = [await v(mgrA, evA, `${TAG}-v1`), await v(mgrA, evA, `${TAG}-v1`)];
    const twice = await v(mgrA, evA);
    chk("5.4", "ผู้จัดการสาขา ก ยกเลิกได้ · ส่งซ้ำรหัสเดิม = ผลเดียว · รหัสใหม่ → 409", a.status === 200 && b.status === 200 && (await stampsOf(memA, cardFree)) === n0 - 1 && denied(twice, 409), "−1", [sum(a), sum(b), sum(twice), n0]);

    // ยกเลิกตราของตัวเอง
    await cool();
    const mv = await mkMember(S.key, `ย้อน${rand}`, UA, 31);
    const card = await mkCard(S.key, "ย้อนกลับ");
    const add = (w: Who, c = card) => app(w, "POST", `/members/${mv}/stamps`, { cardId: c });
    const other = await person("stamper2", "STAFF", ["member.loyalty.stamp"], [UA]);
    const t0 = Date.now();
    const mine = await add(stamper);
    const left = Date.parse(mine.body?.data?.undoUntil ?? "") - t0;
    chk("5.5", "ประทับแล้วได้ undoUntil = 2 นาทีข้างหน้า", mine.status === 200 && left > 115_000 && left < 135_000, "~120 วิ", [sum(mine), left]);
    const id = mine.body?.data?.eventId as string;
    const [byOther, own, ownAgain] = [await v(other, id), await v(stamper, id), await v(stamper, id)];
    chk("5.6", "คนประทับด้วยกันแต่ไม่ใช่ตราตัวเอง → 403 · เจ้าของตรายกเลิกได้ · ซ้ำ → 409", denied(byOther, 403, "scope_missing") && own.body?.data?.voided === 1 && denied(ownAgain, 409) && (await stampsOf(mv, card)) === 0, "403/1/409", [sum(byOther), sum(own), sum(ownAgain)]);
    const old = (await add(stamper)).body?.data?.eventId as string;
    await P.stampEvent.update({ where: { id: old }, data: { createdAt: new Date(Date.now() - 121_000) } });
    const late = await v(stamper, old);
    chk("5.7", "เลย 2 นาที → 403 ตรายังอยู่ · ผู้จัดการยังยกเลิกได้", denied(late, 403, "scope_missing") && (await stampsOf(mv, card)) === 1 && (await v(mgrA, old)).status === 200, "403", sum(late));
    const lost = (await add(stamper)).body?.data?.eventId as string;
    await P.membership.updateMany({ where: { userId: stamper.userId }, data: { permissions: { "member.loyalty.read": true } } });
    const noPerm = await v(stamper, lost);
    await P.membership.updateMany({ where: { userId: stamper.userId }, data: { permissions: { "member.loyalty.stamp": true } } });
    chk("5.8", "ถูกถอนสิทธิ์ประทับแล้ว ยกเลิกตราตัวเองไม่ได้", denied(noPerm, 403, "scope_missing"), "403", sum(noPerm));
    const c3 = await mkCard(S.key, "ครบแล้วย้อน", { slots: 3 });
    await add(stamper, c3); await add(stamper, c3);
    const full = await add(stamper, c3);
    const b1 = await balance(mv);
    const paid = await v(stamper, full.body?.data?.eventId);
    chk("5.9", "ตราที่ทำให้ครบใบ: undoUntil null · ยกเลิก → 409 รางวัลไม่ขยับ", full.body?.data?.completed === true && full.body.data.undoUntil === null && denied(paid, 409, "state_conflict") && (await balance(mv)) === b1, "null/409", [sum(full), sum(paid)]);
    await cool();
    const evs = (await add(mgrA)).body?.data?.eventId as string;
    const many = await Promise.all(Array.from({ length: 5 }, () => v(mgrA, evs)));
    chk("5.10", "ยกเลิกตราเดียวพร้อมกัน 5 → สำเร็จ 1 ที่เหลือ 409", many.filter((x) => x.status === 200).length === 1 && many.filter((x) => x.status === 409).length === 4, "1/4", many.map(sum));
  }

  // ═══ 6 คิดแต้มที่จะได้ ═══
  {
    const q = (w: Who, customerId: string, unitId?: string) => app(w, "POST", "/points/quote-earn", { customerId, cart: { netSatang: 100_000, lines: [], ...(unitId ? { unitId } : {}) } });
    const [ok, own, st] = [await q(staffA, memA), await q(owner, memFar), await q(stamper, memA)];
    chk("6.1", "คิดแต้มจากยอด 1,000 บาท = 40 แต้ม (เซิร์ฟเวอร์คิด)", ok.body?.data?.points === 40 && own.body?.data?.points === 40, "40", [sum(ok), sum(own)]);
    const bad = [await q(staffA, memFar), await q(staffA, memX), await q(owner, memX), await q(staffA, `c${rand}ghost`), await q(staffA, memA, UB), await q(owner, memA, X.units[0])];
    chk("6.2", "สมาชิกสาขา ข · ร้านอื่น · ไม่มีจริง · สาขาที่ไม่ได้ดูแล → 404 · ไม่มีสิทธิ์ดูแต้ม → 403", bad.every((r) => denied(r, 404)) && denied(st, 403), "404/403", [...bad.map(sum), sum(st)]);
  }

  // ═══ 7 ให้แต้มจากยอดซื้อ ═══
  await cool();
  {
    const ep = (w: Who, m: string, amountSatang: unknown, x: Any = {}, idem?: string) => app(w, "POST", `/members/${m}/points/earn-purchase`, { amountSatang, ...x }, idem);
    const settings = (data: Any) => P.pointSettings.update({ where: { tenantId: S.t }, data });
    const s0 = await snap();
    const bad = [await ep(staffA, memFar, 100_000), await ep(mgrA, memFar, 100_000), await ep(staffA, memX, 100_000), await ep(owner, memX, 100_000), await ep(owner, `c${rand}ghost`, 100_000)];
    chk("7.1", "สมาชิกสาขา ข · ร้านอื่น · ไม่มีจริง → 404", bad.every((r) => denied(r, 404, "not_found")), "404", bad.map(sum));
    const no = [await ep(stamper, memA, 100_000), await ep(reader, memA, 100_000), await ep(nobody, memA, 100_000)];
    chk("7.2", "ไม่มี member.point.adjust → 403", no.every((r) => denied(r, 403, "scope_missing")), "403", no.map(sum));
    const shape = [];
    for (const v of [-100, 0, 1.5, 100_000_001, 9e18, "abc", null]) shape.push(await ep(staffA, memA, v));
    shape.push(await ep(staffA, memA, 100_000, { points: 999 }), await ep(staffA, memA, 100_000, { expiresAt: "2099-01-01" }));
    const units = [await ep(staffA, memA, 100_000, { unitId: UB }), await ep(owner, memA, 100_000, { unitId: X.units[0] })];
    const ask = await ep(staffBC, memFar, 100_000);
    chk("7.3", "ยอดติดลบ/ศูนย์/ทศนิยม/เกิน 1 ล้านบาท/ส่งจำนวนแต้มเอง → 422 · สาขาที่ไม่ได้ดูแล → 404 · หลายสาขาไม่บอกสาขา → 422 unitId · ไม่มีแถวเปลี่ยน", shape.every((r) => denied(r, 422, "validation")) && units.every((r) => denied(r, 404)) && denied(ask, 422, "validation") && ask.body.error.details?.[0]?.path === "unitId" && (await snap()) === s0, "422/404", [...shape, ...units, ask].map(sum));
    await cool();
    const b0 = await balance(memA);
    const [c1, c2] = [await ep(staffA, memA, 100_000, { note: "บิลมือ 12" }, `${TAG}-e1`), await ep(staffA, memA, 100_000, { note: "บิลมือ 12" }, `${TAG}-e1`)];
    const led = await P.pointLedger.findFirst({ where: { customerId: memA }, orderBy: { createdAt: "desc" } });
    const lot = led?.lotId ? await P.pointLot.findUnique({ where: { id: led.lotId } }) : null;
    const aud = await P.auditLog.findMany({ where: { tenantId: S.t, action: "member.api.points.earnPurchase" } });
    chk("7.4", "1,000 บาท → +40 ครั้งเดียว · ชนิด EARN + ล็อตมีวันหมดอายุ + สาขาของพนักงาน · audit บอกคน", c1.body?.data?.points === 40 && c1.body.data.capped === false && c1.body.data.balanceAfter === b0 + 40 && isDeepStrictEqual(c1.body.data, c2.body?.data) && (await balance(memA)) === b0 + 40 && led?.type === "EARN" && led.unitId === UA && /บิลมือ 12/.test(led.reason ?? "") && lot?.remaining === 40 && !!lot.expiresAt && aud.length === 1 && aud[0].actorId === staffA.userId && aud[0].targetId === memA, "+40", [sum(c1), sum(c2), led, aud.length]);
    const small = await ep(staffA, memA, 2_499, {}, `${TAG}-small`);
    const small2 = await ep(staffA, memA, 2_500, {}, `${TAG}-small`);
    chk("7.5", "ยอดไม่ถึง 1 แต้ม → 409 below_minimum · แก้ยอดแล้วส่งรหัสเดิมได้", denied(small, 409, "state_conflict") && small.body.error.hint === "below_minimum" && small2.body?.data?.points === 1, "409", [sum(small), sum(small2)]);

    // เพดานต่อวัน
    await settings({ dailyCap: 60 });
    const [mc, mr] = [await mkMember(S.key, `เพดาน${rand}`, UA, 41), await mkMember(S.key, `เพดานชน${rand}`, UA, 42)];
    must(await api(S.key, "POST", `/members/${mc}/points/credit`, { points: 400, reason: "ปรับมือไม่นับเพดาน" }), "credit");
    const rounds = [await ep(staffA, mc, 100_000), await ep(staffA, mc, 100_000), await ep(staffA, mc, 100_000)];
    chk("7.6", "เพดานวันละ 60: ทำซ้ำ 3 รอบ → 40 · 20 (capped) · 409 daily_cap · รวม 60", rounds[0]!.body?.data?.points === 40 && rounds[1]!.body?.data?.points === 20 && rounds[1]!.body.data.capped === true && denied(rounds[2]!, 409, "state_conflict") && rounds[2]!.body.error.hint === "daily_cap" && (await balance(mc)) === 460, "40/20/409", rounds.map(sum));
    await cool();
    const par = await Promise.all(Array.from({ length: 6 }, (_, i) => ep(i % 2 ? staffA : mgrA, mr, 100_000)));
    chk("7.7", "ยิงพร้อมกัน 6 → รวมไม่เกินเพดาน 60", (await balance(mr)) === 60 && par.filter((r) => r.status === 200).length === 2 && par.every((r) => r.status === 200 || r.body?.error?.hint === "daily_cap"), "60", [await balance(mr), par.map(sum)]);
    await settings({ dailyCap: null, active: false });
    const off = await ep(staffA, memA, 100_000);
    await settings({ active: true });
    chk("7.8", "ร้านปิดการให้แต้ม → 409 points_off", denied(off, 409, "state_conflict") && off.body.error.hint === "points_off", "409", sum(off));
    await cool();
    const [oNo, oB, bc] = [await ep(owner, memFar, 100_000), await ep(owner, memFar, 100_000, { unitId: UB }), await ep(staffBC, memFar, 100_000, { unitId: UC })];
    const lu = async (r: Res) => (r.body?.data?.ledgerId ? (await P.pointLedger.findUnique({ where: { id: r.body.data.ledgerId } })).unitId : "?");
    chk("7.9", "เจ้าของไม่ส่งสาขา = ไม่ลงสาขา (ไม่เดา) · ส่งสาขา = ลงสาขานั้น · คนหลายสาขาระบุสาขาตัวเองได้", oNo.body?.data?.points === 40 && (await lu(oNo)) === null && (await lu(oB)) === UB && (await lu(bc)) === UC, "null/UB/UC", [sum(oNo), sum(oB), sum(bc)]);
    // ร้านที่สาขาแรกไม่มีระบบแต้ม (WEB-BUGS W15)
    const W = await mkShop("w", ["หนึ่ง", "สอง"], (u) => [u[1]!]);
    const mw = await mkMember(W.key, `หลายสาขา${rand}`, W.units[1]!, 9);
    const wo: Who = { tok: tOwner, tenant: W.t, sys: W.sys.MEMBER };
    const [wa, wk] = [await ep(wo, mw, 100_000), await api(W.key, "POST", `/members/${mw}/points/credit`, { points: 7, reason: "ชดเชย" })];
    chk("7.10", "สาขาแรกไม่มีระบบแต้ม: แอปให้แต้มได้ · REST ของคีย์ตอบ 422 เหมือนเดิม", wa.body?.data?.points === 40 && wk.status === 422 && (await balance(mw)) === 40, "200/422", [sum(wa), sum(wk)], "MAJOR");
    const b1 = await balance(memA);
    const closed = [await app(owner, "POST", `/members/${memA}/points/credit`, { points: 5, reason: "x" }), await app(owner, "POST", `/members/${memA}/points/credit`, { points: 5, reason: "x", expiresAt: "2020-01-01" })];
    chk("7.11", "points.credit ปิดในแอป (รวมที่ส่งวันหมดอายุในอดีต) → 404 แต้มไม่ขยับ", closed.every((r) => denied(r, 404)) && (await balance(memA)) === b1, "404", closed.map(sum));

    // รหัสกันซ้ำ: ข้ามคน / หลังย้ายสาขา / หลังถอนสิทธิ์
    await cool();
    const K = `${TAG}-xperson`;
    const [p1, p2] = [await person("p1", "STAFF", ALL, [UA]), await person("p2", "STAFF", ALL, [UB])];
    const n0 = await balance(memA);
    const [r1, r2] = [await ep(p1, memA, 50_000, {}, K), await ep(p2, memA, 50_000, {}, K)];
    await P.membership.updateMany({ where: { userId: p1.userId }, data: { unitAccess: [UB] } });
    const moved = await ep(p1, memA, 50_000, {}, K);
    await P.membership.updateMany({ where: { userId: p1.userId }, data: { unitAccess: [UA], permissions: { "member.customer.read": true } } });
    const lost = await ep(p1, memA, 50_000, {}, K);
    chk("7.12", "รหัสเดิม: คนสาขา ข → 404 · เจ้าของรหัสถูกย้ายสาขา → 404 · ถูกถอนสิทธิ์ → 403 · แต้มเข้าครั้งเดียว", r1.body?.data?.points === 20 && denied(r2, 404) && denied(moved, 404) && denied(lost, 403) && (await balance(memA)) === n0 + 20, "200/404/404/403", [r1, r2, moved, lost].map(sum));
  }

  // ═══ 8 รายการแลก ═══
  await cool();
  const redFar2 = await redeem(S.key, memFar, rwAny);
  {
    const L = "/rewards/redemptions";
    const [a, o, r, n, st] = [await app(staffA, "GET", L), await app(owner, "GET", L), await app(reader, "GET", L), await app(nobody, "GET", L), await app(stamper, "GET", L)];
    const ids = (x: Res) => (x.body?.data?.items ?? []).map((i: Any) => i.id).sort();
    chk("8.1", "คนสาขา ก: ไม่มีแถว/จำนวน/รหัสของสาขา ข", a.status === 200 && isDeepStrictEqual(ids(a), [redA.id, redVisit.id].sort()) && a.body.data.total === 2 && clean(a) && !a.text.includes(redFar.code), "2 แถว", sum(a));
    const t1 = await app(staffA, "GET", `${L}?take=1`);
    const mA = await app(mgrA, "GET", `${L}?status=PENDING`);
    chk("8.2", "take=1 ได้แถวที่มองเห็นจริง (กรองก่อนตัดจำนวน) · ผู้จัดการจำกัดสาขาก็ถูกกรอง", isDeepStrictEqual(ids(t1), [redVisit.id]) && isDeepStrictEqual(ids(mA), [redA.id, redVisit.id].sort()), "redVisit", [ids(t1), ids(mA)]);
    chk("8.3", "เจ้าของเห็นครบ 4 พร้อมรหัส · ไม่มีของร้านอื่น", ids(o).length === 4 && ids(o).includes(redFar2.id) && o.text.includes(redFar.code) && !o.text.includes(ALIEN) && !ids(o).includes(redX.id), "4", ids(o));
    chk("8.4", "ไม่มีสิทธิ์ส่งมอบ → code null · ไม่มี qrCode ให้ใคร · ช่องตามรายการ", (r.body?.data?.items ?? []).length === 2 && r.body.data.items.every((i: Any) => i.code === null) && !r.text.includes(redA.code) && !o.text.includes(redA.qr) && o.body.data.items.every((i: Any) => keysOf(i).split(" ").every((k) => ["code", "createdAt", "expiresAt", "fulfilledByName", "id", "memberName", "rewardName", "status", "unitName"].includes(k))), "null", sum(r));
    chk("8.5", "ไม่มีสิทธิ์ → 403 (พนักงานประทับตราอย่างเดียวก็เช่นกัน)", denied(n, 403) && denied(st, 403), "403", [sum(n), sum(st)]);
  }

  // ═══ 9 ค้นจากรหัส ═══
  {
    const l = (w: Who, c: string) => app(w, "GET", `/rewards/redemptions/lookup?code=${encodeURIComponent(c)}`);
    const [byQr, byCode, vis] = [await l(staffA, redA.qr), await l(fulfiller, redA.code), await l(staffA, redVisit.code)];
    chk("9.1", "QR / รหัส 6 ตัว → เจอใบ + ชื่อสมาชิก", byQr.body?.data?.redemption?.id === redA.id && byCode.body?.data?.member?.customerId === memA && vis.body?.data?.redemption?.id === redVisit.id, "เจอ", [sum(byQr), sum(byCode)]);
    chk("9.2", "ช่องตามรายการ ไม่มีรหัสในคำตอบ", keysOf(byQr.body?.data) === "member redemption reward" && !byQr.text.includes(redA.qr), "allowlist", keysOf(byQr.body?.data));
    const none = [await l(staffA, redFar.qr), await l(staffA, redFar.code), await l(owner, redX.qr), await l(staffA, "ZZZZZZ")];
    chk("9.3", "สาขา ข · ร้านอื่น · ไม่มีจริง → data null เหมือนกันทุกตัวอักษร (ไม่บอกใบ้ว่ามี)", none.every((r) => r.status === 200 && r.body?.data === null && keysOf(r.body) === keysOf(none[3]!.body) && clean(r)), "null", none.map(sum));
    const no = [await l(reader, redA.qr), await l(stamper, redA.qr)];
    chk("9.4", "ไม่มีสิทธิ์ส่งมอบ → 403", no.every((r) => denied(r, 403, "scope_missing")), "403", no.map(sum));
  }

  // ═══ 10 ส่งมอบ ═══
  await cool();
  {
    const f = (w: Who, id: string, body: Any = {}, idem?: string) => app(w, "POST", `/rewards/redemptions/${id}/fulfil`, body, idem);
    const s0 = await snap();
    const hidden = [await f(staffA, redFar.id), await f(mgrA, redFar.id), await f(owner, redX.id), await f(staffA, `c${rand}ghost`)];
    chk("10.1", "ใบแลกของสาขา ข · ร้านอื่น · ไม่มีจริง → 404 ข้อความเดียวกัน", hidden.every((r) => denied(r, 404, "not_found")) && new Set(hidden.map((r) => r.body?.error?.message_th)).size === 1, "404", hidden.map(sum));
    const unit = [await f(staffA, redA.id, { unitId: UB }), await f(owner, redA.id, { unitId: X.units[0] })];
    const ask = await f(staffBC, redFar.id);
    chk("10.2", "สาขาที่ไม่ได้ดูแล/ร้านอื่น → 404 · ดูแลหลายสาขาแล้วไม่บอกสาขา → 422 ชี้ช่อง unitId", unit.every((r) => denied(r, 404)) && denied(ask, 422, "validation") && ask.body.error.details?.[0]?.path === "unitId", "404/422", [...unit.map(sum), sum(ask)]);
    const no = [await f(reader, redA.id), await f(stamper, redA.id)];
    chk("10.3", "ไม่มีสิทธิ์ส่งมอบ → 403 · ทั้งหมดไม่มีแถวเปลี่ยน", no.every((r) => denied(r, 403, "scope_missing")) && (await snap()) === s0, "403", no.map(sum));
    const onlyB = await redeem(S.key, memVisit, rwOnlyB, UB);
    const wrongBranch = await f(staffA, onlyB.id);
    chk("10.4", "ใบที่แลกที่สาขา ข · พนักงานสาขา ก ส่งมอบไม่ได้ (รอบ 16: ไม่พบ — เดิม 422 เพราะเห็นสมาชิกจาก \"เคยแวะ\")", denied(wrongBranch, 404, "not_found") && (await statusOf(onlyB.id)) === "PENDING", "404", sum(wrongBranch));
    const visitB = await redeem(S.key, memVisit, rwAny);
    const [g1, g2, g3] = [await f(staffA, redA.id, {}, `${TAG}-f1`), await f(staffA, redA.id, {}, `${TAG}-f1`), await f(staffA, redA.id)];
    const row = await P.rewardRedemption.findUnique({ where: { id: redA.id } });
    const evs = await P.outboxEvent.count({ where: { tenantId: S.t, type: "reward.fulfilled", idempotencyKey: `reward.fulfilled#${redA.id}` } });
    chk("10.5", "ส่งมอบได้ · กดซ้ำทั้งรหัสเดิม/ใหม่ = ผลเดียว · บันทึกคน + สาขาของพนักงาน", g1.status === 200 && g2.status === 200 && g3.status === 200 && row.status === "FULFILLED" && row.fulfilledUnitId === UA && row.fulfilledById === staffA.userId && evs === 1 && g1.body.data.already === undefined && g3.body.data.already === true && g3.body.data.fulfilledBy?.name === `คน staff-a ${rand}` && Date.parse(g3.body.data.fulfilledAt) > 0, "ครั้งเดียว + already", [sum(g1), sum(g2), sum(g3), row, evs]);
    const bc = await f(staffBC, visitB.id, { unitId: UC });
    chk("10.6", "ดูแลหลายสาขา ระบุสาขาตัวเอง → 200 บันทึกสาขานั้น", bc.status === 200 && (await P.rewardRedemption.findUnique({ where: { id: visitB.id } })).fulfilledUnitId === UC, "UC", sum(bc));
  }

  // ═══ 11 ยกเลิกการแลก ═══
  {
    const c = (w: Who, id: string, idem?: string) => app(w, "POST", `/rewards/redemptions/${id}/cancel`, { reason: "ลูกค้าเปลี่ยนใจ" }, idem);
    const s0 = await snap();
    const hidden = [await c(staffA, redFar.id), await c(mgrA, redFar.id), await c(owner, redX.id), await c(staffA, `c${rand}ghost`)];
    const no = [await c(reader, redVisit.id), await c(stamper, redVisit.id)];
    const noReason = await app(staffA, "POST", `/rewards/redemptions/${redVisit.id}/cancel`, {});
    chk("11.1", "สาขา ข · ร้านอื่น · ไม่มีจริง → 404 · ไม่มีสิทธิ์ → 403 · ไม่บอกเหตุผล → 422 · ไม่มีแถวเปลี่ยน", hidden.every((r) => denied(r, 404, "not_found")) && no.every((r) => denied(r, 403)) && denied(noReason, 422) && (await snap()) === s0, "404/403/422", [...hidden, ...no, noReason].map(sum));
    const b0 = await balance(memVisit);
    const [a, b, d] = [await c(staffA, redVisit.id, `${TAG}-x1`), await c(staffA, redVisit.id, `${TAG}-x1`), await c(staffA, redVisit.id)];
    chk("11.2", "ยกเลิก → คืน 10 แต้มครั้งเดียว · รหัสเดิมตอบเดิม · รหัสใหม่ = already + จำนวนที่คืนไปแล้ว ไม่คืนซ้ำ", a.body?.data?.refundedPoints === 10 && a.body.data.already === undefined && isDeepStrictEqual(b.body?.data, a.body.data) && d.body?.data?.already === true && d.body.data.refundedPoints === 10 && Date.parse(d.body.data.cancelledAt) > 0 && (await balance(memVisit)) === b0 + 10 && (await statusOf(redVisit.id)) === "CANCELLED", "+10", [sum(a), sum(b), sum(d)]);
    const done = await c(staffA, redA.id);
    chk("11.3", "ส่งมอบแล้วยกเลิกไม่ได้", denied(done, 422), "422", sum(done));
    const gone = await app(staffA, "POST", `/rewards/redemptions/${redVisit.id}/fulfil`, {});
    chk("11.4", "ส่งมอบใบที่ถูกยกเลิกแล้ว → 409 redemption_cancelled", denied(gone, 409, "state_conflict") && gone.body.error.hint === "redemption_cancelled", "409", sum(gone));
    // ส่งมอบชนกับยกเลิก
    const mx = await mkMember(S.key, `ชน${rand}`, UA, 51);
    must(await api(S.key, "POST", `/members/${mx}/points/credit`, { points: 1000, reason: "ตั้งต้น" }), "credit");
    const lies: string[] = [];
    const outs: string[] = [];
    for (let i = 0; i < 16; i++) {
      await cool();
      const rd = await redeem(S.key, mx, rwAny);
      const before = await balance(mx);
      const [fu, ca] = await Promise.all([app(staffA, "POST", `/rewards/redemptions/${rd.id}/fulfil`, {}), app(mgrA, "POST", `/rewards/redemptions/${rd.id}/cancel`, { reason: "ชนกัน" })]);
      const st = await statusOf(rd.id);
      const back = (await balance(mx)) - before;
      outs.push(`f${fu.status} c${ca.status} ${st} +${back}`);
      const okF = fu.status === 200 && ca.status === 422 && st === "FULFILLED" && back === 0;
      const okC = fu.status === 409 && fu.body?.error?.hint === "redemption_cancelled" && ca.body?.data?.refundedPoints === 10 && ca.body.data.already === undefined && st === "CANCELLED" && back === 10;
      if (!okF && !okC) lies.push(`${outs.at(-1)} ${sum(fu)} | ${sum(ca)}`);
    }
    chk("11.5", "ส่งมอบชนยกเลิก 16 รอบ: ผู้ชนะคนเดียว ผู้แพ้ได้คำตอบตามจริง ไม่ได้ทั้งของทั้งแต้ม", lies.length === 0, "0", [lies.slice(0, 4), outs]);
    await cool();
    const rd = await redeem(S.key, mx, rwAny);
    const bx = await balance(mx);
    const cs = await Promise.all(Array.from({ length: 4 }, () => c(staffA, rd.id)));
    chk("11.6", "ยกเลิกพร้อมกัน 4 → คืนครั้งเดียว · ที่แพ้บอก already + จำนวนจริง", cs.every((r) => r.body?.data?.refundedPoints === 10) && cs.filter((r) => !r.body.data.already).length === 1 && (await balance(mx)) === bx + 10, "10", cs.map(sum));
  }

  // ═══ 12 REST ของคีย์เท่าเดิม ═══
  await cool();
  {
    const k = S.key;
    const list = await api(k, "GET", "/rewards/redemptions?take=500");
    const all = await P.rewardRedemption.count({ where: { tenantId: S.t } });
    const row = (list.body?.data?.items ?? []).find((i: Any) => i.id === redFar.id);
    chk("12.1", "คีย์: รายการแลกครบทุกสาขา พร้อม code + qrCode", list.body?.data?.total === all && row?.code === redFar.code && row.qrCode === redFar.qr && row.memberName === FAR, String(all), sum(list));
    const w = await api(k, "GET", `/members/${memA}/wallet`);
    chk("12.2", "คีย์: กระเป๋าสิทธิ์มีโค้ด voucher เหมือนเดิม", w.body?.data?.vouchers?.[0]?.code === vCode && keysOf(w.body.data) === "coupons giftCards paidPlan points rewardsPending stamps tierBenefits vouchers", vCode, sum(w));
    const n0 = await stampsOf(memFar, cardPin);
    const s = await api(k, "POST", `/members/${memFar}/stamps`, { cardId: cardPin, count: 2 });
    const ev = s.body?.data?.eventId ? await P.stampEvent.findUnique({ where: { id: s.body.data.eventId } }) : null;
    chk("12.3", "คีย์: ประทับใบที่ตั้ง PIN ได้โดยไม่ส่ง PIN · count ใช้ได้ · ไม่เติมสาขาให้", s.status === 200 && (await stampsOf(memFar, cardPin)) === n0 + 2 && ev?.unitId === null, "+2", [sum(s), ev?.unitId]);
    const v = await api(k, "POST", `/stamps/events/${s.body?.data?.eventId}/void`, {});
    const lk = await api(k, "GET", `/rewards/redemptions/lookup?code=${redFar.code}`);
    const f = await api(k, "POST", `/rewards/redemptions/${redFar.id}/fulfil`, {});
    const fr = await P.rewardRedemption.findUnique({ where: { id: redFar.id } });
    const c = await api(k, "POST", `/rewards/redemptions/${redFar2.id}/cancel`, { reason: "ทดสอบ" });
    const firstUnit = (await P.appSystemUnit.findMany({ where: { tenantId: S.t, systemId: S.sys.MEMBER }, select: { unitId: true } }))[0].unitId;
    chk("12.4", "คีย์: ยกเลิกตรา · ค้นรหัส · ส่งมอบ (สาขาแรกของระบบ) · ยกเลิกการแลก = เดิม", v.body?.data?.voided === 1 && lk.body?.data?.member?.name === FAR && f.status === 200 && fr.fulfilledUnitId === firstUnit && c.body?.data?.refundedPoints === 10, "เดิม", [sum(v), sum(lk), sum(f), sum(c)]);
    const [f2, c2, fx] = [await api(k, "POST", `/rewards/redemptions/${redFar.id}/fulfil`, {}), await api(k, "POST", `/rewards/redemptions/${redFar2.id}/cancel`, { reason: "ทดสอบ" }), await api(k, "POST", `/rewards/redemptions/${redFar2.id}/fulfil`, {})];
    chk("12.6", "คีย์: ทำซ้ำ = ช่องเพิ่ม already อย่างเดียว (คืน 0 เหมือนเดิม) · ส่งมอบใบที่ยกเลิก 422 เหมือนเดิม", f2.body?.data?.ok === true && f2.body.data.already === true && c2.body?.data?.refundedPoints === 0 && c2.body.data.already === true && fx.status === 422, "เดิม", [sum(f2), sum(c2), sum(fx)]);
    const q = await api(k, "POST", "/points/quote-earn", { customerId: memFar, cart: { netSatang: 100_000, lines: [] } });
    const cards = await api(k, "GET", "/stamps/cards");
    chk("12.5", "คีย์: คิดแต้ม · รายการบัตร = เดิม", q.body?.data?.points === 40 && cards.body?.data?.total === 7, "40/7", [sum(q), cards.body?.data?.total]);
  }

  // ═══ 13 สมัครสมาชิก ═══
  await cool();
  {
    const reg = (w: Who, i: number, x: Any = {}, idem?: string) => app(w, "POST", "/members", { name: `ใหม่${i}${rand}`, phone: phone(i), source: "WALK_IN", ...x }, idem);
    const home = async (r: Res) => (r.body?.data?.customerId ? (await P.customer.findUnique({ where: { id: r.body.data.customerId } })).homeUnitId : "?");
    const one = await reg(staffA, 101);
    const id = one.body?.data?.customerId;
    const [g, q] = [await app(staffA, "GET", `/members/${id}`), await app(staffA, "GET", `/members/search?q=${encodeURIComponent(`ใหม่101${rand}`)}`)];
    chk("13.1", "ดูแลสาขาเดียว ไม่ส่งสาขา → ลงสาขาตัวเอง · เปิดคนนั้นได้ · ค้นเจอ", one.body?.data?.created === true && (await home(one)) === UA && g.status === 200 && q.body?.data?.total === 1, "UA/200/1", [sum(one), sum(g), sum(q)]);
    const c0 = await P.customer.count({ where: { tenantId: S.t } });
    const [many, far, alien, farMulti] = [await reg(staffBC, 102), await reg(staffA, 103, { homeUnitId: UB }), await reg(owner, 104, { homeUnitId: X.units[0] }), await reg(staffBC, 105, { homeUnitId: UA })];
    chk("13.2", "หลายสาขาไม่บอกสาขา → 422 homeUnitId · สาขาที่ไม่ได้ดูแล/ร้านอื่น → 404 · ไม่มีคนใหม่", denied(many, 422, "validation") && many.body.error.details?.[0]?.path === "homeUnitId" && [far, alien, farMulti].every((r) => denied(r, 404)) && (await P.customer.count({ where: { tenantId: S.t } })) === c0, "422/404", [many, far, alien, farMulti].map(sum));
    const [bc, own, ownU] = [await reg(staffBC, 106, { homeUnitId: UC }), await reg(owner, 107), await reg(owner, 108, { homeUnitId: UB })];
    chk("13.3", "หลายสาขาส่งสาขาตัวเอง → ลงสาขานั้น · เจ้าของไม่ส่ง = ไม่มีสาขาหลัก (ไม่เดา) · เจ้าของเลือกได้ทุกสาขา", (await home(bc)) === UC && own.body?.data?.created === true && (await home(own)) === null && (await home(ownU)) === UB, "UC/null/UB", [sum(bc), sum(own), sum(ownU)]);
    const no = [await reg(stamper, 109), await reg(nobody, 110)];
    chk("13.4", "ไม่มีสิทธิ์เพิ่มสมาชิก → 403", no.every((r) => denied(r, 403)), "403", no.map(sum));
    // เบอร์ซ้ำ
    const K = `${TAG}-dup`;
    const hidden = [await reg(staffA, 2, {}, K), await reg(staffA, 2, {}, K), await reg(mgrA, 2)];
    chk("13.5", "เบอร์ซ้ำกับคนที่มองไม่เห็น → 409 duplicate ไม่มีชื่อ/รหัส/แต้ม/id", hidden.every((r) => denied(r, 409, "duplicate") && r.body.error.hint === "member_of_other_branch" && r.body.error.message_th === "เบอร์/อีเมลนี้เป็นสมาชิกอยู่แล้ว ให้ผู้จัดการตรวจ" && !r.text.includes(memFar) && !/xxx|"points"|"name"/.test(r.text)), "409", hidden.map(sum));
    const [seen, all] = [await reg(staffA, 1), await reg(owner, 2)];
    chk("13.6", "ซ้ำกับคนที่มองเห็น → created:false + การ์ดย่อ", seen.body?.data?.created === false && seen.body.data.duplicate?.id === memA && all.body?.data?.duplicate?.id === memFar, "memA/memFar", [sum(seen), cut(all.text, 200)]);
    // ความยินยอม
    await cool();
    const cons = async (r: Res) => (await P.memberConsent.findMany({ where: { customerId: r.body?.data?.customerId ?? "-" }, orderBy: { channel: "asc" } })).map((x: Any) => `${x.channel}:${x.granted}:${x.source}`).join(" ");
    const [yes, off, none] = [await reg(staffA, 111, { marketingConsent: true }), await reg(staffA, 112, { marketingConsent: false }), await reg(staffA, 113)];
    const [cy, co, cn] = [await cons(yes), await cons(off), await cons(none)];
    chk("13.7", "ยินยอมสวิตช์เดียว → ทุกช่องทางที่ร้านใช้ (ยังไม่ต่อไลน์ = ไม่มีไลน์) · ปิด/ไม่ส่ง = ไม่มีแถว", cy === "EMAIL:true:SIGNUP_FORM PUSH:true:SIGNUP_FORM SMS:true:SIGNUP_FORM" && co === "" && cn === "" && (await P.customer.findUnique({ where: { id: yes.body?.data?.customerId ?? "-" } }))?.marketingConsent === true, "EMAIL PUSH SMS", [sum(yes), cy, co, cn]);
    const chat = (await createSystem(S.t, "CHAT", `แชท ${rand}`)).id as string;
    await P.chatChannelConnection.create({ data: { tenantId: S.t, systemId: chat, type: "LINE", displayName: "ไลน์ร้าน", externalAccountId: `U${rand}`, credentials: {}, status: "CONNECTED" } });
    const line = await reg(staffA, 114, { marketingConsent: true, consents: [{ channel: "SMS", granted: false }] });
    chk("13.8", "ต่อไลน์แล้ว → มีไลน์ด้วย · ช่องที่ระบุรายช่องมาชนะสวิตช์รวม", (await cons(line)) === "EMAIL:true:SIGNUP_FORM LINE:true:SIGNUP_FORM PUSH:true:SIGNUP_FORM SMS:false:SIGNUP_FORM", "+LINE", [sum(line), await cons(line)]);
    const k1 = await api(S.key, "POST", "/members", { name: `คีย์${rand}`, phone: phone(115), source: "API" });
    const k2 = await api(S.key, "POST", "/members", { name: "x", phone: phone(2), source: "API" });
    chk("13.9", "คีย์: ไม่ส่งสาขา = ไม่มีสาขาหลัก · เบอร์ซ้ำคืนการ์ดย่อ = เดิม", k1.body?.data?.created === true && (await home(k1)) === null && k2.body?.data?.duplicate?.name === FAR, "เดิม", [sum(k1), cut(k2.text, 200)]);
  }

  // ═══ 14 ประทับพร้อมกัน ═══
  {
    await cool();
    const m = await mkMember(S.key, `พร้อมกัน${rand}`, UA, 61);
    const add = (w: Who, c: string, idem?: string) => app(w, "POST", `/members/${m}/stamps`, { cardId: c }, idem);
    const total = async (c: string) => (await P.stampEvent.aggregate({ where: { progress: { customerId: m, cardId: c }, type: "ADD" }, _sum: { count: true } }))._sum.count ?? 0;
    const bad: string[] = [];
    for (let i = 0; i < 3; i++) {
      const c = await mkCard(S.key, `วันละหนึ่ง ${i}`, { ruleConfig: { perDayMax: 1 } });
      await cool();
      // รอบคี่: มีแถวความคืบหน้าอยู่ก่อนแล้ว · รอบคู่: แข่งสร้างแถวแรก
      if (i % 2) await P.stampCardProgress.create({ data: { tenantId: S.t, cardId: c, customerId: m, stamps: 0 } });
      const rs = await Promise.all(Array.from({ length: 6 }, (_, j) => add(j % 2 ? stamper : staffA, c)));
      if (rs.filter((r) => r.status === 200).length !== 1 || rs.filter((r) => denied(r, 409, "state_conflict")).length !== 5 || (await total(c)) !== 1 || (await stampsOf(m, c)) !== 1) bad.push(`รอบ ${i}: ${rs.map((r) => r.status)} ตรา ${await total(c)}`);
    }
    chk("14.1", "วันละ 1 ดวง ยิงพร้อมกัน 6 (3 รอบ) → ได้ 1 ดวงเสมอ ที่เหลือ 409", bad.length === 0, "1/409×5", bad);
    await cool();
    const c3 = await mkCard(S.key, "ครบพร้อมกัน", { slots: 3 });
    const b0 = await balance(m);
    const rs = await Promise.all(Array.from({ length: 7 }, (_, j) => add(j % 2 ? stamper : staffA, c3)));
    const pr = await P.stampCardProgress.findMany({ where: { customerId: m, cardId: c3 }, orderBy: { cycle: "asc" } });
    chk("14.2", "ใบ 3 ช่อง ยิงพร้อมกัน 7 → ครบ 2 ใบ จ่าย 2 ครั้ง เหลือ 1 ดวงในใบที่สาม · ไม่มี 422/500", rs.every((r) => r.status === 200) && rs.filter((r) => r.body.data.completed).length === 2 && (await balance(m)) === b0 + 10 && (await total(c3)) === 7 && isDeepStrictEqual(pr.map((p: Any) => p.stamps), [3, 3, 1]), "3,3,1", [rs.map(sum), pr.map((p: Any) => p.stamps), (await balance(m)) - b0]);
    await cool();
    const c4 = await mkCard(S.key, "ประทับชนย้อน");
    let drift = 0;
    for (let i = 0; i < 6; i++) {
      await cool();
      const ev = must(await add(mgrA, c4), "seed").eventId;
      const n0 = await stampsOf(m, c4);
      const [a, v] = await Promise.all([add(staffA, c4), app(mgrA, "POST", `/stamps/events/${ev}/void`, {})]);
      if (a.status !== 200 || v.status !== 200 || (await stampsOf(m, c4)) !== n0) drift++;
    }
    chk("14.3", "ประทับชนกับยกเลิกตราอื่นในใบเดียวกัน 6 รอบ → ยอดบนใบไม่เพี้ยน", drift === 0, "0", drift);
  }

  // ═══ 16 สาขาที่ทำรายการได้ ═══
  {
    await cool();
    const u = async (w: Who) => await app(w, "GET", "/units/mine");
    const ids = (r: Res) => (r.body?.data?.items ?? []).map((x: Any) => x.id).sort();
    const loose = await mkUnit(S.t, "ไม่ผูก"); // สาขาของร้านที่ไม่ได้ผูกกับระบบสมาชิกนี้
    const [a, bc, o, m, st, n, kb] = [await u(staffA), await u(staffBC), await u(owner), await u(mgr), await u(stamper), await u(nobody), await u(kanbanOnly)];
    chk("16.1", "จำกัดสาขา = เฉพาะที่ดูแล · เจ้าของ/คนเห็นทั้งร้าน = ทุกสาขาของระบบสมาชิก (ไม่มีสาขาที่ไม่ผูก/ร้านอื่น)", isDeepStrictEqual(ids(a), [UA]) && a.body.data.scoped === true && isDeepStrictEqual(ids(st), [UA]) && isDeepStrictEqual(ids(bc), [UB, UC].sort()) && isDeepStrictEqual(ids(o), [UA, UB, UC].sort()) && o.body.data.scoped === false && isDeepStrictEqual(ids(m), ids(o)) && !ids(o).includes(loose), "ตามสิทธิ์", [a, bc, o, m, st].map(sum));
    chk("16.2", "ช่อง = id + name เท่านั้น · ไม่มีสิทธิ์สมาชิก → 403", keysOf(a.body?.data?.items?.[0]) === "id name" && a.body.data.items[0].name === `สาขา a-ก ${rand}` && denied(n, 403) && denied(kb, 403), "id name", [sum(a), sum(n), sum(kb)]);
  }

  // ═══ 17 สวิตช์เห็นสมาชิกข้ามสาขา ═══
  {
    const V = "/settings/visibility";
    const ids = (r: Res) => (r.body?.data?.items ?? []).map((i: Any) => i.id);
    const q = encodeURIComponent(FAR);
    const card = await mkCard(S.key, "ข้ามสาขา");
    /** ผลของคนสาขา ก ต่อสมาชิกสาขา ข ในทุกทาง */
    const probe = async () => {
      await cool();
      const [search, get, wallet, prog, reds, lk, brief] = [await app(staffA, "GET", `/members/search?q=${q}`), await app(staffA, "GET", `/members/${memFar}`), await app(staffA, "GET", `/members/${memFar}/wallet`), await app(staffA, "GET", `/members/${memFar}/stamps`), await app(staffA, "GET", "/rewards/redemptions"), await app(staffA, "GET", `/rewards/redemptions/lookup?code=${redFar.code}`), await app(staffA, "GET", `/members/brief?ids=${memFar}`)];
      const [st, ep, dup, seg] = [await app(staffA, "POST", `/members/${memFar}/stamps`, { cardId: card }), await app(staffA, "POST", `/members/${memFar}/points/earn-purchase`, { amountSatang: 100_000 }), await app(staffA, "POST", "/members", { name: "ซ้ำ", phone: phone(2), source: "WALK_IN" }), await app(staffA, "GET", `/members?unit=${UB}`)];
      return { search, get, wallet, prog, reds, lk, brief, st, ep, dup, seg };
    };
    const allHidden = (p: Awaited<ReturnType<typeof probe>>) => ids(p.search).length === 0 && denied(p.get, 404) && denied(p.wallet, 404) && denied(p.prog, 404) && !ids(p.reds).includes(redFar.id) && p.reds.status === 200 && p.lk.body?.data === null && ids(p.brief).length === 0 && denied(p.st, 404) && denied(p.ep, 404) && denied(p.dup, 409, "duplicate") && !ids(p.seg).includes(memFar) && Object.values(p).every(clean);
    const outline = (p: Any) => Object.entries(p).map(([k, r]) => `${k}=${sum(r as Res).slice(0, 70)}`);
    const before = await app(staffA, "GET", V);
    const p0 = await probe();
    chk("17.1", "ค่าเริ่มต้นปิด · ทุกทาง (ค้น · โปรไฟล์ · กระเป๋า · ตรา · รายการแลก · ค้นรหัส · ประทับ · ให้แต้ม · เบอร์ซ้ำ) มองไม่เห็นเหมือนเดิม", before.body?.data?.allBranches === false && allHidden(p0), "ปิด/404", [sum(before), ...outline(p0)]);
    // ตั้งค่า
    const set = (k: Any, body: Any) => api(k, "PUT", V, body);
    const viaApp = await app(owner, "PUT", V, { confirm: true, reason: "เปิดให้ทุกสาขา", allBranches: true });
    const kOp = await ak.createApiKey({ tenantId: S.t }, "QC M5A operate", { scopes: expandBundles(["member-operate"]), systemId: S.sys.MEMBER, createdById: uOwner });
    KEY_IDS.push(kOp.id);
    const weak = await set({ raw: kOp.rawKey, sys: S.sys.MEMBER }, { confirm: true, reason: "เปิดให้ทุกสาขา", allBranches: true });
    const noConfirm = await set(S.key, { allBranches: true, reason: "เปิดให้ทุกสาขา" });
    const notBool = await set(S.key, { confirm: true, allBranches: "yes", reason: "เปิดให้ทุกสาขา" });
    chk("17.2", "ตั้งค่า: แอปยังไม่เปิด (404) · คีย์ที่ไม่มี member.privacy.manage → 403 · ไม่ยืนยัน → 409 · ค่าไม่ใช่ตรรกะ → 422 · ค่ายังปิด", denied(viaApp, 404) && denied(weak, 403) && denied(noConfirm, 409, "confirm_required") && denied(notBool, 422) && (await app(staffA, "GET", V)).body?.data?.allBranches === false, "404/403/409/422", [viaApp, weak, noConfirm, notBool].map(sum));
    const vis = (await import("@/lib/modules/member/visibility" as string).catch(() => null)) as Any;
    const refused = await vis?.setSeesAllBranches({ tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: mgr.userId }, { userId: mgr.userId, role: "MANAGER", unitAccess: ["*"], permissions: {} }, true).then(() => "ผ่าน", (e: Any) => e.status);
    chk("17.3", "ผู้จัดการที่ไม่ได้รับ member.privacy.manage ตั้งไม่ได้ (ชั้นบริการ)", refused === 403, "403", String(refused));
    await P.appSystem.update({ where: { id: S.sys.MEMBER }, data: { settings: { keep: 1, member: { privacy: { autoEraseYears: 3 }, notifications: { respectConsent: true } } } } });
    const on = await set(S.key, { confirm: true, reason: "เปิดให้ทุกสาขา", allBranches: true });
    const saved = (await P.appSystem.findUnique({ where: { id: S.sys.MEMBER } })).settings;
    const aud = await P.auditLog.findFirst({ where: { tenantId: S.t, action: "member.visibility.all_branches" }, orderBy: { createdAt: "desc" } });
    chk("17.4", "เปิดได้ · ค่าตั้งอื่นในก้อนเดียวกันอยู่ครบ · audit ค่าเดิม→ใหม่", on.body?.data?.allBranches === true && saved.keep === 1 && saved.member.privacy.autoEraseYears === 3 && saved.member.notifications.respectConsent === true && aud?.before?.allBranches === false && aud?.after?.allBranches === true, "เปิด", [sum(on), saved, aud]);
    const p1 = await probe();
    const ev = p1.st.body?.data?.eventId ? await P.stampEvent.findUnique({ where: { id: p1.st.body.data.eventId } }) : null;
    const lg = p1.ep.body?.data?.ledgerId ? await P.pointLedger.findUnique({ where: { id: p1.ep.body.data.ledgerId } }) : null;
    chk("17.5", "เปิด → คนสาขา ก เห็นและทำรายการกับสมาชิกสาขา ข ได้ทุกทาง", ids(p1.search).includes(memFar) && [p1.get, p1.wallet, p1.prog, p1.st, p1.ep].every((r) => r.status === 200) && ids(p1.reds).includes(redFar.id) && p1.lk.body?.data?.member?.customerId === memFar && ids(p1.brief).includes(memFar) && p1.dup.body?.data?.duplicate?.id === memFar && ids(p1.seg).includes(memFar), "200", outline(p1));
    chk("17.6", "รายการยังลงสาขาของพนักงาน (ก) ไม่ใช่สาขาของสมาชิก", ev?.unitId === UA && lg?.unitId === UA, "UA", [ev?.unitId, lg?.unitId]);
    const still = [await app(staffA, "POST", `/members/${memFar}/stamps`, { cardId: card, unitId: UB }), await app(staffA, "POST", `/members/${memFar}/points/earn-purchase`, { amountSatang: 100_000, unitId: UB }), await app(staffA, "GET", `/members/${memX}`)];
    const mine = await app(staffA, "GET", "/units/mine");
    chk("17.7", "เปิดแล้วก็ยังลงสาขาที่ไม่ได้ดูแลไม่ได้ · ร้านอื่นยัง 404 · สาขาที่ทำรายการได้ไม่เพิ่ม", still.every((r) => denied(r, 404)) && isDeepStrictEqual(ids(mine), [UA]), "404/UA", [...still.map(sum), sum(mine)]);
    const other = await app({ ...staffA, sys: X.sys.MEMBER }, "GET", `/members/${memX}`);
    const no = [await app(nobody, "GET", `/members/${memFar}`), await app(reader, "POST", `/members/${memFar}/stamps`, { cardId: card })];
    chk("17.8", "เปิดแล้วไม่ให้สิทธิ์เพิ่ม: คนไม่มีคีย์สมาชิก 403 · ไม่มีสิทธิ์ประทับ 403 · ระบบของร้านอื่นเข้าไม่ได้", no.every((r) => denied(r, 403)) && other.status >= 400 && clean(other), "403", [...no.map(sum), sum(other)]);
    const back = await set(S.key, { confirm: true, reason: "ปิดกลับตามเดิม", allBranches: false });
    const p2 = await probe();
    chk("17.9", "ปิดกลับ → มองไม่เห็นเหมือนก่อนเปิดทุกทาง", back.body?.data?.allBranches === false && allHidden(p2), "404", [sum(back), ...outline(p2)]);
  }
  const uid = () => `${rand}${++seq}`;
  const grant = async (t: string, sys: string, role: string, unitAccess: string[], keys = ALL): Promise<Who & { userId: string }> => {
    const userId = await mkUser(`g${++seq}`);
    await P.membership.create({ data: { userId, tenantId: t, role, permissions: Object.fromEntries(keys.map((k) => [k, true])), unitAccess, acceptedAt: new Date() } });
    return { tok: await tokenOf(userId), tenant: t, sys, userId };
  };
  const earn = (w: Who, m: string, amountSatang: number, x: Any = {}, idem?: string) => app(w, "POST", `/members/${m}/points/earn-purchase`, { amountSatang, ...x }, idem);
  const MILLION = 100_000_000; // 1 ล้านบาท = 40,000 แต้ม (เพดานปรับแต้มของร้านทดสอบ 500)

  // ═══ 18 ให้แต้มจากยอดซื้อเกินเพดานปรับแต้ม ═══
  {
    await cool();
    const point = (await import("@/lib/modules/point")) as Any;
    const approval = (await import("@/lib/modules/approval/service")) as Any;
    const reqs = () => P.pointAdjustRequest.count({ where: { tenantId: S.t } });
    const m = await mkMember(S.key, `เกินเพดาน${rand}`, UA, 201);
    const [sOk, sOver, mOver, oOver] = [await earn(staffA, m, 1_250_000), await earn(staffA, m, 1_252_500, {}, `${TAG}-ov`), await earn(mgrA, m, MILLION), await earn(owner, m, MILLION)];
    chk("18.1", "ไม่มีสายอนุมัติ: พนักงานพอดีเพดาน 500 ได้ทันที · 501 → 409 over_limit · ผู้จัดการ/เจ้าของเกินได้ทันที", sOk.body?.data?.points === 500 && denied(sOver, 409, "state_conflict") && sOver.body.error.hint === "over_limit" && sOver.body.error.message_th === "ยอดนี้ให้แต้มเกินเพดานของคุณ ให้ผู้จัดการทำรายการ" && mOver.body?.data?.points === 40_000 && oOver.body?.data?.points === 40_000 && (await balance(m)) === 80_500 && (await reqs()) === 0, "500/409/40000/40000", [sOk, sOver, mOver, oOver].map(sum));
    const again = await earn(staffA, m, 1_250_000, {}, `${TAG}-ov`);
    chk("18.2", "ถูกปฏิเสธแล้วลดยอด ส่งรหัสเดิมได้", again.body?.data?.points === 500, "500", sum(again), "MAJOR");

    const pol = await approval.createPolicy({ tenantId: S.t }, { name: "ปรับแต้ม", entityType: "member.point.adjust", steps: [{ order: 1, approverRole: "OWNER" }] });
    const b0 = await balance(m);
    const [pS, pS2, pM, pLow, pO] = [await earn(staffA, m, MILLION, { note: "บิลมือ 77" }, `${TAG}-pd`), await earn(staffA, m, MILLION, { note: "บิลมือ 77" }, `${TAG}-pd`), await earn(mgrA, m, MILLION), await earn(staffA, m, 1_250_000), await earn(owner, m, MILLION)];
    const isPending = (r: Res) => r.status === 200 && r.body.data.pending === true && r.body.data.points === 40_000 && typeof r.body.data.approvalRequestId === "string" && r.body.data.balanceAfter === undefined;
    chk("18.3", "มีสายอนุมัติ: พนักงานและผู้จัดการเกินเพดาน → pending ไม่มีแต้มเข้า · ส่งซ้ำรหัสเดิม = คำขอเดียว · ไม่เกิน/เจ้าของ ได้ทันที", isPending(pS) && isPending(pM) && pS2.body?.data?.approvalRequestId === pS.body.data.approvalRequestId && (await reqs()) === 2 && pLow.body?.data?.points === 500 && pO.body?.data?.points === 40_000 && (await balance(m)) === b0 + 40_500, "pending×2", [pS, pS2, pM, pLow, pO].map(sum));
    // ชั้นบริการ: รหัสเดิมเข้าพร้อมกัน (ผ่านแถวกันซ้ำของประตูมาได้)
    const pctx = { tenantId: S.t, systemId: S.sys.POINT, memberSystemId: S.sys.MEMBER, actorUserId: staffA.userId };
    const who = { userId: staffA.userId, role: "STAFF", unitAccess: [UA], permissions: { "member.point.adjust": true } };
    const par = await Promise.all(Array.from({ length: 5 }, () => point.earnFromPurchase(pctx, who, { customerId: m, amountSatang: MILLION, unitId: UA, idempotencyKey: `${TAG}-svc` }).catch((e: Any) => String(e.message))));
    chk("18.4", "ชั้นบริการ: รหัสเดิมพร้อมกัน 5 = คำขอเดียว", new Set(par.map((r: Any) => r.approvalRequestId)).size === 1 && !!par[0].approvalRequestId && (await reqs()) === 3, "1 คำขอ", par);
    const rq = await P.pointAdjustRequest.findFirst({ where: { tenantId: S.t, approvalRequestId: pS.body?.data?.approvalRequestId ?? "-" } });
    const b1 = await balance(m);
    if (rq) {
      await approval.decide({ userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} }, { tenantId: S.t }, rq.approvalRequestId, { decision: "APPROVED" });
      for (let i = 0; i < 2; i++) await point.applyPointAdjustApproved({ approvalRequestId: rq.approvalRequestId, tenantId: S.t, approved: true });
    }
    const led = await P.pointLedger.findFirst({ where: { customerId: m, type: "ADJUST" }, orderBy: { createdAt: "desc" } });
    chk("18.5", "อนุมัติแล้วแต้มเข้าครั้งเดียว มีวันหมดอายุ · เหตุผลสืบย้อนได้ (ยอด สาขา ผู้ขอ หมายเหตุ)", (await balance(m)) === b1 + 40_000 && led?.delta === 40_000 && !!led.expiresAt && ["1,000,000 บาท", `สาขา a-ก ${rand}`, `คน staff-a ${rand}`, "บิลมือ 77"].every((x) => led.reason.includes(x)), "+40000", [led, (await balance(m)) - b1]);
    const aud = await P.auditLog.findMany({ where: { tenantId: S.t, action: "member.api.points.earnPurchase", targetId: m }, orderBy: { createdAt: "asc" } });
    const [a0, aP] = [aud[0]?.after, aud.find((a: Any) => a.after?.approvalRequestId)?.after];
    chk("18.6", "audit: ยอดซื้อ · แต้ม · สาขา · เลขรายการ หรือเลขคำขอ", a0?.amountSatang === 1_250_000 && a0.points === 500 && a0.unitId === UA && a0.ledgerId === sOk.body?.data?.ledgerId && !!a0.ledgerId && aP?.amountSatang === MILLION && aP.points === 40_000 && aP.unitId === UA && aP.approvalRequestId === pS.body?.data?.approvalRequestId && aP.pending === true, "ครบ", [a0, aP]);
    await approval.setPolicyActive({ tenantId: S.t }, pol.id, false);
    await P.pointSettings.update({ where: { tenantId: S.t }, data: { dailyCap: 700 } });
    const d = await mkMember(S.key, `แบ่งยอด${rand}`, UA, 202);
    const split = [await earn(staffA, d, 750_000), await earn(staffA, d, 750_000), await earn(staffA, d, 750_000), await earn(staffA, d, 750_000)];
    const q = await app(staffA, "POST", "/points/quote-earn", { customerId: d, cart: { netSatang: 100_000, lines: [] } });
    const q0 = await app(staffA, "POST", "/points/quote-earn", { customerId: memA, cart: { netSatang: 100, lines: [] } });
    await P.pointSettings.update({ where: { tenantId: S.t }, data: { dailyCap: null } });
    chk("18.7", "แบ่งหลายยอดเล็ก: ติดเพดานต่อวันของร้าน 700", isDeepStrictEqual(split.map((r) => r.body?.data?.points ?? r.body?.error?.hint), [300, 300, 100, "daily_cap"]) && (await balance(d)) === 700, "300/300/100/409", split.map(sum));
    const [qn, qOff] = [await app(staffA, "POST", "/points/quote-earn", { customerId: d, cart: { netSatang: 100_000, lines: [] } }), await (async () => { await P.pointSettings.update({ where: { tenantId: S.t }, data: { active: false } }); const r = await app(staffA, "POST", "/points/quote-earn", { customerId: d, cart: { netSatang: 100_000, lines: [] } }); await P.pointSettings.update({ where: { tenantId: S.t }, data: { active: true } }); return r; })()];
    chk("18.8", "quote-earn: อัตราเป็นตัวเลข + เพดานวันนี้เหลือเท่าไร (แม้ยอดยังไม่ถึง 1 แต้ม) · ไม่ตั้งเพดาน = null · ปิดให้แต้ม = อัตรา null", isDeepStrictEqual(q.body?.data?.daily, { cap: 700, earned: 700, remaining: 0 }) && q.body.data.satangPerPoint === 2500 && q.body.data.points === 0 && q0.body?.data?.daily?.cap === 700 && qn.body?.data?.daily === null && qn.body.data.satangPerPoint === 2500 && qOff.body?.data?.satangPerPoint === null, "2500/700/0", [q, q0, qn, qOff].map(sum));
  }

  // ═══ 19 สาขาใช้ระบบแต้มคนละตัว / สาขานอกระบบสมาชิก ═══
  {
    const W = await mkShop("m", ["หนึ่ง", "สอง"], (u) => [u[0]!]);
    const [U1, U2] = W.units as [string, string];
    const p2 = (await createSystem(W.t, "POINT", `P2 ${rand}`)).id as string;
    await linkUnit(W.t, p2, U2);
    await P.pointRule.create({ data: { tenantId: W.t, systemId: p2, kind: "BASE", config: { satangPerPoint: 5000, base: "NET" }, active: true, priority: 0 } });
    const [mem2, u3, loose] = [(await createSystem(W.t, "MEMBER", `M2 ${rand}`)).id as string, await mkUnit(W.t, "m-สาม"), await mkUnit(W.t, "m-ลอย")];
    await linkUnit(W.t, mem2, u3);
    const p3 = (await createSystem(W.t, "POINT", `P3 ${rand}`)).id as string;
    await linkUnit(W.t, p3, u3);
    const [s1, s2, out] = [await grant(W.t, W.sys.MEMBER, "STAFF", [U1]), await grant(W.t, W.sys.MEMBER, "STAFF", [U2]), await grant(W.t, W.sys.MEMBER, "STAFF", [u3])];
    const wo: Who = { tok: tOwner, tenant: W.t, sys: W.sys.MEMBER };
    const [m1, m2] = [await mkMember(W.key, `หนึ่ง${rand}`, U1, 211), await mkMember(W.key, `สอง${rand}`, U2, 212)];
    const sysOf = async (r: Res) => (await P.pointLedger.findUnique({ where: { id: r.body?.data?.ledgerId ?? "-" } }))?.systemId;
    const quote = (w: Who, customerId: string, unitId?: string) => app(w, "POST", "/points/quote-earn", { customerId, cart: { netSatang: 100_000, lines: [], ...(unitId ? { unitId } : {}) } });
    const [q2, q1, e2, e2u, e1, eo] = [await quote(s2, m2), await quote(s1, m1), await earn(s2, m2, 100_000), await earn(s2, m2, 100_000, { unitId: U2 }), await earn(s1, m1, 100_000), await earn(wo, m2, 100_000, { unitId: U2 })];
    chk("19.1", "แต้มลงระบบแต้มของสาขาที่บันทึก ส่ง/ไม่ส่งสาขาได้เท่ากัน · quote = ที่ได้จริง", q2.body?.data?.points === 20 && q2.body.data.satangPerPoint === 5000 && q1.body?.data?.points === 40 && [e2, e2u, eo].every((r) => r.body?.data?.points === 20) && e1.body?.data?.points === 40 && (await sysOf(e2)) === p2 && (await sysOf(e2u)) === p2 && (await sysOf(eo)) === p2 && (await sysOf(e1)) === W.sys.POINT, "P2/P2/P1", [q2, q1, e2, e2u, e1, eo].map(sum));
    const card = await mkCard(W.key, "นอกระบบ");
    must(await api(W.key, "POST", `/members/${m1}/points/credit`, { points: 100, reason: "ตั้งต้น" }), "credit");
    const rd = await redeem(W.key, m1, await mkReward(W.key, "นอกระบบ"));
    const before = await P.customer.count({ where: { tenantId: W.t } });
    const bad: string[] = [];
    for (const u of [u3, loose]) for (const [k, r] of Object.entries({
      quote: await quote(wo, m1, u), earn: await earn(wo, m1, 100_000, { unitId: u }), stamp: await app(wo, "POST", `/members/${m1}/stamps`, { cardId: card, unitId: u }),
      create: await app(wo, "POST", "/members", { name: "x", phone: phone(213), source: "WALK_IN", homeUnitId: u }), fulfil: await app(wo, "POST", `/rewards/redemptions/${rd.id}/fulfil`, { unitId: u }),
    })) if (!denied(r, 404, "not_found")) bad.push(`${k}: ${sum(r)}`);
    chk("19.2", "เจ้าของส่งสาขาของระบบสมาชิกอื่น/สาขาที่ไม่ผูก → 404 ทุกคำสั่ง ไม่มีอะไรเกิด", bad.length === 0 && (await P.customer.count({ where: { tenantId: W.t } })) === before && (await statusOf(rd.id)) === "PENDING" && (await stampsOf(m1, card)) === 0, "404", bad);
    const [mine, reg] = [await app(out, "GET", "/units/mine"), await app(out, "POST", "/members", { name: "x", phone: phone(214), source: "WALK_IN" })];
    chk("19.3", "พนักงานที่สาขาไม่ผูกกับระบบสมาชิกนี้: units/mine ว่าง · สมัครไม่ส่งสาขา → 404 (ไม่ใส่สาขานอกชุดให้เอง)", mine.body?.data?.total === 0 && denied(reg, 404), "0/404", [mine, reg].map(sum));
  }

  // ═══ 20 ตรา: ย้อนของที่ใช้ไปแล้ว · ครบใบพร้อมกัน ═══
  {
    await cool();
    const m = await mkMember(S.key, `ใช้ตรา${rand}`, UA, 221);
    const add = (w: Who, cardId: string) => app(w, "POST", `/members/${m}/stamps`, { cardId });
    const undo = (w: Who, id: string) => app(w, "POST", `/stamps/events/${id}/void`, {});
    const c = await mkCard(S.key, "แลกด้วยตรา");
    const rw = await mkReward(S.key, "แลกด้วยตรา");
    await P.reward.update({ where: { id: rw }, data: { pointsCost: 0, stampsCost: 1, stampCardId: c } });
    const a = await add(stamper, c);
    const rd = await redeem(S.key, m, rw);
    const v = await undo(stamper, a.body?.data?.eventId);
    chk("20.1", "ย้อนตราตัวเองที่ใช้แลกไปแล้ว → 409 ใบแลกยังอยู่ ไม่มีรายการยกเลิก", denied(v, 409, "state_conflict") && (await statusOf(rd.id)) === "PENDING" && (await P.stampEvent.count({ where: { type: "VOID", refId: a.body?.data?.eventId } })) === 0, "409", sum(v));
    const a2 = await add(stamper, c);
    const [v2, vm] = [await undo(stamper, a2.body?.data?.eventId), await undo(mgrA, a.body?.data?.eventId)];
    chk("20.2", "ตราที่ยังอยู่ย้อนได้ · ผู้จัดการยกเลิกได้เหมือนเดิม", v2.body?.data?.voided === 1 && vm.body?.data?.voided === 1, "1/1", [v2, vm].map(sum));

    const tpl = must(await api(S.key, "POST", "/vouchers/templates", { name: `ครบใบ ${rand}`, kind: "FIXED", value: 5_000, validDays: 30, origin: "STAMP" }), "template").id as string;
    const race = async (x: Any, n = 12) => {
      const k = await mkCard(S.key, `ครบพร้อมกัน ${uid()}`, { slots: 3, ruleConfig: { perDayMax: 50 }, ...x });
      for (let i = 0; i < 2; i++) must(await add(mgrA, k), "seed");
      await cool();
      const t0 = Date.now();
      const rs = await Promise.all(Array.from({ length: n }, (_, i) => add([stamper, staffA, mgrA][i % 3]!, k)));
      const ms = Date.now() - t0;
      const pr = await P.stampCardProgress.findMany({ where: { customerId: m, cardId: k }, orderBy: { cycle: "asc" } });
      const full = Math.floor((n + 2) / 3);
      return { rs, ms, pr, full, ok: ms < 10_000 && rs.every((r) => r.status === 200) && isDeepStrictEqual(pr.map((p: Any) => p.stamps), [...Array(full).fill(3), (n + 2) % 3]) && rs.filter((r) => r.body.data.completed).length === full };
    };
    const slow: string[] = [];
    for (const n of [10, 11, 12, 12]) {
      const b0 = await balance(m);
      const x = await race({}, n);
      const paid = (await balance(m)) - b0;
      if (!x.ok || paid !== x.full * 5) slow.push(`${n} คำขอ ${x.ms} ms [${x.rs.map((r) => `${r.status}${code(r) ?? ""}`)}] ใบ ${x.pr.map((p: Any) => p.stamps)} แต้ม +${paid}`);
    }
    chk("20.3", "เหลือ 1 ดวงครบใบ ประทับพร้อมกัน 10–12 (4 รอบ): จบเร็ว ใบครบ/รางวัลแต้มตรงจำนวนตรา ไม่มีคำขอล้ม", slow.length === 0, "เร็ว+ตรง", slow);
    const vo = await race({ rewardKind: "VOUCHER", rewardConfig: { templateId: tpl } });
    const issued = await P.voucher.count({ where: { customerId: m, templateId: tpl } });
    chk("20.4", "แบบเดียวกันเมื่อรางวัลเป็น voucher: ออก 4 ใบ", vo.ok && issued === 4 && vo.rs.filter((r) => r.body?.data?.rewardVoucherId && r.body.data.completed).length === 4, "4", [vo.ms, vo.rs.map((r) => `${r.status}${code(r) ?? ""}`), vo.pr.map((p: Any) => p.stamps), issued]);
    await P.voucherTemplate.update({ where: { id: tpl }, data: { active: false } });
    const kOff = await mkCard(S.key, "แบบปิด", { slots: 3, rewardKind: "VOUCHER", rewardConfig: { templateId: tpl } });
    const off = [await add(stamper, kOff), await add(stamper, kOff), await add(stamper, kOff)];
    chk("20.5", "แบบ voucher ถูกปิด: ดวงที่ยังไม่ครบประทับได้ตามเดิม · ดวงที่ครบไม่ผ่านและไม่บันทึกตรา", off[0]!.status === 200 && off[1]!.status === 200 && off[2]!.status !== 200 && (await stampsOf(m, kOff)) === 2, "200/200/ไม่ผ่าน", off.map(sum), "MAJOR");
  }

  // ═══ 21 สวิตช์เห็นทั้งกิจการ ไม่ขยายสิทธิ์แก้ไข/ข้อมูลอ่อนไหว ═══
  {
    await cool();
    const vis = (await import("@/lib/modules/member/visibility")) as Any;
    const prof = (await import("@/lib/modules/member/profile")) as Any;
    const list = (await import("@/lib/modules/member/list")) as Any;
    const idn = (await import("@/lib/modules/member/identities")) as Any;
    const seg = (await import("@/lib/modules/member/segments")) as Any;
    const vou = (await import("@/lib/modules/voucher")) as Any;
    const sec = must(await api(S.key, "POST", "/fields/sections", { key: "secret", label: "ลับ", sensitive: true }), "section").id;
    const open = must(await api(S.key, "POST", "/fields/sections", { key: "plain", label: "ทั่วไป" }), "section2").id;
    must(await api(S.key, "POST", "/fields", { sectionId: sec, key: "ill", label: "โรคประจำตัว", type: "TEXT", filterable: true, showInList: true }), "field");
    must(await api(S.key, "POST", "/fields", { sectionId: open, key: "salary", label: "รายได้", type: "TEXT", sensitive: true, filterable: true, showInList: true }), "field2");
    const SECRET = `ความลับ${rand}`;
    for (const id of [memA, memFar, memVisit]) must(await api(S.key, "PATCH", `/members/${id}`, { fields: { ill: SECRET, salary: SECRET } }), "secret value");
    const ctx = { tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: mgrA.userId };
    const me = { userId: mgrA.userId, role: "MANAGER", unitAccess: [UA], permissions: {} };
    const spare = await mkMember(S.key, `รวม${rand}`, UA, 231);
    const gone = async (fn: () => Promise<unknown>) => fn().then(() => "ทำได้", (e: Any) => (e.status === 404 ? "404" : `${e.name}: ${e.message}`));
    const setAll = (on: boolean) => vis.setSeesAllBranches({ ...ctx, actorUserId: uOwner }, { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} }, on);
    /** สิ่งที่ผู้จัดการสาขา ก แก้กับคนสาขา ข ได้ + ค่าลับที่เห็น */
    const probe = async () => {
      await cool();
      const writes: Record<string, string> = {
        name: await gone(() => prof.updateMember(ctx, me, memFar, { fields: { salary: "แก้" } })),
        status: await gone(() => prof.setStatus(ctx, me, memFar, "SUSPENDED", "x")),
        owner: await gone(() => prof.setOwner(ctx, me, memFar, null)),
        tags: await gone(() => prof.setTags(ctx, me, memFar, { add: ["x"] })),
        mergeKeep: await gone(() => prof.mergeMembers(ctx, me, { keepId: memFar, mergeId: spare, confirm: "MERGE" })),
        mergeInto: await gone(() => prof.mergeMembers(ctx, me, { keepId: spare, mergeId: memFar, confirm: "MERGE" })),
        link: await gone(() => idn.linkIdentityToMember(ctx, me, memFar, { channel: "LINE", externalId: `U${rand}far` })),
        voucher: await gone(() => vou.issue(ctx, me, { customerIds: [memFar], origin: "MANUAL", adhoc: { kind: "FIXED", value: 1_000, validDays: 7 } })),
      };
      const bulk = await list.bulkSetTags(ctx, me, [memFar], { add: ["y"] });
      writes.bulk = bulk.updated === 0 ? "404" : "ทำได้";
      const appTag = await app(mgrA, "PUT", `/members/${memFar}/tags`, { add: ["z"] });
      writes.appTag = denied(appTag, 404) ? "404" : sum(appTag);
      const ids = async (f: Any) => (await list.listMembers(ctx, me, { f })).items.map((i: Any) => i.id);
      const far = await app(mgrA, "GET", `/members/${memFar}`);
      const row = (await list.listMembers(ctx, me, { q: FAR, take: 100 })).items.find((i: Any) => i.id === memFar);
      const inUnit = async (value: string): Promise<number> => (await seg.countSegment(ctx, me, { groups: [{ match: "ALL", conditions: [{ field: "unit", op: "eq", value }] }] })).count;
      const segN = { a: await inUnit(UA), b: await inUnit(UB) };
      return { writes, far, row, byIll: await ids({ ill: SECRET }), bySalary: await ids({ salary: SECRET }), segN };
    };
    const allGone = (w: Record<string, string>) => Object.values(w).every((x) => x === "404");
    const p0 = await probe();
    await setAll(true);
    const p1 = await probe();
    const f0 = await P.customer.findUnique({ where: { id: memFar } });
    chk("21.1", "ปิด: แก้/ระงับ/ผู้ดูแล/แท็ก/รวม/ผูกช่องทาง/ออก voucher คนสาขา ข = ไม่พบ", allGone(p0.writes) && p0.far.status === 404 && !p0.row, "404", p0.writes);
    chk("21.2", "เปิด: แก้ไขทุกอย่างยังไม่พบเหมือนปิด · แถวไม่เปลี่ยน", allGone(p1.writes) && f0.status === "ACTIVE" && isDeepStrictEqual(f0.tags, []) && (await P.memberFieldValue.count({ where: { customerId: memFar, valueText: "แก้" } })) === 0, "404", [p1.writes, f0.tags]);
    const hidden = (r: Res) => { const ss = r.body?.data?.sections ?? []; return ss.find((x: Any) => x.id === sec)?.visible === false && ss.flatMap((x: Any) => x.fields).find((x: Any) => x.key === "salary")?.hidden === true && !r.text.includes(SECRET); };
    const [near, visit] = [await app(mgrA, "GET", `/members/${memA}`), await app(mgrA, "GET", `/members/${memVisit}`)];
    chk("21.3", "เปิด: ดูโปรไฟล์คนสาขา ข ได้ แต่ข้อมูลอ่อนไหวปิด (โปรไฟล์ · ตาราง) · คนสาขาตัวเอง/เคยมาใช้บริการเห็นเหมือนเดิม", p1.far.status === 200 && hidden(p1.far) && !!p1.row && !JSON.stringify(p1.row).includes(SECRET) && near.text.includes(SECRET) && visit.text.includes(SECRET), "ปิด/เห็น", [sum(p1.far), p1.row, near.text.includes(SECRET), visit.text.includes(SECRET)]);
    chk("21.4", "เปิด: กรองด้วยฟิลด์อ่อนไหวไม่เจอคนสาขา ข (เดาค่าไม่ได้) · กลุ่มลูกค้ายังจำกัดสาขา", !p1.byIll.includes(memFar) && !p1.bySalary.includes(memFar) && p1.byIll.includes(memA) && p0.segN.a > 0 && p0.segN.b === 0 && isDeepStrictEqual(p1.segN, p0.segN), "ไม่เจอ", [p1.byIll, p1.bySalary, p0.segN, p1.segN]);
    const [e, st] = [await earn(staffA, memFar, 100_000), await app(staffA, "POST", `/members/${memFar}/stamps`, { cardId: cardFree })];
    const vd = await app(staffA, "POST", `/stamps/events/${st.body?.data?.eventId}/void`, {});
    chk("21.5", "เปิด: ให้แต้ม ประทับ ย้อนตรา คนสาขา ข ได้", e.body?.data?.points === 40 && st.status === 200 && vd.body?.data?.voided === 1, "200", [e, st, vd].map(sum));
    await setAll(false);
  }

  // ═══ 22 ชื่อคนส่งมอบ · สมัครพร้อมกัน · จำกัดอัตรา ═══
  {
    await cool();
    const m = await mkMember(S.key, `ชื่อว่าง${rand}`, UA, 241);
    must(await api(S.key, "POST", `/members/${m}/points/credit`, { points: 100, reason: "ตั้งต้น" }), "credit");
    const rd = await redeem(S.key, m, rwAny);
    const anon = await grant(S.t, S.sys.MEMBER, "STAFF", [UA]);
    const u = await P.user.update({ where: { id: anon.userId }, data: { name: null } });
    must(await app(anon, "POST", `/rewards/redemptions/${rd.id}/fulfil`, {}), "fulfil");
    const [f, l, r] = [await app(staffA, "POST", `/rewards/redemptions/${rd.id}/fulfil`, {}), await app(staffA, "GET", `/rewards/redemptions/lookup?code=${rd.code}`), await app(owner, "GET", "/rewards/redemptions?status=FULFILLED")];
    const row = (r.body?.data?.items ?? []).find((x: Any) => x.id === rd.id);
    chk("22.1", "คนส่งมอบไม่มีชื่อ → null ไม่ใช่อีเมล (ส่งซ้ำ · ค้นรหัส · รายการ)", f.body?.data?.fulfilledBy?.name === null && l.body?.data?.fulfilledBy?.name === null && row?.fulfilledByName === null && [f, l, r].every((x) => !x.text.includes(u.email)), "null", [f, l].map(sum).concat(cut(row)));
    const bad: string[] = [];
    let losers = 0;
    for (let i = 0; i < 4; i++) {
      await cool();
      const ph = phone(250 + i);
      const reg = (w: Who, k: string) => app(w, "POST", "/members", { name: "ชน", phone: ph, source: "WALK_IN" }, k);
      const keys = Array.from({ length: 6 }, () => `${TAG}-c${++seq}`);
      const rs = await Promise.all(keys.map((k) => reg(staffA, k)));
      const lost = rs.map((x, j) => ({ x, k: keys[j]! })).filter(({ x }) => x.status !== 200);
      losers += lost.length;
      if (rs.filter((x) => x.body?.data?.created === true).length !== 1 || !lost.every(({ x }) => denied(x, 409, "duplicate") && x.body.error.hint === "already_member")) bad.push(rs.map((x) => `${sum(x).slice(0, 90)}`).join(" | "));
      if (lost[0]) { const re = await reg(staffA, lost[0].k); if (re.body?.data?.created !== false || !re.body.data.duplicate?.id) bad.push(`ส่งซ้ำ: ${sum(re)}`); }
    }
    chk("22.2", "สมัครเบอร์เดียวกันพร้อมกัน 6 (4 รอบ): ได้คนเดียว คนแพ้ 409 already_member · ส่งซ้ำรหัสเดิมได้การ์ดคนเดิม", bad.length === 0 && losers > 0, "409", [losers, bad]);
    await cool();
    const codes: number[] = [];
    for (let i = 0; i < 32; i++) codes.push((await app(staffA, "POST", "/members", { name: "ไล่", phone: phone(2), source: "WALK_IN" })).status);
    chk("22.3", "ไล่ตรวจเบอร์ด้วยการสมัคร: ครั้งที่ 31 เป็นต้นไป → 429", codes.slice(0, 30).every((x) => x === 409) && codes.slice(30).every((x) => x === 429), "409×30 429×2", codes);
  }
  // ═══ 23 รอบ 4: คำขออนุมัติมียอด/สาขา · ค้นด้วยบางส่วนของเบอร์ข้ามสาขา · คูปองเฉพาะคนในกระเป๋า ═══
  {
    await cool();
    const ids = (r: Res): string[] => (r.body?.data?.items ?? []).map((i: Any) => i.id);
    const approval = (await import("@/lib/modules/approval/service")) as Any;
    const vis = (await import("@/lib/modules/member/visibility")) as Any;
    const list = (await import("@/lib/modules/member/list")) as Any;
    const m = await mkMember(S.key, `สายสาขา${rand}`, UA, 301);
    const chain = (role: string, unitId: string) => approval.createPolicy({ tenantId: S.t }, { name: "สายของสาขา", entityType: "member.point.adjust", unitId, steps: [{ order: 1, approverRole: role }] });
    const polA = await chain("MANAGER", UA);
    const b0 = await balance(m);
    const [rs, rm, rb] = [await earn(staffA, m, MILLION), await earn(mgrA, m, 2_500_000), await earn(owner, m, 100_000, { unitId: UB })];
    const reqOf = async (r: Res) => P.approvalRequest.findFirst({ where: { tenantId: S.t, id: r.body?.data?.approvalRequestId ?? "-" } });
    const [qs, qm] = [await reqOf(rs), await reqOf(rm)];
    chk("23.1", "สายอนุมัติผูกสาขา ก ถูกจับ: พนักงานและผู้จัดการเกินเพดาน → pending ไม่มีแต้มเข้า", rs.body?.data?.pending === true && rm.body?.data?.pending === true && rb.body?.data?.points === 40 && (await balance(m)) === b0 + 40, "pending×2", [rs, rm, rb].map(sum));
    const card = qs && (await P.pointAdjustRequest.findFirst({ where: { tenantId: S.t, approvalRequestId: qs.id } }));
    chk("23.2", "คำขอบอกผู้อนุมัติ: ยอดซื้อ สาขา · ใบแนบบอกสมาชิก แต้ม เหตุผล", qs?.amountSatang === MILLION && qs.unitId === UA && qm?.amountSatang === 2_500_000 && qm.unitId === UA && card?.customerId === m && card.delta === 40_000 && card.reason.includes("1,000,000 บาท"), "ครบ", [qs, qm, card]);
    const mgrOf = async (units: string[]) => ({ userId: (await grant(S.t, S.sys.MEMBER, "MANAGER", units, [])).userId, role: "MANAGER", unitAccess: units, permissions: {} });
    const [farMgr, nearMgr] = [await mgrOf([UB]), await mgrOf([UA])];
    const seen = async (w: Any) => ((await approval.listPending({ tenantId: S.t }, w)) as Any[]).some((x) => x.id === qs?.id);
    const [seeFar, seeNear] = [await seen(farMgr), await seen(nearMgr)];
    const dFar = qs && (await approval.decide(farMgr, { tenantId: S.t }, qs.id, { decision: "APPROVED" }));
    const stFar = (await reqOf(rs))?.status;
    const dNear = qs && (await approval.decide(nearMgr, { tenantId: S.t }, qs.id, { decision: "REJECTED" }));
    chk("23.3", "ผู้จัดการสาขา ข ไม่เห็นและตัดสินคำขอของสาขา ก ไม่ได้ · ผู้จัดการสาขา ก ตัดสินได้", !seeFar && seeNear && dFar?.ok === false && stFar === "PENDING" && dNear?.ok === true, "ไม่ได้/ได้", [seeFar, seeNear, dFar, stFar, dNear]);
    await approval.setPolicyActive({ tenantId: S.t }, polA.id, false);
    const polB = await chain("OWNER", UB);
    const other = await earn(mgrA, m, 2_500_000);
    chk("23.4", "สายของสาขา ข ไม่จับรายการของสาขา ก", other.body?.data?.points === 1000 && other.body.data.pending === undefined, "ได้ทันที", sum(other), "MAJOR");
    await approval.setPolicyActive({ tenantId: S.t }, polB.id, false);

    const mail = `far.${rand}@qc.invalid`;
    const second = `02${phone(302).slice(2)}`;
    await P.customer.update({ where: { id: memFar }, data: { email: mail, phone2: second } });
    const secId = (await P.memberSection.findFirst({ where: { tenantId: S.t, systemId: S.sys.MEMBER, key: "plain" } })).id;
    for (const k of ["phone", "phone2", "email"]) await P.memberField.create({ data: { tenantId: S.t, systemId: S.sys.MEMBER, sectionId: secId, key: k, systemKey: k, label: k, type: "TEXT", isSystem: true, filterable: true } });
    const [far, near, code0] = [phone(2), phone(1), (await P.customer.findUnique({ where: { id: memFar } })).memberCode as string];
    const find = async (q: string): Promise<string[]> => ids(await app(staffA, "GET", `/members/search?q=${encodeURIComponent(q)}&take=20`));
    const parts = [far.slice(0, 8), far.slice(3, 8), far.slice(-5), far.slice(0, 9), `${far.slice(0, 3)}%${far.slice(-4)}`, second.slice(0, 8), second.slice(-4), mail.slice(0, 9), `${mail.slice(0, 5)}%`, "@qc.invalid"];
    const whole = [FAR, code0, far, `+66${far.slice(1)}`, `${far.slice(0, 3)}-${far.slice(3, 6)}-${far.slice(6)}`, far.slice(-4), mail, mail.toUpperCase(), second];
    const own = [near, near.slice(0, 8), near.slice(3, 8), near.slice(-4), near.slice(-6)];
    const hits = async (qs2: string[], id: string) => { const o: string[] = []; await cool(); for (const q of qs2) if ((await find(q)).includes(id)) o.push(q); return o; };
    const viewer = { userId: staffA.userId, role: "STAFF", unitAccess: [UA], permissions: { "member.customer.read": true } };
    const filtered = async (f: Any, id: string): Promise<boolean> => (await list.listMembers({ tenantId: S.t, systemId: S.sys.MEMBER }, viewer, { f, take: 100 })).items.some((i: Any) => i.id === id);
    const byF = async () => {
      const o: string[] = [];
      for (const f of [{ phone: far.slice(3, 8) }, { phone: `=${far}` }, { phone2: second.slice(0, 6) }, { email: mail.slice(0, 5) }]) if (await filtered(f, memFar)) o.push(JSON.stringify(f));
      return { o, own: await filtered({ phone: near.slice(3, 8) }, memA) };
    };
    const setAll = (on: boolean) => vis.setSeesAllBranches({ tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: uOwner }, { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} }, on);
    const off = { far: await hits([...parts, ...whole], memFar), own: await hits(own, memA) };
    await cool();
    await setAll(true);
    const on = { parts: await hits(parts, memFar), whole: await hits(whole, memFar), own: await hits(own, memA), visit: await hits([phone(3).slice(3, 8)], memVisit), f: await byF() };
    await setAll(false);
    chk("23.5", "สวิตช์เปิด: ค้นด้วยบางส่วนของเบอร์/อีเมลไม่เจอคนสาขาอื่น (ไล่เบอร์เต็มไม่ได้)", on.parts.length === 0, "ไม่เจอ", on.parts);
    chk("23.6", "สวิตช์เปิด: ชื่อ · รหัสสมาชิก · เบอร์/อีเมลเต็ม · 4 ตัวท้าย เจอคนสาขาอื่น", isDeepStrictEqual(on.whole, whole), "ครบ", on.whole);
    chk("23.7", "คนสาขาตัวเอง/เคยมาใช้บริการ ค้นด้วยบางส่วนได้เหมือนเดิมทั้งเปิดและปิด · ปิด = ไม่เจอคนสาขาอื่น", isDeepStrictEqual(off.own, own) && isDeepStrictEqual(on.own, own) && on.visit.length === 1 && off.far.length === 0, "เหมือนเดิม", [off, on.own, on.visit]);
    chk("23.8", "สวิตช์เปิด: ตัวกรองฟิลด์เบอร์/อีเมล (ร้านเปิดให้กรอง) ไม่เจอคนสาขาอื่น", on.f.o.length === 0 && on.f.own, "ไม่เจอ/คนตัวเองเจอ", on.f);

    const coupon = (await import("@/lib/modules/coupon")) as Any;
    const cs = (await createSystem(S.t, "COUPON", `COUPON ${rand}`)).id as string;
    for (const u of [UA, UB, UC]) await linkUnit(S.t, cs, u);
    const base = await coupon.createCoupon({ tenantId: S.t, systemId: cs, code: `ALL${rand}`, name: `ทั่วไป ${rand}`, type: "FIXED", valueSatang: 5_000 });
    const ended = await coupon.createCoupon({ tenantId: S.t, systemId: cs, code: `END${rand}`, name: "หมดแล้ว", type: "FIXED", valueSatang: 5_000, endAt: new Date(Date.now() - 60_000) });
    const mine = await coupon.issuePerMemberCodes({ tenantId: S.t, systemId: cs, couponId: base.couponId, customerIds: [memA] });
    const wallet = async (id: string) => app(staffA, "GET", `/members/${id}/wallet`);
    const w1 = await wallet(memVisit);
    const cps = w1.body?.data?.coupons ?? [];
    chk("23.9", "กระเป๋าทางแอปของลูกค้า ข: มีคูปองทั่วไปใบเดียว ไม่มีใบเฉพาะคนของลูกค้า ก · ไม่มีโค้ด", mine.issued === 1 && ended.ok && w1.status === 200 && cps.length === 1 && cps[0].id === base.couponId && cps[0].valueSatang === 5_000 && !("code" in cps[0]) && !w1.text.includes(mine.coupons[0].code) && !w1.text.includes(`ALL${rand}`.toUpperCase()), "1 ใบ ไม่มี code", cps);
    await coupon.issuePerMemberCodes({ tenantId: S.t, systemId: cs, couponId: base.couponId, customerIds: Array.from({ length: 55 }, (_, i) => `c${rand}${i}`) });
    const w2 = await wallet(memVisit);
    chk("23.10", "มีใบเฉพาะคนเกิน 50 ใบ คูปองทั่วไปยังอยู่ในรายการ", (w2.body?.data?.coupons ?? []).map((c: Any) => c.id).join() === base.couponId, "1 ใบ", w2.body?.data?.coupons, "MAJOR");
  }
  // ═══ 24 เบอร์/อีเมล/ช่องทางติดต่อของสมาชิกสาขาอื่น (เห็นเพราะสวิตช์) ปิดบังเสมอ ═══
  {
    const profile = (await import("@/lib/modules/member/profile")) as Any;
    const list = (await import("@/lib/modules/member/list")) as Any;
    const vis = (await import("@/lib/modules/member/visibility")) as Any;
    const mctx = (userId: string) => ({ tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: userId });
    const asStaff = { userId: staffA.userId, role: "STAFF", unitAccess: [UA], permissions: Object.fromEntries([...ALL, "member.customer.update", "member.customer.import", "member.customer.export"].map((k) => [k, true])) };
    const asOwner = { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} };
    const setAll = (on: boolean) => vis.setSeesAllBranches(mctx(uOwner), asOwner, on);
    const dash = (p: string) => `${p.slice(0, 3)}-${p.slice(3, 6)}-${p.slice(6)}`;
    await setAll(false);

    const secId = (await P.memberSection.findFirst({ where: { tenantId: S.t, systemId: S.sys.MEMBER, key: "plain" } })).id;
    const sysFields = [["lineUserId", "ไอดีไลน์"], ["facebook", "เฟซบุ๊ก"], ["firstName", "ชื่อ"], ["nickname", "ชื่อเล่น"]] as const;
    for (const [key, label] of sysFields) if (!(await P.memberField.findFirst({ where: { systemId: S.sys.MEMBER, key } }))) await P.memberField.create({ data: { tenantId: S.t, systemId: S.sys.MEMBER, sectionId: secId, key, systemKey: key, label, type: "TEXT", isSystem: true } });
    const custom = [["work_mobile", "เบอร์ที่ทำงาน", "TEXT"], ["biz_email", "อีเมลงาน", "TEXT"], ["line_nick", "ไลน์ไอดี", "TEXT"], ["memo", "จดไว้", "LONG_TEXT"], ["alt_no", "เบอร์บ้านญาติ", "NUMBER"], ["shirt", "ไซซ์เสื้อ", "TEXT"]] as const;
    const fid: Record<string, string> = {};
    for (const [key, label, type] of custom) fid[key] = (await P.memberField.create({ data: { tenantId: S.t, systemId: S.sys.MEMBER, sectionId: secId, key, label, type, showInList: true, filterable: true } })).id;
    /** สมาชิกที่มีช่องทางติดต่อครบทุกแบบ + ค่าดิบทั้งหมดที่ต้องไม่หลุด */
    const mkFull = async (unit: string, i: number) => {
      const id = await mkMember(S.key, `ครบ${i}${rand}`, unit, i);
      const v = { phone: phone(i), phone2: `02${phone(i + 1).slice(3)}`, email: `full${i}.${rand}@qc.invalid`, line: `U${rand}${i}deadbeefcafe`, fb: `fb.${rand}.${i}`, work: phone(i + 2), biz: `biz${i}.${rand}@qc.invalid`, nick: `linenick.${rand}.${i}`, memoTel: phone(i + 3), memoMail: `memo${i}.${rand}@qc.invalid`, alt: phone(i + 4).slice(1), wa: `66${phone(i + 5).slice(1)}`, actTel: phone(i + 6), actMail: `act${i}.${rand}@qc.invalid` };
      await P.customer.update({ where: { id }, data: { phone2: v.phone2, email: v.email, lineUserId: v.line, facebook: v.fb } });
      const put = (key: string, data: Any) => P.memberFieldValue.create({ data: { tenantId: S.t, customerId: id, fieldId: fid[key], ...data } });
      await put("work_mobile", { valueText: dash(v.work) });
      await put("biz_email", { valueText: v.biz });
      await put("line_nick", { valueText: v.nick });
      await put("memo", { valueText: `แม่ชื่อสมใจ โทร ${dash(v.memoTel)} หรือ ${v.memoMail} ชอบสีฟ้า` });
      await put("alt_no", { valueNumber: Number(v.alt) });
      await put("shirt", { valueText: "XL" });
      await P.memberChannelIdentity.create({ data: { tenantId: S.t, customerId: id, channel: "WHATSAPP", externalId: v.wa, displayName: `+${v.wa}`, linkedBy: "MANUAL" } });
      await P.memberActivity.create({ data: { tenantId: S.t, customerId: id, module: "member", type: "NOTE", summary: `ลูกค้าโทรจาก ${dash(v.actTel)} อีเมล ${v.actMail}`, data: { phone: v.actTel, email: v.actMail } } });
      return { id, v, code: (await P.customer.findUnique({ where: { id } })).memberCode as string };
    };
    /** ค่าเต็มตัวไหนโผล่ในคำตอบบ้าง — เบอร์เทียบเลขล้วนหลังตัดขีด/วรรคระหว่างเลข (ไม่นับ 0/66 นำหน้า) */
    const leaks = (body: unknown, v: Record<string, string>): string[] => {
      const text = (typeof body === "string" ? body : JSON.stringify(body, (_k, x) => (typeof x === "bigint" ? String(x) : x))).toLowerCase();
      const flat = text.replace(/(\d)[\s().+-]+(?=\d)/g, "$1");
      return Object.entries(v).filter(([, raw]) => (/^\d{8,}$/.test(raw) ? flat.includes(raw.replace(/^(66|0)/, "")) : text.includes(raw.toLowerCase()))).map(([k]) => k);
    };
    const mine = await mkFull(UA, 401);
    const far = await mkFull(UB, 421);
    // ชื่อ = เบอร์ (สมัครด้วยเบอร์อย่างเดียว บริการใช้เบอร์เป็นชื่อ)
    const bare = async (unit: string, i: number) => must(await api(S.key, "POST", "/members", { phone: phone(i), source: "WALK_IN", homeUnitId: unit }), "bare").customerId as string;
    const [mineBare, farBare] = [await bare(UA, 441), await bare(UB, 442)];
    must(await api(S.key, "POST", `/members/${farBare}/points/credit`, { points: 400, reason: "ตั้งต้น" }), "credit");
    const redFar2 = await redeem(S.key, farBare, rwAny, UA); // รอบ 16: แลกที่สาขา ก จึงยังอยู่ในรอรับของคนสาขา ก (ข้อนี้วัดการปิดบังชื่อ)
    const get = (w: Who, id: string) => app(w, "GET", `/members/${id}`);
    const fieldsOf = (d: Any): Any[] => (d?.sections ?? []).flatMap((s: Any) => s.fields);
    const pick = (d: Any, key: string) => fieldsOf(d).find((f) => f.key === key);

    await cool();
    const off = { mine: await get(staffA, mine.id), far: await get(staffA, far.id), ownerFar: await get(owner, far.id), mgrFar: await get(mgr, far.id), svcMine: await profile.getMember360(mctx(staffA.userId), asStaff, mine.id), list: await list.listMembers(mctx(staffA.userId), asStaff, { q: `ครบ401${rand}` }) };
    const all = Object.keys(mine.v);
    const seen = ["alt", "biz", "email", "fb", "line", "memoMail", "memoTel", "nick", "phone", "phone2", "work"];
    const has = (r: unknown, v: Record<string, string>) => { const l = leaks(r, v); return seen.every((k) => l.includes(k)); };
    chk("24.1", "สวิตช์ปิด (ฐานเทียบ): คนสาขา ก เปิดสมาชิกสาขา ข ไม่ได้ · สมาชิกตัวเองเห็นช่องทางครบ · เจ้าของ/ผู้จัดการทุกสาขาเห็นครบ", denied(off.far, 404) && has(off.mine.text, mine.v) && has(off.ownerFar.text, far.v) && has(off.mgrFar.text, far.v), "404/ครบ", [sum(off.far), leaks(off.mine.text, mine.v), leaks(off.ownerFar.text, far.v)]);

    await setAll(true);
    await cool();
    const on = { mine: await get(staffA, mine.id), far: await get(staffA, far.id), ownerFar: await get(owner, far.id), mgrFar: await get(mgr, far.id), svcMine: await profile.getMember360(mctx(staffA.userId), asStaff, mine.id), list: await list.listMembers(mctx(staffA.userId), asStaff, { q: `ครบ401${rand}` }) };
    const d = on.far.body?.data;
    chk("24.2", "สวิตช์เปิด: โปรไฟล์สมาชิกสาขา ข ทางแอป ไม่มีเบอร์/อีเมล/ไลน์/เฟซบุ๊กเต็มที่ใดเลย (รวมฟิลด์กำหนดเอง · ช่องทางที่ผูก · ไทม์ไลน์)", on.far.status === 200 && leaks(on.far.text, far.v).length === 0, "ไม่มี", [sum(on.far).slice(0, 60), leaks(on.far.text, far.v)]);
    const shown = [...sysFields.map(([k]) => k).filter((k) => k === "lineUserId" || k === "facebook"), "phone", "phone2", "email", "work_mobile", "biz_email", "line_nick", "memo", "alt_no"].map((k) => [k, pick(d, k)] as const);
    chk("24.3", "จอยังมีแบบปิดบังให้แสดงทุกช่อง (display ไม่ว่าง · value ไม่มีค่า) · เบอร์หลักเห็นแค่ 4 ตัวท้าย (รอบแก้ที่สาม: เดิมต้น 3 ท้าย 4) · ข้อความอื่นในโน้ตอยู่ครบ · ฟิลด์ที่ไม่ใช่ช่องทางติดต่อเหมือนเดิม", shown.every(([, f]) => f && f.hidden === false && f.masked === true && f.value === null && f.display) && d?.profile?.phoneMasked === `xxx-xxx-${far.v.phone.slice(-4)}` && pick(d, "phone").display === d.profile.phoneMasked && d.profile.phone === null && d.profile.email === null && pick(d, "email").display.endsWith("@qc.invalid") && /แม่ชื่อสมใจ.*ชอบสีฟ้า/.test(pick(d, "memo").display) && pick(d, "shirt").value === "XL" && pick(d, "shirt").masked === undefined && d.identities?.length === 1, "ครบ", shown.map(([k, f]) => `${k}=${cut(f, 160)}`));
    chk("24.4", "สวิตช์เปิดไม่เปลี่ยนคำตอบของ: สมาชิกสาขาตัวเอง (แอป · บริการที่หน้าเว็บใช้ · แถวรายชื่อ) · เจ้าของ · ผู้จัดการทุกสาขา", isDeepStrictEqual(on.mine.body?.data, off.mine.body?.data) && isDeepStrictEqual(on.ownerFar.body?.data, off.ownerFar.body?.data) && isDeepStrictEqual(on.mgrFar.body?.data, off.mgrFar.body?.data) && isDeepStrictEqual(on.svcMine, off.svcMine) && isDeepStrictEqual(on.list, off.list), "เท่าเดิม", [sum(on.mine), sum(on.ownerFar)]);

    // บริการที่หน้าเว็บ/ผู้ช่วยเรียกตรง
    const who = [mctx(staffA.userId), asStaff] as const;
    const { listHistory } = (await import("@/lib/modules/member/history")) as Any;
    const { listActivity } = (await import("@/lib/modules/member/activity")) as Any;
    const { memberSummary } = (await import("@/lib/modules/member/insights")) as Any;
    const { staffSummary } = (await import("@/lib/modules/member/staff-app")) as Any;
    const { suggestLinks } = (await import("@/lib/modules/account/contact-links")) as Any;
    const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
    const apiActor = { kind: "user", tenantId: S.t, systemId: S.sys.MEMBER, userId: staffA.userId, keyName: "qc", scopes: [], membership: { role: "STAFF", unitAccess: [UA], permissions: asStaff.permissions }, can: () => true };
    const op = (id: string, memberId: string) => (MEMBER_OPS as Any[]).find((o) => o.id === id).handler({ actor: apiActor, params: { id: memberId }, input: {}, idempotencyKey: null });
    const svc: Record<string, (id: string) => Promise<unknown>> = {
      getMember360: (id) => profile.getMember360(...who, id),
      listHistory: (id) => listHistory(...who, id, { take: 50 }),
      listActivity: (id) => listActivity(...who, id, { take: 50 }),
      memberSummary: (id) => memberSummary(...who, id),
      staffSummary: (id) => staffSummary(...who, id),
      briefFor: (id) => profile.briefFor(...who, [id]),
      // ป้าย "น่าจะเป็นคนเดียวกัน" ของหน้าผู้ติดต่อบัญชี (ค้นด้วยเบอร์เต็ม — ป้ายต้องไม่ทวนเบอร์กลับ)
      suggestLinks: async (id) => (await suggestLinks({ tenantId: S.t, systemId: S.sys.MEMBER }, { phone: (await P.customer.findUnique({ where: { id } })).phone }, asStaff)).member.map((x: Any) => x.label),
      "op members.identities.list": (id) => op("members.identities.list", id),
      "op members.activity": (id) => op("members.activity", id),
    };
    const farName = { name: phone(442) };
    const out: string[] = [];
    const ownLost: string[] = [];
    for (const [name, run] of Object.entries(svc)) {
      const l = [...leaks(await run(far.id), far.v), ...leaks(await run(farBare), farName)];
      if (l.length) out.push(`${name}: ${l.join(" ")}`);
      const o = leaks(await run(mine.id), mine.v);
      if (["getMember360", "listHistory", "listActivity"].includes(name) && !o.includes("actTel")) ownLost.push(name);
      if (!leaks(await run(mineBare), { name: phone(441) }).includes("name") && ["getMember360", "memberSummary", "staffSummary", "briefFor", "suggestLinks"].includes(name)) ownLost.push(`${name}: ชื่อ`);
    }
    chk("24.5", "บริการที่หน้าเว็บ/ผู้ช่วยเรียกตรง (โปรไฟล์ · ไทม์ไลน์ · สรุป · การ์ดย่อ · ช่องทางที่ผูก): สมาชิกสาขา ข ไม่มีค่าเต็ม", out.length === 0, "ไม่มี", out);
    chk("24.6", "บริการเดียวกันของสมาชิกสาขาตัวเองยังได้ค่าเต็มเท่าเดิม", ownLost.length === 0, "ครบ", ownLost);

    // ทุกคำสั่งที่เปิดในแอปและอ้างสมาชิกรายคน
    await cool();
    const ph = encodeURIComponent(far.v.phone);
    const viaApp: Record<string, Res> = {
      list: await app(staffA, "GET", "/members?take=100"), unit: await app(staffA, "GET", `/members?unit=${UB}&take=100`), search: await app(staffA, "GET", `/members/search?q=${ph}`), searchBare: await app(staffA, "GET", `/members/search?q=${phone(442)}`),
      brief: await app(staffA, "GET", `/members/brief?ids=${far.id},${farBare}`), bare: await get(staffA, farBare), wallet: await app(staffA, "GET", `/members/${far.id}/wallet`), stamps: await app(staffA, "GET", `/members/${far.id}/stamps`), consents: await app(staffA, "GET", `/members/${far.id}/consents`), tier: await app(staffA, "GET", `/members/${far.id}/tier`),
      redemptions: await app(staffA, "GET", "/rewards/redemptions?take=100"), lookup: await app(staffA, "GET", `/rewards/redemptions/lookup?code=${redFar2.code}`),
      dup: await app(staffA, "POST", "/members", { name: "ซ้ำ", email: far.v.email, source: "WALK_IN" }), stamp: await app(staffA, "POST", `/members/${far.id}/stamps`, { cardId: cardFree }), earn: await app(staffA, "POST", `/members/${far.id}/points/earn-purchase`, { amountSatang: 100_000 }),
    };
    const v2 = { ...far.v, ...farName };
    const bad = Object.entries(viaApp).map(([k, r]) => [k, leaks(r.text, v2)] as const).filter(([, l]) => l.length).map(([k, l]) => `${k}: ${l.join(" ")}`);
    const rowsHave = (r: Res, id: string) => (r.body?.data?.items ?? []).some((x: Any) => x.id === id);
    const pre = [rowsHave(viaApp.list!, far.id), rowsHave(viaApp.unit!, farBare), rowsHave(viaApp.search!, far.id), rowsHave(viaApp.searchBare!, farBare), viaApp.lookup!.body?.data?.member?.customerId === farBare, rowsHave(viaApp.redemptions!, redFar2.id)];
    chk("24.7", "ทุกคำสั่งในแอปที่คืนสมาชิกสาขา ข (รายชื่อ · ค้น · การ์ดย่อ · กระเป๋า · ตรา · ยินยอม · ระดับ · รายการแลก · ค้นรหัส · สมัครซ้ำ · ประทับ · ให้แต้ม) ไม่มีค่าเต็ม แม้ชื่อสมาชิกคือเบอร์", bad.length === 0 && pre.every(Boolean), "ไม่มี", [bad, pre, Object.entries(viaApp).map(([k, r]) => `${k}=${r.status}`)]);

    // ไล่ค่าด้วยการค้น/กรอง
    await cool();
    const find = async (q: string) => (await app(staffA, "GET", `/members/search?q=${encodeURIComponent(q)}&take=20`)).body?.data?.items?.map((x: Any) => x.id) ?? [];
    const p442 = phone(442);
    const fish: string[] = [];
    for (const q of [p442.slice(0, 8), p442.slice(3, 9), `${p442.slice(0, 4)}%${p442.slice(-2)}`]) if ((await find(q)).includes(farBare)) fish.push(q);
    for (const f of [{ work_mobile: dash(far.v.work).slice(0, 9) }, { biz_email: far.v.biz.slice(0, 6) }, { line_nick: far.v.nick.slice(0, 10) }, { memo: dash(far.v.memoTel).slice(0, 9) }, { alt_no: far.v.alt }]) {
      const r = await list.listMembers(...who, { f, take: 100 }).catch(() => ({ items: [] }));
      if (r.items.some((x: Any) => x.id === far.id)) fish.push(JSON.stringify(f));
    }
    const ownF = (await list.listMembers(...who, { f: { work_mobile: dash(mine.v.work).slice(0, 9) }, take: 100 })).items.some((x: Any) => x.id === mine.id);
    const plainF = (await list.listMembers(...who, { f: { shirt: "XL" }, take: 100 })).items.filter((x: Any) => [far.id, mine.id].includes(x.id)).length;
    chk("24.8", "ไล่ค่าไม่ได้: ค้นบางส่วนของเบอร์ที่เป็นชื่อ · กรองฟิลด์กำหนดเองที่เก็บเบอร์/อีเมล/ไลน์/โน้ต ไม่เจอคนสาขา ข · คนตัวเองกรองได้ · ฟิลด์ทั่วไปกรองเจอทั้งคู่ · ค้นเบอร์คนตัวเองที่เป็นชื่อได้", fish.length === 0 && ownF && plainF === 2 && (await find(phone(441).slice(0, 8))).includes(mineBare), "ไม่เจอ", [fish, ownF, plainF]);

    // ค่าปิดบังห้ามถูกเขียนทับค่าจริง
    const rowOf = async (id: string) => JSON.stringify([await P.customer.findUnique({ where: { id }, select: { name: true, phone: true, phone2: true, email: true, lineUserId: true, facebook: true, firstName: true } }), await P.memberFieldValue.findMany({ where: { customerId: id }, orderBy: { fieldId: "asc" }, select: { fieldId: true, valueText: true, valueNumber: true } })]);
    const b0 = await rowOf(far.id);
    const echo = { phone: d.profile.phoneMasked, email: pick(d, "email")?.display, work_mobile: pick(d, "work_mobile")?.display, memo: pick(d, "memo")?.display };
    const err = async (fn: () => Promise<unknown>) => { try { await fn(); return "ผ่าน"; } catch (e) { return (e as Error).name; } };
    const importer = (await import("@/lib/modules/member/import")) as Any;
    const wr = [
      await err(() => profile.updateMember(...who, far.id, { fields: echo })),
      await err(() => (MEMBER_OPS as Any[]).find((o) => o.id === "members.update").handler({ actor: apiActor, params: { id: far.id }, input: { fields: echo } })),
      // รอบ 16: แถวของคนที่แก้ไม่ได้ = รายงานเป็นแถวผิดพลาด ไม่ล้มทั้งไฟล์ (เดิมโยน MemberNotFoundError กลางไฟล์)
      await importer.importMembers(...who, { rows: [{ p: far.v.phone, e: String(echo.email) }], mapping: { p: "phone", e: "email" }, options: { onDuplicate: "update" } }).then((r: Any) => (r.updated === 0 && r.failed === 1 && r.errors[0]?.message.startsWith("ไม่พบสมาชิก") ? "MemberNotFoundError" : JSON.stringify(r)), (e: Error) => `โยน ${e.name}`),
    ];
    const viaGate = await app(staffA, "PATCH", `/members/${far.id}`, { fields: echo });
    const tagged = await list.bulkSetTags(...who, [far.id], { add: ["x"] });
    chk("24.9", "คนที่เห็นแบบปิดบังส่งค่าปิดบังกลับมาแก้ (บริการ · คำสั่ง members.update · นำเข้าไฟล์ทับ · ประตูแอป · แท็กหมู่) → ไม่พบ/ข้าม · ค่าจริงในฐานไม่ขยับ", wr.every((x) => x === "MemberNotFoundError") && denied(viaGate, 404) && tagged.updated === 0 && (await rowOf(far.id)) === b0, "ไม่ขยับ", [wr, sum(viaGate), tagged]);
    const np = phone(460);
    await profile.updateMember(...who, mine.id, { fields: { phone2: np } });
    const csv = await list.exportMembers(...who, { columns: ["memberCode", "phone", "email", "work_mobile"] });
    chk("24.10", "คนสาขาตัวเองแก้ได้ตามเดิม · ไฟล์ส่งออกมีเฉพาะสมาชิกสาขาตัวเอง (ค่าเต็มตามเดิม)", (await P.customer.findUnique({ where: { id: mine.id } })).phone2 === np && leaks(csv.csv, far.v).length === 0 && !csv.csv.includes(far.code) && leaks(csv.csv, mine.v).includes("phone"), "ตามเดิม", [leaks(csv.csv, far.v), csv.rows]);

    // ── รอบแก้ที่สาม (ผู้ตรวจอิสระ) ──
    await cool();
    const digitsOf = (x: unknown) => String(x ?? "").replace(/\D/g, "");
    const listed = async (id: string, w = who) => (await list.listMembers(...w, { take: 100, sort: "-createdAt" })).items.find((x: Any) => x.id === id);
    const shortBad: string[] = [];
    for (const [i, len] of [[471, 7], [473, 8], [475, 9], [477, 10]] as const) {
      const base = phone(i).slice(1).padEnd(10, "7");
      const [pf, po] = [`0${base.slice(1, len - 1)}1`, `0${base.slice(1, len - 1)}2`];
      const f = await mkMember(S.key, `สั้นไกล${len}${rand}`, UB, i);
      const o = await mkMember(S.key, `สั้นใกล้${len}${rand}`, UA, i + 1);
      await P.customer.update({ where: { id: f }, data: { phone: pf } });
      await P.customer.update({ where: { id: o }, data: { phone: po } });
      const masks = [(await listed(f))?.phoneMasked, (await profile.briefFor(...who, [f]))[0]?.phoneMasked, (await profile.getMember360(...who, f)).profile.phoneMasked];
      if (new Set(masks).size !== 1 || masks.some((m) => { const v = digitsOf(m); return v.length < 2 || v.length > Math.min(4, Math.floor(len / 2)) || !pf.endsWith(v); })) shortBad.push(`${len}: ${masks.join(" ")}`);
      const mineM = [(await listed(o))?.phoneMasked, (await profile.briefFor(...who, [o]))[0]?.phoneMasked, (await profile.getMember360(...who, o)).profile.phoneMasked];
      if (mineM.some((m) => m !== profile.maskPhone(po))) shortBad.push(`own ${len}: ${mineM.join(" ")}`);
      if (len < 10 && (await list.listMembers(...who, { q: pf.slice(-4) })).items.some((x: Any) => x.id === f)) shortBad.push(`${len}: ค้น 4 ตัวท้ายเจอ (จอแสดงน้อยกว่านั้น)`);
      await P.customer.update({ where: { id: f }, data: { name: pf, firstName: null } });
      if (digitsOf((await listed(f))?.name).includes(pf)) shortBad.push(`${len}: ชื่อ = เบอร์ หลุด`);
    }
    chk("24.12", "เบอร์ 7/8/9/10 หลักของคนสาขาอื่น: เห็นแค่ท้าย ไม่เกิน 4 และไม่เกินครึ่ง (รายชื่อ · การ์ดย่อ · โปรไฟล์ · ชื่อที่เป็นเบอร์) · คนสาขาตัวเองรูปเดิม", shortBad.length === 0, "ไม่เกินครึ่ง", shortBad);

    const mkField = async (key: string, label: string, type: string, x: Any = {}) => (await P.memberField.create({ data: { tenantId: S.t, systemId: S.sys.MEMBER, sectionId: secId, key, label, type, filterable: true, ...x } })).id as string;
    const [fNote, fNum, fRef] = [await mkField("remark", "หมายเหตุสั้น", "TEXT"), await mkField("ref_no", "เลขอ้างอิง", "NUMBER"), await mkField("introducer", "แนะนำโดย", "LOOKUP", { options: { target: "CUSTOMER" } })];
    const [secret, secretOwn] = ["koalaxyz", "koalaown"];
    for (const [id, note, num] of [[far.id, secret, Number(far.v.alt)], [mine.id, secretOwn, 55]] as const) {
      await P.memberFieldValue.create({ data: { tenantId: S.t, customerId: id, fieldId: fNote, valueText: note } });
      await P.memberFieldValue.create({ data: { tenantId: S.t, customerId: id, fieldId: fNum, valueNumber: num } });
    }
    const hitF = async (f: Any, id: string) => (await list.listMembers(...who, { f, take: 100 })).items.some((x: Any) => x.id === id);
    await P.memberFieldValue.create({ data: { tenantId: S.t, customerId: farBare, fieldId: fNote, valueText: far.v.wa } });
    const probe = [await hitF({ remark: "koala" }, far.id), await hitF({ remark: secret.slice(3) }, far.id), await hitF({ remark: `=${far.v.wa}` }, farBare), await hitF({ remark: far.v.wa }, farBare), await hitF({ ref_no: `${Number(far.v.alt) - 5}..${Number(far.v.alt) + 5}` }, far.id), await hitF({ firstName: `ครบ421` }, far.id).catch(() => false)];
    const works = [await hitF({ remark: "koala" }, mine.id), await hitF({ remark: secret }, far.id), await hitF({ remark: `=${secret}` }, far.id), await hitF({ ref_no: "50..60" }, mine.id)];
    chk("24.13", "กรองบางส่วนของฟิลด์ข้อความที่ชื่อไม่บอกว่าเป็นช่องทางติดต่อ · ไล่ช่วงตัวเลขยาว · ถามด้วยเบอร์เต็ม → ไม่จับคนสาขาอื่น · เต็มค่าเจอ · คนสาขาตัวเองกรองบางส่วนได้เหมือนเดิม", probe.every((x) => x === false) && works.every((x) => x === true), "ไม่เจอ/เจอ", [probe, works]);

    await P.memberFieldValue.create({ data: { tenantId: S.t, customerId: mine.id, fieldId: fRef, valueRef: farBare } });
    await P.memberFieldValue.create({ data: { tenantId: S.t, customerId: mineBare, fieldId: fRef, valueRef: mineBare } });
    const refShown = async (id: string, w: readonly [Any, Any] = who) => String(pick(await profile.getMember360(...w, id), "introducer")?.display ?? "");
    const refs = [await refShown(mine.id), await refShown(mineBare), await refShown(mine.id, [mctx(uOwner), asOwner])];
    chk("24.14", "ฟิลด์อ้างอิงลูกค้าอีกคนที่ชื่อเป็นเบอร์: ปลายทางสาขาอื่นปิดบัง · ปลายทางสาขาตัวเอง/คนดูคือเจ้าของ เห็นเต็ม", refs[0] !== "" && !digitsOf(refs[0]).includes(phone(442)) && refs[1] === phone(441) && refs[2] === phone(442), "ปิด/เต็ม/เต็ม", refs);

    const { maskContactText } = (await import("@/lib/modules/member/contact-mask")) as Any;
    const thai = (s: string) => s.replace(/\d/g, (c) => String.fromCharCode(0x0e50 + Number(c)));
    const latinD = (s: string) => s.replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 0x0e50));
    const tel = "0812345678";
    const hideAll = [`โทร ${thai(dash(tel))} นะ`, `โทร ${thai(tel)}`, "081/234/5678", "081_234_5678", "081,234,5678", "โทร 081.234.5678", "+66 81 234 5678", "08 12 34 56 78", "(081) 234-5678", `ไซซ์ 10 12 โทร ${tel}`, `นัด 2026-12-24 10:30 โทร ${tel}`, `ยอด 1234567.50 โทร ${tel}`, `ยอด 1,234,567 ${tel}`, "1101700203451"];
    const links = [["แอดไลน์ https://line.me/ti/p/~nongmay99 ได้", "nongmay99"], ["line.me/ti/p/%40shopx", "shopx"], ["lin.ee/AbCd123", "AbCd123"], ["https://www.facebook.com/somchai.jaidee", "somchai"], ["m.me/somchai.j", "somchai"], ["https://instagram.com/may_dive?hl=th", "may_dive"], ["fb.com/profile.php?id=100012", "100012"], ["wa.me/66812345678", "5678"]];
    const keep = ["นัด 2026-12-24 10:30", "24/12/2569 10:30 น.", "24.12.2026", "ยอด 1234567.50 บาท", "ยอด 1,234,567,890.00 บาท", "ไซซ์ 10 12 14 16 18", "10,12,14,16,18,20", "ห้อง 101/102/103", "มา 3 ครั้ง ใช้ 12,500 บาท", "ดูที่ https://siamdive.com/th/boats/12", "2026-12-24", "สมใจ ใจดี", "นัด ๒๕๖๙-๑๒-๒๔ ๑๐:๓๐"];
    const slips = [
      ...hideAll.filter((x) => { const m = latinD(maskContactText(x)); const all = digitsOf(m); return all.includes("8123456") || all.includes("12345678") || all.includes("0812") || all.includes("110170020"); }),
      ...links.filter(([x, id]) => maskContactText(x as string).includes(id as string)).map(([x]) => x),
    ];
    const over = keep.filter((x) => maskContactText(x) !== x).map((x) => `${x} → ${maskContactText(x)}`);
    chk("24.15", "ข้อความอิสระ: เลขไทย · ตัวคั่น / _ , · ลิงก์ไลน์/เฟซบุ๊ก/IG · เลขบัตรประชาชน 13 หลัก ถูกปิด แม้อยู่ติดวันที่/ยอดเงิน", slips.length === 0, "ปิดหมด", slips.map((x) => `${String(x)} → ${maskContactText(String(x))}`));
    chk("24.16", "ไม่ปิดเกิน: วันที่-เวลา · ยอดเงินไม่มีลูกน้ำ · ชุดเลขไซซ์ · ลิงก์ทั่วไป คงเดิมทุกตัวอักษร", over.length === 0, "คงเดิม", over);

    await cool();
    const twoBranch = await person("staff-ab24", "STAFF", ALL, [UA, UB]);
    const twoView = await get(twoBranch, far.id);
    const noHome = await mkFull(UB, 481);
    await P.customer.update({ where: { id: noHome.id }, data: { homeUnitId: null } });
    const nh = [await get(staffA, noHome.id), await get(owner, noHome.id)];
    chk("24.17", "คนดูแลสองสาขาเห็นสมาชิกทั้งสองสาขาเต็ม · สมาชิกที่ไม่มีสาขาหลัก: คนจำกัดสาขาเห็นแบบปิดบัง เจ้าของเห็นเต็ม", has(twoView.text, far.v) && nh[0]!.status === 200 && leaks(nh[0]!.text, noHome.v).length === 0 && has(nh[1]!.text, noHome.v), "เต็ม/ปิด/เต็ม", [leaks(twoView.text, far.v), leaks(nh[0]!.text, noHome.v), sum(nh[1]!).slice(0, 40)]);

    await cool();
    const qs = async (q: string, w: readonly [Any, Any] = who) => (await list.listMembers(...w, { q, take: 20 })).items.map((x: Any) => x.id) as string[];
    // ชื่อล้วนไม่มีเลข: `rand` บางรอบขึ้นต้นด้วยเลขหลายตัว ต่อท้าย 421 แล้วหน้าตาเป็นเบอร์ (นับเพดานตามที่ตั้งใจ — ข้อ 24.22)
    const word = `ฟ้าใส${rand.replace(/\d/g, (c) => "ghjkmnpqrs"[Number(c)]!)}`;
    await P.customer.update({ where: { id: far.id }, data: { nickname: word } });
    const guess: string[] = [];
    for (let i = 0; i < 31; i++) guess.push(...(await qs(`0999${String(100_000 + i)}`)));
    const capped = [await qs(noHome.v.phone), await qs(noHome.v.email)];
    const still = [(await qs(mine.v.phone)).includes(mine.id), (await qs(word)).includes(far.id), (await qs(far.v.phone, [mctx(uOwner), asOwner])).includes(far.id)];
    await cool();
    const again = (await qs(noHome.v.phone2)).includes(noHome.id);
    chk("24.18", "ไล่เดาเบอร์เต็ม 31 ครั้งในหนึ่งนาที → เบอร์/อีเมลเต็มของคนสาขาอื่นไม่ถูกจับคู่ ไม่มี error · คนสาขาตัวเอง ชื่อ และเจ้าของค้นได้ปกติ · พ้นช่วงแล้วค้นได้อีก", guess.length === 0 && capped.every((x) => x.length === 0) && still.every(Boolean) && again, "ไม่เจอ", [guess, capped, still, again]);
    await cool();
    for (let i = 0; i < 40; i++) await qs(mine.v.phone);
    chk("24.19", "ค้นเบอร์เต็มของสมาชิกสาขาตัวเอง 40 ครั้ง ไม่กินเพดาน", (await qs(far.v.phone2)).includes(far.id), "เจอ", null, "MAJOR");

    must(await api(S.key, "POST", "/vouchers", { customerIds: [farBare, mineBare], origin: "API", adhoc: { kind: "FIXED", value: 5_000, validDays: 30 } }), "voucher24");
    for (const [i, id] of [farBare, mineBare].entries()) await P.giftCard.create({ data: { tenantId: S.t, systemId: S.sys.MEMBER, number: `GC-24${rand}${i}`.toUpperCase(), pinHash: "x", initialSatang: 1000, balanceSatang: 1000, buyerCustomerId: id, ownerCustomerId: id, status: "ACTIVE" } });
    const run2 = (id: string, a: Any, input: Any = {}) => (MEMBER_OPS as Any[]).find((o) => o.id === id).handler({ actor: a, params: {}, input, idempotencyKey: null });
    const ownerActor = { ...apiActor, userId: uOwner, membership: { role: "OWNER", unitAccess: [], permissions: {} } };
    const names: Record<string, unknown> = { v: await run2("vouchers.list", apiActor), vq: await run2("vouchers.list", apiActor, { q: phone(442).slice(0, 8) }), g: await run2("giftcards.list", apiActor) };
    const lk = Object.entries(names).filter(([, r]) => leaks(r, farName).length).map(([k]) => k);
    const ownN = [leaks(names.v, { name: phone(441) }).length, leaks(names.g, { name: phone(441) }).length, leaks(await run2("vouchers.list", ownerActor), farName).length, leaks(await run2("giftcards.list", ownerActor), farName).length];
    chk("24.20", "รายการ voucher/บัตรของขวัญ: ชื่อที่เป็นเบอร์ของคนสาขาอื่นปิดบัง ค้นด้วยบางส่วนของเบอร์ไม่เจอ · คนสาขาตัวเองและเจ้าของเห็นเต็ม", lk.length === 0 && ((names.vq as Any).items ?? []).length === 0 && ownN.every((n) => n === 1), "ปิด/เต็ม", [lk, (names.vq as Any).items?.length, ownN]);
    await setAll(false);
    const offSame = [await refShown(mine.id), leaks(await run2("vouchers.list", apiActor), farName).length, (await listed(mine.id))?.phoneMasked];
    await setAll(true);
    chk("24.21", "สวิตช์ปิด: ฟิลด์อ้างอิง รายการ voucher และรูปเบอร์ของคนสาขาตัวเอง เหมือนเดิมทุกประการ", offSame[0] === phone(442) && offSame[1] === 1 && offSame[2] === profile.maskPhone(mine.v.phone), "เดิม", offSame);

    // ชื่อที่มีเบอร์ปน ("นก 08…"): คำค้นชื่อ + เลข ไล่เบอร์ทีละหลักได้
    await cool();
    const nick = `นกฮูก${rand.replace(/\d/g, "z")}`;
    const [telF, telO] = [phone(491), phone(492)];
    const nameF = await mkMember(S.key, `ชื่อเบอร์ไกล${rand}`, UB, 493);
    const nameO = await mkMember(S.key, `ชื่อเบอร์ใกล้${rand}`, UA, 494);
    const club = await mkMember(S.key, `ชมรม${rand}`, UB, 495);
    await P.customer.update({ where: { id: nameF }, data: { name: `${nick} ${telF}`, firstName: nick, nickname: `${telF} ${nick}` } });
    await P.customer.update({ where: { id: nameO }, data: { name: `${nick} ${telO}`, firstName: nick } });
    await P.customer.update({ where: { id: club }, data: { name: `${nick} รุ่น 2569 Dive`, firstName: null } });
    const thaiD = (s: string) => s.replace(/\d/g, (c) => String.fromCharCode(0x0e50 + Number(c)));
    const slices = Array.from({ length: 7 }, (_, i) => telF.slice(0, i + 3));
    const probes = [...slices.map((x) => `${nick} ${x}`), ...slices.map((x) => `${nick.slice(-2)} ${x}`), `${telF.slice(-3)} ${nick}`, `${telF.slice(2)} ${nick}`, `${nick} ${telF.slice(0, 2)}%${telF.slice(-1)}`, `${nick} _${telF[1]}`, `${nick} ___${telF[3]}`, `${nick} %${telF[9]}`, `${nick} ${"_".repeat(9)}${telF[9]}`, `${nick}%`, `${nick}_${telF[0]}`];
    const caught: string[] = [];
    for (const q of probes) if ((await qs(q)).includes(nameF)) caught.push(q);
    await P.customer.update({ where: { id: nameF }, data: { name: `${nick} ${thaiD(telF)}`, nickname: null } });
    for (const x of slices) if ((await qs(`${nick} ${thaiD(x)}`)).includes(nameF)) caught.push(`ไทย ${x}`);
    await P.customer.update({ where: { id: nameF }, data: { name: `${nick} ${telF}` } });
    const byName = [(await qs(nick)).includes(nameF), (await qs(nick.slice(0, 5))).includes(nameF), (await qs(`${nick} รุ่น 2569 dive`)).includes(club), !(await qs(`${nick} รุ่น 256`)).includes(club)];
    const ownNames = [(await qs(`${nick} ${telO.slice(0, 5)}`)).includes(nameO), (await qs(`${telO.slice(3, 8)}`)).includes(nameO), (await qs(`${nick} ${telF.slice(0, 5)}`, [mctx(uOwner), asOwner])).includes(nameF)];
    await cool();
    const wholeName = (await qs(`${nick} ${telF}`)).includes(nameF);
    for (let i = 0; i < 31; i++) await qs(`${nick} 0999${String(200_000 + i)}`);
    const telG = phone(496);
    await P.customer.update({ where: { id: nameF }, data: { name: `${nick} ${telG}` } });
    const nameCap = (await qs(`${nick} ${telG}`)).includes(nameF);
    chk("24.22", "ชื่อที่มีเบอร์ปนของคนสาขาอื่น: ค้นชื่อ + บางส่วนของเบอร์ (ต้น/ท้าย · เลขไทย · อักขระแทน % _) ไม่เจอ · ชื่อเต็มเจอแต่นับเพดานเดียวกับเบอร์เต็ม · ค้นด้วยชื่อล้วนเจอ · คนสาขาตัวเองและเจ้าของค้นได้ปกติ", caught.length === 0 && byName.every(Boolean) && ownNames.every(Boolean) && wholeName && !nameCap, "ไม่เจอ", [caught, byName, ownNames, wholeName, nameCap]);

    // ชื่อเล่น/ชื่อจริง/นามสกุลที่เป็นอีเมลหรือลิงก์บัญชี: ค้นบางส่วนไล่ค่าได้ทีละตัว
    await cool();
    const w5 = `zq${rand.replace(/[^a-z]/gi, "").toLowerCase()}`;
    const linkF = await mkMember(S.key, `ลิงก์ไกล${rand}`, UB, 497);
    const linkO = await mkMember(S.key, `ลิงก์ใกล้${rand}`, UA, 498);
    const slid: string[] = [];
    const blind: string[] = [];
    for (const v of [`${w5}abc@example.com`, `https://line.me/ti/p/~${w5}abc`, `line.me/ti/p/~${w5}abc`, `facebook.com/${w5}abc`, `fb.com/${w5}abc`, `Instagram.com/${w5}abc`, `http://x.test/${w5}abc`, `t.me/${w5}abc`]) {
      for (const f of ["nickname", "firstName", "lastName", "name"] as const) {
        for (const id of [linkF, linkO]) await P.customer.update({ where: { id }, data: { name: `ลิงก์${rand}`, firstName: null, lastName: null, nickname: null, [f]: v } });
        for (const part of [w5, `${w5}a`, `${w5}ab`, "ab", v.slice(0, -1), v.slice(1)]) if ((await qs(part)).includes(linkF)) slid.push(`${f} ${v} ← ${part}`);
        if (!(await qs(`${w5}a`)).includes(linkO)) blind.push(`${f} ${v}`);
      }
    }
    await P.customer.update({ where: { id: linkF }, data: { name: `${w5}q@example.com`, firstName: null, lastName: null, nickname: `ปลาวาฬ${w5}` } });
    const nickOk = (await qs(`วาฬ${w5}`)).includes(linkF);
    chk("24.23", "ชื่อเล่น/ชื่อจริง/นามสกุล/ชื่อของคนสาขาอื่นที่เป็นอีเมลหรือลิงก์บัญชี: ค้นบางส่วนไม่เจอ · คนสาขาตัวเองค้นได้ปกติ · ชื่อเล่นธรรมดาของคนที่ชื่อหลักเป็นอีเมลยังค้นเจอ", slid.length === 0 && blind.length === 0 && nickOk, "ไม่เจอ/เจอ/เจอ", [slid.slice(0, 12), slid.length, blind, nickOk]);

    // จับคู่ตัวตนจากช่องทาง (`members.resolve`) โดยคนที่ถูกจำกัดสาขา
    const w6 = `จับคู่${rand}`;
    const rF = await mkMember(S.key, `${w6}ไกล`, UB, 1501);
    const rO = await mkMember(S.key, `${w6}ใกล้`, UA, 1502);
    const resolve = async (a: Any, input: Any): Promise<Any> => { try { return await run2("members.resolve", a, { channel: "WHATSAPP", ...input }); } catch (e) { return { status: (e as Any).status, err: (e as Error).message }; } };
    const ext = (k: string) => `wa-${k}-${rand}`;
    const linkedTo = async (k: string) => ((await P.memberChannelIdentity.findFirst({ where: { tenantId: S.t, externalId: ext(k) } }))?.customerId ?? null) as string | null;
    const ids6 = (r: Any) => ((r.candidates ?? []) as Any[]).map((c) => c.id).sort();
    const leak6: unknown[] = [];
    const same6: unknown[] = [];
    must(await api(S.key, "POST", "/members/resolve", { channel: "WHATSAPP", externalId: ext("far"), phone: phone(1501) }), "ผูกคนไกล");
    for (const on of [false, true]) {
      await setAll(on);
      const k = on ? "on" : "off";
      const byName = await resolve(apiActor, { externalId: ext(`${k}-n`), displayName: w6 });
      const byPhone = await resolve(apiActor, { externalId: ext(`${k}-p`), phone: phone(1501), displayName: w6 });
      const byLink = await resolve(apiActor, { externalId: ext("far"), displayName: w6 });
      const none: Any = { customerId: null, matchedBy: null };
      for (const [n, r] of [["ชื่อ", byName], ["เบอร์", byPhone], ["id ช่องทาง", byLink]] as [string, Any][]) {
        const text = JSON.stringify(r);
        if (!isDeepStrictEqual({ customerId: r.customerId, matchedBy: r.matchedBy }, none) || !isDeepStrictEqual(ids6(r), [rO]) || text.includes(rF) || text.includes("ไกล") || text.includes(phone(1501))) leak6.push([k, n, r]);
      }
      if ((await linkedTo(`${k}-p`)) !== null || (await linkedTo("far")) !== rF) leak6.push([k, "ผูกช่องทางของคนสาขาอื่น", await linkedTo(`${k}-p`)]);
      const own1 = await resolve(apiActor, { externalId: ext(`${k}-o`), phone: phone(1502) });
      const own2 = await resolve(apiActor, { externalId: ext(`${k}-o`) });
      if (own1.customerId !== rO || own1.matchedBy !== "PHONE" || own2.customerId !== rO || own2.matchedBy !== "CHANNEL_ID") same6.push([k, "สาขาตัวเอง", own1, own2]);
      const all1 = await resolve(ownerActor, { externalId: ext(`${k}-a`), displayName: w6 });
      const all2 = await resolve(ownerActor, { externalId: ext(`${k}-b`), phone: phone(1501) });
      const all3 = await api(S.key, "POST", "/members/resolve", { channel: "WHATSAPP", externalId: ext(`${k}-c`), displayName: w6 });
      if (!isDeepStrictEqual(ids6(all1), [rF, rO].sort()) || all2.customerId !== rF || all2.matchedBy !== "PHONE" || !isDeepStrictEqual(ids6(all3.body?.data ?? {}), [rF, rO].sort())) same6.push([k, "ไม่จำกัดสาขา", all1, all2, sum(all3)]);
    }
    chk("24.24", "จับคู่ตัวตน: คนจำกัดสาขาไม่ได้รายชื่อ/ผลจับคู่ของคนสาขาอื่น (ชื่อคล้าย · เบอร์ · id ช่องทางที่ผูกแล้ว) และไม่ได้ผูกช่องทางให้คนสาขาอื่น ไม่ว่าสวิตช์เห็นทุกสาขาปิดหรือเปิด", leak6.length === 0, "null + เฉพาะสาขาตน", leak6);
    chk("24.25", "จับคู่ตัวตน: คนสาขาตัวเองจับคู่ได้ (เบอร์ → id ช่องทาง) · เจ้าของและคีย์ API ได้ผลเดิม", same6.length === 0, "เดิม", same6);

    // อีเมลของคนสาขาอื่น · id ช่องทางเป็นของคนหนึ่งแต่เบอร์ชี้อีกคน (คนใดคนหนึ่งอยู่สาขาอื่น)
    const farMail = `far6-${rand}@qc.invalid`;
    await P.customer.update({ where: { id: rF }, data: { email: farMail } });
    const rO2 = await mkMember(S.key, `${w6}ใกล้สอง`, UA, 1503);
    const mine6 = [rO, rO2].sort();
    const partyOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { partyId: true } })).partyId as string;
    const [pF, pO, pO2] = [await partyOf(rF), await partyOf(rO), await partyOf(rO2)];
    const pairs6 = (a: string, b: string) => P.partyMergeCandidate.count({ where: { tenantId: S.t, partyAId: { in: [a, b] }, partyBId: { in: [a, b] } } }) as Promise<number>;
    const quiet = (r: Any) => { const text = JSON.stringify(r); return r.status === undefined && r.customerId === null && r.matchedBy === null && isDeepStrictEqual(ids6(r), mine6) && !text.includes(rF) && !text.includes("ไกล") && !text.includes(farMail) && !text.includes(phone(1501)); };
    const mail6: unknown[] = [];
    const cross6: unknown[] = [];
    for (const on of [false, true]) {
      await setAll(on);
      const k = on ? "on" : "off";
      const m = await resolve(apiActor, { externalId: ext(`${k}-m`), email: farMail, displayName: w6 });
      if (!quiet(m) || (await linkedTo(`${k}-m`)) !== null) mail6.push([k, m, await linkedTo(`${k}-m`)]);
      const c1 = await resolve(apiActor, { externalId: ext("far"), phone: phone(1502), displayName: w6 }); // id ช่องทางของคนไกล + เบอร์คนใกล้
      const c2 = await resolve(apiActor, { externalId: ext("off-o"), phone: phone(1501), displayName: w6 }); // กลับกัน
      if (!quiet(c1) || !quiet(c2) || (await pairs6(pF, pO)) !== 0 || (await linkedTo("far")) !== rF || (await linkedTo("off-o")) !== rO) cross6.push([k, c1, c2, await pairs6(pF, pO), await linkedTo("far"), await linkedTo("off-o")]);
    }
    chk("24.26", "จับคู่ตัวตน: คนจำกัดสาขาส่งอีเมลของคนสาขาอื่น → ไม่พบ ไม่ผูก", mail6.length === 0, "null", mail6);
    chk("24.27", "จับคู่ตัวตน: คนจำกัดสาขาส่งเบอร์คนสาขาตน + id ช่องทางของคนสาขาอื่น (และกลับกัน) → เหมือนไม่พบ ไม่บอกว่าผูกกับใครอยู่ ไม่ผูก ไม่มีคู่ \"อาจเป็นคนเดียวกัน\" เกิด", cross6.length === 0, "null + 0 คู่", cross6);
    // ของเดิมที่ต้องไม่เปลี่ยน: ชนกันในสาขาตน · เจ้าของ · คีย์ API · ทางที่ไม่มีผู้เรียก (แชท/อีคอมเมิร์ซ/LINE)
    const { linkIdentity } = (await import("@/lib/modules/member/profile" as string)) as Any;
    const clash = /ผูกกับสมาชิกคนหนึ่งอยู่แล้ว/;
    const own6 = await resolve(apiActor, { externalId: ext("off-o"), phone: phone(1503) });
    const own6n = await pairs6(pO, pO2);
    const sysErr = await linkIdentity({ tenantId: S.t, systemId: S.sys.MEMBER }, { channel: "WHATSAPP", externalId: ext("far"), phone: phone(1502) }).then(() => "ไม่ชน", (e: Error) => e.message);
    const sysN = await pairs6(pF, pO);
    const own7 = await resolve(ownerActor, { externalId: ext("far"), phone: phone(1502) });
    const key7 = await api(S.key, "POST", "/members/resolve", { channel: "WHATSAPP", externalId: ext("far"), phone: phone(1502) });
    chk("24.28", "จับคู่ตัวตนชนกัน: ในสาขาตน · เจ้าของ · คีย์ API · ทางระบบที่ไม่มีผู้เรียก ยังได้ 409 และบันทึกคู่ \"อาจเป็นคนเดียวกัน\" เหมือนเดิม", own6.status === 409 && clash.test(own6.err) && own6n === 1 && clash.test(sysErr) && sysN === 1 && own7.status === 409 && clash.test(own7.err) && key7.status === 409 && clash.test(key7.body?.error?.message_th ?? "") && (await linkedTo("far")) === rF, "409 + 1 คู่", [own6, own6n, sysErr, sysN, own7, sum(key7)]);

    // เคยมาใช้บริการที่สาขา ก แล้ว = สมาชิกของสาขาตัวเอง ⇒ เห็นเต็ม
    await P.memberActivity.create({ data: { tenantId: S.t, customerId: far.id, module: "pos", type: "VISIT", summary: "ซื้อของ", unitId: UA } });
    await cool();
    const visited = await get(staffA, far.id);
    await setAll(false);
    const after = await get(staffA, farBare);
    chk("24.11", "ลูกค้าสาขา ข ที่เคยมาซื้อที่สาขา ก เห็นเต็ม · ปิดสวิตช์กลับ → 404", has(visited.text, far.v) && denied(after, 404), "เต็ม/404", [leaks(visited.text, far.v), sum(after)]);
    console.log(`     (24: ค่าดิบต่อสมาชิก ${all.length} ชนิด)`);
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, "จบ", e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-member-m5a")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  for (const k of [...KEY_IDS, ...USERS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: k } } }));
  if (ids.length > 0) {
    const inList = ids.map((x) => `'${x}'`).join(",");
    const tables = ((await P.$queryRawUnsafe(`select table_name from information_schema.columns where table_schema='public' and column_name='tenantId'`).catch(() => [])) as Any[]).map((r) => r.table_name as string).filter((t) => /^[A-Za-z_]+$/.test(t));
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((t) => `SELECT '${t}' AS t WHERE EXISTS (SELECT 1 FROM "${t}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      for (const id of ids) for (const t of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    const [tn, us] = [await P.tenant.count({ where: { id: { in: ids } } }), await P.user.count({ where: { id: { in: USERS } } })];
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && tn === 0 && us === 0, "0", `${left.join(" ")} tenants=${tn} users=${us}`, "MAJOR");
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member M5a =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
