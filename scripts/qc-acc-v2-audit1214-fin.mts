// QC audit 1214 รอบปิด FIN — B2 5c (ใบลดหนี้ที่รับของเอกสารซื้อสินทรัพย์ปรับทะเบียน) + ข้อต่ำของ B2 สามข้อ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-fin.mts
//   ร้านทิ้ง (setupWhtShop) ลบตอนจบ · KEEP=1 = เก็บไว้ · FIN_ONLY=A,D,R,C รันเฉพาะส่วน
//   A  ใบลดหนี้ที่รับ (CREDIT_NOTE_RECEIVED) อ้าง ASSET_PURCHASE: ขาต้นทุนลงบัญชีสินทรัพย์ · ลดราคาทุนในทะเบียน · ค่าเสื่อมงวดต่อไปทันทีเป็นต้นไป ·
//      คืนทั้งหมด = เลิกรับรู้ · จำหน่ายแล้ว/มีค่าเสื่อมหลังวันที่ใบ/ต่ำกว่าซาก = ปฏิเสธ · ยกเลิกใบลดหนี้ = ถอยทะเบียน · ภาษีซื้อทางเดิม
//   D  รายได้รับล่วงหน้า: ยกเลิก × รับรู้ พร้อมกัน (ล็อกแถว + CAS สถานะ)
//   R  กระทบยอด autoMatch: เขียนในธุรกรรมที่ล็อกหัวรายการ + CAS แถว (ไม่ทับการจับคู่มือที่เกิดระหว่างคำนวณ)
//   C  ใบแจ้งหนี้อัตโนมัติจาก CRM: กุญแจอ้างอิงเขียนพร้อมการสร้าง · เรียกพร้อมกัน = ใบเดียว
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
const { host } = accEnv.loadQcEnv();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;

let passed = 0;
const findings: string[] = [];
const chk = (id: string, name: string, ok: boolean, detail: unknown = "") => {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 700);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
const tryChk = async (id: string, name: string, fn: () => Promise<[boolean, unknown?]>) => {
  try {
    const [ok, d] = await fn();
    chk(id, name, ok, d ?? "");
  } catch (e) {
    chk(id, name, false, `THROW ${e instanceof Error ? e.message : String(e)}`.slice(0, 500));
  }
};
console.log(`\n===== QC audit 1214 FIN =====\n🗄️  DB QC: ${host}\n`);
const ONLY = (process.env.FIN_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let tid = "";
let prismaRef: Any = null;
try {
  const shop = await F.setupWhtShop("QC audit1214 fin", "qc-a1214fin");
  const { prisma, SYS, ctx, owner, vJur, cust, bank } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const P = prisma as Any;
  const exp: Any = await import("@/lib/modules/account/expense" as string);
  const asset: Any = await import("@/lib/modules/account/asset" as string);
  const day = (ym: string, d: number) => new Date(`${ym}-${String(d).padStart(2, "0")}T10:00:00+07:00`);
  const led = async (code: string) => (await P.accountLedger.findFirst({ where: { systemId: SYS, code }, select: { id: true } }))!.id as string;
  const issue = async (id: string) => {
    let r = await exp.issueExpenseDoc(tid, SYS, id);
    if (!r.ok && r.legal) r = await exp.issueExpenseDoc(tid, SYS, id, { ack: { codes: r.legal.warnings.map((w: Any) => w.code), actorId: owner.id, via: "qc" } });
    return r;
  };
  const linesOf = async (docId: string) => {
    const es = await P.accountJournalEntry.findMany({ where: { systemId: SYS, refType: "AccountDocument", refId: docId, reversalOfId: null }, include: { lines: { include: { account: { select: { code: true } } } } } });
    return es.flatMap((e: Any) => e.lines.map((l: Any) => ({ code: l.account.code, dr: l.debit, cr: l.credit, entry: e.id, status: e.status })));
  };
  const crOf = (ls: Any[], code: string) => ls.filter((l) => l.code === code).reduce((s, l) => s + l.cr - l.dr, 0);
  const drOf = (ls: Any[], code: string) => ls.filter((l) => l.code === code).reduce((s, l) => s + l.dr - l.cr, 0);
  const glBal = async (code: string) => {
    const id = await led(code);
    const r = await P.accountJournalLine.aggregate({ where: { systemId: SYS, accountId: id, entry: { status: { in: ["POSTED", "REVERSED"] } } }, _sum: { debit: true, credit: true } });
    return (r._sum.debit ?? 0) - (r._sum.credit ?? 0);
  };
  const ymNow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()).slice(0, 7);
  const shift = (ym: string, k: number) => {
    const [y, m] = ym.split("-").map(Number) as [number, number];
    const t = y * 12 + (m - 1) + k;
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  };
  const M0 = shift(ymNow, -3); // ซื้อ + เริ่มคิดค่าเสื่อม
  const M1 = shift(ymNow, -2);
  const M2 = shift(ymNow, -1);
  const M3 = ymNow;

  // ═══ A — ใบลดหนี้ที่รับของเอกสารซื้อสินทรัพย์ ═══
  if (on("A")) {
    console.log(`\nA ใบลดหนี้ที่รับของเอกสารซื้อสินทรัพย์ (ซื้อ ${M0} · ค่าเสื่อม ${M0}–${M2} · ใบลดหนี้ ${M3}):`);
    const a1610 = await led("1610");
    const buyAsset = async (name: string, base: number, vat: boolean, ym = M0) => {
      const d = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "ASSET_PURCHASE", contactId: vJur.id, issueDate: day(ym, 1), vatMode: vat ? "EXCLUDE" : "NONE", ...(vat ? { vatPurchaseMode: "CLAIM" } : {}), lines: [{ description: name, qty: 1, unitPrice: base, vatRateBp: vat ? 700 : 0, accountId: a1610 }], createdById: owner.id });
      const r = await issue(d.id);
      if (!r.ok) throw new Error(`issue asset ${name}: ${r.reason}`);
      return d.id as string;
    };
    const register = async (name: string, src: string, cost: number, salvage = 100, life = 60) => {
      const r = await asset.registerAsset(ctx, { name, category: null, acquiredDate: day(M0, 1), startDepDate: day(M0, 1), cost, salvageValue: salvage, usefulLifeMonths: life, assetAccountId: a1610, accumAccountId: await led("1619"), expenseAccountId: await led("6800"), sourceDocumentId: src });
      if (!r.ok) throw new Error(`register ${name}: ${r.reason}`);
      return r.id as string;
    };
    const cnDraft = async (src: string, base: number, vat: boolean, ym = M3, d = 5) =>
      (await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "CREDIT_NOTE_RECEIVED", contactId: vJur.id, issueDate: day(ym, d), vatMode: vat ? "EXCLUDE" : "NONE", ...(vat ? { vatPurchaseMode: "CLAIM" } : {}), lines: [{ description: "ลดราคาสินทรัพย์", qty: 1, unitPrice: base, vatRateBp: vat ? 700 : 0 }], createdById: owner.id, sourceDocId: src, adjustReason: "ลดราคา/ส่วนลดหลังซื้อ", adjustReasonCode: "PRICE_REDUCED" })).id as string;
    const runDep = async (ym: string) => asset.runDepreciation(ctx, ym);

    // A — ลดบางส่วนหลังคิดค่าเสื่อม 3 งวด
    const srcA = await buyAsset("เรือยาง A", 12_000_000, true);
    const astA = await register("เรือยาง A", srcA, 12_000_000);
    for (const ym of [M0, M1, M2]) await runDep(ym);
    const depsBefore = await P.accountDepreciation.findMany({ where: { assetId: astA }, orderBy: { periodKey: "asc" }, select: { periodKey: true, amount: true } });
    const accumBefore = depsBefore.reduce((s: number, d: Any) => s + d.amount, 0);
    const gl1610Before = await glBal("1610");
    const cnA = await cnDraft(srcA, 2_400_000, true);
    const rA = await issue(cnA);
    chk("A1.0", "ใบลดหนี้ ฿24,000 + VAT 7% อ้างเอกสารซื้อสินทรัพย์ (ขึ้นทะเบียนแล้ว · คิดค่าเสื่อม 3 งวด) ออกได้", rA.ok === true && depsBefore.length === 3, { rA, deps: depsBefore.length });
    const lA = await linesOf(cnA);
    chk("A1.1", "ขาต้นทุนของใบลดหนี้ลง Cr 1610 (บัญชีสินทรัพย์ของทะเบียน) ฿24,000 — ไม่ลง 5000/5xxx ซื้อ", crOf(lA, "1610") === 2_400_000 && lA.every((l: Any) => !l.code.startsWith("5")), lA);
    chk("A1.2", "ภาษีซื้อทางเดิมของใบลดหนี้: Cr 1150 ฿1,680 · Dr 2100 = ยอดเต็มใบ ฿25,680 · JV สมดุล", crOf(lA, "1150") === 168_000 && drOf(lA, "2100") === 2_568_000 && lA.reduce((s: number, l: Any) => s + l.dr - l.cr, 0) === 0, lA);
    const aA = await P.accountFixedAsset.findUnique({ where: { id: astA } });
    const adjA = await P.accountFixedAssetAdjustment.findUnique({ where: { documentId: cnA } });
    chk("A1.3", "ทะเบียน: ราคาทุน 120,000 → 96,000 · originalCost 120,000 · แถวปรับ COST_REDUCTION ฿24,000 ผูกใบลดหนี้", aA?.cost === 9_600_000 && aA.originalCost === 12_000_000 && adjA?.kind === "COST_REDUCTION" && adjA.amount === 2_400_000 && adjA.costBefore === 12_000_000 && adjA.assetId === astA, { cost: aA?.cost, orig: aA?.originalCost, adjA });
    chk("A1.4", "สมุด = ทะเบียน: ยอด 1610 ลดลงเท่ายอดลดหนี้", (await glBal("1610")) === gl1610Before - 2_400_000, { before: gl1610Before, after: await glBal("1610") });
    const runM3 = await runDep(M3);
    const depM3 = runM3.posted.find((p: Any) => p.assetId === astA)?.amount;
    const expectM3 = Math.round((9_600_000 - 100 - accumBefore) / (60 - 3));
    const depsAfter = await P.accountDepreciation.findMany({ where: { assetId: astA, periodKey: { lt: M3 } }, orderBy: { periodKey: "asc" }, select: { periodKey: true, amount: true } });
    chk("A1.5", `ค่าเสื่อมงวด ${M3} ทันทีเป็นต้นไป = (ทุนใหม่ − ซาก − สะสม) ÷ งวดที่เหลือ 57 = ${expectM3} · งวดที่ลงแล้วไม่ถูกแก้`, depM3 === expectM3 && JSON.stringify(depsAfter) === JSON.stringify(depsBefore), { depM3, expectM3, depsBefore, depsAfter });
    const prev = asset.nextDepreciationAmount({ cost: 9_600_000, salvageValue: 100, usefulLifeMonths: 60, monthsDepreciated: 4, accumDepreciation: accumBefore + (depM3 ?? 0), startDepDate: day(M0, 1), originalCost: 12_000_000 });
    const plain = asset.nextDepreciationAmount({ cost: 12_000_000, salvageValue: 100, usefulLifeMonths: 60, monthsDepreciated: 4, accumDepreciation: 4 * 199_998, startDepDate: day(M0, 1) });
    chk("A1.6", "สูตร: งวดถัดไปของสินทรัพย์ที่ปรับแล้ว = เฉลี่ยงวดที่เหลือ (เท่ากับงวดก่อน ±1) · สินทรัพย์ที่ไม่ปรับ = สูตรเดิม (positive control 199,998)", Math.abs(prev - (depM3 ?? 0)) <= 1 && plain === 199_998, { prev, depM3, plain });
    const cnLate = await cnDraft(srcA, 100_000, false, M1, 15);
    const rLate = await issue(cnLate);
    chk("A1.7", `ใบลดหนี้ลงวันที่ ${M1} (มีค่าเสื่อมงวดหลังวันที่ใบแล้ว) = ปฏิเสธพร้อมเหตุผล · ใบยังเป็นร่าง ไม่มี JV`, rLate.ok === false && /ค่าเสื่อมงวด/.test(rLate.reason ?? "") && (await P.accountDocument.findUnique({ where: { id: cnLate } }))?.status === "DRAFT" && (await linesOf(cnLate)).length === 0, rLate);
    await exp.voidExpenseDoc(tid, SYS, cnLate, "QC ลบร่าง");

    // B — คืนทั้งหมด (เลิกรับรู้) + ยกเลิกใบลดหนี้ = ถอยทะเบียน
    const srcB = await buyAsset("เครื่องอัดอากาศ B", 3_600_000, false);
    const astB = await register("เครื่องอัดอากาศ B", srcB, 3_600_000, 100, 36);
    const g1610 = await glBal("1610");
    const cnB = await cnDraft(srcB, 3_600_000, false);
    const rB = await issue(cnB);
    const bB = await P.accountFixedAsset.findUnique({ where: { id: astB } });
    const lB = await linesOf(cnB);
    chk("A2.1", "คืนทั้งหมด (ลดหนี้เต็มราคาทุน): Cr 1610 เต็มราคาทุน · ทะเบียน DISPOSED วิธี RETURN วันที่ใบลดหนี้ · ไม่มีขาลง 5xxx", rB.ok === true && crOf(lB, "1610") === 3_600_000 && bB?.status === "DISPOSED" && bB.disposalMethod === "RETURN" && lB.every((l: Any) => !l.code.startsWith("5")), { rB, lB, st: bB?.status, m: bB?.disposalMethod });
    const runB = await runDep(M3);
    chk("A2.2", "สินทรัพย์ที่คืนแล้วไม่ถูกคิดค่าเสื่อม (หยุดเมื่อเลิกรับรู้ — NPAEs 10.30) · สมุด 1610 ลดเท่าราคาทุน", !runB.posted.some((p: Any) => p.assetId === astB) && (await glBal("1610")) === g1610 - 3_600_000, { posted: runB.posted, skipped: runB.skipped });
    const vB = await exp.voidExpenseDoc(tid, SYS, cnB, "QC ยกเลิกใบลดหนี้คืนสินทรัพย์");
    const bB2 = await P.accountFixedAsset.findUnique({ where: { id: astB } });
    const adjB = await P.accountFixedAssetAdjustment.findUnique({ where: { documentId: cnB } });
    chk("A2.3", "ยกเลิกใบลดหนี้คืนสินทรัพย์ ⇒ ทะเบียนกลับ ACTIVE · ล้างข้อมูลจำหน่าย · แถวปรับ reversedAt · สมุด 1610 กลับ", vB.ok === true && bB2?.status === "ACTIVE" && bB2.disposedAt === null && bB2.disposalMethod === null && !!adjB?.reversedAt && (await glBal("1610")) === g1610, { vB, st: bB2?.status, adjB });

    // B' — คืนทั้งหมดหลังคิดค่าเสื่อมแล้ว: ล้างค่าเสื่อมสะสม + กำไรจากการคืน (10.41)
    const srcB2 = await buyAsset("กล้องใต้น้ำ B2", 1_200_000, false);
    const astB2 = await register("กล้องใต้น้ำ B2", srcB2, 1_200_000, 100, 12);
    await P.accountDepreciation.create({ data: { tenantId: tid, systemId: SYS, assetId: astB2, periodKey: M2, amount: 99_992 } }); // ค่าเสื่อมสะสมในทะเบียน (ฟิกซ์เจอร์ — ไม่ผ่านสมุด)
    const cnB2 = await cnDraft(srcB2, 1_200_000, false);
    const rB2 = await issue(cnB2);
    const lB2 = await linesOf(cnB2);
    chk("A2.4", "คืนหลังคิดค่าเสื่อม: Dr 1619 สะสม 99,992 · Cr 1610 ราคาทุน · Cr 4900 กำไร = สิ่งตอบแทน − มูลค่าตามบัญชี (99,992) · สมดุล", rB2.ok === true && drOf(lB2, "1619") === 99_992 && crOf(lB2, "1610") === 1_200_000 && crOf(lB2, "4900") === 99_992 && lB2.reduce((s: number, l: Any) => s + l.dr - l.cr, 0) === 0, { rB2, lB2 });

    // C — สินทรัพย์ที่จำหน่ายแล้ว = ปฏิเสธ
    const srcC = await buyAsset("เครื่องปั่นไฟ C", 900_000, false);
    const astC = await register("เครื่องปั่นไฟ C", srcC, 900_000);
    const disp = await asset.disposeAsset(ctx, { assetId: astC, mode: "WRITE_OFF", date: day(M3, 2) });
    const cnC = await cnDraft(srcC, 100_000, false);
    const rC = await issue(cnC);
    chk("A3.1", "สินทรัพย์ตัดบัญชีแล้ว: ออกใบลดหนี้ = ปฏิเสธ (จำหน่าย/ตัดบัญชีไปแล้ว) · ใบยังเป็นร่าง · ทะเบียนไม่เปลี่ยน", disp.ok === true && rC.ok === false && /จำหน่าย\/ตัดบัญชีไปแล้ว/.test(rC.reason ?? "") && (await P.accountDocument.findUnique({ where: { id: cnC } }))?.status === "DRAFT" && (await P.accountFixedAsset.findUnique({ where: { id: astC } }))?.cost === 900_000, { disp, rC });

    // D — ยังไม่ขึ้นทะเบียน: Cr บัญชีสินทรัพย์ของเอกสารต้นทาง · ค่าเริ่มราคาทุนตอนขึ้นทะเบียน = สุทธิ
    const srcD = await buyAsset("ตู้เย็น D", 500_000, true);
    const cnD = await cnDraft(srcD, 50_000, true);
    const rD = await issue(cnD);
    const lD = await linesOf(cnD);
    const srcList = await asset.listAssetSourceDocs(ctx);
    chk("A4.1", "ยังไม่ขึ้นทะเบียน: Cr 1610 ฿500 (บัญชีสินทรัพย์ของเอกสารต้นทาง) · ไม่ลง 5xxx · ฟอร์มขึ้นทะเบียนเสนอราคาทุนสุทธิ ฿4,500", rD.ok === true && crOf(lD, "1610") === 50_000 && lD.every((l: Any) => !l.code.startsWith("5")) && srcList.find((s: Any) => s.id === srcD)?.base === 450_000, { lD, base: srcList.find((s: Any) => s.id === srcD)?.base });

    // E — ต่ำกว่าซาก = ปฏิเสธ
    const srcE = await buyAsset("ถังอากาศ E", 1_000_000, false);
    await register("ถังอากาศ E", srcE, 1_000_000, 500_000);
    const cnE = await cnDraft(srcE, 600_000, false);
    const rE = await issue(cnE);
    chk("A5.1", "ยอดลดหนี้ทำให้มูลค่าตามบัญชีต่ำกว่ามูลค่าซาก = ปฏิเสธ (ไม่ใช่คืนทั้งหมด)", rE.ok === false && /มูลค่าซาก/.test(rE.reason ?? ""), rE);

    // F — positive control: ใบลดหนี้ของบันทึกซื้อธรรมดายังลง 5000 ตามเดิม
    const pur = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "PURCHASE", contactId: vJur.id, issueDate: day(M3, 1), vatMode: "NONE", lines: [{ description: "สินค้า", qty: 1, unitPrice: 300_000, vatRateBp: 0 }], createdById: owner.id });
    await issue(pur.id);
    const cnF = await cnDraft(pur.id, 30_000, false);
    const rF = await issue(cnF);
    const lF = await linesOf(cnF);
    chk("A6.1", "positive control: ใบลดหนี้ของบันทึกซื้อสินค้า = Cr 5000 (ทางเดิม) · ไม่แตะ 1610 · ไม่มีแถวปรับทะเบียน", rF.ok === true && crOf(lF, "5000") === 30_000 && crOf(lF, "1610") === 0 && !(await P.accountFixedAssetAdjustment.findUnique({ where: { documentId: cnF } })), lF);

    // G — ยกเลิกใบลดหนี้บางส่วนหลังสินทรัพย์ถูกจำหน่าย = ปฏิเสธ · ก่อนจำหน่าย = คืนราคาทุน
    const srcG = await buyAsset("เครื่องชาร์จ G", 600_000, false);
    const astG = await register("เครื่องชาร์จ G", srcG, 600_000);
    const cnG = await cnDraft(srcG, 60_000, false);
    await issue(cnG);
    const g1 = await P.accountFixedAsset.findUnique({ where: { id: astG } });
    const vG = await exp.voidExpenseDoc(tid, SYS, cnG, "QC ยกเลิกใบลดหนี้");
    const g2 = await P.accountFixedAsset.findUnique({ where: { id: astG } });
    chk("A7.1", "ยกเลิกใบลดหนี้บางส่วน (ยังไม่คิดค่าเสื่อมฐานใหม่) ⇒ ราคาทุนกลับ 6,000 · originalCost ล้าง (เหมือนไม่เคยปรับ) · JV กลับรายการ", g1?.cost === 540_000 && vG.ok === true && g2?.cost === 600_000 && g2.originalCost === null && (await linesOf(cnG)).every((l: Any) => l.status === "REVERSED"), { g1: g1?.cost, vG, g2: [g2?.cost, g2?.originalCost] });
    const cnG2 = await cnDraft(srcG, 60_000, false);
    await issue(cnG2);
    await asset.disposeAsset(ctx, { assetId: astG, mode: "WRITE_OFF", date: day(M3, 20) });
    const vG2 = await exp.voidExpenseDoc(tid, SYS, cnG2, "QC ยกเลิกหลังจำหน่าย");
    chk("A7.2", "ยกเลิกใบลดหนี้หลังสินทรัพย์ถูกจำหน่ายแล้ว = ปฏิเสธ (ถอยการจำหน่ายก่อน) · ใบยังมีผล", vG2.ok === false && /ถอยรายการนั้นก่อน/.test(vG2.reason ?? "") && (await P.accountDocument.findUnique({ where: { id: cnG2 } }))?.status !== "VOIDED", vG2);

    // H — ยกเลิกใบลดหนี้ที่ออกก่อนขึ้นทะเบียน (ทะเบียนใช้ราคาสุทธิแล้ว) = ปฏิเสธ
    const reg = await asset.registerAsset(ctx, { name: "ตู้เย็น D", category: null, acquiredDate: day(M0, 1), startDepDate: day(M0, 1), cost: 450_000, salvageValue: 100, usefulLifeMonths: 60, assetAccountId: a1610, accumAccountId: await led("1619"), expenseAccountId: await led("6800"), sourceDocumentId: srcD });
    const vD = await exp.voidExpenseDoc(tid, SYS, cnD, "QC ยกเลิกใบก่อนขึ้นทะเบียน");
    chk("A8.1", "ใบลดหนี้ที่ออกก่อนขึ้นทะเบียน (ทะเบียนตั้งราคาสุทธิ) ยกเลิก = ปฏิเสธพร้อมเหตุผล", reg.ok === true && vD.ok === false && /ออกก่อนขึ้นทะเบียน/.test(vD.reason ?? ""), { reg: reg.ok, vD });

    // I — หน้ารายละเอียดสินทรัพย์ (asset-v2) ใช้สูตรเดียวกัน
    const AV: Any = await import("@/lib/modules/account/asset-v2" as string);
    const det = await AV.assetDetail(ctx, astA);
    const pv = await AV.previewDepreciation(ctx, shift(M3, 1));
    chk("A9.1", "หน้าสินทรัพย์ + ดูล่วงหน้า: งวดถัดไปใช้สูตรทันทีเป็นต้นไปเดียวกับตัวคิดจริง · ราคาทุน 96,000", det?.cost === 9_600_000 && det.nextAmount === prev && pv.rows.find((r: Any) => r.assetId === astA)?.amount === prev, { next: det?.nextAmount, prev, pv: pv.rows.find((r: Any) => r.assetId === astA) });
  }

  // ═══ D — รายได้รับล่วงหน้า ยกเลิก × รับรู้ พร้อมกัน ═══
  if (on("D")) {
    console.log("\nD รายได้รับล่วงหน้า: ยกเลิก × รับรู้ พร้อมกัน:");
    const DF: Any = await import("@/lib/modules/account/deferral" as string);
    const bad: Any[] = [];
    let cancelled = 0;
    for (let i = 0; i < 6; i++) {
      const d = await DF.createDeferral(ctx, { description: `ค่าสมาชิก QC FIN ${i}`, totalSatang: 1_200_000, startMonth: shift(M3, -11), months: 12, incomeAccountCode: "4030" });
      if (!d.ok) throw new Error(`createDeferral ${d.reason}`);
      const [rec, can] = await Promise.allSettled([DF.recognizeDeferrals(ctx, M3, { deferralId: d.id }), (async () => (await sleep(i * 15), DF.cancelDeferral(ctx, d.id, "QC ยกเลิกพร้อมรับรู้")))()]);
      const row = await P.accountDeferral.findUnique({ where: { id: d.id }, select: { status: true } });
      const live = await P.accountJournalEntry.count({ where: { systemId: SYS, refType: "AccountDeferral", refId: d.id, status: "POSTED", reversalOfId: null } });
      if (row.status === "CANCELLED") cancelled++;
      if (row.status === "CANCELLED" && live > 0) bad.push({ i, live, rec: rec.status, can: can.status === "fulfilled" ? can.value : String(can.reason) });
    }
    chk("D1.1", "6 รอบ ยกเลิก × รับรู้ พร้อมกัน: ตารางที่ยกเลิกแล้วไม่เหลือ JV (ตั้ง/รับรู้) ที่ยังไม่ถูกกลับ", bad.length === 0 && cancelled === 6, { bad, cancelled });
    const d2 = await DF.createDeferral(ctx, { description: "ค่าสมาชิก QC FIN ซ้อน", totalSatang: 600_000, startMonth: M2, months: 3, incomeAccountCode: "4030" });
    await DF.recognizeDeferrals(ctx, M3, { deferralId: d2.id });
    const [c1, c2] = await Promise.all([DF.cancelDeferral(ctx, d2.id, "QC ยกเลิก 1"), DF.cancelDeferral(ctx, d2.id, "QC ยกเลิก 2")]);
    const revs = await P.accountJournalEntry.count({ where: { systemId: SYS, refType: "AccountDeferral", refId: d2.id, reversalOfId: { not: null } } });
    chk("D1.2", "ยกเลิกซ้อนสองคำขอ: สำเร็จหนึ่ง อีกคำขอ 'ยกเลิกไปแล้ว' · กลับรายการครั้งเดียว (ตั้ง + รับรู้ 2 งวด = 3 ใบกลับ)", [c1, c2].filter((x: Any) => x.ok).length === 1 && [c1, c2].some((x: Any) => x.ok === false && /ยกเลิกไปแล้ว/.test(x.reason)) && revs === 3, { c1, c2, revs });
  }

  // ═══ R — autoMatch ในธุรกรรม ═══
  if (on("R")) {
    console.log("\nR กระทบยอด autoMatch: ไม่ทับการจับคู่มือที่เกิดระหว่างคำนวณ:");
    const acc: Any = await import("@/lib/modules/account/service" as string);
    const RC: Any = await import("@/lib/modules/account/reconcile" as string);
    const iv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: day(M2, 1), dueDate: day(M2, 28), vatMode: "NONE", lines: [{ description: "บริการดำน้ำ", qty: 1, unitPrice: 107_000, vatRateBp: 0 }] });
    await acc.issueDocument(tid, SYS, iv.id);
    const pr = await acc.recordPayment(tid, SYS, iv.id, { amount: 107_000, paidAt: day(M2, 5), channel: "TRANSFER", financeAccountId: bank.id });
    if (!pr.ok) throw new Error(`pay ${pr.reason}`);
    const pay = await P.accountDocumentPayment.findFirst({ where: { documentId: iv.id, voidedAt: null } });
    const je = await P.accountJournalEntry.findFirst({ where: { systemId: SYS, refType: "AccountDocumentPayment", refId: pay.id }, include: { lines: true } });
    const jl = je.lines.find((l: Any) => l.accountId === bank.ledgerAccountId && l.debit === 107_000);
    const [y, m] = M2.split("-");
    const CSV = ["Booked,Memo,Code,Minus,Plus,Remain", `05/${m}/${y},รับโอน 1,,,"1,070.00",`, `05/${m}/${y},รับโอน 2,,,"1,070.00",`].join("\n");
    await RC.saveMapping(ctx, bank.id, { date: "Booked", description: "Memo", ref: "Code", debit: "Minus", credit: "Plus", balance: "Remain" }, owner.id);
    const imp = await RC.importStatement(ctx, { financeId: bank.id, periodKey: M2, source: "GENERIC", fileName: "fin.csv", text: CSV, userId: owner.id, useMapping: true });
    const lines = await P.accountBankStatementLine.findMany({ where: { statementId: imp.statementId }, orderBy: { seq: "asc" } });
    const [L1, L2] = lines;
    // ผู้ถือ (แทน manualMatch ที่เกิด "ระหว่าง" autoMatch อ่านกับเขียน): ล็อกหัวรายการ + แถว L1 ให้ autoMatch อ่านเสร็จแล้วรอที่จุดเขียนแรก
    //   (ทางใหม่ = ล็อกหัวรายการ · ทางเดิม = อัปเดต L1) จากนั้นจับคู่มือ L2 ↔ บรรทัดบัญชีเดียวกันแล้ว commit ⇒ autoMatch เขียนด้วยข้อมูลที่อ่านไว้ก่อน
    let autoRes: Any = null;
    let autoP: Promise<unknown> | null = null;
    await P.$transaction(
      async (tx: Any) => {
        await tx.$queryRaw`SELECT "id" FROM "AccountBankStatement" WHERE "id" = ${imp.statementId} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "AccountBankStatementLine" WHERE "id" = ${L1.id} FOR UPDATE`;
        autoP = RC.autoMatch(ctx, imp.statementId, owner.id).then(
          (r: Any) => (autoRes = r),
          (e: unknown) => (autoRes = { threw: e instanceof Error ? e.message.slice(-200) : String(e) }),
        );
        await sleep(3000);
        await tx.accountJournalLine.updateMany({ where: { id: jl.id, reconciledAt: null }, data: { reconciledAt: new Date(), reconciledStatementLineId: L2.id } });
        await tx.accountBankStatementLine.updateMany({ where: { id: L2.id }, data: { status: "MATCHED", matchedLineId: jl.id, matchedEntryId: je.id, matchedAt: new Date() } });
      },
      { timeout: 20_000 },
    );
    await autoP;
    chk("R1.0", "autoMatch ไม่ล้ม (เดิม: ชน unique financeId+matchedLineId = error ทั้งรอบ)", autoRes?.ok === true, autoRes);
    const after = await P.accountBankStatementLine.findMany({ where: { statementId: imp.statementId }, orderBy: { seq: "asc" }, select: { id: true, status: true, matchedLineId: true } });
    const jlAfter = await P.accountJournalLine.findUnique({ where: { id: jl.id }, select: { reconciledStatementLineId: true } });
    const onJ = after.filter((l: Any) => l.status === "MATCHED" && l.matchedLineId === jl.id);
    chk("R1.1", "จับคู่มือ L2 ระหว่าง autoMatch คำนวณ: ไม่มีสองแถวจับคู่บรรทัดบัญชีเดียวกัน · แถวที่จับคู่ = เจ้าของบรรทัดบัญชีจริง (L2)", onJ.length === 1 && onJ[0].id === L2.id && jlAfter?.reconciledStatementLineId === L2.id, { autoRes, after, jlAfter });
    chk("R1.2", "การจับคู่มือของ L2 ไม่ถูก autoMatch ทับเป็นรอจับคู่ · L1 ไม่ชี้บรรทัดที่ถูกจองแล้ว", after[1].status === "MATCHED" && after[0].matchedLineId !== jl.id, after);
  }

  // ═══ C — ใบแจ้งหนี้อัตโนมัติจาก CRM ═══
  if (on("C")) {
    console.log("\nC ใบแจ้งหนี้จาก CRM: เรียกพร้อมกัน = ใบเดียว · กุญแจอ้างอิงเขียนพร้อมการสร้าง:");
    const sysSvc: Any = await import("@/lib/modules/system/service" as string);
    const facade: Any = await import("@/lib/modules/account/index" as string);
    const crm = await sysSvc.createSystem(tid, "CRM", "CRM QC FIN");
    await P.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "CRM", linkedId: crm.id } });
    const mk = (refId: string) => facade.createExternalInvoice({ tenantId: tid, sourceSystemId: crm.id, sourceKind: "CRM", refType: "CrmDeal", refId, title: "ดีลทดสอบ", valueSatang: 250_000, customer: { name: "ลูกค้า CRM FIN" } });
    const results = await Promise.all([mk("deal-fin-1"), mk("deal-fin-1"), mk("deal-fin-1")]);
    const docs = await P.accountDocument.findMany({ where: { systemId: SYS, docType: "INVOICE", refType: "CrmDeal", refId: "deal-fin-1" }, select: { id: true } });
    const allIds = await P.accountDocument.count({ where: { systemId: SYS, docType: "INVOICE", lines: { some: { description: { contains: "ดีลทดสอบ" } } } } });
    chk("C1.1", "เรียกพร้อมกัน 3 ครั้ง (กุญแจดีลเดียว): ได้ใบแจ้งหนี้ใบเดียว · ทุกคำตอบชี้ใบเดียวกัน · ไม่มีร่างเกิน", docs.length === 1 && allIds === 1 && results.every((r: Any) => r.ok && r.docId === docs[0]?.id) && results.filter((r: Any) => r.created).length === 1, { docs: docs.length, allIds, results });
    const again = await mk("deal-fin-1");
    chk("C1.2", "เรียกซ้ำภายหลัง = ใบเดิม (created:false)", again.ok && again.docId === docs[0]?.id && again.created === false, again);
  }
} catch (e) {
  findings.push(`CRASH ${e instanceof Error ? e.stack : String(e)}`);
  console.log("💥", e);
} finally {
  if (prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1");
}
console.log(`\nผ่าน ${passed} · ตก ${findings.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: passed + findings.length, passed, findings })}`);
process.exit(findings.length ? 1 : 0);
