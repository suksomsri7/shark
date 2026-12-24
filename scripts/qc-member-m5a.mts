// QC — ใบ M5a: คำสั่งชุดแรกของจอแอปสมาชิก ผ่านทางเข้าแอป `/api/mobile/v1/member/*` (M5A-0…12)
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
    const want = ["members.search", "members.brief", "members.get", "members.create", "fields.layout", "stamps.progress", "stamps.cards.list", "stamps.add", "stamps.void", "points.quoteEarn", "points.credit", "rewards.redemptions.list", "rewards.redemptions.lookup", "rewards.fulfil", "rewards.cancel", "wallet.get"];
    const missing = want.filter((id) => !t.open[id] || t.closed[id]);
    chk("0.1", `คำสั่งของจอชุดแรก ${want.length} ตัวอยู่ใน open`, missing.length === 0, "ครบ", missing);
    const notYet = ["wallet.apply", "points.adjust", "rewards.redeem", "points.expiring", "reviews.list", ...MEMBER_OPS.map((o: Any) => o.id).filter((id: string) => id.startsWith("vouchers."))].filter((id) => t.open[id]);
    chk("0.2", "ของชุดถัดไป (voucher · หักแต้ม · แลกให้ · ใกล้หมดอายุ · รีวิว) ยังปิด", notYet.length === 0, "ปิด", notYet);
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
  const redVisit = await redeem(S.key, memVisit, rwAny);
  const redX = await redeem(X.key, memX, rwX);
  {
    const [o, r, f, v, n] = [await app(owner, "GET", `/members/${memA}/wallet`), await app(reader, "GET", `/members/${memA}/wallet`), await app(fulfiller, "GET", `/members/${memA}/wallet`), await app(staffA, "GET", `/members/${memVisit}/wallet`), await app(nobody, "GET", `/members/${memA}/wallet`)];
    const d = o.body?.data;
    chk("2.1", "เจ้าของเห็นยอดแต้มจริง + รางวัลรอรับพร้อมรหัส", o.status === 200 && d?.points?.balance === (await balance(memA)) && d.rewardsPending?.[0]?.redemptionId === redA.id && d.rewardsPending[0].qrCode === redA.qr, "ตรงฐาน", sum(o));
    chk("2.2", "ไม่มีโค้ด voucher ในคำตอบของใครเลย (หน้าเว็บไม่แสดง)", [o, r, f].every((x) => x.status === 200 && x.body.data.vouchers?.length === 1 && !x.text.includes(vCode)), "ไม่มี", [sum(o), sum(r)]);
    chk("2.3", "ไม่มีสิทธิ์ส่งมอบ → รหัสรับของเป็น null · มีสิทธิ์ → เห็น", r.body?.data?.rewardsPending?.[0]?.qrCode === null && !r.text.includes(redA.qr) && f.body?.data?.rewardsPending?.[0]?.qrCode === redA.qr, "null/เห็น", [r.body?.data?.rewardsPending, f.body?.data?.rewardsPending]);
    chk("2.4", "ช่องในคำตอบ = รายการที่ตกลงเท่านั้น", keysOf(d) === "coupons giftCards points rewardsPending stamps tierBenefits vouchers" && keysOf(d?.vouchers?.[0]) === "expiresAt id kind name status value" && keysOf(d?.rewardsPending?.[0]) === "expiresAt qrCode redemptionId rewardName", "allowlist", [keysOf(d), keysOf(d?.vouchers?.[0])]);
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
    chk("5.1", "มีแค่สิทธิ์ประทับ → 403", denied(noMgr!, 403, "scope_missing"), "403", sum(noMgr!));
    chk("5.2", "เหตุการณ์ตราของสาขา ข · ร้านอื่น · ระบบสมาชิกอื่น · ไม่มีจริง → 404 ข้อความเดียวกัน", hidden.every((r) => denied(r, 404, "not_found")) && new Set(hidden.map((r) => r.body?.error?.message_th)).size === 1, "404", hidden.map(sum));
    chk("5.3", "ไม่มีแถวเปลี่ยน", (await snap()) === s0, "เท่าเดิม", "เปลี่ยน");
    const n0 = await stampsOf(memA, cardFree);
    const [a, b] = [await v(mgrA, evA, `${TAG}-v1`), await v(mgrA, evA, `${TAG}-v1`)];
    const twice = await v(mgrA, evA);
    chk("5.4", "ผู้จัดการสาขา ก ยกเลิกได้ · ส่งซ้ำรหัสเดิม = ผลเดียว · รหัสใหม่ → 409", a.status === 200 && b.status === 200 && (await stampsOf(memA, cardFree)) === n0 - 1 && denied(twice, 409), "−1", [sum(a), sum(b), sum(twice), n0]);
  }

  // ═══ 6 คิดแต้มที่จะได้ ═══
  {
    const q = (w: Who, customerId: string, unitId?: string) => app(w, "POST", "/points/quote-earn", { customerId, cart: { netSatang: 100_000, lines: [], ...(unitId ? { unitId } : {}) } });
    const [ok, own, st] = [await q(staffA, memA), await q(owner, memFar), await q(stamper, memA)];
    chk("6.1", "คิดแต้มจากยอด 1,000 บาท = 40 แต้ม (เซิร์ฟเวอร์คิด)", ok.body?.data?.points === 40 && own.body?.data?.points === 40, "40", [sum(ok), sum(own)]);
    const bad = [await q(staffA, memFar), await q(staffA, memX), await q(owner, memX), await q(staffA, `c${rand}ghost`), await q(staffA, memA, UB), await q(owner, memA, X.units[0])];
    chk("6.2", "สมาชิกสาขา ข · ร้านอื่น · ไม่มีจริง · สาขาที่ไม่ได้ดูแล → 404 · ไม่มีสิทธิ์ดูแต้ม → 403", bad.every((r) => denied(r, 404)) && denied(st, 403), "404/403", [...bad.map(sum), sum(st)]);
  }

  // ═══ 7 ให้แต้ม ═══
  await cool();
  {
    const approval = (await import("@/lib/modules/approval/service" as string)) as Any;
    await approval.createPolicy({ tenantId: S.t }, { name: "QC M5A ปรับแต้ม", entityType: "member.point.adjust", steps: [{ order: 1, approverRole: "OWNER" }] });
    const cr = (w: Who, m: string, points: number, idem?: string) => app(w, "POST", `/members/${m}/points/credit`, { points, reason: "ชดเชย" }, idem);
    const s0 = await snap();
    const bad = [await cr(staffA, memFar, 5), await cr(mgrA, memFar, 5), await cr(staffA, memX, 5), await cr(owner, memX, 5), await cr(owner, `c${rand}ghost`, 5)];
    chk("7.1", "สมาชิกสาขา ข · ร้านอื่น · ไม่มีจริง → 404", bad.every((r) => denied(r, 404, "not_found")), "404", bad.map(sum));
    const no = [await cr(stamper, memA, 5), await cr(reader, memA, 5), await cr(nobody, memA, 5)];
    chk("7.2", "ไม่มี member.point.adjust → 403", no.every((r) => denied(r, 403, "scope_missing")), "403", no.map(sum));
    const over = await cr(staffA, memA, 501);
    const shape = [await app(staffA, "POST", `/members/${memA}/points/credit`, { points: -5, reason: "x" }), await app(staffA, "POST", `/members/${memA}/points/credit`, { points: 5 })];
    chk("7.3", "พนักงานเกินเพดาน 500 → 422 · ติดลบ/ไม่มีเหตุผล → 422 · ทั้งหมดไม่มีแถวเปลี่ยน", denied(over, 422) && shape.every((r) => denied(r, 422, "validation")) && (await snap()) === s0, "422", [sum(over), ...shape.map(sum)]);
    const b0 = await balance(memA);
    const [p1, p2] = [await cr(mgrA, memA, 800, `${TAG}-big`), await cr(mgrA, memA, 800, `${TAG}-big`)];
    const reqs = await P.pointAdjustRequest.count({ where: { tenantId: S.t, customerId: memA } });
    chk("7.4", "ผู้จัดการเกินเพดาน → pending เข้าสายอนุมัติใบเดียว แต้มไม่ขยับ", p1.body?.data?.pending === true && !!p1.body.data.approvalRequestId && p2.body?.data?.approvalRequestId === p1.body.data.approvalRequestId && reqs === 1 && (await balance(memA)) === b0, "pending", [sum(p1), sum(p2), reqs]);
    const [c1, c2] = [await cr(staffA, memA, 120, `${TAG}-c1`), await cr(staffA, memA, 120, `${TAG}-c1`)];
    const led = await P.pointLedger.findFirst({ where: { customerId: memA }, orderBy: { createdAt: "desc" } });
    chk("7.5", "ภายในเพดาน → +120 ทันทีครั้งเดียว · สมุดแต้มบันทึกคนสั่ง", c1.body?.data?.applied === true && isDeepStrictEqual(c1.body.data, c2.body?.data) && (await balance(memA)) === b0 + 120 && c1.body.data.balance === b0 + 120 && JSON.stringify(led).includes(staffA.userId), "+120", [sum(c1), sum(c2), led]);
    const o = await cr(owner, memFar, 900);
    chk("7.6", "เจ้าของไม่จำกัดเพดาน", o.body?.data?.applied === true, "applied", sum(o));
    // ร้านที่สาขาแรกไม่มีระบบแต้ม (WEB-BUGS W15) — เว็บทำได้ แอปต้องทำได้
    const W = await mkShop("w", ["หนึ่ง", "สอง"], (u) => [u[1]!]);
    const mw = await mkMember(W.key, `หลายสาขา${rand}`, W.units[1]!, 9);
    const wo: Who = { tok: tOwner, tenant: W.t, sys: W.sys.MEMBER };
    const [wa, wk] = [await app(wo, "POST", `/members/${mw}/points/credit`, { points: 7, reason: "ชดเชย" }), await api(W.key, "POST", `/members/${mw}/points/credit`, { points: 7, reason: "ชดเชย" })];
    chk("7.7", "สาขาแรกไม่มีระบบแต้ม: แอปให้แต้มได้ (เท่าเว็บ) · REST ของคีย์ตอบ 422 เหมือนเดิม", wa.body?.data?.applied === true && wk.status === 422 && (await balance(mw)) === 7, "200/422", [sum(wa), sum(wk)], "MAJOR");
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
    chk("10.4", "ของที่รับได้เฉพาะสาขา ข · พนักงานสาขา ก ส่งมอบไม่ได้ (ใช้สาขาของตัวเอง)", denied(wrongBranch, 422) && (await statusOf(onlyB.id)) === "PENDING", "422", sum(wrongBranch));
    const visitB = await redeem(S.key, memVisit, rwAny);
    const [g1, g2, g3] = [await f(staffA, redA.id, {}, `${TAG}-f1`), await f(staffA, redA.id, {}, `${TAG}-f1`), await f(staffA, redA.id)];
    const row = await P.rewardRedemption.findUnique({ where: { id: redA.id } });
    const evs = await P.outboxEvent.count({ where: { tenantId: S.t, type: "reward.fulfilled", idempotencyKey: `reward.fulfilled#${redA.id}` } });
    chk("10.5", "ส่งมอบได้ · กดซ้ำทั้งรหัสเดิม/ใหม่ = ผลเดียว · บันทึกคน + สาขาของพนักงาน", g1.status === 200 && g2.status === 200 && g3.status === 200 && row.status === "FULFILLED" && row.fulfilledUnitId === UA && row.fulfilledById === staffA.userId && evs === 1, "ครั้งเดียว", [sum(g1), sum(g2), sum(g3), row, evs]);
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
    chk("11.2", "ยกเลิก → คืน 10 แต้มครั้งเดียว · รหัสเดิมตอบเดิม · รหัสใหม่คืน 0", a.body?.data?.refundedPoints === 10 && b.body?.data?.refundedPoints === 10 && d.body?.data?.refundedPoints === 0 && (await balance(memVisit)) === b0 + 10 && (await statusOf(redVisit.id)) === "CANCELLED", "+10", [sum(a), sum(b), sum(d)]);
    const done = await c(staffA, redA.id);
    chk("11.3", "ส่งมอบแล้วยกเลิกไม่ได้", denied(done, 422), "422", sum(done));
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
    const q = await api(k, "POST", "/points/quote-earn", { customerId: memFar, cart: { netSatang: 100_000, lines: [] } });
    const cards = await api(k, "GET", "/stamps/cards");
    chk("12.5", "คีย์: คิดแต้ม · รายการบัตร = เดิม", q.body?.data?.points === 40 && cards.body?.data?.total === 5, "40/5", [sum(q), cards.body?.data?.total]);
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
