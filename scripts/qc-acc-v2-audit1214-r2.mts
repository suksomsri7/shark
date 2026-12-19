// QC audit 1214 รอบ 2 (C) — ของค้างเรื่องเงิน/ความสอดคล้อง · ร้านทิ้ง (setupWhtShop) ลบตอนจบ · KEEP=1 = เก็บไว้ดูหน้าจอ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-r2.mts
//   C1 กลับรายการใบขาย/ตัดจำหน่ายสินทรัพย์ที่สมุด ⇒ ทะเบียนถอยการจำหน่าย (ใบใหม่ผูก ref · ใบเก่าจับจากบันทึก)
//   C2 ปฏิทินเงิน "คาดว่าจะได้รับ" + "พ้นกำหนด" หักใบลดหนี้
//   C3 กล่องเงินสำรองจ่าย "เติมล่าสุด" ไม่นับโอนที่ใบสำคัญถูกกลับรายการ
//   C4 ใบเสร็จร่างที่ถูกยกเลิกตามใบแจ้งหนี้ ไม่ส่ง event voided · ใบที่ผู้ใช้ยกเลิกเอง (ร่าง) ยังส่ง
//   C5 ผูกบัญชีอัตโนมัติผิดหมวด = คำเตือน + ต้องยืนยัน (server) · REST 409 → ยืนยันแล้วผ่าน
//   C6 คีย์ API ตายตามสิทธิ์ปัจจุบันของผู้ออก (ทุกคำขอ) + รายการคีย์ที่กว้างกว่าผู้ออก
//   C7 JV มือ: คีย์ส่งฟอร์มซ้ำ = ใบเดิม (ตรวจก่อนอัปโหลดไฟล์) · REST Idempotency-Key ⇒ คีย์ในฐาน (ส่งซ้ำหลังการจองหมดอายุ = ใบเดิม)
//   C9 ส่งเอกสาร: อีเมลที่ไม่ใช่ของผู้ติดต่อต้องยืนยัน · เพดานต่อผู้ส่ง · IP จาก proxy ที่เชื่อถือได้ · ลงบัญชีตลาดออนไลน์ต้องมี reconcile
//   C10 ปุ่ม "สร้างรอบตอนนี้" กับตัวรันใช้ตัวตัดสินเดียวกัน (นาฬิกาบัญชี + สร้างล่วงหน้า)
import { readFileSync } from "node:fs";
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
    findings.push(`[${id}] ${name} — ${typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 400)}`);
    console.log(`  ❌ [${id}] ${name} — ${typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 400)}`);
  }
};
console.log(`\n===== QC audit 1214 รอบ 2 (C) =====\n🗄️  DB QC: ${host}\n`);

let tid = "";
let prismaRef: Any = null;
try {
  const shop = await F.setupWhtShop("QC audit1214 r2 C", "qc-a1214r2c");
  const { prisma, SYS, ctx, owner, bank, cust, day } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const asset: Any = await import("@/lib/modules/account/asset" as string);
  const jv: Any = await import("@/lib/modules/account/journal-v2" as string);
  const fin: Any = await import("@/lib/modules/account/finance" as string);
  const coa: Any = await import("@/lib/modules/account/coa" as string);
  const led = async (code: string) => (await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code }, select: { id: true } })).id as string;
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const today = new Date();

  // ═══ C1 ═══
  console.log("C1 กลับรายการใบจำหน่ายสินทรัพย์ที่สมุด:");
  {
    const reg = await asset.registerAsset(ctx, { name: "เครื่องอัดอากาศ C1", category: null, acquiredDate: day(ym, 1), startDepDate: day(ym, 1), cost: 1_200_000, salvageValue: 100, usefulLifeMonths: 60, assetAccountId: await led("1610"), accumAccountId: await led("1619"), expenseAccountId: await led("6800") });
    if (!reg.ok) throw new Error("registerAsset: " + reg.reason);
    const dsp = await asset.disposeAsset(ctx, { assetId: reg.id, mode: "WRITE_OFF", date: today });
    const je = dsp.ok ? await prisma.accountJournalEntry.findUnique({ where: { id: dsp.entryId }, select: { refType: true, refId: true } }) : null;
    chk("C1.1", "ตัดจำหน่ายแล้ว: ใบสำคัญผูก refType AccountFixedAssetDisposal · refId = สินทรัพย์", dsp.ok && je?.refType === "AccountFixedAssetDisposal" && je.refId === reg.id, { dsp, je });
    const rv = await jv.reverseJournalEntry(ctx, dsp.entryId, "บันทึกผิด ทดสอบถอยการจำหน่าย");
    const a1 = await prisma.accountFixedAsset.findUniqueOrThrow({ where: { id: reg.id }, select: { status: true, disposedAt: true, disposalMethod: true, disposalAmount: true } });
    chk("C1.2", "กลับรายการที่สมุดได้ ⇒ ทะเบียนกลับเป็นใช้งาน (ล้างวันที่/วิธี/ยอดจำหน่าย) ในธุรกรรมเดียว", rv.ok && a1.status === "ACTIVE" && a1.disposedAt === null && a1.disposalMethod === null && a1.disposalAmount === null, { rv, a1 });
    const rv2 = await jv.reverseJournalEntry(ctx, dsp.entryId, "กดซ้ำ");
    chk("C1.3", "กลับรายการใบเดิมซ้ำ = ปฏิเสธ", !rv2.ok, rv2);
    const dsp2 = await asset.disposeAsset(ctx, { assetId: reg.id, mode: "SELL", date: today, proceeds: 500_000, financeAccountId: bank.id });
    const je2 = dsp2.ok ? await prisma.accountJournalEntry.findUnique({ where: { id: dsp2.entryId }, select: { idempotencyKey: true } }) : null;
    chk("C1.4", "จำหน่ายใหม่หลังถอย = ได้ (คีย์ใบสำคัญครั้งที่ 2 ไม่ชนครั้งแรก)", dsp2.ok && /DISPOSE:R2/.test(je2?.idempotencyKey ?? ""), { dsp2, je2 });
    // ใบเก่า (ก่อนรอบ 2): JV มือ refId สุ่ม + บันทึก "ตัดจำหน่ายสินทรัพย์ <รหัส> <ชื่อ>" — จำลองด้วย postManualJV ตรง + ตั้งทะเบียนเป็นจำหน่ายวันเดียวกัน
    const reg3 = await asset.registerAsset(ctx, { name: "ตู้เก่า C1", category: null, acquiredDate: day(ym, 1), startDepDate: day(ym, 1), cost: 300_000, salvageValue: 100, usefulLifeMonths: 36, assetAccountId: await led("1610"), accumAccountId: await led("1619"), expenseAccountId: await led("6800") });
    const gl: Any = await import("@/lib/modules/account/gl" as string);
    const legacy = await gl.postManualJV(ctx, { date: today, memo: `ตัดจำหน่ายสินทรัพย์ ${reg3.code} ตู้เก่า C1`, lines: [{ accountId: await led("4900"), debit: 300_000, credit: 0 }, { accountId: await led("1610"), debit: 0, credit: 300_000 }] });
    await prisma.accountFixedAsset.update({ where: { id: reg3.id }, data: { status: "WRITTEN_OFF", disposedAt: today, disposalMethod: "WRITE_OFF", disposalAmount: 0 } });
    const rvL = await jv.reverseJournalEntry(ctx, legacy.entryId, "ใบเก่า ทดสอบ");
    const a3 = await prisma.accountFixedAsset.findUniqueOrThrow({ where: { id: reg3.id }, select: { status: true, disposedAt: true } });
    chk("C1.5", "ใบจำหน่ายรุ่นเก่า (JV มือ) กลับที่สมุด ⇒ ทะเบียนถอยด้วย (จับจากบันทึก + วันที่จำหน่าย)", rvL.ok && a3.status === "ACTIVE" && a3.disposedAt === null, { rvL, a3 });
    const plain = await gl.postManualJV(ctx, { date: today, memo: "ปรับปรุงทั่วไป", lines: [{ accountId: await led("6900"), debit: 1000, credit: 0 }, { accountId: await led("1000"), debit: 0, credit: 1000 }] });
    const rvP = await jv.reverseJournalEntry(ctx, plain.entryId, "JV มือทั่วไป");
    chk("C1.6", "positive control: JV มือทั่วไปกลับได้เหมือนเดิม (ไม่แตะทะเบียน)", rvP.ok, rvP);
  }

  // ═══ C2 ═══
  console.log("\nC2 ปฏิทินเงิน หักใบลดหนี้:");
  {
    const dash: Any = await import("@/lib/modules/account/dashboard" as string);
    const due = day(ym, 25);
    const before = await dash.cashCalendar(ctx, ym, { now: day(ym, 28) });
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: day(ym, 2), dueDate: due, vatMode: "EXCLUDE", lines: [{ description: "ค่าบริการ C2", qty: 1, unitPrice: 1_000_000, vatRateBp: 700 }], createdById: owner.id });
    const iss = await acc.issueDocument(tid, SYS, inv.id);
    const mid = await dash.cashCalendar(ctx, ym, { now: day(ym, 28) });
    const cn = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "CREDIT_NOTE", contactId: cust.id, sourceDocId: inv.id, issueDate: day(ym, 3), vatMode: "EXCLUDE", lines: [{ description: "ลดราคา", qty: 1, unitPrice: 200_000, vatRateBp: 700 }], adjustReason: "ลดราคาให้ลูกค้า", createdById: owner.id } as never);
    const cnIss = await acc.issueDocument(tid, SYS, cn.id);
    const after = await dash.cashCalendar(ctx, ym, { now: day(ym, 28) });
    const dayRow = (c: Any) => c.days.find((d: Any) => d.date === `${ym}-25`);
    chk("C2.1", "ก่อนใบลดหนี้: คาดว่าจะได้รับ +1,070,000 (ใบแจ้งหนี้เต็ม)", iss.ok && mid.tiles.expectedIn.amount - before.tiles.expectedIn.amount === 1_070_000, { b: before.tiles.expectedIn, m: mid.tiles.expectedIn });
    chk("C2.2", "หลังใบลดหนี้ 214,000: คาดว่าจะได้รับ = 856,000 (ไทล์ + วันที่ครบกำหนด)", cnIss.ok && after.tiles.expectedIn.amount - before.tiles.expectedIn.amount === 856_000 && (dayRow(after)?.expectedIn ?? 0) - (dayRow(before)?.expectedIn ?? 0) === 856_000, { a: after.tiles.expectedIn, d: dayRow(after) });
    chk("C2.3", "พ้นกำหนด (ลูกหนี้) หักใบลดหนี้ด้วย = 856,000", after.tiles.overdueReceivable.amount - before.tiles.overdueReceivable.amount === 856_000, { a: after.tiles.overdueReceivable, b: before.tiles.overdueReceivable });
  }

  // ═══ C3 ═══
  console.log("\nC3 เงินสำรองจ่าย เติมล่าสุด:");
  {
    const fo: Any = await import("@/lib/modules/account/finance-overview" as string);
    const box = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "PETTY_CASH", name: "กล่องหน้าร้าน C3" });
    if (!box.ok) throw new Error("petty: " + box.reason);
    await fin.transferBetweenFinance(tid, SYS, { transferId: "c3-a", fromId: bank.id, toId: box.id, amount: 300_000, date: day(ym, 5), createdById: owner.id });
    await fin.transferBetweenFinance(tid, SYS, { transferId: "c3-b", fromId: bank.id, toId: box.id, amount: 500_000, date: day(ym, 9), createdById: owner.id });
    const row1 = (await fo.pettyCashList(ctx)).find((r: Any) => r.id === box.id);
    chk("C3.1", "เติมล่าสุด = โอน 500,000 วันที่ 9", row1?.lastTopUpAmountSatang === 500_000, row1);
    const tb = await prisma.accountFinanceTransfer.findFirstOrThrow({ where: { systemId: SYS, toId: box.id, amountSatang: 500_000 }, select: { entryId: true } });
    const rv = await jv.reverseJournalEntry(ctx, tb.entryId, "โอนผิดกล่อง");
    const row2 = (await fo.pettyCashList(ctx)).find((r: Any) => r.id === box.id);
    chk("C3.2", "กลับรายการโอน 500,000 ⇒ เติมล่าสุด = 300,000 วันที่ 5 (ไม่นับโอนที่กลับแล้ว)", rv.ok && row2?.lastTopUpAmountSatang === 300_000, { rv, row2 });
  }

  // ═══ C4 ═══
  console.log("\nC4 event ยกเลิกของใบเสร็จร่างที่ยกเลิกตาม:");
  {
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: day(ym, 4), dueDate: day(ym, 20), vatMode: "EXCLUDE", lines: [{ description: "C4", qty: 1, unitPrice: 100_000, vatRateBp: 700 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, inv.id);
    const cv = await acc.convertDocument(tid, SYS, inv.id, "RECEIPT", owner.id);
    const re = cv.ok ? await prisma.accountDocument.findUniqueOrThrow({ where: { id: cv.newId }, select: { status: true } }) : null;
    const vd = await acc.voidDocument(tid, SYS, inv.id, "ยกเลิกทดสอบ C4");
    const reAfter = cv.ok ? await prisma.accountDocument.findUniqueOrThrow({ where: { id: cv.newId }, select: { status: true } }) : null;
    const ev = async (id: string) => prisma.outboxEvent.count({ where: { tenantId: tid, idempotencyKey: `account.document.voided#${id}` } });
    chk("C4.1", "ใบเสร็จร่างที่แปลงจากใบแจ้งหนี้ ถูกยกเลิกตาม (CANCELLED) แต่ไม่มี event voided", re?.status === "DRAFT" && vd.ok && reAfter?.status === "CANCELLED" && (await ev(cv.newId)) === 0, { re, vd, reAfter, ev: cv.ok ? await ev(cv.newId) : null });
    chk("C4.2", "positive control: ใบแจ้งหนี้ที่ผู้ใช้ยกเลิกเองส่ง event voided", (await ev(inv.id)) === 1, await ev(inv.id));
    const dr = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, issueDate: day(ym, 4), vatMode: "EXCLUDE", lines: [{ description: "C4 ร่าง", qty: 1, unitPrice: 10_000, vatRateBp: 700 }], createdById: owner.id });
    await acc.voidDocument(tid, SYS, dr.id, "ผู้ใช้ยกเลิกร่างเอง");
    chk("C4.3", "ร่างที่ผู้ใช้ยกเลิกเอง (ไม่ใช่ยกเลิกตาม) ยังส่ง event เหมือนเดิม", (await ev(dr.id)) === 1, await ev(dr.id));
  }

  // ═══ C5 ═══
  console.log("\nC5 ผูกบัญชีอัตโนมัติผิดหมวด:");
  {
    const cashLedger = (await prisma.accountFinance.findFirstOrThrow({ where: { id: bank.id }, select: { ledgerAccountId: true } })).ledgerAccountId as string;
    const arBefore = (await prisma.accountMapping.findFirstOrThrow({ where: { systemId: SYS, key: "AR" }, select: { accountId: true } })).accountId;
    const r1 = await coa.setMapping(ctx, "AR", cashLedger);
    const arMid = (await prisma.accountMapping.findFirstOrThrow({ where: { systemId: SYS, key: "AR" }, select: { accountId: true } })).accountId;
    chk("C5.1", "ลูกหนี้ → บัญชีธนาคาร (ช่องทางเงิน) = ยังไม่บันทึก + คำเตือนให้ยืนยัน", !r1.ok && r1.needsAck === true && /ช่องทางเงิน/.test(r1.warning ?? "") && arMid === arBefore, r1);
    const r2 = await coa.setMapping(ctx, "AP", await led("6900"));
    chk("C5.2", "เจ้าหนี้ → บัญชีค่าใช้จ่าย = เตือนหมวด (หนี้สิน vs ค่าใช้จ่าย)", !r2.ok && r2.needsAck === true && /หมวดหนี้สิน/.test(r2.warning ?? ""), r2);
    const r3 = await coa.setMapping(ctx, "AR", cashLedger, { acknowledgeTypeMismatch: true });
    const arAfter = (await prisma.accountMapping.findFirstOrThrow({ where: { systemId: SYS, key: "AR" }, select: { accountId: true } })).accountId;
    chk("C5.3", "ยืนยันแล้ว = บันทึกได้ (เตือน ไม่บล็อก)", r3.ok && arAfter === cashLedger, r3);
    await coa.setMapping(ctx, "AR", arBefore);
    const r4 = await coa.setMapping(ctx, "INCOME_DEFAULT", await led("4000"));
    chk("C5.4", "positive control: รายได้ → บัญชีรายได้อื่น = ไม่เตือน บันทึกเลย", r4.ok === true, r4);
    chk("C5.5", "ตัวตัดสินบริสุทธิ์: ลูกหนี้→เงินสด (ผูกช่องทาง/หัวหมวด 1000 แบบ G1) เตือน · เงินสด→บัญชีไม่ใช่ช่องทางเงิน เตือน · ค่าใช้จ่าย→ต้นทุนขาย ไม่เตือน", !!coa.mappingTypeWarning("AR", { code: "1000", name: "เงินสด", type: "ASSET", isMoney: true }, "ASSET") && !!coa.mappingTypeWarning("CASH", { code: "1100", name: "ลูกหนี้", type: "ASSET", isMoney: false }, "ASSET") && coa.mappingTypeWarning("EXPENSE_DEFAULT", { code: "5000", name: "ซื้อ", type: "COGS", isMoney: false }, "EXPENSE") === null && !!coa.mappingTypeWarning("AR", { code: "1000", name: "เงินสด (หัวหมวด ไม่ผูกช่องทาง)", type: "ASSET", isMoney: false }, "ASSET") && coa.mappingTypeWarning("CHEQUE_IN_TRANSIT", { code: "1040", name: "เช็ครับ", type: "ASSET", isMoney: false }, "ASSET") === null);
    const pageSrc = readFileSync("src/app/app/sys/[id]/account/accounts/mapping/page.tsx", "utf8");
    chk("C5.6", "หน้าผูกบัญชี: คำเตือนใต้แถว + ปุ่มยืนยัน (ackTypeMismatch=1)", pageSrc.includes('name="ackTypeMismatch" value="1"') && pageSrc.includes("mapping-warn-"));
  }

  // ═══ C6 ═══
  console.log("\nC6 คีย์ API ตายตามสิทธิ์ผู้ออก:");
  {
    const access: Any = await import("@/lib/modules/account/access" as string);
    const ak: Any = await import("@/lib/api-keys/service" as string);
    const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
    const u = await prisma.user.create({ data: { email: `c6-${Date.now()}@qc.local`, name: "ผู้ออกคีย์ C6" } });
    const m = await prisma.membership.create({ data: { userId: u.id, tenantId: tid, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date(), permissions: { "account.doc.view": true, "account.report.view": true } } });
    const k = await ak.createApiKey({ tenantId: tid }, "C6 key", { scopes: ["account.doc.view", "account.report.view"], systemId: SYS, createdById: u.id });
    const call = async (key: string) => {
      const req = new Request("http://x/api/v1/account/documents?pageSize=1", { headers: { authorization: `Bearer ${key}` } });
      const res = await route.GET(req, { params: Promise.resolve({ path: ["documents"] }) });
      return res.status as number;
    };
    chk("C6.1", "ผู้ออกยังมีสิทธิ์ครอบ ⇒ คีย์ใช้ได้ (200)", (await call(k.rawKey)) === 200);
    await prisma.membership.update({ where: { id: m.id }, data: { permissions: { "account.report.view": true } } });
    chk("C6.2", "ผู้ออกถูกถอด doc.view ⇒ คีย์ที่ถือ doc.view ใช้ไม่ได้ทุกคำขอ (403)", (await call(k.rawKey)) === 403);
    const wider = await access.accountKeysWiderThanCreator(tid, [{ id: k.id, scopes: ["account.doc.view", "account.report.view"], revokedAt: null }]);
    chk("C6.3", "รายการคีย์กว้างกว่าผู้ออก (หน้าการเชื่อมต่อ) มีคีย์นี้ พร้อมเหตุผลไทย", wider.has(k.id) && /กว้างกว่า/.test(wider.get(k.id) ?? ""), [...wider.entries()]);
    await prisma.membership.update({ where: { id: m.id }, data: { permissions: { "account.doc.view": true, "account.report.view": true } } });
    chk("C6.4", "คืนสิทธิ์ ⇒ คีย์กลับมาใช้ได้ (ตรวจสด)", (await call(k.rawKey)) === 200);
    await prisma.membership.delete({ where: { id: m.id } });
    chk("C6.5", "ผู้ออกออกจากร้าน ⇒ 403", (await call(k.rawKey)) === 403);
    const kOwner = await ak.createApiKey({ tenantId: tid }, "C6 owner key", { scopes: ["account.doc.view"], systemId: SYS, createdById: owner.id });
    chk("C6.6", "positive control: คีย์ของเจ้าของร้านใช้ได้", (await call(kOwner.rawKey)) === 200);
  }

  // ═══ C7 ═══
  console.log("\nC7 JV มือ: กันซ้ำ:");
  {
    const lines = [{ accountId: await led("6900"), debit: 12_300, credit: 0 }, { accountId: await led("1000"), debit: 0, credit: 12_300 }];
    const a = await jv.createManualEntry(ctx, { dateKey: `${ym}-10`, memo: "C7 กดซ้ำ", lines, postedById: owner.id, approvedById: owner.id, submitKey: "c7submitkey0001" });
    const pre = await jv.manualEntryBySubmitKey(ctx, "c7submitkey0001");
    const b = await jv.createManualEntry(ctx, { dateKey: `${ym}-10`, memo: "C7 กดซ้ำ", lines, postedById: owner.id, approvedById: owner.id, submitKey: "c7submitkey0001" });
    chk("C7.1", "คีย์ส่งฟอร์มเดียวกัน: ใบที่สอง = ใบเดิม · ตัวหาก่อนอัปโหลดเจอใบเดิม", a.ok && b.ok && b.duplicate === true && b.entryId === a.entryId && pre?.id === a.entryId, { a, b, pre });
    const actSrc = readFileSync("src/app/app/sys/[id]/account/journal/actions.ts", "utf8");
    chk("C7.2", "ฟอร์ม JV ตรวจคีย์ซ้ำก่อนอัปโหลดไฟล์แนบ (ไม่มีไฟล์กำพร้า)", actSrc.indexOf("manualEntryBySubmitKey(ctx") > 0 && actSrc.indexOf("manualEntryBySubmitKey(ctx") < actSrc.indexOf("await uploadJvFiles(fd"));
    const ak: Any = await import("@/lib/api-keys/service" as string);
    const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
    const k = await ak.createApiKey({ tenantId: tid }, "C7 key", { scopes: ["account.journal.adjust", "account.journal.view"], systemId: SYS, createdById: owner.id });
    const body = { date: `${ym}-11`, memo: "C7 REST", lines: [{ accountId: await led("6900"), debitSatang: 4_500, creditSatang: 0 }, { accountId: await led("1000"), debitSatang: 0, creditSatang: 4_500 }] };
    const post = async () => {
      const req = new Request("http://x/api/v1/account/journal", { method: "POST", headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", "idempotency-key": "c7-rest-0001" }, body: JSON.stringify(body) });
      const res = await route.POST(req, { params: Promise.resolve({ path: ["journal"] }) });
      return { status: res.status as number, body: await res.json() };
    };
    const p1 = await post();
    await prisma.apiIdempotency.deleteMany({ where: { keyId: k.id } }); // จำลองการจอง 24 ชม. หมดอายุ (หรือ "ไม่รู้ผล")
    const p2 = await post();
    const n = await prisma.accountJournalEntry.count({ where: { systemId: SYS, memo: "C7 REST", reversalOfId: null } });
    chk("C7.3", "REST: Idempotency-Key เดิม ส่งซ้ำหลังการจองหมดอายุ = ใบเดิม (ลงบัญชีครั้งเดียว)", p1.status < 300 && p2.status < 300 && p1.body?.data?.id === p2.body?.data?.id && n === 1, { s: [p1.status, p2.status], ids: [p1.body?.data?.id, p2.body?.data?.id], n, e: p1.body?.error });
  }

  // ═══ C9 ═══
  console.log("\nC9 ส่งเอกสาร · IP · ตลาดออนไลน์:");
  {
    const ds: Any = await import("@/lib/modules/account/doc-send" as string);
    const rl: Any = await import("@/lib/modules/account/rate-limit" as string);
    await prisma.accountContact.update({ where: { id: cust.id }, data: { email: "buyer@cust.example" } });
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, issueDate: day(ym, 6), dueDate: day(ym, 26), vatMode: "EXCLUDE", lines: [{ description: "C9", qty: 1, unitPrice: 50_000, vatRateBp: 700 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, inv.id);
    const s1 = await ds.sendDocToCustomer(ctx, inv.id, { channel: "EMAIL", purpose: "DOCUMENT", to: "someone@else.example", actorId: owner.id }, "http://x");
    chk("C9.1", "อีเมลที่ไม่ใช่ของผู้ติดต่อ (ไม่ยืนยัน) = ปฏิเสธ ไม่สร้างแถวส่ง", !s1.ok && s1.needsRecipientConfirm === true && (await prisma.accountDocSend.count({ where: { documentId: inv.id } })) === 0, s1);
    const s2 = await ds.sendDocToCustomer(ctx, inv.id, { channel: "EMAIL", purpose: "DOCUMENT", to: "BUYER@cust.example", actorId: owner.id }, "http://x");
    chk("C9.2", "อีเมลของผู้ติดต่อ (ตัวพิมพ์ต่างได้) = ผ่านด่านผู้รับ", s2.ok || !/ไม่ใช่อีเมลที่บันทึกไว้/.test(s2.reason ?? ""), s2);
    const s3 = await ds.sendDocToCustomer(ctx, inv.id, { channel: "EMAIL", purpose: "DOCUMENT", to: "someone@else.example", actorId: owner.id, confirmNewRecipient: true }, "http://x");
    chk("C9.3", "ยืนยันที่อยู่ใหม่แล้ว = ผ่านด่านผู้รับ", s3.ok || !/ไม่ใช่อีเมลที่บันทึกไว้/.test(s3.reason ?? ""), s3);
    const { checkRateLimitDb } = await import("@/lib/core/rate-limit-db");
    const u2 = `c9-${Date.now()}`;
    for (let i = 0; i < ds.DOC_SEND_LIMITS.perUser.limit; i++) await checkRateLimitDb(`docsend:u:${tid}:${u2}`, ds.DOC_SEND_LIMITS.perUser);
    const before = await prisma.accountDocSend.count({ where: { documentId: inv.id } });
    const s4 = await ds.sendDocToCustomer(ctx, inv.id, { channel: "EMAIL", purpose: "DOCUMENT", actorId: u2 }, "http://x");
    chk("C9.4", `ผู้ส่งครบเพดาน ${ds.DOC_SEND_LIMITS.perUser.limit} ครั้ง/ชม. ⇒ ปฏิเสธ ไม่สร้างแถวส่ง`, !s4.ok && /เพดาน/.test(s4.reason) && (await prisma.accountDocSend.count({ where: { documentId: inv.id } })) === before, s4);
    const h = (o: Record<string, string>) => new Headers(o);
    chk("C9.5", "IP: x-real-ip (proxy) ชนะ x-forwarded-for ที่ผู้เรียกปลอมใส่เอง · ไม่มี x-real-ip = x-vercel-forwarded-for · ไม่มีอะไรเลย = unknown", rl.trustedClientIp(h({ "x-forwarded-for": "6.6.6.6, 1.2.3.4", "x-real-ip": "1.2.3.4" })) === "1.2.3.4" && rl.trustedClientIp(h({ "x-forwarded-for": "6.6.6.6", "x-vercel-forwarded-for": "5.5.5.5" })) === "5.5.5.5" && rl.trustedClientIp(h({})) === "unknown");
    const t6b = readFileSync("src/lib/modules/account/t6b-actions.ts", "utf8");
    chk("C9.6", "ลง/กลับบัญชีตลาดออนไลน์ (หน้าจอ) ต้องมี account.reconcile เพิ่ม", /postMarketplaceAction[\s\S]*?assertAccountCan\(auth, "account\.reconcile"\)/.test(t6b) && /voidMarketplaceAction[\s\S]*?assertAccountCan\(auth, "account\.reconcile"\)/.test(t6b));
    const ak: Any = await import("@/lib/api-keys/service" as string);
    const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
    const kImp = await ak.createApiKey({ tenantId: tid }, "C9 import", { scopes: ["account.import"], systemId: SYS, createdById: owner.id });
    const req = new Request("http://x/api/v1/account/marketplace/imports/xyz/post", { method: "POST", headers: { authorization: `Bearer ${kImp.rawKey}`, "content-type": "application/json", "idempotency-key": "c9-mkt" }, body: "{}" });
    const ops: Any = await import("@/lib/modules/account/api/registry" as string);
    const postOp = ops.ACCOUNT_OPS.find((o: Any) => o.id === "marketplace.post");
    const segs = postOp.path.replace("{id}", "xyz").split("/").filter(Boolean);
    const res = await route.POST(new Request(`http://x/api/v1/account/${segs.join("/")}`, { method: "POST", headers: req.headers, body: "{}" }), { params: Promise.resolve({ path: segs }) });
    chk("C9.7", "REST marketplace.post ด้วยคีย์ที่มีแค่ account.import → 403", res.status === 403, res.status);
  }

  // ═══ C10 ═══
  console.log("\nC10 ถึงรอบเอกสารประจำ:");
  {
    const rs: Any = await import("@/lib/modules/account/recurring-shared" as string);
    const now = new Date("2026-09-30T05:00:00Z");
    chk("C10.1", "รอบถัดไป 3 ต.ค. สร้างล่วงหน้า 5 วัน ⇒ ถึงรอบแล้ว ณ 30 ก.ย. (ปุ่มเปิด = ตัวรันสร้าง)", rs.recurringRuleDue({ nextRunAt: new Date("2026-10-03T05:00:00Z"), leadDays: 5 }, now) === true);
    chk("C10.2", "รอบถัดไป 3 ต.ค. ไม่สร้างล่วงหน้า ⇒ ยังไม่ถึง", rs.recurringRuleDue({ nextRunAt: new Date("2026-10-03T05:00:00Z"), leadDays: 0 }, now) === false);
    const page = readFileSync("src/lib/modules/account/recurring-page.tsx", "utf8");
    const svc = readFileSync("src/lib/modules/account/service.ts", "utf8");
    chk("C10.3", "หน้ารายการใช้ recurringRuleDue(accountNow) · ตัวรันใช้ recurringRuleDue ตัวเดียวกัน (ไม่มี Date.now ในหน้า)", page.includes("recurringRuleDue(rule, nowAcc)") && !/rule\.nextRunAt\)\.getTime\(\) <= Date\.now\(\)/.test(page) && svc.includes("if (!recurringRuleDue(rule, now)) continue;"));
  }
} catch (e) {
  findings.push(`เกิดข้อผิดพลาด: ${(e as Error).stack ?? e}`);
  console.log("  ❌ " + ((e as Error).stack ?? e));
} finally {
  if (tid && prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1").catch((e: Error) => console.log("  (ลบร้านทิ้งไม่หมด: " + e.message.slice(0, 160) + ")"));
  if (prismaRef) await prismaRef.$disconnect();
}
console.log(`\n${findings.length === 0 ? "✅" : "❌"} ผ่าน ${passed} ข้อ · พบปัญหา ${findings.length} ข้อ`);
if (findings.length) {
  for (const f of findings) console.log("   - " + f);
  process.exit(1);
}
