// QC ACC T6.6 — แม่แบบใบพิมพ์: 4 แบบ · เลือกต่อชนิด/ต่อเอกสาร · ภาษาอังกฤษครบทุกชนิด · จำนวนเงินเป็นตัวอักษร · ตรา/ลายเซ็น/ผู้ลงนามตรึงตอนออก
// design note ledger/wo-notes/T6.6.md · ตรวจบน HTML จริงของ PrintDocument (react-dom/server) · ร้านของตัวเอง ("QC T6.6 แม่แบบ" · KEEP=1 เก็บไว้)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-templates.mts
//
// เฉลยมือ:
//   bahtTextEn(105050) = "One Thousand Fifty Baht and Fifty Satang Only" · (100) = "One Baht Only" · (21) = "Twenty-One Satang Only"
//   (1234567800) = "Twelve Million Three Hundred Forty-Five Thousand Six Hundred Seventy-Eight Baht Only"
//   ใบกำกับ 1,000 + VAT 70 = 1,070 → ไทย "หนึ่งพันเจ็ดสิบบาทถ้วน" · อังกฤษ "One Thousand Seventy Baht Only"
//   ลำดับเลือกแม่แบบ: เอกสาร > ชนิด > ทั้งสมุด
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-templates");
// ไม่ส่งไฟล์ออกนอกเครื่อง: ปิดที่เก็บไฟล์ (Bunny) ของรอบทดสอบ ⇒ รูปตรา/ลายเซ็นเก็บเป็น data URL
for (const k of Object.keys(process.env)) if (k.startsWith("SHARK_BUNNY_")) delete process.env[k];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const KEEP = process.env.KEEP === "1";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const exp: Any = await import("@/lib/modules/account/expense" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const PV: Any = await import("@/lib/modules/account/print-view" as string);
const PA: Any = await import("@/lib/modules/account/print-assets" as string);
const PI: Any = await import("@/lib/modules/account/print-i18n" as string);
const DS: Any = await import("@/lib/modules/account/doc-settings" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const React = (await import("react")).default;
const RDS: Any = await import("react-dom/server");
const { PrintDocument } = (await import("@/components/account-v2/PrintDocument" as string)) as Any;
const html = (view: Any) => RDS.renderToStaticMarkup(React.createElement(PrintDocument, { view, mark: { state: "PLAIN" } }));
const text = (h: string) => h.replace(/<style>[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const TENANT_NAME = "QC T6.6 แม่แบบ";
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"));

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
  // ═══ M0 ตัวอักษรอังกฤษ (pure) ═══
  chk("M0.1", "bahtTextEn คิดมือ 4 ค่า", PI.bahtTextEn(105050) === "One Thousand Fifty Baht and Fifty Satang Only" && PI.bahtTextEn(100) === "One Baht Only" && PI.bahtTextEn(21) === "Twenty-One Satang Only" && PI.bahtTextEn(1234567800) === "Twelve Million Three Hundred Forty-Five Thousand Six Hundred Seventy-Eight Baht Only", "ตามเฉลย", [PI.bahtTextEn(105050), PI.bahtTextEn(21), PI.bahtTextEn(1234567800)]);
  chk("M0.2", "วันที่อังกฤษ ค.ศ. เวลาไทย: 2026-11-18T20:00Z = 19 November 2026", PI.formatDateEn(new Date("2026-11-18T20:00:00Z")) === "19 November 2026", "19 November 2026", PI.formatDateEn(new Date("2026-11-18T20:00:00Z")));

  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t66-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t66-${stamp}@qc.local`, name: "เจ้าของ T6.6" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.6")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านแม่แบบ", orgNameEn: "Template Shop Co., Ltd.", vatRegistered: true, vatRateBp: 700, taxId: "0105561000660", branchCode: "00000", address: "9 ถนนสีลม กรุงเทพ" });
  await gl.ensureAccounting(ctx);
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Buyer Co.", taxId: "0105561999660", branchCode: "00000", address: "10 Rama 1" });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "Vendor Co.", taxId: "0105561999661", branchCode: "00000", address: "11 Rama 2" });

  // ═══ M1 ตรา/ลายเซ็น/ผู้ลงนาม ═══
  const badType = await PA.saveSignatureImage(ctx, "stamp", { data: PNG, contentType: "image/gif", filename: "x.gif" });
  const big = await PA.saveSignatureImage(ctx, "stamp", { data: new Uint8Array(1_100_000), contentType: "image/png", filename: "x.png" });
  const st = await PA.saveSignatureImage(ctx, "stamp", { data: PNG, contentType: "image/png", filename: "stamp.png" }, owner.id);
  const sg = await PA.saveSignatureImage(ctx, "signature", { data: PNG, contentType: "image/png", filename: "sig.png" }, owner.id);
  const sv = await PA.savePrintTemplates(ctx, { signerName: "นายทดสอบ ใจดี", signerTitle: "กรรมการผู้จัดการ" });
  chk("M1.1", "GIF/เกิน 1 MB = ไม่รับ · PNG = เก็บ (storage ปิด ⇒ data URL) · ผู้ลงนามบันทึกได้", !badType.ok && !big.ok && st.ok && st.url.startsWith("data:image/png;base64,") && sg.ok && sv.ok, "ok", [badType, big, st.ok, sv]);

  // ═══ M2 ทุกชนิดเอกสาร × 2 ภาษา ═══
  const mkSale = async (docType: string) => {
    const d = await acc.createDocument({ tenantId: tid, systemId: SYS, docType, contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Item", qty: 1, unitPrice: 100_000, vatRateBp: 700 }], createdById: owner.id, ...(docType === "CREDIT_NOTE" || docType === "DEBIT_NOTE" ? { adjustReason: "ทดสอบ", adjustReasonCode: "OTHER" } : {}) });
    return d.id;
  };
  const docs: Record<string, string> = {};
  for (const t of ["QUOTATION", "INVOICE", "RECEIPT", "TAX_INVOICE", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE"]) docs[t] = await mkSale(t);
  const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "Item", qty: 1, unitPrice: 100_000, vatRateBp: 700 }], createdById: owner.id });
  docs.PURCHASE_ORDER = po.id ?? po.docId;
  const ex = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "Item", qty: 1, unitPrice: 100_000, vatRateBp: 700, accountId: await gl.resolveMapping(ctx, "EXPENSE_DEFAULT") }], createdById: owner.id });
  docs.EXPENSE = ex.id ?? ex.docId;
  const issueOk: Record<string, boolean> = {};
  for (const [t, id] of Object.entries(docs)) {
    const r = t === "EXPENSE" ? await exp.issueExpenseDoc(tid, SYS, id, { ack: { codes: ["ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_MISSING"], actorId: owner.id, via: "qc" } }) : t === "PURCHASE_ORDER" ? { ok: true } : await acc.issueDocument(tid, SYS, id, { ack: { codes: ["ADJUST_NOTE_ORIGINAL_MISSING", "ADJUST_NOTE_REASON_MISSING", "BUYER_TAX_ID_MISSING"], actorId: owner.id, via: "qc" } });
    issueOk[t] = r.ok;
  }
  chk("M2.0", "ออกเอกสาร 9 ชนิดได้ (ใบสั่งซื้อเป็นร่าง)", Object.values(issueOk).every(Boolean), "all ok", issueOk);
  const thaiLeft: Record<string, string[]> = {};
  const enTitles: Record<string, string> = {};
  for (const [t, id] of Object.entries(docs)) {
    const en = await PV.loadPrintView(tid, SYS, id, { language: "EN" });
    const h = text(html(en.view));
    enTitles[t] = en.view.docTitle;
    // ข้อความไทยที่เหลือบนใบอังกฤษ = เฉพาะข้อมูลที่ผู้ใช้กรอก/ตรึง (ชื่อร้าน ที่อยู่ เหตุผล ผู้ลงนาม)
    const allowed = /ร้านแม่แบบ|ถนนสีลม|กรุงเทพ|ทดสอบ|นายทดสอบ|ใจดี|กรรมการผู้จัดการ|สำนักงานใหญ่/g;
    thaiLeft[t] = (h.replace(allowed, "").replace(/\u0E3F/g, "").match(/[฀-๿]+/g) ?? []).slice(0, 8);
  }
  chk("M2.1", "ชื่อเอกสารอังกฤษครบ 9 ชนิด (Tax Invoice · Credit Note · Purchase Order …)", enTitles.TAX_INVOICE === "Tax Invoice" && enTitles.CREDIT_NOTE === "Credit Note" && enTitles.PURCHASE_ORDER === "Purchase Order" && enTitles.EXPENSE === "Expense Record" && Object.values(enTitles).every((x) => /^[A-Za-z /()]+$/.test(x)), "EN titles", enTitles);
  chk("M2.2", "ใบอังกฤษไม่เหลือป้าย/ข้อความไทยของระบบ (เหลือเฉพาะข้อมูลที่ร้าน/ลูกค้ากรอก)", Object.values(thaiLeft).every((x) => x.length === 0), "no Thai", thaiLeft);
  const ti = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE);
  const tiEn = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE, { language: "EN" });
  chk("M2.3", "จำนวนเงินเป็นตัวอักษร: ไทย หนึ่งพันเจ็ดสิบบาทถ้วน · อังกฤษ One Thousand Seventy Baht Only · หน่วยเงินบาททั้งสองภาษา", ti.view.amountInWords === "หนึ่งพันเจ็ดสิบบาทถ้วน" && tiEn.view.amountInWords === "One Thousand Seventy Baht Only" && text(html(tiEn.view)).includes("฿1,070.00"), "words", [ti.view.amountInWords, tiEn.view.amountInWords]);
  const thTxt = text(html(ti.view));
  chk("M2.4", "ใบไทย: ตรา/ลายเซ็น/ผู้ลงนามขึ้น (ตรึงตอนออก) · วันที่ พ.ศ.", /data:image\/png/.test(html(ti.view)) && /\(นายทดสอบ ใจดี\) กรรมการผู้จัดการ/.test(thTxt) && /25\d\d/.test(ti.view.issueDateText), "stamp+signer", [ti.view.signer, ti.view.issueDateText]);
  chk("M2.5", "ใบอังกฤษ: วันที่ ค.ศ. · ชื่อผู้ขายอังกฤษตรึงไว้ · ใบลดหนี้มีกล่องอ้างอิงเป็นอังกฤษ", /20\d\d$/.test(tiEn.view.issueDateText) && tiEn.view.sellerExtra.nameEn === "Template Shop Co., Ltd." && /Original document \(under Revenue Code section 86\/10\)/.test(text(html((await PV.loadPrintView(tid, SYS, docs.CREDIT_NOTE, { language: "EN" })).view))), "EN", [tiEn.view.issueDateText, tiEn.view.sellerExtra]);

  // ═══ M3 ใบที่ออกแล้วไม่เปลี่ยนเมื่อแก้ค่าตั้ง (เนื้อหาตามกฎหมาย + ตรา/ลายเซ็น) ═══
  await acc.saveSettings(tid, SYS, { orgName: "ชื่อใหม่", orgNameEn: "New Name Ltd.", address: "ที่อยู่ใหม่" });
  await PA.saveSignatureImage(ctx, "signature", null, owner.id);
  await PA.savePrintTemplates(ctx, { signerName: "คนใหม่" });
  const ti2 = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE);
  const ti2en = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE, { language: "EN" });
  chk("M3.1", "ใบที่ออกแล้ว: ชื่อ/ที่อยู่/ชื่ออังกฤษ/ลายเซ็น/ผู้ลงนามเดิม (ตรึงไว้) แม้ลบลายเซ็นและเปลี่ยนชื่อแล้ว", ti2.view.seller.name === "ร้านแม่แบบ" && /สีลม/.test(ti2.view.seller.address) && ti2en.view.sellerExtra.nameEn === "Template Shop Co., Ltd." && ti2.view.signatureUrl?.startsWith("data:") && ti2.view.signer?.name === "นายทดสอบ ใจดี", "frozen", [ti2.view.seller, ti2.view.signer, !!ti2.view.signatureUrl]);
  const fresh = await mkSale("QUOTATION");
  const fv = await PV.loadPrintView(tid, SYS, fresh);
  chk("M3.2", "ร่างใหม่ใช้ค่าปัจจุบัน: ชื่อใหม่ · ไม่มีลายเซ็น · ผู้ลงนามคนใหม่", fv.view.seller.name === "ชื่อใหม่" && !fv.view.signatureUrl && fv.view.signer?.name === "คนใหม่", "current", [fv.view.seller.name, fv.view.signer]);

  // ═══ M4 เลือกแม่แบบ: เอกสาร > ชนิด > ทั้งสมุด ═══
  await PA.savePrintTemplates(ctx, { template: "COMPACT", language: "TH", byType: { TAX_INVOICE: { template: "CLASSIC", language: "EN" } } });
  const v1 = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE);
  const v2 = await PV.loadPrintView(tid, SYS, docs.INVOICE);
  chk("M4.1", "ต่อชนิด: ใบกำกับ = CLASSIC + อังกฤษ · ใบแจ้งหนี้ = ทั้งสมุด COMPACT + ไทย", v1.view.po.template === "CLASSIC" && v1.view.po.language === "EN" && v2.view.po.template === "COMPACT" && v2.view.po.language === "TH", "CLASSIC/EN · COMPACT/TH", [v1.view.po.template, v1.view.po.language, v2.view.po.template, v2.view.po.language]);
  const sd = await PA.setDocumentPrintTemplate(ctx, docs.TAX_INVOICE, { template: "WITH_IMAGES", language: "TH" }, owner.id);
  const v3 = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE);
  chk("M4.2", "ต่อเอกสาร (ใบที่ออกแล้วก็ได้ — รูปแบบเท่านั้น): WITH_IMAGES + ไทย ชนะค่าของชนิด · ผู้ขายยังเป็นค่าที่ตรึง", sd.ok && v3.view.po.template === "WITH_IMAGES" && v3.view.po.language === "TH" && v3.view.seller.name === "ร้านแม่แบบ", "WITH_IMAGES/TH", [v3.view.po.template, v3.view.po.language]);
  const bad = await PA.setDocumentPrintTemplate(ctx, docs.TAX_INVOICE, { language: "JA" });
  const bad2 = await PA.savePrintTemplates(ctx, { byType: { TAX_INVOICE: { template: "FANCY" } } });
  chk("M4.3", "ภาษาอื่นนอกจากไทย/อังกฤษ = ไม่รับ · แม่แบบไม่รู้จัก = ไม่รับ", !bad.ok && /ไทยหรืออังกฤษ/.test(bad.reason) && !bad2.ok, "fail ×2", [bad, bad2]);
  await PA.setDocumentPrintTemplate(ctx, docs.TAX_INVOICE, { template: null, language: null }, owner.id);
  const v4 = await PV.loadPrintView(tid, SYS, docs.TAX_INVOICE);
  const h4 = html(v4.view);
  chk("M4.4", "ล้างค่าของเอกสาร = กลับไปตามชนิด (CLASSIC) · CLASSIC มีเส้นตาราง (style ของ data-template) + ตัวเซอริฟ", v4.view.po.template === "CLASSIC" && /data-template="CLASSIC"/.test(h4) && /border: 1px solid #000/.test(h4) && /font-serif/.test(h4), "CLASSIC", v4.view.po.template);
  const prev = await PV.loadPrintView(tid, SYS, docs.INVOICE, { template: "STANDARD", language: "EN" });
  chk("M4.5", "ตัวอย่างสด (?preview tpl/lang) เปลี่ยนเฉพาะการแสดง ไม่บันทึกลงเอกสาร", prev.view.po.template === "STANDARD" && prev.view.po.language === "EN" && (await prisma.accountDocument.findUnique({ where: { id: docs.INVOICE } })).printTemplate === null, "STANDARD/EN", prev.view.po.template);
  const renders = await Promise.all(["STANDARD", "COMPACT", "WITH_IMAGES", "CLASSIC"].map(async (t) => /data-template="(\w+)"/.exec(html((await PV.loadPrintView(tid, SYS, docs.INVOICE, { template: t })).view))?.[1]));
  chk("M4.6", "แม่แบบครบ 4 แบบเรนเดอร์ได้", renders.join(",") === "STANDARD,COMPACT,WITH_IMAGES,CLASSIC", "4", renders);

  // ═══ M5 ใบเก่าที่ตรึงก่อนมีข้อมูลอังกฤษ ═══
  const snap = (await prisma.accountDocument.findUnique({ where: { id: docs.RECEIPT } })).sellerSnapshot;
  const legacy = { ...snap };
  delete legacy.en;
  delete legacy.images;
  await prisma.accountDocument.update({ where: { id: docs.RECEIPT }, data: { sellerSnapshot: legacy } });
  const lv = await PV.loadPrintView(tid, SYS, docs.RECEIPT, { language: "EN" });
  chk("M5.1", "ใบตรึงก่อน T6.6 + พิมพ์อังกฤษ: ไม่เดาชื่ออังกฤษจากค่าปัจจุบัน + คำเตือน PRINT_EN_NOT_FROZEN (บนจอ ไม่พิมพ์)", lv.view.sellerExtra.nameEn === null && lv.view.printWarnings[0]?.code === "PRINT_EN_NOT_FROZEN" && /print:hidden/.test(html(lv.view)), "warn", [lv.view.sellerExtra, lv.view.printWarnings]);
  const ds = await DS.getDocSettings(ctx);
  chk("M5.2", "ค่าตั้งเก็บครบ: แม่แบบ COMPACT · ต่อชนิด TAX_INVOICE · ผู้ลงนาม", ds.print.template === "COMPACT" && ds.print.byType.TAX_INVOICE?.template === "CLASSIC" && ds.print.signerName === "คนใหม่" && ds.print.signerTitle === "กรรมการผู้จัดการ", "saved", ds.print);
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
