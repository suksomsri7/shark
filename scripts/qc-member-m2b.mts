// QC — native + API/MCP · ใบ M2b ของระบบสมาชิก: คูปองของร้านที่ไม่มีระบบสมาชิก (/api/v1/coupon) + แพ็กเกจสมาชิก v1 (A115–A118) + อ่านปีลบอัตโนมัติ
//
//   รหัสข้อสอบขึ้นต้น M21.1 (= ใบ M2b ของโครงการ native) · เทียบกับ server action ตัวจริงทุกข้อที่มีปุ่มเว็บ (แถวในฐาน ไม่ใช่แค่คำตอบ)
//   S1 ทะเบียน + สิทธิ์ · S2 คูปอง: แยกร้าน/คีย์ · S3 สร้าง/แก้/เปิดปิดเท่าปุ่มเว็บ · S4 เช็คส่วนลดเท่าปุ่มเว็บ · S5 โค้ดเฉพาะคน · S6 `coupons.*` เดิมไม่เปลี่ยน
//   S7 แพ็กเกจ: เพิ่ม/เปิดปิด · S8 สมัคร (เงิน): ทุกตารางเท่าปุ่มเว็บ · กันซ้ำ · พร้อมกัน · เก็บเงินไม่ได้ · S9 ยกเลิก · S10 ร้านอื่น/สาขา · S11 ปีลบอัตโนมัติ
//   S12 แก้ตามผู้ตรวจ: ฐานช้า/สะดุดระหว่างเก็บเงิน · ส่วนลดระดับ · ยกเลิกแทรก · audit เงิน · สาขาของบิล · สมาชิกปิดบัญชี · เริ่มย้อนหลัง · ร้านไม่มี POS · คีย์/เพดานของ /coupon
// requires: member-seed (scripts/seed-member-qc.mts) · ฐาน QC เท่านั้น
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-m2b.mts
//
// 🔴 แทน 2 ของรอบนอกเท่านั้น (เหมือน qc-member-m2a): `requireTenant` (คืน Membership จริงจากฐาน) กับ `next/cache`
//    + S12: `SALE_HOOK` จำลองฐานหลุดรอบ `pos.createSale` ตัวจริง (ไม่ตั้ง = เรียกตัวจริงตรง ๆ)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1";
import Module from "node:module";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
process.env.SHARK_AI_MOCK = "1";

let WEB: Any = null;
let webHits = 0;
let SALE_HOOK: ((real: (...a: Any[]) => Promise<Any>, args: Any[]) => Promise<Any>) | null = null;
let posProxy: Any = null;
{
  const M = Module as Any;
  const orig = M._load;
  M._load = function (req: string, ...rest: unknown[]) {
    if (req === "next/cache") return { revalidatePath: () => undefined, revalidateTag: () => undefined, unstable_cache: (f: unknown) => f };
    const real = orig.call(this, req, ...rest);
    if (/(^|\/)core\/context(\.ts)?$/.test(req)) {
      return { ...real, getAuth: async () => WEB, requireTenant: async () => { webHits++; if (!WEB) throw new Error("ยังไม่ได้ตั้งคนกดปุ่ม"); return WEB; } };
    }
    if (/(^|\/)modules\/pos\/service(\.ts)?$/.test(req)) {
      posProxy ??= new Proxy(real, { get: (t: Any, k) => (k === "createSale" ? (...a: Any[]) => (SALE_HOOK ? SALE_HOOK(t.createSale, a) : t.createSale(...a)) : t[k]) });
      return posProxy;
    }
    return real;
  };
}

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const mq = (await import("./member-qc-env.mts" as string)) as { MQC: Any; resolveMemberScope: (p: Any) => Promise<{ tenantId: string; systemId: string; systems: Record<string, string> } | null> };

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, a: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${(typeof a === "string" ? a : JSON.stringify(a) ?? "").slice(0, 1400)}`}`);
};
const TAG = `m2b${Date.now().toString(36)}`;
const cleanup: (() => Promise<unknown>)[] = [];
const shops: string[] = [];
const canon = (v: Any): Any => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" && !(v instanceof Date) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const eq = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

let tenantTables: string[] = [];
const loadTables = async () => {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY 1`;
  tenantTables = rows.map((r) => r.table_name);
};
const purgeTenant = async (tenantId: string) => {
  let pending = [...tenantTables];
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId); } catch { still.push(t); }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
};
/** ทุกแถวของร้านหนึ่ง (ทุกตารางที่มี tenantId · ยกเว้นบันทึก/กันซ้ำของทาง API เอง) — ตาราง → แถว */
const SKIP = new Set(["AuditLog", "ApiIdempotency", "ApiKey", "Membership"]);
const dump = async (tid: string) => {
  const out = new Map<string, Set<string>>();
  for (const t of tenantTables) {
    if (SKIP.has(t)) continue;
    const rows: { r: Any }[] = await prisma.$queryRawUnsafe(`SELECT to_jsonb(x) AS r FROM "${t}" x WHERE "tenantId" = $1`, tid);
    if (rows.length) out.set(t, new Set(rows.map((x) => JSON.stringify(canon(x.r)))));
  }
  return out;
};
/**
 * แถวที่เกิดใหม่/ถูกแก้ระหว่างสองภาพ — เทียบ **ความสัมพันธ์** ของ id ไม่ใช่ค่าดิบ:
 *   id ของแถวที่เกิดในรอบนี้ → `NEW:<ตาราง>` · ของที่ต่างกันโดยธรรมชาติของรอบ (ลูกค้า/การสมัคร) → ชื่อใน `names`
 *   id อื่นทั้งหมด (สาขา ระบบ แพ็กเกจ บัญชีแยกประเภท …) คงค่าดิบ ⇒ บิลที่ลงผิดสาขา/ผิดระบบ/ผิดลูกค้าทำให้เทียบไม่ผ่าน
 * ส่วนเวลาและเลขรันตัดทิ้งเหมือนเดิม
 */
const scrub = (s: string, idName: Map<string, string>) => s
  .replace(/c[a-z0-9]{24}(?![a-z0-9])/g, (id) => idName.get(id) ?? id)
  .replace(/\d{4}-\d{2}-\d{2}T[\d:.+Z]+/g, "TIME")
  .replace(/"(seq|entryNo|usedNo)":\d+/g, '"$1":0')
  .replace(/\d{4,}-\d{2,}(-\d+)?/g, "NO")
  .replace(/"publicToken":"[A-Z0-9]+"/g, '"publicToken":"TOKEN"')
  .replace(/\b09\d{8}\b/g, "PHONE")
  .replace(/"C\d{5}"/g, '"CONTACT"')
  .replace(new RegExp(`${TAG}-\\d+`, "g"), "MEMBERCODE")
  .replace(/ลูกค้า \d+/g, "ลูกค้า");
const delta = (a: Map<string, Set<string>>, b: Map<string, Set<string>>, names: Record<string, string> = {}) => {
  const freshOf = new Map<string, string[]>();
  const idName = new Map<string, string>();
  for (const [t, rows] of b) {
    const old = a.get(t) ?? new Set<string>();
    const oldIds = new Set([...old].map((r) => (JSON.parse(r) as Any).id));
    const fresh = [...rows].filter((r) => !old.has(r));
    if (fresh.length) freshOf.set(t, fresh);
    for (const r of fresh) { const id = (JSON.parse(r) as Any).id; if (typeof id === "string" && !oldIds.has(id)) idName.set(id, `NEW:${t}`); }
  }
  for (const [id, n] of Object.entries(names)) idName.set(id, n);
  return Object.fromEntries([...freshOf].map(([t, rows]) => [t, rows.map((r) => scrub(r, idName)).sort()])) as Record<string, string[]>;
};

console.log(`\n═══ QC M2b · คูปองไม่มีสมาชิก + แพ็กเกจสมาชิก v1 (tag ${TAG}) ═══\n`);
try {
  await loadTables();
  const scope = await mq.resolveMemberScope(prisma);
  if (!scope) throw new Error("ยังไม่ได้ seed ระบบสมาชิก (scripts/seed-member-qc.mts)");
  const T = scope.tenantId;
  const SYS = scope.systemId;
  const tryImport = async (p: string): Promise<Any> => { try { return await import(p); } catch (e) { console.log(`  (ยังไม่มี ${p}: ${e instanceof Error ? e.message.split("\n")[0]!.slice(0, 120) : e})`); return null; } };
  const { MEMBER_OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
  const memberDispatch = ((await import("@/lib/modules/member/api/dispatch")) as Any).dispatch;
  const cpnReg = await tryImport("@/lib/modules/coupon/api/registry");
  const cpnActor = await tryImport("@/lib/modules/coupon/api/actor");
  const cpnCov = await tryImport("@/lib/modules/coupon/api/assistant-coverage");
  const cpnRoute = await tryImport("../src/app/api/v1/coupon/[...path]/route.ts");
  const cpnSpec = await tryImport("../src/app/api/v1/coupon/openapi.json/route.ts");
  const COUPON_OPS: Any[] = cpnReg?.COUPON_OPS ?? [];
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run")) as Any;
  const { mapError } = (await import("@/lib/api/respond")) as Any;
  const access = (await import("@/lib/modules/member/access")) as Any;
  const cov = (await import("@/lib/modules/member/api/assistant-coverage")) as Any;
  const { coverageStatusOf } = (await import("@/lib/api/assistant-coverage")) as Any;
  const ak = (await import("@/lib/api-keys/service")) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes")) as Any;
  const couponActions = (await import("@/lib/modules/coupon/actions")) as Any;
  const subActions = (await import("@/lib/modules/member/subscription-actions")) as Any;
  const sys = (await import("@/lib/modules/system/service")) as Any;
  const acc = (await import("@/lib/modules/account/service")) as Any;
  const gl = (await import("@/lib/modules/account/gl")) as Any;
  const { drainAll } = (await import("@/lib/outbox-consumers")) as Any;
  const memOp = new Map<string, Any>(MEMBER_OPS.map((o: Any) => [o.id, o]));
  const cpnOp = new Map<string, Any>(COUPON_OPS.map((o: Any) => [o.id, o]));

  // ── คน + ร้าน ──
  const userOf = async (email: string) => { const u = await P.user.findFirst({ where: { email } }); if (!u) throw new Error(`ไม่พบผู้ใช้ ${email} — seed ใหม่ก่อน`); return u; };
  const [uOwner, uMgr, uStaff, uNo] = [await userOf(mq.MQC.ownerEmail), await userOf(mq.MQC.managerEmail), await userOf(mq.MQC.staff[0].email), await userOf(mq.MQC.noPermEmail)];
  const join = async (tid: string, u: Any, role: string, unitAccess: string[], permissions: Any = {}) => {
    const m = await P.membership.create({ data: { userId: u.id, tenantId: tid, role, unitAccess, permissions }, include: { tenant: true } });
    return { user: u, active: m, memberships: [m] };
  };
  const mkShop = async (n: string) => { const t = await P.tenant.create({ data: { name: `QC M2b ${n} ${TAG}`, slug: `qc-${TAG}-${n}`, status: "ACTIVE", enabledModules: [] } }); shops.push(t.id); return t.id as string; };
  const mkUnit = async (tid: string, slug: string) => P.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: `สาขา ${slug}`, slug } });
  const as = async (who: Any, fn: () => Promise<Any>) => { WEB = who; try { return { ok: true, v: await fn() }; } catch (e) { return { ok: false, err: e instanceof Error ? e.message : String(e) }; } finally { WEB = null; } };
  const fd = (o: Record<string, Any>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, String(x)); return f; };
  const mkKey = async (tid: string, systemId: string | null, scopes: string[], createdById = uOwner.id) => ({ ...(await ak.createApiKey({ tenantId: tid }, `QC ${TAG}`, { scopes, systemId, createdById })), tid }) as { id: string; rawKey: string };

  let seq = 0;
  const call = async (base: string, fn: (m: string, r: Request, path: string[]) => Promise<Response>, key: { rawKey: string }, method: string, path: string, body?: unknown, idem?: string, headers: Record<string, string> = {}) => {
    const res = await fn(method, new Request(`http://qc.local/api/v1/${base}${path}`, {
      method,
      headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", ...(method === "GET" ? {} : { "idempotency-key": idem ?? `${TAG}-${++seq}` }), ...headers },
      ...(method === "GET" || body === undefined ? {} : { body: JSON.stringify(body) }),
    }), path.split("?")[0]!.split("/").filter(Boolean));
    const j = (await res.json().catch(() => null)) as Any;
    return { status: res.status, data: j?.data, code: j?.error?.code, th: j?.error?.message_th, replay: res.headers.get("Idempotent-Replayed") === "true", raw: j };
  };
  /** REST คูปอง ผ่านไฟล์ route จริงของ Next */
  const cpn = async (key: { rawKey: string }, method: string, path: string, body?: unknown, idem?: string, headers?: Record<string, string>) =>
    cpnRoute ? call("coupon", (m, r, p) => cpnRoute[m](r, { params: Promise.resolve({ path: p }) }), key, method, path, body, idem, headers) : ({ status: 0, data: undefined, code: "no_route" } as Any);
  const mem = async (key: { rawKey: string }, method: string, path: string, body?: unknown, idem?: string) => call("member", (m, r, p) => memberDispatch(m, r, { path: p }), key, method, path, body, idem);
  /** ในนาม "คน" (แอป/คนยืนยันข้อเสนอ) */
  const run = async (op: Any, actor: Any, input: Any, params: Record<string, string>) => {
    if (!op || !actor) return { status: 0, code: "no_op" } as Any;
    const parsed = validateOpInput(op, input);
    if (!parsed.ok) return { status: 422, code: "validation", raw: parsed.details } as Any;
    try { return { status: 200, data: (await runOpAsActor(op, actor, { input: parsed.input, params, requestId: `${TAG}-${++seq}` })).data } as Any; }
    catch (e) { const m = mapError(e); return { status: m.status, code: m.code, raw: m.message_th } as Any; }
  };
  const personCpn = (who: Any, systemId: string, id: string, input: Any = {}, params: Record<string, string> = {}) =>
    run(cpnOp.get(id), cpnActor?.couponPersonActor?.({ tenantId: who.active.tenantId, systemId, userId: who.user.id, keyName: "qc", membership: who.active }), input, params);
  const personMem = (who: Any, systemId: string, id: string, input: Any = {}, params: Record<string, string> = {}) => {
    const a = access.toMemberActor(who.user.id, who.active);
    return run(memOp.get(id), { kind: "user", module: "member", tenantId: who.active.tenantId, systemId, userId: who.user.id, keyName: "qc", scopes: [], membership: { role: a.role, unitAccess: a.unitAccess, permissions: a.permissions }, can: (k: string) => access.hasMemberPerm(a, k) || (k === "member.customer.read" && access.canReadMember(a)), denyMessageTh: "ไม่มีสิทธิ์" }, input, params);
  };
  const auditOf = async (tid: string, action: string, targetType: string, targetId?: string) => P.auditLog.findFirst({ where: { tenantId: tid, action, targetType, targetId: targetId ?? "-" }, orderBy: { createdAt: "desc" } });

  // ร้าน C: เปิดแต่ระบบคูปอง (ไม่มีระบบสมาชิก) · ร้าน D: อีกร้านที่มีคูปอง
  const C = await mkShop("c"); const D = await mkShop("d");
  const [cU1, cU2, dU] = [await mkUnit(C, "c1"), await mkUnit(C, "c2"), await mkUnit(D, "d1")];
  const cS = (await sys.createSystem(C, "COUPON", "คูปอง C")).id as string;
  const cS2 = (await sys.createSystem(C, "COUPON", "คูปอง C สอง")).id as string;
  const cPos = (await sys.createSystem(C, "POS", "POS C")).id as string;
  const dS = (await sys.createSystem(D, "COUPON", "คูปอง D")).id as string;
  const cOwner = await join(C, uOwner, "OWNER", ["*"]);
  const cStaff = await join(C, uStaff, "STAFF", [cU1.id], { "coupon.coupon.toggle": true });
  const cNo = await join(C, uNo, "STAFF", [cU1.id]);
  const dOwner = await join(D, uMgr, "OWNER", ["*"]);
  const W = ["coupon.coupon.create", "coupon.coupon.toggle"];
  const kW = await mkKey(C, cS, W);
  const kR = await mkKey(C, cS, ["member.promo.read"]);
  const kPromo = await mkKey(C, cS, [...W, "member.promo.manage"]);
  const kD = await mkKey(D, dS, W);
  const kFree = await mkKey(C, null, W); // ไม่ผูกระบบ — ต้องบอก X-Shark-System
  const kOther = await mkKey(C, null, ["account.doc.view"]);
  const kMember = await mkKey(T, SYS, expandBundles(["member-admin"]));

  // ═══ S1 ทะเบียน ═══
  const WC: [string, string, string, string, string][] = [
    ["list", "GET", "/coupons", "read", "member.promo.read"],
    ["get", "GET", "/coupons/{id}", "read", "member.promo.read"],
    ["create", "POST", "/coupons", "write", "coupon.coupon.create"],
    ["update", "PATCH", "/coupons/{id}", "write", "coupon.coupon.create"],
    ["toggle", "POST", "/coupons/{id}/toggle", "write", "coupon.coupon.toggle"],
    ["validate", "POST", "/coupons/validate", "read", "member.promo.read"],
  ];
  const WM: [string, string, string, string, string][] = [
    ["plans.list", "GET", "/plans", "read", "member.customer.read"],
    ["plans.create", "POST", "/plans", "write", "member.plan.create"],
    ["plans.toggle", "POST", "/plans/{id}/toggle", "write", "member.plan.update"],
    ["subscriptions.list", "GET", "/subscriptions", "read", "member.customer.read"],
    ["subscriptions.create", "POST", "/members/{id}/subscriptions", "write", "member.subscription.create"],
    ["subscriptions.cancel", "POST", "/subscriptions/{id}/cancel", "danger", "member.subscription.cancel"],
    ["privacy.autoErase.get", "GET", "/privacy/auto-erase", "read", "member.privacy.manage"],
  ];
  const badReg = (want: typeof WC, reg: Map<string, Any>) => want.filter(([id, m, p, k, a]) => { const o = reg.get(id); return !o || o.method !== m || o.path !== p || o.kind !== k || o.action !== a; }).map((w) => w[0]);
  chk("M21.1-S1.1", "ทะเบียนคูปอง 6 op + ทะเบียนสมาชิก +7 op ตรง method/path/ระดับ/คีย์สิทธิ์", !badReg(WC, cpnOp).length && COUPON_OPS.length === 6 && !badReg(WM, memOp).length, { c: badReg(WC, cpnOp), m: badReg(WM, memOp), n: COUPON_OPS.length });
  const undecided = [...WM.map(([id]) => [memOp.get(id), cov.MEMBER_COVERAGE]), ...WC.map(([id]) => [cpnOp.get(id), cpnCov?.COUPON_COVERAGE])].filter(([o, c]: Any) => !o || !c || coverageStatusOf(o, c).kind === "undecided").length;
  const toolNames = new Set(((await import("@/lib/ai/tools")) as Any).toolRegistry().map((t: Any) => t.def.name));
  const deadVia = Object.values(cpnCov?.COUPON_COVERAGE?.via ?? { x: "?" }).filter((n) => !toolNames.has(n));
  chk("M21.1-S1.2", "ทุก op ใหม่ตัดสินเรื่องเลขา/MCP แล้ว · เครื่องมือที่อ้างมีจริง", undecided === 0 && deadVia.length === 0, { undecided, deadVia });
  const spec = cpnSpec ? await (await cpnSpec.GET()).json() : null;
  const fs = await import("node:fs");
  const docC = fs.existsSync("docs/api/COUPON-API.md") ? fs.readFileSync("docs/api/COUPON-API.md", "utf8") : "";
  chk("M21.1-S1.3", "เอกสาร OpenAPI ของ /api/v1/coupon มี op ครบ · อังกฤษล้วน · คู่มือในโฟลเดอร์ docs ตรงกับทะเบียน", !!spec && Object.values(spec.paths as Any).flatMap((x: Any) => Object.keys(x)).length === 6 && !/[ก-๙]/.test(spec.info.description) && docC === (await tryImport("./gen-coupon-api-docs.mts"))?.renderDocs?.(), spec ? Object.keys(spec.paths) : "ไม่มี");

  // ═══ S2 แยกร้าน + คีย์ ═══
  const mkRow = async (tid: string, systemId: string, code: string, data: Any = {}) => P.coupon.create({ data: { tenantId: tid, systemId, code, name: code, type: "FIXED", valueSatang: 1000, ...data } });
  const dRow = await mkRow(D, dS, "DSHOP");
  const cRow = await mkRow(C, cS, "CSHOP");
  const c2Row = await mkRow(C, cS2, "CTWO");
  const snapD = await P.coupon.findUnique({ where: { id: dRow.id } });
  const x2 = [
    await cpn(kW, "GET", `/coupons/${dRow.id}`), await cpn(kW, "PATCH", `/coupons/${dRow.id}`, { name: "ยึด" }), await cpn(kW, "POST", `/coupons/${dRow.id}/toggle`, { active: false }),
    await cpn(kW, "GET", `/coupons/${c2Row.id}`), await cpn(kW, "GET", "/coupons/ไม่มีจริง"),
  ];
  chk("M21.1-S2.1", "คีย์ร้าน C ชี้คูปองของร้าน D / ของระบบคูปองอีกตัว = 404 เหมือน id ที่ไม่มีจริง · แถวไม่ถูกแตะ", x2.every((r) => r.status === 404 && r.th === x2[4]!.th) && eq(await P.coupon.findUnique({ where: { id: dRow.id } }), snapD), x2.map((r) => [r.status, r.th]));
  const h = (id: string) => ({ "x-shark-system": id });
  const x3 = [await cpn(kFree, "GET", "/coupons", undefined, undefined, h(dS)), await cpn(kFree, "GET", "/coupons", undefined, undefined, h("cxxxxxxxxxxxxxxxxxxxxxxxx")), await cpn(kFree, "GET", "/coupons", undefined, undefined, h(cPos)), await cpn(kW, "GET", "/coupons", undefined, undefined, h(dS)), await cpn(kMember, "GET", "/coupons")];
  const okFree = await cpn(kFree, "GET", "/coupons", undefined, undefined, h(cS));
  chk("M21.1-S2.2", "บอก systemId ของร้านอื่น / ที่ไม่มีจริง / ระบบชนิดอื่น / คีย์ของระบบสมาชิก = ปฏิเสธด้วยคำตอบเดียวกัน · ของตัวเอง = ได้", x3.every((r) => r.status === 403 && r.code === "system_mismatch" && r.th === x3[0]!.th) && okFree.status === 200, { x3: x3.map((r) => [r.status, r.code]), okFree: okFree.status });
  const nC = () => P.coupon.count({ where: { OR: [{ tenantId: C }, { tenantId: D }] } });
  const n0 = await nC();
  const body = { code: `NOPE${seq}`, name: "x", type: "FIXED", valueSatang: 100 };
  const x4 = [await cpn(kR, "POST", "/coupons", body), await cpn(kR, "PATCH", `/coupons/${cRow.id}`, { name: "x" }), await cpn(kR, "POST", `/coupons/${cRow.id}/toggle`, { active: false }), await cpn(kOther, "GET", "/coupons", undefined, undefined, h(cS)), await cpn(kOther, "POST", "/coupons", body, undefined, h(cS))];
  const rOk = [await cpn(kR, "GET", "/coupons"), await cpn(kR, "GET", `/coupons/${cRow.id}`), await cpn(kR, "POST", "/coupons/validate", { code: "cshop", amountSatang: 5000 })];
  chk("M21.1-S2.3", "คีย์อ่าน: อ่าน/เช็คส่วนลดได้ แต่สร้าง/แก้/ปิด = 403 · คีย์ของโมดูลอื่นอ่านไม่ได้เลย", x4.every((r) => r.status === 403) && rOk.every((r) => r.status === 200) && (await nC()) === n0 && (await P.coupon.findUnique({ where: { id: cRow.id } })).active === true, { x4: x4.map((r) => r.status), rOk: rOk.map((r) => r.status) });
  const x5 = [await personCpn(cOwner, dS, "list"), await personCpn(cOwner, dS, "get", {}, { id: dRow.id }), await personCpn(cOwner, dS, "create", body), await personCpn(cOwner, dS, "update", { name: "ยึด" }, { id: dRow.id }), await personCpn(cOwner, dS, "toggle", { active: false }, { id: dRow.id }), await personCpn(cOwner, dS, "validate", { code: "DSHOP", amountSatang: 5000 }), await personCpn(cOwner, cPos, "create", body)];
  chk("M21.1-S2.4", "คน (เจ้าของร้าน C) ใช้ systemId คูปองของร้าน D หรือระบบชนิดอื่น = 404 ทุกคำสั่ง · ไม่เกิดแถวใหม่", x5.every((r) => r.status === 404) && (await nC()) === n0, x5.map((r) => [r.status, r.raw]));
  const x6 = [await personCpn(cStaff, cS, "create", body), await personCpn(cNo, cS, "toggle", { active: false }, { id: cRow.id }), await personCpn(cStaff, cS, "update", { name: "x" }, { id: cRow.id })];
  const w6 = await as(cStaff, () => couponActions.createCouponAction({ status: "idle" }, fd({ systemId: cS, code: "NOPE", type: "FIXED", value: 1 })));
  const s6 = await personCpn(cStaff, cS, "toggle", { active: false }, { id: cRow.id });
  chk("M21.1-S2.5", "พนักงานไม่มีคีย์สร้าง/เปิดปิด = 403 เหมือนปุ่มเว็บ · มีคีย์เปิดปิด = ทำได้", x6.every((r) => r.status === 403) && !w6.ok && s6.status === 200 && (await P.coupon.findUnique({ where: { id: cRow.id } })).active === false, { x6: x6.map((r) => r.status), w6, s6 });
  await P.coupon.update({ where: { id: cRow.id }, data: { active: true } });

  // ═══ S3 สร้าง/แก้/เปิดปิด เท่าปุ่มเว็บ ═══
  const cRowOf = async (systemId: string, code: string) => { const r = await P.coupon.findFirst({ where: { systemId, code } }); if (!r) return null; const { id: _i, code: _c, createdAt: _a, updatedAt: _u, ...x } = r; return x; };
  const local = "2027-01-15T09:30";
  const iso = new Date(local).toISOString();
  const forms: [string, Record<string, Any>, Any][] = [
    ["PCT", { type: "PERCENT", name: "ลดยี่สิบ", percent: 20, minSpend: "150.50", maxDiscount: "99.99", usageLimit: 5, perMemberLimit: 2, startAt: local, endAt: local, unitIds: [cU1.id, cU2.id] }, { type: "PERCENT", name: "ลดยี่สิบ", percent: 20, minSpendSatang: 15050, maxDiscountSatang: 9999, usageLimit: 5, perMemberLimit: 2, startAt: iso, endAt: iso, applicableUnitIds: [cU1.id, cU2.id] }],
    ["FIX", { type: "FIXED", name: "", value: "50.25" }, { type: "FIXED", valueSatang: 5025 }],
    ["BARE", { type: "PERCENT", name: "ตรง", percent: 100 }, { type: "PERCENT", name: "ตรง", percent: 100 }],
  ];
  const diff3: Any[] = [];
  for (const [k, form, api] of forms) {
    const w = await as(cOwner, () => couponActions.createCouponAction({ status: "idle" }, fd({ systemId: cS, code: `w-${k}`.toLowerCase(), ...form })));
    const o = await cpn(kW, "POST", "/coupons", { code: `o-${k}`.toLowerCase(), ...api });
    const [wr, or] = [await cRowOf(cS, `W-${k}`), await cRowOf(cS, `O-${k}`)];
    if (k === "FIX") { wr && (wr.name = wr.name.slice(2)); or && (or.name = or.name.slice(2)); }
    if (w.v?.status !== "ok" || o.status !== 200 || !wr || !eq(wr, or)) diff3.push({ k, w, o: o.raw, wr, or });
  }
  chk("M21.1-S3.1", "สร้างคูปอง 3 แบบ: แถวในฐานเท่าปุ่มเว็บทุกช่อง (บาท→สตางค์ · วัน · สาขา · ชื่อว่าง = ใช้โค้ด)", webHits > 0 && diff3.length === 0, diff3);
  const bad3: Any[] = [["ab", { type: "FIXED", valueSatang: 100 }], ["มีไทย", { type: "FIXED", valueSatang: 100 }], ["OKAY1", { type: "PERCENT", percent: 0 }], ["OKAY2", { type: "PERCENT" }], ["OKAY3", { type: "FIXED" }], ["OKAY4", { type: "FIXED", valueSatang: "" }], ["OKAY5", { type: "FIXED", valueSatang: 100, applicableUnitIds: [dU.id] }], ["OKAY6", { type: "FIXED", valueSatang: 100, tenantId: D }], ["o-fix", { type: "FIXED", valueSatang: 100 }]];
  const nb = await nC();
  const rb = []; for (const [code, b] of bad3) rb.push((await cpn(kW, "POST", "/coupons", { code, ...b })).status);
  chk("M21.1-S3.2", "ข้อมูลผิด/โค้ดซ้ำ/สาขาของร้านอื่น/แอบส่ง tenantId = ปฏิเสธ (4xx) ไม่เกิดแถว", rb.every((s) => s === 422 || s === 404 || s === 409) && (await nC()) === nb, rb);
  const i1 = await cpn(kW, "POST", "/coupons", { code: "IDEM1", type: "FIXED", valueSatang: 100 }, `${TAG}-idem`);
  const i2 = await cpn(kW, "POST", "/coupons", { code: "IDEM1", type: "FIXED", valueSatang: 100 }, `${TAG}-idem`);
  const i3 = await cpn(kW, "POST", "/coupons", { code: "IDEM2", type: "FIXED", valueSatang: 100 }, `${TAG}-idem`);
  const i4 = await cpn(kW, "POST", "/coupons", { code: "IDEM3", type: "FIXED", valueSatang: 100 }, "");
  chk("M21.1-S3.3", "ยิงซ้ำรหัสกันซ้ำเดิม = คำตอบเดิม แถวเดียว · เนื้อหาต่าง = 409 · ไม่ส่งรหัส = 400", i1.status === 200 && i2.replay && eq(i1.data, i2.data) && i3.status === 409 && i4.status === 400 && (await P.coupon.count({ where: { systemId: cS, code: { startsWith: "IDEM" } } })) === 1, { i1, i2, i3: i3.status, i4: i4.status });
  // แก้: อ้างอิง = บริการ updateCoupon ผ่าน op เดิมของสมาชิก (เว็บไม่มีปุ่มแก้)
  const patch = { name: "แก้แล้ว", percent: 30, minSpendSatang: null, maxDiscountSatang: 5000, usageLimit: null, perMemberLimit: null, applicableUnitIds: [], startAt: null, endAt: iso, saveToWallet: false, stackWithVoucher: true };
  const tCS = scope.systems.COUPON!;
  const seedPct = { type: "PERCENT" as const, percent: 20, valueSatang: null, minSpendSatang: 100, usageLimit: 3, perMemberLimit: 1 };
  const [eA, eB] = [await mkRow(T, tCS, `${TAG}E`.toUpperCase(), seedPct), await mkRow(C, cS, "EDITME", { ...seedPct, name: `${TAG}E`.toUpperCase() })];
  cleanup.push(() => P.coupon.deleteMany({ where: { systemId: tCS, code: { contains: TAG.toUpperCase() } } }));
  const mU = await mem(kMember, "PATCH", `/coupons/${eA.id}`, patch);
  const oU = await cpn(kW, "PATCH", `/coupons/${eB.id}`, patch);
  const strip = (r: Any) => { const { tenantId: _t, systemId: _s, ...x } = r ?? {}; return x; };
  const badU = [await cpn(kW, "PATCH", `/coupons/${eB.id}`, { percent: null }), await cpn(kW, "PATCH", `/coupons/${eB.id}`, { percent: 101 }), await cpn(kW, "PATCH", `/coupons/${eB.id}`, { code: "NEWCODE" }), await cpn(kW, "PATCH", `/coupons/${eB.id}`, { applicableUnitIds: [dU.id] }), await cpn(kW, "PATCH", `/coupons/${eB.id}`, {})];
  chk("M21.1-S3.4", "แก้คูปอง: แถวเท่าทางเดิม (บริการเดียวกัน) · เปอร์เซ็นต์ว่าง/เกิน · เปลี่ยนโค้ด · สาขาร้านอื่น · ไม่ส่งอะไรเลย = ปฏิเสธ", mU.status === 200 && oU.status === 200 && eq(strip(await cRowOf(tCS, eA.code)), strip(await cRowOf(cS, "EDITME"))) && badU.every((r) => r.status === 422 || r.status === 404) && (await P.coupon.findUnique({ where: { id: eB.id } })).percent === 30, { mU, oU, badU: badU.map((r) => r.status), a: await cRowOf(tCS, eA.code), b: await cRowOf(cS, "EDITME") });
  const [tw, to] = [await mkRow(C, cS, "TW"), await mkRow(C, cS, "TO")];
  await as(cOwner, () => couponActions.toggleCouponAction(fd({ systemId: cS, couponId: tw.id })));
  const to1 = await cpn(kW, "POST", `/coupons/${to.id}/toggle`, { active: false });
  const to2 = await cpn(kW, "POST", `/coupons/${to.id}/toggle`, { active: false });
  const [twR, toR] = [await cRowOf(cS, "TW"), await cRowOf(cS, "TO")];
  chk("M21.1-S3.5", "ปิดคูปอง: แถวเท่าปุ่มเว็บ · สั่งปิดซ้ำยังปิด (ไม่สลับกลับ)", to1.status === 200 && to2.status === 200 && twR.active === false && eq({ ...twR, name: "" }, { ...toR, name: "" }), { to1, twR, toR });
  const auC = await Promise.all([auditOf(C, "coupon.api.create", "Coupon", i1.data?.couponId), auditOf(C, "coupon.api.update", "Coupon", eB.id), auditOf(C, "coupon.api.toggle", "Coupon", to.id)]);
  chk("M21.1-S3.6", "audit ชี้คูปองใบที่ถูกทำ · แก้/ปิดเก็บค่าเดิม+ค่าใหม่ · รู้ว่าคีย์ไหน", auC.every(Boolean) && auC[1]!.after?.previous?.percent === 20 && auC[1]!.after?.current?.percent === 30 && auC[2]!.after?.current?.active === false && auC.every((a) => a.actorType === "API_KEY" && a.actorId === kW.id), auC.map((a) => a?.after));

  // ═══ S4 เช็คส่วนลด ═══
  const past = new Date(Date.now() - 86_400_000), fut = new Date(Date.now() + 86_400_000);
  const pct = (percent: number, d: Any = {}) => ({ type: "PERCENT", percent, valueSatang: null, ...d });
  await mkRow(C, cS, "V-PCT", pct(15)); await mkRow(C, cS, "V-CAP", pct(50, { maxDiscountSatang: 3000 })); await mkRow(C, cS, "V-FIX", { valueSatang: 5000 });
  await mkRow(C, cS, "V-MIN", { minSpendSatang: 10000 }); await mkRow(C, cS, "V-EXP", { endAt: past }); await mkRow(C, cS, "V-SOON", { startAt: fut }); await mkRow(C, cS, "V-FULL", { usageLimit: 2, usedCount: 2 });
  await mkRow(C, cS, "V-OFF", { active: false }); await mkRow(C, cS, "V-UNIT", { applicableUnitIds: [cU1.id] }); const per = await mkRow(C, cS, "V-PER", { perMemberLimit: 1 });
  await P.couponRedemption.create({ data: { tenantId: C, systemId: cS, couponId: per.id, customerId: "cust-used", discountSatang: 1000, status: "REDEEMED" } });
  const cases: [string, number, Any?][] = [["V-PCT", 9999], ["v-pct", 33], ["V-PCT", 0], ["V-CAP", 5000], ["V-CAP", 100000], ["V-FIX", 3000], ["V-FIX", 100000], ["V-MIN", 9999], ["V-MIN", 10000], ["V-EXP", 5000], ["V-SOON", 5000], ["V-FULL", 5000], ["V-OFF", 5000], ["NO-SUCH", 5000], ["DSHOP", 5000], ["V-UNIT", 5000, { u: cU2.id }], ["V-UNIT", 5000, { u: cU1.id }], ["V-PER", 5000], ["V-PER", 5000, { m: "cust-used" }], ["V-PER", 5000, { m: "cust-new" }]];
  const wrong4: Any[] = []; const seen4 = new Set<string>();
  for (const [code, sat, x] of cases) {
    const w = (await as(cNo, () => couponActions.testValidateAction({ status: "idle" }, fd({ systemId: cS, code, amount: sat / 100, memberId: x?.m ?? "", unitId: x?.u ?? "" })))).v;
    const o = await cpn(kR, "POST", "/coupons/validate", { code, amountSatang: sat, ...(x?.m ? { customerId: x.m } : {}), ...(x?.u ? { unitId: x.u } : {}) });
    const [a, b] = [w?.status === "ok" ? { ok: true, d: w.discountSatang, n: w.name, c: w.code } : { ok: false, r: w?.reason }, o.data?.ok ? { ok: true, d: o.data.discountSatang, n: o.data.name, c: o.data.code } : { ok: false, r: o.data?.reason }];
    seen4.add(a.ok ? "OK" : String(a.r));
    if (o.status !== 200 || !eq(a, b) || (!b.ok && !/[ก-๙]/.test(String(o.data?.message_th)))) wrong4.push({ code, sat, a, b, s: o.status });
  }
  chk("M21.1-S4.1", `เช็คส่วนลด ${cases.length} กรณี: ยอด/เหตุผลเท่าปุ่ม "เช็คส่วนลด" ทุกกรณี (% · บาท · ขั้นต่ำ · เพดาน · หมดอายุ · ยังไม่เริ่ม · เต็ม · ปิด · สาขา · ต่อคน)`, wrong4.length === 0 && ["OK", "NOT_FOUND", "INACTIVE", "NOT_STARTED", "EXPIRED", "WRONG_UNIT", "MIN_SPEND", "LIMIT_REACHED", "MEMBER_REQUIRED", "PER_MEMBER_LIMIT"].every((r) => seen4.has(r)), { wrong4, seen: [...seen4] });
  const badV = [await cpn(kR, "POST", "/coupons/validate", { code: "V-FIX" }), await cpn(kR, "POST", "/coupons/validate", { code: "V-FIX", amountSatang: null }), await cpn(kR, "POST", "/coupons/validate", { code: "V-FIX", amountSatang: -1 })];
  chk("M21.1-S4.2", "ไม่บอกยอด / null / ติดลบ = 422 (null ต้องไม่กลายเป็น 0)", badV.every((r) => r.status === 422), badV.map((r) => r.status), "MAJOR");

  // ═══ S5 โค้ดเฉพาะคน ═══
  const secret = await mkRow(C, cS, "SAVE-X7K2QP", { perMemberCode: true, saveToWallet: false, usageLimit: 1, name: "ของคุณลับ" });
  const leak = (r: Any) => JSON.stringify(r.raw ?? r).includes("X7K2QP");
  const l5 = await cpn(kW, "GET", "/coupons");
  const q5 = await cpn(kW, "GET", "/coupons?q=X7K");
  const deny5 = [await cpn(kW, "GET", `/coupons/${secret.id}`), await cpn(kW, "PATCH", `/coupons/${secret.id}`, { name: "แก้" }), await cpn(kW, "POST", `/coupons/${secret.id}/toggle`, { active: false }), await personCpn(cStaff, cS, "get", {}, { id: secret.id }), await personCpn(cStaff, cS, "toggle", { active: false }, { id: secret.id })];
  const l5s = await personCpn(cNo, cS, "list");
  const l5p = await cpn(kPromo, "GET", "/coupons"); const l5o = await personCpn(cOwner, cS, "list");
  chk("M21.1-S5.1", "โค้ดเฉพาะคน: ผู้เรียกไม่มี member.promo.manage ไม่เห็นในรายการ (บอกแค่จำนวนที่ซ่อน · คำค้นไม่เปลี่ยนจำนวน) · เปิด/แก้/ปิด = 404 · แถวไม่เปลี่ยน", l5.status === 200 && !leak(l5) && l5.data?.hiddenPersonal === 1 && !leak(q5) && q5.data?.hiddenPersonal === 1 && q5.data?.total === 0 && !leak(l5s) && deny5.every((r) => r.status === 404 && !leak(r)) && (await P.coupon.findUnique({ where: { id: secret.id } })).active === true, { l5: l5.data?.hiddenPersonal, deny5: deny5.map((r) => r.status) });
  chk("M21.1-S5.2", "มีสิทธิ์จัดการโปรโมชัน (คีย์ที่ถือ scope · เจ้าของร้าน) = เห็นครบ", leak(l5p) && l5p.data?.hiddenPersonal === 0 && leak(l5o) && (await cpn(kPromo, "GET", `/coupons/${secret.id}`)).data?.code === secret.code, { p: l5p.data?.hiddenPersonal });
  const dbC = await P.coupon.findMany({ where: { systemId: cS, perMemberCode: false }, orderBy: [{ active: "desc" }, { createdAt: "desc" }] });
  const off = dbC.filter((c: Any) => !c.active).length;
  const [aOn, aOff, pg] = [await cpn(kR, "GET", "/coupons?activeOnly=true"), await cpn(kR, "GET", "/coupons?activeOnly=false"), await cpn(kR, "GET", "/coupons?take=3&page=2")];
  chk("M21.1-S5.3", "รายการ: ลำดับ/จำนวนเท่าหน้าเว็บ · activeOnly=false = ทั้งหมด (ไม่ใช่เฉพาะที่เปิด) · แบ่งหน้า · ไม่มี tenantId/systemId หลุด", eq(l5.data?.items?.map((c: Any) => c.id), dbC.map((c: Any) => c.id)) && aOn.data?.total === dbC.length - off && off > 0 && aOff.data?.total === dbC.length && eq(pg.data?.items?.map((c: Any) => c.id), dbC.slice(3, 6).map((c: Any) => c.id)) && !JSON.stringify(l5.raw).includes(C) && !JSON.stringify(l5.raw).includes(cS), { n: l5.data?.total, db: dbC.length, on: aOn.data?.total, off: aOff.data?.total });

  // ═══ S6 coupons.* เดิมของสมาชิกไม่เปลี่ยน (คำคาดตายตัว — ข้อนี้เขียวตั้งแต่ก่อนสร้าง) ═══
  const code6 = `${TAG}6`.toUpperCase();
  const m6c = await mem(kMember, "POST", "/coupons", { code: code6, name: "เดิม", type: "PERCENT", percent: 10, maxDiscountSatang: 500 });
  const row6 = await P.coupon.findFirst({ where: { systemId: tCS, code: code6 } });
  const m6l = await mem(kMember, "GET", "/coupons");
  const item6 = m6l.data?.items?.find((c: Any) => c.id === row6?.id);
  const m6t = await mem(kMember, "POST", `/coupons/${row6?.id}/toggle`, { active: false });
  const m6v = await mem(kMember, "POST", "/coupons/validate", { code: code6, amountSatang: 10000 });
  await P.coupon.update({ where: { id: row6.id }, data: { active: true } });
  const m6v2 = await mem(kMember, "POST", "/coupons/validate", { code: code6, amountSatang: 10000 });
  const { tenantId: _t6, systemId: _s6, ...exp6 } = row6;
  chk("M21.1-S6.1", "op `coupons.*` ของระบบสมาชิก: คำตอบเท่าสัญญาเดิมทุกฟิลด์ (สร้าง · รายการ · ปิด · เช็ค)", eq(m6c.data, { ok: true, couponId: row6.id }) && eq(item6, JSON.parse(JSON.stringify(exp6))) && eq(m6t.data, { ok: true, active: false }) && eq(m6v.data, { ok: false, reason: "INACTIVE", message_th: "คูปองถูกปิดใช้งาน" }) && eq(m6v2.data, { ok: true, couponId: row6.id, code: code6, name: "เดิม", discountSatang: 500 }), { m6c: m6c.data, item6, m6t: m6t.data, m6v: m6v.data, m6v2: m6v2.data });

  // ═══ S7 แพ็กเกจ ═══
  const S = await mkShop("s"); const N = await mkShop("n"); // S = ร้านขายแพ็กเกจ (สมาชิก+POS+บัญชี) · N = ร้านอื่น
  const [sU1, sU2, nU] = [await mkUnit(S, "s1"), await mkUnit(S, "s2"), await mkUnit(N, "n1")];
  const mk = async (tid: string, type: string, units: Any[]) => { const s = await sys.createSystem(tid, type, `${type} ${TAG}`); for (const u of units) await sys.linkUnit(tid, s.id, u.id); return s.id as string; };
  const sM = await mk(S, "MEMBER", [sU1, sU2]); const sPos = await mk(S, "POS", [sU1, sU2]); await mk(S, "POINT", [sU1, sU2]);
  const sAcc = (await sys.createSystem(S, "ACCOUNT", "บัญชี")).id as string;
  await acc.saveSettings(S, sAcc, { orgName: "ฟิตเนส จำกัด", taxId: "0105561177639", vatRegistered: true });
  await gl.ensureAccounting({ tenantId: S, systemId: sAcc });
  await P.accountSystemLink.create({ data: { tenantId: S, systemId: sAcc, linkedKind: "POS", linkedId: sPos } });
  const nM = await mk(N, "MEMBER", [nU]);
  const sOwner = await join(S, uOwner, "OWNER", ["*"]);
  const sMgr2 = await join(S, uMgr, "MANAGER", [sU2.id]);
  const sNo = await join(S, uNo, "STAFF", ["*"], { "member.customer.read": true });
  const kS = await mkKey(S, sM, expandBundles(["member-admin"])); const kSop = await mkKey(S, sM, expandBundles(["member-operate"])); const kN = await mkKey(N, nM, expandBundles(["member-admin"]));
  const planRow = async (name: string) => { const r = await P.memberPlan.findFirst({ where: { tenantId: S, name } }); if (!r) return null; const { id: _i, createdAt: _c, name: _n, ...x } = r; return x; };
  const planId = async (name: string, tid = S) => (await P.memberPlan.findFirst({ where: { tenantId: tid, name } }))?.id as string;
  await as(sOwner, () => subActions.createPlanAction(fd({ systemId: sM, name: "เว็บเดือน", price: "599.50", period: "30" })));
  await as(sOwner, () => subActions.createPlanAction(fd({ systemId: sM, name: "เว็บเอง", price: "0", period: "custom", customDays: "7" })));
  const p1 = await mem(kS, "POST", "/plans", { name: "เอพีไอเดือน", priceSatang: 59950, periodDays: 30 }, `${TAG}-plan`);
  const p1r = await mem(kS, "POST", "/plans", { name: "เอพีไอเดือน", priceSatang: 59950, periodDays: 30 }, `${TAG}-plan`);
  await mem(kS, "POST", "/plans", { name: "เอพีไอเอง", priceSatang: 0, periodDays: 7 });
  chk("M21.1-S7.1", "เพิ่มแพ็กเกจ: แถวเท่าปุ่มเว็บ (มีราคา · ฟรี) · ยิงซ้ำไม่เกิดใบที่สอง · audit ชี้แพ็กเกจ", !!(await planRow("เอพีไอเดือน")) && eq(await planRow("เว็บเดือน"), await planRow("เอพีไอเดือน")) && eq(await planRow("เว็บเอง"), await planRow("เอพีไอเอง")) && p1r.replay && (await P.memberPlan.count({ where: { tenantId: S } })) === 4 && !!(await auditOf(S, "member.api.plans.create", "MemberPlan", p1.data?.id)), { p1, w: await planRow("เว็บเดือน") });
  const bad7 = []; for (const b of [{ name: "ก", periodDays: 30 }, { name: "ก", priceSatang: null, periodDays: 30 }, { name: "ก", priceSatang: "", periodDays: 30 }, { name: "ก", priceSatang: -1, periodDays: 30 }, { name: "ก", priceSatang: 10.5, periodDays: 30 }, { name: " ", priceSatang: 1, periodDays: 30 }, { name: "ก", priceSatang: 1, periodDays: 0 }]) bad7.push((await mem(kS, "POST", "/plans", b)).status);
  chk("M21.1-S7.2", "ราคาไม่ส่ง/null/ว่าง/ติดลบ/ทศนิยม · ชื่อว่าง · 0 วัน = 422 (ต้องไม่กลายเป็นแพ็กเกจฟรี)", bad7.every((s) => s === 422) && (await P.memberPlan.count({ where: { tenantId: S } })) === 4, bad7);
  await as(sOwner, async () => subActions.setPlanActiveAction(fd({ systemId: sM, planId: await planId("เว็บเอง"), active: "false" })));
  const t7 = await mem(kS, "POST", `/plans/${await planId("เอพีไอเอง")}/toggle`, { active: false });
  const nPlan = await P.memberPlan.create({ data: { tenantId: N, systemId: nM, name: "ร้านอื่น", priceSatang: 100, periodDays: 30 } });
  const x7 = [await mem(kS, "POST", `/plans/${nPlan.id}/toggle`, { active: false }), await mem(kSop, "POST", `/plans/${await planId("เว็บเดือน")}/toggle`, { active: false }), await mem(kSop, "POST", "/plans", { name: "ก", priceSatang: 1, periodDays: 1 }), await personMem(sNo, sM, "plans.create", { name: "ก", priceSatang: 1, periodDays: 1 }), await personMem(sNo, sM, "plans.toggle", { active: false }, { id: await planId("เว็บเดือน") })];
  chk("M21.1-S7.3", "ปิดขาย: เท่าปุ่มเว็บ · แพ็กเกจร้านอื่น = 404 ไม่ถูกแตะ · ไม่มีสิทธิ์ = 403", t7.status === 200 && eq(await planRow("เว็บเอง"), await planRow("เอพีไอเอง")) && (await planRow("เอพีไอเอง")).active === false && eq(x7.map((r) => r.status), [404, 403, 403, 403, 403]) && (await P.memberPlan.findUnique({ where: { id: nPlan.id } })).active, { t7, x7: x7.map((r) => r.status) });
  const l7 = [await mem(kS, "GET", "/plans"), await mem(kS, "GET", "/plans?activeOnly=true"), await mem(kN, "GET", "/plans"), await personMem(sNo, sM, "plans.list")];
  chk("M21.1-S7.4", "รายการแพ็กเกจ: ทั้งหมด/เฉพาะเปิดขาย · ร้านอื่นเห็นแค่ของตัวเอง", eq(l7.map((r) => r.data?.total), [4, 2, 1, 4]) && !JSON.stringify(l7[0].raw).includes(sM), l7.map((r) => [r.status, r.data?.total]));

  // ═══ S8 สมัคร = รับเงิน ═══
  let cn = 0;
  const mkCust = async (unitId: string | null, tid = S, ms = sM) => (await P.customer.create({ data: { tenantId: tid, memberSystemId: ms, memberCode: `${TAG}-${++cn}`, name: `ลูกค้า ${cn}`, phone: `09${String(Date.now()).slice(-6)}${String(cn).padStart(2, "0")}`, homeUnitId: unitId } })).id as string;
  const plan = await planId("เว็บเดือน"); const freePlan = await planId("เว็บเอง"); await P.memberPlan.update({ where: { id: freePlan }, data: { active: true } });
  const bills = (cid?: string) => P.posSale.findMany({ where: { tenantId: S, sourceModule: "MEMBER", ...(cid ? { memberId: cid } : {}) } });
  const subsOf = (cid: string) => P.memberSubscription.findMany({ where: { tenantId: S, customerId: cid }, orderBy: { createdAt: "asc" } });
  // อุ่นเครื่องหนึ่งบิลก่อน (ผังบัญชี/ตัวนับ/ค่าตั้งแต้มที่สร้างครั้งแรกไม่ปนในการเทียบ)
  await as(sOwner, async () => subActions.subscribeAction(fd({ systemId: sM, customerId: await mkCust(sU1.id), planId: plan }))); await drainAll();
  const cmp: Any[] = [];
  for (const [label, pid, pay, start] of [["เงินสด", plan, "CASH", "2026-12-01"], ["พร้อมเพย์", plan, "PROMPTPAY", ""], ["ฟรี", freePlan, "CASH", ""]] as const) {
    const [cw, co] = [await mkCust(sU1.id), await mkCust(sU1.id)];
    const d0 = await dump(S);
    const w = await as(sOwner, () => subActions.subscribeAction(fd({ systemId: sM, customerId: cw, planId: pid, payMethod: pay, startAt: start })));
    await drainAll(); const d1 = await dump(S);
    const o = await mem(kS, "POST", `/members/${co}/subscriptions`, { planId: pid, payMethod: pay, ...(start ? { startAt: start } : {}) });
    await drainAll(); const d2 = await dump(S);
    const [dw, dop] = [delta(d0, d1, { [cw]: "CUSTOMER" }), delta(d1, d2, { [co]: "CUSTOMER" })];
    const [sw, so] = [(await subsOf(cw))[0], (await subsOf(co))[0]];
    const span = (s: Any) => s && [s.status, s.planId, +s.endAt - +s.startAt, start ? +s.startAt : 0];
    const tables = Object.keys(dw);
    cmp.push({ label, ok: w.ok && o.status === 200 && eq(dw, dop) && eq(span(sw), span(so)) && !!so, tables, bill: o.data?.bill, o: o.raw?.error, w: w.err, diff: Object.keys({ ...dw, ...dop }).filter((t) => !eq(dw[t], dop[t])).map((t) => ({ t, w: dw[t]?.filter((r) => !dop[t]?.includes(r)), o: dop[t]?.filter((r) => !dw[t]?.includes(r)) })) });
  }
  chk("M21.1-S8.1", "สมัครแพ็กเกจ (เงินสด+วันเริ่ม · พร้อมเพย์ · ฟรี): แถวใหม่ทุกตารางของร้านเท่าปุ่มเว็บ — ใบเสร็จ การชำระ สมุดรายวัน คิว ไทม์ไลน์ ฯลฯ", cmp.length === 3 && cmp.every((c) => c.ok), cmp.filter((c) => !c.ok).map((c) => ({ label: c.label, o: c.o, w: c.w, diff: c.diff })));
  chk("M21.1-S8.2", "ตัวเทียบมีเนื้อหาจริง: แพ็กเกจมีราคาเกิดบิล+การชำระ+รายวัน · ฟรีไม่มีบิล · คำตอบบอกบิลที่ออก", ["MemberSubscription", "PosSale", "PosPayment", "AccountJournalEntry", "AccountJournalLine"].every((t) => cmp[0]?.tables.includes(t)) && !cmp[2]?.tables.includes("PosSale") && cmp[0]?.bill?.totalSatang === 59950 && cmp[1]?.bill?.payMethod === "PROMPTPAY" && !!cmp[0]?.bill?.receiptNo && cmp[2]?.bill === null, cmp.map((c) => [c.label, c.tables, c.bill]));
  const cI = await mkCust(sU1.id);
  const [r1, r2] = await Promise.all([1, 2].map(() => mem(kS, "POST", `/members/${cI}/subscriptions`, { planId: plan, payMethod: "CASH" }, `${TAG}-pay`)));
  const r3 = await mem(kS, "POST", `/members/${cI}/subscriptions`, { planId: plan, payMethod: "CASH" }, `${TAG}-pay`);
  await drainAll();
  const bI = await bills(cI); const jI = await P.accountJournalEntry.count({ where: { tenantId: S, refType: "PosSale", refId: { in: bI.map((b: Any) => b.id) } } });
  const allBills = await bills();
  const jOne = await P.accountJournalEntry.count({ where: { tenantId: S, refType: "PosSale", refId: allBills.find((b: Any) => b.memberId !== cI)?.id } });
  chk("M21.1-S8.3", "รหัสกันซ้ำเดิม (พร้อมกัน 2 + ตามอีก 1) = แพ็กเกจ 1 บิล 1 ลงบัญชีครั้งเดียว · ยิงซ้ำตอบของเดิม", [r1, r2].some((r) => r!.status === 200) && r3.status === 200 && r3.replay && (await subsOf(cI)).length === 1 && bI.length === 1 && bI[0].grandTotalSatang === 59950 && jI === jOne && jI > 0, { s: [r1!.status, r2!.status, r3.status], bills: bI.length, jI, jOne });
  const cR = await mkCust(sU1.id);
  const race = await Promise.all([1, 2, 3].map((i) => mem(kS, "POST", `/members/${cR}/subscriptions`, { planId: plan, payMethod: "CASH" }, `${TAG}-race${i}`)));
  chk("M21.1-S8.4", "คนละรหัสพร้อมกัน 3 คำขอ / มีแพ็กเกจอยู่แล้ว = สำเร็จครั้งเดียว บิลเดียว ที่เหลือ 409", race.filter((r) => r.status === 200).length === 1 && race.filter((r) => r.status === 409).length === 2 && (await subsOf(cR)).length === 1 && (await bills(cR)).length === 1, race.map((r) => [r.status, r.th]));
  const cX = await mkCust(sU1.id); const custN = await mkCust(nU.id, N, nM); const bN = (await bills()).length;
  const pB = { planId: plan, payMethod: "CASH" };
  const x8 = [await mem(kS, "POST", `/members/${custN}/subscriptions`, pB), await mem(kS, "POST", `/members/${cX}/subscriptions`, { ...pB, planId: nPlan.id }), await mem(kN, "POST", `/members/${cX}/subscriptions`, pB), await mem(kS, "POST", "/members/ไม่มีจริง/subscriptions", pB)];
  const d8 = [await mem(kSop, "POST", `/members/${cX}/subscriptions`, pB), await personMem(sNo, sM, "subscriptions.create", pB, { id: cX })];
  const w8 = await as(sNo, () => subActions.subscribeAction(fd({ systemId: sM, customerId: cX, planId: plan })));
  const v8 = [await mem(kS, "POST", `/members/${cX}/subscriptions`, { planId: plan }), await mem(kS, "POST", `/members/${cX}/subscriptions`, { ...pB, payMethod: "CARD" }), await mem(kS, "POST", `/members/${cX}/subscriptions`, { ...pB, startAt: "เมื่อวาน" })];
  const u8 = await personMem(sMgr2, sM, "subscriptions.create", pB, { id: cX });
  const totN = (await P.memberSubscription.count({ where: { OR: [{ customerId: { in: [cX, custN] } }, { tenantId: N }] } }));
  chk("M21.1-S8.5", "ลูกค้า/แพ็กเกจของร้านอื่น = 404 · ไม่มีสิทธิ์ = 403 เหมือนเว็บ · วิธีจ่าย/วันผิด = 422 · ผู้จัดการสาขา 2 สมัครให้ลูกค้าสาขา 1 = 404 · ไม่เกิดแพ็กเกจ/บิล", x8.every((r) => r.status === 404) && d8.every((r) => r.status === 403) && !w8.ok && v8.every((r) => r.status === 422) && u8.status === 404 && totN === 0 && (await bills()).length === bN, { x8: x8.map((r) => [r.status, r.th]), d8: d8.map((r) => r.status), w8, v8: v8.map((r) => r.status), u8, totN });
  const off8 = await planId("เอพีไอเอง"); const cM = await mkCust(sU1.id); await P.customer.update({ where: { id: cM }, data: { status: "MERGED" } });
  const y8 = [await mem(kS, "POST", `/members/${cX}/subscriptions`, { ...pB, planId: off8 }), await mem(kS, "POST", `/members/${cM}/subscriptions`, pB)];
  chk("M21.1-S8.6", "แพ็กเกจที่ปิดขาย (จอไม่มีให้เลือก) / สมาชิกที่ถูกรวมไปแล้ว = 409 ไม่เกิดอะไร", y8.every((r) => r.status === 409) && (await subsOf(cX)).length === 0 && (await subsOf(cM)).length === 0, y8.map((r) => [r.status, r.th]));
  // เก็บเงินไม่ได้ (POS บังคับมีกะ แต่ยังไม่เปิด)
  const posSys = await P.appSystem.findUnique({ where: { id: sPos } });
  const wantShift = { ...(posSys.settings ?? {}), pos: { ...((posSys.settings as Any)?.pos ?? {}), shift: { ...((posSys.settings as Any)?.pos?.shift ?? {}), required: { otherSources: true } } } };
  await P.appSystem.update({ where: { id: sPos }, data: { settings: wantShift } });
  const [cF, cFw] = [await mkCust(sU1.id), await mkCust(sU1.id)];
  const f8 = await mem(kS, "POST", `/members/${cF}/subscriptions`, pB, `${TAG}-fail`);
  const fw = await as(sOwner, () => subActions.subscribeAction(fd({ systemId: sM, customerId: cFw, planId: plan })));
  await P.appSystem.update({ where: { id: sPos }, data: { settings: posSys.settings ?? {} } });
  const f8b = await mem(kS, "POST", `/members/${cF}/subscriptions`, pB, `${TAG}-fail2`);
  const sF = await subsOf(cF);
  chk("M21.1-S8.7", "เก็บเงินไม่ผ่าน (ยังไม่เปิดกะ): op ไม่ทิ้งแพ็กเกจที่ใช้งานได้โดยไม่มีบิล · บอกเหตุผลไทย · ลองใหม่หลังแก้ได้บิลเดียว · ปุ่มเว็บเดิมไม่เปลี่ยน (แพ็กเกจค้าง ACTIVE)", f8.status >= 400 && /กะ/.test(String(f8.th)) && f8b.status === 200 && sF.filter((s: Any) => s.status === "ACTIVE").length === 1 && (await bills(cF)).length === 1 && !fw.ok && (await subsOf(cFw))[0]?.status === "ACTIVE" && (await bills(cFw)).length === 0, { f8, f8b: f8b.raw, sF: sF.map((s: Any) => s.status), fw });
  const aS = await auditOf(S, "member.api.subscriptions.create", "MemberSubscription", (await subsOf(cI))[0]?.id);
  chk("M21.1-S8.8", "audit ชี้การสมัครที่เกิด + ลูกค้า + แพ็กเกจ + บิล", !!aS && aS.after?.customerId === cI && aS.after?.planId === plan && aS.after?.saleId === bI[0]?.id, aS?.after);

  // ═══ S9 ยกเลิก ═══
  const [cwC, coC] = [await mkCust(sU1.id), await mkCust(sU1.id)];
  for (const c of [cwC, coC]) await as(sOwner, () => subActions.subscribeAction(fd({ systemId: sM, customerId: c, planId: plan })));
  await drainAll();
  const [idW, idO] = [(await subsOf(cwC))[0]?.id, (await subsOf(coC))[0]?.id];
  const g0 = await dump(S);
  await as(sOwner, () => subActions.cancelSubscriptionAction(fd({ systemId: sM, subId: idW }))); await drainAll();
  const g1 = await dump(S);
  const cB = { confirm: true, reason: "ลูกค้าขอยกเลิก" };
  const n9 = await mem(kS, "POST", `/subscriptions/${idO}/cancel`, { reason: "ไม่ยืนยัน" });
  const st9 = (await subsOf(coC))[0].status;
  const o9 = await mem(kS, "POST", `/subscriptions/${idO}/cancel`, cB, `${TAG}-cx`); await drainAll();
  const g2 = await dump(S);
  const o9r = await mem(kS, "POST", `/subscriptions/${idO}/cancel`, cB, `${TAG}-cx`);
  const o9b = await mem(kS, "POST", `/subscriptions/${idO}/cancel`, cB);
  const aC = await auditOf(S, "member.api.subscriptions.cancel", "MemberSubscription", idO);
  chk("M21.1-S9.1", "ยกเลิก: ไม่ confirm = 409 ยังใช้งาน · ยืนยัน = แถวที่เปลี่ยนทุกตารางเท่าปุ่มเว็บ (สถานะ+เวลา · บิลเดิมไม่ถูกคืนเงิน) · ยิงซ้ำตอบของเดิม · ยกเลิกแล้วสั่งใหม่ = 409 · audit มีเหตุผล", n9.status === 409 && st9 === "ACTIVE" && o9.status === 200 && o9.data?.status === "CANCELLED" && eq(delta(g0, g1, { [idW]: "SUB", [cwC]: "CUSTOMER" }), delta(g1, g2, { [idO]: "SUB", [coC]: "CUSTOMER" })) && Object.keys(delta(g1, g2)).join() === "MemberSubscription" && o9r.replay && o9b.status === 409 && (await bills(coC))[0].status === "PAID" && aC?.after?.reason === cB.reason && aC?.after?.customerId === coC, { n9: n9.status, o9, o9b: o9b.status, dw: delta(g0, g1), dop: delta(g1, g2), aC: aC?.after });
  const live = (await subsOf(cI))[0]?.id;
  const x9 = [await mem(kN, "POST", `/subscriptions/${live}/cancel`, cB), await mem(kS, "POST", "/subscriptions/nope/cancel", cB), await personMem(sMgr2, sM, "subscriptions.cancel", { reason: cB.reason }, { id: live }), await mem(kSop, "POST", `/subscriptions/${live}/cancel`, cB), await personMem(sNo, sM, "subscriptions.cancel", { reason: cB.reason }, { id: live })];
  chk("M21.1-S9.2", "ยกเลิกของร้านอื่น / ไม่มีจริง / ลูกค้านอกสาขา = 404 · ไม่มีสิทธิ์ = 403 · แพ็กเกจยังใช้งาน", eq(x9.map((r) => r.status), [404, 404, 404, 403, 403]) && (await subsOf(cI))[0]?.status === "ACTIVE", x9.map((r) => r.status));

  // ═══ S10 รายการสมัคร ═══
  const c2 = await mkCust(sU2.id); await as(sOwner, () => subActions.subscribeAction(fd({ systemId: sM, customerId: c2, planId: plan })));
  const all = await P.memberSubscription.findMany({ where: { tenantId: S, systemId: sM }, orderBy: { createdAt: "desc" } });
  const l10 = await mem(kS, "GET", "/subscriptions?take=200");
  const unpaid = (await subsOf(cFw))[0]?.id;
  const f10 = [await mem(kS, "GET", `/subscriptions?customerId=${coC}`), await mem(kS, "GET", "/subscriptions?status=CANCELLED"), await mem(kS, "GET", "/subscriptions?take=2&page=2"), await mem(kN, "GET", "/subscriptions")];
  const ids = (r: Any) => (r.data?.items ?? []).map((x: Any) => x.id);
  const it = (id: string) => l10.data?.items?.find((x: Any) => x.id === id);
  const phone = (await P.customer.findUnique({ where: { id: cI } })).phone;
  chk("M21.1-S10.1", "รายการสมัคร: ลำดับเท่าหน้าเว็บ · กรองลูกค้า/สถานะ · แบ่งหน้า · บอกบิล (แพ็กเกจที่ไม่ได้เก็บเงินเห็นชัด) · เบอร์ไม่หลุด · ร้านอื่นว่าง", eq(ids(l10), all.map((s: Any) => s.id)) && eq(ids(f10[0]), [idO]) && f10[1].data?.items?.every((s: Any) => s.status === "CANCELLED") && eq(ids(f10[2]), all.slice(2, 4).map((s: Any) => s.id)) && f10[3].data?.total === 0 && it(live)?.bill?.totalSatang === 59950 && it(unpaid)?.bill === null && it(live)?.plan?.name === "เว็บเดือน" && it(live)?.customer?.id === cI && !JSON.stringify(l10.raw).includes(phone), { n: all.length, got: l10.data?.total, live: it(live) });
  const l10m = await personMem(sMgr2, sM, "subscriptions.list", { take: "200" });
  const probe = await personMem(sMgr2, sM, "subscriptions.list", { customerId: cI });
  chk("M21.1-S10.2", "ผู้จัดการสาขา 2 เห็นเฉพาะลูกค้าของสาขาตน · ถามลูกค้านอกสาขาตรง ๆ = ว่าง", l10m.data?.total === 1 && l10m.data.items[0].customer.id === c2 && probe.data?.total === 0, { t: l10m.data?.total, p: probe.data?.total });

  // ═══ S11 ปีลบอัตโนมัติ ═══
  const priv = (await import("@/lib/modules/member/privacy")) as Any;
  const y0 = await mem(kS, "GET", "/privacy/auto-erase");
  await mem(kS, "PUT", "/privacy/auto-erase", { years: 6, confirm: true, reason: "ทดสอบอ่านค่า" });
  const y1 = await mem(kS, "GET", "/privacy/auto-erase");
  const x11 = [await mem(kSop, "GET", "/privacy/auto-erase"), await personMem(sMgr2, sM, "privacy.autoErase.get"), await mem(kN, "GET", "/privacy/auto-erase")];
  chk("M21.1-S11.1", "อ่านปีลบอัตโนมัติ: ยังไม่ตั้ง = 0 · ตั้งแล้วได้ค่าเดียวกับหน้าเว็บ · ไม่มี member.privacy.manage = 403 · ร้านอื่นเห็นของตัวเอง", eq(y0.data, { years: 0 }) && eq(y1.data, { years: 6 }) && (await priv.getAutoEraseYears({ tenantId: S, systemId: sM })) === 6 && x11[0].status === 403 && x11[1].status === 403 && eq(x11[2].data, { years: 0 }), { y0, y1, x11: x11.map((r) => [r.status, r.data]) });

  // ═══ S12 แก้ตามผู้ตรวจ ═══
  const sub12 = (c: string, body: Any = {}, idem?: string, key = kS) => mem(key, "POST", `/members/${c}/subscriptions`, { planId: plan, payMethod: "CASH", ...body }, idem);
  /** (สถานะของทุกแถวการสมัคร · จำนวนบิล · แพ็กเกจใช้งานที่ไม่มีบิล) ของลูกค้าหนึ่งคน */
  const state = async (c: string) => { const [ss, bs] = [await subsOf(c), await bills(c)]; return { subs: ss.map((x: Any) => x.status), bills: bs.length, naked: ss.filter((x: Any) => x.status === "ACTIVE" && !bs.some((b: Any) => b.sourceId === x.id)).length }; };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** จับล็อกแถวตัวนับใบเสร็จของร้าน S ⇒ createSale ตัวจริงค้างกลางธุรกรรม */
  const holdReceipt = <R,>(ms: number, during: () => Promise<R>) => prisma.$transaction(async (tx: Any) => { await tx.$queryRaw`SELECT 1 AS x FROM "PosReceiptCounter" WHERE "tenantId" = ${S} FOR UPDATE`; const r = await during(); await wait(ms); return r; }, { timeout: 90_000 });
  const openSubOf = async (c: string) => { for (let i = 0; i < 80; i++) { const r = (await subsOf(c))[0]; if (r) return r.id as string; await wait(100); } return ""; };
  const lost = () => Object.assign(new Error("Server has closed the connection."), { code: "P1017" });

  // ข้อ 1 ก — ธุรกรรมบิลหมดเวลาจริง (> 20 วิ)
  const c1 = await mkCust(sU1.id); let p12: Promise<Any> | null = null;
  await holdReceipt(26_000, async () => { p12 = sub12(c1, {}, `${TAG}-slow`); });
  const s1 = await p12!; const st1 = await state(c1);
  const s1b = await sub12(c1, {}, `${TAG}-slow`); const st1b = await state(c1);
  const s1c = await sub12(c1, {}, `${TAG}-slow2`); const st1c = await state(c1);
  chk("M21.1-S12.1", "ธุรกรรมบิลหมดเวลา: ตอบล้มเหลวชัดเจน (ไม่ใช่ไม่รู้ผล) · ไม่มีแพ็กเกจใช้งานที่ไม่มีบิล · ยิงคีย์เดิมไม่เกิดอะไรเพิ่ม · คีย์ใหม่ = แพ็กเกจเดียว บิลเดียว", s1.status === 503 && /ยังไม่ได้เก็บเงิน/.test(String(s1.th)) && eq(st1, { subs: ["CANCELLED"], bills: 0, naked: 0 }) && s1b.status === 503 && eq(st1b, st1) && s1c.status === 200 && eq(st1c, { subs: ["CANCELLED", "ACTIVE"], bills: 1, naked: 0 }), { s1: [s1.status, s1.code, s1.th], st1, s1b: s1b.status, st1b, s1c: [s1c.status, s1c.th], st1c });
  // ข้อ 1 ข — บิล commit แล้วแต่การเชื่อมต่อหลุดก่อนได้คำตอบ
  const c1d = await mkCust(sU1.id); SALE_HOOK = async (real, a) => { await real(...a); throw lost(); };
  const s1d = await sub12(c1d, {}, `${TAG}-lost`); SALE_HOOK = null;
  const s1e = await sub12(c1d, {}, `${TAG}-lost`);
  chk("M21.1-S12.2", "บิลออกแล้วแต่การเชื่อมต่อหลุด: อ่านบิลเจอ ⇒ ตอบสำเร็จพร้อมบิล · ยิงซ้ำได้ของเดิม บิลเดียว", s1d.status === 200 && s1d.data?.bill?.totalSatang === 59950 && s1e.replay && eq(await state(c1d), { subs: ["ACTIVE"], bills: 1, naked: 0 }), { s1d: s1d.raw, st: await state(c1d) });
  // ข้อ 1 ค — ขอล็อก/อ่านบิลไม่ได้จริง ๆ
  const c1f = await mkCust(sU1.id); let free: () => void = () => undefined; let holder: Promise<Any> = Promise.resolve();
  SALE_HOOK = async (_real, a) => {
    let ready: () => void = () => undefined; const got = new Promise<void>((r) => { ready = r; });
    const gate = new Promise<void>((r) => { free = r; });
    holder = prisma.$transaction(async (tx: Any) => { await tx.$queryRaw`SELECT 1 AS x FROM (SELECT pg_advisory_xact_lock(hashtext(${S}::text || ':' || ${a[0].idempotencyKey}::text))) l`; ready(); await gate; }, { timeout: 180_000 });
    await got; throw lost();
  };
  const s1f = await sub12(c1f, {}, `${TAG}-unk`); SALE_HOOK = null; free(); await holder;
  const s1g = await sub12(c1f, {}, `${TAG}-unk`); const s1h = await sub12(c1f, {}, `${TAG}-unk2`);
  const li = (await mem(kS, "GET", `/subscriptions?customerId=${c1f}`)).data?.items?.[0];
  chk("M21.1-S12.3", "ขอล็อกไม่ได้จริง: ตอบ \"ไม่รู้ผล\" ชี้ให้ดูช่อง bill ใน subscriptions.list · คีย์เดิมตอบเดิม · คีย์ใหม่ไม่เก็บเงินซ้ำ · รายการบอกว่าไม่มีบิล", s1f.status === 409 && s1f.code === "idempotency_outcome_unknown" && /subscriptions\.list/.test(String(s1f.th)) && /bill/.test(String(s1f.th)) && s1g.replay && s1h.status === 409 && (await bills(c1f)).length === 0 && li?.status === "ACTIVE" && li?.bill === null, { s1f: [s1f.status, s1f.code, s1f.th], s1h: [s1h.status, s1h.th], li });

  // ข้อ 2 — ระดับที่มีส่วนลดอัตโนมัติ
  const tier = await P.memberTierDef.create({ data: { tenantId: S, systemId: sM, key: `gold${TAG}`, name: "ทอง" } });
  await P.memberTierBenefit.create({ data: { tenantId: S, tierDefId: tier.id, type: "DISCOUNT_PCT", config: { pct: 10 } } });
  const c2t = await mkCust(sU1.id); await P.customer.update({ where: { id: c2t }, data: { tierDefId: tier.id } });
  const t12 = await sub12(c2t);
  chk("M21.1-S12.4", "สมาชิกระดับมีส่วนลด: บอกเหตุเป็นภาษาคน (ไม่มี PAYMENT_MISMATCH) · ไม่มีแพ็กเกจค้าง ไม่มีบิล", t12.status === 422 && /ส่วนลดอัตโนมัติ/.test(String(t12.th)) && !/MISMATCH/.test(JSON.stringify(t12.raw)) && eq(await state(c2t), { subs: ["CANCELLED"], bills: 0, naked: 0 }), { t: [t12.status, t12.th], st: await state(c2t) });

  // ข้อ 3 — ยกเลิกแทรกระหว่างเก็บเงิน
  const c3 = await mkCust(sU1.id); let id3 = "";
  const k3 = `${TAG}-mid`;
  const x3c = await holdReceipt(300, async () => { p12 = sub12(c3); id3 = await openSubOf(c3); await wait(1500); return mem(kS, "POST", `/subscriptions/${id3}/cancel`, cB, k3); });
  const r3c = await p12!; const st3 = await state(c3);
  const again3 = await mem(kS, "POST", `/subscriptions/${id3}/cancel`, cB, k3);
  chk("M21.1-S12.5", "op ยกเลิกแทรกตอนกำลังเก็บเงิน = 409 บอกให้ลองใหม่ · การสมัครสำเร็จมีบิล · ส่งคีย์เดิมอีกครั้งหลังเก็บเงินเสร็จ = ยกเลิกได้", x3c.status === 409 && /กำลังเก็บเงิน/.test(String(x3c.th)) && r3c.status === 200 && r3c.data?.status === "ACTIVE" && eq(st3, { subs: ["ACTIVE"], bills: 1, naked: 0 }) && again3.status === 200, { x3c: [x3c.status, x3c.th], r3c: r3c.data, st3, again3: again3.status });
  const c3g = await mkCust(sU1.id); let gapX: Any = null; // ช่วงก่อนที่การออกบิลจะได้ล็อก
  SALE_HOOK = async (real, a) => { gapX = await mem(kS, "POST", `/subscriptions/${a[0].sourceId}/cancel`, cB); return real(...a); };
  const r3g = await sub12(c3g); SALE_HOOK = null;
  const c3w = await mkCust(sU1.id); // ปุ่มเว็บยังยกเลิกแทรกได้เหมือนเดิม ⇒ คำตอบต้องบอกสถานะจริง
  SALE_HOOK = async (real, a) => { await as(sOwner, () => subActions.cancelSubscriptionAction(fd({ systemId: sM, subId: a[0].sourceId }))); return real(...a); };
  const r3w = await sub12(c3w); SALE_HOOK = null;
  chk("M21.1-S12.6", "ยกเลิกในช่วงก่อนออกบิล = 409 เช่นกัน · ปุ่มเว็บยกเลิกแทรก: คำตอบของการสมัครบอกสถานะจริง (CANCELLED + บิล)", gapX?.status === 409 && r3g.data?.status === "ACTIVE" && r3w.status === 200 && r3w.data?.status === "CANCELLED" && r3w.data?.bill?.totalSatang === 59950, { gapX: [gapX?.status, gapX?.th], r3g: r3g.data?.status, r3w: r3w.data });
  await P.memberSubscription.updateMany({ where: { customerId: { in: [cFw, c1f] } }, data: { createdAt: new Date(Date.now() - 3_600_000) } });
  const old3 = [await mem(kS, "POST", `/subscriptions/${unpaid}/cancel`, cB), await mem(kS, "POST", `/subscriptions/${li?.id}/cancel`, cB)];
  chk("M21.1-S12.7", "แพ็กเกจค้างไม่มีบิลที่เก่าแล้ว ยังยกเลิกได้", old3.every((r) => r.status === 200), old3.map((r) => [r.status, r.th]));

  // ข้อ 4 — audit ของเงิน
  const sOk = (await subsOf(c1)).find((x: Any) => x.status === "ACTIVE"); const aOk = (await auditOf(S, "member.api.subscriptions.create", "MemberSubscription", sOk?.id))?.after;
  chk("M21.1-S12.8", "audit ทางสำเร็จ: ราคา วิธีจ่าย ยอดบิล วันเริ่ม/สิ้นสุด บิล", aOk?.priceSatang === 59950 && aOk?.payMethod === "CASH" && aOk?.totalSatang === 59950 && aOk?.startAt === sOk?.startAt.toISOString() && aOk?.endAt === sOk?.endAt.toISOString() && aOk?.saleId === s1c.data?.bill?.saleId, aOk);
  const failRows = await Promise.all([[cF, /กะ/], [c1, /ยังไม่ได้เก็บเงิน/], [c2t, /ส่วนลดอัตโนมัติ/]].map(async ([c, re]: Any) => { const x = (await subsOf(c)).find((y: Any) => y.status === "CANCELLED"); const a = await P.auditLog.findMany({ where: { tenantId: S, targetType: "MemberSubscription", targetId: x?.id ?? "-" } }); const f = a[0]?.after; return { ok: a.length === 1 && a[0].actorId === kS.id && a[0].actorType === "API_KEY" && f?.outcome === "CANCELLED" && f?.customerId === c && f?.planId === plan && f?.priceSatang === 59950 && f?.payMethod === "CASH" && f?.saleId === null && re.test(String(f?.reason)) && !!f?.requestId, a: a.map((y: Any) => [y.action, y.after]) }; }));
  chk("M21.1-S12.9", "audit ทางชดเชย (กะยังไม่เปิด · บิลหมดเวลา · ส่วนลดระดับ): ชี้การสมัครที่ถูกยกเลิก พร้อมเหตุผล ราคา ใครสั่ง", failRows.every((f) => f.ok), failRows);

  // ข้อ 5 — สาขาของบิล
  const c5 = await mkCust(sU1.id); const u5 = await sub12(c5, { unitId: sU2.id }); const b5 = (await bills(c5))[0];
  const pay5 = b5 ? await P.posPayment.findMany({ where: { saleId: b5.id } }) : [];
  const c5m = await mkCust(sU2.id); const m5 = await personMem(sMgr2, sM, "subscriptions.create", { ...pB, unitId: sU2.id }, { id: c5m });
  const c5n = await mkCust(sU1.id); await sub12(c5n); const b5n = (await bills(c5n))[0];
  chk("M21.1-S12.10", "ระบุสาขา = บิลและการชำระลงสาขานั้น (ระบบ POS ลูกค้า การสมัคร ชี้ถูกตัว) · ผู้จัดการสาขา 2 ขายลงสาขาตน · ไม่ส่ง = สาขาเดิมเหมือนปุ่มเว็บ", u5.status === 200 && b5?.unitId === sU2.id && b5?.systemId === sPos && b5?.memberId === c5 && b5?.sourceId === u5.data?.id && pay5.length === 1 && pay5[0].unitId === sU2.id && m5.status === 200 && (await bills(c5m))[0]?.unitId === sU2.id && b5n?.unitId === sU1.id, { u5: u5.raw?.error ?? u5.status, b5: b5?.unitId, m5, b5n: b5n?.unitId });
  const uX = await mkUnit(S, "s3"); const uP = await mkUnit(S, "s4"); await sys.linkUnit(S, sM, uP.id); // s3 = ไม่ผูกระบบสมาชิก · s4 = ผูกแต่ไม่มี POS
  const c5x = await mkCust(sU2.id); const n5 = (await bills()).length;
  const x5u = [await sub12(c5x, { unitId: nU.id }), await sub12(c5x, { unitId: "ไม่มีจริง" }), await personMem(sMgr2, sM, "subscriptions.create", { ...pB, unitId: sU1.id }, { id: c5x }), await sub12(c5x, { unitId: uP.id }), await sub12(c5x, { unitId: uX.id })];
  chk("M21.1-S12.11", "สาขาร้านอื่น/ไม่มีจริง/นอกขอบเขตของผู้เรียก = 404 คำตอบเดียวกัน · สาขาไม่มี POS/ไม่ผูกระบบสมาชิก = 422 · ไม่เกิดแพ็กเกจหรือบิล", eq(x5u.map((r) => r.status), [404, 404, 404, 422, 422]) && x5u[0]!.th === x5u[1]!.th && x5u[2]!.raw === x5u[0]!.th && (await subsOf(c5x)).length === 0 && (await bills()).length === n5, x5u.map((r) => [r.status, r.th ?? r.raw]));

  // ข้อ 6 · 7
  const c6 = await mkCust(sU1.id); await P.customer.update({ where: { id: c6 }, data: { status: "CLOSED" } });
  const r6 = await sub12(c6);
  chk("M21.1-S12.12", "สมาชิกที่ปิดบัญชี/ถูกลบข้อมูลแล้ว = 409 พร้อมเหตุผล ไม่เกิดอะไร", r6.status === 409 && /ปิด/.test(String(r6.th)) && (await subsOf(c6)).length === 0, [r6.status, r6.th]);
  const c7 = await mkCust(sU1.id); const r7 = await sub12(c7, { startAt: "2020-01-01" }); const n7 = (await subsOf(c7)).length;
  const r7b = await sub12(c7, { startAt: new Date(Date.now() - 5 * 86_400_000).toISOString() });
  chk("M21.1-S12.13", "เริ่มย้อนหลังจนหมดอายุไปแล้ว = 422 บอกวิธีแก้ ไม่เกิดอะไร · ย้อนหลังที่ยังไม่หมดอายุ = ทำได้เหมือนเดิม", r7.status === 422 && /startAt/.test(String(r7.th)) && n7 === 0 && r7b.status === 200, [r7.status, r7.th, n7, r7b.status]);

  // ร้านมีสมาชิกแต่ไม่มี POS (ร้าน N)
  const cNp = await mkCust(nU.id, N, nM); const np = await sub12(cNp, { planId: nPlan.id }, undefined, kN);
  const npX = await mem(kN, "POST", `/subscriptions/${np.data?.id}/cancel`, cB);
  chk("M21.1-S12.14", "ร้านไม่มี POS: สมัครได้ คำตอบบอกว่าไม่มีบิล (bill = null) ไม่เกิดบิล · audit ไม่อ้างยอดบิล · ยกเลิกได้ทันที", np.status === 200 && np.data?.status === "ACTIVE" && np.data?.bill === null && (await P.posSale.count({ where: { tenantId: N } })) === 0 && (await auditOf(N, "member.api.subscriptions.create", "MemberSubscription", np.data?.id))?.after?.totalSatang === null && npX.status === 200, { np: np.raw, npX: npX.status });

  // ข้อ 8 · คีย์ของ /coupon
  const [kRev, kExp, kRate] = [await mkKey(C, cS, W), await mkKey(C, cS, W), await mkKey(C, cS, ["member.promo.read"])];
  await P.apiKey.update({ where: { id: kRev.id }, data: { revokedAt: new Date() } }); await P.apiKey.update({ where: { id: kExp.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  const nK = await nC(); const deadBody = { code: "DEADKEY", type: "FIXED", valueSatang: 100 };
  const dead = []; for (const k of [{ rawKey: "" }, { rawKey: "shark_nope" }, kRev, kExp]) dead.push(await cpn(k, "GET", "/coupons"), await cpn(k, "POST", "/coupons", deadBody), await cpn(k, "POST", "/coupons/validate", { code: "V-FIX", amountSatang: 1 }));
  chk("M21.1-S12.15", "/coupon: ไม่มีคีย์ / คีย์มั่ว / คีย์ถอนแล้ว / คีย์หมดอายุ = 401 ทั้งอ่าน เขียน เช็คส่วนลด · ไม่เกิดแถว", dead.length === 12 && dead.every((r) => r.status === 401) && (await nC()) === nK, dead.map((r) => [r.status, r.code]));
  const rate: number[] = []; for (let i = 0; i < 31; i++) rate.push((await cpn(kRate, "POST", "/coupons/validate", { code: `GUESS${i}`, amountSatang: 100 })).status);
  chk("M21.1-S12.16", "เช็คส่วนลดใช้เพดานเข้ม 30 ครั้ง/นาที (กันเดาโค้ด) · อ่านรายการยังใช้เพดานปกติ", cpnOp.get("validate")?.rate === "report" && rate.slice(0, 29).every((x) => x === 200) && rate.includes(429) && (await cpn(kRate, "GET", "/coupons")).status === 200, rate);
  // ข้อ 9
  const sums = [memOp.get("subscriptions.create"), cpnOp.get("create"), cpnOp.get("update")].map((o: Any) => o?.summary ?? "");
  chk("M21.1-S12.17", "คู่มือของ op ที่แตะเงินบอกว่าคำตอบล้มถูกจำไว้กับรหัสกันซ้ำ 24 ชม. ต้องใช้รหัสใหม่", sums.every((x) => /24 hours/.test(x) && /new Idempotency-Key/.test(x)) && /`?unitId`?/.test(JSON.stringify((await import("zod")).z.toJSONSchema(memOp.get("subscriptions.create").input, { unrepresentable: "any" } as Any))), sums, "MAJOR");
  void dOwner;
} catch (e) {
  console.error(e);
  chk("M21.1-FATAL", "ข้อสอบรันจบ", false, e instanceof Error ? `${e.message}` : String(e));
} finally {
  for (const f of cleanup.reverse()) await f().catch((e) => console.log("  ⚠️ เก็บกวาดไม่สำเร็จ", e instanceof Error ? e.message.slice(0, 160) : e));
  for (const s of shops) await purgeTenant(s).catch(() => null);
  await P.apiKey.deleteMany({ where: { name: `QC ${TAG}` } }).catch(() => null);
  const left = await prisma.tenant.count({ where: { slug: { startsWith: `qc-${TAG}` } } }).catch(() => -1);
  if (left) console.log(`  ⚠️ ร้านทดสอบค้าง ${left}`);
  const passed = cks.filter((c) => c.ok).length;
  const findings = cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev }));
  console.log(`\nผ่าน ${passed}/${cks.length}${findings.length ? ` · ตก ${findings.map((f) => f.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed, findings })}`);
  await prisma.$disconnect();
  process.exit(findings.length ? 1 : 0);
}
