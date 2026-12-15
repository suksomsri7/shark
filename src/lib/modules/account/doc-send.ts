// doc-send.ts — ACC T6.1 (เลน 2 · T6b) ▸ ส่งเอกสารถึงลูกค้า (อีเมล · LINE) + แม่แบบข้อความ + บันทึกการส่ง + เตือนชำระอัตโนมัติ
// design note: ledger/wo-notes/T6.1.md
//
// - ทุกการส่ง = แถว AccountDocSend (QUEUED → SENT/FAILED) · ช่องทางจริงอยู่หลังอินเทอร์เฟซ `doc-send-transport.ts`
// - "เปิดอ่าน" = ลูกค้าเปิดลิงก์สาธารณะของเอกสาร (/r/<token> · /doc/<token>) หลังเวลาส่ง — วัดได้จริง · ไม่มีพิกเซลติดตามในอีเมล
// - เตือนอัตโนมัติ: ค่าตั้งของร้าน (ค่าเริ่มปิด) · หยุดเมื่อชำระครบ/ตัดหนี้สูญ/พักการตามหนี้ (collection-hold.ts)/ลูกค้าขอไม่รับ · ช่วงห้ามส่ง · ไม่เกิน N ครั้ง
// - ไม่ใช่ด่านกฎหมาย: การเตือนชำระเป็นงานบริการของร้าน (skill ไม่กำหนดรูปแบบ) — ข้อความแม่แบบไม่อ้างกฎหมาย
import type { AccountDocType, Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit";
import { resolveBookSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS } from "@/lib/core/settings/defs/account";
import { DOC_TITLE_EN } from "./print-i18n";
import { docLineTransport, docMailTransport, NO_MAIL_CHANNEL_TH } from "./doc-send-transport";
import { isCollectionHeld } from "./collection-hold"; // ACC merge T6×T7.9 ◂

const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂
type Ctx = { tenantId: string; systemId: string };

export type SendChannel = "EMAIL" | "LINE";
export type SendPurpose = "DOCUMENT" | "REMINDER";
export type SendLang = "TH" | "EN";

/** ชนิดเอกสารขาออกที่ส่งถึงลูกค้าได้ (ออกแล้วเท่านั้น) */
export const SEND_DOC_TYPES: readonly AccountDocType[] = ["QUOTATION", "INVOICE", "BILLING_NOTE", "RECEIPT", "TAX_INVOICE", "DEPOSIT_RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE"];
/** ชนิดที่เตือนชำระได้ (มีกำหนดชำระ + ยอดค้าง) — ชุดเดียวกับปุ่มเตือนชำระเดิม */
export const REMIND_TYPES: readonly AccountDocType[] = ["INVOICE", "BILLING_NOTE", "DEBIT_NOTE"];
const OPEN = ["AWAITING_PAYMENT", "PARTIAL"] as const;
const DEAD = new Set(["DRAFT", "VOIDED", "CANCELLED", "REJECTED"]);
/** ชนิดที่มีลิงก์สาธารณะ: /r/<token> (ใบแจ้งหนี้ ใบเสร็จ ใบรับมัดจำ) · /doc/<token> (ใบเสนอราคา) */
const LINK_R = new Set(["INVOICE", "RECEIPT", "DEPOSIT_RECEIPT"]);
const LINK_DOC = new Set(["QUOTATION"]);

const LABEL_TH: Record<string, string> = { QUOTATION: "ใบเสนอราคา", INVOICE: "ใบแจ้งหนี้", BILLING_NOTE: "ใบวางบิล", RECEIPT: "ใบเสร็จรับเงิน", TAX_INVOICE: "ใบกำกับภาษี", DEPOSIT_RECEIPT: "ใบรับเงินมัดจำ", CREDIT_NOTE: "ใบลดหนี้", DEBIT_NOTE: "ใบเพิ่มหนี้" };

// ─────────────────────────────── แม่แบบ ───────────────────────────────

export type SendTemplate = { purpose: SendPurpose; language: SendLang; subject: string; body: string };
export const TEMPLATE_VARS = ["customer", "docType", "docNo", "amount", "remain", "dueDate", "link", "shop"] as const;

export const BUILTIN_TEMPLATES: readonly SendTemplate[] = [
  { purpose: "DOCUMENT", language: "TH", subject: "{docType} {docNo} จาก {shop}", body: "เรียน {customer}\n\n{shop} ส่ง{docType}เลขที่ {docNo} ยอด {amount} บาท\n{link}\n\nขอบคุณที่ใช้บริการ\n{shop}" },
  { purpose: "DOCUMENT", language: "EN", subject: "{docType} {docNo} from {shop}", body: "Dear {customer},\n\nPlease find {docType} no. {docNo}, amount THB {amount}.\n{link}\n\nThank you,\n{shop}" },
  { purpose: "REMINDER", language: "TH", subject: "แจ้งเตือนการชำระเงิน {docType} {docNo}", body: "เรียน {customer}\n\n{docType}เลขที่ {docNo} มียอดค้างชำระ {remain} บาท กำหนดชำระ {dueDate}\n{link}\n\nหากชำระเรียบร้อยแล้ว ขออภัยในความไม่สะดวก\n{shop}" },
  { purpose: "REMINDER", language: "EN", subject: "Payment reminder: {docType} {docNo}", body: "Dear {customer},\n\n{docType} no. {docNo} has an outstanding balance of THB {remain}, due {dueDate}.\n{link}\n\nIf you have already paid, please ignore this message.\n{shop}" },
];

export function renderTemplate(text: string, vars: Partial<Record<(typeof TEMPLATE_VARS)[number], string>>): string {
  return text
    .replace(/\{(\w+)\}/g, (m, k: string) => ((TEMPLATE_VARS as readonly string[]).includes(k) ? (vars[k as (typeof TEMPLATE_VARS)[number]] ?? "") : m))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export async function loadTemplates(ctx: Ctx): Promise<SendTemplate[]> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.sendTemplates], ctx.systemId);
  const shop = Array.isArray(r[ACCOUNT_SETTING_KEYS.sendTemplates]?.value) ? (r[ACCOUNT_SETTING_KEYS.sendTemplates]!.value as SendTemplate[]) : [];
  return BUILTIN_TEMPLATES.map((b) => shop.find((t) => t.purpose === b.purpose && t.language === b.language && (t.subject.trim() || t.body.trim())) ?? b);
}

// ─────────────────────────────── ค่าตั้งเตือนอัตโนมัติ ───────────────────────────────

export type ReminderSettings = { enabled: boolean; offsets: number[]; maxCount: number; quietStart: string; quietEnd: string; channel: "EMAIL" | "LINE" | "EMAIL_LINE" };

export async function loadReminderSettings(ctx: Ctx): Promise<ReminderSettings> {
  const K = ACCOUNT_SETTING_KEYS;
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [K.remindersEnabled, K.remindersOffsets, K.remindersMaxCount, K.remindersQuietStart, K.remindersQuietEnd, K.remindersChannel], ctx.systemId);
  const offsets = Array.isArray(r[K.remindersOffsets]?.value) ? (r[K.remindersOffsets]!.value as number[]).filter((n) => Number.isInteger(n)) : [-3, 1, 7];
  const ch = String(r[K.remindersChannel]?.value ?? "EMAIL");
  return {
    enabled: r[K.remindersEnabled]?.value === true,
    offsets: [...new Set(offsets)].sort((a, b) => a - b),
    maxCount: Number(r[K.remindersMaxCount]?.value ?? 3),
    quietStart: String(r[K.remindersQuietStart]?.value ?? "20:00"),
    quietEnd: String(r[K.remindersQuietEnd]?.value ?? "08:00"),
    channel: ch === "LINE" || ch === "EMAIL_LINE" ? ch : "EMAIL",
  };
}

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
/** pure — เวลาไทยของ now อยู่ในช่วงห้ามส่งไหม (ช่วงข้ามเที่ยงคืนได้ เช่น 20:00–08:00) */
export function inQuietHours(now: Date, quietStart: string, quietEnd: string): boolean {
  const bkk = new Date(now.getTime() + 7 * 3600_000);
  const t = bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
  const a = minutesOf(quietStart);
  const b = minutesOf(quietEnd);
  if (a === b) return false;
  return a < b ? t >= a && t < b : t >= a || t < b;
}

const DAY = 86_400_000;
const bkkDay = (d: Date) => Math.floor((d.getTime() + 7 * 3600_000) / DAY);
/** กฎที่ตกถึงวันนี้ (ตามหลังได้ไม่เกิน 2 วัน — รอบที่พลาดเพราะช่วงห้ามส่ง/เซิร์ฟเวอร์ล่ม) · รหัสกฎ "D-3" "D+1" */
export const CATCH_UP_DAYS = 2;
export function dueRuleKey(dueDate: Date, now: Date, offsets: readonly number[], sentKeys: ReadonlySet<string>): string | null {
  const diff = bkkDay(now) - bkkDay(dueDate);
  let pick: string | null = null;
  for (const o of offsets) {
    const key = `D${o >= 0 ? "+" : ""}${o}`;
    if (diff >= o && diff - o <= CATCH_UP_DAYS && !sentKeys.has(key)) pick = key;
  }
  return pick;
}

// ─────────────────────────────── บริบทการส่งของเอกสาร ───────────────────────────────

type DocRow = {
  id: string;
  docType: AccountDocType;
  docNo: string | null;
  status: string;
  direction: string;
  grandTotal: number;
  paidTotal: number;
  dueDate: Date | null;
  publicToken: string | null;
  collectionHoldAt: Date | null;
  collectionHoldReason: string | null;
  contactId: string | null;
  contactSnapshot: Prisma.JsonValue;
  contact: { name: string; email: string | null; partyId: string | null; reminderOptOut: boolean } | null;
  payments: { channel: string }[];
};
const DOC_SELECT = {
  id: true, docType: true, docNo: true, status: true, direction: true, grandTotal: true, paidTotal: true, dueDate: true, publicToken: true, collectionHoldAt: true, collectionHoldReason: true, contactId: true, contactSnapshot: true,
  contact: { select: { name: true, email: true, partyId: true, reminderOptOut: true } },
  payments: { where: { voidedAt: null, channel: "BAD_DEBT" }, select: { channel: true } },
} as const;

const baht = (s: number) => (s / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ymdTh = (d: Date | null) => (d ? new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10) : "-");

async function docOf(ctx: Ctx, docId: string): Promise<DocRow | null> {
  return (await dbOf(ctx).accountDocument.findFirst({ where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: DOC_SELECT })) as DocRow | null;
}

function emailOf(d: DocRow): string | null {
  const snap = (d.contactSnapshot ?? null) as Record<string, unknown> | null;
  const e = (d.contact?.email ?? (typeof snap?.email === "string" ? snap.email : null) ?? "").trim();
  return e || null;
}
/** อีเมลนี้เป็นของผู้ติดต่อที่บันทึกไว้ไหม (ข้อมูลผู้ติดต่อปัจจุบัน หรือที่ประทับบนเอกสาร) — ไม่สนตัวพิมพ์ */
function isStoredRecipient(d: DocRow, email: string): boolean {
  const snap = (d.contactSnapshot ?? null) as Record<string, unknown> | null;
  const stored = [d.contact?.email, typeof snap?.email === "string" ? snap.email : null].filter((x): x is string => !!x && !!x.trim()).map((x) => x.trim().toLowerCase());
  return stored.includes(email.trim().toLowerCase());
}
function nameOf(d: DocRow): string {
  const snap = (d.contactSnapshot ?? null) as Record<string, unknown> | null;
  return d.contact?.name ?? (typeof snap?.name === "string" ? snap.name : "") ?? "";
}

/** เหตุผลที่ส่งไม่ได้ (null = ส่งได้) */
export function sendBlockReason(d: Pick<DocRow, "docType" | "status" | "direction">, purpose: SendPurpose): string | null {
  if (d.direction !== "OUT" || !SEND_DOC_TYPES.includes(d.docType)) return "เอกสารชนิดนี้ส่งถึงลูกค้าไม่ได้";
  if (DEAD.has(d.status)) return d.status === "DRAFT" ? "ต้องออกเอกสารก่อนจึงส่งถึงลูกค้าได้" : "เอกสารนี้ถูกยกเลิกแล้ว";
  if (purpose === "REMINDER") {
    if (!REMIND_TYPES.includes(d.docType)) return "เอกสารชนิดนี้ไม่มีการเตือนชำระ";
    if (!(OPEN as readonly string[]).includes(d.status)) return "เอกสารนี้ไม่มียอดค้างชำระ";
  }
  return null;
}

/** เหตุผลที่หยุดเตือนอัตโนมัติ (null = เตือนได้) */
export function reminderStopReason(d: DocRow): string | null {
  if (!(OPEN as readonly string[]).includes(d.status)) return "ชำระครบแล้ว/ไม่มียอดค้าง";
  if (d.payments.some((p) => p.channel === "BAD_DEBT")) return "ตัดหนี้สูญแล้ว";
  if (isCollectionHeld(d)) return `พักการตามหนี้${d.collectionHoldReason ? `: ${d.collectionHoldReason}` : ""}`; // ACC merge T6×T7.9 ▸ ธงเดียว (collection-hold.ts) ◂
  if (d.contact?.reminderOptOut) return "ลูกค้าขอไม่รับเตือนชำระ";
  if (!d.dueDate) return "เอกสารไม่มีวันครบกำหนด";
  return null;
}

/** ลิงก์สาธารณะของเอกสาร (สร้าง token ครั้งแรกผ่านตัวเดิมของระบบ) · ชนิดที่ไม่มีลิงก์ = null */
async function linkOf(ctx: Ctx, d: DocRow, origin: string, create: boolean): Promise<string | null> {
  const o = origin.replace(/\/$/, "");
  if (LINK_R.has(d.docType)) {
    if (d.publicToken) return `${o}/r/${d.publicToken}`;
    if (!create) return null;
    const { ensurePublicTaxInvoiceLink } = await import("./service");
    const r = await ensurePublicTaxInvoiceLink(ctx.tenantId, ctx.systemId, d.id);
    return r.ok ? `${o}/r/${r.token}` : null;
  }
  if (LINK_DOC.has(d.docType)) {
    if (d.publicToken) return `${o}/doc/${d.publicToken}`;
    if (!create) return null;
    const { ensurePublicDocumentLink } = await import("./service");
    const r = await ensurePublicDocumentLink(ctx.tenantId, ctx.systemId, d.id);
    return r.ok ? `${o}/doc/${r.token}` : null;
  }
  return null;
}

/** ร้านมีระบบแชท (ทางเดียวที่ร้านเชื่อม LINE OA) ไหม — อ่านทะเบียนระบบของแกนกลาง ไม่แตะตารางของโมดูลแชท */
async function shopHasChat(tenantId: string): Promise<boolean> {
  const s = await tenantDb({ tenantId }).appSystem.findFirst({ where: { tenantId, type: "CHAT", active: true }, select: { id: true } });
  return !!s;
}

export type SendChannelState = { available: boolean; reason: string | null; to: string | null; transport: string };
export type SendContext = {
  blockReason: string | null;
  remindBlockReason: string | null;
  email: SendChannelState;
  line: SendChannelState;
  link: string | null;
  linkNote: string | null;
  customer: string;
  /** ACC merge T6×T7.9 — พักการตามหนี้ (collection-hold.ts · แทน disputed/disputeNote เดิมของเลน 2) */
  held: boolean;
  holdReason: string | null;
  optOut: boolean;
  stopReason: string | null;
};

export async function sendContext(ctx: Ctx, docId: string, origin: string): Promise<SendContext | null> {
  const d = await docOf(ctx, docId);
  if (!d) return null;
  const mail = docMailTransport();
  const line = docLineTransport();
  const em = emailOf(d);
  const chat = await shopHasChat(ctx.tenantId);
  return {
    blockReason: sendBlockReason(d, "DOCUMENT"),
    remindBlockReason: sendBlockReason(d, "REMINDER"),
    email: { available: mail.available && !!em, reason: !mail.available ? NO_MAIL_CHANNEL_TH : !em ? "ผู้ติดต่อยังไม่มีอีเมล — เพิ่มอีเมลในข้อมูลผู้ติดต่อก่อน" : null, to: em, transport: mail.name },
    line: {
      available: chat && !!d.contact?.partyId,
      reason: !chat ? "ร้านยังไม่ได้เชื่อม LINE OA (ระบบแชท) — ส่งได้ทางอีเมลและคัดลอกลิงก์" : !d.contact?.partyId ? "ผู้ติดต่อนี้ยังไม่ได้เชื่อมกับลูกค้าในระบบสมาชิก/แชท จึงไม่รู้บัญชีไลน์" : null,
      to: d.contact?.partyId ? nameOf(d) : null,
      transport: line.name,
    },
    link: await linkOf(ctx, d, origin, false),
    linkNote: LINK_R.has(d.docType) || LINK_DOC.has(d.docType) ? null : "เอกสารชนิดนี้ยังไม่มีลิงก์ให้ลูกค้าเปิดดู — ข้อความจะไม่มีลิงก์",
    customer: nameOf(d),
    held: isCollectionHeld(d),
    holdReason: d.collectionHoldReason,
    optOut: !!d.contact?.reminderOptOut,
    stopReason: REMIND_TYPES.includes(d.docType) ? reminderStopReason(d) : null,
  };
}

async function shopName(ctx: Ctx): Promise<string> {
  const { getSettings } = await import("./service");
  const s = await getSettings(ctx.tenantId, ctx.systemId);
  return (s.orgName || "").trim();
}

export type SendPreview = { subject: string; body: string; to: string | null; link: string | null };

export async function previewDocSend(ctx: Ctx, docId: string, input: { purpose: SendPurpose; language?: SendLang; channel: SendChannel }, origin: string, opts: { createLink?: boolean } = {}): Promise<SendPreview | null> {
  const d = await docOf(ctx, docId);
  if (!d) return null;
  const lang: SendLang = input.language === "EN" ? "EN" : "TH";
  // ดูตัวอย่าง = ไม่สร้างลิงก์ใหม่ (อ่านอย่างเดียว) · ส่งจริงสร้างลิงก์ครั้งแรกผ่านตัวเดิมของระบบ
  const link = sendBlockReason(d, input.purpose) ? null : await linkOf(ctx, d, origin, opts.createLink === true);
  const linkText = link ?? (!opts.createLink && (LINK_R.has(d.docType) || LINK_DOC.has(d.docType)) && !sendBlockReason(d, input.purpose) ? (lang === "EN" ? "(document link is created when sent)" : "(ระบบสร้างลิงก์เอกสารให้ตอนส่ง)") : "");
  const tpl = (await loadTemplates(ctx)).find((t) => t.purpose === input.purpose && t.language === lang)!;
  const vars = {
    customer: nameOf(d) || (lang === "EN" ? "Customer" : "ลูกค้า"),
    docType: lang === "EN" ? (DOC_TITLE_EN[d.docType] ?? d.docType) : (LABEL_TH[d.docType] ?? d.docType),
    docNo: d.docNo ?? "-",
    amount: baht(d.grandTotal),
    remain: baht(Math.max(0, d.grandTotal - d.paidTotal)),
    dueDate: ymdTh(d.dueDate),
    link: linkText,
    shop: await shopName(ctx),
  };
  return { subject: renderTemplate(tpl.subject, vars), body: renderTemplate(tpl.body, vars), to: input.channel === "EMAIL" ? emailOf(d) : nameOf(d) || null, link };
}

export type SendInput = {
  channel: SendChannel;
  purpose: SendPurpose;
  language?: SendLang;
  /** อีเมลปลายทางอื่น (ไม่ระบุ = อีเมลของผู้ติดต่อ) */
  to?: string | null;
  subject?: string | null;
  body?: string | null;
  actorId: string | null;
  actorType?: "USER" | "API_KEY" | "SYSTEM";
  ruleKey?: string | null;
  /** audit 1214 รอบ 2 (C9 · S-L3) ▸ ผู้ส่งยืนยันแล้วว่าจะส่งไปอีเมลที่ "ไม่ใช่" อีเมลของผู้ติดต่อ (ช่องยืนยันบนจอ / REST confirmNewRecipient) ◂ */
  confirmNewRecipient?: boolean;
};

/**
 * audit 1214 รอบ 2 (C9 · S-L3) — เพดานการส่งเอกสาร (ก่อนเปิดช่องทางส่งอีเมลจริง): ต่อผู้ส่ง 30 ครั้ง/ชม. · ต่อร้าน 200 ครั้ง/ชม.
 *   (ระบบส่งเตือนอัตโนมัติ = นับเฉพาะของร้าน) · เกิน = ปฏิเสธพร้อมบอกให้รอ (ไม่มีอะไรถูกบันทึก)
 */
export const DOC_SEND_LIMITS = { perUser: { limit: 30, windowMs: 60 * 60_000 }, perTenant: { limit: 200, windowMs: 60 * 60_000 } } as const;
export type SendRow = { id: string; channel: string; purpose: string; status: string; recipient: string | null; error: string | null; sentAt: Date | null; openedAt: Date | null; ruleKey: string | null; transport: string | null; createdAt: Date };

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;

/** ส่งเอกสาร/เตือนชำระ 1 ครั้ง — สร้างแถวก่อนส่ง (QUEUED) แล้วอัปเดตผล · ไม่ throw (คืนเหตุผลไทย) */
export async function sendDocToCustomer(ctx: Ctx, docId: string, input: SendInput, origin: string): Promise<{ ok: true; send: SendRow } | { ok: false; reason: string; send?: SendRow; needsRecipientConfirm?: boolean }> {
  const d = await docOf(ctx, docId);
  if (!d) return { ok: false, reason: "ไม่พบเอกสาร" };
  const block = sendBlockReason(d, input.purpose);
  if (block) return { ok: false, reason: block };
  const pv = (await previewDocSend(ctx, docId, input, origin, { createLink: true }))!;
  const subject = (input.subject ?? "").trim() || pv.subject;
  const body = (input.body ?? "").trim() || pv.body;
  let recipient: string | null;
  if (input.channel === "EMAIL") {
    recipient = (input.to ?? "").trim() || emailOf(d);
    if (!recipient) return { ok: false, reason: "ผู้ติดต่อยังไม่มีอีเมล — เพิ่มอีเมลในข้อมูลผู้ติดต่อก่อน" };
    if (!EMAIL_RE.test(recipient) || recipient.length > 200) return { ok: false, reason: "อีเมลปลายทางไม่ถูกต้อง" };
    // audit 1214 รอบ 2 (C9 · S-L3) ▸ ผู้รับ = อีเมลที่เก็บไว้ของผู้ติดต่อ · อีเมลอื่นต้องยืนยันชัดเจน (กันส่งเอกสารการเงินไปที่อยู่ที่พิมพ์ผิด/ไม่รู้จัก) ◂
    if (!isStoredRecipient(d, recipient) && !input.confirmNewRecipient) {
      return { ok: false, reason: `${recipient} ไม่ใช่อีเมลที่บันทึกไว้ของผู้ติดต่อนี้ — ติ๊กยืนยันว่าจะส่งไปที่อยู่นี้ก่อน (หรือเพิ่มอีเมลในข้อมูลผู้ติดต่อ)`, needsRecipientConfirm: true };
    }
  } else {
    if (!d.contact?.partyId) return { ok: false, reason: "ผู้ติดต่อนี้ยังไม่ได้เชื่อมกับลูกค้าในระบบสมาชิก/แชท จึงไม่รู้บัญชีไลน์" };
    if (!(await shopHasChat(ctx.tenantId))) return { ok: false, reason: "ร้านยังไม่ได้เชื่อม LINE OA (ระบบแชท)" };
    recipient = nameOf(d) || "LINE";
  }
  // audit 1214 รอบ 2 (C9 · S-L3) ▸ เพดานต่อผู้ส่ง/ต่อร้าน — ตรวจก่อนสร้างแถว/ส่ง (ไม่ผ่าน = ไม่มีอะไรถูกบันทึก) ◂
  const { checkRateLimitDb } = await import("@/lib/core/rate-limit-db");
  const tenantRl = await checkRateLimitDb(`docsend:t:${ctx.tenantId}`, DOC_SEND_LIMITS.perTenant);
  if (!tenantRl.ok) return { ok: false, reason: `ร้านนี้ส่งเอกสารครบเพดาน ${DOC_SEND_LIMITS.perTenant.limit} ครั้งต่อชั่วโมงแล้ว — ลองใหม่ในอีก ${Math.ceil((tenantRl.retryAfterSec ?? 60) / 60)} นาที` };
  if (input.actorId) {
    const userRl = await checkRateLimitDb(`docsend:u:${ctx.tenantId}:${input.actorId}`, DOC_SEND_LIMITS.perUser);
    if (!userRl.ok) return { ok: false, reason: `คุณส่งเอกสารครบเพดาน ${DOC_SEND_LIMITS.perUser.limit} ครั้งต่อชั่วโมงแล้ว — ลองใหม่ในอีก ${Math.ceil((userRl.retryAfterSec ?? 60) / 60)} นาที` };
  }
  const mail = docMailTransport();
  const line = docLineTransport();
  const transport = input.channel === "EMAIL" ? mail.name : line.name;
  const db = dbOf(ctx);
  const row = await db.accountDocSend.create({
    data: { tenantId: ctx.tenantId, systemId: ctx.systemId, documentId: d.id, contactId: d.contactId, channel: input.channel, purpose: input.purpose, ruleKey: input.ruleKey ?? null, language: input.language === "EN" ? "EN" : "TH", recipient, subject: input.channel === "EMAIL" ? subject.slice(0, 300) : null, body: body.slice(0, 4000), link: pv.link, status: "QUEUED", transport, createdById: input.actorId },
  });
  const res = input.channel === "EMAIL" ? await mail.send({ to: recipient, subject, text: body }) : await line.send({ tenantId: ctx.tenantId, partyId: d.contact!.partyId!, text: `${subject}\n\n${body}`.slice(0, 4000) });
  const done = await db.accountDocSend.update({
    where: { id: row.id },
    data: res.ok ? { status: "SENT", providerId: res.providerId, sentAt: new Date() } : { status: "FAILED", error: res.error.slice(0, 500) },
    select: { id: true, channel: true, purpose: true, status: true, recipient: true, error: true, sentAt: true, openedAt: true, ruleKey: true, transport: true, createdAt: true },
  });
  await writeAudit({ tenantId: ctx.tenantId, actorId: input.actorId, actorType: input.actorType ?? (input.actorId ? "USER" : "SYSTEM"), action: `account.doc.send.${input.purpose === "REMINDER" ? "remind" : "document"}`, targetType: "AccountDocument", targetId: d.id, after: { sendId: row.id, channel: input.channel, status: done.status, ruleKey: input.ruleKey ?? null, transport } });
  return res.ok ? { ok: true, send: done } : { ok: false, reason: res.error, send: done };
}

export async function listDocSends(ctx: Ctx, docId: string, take = 50): Promise<SendRow[]> {
  return dbOf(ctx).accountDocSend.findMany({ where: { systemId: ctx.systemId, documentId: docId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: Math.min(Math.max(1, take), 200), select: { id: true, channel: true, purpose: true, status: true, recipient: true, error: true, sentAt: true, openedAt: true, ruleKey: true, transport: true, createdAt: true } });
}

/** ลูกค้าเปิดลิงก์สาธารณะ — แถวที่ส่งสำเร็จก่อนหน้านี้ที่ยังไม่ถูกเปิด = เปิดแล้ว (เรียกจากหน้า /r/<token> และ /doc/<token>) */
export async function noteDocLinkOpened(tenantId: string, systemId: string, docId: string, at: Date = new Date()): Promise<number> {
  const r = await dbOf({ tenantId, systemId }).accountDocSend.updateMany({ where: { tenantId, systemId, documentId: docId, status: "SENT", openedAt: null, link: { not: null }, sentAt: { lte: at } }, data: { openedAt: at } });
  return r.count;
}

export async function setContactReminderOptOut(ctx: Ctx, contactId: string, optOut: boolean, actorId: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const c = await dbOf(ctx).accountContact.findFirst({ where: { id: contactId, systemId: ctx.systemId }, select: { id: true } });
  if (!c) return { ok: false, reason: "ไม่พบผู้ติดต่อ" };
  await dbOf(ctx).accountContact.update({ where: { id: c.id }, data: { reminderOptOut: optOut } });
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: optOut ? "account.contact.reminder.optout" : "account.contact.reminder.optin", targetType: "AccountContact", targetId: c.id });
  return { ok: true };
}

// ─────────────────────────────── เตือนอัตโนมัติ ───────────────────────────────

export type CollectionCandidate = { documentId: string; docNo: string | null; docType: string; customer: string; dueDate: Date; remainSatang: number; ruleKey: string | null; autoSent: number; stopReason: string | null; channels: SendChannel[] };

/**
 * ใบที่ "ถึงรอบเตือน" ของสมุด ณ now — ใช้ทั้งตัวเตือนอัตโนมัติ และ **ให้งานของเลน 1 (ติดตามหนี้ของเลขา) เรียกได้** โดยไม่ส่งอะไร
 *   ruleKey = กฎที่ตกถึงวันนี้และยังไม่ได้ส่ง (null = ไม่มีรอบวันนี้) · stopReason = เหตุที่ไม่เตือน
 *   ไล่ทีละหน้า (cursor id) จนหมด — ไม่มีเพดานเงียบ
 */
export async function collectionCandidates(ctx: Ctx, now: Date = new Date(), opts: { pageSize?: number; settings?: ReminderSettings } = {}): Promise<CollectionCandidate[]> {
  const st = opts.settings ?? (await loadReminderSettings(ctx));
  const db = dbOf(ctx);
  const out: CollectionCandidate[] = [];
  const size = Math.min(Math.max(opts.pageSize ?? 200, 1), 500);
  let cursor: string | null = null;
  for (;;) {
    const page = (await db.accountDocument.findMany({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, direction: "OUT", docType: { in: [...REMIND_TYPES] }, status: { in: [...OPEN] }, dueDate: { not: null } },
      select: DOC_SELECT,
      orderBy: { id: "asc" },
      take: size,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    })) as DocRow[];
    if (page.length === 0) break;
    const ids = page.map((d) => d.id);
    const sent = await db.accountDocSend.findMany({ where: { systemId: ctx.systemId, documentId: { in: ids }, purpose: "REMINDER", status: "SENT", ruleKey: { not: null } }, select: { documentId: true, ruleKey: true } });
    for (const d of page) {
      const keys = new Set(sent.filter((s) => s.documentId === d.id).map((s) => s.ruleKey!));
      const stop = reminderStopReason(d) ?? (keys.size >= st.maxCount ? `เตือนอัตโนมัติครบ ${st.maxCount} ครั้งแล้ว` : null);
      const channels: SendChannel[] = st.channel === "EMAIL" ? ["EMAIL"] : st.channel === "LINE" ? ["LINE"] : ["EMAIL", "LINE"];
      out.push({ documentId: d.id, docNo: d.docNo, docType: d.docType, customer: nameOf(d), dueDate: d.dueDate!, remainSatang: Math.max(0, d.grandTotal - d.paidTotal), ruleKey: stop ? null : dueRuleKey(d.dueDate!, now, st.offsets, keys), autoSent: keys.size, stopReason: stop, channels });
    }
    if (page.length < size) break;
    cursor = page[page.length - 1]!.id;
  }
  return out;
}

export type AutoReminderSummary = { books: number; sent: number; failed: number; skippedQuiet: number; skippedNoChannel: number };
export const EMPTY_AUTO_REMINDER = (): AutoReminderSummary => ({ books: 0, sent: 0, failed: 0, skippedQuiet: 0, skippedNoChannel: 0 });

/** เตือนอัตโนมัติของสมุดหนึ่งเล่ม (เรียกจากรอบ `runAccountReminders` ทุกเล่ม) · ค่าตั้งปิด = ไม่ทำอะไร */
export async function runAutoRemindersForBook(ctx: Ctx, now: Date, origin: string, sum: AutoReminderSummary = EMPTY_AUTO_REMINDER()): Promise<AutoReminderSummary> {
  const st = await loadReminderSettings(ctx);
  if (!st.enabled) return sum;
  sum.books += 1;
  if (inQuietHours(now, st.quietStart, st.quietEnd)) {
    sum.skippedQuiet += 1;
    return sum;
  }
  for (const c of await collectionCandidates(ctx, now, { settings: st })) {
    if (!c.ruleKey) continue;
    let delivered = false;
    let tried = false;
    for (const ch of c.channels) {
      if (delivered) break;
      const sc = await sendContext(ctx, c.documentId, origin);
      const state = ch === "EMAIL" ? sc?.email : sc?.line;
      if (!state?.available) continue;
      tried = true;
      const r = await sendDocToCustomer(ctx, c.documentId, { channel: ch, purpose: "REMINDER", actorId: null, actorType: "SYSTEM", ruleKey: c.ruleKey }, origin);
      if (r.ok) delivered = true;
    }
    if (delivered) sum.sent += 1;
    else if (tried) sum.failed += 1;
    else sum.skippedNoChannel += 1;
  }
  return sum;
}
