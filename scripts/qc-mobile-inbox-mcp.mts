// QC — MCP มือถือ (20 ธ.ค. 2026 · wip/mcp-mobile-1220): กล่องรออนุมัติของแอปกับข้อเสนอจากผู้ช่วยภายนอก (คีย์ API)
//   ผ่าน route handler จริง (Bearer ของ issueMobileToken + X-Tenant-Id) บนฐาน QC ในเครื่องเท่านั้น
//   I1  GET secretary/inbox: summaryTruncated/summaryLength (ยาว = true + ความยาวเต็ม · สั้น = false) · summary ยังตัดที่ 200 (รูปเดิม)
//   I2  origin {kind:"external_key", label:"จากผู้ช่วยภายนอก · <ชื่อคีย์>", name} เฉพาะห้องของคีย์ · ห้องอื่นไม่มี
//   I3  kindLabel/moduleLabel ของเซิร์ฟเวอร์ (batch B: queue_call_next = "เรียกคิวถัดไป" / "บัตรคิว")
//   F1  GET secretary/proposals/[id]: ข้อความเต็ม (ขึ้นบรรทัดตามเดิม) + origin · พนักงานที่มองไม่เห็นห้องคีย์ = 404
//   G1  ประตู seenFull: แอปรุ่นเก่า ({} / {confirm2x}) กับข้อความยาว = ok:false + needsFullView + ข้อความไทย · ยัง PENDING · ไม่ลงมือ
//   G2  แอปรุ่นใหม่ {seenFull:true} = ลงมือจริง (EXECUTED + บทความถูกสร้าง) · G3 ข้อความสั้นไม่ต้องมี seenFull (เหมือนเดิม)
//   G4  body ยัง strict (ช่องแปลก = 400)
//   L1  GET /api/mobile/proposals?conversationId=k~… (จอ "ดู" แบบเดิม): origin + kindLabel
//   รอบ 2 (20 ธ.ค.):
//   X1  ข้ามร้าน: สมาชิกร้าน B ขอ proposals/[id] · plans/[id] ด้วยรหัสของร้าน A = 404 ทั้งคู่
//   X2  พนักงาน IDOR: ห้องคีย์ (ข้อเสนอ+แผน) · ห้องส่วนตัวของเจ้าของ (ข้อเสนอ+แผน) = 404
//   O1  ลำดับด่าน: พนักงานกดอนุมัติข้อเสนอยาว/แผนที่มองไม่เห็น = "ไม่พบ" แบบเดิม (ไม่มี needsFullView) · ไม่ลงมือ
//   G5  seenFull:false = ปฏิเสธ (needsFullView) · seenFull ไม่ใช่ boolean = 400
//   D1  DESTRUCTIVE + ยาว: ด่านอ่านเต็ม → ยืนยัน 2 ชั้น → ลงมือจริง (สินค้าถูกเก็บถาวร)
//   P1  แผน: แถวกล่องรวม requiresFullView=true · P2 plans/[id] ทุกขั้น (ป้าย · ระบบ · risk · ปิดเบอร์/อีเมล) ·
//   P3  อนุมัติแผนไม่มี seenFull = ปฏิเสธ + ไม่ลงมือ · P4 มี seenFull = ลงมือ · P5 แผนลบถาวร: seenFull → ยืนยัน 2 ชั้น → ลงมือ
//   MOBILE-CARDS (22 ธ.ค.): Y1 หลายบรรทัด/ยาว >120 = ต้องมี seenFull · Y2 ใบ 40 บรรทัดครบทุกบรรทัด · Y3–Y4 เส้นเก่า proposals|plans/confirm มีด่านเดียวกัน ·
//     Y5 แก้ก่อนอนุมัติไม่ตัดท้ายการ์ด · K1–K4 คีย์เพิกถอน/หมดอายุ/ลบ = อนุมัติไม่ได้ (ตีกลับได้)
//   M1  ข้อความเต็มปิดเบอร์/อีเมล · W1 แถว WORKING# = 404 · N1 ไม่ PENDING / หมดอายุ = status ไม่มี summary
//   C1  ส่งข้อความเข้าห้องของคีย์ = 409 + ไม่มีข้อความถูกเก็บ · ห้องปกติยังส่งได้ (SHARK_AI_MOCK)
//   K1  คีย์ถูกเพิกถอน: ป้ายที่มายังมีชื่อคีย์ · (ข้อเท็จจริง) ข้อเสนอของคีย์ที่ถูกเพิกถอนยังอนุมัติได้ไหม
// ฐาน QC เท่านั้น (acc-v2-env loadQcEnv ก่อน import db) · ร้านของตัวเอง `qc-mimcp-<rand>` · ลบหมดท้ายรอบ
// Run: bash scripts/iso.sh bash -c "set -a; . ./.env.qc.local; set +a; SHARK_AI_MOCK=1 bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-mobile-inbox-mcp.mts"
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
accEnv.loadQcEnv();
const { prisma } = await import("@/lib/core/db");
const auth = (await import("@/lib/mobile/auth" as string)) as { issueMobileToken: (u: string) => Promise<{ token: string }> };
const R = {
  inbox: (await import("../src/app/api/mobile/secretary/inbox/route.ts" as string)) as Any,
  full: (await import("../src/app/api/mobile/secretary/proposals/[id]/route.ts" as string)) as Any,
  approve: (await import("../src/app/api/mobile/secretary/proposals/[id]/approve/route.ts" as string)) as Any,
  planFull: (await import("../src/app/api/mobile/secretary/plans/[id]/route.ts" as string)) as Any,
  planApprove: (await import("../src/app/api/mobile/secretary/plans/[id]/approve/route.ts" as string)) as Any,
  legacy: (await import("../src/app/api/mobile/proposals/route.ts" as string)) as Any,
  send: (await import("../src/app/api/mobile/chat/send/route.ts" as string)) as Any,
  oldConfirm: (await import("../src/app/api/mobile/proposals/confirm/route.ts" as string)) as Any,
  oldPlanConfirm: (await import("../src/app/api/mobile/plans/confirm/route.ts" as string)) as Any,
  reject: (await import("../src/app/api/mobile/secretary/proposals/[id]/reject/route.ts" as string)) as Any,
  edit: (await import("../src/app/api/mobile/secretary/proposals/[id]/edit/route.ts" as string)) as Any,
};
type Sev = "CRITICAL" | "MAJOR" | "MINOR";
const cks: { id: string; ok: boolean; sev: Sev }[] = [];
const chk = (id: string, n: string, ok: unknown, e: string, a: string, s: Sev = "CRITICAL") => {
  cks.push({ id, ok: !!ok, sev: s });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${e} | act ${a}`}`);
};
const P = prisma as Any;
const TAG = `qc-mimcp-${Math.random().toString(36).slice(2, 8)}`;
const KEY_NAME = "QC ผู้ช่วย Claude";
let tid = "";
let tidB = "";
const userIds: string[] = [];
try {
  const t = await P.tenant.create({ data: { name: TAG, slug: TAG } });
  tid = t.id;
  const tB = await P.tenant.create({ data: { name: `${TAG}-b`, slug: `${TAG}-b` } });
  tidB = tB.id;
  const mkUser = async (key: string, role: string, tenantId = tid) => {
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name: key } });
    userIds.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId, role, unitAccess: ["*"], permissions: role === "STAFF" ? { "ai.chat.send": true } : {}, acceptedAt: new Date() } });
    return { id: u.id, token: (await auth.issueMobileToken(u.id)).token };
  };
  const owner = await mkUser("owner", "OWNER");
  const staff = await mkUser("staff", "STAFF");
  const ownerB = await mkUser("ownerb", "OWNER", tidB);
  const key = await P.apiKey.create({ data: { tenantId: tid, name: KEY_NAME, keyHash: `${TAG}-hash`, prefix: "sk_qc_mimcp" } });
  const keyConv = `k~${key.id}~${TAG}`;
  await P.aiConversation.create({ data: { id: keyConv, tenantId: tid, title: "QC ห้องของคีย์" } });
  const legacyConv = (await P.aiConversation.create({ data: { tenantId: tid, title: "QC ห้องเดิม" } })).id as string;
  const exp = new Date(Date.now() + 24 * 3600_000);
  const para = (i: number) => `ข้อ ${i}: ลูกค้าขอคืนเงินได้ภายใน 7 วันนับจากวันที่ซื้อ โดยต้องแสดงใบเสร็จตัวจริงและสินค้าต้องอยู่ในสภาพเดิม ไม่ผ่านการใช้งานใต้น้ำ`;
  const longBody = `QC นโยบายคืนเงินฉบับเต็ม\n\n${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(para).join("\n\n")}\n\nQC-END-OF-TEXT`;
  const longSummary = `เพิ่มบทความ "QC นโยบายคืนเงิน" เข้าคลังความรู้:\n${longBody}`;
  const mk = (conversationId: string, kind: string, summary: string, payload: unknown) =>
    P.aiProposal.create({ data: { tenantId: tid, conversationId, kind, summary, payload, risk: "NORMAL", expiresAt: exp } });
  const pLong = await mk(keyConv, "kb_create_article", longSummary, { title: "QC นโยบายคืนเงิน", body: longBody });
  const pShort = await mk(keyConv, "kb_create_article", 'เพิ่มบทความ "QC สั้น" เข้าคลังความรู้', { title: "QC สั้น", body: "QC เนื้อหาสั้น" });
  const pQueue = await mk(legacyConv, "queue_call_next", "เรียกคิวถัดไปของจุดบริการ QC", { unitId: "qc-none" });

  const req = (who: { token: string }, method: string, body?: unknown, url = "http://qc.invalid/api/mobile/x", tenant = tid) =>
    new Request(url, {
      method,
      headers: { authorization: `Bearer ${who.token}`, "x-tenant-id": tenant, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  const p = (id: string) => ({ params: Promise.resolve({ id }) });
  const status = async (id: string) => (await P.aiProposal.findUnique({ where: { id }, select: { status: true } }))?.status as string;

  // ═══ I · กล่องรวม ═══
  const ib = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const row = (id: string) => (ib.items ?? []).find((x: Any) => x.id === id) as Any;
  const L = row(pLong.id), S = row(pShort.id), Q = row(pQueue.id);
  chk("I1a", "ข้อความยาว: summaryTruncated=true + summaryLength = ความยาวเต็ม · summary ยังตัด 200 (รูปเดิม)", L && L.summaryTruncated === true && L.summaryLength === longSummary.length && L.summary.length === 200, `true/${longSummary.length}/200`, JSON.stringify(L && { t: L.summaryTruncated, n: L.summaryLength, s: L.summary?.length }));
  chk("I1b", "ข้อความสั้น: summaryTruncated=false · summaryLength = ความยาวจริง", S && S.summaryTruncated === false && S.summaryLength === S.summary.length, "false", JSON.stringify(S && { t: S.summaryTruncated, n: S.summaryLength }));
  chk("I2a", "ห้องของคีย์: origin external_key + ป้ายเหมือนการ์ดเว็บ + ชื่อคีย์", L?.origin?.kind === "external_key" && L?.origin?.label === `จากผู้ช่วยภายนอก · ${KEY_NAME}` && L?.origin?.name === KEY_NAME, "external_key", JSON.stringify(L?.origin));
  chk("I2b", "ห้องที่ไม่ใช่ของคีย์: ไม่มี origin", Q && !("origin" in Q), "no origin", JSON.stringify(Q?.origin));
  chk("I3", "kindLabel/moduleLabel ของเซิร์ฟเวอร์ (queue_call_next · kb_create_article)", Q?.kindLabel === "เรียกคิวถัดไป" && Q?.moduleLabel === "บัตรคิว" && L?.kindLabel === "เพิ่มบทความ" && L?.moduleLabel === "คลังความรู้", "เรียกคิวถัดไป/บัตรคิว", JSON.stringify([Q?.kindLabel, Q?.moduleLabel, L?.kindLabel, L?.moduleLabel]), "MAJOR");

  // ═══ F · ข้อความเต็ม ═══
  const fr = await R.full.GET(req(owner, "GET"), p(pLong.id));
  const fj = (await fr.json()) as Any;
  chk("F1a", "GET proposals/[id] (เจ้าของ): ข้อความเต็มทุกตัว ขึ้นบรรทัดตามเดิม + สถานะ + origin", fr.status === 200 && fj.proposal?.summary === longSummary && fj.proposal?.status === "PENDING" && fj.proposal?.origin?.name === KEY_NAME && fj.proposal?.kindLabel === "เพิ่มบทความ", "200 full", `${fr.status} len=${fj.proposal?.summary?.length} nl=${(fj.proposal?.summary?.match(/\n/g) ?? []).length}`);
  const fs = await R.full.GET(req(staff, "GET"), p(pLong.id));
  chk("F1b", "พนักงานที่มองไม่เห็นห้องคีย์ = 404 (ไม่รั่วข้อความ)", fs.status === 404, "404", String(fs.status));

  // ═══ G · ประตู seenFull ═══
  const a0 = (await (await R.approve.POST(req(owner, "POST", {}), p(pLong.id))).json()) as Any;
  const a1 = (await (await R.approve.POST(req(owner, "POST", { confirm2x: true }), p(pLong.id))).json()) as Any;
  const st1 = await status(pLong.id);
  const kb0 = await P.kbArticle.count({ where: { tenantId: tid } });
  chk("G1", "แอปรุ่นเก่า ({} และ {confirm2x}) + ข้อความยาว = ok:false + needsFullView + ข้อความไทยอ่านได้ · ยัง PENDING · ไม่ลงมือ", a0.ok === false && a0.needsFullView === true && /อัปเดตแอปเลขา/.test(a0.note ?? "") && a1.ok === false && a1.needsFullView === true && st1 === "PENDING" && kb0 === 0, "refused", JSON.stringify({ a0, st1, kb0 }).slice(0, 300));
  const a2r = await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pLong.id));
  const a2 = (await a2r.json()) as Any;
  const st2 = await status(pLong.id);
  const kb1 = await P.kbArticle.findFirst({ where: { tenantId: tid, title: "QC นโยบายคืนเงิน" }, select: { body: true } });
  chk("G2", "แอปรุ่นใหม่ {seenFull:true} = ลงมือจริง (EXECUTED + บทความเต็ม)", a2.ok === true && st2 === "EXECUTED" && kb1?.body === longBody, "EXECUTED", JSON.stringify({ a2, st2, body: kb1?.body?.length }).slice(0, 300));
  const a3 = (await (await R.approve.POST(req(owner, "POST", {}), p(pShort.id))).json()) as Any;
  chk("G3", "ข้อความสั้น: ไม่ต้องมี seenFull (แตะเดียวเหมือนเดิม)", a3.ok === true && (await status(pShort.id)) === "EXECUTED", "EXECUTED", JSON.stringify(a3).slice(0, 200));
  const a4 = await R.approve.POST(req(owner, "POST", { seenFull: true, other: 1 }), p(pQueue.id));
  chk("G4", "body ยัง strict: ช่องแปลก = 400", a4.status === 400, "400", String(a4.status), "MAJOR");
  await a4.text().catch(() => "");

  // ═══ L · จอ "ดู" แบบเดิม ═══
  const pLong2 = await mk(keyConv, "kb_create_article", longSummary, { title: "QC สอง", body: "x" });
  const lj = (await (await R.legacy.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/proposals?conversationId=${encodeURIComponent(keyConv)}`))).json()) as Any;
  const lr = (lj.proposals ?? []).find((x: Any) => x.id === pLong2.id);
  chk("L1", "GET /api/mobile/proposals (ห้องคีย์): origin + kindLabel · summary เต็ม", lr?.origin?.label === `จากผู้ช่วยภายนอก · ${KEY_NAME}` && lr?.kindLabel === "เพิ่มบทความ" && lr?.summary === longSummary, "origin", JSON.stringify(lr && { o: lr.origin, k: lr.kindLabel, n: lr.summary?.length }));

  // ═══ รอบ 2 ═══
  const ownConv = `u~${owner.id}~${TAG}own`;
  await P.aiConversation.create({ data: { id: ownConv, tenantId: tid, title: "QC ห้องส่วนตัวเจ้าของ" } });
  const stepsOf = (xs: { kind: string; summary: string; payload: unknown }[]) => xs.map((x) => ({ ...x, status: "PENDING" }));
  const mkPlan = (conversationId: string, title: string, steps: { kind: string; summary: string; payload: unknown }[], hasDestructive = false) =>
    P.aiPlan.create({ data: { tenantId: tid, conversationId, title, stepsJson: stepsOf(steps), hasDestructive, expiresAt: exp } });
  const planStatus = async (id: string) => (await P.aiPlan.findUnique({ where: { id }, select: { status: true } }))?.status as string;
  const PII = "โทร 081-234-5678 หรืออีเมล qc.leak@example.com";
  const planKey = await mkPlan(keyConv, "QC แผนเพิ่มบทความ 2 ขั้น", [
    { kind: "kb_create_article", summary: `เพิ่มบทความ "QC แผน 1" ติดต่อ ${PII}`, payload: { title: "QC แผน 1", body: "QC เนื้อหาแผน 1" } },
    { kind: "kb_create_article", summary: 'เพิ่มบทความ "QC แผน 2"', payload: { title: "QC แผน 2", body: "QC เนื้อหาแผน 2" } },
  ]);
  const pOwnLong = await mk(ownConv, "kb_create_article", longSummary, { title: "QC ส่วนตัว", body: "x" });
  const planOwn = await mk(ownConv, "kb_create_article", "สั้น", { title: "QC ส่วนตัว2", body: "x" }).then(() => mkPlan(ownConv, "QC แผนส่วนตัว", [{ kind: "kb_create_article", summary: "QC", payload: { title: "QC ส่วนตัว3", body: "x" } }]));
  const pLong3 = await mk(keyConv, "kb_create_article", longSummary, { title: "QC สาม", body: "x" });

  // X1 · ข้ามร้าน
  const xb1 = await R.full.GET(req(ownerB, "GET", undefined, undefined, tidB), p(pLong3.id));
  const xb2 = await R.planFull.GET(req(ownerB, "GET", undefined, undefined, tidB), p(planKey.id));
  chk("X1", "สมาชิกร้าน B + รหัสของร้าน A = 404 ทั้ง proposals/[id] และ plans/[id]", xb1.status === 404 && xb2.status === 404, "404/404", `${xb1.status}/${xb2.status}`);
  // X2 · พนักงาน IDOR
  const sx = await Promise.all([
    R.planFull.GET(req(staff, "GET"), p(planKey.id)),
    R.full.GET(req(staff, "GET"), p(pOwnLong.id)),
    R.planFull.GET(req(staff, "GET"), p(planOwn.id)),
  ]);
  chk("X2", "พนักงาน: แผนห้องคีย์ · ข้อเสนอ/แผนในห้องส่วนตัวของเจ้าของ = 404 (ข้อเสนอห้องคีย์ = F1b)", sx.every((r) => r.status === 404), "404×3", sx.map((r) => r.status).join("/"));
  // O1 · ลำดับด่าน
  const o1 = (await (await R.approve.POST(req(staff, "POST", {}), p(pOwnLong.id))).json()) as Any;
  const o2 = (await (await R.planApprove.POST(req(staff, "POST", {}), p(planKey.id))).json()) as Any;
  chk("O1", "พนักงานกดข้อเสนอยาว/แผนที่มองไม่เห็น = ไม่พบแบบเดิม (ไม่มี needsFullView) · ยัง PENDING", o1.ok === false && !o1.needsFullView && /ไม่พบข้อเสนอนี้/.test(o1.note ?? "") && o2.ok === false && !o2.needsFullView && (o2.results ?? []).length === 0 && (await status(pOwnLong.id)) === "PENDING" && (await planStatus(planKey.id)) === "PENDING", "not found", JSON.stringify({ o1, o2 }).slice(0, 300));
  // G5 · seenFull false / ไม่ใช่ boolean
  const g5a = (await (await R.approve.POST(req(owner, "POST", { seenFull: false }), p(pLong3.id))).json()) as Any;
  const g5b = await R.approve.POST(req(owner, "POST", { seenFull: "yes" }), p(pLong3.id));
  const g5c = await R.planApprove.POST(req(owner, "POST", { seenFull: 1 }), p(planKey.id));
  chk("G5", "seenFull:false = ปฏิเสธ (needsFullView) · ไม่ใช่ boolean = 400 (ข้อเสนอและแผน)", g5a.ok === false && g5a.needsFullView === true && g5b.status === 400 && g5c.status === 400 && (await status(pLong3.id)) === "PENDING", "refused/400/400", `${JSON.stringify(g5a).slice(0, 80)} ${g5b.status} ${g5c.status}`);
  await g5b.text().catch(() => "");
  await g5c.text().catch(() => "");

  // M1 · ปิดเบอร์/อีเมลในข้อความเต็ม
  const pPii = await mk(keyConv, "kb_create_article", `${longSummary}\n${PII}`, { title: "QC PII", body: "x" });
  const m1 = (await (await R.full.GET(req(owner, "GET"), p(pPii.id))).json()) as Any;
  const ms = String(m1.proposal?.summary ?? "");
  chk("M1", "ข้อความเต็มปิดเบอร์/อีเมล (ไม่มี 081-234-5678 / qc.leak@example.com) แต่ยังมีส่วนอื่นครบ", ms.includes("QC-END-OF-TEXT") && !ms.includes("234-5678") && !ms.includes("qc.leak@example.com"), "masked", ms.slice(-80));
  // W1 · WORKING#
  const pWork = await P.aiProposal.create({ data: { tenantId: tid, conversationId: keyConv, kind: "kb_create_article", summary: longSummary, payload: {}, risk: "NORMAL", expiresAt: exp, resultNote: "WORKING#qc" } });
  const w1 = await R.full.GET(req(owner, "GET"), p(pWork.id));
  chk("W1", "แถว WORKING# (ยังเตรียมไม่เสร็จ — กล่องรวมซ่อน) = 404", w1.status === 404, "404", String(w1.status), "MAJOR");
  // N1 · ไม่ PENDING / หมดอายุ
  const pRej = await P.aiProposal.create({ data: { tenantId: tid, conversationId: keyConv, kind: "kb_create_article", summary: longSummary, payload: {}, risk: "NORMAL", expiresAt: exp, status: "REJECTED" } });
  const pOld = await P.aiProposal.create({ data: { tenantId: tid, conversationId: keyConv, kind: "kb_create_article", summary: longSummary, payload: {}, risk: "NORMAL", expiresAt: new Date(Date.now() - 60_000) } });
  const n1 = (await (await R.full.GET(req(owner, "GET"), p(pRej.id))).json()) as Any;
  const n2 = (await (await R.full.GET(req(owner, "GET"), p(pOld.id))).json()) as Any;
  chk("N1", "ไม่ PENDING = status REJECTED ไม่มี summary · หมดอายุ = EXPIRED ไม่มี summary", n1.proposal?.status === "REJECTED" && !("summary" in n1.proposal) && n2.proposal?.status === "EXPIRED" && !("summary" in n2.proposal), "REJECTED/EXPIRED", JSON.stringify([n1, n2]).slice(0, 200), "MAJOR");

  // D1 · DESTRUCTIVE + ยาว
  const invSys = await P.appSystem.create({ data: { tenantId: tid, type: "INVENTORY", name: `${TAG} คลัง` } });
  const item = await P.invItem.create({ data: { tenantId: tid, systemId: invSys.id, sku: `${TAG}P1`, name: `${TAG}-ARCH`, onHand: 0 } });
  const item2 = await P.invItem.create({ data: { tenantId: tid, systemId: invSys.id, sku: `${TAG}P2`, name: `${TAG}-ARCH2`, onHand: 0 } });
  const pDel = await P.aiProposal.create({ data: { tenantId: tid, conversationId: ownConv, kind: "inventory_archive_item", summary: `เก็บสินค้า "${item.name}" ถาวร\n${longBody}`, payload: { systemId: invSys.id, itemId: item.id }, risk: "DESTRUCTIVE", expiresAt: exp } });
  const d0 = (await (await R.approve.POST(req(owner, "POST", {}), p(pDel.id))).json()) as Any;
  const d1 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pDel.id))).json()) as Any;
  const dMid = await status(pDel.id);
  const d2 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true, confirm2x: true }), p(pDel.id))).json()) as Any;
  const arch = (await P.invItem.findUnique({ where: { id: item.id }, select: { archivedAt: true } }))?.archivedAt;
  chk("D1", "ลบถาวร+ยาว: {} = needsFullView → {seenFull} = needsSecondConfirm (ยัง PENDING) → {seenFull,confirm2x} = ลงมือ (สินค้าถูกเก็บถาวร)", d0.needsFullView === true && d1.needsSecondConfirm === true && dMid === "PENDING" && d2.ok === true && !!arch && (await status(pDel.id)) === "EXECUTED", "guard→2x→EXECUTED", JSON.stringify({ d0: d0.needsFullView, d1, dMid, d2, arch }).slice(0, 300));

  // P · แผน
  const ib2 = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const pr = (ib2.items ?? []).find((x: Any) => x.id === planKey.id) as Any;
  const shortRow = (ib2.items ?? []).find((x: Any) => x.id === pLong3.id) as Any;
  chk("P1", "แถวแผนในกล่องรวม: type plan · requiresFullView=true · origin ห้องคีย์ · ข้อเสนอยาว requiresFullView=true", pr?.type === "plan" && pr?.requiresFullView === true && pr?.origin?.kind === "external_key" && shortRow?.requiresFullView === true, "true", JSON.stringify(pr && { t: pr.type, r: pr.requiresFullView, o: pr.origin?.kind }));
  const pf = (await (await R.planFull.GET(req(owner, "GET"), p(planKey.id))).json()) as Any;
  const st = (pf.plan?.steps ?? []) as Any[];
  chk("P2", "plans/[id]: ชื่อ + ทุกขั้น (kind · kindLabel · module · moduleLabel · risk · summary ปิดเบอร์/อีเมล) · ไม่มี payload", pf.plan?.title === "QC แผนเพิ่มบทความ 2 ขั้น" && st.length === 2 && st.every((x) => x.kind === "kb_create_article" && x.kindLabel === "เพิ่มบทความ" && x.module === "kb" && x.moduleLabel === "คลังความรู้" && x.risk === "NORMAL" && !("payload" in x)) && /QC แผน 1/.test(st[0]?.summary) && !st[0]?.summary.includes("234-5678") && !st[0]?.summary.includes("qc.leak@") && pf.plan?.origin?.kind === "external_key" && pf.plan?.status === "PENDING", "2 steps masked", JSON.stringify(pf).slice(0, 400));
  const kbBefore = await P.kbArticle.count({ where: { tenantId: tid, title: { startsWith: "QC แผน" } } });
  const p3a = (await (await R.planApprove.POST(req(owner, "POST", {}), p(planKey.id))).json()) as Any;
  const p3b = (await (await R.planApprove.POST(req(owner, "POST", { confirm2x: true }), p(planKey.id))).json()) as Any;
  const p3c = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: false }), p(planKey.id))).json()) as Any;
  const kbMid = await P.kbArticle.count({ where: { tenantId: tid, title: { startsWith: "QC แผน" } } });
  chk("P3", "อนุมัติแผนไม่มี seenFull ({} · {confirm2x} · seenFull:false) = ok:false + needsFullView + note อ่านได้ · ไม่ลงมือ", [p3a, p3b, p3c].every((x) => x.ok === false && x.needsFullView === true && x.doneCount === 0 && /อัปเดตแอปเลขา/.test(x.note ?? "")) && kbBefore === 0 && kbMid === 0 && (await planStatus(planKey.id)) === "PENDING", "refused", JSON.stringify(p3a).slice(0, 200));
  const p4 = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: true }), p(planKey.id))).json()) as Any;
  const kbAfter = await P.kbArticle.count({ where: { tenantId: tid, title: { startsWith: "QC แผน" } } });
  chk("P4", "อนุมัติแผน {seenFull:true} = ลงมือทุกขั้น (DONE · บทความ 2)", p4.ok === true && p4.doneCount === 2 && kbAfter === 2 && (await planStatus(planKey.id)) === "DONE", "DONE", JSON.stringify({ p4, kbAfter }).slice(0, 300));
  // แผนที่มีขั้นลบถาวร (kind ชุด B ใช้ในแผนไม่ได้ ⇒ kanban_archive_card)
  const kanSys = await P.appSystem.create({ data: { tenantId: tid, type: "KANBAN", name: `${TAG} บอร์ด` } });
  const board = await P.kanbanBoard.create({ data: { tenantId: tid, systemId: kanSys.id, name: `${TAG} บอร์ด`, createdById: owner.id } });
  const col = await P.kanbanColumn.create({ data: { tenantId: tid, systemId: kanSys.id, boardId: board.id, name: "รอทำ", sortOrder: 0, position: "a0" } });
  const card = await P.kanbanCard.create({ data: { tenantId: tid, systemId: kanSys.id, boardId: board.id, columnId: col.id, cardNo: 9001, title: `${TAG} การ์ด`, status: "ACTIVE" } });
  void item2;
  const planDel = await mkPlan(ownConv, "QC แผนลบการ์ด", [{ kind: "kanban_archive_card", summary: `ลบการ์ด "${card.title}"`, payload: { cardId: card.id } }], true);
  const pd = (await (await R.planFull.GET(req(owner, "GET"), p(planDel.id))).json()) as Any;
  const p5a = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: true }), p(planDel.id))).json()) as Any;
  const p5mid = await planStatus(planDel.id);
  const p5b = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: true, confirm2x: true }), p(planDel.id))).json()) as Any;
  const cardNow = (await P.kanbanCard.findUnique({ where: { id: card.id }, select: { status: true, archivedAt: true } })) as Any;
  const arch2 = cardNow && (cardNow.archivedAt || cardNow.status !== "ACTIVE") ? (cardNow.archivedAt ?? cardNow.status) : null;
  chk("P5", "แผนลบถาวร: plans/[id] บอก risk DESTRUCTIVE + kindLabel · seenFull → needsSecondConfirm (ยัง PENDING) → +confirm2x = ลงมือ", pd.plan?.hasDestructive === true && pd.plan?.steps?.[0]?.risk === "DESTRUCTIVE" && pd.plan?.steps?.[0]?.kindLabel === "เก็บการ์ดงาน" && p5a.needsSecondConfirm === true && p5mid === "PENDING" && p5b.ok === true && !!arch2, "2x→DONE", JSON.stringify({ p5a, p5mid, p5b, arch2 }).slice(0, 300));
  const p6 = (await (await R.planApprove.POST(req(staff, "POST", { seenFull: true }), p(planOwn.id))).json()) as Any;
  chk("P6", "แผนที่มองไม่เห็น + seenFull = ปฏิเสธแบบเดิม (ok:false · ไม่มีขั้น) · ยัง PENDING", p6.ok === false && (p6.results ?? []).length === 0 && !p6.needsFullView && (await planStatus(planOwn.id)) === "PENDING", "refused", JSON.stringify(p6).slice(0, 200));

  // C1 · ส่งข้อความเข้าห้องของคีย์ = 409 · ห้องปกติยังส่งได้
  const msgs0 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: keyConv } });
  const sr = await R.send.POST(req(owner, "POST", { conversationId: keyConv, text: "QC ทดสอบส่งเข้าห้องของคีย์" }));
  const sj = (await sr.json().catch(() => ({}))) as Any;
  const msgs1 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: keyConv } });
  const sysConv = `s~qcjob~${TAG}`;
  const sr2 = await R.send.POST(req(owner, "POST", { conversationId: sysConv, text: "QC งานภายใน" }));
  await sr2.text().catch(() => "");
  chk("C1a", "เจ้าของส่งเข้าห้องของคีย์ = 409 system_room + ข้อความไทย · ไม่มีข้อความถูกเก็บ · ห้องงานภายใน s~ = 409", sr.status === 409 && sj.error === "system_room" && /ดูได้อย่างเดียว/.test(sj.message ?? "") && msgs0 === msgs1 && sr2.status === 409, "409", `${sr.status} ${JSON.stringify(sj).slice(0, 120)} ${msgs0}->${msgs1} s~=${sr2.status}`);
  const own0 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: ownConv } });
  const sr3 = await R.send.POST(req(owner, "POST", { conversationId: ownConv, text: "QC ห้องปกติ" }));
  const body3 = await sr3.text();
  const own1 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: ownConv } });
  chk("C1b", "ห้องปกติของตัวเองยังส่งได้ (200 SSE · ข้อความถูกเก็บ)", sr3.status === 200 && own1 > own0 && !/system_room/.test(body3), "200", `${sr3.status} ${own0}->${own1} ${body3.replace(/\s+/g, " ").slice(0, 120)}`, "MAJOR");

  // ═══ MOBILE-CARDS (22 ธ.ค.) ═══
  const kbCount = (title: string) => P.kbArticle.count({ where: { tenantId: tid, title } }) as Promise<number>;
  const post = async (h: Any, who: { token: string }, body: unknown, id?: string) => (await (await (id ? h.POST(req(who, "POST", body), p(id)) : h.POST(req(who, "POST", body)))).json()) as Any;
  // Y1 · หลายบรรทัดแต่สั้นกว่า 200 ตัว
  const multi = "อนุมัติงวดเงินเดือน\nพนักงาน: 3 คน\nยอดสุทธิ: 98,500.00 บาท\nคำเตือน: 1 คนไม่มีเลขบัญชี";
  const pMulti = await mk(keyConv, "kb_create_article", multi, { title: "QC หลายบรรทัด", body: "x" });
  const one150 = "ก".repeat(150);
  const p150 = await mk(keyConv, "kb_create_article", one150, { title: "QC 150", body: "x" });
  const ibY = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const rowY = (id: string) => (ibY.items ?? []).find((x: Any) => x.id === id) as Any;
  chk("Y1a", "การ์ด 4 บรรทัด (<200 ตัว) และบรรทัดเดียว 150 ตัว: requiresFullView=true ทั้งที่ไม่ถูกตัด", multi.length < 120 && rowY(pMulti.id)?.requiresFullView === true && rowY(pMulti.id)?.summaryTruncated === false && rowY(p150.id)?.requiresFullView === true, "true/false/true", JSON.stringify([multi.length, rowY(pMulti.id)?.requiresFullView, rowY(pMulti.id)?.summaryTruncated, rowY(p150.id)?.requiresFullView]));
  const y1 = await post(R.approve, owner, {}, pMulti.id);
  const y1x = await post(R.approve, owner, { confirm2x: true }, pMulti.id);
  chk("Y1b", "การ์ดหลายบรรทัด ไม่มี seenFull = needsFullView · ยัง PENDING · ไม่ลงมือ", y1.needsFullView === true && y1x.needsFullView === true && (await status(pMulti.id)) === "PENDING" && (await kbCount("QC หลายบรรทัด")) === 0, "refused", JSON.stringify(y1).slice(0, 160));
  const y1c = await post(R.approve, owner, { seenFull: true }, pMulti.id);
  chk("Y1c", "+ seenFull = ลงมือ", y1c.ok === true && (await kbCount("QC หลายบรรทัด")) === 1, "EXECUTED", JSON.stringify(y1c).slice(0, 160));
  // Y2 · การ์ด 40 บรรทัด 1,500 ตัว: เส้นข้อความเต็มคืนทุกบรรทัด (การปิดเบอร์ไม่กินข้ามบรรทัด)
  const card40 = ["จ่ายเงินเดือนงวด ธ.ค. 2569", ...Array.from({ length: 37 }, (_, i) => `พนักงาน ${i + 1}: 0${i} → ${(15000 + i * 137).toLocaleString("en-US")}.00 บาท`), "โทร 081-234-5678", "รวมสุทธิ 1,234,567.00 บาท"].join("\n");
  const pCard = await mk(keyConv, "kb_create_article", card40, { title: "QC 40", body: "x" });
  const y2 = (await (await R.full.GET(req(owner, "GET"), p(pCard.id))).json()) as Any;
  const got = String(y2.proposal?.summary ?? "").split("\n");
  const want = card40.split("\n");
  chk("Y2", "ใบ 40 บรรทัด: ทุกบรรทัดครบตรงต้นฉบับ ยกเว้นบรรทัดเบอร์โทรที่ถูกปิด", got.length === 40 && want.every((l, i) => (i === 38 ? got[i] !== l && got[i]!.startsWith("โทร ") && !got[i]!.includes("234-5678") : got[i] === l)), "40 lines", `${got.length} diff=${want.findIndex((l, i) => i !== 38 && got[i] !== l)} ${got[38]}`);
  // Y3 · เส้นยืนยันรุ่นเก่า /api/mobile/proposals/confirm
  const pOld1 = await mk(ownConv, "kb_create_article", multi, { title: "QC เส้นเก่า", body: "x" });
  const o31 = await post(R.oldConfirm, owner, { id: pOld1.id });
  const o32 = await post(R.oldConfirm, owner, { id: pOld1.id, confirm2x: true, seenFull: "true" });
  const o33 = await post(R.oldConfirm, staff, { id: pOld1.id });
  const mid3 = await status(pOld1.id);
  chk("Y3a", "เส้นเก่า ไม่มี seenFull:true = needsFullView + ข้อความให้อัปเดต · คนที่มองไม่เห็น = ไม่พบ (ไม่มี needsFullView) · ยัง PENDING", o31.ok === false && o31.needsFullView === true && /อัปเดตแอปเลขา/.test(o31.note) && o32.needsFullView === true && o33.ok === false && !o33.needsFullView && /ไม่พบ/.test(o33.note) && mid3 === "PENDING", "refused", JSON.stringify([o31, o32, o33, mid3]).slice(0, 300));
  const o34 = await post(R.oldConfirm, owner, { id: pOld1.id, seenFull: true });
  const pOld2 = await mk(ownConv, "kb_create_article", "เพิ่มบทความสั้น", { title: "QC เส้นเก่าสั้น", body: "x" });
  const o35 = await post(R.oldConfirm, owner, { id: pOld2.id });
  chk("Y3b", "เส้นเก่า + seenFull = ลงมือ · การ์ดสั้นไม่ต้องมี (แอปรุ่นเก่ายังใช้ได้)", o34.ok === true && o35.ok === true, "ok/ok", JSON.stringify([o34, o35]).slice(0, 200));
  // Y4 · แผนเส้นเก่า
  const planOldR = await mkPlan(ownConv, "QC แผนเส้นเก่า", [{ kind: "kb_create_article", summary: "QC", payload: { title: "QC แผนเส้นเก่า", body: "x" } }]);
  const y41 = await post(R.oldPlanConfirm, owner, { id: planOldR.id, confirm2x: true });
  const y4m = await planStatus(planOldR.id);
  const y42 = await post(R.oldPlanConfirm, owner, { id: planOldR.id, seenFull: true });
  chk("Y4", "plans/confirm เส้นเก่า: ไม่มี seenFull = needsFullView · มี = ลงมือ", y41.ok === false && y41.needsFullView === true && y4m === "PENDING" && y42.ok === true && (await kbCount("QC แผนเส้นเก่า")) === 1, "refused→DONE", JSON.stringify([y41, y4m, y42]).slice(0, 240));
  // Y5 · แก้ก่อนอนุมัติไม่ตัดท้ายการ์ดยาว
  const longCard = `สร้างการ์ด "เดิม"\n${Array.from({ length: 30 }, (_, i) => `บรรทัด ${i + 1}: รายละเอียดของรายการนี้ยาวพอให้เกินหนึ่งพันตัวอักษร`).join("\n")}\nยอดรวม 99,000.00 บาท`;
  const edSys = await P.appSystem.create({ data: { tenantId: tid, type: "KANBAN", name: `${TAG} แก้` } });
  const pEd = await mk(ownConv, "kanban.cards.create", longCard, { opId: "cards.create", systemId: edSys.id, input: { title: "เดิม", columnId: "c1" } });
  const edR = await R.edit.POST(req(owner, "POST", { patch: { title: "ใหม่" } }), p(pEd.id));
  const edJ = (await edR.json()) as Any;
  const edRow = (await P.aiProposal.findUnique({ where: { id: pEd.id }, select: { summary: true } })) as Any;
  chk("Y5", "แก้ชื่อในการ์ด >1,000 ตัว: ท้ายการ์ด (ยอดรวม) ยังอยู่ + หมายเหตุการแก้", edR.status === 200 && longCard.length > 1000 && /ยอดรวม 99,000\.00 บาท/.test(edRow?.summary ?? "") && /แก้แล้ว/.test(edRow?.summary ?? ""), "tail kept", `${edR.status} ${JSON.stringify(edJ).slice(-160)}`, "MAJOR");

  // K · คีย์ถูกเพิกถอน / หมดอายุ / ลบ
  const inboxRow = async (id: string) => ((((await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any).items ?? []) as Any[]).find((x) => x.id === id) as Any;
  const pK = await mk(keyConv, "kb_create_article", "QC คีย์ตาย", { title: "QC คีย์ตาย", body: "x" });
  const planK = await mkPlan(keyConv, "QC แผนคีย์ตาย", [{ kind: "kb_create_article", summary: "QC", payload: { title: "QC คีย์ตาย", body: "x" } }]);
  const alive = await inboxRow(pK.id);
  await P.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
  const kr = await inboxRow(pK.id);
  chk("K1", "คีย์ใช้ได้: canApprove + ไม่มี inactive · เพิกถอน: รายการยังขึ้น ป้ายเดิม + origin.inactive + canApprove=false", alive?.canApprove === true && !alive?.origin?.inactive && kr?.origin?.label === `จากผู้ช่วยภายนอก · ${KEY_NAME}` && kr?.origin?.inactive === true && kr?.canApprove === false, "inactive", JSON.stringify([alive?.canApprove, alive?.origin, kr?.canApprove, kr?.origin]));
  const k2 = await post(R.approve, owner, { seenFull: true, confirm2x: true }, pK.id);
  const k2b = await post(R.oldConfirm, owner, { id: pK.id, seenFull: true });
  const k2p = await post(R.planApprove, owner, { seenFull: true }, planK.id);
  const k2s = await post(R.approve, staff, { seenFull: true }, pK.id);
  chk("K2", "เพิกถอน: อนุมัติถูกปฏิเสธทุกเส้น (ใหม่ · เก่า · แผน) ข้อความชัด · ยัง PENDING · ไม่ลงมือ · พนักงานที่มองไม่เห็น = ไม่พบ", [k2, k2b, k2p].every((x) => x.ok === false && /ยกเลิกการเชื่อมต่อหรือหมดอายุ/.test(x.note ?? "")) && /ไม่พบ/.test(k2s.note ?? "") && (await status(pK.id)) === "PENDING" && (await planStatus(planK.id)) === "PENDING" && (await kbCount("QC คีย์ตาย")) === 0, "refused", JSON.stringify([k2, k2b, k2p, k2s]).slice(0, 400));
  await P.apiKey.update({ where: { id: key.id }, data: { revokedAt: null, expiresAt: new Date(Date.now() - 1000) } });
  const k3 = await post(R.approve, owner, { seenFull: true }, pK.id);
  const keyGone = `k~qcdeleted${TAG.slice(-6)}~${TAG}`;
  await P.aiConversation.create({ data: { id: keyGone, tenantId: tid, title: "QC คีย์ลบ" } });
  const pGone = await mk(keyGone, "kb_create_article", "QC คีย์ลบ", { title: "QC คีย์ตาย", body: "x" });
  const k4 = await post(R.approve, owner, { seenFull: true }, pGone.id);
  chk("K3", "หมดอายุ และคีย์ที่ถูกลบ = ปฏิเสธเหมือนกัน", [k3, k4].every((x) => x.ok === false && /ยกเลิกการเชื่อมต่อหรือหมดอายุ/.test(x.note ?? "")) && (await kbCount("QC คีย์ตาย")) === 0, "refused", JSON.stringify([k3, k4]).slice(0, 300));
  const k5 = await post(R.reject, owner, {}, pK.id);
  chk("K4", "ตีกลับข้อเสนอของคีย์ที่ตายแล้วได้", k5.ok === true && (await status(pK.id)) === "REJECTED", "REJECTED", JSON.stringify(k5));
} catch (e) {
  chk("ERR", "script error", false, "no error", String((e as Error).stack ?? e).slice(0, 600));
} finally {
  try {
    if (tid) {
      const tables = (await P.$queryRawUnsafe(
        `select c.table_name as t from information_schema.columns c join information_schema.tables x on x.table_name=c.table_name and x.table_schema=c.table_schema where c.table_schema='public' and c.column_name='tenantId' and x.table_type='BASE TABLE'`,
      )) as { t: string }[];
      for (let round = 0; round < 6; round++)
        for (const { t } of tables) await P.$executeRawUnsafe(`delete from "${t}" where "tenantId" = $1`, tid).catch(() => 0);
      for (const k of [tid, tidB, ...userIds].filter(Boolean)) await P.$executeRawUnsafe(`delete from "ChatRateBucket" where key like $1`, `%${k}%`).catch(() => 0);
    }
    if (tidB) await P.membership.deleteMany({ where: { tenantId: tidB } });
    if (userIds.length) {
      await P.session.deleteMany({ where: { userId: { in: userIds } } });
      await P.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (tid) await P.tenant.deleteMany({ where: { id: tid } });
    if (tidB) await P.tenant.deleteMany({ where: { id: tidB } });
    const left =
      (tid ? (await P.aiProposal.count({ where: { tenantId: tid } })) + (await P.aiConversation.count({ where: { tenantId: tid } })) + (await P.membership.count({ where: { tenantId: tid } })) + (await P.tenant.count({ where: { id: tid } })) : 0) +
      (tidB ? await P.tenant.count({ where: { id: tidB } }) : 0) +
      (await P.user.count({ where: { email: { startsWith: TAG } } }));
    chk("Z-CLEAN", "cleanup → 0 rows of this run left", left === 0, "0", String(left), "MAJOR");
  } catch (e) {
    console.log("⚠️ cleanup:", (e as Error).message.slice(0, 160));
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC mobile inbox × MCP =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`FINDINGS: CRITICAL ${f.filter((c) => c.sev === "CRITICAL").length} · MAJOR ${f.filter((c) => c.sev === "MAJOR").length} · MINOR ${f.filter((c) => c.sev === "MINOR").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
