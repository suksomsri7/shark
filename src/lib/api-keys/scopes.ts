// ขอบเขตสิทธิ์ของ API key ฝั่งบัญชี (WO A1) — ทะเบียนกลางที่ service / หน้าตั้งค่า / REST อ่านร่วมกัน
//
// หลัก: scope ของคีย์ = permission key ตัวเดียวกับที่ RBAC ใช้ (`<module>.<entity>.<verb>`)
// ไม่มีคำศัพท์สิทธิ์ชุดที่สอง — คีย์ทำได้ไม่เกินสิ่งที่คนในร้านทำได้
// "bundle" = ชุดสำเร็จรูปให้เจ้าของร้านเลือกโดยไม่ต้องอ่าน scope ทีละตัว (ยังติ๊กเพิ่ม/ลดรายตัวได้)

import { PERMISSIONS, isPermissionKey, isPermissionParamKey } from "@/lib/core/permissions";

/**
 * permission key ที่ทะเบียนรู้จักแต่ **ใช้เป็น scope ของคีย์ไม่ได้**
 * `account.approve.limit` = "เพดานยอดอนุมัติ" — เป็นค่าตั้งของสิทธิ์ (ตัวเลข) ไม่ใช่การกระทำที่ REST เรียกได้
 * (ทะเบียนเก็บมันไว้ในกลุ่ม action จึงหลุด `isPermissionParamKey` — กันที่นี่ให้ชัด)
 */
export const NON_API_SCOPE_KEYS: readonly string[] = ["account.approve.limit"];

/** คีย์นี้ใช้เป็น scope ของ API key ได้ไหม (ต้องเป็น permission key จริง · ไม่ใช่ค่าตัวเลข) */
export function isApiScope(key: string): boolean {
  // CRM C1.10 ▸ ตัวกรองของคีย์ CRM (มติ C30 · RESOLUTIONS R-C.3) เป็น "pseudo-scope" ที่เก็บใน scopesJson ⇒ รับได้ที่นี่ ◂
  if (isCrmFilterScope(key)) return true;
  if (isPosFilterScope(key)) return true; // POS P2.13 ▸ ตัวกรองสาขาของคีย์ POS (pseudo-scope) ◂
  return isPermissionKey(key) && !isPermissionParamKey(key) && !NON_API_SCOPE_KEYS.includes(key);
}

// CRM C1.10 ▸ ตัวกรองของคีย์ API ของ CRM (มติ C30 · RESOLUTIONS R-C.3 — ไม่มีคอลัมน์ ApiKey.bundle/filter)
//   `crm.filter.team:<teamId>` = คีย์เห็นเฉพาะข้อมูลของทีมนั้น · `crm.filter.owner:<userId>` = เห็นเฉพาะของผู้ใช้คนนั้น
//   ผู้บังคับจริงคือ `visibleWhere` ของ `crm/visibility.ts` (อ่าน pseudo-scope จาก permissions ของ actor คีย์)
//   🔴 ที่นี่ตรวจแค่ "รูปแบบ" (id แบบ cuid/uuid ไม่มีช่องว่าง) — ทีม/ผู้ใช้ต้องเป็นของร้านเดียวกับคีย์: ตรวจตอนออกคีย์
//      (`crmFilterTargetsOf` ให้ผู้ออกคีย์เทียบกับฐาน) · ตัวกรองที่ชี้ของร้านอื่นหลุดเข้ามา = เห็นอะไรไม่ได้เลย (ปิดไว้ก่อน)
export const CRM_FILTER_TEAM_PREFIX = "crm.filter.team:";
export const CRM_FILTER_OWNER_PREFIX = "crm.filter.owner:";
const CRM_FILTER_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** scope นี้เป็นตัวกรองของคีย์ CRM ที่รูปแบบถูกต้องไหม */
export function isCrmFilterScope(key: string): boolean {
  for (const prefix of [CRM_FILTER_TEAM_PREFIX, CRM_FILTER_OWNER_PREFIX]) {
    if (key.startsWith(prefix)) return CRM_FILTER_ID.test(key.slice(prefix.length));
  }
  return false;
}

/** ทีม/ผู้ใช้ที่ตัวกรองของคีย์อ้างถึง (ผู้ออกคีย์ใช้ตรวจว่าเป็นของร้านนี้จริง) */
export function crmFilterTargetsOf(scopes: readonly string[]): { teamIds: string[]; ownerIds: string[] } {
  const teamIds: string[] = [];
  const ownerIds: string[] = [];
  for (const s of scopes) {
    if (!isCrmFilterScope(s)) continue;
    if (s.startsWith(CRM_FILTER_TEAM_PREFIX)) teamIds.push(s.slice(CRM_FILTER_TEAM_PREFIX.length));
    else ownerIds.push(s.slice(CRM_FILTER_OWNER_PREFIX.length));
  }
  return { teamIds, ownerIds };
}
// ◂ CRM C1.10

// POS P2.13 ▸ คีย์ API ของระบบขายหน้าร้าน (REST /api/v1/pos · มติ 2 3)
//   scope = permission key ของ POS ตัวเดียวกับหน้าจอ · ตัวกรองสาขา `pos.filter.unit:<unitId>` = คีย์ทำงานได้เฉพาะสาขาที่ระบุ (ใส่ได้หลายตัว ·
//   ไม่มีเลย = ทุกสาขาที่ผูกระบบ POS ของคีย์) · ผู้บังคับจริงคือ `pos/api/actor.ts` (unitAccess ของ actor สังเคราะห์) + ด่านสาขาของ op
//   🔴 ที่นี่ตรวจแค่รูปแบบ id — สาขาต้องผูกระบบ POS ของคีย์ ตรวจตอนออกคีย์ (`pos/api-key-actions.ts`) · ตัวกรองที่ชี้สาขาอื่น = เห็นอะไรไม่ได้เลย
export const POS_FILTER_UNIT_PREFIX = "pos.filter.unit:";
const POS_FILTER_ID = /^[A-Za-z0-9_-]{8,64}$/;
/** scope นี้เป็นตัวกรองสาขาของคีย์ POS ที่รูปแบบถูกต้องไหม */
export function isPosFilterScope(key: string): boolean {
  return key.startsWith(POS_FILTER_UNIT_PREFIX) && POS_FILTER_ID.test(key.slice(POS_FILTER_UNIT_PREFIX.length));
}
// ◂ POS P2.13

/** permission key ของโมดูลบัญชีที่ใช้เป็น scope ได้ (ตัดค่าตั้ง/ค่าตัวเลขออก) — ที่มาเดียวคือทะเบียน PERMISSIONS */
export const ACCOUNT_SCOPE_KEYS: readonly string[] = PERMISSIONS.filter(
  (p) => p.module === "account" && isApiScope(p.key),
).map((p) => p.key);

/** permission key ของโมดูลบอร์ดงานที่ใช้เป็น scope ได้ (K1.15) — ที่มาเดียวคือทะเบียน PERMISSIONS เช่นกัน */
export const KANBAN_SCOPE_KEYS: readonly string[] = PERMISSIONS.filter(
  (p) => p.module === "kanban" && isApiScope(p.key),
).map((p) => p.key);

/** permission key ของระบบสมาชิกที่ใช้เป็น scope ได้ (M1.11) — ที่มาเดียวคือทะเบียน PERMISSIONS */
export const MEMBER_SCOPE_KEYS: readonly string[] = PERMISSIONS.filter(
  (p) => p.module === "member" && isApiScope(p.key),
).map((p) => p.key);

// CRM C1.10 ▸ permission key ของ CRM ที่ใช้เป็น scope ได้ — ที่มาเดียวคือทะเบียน PERMISSIONS (ตัวเลข `crm._*` ถูกตัดโดย isApiScope) ◂
export const CRM_SCOPE_KEYS: readonly string[] = PERMISSIONS.filter(
  (p) => p.module === "crm" && isApiScope(p.key),
).map((p) => p.key);
// POS P2.13 ▸ permission key ของ POS ที่ใช้เป็น scope ได้ — ที่มาเดียวคือทะเบียน PERMISSIONS ◂
export const POS_SCOPE_KEYS: readonly string[] = PERMISSIONS.filter((p) => p.module === "pos" && isApiScope(p.key)).map((p) => p.key);
// HR H4.8 ▸ permission key ของงานบุคคลที่ใช้เป็น scope ได้ — ที่มาเดียวคือทะเบียน PERMISSIONS (ออกจริงได้เฉพาะชุด hr-* ผ่าน hr/api/keys.ts) ◂
export const HR_SCOPE_KEYS: readonly string[] = PERMISSIONS.filter((p) => p.module === "hr" && isApiScope(p.key)).map((p) => p.key);


export type ApiScopeBundleId =
  // บัญชี (WO A1)
  | "read-only"
  | "issue-and-collect"
  | "accountant"
  | "danger"
  | "settings"
  // บอร์ดงาน (K1.15 · D18 — บทบาทบนบอร์ดของคีย์มาจากชุดเหล่านี้)
  | "kanban-read"
  | "kanban-edit"
  | "kanban-admin"
  // ระบบสมาชิก (M1.11 · §6.3 — read/operate ไม่เห็นข้อมูลอ่อนไหวเสมอ)
  | "member-read"
  | "member-operate"
  | "member-admin"
  // CRM C1.10 ▸ ระบบ CRM (read ⊂ operate ⊂ admin · ตัวชี้ขาด apiRole ของ `crm/api/actor.ts`) ◂
  | "crm.readonly"
  | "crm.operate"
  | "crm.admin"
  // POS P2.13 ▸ ระบบขายหน้าร้าน (read ⊂ operate ⊂ admin · §2.1) ◂
  | "pos-read"
  | "pos-operate"
  | "pos-admin"
  // HR H4.8 ▸ งานบุคคล (hr-read ⊂ hr-leave · hr-read ⊂ hr-payroll-read — ชุดเงินเดือนต้องติ๊กยินยอมของเจ้าของร้าน) ◂
  | "hr-read"
  | "hr-leave"
  | "hr-payroll-read"
  // HRAPI-0 ▸ hr-leave ⊂ hr-operate ⊂ hr-admin · hr-payroll-read ⊂ hr-payroll-manage (ยินยอมของเจ้าของร้าน) ◂
  | "hr-operate"
  | "hr-admin"
  | "hr-payroll-manage";

export type ApiScopeBundle = {
  id: ApiScopeBundleId;
  /** ชื่อที่เจ้าของร้านเห็นบนหน้าจอ */
  label: string;
  /** คำอธิบายภาษาอังกฤษสำหรับคู่มือ/OpenAPI (คู่มือหลักเป็นอังกฤษ) */
  summary: string;
  scopes: readonly string[];
};

const READ_ONLY_SCOPES = [
  "account.doc.view",
  "account.expense.view", // audit 1214 รอบ 2 (A) ▸ ฝั่งรายจ่ายแยกคีย์ — ชุดสำเร็จรูปครอบทั้งสองฝั่งเหมือนเดิม
  "account.contact.view", // audit 1214 A2 ▸ อ่านผู้ติดต่อ/สินค้าแยกคีย์จาก doc.view — ชุดอ่านอย่างเดียวยังอ่านได้เหมือนเดิม
  "account.product.view",
  "account.report.view",
  "account.journal.view",
  "account.tax.view",
] as const;

const ISSUE_AND_COLLECT_SCOPES = [
  ...READ_ONLY_SCOPES,
  "account.doc.create",
  "account.doc.issue",
  "account.expense.create",
  "account.expense.issue",
  "account.doc.public_link",
  "account.payment.record",
  "account.contact.manage",
  "account.product.manage",
  "account.document.manage",
] as const;

const ACCOUNTANT_SCOPES = [
  ...ISSUE_AND_COLLECT_SCOPES,
  "account.journal.adjust",
  "account.period.close",
  "account.chart.manage",
  "account.mapping.manage",
  "account.wht.manage",
  "account.asset.manage",
  "account.asset.register",
  "account.asset.dispose",
  "account.cheque.manage",
  "account.cheque.deposit",
  "account.cheque.clear",
  "account.cheque.bounce",
  "account.finance.manage",
  "account.reconcile",
] as const;

// ── บอร์ดงาน (K1.15 · D18) ────────────────────────────────────────────────
// 3 ชุดซ้อนกันเป็นชั้น: read ⊂ edit ⊂ admin — ตรงกับ "บทบาทบนบอร์ด" ที่คีย์จะได้พอดี
//   read  → VIEWER ทุกบอร์ดของระบบที่ผูก
//   edit  → EDITOR (สร้าง/แก้/ย้าย/เก็บการ์ด · คอลัมน์ · ป้าย · ความเห็น · ไฟล์แนบ · สร้างบอร์ด)
//   admin → ADMIN (เพิ่มด้วยการจัดการสมาชิกบอร์ด/เทมเพลต/กฎอัตโนมัติ/รายงาน)
// 🔴 `kanban.board.member.manage` **มีเฉพาะในชุด admin** — นี่คือตัวชี้ขาดบทบาท ADMIN ตาม D18
const KANBAN_READ_SCOPES = ["kanban.board.read"] as const;

const KANBAN_EDIT_SCOPES = [
  ...KANBAN_READ_SCOPES,
  "kanban.board.create",
  "kanban.board.rename",
  "kanban.column.create",
  "kanban.card.create",
  "kanban.card.update",
  "kanban.card.move",
  "kanban.card.delete",
  "kanban.card.comment",
  "kanban.card.attach",
  "kanban.label.manage",
] as const;

const KANBAN_ADMIN_SCOPES = [
  ...KANBAN_EDIT_SCOPES,
  "kanban.board.delete",
  "kanban.board.member.manage",
  "kanban.column.delete",
  "kanban.template.manage",
  "kanban.automation.manage",
  "kanban.report.view",
] as const;

// ── ระบบสมาชิก (M1.11 · พิมพ์เขียว §6.3) ───────────────────────────────────
// 3 ชุดซ้อนกันเป็นชั้น: read ⊂ operate ⊂ admin
//   read    → อ่านอย่างเดียวทุกหมวดของโมดูล (สมาชิก · ระดับ · แต้ม · สแตมป์/รางวัล · โปรโมชัน · รีวิว · รายงาน)
//   operate → งานที่พนักงานหน้าร้านทำ: สมัคร/แก้สมาชิก · นำเข้า · ประทับสแตมป์ · ออกโปรโมชัน · ปรับแต้ม · ตอบรีวิว
//   admin   → ทุกคีย์ของโมดูล (ตั้งค่า · ความเป็นส่วนตัว · ระดับ · ลบข้อมูล · คีย์ API · บัตรกำนัล)
//
// 🔴 `member.sensitive.read` **ไม่อยู่ในชุด read และ operate** และแม้จะติ๊กเองก็ไม่มีผล:
//    §6.3 กำหนดว่าคีย์ชุด readonly/operate ไม่เห็นข้อมูลอ่อนไหว **เสมอ** — ตัวบังคับจริงอยู่ที่
//    `member/api/actor.ts` (แปลงชุดสิทธิ์เป็น `apiRole`) + `member/privacy.ts` ไม่ใช่ที่รายการนี้
// 🔴 คีย์ `member.settings.manage` / `member.privacy.manage` / `member.api.manage` มีเฉพาะชุด admin —
//    3 ตัวนี้คือตัวชี้ขาดว่าคีย์เป็น "ผู้ดูแล" (ดู `memberApiRoleForScopes`)
const MEMBER_READ_SCOPES = [
  "member.customer.read",
  "member.tier.read",
  "member.point.read",
  "member.loyalty.read",
  "member.promo.read",
  "member.review.read",
  "member.report.view",
] as const;

const MEMBER_OPERATE_SCOPES = [
  ...MEMBER_READ_SCOPES,
  "member.customer.create",
  "member.customer.update",
  "member.customer.import",
  "member.loyalty.stamp",
  "member.loyalty.fulfil",
  "member.promo.issue",
  "member.point.adjust",
  "member.review.reply",
  // M2.10 — ขายบัตรกำนัลคืองานหน้าเคาน์เตอร์ (รับเงินผ่าน POS แล้วออกบัตร) ไม่ใช่งานตั้งค่า
  // 🔴 `member.giftcard.manage` (ตั้งค่า/ระงับบัตร/ดูทะเบียนทั้งร้าน) ยังอยู่ชุด admin เท่านั้น
  "member.giftcard.sell",
] as const;

/** ทุกคีย์ `member.*` ที่ใช้เป็น scope ได้ — เรียงให้ชุด operate มาก่อน แล้วต่อด้วยที่เหลือ */
const MEMBER_ADMIN_SCOPES: readonly string[] = [
  ...MEMBER_OPERATE_SCOPES,
  ...MEMBER_SCOPE_KEYS.filter((k) => !MEMBER_OPERATE_SCOPES.includes(k as (typeof MEMBER_OPERATE_SCOPES)[number])),
];

// CRM C1.10 ▸ ระบบ CRM (ใบ C1.10 · CRM-API §1 · มติผู้คุมงาน C1.10 ข้อ 6) — 3 ชุดซ้อนกันเป็นชั้น: readonly ⊂ operate ⊂ admin
//   readonly → อ่านอย่างเดียว (ผู้ติดต่อ · บริษัท · ดีล · กิจกรรม · รายการวัตถุ · รายงานของทั้งระบบ (อ่าน · มติผู้คุมงาน C3.8 N5)) — **ไม่มี** crm.commission.view
//              และคำตอบของคีย์ชุดนี้ปิดบังเบอร์/อีเมลเสมอ (`crm/api/serialize.ts`)
//   operate  → + งานที่พนักงานขายทำได้ (ชุดค่าเริ่มต้น STAFF ของ §6.1) — ไม่มี *.manage / รวม / ลบ / ส่งออก / โอนข้ามทีม
//   admin    → ทุกคีย์ของ §6.1 (ตั้งค่า · ทีม · ลบ · รวม · ส่งออก) — design ops ของวัตถุกำหนดเองก็ยังเรียกผ่านคีย์ไม่ได้ (C1.2b)
const CRM_READONLY_SCOPES = [
  "crm.contact.read",
  "crm.company.read",
  "crm.deal.read",
  "crm.activity.read",
  "crm.record.read",
  "crm.report.view",
] as const;

const CRM_OPERATE_SCOPES = [
  ...CRM_READONLY_SCOPES,
  "crm.contact.create",
  "crm.contact.update",
  "crm.company.create",
  "crm.company.update",
  "crm.deal.create",
  "crm.deal.update",
  "crm.deal.move",
  "crm.deal.lines",
  "crm.deal.quote",
  "crm.activity.create",
  "crm.activity.complete",
  "crm.activity.delete",
  "crm.email.read",
  "crm.email.send",
  "crm.sequence.enroll",
  "crm.record.create",
  "crm.record.update",
] as const;

/** ทุกคีย์ `crm.*` ที่ใช้เป็น scope ได้ (ยกเว้น wildcard `crm.*`) — operate มาก่อน แล้วต่อด้วยที่เหลือ */
const CRM_ADMIN_SCOPES: readonly string[] = [
  ...CRM_OPERATE_SCOPES,
  ...CRM_SCOPE_KEYS.filter((k) => k !== "crm.*" && !(CRM_OPERATE_SCOPES as readonly string[]).includes(k)),
];
// ◂ CRM C1.10

// POS P2.13 ▸ ระบบขายหน้าร้าน (brief §2.1 · มติ 3 — ตรงตัว) — 3 ชุดซ้อนกันเป็นชั้น: read ⊂ operate ⊂ admin
//   read    → อ่านบิล/ใบเสร็จ/สินค้า/ช่องทาง/ออเดอร์ + รายงานขาย (ไม่เขียนอะไร)
//   operate → + ขาย (ราคาจากแคตตาล็อกเท่านั้น) · รับ/เตรียม/ส่งมอบออเดอร์ · ดูกะ/X-Z · ดูเครื่องขาย
//   admin   → + ยกเลิกบิล · คืนเงิน · ราคากำหนดเอง · ปฏิเสธ/ยกเลิกออเดอร์ · จัดการสินค้า/ราคา/ช่องทาง · ใบกำกับเต็มรูป · รายงานผิดปกติ
//   🔴 ไม่มีชุดไหนถือ pos.settings.* / pos.staff.manage / pos.stock.count / pos.shift.operate — งานตั้งค่า/PIN/กะ ต้องทำบนหน้าจอเท่านั้น
const POS_READ_SCOPES = ["pos.sale.read", "pos.report.view"] as const;
const POS_OPERATE_SCOPES = [...POS_READ_SCOPES, "pos.sale.create", "pos.order.accept", "pos.shift.manage", "pos.device.manage"] as const;
const POS_ADMIN_SCOPES = [
  ...POS_OPERATE_SCOPES,
  "pos.sale.void",
  "pos.sale.refund",
  "pos.sale.priceOverride",
  "pos.order.reject",
  "pos.product.manage",
  "pos.product.setPrice",
  "pos.channel.manage",
  "pos.taxinvoice.issue",
  "pos.report.anomaly",
  "pos.offline.sync", // POS P3.4 ▸ CD-8 → CD-P34b: ชุดที่ถือ pos.sale.create และไม่ทำให้ qc-pos-p3.4 RS4 (pos-operate ไม่มีคีย์นี้) แดง ◂
] as const;
// ◂ POS P2.13

// HR H4.8 ▸ งานบุคคล (brief H4.8 R1 · มติ Q1/O1) — คีย์ผูกระบบ HR เดียวเสมอ · ออกได้เฉพาะเจ้าของร้าน (hr/api/keys.ts)
//   hr-read          → รายชื่อพนักงาน (ไม่มีข้อมูลอ่อนไหว) · ตารางกะ/การมาทำงาน · ใบลา (ค่าปริยาย · ไม่มีเงินเดือน)
//   hr-leave         → + ยื่นใบลาแทนพนักงาน (รออนุมัติเสมอ) — hr.leave.decide มีไว้ให้ตรงกติกายื่นแทนของหน้าจอ ไม่มี op อนุมัติ
//   hr-payroll-read  → + สลิป/ประวัติ/รายงานเงินเดือน (เจ้าของร้านต้องติ๊กยินยอม "ข้อมูลเงินเดือนจะออกจากระบบ") ◂
const HR_READ_SCOPES = ["hr.employee.read", "hr.roster.read", "hr.leave.read"] as const; // HR H4.8 ◂
const HR_LEAVE_SCOPES = [...HR_READ_SCOPES, "hr.leave.request", "hr.leave.decide"] as const; // HR H4.8 ◂
const HR_PAYROLL_READ_SCOPES = [...HR_READ_SCOPES, "hr.payroll.read"] as const; // HR H4.8 ◂
// HRAPI-0 ▸ ชุดงานเขียน — 🔴 op ที่ "ตัดสินใบลา" ต้องใช้ hr.time.decide ห้ามใช้ hr.leave.decide (คีย์ hr-leave รุ่นเดิมถือ hr.leave.decide
//   ไว้แค่ยื่นใบลาแทน ⇒ ถ้าใช้คีย์นั้น คีย์เก่าทุกใบจะอนุมัติใบลาได้เอง) · งานเงินเดือน/ไฟล์ = เฉพาะ hr-payroll-manage (ยินยอม + มีวันหมดอายุ) ◂
const HR_OPERATE_SCOPES = [...HR_LEAVE_SCOPES, "hr.requests.read", "hr.roster.write", "hr.time.write", "hr.time.decide"] as const;
const HR_ADMIN_SCOPES = [...HR_OPERATE_SCOPES, "hr.settings.read", "hr.employee.write", "hr.settings.write"] as const;
const HR_PAYROLL_MANAGE_SCOPES = [...HR_PAYROLL_READ_SCOPES, "hr.payrun.read", "hr.files.read", "hr.payroll.write", "hr.payroll.pay"] as const;

//   รอบแก้ (F4): ข้อมูลอ่านชนิดใหม่ใช้ scope ใหม่ (hr.requests.read · hr.settings.read · hr.payrun.read) — ห้ามเติมเข้า hr-read / hr-leave / hr-payroll-read (คีย์ที่ออกไปแล้วจะอ่านได้มากขึ้นเงียบ ๆ) ◂

/**
 * ชุดสำเร็จรูป 5 ชุด — ซ้อนกันเป็นชั้น: read-only ⊂ issue-and-collect ⊂ accountant
 * `danger` แยกออกจาก accountant เสมอ (ยกเลิก/เปิดงวด/รวมผู้ติดต่อ = กู้คืนยาก ต้องตั้งใจติ๊กเอง)
 */
export const API_SCOPE_BUNDLES: readonly ApiScopeBundle[] = [
  {
    id: "read-only",
    label: "อ่านอย่างเดียว",
    summary: "Read documents, journals, tax and financial reports. No writes at all.",
    scopes: READ_ONLY_SCOPES,
  },
  {
    id: "issue-and-collect",
    label: "ออกเอกสารและรับเงิน",
    summary: "Everything in read-only plus creating/issuing documents, recording payments, managing contacts and products.",
    scopes: ISSUE_AND_COLLECT_SCOPES,
  },
  {
    id: "accountant",
    label: "งานบัญชีเต็มรูปแบบ",
    summary: "Everything in issue-and-collect plus journal adjustments, period close, chart of accounts, assets, cheques, bank accounts and reconciliation.",
    scopes: ACCOUNTANT_SCOPES,
  },
  {
    id: "danger",
    label: "การกระทำที่ย้อนกลับยาก",
    summary: "Irreversible operations: voiding documents and payments, reopening periods, un-marking WHT, merging contacts, writing assets off, approving documents.",
    scopes: [
      "account.doc.void",
      "account.doc.approve",
      "account.expense.approve",
      "account.payment.void",
      "account.period.reopen",
      "account.wht.unmark",
      "account.contact.merge",
      "account.cheque.void",
      "account.asset.writeoff",
    ],
  },
  {
    id: "settings",
    label: "ตั้งค่าและนำเข้าข้อมูล",
    summary: "Change accounting settings, approval ceilings and import data into the books.",
    // `account.approve.limit` (เพดานยอดอนุมัติ) เป็นค่าตั้ง ไม่ใช่การกระทำ — ไม่อยู่ในชุดใด (ดู NON_API_SCOPE_KEYS)
    scopes: ["account.settings.manage", "account.import"],
  },
  {
    id: "kanban-read",
    label: "บอร์ดงาน — อ่านอย่างเดียว",
    summary: "Read every board of the bound task board system: boards, columns, cards, comments and attachments. No writes at all.",
    scopes: KANBAN_READ_SCOPES,
  },
  {
    id: "kanban-edit",
    label: "บอร์ดงาน — ทำงานกับการ์ด",
    summary: "Everything in kanban-read plus creating and editing boards, columns, cards, labels, comments and attachments. Acts as EDITOR on every board.",
    scopes: KANBAN_EDIT_SCOPES,
  },
  {
    id: "kanban-admin",
    label: "บอร์ดงาน — ผู้ดูแล",
    summary: "Everything in kanban-edit plus board members, archiving boards and columns, templates and automation. Acts as ADMIN on every board.",
    scopes: KANBAN_ADMIN_SCOPES,
  },
  {
    id: "member-read",
    label: "สมาชิก — อ่านอย่างเดียว",
    summary:
      "Read the member system: members and their custom fields, tiers, points, loyalty cards, promotions, reviews and the acquisition report. Never sees sensitive member data, and writes nothing.",
    scopes: MEMBER_READ_SCOPES,
  },
  {
    id: "member-operate",
    label: "สมาชิก — งานหน้าร้าน",
    summary:
      "Everything in member-read plus the counter work: register and edit members, import them, stamp loyalty cards, hand out rewards, issue promotions, adjust points and reply to reviews. Still never sees sensitive member data.",
    scopes: MEMBER_OPERATE_SCOPES,
  },
  {
    id: "member-admin",
    label: "สมาชิก — ผู้ดูแล",
    summary:
      "Every member permission: settings and custom fields, privacy and PDPA, tiers and their rules, gift cards, erasing a member, and managing the member API keys. This is the only bundle that can see sensitive member data, and only as far as the shop's own policy allows.",
    scopes: MEMBER_ADMIN_SCOPES,
  },
  // CRM C1.10 ▸ ระบบ CRM — 3 ชุด (ดูหัวข้อ CRM ข้างบน)
  {
    id: "crm.readonly",
    label: "CRM — อ่านอย่างเดียว",
    summary:
      "Read the CRM system: contacts, companies, deals, pipelines, activities, custom object records and the reports of the whole system (read). Phone numbers and e-mail addresses come back masked, sensitive custom fields are never shown, and nothing can be written.",
    scopes: CRM_READONLY_SCOPES,
  },
  {
    id: "crm.operate",
    label: "CRM — งานของพนักงานขาย",
    summary:
      "Everything in crm.readonly plus the sales-rep work: create and edit contacts, companies and deals, move deals between stages, set deal lines, issue quotations, log and complete activities and write custom object records. No settings, no merging, no deleting deals, no export and no cross-team reassignment.",
    scopes: CRM_OPERATE_SCOPES,
  },
  {
    id: "crm.admin",
    label: "CRM — ผู้ดูแล",
    summary:
      "Every CRM permission: settings, sales teams, visibility, merging and archiving contacts and companies, deleting deals, exporting, reassigning deals across teams and managing the CRM API keys. Designing custom objects is still only possible from the settings screen.",
    scopes: CRM_ADMIN_SCOPES,
  },
  // ◂ CRM C1.10
  // POS P2.13 ▸ ระบบขายหน้าร้าน — 3 ชุด (ดูหัวข้อ POS ข้างบน)
  {
    id: "pos-read",
    label: "ขายหน้าร้าน — อ่านอย่างเดียว",
    summary: "Read the POS system: bills and receipts, products, sales channels, online orders and every sales report. Writes nothing.",
    scopes: POS_READ_SCOPES,
  },
  {
    id: "pos-operate",
    label: "ขายหน้าร้าน — งานหน้าเคาน์เตอร์",
    summary:
      "Everything in pos-read plus the counter work: sell at catalog prices, accept and progress online orders, mark items sold out, and read shifts (X/Z) and registered devices. No voids, refunds, custom prices or catalog changes. Reading shifts is not a manager approval: when the shop wants a manager to confirm PromptPay and card payments, API keys take CASH, TRANSFER and PLATFORM only.",
    scopes: POS_OPERATE_SCOPES,
  },
  {
    id: "pos-admin",
    label: "ขายหน้าร้าน — ผู้ดูแล",
    summary:
      "Everything in pos-operate plus voiding and refunding bills, custom and open prices, rejecting and cancelling orders, managing products, prices and sales channels, issuing full tax invoices and the anomaly report. Settings, staff PINs and shifts still need the app.",
    scopes: POS_ADMIN_SCOPES,
  },
  // ◂ POS P2.13
  // HR H4.8 ▸ งานบุคคล — 3 ชุด (ดูหัวข้อ HR ข้างบน) ◂
  {
    id: "hr-read",
    label: "งานบุคคล — อ่านอย่างเดียว",
    summary:
      "Read the HR system without pay data: the staff list (no national id, bank, address, phone or PIN), shifts, the published roster, attendance and leave (no leave reasons). Writes nothing.",
    scopes: HR_READ_SCOPES,
  },
  {
    id: "hr-leave",
    label: "งานบุคคล — อ่าน + ยื่นใบลาแทน",
    summary:
      "Everything in hr-read plus filing a leave request for an employee. A filed leave always waits for the shop's normal approval; nothing can be approved through the API.",
    scopes: HR_LEAVE_SCOPES,
  },
  {
    id: "hr-payroll-read",
    label: "งานบุคคล — อ่าน + ข้อมูลเงินเดือน",
    summary:
      "Everything in hr-read plus payslips, the yearly payslip history and the pay reports. Only the shop owner can issue it, after confirming that pay data will leave SHARK. Every pay read is audited.",
    scopes: HR_PAYROLL_READ_SCOPES,
  },
  // HRAPI-0 ▸ ชุดงานเขียนของงานบุคคล ◂
  {
    id: "hr-operate",
    label: "งานบุคคล — งานประจำวัน",
    summary:
      "Everything in hr-leave plus the day-to-day work: write the draft roster and file overtime for staff directly; time corrections, publishing and deciding leave, corrections, overtime and swaps are proposed and a person confirms. No pay data.",
    scopes: HR_OPERATE_SCOPES,
  },
  {
    id: "hr-admin",
    label: "งานบุคคล — ผู้ดูแล",
    summary: "Everything in hr-operate plus adding and editing employees and changing the HR settings; settings that decide pay and ending employment are proposed and a person confirms. No pay data.",
    scopes: HR_ADMIN_SCOPES,
  },
  {
    id: "hr-payroll-manage",
    label: "งานบุคคล — เงินเดือน (เสนอให้คนยืนยัน)",
    summary:
      "Everything in hr-payroll-read plus reading payroll runs, adjustments and statutory lists, downloading the bank files, filings and certificates that were already made, and proposing payroll work through the MCP / assistant tools. A payroll proposal does nothing until a person in the shop confirms it; a direct REST call is refused. Only the shop owner can issue it, after confirming that pay data will leave Lekha.",
    scopes: HR_PAYROLL_MANAGE_SCOPES,
  },
];

/** ชุดปริยายเมื่อสร้างคีย์จากหน้าบัญชี (เจ้าของเคาะ: ออกเอกสาร+รับเงิน · 365 วัน) */
export const DEFAULT_BUNDLE_ID: ApiScopeBundleId = "issue-and-collect";

/** อายุคีย์ปริยาย (วัน) — ใช้ทั้งตอนสร้างจากหน้าจอและตอนหมุนคีย์ที่ไม่มีวันหมดอายุ */
export const DEFAULT_KEY_TTL_DAYS = 365;

const BUNDLE_BY_ID = new Map<string, ApiScopeBundle>(API_SCOPE_BUNDLES.map((b) => [b.id, b]));

/** scope ของชุดหนึ่ง (ทุกตัวในทะเบียนต้องเป็น scope ที่ใช้ได้ — ข้อสอบ AK-7 ตรวจ) */
function usableScopes(bundle: ApiScopeBundle): string[] {
  return [...bundle.scopes];
}

/** แปลงรายชื่อชุด → scope รวม (ไม่ซ้ำ · เรียงตามลำดับที่พบ) · ชุดที่ไม่รู้จัก → โยน */
export function expandBundles(ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const bundle = BUNDLE_BY_ID.get(id);
    if (!bundle) throw new Error(`ไม่รู้จักชุดสิทธิ์ "${id}"`);
    for (const s of usableScopes(bundle)) if (!out.includes(s)) out.push(s);
  }
  return out;
}

/** ชุดไหนบ้างที่ scope ทั้งชุดอยู่ในรายการที่ให้มา (ใช้ทำป้ายบอกชุดในตารางคีย์) */
export function bundlesCovering(scopes: string[]): string[] {
  const have = new Set(scopes);
  return API_SCOPE_BUNDLES.filter((b) => {
    const need = usableScopes(b);
    return need.length > 0 && need.every((s) => have.has(s));
  }).map((b) => b.id);
}

/**
 * ป้ายไทยของ scope ชุดหนึ่ง — ใช้ในตารางคีย์ทั้งของหน้าบัญชีและหน้าแพลตฟอร์ม (ที่เดียว ห้ามพิมพ์ซ้ำ)
 * `[]` (คีย์รุ่นเดิมก่อน A1) → "อ่าน API กลาง (คีย์รุ่นเดิม)"
 * ชุด scope ตรงกับ bundle ใดพอดี (ไม่ขาดไม่เกิน) → ป้ายไทยของ bundle นั้น (เลือกตัวใหญ่สุดถ้าเท่ากันหลายตัว)
 * ไม่ตรงชุดไหนเป๊ะ → "กำหนดเอง (n สิทธิ์)"
 */
export function bundleLabelForScopes(scopes: readonly string[]): string {
  if (scopes.length === 0) return "อ่าน API กลาง (คีย์รุ่นเดิม)";
  const exact = bundlesCovering([...scopes])
    .map((id) => BUNDLE_BY_ID.get(id)!)
    .filter((b) => b.scopes.length === scopes.length)
    .sort((a, b) => b.scopes.length - a.scopes.length)[0];
  return exact ? exact.label : `กำหนดเอง (${scopes.length} สิทธิ์)`;
}
