// QC — API บัญชี ACC T6.1 T6.3 T6.4 T6.8 T6.9 (เลน 2 · T6b): ส่งเอกสาร · statement · นักบัญชี · ภาพรวมการเชื่อม · ตลาดออนไลน์
// test id ของ op (ด่าน fitness F13.1): T61-R1 · T61-R2 · T61-R3 · T61-R4 · T61-W1 · T61-W2 · T61-W3 · T61-W4 · T63-R1 · T63-R2 · T63-R3 · T63-W1 · T63-W2 · T63-W3 · T63-W4 · T63-W5 · T64-R1 · T64-R2 · T64-R3 · T64-R4 · T64-W1 · T64-W2 · T64-W3 · T64-W4 · T64-W5 · T64-W6 · T68-R1 · T69-R1 · T69-R2 · T69-R3 · T69-W1 · T69-W2 · T69-W3 · T69-W4 · T69-W5
// ข้อสอบเต็มของงาน: qc-acc-v2-doc-send · qc-acc-v2-bank-match · qc-acc-v2-accountant · qc-acc-v2-marketplace — ชุดนี้ตรวจรูปคำตอบ REST + สิทธิ์ + เครื่องมือเลขา
// 🔴 tenant ใหม่ของตัวเอง · ลบทิ้งใน finally · ไม่มีอะไรออกจากเครื่อง (ตัวจับ)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-account-api-t6b.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-account-api-t6b");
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
  const fin: Any = await import("@/lib/modules/account/finance" as string);
  const route: Any = await import("@/app/api/v1/account/[...path]/route" as string);
  const stamp = Date.now();
  tid = (await prisma.tenant.create({ data: { name: "QC API T6b", slug: `qc-api-t6b-${stamp}` } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-at6b-${stamp}@qc.local`, name: "เจ้าของ API T6b" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], acceptedAt: new Date() } });
  const SYS = (await sys.createSystem(tid, "ACCOUNT", "บัญชี API T6b")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน API T6b", vatRegistered: true, vatRateBp: 700, taxId: "0105561000777", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const kR = await ak.createApiKey({ tenantId: tid }, "T6b read", { scopes: scopes.expandBundles(["read-only"]), systemId: SYS });
  const kO = await ak.createApiKey({ tenantId: tid }, "T6b owner", { scopes: [...scopes.expandBundles(["accountant"]), "account.settings.manage", "account.import", "account.reconcile", "account.period.close", "account.contact.manage", "account.doc.issue"], systemId: SYS });
  const call = async (method: string, path: string, key: string, body?: unknown) => {
    const headers: Record<string, string> = { authorization: `Bearer ${key}`, ...(method === "GET" ? {} : { "idempotency-key": `t6b-${Date.now()}-${Math.random().toString(16).slice(2)}` }) };
    let b: string | undefined;
    if (body !== undefined) { b = JSON.stringify(body); headers["content-type"] = "application/json"; }
    const req = new Request(`http://x/api/v1/account${path}`, { method, headers, body: b });
    const res = await route[method]!(req, { params: Promise.resolve({ path: path.split("?")[0]!.split("/").filter(Boolean) }) });
    const text = await res.text();
    let p: Any = null; try { p = JSON.parse(text); } catch { p = { _raw: text }; }
    return { status: res.status, body: p };
  };
  const ok2 = (s: number) => s === 200 || s === 201;
  const j = (x: Any) => JSON.stringify(x).slice(0, 300);
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Buyer API", email: "buyer-api-t6b@qc.local", taxId: "0105561999777", branchCode: "00000", address: "x" });
  const iv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, dueDate: new Date(Date.now() + 5 * 86400_000), vatMode: "EXCLUDE", lines: [{ description: "x", qty: 1, unitPrice: 10_000, vatRateBp: 700 }] });
  await acc.issueDocument(tid, SYS, iv.id);

  // ═══ T6.1 ═══
  const r1 = await call("GET", `/documents/${iv.id}/send`, kR.rawKey);
  chk("T61-R1", "GET /documents/{id}/send: ส่งได้ · อีเมล (ตัวจับ) · ยังไม่มีการส่ง", r1.status === 200 && r1.body?.data?.blockReason === null && r1.body.data.email.available === true && Array.isArray(r1.body.data.sends) && r1.body.data.sends.length === 0, "200", `${r1.status} ${j(r1.body)}`);
  const r2 = await call("POST", `/documents/${iv.id}/send/preview`, kR.rawKey, { channel: "EMAIL", purpose: "REMINDER", language: "EN" });
  chk("T61-R2", "POST /send/preview: ภาษาอังกฤษ · ไม่สร้างลิงก์", r2.status === 200 && /^Payment reminder/.test(r2.body?.data?.subject ?? "") && r2.body.data.link === null, "200", `${r2.status} ${j(r2.body)}`);
  const w1r = await call("POST", `/documents/${iv.id}/send`, kR.rawKey, { channel: "EMAIL" });
  const w1 = await call("POST", `/documents/${iv.id}/send`, kO.rawKey, { channel: "EMAIL", purpose: "DOCUMENT" });
  chk("T61-W1", "POST /documents/{id}/send: SENT (ตัวจับ) · คีย์อ่านอย่างเดียว = 403", ok2(w1.status) && w1.body?.data?.status === "SENT" && w1.body.data.transport === "CAPTURE" && w1r.status === 403, "SENT/403", `${w1.status} ${j(w1.body)} ${w1r.status}`);
  // ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): PUT /documents/{id}/dispute ถูกถอด (รวมเป็นพักการตามหนี้ของ T7.9) ⇒ ทดสอบผ่าน POST /documents/{id}/collection-hold · ทางเก่า = 404/405 · พักแล้วรายการเตือนหยุด
  const w2 = await call("POST", `/documents/${iv.id}/collection-hold`, kO.rawKey, { reason: "ยอดผิด" });
  const w2b = await call("POST", `/documents/${iv.id}/collection-hold`, kO.rawKey, {});
  const w2old = await call("PUT", `/documents/${iv.id}/dispute`, kO.rawKey, { disputed: true, note: "ยอดผิด" });
  const w2due = await call("GET", "/collections/due", kR.rawKey);
  const w2row = (w2due.body?.data?.stopped ?? []).find((c: Any) => c.documentId === iv.id);
  chk("T61-W2", "POST /collection-hold: ได้ · ไม่มีเหตุผล = 422 · PUT /dispute เดิมไม่มีแล้ว · รายการเตือนบอกหยุด (พักการตามหนี้)", ok2(w2.status) && w2b.status === 422 && [404, 405].includes(w2old.status) && /พักการตามหนี้/.test(w2row?.stopReason ?? ""), "200/422/404", `${w2.status} ${w2b.status} ${w2old.status} ${j(w2row)}`);
  await call("DELETE", `/documents/${iv.id}/collection-hold`, kO.rawKey, {});
  const w3 = await call("PUT", `/contacts/${cust.id}/reminder-opt-out`, kO.rawKey, { optOut: true });
  chk("T61-W3", "PUT /contacts/{id}/reminder-opt-out", ok2(w3.status) && (await prisma.accountContact.findFirst({ where: { id: cust.id } }))?.reminderOptOut === true, "true", `${w3.status}`);
  // ORACLE-EDIT (audit 1214 S2-A): ค่าตั้งการทวงถาม = ช่อง "ตั้งค่า" ⇒ อ่านด้วย settings.manage (kO)
  const r3 = await call("GET", "/reminders/settings", kO.rawKey);
  chk("T61-R3", "GET /reminders/settings: ปิด · -3,1,7 · แม่แบบ 4", r3.status === 200 && r3.body?.data?.enabled === false && JSON.stringify(r3.body.data.offsets) === "[-3,1,7]" && r3.body.data.templates.length === 4, "off", `${r3.status} ${j(r3.body)}`);
  const w4 = await call("PUT", "/reminders/settings", kO.rawKey, { enabled: true, offsets: [7, -1], maxCount: 4 });
  const w4b = await call("PUT", "/reminders/settings", kO.rawKey, { quietStart: "25:00" });
  chk("T61-W4", "PUT /reminders/settings: เปิด · เรียงวัน [-1,7] · เวลาผิด 422", ok2(w4.status) && w4.body?.data?.enabled === true && JSON.stringify(w4.body.data.offsets) === "[-1,7]" && w4.body.data.maxCount === 4 && w4b.status === 422, "on", `${w4.status} ${j(w4.body)} ${w4b.status}`);
  const r4 = await call("GET", "/collections/due", kR.rawKey);
  chk("T61-R4", "GET /collections/due: รูปคำตอบ (due · stopped · total) · ใบโต้แย้ง/ไม่รับ = stopped", r4.status === 200 && Array.isArray(r4.body?.data?.due) && r4.body.data.stopped.some((x: Any) => x.documentId === iv.id), "stopped", `${r4.status} ${j(r4.body)}`);

  // ═══ T6.3 ═══
  const A = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "ธนาคาร API", bankName: "ทดสอบ", accountNo: "111-1-11111-1" });
  const b1 = await call("GET", "/reconcile/bank-formats", kO.rawKey);
  chk("T63-R1", "GET /reconcile/bank-formats: KBANK ยืนยัน · KTB ไม่ยืนยัน · ไม่มีธนาคารเชื่อมตรง", b1.status === 200 && b1.body?.data?.formats.find((f: Any) => f.code === "KBANK").verified === true && b1.body.data.formats.find((f: Any) => f.code === "KTB").verified === false && b1.body.data.bankFeeds.available === false, "200", `${b1.status} ${j(b1.body)}`);
  const m0 = await call("GET", `/finance-accounts/${A.id}/statement-mapping`, kO.rawKey);
  const m1 = await call("PUT", `/finance-accounts/${A.id}/statement-mapping`, kO.rawKey, { date: "D", credit: "In", debit: "Out", description: "Text" });
  const m1b = await call("PUT", `/finance-accounts/${A.id}/statement-mapping`, kO.rawKey, { date: "D" });
  chk("T63-R2", "GET statement-mapping: ยังไม่มี = null", m0.status === 200 && m0.body?.data?.mapping === null, "null", `${m0.status} ${j(m0.body)}`);
  chk("T63-W1", "PUT statement-mapping: บันทึก · ขาดคอลัมน์เงิน 422", ok2(m1.status) && m1.body?.data?.mapping?.credit === "In" && m1b.status === 422, "saved", `${m1.status} ${j(m1.body)} ${m1b.status}`);
  const RC: Any = await import("@/lib/modules/account/reconcile" as string);
  const pk = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10).split("-").reverse().join("/");
  const imp = await RC.importStatement(ctx, { financeId: A.id, periodKey: pk, source: "GENERIC", fileName: "s.csv", text: `D,Text,In,Out\n${today},ค่าธรรมเนียมธนาคาร,,10.00\n`, useMapping: true });
  const sm = await call("POST", `/reconcile/statements/${imp.statementId}/smart-match`, kO.rawKey, {});
  chk("T63-W2", "POST smart-match: ข้อเสนอ FEE 1", ok2(sm.status) && sm.body?.data?.proposals === 1, "1", `${sm.status} ${j(sm.body)}`);
  const line = await prisma.accountBankStatementLine.findFirst({ where: { statementId: imp.statementId } });
  const ac = await call("POST", `/reconcile/lines/${line!.id}/accept`, kO.rawKey, {});
  const acAgain = await call("POST", `/reconcile/lines/${line!.id}/accept`, kO.rawKey, {});
  chk("T63-W3", "POST lines/{id}/accept: FEE · ซ้ำ = 422", ok2(ac.status) && ac.body?.data?.action === "FEE" && acAgain.status === 422, "FEE", `${ac.status} ${j(ac.body)} ${acAgain.status}`);
  const al = await call("POST", "/reconcile/aliases", kO.rawKey, { contactId: cust.id, alias: "Buyer Co" });
  chk("T63-W4", "POST /reconcile/aliases: บันทึก (ตัวพิมพ์เล็ก)", ok2(al.status) && al.body?.data?.alias === "buyer co", "buyer co", `${al.status} ${j(al.body)}`);
  const alg = await call("GET", "/reconcile/aliases", kO.rawKey);
  chk("T63-R3", "GET /reconcile/aliases: 1 รายการ", alg.status === 200 && alg.body?.data?.aliases?.length === 1, "1", `${alg.status} ${j(alg.body)}`);
  const ald = await call("DELETE", `/reconcile/aliases/${alg.body.data.aliases[0].id}`, kO.rawKey);
  const ald2 = await call("DELETE", `/reconcile/aliases/${alg.body.data.aliases[0].id}`, kO.rawKey);
  chk("T63-W5", "DELETE alias: ลบ · ซ้ำ 404", ok2(ald.status) && ald2.status === 404, "200/404", `${ald.status} ${ald2.status}`);

  // ═══ T6.4 ═══
  const a1 = await call("GET", "/accountants", kO.rawKey);
  chk("T64-R1", "GET /accountants: ว่าง · คีย์อ่าน = 403", a1.status === 200 && a1.body?.data?.accountants?.length === 0 && (await call("GET", "/accountants", kR.rawKey)).status === 403, "[]", `${a1.status} ${j(a1.body)}`);
  const a2 = await call("POST", "/accountants", kO.rawKey, { name: "นักบัญชี", phone: "0812345679" });
  chk("T64-W1", "POST /accountants ด้วยคีย์ API = 403 (ต้องเป็นเจ้าของ/ผู้จัดการที่ล็อกอิน)", a2.status === 403, "403", `${a2.status} ${j(a2.body)}`);
  const a3 = await call("DELETE", "/accountants/nope", kO.rawKey);
  chk("T64-W2", "DELETE /accountants/{id} ด้วยคีย์ API = 403", a3.status === 403, "403", `${a3.status}`);
  const q = await call("GET", "/review-queue?withAudit=false", kO.rawKey);
  chk("T64-R2", "GET /review-queue: counts 4 หมวด", q.status === 200 && ["FLAGGED_JV", "UNAPPROVED_JV", "AUDIT_FINDING", "REVIEW_NOTE"].every((k) => typeof q.body?.data?.counts?.[k] === "number"), "counts", `${q.status} ${j(q.body)}`);
  const rn = await call("POST", "/review-items", kO.rawKey, { targetType: "DOCUMENT", targetId: iv.id, body: "ตรวจยอด" });
  const rnBad = await call("POST", "/review-items", kO.rawKey, { targetType: "PERIOD", targetId: "2026-13", body: "x" });
  chk("T64-W3", "POST /review-items: ได้ · งวดผิด 422", ok2(rn.status) && !!rn.body?.data?.id && rnBad.status === 422, "id", `${rn.status} ${j(rn.body)} ${rnBad.status}`);
  const rr = await call("POST", `/review-items/${rn.body.data.id}/resolve`, kO.rawKey, { note: "ok" });
  chk("T64-W4", "POST /review-items/{id}/resolve: ปิด · ซ้ำ 422", ok2(rr.status) && (await call("POST", `/review-items/${rn.body.data.id}/resolve`, kO.rawKey, {})).status === 422, "200/422", `${rr.status}`);
  const sg0 = await call("GET", `/periods/${pk}/signoffs`, kO.rawKey);
  chk("T64-R3", "GET /periods/{key}/signoffs: ว่าง", sg0.status === 200 && sg0.body?.data?.accountant === null && sg0.body.data.owner === null, "null", `${sg0.status} ${j(sg0.body)}`);
  // ORACLE-EDIT (audit 1214 A2 ข้อ 4): ผู้ลงนามผ่านคีย์ = ผู้ออกคีย์ ⇒ คีย์รุ่นเดิมที่ไม่รู้ผู้ออก (kO) ลงนามไม่ได้ทุกบทบาท ·
  //   การอนุมัติของนักบัญชีจึงใช้คีย์ที่เจ้าของออก (kSign) · ข้อยืนยันเดิม "OWNER ด้วยคีย์ (ที่ไม่ใช่ของเจ้าของ) = 422" คงไว้ด้วย kO
  const kSign = await ak.createApiKey({ tenantId: tid }, "T6b signer", { scopes: ["account.period.close", "account.journal.view"], systemId: SYS, createdById: owner.id });
  const sg1 = await call("POST", `/periods/${pk}/signoff`, kSign.rawKey, { role: "ACCOUNTANT", note: "ok" });
  const sgOwner = await call("POST", `/periods/${pk}/signoff`, kO.rawKey, { role: "OWNER" });
  chk("T64-W5", "POST signoff: นักบัญชีอนุมัติ · OWNER ด้วยคีย์ = 422 (เจ้าของเท่านั้น)", ok2(sg1.status) && !!sg1.body?.data?.accountant && sgOwner.status === 422, "200/422", `${sg1.status} ${j(sg1.body)} ${sgOwner.status}`);
  const sgR = await call("POST", `/periods/${pk}/signoff/revoke`, kSign.rawKey, { role: "ACCOUNTANT", reason: "แก้" });
  chk("T64-W6", "POST signoff/revoke: ถอน", ok2(sgR.status) && sgR.body?.data?.accountant === null, "null", `${sgR.status} ${j(sgR.body)}`);
  const cp = await call("GET", `/periods/${pk}/closing-pack`, kO.rawKey);
  chk("T64-R4", "GET closing-pack: ZIP base64 (PK) + รายชื่อไฟล์", cp.status === 200 && Buffer.from(cp.body?.data?.zipBase64 ?? "", "base64").toString("latin1").startsWith("PK") && cp.body.data.files.includes("อ่านก่อน.txt"), "PK", `${cp.status} ${j({ ...cp.body?.data, zipBase64: undefined })}`);

  // ═══ T6.8 ═══
  const io = await call("GET", "/integrations/overview", kR.rawKey);
  chk("T68-R1", "GET /integrations/overview: 5 ระบบ", io.status === 200 && io.body?.data?.systems?.length === 5, "5", `${io.status} ${j(io.body)}`);

  // ═══ T6.9 ═══
  const mm = await call("GET", "/marketplace/mappings", kO.rawKey);
  chk("T69-R1", "GET /marketplace/mappings: 4 แพลตฟอร์ม · ไม่มีรูปแบบยืนยัน · API ไม่เปิด", mm.status === 200 && mm.body?.data?.platforms?.length === 4 && mm.body.data.platforms.every((p: Any) => p.presetVerified === false && p.mapping === null) && mm.body.data.api.available === false, "4", `${mm.status} ${j(mm.body)}`);
  const mw = await call("PUT", "/marketplace/mappings/LAZADA", kO.rawKey, { columns: { orderId: "Order", sale: "Amount", commission: "Fee", payout: "Payout" }, bankFinanceId: A.id });
  const mwBad = await call("PUT", "/marketplace/mappings/AMAZON", kO.rawKey, { columns: { orderId: "a", sale: "b" } });
  chk("T69-W1", "PUT mapping LAZADA · แพลตฟอร์มไม่รู้จัก 422", ok2(mw.status) && mw.body?.data?.mapping?.columns?.sale === "Amount" && mwBad.status === 422, "saved", `${mw.status} ${j(mw.body)} ${mwBad.status}`);
  const FILE = "Order,Amount,Fee,Payout\nL1,107.00,10.70,96.30\n";
  const pv = await call("POST", "/marketplace/LAZADA/preview", kO.rawKey, { text: FILE });
  chk("T69-R2", "POST preview: ขาย 10,700 · ภาษีขาย 700 · ค่าธรรมเนียม 1,070 · โอน 9,630 · ผลต่าง 0 · คำเตือนไม่มี path ภายใน", pv.status === 200 && pv.body?.data?.totals?.saleNet === 10_700 && pv.body.data.totals.outputVat === 700 && pv.body.data.totals.fees === 1_070 && pv.body.data.totals.payout === 9_630 && pv.body.data.totals.difference === 0 && pv.body.data.warnings.every((w: Any) => !FORBID.test(`${w.messageTh} ${w.lawTh ?? ""}`)), "hand", `${pv.status} ${j(pv.body?.data?.totals)}`);
  const im = await call("POST", "/marketplace/LAZADA/imports", kO.rawKey, { fileName: "laz.csv", text: FILE });
  chk("T69-W2", "POST imports: ร่าง 1 · ซ้ำ 422", ok2(im.status) && im.body?.data?.rows === 1 && (await call("POST", "/marketplace/LAZADA/imports", kO.rawKey, { fileName: "laz.csv", text: FILE })).status === 422, "1", `${im.status} ${j(im.body)}`);
  const ims = await call("GET", "/marketplace/imports", kO.rawKey);
  chk("T69-R3", "GET /marketplace/imports: 1 ร่าง", ims.status === 200 && ims.body?.data?.imports?.[0]?.status === "DRAFT", "DRAFT", `${ims.status} ${j(ims.body)}`);
  const fi = await call("PUT", `/marketplace/imports/${im.body.data.importId}/fee-invoice`, kO.rawKey, { status: "RECEIVED" });
  chk("T69-W3", "PUT fee-invoice: RECEIVED", ok2(fi.status) && (await prisma.accountMarketplaceImport.findFirst({ where: { id: im.body.data.importId } }))?.feeTaxInvoice === "RECEIVED", "RECEIVED", `${fi.status}`);
  const po = await call("POST", `/marketplace/imports/${im.body.data.importId}/post`, kO.rawKey, {});
  chk("T69-W4", "POST post: ลงบัญชี 1 ใบสำคัญ · ซ้ำ 422", ok2(po.status) && !!po.body?.data?.entryId && (await call("POST", `/marketplace/imports/${im.body.data.importId}/post`, kO.rawKey, {})).status === 422, "entry", `${po.status} ${j(po.body)}`);
  const vo = await call("POST", `/marketplace/imports/${im.body.data.importId}/void`, kO.rawKey, { reason: "ผิด" });
  chk("T69-W5", "POST void: กลับรายการ", ok2(vo.status) && !!(await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, reversalOfId: po.body.data.entryId } })), "reversed", `${vo.status} ${j(vo.body)}`);

  // ═══ เครื่องมือเลขา + รั้ว ═══
  const t6b = (REG.ACCOUNT_OPS as Any[]).filter((o) => o.test && /^T6[1-9]-/.test(o.test) && /^T6(1|3|4|8|9)-/.test(o.test));
  const tooled = t6b.filter((o) => o.tool);
  const homes = tooled.map((o) => (SK.SKILLS as Any[]).filter((s) => s.tools.includes(o.tool.name)).map((s) => s.id));
  // ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): op documents.dispute + เครื่องมือ account_set_document_dispute ถูกถอด (รวมเป็นพักการตามหนี้ของ T7.9) ⇒ op 34 · เครื่องมือ 31 · เพดานต่อสกิลเป็นของ T7.9 (ACCOUNT_SKILL_BUDGET 25 · เดิม 40)
  chk("T6B-AI1", "op T6b มีเครื่องมือเลขา 31 ตัว (ไม่เปิด 3: เชิญ/ถอนนักบัญชี = การควบคุมสิทธิ์ · ชุดปิดบัญชี = ไฟล์) · อยู่สกิลย่อยตามที่ประกาศ · ทุกสกิลย่อย ≤ 25 (T7.9)",
    t6b.length === 34 && tooled.length === 31 && homes.every((h, i) => h.length === 1 && h[0] === tooled[i].tool.skill) && (SK.SKILLS as Any[]).filter((s) => s.id.startsWith("account_")).every((s) => s.tools.length <= SK.ACCOUNT_SKILL_BUDGET.maxTools), "31", `${t6b.length} ${tooled.length} ${JSON.stringify((SK.SKILLS as Any[]).filter((s) => s.id.startsWith("account_")).map((s) => [s.id, s.tools.length]))}`);
  const cat = (id: string) => FN.irreversibleCategoryOf((REG.ACCOUNT_OPS as Any[]).find((o) => o.id === id));
  chk("T6B-AI2", "รั้ว: ส่ง = SEND · ค่าตั้ง = SHOP_SETTINGS · ลงนาม = PERIOD · ยกเลิกนำเข้า = VOID · ลงบัญชีแพลตฟอร์ม/รับข้อเสนอ = ลงเงิน (วงเงิน)",
    cat("documents.send") === "SEND" && cat("reminders.settings.update") === "SHOP_SETTINGS" && cat("marketplace.mapping.update") === "SHOP_SETTINGS" && cat("periods.signoff") === "PERIOD" && cat("marketplace.void") === "VOID" && FN.POSTING_OPS.has("marketplace.post") && FN.POSTING_OPS.has("reconcile.accept-proposal"), "classes", `${cat("documents.send")} ${cat("periods.signoff")}`);
  const run = await AO.runAccountTool(tid, "account_integration_overview", {}, { systemId: SYS });
  const prop = await AO.runAccountTool(tid, "account_send_document", { documentId: iv.id, channel: "EMAIL" }, { systemId: SYS });
  chk("T6B-AI3", "เครื่องมืออ่านทำงาน · ส่งเอกสาร = ข้อเสนอสองชั้น (DESTRUCTIVE) ไม่ส่งเอง", run?.mode !== "error" && prop?.mode === "propose" && prop.risk === "DESTRUCTIVE" && (await prisma.accountDocSend.count({ where: { documentId: iv.id } })) === 1, "propose", `${JSON.stringify(run).slice(0, 150)} ${JSON.stringify(prop).slice(0, 200)}`);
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
console.log(`\n===== QC API T6b: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
