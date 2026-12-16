// QC audit 1214 รอบ 2 (A) — แยก "ดูรายจ่าย" ออกจาก "ดูรายรับ" (account.expense.view|create|issue|approve)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-expense-view.mts
//   ต้องมีร้าน QC จาก seed-acc-v2-qc.mts (ผู้ใช้ sales@siamdive-qc.test = บทบาท "พนักงานขาย" รายรับ ดู+สร้าง)
//
// ครอบ:
//   X1 ผู้ใช้ "พนักงานขาย" ของ seed ไม่มีสิทธิ์ฝั่งรายจ่าย · ผู้อนุมัติ/เจ้าของ/ผู้จัดการมี
//   X2 หน้าเว็บ: ทุกหน้าฝั่งจ่ายในทะเบียน ปฏิเสธพนักงานขาย (ด่านเดียวกับหน้า) · หน้าใช้ร่วม (หน้าหลัก/พิมพ์) เปิดได้
//   X3 REST (= เครื่องมือ AI · ทะเบียน op เดียวกัน) ด้วยคีย์ที่มีสิทธิ์เท่าพนักงานขาย: รายการ/เอกสาร/ไฟล์/การชำระ/สร้าง/
//      ใบสั่งซื้อ/ไฟล์รายการโอน/ภาพรวมรายจ่าย/เอกสารประจำ/เอกสารของผู้ติดต่อ/ใบรวมจ่าย/แดชบอร์ด — ปฏิเสธสะอาด (403/404) หรือไม่มีข้อมูลฝั่งจ่าย
//      + positive control: คีย์ read-only ชุดสำเร็จรูป (มี expense.view) เห็นครบ
//   X4 หน้าหลัก (dashHomeVisibility) · โปรไฟล์ผู้ติดต่อ (ผู้ขาย) · เครื่องมือ AI ผู้ช่วยอ่าน (ตัดด้วยสิทธิ์คนถาม)
//   X5 server action ฝั่งจ่าย (ไฟล์ expense-actions/t6-actions/inbox) ถามคีย์ฝั่งรายจ่าย (ตรวจโค้ด — action ต้องมี request context ของ Next)
//   X6 migration 20270117100000: บทบาท/สมาชิก/คีย์/คำเชิญรุ่นเดิม ได้สิทธิ์ที่ได้จริงเท่าเดิมทุกคำถาม · รันซ้ำไม่เปลี่ยน
//   X7 แม่แบบบทบาท "พนักงานขาย" = รายรับอย่างเดียว
import { readFileSync } from "node:fs";
const accEnv = (await import("./acc-v2-env.mts" as string)) as {
  loadQcEnv: () => { databaseUrl: string; host: string };
  QC: { expectedPath: string };
  pinQcAccountClock: () => Promise<Date>;
};
const { host } = accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
const { accountCan, accountCanMember, viewableDocTypesFor } = await import("@/lib/modules/account/access");
const { ACCOUNT_PAGE_PERMISSIONS } = await import("@/lib/modules/account/guard");
const { EXPENSE_LIST_TYPES } = await import("@/lib/modules/account/doc-routes");
const { isExpenseDocType } = await import("@/lib/modules/account/doc-side");
const matrix = await import("@/lib/modules/account/permissions-matrix");
const { dashHomeVisibility } = await import("@/lib/modules/account/dashboard-home");
const ak = (await import("@/lib/api-keys/service" as string)) as Record<string, (...a: never[]) => Promise<{ id: string; rawKey: string }>>;
const scopesMod = (await import("@/lib/api-keys/scopes" as string)) as { expandBundles: (b: string[]) => string[] };
const route = (await import("@/app/api/v1/account/[...path]/route" as string)) as Record<
  string,
  (req: Request, ctx: { params: Promise<{ path: string[] }> }) => Promise<Response>
>;

let passed = 0;
const findings: string[] = [];
function check(id: string, name: string, ok: boolean, detail = "") {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    findings.push(`[${id}] ${name} — ${detail}`);
    console.log(`  ❌ [${id}] ${name} — ${detail}`);
  }
}

console.log(`\n===== QC audit 1214 รอบ 2 (A) · แยกสิทธิ์ดูรายจ่าย =====\n🗄️  DB QC: ${host}\n`);
const E = JSON.parse(readFileSync(accEnv.QC.expectedPath, "utf8")) as { tenantId: string; systemId: string };
const TID = E.tenantId;
const SYS = E.systemId;
const cleanupKeys: string[] = [];
let mTenant = "";

type Auth = Parameters<typeof accountCan>[0];
const authOf = (m: { userId: string; role: string; unitAccess: unknown; permissions: unknown }) =>
  ({ user: { id: m.userId }, active: { ...m, tenant: { id: TID } } }) as unknown as Auth;

try {
  // ═══ X1 ═══
  console.log("X1 ผู้ใช้ของ seed:");
  const mem = async (email: string) => {
    const m = await prisma.membership.findFirst({ where: { tenantId: TID, user: { email } }, select: { userId: true, role: true, unitAccess: true, permissions: true } });
    if (!m) throw new Error(`ไม่พบผู้ใช้ ${email} — รัน seed ก่อน`);
    return m;
  };
  const sales = await mem("sales@siamdive-qc.test");
  const approver = await mem("approver@siamdive-qc.test");
  const manager = await mem("manager@siamdive-qc.test");
  const salesPerm = sales.permissions as Record<string, unknown>;
  const salesAuth = authOf(sales);
  check("X1.1", "พนักงานขาย: ไม่มีคีย์ account.expense.* ใน Membership", !Object.keys(salesPerm).some((k) => k.startsWith("account.expense.")), JSON.stringify(salesPerm));
  check("X1.2", "พนักงานขาย: ดูรายรับได้ · ดูรายจ่ายไม่ได้ · สร้างรายจ่ายไม่ได้", accountCan(salesAuth, "account.doc.view") && !accountCan(salesAuth, "account.expense.view") && !accountCan(salesAuth, "account.expense.create"));
  check("X1.3", "ผู้อนุมัติ (แถวรายจ่าย ดู+อนุมัติ): ดู/ออก/อนุมัติฝั่งจ่ายได้ · สร้างฝั่งจ่ายไม่ได้", ["account.expense.view", "account.expense.issue", "account.expense.approve"].every((a) => accountCan(authOf(approver), a)) && !accountCan(authOf(approver), "account.expense.create"));
  check("X1.4", "ผู้จัดการ (MANAGER) ได้ทุกคีย์ฝั่งจ่ายโดยบทบาท", ["account.expense.view", "account.expense.create", "account.expense.issue", "account.expense.approve"].every((a) => accountCan(authOf(manager), a)));
  check("X1.5", "IMPLIES: expense.create ⇒ expense.view (ไม่ข้ามฝั่ง)", accountCanMember({ role: "STAFF", unitAccess: ["*"], permissions: { "account.expense.create": true } }, "account.expense.view") && !accountCanMember({ role: "STAFF", unitAccess: ["*"], permissions: { "account.expense.create": true } }, "account.doc.view") && !accountCanMember({ role: "STAFF", unitAccess: ["*"], permissions: { "account.doc.create": true } }, "account.expense.view"));

  // ═══ X2 หน้า ═══
  console.log("\nX2 หน้าเว็บ (ทะเบียนด่านหน้า):");
  const expRoutes = new Set(EXPENSE_LIST_TYPES.map((t) => t.route));
  const pages = Object.entries(ACCOUNT_PAGE_PERMISSIONS);
  const expPages = pages.filter(([rel]) => expRoutes.has(rel.split("/")[0]!) || rel === "overview/expense/page.tsx");
  const anyOf = (auth: Auth, perm: string) => perm.split("|").some((p) => accountCan(auth, p));
  check("X2.1", `หน้าฝั่งจ่ายทั้งหมด (${expPages.length} หน้า · ทุก route ใน EXPENSE_LIST_TYPES) ปฏิเสธพนักงานขาย`, expPages.length >= 40 && expPages.every(([, p]) => !anyOf(salesAuth, p)), expPages.filter(([, p]) => anyOf(salesAuth, p)).map(([r]) => r).join(", "));
  check("X2.2", "positive control: ผู้จัดการเปิดหน้าฝั่งจ่ายได้ทุกหน้า", expPages.every(([, p]) => anyOf(authOf(manager), p)));
  check("X2.3", "ไฟล์รายการโอน: หน้าเรียกด่าน account.expense.view เพิ่ม (โค้ดหน้า)", /accountPageGate\(auth, "account\.expense\.view"\)/.test(readFileSync("src/app/app/sys/[id]/account/payment-files/page.tsx", "utf8")));
  const shared = ["page.tsx", "help/page.tsx", "print/[docId]/page.tsx", "print/batch/page.tsx", "recurring/page.tsx"];
  check("X2.4", "หน้าใช้ร่วม (หน้าหลัก · คู่มือ · พิมพ์ · เอกสารประจำ) เปิดได้ด้วยรายรับอย่างเดียว", shared.every((r) => anyOf(salesAuth, ACCOUNT_PAGE_PERMISSIONS[r] ?? "x")), shared.map((r) => `${r}=${ACCOUNT_PAGE_PERMISSIONS[r]}`).join(" "));
  const detailSrc = readFileSync("src/components/account-v2/DocDetailPage.tsx", "utf8");
  check("X2.5", "หน้ารายละเอียดเอกสาร (ทุก route) ตรวจฝั่งของเอกสารจริง (perm.view ตามชนิด → ไม่พบ)", /accountPermFlags\(systemId, data\.docType\)/.test(detailSrc) && /if \(!perm\.view\) notFound\(\)/.test(detailSrc));
  const printSrc = readFileSync("src/app/app/sys/[id]/account/print/[docId]/page.tsx", "utf8");
  check("X2.6", "หน้าพิมพ์ตรวจฝั่งของเอกสาร", /accountCanDoc\(auth, "account\.doc\.view", doc\.docType\)/.test(printSrc));

  // ═══ X3 REST / AI ═══
  console.log("\nX3 REST (ทะเบียน op เดียวกับเครื่องมือ AI):");
  const salesScopes = matrix.cellsToPermissionKeys(matrix.ROLE_PRESETS.find((p) => p.key === "sales")!.cells);
  const kSales = await (ak.createApiKey as unknown as (...a: unknown[]) => Promise<{ id: string; rawKey: string }>)({ tenantId: TID }, "QC X3 sales", { scopes: salesScopes, systemId: SYS });
  const kFull = await (ak.createApiKey as unknown as (...a: unknown[]) => Promise<{ id: string; rawKey: string }>)({ tenantId: TID }, "QC X3 read", { scopes: [...scopesMod.expandBundles(["issue-and-collect"]), "account.payment.record"], systemId: SYS });
  cleanupKeys.push(kSales.id, kFull.id);
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}` };
    let b: string | undefined;
    if (body !== undefined) {
      b = JSON.stringify(body);
      headers["content-type"] = "application/json";
      headers["idempotency-key"] = `qc-x3-${Date.now()}-${Math.random()}`;
    }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const segs = path.split("?")[0]!.split("/").filter(Boolean);
    const res = await route[method]!(req, { params: Promise.resolve({ path: segs }) });
    const text = await res.text();
    let parsed: { data?: unknown; page?: { total?: number }; error?: { code?: string } } & Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { _raw: text };
    }
    return { status: res.status, body: parsed };
  };
  const S = kSales.rawKey;
  const F = kFull.rawKey;
  check("X3.0", "คีย์พนักงานขาย = doc.view+doc.create+public_link+contact+product (ไม่มีฝั่งจ่าย)", !salesScopes.some((s) => s.startsWith("account.expense.")) && salesScopes.includes("account.doc.view"), salesScopes.join(","));
  const expDoc = await prisma.accountDocument.findFirst({ where: { tenantId: TID, systemId: SYS, docType: "EXPENSE" }, select: { id: true } });
  // ร้าน QC ไม่มีใบสั่งซื้อ — op ของใบสั่งซื้อถามสิทธิ์ฝั่งจ่ายก่อนอ่านเอกสาร ⇒ ใช้ id เอกสารฝั่งจ่ายใบใดก็ได้
  const po = (await prisma.accountDocument.findFirst({ where: { tenantId: TID, systemId: SYS, docType: "PURCHASE_ORDER" }, select: { id: true } })) ?? (await prisma.accountDocument.findFirst({ where: { tenantId: TID, systemId: SYS, docType: { in: ["PURCHASE", "EXPENSE"] } }, select: { id: true } }));
  const vendor = await prisma.accountDocument.findFirst({ where: { tenantId: TID, systemId: SYS, docType: { in: ["EXPENSE", "PURCHASE"] }, contactId: { not: null } }, select: { contactId: true } });
  const inv = await prisma.accountDocument.findFirst({ where: { tenantId: TID, systemId: SYS, docType: "INVOICE" }, select: { id: true } });
  if (!expDoc || !po || !vendor?.contactId || !inv) throw new Error("ข้อมูล seed ไม่ครบ (EXPENSE/PO/ผู้ขาย/INVOICE)");

  const r1 = await call("GET", "/documents?type=EXPENSE", S);
  check("X3.1", "GET /documents?type=EXPENSE → 403", r1.status === 403, `${r1.status}`);
  const r1b = await call("GET", "/documents?type=INVOICE,PURCHASE_ORDER", S);
  check("X3.2", "GET /documents?type=INVOICE,PURCHASE_ORDER (ปนฝั่งจ่าย) → 403", r1b.status === 403, `${r1b.status}`);
  const all = await call("GET", "/documents?pageSize=100", S);
  const allRows = (all.body.data ?? []) as { type: string }[];
  const fullAll = await call("GET", "/documents?pageSize=100", F);
  // ORACLE-EDIT audit 1214 RV2 (SF1): 50 ทวิ มีสองทิศ (IN = ฝั่งจ่าย) — รายการรวมของผู้ดูได้ฝั่งเดียวไม่รวม WHT_CERT (กรองด้วยชนิดแยกทิศไม่ได้) ⇒ นับฝั่งรายรับไม่รวม WHT_CERT
  const revTotal = await prisma.accountDocument.count({ where: { tenantId: TID, systemId: SYS, docType: { notIn: [...EXPENSE_LIST_TYPES.map((t) => t.docType), "WHT_CERT" as never] } } });
  check("X3.3", "GET /documents (ไม่ระบุชนิด) → 200 · ไม่มีเอกสารฝั่งจ่ายสักแถว · total = จำนวนเอกสารฝั่งรายรับ", all.status === 200 && allRows.length > 0 && !allRows.some((r) => isExpenseDocType(r.type)) && all.body.page?.total === revTotal, `${all.status} rows=${allRows.length} total=${all.body.page?.total} rev=${revTotal}`);
  check("X3.3b", "positive control: คีย์ที่มี expense.view เห็นทั้งสองฝั่ง (total มากกว่า)", fullAll.status === 200 && (fullAll.body.page?.total ?? 0) > revTotal, `${fullAll.status} ${fullAll.body.page?.total}`);
  for (const [id, path] of [
    ["X3.4", `/documents/${expDoc.id}`],
    ["X3.5", `/documents/${expDoc.id}/attachments`],
    ["X3.6", `/documents/${expDoc.id}/payments`],
    ["X3.7", `/documents/${expDoc.id}/legal-warnings`],
    ["X3.8", `/documents/${expDoc.id}/approval`],
  ] as const) {
    const r = await call("GET", path, S);
    check(id, `GET ${path.replace(expDoc.id, "<EXPENSE>")} → 404 ไม่พบ (ไม่ยืนยันว่ามี)`, r.status === 404, `${r.status}`);
  }
  const rOk = await call("GET", `/documents/${expDoc.id}`, F);
  check("X3.9", "positive control: คีย์ที่มี expense.view อ่านเอกสารค่าใช้จ่ายได้ (200) · รายรับของพนักงานขายยังอ่านได้", rOk.status === 200 && (await call("GET", `/documents/${inv.id}`, S)).status === 200, `${rOk.status}`);
  const rPatch = await call("PATCH", `/documents/${expDoc.id}`, S, { note: "x" });
  check("X3.10", "PATCH เอกสารค่าใช้จ่าย → 404 (ไม่ถึง handler)", rPatch.status === 404, `${rPatch.status}`);
  const rCreate = await call("POST", "/documents", S, { type: "EXPENSE", contactId: vendor.contactId, issueDate: "2026-09-15", vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPriceSatang: 10_000, vatRateBp: 700 }] });
  check("X3.11", "POST /documents type=EXPENSE → 403 scope_missing", rCreate.status === 403, `${rCreate.status} ${JSON.stringify(rCreate.body.error ?? rCreate.body).slice(0, 120)}`);
  for (const [id, path] of [
    ["X3.12", "/payment-files"],
    ["X3.13", `/purchase-orders/${po.id}/receipt-status`],
    ["X3.14", "/overview?side=expense"],
    ["X3.15", "/documents/group-candidates?type=COMBINED_PAYMENT&contactId=" + vendor.contactId],
    ["X3.16", `/contacts/${vendor.contactId}/documents?type=EXPENSE`],
    ["X3.16b", "/inbox/drafts"],
  ] as const) {
    const r = await call("GET", path, S);
    check(id, `GET ${path.split("?")[0]!.replace(po.id, "<PO>").replace(vendor.contactId, "<ผู้ขาย>")} → 403`, r.status === 403, `${r.status}`);
  }
  const ovRev = await call("GET", "/overview?side=revenue", S);
  check("X3.17", "positive control: GET /overview?side=revenue → 200", ovRev.status === 200, `${ovRev.status}`);
  const cDocs = await call("GET", `/contacts/${vendor.contactId}/documents`, S);
  check("X3.18", "GET /contacts/<ผู้ขาย>/documents (ไม่ระบุชนิด) → 200 ไม่มีเอกสารฝั่งจ่าย", cDocs.status === 200 && !((cDocs.body.data ?? []) as { type: string }[]).some((r) => isExpenseDocType(r.type)), `${cDocs.status} ${JSON.stringify(cDocs.body.data).slice(0, 120)}`);
  const cGet = await call("GET", `/contacts/${vendor.contactId}`, S);
  check("X3.18b", "GET /contacts/<ผู้ขาย> → 200 · เอกสารล่าสุดไม่มีฝั่งจ่าย", cGet.status === 200 && !JSON.stringify(cGet.body.data ?? {}).match(/"type":"(EXPENSE|PURCHASE|PURCHASE_ORDER)"/), `${cGet.status}`);
  const rec = await call("GET", "/recurring", S);
  const recFull = await call("GET", "/recurring", F);
  const recRows = (rec.body.data ?? []) as { docType: string }[];
  const expRules = await prisma.accountRecurringRule.count({ where: { tenantId: TID, systemId: SYS, docType: { in: EXPENSE_LIST_TYPES.map((t) => t.docType) } } });
  const fullRows = (recFull.body.data ?? []) as { docType: string }[];
  check("X3.19", `GET /recurring → ไม่มีกฎฝั่งจ่าย (ร้านมีกฎฝั่งจ่าย ${expRules} กฎ · คีย์ที่มี expense.view เห็นครบ)`, rec.status === 200 && !recRows.some((r) => isExpenseDocType(r.docType)) && fullRows.filter((r) => isExpenseDocType(r.docType)).length === expRules && fullRows.length === recRows.length + expRules, `${rec.status} ${recRows.map((r) => r.docType).join(",")} | full ${fullRows.map((r) => r.docType).join(",")}`);
  const dash = await call("GET", "/dashboard", S);
  const dd = (dash.body.data ?? {}) as Record<string, unknown> & { kpi?: Record<string, unknown>; arap?: Record<string, unknown>; recent?: { type: string }[]; hidden?: string[]; pending?: Record<string, unknown> };
  check(
    "X3.20",
    "GET /dashboard: ไม่มี kpi.payable · arap.payable · topVendors · งานรอฝั่งจ่าย · เอกสารฝั่งจ่ายใน recent · hidden มี payable",
    dash.status === 200 && !("payable" in (dd.kpi ?? {})) && !("payable" in (dd.arap ?? {})) && !("topVendors" in dd) && !("poAwaitingApproval" in (dd.pending ?? {})) && !(dd.recent ?? []).some((r) => isExpenseDocType(r.type)) && (dd.hidden ?? []).includes("payable") && "receivable" in (dd.kpi ?? {}),
    `${dash.status} ${JSON.stringify({ kpi: Object.keys(dd.kpi ?? {}), arap: Object.keys(dd.arap ?? {}), hidden: dd.hidden })}`,
  );
  const dashF = await call("GET", "/dashboard", F);
  check("X3.21", "positive control: คีย์ที่มี expense.view เห็น kpi.payable + topVendors", dashF.status === 200 && "payable" in ((dashF.body.data as { kpi?: object })?.kpi ?? {}) && "topVendors" in ((dashF.body.data as object) ?? {}));
  const appr = await call("GET", "/approval/pending", S);
  check("X3.22", "GET /approval/pending → 200 ไม่มีเอกสารฝั่งจ่าย", appr.status === 200 && !JSON.stringify(appr.body.data ?? {}).match(/"docType":"(PURCHASE_ORDER|EXPENSE|PURCHASE|ASSET_PURCHASE_ORDER)"/), `${appr.status}`);

  // เครื่องมือ AI ผู้ช่วย (อ่าน) ตัดด้วยสิทธิ์ของคนถาม — ใช้ทะเบียน op เดียวกัน (ด่านเดียวกับ REST)
  const aiOps = (await import("@/lib/ai/account-ops" as string)) as Record<string, unknown>;
  const runTool = aiOps.runAccountTool as undefined | ((...a: unknown[]) => Promise<unknown>);
  check("X3.23", "เครื่องมือ AI ใช้ ACCOUNT_OPS ตัวเดียวกัน (มีด่านฝั่งจ่ายของ op เอกสารใบเดียว)", readFileSync("src/lib/modules/account/api/registry.ts", "utf8").includes(".map(withDocSideGuard)") && readFileSync("src/lib/ai/account-ops.ts", "utf8").includes("ACCOUNT_OPS"), typeof runTool);

  // ═══ X4 หน้าหลัก · โปรไฟล์ผู้ติดต่อ ═══
  console.log("\nX4 หน้าหลัก · โปรไฟล์ผู้ติดต่อ:");
  const vis = dashHomeVisibility((a) => accountCan(salesAuth, a));
  check("X4.1", "หน้าหลัก: พนักงานขายไม่เห็นการ์ดเจ้าหนี้/บิลรอจ่าย (payables=false) · เห็นลูกหนี้", vis.payables === false && vis.receivables === true, JSON.stringify(vis));
  const visM = dashHomeVisibility((a) => accountCan(authOf(manager), a));
  check("X4.2", "positive control: ผู้จัดการเห็นทั้งสองฝั่ง", visM.payables && visM.receivables);
  const uiSrc = readFileSync("src/lib/modules/account/ui.tsx", "utf8");
  check("X4.3", "ui.tsx: การ์ดค้างจ่าย/สลับเจ้าหนี้/เอกสารล่าสุด/งานรอ กรองตามฝั่ง", /seePay && <KpiCard testId="kpi-payable"/.test(uiSrc) && uiSrc.includes("recentRowsSeen.map") && uiSrc.includes("pendingSeen"));
  const { contactProfile } = await import("@/lib/modules/account/contact-profile");
  const vt = viewableDocTypesFor(salesAuth);
  const prof = await contactProfile({ tenantId: TID, systemId: SYS }, vendor.contactId, { tab: "docs", base: "", viewableTypes: vt });
  const profFull = await contactProfile({ tenantId: TID, systemId: SYS }, vendor.contactId, { tab: "docs", base: "" });
  const rowsOf = (p: typeof prof) => ((p as unknown as { docsTab?: { rows: { docType: string }[]; docTypeOptions: { value: string }[] } })?.docsTab ?? { rows: [], docTypeOptions: [] });
  check(
    "X4.4",
    "โปรไฟล์ผู้ขาย (แท็บเอกสาร) ของพนักงานขาย: ไม่มีเอกสาร/ตัวกรองฝั่งจ่าย · มุมมองเต็มมี",
    !!prof && !rowsOf(prof).rows.some((r) => isExpenseDocType(r.docType)) && !rowsOf(prof).docTypeOptions.some((o) => isExpenseDocType(o.value)) && rowsOf(profFull).rows.some((r) => isExpenseDocType(r.docType)),
    `${rowsOf(prof).rows.map((r) => r.docType).join(",")} | full ${rowsOf(profFull).rows.length}`,
  );
  const askExp = await contactProfile({ tenantId: TID, systemId: SYS }, vendor.contactId, { tab: "docs", base: "", viewableTypes: vt, docType: "EXPENSE" });
  check("X4.5", "โปรไฟล์: ขอตัวกรอง EXPENSE ตรง ๆ ก็ไม่ได้แถวฝั่งจ่าย", !rowsOf(askExp).rows.some((r) => isExpenseDocType(r.docType)));

  // ═══ X5 server action ฝั่งจ่าย (ตรวจโค้ด) ═══
  console.log("\nX5 server action ฝั่งจ่าย:");
  const code = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const expAct = code("src/lib/modules/account/expense-actions.ts");
  check("X5.1", "expense-actions.ts: ไม่มีด่าน account.doc.view|create|issue|approve (ใช้ account.expense.*)", !/assertAccountCan\(auth, "account\.doc\.(view|create|issue|approve)"\)/.test(expAct) && (expAct.match(/(assertAccountCan\(auth|assertExpenseDocId\(auth), "account\.expense\.(create|issue|approve)"/g) ?? []).length >= 8); // ORACLE-EDIT audit 1214 RV2 (MF1): action ใบเดียวใช้ assertExpenseDocId (คีย์ฝั่งจ่าย + เอกสารฝั่งจ่ายจริง) แทน assertAccountCan
  const t6 = code("src/lib/modules/account/t6-actions.ts");
  check("X5.2", "t6-actions.ts: ใบรับสินค้า = คีย์ฝั่งจ่าย · action ตามเอกสาร = assertAccountCanDocId", /createGoodsReceiptAction[\s\S]*?account\.expense\.create/.test(t6) && /issueGoodsReceiptAction[\s\S]*?account\.expense\.approve/.test(t6) && (t6.match(/assertAccountCanDocId\(/g) ?? []).length >= 5);
  check("X5.3", "กล่องขาเข้า: สร้างบันทึกค่าใช้จ่ายจากไฟล์ = account.expense.create", code("src/app/app/sys/[id]/account/documents/inbox/actions.ts").includes('assertAccountCan(auth, "account.expense.create")'));
  for (const f of ["editor-actions.ts", "group-actions.ts", "t6b-actions.ts"]) {
    const src = code(`src/lib/modules/account/${f}`);
    check("X5.4", `${f}: ด่านเอกสารทุกตัวดูฝั่ง (ไม่มี assertAccountCan doc.view|create|issue|approve ตรง ๆ)`, !/assertAccountCan\(auth, "account\.doc\.(view|create|issue|approve)"\)/.test(src), f);
  }
  const recSrc = code("src/lib/modules/account/recurring-actions.ts");
  check("X5.5", "recurring-actions.ts: กฎตามฝั่ง (assertAccountCanDoc ตอนบันทึก · assertRuleSide ตอนเปิด/ปิด/ลบ/รัน · รันเฉพาะฝั่งที่สร้างได้)", (recSrc.match(/assertRuleSide\(/g) ?? []).length >= 4 && recSrc.includes('assertAccountCanDoc(auth, "account.doc.create", s.input.docType)') && recSrc.includes("docTypes:"));

  // ═══ X6 migration ═══
  console.log("\nX6 migration 20270117100000 (ร้านทิ้ง · ข้อมูลรุ่นเดิม):");
  const tg = `qc-x6-${Date.now()}`;
  const t = await prisma.tenant.create({ data: { name: tg, slug: tg } });
  mTenant = t.id;
  const sysMod = await import("@/lib/modules/system/service");
  const accSys = await sysMod.createSystem(t.id, "ACCOUNT", "บัญชี " + tg);
  const legacyPerms: Record<string, Record<string, unknown>> = {
    salesLike: { "account.doc.view": true, "account.doc.create": true, "account.contact.manage": true, "pos.sale.void": true, _maxApproveSatang: 100 },
    createOnly: { "account.doc.create": true },
    approverLike: { "account.doc.view": true, "account.doc.issue": true, "account.doc.approve": true, "account.approve.limit": true },
    wildcard: { "account.*": true },
    noAccount: { "pos.sale.create": true },
    alreadyNew: { "account.doc.view": true, "account.expense.view": false },
  };
  const memIds: Record<string, string> = {};
  for (const [k, p] of Object.entries(legacyPerms)) {
    const u = await prisma.user.create({ data: { email: `${tg}-${k.toLowerCase()}@qc.local`, name: k } });
    const m = await prisma.membership.create({ data: { userId: u.id, tenantId: t.id, role: "STAFF", unitAccess: ["*"], permissions: p as never } });
    memIds[k] = m.id;
  }
  const legacyKeys: Record<string, string[]> = { readOnly: ["account.doc.view", "account.report.view"], issue: ["account.doc.create", "account.doc.issue", "account.payment.record"], none: ["pos.sale.read"] };
  const keyIds: Record<string, string> = {};
  for (const [k, sc] of Object.entries(legacyKeys)) {
    const row = await prisma.apiKey.create({ data: { tenantId: t.id, systemId: accSys.id, name: `x6 ${k}`, prefix: `x6${k}`.slice(0, 8), keyHash: `x6-${tg}-${k}`, scopesJson: sc } as never });
    keyIds[k] = row.id;
  }
  const legacyRoles = [
    { key: "role1", name: "ขาย", capSatang: null, cells: { revenue: { view: true, create: true }, contact: { view: true } } },
    { key: "role2", name: "อนุมัติจ่าย", capSatang: 5_000_000, cells: { expense: { view: true, approve: true }, accounting: { view: true } } },
    { key: "role3", name: "ไม่มีดู", capSatang: null, cells: { expense: { create: true } } },
  ];
  await prisma.accountSettings.updateMany({ where: { systemId: accSys.id }, data: { accountRoles: legacyRoles as never } });
  if ((await prisma.accountSettings.count({ where: { systemId: accSys.id } })) === 0) {
    await prisma.accountSettings.create({ data: { tenantId: t.id, systemId: accSys.id, accountRoles: legacyRoles as never } as never });
  }
  // คำตอบ "เดิม" (โค้ดก่อนแยก: คีย์ doc.<x> ตอบทั้งสองฝั่ง · IMPLIES create/issue/approve ⇒ view)
  const VERBS = ["view", "create", "issue", "approve"] as const;
  const oldCan = (p: Record<string, unknown>, verb: string) => {
    const has = (k: string) => p[k] === true || p["account.*"] === true;
    return has(`account.doc.${verb}`) || (verb === "view" && ["create", "issue", "approve"].some((v) => has(`account.doc.${v}`)));
  };
  const sqlText = readFileSync("prisma/migrations/20270117100000_acc_expense_side_perms/migration.sql", "utf8");
  // 🔴 ไฟล์ migration แปลงทั้งฐาน — ในข้อสอบจำกัดเฉพาะร้านทิ้ง (เติมเงื่อนไข tenantId ที่ WHERE ชั้นนอกของแต่ละคำสั่ง)
  //    ไม่งั้นสิทธิ์ของผู้ใช้ใน seed (พนักงานขาย) จะถูกเติมคีย์ฝั่งจ่ายไปด้วย (ข้อสอบอื่น/ผู้ทดสอบเพี้ยน) ◂
  const statements = sqlText
    .split(/;\s*\n/)
    .map((x) => x.replace(/^\s*--.*$/gm, "").trim())
    .filter(Boolean)
    .map((st) => st.replace(/\nWHERE jsonb_typeof\((\w+)\./, (_m, alias: string) => `\nWHERE ${alias}."tenantId" = '${t.id}' AND jsonb_typeof(${alias}.`));
  if (statements.length !== 4 || !statements.every((st) => st.includes(`"tenantId" = '${t.id}'`))) throw new Error("จำกัดคำสั่ง migration ให้อยู่ในร้านทิ้งไม่ได้ — หยุดก่อนแตะข้อมูลร้านอื่น");
  const runMigration = async () => {
    for (const st of statements) await prisma.$executeRawUnsafe(st);
  };
  await runMigration();
  const afterMem = await prisma.membership.findMany({ where: { tenantId: t.id }, select: { id: true, permissions: true } });
  const diffs: string[] = [];
  for (const [k, before] of Object.entries(legacyPerms)) {
    const after = (afterMem.find((m) => m.id === memIds[k])?.permissions ?? {}) as Record<string, unknown>;
    for (const verb of VERBS) {
      const o = oldCan(before, verb);
      const nRev = accountCanMember({ role: "STAFF", unitAccess: ["*"], permissions: after }, `account.doc.${verb}`);
      const nExp = accountCanMember({ role: "STAFF", unitAccess: ["*"], permissions: after }, `account.expense.${verb}`);
      if (k === "alreadyNew") continue; // คนที่มีคีย์ฝั่งจ่ายอยู่แล้ว (แม้เป็น false) = ข้อมูลรุ่นใหม่ — migration ไม่แตะ
      if (o !== nRev || o !== nExp) diffs.push(`${k}.${verb}: เดิม ${o} → รายรับ ${nRev} รายจ่าย ${nExp}`);
    }
    for (const kk of Object.keys(before)) if (JSON.stringify(before[kk]) !== JSON.stringify(after[kk])) diffs.push(`${k}: คีย์ ${kk} เปลี่ยน`);
  }
  check("X6.1", "สมาชิกรุ่นเดิม: ทุกคำถาม ดู/สร้าง/ออก/อนุมัติ × สองฝั่ง ตอบเท่าเดิม · คีย์อื่น (รวม pos.* · _maxApproveSatang) ไม่เปลี่ยน", diffs.length === 0, diffs.join(" | "));
  const alreadyNew = (afterMem.find((m) => m.id === memIds.alreadyNew)?.permissions ?? {}) as Record<string, unknown>;
  check("X6.2", "สมาชิกที่เจ้าของเอาติ๊กฝั่งจ่ายออกแล้ว (expense.view=false) ไม่ถูกเติมกลับ", alreadyNew["account.expense.view"] === false);
  const noAcc = (afterMem.find((m) => m.id === memIds.noAccount)?.permissions ?? {}) as Record<string, unknown>;
  check("X6.3", "สมาชิกที่ไม่มีสิทธิ์บัญชีไม่ได้อะไรเพิ่ม", JSON.stringify(noAcc) === JSON.stringify(legacyPerms.noAccount));
  const keysAfter = await prisma.apiKey.findMany({ where: { tenantId: t.id }, select: { id: true, scopesJson: true } });
  const kd: string[] = [];
  for (const [k, sc] of Object.entries(legacyKeys)) {
    const after = (keysAfter.find((r) => r.id === keyIds[k])?.scopesJson ?? []) as string[];
    const asMap = (xs: string[]) => Object.fromEntries(xs.map((x) => [x, true]));
    for (const verb of VERBS) {
      const o = oldCan(asMap(sc), verb);
      const n = accountCanMember({ role: "STAFF", unitAccess: [], permissions: asMap(after) }, `account.expense.${verb}`);
      if (o !== n) kd.push(`${k}.${verb}`);
    }
    if (!sc.every((x) => after.includes(x))) kd.push(`${k}: scope เดิมหาย`);
  }
  check("X6.4", "คีย์ API รุ่นเดิม: ได้คีย์คู่ฝั่งจ่ายตรงตามที่ถือ · scope เดิมอยู่ครบ · คีย์ไม่มีสิทธิ์บัญชีไม่เปลี่ยน", kd.length === 0, kd.join(" | "));
  const rolesAfter = (await prisma.accountSettings.findFirst({ where: { systemId: accSys.id }, select: { accountRoles: true } }))?.accountRoles as { key: string; cellsV?: number; cells: Record<string, Record<string, boolean>> }[];
  const legacyEff = (cells: Record<string, Record<string, boolean> | undefined>) => {
    // ความหมายเดิมของ resolveCells: แถวรายรับ/รายจ่ายใช้ "ดู" ร่วมกัน · ช่องของแถวใดก็ได้คีย์ doc.* ร่วม
    const v = cells.revenue?.view === true || cells.expense?.view === true;
    return { view: v, create: v && (cells.revenue?.create === true || cells.expense?.create === true), approve: v && (cells.revenue?.approve === true || cells.expense?.approve === true) };
  };
  const rd: string[] = [];
  for (const r of legacyRoles) {
    const a = rolesAfter.find((x) => x.key === r.key);
    if (!a || a.cellsV !== 2) {
      rd.push(`${r.key} ไม่เป็นรุ่น 2`);
      continue;
    }
    const keys = matrix.cellsToPermissionKeys(a.cells as never);
    const eff = legacyEff(r.cells as never);
    for (const [col, keyRev, keyExp] of [["view", "account.doc.view", "account.expense.view"], ["create", "account.doc.create", "account.expense.create"], ["approve", "account.doc.issue", "account.expense.issue"]] as const) {
      if (keys.includes(keyRev) !== eff[col] || keys.includes(keyExp) !== eff[col]) rd.push(`${r.key}.${col}`);
    }
    // ORACLE-EDIT (audit 1214 A2): ตัวอ่านในโค้ดเป็นรุ่น 3 แล้ว (ผู้ติดต่อ/สินค้า) — เทียบ "แถวรุ่น 1 อ่านด้วยโค้ด" กับ "แถวที่ SQL นี้แปลงเป็นรุ่น 2 แล้วอ่านด้วยโค้ด"
    //   (ความหมายเดิม: SQL รุ่น 1→2 = upgradeLegacyCells) · ข้อยืนยันฝั่งเอกสารด้านบน (keys ของ a.cells) ไม่เปลี่ยน
    const viaCode = matrix.cellsToPermissionKeys(matrix.parseRoles([r])[0]!.cells);
    const viaSql = matrix.cellsToPermissionKeys(matrix.parseRoles([a])[0]!.cells);
    if (JSON.stringify(viaCode) !== JSON.stringify(viaSql)) rd.push(`${r.key}: SQL ≠ upgradeLegacyCells (${viaCode.join(",")} vs ${viaSql.join(",")})`);
  }
  check("X6.5", "บทบาทรุ่นเดิม (AccountSettings.accountRoles): รุ่น 2 · คีย์ที่ได้ = ที่ได้จริงเดิมทั้งสองฝั่ง · SQL ตรงกับตัวอ่านในโค้ด", rd.length === 0, rd.join(" | "));
  const snap = JSON.stringify([await prisma.membership.findMany({ where: { tenantId: t.id }, select: { id: true, permissions: true }, orderBy: { id: "asc" } }), await prisma.apiKey.findMany({ where: { tenantId: t.id }, select: { id: true, scopesJson: true }, orderBy: { id: "asc" } }), rolesAfter]);
  await runMigration();
  const rolesAgain = (await prisma.accountSettings.findFirst({ where: { systemId: accSys.id }, select: { accountRoles: true } }))?.accountRoles;
  const snap2 = JSON.stringify([await prisma.membership.findMany({ where: { tenantId: t.id }, select: { id: true, permissions: true }, orderBy: { id: "asc" } }), await prisma.apiKey.findMany({ where: { tenantId: t.id }, select: { id: true, scopesJson: true }, orderBy: { id: "asc" } }), rolesAgain]);
  check("X6.6", "รันซ้ำ = ไม่เปลี่ยนอะไร (idempotent)", snap === snap2);

  // ═══ X7 แม่แบบ ═══
  console.log("\nX7 แม่แบบบทบาท:");
  const presetKeys = (k: string) => matrix.cellsToPermissionKeys(matrix.ROLE_PRESETS.find((p) => p.key === k)!.cells);
  check("X7.1", "แม่แบบ 'พนักงานขาย' = รายรับอย่างเดียว (ไม่มี account.expense.*)", !presetKeys("sales").some((k) => k.startsWith("account.expense.")) && presetKeys("sales").includes("account.doc.view"));
  check("X7.2", "แม่แบบ 'ดูอย่างเดียว' / 'ผู้อนุมัติ' / 'ผู้ดูแลบัญชี' มีฝั่งจ่ายตามแถวที่ติ๊ก", presetKeys("readonly").includes("account.expense.view") && presetKeys("approver").includes("account.expense.approve") && presetKeys("accountant").includes("account.expense.create"));
} catch (e) {
  findings.push(`เกิดข้อผิดพลาด: ${(e as Error).stack ?? e}`);
  console.log("  ❌ " + ((e as Error).stack ?? e));
} finally {
  if (cleanupKeys.length) await prisma.apiKey.deleteMany({ where: { id: { in: cleanupKeys } } });
  if (mTenant) {
    await prisma.apiKey.deleteMany({ where: { tenantId: mTenant } });
    const users = await prisma.membership.findMany({ where: { tenantId: mTenant }, select: { userId: true } });
    await prisma.membership.deleteMany({ where: { tenantId: mTenant } });
    await prisma.user.deleteMany({ where: { id: { in: users.map((u) => u.userId) } } });
    await prisma.accountSettings.deleteMany({ where: { tenantId: mTenant } }).catch(() => undefined);
    await prisma.appSystem.deleteMany({ where: { tenantId: mTenant } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: mTenant } }).catch((e: Error) => console.log("  (ลบร้านทิ้งไม่หมด: " + e.message.slice(0, 120) + ")"));
  }
  await prisma.$disconnect();
}
console.log(`\n${findings.length === 0 ? "✅" : "❌"} ผ่าน ${passed} ข้อ · พบปัญหา ${findings.length} ข้อ`);
if (findings.length) {
  for (const f of findings) console.log("   - " + f);
  process.exit(1);
}
