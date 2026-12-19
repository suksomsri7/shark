// QC audit 1214 รอบแก้ RV2 — ข้อของผู้ตรวจอิสระรอบ 2 (AUDIT-1214-REVIEW2.md) + ค้างจาก A2/B2
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-rv2.mts
//   ร้านทิ้ง (setupWhtShop) ลบตอนจบ · KEEP=1 = เก็บไว้ · RV2_ONLY=MF1,MF2 รันเฉพาะส่วน
//   ส่วน MF4 ใช้ร้านสมาชิก QC (seed-member-qc) — สิ่งที่สร้างลบตอนจบ
//   ส่วน HTTP (H) ยิง QC_BASE (ปริยาย http://127.0.0.1:3216 · ต้องเป็น build ของโค้ดนี้)
//   MF1  ผู้มีสิทธิ์ฝั่งจ่ายแก้/ตีกลับเอกสารฝั่งรายรับผ่านทางฝั่งจ่ายไม่ได้
//   MF2  เอกสารประจำออกอัตโนมัติตรวจวงเงินรายคน (ผู้กด / cron = ผู้เปิดออกอัตโนมัติ)
//   MF3  REST แปลง PO / แปลงเอกสาร / ใบรับสินค้า บันทึกผู้สร้าง = คนจริงเบื้องหลัง
//   MF4  บัตรของขวัญที่จุดขายรุ่นเดิม (แถวชำระ) + REST wallet.apply (ตัดบัตรเป็นการชำระ)
//   SF1  50 ทวิที่ออกให้ผู้ขาย (WHT_CERT ทิศ IN) = ฝั่งรายจ่าย
//   SF3  ลายนิ้วมือการอนุมัติครบช่อง + hash จากฟอร์ม + แถวเก่า
//   (ส่วนอื่นเติมหลังแก้ — ดูหัวแต่ละส่วน)
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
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
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 600);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
/** ข้อที่ต้องเรียกโค้ดที่อาจยังไม่มี (ก่อนแก้) — โยน = ตกข้อ ไม่ล้มทั้งชุด */
const tryChk = async (id: string, name: string, fn: () => Promise<[boolean, unknown?]>) => {
  try {
    const [ok, d] = await fn();
    chk(id, name, ok, d ?? "");
  } catch (e) {
    chk(id, name, false, `THROW ${e instanceof Error ? e.message : String(e)}`.slice(0, 400));
  }
};
console.log(`\n===== QC audit 1214 RV2 =====\n🗄️  DB QC: ${host}\n`);
const ONLY = (process.env.RV2_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";
const src = (p: string) => readFileSync(p, "utf8");

let tid = "";
let prismaRef: Any = null;
const memberCleanup: (() => Promise<void>)[] = [];
try {
  const shop = await F.setupWhtShop("QC audit1214 rv2", "qc-a1214rv2");
  const { prisma, SYS, ctx, owner, bank, cust, vJur, expLedger, payVendor } = shop;
  tid = shop.tid;
  prismaRef = prisma;
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const exp: Any = await import("@/lib/modules/account/expense" as string);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const PM: Any = await import("@/lib/modules/account/permissions-matrix" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const SC: Any = await import("@/lib/api-keys/scopes" as string);
  const ALL_ACCOUNT = ([...PM.ACCOUNT_PERMISSION_KEYS] as string[]).filter((k) => SC.isApiScope(k));
  const stamp = Date.now().toString(36);
  const idem = () => ({ "idempotency-key": `rv2-${Date.now()}-${Math.random().toString(16).slice(2)}` });
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : idem()) };
    let b: string | undefined;
    if (body !== undefined) {
      b = JSON.stringify(body);
      headers["content-type"] = "application/json";
    }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const segs = path.split("?")[0]!.split("/").filter(Boolean);
    const res = await route[method]!(req, { params: Promise.resolve({ path: segs }) });
    const text = await res.text();
    let parsed: Any = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { _raw: text };
    }
    return { status: res.status as number, body: parsed };
  };
  const mkStaff = async (tag: string, permissions: Record<string, unknown>, role = "STAFF") => {
    const u = await prisma.user.create({ data: { email: `rv2-${tag}-${stamp}@qc.local`, name: `พนักงาน ${tag}` } });
    const m = await prisma.membership.create({ data: { userId: u.id, tenantId: tid, role, unitAccess: ["*"], acceptedAt: new Date(), permissions } });
    return { id: u.id as string, mid: m.id as string };
  };
  const mkKey = async (name: string, scopes: string[], createdById: string | null = owner.id) =>
    (await ak.createApiKey({ tenantId: tid }, `RV2 ${name} ${stamp}`, { scopes, systemId: SYS, ...(createdById ? { createdById } : {}) })).rawKey as string;
  const docRow = (id: string) => prisma.accountDocument.findUnique({ where: { id }, include: { lines: true } });
  const expLine = (desc: string, satang: number) => ({ description: desc, qty: 1, unitPrice: satang, vatRateBp: 0, accountId: expLedger.id });
  const mkExpense = (desc: string, satang: number, createdById: string = owner.id) =>
    exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vJur.id, vatMode: "NONE", lines: [expLine(desc, satang)], createdById });

  // ═══ MF1 ═══
  if (on("MF1")) {
    console.log("MF1 เส้นทางฝั่งจ่ายแตะเอกสารฝั่งรายรับไม่ได้:");
    const qt = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "ใบเสนอราคาเดิม", qty: 1, unitPrice: 300_000, vatRateBp: 0 }], createdById: owner.id });
    const before = await docRow(qt.id);
    const up = await exp.updateExpenseDoc(tid, SYS, qt.id, { contactId: vJur.id, note: "แก้ผ่านทางฝั่งจ่าย", lines: [expLine("รายการที่ถูกเขียนทับ", 1)] });
    const after = await docRow(qt.id);
    chk("MF1.1", "updateExpenseDoc บนใบเสนอราคา (ร่างฝั่งรายรับ) ⇒ ปฏิเสธ · ผู้ติดต่อ/บรรทัด/หมายเหตุไม่เปลี่ยน", up?.ok === false && after?.contactId === before?.contactId && after?.note === before?.note && after?.lines.length === 1 && after?.lines[0]?.description === "ใบเสนอราคาเดิม", { up, contact: after?.contactId, note: after?.note, lines: after?.lines.map((l: Any) => l.description) });
    const own = await mkExpense("ค่าใช้จ่ายร่าง", 10_000);
    const up2 = await exp.updateExpenseDoc(tid, SYS, own.id, { note: "แก้ร่างฝั่งจ่าย" });
    chk("MF1.2", "positive control: updateExpenseDoc บนร่างค่าใช้จ่าย ⇒ สำเร็จ", up2?.ok === true && (await docRow(own.id))?.note === "แก้ร่างฝั่งจ่าย", up2);
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "ใบแจ้งหนี้", qty: 1, unitPrice: 100_000, vatRateBp: 0 }], createdById: owner.id });
    await prisma.accountDocument.update({ where: { id: inv.id }, data: { status: "AWAITING_APPROVAL" } });
    const rj = await exp.rejectPurchaseOrder(tid, SYS, inv.id, "ตีกลับผ่านทางฝั่งจ่าย");
    const invAfter = await docRow(inv.id);
    chk("MF1.3", "rejectPurchaseOrder บนเอกสารรายรับที่รออนุมัติ ⇒ ปฏิเสธ · สถานะไม่เปลี่ยน", rj?.ok === false && invAfter?.status === "AWAITING_APPROVAL", { rj, st: invAfter?.status });
    const ea = src("src/lib/modules/account/expense-actions.ts");
    chk("MF1.4", "หน้าจอ: แก้/ส่งอนุมัติ/อนุมัติ/ตีกลับ/แปลง/รับทรัพย์สิน ของฝั่งจ่ายตรวจชนิดเอกสารจริง (assertAccountCanDocId)", ["updateExpenseDocAction", "submitApprovalAction", "approvePOAction", "rejectPOAction", "convertPOAction", "markAssetReceivedAction", "issueExpenseDocAction"].every((fn) => {
      const body = ea.slice(ea.indexOf(`export async function ${fn}`), ea.indexOf("\n}\n", ea.indexOf(`export async function ${fn}`)));
      return /assertExpenseDocId\(/.test(body);
    }), null);
  }

  // ═══ MF2 ═══
  if (on("MF2")) {
    console.log("\nMF2 เอกสารประจำออกอัตโนมัติตรวจวงเงินรายคน:");
    const RS: Any = await import("@/lib/modules/account/recurring-shared" as string);
    const LVR: Any = await import("@/lib/modules/account/legal-values" as string);
    const tpl = (satang: number) => RS.parseRecurringTemplate({ priceMode: "EXCL_VAT", lines: [{ name: "ค่าบริการรายเดือน", description: "", qty: 1, unitName: "เดือน", unitPriceSatang: satang, vatRateBp: 0, discountSatang: 0, productId: null, accountId: expLedger.id }], dueDays: 7 }, LVR.vatRuleFrom(LVR.EMPTY_BOOK_LEGAL, new Date()));
    const capped = await mkStaff("mf2cap", { "account.expense.view": true, "account.expense.create": true, "account.expense.issue": true, [PM.APPROVE_CAP_KEY]: 100_000 });
    const now0 = new Date();
    const start = new Date(Date.UTC(now0.getUTCFullYear(), now0.getUTCMonth(), 1));
    const mkRule = async (name: string, satang: number) => {
      const r = await acc.createRecurringRule(tid, SYS, { name: `${name} ${stamp}`, docType: "EXPENSE", contactId: vJur.id, template: tpl(satang), frequency: "MONTHLY", dayOfMonth: 1, weekday: null, startDate: start, endDate: null, leadDays: 0, autoApprove: true, active: true }, capped.id, { canIssue: true, userId: capped.id });
      if (!r.ok) throw new Error(`rule ${name}: ${r.reason}`);
      return r.id as string;
    };
    const runDoc = async (ruleId: string) => {
      const run = await prisma.accountRecurringRun.findFirst({ where: { ruleId } });
      return run ? prisma.accountDocument.findUnique({ where: { id: run.documentId }, select: { status: true, grandTotal: true, docNo: true } }) : null;
    };
    const bigRule = await mkRule("ค่าบริการใหญ่", 500_000);
    const sum1 = await acc.runRecurringRules(new Date(), { tenantId: tid, systemId: SYS, ruleId: bigRule });
    const d1 = await runDoc(bigRule);
    const note = await prisma.appNotification.findFirst({ where: { tenantId: tid, recipientUserId: capped.id, title: "เอกสารประจำรอตรวจ" }, orderBy: { createdAt: "desc" } });
    chk("MF2.1", "cron (ไม่มีผู้กด): ยอด ฿5,000 เกินวงเงิน ฿1,000 ของผู้เปิดออกอัตโนมัติ ⇒ ร่าง (ไม่ออก) + แจ้ง \"เอกสารประจำรอตรวจ\"", d1?.status === "DRAFT" && sum1.issued === 0 && !!note && /วงเงิน|เพดาน/.test(note.body ?? ""), { d1, sum1, note: note?.body });
    const smallRule = await mkRule("ค่าบริการเล็ก", 50_000);
    await acc.runRecurringRules(new Date(), { tenantId: tid, systemId: SYS, ruleId: smallRule });
    const d2 = await runDoc(smallRule);
    chk("MF2.2", "positive control: ยอด ฿500 (ในวงเงิน) ⇒ ออกอัตโนมัติ", d2?.status !== "DRAFT" && !!d2?.docNo, d2);
    const pressRule = await mkRule("ค่าบริการกดเอง", 500_000);
    await acc.runRecurringRules(new Date(), { tenantId: tid, systemId: SYS, ruleId: pressRule, canIssue: () => true, issuerUserId: capped.id });
    const d3 = await runDoc(pressRule);
    chk("MF2.3", "ผู้กด \"สร้างตอนนี้\" (วงเงิน ฿1,000) กดกฎยอด ฿5,000 ⇒ ร่าง", d3?.status === "DRAFT", d3);
    const ownerRule = await mkRule("ค่าบริการเจ้าของกด", 500_000);
    await acc.runRecurringRules(new Date(), { tenantId: tid, systemId: SYS, ruleId: ownerRule, canIssue: () => true, issuerUserId: owner.id });
    const d4 = await runDoc(ownerRule);
    chk("MF2.4", "positive control: เจ้าของร้านกด (ไม่จำกัด) ⇒ ออกได้", !!d4?.docNo && d4.status !== "DRAFT", d4);
    const rs = src("src/lib/modules/account/recurring-actions.ts");
    chk("MF2.5", "หน้าจอ \"สร้างตอนนี้\" ส่งผู้กด (issuerUserId) ไปตรวจวงเงิน", /issuerUserId: userId/.test(rs), null);
  }

  // ═══ MF3 ═══
  if (on("MF3")) {
    console.log("\nMF3 REST บันทึกผู้สร้าง = คนจริงเบื้องหลังคีย์:");
    const U = await mkStaff("mf3", Object.fromEntries(ALL_ACCOUNT.map((k) => [k, true])));
    const kU = await mkKey("mf3", ["account.doc.view", "account.doc.create", "account.expense.view", "account.expense.create", "account.expense.issue"], U.id);
    const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ของสั่งซื้อ", qty: 2, unitPrice: 10_000, vatRateBp: 0 }], createdById: owner.id });
    const poId = po.id ?? po.docId;
    await exp.submitForApproval(tid, SYS, poId);
    await exp.approvePurchaseOrder(tid, SYS, poId, owner.id);
    const cv = await call("POST", `/documents/${poId}/convert`, kU, {});
    const cvRow = cv.status === 200 ? await prisma.accountDocument.findUnique({ where: { id: cv.body.data.id }, select: { createdById: true } }) : null;
    chk("MF3.1", "REST แปลง PO → ซื้อ ⇒ createdById = ผู้ออกคีย์", cvRow?.createdById === U.id, { status: cv.status, cvRow, err: cv.body?.error });
    const qt = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "เสนอราคา", qty: 1, unitPrice: 20_000, vatRateBp: 0 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, qt.id);
    const cq = await call("POST", `/documents/${qt.id}/convert`, kU, { toType: "INVOICE" });
    const cqRow = cq.status === 200 ? await prisma.accountDocument.findUnique({ where: { id: cq.body.data.id }, select: { createdById: true } }) : null;
    chk("MF3.2", "REST แปลงใบเสนอราคา → ใบแจ้งหนี้ ⇒ createdById = ผู้ออกคีย์", cqRow?.createdById === U.id, { status: cq.status, cqRow, err: cq.body?.error });
    const po2 = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vJur.id, vatMode: "NONE", lines: [{ description: "ของรับเข้า", qty: 3, unitPrice: 5_000, vatRateBp: 0 }], createdById: owner.id });
    const po2Id = po2.id ?? po2.docId;
    await exp.submitForApproval(tid, SYS, po2Id);
    await exp.approvePurchaseOrder(tid, SYS, po2Id, owner.id);
    const gr = await call("POST", `/purchase-orders/${po2Id}/goods-receipts`, kU, {});
    const grId = gr.body?.data?.id ?? gr.body?.data?.grId ?? gr.body?.data?.goodsReceiptId;
    const grRow = grId ? await prisma.accountDocument.findUnique({ where: { id: grId }, select: { createdById: true } }) : null;
    chk("MF3.3", "REST สร้างใบรับสินค้าจาก PO ⇒ createdById = ผู้ออกคีย์", grRow?.createdById === U.id, { status: gr.status, data: gr.body?.data, err: gr.body?.error, grRow });
    const fw = src("src/lib/modules/account/api/ops/files-write.ts");
    const t6a = src("src/lib/modules/account/api/ops/t6a.ts");
    const dw = src("src/lib/modules/account/api/ops/documents-write.ts");
    chk("MF3.4", "ทางที่เหลือ (inbox สร้างรายจ่าย · ใบรับสินค้า → ซื้อ) ส่ง actorHumanId(actor) · ไม่มี null ตายตัว", !/convertPurchaseOrder\(tenantId, systemId, id, null\)/.test(dw) && !/convertDocument\([^)]*, null\)/.test(dw) && /createExpenseFromAttachment\([\s\S]{0,900}actorHumanId\(actor\),\s*\)/.test(fw) && /convertGoodsReceipt\(ctxOf\(actor\), params\.id \?\? "", actorHumanId\(actor\)\)/.test(t6a) && /createdById: actorHumanId\(actor\) \}\)/.test(t6a), null);
  }

  // ═══ MF4 ═══
  if (on("MF4")) {
    console.log("\nMF4 บัตรของขวัญ: จุดขายรุ่นเดิม (แถวชำระ) + REST wallet.apply:");
    const mq = (await import("./member-qc-env.mts" as string)) as Any;
    const scope = await mq.resolveMemberScope(prisma);
    if (!scope) {
      chk("MF4.0", "ร้านสมาชิก QC (seed-member-qc) มีอยู่", false, "ยังไม่ได้ seed-member-qc");
    } else {
      const P = prisma as Any;
      const mtid = scope.tenantId as string;
      const MSYS = scope.systemId as string;
      const POS = scope.systems.POS as string;
      const PT = scope.systems.POINT as string;
      const E = JSON.parse(readFileSync(mq.MQC.expectedPath, "utf8"));
      const pos: Any = await import("@/lib/modules/pos/service" as string);
      const PR: Any = await import("@/lib/modules/member/profile" as string);
      const G: Any = await import("@/lib/modules/giftcard" as string);
      const W: Any = await import("@/lib/modules/member/wallet" as string);
      const mm = (await prisma.membership.findFirst({ where: { tenantId: mtid, userId: E.users.owner.userId } }))!;
      const mOwner = { userId: E.users.owner.userId as string, role: mm.role as string, unitAccess: mm.unitAccess as string[], permissions: mm.permissions as Record<string, unknown> };
      const mctx = { tenantId: mtid, systemId: MSYS, actorUserId: mOwner.userId };
      const gctx = { tenantId: mtid, systemId: MSYS, posSystemId: POS, actorUserId: mOwner.userId };
      const gs0 = await G.getSettings(gctx);
      if (!gs0.enabled) {
        await G.setSettings(gctx, mOwner, { ...gs0, enabled: true });
        memberCleanup.push(async () => void (await G.setSettings(gctx, mOwner, gs0)));
      }
      const made = { sales: [] as string[], cards: [] as string[], customers: [] as string[] };
      memberCleanup.push(async () => {
        const d = async (f: () => Promise<unknown>) => { try { await f(); } catch { /* */ } };
        const cards = await P.giftCard.findMany({ where: { id: { in: made.cards } }, select: { id: true, saleId: true } }).catch(() => []);
        for (const c of cards) if (c.saleId) made.sales.push(c.saleId);
        await d(() => P.giftCardTxn.deleteMany({ where: { giftCardId: { in: made.cards } } }));
        await d(() => P.posPayment.updateMany({ where: { giftCardId: { in: made.cards } }, data: { giftCardId: null, giftCardTxnId: null } }));
        await d(() => P.giftCard.deleteMany({ where: { id: { in: made.cards } } }));
        const sids = [...new Set(made.sales)];
        if (sids.length) {
          const leds = await prisma.pointLedger.findMany({ where: { tenantId: mtid, refId: { in: sids } }, select: { id: true } }).catch(() => [] as Any[]);
          await d(() => P.pointLot.deleteMany({ where: { ledgerId: { in: leds.map((l: Any) => l.id) } } }));
          await d(() => prisma.pointLedger.deleteMany({ where: { id: { in: leds.map((l: Any) => l.id) } } }));
          await d(() => P.accountJournalLine.deleteMany({ where: { entry: { refType: "PosSale", refId: { in: sids } } } }));
          await d(() => P.accountJournalEntry.deleteMany({ where: { tenantId: mtid, refType: "PosSale", refId: { in: sids } } }));
          await d(() => P.memberActivity.deleteMany({ where: { tenantId: mtid, refType: "PosSale", refId: { in: sids } } }));
          await d(() => P.posPayment.deleteMany({ where: { saleId: { in: sids } } }));
          await d(() => P.posSaleLine.deleteMany({ where: { saleId: { in: sids } } }));
          await d(() => prisma.posSale.deleteMany({ where: { id: { in: sids } } }));
        }
        for (const mdl of ["pointLot", "pointLedger", "pointBalance", "memberConsent", "memberAttribution", "memberTierHistory", "memberActivity", "memberAccessLog"]) await d(() => P[mdl].deleteMany({ where: { customerId: { in: made.customers } } }));
        await d(() => prisma.customer.deleteMany({ where: { id: { in: made.customers } } }));
      });
      const c = await PR.createMember(mctx, mOwner, { phone: `0897${String(Date.now() % 1_000_000).padStart(6, "0")}`, firstName: "บัตรของขวัญ", lastName: "RV2", source: "WALK_IN", homeUnitId: E.units.patong });
      made.customers.push(c.customerId);
      const sellCard = async (k: string, satang: number) => {
        const g = await G.sell(gctx, mOwner, { satang, payMethods: [{ type: "CASH", amountSatang: satang }], unitId: E.units.patong, buyerCustomerId: c.customerId, recipient: { customerId: c.customerId }, idempotencyKey: `rv2-gc-${k}-${stamp}` });
        made.cards.push(g.giftCardId);
        if (g.saleId) made.sales.push(g.saleId);
        return g as { giftCardId: string; number: string; pin: string };
      };
      const lines = [{ name: "เช่าอุปกรณ์ RV2", qty: 1, unitPriceSatang: 60_000 }];
      const bal = async (id: string) => (await P.giftCard.findUnique({ where: { id }, select: { balanceSatang: true } }))?.balanceSatang;

      // ── จุดขายรุ่นเดิม: ตัวแบ่งแถวชำระ (ใช้ใน registerSaleAction / posQuoteAction) ──
      const gc1 = await sellCard("a", 40_000);
      await tryChk("MF4.1", "จุดขายรุ่นเดิม: บัตร ฿400 กับบิล ฿600 ⇒ แถวชำระ GIFT_CARD ฿400 + เงินสด ฿200 · ทางส่วนลดถูกถอด (ไม่มี memberChoices.giftCard)", async () => {
        const L: Any = await import("@/lib/modules/pos/legacy-giftcard" as string);
        const split = L.legacyGiftCardSplit({ voucherIds: [], points: 0, giftCard: { number: gc1.number, pin: gc1.pin, satang: 40_000 } });
        const pm = L.legacyPayMethods("CASH", 60_000, split.gift);
        return [!split.choices?.giftCard && pm.dueSatang === 20_000 && pm.payMethods.length === 2 && pm.payMethods[0].type === "GIFT_CARD" && pm.payMethods[0].amountSatang === 40_000 && pm.payMethods[0].giftCard?.pin === gc1.pin && pm.payMethods[1].type === "CASH" && pm.payMethods[1].amountSatang === 20_000, { split, pm }];
      });
      await tryChk("MF4.2", "ขายจริงด้วยแถวที่ตัวแบ่งสร้าง (createSale ตัวเดียวกับหน้าขายใหม่) ⇒ PAID · บัตรเหลือ 0 · แถว GIFT_CARD ผูกบัตร · ส่วนลดบิล = 0 (ไม่ใช่ส่วนลด)", async () => {
        const L: Any = await import("@/lib/modules/pos/legacy-giftcard" as string);
        const split = L.legacyGiftCardSplit({ voucherIds: [], points: 0, giftCard: { number: gc1.number, pin: gc1.pin, satang: 40_000 } });
        const pm = L.legacyPayMethods("CASH", 60_000, split.gift);
        const s = await pos.createSale({ tenantId: mtid, unitId: E.units.patong, systemId: POS, pointSystemId: PT, memberSystemId: MSYS, memberId: c.customerId, memberChoices: split.choices, sourceModule: "POS", idempotencyKey: `pos1:rv2-legacy-${stamp}`, lines, payMethods: pm.payMethods });
        made.sales.push(s.saleId);
        const row = await prisma.posSale.findUnique({ where: { id: s.saleId }, include: { payments: true } }) as Any;
        const gpay = row?.payments.find((p: Any) => p.type === "GIFT_CARD");
        return [row?.status === "PAID" && (await bal(gc1.giftCardId)) === 0 && gpay?.amountSatang === 40_000 && gpay?.giftCardId === gc1.giftCardId && (row?.discountSatang ?? 0) === 0 && row?.grandTotalSatang === 60_000, { st: row?.status, disc: row?.discountSatang, gt: row?.grandTotalSatang, pays: row?.payments.map((p: Any) => [p.type, p.amountSatang, !!p.giftCardId]) }];
      });
      await tryChk("MF4.3", "บัตรยอดเกินบิล: ใช้บัตรเท่ายอดบิล ไม่มีแถวเงินสด (ยอดคงเหลือ 0)", async () => {
        const L: Any = await import("@/lib/modules/pos/legacy-giftcard" as string);
        const pm = L.legacyPayMethods("PROMPTPAY", 30_000, { number: "GC-X", pin: "1234", satang: 90_000 });
        return [pm.payMethods.length === 1 && pm.payMethods[0].amountSatang === 30_000 && pm.dueSatang === 0, pm];
      });
      const ui = src("src/lib/modules/pos/register-ui.tsx");
      const act = src("src/lib/actions/pos.ts");
      chk("MF4.4", "หน้าขายรุ่นเดิม: quote/ขาย ใช้ตัวแบ่ง (ไม่ส่งบัตรเป็นส่วนลด) · จอชำระแสดงยอดบัตร + ยอดที่ต้องเก็บ", /legacyGiftCardSplit/.test(act) && /legacyPayMethods/.test(act) && /giftCardSatang/.test(ui) && /dueSatang/.test(ui), null);

      // ── REST wallet.apply: บัตรเป็นการชำระ (giftcard.use = ทางเดียวกับ REST giftcards.use · VAT ตอนใช้ B2 5e) ──
      const gc2 = await sellCard("b", 25_000);
      const s2 = await pos.createSale({ tenantId: mtid, unitId: E.units.patong, systemId: POS, pointSystemId: PT, memberSystemId: MSYS, memberId: c.customerId, sourceModule: "POS", idempotencyKey: `pos1:rv2-wallet-${stamp}`, lines, payMethods: [{ type: "CASH", amountSatang: 60_000 }] });
      made.sales.push(s2.saleId);
      // ORACLE-EDIT (audit 1214 RV3 · S2): บิล s2 เป็น PosSale ของ SHARK ที่ลงบัญชีขายเต็มยอดด้วยแถวเงินสดแล้ว — ตัดบัตรผ่าน wallet.apply ที่นี่
      //   (giftcard.use ลงรายได้+ภาษีขายอีกรอบ) = นับซ้ำ ⇒ ปฏิเสธ · บัตรบนบิล SHARK = แถวชำระ GIFT_CARD (MF4.1/4.2) · บิลภายนอกตัดได้ (rv3 S2.2) ◂
      await tryChk("MF4.5", "REST wallet.apply + giftCard บนบิล SHARK POS ⇒ ปฏิเสธ (ไม่ลงรายได้ซ้ำ) · บัตรไม่ถูกตัด · ไม่มีรายการ USE ของบิลนั้น", async () => {
        let err = "";
        try {
          await W.applyOnSaleStandalone(mctx, { saleId: s2.saleId, customerId: c.customerId, unitId: E.units.patong, cart: { unitId: E.units.patong, lines: [{ name: "เช่าอุปกรณ์ RV2", qty: 1, unitPriceSatang: 60_000 }] }, choices: { giftCard: { number: gc2.number, pin: gc2.pin, satang: 25_000 } }, giftCardAsTender: true });
        } catch (e) {
          err = (e as Error).message;
        }
        const used = await P.giftCardTxn.count({ where: { giftCardId: gc2.giftCardId, type: "USE", refId: s2.saleId } });
        return [/แถวชำระ/.test(err) && (await bal(gc2.giftCardId)) === 25_000 && used === 0, { err, used }];
      });
      const wop = src("src/lib/modules/member/api/ops/wallet.ts");
      chk("MF4.6", "REST wallet.apply ส่ง giftCardAsTender: true", /giftCardAsTender: true/.test(wop), null);
    }
  }

  // ═══ SF1 ═══
  if (on("SF1")) {
    console.log("\nSF1 50 ทวิที่ออกให้ผู้ขาย = ฝั่งรายจ่าย:");
    const ym = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
    const p = await payVendor({ vendorId: vJur.id, ym, d: 2, base: 1_000_000, wht: 30_000, rateBp: 300, incomeType: "M40_8", key: `sf1-${stamp}` });
    const kSales = await mkKey("sf1-sales", ["account.doc.view", "account.doc.create"]);
    const kExp = await mkKey("sf1-exp", ["account.expense.view"]);
    const g1 = await call("GET", `/documents/${p.certId}`, kSales);
    chk("SF1.1", "คีย์ฝั่งขาย (doc.view) อ่าน 50 ทวิที่ออกให้ผู้ขาย ⇒ 404 (ไม่เห็นชื่อ/เลขภาษี/ฐานของผู้ขาย)", g1.status === 404, { status: g1.status, name: g1.body?.data?.contact?.name });
    const g2 = await call("GET", `/documents/${p.certId}`, kExp);
    chk("SF1.2", "คีย์ฝั่งจ่าย (expense.view) อ่านได้ (200)", g2.status === 200, { status: g2.status, err: g2.body?.error });
    const l1 = await call("GET", `/documents?type=WHT_CERT`, kSales);
    const ids = (l1.body?.data ?? []).map((r: Any) => r.id);
    chk("SF1.3", "รายการเอกสารของคีย์ฝั่งขาย ไม่มี 50 ทวิ ทิศ IN", !ids.includes(p.certId), { status: l1.status, n: ids.length, err: l1.body?.error });
    const DS: Any = await import("@/lib/modules/account/doc-side" as string);
    chk("SF1.4", "ตัวตัดสินฝั่ง: WHT_CERT IN = รายจ่าย · OUT = รายรับ", DS.isExpenseSideDoc?.("WHT_CERT", "IN") === true && DS.isExpenseSideDoc?.("WHT_CERT", "OUT") === false && DS.isExpenseSideDoc?.("EXPENSE", "IN") === true && DS.isExpenseSideDoc?.("INVOICE", "OUT") === false, null);
  }

  // ═══ SF3 ═══
  if (on("SF3")) {
    console.log("\nSF3 ลายนิ้วมือการอนุมัติ:");
    const AP: Any = await import("@/lib/modules/account/approval-chain" as string);
    const mgrU = await prisma.user.create({ data: { email: `rv2-mgr-${stamp}@qc.local`, name: "ผู้จัดการ RV2" } });
    await prisma.membership.create({ data: { userId: mgrU.id, tenantId: tid, role: "MANAGER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    const sv = await AP.saveApprovalConfig({ role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} }, ctx, { enabled: true, rules: [{ id: "EXH", docTypes: ["EXPENSE"], minSatang: 0, steps: [{ roleKey: "MANAGER" }] }] });
    chk("SF3.0", "ฟิกซ์เจอร์: สายอนุมัติค่าใช้จ่าย 1 ขั้น", sv.ok, sv);
    const st = async (id: string) => AP.chainState(ctx, await prisma.accountDocument.findUnique({ where: { id }, select: { id: true, docType: true, grandTotal: true } }));
    const approve = async (id: string) => AP.decideApproval(ctx, id, { userId: mgrU.id }, "APPROVE");
    const d1 = await mkExpense("SF3 บัญชีผู้รับเงิน", 200_000);
    const a1 = await approve(d1.id);
    const s1a = await st(d1.id);
    await prisma.accountContact.update({ where: { id: vJur.id }, data: { payAccountNo: `9${stamp.slice(-8)}`, payBankCode: "004" } });
    const s1b = await st(d1.id);
    chk("SF3.1", "อนุมัติแล้วเปลี่ยนบัญชีธนาคารของผู้รับเงิน ⇒ การอนุมัติเดิมไม่นับ", a1.ok && s1a.complete && !s1b.complete, { a1: a1.ok, before: s1a.complete, after: s1b.complete });
    const d2 = await mkExpense("SF3 ไฟล์แนบ", 200_000);
    await approve(d2.id);
    const s2a = await st(d2.id);
    await prisma.accountAttachment.create({ data: { tenantId: tid, systemId: SYS, documentId: d2.id, fileName: "invoice-x.pdf", fileUrl: "local://rv2/invoice-x.pdf", mimeType: "application/pdf", sizeBytes: 1234, sha256: createHash("sha256").update(stamp).digest("hex") } });
    const s2b = await st(d2.id);
    chk("SF3.2", "อนุมัติแล้วแนบไฟล์ใหม่ (เปลี่ยนหลักฐาน) ⇒ การอนุมัติเดิมไม่นับ", s2a.complete && !s2b.complete, { before: s2a.complete, after: s2b.complete });
    const d3 = await mkExpense("SF3 ภาษีซื้อ/วันที่ใบผู้ขาย", 200_000);
    await approve(d3.id);
    const s3a = await st(d3.id);
    await prisma.accountDocument.update({ where: { id: d3.id }, data: { vendorInvoiceDate: new Date("2026-01-05T00:00:00Z"), projectCode: "PRJ-RV2" } });
    const s3b = await st(d3.id);
    chk("SF3.3", "อนุมัติแล้วเปลี่ยนวันที่ใบผู้ขาย/โครงการระดับเอกสาร ⇒ การอนุมัติเดิมไม่นับ", s3a.complete && !s3b.complete, { before: s3a.complete, after: s3b.complete });
    const d4 = await mkExpense("SF3 hash จากฟอร์ม", 200_000);
    const seen = (await st(d4.id)).contentHash;
    await exp.updateExpenseDoc(tid, SYS, d4.id, { note: "แก้หลังผู้อนุมัติเปิดดู" });
    const a4 = await AP.decideApproval(ctx, d4.id, { userId: mgrU.id }, "APPROVE", null, { expectedHash: seen ?? "hash-ที่ผู้อนุมัติเห็น" });
    const s4 = await st(d4.id);
    chk("SF3.4", "ผู้อนุมัติกดจากหน้าที่เปิดก่อนเอกสารถูกแก้ (hash ไม่ตรง) ⇒ ปฏิเสธ · ไม่มีแถวอนุมัติ", !a4.ok && !s4.complete && typeof seen === "string", { a4, seen: typeof seen, after: s4.complete });
    const a4b = await AP.decideApproval(ctx, d4.id, { userId: mgrU.id }, "APPROVE", null, { expectedHash: (await st(d4.id)).contentHash });
    chk("SF3.5", "positive control: hash ปัจจุบัน ⇒ อนุมัติได้", a4b.ok && (await st(d4.id)).complete, a4b);
    const d5 = await mkExpense("SF3 แถวเก่า", 200_000);
    await prisma.accountDocApproval.create({ data: { tenantId: tid, systemId: SYS, documentId: d5.id, ruleId: "EXH", step: 1, totalSteps: 1, action: "APPROVE", amountSatang: 200_000, actorId: mgrU.id } });
    const s5 = await st(d5.id);
    chk("SF3.6", "แถวอนุมัติรุ่นเก่า (ไม่มี hash) บนร่างที่ยังเปิด ⇒ ไม่นับ (ต้องอนุมัติใหม่)", !s5.complete, { complete: s5.complete });
    const t6 = src("src/lib/modules/account/t6-actions.ts");
    const ui = src("src/components/account-v2/DocDetailPage.tsx");
    chk("SF3.7", "หน้าจอส่ง contentHash จากฟอร์มของผู้อนุมัติ · action ส่งต่อเป็น expectedHash", /name="contentHash"/.test(ui) && /expectedHash/.test(t6), null);
    await AP.saveApprovalConfig({ role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} }, ctx, { enabled: false }); // ส่วนถัดไปไม่ใช้สาย
  }

  // ═══ SF2 ═══
  if (on("SF2")) {
    console.log("\nSF2 ยกเลิกเอกสารฝั่งรายรับต้องดูได้:");
    const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "ใบแจ้งหนี้ SF2", qty: 1, unitPrice: 50_000, vatRateBp: 0 }], createdById: owner.id });
    await acc.issueDocument(tid, SYS, inv.id);
    const kVoid = await mkKey("sf2-void", ["account.doc.void"]);
    const v1 = await call("POST", `/documents/${inv.id}/void`, kVoid, { confirm: true, reason: "ทดสอบ SF2" });
    const st1 = (await docRow(inv.id))?.status;
    chk("SF2.1", "คีย์ doc.void อย่างเดียว (ดูฝั่งรายรับไม่ได้) ยกเลิกใบแจ้งหนี้ ⇒ 404 · ใบไม่ถูกยกเลิก", v1.status === 404 && st1 !== "VOIDED", { status: v1.status, st1, err: v1.body?.error });
    const kVoid2 = await mkKey("sf2-void2", ["account.doc.void", "account.doc.view"]);
    const v2 = await call("POST", `/documents/${inv.id}/void`, kVoid2, { confirm: true, reason: "ทดสอบ SF2 positive" });
    chk("SF2.2", "positive control: doc.void + doc.view ⇒ ยกเลิกได้", v2.status === 200 && (await docRow(inv.id))?.status === "VOIDED", { status: v2.status, err: v2.body?.error });
    const a = src("src/lib/modules/account/actions.ts");
    const body = a.slice(a.indexOf("export async function voidDocumentAction"), a.indexOf("\n}\n", a.indexOf("export async function voidDocumentAction")));
    chk("SF2.3", "หน้าจอ voidDocumentAction ตรวจ doc.view ตามฝั่งของเอกสาร", /assertAccountCanDocId\(auth, "account\.doc\.view"/.test(body), null);
  }

  // ═══ SF4 + SF5 ═══
  if (on("SF4")) {
    console.log("\nSF4 วงเงินตรวจซ้ำใต้ล็อกแถว · SF5 คีย์ไม่รู้ผู้ออก:");
    const capped = await mkStaff("sf4cap", { "account.expense.view": true, "account.expense.create": true, "account.expense.issue": true, [PM.APPROVE_CAP_KEY]: 100_000 });
    const capM = { role: "STAFF", unitAccess: ["*"], permissions: { "account.expense.issue": true, [PM.APPROVE_CAP_KEY]: 100_000 } };
    const d = await mkExpense("SF4 ยอดเปลี่ยนหลังตรวจ", 50_000);
    await exp.updateExpenseDoc(tid, SYS, d.id, { lines: [expLine("SF4 ยอดเปลี่ยนหลังตรวจ", 500_000)] }); // ยอดขึ้นหลังด่านนอก tx ผ่านไปแล้ว
    const r1 = await exp.issueExpenseDoc(tid, SYS, d.id, { personCap: { m: capM } });
    chk("SF4.1", "ออกด้วย personCap (วงเงิน ฿1,000) ใบที่ยอดเป็น ฿5,000 ตอนออก ⇒ ปฏิเสธใน tx · ยังร่าง", !r1.ok && /วงเงิน/.test(r1.reason ?? "") && (await docRow(d.id))?.status === "DRAFT", r1);
    const r2 = await exp.issueExpenseDoc(tid, SYS, d.id, { personCap: { m: null } });
    chk("SF4.2", "personCap ไม่รู้ตัวคน (m null) ⇒ ปฏิเสธ (ชนิดมีวงเงิน)", !r2.ok, r2);
    const d2 = await mkExpense("SF4 ในวงเงิน", 50_000);
    const r3 = await exp.issueExpenseDoc(tid, SYS, d2.id, { personCap: { m: capM } });
    chk("SF4.3", "positive control: ยอดในวงเงิน ⇒ ออกได้", r3.ok, r3);
    const es = src("src/lib/modules/account/expense.ts");
    const issueBody = es.slice(es.indexOf("export async function issueExpenseDoc"), es.indexOf("export async function issueExpenseDoc") + 3000);
    const updBody = es.slice(es.indexOf("export async function updateExpenseDoc"), es.indexOf("export async function updateExpenseDoc") + 2500);
    chk("SF4.4", "issueExpenseDoc / updateExpenseDoc ล็อกแถวเอกสารก่อนอ่าน · ผู้เรียก (หน้าจอ ×2 · REST) ส่ง personCap", /lockDocumentRow\(tx, tenantId, systemId, id\)/.test(issueBody) && /lockDocumentRow\(tx, tenantId, systemId, id\)/.test(updBody) && /personCap: \{ m: mc\(auth\) \}/.test(src("src/lib/modules/account/expense-actions.ts")) && /personCap: \{ m: mc\(auth\) \}/.test(src("src/lib/modules/account/editor-actions.ts")) && /personCap: \{ m: await personCapMembership\(actor\) \}/.test(src("src/lib/modules/account/api/ops/documents-write.ts")), null);
    void capped;
    // SF5
    const legacy = (await ak.createApiKey({ tenantId: tid }, `RV2 legacy ${stamp}`, { scopes: ["account.expense.view", "account.expense.create", "account.expense.issue", "account.doc.view"], systemId: SYS })) as Any;
    const d3 = await mkExpense("SF5 คีย์เก่า", 50_000);
    const i3 = await call("POST", `/documents/${d3.id}/issue`, legacy.rawKey, {});
    chk("SF5.1", "คีย์รุ่นเดิม (ไม่รู้ผู้ออก) ออกค่าใช้จ่าย ⇒ 403 · ข้อความให้ออกคีย์ใหม่ · ยังร่าง", i3.status === 403 && /ออกคีย์ใหม่/.test(i3.body?.error?.message_th ?? "") && (await docRow(d3.id))?.status === "DRAFT", { status: i3.status, err: i3.body?.error });
    const ownerKeyRaw = await mkKey("sf5-owner", ["account.expense.view", "account.expense.create", "account.expense.issue"]);
    const d4 = await mkExpense("SF5 คีย์เจ้าของ", 50_000);
    const i4 = await call("POST", `/documents/${d4.id}/issue`, ownerKeyRaw, {});
    chk("SF5.2", "positive control: คีย์ที่เจ้าของออก ⇒ 200", i4.status === 200, { status: i4.status, err: i4.body?.error });
    const AC: Any = await import("@/lib/modules/account/access" as string);
    const keysRows = await prisma.apiKey.findMany({ where: { tenantId: tid, revokedAt: null }, select: { id: true, scopesJson: true, createdById: true } });
    const flags = await AC.accountKeysNeedReissue(tid, keysRows.map((k: Any) => ({ id: k.id, scopes: k.scopesJson as string[] })));
    chk("SF5.3", "หน้าตั้งค่าคีย์: คีย์ไม่รู้ผู้ออกที่มีสิทธิ์ออก/อนุมัติ ติดธง \"ควรออกคีย์ใหม่\" · คีย์ที่รู้ผู้ออกไม่ติด", flags.has(legacy.id) && keysRows.filter((k: Any) => k.createdById).every((k: Any) => !flags.has(k.id)), { n: flags.size });
  }

  // ═══ SF6 ═══
  if (on("SF6")) {
    console.log("\nSF6 เอาวงเงินเพื่อนร่วมงานออก = ยกระดับ:");
    const SS: Any = await import("@/lib/staff/service" as string);
    const PSV: Any = await import("@/lib/modules/account/permissions-service" as string);
    const A = await mkStaff("sf6a", { "settings.staff.write": true, "account.settings.manage": true, "account.expense.view": true, "account.expense.approve": true, [PM.APPROVE_CAP_KEY]: 5_000_000 });
    const T = await mkStaff("sf6t", { "account.expense.view": true, "account.expense.approve": true, [PM.APPROVE_CAP_KEY]: 1_000_000 });
    const capOfT = async () => ((await prisma.membership.findUnique({ where: { id: T.mid }, select: { permissions: true } }))?.permissions as Any)?.[PM.APPROVE_CAP_KEY];
    const r1 = await PSV.setApprovalCap(ctx, A.id, T.mid, null);
    chk("SF6.1", "พนักงานเพดาน ฿50,000 ล้างเพดานของเพื่อน (= ไม่จำกัด) ⇒ ปฏิเสธ · เพดานยังเดิม", !r1.ok && (await capOfT()) === 1_000_000, { r1, cap: await capOfT() });
    const r2 = await SS.updateStaffAccess({ tenantId: tid, actorUserId: A.id, membershipId: T.mid, permissions: { "account.expense.view": true, "account.expense.approve": true } });
    chk("SF6.2", "ทาง staff/service ตรง (ชุดสิทธิ์ไม่มีเพดาน) ⇒ ปฏิเสธ", !r2.ok && (await capOfT()) === 1_000_000, r2);
    const r3 = await PSV.setApprovalCap(ctx, A.id, T.mid, 2_000_000);
    chk("SF6.3", "positive control: ตั้งเพดานใหม่ที่ไม่เกินของตัวเอง ⇒ ได้", r3.ok && (await capOfT()) === 2_000_000, r3);
    const r4 = await PSV.setApprovalCap(ctx, owner.id, T.mid, null);
    chk("SF6.4", "positive control: เจ้าของร้านเอาเพดานออกได้", r4.ok && (await capOfT()) === undefined, r4);
    const r5 = await PSV.revokeAccountAccess(ctx, A.id, (await mkStaff("sf6r", { "account.expense.view": true, [PM.APPROVE_CAP_KEY]: 1_000_000 })).mid);
    chk("SF6.5", "ถอดสิทธิ์บัญชีของคนที่มีเพดาน (โดยผู้มีเพดาน) ไม่ถูกนับเป็นการยกระดับ", r5.ok, r5);
  }

  // ═══ SF7 ═══
  if (on("SF7")) {
    console.log("\nSF7 เงินเดือนไม่ตกไปสมุดที่เจ้าของยกเลิกการเชื่อม:");
    const sysSvc: Any = await import("@/lib/modules/system/service" as string);
    const HRP: Any = await import("@/lib/modules/hr/payroll" as string);
    const hr = await sysSvc.createSystem(tid, "HR", `HR RV2 ${stamp}`);
    const b0 = await HRP.payrollV1BookOf({ tenantId: tid, systemId: hr.id });
    chk("SF7.0", "positive control: ไม่เคยเชื่อม + สมุดเล่มเดียว ⇒ ลงสมุดเล่มนั้น (ทางเดิม)", b0.id === SYS, b0);
    await prisma.accountSystemLink.create({ data: { tenantId: tid, systemId: SYS, linkedKind: "HR", linkedId: hr.id, enabled: false, updatedById: owner.id } });
    const b1 = await HRP.payrollV1BookOf({ tenantId: tid, systemId: hr.id });
    chk("SF7.1", "เจ้าของยกเลิกการเชื่อม (แถวเชื่อม enabled=false) ⇒ ไม่ลง · มีเหตุผล", b1.id === null && /ยกเลิกการเชื่อม/.test(b1.why ?? ""), b1);
  }

  // ═══ SF8 ═══
  if (on("SF8")) {
    console.log("\nSF8 หน้าหลักบัญชีไม่โชว์ตัวเลขรายรับให้ผู้ดูฝั่งรายจ่ายอย่างเดียว:");
    const ui = src("src/lib/modules/account/ui.tsx");
    chk("SF8.1", "การ์ดขายอะไรดีสุด/ขายใครมากสุด = seeRev · รายได้ตามหมวด = visible.pnl", /\{seeRev && \(\s*<TopListCard testId="top-products"/.test(ui) && /\{seeRev && \(\s*<TopListCard testId="top-customers"/.test(ui) && /\{visible\.pnl && \(\s*<TopListCard testId="top-income"/.test(ui), null);
    const ser = src("src/lib/modules/account/api/serialize.ts");
    chk("SF8.2", "REST ภาพรวม: topProducts เฉพาะผู้ดูฝั่งรายรับ", /\.\.\.\(seeRev \? \{ topCustomers, topProducts \} : \{\}\)/.test(ser), null);
  }

  // ═══ SF9 ═══
  if (on("SF9")) {
    console.log("\nSF9 ผลของ REST contacts.create/update + ลิงก์ปฏิทิน ตามฝั่ง:");
    const unpaid = await mkExpense("SF9 ค้างจ่าย", 120_000);
    await exp.issueExpenseDoc(tid, SYS, unpaid.id);
    const kRev = await mkKey("sf9-rev", ["account.contact.manage", "account.contact.view", "account.doc.view"]);
    const up = await call("PATCH", `/contacts/${vJur.id}`, kRev, { note: "แก้จาก SF9" });
    chk("SF9.1", "คีย์ฝั่งรายรับแก้ผู้ขาย ⇒ ผลไม่มียอดค้างจ่าย/เอกสารฝั่งจ่ายล่าสุด", up.status === 200 && up.body?.data?.payableSatang === 0 && (up.body?.data?.lastDocument == null || !["EXPENSE", "PURCHASE", "WHT_CERT"].includes(up.body.data.lastDocument.type)), { status: up.status, pay: up.body?.data?.payableSatang, last: up.body?.data?.lastDocument, err: up.body?.error });
    const kAll = await mkKey("sf9-all", ["account.contact.manage", "account.contact.view", "account.doc.view", "account.expense.view"]);
    const up2 = await call("PATCH", `/contacts/${vJur.id}`, kAll, { note: "แก้จาก SF9 (ทั้งสองฝั่ง)" });
    chk("SF9.2", "positive control: คีย์ที่ดูฝั่งจ่ายได้ ⇒ เห็นยอดค้างจ่าย", up2.status === 200 && (up2.body?.data?.payableSatang ?? 0) > 0, { status: up2.status, pay: up2.body?.data?.payableSatang });
    const cal = src("src/lib/modules/calendar/links.ts");
    chk("SF9.3", "ลิงก์ปฏิทิน/เลขา: เอกสารตามฝั่ง (isExpenseSideDoc · doc.view / expense.view)", /isExpenseSideDoc\(d\.docType, d\.direction\) \? seeExp : seeRev/.test(cal) && /account\.expense\.view/.test(cal), null);
  }

  // ═══ SF10 ═══
  if (on("SF10")) {
    console.log("\nSF10 รันแปลงสิทธิ์ซ้ำหลังสลับโค้ด ไม่คืนสิทธิ์ที่เจ้าของเอาออก:");
    const before = await mkStaff("sf10old", { "account.doc.view": true });
    const after = await mkStaff("sf10new", { "account.doc.view": true });
    await prisma.$executeRawUnsafe(`UPDATE "Membership" SET "updatedAt" = now() - interval '2 hours' WHERE id = $1`, before.mid);
    const switched = new Date(Date.now() - 3600_000).toISOString();
    const sql = src("scripts/audit1214/rerun-perm-splits.sql").replaceAll(":'switched_at'", `'${switched}'`).replaceAll(":'only_tenant'", `'${tid}'`);
    const chunks = sql.split(/\n(?=-- 01|DO \$guard\$|COMMIT;)/).map((c) => c.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n").trim()).filter((c) => c && c !== "BEGIN;" && c !== "COMMIT;" && !/^BEGIN;$/.test(c));
    await prisma.$transaction(async (tx: Any) => {
      for (const c of chunks) await tx.$executeRawUnsafe(c.replace(/^BEGIN;\s*/, "").replace(/;\s*$/, ""));
    });
    const pOf = async (mid: string) => ((await prisma.membership.findUnique({ where: { id: mid }, select: { permissions: true } }))?.permissions ?? {}) as Record<string, unknown>;
    const pb = await pOf(before.mid);
    const pa = await pOf(after.mid);
    chk("SF10.1", "แถวที่เขียนก่อนสลับโค้ด (โค้ดเก่า) ⇒ ได้ expense.view + contact.view + product.view", pb["account.expense.view"] === true && pb["account.contact.view"] === true && pb["account.product.view"] === true, { pb, chunks: chunks.length });
    chk("SF10.2", "แถวที่แก้หลังสลับโค้ด (เจ้าของตั้งใจไม่ให้ฝั่งจ่าย) ⇒ ไม่ถูกเติม", pa["account.expense.view"] === undefined && pa["account.contact.view"] === undefined, pa);
    let refused = false;
    try {
      const bad = src("scripts/audit1214/rerun-perm-splits.sql").replaceAll(":'switched_at'", `'${new Date(Date.now() + 86_400_000).toISOString()}'`).replaceAll(":'only_tenant'", `'${tid}'`);
      const guard = bad.slice(bad.indexOf("DO $guard$"), bad.indexOf("$guard$;") + 7);
      await prisma.$executeRawUnsafe(guard);
    } catch {
      refused = true;
    }
    chk("SF10.3", "ด่าน: switched_at ในอนาคต ⇒ ยกเลิกทั้งชุด", refused, null);
  }

  // ═══ A2X — ค้างจาก A2 ═══
  if (on("A2X")) {
    console.log("\nA2X saveRole · route 403 · financial_summary:");
    const PSV: Any = await import("@/lib/modules/account/permissions-service" as string);
    const role = await PSV.addRole(ctx, `บทบาท RV2 ${stamp}`, { expense: { view: true } }, null);
    const member = await mkStaff("a2xm", {});
    const asg = await PSV.assignRole(ctx, owner.id, member.mid, role.key);
    const noStaff = await mkStaff("a2xs", { "account.settings.manage": true, "account.journal.adjust": true });
    const rolesBefore = JSON.stringify((await PSV.getPermissionSettings(ctx)).roles.find((r: Any) => r.key === role.key)?.cells);
    const sv = await PSV.saveRole(ctx, noStaff.id, { key: role.key, name: `บทบาท RV2 ${stamp}`, cells: { expense: { view: true, create: true } }, capSatang: null });
    const rolesAfter = JSON.stringify((await PSV.getPermissionSettings(ctx)).roles.find((r: Any) => r.key === role.key)?.cells);
    chk("A2X.1", "ผู้ไม่มี settings.staff.write บันทึกบทบาทที่มีพนักงาน ⇒ ปฏิเสธก่อนเขียน · ตารางบทบาทไม่เปลี่ยน", asg.ok && !sv.ok && rolesBefore === rolesAfter, { asg, sv, rolesBefore, rolesAfter });
    const sv2 = await PSV.saveRole(ctx, owner.id, { key: role.key, name: `บทบาท RV2 ${stamp}`, cells: { expense: { view: true, create: true } }, capSatang: null });
    chk("A2X.2", "positive control: เจ้าของบันทึกได้", sv2.ok, sv2);
    const tools: Any = await import("@/lib/ai/tools" as string);
    const aiActor: Any = await import("@/lib/ai/actor" as string);
    await mkExpense("A2X รายจ่าย", 3_333_300).then((d: Any) => exp.issueExpenseDoc(tid, SYS, d.id));
    const revOnly = aiActor.aiMemberActor(tid, member.id, { role: "STAFF", unitAccess: ["*"], permissions: { "account.report.view": true, "account.doc.view": true } });
    const fsRev = String(await tools.runTool({ tenantId: tid, actor: revOnly, systemId: SYS }, "financial_summary", {}));
    const ownerAi = aiActor.aiMemberActor(tid, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} });
    const fsOwner = String(await tools.runTool({ tenantId: tid, actor: ownerAi, systemId: SYS }, "financial_summary", {}));
    chk("A2X.3", "financial_summary: ผู้ไม่มี expense.view ไม่ได้ยอดรายจ่าย (บอกว่าข้าม) · เจ้าของได้ (positive)", !/รายจ่ายบาท/.test(fsRev) && /ข้าม[\s\S]*รายจ่าย/.test(fsRev) && /"รายจ่ายบาท":\d/.test(fsOwner) && Number(JSON.parse(fsOwner)["รายจ่ายบาท"]) >= 33333, { fsRev: fsRev.slice(0, 300), fsOwner: fsOwner.slice(0, 200) });
    const branchStaff = aiActor.aiMemberActor(tid, member.id, { role: "STAFF", unitAccess: ["u1"], permissions: { "account.report.view": true, "account.expense.view": true } });
    const fsBranch = String(await tools.runTool({ tenantId: tid, actor: branchStaff, systemId: SYS }, "financial_summary", {}));
    chk("A2X.4", "financial_summary: ผู้เข้าถึงบางสาขา ไม่ได้ยอดรายจ่ายทั้งร้าน", !/รายจ่ายบาท/.test(fsBranch), fsBranch.slice(0, 300));
  }

  // ═══ H — HTTP บน 3216 (build ของโค้ดนี้) ═══
  if (on("H")) {
    console.log("\nH route handler ไม่มีสิทธิ์ = 403/404 (ไม่ใช่ 500):");
    const u = await mkStaff("hnone", { "account.doc.view": true });
    const token = "rv2" + randomBytes(24).toString("hex");
    const ttl = new Date(Date.now() + 2 * 3600_000);
    await prisma.session.create({ data: { userId: u.id, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "qc-rv2", idleExpiresAt: ttl, expiresAt: ttl } });
    const get = async (path: string, init: RequestInit = {}) => {
      try {
        const r = await fetch(`${BASE}/app/sys/${SYS}/account${path}`, { redirect: "manual", ...init, headers: { cookie: `shark_session=${token}; shark_tenant=${tid}`, origin: BASE, ...(init.headers as Record<string, string> | undefined) } });
        return r.status;
      } catch (e) {
        return `ERR ${(e as Error).message}`;
      }
    };
    const s1 = await get("/tax/export?kind=pp30&period=2026-09");
    const s2 = await get("/import/template?kind=contacts");
    const s3 = await get("/settings/advanced/upload", { method: "POST", body: new FormData() });
    const s4 = await get("/etax-file/does-not-exist");
    chk("H1", "tax/export · import/template · settings/advanced/upload ไม่มีสิทธิ์ ⇒ 403 · etax-file ⇒ 404 (ไม่มี 500)", s1 === 403 && s2 === 403 && s3 === 403 && s4 === 404, { s1, s2, s3, s4 });
  }

  // ═══ G3 — ข้อ 4c (ทาง ข) ═══
  if (on("G3")) {
    console.log("\nG3 ไม่ยื่นคำขออนุมัติที่ไม่มีวันมีผล:");
    const CAP: Any = await import("@/lib/modules/account/approval-cap" as string);
    const d = await mkExpense("G3 เกินวงเงิน", 500_000);
    const n0 = await prisma.approvalRequest.count({ where: { tenantId: tid, entityId: d.id } });
    const r = await CAP.checkApprovalCap({ m: { role: "STAFF", unitAccess: ["*"], permissions: { [PM.APPROVE_CAP_KEY]: 100_000 } }, ctx: { tenantId: tid }, systemId: SYS, docId: d.id, docType: "EXPENSE", amountSatang: 500_000, approverUserId: owner.id, createdById: null });
    const n1 = await prisma.approvalRequest.count({ where: { tenantId: tid, entityId: d.id } });
    chk("G3.1", "ออกค่าใช้จ่ายเกินวงเงิน ⇒ ปฏิเสธ · ไม่สร้างคำขออนุมัติ · ข้อความบอกให้ผู้มีวงเงินสูงกว่าเป็นผู้ออก", !r.ok && !r.routed && n1 === n0 && /เป็นผู้ออก/.test(r.reason), { r, n0, n1 });
  }

  // RV2-MORE (ส่วนที่เติมหลังแก้)
} catch (e) {
  findings.push(`CRASH ${e instanceof Error ? e.stack : String(e)}`);
  console.log("💥", e);
} finally {
  for (const f of memberCleanup.reverse()) {
    try {
      await f();
    } catch {
      /* */
    }
  }
  if (prismaRef) await F.keepOrPurge(prismaRef, tid, process.env.KEEP === "1");
}
console.log(`\nผ่าน ${passed} · ตก ${findings.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: passed + findings.length, passed, findings })}`);
process.exit(findings.length ? 1 : 0);
