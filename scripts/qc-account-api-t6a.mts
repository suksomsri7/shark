// QC — API บัญชี ACC T6.5 T6.6 T6.7 T6.11 (เลน 2): สกุลเงินต่างประเทศ · แม่แบบใบพิมพ์ · สายอนุมัติ/มิติ · ใบรับสินค้า
// test id ของ op (ด่าน fitness F13.1): T65-R1 · T65-R2 · T65-W1 · T65-W2 · T65-W3 · T66-R1 · T66-W1 · T66-W2 · T66-W3 · T67-R1 · T67-R2 · T67-R3 · T67-R4 · T67-R5 · T67-W1 · T67-W2 · T67-W3 · T67-W4 · T67-W5 · T611-R1 · T611-R2 · T611-W1 · T611-W2 · T611-W3 · T611-W4 · T611-W5
// ข้อสอบเต็มของงาน: qc-acc-v2-fx · qc-acc-v2-templates · qc-acc-v2-approval-dims · qc-acc-v2-goods-receipt — ชุดนี้ตรวจรูปคำตอบ REST + สิทธิ์ + เครื่องมือเลขา
// 🔴 tenant ใหม่ของตัวเอง · ลบทิ้งใน finally
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-account-api-t6a.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-account-api-t6a");
// ไม่ส่งไฟล์ออกนอกเครื่อง: ปิดที่เก็บไฟล์ (Bunny) ของรอบทดสอบ ⇒ รูปตรา/ลายเซ็นเก็บเป็น data URL
for (const k of Object.keys(process.env)) if (k.startsWith("SHARK_BUNNY_")) delete process.env[k];
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a.slice(0, 600)}`}`);
};
const FORBID = /references\/|\.md\b|\[(?:V2|V|S|U)\]/;
let tid = "";
try {
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const exp: Any = await import("@/lib/modules/account/expense" as string);
  const gl: Any = await import("@/lib/modules/account/gl" as string);
  const sys: Any = await import("@/lib/modules/system/service" as string);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const scopes: Any = await import("@/lib/api-keys/scopes" as string);
  const AO: Any = await import("@/lib/ai/account-ops" as string);
  const SK: Any = await import("@/lib/ai/skills" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const stamp = Date.now();
  tid = (await prisma.tenant.create({ data: { name: "QC API T6a", slug: `qc-api-t6a-${stamp}` } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-at6a-${stamp}@qc.local`, name: "เจ้าของ API T6a" } });
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], acceptedAt: new Date() } });
  const SYS = (await sys.createSystem(tid, "ACCOUNT", "บัญชี API T6a")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน API T6a", vatRegistered: true, vatRateBp: 700, taxId: "0105561000666", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const kR = await ak.createApiKey({ tenantId: tid }, "T6a read", { scopes: scopes.expandBundles(["read-only"]), systemId: SYS });
  const kO = await ak.createApiKey({ tenantId: tid }, "T6a owner", { scopes: [...scopes.expandBundles(["accountant"]), "account.settings.manage", "account.journal.adjust", "account.product.manage", "account.doc.void", "account.doc.issue"], systemId: SYS });
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : { "idempotency-key": `t6a-${Date.now()}-${Math.random().toString(16).slice(2)}` }) };
    let b: string | undefined;
    if (body !== undefined) { b = JSON.stringify(body); headers["content-type"] = "application/json"; }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const res = await route[method]!(req, { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const text = await res.text();
    let p: Any = null; try { p = JSON.parse(text); } catch { p = { _raw: text }; }
    return { status: res.status, body: p };
  };
  const ok2 = (s: number) => s === 200 || s === 201;
  const T = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const M = T.slice(0, 7);
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Buyer API", taxId: "0105561999666", branchCode: "00000", address: "x" });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "Vendor API", taxId: "0105561999667", branchCode: "00000", address: "y" });

  // ═══ T6.5 ═══
  const r1 = await call("GET", "/fx/settings", kR.rawKey);
  chk("T65-R1", "GET /fx/settings: BOT_REF ค่าเริ่ม · แถวตาราง 3 แถว (ที่มา ป.132/2548) · ไม่มีฟีดอัตรา", r1.status === 200 && r1.body?.data?.rateSource === "BOT_REF" && r1.body.data.legal.length === 3 && r1.body.data.legal.every((x: Any) => /ป\.132\/2548/.test(x.source)) && r1.body.data.provider === null, "200", `${r1.status} ${JSON.stringify(r1.body).slice(0, 300)}`);
  const w2 = await call("PUT", "/fx/settings", kO.rawKey, { rateSource: "BANK_BUY", bankName: "ธนาคาร ก" });
  const w2r = await call("PUT", "/fx/settings", kR.rawKey, { rateSource: "BOT_REF" });
  chk("T65-W2", "PUT /fx/settings: เจ้าของเปลี่ยนได้ · คีย์อ่านอย่างเดียว 403", ok2(w2.status) && w2.body?.data?.rateSource === "BANK_BUY" && w2r.status === 403, "200/403", `${w2.status} ${w2r.status}`);
  await call("PUT", "/fx/settings", kO.rawKey, { rateSource: "BOT_REF" });
  const inv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPrice: 10_000, vatRateBp: 700 }] });
  const w1 = await call("PUT", `/documents/${inv.id}/currency`, kO.rawKey, { currency: "USD", rate: "36", rateDate: T });
  const w1bad = await call("PUT", `/documents/${inv.id}/currency`, kO.rawKey, { currency: "USD" });
  chk("T65-W1", "PUT /documents/{id}/currency: 100 USD @36 = 360000 + VAT 25200 = 385200 · ไม่มีอัตรา 422", ok2(w1.status) && w1.body?.data?.document?.grandTotal === 385_200 && w1.body.data.document.currency === "USD" && w1bad.status === 422, "385200", `${w1.status} ${JSON.stringify(w1.body).slice(0, 300)} ${w1bad.status}`);
  await acc.issueDocument(tid, SYS, inv.id);
  const finance: Any = await import("@/lib/modules/account/finance" as string);
  const fa = await finance.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "ธนาคาร API", bankName: "ทดสอบ", accountNo: "111-1-11111-1" });
  const fin = { id: fa.id };
  const pay = await call("POST", "/payments", kO.rawKey, { documentId: inv.id, rows: [{ paidAt: T, financeAccountId: fin.id, amountSatang: 1, fx: { fcAmount: 10_700, rate: "35" } }] });
  const prow = await prisma.accountDocumentPayment.findFirst({ where: { documentId: inv.id } });
  chk("T65-P1", "POST /payments + fx: 107 USD @35 = 374500 · ตัด 385200 · ขาดทุน −10700", ok2(pay.status) && prow?.amount === 385_200 && prow?.fxGainLoss === -10_700, "−10700", `${pay.status} ${JSON.stringify(pay.body).slice(0, 300)} ${JSON.stringify(prow)}`);
  const inv2 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "open", qty: 1, unitPrice: 10_000, vatRateBp: 0 }] });
  await call("PUT", `/documents/${inv2.id}/currency`, kO.rawKey, { currency: "EUR", rate: "40", rateDate: T });
  await acc.issueDocument(tid, SYS, inv2.id);
  const r2 = await call("POST", "/fx/open-items", kR.rawKey, { asOf: T, closingRates: { EUR: "41" } });
  chk("T65-R2", "POST /fx/open-items: EUR 100 @40 = 400000 · อัตราปิด 41 = 410000 · ผลต่าง +10000 · คำเตือน NPAEs (ไม่มี path)", r2.status === 200 && r2.body?.data?.items?.[0]?.diff === 10_000 && r2.body.data.warnings[0]?.code === "FX_UNREALISED_NOT_POSTED" && !FORBID.test(r2.body.data.warnings[0].messageTh), "10000", `${r2.status} ${JSON.stringify(r2.body).slice(0, 300)}`);
  const w3 = await call("POST", "/fx/revaluation", kO.rawKey, { asOf: T, closingRates: { EUR: "41" } });
  const w3r = await call("POST", "/fx/revaluation", kR.rawKey, { asOf: T, closingRates: { EUR: "41" } });
  chk("T65-W3", "POST /fx/revaluation: JV ผลต่าง 10000 · คีย์อ่านอย่างเดียว 403", ok2(w3.status) && w3.body?.data?.totalDiff === 10_000 && w3r.status === 403, "200/403", `${w3.status} ${JSON.stringify(w3.body).slice(0, 200)} ${w3r.status}`);

  // ═══ T6.6 ═══
  const t1 = await call("GET", "/print/templates", kR.rawKey);
  chk("T66-R1", "GET /print/templates: 4 แม่แบบ · ค่าเริ่ม STANDARD/TH · ยังไม่มีตรา/ลายเซ็น", t1.status === 200 && t1.body?.data?.templates?.length === 4 && t1.body.data.template === "STANDARD" && t1.body.data.language === "TH" && t1.body.data.stampSet === false, "200", `${t1.status} ${JSON.stringify(t1.body).slice(0, 300)}`);
  const t2 = await call("PUT", "/print/templates", kO.rawKey, { byType: { TAX_INVOICE: { template: "CLASSIC", language: "EN" } }, signerName: "นาย ก" });
  const t2bad = await call("PUT", "/print/templates", kO.rawKey, { language: "JA" });
  const t2b = await call("GET", "/print/templates", kR.rawKey);
  chk("T66-W1", "PUT /print/templates: ต่อชนิด TAX_INVOICE = CLASSIC/EN · ผู้ลงนาม · ภาษาอื่น 422", ok2(t2.status) && t2b.body?.data?.byType?.TAX_INVOICE?.template === "CLASSIC" && t2b.body.data.signerName === "นาย ก" && t2bad.status === 422, "CLASSIC", `${t2.status} ${JSON.stringify(t2b.body).slice(0, 300)} ${t2bad.status}`);
  const t3 = await call("PUT", `/documents/${inv.id}/print-template`, kO.rawKey, { template: "COMPACT", language: "TH" });
  const d3 = await prisma.accountDocument.findUnique({ where: { id: inv.id } });
  chk("T66-W2", "PUT /documents/{id}/print-template (ใบที่ออกแล้วได้ — รูปแบบเท่านั้น)", ok2(t3.status) && d3?.printTemplate === "COMPACT" && d3?.printLanguage === "TH", "COMPACT", `${t3.status} ${d3?.printTemplate}`);
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
  const t4 = await call("PUT", "/print/images", kO.rawKey, { kind: "stamp", contentType: "image/png", dataBase64: png });
  const t4b = await call("GET", "/print/templates", kR.rawKey);
  const t4c = await call("PUT", "/print/images", kO.rawKey, { kind: "stamp", dataBase64: null });
  chk("T66-W3", "PUT /print/images: อัปโหลดตรา (PNG) → stampSet true · ลบ → false", ok2(t4.status) && t4b.body?.data?.stampSet === true && ok2(t4c.status) && (await call("GET", "/print/templates", kR.rawKey)).body?.data?.stampSet === false, "true/false", `${t4.status} ${t4c.status}`);

  // ═══ T6.7 ═══
  // ORACLE-EDIT (audit 1214 S2-A): ค่าตั้งสายอนุมัติ = ช่อง "ตั้งค่า" ⇒ อ่านด้วย settings.manage (kO) · คีย์อ่านอย่างเดียว = 403
  chk("T67-R1b", "GET /approval/settings ด้วยคีย์อ่านอย่างเดียว → 403", (await call("GET", "/approval/settings", kR.rawKey)).status === 403, "403", "?");
  const a1 = await call("GET", "/approval/settings", kO.rawKey);
  chk("T67-R1", "GET /approval/settings: ค่าเริ่มปิด · ไม่มีกฎ", a1.status === 200 && a1.body?.data?.enabled === false && a1.body.data.rules.length === 0, "off", `${a1.status} ${JSON.stringify(a1.body).slice(0, 200)}`);
  const aw1 = await call("PUT", "/approval/settings", kO.rawKey, { enabled: true, rules: [{ id: "QT1", docTypes: ["QUOTATION"], minSatang: 0, steps: [{ roleKey: "MANAGER" }] }] });
  const aw1bad = await call("PUT", "/approval/settings", kO.rawKey, { rules: [{ id: "X", docTypes: ["QUOTATION"], minSatang: 0, steps: [{ roleKey: "ghost" }] }] });
  chk("T67-W1", "PUT /approval/settings: เปิด + 1 กฎ · บทบาทไม่มีจริง 422", ok2(aw1.status) && aw1.body?.data?.enabled === true && aw1.body.data.rules.length === 1 && aw1bad.status === 422, "on", `${aw1.status} ${aw1bad.status}`);
  const qt = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "q", qty: 1, unitPrice: 5_000, vatRateBp: 0 }] });
  const a2 = await call("GET", `/documents/${qt.id}/approval`, kR.rawKey);
  chk("T67-R2", "GET /documents/{id}/approval: ต้องอนุมัติ 1 ขั้น · รอขั้น 1", a2.status === 200 && a2.body?.data?.required === true && a2.body.data.nextStep === 1 && a2.body.data.steps.length === 1, "1 step", `${a2.status} ${JSON.stringify(a2.body).slice(0, 300)}`);
  const aw2 = await call("POST", `/documents/${qt.id}/approval`, kO.rawKey, { decision: "APPROVE" });
  chk("T67-W2", "POST /documents/{id}/approval ด้วยคีย์ API = 403 (การอนุมัติต้องเป็นคนในร้าน)", aw2.status === 403, "403", `${aw2.status} ${JSON.stringify(aw2.body).slice(0, 200)}`);
  const aw3 = await call("POST", `/documents/${qt.id}/approval/submit`, kO.rawKey, {});
  chk("T67-W3", "POST /documents/{id}/approval/submit → ส่งอนุมัติแล้ว · เอกสารไม่ต้องอนุมัติ 422", ok2(aw3.status) && aw3.body?.data?.state?.required === true && (await call("POST", `/documents/${inv.id}/approval/submit`, kO.rawKey, {})).status === 422, "200/422", `${aw3.status}`);
  const a3 = await call("GET", "/approval/pending", kR.rawKey);
  chk("T67-R3", "GET /approval/pending: คีย์ API ไม่มีตัวตนผู้ใช้ = รายการว่าง", a3.status === 200 && Array.isArray(a3.body?.data?.items) && a3.body.data.items.length === 0, "[]", `${a3.status} ${JSON.stringify(a3.body).slice(0, 200)}`);
  const dw = await call("PUT", "/dimensions", kO.rawKey, { projects: [{ code: "P1", name: "หนึ่ง" }], costCentres: [{ code: "CC1", name: "ขาย" }] });
  const dwBad = await call("PUT", "/dimensions", kO.rawKey, { projects: [{ code: "P 1", name: "x" }] });
  chk("T67-W4", "PUT /dimensions: P1 + CC1 · รหัสผิดรูป 422", ok2(dw.status) && dw.body?.data?.projects?.[0]?.code === "P1" && dwBad.status === 422, "P1", `${dw.status} ${dwBad.status}`);
  const d4 = await call("GET", "/dimensions", kR.rawKey);
  chk("T67-R4", "GET /dimensions", d4.status === 200 && d4.body?.data?.costCentres?.[0]?.code === "CC1", "CC1", `${d4.status}`);
  const iv3 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "p", qty: 1, unitPrice: 20_000, vatRateBp: 0 }] });
  const dd = await call("PUT", `/documents/${iv3.id}/dimensions`, kO.rawKey, { projectCode: "P1", costCentreCode: "CC1" });
  const ddBad = await call("PUT", `/documents/${iv3.id}/dimensions`, kO.rawKey, { projectCode: "PX" });
  chk("T67-W5", "PUT /documents/{id}/dimensions: P1/CC1 · รหัสไม่มีจริง 422", ok2(dd.status) && ddBad.status === 422, "200/422", `${dd.status} ${ddBad.status}`);
  await acc.issueDocument(tid, SYS, iv3.id);
  const pl = await call("GET", `/reports/profit-loss-by-dimension?from=${M}&to=${M}&dimension=project`, kR.rawKey);
  const plF = await call("GET", `/reports/profit-loss-by-dimension?from=${M}&to=${M}&dimension=project&code=P1`, kR.rawKey);
  chk("T67-R5", "GET /reports/profit-loss-by-dimension: คอลัมน์ P1 รายได้ 20000 · กรอง code=P1 กำไร 20000", pl.status === 200 && pl.body?.data?.columns?.find((c: Any) => c.code === "P1")?.core?.income?.total === 20_000 && plF.status === 200 && plF.body?.data?.netProfit === 20_000, "20000", `${pl.status} ${JSON.stringify(pl.body).slice(0, 300)} ${JSON.stringify(plF.body).slice(0, 200)}`);
  await call("PUT", "/approval/settings", kO.rawKey, { enabled: false });

  // ═══ T6.11 ═══
  const prod = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "สินค้า API", type: "GOODS", buyPrice: 1_000, qtyOnHand: 0 } });
  const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "สินค้า API", qty: 4, unitPrice: 1_000, vatRateBp: 700, productId: prod.id }] });
  const poId = po.id ?? po.docId;
  const g0 = await call("POST", `/purchase-orders/${poId}/goods-receipts`, kO.rawKey, {});
  chk("T611-W1a", "POST goods-receipts จาก PO ที่ยังไม่อนุมัติ = 422", g0.status === 422, "422", `${g0.status}`);
  await exp.submitForApproval(tid, SYS, poId);
  await exp.approvePurchaseOrder(tid, SYS, poId, owner.id);
  const poLine = await prisma.accountDocumentLine.findFirst({ where: { documentId: poId } });
  const g1 = await call("POST", `/purchase-orders/${poId}/goods-receipts`, kO.rawKey, { lines: [{ poLineId: poLine!.id, qty: 5 }] });
  chk("T611-W1", "POST /purchase-orders/{id}/goods-receipts: ร่าง GR 5 ชิ้น (เกิน 4) + คำเตือน GR_OVER_RECEIPT", ok2(g1.status) && !!g1.body?.data?.id && g1.body.data.warnings[0]?.code === "GR_OVER_RECEIPT", "warn", `${g1.status} ${JSON.stringify(g1.body).slice(0, 300)}`);
  const grId = g1.body?.data?.id;
  const g2a = await call("POST", `/goods-receipts/${grId}/issue`, kO.rawKey, {});
  const g2 = await call("POST", `/goods-receipts/${grId}/issue`, kO.rawKey, { acknowledge: ["GR_OVER_RECEIPT"] });
  chk("T611-W2", "POST /goods-receipts/{id}/issue: ไม่ยืนยัน 409 legal_ack_required · ยืนยันแล้วออก (เลข GR · มูลค่า 5000)", g2a.status === 409 && ok2(g2.status) && /^GR/.test(g2.body?.data?.docNo ?? "") && g2.body.data.stockValue === 5_000, "409/200", `${g2a.status} ${g2.status} ${JSON.stringify(g2.body).slice(0, 300)}`);
  const s1 = await call("GET", `/purchase-orders/${poId}/receipt-status`, kR.rawKey);
  chk("T611-R1", "GET /purchase-orders/{id}/receipt-status: สั่ง 4 รับ 5 ค้าง 0 · 404 เมื่อไม่ใช่ PO", s1.status === 200 && s1.body?.data?.lines?.[0]?.received === 5 && s1.body.data.lines[0].remaining === 0 && (await call("GET", `/purchase-orders/${inv.id}/receipt-status`, kR.rawKey)).status === 404, "5/0", `${s1.status} ${JSON.stringify(s1.body).slice(0, 300)}`);
  const g4 = await call("POST", `/goods-receipts/${grId}/to-purchase`, kO.rawKey, {});
  chk("T611-W4", "POST /goods-receipts/{id}/to-purchase: ร่างใบซื้อ 5 ชิ้น · ซ้ำ = 422", ok2(g4.status) && !!g4.body?.data?.id && (await call("POST", `/goods-receipts/${grId}/to-purchase`, kO.rawKey, {})).status === 422, "200/422", `${g4.status} ${JSON.stringify(g4.body).slice(0, 200)}`);
  const g3 = await call("POST", `/goods-receipts/${grId}/void`, kO.rawKey, { reason: "ผิด" });
  chk("T611-W3", "POST /goods-receipts/{id}/void: มีใบซื้อแล้ว = 422 (ยกเลิกใบซื้อก่อน)", g3.status === 422, "422", `${g3.status} ${JSON.stringify(g3.body).slice(0, 200)}`);
  // ORACLE-EDIT (audit 1214 S2-A): อ่านค่าตั้งใบรับสินค้า = settings.manage
  const gs = await call("GET", "/goods-receipts/settings", kO.rawKey);
  const gw = await call("PUT", "/goods-receipts/settings", kO.rawKey, { overTolerancePct: 25, priceTolerancePct: 5 });
  chk("T611-R2", "GET /goods-receipts/settings: ค่าเริ่ม 0/0", gs.status === 200 && gs.body?.data?.overTolerancePct === 0 && gs.body.data.priceTolerancePct === 0, "0/0", `${gs.status} ${JSON.stringify(gs.body)}`);
  chk("T611-W5", "PUT /goods-receipts/settings: 25/5 · เกิน 100 = 422", ok2(gw.status) && gw.body?.data?.overTolerancePct === 25 && gw.body.data.priceTolerancePct === 5 && (await call("PUT", "/goods-receipts/settings", kO.rawKey, { overTolerancePct: 101 })).status === 422, "25/5", `${gw.status} ${JSON.stringify(gw.body)}`);

  // ═══ เครื่องมือเลขา ═══
  const names = ["account_set_document_currency", "account_fx_settings", "account_update_fx_settings", "account_fx_open_items", "account_fx_revalue", "account_print_templates", "account_update_print_templates", "account_set_document_print_template", "account_set_print_image", "account_approval_settings", "account_update_approval_settings", "account_document_approval", "account_decide_approval", "account_submit_approval", "account_pending_approvals", "account_dimensions", "account_update_dimensions", "account_set_document_dimensions", "account_pl_by_dimension", "account_po_receipt_status", "account_create_goods_receipt", "account_issue_goods_receipt", "account_void_goods_receipt", "account_goods_receipt_to_purchase", "account_gr_settings", "account_update_gr_settings"];
  const toolNames = AO.accountToolNames();
  const homes = names.map((n) => (SK.SKILLS as Any[]).filter((s) => s.tools.includes(n)).map((s) => s.id));
  // ORACLE-EDIT (เลน 2 · T6b step 0): เครื่องมือ T6a ย้ายออกจากสกิล `account` ไปสกิลย่อยตาม T7.md (account_records/ledger/settings/workflow · เพดาน 40) —
  //   ข้อนี้ตรวจ "อยู่สกิลเดียว และเป็นสกิลที่ op ประกาศ (tool.skill)" แทน "อยู่ใน account"
  const REG: Any = await import("@/lib/modules/account/api/registry" as string);
  const declared = names.map((n) => (REG.ACCOUNT_OPS as Any[]).find((o) => o.tool?.name === n)?.tool?.skill ?? "account");
  chk("T6A-AI1", "เครื่องมือเลขา 26 ตัวมีในทะเบียน op + อยู่ในสกิลเดียวตามที่ op ประกาศ (สกิลย่อยของบัญชี)", names.every((n) => toolNames.includes(n)) && homes.every((h, i) => h.length === 1 && h[0] === declared[i] && h[0] !== "account"), "26 · สกิลย่อย", JSON.stringify(homes));
  const run = await AO.runAccountTool(tid, "account_fx_settings", {}, { systemId: SYS });
  const prop = await AO.runAccountTool(tid, "account_decide_approval", { documentId: qt.id, decision: "APPROVE" }, { systemId: SYS });
  const txt = JSON.stringify(run ?? {});
  chk("T6A-AI2", "เครื่องมืออ่านทำงาน (ไม่มี path ภายใน) · เครื่องมือเขียน = ข้อเสนอให้คนกดยืนยัน", run?.mode !== "error" && !/references\//.test(txt) && prop?.mode === "propose", "read/propose", `${txt.slice(0, 200)} ${JSON.stringify(prop).slice(0, 200)}`);
  const pay2 = await AO.runAccountTool(tid, "account_record_payment", { documentId: inv2.id, paidAt: T, amountSatang: 1, financeAccountId: fin.id, fx: { fcAmount: 10_000, rate: "40.5" } }, { systemId: SYS });
  chk("T6A-AI3", "เลขาบันทึกรับเงินสกุลต่างประเทศได้ (ข้อเสนอที่มีช่อง fx)", pay2?.mode === "propose" && JSON.stringify(pay2).includes("40.5"), "propose", JSON.stringify(pay2).slice(0, 300));
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  if (tid) {
    const rows: { table_name: string }[] = await prisma.$queryRaw`SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
    let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
    for (let pass = 0; pass < 12 && pending.length; pass++) {
      const still: string[] = [];
      for (const t of pending) { try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tid); } catch { still.push(t); } }
      if (still.length === pending.length) break;
      pending = still;
    }
    await prisma.tenant.deleteMany({ where: { id: tid } });
  }
  await prisma.user.deleteMany({ where: { email: { startsWith: "qc-at6a-" } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC API T6a: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
