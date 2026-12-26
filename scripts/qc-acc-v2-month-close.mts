// QC — ACC T7.4 เลขาปิดเดือน (ledger/wo-notes/T7.4.md) · ไม่มีโมเดลจริง
//   เดือนที่รู้คำตอบ (เดือนก่อนหน้าของวันนี้) → สถานะทุกขั้นตามเฉลยที่คิดมือ · ชุดข้อเสนอเรียงขั้น (ปิดงวดท้ายสุด)
//   เตรียมซ้ำ = ชุดเดิม · ปฏิเสธทั้งชุด = สมุดไม่เปลี่ยน · ยืนยันทั้งชุด (สองชั้น) = ลงบัญชีตรงตามเฉลยพอดี แล้วงวดปิด
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`);
};
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
let tid = "";
const bkkYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
const ym0 = bkkYmd(new Date()).slice(0, 7);
const prev = (ym: string) => { const [y, m] = ym.split("-").map(Number) as [number, number]; return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };
const P = prev(ym0); // เดือนที่จะปิด
const at = (d: number) => new Date(`${P}-${String(d).padStart(2, "0")}T10:00:00+07:00`);
const ymd = (d: number) => `${P}-${String(d).padStart(2, "0")}`;

try {
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const MC: Any = await import("@/lib/modules/account/month-close" as string);
  const aops: Any = await import("@/lib/ai/account-ops" as string);
  const tools: Any = await import("@/lib/ai/tools" as string);
  const proposals: Any = await import("@/lib/ai/proposals" as string);
  const owner2: Any = await import("@/lib/ai/conversation-owner" as string);
  const shop = await F.setupWhtShop("QC T7.4 ปิดเดือน", "qc-t74");
  tid = shop.tid;
  const SYS = shop.SYS as string;
  const ctx = { tenantId: tid, systemId: SYS };
  const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  let n = 0;
  const op = async (tool: string, args: Any, ackCodes: string[] = []) => {
    const o = await aops.runAccountTool(tid, tool, args, { viewer: ownerM, askerUserId: shop.owner.id });
    if (o.mode !== "propose") throw new Error(`${tool}: ${JSON.stringify(o).slice(0, 300)}`);
    return aops.dispatchAccountKind(ownerM, tid, `mc-${++n}`, o.kind, o.payload, shop.owner.id, undefined, { ackCodes });
  };
  const ACK = ["TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "BUYER_TAX_ID_MISSING", "JV_DESCRIPTION_MISSING", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID"];
  const ledger = async (code: string) => (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code }, select: { id: true } }))!.id as string;

  // ── เดือน P (เฉลยคิดมือ) ──
  // ขาย: ใบกำกับภาษี 100,000.00 + VAT 7,000.00 (เงินสด) · ซื้อ: รายจ่าย 50,000.00 + VAT 3,500.00 (ผู้ขายมีเลข · ใช้สิทธิ์) ⇒ ภ.พ.30 ร่าง: ขาย 7,000 · ซื้อ 3,500 · ชำระ 3,500
  const ti = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "TAX_INVOICE", contactId: shop.cust.id, issueDate: at(5), vatMode: "EXCLUDE", vatTiming: "ON_ISSUE", createdById: shop.owner.id, lines: [{ description: "ค่าบริการดำน้ำ", qty: 1, unitPrice: 10_000_000, vatRateBp: 700, lineKind: "SERVICE" }] });
  const tiR = await acc.issueDocument(tid, SYS, ti.id, { ack: { codes: ACK, actorId: shop.owner.id, actorType: "USER", via: "screen" } });
  const exOut: Any = {};
  const exO = await aops.runAccountTool(tid, "account_create_document", { type: "EXPENSE", contactId: shop.vJur.id, issueDate: ymd(7), vatMode: "EXCLUDE", vatPurchaseMode: "CLAIM", lines: [{ description: "ค่าน้ำมันเรือ", qty: 1, unitPriceSatang: 5_000_000, vatRateBp: 700, accountId: shop.expLedger.id }] }, { viewer: ownerM, askerUserId: shop.owner.id });
  await aops.dispatchAccountKind(ownerM, tid, "mc-ex", exO.kind, exO.payload, shop.owner.id, exOut, { ackCodes: ACK });
  await op("account_issue_document", { documentId: exOut.entity?.id }, ACK);
  const exR = { ok: (await prisma.accountDocument.findUnique({ where: { id: exOut.entity?.id ?? "" }, select: { docNo: true } }))?.docNo != null };
  // จ่ายผู้รับเหมาหัก 3% ไม่ออก 50 ทวิ (10,000.00 · หัก 300.00)
  const pv = await shop.payVendor({ vendorId: shop.vJur.id, ym: P, d: 10, base: 1_000_000, wht: 30_000, rateBp: 300, incomeType: null, key: `t74-${tid}` });
  // สินทรัพย์เริ่มคิดค่าเสื่อม 1 ของเดือน: ทุน 6,100.00 ซาก 100.00 อายุ 60 เดือน ⇒ เดือนละ 100.00
  await op("account_register_asset", { name: "คอมเพรสเซอร์", acquiredDate: ymd(1), startDepDate: ymd(1), costSatang: 610_000, salvageValueSatang: 10_000, usefulLifeMonths: 60, assetAccountId: await ledger("1610"), accumAccountId: await ledger("1619"), expenseAccountId: await ledger("6800") });
  // รายได้รับล่วงหน้า 2 เดือนเริ่มเดือน P: 2,000.00 ⇒ งวด P 1,000.00 ยังไม่รับรู้
  await op("account_create_deferral", { description: "คอร์สดำน้ำ 2 เดือน", amount: 200_000, startMonth: P, months: 2, incomeAccountCode: "4030" });
  // JV มือยังไม่อนุมัติ 1 ใบ
  await op("account_post_journal", { date: ymd(20), memo: "โอนค่าธรรมเนียมธนาคาร", lines: [{ accountId: shop.expLedger.id, debitSatang: 5_000, creditSatang: 0 }, { accountId: shop.bank.ledgerAccountId, debitSatang: 0, creditSatang: 5_000 }] }, ACK);
  const jv = await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, memo: "โอนค่าธรรมเนียมธนาคาร" }, select: { id: true } });
  chk("M0", "ตั้งต้น: ใบกำกับ · รายจ่าย · จ่ายหัก ณ ที่จ่าย · สินทรัพย์ · รายได้ล่วงหน้า · JV", tiR.ok && exR.ok && !!pv.paymentId && !!jv, "ครบ", JSON.stringify({ tiR, exR }).slice(0, 200));

  // ═══ M1 สถานะต่อขั้น (เฉลย) ═══
  const s1 = await MC.monthCloseStatus(ctx, P);
  const st = (k: string) => (s1.steps as Any[]).find((x) => x.key === k);
  const exp: Record<string, string> = { BANK_RECON: "NEEDS_ACTION", AUDIT: "NEEDS_ACTION", DEPRECIATION: "NEEDS_ACTION", DEFERRED_REVENUE: "NEEDS_ACTION", RECURRING: "NOT_APPLICABLE", POS: "NOT_APPLICABLE", ADJUSTMENTS: "NEEDS_ACTION", PP30: "NEEDS_ACTION", PND: "NEEDS_ACTION", PERIOD_LOCK: "NEEDS_ACTION" };
  const bad = Object.entries(exp).filter(([k, v]) => st(k)?.state !== v);
  chk("M1.1", "10 ขั้นเรียงลำดับ · สถานะตามเฉลย (ธนาคารยังไม่นำเข้า · ตรวจพบข้อสำคัญ 1 · ค่าเสื่อม · รายได้ล่วงหน้า · ไม่มีเอกสารประจำ/POS · JV · ภ.พ.30 · ภ.ง.ด. · ปิดงวดได้)", bad.length === 0 && (s1.steps as Any[]).map((x) => x.order).join() === "1,2,3,4,5,6,7,8,9,10", JSON.stringify(exp), JSON.stringify(bad.map(([k]) => [k, st(k)?.state, st(k)?.whyTh])));
  chk("M1.2", "ธนาคาร: 1 ช่องทาง · ยังไม่นำเข้า statement 1 · ไม่มีข้อเสนอ (คนต้องนำเข้าเอง)", st("BANK_RECON")?.numbers.channels === 1 && st("BANK_RECON")?.numbers.notImported === 1 && st("BANK_RECON")?.proposals.length === 0, "1/1/0", JSON.stringify(st("BANK_RECON")));
  chk("M1.3", "ตรวจสมุด: ข้อสำคัญมาก 1 (จ่ายหัก ณ ที่จ่ายไม่มี 50 ทวิ)", st("AUDIT")?.numbers.high === 1, "1", JSON.stringify(st("AUDIT")));
  chk("M1.4", "ค่าเสื่อม: 1 รายการ 100.00 บาท → ข้อเสนอ account_run_depreciation งวด P", st("DEPRECIATION")?.numbers.amountSatang === 10_000 && st("DEPRECIATION")?.proposals[0]?.tool === "account_run_depreciation" && st("DEPRECIATION")?.proposals[0]?.args.period === P, "10000", JSON.stringify(st("DEPRECIATION")));
  chk("M1.5", "รายได้รับล่วงหน้า: 1 งวด 1,000.00 → ข้อเสนอรับรู้ถึง P", st("DEFERRED_REVENUE")?.numbers.amountSatang === 100_000 && st("DEFERRED_REVENUE")?.numbers.dueMonths === 1 && st("DEFERRED_REVENUE")?.proposals[0]?.args.upTo === P, "100000", JSON.stringify(st("DEFERRED_REVENUE")));
  chk("M1.6", "ปรับปรุง: JV มือยังไม่อนุมัติ 1 → ข้อเสนออนุมัติ", st("ADJUSTMENTS")?.numbers.unapprovedJv === 1 && st("ADJUSTMENTS")?.proposals[0]?.args.journalId === jv!.id, "1", JSON.stringify(st("ADJUSTMENTS")));
  chk("M1.7", "ภ.พ.30 (ร่างให้นักบัญชี): ขาย 7,000.00 · ซื้อ 3,500.00 · ชำระ 3,500.00 · ไม่มีข้อเสนอทำเครื่องหมายยื่น", st("PP30")?.numbers.outputVatSatang === 700_000 && st("PP30")?.numbers.inputVatSatang === 350_000 && st("PP30")?.numbers.netPayableSatang === 350_000 && st("PP30")?.proposals.length === 0 && /ร่างให้นักบัญชี/.test(st("PP30")?.whyTh), "7000/3500/3500", JSON.stringify(st("PP30")));
  chk("M1.8", "ภ.ง.ด.: 50 ทวิ ขาด 1 → ข้อเสนอออก 50 ทวิ ของการจ่ายนั้น", st("PND")?.numbers.missingCerts === 1 && st("PND")?.proposals[0]?.args.paymentId === pv.paymentId, "1", JSON.stringify(st("PND")));
  chk("M1.9", "ปิดงวด: ไม่ติดข้อบังคับ → ข้อเสนอ account_close_period อยู่ท้ายสุดของชุด · ชุด 5 ใบตามลำดับขั้น", st("PERIOD_LOCK")?.proposals[0]?.tool === "account_close_period" && JSON.stringify(MC.monthClosePack(s1).proposals.map((p: Any) => p.tool)) === JSON.stringify(["account_run_depreciation", "account_recognize_deferrals", "account_approve_journal", "account_issue_wht_cert", "account_close_period"]), "5", JSON.stringify(MC.monthClosePack(s1).proposals.map((p: Any) => p.tool)));
  chk("M1.10", "ถ้อยคำ: ชุดเป็นร่างให้นักบัญชี · ระบบไม่ได้ยื่นแบบกับหน่วยงานใด", /ร่าง/.test(s1.draftNoticeTh) && /ไม่ได้ยื่นแบบ/.test(s1.draftNoticeTh), "มี", s1.draftNoticeTh);

  // ═══ M2 เตรียมชุดผ่านเลขา (สองครั้ง = ชุดเดิม · ไม่แตะสมุด) ═══
  const actor = { kind: "member" as const, tenantId: tid, userId: shop.owner.id, membership: ownerM };
  const conv = await prisma.aiConversation.create({ data: { id: owner2.newConversationId({ tenantId: tid, actor }), tenantId: tid, title: "QC T7.4" } });
  const tctx = { tenantId: tid, actor, conversationId: conv.id };
  const entries0 = await prisma.accountJournalEntry.count({ where: { systemId: SYS } });
  const certs0 = await prisma.accountDocument.count({ where: { systemId: SYS, docType: "WHT_CERT" } });
  const p1 = JSON.parse(await tools.runTool(tctx, "account_month_close_prepare", { period: P }));
  const p2 = JSON.parse(await tools.runTool(tctx, "account_month_close_prepare", { period: P }));
  const rows1 = p1.batchId ? await proposals.listBatchProposals(tid, p1.batchId) : [];
  chk("M2.1", "เตรียมชุด = ข้อเสนอ 5 ใบในชุดเดียว · เตรียมซ้ำ = ชุดเดิม (ไม่มีใบซ้ำ) · สมุดยังไม่เปลี่ยน", rows1.length === 5 && p2.batchId === p1.batchId && (await prisma.aiProposal.count({ where: { tenantId: tid, conversationId: conv.id } })) === 5 && (await prisma.accountJournalEntry.count({ where: { systemId: SYS } })) === entries0, "5", JSON.stringify(p1).slice(0, 300));
  const closeRow = (rows1 as Any[]).find((r) => r.kind === "account.periods.close");
  chk("M2.2", "ใบปิดงวด = ยืนยันสองชั้น พร้อมสรุปไทยว่าย้อนไม่ได้", closeRow?.risk === "DESTRUCTIVE" && /ปิด\/เปิดงวด/.test(JSON.stringify(closeRow?.payload)), "DESTRUCTIVE", JSON.stringify(closeRow?.payload?._fence).slice(0, 200));

  // ═══ M3 ปฏิเสธทั้งชุด = สมุดไม่เปลี่ยน ═══
  for (const r of rows1 as Any[]) await proposals.rejectProposal({ tenantId: tid, actor }, r.id);
  const period1 = await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: P }, select: { status: true } });
  chk("M3.1", "ปฏิเสธทุกใบ → ไม่มีรายการบัญชีใหม่ · ไม่มี 50 ทวิ ใหม่ · งวดยังเปิด · JV ยังไม่อนุมัติ", (await prisma.accountJournalEntry.count({ where: { systemId: SYS } })) === entries0 && (await prisma.accountDocument.count({ where: { systemId: SYS, docType: "WHT_CERT" } })) === certs0 && period1?.status !== "CLOSED" && (await prisma.accountJournalEntry.findUnique({ where: { id: jv!.id }, select: { approvedAt: true } }))?.approvedAt === null, "ไม่เปลี่ยน", JSON.stringify(period1));

  // ═══ M4 ยืนยันทั้งชุด ═══
  const p3 = JSON.parse(await tools.runTool(tctx, "account_month_close_prepare", { period: P }));
  chk("M4.0", "เตรียมใหม่หลังปฏิเสธ = ชุดใหม่ 5 ใบ", p3.batchId && p3.batchId !== p1.batchId && p3.proposals?.length === 5, "ชุดใหม่", JSON.stringify(p3).slice(0, 200));
  const a1 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, p3.batchId, { userId: shop.owner.id });
  chk("M4.1", "ยืนยันทั้งชุดครั้งแรก → ขอยืนยันชั้นสอง (มีปิดงวด/ออก 50 ทวิ) · ยังไม่ทำอะไร", a1.needsSecondConfirm === true && (await prisma.accountJournalEntry.count({ where: { systemId: SYS } })) === entries0, "2 ชั้น", JSON.stringify(a1).slice(0, 200));
  const a2 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, p3.batchId, { userId: shop.owner.id, confirm2x: true });
  const entries1 = await prisma.accountJournalEntry.count({ where: { systemId: SYS } });
  const dep = await prisma.accountDepreciation.findMany({ where: { systemId: SYS, periodKey: P }, select: { amount: true } });
  const certs1 = await prisma.accountDocument.count({ where: { systemId: SYS, docType: "WHT_CERT" } });
  const period2 = await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: P }, select: { status: true } });
  chk("M4.2", "ชั้นสอง → 5/5 สำเร็จ · รายการบัญชีใหม่ 2 ใบพอดี (ค่าเสื่อม 100.00 · รับรู้รายได้ 1,000.00) · 50 ทวิ +1 · JV อนุมัติ · งวด P ปิด", a2.ok === true && a2.items.filter((i: Any) => i.ok).length === 5 && entries1 - entries0 === 2 && dep.length === 1 && dep[0].amount === 10_000 && certs1 - certs0 === 1 && !!(await prisma.accountJournalEntry.findUnique({ where: { id: jv!.id }, select: { approvedAt: true } }))?.approvedAt && period2?.status === "CLOSED", "ตามเฉลย", JSON.stringify({ a2: a2.items.map((i: Any) => [i.ok, i.note.slice(0, 60)]), d: entries1 - entries0, dep, c: certs1 - certs0, period2 }).slice(0, 600));
  const a3 = await proposals.executeProposalBatch(ownerM, { tenantId: tid }, p3.batchId, { userId: shop.owner.id, confirm2x: true });
  chk("M4.3", "ยืนยันทั้งชุดซ้ำ → ข้ามทุกใบ · ไม่มีรายการใหม่", a3.items.every((i: Any) => i.skipped) && (await prisma.accountJournalEntry.count({ where: { systemId: SYS } })) === entries1, "ข้าม", JSON.stringify(a3).slice(0, 200));

  // ═══ M5 สถานะหลังปิด ═══
  const s2 = await MC.monthCloseStatus(ctx, P);
  const st2 = (k: string) => (s2.steps as Any[]).find((x) => x.key === k);
  chk("M5.1", "หลังยืนยัน: ค่าเสื่อม/รายได้ล่วงหน้า/ปรับปรุง/ปิดงวด = เรียบร้อย · ภ.ง.ด. = 50 ทวิ ครบรอยื่น (ไม่มีข้อเสนอ) · ไม่มีข้อเสนอเหลือ", st2("DEPRECIATION")?.state === "DONE" && st2("DEFERRED_REVENUE")?.state === "DONE" && st2("ADJUSTMENTS")?.state === "DONE" && st2("PERIOD_LOCK")?.state === "DONE" && st2("PND")?.state === "NEEDS_ACTION" && st2("PND")?.proposals.length === 0 && s2.summary.proposals === 0 && s2.periodStatus === "CLOSED", "DONE", JSON.stringify(s2.steps.map((x: Any) => [x.key, x.state])));
  const rs = JSON.parse(await tools.runTool({ tenantId: tid, actor }, "account_month_close_status", { period: P }));
  chk("M5.2", "account_month_close_status (อ่าน) ผ่านชั้นเครื่องมือ → ผลไทย", !rs.error && /เรียบร้อย/.test(JSON.stringify(rs)), "ok", JSON.stringify(rs).slice(0, 200));
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 800) : String(e));
} finally {
  if (tid && process.env.KEEP !== "1") { try { await F.purgeTenant(prisma, tid); } catch {} }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC T7.4 ปิดเดือน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.filter((c) => c.sev === "CRITICAL").length > 0 ? 1 : 0);
