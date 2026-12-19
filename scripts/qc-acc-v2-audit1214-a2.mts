// QC audit 1214 สายแก้ A2 — งานสิทธิ์/ข้อมูลรั่วที่ S2-A ค้างไว้
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC> pnpm exec tsx scripts/qc-acc-v2-audit1214-a2.mts
//   ใช้ร้าน QC จาก seed-acc-v2-qc.mts (scripts/acc-v2-expected.json) — ผู้ใช้/คีย์/ร้านทิ้งที่ข้อสอบสร้าง ลบตอนจบ
//   ส่วน H/RT ยิง HTTP ที่ QC_BASE (ปริยาย http://127.0.0.1:3216 · ต้องเป็น build ของโค้ดนี้) — เซิร์ฟเวอร์ไม่ตอบ = ตกข้อ H0 (ไม่ข้ามเงียบ)
//   A2_ONLY=CV,H รันเฉพาะส่วน
//   CV  (ข้อ 1 · H-09b) แยก ดู/จัดการ ผู้ติดต่อ+สินค้า: คีย์ · IMPLIES · ตารางสิทธิ์รุ่น 3 + อัปเกรดรุ่นเดิม · แม่แบบ · ทะเบียนหน้า ·
//       REST (= เครื่องมือ AI · ทะเบียน op เดียวกัน) · migration 20270119100000 บนข้อมูลรุ่นเดิม (ร้านทิ้ง) ก่อน/หลัง + รันซ้ำ
//   H   (ข้อ 1) หน้าเว็บจริงบน 3216: ผู้ดูอย่างเดียวเปิด ผู้ติดต่อ/สินค้า ได้ · ไม่มีปุ่มเพิ่ม/นำเข้า · หน้าสต็อก/รวมซ้ำ = ไม่พบ · เจ้าของมีปุ่ม
//   PAY (ข้อ 2 · มติข้อ 12) ใบสำคัญเงินเดือนจาก HR (ร้านทิ้ง): ผู้ไม่มี hr.payroll.read เห็นบรรทัดเดียว/ป้าย — สมุดรายวัน รายการ/ใบ/สมุดพิมพ์ ·
//       แยกประเภท (ยอดคงไว้) · ZIP สมุด · ชุดปิดบัญชี · REST (= AI) · ยอดรวม/งบทดลองไม่เปลี่ยน · positive control ผู้มีสิทธิ์เห็นครบ
//   SO  (ข้อ 4) ลงนามปิดงวดผ่านคีย์ = ผู้ออกคีย์ · OWNER ผ่านคีย์ได้เมื่อผู้ออกเป็นเจ้าของ · คีย์ไม่รู้ผู้ออก = ปฏิเสธ
//   RT  (ข้อ 3) ทดสอบรันจริงของสิ่งที่ S2-A ตรวจแค่อ่านโค้ด (HTTP ที่ QC_BASE · ร้านทิ้ง): ZIP สมุด (สิทธิ์ · 5 ครั้ง/ชม. · log ลบร้านเฉพาะ ?download=1) ·
//       ชุดปิดบัญชี (สิทธิ์) · server action เช็ค/สินทรัพย์ (คีย์เฉพาะขั้น · ยิงด้วย $ACTION_ID_ ตามทะเบียน .next) · financial_summary ตามสาขา · Origin ของอัปโหลด
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; QC: { expectedPath: string } };
const { host } = accEnv.loadQcEnv();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

let passed = 0;
const findings: string[] = [];
const chk = (id: string, name: string, ok: boolean, detail: unknown = "") => {
  if (ok) {
    passed++;
    console.log(`  ✅ [${id}] ${name}`);
  } else {
    const d = typeof detail === "string" ? detail : JSON.stringify(detail)?.slice(0, 600);
    findings.push(`[${id}] ${name} — ${d}`);
    console.log(`  ❌ [${id}] ${name} — ${d}`);
  }
};
console.log(`\n===== QC audit 1214 A2 =====\n🗄️  DB QC: ${host}\n`);
const ONLY = (process.env.A2_ONLY ?? "").split(",").filter(Boolean);
const on = (sec: string) => ONLY.length === 0 || ONLY.includes(sec);
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";

const E = JSON.parse(readFileSync(accEnv.QC.expectedPath, "utf8")) as { tenantId: string; systemId: string; ownerUserId: string };
const TID = E.tenantId;
const SYS = E.systemId;
const { prisma } = await import("@/lib/core/db");
const cleanup = { keys: [] as string[], users: [] as string[], tenants: [] as string[] };
let fixtureTid = "";
const stamp = Date.now().toString(36);

const ak: Any = await import("@/lib/api-keys/service" as string);
const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
const call = async (method: string, path: string, key: string, body?: unknown) => {
  const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : { "idempotency-key": `a2-${Date.now()}-${Math.random().toString(16).slice(2)}` }) };
  let b: string | undefined;
  if (body !== undefined) {
    b = JSON.stringify(body);
    headers["content-type"] = "application/json";
  }
  const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
  const segs = path.split("?")[0]!.split("/").filter(Boolean);
  const res = await route[method]!(req, { params: Promise.resolve({ path: segs }) });
  const text = await res.text();
  let parsed: Any = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = { _raw: text };
  }
  return { status: res.status as number, body: parsed };
};
/** คีย์ของร้าน QC ที่ "ผู้ออก" ถือสิทธิ์ครบ (เจ้าของ) — ไม่งั้นด่าน "คีย์กว้างกว่าผู้ออก" ตัดก่อนถึงด่านที่ต้องการทดสอบ */
const mkKey = async (name: string, scopes: string[]) => {
  const k = await ak.createApiKey({ tenantId: TID }, `A2 ${name} ${stamp}`, { scopes, systemId: SYS, createdById: E.ownerUserId });
  cleanup.keys.push(k.id);
  return k.rawKey as string;
};
const mkStaff = async (tag: string, permissions: Record<string, unknown>) => {
  const u = await prisma.user.create({ data: { email: `a2-${tag}-${stamp}@qc.local`, name: `A2 ${tag}` } });
  cleanup.users.push(u.id);
  const m = await prisma.membership.create({ data: { userId: u.id, tenantId: TID, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date(), permissions: permissions as never } });
  return { id: u.id, mid: m.id };
};
const mintSession = async (userId: string) => {
  const token = "a2" + randomBytes(24).toString("hex");
  const ttl = new Date(Date.now() + 2 * 3600_000);
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "qc-a2", idleExpiresAt: ttl, expiresAt: ttl } });
  return token;
};
const http = async (path: string, token: string, init: RequestInit = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    redirect: "manual",
    ...init,
    headers: { cookie: `shark_session=${token}; shark_tenant=${TID}`, ...(init.headers as Record<string, string> | undefined) },
  });
  const ct = res.headers.get("content-type") ?? "";
  const body = ct.includes("text") || ct.includes("json") ? await res.text() : "";
  return { status: res.status, body, headers: res.headers };
};

try {
  const access: Any = await import("@/lib/modules/account/access" as string);
  const PM: Any = await import("@/lib/modules/account/permissions-matrix" as string);
  const { ACCOUNT_PAGE_PERMISSIONS } = await import("@/lib/modules/account/guard");
  const member = (permissions: Record<string, unknown>) => ({ role: "STAFF", unitAccess: ["*"], permissions });
  const can = (p: Record<string, unknown>, a: string) => access.accountCanMember(member(p), a) as boolean;

  // ═══ CV — ข้อ 1 ═══
  if (on("CV")) {
    console.log("CV1 คีย์ + IMPLIES:");
    chk("CV1.1", "คีย์ใหม่ account.contact.view / account.product.view อยู่ในทะเบียนกลาง", ["account.contact.view", "account.product.view"].every((k) => PM.ACCOUNT_PERMISSION_KEYS.includes(k)), PM.ACCOUNT_PERMISSION_KEYS);
    chk("CV1.2", "จัดการ ⇒ ดู (contact.manage · contact.merge · product.manage)", can({ "account.contact.manage": true }, "account.contact.view") && can({ "account.contact.merge": true }, "account.contact.view") && can({ "account.product.manage": true }, "account.product.view"));
    chk("CV1.3", "ดู ⇏ จัดการ/รวม · ข้ามหมวดไม่ได้", !can({ "account.contact.view": true }, "account.contact.manage") && !can({ "account.contact.view": true }, "account.contact.merge") && !can({ "account.product.view": true }, "account.product.manage") && !can({ "account.contact.manage": true }, "account.product.view"));

    console.log("\nCV2 ตารางสิทธิ์รุ่น 3 + แม่แบบ:");
    const keysOf = (cells: unknown) => PM.cellsToPermissionKeys(cells) as string[];
    const preset = (k: string) => keysOf(PM.ROLE_PRESETS.find((p: Any) => p.key === k)!.cells);
    chk("CV2.1", "ช่อง: ผู้ติดต่อ ดู=view · สร้าง=manage · อนุมัติ=merge ; สินค้า ดู=view · สร้าง=manage", JSON.stringify(keysOf({ contact: { view: true } })) === '["account.contact.view"]' && JSON.stringify(keysOf({ contact: { view: true, create: true } })) === '["account.contact.manage","account.contact.view"]' && keysOf({ contact: { view: true, approve: true } }).includes("account.contact.merge") && JSON.stringify(keysOf({ product: { view: true } })) === '["account.product.view"]' && keysOf({ product: { view: true, create: true } }).includes("account.product.manage"));
    chk("CV2.2", "แม่แบบ 'ดูอย่างเดียว': ผู้ติดต่อ/สินค้า = ดูเท่านั้น", preset("readonly").includes("account.contact.view") && preset("readonly").includes("account.product.view") && !preset("readonly").some((k) => /contact\.(manage|merge)|product\.manage/.test(k)), preset("readonly"));
    chk("CV2.3", "แม่แบบ 'ผู้ดูแลบัญชี': ผู้ติดต่อ จัดการ+รวม · สินค้า จัดการ (เท่าเดิม)", ["account.contact.manage", "account.contact.merge", "account.product.manage"].every((k) => preset("accountant").includes(k)), preset("accountant"));
    chk("CV2.4", "แม่แบบ 'พนักงานขาย' (ตามช่องที่ติ๊ก): ผู้ติดต่อ สร้าง/แก้ได้ ไม่รวมซ้ำ · สินค้า ดูอย่างเดียว", preset("sales").includes("account.contact.manage") && !preset("sales").includes("account.contact.merge") && preset("sales").includes("account.product.view") && !preset("sales").includes("account.product.manage"), preset("sales"));
    chk("CV2.5", "ROLE_CELLS_VERSION = 3", PM.ROLE_CELLS_VERSION === 3, PM.ROLE_CELLS_VERSION);
    // อัปเกรดตอนอ่าน — สิทธิ์ที่ได้จริงเท่าเดิมทุกรูปแบบรุ่นเดิม (รุ่น 2: ดู=manage · สร้าง=merge+manage · สินค้าดู=manage · รุ่น 1: รายรับ/รายจ่ายใช้ ดู/สร้าง/อนุมัติ ร่วม)
    const roleKeys = (r: Any) => keysOf(PM.parseRoles([{ key: "r1", name: "x", capSatang: null, ...r }])[0].cells);
    const v2 = (cells: Any) => roleKeys({ cells, cellsV: 2 });
    const has = (ks: string[], k: string) => ks.includes(k);
    const legacy: [string, Any, (ks: string[]) => boolean][] = [
      ["v2 ผู้ติดต่อดู", { contact: { view: true } }, (ks) => has(ks, "account.contact.manage") && !has(ks, "account.contact.merge")],
      ["v2 ผู้ติดต่อดู+สร้าง", { contact: { view: true, create: true } }, (ks) => has(ks, "account.contact.manage") && has(ks, "account.contact.merge")],
      ["v2 ผู้ติดต่อสร้างไม่มีดู", { contact: { create: true } }, (ks) => !ks.some((k) => k.startsWith("account.contact."))],
      ["v2 สินค้าดู", { product: { view: true } }, (ks) => has(ks, "account.product.manage")],
      ["v2 รายรับดู (ไม่มีแถวผู้ติดต่อ)", { revenue: { view: true } }, (ks) => has(ks, "account.contact.view") && has(ks, "account.product.view") && !has(ks, "account.contact.manage") && !has(ks, "account.product.manage")],
      ["v2 รายจ่ายดูอย่างเดียว", { expense: { view: true } }, (ks) => !ks.some((k) => /contact|product/.test(k))],
      ["v2 'readonly' เดิม", { revenue: { view: true }, expense: { view: true }, contact: { view: true }, product: { view: true } }, (ks) => has(ks, "account.contact.manage") && has(ks, "account.product.manage")],
    ];
    const bad = legacy.filter(([, cells, ok]) => !ok(v2(cells))).map(([n, cells]) => `${n}: ${v2(cells).join(",")}`);
    const v1 = roleKeys({ cells: { revenue: { view: true, create: true }, contact: { view: true } } }); // ไม่มี cellsV = รุ่น 1
    if (!(has(v1, "account.expense.create") && has(v1, "account.contact.manage") && has(v1, "account.product.view"))) bad.push(`v1: ${v1.join(",")}`);
    const v3 = roleKeys({ cells: { contact: { view: true }, product: { view: true } }, cellsV: 3 });
    if (JSON.stringify(v3) !== '["account.contact.view","account.product.view"]') bad.push(`v3 ถูกขยายซ้ำ: ${v3.join(",")}`);
    const junk = roleKeys({ cells: { contact: { view: true, approve: true }, product: { view: true, create: true } }, cellsV: 2 }); // ช่องที่ไม่มีในรุ่น 2 ไม่นับ
    if (has(junk, "account.contact.merge")) bad.push(`v2 ช่องอนุมัติผู้ติดต่อ (ไม่มีในรุ่น 2) ถูกนับ: ${junk.join(",")}`);
    chk("CV2.6", "บทบาทรุ่นเดิม (1/2) อ่านแล้วได้สิทธิ์จริงเท่าเดิม · รุ่น 3 ไม่ขยายซ้ำ · ช่องที่รุ่น 2 ไม่มีไม่นับ", bad.length === 0, bad.join(" | "));
    const cellsOfMgr = PM.permissionKeysToCells({ "account.contact.manage": true, "account.product.manage": true });
    chk("CV2.7", "อ่านสิทธิ์รายคนกลับเป็นตาราง: ถือ manage อย่างเดียว ⇒ ช่อง ดู+สร้าง ติ๊ก (บันทึกซ้ำไม่ล้างแถว)", cellsOfMgr.contact?.view === true && cellsOfMgr.contact?.create === true && cellsOfMgr.product?.view === true && cellsOfMgr.product?.create === true && JSON.stringify(keysOf(cellsOfMgr)) === '["account.contact.manage","account.contact.view","account.product.manage","account.product.view"]', cellsOfMgr);

    console.log("\nCV3 ทะเบียนหน้า + ผู้ช่วย AI:");
    const pg = ACCOUNT_PAGE_PERMISSIONS as Record<string, string>;
    chk("CV3.1", "หน้า ผู้ติดต่อ/ภาพรวม/โปรไฟล์ = contact.view · สินค้า = product.view", ["contacts/page.tsx", "contacts/overview/page.tsx", "contacts/[contactId]/page.tsx"].every((k) => pg[k] === "account.contact.view") && pg["products/page.tsx"] === "account.product.view");
    chk("CV3.2", "หน้า รวมผู้ติดต่อซ้ำ = merge · หน่วยนับ/ใบเบิก/ปรับต้นทุน/คืนสินค้า = product.manage", pg["contacts/merge/page.tsx"] === "account.contact.merge" && ["units/page.tsx", "goods-issue/page.tsx", "goods-issue/new/page.tsx", "cost-adjustment/page.tsx", "cost-adjustment/new/page.tsx", "goods-issue/return/new/page.tsx"].every((k) => pg[k] === "account.product.manage"));
    const src = (p: string) => readFileSync(p, "utf8");
    const pageFile = (sub: string) => src(`src/app/app/sys/[id]/account/${sub}`);
    chk("CV3.3", "ไฟล์หน้าใช้คีย์ตรงทะเบียน (contacts ×3 · products)", /can: "account\.contact\.view"/.test(pageFile("contacts/page.tsx")) && /can: "account\.contact\.view"/.test(pageFile("contacts/overview/page.tsx")) && /can: "account\.contact\.view"/.test(pageFile("contacts/[contactId]/page.tsx")) && /requireAccountPage\(id, "account\.product\.view"\)/.test(pageFile("products/page.tsx")));
    const acts = src("src/lib/modules/account/actions.ts");
    const fnBody = (text: string, name: string) => text.slice(text.indexOf(`function ${name}`), text.indexOf("\n}\n", text.indexOf(`function ${name}`)));
    chk("CV3.4", "action: แท็บโปรไฟล์ = contact.view · บันทึก/ปิดใช้งาน/กลุ่ม/เชื่อม = contact.manage · รวม = merge", /account\.contact\.view/.test(fnBody(acts, "loadContactProfileAction")) && ["saveContactAction", "archiveContactAction", "createContactGroupAction", "addContactsToGroupAction", "linkContactAction", "dbdLookupAction"].every((f) => /assertAccountCan\(auth, "account\.contact\.manage"\)/.test(fnBody(acts, f))) && /account\.contact\.merge/.test(fnBody(acts, "mergeContactsAction")));
    const pacts = src("src/lib/modules/account/product-actions.ts");
    chk("CV3.5", "action สินค้า (บันทึก/ยอดยกมา/หน่วย/หมวด/สต็อก) = product.manage", ["saveProductAction", "addOpeningLotAction", "createUnitAction", "createCategoryAction", "createGoodsMovementAction", "approveGoodsMovementAction", "createCostAdjustmentAction"].every((f) => /assertAccountCan\(auth, "account\.product\.manage"\)/.test(fnBody(pacts, f))));
    const ed = src("src/lib/modules/account/editor-actions.ts");
    chk("CV3.6", "ตัวเลือกในฟอร์ม: ค้นผู้ติดต่อ/สินค้า = ดู หรือ สร้างเอกสารฝั่งใดฝั่งหนึ่ง · สร้างผู้ติดต่อจากฟอร์ม = contact.manage", /account\.contact\.view"\)\) assertAccountCanCreateAnySide/.test(fnBody(ed, "searchContactsAction")) && /account\.product\.view"\)\) assertAccountCanCreateAnySide/.test(fnBody(ed, "searchProductsAction")) && /assertAccountCan\(auth, "account\.contact\.manage"\)/.test(src("src/lib/modules/account/contact-modal-actions.ts")) && /canManageContacts=\{accountCan\(auth, "account\.contact\.manage"\)\}/.test(src("src/lib/modules/account/DocEditorPage.tsx")) && /onCreate=\{props\.canManageContacts === false \? undefined : openContactModal\}/.test(src("src/components/account-v2/DocEditorV2.tsx")));
    const aiOps = src("src/lib/ai/account-ops.ts");
    chk("CV3.7", "ชุดอ่านของผู้ช่วย AI มี contact.view + product.view (ตัดด้วยสิทธิ์ผู้ถาม)", /"account\.contact\.view",\s*\n\s*"account\.product\.view"/.test(aiOps));
    const scopes: Any = await import("@/lib/api-keys/scopes" as string);
    chk("CV3.8", "ชุดคีย์สำเร็จรูป read-only มี contact.view + product.view", ["account.contact.view", "account.product.view"].every((k) => scopes.expandBundles(["read-only"]).includes(k)), scopes.expandBundles(["read-only"]));

    console.log("\nCV4 REST (= เครื่องมือ AI) ด้วยคีย์:");
    const contactId = (await prisma.accountContact.findFirst({ where: { tenantId: TID, systemId: SYS, archivedAt: null }, select: { id: true } }))!.id;
    const productId = (await prisma.accountProduct.findFirst({ where: { tenantId: TID, systemId: SYS, archivedAt: null }, select: { id: true } }))!.id;
    const kView = await mkKey("view", ["account.contact.view", "account.product.view"]);
    const kDocView = await mkKey("docview", ["account.doc.view"]);
    const kCreate = await mkKey("create", ["account.doc.create"]);
    const kManage = await mkKey("manage", ["account.contact.manage", "account.product.manage"]);
    const st = async (m: string, p: string, k: string, b?: unknown) => (await call(m, p, k, b)).status;
    const viewReads = { list: await st("GET", "/contacts", kView), get: await st("GET", `/contacts/${contactId}`, kView), docs: await st("GET", `/contacts/${contactId}/documents`, kView), groups: await st("GET", "/contact-groups", kView), plist: await st("GET", "/products", kView), pget: await st("GET", `/products/${productId}`, kView), mov: await st("GET", `/products/${productId}/movements`, kView), lots: await st("GET", `/products/${productId}/opening-lots`, kView), units: await st("GET", "/units", kView) };
    chk("CV4.1", "คีย์ 'ดู' อ่านผู้ติดต่อ/สินค้าได้ครบ (list/get/documents/groups · products list/get/movements/opening-lots · units)", Object.values(viewReads).every((s) => s === 200), viewReads);
    const viewWrites = {
      ccreate: await st("POST", "/contacts", kView, { name: `A2 ห้ามสร้าง ${stamp}`, kind: "CUSTOMER", legalType: "PERSON" }),
      cupdate: await st("PATCH", `/contacts/${contactId}`, kView, { note: "x" }),
      cgroup: await st("POST", "/contact-groups", kView, { name: `A2 ${stamp}` }),
      pcreate: await st("POST", "/products", kView, { name: `A2 ห้ามสร้าง ${stamp}`, type: "SERVICE" }),
      pupdate: await st("PATCH", `/products/${productId}`, kView, { name: "x" }),
      merge: await st("GET", "/contacts/merge-candidates", kView),
    };
    chk("CV4.2", "คีย์ 'ดู' สร้าง/แก้/กลุ่ม/รวม ไม่ได้ (403)", Object.values(viewWrites).every((s) => s === 403), viewWrites);
    const createOnly = { list: await st("GET", "/contacts?q=a", kCreate), plist: await st("GET", "/products?q=a", kCreate), get: await st("GET", `/contacts/${contactId}`, kCreate), pget: await st("GET", `/products/${productId}`, kCreate) };
    chk("CV4.3", "คีย์ 'สร้างเอกสาร' อย่างเดียว: ค้น/เลือกผู้ติดต่อ+สินค้าได้ (เท่าตัวเลือกในฟอร์ม) · เปิดโปรไฟล์/รายละเอียดไม่ได้", createOnly.list === 200 && createOnly.plist === 200 && createOnly.get === 403 && createOnly.pget === 403, createOnly);
    const docOnly = { list: await st("GET", "/contacts", kDocView), get: await st("GET", `/contacts/${contactId}`, kDocView), plist: await st("GET", "/products", kDocView) };
    chk("CV4.4", "คีย์ใหม่ที่ถือ doc.view อย่างเดียว (ไม่มีคีย์ดูผู้ติดต่อ/สินค้า) อ่านผู้ติดต่อ/สินค้าไม่ได้ — REST ตามหน้าจอ", Object.values(docOnly).every((s) => s === 403), docOnly);
    const mgr = { ccreate: await call("POST", "/contacts", kManage, { name: `A2 ทดสอบ ${stamp}`, kind: "CUSTOMER", legalType: "PERSON" }), list: await st("GET", "/contacts", kManage) };
    const newCid = mgr.ccreate.body?.data?.id;
    chk("CV4.5", "positive control: คีย์จัดการสร้างผู้ติดต่อได้ + อ่านรายการได้ (manage ⇒ view)", [200, 201].includes(mgr.ccreate.status) && !!newCid && mgr.list === 200, { s: mgr.ccreate.status, b: mgr.ccreate.body?.error });
    if (newCid) await prisma.accountContact.delete({ where: { id: newCid } }).catch(() => undefined);

    console.log("\nCV5 migration 20270119100000 (ร้านทิ้ง · ข้อมูลรุ่นเดิม · ก่อน/หลังทุกทางเข้า):");
    const { SURFACES } = (await import("./acc-a2-surfaces.mts" as string)) as { SURFACES: Record<string, [readonly string[], readonly string[]]> };
    const tg = `qc-a2cv5-${stamp}`;
    const t = await prisma.tenant.create({ data: { name: tg, slug: tg } });
    cleanup.tenants.push(t.id);
    const sysMod: Any = await import("@/lib/modules/system/service" as string);
    const accSys = await sysMod.createSystem(t.id, "ACCOUNT", "บัญชี " + tg);
    const legacyPerms: Record<string, Record<string, unknown>> = {
      docView: { "account.doc.view": true },
      docCreate: { "account.doc.create": true, "pos.sale.void": true, _maxApproveSatang: 100 },
      issuer: { "account.doc.issue": true },
      expenseOnly: { "account.expense.view": true, "account.expense.create": true },
      contactMgr: { "account.contact.manage": true },
      mergeOnly: { "account.contact.merge": true },
      productMgr: { "account.product.manage": true },
      salesLike: { "account.doc.view": true, "account.doc.create": true, "account.contact.manage": true, "account.product.manage": true },
      wildcard: { "account.*": true },
      noAccount: { "pos.sale.create": true },
      alreadyNew: { "account.doc.view": true, "account.contact.view": false },
    };
    const memIds: Record<string, string> = {};
    for (const [k, p] of Object.entries(legacyPerms)) {
      const u = await prisma.user.create({ data: { email: `${tg}-${k.toLowerCase()}@qc.local`, name: k } });
      cleanup.users.push(u.id);
      const m = await prisma.membership.create({ data: { userId: u.id, tenantId: t.id, role: "STAFF", unitAccess: ["*"], permissions: p as never } });
      memIds[k] = m.id;
    }
    const inv = await prisma.staffInvite.create({ data: { tenantId: t.id, phone: "+66800000000", name: "a2 invite", role: "STAFF", codeHash: `a2-${tg}`, invitedById: E.ownerUserId, expiresAt: new Date(Date.now() + 86400_000), permissions: { "account.doc.view": true } } }).catch((e: Error) => {
      console.log("  (สร้างคำเชิญทดสอบไม่ได้: " + e.message.slice(0, 160) + ")");
      return null;
    });
    const legacyKeys: Record<string, string[]> = { readOnly: ["account.doc.view", "account.report.view"], create: ["account.doc.create"], expenseOnly: ["account.expense.view"], mgr: ["account.contact.manage", "account.product.manage"], none: ["pos.sale.read"] };
    const keyIds: Record<string, string> = {};
    for (const [k, sc] of Object.entries(legacyKeys)) {
      const row = await prisma.apiKey.create({ data: { tenantId: t.id, systemId: accSys.id, name: `a2 ${k}`, prefix: `a2${k}`.slice(0, 8), keyHash: `a2-${tg}-${k}`, scopesJson: sc } as never });
      keyIds[k] = row.id;
    }
    const legacyRoles = [
      { key: "role1", name: "ขาย (รุ่น 2)", capSatang: null, cellsV: 2, cells: { revenue: { view: true, create: true }, contact: { view: true }, product: { view: true } } },
      { key: "role2", name: "ผู้ดูแล (รุ่น 2)", capSatang: null, cellsV: 2, cells: { revenue: { view: true }, expense: { view: true }, contact: { view: true, create: true }, product: { view: true } } },
      { key: "role3", name: "อนุมัติจ่าย (รุ่น 2)", capSatang: 5_000_000, cellsV: 2, cells: { expense: { view: true, approve: true } } },
      { key: "role4", name: "ผู้ติดต่อไม่มีดู (รุ่น 2)", capSatang: null, cellsV: 2, cells: { contact: { create: true } } },
      { key: "role5", name: "รุ่น 1", capSatang: null, cells: { revenue: { view: true }, contact: { view: true } } },
      { key: "role6", name: "รุ่น 3 แล้ว", capSatang: null, cellsV: 3, cells: { contact: { view: true } } },
    ];
    await prisma.accountSettings.updateMany({ where: { systemId: accSys.id }, data: { accountRoles: legacyRoles as never } });
    if ((await prisma.accountSettings.count({ where: { systemId: accSys.id } })) === 0) await prisma.accountSettings.create({ data: { tenantId: t.id, systemId: accSys.id, accountRoles: legacyRoles as never } as never });
    // คำตอบ "เดิม" ของทุกทางเข้า = ข้อกำหนดเดิม (SURFACES[..][0]) ประเมินด้วยกติกาโค้ดเดิม (IMPLIES เดิมไม่มี manage ⇒ view — ข้อกำหนดเดิมไม่ใช้คีย์ view อยู่แล้ว)
    const evalSurfaces = (p: Record<string, unknown>, idx: 0 | 1) => Object.fromEntries(Object.entries(SURFACES).map(([s, r]) => [s, r[idx].some((k) => can(p, k))]));
    const oldRoleKeys = (r: Any) => {
      // ความหมายรุ่น 2: ผู้ติดต่อ ดู = manage · สร้าง = merge+manage · สินค้า ดู = manage ; รุ่น 1 ผ่าน upgradeLegacyCells ก่อน (ฝั่งเอกสาร)
      const c = r.cellsV === 2 || r.cellsV === undefined ? (r.cellsV === undefined ? PM.upgradeLegacyCells(r.cells) : r.cells) : null;
      if (!c) return null;
      const out: Record<string, boolean> = {};
      const docKeys = keysOf({ revenue: c.revenue, expense: c.expense, finance: c.finance, accounting: c.accounting, document: c.document, settings: c.settings });
      for (const k of docKeys) out[k] = true;
      if (c.contact?.view) out["account.contact.manage"] = true;
      if (c.contact?.view && c.contact?.create) out["account.contact.merge"] = true;
      if (c.product?.view) out["account.product.manage"] = true;
      return out;
    };
    const sqlText = readFileSync("prisma/migrations/20270119100000_acc_contact_product_view/migration.sql", "utf8");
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
    const lost: string[] = [];
    const gained: string[] = [];
    const compare = (label: string, before: Record<string, unknown>, after: Record<string, unknown>) => {
      const o = evalSurfaces(before, 0);
      const n = evalSurfaces(after, 1);
      for (const s of Object.keys(SURFACES)) {
        if (o[s] && !n[s]) lost.push(`${label} · ${s}`);
        if (!o[s] && n[s]) gained.push(`${label} · ${s}`);
      }
    };
    for (const [k, before] of Object.entries(legacyPerms)) {
      const after = (afterMem.find((m) => m.id === memIds[k])?.permissions ?? {}) as Record<string, unknown>;
      if (k !== "alreadyNew") compare(`สมาชิก ${k}`, before, after);
      for (const kk of Object.keys(before)) if (JSON.stringify(before[kk]) !== JSON.stringify(after[kk])) lost.push(`สมาชิก ${k}: คีย์เดิม ${kk} เปลี่ยน`);
    }
    const keysAfter = await prisma.apiKey.findMany({ where: { tenantId: t.id }, select: { id: true, scopesJson: true } });
    const asMap = (xs: string[]) => Object.fromEntries(xs.map((x) => [x, true]));
    for (const [k, sc] of Object.entries(legacyKeys)) {
      const after = (keysAfter.find((r) => r.id === keyIds[k])?.scopesJson ?? []) as string[];
      compare(`คีย์ ${k}`, asMap(sc), asMap(after));
      if (!sc.every((x) => after.includes(x))) lost.push(`คีย์ ${k}: scope เดิมหาย`);
    }
    if (inv) {
      const invAfter = (await prisma.staffInvite.findUnique({ where: { id: inv.id }, select: { permissions: true } }))?.permissions as Record<string, unknown>;
      compare("คำเชิญ", { "account.doc.view": true }, invAfter ?? {});
    }
    const rolesAfter = (await prisma.accountSettings.findFirst({ where: { systemId: accSys.id }, select: { accountRoles: true } }))?.accountRoles as Any[];
    const rd: string[] = [];
    for (const r of legacyRoles) {
      const a = rolesAfter.find((x: Any) => x.key === r.key);
      const viaCode = keysOf(PM.parseRoles([r])[0].cells);
      const viaSqlThenCode = keysOf(PM.parseRoles([a])[0].cells);
      if (JSON.stringify(viaCode) !== JSON.stringify(viaSqlThenCode)) rd.push(`${r.key}: SQL ≠ โค้ด (${viaSqlThenCode.join(",")} vs ${viaCode.join(",")})`);
      if (r.cellsV === 2 && a.cellsV !== 3) rd.push(`${r.key}: ไม่เป็นรุ่น 3 (${a.cellsV})`);
      const canon = (v: unknown): unknown => (Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([x], [y]) => x.localeCompare(y)).map(([k, x]) => [k, canon(x)])) : v); // jsonb เรียงคีย์ใหม่
      if (r.cellsV !== 2 && JSON.stringify(canon(a)) !== JSON.stringify(canon(r))) rd.push(`${r.key}: SQL แตะแถวที่ไม่ใช่รุ่น 2`);
      const old = oldRoleKeys(r);
      if (old) compare(`บทบาท ${r.key}`, old, asMap(viaCode));
    }
    chk("CV5.1", "ไม่มีผู้ถือสิทธิ์ใด (สมาชิก · คำเชิญ · คีย์ · บทบาท) เสียทางเข้าใด · คีย์เดิมทุกตัวคงอยู่", lost.length === 0, lost.join(" | "));
    // ทางเข้าอ่านอย่างเดียว (ที่เหลือคือทางเขียน — ห้ามได้เพิ่ม)
    const READ_SURFACES = new Set(["page.contacts(list/profile/overview)", "page.products", "action.contact.profile-tabs", "editor.picker.contact", "editor.picker.product", "rest.contacts.list", "rest.contacts.get/documents/groups", "rest.products.list/units/categories/warehouses", "rest.products.get/movements/bundle/opening-lots"]);
    const writeGains = gained.filter((g) => !READ_SURFACES.has(g.split(" · ")[1] ?? ""));
    chk("CV5.2", "ทางเข้าที่ได้เพิ่ม = อ่านอย่างเดียวเท่านั้น (ไม่มีใครได้ทางเขียน/รวม/จัดการเพิ่ม)", writeGains.length === 0, writeGains.join(" | "));
    console.log(`     (ได้เพิ่ม ${gained.length} รายการ: ${gained.join(" · ")})`);
    chk("CV5.3", "บทบาท: รุ่น 2 → 3 · SQL = ตัวอ่านในโค้ด · รุ่น 1/3 ไม่ถูก SQL แตะ", rd.length === 0, rd.join(" | "));
    const alreadyNew = (afterMem.find((m) => m.id === memIds.alreadyNew)?.permissions ?? {}) as Record<string, unknown>;
    const noAcc = (afterMem.find((m) => m.id === memIds.noAccount)?.permissions ?? {}) as Record<string, unknown>;
    const expOnly = (afterMem.find((m) => m.id === memIds.expenseOnly)?.permissions ?? {}) as Record<string, unknown>;
    chk("CV5.4", "คีย์ view ที่เจ้าของตั้ง false ไว้ไม่ถูกเติมกลับ · ไม่มีสิทธิ์บัญชี/ฝั่งจ่ายล้วน ไม่ได้คีย์ดูผู้ติดต่อ", alreadyNew["account.contact.view"] === false && JSON.stringify(noAcc) === JSON.stringify(legacyPerms.noAccount) && !("account.contact.view" in expOnly), { alreadyNew, noAcc, expOnly });
    const snapOf = async () => JSON.stringify([await prisma.membership.findMany({ where: { tenantId: t.id }, select: { id: true, permissions: true }, orderBy: { id: "asc" } }), await prisma.apiKey.findMany({ where: { tenantId: t.id }, select: { id: true, scopesJson: true }, orderBy: { id: "asc" } }), (await prisma.accountSettings.findFirst({ where: { systemId: accSys.id }, select: { accountRoles: true } }))?.accountRoles]);
    const s1 = await snapOf();
    await runMigration();
    chk("CV5.5", "รันซ้ำ = ไม่เปลี่ยนอะไร (idempotent)", s1 === (await snapOf()));
  }

  // ═══ PAY + SO — ร้านทิ้ง (ข้อ 2 · ข้อ 4) ═══
  if (on("PAY") || on("SO") || on("RT")) {
    const F: Any = await import("./qc-acc-v2-wht-fixture.mts" as string);
    const shop = await F.setupWhtShop("QC audit1214 a2", "qc-a1214a2");
    fixtureTid = shop.tid;
    const { SYS: FS, ctx: fctx, owner: fOwner } = shop;
    const fcall = async (method: string, path: string, key: string, body?: unknown) => call(method, path, key, body);
    const fkey = async (name: string, scopes: string[], createdById: string | null = fOwner.id) => (await ak.createApiKey({ tenantId: shop.tid }, `A2F ${name}`, { scopes, systemId: FS, ...(createdById ? { createdById } : {}) })).rawKey as string;

    if (on("PAY")) {
      console.log("\nPAY ใบสำคัญเงินเดือนในสมุด (ข้อ 2):");
      const gl: Any = await import("@/lib/modules/account/gl" as string);
      const J: Any = await import("@/lib/modules/account/journal-v2" as string);
      const BR: Any = await import("@/lib/modules/account/books-report" as string);
      const BX: Any = await import("@/lib/modules/account/books-export" as string);
      const AC: Any = await import("@/lib/modules/account/accountant" as string);
      const ZIP: Any = await import("@/lib/core/zip" as string);
      const PMK: Any = await import("@/lib/modules/account/payroll-mask" as string);
      const REP: Any = await import("@/lib/modules/account/reports" as string);
      await prisma.$transaction((tx: Any) => gl.ensurePayrollLedgersInTx(fctx, tx));
      const runId = `qca2pay${stamp}`;
      const amounts = { salaryExpenseSatang: 5_000_000, ssoEmployerSatang: 75_000, refundSatang: 0, receivableDamagesSatang: 0, receivableOverpaySatang: 0, netSatang: 4_675_000, ssoPayableSatang: 150_000, whtSatang: 250_000, advanceRecoveredSatang: 0, damagesRecoveredSatang: 0, overpayRecoveredSatang: 0 };
      const day = "2026-09-25";
      const posted: Any = await prisma.$transaction((tx: Any) => gl.postPayrollAccrualJV(fctx, { runId, periodKey: "2026-09", day, amounts, postedById: fOwner.id }, tx), { timeout: 60_000, maxWait: 20_000 });
      const eid = posted?.entryId as string | undefined;
      chk("PAY0", "ตั้งใบสำคัญเงินเดือน (ระบบ HR · refType hr-payroll) ในร้านทิ้งได้", !!eid, posted);
      if (eid) {
        const LABEL = PMK.PAYROLL_MASK_LABEL;
        const full = await J.journalEntryDetail(fctx, eid, { showPayroll: true });
        const masked = await J.journalEntryDetail(fctx, eid);
        chk("PAY1.1", "ใบสำคัญ (ค่าเริ่ม = ปิดบัง): บรรทัดเดียว ป้ายจำกัดสิทธิ์ · ยอดรวมใบเท่าเดิม · ไม่มีไฟล์แนบ", masked.payrollMasked === true && masked.lines.length === 1 && masked.lines[0].name === LABEL && masked.memo === LABEL && masked.totalDebit === full.totalDebit && masked.totalCredit === full.totalCredit && masked.lines[0].debit === full.totalDebit && masked.attachments.length === 0, { n: masked.lines.length, td: [masked.totalDebit, full.totalDebit] });
        chk("PAY1.2", "positive control: showPayroll = แยกบัญชีครบ (เงินเดือน/ประกันสังคม/ภาษีหัก ณ ที่จ่าย/ค้างจ่าย)", full.payrollMasked !== true && full.lines.length >= 4 && full.lines.some((l: Any) => l.code === "2130"), full.lines.map((l: Any) => l.code));
        const listM = await J.listJournalPaged(fctx, { pageSize: 50 });
        const listF = await J.listJournalPaged(fctx, { pageSize: 50, showPayroll: true });
        const rowM = listM.rows.find((r: Any) => r.id === eid);
        chk("PAY2", "รายการสมุดรายวัน: แถวเงินเดือนบรรทัดเดียว · ผลรวมท้ายตารางเท่ากันทั้งสองแบบ", rowM?.payrollMasked === true && rowM.lines.length === 1 && listM.sumDebit === listF.sumDebit && listM.sumCredit === listF.sumCredit, { lines: rowM?.lines?.length, sums: [listM.sumDebit, listF.sumDebit] });
        const whtLedger = await prisma.accountLedger.findFirst({ where: { tenantId: shop.tid, systemId: FS, code: "2130" }, select: { id: true } });
        const from = new Date("2026-09-01T00:00:00+07:00");
        const to = new Date("2026-09-30T23:59:59.999+07:00");
        const glM = await J.generalLedger(fctx, { accountId: whtLedger!.id, from, to });
        const glF = await J.generalLedger(fctx, { accountId: whtLedger!.id, from, to, showPayroll: true });
        const gRow = glM.rows.find((r: Any) => r.entryId === eid);
        chk("PAY3", "แยกประเภท (2130): ยอดบรรทัด/ยอดยกไปเท่าเดิม · คำอธิบาย = ป้าย", gRow?.memo === LABEL && glM.closing === glF.closing && gRow.credit === glF.rows.find((r: Any) => r.entryId === eid)?.credit, { memo: gRow?.memo, closing: [glM.closing, glF.closing] });
        const bookM = await BR.journalBookPage(fctx, { from, to, page: 1, pageSize: 50 });
        const bookAll = await BR.journalBookAll(fctx, { from, to });
        const ledAll = await BR.ledgerBookAll(fctx, { from, to });
        const ledAllF = await BR.ledgerBookAll(fctx, { from, to, showPayroll: true });
        const bE = bookM.entries.find((e: Any) => e.id === eid);
        const aE = bookAll.entries.find((e: Any) => e.id === eid);
        const sumClose = (xs: Any[]) => xs.reduce((n: number, a: Any) => n + a.closing, 0);
        chk("PAY4", "สมุดรายวันแบบเต็ม (หน้า/พิมพ์) บรรทัดเดียว · แยกประเภททั้งเล่ม ยอดเท่าเดิม คำอธิบายเป็นป้าย", bE?.lines.length === 1 && bE.lines[0].accountName === LABEL && aE?.lines.length === 1 && sumClose(ledAll) === sumClose(ledAllF) && ledAll.flatMap((a: Any) => a.lines).filter((l: Any) => l.memo === LABEL).length >= 4, { b: bE?.lines?.length, a: aE?.lines?.length });
        const readZip = (buf: Buffer) => Object.fromEntries((ZIP.readZipStore(buf) as Any[]).map((f) => [f.name, f.data.toString("utf8")]));
        const zM = readZip((await BX.buildBooksArchive(fctx, { includeAttachments: false })).zip);
        const zF = readZip((await BX.buildBooksArchive(fctx, { includeAttachments: false, showPayroll: true })).zip);
        const csvM = zM["สมุดรายวัน.csv"] ?? "";
        const csvF = zF["สมุดรายวัน.csv"] ?? "";
        const docNo = full.docNo as string;
        const linesIn = (csv: string) => csv.split("\r\n").filter((l) => l.includes(docNo)).length;
        chk("PAY5", "ZIP สมุด: CSV/HTML สมุดรายวัน ใบเงินเดือน = บรรทัดเดียว (ป้าย) · ผู้มีสิทธิ์เห็นครบ · แยกประเภทยังมียอด", linesIn(csvM) === 1 && csvM.includes(LABEL) && linesIn(csvF) >= 4 && !(zM["สมุดรายวัน.html"] ?? "").includes("ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภ.ง.ด.1)") && (zM["บัญชีแยกประเภท.html"] ?? "").includes(LABEL), { m: linesIn(csvM), f: linesIn(csvF) });
        const pkM = readZip((await AC.buildClosingPack(fctx, "2026-09")).zip);
        const pkF = readZip((await AC.buildClosingPack(fctx, "2026-09", { showPayroll: true })).zip);
        const anyFile = (z: Record<string, string>, needle: string) => Object.values(z).some((t) => t.includes(needle));
        chk("PAY6", "ชุดปิดบัญชี: สมุดรายวันในชุดปิดบังรายละเอียด · ผู้มีสิทธิ์เห็นครบ", anyFile(pkM, LABEL) && !anyFile(pkM, "ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภ.ง.ด.1)") && anyFile(pkF, "ภาษีหัก ณ ที่จ่ายค้างนำส่ง (ภ.ง.ด.1)"), Object.keys(pkM));
        const tb = await REP.trialBalance(fctx, "2026-09-01", "2026-09-30");
        const tbWht = JSON.stringify(tb).includes("2130");
        chk("PAY7", "งบทดลองยังมีบัญชีเงินเดือนตามจริง (ยอดรวมต่อบัญชีไม่ถูกปิด — report.view เห็น)", tbWht, "");
        // REST (= เครื่องมือ AI)
        const kJ = await fkey("journal", ["account.journal.view"]);
        const kJH = await fkey("journal+hr", ["account.journal.view", "hr.payroll.read"]).catch((e: Error) => {
          console.log("     (ออกคีย์ hr.payroll.read ร่วมกับคีย์บัญชีไม่ได้: " + e.message.slice(0, 100) + ")");
          return null;
        });
        const g1 = await fcall("GET", `/journal/${eid}`, kJ);
        const l1 = await fcall("GET", "/journal?pageSize=50", kJ);
        const jb = await fcall("GET", "/reports/journal-book?from=2026-09-01&to=2026-09-30", kJ);
        const glr = await fcall("GET", `/reports/general-ledger?accountId=${whtLedger!.id}&from=2026-09-01&to=2026-09-30`, kJ);
        const lRow = (l1.body?.data ?? []).find((r: Any) => r.id === eid);
        const jbRow = (jb.body?.data ?? []).find((r: Any) => r.id === eid);
        const glRow = (glr.body?.data?.rows ?? []).find((r: Any) => r.memo === LABEL);
        chk("PAY8.1", "REST คีย์ journal.view (ไม่มี hr.payroll.read): journal.get/list/journal-book ปิดบัง · general-ledger คำอธิบายเป็นป้าย", g1.status === 200 && g1.body?.data?.payrollMasked === true && g1.body.data.lines.length === 1 && lRow?.payrollMasked === true && jbRow?.lines?.length === 1 && !!glRow, { g: g1.status, l: lRow?.payrollMasked, jb: jbRow?.lines?.length, gl: glr.status });
        if (kJH) {
          const g2 = await fcall("GET", `/journal/${eid}`, kJH);
          chk("PAY8.2", "positive control: คีย์ที่มี hr.payroll.read เห็นทุกบรรทัด", g2.status === 200 && g2.body?.data?.payrollMasked === false && g2.body.data.lines.length >= 4, { s: g2.status, n: g2.body?.data?.lines?.length });
        }
        const staffAsker = { userId: "x", role: "STAFF", unitAccess: ["*"], permissions: { "account.journal.view": true } };
        const hrAsker = { ...staffAsker, permissions: { "account.journal.view": true, "hr.payroll.read": true } };
        const base = { kind: "assistant", tenantId: shop.tid, systemId: FS, keyName: "x", scopes: [], membership: { role: "STAFF", unitAccess: [], permissions: {} }, can: () => true };
        chk("PAY9", "ผู้ช่วย AI: ตัดสินจากผู้ถาม (STAFF ไม่มี hr.payroll.read = ปิดบัง · มี = เห็น · ไม่มีผู้ถาม = ปิดบัง) · คีย์ตาม scope", PMK.actorCanSeePayroll({ ...base, asker: staffAsker }) === false && PMK.actorCanSeePayroll({ ...base, asker: hrAsker }) === true && PMK.actorCanSeePayroll({ ...base, asker: null }) === false && PMK.actorCanSeePayroll({ ...base, kind: "apikey", scopes: ["hr.payroll.read"] }) === true && PMK.canSeePayroll({ role: "OWNER", unitAccess: ["*"], permissions: {} }) === true);
        const src = (q: string) => readFileSync(q, "utf8");
        const pages = ["journal/page.tsx", "journal/[entryId]/page.tsx", "ledger/page.tsx", "journal/print/page.tsx", "ledger/print/page.tsx", "export/books/route.ts", "accountant/closing-pack/route.ts"];
        const miss = pages.filter((q) => !/showPayroll: canSeePayroll\(mc\(auth\)\)/.test(src(`src/app/app/sys/[id]/account/${q}`)));
        chk("PAY10", "หน้า/route ที่อ่านสมุดทุกตัวส่งสิทธิ์เงินเดือนของผู้ดู (ฟังก์ชันอ่านปิดบังเป็นค่าเริ่ม)", miss.length === 0, miss);
        const notes = src("src/components/account-v2/PermissionsPanel.tsx");
        chk("PAY11", "ตารางสิทธิ์มีคำอธิบายเรื่องรายการเงินเดือน", /รายการเงินเดือนจากระบบ HR/.test(notes) && /data-testid="matrix-notes"/.test(notes));
      }
    }

    if (on("SO")) {
      console.log("\nSO ลงนามปิดงวดผ่านคีย์ (ข้อ 4):");
      const staffU = await prisma.user.create({ data: { email: `a2-so-staff-${stamp}@qc.local`, name: "A2 นักบัญชี" } });
      cleanup.users.push(staffU.id);
      await prisma.membership.create({ data: { userId: staffU.id, tenantId: shop.tid, role: "STAFF", unitAccess: ["*"], acceptedAt: new Date(), permissions: { "account.period.close": true, "account.journal.view": true } } });
      const kOwner = await fkey("so-owner", ["account.period.close", "account.journal.view"]);
      const kStaff = await fkey("so-staff", ["account.period.close", "account.journal.view"], staffU.id);
      const kLegacy = await fkey("so-legacy", ["account.period.close", "account.journal.view"], null);
      const pk = "2026-08";
      const leg = await fcall("POST", `/periods/${pk}/signoff`, kLegacy, { role: "ACCOUNTANT" });
      chk("SO1", "คีย์รุ่นเดิมที่ไม่รู้ผู้ออก: ลงนามไม่ได้ (422 · ข้อความบอกทางออก)", leg.status === 422 && /ผู้ออกคีย์/.test(leg.body?.error?.message_th ?? ""), { s: leg.status, b: leg.body?.error?.message_th });
      const acc = await fcall("POST", `/periods/${pk}/signoff`, kStaff, { role: "ACCOUNTANT" });
      const accRow = await prisma.accountPeriodSignoff.findFirst({ where: { systemId: FS, periodKey: pk, role: "ACCOUNTANT", revokedAt: null }, select: { userId: true } });
      chk("SO2", "คีย์ที่พนักงานออก: นักบัญชีอนุมัติได้ · ผู้ลงนามที่บันทึก = พนักงานคนนั้น (ไม่ใช่ id ของคีย์)", [200, 201].includes(acc.status) && accRow?.userId === staffU.id, { s: acc.status, signer: accRow?.userId });
      const own1 = await fcall("POST", `/periods/${pk}/signoff`, kStaff, { role: "OWNER" });
      chk("SO3", "คีย์ที่พนักงาน (ไม่ใช่เจ้าของ) ออก: รับทราบในฐานะเจ้าของไม่ได้ (422)", own1.status === 422, { s: own1.status });
      const own2 = await fcall("POST", `/periods/${pk}/signoff`, kOwner, { role: "OWNER" });
      const ownRow = await prisma.accountPeriodSignoff.findFirst({ where: { systemId: FS, periodKey: pk, role: "OWNER", revokedAt: null }, select: { userId: true } });
      // ORACLE-EDIT (audit 1214 RV3 · S6 — ผู้ตรวจรอบ 3): การรับทราบของเจ้าของ (OWNER) ผ่านคีย์ API ไม่รับแล้ว แม้ผู้ออกคีย์เป็นเจ้าของ
      //   (ผู้ถือคีย์ ≠ ผู้ออก) — เดิมคาดว่าได้ ⇒ คาดว่าปฏิเสธ 422 และไม่มีแถว OWNER · เจ้าของรับทราบจากหน้าจอได้ (rv3 S6.3) ◂
      chk("SO4", "คีย์ที่เจ้าของออก: รับทราบในฐานะเจ้าของไม่ได้ (OWNER เฉพาะหน้าจอ/ยืนยันข้อเสนอ — RV3 S6) · ไม่มีแถว OWNER", own2.status === 422 && !ownRow && /หน้าจอ/.test(own2.body?.error?.message_th ?? ""), { s: own2.status, signer: ownRow?.userId, b: own2.body?.error?.message_th });
      const rv = await fcall("POST", `/periods/${pk}/signoff/revoke`, kStaff, { role: "ACCOUNTANT", reason: "ทดสอบ" });
      const audit = await prisma.auditLog.findFirst({ where: { tenantId: shop.tid, action: "account.period.signoff.revoke" }, orderBy: { createdAt: "desc" }, select: { actorId: true } });
      chk("SO5", "ถอนการลงนามผ่านคีย์: ผู้ถอนใน log = คนเบื้องหลังคีย์", [200, 201].includes(rv.status) && audit?.actorId === staffU.id, { s: rv.status, actor: audit?.actorId });
    }

    if (on("RT")) {
      console.log("\nRT ทดสอบรันจริง (ข้อ 3) · " + BASE + ":");
      const alive = await fetch(`${BASE}/login`).then((r) => r.status < 500).catch(() => false);
      chk("RT0", "เซิร์ฟเวอร์ QC ตอบ", alive, BASE);
      if (alive) {
        const fbase = `/app/sys/${FS}/account`;
        const mkF = async (tag: string, permissions: Record<string, unknown>, unitAccess: string[] = ["*"]) => {
          const u = await prisma.user.create({ data: { email: `a2-rt-${tag}-${stamp}@qc.local`, name: `A2 RT ${tag}` } });
          cleanup.users.push(u.id);
          await prisma.membership.create({ data: { userId: u.id, tenantId: shop.tid, role: "STAFF", unitAccess, acceptedAt: new Date(), permissions: permissions as never } });
          return { id: u.id, tok: await mintSession(u.id) };
        };
        const fhttp = (path: string, tok: string, init: RequestInit = {}) =>
          fetch(`${BASE}${path}`, { redirect: "manual", ...init, headers: { cookie: `shark_session=${tok}; shark_tenant=${shop.tid}`, ...(init.headers as Record<string, string> | undefined) } });
        const isZip = async (r: Response) => {
          const b = new Uint8Array(await r.arrayBuffer());
          return r.status === 200 && b[0] === 0x50 && b[1] === 0x4b;
        };
        // ── RT1 ZIP สมุด ──
        const rOnly = await mkF("ronly", { "account.report.view": true });
        const zUser = await mkF("zip", { "account.report.view": true, "account.journal.view": true, "account.doc.view": true, "account.expense.view": true });
        const d1 = await fhttp(`${fbase}/export/books?attachments=0`, rOnly.tok);
        chk("RT1.1", "ZIP สมุด: ดูรายงานอย่างเดียว (ไม่มี journal/doc/expense view) = 403", d1.status === 403, { s: d1.status });
        const d2 = await fhttp(`${fbase}/export/books`, zUser.tok);
        chk("RT1.2", "ZIP สมุด: รวมไฟล์แนบ (ค่าเริ่ม) แต่ไม่มี document.manage = 403", d2.status === 403, { s: d2.status });
        const logCount = () => prisma.tenantDeletionLog.count({ where: { tenantId: shop.tid, event: "EXPORTED" } });
        const l0 = await logCount();
        const d3 = await fhttp(`${fbase}/export/books?attachments=0`, zUser.tok);
        const ok3 = await isZip(d3);
        const l1 = await logCount();
        const d4 = await fhttp(`${fbase}/export/books?attachments=0&download=1`, zUser.tok);
        const ok4 = await isZip(d4);
        const l2 = await logCount();
        chk("RT1.3", "ZIP สมุด: ครบสิทธิ์ (ไม่รวมไฟล์แนบ) = ZIP · ไม่มี ?download=1 ไม่ลง log ลบร้าน · มี = ลง 1 แถว", ok3 && ok4 && l1 === l0 && l2 === l0 + 1, { ok3, ok4, logs: [l0, l1, l2] });
        const more: number[] = [];
        for (let i = 0; i < 4; i++) more.push((await fhttp(`${fbase}/export/books?attachments=0`, zUser.tok)).status);
        chk("RT1.4", "ZIP สมุด: เพดาน 5 ครั้ง/ชม. ต่อคนต่อสมุด — ครั้งที่ 6 = 429 (+ Retry-After)", JSON.stringify(more.slice(0, 3)) === "[200,200,200]" && more[3] === 429, more);
        const other = await fhttp(`${fbase}/export/books?attachments=0`, (await mkF("zip2", { "account.report.view": true, "account.journal.view": true, "account.doc.view": true, "account.expense.view": true })).tok);
        chk("RT1.5", "ZIP สมุด: เพดานนับต่อคน — อีกคนยังดาวน์โหลดได้", await isZip(other), { s: other.status });
        // ── RT2 ชุดปิดบัญชี ──
        const c1 = await fhttp(`${fbase}/accountant/closing-pack?p=2026-09`, rOnly.tok);
        const rtUser = await mkF("rtax", { "account.report.view": true, "account.tax.view": true });
        const c2 = await fhttp(`${fbase}/accountant/closing-pack?p=2026-09`, rtUser.tok);
        const c3 = await fhttp(`${fbase}/accountant/closing-pack?p=2026-9`, rtUser.tok);
        const noRep = await mkF("taxonly", { "account.tax.view": true });
        const c4 = await fhttp(`${fbase}/accountant/closing-pack?p=2026-09`, noRep.tok);
        chk("RT2", "ชุดปิดบัญชี: report.view ไม่มี tax.view = 403 · tax.view ไม่มี report.view = 403 · ครบ = ZIP · งวดผิดรูป = 400", c1.status === 403 && c4.status === 403 && (await isZip(c2)) && c3.status === 400, { c1: c1.status, c4: c4.status, c2: c2.status, c3: c3.status });
        // ── RT3/RT4 server action (ทะเบียน .next ของ build ที่เซิร์ฟเวอร์ใช้) ──
        const manifest = JSON.parse(readFileSync(".next/server/server-reference-manifest.json", "utf8")).node as Record<string, { filename: string; exportedName: string; workers: Record<string, unknown> }>;
        const actionOf = (file: string, name: string) => {
          const hit = Object.entries(manifest).find(([, v]) => v.filename === file && v.exportedName === name);
          if (!hit) throw new Error(`ไม่พบ action ${name} ในทะเบียน .next`);
          const page = Object.keys(hit[1].workers).find((w) => w.includes("/account/") && w.endsWith("/page"))!;
          return { id: hit[0], path: "/" + page.replace(/^app\//, "").replace(/\/page$/, "").replace("[id]", FS) };
        };
        const runAction = async (file: string, name: string, tok: string, fields: Record<string, string>, pathFill: Record<string, string> = {}) => {
          const a = actionOf(file, name);
          let path = a.path;
          for (const [k, v] of Object.entries(pathFill)) path = path.replace(`[${k}]`, v);
          const fd = new FormData();
          fd.set(`$ACTION_ID_${a.id}`, "");
          for (const [k, v] of Object.entries(fields)) fd.set(k, v);
          const r = await fhttp(path, tok, { method: "POST", body: fd, headers: { origin: BASE } });
          return r.status;
        };
        const chq: Any = await import("@/lib/modules/account/cheque" as string);
        const c = await chq.createCheque({ tenantId: shop.tid, systemId: FS, direction: "IN", chequeNo: `A2-${stamp}`, bankName: "ทดสอบ", chequeDate: new Date(), amount: 123_400, financeAccountId: shop.bank.id });
        const chqStatus = async () => (await prisma.accountCheque.findUnique({ where: { id: c.id }, select: { status: true } }))?.status;
        const st0 = await chqStatus();
        const cMgr = await mkF("chqmgr", { "account.cheque.manage": true, "account.finance.manage": true });
        const cDep = await mkF("chqdep", { "account.cheque.deposit": true, "account.finance.manage": true });
        const CHQ = "app/app/sys/[id]/account/cheque/actions.ts";
        const s1 = await runAction(CHQ, "depositChequeAction", cMgr.tok, { systemId: FS, id: c.id, dir: "IN" });
        const st1 = await chqStatus();
        const s1v = await runAction(CHQ, "voidChequeAction", cDep.tok, { systemId: FS, id: c.id, dir: "IN", reason: "x" });
        const st1v = await chqStatus();
        const s2 = await runAction(CHQ, "depositChequeAction", cDep.tok, { systemId: FS, id: c.id, dir: "IN" });
        const st2 = await chqStatus();
        chk("RT3", "หน้าจอเช็ค: cheque.manage อย่างเดียวฝากเช็คไม่ได้ · คีย์ฝากยกเลิกไม่ได้ (สถานะไม่เปลี่ยน) · cheque.deposit ฝากได้ (positive)", st1 === st0 && st1v === st0 && st2 !== st0, { st0, st1, st1v, st2, http: [s1, s1v, s2] });
        const asset: Any = await import("@/lib/modules/account/asset" as string);
        const led = async (code: string) => (await prisma.accountLedger.findFirst({ where: { tenantId: shop.tid, systemId: FS, code }, select: { id: true } }))!.id;
        const reg = await asset.registerAsset(fctx, { name: `A2 RT ${stamp}`, category: null, acquiredDate: new Date("2026-01-01T00:00:00+07:00"), startDepDate: new Date("2026-01-01T00:00:00+07:00"), cost: 1_200_000, salvageValue: 100, usefulLifeMonths: 60, assetAccountId: await led("1610"), accumAccountId: await led("1619"), expenseAccountId: await led("6800") });
        const aid = reg?.id ?? reg?.assetId;
        const disposed = async () => (await prisma.accountFixedAsset.findUnique({ where: { id: aid }, select: { status: true } }))?.status;
        const a0 = await disposed();
        const aDisp = await mkF("adisp", { "account.asset.manage": true, "account.asset.dispose": true });
        const aMgr = await mkF("amgr", { "account.asset.manage": true });
        const ASSET = "app/app/sys/[id]/account/assets/actions.ts";
        const fields = { systemId: FS, assetId: aid, mode: "WRITE_OFF", date: "2026-09-20", note: "a2" };
        const h1 = await runAction(ASSET, "disposeAssetAction", aDisp.tok, fields, { assetId: aid });
        const a1 = await disposed();
        const h2 = await runAction(ASSET, "disposeAssetAction", aMgr.tok, { ...fields, mode: "SELL", proceeds: "100", financeAccountId: shop.bank.id }, { assetId: aid });
        const a2 = await disposed();
        const ownerTok = await mintSession(fOwner.id);
        const h3 = await runAction(ASSET, "disposeAssetAction", ownerTok, fields, { assetId: aid });
        const a3 = await disposed();
        chk("RT4", "หน้าจอสินทรัพย์: dispose ไม่มี writeoff ตัดจำหน่ายไม่ได้ · asset.manage อย่างเดียวขายไม่ได้ · เจ้าของตัดจำหน่ายได้ (positive)", !!aid && a1 === a0 && a2 === a0 && a3 !== a0, { a0, a1, a2, a3, http: [h1, h2, h3] });
        // ── RT5 อัปโหลด Origin ──
        const up1 = await fhttp(`${fbase}/settings/advanced/upload`, ownerTok, { method: "POST", body: new FormData(), headers: { origin: "https://evil.example" } });
        const up2 = await fhttp(`${fbase}/settings/advanced/upload`, ownerTok, { method: "POST", body: new FormData(), headers: { origin: BASE } });
        chk("RT5", "อัปโหลดรูปตรา/ลายเซ็น: Origin ต่างโดเมน = 403 · Origin เดียวกัน ผ่านด่าน Origin (ไม่ใช่ 403)", up1.status === 403 && up2.status !== 403, { evil: up1.status, same: up2.status });
        // ── RT6 financial_summary ตามสาขา ──
        const tools: Any = await import("@/lib/ai/tools" as string);
        const aiA: Any = await import("@/lib/ai/actor" as string);
        const u1 = await prisma.businessUnit.create({ data: { tenantId: shop.tid, type: "SHOP", name: "สาขา A2-1", slug: `a2-1-${stamp}` } });
        const u2 = await prisma.businessUnit.create({ data: { tenantId: shop.tid, type: "SHOP", name: "สาขา A2-2", slug: `a2-2-${stamp}` } });
        for (const [u, amt] of [[u1.id, 1_000_000], [u2.id, 2_000_000]] as const) {
          await prisma.posSale.create({ data: { tenantId: shop.tid, unitId: u, systemId: "a2-pos", idempotencyKey: `a2-${stamp}-${u}`, subtotalSatang: amt, grandTotalSatang: amt, status: "PAID", docType: "SALE", paidAt: new Date() } as never });
        }
        const runFs = async (actor: Any) => JSON.parse(await tools.runTool({ tenantId: shop.tid, actor }, "financial_summary", {}));
        const ownerFs = await runFs(aiA.aiMemberActor(shop.tid, fOwner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} }));
        const staffFs = await runFs(aiA.aiMemberActor(shop.tid, "a2-staff", { role: "STAFF", unitAccess: [u1.id], permissions: { "account.report.view": true } }));
        chk("RT6", "financial_summary: เจ้าของ = ยอดขายทุกสาขา (30,000) · พนักงานสาขาเดียว = สาขาตัวเอง (10,000)", ownerFs["รายได้บาท"] === 30000 && staffFs["รายได้บาท"] === 10000, { owner: ownerFs["รายได้บาท"] ?? ownerFs, staff: staffFs["รายได้บาท"] ?? staffFs });
        await prisma.posSale.deleteMany({ where: { tenantId: shop.tid, systemId: "a2-pos" } });
      }
    }
  }

  // ═══ H — หน้าเว็บจริง (ข้อ 1) ═══
  if (on("H")) {
    console.log("\nH หน้าเว็บบน " + BASE + ":");
    const alive = await fetch(`${BASE}/login`).then((r) => r.status < 500).catch(() => false);
    chk("H0", "เซิร์ฟเวอร์ QC ตอบ", alive, BASE);
    if (alive) {
      const look = await mkStaff("look", { "account.doc.view": true, "account.contact.view": true, "account.product.view": true });
      const lookTok = await mintSession(look.id);
      const ownerTok = await mintSession(E.ownerUserId);
      const base = `/app/sys/${SYS}/account`;
      const cid = (await prisma.accountContact.findFirst({ where: { tenantId: TID, systemId: SYS, archivedAt: null }, select: { id: true } }))!.id;
      const pid = (await prisma.accountProduct.findFirst({ where: { tenantId: TID, systemId: SYS, archivedAt: null }, select: { id: true } }))!.id;
      const r = {
        contacts: await http(`${base}/contacts`, lookTok),
        profile: await http(`${base}/contacts/${cid}`, lookTok),
        overview: await http(`${base}/contacts/overview`, lookTok),
        products: await http(`${base}/products`, lookTok),
        productOpen: await http(`${base}/products?edit=${pid}`, lookTok),
        productNew: await http(`${base}/products?new=1`, lookTok),
        contactNew: await http(`${base}/contacts?new=1`, lookTok),
        merge: await http(`${base}/contacts/merge`, lookTok),
        units: await http(`${base}/units`, lookTok),
        goodsIssue: await http(`${base}/goods-issue/new`, lookTok),
      };
      const sts = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.status]));
      chk("H1.1", "ผู้ดูอย่างเดียว: ผู้ติดต่อ/โปรไฟล์/ภาพรวม/สินค้า = 200", [r.contacts, r.profile, r.overview, r.products, r.productOpen].every((x) => x.status === 200), sts);
      chk("H1.2", "ผู้ดูอย่างเดียว: รวมผู้ติดต่อซ้ำ/หน่วยนับ/ใบเบิก = 404", [r.merge, r.units, r.goodsIssue].every((x) => x.status === 404), sts);
      const noCtl = (b: string) => !/data-testid="(contacts-create-btn|contacts-fab|btn-popular-vendors|btn-add-to-group|products-create-btn|products-fab|products-import|profile-edit|profile-archive|link-contact-merge)"/.test(b);
      chk("H1.3", "ผู้ดูอย่างเดียว: ไม่มีปุ่มเพิ่ม/นำเข้า/แก้/ปิดใช้งาน/รวมซ้ำ ในหน้า (HTML จาก server)", [r.contacts, r.profile, r.products].every((x) => noCtl(x.body)), [r.contacts, r.profile, r.products].map((x) => (x.body.match(/data-testid="(contacts-create-btn|products-create-btn|profile-edit|link-contact-merge)"/) ?? [""])[0]));
      chk("H1.4", "ผู้ดูอย่างเดียว: เปิดสินค้า = หน้าต่างอ่านอย่างเดียว (ไม่มีปุ่มบันทึก) · ?new=1 / ?new=1 ผู้ติดต่อ ไม่เปิดฟอร์ม", /product-readonly-note/.test(r.productOpen.body) && !/product-modal-submit/.test(r.productOpen.body) && !/product-modal-submit/.test(r.productNew.body) && !/contact-modal/.test(r.contactNew.body), { open: /product-readonly-note/.test(r.productOpen.body), submit: /product-modal-submit/.test(r.productOpen.body) });
      const o = { contacts: await http(`${base}/contacts`, ownerTok), products: await http(`${base}/products`, ownerTok), productOpen: await http(`${base}/products?edit=${pid}`, ownerTok) };
      chk("H1.5", "positive control เจ้าของ: มีปุ่มเพิ่มผู้ติดต่อ/รวมซ้ำ/เพิ่มสินค้า · เปิดสินค้ามีปุ่มบันทึก", o.contacts.status === 200 && /data-testid="contacts-create-btn"/.test(o.contacts.body) && /data-testid="link-contact-merge"/.test(o.contacts.body) && /data-testid="products-create-btn"/.test(o.products.body) && /product-modal-submit/.test(o.productOpen.body), { c: o.contacts.status, p: o.products.status });
      const none = await mkStaff("none", { "account.doc.view": true });
      const noneTok = await mintSession(none.id);
      const n = { contacts: (await http(`${base}/contacts`, noneTok)).status, products: (await http(`${base}/products`, noneTok)).status };
      chk("H1.6", "ไม่มีสิทธิ์ดูผู้ติดต่อ/สินค้า (doc.view อย่างเดียว · ข้อมูลรุ่นใหม่) = 404", n.contacts === 404 && n.products === 404, n);
      // ข้อ 4 — หน้าตั้งค่าสิทธิ์: account.settings.manage ไม่มี settings.staff.write = ดูอย่างเดียว + คำอธิบาย
      const setMgr = await mkStaff("setmgr", { "account.settings.manage": true });
      const setTok = await mintSession(setMgr.id);
      const pu = await http(`${base}/settings/permissions?s=users`, setTok);
      const pm = await http(`${base}/settings/permissions?s=matrix`, setTok);
      const ou = await http(`${base}/settings/permissions?s=users`, ownerTok);
      const om = await http(`${base}/settings/permissions?s=matrix`, ownerTok);
      chk("H4.1", "ตั้งค่าสิทธิ์ (ไม่มี settings.staff.write): มีคำอธิบาย · ไม่มีปุ่มเชิญ/เมนูแก้ · ปุ่มบันทึกตาราง/เพิ่มบทบาทปิด", pu.status === 200 && /permissions-no-staff-write/.test(pu.body) && !/เชิญผู้ใช้/.test(pu.body) && !/data-testid="user-menu-/.test(pu.body) && /data-testid="role-add"[^>]*disabled|disabled[^>]*data-testid="role-add"/.test(pm.body) && /disabled[^>]*data-testid="matrix-save-bottom"|data-testid="matrix-save-bottom"[^>]*disabled/.test(pm.body), { u: pu.status, m: pm.status });
      chk("H4.2", "positive control เจ้าของ: ไม่มีคำอธิบายจำกัด · มีปุ่มเชิญ · ตารางมีหมายเหตุผู้ติดต่อ/สินค้า/เงินเดือน", ou.status === 200 && !/permissions-no-staff-write/.test(ou.body) && /เชิญผู้ใช้/.test(ou.body) && /data-testid="matrix-notes"/.test(om.body) && /รายการเงินเดือนจากระบบ HR/.test(om.body), { u: ou.status, m: om.status });
    }
  }
} catch (e) {
  findings.push(`CRASH ${e instanceof Error ? e.stack : String(e)}`);
  console.log("💥", e);
} finally {
  if (cleanup.keys.length) await prisma.apiKey.deleteMany({ where: { id: { in: cleanup.keys } } }).catch(() => undefined);
  for (const tid of cleanup.tenants) {
    await prisma.apiKey.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
    await prisma.staffInvite.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
    await prisma.membership.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
    await prisma.accountSettings.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
    await prisma.appSystem.deleteMany({ where: { tenantId: tid } }).catch(() => undefined);
    await prisma.tenant.delete({ where: { id: tid } }).catch((e: Error) => console.log("  (ลบร้านทิ้งไม่หมด: " + e.message.slice(0, 120) + ")"));
  }
  if (cleanup.users.length) {
    await prisma.session.deleteMany({ where: { userId: { in: cleanup.users } } }).catch(() => undefined);
    await prisma.membership.deleteMany({ where: { userId: { in: cleanup.users } } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: { in: cleanup.users } } }).catch((e: Error) => console.log("  (ลบผู้ใช้ทดสอบไม่หมด: " + e.message.slice(0, 120) + ")"));
  }
  await prisma.session.deleteMany({ where: { userId: E.ownerUserId, userAgent: "qc-a2" } }).catch(() => undefined);
  if (fixtureTid) {
    const F: Any = await import("./qc-acc-v2-wht-fixture.mts" as string);
    await F.keepOrPurge(prisma, fixtureTid, process.env.KEEP === "1").catch((e: Error) => console.log("  (ลบร้านทิ้ง PAY/SO ไม่หมด: " + e.message.slice(0, 160) + ")"));
  }
  await prisma.$disconnect();
}
console.log(`\nผ่าน ${passed} · ตก ${findings.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: passed + findings.length, passed, findings })}`);
process.exit(findings.length ? 1 : 0);
