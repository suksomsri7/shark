// QC — ชื่อพนักงานในคำตอบของระบบสมาชิก: อีเมลของพนักงานต้องไม่ออกทาง REST · MCP/ผู้ช่วย · ประตูแอป · เลนลูกค้า (`/me`)
// กติกา (เท่ากับ CRM C8 · ของกลางจะอยู่ที่ `src/lib/core/staff-name.ts`): ไม่มีชื่อ หรือชื่อมีรูปเป็นอีเมล → "ผู้ใช้" · ชื่อจริงแสดงตามเดิม
// หน้าเว็บคงเดิม: ฟังก์ชันบริการที่หน้าเว็บเรียกตรงยังได้ชื่อ/อีเมลแบบเดิม (ส่วน W — ต้องเขียวทั้งก่อนและหลังแก้)
// จุดทั้งหมด: ledger/native-plan/member/STAFF-NAME-TICKET.md · ร้านชั่วคราว `qc-mstaff-<rand>` สร้างเองลบเอง
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh --no-fallback --shared qc qc-member-staff-name
process.env.SHARK_AI_MOCK = "1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
((await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => unknown }).loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const cks: { id: string; ok: boolean }[] = [];
const cut = (v: unknown, n = 400) => (typeof v === "string" ? v : (JSON.stringify(v) ?? String(v))).slice(0, n);
const chk = (id: string, n: string, ok: boolean, act: unknown = "") => {
  cks.push({ id: `MSTAFF-${id}`, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [MSTAFF-${id}] ${n}${ok ? "" : ` — act ${cut(act)}`}`);
};
const rand = randomBytes(4).toString("hex");
const TAG = `qc-mstaff-${rand}`;
const MAIL = `${TAG}-`; // ทุกอีเมลพนักงานของชุดนี้ขึ้นต้นด้วยคำนี้
const NAMELESS = "ผู้ใช้";
const TENANTS: string[] = [];
const USERS: string[] = [];
const KEYS: string[] = [];
const tables = ((await P.$queryRawUnsafe(`select c.table_name from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and t.table_type='BASE TABLE' order by 1`)) as Any[]).map((r) => r.table_name as string);

type Res = { status: number; body: Any; text: string };

try {
  const rest = (await import("@/app/api/v1/member/[...path]/route" as string)) as Any;
  const gw = (await import("@/app/api/mobile/v1/[module]/[...path]/route" as string)) as Any;
  const { toMemberActor } = (await import("@/lib/modules/member/access" as string)) as Any;
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const { issueMobileToken } = await import("@/lib/mobile/auth");
  const ak = (await import("@/lib/api-keys/service" as string)) as Any;
  const { expandBundles } = (await import("@/lib/api-keys/scopes" as string)) as Any;
  const { runTool } = (await import("@/lib/ai/tools" as string)) as Any;
  const { aiMemberActor } = (await import("@/lib/ai/actor" as string)) as Any;
  const approval = (await import("@/lib/modules/approval/service" as string)) as Any;

  let seq = 0;
  const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
  const read = async (r: Response): Promise<Res> => {
    const text = await r.text();
    let body: Any = null;
    try { body = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
    return { status: r.status, body, text };
  };
  const init = (method: string, x: Record<string, string>, body?: unknown) => ({
    method,
    headers: { ...x, ...(method === "GET" ? {} : { "idempotency-key": `${TAG}-${++seq}` }), ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const sum = (r: Res) => `${r.status} ${cut(r.text, 260)}`;
  const must = (r: Res, what: string): Any => {
    if (r.status !== 200) throw new Error(`เตรียมข้อมูล ${what}: ${sum(r)}`);
    return r.body.data;
  };

  // ═══ ร้าน · พนักงาน 3 แบบ · สมาชิกคนละ 1 ═══
  const t = (await P.tenant.create({ data: { name: `QC MSTAFF ${rand}`, slug: TAG } })).id as string;
  TENANTS.push(t);
  const unit = (await P.businessUnit.create({ data: { tenantId: t, type: "SHOP", name: "สาขาหลัก", slug: `${TAG}-u` } })).id as string;
  const sys: Record<string, string> = {};
  for (const type of ["MEMBER", "POINT", "REWARD"]) {
    sys[type] = (await createSystem(t, type, type)).id;
    await linkUnit(t, sys[type], unit);
  }
  await P.pointSettings.create({ data: { tenantId: t, satangPerPoint: 2500, adjustApprovalOver: 500 } });
  const mkUser = async (s: string, name: string | null, role: string) => {
    const u = await P.user.create({ data: { email: `${MAIL}${s}@qc.invalid`, name } });
    USERS.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: t, role, permissions: {}, unitAccess: ["*"], acceptedAt: new Date() } });
    return u as { id: string; email: string; name: string | null };
  };
  const owner = await mkUser("owner", `เจ้าของ ${rand}`, "OWNER");
  const real = `สมหญิง ${rand}`;
  const staff = [
    { k: "a", what: "ไม่ตั้งชื่อ", u: await mkUser("noname", null, "MANAGER"), shown: NAMELESS },
    { k: "b", what: "ชื่อเป็นอีเมล", u: await mkUser("mailname", `${MAIL}private@qc.invalid`, "MANAGER"), shown: NAMELESS },
    { k: "d", what: "ชื่อเป็นเบอร์โทร", u: await mkUser("phone", "081-234-5678", "MANAGER"), shown: NAMELESS },
    { k: "c", what: "มีชื่อจริง (ตัวเทียบ)", u: await mkUser("named", real, "MANAGER"), shown: real },
  ];
  const k = await ak.createApiKey({ tenantId: t }, "QC MSTAFF", { scopes: expandBundles(["member-admin"]), systemId: sys.MEMBER, createdById: owner.id });
  KEYS.push(k.id);
  const via = (h: Record<string, string>) => async (method: string, path: string, body?: unknown): Promise<Res> =>
    read(await rest[method](new Request(`http://x/api/v1/member${path}`, init(method, h, body)), { params: Promise.resolve({ path: segs(path) }) }));
  const api = via({ authorization: `Bearer ${k.rawKey}`, "x-shark-system": sys.MEMBER! });
  const appOf = async (userId: string) => {
    const { token } = await issueMobileToken(userId, { userAgent: TAG });
    return async (method: string, path: string, body?: unknown): Promise<Res> =>
      read(await gw[method](new Request(`http://x/api/mobile/v1/member${path}`, init(method, { authorization: `Bearer ${token}`, "x-tenant-id": t, "x-shark-system": sys.MEMBER! }, body)), { params: Promise.resolve({ module: "member", path: segs(path) }) }));
  };
  const app = await appOf(owner.id);
  const tool = async (name: string, args: Any = {}): Promise<{ data: Any; text: string }> => {
    const text = String(await runTool({ tenantId: t, actor: aiMemberActor(t, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} }), systemId: sys.MEMBER, conversationId: `u~${owner.id}~qc` }, name, args).catch((e: Error) => JSON.stringify({ error: e.message })));
    let data: Any = null;
    try { data = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
    return { data, text };
  };

  const section = must(await api("POST", "/fields/sections", { key: "qcteam", label: "ทีมดูแล" }), "ส่วน").id as string;
  must(await api("POST", "/fields", { sectionId: section, key: "qcguide", label: "พนักงานประจำตัว", type: "LOOKUP", options: { target: "USER" } }), "ฟิลด์");
  const reward = must(await api("POST", "/rewards", { name: `แก้ว ${rand}`, kind: "ITEM", pointsCost: 10, stock: 50 }), "รางวัล").id as string;
  type Fix = (typeof staff)[number] & { m: string; party: string; code: string; rd: string; review: string; seg: string };
  const fx: Fix[] = [];
  for (const [i, s] of staff.entries()) {
    const c = must(await api("POST", "/members", { firstName: `ลูกค้า${s.k}`, phone: `08${String(10_000_000 + ((parseInt(rand, 16) + i * 7919) % 89_999_999))}`, source: "WALK_IN", homeUnitId: unit }), "สมาชิก");
    const m = c.customerId as string;
    must(await api("PUT", `/members/${m}/owner`, { ownerUserId: s.u.id }), "ตั้งผู้ดูแล");
    must(await api("PATCH", `/members/${m}`, { fields: { qcguide: s.u.id } }), "ค่าฟิลด์");
    must(await api("POST", `/members/${m}/points/credit`, { points: 100, reason: "ตั้งต้น" }), "แต้ม");
    must(await api("POST", `/members/${m}/rewards/redeem`, { rewardId: reward, unitId: unit }), "แลก");
    const rd = await P.rewardRedemption.findFirst({ where: { customerId: m } });
    await P.rewardRedemption.update({ where: { id: rd.id }, data: { status: "FULFILLED", fulfilledById: s.u.id, fulfilledUnitId: unit } });
    await P.memberActivity.create({ data: { tenantId: t, customerId: m, module: "member", type: "NOTE", summary: "จดบันทึก", unitId: unit, actorUserId: s.u.id } });
    await P.memberAccessLog.create({ data: { tenantId: t, customerId: m, userId: s.u.id, targetType: "SECTION", targetId: section, page: "members.get" } });
    const review = (await P.memberReview.create({ data: { tenantId: t, systemId: sys.MEMBER, customerId: m, unitId: unit, rating: 5, body: "ดี", status: "REPLIED", replyBody: "ขอบคุณ", repliedById: s.u.id, repliedAt: new Date(), submittedAt: new Date() } })).id as string;
    const seg = (await P.memberSegment.create({ data: { tenantId: t, systemId: sys.MEMBER, name: `กลุ่ม ${s.k}`, definition: { groups: [] }, ownerUserId: s.u.id, scope: "TEAM" } })).id as string;
    fx.push({ ...s, m, party: c.partyId, code: rd.code, rd: rd.id, review, seg });
  }
  const pair = async (x: Fix, y: Fix) => {
    const [a, b] = [x.party, y.party].sort();
    return (await P.partyMergeCandidate.create({ data: { tenantId: t, partyAId: a, partyBId: b, reason: "NAME_SIMILAR", status: "OPEN" } })).id as string;
  };

  // ═══ ตัวตรวจ: ไม่มีอีเมลพนักงานในทั้งคำตอบ และช่องชื่อเป็นค่าที่ควรเป็น ═══
  const expectName = (id: string, what: string, f: Fix, r: { status?: number; text: string }, got: unknown, viaApp = false) =>
    chk(id, `${what} · พนักงาน${f.what} → "${f.shown === NAMELESS ? NAMELESS : "ชื่อจริง"}"${viaApp && f.shown === NAMELESS ? " (แอป: null)" : ""}`,
      (r.status ?? 200) === 200 && !r.text.includes(MAIL) && (Array.isArray(got) ? got.length > 0 && got.every((g) => g === f.shown) : viaApp && f.shown === NAMELESS ? got === null : got === f.shown),
      { ช่องชื่อ: got === undefined ? "(ไม่มีช่อง)" : got, คำตอบ: r.text.includes(MAIL) ? `มีอีเมลพนักงาน …${r.text.slice(Math.max(0, r.text.indexOf(MAIL) - 60), r.text.indexOf(MAIL) + 40)}` : cut(r.text, 160) });
  const items = (r: Res): Any[] => r.body?.data?.items ?? [];
  const only = (xs: Any[], id: string) => xs.find((x) => x.id === id);
  /** รายการรวมหลายพนักงาน: ตัดเหลือแถวของคนนี้ก่อนตรวจ เพื่อให้ผลของแต่ละแบบแยกกัน */
  const rowOf = (r: { status?: number }, row: Any) => ({ status: r.status, text: JSON.stringify(row ?? null) });
  const guideOf = (p: Any) => (p?.sections ?? []).flatMap((s: Any) => s.fields ?? []).concat(p?.lockedFields ?? []).find((f: Any) => f.key === "qcguide")?.display;
  const profileNames = (d: Any) => [d?.profile?.ownerName, d?.profile?.owner?.name, guideOf(d), (d?.sections ?? []).flatMap((s: Any) => s.fields).find((f: Any) => f.key === "ownerUserId")?.display ?? d?.profile?.ownerName];

  const ctx = { tenantId: t, systemId: sys.MEMBER!, actorUserId: owner.id };
  const CS = (await import("@/lib/modules/member/customer-session" as string)) as Any;
  const ME = (await import("@/lib/modules/member/me" as string)) as Any;
  const { customerActor } = CS;
  for (const f of fx) {
    const g = await api("GET", `/members/${f.m}`);
    const { history: hist, ...head } = g.body?.data ?? {};
    expectName(`R1${f.k}`, "REST members.get: ownerName · owner.name · ฟิลด์ชี้พนักงาน", f, rowOf(g, head), profileNames(head));
    const inHist = (hist ?? []).filter((h: Any) => h.actor?.id === f.u.id);
    expectName(`R2${f.k}`, "REST members.get: history[].actor.name", f, rowOf(g, inHist), inHist.map((h: Any) => h.actor.name));
    const h = await api("GET", `/members/${f.m}/history`);
    expectName(`R3${f.k}`, "REST members.history: items[].actor.name", f, h, items(h).filter((x) => x.actor?.id === f.u.id).map((x) => x.actor.name));
    const rv = await api("GET", `/reviews/${f.review}`);
    expectName(`R5${f.k}`, "REST reviews.get: repliedByName", f, rv, rv.body?.data?.repliedByName);
    const su = await api("PATCH", `/segments/${f.seg}`, { name: `กลุ่มใหม่ ${f.k}` });
    expectName(`R14${f.k}`, "REST segments.update: ownerName", f, su, su.body?.data?.ownerName);
    const sg = await api("GET", `/segments/${f.seg}`);
    expectName(`R7${f.k}`, "REST segments.get: ownerName", f, sg, sg.body?.data?.ownerName);
    const lk = await api("GET", `/rewards/redemptions/lookup?code=${f.code}`);
    expectName(`R9${f.k}`, "REST rewards.redemptions.lookup: fulfilledBy.name", f, lk, lk.body?.data?.fulfilledBy?.name);
    const fu = await api("POST", `/rewards/redemptions/${f.rd}/fulfil`, { unitId: unit });
    expectName(`R10${f.k}`, "REST rewards.fulfil ซ้ำ: fulfilledBy.name", f, fu, fu.body?.data?.fulfilledBy?.name);

    const tg = await tool("member_get", { customerId: f.m });
    expectName(`T1${f.k}`, "MCP/ผู้ช่วย member_get", f, tg, (tg.data?.data ?? tg.data)?.profile?.ownerName);
    const th = await tool("member_history", { customerId: f.m });
    expectName(`T3${f.k}`, "MCP/ผู้ช่วย member_history", f, th, ((th.data?.data ?? th.data)?.items ?? []).filter((x: Any) => x.actor?.id === f.u.id).map((x: Any) => x.actor.name));
    const tr = await tool("review_get", { reviewId: f.review });
    expectName(`T4${f.k}`, "MCP/ผู้ช่วย review_get", f, tr, (tr.data?.data ?? tr.data)?.repliedByName);
    const ts = await tool("segment_get", { segmentId: f.seg });
    expectName(`T5${f.k}`, "MCP/ผู้ช่วย segment_get", f, ts, (ts.data?.data ?? ts.data)?.ownerName);
    const tl = await tool("member_reward_lookup", { code: f.code });
    expectName(`T2${f.k}`, "MCP/ผู้ช่วย member_reward_lookup", f, tl, (tl.data?.data ?? tl.data)?.fulfilledBy?.name);

    const ag = await app("GET", `/members/${f.m}`);
    expectName(`A1${f.k}`, "ประตูแอป members.get", f, ag, profileNames(ag.body?.data));
    const ah = (ag.body?.data?.history ?? []).filter((h: Any) => h.actor?.id === f.u.id);
    expectName(`A5${f.k}`, "ประตูแอป members.get: history[].actor.name", f, rowOf(ag, ah), ah.map((h: Any) => h.actor.name));
    const al = await app("GET", `/rewards/redemptions/lookup?code=${f.code}`);
    expectName(`A2${f.k}`, "ประตูแอป rewards.redemptions.lookup", f, al, al.body?.data?.fulfilledBy?.name, true);
    const af = await app("POST", `/rewards/redemptions/${f.rd}/fulfil`, { unitId: unit });
    expectName(`A3${f.k}`, "ประตูแอป rewards.fulfil ซ้ำ", f, af, af.body?.data?.fulfilledBy?.name, true);

    const cs = via({ authorization: `Bearer ${(await CS.mintCustomerSession(f.m, { userAgent: TAG })).token}` });
    const me = await cs("GET", "/me");
    expectName(`C1${f.k}`, "เลนลูกค้า me.get: ฟิลด์ชี้พนักงาน", f, me, guideOf(me.body?.data));
    const page = await ME.meGet(ctx, customerActor(f.m), f.m);
    expectName(`C3${f.k}`, "หน้าเว็บลูกค้า /m (meGet ที่หน้าเรียกตรง)", f, { text: JSON.stringify(page) }, guideOf(page));
    const mh = await cs("GET", "/me/history");
    chk(`C2${f.k}`, `เลนลูกค้า me.history ไม่มีชื่อ/อีเมลพนักงาน (${f.what})`, mh.status === 200 && !mh.text.includes(MAIL) && !mh.text.includes(real), sum(mh));
  }
  {
    const [log, rvs, sgs, rds, ards] = [await api("GET", "/privacy/access-log?take=50"), await api("GET", "/reviews"), await api("GET", "/segments"), await api("GET", "/rewards/redemptions"), await app("GET", "/rewards/redemptions")];
    for (const f of fx) {
      const lg = items(log).filter((x) => x.userId === f.u.id);
      expectName(`R4${f.k}`, "REST privacy.accessLog: userName", f, rowOf(log, lg), lg.map((x) => x.userName));
      expectName(`R6${f.k}`, "REST reviews.list: repliedByName", f, rowOf(rvs, only(items(rvs), f.review)), only(items(rvs), f.review)?.repliedByName);
      expectName(`R8${f.k}`, "REST segments.list: ownerName", f, rowOf(sgs, only(items(sgs), f.seg)), only(items(sgs), f.seg)?.ownerName);
      expectName(`R11${f.k}`, "REST rewards.redemptions.list: fulfilledByName", f, rowOf(rds, only(items(rds), f.rd)), only(items(rds), f.rd)?.fulfilledByName);
      expectName(`A4${f.k}`, "ประตูแอป rewards.redemptions.list", f, rowOf(ards, only(items(ards), f.rd)), only(items(ards), f.rd)?.fulfilledByName, true);
    }
    const cmp = await api("GET", `/members/duplicates/${await pair(fx[0]!, fx[1]!)}`);
    chk("R12", "REST members.duplicates.compare: โปรไฟล์สองฝั่งไม่มีอีเมลพนักงาน", cmp.status === 200 && !!cmp.body.data.a && !!cmp.body.data.b && !cmp.text.includes(MAIL), cmp.status === 200 ? cut(cmp.text.slice(Math.max(0, cmp.text.indexOf(MAIL) - 60)), 160) : sum(cmp));
  }

  // ═══ เหตุผลของคำขอแต้มเก็บชื่อผู้ขอเป็นข้อความ (`point/purchase.ts` requestReason) → ออกทางสมุดแต้มหลังอนุมัติ ═══
  {
    await approval.createPolicy({ tenantId: t }, { name: "ปรับแต้ม", entityType: "member.point.adjust", steps: [{ order: 1, approverRole: "OWNER" }] });
    const { applyPointAdjustApproved } = (await import("@/lib/modules/point/adjust" as string)) as Any;
    for (const f of fx) {
      const asked = must(await (await appOf(f.u.id))("POST", `/members/${f.m}/points/earn-purchase`, { amountSatang: 2_500_000, unitId: unit }), "ขอแต้มเกินเพดาน");
      await applyPointAdjustApproved({ tenantId: t, approvalRequestId: asked.approvalRequestId, approved: true });
      const led = await api("GET", `/members/${f.m}/points/ledger`);
      const row = items(led).find((x) => String(x.reason ?? "").includes("ผู้ขอ:"));
      chk(`R13${f.k}`, `REST points.ledger: เหตุผลที่มีชื่อผู้ขอไม่มีอีเมล (${f.what})`, asked.pending === true && !!row && !led.text.includes(MAIL) && (f.shown === NAMELESS ? !f.u.name || !row.reason.includes(f.u.name) : row.reason.includes(real)), row ?? sum(led));
    }
  }

  // ═══ W. หน้าเว็บคงเดิม — บริการที่หน้าเว็บเรียกตรง (ผู้ใช้ล็อกอิน ไม่ใช่คีย์ API) ═══
  {
    const boss = toMemberActor(owner.id, { role: "OWNER", permissions: {}, unitAccess: ["*"] });
    const M = async (p: string) => (await import(`@/lib/modules/${p}` as string)) as Any;
    const [PR, HI, PV, RV, SG, RW] = await Promise.all(["member/profile", "member/history", "member/privacy", "member/reviews", "member/segments", "reward/v2"].map(M));
    const rctx = { tenantId: t, systemId: sys.REWARD, memberSystemId: sys.MEMBER, pointSystemId: sys.POINT, actorUserId: owner.id };
    const [logs, revs, sgl, rdl] = [await PV.listAccessLog(ctx, boss, { take: 50 }), await RV.listReviews(ctx, boss, {}), await SG.listSegments(ctx, boss), await RW.listRedemptionsV2(rctx, {})];
    for (const f of fx) {
      const was = f.u.name ?? f.u.email;
      const [p, h, lk] = [await PR.getMember360(ctx, boss, f.m), await HI.listHistory(ctx, boss, f.m, { take: 50 }), await RW.lookupRedemption(rctx, { code: f.code })];
      const got = {
        ownerName: p.profile.ownerName, owner: p.profile.owner?.name, guide: guideOf(p),
        history: h.items.find((x: Any) => x.actor?.id === f.u.id)?.actor.name, log: logs.find((x: Any) => x.userId === f.u.id)?.userName,
        review: revs.items.find((x: Any) => x.id === f.review)?.repliedByName, segment: sgl.find((x: Any) => x.id === f.seg)?.ownerName,
        redemption: rdl.find((x: Any) => x.id === f.rd)?.fulfilledByName, lookup: lk?.fulfilledBy?.name,
      };
      chk(`W1${f.k}`, `ทางหน้าเว็บได้ค่าเดิมทั้ง 9 ช่อง (${f.what})`, Object.values(got).every((v) => v === was), { ควรเป็น: was, got });
    }
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, e instanceof Error ? `${e.message.slice(-500)} ${e.stack?.split("\n").filter((l) => l.includes("staff-name")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await new Promise((r) => setTimeout(r, 1500));
  for (const x of [...KEYS, ...USERS, ...TENANTS]) await del(() => P.chatRateBucket.deleteMany({ where: { key: { contains: x } } }));
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
  if (ids.length > 0) {
    const inList = ids.map((x) => `'${x}'`).join(",");
    const dirty = async () => ((await P.$queryRawUnsafe(tables.map((n) => `SELECT '${n}' AS t WHERE EXISTS (SELECT 1 FROM "${n}" WHERE "tenantId" IN (${inList}))`).join(" UNION ALL "))) as Any[]).map((r) => r.t as string);
    let left = await dirty();
    for (let pass = 0; pass < 6 && left.length > 0; pass++) {
      for (const id of ids) for (const n of left) await del(() => P.$transaction([P.$executeRaw`SELECT set_config('shark.ledger_purge', ${id}, true)`, P.$executeRawUnsafe(`DELETE FROM "${n}" WHERE "tenantId" = '${id}'`)]));
      left = await dirty();
    }
    for (const id of ids) await del(() => P.tenant.delete({ where: { id } }));
    for (const id of USERS) await del(() => P.user.delete({ where: { id } }));
    chk("CLEAN", "เก็บกวาดครบ", left.length === 0 && (await P.tenant.count({ where: { id: { in: ids } } })) === 0 && (await P.user.count({ where: { id: { in: USERS } } })) === 0, left.join(" "));
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Member ชื่อพนักงาน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
