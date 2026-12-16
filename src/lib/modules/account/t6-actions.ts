"use server";

// t6-actions.ts — server actions ของ T6.5 T6.6 T6.7 T6.11 (เลน 2) · ทุกตัวตรวจสิทธิ์ก่อนแตะข้อมูล (fitness F6) · คำเตือนกฎหมายไม่บล็อก (ติ๊กยืนยัน)
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountSystem } from "./guard";
import { assertAccountCan, mc, assertAccountCanDocId } from "./access";
import { setSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS, FX_RATE_SOURCES } from "@/lib/core/settings/defs/account";
import { applyDocFx, postFxRevaluation } from "./fx";
import { recordPayments } from "./payment";
import { savePrintTemplates, setDocumentPrintTemplate } from "./print-assets";
import { PRINT_TEMPLATES } from "./settings-schema";
import { decideApproval, saveApprovalConfig, submitApproval } from "./approval-chain";
import { saveDimensions, setDocumentDimensions } from "./dimensions";
import { convertGoodsReceipt, createGoodsReceiptFromPo, issueGoodsReceipt, voidGoodsReceipt } from "./goods-receipt";
import { legalWarningsText } from "@/lib/core/settings/legal/warnings";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** ข้อความผล → query (ก่อน #anchor ของหัวข้อ — ไม่งั้นข้อความไปอยู่ใน fragment และไม่ขึ้นบนจอ) */
const go = (back: string, ok: boolean, text: string): never => {
  const [path, hash] = back.split("#");
  return redirect(`${path}${path!.includes("?") ? "&" : "?"}${ok ? "msg" : "err"}=${encodeURIComponent(text)}${hash ? `#${hash}` : ""}`);
};
const backOf = (f: FormData, systemId: string) => {
  const b = str(f, "back");
  return b.startsWith(`/app/sys/${systemId}/account/`) ? b : `/app/sys/${systemId}/account`;
};
/** "1,234.56" → 123456 (หน่วยย่อย ×100) · ไม่ถูกต้อง = NaN */
const minor = (v: string) => Math.round(Number(v.replace(/,/g, "")) * 100);

// ═══════════════ T6.5 ═══════════════
export async function setDocCurrencyAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.create", { tenantId, systemId }, str(f, "docId").slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const cur = str(f, "currency").toUpperCase();
  const src = str(f, "rateSource");
  const r = await applyDocFx({ tenantId, systemId }, str(f, "docId").slice(0, 40), cur && cur !== "THB" ? { currency: cur, rate: str(f, "rate"), rateDate: str(f, "rateDate") || null, rateSource: (FX_RATE_SOURCES as readonly string[]).includes(src) ? (src as "BANK_BUY" | "BOT_REF") : null, rateBank: str(f, "rateBank") || null } : null);
  revalidatePath(back);
  go(back, r.ok, r.ok ? (r.fx ? `ตั้งสกุล ${r.fx.currency} อัตรา ${r.fx.rate} แล้ว — คิดเป็นบาทใหม่แล้ว` : "เปลี่ยนเป็นเอกสารเงินบาทแล้ว") : r.reason);
}

export async function recordFxPaymentAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.payment.record");
  const fc = minor(str(f, "fcAmount"));
  if (!(fc > 0)) go(back, false, "กรุณาใส่ยอดสกุลต่างประเทศ");
  const paidAt = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "paidAt")) ? str(f, "paidAt") : new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const r = await recordPayments(tenantId, systemId, str(f, "docId").slice(0, 40), [{ paidAt, financeAccountId: str(f, "financeAccountId") || null, amountSatang: 1, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: Math.max(0, Math.round(Number(str(f, "fee") || 0) * 100)) || 0, cheque: null, fx: { fcAmount: fc, rate: str(f, "rate"), rateDate: str(f, "rateDate") || paidAt } }], { userId });
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกรับ/จ่ายชำระสกุลต่างประเทศแล้ว (ลงกำไร/ขาดทุนจากอัตราแลกเปลี่ยนให้แล้ว)" : r.reason);
}

export async function saveFxSettingsAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const src = str(f, "rateSource");
  if (!(FX_RATE_SOURCES as readonly string[]).includes(src)) go(back, false, "แหล่งอัตราไม่ถูกต้อง");
  const r = await setSettings({ ...mc(auth), userId }, { tenantId }, [
    { key: ACCOUNT_SETTING_KEYS.fxRateSource, scope: "ACCOUNT_BOOK", scopeId: systemId, value: src },
    { key: ACCOUNT_SETTING_KEYS.fxBankName, scope: "ACCOUNT_BOOK", scopeId: systemId, value: str(f, "bankName").slice(0, 80) },
  ]);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกแหล่งอัตราแลกเปลี่ยนแล้ว" : "บันทึกไม่สำเร็จ");
}

export async function postFxRevaluationAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.journal.adjust");
  const rates: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (k.startsWith("rate_") && String(v).trim()) rates[k.slice(5).toUpperCase()] = String(v).trim();
  const r = await postFxRevaluation({ tenantId, systemId }, str(f, "asOf"), rates, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? `บันทึกรายการปรับมูลค่าแล้ว (ผลต่างรวม ${(r.totalDiff / 100).toFixed(2)} บาท)` : r.reason);
}

// ═══════════════ T6.6 ═══════════════
export async function savePrintTemplatesAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const byType: Record<string, { template?: string | null; language?: string | null }> = {};
  for (const [k, v] of f.entries()) {
    const m = /^(tpl|lang)_([A-Z_]+)$/.exec(k);
    if (!m) continue;
    const e = (byType[m[2]!] ??= { template: null, language: null });
    if (m[1] === "tpl") e.template = String(v) || null;
    else e.language = String(v) || null;
  }
  // ACC T6 Job 0 ข้อ 5 ▸ ช่องติ๊กต่อแม่แบบ (ไม่ติ๊ก = ปิด) — ฟอร์มส่ง fxrefForm=1 มาด้วยเสมอ ◂
  const fxRefByTemplate = str(f, "fxrefForm") === "1" ? Object.fromEntries(PRINT_TEMPLATES.map((t) => [t, f.getAll("fxref").map(String).includes(t)])) : undefined;
  const r = await savePrintTemplates({ tenantId, systemId }, { template: (str(f, "template") || undefined) as never, language: (str(f, "language") || undefined) as never, byType, signerName: str(f, "signerName"), signerTitle: str(f, "signerTitle"), fxRefByTemplate });
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกแม่แบบใบพิมพ์แล้ว" : r.reason);
}

export async function setDocPrintTemplateAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.create", { tenantId, systemId }, str(f, "docId").slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const r = await setDocumentPrintTemplate({ tenantId, systemId }, str(f, "docId").slice(0, 40), { template: str(f, "template") || null, language: str(f, "language") || null }, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกแม่แบบของเอกสารนี้แล้ว" : r.reason);
}

// ═══════════════ T6.7 ═══════════════
export async function saveApprovalAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const ids = f.getAll("ruleId").map((x) => String(x).trim());
  const types = f.getAll("ruleTypes").map((x) => String(x).trim());
  const mins = f.getAll("ruleMin").map((x) => String(x).trim());
  const steps = f.getAll("ruleSteps").map((x) => String(x).trim());
  const selfs = new Set(f.getAll("ruleSelf").map(String));
  const rules = ids
    .map((id, i) => ({ id, docTypes: (types[i] ?? "").split(/[\s,]+/).filter(Boolean), minSatang: Math.round(Number((mins[i] ?? "0").replace(/,/g, "")) * 100), steps: (steps[i] ?? "").split(/[\s,>]+/).filter(Boolean).map((t) => (t.startsWith("user:") ? { userId: t.slice(5) } : { roleKey: t })), allowSelf: selfs.has(id) }))
    .filter((r) => r.id);
  const r = await saveApprovalConfig({ ...mc(auth), userId }, { tenantId, systemId }, { enabled: str(f, "enabled") === "1", rules });
  revalidatePath(back);
  go(back, r.ok, r.ok ? (r.warning ? `บันทึกสายอนุมัติแล้ว · ${r.warning}` : "บันทึกสายอนุมัติแล้ว") : r.reason);
}

export async function decideApprovalAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.approve", { tenantId, systemId }, str(f, "docId").slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂ · S2-A (R4 ต่ำ 2) ▸ ตัดสินการอนุมัติ = สิทธิ์อนุมัติ (เท่า REST) ไม่ใช่แค่ดู ◂
  const decision = str(f, "decision") === "REJECT" ? "REJECT" : "APPROVE";
  // audit 1214 RV2 (SF3) ▸ hash ของเนื้อหาที่ผู้อนุมัติเห็นตอนเปิดหน้า (ว่าง = หน้าเก่าก่อนแก้ ⇒ ปฏิเสธ ให้โหลดหน้าใหม่) ◂
  const r = await decideApproval({ tenantId, systemId }, str(f, "docId").slice(0, 40), { userId }, decision, str(f, "note") || null, { expectedHash: str(f, "contentHash").slice(0, 80) });
  revalidatePath(back);
  go(back, r.ok, r.ok ? (decision === "APPROVE" ? (r.state.complete ? "อนุมัติครบทุกขั้นแล้ว" : `อนุมัติขั้นนี้แล้ว — รอขั้นที่ ${r.state.nextStep}`) : "ไม่อนุมัติ (ตีกลับ) แล้ว — แก้แล้วส่งอนุมัติใหม่") : r.reason);
}

export async function submitApprovalAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.create", { tenantId, systemId }, str(f, "docId").slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const r = await submitApproval({ tenantId, systemId }, str(f, "docId").slice(0, 40), { userId });
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ส่งอนุมัติแล้ว" : r.reason);
}

export async function saveDimensionsAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const rows = (p: string) => {
    const codes = f.getAll(`${p}Code`).map((x) => String(x).trim());
    const names = f.getAll(`${p}Name`).map((x) => String(x).trim());
    const off = new Set(f.getAll(`${p}Off`).map(String));
    return codes.map((code, i) => ({ code, name: names[i] ?? "", active: !off.has(code) })).filter((r) => r.code || r.name);
  };
  const r = await saveDimensions({ ...mc(auth), userId }, { tenantId, systemId }, { projects: rows("p"), costCentres: rows("c") });
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกโครงการ/ศูนย์ต้นทุนแล้ว" : r.reason);
}

export async function setDocDimensionsAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.create", { tenantId, systemId }, str(f, "docId").slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const lines: { lineId: string; projectCode: string | null; costCentreCode: string | null }[] = [];
  for (const [k] of f.entries()) {
    const m = /^lp_(.+)$/.exec(k);
    if (m) lines.push({ lineId: m[1]!, projectCode: str(f, `lp_${m[1]}`) || null, costCentreCode: str(f, `lc_${m[1]}`) || null });
  }
  const r = await setDocumentDimensions({ tenantId, systemId }, str(f, "docId").slice(0, 40), { projectCode: str(f, "projectCode") || null, costCentreCode: str(f, "costCentreCode") || null, lines }, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกโครงการ/ศูนย์ต้นทุนของเอกสารแล้ว" : r.reason);
}

// ═══════════════ T6.11 ═══════════════
export async function saveGrSettingsAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = `/app/sys/${systemId}/account/settings/advanced?s=gr#gr`;
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const n = (k: string) => Math.max(0, Math.min(100, Math.round(Number(str(f, k) || 0)) || 0));
  const r = await setSettings({ ...mc(auth), userId }, { tenantId }, [
    { key: ACCOUNT_SETTING_KEYS.grOverTolerancePct, scope: "ACCOUNT_BOOK", scopeId: systemId, value: n("over") },
    { key: ACCOUNT_SETTING_KEYS.grPriceTolerancePct, scope: "ACCOUNT_BOOK", scopeId: systemId, value: n("price") },
  ]);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกค่าการรับสินค้าแล้ว" : "บันทึกไม่สำเร็จ");
}

export async function createGoodsReceiptAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.expense.create"); // audit 1214 รอบ 2 (A) ▸ ใบรับสินค้า = ฝั่งจ่าย ◂
  const lines: { poLineId: string; qty: number }[] = [];
  for (const [k, v] of f.entries()) {
    const m = /^qty_(.+)$/.exec(k);
    if (m && String(v).trim()) lines.push({ poLineId: m[1]!, qty: Number(String(v).replace(/,/g, "")) });
  }
  const r = await createGoodsReceiptFromPo({ tenantId, systemId }, str(f, "poId").slice(0, 40), { lines, createdById: userId });
  if (!r.ok) go(back, false, r.reason);
  const ok = r as { ok: true; id: string; warnings: { messageTh: string }[] };
  revalidatePath(back);
  redirect(`/app/sys/${systemId}/account/goods-receipt/${ok.id}?msg=${encodeURIComponent(`สร้างใบรับสินค้าร่างแล้ว${ok.warnings.length ? ` — ${ok.warnings.map((w) => w.messageTh).join(" · ")}` : ""}`)}`);
}

export async function issueGoodsReceiptAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.expense.approve");
  const r = await issueGoodsReceipt({ tenantId, systemId }, str(f, "docId").slice(0, 40), { ack: { codes: f.getAll("ack").map(String), actorId: userId, actorType: "USER", via: "screen" }, actorId: userId });
  revalidatePath(back);
  if (!r.ok) go(back, false, r.reason === "LEGAL_ACK_REQUIRED" ? `ต้องติ๊กยืนยันก่อน: ${legalWarningsText(r.warnings ?? [])}` : r.reason);
  const ok = r as { ok: true; docNo: string };
  go(back, true, `ออกใบรับสินค้า ${ok.docNo} แล้ว — รับเข้าคลังแล้ว`);
}

export async function voidGoodsReceiptAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.doc.void");
  assertAccountCan(auth, "account.expense.view"); // audit 1214 S2-A ▸ ใบรับสินค้าเป็นเอกสารฝั่งจ่าย (เท่า REST) ◂
  const r = await voidGoodsReceipt({ tenantId, systemId }, str(f, "docId").slice(0, 40), str(f, "reason"), userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ยกเลิกใบรับสินค้าแล้ว (ตัดของออกจากคลังและกลับรายการบัญชีแล้ว)" : r.reason);
}

export async function goodsReceiptToPurchaseAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.expense.create");
  const r = await convertGoodsReceipt({ tenantId, systemId }, str(f, "docId").slice(0, 40), userId);
  if (!r.ok) go(back, false, r.reason);
  const ok = r as { ok: true; id: string; warnings: { messageTh: string }[] };
  redirect(`/app/sys/${systemId}/account/purchase/${ok.id}?msg=${encodeURIComponent(`สร้างใบซื้อร่างจากใบรับสินค้าแล้ว — แก้ให้ตรงใบแจ้งหนี้ผู้ขายก่อนออก${ok.warnings.length ? ` · ${ok.warnings.map((w) => w.messageTh).join(" · ")}` : ""}`)}`);
}
