// QC — ข้อเสนอแลกรางวัลของ AI (`reward_redeem`) ลงมือผ่านทางแลกรุ่นใหม่ `redeemV2` (2 ม.ค. 2570)
//   A แลกสำเร็จ: แถว แต้ม สต็อก เหตุการณ์ แบบเดียวกับที่ปุ่มหน้าเว็บและเครื่องมือของทะเบียนสมาชิกทำ
//   B ตัดเท่าที่การ์ดแสดง: แต้มเปลี่ยน/ปิด/หมด/ใช้ตรา/ใบรูปเก่า · เงื่อนไขของรางวัลรุ่นใหม่
//   C แลกครั้งเดียว: กดซ้ำ กดพร้อมกัน สายหลุด · D สาขา ระบบสมาชิก ร้าน สิทธิ์ · E สถานะสมาชิก · F แผน
//   G ยอดจริงต่างจากการ์ด (แต้ม/ตรา) คำเตือน บันทึก · ช่องแข่งหลังด่าน · คีย์ถูกใช้ก่อน · ชื่อรางวัลเปลี่ยน · สถานะสมาชิกหลังด่านมองเห็น
// ร้านชั่วคราวของตัวเอง (slug `qc-aired-`) ลบเมื่อจบ · ไม่เรียกโมเดล/บริการจริง
// รัน: bash /root/projects/shark-native-kfix/scripts/studio-run.sh qc qc-ai-reward-redeem (ฐาน QC เท่านั้น)
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-ai-reward-redeem"); // 🔴 กัน prod
const { createRequire } = await import("node:module");
const { resolve: resolvePath } = await import("node:path");
const { AsyncLocalStorage } = await import("node:async_hooks");
/** คนที่ล็อกอินหน้าเว็บ (ปุ่มแลกของเว็บอ่านจากที่นี่) */
const SESSION = { tenantId: "", uid: "u-owner", m: { role: "OWNER", unitAccess: ["*"], permissions: {} } as Record<string, unknown> };
const nreq = createRequire(import.meta.url);
const putModule = (absPath: string, exports: Record<string, unknown>) => {
  nreq.cache[absPath] = { id: absPath, filename: absPath, path: resolvePath(absPath, ".."), loaded: true, exports, children: [], paths: [] } as never;
};
putModule(resolvePath(import.meta.dirname, "..", "src/lib/core/context.ts"), {
  requireTenant: async () => ({ user: { id: SESSION.uid, email: "qc@example.com", name: "QC" }, memberships: [], active: { tenantId: SESSION.tenantId, userId: SESSION.uid, tenant: { id: SESSION.tenantId, name: "QC", status: "ACTIVE" }, ...SESSION.m } }),
  requireAuth: async () => ({ user: { id: "u-owner" }, memberships: [], active: null }),
  requireMembership: async () => ({}),
  getAuth: async () => null,
});
putModule(nreq.resolve("next/cache"), { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: <T,>(f: T) => f });

const { prisma } = await import("@/lib/core/db");
const tools = await import("@/lib/ai/tools");
const actorMod = await import("@/lib/ai/actor");
const props = await import("@/lib/ai/proposals");
const plans = await import("@/lib/ai/plans");
const owner$ = await import("@/lib/ai/conversation-owner");
const { getAccess } = await import("@/lib/ai/secretary/access");
const sys = await import("@/lib/modules/system/service");
const point = await import("@/lib/modules/point/service");
const { redeemRewardAction } = await import("@/lib/modules/reward/reward-actions");

type J = Record<string, unknown>;
type M = { role: "OWNER" | "MANAGER" | "STAFF"; unitAccess: string[]; permissions: Record<string, unknown> };
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, name: string, ok: boolean, act: unknown = "") => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${name}${ok ? "" : ` — ได้: ${(typeof act === "string" ? act : JSON.stringify(act)).slice(0, 1100)}`}`);
};
const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
let seq = 0;
const OWNER: M = { role: "OWNER", unitAccess: ["*"], permissions: {} };
const tids: string[] = [];
const RAW = /QC:|Connection|terminated|prisma|Invalid|undefined/i;

/** ร้าน: สาขา A+B ใช้ชุดสมาชิก/แต้ม/รางวัลเดียวกัน · สาขา C มีชุดของตัวเอง (คนละระบบสมาชิก) */
async function openShop(no: number) {
  const tid = (await prisma.tenant.create({ data: { name: `QC AIRED ${no}`, slug: `qc-aired-${no}-${stamp}` } })).id;
  tids.push(tid);
  const mk = (name: string) => prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name, slug: `air-${stamp}-${no}-${++seq}` } });
  const A = await mk("สาขาเอ"), B = await mk("สาขาบี"), C = await mk("สาขาซี");
  const s = await sys.ensureUnitSystems(tid, A.id, A.name);
  for (const t of ["MEMBER", "POINT", "REWARD"] as const) await sys.linkUnit(tid, s[t], B.id);
  const sC = await sys.ensureUnitSystems(tid, C.id, C.name);
  const access = await getAccess(tid);
  const convOf = async (uid: string, m: M) => (await prisma.aiConversation.create({ data: { id: owner$.newConversationId({ tenantId: tid, actor: actorMod.aiMemberActor(tid, uid, m) }), tenantId: tid, title: "qc" } })).id;
  return {
    tid, A, B, C, s, sC, convOf,
    member: async (points: number, more: J = {}) => {
      const code = `RD${String(++seq).padStart(4, "0")}`;
      const c = await prisma.customer.create({ data: { tenantId: tid, memberSystemId: s.MEMBER, memberCode: code, name: `คุณ${code}`, homeUnitId: A.id, ...more } });
      if (points > 0) await point.earn({ tenantId: tid, systemId: s.POINT, customerId: c.id, amountSatang: points * 2500, sourceModule: "qc", refType: "QC", refId: code, idempotencyKey: `qc-${c.id}` });
      return { id: c.id, code };
    },
    reward: (pointsCost: number, more: J = {}) => prisma.reward.create({ data: { tenantId: tid, systemId: s.REWARD, name: `ของ${++seq}ชิ้น`, pointsCost, ...more } }),
    tool: async (name: string, args: J, uid = "u-owner", m: M = OWNER) => {
      const conv = await convOf(uid, m);
      const text = await tools.runTool({ tenantId: tid, actor: actorMod.aiMemberActor(tid, uid, m), access, conversationId: conv }, name, args);
      const row = await prisma.aiProposal.findFirst({ where: { tenantId: tid, conversationId: conv }, select: { id: true, summary: true } });
      return { text, pid: row?.id ?? "", card: row?.summary ?? "" };
    },
  };
}

const press = async (tid: string, pid: string, uid = "u-owner", m: M = OWNER) => {
  if (!pid) return { ok: false, note: "ไม่มีใบ", status: "" };
  const r = await props.executeProposal(m, { tenantId: tid }, pid, { userId: uid, confirm2x: true });
  const row = await prisma.aiProposal.findUnique({ where: { id: pid }, select: { status: true } });
  return { ok: r.ok, note: r.note, status: row?.status ?? "" };
};
const redeemed = (customerId: string) => prisma.rewardRedemption.findMany({ where: { customerId }, orderBy: { createdAt: "asc" } });
const balance = async (systemId: string, customerId: string) => (await prisma.pointBalance.findFirst({ where: { systemId, customerId } }))?.balance ?? 0;

// ── จำลองฐานสะดุดตอนลงธุรกรรมแลก ──
const tx$ = prisma as unknown as { $transaction: (...a: unknown[]) => Promise<unknown> };
const realTx = tx$.$transaction;
const red$ = prisma.rewardRedemption as unknown as { findUnique: (a: unknown) => Promise<unknown> };
const realRed = red$.findUnique;
const rw$ = prisma.reward as unknown as { findFirst: (a: unknown) => Promise<unknown> };
const realRw = rw$.findFirst;
const inside = new AsyncLocalStorage<true>();
/** after = แลกลงฐานแล้วคำตอบหาย · before = ไม่ถึงฐาน · blind = หลังสะดุดอ่านใบแลกไม่ได้ */
const cut = async <T,>(customerId: string, how: "after" | "before", blind: boolean, fn: () => Promise<T>): Promise<{ v: T; hits: number }> => {
  let hits = 0;
  tx$.$transaction = async (...a: unknown[]) => {
    if (!inside.getStore() || hits > 0) return realTx.apply(prisma, a);
    if (how === "before") { hits += 1; throw new Error("QC: Connection terminated unexpectedly"); }
    const v = await realTx.apply(prisma, a);
    if ((await prisma.rewardRedemption.count({ where: { customerId } })) > 0) { hits += 1; throw new Error("QC: Connection terminated unexpectedly"); }
    return v;
  };
  if (blind) red$.findUnique = async (a: unknown) => { if (hits > 0) throw new Error("QC: ฐานยังต่อไม่ติด"); return realRed.call(prisma.rewardRedemption, a); };
  try { return { v: await inside.run(true, fn), hits }; } finally { tx$.$transaction = realTx; red$.findUnique = realRed; }
};

/** แทรก `act` ครั้งเดียว หลังคำถามแรกของใบที่กำลังกด: key = หลังอ่านว่าคีย์ของใบว่าง · price = ก่อนระบบรางวัลอ่านราคา (หลังด่านทุกด่านของใบ) */
const during = async <T,>(at: "key" | "price", act: () => Promise<unknown>, fn: () => Promise<T>): Promise<{ v: T; hits: number }> => {
  let hits = 0;
  if (at === "key") red$.findUnique = async (a: unknown) => { const v = await realRed.call(prisma.rewardRedemption, a); if (hits === 0 && inside.getStore()) { hits += 1; await act(); } return v; };
  else rw$.findFirst = async (a: unknown) => { if (hits === 0 && inside.getStore()) { hits += 1; await act(); } return realRw.call(prisma.reward, a); };
  try { return { v: await inside.run(true, fn), hits }; } finally { if (at === "key") red$.findUnique = realRed; else rw$.findFirst = realRw; }
};
/** เขียนผลของใบไม่ได้ (ทุกครั้งที่ลอง) ระหว่าง `fn` */
const ext$ = prisma as unknown as { $extends: (x: unknown) => unknown };
const realExt = ext$.$extends;
const noSave = async <T,>(fn: () => Promise<T>): Promise<{ v: T; hits: number }> => {
  let hits = 0;
  ext$.$extends = (x: unknown) => new Proxy(realExt.call(prisma, x) as Record<string | symbol, unknown>, { get: (q, k) => {
    const model = Reflect.get(q, k) as Record<string | symbol, unknown>;
    if (k !== "aiProposal") return model;
    return new Proxy(model, { get: (m, op) => {
      const real = m[op];
      if (op !== "updateMany" || typeof real !== "function") return real;
      return async (a: { data?: J }) => { if (a.data?.resultNote) { hits += 1; throw new Error("QC: Connection terminated unexpectedly"); } return (real as (y: unknown) => Promise<unknown>).call(m, a); };
    } });
  } });
  try { return { v: await fn(), hits }; } finally { ext$.$extends = realExt; }
};

try {
  const S = await openShop(1);
  SESSION.tenantId = S.tid;
  const offer = (rewardName: string, memberCode: string, uid?: string, m?: M) => S.tool("reward_redeem", { rewardName, memberCode }, uid, m);

  console.log("── A แลกสำเร็จ = แบบเดียวกับหน้าเว็บ/ทะเบียนสมาชิก ──");
  {
    const rw = await S.reward(30, { stock: 9, pickupDays: 5 });
    const [viaAi, viaWeb, viaTool] = [await S.member(100), await S.member(100), await S.member(100)];
    const o = await offer(rw.name, viaAi.code);
    const r = await press(S.tid, o.pid);
    const w = await redeemRewardAction({ systemId: S.s.MEMBER, rewardId: rw.id, customerId: viaWeb.id, idempotencyKey: `qc-web-${stamp}` });
    const t = await S.tool("member_rewards_redeem", { customerId: viaTool.id, rewardId: rw.id });
    const tr = await press(S.tid, t.pid);
    const shape = async (customerId: string) => {
      const [x, ...rest] = await redeemed(customerId);
      if (!x) return { rows: 0 };
      const led = await prisma.pointLedger.findMany({ where: { tenantId: S.tid, customerId, delta: { lt: 0 } } });
      const ev = await prisma.outboxEvent.findMany({ where: { tenantId: S.tid, type: "reward.redeemed", idempotencyKey: `reward.redeemed#${x.id}` } });
      return {
        rows: 1 + rest.length, systemId: x.systemId, rewardId: x.rewardId, pointsCost: x.pointsCost, status: x.status, redeemedUnitId: x.redeemedUnitId,
        code: x.code.length, qr: (x.qrCode ?? "").length >= 12, key: !!x.idempotencyKey, days: x.expiresAt ? Math.round((x.expiresAt.getTime() - x.createdAt.getTime()) / 86_400_000) : null,
        ledger: led.map((l) => [l.type, l.delta, l.refType, l.refId === x.id, l.unitId, l.systemId]), events: ev.map((e) => [e.unitId, e.systemId]), left: await balance(S.s.POINT, customerId),
      };
    };
    const [a, b, c] = [await shape(viaAi.id), await shape(viaWeb.id), await shape(viaTool.id)];
    chk("RR-A1", "แลกผ่านข้อเสนอของ AI สำเร็จ: แถวมีรหัสสแกน วันหมดอายุรับของ คีย์กันซ้ำ · แต้มตัดอ้างใบแลก · ยิงเหตุการณ์", r.ok && a.rows === 1 && a.qr === true && a.key === true && a.days === 5 && a.events?.length === 1 && JSON.stringify(a.ledger) === JSON.stringify([["BURN", -30, "RewardRedemption", true, S.A.id, S.s.POINT]]), [r, a]);
    chk("RR-A2", "ผลเท่ากับปุ่มแลกของหน้าเว็บ ทุกช่องที่เทียบ", w.ok && JSON.stringify(a) === JSON.stringify(b), [a, b, w]);
    chk("RR-A3", "ผลเท่ากับเครื่องมือแลกของทะเบียนสมาชิก (ทางเดียวกับ API)", tr.ok && JSON.stringify(a) === JSON.stringify(c), [a, c, t.text, tr]);
    chk("RR-A4", "การ์ดแสดง 30 แต้ม · ตัดจริง 30 · สต็อกลดหนึ่งต่อครั้ง · ข้อความสำเร็จมีรหัสรับของจริง", o.card.includes("30 แต้ม") && a.left === 70 && (await prisma.reward.findUniqueOrThrow({ where: { id: rw.id } })).stock === 6 && r.note.includes((await redeemed(viaAi.id))[0]?.code ?? "ไม่มี"), [o.card, r, a.left]);
    const rs = await S.reward(30, { pickupDays: 5 });
    const clerk: M = { role: "STAFF", unitAccess: [S.A.id], permissions: { "reward.redemption.create": true, "member.loyalty.read": true, "member.customer.read": true } };
    const [sAi, sWeb] = [await S.member(100), await S.member(100)];
    const so = await offer(rs.name, sAi.code, "u-a", clerk), sr = await press(S.tid, so.pid, "u-a", clerk);
    Object.assign(SESSION, { uid: "u-a", m: clerk });
    const sw = await redeemRewardAction({ systemId: S.s.MEMBER, rewardId: rs.id, customerId: sWeb.id, idempotencyKey: `qc-webs-${stamp}` });
    Object.assign(SESSION, { uid: "u-owner", m: OWNER });
    const [d, e] = [await shape(sAi.id), await shape(sWeb.id)];
    chk("RR-A5", "พนักงานจำกัดสาขา: ผลเท่ากับปุ่มของหน้าเว็บที่คนเดียวกันกด ทุกช่องที่เทียบ (รวมสาขาที่แลก)", sr.ok && sw.ok && d.rows === 1 && d.redeemedUnitId === S.A.id && JSON.stringify(d) === JSON.stringify(e), [d, e, sr, sw]);
  }

  console.log("── B ตัดเท่าที่การ์ดแสดง ──");
  {
    /** ไม่แลกและแต้มครบ */
    const quiet = async (id: string) => (await redeemed(id)).length === 0 && (await balance(S.s.POINT, id)) === 500;
    /** เสนอ → แก้รางวัล → กด */
    const after = async (cost: number, data: J, more: J = {}) => {
      const rw = await S.reward(cost, more), who = await S.member(500);
      const o = await offer(rw.name, who.code);
      await prisma.reward.update({ where: { id: rw.id }, data });
      const r = await press(S.tid, o.pid);
      return { o, r, kept: await quiet(who.id) };
    };
    let x = await after(20, { pointsCost: 40 });
    chk("RR-B1", "แต้มที่ใช้เปลี่ยนหลังเสนอ = ไม่แลก ให้สั่งใหม่ ใบยังรอ ไม่ตัดยอดใหม่", x.o.pid !== "" && !x.r.ok && x.r.status === "PENDING" && /20.*40.*สั่งใหม่/.test(x.r.note) && x.kept, x);
    x = await after(20, { active: false });
    chk("RR-B2", "รางวัลถูกปิดหลังเสนอ = ไม่แลก", x.o.pid !== "" && !x.r.ok && /สั่งใหม่/.test(x.r.note) && x.kept, x);
    x = await after(20, { stock: 0 }, { stock: 1 });
    chk("RR-B3", "รางวัลหมดหลังเสนอ = ไม่แลก บอกว่าหมด ใบปิดเป็นไม่สำเร็จ", x.o.pid !== "" && !x.r.ok && x.r.status === "FAILED" && /หมด/.test(x.r.note) && !RAW.test(x.r.note) && x.kept, x);
    x = await after(20, { endAt: new Date(Date.now() - 3_600_000) });
    chk("RR-B4", "รางวัลหมดเขตหลังเสนอ = ไม่แลก", x.o.pid !== "" && !x.r.ok && /หมดเขต/.test(x.r.note) && x.kept, x);
    const card = await prisma.stampCard.create({ data: { tenantId: S.tid, systemId: S.s.MEMBER, name: "ใบตรา", slots: 10, ruleKind: "MANUAL", ruleConfig: {}, rewardKind: "POINTS", rewardConfig: { points: 1 } } });
    x = await after(20, { stampCardId: card.id, stampsCost: 3 });
    chk("RR-B5", "ร้านเพิ่มตราเข้าเป็นราคาหลังเสนอ = ไม่แลก (การ์ดไม่ได้บอกตรา)", x.o.pid !== "" && !x.r.ok && x.r.status === "PENDING" && /ตรา/.test(x.r.note) && x.kept, x);
    const m = await S.member(500), both = await S.reward(20, { stampCardId: card.id, stampsCost: 3 });
    const bo = await offer(both.name, m.code);
    chk("RR-B6", "รางวัลที่ต้องใช้ตราด้วย = ไม่ออกการ์ด บอกให้แลกที่หน้าสมาชิก", bo.pid === "" && /ตรา/.test(bo.text) && /หน้าสมาชิก/.test(bo.text), bo);
    const tier = await S.reward(20, { tierDefIds: ["ไม่มีระดับนี้"] }), other = await S.reward(20, { unitIds: [S.C.id] }), cap = await S.reward(20, { perMemberMonthly: 1 });
    const t1 = await press(S.tid, (await offer(tier.name, m.code)).pid), t2 = await press(S.tid, (await offer(other.name, m.code)).pid);
    chk("RR-B7", "เงื่อนไขของรางวัลรุ่นใหม่ (ระดับ · สาขาที่ร่วม) ใช้กับ AI ด้วย", !t1.ok && /ระดับ/.test(t1.note) && !t2.ok && /สาขา/.test(t2.note) && (await quiet(m.id)), [t1, t2]);
    const poor = await S.member(10), dear = await S.reward(11);
    const p = await press(S.tid, (await offer(dear.name, poor.code)).pid);
    chk("RR-B8", "แต้มไม่พอ = ไม่แลก บอกว่ามีเท่าไร ไม่ตัดแต้ม ใบปิดเป็นไม่สำเร็จ", !p.ok && p.status === "FAILED" && /ไม่พอ/.test(p.note) && (await redeemed(poor.id)).length === 0 && (await balance(S.s.POINT, poor.id)) === 10, p);
    const m2 = await S.member(100);
    const c1 = await press(S.tid, (await offer(cap.name, m2.code)).pid), c2 = await press(S.tid, (await offer(cap.name, m2.code)).pid);
    chk("RR-B9", "โควตาต่อเดือนของรางวัล: ใบที่สองไม่แลก", c1.ok && !c2.ok && /เดือน/.test(c2.note) && (await redeemed(m2.id)).length === 1 && (await balance(S.s.POINT, m2.id)) === 80, [c1, c2]);
    // ใบรูปเก่า
    const old = await S.reward(20), mo = await S.member(500);
    const made = async (payload: J) => press(S.tid, (await props.createProposal({ tenantId: S.tid }, { conversationId: await S.convOf("u-owner", OWNER), kind: "reward_redeem", summary: "ใบเก่า", payload })).id);
    const olds = [await made({ rewardName: old.name, memberCode: mo.code }), await made({ rewardName: old.name, memberCode: mo.code, customerId: mo.id, rewardId: old.id })];
    chk("RR-B10", "ใบรูปเก่า (ไม่มีรหัส · มีรหัสแต่ไม่มีแต้มที่ตรึง) = ไม่แลก ให้สั่งใหม่ ใบยังรอ", olds.every((y) => !y.ok && y.status === "PENDING" && /สั่งใหม่/.test(y.note)) && (await quiet(mo.id)), olds);
    // ร้านแก้แต้มในเสี้ยววินาทีระหว่างตรวจกับตัด
    const race = await S.reward(20), m3 = await S.member(100);
    const ro = await offer(race.name, m3.code);
    let raced = false;
    rw$.findFirst = async (a: unknown) => { if (!raced && inside.getStore()) { raced = true; await prisma.reward.update({ where: { id: race.id }, data: { pointsCost: 45 } }); } return realRw.call(prisma.reward, a); };
    const rr = await inside.run(true, () => press(S.tid, ro.pid));
    rw$.findFirst = realRw;
    const took = 100 - (await balance(S.s.POINT, m3.id));
    chk("RR-B11", "แต้มเปลี่ยนพอดีหลังตรวจ: บริการรุ่นใหม่ไม่รับยอดที่คาดไว้ ⇒ คำตอบต้องบอกยอดที่ตัดจริงและยอดบนการ์ด ไม่เงียบ", raced && took === 45 && /20/.test(rr.note) && /45/.test(rr.note) && /ยกเลิก/.test(rr.note), [raced, took, rr]);
  }

  console.log("── C แลกครั้งเดียว ──");
  {
    const rw = await S.reward(10);
    const once = async (id: string) => (await redeemed(id)).length === 1 && (await balance(S.s.POINT, id)) === 90;
    const m1 = await S.member(100);
    const o1 = await offer(rw.name, m1.code);
    const [p1, p2] = [await press(S.tid, o1.pid), await press(S.tid, o1.pid)];
    chk("RR-C1", "กดซ้ำ = บอกว่าทำไปแล้ว ตัดครั้งเดียว", p1.ok && !p2.ok && p2.note.includes("ทำไปแล้ว") && (await once(m1.id)), [p1, p2]);
    const m2 = await S.member(100);
    const o2 = await offer(rw.name, m2.code);
    const both = await Promise.all([press(S.tid, o2.pid), press(S.tid, o2.pid, "u-owner2"), press(S.tid, o2.pid)]);
    chk("RR-C2", "กดพร้อมกันสามครั้ง = สำเร็จครั้งเดียว ตัดครั้งเดียว", both.filter((y) => y.ok).length === 1 && (await once(m2.id)), both);
    const m3 = await S.member(100);
    const payload = { rewardName: rw.name, memberCode: m3.code, customerId: m3.id, rewardId: rw.id, pointsCost: 10 };
    const runs = [await props.runKind(OWNER, S.tid, "reward_redeem", payload, `qcrun-${stamp}`, "u-owner").catch(String), await props.runKind(OWNER, S.tid, "reward_redeem", payload, `qcrun-${stamp}`, "u-owner").catch(String)];
    chk("RR-C3", "ลงมือซ้ำด้วยรหัสอ้างอิงเดิม = ได้ใบแลกเดิม รหัสรับของเดิม ไม่ตัดอีก", runs[0] === runs[1] && runs[0]!.includes("โค้ดรับของ") && (await once(m3.id)), runs);
    const m4 = await S.member(100);
    const o4 = await offer(rw.name, m4.code);
    const k4 = await cut(m4.id, "after", false, () => press(S.tid, o4.pid));
    chk("RR-C4", "แลกลงแล้วแต่สายหลุด = ค้นเจอใบแลก ตอบว่าสำเร็จพร้อมรหัสจริง ตัดครั้งเดียว", k4.hits === 1 && k4.v.ok && k4.v.status === "EXECUTED" && k4.v.note.includes((await redeemed(m4.id))[0]?.code ?? "ไม่มี") && (await once(m4.id)), k4);
    const m5 = await S.member(100);
    const o5 = await offer(rw.name, m5.code);
    const k5 = await cut(m5.id, "after", true, () => press(S.tid, o5.pid));
    const again = await press(S.tid, o5.pid);
    chk("RR-C5", "แลกลงแล้ว สายหลุด และค้นไม่ได้ = ไม่ทราบผล ให้ตรวจก่อนสั่งใหม่ · กดซ้ำไม่ตัดอีก · ไม่มีข้อความดิบ", k5.hits === 1 && [k5.v, again].every((y) => !y.ok && y.note.includes("ไม่ทราบผล") && y.note.includes("ตรวจที่รายการจริงก่อน") && !RAW.test(y.note)) && (await once(m5.id)), [k5, again]);
    const m6 = await S.member(100);
    const o6 = await offer(rw.name, m6.code);
    const k6 = await cut(m6.id, "before", false, () => press(S.tid, o6.pid));
    chk("RR-C6", "สายหลุดก่อนถึงฐาน = ไม่บอกว่าสำเร็จ ไม่มีข้อความดิบ แต้มครบ", k6.hits === 1 && !k6.v.ok && k6.v.note.includes("ไม่ทราบผล") && !RAW.test(k6.v.note) && (await redeemed(m6.id)).length === 0 && (await balance(S.s.POINT, m6.id)) === 100, k6);
    const m7 = await S.member(100), squat = await S.member(100);
    const o7 = await offer(rw.name, m7.code);
    await redeemRewardAction({ systemId: S.s.MEMBER, rewardId: rw.id, customerId: squat.id, idempotencyKey: `ai-${o7.pid}` });
    const k7 = await press(S.tid, o7.pid);
    chk("RR-C7", "มีใบแลกของคนอื่นใช้คีย์เดียวกันอยู่ก่อน = ไม่อ้างใบนั้นว่าเป็นผลของเรา", !k7.ok && !k7.note.includes((await redeemed(squat.id))[0]?.code ?? "ไม่มี") && (await redeemed(m7.id)).length === 0, k7);
    const last = await S.reward(10, { stock: 1 }), [n1, n2] = [await S.member(100), await S.member(100)];
    const [q1, q2] = [await offer(last.name, n1.code), await offer(last.name, n2.code)];
    const fight = await Promise.all([press(S.tid, q1.pid), press(S.tid, q2.pid)]);
    chk("RR-C8", "ชิ้นสุดท้าย สองใบกดพร้อมกัน = ได้คนเดียว อีกคนไม่เสียแต้ม สต็อกไม่ติดลบ", fight.filter((y) => y.ok).length === 1 && (await prisma.reward.findUniqueOrThrow({ where: { id: last.id } })).stock === 0 && (await balance(S.s.POINT, n1.id)) + (await balance(S.s.POINT, n2.id)) === 190, fight);
    const m9 = await S.member(100), o9 = await offer(rw.name, m9.code);
    const k9 = await noSave(() => press(S.tid, o9.pid)), again9 = await press(S.tid, o9.pid);
    chk("RR-C9", "แลกสำเร็จแต่บันทึกผลของใบไม่ได้: คนกดยังได้รหัสรับของ · กดซ้ำ = ยังไม่ทราบผล ให้ตรวจก่อน ไม่ตัดอีก", k9.hits === 2 && k9.v.ok && k9.v.status === "EXECUTED" && k9.v.note.includes((await redeemed(m9.id))[0]?.code ?? "ไม่มี") && !again9.ok && /ไม่ทราบผล/.test(again9.note) && !RAW.test(again9.note) && (await once(m9.id)), [k9, again9]);
  }

  console.log("── D สาขา ระบบสมาชิก ร้าน สิทธิ์ ──");
  {
    const rw = await S.reward(10);
    const KEYS = { "reward.redemption.create": true, "member.loyalty.read": true };
    const staffA: M = { role: "STAFF", unitAccess: [S.A.id], permissions: KEYS };
    const mgrAB: M = { role: "MANAGER", unitAccess: [S.A.id, S.B.id], permissions: {} };
    const none = async (id: string) => (await redeemed(id)).length === 0 && (await balance(S.s.POINT, id)) === 100;
    const m1 = await S.member(100);
    const o1 = await offer(rw.name, m1.code, "u-a", staffA);
    const r1 = await press(S.tid, o1.pid, "u-a", staffA);
    chk("RR-D1", "[คุม] พนักงานสาขาเดียวแลกให้ลูกค้าสาขาตัวเอง = สำเร็จ บันทึกสาขาที่แลก", r1.ok && (await redeemed(m1.id))[0]?.redeemedUnitId === S.A.id, [o1, r1]);
    const m2 = await S.member(100);
    const o2 = await offer(rw.name, m2.code, "u-a", staffA);
    await prisma.customer.update({ where: { id: m2.id }, data: { homeUnitId: S.B.id } });
    const r2 = await press(S.tid, o2.pid, "u-a", staffA);
    chk("RR-D2", "ลูกค้าย้ายไปสาขาอื่นหลังเสนอ คนกดดูแลไม่ถึง = ไม่พบสมาชิก ไม่แลก ใบยังรอ", o2.pid !== "" && !r2.ok && r2.status === "PENDING" && /ไม่พบสมาชิก/.test(r2.note) && (await none(m2.id)), [o2, r2]);
    const blind = await offer(rw.name, m2.code, "u-a", staffA);
    chk("RR-D3", "เสนอให้ลูกค้าสาขาอื่นที่มองไม่เห็น = ไม่พบ ไม่ออกการ์ด", blind.pid === "" && /ไม่พบสมาชิก/.test(blind.text), blind);
    const m3 = await S.member(100);
    const o3 = await offer(rw.name, m3.code, "u-ab", mgrAB);
    const r3 = await press(S.tid, o3.pid, "u-ab", mgrAB);
    chk("RR-D4", "คนดูแลหลายสาขา = กติกาเดียวกับหน้าเว็บ (ต้องเลือกสาขา ใบนี้เลือกไม่ได้) ไม่เดาสาขา ใบยังรอ", o3.pid !== "" && !r3.ok && r3.status === "PENDING" && /หลายสาขา/.test(r3.note) && (await none(m3.id)), [o3, r3]);
    const bare: M = { role: "STAFF", unitAccess: ["*"], permissions: { "reward.redemption.create": true } };
    const o4 = await offer(rw.name, m3.code);
    const cv = await S.convOf("u-bare", bare);
    await prisma.aiProposal.update({ where: { id: o4.pid }, data: { conversationId: cv } });
    const r4 = await press(S.tid, o4.pid, "u-bare", bare);
    chk("RR-D5", "คนกดไม่มีสิทธิ์งานแต้ม/รางวัลของระบบสมาชิก = ไม่แลก ใบยังรอ (เหมือนปุ่มที่หน้าสมาชิก › รางวัล · หน้าระบบแลกรางวัลรุ่นเก่ายังกดได้ด้วยสิทธิ์ reward.redemption.create อย่างเดียว)", !r4.ok && r4.status === "PENDING" && /สิทธิ์/.test(r4.note) && (await none(m3.id)), r4);
    const giver: M = { role: "STAFF", unitAccess: [S.A.id], permissions: { "reward.redemption.create": true, "member.loyalty.fulfil": true } };
    const mg = await S.member(100), og = await offer(rw.name, mg.code);
    await prisma.aiProposal.update({ where: { id: og.pid }, data: { conversationId: await S.convOf("u-g", giver) } });
    const rg = await press(S.tid, og.pid, "u-g", giver);
    chk("RR-D9", "คนที่มีแค่สิทธิ์ส่งมอบของรางวัล (ไม่มีสิทธิ์อ่านแต้ม) = แลกได้ กติกาเดียวกับบริการแลกรุ่นใหม่ ตัดครั้งเดียว บันทึกสาขา", rg.ok && (await redeemed(mg.id)).length === 1 && (await redeemed(mg.id))[0]?.redeemedUnitId === S.A.id && (await balance(S.s.POINT, mg.id)) === 90, rg);
    const far = await prisma.customer.create({ data: { tenantId: S.tid, memberSystemId: S.sC.MEMBER, memberCode: `FAR${stamp.slice(-4)}`, name: "คุณคนละระบบ", homeUnitId: S.C.id } });
    const o5 = await offer(rw.name, far.memberCode!);
    const made = async (payload: J) => press(S.tid, (await props.createProposal({ tenantId: S.tid }, { conversationId: await S.convOf("u-owner", OWNER), kind: "reward_redeem", summary: "ใบ", payload })).id);
    const r5 = await made({ rewardName: rw.name, memberCode: far.memberCode, customerId: far.id, rewardId: rw.id, pointsCost: 10 });
    chk("RR-D6", "สมาชิกของระบบสมาชิกอื่นในร้าน = เสนอไม่ได้ และลงมือไม่ได้", o5.pid === "" && !r5.ok && /ไม่พบสมาชิก/.test(r5.note) && (await redeemed(far.id)).length === 0, [o5, r5]);
    const m6 = await S.member(100, { homeUnitId: S.C.id });
    const staffC: M = { role: "STAFF", unitAccess: [S.C.id], permissions: KEYS };
    const o6 = await offer(rw.name, m6.code);
    await prisma.aiProposal.update({ where: { id: o6.pid }, data: { conversationId: await S.convOf("u-c", staffC) } });
    const r6 = await press(S.tid, o6.pid, "u-c", staffC);
    chk("RR-D7", "คนกดดูแลเฉพาะสาขาที่ใช้ระบบสมาชิกอื่น = ไม่แลก แม้ลูกค้าสังกัดสาขานั้น", !r6.ok && r6.status === "PENDING" && /ระบบสมาชิก/.test(r6.note) && (await none(m6.id)), r6);
    const Z = await openShop(2);
    const zr = await Z.reward(10), zm = await Z.member(100);
    const z = [await made({ rewardName: zr.name, memberCode: m3.code, customerId: m3.id, rewardId: zr.id, pointsCost: 10 }), await made({ rewardName: rw.name, memberCode: zm.code, customerId: zm.id, rewardId: rw.id, pointsCost: 10 }), await press(Z.tid, o3.pid)];
    chk("RR-D8", "รางวัลร้านอื่น · สมาชิกร้านอื่น · กดใบของร้านอื่น = ไม่แลกทั้งสามแบบ ด้วยเหตุของแต่ละแบบ", z.every((y) => !y.ok) && /รางวัลที่เสนอไว้.*ปิดหรือถูกลบ/.test(z[0]!.note) && /ไม่พบสมาชิกที่เสนอไว้/.test(z[1]!.note) && /ไม่พบข้อเสนอ/.test(z[2]!.note) && (await none(m3.id)) && (await redeemed(zm.id)).length === 0, z);
  }

  console.log("── E สถานะสมาชิก ──");
  {
    const rw = await S.reward(10), keep = await S.member(0);
    for (const [no, status, word] of [[1, "SUSPENDED", /ระงับ/], [2, "MERGED", /ถูกรวม/], [3, "CLOSED", /ปิดบัญชี/]] as const) {
      const m = await S.member(100);
      const o = await offer(rw.name, m.code);
      await prisma.customer.update({ where: { id: m.id }, data: { status, ...(status === "MERGED" ? { mergedIntoId: keep.id } : {}) } });
      const r = await press(S.tid, o.pid), again = await offer(rw.name, m.code);
      chk(`RR-E${no}`, `${status} หลังเสนอ = ไม่แลก บอกเหตุ ใบยังรอ · เสนอใหม่ก็ไม่ได้`, o.pid !== "" && !r.ok && r.status === "PENDING" && word.test(r.note) && again.pid === "" && (await redeemed(m.id)).length + (await redeemed(keep.id)).length === 0 && (await balance(S.s.POINT, m.id)) === 100, [r, again]);
    }
    const gone = await S.member(0);
    const o = await offer(rw.name, gone.code);
    await prisma.customer.delete({ where: { id: gone.id } });
    const r = await press(S.tid, o.pid);
    chk("RR-E4", "สมาชิกถูกลบหลังเสนอ = ไม่แลก ให้สั่งใหม่", o.pid !== "" && !r.ok && /ไม่พบสมาชิก.*สั่งใหม่/.test(r.note), r);
  }

  console.log("── F แผน ──");
  {
    const rw = await S.reward(25), m = await S.member(0);
    const conv = await S.convOf("u-owner", OWNER);
    await tools.runTool({ tenantId: S.tid, actor: actorMod.aiMemberActor(S.tid, "u-owner", OWNER), access: await getAccess(S.tid), conversationId: conv }, "propose_plan", { title: "แผน", steps: [{ kind: "point_adjust", summary: "แจก", payload: { delta: 40, memberCode: m.code, reason: "ชดเชย" } }, { kind: "reward_redeem", summary: "แลก", payload: { rewardName: rw.name, memberCode: m.code } }] });
    const plan = await prisma.aiPlan.findFirst({ where: { tenantId: S.tid, conversationId: conv }, select: { id: true } });
    const go = () => plans.executePlan(OWNER, { tenantId: S.tid }, plan?.id ?? "", { userId: "u-owner", confirm2x: true });
    const [g1, g2] = [await go(), await go()];
    const rows = await redeemed(m.id);
    chk("RR-F1", "แผน แจกแต้ม → แลก: ลงทางรุ่นใหม่ ตัดเท่าการ์ด กดซ้ำไม่แลกอีก", g1.ok && !g2.ok && rows.length === 1 && !!rows[0]!.qrCode && !!rows[0]!.idempotencyKey && (await balance(S.s.POINT, m.id)) === 15, [g1, g2, rows]);
  }

  console.log("── G ยอดจริงต่างจากการ์ด · ช่องแข่ง · ชื่อรางวัล · สถานะหลังด่านมองเห็น ──");
  {
    const HOW = /ก่อนส่งมอบของ โดยผู้มีสิทธิ์ส่งมอบของรางวัล/;
    const card = await prisma.stampCard.create({ data: { tenantId: S.tid, systemId: S.s.MEMBER, name: "ใบตราจี", slots: 10, ruleKind: "MANUAL", ruleConfig: {}, rewardKind: "POINTS", rewardConfig: { points: 1 } } });
    const holder = async () => { const m = await S.member(100); await prisma.stampCardProgress.create({ data: { tenantId: S.tid, cardId: card.id, customerId: m.id, stamps: 5 } }); return m; };
    const stampsOf = async (id: string) => (await prisma.stampCardProgress.findFirst({ where: { cardId: card.id, customerId: id } }))?.stamps;
    const addStamps = (id: string) => () => prisma.reward.update({ where: { id }, data: { stampCardId: card.id, stampsCost: 3 } });
    const codeOf = async (id: string) => (await redeemed(id))[0]?.code ?? "ไม่มี";
    const stored = async (pid: string) => (await prisma.aiProposal.findUniqueOrThrow({ where: { id: pid } })).resultNote ?? "";
    const logged = async (pid: string) => (await prisma.aiActionLog.findFirst({ where: { tenantId: S.tid, proposalId: pid } }))?.summary ?? "";
    const ops = async (pid: string) => (await prisma.opsEvent.findFirst({ where: { tenantId: S.tid, detail: { contains: pid } } }))?.detail ?? "";

    const r1 = await S.reward(20), m1 = await holder(), o1 = await offer(r1.name, m1.code);
    const g1 = await during("price", addStamps(r1.id), () => press(S.tid, o1.pid));
    chk("RR-G1", "ร้านเพิ่มตราเป็นราคาพอดีหลังด่าน: ตัดตรา 3 ดวงจริง ⇒ คำตอบบอกจำนวนตราและวิธียกเลิก", g1.hits === 1 && g1.v.ok && (await stampsOf(m1.id)) === 2 && /ตัดจริง 20 แต้มและตรา 3 ดวง/.test(g1.v.note) && HOW.test(g1.v.note) && g1.v.note.includes(await codeOf(m1.id)), g1);
    const r2 = await S.reward(20), m2 = await holder(), o2 = await offer(r2.name, m2.code);
    const g2 = await during("price", addStamps(r2.id), () => cut(m2.id, "after", false, () => press(S.tid, o2.pid)));
    chk("RR-G2", "แบบเดียวกันแต่สายหลุดหลังแลกลง: เจอใบแลกแล้วต้องบอกจำนวนตราด้วย ไม่ใช่ \"เรียบร้อยแล้ว\" เฉย ๆ", g2.hits === 1 && g2.v.hits === 1 && g2.v.v.ok && (await stampsOf(m2.id)) === 2 && /ตัดจริง 20 แต้มและตรา 3 ดวง/.test(g2.v.v.note) && HOW.test(g2.v.v.note) && g2.v.v.note.includes(await codeOf(m2.id)) && (await redeemed(m2.id)).length === 1, g2);
    const r3 = await S.reward(20), m3 = await holder(), o3 = await offer(r3.name, m3.code);
    const g3 = await during("price", () => prisma.reward.update({ where: { id: r3.id }, data: { stampsCost: 3 } }), () => press(S.tid, o3.pid));
    chk("RR-G3", "รางวัลมีเลขตราแต่ไม่ผูกใบตรา (ระบบไม่ได้ตัดตรา) = ไม่เตือนว่าตัดตรา", g3.hits === 1 && g3.v.ok && (await stampsOf(m3.id)) === 5 && !/ตรา/.test(g3.v.note), g3);

    const r4 = await S.reward(20), m4 = await S.member(100), o4 = await offer(r4.name, m4.code);
    const g4 = await during("price", () => prisma.reward.update({ where: { id: r4.id }, data: { pointsCost: 45 } }), () => press(S.tid, o4.pid));
    const again = await press(S.tid, o4.pid), blindEye = await press(S.tid, o4.pid, "u-owner2");
    const kept = await stored(o4.pid);
    chk("RR-G4", "แต้มต่างจากการ์ด: กดซ้ำยังเห็นยอดจริงและวิธียกเลิก แต่ไม่แสดงรหัสรับของ · บันทึกของใบมีคำเตือน · คนที่มองไม่เห็นห้อง = ไม่พบข้อเสนอ ไม่เห็นยอด", g4.hits === 1 && g4.v.ok && !again.ok && again.note.includes("ทำไปแล้ว") && /ตัดจริง 45 แต้ม.*การ์ดแสดง 20 แต้ม/.test(again.note) && HOW.test(again.note) && !/โค้ดรับของ/.test(again.note) && !blindEye.ok && /ไม่พบข้อเสนอ/.test(blindEye.note) && !/45/.test(blindEye.note) && /ตัดจริง 45 แต้ม/.test(kept) && HOW.test(kept) && (await balance(S.s.POINT, m4.id)) === 55, [g4, again, blindEye, kept]);
    const lastly = await press(S.tid, o1.pid);
    chk("RR-G5", "ตราต่างจากการ์ด: กดซ้ำยังเห็นจำนวนตรา", !lastly.ok && /ตรา 3 ดวง/.test(lastly.note) && HOW.test(lastly.note), lastly);
    const [l4, l1, e4, e1] = [await logged(o4.pid), await logged(o1.pid), await ops(o4.pid), await ops(o1.pid)];
    chk("RR-G6", "บันทึกการกระทำและ ops log มียอดที่ตัดจริง", /ตัดจริง 45 แต้ม/.test(l4) && /ตัดจริง 20 แต้มและตรา 3 ดวง/.test(l1) && /45 แต้ม/.test(e4) && /ตรา 3 ดวง/.test(e1), [l4, l1, e4, e1]);
    const same = await S.reward(20), ms = await S.member(100), os = await offer(same.name, ms.code);
    const [s1, s2] = [await press(S.tid, os.pid), await press(S.tid, os.pid)];
    chk("RR-G7", "[คุม] ยอดตรงการ์ด = ไม่มีคำเตือนทั้งในคำตอบ การกดซ้ำ และบันทึก", s1.ok && /เรียบร้อยแล้ว/.test(s1.note) && !/ตัดจริง/.test(s1.note + s2.note) && (await logged(os.pid)) !== "" && !/ตัดจริง/.test(await logged(os.pid)) && (await ops(os.pid)) === "", [s1, s2, await logged(os.pid)]);

    const r8 = await S.reward(20), m8 = await S.member(100), o8 = await offer(r8.name, m8.code);
    const g8 = await during("key", () => prisma.reward.update({ where: { id: r8.id }, data: { pointsCost: 45 } }), () => press(S.tid, o8.pid));
    chk("RR-G8", "ร้านแก้แต้มหลังด่านแต่ก่อนเรียกระบบรางวัล = อ่านราคาซ้ำแล้วไม่แลก ไม่ตัดยอดใหม่", g8.hits === 1 && !g8.v.ok && /20.*45.*สั่งใหม่/.test(g8.v.note) && (await redeemed(m8.id)).length === 0 && (await balance(S.s.POINT, m8.id)) === 100, g8);

    const r9 = await S.reward(10), m9 = await S.member(100), squat = await S.member(100), o9 = await offer(r9.name, m9.code);
    const g9 = await during("key", () => redeemRewardAction({ systemId: S.s.MEMBER, rewardId: r9.id, customerId: squat.id, idempotencyKey: `ai-${o9.pid}` }), () => press(S.tid, o9.pid));
    chk("RR-G9", "คีย์ของใบถูกใช้กับสมาชิกอื่นพอดีหลังตรวจคีย์ (ระบบรางวัลคืนใบเดิมโดยไม่เทียบ) = ไม่ตอบสำเร็จ ให้ตรวจที่รายการจริง ไม่เผยรหัสของคนอื่น แต้มของคนบนการ์ดครบ", g9.hits === 1 && (await redeemed(squat.id)).length === 1 && !g9.v.ok && g9.v.status === "FAILED" && /ไม่ทราบผล.*ตรวจที่รายการจริง/.test(g9.v.note) && !g9.v.note.includes(await codeOf(squat.id)) && (await redeemed(m9.id)).length === 0 && (await balance(S.s.POINT, m9.id)) === 100, g9);
    const swap = await S.reward(10), m10 = await S.member(100), o10 = await offer(r9.name, m10.code);
    const g10 = await during("key", () => redeemRewardAction({ systemId: S.s.MEMBER, rewardId: swap.id, customerId: m10.id, idempotencyKey: `ai-${o10.pid}` }), () => press(S.tid, o10.pid));
    chk("RR-G10", "คีย์ของใบถูกใช้กับรางวัลอื่นของคนเดียวกัน = ไม่ตอบสำเร็จ", g10.hits === 1 && !g10.v.ok && /ไม่ทราบผล/.test(g10.v.note) && (await redeemed(m10.id)).every((y) => y.rewardId === swap.id), g10);

    const r11 = await S.reward(20), m11 = await S.member(100), o11 = await offer(r11.name, m11.code);
    await prisma.reward.update({ where: { id: r11.id }, data: { name: "พวงกุญแจ" } });
    const g11 = await press(S.tid, o11.pid);
    chk("RR-G11", "ร้านแก้ชื่อรางวัลแถวเดิมเป็นของอื่น (แต้มเท่าเดิม) = ไม่แลก บอกชื่อเดิม/ใหม่ ให้สั่งใหม่ ใบยังรอ", o11.pid !== "" && !g11.ok && g11.status === "PENDING" && g11.note.includes(r11.name) && /พวงกุญแจ.*สั่งใหม่/.test(g11.note) && (await redeemed(m11.id)).length === 0 && (await balance(S.s.POINT, m11.id)) === 100, g11);
    const m12 = await S.member(100);
    const bare = await press(S.tid, (await props.createProposal({ tenantId: S.tid }, { conversationId: await S.convOf("u-owner", OWNER), kind: "reward_redeem", summary: "ใบไม่มีชื่อ", payload: { memberCode: m12.code, customerId: m12.id, rewardId: r11.id, pointsCost: 20 } })).id);
    chk("RR-G12", "[คุม] ใบที่ไม่ได้ตรึงชื่อรางวัลไว้ = ไม่เพิ่มด่าน แลกได้ตามเดิม", bare.ok && (await redeemed(m12.id)).length === 1, bare);

    const staffA: M = { role: "STAFF", unitAccess: [S.A.id], permissions: { "reward.redemption.create": true, "member.loyalty.read": true } };
    const r13 = await S.reward(10), keep = await S.member(0);
    const hidden: string[] = [];
    for (const status of ["ACTIVE", "SUSPENDED", "MERGED", "CLOSED"] as const) {
      const m = await S.member(100), o = await offer(r13.name, m.code, "u-a", staffA);
      await prisma.customer.update({ where: { id: m.id }, data: { homeUnitId: S.B.id, status, ...(status === "MERGED" ? { mergedIntoId: keep.id } : {}) } });
      const r = await press(S.tid, o.pid, "u-a", staffA);
      hidden.push(o.pid && !r.ok && r.status === "PENDING" && (await redeemed(m.id)).length === 0 ? r.note : `ผิดคาด ${JSON.stringify(r)}`);
    }
    chk("RR-G13", "คนเห็นห้องแต่มองไม่เห็นสมาชิกแล้ว: สมาชิกปกติ/ถูกระงับ/ถูกรวม/ปิดบัญชี = คำตอบเดียวกัน \"ไม่พบสมาชิก\" ไม่รู้สถานะ", new Set(hidden).size === 1 && /ไม่พบสมาชิก/.test(hidden[0]!), hidden);

    const r14 = await S.reward(20), m14 = await S.member(0), conv = await S.convOf("u-owner", OWNER);
    await tools.runTool({ tenantId: S.tid, actor: actorMod.aiMemberActor(S.tid, "u-owner", OWNER), access: await getAccess(S.tid), conversationId: conv }, "propose_plan", { title: "แผนจี", steps: [{ kind: "point_adjust", summary: "แจก", payload: { delta: 90, memberCode: m14.code, reason: "ชดเชย" } }, { kind: "reward_redeem", summary: "แลก", payload: { rewardName: r14.name, memberCode: m14.code } }] });
    const plan = await prisma.aiPlan.findFirst({ where: { tenantId: S.tid, conversationId: conv }, select: { id: true } });
    const g14 = await during("price", () => prisma.reward.update({ where: { id: r14.id }, data: { pointsCost: 45 } }), () => plans.executePlan(OWNER, { tenantId: S.tid }, plan?.id ?? "", { userId: "u-owner", confirm2x: true }));
    const l14 = await prisma.aiActionLog.findFirst({ where: { tenantId: S.tid, kind: "reward_redeem", payload: { path: ["planId"], equals: plan?.id ?? "" } } });
    chk("RR-G14", "ขั้นของแผนที่ยอดต่างจากการ์ด: ผลของขั้นมีคำเตือน และบันทึกการกระทำมียอดจริง", g14.hits === 1 && g14.v.ok && /ตัดจริง 45 แต้ม/.test(g14.v.results[1]?.note ?? "") && HOW.test(g14.v.results[1]?.note ?? "") && /ตัดจริง 45 แต้ม/.test(l14?.summary ?? ""), [g14, l14?.summary]);
  }
} catch (e) {
  chk("CRASH", "ข้อสอบรันจบ", false, e instanceof Error ? `${e.message}\n${e.stack?.slice(0, 900)}` : String(e));
} finally {
  tx$.$transaction = realTx; red$.findUnique = realRed; rw$.findFirst = realRw; ext$.$extends = realExt;
  await new Promise((ok) => setTimeout(ok, 2000));
  for (const own of tids) {
    const tables = (await prisma.$queryRaw<{ t: string }[]>`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`).map((r) => r.t).filter((n) => /^[A-Za-z0-9_]+$/.test(n));
    const left = async () => (await prisma.$queryRawUnsafe<{ t: string }[]>(`SELECT * FROM (${tables.map((n) => `SELECT '${n}' AS t, count(*) AS n FROM "${n}" WHERE "tenantId" = $1`).join(" UNION ALL ")}) x WHERE n > 0`, own)).map((r) => r.t);
    let rest = await left();
    for (let round = 0; round < 8 && rest.length > 0; round++) {
      for (const n of rest) await prisma.$executeRawUnsafe(`DELETE FROM "${n}" WHERE "tenantId" = $1`, own).catch(() => undefined);
      rest = await left();
    }
    const gone = await prisma.tenant.delete({ where: { id: own } }).then(() => true, () => false);
    chk(`RR-0.${tids.indexOf(own) + 1}`, "เก็บกวาดร้านทดสอบครบ", rest.length === 0 && gone, rest.join(","));
  }
  await prisma.$disconnect();
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC AI reward redeem =====\nผ่าน ${cks.length - failed.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, failed: failed.map((c) => c.id) })}`);
process.exit(failed.length > 0 ? 1 : 0);
