// QC TAXOPT — ตัวเลือกภาษี: F1 จุดเกิด VAT ของบัตรกำนัลต่อชนิดบัตร · F2 การปัด VAT ต่อบรรทัด/ต่อเอกสารต่อสมุด
//
// ใบงาน: ledger/wo-notes/TAXOPT.md · กฎ: skill shark-thai-law common-vat-invoice.md §8 (บัตรของขวัญ) §20 (ปัดเศษ) · domain-shark-accounting-cases.md §3
// ฟิกซ์เจอร์ของตัวเอง (ร้านทิ้ง "QC TAXOPT" — บัญชี VAT 7% + POS + สมาชิก · สร้างเอง ลบตอนจบ · KEEP=1 = เก็บไว้) · ไม่แตะ seed กลาง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC ของเลน> pnpm exec tsx scripts/qc-acc-v2-taxopt.mts   (TAXOPT_ONLY=G,R รันเฉพาะส่วน)
//
// เฉลยมือ F1 (สตางค์ · สมุดจด VAT 7% · ราคารวม VAT · ถอด VAT = 107,000 − ปัดครึ่งขึ้น(107,000×10000/10700) = 7,000):
//   บัตร 1,070 บาท (107,000)
//   MV ขาย:  Dr เงินสด 107,000 / Cr 2110 107,000 · VAT บนบิลขายบัตร 0 (เดิม)
//   SS ขาย:  Dr เงินสด 107,000 / Cr 2110 100,000 / Cr 2200 7,000 · บิลขายบัตร VAT 7,000 · ใบกำกับอย่างย่อ 1 ใบ (ฐาน 100,000)
//   ใช้ทั้งใบกับบิล 1,070 (แถวชำระ POS):
//     MV: Dr 2110 107,000 / Cr รายได้ 100,000 / Cr 2200 7,000 (VAT ตอนใช้ · เดิม)
//     SS: Dr 2110 100,000 / Cr รายได้ 100,000 · ไม่มี 2200 · บิล VAT 0 · ไม่มีใบกำกับใบที่สอง
//   ⇒ Σ ภาษีขาย (ขาย + ใช้) = 7,000 ทั้งสองชนิด (ไม่มี VAT ซ้ำ / ไม่ขาด)
//   บิลผสม 2,140 = SS 1,070 + เงินสด 1,070: บิล VAT = VAT(214,000)=14,000 − 7,000 = 7,000 · JV Dr เงินสด 107,000 · Dr 2110 100,000 / Cr รายได้ 200,000 · Cr 2200 7,000
//     ใบกำกับอย่างย่อของบิล = ยอด 107,000 (หักส่วนบัตร 107,000) VAT 7,000 ⇒ ฐาน 100,000
//   ใช้บางส่วนนอก POS (REST giftcards.use) บัตร SS 107,000: 30,000 · 30,000 · 47,000
//     สะสม 30,000 → ปัดครึ่งขึ้น(7,000×30,000/107,000)=1,963 (1,962.6) · 60,000 → 3,925 (3,925.2) ⇒ ส่วน 1,963 · 1,962 · 3,075 (= 7,000 − 3,925 ใช้หมด)
//     JV ต่อครั้ง Dr 2110 / Cr 4030 = 28,037 · 28,038 · 43,925 (Σ 100,000 = 2110 ตอนขาย) · ไม่มี 2200
//   คืนเข้าบัตร (POS refund) บิล SS 1,070 ทั้งใบ: VAT ใบคืน 0 · Dr รายได้ 100,000 / Cr 2110 100,000 · บัตรกลับ 107,000 · ส่วนภาษีคืนเข้าบัตร 7,000 · ไม่มีใบลดหนี้
//   หมดอายุ SS ที่ใช้ไป 30,000: คงเหลือ 77,000 · ภาษีค้าง 7,000 − 1,963 = 5,037 ⇒ JV Dr 2110 71,963 / Cr 4900 71,963 · ภาษีที่ออกแล้วคงไว้ [U]
//   สมุดไม่จด VAT: SS ขาย = Dr เงินสด / Cr 2110 เต็ม (ไม่มี VAT) · ใช้ = ไม่มี VAT
import { readFileSync } from "node:fs";
// จุดตัด "ระบบลงย้อนหลังให้เอง" ของรุ่นจริงอยู่ในอนาคต (ผู้รวมตั้งวันขึ้นระบบ) — ชุดนี้ทดสอบพฤติกรรมหลังจุดตัด จึงเลื่อนมาก่อนวันทดสอบ
process.env.GIFTCARD_POST_AUTO_SINCE = "2026-12-24 00:00:00";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-taxopt");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 900)}`}`);
};
const eq = (id: string, n: string, act: unknown, exp: unknown) => chk(id, n, JSON.stringify(act) === JSON.stringify(exp), exp, act);
const tryEq = async (id: string, n: string, fn: () => Promise<[unknown, unknown]>) => {
  try {
    const [a, e] = await fn();
    eq(id, n, a, e);
  } catch (e) {
    chk(id, n, false, "no throw", `THROW ${e instanceof Error ? e.message : String(e)}`.slice(0, 400));
  }
};
const ONLY = (process.env.TAXOPT_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);
const KEEP = process.env.KEEP === "1";

const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const STR: Any = await import("@/lib/modules/account/sales-tax-report" as string);
const REP: Any = await import("@/lib/modules/account/reports" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const posSvc: Any = await import("@/lib/modules/pos/service" as string);
const refundMod: Any = await import("@/lib/modules/pos/refund" as string);
const devMod: Any = await import("@/lib/modules/pos/device" as string);
const shiftMod: Any = await import("@/lib/modules/pos/shift" as string);
const { drainAll } = (await import("@/lib/outbox-consumers" as string)) as Any;
let PV: Any = null;
try {
  PV = await import("@/lib/money/prepaid-vat" as string);
} catch {
  PV = null;
}

const bkk = new Date(Date.now() + 7 * 3600_000);
const M = bkk.toISOString().slice(0, 7);
async function drain() {
  for (let i = 0; i < 30; i++) if (!(await drainAll()).processed) return;
}
async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name);
  await prisma.$executeRawUnsafe(`SELECT set_config('shark.ledger_purge', 'on', false)`).catch(() => undefined);
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId);
      } catch {
        still.push(t);
      }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
}

// ═══ G0 ตัวคิดบริสุทธิ์ ═══
if (on("G0")) {
  console.log("\n── G0 ตัวคิดส่วนภาษีของบัตรแลกบริการ (prepaid-vat) ──");
  if (!PV) chk("G0.0", "มีตัวคิด src/lib/money/prepaid-vat.ts", false, "module", "missing");
  else {
    const st = (bal: number, rel: number) => ({ initialSatang: 107_000, balanceSatang: bal, saleVatSatang: 7_000, releasedVatSatang: rel });
    const v1 = PV.prepaidVatOnUse(st(107_000, 0), 30_000);
    const v2 = PV.prepaidVatOnUse(st(77_000, v1), 30_000);
    const v3 = PV.prepaidVatOnUse(st(47_000, v1 + v2), 47_000);
    eq("G0.1", "ใช้ 30,000 · 30,000 · 47,000 ⇒ ส่วนภาษี 1,963 · 1,962 · 3,075 (Σ 7,000 · ผลต่างยอดสะสมปัดครึ่งขึ้น)", [v1, v2, v3, v1 + v2 + v3], [1_963, 1_962, 3_075, 7_000]);
    // ใช้ทีละ 1 สตางค์ 1,000 ครั้ง + ใช้ที่เหลือ — Σ ต้อง = 7,000 เสมอ
    let rel = 0;
    let bal = 107_000;
    for (let i = 0; i < 1000; i++) {
      rel += PV.prepaidVatOnUse(st(bal, rel), 1);
      bal -= 1;
    }
    rel += PV.prepaidVatOnUse(st(bal, rel), bal);
    eq("G0.2", "ใช้ 1 สตางค์ × 1,000 แล้วใช้ที่เหลือ ⇒ Σ ส่วนภาษี = 7,000 (ไม่มีเศษหาย)", rel, 7_000);
    const back = PV.prepaidVatOnRestore(st(47_000, v1 + v2), 60_000);
    eq("G0.3", "คืนเข้าบัตรจนเต็มมูลค่า ⇒ คืนส่วนภาษีที่ปล่อยไปทั้งหมด (3,925)", back, 3_925);
    eq("G0.4", "ภาษีค้างกับคงเหลือ (หมดอายุ) = 7,000 − 1,963 = 5,037", PV.prepaidVatLeft({ saleVatSatang: 7_000, releasedVatSatang: 1_963 }), 5_037);
    eq("G0.5", "บัตรไม่มีภาษีตอนขาย (V=0) ⇒ ส่วนภาษี 0", PV.prepaidVatOnUse({ ...st(107_000, 0), saleVatSatang: 0 }, 50_000), 0);
    // TAXOPT2 REVIEW-FIX S4 ▸ ส่วน VAT ของบัตร "ไม่คิด VAT ตอนใช้" = VAT ของบิล × ยอดบัตร ÷ ยอดบิล (ปัดครึ่งขึ้นจากยอดสะสม · จ่ายครบบิล = ใบสุดท้ายรับเศษ) ◂
    const pr = (v: number, g: number, a: number[]) => (typeof PV.proRataVatShares === "function" ? PV.proRataVatShares(v, g, a) : "missing");
    eq("G0.6", "S4 บิลยกเว้น 100,000 + มาตรฐาน 107,000 (VAT บิล 7,000 · ยอด 207,000) บัตร 100,000 ⇒ 7,000×100,000÷207,000 = 3,381.64 → 3,382", pr(7_000, 207_000, [100_000]), [3_382]);
    eq("G0.7", "S4 บิลมาตรฐานล้วน 214,000 (VAT 14,000) บัตร 107,000 ⇒ 7,000 (เท่าเดิม)", pr(14_000, 214_000, [107_000]), [7_000]);
    eq("G0.8", "S4 สองใบ + เงินสด: บิล 300,000 (VAT 19,626) บัตร 100,000 · 50,000 ⇒ 6,542 · 3,271 (สะสม 150,000 → 9,813)", pr(19_626, 300_000, [100_000, 50_000]), [6_542, 3_271]);
    eq("G0.9", "S4 สองใบจ่ายครบบิล 30,000 (VAT 1,963) บัตร 10,000 · 20,000 ⇒ 654 · 1,309 (ใบสุดท้ายรับเศษ · Σ = VAT บิลพอดี)", pr(1_963, 30_000, [10_000, 20_000]), [654, 1_309]);
    eq("G0.10", "S4 ส่วนลด: บิล 200,000 (VAT 13,084) บัตร 107,000 ⇒ 13,084×107,000÷200,000 = 6,999.94 → 7,000 · VAT บิล 0 / ยอด 0 / ยอดบัตรเกินบิล (จ่ายทิป) = ไม่เกิน VAT บิล", [pr(13_084, 200_000, [107_000]), pr(0, 100_000, [50_000]), pr(7_000, 0, [50_000]), pr(7_000, 107_000, [120_000])], [[7_000], [0], [0], [7_000]]);
  }
}

const TENANT_NAME = "QC TAXOPT";
const OWNER_EMAIL = "qc-taxopt@qc.local";
let tid = "";
try {
  console.log("\n── P1 ฟิกซ์เจอร์ร้าน TAXOPT ──");
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-taxopt-${Date.now().toString(36)}`, status: "ACTIVE", enabledModules: ["ACCOUNT", "POS", "MEMBER"] } })).id;
  const owner = (await prisma.user.findFirst({ where: { email: OWNER_EMAIL } })) ?? (await prisma.user.create({ data: { email: OWNER_EMAIL, name: "เจ้าของ TAXOPT" } }));
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const unit = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "สาขาภาษี", slug: `taxopt-${Date.now().toString(36)}`, status: "ACTIVE" } });
  const accSys = await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี TAXOPT");
  const posSys = await sysSvc.createSystem(tid, "POS", "ขายหน้าร้าน TAXOPT");
  const memSys = await sysSvc.createSystem(tid, "MEMBER", "สมาชิก TAXOPT");
  for (const s of [accSys, posSys, memSys]) await sysSvc.linkUnit(tid, s.id, unit.id);
  const SYS = accSys.id;
  const POS = posSys.id;
  const MSYS = memSys.id;
  await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "POS", linkedId: POS } });
  await acc.saveSettings(tid, SYS, { orgPrefix: "บริษัท", orgName: "ภาษีทดสอบ จำกัด", taxId: "0105566077777", branchCode: "00000", branchName: "สำนักงานใหญ่", address: "7 ถ.ทดสอบ", vatRegistered: true, taxPointBasis: "ON_ISSUE" });
  await gl.ensureAccounting({ tenantId: tid, systemId: SYS });
  const ctx = { tenantId: tid, systemId: SYS };
  const ownerActor = { userId: owner.id, role: "OWNER", unitAccess: ["*"], permissions: {} };
  const DEV = `txdev${Date.now().toString(36)}`;
  const pctx = { tenantId: tid, systemId: POS, unitId: unit.id };
  await devMod.registerDevice(pctx, ownerActor, { name: "เครื่องหน้าร้าน", deviceCode: DEV });
  await shiftMod.openShift({ ...pctx, deviceId: DEV }, ownerActor, { deviceId: DEV, deviceLabel: "เครื่องหน้าร้าน", floatSatang: 0 });
  const shiftId = (await prisma.posShift.findFirst({ where: { tenantId: tid, deviceId: DEV, status: "OPEN" } }))?.id;
  const G: Any = await import("@/lib/modules/giftcard" as string);
  const gctx = { tenantId: tid, systemId: MSYS, posSystemId: POS, actorUserId: owner.id };
  const s0 = await G.getSettings(gctx);
  eq("P1.1", "ค่าเริ่มของร้าน: vatTiming = MONEY_VALUE (พฤติกรรมเดิม)", s0.vatTiming, "MONEY_VALUE");
  await G.setSettings(gctx, ownerActor, { enabled: true, accountingLink: true });

  const tag = Date.now().toString(36);
  let seq = 0;
  const sellCard = async (vt: "MONEY_VALUE" | "SPECIFIED_SERVICE", satang = 107_000) => {
    await G.setSettings(gctx, ownerActor, { vatTiming: vt });
    const r = await G.sell(gctx, ownerActor, { satang, payMethods: [{ type: "CASH", amountSatang: satang }], unitId: unit.id, recipient: { print: true }, idempotencyKey: `tx-${tag}-${++seq}` });
    await drain();
    return r as { giftCardId: string; number: string; pin: string; saleId: string; accountingDocId: string | null };
  };
  const card = (id: string) => prisma.giftCard.findUnique({ where: { id } });
  const linesOf = async (where: Any) => {
    const es = await prisma.accountJournalEntry.findMany({ where: { systemId: SYS, ...where }, include: { lines: { include: { account: { select: { code: true } } } } } });
    const by: Record<string, number> = {};
    for (const e of es) for (const l of e.lines) by[l.account.code] = (by[l.account.code] ?? 0) + l.credit - l.debit; // + = เครดิตสุทธิ
    return { n: es.length, by };
  };
  const rev = (by: Record<string, number>) => (by["4000"] ?? 0) + (by["4030"] ?? 0);
  const sell = async (key: string, gross: number, payMethods: Any[]) => {
    const r = await prisma.$transaction((tx: Any) =>
      posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-${key}`, lines: [{ name: `บริการ ${key}`, qty: 1, unitPriceSatang: gross }], payMethods }, tx),
    );
    await drain();
    return r as { saleId: string; receiptNo: string };
  };
  const gcPay = (c: { number: string; pin: string }, satang: number) => ({ type: "GIFT_CARD", amountSatang: satang, giftCard: { number: c.number, pin: c.pin } });
  const docsOf = (saleId: string) => prisma.accountDocument.findMany({ where: { systemId: SYS, refType: "PosSale", refId: saleId }, select: { docType: true, grandTotal: true, vatAmount: true, subTotal: true, status: true } });

  // ═══ G1 ขายบัตร ═══
  const mv = await sellCard("MONEY_VALUE");
  const ss = await sellCard("SPECIFIED_SERVICE");
  if (on("G1")) {
    console.log("\n── G1 ขายบัตร: MV = เดิม · SS = VAT + ใบกำกับตอนขาย ──");
    const mvSale = await prisma.posSale.findUnique({ where: { id: mv.saleId } });
    const mvJ = await linesOf({ refType: "GiftCard", refId: mv.giftCardId });
    eq("G1.1", "MV: บิลขายบัตร VAT 0 · JV GiftCard Dr 1000 107,000 / Cr 2110 107,000 · ไม่มี 2200 · บัตร vatTiming MONEY_VALUE saleVat 0", [mvSale?.vatSatang, mvJ.n, mvJ.by["1000"], mvJ.by["2110"], mvJ.by["2200"] ?? 0, (await card(mv.giftCardId))?.vatTiming, (await card(mv.giftCardId))?.saleVatSatang], [0, 1, -107_000, 107_000, 0, "MONEY_VALUE", 0]);
    const ssSale = await prisma.posSale.findUnique({ where: { id: ss.saleId } });
    const ssJ = await linesOf({ refType: "PosSale", refId: ss.saleId });
    const ssC = await card(ss.giftCardId);
    eq("G1.2", "SS: บิลขายบัตร VAT 7,000 · บัตร saleVat 7,000 (สำเนา) · JV PosSale#บิล#GIFTCARD_SOLD Dr 1000 107,000 / Cr 2110 100,000 / Cr 2200 7,000 · accountingDocId = JV นั้น", [ssSale?.vatSatang, ssC?.vatTiming, ssC?.saleVatSatang, ssJ.n, ssJ.by["1000"], ssJ.by["2110"], ssJ.by["2200"], !!ssC?.accountingDocId], [7_000, "SPECIFIED_SERVICE", 7_000, 1, -107_000, 100_000, 7_000, true]);
    const d = await docsOf(ss.saleId);
    eq("G1.3", "SS: ใบกำกับภาษีอย่างย่อของบิลขายบัตร 1 ใบ (ยอด 107,000 · VAT 7,000 · ฐาน 100,000)", d.map((x: Any) => [x.docType, x.grandTotal, x.vatAmount, x.subTotal]), [["TAX_INVOICE_ABB", 107_000, 7_000, 100_000]]);
    await G.setSettings(gctx, ownerActor, { vatTiming: "MONEY_VALUE" });
    eq("G1.4", "เปลี่ยนค่าร้านภายหลัง ⇒ บัตรที่ขายไปแล้วคงชนิดตอนขาย (SS ยัง SPECIFIED_SERVICE)", (await card(ss.giftCardId))?.vatTiming, "SPECIFIED_SERVICE");
    let err = "";
    try {
      await G.reload(gctx, ownerActor, { number: ss.number, satang: 10_000, payMethods: [{ type: "CASH", amountSatang: 10_000 }], unitId: unit.id, idempotencyKey: `tx-${tag}-rl1` });
    } catch (e) {
      err = (e as Error).message;
    }
    eq("G1.5", "SS เติมเงินไม่ได้ (ข้อความไทย) · ยอดคงเดิม", [/เติมเงินไม่ได้/.test(err), (await card(ss.giftCardId))?.balanceSatang], [true, 107_000]);
    const rl = await G.reload(gctx, ownerActor, { number: mv.number, satang: 10_000, payMethods: [{ type: "CASH", amountSatang: 10_000 }], unitId: unit.id, idempotencyKey: `tx-${tag}-rl2` }).catch((e: Error) => ({ err: e.message }));
    eq("G1.6", "positive control: MV เติมเงินได้ (117,000)", (rl as Any).balanceAfter, 117_000);
    let verr = "";
    try {
      await posSvc.voidSale(tid, unit.id, ss.saleId, { actorUserId: owner.id, reason: "QC ยกเลิกบิลขายบัตร SS" });
    } catch (e) {
      verr = (e as Error).message;
    }
    eq("G1.7", "บิลขายบัตร SS ยกเลิกแบบบิลไม่ได้ · JV/ใบกำกับไม่ถูกกลับ", [/บัตรแลกบริการ/.test(verr), (await prisma.posSale.findUnique({ where: { id: ss.saleId } }))?.status, (await linesOf({ refType: "PosSale", refId: ss.saleId })).by["2200"]], [true, "PAID", 7_000]);
  }

  // ═══ G2 แถวชำระ POS (หน้าขายใหม่ · หน้าขายรุ่นเดิมใช้ createSale ตัวเดียวกัน) ═══
  const ssA = await sellCard("SPECIFIED_SERVICE");
  const mvA = await sellCard("MONEY_VALUE");
  const ssB = await sellCard("SPECIFIED_SERVICE");
  const b1 = await sell("b1", 107_000, [gcPay(ssA, 107_000)]);
  const b2 = await sell("b2", 107_000, [gcPay(mvA, 107_000)]);
  const b3 = await sell("b3", 214_000, [gcPay(ssB, 107_000), { type: "CASH", amountSatang: 107_000 }]);
  if (on("G2")) {
    console.log("\n── G2 ใช้บัตรเป็นแถวชำระ POS ──");
    const s1 = await prisma.posSale.findUnique({ where: { id: b1.saleId } });
    const j1 = await linesOf({ refType: "PosSale", refId: b1.saleId });
    eq("G2.1", "SS จ่ายครบ: บิล VAT 0 · JV Dr 2110 100,000 / Cr รายได้ 100,000 · ไม่มี 2200 · ไม่มีใบกำกับใบที่สอง", [s1?.vatSatang, j1.by["2110"], rev(j1.by), j1.by["2200"] ?? 0, (await docsOf(b1.saleId)).length], [0, -100_000, 100_000, 0, 0]);
    const u1 = await prisma.giftCardTxn.findFirst({ where: { giftCardId: ssA.giftCardId, type: "USE" } });
    eq("G2.2", "รายการ USE ของบัตร SS เก็บส่วนภาษี 7,000", u1?.vatSatang, 7_000);
    const s2 = await prisma.posSale.findUnique({ where: { id: b2.saleId } });
    const j2 = await linesOf({ refType: "PosSale", refId: b2.saleId });
    eq("G2.3", "MV จ่ายครบ (เดิม): บิล VAT 7,000 · Dr 2110 107,000 / Cr รายได้ 100,000 / Cr 2200 7,000 · ใบกำกับอย่างย่อของบิล", [s2?.vatSatang, j2.by["2110"], rev(j2.by), j2.by["2200"], (await docsOf(b2.saleId)).map((d: Any) => d.docType)], [7_000, -107_000, 100_000, 7_000, ["TAX_INVOICE_ABB"]]);
    const s3 = await prisma.posSale.findUnique({ where: { id: b3.saleId } });
    const j3 = await linesOf({ refType: "PosSale", refId: b3.saleId });
    eq("G2.4", "บิลผสม 2,140 (SS 1,070 + เงินสด 1,070): บิล VAT 7,000 · Dr 1000 107,000 · Dr 2110 100,000 / Cr รายได้ 200,000 · Cr 2200 7,000", [s3?.vatSatang, j3.by["1000"], j3.by["2110"], rev(j3.by), j3.by["2200"]], [7_000, -107_000, -100_000, 200_000, 7_000]);
    eq("G2.5", "บิลผสม: ใบกำกับอย่างย่อ = ส่วนที่ไม่ใช่บัตร (ยอด 107,000 · VAT 7,000)", (await docsOf(b3.saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]), [["TAX_INVOICE_ABB", 107_000, 7_000]]);
    // กัน VAT ซ้ำเชิงโครงสร้าง: Σ ภาษีขายของ (ขายบัตร + ใช้บัตร) = VAT ของมูลค่าบัตร ทั้งสองชนิด
    const vSS = ((await linesOf({ refType: "PosSale", refId: ssA.saleId })).by["2200"] ?? 0) + (j1.by["2200"] ?? 0);
    const vMV = ((await linesOf({ refType: "GiftCard", refId: mvA.giftCardId })).by["2200"] ?? 0) + (j2.by["2200"] ?? 0);
    eq("G2.6", "Σ ภาษีขาย ขาย+ใช้ (แถวชำระ POS): SS = 7,000 · MV = 7,000 (ไม่ซ้ำ ไม่ขาด)", [vSS, vMV], [7_000, 7_000]);
    const legacy = readFileSync("src/lib/actions/pos.ts", "utf8");
    chk("G2.7", "หน้าขายรุ่นเดิมใช้แถวชำระ GIFT_CARD ผ่าน createSale ตัวเดียวกัน (ไม่มีทางลงบัตรแยก)", /legacyPayMethods/.test(legacy) && /createSale|registerSale/.test(legacy), "legacy→createSale", null);
  }

  // ═══ G3 ใช้นอก POS (REST giftcards.use · wallet.apply ใช้ตัวเดียวกัน) ═══
  const ssC = await sellCard("SPECIFIED_SERVICE");
  const mvC = await sellCard("MONEY_VALUE");
  if (on("G3")) {
    console.log("\n── G3 ใช้บัตรนอก POS (giftcards.use) ──");
    const uses = [];
    for (const [i, x] of [30_000, 30_000, 47_000].entries()) uses.push(await G.use(gctx, { number: ssC.number, pin: ssC.pin, satang: x, saleId: `ext-${tag}-${i}`, idempotencyKey: `tx-${tag}-u${i}` }));
    const txns = await prisma.giftCardTxn.findMany({ where: { giftCardId: ssC.giftCardId, type: "USE" }, orderBy: { createdAt: "asc" } });
    const js = [];
    for (const u of uses) js.push(await linesOf({ refType: "GiftCardTxn", refId: u.txnId }));
    eq("G3.1", "SS ใช้ 30,000 · 30,000 · 47,000 ⇒ ส่วนภาษี 1,963 · 1,962 · 3,075", txns.map((t: Any) => t.vatSatang), [1_963, 1_962, 3_075]);
    eq("G3.2", "JV ต่อครั้ง Cr 4030 = 28,037 · 28,038 · 43,925 (Σ 100,000) · ไม่มี 2200", [js.map((j) => j.by["4030"]), js.reduce((n, j) => n + (j.by["4030"] ?? 0), 0), js.map((j) => j.by["2200"] ?? 0)], [[28_037, 28_038, 43_925], 100_000, [0, 0, 0]]);
    const all2110 = (await linesOf({ refType: "PosSale", refId: ssC.saleId })).by["2110"]! + js.reduce((n, j) => n + (j.by["2110"] ?? 0), 0);
    eq("G3.3", "2110 ของบัตร SS หลังใช้หมด = 0 (ขาย 100,000 − ใช้ 100,000)", all2110, 0);
    const um = await G.use(gctx, { number: mvC.number, pin: mvC.pin, satang: 107_000, saleId: `ext-${tag}-mv`, idempotencyKey: `tx-${tag}-umv` });
    const jm = await linesOf({ refType: "GiftCardTxn", refId: um.txnId });
    eq("G3.4", "MV ใช้นอก POS (เดิม · B2 5e): Cr 4030 100,000 + Cr 2200 7,000", [jm.by["4030"], jm.by["2200"]], [100_000, 7_000]);
    const vSS = ((await linesOf({ refType: "PosSale", refId: ssC.saleId })).by["2200"] ?? 0) + js.reduce((n, j) => n + (j.by["2200"] ?? 0), 0);
    const vMV = ((await linesOf({ refType: "GiftCard", refId: mvC.giftCardId })).by["2200"] ?? 0) + (jm.by["2200"] ?? 0);
    eq("G3.5", "Σ ภาษีขาย ขาย+ใช้ (นอก POS): SS = 7,000 · MV = 7,000", [vSS, vMV], [7_000, 7_000]);
    const wal = readFileSync("src/lib/modules/member/wallet.ts", "utf8");
    chk("G3.6", "wallet.apply (giftCardAsTender) ตัดบัตรด้วย giftcard.use ตัวเดียวกัน", /giftCardAsTender/.test(wal) && /\.use\(/.test(wal), "use()", null);
  }

  // ═══ G4 คืนเงิน / ยกเลิก / หมดอายุ ═══
  if (on("G4")) {
    console.log("\n── G4 คืนเข้าบัตร · ยกเลิกบิล · หมดอายุ ──");
    const rctx = { tenantId: tid, systemId: POS, unitId: unit.id, deviceId: DEV };
    const ssR = await sellCard("SPECIFIED_SERVICE");
    const bR = await sell("bR", 107_000, [gcPay(ssR, 107_000)]);
    const lineR = (await prisma.posSaleLine.findFirst({ where: { saleId: bR.saleId } }))!.id;
    const rf = await refundMod.refundSale(rctx, ownerActor, { saleId: bR.saleId, lines: [{ lineId: lineR, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "คืนเข้าบัตร", idempotencyKey: `tx-${tag}-rf` });
    await drain();
    const rid = rf?.refundSaleId ?? rf?.refund?.id ?? rf?.saleId ?? (await prisma.posSale.findFirst({ where: { refSaleId: bR.saleId, docType: "REFUND" } }))?.id;
    const rrow = await prisma.posSale.findUnique({ where: { id: rid } });
    const jr = await linesOf({ refType: "PosSale", refId: rid });
    const rTxn = await prisma.giftCardTxn.findFirst({ where: { giftCardId: ssR.giftCardId, type: "REFUND" } });
    eq("G4.1", "คืนบิล SS ทั้งใบเข้าบัตร: VAT ใบคืน 0 · Dr รายได้ 100,000 / Cr 2110 100,000 · ไม่มี 2200 · ไม่มีใบลดหนี้ · บัตร 107,000 · ส่วนภาษีคืนเข้าบัตร 7,000", [rrow?.vatSatang, rev(jr.by), jr.by["2110"], jr.by["2200"] ?? 0, (await docsOf(rid)).length, (await card(ssR.giftCardId))?.balanceSatang, rTxn?.vatSatang], [0, -100_000, 100_000, 0, 0, 107_000, 7_000]);
    const bR2 = await sell("bR2", 107_000, [gcPay(ssR, 107_000)]);
    const u2 = await prisma.giftCardTxn.findFirst({ where: { giftCardId: ssR.giftCardId, type: "USE", refType: "PosPayment" }, orderBy: { createdAt: "desc" } });
    eq("G4.2", "ใช้ซ้ำหลังคืน: ส่วนภาษี 7,000 อีกครั้ง · บิล VAT 0 (ไม่มี VAT ตอนใช้)", [u2?.vatSatang, (await prisma.posSale.findUnique({ where: { id: bR2.saleId } }))?.vatSatang], [7_000, 0]);
    // บิลผสม คืนส่วนเงินสดแยก + ส่วนบัตรเข้าบัตร
    const ssM = await sellCard("SPECIFIED_SERVICE");
    const bM = await prisma.$transaction((tx: Any) =>
      posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-bM`, lines: [{ name: "ก", qty: 1, unitPriceSatang: 107_000 }, { name: "ข", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(ssM, 107_000), { type: "CASH", amountSatang: 107_000 }] }, tx),
    );
    await drain();
    const lm = await prisma.posSaleLine.findMany({ where: { saleId: bM.saleId }, orderBy: { id: "asc" } });
    await refundMod.refundSale(rctx, ownerActor, { saleId: bM.saleId, lines: [{ lineId: lm[0].id, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "ส่วนบัตร", idempotencyKey: `tx-${tag}-rm1` });
    await drain();
    const rm1 = await prisma.posSale.findFirst({ where: { refSaleId: bM.saleId, docType: "REFUND" }, orderBy: { createdAt: "asc" } });
    const jm1 = await linesOf({ refType: "PosSale", refId: rm1.id });
    eq("G4.3", "บิลผสม คืนส่วนบัตรเข้าบัตร: VAT ใบคืน 0 · Dr รายได้ 100,000 / Cr 2110 100,000 · ไม่มีใบลดหนี้", [rm1?.vatSatang, rev(jm1.by), jm1.by["2110"], jm1.by["2200"] ?? 0, (await docsOf(rm1.id)).length], [0, -100_000, 100_000, 0, 0]);
    await refundMod.refundSale(rctx, ownerActor, { saleId: bM.saleId, lines: [{ lineId: lm[1].id, qty: 1, restock: false }], payMethods: [{ type: "CASH", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "ส่วนเงินสด", idempotencyKey: `tx-${tag}-rm2` });
    await drain();
    const rm2 = await prisma.posSale.findFirst({ where: { refSaleId: bM.saleId, docType: "REFUND" }, orderBy: { createdAt: "desc" } });
    const jm2 = await linesOf({ refType: "PosSale", refId: rm2.id });
    eq("G4.4", "บิลผสม คืนส่วนเงินสด: VAT ใบคืน 7,000 · Dr รายได้ 100,000 · Dr 2200 7,000 / Cr 1000 107,000 · ใบลดหนี้ ยอด 107,000 VAT 7,000", [rm2?.vatSatang, rev(jm2.by), jm2.by["2200"], jm2.by["1000"], (await docsOf(rm2.id)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount])], [7_000, -100_000, -7_000, 107_000, [["CREDIT_NOTE", 107_000, 7_000]]]);
    let cerr = "";
    const ssX = await sellCard("SPECIFIED_SERVICE");
    const bX = await sell("bX", 107_000, [gcPay(ssX, 107_000)]);
    const lx = (await prisma.posSaleLine.findFirst({ where: { saleId: bX.saleId } }))!.id;
    const rx = await refundMod.refundSale(rctx, ownerActor, { saleId: bX.saleId, lines: [{ lineId: lx, qty: 1, restock: false }], payMethods: [{ type: "CASH", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "ขอเงินสด", idempotencyKey: `tx-${tag}-rx` }).catch((e: Error) => ({ refused: e.message }));
    cerr = JSON.stringify(rx);
    eq("G4.5", "บิลที่บัตร SS จ่าย: คืนเป็นเงินสดเกินส่วนที่จ่ายเงิน ⇒ ปฏิเสธ (ไม่มีใบคืน)", [/REFUND_METHOD_INVALID|คืนเข้าบัตร|เงินสด/.test(cerr), await prisma.posSale.count({ where: { refSaleId: bX.saleId, docType: "REFUND" } })], [true, 0]);
    // ยกเลิกบิลที่บัตร SS จ่าย (ผสม) → JV กลับทั้งใบ · บัตรได้ยอด+ส่วนภาษีคืน
    const ssV = await sellCard("SPECIFIED_SERVICE");
    const bV = await sell("bV", 214_000, [gcPay(ssV, 107_000), { type: "CASH", amountSatang: 107_000 }]);
    await posSvc.voidSale(tid, unit.id, bV.saleId, { actorUserId: owner.id, reason: "QC void บิลผสม SS" });
    await drain();
    const jv = await linesOf({ refType: "PosSale", refId: bV.saleId });
    const vTxn = await prisma.giftCardTxn.findFirst({ where: { giftCardId: ssV.giftCardId, type: "REFUND" } });
    eq("G4.6", "ยกเลิกบิลผสม SS: JV สุทธิ 0 ทุกบัญชี (2110 · 2200 · รายได้) · บัตร 107,000 · ส่วนภาษีคืนเข้าบัตร 7,000 · ใบกำกับของบิลยกเลิก", [jv.by["2110"], jv.by["2200"], rev(jv.by), (await card(ssV.giftCardId))?.balanceSatang, vTxn?.vatSatang, (await docsOf(bV.saleId)).map((d: Any) => d.status)], [0, 0, 0, 107_000, 7_000, ["VOIDED"]]);
    // หมดอายุ: บัตร SS ใช้ไป 30,000 นอก POS
    const ssE = await sellCard("SPECIFIED_SERVICE");
    await G.use(gctx, { number: ssE.number, pin: ssE.pin, satang: 30_000, saleId: `ext-${tag}-e`, idempotencyKey: `tx-${tag}-ue` });
    await prisma.giftCard.update({ where: { id: ssE.giftCardId }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    await G.expireDue();
    const ex = await prisma.giftCardTxn.findFirst({ where: { giftCardId: ssE.giftCardId, type: "EXPIRE" } });
    const je = ex ? await linesOf({ refType: "GiftCardTxn", refId: ex.id }) : { by: {} as Record<string, number> };
    eq("G4.7", "หมดอายุ SS (คงเหลือ 77,000 · ภาษีค้าง 5,037 คงไว้ [U]): EXPIRE vatSatang 5,037 · JV Dr 2110 71,963 / Cr 4900 71,963 · ไม่แตะ 2200", [ex?.satang, ex?.vatSatang, je.by["2110"], je.by["4900"], je.by["2200"] ?? 0], [77_000, 5_037, -71_963, 71_963, 0]);
    const sumSS2110 = (await linesOf({ refType: "PosSale", refId: ssE.saleId })).by["2110"]! + (await linesOf({ refType: "GiftCardTxn", refId: { in: (await prisma.giftCardTxn.findMany({ where: { giftCardId: ssE.giftCardId }, select: { id: true } })).map((t: Any) => t.id) } })).by["2110"]!;
    eq("G4.8", "2110 ของบัตร SS หลังหมดอายุ = 0", sumSS2110, 0);
    const mvE = await sellCard("MONEY_VALUE");
    await prisma.giftCard.update({ where: { id: mvE.giftCardId }, data: { expiresAt: new Date(Date.now() - 60_000) } });
    await G.expireDue();
    const exm = await prisma.giftCardTxn.findFirst({ where: { giftCardId: mvE.giftCardId, type: "EXPIRE" } });
    const jem = exm ? await linesOf({ refType: "GiftCardTxn", refId: exm.id }) : { by: {} as Record<string, number> };
    eq("G4.9", "positive control: MV หมดอายุ (เดิม) Dr 2110 107,000 / Cr 4900 107,000 · vatSatang 0", [exm?.vatSatang, jem.by["2110"], jem.by["4900"]], [0, -107_000, 107_000]);
  }

  // ═══ G5 สมุดไม่จด VAT ═══
  if (on("G5")) {
    console.log("\n── G5 สมุดไม่จด VAT ──");
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: false } });
    const ssN = await sellCard("SPECIFIED_SERVICE");
    const jn = await linesOf({ refType: "PosSale", refId: ssN.saleId });
    const bn = await sell("bN", 107_000, [gcPay(ssN, 107_000)]);
    const jbn = await linesOf({ refType: "PosSale", refId: bn.saleId });
    eq("G5.1", "ไม่จด VAT: SS ขาย Dr 1000 / Cr 2110 107,000 · ไม่มี 2200 · บัตร saleVat 0 · ใช้ = Dr 2110 107,000 / Cr รายได้ 107,000 · ไม่มีภาษีทั้งสองทาง", [(await card(ssN.giftCardId))?.saleVatSatang, jn.by["2110"], jn.by["2200"] ?? 0, jbn.by["2110"], rev(jbn.by), jbn.by["2200"] ?? 0], [0, 107_000, 0, -107_000, 107_000, 0]);
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: true } });
  }

  // ═══ G6 รายงานภาษีขาย / ภ.พ.30 ═══
  if (on("G6")) {
    console.log("\n── G6 รายงานภาษีขาย · ภ.พ.30 ──");
    const r = await STR.salesTaxReport(ctx, M, { abbMode: "PER_BILL" });
    const rowOf = (no: string) => r.rows.filter((x: Any) => x.docNo === no);
    const ssSaleNo = (await prisma.posSale.findUnique({ where: { id: ss.saleId } }))?.receiptNo;
    const b1No = (await prisma.posSale.findUnique({ where: { id: b1.saleId } }))?.receiptNo;
    const b3No = (await prisma.posSale.findUnique({ where: { id: b3.saleId } }))?.receiptNo;
    eq("G6.1", "แถวขายบัตร SS (เดือนที่ขาย): ฐาน 100,000 · ภาษี 7,000", rowOf(ssSaleNo).map((x: Any) => [x.base, x.vat]), [[100_000, 7_000]]);
    eq("G6.2", "บิลที่บัตร SS จ่ายครบไม่มีแถว · บิลผสม = ฐาน 100,000 ภาษี 7,000", [rowOf(b1No).length, rowOf(b3No).map((x: Any) => [x.base, x.vat])], [0, [[100_000, 7_000]]]);
    eq("G6.3", "ภาษีรวมรายงาน = GL 2200 ของเดือน · ข้อตรวจผ่านทั้งหมด", [r.total.vat === r.glVat, r.checks.filter((c: Any) => c.ok === false).map((c: Any) => c.key ?? c.id ?? c.label)], [true, []]);
    const pp = await REP.pp30(ctx, M, { abbMode: "PER_BILL" });
    eq("G6.4", "ภ.พ.30: ภาษีขาย = รายงาน · ฐานยอดขาย = รายงาน", [pp.output.total, pp.output.base], [r.total.vat, r.total.base]);
  }

  // ═══ รอบแก้ (TAXOPT-REVIEW) — G7–G12 อยู่หลัง G6 เพื่อไม่เปลี่ยนตัวเลขรายงานของ G6 ═══
  const rctx = { tenantId: tid, systemId: POS, unitId: unit.id, deviceId: DEV };
  const setRaw = (data: Any) => prisma.giftCardSettings.updateMany({ where: { systemId: MSYS }, data });
  const refusal = async (fn: () => Promise<unknown>) => {
    try {
      const r = await fn();
      return (r as Any)?.ok === false ? `${(r as Any).code ?? ""} ${(r as Any).message ?? (r as Any).reason ?? ""}` : "";
    } catch (e) {
      return (e as Error).message || String(e);
    }
  };
  /** บัตร SS รุ่นก่อนรอบแก้ที่ขายขณะสวิตช์ลงบัญชีปิด: บัตร SS + saleVat 7,000 + บิลขาย VAT 7,000 แต่ไม่มี JV ขาย (accountingDocId null) */
  const legacySS = async () => {
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: false });
    const r = await G.sell(gctx, ownerActor, { satang: 107_000, payMethods: [{ type: "CASH", amountSatang: 107_000 }], unitId: unit.id, recipient: { print: true }, idempotencyKey: `tx-${tag}-${++seq}` });
    await drain();
    await prisma.giftCard.update({ where: { id: r.giftCardId }, data: { vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 7_000 } });
    await prisma.posSale.update({ where: { id: r.saleId }, data: { vatSatang: 7_000 } });
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    return r as { giftCardId: string; number: string; pin: string; saleId: string };
  };

  // ═══ G7 ข้อ 1 — SS ต้องมีการลงบัญชีตอนขาย ═══
  if (on("G7")) {
    console.log("\n── G7 (รีวิวข้อ 1) บัตร SS ต้องเปิดลงบัญชีการขายบัตร · บัตรที่ VAT ตอนขายไม่ถูกลง = มูลค่าเงิน ──");
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: false });
    const e1 = await refusal(() => G.setSettings(gctx, ownerActor, { vatTiming: "SPECIFIED_SERVICE" }));
    const st1 = await prisma.giftCardSettings.findFirst({ where: { systemId: MSYS } });
    eq("G7.1", "สวิตช์ลงบัญชีปิด: เลือก SS ⇒ ปฏิเสธ (ข้อความไทยบอกให้เปิดลงบัญชี) · ค่าร้านยัง MONEY_VALUE", [/ลงบัญชี/.test(e1), st1?.vatTiming], [true, "MONEY_VALUE"]);
    await setRaw({ vatTiming: "SPECIFIED_SERVICE", accountingLink: true });
    const e2 = await refusal(() => G.setSettings(gctx, ownerActor, { accountingLink: false }));
    const st2 = await prisma.giftCardSettings.findFirst({ where: { systemId: MSYS } });
    eq("G7.2", "ร้านตั้ง SS อยู่: ปิดสวิตช์ลงบัญชี ⇒ ปฏิเสธ (ต้องเปลี่ยนเป็นมูลค่าเงินก่อน) · สวิตช์ยังเปิด", [/ลงบัญชี/.test(e2), st2?.accountingLink], [true, true]);
    await setRaw({ vatTiming: "SPECIFIED_SERVICE", accountingLink: false }); // ค่าร้านรุ่นก่อนรอบแก้
    const nBefore = await prisma.giftCard.count({ where: { tenantId: tid } });
    const e3 = await refusal(() => G.sell(gctx, ownerActor, { satang: 107_000, payMethods: [{ type: "CASH", amountSatang: 107_000 }], unitId: unit.id, recipient: { print: true }, idempotencyKey: `tx-${tag}-g73` }));
    eq("G7.3", "ค่าร้าน SS + สวิตช์ปิด (ข้อมูลเดิม): ขายบัตร ⇒ ปฏิเสธ · ไม่มีบัตร/บิลใหม่", [/ลงบัญชี/.test(e3), (await prisma.giftCard.count({ where: { tenantId: tid } })) - nBefore], [true, 0]);
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    const L1 = await legacySS();
    const b = await sell("g74", 107_000, [gcPay(L1, 107_000)]);
    const s = await prisma.posSale.findUnique({ where: { id: b.saleId } });
    const u = await prisma.giftCardTxn.findFirst({ where: { giftCardId: L1.giftCardId, type: "USE" } });
    const j = await linesOf({ refType: "PosSale", refId: b.saleId });
    eq("G7.4", "บัตร SS ที่ VAT ตอนขายไม่ถูกลง (ไม่มี JV ขาย) ใช้ที่ POS ⇒ เหมือนมูลค่าเงิน: บิล VAT 7,000 · USE ส่วนภาษี 0 · Cr 2200 7,000 · ใบกำกับอย่างย่อของบิล", [s?.vatSatang, u?.vatSatang, j.by["2200"], (await docsOf(b.saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount])], [7_000, 0, 7_000, [["TAX_INVOICE_ABB", 107_000, 7_000]]]);
    const L2 = await legacySS();
    // ORACLE-EDIT (native M5b รอบแก้ที่หก): เดิมใช้ได้แต่ไม่มีอะไรลงสมุด (ภาษีขายหาย) ⇒ ทางนอก POS ปฏิเสธ บอกให้คิดเงินที่หน้าขาย (G7.4 = ทางนั้นลงภาษีครบ) ◂
    const e75 = await refusal(() => G.use(gctx, { number: L2.number, pin: L2.pin, satang: 50_000, saleId: `ext-${tag}-g75`, idempotencyKey: `tx-${tag}-g75` }));
    eq("G7.5", "บัตรเดียวกันแบบใช้นอก POS ⇒ ปฏิเสธ ไม่ตัดยอด บอกให้คิดเงินที่หน้าขาย", [/หน้าขาย/.test(e75), await prisma.giftCardTxn.count({ where: { giftCardId: L2.giftCardId, type: "USE" } }), (await card(L2.giftCardId))?.balanceSatang], [true, 0, 107_000]);
    const L3 = await legacySS();
    await sell("g76", 107_000, [gcPay(L3, 107_000)]);
    await G.ensureGiftCardSalePosted(tid, L3.giftCardId, { accountingLink: true });
    const c3 = await card(L3.giftCardId);
    const jS = await linesOf({ refType: "PosSale", refId: L3.saleId });
    const jG = await linesOf({ refType: "GiftCard", refId: L3.giftCardId });
    eq("G7.6b", "TAXOPT2: บัตรที่ตาข่ายลงแบบมูลค่าเงินแล้ว ชนิดบนบัตร = MONEY_VALUE (ไม่ใช่บัตรแลกบริการก่อนจด VAT ที่ต้องเลือก) · ไม่มีช่องการเลือก", [c3?.vatTiming, c3?.preRegUseVat ?? null], ["MONEY_VALUE", null]);
    eq("G7.6", "ตาข่ายลงบัญชีมาทีหลังกับบัตรที่ถูกใช้แบบมูลค่าเงินไปแล้ว ⇒ ลงแบบมูลค่าเงิน (JV GiftCard Cr 2110 107,000 · ไม่มี 2200) · บัตร saleVat 0 · บิลขายบัตร VAT 0 (ไม่มีภาษีซ้ำ)", [jS.by["2200"] ?? 0, jG.by["2110"], c3?.saleVatSatang, (await prisma.posSale.findUnique({ where: { id: L3.saleId } }))?.vatSatang], [0, 107_000, 0, 0]);
    // สวิตช์ปิดภายหลัง (หลังเปลี่ยนชนิดเป็นมูลค่าเงิน): บัตร SS ที่ลงภาษีตอนขายแล้วยังไม่มี VAT ตอนใช้ (ภาษีออกตอนขายไปแล้ว)
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    const ok = await sellCard("SPECIFIED_SERVICE");
    await G.setSettings(gctx, ownerActor, { vatTiming: "MONEY_VALUE" });
    await G.setSettings(gctx, ownerActor, { accountingLink: false });
    const b7 = await sell("g77", 107_000, [gcPay(ok, 107_000)]);
    const u7 = await prisma.giftCardTxn.findFirst({ where: { giftCardId: ok.giftCardId, type: "USE" } });
    eq("G7.7", "positive control: บัตร SS ที่ลงภาษีตอนขายแล้ว ใช้หลังร้านปิดสวิตช์ ⇒ ยัง SS (บิล VAT 0 · ส่วนภาษี 7,000)", [(await prisma.posSale.findUnique({ where: { id: b7.saleId } }))?.vatSatang, u7?.vatSatang], [0, 7_000]);
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
  }

  // ═══ G8 ข้อ 2 — บัตร SS ที่ไม่มีภาษีตอนขาย (saleVat 0) = มูลค่าเงิน ทุกทาง ═══
  if (on("G8")) {
    console.log("\n── G8 (รีวิวข้อ 2) สมุดจด VAT ระหว่างขายกับใช้ ──");
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: false } });
    const z1 = await sellCard("SPECIFIED_SERVICE");
    const z2 = await sellCard("SPECIFIED_SERVICE");
    const z3 = await sellCard("SPECIFIED_SERVICE");
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: true } });
    // ORACLE-EDIT (TAXOPT2 · คำแนะนำนักบัญชี): บัตร SS ที่ขายก่อนจด VAT ใช้หลังจดต้องให้เจ้าของเลือกก่อน — G8 = ทาง "คิด VAT ตอนใช้" (CHARGE = พฤติกรรมเดิมของ G8 ทุกตัวเลข) ◂
    for (const z of [z1, z2, z3]) await G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: z.giftCardId, decision: "CHARGE", reason: "QC G8 คิด VAT ตอนใช้" });
    const b1z = await sell("g81", 107_000, [gcPay(z1, 107_000)]);
    eq("G8.1", "จ่ายด้วยบัตร SS (saleVat 0) ครบบิล ⇒ บิล VAT 7,000 · Cr 2200 7,000 · ใบกำกับอย่างย่อของบิล 107,000/7,000", [(await prisma.posSale.findUnique({ where: { id: b1z.saleId } }))?.vatSatang, (await linesOf({ refType: "PosSale", refId: b1z.saleId })).by["2200"], (await docsOf(b1z.saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount])], [7_000, 7_000, [["TAX_INVOICE_ABB", 107_000, 7_000]]]);
    const b2z = await sell("g82", 214_000, [gcPay(z2, 107_000), { type: "CASH", amountSatang: 107_000 }]);
    eq("G8.2", "บิลผสม (บัตร saleVat 0 + เงินสด) ⇒ บิล VAT 14,000 · ใบกำกับอย่างย่อ 214,000/14,000", [(await prisma.posSale.findUnique({ where: { id: b2z.saleId } }))?.vatSatang, (await docsOf(b2z.saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount])], [14_000, [["TAX_INVOICE_ABB", 214_000, 14_000]]]);
    const mem: Any = await import("@/lib/modules/member" as string);
    eq("G8.3", "ตัวตัดสินเดียว: บัตร saleVat 0 ไม่ใช่ SS (isSpecifiedService false · serviceTenderOfSale 0/0)", [await mem.giftCardIsSpecifiedService(tid, z2.giftCardId), await mem.giftCardServiceTenderOfSale(tid, b2z.saleId)], [false, { grossSatang: 0, vatSatang: 0, noVatSatang: 0 }]); // ORACLE-EDIT (TAXOPT2): + noVatSatang ◂
    const l1 = (await prisma.posSaleLine.findFirst({ where: { saleId: b1z.saleId } }))!.id;
    await refundMod.refundSale(rctx, ownerActor, { saleId: b1z.saleId, lines: [{ lineId: l1, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "คืนเข้าบัตร", idempotencyKey: `tx-${tag}-g84` });
    await drain();
    const rz = await prisma.posSale.findFirst({ where: { refSaleId: b1z.saleId, docType: "REFUND" } });
    const rzt = await prisma.giftCardTxn.findFirst({ where: { giftCardId: z1.giftCardId, type: "REFUND" } });
    eq("G8.4", "คืนบิลนั้นเข้าบัตร ⇒ VAT ใบคืน 7,000 · Dr 2200 7,000 · ใบลดหนี้ 107,000/7,000 · REFUND ส่วนภาษี 0", [rz?.vatSatang, (await linesOf({ refType: "PosSale", refId: rz.id })).by["2200"], (await docsOf(rz.id)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]), rzt?.vatSatang], [7_000, -7_000, [["CREDIT_NOTE", 107_000, 7_000]], 0]);
    const b5z = await sell("g85", 107_000, [gcPay(z1, 107_000)]);
    const v2200 = [z1.saleId, b1z.saleId, rz.id, b5z.saleId];
    let net = 0;
    for (const id of v2200) net += (await linesOf({ refType: "PosSale", refId: id })).by["2200"] ?? 0;
    eq("G8.5", "ใช้ซ้ำหลังคืน ⇒ บิล VAT 7,000 · Σ ภาษีขาย (ขาย+ใช้+คืน+ใช้ซ้ำ) = 7,000 (ไม่ซ้ำ ไม่ขาด)", [(await prisma.posSale.findUnique({ where: { id: b5z.saleId } }))?.vatSatang, net], [7_000, 7_000]);
    const uz = await G.use(gctx, { number: z3.number, pin: z3.pin, satang: 50_000, saleId: `ext-${tag}-g86`, idempotencyKey: `tx-${tag}-g86` });
    const jz = await linesOf({ refType: "GiftCardTxn", refId: uz.txnId });
    eq("G8.6", "ใช้นอก POS (REST) บัตร saleVat 0 ⇒ VAT ตอนใช้แบบมูลค่าเงิน: Cr 4030 46,729 + Cr 2200 3,271", [jz.by["4030"], jz.by["2200"] ?? 0], [46_729, 3_271]);
  }

  // ═══ G9 ข้อ 3 — คืนบิลที่จ่ายด้วยมัดจำ + บัตร SS ═══
  if (on("G9")) {
    console.log("\n── G9 (รีวิวข้อ 3) คืนบิลมัดจำ + บัตร SS ──");
    const depMod: Any = await import("@/lib/modules/pos/deposit" as string);
    const paySet: Any = await import("@/lib/modules/pos/payment-settings" as string);
    await paySet.updatePosPaymentSettings({ tenantId: tid, systemId: POS }, ownerActor, { deposit: { enabled: true } });
    const takeDep = async (k: string) => {
      const r = await depMod.registerTakeDeposit({ tenantId: tid, systemId: POS, unitId: unit.id, deviceId: DEV }, ownerActor, { amountSatang: 107_000, payMethods: [{ type: "CASH", amountSatang: 107_000 }], customerName: `มัดจำ ${k}`, idempotencyKey: `tx-${tag}-dep-${k}` });
      await drain();
      if (r?.ok === false) throw new Error(`take deposit ${JSON.stringify(r)}`);
      const d = r.deposit ?? r;
      return { id: d.id ?? d.depositId, receiptSaleId: d.receiptSaleId ?? d.saleId };
    };
    const billDS = async (k: string, lines: number[]) => {
      const dep = await takeDep(k);
      const c = await sellCard("SPECIFIED_SERVICE");
      const r = await prisma.$transaction((tx: Any) =>
        posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-${k}`, lines: lines.map((p, i) => ({ name: `${k}-${i}`, qty: 1, unitPriceSatang: p })), payMethods: [{ type: "DEPOSIT", amountSatang: 107_000, refSaleId: dep.receiptSaleId }, gcPay(c, 107_000)] }, tx),
      );
      await drain();
      const ls = await prisma.posSaleLine.findMany({ where: { saleId: r.saleId }, orderBy: { id: "asc" } });
      return { saleId: r.saleId as string, ls, c };
    };
    const refundOf = async (saleId: string, k: string, lineIds: string[], pays: Any[]) => {
      const r = await refundMod.refundSale(rctx, ownerActor, { saleId, lines: lineIds.map((lineId) => ({ lineId, qty: 1, restock: false })), payMethods: pays, reasonCode: "OTHER", reason: `QC ${k}`, idempotencyKey: `tx-${tag}-${k}` });
      await drain();
      if (r?.ok === false) return { refused: `${r.code} ${r.message ?? ""}` };
      const row = await prisma.posSale.findFirst({ where: { refSaleId: saleId, docType: "REFUND" }, orderBy: { createdAt: "desc" } });
      const j = await linesOf({ refType: "PosSale", refId: row.id });
      return { vat: row.vatSatang, v2200: j.by["2200"] ?? 0, rev: rev(j.by), c2110: j.by["2110"] ?? 0, docs: (await docsOf(row.id)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]) };
    };
    const A = await billDS("g9a", [107_000, 107_000]);
    eq("G9.0", "บิล 214,000 = มัดจำ 107,000 + บัตร SS 107,000 ⇒ บิล VAT 0 (14,000 − 7,000 − 7,000)", (await prisma.posSale.findUnique({ where: { id: A.saleId } }))?.vatSatang, 0);
    eq("G9.1", "คืนเฉพาะส่วนบัตรเข้าบัตร ⇒ VAT ใบคืน 0 · ไม่มี Dr 2200 · Dr รายได้ 100,000 / Cr 2110 100,000 · ไม่มีใบลดหนี้", await refundOf(A.saleId, "g91", [A.ls[0].id], [{ type: "GIFT_CARD", amountSatang: 107_000 }]), { vat: 0, v2200: 0, rev: -100_000, c2110: 100_000, docs: [] });
    eq("G9.2", "แล้วคืนส่วนมัดจำเป็นเงินสด ⇒ VAT 7,000 (ที่เหลือ) · ใบลดหนี้ 107,000/7,000", await refundOf(A.saleId, "g92", [A.ls[1].id], [{ type: "CASH", amountSatang: 107_000 }]).then((r: Any) => [r.vat, r.v2200, r.docs]), [7_000, -7_000, [["CREDIT_NOTE", 107_000, 7_000]]]);
    const B = await billDS("g9b", [107_000, 107_000]);
    eq("G9.3", "กลับลำดับ: คืนส่วนมัดจำก่อน (เงินสด) ⇒ VAT 7,000", await refundOf(B.saleId, "g93", [B.ls[0].id], [{ type: "CASH", amountSatang: 107_000 }]).then((r: Any) => [r.vat, r.v2200]), [7_000, -7_000]);
    eq("G9.4", "แล้วส่วนบัตรเข้าบัตร ⇒ VAT 0 · Cr 2110 100,000", await refundOf(B.saleId, "g94", [B.ls[1].id], [{ type: "GIFT_CARD", amountSatang: 107_000 }]).then((r: Any) => [r.vat, r.v2200, r.c2110]), [0, 0, 100_000]);
    const C = await billDS("g9c", [107_000, 107_000]);
    eq("G9.5", "คืนทั้งบิลครั้งเดียว (บัตร 107,000 + เงินสด 107,000) ⇒ VAT 7,000 · Dr 2200 7,000 · Cr 2110 100,000", await refundOf(C.saleId, "g95", [C.ls[0].id, C.ls[1].id], [{ type: "GIFT_CARD", amountSatang: 107_000 }, { type: "CASH", amountSatang: 107_000 }]).then((r: Any) => [r.vat, r.v2200, r.c2110]), [7_000, -7_000, 100_000]);
    const D = await billDS("g9d", [53_500, 53_500, 53_500, 53_500]);
    const d1 = await refundOf(D.saleId, "g96a", [D.ls[0].id], [{ type: "GIFT_CARD", amountSatang: 53_500 }]);
    const d2 = await refundOf(D.saleId, "g96b", [D.ls[1].id], [{ type: "CASH", amountSatang: 53_500 }]);
    const d3 = await refundOf(D.saleId, "g96c", [D.ls[2].id, D.ls[3].id], [{ type: "GIFT_CARD", amountSatang: 53_500 }, { type: "CASH", amountSatang: 53_500 }]);
    eq("G9.6", "คืนบางส่วน 53,500: บัตร ⇒ 0 · เงินสด ⇒ 3,500 · ที่เหลือ (บัตร+เงินสด) ⇒ 3,500 (Σ 7,000)", [(d1 as Any).vat, (d2 as Any).vat, (d3 as Any).vat], [0, 3_500, 3_500]);
  }

  // ═══ G10 ข้อ 7 — คืนเข้าบัตร = ส่วนภาษีของการใช้นั้น ═══
  if (on("G10")) {
    console.log("\n── G10 (รีวิวข้อ 7) คืนเข้าบัตร SS คืนส่วนภาษีของการใช้ที่ถูกคืน ──");
    const c = await sellCard("SPECIFIED_SERVICE");
    const a = await sell("g10a", 30_000, [gcPay(c, 30_000)]);
    const bq = await prisma.$transaction((tx: Any) =>
      posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g10b`, lines: [{ name: "b1", qty: 1, unitPriceSatang: 15_000 }, { name: "b2", qty: 1, unitPriceSatang: 15_000 }], payMethods: [gcPay(c, 30_000)] }, tx),
    );
    await drain();
    const uses = await prisma.giftCardTxn.findMany({ where: { giftCardId: c.giftCardId, type: "USE" }, orderBy: { createdAt: "asc" } });
    eq("G10.0", "ใช้ 30,000 + 30,000 ⇒ ส่วนภาษี 1,963 · 1,962", uses.map((u: Any) => u.vatSatang), [1_963, 1_962]);
    // TAXOPT2 REVIEW-FIX ▸ บิลที่บัตร SS จ่ายครบ: VAT บิล = 0 พอดี (เดิมบิลที่สอง 1,963 − 1,962 = 1 สตางค์ค้างใน 2200 ไม่มีใบกำกับ) — เศษปัดอยู่ในรายได้: Dr 2110 28,038 / Cr รายได้ 28,038 ◂
    const jb = await linesOf({ refType: "PosSale", refId: bq.saleId });
    const ja = await linesOf({ refType: "PosSale", refId: a.saleId });
    eq("G10.0b", "บิลที่บัตร SS จ่ายครบ ⇒ VAT บิล 0 ทั้งสองใบ · ไม่มี 2200 · Dr 2110 = Cr รายได้ (28,037 · 28,038) · ไม่มีเอกสาร", [(await prisma.posSale.findUnique({ where: { id: a.saleId } }))?.vatSatang, (await prisma.posSale.findUnique({ where: { id: bq.saleId } }))?.vatSatang, ja.by["2200"] ?? 0, jb.by["2200"] ?? 0, [ja.by["2110"], rev(ja.by)], [jb.by["2110"], rev(jb.by)], (await docsOf(bq.saleId)).length], [0, 0, 0, 0, [-28_037, 28_037], [-28_038, 28_038], 0]);
    const la = (await prisma.posSaleLine.findFirst({ where: { saleId: a.saleId } }))!.id;
    await refundMod.refundSale(rctx, ownerActor, { saleId: a.saleId, lines: [{ lineId: la, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 30_000 }], reasonCode: "OTHER", reason: "คืน a", idempotencyKey: `tx-${tag}-g10ra` });
    await drain();
    const r1 = await prisma.giftCardTxn.findFirst({ where: { giftCardId: c.giftCardId, type: "REFUND" }, orderBy: { createdAt: "desc" } });
    eq("G10.1", "คืนบิลแรก (ใช้ที่ปล่อย 1,963) เข้าบัตร ⇒ คืนส่วนภาษี 1,963", r1?.vatSatang, 1_963);
    const lb = await prisma.posSaleLine.findMany({ where: { saleId: bq.saleId }, orderBy: { id: "asc" } });
    const got: number[] = [];
    for (const [i, l] of lb.entries()) {
      await refundMod.refundSale(rctx, ownerActor, { saleId: bq.saleId, lines: [{ lineId: l.id, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 15_000 }], reasonCode: "OTHER", reason: `คืน b${i}`, idempotencyKey: `tx-${tag}-g10rb${i}` });
      await drain();
      got.push((await prisma.giftCardTxn.findFirst({ where: { giftCardId: c.giftCardId, type: "REFUND" }, orderBy: { createdAt: "desc" } }))?.vatSatang);
    }
    eq("G10.2", "คืนบิลที่สองครึ่งละ 15,000 ⇒ 981 · 981 (Σ 1,962 = ที่การใช้นั้นปล่อย) · บัตรกลับ 107,000 · ภาษีที่ปล่อยสุทธิ 0", [got, (await card(c.giftCardId))?.balanceSatang], [[981, 981], 107_000]);
  }

  // ═══ G11 ข้อ 14 — ใช้บัตร SS ข้ามสมุด ═══
  if (on("G11")) {
    console.log("\n── G11 (มติข้อ 14) บัตร SS ขายผ่านสมุดหนึ่ง ใช้ที่ POS ของอีกสมุด ⇒ ปฏิเสธ ──");
    const acc2 = await sysSvc.createSystem(tid, "ACCOUNT", "บัญชีที่สอง TAXOPT");
    const pos2 = await sysSvc.createSystem(tid, "POS", "POS สมุดที่สอง");
    const pos3 = await sysSvc.createSystem(tid, "POS", "POS สมุดเดิม");
    const unit2 = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "สาขาสมุดสอง", slug: `taxopt2-${tag}`, status: "ACTIVE" } });
    const unit3 = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "สาขาสมุดเดิม", slug: `taxopt3-${tag}`, status: "ACTIVE" } });
    for (const [s2, u2] of [[acc2, unit2], [pos2, unit2], [memSys, unit2], [accSys, unit3], [pos3, unit3], [memSys, unit3]] as Any[]) await sysSvc.linkUnit(tid, s2.id, u2.id);
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: acc2.id, linkedKind: "POS", linkedId: pos2.id } });
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "POS", linkedId: pos3.id } });
    await acc.saveSettings(tid, acc2.id, { orgPrefix: "บริษัท", orgName: "สมุดสอง จำกัด", taxId: "0105566088888", branchCode: "00000", branchName: "สำนักงานใหญ่", address: "8 ถ.ทดสอบ", vatRegistered: true, taxPointBasis: "ON_ISSUE" });
    await gl.ensureAccounting({ tenantId: tid, systemId: acc2.id });
    const c = await sellCard("SPECIFIED_SERVICE");
    const nB = await prisma.posSale.count({ where: { tenantId: tid } });
    const e1 = await refusal(() => prisma.$transaction((tx: Any) => posSvc.createSale({ tenantId: tid, unitId: unit2.id, systemId: pos2.id, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g111`, lines: [{ name: "x", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(c, 107_000)] }, tx)));
    eq("G11.1", "POS ของสมุดอื่น: จ่ายด้วยบัตร SS ⇒ ปฏิเสธ (ข้อความไทย) · ไม่มีบิล · ยอดบัตรเท่าเดิม", [/สมุด/.test(e1), (await prisma.posSale.count({ where: { tenantId: tid } })) - nB, (await card(c.giftCardId))?.balanceSatang], [true, 0, 107_000]);
    const e2 = await refusal(() => G.use({ ...gctx, posSystemId: pos2.id }, { number: c.number, pin: c.pin, satang: 10_000, saleId: `ext-${tag}-g112`, idempotencyKey: `tx-${tag}-g112` }));
    eq("G11.2", "ใช้นอก POS ผ่าน POS ของสมุดอื่น ⇒ ปฏิเสธ · ยอดเท่าเดิม", [/สมุด/.test(e2), (await card(c.giftCardId))?.balanceSatang], [true, 107_000]);
    const ok = await refusal(() => prisma.$transaction((tx: Any) => posSvc.createSale({ tenantId: tid, unitId: unit3.id, systemId: pos3.id, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g113`, lines: [{ name: "y", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(c, 107_000)] }, tx)));
    eq("G11.3", "positive control: POS อีกเครื่องของสมุดเดียวกัน ⇒ ใช้ได้ (บัตรเหลือ 0)", [ok, (await card(c.giftCardId))?.balanceSatang], ["", 0]);
    const mv2 = await sellCard("MONEY_VALUE");
    const ok2 = await refusal(() => prisma.$transaction((tx: Any) => posSvc.createSale({ tenantId: tid, unitId: unit2.id, systemId: pos2.id, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g114`, lines: [{ name: "z", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(mv2, 107_000)] }, tx)));
    eq("G11.4", "positive control: บัตรมูลค่าเงินใช้ข้ามสมุดได้เหมือนเดิม", ok2, "");
  }

  // ═══ G12 ข้อ 6 — AuditLog การเปลี่ยนชนิดบัตร ═══
  if (on("G12")) {
    console.log("\n── G12 (รีวิวข้อ 6) AuditLog เปลี่ยนชนิดบัตร ──");
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    const t0 = new Date();
    await G.setSettings(gctx, ownerActor, { vatTiming: "SPECIFIED_SERVICE" });
    await G.setSettings(gctx, ownerActor, { expiryMonths: 36 }); // ไม่เปลี่ยนชนิด = ไม่มีแถว
    const key = await prisma.apiKey.create({ data: { tenantId: tid, name: "qc taxopt key", keyHash: `qc-taxopt-${tag}`, prefix: "qc-taxopt", createdById: owner.id } });
    await G.setSettings(gctx, { userId: "", role: "OWNER", unitAccess: ["*"], permissions: {}, apiRole: "admin", keyId: key.id }, { vatTiming: "MONEY_VALUE" });
    const rows = await prisma.auditLog.findMany({ where: { tenantId: tid, action: "member.giftcard.settings.vatTiming", createdAt: { gte: t0 } }, orderBy: { createdAt: "asc" } });
    eq("G12.1", "เปลี่ยนชนิดบัตร 2 ครั้ง ⇒ AuditLog 2 แถว (before/after · ผู้กด) · คีย์ API ⇒ API_KEY + คนออกคีย์", rows.map((r: Any) => [r.actorType, r.actorId, r.before?.vatTiming, r.after?.vatTiming, r.after?.byUserId ?? null]), [["USER", owner.id, "MONEY_VALUE", "SPECIFIED_SERVICE", null], ["API_KEY", key.id, "SPECIFIED_SERVICE", "MONEY_VALUE", owner.id]]);
  }

  // ═══ G13 TAXOPT2 — บัตรแลกบริการที่ขายก่อนจด VAT ใช้หลังจด: ต้องให้เจ้าของเลือก (CHARGE / NO_VAT) ═══
  if (on("G13")) {
    console.log("\n── G13 (TAXOPT2) บัตรแลกบริการขายก่อนจด VAT · ใช้หลังจด ──");
    const mem: Any = await import("@/lib/modules/member" as string);
    const legacyAct = readFileSync("src/lib/actions/pos.ts", "utf8");
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: false } });
    const P: Record<string, { giftCardId: string; number: string; pin: string; saleId: string }> = {};
    for (const k of ["u", "n1", "n2", "n3", "n4", "n5", "c1", "c2", "c3", "b1", "b2", "x"]) P[k] = await sellCard("SPECIFIED_SERVICE");
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    // control: ยังไม่จด VAT ⇒ ไม่ต้องเลือก ใช้ได้ (ทางเดิม)
    const u0 = await sell("g130", 10_000, [gcPay(P.u!, 10_000)]).then(() => "").catch((e: Error) => e.message);
    eq("G13.0", "control: บัตรขายก่อนจด VAT ใช้ขณะสมุดยังไม่จด ⇒ ใช้ได้ไม่ต้องเลือก · บิล VAT 0", [u0, (await card(P.u!.giftCardId))?.balanceSatang], ["", 97_000]);
    await prisma.accountSettings.updateMany({ where: { systemId: SYS }, data: { vatRegistered: true } });
    const nBills = await prisma.posSale.count({ where: { tenantId: tid } });
    // ── ทุกทางใช้ปฏิเสธเมื่อยังไม่เลือก ──
    const e1 = await refusal(() => prisma.$transaction((tx: Any) => posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g131`, lines: [{ name: "x", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(P.n1!, 107_000)] }, tx)));
    let code = "";
    try {
      await prisma.$transaction((tx: Any) => posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g131b`, lines: [{ name: "x", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(P.n1!, 107_000)] }, tx));
    } catch (e) {
      code = (e as Any).code ?? "";
    }
    eq("G13.1", "POS (หน้าขายใหม่/รุ่นเดิม · createSale): ยังไม่เลือก ⇒ GIFT_CARD_DECISION_REQUIRED + ข้อความไทยบอกให้เจ้าของเลือกที่หน้า Gift Card · ไม่มีบิล · ยอดบัตรเท่าเดิม", [code, /เจ้าของร้าน/.test(e1) && /Gift Card/.test(e1), (await prisma.posSale.count({ where: { tenantId: tid } })) - nBills, (await card(P.n1!.giftCardId))?.balanceSatang], ["GIFT_CARD_DECISION_REQUIRED", true, 0, 107_000]);
    const regShared = readFileSync("src/lib/modules/pos/register-shared.ts", "utf8");
    const regTs = readFileSync("src/lib/modules/pos/register.ts", "utf8");
    const th = JSON.parse(readFileSync("src/messages/th/pos.json", "utf8"));
    const httpE = readFileSync("src/lib/modules/pos/api/http-errors.ts", "utf8");
    chk("G13.2", "หน้าขายใหม่แสดงข้อความ errors.giftCardDecisionRequired (ไทย) · หน้าขายรุ่นเดิมแสดงข้อความของบริการ (e.message) · POS REST 409", /GIFT_CARD_DECISION_REQUIRED: "errors\.giftCardDecisionRequired"/.test(regShared) && /GIFT_CARD_DECISION_REQUIRED: "บัตรแลกบริการ/.test(regTs) && /เจ้าของร้าน/.test(JSON.stringify(th).match(/"giftCardDecisionRequired":"[^"]*"/)?.[0] ?? "") && /message: e instanceof Error \? e\.message/.test(legacyAct) && /GIFT_CARD_DECISION_REQUIRED: \{ status: 409/.test(httpE), "wired", null);
    const e3 = await refusal(() => G.use(gctx, { number: P.n1!.number, pin: P.n1!.pin, satang: 10_000, saleId: `ext-${tag}-g133`, idempotencyKey: `tx-${tag}-g133` }));
    const e4 = await refusal(() => prisma.$transaction((tx: Any) => G.use({ ...gctx, posSystemId: null }, { number: P.n1!.number, pin: P.n1!.pin, satang: 10_000, saleId: `ext-${tag}-g134`, idempotencyKey: `tx-${tag}-g134` }, tx)));
    eq("G13.3", "REST giftcards.use + wallet.apply (giftcard.use ใน tx ของผู้เรียก · จุดขายจากบิลขายบัตร): ปฏิเสธ (ข้อความไทย) · ไม่มี USE · ยอดเท่าเดิม", [/เจ้าของร้าน/.test(e3), /เจ้าของร้าน/.test(e4), await prisma.giftCardTxn.count({ where: { giftCardId: P.n1!.giftCardId, type: "USE" } }), (await card(P.n1!.giftCardId))?.balanceSatang], [true, true, 0, 107_000]);
    // ── การเลือก: สิทธิ์ · เหตุผล · คนจริง · AuditLog ──
    const t0 = new Date();
    const eShort = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: P.n1!.giftCardId, decision: "NO_VAT", reason: " abc " }));
    const eStaff = await refusal(() => G.decidePreRegUseVat(gctx, { userId: owner.id, role: "STAFF", unitAccess: ["*"], permissions: {} }, { giftCardId: P.n1!.giftCardId, decision: "NO_VAT", reason: "พนักงานเลือกเอง" }));
    const key = await prisma.apiKey.create({ data: { tenantId: tid, name: "qc taxopt2 key", keyHash: `qc-taxopt2-${tag}`, prefix: "qc-tx2", createdById: owner.id } });
    // TAXOPT2 งาน 4 ▸ คีย์ API (REST/ผู้ช่วยผ่านคีย์) ได้ — ผู้รับผิดชอบ = ผู้ออกคีย์ (AuditLog API_KEY + byUserId) · คีย์ที่ไม่รู้ผู้ออก = ปฏิเสธ ◂
    const keyActor = { userId: "", role: "MANAGER", unitAccess: ["*"], permissions: { "member.giftcard.manage": true }, apiRole: "ADMIN", keyId: key.id };
    await G.decidePreRegUseVat(gctx, keyActor, { number: P.b2!.number, decision: "CHARGE", reason: "คีย์ของเจ้าของเลือก" });
    const auKey = await prisma.auditLog.findFirst({ where: { tenantId: tid, action: "member.giftcard.preRegUseVat", targetId: P.b2!.giftCardId } });
    const eKey = await refusal(() => G.decidePreRegUseVat(gctx, { ...keyActor, keyId: "no-such-key" }, { giftCardId: P.n1!.giftCardId, decision: "NO_VAT", reason: "คีย์ไม่รู้ผู้ออก" }));
    const eMv = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: mv.giftCardId, decision: "NO_VAT", reason: "บัตรมูลค่าเงิน" }));
    eq("G13.4", "เหตุผล < 5 ⇒ ปฏิเสธ · ไม่มีสิทธิ์ดูแลบัตร ⇒ ปฏิเสธ · คีย์ API (อ้างหมายเลขบัตร) ⇒ ผู้รับผิดชอบ = ผู้ออกคีย์ (AuditLog API_KEY + byUserId) · คีย์ที่ไม่รู้ผู้ออก ⇒ ปฏิเสธ · บัตรที่ไม่ใช่บัตรก่อนจด VAT ⇒ ปฏิเสธ · n1 ยังไม่เลือก", [/5 ตัวอักษร/.test(eShort), /สิทธิ์/.test(eStaff), [(await card(P.b2!.giftCardId))?.preRegUseVat, (await card(P.b2!.giftCardId))?.preRegDecidedById, auKey?.actorType, auKey?.actorId, (auKey?.after as Any)?.byUserId], /ผู้รับผิดชอบ/.test(eKey), /ไม่ต้องเลือก/.test(eMv), (await card(P.n1!.giftCardId))?.preRegUseVat ?? null], [true, true, ["CHARGE", owner.id, "API_KEY", key.id, owner.id], true, true, null]);
    for (const k of ["n1", "n2", "n3", "n4", "n5"]) await G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: P[k]!.giftCardId, decision: "NO_VAT", reason: "นักบัญชีแนะนำไม่คิด VAT" });
    for (const k of ["c1", "c2", "c3"]) await G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: P[k]!.giftCardId, decision: "CHARGE", reason: "คิด VAT ตอนใช้ไว้ก่อน" });
    let au = await prisma.auditLog.findMany({ where: { tenantId: tid, action: "member.giftcard.preRegUseVat", createdAt: { gte: t0 } }, orderBy: { createdAt: "asc" } });
    const c1 = await card(P.n1!.giftCardId);
    eq("G13.5", "เลือกแล้ว: บัตรเก็บ NO_VAT + ผู้เลือก + เวลา + เหตุผล · AuditLog 8 แถว USER = ผู้กดจริง (before null → after)", [c1?.preRegUseVat, c1?.preRegDecidedById, !!c1?.preRegDecidedAt, c1?.preRegDecisionReason, (au = au.filter((a: Any) => a.targetId !== P.b2!.giftCardId)).length, au.every((a: Any) => a.actorType === "USER" && a.actorId === owner.id), au[0]?.before?.preRegUseVat ?? null, au[0]?.after?.preRegUseVat], ["NO_VAT", owner.id, true, "นักบัญชีแนะนำไม่คิด VAT", 8, true, null, "NO_VAT"]);
    // ── NO_VAT ที่ POS ──
    const bn1 = await sell("g13n1", 107_000, [gcPay(P.n1!, 107_000)]);
    const s1 = await prisma.posSale.findUnique({ where: { id: bn1.saleId } });
    const j1 = await linesOf({ refType: "PosSale", refId: bn1.saleId });
    const un1 = await prisma.giftCardTxn.findFirst({ where: { giftCardId: P.n1!.giftCardId, type: "USE" } });
    eq("G13.6", "NO_VAT จ่ายครบบิล 1,070: บิล VAT 0 (7,000 − 7,000) · USE ส่วนที่หัก 7,000 · JV Dr 2110 107,000 / Cr รายได้ 107,000 · ไม่มี 2200 · ไม่มีใบกำกับ", [s1?.vatSatang, un1?.vatSatang, j1.by["2110"], rev(j1.by), j1.by["2200"] ?? 0, (await docsOf(bn1.saleId)).length], [0, 7_000, -107_000, 107_000, 0, 0]);
    const bn2 = (await prisma.$transaction((tx: Any) =>
      posSvc.createSale({ tenantId: tid, unitId: unit.id, systemId: POS, shiftId, memberSystemId: MSYS, idempotencyKey: `tx-${tag}-g13n2`, lines: [{ name: "ก", qty: 1, unitPriceSatang: 107_000 }, { name: "ข", qty: 1, unitPriceSatang: 107_000 }], payMethods: [gcPay(P.n2!, 107_000), { type: "CASH", amountSatang: 107_000 }] }, tx),
    )) as { saleId: string };
    await drain();
    const s2 = await prisma.posSale.findUnique({ where: { id: bn2.saleId } });
    const j2 = await linesOf({ refType: "PosSale", refId: bn2.saleId });
    eq("G13.7", "NO_VAT บิลผสม 2,140 (บัตร 1,070 + เงินสด 1,070): บิล VAT 7,000 = ใบกำกับอย่างย่อ 107,000/7,000 (ส่วนบัตรหักออกแบบ SS) · JV Dr 1000 107,000 + Dr 2110 107,000 / Cr รายได้ 207,000 / Cr 2200 7,000", [s2?.vatSatang, (await docsOf(bn2.saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]), j2.by["1000"], j2.by["2110"], rev(j2.by), j2.by["2200"]], [7_000, [["TAX_INVOICE_ABB", 107_000, 7_000]], -107_000, -107_000, 207_000, 7_000]);
    eq("G13.8", "ตัวอ่านเดียว: serviceTenderOfSale ของบิลผสม NO_VAT = 107,000 / 7,000 / noVat 7,000", await mem.giftCardServiceTenderOfSale(tid, bn2.saleId), { grossSatang: 107_000, vatSatang: 7_000, noVatSatang: 7_000 });
    // REST NO_VAT / CHARGE
    const ur = await G.use(gctx, { number: P.n3!.number, pin: P.n3!.pin, satang: 50_000, saleId: `ext-${tag}-g139`, idempotencyKey: `tx-${tag}-g139` });
    const jr = await linesOf({ refType: "GiftCardTxn", refId: ur.txnId });
    const uc = await G.use(gctx, { number: P.c3!.number, pin: P.c3!.pin, satang: 50_000, saleId: `ext-${tag}-g139c`, idempotencyKey: `tx-${tag}-g139c` });
    const jc = await linesOf({ refType: "GiftCardTxn", refId: uc.txnId });
    eq("G13.9", "REST: NO_VAT 50,000 ⇒ Dr 2110 / Cr 4030 50,000 ไม่มี 2200 · CHARGE 50,000 ⇒ Cr 4030 46,729 + Cr 2200 3,271 (แบบมูลค่าเงิน)", [jr.by["2110"], jr.by["4030"], jr.by["2200"] ?? 0, jc.by["4030"], jc.by["2200"]], [-50_000, 50_000, 0, 46_729, 3_271]);
    // CHARGE ที่ POS = มูลค่าเงิน
    const bc1 = await sell("g13c1", 107_000, [gcPay(P.c1!, 107_000)]);
    const jc1 = await linesOf({ refType: "PosSale", refId: bc1.saleId });
    eq("G13.10", "CHARGE จ่ายครบบิล ⇒ บิล VAT 7,000 · Dr 2110 107,000 / Cr รายได้ 100,000 / Cr 2200 7,000 · ใบกำกับอย่างย่อ 107,000/7,000 · USE ส่วนภาษี 0", [(await prisma.posSale.findUnique({ where: { id: bc1.saleId } }))?.vatSatang, jc1.by["2110"], rev(jc1.by), jc1.by["2200"], (await docsOf(bc1.saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]), (await prisma.giftCardTxn.findFirst({ where: { giftCardId: P.c1!.giftCardId, type: "USE" } }))?.vatSatang], [7_000, -107_000, 100_000, 7_000, [["TAX_INVOICE_ABB", 107_000, 7_000]], 0]);
    // ── เปลี่ยนการเลือก: ได้ก่อนใช้ · ไม่ได้หลังใช้ ──
    await G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: P.c2!.giftCardId, decision: "NO_VAT", reason: "เปลี่ยนก่อนใช้" });
    const eLock = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: P.n1!.giftCardId, decision: "CHARGE", reason: "เปลี่ยนหลังใช้" }));
    eq("G13.11", "เปลี่ยนได้ก่อนมีการใช้หลังเลือก (c2 CHARGE → NO_VAT) · มีการใช้แล้ว ⇒ ปฏิเสธ (n1 ยัง NO_VAT)", [(await card(P.c2!.giftCardId))?.preRegUseVat, /เปลี่ยนการเลือกไม่ได้/.test(eLock), (await card(P.n1!.giftCardId))?.preRegUseVat], ["NO_VAT", true, "NO_VAT"]);
    // ── คืนเข้าบัตร / ใช้ซ้ำ / คืนเงินสด / void ──
    const l1 = (await prisma.posSaleLine.findFirst({ where: { saleId: bn1.saleId } }))!.id;
    await refundMod.refundSale(rctx, ownerActor, { saleId: bn1.saleId, lines: [{ lineId: l1, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "คืนเข้าบัตร NO_VAT", idempotencyKey: `tx-${tag}-g1312` });
    await drain();
    const r1 = await prisma.posSale.findFirst({ where: { refSaleId: bn1.saleId, docType: "REFUND" } });
    const jr1 = await linesOf({ refType: "PosSale", refId: r1.id });
    const rt1 = await prisma.giftCardTxn.findFirst({ where: { giftCardId: P.n1!.giftCardId, type: "REFUND" } });
    eq("G13.12", "คืนบิล NO_VAT ทั้งใบเข้าบัตร: VAT ใบคืน 0 · Dr รายได้ 107,000 / Cr 2110 107,000 · ไม่มี 2200 · ไม่มีใบลดหนี้ · REFUND ส่วนภาษี 0 · บัตร 107,000", [r1?.vatSatang, rev(jr1.by), jr1.by["2110"], jr1.by["2200"] ?? 0, (await docsOf(r1.id)).length, rt1?.vatSatang, (await card(P.n1!.giftCardId))?.balanceSatang], [0, -107_000, 107_000, 0, 0, 0, 107_000]);
    const bn1b = await sell("g13n1b", 107_000, [gcPay(P.n1!, 107_000)]);
    let net = 0;
    for (const id of [P.n1!.saleId, bn1.saleId, r1.id, bn1b.saleId]) net += (await linesOf({ refType: "PosSale", refId: id })).by["2200"] ?? 0;
    let net2110 = (await linesOf({ refType: "PosSale", refId: P.n1!.saleId })).by["2110"] ?? 0;
    for (const id of [bn1.saleId, r1.id, bn1b.saleId]) net2110 += (await linesOf({ refType: "PosSale", refId: id })).by["2110"] ?? 0;
    eq("G13.13", "ใช้ซ้ำหลังคืน: บิล VAT 0 · Σ ภาษีขาย (ขาย+ใช้+คืน+ใช้ซ้ำ) = 0 (ไม่ซ้ำ ไม่ขาด) · 2110 ของบัตรสุทธิ 0", [(await prisma.posSale.findUnique({ where: { id: bn1b.saleId } }))?.vatSatang, net, net2110], [0, 0, 0]);
    const lm = await prisma.posSaleLine.findMany({ where: { saleId: bn2.saleId }, orderBy: { id: "asc" } });
    const xCash = await refundMod.refundSale(rctx, ownerActor, { saleId: bn2.saleId, lines: [{ lineId: lm[0].id, qty: 1, restock: false }, { lineId: lm[1].id, qty: 1, restock: false }], payMethods: [{ type: "CASH", amountSatang: 214_000 }], reasonCode: "OTHER", reason: "ขอเงินสดทั้งบิล", idempotencyKey: `tx-${tag}-g1314x` }).catch((e: Error) => ({ refused: e.message }));
    eq("G13.14", "บิลผสม NO_VAT: คืนส่วนของบัตรเป็นเงินสด ⇒ ปฏิเสธ (ไม่มีใบคืน)", [/REFUND_METHOD_INVALID|คืนเข้าบัตร/.test(JSON.stringify(xCash)), await prisma.posSale.count({ where: { refSaleId: bn2.saleId, docType: "REFUND" } })], [true, 0]);
    await refundMod.refundSale(rctx, ownerActor, { saleId: bn2.saleId, lines: [{ lineId: lm[0].id, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "ส่วนบัตร", idempotencyKey: `tx-${tag}-g1315a` });
    await drain();
    const ra = await prisma.posSale.findFirst({ where: { refSaleId: bn2.saleId, docType: "REFUND" }, orderBy: { createdAt: "asc" } });
    const jra = await linesOf({ refType: "PosSale", refId: ra.id });
    await refundMod.refundSale(rctx, ownerActor, { saleId: bn2.saleId, lines: [{ lineId: lm[1].id, qty: 1, restock: false }], payMethods: [{ type: "CASH", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "ส่วนเงินสด", idempotencyKey: `tx-${tag}-g1315b` });
    await drain();
    const rb = await prisma.posSale.findFirst({ where: { refSaleId: bn2.saleId, docType: "REFUND" }, orderBy: { createdAt: "desc" } });
    const jrb = await linesOf({ refType: "PosSale", refId: rb.id });
    eq("G13.15", "บิลผสม NO_VAT: คืนส่วนบัตรเข้าบัตร ⇒ VAT 0 · Dr รายได้ 107,000 / Cr 2110 107,000 · ไม่มีใบลดหนี้ · แล้วคืนส่วนเงินสด ⇒ VAT 7,000 · ใบลดหนี้ 107,000/7,000 (Σ 2200 ของบิล = 0)", [ra?.vatSatang, rev(jra.by), jra.by["2110"], (await docsOf(ra.id)).length, rb?.vatSatang, (await docsOf(rb.id)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]), (j2.by["2200"] ?? 0) + (jra.by["2200"] ?? 0) + (jrb.by["2200"] ?? 0)], [0, -107_000, 107_000, 0, 7_000, [["CREDIT_NOTE", 107_000, 7_000]], 0]);
    const bv = await sell("g13v", 214_000, [gcPay(P.n4!, 107_000), { type: "CASH", amountSatang: 107_000 }]);
    await posSvc.voidSale(tid, unit.id, bv.saleId, { actorUserId: owner.id, reason: "QC void บิลผสม NO_VAT" });
    await drain();
    const jv = await linesOf({ refType: "PosSale", refId: bv.saleId });
    const vt = await prisma.giftCardTxn.findFirst({ where: { giftCardId: P.n4!.giftCardId, type: "REFUND" } });
    eq("G13.16", "ยกเลิกบิลผสม NO_VAT: JV สุทธิ 0 (2110 · 2200 · รายได้) · บัตร 107,000 · REFUND ส่วนภาษี 0 (ไม่มีภาษีค้างกับบัตร) · ใบกำกับของบิลยกเลิก · ใช้ซ้ำได้ (บิล VAT 0)", [jv.by["2110"], jv.by["2200"], rev(jv.by), (await card(P.n4!.giftCardId))?.balanceSatang, vt?.vatSatang, (await docsOf(bv.saleId)).map((d: Any) => d.status), await sell("g13v2", 107_000, [gcPay(P.n4!, 107_000)]).then(async (b) => (await prisma.posSale.findUnique({ where: { id: b.saleId } }))?.vatSatang)], [0, 0, 0, 107_000, 0, ["VOIDED"], 0]);
    // CHARGE คืนเข้าบัตร = มูลค่าเงิน (ใบลดหนี้มี VAT)
    const lc = (await prisma.posSaleLine.findFirst({ where: { saleId: bc1.saleId } }))!.id;
    await refundMod.refundSale(rctx, ownerActor, { saleId: bc1.saleId, lines: [{ lineId: lc, qty: 1, restock: false }], payMethods: [{ type: "GIFT_CARD", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "คืน CHARGE", idempotencyKey: `tx-${tag}-g1317` });
    await drain();
    const rc = await prisma.posSale.findFirst({ where: { refSaleId: bc1.saleId, docType: "REFUND" } });
    eq("G13.17", "CHARGE คืนเข้าบัตร ⇒ VAT ใบคืน 7,000 · Dr 2200 7,000 · ใบลดหนี้ 107,000/7,000 (แบบมูลค่าเงิน)", [rc?.vatSatang, (await linesOf({ refType: "PosSale", refId: rc.id })).by["2200"], (await docsOf(rc.id)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount])], [7_000, -7_000, [["CREDIT_NOTE", 107_000, 7_000]]]);
    // ── เลือกทุกใบที่ยังไม่เลือก ──
    const bulk = await G.decidePreRegUseVat(gctx, ownerActor, { allUndecided: true, decision: "CHARGE", reason: "เลือกทั้งหมดที่ยังค้าง" });
    eq("G13.18", "เลือกให้ทุกใบที่ยังไม่เลือก: เฉพาะ b1 b2 x (+ u) · ใบที่เลือกแล้วไม่ถูกทับ (n2 ยัง NO_VAT)", [bulk.decided >= 4, (await card(P.b1!.giftCardId))?.preRegUseVat, (await card(P.x!.giftCardId))?.preRegUseVat, (await card(P.n2!.giftCardId))?.preRegUseVat, await prisma.giftCard.count({ where: { tenantId: tid, vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 0, preRegUseVat: null } })], [true, "CHARGE", "CHARGE", "NO_VAT", 0]);
    // ── รายการบัตร (หน้าจอ) ──
    const svc: Any = await import("@/lib/modules/giftcard/service" as string);
    const L = await svc.list(gctx, { take: 200 });
    const rowN1 = L.rows.find((r: Any) => r.id === P.n1!.giftCardId);
    const rowMv = L.rows.find((r: Any) => r.id === mv.giftCardId);
    eq("G13.19", "รายการบัตร: บัตรก่อนจด VAT มี preReg (NO_VAT · ล็อกเพราะใช้หลังเลือกแล้ว) · บัตรมูลค่าเงิน preReg null", [rowN1?.preReg?.decision, rowN1?.preReg?.locked, rowMv?.preReg ?? null], ["NO_VAT", true, null]);
    // ── รายงานภาษีขาย / ภ.พ.30 ──
    const r = await STR.salesTaxReport(ctx, M, { abbMode: "PER_BILL" });
    const rowOf = async (id: string) => { const no = (await prisma.posSale.findUnique({ where: { id } }))?.receiptNo; return r.rows.filter((x: Any) => x.docNo === no).map((x: Any) => [x.base, x.vat]); };
    const pp = await REP.pp30(ctx, M, { abbMode: "PER_BILL" });
    // ข้อตรวจฐาน×อัตรา: เฉพาะบิล/ใบคืนของ G13 (แถวที่ถูกธงจากส่วนก่อนหน้า — บิล SS ของ G10 ที่ส่วนภาษีสะสมเหลือ VAT บิล 1 สตางค์ — รายงานแยกใน TAXOPT.md) ◂
    const mine = new Set((await prisma.posSale.findMany({ where: { id: { in: [bn1.saleId, bn2.saleId, bn1b.saleId, bc1.saleId, bv.saleId, r1.id, ra.id, rb.id, rc.id] } }, select: { receiptNo: true } })).map((x: Any) => x.receiptNo));
    const others = r.rows.filter((x: Any) => x.flag && !mine.has(x.docNo)).map((x: Any) => `${x.docNo} ${x.base}/${x.vat}`);
    if (others.length) console.log(`  ℹ️  BASE_VAT แถวนอก G13: ${others.join(", ")}`);
    eq("G13.20", "รายงานภาษีขาย: บิล NO_VAT จ่ายครบไม่มีแถว · บิลผสม NO_VAT 100,000/7,000 · ภาษีรวม = GL 2200 · ข้อตรวจผ่าน · ภ.พ.30 = รายงาน", [await rowOf(bn1.saleId), await rowOf(bn2.saleId), r.total.vat === r.glVat, r.checks.filter((c: Any) => c.ok === false && c.key !== "BASE_VAT").map((c: Any) => c.key ?? c.id ?? c.label).concat(r.rows.filter((x: Any) => x.flag && mine.has(x.docNo)).map((x: Any) => `BASE_VAT:${x.docNo}`)), pp.output.total === r.total.vat && pp.output.base === r.total.base], [[], [[100_000, 7_000]], true, [], true]);
    eq("G13.21", "TAXOPT2 REVIEW-FIX: รายงานภาษีขายทั้งเดือนไม่มีแถวถูกธงฐาน×อัตรา (รวมบิล SS ของ G10 ที่เคยเหลือ VAT 1 สตางค์)", others, []);
  }

  // ═══ G14 TAXOPT2 REVIEW-FIX — ข้อ S1–S7 · N1 N5 N6 ของ /dev/shm/taxopt2-review.md ═══
  if (on("G14")) {
    console.log("\n── G14 (TAXOPT2 REVIEW-FIX) ──");
    const mem: Any = await import("@/lib/modules/member" as string);
    const svc: Any = await import("@/lib/modules/giftcard/service" as string);
    const { readdirSync } = await import("node:fs");
    // สมุดที่สอง (จด VAT มาตลอด) + จุดขายของมัน
    const accB = await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี B (G14)");
    const posB = await sysSvc.createSystem(tid, "POS", "POS ของสมุด B (G14)");
    const unitB = await prisma.businessUnit.create({ data: { tenantId: tid, type: "SHOP", name: "สาขาสมุด B", slug: `taxoptb-${tag}`, status: "ACTIVE" } });
    for (const s2 of [accB, posB, memSys]) await sysSvc.linkUnit(tid, s2.id, unitB.id);
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: accB.id, linkedKind: "POS", linkedId: posB.id } });
    await acc.saveSettings(tid, accB.id, { orgPrefix: "บริษัท", orgName: "สมุดบี จำกัด", taxId: "0105566066666", branchCode: "00000", branchName: "สำนักงานใหญ่", address: "6 ถ.ทดสอบ", vatRegistered: true, taxPointBasis: "ON_ISSUE" });
    await gl.ensureAccounting({ tenantId: tid, systemId: accB.id });
    const setReg = (v: boolean, all = false) => prisma.accountSettings.updateMany({ where: all ? { tenantId: tid } : { systemId: SYS }, data: { vatRegistered: v } });
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    await setReg(false);
    const Q: Record<string, { giftCardId: string; number: string; pin: string; saleId: string }> = {};
    const KS = ["s1", "r1", "t1", "t2", "dsc", "f1", "f2", "dr1", "dr2", "lk", "tn", "sp", "cc", "mb", "ti", "u1", "u2"];
    for (const k of KS) Q[k] = await sellCard("SPECIFIED_SERVICE");
    // S2(b): ขายตอนจุดขายยังไม่เชื่อมสมุด (ภาษีตอนขาย 0 เพราะไม่รู้สมุด — ไม่ใช่เพราะสมุดไม่จด VAT)
    await setReg(true);
    await prisma.accountSystemLink.updateMany({ where: { tenantId: tid, linkedId: POS }, data: { enabled: false } });
    Q.e1 = await sellCard("SPECIFIED_SERVICE");
    await prisma.accountSystemLink.updateMany({ where: { tenantId: tid, linkedId: POS }, data: { enabled: true } });
    // S2(a): แถวที่ตาข่ายลงบัญชีรุ่นก่อนลดเป็นมูลค่าเงินแต่ทิ้ง vatTiming ไว้ = SS + saleVat 0 + JV คีย์ GiftCard#<id>#GIFTCARD_SOLD
    Q.d1 = await sellCard("MONEY_VALUE");
    await prisma.giftCard.update({ where: { id: Q.d1!.giftCardId }, data: { vatTiming: "SPECIFIED_SERVICE" } });
    await setRaw({ vatTiming: "MONEY_VALUE", accountingLink: true });
    const sale2 = async (key: string, o: { lines: Any[]; payMethods: Any[]; extra?: Any; pos?: string; unitId?: string }) => {
      const r = await prisma.$transaction((tx: Any) =>
        posSvc.createSale({ tenantId: tid, unitId: o.unitId ?? unit.id, systemId: o.pos ?? POS, ...(o.pos ? {} : { shiftId }), memberSystemId: MSYS, idempotencyKey: `tx-${tag}-${key}`, lines: o.lines, payMethods: o.payMethods, ...(o.extra ?? {}) }, tx),
      );
      await drain();
      return r as { saleId: string };
    };
    const shape = async (saleId: string, cardIds: string[]) => {
      const s = await prisma.posSale.findUnique({ where: { id: saleId } });
      const j = await linesOf({ refType: "PosSale", refId: saleId });
      const uses = [];
      for (const id of cardIds) uses.push((await prisma.giftCardTxn.findFirst({ where: { giftCardId: id, type: "USE", refType: "PosPayment", refId: { in: (await prisma.posPayment.findMany({ where: { saleId }, select: { id: true } })).map((p: Any) => p.id) } } }))?.vatSatang ?? null);
      const sumDr = Object.values(j.by).reduce((n: number, v) => n + (v as number), 0);
      return { vat: s?.vatSatang, uses, cash: j.by["1000"] ?? 0, c2110: j.by["2110"] ?? 0, rev: rev(j.by), v2200: j.by["2200"] ?? 0, balanced: sumDr === 0, docs: (await docsOf(saleId)).map((d: Any) => [d.docType, d.grandTotal, d.vatAmount]) };
    };
    const std = (name: string, p: number) => ({ name, qty: 1, unitPriceSatang: p });
    const noVat = (k: string) => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q[k]!.giftCardId, decision: "NO_VAT", reason: "นักบัญชีแนะนำไม่คิด VAT" });

    // ── S3: จำนวนที่ยังไม่เลือก = คิวรีแยก ไม่ขึ้นกับตัวกรอง/จำนวนแถว ──
    const preWhere = { tenantId: tid, systemId: MSYS, kind: "GIFT", vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 0, preRegUseVat: null };
    const und0 = await prisma.giftCard.count({ where: preWhere });
    await tryEq("G14.1", "S3: kpi.preRegUndecided = ทุกใบที่ยังไม่เลือกของระบบ (ไม่ขึ้นกับคำค้น 1 ใบ · take 1) · ตัวกรอง \"ยังไม่ได้เลือก\" คืนเฉพาะใบที่ยังไม่เลือก", async () => {
      const L1 = await svc.list(gctx, { q: Q.s1!.number, take: 1 });
      const L2 = await svc.list(gctx, { preReg: "UNDECIDED", take: 200 });
      return [[L1.rows.length, L1.kpi.preRegUndecided, und0 >= KS.length + 2, L2.rows.length, L2.rows.every((r: Any) => r.preReg && !r.preReg.decision), L2.kpi.preRegUndecided], [1, und0, true, Math.min(und0, 200), true, und0]];
    });
    // ── S2(a): migration แก้ข้อมูลย้อนหลัง ──
    await tryEq("G14.2", "S2(a): migration ย้อนหลัง — บัตร SS saleVat 0 ที่ JV ขายคีย์ GiftCard#<id>#GIFTCARD_SOLD ⇒ MONEY_VALUE · บัตรขายก่อนจด VAT จริง (คีย์ PosSale#…) ไม่ถูกแตะ · รันซ้ำ = 0 แถว", async () => {
      const dir = readdirSync("prisma/migrations").find((d) => /taxopt2_giftcard_downgrade_backfill/.test(d));
      if (!dir) return ["no migration", "migration"];
      const sql = readFileSync(`prisma/migrations/${dir}/migration.sql`, "utf8");
      const n1 = await prisma.$executeRawUnsafe(sql);
      const n2 = await prisma.$executeRawUnsafe(sql);
      return [[n1 >= 1, n2, (await card(Q.d1!.giftCardId))?.vatTiming, (await card(Q.s1!.giftCardId))?.vatTiming, (await card(Q.e1!.giftCardId))?.vatTiming, /UPDATE "GiftCard"/.test(sql) && !/DELETE|DROP|TRUNCATE/i.test(sql)], [true, 0, "MONEY_VALUE", "SPECIFIED_SERVICE", "SPECIFIED_SERVICE", true]];
    });
    // ── S2(b): "ไม่คิด VAT" เลือกได้เฉพาะบัตรที่มีหลักฐานว่าขายผ่านสมุดที่เชื่อมอยู่และยังไม่จด VAT ──
    const eNo = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q.e1!.giftCardId, decision: "NO_VAT", reason: "ไม่มีหลักฐานตอนขาย" }));
    await tryEq("G14.3", "S2(b): บัตรที่ขายตอนจุดขายไม่เชื่อมสมุด ⇒ เลือก \"ไม่คิด VAT\" ไม่ได้ (ข้อความไทย) · เลือก \"คิด VAT\" ได้ · แถวรายการบอก วันที่ขาย + สมุดที่ขาย + สถานะ VAT ปัจจุบัน + เลือกไม่คิด VAT ได้ไหม", async () => {
      const L = await svc.list(gctx, { take: 200 });
      const re = L.rows.find((r: Any) => r.id === Q.e1!.giftCardId)?.preReg;
      const rs = L.rows.find((r: Any) => r.id === Q.s1!.giftCardId)?.preReg;
      const ch = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q.e1!.giftCardId, decision: "CHARGE", reason: "คิด VAT ตอนใช้" }));
      return [[/หลักฐาน/.test(eNo), re?.noVatAllowed, rs?.noVatAllowed, !!rs?.soldAt, /ภาษีทดสอบ/.test(rs?.sellingBookName ?? ""), rs?.sellingBookVatRegistered, ch, (await card(Q.e1!.giftCardId))?.preRegUseVat], [true, false, true, true, true, true, "", "CHARGE"]];
    });
    // S2(b): ประวัติค่าตั้ง "จด VAT" ของสมุด (AuditLog หน้า นโยบายบัญชี — รูปเดียวกับ policy-actions: before/after ของคีย์ที่เปลี่ยน) = แสดงวันที่ตั้งเป็นจด VAT + ค้านหลักฐาน
    await tryEq("G14.3b", "S2(b): มีประวัติว่าสมุดถูกตั้งเป็นจด VAT **หลัง** ขายบัตร ⇒ แถวบอกวันที่นั้น · ยังเลือกไม่คิด VAT ได้ · มีประวัติว่าตั้งเป็นจด VAT **ก่อน** ขายบัตร ⇒ เลือกไม่คิด VAT ไม่ได้", async () => {
      const soldAt = (await card(Q.u2!.giftCardId))!.createdAt as Date;
      const mk = (at: Date) => prisma.auditLog.create({ data: { tenantId: tid, actorType: "USER", actorId: owner.id, action: "account.settings.manage", targetType: "AccountSettings", targetId: SYS, before: { section: "นโยบายบัญชี", vatRegistered: false }, after: { section: "นโยบายบัญชี", changed: ["vatRegistered"], vatRegistered: true }, createdAt: at } });
      const after = await mk(new Date(soldAt.getTime() + 60_000));
      const p1 = (await svc.list(gctx, { take: 200 })).rows.find((r: Any) => r.id === Q.u2!.giftCardId)?.preReg;
      const before = await mk(new Date(soldAt.getTime() - 60_000));
      const p2 = (await svc.list(gctx, { take: 200 })).rows.find((r: Any) => r.id === Q.u2!.giftCardId)?.preReg;
      const x = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q.u2!.giftCardId, decision: "NO_VAT", reason: "ประวัติค้านหลักฐาน" }));
      await prisma.auditLog.deleteMany({ where: { id: { in: [after.id, before.id] } } });
      return [[p1?.noVatAllowed, new Date(p1?.sellingBookVatSince ?? 0).getTime() === after.createdAt.getTime(), p2?.noVatAllowed, /หลักฐาน/.test(x), (await card(Q.u2!.giftCardId))?.preRegUseVat ?? null], [true, true, false, true, null]];
    });
    for (const k of ["s1", "r1", "t1", "t2", "dsc", "f1", "f2", "dr1", "dr2", "lk", "tn", "sp", "mb", "ti"]) await noVat(k);
    await G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q.cc!.giftCardId, decision: "CHARGE", reason: "คิด VAT ตอนใช้" });
    // ── S1: NO_VAT ใช้ได้เฉพาะสมุดที่ขายบัตร ──
    const nB0 = await prisma.posSale.count({ where: { tenantId: tid } });
    const x1 = await refusal(() => sale2("g14s1", { pos: posB.id, unitId: unitB.id, lines: [std("x", 107_000)], payMethods: [gcPay(Q.s1!, 107_000)] }));
    const x2 = await refusal(() => G.use({ ...gctx, posSystemId: posB.id }, { number: Q.s1!.number, pin: Q.s1!.pin, satang: 10_000, saleId: `ext-${tag}-g14s1`, idempotencyKey: `tx-${tag}-g14s1r` }));
    eq("G14.4", "S1: บัตรที่เลือก \"ไม่คิด VAT\" ใช้ที่จุดขายของสมุดอื่น (POS · REST) ⇒ ปฏิเสธด้วยข้อความข้ามสมุด · ไม่มีบิล · ไม่มี USE · ยอดบัตรเท่าเดิม", [/สมุดบัญชีอีกเล่ม/.test(x1), /สมุดบัญชีอีกเล่ม/.test(x2), (await prisma.posSale.count({ where: { tenantId: tid } })) - nB0, await prisma.giftCardTxn.count({ where: { giftCardId: Q.s1!.giftCardId, type: "USE" } }), (await card(Q.s1!.giftCardId))?.balanceSatang], [true, true, 0, 0, 107_000]);
    // ── S4: ส่วน VAT ของบัตร NO_VAT ตามสัดส่วนของบิล (เฉลยมือในบันทึก TAXOPT2 REVIEW-FIX) ──
    const bR = await sale2("g14r", { lines: [{ ...std("ยกเว้น", 100_000), vatTreatment: "EXEMPT" }, std("มาตรฐาน", 107_000)], payMethods: [gcPay(Q.r1!, 100_000), { type: "CASH", amountSatang: 107_000 }] });
    eq("G14.5", "S4 (ตัวอย่างผู้ตรวจ): ยกเว้น 100,000 + มาตรฐาน 107,000 · บัตร NO_VAT 100,000 + เงินสด 107,000 ⇒ ส่วนบัตร 3,382 · VAT บิล 3,618 (เดิม 458) · Dr 1000 107,000 + Dr 2110 100,000 / Cr รายได้ 203,382 / Cr 2200 3,618 · JV สมดุล", await shape(bR.saleId, [Q.r1!.giftCardId]).then((x) => [x.vat, x.uses, x.cash, x.c2110, x.rev, x.v2200, x.balanced]), [3_618, [3_382], -107_000, -100_000, 203_382, 3_618, true]);
    eq("G14.5b", "S4: ตัวอ่านเดียวของบิลนั้น = 100,000 / 3,382 / noVat 3,382 · เอกสารของบิล VAT = VAT บิล 3,618", [await mem.giftCardServiceTenderOfSale(tid, bR.saleId), (await docsOf(bR.saleId)).map((d: Any) => [d.docType, d.vatAmount])], [{ grossSatang: 100_000, vatSatang: 3_382, noVatSatang: 3_382 }, [["TAX_INVOICE_ABB", 3_618]]]);
    const bT = await sale2("g14t", { lines: [std("ก", 300_000)], payMethods: [gcPay(Q.t1!, 100_000), gcPay(Q.t2!, 50_000), { type: "CASH", amountSatang: 150_000 }] });
    eq("G14.6", "S4 สองใบ NO_VAT + เงินสด: บิล 300,000 (VAT 19,626) ⇒ ส่วนบัตร 6,542 · 3,271 · VAT บิล 9,813 · Dr 1000 150,000 + Dr 2110 150,000 / Cr รายได้ 290,187 / Cr 2200 9,813 · ใบกำกับอย่างย่อ 150,000/9,813", await shape(bT.saleId, [Q.t1!.giftCardId, Q.t2!.giftCardId]), { vat: 9_813, uses: [6_542, 3_271], cash: -150_000, c2110: -150_000, rev: 290_187, v2200: 9_813, balanced: true, docs: [["TAX_INVOICE_ABB", 150_000, 9_813]] });
    const bD = await sale2("g14d", { lines: [std("ก", 107_000), std("ข", 107_000)], payMethods: [gcPay(Q.dsc!, 107_000), { type: "CASH", amountSatang: 93_000 }], extra: { billDiscountSatang: 14_000 } });
    eq("G14.7", "S4 ส่วนลดท้ายบิล 14,000: บิล 200,000 (VAT 13,084) บัตร 107,000 + เงินสด 93,000 ⇒ ส่วนบัตร 7,000 · VAT บิล 6,084 · Cr รายได้ 193,916 · ใบกำกับอย่างย่อ 93,000/6,084", await shape(bD.saleId, [Q.dsc!.giftCardId]), { vat: 6_084, uses: [7_000], cash: -93_000, c2110: -107_000, rev: 193_916, v2200: 6_084, balanced: true, docs: [["TAX_INVOICE_ABB", 93_000, 6_084]] });
    const bF = await sale2("g14f", { lines: [std("ก", 30_000)], payMethods: [gcPay(Q.f1!, 10_000), gcPay(Q.f2!, 20_000)] });
    eq("G14.8", "S4 สองใบ NO_VAT จ่ายครบบิล 30,000 (VAT 1,963): ส่วนบัตร 654 · 1,309 (ใบสุดท้ายรับเศษ) · VAT บิล 0 พอดี · Dr 2110 30,000 / Cr รายได้ 30,000 · ไม่มี 2200 · ไม่มีเอกสาร", await shape(bF.saleId, [Q.f1!.giftCardId, Q.f2!.giftCardId]), { vat: 0, uses: [654, 1_309], cash: 0, c2110: -30_000, rev: 30_000, v2200: 0, balanced: true, docs: [] });
    await acc.setVatRounding(ctx, "DOCUMENT", owner.id);
    const bX = await sale2("g14x", { lines: [std("ก", 53_500), std("ข", 53_500), std("ค", 107_000)], payMethods: [gcPay(Q.dr1!, 107_000), { type: "CASH", amountSatang: 107_000 }] });
    const shX = await shape(bX.saleId, [Q.dr1!.giftCardId]);
    await acc.setVatRounding(ctx, "LINE", owner.id);
    const bY = await sale2("g14y", { lines: [std("ก", 53_500), std("ข", 53_500), std("ค", 107_000)], payMethods: [gcPay(Q.dr2!, 107_000), { type: "CASH", amountSatang: 107_000 }] });
    const want = { vat: 7_000, uses: [7_000], cash: -107_000, c2110: -107_000, rev: 207_000, v2200: 7_000, balanced: true, docs: [["TAX_INVOICE_ABB", 107_000, 7_000]] };
    eq("G14.9", "S4 วิธีปัดของสมุด ต่อเอกสาร / ต่อบรรทัด: บิลมาตรฐานล้วน 214,000 บัตร NO_VAT 107,000 + เงินสด ⇒ ผลเท่ากันและเท่าเดิม (ส่วนบัตร 7,000 · VAT บิล 7,000 · ใบกำกับอย่างย่อ 107,000/7,000 — บิล POS ใช้สูตรของ POS)", [shX, await shape(bY.saleId, [Q.dr2!.giftCardId])], [want, want]);
    // ── N5 / N1: เครื่องหมายบนรายการ USE (ไม่ใช้ vatSatang > 0 เป็นตัวบอก) ──
    const bN = await sale2("g14n", { lines: [std("ก", 107_000)], payMethods: [gcPay(Q.tn!, 5), { type: "CASH", amountSatang: 106_995 }] });
    const uN = await prisma.giftCardTxn.findFirst({ where: { giftCardId: Q.tn!.giftCardId, type: "USE" } });
    eq("G14.10", "N5/N1: บัตร NO_VAT จ่าย 5 สตางค์ (ส่วนภาษีปัดได้ 0) ⇒ USE มีเครื่องหมาย NO_VAT · ตัวอ่านเดียวนับ 5/0/0 · คืนส่วนนั้นเป็นเงินไม่ได้ (useExcluded true) · VAT บิล 7,000", [(uN as Any)?.preRegUseVat ?? null, uN?.vatSatang, await mem.giftCardServiceTenderOfSale(tid, bN.saleId), await mem.giftCardUseExcludedFromVat(tid, Q.tn!.giftCardId, bN.saleId), (await prisma.posSale.findUnique({ where: { id: bN.saleId } }))?.vatSatang], ["NO_VAT", 0, { grossSatang: 5, vatSatang: 0, noVatSatang: 0 }, true, 7_000]);
    // ── S5: ร้านที่ไม่จด VAT ไม่ถูกเตือน · การใช้ตอนไม่จด VAT ไม่ล็อกการเลือก ──
    await setReg(false, true);
    await tryEq("G14.11", "S5: ทุกสมุดไม่จด VAT ⇒ รายการไม่เตือนให้เลือก (promptActive false · แถว needsDecision false) · ใช้บัตรตอนไม่จด VAT (USE ไม่มีเครื่องหมาย) ไม่ล็อกการเลือก ⇒ เปลี่ยนเป็น CHARGE ได้", async () => {
      const L = await svc.list(gctx, { take: 200 });
      const row = L.rows.find((r: Any) => r.id === Q.u1!.giftCardId)?.preReg;
      await sale2("g14l0", { lines: [std("ก", 10_000)], payMethods: [gcPay(Q.lk!, 10_000)] });
      const u = await prisma.giftCardTxn.findFirst({ where: { giftCardId: Q.lk!.giftCardId, type: "USE" } });
      const L2 = await svc.list(gctx, { take: 200 });
      const ch = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q.lk!.giftCardId, decision: "CHARGE", reason: "เปลี่ยนหลังใช้ตอนยังไม่จด" }));
      return [[L.kpi.preRegPromptActive, row?.needsDecision, (u as Any)?.preRegUseVat ?? null, L2.rows.find((r: Any) => r.id === Q.lk!.giftCardId)?.preReg?.locked, ch, (await card(Q.lk!.giftCardId))?.preRegUseVat], [false, false, null, false, "", "CHARGE"]];
    });
    await setReg(true, true);
    await tryEq("G14.12", "S5: จด VAT แล้ว ⇒ เตือน (promptActive true · needsDecision true) · ใช้บัตรที่สมุดจด VAT ⇒ USE มีเครื่องหมาย CHARGE ⇒ ล็อก (เปลี่ยนไม่ได้)", async () => {
      const L = await svc.list(gctx, { take: 200 });
      const row = L.rows.find((r: Any) => r.id === Q.u1!.giftCardId)?.preReg;
      await sale2("g14l1", { lines: [std("ก", 10_000)], payMethods: [gcPay(Q.lk!, 10_000)] });
      const u = await prisma.giftCardTxn.findFirst({ where: { giftCardId: Q.lk!.giftCardId, type: "USE" }, orderBy: { createdAt: "desc" } });
      const ch = await refusal(() => G.decidePreRegUseVat(gctx, ownerActor, { giftCardId: Q.lk!.giftCardId, decision: "NO_VAT", reason: "เปลี่ยนหลังใช้ตอนจดแล้ว" }));
      const L2 = await svc.list(gctx, { take: 200 });
      return [[L.kpi.preRegPromptActive, row?.needsDecision, (u as Any)?.preRegUseVat ?? null, /เปลี่ยนการเลือกไม่ได้/.test(ch), L2.rows.find((r: Any) => r.id === Q.lk!.giftCardId)?.preReg?.locked], [true, true, "CHARGE", true, true]];
    });
    // ── S7: สองกรณีของ refund.ts ที่ G13.14 ไม่ได้ไปถึง ──
    const bS = await sale2("g14sp", { lines: [std("ก", 107_000)], payMethods: [gcPay(Q.sp!, 107_000)] });
    const bC = await sale2("g14cc", { lines: [std("ก", 107_000)], payMethods: [gcPay(Q.cc!, 107_000)] });
    await G.suspend(gctx, ownerActor, { number: Q.sp!.number, reason: "QC บัตรหาย" });
    await G.suspend(gctx, ownerActor, { number: Q.cc!.number, reason: "QC บัตรหาย" });
    const lineOf = async (saleId: string) => (await prisma.posSaleLine.findFirst({ where: { saleId } }))!.id;
    const cashBack = async (saleId: string, k: string) => refusal(async () => refundMod.refundSale(rctx, ownerActor, { saleId, lines: [{ lineId: await lineOf(saleId), qty: 1, restock: false }], payMethods: [{ type: "CASH", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "บัตรถูกระงับ ขอเงินสด", idempotencyKey: `tx-${tag}-${k}` }));
    const xS = await cashBack(bS.saleId, "g14spr");
    const xC = await cashBack(bC.saleId, "g14ccr");
    await drain();
    eq("G14.13", "S7: บิล walk-in ที่บัตร NO_VAT (ถูกระงับ) จ่าย · ผู้จัดการคืนเป็นเงินสดพร้อมเหตุผล ⇒ ปฏิเสธด้วยข้อความ \"ต้องคืนเข้าบัตรใบเดิม\" (ไม่มีใบคืน) · positive control: บัตร CHARGE ที่ถูกระงับ ⇒ คืนเงินสดได้", [/ต้องคืนเข้าบัตรใบเดิม/.test(xS), await prisma.posSale.count({ where: { refSaleId: bS.saleId, docType: "REFUND" } }), xC, await prisma.posSale.count({ where: { refSaleId: bC.saleId, docType: "REFUND" } })], [true, 0, "", 1]);
    await tryEq("G14.14", "S7: บิลของสมาชิกที่บัตร NO_VAT จ่าย · คืนเป็นเครดิตร้าน ⇒ ปฏิเสธด้วยข้อความ \"ต้องคืนเข้าบัตรใบเดิม\" · ไม่มีใบคืน · ไม่มีเครดิตร้าน", async () => {
      const cust = await prisma.customer.create({ data: { tenantId: tid, memberSystemId: MSYS, name: "สมาชิก G14", status: "ACTIVE" } });
      const bM = await sale2("g14mb", { lines: [std("ก", 107_000)], payMethods: [gcPay(Q.mb!, 107_000)], extra: { memberId: cust.id } });
      const x = await refusal(async () => refundMod.refundSale(rctx, ownerActor, { saleId: bM.saleId, lines: [{ lineId: await lineOf(bM.saleId), qty: 1, restock: false }], payMethods: [{ type: "STORE_CREDIT", amountSatang: 107_000 }], reasonCode: "OTHER", reason: "ขอเครดิตร้าน", idempotencyKey: `tx-${tag}-g14mbr` }));
      return [[(await prisma.posSale.findUnique({ where: { id: bM.saleId } }))?.memberId === cust.id, /ต้องคืนเข้าบัตรใบเดิม/.test(x), await prisma.posSale.count({ where: { refSaleId: bM.saleId, docType: "REFUND" } }), await prisma.giftCard.count({ where: { tenantId: tid, kind: "STORE_CREDIT", ownerCustomerId: cust.id } })], [true, true, 0, 0]];
    });
    // ── N6: ผู้ซื้อขอใบกำกับเต็มรูป แต่บิลไม่มี VAT เพราะบัตร NO_VAT จ่ายครบ ──
    const nB1 = await prisma.posSale.count({ where: { tenantId: tid } });
    let codeN6 = "";
    const buyer = { kind: "JURISTIC", name: "บริษัท ผู้ซื้อ จำกัด", taxId: "0105566011111", branchCode: "00000", address: "1 ถ.ผู้ซื้อ", email: null, source: "MANUAL", requestedAt: new Date().toISOString() };
    const xN6 = await sale2("g14ti", { lines: [std("ก", 107_000)], payMethods: [gcPay(Q.ti!, 107_000)], extra: { taxInvoice: buyer } }).then(() => "").catch((e: Any) => { codeN6 = e?.code ?? ""; return String(e?.message ?? e); });
    const okN6 = await sale2("g14ti2", { lines: [std("ก", 107_000), std("ข", 107_000)], payMethods: [gcPay(Q.ti!, 107_000), { type: "CASH", amountSatang: 107_000 }], extra: { taxInvoice: buyer } }).then(async (b) => (await docsOf(b.saleId)).map((d: Any) => [d.grandTotal, d.vatAmount])).catch((e: Error) => e.message);
    eq("G14.15", "N6: ขอใบกำกับภาษีเต็มรูป + บัตร NO_VAT จ่ายครบบิล (VAT บิล 0) ⇒ ปฏิเสธตอนชำระ (TAX_INVOICE_NO_VAT_CARD · ข้อความไทย) · ไม่มีบิล · ยอดบัตรเท่าเดิม · control: บิลผสมที่ยังมี VAT + ขอใบกำกับ ⇒ ขายได้ เอกสารของบิล 107,000/7,000", [codeN6, /ใบกำกับภาษี/.test(xN6), (await prisma.posSale.count({ where: { tenantId: tid } })) - nB1 - 1, (await card(Q.ti!.giftCardId))?.balanceSatang, okN6], ["TAX_INVOICE_NO_VAT_CARD", true, 0, 0, [[107_000, 7_000]]]);
    // ── S3: เลือกทั้งหมด — จำนวนจากเซิร์ฟเวอร์ ──
    await tryEq("G14.16", "S3: เลือกให้ทุกใบที่ยังไม่เลือก (CHARGE) ⇒ คำตอบบอก total = จำนวนที่ยังไม่เลือกจริงทั้งระบบ · decided + skipped = total · เหลือ 0 · kpi เป็น 0", async () => {
      const n0 = await prisma.giftCard.count({ where: preWhere });
      const r = await G.decidePreRegUseVat(gctx, ownerActor, { allUndecided: true, decision: "CHARGE", reason: "เลือกทั้งหมดที่ยังค้าง" });
      return [[n0 >= 2, r.total, r.decided + r.skipped, await prisma.giftCard.count({ where: preWhere }), (await svc.list(gctx, { take: 1 })).kpi.preRegUndecided], [true, n0, n0, 0, 0]];
    });
    // ── รายงานภาษีขาย / ภ.พ.30 = สมุด ──
    const r = await STR.salesTaxReport(ctx, M, { abbMode: "PER_BILL" });
    const pp = await REP.pp30(ctx, M, { abbMode: "PER_BILL" });
    const noOf = async (id: string) => (await prisma.posSale.findUnique({ where: { id } }))?.receiptNo;
    const rowsOf = async (id: string) => { const no = await noOf(id); return r.rows.filter((x: Any) => x.docNo === no).map((x: Any) => x.vat); };
    // ข้อจำกัดที่รู้ (บันทึก TAXOPT2 REVIEW-FIX · คำถามนักบัญชีข้อ 17): บิลที่มีรายการยกเว้น + ส่วนที่หักออก (มัดจำ/บัตร) — รายงานยกส่วนที่หักไปลดกลุ่มมีภาษีทั้งก้อน (กติกาเดิมของ rateGroupsOf ข้อ 3)
    //   ⇒ ภาษีของแถวถูก (3,618 = สมุด) แต่ฐานแยกกลุ่มไม่ใช่สัดส่วน และข้อตรวจฐาน×อัตราติดธงแถวนั้น (เตือนให้คนดู ไม่เงียบ) — ไม่ได้แก้ในรอบนี้
    const flagged = r.rows.filter((x: Any) => x.flag).map((x: Any) => x.docNo);
    eq("G14.17", "S4 รายงานภาษีขาย/ภ.พ.30: บิลตัวอย่างผู้ตรวจ VAT 3,618 · สองใบ+เงินสด 9,813 · ส่วนลด 6,084 · จ่ายครบไม่มีแถว · ภาษีรวม = GL 2200 · ภ.พ.30 = รายงาน · แถวถูกธงมีเฉพาะบิลที่มีรายการยกเว้น (ข้อจำกัดที่รู้)", [await rowsOf(bR.saleId), await rowsOf(bT.saleId), await rowsOf(bD.saleId), await rowsOf(bF.saleId), r.total.vat === r.glVat, flagged, pp.output.total === r.total.vat], [[3_618], [9_813], [6_084], [], true, [await noOf(bR.saleId)], true]);
  }
} catch (e) {
  chk("FATAL", "ชุดทดสอบล้มกลางทาง", false, "no throw", e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(0, 6).join("\n")}` : String(e));
} finally {
  if (tid && !KEEP) await purgeTenant(tid).catch((e: unknown) => console.log("purge fail", e));
  const bad = cks.filter((c) => !c.ok);
  console.log(`\nสรุป TAXOPT: ผ่าน ${cks.length - bad.length}/${cks.length}${bad.length ? ` · ตก ${bad.map((c) => c.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ suite: "qc-acc-v2-taxopt", passed: cks.length - bad.length, total: cks.length, failed: bad.map((c) => c.id) })}`);
  await prisma.$disconnect();
  process.exit(bad.length ? 1 : 0);
}
