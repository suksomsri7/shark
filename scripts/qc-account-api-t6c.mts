// QC — API บัญชี ACC T6.13 (ส่งออกงบตามผังสำหรับกรอก DBD e-Filing) · T6.10 (ไฟล์รายการโอน รูปแบบที่ร้านตั้งเอง)
// test id ของ op (ด่าน fitness F13.1): T613-R1 · T613-R2 · T613-W1 · T610-R1 · T610-R2 · T610-R3 · T610-R4 · T610-W1 · T610-W2 · T610-W3 · T610-W4 · T610-W5
// ข้อสอบเต็มของงาน: qc-acc-v2-dbd-export · qc-acc-v2-payment-file — ชุดนี้ตรวจรูปคำตอบ REST + สิทธิ์ + เครื่องมือเลขา
// 🔴 tenant ใหม่ของตัวเอง · ลบทิ้งใน finally · ไม่มีอะไรออกจากเครื่อง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-account-api-t6c.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-account-api-t6c");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, e: string, a: string) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a.slice(0, 600)}`}`);
};
const FORBID = /references\/|\.md\b|\[(?:V2|V|S|U)\]/;
let tid = "";
const users: string[] = [];
try {
  const acc: Any = await import("@/lib/modules/account/service" as string);
  const gl: Any = await import("@/lib/modules/account/gl" as string);
  const sys: Any = await import("@/lib/modules/system/service" as string);
  const ak: Any = await import("@/lib/api-keys/service" as string);
  const scopes: Any = await import("@/lib/api-keys/scopes" as string);
  const AO: Any = await import("@/lib/ai/account-ops" as string);
  const SK: Any = await import("@/lib/ai/skills" as string);
  const FN: Any = await import("@/lib/ai/account-fence" as string);
  const REG: Any = await import("@/lib/modules/account/api/registry" as string);
  const COV: Any = await import("@/lib/modules/account/api/assistant-coverage" as string);
  const exp: Any = await import("@/lib/modules/account/expense" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const stamp = Date.now();
  tid = (await prisma.tenant.create({ data: { name: "QC API T6c", slug: `qc-api-t6c-${stamp}` } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-at6c-${stamp}@qc.local`, name: "เจ้าของ API T6c" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], acceptedAt: new Date() } });
  const SYS = (await sys.createSystem(tid, "ACCOUNT", "บัญชี API T6c")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน API T6c", vatRegistered: false, taxId: "0105561000666", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const kR = await ak.createApiKey({ tenantId: tid }, "T6c read", { scopes: scopes.expandBundles(["read-only"]), systemId: SYS });
  const kO = await ak.createApiKey({ tenantId: tid }, "T6c owner", { scopes: [...scopes.expandBundles(["accountant"]), "account.settings.manage", "account.contact.manage", "account.payment.record", "account.report.view"], systemId: SYS });
  const call = async (method: string, path: string, key: string, body?: unknown, accept?: string) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(accept ? { accept } : {}), ...(method === "GET" ? {} : { "idempotency-key": `t6c-${Date.now()}-${Math.random().toString(16).slice(2)}` }) };
    let b: string | undefined;
    if (body !== undefined) { b = JSON.stringify(body); headers["content-type"] = "application/json"; }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const res = await route[method]!(req, { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const text = await res.text();
    let p: Any = null; try { p = JSON.parse(text); } catch { p = { _raw: text }; }
    return { status: res.status, body: p, text, type: res.headers.get("content-type") ?? "" };
  };
  const ok2 = (s: number) => s === 200 || s === 201;
  const j = (x: Any) => JSON.stringify(x).slice(0, 300);
  const bank = (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: "1010" } }))!.id;
  const cap = (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: "3000" } }))!.id;
  await gl.postManualJV(ctx, { date: new Date("2026-03-01T12:00:00+07:00"), memo: "ทุน", lines: [{ accountId: bank, debit: 50_000_00, credit: 0 }, { accountId: cap, debit: 0, credit: 50_000_00 }] });

  // ═══ T6.13 ═══
  const r1 = await call("GET", "/reports/dbd-export?asOf=2026-12", kR.rawKey);
  const d1 = r1.body?.data;
  chk("T613-R1", "GET /reports/dbd-export: แบบ 2 (ยังไม่ระบุประเภท) · 1.1 = 50,000 · ป้ายร่าง · ไม่ใช่ไฟล์ยื่น · ตรวจผ่าน · คำเตือนไม่มี path ภายใน",
    r1.status === 200 && d1?.form === "2" && d1.bs.find((l: Any) => l.key === "BS:1.1")?.current === 50_000_00 && d1.draft === true && /ไม่ใช่ไฟล์ยื่น/.test(d1.titleTh) && d1.ok === true && d1.warnings.some((w: Any) => w.code === "DBD_EXPORT_ENTITY_UNCONFIRMED") && !d1.warnings.some((w: Any) => FORBID.test(w.messageTh)), "200", `${r1.status} ${j(d1 && { form: d1.form, ok: d1.ok })}`);
  const csv = await call("GET", "/reports/dbd-export?asOf=2026-12&sheet=checks", kR.rawKey, undefined, "text/csv");
  chk("T613-R1b", "CSV sheet=checks: บรรทัดแรก = ป้ายร่าง · มีชื่อ 'ไม่ใช่ไฟล์ยื่น'", csv.status === 200 && /csv/.test(csv.type) && /^﻿?ร่างสำหรับผู้ทำบัญชี\/ผู้สอบบัญชี/.test(csv.text) && /ไม่ใช่ไฟล์ยื่น/.test(csv.text) && /รหัสตรวจ/.test(csv.text), "csv", `${csv.status} ${csv.type} ${csv.text.slice(0, 200)}`);
  const r2 = await call("GET", "/reports/dbd-mapping", kR.rawKey);
  chk("T613-R2", "GET /reports/dbd-mapping: แถวร้านว่าง · ค่าเริ่มต้นแบบ 1/2 · บรรทัดที่ใช้ได้", r2.status === 200 && r2.body?.data?.shopRows.length === 0 && r2.body.data.defaults["2"].length > 10 && r2.body.data.lines["1"].includes("BS:5.1") && !r2.body.data.lines["1"].includes("BS:5.1.2.2"), "200", `${r2.status} ${j(r2.body)}`);
  const w1r = await call("PUT", "/reports/dbd-mapping", kR.rawKey, { rows: [] });
  const w1bad = await call("PUT", "/reports/dbd-mapping", kO.rawKey, { rows: [{ form: "1", from: "1010", to: null, line: "BS:5.1.2.2" }] });
  const w1 = await call("PUT", "/reports/dbd-mapping", kO.rawKey, { rows: [{ form: "2", from: "1010", to: null, line: "BS:1.9" }] });
  const r1b = await call("GET", "/reports/dbd-export?asOf=2026-12", kR.rawKey);
  chk("T613-W1", "PUT /reports/dbd-mapping: คีย์อ่าน = 403 · บรรทัดผิดแบบ = 422 · บันทึก ⇒ 1010 ไป 1.9 (มีผล)", w1r.status === 403 && w1bad.status === 422 && ok2(w1.status) && r1b.body?.data?.bs.find((l: Any) => l.key === "BS:1.9")?.current === 50_000_00, "403/422/200", `${w1r.status} ${w1bad.status} ${w1.status} ${j(w1bad.body)}`);

  // ═══ T6.10 ═══
  // ORACLE-EDIT (audit 1214 S2-A · R2 กลาง 7): อ่านไฟล์รายการโอน (เลขบัญชีผู้ขาย) = payment.record + expense.view เท่าหน้าจอ ⇒ อ่านด้วย kO · คีย์อ่านอย่างเดียว = 403 (T610-R0)
  chk("T610-R0", "คีย์อ่านอย่างเดียวอ่านแม่แบบ/รายการไฟล์โอนไม่ได้ → 403", (await call("GET", "/payment-files/templates", kR.rawKey)).status === 403 && (await call("GET", "/payment-files", kR.rawKey)).status === 403, "403", "?");
  const t1 = await call("GET", "/payment-files/templates", kO.rawKey);
  chk("T610-R1", "GET /payment-files/templates: แม่แบบตั้งต้น generic-csv · ไม่มีรูปแบบธนาคารที่ยืนยัน", t1.status === 200 && t1.body?.data?.templates[0]?.id === "generic-csv" && t1.body.data.bankFormatVerified === false, "200", `${t1.status} ${j(t1.body)}`);
  const tw = await call("PUT", "/payment-files/templates", kO.rawKey, { templates: [{ id: "my", name: "ของร้าน", layout: "DELIMITED", delimiter: ";", columns: [{ field: "accountNo" }, { field: "amount", format: "0.00_NODOT" }] }], debitAccount: "123-4" });
  const twBad = await call("PUT", "/payment-files/templates", kO.rawKey, { templates: [{ id: "fx", name: "x", layout: "FIXED", columns: [{ field: "amount" }] }] });
  chk("T610-W1", "PUT /payment-files/templates: บันทึก (ค่าปริยายของช่องเติมให้) · ความกว้างคงที่ไม่มีความกว้าง = 422", ok2(tw.status) && tw.body?.data?.templates.map((t: Any) => t.id).join() === "generic-csv,my" && twBad.status === 422, "200/422", `${tw.status} ${twBad.status} ${j(tw.body)}`);
  const v = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขาย API", taxId: null, branchCode: "00000", address: "x" });
  const pb = await call("PUT", `/contacts/${v.id}/payee-bank`, kO.rawKey, { payBankName: "กสิกรไทย", payAccountNo: "123-4-56789-0", payAccountName: "ผู้ขาย API" });
  const pbBad = await call("PUT", `/contacts/${v.id}/payee-bank`, kO.rawKey, { payAccountNo: "abc" });
  const pb404 = await call("PUT", "/contacts/nope/payee-bank", kO.rawKey, { payBankName: "x" });
  chk("T610-W2", "PUT /contacts/{id}/payee-bank: ครบ · เลขบัญชีมีตัวอักษร = 422 · ไม่พบ = 404", ok2(pb.status) && pb.body?.data?.complete === true && pbBad.status === 422 && pb404.status === 404, "200/422/404", `${pb.status} ${pbBad.status} ${pb404.status} ${j(pb.body)}`);
  const r = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: v.id, vatMode: "NONE", issueDate: new Date("2026-11-01T05:00:00Z"), dueDate: new Date("2026-11-30T05:00:00Z"), discountAmount: 0, lines: [{ description: "ของ", qty: 1, unitPrice: 4_000_00, vatRateBp: 0 }], createdById: owner.id });
  await exp.issueExpenseDoc(tid, SYS, r.id, { ack: { codes: ["INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "EXPENSE_PAYEE_MISSING"], actorId: owner.id, via: "qc" } });
  const pv = await call("POST", "/payment-files/preview", kO.rawKey, { docIds: [r.id], templateId: "my", payDate: "2026-11-26" });
  chk("T610-R2", "POST /payment-files/preview (คีย์อ่าน): 1 รายการ 4,000 · เนื้อไฟล์ตามแม่แบบของร้าน (; · สตางค์ไม่มีจุด) · คำเตือน PAYFILE_CUSTOM_FORMAT · ไม่บันทึกอะไร",
    pv.status === 200 && pv.body?.data?.count === 1 && pv.body.data.totalSatang === 4_000_00 && pv.body.data.content.split("\r\n")[1] === '"1234567890";"400000"' && pv.body.data.warnings[0]?.code === "PAYFILE_CUSTOM_FORMAT" && (await prisma.accountPaymentFile.count({ where: { tenantId: tid } })) === 0, "200", `${pv.status} ${j(pv.body?.data && { c: pv.body.data.count, l: pv.body.data.content })}`);
  const prR = await call("POST", "/payment-files", kR.rawKey, { docIds: [r.id] });
  const pr = await call("POST", "/payment-files", kO.rawKey, { docIds: [r.id], payDate: "2026-11-26" });
  const prDup = await call("POST", "/payment-files", kO.rawKey, { docIds: [r.id], payDate: "2026-11-26" });
  const prDupOk = await call("POST", "/payment-files", kO.rawKey, { docIds: [r.id], payDate: "2026-11-26", acknowledge: ["PAYFILE_DUPLICATE"] });
  chk("T610-W3", "POST /payment-files: คีย์อ่าน = 403 · สร้าง PF202611-0001 · ซ้ำ = 409 legal_ack_required (PAYFILE_DUPLICATE) · ยืนยันแล้วได้", prR.status === 403 && ok2(pr.status) && pr.body?.data?.batchNo === "PF202611-0001" && pr.body.data.status === "PREPARED" && prDup.status === 409 && JSON.stringify(prDup.body).includes("PAYFILE_DUPLICATE") && ok2(prDupOk.status), "403/201/409/201", `${prR.status} ${pr.status} ${prDup.status} ${prDupOk.status} ${j(prDup.body)}`);
  const fid = pr.body?.data?.id;
  const ls = await call("GET", "/payment-files", kO.rawKey);
  const one = await call("GET", `/payment-files?id=${fid}`, kO.rawKey);
  chk("T610-R3", "GET /payment-files: 2 ไฟล์ · ?id= ได้ไฟล์เดียวพร้อมรายการ", ls.status === 200 && ls.body?.data?.files.length === 2 && one.body?.data?.files.length === 1 && one.body.data.files[0].items.length === 1, "2/1", `${ls.status} ${j(ls.body?.data?.files?.map((f: Any) => f.batchNo))}`);
  const ct = await call("GET", `/payment-files/${fid}/content`, kO.rawKey);
  chk("T610-R4", "GET /payment-files/{id}/content: เนื้อไฟล์ + sha256 + ชื่อไฟล์ .csv", ct.status === 200 && /^﻿/.test(ct.body?.data?.content ?? "") && ct.body.data.sha256.length === 64 && ct.body.data.fileName === "payment-PF202611-0001.csv", "200", `${ct.status} ${j(ct.body)}`);
  const snt = await call("POST", `/payment-files/${fid}/sent`, kO.rawKey, { note: "ref 1" });
  const snt2 = await call("POST", `/payment-files/${fid}/sent`, kO.rawKey, {});
  chk("T610-W4", "POST /payment-files/{id}/sent: SENT · ซ้ำ = 422", ok2(snt.status) && snt.body?.data?.status === "SENT" && snt2.status === 422, "200/422", `${snt.status} ${snt2.status}`);
  const vd = await call("POST", `/payment-files/${prDupOk.body?.data?.id}/void`, kO.rawKey, { reason: "ไม่ได้ใช้" });
  const vdBad = await call("POST", `/payment-files/${fid}/void`, kO.rawKey, { reason: "x" });
  chk("T610-W5", "POST /payment-files/{id}/void: ยกเลิกได้ · เหตุผลสั้นเกิน = 422", ok2(vd.status) && vdBad.status === 422, "200/422", `${vd.status} ${vdBad.status}`);

  // ═══ เลขา ═══
  const t6c = (REG.ACCOUNT_OPS as Any[]).filter((o) => o.test && /^T61[03]-/.test(o.test));
  const tooled = t6c.filter((o) => o.tool);
  const homes = tooled.map((o) => (SK.SKILLS as Any[]).filter((s) => s.tools.includes(o.tool.name)).map((s) => s.id));
  const st = t6c.filter((o) => !o.tool).map((o) => COV.assistantStatusOf(o));
  chk("T6C-AI1", "op 12 ตัว: เครื่องมือ 8 (อยู่สกิลที่ประกาศ) · ที่เหลือ 4 = VIA หรือไม่เปิด + เหตุผล · ทุกสกิลย่อย ≤ 25",
    t6c.length === 12 && tooled.length === 8 && homes.every((h, i) => h.length === 1 && h[0] === tooled[i].tool.skill) && st.every((s: Any) => s.kind === "via" || (s.kind === "not_exposed" && s.reasonTh)) && (SK.SKILLS as Any[]).filter((s) => s.id.startsWith("account_")).every((s) => s.tools.length <= SK.ACCOUNT_SKILL_BUDGET.maxTools) && SK.accountSkillBudgetProblems().length === 0,
    "12/8", `${t6c.length} ${tooled.length} ${JSON.stringify(st)} ${JSON.stringify(SK.accountSkillBudgetProblems())}`);
  const cat = (id: string) => FN.irreversibleCategoryOf((REG.ACCOUNT_OPS as Any[]).find((o) => o.id === id));
  chk("T6C-AI2", "รั้ว: จับคู่ผังงบ/แม่แบบไฟล์ = ค่าตั้งระดับร้าน · ยกเลิกไฟล์ = VOID · ไฟล์รายการโอนไม่ใช่งานลงเงิน", cat("reports.dbd-mapping.update") === "SHOP_SETTINGS" && cat("payment-files.templates.update") === "SHOP_SETTINGS" && cat("payment-files.void") === "VOID" && !FN.POSTING_OPS.has("payment-files.prepare"), "classes", `${cat("reports.dbd-mapping.update")} ${cat("payment-files.void")}`);
  const read = await AO.runAccountTool(tid, "account_dbd_export", { asOf: "2026-12" }, { systemId: SYS });
  const prev = await AO.runAccountTool(tid, "account_preview_payment_file", { docIds: [r.id] }, { systemId: SYS });
  const before = await prisma.accountPaymentFile.count({ where: { tenantId: tid } });
  const prop = await AO.runAccountTool(tid, "account_mark_payment_file_sent", { paymentFileId: prDupOk.body?.data?.id, note: "x" }, { systemId: SYS });
  const prop2 = await AO.runAccountTool(tid, "account_prepare_payment_file", { docIds: [r.id], acknowledge: ["PAYFILE_DUPLICATE"] }, { systemId: SYS });
  chk("T6C-AI3", "เครื่องมืออ่านทำงาน (ผังงบ · ตัวอย่างไฟล์) · ทำเครื่องหมายส่งแล้ว/สร้างไฟล์ = ข้อเสนอ (ไม่ทำเอง)", read?.mode !== "error" && prev?.mode !== "error" && prop?.mode === "propose" && prop2?.mode === "propose" && (await prisma.accountPaymentFile.count({ where: { tenantId: tid } })) === before, "propose", `${JSON.stringify(read).slice(0, 120)} ${JSON.stringify(prop).slice(0, 160)} ${JSON.stringify(prop2).slice(0, 160)}`);
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  if (tid) {
    const rows: { table_name: string }[] = await prisma.$queryRaw`SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
    let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
    for (let pass = 0; pass < 12 && pending.length; pass++) {
      const still: string[] = [];
      for (const t of pending) { try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tid); } catch { still.push(t); } }
      if (still.length === pending.length) break;
      pending = still;
    }
    await prisma.tenant.deleteMany({ where: { id: tid } });
  }
  if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC API T6c: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
