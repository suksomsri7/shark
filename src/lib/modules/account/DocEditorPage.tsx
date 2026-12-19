import { defaultInputVatStatus } from "./input-vat-shared";
import { notFound, redirect } from "next/navigation";
import { kindFromProductType } from "./tax-point-shared";
import type { AccountDocType } from "@prisma/client";
import { thaiDateKey } from "@/lib/ui/date";
import { storageEnabled } from "@/lib/storage/service";
import { branchLabelTh, loadBranches } from "./branches"; // ACC 19 พ.ย. (ของค้าง T5.11) ◂
import { getAccMode } from "@/components/account-v2/mode";
import { DocEditorV2 } from "@/components/account-v2/DocEditorV2";
import {
  newLineDraft,
  unpackDescription,
  unpackAdjustReason,
  type AttachmentView,
  type DocDraftValue,
  type FavoriteSet,
  type LineDraft,
  type StepView,
} from "@/components/account-v2/doc-editor-types";
import { requireAccountPage } from "./guard";
import { accountCan, accountCanDoc } from "./access";
import { listAssetAccounts as listFixedAssetLedgers } from "./asset";
import { resolveMapping } from "./gl";
import { docSideAction } from "./doc-side";
// 🔴 หน้านี้ **ไม่ import prisma** — ทุกการอ่าน DB ผ่านชั้น service/product (fitness F5)
import {
  docChainMap,
  getDocFavorites,
  getDocument,
  getDocRef,
  getSettings,
  listContacts,
  listTenantMembers,
  listUsedTags,
  outstandingByContacts,
  previewNextDocNo,
  priceModeOf,
  creditAvailableNow,
  listDocPayments,
  draftReceiptAttachedPayments,
  editorVatRounding, // TAXOPT F2 ◂
} from "./service";
import { computeDueDate, defaultDaysFor } from "./settings-schema";
import { tagsForDocType } from "./doc-settings";
import { defaultPriceModeOf, whtDefaultForAccountCode } from "./policy"; // §9.3
import { previewNextExpenseDocNo, creditAvailableExpenseNow } from "./expense";
import { listPaymentChannels } from "./payment";
import { listExpenseAccounts, listIncomeAccounts, listProducts, listUnits } from "./product";
import { listAttachments } from "./attachment";
import { viewableAttachmentUrl } from "./attachment-shared"; // CRM C3.5 ◂
import { legalUiOptionsAt } from "./legal-values";
import {
  canCreateDirect,
  dueLabelOf,
  editorDefOf,
  editorDetailPath,
  editorListPath,
  requiresLineAccount,
  sideOf,
  STEP_CODE,
  stepChainFor,
  stepLabelOf,
  isAdjustType,
  adjustRefDocTypesFor,
  adjustRefLabelFor,
  adjustSeedContact,
  canPayAfterIssue,
} from "./doc-editor-config";

// ─────────────────────────────────────────────────────────────
// DocEditorPage — ตัวประกอบหน้า (server) ของฟอร์ม V2
// route ทั้ง 20 เส้น (รายรับ 8 × [new|edit] ผ่าน [docType] + รายจ่าย 9 × [new|edit]) เรียกตัวนี้ตัวเดียว
// ⇒ กติกาสิทธิ์/การโหลดข้อมูล/ค่าเริ่มต้น อยู่ที่เดียว ไม่มีทางหลุดไปทีละหน้า
// ─────────────────────────────────────────────────────────────

/** ISO + n วัน (คำนวณบนสตริง ไม่พึ่ง TZ ของเครื่อง) */
function isoPlusDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const isoOf = (d: Date | null | undefined) => (d ? thaiDateKey(d) : "");

export async function DocEditorPage({
  systemId,
  docType,
  docId,
  refId,
  prefill,
  copyFromId,
}: {
  systemId: string;
  docType: AccountDocType;
  docId?: string;
  /** WO 1.6 §5.2 J — เอกสารอ้างอิงที่เลือกจากขั้น ① ของ wizard (เฉพาะตอนสร้างใหม่ `?ref=<id>`) */
  refId?: string;
  /** WO 9.4 §0.3 ข้อ 3 — เติมค่าเริ่มต้นจากแผง "สร้างด่วน" (⌘K) ผ่าน query `?contactId=&amount=` — เฉพาะตอน
   * สร้างใหม่จริง ๆ (ไม่ใช่แก้ร่างเดิม/ไม่ใช่ wizard ปรับปรุงหนี้ที่มี refDoc ของตัวเองอยู่แล้ว) */
  prefill?: { contactId?: string; amountSatang?: number };
  /** ACCOUNT-FIX A7 — "คัดลอกเป็นร่างใหม่" (`?copy=<docId>`): เติมผู้ติดต่อ/รายการ/หมายเหตุจากใบชนิดเดียวกัน · วันที่/เลขที่ใหม่ · ยังไม่บันทึกจนกดบันทึก */
  copyFromId?: string;
}) {
  const def = editorDefOf(docType);
  if (!def) notFound();
  const { tenantId, auth } = await requireAccountPage(systemId, docSideAction("account.doc.create", docType)); // audit 1214 รอบ 2 (A) ▸ ฝั่งจ่าย = account.expense.create ◂
  // audit 1214 H-10 — ปุ่มอนุมัติ/ออกเอกสารของฟอร์มต้องตรงสิทธิ์จริง (approveDocAction = account.doc.issue ·
  //   ใบเสร็จ = + account.payment.record) — ไม่มีสิทธิ์ = ไม่แสดงปุ่ม (ด่านจริงยังอยู่ที่ action)
  // รวม m2 ▸ ถามตามฝั่งของเอกสาร (ฝั่งจ่าย = account.expense.issue) ให้ตรงด่าน assertAccountCanDocId ของ approveDocAction ◂
  const canIssue =
    accountCanDoc(auth, "account.doc.issue", docType) && (docType !== "RECEIPT" || accountCanDoc(auth, "account.payment.record", docType));
  const base = `/app/sys/${systemId}/account`;
  const listPath = editorListPath(base, docType);
  const adjustMode = isAdjustType(docType);

  const settings = await getSettings(tenantId, systemId);
  // โหมดง่าย/นักบัญชี ตัดสินฝั่ง server จากคุกกี้ (§0.3-1) แล้วส่งลงเป็น prop — ห้ามให้ client เดาเอง
  const accMode = await getAccMode();
  if (docType === "TAX_INVOICE" && !settings.vatRegistered) notFound();
  if (!docId && !canCreateDirect(docType)) {
    // ชนิดที่เกิดจากการแปลงเท่านั้น — เข้าหน้า "สร้าง" ตรง ๆ ไม่ได้ (§5.1)
    redirect(`${listPath}?err=${encodeURIComponent("เอกสารชนิดนี้สร้างได้จากการแปลงเอกสารต้นทางเท่านั้น")}`);
  }

  const doc = docId ? await getDocument(tenantId, systemId, docId) : null;
  // ACC 19 พ.ย. (ของค้าง T5.11) ▸ ช่องสาขาบนฟอร์ม — เฉพาะร้านที่ตั้งสาขาไว้ (ไม่มีสาขา = ไม่แสดงช่อง) ◂
  const branchSetup = await loadBranches({ tenantId, systemId });
  const branchOptions = branchSetup.branches.length ? branchSetup.all.map((b) => ({ code: b.code, label: branchLabelTh(b) })) : undefined;
  if (docId && (!doc || doc.docType !== docType)) notFound();
  if (doc && doc.status !== "DRAFT") redirect(editorDetailPath(base, docType, doc.id));
  // ACCOUNT-FIX A7 — ต้นฉบับของ "คัดลอก": ชนิดเดียวกันเท่านั้น (getDocument กรอง tenant/system แล้ว) · ไม่ใช้กับใบปรับปรุงหนี้ (มีเอกสารอ้างอิงของตัวเอง)
  const copyRaw = !docId && copyFromId && !adjustMode ? await getDocument(tenantId, systemId, copyFromId) : null;
  const copy = copyRaw && copyRaw.docType === docType ? copyRaw : null;
  /** ใบที่ให้ค่าหัวเอกสาร (ร่างเดิม หรือ ต้นฉบับที่คัดลอก) — วันที่/เลขที่/สถานะ ไม่เอามาจากต้นฉบับ */
  const head = doc ?? copy;

  // ── WO 1.6 §5.2 J — เอกสารอ้างอิงของ wizard ปรับปรุงหนี้ (ขั้น ②) ──
  // ร่างเดิม (docId มีค่า) → อ้างอิงมาจาก doc.sourceDocId ที่ persist ไว้แล้วเสมอ (ตัด `?ref=` ทิ้ง กันคนแก้ผ่าน URL)
  // สร้างใหม่ (docId ไม่มีค่า) → อ้างอิงมาจาก query `?ref=` ของ wizard ขั้น ①
  const effectiveRefId = docId ? (doc?.sourceDocId ?? null) : adjustMode && refId ? refId : null;
  let refDoc: Awaited<ReturnType<typeof getDocument>> | null = null;
  let capSatang: number | null = null;
  if (adjustMode && effectiveRefId) {
    const refRow = await getDocRef(tenantId, systemId, effectiveRefId);
    // เชื่อ id จาก query ไม่ได้เฉย ๆ — ต้องเป็นของ tenant/system นี้ + เป็นชนิดที่อนุญาตให้อ้างอิงของ docType นี้เท่านั้น
    if (refRow && adjustRefDocTypesFor(docType).includes(refRow.docType)) {
      refDoc = await getDocument(tenantId, systemId, effectiveRefId);
      if (refDoc) {
        if (docType === "CREDIT_NOTE") capSatang = await creditAvailableNow(systemId, effectiveRefId, docId);
        if (docType === "CREDIT_NOTE_RECEIVED") capSatang = await creditAvailableExpenseNow(systemId, effectiveRefId, docId);
      }
    }
  }

  const side = sideOf(docType);
  const today = thaiDateKey(new Date());
  const issueDate = isoOf(doc?.issueDate) || today;

  const [contactRows, productRows, units, incomeAccounts, expenseAccounts, salesUsers, tagOptions, attachments, outstanding, favorites] =
    await Promise.all([
      listContacts(tenantId, systemId),
      listProducts(tenantId, systemId),
      listUnits(tenantId, systemId),
      listIncomeAccounts(tenantId, systemId),
      listExpenseAccounts(tenantId, systemId),
      listTenantMembers(tenantId),
      // ACCOUNT-FIX A6 — แท็กที่ตั้งไว้ในหน้าตั้งค่า (เฉพาะที่ใช้กับชนิดนี้ · ไม่รวมที่เก็บเข้ากรุ) มาก่อน ตามด้วยแท็กที่เคยใช้
      Promise.all([tagsForDocType({ tenantId, systemId }, docType), listUsedTags(tenantId, systemId)]).then(([defined, used]) => [
        ...new Set([...defined.map((t) => t.name), ...used]),
      ]),
      doc ? listAttachments(tenantId, systemId, { documentId: doc.id }) : Promise.resolve([]),
      outstandingByContacts(tenantId, systemId),
      getDocFavorites(tenantId, systemId),
    ]);

  // ── ป้ายเลขที่เอกสาร: พรีวิว "เลขถัดไป" (ไม่จอง — ร่างต้องไม่กินเลข) ──
  const docNoPreview =
    doc?.docNo ??
    (side === "revenue"
      ? await previewNextDocNo(systemId, docType, new Date(`${issueDate}T00:00:00.000Z`))
      : await previewNextExpenseDocNo(systemId, docType, new Date(`${issueDate}T00:00:00.000Z`)));

  const unitName = new Map(units.map((u) => [u.id, u.name]));
  // audit 1214 H-04 — ซื้อสินทรัพย์: บรรทัดต้องลงบัญชีสินทรัพย์ถาวร (16xx ไม่รวมค่าเสื่อมสะสม 16x9) ไม่ใช่ค่าใช้จ่าย 5xxx/6xxx
  //   (gl ลง Dr บัญชีของบรรทัดแรก ⇒ เดิมเลือกได้แต่ค่าใช้จ่าย = ซื้อสินทรัพย์กลายเป็นค่าใช้จ่าย) · ค่าเริ่มต้น = ผังจับคู่
  //   ASSET_DEFAULT (1610) — ตัวเดียวกับที่ gl ใช้เมื่อบรรทัดไม่ระบุ (ทางแปลงใบสั่งซื้อสินทรัพย์)
  const assetPurchase = docType === "ASSET_PURCHASE";
  const assetLedgers = assetPurchase ? await listFixedAssetLedgers({ tenantId, systemId }) : [];
  const defaultAssetAccountId = assetPurchase
    ? await resolveMapping({ tenantId, systemId }, "ASSET_DEFAULT", docType).catch(() => null)
    : null;
  // §9.3: ติด "หัก ณ ที่จ่ายเริ่มต้น" ของนโยบายมากับตัวเลือกบัญชี → เลือกบัญชีแล้วฟอร์มเติมให้เอง
  const accounts = (assetPurchase ? assetLedgers : side === "revenue" ? incomeAccounts : expenseAccounts).map((a) => {
    const w = side === "expense" ? whtDefaultForAccountCode(settings.policy, a.code) : null;
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      whtIncomeType: w?.incomeType ?? null,
      whtRateBp: w?.rateBp ?? null,
      vatTreatment: "vatTreatment" in a ? ((a as { vatTreatment?: string | null }).vatTreatment ?? null) : null, // ACC T1.4
    };
  });
  /** ACC T0.2 ▸ ค่ากฎหมายของฟอร์ม ณ วันที่เอกสาร: ตัวเลือก VAT + อัตราหัก ณ ที่จ่ายแนะนำ (นโยบายร้านทับตาราง) ◂ */
  const legal = await legalUiOptionsAt(
    { tenantId, systemId },
    new Date(`${issueDate}T00:00:00.000Z`),
    settings.policy.whtDefaults,
    side === "expense" ? "SHOP_PAYS" : "CUSTOMER_PAYS",
  );

  // ── stepper (§5.2 A) ──
  const chain = stepChainFor(docType);
  const related = await docChainMap(tenantId, systemId, doc);
  const steps: StepView[] = chain.map((dt) => {
    const hit = related.get(dt);
    return {
      code: STEP_CODE[dt] ?? dt,
      label: stepLabelOf(dt),
      docNo: dt === docType ? undefined : (hit?.docNo ?? undefined),
      href: hit ? editorDetailPath(base, dt, hit.id) : undefined,
      state: dt === docType ? "current" : hit ? "done" : "next",
    };
  });

  // ── ค่าเริ่มต้นของฟอร์ม ──
  // WO 1.6: สร้างใหม่จาก wizard (ไม่มี doc ของตัวเองแต่มี refDoc) → ผู้ติดต่อ/รายการ ดึงมาจากเอกสารอ้างอิงให้แก้ไข
  const seededContact = adjustSeedContact(doc, refDoc);
  // WO 9.4 — prefill จาก ⌘K "สร้างด่วน" ใช้ได้เฉพาะตอนสร้างใหม่จริง ๆ (ไม่มีร่างเดิม/ไม่ใช่ wizard ปรับปรุงหนี้
  // ที่มีเอกสารอ้างอิงของตัวเองอยู่แล้ว — ไม่งั้นจะไปทับผู้ติดต่อ/ยอดของร่าง/เอกสารอ้างอิงที่ถูกต้องอยู่แล้ว)
  const prefillActive = !doc && !refDoc && !copy && !!prefill;
  const contactId = seededContact.contactId || (copy?.contactId ?? null) || (prefillActive ? (prefill?.contactId ?? null) : null);
  const contactRow = contactRows.find((c) => c.id === contactId);
  // WO 8.1 (§9.2 "วันที่ครบกำหนด"): ค่าเริ่มต้นต่อชนิดมาจากหน้าตั้งค่า · เครดิตเทอมของลูกค้ารายนั้นชนะเสมอ
  // (ตั้งไว้ที่ผู้ติดต่อ = ข้อตกลงเฉพาะราย ย่อมเจาะจงกว่าค่ากลางของกิจการ)
  const dueDays =
    docType === "QUOTATION"
      ? settings.doc.due.quotationValidDays
      : docType === "PURCHASE_ORDER" || docType === "ASSET_PURCHASE_ORDER"
        ? // ACCOUNT-FIX A6 — ใบสั่งซื้อ = "กำหนดส่ง" (ค่าตั้ง purchaseOrderDueDays) ไม่ใช่เครดิตเทอมของผู้ขาย
          (defaultDaysFor(settings.doc, docType) ?? settings.defaultDueDays)
        : (contactRow?.creditTermDays || defaultDaysFor(settings.doc, docType) || settings.defaultDueDays);
  const lineSourceDoc = doc ?? refDoc ?? copy;
  const fxEdit = !!doc?.currency; // ACC T6.5 ◂
  const lines: LineDraft[] = lineSourceDoc?.lines.length
    ? lineSourceDoc.lines.map((l) => {
        const { name, description } = unpackDescription(l.description);
        const qty = Number(l.qty) || 0;
        return {
          ...newLineDraft(settings.vatRateBp),
          productId: l.productId,
          name,
          description,
          descriptionOpen: description.length > 0,
          accountId: l.accountId ?? (assetPurchase ? defaultAssetAccountId : null),
          qty,
          unitName: l.unitName ?? "",
          // ACC T6.5 ▸ ร่างสกุลต่างประเทศ: ฟอร์มแสดง/บันทึกราคาเป็นสกุลเอกสาร (บาทคิดใหม่จากอัตราหลังบันทึก) ◂
          unitPriceSatang: fxEdit && l.fcUnitPrice != null ? l.fcUnitPrice : l.unitPrice,
          discount: ((d) => ({ mode: "amount" as const, satang: qty > 0 ? Math.round(d / qty) : d, percentBp: 0 }))(fxEdit && l.fcDiscount != null ? l.fcDiscount : l.discount),
          vatRateBp: l.vatRateBp,
          whtIncomeType: l.whtIncomeType,
          whtRateBp: l.whtRateBp,
          lineKind: l.lineKind ?? null,
          // ACC T1.4 — สถานะภาษีซื้อของบรรทัด (ร่างเดิม/ใบอ้างอิง)
          inputVatStatus: side === "expense" && doc ? (l.inputVatStatus ?? null) : null,
          inputVatReason: side === "expense" && doc ? (l.inputVatReason ?? null) : null,
        };
      })
    : [{ ...newLineDraft(settings.vatRateBp), accountId: assetPurchase ? defaultAssetAccountId : null }];

  // WO 9.4 — เติมยอดเงินจาก ⌘K ลงบรรทัดว่างบรรทัดแรก (เฉพาะตอนสร้างใหม่ไม่มีรายการมาก่อนเลย — กันไปทับรายการจริง)
  if (prefillActive && prefill?.amountSatang != null && lines.length === 1 && !lineSourceDoc?.lines.length) {
    lines[0] = { ...lines[0]!, qty: 1, unitPriceSatang: prefill.amountSatang };
  }

  const lineBaseSum = lines.reduce((s, l) => s + Math.max(0, Math.round(l.qty * l.unitPriceSatang) - l.discount.satang * l.qty), 0);
  const docDiscountAmount = (fxEdit ? doc?.fcDiscountAmount : null) ?? head?.discountAmount ?? 0; // ACC T6.5 ◂
  const reasonSeed = unpackAdjustReason(doc?.adjustReason);
  const initial: DocDraftValue = {
    docNo: docNoPreview,
    contactId,
    contactLabel: seededContact.contactLabel || (copy || prefillActive ? (contactRow?.name ?? "") : ""),
    issueDate,
    dueDate:
      isoOf(docType === "QUOTATION" ? doc?.validUntil : doc?.dueDate) ||
      // นับจากวันที่ออก หรือ "สิ้นเดือนของวันที่ออก + n วัน" ตามที่ตั้งไว้ (§9.2)
      computeDueDate(issueDate, dueDays, settings.doc.due.basis),
    reference: head?.reference ?? "",
    // §9.3: ประเภทราคาเริ่มต้นมาจากนโยบายบัญชี (ไม่ได้ตั้ง = พฤติกรรมเดิม จด VAT → แยก VAT)
    priceMode: head ? priceModeOf(head.vatMode) : defaultPriceModeOf(settings.policy),
    autoTaxInvoice: doc?.autoTaxInvoice ?? null,
    autoReceipt: doc?.autoReceipt ?? null,
    // ACC T1.4 — สถานะที่ตรงกับค่าเริ่มของคู่ค้า = ไม่ได้เลือกเอง ⇒ ส่ง null (เปลี่ยนคู่ค้าในฟอร์มแล้วค่าเริ่มคำนวณใหม่)
    inputVatStatus:
      side === "expense" && doc?.inputVatStatus && doc.inputVatStatus !== defaultInputVatStatus({ vendorTaxId: contactRow?.taxId ?? null, settings: settings.doc.inputVat }).status
        ? doc.inputVatStatus
        : null,
    recognizeVatNow: doc ? doc.vatTiming !== "ON_PAYMENT" : settings.taxPointBasis !== "ON_PAYMENT",
    salesUserId: head?.salesUserId ?? null,
    tags: head?.tags ?? [],
    lines,
    docDiscount:
      head?.discountMode === "PERCENT" && lineBaseSum > 0
        ? { mode: "percent", satang: 0, percentBp: Math.round((docDiscountAmount * 10000) / lineBaseSum) }
        : { mode: "amount", satang: docDiscountAmount, percentBp: 0 },
    // หมายเหตุท้ายเอกสาร: ของชนิดนี้ก่อน (§9.2) → ข้อความกลางของกิจการ → ว่าง
    note: head?.note ?? settings.doc.notes[docType]?.footer ?? settings.footerNote ?? "",
    internalNote: head?.internalNote ?? "",
    adjustReasonCode: doc?.adjustReasonCode ?? reasonSeed.code, // ACC T2.3 ▸ รหัสที่เก็บไว้ชนะการแกะข้อความ ◂
    adjustReasonText: reasonSeed.text,
    vendorDocDate: doc?.vendorInvoiceDate ? new Date(new Date(doc.vendorInvoiceDate).getTime() + 7 * 3600_000).toISOString().slice(0, 10) : "", // ACC T2.3 ◂
    ...(branchOptions ? { branchCode: doc?.branchCode ?? branchSetup.home.code } : {}),
  };

  // ── WO 1.4 ส่วน D/F ──
  // D: หักเงินมัดจำได้เฉพาะ IV/RE (ขาย) และ PUR/EXP (ซื้อ) ตาม §5.2 D
  const depositEnabled = (["INVOICE", "RECEIPT", "PURCHASE", "EXPENSE"] as AccountDocType[]).includes(docType);
  const depositApplied = (doc?.relationsTo ?? [])
    .filter((r) => r.type === "DEPOSIT_APPLY")
    .map((r) => ({ depositId: r.from.id, docNo: r.from.docNo, amountSatang: r.amount ?? 0 }));
  // F: บล็อก "รับชำระเงิน" อยู่บนฟอร์มใบเสร็จรับเงิน (ภาพ g2) — ชนิดอื่นใช้แผงจากหน้าเอกสาร (§5.3)
  const paymentEnabled = docType === "RECEIPT";
  const paymentChannels = paymentEnabled ? await listPaymentChannels(tenantId, systemId) : [];
  const sourceRel = (doc?.relationsTo ?? []).find((r) => r.from.docType === "INVOICE");
  // CRM C5.4-C ▸ round 13 · R12-1/R12-2: ร่างใบเสร็จขายสดที่ผูกรายการรับไว้แล้ว — ส่งรายการเดิมให้ฟอร์มแสดง (ไม่ให้กรอกซ้ำ) ·
  //   รายการเดิมถูกยกเลิก/เช็คเด้งหมด ⇒ ธงเตือนว่าออกตอนนี้โดยไม่กรอกใหม่จะเป็นรับเงินสด ◂
  const draftPays = paymentEnabled && doc?.id && doc.status === "DRAFT" && !sourceRel ? await listDocPayments(tenantId, systemId, doc.id) : [];
  // round 14: ข้อมูลครบสำหรับส่งกลับเป็นแถวเดิม (เลขเช็ค/ธนาคาร/วันที่เช็ค · บัญชีเงิน · อัตรา WHT · ประเภทเงินได้ที่เสนอจากบรรทัด)
  const attachedPayments = draftPays.some((p) => !p.voidedAt) && doc?.id ? await draftReceiptAttachedPayments(tenantId, systemId, doc.id) : [];
  const attachedAllVoided = draftPays.length > 0 && attachedPayments.length === 0;
  const sourceDoc =
    paymentEnabled && sourceRel
      ? {
          docNo: sourceRel.from.docNo,
          href: editorDetailPath(base, "INVOICE", sourceRel.from.id),
          label: "ใบแจ้งหนี้",
        }
      : null;

  // WO 1.6 §5.2 J — chip "อ้างอิง<label> <docNo>" + เพดานยอดคงเหลือ (cap-line) ในหัวฟอร์มขั้น ②
  const refDocView = refDoc
    ? {
        id: refDoc.id,
        docNo: refDoc.docNo,
        href: editorDetailPath(base, refDoc.docType, refDoc.id),
        label: adjustRefLabelFor(docType),
        outstandingSatang: Math.max(0, refDoc.grandTotal - refDoc.paidTotal),
      }
    : null;

  const attachmentViews: AttachmentView[] = attachments.map((a) => ({
    id: a.id,
    fileName: a.fileName,
    fileUrl: viewableAttachmentUrl(a.id, a.fileUrl), // CRM C3.5 ▸ ไฟล์ส่วนตัว → ทางเข้าที่ตรวจสิทธิ์ ◂
    mimeType: a.mimeType ?? "application/octet-stream",
    sizeBytes: a.sizeBytes ?? 0,
  }));

  // 🔴 ไม่มีลิงก์ "← <ชนิดเอกสาร>" เหนือ h1 — breadcrumb ของ shell V2 (§1) ให้ทางกลับอยู่แล้ว
  //    (Fable QC ภาพจริง 3 ก.ย.: ซ้ำซ้อนกับ breadcrumb · g1 ไม่มีบรรทัดนี้)
  return (
    <div className="flex flex-col gap-3">
      {fxEdit && doc && (
        // ACC T6.5 ▸ บอกให้ชัดว่าราคาในฟอร์มเป็นสกุลเอกสาร (บาทคิดจากอัตราตอนบันทึก) ◂
        <div className="rounded-md border border-sky-300 bg-sky-50 px-3 py-2 text-xs text-sky-900" data-testid="editor-fx-banner">
          ราคาในฟอร์มนี้เป็นสกุล {doc.currency} · อัตรา 1 {doc.currency} = {doc.fxRate?.toString()} บาท — บันทึกแล้วระบบคิดเป็นบาท (ใบกำกับภาษีแสดงบาท) · เปลี่ยนสกุล/อัตราที่หน้าเอกสาร
        </div>
      )}
      <DocEditorV2
        currencyLabel={fxEdit && doc ? `${doc.currency} · 1 ${doc.currency} = ${doc.fxRate?.toString()} บาท (ตั้งที่หน้าเอกสาร)` : null}
        currencyCode={fxEdit && doc ? doc.currency : null}
        systemId={systemId}
        docType={docType}
        docLabel={def.label}
        side={side}
        accMode={accMode}
        basePath={base}
        listPath={listPath}
        detailPathFor={listPath}
        docId={doc?.id}
        steps={steps}
        vatRegistered={settings.vatRegistered}
        taxInvoiceSettings={{ goodsOnIssue: settings.doc.autoTaxInvoice.goodsOnIssue, mode: settings.doc.autoTaxInvoice.mode }}
        receiptAutoDefault={settings.doc.receipt.autoOnPayment}
        vatRateBp={settings.vatRateBp}
        vatRounding={await editorVatRounding(systemId, docType, effectiveRefId, settings.vatRounding)}
        branchName={settings.branchName ?? "สำนักงานใหญ่"}
        branches={branchOptions}
        dueLabel={dueLabelOf(docType)}
        contacts={[...contactRows.slice(0, 20), ...(contactRow && !contactRows.slice(0, 20).includes(contactRow) ? [contactRow] : [])].map((c) => ({
          id: c.id,
          name: c.name,
          sub: [c.taxId, c.phone].filter(Boolean).join(" · ") || undefined,
          outstandingSatang: outstanding.get(c.id) ?? 0,
          creditTermDays: c.creditTermDays,
          priceMode: c.defaultPriceMode ?? null,
          taxId: c.taxId ?? null, // ACC T1.4
          legalType: c.legalType === "PERSON" ? "PERSON" : "COMPANY",
        }))}
        inputVatSettings={settings.doc.inputVat}
        products={productRows.slice(0, 20).map((p) => ({
          id: p.id,
          name: p.name,
          sub: p.sku ?? undefined,
          priceSatang: (side === "revenue" ? p.salePrice : p.buyPrice) ?? p.salePrice ?? 0,
          unitName: p.unitId ? (unitName.get(p.unitId) ?? null) : null,
          vatRateBp: p.vatRateBp,
          accountId: assetPurchase ? defaultAssetAccountId : ((side === "revenue" ? p.incomeAccountId : p.expenseAccountId) ?? null),
          kind: kindFromProductType(p.type),
        }))}
        accounts={accounts}
        legal={legal}
        salesUsers={salesUsers}
        tagOptions={tagOptions}
        favorites={favorites as FavoriteSet[]}
        attachments={attachmentViews}
        storageEnabled={storageEnabled()}
        requireLineAccount={requiresLineAccount(docType)}
        defaultLineAccountId={defaultAssetAccountId}
        canIssue={canIssue}
        canManageContacts={accountCan(auth, "account.contact.manage")}
        initial={initial}
        depositDeductedSatang={doc?.depositDeducted ?? 0}
        depositEnabled={depositEnabled}
        depositApplied={depositApplied}
        paymentEnabled={paymentEnabled}
        payAfterIssue={canPayAfterIssue(docType)}
        paymentChannels={paymentChannels}
        attachedPayments={attachedPayments}
        attachedAllVoided={attachedAllVoided}
        sourceDoc={sourceDoc}
        adjustMode={adjustMode}
        refDoc={refDocView}
        capSatang={capSatang}
      />
    </div>
  );
}

export default DocEditorPage;
