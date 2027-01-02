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
// จุดตัด "ระบบลงย้อนหลังให้เอง" ของรุ่นจริงอยู่ในอนาคต (ผู้รวมตั้งวันขึ้นระบบ) — ชุดนี้ทดสอบพฤติกรรมหลังจุดตัด จึงเลื่อนมาก่อนวันทดสอบ
// วันในอดีตของชุดนี้นับถอยจากวันที่รัน: เชื่อมสมุด (31) → การขายเก่า (22) → จุดตัด (8) → วันนี้ · เที่ยงวันไทย ⇒ เดือนของรายการไม่กำกวม · เดือนเดียวกับวันนี้หรือไม่ก็ได้
const daysAgo = (n: number) => new Date(new Date(Date.now() - n * 86_400_000).setUTCHours(5, 0, 0, 0));
const [LINKED_AT, OLD] = [daysAgo(31), daysAgo(22)];
process.env.GIFTCARD_POST_AUTO_SINCE = daysAgo(8).toISOString().slice(0, 19).replace("T", " ");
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
console.log(`op ใหม่ที่ชุดนี้ครอบ: ${["M5.2-S10", "M5.2-S7"].join(" ")}`);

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

  /** ธุรกรรมล้มตอน commit (ทุกคำสั่งข้างในผ่านหมดแล้ว) เมื่อมีการเพิ่มแถวตามเงื่อนไข */
  const failCommit = async <T,>(table: string, cond: string, fn: () => Promise<T>): Promise<T> => {
    const name = `qcm5b_${rand}_${++faults}`;
    await P.$executeRawUnsafe(`CREATE FUNCTION "${name}"() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${S.t}' AND (${cond}) THEN RAISE EXCEPTION 'commit failed (qc)' USING ERRCODE = 'P0001'; END IF; RETURN NULL; END $f$`);
    TRIGGERS.push({ name, table });
    await P.$executeRawUnsafe(`CREATE CONSTRAINT TRIGGER "${name}" AFTER INSERT ON "${table}" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "${name}"()`);
    try { return await fn(); } finally { await dropTrigger({ name, table }); }
  };

  /** ค่าลับโผล่เดี่ยว ๆ ไหม — มีหรือไม่มีเครื่องหมายคำพูดก็นับ (ไม่นับที่บังเอิญเป็นส่วนหนึ่งของ id/แฮช) */
  const leaks = (hay: string, secret: string) => new RegExp(`(?<![0-9A-Za-z])${secret}(?![0-9A-Za-z])`).test(hay);
  /** ให้คำสั่งอ่านของฐานล้มชั่วคราวหนึ่งครั้ง ณ ครั้งที่ `nth` ของตาราง/คำสั่งนั้น (อ่านล้วน — trigger จำลองไม่ได้) */
  const readFault = async <T,>(model: string, method: string, nth: number, fn: () => Promise<T>): Promise<{ out: T; hit: boolean }> => {
    const orig = P[model][method].bind(P[model]);
    let n = 0;
    P[model][method] = (...a: Any[]) => {
      if (++n === nth) return Promise.reject(Object.assign(new Error("Timed out fetching a new connection from the connection pool (qc)"), { name: "PrismaClientKnownRequestError", code: "P2024" }));
      return orig(...a);
    };
    try { return { out: await fn(), hit: n >= nth }; } finally { delete P[model][method]; if (typeof P[model][method] !== "function") P[model][method] = orig; }
  };

  /** คำตอบหาย: งานสำเร็จแล้ว แต่แถวกันซ้ำไม่มีผล (เพิ่งหาย · ค้างเกิน 6 นาที · ถูกตีเป็น "ไม่รู้ผล") แล้วจอส่งรหัสเดิมซ้ำแบบละ 2 ครั้ง · คืนรายการที่ผิด */
  const { Prisma: PrismaNs } = (await import("@prisma/client" as string)) as Any;
  const UNKNOWN = { error: { code: "idempotency_outcome_unknown", message_th: "ไม่รู้ผล", message_en: "unknown" }, requestId: "qc" };
  const lostAnswers = async (w: { userId: string }, K: string, send: () => Promise<Res>, good: (r: Res) => boolean): Promise<string[]> => {
    const bad: string[] = [];
    const where = { tenantId: S.t, keyId: `u:${w.userId}:${S.t}`, idemKey: K };
    for (const [name, data] of [["เพิ่งหาย", { status: null, responseJson: PrismaNs.DbNull, createdAt: new Date() }], ["ค้างเกิน 6 นาที", { status: null, responseJson: PrismaNs.DbNull, createdAt: new Date(Date.now() - 10 * 60_000) }], ["ไม่รู้ผล", { status: 409, responseJson: UNKNOWN }]] as [string, Any][]) {
      const upd = await P.apiIdempotency.updateMany({ where, data });
      for (let i = 0; i < 2; i++) {
        const r = await send();
        if (upd.count !== 1 || r.status !== 200 || !good(r)) bad.push(`${name}#${i}: แถว=${upd.count} ${sum(r)}`);
      }
    }
    return bad;
  };

  const { MEMBER_APP_ACCESS: T } = await import("@/lib/modules/member/api/app-access");
  const { MEMBER_OPS } = await import("@/lib/modules/member/api/registry");
  // ═══ 0 ตาราง ═══
  {
    const { appAccessProblems } = await import("@/lib/api/app-access");
    const want = ["wallet.get", "rewards.list", "rewards.redeem", "giftcards.settings.get", "giftcards.balance", "giftcards.sell", "giftcards.reload", "giftcards.pin.reissue", "giftcards.postings.pending", "giftcards.postings.post", "giftcards.postings.dismiss", "giftcards.postings.restore"];
    const missing = want.filter((id) => !T.open[id] || T.closed[id]);
    chk("0.1", `คำสั่งของจอชุดที่สอง ${want.length} ตัวอยู่ใน open`, missing.length === 0, "ครบ", missing);
    const notYet = MEMBER_OPS.map((o: Any) => o.id).filter((id: string) => ((/^(vouchers|coupons)\./.test(id) && id !== "vouchers.forMember") || ["wallet.apply", "wallet.quote", "giftcards.list", "giftcards.use", "giftcards.transfer", "giftcards.suspend", "giftcards.settings.set", "giftcards.preRegVat", "rewards.create", "rewards.update", "rewards.toggle"].includes(id)) && T.open[id]);
    chk("0.2", "นอกขอบเขต (voucher นอกจากดูของสมาชิก · คูปอง · ใช้/โอน/ระงับบัตร · รายการบัตร · ตั้งค่า) ยังปิด", notYet.length === 0, "ปิด", notYet);
    chk("0.3", "ตารางตรงกับทะเบียน", appAccessProblems(MEMBER_OPS, T).length === 0, "ไม่มีปัญหา", appAccessProblems(MEMBER_OPS, T));
    const re = MEMBER_OPS.find((o: Any) => o.id === "giftcards.pin.reissue") as Any;
    const pd = ["giftcards.postings.post", "giftcards.postings.dismiss", "giftcards.postings.restore"].map((id) => MEMBER_OPS.find((o: Any) => o.id === id) as Any);
    chk("0.5", "คำสั่งต่อรายการบัญชีค้าง (ลงเลย · ไม่ต้องลง · ย้อน): งานเขียน สิทธิ์ดูแลบัตร", pd.every((o) => o?.kind === "write" && o.action === "member.giftcard.manage"), "write/manage", pd.map((o) => o && [o.id, o.kind, o.action]));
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
    const vList = await app(owner, "GET", `/members/${memA}/vouchers`);
    const vFar = await app(await person("mgr-a12", "MANAGER", [], [UA]), "GET", `/members/${memFar}/vouchers`);
    const vCodes = ((await P.voucher.findMany({ where: { tenantId: S.t, customerId: memA }, select: { code: true } })) as Any[]).map((v) => v.code as string);
    chk("1.2ก", "voucher ของสมาชิก (vouchers.forMember): เปิดในแอปแบบปิดโค้ดทุกใบ แม้เจ้าของ · สมาชิกสาขาอื่น → 404", vList.status === 200 && vCodes.length >= 2 && vList.body.data.items.length >= 2 && vCodes.every((x) => !vList.text.includes(x)) && vList.body.data.items.every((v: Any) => /x{4,}|•/.test(v.code ?? "")) && denied(vFar, 404), "ปิด/404", [vCodes.length, sum(vList), sum(vFar)]);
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
    const rBefore = [await nRed({ customerId: memA }), await balance(memA)];
    const lostRedeem = await lostAnswers(fulfiller, K, () => redeem(fulfiller, memA, { rewardId: rwAny }, K), (r) => isDeepStrictEqual(r.body?.data, a.body?.data));
    chk("3.17", "แลกสำเร็จแต่คำตอบหาย → ส่งรหัสเดิมได้ใบเดิมพร้อมรหัส/QR ไม่ตัดซ้ำ", lostRedeem.length === 0 && isDeepStrictEqual([await nRed({ customerId: memA }), await balance(memA)], rBefore), "ใบเดิม", lostRedeem);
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
    /** ช่วงเหลื่อมตามเวลาจริงของทางแลกบนเครื่องนี้ (ค่าตายตัวใช้ไม่ได้เมื่อทางแลกมีด่านเพิ่ม): 10 ขั้น จาก 0 ถึง 1.5 เท่า · เพดาน 1.5 วินาที */
    await cool();
    const timer = await mkMember(S.key, `จับเวลา${rand}`, UA);
    await credit(S.key, timer, 100);
    await stampOnce(timer); await stampOnce(timer);
    const took: number[] = [];
    for (let i = 0; i < 2; i++) {
      const t0 = performance.now();
      must(await redeem(staffA, timer, { rewardId: rwBoth }), "timed redeem");
      took.push(Math.round(performance.now() - t0));
    }
    const span = Math.min(1_500, Math.round(1.5 * (took[0]! + took[1]!) / 2));
    const lag = (i: number) => Math.round(((i % 10) / 9) * span);
    for (let i = 0; i < 40; i++) {
      if (i % 8 === 0) await cool();
      const who = await mkMember(S.key, `รอบ${i}ย${rand}`, UA);
      await credit(S.key, who, 100);
      await stampOnce(who); await stampOnce(who); // 2/3
      const [r, s, r2] = await Promise.all([redeem(staffA, who, { rewardId: rwBoth }), late(lag(i), () => api(S.key, "POST", `/members/${who}/stamps`, { cardId: both })), redeem(staffA, who, { rewardId: rwBoth })]);
      const okR = [r, r2].filter((x) => x.status === 200).length;
      wins += okR;
      const legal = [r, r2].every((x) => x.status === 200 || refused(x, "stamps_not_enough")) && s.status === 200;
      const done = s.body?.data?.completed === true ? 1 : 0;
      fulls += done;
      const pts = (await balance(who)) === 100 - 10 * okR + 7 * done && (await balanceRow(who)) === (await balance(who));
      const left = await stampsOf(who, both);
      if (!legal || !pts || left !== 3 - okR - 3 * done) bads.push(`#${i} ${r.status}/${r2.status}/${s.status} hint=${hint(r)}/${hint(r2)} แต้ม=${await balance(who)} ตรา=${left} ครบ=${done} ${s.status !== 200 ? sum(s) : ""}`);
    }
    chk("4.5", "แลก 2 เครื่อง + ประทับดวงที่ครบใบ พร้อมกัน 40 รอบ (ทั้งสองฝั่งมีรอบที่ชนะ): ไม่มีข้อผิดของฐาน ยอดแต้มและตราตรงสูตรทุกรอบ", bads.length === 0 && wins > 0 && fulls > 0, "0 เพี้ยน", [wins, fulls, bads, `แลกเดี่ยว ${took.join("/")}ms · เหลื่อม 0-${span}ms`]);
  }

  // ═══ 4ข ยกเลิกการแลก = คืนตราเท่าที่ตัดจริง ลงใบที่ตัดจริง ═══
  await cool();
  {
    const [c1, c2] = [await mkCard(S.key, "ตัดจริง"), await mkCard(S.key, "ใบที่เปลี่ยนทีหลัง")];
    const fresh = async (name: string, rw: Any) => {
      const who = await mkMember(S.key, `${name}${rand}`, UA);
      await credit(S.key, who, 100);
      for (const c of [c1, c2]) must(await api(S.key, "POST", `/members/${who}/stamps`, { cardId: c, count: 5 }), "stamps 5");
      const id = await mkReward(S.key, name, rw);
      const r = must(await redeem(staffA, who, { rewardId: id }), `redeem ${name}`);
      return { who, id, rid: r.redemptionId as string };
    };
    const both = async (who: string) => [await stampsOf(who, c1), await stampsOf(who, c2), await balance(who)];
    const cancel = (rid: string) => app(staffA, "POST", `/rewards/redemptions/${rid}/cancel`, { reason: "ทดสอบ" });
    const up = await fresh("ขึ้นราคา", { stampCardId: c1, stampsCost: 2 });
    await P.reward.update({ where: { id: up.id }, data: { stampsCost: 4 } });
    const a = await cancel(up.rid);
    chk("4.6", "ร้านขึ้นราคาตราระหว่างรอรับ → ยกเลิกคืนเท่าที่ตัด (2) ไม่ใช่ราคาใหม่ (4)", a.status === 200 && a.body.data.refundedStamps === 2 && isDeepStrictEqual(await both(up.who), [5, 5, 100]), "2 · 5/5/100", [sum(a), await both(up.who)]);
    const sw = await fresh("เปลี่ยนใบ", { stampCardId: c1, stampsCost: 2 });
    await P.reward.update({ where: { id: sw.id }, data: { stampCardId: c2, stampsCost: 1 } });
    const b = await cancel(sw.rid);
    chk("4.7", "ร้านเปลี่ยนใบสะสมตราของรางวัล → คืนลงใบที่ตัดจริง", b.status === 200 && b.body.data.refundedStamps === 2 && isDeepStrictEqual(await both(sw.who), [5, 5, 100]), "5/5/100", [sum(b), await both(sw.who)]);
    const no = await fresh("เพิ่มราคาตราทีหลัง", {});
    await P.reward.update({ where: { id: no.id }, data: { stampCardId: c1, stampsCost: 3 } });
    const n = await cancel(no.rid);
    chk("4.8", "ตอนแลกไม่ได้ตัดตรา → ยกเลิกไม่แจกตรา", n.status === 200 && n.body.data.refundedStamps === 0 && isDeepStrictEqual(await both(no.who), [5, 5, 100]), "0", [sum(n), await both(no.who)]);
    const ex = await fresh("หมดอายุรับของ", { stampCardId: c1, stampsCost: 2 });
    await P.reward.update({ where: { id: ex.id }, data: { stampCardId: null, stampsCost: null } });
    await P.rewardRedemption.update({ where: { id: ex.rid }, data: { expiresAt: new Date(Date.now() - 1_000) } });
    await rewardMod.expireDue();
    chk("4.9", "ใบแลกหมดอายุหลังร้านเลิกคิดตรา → ยังคืนตราที่ตัดไป", isDeepStrictEqual(await both(ex.who), [5, 5, 100]) && (await P.rewardRedemption.findUnique({ where: { id: ex.rid } })).status === "CANCELLED", "5/5/100", await both(ex.who));
  }

  await cool();
  {
    const c3 = await mkCard(S.key, "รวมแล้วยกเลิก");
    const [keepM, goneM] = [await mkMember(S.key, `อยู่${rand}`, UA), await mkMember(S.key, `ไป${rand}`, UA)];
    for (const w of [keepM, goneM]) { await credit(S.key, w, 50); must(await api(S.key, "POST", `/members/${w}/stamps`, { cardId: c3, count: 4 }), "stamps 4"); }
    const id = await mkReward(S.key, "รวม", { stampCardId: c3, stampsCost: 3 });
    const r = must(await redeem(staffA, goneM, { rewardId: id }), "redeem before merge");
    const { mergeMembers } = (await import("@/lib/modules/member/profile")) as Any;
    await mergeMembers({ tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: uOwner }, { userId: uOwner, role: "OWNER", unitAccess: [], permissions: {} }, { keepId: keepM, mergeId: goneM, fieldChoices: {}, confirm: "MERGE" });
    const mid = await stampsOf(keepM, c3);
    await P.reward.update({ where: { id }, data: { stampsCost: 1 } });
    const c = await app(staffA, "POST", `/rewards/redemptions/${r.redemptionId}/cancel`, { reason: "ทดสอบ" });
    chk("4.10", "แลกแล้วถูกรวมสมาชิก → ยกเลิกใบแลกคืนตราที่ตัดจริงให้คนที่เก็บไว้", mid === 5 && c.status === 200 && c.body.data.refundedStamps === 3 && (await stampsOf(keepM, c3)) === 8, "5 → 8", [mid, sum(c), await stampsOf(keepM, c3)]);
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
    const alarms = (ref: string) => P.opsEvent.count({ where: { tenantId: S.t, level: "ERROR", source: "stamp-auto", detail: { contains: ref } } }) as Promise<number>;
    chk("5.3", "ฐานสะดุดที่ใบหนึ่งจนหมดรอบลอง → ไม่โยนออกนอกโมดูลตรา แต่มีบันทึก ERROR และบอกผู้เรียก (failed) · ใบอื่นได้ตราและบิลจำร่องรอยไว้", boom.ok && boom.r.failed === true && (await alarms(s2)) === 1 && after.length === 1 && after[0].progress.cardId === auto2 && isDeepStrictEqual(trace, [after[0].id]), "failed + ERROR 1 + 1 ใบ", [boom, await alarms(s2), after.length, trace]);
    const note = await P.opsEvent.findFirst({ where: { tenantId: S.t, source: "stamp-auto", detail: { contains: s2 } } });
    const bill = await P.posSale.findUnique({ where: { id: s2 } });
    chk("5.11", "บันทึกตราที่หาย: ไม่สัญญาการเล่นเหตุการณ์ซ้ำที่ไม่มีจริง บอกให้ประทับเอง และมีร้าน · บิล · สมาชิก · ใบ · จำนวนดวง (เฉพาะใบที่ขาด)", !/เล่นเหตุการณ์ซ้ำ/.test(note?.message ?? "เล่นเหตุการณ์ซ้ำ") && /ประทับเอง/.test(note.message) && [S.t, s2, bill.receiptNo, m, auto, "x1"].every((x) => note.detail.includes(x)) && !note.detail.includes(auto2), "ครบ", note);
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
    // เส้นเต็มของบิล: ตราล้ม ขั้นอื่นของบิลต้องครบ
    const bridges = (await import("@/lib/member-bridges" as string)) as Any;
    const mB = await mkMember(S.key, `ทั้งเส้น${rand}`, UA);
    const s4 = await sale(mB);
    let threw: string | null = null;
    await faulty("StampEvent", "true", async () => { try { await bridges.onPosSalePaid(S.t, s4); } catch (e) { threw = String((e as Error)?.message ?? e).slice(0, 160); } });
    const st4 = async () => ({
      buys: await P.memberActivity.findMany({ where: { tenantId: S.t, customerId: mB, type: "PURCHASE", refId: s4 } }),
      cust: await P.customer.findUnique({ where: { id: mB } }),
      pts: await balance(mB),
      stamps: (await evs(s4)).length,
    });
    const z = await st4();
    chk("5.6", "บิลปิดแล้วตราล้ม: แต้ม ไทม์ไลน์ (เติมแต้มที่ได้) และซื้อครั้งแรกยังทำครบ · มีบันทึก ERROR", threw === null && z.pts === 4 && z.buys.length === 1 && z.buys[0].data?.pointsEarned === 4 && z.cust?.sourceDetail?.firstPurchaseSaleId === s4 && z.stamps === 0 && (await alarms(s4)) >= 1, "ครบ", [threw, z.pts, z.buys.map((x: Any) => x.data), z.cust?.sourceDetail, z.stamps]);
    await bridges.onPosSalePaid(S.t, s4);
    const y = await st4();
    chk("5.7", "ฐานกลับมา เล่นเหตุการณ์ซ้ำ → ได้ตราที่ขาด อย่างอื่นไม่ซ้ำ", y.stamps === 2 && y.buys.length === 1 && y.pts === 4, "2/1/4", [y.stamps, y.buys.length, y.pts]);
    // บิลถูกยกเลิกพอดีระหว่างที่ตราล้ม: ตัวเก็บกวาดท้ายต้องได้ทำงาน
    const s5 = await sale(mB);
    const paid0 = await balance(mB);
    let flipped = false;
    await faulty("StampEvent", "true", async () => {
      const w = (async () => { for (let i = 0; i < 100 && !flipped; i++) { await new Promise((r) => setTimeout(r, 50)); if ((await balance(mB)) > paid0) { await P.posSale.update({ where: { id: s5 }, data: { status: "VOIDED" } }); flipped = true; } } })();
      await bridges.onPosSalePaid(S.t, s5).catch(() => {});
      await w;
    });
    chk("5.8", "บิลถูกยกเลิกระหว่างที่ตราล้ม → เก็บกวาดท้ายคืนแต้มของบิลนั้น", flipped && (await balance(mB)) === paid0, String(paid0), [flipped, await balance(mB)]);
    // นัดที่มาจริง
    const visit = await mkCard(S.key, "มาตามนัด", { ruleKind: "PER_VISIT", rewardConfig: { points: 5 } });
    must(await api(S.key, "POST", "/points/rules", { kind: "EVENT_BONUS", config: { event: "CHECKIN", points: 9 } }), "checkin rule");
    const svc = await P.bookingService.create({ data: { tenantId: S.t, unitId: UA, name: `ตัดผม ${rand}`, durationMin: 30, priceSatang: 10_000 } });
    const stf = await P.bookingStaff.create({ data: { tenantId: S.t, unitId: UA, name: `ช่าง ${rand}` } });
    const mV = await mkMember(S.key, `นัด${rand}`, UA);
    const appt = await P.appointment.create({ data: { tenantId: S.t, unitId: UA, customerId: mV, staffId: stf.id, serviceId: svc.id, startAt: new Date(Date.now() - 3_600_000), endAt: new Date(Date.now() - 1_800_000), status: "DONE", customerName: "นัด", customerPhone: "0800000000" } });
    let threwV: string | null = null;
    await faulty("StampEvent", "true", async () => { try { await bridges.onBookingCompleted(S.t, appt.id); } catch (e) { threwV = String((e as Error)?.message ?? e).slice(0, 160); } });
    const vst = await stampsOf(mV, visit);
    chk("5.9", "ฝั่งนัด: ตราล้ม โบนัสแต้มมาตามนัดยังได้ · ฐานกลับมาเล่นซ้ำได้ตรา แต้มไม่ซ้ำ", threwV === null && vst === 0 && (await balance(mV)) === 9 && (await alarms(appt.id)) >= 1 && (await bridges.onBookingCompleted(S.t, appt.id), await stampsOf(mV, visit)) === 1 && (await balance(mV)) === 9, "9 แต้ม → 1 ตรา", [threwV, vst, await balance(mV), await stampsOf(mV, visit)]);
    const { isDbError } = (await import("@/lib/modules/member/db-errors")) as Any;
    const pe = (code: string, meta?: Any) => Object.assign(new Error("x"), { name: "PrismaClientKnownRequestError", code, meta });
    const real: Any = await P.$transaction(async (tx: Any) => { await tx.$executeRaw`INSERT INTO "StampEvent" SELECT * FROM "StampEvent" WHERE "tenantId" = ${S.t} LIMIT 1`; }).then(() => null, (e: Any) => e);
    const got = { dup: isDbError(pe("P2002")), fk: isDbError(pe("P2003")), realDup: isDbError(real), rawCheck: isDbError(pe("P2010", { code: "23514" })), dead: isDbError(pe("P2034")), pool: isDbError(pe("P2024")), rawDead: isDbError(pe("P2010", { code: "40P01" })), thai: isDbError(new Error("แต้มไม่พอ")) };
    chk("5.10", "ซ้ำคีย์/ผิดเงื่อนไขของตาราง = ข้อผิดถาวร ไม่ใช่ฐานสะดุด · ชนล็อก/คิวเต็ม = สะดุด", !!real && isDeepStrictEqual(got, { dup: false, fk: false, realDup: false, rawCheck: false, dead: true, pool: true, rawDead: true, thai: false }), "ตามชนิด", [got, real?.code]);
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
    chk("7.7", "เลขเต็มและ PIN ไม่ค้างในแถวกันซ้ำ audit ถังจำกัดอัตรา", !!sold && !st.includes(sold.cardNumber) && !leaks(st, sold.pin), "ไม่มี", "พบ");
    // คำตอบหาย: ขายสำเร็จแล้วแต่แถวกันซ้ำไม่มีผล (เครื่องตายก่อนเขียน / เขียนไม่ได้ / ถูกตีเป็น "ไม่รู้ผล")
    const claim = { tenantId: S.t, keyId: `u:${staffA.userId}:${S.t}`, idemKey: K };
    const lost: string[] = [];
    const unknown = { error: { code: "idempotency_outcome_unknown", message_th: "ไม่รู้ผล", message_en: "unknown" }, requestId: "qc" };
    const { Prisma } = (await import("@prisma/client" as string)) as Any;
    for (const [name, data] of [["เพิ่งหาย", { status: null, responseJson: Prisma.DbNull, createdAt: new Date() }], ["ค้างเกิน 6 นาที", { status: null, responseJson: Prisma.DbNull, createdAt: new Date(Date.now() - 10 * 60_000) }], ["ไม่รู้ผล", { status: 409, responseJson: unknown }]] as [string, Any][]) {
      const upd = await P.apiIdempotency.updateMany({ where: claim, data });
      for (let i = 0; i < 2; i++) {
        const r = await sell(staffA, { buyerCustomerId: memA, recipient: { customerId: memA } }, K);
        if (upd.count !== 1 || r.status !== 200 || keysOf(r.body.data) !== "cardNumber expiresAt giftCardId numberMasked pin" || r.body.data.giftCardId !== sold?.giftCardId || r.body.data.numberMasked !== sold?.numberMasked || r.body.data.pin !== null || r.body.data.cardNumber !== null) lost.push(`${name}#${i}: แถว=${upd.count} ${sum(r)}`);
      }
    }
    await P.apiIdempotency.updateMany({ where: claim, data: { status: null, responseJson: Prisma.DbNull } });
    const otherBody = await sell(staffA, { satang: 100_000 }, K);
    if (!denied(otherBody, 409, "idempotency_conflict")) lost.push(`เนื้อต่างรหัสเดิม: ${sum(otherBody)}`);
    await P.apiIdempotency.updateMany({ where: claim, data: { status: 409, responseJson: unknown } });
    await sell(staffA, { buyerCustomerId: memA, recipient: { customerId: memA } }, K);
    chk("7.16", "ขายสำเร็จแต่คำตอบหาย → ส่งรหัสเดิมได้ id + เลขปิดบังทุกแบบ (ไม่มี PIN/เลขเต็ม) ไม่ติด 409 · เนื้อต่างยัง 409 · บัตรใบเดียว", lost.length === 0 && (await cards()) === 1, "200", lost);
    const KU = `${TAG}-sell-notdone`;
    await sell(staffA, {}, KU).catch(() => null);
    const nU = await cards();
    await P.giftCardTxn.updateMany({ where: { tenantId: S.t, type: "SELL", giftCard: { ownerCustomerId: null } }, data: { idempotencyKey: `${TAG}-moved` } });
    await P.apiIdempotency.updateMany({ where: { ...claim, idemKey: KU }, data: { status: 409, responseJson: unknown } });
    const still = await sell(staffA, {}, KU);
    chk("7.17", "ไม่รู้ผลและไม่มีหลักฐานว่าขายแล้ว → ยังตอบไม่รู้ผล ไม่ขายซ้ำเอง", denied(still, 409, "idempotency_outcome_unknown") && (await cards()) === nU, "409", sum(still));
    const c = await sell(staffA, { recipient: { contact: { name: "คุณแม่", phone: "0891234567" } }, payMethods: pay(50_000, "PROMPTPAY") });
    const cr = c.body?.data?.giftCardId ? await P.giftCard.findUnique({ where: { id: c.body.data.giftCardId } }) : null;
    chk("7.8", "ผู้รับที่ไม่ใช่สมาชิก: ชื่อ + เบอร์ถูกบันทึก (เดิมเบอร์หายเงียบ) · ชื่อว่างได้", c.status === 200 && cr?.recipientContact?.name === "คุณแม่" && cr.recipientContact.phone === "0891234567" && cr.ownerCustomerId === null && (await sell(staffA, { recipient: { contact: {} } })).status === 200, "บันทึก", [sum(c), cr?.recipientContact]);
    const KS = `${TAG}-sell-shared`;
    const [pa, pb] = await Promise.all([sell(staffA, {}, KS), sell(staffB, { unitId: UB }, KS)]);
    const nShared = await cards();
    const [ida, idb] = [pa.body?.data?.giftCardId, pb.body?.data?.giftCardId];
    const lostShared = [...(await lostAnswers(staffA, KS, () => sell(staffA, {}, KS), (r) => r.body.data.giftCardId === ida && r.body.data.pin === null)), ...(await lostAnswers(staffB, KS, () => sell(staffB, { unitId: UB }, KS), (r) => r.body.data.giftCardId === idb && r.body.data.pin === null))];
    chk("7.24", "พนักงานสองคนใช้รหัสกันซ้ำค่าเดียวกัน → คนละใบ คนละ PIN · คำตอบหายแล้วส่งซ้ำ ได้ใบของตัวเอง ไม่ใช่ของอีกคน", pa.status === 200 && pb.status === 200 && !!pa.body.data.pin && !!pb.body.data.pin && ida !== idb && lostShared.length === 0 && (await cards()) === nShared, "คนละใบ", [sum(pa).slice(0, 60), sum(pb).slice(0, 60), lostShared]);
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
    const { giftCardExpire } = (await import("@/lib/platform/cron" as string)) as Any; // งานรายวันตัวจริง (ห้ามเรียกตัวรับเหตุการณ์เองในหมวดนี้)
    const pend = async (w: Who = owner, status = "") => app(w, "GET", `/giftcards/postings/pending${status ? `?status=${status}` : ""}`);
    const { sweepUnposted } = (await import("@/lib/modules/giftcard/postings" as string)) as Any;
    const DAY = 86_400_000;
    /** งานรายวันของอีก `d` วัน (ลองไม่ผ่านแล้วระบบเว้นระยะ — ข้อสอบเดินเวลาแทนการรอ) */
    const sweep = (d = 0, x: Any = {}) => sweepUnposted({ now: new Date(Date.now() + d * DAY), ...x });
    const act = (w: Who, id: string, what: "post" | "dismiss" | "restore", body: Any = what === "dismiss" ? { reason: "ลงใบสำคัญเองแล้ว JV-9" } : {}) => app(w, "POST", `/giftcards/postings/${id}/${what}`, body);
    const noteKey = (txnId: string) => `giftcard-post-${txnId}`;
    const txnOf = (giftCardId: string, type: string) => P.giftCardTxn.findFirst({ where: { giftCardId, type }, orderBy: { createdAt: "desc" } });
    const helperRows = (giftCardId: string) => P.giftCardTxn.count({ where: { giftCardId, refType: "POST_PENDING" } }) as Promise<number>;
    const itemOf = (r: Res, id: string) => (r.body?.data?.items ?? []).find((x: Any) => x.id === id);
    const link = { tenantId: S.t, linkedKind: "POS", linkedId: S.sys.POS };
    const jv = (refType: string, refId: string) => P.accountJournalEntry.count({ where: { tenantId: S.t, refType, refId } }) as Promise<number>;
    const cardOf = (id?: string) => P.giftCard.findUnique({ where: { id: id ?? "" } });
    await setG({ accountingLink: false });
    const offline = await sell(staffA); // ขายตอนปิดลงบัญชี = ไม่ใช่รายการค้าง และห้ามลงย้อนหลัง
    await setG({ accountingLink: true });
    const good = await sell(staffA);
    const goodRow = await cardOf(good.body?.data?.giftCardId);
    const none = await pend();
    const n0 = await cards();
    const K = `${TAG}-sell-acc`;
    const a = await faulty("AccountJournalEntry", "true", () => sell(staffA, {}, K), "P0001");
    const aid = a.body?.data?.giftCardId as string;
    const p1 = await pend();
    const row1 = (p1.body?.data?.items ?? [])[0];
    chk("7.13", "รับเงินแล้วแต่ลงบัญชีล้ม → ยังตอบสำเร็จพร้อม PIN (ห้ามบอกว่าล้ม ไม่งั้นขายซ้ำ) · บัตร 1 ใบ · ขึ้นรายการค้างให้อ่าน (นับครั้ง + เหตุผล)", !!goodRow?.accountingDocId && a.status === 200 && /^\d{6}$/.test(a.body.data.pin ?? "") && (await cards()) === n0 + 1 && none.body?.data?.total === 0 && p1.status === 200 && p1.body.data.total === 1 && row1?.giftCardId === aid && row1.type === "SELL" && row1.satang === 50_000 && row1.attempts >= 1 && typeof row1.reason === "string" && !!row1.lastTriedAt, "200 + PIN + ค้าง 1", [goodRow?.accountingDocId, sum(a).slice(0, 60), sum(none), sum(p1)]);
    chk("7.14ก", "ช่องของรายการค้าง = ที่ตกลง ไม่มีเลขเต็ม/PIN", keysOf(row1) === "attempts giftCardId id lastTriedAt message needsAction numberMasked reason satang soldAt type unitId" && !p1.text.includes((await cardOf(aid)).number), "allowlist", keysOf(row1));
    await giftCardExpire();
    const net = await cardOf(aid);
    chk("7.14", "งานรายวันลงบัญชีให้เอง ครั้งเดียว ไม่มีใครเรียกตัวรับเหตุการณ์ · หายจากรายการค้าง · ใบที่ขายตอนปิดลงบัญชีไม่ถูกลงย้อนหลัง", !!net?.accountingDocId && (await jv("GiftCard", aid)) === 1 && (await pend()).body?.data?.total === 0 && (await cardOf(offline.body?.data?.giftCardId))?.accountingDocId === null && (await jv("GiftCard", offline.body?.data?.giftCardId)) === 0, "1", [net?.accountingDocId ?? null, await jv("GiftCard", aid), sum(await pend())]);
    const rl = (idem: string, satang = 10_000) => app(staffA, "POST", `/giftcards/${goodRow?.number}/reload`, { satang, payMethods: pay(satang), unitId: UA }, idem);
    const rel = await faulty("AccountJournalEntry", "true", () => rl(`${TAG}-rel-acc`), "P0001");
    const rel2 = await faulty("AccountJournalEntry", "true", () => rl(`${TAG}-rel-acc`), "P0001");
    const p2 = await pend();
    const rt = await P.giftCardTxn.findFirst({ where: { giftCardId: goodRow.id, type: "RELOAD" } });
    const row2 = (p2.body?.data?.items ?? [])[0];
    await giftCardExpire();
    await giftCardExpire();
    chk("7.15", "เติมเงิน: รับเงินแล้วลงบัญชีล้ม → ตอบสำเร็จ ยอดเข้าครั้งเดียว · ขึ้นรายการค้าง · งานรายวันลงให้ครั้งเดียว", rel.status === 200 && rel2.status === 200 && rel.body.data.balanceAfter === 60_000 && (await cardOf(goodRow.id)).balanceSatang === 60_000 && p2.body?.data?.total === 1 && row2?.type === "RELOAD" && row2.satang === 10_000 && row2.giftCardId === goodRow.id && (await jv("GiftCardTxn", rt.id)) === 1 && (await pend()).body?.data?.total === 0, "60000 + ค้าง 1 → 0", [sum(rel), sum(rel2), sum(p2), await jv("GiftCardTxn", rt.id), sum(await pend())]);
    const okRel = await rl(`${TAG}-rel-ok`);
    chk("7.18", "เติมปกติ: ลงบัญชีทันที ไม่มีรายการค้าง และไม่มีแถวช่วยจำค้างบนบัตร", okRel.status === 200 && (await pend()).body?.data?.total === 0 && (await P.giftCardTxn.count({ where: { giftCardId: goodRow.id, type: "ADJUST" } })) === 0, "0", [sum(okRel), sum(await pend())]);
    const lateRel = [await faulty("AccountJournalEntry", "true", () => rl(`${TAG}-rel-late`), "P0001"), await rl(`${TAG}-rel-late`)];
    await P.apiIdempotency.deleteMany({ where: { tenantId: S.t, idemKey: `${TAG}-rel-late` } });
    const healed = await rl(`${TAG}-rel-late`);
    chk("7.23", "เติมแล้วลงบัญชีล้ม ส่งรหัสเดิมถึงบริการอีกครั้ง → ลงบัญชีให้เลย ยอดไม่เพิ่ม", lateRel.every((r) => r.status === 200) && healed.status === 200 && healed.body.data.balanceAfter === lateRel[0]!.body.data.balanceAfter && (await pend()).body?.data?.total === 0, "0", [...lateRel.map(sum), sum(healed), sum(await pend())]);
    // ข้อผิดถาวร: งวดบัญชีปิดจริง
    /** ปิดงวดของเดือน (เวลาไทย) ที่รายการวันที่ `at` จะถูกลง — ปริยาย = รายการของวันนี้ · เปิด = เปิดงวดที่เพิ่งปิด */
    let periodKey = "";
    const period = (status: "CLOSED" | "OPEN", at = new Date()) => {
      if (status === "CLOSED") periodKey = new Date(at.getTime() + 7 * 3_600_000).toISOString().slice(0, 7);
      return P.accountPeriod.upsert({ where: { systemId_periodKey: { systemId: accSys, periodKey } }, create: { tenantId: S.t, systemId: accSys, periodKey, status }, update: { status } });
    };
    await period("CLOSED");
    const shut = await sell(staffA);
    const shutId = shut.body?.data?.giftCardId as string;
    const shutRel = await app(staffA, "POST", `/giftcards/${shut.body?.data?.cardNumber}/reload`, { satang: 10_000, payMethods: pay(10_000), unitId: UA });
    const h1 = await pend();
    await giftCardExpire();
    await giftCardExpire(); // วันเดิมซ้ำ = ยังไม่ถึงรอบ ไม่ลองถี่
    const sameDay = await pend();
    await sweep(8);
    const h2 = await pend();
    const by = (r: Res, type: string) => (r.body?.data?.items ?? []).find((x: Any) => x.type === type && x.giftCardId === shutId);
    chk("7.19", "งวดบัญชีปิด: ขายได้ แต่รายการค้างบอกเหตุผลชัดและให้คนแก้ (ไม่ชวนให้ลงมือเอง — ระบบจะลงซ้ำ) · งานรายวันนับครั้งที่ลองเพิ่ม ไม่วนเงียบ · เติมของบัตรใบนั้นก็ขึ้นค้าง", shut.status === 200 && shutRel.status === 200 && by(h1, "SELL")?.reason === "period_closed" && by(h1, "SELL").needsAction === true && /งวด/.test(by(h1, "SELL").message ?? "") && !/ลงเอง|ลงบัญชีเอง/.test(by(h1, "SELL").message) && by(sameDay, "SELL")?.attempts === by(h1, "SELL").attempts + 1 && by(h2, "SELL")?.attempts === by(h1, "SELL").attempts + 2 && !!by(h1, "RELOAD") && !!by(h2, "RELOAD") && h2.body.data.total === 2, "period_closed", [sum(shut).slice(0, 40), sum(shutRel), h1.body?.data, h2.body?.data]);
    const [pr, pf, pk] = [await pend(staffA), await pend(cardMgrB), await api(S.key, "GET", "/giftcards/postings/pending")];
    chk("7.20", "รายการค้าง: ไม่มีสิทธิ์ดูแลบัตร → 403 · ผู้ดูแลสาขาอื่นไม่เห็น · คีย์ API ชุดผู้ดูแลอ่านได้เท่ากัน", denied(pr, 403, "scope_missing") && pf.status === 200 && pf.body.data.total === 0 && pk.status === 200 && isDeepStrictEqual(pk.body.data, h2.body?.data), "403/0/เท่ากัน", [sum(pr), sum(pf), sum(pk)]);
    await period("OPEN");
    await sweep(30);
    const shutTx = await P.giftCardTxn.findFirst({ where: { giftCardId: shutId, type: "RELOAD" } });
    chk("7.21", "เปิดงวดแล้ว งานรายวันลงครบทั้งขายและเติม", !!(await cardOf(shutId))?.accountingDocId && (await jv("GiftCard", shutId)) === 1 && (await jv("GiftCardTxn", shutTx?.id ?? "-")) === 1 && (await pend()).body?.data?.total === 0, "ครบ", [await cardOf(shutId).then((c: Any) => c?.accountingDocId), sum(await pend())]);
    // เครื่องตายหลังรับเงินก่อนลงบัญชี: ไม่มีใบสำคัญ ไม่มีใครได้จดว่าล้ม (แถวช่วยจำยังเป็นค่าตอนเปิดในธุรกรรมขาย)
    const untried = JSON.stringify({ attempts: 0, reason: "not_tried", message: null, at: null });
    const dead = await faulty("AccountJournalEntry", "true", () => sell(staffA), "P0001");
    const deadId = dead.body?.data?.giftCardId as string;
    const deadRel = await faulty("AccountJournalEntry", "true", () => rl(`${TAG}-rel-dead`), "P0001");
    const [deadTx, deadRelTx] = [await txnOf(deadId, "SELL"), await txnOf(goodRow.id, "RELOAD")];
    await P.giftCardTxn.updateMany({ where: { tenantId: S.t, idempotencyKey: { in: [noteKey(deadTx.id), noteKey(deadRelTx.id)] } }, data: { refId: untried } });
    const before = [await jv("GiftCard", deadId), await jv("GiftCardTxn", deadRelTx.id), (await cardOf(deadId)).accountingDocId];
    const h3 = await pend();
    await giftCardExpire();
    chk("7.22", "เครื่องตายก่อนมีใบสำคัญ (ขายและเติม) → ขึ้นค้างว่ายังไม่ได้ลอง แล้วงานรายวันลงใบใหม่ให้จริงอย่างละใบ", isDeepStrictEqual(before, [0, 0, null]) && deadRel.status === 200 && h3.body?.data?.total === 2 && itemOf(h3, deadTx.id)?.reason === "not_tried" && itemOf(h3, deadRelTx.id)?.reason === "not_tried" && !!(await cardOf(deadId))?.accountingDocId && (await jv("GiftCard", deadId)) === 1 && (await jv("GiftCardTxn", deadRelTx.id)) === 1 && (await pend()).body?.data?.total === 0, "0 → 1/1", [before, sum(h3), await jv("GiftCard", deadId), await jv("GiftCardTxn", deadRelTx.id)]);

    // ── ม1: ขายตอนเปิดลงบัญชี แต่จุดขายยังไม่เชื่อมสมุด = การขายไม่มีวันถูกลง ──
    await cool();
    await P.accountSystemLink.updateMany({ where: link, data: { enabled: false } });
    const un = await sell(staffA);
    const unId = un.body?.data?.giftCardId as string;
    const unNum = un.body?.data?.cardNumber as string;
    const topUp = (num: string, idem?: string, satang = 10_000) => app(staffA, "POST", `/giftcards/${num}/reload`, { satang, payMethods: pay(satang), unitId: UA }, idem);
    const unRel1 = await topUp(unNum);
    await P.accountSystemLink.updateMany({ where: link, data: { enabled: true } });
    const unRel2 = await topUp(unNum);
    const p24 = await pend();
    await sweep();
    chk("7.25", "ขายตอนจุดขายยังไม่เชื่อมสมุด แล้วเติม (ก่อนและหลังเชื่อม) → ไม่มีรายการค้างปลอม ไม่มีแถวช่วยจำ ไม่ลงย้อนหลัง", [un, unRel1, unRel2].every((r) => r.status === 200) && p24.body?.data?.total === 0 && (await helperRows(unId)) === 0 && (await jv("GiftCard", unId)) === 0 && (await pend()).body?.data?.total === 0, "0", [sum(un).slice(0, 40), sum(unRel1), sum(unRel2), sum(p24), await helperRows(unId)]);
    const okAfter = await sell(staffA);
    chk("7.26", "หลังเชื่อมสมุดแล้ว ขายใบใหม่ลงบัญชีตามปกติ", !!(await cardOf(okAfter.body?.data?.giftCardId))?.accountingDocId, "ลง", sum(okAfter).slice(0, 60));

    // ── ม2(ข): ทำเครื่องหมายว่าลงเองแล้ว ──
    await cool();
    await period("CLOSED");
    const KH = `${TAG}-sell-hand`;
    const hand = await sell(staffA, {}, KH);
    const handId = hand.body?.data?.giftCardId as string;
    const handNum = hand.body?.data?.cardNumber as string;
    const handTx = await txnOf(handId, "SELL");
    const xTx = `x${rand}ghost`;
    const no = [await act(staffA, handTx.id, "dismiss"), await act(mgr, handTx.id, "dismiss"), await act(cardMgrB, handTx.id, "dismiss"), await act(owner, xTx, "dismiss"), await act(owner, handTx.id, "dismiss", {}), await act(owner, handTx.id, "dismiss", { reason: "สั้น" })];
    const crossKey = await api(X.key, "POST", `/giftcards/postings/${handTx.id}/dismiss`, { reason: "ร้านอื่นสั่ง" });
    chk("7.27", "ไม่ต้องลง: ไม่มีสิทธิ์ดูแลบัตร 403 · สาขาอื่น/ไม่มีจริง/ร้านอื่น 404 ข้อความเดียวกัน · ไม่มีเหตุผล 422 · รายการยังค้างเหมือนเดิม", denied(no[0]!, 403) && denied(no[1]!, 403) && denied(no[2]!, 404) && denied(no[3]!, 404) && denied(crossKey, 404) && new Set([no[2], no[3], crossKey].map((r) => r!.body.error.message_th)).size === 1 && denied(no[4]!, 422) && denied(no[5]!, 422) && !!itemOf(await pend(), handTx.id), "403/404/422", [...no.map(sum), sum(crossKey)]);
    const dis = [await act(cardMgrA, handTx.id, "dismiss"), await act(cardMgrA, handTx.id, "dismiss")];
    const [open, gone] = [await pend(), await pend(owner, "dismissed")];
    const handRel = await topUp(handNum);
    await period("OPEN");
    await sweep();
    await sweep(30);
    await P.apiIdempotency.deleteMany({ where: { tenantId: S.t, idemKey: KH } });
    const again = await sell(staffA, {}, KH); // ขายซ้ำคีย์เดิมถึงบริการ
    await G.ensureGiftCardSalePosted(S.t, handId, { accountingLink: true }).catch(() => null); // ตัวรับเหตุการณ์
    const relTx = await txnOf(handId, "RELOAD");
    const pRel = await pend();
    chk("7.28", "ทำเครื่องหมายแล้วเปิดงวด → ไม่มีทางไหนลงซ้ำ (งานรายวัน · ขายซ้ำรหัสเดิม · ตัวรับเหตุการณ์) · หายจากรายการค้าง อยู่ในรายการที่ทำเครื่องหมายพร้อมเหตุผล", dis.every((r) => r.status === 200 && r.body.data.dismissed === true) && !itemOf(open, handTx.id) && itemOf(gone, handTx.id)?.reason === "dismissed" && itemOf(gone, handTx.id)?.message === "ลงใบสำคัญเองแล้ว JV-9" && again.status === 200 && again.body.data.giftCardId === handId && (await jv("GiftCard", handId)) === 0 && (await cardOf(handId)).accountingDocId === null, "0", [...dis.map(sum), sum(gone), sum(again).slice(0, 60), await jv("GiftCard", handId)]);
    chk("7.29", "เติมบัตรที่การขายถูกกันไว้ → ไม่บอกว่าระบบจะลงให้ บอกว่าต้องมีคนทำ · สั่งลงไม่ได้ (409) · ทำเครื่องหมายได้", handRel.status === 200 && itemOf(pRel, relTx.id)?.reason === "sale_excluded" && itemOf(pRel, relTx.id).needsAction === true && denied(await act(owner, relTx.id, "post"), 409) && (await act(owner, relTx.id, "dismiss")).status === 200 && (await pend()).body?.data?.total === 0, "sale_excluded", [sum(handRel), sum(pRel)]);
    const denyPost = await act(owner, handTx.id, "post");
    const back = [await act(owner, handTx.id, "restore"), await act(owner, handTx.id, "restore")];
    await sweep();
    const late = [await act(owner, handTx.id, "dismiss"), await act(owner, handTx.id, "restore")];
    const au = (await P.auditLog.findMany({ where: { tenantId: S.t, targetType: "GiftCard", targetId: handId }, orderBy: { createdAt: "asc" } })) as Any[];
    chk("7.30", "ย้อนเครื่องหมาย → งานรายวันลงให้ครั้งเดียว · ที่ทำเครื่องหมายอยู่สั่งลงไม่ได้ (409) · ลงแล้วทำเครื่องหมาย/ย้อนไม่ได้ (409)", denied(denyPost, 409) && back.every((r) => r.status === 200 && r.body.data.dismissed === false) && (await jv("GiftCard", handId)) === 1 && !!(await cardOf(handId)).accountingDocId && late.every((r) => denied(r, 409)), "1", [sum(denyPost), ...back.map(sum), ...late.map(sum), await jv("GiftCard", handId)]);
    const mine = au.filter((r) => r.after?.txnId === handTx.id);
    chk("7.31", "บันทึกว่าใครทำเครื่องหมาย เหตุผล ทางไหน และใครย้อน — ครั้งละหนึ่งแถว (ทำซ้ำไม่เพิ่ม)", mine.length === 2 && mine[0].actorId === cardMgrA.userId && mine[0].after.reason === "ลงใบสำคัญเองแล้ว JV-9" && mine[0].after.via === "app" && mine[0].after.opId === "giftcards.postings.dismiss" && mine[1].after.opId === "giftcards.postings.restore" && mine[1].actorId === uOwner, "2", au.map((r) => [r.actorId, r.after]));
    await act(owner, relTx.id, "restore");
    const relPost = await act(owner, relTx.id, "post");
    chk("7.32", "การขายลงแล้ว ย้อนรายการเติม + สั่งลงเลย → ลงทันที", relPost.status === 200 && relPost.body.data.posted === true && (await jv("GiftCardTxn", relTx.id)) === 1 && (await helperRows(handId)) === 0, "posted", sum(relPost));

    // ── ม2(ค): รายการก่อนขึ้นรุ่นนี้ = ไม่ลงเองจนกว่ามีคนสั่ง ──
    await cool();
    // ฉากนี้ย้อนวันที่เชื่อมสมุด ⇒ บัตรของข้อ 7.25 (ขายตอนยังไม่เชื่อม) จะดูเหมือนเชื่อมก่อนขาย — ยกเลิกบิลใบนั้นก่อน (บิลยกเลิก = ไม่ค้าง)
    await P.posSale.updateMany({ where: { tenantId: S.t, giftCardId: unId }, data: { status: "VOIDED" } });
    await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT}, "createdAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
    const age = async (cardId: string) => {
      await P.$executeRaw`UPDATE "GiftCardTxn" SET "createdAt" = ${OLD} WHERE "giftCardId" = ${cardId}`;
      await P.$executeRaw`UPDATE "GiftCard" SET "createdAt" = ${OLD} WHERE id = ${cardId}`;
    };
    /** รายการของรุ่นก่อน: รับเงินแล้ว ลงบัญชีไม่สำเร็จ ไม่มีแถวช่วยจำ (`tried` = มีแถวแต่เก่ากว่าจุดตัด) */
    const oldSale = async (tried = false) => {
      const r = await faulty("AccountJournalEntry", "true", () => sell(staffA), "P0001");
      const id = r.body.data.giftCardId as string;
      if (!tried) await P.giftCardTxn.deleteMany({ where: { giftCardId: id, refType: "POST_PENDING" } });
      await age(id);
      return { id, num: r.body.data.cardNumber as string, tx: (await txnOf(id, "SELL")).id as string };
    };
    const [o1, o2, o3] = [await oldSale(), await oldSale(true), await oldSale()];
    const baseCard = await sell(staffA);
    const oldRelCard = baseCard.body.data as Any;
    await faulty("AccountJournalEntry", "true", () => topUp(oldRelCard.cardNumber), "P0001");
    await P.giftCardTxn.deleteMany({ where: { giftCardId: oldRelCard.giftCardId, refType: "POST_PENDING" } });
    await age(oldRelCard.giftCardId);
    const oldRel = await txnOf(oldRelCard.giftCardId, "RELOAD");
    const q1 = await pend();
    await sweep(); await sweep(9); await giftCardExpire();
    const q2 = await pend();
    const olds = [o1.tx, o2.tx, o3.tx, oldRel.id];
    chk("7.33", "ขาย/เติมเก่ากว่าจุดตัด (ไม่มีหรือมีแถวช่วยจำ) → แสดงว่าต้องมีคนตัดสิน งานรายวันไม่ลงให้เอง", [q1, q2].every((q) => q.body?.data?.total === 4 && olds.every((id) => itemOf(q, id)?.reason === "needs_decision" && itemOf(q, id).needsAction === true && /[ก-๙]/.test(itemOf(q, id).message ?? ""))) && (await jv("GiftCard", o1.id)) + (await jv("GiftCard", o2.id)) + (await jv("GiftCard", o3.id)) + (await jv("GiftCardTxn", oldRel.id)) === 0, "4 รายการ · 0 ใบ", [sum(q1), q2.body?.data?.items?.map((x: Any) => [x.type, x.reason])]);
    const waitOld = await topUp(o3.num); // เติมบัตรที่การขายเก่ายังรอคนตัดสิน
    const waitTx = await txnOf(o3.id, "RELOAD");
    const q3 = itemOf(await pend(), waitTx.id);
    const d3 = [await act(owner, o3.tx, "dismiss"), await act(owner, o3.tx, "restore")];
    await sweep();
    chk("7.34", "เติมบัตรที่การขายเก่ารอตัดสิน → บอกว่าต้องมีคนทำก่อน · ทำเครื่องหมายแล้วย้อนรายการเก่า กลับไปรอตัดสิน ไม่กลายเป็นลงเอง", waitOld.status === 200 && q3?.reason === "waiting_sale" && q3.needsAction === true && d3.every((r) => r.status === 200) && itemOf(await pend(), o3.tx)?.reason === "needs_decision" && (await jv("GiftCard", o3.id)) === 0, "needs_decision", [q3, ...d3.map(sum), await jv("GiftCard", o3.id)]);
    const g = [await act(owner, o1.tx, "post"), await act(owner, o1.tx, "post"), await act(owner, oldRel.id, "post"), await act(cardMgrB, o2.tx, "post"), await act(staffA, o2.tx, "post")];
    chk("7.35", "สั่ง \"ลงรายการนี้เลย\" → ลงครั้งเดียว วันที่ = วันรับเงิน · สั่งซ้ำไม่ลงซ้ำ · สาขาอื่น 404 · ไม่มีสิทธิ์ 403", g.slice(0, 3).every((r) => r.status === 200 && r.body.data.posted === true) && denied(g[3]!, 404) && denied(g[4]!, 403) && (await jv("GiftCard", o1.id)) === 1 && (await jv("GiftCardTxn", oldRel.id)) === 1 && Math.abs((await P.accountJournalEntry.findFirst({ where: { tenantId: S.t, refId: o1.id } })).date.getTime() - OLD.getTime()) < DAY && (await jv("GiftCard", o2.id)) === 0, "1/1", g.map(sum));
    await period("CLOSED", OLD); // วันที่ลงบัญชี = วันรับเงินของรายการเก่า
    const wait = await act(owner, o2.tx, "post");
    await period("OPEN");
    await sweep();
    chk("7.36", "สั่งลงตอนงวดปิด → posted false พร้อมเหตุ · เปิดงวดแล้วงานรายวันรับช่วงต่อ (มีคนสั่งแล้ว)", wait.status === 200 && wait.body.data.posted === false && wait.body.data.reason === "period_closed" && /งวด/.test(wait.body.data.message ?? "") && (await jv("GiftCard", o2.id)) === 1, "false → 1", [sum(wait), await jv("GiftCard", o2.id)]);
    const keyPost = await api(S.key, "POST", `/giftcards/postings/${o3.tx}/post`, {});
    await sweep();
    chk("7.37", "คีย์ API ชุดผู้ดูแลสั่งได้เท่ากัน · การเติมที่รออยู่ลงตามในรอบถัดไป", keyPost.status === 200 && keyPost.body.data.posted === true && (await jv("GiftCard", o3.id)) === 1 && (await jv("GiftCardTxn", waitTx.id)) === 1 && (await pend()).body?.data?.total === 0, "ครบ", [sum(keyPost), sum(await pend())]);

    // ── ก1: เพดานต่อรอบ · เว้นระยะ · บันทึกเดียวต่อรอบ · งบเวลา ──
    await cool();
    await period("CLOSED");
    const many: { id: string; tx: string }[] = [];
    for (let i = 0; i < 5; i++) { const r = await sell(owner); many.push({ id: r.body.data.giftCardId, tx: (await txnOf(r.body.data.giftCardId, "SELL")).id }); }
    const tries = async () => { const p = await pend(); return many.map((x) => itemOf(p, x.tx)?.attempts as number); };
    const warns = () => P.opsEvent.count({ where: { source: "giftcard-post", level: "WARN", detail: { contains: "left=" } } }) as Promise<number>;
    const rowWarns = () => P.opsEvent.count({ where: { source: "giftcard-post", level: "WARN", tenantId: S.t } }) as Promise<number>;
    // ตัวรับเหตุการณ์ของการขายล่าสุดอาจยังลองอยู่เบื้องหลัง — รอจนจำนวนครั้งที่ลองนิ่งก่อนเริ่มนับ
    for (let last = "", now = JSON.stringify(await tries()); last !== now; now = JSON.stringify(await tries())) { last = now; await new Promise((r) => setTimeout(r, 1_500)); }
    const [t0, w0, rw0] = [await tries(), await warns(), await rowWarns()];
    const r1 = await sweep(0, { max: 2 });
    const t1 = await tries();
    const r2 = await sweep(0, { max: 2 });
    const t2 = await tries();
    await sweep(0, { max: 2 });
    const t3 = await tries();
    await sweep(0, { max: 2 });
    const t4 = await tries();
    const add = (t: number[]) => t.reduce((n, x, i) => n + x - t0[i]!, 0);
    chk("7.38", "ค้างเยอะ: รอบหนึ่งลองไม่เกินเพดาน รอบถัดไปหยิบที่ยังไม่ได้ลองก่อน ไม่วนรายการเดิม · ครบแล้ววันเดียวกันไม่ลองซ้ำ · เตือนครั้งเดียวต่อรอบ", r1.left === 2 && r2.left === 2 && isDeepStrictEqual([add(t1), add(t2), add(t3), add(t4)], [2, 4, 5, 5]) && t4.every((x, i) => x === t0[i]! + 1) && (await warns()) === w0 + 3 && (await rowWarns()) === rw0, "2 4 5 5 · เตือน 3", [r1, r2, t0, t1, t2, t3, t4, (await warns()) - w0, (await rowWarns()) - rw0]);
    const gap = async (d: number) => { const b = add(await tries()); await sweep(d); return add(await tries()) - b; };
    const gaps = [await gap(1), await gap(1.5), await gap(3), await gap(4), await gap(7), await gap(8), await gap(14)];
    chk("7.39", "เว้นระยะห่างขึ้นตามจำนวนรอบ: 1 · 2 · 4 · 7 วัน", isDeepStrictEqual(gaps, [5, 0, 5, 0, 5, 0, 5]), "5 0 5 0 5 0 5", gaps);
    await period("OPEN");
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    let ready!: () => void;
    const isHeld = new Promise<void>((r) => { ready = r; });
    const holder = P.$transaction(async (tx: Any) => { await tx.$queryRawUnsafe(`SELECT id FROM "GiftCard" WHERE id IN (${many.map((x) => `'${x.id}'`).join(",")}) FOR UPDATE`); ready(); await held; }, { timeout: 60_000, maxWait: 15_000 });
    await isHeld;
    const t = Date.now();
    const slow = await Promise.race([sweep(60, { budgetMs: 1_500 }), new Promise((r) => setTimeout(() => r("ค้าง"), 12_000))]);
    const took = Date.now() - t;
    release();
    await holder;
    chk("7.40", "ฐานค้างกลางรายการ → ตัวกวาดคืนภายในงบเวลา ไม่โยน งานถัดไปของ cron ได้ทำต่อ", (slow as Any)?.timedOut === true && took < 4_000, "≤ 1.5 วิ", [slow, took]);
    await new Promise((r) => setTimeout(r, 1_500));
    await sweep(60);
    chk("7.41", "พ้นเหตุแล้วรอบถัดไปลงครบ อย่างละใบเดียว", (await Promise.all(many.map((x) => jv("GiftCard", x.id)))).every((n) => n === 1) && (await pend()).body?.data?.total === 0, "1×5", [await Promise.all(many.map((x) => jv("GiftCard", x.id))), sum(await pend())]);

    // ── เลขที่ใบสำคัญชน ≠ ลงแล้ว ──
    await cool();
    const clash = await faulty("AccountJournalEntry", "true", async () => [await topUp(goodRow.number), await sell(staffA)], "23505");
    const [cRel, cSell] = [await txnOf(goodRow.id, "RELOAD"), await txnOf(clash[1]!.body?.data?.giftCardId, "SELL")];
    const pc = await pend();
    await sweep();
    chk("7.42", "ลงบัญชีชนค่าไม่ซ้ำอื่น (เลขที่ใบสำคัญ) โดยยังไม่มีใบของรายการนี้ → ยังค้าง ไม่ถูกถือว่าลงแล้ว · รอบถัดไปลงให้", clash.every((r) => r.status === 200) && itemOf(pc, cRel.id)?.reason === "temporary" && itemOf(pc, cSell.id)?.reason === "temporary" && (await jv("GiftCardTxn", cRel.id)) === 1 && (await jv("GiftCard", cSell.giftCardId)) === 1 && (await pend()).body?.data?.total === 0, "temporary → 1", [clash.map((r) => sum(r).slice(0, 60)), sum(pc), await jv("GiftCardTxn", cRel.id), await jv("GiftCard", cSell.giftCardId)]);

    // ── ตัวกวาดวิ่งพร้อมการขาย/เติม/คิวเหตุการณ์ ──
    const races: string[] = [];
    for (let i = 0; i < 6; i++) {
      await cool();
      const stuck = await faulty("AccountJournalEntry", "true", async () => { const c = await sell(staffA); const u = await topUp(c.body.data.cardNumber); return { id: c.body.data.giftCardId as string, num: c.body.data.cardNumber as string, ok: u.status }; }, "P0001");
      const oldTx = await txnOf(stuck.id, "RELOAD");
      const out = await Promise.allSettled([sweep(), sweep(), topUp(stuck.num), G.ensureGiftCardSalePosted(S.t, stuck.id, { accountingLink: true }), sell(staffA)]);
      await sweep(40);
      const fresh = await txnOf(stuck.id, "RELOAD");
      const sold2 = (out[4] as Any).value?.body?.data?.giftCardId as string;
      const n = [await jv("GiftCard", stuck.id), await jv("GiftCardTxn", oldTx.id), await jv("GiftCardTxn", fresh.id), await jv("GiftCard", sold2), await helperRows(stuck.id), (await pend()).body?.data?.total];
      if (!isDeepStrictEqual(n, [1, 1, 1, 1, 0, 0]) || oldTx.id === fresh.id) races.push(`#${i} ${JSON.stringify(n)}`);
    }
    const dup = (await P.$queryRaw`SELECT count(*)::int AS n FROM (SELECT "refType", "refId" FROM "AccountJournalEntry" WHERE "tenantId" = ${S.t} AND "refType" IN ('GiftCard', 'GiftCardTxn') GROUP BY 1, 2 HAVING count(*) > 1) d`)[0].n;
    chk("7.43", "ตัวกวาดสองตัว + เติม + ขาย + ตัวรับเหตุการณ์พร้อมกัน 6 รอบ → ทุกรายการมีใบสำคัญใบเดียว ไม่มีแถวช่วยจำค้าง", races.length === 0 && dup === 0, "1 1 1 1 0 0", [races, dup]);
    const toggles: string[] = [];
    for (let i = 0; i < 6; i++) {
      const c = await faulty("AccountJournalEntry", "true", () => sell(staffA), "P0001");
      const id = c.body.data.giftCardId as string;
      const tx = (await txnOf(id, "SELL")).id as string;
      const [, d] = await Promise.all([sweep(), act(owner, tx, "dismiss")]);
      await sweep(40);
      const n = await jv("GiftCard", id);
      if (!((d.status === 200 && n === 0) || (d.status === 409 && n === 1))) toggles.push(`#${i} ${d.status}/${n}`);
      if (i % 3 === 0) await cool();
    }
    chk("7.44", "กด \"ไม่ต้องลง\" พร้อมงานรายวัน 6 รอบ → เกิดอย่างใดอย่างหนึ่ง (บอกสำเร็จ = ไม่มีใบ · 409 = ลงแล้วใบเดียว)", toggles.length === 0, "อย่างเดียว", toggles);

    // ── แถวช่วยจำไม่โผล่ที่อื่น ──
    await cool();
    const mw = await mkMember(S.key, `ถือบัตร${rand}`, UA);
    const wb = await faulty("AccountJournalEntry", "true", async () => { const c = await sell(staffA, { buyerCustomerId: mw, recipient: { customerId: mw } }); await topUp(c.body.data.cardNumber); return c.body.data as Any; }, "P0001");
    const [wal, hist, act360, rows] = [await app(staffA, "GET", `/members/${mw}/wallet`), await api(S.key, "GET", `/members/${mw}/history`), await api(S.key, "GET", `/members/${mw}/activity`), await G.list(gctx, { q: wb.cardNumber })];
    const cardsW = wal.body?.data?.giftCards ?? [];
    const texts = [wal.text, hist.text, act360.text, JSON.stringify(rows), JSON.stringify(await G.listForCustomer(gctx, mw))];
    chk("7.45", "กระเป๋า ประวัติสมาชิก และรายการบัตร ขณะมีแถวช่วยจำ: ยอดถูก ไม่มีแถวช่วยจำโผล่", (await helperRows(wb.giftCardId)) === 2 && cardsW.length === 1 && cardsW[0].balanceSatang === 60_000 && hist.status === 200 && act360.status === 200 && rows.rows.length === 1 && rows.rows[0].balanceSatang === 60_000 && texts.every((x) => !/POST_PENDING|giftcard-post-|not_tried|ADJUST/.test(x)), "2 แถว ไม่โผล่", [await helperRows(wb.giftCardId), cardsW, hist.status, act360.status, texts.map((x) => /POST_PENDING|giftcard-post-|not_tried|ADJUST/.exec(x)?.[0] ?? null)]);
    await sweep();

    // ── คำตอบหายของการเติม ──
    const KL = `${TAG}-rl-lost`;
    const l0 = await topUp(goodRow.number, KL);
    const nRel = () => P.giftCardTxn.count({ where: { giftCardId: goodRow.id, type: "RELOAD" } }) as Promise<number>;
    const c0 = await nRel();
    const lostRel = await lostAnswers(staffA, KL, () => topUp(goodRow.number, KL), (r) => isDeepStrictEqual(r.body.data, l0.body?.data));
    chk("7.46", "เติมสำเร็จแต่คำตอบหาย → ส่งรหัสเดิมได้ยอดเดิม ไม่เติมซ้ำ", l0.status === 200 && lostRel.length === 0 && (await nRel()) === c0, "ผลเดิม", [sum(l0), lostRel]);

    // ── รอบแก้ที่สาม (ผู้ตรวจอิสระ) ──
    await cool();
    const Pend = (await import("@/lib/modules/giftcard/pending" as string)) as Any;
    const { MEMBER_OPS: OPS3 } = (await import("@/lib/modules/member/api/registry")) as Any;
    chk("7.47", "จุดตัดของรุ่นจริงอยู่ในอนาคต (5 ม.ค. 2027 00:00 เวลาไทย) — ผู้รวมตั้งเป็นวันขึ้นระบบ", Pend.POST_AUTO_SINCE === "2027-01-04 17:00:00", "2027-01-04 17:00:00", Pend.POST_AUTO_SINCE);
    const total = async () => (await pend()).body?.data?.total as number;
    const start0 = await total();
    /** รอตัวรับเหตุการณ์ของการขายนี้จบ (ทำงานเบื้องหลัง — ถ้าไม่รอ มันลง/ผูกใบให้เองกลางข้อสอบ) */
    const soldDone = async (id: string) => { for (let i = 0; i < 60 && (await P.outboxEvent.count({ where: { tenantId: S.t, idempotencyKey: `giftcard.sold#${id}`, status: "PENDING" } })) > 0; i++) await new Promise((r) => setTimeout(r, 250)); };
    /** ขายแล้วลงบัญชีไม่สำเร็จ (แถวช่วยจำอยู่) */
    const failSale = async (idem?: string, who: Who = staffA) => {
      const r = await faulty("AccountJournalEntry", "true", async () => { const x = await sell(who, {}, idem); await soldDone(x.body?.data?.giftCardId); return x; }, "P0001");
      const id = r.body?.data?.giftCardId as string;
      return { id, num: r.body?.data?.cardNumber as string, pin: r.body?.data?.pin as string, tx: (await txnOf(id, "SELL")).id as string };
    };
    const dropNotes = (giftCardId: string) => P.giftCardTxn.deleteMany({ where: { giftCardId, refType: "POST_PENDING" } });
    const replay = async (idem: string) => { await P.apiIdempotency.deleteMany({ where: { tenantId: S.t, idemKey: idem } }); return sell(staffA, {}, idem); };
    const consume = (id: string) => G.ensureGiftCardSalePosted(S.t, id, { accountingLink: true }).catch((e: Error) => e.message);
    const allPaths = async (id: string, idem: string) => { await replay(idem); await consume(id); await sweep(); await sweep(40); };

    // 1.1 เติมด้วยรุ่นเก่าหลังจุดตัด (ไม่มีแถวช่วยจำ ไม่มีใบสำคัญ)
    const ghost = await sell(staffA);
    const [ghostId, ghostNum] = [ghost.body.data.giftCardId as string, ghost.body.data.cardNumber as string];
    await faulty("AccountJournalEntry", "true", () => topUp(ghostNum), "P0001");
    await dropNotes(ghostId);
    const ghostRel = await txnOf(ghostId, "RELOAD");
    const g1 = itemOf(await pend(), ghostRel.id);
    await sweep(); await sweep(40);
    const g2 = [itemOf(await pend(), ghostRel.id)?.reason, await jv("GiftCardTxn", ghostRel.id)];
    const g3 = await act(owner, ghostRel.id, "post");
    chk("7.48", "เติมหลังจุดตัดโดยรุ่นเก่า (ไม่มีแถวช่วยจำ ไม่มีใบสำคัญ) → ขึ้นรอคนตัดสิน ไม่หายเงียบ · งานรายวันไม่ลงเอง · สั่งลงได้ครั้งเดียว", start0 === 0 && g1?.reason === "needs_decision" && isDeepStrictEqual(g2, ["needs_decision", 0]) && g3.body?.data?.posted === true && (await jv("GiftCardTxn", ghostRel.id)) === 1 && (await total()) === 0, "needs_decision", [start0, g1, g2, sum(g3)]);
    await setG({ accountingLink: false });
    const offRel = await topUp(ghostNum);
    await setG({ accountingLink: true });
    const offTx = await txnOf(ghostId, "RELOAD");
    const offPost = await act(owner, offTx.id, "post");
    await sweep();
    chk("7.49", "เติมตอนร้านปิดลงบัญชี (รุ่นนี้) → ตั้งใจไม่ลง: ไม่ขึ้นรายการค้าง สั่งลงไม่ได้ (404) ไม่ลงย้อนหลัง", offRel.status === 200 && (await total()) === 0 && denied(offPost, 404) && (await jv("GiftCardTxn", offTx.id)) === 0, "0", [sum(offRel), await total(), sum(offPost), await jv("GiftCardTxn", offTx.id)]);

    // 1.4 จุดขายถูกผูกเข้าสมุดอื่นหลังรับเงิน
    const acc2 = (await createSystem(S.t, "ACCOUNT", `ACC2 ${rand}`)).id as string;
    await accSvc.saveSettings(S.t, acc2, { orgPrefix: "บริษัท", orgName: `QC M5B2 ${rand} จำกัด`, taxId: "0835565009998", branchCode: "00000", vatRegistered: false, vatRateBp: 700, taxPointBasis: "ON_ISSUE", defaultDueDays: 30, defaultValidDays: 30 });
    await gl.ensureAccounting({ tenantId: S.t, systemId: acc2 });
    const KM = `${TAG}-moved`;
    const mv = await failSale(KM);
    await faulty("AccountJournalEntry", "true", () => topUp(ghostNum), "P0001");
    const mvRel = await txnOf(ghostId, "RELOAD");
    await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: false } });
    await P.accountSystemLink.create({ data: { ...link, systemId: acc2 } });
    await allPaths(mv.id, KM);
    const mp = await pend();
    const m0 = [await jv("GiftCard", mv.id), await jv("GiftCardTxn", mvRel.id)];
    const mvPost = [await act(owner, mv.tx, "post"), await act(owner, mvRel.id, "post")];
    const inBook = async (refId: string) => ((await P.accountJournalEntry.findMany({ where: { tenantId: S.t, refId }, select: { systemId: true } })) as Any[]).map((e) => e.systemId as string);
    chk("7.50", "จุดขายถูกผูกเข้าสมุดอื่นระหว่างค้าง → ไม่ลงเองทุกทาง (งานรายวัน · ขายซ้ำรหัสเดิม · ตัวรับเหตุการณ์) บอกว่าสมุดเปลี่ยน · คนสั่งแล้วลงสมุดที่ผูกอยู่ตอนสั่ง ครั้งเดียว", isDeepStrictEqual(m0, [0, 0]) && [mv.tx, mvRel.id].every((id) => itemOf(mp, id)?.reason === "needs_decision" && /สมุด.*เล่มอื่น/.test(itemOf(mp, id).message ?? "")) && mvPost.every((r) => r.body?.data?.posted === true) && isDeepStrictEqual([await inBook(mv.id), await inBook(mvRel.id)], [[acc2], [acc2]]), "needs_decision", [m0, mp.body?.data?.items, mvPost.map(sum), await inBook(mv.id)]);
    await P.accountSystemLink.deleteMany({ where: { ...link, systemId: acc2 } });
    await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: true } });
    await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;

    // 1.2 ทำเครื่องหมายไม่ต้องลง แล้วใช้บัตร · 1.5 บันทึกและแจ้งเจ้าของ
    await cool();
    const du = await failSale();
    const bell = () => P.appNotification.findMany({ where: { tenantId: S.t, recipientUserId: uOwner, title: { contains: "ลงบัญชี" } } }) as Promise<Any[]>;
    const bell0 = (await bell()).length;
    const duDis = await act(cardMgrA, du.tx, "dismiss");
    const bell1 = await bell();
    const used = await api(S.key, "POST", `/giftcards/${du.num}/use`, { pin: du.pin, satang: 10_000, saleId: `ext-${rand}` });
    const usedTx = await txnOf(du.id, "USE");
    const sumDis = String((OPS3 as Any[]).find((o) => o.id === "giftcards.postings.dismiss")?.summary ?? "");
    chk("7.51", "ทำเครื่องหมายไม่ต้องลงแล้วใช้บัตรทาง giftcards.use → ตัดยอดได้ ไม่ลงบัญชี · คำอธิบายคำสั่งบอกตรงว่าบิลหน้าขาย POS ยังลง Dr 2110", duDis.status === 200 && used.status === 200 && (await jv("GiftCardTxn", usedTx?.id ?? "-")) === 0 && /POS bill/.test(sumDis) && /Dr 2110/.test(sumDis) && /giftcards\.use/.test(sumDis) && !/top-ups, use and expiry/.test(sumDis), "0 + ข้อความ", [sum(duDis), sum(used), await jv("GiftCardTxn", usedTx?.id ?? "-"), sumDis.slice(0, 200)]);
    const keyBack = await api(S.key, "POST", `/giftcards/postings/${du.tx}/restore`, {});
    const ownDis = await act(owner, du.tx, "dismiss");
    const bell2 = (await bell()).length;
    await act(owner, du.tx, "restore");
    const duPost = await act(owner, du.tx, "post");
    const auD = (await P.auditLog.findMany({ where: { tenantId: S.t, targetId: du.id }, orderBy: { createdAt: "asc" } })) as Any[];
    const byKey = auD.find((r) => r.after?.via !== "app" && /restore/.test(r.after?.opId ?? ""));
    chk("7.52", "บันทึกแยกชื่อการกระทำ ลง/ไม่ต้องลง/ย้อน (ไม่ปนกับออก PIN) มีเหตุผลและยอด · คีย์ API = API_KEY + เลขคีย์", duPost.body?.data?.posted === true && keyBack.status === 200 && isDeepStrictEqual(auD.map((r) => r.action), ["dismiss", "restore", "dismiss", "restore", "post"].map((x) => `member.giftcard.posting.${x}`)) && auD.every((r) => r.after?.satang === 50_000 && r.after.type === "SELL") && auD[0].after.reason === "ลงใบสำคัญเองแล้ว JV-9" && auD[0].actorId === cardMgrA.userId && auD[0].actorType === "USER" && byKey?.actorType === "API_KEY" && KEY_IDS.includes(byKey.actorId), "5 แถว", auD.map((r) => [r.action, r.actorType, r.actorId, r.after]));
    chk("7.53", "คนอื่นทำเครื่องหมายไม่ต้องลง → เจ้าของได้แจ้งเตือนในแอป (ยอด เหตุผล ไม่มีเลขเต็ม) · เจ้าของทำเอง = ไม่แจ้งตัวเอง", bell1.length === bell0 + 1 && bell2 === bell0 + 1 && /500/.test(bell1.at(-1)?.body ?? "") && /JV-9/.test(bell1.at(-1)?.body ?? "") && !(bell1.at(-1)?.body ?? "").includes(du.num) && ownDis.status === 200, "1", [bell0, bell1, bell2], "MAJOR");

    // 1.3 บัตรแลกบริการที่ออกภาษีขายตอนขาย
    const ss = await failSale();
    await P.giftCard.update({ where: { id: ss.id }, data: { vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 3_271 } });
    const ssDis = await act(owner, ss.tx, "dismiss");
    const ssStill = itemOf(await pend(), ss.tx);
    await P.giftCard.update({ where: { id: ss.id }, data: { saleVatSatang: 0 } });
    const ssNoVat = await act(owner, ss.tx, "dismiss");
    chk("7.54", "ทำเครื่องหมายไม่ต้องลงกับการขายบัตรแลกบริการที่มีภาษีขาย → 409 พร้อมเหตุผล ยังค้างอยู่ · ที่ไม่มีภาษีตอนขายทำได้", denied(ssDis, 409) && /ภาษี/.test(ssDis.body.error.message_th) && !!ssStill && ssNoVat.status === 200, "409", [sum(ssDis), ssStill, sum(ssNoVat)]);

    // 1.6 บิลยกเลิก · รายการที่รอตัดสิน · ก่อนจุดตัด · ใบสำคัญที่มีอยู่แล้ว
    const KV = `${TAG}-void`;
    const vd = await failSale(KV);
    await faulty("AccountJournalEntry", "true", () => topUp(ghostNum), "P0001");
    const vdRel = await txnOf(ghostId, "RELOAD");
    await P.posSale.updateMany({ where: { id: { in: [(await cardOf(vd.id)).saleId, vdRel.refId] } }, data: { status: "VOIDED" } });
    await allPaths(vd.id, KV);
    chk("7.55", "ยกเลิกบิลขาย/เติมแล้วเล่นเหตุการณ์ซ้ำ · ขายซ้ำรหัสเดิม · งานรายวัน → ไม่ลงบัญชี ไม่ค้าง", (await jv("GiftCard", vd.id)) === 0 && (await jv("GiftCardTxn", vdRel.id)) === 0 && (await total()) === 0, "0", [await jv("GiftCard", vd.id), await jv("GiftCardTxn", vdRel.id), sum(await pend())]);
    const KO = `${TAG}-ask`;
    const ask = await failSale(KO);
    await dropNotes(ask.id); // การขายของรุ่นเก่าหลังจุดตัด
    await allPaths(ask.id, KO);
    const KB = `${TAG}-before`;
    const old2 = await failSale(KB);
    await age(old2.id); // มีแถวช่วยจำ แต่รับเงินก่อนจุดตัด
    await allPaths(old2.id, KB);
    const ap = await pend();
    chk("7.56", "รายการที่รอคนตัดสิน/ก่อนจุดตัด → ขายซ้ำรหัสเดิม ตัวรับเหตุการณ์ และงานรายวันไม่ลงให้", (await jv("GiftCard", ask.id)) === 0 && (await jv("GiftCard", old2.id)) === 0 && itemOf(ap, ask.tx)?.reason === "needs_decision" && itemOf(ap, old2.tx)?.reason === "needs_decision", "0", [await jv("GiftCard", ask.id), await jv("GiftCard", old2.id), sum(ap)]);
    for (const x of [ask.tx, old2.tx]) await act(owner, x, "post");

    const linkedSale = await sell(staffA);
    const lsId = linkedSale.body.data.giftCardId as string;
    const lsTx = (await txnOf(lsId, "SELL")).id as string;
    const lsDoc = (await cardOf(lsId)).accountingDocId as string;
    await soldDone(lsId);
    await P.giftCard.update({ where: { id: lsId }, data: { accountingDocId: null } });
    const lsDis = await act(owner, lsTx, "dismiss");
    const lsPost = await act(owner, lsTx, "post");
    chk("7.57", "มีใบสำคัญจริงแล้วแต่บัตรยังไม่ผูก → ทำเครื่องหมายไม่ต้องลงไม่ได้ (409) · สั่งลง = ผูกใบเดิม ไม่ลงซ้ำ", denied(lsDis, 409) && /พบใบสำคัญ/.test(lsDis.body.error.message_th) && lsPost.body?.data?.posted === true && (await jv("GiftCard", lsId)) === 1 && (await cardOf(lsId)).accountingDocId === lsDoc, "409/ผูก", [sum(lsDis), sum(lsPost), await jv("GiftCard", lsId)]);

    const twin: string[] = [];
    for (let i = 0; i < 6; i++) {
      await cool();
      const f1 = await failSale();
      await faulty("AccountJournalEntry", "true", () => topUp(ghostNum), "P0001");
      const f1Rel = await txnOf(ghostId, "RELOAD");
      const both = await Promise.all([act(owner, f1.tx, "post"), act(cardMgrA, f1.tx, "post"), act(owner, f1Rel.id, "post"), act(cardMgrA, f1Rel.id, "post")]);
      const n = [await jv("GiftCard", f1.id), await jv("GiftCardTxn", f1Rel.id)];
      if (!both.every((r) => r.status === 200 && r.body.data.posted === true) || !isDeepStrictEqual(n, [1, 1])) twin.push(`#${i} ${both.map((r) => sum(r).slice(0, 90)).join(" | ")} ${n}`);
    }
    chk("7.58", "สั่งลงรายการเดียวกันพร้อมกันสองคน 6 รอบ (ขายและเติม) → ทั้งคู่ได้ว่าลงแล้ว มีใบสำคัญใบเดียว", twin.length === 0, "1", twin);

    // ตาข่ายเดิมของการขาย (HF-GC · qc-hf-tx HT2.7 รันได้เฉพาะ QC4) ต้องยังทำงาน
    await cool();
    const KN = `${TAG}-net`;
    const netSale = await sell(staffA, {}, KN);
    const netId = netSale.body.data.giftCardId as string;
    const netDoc = (await cardOf(netId)).accountingDocId as string;
    const unlink = () => P.giftCard.update({ where: { id: netId }, data: { accountingDocId: null } });
    const nets: unknown[] = [];
    await unlink(); await replay(KN); nets.push((await cardOf(netId)).accountingDocId === netDoc);
    await unlink(); await Promise.all([consume(netId), consume(netId)]); nets.push((await cardOf(netId)).accountingDocId === netDoc, await jv("GiftCard", netId));
    await P.accountSystemLink.updateMany({ where: link, data: { enabled: false } });
    const lateSale = (await sell(staffA)).body.data.giftCardId as string;
    await P.accountSystemLink.updateMany({ where: link, data: { enabled: true } });
    nets.push(await jv("GiftCard", lateSale));
    await Promise.all([consume(lateSale), consume(lateSale)]);
    nets.push(await jv("GiftCard", lateSale), !!(await cardOf(lateSale)).accountingDocId);
    await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
    chk("7.60", "ตาข่ายเดิม: พังก่อนผูกใบ → ขายซ้ำรหัสเดิม/ตัวรับเหตุการณ์พร้อมกันผูกใบเดิม ไม่ลงซ้ำ · ขายตอนจุดขายยังไม่เชื่อมสมุด เชื่อมแล้วเล่นเหตุการณ์ → ลงหนึ่งใบ", isDeepStrictEqual(nets, [true, true, 1, 0, 1, true]), "true true 1 0 1 true", nets);

    // จุดตัดจริงยังไม่ถึง (ช่วงระหว่างขึ้นระบบกับจุดตัด)
    await cool();
    const sinceWas = process.env.GIFTCARD_POST_AUTO_SINCE;
    process.env.GIFTCARD_POST_AUTO_SINCE = "2027-01-04 17:00:00";
    try {
      const [n1, KF] = [await sell(staffA), `${TAG}-gap`];
      const n1Rel = await topUp(n1.body.data.cardNumber);
      const n1Tx = await txnOf(n1.body.data.giftCardId, "RELOAD");
      const gapSale = await failSale(KF);
      await allPaths(gapSale.id, KF);
      const gp = itemOf(await pend(), gapSale.tx);
      const g0 = await jv("GiftCard", gapSale.id);
      const gPost = await act(owner, gapSale.tx, "post");
      chk("7.59", "ขึ้นระบบแล้วแต่ยังไม่ถึงจุดตัด: ขาย/เติมปกติลงบัญชีทันที · ที่ลงไม่สำเร็จรอคนตัดสิน ไม่ลงเอง ไม่หาย · สั่งลงได้", n1Rel.status === 200 && !!(await cardOf(n1.body.data.giftCardId)).accountingDocId && (await jv("GiftCardTxn", n1Tx.id)) === 1 && gp?.reason === "needs_decision" && g0 === 0 && gPost.body?.data?.posted === true && (await jv("GiftCard", gapSale.id)) === 1 && (await total()) === 0, "ลงทันที/needs_decision", [sum(n1).slice(0, 60), sum(n1Rel), gp, g0, sum(gPost), await total()]);
    } finally { process.env.GIFTCARD_POST_AUTO_SINCE = sinceWas; }

    // ── รอบแก้ที่สี่: บัตรแลกบริการ — ใบสำคัญกับใบกำกับอย่างย่อเป็นสองขั้น ขั้นหลังล้มแล้วต้องออกให้ทีหลังได้ ──
    await cool();
    const useVat = (on: boolean) => P.accountSettings.updateMany({ where: { tenantId: S.t }, data: { vatRegistered: on } });
    await useVat(true);
    await setG({ vatTiming: "SPECIFIED_SERVICE" });
    try {
      const abbs = (saleId: string) => P.accountDocument.findMany({ where: { tenantId: S.t, refType: "PosSale", refId: saleId }, select: { systemId: true, docType: true, vatAmount: true, grandTotal: true } }) as Promise<Any[]>;
      const ssState = async (id: string) => { const c = await cardOf(id); return { bound: !!c.accountingDocId, jvs: [await jv("PosSale", c.saleId), await jv("GiftCard", id)], docs: await abbs(c.saleId), vat: c.saleVatSatang as number, timing: c.vatTiming as string, notes: await helperRows(id) }; };
      const oneAbb = (s: Any, book: string) => s.docs.length === 1 && s.docs[0].docType === "TAX_INVOICE_ABB" && s.docs[0].systemId === book && Number(s.docs[0].vatAmount) === s.vat && Number(s.docs[0].grandTotal) === 50_000;
      const whole = (s: Any, book: string) => s.bound && isDeepStrictEqual(s.jvs, [1, 0]) && oneAbb(s, book) && s.notes === 0 && s.timing === "SPECIFIED_SERVICE";
      /** ขายบัตรแลกบริการโดยขั้นออกใบกำกับล้ม (ใบสำคัญลงแล้ว) */
      const noInvoice = async (idem?: string) => {
        const r = await faulty("AccountDocument", "true", async () => { const x = await sell(staffA, {}, idem); await soldDone(x.body?.data?.giftCardId); return x; }, "P0001");
        const id = r.body?.data?.giftCardId as string;
        return { r, id, tx: (await txnOf(id, "SELL")).id as string };
      };
      /** พังก่อนผูกใบกับบัตร */
      const unbind = (id: string) => P.giftCard.update({ where: { id }, data: { accountingDocId: null } });

      const okSale = await sell(staffA);
      const okS = await ssState(okSale.body.data.giftCardId);
      const inv = await noInvoice();
      const i0 = await ssState(inv.id);
      const iRow = itemOf(await pend(), inv.tx);
      await sweep(); await sweep(40);
      const i1 = await ssState(inv.id);
      chk("7.61", "บัตรแลกบริการ: ใบสำคัญลงแล้วแต่ออกใบกำกับอย่างย่อล้ม → ขายสำเร็จ ยังขึ้นรายการค้าง · งานรายวันออกใบกำกับให้หนึ่งใบ (VAT = ตอนขาย) ใบสำคัญยังใบเดียว แถวค้างหาย", whole(okS, accSys) && okS.vat === 3_271 && inv.r.status === 200 && /^\d{6}$/.test(inv.r.body.data.pin ?? "") && isDeepStrictEqual(i0.jvs, [1, 0]) && i0.docs.length === 0 && !i0.bound && !!iRow && whole(i1, accSys), "ค้าง → ครบ", [okS, i0, iRow, i1]);

      const KI = `${TAG}-inv`;
      const outs: unknown[] = [];
      for (const [name, run] of [["ตัวรับเหตุการณ์", (id: string) => consume(id)], ["ขายซ้ำรหัสเดิม", () => replay(KI)], ["พร้อมกันสามทาง", (id: string) => Promise.all([consume(id), consume(id), sweep()])]] as [string, (id: string) => Promise<unknown>][]) {
        const x = await noInvoice(name === "ขายซ้ำรหัสเดิม" ? KI : undefined);
        await unbind(x.id);
        await run(x.id);
        const s = await ssState(x.id);
        if (!whole(s, accSys)) outs.push([name, s]);
      }
      chk("7.62", "มีใบสำคัญของบิลแล้วแต่ยังไม่มีใบกำกับและยังไม่ผูกกับบัตร → ทุกทางออกใบกำกับให้ก่อนผูก ใบเดียว ไม่ลงซ้ำ", outs.length === 0, "ครบ", outs);

      // ลงแบบมูลค่าเงินไปแล้ว (บัตรถูกใช้ก่อนการขายลงสมุด) แต่ธุรกรรมที่ลดชนิดบัตรถอยกลับ
      const mvs = await failSale();
      const useOf = (c: { num: string; pin: string }, ref: string, satang = 10_000) => api(S.key, "POST", `/giftcards/${c.num}/use`, { pin: c.pin, satang, saleId: `ext-${ref}-${rand}` });
      /** ใช้บัตรระหว่างที่การขายยังลงสมุดไม่ได้ (ใช้บัตร = ระบบลองลงการขายให้ครบก่อนเสมอ) */
      const noBook = <T,>(fn: () => Promise<T>) => faulty("AccountJournalEntry", "true", fn, "P0001");
      /** ใช้ไปแล้วโดยไม่มีอะไรลงสมุด (รุ่นก่อน · หรือใช้ตอนร้านปิดลงบัญชี) — รอบแก้ที่หก: ร้านที่เปิดลงบัญชีทำแบบนี้ไม่ได้แล้ว */
      const offUse = async (c: { num: string; pin: string }, ref: string) => {
        const w = { tenantId: S.t, systemId: S.sys.MEMBER };
        await P.giftCardSettings.updateMany({ where: w, data: { accountingLink: false } });
        try { return await noBook(() => useOf(c, ref)); } finally { await P.giftCardSettings.updateMany({ where: w, data: { accountingLink: true } }); }
      };
      const mvUse = await offUse(mvs, "ss");
      const Acc = (await import("@/lib/modules/account" as string)) as Any;
      await Acc.postGiftCardSale({ tenantId: S.t, sourceSystemId: S.sys.POS, refType: "GiftCard", refId: mvs.id, occurredAt: new Date(), satang: 50_000, payMethods: [{ channel: "CASH", amountSatang: 50_000 }] });
      const v0 = await ssState(mvs.id);
      await sweep(); await sweep(40);
      const v1 = await ssState(mvs.id);
      const v1Bill = (await P.posSale.findUnique({ where: { id: (await cardOf(mvs.id)).saleId } })).vatSatang;
      chk("7.63", "มีใบสำคัญแบบมูลค่าเงินแล้วแต่บัตรยังเป็นชนิดแลกบริการ → ลดชนิดบัตรและภาษีของบิลขายก่อนผูก (ไม่หัก VAT ตอนใช้โดยไม่มีภาษีขายในสมุด)", mvUse.status === 200 && v0.vat === 3_271 && !v0.bound && v1.bound && v1.vat === 0 && v1.timing === "MONEY_VALUE" && v1Bill === 0 && isDeepStrictEqual(v1.jvs, [0, 1]) && v1.docs.length === 0 && v1.notes === 0, "MONEY_VALUE 0", [sum(mvUse), v0, v1, v1Bill]);

      // จุดขายถูกผูกเข้าสมุดอื่นก่อนออกใบกำกับ
      const far2 = await noInvoice();
      await unbind(far2.id);
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: false } });
      await P.accountSystemLink.create({ data: { ...link, systemId: acc2 } });
      const f0 = await act(owner, far2.tx, "post");
      const f0s = await ssState(far2.id);
      await P.accountSystemLink.deleteMany({ where: { ...link, systemId: acc2 } });
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: true } });
      const f1 = await act(owner, far2.tx, "post");
      const f1s = await ssState(far2.id);
      await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
      chk("7.64", "ใบสำคัญอยู่เล่มเดิม แต่จุดขายผูกเล่มอื่นก่อนออกใบกำกับ → ไม่ผูกเงียบ ไม่ออกใบกำกับผิดเล่ม ยังค้างให้เห็น · ผูกเล่มเดิมกลับแล้วสั่งลง = ครบ", f0.body?.data?.posted === false && f0.body.data.reason === "book_unlinked" && !f0s.bound && f0s.docs.length === 0 && isDeepStrictEqual(f0s.jvs, [1, 0]) && f1.body?.data?.posted === true && whole(f1s, accSys), "ค้าง → ครบ", [sum(f0), f0s, sum(f1), f1s]);

      // ── รอบแก้ที่ห้า ก: ใช้บัตรระหว่างที่การขายลงไม่ครบ ──
      const noDoc = <T,>(fn: () => Promise<T>) => faulty("AccountDocument", "true", fn, "P0001");
      const uses = (id: string) => P.giftCardTxn.findMany({ where: { giftCardId: id, type: "USE" }, select: { satang: true, vatSatang: true }, orderBy: { createdAt: "asc" } }) as Promise<Any[]>;
      const halfSold = async () => { const x = await noInvoice(); return { id: x.id, tx: x.tx, num: x.r.body.data.cardNumber as string, pin: x.r.body.data.pin as string }; };
      const h1 = await halfSold();
      const no1 = await noDoc(() => useOf(h1, "h1"));
      const h1mid = [await uses(h1.id), (await cardOf(h1.id)).balanceSatang, (await ssState(h1.id)).bound];
      const ok1 = await useOf(h1, "h1b");
      const h1s = await ssState(h1.id);
      chk("7.66", "บัตรแลกบริการที่ใบสำคัญลงแล้วแต่ใบกำกับยังไม่ออก → ใช้บัตรถูกปฏิเสธ (409 ลองใหม่ได้ ไม่ตัดยอด) · ออกใบกำกับได้แล้ว ใช้ได้เลยโดยลงการขายให้ครบก่อน และหักส่วนภาษีที่ออกไปแล้ว (ไม่มี VAT ซ้ำ)", denied(no1, 409, "state_conflict") && /กำลังลงบัญชีของบัตรใบนี้ ลองใหม่อีกครั้ง/.test(no1.body.error.message_th) && isDeepStrictEqual(h1mid, [[], 50_000, false]) && ok1.status === 200 && whole(h1s, accSys) && isDeepStrictEqual(await uses(h1.id), [{ satang: 10_000, vatSatang: 654 }]), "409 → 654", [sum(no1), h1mid, sum(ok1), h1s, await uses(h1.id)]);

      chk("7.73", "รายการค้างบอกว่าติดที่ใบกำกับ และบัตรยังใช้ไม่ได้ (ไม่ใช่แค่ \"ระบบไม่ว่าง\")", iRow?.reason === "temporary" && /ใบกำกับภาษีอย่างย่อไม่สำเร็จ/.test(iRow.message ?? ""), "ใบกำกับ", iRow);

      // การขายลงครบพอดีระหว่างที่การใช้รอล็อกแถวบัตร
      const late = await sell(staffA);
      const lateId = late.body.data.giftCardId as string;
      await soldDone(lateId);
      const lateDoc = (await cardOf(lateId)).accountingDocId;
      await unbind(lateId);
      let lateUse!: Promise<Res>;
      await P.$transaction(async (tx: Any) => {
        await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${lateId} FOR UPDATE`;
        lateUse = G.use(gctx, { number: late.body.data.cardNumber, pin: late.body.data.pin, satang: 10_000, saleId: `ext-late-${rand}`, idempotencyKey: `late-${rand}` }).then((r: Any) => r.txnId, (e: Error) => e.message);
        await new Promise((r) => setTimeout(r, 1_500));
        await tx.giftCard.update({ where: { id: lateId }, data: { accountingDocId: lateDoc } });
      }, { timeout: 20_000 });
      const lateTxn = (await lateUse) as unknown as string;
      chk("7.74", "การขายลงครบพอดีระหว่างที่การใช้รอคิว → การใช้ลงบัญชีและหักส่วนภาษีถูก (ไม่ใช้ค่าที่อ่านก่อนรอ)", isDeepStrictEqual(await uses(lateId), [{ satang: 10_000, vatSatang: 654 }]) && (await jv("GiftCardTxn", lateTxn)) === 1, "654/1", [lateTxn, await uses(lateId), await jv("GiftCardTxn", lateTxn)]);

      const posSvc = (await import("@/lib/modules/pos/service" as string)) as Any;
      const till = async (c: { num: string; pin: string }, idem: string) => {
        try {
          const r = await posSvc.createSale({ tenantId: S.t, unitId: UA, systemId: S.sys.POS, memberSystemId: S.sys.MEMBER, idempotencyKey: `${TAG}-${idem}`, lines: [{ name: `บริการ ${idem}`, qty: 1, unitPriceSatang: 10_000 }], payMethods: [{ type: "GIFT_CARD", amountSatang: 10_000, giftCard: { number: c.num, pin: c.pin } }] });
          return { vat: (await P.posSale.findUnique({ where: { id: r.saleId }, select: { vatSatang: true } })).vatSatang as number, err: null };
        } catch (e) { return { vat: null, err: `${(e as Any).code} ${(e as Error).message}`.slice(0, 200) }; }
      };
      const h2 = await halfSold();
      const no2 = await noDoc(() => till(h2, "till-half"));
      const h2mid = [await uses(h2.id), (await cardOf(h2.id)).balanceSatang, await P.posSale.count({ where: { tenantId: S.t, idempotencyKey: `${TAG}-till-half` } })];
      const ok2 = await till(h2, "till-half");
      chk("7.67", "จ่ายบิลที่หน้าขายด้วยบัตรที่การขายลงไม่ครบ → ไม่มีบิล ไม่ตัดยอด บอกให้ลองใหม่ · ลงครบแล้วคิดเงินได้ VAT ของบิล 0 (ภาษีออกตอนขายบัตรแล้ว)", no2.vat === null && /กำลังลงบัญชีของบัตรใบนี้/.test(no2.err ?? "") && isDeepStrictEqual(h2mid, [[], 50_000, 0]) && ok2.err === null && ok2.vat === 0 && whole(await ssState(h2.id), accSys) && isDeepStrictEqual(await uses(h2.id), [{ satang: 10_000, vatSatang: 654 }]), "ปฏิเสธ → 0", [no2, h2mid, ok2, await ssState(h2.id), await uses(h2.id)]);

      const W = (await import("@/lib/modules/member/wallet" as string)) as Any;
      const h3 = await halfSold();
      const ap = await W.applyOnSaleStandalone({ tenantId: S.t, systemId: S.sys.MEMBER, actorUserId: uOwner }, { saleId: `ext-wallet-${rand}`, customerId: memA, unitId: UA, cart: { unitId: UA, lines: [{ name: "นวด", qty: 1, unitPriceSatang: 60_000 }] }, choices: { giftCard: { number: h3.num, pin: h3.pin, satang: 10_000 } }, giftCardAsTender: true }).then((r: Any) => r.giftCardSatang, (e: Error) => e.message);
      chk("7.68", "ทาง wallet.apply: ลงการขายให้ครบก่อนตัดบัตรเหมือนกัน (ในธุรกรรมของผู้เรียก ไม่ค้างรอตัวเอง)", ap === 10_000 && whole(await ssState(h3.id), accSys) && isDeepStrictEqual(await uses(h3.id), [{ satang: 10_000, vatSatang: 654 }]), "10000", [ap, await ssState(h3.id), await uses(h3.id)]);

      // กรณีที่ต้องใช้ได้ตามเดิม
      // 🔴 ช่องที่รู้อยู่ รอผู้ทำบัญชี: "ร้านปิดลงบัญชี" และ "สมุดไม่จด VAT" — การใช้ไม่ลงสมุด แล้วถ้าการขายถูกลงทีหลังจะลงแบบมูลค่าเงิน ⇒ ภาษีของการใช้ครั้งนั้นหาย
      //   ข้อนี้ล็อกพฤติกรรมวันนี้ไว้ ไม่ได้รับรองว่าถูกทางภาษี (M5B-COMMANDS ข้อ 10)
      const same: unknown[] = [];
      const c1 = await failSale(); // ร้านปิดลงบัญชีบัตร: ยังไม่มีใบสำคัญเลย และลงไม่ได้ตอนใช้
      const u1 = await offUse(c1, "c1");
      if (u1.status !== 200 || !isDeepStrictEqual(await uses(c1.id), [{ satang: 10_000, vatSatang: 0 }]) || (await ssState(c1.id)).bound) same.push(["ร้านปิดลงบัญชี", sum(u1)]);
      const c2 = await failSale(); // สมุดเลิกจด VAT
      await dropNotes(c2.id);
      await useVat(false);
      const u2 = await useOf(c2, "c2");
      await useVat(true);
      if (u2.status !== 200 || (await ssState(c2.id)).bound) same.push(["สมุดไม่จด VAT", sum(u2), await ssState(c2.id)]);
      const c3 = await halfSold(); // จุดขายตัดการเชื่อมสมุด = ร้านไม่ลงบัญชีแล้ว
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: false } });
      const u3 = await useOf(c3, "c3");
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: true } });
      await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
      if (u3.status !== 200) same.push(["ตัดการเชื่อม", sum(u3)]);
      await setG({ vatTiming: "MONEY_VALUE" });
      const c4 = await failSale(); // บัตรมูลค่าเงินที่ยังค้างลง: ใช้ได้ และการใช้ไม่ไปลงการขาย
      const n4 = itemOf(await pend(), c4.tx)?.attempts;
      const u4 = await useOf(c4, "c4");
      if (u4.status !== 200 || (await cardOf(c4.id)).accountingDocId || itemOf(await pend(), c4.tx)?.attempts !== n4) same.push(["บัตรมูลค่าเงิน", sum(u4), n4]);
      await act(owner, c4.tx, "dismiss");
      const u5 = await useOf(c4, "c5");
      if (u5.status !== 200) same.push(["ทำเครื่องหมายไม่ต้องลง", sum(u5)]);
      await setG({ vatTiming: "SPECIFIED_SERVICE" });
      chk("7.69", "ใช้ได้ตามเดิม: ร้านปิดลงบัญชีบัตร · สมุดไม่จด VAT · จุดขายตัดการเชื่อมสมุด · บัตรมูลค่าเงินที่ยังค้าง (การใช้ไม่แตะรายการค้าง) · ทำเครื่องหมายไม่ต้องลง", same.length === 0, "200", same);

      // ── รอบแก้ที่หก: ใช้บัตรขณะการขายยังไม่มีใบสำคัญเลย = ลงการขายให้ครบก่อน หรือ 409 โดยไม่มีอะไรถูกบันทึก ──
      await cool();
      const applyOf = (c: { num: string; pin: string }, ref: string) => api(S.key, "POST", `/members/${memA}/wallet/apply`, { saleId: `ext-w-${ref}-${rand}`, unitId: UA, cart: { unitId: UA, lines: [{ name: "นวด", qty: 1, unitPriceSatang: 60_000 }] }, choices: { giftCard: { number: c.num, pin: c.pin, satang: 10_000 } } });
      const WAYS = [["giftcards.use", useOf], ["wallet.apply", applyOf]] as const;
      const trace = async (id: string) => [await uses(id), (await cardOf(id)).balanceSatang, await P.outboxEvent.count({ where: { tenantId: S.t, type: "giftcard.used", payload: { path: ["giftCardId"], equals: id } } })];
      /** ยอดของบัตรใบนี้ในสมุด (+ = เครดิตสุทธิ): การขาย + ทุกการใช้ */
      const books = async (id: string) => {
        const c = await cardOf(id);
        const refs = [id, c.saleId, ...((await P.giftCardTxn.findMany({ where: { giftCardId: id }, select: { id: true } })) as Any[]).map((t) => t.id)];
        const es = (await P.accountJournalEntry.findMany({ where: { tenantId: S.t, refId: { in: refs } }, include: { lines: { include: { account: { select: { code: true } } } } } })) as Any[];
        const by: Record<string, number> = {};
        for (const e of es) for (const l of e.lines) by[l.account.code] = (by[l.account.code] ?? 0) + Number(l.credit) - Number(l.debit);
        return { prepaid: by["2110"] ?? 0, vat: by["2200"] ?? 0 };
      };
      /** ภาษีขายหนึ่งครั้งพอดี (= ตอนขาย) · 2110 + ภาษีที่ออกแล้วแต่ยังไม่ได้ใช้ = ยอดคงเหลือ (หนี้สินของบัตรชนิดนี้ลงสุทธิภาษี) */
      const square = async (id: string) => {
        const [c, b, u] = [await cardOf(id), await books(id), await uses(id)];
        const left = 3_271 - u.reduce((n: number, x: Any) => n + x.vatSatang, 0);
        return { ok: b.vat === 3_271 && b.prepaid + left === c.balanceSatang && whole(await ssState(id), accSys), left, bal: c.balanceSatang, ...b };
      };
      const NOT_CUT = /ยังไม่ได้ตัดยอดบัตร/;
      const said = new Set<string>(); // ข้อความ 409 จริงทุกแบบที่ชุดนี้ได้รับ (7.88)
      /** ทั้งสองทางปฏิเสธ 409 ข้อความตรง `say` และไม่มีอะไรถูกบันทึก · คืนข้อที่ผิด */
      const refuses = async (c: { id: string; num: string; pin: string }, ref: string, say: RegExp, wrap: (fn: () => Promise<Res>) => Promise<Res> = (fn) => fn()) => {
        const bad: unknown[] = [];
        for (const [name, go] of WAYS) {
          const r = await wrap(() => go(c, `${ref}-no`));
          const t = await trace(c.id);
          said.add(String(r.body?.error?.message_th ?? ""));
          if (!denied(r, 409, "state_conflict") || !say.test(r.body.error.message_th) || !NOT_CUT.test(r.body.error.message_th) || !isDeepStrictEqual(t, [[], 50_000, 0])) bad.push([ref, name, sum(r), t]);
        }
        return bad;
      };
      /** ทั้งสองทางใช้ได้ และสมุดตรง */
      const works = async (c: { id: string; num: string; pin: string }, ref: string) => {
        const rs = [await useOf(c, `${ref}-ok`), await applyOf(c, ref)];
        const q = await square(c.id);
        return rs.every((r) => r.status === 200) && q.ok && q.bal === 30_000 ? [] : [[ref, ...rs.map(sum), q, await ssState(c.id)]];
      };

      const n1 = await failSale();
      const n1no = await refuses(n1, "n1", /การขายบัตร.*ลงบัญชี/, noBook);
      await sweep(); await sweep(40);
      const n1ok = await works(n1, "n1");
      chk("7.75", "การขายยังไม่มีใบสำคัญและลงไม่ได้ → ใช้ทั้งสองทาง 409 ไม่ตัดยอด ไม่มีแถว ไม่มี outbox · งานรายวันลงให้แล้วใช้ได้ · ภาษีขายในสมุดครั้งเดียวพอดี และ 2110 ตรงกับยอดคงเหลือ", n1no.length === 0 && n1ok.length === 0, "409 → 200", [n1no, n1ok]);

      const n2 = await failSale();
      const n2ok = await works(n2, "n2");
      const n2b = await failSale();
      const n2w = await applyOf(n2b, "n2b");
      const n2q = await square(n2b.id);
      chk("7.76", "การขายยังไม่มีใบสำคัญแต่ลงได้แล้ว → ใช้ได้เลยทั้งสองทาง โดยลงการขายครบก่อน (ใบสำคัญ + ใบกำกับ)", n2ok.length === 0 && n2w.status === 200 && n2q.ok && n2q.bal === 40_000, "200", [n2ok, sum(n2w), n2q]);

      // รอคนตัดสิน: ไม่มีหลักฐาน · ก่อนจุดตัด · จุดขายถูกเชื่อมใหม่หลังขายและไม่มีแถวช่วยจำ
      const waits: unknown[] = [];
      const order = /ให้ผู้ดูแลบัตร.*สั่งลง/;
      const d1 = await failSale();
      await dropNotes(d1.id);
      waits.push(...(await refuses(d1, "d1", order)));
      waits.push((await act(owner, d1.tx, "post")).body?.data?.posted === true ? null : "d1 post", ...(await works(d1, "d1")));
      process.env.GIFTCARD_POST_AUTO_SINCE = "2027-01-04 17:00:00";
      try {
        const d2 = await failSale();
        waits.push(...(await refuses(d2, "d2", order)));
        waits.push((await act(owner, d2.tx, "post")).body?.data?.posted === true ? null : "d2 post", ...(await works(d2, "d2")));
      } finally { process.env.GIFTCARD_POST_AUTO_SINCE = sinceWas; }
      await cool();
      const d3 = await failSale();
      await dropNotes(d3.id);
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: true } }); // `updatedAt` = หลังขาย
      const d3row = itemOf(await pend(), d3.tx);
      if (d3row?.reason !== "needs_decision") waits.push(["d3 ไม่ขึ้นรายการค้าง", d3row]);
      waits.push(...(await refuses(d3, "d3", order)));
      waits.push((await act(owner, d3.tx, "post")).body?.data?.posted === true ? null : "d3 post", ...(await works(d3, "d3")));
      await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
      chk("7.77", "การขายรอคนตัดสิน (ไม่มีหลักฐาน · ก่อนจุดตัด · จุดขายเชื่อมใหม่หลังขาย) → 409 บอกให้สั่งลงก่อน · ทำตามแล้วใช้ได้ สมุดตรง", waits.filter(Boolean).length === 0, "409 → 200", waits.filter(Boolean));

      // ทำเครื่องหมายไม่ต้องลงไว้ (คำสั่งปฏิเสธบัตรชนิดนี้แล้ว — แถวที่มีอยู่ก่อน)
      const e1 = await failSale();
      const e1n = await P.giftCardTxn.findFirst({ where: { giftCardId: e1.id, refType: "POST_PENDING" } });
      await P.giftCardTxn.update({ where: { id: e1n.id }, data: { refId: JSON.stringify({ ...JSON.parse(e1n.refId), hold: "DISMISSED", why: "ลงเอง JV-9" }) } });
      const marks: unknown[] = [...(await refuses(e1, "e1", /ไม่ต้องลง.*ย้อนเครื่องหมาย.*สั่งลง/))];
      await act(owner, e1.tx, "restore");
      marks.push(...(await works(e1, "e1")));
      // การขายที่ระบบไม่มีวันลง (ขายตอนร้านปิดลงบัญชี — รุ่นก่อนยอมให้ขายบัตรชนิดนี้ได้): ใช้ได้ที่หน้าขายซึ่งลงภาษีกับบิลเอง
      const e2 = await failSale();
      await dropNotes(e2.id);
      await P.$executeRaw`UPDATE "OutboxEvent" SET payload = jsonb_set(payload::jsonb, '{accountingLink}', 'false') WHERE "tenantId" = ${S.t} AND "idempotencyKey" = ${`giftcard.sold#${e2.id}`}`;
      marks.push(...(await refuses(e2, "e2", /หน้าขาย/)));
      const e2till = await till(e2, "till-e2");
      if (e2till.vat !== 654) marks.push(["e2 หน้าขาย", e2till]);
      chk("7.78", "ทำเครื่องหมายไม่ต้องลง → 409 บอกให้ย้อนแล้วสั่งลง ทำตามแล้วใช้ได้ · การขายที่ไม่มีวันลงสมุด → 409 บอกให้คิดเงินที่หน้าขาย ซึ่งทำได้จริงและบิลมี VAT", marks.length === 0, "409", marks);

      // การขายลงแล้ว แต่ใบสำคัญของการใช้เองลงไม่ได้
      const u6 = await sell(staffA);
      const g6 = { id: u6.body.data.giftCardId as string, num: u6.body.data.cardNumber as string, pin: u6.body.data.pin as string };
      await soldDone(g6.id);
      const g6no = await refuses(g6, "g6", /ลงบัญชีการใช้บัตร/, noBook);
      const g6ok = await works(g6, "g6");
      chk("7.79", "การขายอยู่ในสมุดแล้ว แต่ใบสำคัญของการใช้ลงไม่ได้ → 409 ทั้งสองทาง ไม่ตัดยอด (ไม่มี \"ใช้สำเร็จแต่ไม่มีอะไรลงสมุด\") · ลงได้แล้วใช้ได้", g6no.length === 0 && g6ok.length === 0, "409 → 200", [g6no, g6ok]);

      // งวดปิด: ข้อความบอกเหตุจริง
      await cool();
      const p7 = await failSale();
      await period("CLOSED");
      const p7no = await refuses(p7, "p7", /งวดบัญชี.*เปิดงวด/);
      await period("OPEN");
      const p7ok = await works(p7, "p7");
      chk("7.80", "งวดบัญชีของวันขายปิด → 409 บอกว่าต้องเปิดงวด · เปิดแล้วใช้ได้เลย สมุดตรง", p7no.length === 0 && p7ok.length === 0, "409 → 200", [p7no, p7ok]);

      // ── รอบแก้ที่หก ข: 409 "การขายยังไม่อยู่ในสมุด" ย้อนทั้งก้อน ⇒ แก้เหตุแล้วส่งรหัสกันซ้ำเดิมต้องทำงานจริง ครั้งเดียว ──
      await cool();
      const K1 = `${TAG}-same-use`;
      const k1 = await failSale();
      await dropNotes(k1.id);
      const k1go = () => api(S.key, "POST", `/giftcards/${k1.num}/use`, { pin: k1.pin, satang: 10_000, saleId: `ext-k1-${rand}` }, K1);
      const k1a = await k1go();
      const k1t = await trace(k1.id);
      const k1p = await act(owner, k1.tx, "post");
      const k1b = await k1go();
      const k1c = await k1go();
      const k1q = await square(k1.id);
      chk("7.81", "giftcards.use: รหัสเดิมหลัง 409 การขายยังไม่อยู่ในสมุด → สั่งลงการขายแล้วส่งรหัสเดิมได้ 200 ตัดยอดครั้งเดียว · ส่งอีกครั้งได้ผลเดิม", denied(k1a, 409, "state_conflict") && NOT_CUT.test(k1a.body.error.message_th) && isDeepStrictEqual(k1t, [[], 50_000, 0]) && k1p.body?.data?.posted === true && k1b.status === 200 && k1c.status === 200 && isDeepStrictEqual(k1c.body.data, k1b.body.data) && isDeepStrictEqual(await uses(k1.id), [{ satang: 10_000, vatSatang: 654 }]) && k1q.ok && k1q.bal === 40_000, "409 → 200 → ผลเดิม", [sum(k1b), sum(k1c), k1q, k1t, sum(k1p), sum(k1a)]);

      const K2 = `${TAG}-same-apply`;
      await credit(S.key, memA, 300);
      must(await api(S.key, "POST", "/vouchers", { customerIds: [memA], origin: "API", adhoc: { kind: "FIXED", value: 6_100, validDays: 30 } }), "voucher K2");
      const vK2 = (await P.voucher.findFirst({ where: { tenantId: S.t, customerId: memA }, orderBy: { createdAt: "desc" } })).id as string;
      const k2 = await failSale();
      await dropNotes(k2.id);
      const k2go = () => api(S.key, "POST", `/members/${memA}/wallet/apply`, { saleId: `ext-k2-${rand}`, unitId: UA, cart: { unitId: UA, lines: [{ name: "นวด", qty: 1, unitPriceSatang: 60_000 }] }, choices: { voucherIds: [vK2], points: 100, giftCard: { number: k2.num, pin: k2.pin, satang: 10_000 } } }, K2);
      const rights = async () => [(await P.voucher.findUnique({ where: { id: vK2 } })).status, await balance(memA), await balanceRow(memA)];
      const r0 = await rights();
      const k2a = await k2go();
      const [k2t, k2r] = [await trace(k2.id), await rights()];
      const k2p = await act(owner, k2.tx, "post");
      const k2b = await k2go();
      const k2r2 = await rights();
      const k2c = await k2go();
      const k2q = await square(k2.id);
      const spent = ["USED", (r0[1] as number) - 100, (r0[2] as number) - 100];
      chk("7.82", "wallet.apply: รหัสเดิมหลัง 409 → voucher แต้ม และบัตรไม่ถูกตัดตอน 409 · สั่งลงการขายแล้วส่งรหัสเดิมได้ 200 ตัดทุกอย่างครั้งเดียว · ส่งอีกครั้งได้ผลเดิม", denied(k2a, 409, "state_conflict") && NOT_CUT.test(k2a.body.error.message_th) && isDeepStrictEqual(k2t, [[], 50_000, 0]) && r0[0] === "ACTIVE" && isDeepStrictEqual(k2r, r0) && k2p.body?.data?.posted === true && k2b.status === 200 && isDeepStrictEqual(k2b.body.data.voucherUseIds, [vK2]) && k2b.body.data.pointsBurned === 100 && k2b.body.data.giftCardSatang === 10_000 && isDeepStrictEqual(k2r2, spent) && k2c.status === 200 && isDeepStrictEqual(k2c.body.data, k2b.body.data) && isDeepStrictEqual(await rights(), spent) && isDeepStrictEqual(await uses(k2.id), [{ satang: 10_000, vatSatang: 654 }]) && k2q.ok && k2q.bal === 40_000, "409 → 200 → ผลเดิม", [sum(k2b), k2r2, sum(k2c), await rights(), k2q, k2t, r0, k2r, sum(k2p), sum(k2a)]);

      // 409 อื่นของบัตร (ใส่ PIN ผิดครบ — ตัวนับเขียนนอกธุรกรรมแล้ว): รหัสเดิมได้คำตอบเดิม ไม่เทียบ PIN ใหม่
      const K3 = `${TAG}-same-pin`;
      const k3 = (await sell(staffA)).body.data as { giftCardId: string; cardNumber: string; pin: string };
      const badPin = k3.pin === "000000" ? "111111" : "000000";
      const pinState = async () => { const c = await cardOf(k3.giftCardId); return [c.pinFailedCount, !!c.pinLockedUntil, c.balanceSatang]; };
      const k3go = () => api(S.key, "POST", `/giftcards/${k3.cardNumber}/use`, { pin: badPin, satang: 10_000, saleId: `ext-k3-${rand}` }, K3);
      await P.giftCard.update({ where: { id: k3.giftCardId }, data: { pinFailedCount: 4 } });
      const k3a = await k3go();
      const k3s = await pinState();
      await P.giftCard.update({ where: { id: k3.giftCardId }, data: { pinFailedCount: 0, pinLockedUntil: null } });
      const k3b = await k3go();
      chk("7.83", "409 จาก PIN ผิดครบไม่ปล่อยรหัสกันซ้ำ: ส่งรหัสเดิมได้คำตอบเดิม ตัวนับ PIN ไม่ขยับ", denied(k3a, 409) && /PIN ผิดครบ/.test(k3a.body.error.message_th) && isDeepStrictEqual(k3s, [5, true, 50_000]) && k3b.status === 409 && k3b.body.error.message_th === k3a.body.error.message_th && isDeepStrictEqual(await pinState(), [0, false, 50_000]), "คำตอบเดิม", [sum(k3a), k3s, sum(k3b), await pinState()]);

      // ใบสำคัญของการใช้ไม่ถูกลงเพราะจุดขายไม่ได้ผูกสมุดแล้ว: ใช้สำเร็จเหมือนเดิม แต่ต้องมีบันทึกให้ตามได้
      await cool();
      const cardIn = async () => { const d = (await sell(staffA)).body.data as Any; await soldDone(d.giftCardId); return { id: d.giftCardId as string, num: d.cardNumber as string, pin: d.pin as string }; };
      const gone: unknown[] = [];
      const ss4 = await cardIn();
      await setG({ vatTiming: "MONEY_VALUE" });
      const mv4 = await cardIn();
      await setG({ vatTiming: "SPECIFIED_SERVICE" });
      const warned = async (id: string) => {
        const t = await txnOf(id, "USE");
        return { txn: t?.id as string | undefined, jv: t ? await jv("GiftCardTxn", t.id) : -1, warns: t ? ((await P.opsEvent.findMany({ where: { tenantId: S.t, level: "WARN", source: "giftcard-use-post", detail: { contains: t.id } } })) as Any[]).length : -1 };
      };
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: false } });
      try {
        for (const [name, c] of [["บัตรแลกบริการ", ss4], ["บัตรมูลค่าเงิน", mv4]] as const) {
          const r = await useOf(c, name === "บัตรแลกบริการ" ? "gone-ss" : "gone-mv");
          const w = await warned(c.id);
          if (r.status !== 200 || r.body.data.balanceAfter !== 40_000 || w.jv !== 0 || w.warns !== 1) gone.push([name, sum(r), w]);
        }
      } finally {
        await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: true } });
        await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
      }
      const okUse = await cardIn();
      const okR = await useOf(okUse, "gone-ok");
      const okW = await warned(okUse.id);
      if (okR.status !== 200 || okW.jv !== 1 || okW.warns !== 0) gone.push(["ผูกสมุดปกติ", sum(okR), okW]);
      chk("7.84", "จุดขายไม่ได้ผูกสมุดตอนใช้บัตรที่การขายอยู่ในสมุดแล้ว → ใช้ได้เหมือนเดิม และบันทึก WARN หนึ่งแถวพร้อมรหัสรายการ (ลงได้ปกติ = ไม่มีบันทึก)", gone.length === 0, "200 + WARN", gone);

      // ── รอบแก้ที่เจ็ด: บันทึกเตือนต้องเกิดหลังธุรกรรมที่ตัดยอดสำเร็จแล้วเท่านั้น ──
      await cool();
      const l4: unknown[] = [];
      const warnsOf = (id: string, source: string) => P.opsEvent.count({ where: { tenantId: S.t, level: "WARN", source, detail: { contains: id } } }) as Promise<number>;
      const l4cards = [await cardIn(), await cardIn()];
      await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: false } });
      try {
        for (const [i, [name, go]] of WAYS.entries()) {
          const c = l4cards[i]!;
          const no = await failCommit("GiftCardTxn", `NEW.type::text = 'USE'`, () => go(c, `l4-no-${i}`));
          const w0 = await warnsOf(c.id, "giftcard-use-post");
          const t0 = await trace(c.id);
          const ok = await go(c, `l4-ok-${i}`);
          const w1 = await warnsOf(c.id, "giftcard-use-post");
          if (no.status === 200 || w0 !== 0 || !isDeepStrictEqual(t0, [[], 50_000, 0]) || ok.status !== 200 || w1 !== 1) l4.push([name, sum(no), w0, t0, sum(ok), w1]);
        }
      } finally {
        await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: true } });
        await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
      }
      chk("7.85", "ใช้บัตรที่จุดขายไม่ได้ผูกสมุด แล้วธุรกรรมล้มตอน commit → ไม่มี WARN ของรายการที่ไม่เกิดจริง (ทั้งสองทาง) · สำเร็จ = WARN หนึ่งแถว", l4.length === 0, "0 → 1", l4);
      const dn = await failSale();
      const dnUse = await offUse(dn, "l4-dn");
      const dnErr = await failCommit("AuditLog", `NEW.action = 'member.giftcard.vat_downgrade'`, () => consume(dn.id));
      const dn0 = [await warnsOf(dn.id, "giftcard-sale-post"), (await cardOf(dn.id)).vatTiming];
      await consume(dn.id);
      const dn1 = [await warnsOf(dn.id, "giftcard-sale-post"), (await cardOf(dn.id)).vatTiming];
      chk("7.86", "ลดชนิดบัตรแล้วธุรกรรมล้มตอน commit → ไม่มี WARN และชนิดบัตรคงเดิม · ทำใหม่สำเร็จ = WARN หนึ่งแถว", dnUse.status === 200 && isDeepStrictEqual(dn0, [0, "SPECIFIED_SERVICE"]) && isDeepStrictEqual(dn1, [1, "MONEY_VALUE"]), "0 → 1", [sum(dnUse), dnErr, dn0, dn1]);

      // ── รอบแก้ 7ข: "บัตรถูกใช้ไปแล้ว" เกิดก่อนการลองผูก ⇒ ต้องเตือนแม้ผูกไม่สำเร็จ แต่ไม่ออกซ้ำทุกรอบ ──
      const tw = await halfSold();
      // การใช้ที่เกิดก่อนการขายลงครบ (รุ่นก่อนรอบแก้ที่ห้ายอมให้ใช้ — รุ่นนี้ปฏิเสธ จึงใส่แถวตรง ๆ)
      await P.giftCard.update({ where: { id: tw.id }, data: { balanceSatang: 40_000 } });
      await P.giftCardTxn.create({ data: { tenantId: S.t, giftCardId: tw.id, type: "USE", satang: 10_000, vatSatang: 0, balanceAfter: 40_000, refType: "PosSale", refId: `ext-l7b-${rand}`, idempotencyKey: `giftcard-use-l7b-${rand}` } });
      const dup = () => P.opsEvent.count({ where: { tenantId: S.t, level: "WARN", source: "giftcard-sale-post", detail: { contains: tw.id }, message: { contains: "ภาษีขายอาจถูกคิดซ้ำ" } } }) as Promise<number>;
      const twErr = [await noDoc(() => consume(tw.id)), await dup(), await noDoc(() => consume(tw.id)), await dup(), !!(await cardOf(tw.id)).accountingDocId];
      await consume(tw.id);
      const twOk = [await dup(), await warnsOf(tw.id, "giftcard-sale-post"), (await ssState(tw.id)).bound];
      chk("7.89", "บัตรถูกใช้ระหว่างที่การขายลงไม่ครบ: ลองผูกแล้วใบกำกับยังออกไม่ได้ → มี WARN \"ภาษีขายอาจถูกคิดซ้ำ\" ตั้งแต่ครั้งแรก · ลองซ้ำ/ผูกสำเร็จไม่ออกซ้ำ", /ใบกำกับ/.test(String(twErr[0])) && isDeepStrictEqual([twErr[1], twErr[3], twErr[4]], [1, 1, false]) && isDeepStrictEqual(twOk, [1, 1, true]), "1 แถว", [twErr, twOk]);

      // ── รอบแก้ที่เจ็ด: ชนค่าไม่ซ้ำ = ลองใหม่ได้ ──
      const Notes = (await import("@/lib/modules/giftcard/posting-notes" as string)) as Any;
      const known = (codeName: string) => Object.assign(new Error(`Unique constraint failed (qc ${codeName})`), { name: "PrismaClientKnownRequestError", code: codeName });
      const kinds = [known("P2002"), known("P2034"), known("P2003"), new Error("งวดบัญชีเดือนนี้ปิดแล้ว"), new Error("ผังบัญชีไม่มีรหัส 2110"), new Error("boom")].map((e) => Notes.classify(e).reason);
      const g7 = await cardIn();
      const g7no = await refuses(g7, "g7", /ระบบไม่ว่าง ลองใหม่/, (fn) => faulty("AccountJournalEntry", "true", fn, "23505"));
      const g7ok = await works(g7, "g7");
      chk("7.87", "ชนค่าไม่ซ้ำตอนลงบัญชี = ชั่วคราว (\"ระบบไม่ว่าง ลองใหม่\") ไม่ใช่ \"บัญชีไม่รับ\" · เหตุอื่นจัดชั้นเดิม · ลองใหม่แล้วใช้ได้", isDeepStrictEqual(kinds, ["temporary", "temporary", "rejected", "period_closed", "rejected", "rejected"]) && g7no.length === 0 && g7ok.length === 0, "temporary", [kinds, g7no, g7ok]);

      // ── รอบแก้ที่เจ็ด: ความยาวข้อความ 409 ทุกแบบ (เกิน 300 = ผู้ใช้ได้ข้อความกว้าง ๆ แทน) ──
      const M = (await import("@/lib/modules/giftcard/unbooked" as string).catch(() => null)) as Any;
      const Svc = (await import("@/lib/modules/giftcard/service" as string)) as Any;
      const long = "บัญชีของร้านไม่รับรายการนี้เพราะตั้งค่าไม่ครบ ".repeat(10).slice(0, 200);
      const all: [string, string][] = [["กำลังลงบัญชี", Svc.SALE_POSTING_MSG]];
      if (M) {
        for (const hold of ["old_book", "decide", "dismissed", "voided", "never"]) all.push([`ขาย:${hold}`, M.saleUnbookedMessage(hold)]);
        all.push(["ขาย:ไม่มีแถวค้าง", M.saleUnbookedMessage("auto", null)]);
        for (const reason of Object.keys(Notes.POST_MESSAGE)) for (const [k, message] of [["ปริยาย", null], ["ยาวสุด", long], ["เล่มเดิม", Notes.OLD_BOOK_MESSAGE], ["ใบกำกับ", Notes.NO_INVOICE_MESSAGE]]) all.push([`ขาย:${reason}/${k}`, M.saleUnbookedMessage("auto", { reason, message })]);
        const legal = Object.assign(new Error(long), { name: "LegalAckRequiredError", warnings: [] });
        for (const [k, e] of [["ชั่วคราว", known("P2034")], ["ชนค่าไม่ซ้ำ", known("P2002")], ["งวดปิด", new Error("งวดบัญชีปิดแล้ว")], ["ไม่รับ", new Error("boom")], ["ไม่รับ/ยาวสุด", new Error(long)], ["ยืนยันคำเตือน", legal]] as const) all.push([`ใช้:${k}`, M.useUnpostedMessage(e)]);
      }
      const lens = all.map(([k, m]) => [k, m.length] as const);
      console.log(`  ความยาวข้อความ 409: ${lens.map(([k, n]) => `${k}=${n}`).join(" · ")}`);
      console.log(`  ความยาวข้อความ 409 ที่ได้รับจริง: ${[...said].map((m) => m.length).join(" ")}`);
      // ทางทำต่อของแต่ละแบบ: ใครทำ + ทำอะไร (คำว่า "ให้" ลอย ๆ ไม่นับ) · แบบใหม่ที่ไม่อยู่ในตาราง = ไม่ผ่าน
      const RETRY = /ลองใช้บัตรใหม่อีกครั้ง/, BOOKKEEPER = /ให้ผู้ทำบัญชี(ตรวจ|ยืนยัน|ดูแล)/, REBIND = /ให้ผู้ดูแลบัตรผูกจุดขายกลับเล่มเดิม.*สั่งลง/, CONFIRM = /ให้ผู้ดูแลบัตรเปิดรายการ.*สั่งลง/, PERIOD = /เปิดงวด(แล้วสั่งลง|ก่อนแล้วใช้บัตรใหม่)/;
      const NEXT: Record<string, RegExp> = {
        "กำลังลงบัญชี": /ลองใหม่อีกครั้ง/,
        "ขาย:old_book": REBIND, "ขาย:decide": CONFIRM, "ขาย:dismissed": /ให้ผู้ดูแลบัตรย้อนเครื่องหมายแล้วสั่งลง/, "ขาย:voided": /ให้ผู้ดูแลบัตรตรวจบิล/, "ขาย:never": /ให้คิดเงินด้วยบัตรใบนี้ที่หน้าขาย/,
        "ขาย:ไม่มีแถวค้าง": RETRY, "ขาย:not_tried": RETRY, "ขาย:temporary": RETRY, "ขาย:waiting_sale": /แล้วระบบจะลงรายการนี้ให้เอง/, "ขาย:period_closed": PERIOD, "ขาย:legal_ack": BOOKKEEPER, "ขาย:book_unlinked": /เชื่อมแล้วสั่งลง/,
        "ขาย:book_unlinked/เล่มเดิม": REBIND, "ขาย:rejected": BOOKKEEPER, "ขาย:needs_decision": CONFIRM, "ขาย:sale_excluded": BOOKKEEPER, "ขาย:dismissed_note": BOOKKEEPER,
        "ใช้:ชั่วคราว": /ลองใหม่อีกครั้ง/, "ใช้:ชนค่าไม่ซ้ำ": /ลองใหม่อีกครั้ง/, "ใช้:งวดปิด": PERIOD, "ใช้:ไม่รับ": BOOKKEEPER, "ใช้:ไม่รับ/ยาวสุด": BOOKKEEPER, "ใช้:ยืนยันคำเตือน": BOOKKEEPER,
      };
      const nextOf = (k: string): RegExp | undefined => NEXT[k] ?? (k.startsWith("ขาย:dismissed/") ? NEXT["ขาย:dismissed_note"] : NEXT[k.split("/")[0]!]);
      const wrong = all.filter(([k, m]) => m.length > 240 || !NOT_CUT.test(m) || !nextOf(k)?.test(m));
      chk("7.88", "ข้อความ 409 \"บัญชีของบัตรยังไม่ครบ\" ทุกแบบยาวไม่เกิน 240 ตัว (เพดานชุด 280 · เพดานระบบ 300) และบอกว่ายังไม่ได้ตัดยอด + ทางทำต่อ", !!M && wrong.length === 0 && said.size >= 6 && [...said].every((m) => m.length > 0 && m.length <= 280), "≤240", M ? [wrong, said.size] : "ยังไม่มีตัวสร้างข้อความกลาง");

      // ── ค: ลดบัตรแลกบริการเป็นมูลค่าเงิน ──
      const downs: unknown[] = [];
      await sweep(); await sweep(40); // c1 ถูกใช้ก่อนลง ⇒ ลงแบบมูลค่าเงิน (อีกทางหนึ่งของการลดชนิด)
      for (const [name, id] of [["ใบสำคัญแบบมูลค่าเงินอยู่แล้ว", mvs.id], ["ถูกใช้ก่อนลง", c1.id]] as const) {
        const c = await cardOf(id);
        const au = (await P.auditLog.findMany({ where: { tenantId: S.t, targetId: id, action: "member.giftcard.vat_downgrade" } })) as Any[];
        const bells = (await P.appNotification.findMany({ where: { tenantId: S.t, recipientUserId: uOwner, body: { contains: `****${c.number.slice(-4)}` }, title: { contains: "มูลค่าเงิน" } } })) as Any[];
        const logs = await P.opsEvent.count({ where: { tenantId: S.t, level: "WARN", source: "giftcard-sale-post", detail: { contains: id } } });
        const good = c.vatTiming === "MONEY_VALUE" && au.length === 1 && au[0].actorType === "SYSTEM" && isDeepStrictEqual(au[0].before, { vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 3_271, billVatSatang: 3_271 }) && au[0].after?.vatTiming === "MONEY_VALUE" && au[0].after.saleVatSatang === 0 && au[0].after.billVatSatang === 0 && au[0].after.saleId === c.saleId && !!au[0].after.reason && bells.length === 1 && /ใบเสร็จเดิมที่แสดงภาษีอาจต้องเรียกคืน ให้ผู้ทำบัญชีตรวจ/.test(bells[0].body) && !bells[0].body.includes(c.number) && logs >= 1;
        if (!good) downs.push([name, c.vatTiming, au, bells.map((b) => [b.title, b.body]), logs]);
      }
      chk("7.70", "ลดบัตรแลกบริการเป็นมูลค่าเงิน (ล้าง VAT ของบิลขาย) ทั้งสองทาง → บันทึกค่าก่อน/หลังหนึ่งแถว · เตือนใน OpsEvent · แจ้งเจ้าของร้านหนึ่งครั้ง ไม่มีเลขเต็ม", downs.length === 0, "ครบ", downs);

      // ── ข: จุดขายย้ายสมุดหลังใบสำคัญลง ──
      const moveTo = async (book: string) => {
        await P.accountSystemLink.updateMany({ where: { ...link, systemId: accSys }, data: { enabled: book === accSys } });
        await P.accountSystemLink.deleteMany({ where: { ...link, systemId: acc2 } });
        if (book === acc2) await P.accountSystemLink.create({ data: { ...link, systemId: acc2 } });
        await P.$executeRaw`UPDATE "AccountSystemLink" SET "updatedAt" = ${LINKED_AT} WHERE "tenantId" = ${S.t} AND "linkedId" = ${S.sys.POS}`;
      };
      const m1 = await noInvoice(); // ใบกำกับออกแล้วในเล่มเดิม แต่ยังไม่ได้ผูกกับบัตร
      const noteRow = await P.giftCardTxn.findFirst({ where: { giftCardId: m1.id, refType: "POST_PENDING" } });
      await consume(m1.id);
      await unbind(m1.id);
      await P.giftCardTxn.create({ data: { tenantId: S.t, giftCardId: m1.id, type: "ADJUST", satang: 0, balanceAfter: noteRow.balanceAfter, refType: "POST_PENDING", refId: noteRow.refId, idempotencyKey: noteRow.idempotencyKey } });
      const m2 = await noInvoice(); // ใบกำกับยังไม่ออก
      await moveTo(acc2);
      const p2 = await pend();
      const [r1, r2] = [itemOf(p2, m1.tx), itemOf(p2, m2.tx)];
      const m1p = await act(owner, m1.tx, "post");
      const m1s = await ssState(m1.id);
      const m2p = await act(owner, m2.tx, "post");
      const r2b = itemOf(await pend(), m2.tx);
      const m2d = await act(owner, m2.tx, "dismiss");
      const m2s = await ssState(m2.id);
      const elsewhere = [await P.accountJournalEntry.count({ where: { tenantId: S.t, systemId: acc2, refType: "PosSale", refId: { in: [(await cardOf(m1.id)).saleId, (await cardOf(m2.id)).saleId] } } }), await P.accountDocument.count({ where: { systemId: acc2, refId: { in: [(await cardOf(m1.id)).saleId, (await cardOf(m2.id)).saleId] } } })];
      await moveTo(accSys);
      const m2b = await act(owner, m2.tx, "post");
      const way = /กลับ.*เล่มเดิม/;
      chk("7.71", "จุดขายย้ายสมุดหลังใบสำคัญลง: ใบกำกับอยู่ในเล่มเดิมครบแล้ว → สั่งลง = ผูกได้เลย ไม่มีอะไรลงในเล่มใหม่", r1?.reason === "needs_decision" && way.test(r1.message ?? "") === false && /สั่งลง/.test(r1.message ?? "") && m1p.body?.data?.posted === true && whole(m1s, accSys) && isDeepStrictEqual(elsewhere, [0, 0]), "ผูก", [r1, sum(m1p), m1s, elsewhere]);
      chk("7.72", "ย้ายสมุดแล้วใบกำกับยังไม่ออก → ทุกข้อความบอกทางที่ทำได้จริง (เชื่อมกลับเล่มเดิมแล้วสั่งลง) และทำตามแล้วครบ", way.test(r2?.message ?? "") && m2p.body?.data?.posted === false && way.test(m2p.body.data.message ?? "") && way.test(r2b?.message ?? "") && denied(m2d, 409) && way.test(m2d.body.error.message_th) && !m2s.bound && m2b.body?.data?.posted === true && whole(await ssState(m2.id), accSys), "เชื่อมกลับเล่มเดิม", [r2, sum(m2p), r2b, sum(m2d), m2s, sum(m2b), await ssState(m2.id)]);
    } finally {
      await setG({ vatTiming: "MONEY_VALUE" });
      await useVat(false);
    }

    const cuts: unknown[] = [];
    try {
      for (const [v, want] of [["2026-13-45 99:99:99", Pend.POST_AUTO_SINCE], ["2026-02-30 00:00:00", Pend.POST_AUTO_SINCE], ["2026-12-24 24:00:00", Pend.POST_AUTO_SINCE], ["เมื่อวาน", Pend.POST_AUTO_SINCE], ["2026-12-24 00:00:00", "2026-12-24 00:00:00"]] as const) {
        process.env.GIFTCARD_POST_AUTO_SINCE = v;
        const list = await pend();
        if (Pend.postAutoSince() !== want || list.status !== 200) cuts.push([v, Pend.postAutoSince(), sum(list)]);
      }
    } finally { process.env.GIFTCARD_POST_AUTO_SINCE = sinceWas; }
    chk("7.65", "จุดตัดจาก env ที่รูปถูกแต่ไม่มีวันเวลานั้นจริง → ใช้ค่าในโค้ด รายการค้างอ่านได้ปกติ · ค่าที่มีจริงใช้ได้", cuts.length === 0, "ค่าในโค้ด", cuts);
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

  // เพดานต่อวันของคน และของทั้งร้าน
  await cool();
  {
    const num = sold.cardNumber as string;
    const bump = async (scope: string, count: number) => {
      const rows = await P.chatRateBucket.findMany({ where: { key: { contains: S.t, startsWith: "member:" } } });
      const row = rows.find((r: Any) => /giftcard/.test(r.key) && r.key.endsWith(":86400000") && (scope ? r.key.includes(scope) : !/:[uka]:/.test(r.key)));
      if (row) await P.chatRateBucket.update({ where: { id: row.id }, data: { count } });
      return !!row;
    };
    await bal(staffA, num); await bal(staffB, num);
    const [u499, okLast, over, other] = [await bump(staffA.userId, 499), await bal(staffA, num), await bal(staffA, num), await bal(staffB, num)];
    chk("8.6", "เพดาน 500 ครั้ง/วันต่อคน (แม้ไม่เกินต่อนาที) · คนอื่นยังดูได้", u499 && okLast.status === 200 && denied(over, 429, "rate_limited") && other.status === 200, "200/429/200", [u499, sum(okLast), sum(over), sum(other)]);
    const [s2999, lastShop, overB, overRe, overKey] = [await bump("", 2_999), await bal(staffB, num), await bal(owner, num), await app(cardMgrA, "POST", `/giftcards/${sold.giftCardId}/pin/reissue`, { confirm: true, reason: "ทดสอบเพดานทั้งร้าน" }), await api(S.key, "GET", `/giftcards/${num}/balance`)];
    chk("8.7", "เพดาน 3,000 ครั้ง/วันทั้งร้าน ใช้ถังเดียวกันทุกคำสั่งและทุกทางเข้า", s2999 && lastShop.status === 200 && [overB, overRe, overKey].every((r) => denied(r, 429, "rate_limited")), "200/429×3", [s2999, sum(lastShop), sum(overB), sum(overRe), sum(overKey)]);
  }

  {
    // wallet.apply รับเลขบัตรเหมือนกัน ⇒ ต้องนับถังเดียวกัน (คีย์ API)
    await cool();
    const codes: number[] = [];
    for (let i = 0; i < 32; i++) codes.push((await api(S.key, "POST", `/members/${memA}/wallet/apply`, { saleId: `ext-${rand}-${i}`, cart: { lines: [{ name: "ของ", qty: 1, unitPriceSatang: 10_000 }] }, choices: { giftCard: { number: `GC-${10_000_000 + i}`, pin: "000000", satang: 1_000 } } })).status);
    chk("8.20", "ไล่เลขบัตรทาง wallet.apply (คีย์ API): นับเพดานเดียวกับดูยอด — ครั้งที่ 31 → 429", codes.slice(0, 30).every((x) => x >= 400 && x !== 429) && codes.slice(30).every((x) => x === 429), "429 ตั้งแต่ครั้งที่ 31", codes);
    await cool();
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
    const mixed = await sell(owner, { recipient: { customerId: memFar } }); // ขายที่สาขา ก · เจ้าของเป็นสมาชิกสาขา ข
    const mid = mixed.body?.data?.giftCardId as string;
    const [mB2, mA] = [await re(cardMgrB, mid), await re(cardMgrA, mid)];
    chk("10.16", "ตัดสินด้วยสาขาที่ขายบัตร: ขายจากสาขา ก ของสมาชิกสาขา ข → คนสาขา ก ออกได้ · คนสาขา ข ออกไม่ได้ (404 ข้อความเดียวกัน)", mA.status === 200 && denied(mB2, 404, "not_found") && mB2.body.error.message_th === far[0]!.body.error.message_th, "200/404", [sum(mA).slice(0, 60), sum(mB2)]);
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
    chk("10.9", "PIN และเลขเต็มไม่ค้างในแถวกันซ้ำ audit", !leaks(st, p1) && !st.includes(num), "ไม่มี", "พบ");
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
    const KA = `${TAG}-pin-audit`;
    const nTx = () => P.giftCardTxn.count({ where: { giftCardId: id, refType: "PIN_REISSUE" } }) as Promise<number>;
    const t0 = await nTx();
    const aud = await faulty("AuditLog", `NEW."targetType" = 'GiftCard'`, () => re(owner, id, why, KA));
    const kept = await pinOf(d2.body?.data?.pin ?? "-");
    const t1 = await nTx();
    const aud2 = await re(owner, id, why, KA);
    chk("10.17", "บันทึกว่าใครออก PIN ไม่ได้ → ไม่ออก PIN (503 · PIN เดิมยังใช้ได้) · ฐานกลับมาส่งรหัสเดิมได้ PIN", denied(aud, 503, "upstream_unavailable") && kept && t1 === t0 && /^\d{6}$/.test(aud2.body?.data?.pin ?? "") && (await nTx()) === t0 + 1, "503→PIN", [sum(aud), kept, t0, t1, sum(aud2).slice(0, 60)]);
    const KR = `${TAG}-pin-read`;
    const rf = await readFault("giftCard", "findFirst", 2, () => re(owner, id, why, KR));
    const rf2 = await re(owner, id, why, KR);
    chk("10.18", "ฐานสะดุดตอนค้นบัตรในคำสั่ง → 503 แล้วส่งรหัสเดิมได้ PIN (ไม่ติดไม่รู้ผล)", rf.hit && denied(rf.out, 503, "upstream_unavailable") && /^\d{6}$/.test(rf2.body?.data?.pin ?? ""), "503→PIN", [rf.hit, sum(rf.out), sum(rf2).slice(0, 80)]);
    const KLP = `${TAG}-pin-lost`;
    const lp = await re(cardMgrA, id, why, KLP);
    const tL = await nTx();
    const lostPin = await lostAnswers(cardMgrA, KLP, () => re(cardMgrA, id, why, KLP), (r) => r.body.data.giftCardId === id && r.body.data.pin === null && r.body.data.cardNumber === null);
    chk("10.19", "ออก PIN สำเร็จแต่คำตอบหาย → ส่งรหัสเดิมไม่ออกตัวใหม่ ไม่คืน PIN · PIN ที่ออกไปแล้วยังใช้ได้", /^\d{6}$/.test(lp.body?.data?.pin ?? "") && lostPin.length === 0 && (await nTx()) === tL && (await pinOf(lp.body.data.pin)), "null", [lp.status, lostPin]);
    // ทางออกตอนเน็ตหลุดหลังขาย: คำตอบซ้ำของการขายมี id → ผู้ดูแลออก PIN ให้
    const rep = await sell(staffA, { buyerCustomerId: memA, recipient: { customerId: memA } }, `${TAG}-sell-1`);
    const fix = await re(cardMgrA, rep.body?.data?.giftCardId ?? "-");
    chk("10.14", "ขายแล้วเน็ตหลุด: ตรวจอีกครั้งได้ id → ผู้ดูแลสาขาเดียวกันออก PIN + เห็นเลขเต็ม", fix.status === 200 && fix.body.data.cardNumber === num && (await pinOf(fix.body.data.pin)), "200", [sum(rep), fix.status]);
    const last = fix.body?.data?.pin as string;
    const key = await api(S.key, "POST", `/giftcards/${id}/pin/reissue`, why);
    const mc = (await import("@/lib/modules/member/api/assistant-coverage")) as Any;
    chk("10.15", "คีย์ API (แม้ชุดผู้ดูแล) ออก PIN ไม่ได้ — ต้องคนยืนยันในแอป · ตารางเครื่องมือมีเหตุผลที่ยังไม่เปิด", denied(key, 403, "human_confirmation_required") && (await pinOf(last)) && !!(mc.MEMBER_OPS_NOT_EXPOSED["giftcards.pin.reissue"] ?? mc.MEMBER_COVERAGE.prefixRules.find((r: Any) => "giftcards.pin.reissue".startsWith(r.prefix))), "403", sum(key).slice(0, 160));
  }

  // ═══ 10ข ออก PIN ใหม่ = เฉพาะบัตรที่ขายจากสาขาตน (มติ 27 ธ.ค. · ไม่ขึ้นกับสาขาของเจ้าของบัตร การมาใช้บริการ หรือสวิตช์เห็นทุกสาขา) ═══
  await cool();
  {
    const why = { confirm: true, reason: "ทดสอบสวิตช์เห็นทุกสาขา" };
    const re = (w: Who, ref: string, body: Any = why, idem?: string) => app(w, "POST", `/giftcards/${ref}/pin/reissue`, body, idem);
    const setAll = async (allBranches: boolean) => must(await api(S.key, "PUT", "/settings/visibility", { confirm: true, reason: "ทดสอบการออก PIN", allBranches }), "visibility").allBranches as boolean;
    const card = async (x: Any) => { const d = must(await sell(owner, x), "ขายบัตร"); return { id: d.giftCardId as string, num: d.cardNumber as string, pin: d.pin as string }; };
    let nUse = 0;
    const pinOk = async (c: { num: string }, pin: string) => {
      try { await G.use(gctx, { number: c.num, pin, satang: 100, saleId: `qc-v${++nUse}`, idempotencyKey: `${TAG}-vuse-${nUse}` }); return true; } catch { return false; }
    };
    /** ร่องรอยการออก PIN ของบัตรชุดนี้: [รายการบนบัตร, AuditLog] */
    const marks = async (cs: { id: string }[]) => [await P.giftCardTxn.count({ where: { giftCardId: { in: cs.map((c) => c.id) }, refType: "PIN_REISSUE" } }), await P.auditLog.count({ where: { tenantId: S.t, targetType: "GiftCard", targetId: { in: cs.map((c) => c.id) } } })];
    const farA = await card({ recipient: { customerId: memFar } }); // ขายที่สาขา ก · เจ้าของ = สมาชิกสาขา ข
    const farB = await card({ recipient: { customerId: memFar }, unitId: UB });
    const nearB = await card({ recipient: { customerId: memA }, unitId: UB }); // ขายที่สาขา ข · เจ้าของ = สมาชิกสาขา ก
    const printA = await card({ recipient: { print: true } });
    const printB = await card({ recipient: { print: true }, unitId: UB });
    const noSale = await card({ recipient: { customerId: memA } }); // ข้อมูลเก่า: ไม่มีบิลขาย · เจ้าของ = สมาชิกสาขา ก
    const no404 = (await re(owner, `c${rand}ghost`)).body?.error?.message_th as string;
    const hidden = (r: Res) => denied(r, 404, "not_found") && r.body.error.message_th === no404;
    /** คนกดยืนยันที่ไม่ได้มาทางแอป (op ตรง ไม่ผ่านด่านของทางเข้าแอป) และบริการตรง — ต้องได้ผลเท่ากัน */
    const reissueOp = (await import("@/lib/modules/member/api/registry" as string)).MEMBER_OPS.find((o: Any) => o.id === "giftcards.pin.reissue") as Any;
    const tools = (await import("@/lib/modules/member/api/tools")) as Any;
    const who = (w: { userId: string }, unitAccess: string[]) => ({ role: "MANAGER", unitAccess, permissions: { "member.giftcard.manage": true }, userId: w.userId });
    const person1 = async (w: { userId: string }, units: string[], ref: string): Promise<string> => {
      try {
        const m = who(w, units);
        const d = await reissueOp.handler({ actor: tools.userActor(S.t, S.sys.MEMBER, m, w.userId), params: { number: ref }, input: { reason: why.reason }, requestId: "qc", idempotencyKey: `${TAG}-op-${++seq}` });
        return `ok ${d.pin}`;
      } catch (e) { return `${(e as Any).status} ${(e as Error).message}`; }
    };
    const service = async (w: { userId: string }, units: string[], c: { id: string }): Promise<string> => {
      try { return `ok ${(await G.reissuePin({ ...gctx, actorUserId: w.userId }, who(w, units), { giftCardId: c.id, idempotencyKey: `${TAG}-svc-${++seq}`, reason: why.reason })).pin}`; } catch (e) { return `${(e as Any).status} ${(e as Error).message}`; }
    };

    const on = await setAll(true);
    const seen = await app(staffA, "GET", `/members/${memFar}`);
    const other = [farB, nearB]; // ขายจากสาขา ข ทั้งคู่
    const byId = [await re(cardMgrA, nearB.id), await re(cardMgrA, nearB.num), await re(cardMgrA, farB.id)];
    const kept = [await pinOk(farB, farB.pin), await pinOk(nearB, nearB.pin)];
    chk("10.20", "สวิตช์เปิด: คนจำกัดสาขา ก ออก PIN ให้บัตรที่ขายจากสาขา ข ไม่ได้ แม้เจ้าของบัตรเป็นสมาชิกสาขา ก → 404 ข้อความเดียวกับไม่มีจริง", on === true && seen.status === 200 && byId.every(hidden), "404×3", [on, seen.status, ...byId.map((r) => sum(r).slice(0, 90))]);
    chk("10.21", "ที่ปฏิเสธ: PIN เดิมยังใช้ได้ · ไม่มีรายการ PIN_REISSUE · ไม่มี AuditLog", kept.every(Boolean) && isDeepStrictEqual(await marks(other), [0, 0]), "ใช้ได้ 0/0", [kept, await marks(other)]);
    const m0 = await marks(other);
    const op = [await person1(cardMgrA, [UA], nearB.id), await person1(cardMgrA, [UA], farB.num), await person1(cardMgrA, [UA], `c${rand}ghost`)];
    const sv = [await service(cardMgrA, [UA], nearB), await service(cardMgrA, [UA], farB), await service(cardMgrA, [UA], { id: `c${rand}ghost` })];
    chk("10.22", "คนยืนยันที่ไม่ผ่านด่านของทางแอป (op ตรง · บริการตรง) ก็ตัดสินด้วยสาขาของคนนั้น → 404 เท่ากับไม่มีจริง ไม่มีร่องรอย", [...op, ...sv].every((x) => x.startsWith("404 ")) && new Set([...op, ...sv]).size === 1 && isDeepStrictEqual(await marks(other), m0), "404×6", [op, sv, await marks(other)].map((x) => JSON.stringify(x).replace(/ok \d{6}/g, "ok ******")));
    let noTool = "";
    try { noTool = `ok ${await tools.dispatchMemberKind({ tenantId: S.t, systemId: S.sys.MEMBER, ...who(cardMgrA, [UA]), proposalId: `${TAG}-${++seq}` }, "member.giftcards.pin.reissue", { opId: "giftcards.pin.reissue", systemId: S.sys.MEMBER, input: why, params: { number: farA.id } })}`; } catch (e) { noTool = (e as Error).message; }
    chk("10.23", "ข้อเสนอของผู้ช่วย/AI ภายนอกยังออก PIN ไม่ได้เลย (คำสั่งนี้ไม่มีเครื่องมือ)", noTool.includes("ไม่รู้จักคำสั่ง") && isDeepStrictEqual(await marks([farA]), [0, 0]), "ไม่รู้จักคำสั่ง", noTool.slice(0, 120));
    await cool();
    const mine = await re(cardMgrA, farA.id);
    const mineOp = await person1(cardMgrA, [UA], farA.id);
    const own = [await re(owner, farA.id), await re(owner, nearB.id), await re(cardMgrB, nearB.id), await re(cardMgrB, farB.id)];
    chk("10.24", "สวิตช์เปิด: บัตรที่ขายจากสาขาตนออกได้ แม้เจ้าของบัตรเป็นสมาชิกสาขาอื่น · เจ้าของร้านออกได้ทั้งสองสาขา", mine.status === 200 && mineOp.startsWith("ok ") && own.every((r) => r.status === 200) && (await pinOk(farA, own[0]!.body.data.pin)) && !(await pinOk(farA, farA.pin)), "200", [sum(mine).slice(0, 60), mineOp.slice(0, 3), ...own.map((r) => r.status)]);
    const pr = [await re(cardMgrA, printA.id), await re(cardMgrA, printB.id), await re(cardMgrB, printB.id)];
    chk("10.25", "สวิตช์เปิด: บัตรไม่มีเจ้าของ = เฉพาะที่ขายจากสาขาตน (เดิม)", pr[0]!.status === 200 && hidden(pr[1]!) && pr[2]!.status === 200, "200/404/200", pr.map((r) => r.status));

    // ทางอ้อม: ขาย 1 บาทที่สาขา ก โดยแนบสมาชิกสาขา ข → แถวเดียวกับที่ `member-bridges.ts` recordSpendOnce เขียน
    const { ownMemberIds } = (await import("@/lib/modules/member")) as Any;
    const isOwn = async () => !!(await ownMemberIds({ tenantId: S.t, systemId: S.sys.MEMBER }, who(cardMgrA, [UA]), [memFar]))?.has(memFar);
    const before = await isOwn();
    const visit = await P.memberActivity.create({ data: { tenantId: S.t, customerId: memFar, unitId: UA, module: "pos", type: "PURCHASE", refType: "PosSale", refId: `qc-${TAG}-baht`, summary: "ชำระเงิน ฿1 (ใบเสร็จ —)", data: { netSatang: 100, receiptNo: null, pointsEarned: 0, voucherUsed: 0, stampsAdded: 0 } } });
    const m1 = await marks([farB]);
    const farPin = own[3]!.body?.data?.pin as string;
    const came = [sum(await re(cardMgrA, farB.id)).slice(0, 60), await person1(cardMgrA, [UA], farB.id), await service(cardMgrA, [UA], farB)];
    chk("10.26", "ทางอ้อม: สมาชิกสาขา ข เพิ่งถูกแนบกับบิล 1 บาทที่สาขา ก (นับเป็นคนของสาขา ก แล้ว) → บัตรที่ขายจากสาขา ข ยังออก PIN ไม่ได้ทุกทาง · PIN เดิมใช้ได้ ไม่มีร่องรอย", !before && (await isOwn()) && came.every((x) => x.startsWith("404 ")) && isDeepStrictEqual(await marks([farB]), m1) && (await pinOk(farB, farPin)), "404×3", [before, await isOwn(), came.map((x) => x.replace(/ok \d{6}/, "ok ******")), m1, await marks([farB])]);

    const billOf = (await P.giftCard.findUniqueOrThrow({ where: { id: noSale.id }, select: { saleId: true } })).saleId as string;
    await setCard(noSale.id, { saleId: null });
    const orphan = [await re(cardMgrA, noSale.id), await re(owner, noSale.id)];
    chk("10.28", "บัตรที่ไม่มีบิลขาย: คนจำกัดสาขาออกไม่ได้แม้เจ้าของเป็นสมาชิกสาขาตน · เจ้าของร้านออกได้", hidden(orphan[0]!) && orphan[1]!.status === 200, "404/200", orphan.map((r) => r.status));

    const off = await setAll(false);
    await cool();
    const no = [await re(cardMgrA, nearB.id), await re(cardMgrA, farB.id), await re(cardMgrA, printB.id), await re(cardMgrB, farA.id), await re(cardMgrA, noSale.id)];
    const yes = [await re(cardMgrA, farA.id), await re(cardMgrA, printA.id), await re(cardMgrB, nearB.id), await re(cardMgrB, farB.id), await re(owner, farA.id), await re(owner, nearB.id), await re(owner, noSale.id)];
    chk("10.27", "สวิตช์ปิด → ผลเท่ากับตอนเปิดทุกราย", off === false && no.every(hidden) && yes.every((r) => r.status === 200), "404×5 200×7", [off, no.map((r) => r.status), yes.map((r) => r.status)]);
    await setCard(noSale.id, { saleId: billOf });
    await P.memberActivity.delete({ where: { id: visit.id } });
  }

  // ═══ 11 ทางคีย์ API และข้อเสนอของผู้ช่วย ต้องเข้มเท่าทางแอป ═══
  await cool();
  {
    const mkKey = async (scopes: string[]) => {
      const k = await ak.createApiKey({ tenantId: S.t }, `QC M5B ${scopes.length}`, { scopes, systemId: S.sys.MEMBER, createdById: uOwner });
      KEY_IDS.push(k.id);
      return { raw: k.rawKey as string, sys: S.sys.MEMBER };
    };
    const kNoFulfil = await mkKey(["member.loyalty.read", "member.loyalty.stamp", "member.customer.read"]);
    const kSell = await mkKey(["member.giftcard.sell", "member.customer.read"]);
    const sys2 = (await createSystem(S.t, "MEMBER", `สมาชิกสาม ${rand}`)).id as string;
    const mem2 = (await P.customer.findUnique({ where: { id: memA } })) as Any;
    const other2 = (await P.customer.create({ data: { tenantId: S.t, memberSystemId: sys2, name: `อีกระบบ${rand}`, memberCode: `Z${rand}`, source: mem2.source } })).id as string;
    const n0 = [await nRed({}), await cards(), await balance(memA)];
    const rr = (k: Any, m: string, b: Any) => api(k, "POST", `/members/${m}/rewards/redeem`, { rewardId: rwAny, ...b });
    const r1 = await rr(kNoFulfil, memA, {});
    chk("11.1", "คีย์ที่ไม่มีสิทธิ์ส่งมอบ แลกให้ลูกค้าไม่ได้", denied(r1, 403, "scope_missing"), "403", sum(r1));
    const rs = [await rr(S.key, memX, {}), await rr(S.key, other2, {}), await rr(S.key, memA, { unitId: X.units[0] })];
    chk("11.2", "คีย์แลก: สมาชิกร้านอื่น · ระบบสมาชิกอื่น · สาขาร้านอื่น → 404", rs.every((r) => denied(r, 404, "not_found")), "404", rs.map(sum));
    const ss = [];
    for (const x of [{ buyerCustomerId: memX }, { buyerCustomerId: other2 }, { recipient: { customerId: memX } }, { unitId: X.units[0] }]) ss.push(await api(kSell, "POST", "/giftcards", sellBody(x)));
    chk("11.3", "คีย์ขายบัตร: ผู้ซื้อ/ผู้รับร้านอื่น-ระบบอื่น · สาขาร้านอื่น → 404", ss.every((r) => denied(r, 404, "not_found")), "404", ss.map(sum));
    // ข้อเสนอที่คนกดยืนยัน (สิทธิ์ = คนกด)
    const { dispatchMemberKind, runMemberTool, memberToolScope } = (await import("@/lib/modules/member/api/tools")) as Any;
    const as = (userId: string, unitAccess: string[], keys: string[]) => ({ tenantId: S.t, systemId: S.sys.MEMBER, userId, role: "STAFF", unitAccess, permissions: Object.fromEntries(keys.map((k) => [k, true])) });
    const confirm = async (who: Any, kind: string, input: Any, params: Any = {}) => {
      try { return `ok ${await dispatchMemberKind({ ...who, proposalId: `${TAG}-${++seq}` }, kind, { opId: kind.slice(7), systemId: S.sys.MEMBER, input, params })}`; } catch (e) { return `ปฏิเสธ ${(e as Error).message}`; }
    };
    const A = as(staffA.userId, [UA], STAFF);
    const cs = [
      await confirm(A, "member.rewards.redeem", { rewardId: rwAny }, { id: memFar }),
      await confirm(A, "member.rewards.redeem", { rewardId: rwAny, unitId: UB }, { id: memA }),
      await confirm(as(reader.userId, [UA], ["member.loyalty.read", "member.customer.read"]), "member.rewards.redeem", { rewardId: rwAny }, { id: memA }),
      await confirm(A, "member.giftcards.sell", sellBody({ buyerCustomerId: memFar })),
      await confirm(A, "member.giftcards.sell", sellBody({ unitId: UB })),
    ];
    chk("11.4", "คนกดยืนยันข้อเสนอ: สมาชิกสาขาอื่น · สาขาไม่ใช่ของตน · ไม่มีสิทธิ์ส่งมอบ → ปฏิเสธ", cs.every((x) => x.startsWith("ปฏิเสธ")) && !cs.join().includes(FAR), "ปฏิเสธ 5", cs);
    chk("11.5", "ที่ปฏิเสธไม่มีใบแลก บัตร หรือแต้มขยับ", isDeepStrictEqual([await nRed({}), await cards(), await balance(memA)], n0), JSON.stringify(n0), [await nRed({}), await cards(), await balance(memA)]);
    const good = await confirm(A, "member.rewards.redeem", { rewardId: rwAny }, { id: memA });
    chk("11.6", "ข้อเสนอที่ถูกต้องยังทำได้ · เครื่องมือแลกประกาศสิทธิ์ส่งมอบ", good.startsWith("ok") && memberToolScope("member_rewards_redeem") === "member.loyalty.fulfil" && (await nRed({})) === n0[0]! + 1, "ok", good);
    // ดูยอด
    const num = sold.cardNumber as string;
    const kb = await api(S.key, "GET", `/giftcards/${num}/balance`);
    const [kx, ks] = [await api(S.key, "GET", "/giftcards/GC-00000001/balance"), await api(S.key, "GET", "/giftcards/GC-00000002/balance")];
    chk("11.7", "คีย์ดูยอด: ช่องเท่าทางแอป ไม่มีเจ้าของบัตร · ไม่ค้นข้ามระบบสมาชิก", kb.status === 200 && keysOf(kb.body.data) === "balanceSatang expiresAt numberMasked reloadable status" && !kb.text.includes(memA) && kx.body?.data === null && ks.body?.data === null, "allowlist/null", [sum(kb), sum(kx), sum(ks)]);
    const tool = await runMemberTool(A, "member_giftcard_balance", { number: num });
    chk("11.8", "เครื่องมือดูยอด: ไม่มีเจ้าของบัตร", tool.mode === "read" && !JSON.stringify(tool).includes(memA) && tool.result?.balanceSatang === kb.body?.data?.balanceSatang, "read", tool);
    const tries = await Promise.all(Array.from({ length: 40 }, (_, i) => api(kSell, "GET", `/giftcards/GC-${20_000_000 + i}/balance`)));
    const okN = tries.filter((x) => x.status === 200).length;
    const tt: Any[] = [];
    for (let i = 0; i < 40; i++) tt.push(await runMemberTool(A, "member_giftcard_balance", { number: `GC-${30_000_000 + i}` }));
    const okT = tt.filter((x) => x.mode === "read").length;
    chk("11.9", "ไล่เดาเลขทางคีย์และทางเครื่องมือโดนจำกัดเท่าทางแอป · คีย์อื่นยังดูได้", okN <= 30 && okN >= 10 && tries.some((x) => denied(x, 429, "rate_limited")) && okT <= 30 && okT >= 10 && (await api(S.key, "GET", `/giftcards/${num}/balance`)).status === 200, "≤30", [okN, okT, tt.at(-1)]);
    // เติม/ใช้ ทางที่ไม่ใช่แอป: ไล่เลขได้ไม่เกินการดูยอด · เงินลงเฉพาะสาขาของคนสั่ง
    await cool();
    const kr = await mkKey(["member.giftcard.sell", "member.customer.read"]);
    const relBody = (x: Any = {}) => ({ satang: 10_000, payMethods: pay(10_000), unitId: UA, ...x });
    const useBody = { pin: "000000", satang: 100, saleId: "qc-none" };
    const bal0 = async () => [await P.giftCard.aggregate({ where: { tenantId: S.t }, _sum: { balanceSatang: true } }).then((r: Any) => r._sum.balanceSatang), await P.posSale.count({ where: { tenantId: S.t } })];
    const z0 = await bal0();
    const nf = [await api(kr, "POST", "/giftcards/GC-00000001/reload", relBody()), await api(kr, "POST", "/giftcards/GC-00000002/reload", relBody()), await api(kr, "POST", "/giftcards/GC-99999999/reload", relBody()), await api(kr, "POST", "/giftcards/GC-00000001/use", useBody), await api(kr, "POST", "/giftcards/GC-00000002/use", useBody), await api(kr, "POST", "/giftcards/GC-99999999/use", useBody)];
    chk("11.10", "คีย์เติม/ใช้: บัตรร้านอื่น · ระบบสมาชิกอื่น · ไม่มีจริง → 404 ข้อความเดียวกัน", nf.every((r) => denied(r, 404, "not_found")) && new Set(nf.map((r) => r.body.error.message_th)).size === 1, "404", nf.map(sum));
    const wrongUnit = await api(kr, "POST", `/giftcards/${num}/reload`, relBody({ unitId: X.units[0] }));
    const reloadOp = MEMBER_OPS.find((o: Any) => o.id === "giftcards.reload") as Any;
    const asUser = { kind: "user", module: "member", tenantId: S.t, systemId: S.sys.MEMBER, userId: staffA.userId, scopes: [], membership: { role: "STAFF", unitAccess: [UA], permissions: Object.fromEntries(STAFF.map((k) => [k, true])) }, can: (a: string) => STAFF.includes(a) };
    const viaUser = async (unitId: string) => { try { return { ok: await reloadOp.handler({ actor: asUser, params: { number: num }, input: relBody({ unitId }), requestId: "qc", idempotencyKey: `${TAG}-u-${++seq}` }) }; } catch (e) { return { status: (e as Any).status, m: (e as Error).message }; } };
    const [uFar, z1] = [await viaUser(UB), await bal0()];
    const uOwn = await viaUser(UA);
    chk("11.11", "เติมลงสาขาที่ไม่ได้ดูแล (คีย์: สาขาร้านอื่น · คนที่ไม่ได้มาทางแอป: สาขา ข) → 404 ไม่มีเงินขยับ · สาขาตนเติมได้", denied(wrongUnit, 404) && (uFar as Any).status === 404 && isDeepStrictEqual(z1, z0) && !!(uOwn as Any).ok, "404", [sum(wrongUnit), uFar, uOwn, z0, z1]);
    const k2 = await mkKey(["member.giftcard.sell", "member.customer.read"]);
    const [guessR, guessU] = [await Promise.all(Array.from({ length: 40 }, (_, i) => api(kr, "POST", `/giftcards/GC-${40_000_000 + i}/reload`, relBody()))), await Promise.all(Array.from({ length: 40 }, (_, i) => api(k2, "POST", `/giftcards/GC-${50_000_000 + i}/use`, useBody)))];
    const n404 = (l: Res[]) => l.filter((r) => r.status === 404).length;
    const mixed = await api(k2, "GET", `/giftcards/${num}/balance`);
    chk("11.12", "ไล่เลขทางเติม/ใช้ของคีย์โดนจำกัดเท่าการดูยอด และนับรวมถังเดียวกัน", [guessR, guessU].every((l) => n404(l) <= 30 && n404(l) >= 5 && l.some((r) => denied(r, 429, "rate_limited"))) && denied(mixed, 429, "rate_limited"), "≤30", [n404(guessR), n404(guessU), sum(guessU.at(-1)!), sum(mixed)]);
    await cool();
    const np = await app(owner, "POST", `/giftcards/${sold.giftCardId}/pin/reissue`, { confirm: true, reason: "ออก PIN เพื่อทดสอบคีย์" });
    const used = await api(kr, "POST", `/giftcards/${num}/use`, { pin: np.body?.data?.pin, satang: 100, saleId: "qc-use-key" });
    chk("11.13", "คีย์ใช้บัตรที่ถูกต้องยังทำได้", used.status === 200 && typeof used.body.data.balanceAfter === "number", "200", sum(used));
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
