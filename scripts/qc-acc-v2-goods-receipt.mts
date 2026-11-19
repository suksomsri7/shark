// QC ACC T6.11 — ใบรับสินค้า (GR) ต่อใบสั่งซื้อและคลัง: รับบางส่วน · รับเกิน (คำเตือน + ค่าเผื่อ) · รับเข้าคลัง · บัญชี 1200/2150 · ยกเลิก · ใบซื้อจาก GR · จับคู่ 3 ทาง
// design note ledger/wo-notes/T6.11.md · ฟิกซ์เจอร์ของตัวเอง (ร้าน "QC T6.11 รับสินค้า" สร้าง/ลบเอง · KEEP=1 = เก็บไว้)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-goods-receipt.mts
//
// เฉลยมือ (สตางค์ · VAT 7% แยกนอก):
//   PO: A (ผูกคลัง) 10 × 10,000 · B (ไม่ผูกคลัง) 5 × 2,000 · S (บริการ) 1 × 50,000 ⇒ ฐาน 160,000 · VAT 11,200 · รวม 171,200
//   GR1: A 6 + B 5 ⇒ มูลค่า 60,000 + 10,000 = 70,000 · คลัง A +6 · B qtyOnHand 5 · JV Dr 1200 70,000 / Cr 2150 70,000 · ไม่มีภาษีซื้อ
//   GR2: A 6 (รวม 12 > 10) ⇒ GR_OVER_RECEIPT ต้องยืนยัน · ตั้งค่าเผื่อ 20% (เพดาน 12) ⇒ ออกได้ไม่ต้องยืนยัน · JV 60,000 · คลัง A = 12
//        ยกเลิก GR2 ⇒ คลัง A = 6 · JV สุทธิ 0 · รับแล้ว A = 6
//   GR3: A 4 ⇒ 40,000 · คลัง A = 10
//   ใบซื้อจาก GR1: A 6 × 10,000 · B 5 × 2,000 ลงบัญชี 2150 · ฐาน 70,000 VAT 4,900 รวม 74,900 · GR_UNDER_RECEIPT (S ค้าง)
//     แก้ตามใบแจ้งหนี้: A ราคา 10,500 (+5%) · B จำนวน 4 ⇒ THREE_WAY_PRICE_MISMATCH + THREE_WAY_QTY_MISMATCH (ต้องยืนยัน)
//     ออกแล้ว: Dr 2150 63,000 + 8,000 = 71,000 · Dr 1150 4,970 · Cr 2100 75,970 · ยอด 2150 คงเหลือ Cr 70,000 + 40,000 − 71,000 = 39,000
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-goods-receipt");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const KEEP = process.env.KEEP === "1";
const FORBID = /references\/|\.md\b|\[(?:V2|V|S|U)\]|ถูกกฎหมาย/;
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const exp: Any = await import("@/lib/modules/account/expense" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const GR: Any = await import("@/lib/modules/account/goods-receipt" as string);
const PV: Any = await import("@/lib/modules/account/print-view" as string);
const W: Any = await import("@/lib/core/settings/legal/warnings" as string);
const SET: Any = await import("@/lib/core/settings" as string);
const INV: Any = await import("@/lib/modules/inventory/service" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.11 รับสินค้า";

async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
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

let tid = "";
const users: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t611-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT", "INVENTORY"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t611-${stamp}@qc.local`, name: "เจ้าของ T6.11" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.11")).id;
  const INVS = (await sysSvc.createSystem(tid, "INVENTORY", "คลัง T6.11")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  const invCtx = { tenantId: tid, systemId: INVS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน T6.11", vatRegistered: true, vatRateBp: 700, taxId: "0105561000611", branchCode: "00000", address: "1 ถนนพระราม 4" });
  await gl.ensureAccounting(ctx);
  const item = await INV.createItem(invCtx, { sku: "T611-A", name: "สินค้า A T6.11" });
  const A = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "สินค้า A", type: "GOODS", buyPrice: 10_000, invItemId: item.id, qtyOnHand: 0 } });
  const B = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "สินค้า B ไม่ผูกคลัง", type: "GOODS", buyPrice: 2_000, qtyOnHand: 0 } });
  const S = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "ค่าติดตั้ง", type: "SERVICE" } });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขาย GR", taxId: "0105561999611", branchCode: "00000", address: "2 ถนนพระราม 9" });
  const codeOf = new Map((await prisma.accountLedger.findMany({ where: { systemId: SYS }, select: { id: true, code: true } })).map((l: Any) => [l.id, l.code]));
  const jv = async (refType: string, refId: string) => {
    const es = await prisma.accountJournalEntry.findMany({ where: { systemId: SYS, refType, refId }, include: { lines: true } });
    const m: Record<string, { dr: number; cr: number }> = {};
    for (const e of es) for (const l of e.lines) {
      const c = String(codeOf.get(l.accountId) ?? "?");
      m[c] = { dr: (m[c]?.dr ?? 0) + l.debit, cr: (m[c]?.cr ?? 0) + l.credit };
    }
    return m;
  };
  const onHand = async () => (await prisma.invItem.findUnique({ where: { id: item.id } })).onHand;

  // ═══ G0 ใบสั่งซื้อ ═══
  const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "สินค้า A", qty: 10, unitPrice: 10_000, vatRateBp: 700, productId: A.id }, { description: "สินค้า B", qty: 5, unitPrice: 2_000, vatRateBp: 700, productId: B.id }, { description: "ค่าติดตั้ง", qty: 1, unitPrice: 50_000, vatRateBp: 700, productId: S.id }], createdById: owner.id });
  const poId = po.id ?? po.docId ?? po.doc?.id;
  const early = await GR.createGoodsReceiptFromPo(ctx, poId, {});
  chk("G0.1", "ใบสั่งซื้อยังไม่อนุมัติ = รับสินค้าไม่ได้ (ข้อความไทย)", !early.ok && /อนุมัติ/.test(early.reason), "fail", early);
  await exp.submitForApproval(tid, SYS, poId);
  const ap = await exp.approvePurchaseOrder(tid, SYS, poId, owner.id);
  const poDoc = await prisma.accountDocument.findUnique({ where: { id: poId }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  const [lA, lB, lS] = poDoc.lines;
  chk("G0.2", "PO อนุมัติแล้ว · ฐาน 160000 · VAT 11200 · รวม 171200", ap.ok && poDoc.status === "APPROVED" && poDoc.subTotal === 160000 && poDoc.vatAmount === 11200 && poDoc.grandTotal === 171200, [160000, 11200, 171200], [ap, poDoc.status, poDoc.grandTotal]);
  const st0 = await GR.poReceiptStatus(ctx, poId);
  chk("G0.3", "สถานะเริ่ม: สั่ง 10/5/1 · รับ 0 · ค้าง 10/5/1", st0.lines.map((l: Any) => `${l.ordered}/${l.received}/${l.remaining}`).join(",") === "10/0/10,5/0/5,1/0/1" && !st0.complete, "10/0/10…", st0.lines);

  // ═══ G1 รับบางส่วน ═══
  const g1 = await GR.createGoodsReceiptFromPo(ctx, poId, { lines: [{ poLineId: lA.id, qty: 6 }, { poLineId: lB.id, qty: 5 }], createdById: owner.id });
  const d1 = await prisma.accountDocument.findUnique({ where: { id: g1.id }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  chk("G1.1", "ร่าง GR: 2 บรรทัด ผูกบรรทัด PO · มูลค่า 70000 · ไม่มี VAT · ไม่มีคำเตือน", g1.ok && d1.docType === "GOODS_RECEIPT" && d1.lines.length === 2 && d1.lines[0].sourceLineId === lA.id && d1.grandTotal === 70000 && d1.vatAmount === 0 && g1.warnings.length === 0, 70000, [g1, d1?.grandTotal]);
  const i1 = await GR.issueGoodsReceipt(ctx, g1.id, { actorId: owner.id });
  const j1 = await jv("AccountDocument", g1.id);
  chk("G1.2", "ออก GR1: เลขที่ขึ้นต้น GR · สถานะรับแล้ว · มูลค่ารับเข้า 70000", i1.ok && /^GR/.test(i1.docNo) && i1.stockValue === 70000 && (await prisma.accountDocument.findUnique({ where: { id: g1.id } })).status === "RECEIVED", "GR…", i1);
  chk("G1.3", "บัญชี: Dr 1200 70000 / Cr 2150 70000 · ไม่มีภาษีซื้อ (1150/1155)", j1["1200"]?.dr === 70000 && j1["2150"]?.cr === 70000 && !j1["1150"] && !j1["1155"], "1200/2150", j1);
  const bQty = Number((await prisma.accountProduct.findUnique({ where: { id: B.id } })).qtyOnHand);
  const mvN = await prisma.invMovement.count({ where: { tenantId: tid, refId: g1.id } });
  chk("G1.4", "คลัง: A onHand 6 (มี InvMovement อ้าง GR) · B qtyOnHand 5 · บริการไม่แตะ", (await onHand()) === 6 && bQty === 5 && mvN === 1, "6/5/1", [await onHand(), bQty, mvN]);
  chk("G1.5", "คำเตือน GR ไม่ใช่เอกสารภาษี (ม.82/3 82/5 · ฉ.4) แสดงหลังออก", i1.warnings.some((w: Any) => w.code === "GR_INPUT_VAT_FROM_VENDOR_INVOICE" && /82\/5/.test(w.lawTh)), "warn", i1.warnings);
  const st1 = await GR.poReceiptStatus(ctx, poId);
  chk("G1.6", "สถานะหลัง GR1: A 6/4 · B 5/0 · S 0/1 · ยังไม่ครบ", st1.lines.map((l: Any) => `${l.received}/${l.remaining}`).join(",") === "6/4,5/0,0/1" && !st1.complete && st1.receipts.length === 1, "6/4,5/0,0/1", st1.lines);

  // ═══ G2 รับเกิน ═══
  const g2 = await GR.createGoodsReceiptFromPo(ctx, poId, { lines: [{ poLineId: lA.id, qty: 6 }], createdById: owner.id });
  chk("G2.1", "สร้าง GR2 (A 6 → รวม 12 > 10) ได้ร่าง + คำเตือน GR_OVER_RECEIPT", g2.ok && g2.warnings[0]?.code === "GR_OVER_RECEIPT" && /เกิน 2/.test(g2.warnings[0].messageTh), "warn", g2);
  const i2a = await GR.issueGoodsReceipt(ctx, g2.id, { actorId: owner.id });
  chk("G2.2", "ออกโดยไม่ยืนยัน = LEGAL_ACK_REQUIRED (ไม่ออก · คลังไม่ขยับ)", !i2a.ok && i2a.reason === "LEGAL_ACK_REQUIRED" && i2a.warnings?.[0]?.code === "GR_OVER_RECEIPT" && (await onHand()) === 6 && (await prisma.accountDocument.findUnique({ where: { id: g2.id } })).status === "DRAFT", "ack", i2a);
  const setTol = await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.gr.overReceiptTolerancePct", scope: "ACCOUNT_BOOK", scopeId: SYS, value: 20 }]);
  const i2b = await GR.issueGoodsReceipt(ctx, g2.id, { actorId: owner.id });
  chk("G2.3", "ค่าเผื่อ 20% (เพดาน 12) ⇒ ออกได้ไม่ต้องยืนยัน · คลัง A 12 (ค่าตั้งมีผลจริง)", setTol.ok && i2b.ok && (await onHand()) === 12 && !i2b.warnings.some((w: Any) => w.code === "GR_OVER_RECEIPT"), 12, [i2b, await onHand()]);
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.gr.overReceiptTolerancePct", scope: "ACCOUNT_BOOK", scopeId: SYS, value: 0 }]);
  const v2a = await GR.voidGoodsReceipt(ctx, g2.id, "", owner.id);
  const v2 = await GR.voidGoodsReceipt(ctx, g2.id, "รับซ้ำ", owner.id);
  const j2 = await jv("AccountDocument", g2.id);
  chk("G2.4", "ยกเลิก GR2: ต้องมีเหตุผล · คลัง A กลับ 6 · JV สุทธิ 0 (กลับรายการ ไม่ลบ) · สถานะยกเลิก", !v2a.ok && v2.ok && (await onHand()) === 6 && Object.values(j2).every((x: Any) => x.dr === x.cr) && j2["1200"]?.dr === 60000 && (await prisma.accountDocument.findUnique({ where: { id: g2.id } })).status === "VOIDED", "6/net0", [v2, await onHand(), j2]);
  const st2 = await GR.poReceiptStatus(ctx, poId);
  chk("G2.5", "GR ที่ยกเลิกไม่นับ: A รับแล้ว 6", st2.lines[0].received === 6, 6, st2.lines[0]);

  // ═══ G3 รับส่วนที่เหลือ ═══
  const g3 = await GR.createGoodsReceiptFromPo(ctx, poId, { lines: [{ poLineId: lA.id, qty: 4 }], createdById: owner.id });
  const i3 = await GR.issueGoodsReceipt(ctx, g3.id, { actorId: owner.id });
  chk("G3.1", "GR3 A 4: มูลค่า 40000 · คลัง A 10 · เลขที่ลำดับถัดไป", i3.ok && i3.stockValue === 40000 && (await onHand()) === 10 && i3.docNo !== i1.docNo, 40000, [i3, await onHand()]);

  // ═══ G4 ใบซื้อจาก GR · จับคู่ 3 ทาง ═══
  const cv = await GR.convertGoodsReceipt(ctx, g1.id, owner.id);
  const pd = await prisma.accountDocument.findUnique({ where: { id: cv.id }, include: { lines: { orderBy: { sortOrder: "asc" } } } });
  const grni = await gl.resolveMapping(ctx, "GOODS_RECEIVED_NOT_INVOICED");
  chk("G4.1", "ใบซื้อร่างจาก GR1: A 6 × 10000 · B 5 × 2000 ลงบัญชี 2150 · ฐาน 70000 · VAT 4900 · รวม 74900 · คำเตือน GR_UNDER_RECEIPT (บริการค้างรับ)", cv.ok && pd.docType === "PURCHASE" && pd.lines.every((l: Any) => l.accountId === grni) && pd.subTotal === 70000 && pd.vatAmount === 4900 && pd.grandTotal === 74900 && cv.warnings[0]?.code === "GR_UNDER_RECEIPT", 74900, [cv.warnings, pd?.grandTotal]);
  const cvDup = await GR.convertGoodsReceipt(ctx, g1.id, owner.id);
  chk("G4.2", "GR เดียวทำใบซื้อซ้ำไม่ได้", !cvDup.ok && /มีใบซื้อแล้ว/.test(cvDup.reason), "fail", cvDup);
  const up = await exp.updateExpenseDoc(tid, SYS, cv.id, { lines: [{ description: "สินค้า A", qty: 6, unitPrice: 10_500, vatRateBp: 700, productId: A.id, accountId: grni }, { description: "สินค้า B", qty: 4, unitPrice: 2_000, vatRateBp: 700, productId: B.id, accountId: grni }] });
  const pd2 = await prisma.accountDocument.findUnique({ where: { id: cv.id }, include: { lines: true } });
  const tw = await GR.threeWayWarnings(ctx, { ...pd2, lines: pd2.lines });
  chk("G4.3", "แก้ตามใบแจ้งหนี้ (บรรทัดใหม่ — จับคู่ด้วยสินค้า): ราคา A ต่าง 5% + จำนวน B 4 ≠ รับ 5 ⇒ 2 คำเตือน", up.ok && tw.some((w: Any) => w.code === "THREE_WAY_PRICE_MISMATCH" && /5\.00%/.test(w.messageTh)) && tw.some((w: Any) => w.code === "THREE_WAY_QTY_MISMATCH" && /รับจริง 5/.test(w.messageTh)), "2 warnings", tw);
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.gr.priceTolerancePct", scope: "ACCOUNT_BOOK", scopeId: SYS, value: 10 }]);
  const tw2 = await GR.threeWayWarnings(ctx, { ...pd2, lines: pd2.lines });
  chk("G4.4", "ค่าเผื่อราคา 10% ⇒ เหลือคำเตือนจำนวนอย่างเดียว (ค่าตั้งมีผลจริง)", tw2.length === 1 && tw2[0].code === "THREE_WAY_QTY_MISMATCH", 1, tw2);
  await SET.setSettings({ ...actor }, { tenantId: tid }, [{ key: "account.gr.priceTolerancePct", scope: "ACCOUNT_BOOK", scopeId: SYS, value: 0 }]);
  const is1 = await exp.issueExpenseDoc(tid, SYS, cv.id);
  chk("G4.5", "ออกใบซื้อโดยไม่ยืนยัน = ต้องยืนยันคำเตือนจับคู่ 3 ทาง (ไม่บล็อกถาวร)", !is1.ok && /THREE_WAY/.test(JSON.stringify(is1)), "ack", is1);
  const is2 = await exp.issueExpenseDoc(tid, SYS, cv.id, { ack: { codes: ["THREE_WAY_PRICE_MISMATCH", "THREE_WAY_QTY_MISMATCH"], actorId: owner.id, via: "qc" } });
  const jp = await jv("AccountDocument", cv.id);
  chk("G4.6", "ยืนยันแล้วออก: Dr 2150 71000 · Dr 1150 4970 · Cr 2100 75970 (ภาษีซื้อตามใบซื้อ ไม่ใช่ GR)", is2.ok && jp["2150"]?.dr === 71000 && jp["1150"]?.dr === 4970 && jp["2100"]?.cr === 75970, "71000/4970/75970", [is2, jp]);
  const bal = await prisma.accountJournalLine.aggregate({ where: { systemId: SYS, accountId: grni }, _sum: { debit: true, credit: true } });
  chk("G4.7", "ยอด 2150 คงเหลือ Cr 39000 (GR1 70000 + GR3 40000 − ใบซื้อ 71000 · GR2 กลับรายการแล้ว)", (bal._sum.credit ?? 0) - (bal._sum.debit ?? 0) === 39000, 39000, bal._sum);
  const v1 = await GR.voidGoodsReceipt(ctx, g1.id, "ผิด", owner.id);
  chk("G4.8", "GR ที่ทำใบซื้อแล้ว ยกเลิกไม่ได้ (ยกเลิกใบซื้อก่อน)", !v1.ok && /ใบซื้อ/.test(v1.reason), "fail", v1);

  // ═══ G5 ใบพิมพ์ / ข้อความ ═══
  const pv = await PV.loadPrintView(tid, SYS, g1.id);
  const pvEn = await PV.loadPrintView(tid, SYS, g1.id, { language: "EN" });
  chk("G5.1", "ใบพิมพ์ GR: หัว ใบรับสินค้า · อังกฤษ Goods Receipt · ยอด 700.00", pv.view.docTitle === "ใบรับสินค้า" && pvEn.view.docTitle === "Goods Receipt" && pv.view.totals.grandTotal.replace(/,/g, "") === "700.00", "titles", [pv.view.docTitle, pvEn.view.docTitle, pv.view.totals.grandTotal]);
  const codes = ["GR_INPUT_VAT_FROM_VENDOR_INVOICE", "GR_OVER_RECEIPT", "GR_UNDER_RECEIPT", "THREE_WAY_QTY_MISMATCH", "THREE_WAY_PRICE_MISMATCH"];
  const ws = codes.map((c) => W.legalWarning(c, { item: "x", ordered: 1, received: 2, over: 1, tolerance: 0, po: "PO1", lines: 1, invoiced: 1, pct: "1" }));
  chk("G5.2", "ข้อความผู้ใช้สะอาด (ไม่มี path/ป้าย/ถูกกฎหมาย) · กติกาของร้านติดป้าย SHOP", ws.every((w: Any) => !FORBID.test(w.messageTh) && !FORBID.test(w.lawTh ?? "")) && ws.slice(1).every((w: Any) => w.tag === "SHOP"), "clean", ws.map((w: Any) => [w.code, w.tag]));
} catch (e) {
  console.error(e);
  chk("X", "ไม่มี exception", false, "no throw", String(e));
} finally {
  if (!KEEP && tid) await purgeTenant(tid).catch(() => null);
  if (!KEEP) for (const u of users) await prisma.user.deleteMany({ where: { id: u } }).catch(() => null);
  const failed = cks.filter((c) => !c.ok).map((c) => c.id);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed })}`);
  await prisma.$disconnect();
  process.exit(failed.length ? 1 : 0);
}
