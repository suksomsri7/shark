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
