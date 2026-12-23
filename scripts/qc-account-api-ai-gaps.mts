// QC — AI-COVERAGE (20 ธ.ค.): op ใหม่ของบัญชีที่เดิมทำได้แค่บนจอ (GAP-AUDIT ข้อ 2 · 3)
//   P  คิวลงบัญชีจากระบบอื่น: postings.list (AIC-P1) · postings.retry (AIC-P2) · postings.acknowledge (AIC-P3)
//      REST ไปกลับ · สิทธิ์เท่าปุ่มบนจอ (report.view / journal.adjust / period.close) · เหตุผลบังคับ · audit account.posting.retry/ack · กันซ้ำ (Idempotency-Key) ·
//      ทางผู้ช่วย: อ่านทันที · ลองใหม่ = ข้อเสนอ · รับทราบ = ข้อเสนอสองชั้น · พนักงานไม่มีคีย์กดไม่ผ่าน · ลงบัญชีเงินเดือนย้อนหลังไม่มี op
//   D  PDF ของเอกสาร: documents.pdf (AIC-D1) · documents.print-link (AIC-D2)
//      ปริยาย = สำเนาเสมอ (ไม่กินต้นฉบับ) · ขอต้นฉบับได้เมื่อส่ง request=PRINT ชัดเจน (บันทึก ORIGINAL) · ครั้งถัดไป = สำเนา · พิมพ์ต้นฉบับซ้ำต้องรับทราบคำเตือน (409) ·
//      ทุกครั้งบันทึก AccountDocumentPrint ช่องทาง PDF + AuditLog account.doc.print.<kind> · ไฟล์เป็น PDF จริง · เครื่องมือเลขาคืนลิงก์ (ไม่มีไบต์) และเป็นสำเนา ·
//      ข้ามร้าน = 404 · ไม่มีสิทธิ์ดูเอกสาร = 403/404
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh bash /tmp/shark-acc-qc/audit1214/withenv.sh pnpm exec tsx scripts/qc-account-api-ai-gaps.mts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; pinQcAccountClock: () => Promise<Date> };
accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${String(a).slice(0, 700)}`}`);
};
const J = (s: string): Any => { try { return JSON.parse(s); } catch { return { _raw: s }; } };
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const TAG = `aicg${Date.now().toString(36)}`;
const tids: string[] = [];
const users: string[] = [];
try {
  const reg = (await import("@/lib/modules/account/api/registry")) as Any;
  const cov = (await import("@/lib/modules/account/api/assistant-coverage")) as Any;
  const tools = (await import("@/lib/ai/tools")) as Any;
  const props = (await import("@/lib/ai/proposals")) as Any;
  const actorMod = (await import("@/lib/ai/actor")) as Any;
  const owner = (await import("@/lib/ai/conversation-owner")) as Any;
  const ak = (await import("@/lib/api-keys/service")) as Any;
  const scopesMod = (await import("@/lib/api-keys/scopes")) as Any;
  const rl = (await import("@/lib/core/rate-limit")) as Any;
  const disp = (await import("@/lib/modules/account/api/dispatch")) as Any;
  const OPS: Any[] = reg.ACCOUNT_OPS;
  const byId = new Map(OPS.map((o) => [o.id, o]));

  // ═══ ทะเบียน ═══
  const want: Record<string, [string, string, string, string | null]> = {
    "postings.list": ["GET", "read", "account.report.view", "account_posting_issues"],
    "postings.retry": ["POST", "write", "account.journal.adjust", "account_retry_postings"],
    "postings.acknowledge": ["POST", "write", "account.period.close", "account_acknowledge_postings"],
    "documents.pdf": ["GET", "read", "account.doc.view", null],
    "documents.pdf.original": ["POST", "write", "account.doc.view", null], // REVIEW-FIX S4
    "documents.print-link": ["GET", "read", "account.doc.view", "account_document_print_link"],
  };
  const bad = Object.entries(want).filter(([id, [m, k, a, t]]) => { const o = byId.get(id); return !o || o.method !== m || o.kind !== k || o.action !== a || (o.tool?.name ?? null) !== t; });
  // test id ที่ op อ้าง (fitness F13.1): AIC-P1 · AIC-P2 · AIC-P3 · AIC-D1 · AIC-D2
  const TEST_OF: Record<string, string> = { "postings.list": "AIC-P1", "postings.retry": "AIC-P2", "postings.acknowledge": "AIC-P3", "documents.pdf": "AIC-D1", "documents.pdf.original": "AIC-D1", "documents.print-link": "AIC-D2" };
  for (const [id, t] of Object.entries(TEST_OF)) if (byId.get(id)?.test !== t) bad.push([id, ["", "", "", null]]);
  const payrollOp = OPS.filter((o) => /payroll/i.test(o.id) && /post/i.test(o.id));
  chk("AICG-R1", "op ใหม่ 6 ตัว: method/kind/สิทธิ์ตรงปุ่มบนจอ (ดู report.view · ลองใหม่ journal.adjust · รับทราบ period.close · PDF doc.view) · PDF ไบต์ไม่เปิดให้เลขา (binary_pdf) · ลิงก์หน้าพิมพ์เป็นเครื่องมือ · ลงบัญชีเงินเดือนย้อนหลังไม่มี op", bad.length === 0 && cov.ACCOUNT_OPS_NOT_EXPOSED["documents.pdf"] === "binary_pdf" && cov.ACCOUNT_OPS_NOT_EXPOSED["documents.pdf.original"] === "binary_pdf" && payrollOp.length === 0, "ตามสัญญา", `bad=${bad.map(([id]) => id).join(",")} payroll=${payrollOp.map((o: Any) => o.id).join(",")}`);
  const { DESTRUCTIVE_KINDS } = (await import("@/lib/ai/kind-tables")) as Any;
  const fence = (await import("@/lib/ai/account-fence")) as Any;
  chk("AICG-R2", "รับทราบรายการลงบัญชี = งานกลับไม่ได้หมวดงวด (ยืนยันสองชั้น) · ลองใหม่ = ข้อเสนอชั้นเดียว", fence.irreversibleCategoryOf?.(byId.get("postings.acknowledge")) === "PERIOD" && !fence.irreversibleCategoryOf?.(byId.get("postings.retry")), "PERIOD", `${fence.irreversibleCategoryOf?.(byId.get("postings.acknowledge"))} ${fence.irreversibleCategoryOf?.(byId.get("postings.retry"))} ${DESTRUCTIVE_KINDS.size}`);

  // ═══ ร้านทดสอบ ═══
  const shop = await F.setupWhtShop(`QC AIC บัญชี ${TAG}`, `qc-aicg`);
  tids.push(shop.tid);
  const T = shop.tid as string;
  const SYS = shop.SYS as string;
  const ownerId = shop.owner.id as string;
  const ownerM = { role: "OWNER", unitAccess: ["*"], permissions: {} };
  const ownerA = actorMod.aiMemberActor(T, ownerId, ownerM);
  const mkStaff = async (sfx: string, p: Record<string, unknown>) => {
    const u = await P.user.create({ data: { email: `${TAG}-${sfx}@qc.invalid`, name: `QC ${sfx}` } });
    users.push(u.id);
    const m = { role: "STAFF", unitAccess: ["*"], permissions: p };
    await P.membership.create({ data: { userId: u.id, tenantId: T, ...m, acceptedAt: new Date() } });
    return { id: u.id as string, m, actor: actorMod.aiMemberActor(T, u.id, m) };
  };
  const viewer = await mkStaff("viewer", { "account.report.view": true });
  const shopB = await F.setupWhtShop(`QC AIC บัญชี B ${TAG}`, `qc-aicg-b`);
  tids.push(shopB.tid);
  const mkKey = async (tid: string, sys: string, scopes: string[], createdById: string, name: string) => (await ak.createApiKey({ tenantId: tid }, name, { scopes, systemId: sys, createdById }));
  const ALL = [...scopesMod.ACCOUNT_SCOPE_KEYS];
  const kOwner = await mkKey(T, SYS, ALL, ownerId, `QC AIC owner ${TAG}`);
  const kView = await mkKey(T, SYS, ["account.report.view", "account.doc.view"], ownerId, `QC AIC view ${TAG}`);
  const kB = await mkKey(shopB.tid, shopB.SYS, ALL, shopB.owner.id, `QC AIC B ${TAG}`);
  const rest = async (k: Any, method: string, path: string, body?: Any, idem?: string) => {
    rl.resetRateLimit?.(`apiv1:${k.id}`);
    const qs = method === "GET" && body ? `?${new URLSearchParams(body).toString()}` : "";
    const res: Response = await disp.dispatch(method, new Request(`http://qc.local/api/v1/account/${path}${qs}`, { method, headers: { authorization: `Bearer ${k.rawKey}`, "content-type": "application/json", ...(method !== "GET" ? { "idempotency-key": idem ?? `aicg-${Math.random().toString(36).slice(2)}` } : {}) }, ...(method !== "GET" && body !== undefined ? { body: JSON.stringify(body) } : {}) }), { path: path.split("/") });
    const j = J(await res.text());
    return { status: res.status, body: j?.data ?? j, raw: j };
  };
  const convs = new Map<string, string>();
  const conv = async (actor: Any) => {
    if (!convs.has(actor.userId)) {
      const id = owner.newConversationId({ tenantId: T, actor });
      await P.aiConversation.create({ data: { id, tenantId: T, title: `qc ${TAG}` } });
      convs.set(actor.userId, id);
    }
    return convs.get(actor.userId)!;
  };
  const run = async (actor: Any, name: string, args: Any, withConv = true) => J(await tools.runTool({ tenantId: T, actor, ...(withConv ? { conversationId: await conv(actor) } : {}) }, name, args));
  const exec = (m: Any, userId: string, id: string, confirm2x = true) => props.executeProposal(m, { tenantId: T }, id, { userId, confirm2x });

  // คิว: เหตุการณ์ลงบัญชีที่ล้มถาวร 3 แถว (ใช้ ลองใหม่ · รับทราบ · รับทราบผ่านเลขา)
  const mkEvent = async (key: string, status = "FAILED") => (await P.outboxEvent.create({ data: { tenantId: T, systemId: SYS, type: "pos.sale.paid", payload: { saleId: `qc-missing-${key}` }, idempotencyKey: `${TAG}-${key}`, status, attempts: 5, lastError: "QC: ทดสอบล้ม", createdAt: new Date(Date.now() - 3600_000) } })).id as string;
  const evRetry = await mkEvent("retry");
  const evAck = await mkEvent("ack");
  const evAck2 = await mkEvent("ack2");
  const evB = (await P.outboxEvent.create({ data: { tenantId: shopB.tid, systemId: shopB.SYS, type: "pos.sale.paid", payload: {}, idempotencyKey: `${TAG}-b`, status: "FAILED", attempts: 5, lastError: "QC" } })).id as string;

  // ═══ P1 อ่าน ═══
  const l1 = await rest(kView, "GET", "postings");
  const ids1 = (l1.body?.items ?? []).map((i: Any) => i.id);
  chk("AICG-P1.1", "REST GET /postings (คีย์ report.view): 200 · มีเหตุการณ์ของร้านนี้ครบ 3 แถว (FAILED · กันปิดงวด · retryable/acknowledgeable) · ไม่มีของร้าน B · มี unpostedPayrollRuns", l1.status === 200 && [evRetry, evAck, evAck2].every((x) => ids1.includes(x)) && !ids1.includes(evB) && (l1.body?.items ?? []).filter((i: Any) => [evRetry, evAck].includes(i.id)).every((i: Any) => i.state === "FAILED" && i.acknowledgeable === true && i.blocksPeriodClose === true) && Array.isArray(l1.body?.unpostedPayrollRuns), "รายการ", JSON.stringify(l1.body).slice(0, 400));
  const kNo = await mkKey(T, SYS, ["account.doc.view"], ownerId, `QC AIC noview ${TAG}`);
  const l2 = await rest(kNo, "GET", "postings");
  chk("AICG-P1.2", "คีย์ที่ไม่มี account.report.view = 403", l2.status === 403, "403", String(l2.status));
  const t1 = await run(ownerA, "account_posting_issues", {}, false);
  chk("AICG-P1.3", "ผู้ช่วย account_posting_issues = อ่านทันที (ไม่มีข้อเสนอ) เห็นรายการเดียวกัน", !t1.error && !t1.proposalId && JSON.stringify(t1).includes(evAck), "อ่าน", JSON.stringify(t1).slice(0, 200));

  // ═══ P2 ลองใหม่ ═══
  const rv = await rest(kView, "POST", "postings/retry", { eventIds: [evRetry] });
  const idem = `aicg-retry-${TAG}`;
  const r1 = await rest(kOwner, "POST", "postings/retry", { eventIds: [evRetry] }, idem);
  const r1b = await rest(kOwner, "POST", "postings/retry", { eventIds: [evRetry] }, idem);
  const ev1 = await P.outboxEvent.findFirst({ where: { id: evRetry }, select: { status: true, attempts: true, ackAt: true } });
  const aud1 = await P.auditLog.count({ where: { tenantId: T, action: "account.posting.retry" } });
  chk("AICG-P2.1", "REST POST /postings/retry: คีย์ไม่มี journal.adjust = 403 · มีสิทธิ์ = 200 {reset:[id], result} · Idempotency-Key ซ้ำ = คำตอบเดิม ไม่ลองซ้ำ (audit account.posting.retry 1 แถว) · เหตุการณ์ถูกรีเซ็ตแล้วประมวลผล (attempts เปลี่ยน)", rv.status === 403 && r1.status === 200 && (r1.body?.reset ?? []).includes(evRetry) && r1b.status === 200 && JSON.stringify(r1b.body?.reset) === JSON.stringify(r1.body?.reset) && JSON.stringify(r1b.body?.result) === JSON.stringify(r1.body?.result) && aud1 === 1 && ev1?.attempts !== 5, "ตามสัญญา", JSON.stringify({ rv: rv.status, r1, r1b: r1b.body, ev1, aud1 }));
  const p2 = await run(ownerA, "account_retry_postings", { eventIds: [evRetry] });
  const p2row = p2.proposalId ? await P.aiProposal.findFirst({ where: { id: String(p2.proposalId) }, select: { status: true, risk: true } }) : null;
  const aud2a = await P.auditLog.count({ where: { tenantId: T, action: "account.posting.retry" } });
  const p2v = p2.proposalId ? await exec(viewer.m, viewer.id, String(p2.proposalId)) : { ok: false };
  const p2e = p2.proposalId ? await exec(ownerM, ownerId, String(p2.proposalId)) : { ok: false, note: JSON.stringify(p2) };
  const aud2b = await P.auditLog.count({ where: { tenantId: T, action: "account.posting.retry" } });
  chk("AICG-P2.2", "ผู้ช่วย account_retry_postings = ข้อเสนอชั้นเดียว (ยังไม่ลอง) · พนักงานที่มีแค่ report.view กดไม่ผ่าน · เจ้าของร้านกด = ลองจริง (audit เพิ่ม)", p2row?.status === "PENDING" && p2row?.risk === "NORMAL" && aud2a === aud1 && p2v.ok === false && p2e.ok === true && aud2b === aud1 + 1, "ข้อเสนอ→มีผล", JSON.stringify({ p2, p2row, p2v, p2e, aud2a, aud2b }));

  // ═══ P3 รับทราบ ═══
  const a0 = await rest(kOwner, "POST", "postings/acknowledge", { eventIds: [evAck], reason: "สั้น" });
  const aV = await rest(kView, "POST", "postings/acknowledge", { eventIds: [evAck], reason: "บิลทดสอบที่ไม่มีอยู่จริง" });
  const aOk = await rest(kOwner, "POST", "postings/acknowledge", { eventIds: [evAck, evB], reason: "บิลทดสอบที่ไม่มีอยู่จริง" });
  const evA = await P.outboxEvent.findFirst({ where: { id: evAck }, select: { ackAt: true, ackReason: true, ackById: true } });
  const evBr = await P.outboxEvent.findFirst({ where: { id: evB }, select: { ackAt: true } });
  const audA = await P.auditLog.findFirst({ where: { tenantId: T, action: "account.posting.ack" }, orderBy: { createdAt: "desc" }, select: { actorId: true, after: true } });
  chk("AICG-P3.1", "REST POST /postings/acknowledge: เหตุผลสั้นกว่า 5 = 422 · คีย์ไม่มี period.close = 403 · มีสิทธิ์ = 200 รับทราบแถวของร้านนี้ (แถวร้าน B ข้าม) · เก็บเหตุผล + ผู้ออกคีย์ · audit account.posting.ack", a0.status === 422 && aV.status === 403 && aOk.status === 200 && (aOk.body?.acknowledged ?? []).includes(evAck) && !(aOk.body?.acknowledged ?? []).includes(evB) && !!evA?.ackAt && evA?.ackReason === "บิลทดสอบที่ไม่มีอยู่จริง" && evA?.ackById === ownerId && !evBr?.ackAt && !!audA, "ตามสัญญา", JSON.stringify({ a0: a0.status, aV: aV.status, aOk: aOk.body, evA, evBr, audA }));
  const p3 = await run(ownerA, "account_acknowledge_postings", { eventIds: [evAck2], reason: "ลงไม่ได้จริง ทดสอบเลขา" });
  const p3row = p3.proposalId ? await P.aiProposal.findFirst({ where: { id: String(p3.proposalId) }, select: { status: true, risk: true } }) : null;
  const p3f = p3.proposalId ? await exec(ownerM, ownerId, String(p3.proposalId), false) : { ok: false };
  const still3 = (await P.outboxEvent.findFirst({ where: { id: evAck2 }, select: { ackAt: true } }))?.ackAt;
  const p3s = p3.proposalId ? await exec(ownerM, ownerId, String(p3.proposalId), true) : { ok: false };
  const done3 = await P.outboxEvent.findFirst({ where: { id: evAck2 }, select: { ackAt: true, ackById: true } });
  chk("AICG-P3.2", "ผู้ช่วย account_acknowledge_postings = ข้อเสนอสองชั้น: กดครั้งแรกยังไม่มีผล · ยืนยันชั้นที่สองแล้วรับทราบจริงในนามคนกด", p3row?.status === "PENDING" && p3row?.risk === "DESTRUCTIVE" && p3f.ok === false && !still3 && p3s.ok === true && !!done3?.ackAt && done3?.ackById === ownerId, "สองชั้น", JSON.stringify({ p3, p3row, p3f, p3s, done3 }));

  // ═══ D PDF ═══
  const cr = await rest(kOwner, "POST", "documents", { type: "INVOICE", contactId: shop.cust.id ?? shop.cust, lines: [{ description: "ค่าบริการดำน้ำ", qty: 1, unitPriceSatang: 1_070_000 }] });
  const docId = cr.body?.id ?? cr.body?.document?.id ?? cr.body?.documentId;
  const iss = docId ? await rest(kOwner, "POST", `documents/${docId}/issue`, {}) : { status: 0, body: cr.raw };
  const prints = async () => P.accountDocumentPrint.findMany({ where: { documentId: docId }, orderBy: { createdAt: "asc" }, select: { kind: true, channel: true, actorType: true } });
  const d1 = await rest(kView, "GET", `documents/${docId}/pdf`);
  const pr1 = await prints();
  const pdfOk = typeof d1.body?.pdfBase64 === "string" && Buffer.from(d1.body.pdfBase64, "base64").subarray(0, 5).toString() === "%PDF-";
  chk("AICG-D1.1", "REST GET /documents/{id}/pdf ปริยาย: 200 ไฟล์ PDF จริง (%PDF-) · บันทึกการพิมพ์ = COPY ช่องทาง PDF ผู้กระทำ API_KEY · ไม่มีต้นฉบับถูกบันทึก (ไม่กินต้นฉบับ)", iss.status === 200 && d1.status === 200 && pdfOk && d1.body?.printKind === "COPY" && pr1.length === 1 && pr1[0].kind === "COPY" && pr1[0].channel === "PDF" && pr1[0].actorType === "API_KEY", "สำเนา", JSON.stringify({ cr: cr.status, iss: iss.status, d1: { s: d1.status, k: d1.body?.printKind, b: d1.body?.bytes }, pr1 }));
  const lk = await run(ownerA, "account_document_print_link", { documentId: docId }, false);
  const pr2 = await prints();
  chk("AICG-D1.2", "ผู้ช่วย account_document_print_link = ลิงก์หน้าพิมพ์ติด ?copy=1 ไม่มีไบต์ · ไม่เขียนแถวการพิมพ์/audit เลย (อ่านล้วน) · ยังไม่มีต้นฉบับ", !lk.error && /\/account\/print\/[^?]+\?copy=1$/.test(String(lk.path)) && !/pdfBase64/.test(JSON.stringify(lk)) && !lk.printId && pr2.length === 1 && pr2.every((p: Any) => p.kind === "COPY"), "ลิงก์สำเนา ไม่เขียน", JSON.stringify({ lk, pr2 }));
  // REVIEW-FIX S4: ต้นฉบับ = POST + Idempotency-Key · GET ขอต้นฉบับไม่ได้ (422 ไม่มีแถวใหม่)
  const dGet = await rest(kOwner, "GET", `documents/${docId}/pdf`, { request: "PRINT" });
  const prAfterGet = await prints();
  const idemO = `aicg-orig-${TAG}`;
  const d2 = await rest(kOwner, "POST", `documents/${docId}/pdf`, { request: "PRINT" }, idemO);
  const d2r = await rest(kOwner, "POST", `documents/${docId}/pdf`, { request: "PRINT" }, idemO);
  const d3 = await rest(kOwner, "POST", `documents/${docId}/pdf`, { request: "PRINT" });
  const d4 = await rest(kOwner, "POST", `documents/${docId}/pdf`, { request: "REPRINT_ORIGINAL" });
  const pr3 = await prints();
  const auds = await P.auditLog.findMany({ where: { tenantId: T, targetId: docId, action: { startsWith: "account.doc.print." } }, select: { action: true } });
  chk("AICG-D1.3", "ขอต้นฉบับ: GET ขอไม่ได้ (422 ไม่เขียนแถว) · POST request=PRINT + Idempotency-Key = ORIGINAL ครั้งเดียว · ส่งซ้ำคีย์เดิม = printId เดิม · ขอซ้ำ = COPY · พิมพ์ต้นฉบับซ้ำโดยไม่รับทราบคำเตือน = 409 · ทุกครั้งมี AuditLog account.doc.print.<kind>", dGet.status === 422 && prAfterGet.length === pr2.length && d2.status === 200 && d2.body?.printKind === "ORIGINAL" && d2r.status === 200 && d2r.body?.printId === d2.body?.printId && d3.body?.printKind === "COPY" && d4.status === 409 && pr3.filter((p: Any) => p.kind === "ORIGINAL").length === 1 && auds.length === pr3.length, "ตามกติกา", JSON.stringify({ d2: d2.body?.printKind, d3: d3.body?.printKind, d4: [d4.status, JSON.stringify(d4.raw).slice(0, 120)], pr3, auds: auds.length }));
  // REVIEW-FIX S4: สร้างไฟล์ไม่สำเร็จ = ไม่มีแถวการพิมพ์ (ต้นฉบับไม่ถูกใช้ไปเปล่า)
  const crTwo = await rest(kOwner, "POST", "documents", { type: "INVOICE", contactId: shop.cust.id ?? shop.cust, lines: [{ description: "ทดสอบสร้างไฟล์ล้ม", qty: 1, unitPriceSatang: 500_000 }] });
  const docTwo = crTwo.body?.id ?? crTwo.body?.document?.id ?? crTwo.body?.documentId;
  if (docTwo) await rest(kOwner, "POST", `documents/${docTwo}/issue`, {});
  const etaxMod = (await import("@/lib/modules/account/etax-pdf")) as Any;
  const origGen = etaxMod.pdfkitEtaxGenerator.generate;
  etaxMod.pdfkitEtaxGenerator.generate = async () => { throw new Error("QC: pdf generation failed"); };
  const dFail = docTwo ? await rest(kOwner, "POST", `documents/${docTwo}/pdf`, { request: "PRINT" }) : { status: 0 };
  etaxMod.pdfkitEtaxGenerator.generate = origGen;
  const prTwoFail = docTwo ? await P.accountDocumentPrint.count({ where: { documentId: docTwo } }) : -1;
  const dOkAfter = docTwo ? await rest(kOwner, "POST", `documents/${docTwo}/pdf`, { request: "PRINT" }) : { status: 0, body: null };
  chk("AICG-D1.6", "สร้างไฟล์ PDF ล้ม (จำลอง) ⇒ ตอบ error · ไม่มีแถวการพิมพ์ค้าง · ครั้งถัดไปยังได้ต้นฉบับ (ไม่ถูกใช้ไปเปล่า)", !!docTwo && dFail.status >= 400 && prTwoFail === 0 && dOkAfter.status === 200 && dOkAfter.body?.printKind === "ORIGINAL", "ถอยกลับ", JSON.stringify({ dFail: dFail.status, prTwoFail, after: [dOkAfter.status, dOkAfter.body?.printKind] }));
  // REVIEW-FIX S5: ป้าย — เอกสารที่ไม่ใช่ใบกำกับภาษีไม่มีป้ายสำเนา · ต้นฉบับพิมพ์ซ้ำบอกครั้งที่
  const { markFor } = (await import("@/lib/modules/account/api/ops/ai-coverage")) as Any;
  chk("AICG-D1.7", "ป้ายใต้ชื่อเอกสาร: ไม่ใช่ใบกำกับภาษี = ไม่มีป้าย (COPY/ORIGINAL ก็ไม่ติด) · ใบกำกับภาษี COPY = ป้ายสำเนา · ต้นฉบับพิมพ์ซ้ำ = มีครั้งที่ · ร่าง/ยกเลิก = ป้ายของมัน", markFor("PRINTED", false, { kind: "COPY", reprintNo: null }) === null && markFor("PRINTED", false, { kind: "ORIGINAL_REPRINT", reprintNo: 2 }) === null && /สำเนา/.test(String(markFor("PRINTED", true, { kind: "COPY", reprintNo: null }))) && /ครั้งที่ 3/.test(String(markFor("PRINTED", true, { kind: "ORIGINAL_REPRINT", reprintNo: 3 }))) && /ร่าง/.test(String(markFor("DRAFT", false, null))) && /ยกเลิก/.test(String(markFor("VOID", true, null))), "ตามหน้าจอ", JSON.stringify({ a: markFor("PRINTED", false, { kind: "COPY", reprintNo: null }), b: markFor("PRINTED", true, { kind: "ORIGINAL_REPRINT", reprintNo: 3 }) }));
  const dx = await rest(kB, "GET", `documents/${docId}/pdf`);
  const lx = J(await tools.runTool({ tenantId: shopB.tid, actor: actorMod.aiMemberActor(shopB.tid, shopB.owner.id, ownerM) }, "account_document_print_link", { documentId: docId }));
  const dn = await rest(kNo, "GET", `documents/${docId}/pdf`);
  const kNoDoc = await mkKey(T, SYS, ["account.report.view"], ownerId, `QC AIC nodoc ${TAG}`);
  const dn2 = await rest(kNoDoc, "GET", `documents/${docId}/pdf`);
  chk("AICG-D1.4", "ข้ามร้าน: คีย์/ผู้ช่วยร้าน B = ไม่พบ (404 / error) · คีย์ที่ไม่มี account.doc.view = 403 · ไม่มีแถวพิมพ์เพิ่ม", dx.status === 404 && !!lx.error && dn.status === 200 && dn2.status === 403 && (await prints()).length === pr3.length + 1, "ไม่พบ/403", JSON.stringify({ dx: dx.status, lx, dn: dn.status, dn2: dn2.status }));
  const draft = await rest(kOwner, "POST", "documents", { type: "INVOICE", contactId: shop.cust.id ?? shop.cust, lines: [{ description: "ร่าง", qty: 1, unitPriceSatang: 1000 }] });
  const draftId = draft.body?.id ?? draft.body?.document?.id ?? draft.body?.documentId;
  const dd = draftId ? await rest(kOwner, "GET", `documents/${draftId}/pdf`) : { status: 0, body: null };
  chk("AICG-D1.5", "เอกสารร่าง: PDF ได้ (ลายน้ำร่าง) แต่ไม่บันทึกการพิมพ์", dd.status === 200 && dd.body?.printKind === null && (await P.accountDocumentPrint.count({ where: { documentId: draftId } })) === 0, "ไม่บันทึก", JSON.stringify({ s: dd.status, k: dd.body?.printKind }), "MAJOR");
} catch (e) {
  console.error(e);
  chk("AICG-FATAL", "ข้อสอบรันจบ", false, "ไม่ล้ม", e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(0, 4).join(" | ")}` : String(e));
} finally {
  for (const t of tids) await F.purgeTenant(prisma, t).catch(() => null);
  if (users.length) await P.user.deleteMany({ where: { id: { in: users } } }).catch(() => null);
  const passed = cks.filter((c) => c.ok).length;
  const findings = cks.filter((c) => !c.ok).map((c) => ({ id: c.id, sev: c.sev }));
  console.log(`\nผ่าน ${passed}/${cks.length}${findings.length ? ` · ตก ${findings.map((f) => f.id).join(" ")}` : ""}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed, findings })}`);
  await prisma.$disconnect();
  process.exit(findings.length ? 1 : 0);
}
