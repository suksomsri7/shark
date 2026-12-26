// Account — helper สิทธิ์ (can) + audit สำหรับทุก action ที่แตะเงิน/เอกสารมีผล/ผัง/ตั้งค่า
// ใช้ร่วมทุกไฟล์ในโมดูล account (QC5 Gate A-A5: can() + AuditLog ทุกจุดเงิน)
import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R1 ▸ ข้อความตามสวิตช์ AI ของเราเอง ◂
import { AccountDocType as AccountDocTypeEnum, type AccountDocType, type ActorType, type Membership, type Tenant } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { assertCan, evaluate, ForbiddenError, type MembershipCtx } from "@/lib/core/rbac";
import { ACCOUNT_FORBIDDEN_DIGEST } from "./forbidden-shared";
import { likeStartsWith } from "@/lib/core/ci-equals"; // CRM C5.5-fix8 ▸ คำค้นไม่มี wildcard รั่ว ◂
import { docSideAction, docSideActionOf, EXPENSE_VIEW, isExpenseSideDoc, viewableDocTypes } from "./doc-side";
import { IMPLIES } from "./implies";

type ActiveAuth = { user: { id: string }; active: Membership & { tenant: Tenant } };

/** MembershipCtx จาก requireTenant() auth */
export function mc(auth: ActiveAuth): MembershipCtx {
  return {
    role: auth.active.role,
    unitAccess: auth.active.unitAccess as string[],
    permissions: auth.active.permissions as Record<string, unknown>,
  };
}

/**
 * ตาราง "สิทธิ์ที่กว้างกว่า → สิทธิ์ที่แคบกว่าที่ได้ตามมาเอง" (WO 0.3)
 *
 * 🔴 ทำไมต้องมี: WO 0.3 แยก `account.doc.view` (หน้าอ่านอย่างเดียว) ออกจาก `account.doc.create`
 *    (สร้าง/แก้) ถ้าไม่มีตารางนี้ พนักงานที่เจ้าของเคยติ๊ก `account.doc.create` ไว้ **จะเปิดหน้ารายการ
 *    /รายละเอียด/พิมพ์ ไม่ได้ทันทีที่ deploy** ทั้งที่สิทธิ์เขากว้างกว่า → สิทธิ์หายเงียบ ๆ
 *    ตารางนี้ทำให้ "คนสร้างเอกสารได้ ย่อมดูเอกสารได้" โดยไม่ต้องไล่แก้ Membership.permissions ของทุกร้าน
 *
 * กติกา: ใส่ได้เฉพาะทิศ **กว้าง → แคบ** เท่านั้น (ห้ามให้สิทธิ์แคบเปิดสิทธิ์กว้าง = ยกระดับสิทธิ์)
 * ไม่ไล่ต่อเป็นทอด ๆ (1 ชั้นพอ) — ถ้าวันหนึ่งต้องหลายชั้น ให้เขียน closure ที่นี่ที่เดียว
 */
// audit 1214 A2 ▸ ตารางย้ายไป implies.ts (ไฟล์บริสุทธิ์ — ตารางสิทธิ์ฝั่งหน้าจอใช้ร่วม) · ชื่อเดิม re-export ที่นี่ ◂
export { IMPLIES } from "./implies";

/**
 * ตรวจสิทธิ์ action ของโมดูลบัญชี (คืน boolean) — **จุดเดียว** ที่รู้เรื่อง IMPLIES
 * ทุกที่ในโมดูลบัญชีต้องผ่าน `accountCan`/`assertAccountCan` ไม่เรียก `evaluate` ตรง ๆ
 */
export function accountCan(auth: ActiveAuth, action: string): boolean {
  return accountCanMember(mc(auth), action); // POS P4.3 ▸ ตรรกะเดิมทุกประการ ย้ายไปตัวรับ MembershipCtx ◂
}

/**
 * POS P4.3 ▸ CD-P43-O10: `accountCan` แบบรับ MembershipCtx (บทบาท/สาขา/สิทธิ์) แทน auth ของ session — ตาราง IMPLIES เดียวกัน ·
 *   ให้โมดูลอื่นถามผ่าน facade ได้ (POS ตัดสินว่าจะแสดงลิงก์ไปหน้าบัญชีไหม) โดยไม่ล้วง evaluate ของโมดูลบัญชีเอง ◂
 */
export function accountCanMember(ctx: MembershipCtx, action: string): boolean {
  if (can(ctx, action)) return true;
  for (const [broad, narrow] of Object.entries(IMPLIES)) {
    if (narrow.includes(action) && can(ctx, broad)) return true;
  }
  return false;
}

/**
 * audit 1214 S-M5 — คีย์ API ของบัญชี "กว้างกว่า" คนออก/คนหมุนคีย์ไม่ได้ (แบบเดียวกับ CRM `crmKeyWiderThanCreator`)
 * ทุก scope `account.*` ต้องผ่าน `accountCan` ของผู้ทำ (ตาราง IMPLIES เดียวกัน) · คืนข้อความไทย = กว้างกว่า · null = อยู่ในสิทธิ์
 * (ผู้จัดการที่ติ๊กได้แค่สร้างเอกสาร + ออกคีย์ ⇒ ออกคีย์ที่ยกเลิกเอกสาร/ปิดงวดได้ = ยกระดับสิทธิ์ตัวเองผ่านคีย์)
 */
export function accountKeyWiderThanCreator(auth: ActiveAuth, scopes: readonly string[]): string | null {
  const over = scopes.filter((sc) => sc.startsWith("account.") && !accountCan(auth, sc));
  if (over.length === 0) return null;
  return `ชุดสิทธิ์ของคีย์นี้กว้างกว่าสิทธิ์ของบัญชีคุณเอง — ตัดสิทธิ์ที่คุณไม่มีออกก่อน (${over.slice(0, 3).join(", ")}${over.length > 3 ? ` และอีก ${over.length - 3} รายการ` : ""}) หรือให้เจ้าของร้านเป็นผู้ออกคีย์`;
}

/**
 * audit 1214 รอบ 2 (C6 · S-M5 ส่วนที่เหลือ) — คีย์ API ของบัญชี "ตายตามสิทธิ์ปัจจุบันของผู้ออก" (แบบ CRM `crmKeyCreatorStillEntitled`)
 *   ตรวจสดทุกคำขอ: ผู้ออกไม่ใช่สมาชิกที่รับคำเชิญแล้วของร้าน หรือ scope `account.*` ของคีย์กว้างกว่าสิทธิ์บัญชีของผู้ออก "ตอนนี้" ⇒ เหตุผลไทย
 *   คีย์รุ่นเก่าที่ไม่มีผู้ออก (createdById ว่าง) = ตัดสินไม่ได้ ⇒ ผ่าน (null) — แบบเดียวกับ CRM
 */
export async function accountKeyCreatorRefusal(input: { tenantId: string; createdById: string | null | undefined; scopes: readonly string[] }): Promise<string | null> {
  const uid = input.createdById ?? "";
  if (!uid) return null;
  const m = await prisma.membership.findFirst({
    where: { tenantId: input.tenantId, userId: uid, acceptedAt: { not: null } },
    select: { role: true, unitAccess: true, permissions: true },
  });
  if (!m) return "ผู้ออกคีย์นี้ไม่ได้อยู่ในร้านแล้ว — คีย์ใช้ไม่ได้ ให้เจ้าของร้านออกคีย์ใหม่";
  const ctx: MembershipCtx = {
    role: m.role,
    unitAccess: Array.isArray(m.unitAccess) ? (m.unitAccess as string[]) : [],
    permissions: (m.permissions && typeof m.permissions === "object" && !Array.isArray(m.permissions) ? m.permissions : {}) as Record<string, unknown>,
  };
  const over = input.scopes.filter((sc) => sc.startsWith("account.") && !accountCanMember(ctx, sc));
  if (over.length === 0) return null;
  return `สิทธิ์ของคีย์นี้กว้างกว่าสิทธิ์ปัจจุบันของผู้ออกคีย์ (${over.slice(0, 3).join(", ")}${over.length > 3 ? ` และอีก ${over.length - 3} รายการ` : ""}) — คีย์ใช้ไม่ได้จนกว่าจะคืนสิทธิ์ให้ผู้ออก หรือออกคีย์ใหม่ที่แคบลง`;
}

/** เหตุผลต่อคีย์ที่ใช้ไม่ได้เพราะกว้างกว่าผู้ออก (หน้าตั้งค่า › การเชื่อมต่อ · REST settings) — คีย์ที่ไม่อยู่ใน Map = ใช้ได้ */
export async function accountKeysWiderThanCreator(
  tenantId: string,
  keys: readonly { id: string; scopes: readonly string[]; revokedAt?: Date | null }[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const live = keys.filter((k) => !k.revokedAt);
  if (live.length === 0) return out;
  const creators = new Map((await prisma.apiKey.findMany({ where: { tenantId, id: { in: live.map((k) => k.id) } }, select: { id: true, createdById: true } })).map((r) => [r.id, r.createdById]));
  for (const k of live) {
    const why = await accountKeyCreatorRefusal({ tenantId, createdById: creators.get(k.id) ?? null, scopes: k.scopes });
    if (why) out.set(k.id, why);
  }
  return out;
}

/**
 * audit 1214 RV2 (SF5) — ธง "ควรออกคีย์ใหม่": คีย์รุ่นเดิมที่ไม่รู้ผู้ออก (createdById ว่าง) และมี scope ออก/อนุมัติฝั่งรายจ่าย —
 *   ตรวจวงเงินอนุมัติรายคนไม่ได้ ⇒ ออก/อนุมัติเอกสารชนิดที่มีวงเงิน (ซื้อ ค่าใช้จ่าย ใบสั่งซื้อ ซื้อสินทรัพย์) ด้วยคีย์นี้ถูกปฏิเสธ
 *   (คีย์ยังใช้อย่างอื่นได้ — ไม่ใช่ "ใช้ไม่ได้") · คีย์ที่ไม่อยู่ใน Map = ไม่มีปัญหานี้
 */
export const LEGACY_KEY_REISSUE_TEXT = "คีย์นี้ไม่รู้ว่าใครเป็นผู้ออก — ออก/อนุมัติเอกสารซื้อ ค่าใช้จ่าย ใบสั่งซื้อ หรือซื้อสินทรัพย์ด้วยคีย์นี้ไม่ได้ (ตรวจวงเงินอนุมัติไม่ได้) · ควรออกคีย์ใหม่แล้วยกเลิกคีย์นี้";
export async function accountKeysNeedReissue(
  tenantId: string,
  keys: readonly { id: string; scopes: readonly string[]; revokedAt?: Date | null }[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const capped = ["account.expense.issue", "account.expense.approve", "account.doc.issue", "account.doc.approve", "account.*"];
  const cand = keys.filter((k) => !k.revokedAt && k.scopes.some((sc) => capped.includes(sc)));
  if (cand.length === 0) return out;
  const rows = await prisma.apiKey.findMany({ where: { tenantId, id: { in: cand.map((k) => k.id) }, createdById: null }, select: { id: true } });
  for (const r of rows) out.set(r.id, LEGACY_KEY_REISSUE_TEXT);
  return out;
}

function can(ctx: MembershipCtx, action: string): boolean {
  return evaluate(ctx, { module: "account", action });
}

/** ตรวจสิทธิ์ action ของโมดูลบัญชี — โยน ForbiddenError ถ้าไม่ผ่าน (action = "account.doc.issue" ฯลฯ) */
export function assertAccountCan(auth: ActiveAuth, action: string): void {
  // ผ่านทาง IMPLIES ก็ถือว่าผ่าน · ไม่ผ่านเลย → ให้ assertCan โยน ForbiddenError รูปแบบเดิม
  if (accountCan(auth, action)) return;
  try {
    assertCan(mc(auth), { module: "account", action });
  } catch (e) {
    // audit 1214 H-10 — digest คงที่ ⇒ หน้าบัญชี (error.tsx) แยก "ไม่มีสิทธิ์" ออกจาก error อื่นได้ แล้วแสดงข้อความไทยในหน้า
    //   (production ซ่อน message · digest ที่ตั้งไว้แล้ว Next ส่งต่อตามเดิม) · ชนิด/ข้อความของ ForbiddenError ไม่เปลี่ยน
    if (e instanceof Error) Object.assign(e, { digest: `${ACCOUNT_FORBIDDEN_DIGEST};${action}` });
    throw e;
  }
}

/**
 * audit 1214 รอบ 2 (A) — สิทธิ์เอกสาร "ตามฝั่งของชนิดเอกสาร": ส่งคำถามฝั่งรายรับ (`account.doc.view|create|issue|approve`)
 * + ชนิดเอกสาร ⇒ ฝั่งรายจ่ายถาม `account.expense.*` แทน (doc-side.ts) · action อื่น (void/payment) = ตัวเดิม
 */
export function accountCanDoc(auth: ActiveAuth, action: string, docType: string | null | undefined): boolean {
  return accountCan(auth, docSideAction(action, docType));
}
export function assertAccountCanDoc(auth: ActiveAuth, action: string, docType: string | null | undefined): void {
  assertAccountCan(auth, docSideAction(action, docType));
}
/**
 * ด่านตามฝั่งของ "เอกสารใบนี้" (action ที่รับ docId ของเอกสารชนิดใดก็ได้: สกุลเงิน แม่แบบพิมพ์ มิติ ส่งเอกสาร อนุมัติ ฯลฯ)
 * เอกสารไม่พบในสมุดนี้ = ใช้ action เดิม (service ตอบ "ไม่พบ" เหมือนเดิม) · คืน docType ที่อ่านได้
 */
export async function assertAccountCanDocId(
  auth: ActiveAuth,
  action: string,
  scope: { tenantId: string; systemId: string },
  docId: string | null | undefined,
): Promise<string | null> {
  const id = typeof docId === "string" ? docId.trim() : "";
  const row = id
    ? await prisma.accountDocument.findFirst({ where: { id, tenantId: scope.tenantId, systemId: scope.systemId }, select: { docType: true, direction: true } })
    : null;
  // audit 1214 RV2 (SF1) ▸ ฝั่งตามเอกสารจริง (50 ทวิ ทิศ IN = ฝั่งจ่าย) ◂
  assertAccountCan(auth, row ? docSideActionOf(action, row) : action);
  return row?.docType ?? null;
}

/**
 * audit 1214 RV2 (MF1) — action ของหน้าจอฝั่งรายจ่าย (expense-actions) ที่ทำกับเอกสารใบเดียว:
 *   ต้องเป็นเอกสารฝั่งรายจ่ายจริง (ฝั่งรายรับ/ไม่พบ = ปฏิเสธ — เดิมตรวจแค่คีย์ฝั่งจ่ายตายตัว แล้ว service โหลดด้วย id อย่างเดียว ⇒
 *   ผู้มีแต่สิทธิ์ฝั่งจ่ายเขียนทับร่างใบเสนอราคา/ใบแจ้งหนี้ได้) + คีย์ฝั่งจ่ายของ action (account.expense.*)
 */
export async function assertExpenseDocId(
  auth: ActiveAuth,
  expenseAction: string,
  scope: { tenantId: string; systemId: string },
  docId: string | null | undefined,
): Promise<{ docType: AccountDocType }> {
  assertAccountCan(auth, expenseAction);
  const id = typeof docId === "string" ? docId.trim() : "";
  const row = id
    ? await prisma.accountDocument.findFirst({ where: { id, tenantId: scope.tenantId, systemId: scope.systemId }, select: { docType: true, direction: true } })
    : null;
  if (!row || !isExpenseSideDoc(row.docType, row.direction)) {
    throw Object.assign(new ForbiddenError({ module: "account", action: expenseAction }), { digest: `${ACCOUNT_FORBIDDEN_DIGEST};${expenseAction}` });
  }
  return { docType: row.docType };
}

/** สร้างเอกสารได้อย่างน้อยฝั่งหนึ่ง (ค้นผู้ติดต่อ/สินค้าในฟอร์ม · แม่แบบบรรทัด) — ไม่ได้ทั้งคู่ = ForbiddenError ของ account.doc.create */
export function assertAccountCanCreateAnySide(auth: ActiveAuth): void {
  if (accountCan(auth, "account.expense.create")) return;
  assertAccountCan(auth, "account.doc.create");
}

/** ด่านของไฟล์แนบ 1 ไฟล์ = ด่านของเอกสารที่ไฟล์นั้นแนบอยู่ (ไฟล์ที่ยังไม่ผูกเอกสาร = คำถามฝั่งรายรับเดิม) */
export async function assertAccountCanAttachmentId(
  auth: ActiveAuth,
  action: string,
  scope: { tenantId: string; systemId: string },
  attachmentId: string,
): Promise<void> {
  const att = attachmentId
    ? await prisma.accountAttachment.findFirst({ where: { id: attachmentId, tenantId: scope.tenantId, systemId: scope.systemId }, select: { document: { select: { docType: true } } } })
    : null;
  assertAccountCanDoc(auth, action, att?.document?.docType ?? null);
}

/** ชนิดเอกสารที่ผู้ใช้นี้ดูได้ · null = ทุกชนิด (ใช้กรองรายการ/ค้นหา/โปรไฟล์ผู้ติดต่อที่ไม่ได้ระบุชนิด) */
export function viewableDocTypesFor(auth: ActiveAuth): AccountDocType[] | null {
  return viewableDocTypes((a) => accountCan(auth, a), Object.values(AccountDocTypeEnum));
}

/** ดูเอกสารได้อย่างน้อยฝั่งหนึ่ง (หน้าที่ใช้ร่วม: หน้าหลัก · คู่มือ · ⌘K) */
export function accountCanViewAnySide(auth: ActiveAuth): boolean {
  return accountCan(auth, "account.doc.view") || accountCan(auth, EXPENSE_VIEW);
}
/** โยน ForbiddenError ถ้าดูไม่ได้ทั้งสองฝั่ง (ข้อความ/รูปแบบเดียวกับ assertAccountCan ของ doc.view) */
export function assertAccountCanViewAnySide(auth: ActiveAuth): void {
  if (accountCanViewAnySide(auth)) return;
  assertAccountCan(auth, "account.doc.view");
}

// 🔴 `writeAudit` ย้ายไป `src/lib/core/audit.ts` (K1.3) — ของกลางของแพลตฟอร์ม ไม่ใช่ของโมดูลบัญชี
//    (โมดูลอื่นต้องเขียน audit ด้วย · import ข้ามโมดูลผิดกติกา F2 · ก๊อปตรรกะซ้ำก็ผิดหลักเดียวกัน)
//    re-export ไว้ที่ชื่อเดิม ⇒ ทุกไฟล์ที่ `import { writeAudit } from "@/lib/modules/account/access"` ใช้ต่อได้
export { writeAudit } from "@/lib/core/audit";

// ─────────────────── ประวัติการแก้ไข (Audit trail UI — WO Wave6-B) ───────────────────
// อ่าน AuditLog ของ "ร้านนี้เท่านั้น" (scope tenantId เสมอ — ห้ามรั่วข้ามร้าน) มาแสดงให้เจ้าของดู
// ว่าใครทำอะไรเมื่อไหร่ · resolve ชื่อผู้ทำจาก membership+user เหมือน kanban/meeting

/** dictionary: action code → คำอ่านไทย · ครอบ action ที่มีจริงในระบบ + fallback เป็นกลุ่ม/โค้ดดิบ */
const AUDIT_ACTION_LABELS: Record<string, string> = {
  // บัญชี
  "account.doc.create": "สร้าง/แก้ไขเอกสารบัญชี",
  "account.doc.issue": "ออกเอกสารบัญชี",
  // ACC T2.7 ▸ ประวัติการพิมพ์ ◂
  "account.doc.print.original": "พิมพ์ต้นฉบับ",
  "account.doc.print.copy": "พิมพ์สำเนา",
  "account.doc.print.set": "พิมพ์ชุดต้นฉบับ + สำเนา",
  "account.doc.print.substitute": "ออกใบแทน",
  "account.doc.print.original_reprint": "พิมพ์ต้นฉบับซ้ำ (ยืนยันคำเตือนแล้ว)",
  // ACC T5.4 ▸ e-Tax แบบประทับเวลา · T5c ▸ หนี้สูญได้รับคืน ◂
  "account.etax.ts.send": "ส่ง e-Tax (ประทับเวลา)",
  "account.etax.ts.resend_stamped": "ส่งไฟล์ประทับเวลาซ้ำให้ผู้ซื้อ",
  "account.etax.ts.stamped": "บันทึกไฟล์ที่ระบบประทับเวลาส่งกลับ",
  "account.bad-debt.recover": "บันทึกหนี้สูญได้รับคืน (รายได้)",
  "account.bad-debt.recover.void": "ยกเลิกรายการหนี้สูญได้รับคืน",
  // T0.4 — ผู้ใช้กดยืนยันผ่านคำเตือนกฎหมาย (รหัสคำเตือนอยู่ใน after.codes)
  "legal.warning.ack": "ยืนยันทำต่อหลังเห็นคำเตือนตามกฎหมาย",
  "account.doc.approve": "อนุมัติเอกสารบัญชี",
  "account.doc.void": "ยกเลิกเอกสารบัญชี",
  "account.doc.public_link": "สร้างลิงก์ขอใบกำกับภาษี",
  "account.payment.record": "บันทึกรับ/จ่ายเงิน",
  "account.payment.void": "ยกเลิกการชำระเงิน",
  "account.contact.manage": "จัดการผู้ติดต่อ (บัญชี)",
  "account.product.manage": "จัดการสินค้า/บริการ (บัญชี)",
  "account.settings.manage": "แก้ไขตั้งค่าบัญชี",
  // งานบุคคล (HR)
  "hr.employee.create": "เพิ่มพนักงาน",
  "hr.leave.decide": "อนุมัติ/ปฏิเสธการลา",
  "hr.leave.read": "เปิดดูข้อมูลการลา",
  "hr.payroll.approve": "อนุมัติรอบเงินเดือน",
  "hr.payroll.pay": "บันทึกจ่ายเงินเดือน",
  // HRAPI-INT-3 ▸ แถวที่หน้าจองานบุคคลเริ่มลงประวัติ (HR-SCREENFIX-1223 B7 · hr/change-audit.ts) — ชื่อเดียวกับทาง API/ผู้ช่วย ◂
  "hr.api.salaryProfiles.put": "ตั้งเงินเดือนพนักงาน",
  "hr.api.employees.create": "เพิ่มพนักงาน",
  "hr.api.employees.restore": "กู้คืนพนักงาน",
  "hr.api.employees.restore.changes": "กู้คืนพนักงาน (ล้างวันสิ้นสุดงาน)",
  "hr.api.employees.update": "แก้ข้อมูลพนักงาน",
  "hr.api.employees.update.changes": "แก้ข้อมูลพนักงาน (ค่าเดิม → ค่าใหม่)",
  "hr.api.schedule.put": "ตั้งตารางงานประจำของพนักงาน",
  "hr.api.schedule.put.changes": "ตั้งตารางงานประจำ (ค่าเดิม → ค่าใหม่)",
  "hr.api.payAdjustments.create": "ยื่นรายการเพิ่ม/หักเงินเดือน",
  "hr.employee.doc.add": "แนบเอกสารพนักงาน",
  "hr.employee.doc.remove": "ลบเอกสารพนักงาน",
  "hr.payroll.reverse": "กลับรายการเงินเดือน",
  // ขายหน้าร้าน / ร้านอาหาร / อีคอมเมิร์ซ
  "pos.sale.create": "บันทึกการขาย",
  "pos.sale.void": "ยกเลิกการขาย",
  "restaurant.checkout.create": "ปิดบิลร้านอาหาร",
  "shop.order.confirm": "ยืนยันคำสั่งซื้อ",
  "shop.order.refund": "คืนเงินคำสั่งซื้อ",
  // สมาชิก / แต้ม / รางวัล / คูปอง
  "member.customer.create": "เพิ่มลูกค้า/สมาชิก",
  "member.customer.update": "แก้ไขข้อมูลลูกค้า/สมาชิก",
  "member.customer.import": "นำเข้าลูกค้า/สมาชิก",
  "point.adjust.create": "ปรับแต้มสะสม",
  "reward.redemption.create": "แลกของรางวัล",
  "coupon.coupon.create": "สร้างคูปอง",
  // จอง / โรงแรม / อีเวนต์ / คิว
  "booking.appointment.create": "สร้างนัดหมาย",
  "booking.appointment.setStatus": "เปลี่ยนสถานะนัดหมาย",
  "hotel.reservation.create": "สร้างการจองห้องพัก",
  "hotel.reservation.cancel": "ยกเลิกการจองห้องพัก",
  "ticket.order.markPaid": "บันทึกรับชำระบัตรอีเวนต์",
  "queue.ticket.issue": "ออกบัตรคิว",
  "rental.booking.create": "สร้างการเช่า",
  "school.enrollment.create": "ลงทะเบียนเรียน",
  "school.enrollment.pay": "ชำระค่าเรียน",
  "clinic.patient.create": "เพิ่มคนไข้",
  // คลังสินค้า
  "inventory.item.create": "เพิ่มสินค้าในคลัง",
  "inventory.movement.receive": "รับสินค้าเข้าคลัง",
  "inventory.movement.consume": "ตัดสต็อก (เบิกใช้)",
  "inventory.movement.adjust": "ปรับยอดสต็อก",
  // งาน / คลังความรู้ / การตลาด / CRM
  "kanban.board.create": "สร้างบอร์ดงาน",
  "kanban.card.create": "สร้างการ์ดงาน",
  "kanban.card.delete": "ลบการ์ดงาน",
  "kb.article.create": "สร้างบทความคลังความรู้",
  "marketing.campaign.create": "สร้างแคมเปญการตลาด",
  "crm.contact.create": "เพิ่มผู้ติดต่อ CRM",
  // สายอนุมัติ / ประกาศ / AI / แดชบอร์ด / ตลาดเทมเพลต
  "approval.policy.create": "สร้างสายอนุมัติ",
  "approval.policy.update": "แก้ไขสายอนุมัติ",
  "approval.request.decide": "ตัดสินคำขออนุมัติ",
  "announce.create": "สร้างประกาศ",
  "announce.publish": "เผยแพร่ประกาศ",
  "announce.unpublish": "ยกเลิกเผยแพร่ประกาศ",
  "ai.schedule.create": "ตั้งกำหนดการผู้ช่วย AI",
  "dashboard.layout.update": "ปรับแดชบอร์ด",
  "marketplace.template.install": "ติดตั้งเทมเพลต",
  "calendar.event.read": "เปิดดูปฏิทิน",
  "support.status": "เปลี่ยนสถานะการช่วยเหลือ",
  // ระดับร้าน/แพลตฟอร์ม
  "system.system.create": "สร้างระบบใหม่",
  "membership.role.changed": "เปลี่ยนบทบาทสมาชิก",
  "billing.create": "ออกบิลจากแพลตฟอร์ม",
  "billing.paid": "ชำระบิลแพลตฟอร์ม",
  "billing.void": "ยกเลิกบิลแพลตฟอร์ม",
  "tenant.suspend": "ระงับร้าน",
  "tenant.reactivate": "เปิดใช้งานร้านอีกครั้ง",
};

/** ป้ายกลุ่ม (prefix) สำหรับ action ที่ไม่รู้จัก — ยังอ่านออกว่ามาจากระบบไหน */
const AUDIT_GROUP_LABELS: Record<string, string> = {
  account: "บัญชี",
  hr: "งานบุคคล",
  pos: "ขายหน้าร้าน",
  restaurant: "ร้านอาหาร",
  shop: "อีคอมเมิร์ซ",
  member: "สมาชิก",
  point: "แต้มสะสม",
  reward: "รางวัล",
  coupon: "คูปอง",
  booking: "นัดหมาย",
  hotel: "โรงแรม",
  ticket: "อีเวนต์",
  queue: "คิว",
  rental: "เช่า",
  school: "โรงเรียน",
  clinic: "คลินิก",
  inventory: "สินค้า/บริการ",
  kanban: "งาน",
  kb: "คลังความรู้",
  marketing: "การตลาด",
  crm: "CRM",
  approval: "สายอนุมัติ",
  announce: "ประกาศ",
  ai: "ผู้ช่วย AI",
  dashboard: "แดชบอร์ด",
  marketplace: "ตลาดเทมเพลต",
  calendar: "ปฏิทิน",
  support: "ช่วยเหลือ",
  system: "ระบบ",
  membership: "สมาชิกทีม",
  billing: "บิลแพลตฟอร์ม",
  tenant: "ร้าน",
};

/** action code → คำอ่านไทย · ไม่รู้จัก → "กลุ่ม: code" หรือ code ดิบ */
export function auditActionLabelTh(code: string): string {
  // H2-R1 ข้อ 6 ▸ AI ของเราเองปิด: แถวกลุ่ม ai ไม่เรียก "ผู้ช่วย AI" ◂
  const off = !ownAiEnabled();
  const exact = off && code === "ai.schedule.create" ? "ตั้งงานประจำของ AI" : AUDIT_ACTION_LABELS[code];
  if (exact) return exact;
  const prefix = code.split(".")[0] ?? "";
  const group = off && prefix === "ai" ? "AI" : AUDIT_GROUP_LABELS[prefix];
  return group ? `${group}: ${code}` : code;
}

/** ป้ายชื่อผู้ทำตามชนิด actor เมื่อไม่ใช่ผู้ใช้ในร้าน (หรือ resolve ชื่อไม่ได้) */
function actorTypeLabelTh(t: ActorType): string {
  if (t === "SYSTEM") return "ระบบอัตโนมัติ";
  if (t === "PLATFORM_USER") return "ผู้ดูแลแพลตฟอร์ม";
  if (t === "API_KEY") return "แอปภายนอก (API key)";
  return "ผู้ใช้ที่ถูกลบ";
}

export type AuditLogRow = {
  id: string;
  createdAt: Date;
  action: string;
  actionLabel: string;
  actorType: ActorType;
  actorId: string | null;
  actorName: string;
  targetType: string | null;
  targetId: string | null;
  /** WO B4 additive — ค่าก่อน/หลังที่ผู้เขียน audit บันทึกไว้ (null = ไม่ได้บันทึก) */
  before: unknown;
  after: unknown;
};

export type AuditLogPage = { rows: AuditLogRow[]; nextCursor: string | null };

export type ListAuditLogsInput = {
  tenantId: string;
  /** กรองด้วย action — จับคู่แบบ prefix (เช่น "account" ครอบ "account.doc.issue") */
  action?: string;
  actorId?: string;
  /** WO 1.5: กรองประวัติของเอกสาร 1 ใบ (หน้าเอกสาร แท็บ "ประวัติ") — ต้องคู่กับ targetId เสมอ */
  targetType?: string;
  targetId?: string;
  from?: Date;
  to?: Date;
  /** จำนวนต่อหน้า (default 50 · cap 200) */
  take?: number;
  /** id ของแถวสุดท้ายหน้าก่อน (createdAt desc) */
  cursor?: string;
};

/**
 * อ่านประวัติการแก้ไข (AuditLog) ของร้าน เรียงใหม่สุดก่อน + resolve ชื่อผู้ทำ
 * ⚠️ scope tenantId เสมอ — ทุก query มี where.tenantId (กันรั่วข้ามร้าน fail-closed)
 */
export async function listAuditLogs(input: ListAuditLogsInput): Promise<AuditLogPage> {
  const take = Math.min(Math.max(Math.trunc(input.take ?? 50), 1), 200);
  const createdAt =
    input.from || input.to
      ? { ...(input.from ? { gte: input.from } : {}), ...(input.to ? { lte: input.to } : {}) }
      : undefined;

  const logs = await prisma.auditLog.findMany({
    where: {
      tenantId: input.tenantId, // ← scope ร้าน (บังคับทุกครั้ง)
      ...(input.action ? { action: likeStartsWith(input.action) } : {}), // CRM C5.5-fix8 ▸ ตัวกรองจาก URL/REST — `_`/`%` เป็นตัวอักษร ◂
      ...(input.actorId ? { actorId: input.actorId } : {}),
      ...(input.targetType ? { targetType: input.targetType } : {}),
      ...(input.targetId ? { targetId: input.targetId } : {}),
      ...(createdAt ? { createdAt } : {}),
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1, // +1 เพื่อรู้ว่ามีหน้าถัดไปไหม
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
  });

  const hasMore = logs.length > take;
  const page = hasMore ? logs.slice(0, take) : logs;

  // resolve ชื่อผู้ทำ: userId → name/email ผ่าน membership ของร้านนี้ (เหมือน kanban service)
  const userIds = [
    ...new Set(page.filter((l) => l.actorType === "USER" && l.actorId).map((l) => l.actorId as string)),
  ];
  const nameById = new Map<string, string>();
  if (userIds.length > 0) {
    const members = await prisma.membership.findMany({
      where: { tenantId: input.tenantId, userId: { in: userIds } },
      include: { user: true },
    });
    for (const m of members) nameById.set(m.userId, m.user.name ?? m.user.email);
  }

  const rows: AuditLogRow[] = page.map((l) => ({
    id: l.id,
    createdAt: l.createdAt,
    action: l.action,
    actionLabel: auditActionLabelTh(l.action),
    actorType: l.actorType,
    actorId: l.actorId,
    actorName:
      l.actorType === "USER" && l.actorId
        ? nameById.get(l.actorId) ?? actorTypeLabelTh(l.actorType)
        : actorTypeLabelTh(l.actorType),
    targetType: l.targetType,
    targetId: l.targetId,
    before: l.before ?? null,
    after: l.after ?? null,
  }));

  return { rows, nextCursor: hasMore ? page[page.length - 1]!.id : null };
}

/** ประวัติของเอกสาร 1 ใบ (หน้าเอกสาร V2 §5.3 แท็บ "ประวัติ") — scope tenantId+targetId ผ่าน listAuditLogs */
export async function listDocAuditLogs(tenantId: string, documentId: string, take = 50): Promise<AuditLogRow[]> {
  const page = await listAuditLogs({ tenantId, targetType: "AccountDocument", targetId: documentId, take });
  return page.rows;
}

/** ชนิด action ที่มีจริงในประวัติของร้าน (สำหรับ dropdown ตัวกรอง) พร้อมป้ายไทย */
export async function listAuditActions(tenantId: string): Promise<{ action: string; label: string }[]> {
  const rows = await prisma.auditLog.findMany({
    where: { tenantId },
    distinct: ["action"],
    select: { action: true },
    orderBy: { action: "asc" },
  });
  return rows.map((r) => ({ action: r.action, label: auditActionLabelTh(r.action) }));
}

/**
 * ACC T4.4 (G7) ▸ log เข้า/ออกระบบ (AuditLog `auth.*` ระดับผู้ใช้ · tenantId null) ของผู้ใช้ชุดหนึ่ง —
 *   ผู้เรียกส่งเฉพาะ userId ที่เป็นสมาชิกร้านแล้วเท่านั้น (รายงานการแก้ไขของบัญชี) ◂
 */
export async function listSignInLogs(userIds: readonly string[], createdAt: { gte: Date; lte: Date }) {
  if (userIds.length === 0) return [];
  return prisma.auditLog.findMany({
    where: { action: likeStartsWith("auth."), actorId: { in: [...userIds] }, createdAt },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 5000,
  });
}
