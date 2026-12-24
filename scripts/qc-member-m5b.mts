// QC — ใบ M5b: คำสั่งชุดที่สองของจอแอปสมาชิก (กระเป๋าสิทธิ์ · แลกรางวัล · บัตรของขวัญ · ออก PIN ใหม่) ผ่านทางเข้าแอป `/api/mobile/v1/member/*`
// เกณฑ์: ledger/native-plan/CONTRACT.md ข้อ 3, 8.1 · สัญญาจอ: ledger/native-plan/member/M5B-SCREENS.md · คู่มือ: member/M5B-COMMANDS.md
//
// ยิงผ่าน handler ของ route จริง (ไม่มี server) บนฐาน QC · ร้านชั่วคราว `qc-m5b-<rand>-*` สร้างเองลบเองเมื่อจบ
// ข้อผิดของฐานจำลองด้วย trigger ชั่วคราวที่มีผลเฉพาะร้านทดสอบ (ถอดทุกครั้ง แม้ข้อสอบล้มกลางทาง)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-m5b.mts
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
  cks.push({ id: `M5B-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [M5B-${id}] ${n}${ok ? "" : ` — exp ${exp} | act ${cut(act)}`}`);
};

const rand = randomBytes(4).toString("hex");
const TAG = `qc-m5b-${rand}`;
const FAR = `ไกลบี${rand}`; // ชื่อสมาชิกสาขา ข — ห้ามโผล่ให้คนสาขา ก
const ALIEN = `ลับร้านอื่น${rand}`; // ชื่อสมาชิกร้านอื่น
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEY_IDS: string[] = [];
const TRIGGERS: { name: string; table: string }[] = [];
let faults = 0;
const dropTrigger = async (t: { name: string; table: string }) => {
  await P.$executeRawUnsafe(`DROP TRIGGER IF EXISTS "${t.name}" ON "${t.table}"`);
  await P.$executeRawUnsafe(`DROP FUNCTION IF EXISTS "${t.name}"()`);
};
/** id ที่ทะเบียน op อ้าง (`op.test` · fitness F13.7) — M5.2 = ใบ M5b · S<n> = หมวดของชุดนี้ (M5B-<n>.*) */
console.log(`op ใหม่ที่ชุดนี้ครอบ: ${["M5.2-S10"].join(" ")}`);

type Handler = (req: Request, ctx: { params: Promise<Any> }) => Promise<Response>;
type Res = { status: number; body: Any; text: string };
type Who = { tok: string; tenant: string; sys: string };

try {
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Record<string, Handler>;
  const rest = (await import("@/app/api/v1/member/[...path]/route" as string)) as Record<string, Handler>;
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
    const t = await P.tenant.create({ data: { name: `QC M5B ${s} ${rand}`, slug: `${TAG}-${s}` } });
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
  const mkShop = async (s: string, unitNames: string[]) => {
    const t = await mkTenant(s);
    const units: string[] = [];
    for (const n of unitNames) units.push(await mkUnit(t, `${s}-${n}`));
    const sys: Record<string, string> = {};
    for (const type of ["MEMBER", "POINT", "REWARD", "POS"]) {
      sys[type] = (await createSystem(t, type, `${type} ${rand}`)).id;
      for (const u of type === "POS" ? units.slice(0, 2) : units) await linkUnit(t, sys[type], u);
    }
    await P.membership.create({ data: { userId: uOwner, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    const k = await ak.createApiKey({ tenantId: t }, `QC M5B ${s}`, { scopes: expandBundles(["member-admin"]), systemId: sys.MEMBER, createdById: uOwner });
    KEY_IDS.push(k.id);
    await P.pointSettings.create({ data: { tenantId: t, satangPerPoint: 2500, adjustApprovalOver: 500 } });
    return { t, units, sys: sys as { MEMBER: string; POINT: string; REWARD: string; POS: string }, key: { raw: k.rawKey as string, sys: sys.MEMBER! } };
  };
  const S = await mkShop("a", ["ก", "ข", "ค"]);
  const [UA, UB, UC] = S.units as [string, string, string];
  const X = await mkShop("x", ["อื่น"]);
  const tokenOf = async (userId: string) => (await issueMobileToken(userId, { userAgent: TAG })).token;
  const owner: Who = { tok: await tokenOf(uOwner), tenant: S.t, sys: S.sys.MEMBER };
  const person = async (s: string, role: string, keys: string[], unitAccess: string[]): Promise<Who & { userId: string }> => {
    const userId = await mkUser(s);
    await P.membership.create({ data: { userId, tenantId: S.t, role, permissions: Object.fromEntries(keys.map((k) => [k, true])), unitAccess, acceptedAt: new Date() } });
    return { tok: await tokenOf(userId), tenant: S.t, sys: S.sys.MEMBER, userId };
  };
  const STAFF = ["member.customer.read", "member.loyalty.read", "member.loyalty.stamp", "member.loyalty.fulfil", "member.giftcard.sell"];
  const staffA = await person("staff-a", "STAFF", STAFF, [UA]);
  const staffB = await person("staff-b", "STAFF", STAFF, [UB]);
  const staffAB = await person("staff-ab", "STAFF", STAFF, [UA, UB]);
  const fulfiller = await person("fulfiller", "STAFF", ["member.loyalty.fulfil"], [UA]);
  const reader = await person("reader", "STAFF", ["member.customer.read", "member.loyalty.read"], [UA]);
  const mgr = await person("mgr", "MANAGER", [], ["*"]);
  const cardMgrA = await person("card-mgr-a", "MANAGER", ["member.giftcard.manage"], [UA]);
  const cardMgrB = await person("card-mgr-b", "MANAGER", ["member.giftcard.manage"], [UB]);
  const nobody = await person("nobody", "STAFF", ["kanban.board.read"], [UA]);

  const phone = (i: number) => `08${String(10_000_000 + ((parseInt(rand, 16) + i * 7919) % 89_999_999))}`;
  let nMem = 0;
  const mkMember = async (k: typeof S.key, firstName: string, homeUnitId: string) => must(await api(k, "POST", "/members", { firstName, phone: phone(++nMem), source: "WALK_IN", homeUnitId }), `member ${firstName}`).customerId as string;
  const credit = async (k: typeof S.key, id: string, points: number) => void must(await api(k, "POST", `/members/${id}/points/credit`, { points, reason: "ตั้งต้น" }), "credit");
  const memA = await mkMember(S.key, `ใกล้${rand}`, UA);
  const memFar = await mkMember(S.key, FAR, UB);
  const memX = await mkMember(X.key, ALIEN, X.units[0]!);
  for (const id of [memA, memFar]) await credit(S.key, id, 400);
  await credit(X.key, memX, 400);

  const mkCard = async (k: typeof S.key, name: string, x: Any = {}) =>
    must(await api(k, "POST", "/stamps/cards", { name: `${name} ${rand}`, slots: 10, ruleKind: "MANUAL", rewardKind: "POINTS", rewardConfig: { points: 5 }, ...x, ruleConfig: { perDayMax: 50, ...(x.ruleConfig ?? {}) } }), `card ${name}`).id as string;
  const mkReward = async (k: typeof S.key, name: string, x: Any = {}) => must(await api(k, "POST", "/rewards", { name: `${name} ${rand}`, kind: "ITEM", pointsCost: 10, stock: 50, ...x }), `reward ${name}`).id as string;
  const cardFree = await mkCard(S.key, "ทั่วไป");
  const rwAny = await mkReward(S.key, "แก้ว");
  const rwX = await mkReward(X.key, "ของร้านอื่น");

  const balance = async (customerId: string) => (await P.pointLedger.aggregate({ where: { customerId }, _sum: { delta: true } }))._sum.delta ?? 0;
  const balanceRow = async (customerId: string) => (await P.pointBalance.findFirst({ where: { customerId } }))?.balance ?? 0;
  const stampsOf = async (customerId: string, cardId: string) => (await P.stampCardProgress.findFirst({ where: { customerId, cardId, completedAt: null } }))?.stamps ?? 0;
  const nRed = (w: Any) => P.rewardRedemption.count({ where: { tenantId: S.t, ...w } }) as Promise<number>;
  const cool = () => P.chatRateBucket.deleteMany({ where: { AND: [{ OR: [...USERS, ...TENANTS].map((u) => ({ key: { contains: u } })) }, { NOT: { key: { contains: "staff-pin" } } }] } });
  const hint = (r: Res) => r.body?.error?.hint as string | undefined;
  /** ปฏิเสธแน่นอนพร้อมรหัสเหตุผลที่จอแปลได้ */
  const refused = (r: Res, h: string) => denied(r, 409, "state_conflict") && hint(r) === h;

  /** ข้อผิดพลาดของฐานจริง: trigger ของร้านทดสอบโยน SQLSTATE ที่กำหนดตอนเพิ่มแถว (ถอดทันทีหลังใช้) */
  const faulty = async <T,>(table: string, cond: string, fn: () => Promise<T>, state = "40P01"): Promise<T> => {
    const name = `qcm5b_${rand}_${++faults}`;
    await P.$executeRawUnsafe(`CREATE FUNCTION "${name}"() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${S.t}' AND (${cond}) THEN RAISE EXCEPTION 'deadlock detected (qc)' USING ERRCODE = '${state}'; END IF; RETURN NEW; END $f$`);
    TRIGGERS.push({ name, table });
    await P.$executeRawUnsafe(`CREATE TRIGGER "${name}" BEFORE INSERT ON "${table}" FOR EACH ROW EXECUTE FUNCTION "${name}"()`);
    try {
      return await fn();
    } finally {
      await dropTrigger({ name, table });
    }
  };

  const { MEMBER_APP_ACCESS: T } = await import("@/lib/modules/member/api/app-access");
  const { MEMBER_OPS } = await import("@/lib/modules/member/api/registry");
  // ═══ 0 ตาราง ═══
  {
    const { appAccessProblems } = await import("@/lib/api/app-access");
    const want = ["wallet.get", "rewards.list", "rewards.redeem", "giftcards.settings.get", "giftcards.balance", "giftcards.sell", "giftcards.reload", "giftcards.pin.reissue"];
    const missing = want.filter((id) => !T.open[id] || T.closed[id]);
    chk("0.1", `คำสั่งของจอชุดที่สอง ${want.length} ตัวอยู่ใน open`, missing.length === 0, "ครบ", missing);
    const notYet = MEMBER_OPS.map((o: Any) => o.id).filter((id: string) => (/^(vouchers|coupons)\./.test(id) || ["wallet.apply", "wallet.quote", "giftcards.list", "giftcards.use", "giftcards.transfer", "giftcards.suspend", "giftcards.settings.set", "giftcards.preRegVat", "rewards.create", "rewards.update", "rewards.toggle"].includes(id)) && T.open[id]);
    chk("0.2", "นอกขอบเขต (voucher · คูปอง · ใช้/โอน/ระงับบัตร · รายการบัตร · ตั้งค่า) ยังปิด", notYet.length === 0, "ปิด", notYet);
    chk("0.3", "ตารางตรงกับทะเบียน", appAccessProblems(MEMBER_OPS, T).length === 0, "ไม่มีปัญหา", appAccessProblems(MEMBER_OPS, T));
    const re = MEMBER_OPS.find((o: Any) => o.id === "giftcards.pin.reissue") as Any;
    chk("0.4", "ออก PIN ใหม่ = คำสั่งอันตราย (ต้องยืนยัน + เหตุผล) · สิทธิ์ดูแลบัตร · ไม่มีเครื่องมือ MCP · PIN ไม่ถูกเก็บ", re?.kind === "danger" && re.action === "member.giftcard.manage" && !re.tool && (re.replaySecrets ?? []).includes("pin"), "danger", re && { kind: re.kind, action: re.action, tool: re.tool, rs: re.replaySecrets });
  }

  // ═══ 1 กระเป๋าสิทธิ์ ═══
  {
    must(await api(S.key, "POST", "/vouchers", { customerIds: [memA], origin: "API", adhoc: { kind: "FIXED", value: 5_000, config: { minSatang: 30_000 }, validDays: 30 } }), "voucher min");
    must(await api(S.key, "POST", "/vouchers", { customerIds: [memA], origin: "API", adhoc: { kind: "FIXED", value: 7_000, validDays: 30 } }), "voucher no min");
    const w = async (who: Who) => app(who, "GET", `/members/${memA}/wallet`);
    const [o, s, f, r, m] = [await w(owner), await w(staffA), await w(fulfiller), await w(reader), await w(mgr)];
    const can = [o, s, f, r, m].map((x) => x.body?.data?.can);
    chk("1.1", "กระเป๋าบอกงานที่คนนี้ทำได้ (แลก · ขายบัตร) ตามสิทธิ์จริง", isDeepStrictEqual(can, [{ redeem: true, sellGiftCard: true }, { redeem: true, sellGiftCard: true }, { redeem: true, sellGiftCard: false }, { redeem: false, sellGiftCard: false }, { redeem: true, sellGiftCard: true }]), "ตามสิทธิ์", can);
    const vs = (s.body?.data?.vouchers ?? []) as Any[];
    chk("1.2", "voucher มีขั้นต่ำ (ไม่มี = null) และไม่มีโค้ด/ค่าตั้งอื่น", vs.length === 2 && vs.find((v) => v.value === 5_000)?.minSatang === 30_000 && vs.find((v) => v.value === 7_000)?.minSatang === null && vs.every((v) => keysOf(v) === "expiresAt id kind minSatang name status value"), "30000/null", vs);
    chk("1.3", "ช่องระดับบนสุดของกระเป๋า = รายการที่ตกลง", keysOf(s.body?.data) === "can coupons giftCards points rewardsPending stamps tierBenefits vouchers", "allowlist", keysOf(s.body?.data));
  }

  // ═══ 2 รายการของรางวัล ═══
  await cool();
  {
    const [o, f, r, n] = [await app(owner, "GET", "/rewards"), await app(fulfiller, "GET", "/rewards"), await app(reader, "GET", "/rewards"), await app(nobody, "GET", "/rewards")];
    chk("2.1", "คนส่งมอบเห็นแคตตาล็อก · อ่านแต้มได้อย่างเดียว/ไม่มีสิทธิ์ → 403", o.status === 200 && f.status === 200 && denied(r, 403, "scope_missing") && denied(n, 403), "200/403", [o, f, r, n].map(sum));
    const row = (f.body?.data?.items ?? []).find((x: Any) => x.id === rwAny);
    chk("2.2", "ช่องของแถว = รายการที่จออ่าน (ไม่มีสถิติ รูป โควตา ลำดับ) · ไม่มีของร้านอื่น", keysOf(row) === "active description endAt id name pickupDays pointsCost showToCustomer stampCardId stampsCost startAt stock tierDefIds unitIds" && !f.text.includes(rwX), "allowlist", keysOf(row));
  }

  // ═══ 3 แลกรางวัล ═══
  await cool();
  const redeem = (w: Who, m: string, body: Any, idem?: string) => app(w, "POST", `/members/${m}/rewards/redeem`, body, idem);
  {
    const s0 = [await nRed({}), await balance(memA), await balance(memFar)];
    const [rd, nb] = [await redeem(reader, memA, { rewardId: rwAny }), await redeem(nobody, memA, { rewardId: rwAny })];
    chk("3.1", "ไม่มีสิทธิ์ส่งมอบ → แลกให้ไม่ได้ (เข้มกว่าเว็บ)", denied(rd, 403, "scope_missing") && denied(nb, 403), "403", [sum(rd), sum(nb)]);
    const hidden = [];
    for (const m of [memFar, memX, `c${rand}ghost`]) hidden.push(await redeem(staffA, m, { rewardId: rwAny }));
    hidden.push(await redeem(owner, memX, { rewardId: rwAny }), await redeem(staffA, memA, { rewardId: rwX }));
    chk("3.2", "สมาชิกสาขาอื่น · ร้านอื่น · ไม่มีจริง · ของรางวัลร้านอื่น → 404", hidden.every((r) => denied(r, 404, "not_found")), "404", hidden.map(sum));
    const [own, ux, multi] = [await redeem(staffA, memA, { rewardId: rwAny, unitId: UB }), await redeem(owner, memA, { rewardId: rwAny, unitId: X.units[0] }), await redeem(staffAB, memA, { rewardId: rwAny })];
    chk("3.3", "สาขาที่ไม่ได้ดูแล/ร้านอื่น → 404 · ดูแลหลายสาขาแล้วไม่ส่ง → 422 ชี้ช่อง unitId", denied(own, 404) && denied(ux, 404) && denied(multi, 422, "validation") && multi.body.error.details?.[0]?.path === "unitId", "404/404/422", [sum(own), sum(ux), sum(multi)]);
    chk("3.4", "ที่ปฏิเสธไม่มีใบแลก/แต้มไม่ขยับ", isDeepStrictEqual([await nRed({}), await balance(memA), await balance(memFar)], s0), JSON.stringify(s0), "เปลี่ยน");

    const K = `${TAG}-red-1`;
    const [a, again] = [await redeem(fulfiller, memA, { rewardId: rwAny }, K), await redeem(fulfiller, memA, { rewardId: rwAny }, K)];
    const row = a.body?.data?.redemptionId ? await P.rewardRedemption.findUnique({ where: { id: a.body.data.redemptionId } }) : null;
    chk("3.5", "มีแค่สิทธิ์ส่งมอบก็แลกให้ได้ → ได้รหัส/QR จริง · ตัดแต้มครั้งเดียว", a.status === 200 && keysOf(a.body.data) === "code expiresAt qrCode redemptionId" && row?.qrCode === a.body.data.qrCode && row.code === a.body.data.code && row.status === "PENDING" && (await balance(memA)) === s0[1]! - 10, "200", [sum(a), await balance(memA)]);
    chk("3.6", "ส่งซ้ำรหัสเดิม = ใบเดิมพร้อมรหัส/QR ไม่ตัดซ้ำ", again.status === 200 && isDeepStrictEqual(again.body.data, a.body?.data) && (await nRed({ customerId: memA })) === 1, "ใบเดิม", [sum(a), sum(again)]);
    const other = await redeem(owner, memA, { rewardId: rwAny, unitId: UA }, K);
    chk("3.7", "คนละคนใช้ค่ารหัสกันซ้ำเดียวกัน = คนละรายการ", other.status === 200 && other.body.data.redemptionId !== a.body?.data?.redemptionId, "คนละใบ", sum(other));
    const nowIn = await app(fulfiller, "POST", `/rewards/redemptions/${a.body?.data?.redemptionId}/fulfil`, {});
    chk("3.8", "ต่อด้วย \"ส่งมอบเลย\" ได้ทันที", nowIn.status === 200 && nowIn.body.data.ok === true, "ok", sum(nowIn));

    // เหตุผลที่ปฏิเสธ
    await cool();
    const day = 86_400_000;
    const cases: [string, Any, string][] = [
      ["แต้มไม่พอ", { pointsCost: 99_999 }, "points_not_enough"],
      ["ตราไม่พอ", { pointsCost: 0, stampCardId: cardFree, stampsCost: 5 }, "stamps_not_enough"],
      ["ของหมด", { stock: 0 }, "reward_out_of_stock"],
      ["ระดับไม่ถึง", { tierDefIds: [`tier${rand}`] }, "reward_tier_required"],
      ["คนละสาขา", { unitIds: [UB] }, "reward_unit_mismatch"],
      ["ยังไม่เปิด", { startAt: new Date(Date.now() + day).toISOString() }, "reward_closed"],
      ["หมดเขต", { endAt: new Date(Date.now() - day).toISOString() }, "reward_closed"],
    ];
    const bad: string[] = [];
    const before = [await balance(memA), await nRed({ customerId: memA })];
    for (const [name, x, h] of cases) {
      const id = await mkReward(S.key, name, x);
      const key = `${TAG}-why-${h}-${bad.length}-${id}`;
      const [r, r2] = [await redeem(staffA, memA, { rewardId: id }, key), await redeem(staffA, memA, { rewardId: id }, key)];
      if (!refused(r, h) || !refused(r2, h) || !/[A-Za-z]/.test(r.body.error.message_en)) bad.push(`${name}: ${sum(r)} hint=${hint(r)}`);
      if (x.stock === 0) {
        await P.reward.update({ where: { id }, data: { stock: 1 } });
        const ok = await redeem(staffA, memA, { rewardId: id }, key);
        if (ok.status !== 200) bad.push(`เติมของแล้วรหัสเดิม: ${sum(ok)}`);
        else await app(staffA, "POST", `/rewards/redemptions/${ok.body.data.redemptionId}/cancel`, { reason: "คืนให้ข้อสอบ" });
      }
    }
    const off = await mkReward(S.key, "ปิดอยู่");
    await P.reward.update({ where: { id: off }, data: { active: false } });
    const cl = await redeem(staffA, memA, { rewardId: off });
    if (!refused(cl, "reward_closed")) bad.push(`ปิดใช้งาน: ${sum(cl)} hint=${hint(cl)}`);
    chk("3.9", "ปฏิเสธพร้อมรหัสเหตุผลทุกแบบ (409) · แก้เหตุแล้วส่งรหัสเดิมได้", bad.length === 0, "ครบ", bad);
    chk("3.10", "ที่ปฏิเสธไม่ตัดแต้ม", (await balance(memA)) === before[0], String(before[0]), await balance(memA));

    // โควตาต่อเดือน + ชิ้นสุดท้าย + แต้มพอครั้งเดียว
    await cool();
    const monthly = await mkReward(S.key, "เดือนละชิ้น", { perMemberMonthly: 1 });
    const mM = await mkMember(S.key, `โควตา${rand}`, UA);
    await credit(S.key, mM, 200);
    const qs = await Promise.all(Array.from({ length: 6 }, () => redeem(staffA, mM, { rewardId: monthly })));
    chk("3.11", "โควตาเดือนละ 1 ยิงพร้อมกัน 6 เครื่อง ได้ 1 ที่เหลือบอกเหตุ", qs.filter((r) => r.status === 200).length === 1 && qs.filter((r) => refused(r, "reward_monthly_limit")).length === 5 && (await nRed({ customerId: mM })) === 1 && (await balance(mM)) === 190, "1/5", qs.map(sum));
    const last = await mkReward(S.key, "ชิ้นสุดท้าย", { stock: 1 });
    const two = [await mkMember(S.key, `แย่งหนึ่ง${rand}`, UA), await mkMember(S.key, `แย่งสอง${rand}`, UA)];
    for (const id of two) await credit(S.key, id, 100);
    const ls = await Promise.all([0, 1, 0, 1].map((i) => redeem(staffA, two[i]!, { rewardId: last })));
    const st = (await P.reward.findUnique({ where: { id: last } })).stock;
    chk("3.12", "ของชิ้นสุดท้าย 4 คำขอพร้อมกัน (2 คน) ได้ 1 · สต็อก 0 ไม่ติดลบ · คนแพ้ไม่เสียแต้ม", ls.filter((r) => r.status === 200).length === 1 && ls.filter((r) => refused(r, "reward_out_of_stock")).length === 3 && st === 0 && (await balance(two[0]!)) + (await balance(two[1]!)) === 190, "1/3", [ls.map(sum), st]);
    const once = await mkMember(S.key, `พอครั้งเดียว${rand}`, UA);
    await credit(S.key, once, 15);
    const os = await Promise.all(Array.from({ length: 5 }, () => redeem(staffA, once, { rewardId: rwAny })));
    chk("3.13", "แต้มพอครั้งเดียว 5 เครื่องพร้อมกัน ได้ 1 · ยอดไม่ติดลบ", os.filter((r) => r.status === 200).length === 1 && os.filter((r) => refused(r, "points_not_enough")).length === 4 && (await balance(once)) === 5 && (await balanceRow(once)) === 5, "1/4", os.map(sum));

    // ฐานข้อมูลสะดุด
    await cool();
    const db0 = [await balance(memA), await nRed({ customerId: memA })];
    const KD = `${TAG}-red-db`;
    const states: string[] = [];
    const dbs: Res[] = [];
    for (const s of ["40P01", "40001", "57014"]) {
      dbs.push(await faulty("RewardRedemption", "true", () => redeem(staffA, memA, { rewardId: rwAny }, KD), s));
      states.push(sum(dbs.at(-1)!));
    }
    chk("3.14", "ฐานข้อมูลสะดุดกลางทาง → 503 (ไม่ใช่ปฏิเสธ 4xx) และไม่ตัดแต้ม", dbs.every((r) => denied(r, 503, "upstream_unavailable")) && isDeepStrictEqual([await balance(memA), await nRed({ customerId: memA })], db0), "503×3", states);
    const rec = await redeem(staffA, memA, { rewardId: rwAny }, KD);
    chk("3.15", "ฐานกลับมาแล้วส่งรหัสเดิม → แลกได้ครั้งเดียว", rec.status === 200 && (await balance(memA)) === db0[0]! - 10 && (await nRed({ customerId: memA })) === db0[1]! + 1, "200", sum(rec));
    const restDb = await api(S.key, "POST", `/members/${memA}/rewards/redeem`, { rewardId: rwAny });
    chk("3.16", "คีย์ API: รูปคำตอบเดิม (มีต้นทุน)", restDb.status === 200 && keysOf(restDb.body.data) === "code expiresAt pointsCost qrCode redemptionId stampsCost", "เดิม", keysOf(restDb.body?.data), "MAJOR");
  }

  // ═══ 4 ลำดับล็อก แลก × ประทับ ═══
  await cool();
  const stampMod = (await import("@/lib/modules/stamp")) as Any;
  const rewardMod = (await import("@/lib/modules/reward")) as Any;
  const sctx = { tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: null };
  {
    const both = await mkCard(S.key, "ครบแล้วได้แต้ม", { slots: 3, rewardConfig: { points: 7 } });
    const rwBoth = await mkReward(S.key, "แต้ม+ตรา", { pointsCost: 10, stampCardId: both, stampsCost: 1, stock: 500 });
    const m = await mkMember(S.key, `ล็อก${rand}`, UA);
    await credit(S.key, m, 5_000);
    const stampOnce = async (who = m) => must(await api(S.key, "POST", `/members/${who}/stamps`, { cardId: both }), "stamp");
    /** ถือล็อกตราไว้ แล้วดูว่างานที่รออยู่ (`start`) ถือแถวที่ `probe` อ่านไปก่อนแล้วไหม · false = ถือ (ลำดับสวนกัน = deadlock ได้) */
    const probeOrder = async (who: string, start: () => Promise<Any>, probes: string[]): Promise<{ free: boolean[]; waited: boolean; out: Any }> => {
      let p: Promise<Any> | null = null;
      const res = await P.$transaction(async (tx: Any) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`stamp:${both}:${who}`}, 0))`;
        const pid = (await tx.$queryRaw`SELECT pg_backend_pid() AS pid`)[0].pid as number;
        p = start().catch((e: Any) => ({ thrown: String(e?.message ?? e) }));
        let waited = false;
        for (let i = 0; i < 100 && !waited; i++) {
          await new Promise((r) => setTimeout(r, 100));
          waited = ((await P.$queryRaw`SELECT count(*)::int AS n FROM pg_stat_activity WHERE ${pid} = ANY(pg_blocking_pids(pid))`)[0].n as number) > 0;
        }
        const free: boolean[] = [];
        for (const q of probes) {
          await tx.$executeRawUnsafe("SAVEPOINT s");
          try {
            await tx.$queryRawUnsafe(q);
            free.push(true);
          } catch {
            free.push(false);
          }
          await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT s");
        }
        return { free, waited };
      }, { timeout: 30_000, maxWait: 15_000 });
      return { ...res, out: await p! };
    };
    const balLock = (id: string) => `SELECT 1 FROM "PointBalance" WHERE "customerId" = '${id}' FOR UPDATE NOWAIT`;
    const rwLock = `SELECT 1 FROM "Reward" WHERE id = '${rwBoth}' FOR NO KEY UPDATE NOWAIT`;
    await stampOnce();
    const a = await probeOrder(m, () => redeem(staffA, m, { rewardId: rwBoth }), [balLock(m), rwLock]);
    chk("4.1", "แลกแต้ม+ตรา: รอล็อกตราโดยยังไม่ถือแถวยอดแต้มและแถวรางวัล", a.waited && a.free.every(Boolean) && a.out.status === 200, "ว่างทั้งคู่", [a.waited, a.free, a.out?.text ?? a.out]);
    const rid = a.out.body?.data?.redemptionId as string;
    const b = await probeOrder(m, () => app(staffA, "POST", `/rewards/redemptions/${rid}/cancel`, { reason: "ทดสอบ" }), [balLock(m), rwLock]);
    chk("4.2", "ยกเลิกคืนแต้ม+ตรา: ลำดับเดียวกัน", b.waited && b.free.every(Boolean) && b.out.status === 200 && b.out.body.data.refundedPoints === 10 && b.out.body.data.refundedStamps === 1, "ว่างทั้งคู่", [b.waited, b.free, b.out?.text ?? b.out]);
    const r3 = await redeem(staffA, m, { rewardId: rwBoth });
    await P.rewardRedemption.update({ where: { id: r3.body?.data?.redemptionId ?? "" }, data: { expiresAt: new Date(Date.now() - 1_000) } });
    const c = await probeOrder(m, () => rewardMod.expireDue(), [balLock(m), rwLock]);
    chk("4.3", "ใบแลกหมดอายุ (งานประจำวัน): ลำดับเดียวกัน", c.waited && c.free.every(Boolean) && (await P.rewardRedemption.findUnique({ where: { id: r3.body.data.redemptionId } })).status === "CANCELLED", "ว่างทั้งคู่", [c.waited, c.free, c.out]);
    const [keep, gone] = [await mkMember(S.key, `เก็บ${rand}`, UA), await mkMember(S.key, `รวม${rand}`, UA)];
    for (const id of [keep, gone]) { await credit(S.key, id, 50); await stampOnce(id); await stampOnce(id); }
    const mergeMembers = ((await import("@/lib/modules/member/profile")) as Any).mergeMembers;
    const mctx = { tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: uOwner };
    const mg = await probeOrder(keep, () => mergeMembers(mctx, { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} }, { keepId: keep, mergeId: gone, fieldChoices: {}, confirm: "MERGE" }), [balLock(keep)]);
    const kept = await P.stampCardProgress.findMany({ where: { customerId: keep, cardId: both }, orderBy: { cycle: "asc" } });
    chk("4.4", "รวมสมาชิก: รอล็อกตราก่อนแตะยอดแต้ม · ตรา 2+2 ครบใบ ได้แต้มรางวัลครั้งเดียว เหลือ 1", mg.waited && mg.free.every(Boolean) && !mg.out?.thrown && (await balance(keep)) === 107 && kept.length === 2 && kept[1].stamps === 1, "ว่าง", [mg.waited, mg.free, mg.out, await balance(keep), kept.map((k: Any) => k.stamps)]);

    // ยิงจริงพร้อมกันหลายรอบ
    const bads: string[] = [];
    let wins = 0;
    let fulls = 0;
    /** เหลื่อมเวลาเริ่มให้สองฝั่งได้ล็อกก่อนสลับกัน (ทางประทับสั้นกว่าทางแลก — เริ่มพร้อมกันเป๊ะ ประทับชนะทุกรอบ) */
    const late = <T,>(ms: number, fn: () => Promise<T>) => new Promise((r) => setTimeout(r, ms)).then(fn);
    for (let i = 0; i < 40; i++) {
      if (i % 8 === 0) await cool();
      const who = await mkMember(S.key, `รอบ${i}ย${rand}`, UA);
      await credit(S.key, who, 100);
      await stampOnce(who); await stampOnce(who); // 2/3
      const [r, s, r2] = await Promise.all([redeem(staffA, who, { rewardId: rwBoth }), late((i % 10) * 12, () => api(S.key, "POST", `/members/${who}/stamps`, { cardId: both })), redeem(staffA, who, { rewardId: rwBoth })]);
      const okR = [r, r2].filter((x) => x.status === 200).length;
      wins += okR;
      const legal = [r, r2].every((x) => x.status === 200 || refused(x, "stamps_not_enough")) && s.status === 200;
      const done = s.body?.data?.completed === true ? 1 : 0;
      fulls += done;
      const pts = (await balance(who)) === 100 - 10 * okR + 7 * done && (await balanceRow(who)) === (await balance(who));
      const left = await stampsOf(who, both);
      if (!legal || !pts || left !== 3 - okR - 3 * done) bads.push(`#${i} ${r.status}/${r2.status}/${s.status} hint=${hint(r)}/${hint(r2)} แต้ม=${await balance(who)} ตรา=${left} ครบ=${done} ${s.status !== 200 ? sum(s) : ""}`);
    }
    chk("4.5", "แลก 2 เครื่อง + ประทับดวงที่ครบใบ พร้อมกัน 40 รอบ (ทั้งสองฝั่งมีรอบที่ชนะ): ไม่มีข้อผิดของฐาน ยอดแต้มและตราตรงสูตรทุกรอบ", bads.length === 0 && wins > 0 && fulls > 0, "0 เพี้ยน", [wins, fulls, bads]);
  }

  // ═══ 5 ตราจากบิลอัตโนมัติ ═══
  await cool();
  {
    const mk = (name: string, x: Any = {}) => mkCard(S.key, name, { ruleKind: "PER_SALE_MIN", rewardConfig: { points: 5 }, ...x });
    const auto = await mk("บิล ก");
    const auto2 = await mk("บิล ข");
    const wrongUnit = await mk("บิลสาขา ข", { unitIds: [UB] });
    const m = await mkMember(S.key, `บิล${rand}`, UA);
    let nSale = 0;
    const sale = async (memberId: string) => (await P.posSale.create({ data: { tenantId: S.t, unitId: UA, systemId: S.sys.POS, memberId, idempotencyKey: `${TAG}-sale-${++nSale}`, receiptNo: `Q${rand}-${nSale}`, status: "PAID", subtotalSatang: 10_000, grandTotalSatang: 10_000 } })).id as string;
    const evs = (saleId: string) => P.stampEvent.findMany({ where: { tenantId: S.t, refType: "SALE", refId: saleId }, include: { progress: true } });
    const run = async (saleId: string) => {
      try { return { ok: true, r: await stampMod.autoStampFromSale(sctx, { saleId }) }; } catch (e) { return { ok: false, r: String((e as Error)?.message ?? e).slice(0, 200) }; }
    };
    const s1 = await sale(m);
    const [x1, x2] = [await run(s1), await run(s1)];
    chk("5.1", "ใบที่ไม่เข้าเกณฑ์ (คนละสาขา) ถูกข้าม ไม่ทำให้คิวล้ม · ใบอื่นได้ตรา · รันซ้ำไม่เพิ่ม", x1.ok && x1.r.events.length === 2 && x2.ok && x2.r.events.length === 0 && !(await evs(s1)).some((e: Any) => e.progress.cardId === wrongUnit), "2/0", [x1, x2]);
    const noMem = await run(await sale(memX));
    chk("5.2", "ลูกค้าไม่ใช่สมาชิกของระบบนี้ → จบเงียบ", noMem.ok && noMem.r.events.length === 0, "ว่าง", noMem);
    const prog = (await P.stampCardProgress.findFirst({ where: { customerId: m, cardId: auto } })).id as string;
    const s2 = await sale(m);
    const boom = await faulty("StampEvent", `NEW."progressId" = '${prog}'`, () => run(s2));
    const after = await evs(s2);
    const trace = (await P.posSale.findUnique({ where: { id: s2 } })).stampEventIds as string[];
    chk("5.3", "ฐานสะดุดที่ใบหนึ่ง → โยนให้คิวรู้ (ไม่เงียบ) · ใบอื่นได้ตราและบิลจำร่องรอยไว้", !boom.ok && after.length === 1 && after[0].progress.cardId === auto2 && isDeepStrictEqual(trace, [after[0].id]), "โยน + 1 ใบ", [boom, after.length, trace]);
    const retry = await run(s2);
    const all = await evs(s2);
    const trace2 = (await P.posSale.findUnique({ where: { id: s2 } })).stampEventIds as string[];
    chk("5.4", "คิวลองใหม่ → ใบที่ขาดได้ตรา ใบที่ได้แล้วไม่ซ้ำ", retry.ok && all.length === 2 && new Set(all.map((e: Any) => e.progress.cardId)).size === 2 && trace2.length === 2, "ครบ 2", [retry, all.length, trace2.length]);
    // สะดุดครั้งเดียว: ลองเองแล้วผ่าน ไม่ต้องรอคิว
    await P.$executeRawUnsafe(`CREATE SEQUENCE "qcm5b_seq_${rand}"`);
    const s3 = await sale(m);
    const once = await faulty("StampEvent", `NEW."progressId" = '${prog}' AND nextval('"qcm5b_seq_${rand}"') = 1`, () => run(s3));
    await P.$executeRawUnsafe(`DROP SEQUENCE IF EXISTS "qcm5b_seq_${rand}"`);
    chk("5.5", "สะดุดครั้งเดียว → ลองใหม่เองทันที ได้ตราครบ ไม่ซ้ำ", once.ok && (await evs(s3)).length === 2, "2", [once, (await evs(s3)).length]);
  }

  // ═══ 6 บัตรของขวัญ: ตั้งค่าที่หน้าร้านเห็น ═══
  await cool();
  const G = (await import("@/lib/modules/giftcard")) as Any;
  const ownerActor = { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} };
  const gctx = { tenantId: S.t, systemId: S.sys.MEMBER, posSystemId: S.sys.POS, actorUserId: uOwner };
  const setG = (x: Any) => G.setSettings(gctx, ownerActor, x);
  await setG({ enabled: true, reloadable: true, denominations: [50_000, 100_000] });
  {
    const g = (w: Who) => app(w, "GET", "/giftcards/settings");
    const [o, s, r, cm, n] = [await g(owner), await g(staffA), await g(reader), await g(cardMgrA), await g(nobody)];
    chk("6.1", "หน้าร้านอ่านค่าที่ต้องใช้ได้ + บอกว่าขาย/ออก PIN ใหม่ได้ไหม", isDeepStrictEqual([o, s, r, cm].map((x) => x.body?.data?.can), [{ sell: true, reissuePin: true }, { sell: true, reissuePin: false }, { sell: false, reissuePin: false }, { sell: true, reissuePin: true }]) && denied(n, 403), "ตามสิทธิ์", [o, s, r, cm, n].map(sum));
    chk("6.2", "ช่อง = ที่จออ่านเท่านั้น (ไม่มีค่าบัญชี/ภาษี) · บอกว่าผูกระบบขายแล้ว", keysOf(s.body?.data) === "can denominations enabled expiryMonths posReady reloadable" && s.body.data.enabled === true && s.body.data.reloadable === true && s.body.data.posReady === true && isDeepStrictEqual(s.body.data.denominations, [50_000, 100_000]), "allowlist", sum(s));
    const staffC = await person("staff-c", "STAFF", STAFF, [UC]);
    const c = await g(staffC);
    chk("6.3", "สาขาที่ไม่ผูกระบบขาย → posReady false", c.status === 200 && c.body.data.posReady === false, "false", sum(c));
  }

  // ═══ 7 ขายบัตร ═══
  await cool();
  const pay = (satang: number, type = "CASH") => [{ type, amountSatang: satang }];
  const sellBody = (x: Any = {}) => ({ satang: 50_000, recipient: { print: true }, payMethods: pay(x.satang ?? 50_000), unitId: UA, ...x });
  const sell = (w: Who, x: Any = {}, idem?: string) => app(w, "POST", "/giftcards", sellBody(x), idem);
  const cards = (w: Any = {}) => P.giftCard.count({ where: { tenantId: S.t, ...w } }) as Promise<number>;
  /** ทุกที่ที่เก็บคำตอบ/บันทึกของคำสั่ง (แถวกันซ้ำ · audit · ถังจำกัดอัตรา · บันทึกระบบ) */
  const stores = async () => {
    const [i, a, b, o] = await Promise.all([P.apiIdempotency.findMany({ where: { tenantId: S.t } }), P.auditLog.findMany({ where: { tenantId: S.t } }), P.chatRateBucket.findMany({ where: { OR: [...USERS, S.t].map((u) => ({ key: { contains: u } })) } }), P.opsEvent.findMany({ where: { tenantId: S.t } })]);
    return JSON.stringify([i, a, b, o]);
  };
  let sold: Any = null;
  {
    const [rd, nb] = [await sell(reader), await sell(nobody)];
    chk("7.1", "ไม่มีสิทธิ์ขายบัตร → 403", denied(rd, 403, "scope_missing") && denied(nb, 403), "403", [sum(rd), sum(nb)]);
    const hid = [await sell(staffA, { buyerCustomerId: memFar }), await sell(staffA, { recipient: { customerId: memFar } }), await sell(staffA, { buyerCustomerId: memX }), await sell(owner, { recipient: { customerId: memX } }), await sell(staffA, { unitId: UB }), await sell(owner, { unitId: X.units[0] })];
    chk("7.2", "ผู้ซื้อ/ผู้รับสาขาอื่น-ร้านอื่น · สาขาที่ไม่ได้ดูแล/ร้านอื่น → 404", hid.every((r) => denied(r, 404, "not_found")), "404", hid.map(sum));
    const inv = [await sell(staffA, { payMethods: pay(50_000, "DEPOSIT") }), await sell(staffA, { payMethods: pay(50_000, "ROOM_CHARGE") }), await sell(staffA, { satang: 0, payMethods: pay(1) }), await sell(staffA, { satang: 200_000_000, payMethods: pay(200_000_000) }), await sell(staffA, { expiresAt: new Date().toISOString() }), await sell(staffA, { payMethods: pay(40_000) })];
    chk("7.3", "มัดจำ/ลงห้อง · ยอด 0 · เกิน 1 ล้านบาท · กำหนดวันหมดอายุเอง · จ่ายไม่ตรงยอด → 422", inv.every((r) => denied(r, 422)), "422", inv.map(sum));
    chk("7.4", "ที่ปฏิเสธไม่มีบัตร/บิลเกิดขึ้น", (await cards()) === 0 && (await P.posSale.count({ where: { tenantId: S.t, giftCardId: { not: null } } })) === 0, "0", await cards());

    const K = `${TAG}-sell-1`;
    const a = await sell(staffA, { buyerCustomerId: memA, recipient: { customerId: memA } }, K);
    const again = await sell(staffA, { buyerCustomerId: memA, recipient: { customerId: memA } }, K);
    sold = a.body?.data;
    const row = sold?.giftCardId ? await P.giftCard.findUnique({ where: { id: sold.giftCardId } }) : null;
    const bill = row?.saleId ? await P.posSale.findUnique({ where: { id: row.saleId } }) : null;
    chk("7.5", "ขายให้สมาชิก → เลขเต็ม + PIN 6 หลัก · บิลลงสาขานั้น · ช่องในคำตอบ = ที่ตกลง", a.status === 200 && keysOf(sold) === "cardNumber expiresAt giftCardId numberMasked pin" && /^GC-\d{8}$/.test(sold.cardNumber) && /^\d{6}$/.test(sold.pin) && row?.number === sold.cardNumber && row.ownerCustomerId === memA && row.balanceSatang === 50_000 && bill?.unitId === UA && bill.grandTotalSatang === 50_000, "200", [sum(a), row?.balanceSatang]);
    chk("7.6", "ส่งซ้ำรหัสเดิม = บัตรใบเดิม ไม่มี PIN/เลขเต็มซ้ำ (เหลือ id + เลขปิดบังไว้ออก PIN ใหม่) · บัตร 1 บิล 1", again.status === 200 && again.body.data.giftCardId === sold?.giftCardId && again.body.data.pin === null && again.body.data.cardNumber === null && again.body.data.numberMasked === sold?.numberMasked && (await cards()) === 1, "ใบเดิม", sum(again));
    const st = await stores();
    chk("7.7", "เลขเต็มและ PIN ไม่ค้างในแถวกันซ้ำ audit ถังจำกัดอัตรา", !!sold && !st.includes(sold.cardNumber) && !st.includes(`"${sold.pin}"`), "ไม่มี", "พบ");
    const c = await sell(staffA, { recipient: { contact: { name: "คุณแม่", phone: "0891234567" } }, payMethods: pay(50_000, "PROMPTPAY") });
    const cr = c.body?.data?.giftCardId ? await P.giftCard.findUnique({ where: { id: c.body.data.giftCardId } }) : null;
    chk("7.8", "ผู้รับที่ไม่ใช่สมาชิก: ชื่อ + เบอร์ถูกบันทึก (เดิมเบอร์หายเงียบ) · ชื่อว่างได้", c.status === 200 && cr?.recipientContact?.name === "คุณแม่" && cr.recipientContact.phone === "0891234567" && cr.ownerCustomerId === null && (await sell(staffA, { recipient: { contact: {} } })).status === 200, "บันทึก", [sum(c), cr?.recipientContact]);
    const n0 = await cards();
    const par = await Promise.all(Array.from({ length: 5 }, () => sell(staffA, {}, `${TAG}-sell-par`)));
    chk("7.9", "รหัสเดิมพร้อมกัน 5 → บัตรใบเดียว PIN ออกครั้งเดียว", (await cards()) === n0 + 1 && par.filter((r) => r.body?.data?.pin).length === 1 && par.every((r) => r.status === 200 || r.status === 409), "1", par.map((r) => `${r.status} ${code(r) ?? ""}`));
    const KD = `${TAG}-sell-db`;
    const n1 = await cards();
    const d = await faulty("GiftCardTxn", "true", () => sell(staffA, {}, KD));
    const bills0 = await P.posSale.count({ where: { tenantId: S.t } });
    const d2 = await sell(staffA, {}, KD);
    chk("7.10", "ฐานสะดุดตอนขาย → 503 ไม่มีบัตร/บิลค้าง · รหัสเดิมลองใหม่ได้ PIN จริง", denied(d, 503, "upstream_unavailable") && d2.status === 200 && /^\d{6}$/.test(d2.body.data.pin ?? "") && (await cards()) === n1 + 1 && (await P.posSale.count({ where: { tenantId: S.t } })) === bills0 + 1, "503→200", [sum(d), d2.status, code(d2)]);
    await setG({ enabled: false });
    const off = await sell(staffA);
    await setG({ enabled: true });
    const noPos = await sell(owner, { unitId: UC });
    chk("7.11", "ร้านปิดขายบัตร · สาขาไม่มีระบบขาย → 409", denied(off, 409, "state_conflict") && denied(noPos, 409, "state_conflict"), "409", [sum(off), sum(noPos)]);
    const RK = `${TAG}-rest-sell`;
    const [ra, rb] = [await api(S.key, "POST", "/giftcards", sellBody(), RK), await api(S.key, "POST", "/giftcards", sellBody(), RK)];
    chk("7.12", "คีย์ API: รูปคำตอบเดิม · ยิงซ้ำได้เลขเดิม PIN null", ra.status === 200 && keysOf(ra.body.data) === "accountingDocId expiresAt giftCardId number pin saleId" && rb.body?.data?.number === ra.body.data.number && rb.body.data.pin === null, "เดิม", [keysOf(ra.body?.data), sum(rb)]);
  }
  // ลงบัญชีล้มหลังรับเงินแล้ว
  await cool();
  {
    const accSys = (await createSystem(S.t, "ACCOUNT", `ACC ${rand}`)).id as string;
    const accSvc = (await import("@/lib/modules/account/service" as string)) as Any;
    const gl = (await import("@/lib/modules/account/gl" as string)) as Any;
    await accSvc.saveSettings(S.t, accSys, { orgPrefix: "บริษัท", orgName: `QC M5B ${rand} จำกัด`, taxId: "0835565009999", branchCode: "00000", vatRegistered: false, vatRateBp: 700, taxPointBasis: "ON_ISSUE", defaultDueDays: 30, defaultValidDays: 30 });
    await gl.ensureAccounting({ tenantId: S.t, systemId: accSys });
    await P.accountSystemLink.create({ data: { tenantId: S.t, systemId: accSys, linkedKind: "POS", linkedId: S.sys.POS } });
    await setG({ accountingLink: true });
    const good = await sell(staffA);
    const goodRow = await P.giftCard.findUnique({ where: { id: good.body?.data?.giftCardId ?? "" } });
    const n0 = await cards();
    const K = `${TAG}-sell-acc`;
    const a = await faulty("AccountJournalEntry", "true", () => sell(staffA, {}, K), "P0001");
    chk("7.13", "รับเงินแล้วแต่ลงบัญชีล้ม → ยังตอบสำเร็จพร้อม PIN (ห้ามบอกว่าล้ม ไม่งั้นขายซ้ำ) · บัตร 1 ใบ", !!goodRow?.accountingDocId && a.status === 200 && /^\d{6}$/.test(a.body.data.pin ?? "") && (await cards()) === n0 + 1, "200 + PIN", [goodRow?.accountingDocId, sum(a).slice(0, 60)]);
    const cons = ((await import("@/lib/outbox-consumers" as string)) as Any).consumers?.["giftcard.sold"];
    const ev = await P.outboxEvent.findFirst({ where: { tenantId: S.t, idempotencyKey: `giftcard.sold#${a.body?.data?.giftCardId}` } });
    if (cons && ev) await cons(ev);
    const net = await P.giftCard.findUnique({ where: { id: a.body?.data?.giftCardId ?? "" } });
    chk("7.14", "งานหลังบ้านลงบัญชีให้ภายหลัง", !!net?.accountingDocId, "มี", net?.accountingDocId ?? null);
    const rel = await faulty("AccountJournalEntry", "true", () => app(staffA, "POST", `/giftcards/${goodRow?.number}/reload`, { satang: 10_000, payMethods: pay(10_000), unitId: UA }, `${TAG}-rel-acc`), "P0001");
    const rel2 = await app(staffA, "POST", `/giftcards/${goodRow?.number}/reload`, { satang: 10_000, payMethods: pay(10_000), unitId: UA }, `${TAG}-rel-acc`);
    chk("7.15", "เติมเงิน: รับเงินแล้วลงบัญชีล้ม → ตอบสำเร็จ ยอดเข้าครั้งเดียว", rel.status === 200 && rel2.status === 200 && rel.body.data.balanceAfter === 60_000 && (await P.giftCard.findUnique({ where: { id: goodRow.id } })).balanceSatang === 60_000, "60000", [sum(rel), sum(rel2)]);
    await setG({ accountingLink: false });
  }

  // ═══ 8 ดูยอด ═══
  await cool();
  const bal = (w: Who, number: string) => app(w, "GET", `/giftcards/${encodeURIComponent(number)}/balance`);
  const setCard = (id: string, data: Any) => P.giftCard.update({ where: { id }, data });
  {
    const num = sold?.cardNumber as string;
    const [s, r, n, low] = [await bal(staffA, num), await bal(reader, num), await bal(nobody, num), await bal(staffB, num.toLowerCase())];
    chk("8.1", "ดูยอดด้วยเลขบัตร: ยอด · หมดอายุ · สถานะ · เติมได้ไหม · เลขปิดบัง เท่านั้น (ไม่บอกว่าเป็นของใคร)", s.status === 200 && keysOf(s.body.data) === "balanceSatang expiresAt numberMasked reloadable status" && s.body.data.balanceSatang === 50_000 && s.body.data.reloadable === true && !s.text.includes(num) && !s.text.includes(memA), "allowlist", sum(s));
    chk("8.2", "สิทธิ์อ่านสมาชิกดูได้ · ต่างสาขาดูได้ (บัตรใช้ได้ทุกสาขา) · ไม่มีสิทธิ์ → 403", r.status === 200 && low.status === 200 && low.body.data?.balanceSatang === 50_000 && denied(n, 403), "200/403", [sum(r), sum(low), sum(n)]);
    const st: Any[] = [];
    for (const x of [{ status: "SUSPENDED" }, { status: "ACTIVE", expiresAt: new Date(Date.now() - 60_000) }, { vatTiming: "SPECIFIED_SERVICE", expiresAt: new Date(Date.now() + 86_400_000) }, { vatTiming: "MONEY_VALUE", status: "DEPLETED" }]) {
      await setCard(sold.giftCardId, x);
      st.push((await bal(staffA, num)).body?.data);
    }
    await setCard(sold.giftCardId, { status: "ACTIVE" });
    await setG({ reloadable: false });
    st.push((await bal(staffA, num)).body?.data);
    await setG({ reloadable: true });
    chk("8.3", "เติมไม่ได้: ระงับ · เลยวันหมดอายุ (แม้ยังไม่ถูกกวาด → สถานะ EXPIRED) · บัตรแลกบริการ · ร้านปิดเติม · เติมได้: ใช้หมดแล้ว", isDeepStrictEqual(st.map((d) => d?.reloadable), [false, false, false, true, false]) && st[1]?.status === "EXPIRED", "f f f t f", st);
    const sysB = (await createSystem(S.t, "MEMBER", `สมาชิกสอง ${rand}`)).id as string;
    await P.giftCard.create({ data: { tenantId: S.t, systemId: sysB, number: "GC-00000002", pinHash: "x", initialSatang: 1, balanceSatang: 1 } });
    await P.giftCard.create({ data: { tenantId: X.t, systemId: X.sys.MEMBER, number: "GC-00000001", pinHash: "x", initialSatang: 1, balanceSatang: 1 } });
    const no = [await bal(owner, "GC-00000001"), await bal(owner, "GC-00000002"), await bal(owner, "GC-99999999")];
    chk("8.4", "บัตรร้านอื่น · ระบบสมาชิกอื่น · ไม่มีจริง → คำตอบเดียวกัน (null)", no.every((x) => x.status === 200 && x.body.data === null), "null", no.map(sum));
    // ไล่เดาเลข
    await cool();
    const g1 = await person("guess", "STAFF", ["member.customer.read"], [UA]);
    const tries = await Promise.all(Array.from({ length: 40 }, (_, i) => bal(g1, `GC-${10_000_000 + i}`)));
    const okN = tries.filter((x) => x.status === 200).length;
    const blocked = await bal(g1, num);
    const free = await bal(staffA, num);
    chk("8.5", "ไล่เดาเลขบัตร: คนนั้นโดนจำกัดภายใน 30 ครั้ง/นาที (พร้อมเวลาให้รอ) · คนอื่นยังดูได้", okN <= 30 && okN >= 10 && tries.filter((x) => x.status === 429).length === 40 - okN && denied(blocked, 429, "rate_limited") && /\d+/.test(blocked.body.error.message_th) && free.status === 200, "≤30", [okN, sum(blocked), sum(free)]);
  }

  // ═══ 9 เติมเงิน ═══
  await cool();
  {
    const num = sold.cardNumber as string;
    await setCard(sold.giftCardId, { status: "ACTIVE", balanceSatang: 50_000, expiresAt: new Date(Date.now() + 30 * 86_400_000) });
    const rl = (w: Who, x: Any = {}, idem?: string, n = num) => app(w, "POST", `/giftcards/${n}/reload`, { satang: 10_000, payMethods: pay(x.satang ?? 10_000), unitId: UA, ...x }, idem);
    const now = async () => (await P.giftCard.findUnique({ where: { id: sold.giftCardId } })).balanceSatang as number;
    const [rd, u1, u2, dep, big, g1, g2] = [await rl(reader), await rl(staffA, { unitId: UB }), await rl(owner, { unitId: X.units[0] }), await rl(staffA, { payMethods: pay(10_000, "DEPOSIT") }), await rl(staffA, { satang: 200_000_000 }), await rl(owner, {}, undefined, "GC-00000001"), await rl(owner, {}, undefined, "GC-00000002")];
    chk("9.1", "ไม่มีสิทธิ์ 403 · สาขาไม่ใช่ของคนนี้ 404 · มัดจำ/ยอดเกิน 422 · บัตรร้านอื่น/ระบบอื่น 404", denied(rd, 403) && denied(u1, 404) && denied(u2, 404) && denied(dep, 422) && denied(big, 422) && denied(g1, 404) && denied(g2, 404), "ตามลำดับ", [rd, u1, u2, dep, big, g1, g2].map(sum));
    const K = `${TAG}-rl-1`;
    const [a, b] = [await rl(staffA, {}, K), await rl(staffA, {}, K)];
    chk("9.2", "เติมแล้วยอดเพิ่มครั้งเดียว · ส่งซ้ำรหัสเดิม = ผลเดิม · คำตอบมีแค่ยอดหลังเติม", a.status === 200 && keysOf(a.body.data) === "balanceAfter" && a.body.data.balanceAfter === 60_000 && isDeepStrictEqual(b.body?.data, a.body.data) && (await now()) === 60_000, "60000", [sum(a), sum(b), await now()]);
    const par = await Promise.all(Array.from({ length: 4 }, () => rl(staffA)));
    chk("9.3", "เติมพร้อมกัน 4 รายการ ยอดตรงผลรวม", par.every((r) => r.status === 200) && (await now()) === 100_000 && new Set(par.map((r) => r.body.data.balanceAfter)).size === 4, "100000", [par.map(sum), await now()]);
    const KD = `${TAG}-rl-db`;
    const d = await faulty("GiftCardTxn", "true", () => rl(staffA, {}, KD));
    const d2 = await rl(staffA, {}, KD);
    chk("9.4", "ฐานสะดุด → 503 · รหัสเดิมลองใหม่ เติมครั้งเดียว", denied(d, 503, "upstream_unavailable") && d2.status === 200 && (await now()) === 110_000, "110000", [sum(d), sum(d2), await now()]);
    const st: Res[] = [];
    for (const x of [{ status: "SUSPENDED" }, { status: "ACTIVE", expiresAt: new Date(Date.now() - 60_000) }, { vatTiming: "SPECIFIED_SERVICE", expiresAt: new Date(Date.now() + 86_400_000) }]) {
      await setCard(sold.giftCardId, x);
      st.push(await rl(staffA));
    }
    await setCard(sold.giftCardId, { vatTiming: "MONEY_VALUE" });
    await setG({ reloadable: false });
    st.push(await rl(staffA));
    await setG({ reloadable: true });
    chk("9.5", "ระงับ · เลยวันหมดอายุ · บัตรแลกบริการ · ร้านปิดเติม → 409 ไม่รับเงิน", st.every((r) => denied(r, 409, "state_conflict")) && (await now()) === 110_000, "409×4", [st.map(sum), await now()]);
    const db = await stores();
    chk("9.6", "เลขบัตรเต็มไม่ค้างในแถวกันซ้ำ audit ถังจำกัดอัตรา", !db.includes(num), "ไม่มี", "พบ");
  }

  // ═══ 10 ออก PIN ใหม่ ═══
  await cool();
  {
    const num = sold.cardNumber as string;
    const id = sold.giftCardId as string;
    const why = { confirm: true, reason: "ลูกค้าไม่ได้รับ PIN เพราะเน็ตหลุด" };
    const re = (w: Who, ref = id, body: Any = why, idem?: string) => app(w, "POST", `/giftcards/${ref}/pin/reissue`, body, idem);
    const pinOf = async (pin: string, cardNo = num) => {
      try { await G.use(gctx, { number: cardNo, pin, satang: 100, saleId: `qc-${++seqUse}`, idempotencyKey: `${TAG}-use-${seqUse}` }); return true; } catch { return false; }
    };
    let seqUse = 0;
    const [s, m, n] = [await re(staffA), await re(mgr), await re(nobody)];
    chk("10.1", "คนขายหน้าร้าน · ผู้จัดการที่ไม่ได้รับสิทธิ์ดูแลบัตร → 403", denied(s, 403, "scope_missing") && denied(m, 403, "scope_missing") && denied(n, 403), "403", [sum(s), sum(m), sum(n)]);
    const [nc, nr, sh] = [await re(cardMgrA, id, { reason: "ไม่ยืนยัน" }), await re(cardMgrA, id, { confirm: true }), await re(cardMgrA, id, { confirm: true, reason: "x" })];
    chk("10.2", "ไม่ยืนยัน → 409 · ไม่มีเหตุผล/สั้นไป → 422", denied(nc, 409, "confirm_required") && denied(nr, 422) && denied(sh, 422), "409/422", [sum(nc), sum(nr), sum(sh)]);
    const far = [await re(cardMgrB), await re(cardMgrB, num), await re(owner, "GC-00000001"), await re(owner, "GC-00000002"), await re(owner, `c${rand}ghost`)];
    chk("10.3", "บัตรที่ขายสาขาอื่นให้สมาชิกสาขาอื่น · ร้านอื่น · ระบบอื่น · ไม่มีจริง → 404 ข้อความเดียวกัน", far.every((r) => denied(r, 404, "not_found")) && new Set(far.map((r) => r.body.error.message_th)).size === 1, "404", far.map(sum));
    chk("10.4", "ที่ปฏิเสธไม่เปลี่ยน PIN เดิม", await pinOf(sold.pin), "PIN เดิมใช้ได้", "ใช้ไม่ได้");
    await setCard(id, { pinFailedCount: 5, pinLockedUntil: new Date(Date.now() + 600_000) });
    const K = `${TAG}-pin-1`;
    const a = await re(cardMgrA, id, why, K);
    const p1 = a.body?.data?.pin as string;
    chk("10.5", "ผู้ดูแลบัตรออก PIN ใหม่ (อ้างด้วย id) → PIN ใหม่ + เลขเต็ม · ช่องในคำตอบ = ที่ตกลง", a.status === 200 && keysOf(a.body.data) === "cardNumber giftCardId numberMasked pin" && /^\d{6}$/.test(p1) && a.body.data.cardNumber === num, "200", sum(a).slice(0, 80));
    const [oldPin, newPin] = [await pinOf(sold.pin), await pinOf(p1)];
    chk("10.6", "PIN เดิมใช้ไม่ได้ทันที · PIN ใหม่ใช้ได้เลย (ปลดล็อกที่เกิดจากการเดา)", !oldPin && newPin && p1 !== sold.pin, "ไม่ได้/ได้", [oldPin, newPin]);
    const again = await re(cardMgrA, id, why, K);
    chk("10.7", "ส่งซ้ำรหัสเดิม → ไม่ออกใบใหม่ ไม่คืน PIN/เลขเต็ม · PIN ล่าสุดยังใช้ได้", again.status === 200 && again.body.data.pin === null && again.body.data.cardNumber === null && again.body.data.giftCardId === id && (await pinOf(p1)), "null", sum(again));
    const au = (await P.auditLog.findMany({ where: { tenantId: S.t, targetType: "GiftCard", targetId: id } })) as Any[];
    const tx = (await P.giftCardTxn.findMany({ where: { giftCardId: id, refType: "PIN_REISSUE" } })) as Any[];
    chk("10.8", "มีบันทึกว่าใคร ทำไม ทางไหน 1 แถว + ร่องรอยบนบัตร", au.length === 1 && au[0].actorId === cardMgrA.userId && au[0].after?.reason === why.reason && au[0].after?.via === "app" && tx.length === 1 && tx[0].byUserId === cardMgrA.userId && tx[0].satang === 0, "1/1", [au.length, au[0]?.after, tx.length]);
    const st = await stores();
    chk("10.9", "PIN และเลขเต็มไม่ค้างในแถวกันซ้ำ audit", !st.includes(`"${p1}"`) && !st.includes(num), "ไม่มี", "พบ");
    const byNum = await re(owner, num.toLowerCase());
    chk("10.10", "อ้างด้วยเลขบัตรเต็ม (จากใบเสร็จ) ได้ · เจ้าของทำได้", byNum.status === 200 && (await pinOf(byNum.body.data.pin)) && !(await pinOf(p1)), "200", sum(byNum).slice(0, 80));
    const bad: Res[] = [];
    for (const x of [{ status: "SUSPENDED" }, { status: "EXPIRED" }, { status: "ACTIVE", expiresAt: new Date(Date.now() - 60_000) }]) { await setCard(id, x); bad.push(await re(owner)); }
    await setCard(id, { status: "ACTIVE", expiresAt: new Date(Date.now() + 86_400_000), pinFailedCount: 0, pinLockedUntil: null });
    chk("10.11", "บัตรที่ระงับ/หมดอายุ → 409", bad.every((r) => denied(r, 409, "state_conflict")), "409", bad.map(sum));
    const par = await Promise.all(Array.from({ length: 4 }, () => re(owner)));
    const pins = par.map((r) => r.body?.data?.pin as string).filter(Boolean);
    let works = 0;
    for (const p of pins) { await setCard(id, { pinFailedCount: 0, pinLockedUntil: null }); if (await pinOf(p)) works++; }
    chk("10.12", "ออกพร้อมกัน 4 → มี PIN ใช้ได้แค่ตัวเดียว", par.every((r) => r.status === 200 || r.status === 409) && works === 1, "1", [par.map((r) => r.status), works]);
    const KD = `${TAG}-pin-db`;
    const d = await faulty("GiftCardTxn", "true", () => re(owner, id, why, KD));
    const d2 = await re(owner, id, why, KD);
    chk("10.13", "ฐานสะดุด → 503 · รหัสเดิมลองใหม่ได้ PIN", denied(d, 503, "upstream_unavailable") && /^\d{6}$/.test(d2.body?.data?.pin ?? ""), "503→PIN", [sum(d), d2.status]);
    // ทางออกตอนเน็ตหลุดหลังขาย: คำตอบซ้ำของการขายมี id → ผู้ดูแลออก PIN ให้
    const rep = await sell(staffA, { buyerCustomerId: memA, recipient: { customerId: memA } }, `${TAG}-sell-1`);
    const fix = await re(cardMgrA, rep.body?.data?.giftCardId ?? "-");
    chk("10.14", "ขายแล้วเน็ตหลุด: ตรวจอีกครั้งได้ id → ผู้ดูแลสาขาเดียวกันออก PIN + เห็นเลขเต็ม", fix.status === 200 && fix.body.data.cardNumber === num && (await pinOf(fix.body.data.pin)), "200", [sum(rep), fix.status]);
    const last = fix.body?.data?.pin as string;
    const key = await api(S.key, "POST", `/giftcards/${id}/pin/reissue`, why);
    const mc = (await import("@/lib/modules/member/api/assistant-coverage")) as Any;
    chk("10.15", "คีย์ API (แม้ชุดผู้ดูแล) ออก PIN ไม่ได้ — ต้องคนยืนยันในแอป · ตารางเครื่องมือมีเหตุผลที่ยังไม่เปิด", denied(key, 403, "human_confirmation_required") && (await pinOf(last)) && !!(mc.MEMBER_OPS_NOT_EXPOSED["giftcards.pin.reissue"] ?? mc.MEMBER_COVERAGE.prefixRules.find((r: Any) => "giftcards.pin.reissue".startsWith(r.prefix))), "403", sum(key).slice(0, 160));
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, "จบ", e instanceof Error ? `${e.name}: …${e.message.slice(-700)} ${e.stack?.split("\n").filter((l) => l.includes("qc-member-m5b")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  for (const t of TRIGGERS) await del(() => dropTrigger(t));
  await del(() => P.$executeRawUnsafe(`DROP SEQUENCE IF EXISTS "qcm5b_seq_${rand}"`));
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
console.log(`\n===== QC Member M5b =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
