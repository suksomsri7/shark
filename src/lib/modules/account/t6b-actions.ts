"use server";

// t6b-actions.ts — server actions ของ T6.1 T6.3 T6.4 T6.8 T6.9 (เลน 2 · T6b) · ทุกตัวตรวจสิทธิ์ก่อนแตะข้อมูล (fitness F6)
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { loadAccountSystem } from "./guard";
import { assertAccountCan, assertAccountCanDocId } from "./access";
import { publicOrigin } from "@/lib/core/origin";
import { setSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS } from "@/lib/core/settings/defs/account";
import { mc } from "./access";
import { BUILTIN_TEMPLATES, previewDocSend, sendDocToCustomer, setContactReminderOptOut, type SendChannel, type SendPurpose, type SendPreview } from "./doc-send";
import { addReviewItem, inviteAccountant, resolveReviewItem, revokeAccountant, revokeSignoff, signoffPeriod, type ReviewTarget } from "./accountant";
import { importSettlement, postImport, previewSettlement, saveMapping as saveMktMapping, setImportFeeInvoice, voidImport, PLATFORMS, type MktMapping, type MktPreview, type Platform } from "./marketplace";
import type { LegalWarning } from "@/lib/core/settings/legal/warnings";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const go = (back: string, ok: boolean, text: string): never => {
  const [path, hash] = back.split("#");
  return redirect(`${path}${path!.includes("?") ? "&" : "?"}${ok ? "msg" : "err"}=${encodeURIComponent(text)}${hash ? `#${hash}` : ""}`);
};
const backOf = (f: FormData, systemId: string) => {
  const b = str(f, "back");
  return b.startsWith(`/app/sys/${systemId}/account/`) ? b : `/app/sys/${systemId}/account`;
};
const chOf = (v: unknown): SendChannel => (v === "LINE" ? "LINE" : "EMAIL");
const puOf = (v: unknown): SendPurpose => (v === "REMINDER" ? "REMINDER" : "DOCUMENT");

// ═══════════════ T6.1 ส่งเอกสารถึงลูกค้า ═══════════════

/** ข้อความที่จะส่ง (แม่แบบ + ตัวแปร) — ช่องในกล่องส่งเติมให้ แก้ได้ก่อนส่ง */
export async function previewDocSendAction(input: { systemId: string; docId: string; purpose: string; language: string; channel: string }): Promise<{ ok: true; preview: SendPreview } | { ok: false; reason: string }> {
  const systemId = String(input.systemId).slice(0, 40);
  const { auth, tenantId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.view", { tenantId, systemId }, String(input.docId).slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const p = await previewDocSend({ tenantId, systemId }, String(input.docId).slice(0, 40), { purpose: puOf(input.purpose), language: input.language === "EN" ? "EN" : "TH", channel: chOf(input.channel) }, await publicOrigin());
  return p ? { ok: true, preview: p } : { ok: false, reason: "ไม่พบเอกสาร" };
}

export async function sendDocAction(input: { systemId: string; docId: string; purpose: string; language: string; channel: string; to?: string; subject?: string; body?: string; confirmNewRecipient?: boolean }): Promise<{ ok: true; message: string } | { ok: false; reason: string; needsRecipientConfirm?: boolean }> {
  const systemId = String(input.systemId).slice(0, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  await assertAccountCanDocId(auth, "account.doc.create", { tenantId, systemId }, String(input.docId).slice(0, 40)); // audit 1214 รอบ 2 (A) ▸ ตามฝั่งของเอกสาร ◂
  const channel = chOf(input.channel);
  const r = await sendDocToCustomer(
    { tenantId, systemId },
    String(input.docId).slice(0, 40),
    { channel, purpose: puOf(input.purpose), language: input.language === "EN" ? "EN" : "TH", to: input.to?.slice(0, 200) ?? null, subject: input.subject?.slice(0, 300) ?? null, body: input.body?.slice(0, 4000) ?? null, actorId: userId, confirmNewRecipient: input.confirmNewRecipient === true },
    await publicOrigin(),
  );
  revalidatePath(`/app/sys/${systemId}/account`, "layout");
  if (!r.ok) return { ok: false, reason: r.reason, ...(r.needsRecipientConfirm ? { needsRecipientConfirm: true } : {}) };
  const capture = r.send.transport === "CAPTURE" ? " (โหมดทดสอบ: ระบบเก็บข้อความไว้ ไม่ได้ส่งออกจริง)" : "";
  return { ok: true, message: `${channel === "EMAIL" ? `ส่งอีเมลถึง ${r.send.recipient}` : `ส่ง LINE ถึง ${r.send.recipient}`} แล้ว${capture}` };
}

export async function setContactOptOutAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.contact.manage");
  const optOut = str(f, "optOut") === "1";
  const r = await setContactReminderOptOut({ tenantId, systemId }, str(f, "contactId").slice(0, 40), optOut, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? (optOut ? "ผู้ติดต่อนี้จะไม่ได้รับเตือนชำระอัตโนมัติ" : "เปิดเตือนชำระอัตโนมัติให้ผู้ติดต่อนี้แล้ว") : r.reason);
}

/** ตั้งค่า › ส่งเอกสาร · เตือนชำระ — เตือนอัตโนมัติ (ค่าเริ่มปิด) + แม่แบบข้อความ 4 ชุด (เท่าของระบบ = ไม่เก็บ) */
export async function saveSendSettingsAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const K = ACCOUNT_SETTING_KEYS;
  const offsets = str(f, "offsets").split(/[\s,]+/).filter(Boolean).map(Number);
  if (!offsets.length || offsets.some((n) => !Number.isInteger(n) || n < -60 || n > 180)) go(back, false, "วันที่เตือนต้องเป็นจำนวนเต็มระหว่าง -60 ถึง 180 คั่นด้วยจุลภาค เช่น -3, 1, 7");
  const max = Number(str(f, "maxCount"));
  if (!Number.isInteger(max) || max < 1 || max > 10) go(back, false, "จำนวนครั้งต้องอยู่ระหว่าง 1–10");
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  const qs = str(f, "quietStart");
  const qe = str(f, "quietEnd");
  if (!hhmm.test(qs) || !hhmm.test(qe)) go(back, false, "เวลาห้ามส่งต้องเป็นรูป ชช:นน");
  const ch = str(f, "channel");
  const templates = BUILTIN_TEMPLATES.flatMap((b) => {
    const subject = str(f, `tpl_${b.purpose}_${b.language}_subject`).slice(0, 200);
    const body = String(f.get(`tpl_${b.purpose}_${b.language}_body`) ?? "").replace(/\r\n/g, "\n").trim().slice(0, 2000);
    return (subject && subject !== b.subject) || (body && body !== b.body) ? [{ purpose: b.purpose, language: b.language, subject: subject || b.subject, body: body || b.body }] : [];
  });
  const at = (key: string, value: unknown) => ({ key, scope: "ACCOUNT_BOOK", scopeId: systemId, value });
  const r = await setSettings({ ...mc(auth), userId }, { tenantId }, [
    at(K.remindersEnabled, str(f, "enabled") === "1"),
    at(K.remindersOffsets, [...new Set(offsets)].sort((a, b) => a - b)),
    at(K.remindersMaxCount, max),
    at(K.remindersQuietStart, qs),
    at(K.remindersQuietEnd, qe),
    at(K.remindersChannel, ch === "LINE" || ch === "EMAIL_LINE" ? ch : "EMAIL"),
    at(K.sendTemplates, templates),
  ]);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกการส่งเอกสาร/เตือนชำระแล้ว" : "บันทึกไม่สำเร็จ");
}

// ═══════════════ T6.4 พื้นที่นักบัญชี ═══════════════

export async function inviteAccountantAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const r = await inviteAccountant({ tenantId, systemId }, { userId, membership: mc(auth) }, { name: str(f, "name"), phone: str(f, "phone"), firmName: str(f, "firmName") || null, roleKey: str(f, "roleKey") || null });
  revalidatePath(back);
  go(back, r.ok, r.ok ? `สร้างคำเชิญแล้ว — ส่งลิงก์นี้ให้นักบัญชีเอง (ระบบไม่ได้ส่ง SMS/อีเมล): ${r.link}` : r.reason);
}

export async function revokeAccountantAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.settings.manage");
  const r = await revokeAccountant({ tenantId, systemId }, { userId, membership: mc(auth) }, str(f, "id").slice(0, 40));
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ถอนสิทธิ์นักบัญชีแล้ว" : r.reason);
}

export async function addReviewNoteAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.journal.view");
  const t = str(f, "targetType");
  const r = await addReviewItem({ tenantId, systemId }, { targetType: (["DOCUMENT", "JOURNAL", "PERIOD"].includes(t) ? t : "DOCUMENT") as ReviewTarget, targetId: str(f, "targetId").slice(0, 40), body: str(f, "body") }, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ทำเครื่องหมายรอตรวจแล้ว" : r.reason);
}

export async function resolveReviewNoteAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.journal.view");
  const r = await resolveReviewItem({ tenantId, systemId }, str(f, "id").slice(0, 40), str(f, "note") || null, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ปิดรายการรอตรวจแล้ว" : r.reason);
}

export async function signoffPeriodAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.period.close");
  const role = str(f, "role") === "OWNER" ? "OWNER" : "ACCOUNTANT";
  const r = await signoffPeriod({ tenantId, systemId }, str(f, "periodKey"), role, { userId, isOwner: auth.active.role === "OWNER" }, str(f, "note") || null);
  revalidatePath(back);
  go(back, r.ok, r.ok ? (role === "OWNER" ? "เจ้าของรับทราบการปิดงวดแล้ว" : "นักบัญชีอนุมัติงวดนี้แล้ว") : r.reason);
}

export async function revokeSignoffAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.period.close");
  const r = await revokeSignoff({ tenantId, systemId }, str(f, "periodKey"), str(f, "role") === "OWNER" ? "OWNER" : "ACCOUNTANT", userId, str(f, "reason"));
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ถอนการลงนามแล้ว" : r.reason);
}

// ═══════════════ T6.9 ตลาดออนไลน์ ═══════════════

const platOf = (v: unknown): Platform => ((PLATFORMS as readonly string[]).includes(String(v)) ? (v as Platform) : "OTHER");

export async function previewMarketplaceAction(input: { systemId: string; platform: string; text: string; mapping?: MktMapping | null }): Promise<{ ok: true; preview: MktPreview } | { ok: false; reason: string }> {
  const systemId = String(input.systemId).slice(0, 40);
  const { auth, tenantId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.import");
  if (input.text.length > 4 * 1024 * 1024) return { ok: false, reason: "ไฟล์ใหญ่เกิน 4 MB" };
  const r = await previewSettlement({ tenantId, systemId }, platOf(input.platform), input.text, input.mapping ?? null);
  return "ok" in r ? r : { ok: true, preview: r };
}

export async function saveMarketplaceMappingAction(input: { systemId: string; platform: string; columns: MktMapping; bankFinanceId: string | null; feeTaxInvoice: string }): Promise<{ ok: true } | { ok: false; reason: string }> {
  const systemId = String(input.systemId).slice(0, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.import");
  const fee = input.feeTaxInvoice === "RECEIVED" || input.feeTaxInvoice === "NONE" ? input.feeTaxInvoice : "PENDING";
  const r = await saveMktMapping({ tenantId, systemId }, platOf(input.platform), { columns: input.columns, bankFinanceId: input.bankFinanceId || null, feeTaxInvoice: fee }, userId);
  revalidatePath(`/app/sys/${systemId}/account/finance/marketplace`);
  return r;
}

export async function importMarketplaceAction(input: { systemId: string; platform: string; fileName: string; text: string }): Promise<{ ok: true; message: string } | { ok: false; reason: string }> {
  const systemId = String(input.systemId).slice(0, 40);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.import");
  const r = await importSettlement({ tenantId, systemId }, platOf(input.platform), { fileName: input.fileName, text: input.text }, userId);
  revalidatePath(`/app/sys/${systemId}/account/finance/marketplace`);
  return r.ok ? { ok: true, message: `นำเข้าเป็นร่าง ${r.rows} คำสั่งซื้อ · ซ้ำที่ข้าม ${r.duplicates} — ตรวจยอดแล้วกด "ลงบัญชี"` } : r;
}

export async function setMarketplaceFeeInvoiceAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.import");
  const st = str(f, "status");
  const r = await setImportFeeInvoice({ tenantId, systemId }, str(f, "id").slice(0, 40), st === "RECEIVED" || st === "NONE" ? st : "PENDING", userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "บันทึกสถานะใบกำกับค่าธรรมเนียมแล้ว" : r.reason);
}

export async function postMarketplaceAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.import");
  // audit 1214 รอบ 2 (C9 · S-L7) ▸ ลง/กลับบัญชีจากไฟล์ตลาดออนไลน์ = เขียนสมุดรายวัน (ขาย · ค่าธรรมเนียม · เงินเข้าธนาคาร) ⇒ ต้องมีสิทธิ์เดียวกับ
  //   "สร้างรายการจากแถว statement" (account.reconcile — ได้ตาม account.finance.manage) นอกเหนือจาก account.import ◂
  assertAccountCan(auth, "account.reconcile");
  const d = str(f, "date");
  const r = await postImport({ tenantId, systemId }, str(f, "id").slice(0, 40), { date: /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(`${d}T12:00:00+07:00`) : null, acknowledge: f.getAll("ack").map(String) }, userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ลงบัญชีแล้ว" : `${r.reason}${(r as { warnings?: LegalWarning[] }).warnings?.length ? ` — ${(r as { warnings: LegalWarning[] }).warnings.map((w) => w.messageTh.slice(0, 80)).join(" · ")} (ติ๊กยืนยันแล้วกดใหม่)` : ""}`);
}

export async function voidMarketplaceAction(f: FormData): Promise<void> {
  const systemId = str(f, "systemId").slice(0, 40);
  const back = backOf(f, systemId);
  const { auth, tenantId, userId } = await loadAccountSystem(systemId);
  assertAccountCan(auth, "account.import");
  assertAccountCan(auth, "account.reconcile"); // audit 1214 รอบ 2 (S-L7) ▸ กลับรายการสมุด = สิทธิ์เดียวกับตอนลง ◂
  const r = await voidImport({ tenantId, systemId }, str(f, "id").slice(0, 40), str(f, "reason"), userId);
  revalidatePath(back);
  go(back, r.ok, r.ok ? "ยกเลิกการนำเข้าแล้ว" : r.reason);
}
