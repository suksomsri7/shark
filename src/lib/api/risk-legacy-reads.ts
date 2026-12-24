// risk-legacy-reads.ts — เครื่องมือ **อ่าน** ที่ผู้ช่วย/MCP ใช้อยู่ก่อนเริ่มบังคับชั้น และจะกลายเป็นข้อเสนอเมื่อบังคับ (native B2b)
//
// 🔴 ยกเว้นชั่วคราว: ชั้นของตัวพวกนี้คือ 3–4 หรือ "ยังไม่ประกาศ" (= 4) แต่ยังตอบข้อมูลทันทีเหมือนเดิม จนผู้คุมตัดสินทีละตัว
// 🔴 ลดได้อย่างเดียว (fitness F13.44 ตรึงเพดานและพิมพ์จำนวน) — เครื่องมืออ่านใหม่ต้องประกาศชั้น ห้ามเพิ่มที่นี่
//    ประกาศเป็นชั้น 1–2 แล้ว = แถวที่นี่ไม่มีผล เอาออกได้

export const LEGACY_READ_TOOLS: Readonly<Record<string, ReadonlySet<string>>> = {
  account: new Set([
    "accountants.list", "approval.pending", "approval.settings", "assets.depreciation-preview", "assets.get", "assets.list", "assistant.collections",
    "assistant.daily-digest", "assistant.sales-draft", "audit.changes", "audit.findings", "audit.list", "audit.propose-fix", "audit.run", "bad-debt.summary",
    "books.retention", "branches.list", "chart.list", "cheques.get", "cheques.list", "collections.due", "contacts.link-suggestions", "contacts.lookup-tax-id",
    "contacts.merge-candidates", "dashboard.get", "deferrals.list", "dimensions.list", "doc-type-accounts.list", "documents.approval", "documents.attachments",
    "documents.deposit-settlement", "documents.deposits", "documents.group-candidates", "documents.legal-warnings", "documents.parse", "documents.print-link",
    "documents.send-preview", "documents.send-status", "documents.wht-context", "dorm.deposit-check", "etax.document", "etax.settings", "files.list",
    "finance-accounts.get", "finance-accounts.list", "finance-accounts.statement", "finance.calendar", "finance.overview", "fx.open-items", "fx.settings",
    "goods-receipts.settings", "inbox.draft-expenses", "inbox.get", "integrations.overview", "journal.get", "journal.list", "legal.lookup", "legal.warnings",
    "links.list", "mappings.list", "marketplace.imports", "marketplace.mappings", "marketplace.preview", "month-close.prepare", "month-close.status",
    "payment-files.list", "payment-files.preview", "payment-requests.list", "payments.list", "periods.checklist", "periods.filed-differences", "periods.list",
    "periods.signoffs", "petty-cash.list", "points.outstanding", "pos.daily-reconciliation", "pos.shift-variances", "pos.unposted-bills", "postings.list",
    "print.templates", "products.bundle", "products.get", "products.list", "products.movements", "products.opening-lots", "purchase-orders.receipt-status",
    "reconcile.aliases", "reconcile.bank-formats", "reconcile.channels", "reconcile.get", "reconcile.statement-mapping", "recurring.list", "recurring.runs",
    "reminders.settings", "reports.branch-tax", "reports.dbd-export", "reports.equity", "reports.parked-vat", "reports.pending-input-vat", "reports.profit-loss",
    "reports.profit-loss-by-dimension", "reports.purchase-tax", "reports.revenue-without-vat", "reports.tax-add-back", "review.queue", "settings.assistant-limits",
    "settings.compliance", "settings.documents", "settings.get", "settings.policy", "settings.tax", "settings.tax.deadlines", "stock.deemed-sales", "stock.goods-report",
    "stock.issue-reasons", "stock.waste-log", "tax.checks", "tax.vat-threshold", "wht.cert", "wht.credits", "wht.credits-owed", "wht.filing-state", "wht.filings",
    "wht.list", "wht.pnd", "wht.pnd1k",
  ]),
  crm: new Set([
    "activities.due.list", "activities.get", "activities.list", "assignment.rules.list", "assignment.simulate", "automation.dryRun", "automation.rules.list",
    "calendar.list", "commissions.list", "commissions.mine", "commissions.pending", "companies.duplicates.list", "companies.get", "contacts.duplicates.list",
    "deals.atRisk.list", "deals.board", "deals.forecast", "deals.get", "deals.list", "deals.stale.list", "emails.draft", "emails.templates.list", "emails.thread.get",
    "emails.threads.list", "objects.list", "objects.schema.get", "pipelines.list", "portal.access.list", "quotas.board", "quotas.list", "quotas.progress", "records.get",
    "records.list", "reports.get", "scoring.explain", "scoring.rules.list", "search", "sequences.get", "sequences.list", "sequences.stats", "tracking.links.list",
    "tracking.links.stats",
  ]),
  hr: new Set([
    "apiKeys.list", "attendance.day", "attendance.month", "attendance.recomputeNeeded", "attendanceDeductions.get", "attendanceDeductions.list", "bankFiles.list",
    "bankSettings.get", "corrections.list", "employees.get", "employees.list", "filings.list", "holidays.list", "labor.get", "labor.headcount", "law.get",
    "leaveBalances.list", "leavePolicies.list", "leavePresets.list", "leaves.coverage", "leaves.list", "lifecycle.due", "lifecycle.get", "lifecycleBoards.list",
    "lineLink.get", "me.certs.list", "me.get", "me.leaveBalances.list", "me.leaves.preview", "me.notes.list", "me.payslips.get", "me.payslips.list", "me.punches.list",
    "me.requests.list", "me.shifts.list", "me.stockCharges.list", "me.swaps.targets", "me.today", "me.week", "openingYtd.list", "otRequests.list",
    "payAdjustments.giveBackPeriod", "payAdjustments.list", "payrollRuns.employee", "payrollRuns.get", "payrollRuns.leftOut", "payrollRuns.list", "payrollSettings.get",
    "payslips.get", "payslips.history", "punches.list", "reports.get", "requests.list", "roster.list", "salaryCerts.list", "salaryProfiles.list", "schedule.get",
    "settings.get", "shifts.list", "stockCharges.list", "stockCharges.mine", "swaps.list", "taxCerts.list", "taxCerts.summary", "units.list", "workEntries.days",
    "workEntries.preview",
  ]),
  kanban: new Set([
    "automation.rules.list",
  ]),
  member: new Set([
    "campaigns.get", "campaigns.list", "campaigns.preview", "campaigns.stats", "channels.list", "giftcards.balance", "journeys.get", "journeys.list", "journeys.presets",
    "journeys.runs", "journeys.stats", "members.activity", "members.duplicates.compare", "members.duplicates.list", "members.history", "members.identities.list",
    "members.import.status", "members.recommendOffer", "members.summary", "notifications.stats", "notifications.templates.list", "points.balance", "points.expiring",
    "points.ledger", "points.quoteBurn", "points.quoteEarn", "points.rules.list", "points.settings.get", "referrals.leaderboard", "referrals.list",
    "referrals.program.get", "referrals.stats", "reports.cohort", "reports.overview", "reports.points", "reports.promotions", "reports.rfm", "reports.tiers",
    "reviews.get", "reviews.list", "reviews.settings.get", "reviews.stats", "reviews.summary", "rewards.list", "rewards.redemptions.lookup", "segments.count",
    "segments.fields", "segments.get", "segments.list", "segments.members", "settings.get", "sources.links.list", "sources.report", "stamps.cards.list", "stamps.stats",
    "tiers.history", "tiers.list", "tiers.rules.dryRun", "tiers.rules.get", "vouchers.forMember", "vouchers.list", "vouchers.templates.list", "wallet.get",
    "wallet.quote",
  ]),
  pos: new Set([
    "products.lookup", "reports.anomalies", "reports.hourly", "reports.products", "reports.shifts", "sales.byDay", "sales.summary", "shifts.xReport",
  ]),
};
