// QC — บิล POS ที่ผูกสมาชิกที่ถูกรวม / ระงับ / ปิด (ALIVE-1…14) · ใบงาน: ledger/native-plan/member/MEMBER-ALIVE-TICKET.md
// กติกา: ถูกรวม = ของทั้งหมดลงปลายสาย · ระงับ/ปิด/ลบข้อมูล = ไม่ได้อะไร แต่ไม่ล้มและมีบันทึก · ของที่เคยให้ต้องย้อนได้เสมอ · คิวซ้ำไม่ให้ซ้ำ
//
// บิลสร้างตรงในฐาน (คุมสถานะ/รหัสบนบิลได้) แล้วยิงผ่านตัวรับคิวจริง `consumers["pos.sale.*"]` — ลำดับเดียวกับของจริง (ตรา → สะพาน)
// ร้านชั่วคราว `qc-alive-<rand>-*` สร้างเองลบเอง · ฐาน QC เท่านั้น
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-member-alive.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
import { randomBytes } from "node:crypto";

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;

type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const cut = (v: unknown, n = 700) => (typeof v === "string" ? v : JSON.stringify(v) ?? String(v)).slice(0, n);
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown, s: Sev = "CRITICAL") => {
  cks.push({ id: `ALIVE-${id}`, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [ALIVE-${id}] ${n}${ok ? "" : ` — exp ${cut(exp)} | act ${cut(act)}`}`);
};
const same = (id: string, n: string, act: Any, exp: Any, s?: Sev) => chk(id, n, Object.keys(exp).every((k) => act?.[k] === exp[k]), exp, act, s);

const rand = randomBytes(4).toString("hex");
const TAG = `qc-alive-${rand}`;
const TENANTS: string[] = [];
const USERS: string[] = [];
const BILL = 100_000; // ฿1,000 → 40 แต้ม (฿25/แต้ม) · 1 ตรา
const PTS = 40;
/** ธุรกรรมของข้อสอบถือคิวตรา/แถวไว้จนกว่าจะปล่อย + นับว่ามีใครติดรออยู่จริง (ต่อกันเป็นทอด) — กำหนดจังหวะชนเอง ไม่พึ่งดวง */
async function hold(body: (tx: Any) => Promise<unknown>) {
  let release!: () => void;
  let ready!: (pid: number) => void;
  const gate = new Promise<void>((r) => { release = r; });
  const at = new Promise<number>((r) => { ready = r; });
  const done = P.$transaction(async (tx: Any) => {
    const [{ pid }] = await tx.$queryRaw`SELECT pg_backend_pid() AS pid`;
    await body(tx);
    ready(Number(pid));
    await gate;
  }, { timeout: 60_000, maxWait: 20_000 });
  const pid = (await Promise.race([at, done])) as number;
  return { pid, release: async () => { release(); await done; } };
}
async function untilWaiting(pid: number, n: number): Promise<boolean> {
  for (let i = 0; i < 200; i += 1) {
    const rows = (await P.$queryRaw`SELECT pid, pg_blocking_pids(pid) AS by FROM pg_stat_activity WHERE wait_event_type = 'Lock'`) as { pid: number; by: number[] }[];
    const seen = new Set<number>([pid]);
    for (let grew = true; grew; ) { grew = false; for (const r of rows) if (!seen.has(Number(r.pid)) && r.by.some((b) => seen.has(Number(b)))) { seen.add(Number(r.pid)); grew = true; } }
    if (seen.size - 1 >= n) return true;
    await sleep(60);
  }
  return false;
}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

try {
  const { createSystem, linkUnit } = (await import("@/lib/modules/system/service")) as Any;
  const facade = (await import("@/lib/modules/member" as string)) as Any;
  const PR = (await import("@/lib/modules/member/profile" as string)) as Any;
  const { eraseMember } = (await import("@/lib/modules/member/privacy" as string)) as Any;
  const R = (await import("@/lib/modules/member/referrals" as string)) as Any;
  const ST = (await import("@/lib/modules/stamp" as string)) as Any;
  const J = (await import("@/lib/modules/member/journeys" as string)) as Any;
  const bridges = (await import("@/lib/member-bridges" as string)) as Any;
  const { consumers } = (await import("@/lib/outbox-consumers" as string)) as Any;

  const ownerUser = (await P.user.create({ data: { email: `${TAG}@qc.invalid`, name: `เจ้าของ ${rand}` } })).id as string;
  USERS.push(ownerUser);
  const owner = { userId: ownerUser, role: "OWNER", unitAccess: ["*"], permissions: {} };
  type Shop = { t: string; unit: string; MEMBER: string; POINT: string; POS: string; card: string; ctx: Any };
  const mkShop = async (s: string): Promise<Shop> => {
    const t = (await P.tenant.create({ data: { name: `QC ALIVE ${s} ${rand}`, slug: `${TAG}-${s}` } })).id as string;
    TENANTS.push(t);
    const unit = (await P.businessUnit.create({ data: { tenantId: t, type: "SHOP", name: `สาขา ${s}`, slug: `${TAG}-${s}-u` } })).id as string;
    await P.membership.create({ data: { userId: ownerUser, tenantId: t, role: "OWNER", permissions: {}, unitAccess: [], acceptedAt: new Date() } });
    const sys: Record<string, string> = {};
    for (const type of ["MEMBER", "POINT", "POS"]) {
      sys[type] = (await createSystem(t, type, `${type} ${rand}`)).id;
      await linkUnit(t, sys[type], unit);
    }
    await P.pointSettings.create({ data: { tenantId: t, satangPerPoint: 2500 } });
    const ctx = { tenantId: t, systemId: sys.MEMBER!, actorUserId: ownerUser };
    const card = await ST.createCard(ctx, owner, {
      name: `บัตร ${rand}`, slots: 30, ruleKind: "PER_SALE_MIN", ruleConfig: { minSatang: 50_000, perDayMax: 20, allowAutoFromSale: true },
      rewardKind: "POINTS", rewardConfig: { points: 10 }, autoRestart: true, tierDefIds: [], unitIds: [],
    });
    return { t, unit, MEMBER: sys.MEMBER!, POINT: sys.POINT!, POS: sys.POS!, card: card.id, ctx };
  };
  const S = await mkShop("a");
  const X = await mkShop("x");

  let seq = 0;
  const mk = async (label: string, shop: Shop = S): Promise<string> => {
    seq += 1;
    const r = await PR.createMember(shop.ctx, owner, { phone: `08${String(10_000_000 + ((parseInt(rand.slice(0, 6), 16) + seq * 7919) % 89_999_999))}`, firstName: `${label} ${rand}`, lastName: String(seq), source: "WALK_IN", homeUnitId: shop.unit, idempotencyKey: `${TAG}-m-${seq}` });
    return r.customerId as string;
  };
  const merge = (keepId: string, mergeId: string) => PR.mergeMembers(S.ctx, owner, { keepId, mergeId, confirm: "MERGE" });
  const status = (id: string, s: string) => PR.setStatus(S.ctx, owner, id, s, "QC");
  const bill = async (memberId: string, total = BILL): Promise<string> => {
    seq += 1;
    const s = await P.posSale.create({ data: { tenantId: S.t, unitId: S.unit, systemId: S.POS, memberId, idempotencyKey: `${TAG}-s-${seq}`, receiptNo: `Q-${seq}`, status: "PAID", subtotalSatang: total, grandTotalSatang: total, paidAt: new Date() } });
    await P.posSaleLine.create({ data: { tenantId: S.t, unitId: S.unit, saleId: s.id, name: "ของ", qty: 1, unitPriceSatang: total, discountSatang: 0, lineTotalSatang: total } });
    return s.id as string;
  };
  const queue = async (type: string, saleId: string) => {
    seq += 1;
    await consumers[type]({ id: `${TAG}-e-${seq}`, tenantId: S.t, type, payload: { saleId }, systemId: S.POS, unitId: S.unit, attempts: 0, createdAt: new Date() });
  };
  const paid = (saleId: string) => queue("pos.sale.paid", saleId);
  const voidBill = async (saleId: string) => {
    await P.posSale.update({ where: { id: saleId }, data: { status: "VOIDED" } });
    await queue("pos.sale.voided", saleId);
  };
  const refund = async (saleId: string, satang: number, full: boolean): Promise<string> => {
    seq += 1;
    const d = await P.posSale.create({ data: { tenantId: S.t, unitId: S.unit, systemId: S.POS, docType: "REFUND", refSaleId: saleId, idempotencyKey: `${TAG}-r-${seq}`, receiptNo: `RF-${seq}`, status: "PAID", subtotalSatang: satang, grandTotalSatang: satang, paidAt: new Date() } });
    await P.posSale.update({ where: { id: saleId }, data: { refundedSatang: { increment: satang }, ...(full ? { status: "REFUNDED" } : {}) } });
    await bridges.onPosSaleRefunded(S.t, d.id, full);
    return d.id as string;
  };
  /** ของทั้งหมดที่บิลให้สมาชิกหนึ่งคน: แต้ม · ยอดสะสม · ตรา · แถวไทม์ไลน์ PURCHASE */
  const got = async (id: string) => {
    const [b, c, st, rows] = await Promise.all([
      P.pointBalance.findFirst({ where: { systemId: S.POINT, customerId: id } }),
      P.customer.findUnique({ where: { id }, select: { totalSpentSatang: true } }),
      P.stampCardProgress.aggregate({ where: { customerId: id }, _sum: { stamps: true } }),
      P.memberActivity.count({ where: { customerId: id, module: "pos", type: "PURCHASE" } }),
    ]);
    return { pts: b?.balance ?? 0, spent: c?.totalSpentSatang ?? 0, stamps: st._sum.stamps ?? 0, rows };
  };
  const rowsOf = (id: string, type: string) => P.memberActivity.count({ where: { customerId: id, module: "pos", type } });
  const logs = (saleId: string) => P.opsEvent.findMany({ where: { tenantId: S.t, detail: { contains: saleId } }, select: { level: true, source: true, message: true } });
  const crashed = () => P.opsEvent.count({ where: { tenantId: S.t, message: { contains: "ล้มเหลว" } } });
  const NONE = { pts: 0, spent: 0, stamps: 0, rows: 0 };
  const ONE = { pts: PTS, spent: BILL, stamps: 1, rows: 1 };

  console.log("── 1 สมาชิกปกติ (ของเดิมต้องไม่เปลี่ยน) ──");
  {
    const a = await mk("ปกติ");
    const s = await bill(a);
    await paid(s);
    same("1.1", "ใช้งานอยู่: บิลเดียวได้แต้ม+ยอด+ตรา+ไทม์ไลน์ครบ", await got(a), ONE);
    await paid(s);
    await paid(s);
    same("1.2", "คิวซ้ำ 2 รอบ: ไม่ได้ของเพิ่ม", await got(a), ONE);
    const sale = await P.posSale.findUnique({ where: { id: s } });
    chk("1.3", "บิลโชว์แต้มที่ได้จริง · ไม่มีบันทึกข้าม", sale.pointEarned === PTS && (await logs(s)).length === 0, PTS, [sale.pointEarned, await logs(s)]);
    await voidBill(s);
    await queue("pos.sale.voided", s);
    same("1.4", "ยกเลิก (ซ้ำ 2 รอบ): ของคืนหมดครั้งเดียว", await got(a), { pts: 0, spent: 0, stamps: 0 });
  }

  console.log("── 2 ระงับ · ปิด · ลบข้อมูล ──");
  for (const [n, label, act] of [
    ["2.1", "ระงับ", (id: string) => status(id, "SUSPENDED")],
    ["2.2", "ปิด", (id: string) => status(id, "CLOSED")],
    ["2.3", "ลบข้อมูล PDPA", (id: string) => eraseMember(S.ctx, id)],
  ] as const) {
    const a = await mk(label);
    await act(a);
    const s = await bill(a);
    const c0 = await crashed();
    await paid(s);
    await paid(s);
    same(n, `${label}: ไม่ได้แต้ม ตรา ยอดสะสม ไทม์ไลน์`, await got(a), NONE);
    const l = await logs(s);
    chk(`${n}b`, `${label}: ไม่ล้ม และมีบันทึก WARN บอกเหตุผล`, (await crashed()) === c0 && l.some((x: Any) => x.level === "WARN" && /ระงับ|ปิด/.test(x.message)), "WARN", l, "MAJOR");
  }

  console.log("── 3 ถูกรวม → ปลายสาย ──");
  {
    const [a, b] = [await mk("เก่า"), await mk("เก็บไว้")];
    await merge(b, a);
    const s = await bill(a);
    await paid(s);
    same("3.1", "ถูกรวม 1 ทอด: ปลายสายได้ครบ", await got(b), ONE);
    same("3.2", "บัญชีที่ถูกรวมไม่ได้อะไร", await got(a), NONE);
    await paid(s);
    await paid(s);
    same("3.3", "คิวซ้ำ: ปลายสายไม่ได้เพิ่ม", await got(b), ONE);
    const sale = await P.posSale.findUnique({ where: { id: s } });
    chk("3.4", "รหัสบนบิลไม่ถูกเขียนทับ · บิลโชว์แต้มที่ได้จริง", sale.memberId === a && sale.pointEarned === PTS, [a, PTS], [sale.memberId, sale.pointEarned]);
    await voidBill(s);
    same("3.5", "ยกเลิก: ย้อนจากปลายสายครบ", await got(b), { pts: 0, spent: 0, stamps: 0 });
    chk("3.6", "ไทม์ไลน์ปลายสายมีแถวยกเลิก 1 แถว", (await rowsOf(b, "PURCHASE_VOIDED")) === 1, 1, await rowsOf(b, "PURCHASE_VOIDED"), "MAJOR");
    await queue("pos.sale.voided", s);
    same("3.7", "ยกเลิกซ้ำ: ไม่หักซ้ำ", await got(b), { pts: 0, spent: 0, stamps: 0 });
    same("3.8", "บัญชีที่ถูกรวมยังเป็นศูนย์ (ไม่ติดลบ)", await got(a), NONE);
  }
  {
    const [a, b, c] = [await mk("ทอด1"), await mk("ทอด2"), await mk("ทอด3")];
    await merge(b, a);
    await merge(c, b);
    const s = await bill(a);
    await paid(s);
    await paid(s);
    same("3.9", "ถูกรวม 2 ทอด: ปลายสุดได้ครบครั้งเดียว", await got(c), ONE);
    chk("3.10", "คนต้นและคนกลางไม่ได้อะไร", [await got(a), await got(b)].every((g) => g.pts === 0 && g.spent === 0 && g.stamps === 0 && g.rows === 0), NONE, [await got(a), await got(b)]);
    await status(c, "SUSPENDED");
    const s2 = await bill(a);
    const c0 = await crashed();
    await paid(s2);
    same("3.11", "ปลายสายถูกระงับ: บิลใหม่ไม่ได้อะไรทั้งสาย", await got(c), ONE);
    chk("3.12", "ปลายสายถูกระงับ: บัญชีต้นทางก็ไม่ได้ · มีบันทึก · ไม่ล้ม", (await got(a)).pts === 0 && (await got(a)).spent === 0 && (await crashed()) === c0 && (await logs(s2)).some((x: Any) => /ระงับ/.test(x.message)), "0 + WARN", [await got(a), await logs(s2)]);
    await voidBill(s);
    same("3.13", "ยกเลิกบิลแรกหลังปลายสายถูกระงับ: ย้อนได้ครบ", await got(c), { pts: 0, spent: 0, stamps: 0 });
  }

  console.log("── 4 คืนเงินของบิลที่ลงปลายสาย ──");
  {
    const [a, b] = [await mk("คืนเก่า"), await mk("คืนเก็บ")];
    await merge(b, a);
    const s = await bill(a);
    await paid(s);
    const r = await refund(s, 50_000, false);
    same("4.1", "คืนครึ่งบิล: แต้มและยอดของปลายสายลดครึ่ง ตราอยู่", await got(b), { pts: 20, spent: 50_000, stamps: 1 });
    await bridges.onPosSaleRefunded(S.t, r, false);
    same("4.2", "คิวคืนเงินซ้ำ: ไม่หักซ้ำ", await got(b), { pts: 20, spent: 50_000, stamps: 1 });
    await refund(s, 50_000, true);
    same("4.3", "คืนส่วนที่เหลือ: สุทธิเป็นศูนย์", await got(b), { pts: 0, spent: 0, stamps: 0 });
    same("4.4", "บัญชีที่ถูกรวมไม่ติดลบ", await got(a), NONE);
  }

  console.log("── 5 ซื้อก่อน แล้วถูกระงับ/ปิด แล้วยกเลิก/คืนเงิน ──");
  for (const [n, st] of [["5.1", "SUSPENDED"], ["5.2", "CLOSED"]] as const) {
    const a = await mk(`ย้อน${st}`);
    const [s, s2] = [await bill(a), await bill(a)];
    await paid(s);
    await paid(s2);
    await status(a, st);
    await voidBill(s);
    same(n, `ยกเลิกหลัง ${st}: แต้ม ยอด ตราของบิลนั้นคืนครบ`, await got(a), { pts: PTS, spent: BILL, stamps: 1 });
    await refund(s2, BILL, true);
    same(`${n}b`, `คืนเงินครบหลัง ${st}: เหลือศูนย์`, await got(a), { pts: 0, spent: 0, stamps: 0 });
  }

  for (const [n, st] of [["5.3", "SUSPENDED"], ["5.4", "CLOSED"]] as const) {
    const a = await mk(`คืนบางส่วน${st}`);
    const s = await bill(a);
    await paid(s);
    await status(a, st);
    await refund(s, 50_000, false);
    same(n, `คืนเงินบางส่วนหลัง ${st}: แต้มและยอดลดครึ่ง ตราอยู่`, await got(a), { pts: 20, spent: 50_000, stamps: 1 });
    await paid(s);
    same(`${n}b`, `คิวปิดบิลเล่นซ้ำหลัง ${st}: ไม่ได้เพิ่ม`, await got(a), { pts: 20, spent: 50_000, stamps: 1 });
    chk(`${n}c`, "บันทึกบอกตรงว่าของที่ให้ไปแล้วยังอยู่ (ไม่ใช่ไม่ได้ให้)", (await logs(s)).some((x: Any) => /ยังอยู่/.test(x.message)), "ยังอยู่", await logs(s), "MINOR");
  }

  console.log("── 6 ซื้อก่อน แล้วถูกรวม แล้วคิวเล่นซ้ำ ──");
  for (const keepHasCard of [false, true]) {
    const k = keepHasCard ? "b" : "a";
    const [a, b] = [await mk("ก่อนรวม"), await mk("หลังรวม")];
    if (keepHasCard) await paid(await bill(b));
    const s = await bill(a);
    await paid(s);
    await merge(b, a);
    const before = await got(b);
    await paid(s);
    await paid(s);
    same(`6.1${k}`, `คิวเก่าเล่นซ้ำหลังถูกรวม (${keepHasCard ? "ปลายสายมีใบตราอยู่แล้ว — ใบเดิมถูกยุบ" : "ใบตราย้ายทั้งใบ"}): ปลายสายไม่ได้ซ้ำ`, await got(b), before);
    same(`6.2${k}`, "บัญชีที่ถูกรวมไม่ได้ของเพิ่ม", await got(a), { pts: 0, stamps: 0, rows: 0, spent: BILL });
    const row = await P.memberActivity.findFirst({ where: { customerId: b, type: "PURCHASE", refId: s }, select: { data: true } });
    const first = (await P.customer.findUnique({ where: { id: b }, select: { sourceDetail: true } }))?.sourceDetail as Any;
    chk(`6.3${k}`, "ไทม์ไลน์ยังบอกแต้ม/ตราที่ได้จริง · ไม่นับเป็นซื้อครั้งแรกซ้ำให้ปลายสาย", row?.data?.pointsEarned === PTS && row?.data?.stampsAdded === 1 && first?.firstPurchaseSaleId !== s, [PTS, 1], [row?.data, first], "MAJOR");
    await voidBill(s);
    const after = await got(b);
    chk(`6.4${k}`, "ยกเลิกทีหลัง: ยอดสะสมหักจากคนที่เคยได้ ไม่หักปลายสายที่ไม่เคยได้ยอดนี้", after.spent === before.spent && (await got(a)).spent === 0, [before.spent, 0], [after.spent, (await got(a)).spent]);
    // known-behavior: การคืนแต้มข้ามบัญชีแยกเป็นอีกใบ — ข้อนี้ต้องแดงเมื่อพฤติกรรมเปลี่ยน แล้วแก้ค่าที่คาดพร้อมใบนั้น
    chk(`6.5${k}`, "(พฤติกรรมวันนี้) แต้มที่ให้ก่อนถูกรวม: ยกเลิกแล้วหักที่บัญชีเก่า −40 ปลายสายไม่ลด", after.pts === before.pts && (await got(a)).pts === -PTS, [before.pts, -PTS], [after.pts, (await got(a)).pts]);
    console.log(`     ตราปลายสาย ${after.stamps} (ก่อน ${before.stamps})`);
  }

  console.log("── 7 ถูกรวม/ระงับระหว่างคิววิ่ง ──");
  {
    const bad: unknown[] = [];
    const t0 = Date.now();
    await paid(await bill(await mk("จับเวลา")));
    const span = Date.now() - t0;
    for (const f of [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.75, 0.9]) {
      const [a, b] = [await mk("แข่งเก่า"), await mk("แข่งเก็บ")];
      const s = await bill(a);
      const q = paid(s);
      await sleep(Math.round(span * f));
      const m = await merge(b, a).then(() => "ok", (e: Error) => e.message);
      await q;
      const [ga, gb] = [await got(a), await got(b)];
      const ok = m === "ok" && ga.pts === 0 && gb.pts === PTS && ga.spent + gb.spent === BILL && ga.stamps === 0 && gb.stamps === 1 && ga.rows === 0 && gb.rows === 1;
      if (!ok) bad.push({ f, m, ga, gb });
    }
    chk("7.1", `รวมสมาชิกระหว่างคิวบิลวิ่ง (9 จังหวะ · คิว ~${span} ms): ปลายสายได้แต้ม/ตราครบครั้งเดียว ไม่มีของค้างที่บัญชีเก่า`, bad.length === 0, "ครบทุกจังหวะ", bad);
  }
  {
    const bad: unknown[] = [];
    const a = await mk("พร้อมกันเก่า");
    const b = await mk("พร้อมกันเก็บ");
    await merge(b, a);
    const ss = await Promise.all(Array.from({ length: 6 }, () => bill(a)));
    await Promise.all(ss.flatMap((s) => [paid(s), paid(s)]));
    for (const s of ss) await paid(s); // เก็บตกคิวที่ชนกัน
    const g = await got(b);
    if (!(g.pts === PTS * 6 && g.spent === BILL * 6 && g.stamps === 6 && g.rows === 6)) bad.push(g);
    chk("7.2", "6 บิลของบัญชีเก่า คิวละ 2 ชุดพร้อมกัน: ปลายสายได้ 6 บิลพอดี", bad.length === 0, { pts: PTS * 6, spent: BILL * 6, stamps: 6, rows: 6 }, bad);
  }

  const holdStamp = (card: string, who: string) => hold((tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`stamp:${card}:${who}`}, 0))`);
  {
    const [a, b] = [await mk("ชนเก่า"), await mk("ชนเก็บ")];
    await paid(await bill(a)); // มีแถวยอดแต้มให้ถือ
    const s = await bill(a);
    const h = await hold((tx) => tx.$queryRaw`SELECT 1 AS x FROM "PointBalance" WHERE "customerId" = ${a} FOR UPDATE`);
    const q = paid(s);
    const w1 = await untilWaiting(h.pid, 1);
    const m = merge(b, a).then(() => "ok", (e: Error) => e.message);
    const w2 = await untilWaiting(h.pid, 2);
    await h.release();
    await q;
    const r = await m;
    const [ga, gb] = [await got(a), await got(b)];
    chk("7.3", "การรวมมาถึงขณะคิวกำลังลงแต้ม (พิสูจน์ว่าติดรอกันจริง): รอให้ลงเสร็จแล้วยกแต้มไปครบ", w1 && w2 && r === "ok" && ga.pts === 0 && gb.pts === PTS * 2 && gb.stamps === 2 && gb.rows === 2, "รอ 2 ทอด · 80", { w1, w2, r, ga, gb });
  }
  {
    const [a, b] = [await mk("ชนเก่า2"), await mk("ชนเก็บ2")];
    const s = await bill(a);
    const h = await holdStamp(S.card, a);
    const m = merge(b, a).then(() => "ok", (e: Error) => e.message);
    const w1 = await untilWaiting(h.pid, 1);
    const q = paid(s);
    const w2 = await untilWaiting(h.pid, 2);
    await h.release();
    const r = await m;
    await q;
    same("7.4", "คิวมาถึงขณะกำลังรวม (พิสูจน์ว่าติดรอกันจริง): รอรวมเสร็จแล้วให้ปลายสายครบครั้งเดียว", { ...(await got(b)), w1, w2, r }, { ...ONE, w1: true, w2: true, r: "ok" });
    same("7.4b", "บัญชีเก่าไม่มีของค้าง", await got(a), NONE);
  }
  {
    // L1: บิลได้ตรา 2 ใบอัตโนมัติ · ปลายสายมีใบแรกอยู่แล้ว · ถูกรวมคั่นระหว่างใบแรกกับใบที่สอง
    const [a, b] = [await mk("สองใบเก่า"), await mk("สองใบเก็บ")];
    await paid(await bill(b));
    const second = (await ST.createCard(S.ctx, owner, { name: `บัตรสอง ${rand}`, slots: 30, ruleKind: "PER_SALE_MIN", ruleConfig: { minSatang: 50_000, perDayMax: 20, allowAutoFromSale: true }, rewardKind: "POINTS", rewardConfig: { points: 10 }, autoRestart: true, tierDefIds: [], unitIds: [] })).id as string;
    const on = async (card: string) => (await P.stampCardProgress.aggregate({ where: { customerId: b, cardId: card }, _sum: { stamps: true } }))._sum.stamps ?? 0;
    const s = await bill(a);
    const h = await holdStamp(S.card, a);
    const q = paid(s);
    const w1 = await untilWaiting(h.pid, 1);
    const m = merge(b, a).then(() => "ok", (e: Error) => e.message);
    const w2 = await untilWaiting(h.pid, 2);
    await h.release();
    const r = await m;
    await q;
    await paid(s);
    const [c1, c2] = [await on(S.card), await on(second)];
    chk("7.5", "ถูกรวมคั่นระหว่างตราสองใบของบิลเดียว + ปลายสายมีใบแรกอยู่แล้ว: ใบแรกได้จากบิลนี้ดวงเดียว ไม่ซ้ำ", w1 && w2 && r === "ok" && c1 === 2 && c2 <= 1, "ใบแรก 2 (ของเดิม 1 + บิลนี้ 1)", { w1, w2, r, c1, c2 });
    console.log(`     ใบที่สองของปลายสาย ${c2} ดวง (0 = ไม่ประทับเพราะรู้ไม่ได้ว่าแถวที่ถูกยุบเป็นของใบไหน — ประทับด้วยมือได้)`);
    await ST.toggleCard(S.ctx, owner, second, false);
  }

  console.log("── 8 แนะนำเพื่อน ──");
  {
    await R.setProgram(S.ctx, owner, { enabled: true, referrerRewardKind: "POINTS", referrerRewardValue: { points: 300 }, refereeRewardKind: "POINTS", refereeRewardValue: { points: 50 }, convertOn: "FIRST_PURCHASE", minFirstPurchaseSatang: 50_000, monthlyCap: 10, fraudPhoneDevice: false });
    const friend = async (label: string) => {
      const [host, f] = [await mk(`ชวน${label}`), await mk(`เพื่อน${label}`)];
      await R.attach(S.ctx, { refereeCustomerId: f, code: (await R.codeFor(S.ctx, host)).code });
      return { host, f };
    };
    const one = await friend("ก");
    const old = await mk("เพื่อนบัญชีเก่า");
    await merge(one.f, old);
    const s = await bill(old);
    await paid(s);
    await paid(s);
    chk("8.1", "บิลผูกบัญชีเก่าของเพื่อนที่ถูกแนะนำ: แปลงและจ่ายรางวัลสองฝั่งครั้งเดียว", (await got(one.host)).pts === 300 && (await got(one.f)).pts === PTS + 50, [300, PTS + 50], [await got(one.host), await got(one.f)]);
    const two = await friend("ข");
    await status(two.f, "SUSPENDED");
    await paid(await bill(two.f));
    chk("8.2", "เพื่อนถูกระงับ: ไม่แปลง ไม่จ่ายใคร", (await got(two.host)).pts === 0 && (await got(two.f)).pts === 0, 0, [await got(two.host), await got(two.f)]);
  }

  {
    const friend = async (label: string) => {
      const [host, f] = [await mk(`ชวน${label}`), await mk(`เพื่อน${label}`)];
      await R.attach(S.ctx, { refereeCustomerId: f, code: (await R.codeFor(S.ctx, host)).code });
      return { host, f };
    };
    const ref = (f: string) => P.referral.findFirst({ where: { tenantId: S.t, refereeCustomerId: f }, select: { status: true } }).then((r: Any) => r?.status);
    for (const [n, stuck] of [["8.3", false], ["8.4", true]] as const) {
      const { host, f } = await friend(n);
      if (stuck) await P.referral.updateMany({ where: { tenantId: S.t, refereeCustomerId: f }, data: { status: "CONVERTED", convertedAt: new Date() } });
      const k = await mk(`เก็บเพื่อน${n}`);
      await merge(k, f);
      const s = await bill(f);
      await paid(s);
      await paid(s);
      chk(n, `เพื่อนถูกรวมเข้าอีกบัญชีแล้วซื้อ${stuck ? " (แปลงแล้วแต่ยังจ่ายไม่เสร็จ)" : ""}: ผู้แนะนำได้รางวัล ฝั่งเพื่อนลงปลายสาย ครั้งเดียว`, (await got(host)).pts === 300 && (await got(k)).pts === PTS + 50 && (await got(f)).pts === 0 && (await ref(f)) === "REWARDED", [300, PTS + 50, 0, "REWARDED"], [await got(host), await got(k), await got(f), await ref(f)]);
    }
    const x = await friend("8.5");
    await merge(x.host, x.f);
    await paid(await bill(x.f));
    chk("8.5", "เพื่อนถูกรวมเข้าผู้แนะนำ = แนะนำตัวเอง: ได้แต้มของบิลอย่างเดียว การแนะนำปิดเป็นปฏิเสธ", (await got(x.host)).pts === PTS && (await ref(x.f)) === "REJECTED", [PTS, "REJECTED"], [await got(x.host), await ref(x.f)]);
    const y = await friend("8.6");
    await merge(y.f, y.host);
    await paid(await bill(y.f));
    chk("8.6", "ผู้แนะนำถูกรวมเข้าเพื่อน = แนะนำตัวเอง: ไม่จ่ายฝั่งไหน", (await got(y.f)).pts === PTS && (await got(y.host)).pts === 0 && (await ref(y.f)) === "REJECTED", [PTS, 0, "REJECTED"], [await got(y.f), await got(y.host), await ref(y.f)]);
    // known-behavior (รอเจ้าของตัดสิน): ผู้แนะนำเองถูกระงับ/ปิด/ถูกรวมเข้าคนอื่น ยังได้รางวัลที่รหัสเดิม
    const now: Record<string, number> = {};
    for (const st of ["SUSPENDED", "CLOSED", "MERGED"] as const) {
      const z = await friend(`8.7${st}`);
      if (st === "MERGED") await merge(await mk("เก็บผู้แนะนำ"), z.host);
      else await status(z.host, st);
      await paid(await bill(z.f));
      now[st] = (await got(z.host)).pts;
    }
    console.log(`     ผู้แนะนำที่ใช้งานไม่ได้ ได้รางวัล: ${JSON.stringify(now)}`);
    same("8.7", "(พฤติกรรมวันนี้ · รอเจ้าของ) ผู้แนะนำถูกระงับ/ปิด/ถูกรวม ยังได้ 300 ที่รหัสเดิม", now, { SUSPENDED: 300, CLOSED: 300, MERGED: 300 });
  }

  console.log("── 9 สายรวมเสีย · ข้ามร้าน ──");
  const broken = await mk("ขาดปลาย");
  const [l1, l2] = [await mk("วน1"), await mk("วน2")];
  const alien = await mk("ร้านอื่น", X);
  const toAlien = await mk("ชี้ข้ามร้าน");
  await P.customer.update({ where: { id: broken }, data: { status: "MERGED", mergedIntoId: null } });
  await P.customer.update({ where: { id: l1 }, data: { status: "MERGED", mergedIntoId: l2 } });
  await P.customer.update({ where: { id: l2 }, data: { status: "MERGED", mergedIntoId: l1 } });
  await P.customer.update({ where: { id: toAlien }, data: { status: "MERGED", mergedIntoId: alien } });
  {
    const bad: unknown[] = [];
    for (const [k, id] of [["ไม่มีปลายทาง", broken], ["วน", l1], ["ชี้ข้ามร้าน", toAlien]] as const) {
      const s = await bill(id);
      await paid(s);
      const all = [await got(id), await got(l2), await got(alien)];
      if (all.some((g) => g.pts || g.spent || g.stamps || g.rows) || (await logs(s)).length === 0) bad.push([k, all, await logs(s)]);
    }
    chk("9.1", "สายรวมไม่มีปลายทาง / วน / ชี้ไปร้านอื่น: ไม่ให้ใคร มีบันทึก ไม่ค้าง", bad.length === 0, "0 + บันทึก", bad);
    const s = await bill(alien);
    await paid(s);
    same("9.2", "บิลของร้านนี้ที่ใส่รหัสสมาชิกร้านอื่น: สมาชิกร้านอื่นไม่ได้อะไร", await got(alien), NONE);
  }

  console.log("── 10 memberForBill (ให้ POS เรียกตอนผูกสมาชิก) ──");
  {
    const ask = async (id: string, ctx: Any = S.ctx): Promise<Any> => (facade.memberForBill ? facade.memberForBill({ tenantId: ctx.tenantId, systemId: ctx.systemId }, id) : "ยังไม่มี");
    const [act, susp, closed, erased, a, b, c, d, dEnd] = [await mk("ถามปกติ"), await mk("ถามระงับ"), await mk("ถามปิด"), await mk("ถามลบ"), await mk("ถามต้น"), await mk("ถามกลาง"), await mk("ถามปลาย"), await mk("ถามต้น2"), await mk("ถามปลายระงับ")];
    await status(susp, "SUSPENDED");
    await status(closed, "CLOSED");
    await eraseMember(S.ctx, erased);
    await merge(b, a);
    await merge(c, b);
    await merge(dEnd, d);
    await status(dEnd, "SUSPENDED");
    const told = (r: Any) => typeof r?.notice === "string" && /[ก-๙]/.test(r.notice) && !r.notice.includes(rand);
    const no = (r: Any, reason: string) => r?.linkTo === null && r.earn === false && r.reason === reason && told(r);
    const r0 = await ask(act);
    chk("10.1", "ใช้งานอยู่: ผูกคนเดิม สะสมได้ ไม่มีข้อความ", r0?.linkTo === act && r0.earn === true && r0.notice === null && r0.reason === "ACTIVE", act, r0);
    const r1 = await ask(a);
    chk("10.2", "ถูกรวม 2 ทอด: ผูกปลายสาย สะสมได้ มีข้อความ (ไม่มีชื่อคน)", r1?.linkTo === c && r1.earn === true && r1.reason === "MERGED" && told(r1), c, r1);
    for (const [n, id, reason] of [["10.3", susp, "SUSPENDED"], ["10.4", closed, "CLOSED"], ["10.5", erased, "CLOSED"], ["10.6", d, "SUSPENDED"], ["10.7", broken, "MERGE_CHAIN_BROKEN"], ["10.8", l1, "MERGE_CHAIN_BROKEN"], ["10.9", toAlien, "MERGE_CHAIN_BROKEN"], ["10.10", alien, "NOT_FOUND"], ["10.11", `${TAG}-none`, "NOT_FOUND"]] as const) {
      const r = await ask(id);
      chk(n, `${reason}: ไม่ผูก ไม่สะสม มีข้อความแจ้งพนักงาน`, no(r, reason), reason, r);
    }
    const r2 = await ask(act, X.ctx);
    chk("10.12", "ถามด้วยร้านอื่น: ไม่พบ", no(r2, "NOT_FOUND"), "NOT_FOUND", r2);
    const r3 = await ask("");
    chk("10.13", "รหัสว่าง: ไม่พบ", no(r3, "NOT_FOUND"), "NOT_FOUND", r3);
  }

  console.log("── 11 journey ที่เริ่มจากปิดบิล ──");
  {
    const jid = (await J.createJourney(S.ctx, owner, { name: `บิล ${rand}`, trigger: { event: "pos.sale.paid" }, conditions: { groups: [] }, actions: [{ type: "GIVE_POINTS", params: { points: 7 } }, { type: "WAIT_THEN", params: { days: 1, thenActions: [{ type: "GIVE_POINTS", params: { points: 3 } }] } }], holdoutPct: 0, enabled: true })).id as string;
    const go = (saleId: string) => J.runForEvent({ tenantId: S.t, type: "pos.sale.paid", payload: { saleId }, idempotencyKey: `PosSale#${saleId}#PAID` });
    const later = () => J.runDueWaits({ now: new Date(Date.now() + 2 * 86_400_000), tenantId: S.t });
    const runs = (id: string) => P.automationRun.findMany({ where: { ruleId: jid, customerId: id }, select: { status: true, detail: true, stepIndex: true }, orderBy: { createdAt: "asc" } });
    const pts = async (id: string) => (await got(id)).pts;

    const act = await mk("เจปกติ");
    await go(await bill(act));
    const first = await pts(act);
    await later();
    chk("11.1", "ใช้งานอยู่: ได้ขั้นแรกและขั้นหลังรอ", first === 7 && (await pts(act)) === 10, [7, 10], [first, await pts(act)]);
    for (const [n, st] of [["11.2", "SUSPENDED"], ["11.3", "CLOSED"]] as const) {
      const a = await mk(`เจ${st}`);
      await status(a, st);
      const s = await bill(a);
      await go(s);
      await go(s);
      await later();
      const r = await runs(a);
      chk(n, `${st}: ไม่ได้แต้ม มีแถวข้าม 1 แถวพร้อมเหตุผล`, (await pts(a)) === 0 && r.length === 1 && r[0].status === "SKIPPED" && /ระงับ|ปิด/.test(r[0].detail), "0 + SKIPPED", [await pts(a), r]);
      const b = await mk(`เจรอ${st}`);
      await go(await bill(b));
      await status(b, st);
      await later();
      const rb = await runs(b);
      chk(`${n}b`, `${st} ระหว่างรอ: ขั้นหลังรอไม่ให้ ปิดเป็นข้ามพร้อมเหตุผล`, (await pts(b)) === 7 && rb.some((x: Any) => x.stepIndex !== null && x.status === "SKIPPED" && /ระงับ|ปิด/.test(x.detail)), "7 + SKIPPED", [await pts(b), rb]);
    }
    {
      const [a, b] = [await mk("เจเก่า"), await mk("เจเก็บ")];
      await merge(b, a);
      const s = await bill(a);
      await go(s);
      await go(s);
      const one = await pts(b);
      await later();
      chk("11.4", "บิลของคนที่ถูกรวม: ปลายสายได้ขั้นแรกครั้งเดียวและขั้นหลังรอ", one === 7 && (await pts(b)) === 10 && (await pts(a)) === 0, [7, 10, 0], [one, await pts(b), await pts(a)]);
    }
    {
      const [a, b] = [await mk("เจก่อนรวม"), await mk("เจหลังรวม")];
      const s = await bill(a);
      await go(s);
      await merge(b, a);
      await go(s);
      const one = await pts(b);
      await later();
      chk("11.5", "เข้า journey แล้วถูกรวม: คิวเดิมเล่นซ้ำไม่ให้อีก · ขั้นหลังรอลงปลายสาย", one === 7 && (await pts(b)) === 10 && (await pts(a)) === 0, [7, 10, 0], [one, await pts(b), await pts(a)]);
    }
    {
      const [a, b] = [await mk("เจปลายระงับเก่า"), await mk("เจปลายระงับ")];
      await merge(b, a);
      await status(b, "SUSPENDED");
      await go(await bill(a));
      const r = await runs(b);
      chk("11.6", "ปลายสายถูกระงับ: ไม่ได้ มีแถวข้ามที่ปลายสาย", (await pts(a)) === 0 && (await pts(b)) === 0 && r.length === 1 && r[0].status === "SKIPPED", "SKIPPED", [await pts(a), await pts(b), r]);
    }
    await J.deleteJourney(S.ctx, owner, jid);
    const other = (await J.createJourney(S.ctx, owner, { name: `อื่น ${rand}`, trigger: { event: "booking.completed" }, conditions: { groups: [] }, actions: [{ type: "GIVE_POINTS", params: { points: 7 } }], holdoutPct: 0, enabled: true })).id as string;
    const o = await mk("เจอื่น");
    await status(o, "SUSPENDED");
    await J.runForEvent({ tenantId: S.t, type: "booking.completed", payload: { customerId: o }, idempotencyKey: `${TAG}-bk` });
    chk("11.7", "(พฤติกรรมวันนี้) journey ของเหตุการณ์อื่นไม่เปลี่ยน: สมาชิกระงับยังได้", (await pts(o)) === 7, 7, await pts(o), "MAJOR");
    await J.deleteJourney(S.ctx, owner, other);
  }

  console.log("── 12 รหัสที่ถูกรวมถูกลบข้อมูล/เปิดกลับทีหลัง ──");
  {
    const setup = async () => {
      const [a, b] = [await mk("ลบเก่า"), await mk("ลบเก็บ")];
      await merge(b, a);
      const s = await bill(a);
      await paid(s);
      await eraseMember(S.ctx, a);
      const st = (await P.customer.findUnique({ where: { id: a }, select: { status: true, mergedIntoId: true } })) as Any;
      return { a, b, s, st };
    };
    const v = await setup();
    await voidBill(v.s);
    await queue("pos.sale.voided", v.s);
    same("12.1", `ลบข้อมูลรหัสเก่า (สถานะ ${v.st.status}) แล้วยกเลิกบิล: ย้อนจากปลายสายครบครั้งเดียว`, await got(v.b), { pts: 0, spent: 0, stamps: 0 });
    const r = await setup();
    await refund(r.s, 50_000, false);
    same("12.2", "ลบข้อมูลรหัสเก่าแล้วคืนบางส่วน: ปลายสายลดครึ่ง", await got(r.b), { pts: 20, spent: 50_000, stamps: 1 });
    await refund(r.s, 50_000, true);
    same("12.3", "แล้วคืนที่เหลือ: เป็นศูนย์", await got(r.b), { pts: 0, spent: 0, stamps: 0 });
    const s2 = await bill(r.a);
    await paid(s2);
    same("12.4", "บิลใหม่ที่ผูกรหัสเก่าที่ถูกลบข้อมูล: ยังตามไปปลายสาย", await got(r.b), { pts: PTS, spent: BILL, stamps: 1 });
    const [c, d] = [await mk("เปิดกลับ"), await mk("เปิดกลับเก็บ")];
    await merge(d, c);
    await P.customer.update({ where: { id: c }, data: { status: "ACTIVE" } }); // ข้อมูลก่อนมีกฎห้ามเปิดกลับ
    await paid(await bill(c));
    same("12.5", "รหัสที่ถูกรวมแล้วเคยถูกเปิดกลับ: ของลงปลายสาย", await got(d), ONE);
    same("12.6", "รหัสเก่าไม่ได้อะไร", await got(c), NONE);
  }

  console.log("── 13 ระดับ · 14 ซื้อครั้งแรก ของปลายสาย ──");
  {
    const [a, b] = [await mk("ระดับเก่า"), await mk("ระดับเก็บ")];
    await merge(b, a);
    const s = await bill(a);
    await paid(s);
    const c = (await P.customer.findUnique({ where: { id: b }, select: { spent12mSatang: true, sourceDetail: true } })) as Any;
    chk("13.1", "(พฤติกรรมวันนี้) ยอด 12 เดือนที่ใช้เลื่อนระดับไม่นับบิลที่ยังเป็นรหัสเก่า — ใบแยก", Number(c.spent12mSatang) === 0, 0, String(c.spent12mSatang), "MAJOR");
    chk("14.1", "ซื้อครั้งแรกของปลายสาย = บิลนี้", c.sourceDetail?.firstPurchaseSaleId === s, s, c.sourceDetail);
    await paid(await bill(a));
    const again = (await P.customer.findUnique({ where: { id: b }, select: { sourceDetail: true } })) as Any;
    chk("14.2", "บิลถัดไปไม่เปลี่ยนซื้อครั้งแรก", again.sourceDetail?.firstPurchaseSaleId === s, s, again.sourceDetail);
  }
} catch (e) {
  chk("CRASH", "จบโดยไม่ล้มกลางทาง", false, "จบ", e instanceof Error ? `${e.name}: …${e.message.slice(-600)} ${e.stack?.split("\n").filter((l) => l.includes("qc-member-alive")).slice(0, 2).join(" ")}` : String(e));
} finally {
  const del = async (fn: () => Promise<unknown>) => { try { await fn(); } catch { /* ลำดับ FK — รอบถัดไป */ } };
  await sleep(1500);
  const ids = TENANTS.filter((x) => /^[a-z0-9]+$/i.test(x));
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
console.log(`\n===== QC Member ALIVE =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
