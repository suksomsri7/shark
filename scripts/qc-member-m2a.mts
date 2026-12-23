// QC — native + API/MCP · ใบ M2a ของระบบสมาชิก: คำสั่งที่ขาด 16 ตัว (ไม่แตะเงิน)
//
//   รหัสข้อสอบขึ้นต้น M20.1 (= ใบ M2a ของโครงการ native · รูป `M<x>.<y>-S` ตามด่าน M1.11-S1.1/F13.7)
//   ทุก op: ผลเท่าปุ่มเว็บ (เรียก server action ตัวจริง เทียบแถวในฐาน) · สิทธิ์ถูก/ผิด · ข้ามร้าน = ไม่พบ ·
//           ยิงซ้ำด้วย Idempotency-Key เดิมไม่เกิดแถวซ้ำ (op เขียน) · ลง audit
//   S1 ทะเบียน · S2 แท็กหลายคน · S3 มุมมอง · S4 กฎแต้ม · S5 journey · S6 รีวิว · S7 ฟิลด์ · S8 PDPA · S9 สมุดแต้มทั้งร้าน · S10 ลิงก์สมัคร
//   S11 รอบแก้ตามผู้ตรวจอิสระ: เป้าหมายใน audit · dryRun จำกัดสาขา/ข้อมูลอ่อนไหว · สรุปรีวิวเฉพาะคนเห็นทั้งร้าน · มุมมองส่วนตัวกับคีย์ · ธงตัดคำค้น · ลบกฎชนกัน · ร่างคำตอบกันซ้ำ
// requires: member-seed (scripts/seed-member-qc.mts) · ฐาน QC เท่านั้น
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-m2a.mts
//
// 🔴 server action ต้องมี session/คำขอของ Next ⇒ แทน 2 ของรอบนอกเท่านั้น: `requireTenant` (คืน Membership จริงจากฐาน)
//    กับ `next/cache` — ด่านสิทธิ์ · การตรวจร้าน · บริการ ข้างใน action เป็นตัวจริงทุกบรรทัด
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1";
import Module from "node:module";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
process.env.SHARK_AI_MOCK = "1";

let WEB: Any = null; // Auth ของคนที่ "กดปุ่มเว็บ" ตอนนี้
let webHits = 0;
{
  const M = Module as Any;
  const orig = M._load;
  M._load = function (req: string, ...rest: unknown[]) {
    if (req === "next/cache") return { revalidatePath: () => undefined, revalidateTag: () => undefined, unstable_cache: (f: unknown) => f };
    const real = orig.call(this, req, ...rest);
    if (/(^|\/)core\/context(\.ts)?$/.test(req)) {
      return { ...real, getAuth: async () => WEB, requireTenant: async () => { webHits++; if (!WEB) throw new Error("ยังไม่ได้ตั้งคนกดปุ่ม"); return WEB; } };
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
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — act ${(typeof a === "string" ? a : JSON.stringify(a) ?? "").slice(0, 900)}`}`);
};
const TAG = `m2a${Date.now().toString(36)}`;
const cleanup: (() => Promise<unknown>)[] = [];
let shopB = "";
/** เทียบเนื้อหาโดยไม่สนลำดับคีย์ (คำตอบที่ตอบซ้ำผ่าน jsonb ของฐาน ⇒ ลำดับคีย์เปลี่ยนได้) */
const canon = (v: Any): Any => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" && !(v instanceof Date) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
const eq = (a: unknown, b: unknown) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

const purgeTenant = async (tenantId: string) => {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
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

console.log(`\n═══ QC M2a · คำสั่งที่ขาดของระบบสมาชิก (tag ${TAG}) ═══\n`);
try {
  const scope = await mq.resolveMemberScope(prisma);
  if (!scope) throw new Error("ยังไม่ได้ seed ระบบสมาชิก (scripts/seed-member-qc.mts)");
  const T = scope.tenantId;
  const SYS = scope.systemId;
  const POINT = scope.systems.POINT!;
  const { MEMBER_OPS: OPS } = (await import("@/lib/modules/member/api/registry")) as Any;
  const { dispatch } = (await import("@/lib/modules/member/api/dispatch")) as Any;
  const { runOpAsActor, validateOpInput } = (await import("@/lib/api/run")) as Any;
  const { mapError } = (await import("@/lib/api/respond")) as Any;
  const access = (await import("@/lib/modules/member/access")) as Any;
  const cov = (await import("@/lib/modules/member/api/assistant-coverage")) as Any;
  const { coverageStatusOf } = (await import("@/lib/api/assistant-coverage")) as Any;
  const ak = (await import("@/lib/api-keys/service")) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes")) as Any;
  const { maskPhone } = (await import("@/lib/modules/member/profile")) as Any;
  const opById = new Map<string, Any>(OPS.map((o: Any) => [o.id, o]));

  // ── คน ──
  const userOf = async (email: string) => {
    const u = await P.user.findFirst({ where: { email } });
    const m = u && (await P.membership.findFirst({ where: { userId: u.id, tenantId: T }, include: { tenant: true } }));
    if (!u || !m) throw new Error(`ไม่พบผู้ใช้ ${email} — seed ใหม่ก่อน`);
    return { user: u, active: m, memberships: [m] };
  };
  const staff = (k: string) => mq.MQC.staff.find((s: Any) => s.key === k).email as string;
  const owner = await userOf(mq.MQC.ownerEmail);
  const mgr = await userOf(mq.MQC.managerEmail);
  const thana = await userOf(staff("thana"));
  const kata = await userOf(staff("kata"));
  const noperm = await userOf(mq.MQC.noPermEmail);
  const withPerm = (a: Any, permissions: Record<string, boolean>) => ({ ...a, active: { ...a.active, permissions: { ...(a.active.permissions ?? {}), ...permissions } } });
  const as = async (who: Any, fn: () => Promise<Any>) => { WEB = who; try { return await fn(); } finally { WEB = null; } };

  // ── ร้าน B (คนละร้าน) ──
  const patong = await P.businessUnit.findFirst({ where: { tenantId: T, slug: "patong" } });
  const kataU = await P.businessUnit.findFirst({ where: { tenantId: T, slug: "kata" } });
  shopB = (await P.tenant.create({ data: { name: `QC M2a ร้าน B ${TAG}`, slug: `qc-${TAG}`, status: "ACTIVE", enabledModules: [] } })).id;
  const unitB = await P.businessUnit.create({ data: { tenantId: shopB, type: patong.type, name: "สาขา B", slug: "b" } });
  const sysB: Record<string, string> = {};
  for (const t of ["MEMBER", "POINT"]) {
    sysB[t] = (await P.appSystem.create({ data: { tenantId: shopB, type: t, name: `${t} B` } })).id;
    await P.appSystemUnit.create({ data: { tenantId: shopB, systemId: sysB[t], unitId: unitB.id, type: t } });
  }
  const custB = await P.customer.create({ data: { tenantId: shopB, memberSystemId: sysB.MEMBER, memberCode: "B-0001", name: "ลูกค้าร้านบี", phone: "0899999999", tags: ["เดิม"], homeUnitId: unitB.id } });

  // ── คีย์ API ──
  const mkKey = async (tid: string, sys: string, bundle: string, createdById: string | null) => {
    const k = await ak.createApiKey({ tenantId: tid }, `QC ${TAG} ${bundle}`, { scopes: expandBundles([bundle]), systemId: sys });
    await P.apiKey.update({ where: { id: k.id }, data: { createdById } });
    cleanup.push(async () => { await P.apiIdempotency.deleteMany({ where: { keyId: k.id } }); await P.apiKey.deleteMany({ where: { id: k.id } }); });
    return k as { id: string; rawKey: string };
  };
  const kAdmin = await mkKey(T, SYS, "member-admin", owner.user.id);
  const kAnon = await mkKey(T, SYS, "member-admin", null);
  const kOper = await mkKey(T, SYS, "member-operate", owner.user.id);
  const kRead = await mkKey(T, SYS, "member-read", owner.user.id);
  const kB = await mkKey(shopB, sysB.MEMBER!, "member-admin", owner.user.id); // ผู้สร้างคนเดียวกับร้านนี้โดยตั้งใจ — ตัวกันข้ามร้านต้องเป็นร้าน/ระบบ ไม่ใช่ตัวคน

  let seq = 0;
  /** REST ในโปรเซส: ผ่าน dispatch ตัวจริง (คีย์ → scope → schema → กันซ้ำ → audit) */
  const rest = async (key: { rawKey: string }, method: string, path: string, body?: unknown, idem?: string) => {
    const url = `http://qc.local/api/v1/member${path}`;
    const res: Response = await dispatch(method, new Request(url, {
      method,
      headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json", ...(method === "GET" ? {} : { "idempotency-key": idem ?? `${TAG}-${++seq}` }) },
      ...(method === "GET" || body === undefined ? {} : { body: JSON.stringify(body) }),
    }), { path: path.split("?")[0]!.split("/").filter(Boolean) });
    const j = (await res.json().catch(() => null)) as Any;
    return { status: res.status, data: j?.data, code: j?.error?.code, replay: res.headers.get("Idempotent-Replayed") === "true", raw: j };
  };
  /** ในนาม "คน" (แอป/คนยืนยันข้อเสนอ): สิทธิ์ = Membership จริง · คืน { status, data } เหมือน REST */
  const person = async (who: Any, opId: string, input: Any = {}, params: Record<string, string> = {}) => {
    const op = opById.get(opId);
    if (!op) return { status: 0, data: undefined, code: "no_op" } as Any;
    const actor = access.toMemberActor(who.user.id, who.active);
    const parsed = validateOpInput(op, input);
    if (!parsed.ok) return { status: 422, code: "validation", data: undefined, raw: parsed.details } as Any;
    try {
      const env = await runOpAsActor(op, {
        kind: "user", module: "member", tenantId: T, systemId: SYS, userId: who.user.id, keyName: "qc", scopes: [],
        membership: { role: actor.role, unitAccess: actor.unitAccess, permissions: actor.permissions },
        can: (a: string) => access.hasMemberPerm(actor, a) || (a === "member.customer.read" && access.canReadMember(actor)),
        denyMessageTh: "ไม่มีสิทธิ์",
      }, { input: parsed.input, params, requestId: `${TAG}-${++seq}` });
      return { status: 200, data: env.data } as Any;
    } catch (e) {
      const m = mapError(e);
      return { status: m.status, code: m.code, data: undefined, raw: m.message_th } as Any;
    }
  };
  const audits = (opId: string) => P.auditLog.count({ where: { tenantId: T, action: `member.api.${opId}` } });

  // ═══ S1 ทะเบียน ═══
  const WANT: [string, string, string, string, string][] = [
    ["members.bulkSetTags", "POST", "/members/tags", "write", "member.customer.update"],
    ["members.views.list", "GET", "/members/views", "read", "member.customer.read"],
    ["members.views.create", "POST", "/members/views", "write", "member.customer.read"],
    ["members.views.delete", "DELETE", "/members/views/{id}", "write", "member.customer.read"],
    ["members.joinLink", "GET", "/members/join-link", "read", "member.customer.read"],
    ["points.rules.delete", "DELETE", "/points/rules/{id}", "danger", "member.settings.manage"],
    ["points.ledger.shop", "GET", "/points/ledger", "read", "member.point.read"],
    ["journeys.duplicate", "POST", "/journeys/{id}/duplicate", "write", "member.promo.manage"],
    ["journeys.dryRun", "POST", "/journeys/dry-run", "read", "member.promo.manage"],
    ["reviews.draftReply", "POST", "/reviews/{id}/draft-reply", "write", "member.review.reply"],
    ["reviews.unhide", "POST", "/reviews/{id}/unhide", "write", "member.review.reply"],
    ["reviews.summary.refresh", "POST", "/reviews/summary/refresh", "write", "member.review.reply"],
    ["fields.restore", "POST", "/fields/{id}/restore", "write", "member.settings.manage"],
    ["fields.templates.preview", "GET", "/fields/templates/{key}/preview", "read", "member.settings.manage"],
    ["privacy.sensitive.reset", "DELETE", "/privacy/sensitive/{id}", "danger", "member.privacy.manage"],
    ["privacy.autoErase.set", "PUT", "/privacy/auto-erase", "danger", "member.privacy.manage"],
  ];
  const badReg = WANT.filter(([id, m, p, k, a]) => { const o = opById.get(id); return !o || o.method !== m || o.path !== p || o.kind !== k || o.action !== a; }).map((w) => w[0]);
  chk("M20.1-S1.1", `ทะเบียนมี op ใหม่ ${WANT.length} ตัว ตรง method/path/ระดับ/คีย์สิทธิ์`, badReg.length === 0, badReg.join(","));
  const undecided = WANT.filter(([id]) => { const o = opById.get(id); return !o || coverageStatusOf(o, cov.MEMBER_COVERAGE).kind === "undecided"; }).map((w) => w[0]);
  chk("M20.1-S1.2", "ทุก op ใหม่ตัดสินเรื่องเลขา/MCP แล้ว (tool หรือเหตุผล)", undecided.length === 0, undecided.join(","));
  // ไม่มีสิทธิ์: คีย์อ่านอย่างเดียวยิง op เขียน/อันตรายของใบนี้ไม่ได้สักตัว · คนไม่มีคีย์สมาชิกเลยทำไม่ได้สักตัว
  const body = (id: string) => (opById.get(id)?.kind === "danger" ? { confirm: true, reason: "ทดสอบสิทธิ์ QC" } : {});
  const extra: Record<string, Any> = { "members.bulkSetTags": { customerIds: ["x"], add: ["x"] }, "members.views.create": { name: "x" }, "privacy.autoErase.set": { years: 3 }, "journeys.dryRun": { journeyId: "x" } };
  const leakRead: string[] = [];
  for (const [id, m, p, k] of WANT) {
    if (k === "read" && !["journeys.dryRun", "fields.templates.preview"].includes(id)) continue;
    const r = await rest(kRead, m, p.replace("{id}", "x").replace("{key}", "diving"), { ...body(id), ...(extra[id] ?? {}) });
    if (r.status !== 403) leakRead.push(`${id}:${r.status}`);
  }
  chk("M20.1-S1.3", "คีย์ member-read: op เขียน/อันตราย/อ่านระดับจัดการของใบนี้ = 403 ทุกตัว (รวมมุมมองที่ใช้คีย์สิทธิ์ระดับอ่าน)", leakRead.length === 0, leakRead.join(","));
  const leakNo: string[] = [];
  for (const [id] of WANT) {
    const r = await person(noperm, id, { ...(body(id) as Any).reason ? { reason: "ทดสอบสิทธิ์ QC" } : {}, ...(extra[id] ?? {}) }, { id: "x", key: "diving" });
    if (r.status !== 403) leakNo.push(`${id}:${r.status}`);
  }
  chk("M20.1-S1.4", "พนักงานที่ไม่มีคีย์สมาชิกเลย = 403 ทุก op ใหม่", leakNo.length === 0, leakNo.join(","));

  // ═══ S2 แท็กหลายคน (A002) ═══
  const actions = {
    list: (await import("@/lib/modules/member/members-list-actions")) as Any,
    members: (await import("@/lib/modules/member/members-actions")) as Any,
    points: (await import("@/lib/modules/point/points-actions")) as Any,
    journeys: (await import("@/lib/modules/member/journeys-actions")) as Any,
    reviews: (await import("@/lib/modules/member/reviews-actions")) as Any,
    fields: (await import("@/lib/modules/member/fields-actions")) as Any,
    privacy: (await import("@/lib/modules/member/privacy-actions")) as Any,
  };
  const mkCust = async (n: number, unitId: string, tags: string[]) => {
    const phone = `08${String(Date.now()).slice(-6)}${String(n).padStart(2, "0")}`;
    const c = await P.customer.create({ data: { tenantId: T, memberSystemId: SYS, memberCode: `${TAG}-${n}`, name: `คิวซี ${TAG} ${n}`, phone, tags, homeUnitId: unitId } });
    cleanup.push(async () => { await P.pointLedger.deleteMany({ where: { customerId: c.id } }); await P.memberReview.deleteMany({ where: { customerId: c.id } }); await P.customer.deleteMany({ where: { id: c.id } }); });
    return c;
  };
  const c1 = await mkCust(1, patong.id, ["เก่า", "คงไว้"]);
  const c2 = await mkCust(2, patong.id, ["เก่า", "คงไว้"]);
  const cK = await mkCust(3, kataU.id, ["เก่า"]);
  const cK2 = await mkCust(4, kataU.id, ["เก่า"]);
  const tagsOf = async (id: string) => (await P.customer.findUnique({ where: { id }, select: { tags: true } })).tags;
  const w2 = await as(owner, () => actions.list.bulkSetTagsAction({ systemId: SYS, ids: [c1.id, custB.id], add: [TAG], remove: ["เก่า"] }));
  const o2 = await rest(kAdmin, "POST", "/members/tags", { customerIds: [c2.id, custB.id], add: [TAG], remove: ["เก่า"] }, `${TAG}-tags`);
  chk("M20.1-S2.1", "แท็กหลายคน: ผลและแถวเท่าปุ่มเว็บ · คนของร้านอื่นที่ปนมาไม่ถูกแตะและนับเป็นที่ข้าม", webHits > 0 && w2.ok && o2.status === 200 && eq(o2.data, { updated: 1, skipped: 1 }) && eq(w2.data, o2.data) && eq(await tagsOf(c1.id), await tagsOf(c2.id)) && eq(await tagsOf(c2.id), ["คงไว้", TAG]) && eq(await tagsOf(custB.id), ["เดิม"]), { w2, o2, webHits });
  const n2 = await P.auditLog.count({ where: { tenantId: T, action: "member.bulk.tags" } });
  const o2r = await rest(kAdmin, "POST", "/members/tags", { customerIds: [c2.id, custB.id], add: [TAG], remove: ["เก่า"] }, `${TAG}-tags`);
  chk("M20.1-S2.2", "ยิงซ้ำด้วยคีย์กันซ้ำเดิม = ตอบของเดิม ไม่ทำซ้ำ", o2r.replay && eq(o2r.data, o2.data) && (await P.auditLog.count({ where: { tenantId: T, action: "member.bulk.tags" } })) === n2 && (await audits("members.bulkSetTags")) >= 1, o2r);
  const p2 = await person(thana, "members.bulkSetTags", { customerIds: [c1.id, cK.id], add: ["สาขาเดียว"] });
  chk("M20.1-S2.3", "พนักงานสาขาป่าตองส่งรายชื่อที่มีคนสาขากะตะปน ⇒ ไม่แตะคนนอกสาขา + รายงานจำนวนที่ข้าม", eq(p2.data, { updated: 1, skipped: 1 }) && (await tagsOf(c1.id)).includes("สาขาเดียว") && eq(await tagsOf(cK.id), ["เก่า"]), p2);
  const e2 = await rest(kAdmin, "POST", "/members/tags", { customerIds: [c1.id] });
  const e2b = await rest(kAdmin, "POST", "/members/tags", { customerIds: Array.from({ length: 201 }, (_, i) => `x${i}`), add: ["a"] });
  chk("M20.1-S2.4", "ไม่บอกแท็กเลย / เกิน 200 คน = 422 (ไม่ทำอะไร)", e2.status === 422 && e2b.status === 422, { a: e2.status, b: e2b.status }, "MAJOR");

  // ═══ S3 มุมมอง (A004 A005) ═══
  cleanup.push(() => P.memberSavedView.deleteMany({ where: { tenantId: T, name: { contains: TAG } } }));
  const viewRow = async (id: string) => { const r = await P.memberSavedView.findUnique({ where: { id } }); return r && { scope: r.scope, filters: r.filters, columns: r.columns, sort: r.sort, objectKey: r.objectKey, teamId: r.teamId, ownerUserId: r.ownerUserId, tenantId: r.tenantId, systemId: r.systemId }; };
  const vIn = { scope: "TEAM", filters: { tier: "GOLD", tag: "vip" }, columns: ["name", "points"], sort: "-points" };
  const w3 = await as(owner, () => actions.list.saveViewAction({ systemId: SYS, name: `เว็บ ${TAG}`, ...vIn }));
  const o3 = await rest(kAdmin, "POST", "/members/views", { name: `API ${TAG}`, ...vIn }, `${TAG}-view`);
  const o3r = await rest(kAdmin, "POST", "/members/views", { name: `API ${TAG}`, ...vIn }, `${TAG}-view`);
  chk("M20.1-S3.1", "บันทึกมุมมอง: แถวเท่าปุ่มเว็บทุกช่อง · ยิงซ้ำไม่เกิดแถวที่สอง · ลง audit", w3.ok && o3.status === 200 && eq(await viewRow(w3.data.id), await viewRow(o3.data?.id ?? "x")) && o3r.replay && (await P.memberSavedView.count({ where: { tenantId: T, name: `API ${TAG}` } })) === 1 && (await audits("members.views.create")) >= 1, { w3, o3 });
  const teamBad = await P.team.create({ data: { tenantId: shopB, name: "ทีมร้านบี" } });
  const p3a = await person(thana, "members.views.create", { name: `ทีม ${TAG}`, scope: "TEAM" });
  const w3a = await as(thana, () => actions.list.saveViewAction({ systemId: SYS, name: `ทีมเว็บ ${TAG}`, scope: "TEAM", filters: {}, columns: [] }));
  const p3b = await person(thana, "members.views.create", { name: `ส่วนตัว ${TAG}`, scope: "PRIVATE", filters: { q: "a" } });
  const o3t = await rest(kAdmin, "POST", "/members/views", { name: `ทีมบี ${TAG}`, scope: "TEAM", teamId: teamBad.id });
  chk("M20.1-S3.2", "STAFF บันทึกแบบทีมไม่ได้ (เหมือนเว็บ) แต่แบบส่วนตัวได้ · ทีมของร้านอื่น = ปฏิเสธ", p3a.status === 403 && !w3a.ok && p3b.status === 200 && o3t.status >= 400 && (await P.memberSavedView.count({ where: { tenantId: T, name: { in: [`ทีม ${TAG}`, `ทีมบี ${TAG}`] } } })) === 0, { p3a, p3b, o3t });
  const listKata = await person(kata, "members.views.list");
  const listThana = await person(thana, "members.views.list");
  const has = (r: Any, id?: string) => !!id && (r.data?.items ?? []).some((v: Any) => v.id === id);
  chk("M20.1-S3.3", "อ่านรายการมุมมอง: เห็นของทีม + ส่วนตัวของตัวเอง · ไม่เห็นส่วนตัวของคนอื่น · ร้านอื่นไม่เห็นเลย", has(listKata, o3.data?.id) && !has(listKata, p3b.data?.id) && has(listThana, p3b.data?.id) && (await rest(kB, "GET", "/members/views")).data?.total === 0, { listKata, listThana });
  const d3x = await rest(kB, "DELETE", `/members/views/${o3.data?.id}`);
  const d3p = await person(kata, "members.views.delete", {}, { id: p3b.data?.id ?? "x" });
  const d3m = await person(mgr, "members.views.delete", {}, { id: o3.data?.id ?? "x" });
  chk("M20.1-S3.4", "ลบมุมมอง: ร้านอื่น = 404 · มุมมองส่วนตัวของคนอื่น = 404 · ไม่ใช่เจ้าของมุมมอง = 403 · แถวยังอยู่", d3x.status === 404 && d3p.status === 404 && d3m.status === 403 && !!(await viewRow(o3.data?.id ?? "x")) && !!(await viewRow(p3b.data?.id ?? "x")), { d3x, d3p, d3m });
  const w3d = await as(owner, () => actions.list.deleteViewAction({ systemId: SYS, viewId: w3.data?.id }));
  const o3d = await rest(kAdmin, "DELETE", `/members/views/${o3.data?.id}`, undefined, `${TAG}-vdel`);
  const o3dr = await rest(kAdmin, "DELETE", `/members/views/${o3.data?.id}`, undefined, `${TAG}-vdel`);
  chk("M20.1-S3.5", "ลบมุมมองของตัวเอง: ผลเท่าปุ่มเว็บ · ยิงซ้ำตอบของเดิม", w3d.ok && o3d.status === 200 && eq(w3d.data, o3d.data) && !(await viewRow(o3.data?.id ?? "x")) && o3dr.status === 200 && o3dr.replay, { w3d, o3d, o3dr });
  const orphan = await P.memberSavedView.create({ data: { tenantId: T, systemId: SYS, scope: "TEAM", name: `ไร้เจ้าของ ${TAG}`, ownerUserId: null, objectKey: "customer" } });
  const anonC = await rest(kAnon, "POST", "/members/views", { name: `anon ${TAG}` });
  const anonD = await rest(kAnon, "DELETE", `/members/views/${orphan.id}`);
  chk("M20.1-S3.6", "คีย์ที่ไม่รู้ผู้สร้าง: บันทึก/ลบมุมมองไม่ได้ (ไม่เกิดมุมมองส่วนตัวที่ไม่มีใครเห็น · ลบมุมมองไร้เจ้าของไม่ได้)", anonC.status === 403 && anonD.status === 403 && !!(await viewRow(orphan.id)) && (await P.memberSavedView.count({ where: { tenantId: T, name: `anon ${TAG}` } })) === 0, { anonC, anonD });

  // ═══ S4 ลบกฎแต้ม (A033) ═══
  const mkRule = async (tid: string, sys: string) => { const r = await P.pointRule.create({ data: { tenantId: tid, systemId: sys, kind: "EVENT_BONUS", config: { event: "CHECKIN", points: 1 }, active: false } }); cleanup.push(() => P.pointRule.deleteMany({ where: { id: r.id } })); return r.id as string; };
  const [rw, ro, rk] = [await mkRule(T, POINT), await mkRule(T, POINT), await mkRule(T, POINT)];
  const rB = await mkRule(shopB, sysB.POINT!);
  const ruleN = (id: string) => P.pointRule.count({ where: { id } });
  const dbody = { confirm: true, reason: "กฎนี้เลิกใช้แล้ว" };
  const w4 = await as(owner, () => actions.points.deletePointRuleAction({ systemId: SYS, id: rw }));
  const o4n = await rest(kAdmin, "DELETE", `/points/rules/${ro}`, { reason: "ไม่ได้ยืนยัน" });
  const n4 = await ruleN(ro);
  const o4 = await rest(kAdmin, "DELETE", `/points/rules/${ro}`, dbody, `${TAG}-rdel`);
  const o4r = await rest(kAdmin, "DELETE", `/points/rules/${ro}`, dbody, `${TAG}-rdel`);
  chk("M20.1-S4.1", "ลบกฎแต้ม: ไม่ confirm = 409 กฎยังอยู่ · ยืนยัน = ผลเท่าปุ่มเว็บ · ยิงซ้ำตอบของเดิม · audit มีเหตุผล", w4.ok && o4n.status === 409 && n4 === 1 && o4.status === 200 && eq(w4.data, o4.data) && (await ruleN(rw)) + (await ruleN(ro)) === 0 && o4r.replay && !!(await P.auditLog.findFirst({ where: { tenantId: T, action: "member.api.points.rules.delete", after: { path: ["reason"], equals: dbody.reason } } })), { w4, o4n, o4, o4r });
  const x4 = await rest(kAdmin, "DELETE", `/points/rules/${rB}`, dbody);
  const x4o = await rest(kOper, "DELETE", `/points/rules/${rk}`, dbody);
  const x4m = await person(mgr, "points.rules.delete", { reason: dbody.reason }, { id: rk });
  const w4m = await as(mgr, () => actions.points.deletePointRuleAction({ systemId: SYS, id: rk }));
  chk("M20.1-S4.2", "กฎของร้านอื่น = 404 แถวอยู่ครบ · คีย์ operate / MANAGER ที่ไม่ได้มอบ settings.manage = 403 (เหมือนเว็บ)", x4.status === 404 && (await ruleN(rB)) === 1 && x4o.status === 403 && x4m.status === 403 && !w4m.ok && (await ruleN(rk)) === 1, { x4, x4o, x4m, w4m });

  // ═══ S5 journey (A063 A066) ═══
  const jm = (await import("@/lib/modules/member/journeys")) as Any;
  const ownerActor = access.toMemberActor(owner.user.id, owner.active);
  const ctxO = { tenantId: T, systemId: SYS, actorUserId: owner.user.id };
  const jIn = { name: `ต้นแบบ ${TAG}`, trigger: { event: "member.birthday.upcoming", params: { daysBefore: 7 } }, conditions: { groups: [] }, actions: [{ type: "ADD_TAG", params: { tag: "ใหม่" } }], holdoutPct: 10, reentryDays: 30, enabled: true };
  const j0 = await jm.createJourney(ctxO, ownerActor, jIn);
  cleanup.push(() => P.automationRule.deleteMany({ where: { tenantId: T, name: { contains: TAG } } }));
  const jRow = async (id: string) => { const r = await P.automationRule.findUnique({ where: { id } }); return r && { name: r.name, event: r.event, enabled: r.enabled, conditions: r.conditions, actions: r.actions, scope: r.scope, memberSystemId: r.memberSystemId, systemId: r.systemId, holdoutPct: r.holdoutPct, reentryDays: r.reentryDays, trigger: r.trigger }; };
  const w5 = await as(owner, () => actions.journeys.duplicateJourneyAction(SYS, j0.id));
  const o5 = await rest(kAdmin, "POST", `/journeys/${j0.id}/duplicate`, {}, `${TAG}-jdup`);
  const o5r = await rest(kAdmin, "POST", `/journeys/${j0.id}/duplicate`, {}, `${TAG}-jdup`);
  const copy = o5.data?.id ? await jRow(o5.data.id) : null;
  chk("M20.1-S5.1", "ทำสำเนา journey: แถวเท่าปุ่มเว็บ · สำเนาปิดไว้เสมอ · ยิงซ้ำไม่เกิดสำเนาที่สอง", w5.ok && !!copy && eq(await jRow(w5.data.id), copy) && copy.enabled === false && o5r.replay && o5r.data?.id === o5.data?.id && (await P.automationRule.count({ where: { tenantId: T, name: { contains: TAG } } })) === 3, { w5, o5, copy });
  const x5 = await rest(kB, "POST", `/journeys/${j0.id}/duplicate`, {});
  const x5t = await person(thana, "journeys.duplicate", {}, { id: j0.id });
  chk("M20.1-S5.2", "ร้านอื่นทำสำเนา = 404 · พนักงานไม่มี promo.manage = 403", x5.status === 404 && x5t.status === 403 && (await P.automationRule.count({ where: { tenantId: shopB } })) === 0, { x5, x5t });
  const effects = async () => [await P.automationRun.count({ where: { tenantId: T } }), await P.memberActivity.count({ where: { tenantId: T } }), await P.outboxEvent.count({ where: { tenantId: T } }).catch(() => 0), await P.auditLog.count({ where: { tenantId: T } }), await P.automationRule.count({ where: { tenantId: T } })];
  const f0 = await effects();
  const w5d = await as(owner, () => actions.journeys.dryRunJourneyAction(SYS, j0.id, null, 90));
  const o5d = await rest(kAdmin, "POST", "/journeys/dry-run", { journeyId: j0.id, days: 90 });
  const w5e = await as(owner, () => actions.journeys.dryRunJourneyAction(SYS, null, jIn, 90));
  const { enabled: _e, ...draft } = jIn;
  const o5e = await rest(kAdmin, "POST", "/journeys/dry-run", { journey: draft, days: 90 });
  chk("M20.1-S5.3", "ทดลองรัน: ตัวเลขเท่าปุ่มเว็บทั้งแบบบันทึกแล้วและร่าง · ไม่เขียนอะไรเลย (run/ไทม์ไลน์/คิว/audit/กฎ)", w5d.ok && o5d.status === 200 && eq(w5d.data, o5d.data) && w5e.ok && o5e.status === 200 && eq(w5e.data, o5e.data) && o5d.data.candidates > 0 && o5e.data.candidates > 0 && eq(await effects(), f0), { w5d, o5d, w5e, o5e });
  const x5d = await rest(kB, "POST", "/journeys/dry-run", { journeyId: j0.id });
  const x5n = await rest(kAdmin, "POST", "/journeys/dry-run", {});
  const x5both = await rest(kAdmin, "POST", "/journeys/dry-run", { journeyId: j0.id, journey: draft });
  chk("M20.1-S5.4", "ทดลองรัน: journey ของร้านอื่น = 404 · ไม่ส่งอะไร/ส่งสองทาง = 422", x5d.status === 404 && x5n.status === 422 && x5both.status === 422, { x5d, x5n, x5both });

  // ═══ S6 รีวิว (A068 A071 A072) ═══
  const mkReview = async (customerId: string, unitId: string, data: Any = {}) => (await P.memberReview.create({ data: { tenantId: T, systemId: SYS, customerId, unitId, refType: "PosSale", refId: `${TAG}-${++seq}`, rating: 5, body: "ดีมาก บริการดี", status: "NEW", submittedAt: new Date(), ...data } })).id as string;
  const rvRow = async (id: string) => { const r = await P.memberReview.findUnique({ where: { id } }); return r && { status: r.status, hiddenReason: r.hiddenReason, replyBody: r.replyBody, repliedAt: r.repliedAt, updatedAt: r.updatedAt.toISOString() }; };
  const sys0 = await P.appSystem.findUnique({ where: { id: SYS }, select: { settings: true } });
  cleanup.push(() => P.appSystem.update({ where: { id: SYS }, data: { settings: sys0.settings } }));
  const rvD = await mkReview(c1.id, patong.id);
  const rv0 = await rvRow(rvD);
  const w6 = await as(owner, () => actions.reviews.draftReplyAction(SYS, rvD));
  const o6 = await rest(kAdmin, "POST", `/reviews/${rvD}/draft-reply`, {});
  chk("M20.1-S6.1", "AI ร่างคำตอบ: คืน { text, ai } เหมือนปุ่มเว็บ · รีวิวไม่เปลี่ยนแม้แต่ช่องเดียว (ไม่บันทึก ไม่ส่ง)", w6.ok && o6.status === 200 && typeof o6.data?.text === "string" && o6.data.text.length > 0 && eq(w6.data, o6.data) && eq(await rvRow(rvD), rv0), { w6, o6 });
  const [h1, h2, h3] = [await mkReview(c1.id, patong.id, { status: "HIDDEN", hiddenReason: "สแปม", replyBody: "ขอบคุณ" }), await mkReview(c2.id, patong.id, { status: "HIDDEN", hiddenReason: "สแปม", replyBody: "ขอบคุณ" }), await mkReview(cK.id, kataU.id, { status: "HIDDEN", hiddenReason: "สแปม" })];
  const strip = (r: Any) => r && { ...r, updatedAt: undefined };
  const w6u = await as(owner, () => actions.reviews.unhideReviewAction(SYS, h1));
  const o6u = await rest(kAdmin, "POST", `/reviews/${h2}/unhide`, {}, `${TAG}-unhide`);
  const after6 = await rvRow(h2);
  const o6r = await rest(kAdmin, "POST", `/reviews/${h2}/unhide`, {}, `${TAG}-unhide`);
  chk("M20.1-S6.2", "เลิกซ่อน: แถวเท่าปุ่มเว็บ (กลับเป็น REPLIED เมื่อมีคำตอบ) · ยิงซ้ำไม่แตะแถวอีก · ลง audit", w6u.ok && o6u.status === 200 && o6u.data?.status === "REPLIED" && eq(strip(await rvRow(h1)), strip(after6)) && o6r.replay && eq(await rvRow(h2), after6) && (await audits("reviews.unhide")) >= 1, { w6u, o6u, after6 });
  const x6 = [await rest(kB, "POST", `/reviews/${rvD}/draft-reply`, {}), await rest(kB, "POST", `/reviews/${h3}/unhide`, {}), await person(mgr, "reviews.unhide", {}, { id: h3 }), await person(mgr, "reviews.draftReply", {}, { id: h3 })];
  chk("M20.1-S6.3", "รีวิวของร้านอื่น / นอกสาขาของผู้จัดการป่าตอง = 404 · แถวยังซ่อนอยู่", x6.every((r) => r.status === 404) && (await rvRow(h3))?.status === "HIDDEN", x6);
  const x6t = [await person(thana, "reviews.unhide", {}, { id: h1 }), await person(thana, "reviews.draftReply", {}, { id: rvD }), await person(thana, "reviews.summary.refresh")];
  chk("M20.1-S6.4", "พนักงานไม่มี member.review.reply = 403 ทั้งสามคำสั่ง", x6t.every((r) => r.status === 403), x6t);
  const w6s = await as(owner, () => actions.reviews.refreshReviewSummaryAction(SYS));
  const o6s = await rest(kAdmin, "POST", "/reviews/summary/refresh", {});
  const c6 = await rest(kAdmin, "GET", "/reviews/summary");
  const core = (s: Any) => s && { strengths: s.strengths, frequent: s.frequent, trend: s.trend, month: s.month };
  chk("M20.1-S6.5", "สรุปรีวิวใหม่: คิดใหม่จริง (cached=false) เท่าปุ่มเว็บ · อ่านครั้งถัดไปได้ฉบับใหม่จากแคช", w6s.ok && o6s.status === 200 && o6s.data?.cached === false && eq(core(w6s.data), core(o6s.data)) && c6.data?.cached === true && c6.data?.generatedAt === o6s.data?.generatedAt, { w6s, o6s, c6 });

  // ═══ S7 ฟิลด์ (A089 A090) ═══
  const sec = await P.memberSection.findFirst({ where: { tenantId: T, systemId: SYS, objectKey: "customer" } }).catch(() => P.memberSection.findFirst({ where: { tenantId: T, systemId: SYS } }));
  const mkField = async (n: number) => { const r = await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec.id, key: `${TAG}_${n}`, label: `ฟิลด์ ${n}`, type: "TEXT", archivedAt: new Date() } }); cleanup.push(() => P.memberField.deleteMany({ where: { id: r.id } })); return r.id as string; };
  const [fw, fo, fx] = [await mkField(1), await mkField(2), await mkField(3)];
  const arch = async (id: string) => (await P.memberField.findUnique({ where: { id }, select: { archivedAt: true } })).archivedAt;
  const w7 = await as(owner, () => actions.fields.restoreFieldAction({ systemId: SYS, id: fw }));
  const o7 = await rest(kAdmin, "POST", `/fields/${fo}/restore`, {}, `${TAG}-frest`);
  const o7r = await rest(kAdmin, "POST", `/fields/${fo}/restore`, {}, `${TAG}-frest`);
  chk("M20.1-S7.1", "กู้คืนฟิลด์: ออกจากคลังเหมือนปุ่มเว็บ · ยิงซ้ำตอบของเดิม · ลง audit", w7.ok && o7.status === 200 && o7.data?.id === fo && (await arch(fw)) === null && (await arch(fo)) === null && eq(Object.keys(o7.data ?? {}).sort(), Object.keys(JSON.parse(JSON.stringify(w7.data ?? {}))).filter((k) => !["tenantId", "systemId"].includes(k)).sort()) && o7r.replay && (await audits("fields.restore")) >= 1, { w7, o7 });
  const x7 = [await rest(kB, "POST", `/fields/${fx}/restore`, {}), await rest(kOper, "POST", `/fields/${fx}/restore`, {}), await person(mgr, "fields.restore", {}, { id: fx })];
  chk("M20.1-S7.2", "ฟิลด์ของร้านอื่น = 404 · คีย์ operate / MANAGER ที่ไม่ได้มอบ = 403 · ฟิลด์ยังอยู่ในคลัง", x7[0]!.status === 404 && x7[1]!.status === 403 && x7[2]!.status === 403 && (await arch(fx)) !== null, x7);
  const { TEMPLATES } = (await import("@/lib/modules/member/templates")) as Any;
  const tKey = Object.keys(TEMPLATES)[0]!;
  const n7 = [await P.memberField.count({ where: { tenantId: T } }), await P.memberSection.count({ where: { tenantId: T } })];
  const w7p = await as(owner, () => actions.fields.previewTemplateAction({ systemId: SYS, templateKey: tKey }));
  const o7p = await rest(kAdmin, "GET", `/fields/templates/${tKey}/preview`);
  const x7p = await rest(kAdmin, "GET", "/fields/templates/no-such/preview");
  chk("M20.1-S7.3", "ดูตัวอย่างเทมเพลต: เนื้อหาเท่าปุ่มเว็บ · ไม่เขียนอะไร · เทมเพลตที่ไม่มี = 400", w7p.ok && o7p.status === 200 && eq(w7p.data, o7p.data) && eq([await P.memberField.count({ where: { tenantId: T } }), await P.memberSection.count({ where: { tenantId: T } })], n7) && x7p.status === 400, { w7p, o7p: o7p.status, x7p });

  // ═══ S8 PDPA (A095 A099) — เขียนก่อนสร้าง ═══
  const mkPol = async (tid: string, sys: string, n: number) => { const r = await P.memberSensitivePolicy.create({ data: { tenantId: tid, systemId: sys, targetType: "FIELD", targetId: `${TAG}-${n}`, roles: ["OWNER"], hrPositions: ["พยาบาล"] } }); cleanup.push(() => P.memberSensitivePolicy.deleteMany({ where: { id: r.id } })); return r.id as string; };
  const [pw, po, pk] = [await mkPol(T, SYS, 1), await mkPol(T, SYS, 2), await mkPol(T, SYS, 3)];
  const pB = await mkPol(shopB, sysB.MEMBER!, 4);
  const polN = (id: string) => P.memberSensitivePolicy.count({ where: { id } });
  const pr = { reason: "คืนค่าปริยายตามคำสั่งเจ้าของ" };
  const deny8 = [
    await rest(kOper, "DELETE", `/privacy/sensitive/${pk}`, { confirm: true, ...pr }),
    await person(mgr, "privacy.sensitive.reset", pr, { id: pk }),
    await person(thana, "privacy.sensitive.reset", pr, { id: pk }),
  ];
  const w8m = await as(mgr, () => actions.privacy.deleteSensitivePolicyAction({ systemId: SYS, id: pk }));
  const x8 = await rest(kAdmin, "DELETE", `/privacy/sensitive/${pB}`, { confirm: true, ...pr });
  chk("M20.1-S8.1", "คืนนโยบายเป็นค่าปริยาย: ไม่มี member.privacy.manage (คีย์ operate · MANAGER ที่ไม่ได้มอบ · STAFF) = 403 · ของร้านอื่น = 404 · แถวอยู่ครบ", deny8.every((r) => r.status === 403) && !w8m.ok && x8.status === 404 && (await polN(pk)) === 1 && (await polN(pB)) === 1, { deny8, w8m, x8 });
  const w8 = await as(owner, () => actions.privacy.deleteSensitivePolicyAction({ systemId: SYS, id: pw }));
  const o8n = await rest(kAdmin, "DELETE", `/privacy/sensitive/${po}`, {});
  const o8 = await rest(kAdmin, "DELETE", `/privacy/sensitive/${po}`, { confirm: true, ...pr }, `${TAG}-pol`);
  const o8r = await rest(kAdmin, "DELETE", `/privacy/sensitive/${po}`, { confirm: true, ...pr }, `${TAG}-pol`);
  const mg8 = await person(withPerm(mgr, { "member.privacy.manage": true }), "privacy.sensitive.reset", pr, { id: pk });
  chk("M20.1-S8.2", "คืนค่าปริยาย: ไม่ confirm = 409 · ยืนยันแล้วเท่าปุ่มเว็บ · ยิงซ้ำตอบของเดิม · MANAGER ที่ได้รับมอบเจาะจงทำได้", w8.ok && o8n.status === 409 && o8.status === 200 && eq(w8.data, o8.data) && o8r.replay && mg8.status === 200 && (await polN(pw)) + (await polN(po)) + (await polN(pk)) === 0 && (await audits("privacy.sensitive.reset")) >= 2, { w8, o8n, o8, o8r, mg8 });
  const years = async (id = SYS) => (await P.appSystem.findUnique({ where: { id }, select: { settings: true } })).settings?.member?.privacy?.autoEraseYears ?? null;
  const y0 = await years();
  const d9 = [
    await rest(kOper, "PUT", "/privacy/auto-erase", { confirm: true, ...pr, years: 7 }),
    await person(mgr, "privacy.autoErase.set", { ...pr, years: 7 }),
    await person(thana, "privacy.autoErase.set", { ...pr, years: 7 }),
  ];
  const w9m = await as(mgr, () => actions.privacy.setAutoEraseYearsAction({ systemId: SYS, years: 7 }));
  chk("M20.1-S8.3", "ตั้งปีลบอัตโนมัติ: ไม่มี member.privacy.manage (คีย์ operate · MANAGER · STAFF) = 403 · ค่าเดิมไม่เปลี่ยน", d9.every((r) => r.status === 403) && !w9m.ok && (await years()) === y0, { d9, w9m });
  const w9 = await as(owner, () => actions.privacy.setAutoEraseYearsAction({ systemId: SYS, years: 4 }));
  const y9w = await years();
  const keep = (await P.appSystem.findUnique({ where: { id: SYS }, select: { settings: true } })).settings;
  const bad9 = [];
  for (const v of [null, "", -1, 21, 2.5, undefined]) bad9.push((await rest(kAdmin, "PUT", "/privacy/auto-erase", { confirm: true, ...pr, years: v })).status);
  const o9n = await rest(kAdmin, "PUT", "/privacy/auto-erase", { ...pr, years: 9 });
  const y9b = await years();
  const o9 = await rest(kAdmin, "PUT", "/privacy/auto-erase", { confirm: true, ...pr, years: 5 }, `${TAG}-yr`);
  const now9 = (await P.appSystem.findUnique({ where: { id: SYS }, select: { settings: true } })).settings;
  const norm = (s: Any) => { const c = JSON.parse(JSON.stringify(s)); delete c.member.privacy.autoEraseYears; return c; };
  chk("M20.1-S8.4", "ตั้งปี: เท่าปุ่มเว็บ · ค่าว่าง/null/ติดลบ/เกิน 20/ทศนิยม = 422 (null ต้องไม่กลายเป็น 0 = ปิด) · ไม่ confirm = 409 · ค่าตั้งอื่นไม่ถูกแตะ", w9.ok && y9w === 4 && eq(w9.data, { years: 4 }) && bad9.every((s) => s === 422) && o9n.status === 409 && y9b === 4 && o9.status === 200 && eq(o9.data, { years: 5 }) && (await years()) === 5 && eq(norm(keep), norm(now9)), { w9, bad9, o9n, y9b, o9 });
  await rest(kB, "PUT", "/privacy/auto-erase", { confirm: true, ...pr, years: 9 });
  chk("M20.1-S8.5", "คีย์ร้านอื่นตั้งได้เฉพาะระบบของตัวเอง — ค่าของร้านนี้ไม่เปลี่ยน", (await years()) === 5 && (await years(sysB.MEMBER!)) === 9, { a: await years(), b: await years(sysB.MEMBER!) });

  // ═══ S9 สมุดแต้มทั้งร้าน (P6 · A026) ═══
  const svc = (await import("@/lib/modules/point")) as Any;
  const led = async (customerId: string, unitId: string | null, type: string, delta: number, at: string, sys = POINT, tid = T) => (await P.pointLedger.create({ data: { tenantId: tid, systemId: sys, customerId, unitId, delta, type, reason: `${TAG}`, idempotencyKey: `${TAG}-${++seq}`, createdAt: new Date(at) } })).id as string;
  const lP1 = await led(c1.id, patong.id, "EARN", 10, "2026-03-01T05:00:00Z");
  const lP2 = await led(c1.id, patong.id, "BURN", -4, "2026-03-02T05:00:00Z");
  const lK = await led(cK2.id, kataU.id, "EARN", 7, "2026-03-03T05:00:00Z");
  const lKatPat = await led(cK2.id, patong.id, "EARN", 3, "2026-03-04T05:00:00Z"); // แถวเกิดที่ป่าตอง แต่ลูกค้าไม่อยู่ในขอบเขตของพนักงานป่าตอง
  const lNull = await led(c1.id, null, "ADJUST", 1, "2026-03-05T05:00:00Z");
  const lB = await led(custB.id, unitB.id, "EARN", 99, "2026-03-03T06:00:00Z", sysB.POINT!, shopB);
  const win = "from=2026-03-01T00:00:00Z&to=2026-03-06T00:00:00Z";
  const ids = (r: Any) => ((r.data?.items ?? []) as Any[]).map((x) => x.id as string);
  const o10 = await rest(kAdmin, "GET", `/points/ledger?${win}&q=${TAG}`);
  const web10 = await svc.listPointLedgerForMemberSystem(T, SYS, { from: new Date("2026-03-01T00:00:00Z"), to: new Date("2026-03-06T00:00:00Z"), q: TAG, take: 60 });
  chk("M20.1-S9.1", "สมุดแต้มทั้งร้าน: รายการ/ลำดับ/ยอดรวมเท่าหน้าเว็บ (บริการตัวเดียวกัน) · ไม่มีแถวของร้านอื่น", o10.status === 200 && eq(ids(o10), web10.rows.map((r: Any) => r.id)) && o10.data.total === web10.total && web10.total === 5 && !ids(o10).includes(lB), { got: ids(o10), web: web10.rows.length });
  const f10 = [await rest(kAdmin, "GET", `/points/ledger?${win}&q=${TAG}&type=BURN`), await rest(kAdmin, "GET", `/points/ledger?${win}&q=${TAG}&unitId=${kataU.id}`), await rest(kAdmin, "GET", `/points/ledger?from=2026-03-04T00:00:00Z&to=2026-03-06T00:00:00Z&q=${TAG}`)];
  chk("M20.1-S9.2", "กรองชนิด / สาขา / ช่วงวัน", eq(ids(f10[0]), [lP2]) && eq(ids(f10[1]), [lK]) && eq(ids(f10[2]), [lNull, lKatPat]), f10.map(ids));
  const pg = [];
  for (const n of [1, 2, 3, 4]) pg.push(await rest(kAdmin, "GET", `/points/ledger?${win}&q=${TAG}&take=2&page=${n}`));
  chk("M20.1-S9.3", "แบ่งหน้า: ทุกแถวครั้งเดียวพอดี · ยอดรวมคงที่ · หน้าเกิน = ว่าง", eq(pg.flatMap(ids), ids(o10)) && pg.every((p) => p.data?.total === 5) && ids(pg[3]).length === 0 && pg[1]!.data?.page === 2, pg.map(ids));
  const row = (r: Any, id: string) => (r.data?.items ?? []).find((x: Any) => x.id === id);
  chk("M20.1-S9.4", "เบอร์ปิดบังเสมอ (แม้คีย์ admin) · เบอร์เต็มไม่หลุดที่ไหนในคำตอบ", row(o10, lP1)?.customer?.phoneMasked === maskPhone(c1.phone) && !JSON.stringify(o10.raw).includes(c1.phone) && !JSON.stringify(o10.raw).includes(cK2.phone), row(o10, lP1));
  const [thanaP, kataP] = [withPerm(thana, { "member.point.read": true }), withPerm(kata, { "member.point.read": true })];
  const s10 = await person(thanaP, "points.ledger.shop", { from: "2026-03-01T00:00:00Z", to: "2026-03-06T00:00:00Z", take: "200" });
  const units10 = new Set(((s10.data?.items ?? []) as Any[]).map((x) => x.unitId));
  chk("M20.1-S9.5", "พนักงานสาขาป่าตองเห็นเฉพาะแถวของป่าตอง (ไม่เห็นกะตะ · ไม่เห็นแถวที่ไม่ระบุสาขา)", s10.status === 200 && ids(s10).includes(lP1) && ids(s10).includes(lP2) && !ids(s10).includes(lK) && !ids(s10).includes(lNull) && eq([...units10], [patong.id]), { ids: ids(s10).length, units: [...units10] });
  const hid = row(s10, lKatPat);
  chk("M20.1-S9.6", "แถวของสาขาตนที่เป็นลูกค้านอกขอบเขต: เห็นแต้ม แต่ไม่เห็นตัวตน (ชื่อ/รหัส/เบอร์/id)", !!hid && hid.customer === null && !JSON.stringify(hid).includes(cK2.id) && !JSON.stringify(hid).includes(cK2.memberCode) && row(s10, lP1)?.customer?.id === c1.id, hid ?? "ไม่มีแถว");
  const probe = [await person(thanaP, "points.ledger.shop", { unitId: kataU.id }), await person(thanaP, "points.ledger.shop", { q: cK2.memberCode }), await person(kataP, "points.ledger.shop", { from: "2026-03-01T00:00:00Z", to: "2026-03-06T00:00:00Z", q: TAG })];
  chk("M20.1-S9.7", "ขอสาขาอื่นตรง ๆ = ว่าง · ค้นรหัสลูกค้านอกขอบเขต = ว่าง (เดาไม่ได้ว่ามี) · พนักงานกะตะเห็นแถวกะตะ", probe[0]!.data?.total === 0 && probe[1]!.data?.total === 0 && eq(ids(probe[2]), [lK]), probe.map((p) => [p.status, p.data?.total]));

  // ═══ S10 ลิงก์/QR สมัคร (A007) ═══
  const w11 = await as(owner, () => actions.members.joinLinkForAction({ systemId: SYS, src: "poster 1" }));
  const o11 = await rest(kRead, "GET", "/members/join-link?src=poster%201");
  const b11 = await rest(kB, "GET", "/members/join-link");
  chk("M20.1-S10.1", "ลิงก์ + QR สมัครของร้าน: เท่าปุ่มเว็บ · แต่ละร้านได้ลิงก์ของตัวเอง", w11.ok && o11.status === 200 && eq(w11.data, o11.data) && /\/m\/siam-dive-member-qc\/join\?src=poster%201$/.test(o11.data.url) && /^data:image\/png/.test(o11.data.qrDataUrl) && String(b11.data?.url).includes(`/m/qc-${TAG}/join`), { w: w11.data?.url, o: o11.data?.url, b: b11.data?.url });

  // ═══ S11 รอบแก้ตามผู้ตรวจอิสระ (เขียนก่อนแก้) ═══
  const auditOf = async (opId: string, targetType: string, targetId?: string) => ((await P.auditLog.findFirst({ where: { tenantId: T, action: `member.api.${opId}`, targetType, targetId: targetId ?? "-" }, orderBy: { createdAt: "desc" } }))?.after ?? null) as Any;
  const a = {
    rule: await auditOf("points.rules.delete", "PointRule", ro),
    field: await auditOf("fields.restore", "MemberField", fo),
    unhide: await auditOf("reviews.unhide", "MemberReview", h2),
    dup: await auditOf("journeys.duplicate", "AutomationRule", o5.data?.id),
    vNew: await auditOf("members.views.create", "MemberSavedView", o3.data?.id),
    vDel: await auditOf("members.views.delete", "MemberSavedView", o3.data?.id),
  };
  chk("M20.1-S11.1", "audit ชี้ชนิด+id ของสิ่งที่ถูกทำ: กฎแต้ม · ฟิลด์ · รีวิว · journey (สำเนา + ต้นแบบ) · มุมมอง (สร้าง/ลบ)", Object.values(a).every(Boolean) && a.dup?.sourceId === j0.id, Object.entries(a).filter(([, v]) => !v).map(([k]) => k));
  chk("M20.1-S11.2", "ลบกฎแต้ม: audit เก็บชนิดและค่าของกฎก่อนลบ", eq(a.rule?.previous, { kind: "EVENT_BONUS", config: { event: "CHECKIN", points: 1 }, active: false }) && a.rule?.reason === dbody.reason, a.rule);
  const aYear = await P.auditLog.findFirst({ where: { tenantId: T, action: "member.api.privacy.autoErase.set", targetType: "AppSystem", targetId: SYS }, orderBy: { createdAt: "desc" } });
  const aPol = await auditOf("privacy.sensitive.reset", "MemberSensitivePolicy", po);
  chk("M20.1-S11.3", "PDPA: audit เก็บค่าเดิมและค่าใหม่ (ปีลบอัตโนมัติ 4 → 5 · นโยบายเดิม → ค่าปริยาย)", eq(aYear?.after?.previous, { years: 4 }) && eq(aYear?.after?.current, { years: 5 }) && eq(aPol?.previous?.roles, ["OWNER"]) && eq(aPol?.previous?.hrPositions, ["พยาบาล"]) && aPol?.previous?.target === `FIELD:${TAG}-2` && eq(aPol?.current?.roles, ["OWNER", "MANAGER"]), { y: aYear?.after, aPol });
  const tagAudits = (await P.auditLog.findMany({ where: { tenantId: T, action: "member.api.members.bulkSetTags", targetType: "AppSystem", targetId: SYS }, orderBy: { createdAt: "asc" }, take: 5000 })).map((x: Any) => x.after).filter((x: Any) => (x.changedIds ?? []).some((i: string) => [c1.id, c2.id].includes(i)));
  const noop = await rest(kAdmin, "POST", "/members/tags", { customerIds: [c2.id], add: [TAG] });
  const aNoop = (await P.auditLog.findFirst({ where: { tenantId: T, action: "member.api.members.bulkSetTags" }, orderBy: { createdAt: "desc" } }))?.after;
  chk("M20.1-S11.4", "แท็กหลายคน: audit เก็บ id ที่เปลี่ยนจริง + แท็ก · ไม่มี id ของร้านอื่น/นอกสาขา · คนที่แท็กเดิมอยู่แล้ว = ไม่นับว่าเปลี่ยน", tagAudits.length === 2 && eq(tagAudits[0].changedIds, [c2.id]) && eq(tagAudits[0].add, [TAG]) && eq(tagAudits[0].remove, ["เก่า"]) && eq(tagAudits[1].changedIds, [c1.id]) && noop.data?.updated === 1 && eq(aNoop?.changedIds, []), { tagAudits, aNoop });

  // dryRun: ขอบเขตสาขา + ฟิลด์อ่อนไหว
  const DR = `ทดลอง${TAG}`;
  for (const c of [c1, cK]) await P.customer.update({ where: { id: c.id }, data: { birthDate: new Date("1990-05-05T00:00:00Z"), tags: [DR] } });
  const promo = (x: Any) => withPerm(x, { "member.promo.manage": true });
  const drJ = { name: `ทดลอง ${TAG}`, trigger: { event: "member.birthday.upcoming", params: { daysBefore: 7 } }, conditions: { groups: [{ conditions: [{ field: "tags", op: "hasAny", value: [DR] }] }] }, actions: [{ type: "ADD_TAG", params: { tag: "ใหม่" } }], holdoutPct: 0 };
  const drSaved = await jm.createJourney(ctxO, ownerActor, { ...drJ, name: `ทดลองบันทึก ${TAG}`, enabled: false });
  const dr = async (who: Any, input: Any) => person(who, "journeys.dryRun", { days: 365, ...input });
  const [drO, drM, drK, drMs] = [await dr(owner, { journey: drJ }), await dr(mgr, { journey: drJ }), await dr(promo(kata), { journey: drJ }), await dr(mgr, { journeyId: drSaved.id })];
  chk("M20.1-S11.5", "ทดลองรันโดยคนที่จำกัดสาขา: นับเฉพาะสมาชิกในสาขาตน (ร่างและที่บันทึกไว้) · เจ้าของเห็นทั้งร้าน", drO.data?.wouldEnter === 2 && drM.data?.wouldEnter === 1 && drK.data?.wouldEnter === 1 && drM.data.candidates > 0 && drM.data.candidates + drK.data.candidates === drO.data.candidates && eq(drMs.data, drM.data), { drO, drM, drK, drMs });
  const sSec = await P.memberSection.create({ data: { tenantId: T, systemId: SYS, key: `${TAG}_sec`, label: "ส่วนลับ", sensitive: true } });
  cleanup.push(() => P.memberSection.deleteMany({ where: { id: sSec.id } }));
  const sf = await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sec.id, key: `${TAG}_s`, label: "โรคลับ", type: "TEXT", filterable: true, sensitive: true } });
  const sf2 = await P.memberField.create({ data: { tenantId: T, systemId: SYS, sectionId: sSec.id, key: `${TAG}_s2`, label: "ในส่วนลับ", type: "TEXT", filterable: true } });
  cleanup.push(() => P.memberField.deleteMany({ where: { id: { in: [sf.id, sf2.id] } } }));
  const cond = (field: string, op: string, value: unknown) => ({ ...drJ, conditions: { groups: [{ conditions: [{ field: "tags", op: "hasAny", value: [DR] }] }, { conditions: [{ field, op, value }] }] } });
  const sJ = cond(`f.${sf.key}`, "eq", "เบาหวาน");
  const sSaved = await jm.createJourney(ctxO, ownerActor, { ...sJ, name: `ลับ ${TAG}`, enabled: false });
  const st = promo(thana);
  const bd = await P.memberField.findFirst({ where: { tenantId: T, systemId: SYS, isSystem: true, systemKey: "birthDate" } });
  cleanup.push(() => P.memberField.update({ where: { id: bd.id }, data: { sensitive: bd.sensitive } }));
  const bdBefore = await dr(st, { journey: cond("birthdayMonth", "eq", "5") });
  await P.memberField.update({ where: { id: bd.id }, data: { sensitive: true } });
  const deny11 = [await dr(st, { journey: sJ }), await dr(st, { journeyId: sSaved.id }), await dr(st, { journey: cond(`f.${sf2.key}`, "eq", "x") }), await dr(st, { journey: cond("birthdayMonth", "eq", "5") })];
  const okOwner = [await dr(owner, { journey: sJ }), await dr(mgr, { journeyId: sSaved.id })];
  const polS = await P.memberSensitivePolicy.create({ data: { tenantId: T, systemId: SYS, targetType: "FIELD", targetId: sf.id, roles: ["OWNER"] } });
  cleanup.push(() => P.memberSensitivePolicy.deleteMany({ where: { id: polS.id } }));
  const keyDeny = await rest(kAdmin, "POST", "/journeys/dry-run", { journeyId: sSaved.id });
  const webSame = await as(st, () => actions.journeys.dryRunJourneyAction(SYS, null, { ...sJ, enabled: false }, 365));
  chk("M20.1-S11.6", "เงื่อนไขอ้างฟิลด์อ่อนไหวที่คนเรียกไม่มีสิทธิ์เห็น (ฟิลด์ · ทั้งส่วน · ฟิลด์ระบบวันเกิด · journey ที่บันทึกไว้ · คีย์ตามนโยบาย) = 403 บอกวิธีแก้ · คนที่มีสิทธิ์ทำได้ · ปุ่มเว็บเดิมไม่เปลี่ยน", bdBefore.status === 200 && deny11.every((x) => x.status === 403 && /ขอสิทธิ์/.test(String(x.raw)) && /เอาเงื่อนไข/.test(String(x.raw))) && okOwner.every((x) => x.status === 200) && keyDeny.status === 403 && webSame.ok, { bdBefore, deny11, okOwner, keyDeny, webSame });

  const sumOf = async () => (await P.appSystem.findUnique({ where: { id: SYS }, select: { settings: true } })).settings?.member?.reviewSummary;
  const sum0 = await sumOf();
  const s11r = await person(mgr, "reviews.summary.refresh");
  chk("M20.1-S11.7", "สรุปรีวิวใหม่: คนที่จำกัดสาขา = 403 พร้อมเหตุผล · แคชสรุปของร้านไม่ถูกแตะ", s11r.status === 403 && /สาขา/.test(String(s11r.raw)) && !!sum0 && eq(await sumOf(), sum0), s11r);

  // มุมมองส่วนตัวของผู้สร้างคีย์
  const pv = await as(owner, () => actions.list.saveViewAction({ systemId: SYS, name: `ลับเจ้าของ ${TAG}`, scope: "PRIVATE", filters: { tag: "x" }, columns: [] }));
  const tv = await rest(kAdmin, "POST", "/members/views", { name: `ทีมจากคีย์ ${TAG}`, scope: "TEAM" });
  const lists = [await rest(kRead, "GET", "/members/views"), await rest(kAdmin, "GET", "/members/views")];
  const pvDel = await rest(kAdmin, "DELETE", `/members/views/${pv.data?.id}`);
  const pvUse = await rest(kAdmin, "GET", `/members?viewId=${pv.data?.id}`);
  chk("M20.1-S11.8", "คีย์ API ไม่เห็น/ลบ/ใช้มุมมองส่วนตัวของคนสร้างคีย์ (404) · เห็นแบบทีม · ตัวเจ้าของเองยังเห็น", pv.ok && lists.every((l) => l.status === 200 && has(l, tv.data?.id) && !has(l, pv.data?.id) && l.data.items.every((v: Any) => v.scope === "TEAM")) && pvDel.status === 404 && pvUse.status === 404 && !!(await viewRow(pv.data.id)) && has(await person(owner, "members.views.list"), pv.data.id), { pv, lists: lists.map((l) => l.data), pvDel, pvUse: pvUse.status });

  // คำค้นชนเพดาน 500 คน
  const BIG = `ยาว${TAG}`;
  cleanup.push(() => P.customer.deleteMany({ where: { tenantId: T, memberCode: { startsWith: `${BIG}-` } } }));
  await P.customer.createMany({ data: Array.from({ length: 501 }, (_, i) => ({ tenantId: T, memberSystemId: SYS, memberCode: `${BIG}-${i}`, name: "คนจำนวนมาก", homeUnitId: patong.id })) });
  const big = await P.customer.findMany({ where: { tenantId: T, memberCode: { startsWith: `${BIG}-` } }, orderBy: { id: "asc" }, select: { id: true } });
  cleanup.push(() => P.pointLedger.deleteMany({ where: { customerId: { in: big.map((x: Any) => x.id) } } }));
  const lFirst = await led(big[0].id, patong.id, "EARN", 1, "2026-03-01T05:00:00Z");
  const lLast = await led(big[500].id, patong.id, "EARN", 1, "2026-03-01T06:00:00Z");
  const b1 = await rest(kAdmin, "GET", `/points/ledger?q=${encodeURIComponent(BIG)}`);
  const b2 = await rest(kAdmin, "GET", `/points/ledger?q=${encodeURIComponent(BIG)}`);
  await P.customer.delete({ where: { id: big[250].id } });
  const b3 = await rest(kAdmin, "GET", `/points/ledger?q=${encodeURIComponent(BIG)}`);
  chk("M20.1-S11.9", "คำค้นตรงเกิน 500 คน: truncated = true และชุดคงที่ทุกครั้ง · พอดี 500 หรือน้อยกว่า = false", b1.data?.truncated === true && eq(ids(b1), [lFirst]) && eq(b1.data, b2.data) && b3.data?.truncated === false && eq(ids(b3), [lLast, lFirst]) && o10.data?.truncated === false, { b1: b1.data, b3: b3.data, o10: o10.data?.truncated });

  // ลบกฎซ้ำ / ชนกัน
  const again = await rest(kAdmin, "DELETE", `/points/rules/${ro}`, dbody);
  const rRace = await mkRule(T, POINT);
  let raceP: Promise<Any> | null = null;
  // อีกคนลบไปแล้วแต่ยังไม่ commit ⇒ คำสั่งของเราอ่านเจอแถว แล้วค้างที่ DELETE จน commit = แพ้แน่นอน
  await prisma.$transaction(async (tx: Any) => {
    await tx.pointRule.delete({ where: { id: rRace } });
    raceP = rest(kAdmin, "DELETE", `/points/rules/${rRace}`, dbody);
    await new Promise((res) => setTimeout(res, 2500));
  }, { timeout: 20_000 });
  const race = await raceP!;
  chk("M20.1-S11.10", "ลบกฎที่ลบไปแล้ว = 404 · สองคนลบพร้อมกัน ตัวแพ้ = 404 (ไม่ใช่ 422)", again.status === 404 && race.status === 404 && race.code === "not_found", { again, race });

  // ร่างคำตอบ = เขียน (ใช้เครดิต)
  const dNo = await rest(kAdmin, "POST", `/reviews/${rvD}/draft-reply`, {}, "");
  const d1 = await rest(kAdmin, "POST", `/reviews/${rvD}/draft-reply`, {}, `${TAG}-draft`);
  const nD = await audits("reviews.draftReply");
  const d2 = await rest(kAdmin, "POST", `/reviews/${rvD}/draft-reply`, {}, `${TAG}-draft`);
  chk("M20.1-S11.11", "ร่างคำตอบ: ไม่ส่งรหัสกันซ้ำ = 400 · ยิงซ้ำตอบร่างเดิม ไม่ลง audit/ใช้เครดิตอีก · audit ชี้รีวิว · รีวิวไม่เปลี่ยน", dNo.status === 400 && d1.status === 200 && d2.replay && eq(d1.data, d2.data) && (await audits("reviews.draftReply")) === nD && !!(await auditOf("reviews.draftReply", "MemberReview", rvD)) && eq(await rvRow(rvD), rv0), { dNo, d1, d2 });
  const sumTxt = String(opById.get("privacy.autoErase.set")?.summary);
  chk("M20.1-S11.12", "เอกสาร: ลบอัตโนมัติบอกว่าสร้างคำขอผ่านสายอนุมัติ และลบทันทีเฉพาะร้านที่ไม่ตั้งนโยบาย · dryRun ไม่อ้างว่ารับรูปเดียวกับ /segments/count", /approval/.test(sumTxt) && /without/.test(sumTxt) && !/same shape as POST \/segments\/count/.test(JSON.stringify((await import("zod") as Any).z.toJSONSchema(opById.get("journeys.dryRun").input, { unrepresentable: "any", io: "input" }))), sumTxt, "MINOR");
} catch (e) {
  console.error(e);
  chk("M20.1-FATAL", "ข้อสอบรันจบ", false, e instanceof Error ? `${e.message}` : String(e));
} finally {
  for (const f of cleanup.reverse()) await f().catch((e) => console.log("  ⚠️ เก็บกวาดไม่สำเร็จ", e instanceof Error ? e.message.slice(0, 160) : e));
  if (shopB) await purgeTenant(shopB).catch(() => null);
  const passed = cks.filter((c) => c.ok).length;
  const findings = cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev }));
  console.log(`\nผ่าน ${passed}/${cks.length}${findings.length ? ` · ตก ${findings.map((f) => f.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed, findings })}`);
  await prisma.$disconnect();
  process.exit(findings.length ? 1 : 0);
}
