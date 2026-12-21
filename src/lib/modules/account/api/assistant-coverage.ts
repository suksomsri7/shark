// assistant-coverage.ts — ACC T7.1 ▸ สถานะของ "เลขา" ต่อคำสั่งบัญชีทุกตัว (ทะเบียนเดียวกับ ACCOUNT_OPS)
//
// ทุก op ต้องตกหนึ่งในสามแบบ (ด่าน fitness F13.16 · ข้อสอบ qc-account-api-ai-coverage · ตาราง ledger/wo-notes/T7.1-coverage.md):
//   (1) มี `tool` ของตัวเอง (อ่าน = ทำทันที · เขียน = ข้อเสนอให้คนยืนยัน · อันตราย = ยืนยันสองชั้น) — ประกาศที่ op ใน ops/*.ts
//   (2) VIA — เลขาเรียกผ่านเครื่องมือของ op อื่น (เช่น รายงานทุกชนิดใต้ account_report)
//   (3) NOT_EXPOSED — ไม่เปิด + เหตุผล (ห้ามว่าง)
// 🔴 กติกาถาวร (T7.2): เพิ่ม op ใหม่ = ต้องตัดสินที่นี่หรือใส่ tool ในวันเดียวกัน ไม่งั้น pre-commit (fitness) แดง

/** เหตุผลที่ไม่เปิดให้เลขา (รหัส → ข้อความไทยสำหรับตารางความครอบคลุม) */
export const NOT_EXPOSED_REASON_TH = {
  test: "คำสั่งทดสอบการเชื่อมต่อของผู้พัฒนา (ping/echo) — ไม่มีข้อมูลธุรกิจ",
  lookup: "รายการตัวเลือกของฟอร์ม (หน่วย หมวด คลัง ป้าย) — ข้อมูลตั้งต้นที่แก้นาน ๆ ครั้งบนหน้าตั้งค่า · เครื่องมือของเลขารับชื่อ/ค่าตรง ๆ และผลอ่านเอกสาร/สินค้าคืนค่าเหล่านี้มาแล้ว",
  favorites: "ชุดรายการโปรดส่วนตัวของฟอร์มบนจอ (ทางลัดของคนพิมพ์) — เลขาเขียนบรรทัดเต็มเองอยู่แล้ว",
  dup_dashboard: "ตัวเลขชุดเดียวกับ account_dashboard + account_report (เป็นข้อมูลกราฟของหน้าจอ)",
  dup_list_documents: "ซ้ำกับ account_list_documents ที่กรอง contactId ได้",
  groups: "กลุ่มผู้ติดต่อเป็นป้ายจัดหน้ารายการบนจอ — ไม่มีผลทางบัญชี/ภาษี",
  inventory_link: "ผูกสินค้ากับรายการในระบบคลัง ต้องเลือกจากรายการของระบบคลังบนจอ (สกิลบัญชีไม่มีตัวค้นรายการคลัง)",
  dup_chart: "account_chart_of_accounts คืนแถวบัญชีชุดเดียวกัน",
  help: "ข้อความช่วยเหลือคงที่ของหน้าจอ — เลขาตอบจากคลังความรู้ของตัวเอง",
  template: "ไฟล์ CSV เปล่าให้คนดาวน์โหลดไปกรอก",
  dry_run: "ตรวจไฟล์ก่อนนำเข้าโดยไม่บันทึกอะไร — ข้อเสนอนำเข้าจริง (account_import_csv / account_import_bank_statement) ตรวจซ้ำอีกครั้งตอนยืนยัน",
  upload: "อัปโหลดไฟล์แบบไบต์จากเครื่อง — เลขาใช้ account_upload_file (ไฟล์ที่มี URL) แทน",
  bulk: "งานหลายไฟล์พร้อมกันของหน้าจอ (เลือกหลายรายการ) — ไฟล์เดียวใช้ account_update_file",
  access: "สิทธิ์พนักงาน (ใครทำอะไรได้) เจ้าของร้านตั้งเองบนจอเท่านั้น — เลขาไม่แตะการควบคุมสิทธิ์ (T7.6)",
  credentials: "คีย์ API เป็นข้อมูลรับรองการเข้าระบบ — จัดการบนหน้าผู้พัฒนาเท่านั้น",
  developer: "webhook ของผู้พัฒนา (URL ปลายทาง · ความลับที่ใช้เซ็น) — ตั้งบนหน้าผู้พัฒนาเท่านั้น",
  binary: "ดาวน์โหลดไฟล์ e-Tax ที่ประทับเวลาแล้ว (ไบต์) — สถานะของไฟล์ดูได้ด้วย account_etax_status",
  binary_pack: "ชุดปิดบัญชีเป็นไฟล์ ZIP (ไบต์) — คนดาวน์โหลดจากหน้าพื้นที่นักบัญชี · สถานะการปิดงวดดูด้วย account_period_signoffs / account_month_close_status", // ACC T6.4 (เลน 2) ◂
  // ACC T6.10 ▸ ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) ◂
  bank_layout: "ผังไฟล์ของธนาคาร (คอลัมน์ · ความกว้าง · แถวหัว/ท้าย) ร้านตั้งเองบนจอจากคู่มือของธนาคาร — เลขาไม่เดารูปแบบไฟล์ธนาคาร",
  // audit 1214 S2-A ▸ เพิกถอนลิงก์สาธารณะ = งานกู้สถานการณ์ (ลิงก์หลุด) ที่คนทำเองบนจอ/ผ่าน API ◂
  link_revoke: "เพิกถอนลิงก์สาธารณะของเอกสาร (ลิงก์ที่ส่งให้ลูกค้าแล้วหลุด) — คนกดเองที่เมนูส่งของหน้าเอกสาร",
  file_download: "ดาวน์โหลดเนื้อไฟล์รายการโอนที่สร้างแล้ว (คนเอาไปอัปโหลดที่ธนาคารเอง) — เลขาดูรายการ/ยอดได้จาก account_payment_files",
  // AI-COVERAGE (20 ธ.ค.) ▸ ไฟล์ PDF ของเอกสาร (ไบต์ base64) — เลขาให้ "ลิงก์หน้าพิมพ์" แทน (account_document_print_link · สำเนาเสมอ) ◂
  binary_pdf: "ไฟล์ PDF ของเอกสาร (ไบต์) สำหรับระบบภายนอก — เลขาให้ลิงก์หน้าพิมพ์ด้วย account_document_print_link แทน (สำเนาเสมอ ไม่กินต้นฉบับ)",
} as const;
export type NotExposedReason = keyof typeof NOT_EXPOSED_REASON_TH;

/** op ที่ไม่เปิดให้เลขา → รหัสเหตุผล */
export const ACCOUNT_OPS_NOT_EXPOSED: Readonly<Record<string, NotExposedReason>> = {
  "ping": "test",
  "echo-by-id": "test",
  "echo": "test",
  "danger-echo": "test",
  "tags.list": "lookup",
  "favorites.list": "favorites",
  "favorites.save": "favorites",
  "dashboard.series": "dup_dashboard",
  "overview.get": "dup_dashboard",
  "contacts.documents": "dup_list_documents",
  "contact-groups.list": "groups",
  "contact-groups.create": "groups",
  "contact-groups.add-members": "groups",
  "contact-groups.remove-member": "groups",
  "products.link-inventory": "inventory_link",
  "products.unlink-inventory": "inventory_link",
  "units.list": "lookup",
  "categories.list": "lookup",
  "warehouses.list": "lookup",
  "units.create": "lookup",
  "units.update": "lookup",
  "units.archive": "lookup",
  "categories.create": "lookup",
  "categories.update": "lookup",
  "categories.archive": "lookup",
  "chart.get": "dup_chart",
  "help.glossary": "help",
  "import.template": "template",
  "import.preview": "dry_run",
  "reconcile.preview-statement": "dry_run",
  "inbox.ingest": "upload",
  "files.bulk": "bulk",
  "settings.permissions.get": "access",
  "settings.permissions.add-role": "access",
  "settings.permissions.save-role": "access",
  "settings.permissions.assign": "access",
  "settings.permissions.set-cap": "access",
  "settings.permissions.revoke": "access",
  "api-keys.list": "credentials",
  "webhooks.list": "developer",
  "webhooks.create": "developer",
  "documents.public-link.revoke": "link_revoke",
  "webhooks.update": "developer",
  "webhooks.delete": "developer",
  "webhooks.test": "developer",
  "webhooks.deliveries": "developer",
  "etax.file": "binary",
  // ACC T6.4 (เลน 2 · T6b) ▸ เชิญ/ถอนนักบัญชี = การควบคุมสิทธิ์ (เลขาไม่แตะ — T7.6) · ชุดปิดบัญชี = ไฟล์ไบต์ ◂
  "accountants.invite": "access",
  "accountants.revoke": "access",
  "periods.closing-pack": "binary_pack",
  // ACC T6.10 ▸ ไฟล์รายการโอน ◂
  "payment-files.templates": "bank_layout",
  "payment-files.templates.update": "bank_layout",
  "payment-files.content": "file_download",
  "documents.pdf": "binary_pdf", // AI-COVERAGE ◂
  "documents.pdf.original": "binary_pdf", // REVIEW-FIX S4 ◂
};

/** op ที่เลขาใช้ผ่านเครื่องมือของ op อื่น → ชื่อเครื่องมือนั้น (เครื่องมือต้องมีจริงในทะเบียน) */
export const ACCOUNT_OPS_VIA_TOOL: Readonly<Record<string, string>> = {
  "reports.general-ledger": "account_report",
  "reports.journal-book": "account_report",
  "reports.subsidiary-ledger": "account_report",
  "reports.trial-balance": "account_report",
  "reports.balance-sheet": "account_report",
  "reports.cash-flow": "account_report",
  "reports.vat-pp30": "account_report",
  "reports.aging": "account_report",
  "reports.cash-book": "account_report",
  "reports.dbd-mapping": "account_dbd_export", // ACC T6.13 ▸ แถวจับคู่ของร้านอยู่ในผลของ account_dbd_export (shopRows/defaultRows) ◂
};

export type AssistantStatus =
  | { kind: "tool"; tool: string; skill: string; mode: "read" | "proposal" | "proposal-2step" }
  | { kind: "via"; tool: string }
  | { kind: "not_exposed"; reason: NotExposedReason; reasonTh: string }
  | { kind: "undecided" };

type OpLike = { id: string; kind: "read" | "write" | "danger"; tool?: { name: string; skill?: string } };

/** สถานะของ op หนึ่งตัว — "undecided" = ยังไม่ตัดสิน (ด่านแดง) */
export function assistantStatusOf(op: OpLike): AssistantStatus {
  if (op.tool) {
    return { kind: "tool", tool: op.tool.name, skill: op.tool.skill ?? "account", mode: op.kind === "read" ? "read" : op.kind === "danger" ? "proposal-2step" : "proposal" };
  }
  const via = ACCOUNT_OPS_VIA_TOOL[op.id];
  if (via) return { kind: "via", tool: via };
  const r = ACCOUNT_OPS_NOT_EXPOSED[op.id];
  if (r) return { kind: "not_exposed", reason: r, reasonTh: NOT_EXPOSED_REASON_TH[r] };
  return { kind: "undecided" };
}
