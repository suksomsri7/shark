// QC audit 1214 สาย B2 — งานที่ S2-B ค้าง (รายการลงบัญชีที่ค้าง/ล้ม · ปิดงวดอัตโนมัติ · ลงห้อง · ภ.ง.ด.1 · ส่วนที่เหลือ) · ร้านทิ้งลบตอนจบ · KEEP=1 = เก็บไว้ดูหน้าจอ
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-b2.mts
//   ONLY=Q9,Q10 = รันเฉพาะหมวด (คั่นด้วยจุลภาค) · หมวดที่ปิดงวด (Q10) รันท้ายสุดเสมอ
//   Q9  (R3 กลาง 9) event ลงบัญชีที่ล้ม: รายการของสมุด · เช็กลิสต์ปิดงวด (บังคับ) · ลองใหม่หลังลงสำเร็จบางส่วน = ไม่ลงซ้ำ · ลองใหม่พร้อมกัน = ลงครั้งเดียว · ขอบเขตสมุด
//   M5  (R4 S4-M5) บิลร้านลงห้อง: ใบกำกับอย่างย่อที่ร้านคงอยู่ · บิลเช็กเอาต์ส่งบรรทัดอาหารเป็น ON_BEHALF · โอนลูกหนี้แทนกลับภาษีขาย · ข้อมูลเดิมใช้ทางเก่า
//   P1  (R4 S4-M7 · R3 กลาง 4) ภ.ง.ด.1: ส่วนเงินเดือนของ HR ตามวันจ่ายจริง (ไม่นับรอบที่ยังไม่จ่าย) + ส่วนเอกสาร · สองจอตัวเลขชุดเดียว · markFiled ยอดรวม
//   MK  (R3 กลาง 1 ฝั่งซื้อ) ภาษีซื้อค่าธรรมเนียม/ขนส่งตลาดออนไลน์: แถวรายงานภาษีซื้อมีฐาน (เดิมแถวปรับปรุงฐาน 0) · ภ.พ.30 ฐานซื้อ
//   S2  (R3 กลาง 2 · R3 ต่ำ) เอกสารที่ออกแล้ว: รวมผู้ติดต่อไม่เปลี่ยนผู้ซื้อของใบเก่า · พิมพ์/PDF e-Tax ใช้สถานะ VAT ที่ตรึงไว้
//   LO  ข้อต่ำ: ฐานซื้อไม่รวมบรรทัด 0%/ยกเว้น · บิลขายบัตรกำนัลไม่ค้าง "ยังไม่ลง"
//   Q10 (R3 กลาง 10) ปิดงวดอัตโนมัติข้ามงวดที่ยังมีรายการค้าง + แจ้งเหตุผล (ไม่ซ้ำ) + ลองใหม่รอบถัดไป · รายการที่มาช้าหลังปิดงวด = ล้มให้เห็นพร้อมคำแนะนำเปิดงวด
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
const { host } = accEnv.loadQcEnv();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const ONLY = (process.env.ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const on = (k: string) => ONLY.length === 0 || ONLY.includes(k);

let passed = 0;
const findings: string[] = [];
const chk = (id: string, name: string, ok: boolean, detail: unknown = "") => {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 600);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
console.log(`\n===== QC audit 1214 สาย B2 =====\n🗄️  DB QC: ${host}\n`);

let tid = "";
let tid2 = "";
let prismaRef: Any = null;
try {
  const shop = await F.setupWhtShop("QC audit1214 b2", "qc-a1214b2");
  const { prisma, SYS, ctx, owner } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const IDX: Any = await import("@/lib/modules/account/index" as string);
  const PQ: Any = await import("@/lib/modules/account/posting-queue" as string);
  const PC: Any = await import("@/lib/modules/account/period-close" as string);
  const MC: Any = await import("@/lib/modules/account/month-close" as string);
  const SW: Any = await import("@/lib/modules/account/period-sweep" as string);
  const OC: Any = await import("@/lib/outbox-consumers" as string);
  const sysSvc: Any = await import("@/lib/modules/system/service" as string);
  void acc;
  const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
  const nextMonthFirst = (pk: string) => {
    const [y, m] = pk.split("-").map(Number) as [number, number];
    return new Date(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-01T03:00:00+07:00`);
  };

  // ── ฟิกซ์เจอร์ POS ที่ผูกสมุด ──
  await prisma.tenant.update({ where: { id: tid }, data: { enabledModules: ["ACCOUNT", "POS"] } });
  const stamp = Date.now().toString(36);
  const unit = await prisma.businessUnit.create({ data: { tenantId: tid, name: "สาขา B2", type: "SHOP", slug: `qc-b2-shop-${stamp}` } });
  const POS = (await sysSvc.createSystem(tid, "POS", "จุดขาย B2")).id as string;
  await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "POS", linkedId: POS } });
  const mkSale = async (key: string, gross: number, paidAt: Date = new Date()) =>
    prisma.posSale.create({
      data: {
        tenantId: tid, unitId: unit.id, systemId: POS, idempotencyKey: `qc-b2-${stamp}-${key}`, receiptNo: `QCB2-${key}`, status: "PAID",
        subtotalSatang: gross, grandTotalSatang: gross, vatSatang: Math.round((gross * 7) / 107), paidAt,
        payments: { create: [{ tenantId: tid, unitId: unit.id, type: "CASH", amountSatang: gross }] },
      },
    });
  const mkEvent = (saleId: string, key: string, o: { status?: string; attempts?: number; lastError?: string } = {}) =>
    prisma.outboxEvent.create({ data: { tenantId: tid, systemId: POS, unitId: unit.id, type: "pos.sale.paid", idempotencyKey: `qc-b2-evt-${stamp}-${key}`, payload: { saleId }, status: o.status ?? "FAILED", attempts: o.attempts ?? 5, lastError: o.lastError ?? "จำลอง: ขั้นที่สองของตัวรับล้ม" } });
  const jvCount = (saleId: string) => prisma.accountJournalEntry.count({ where: { systemId: SYS, idempotencyKey: `PosSale#${saleId}#PAID` } });
  const retry = async (ids: string[]) => {
    const r = await PQ.resetPostingEventsForRetry(ctx, ids);
    const d = r.reset.length ? await OC.dispatchOutboxNow(r.reset) : {};
    return { ...r, d };
  };

  // ═══ Q9 ═══
  if (on("Q9")) {
    console.log("Q9 event ลงบัญชีที่ล้ม — รายการ · เช็กลิสต์ · ลองใหม่ไม่ลงซ้ำ:");
    // ลงสำเร็จบางส่วน: JV ขายลงแล้ว (ขั้นแรกของตัวรับ) แต่ event ล้มครบ 5 ครั้งเพราะขั้นหลัง
    const sA = await mkSale("A", 10_700);
    const ap = await IDX.applyExternalSale({ tenantId: tid, sourceSystemId: POS, refId: sA.id, occurredAt: sA.paidAt, grossSatang: 10_700, payMethods: [{ channel: "CASH", amountSatang: 10_700 }] });
    const eA = await mkEvent(sA.id, "A");
    const l1 = await PQ.listPostingIssues(ctx);
    const rowA = l1.issues.find((i: Any) => i.id === eA.id);
    chk("Q9.1", "รายการค้างของสมุด: event ล้มถาวรของ POS ที่ผูก = FAILED · กันปิดงวด · สาเหตุ + อ้างอิงบิล", ap.posted === true && !!rowA && rowA.state === "FAILED" && rowA.blocks && rowA.attempts === 5 && /จำลอง/.test(rowA.lastError) && rowA.refTh === `saleId ${sA.id}` && l1.blocking === 1, { ap, l1 });
    const ckl = await PC.periodChecklist(ctx, ym);
    const it = ckl.items.find((i: Any) => i.key === "POSTINGS");
    chk("Q9.2", "เช็กลิสต์ปิดงวด: ข้อ POSTINGS บังคับ ไม่ผ่าน (ค้าง 1 · ล้มถาวร 1) ⇒ canClose = false", !!it && it.blocking && it.state === "FAIL" && /ยังค้าง 1 รายการ \(ล้มถาวร 1\)/.test(it.detail) && ckl.canClose === false, ckl.items);
    const mc = await MC.monthCloseStatus(ctx, ym, { base: "/b" });
    const stP = mc.steps.find((s: Any) => s.key === "POSTINGS");
    const stL = mc.steps.find((s: Any) => s.key === "PERIOD_LOCK");
    chk("Q9.3", "ปิดเดือน: ขั้น POSTINGS ต้องทำ (ลิงก์หน้ารายการ) · ขั้นปิดงวดติด POSTINGS", stP?.state === "NEEDS_ACTION" && stP.href === "/b/reports/postings" && stP.numbers.stuckPostings === 1 && stL?.state === "BLOCKED" && stL.blockedBy.includes("POSTINGS"), { stP, stL });
    const cl = await PC.closePeriodWithChecklist(ctx, ym, owner.id);
    chk("Q9.4", "ปิดงวดด้วยมือ (หน้า/REST) ถูกปฏิเสธพร้อมเหตุผลรายการค้าง", cl.ok === false && /รายการจากระบบอื่นลงบัญชีครบ/.test(cl.reason), cl);
    // ลองใหม่หลังลงสำเร็จบางส่วน
    const r1 = await retry([eA.id]);
    const eA2 = await prisma.outboxEvent.findUnique({ where: { id: eA.id } });
    chk("Q9.5", "ลองใหม่หลังลงสำเร็จบางส่วน: event DONE · JV ขายของบิลยังมี 1 ใบ (ไม่ลงซ้ำ)", r1.reset.length === 1 && r1.d[eA.id] === "DONE" && eA2.status === "DONE" && eA2.attempts === 0 && (await jvCount(sA.id)) === 1, { r1, eA2: { s: eA2.status, a: eA2.attempts, e: eA2.lastError }, jv: await jvCount(sA.id) });
    // ลองใหม่พร้อมกันสองคน — บิลที่ยังไม่ลงเลย
    const sB = await mkSale("B", 21_400);
    const eB = await mkEvent(sB.id, "B");
    const [rb1, rb2] = await Promise.all([retry([eB.id]), retry([eB.id])]);
    const eB2 = await prisma.outboxEvent.findUnique({ where: { id: eB.id } });
    chk("Q9.6", "ลองใหม่พร้อมกัน 2 คำขอ: รีเซ็ตได้ครั้งเดียว (CAS) · event DONE · JV ขาย 1 ใบ", rb1.reset.length + rb2.reset.length === 1 && eB2.status === "DONE" && (await jvCount(sB.id)) === 1, { rb1, rb2, s: eB2.status, jv: await jvCount(sB.id) });
    const again = await retry([eA.id, eB.id]);
    chk("Q9.7", "กดลองใหม่ซ้ำหลังสำเร็จ = ไม่แตะ (ข้ามทั้งคู่) · JV ไม่เพิ่ม", again.reset.length === 0 && again.skipped.length === 2 && (await jvCount(sA.id)) === 1 && (await jvCount(sB.id)) === 1, again);
    // ขอบเขต: event ของร้านอื่น · event ชนิดที่ไม่ใช่การลงบัญชี
    tid2 = (await prisma.tenant.create({ data: { name: "QC audit1214 b2 other", slug: `qc-a1214b2o-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
    const eX = await prisma.outboxEvent.create({ data: { tenantId: tid2, type: "pos.sale.paid", idempotencyKey: `qc-b2-x-${stamp}`, payload: { saleId: "x" }, status: "FAILED", attempts: 5 } });
    const eChat = await prisma.outboxEvent.create({ data: { tenantId: tid, type: "chat.message.sent", idempotencyKey: `qc-b2-chat-${stamp}`, payload: {}, status: "FAILED", attempts: 5 } });
    const rx = await PQ.resetPostingEventsForRetry(ctx, [eX.id, eChat.id]);
    const l2 = await PQ.listPostingIssues(ctx);
    const eX2 = await prisma.outboxEvent.findUnique({ where: { id: eX.id } });
    chk("Q9.8", "event ของร้านอื่น / ชนิดที่ไม่ลงบัญชี: ไม่อยู่ในรายการ · ลองใหม่ไม่แตะ", rx.reset.length === 0 && eX2.status === "FAILED" && eX2.attempts === 5 && !l2.issues.some((i: Any) => i.id === eX.id || i.id === eChat.id) && l2.total === 0, { rx, l2: l2.issues.map((i: Any) => i.id) });
    // สมุดเล่มที่สองของร้านเดียวกันที่ไม่ได้ผูก POS นี้ = ไม่เห็น event ของ POS นี้
    const SYS2 = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชีเล่มสอง B2")).id as string;
    const sC = await mkSale("C0", 5_350);
    const eC0 = await mkEvent(sC.id, "C0");
    const lMain = await PQ.listPostingIssues(ctx);
    const lOther = await PQ.listPostingIssues({ tenantId: tid, systemId: SYS2 });
    chk("Q9.9", "ร้านหลายสมุด: event ของ POS ที่ผูกเล่มหลัก = เห็นเฉพาะเล่มหลัก", lMain.issues.some((i: Any) => i.id === eC0.id) && !lOther.issues.some((i: Any) => i.id === eC0.id), { main: lMain.total, other: lOther.total });
    await retry([eC0.id]);
    await prisma.appSystem.delete({ where: { id: SYS2 } }).catch(() => undefined);
    // PENDING ปกติที่เพิ่งเกิด (ยังไม่เคยล้ม) ไม่ขึ้นรายการ แต่ยังนับในเช็กลิสต์ (ปิดงวดตอนนี้ = event นั้นตาย)
    const sD = await mkSale("D", 1_070);
    const eD = await mkEvent(sD.id, "D", { status: "PENDING", attempts: 0, lastError: "" });
    const lD = await PQ.listPostingIssues(ctx);
    const cD = await PQ.countBlockingPostings(ctx, ym);
    chk("Q9.10", "PENDING ที่เพิ่งเกิด: ไม่ขึ้นรายการ (คิวปกติ) แต่นับกันปิดงวด", !lD.issues.some((i: Any) => i.id === eD.id) && cD.count === 1 && cD.failed === 0, { lD: lD.total, cD });
    await OC.dispatchOutboxNow([eD.id]);
    chk("Q9.11", "หลังประมวลผล: ไม่มีรายการกันปิดงวดเหลือ", (await PQ.countBlockingPostings(ctx, ym)).count === 0, await PQ.countBlockingPostings(ctx, ym));
  }

  // ═══ M5 (R4 S4-M5) บิลร้านลงห้อง ═══
  if (on("M5")) {
    console.log("M5 บิลร้านที่ลงห้อง: ใบกำกับอย่างย่อที่ร้านคงอยู่ · บิลเช็กเอาต์ไม่ออกใบที่สอง · ไม่กลับภาษีขายด้วย JV:");
    const led = async (code: string) => (await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code }, select: { id: true } })).id as string;
    const netOf = async (code: string, refIds: string[]) => {
      const ls = await prisma.accountJournalLine.findMany({ where: { systemId: SYS, accountId: await led(code), entry: { refType: "PosSale", refId: { in: refIds }, status: { in: ["POSTED", "REVERSED"] } } }, select: { debit: true, credit: true } });
      return ls.reduce((n: number, l: Any) => n + l.debit - l.credit, 0);
    };
    const mkLines = (saleId: string, rows: { name: string; amt: number; t?: string }[]) =>
      prisma.posSaleLine.createMany({ data: rows.map((r) => ({ tenantId: tid, unitId: unit.id, saleId, name: r.name, qty: 1, unitPriceSatang: r.amt, lineTotalSatang: r.amt, ...(r.t ? { vatTreatment: r.t } : {}) })) });
    const scenario = async (key: string, onBehalf: boolean) => {
      const shopS = await mkSale(`${key}-shop`, 10_700);
      await prisma.posPayment.updateMany({ where: { saleId: shopS.id }, data: { type: "ROOM_CHARGE", reference: "101" } });
      await mkLines(shopS.id, [{ name: "อาหารเย็น", amt: 10_700 }]);
      const a = await IDX.applyExternalSale({ tenantId: tid, sourceSystemId: POS, refId: shopS.id, occurredAt: shopS.paidAt, grossSatang: 10_700, payMethods: [{ channel: "ROOM_CHARGE", amountSatang: 10_700 }], lines: [{ name: "อาหารเย็น", qty: 1, unitPriceSatang: 10_700, discountSatang: 0 }], receiptNo: shopS.receiptNo });
      const settle = await mkSale(`${key}-settle`, 64_200);
      await mkLines(settle.id, [{ name: "ค่าห้อง 1 คืน", amt: 53_500 }, { name: "อาหารเย็น · บิล ร้าน", amt: 10_700, ...(onBehalf ? { t: "ON_BEHALF" } : {}) }]);
      const b = await IDX.applyExternalSale({ tenantId: tid, sourceSystemId: POS, refId: settle.id, occurredAt: settle.paidAt, grossSatang: 64_200, payMethods: [{ channel: "CASH", amountSatang: 64_200 }], lines: [{ name: "ค่าห้อง 1 คืน", qty: 1, unitPriceSatang: 53_500, discountSatang: 0, ...(onBehalf ? { vatTreatment: "STANDARD" } : {}) }, { name: "อาหารเย็น · บิล ร้าน", qty: 1, unitPriceSatang: 10_700, discountSatang: 0, ...(onBehalf ? { vatTreatment: "ON_BEHALF" } : {}) }], receiptNo: settle.receiptNo });
      const input = { tenantId: tid, posSystemId: POS, saleId: shopS.id, settleSaleId: settle.id, roomChargeSatang: 10_700, grossSatang: 10_700, reason: "รวมเข้าบิลเช็กเอาต์ของโรงแรมแล้ว" };
      const r1 = await IDX.reverseRoomChargePosting(input);
      const r2 = await IDX.reverseRoomChargePosting(input);
      return { shopS, settle, a, b, r1, r2, input };
    };
    const n = await scenario("M5", true);
    const shopDoc = await prisma.accountDocument.findFirst({ where: { systemId: SYS, refType: "PosSale", refId: n.shopS.id }, select: { docType: true, status: true, vatAmount: true } });
    const settleDoc = await prisma.accountDocument.findFirst({ where: { systemId: SYS, refType: "PosSale", refId: n.settle.id }, select: { docType: true, status: true, vatAmount: true, grandTotal: true, lines: { select: { description: true } } } });
    chk("M5.1", "บิลร้าน: ใบกำกับอย่างย่อ ISSUED ภาษี 700 · บิลเช็กเอาต์: ใบกำกับของค่าห้องอย่างเดียว (ภาษี 3,500 · ไม่มีบรรทัดอาหาร)", shopDoc?.docType === "TAX_INVOICE_ABB" && ["ISSUED", "PAID"].includes(shopDoc.status) && shopDoc.vatAmount === 700 && settleDoc?.vatAmount === 3_500 && settleDoc.grandTotal === 53_500 && !settleDoc.lines.some((l: Any) => /อาหาร/.test(l.description)), { shopDoc, settleDoc, a: n.a, b: n.b });
    const refs = [n.shopS.id, n.settle.id];
    const revs = await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "PosSale", refId: n.shopS.id, reversalOfId: { not: null } } });
    const nets = { ar: await netOf("1100", refs), cob: await netOf("2160", refs), vat: await netOf("2200", refs), rev: (await netOf("4000", refs)) + (await netOf("4030", refs)), cash: await netOf("1000", refs) };
    chk("M5.2", "โอนลูกหนี้ (ไม่กลับรายการบิลร้าน): ภาษีขายรวม 4,200 ครั้งเดียว · รายได้ 60,000 · ลูกหนี้ 0 · เก็บแทน 0 · เงินสด 64,200", n.r1.posted && n.r1.changed === 1 && revs === 0 && nets.vat === -4_200 && nets.rev === -60_000 && nets.ar === 0 && nets.cob === 0 && nets.cash === 64_200, { r1: n.r1, revs, nets });
    chk("M5.3", "เรียกซ้ำ = ไม่ลงเพิ่ม (idempotent)", n.r2.posted && n.r2.changed === 0 && (await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "PosSale", refId: n.shopS.id, idempotencyKey: { contains: "#RCXFER#" } } })) === 1, n.r2);
    const rs = await IDX.restoreRoomChargePosting({ ...n.input, reason: "คืนเงินการเข้าพัก" });
    chk("M5.4", "คืนสภาพ (ยกเลิกบิลเช็กเอาต์): กลับใบโอน ⇒ ลูกหนี้บิลร้านกลับมา 10,700 · ภาษีขายของบิลร้านไม่ถูกแตะ", rs.changed === 1 && (await netOf("1100", [n.shopS.id])) === 10_700 && (await netOf("2200", [n.shopS.id])) === -700, { rs, ar: await netOf("1100", [n.shopS.id]), vat: await netOf("2200", [n.shopS.id]), es: await prisma.accountJournalEntry.findMany({ where: { systemId: SYS, OR: [{ refId: n.shopS.id }, { reversalOf: { refId: n.shopS.id } }] }, select: { refType: true, refId: true, idempotencyKey: true, status: true } }) });
    // ข้อมูลเดิม: บิลเช็กเอาต์ที่ออกก่อนการแก้ (บรรทัดอาหารเป็น STANDARD) ⇒ ยังกลับรายการบิลร้านแบบเก่า (กันรายได้ซ้ำ)
    const o = await scenario("M5L", false);
    const revsO = await prisma.accountJournalEntry.count({ where: { systemId: SYS, refType: "PosSale", refId: o.shopS.id, reversalOfId: { not: null } } });
    const refsO = [o.shopS.id, o.settle.id];
    chk("M5.5", "บิลเช็กเอาต์แบบเก่า (STANDARD): กลับรายการบิลร้านแบบเดิม 1 ใบ · รายได้ครั้งเดียว 60,000 · ลูกหนี้ 0 · เรียกซ้ำไม่เพิ่ม", o.r1.changed >= 1 && revsO === 1 && (await netOf("4000", refsO)) + (await netOf("4030", refsO)) === -60_000 && (await netOf("1100", refsO)) === 0 && o.r2.changed === 0, { r1: o.r1, r2: o.r2, revsO, rev: (await netOf("4000", refsO)) + (await netOf("4030", refsO)), ar: await netOf("1100", refsO), vat: await netOf("2200", refsO) });
  }

  // ═══ P1 (R4 S4-M7 · R3 กลาง 4) ภ.ง.ด.1 สองส่วน ═══
  if (on("P1")) {
    console.log("P1 ภ.ง.ด.1: ส่วนเงินเดือน (HR · วันจ่ายจริง) + ส่วนเอกสาร · ยื่นยอดรวม:");
    const W: Any = await import("@/lib/modules/account/wht" as string);
    const WF: Any = await import("@/lib/modules/account/wht-filing" as string);
    const GL: Any = await import("@/lib/modules/account/gl" as string);
    const HRI: Any = await import("@/lib/modules/hr" as string);
    const prevYm = (() => { const [y, m] = ym.split("-").map(Number) as [number, number]; return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();
    const HR = (await sysSvc.createSystem(tid, "HR", "พนักงาน B2")).id as string;
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "HR", linkedId: HR } });
    const emp = await prisma.hrEmployee.create({ data: { tenantId: tid, systemId: HR, name: "พนักงาน หนึ่ง" } });
    const mkRun = async (status: string, payDate: Date, base: number, wht: number, periodKey: string = prevYm) => {
      const run = await prisma.hrPayrollRun.create({ data: { tenantId: tid, systemId: HR, periodKey, payDate, status, engineVersion: 1, totalGrossSatang: base, totalWhtSatang: wht, totalNetSatang: base - wht } });
      await prisma.hrPayrollItem.create({ data: { tenantId: tid, systemId: HR, runId: run.id, employeeId: emp.id, grossSatang: base, whtSatang: wht, addSatang: 0, ssoBaseSatang: 0, ssoEmployeeSatang: 0, ssoEmployerSatang: 0, netSatang: base - wht, snapshotJson: { baseSalarySatang: base, ssoEligible: false } } });
      return run;
    };
    // รอบงวดเดือนก่อน: วันจ่ายตามแผน = สิ้นเดือนก่อน แต่จ่ายจริง (ใบสำคัญจ่าย) วันที่ 3 ของเดือนนี้
    const paid = await mkRun("PAID", new Date(`${prevYm}-28T12:00:00+07:00`), 3_000_000, 50_000);
    const bankLed = await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code: "1010" }, select: { id: true } });
    const expLed = await prisma.accountLedger.findFirstOrThrow({ where: { systemId: SYS, code: { startsWith: "21" } }, select: { id: true } });
    await GL.postManualJV(ctx, { date: new Date(`${ym}-03T10:00:00+07:00`), memo: "จ่ายเงินเดือน (ทดสอบ)", lines: [{ accountId: expLed.id, debit: 2_950_000, credit: 0 }, { accountId: bankLed.id, debit: 0, credit: 2_950_000 }], ref: { refType: "hr-payroll", refId: paid.id, event: "pay" } });
    // รอบที่อนุมัติแล้วแต่ยังไม่จ่าย (วันจ่ายตามแผนอยู่ในเดือนนี้) = ไม่นับ
    await mkRun("APPROVED", new Date(`${ym}-05T12:00:00+07:00`), 1_000_000, 10_000, ym);
    const hrNow = await HRI.payrollPnd1Part({ tenantId: tid, systemId: HR }, ym);
    const hrPrev = await HRI.payrollPnd1Part({ tenantId: tid, systemId: HR }, prevYm);
    chk("P1.1", "HR ส่วนเงินเดือน: นับรอบที่จ่ายจริงตามวันที่ใบสำคัญจ่าย (เดือนนี้ 30,000/500) · ไม่นับรอบ APPROVED ที่ยังไม่จ่าย · เดือนตามแผนเดิม = 0", hrNow.incomeSatang === 3_000_000 && hrNow.taxSatang === 50_000 && hrNow.lineCount === 1 && hrPrev.incomeSatang === 0, { hrNow, hrPrev });
    // ส่วนเอกสาร: 40(1) จ่ายผ่านเอกสารรายจ่ายให้บุคคล
    await shop.payVendor({ vendorId: shop.vInd.id, ym, d: 4, base: 1_000_000, wht: 30_000, rateBp: 300, incomeType: "M40_1", key: `p1-${stamp}` });
    const doc = await W.pnd(tid, SYS, { type: 1, period: ym });
    const part = await W.pnd1PayrollPart(tid, SYS, ym);
    const hrView = await IDX.pnd1DocumentPartForHr(tid, HR, ym);
    chk("P1.2", "สองจอเห็นตัวเลขชุดเดียวกัน: บัญชีเห็นส่วนเงินเดือน 30,000/500 · HR เห็นส่วนเอกสารของสมุดที่เชื่อม (ฐาน/ภาษีเท่ารายงานบัญชี)", part.incomeSatang === 3_000_000 && part.taxSatang === 50_000 && part.hrSystems.length === 1 && hrView.books.length === 1 && hrView.books[0].taxSatang === doc.grandWht && hrView.books[0].baseSatang === doc.grandBase && doc.grandWht === 30_000, { part, hrView, doc: [doc.grandBase, doc.grandWht] });
    const mf = await W.markFiled(tid, SYS, { form: 1, periodKey: ym, filedById: owner.id });
    const row = await prisma.accountWhtFiling.findFirst({ where: { systemId: SYS, form: 1, periodKey: ym } });
    const st = await WF.whtFilingState(ctx, 1, ym);
    chk("P1.3", "markFiled แบบ 1 บันทึกยอดรวม (ภาษี 800 = 500 + 300) · สถานะหลังยื่นไม่มีผลต่างปลอม", mf.ok && row?.totalTaxSatang === 80_000 && row.totalBaseSatang === 3_000_000 + doc.grandBase && row.certCount === doc.rows.length + 1 && st.deltaTaxSatang === 0 && st.currentTaxSatang === 80_000, { mf, row, st: { d: st.deltaTaxSatang, c: st.currentTaxSatang } });
    const hrView2 = await IDX.pnd1DocumentPartForHr(tid, HR, ym);
    chk("P1.4", "จอ HR เห็นว่าบัญชีทำเครื่องหมายยื่นแล้ว (ยอดรวม)", hrView2.books[0]?.filed === true, hrView2);
  }

  // ═══ MK (R3 กลาง 1 ฝั่งซื้อ) ภาษีซื้อค่าธรรมเนียม/ค่าขนส่งตลาดออนไลน์ ═══
  if (on("MK")) {
    console.log("MK ฝั่งซื้อ: ภาษีซื้อค่าธรรมเนียม/ค่าขนส่งของตลาดออนไลน์มีฐานในรายงานภาษีซื้อและ ภ.พ.30:");
    const GL: Any = await import("@/lib/modules/account/gl" as string);
    const PT: Any = await import("@/lib/modules/account/purchase-tax-report" as string);
    const RP: Any = await import("@/lib/modules/account/reports" as string);
    const bankL = await prisma.accountFinance.findFirstOrThrow({ where: { systemId: SYS, type: "BANK" }, select: { ledgerAccountId: true } });
    const b0 = await PT.purchaseTaxReport(ctx, ym);
    // ค่าธรรมเนียม 10,700 (ภาษีซื้อ 700 · มีใบกำกับ) · ค่าขนส่ง 5,000 ไม่มีใบกำกับ (ภาษีซื้อ 0 ⇒ ไม่อยู่ในฐาน)
    const pm = await GL.postMarketplaceSettlement(ctx, { importId: `b2mk-${stamp}`, platform: "SHOPEE", date: new Date(`${ym}-06T10:00:00+07:00`), saleGross: 107_000, outputVat: 7_000, feeGross: 10_700, feeInputVat: 700, shippingGross: 5_000, shippingInputVat: 0, payout: 91_300, bankLedgerId: bankL.ledgerAccountId, memo: "Shopee B2" });
    const b1 = await PT.purchaseTaxReport(ctx, ym);
    const row = b1.rows.find((r: Any) => r.kind === "JOURNAL" && r.vat === 700);
    const pp = await RP.pp30(ctx, ym);
    chk("MK.1", "แถวรายงานภาษีซื้อของใบตลาดออนไลน์: ฐาน 10,000 ภาษี 700 (ขนส่งไม่มีใบกำกับไม่นับ) · ฐานรวม +10,000 · ไม่อยู่ในรายการปรับปรุงฐาน 0", "entryId" in pm && row?.base === 10_000 && b1.docsTotal.base - b0.docsTotal.base === 10_000 && b1.total.vat - b0.total.vat === 700 && !b1.adjustments.some((r: Any) => r.vat === 700), { row, b0: b0.docsTotal, b1: b1.docsTotal, adj: b1.adjustments.map((r: Any) => [r.docNo, r.base, r.vat]) });
    chk("MK.2", "ภ.พ.30: ยอดซื้อ (ฐาน) รวมค่าธรรมเนียมที่มีใบกำกับ", pp.purchases === b1.docsTotal.base || pp.input?.purchases === b1.docsTotal.base || JSON.stringify(pp).includes(`"purchases":${b1.docsTotal.base}`), JSON.stringify(pp).slice(0, 400));
  }

  // ═══ S2 (R3 กลาง 2 ส่วนที่เหลือ + R3 ต่ำ พิมพ์ใช้ค่าตั้ง VAT ปัจจุบัน) ═══
  if (on("S2")) {
    console.log("S2 เอกสารที่ออกแล้วไม่เปลี่ยนตามข้อมูลปัจจุบัน (รวมผู้ติดต่อ · ค่าตั้ง VAT · PDF e-Tax ใช้ข้อมูลพิมพ์ชุดเดียวกัน):");
    const CM: Any = await import("@/lib/modules/account/contact-merge" as string);
    const PV: Any = await import("@/lib/modules/account/print-view" as string);
    const mkC = (x: Any) => acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", ...x });
    const oldC = await mkC({ name: "บริษัท ชื่อเดิม จำกัด", taxId: F.thaiTaxId("010556177771"), branchCode: "00000", address: "1 ถ.เดิม" });
    const keepC = await mkC({ name: "บริษัท ตัวหลัก จำกัด", taxId: F.thaiTaxId("010556166661"), branchCode: "00000", address: "2 ถ.หลัก" });
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "TAX_INVOICE", contactId: oldC.id, issueDate: new Date(`${ym}-05T10:00:00+07:00`), vatMode: "EXCLUDE", lines: [{ description: "บริการ S2", qty: 1, unitPrice: 100_000, vatRateBp: 700 }] });
    const ir = await acc.issueDocument(tid, SYS, inv.id);
    // ใบเก่าก่อนมีการตรึงผู้ซื้อ: ล้าง snapshot ผู้ซื้อ (ข้อมูลรุ่นเก่าใน production)
    await prisma.$executeRawUnsafe(`UPDATE "AccountDocument" SET "contactSnapshot" = NULL WHERE "id" = $1`, inv.id);
    const mg = await CM.mergeContacts(ctx, { primaryId: keepC.id, secondaryId: oldC.id, actorId: owner.id });
    const pv = await PV.loadPrintView(tid, SYS, inv.id);
    chk("S2.1", "รวมผู้ติดต่อ: ใบกำกับที่ออกแล้ว (ไม่มี snapshot เดิม) ยังพิมพ์ชื่อ/เลขภาษีของผู้ซื้อเดิม", ir.ok && mg.ok && pv?.view?.buyer?.name === "บริษัท ชื่อเดิม จำกัด" && pv.view.buyer.taxId === F.thaiTaxId("010556177771"), { ir: ir.ok, mg, buyer: pv?.view?.buyer });
    const vat0 = pv?.view?.totals?.vatRows?.length ?? 0;
    await acc.saveSettings(tid, SYS, { vatRegistered: false });
    const pv2 = await PV.loadPrintView(tid, SYS, inv.id);
    await acc.saveSettings(tid, SYS, { vatRegistered: true, vatRateBp: 700 });
    chk("S2.2", "เลิกจด VAT ภายหลัง: ใบกำกับที่ออกแล้วยังพิมพ์แถวภาษี (สถานะ VAT ณ วันออก)", vat0 > 0 && (pv2?.view?.totals?.vatRows?.length ?? 0) === vat0 && (pv2?.section864Missing ?? ["x"]).length === (pv?.section864Missing ?? []).length, { vat0, vat1: pv2?.view?.totals?.vatRows?.length, m: pv2?.section864Missing });
  }

  // ═══ LO (ข้อต่ำที่แก้) ═══
  if (on("LO")) {
    console.log("LO ข้อต่ำ: ฐานซื้อไม่รวมบรรทัด 0%/ยกเว้น · บิลบัตรกำนัลไม่ค้างลง:");
    const EXP: Any = await import("@/lib/modules/account/expense" as string);
    const PT: Any = await import("@/lib/modules/account/purchase-tax-report" as string);
    const e = await EXP.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: shop.vJur.id, issueDate: new Date(`${ym}-07T10:00:00+07:00`), vatMode: "EXCLUDE", reference: `IV-LO-${stamp}`, lines: [{ description: "ของมี VAT", qty: 1, unitPrice: 100_000, vatRateBp: 700, accountId: shop.expLedger.id }, { description: "ของยกเว้น", qty: 1, unitPrice: 50_000, vatRateBp: -1, accountId: shop.expLedger.id }], createdById: owner.id });
    const ie = await EXP.issueExpenseDoc(tid, SYS, e.id);
    const pr = await PT.purchaseTaxReport(ctx, ym);
    const row = pr.rows.find((r: Any) => r.docId === e.id);
    chk("LO.1", "รายงานภาษีซื้อ: ใบที่มีบรรทัดยกเว้น ฐาน = 1,000 (ไม่รวมบรรทัดยกเว้น 500) ภาษี 70", ie.ok && row?.base === 100_000 && row.vat === 7_000, { ie, row: row && { base: row.base, vat: row.vat }, rows: pr.rows.map((r: Any) => [r.docNo, r.base, r.vat]) });
    const PL: Any = await import("@/lib/modules/account/pos-link" as string);
    const g = await mkSale(`LO-GC`, 50_000);
    await prisma.posSale.update({ where: { id: g.id }, data: { giftCardId: `gc-${stamp}` } });
    const un = await PL.posUnpostedBills(ctx, { from: new Date(Date.now() - 86_400_000), to: new Date(Date.now() + 86_400_000) });
    chk("LO.2", "บิลขายบัตรกำนัล (giftCardId) ไม่อยู่ในรายการบิล POS ที่ยังไม่ลงบัญชี", !un.bills.some((b: Any) => b.saleId === g.id), un.bills.map((b: Any) => b.receiptNo));
  }

  // ═══ Q10 (ปิดงวด — ท้ายสุด) ═══
  if (on("Q10")) {
    console.log("Q10 ปิดงวดอัตโนมัติ + รายการที่มาช้า:");
    const now1 = nextMonthFirst(ym);
    const sE = await mkSale("E", 3_210);
    const eE = await mkEvent(sE.id, "E");
    const n1 = await SW.sweepAutoCloseOne({ id: SYS, tenantId: tid }, now1);
    const n1b = await SW.sweepAutoCloseOne({ id: SYS, tenantId: tid }, now1);
    const per1 = await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: ym }, select: { status: true } });
    const notes = await prisma.appNotification.findMany({ where: { tenantId: tid, title: "ปิดงวดอัตโนมัติไม่สำเร็จ" }, select: { body: true } });
    chk("Q10.1", "ปิดงวดอัตโนมัติ: มีรายการล้มของงวด = ข้าม (งวดยังเปิด) · แจ้งเจ้าของพร้อมเหตุผล + ลองใหม่รอบถัดไป · รอบที่สองไม่แจ้งซ้ำ", n1 === 0 && n1b === 0 && per1?.status !== "CLOSED" && notes.length === 1 && /รายการจากระบบอื่นลงบัญชีครบ/.test(notes[0].body) && /ลองปิดอีกครั้ง/.test(notes[0].body), { n1, n1b, per1, notes });
    await retry([eE.id]);
    const n2 = await SW.sweepAutoCloseOne({ id: SYS, tenantId: tid }, now1);
    const per2 = await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: ym }, select: { status: true, checklist: true } });
    chk("Q10.2", "ลองใหม่สำเร็จแล้ว รอบถัดไปปิดงวดได้ (เก็บเช็กลิสต์ที่ปิด รวม POSTINGS)", n2 === 1 && per2?.status === "CLOSED" && Array.isArray(per2.checklist) && per2.checklist.some((i: Any) => i.key === "POSTINGS" && i.state === "PASS"), { n2, per2 });
    // รายการที่มาช้า: บิลลงวันที่ในงวดที่ปิดแล้ว
    const sF = await mkSale("F", 4_280);
    const eF = await mkEvent(sF.id, "F", { status: "PENDING", attempts: 4, lastError: "" });
    await prisma.outboxEvent.update({ where: { id: eF.id }, data: { availableAt: new Date(Date.now() - 1000) } });
    const dF = await OC.dispatchOutboxNow([eF.id]);
    const eF2 = await prisma.outboxEvent.findUnique({ where: { id: eF.id } });
    const lF = await PQ.listPostingIssues(ctx);
    const rowF = lF.issues.find((i: Any) => i.id === eF.id);
    chk("Q10.3", "รายการที่มาช้าหลังปิดงวด: ล้มถาวรอยู่ในรายการ · สาเหตุงวดปิด · คำแนะนำให้เปิดงวด + ลิงก์งวด", dF[eF.id] === "FAILED" && eF2.status === "FAILED" && !!rowF && rowF.closedPeriodKey === ym && /เปิดงวด/.test(rowF.hintTh ?? "") && (await jvCount(sF.id)) === 0, { dF, s: eF2.status, err: eF2.lastError, rowF });
    const ro = await PC.reopenPeriodV2(ctx, ym, "รับรายการ POS ที่มาช้า", owner.id);
    const rF = await retry([eF.id]);
    chk("Q10.4", "เปิดงวดแล้วกดลองใหม่: ลงบัญชีได้ 1 ใบ · event DONE", ro.ok && rF.d[eF.id] === "DONE" && (await jvCount(sF.id)) === 1, { ro, rF });
  }
} catch (e) {
  findings.push(`เกิดข้อผิดพลาด: ${(e as Error).stack ?? e}`);
  console.log("  ❌ " + ((e as Error).stack ?? e));
} finally {
  if (tid2 && prismaRef) await F.purgeTenant(prismaRef, tid2).catch(() => undefined);
  if (tid && prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1").catch((e: Error) => console.log("  (ลบร้านทิ้งไม่หมด: " + e.message.slice(0, 160) + ")"));
  if (prismaRef) await prismaRef.$disconnect();
}
console.log(`\n${findings.length === 0 ? "✅" : "❌"} ผ่าน ${passed} ข้อ · พบปัญหา ${findings.length} ข้อ`);
if (findings.length) {
  for (const f of findings) console.log("   - " + f);
  process.exit(1);
}
