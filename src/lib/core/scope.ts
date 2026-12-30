// ทะเบียน scope ของทุก Prisma model — ใช้โดย tenant/unit/system guard (db.ts)
//
// 🔴 กติกาเหล็ก: **fail-closed** — model ที่ไม่ได้ลงทะเบียน = `scopeOf()` โยน error
//    (ของเดิม `?? "global"` = ลืม register model ใหม่ → ไม่มี tenant filter → ข้อมูลข้ามร้านเงียบ ๆ)
//    + `assertRegistryComplete()` เช็คตอน boot ว่าทุก model ใน schema มีในทะเบียน
//    + fitness F1.1 เช็คตอน CI (แดงใน PR ไม่ใช่แดงบน prod)
//
// แกน (axis) — ต้องตรงกับฟิลด์จริงใน schema:
// - "global"   : ไม่ผูก tenant (Tenant, User, AuthToken, Session)
// - "platform" : ตาราง backoffice — เข้าผ่าน platformDb เท่านั้น
// - "tenant"   : มี tenantId → inject อัตโนมัติ
// - "unit"     : มี tenantId + unitId → inject + บังคับ unitId
// - "system"   : มี tenantId + systemId → inject + บังคับ systemId
//                **แกนจริงของ feature system** (systemId โผล่ 124 ครั้งใน schema)
//                ของเดิม guard ไม่รู้จักแกนนี้ → 11/15 โมดูลเลยเขียน where เอง = ข้าม guard
//
// หมายเหตุ: วันนี้ยังไม่มีโมดูลไหนเรียก tenantDb กับ model แกน "system"
// (ตรวจแล้ว: tenantDb ถูกใช้กับ model แกน unit เท่านั้น 24 ตัว — booking/hotel/ticket/restaurant)
// → การประกาศแกน system ตอนนี้ = เตรียมไว้ให้ Phase 3 port + ทำให้ทะเบียนพูดความจริง

export type ScopeAxis = "global" | "platform" | "tenant" | "unit" | "system";

export type ScopeDescriptor = {
  axis: ScopeAxis;
  /** ชื่อฟิลด์ systemId — ส่วนใหญ่ "systemId" แต่ Customer ใช้ "memberSystemId" */
  systemField?: string;
  /** เหตุผลที่ไม่ผูก tenant — บังคับเขียนเมื่อ axis = global/platform (กันใส่ global มั่ว) */
  why?: string;
};

const g = (why: string): ScopeDescriptor => ({ axis: "global", why });
const tenant: ScopeDescriptor = { axis: "tenant" };
const unit: ScopeDescriptor = { axis: "unit" };
const sys = (systemField = "systemId"): ScopeDescriptor => ({ axis: "system", systemField });

// core models (Stage A) — FROZEN
const CORE_SCOPES: Record<string, ScopeDescriptor> = {
  Tenant: g("ตัว tenant เอง"),
  User: g("ตัวตนเดียวข้าม tenant ได้ — auth ต้อง query ด้วย email/id ข้ามร้าน"),
  AuthToken: g("ใช้ตอนยังไม่รู้ว่า tenant ไหน (ขั้น login)"),
  Session: g("ผูก user ไม่ผูก tenant — 1 session สลับ tenant ได้"),
  PushDevice: g("ผูก user (mobile push) — tenantId เป็นแค่ hint กิจการ active ตอนลงทะเบียน"),
  Membership: g("auth ต้อง list membership ทุก tenant ของ user (tenant switcher) — ตรวจสิทธิ์ผ่าน can() ไม่ใช่ row filter"),
  PlatformUser: { axis: "platform", why: "backoffice — เข้าผ่าน platformDb เท่านั้น" },
  BusinessUnit: tenant,
  AuditLog: tenant,
};

// module scopes — Stage B/C
const MODULE_SCOPES: Record<string, ScopeDescriptor> = {
  // POS P1.9 — กะ/ลิ้นชัก (ผู้เขียนเดียว = pos/shift.ts · ทุกคำสั่งกรอง tenantId + unitId)
  //   วางไว้หัวทะเบียน: ตัวตรวจสถิตของ qc-pos-p1.9 ตัดคอมเมนต์ด้วย regex ที่กิน "/m/" + ดาว ในคอมเมนต์ M2.9 ข้างล่างไปถึงท้ายไฟล์
  PosShift: sys(),
  PosCashMovement: unit,
  PosShiftCounter: unit,
  // POS P1.9b — นับย้อนหลังกะที่บังคับปิด (ผู้เขียนเดียว = pos/shift.ts recountShift · มี systemId ของระบบ POS)
  PosShiftRecount: sys(),
  // POS P1.14 — ตรวจนับสต็อกจากหน้าขาย (ผู้เขียนเดียว = pos/stock-count.ts · ทุกคำสั่งกรอง tenantId (+ systemId/unitId ของรอบ))
  PosStockCount: sys(),
  PosStockCountLine: tenant,
  // POS P1.8 — เลขใบคืนเงิน (CN) ต่อสาขา/ชนิด/เดือน (ผู้เขียนเดียว = pos/refund.ts) · วางหัวทะเบียนด้วยเหตุผลเดียวกับ PosShift
  PosDocCounter: unit,
  // POS P2.9b ▸ มัดจำเป็นวิธีชำระ (ผู้เขียน = pos/deposit.ts + service.createSale) — รายการไม่มี systemId/unitId ⇒ tenant · วางหัวทะเบียนด้วยเหตุผลเดียวกับ PosShift ◂
  PosDeposit: sys(),
  PosDepositTxn: tenant,
  // POS P2.10 ▸ จอลูกค้า (ผู้เขียนเดียว = pos/display.ts · ทุกคำสั่งกรอง tenantId + systemId + unitId · อ่านไม่มี session ด้วย tokenHash) ◂
  PosCustomerDisplay: sys(),
  // POS P3.5 ▸ R7 สมุดค่าคอมฯ พนักงานขาย (ผู้เขียนเดียว = pos/staff-commission.ts · ทุกคำสั่งกรอง tenantId (+ systemId/saleId/userId)) ◂
  PosStaffCommission: sys(),
  PosStockCountEntry: tenant,
  // POS P1.10 — ทะเบียนเครื่องขาย (ผู้เขียนเดียว = pos/device.ts · ทุกคำสั่งกรอง tenantId + unitId (+ systemId ของ POS))
  PosDevice: sys(),
  // POS P1.11 — ใบเสร็จออนไลน์: แจ้งปัญหาบิล (ผู้เขียน = pos/receipt-issue.ts + kanbanCardId จาก pos-receipt-bridges.ts) ·
  //   คำขอใบกำกับเต็มรูป (ผู้เขียน = pos/receipt-tax-request.ts · P1.13 ออกเอกสาร) — ทุกคำสั่งกรอง tenantId + saleId (+ unitId ของบิล)
  PosReceiptIssue: unit,
  PosTaxInvoiceRequest: unit,
  // POS P1.13 — ผู้ซื้อที่จำไว้ต่อสมาชิก (ผู้เขียนเดียว = pos/tax-invoice.ts · กรอง tenantId + customerId · ไม่มีแกนสาขา/ระบบ)
  PosBuyerProfile: tenant,
  // POS P1.7 — ใบขอรับเงิน PromptPay/Beam (ผู้เขียนเดียว = pos/payment-intent.ts · ทุกคำสั่งกรอง tenantId + unitId (+ systemId ของ POS))
  PosPaymentIntent: sys(),
  // POS P1.15 ▸ PIN พนักงานต่อสาขา (ผู้เขียนเดียว pos/staff-pin.ts) · snapshot คำขออนุมัติ POS (ผู้เขียนเดียว pos/pos-approval.ts) ◂
  PosStaffPin: unit,
  PosApprovalPayload: tenant,
  // POS P2.1 ▸ ช่องทางขายต่อสาขา (ผู้เขียนเดียว = pos/channel.ts · ทุกคำสั่งกรอง tenantId + systemId + unitId) ◂
  SalesChannel: sys(),
  // POS P2.2 ▸ ราคาตามช่องทาง/สาขา (ผู้เขียนเดียว pos/catalog.ts) · กติการาคา happy hour/โปร (ผู้เขียนเดียว pos/price-rule.ts) · กรอง tenantId + systemId ◂
  PosProductChannelPrice: sys(),
  PosPriceRule: sys(),
  // POS P2.8 ▸ ออเดอร์ทุกช่องทาง (ผู้เขียนเดียว = pos/order.ts · ทุกคำสั่งกรอง tenantId + systemId (+ unitId ในโค้ด) · บรรทัด/บันทึกมี systemId ของตัวเอง) ◂
  PosOrder: sys(),
  PosOrderLine: sys(),
  PosOrderEvent: sys(),
  PosOrderLink: sys(), // POS P2.7 ▸ ลิงก์สั่งล่วงหน้าต่อสาขา (/q/<token>) ◂
  // POS P3.4 ▸ ออฟไลน์: รายการที่เครื่องส่งซิงก์ (มี systemId ของ POS) · snapshot ราคาต่อเครื่อง (tenantId + unitId · CD-2) — ผู้เขียนเดียว pos/offline-sync.ts ◂
  PosOfflineSale: sys(),
  PosOfflineSnapshot: unit,
  // POS P3.6 ▸ บัญชีเครดิตลูกค้าองค์กร (ผู้เขียนเดียว pos/credit.ts · กรอง tenantId + systemId ของ POS) ◂
  PosCreditAccount: sys(),
  // POS P3-SKEL ▸ โครงเชื่อมภายนอก (มติ §10): creds แพลตฟอร์ม/ผู้ให้บริการ (ผู้เขียนเดียว pos/integration-creds.ts) · สลิปโอน (pos/payment-slip.ts) ·
  //   ตัวช่วยพิมพ์ LAN + งานพิมพ์ (pos/print-relay.ts) — ทุกตารางมี tenantId + systemId + unitId · ทุกคำสั่งกรอง tenantId (+ systemId/unitId ในโค้ด)
  PosIntegrationCredential: sys(),
  PosPaymentSlip: sys(),
  PosPrintAgent: sys(),
  PosPrintJob: sys(),
  // ◂ POS P3-SKEL
  // POS P2.6 ▸ 86/ของหมด: ใคร/เมื่อไร/จากไหน ต่อสินค้าต่อสาขา (ผู้เขียน pos/catalog.ts + catalog-legacy.ts · กรอง tenantId + systemId/unitId ในโค้ด) ◂
  PosAvailabilityMark: sys(),
  // Outbox (kernel — side effects post-commit · WO-0002)
  OutboxEvent: tenant,
  // Party (WO 3.1) — ตัวตนกลางระดับ tenant ข้ามทุกระบบ (ตรงข้าม AccountContact ที่ scope ต่อ systemId)
  Party: tenant,
  PartyMergeCandidate: tenant,
  // Business DNA (M3 — WO-0005)
  DnaProfile: tenant,
  DnaBlueprint: tenant,
  // CRM (ระบบ 19 — WO-0009)
  CrmContact: sys(),
  CrmPipeline: sys(),
  CrmStage: sys(),
  CrmDeal: sys(),
  CrmActivity: sys(),
  // ── CRM v2 (crm_v2_a · ใบ C1.1 · พิมพ์เขียว 20-crm-v2 §4.3) — ตารางที่มี systemId ของระบบ CRM = sys()
  //    ตารางลูก (แขวนกับแม่ · มี tenantId ของตัวเอง แบบ ShopOrderLine) = tenant
  CrmCompany: sys(),
  CrmCompanyContact: tenant, // ลูกของบริษัท — query ผ่าน companyId/contactId + tenantId
  CrmDealContact: tenant, // ลูกของดีล
  CrmDealLine: tenant, // ลูกของดีล
  CrmDealStageHistory: tenant, // ลูกของดีล
  CrmLostReason: sys(),
  CrmVisibilityPolicy: sys(),
  CrmFileLink: sys(),
  CrmContactConsent: sys(),
  CustomObject: sys(),
  CustomRecord: sys(),
  CustomRecordValue: tenant, // ค่าของรายการ/ผู้ติดต่อ/บริษัท/ดีล (recordType) — แบบ MemberFieldValue
  CustomRecordValueHistory: tenant,
  // ── CRM v2 (crm_v2_b · ใบ C2.0 · พิมพ์เขียว §4.3 + §15) — มี systemId ของระบบ CRM = sys() · ตารางลูก = tenant
  CrmScoreRule: sys(),
  CrmScoreLog: tenant, // ลูกของผู้ติดต่อ
  CrmAssignmentRule: sys(),
  CrmSequence: sys(),
  CrmSequenceStep: tenant, // ลูกของ sequence
  CrmSequenceEnrollment: tenant, // ลูกของ sequence (cron runDue กวาดข้ามระบบ · tenantId ของตัวเอง)
  CrmEmailMessage: sys(),
  CrmEmailEvent: tenant, // ลูกของอีเมล
  CrmEmailTemplate: sys(),
  CrmEmailUserSetting: sys(),
  CrmMailProvider: sys(),
  EmailDomain: tenant, // โดเมนผู้ส่งระดับร้าน (ไม่ผูกระบบ)
  CrmTrackedLink: sys(),
  CrmTrackedClick: tenant, // ลูกของลิงก์
  CrmWebSession: sys(),
  CrmWebEvent: tenant, // ลูกของ session
  CrmDealPayment: sys(),
  CrmUserPref: sys(),
  CrmImportJob: sys(),
  // ── CRM v2 (crm_v2_c · ใบ C3.0 · พิมพ์เขียว §4.3 ทีมขาย/portal + §15) — มี systemId ของระบบ CRM = sys()
  CrmQuota: sys(),
  CrmCommissionRule: sys(),
  CrmCommission: sys(),
  CrmPortalAccess: sys(),
  CrmPortalRequest: sys(),
  // R-C.5: ตารางพี่น้องของ CustomerSession — ค้นด้วย tokenHash ก่อนรู้ระบบ · ระบบ CRM อยู่ใน crmSystemId (ไม่ใช่คอลัมน์ scope)
  PortalSession: tenant,
  // ทีม (core · ของกลางทั้งแอป) — ไม่ผูกระบบ
  Team: tenant,
  TeamMember: tenant,
  // Inventory (ระบบ 18 — WO-0011)
  InvItem: sys(),
  InvCategory: sys(),
  InvSettings: sys(),
  InvItemImage: sys(),
  InvMovement: sys(),
  InvLocation: sys(),
  InvLocationStock: sys(),
  InvLot: sys(),
  // HR (ระบบ 17 — WO-0012)
  HrEmployee: sys(),
  HrAttendance: sys(),
  HrLeave: sys(),
  HrWorkSchedule: sys(),
  HrEmployeeDoc: sys(),
  HrEmployeeUnit: sys(), // HR H1.1 ▸ ยืมตัวไปสาขาอื่น (มี systemId ของระบบ HR) ◂
  // HR H1.2 ▸ เวลาและการลา — ทุกตารางมี systemId ของระบบ HR ◂
  HrShift: sys(),
  HrRosterEntry: sys(),
  HrClockSite: sys(), // HR H2.4 ▸ จุดลงเวลาด้วยมือถือต่อสาขา ◂
  HrAttendanceDay: sys(), // HR H2.5 ▸ ผลตัดสินรายวัน (snapshot) ◂
  HrAttendanceAlert: sys(), // HR H2.5 ▸ การเตือนยังไม่เข้างาน/ไม่มา ◂
  HrShiftSwapRequest: sys(),
  HrTimeCorrection: sys(),
  HrOtRequest: sys(),
  HrLeavePolicy: sys(),
  HrLeaveBalanceTxn: sys(),
  HrHoliday: sys(),
  // HR H1.3 ▸ นาทีทำงาน · บันทึก/ประเมิน · งานรับเข้า-ออก — มี systemId ของระบบ HR ◂
  HrWorkEntry: sys(),
  HrWorkDay: sys(), // HR H3.1 ▸ หัววันทำงาน (snapshot ต่องวด) ◂
  HrReviewNote: sys(),
  HrOnboardingTask: sys(),
  Page: unit,
  PageWidget: tenant,
  PageMember: tenant,
  // Marketing (ระบบ 20 — WO-0013)
  MktCampaign: sys(),
  MktRecipient: sys(),
  // M3.2 — สถิติต่อ variant ของแคมเปญ (อยู่ในระบบ MARKETING เดียวกับตัวแคมเปญ)
  CampaignVariantStat: sys(),
  // AI Layer (WO-0014) — ผู้ช่วยผูกกิจการ ไม่ผูก system
  AiConversation: tenant,
  AiMessage: tenant,
  AiUsage: tenant,
  AiUsageWindow: tenant,
  // กระเป๋าเครดิต AI (prepaid) — แถว tenantId="__platform__" = บัญชีกลางของแพลตฟอร์ม
  // (เข้าผ่าน prisma ตรงใน lib/ai/credit.ts เท่านั้น ไม่ผ่าน tenantDb)
  AiSettings: tenant,
  AiCreditWallet: tenant,
  AiCreditTxn: tenant,
  AiProposal: tenant,
  AiTrainingSample: tenant,
  AiMemory: tenant,
  AiPlan: tenant,
  AiScheduledTask: tenant,
  AiFeedback: tenant,
  LekhaAiShop: tenant,
  LekhaAiConsent: tenant,
  LekhaAiTask: tenant,
  AiPromptTweak: { axis: "platform", why: "ปรับ prompt AI ระดับแพลตฟอร์ม (ทุกร้าน) — เข้าผ่าน src/lib/platform เท่านั้น" }, // Phase 3.5 — ข้อเสนอการกระทำ (WO-0020)
  // เลขา AI (SECRETARY S1.1 · prisma/schema/secretary.prisma · RESOLUTIONS §B.1) — แกน tenant ทุกตัวมี tenantId
  AiRoom: tenant,
  AiRoomMember: tenant,
  AiRoomJob: tenant,
  AiSystemAccess: tenant,
  AiApprovalRule: tenant,
  AiActionLog: tenant,
  AiJobCounter: tenant,
  AiLesson: tenant,
  StaffInvite: tenant, // R-K11 คำเชิญพนักงาน — ยังไม่มี Membership จนกว่าจะรับ
  ChatRoutingRule: tenant,
  ChatShift: tenant,
  ChatConversationHelper: tenant,
  // เลขา AI แกน global (ผูก user ไม่ผูกร้าน · แบบ PushDevice)
  AiSecretary: g("บุคลิกเลขาของ \"คน\" (1 แถว/user) ใช้ข้ามทุกร้านที่เป็นสมาชิก — ไม่มี tenantId"),
  UserPhone: g("เบอร์ของ user (แทน User.phone · core FROZEN) — login ด้วยเบอร์ต้องหาก่อนรู้ร้าน"),
  PhoneOtp: g("OTP SMS ขั้น login — สร้างก่อนรู้ว่า user/ร้านไหน (แบบ AuthToken)"),
  AiNotifyPref: g("การตั้งค่าแจ้งเตือนต่อคน — tenantId null = ทุกร้าน · push ห้องเลขาไม่กรองร้าน (R-K20)"),
  // CAL1.1 ▸ ปฏิทินส่วนตัวของเลขา (docs/modules/32-secretary-calendar.md §2.3) — CalItem/CalPref ผูกร้าน (purge ลบ · export ร้านยกเว้น R-CAL-33) ◂
  CalItem: tenant,
  CalPref: tenant,
  CalShopPolicy: tenant, // calendar_c ▸ นโยบายปฏิทินของร้าน (ส่งนัดลูกค้าเข้า Google ส่วนตัว) ◂
  // B27 แชททีม (prisma/schema/team_chat.prisma · ผู้เขียนเดียว src/lib/team-chat/service.ts) — ทุกคำสั่งกรอง tenantId + สมาชิกห้อง ◂
  TeamThread: tenant,
  TeamThreadMember: tenant,
  TeamMessage: tenant,
  CalRoomCard: tenant, // calendar_b ▸ การ์ด agenda ในห้องเลขา (ส่วนตัว · review b B1) ◂
  CalLink: g("ปฏิทิน Google ของ \"คน\" (1 แถว/user/provider) ใช้ข้ามทุกร้าน — ส่วนตัว M4"),
  CalExternalEvent: g("แคชอีเวนต์ Google ของคน — ผูก CalLink ไม่ผูกร้าน"),
  // Q8 ▸ เผื่อเวลาเดินทาง (สัญญา 32 §16) — ส่วนตัวต่อ (ผู้ใช้, ร้าน) · export ร้านยกเว้น (PERSONAL_MODELS) ◂
  CalTravelRule: tenant,
  CalTravelDismissal: tenant,
  // Observability (WO-0041) — logger กลางเขียน · backoffice อ่าน (ข้ามร้านโดยเจตนา)
  OpsEvent: { axis: "platform", why: "ops log ข้ามร้าน — เขียนผ่าน core/ops.ts อ่านทาง backoffice" },
  OpsAlertState: { axis: "platform", why: "สถานะ throttle alert — ไม่ใช่ข้อมูลร้าน" },
  // Backoffice (WO-0019) — แยกจากร้านโดยสิ้นเชิง เข้าผ่าน src/lib/platform เท่านั้น
  PlatformAuthToken: { axis: "platform", why: "backoffice auth — tenantDb ห้ามแตะ" },
  PlatformSession: { axis: "platform", why: "backoffice session — tenantDb ห้ามแตะ" },
  // Support Desk (WO-0021) — ฝั่งร้าน tenant-scoped · ฝั่ง platform อ่านข้ามร้านผ่าน src/lib/platform
  SupportCase: tenant,
  SupportMessage: tenant,
  SupportStageEvent: tenant, // help-cases: ประวัติขั้นของเคส
  PlatformAuditLog: { axis: "platform", why: "audit การกระทำฝั่งแพลตฟอร์ม — tenantDb ห้ามแตะ" },
  TenantDeletionLog: { axis: "platform", why: "ACC T4.5: log การลบร้าน ต้องอยู่ต่อหลังร้านถูกลบ (ไม่อยู่ในชุดที่ purge กวาด) — เขียนผ่าน platform/pdpa.ts" },
  // การเงิน (WO-0023) + storage (WO-0024)
  PaymentProfile: tenant,
  PlatformInvoice: tenant, // ร้านอ่านของตัวเอง · backoffice เขียนผ่าน src/lib/platform (prisma ตรง)
  FileAsset: tenant,
  // Automation (WO-0026)
  AutomationRule: tenant,
  AutomationRun: tenant,
  AppNotification: tenant,
  // ประกาศระบบ (WO-0031) — ประกาศเป็น global (ทุกร้านอ่านฉบับ published) · dismiss ต่อร้าน
  PlatformAnnouncement: g("ประกาศถึงทุกร้าน — เขียนได้เฉพาะ backoffice (src/lib/platform)"),
  AnnouncementDismiss: tenant,
  // Approval Engine (WO-0049) — กติกากลางใช้ข้ามระบบย่อยในร้าน
  ApprovalPolicy: tenant,
  ApprovalStep: tenant,
  ApprovalRequest: tenant,
  ApprovalDecision: tenant,
  // Payroll (WO-0036)
  HrSalaryProfile: sys(),
  HrPayrollRun: sys(),
  HrPayrollItem: sys(),
  HrPayAdjustment: sys(),
  HrStockCharge: sys(), // HR H4.6 ▸ เบิกของ/ค่าเสียหาย → รายการหักที่รออนุมัติ ◂
  HrAttendanceDeduction: sys(), // HR H3.2 ▸ หัวรายการหักสาย/ขาดงาน (ภาพนิ่งที่มา) ◂
  // HR H3.5 ▸ ไฟล์โอนเงินเดือน: บัญชีต้นทาง (1 แถว/ระบบ) · ชุดคอลัมน์ของร้าน · ใบกำกับไฟล์ (ไม่มีไบต์) ◂
  HrBankProfile: sys(),
  HrBankExportPreset: sys(),
  HrBankFile: sys(),
  // HR H3.6 ▸ แบบยื่นภาษี/ประกันสังคม: ข้อมูลผู้จ่ายเงิน (1 แถว/ระบบ) · ชื่อ/ที่อยู่แยกช่องของพนักงาน · ใบกำกับไฟล์ (ไม่มีไบต์) · หนังสือรับรอง 50 ทวิ ◂
  HrFilingProfile: sys(),
  HrFilingPerson: sys(),
  HrFilingFile: sys(),
  HrTaxCertificate: sys(),
  HrSalaryCertificate: sys(), // HR H3.8 ▸ หนังสือรับรองเงินเดือน (คำขอ + ใบที่ออก) ◂
  HrEmployeeRegister: sys(), // HR H3.9 ▸ ทะเบียนลูกจ้าง: สัญชาติ · ประโยชน์ตอบแทนอย่างอื่น (ม.113) ◂
  HrLineLink: sys(), // HR H4.5 ▸ การผูก LINE ของพนักงาน (id/สถานะ) ◂
  HrNotice: sys(), // HR H4.5 ▸ แจ้งเตือนพนักงาน (ในแอป + สถานะส่ง LINE) ◂
  HrPayrollOpeningYtd: sys(), // HR H3.4-YTD ▸ ยอดยกมาต้นปี (ก่อนใช้ระบบ) ต่อพนักงานต่อปีภาษี ◂
  // HR H1.3 ▸ ตารางกฎหมายเงินเดือนกลางของทั้ง SHARK (ไม่มี tenantId/systemId) ◂
  HrLawTable: g("กฎหมายแรงงาน/ภาษีระดับประเทศ — SHARK ดูแล ร้านอ่านอย่างเดียว · เขียนผ่านสคริปต์/หลังบ้านเท่านั้น"),
  // Subscription (WO-0027) + Procurement (WO-0028)
  MemberPlan: sys(),
  MemberSubscription: sys(),
  Supplier: sys(),
  PurchaseOrder: sys(),
  PoLine: tenant, // ลูกของ PO — query ผ่าน poId + tenantId
  // Clinic (WO-0052)
  PatientRecord: unit,
  ClinicVisit: unit,
  ClinicAppointment: unit, // คำขอนัด public (WO clinic public)
  // School (WO-0051) + Delivery (WO-0060)
  SchoolCourse: unit,
  SchoolClass: unit,
  SchoolEnrollment: unit,
  SchoolAttendance: tenant, // ลูกของ enrollment — query ผ่าน enrollmentId + tenantId
  Shipment: unit,
  // Dashboard builder (WO-0056) + Marketplace (WO-0063)
  TenantDashboard: tenant,
  TenantInstall: tenant,
  // White label (WO-0064) + ธีมกิจการ (B1)
  TenantBranding: tenant,
  // "แจ้งปัญหาการใช้งาน" (B1 · T8) — เรื่องที่ผู้ใช้ของร้านแจ้งเข้ามา
  IssueReport: tenant,
  // Rental (WO-0050)
  RentalAsset: unit,
  RentalBooking: unit,
  // Report builder (WO-0055)
  ReportDef: tenant,
  // คลังความรู้ (WO-0073)
  KbArticle: tenant,
  // Public API (WO-0061) + Webhooks ขาออก (WO-0062)
  ApiKey: tenant,
  ApiIdempotency: tenant, // กันคำสั่งซ้ำของ REST บัญชี (WO A1) — คิวรีด้วย keyId+idemKey ภายใต้ tenant
  McpCallLog: tenant, // Leka MCP (19 ธ.ค.) ▸ บันทึกการเรียกเครื่องมือผ่าน MCP — ผู้เขียนเดียว src/lib/mcp/call-log.ts (tenantDb) ◂
  // Leka MCP phase 2 (20 ธ.ค.) ▸ OAuth ให้คนเชื่อมผู้ช่วยภายนอก — ผู้เขียนเดียว src/lib/oauth/* ◂
  McpOAuthClient: g("ลูกข่าย OAuth (DCR/CIMD) ใช้ได้หลายร้าน — สิทธิ์อยู่ที่ McpOAuthGrant ซึ่งผูกร้าน"),
  McpOAuthCode: g("ค้นด้วย hash ตอนแลกโทเคน (ยังไม่รู้ร้าน) — แถวมี tenantId และผู้แลกต้องถือ verifier ของ PKCE"),
  McpOAuthGrant: tenant,
  McpOAuthToken: g("ค้นด้วย hash ตอนรับคำขอ (ยังไม่รู้ร้าน) — แถวพา tenantId/grantId ไปตรวจการเชื่อมของร้านต่อ"),
  WebhookEndpoint: tenant,
  WebhookDelivery: tenant,
  // Form builder (WO-0054)
  FormDef: tenant,
  FormSubmission: tenant,
  // E-commerce (WO-0053)
  ShopProduct: unit,
  ShopOrder: unit,
  ShopOrderLine: tenant, // ลูกของ order — query ผ่าน orderId + tenantId (แบบ PoLine)
  // System instances (ทะเบียนระบบ — เป็น tenant-scoped เพราะ list ทั้งร้าน)
  AppSystem: tenant,
  AppSystemUnit: tenant, // ตารางเชื่อม system↔unit — query ด้วย unitId/tenantId ไม่ใช่ scope ใต้ system
  // Member — ⚠️ ใช้ชื่อฟิลด์ memberSystemId ไม่ใช่ systemId
  Customer: sys("memberSystemId"),
  MemberTierConfig: tenant, // เกณฑ์ระดับสมาชิกของร้าน (เจ้าของกำหนดเอง)
  MemberActivity: tenant,
  // ── ระบบสมาชิก v2 (M1.1) — 18 ตารางใหม่ ──
  // กติกาเลือกแกน: ตารางที่มี `systemId` ของระบบ MEMBER (ตั้งค่าต่อระบบ) = sys()
  //   ตารางที่แขวนกับ "ตัวลูกค้า" (customerId) = tenant — เพราะ 1 ลูกค้าอยู่ระบบเดียวอยู่แล้ว
  //   (Customer.memberSystemId เป็นตัวคุม) และหน้ารวม/PDPA ต้องกวาดข้ามระบบภายในร้านเดียวกัน
  MemberSection: sys(),
  MemberField: sys(),
  MemberFieldValue: tenant,
  MemberFieldValueHistory: tenant,
  MemberAddress: tenant,
  MemberConsent: tenant,
  MemberPrivacyPolicy: sys(),
  MemberSensitivePolicy: sys(),
  MemberAccessLog: tenant,
  MemberPrivacyRequest: tenant,
  MemberSavedView: sys(),
  MemberTag: sys(),
  MemberSegment: sys(), // M3.1 — กลุ่มลูกค้าเป็นของ "ระบบสมาชิก" หนึ่งระบบ (เงื่อนไขอ้างฟิลด์/ระดับของระบบนั้น)
  MemberChannelIdentity: tenant, // ค้นด้วย (tenantId, channel, externalId) — ขาเข้ายังไม่รู้ระบบ
  // M3.2 — เครื่องของลูกค้าที่รับ push (ค้นด้วย token ตอนแอปลงทะเบียน ซึ่งยังไม่รู้ระบบสมาชิก)
  MemberPushDevice: tenant,
  // M3.5 (`member_v2_h3`) — แนะนำเพื่อน: ตั้งค่า 1 แถว/ระบบสมาชิก = sys() · การแนะนำแขวนกับตัวลูกค้า
  //   (ค้นด้วย refereeCustomerId ตอน consumer member.created/pos.sale.paid ซึ่งมีแค่ tenant) = tenant
  ReferralProgram: sys(),
  Referral: tenant,
  // M3.4 (`member_v2_h`) — รีวิวเป็นของ "ระบบสมาชิก" หนึ่งระบบ (คะแนนร้าน/ตั้งค่ารีวิวต่อระบบ)
  //   ขา LIFF ค้นด้วย requestTokenHash ก่อนรู้ร้าน — ทำผ่าน member/db (prisma) แล้วยึด tenant/system จากแถวเอง
  MemberReview: sys(),
  // M3.6 — บันทึกส่ง/คิวการแจ้งเตือน แขวนกับ "ตัวลูกค้า" (customerId) เหมือน MemberConsent/MemberAccessLog
  //   ไม่ใช้ sys() แม้มีคอลัมน์ systemId เพราะหน้ารวม/PDPA ต้องกวาดข้ามระบบภายในร้านเดียวกันได้
  MemberNotification: tenant,
  // M2.9 — ตัวตนของ "ลูกค้า" ฝั่ง `/m/*` (คนละตารางกับ Session ของพนักงาน)
  //   แกน tenant: ค้นด้วย tokenHash/otpId ก่อนรู้ว่าเป็นระบบสมาชิกไหน (Customer.memberSystemId เป็นตัวคุมต่อ)
  CustomerSession: tenant,
  CustomerOtp: tenant,
  AcquisitionLink: sys(),
  MemberAttribution: tenant,
  MemberTierDef: sys(),
  MemberTierBenefit: tenant, // ลูกของ TierDef — query ผ่าน tierDefId + tenantId
  MemberTierHistory: tenant,
  // Reward
  Reward: sys(),
  RewardRedemption: sys(),
  // Point
  PointSettings: tenant,
  PointLedger: sys(),
  PointBalance: sys(),
  // แต้ม v2 (M2.1) — กฎ/ล็อตผูกกับ "ระบบแต้ม" · การโอนผูกกับตัวลูกค้า (คู่โอนอยู่ร้านเดียวกันเสมอ)
  PointRule: sys(),
  PointLot: sys(),
  PointTransfer: tenant,
  // M2.2 — คำขอปรับแต้มมือที่รอสายอนุมัติ ผูกกับ "ระบบแต้ม" เหมือน PointRule/PointLot
  PointAdjustRequest: sys(),
  // บัตรกำนัล (M2.6) — บัตร/ตั้งค่าผูกกับ "ระบบสมาชิก" · รายการบนบัตรผูกกับตัวบัตร (query ผ่าน giftCardId + tenantId)
  GiftCard: sys(),
  GiftCardSettings: sys(),
  GiftCardTxn: tenant,
  // voucher (M2.5) — เทมเพลต/ใบ/คำขอออกเป็นชุด ผูกกับ "ระบบสมาชิก" ทั้งหมด
  //   (ใบผูก systemId ตรง ๆ ไม่ผ่าน templateId เพราะใบ adhoc ไม่มีเทมเพลต)
  VoucherTemplate: sys(),
  Voucher: sys(),
  VoucherIssueBatch: sys(),
  // สแตมป์การ์ด (M2.3) — ตัวใบผูกกับ "ระบบสมาชิก" · ใบของลูกค้า/เหตุการณ์ผูกกับตัวใบ (query ผ่าน cardId/progressId + tenantId)
  StampCard: sys(),
  StampCardProgress: tenant,
  StampEvent: tenant,
  // POS
  PosSale: sys(),
  PosSaleLine: unit,
  PosSaleLineOption: tenant, // POS P1.2 — ตัวเลือกบนบรรทัดบิล (สำเนา ณ เวลาขาย)
  PosPayment: unit,
  PosReceiptCounter: unit,
  // POS P1.1a — แคตตาล็อกเดียว (ผู้เขียนเดียว = pos/catalog.ts) · ลูกของ PosProduct มี tenantId ของตัวเอง
  PosProduct: sys(),
  PosCategory: sys(),
  PosProductOptionGroup: tenant,
  RecipeLine: tenant,
  PosRecipeChoiceLine: tenant, // POS P2.3 ▸ ส่วนต่างสูตรต่อตัวเลือก (ลูกของ PosProduct · ผู้เขียนเดียว = pos/catalog.ts) ◂
  // POS P1.5 — บิลที่พัก (ผู้เขียนเดียว = pos/held-cart.ts · ทุกคำสั่งกรอง tenantId + systemId + unitId)
  PosHeldCart: sys(),
  // POS P2.5 ▸ แผนแยกบิลของโต๊ะ (ผู้เขียน = pos/table-split.ts · register.ts จ่ายใบ · table.ts ตัวรับ void) — ใบ/บรรทัดไม่มี systemId/unitId ⇒ tenant (มติ 11.3) ◂
  PosTableSplit: sys(),
  PosTableSplitPart: tenant,
  PosTableSplitLine: tenant,
  // Booking
  BookingService: unit,
  BookingStaff: unit,
  BookingStaffHours: unit,
  BookingStaffService: unit, // SVC B.0 — ช่าง × บริการ
  SvcResource: unit, // SVC B.0 — ทรัพยากร (เก้าอี้/เตียง/ห้อง)
  SvcResourceBlock: unit, // SVC B.13 — ช่วงปิดซ่อมของทรัพยากร (migration svc_b13)
  BookingWaitlist: unit, // SVC B.17 — waitlist "แจ้งฉันถ้ามีคนยกเลิก" (migration svc_b17 · ไม่มีชื่อ/เบอร์)
  BookingHours: unit,
  BookingClosure: unit,
  Appointment: unit,
  // Coupon
  Coupon: sys(),
  CouponRedemption: sys(),
  // Meeting
  MeetingChannel: sys(),
  MeetingChannelMember: sys(),
  MeetingMessage: sys(),
  // Kanban
  KanbanBoard: sys(),
  KanbanColumn: sys(),
  KanbanCard: sys(),
  KanbanLabel: sys(),
  // ตาราง join ของ Kanban (K1.2) — มีแต่ `tenantId` ไม่มี `systemId` (กรอง systemId ที่การ์ด/ป้ายต้นทาง)
  // แกนต้องตรงกับฟิลด์จริงใน schema ⇒ ประกาศเป็น tenant ไม่ใช่ sys() ไม่งั้น guard จะ inject
  // `systemId` ที่ไม่มีอยู่จริงแล้วพังตอนใครสักคนเริ่มใช้ tenantDb กับมันใน Phase 3
  KanbanCardLabel: tenant,
  KanbanCardAssignee: tenant,
  // สมาชิกบอร์ด + ดาว (K1.3) — เหตุผลเดียวกัน: มีแต่ `tenantId` (systemId อยู่ที่บอร์ดต้นทาง)
  KanbanBoardMember: tenant,
  KanbanBoardStar: tenant,
  // เช็คลิสต์ (K1.7) — เหตุผลเดียวกัน: มีแต่ `tenantId` (systemId อยู่ที่การ์ดต้นทาง)
  KanbanChecklist: tenant,
  KanbanChecklistItem: tenant,
  // ความเห็นในการ์ด (K1.8) — เหตุผลเดียวกัน: มีแต่ `tenantId` (systemId อยู่ที่การ์ดต้นทาง)
  KanbanComment: tenant,
  // ไฟล์แนบ (K1.9) — เหตุผลเดียวกัน: มีแต่ `tenantId` (systemId อยู่ที่การ์ดต้นทาง)
  KanbanAttachment: tenant,
  // ประวัติกิจกรรม (K1.10) — เหตุผลเดียวกัน: มีแต่ `tenantId` (systemId อยู่ที่บอร์ด/การ์ดต้นทาง)
  KanbanActivity: tenant,
  // K1.13 — undo token (ปัดเสร็จ/เก็บบนมือถือ) มี tenantId+systemId เหมือน KanbanBoard/Card
  KanbanUndoToken: sys(),
  // K2.5 — มุมมองที่บันทึกไว้ · มี tenantId+systemId เสมอ (boardId เป็น null ได้จาก K3.8 แต่ไม่กระทบแกน scope)
  KanbanBoardView: sys(),
  // K2.6 — ฟิลด์กำหนดเอง (นิยาม+ค่า) — เหตุผลเดียวกับ KanbanBoardMember/KanbanChecklist: มีแต่ `tenantId`
  // (systemId อยู่ที่บอร์ด/การ์ดต้นทาง) ⇒ แกน tenant ไม่ใช่ sys() ให้ตรงกับฟิลด์จริงใน schema
  KanbanCustomField: tenant,
  KanbanCustomFieldValue: tenant,
  // K2.7 — เทมเพลตการ์ด · มีทั้ง tenantId+systemId เหมือน KanbanBoard/Card ⇒ แกน sys()
  KanbanCardTemplate: sys(),
  // K2.8 — กล่องงานเข้าส่วนตัว · มีทั้ง tenantId+systemId เหมือน KanbanBoard/Card ⇒ แกน sys()
  KanbanInboxItem: sys(),
  // K2.11 — ติดตามการ์ด/คอลัมน์/บอร์ด · มีทั้ง tenantId+systemId ⇒ แกน sys()
  KanbanWatcher: sys(),
  // K3.1 — เชื่อมการ์ดกับวัตถุของโมดูลอื่น · มีทั้ง tenantId+systemId เหมือน KanbanCard ⇒ แกน sys()
  KanbanCardLink: sys(),
  // K2.11 — หลักฐานอีเมลสรุปที่ส่งไปแล้ว (1 ฉบับ/คน/รอบ) · มีแต่ tenantId (ไม่ผูกระบบใดระบบหนึ่ง
  // เพราะสรุปคือ "งานของฉันในร้านนี้" ข้ามทุกบอร์ดของร้าน) ⇒ แกน tenant เหมือน join table อื่น
  KanbanDigestSent: tenant,
  // เทมเพลตบอร์ด (K1.12) — tenantId เป็น null ได้ (แพลตฟอร์ม) ⇒ แกน global ไม่ใช่ tenant
  // (ผิดจาก join table อื่นข้างบน: ตารางนี้มีทั้งแถวไม่ผูก tenant และแถวผูก tenant ปนกัน
  // ถ้าลงเป็น tenant แล้ว tenantDb() ถูกเรียกวันหน้า จะกรอง tenantId=ปัจจุบันทับ WHERE เดิม
  // ⇒ แถวแพลตฟอร์ม tenantId=null หายไปเงียบ ๆ — โมดูลนี้ query ตรงผ่าน raw prisma อยู่แล้วเสมอ
  // และกรอง tenantId เอง (`templates.ts`) ไม่ผ่าน tenantDb() จึงไม่กระทบพฤติกรรมจริงวันนี้)
  KanbanBoardTemplate: g("เทมเพลตบอร์ด — tenantId null (แพลตฟอร์ม) หรือของร้าน (TENANT) ปนกัน · service กรอง tenantId เองทุกจุด ไม่ผ่าน tenantDb()"),
  // Account — P1 core
  AccountDocument: sys(),
  AccountDocumentLine: sys(),
  AccountDocumentPayment: sys(),
  AccountDocumentRelation: sys(),
  AccountDocSequence: sys(),
  AccountDocTag: sys(), // WO 8.1 — นิยามแท็กเอกสาร (§9.2)
  AccountContact: sys(),
  AccountContactGroup: sys(),
  AccountContactGroupMember: sys(),
  AccountSettings: sys(),
  // Account — GL/finance/asset (P2/P3)
  AccountUnit: sys(),
  AccountProduct: sys(),
  // WO 4.3 (บัญชี V2 §8.2) — สูตรรายการจัดชุด + ยอดยกมาของสินค้า (ผูก tenantId+systemId ทั้งคู่)
  AccountProductBundleItem: sys(),
  AccountProductOpeningLot: sys(),
  AccountDeferral: sys(), // ACC T5.10 — รายได้รับล่วงหน้าทยอยรับรู้
  AccountAuditDismissal: sys(), // ACC T7.3 — ข้อค้นพบของชุดตรวจสมุดที่คนปิดพร้อมเหตุผล
  AccountCategory: sys(),
  AccountFinance: sys(),
  // WO 5.1 (บัญชี V2 §10.1) — ยอดยกมาหลายรายการ + โอนระหว่างช่องทาง ของ AccountFinance (ผูก tenantId+systemId ทั้งคู่)
  AccountFinanceOpening: sys(),
  AccountFinanceTransfer: sys(),
  // WO 5.3 (บัญชี V2 §10.2) — กระทบยอดธนาคาร (statement ที่นำเข้า + แถวในนั้น)
  AccountBankStatement: sys(),
  AccountBankStatementLine: sys(),
  AccountCheque: sys(),
  // WO 5.4 (บัญชี V2 §10.5) — บันทึกการนำส่ง ภ.ง.ด.3/53 ต่องวด
  AccountWhtFiling: sys(),
  AccountVatFiling: sys(), // V2 (WO 6.2 §11.4): ทำเครื่องหมายยื่น ภ.พ.30 ต่องวด — ใช้ในเช็กลิสต์ปิดงวด
  AccountDocumentPrint: sys(), // ACC T2.7: ประวัติการพิมพ์ (ต้นฉบับ/สำเนา/ใบแทน)
  AccountDocApproval: sys(), // ACC T6.7: สายอนุมัติหลายขั้นของเอกสาร (append-only)
  // ACC T6.1 T6.3 T6.4 T6.9 (เลน 2 · T6b) ▸ ทุกตารางผูกระบบบัญชี (tenantId + systemId) ◂
  AccountDocSend: sys(),
  AccountBankContactAlias: sys(),
  AccountBankImportMapping: sys(),
  AccountReviewItem: sys(),
  AccountPeriodSignoff: sys(),
  AccountAccountantInvite: sys(),
  AccountMarketplaceMapping: sys(),
  AccountMarketplaceImport: sys(),
  AccountMarketplaceRow: sys(),
  AccountPaymentFile: sys(), // ACC T6.10 ▸ ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) ◂
  AccountPaymentFileItem: sys(),
  AccountEtaxSubmission: sys(), // ACC T5.4: e-Tax by Time Stamp — ความพยายามส่ง
  AccountEtaxFile: sys(), // ACC T5.4: ไฟล์ที่ส่ง/ไฟล์ประทับเวลา (ไบต์ + sha256)
  AccountBadDebtRecovery: sys(), // ACC T5c: หนี้สูญได้รับคืน
  AccountVatAdditionalFiling: sys(), // ACC T1.3: แบบยื่นเพิ่มเติม ภ.พ.30
  AccountWhtAdditionalFiling: sys(), // ACC T3.4: แบบยื่นเพิ่มเติม ภ.ง.ด.
  AccountVatCreditCarry: sys(), // ACC T1.3: เครดิตภาษียกมาที่ร้านแก้เอง (ประวัติ)
  // WO 5.5 (บัญชี V2 §0.3 ข้อ 5) — คำขอชำระเงินผ่านลิงก์+QR PromptPay (ผูก tenantId+systemId)
  //   ทางเข้าที่ยังไม่รู้ร้าน (webhook ของผู้ให้บริการ · ลิงก์สาธารณะ · cron หมดอายุ) อ่านผ่าน
  //   ตัวเข้าถึงใน service.ts ที่ตั้งใจไม่ผูก scope — ตัว token/chargeId เองคือ capability
  AccountPaymentRequest: sys(),
  AccountLedger: sys(),
  AccountMapping: sys(),
  AccountJournalEntry: sys(),
  AccountJournalLine: sys(),
  AccountPeriod: sys(),
  AccountFixedAsset: sys(),
  AccountDepreciation: sys(),
  AccountFixedAssetAdjustment: sys(), // audit 1214 FIN (B2 5c) ▸ ใบลดหนี้ที่รับปรับทะเบียนสินทรัพย์ ◂
  AccountAttachment: sys(),
  AccountSystemLink: sys(),
  // Account — เอกสารประจำ (V2 · WO 1.9)
  AccountRecurringRule: sys(),
  AccountRecurringRun: sys(),
  // Account — soft-undo 5 นาที (V2 · WO 9.4)
  AccountUndoToken: sys(),
  // Hotel
  HotelRoomType: unit,
  HotelRoom: unit,
  HotelReservation: unit,
  // SVC H.0 ▸ โรงแรม V2 (ใบสั่ง h.0 §5) — tenantId + unitId บังคับ · Channel* = ช่องทาง OTA (connectionId = TenantIntegration.id หลวม)
  HotelRatePlan: unit,
  HotelSeason: unit,
  HotelHoliday: unit,
  HotelRate: unit,
  HotelRateOverride: unit,
  HotelCancelRule: unit,
  HotelBookingNight: unit,
  HotelFolio: unit,
  HotelFolioItem: unit,
  HotelGuestRecord: unit,
  HotelHousekeepingLog: unit,
  HotelNightAudit: unit,
  ChannelRoomMap: unit,
  ChannelRateMap: unit,
  ChannelAriJob: unit,
  ChannelReservationInbox: unit,
  ChannelInventoryBuffer: unit,
  // ◂ SVC H.0
  // SVC R0.1 ▸ แกนห้อง (CC §5.2) — tenantId + unitId บังคับ
  RoomBuilding: unit,
  RoomOccupancy: unit,
  // SVC R0.1 ▸ ค่าตั้งแบบชั้น (CC §1.2) — SettingValue/SettingChange มี unitId ไม่บังคับ/ไม่มี ⇒ tenant
  SettingValue: tenant,
  SettingProfile: unit,
  SettingChange: tenant,
  // SVC R0.1 ▸ ศูนย์เชื่อมต่อ (CC §2.2) — ข้ามหน่วย (unitIds[]) ⇒ tenant
  TenantIntegration: tenant,
  IntegrationCallLog: tenant,
  // SVC R0.1 ▸ สลิปโอนกลาง (CC §3.2) · ผูกรหัส/ข้อความบริการ (CC §4.2)
  PaymentSlip: unit,
  ChatLinkCode: tenant,
  ServiceMessageLog: unit,
  // ◂ SVC R0.1
  // SVC D.0 ▸ หอพัก (DH A2–A10) — tenantId + unitId บังคับ · DormAuthorityTariff ไม่มี tenantId (ตารางรัฐใช้ร่วม)
  DormLease: unit,
  DormMeter: unit,
  DormMeterReading: unit,
  DormUtilityRate: unit,
  DormBillRun: unit,
  DormBill: unit,
  DormMoveOut: unit,
  DormRepair: unit,
  DormAnnouncement: unit,
  DormAnnouncementRead: unit,
  DormParcel: unit,
  DormAuthorityTariff: g("ตารางอัตราการไฟฟ้า/ประปาของรัฐ ใช้ร่วมทุกร้าน — เขียนเฉพาะ backoffice/สคริปต์แพลตฟอร์ม"),
  // ◂ SVC D.0
  // SVC D.4 ▸ ชุดนำเข้า Excel/CSV ของหอ (migration svc_d4) — tenantId + unitId บังคับ ◂
  DormImportBatch: unit,
  // Ticket
  TicketEvent: unit,
  TicketType: unit,
  TicketOrder: unit,
  TicketAdmission: unit,
  // Chat
  ChatChannelConnection: sys(),
  ChatContact: sys(),
  ChatConversation: sys(),
  ChatMessage: sys(),
  ChatAttachment: sys(),
  ChatReadState: sys(),
  // WO-CV2 — ค่าตั้งของคนต่อห้อง (ปิดเสียง) มี tenantId + systemId ครบ ⇒ แกน system เหมือนพี่น้อง
  // 🔴 ลืมลงทะเบียน = fitness F1.1 แดง และ query โยนตอน runtime (fail-closed ตั้งใจให้เป็นแบบนั้น)
  ChatConversationPref: sys(),
  ChatConversationEvent: sys(),
  ChatQuickReply: sys(),
  ChatSetting: sys(),
  // WO-CW1 — ทั้งคู่มี tenantId + systemId ครบ และเป็น "ข้อมูลของร้าน" ที่ต้องกันข้ามร้านเด็ดขาด
  // (prompt ของ AI ประกอบจากตารางนี้ — หลุดข้ามร้าน = คำตอบของร้าน A ไปโผล่ให้ลูกค้าร้าน B)
  ChatAiSuggestion: sys(),
  ChatAnswerExample: sys(),
  ChatWebhookLog: g("log ดิบตอนรับ webhook — ยังไม่รู้ว่า tenant ไหนจนกว่าจะ resolve connection (ตั้งใจไม่มี tenantId)"),
  ChatRateBucket: g("bucket นับ rate limit ต่อ key ดิบ (ip/connectionId) — สร้างก่อนรู้ tenant (ตั้งใจไม่มี tenantId)"),
  // Restaurant
  RestaurantSetting: unit,
  MenuCategory: unit,
  MenuItem: unit,
  MenuOptionGroup: unit,
  MenuOptionChoice: unit,
  MenuItemOptionGroup: unit,
  KdsStation: unit,
  RestaurantZone: unit,
  RestaurantTable: unit,
  TableSession: unit,
  RestaurantDailyCounter: unit,
  RestaurantOrder: unit,
  RestaurantOrderItem: unit,
  RestaurantOrderItemOption: unit,
  RestaurantServiceRequest: unit,
  RestaurantReservation: unit, // POS P2.4 ▸ โต๊ะจองแบบย่อ (มติ Q2 · ผู้เขียนเดียว restaurant/reservation.ts) ◂
  // Queue
  QueueType: unit,
  QueueCounter: unit,
  QueueCounterType: unit,
  QueuePolicy: unit,
  QueueDailySequence: unit,
  QueueTicket: unit,
  QueueTicketEvent: unit,
  QueueDisplay: unit,
};

const REGISTRY: Record<string, ScopeDescriptor> = { ...CORE_SCOPES, ...MODULE_SCOPES };

/**
 * โมดูลเรียกตอน bootstrap เพื่อลงทะเบียน scope ของ model ตัวเอง
 * รับได้ทั้งแกนสั้น ๆ ("unit") และ descriptor เต็ม ({ axis: "system", systemField: "..." })
 */
export function registerScopes(scopes: Record<string, ScopeAxis | ScopeDescriptor>): void {
  for (const [model, raw] of Object.entries(scopes)) {
    const d: ScopeDescriptor = typeof raw === "string" ? { axis: raw } : raw;
    const prev = REGISTRY[model];
    if (prev && prev.axis !== d.axis) {
      throw new Error(`[scope] model "${model}" ถูกลงทะเบียนซ้ำด้วยแกนต่างกัน (${prev.axis} vs ${d.axis})`);
    }
    REGISTRY[model] = d;
  }
}

/**
 * 🔴 fail-closed — ไม่รู้จัก = โยน ไม่ใช่เดาว่า global
 * ของเดิม `?? "global"` แปลว่า "ลืม register = ปิด tenant isolation เงียบ ๆ"
 */
export function scopeOf(model: string): ScopeDescriptor {
  const d = REGISTRY[model];
  if (!d) {
    throw new Error(
      `[scope] model "${model}" ยังไม่ได้ลงทะเบียน scope — เพิ่มใน src/lib/core/scope.ts ` +
        `(fail-closed: ห้ามเดาเป็น global เพราะจะปิด tenant isolation เงียบ ๆ)`,
    );
  }
  return d;
}

export const isRegistered = (model: string): boolean => model in REGISTRY;
export const registeredModels = (): string[] => Object.keys(REGISTRY);

/**
 * เช็คว่าทุก model ใน schema อยู่ในทะเบียน — เรียกตอน boot + ใน fitness F1.1
 * (ทะเบียนพิมพ์มือ → คนลืมได้ แต่เครื่องไม่ลืม)
 */
export function assertRegistryComplete(schemaModels: string[]): void {
  const missing = schemaModels.filter((m) => !(m in REGISTRY));
  if (missing.length) {
    throw new Error(
      `[scope] ${missing.length} model ในschema ยังไม่ได้ลงทะเบียน: ${missing.join(", ")} — ` +
        `เพิ่มใน src/lib/core/scope.ts (ไม่งั้น query จะโยนตอน runtime)`,
    );
  }
  const extra = Object.keys(REGISTRY).filter((m) => !schemaModels.includes(m));
  if (extra.length) {
    throw new Error(`[scope] ลงทะเบียน model ที่ไม่มีใน schema แล้ว: ${extra.join(", ")} — ลบออกจาก scope.ts`);
  }
}
