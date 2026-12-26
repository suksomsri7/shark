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
//   M1  ข้อความเต็มปิดเบอร์/อีเมล · W1 แถว WORKING# = 404 · N1 ไม่ PENDING / หมดอายุ = status ไม่มี summary
//   C1  ส่งข้อความเข้าห้องของคีย์ = 409 + ไม่มีข้อความถูกเก็บ · ห้องปกติยังส่งได้ (SHARK_AI_MOCK)
//   K1  คีย์ถูกเพิกถอน: ป้ายที่มายังมีชื่อคีย์
//   รอบแก้ 21 ธ.ค.:
//   K2  ข้อเสนอของคีย์ที่ถูกเพิกถอน: อนุมัติ = ปฏิเสธ + เหตุไทย · ยัง PENDING · ไม่ลงมือ · กดปฏิเสธได้ (REJECTED)
//   K3  แผนของคีย์ที่ถูกเพิกถอน: อนุมัติ = ปฏิเสธ (note) · ไม่ทำสักขั้น · ยัง PENDING · ยกเลิกแผนได้
//   K4  คีย์หมดอายุ = ปฏิเสธ · K5 ห้อง MCP ของคีย์ที่ปิด MCP = ปฏิเสธ / เปิด MCP = อนุมัติได้ · K6 ห้อง REST ของคีย์ที่ไม่เปิด MCP = อนุมัติได้
//   K7  การเชื่อม OAuth: ยังใช้ได้ = อนุมัติได้ · ถูกตัด = ปฏิเสธ + PENDING + ปฏิเสธได้ · เกินอายุ 365 วัน = ปฏิเสธ · แผนของการเชื่อมที่ถูกตัด = ปฏิเสธ
//   OLD1-2 แอปรุ่นที่ไม่รู้จัก seenFull + ข้อเสนอยาว/แผนในห้องปกติ = ปฏิเสธ + ข้อความให้อัปเดต (22 ธ.ค. MOBILE-CARDS · เดิมอนุมัติได้) · M2 เบอร์/อีเมล · DR1 ลบห้องภายนอก = ปิดรายการค้าง
//   LC1 ประตูเดิม POST /api/mobile/plans/confirm (แผนจากแอปภายนอก): ไม่มี seenFull = needsFullView ไม่ลงมือ · มี seenFull = ลงมือ
//   รอบแก้ 22 ธ.ค.:
//   C2  ห้องของแอปที่เชื่อม OAuth: ส่งข้อความ = 409 (รวมการเชื่อมที่ถูกตัด) · messages ตอบ readOnly + origin · ห้องปกติไม่มี
//   LC2 ประตูเดิม proposals/confirm: ข้อเสนอยาวจากห้องคีย์/แอป OAuth ไม่มี seenFull = needsFullView · มี = ลงมือ · ห้องปกติ (ยาว) = กติกาเดียวกัน
//   T1  เครื่องมือ kb_create_article/kb_update_article จริง: สรุปมีเนื้อหา · ยาว = requiresFullView ในกล่อง
//   E1/E2  แผน/ข้อเสนอยาวหมดอายุ: ประตูอนุมัติไม่ตอบ needsFullView (ไม่มีอะไรให้อนุมัติ) · แผนเป็น EXPIRED
//   MOBILE-CARDS (22 ธ.ค.): Y1 หลายบรรทัด/ยาว >120 = ต้องมี seenFull (ทุกที่มา) · Y2 ใบ 40 บรรทัด + ปิดเบอร์ทีละบรรทัด · Y3–Y4 เส้นเก่า proposals|plans/confirm ·
//     V1 ค่าขอบแอป=เซิร์ฟเวอร์ · RJ ตีกลับจากแชทเดิม · Y5 แก้ก่อนอนุมัติไม่ตัดท้ายการ์ด · Z1–Z2 ที่มาตาย (คีย์/การเชื่อม OAuth) = origin.inactive + canApprove=false ก่อนคนกด
// ฐาน QC เท่านั้น (acc-v2-env loadQcEnv ก่อน import db) · ร้านของตัวเอง `qc-mimcp-<rand>` · ลบหมดท้ายรอบ
// Run: bash scripts/iso.sh bash -c "set -a; . ./.env.qc.local; set +a; SHARK_AI_MOCK=1 bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-mobile-inbox-mcp.mts"
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
process.env.SHARK_AI_MOCK = "1"; // C1b ใช้โมเดลจำลองเสมอ — เดิมขึ้นกับคนรันตั้งค่าให้ (ไม่ตั้ง = ไม่มีผู้ให้บริการ ⇒ แดงโดยไม่เกี่ยวกับโค้ด)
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
  reject: (await import("../src/app/api/mobile/secretary/proposals/[id]/reject/route.ts" as string)) as Any,
  planReject: (await import("../src/app/api/mobile/secretary/plans/[id]/reject/route.ts" as string)) as Any,
  legacyReject: (await import("../src/app/api/mobile/proposals/reject/route.ts" as string)) as Any,
  legacyConfirm: (await import("../src/app/api/mobile/proposals/confirm/route.ts" as string)) as Any,
  messages: (await import("../src/app/api/mobile/conversations/[id]/messages/route.ts" as string)) as Any,
  conv: (await import("../src/app/api/mobile/conversations/[id]/route.ts" as string)) as Any,
  legacyPlanConfirm: (await import("../src/app/api/mobile/plans/confirm/route.ts" as string)) as Any,
  edit: (await import("../src/app/api/mobile/secretary/proposals/[id]/edit/route.ts" as string)) as Any,
};
// H1 ▸ ข้อที่ตรวจประตูแชท AI ของเราเอง (C1 · C2) รันโดยเปิดสวิตช์เฉพาะคำขอนั้น — ข้ออื่นทั้งชุดรันเมื่อสวิตช์ปิด (ค่าเริ่มต้น) ◂
const sendOn = async (r: Request): Promise<Response> => {
  const keep = process.env.LEKHA_OWN_AI;
  process.env.LEKHA_OWN_AI = "1";
  try {
    const res = (await R.send.POST(r)) as Response;
    return new Response(await res.text(), { status: res.status, headers: res.headers });
  } finally {
    if (keep === undefined) delete process.env.LEKHA_OWN_AI;
    else process.env.LEKHA_OWN_AI = keep;
  }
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

  // ชุดนี้กดอนุมัติเกินเพดานต่อนาทีของคนเดียว — ล้างตัวนับของร้านทดสอบเป็นช่วง ๆ (ไม่แตะตัวจำกัดจริง)
  const resetRate = () => P.$executeRawUnsafe(`delete from "ChatRateBucket" where key like $1`, `%${tid}%`);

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

  // OLD · แอปรุ่นที่ปล่อยแล้ว (ไม่รู้จัก seenFull) กับข้อเสนอ/แผนในห้องปกติของร้าน
  const ibO = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const rO = (id: string) => (ibO.items ?? []).find((x: Any) => x.id === id) as Any;
  const old1 = (await (await R.approve.POST(req(owner, "POST", {}), p(pOwnLong.id))).json()) as Any;
  const old1st = await status(pOwnLong.id);
  const old1b = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pOwnLong.id))).json()) as Any;
  chk("OLD1", "ข้อเสนอยาวในห้องปกติ: {} = needsFullView + ข้อความให้อัปเดต ยัง PENDING · {seenFull} = ลงมือ", rO(pOwnLong.id)?.requiresFullView === true && old1.ok === false && old1.needsFullView === true && /อัปเดตแอปเลขา/.test(old1.note ?? "") && old1st === "PENDING" && old1b.ok === true && (await status(pOwnLong.id)) === "EXECUTED", "refused→EXECUTED", JSON.stringify({ r: rO(pOwnLong.id)?.requiresFullView, old1 }).slice(0, 300));
  const planOld1 = await mkPlan(ownConv, "QC แผนแอปรุ่นเก่า", [{ kind: "kb_create_article", summary: longSummary, payload: { title: "QC รุ่นเก่า", body: "x" } }]);
  const old2 = (await (await R.planApprove.POST(req(owner, "POST", {}), p(planOld1.id))).json()) as Any;
  const old2st = await planStatus(planOld1.id);
  const old2b = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: true }), p(planOld1.id))).json()) as Any;
  chk("OLD2", "แผนในห้องปกติ: {} = needsFullView ไม่ทำสักขั้น ยัง PENDING · {seenFull} = ลงมือ (DONE)", old2.ok === false && old2.needsFullView === true && old2.doneCount === 0 && old2st === "PENDING" && old2b.ok === true && old2b.doneCount === 1 && (await planStatus(planOld1.id)) === "DONE", "DONE", JSON.stringify(old2).slice(0, 300));

  // M1 · ข้อความเต็ม: คนที่อนุมัติได้เห็นข้อความจริง (รวมเบอร์/อีเมล)
  const pPii = await mk(keyConv, "kb_create_article", `${longSummary}\n${PII}`, { title: "QC PII", body: "x" });
  const m1 = (await (await R.full.GET(req(owner, "GET"), p(pPii.id))).json()) as Any;
  const ms = String(m1.proposal?.summary ?? "");
  chk("M1", "ข้อความเต็มของคนที่อนุมัติได้ = ข้อความจริงทุกตัว (เห็นเบอร์/อีเมลที่กำลังอนุมัติ)", ms === `${longSummary}\n${PII}`, "unmasked", ms.slice(-80));
  // M2 · ข้อความสั้นที่มีเบอร์/อีเมล จากผู้ช่วยภายนอก: แถวปิดไว้ + ต้องอ่านเต็ม · ห้องปกติ = แตะเดียวเหมือนเดิม
  const shortPii = `เพิ่มบทความ "QC ติดต่อ" ${PII}`;
  const pPiiKey = await mk(keyConv, "kb_create_article", shortPii, { title: "QC PII คีย์", body: "x" });
  const pPiiOwn = await mk(ownConv, "kb_create_article", shortPii, { title: "QC PII ปกติ", body: "x" });
  const ibM = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const rM = (id: string) => (ibM.items ?? []).find((x: Any) => x.id === id) as Any;
  const m2a = (await (await R.approve.POST(req(owner, "POST", {}), p(pPiiKey.id))).json()) as Any;
  const m2f = (await (await R.full.GET(req(owner, "GET"), p(pPiiKey.id))).json()) as Any;
  const m2b = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pPiiKey.id))).json()) as Any;
  chk("M2a", "ข้อเสนอสั้นจากคีย์ที่แถวปิดเบอร์/อีเมล: requiresFullView=true · {} = needsFullView · หน้าอ่านเต็ม = ข้อความจริง · seenFull = ลงมือ", !String(rM(pPiiKey.id)?.summary).includes("234-5678") && rM(pPiiKey.id)?.requiresFullView === true && m2a.needsFullView === true && m2f.proposal?.summary === shortPii && m2b.ok === true, "full view", JSON.stringify([rM(pPiiKey.id)?.summary, m2a, m2b]).slice(0, 300));
  const m2c = (await (await R.approve.POST(req(owner, "POST", {}), p(pPiiOwn.id))).json()) as Any;
  chk("M2b", "ข้อเสนอสั้นที่มีเบอร์ในห้องปกติ: แถวปิดเบอร์ · ไม่บังคับอ่านเต็ม · {} = ลงมือ", !String(rM(pPiiOwn.id)?.summary).includes("234-5678") && rM(pPiiOwn.id)?.requiresFullView === false && m2c.ok === true, "EXECUTED", JSON.stringify([rM(pPiiOwn.id), m2c]).slice(0, 300));
  // M2c · เห็นแต่อนุมัติไม่ได้ (พนักงานไม่มีสิทธิ์คลังความรู้ ในห้องของตัวเอง) = ยังปิดเบอร์/อีเมล
  const staffConv = `u~${staff.id}~${TAG}st`;
  await P.aiConversation.create({ data: { id: staffConv, tenantId: tid, title: "QC ห้องพนักงาน" } });
  const pStaff = await mk(staffConv, "kb_create_article", shortPii, { title: "QC พนักงาน", body: "x" });
  const planStaff = await mkPlan(staffConv, `QC แผนพนักงาน ${PII}`, [{ kind: "kb_create_article", summary: shortPii, payload: { title: "QC แผนพนักงาน", body: "x" } }]);
  const m2s = (await (await R.full.GET(req(staff, "GET"), p(pStaff.id))).json()) as Any;
  const m2p = (await (await R.planFull.GET(req(staff, "GET"), p(planStaff.id))).json()) as Any;
  chk("M2c", "คนที่เห็นแต่อนุมัติไม่ได้: หน้าอ่านเต็มของข้อเสนอและแผนยังปิดเบอร์/อีเมล", /QC ติดต่อ/.test(m2s.proposal?.summary ?? "") && /QC ติดต่อ/.test(m2p.plan?.steps?.[0]?.summary ?? "") && !/234-5678|qc\.leak@/.test(JSON.stringify([m2s, m2p])), "masked", JSON.stringify([m2s, m2p]).slice(0, 400));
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
  const pDel = await P.aiProposal.create({ data: { tenantId: tid, conversationId: keyConv, kind: "inventory_archive_item", summary: `เก็บสินค้า "${item.name}" ถาวร\n${longBody}`, payload: { systemId: invSys.id, itemId: item.id }, risk: "DESTRUCTIVE", expiresAt: exp } });
  const d0 = (await (await R.approve.POST(req(owner, "POST", {}), p(pDel.id))).json()) as Any;
  const d1 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pDel.id))).json()) as Any;
  const dMid = await status(pDel.id);
  const d2 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true, confirm2x: true }), p(pDel.id))).json()) as Any;
  const arch = (await P.invItem.findUnique({ where: { id: item.id }, select: { archivedAt: true } }))?.archivedAt;
  chk("D1", "ลบถาวร+ยาว: {} = needsFullView → {seenFull} = needsSecondConfirm (ยัง PENDING) → {seenFull,confirm2x} = ลงมือ (สินค้าถูกเก็บถาวร)", d0.needsFullView === true && d1.needsSecondConfirm === true && dMid === "PENDING" && d2.ok === true && !!arch && (await status(pDel.id)) === "EXECUTED", "guard→2x→EXECUTED", JSON.stringify({ d0: d0.needsFullView, d1, dMid, d2, arch }).slice(0, 300));

  await resetRate();
  // P · แผน
  const ib2 = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const pr = (ib2.items ?? []).find((x: Any) => x.id === planKey.id) as Any;
  const shortRow = (ib2.items ?? []).find((x: Any) => x.id === pLong3.id) as Any;
  chk("P1", "แถวแผนในกล่องรวม: type plan · requiresFullView=true · origin ห้องคีย์ · ข้อเสนอยาว requiresFullView=true", pr?.type === "plan" && pr?.requiresFullView === true && pr?.origin?.kind === "external_key" && shortRow?.requiresFullView === true, "true", JSON.stringify(pr && { t: pr.type, r: pr.requiresFullView, o: pr.origin?.kind }));
  const pf = (await (await R.planFull.GET(req(owner, "GET"), p(planKey.id))).json()) as Any;
  const st = (pf.plan?.steps ?? []) as Any[];
  chk("P2", "plans/[id]: ชื่อ + ทุกขั้น (kind · kindLabel · module · moduleLabel · risk · summary จริงรวมเบอร์/อีเมล เพราะเจ้าของอนุมัติได้) · ไม่มี payload", pf.plan?.title === "QC แผนเพิ่มบทความ 2 ขั้น" && st.length === 2 && st.every((x) => x.kind === "kb_create_article" && x.kindLabel === "เพิ่มบทความ" && x.module === "kb" && x.moduleLabel === "คลังความรู้" && x.risk === "NORMAL" && !("payload" in x)) && /QC แผน 1/.test(st[0]?.summary) && st[0]?.summary.includes(PII) && pf.plan?.origin?.kind === "external_key" && pf.plan?.status === "PENDING", "2 steps unmasked", JSON.stringify(pf).slice(0, 400));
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
  const sr = await sendOn(req(owner, "POST", { conversationId: keyConv, text: "QC ทดสอบส่งเข้าห้องของคีย์" }));
  const sj = (await sr.json().catch(() => ({}))) as Any;
  const msgs1 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: keyConv } });
  const sysConv = `s~qcjob~${TAG}`;
  const sr2 = await sendOn(req(owner, "POST", { conversationId: sysConv, text: "QC งานภายใน" }));
  await sr2.text().catch(() => "");
  chk("C1a", "เจ้าของส่งเข้าห้องของคีย์ = 409 system_room + ข้อความไทย · ไม่มีข้อความถูกเก็บ · ห้องงานภายใน s~ = 409", sr.status === 409 && sj.error === "system_room" && /ดูได้อย่างเดียว/.test(sj.message ?? "") && msgs0 === msgs1 && sr2.status === 409, "409", `${sr.status} ${JSON.stringify(sj).slice(0, 120)} ${msgs0}->${msgs1} s~=${sr2.status}`);
  const own0 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: ownConv } });
  const sr3 = await sendOn(req(owner, "POST", { conversationId: ownConv, text: "QC ห้องปกติ" }));
  const body3 = await sr3.text();
  const own1 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: ownConv } });
  chk("C1b", "ห้องปกติของตัวเองยังส่งได้ (200 SSE · ข้อความถูกเก็บ)", sr3.status === 200 && own1 > own0 && !/system_room/.test(body3), "200", `${sr3.status} ${own0}->${own1} ${body3.replace(/\s+/g, " ").slice(0, 120)}`, "MAJOR");

  await resetRate();
  // ═══ MOBILE-CARDS (22 ธ.ค.) ═══
  const kbTitled = (title: string) => P.kbArticle.count({ where: { tenantId: tid, title } }) as Promise<number>;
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
  chk("Y1b", "การ์ดหลายบรรทัด ไม่มี seenFull = needsFullView · ยัง PENDING · ไม่ลงมือ", y1.needsFullView === true && y1x.needsFullView === true && (await status(pMulti.id)) === "PENDING" && (await kbTitled("QC หลายบรรทัด")) === 0, "refused", JSON.stringify(y1).slice(0, 160));
  const y1c = await post(R.approve, owner, { seenFull: true }, pMulti.id);
  chk("Y1c", "+ seenFull = ลงมือ", y1c.ok === true && (await kbTitled("QC หลายบรรทัด")) === 1, "EXECUTED", JSON.stringify(y1c).slice(0, 160));
  // HR1 HR2 (HRAPI-FINAL-FIX L1 L2) ▸ โค้ดของแอปจริง + ทะเบียน op ของงานบุคคลทั้งชุด: ป้ายระบบ = งานบุคคล/HR (เดิม "CRM") · แท็บเงิน และลบ/ยกเลิก ตรงกับทะเบียน ◂
  {
    const { mobileModule } = await import("./mobile-module.mjs");
    const sys = await mobileModule<{ sysShortKey: (m: string) => string }>("src/components/secretary/sys.ts", [/^src\/i18n\/th/]);
    const words = await Promise.all(["th", "en"].map((l) => mobileModule<{ default: Record<string, string> }>(`src/i18n/${l}.ts`, [/^src\/i18n\//])));
    const say = (m: string) => words.map((w) => w.default[sys.sysShortKey(m)]).join("|");
    chk("HR1", "ป้ายระบบของการ์ดงานบุคคลในแอป", say("hr") === "งานบุคคล|HR" && say("crm") !== say("hr") && say("booking") === "นัด|Bkg", "งานบุคคล|HR", `${say("hr")} · crm ${say("crm")}`);
    const app = await mobileModule<{ normalizeInbox: (v: unknown) => Any[]; inboxClassOf: (k: string, r: string, s?: unknown) => Any }>("src/api/secretary.ts", [/^src\/api\/full-card/]);
    await import("@/lib/ai/proposals" as string);
    const { HR_OPS } = (await import("@/lib/modules/hr/api/registry" as string)) as { HR_OPS: Any[] };
    const { classOfKind } = (await import("@/lib/ai/secretary/kind-class" as string)) as { classOfKind: (k: string) => Any };
    const { inboxItemDto } = (await import("@/lib/ai/secretary/dto" as string)) as { inboxItemDto: (i: Any) => Any };
    const { DESTRUCTIVE_KINDS } = (await import("@/lib/ai/kind-tables" as string)) as { DESTRUCTIVE_KINDS: Set<string> };
    const writes = HR_OPS.filter((o) => o.tool && o.kind !== "read");
    const wrong: string[] = [];
    const n = { money: 0, cancels: 0, two: 0 };
    for (const o of writes) {
      const kind = `hr.${o.id}`;
      // ตัดสินจากทะเบียนที่นี่เอง ไม่ใช้ฟังก์ชันที่ทดสอบ
      const pay = [o.action, ...o.hr.needs, ...(o.hr.personKeys ?? [])].some((k: string) => /^hr\.(payroll|payrun|payadjust|files)\./.test(k));
      const money = o.hr.money === undefined ? pay : o.hr.money !== false;
      const cancels = o.method === "DELETE" || /ลบ|ยกเลิก|ถอน|เพิกถอน|ปิดใช้|กลับรายการ|สิ้นสุดการจ้าง/.test(o.label);
      const two = DESTRUCTIVE_KINDS.has(kind);
      const row = app.normalizeInbox([inboxItemDto({ type: "proposal", tenantId: "t", tenantName: "t", id: "p", roomId: null, conversationId: "c", summary: "x", summaryTruncated: false, summaryLength: 1, requiresFullView: false, kind, risk: two ? "DESTRUCTIVE" : "NORMAL", createdAt: new Date(), expiresAt: null, canApprove: true, canOpenRoom: true })])[0]?.cls;
      const old = app.inboxClassOf(kind, two ? "DESTRUCTIVE" : "NORMAL"); // เซิร์ฟเวอร์รุ่นเก่าไม่ส่งชั้น
      const srv = classOfKind(kind);
      if (!row || row.money !== money || row.cancels !== cancels || row.destructive !== two || srv.money !== money || srv.cancels !== cancels || old.cancels !== cancels) wrong.push(`${o.id} want ${money}/${cancels} app ${row?.money}/${row?.cancels} server ${srv.money}/${srv.cancels} old ${old.cancels}`);
      if (money) n.money++; if (cancels) n.cancels++; if (two) n.two++;
    }
    const pick = (k: string) => classOfKind(k);
    chk("HR2", "แท็บเงิน · ลบ/ยกเลิก ของทุกงานบุคคล = ทะเบียน (แอป = เซิร์ฟเวอร์)", wrong.length === 0 && writes.length > 100 && n.money >= 44 && ["hr.payrollRuns.payAsCalculated", "hr.bankFiles.create", "hr.openingYtd.put", "hr.taxCerts.create", "hr.salaryProfiles.put"].every((k) => pick(k).money && !pick(k).cancels) && ["hr.otPolicy.put", "hr.me.notes.ack"].every((k) => !pick(k).cancels && !pick(k).money && pick(k).destructive) && pick("void_sale").cancels === true && app.inboxClassOf("void_sale", "DESTRUCTIVE").cancels === true, "0 ผิด", `${JSON.stringify(n)} of ${writes.length} · ${wrong.slice(0, 12).join(" | ")}`);
  }
  // V1 · ค่าขอบของกติกา "ต้องเปิดใบเต็ม": แอปกับเซิร์ฟเวอร์ตัดสินเหมือนกันทุกกรณี · แผนทุกใบ (แม้ขั้นเดียวสั้น ๆ) = ใบเต็ม
  {
    const sv = (await import("@/lib/ai/full-view" as string)) as { summaryNeedsFullView: (s: unknown) => boolean };
    const app = (await import("../apps/mobile/src/api/full-card.ts" as string)) as { textNeedsFullCard: (s: string) => boolean; needsFullCard: (i: Any) => boolean };
    const cases: [string, string, boolean][] = [
      ["120 ตัว", "ก".repeat(120), false],
      ["121 ตัว", "ก".repeat(121), true],
      ["120 ตัว + ช่องว่างท้าย", `${"ก".repeat(120)}  \n`, false],
      ["2 บรรทัด", "ก\nข", false],
      ["3 บรรทัด", "ก\nข\nค", true],
      ["2 บรรทัด + ขึ้นบรรทัดท้าย", "ก\nข\n", false],
      ["CRLF 2 บรรทัด", "ก\r\nข", false],
      ["CRLF 3 บรรทัด", "ก\r\nข\r\nค", true],
      ["CR 3 บรรทัด", "ก\rข\rค", true],
      ["ว่าง", "", false],
    ];
    const bad = cases.filter(([, x, want]) => sv.summaryNeedsFullView(x) !== want || app.textNeedsFullCard(x) !== want || app.needsFullCard({ type: "proposal", summary: x }) !== want).map(([n]) => n);
    chk("V1a", "ค่าขอบ 120/121 ตัว · 2/3 บรรทัด: แอป = เซิร์ฟเวอร์ = ที่คาด", bad.length === 0, "none", bad.join(","));
    chk("V1b", "แอป: แผนขั้นเดียวข้อความสั้น = ต้องเปิดใบเต็ม (ตรงกับประตูอนุมัติแผน)", app.needsFullCard({ type: "plan", title: "สั้น", steps: [{ summary: "สั้น" }] }) === true, "true", "false");
  }
  // RJ · แชทเดิมตีกลับผ่านเส้นเดียวกับกล่องรออนุมัติ: หมายเหตุ+กฎถูกจดจริง · ซ้ำ = 409 พร้อมเหตุ · เส้น 1.0 ตอบ 200 ok:false (แอปห้ามถือเป็นสำเร็จ)
  {
    const pr = await mk(ownConv, "kb_create_article", "เพิ่มบทความตีกลับ", { title: "QC ตีกลับ", body: "x" });
    const r1 = await R.reject.POST(req(owner, "POST", { note: "ต้องใส่เลขผู้เสียภาษีทุกครั้ง", remember: "RULE" }), p(pr.id));
    const j1 = (await r1.json()) as Any;
    const row = await P.aiProposal.findUnique({ where: { id: pr.id }, select: { status: true, resultNote: true } });
    chk("RJ1", "ข้อเสนอของแชทปกติ: ตีกลับพร้อมหมายเหตุ + จำเป็นกฎ = REJECTED · หมายเหตุถูกเก็บ · ได้ memoryId · ไม่ลงมือ", r1.status === 200 && j1.ok === true && !!j1.memoryId && row?.status === "REJECTED" && /เลขผู้เสียภาษี/.test(row?.resultNote ?? "") && (await kbTitled("QC ตีกลับ")) === 0, "REJECTED", JSON.stringify([r1.status, j1, row]).slice(0, 200));
    const r2 = await R.reject.POST(req(owner, "POST", { remember: "JOB" }), p(pr.id));
    const j2 = (await r2.json()) as Any;
    const r3 = await R.legacyReject.POST(req(owner, "POST", { id: pr.id }));
    const j3 = (await r3.json()) as Any;
    chk("RJ2", "ตีกลับซ้ำ: เส้นใหม่ 409 + ข้อความไทย · เส้น 1.0 = 200 ok:false", r2.status === 409 && /[ก-๙]/.test(j2.message ?? "") && r3.status === 200 && j3.ok === false, "409/ok:false", JSON.stringify([r2.status, j2, r3.status, j3]).slice(0, 200));
  }
  await resetRate();
  // Y2 · การ์ด 40 บรรทัด: เส้นข้อความเต็มคืนทุกบรรทัดตรงต้นฉบับ (คนที่อนุมัติได้เห็นข้อความจริง) · คนที่อนุมัติไม่ได้: ปิดเบอร์ทีละบรรทัด ไม่กินข้ามบรรทัด
  const card40 = ["จ่ายเงินเดือนงวด ธ.ค. 2569", ...Array.from({ length: 37 }, (_, i) => `พนักงาน ${i + 1}: 0${i} → ${(15000 + i * 137).toLocaleString("en-US")}.00 บาท`), "โทร 081-234-5678", "รวมสุทธิ 1,234,567.00 บาท"].join("\n");
  const pCard = await mk(keyConv, "kb_create_article", card40, { title: "QC 40", body: "x" });
  const y2 = (await (await R.full.GET(req(owner, "GET"), p(pCard.id))).json()) as Any;
  const got = String(y2.proposal?.summary ?? "").split("\n");
  const want = card40.split("\n");
  const pCardS = await mk(staffConv, "kb_create_article", card40, { title: "QC 40", body: "x" });
  const y2s = (await (await R.full.GET(req(staff, "GET"), p(pCardS.id))).json()) as Any;
  const gotS = String(y2s.proposal?.summary ?? "").split("\n");
  chk("Y2", "ใบ 40 บรรทัด: ผู้อนุมัติเห็นตรงต้นฉบับทุกบรรทัด · คนที่อนุมัติไม่ได้: ครบ 40 บรรทัด ปิดเฉพาะบรรทัดเบอร์โทร", got.length === 40 && want.every((l, i) => got[i] === l) && gotS.length === 40 && want.every((l, i) => (i === 38 ? gotS[i]!.startsWith("โทร ") && !gotS[i]!.includes("234-5678") : gotS[i] === l)), "40 lines", `${got.length}/${gotS.length} diff=${want.findIndex((l, i) => i !== 38 && gotS[i] !== l)} ${gotS[38]}`);
  // Y3 · เส้นยืนยันรุ่นเก่า /api/mobile/proposals/confirm
  const pOld1 = await mk(ownConv, "kb_create_article", multi, { title: "QC เส้นเก่า", body: "x" });
  const o31 = await post(R.legacyConfirm, owner, { id: pOld1.id });
  const o32 = await post(R.legacyConfirm, owner, { id: pOld1.id, confirm2x: true, seenFull: "true" });
  const o33 = await post(R.legacyConfirm, staff, { id: pOld1.id });
  const mid3 = await status(pOld1.id);
  chk("Y3a", "เส้นเก่า ไม่มี seenFull:true = needsFullView + ข้อความให้อัปเดต · คนที่มองไม่เห็น = ไม่พบ (ไม่มี needsFullView) · ยัง PENDING", o31.ok === false && o31.needsFullView === true && /อัปเดตแอปเลขา/.test(o31.note) && o32.needsFullView === true && o33.ok === false && !o33.needsFullView && /ไม่พบ/.test(o33.note) && mid3 === "PENDING", "refused", JSON.stringify([o31, o32, o33, mid3]).slice(0, 300));
  const o34 = await post(R.legacyConfirm, owner, { id: pOld1.id, seenFull: true });
  const pOld2 = await mk(ownConv, "kb_create_article", "เพิ่มบทความสั้น", { title: "QC เส้นเก่าสั้น", body: "x" });
  const o35 = await post(R.legacyConfirm, owner, { id: pOld2.id });
  chk("Y3b", "เส้นเก่า + seenFull = ลงมือ · การ์ดสั้นไม่ต้องมี (แอปรุ่นเก่ายังใช้ได้)", o34.ok === true && o35.ok === true, "ok/ok", JSON.stringify([o34, o35]).slice(0, 200));
  // Y4 · แผนเส้นเก่า
  const planOldR = await mkPlan(ownConv, "QC แผนเส้นเก่า", [{ kind: "kb_create_article", summary: "QC", payload: { title: "QC แผนเส้นเก่า", body: "x" } }]);
  const y41 = await post(R.legacyPlanConfirm, owner, { id: planOldR.id, confirm2x: true });
  const y4m = await planStatus(planOldR.id);
  const y42 = await post(R.legacyPlanConfirm, owner, { id: planOldR.id, seenFull: true });
  chk("Y4", "plans/confirm เส้นเก่า: ไม่มี seenFull = needsFullView · มี = ลงมือ", y41.ok === false && y41.needsFullView === true && y4m === "PENDING" && y42.ok === true && (await kbTitled("QC แผนเส้นเก่า")) === 1, "refused→DONE", JSON.stringify([y41, y4m, y42]).slice(0, 240));
  // Y5 · แก้ก่อนอนุมัติไม่ตัดท้ายการ์ดยาว
  const longCard = `สร้างการ์ด "เดิม"\n${Array.from({ length: 30 }, (_, i) => `บรรทัด ${i + 1}: รายละเอียดของรายการนี้ยาวพอให้เกินหนึ่งพันตัวอักษร`).join("\n")}\nยอดรวม 99,000.00 บาท`;
  const edSys = await P.appSystem.create({ data: { tenantId: tid, type: "KANBAN", name: `${TAG} แก้` } });
  const pEd = await mk(ownConv, "kanban.cards.create", longCard, { opId: "cards.create", systemId: edSys.id, input: { title: "เดิม", columnId: "c1" } });
  const edR = await R.edit.POST(req(owner, "POST", { patch: { title: "ใหม่" } }), p(pEd.id));
  const edJ = (await edR.json()) as Any;
  const edRow = (await P.aiProposal.findUnique({ where: { id: pEd.id }, select: { summary: true } })) as Any;
  chk("Y5", "แก้ชื่อในการ์ด >1,000 ตัว: ท้ายการ์ด (ยอดรวม) ยังอยู่ + หมายเหตุการแก้", edR.status === 200 && longCard.length > 1000 && /ยอดรวม 99,000\.00 บาท/.test(edRow?.summary ?? "") && /แก้แล้ว/.test(edRow?.summary ?? ""), "tail kept", `${edR.status} ${JSON.stringify(edJ).slice(-160)}`, "MAJOR");

  await resetRate();
  // K1 · คีย์ถูกเพิกถอน
  await P.apiKey.update({ where: { id: key.id }, data: { revokedAt: new Date() } });
  const ib3 = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const kr = (ib3.items ?? []).find((x: Any) => x.id === pLong3.id) as Any;
  chk("K1", "คีย์ถูกเพิกถอน: รายการยังขึ้น · ป้ายที่มายังเป็น \"จากผู้ช่วยภายนอก · <ชื่อคีย์>\"", kr?.origin?.label === `จากผู้ช่วยภายนอก · ${KEY_NAME}`, "label", JSON.stringify(kr?.origin), "MINOR");
  // ═══ รอบแก้ 21 ธ.ค. (a) · ที่มาถูกเพิกถอน ═══
  const kbCount = () => P.kbArticle.count({ where: { tenantId: tid } });
  const kb2a = await kbCount();
  const kOk = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pLong3.id))).json()) as Any;
  const kSt = await status(pLong3.id);
  const kb2b = await kbCount();
  const kRj = await R.reject.POST(req(owner, "POST", {}), p(pLong3.id));
  await kRj.text().catch(() => "");
  chk("K2", "คีย์ถูกเพิกถอน: อนุมัติ = ok:false + เหตุ \"ถูกเพิกถอน\" · ยัง PENDING · ไม่ลงมือ · กดปฏิเสธได้ (REJECTED)", kOk.ok === false && /ถูกเพิกถอน/.test(kOk.note ?? "") && kSt === "PENDING" && kb2a === kb2b && kRj.status === 200 && (await status(pLong3.id)) === "REJECTED", "refused→REJECTED", JSON.stringify({ kOk, kSt, kb2a, kb2b, rj: kRj.status }).slice(0, 300));
  const planRev = await mkPlan(keyConv, "QC แผนของคีย์ที่ถูกเพิกถอน", [{ kind: "kb_create_article", summary: 'เพิ่มบทความ "QC แผนเพิกถอน"', payload: { title: "QC แผนเพิกถอน", body: "x" } }]);
  const k3 = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: true }), p(planRev.id))).json()) as Any;
  const k3st = await planStatus(planRev.id);
  const k3kb = await P.kbArticle.count({ where: { tenantId: tid, title: "QC แผนเพิกถอน" } });
  const k3rj = await R.planReject.POST(req(owner, "POST", {}), p(planRev.id));
  await k3rj.text().catch(() => "");
  chk("K3", "แผนของคีย์ที่ถูกเพิกถอน: อนุมัติ = ok:false + note · ไม่ทำสักขั้น · ยัง PENDING · ยกเลิกแผนได้", k3.ok === false && k3.doneCount === 0 && /ถูกเพิกถอน/.test(k3.note ?? "") && k3st === "PENDING" && k3kb === 0 && k3rj.status === 200 && (await planStatus(planRev.id)) !== "PENDING", "refused→rejected", JSON.stringify({ k3, k3st, k3kb, rj: k3rj.status }).slice(0, 300));
  // K4 · คีย์หมดอายุ
  const keyExp = await P.apiKey.create({ data: { tenantId: tid, name: "QC คีย์หมดอายุ", keyHash: `${TAG}-hash-exp`, prefix: "sk_qc_exp", expiresAt: new Date(Date.now() - 60_000) } });
  const expConv = `k~${keyExp.id}~${TAG}e`;
  await P.aiConversation.create({ data: { id: expConv, tenantId: tid, title: "QC ห้องคีย์หมดอายุ" } });
  const pExp = await mk(expConv, "kb_create_article", 'เพิ่มบทความ "QC คีย์หมดอายุ"', { title: "QC คีย์หมดอายุ", body: "x" });
  const k4 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pExp.id))).json()) as Any;
  chk("K4", "คีย์หมดอายุ: อนุมัติ = ok:false + เหตุ \"หมดอายุ\" · ยัง PENDING", k4.ok === false && /คีย์ API ที่สร้างรายการนี้หมดอายุ/.test(k4.note ?? "") && (await status(pExp.id)) === "PENDING", "refused", JSON.stringify(k4).slice(0, 200));
  // K5 · ห้อง MCP: ปิด MCP = ปฏิเสธ · เปิด MCP = อนุมัติได้ (คีย์ปกติ)
  const { MCP_CONVERSATION_TITLE } = (await import("@/lib/mcp/protocol" as string)) as { MCP_CONVERSATION_TITLE: string };
  const keyMcp = await P.apiKey.create({ data: { tenantId: tid, name: "QC คีย์ MCP", keyHash: `${TAG}-hash-mcp`, prefix: "sk_qc_mcp", mcpEnabledAt: new Date() } });
  const mcpConv = `k~${keyMcp.id}~${TAG}m`;
  await P.aiConversation.create({ data: { id: mcpConv, tenantId: tid, title: `${MCP_CONVERSATION_TITLE} · QC คีย์ MCP` } });
  const pMcpOk = await mk(mcpConv, "kb_create_article", 'เพิ่มบทความ "QC MCP ใช้ได้"', { title: "QC MCP ใช้ได้", body: "x" });
  const k5a = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pMcpOk.id))).json()) as Any;
  const k5aSt = await status(pMcpOk.id);
  await P.apiKey.update({ where: { id: keyMcp.id }, data: { mcpEnabledAt: null } });
  const pMcpOff = await mk(mcpConv, "kb_create_article", 'เพิ่มบทความ "QC MCP ปิด"', { title: "QC MCP ปิด", body: "x" });
  const k5b = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pMcpOff.id))).json()) as Any;
  chk("K5", "ห้อง MCP: คีย์ยังเปิด MCP = อนุมัติได้ (EXECUTED) · ปิด MCP แล้ว = ok:false + เหตุ \"MCP\" · ยัง PENDING", k5a.ok === true && k5aSt === "EXECUTED" && k5b.ok === false && /MCP/.test(k5b.note ?? "") && (await status(pMcpOff.id)) === "PENDING", "ok / refused", JSON.stringify({ k5a, k5aSt, k5b }).slice(0, 300));
  // K6 · ห้อง REST (ไม่ใช่ห้อง MCP) ของคีย์ที่ไม่เปิด MCP = ยังอนุมัติได้ (ประตู /api/v1/ai/tools ไม่ต้องเปิด MCP)
  const keyRest = await P.apiKey.create({ data: { tenantId: tid, name: "QC คีย์ REST", keyHash: `${TAG}-hash-rest`, prefix: "sk_qc_rest" } });
  const restConv = `k~${keyRest.id}~${TAG}r`;
  await P.aiConversation.create({ data: { id: restConv, tenantId: tid, title: "คำขอจากผู้ช่วยภายนอก" } });
  const pRest = await mk(restConv, "kb_create_article", 'เพิ่มบทความ "QC REST"', { title: "QC REST", body: "x" });
  const k6 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pRest.id))).json()) as Any;
  chk("K6", "ห้อง REST ของคีย์ปกติ (ไม่เปิด MCP) = อนุมัติได้ (EXECUTED)", k6.ok === true && (await status(pRest.id)) === "EXECUTED", "EXECUTED", JSON.stringify(k6).slice(0, 200));
  await resetRate();
  // K7 · การเชื่อม OAuth
  const mkGrant = async (suffix: string, extra: Record<string, unknown> = {}) => {
    const conv = `u~${owner.id}~${TAG}g${suffix}`;
    await P.aiConversation.create({ data: { id: conv, tenantId: tid, title: `QC ห้องการเชื่อม ${suffix}` } });
    const g = await P.mcpOAuthGrant.create({ data: { tenantId: tid, userId: owner.id, clientId: `${TAG}-client`, clientName: "QC แอปภายนอก", redirectHost: "qc.invalid", scope: "leka:read leka:propose", resource: "http://qc.invalid/api/v1/mcp", conversationId: conv, ...extra } });
    return { conv, g };
  };
  const gOk = await mkGrant("ok");
  const pgOk = await mk(gOk.conv, "kb_create_article", 'เพิ่มบทความ "QC OAuth ใช้ได้"', { title: "QC OAuth ใช้ได้", body: "x" });
  const k7a = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pgOk.id))).json()) as Any;
  const k7aSt = await status(pgOk.id);
  const gRev = await mkGrant("rev");
  const pgRev = await mk(gRev.conv, "kb_create_article", 'เพิ่มบทความ "QC OAuth ถูกตัด"', { title: "QC OAuth ถูกตัด", body: "x" });
  const planGRev = await mkPlan(gRev.conv, "QC แผนของการเชื่อมที่ถูกตัด", [{ kind: "kb_create_article", summary: 'เพิ่มบทความ "QC แผน OAuth"', payload: { title: "QC แผน OAuth", body: "x" } }]);
  await P.mcpOAuthGrant.update({ where: { id: gRev.g.id }, data: { revokedAt: new Date(), revokeReason: "user" } });
  const k7b = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pgRev.id))).json()) as Any;
  const k7bSt = await status(pgRev.id);
  const k7p = (await (await R.planApprove.POST(req(owner, "POST", { seenFull: true }), p(planGRev.id))).json()) as Any;
  const k7pSt = await planStatus(planGRev.id);
  const k7rj = await R.reject.POST(req(owner, "POST", {}), p(pgRev.id));
  await k7rj.text().catch(() => "");
  const gOld = await mkGrant("old", { createdAt: new Date(Date.now() - 400 * 24 * 3600_000) });
  const pgOld = await mk(gOld.conv, "kb_create_article", 'เพิ่มบทความ "QC OAuth เก่า"', { title: "QC OAuth เก่า", body: "x" });
  const k7c = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pgOld.id))).json()) as Any;
  chk("K7a", "การเชื่อม OAuth ที่ยังใช้ได้: อนุมัติ = EXECUTED", k7a.ok === true && k7aSt === "EXECUTED", "EXECUTED", JSON.stringify(k7a).slice(0, 200));
  chk("K7b", "การเชื่อม OAuth ถูกตัด: ข้อเสนอ ok:false + เหตุ \"ตัดการเชื่อม\" · ยัง PENDING · แผน ok:false ไม่ทำสักขั้น ยัง PENDING · กดปฏิเสธข้อเสนอได้", k7b.ok === false && /ตัดการเชื่อม/.test(k7b.note ?? "") && k7bSt === "PENDING" && k7p.ok === false && k7p.doneCount === 0 && /ตัดการเชื่อม/.test(k7p.note ?? "") && k7pSt === "PENDING" && k7rj.status === 200 && (await status(pgRev.id)) === "REJECTED" && (await P.kbArticle.count({ where: { tenantId: tid, title: { in: ["QC OAuth ถูกตัด", "QC แผน OAuth"] } } })) === 0, "refused", JSON.stringify({ k7b, k7bSt, k7p, k7pSt, rj: k7rj.status }).slice(0, 300));
  chk("K7c", "การเชื่อม OAuth เกินอายุสูงสุด: อนุมัติ = ok:false + เหตุ \"หมดอายุ\" · ยัง PENDING", k7c.ok === false && /หมดอายุ/.test(k7c.note ?? "") && (await status(pgOld.id)) === "PENDING", "refused", JSON.stringify(k7c).slice(0, 200));

  // Z · ที่มาตาย: กล่องรวม/หน้าอ่านเต็ม/รายการของห้อง บอกก่อนคนกด (origin.inactive + canApprove=false)
  await resetRate();
  const inboxAll = async () => ((await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any).items as Any[];
  const zGrant = await mkGrant("z");
  const zg = await mk(zGrant.conv, "kb_create_article", "QC ที่มาตาย", { title: "QC ที่มาตาย", body: "x" });
  const zgPlan = await mkPlan(zGrant.conv, "QC แผนที่มาตาย", [{ kind: "kb_create_article", summary: "QC", payload: { title: "QC ที่มาตาย", body: "x" } }]);
  const zBefore = (await inboxAll()).filter((x) => x.id === zg.id || x.id === zgPlan.id);
  await P.mcpOAuthGrant.update({ where: { id: zGrant.g.id }, data: { revokedAt: new Date(), revokeReason: "user" } });
  const zAfter = (await inboxAll()).filter((x) => x.id === zg.id || x.id === zgPlan.id);
  const zFull = (await (await R.full.GET(req(owner, "GET"), p(zg.id))).json()) as Any;
  const zPlanFull = (await (await R.planFull.GET(req(owner, "GET"), p(zgPlan.id))).json()) as Any;
  const zList = (await (await R.legacy.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/proposals?conversationId=${encodeURIComponent(zGrant.conv)}`))).json()) as Any;
  chk("Z1", "การเชื่อม OAuth: ใช้ได้ = external_app + canApprove ไม่มี inactive · ถูกตัด = inactive + canApprove=false (ข้อเสนอ+แผน) · หน้าอ่านเต็ม/รายการห้องบอกตรงกัน", zBefore.length === 2 && zBefore.every((x) => x.canApprove === true && x.origin?.kind === "external_app" && !x.origin?.inactive) && zAfter.length === 2 && zAfter.every((x) => x.canApprove === false && x.origin?.inactive === true && x.origin?.name === "QC แอปภายนอก") && zFull.proposal?.origin?.inactive === true && zPlanFull.plan?.origin?.inactive === true && zList.proposals?.[0]?.origin?.inactive === true, "inactive", JSON.stringify([zBefore, zAfter, zFull, zPlanFull, zList]).slice(0, 700));
  const zRows = await inboxAll();
  const zKeyDead = zRows.find((x) => x.id === pExp.id), zMcpOff = zRows.find((x) => x.id === pMcpOff.id);
  const keyGone = `k~qcdeleted${TAG.slice(-6)}~${TAG}`;
  await P.aiConversation.create({ data: { id: keyGone, tenantId: tid, title: "QC คีย์ลบ" } });
  const pGone = await mk(keyGone, "kb_create_article", "QC คีย์ลบ", { title: "QC ที่มาตาย", body: "x" });
  const zGoneRow = (await inboxAll()).find((x) => x.id === pGone.id);
  const zGone = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pGone.id))).json()) as Any;
  const zLive = zRows.filter((x) => !x.origin?.inactive && x.canApprove).length;
  chk("Z2", "คีย์หมดอายุ/ปิด MCP/ถูกลบ = inactive + canApprove=false · รายการปกติไม่ถูกทำเครื่องหมาย · คีย์ลบ: อนุมัติถูกปฏิเสธ ไม่ลงมือ", [zKeyDead, zMcpOff, zGoneRow].every((x) => x?.origin?.inactive === true && x?.canApprove === false) && zLive > 0 && zGone.ok === false && /ถูกลบ/.test(zGone.note ?? "") && (await status(pGone.id)) === "PENDING" && (await P.kbArticle.count({ where: { tenantId: tid, title: "QC ที่มาตาย" } })) === 0, "inactive", JSON.stringify([zKeyDead?.origin, zMcpOff?.origin, zGoneRow?.origin, zLive, zGone]).slice(0, 500));

  // K8 · ประตู CRM (ทางแยกก่อนด่านปกติ) ก็ตรวจที่มา
  const pDoor = await mk(gRev.conv, "crm.assist.tasks", "QC งาน CRM", { systemId: "qc-none" });
  const k8 = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pDoor.id))).json()) as Any;
  const k8St = await status(pDoor.id);
  const k8s = (await (await R.approve.POST(req(staff, "POST", { seenFull: true }), p(pDoor.id))).json()) as Any;
  await P.aiProposal.update({ where: { id: pDoor.id }, data: { status: "EXECUTED" } });
  const k8d = (await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(pDoor.id))).json()) as Any;
  chk("K8", "ข้อเสนอประตู CRM จากการเชื่อมที่ถูกตัด: ปฏิเสธ + เหตุ \"ตัดการเชื่อม\" ยัง PENDING · คนที่มองไม่เห็นไม่ได้เหตุ · ใบที่ทำไปแล้วตอบข้อความเดิม", k8.ok === false && /ตัดการเชื่อม/.test(k8.note ?? "") && k8St === "PENDING" && k8s.ok === false && !/ตัดการเชื่อม/.test(k8s.note ?? "") && k8d.ok === false && !/ตัดการเชื่อม/.test(k8d.note ?? ""), "refused", JSON.stringify({ k8, k8St, k8s, k8d }).slice(0, 400));

  await resetRate();
  // ═══ รอบแก้ 21 ธ.ค. (c) · ประตูเดิม plans/confirm ═══
  const planLegacyOwn = await mkPlan(ownConv, "QC แผนประตูเดิม ห้องปกติ", [{ kind: "kb_create_article", summary: longSummary, payload: { title: "QC ประตูเดิม ห้องปกติ", body: "x" } }]);
  const planLegacy = await mkPlan(gOk.conv, "QC แผนประตูเดิม", [{ kind: "kb_create_article", summary: 'เพิ่มบทความ "QC ประตูเดิม"', payload: { title: "QC ประตูเดิม", body: "x" } }]);
  const lcReq = (body: unknown) => req(owner, "POST", body, "http://qc.invalid/api/mobile/plans/confirm");
  const lc1 = (await (await R.legacyPlanConfirm.POST(lcReq({ id: planLegacy.id }))).json()) as Any;
  const lc1St = await planStatus(planLegacy.id);
  const lc2 = (await (await R.legacyPlanConfirm.POST(lcReq({ id: planLegacy.id, seenFull: true }))).json()) as Any;
  chk("LC1", "POST /api/mobile/plans/confirm: ไม่มี seenFull = needsFullView + note ไม่ลงมือ (PENDING) · มี seenFull = ลงมือ (DONE)", lc1.ok === false && lc1.needsFullView === true && /อัปเดตแอปเลขา/.test(lc1.note ?? "") && lc1St === "PENDING" && lc2.ok === true && lc2.doneCount === 1 && (await planStatus(planLegacy.id)) === "DONE", "guard→DONE", JSON.stringify({ lc1, lc1St, lc2 }).slice(0, 300));

  const lc1o = (await (await R.legacyPlanConfirm.POST(lcReq({ id: planLegacyOwn.id }))).json()) as Any;
  chk("LC1b", "POST /api/mobile/plans/confirm: แผนในห้องปกติ ไม่มี seenFull = needsFullView ยัง PENDING", lc1o.ok === false && lc1o.needsFullView === true && (await planStatus(planLegacyOwn.id)) === "PENDING", "refused", JSON.stringify(lc1o).slice(0, 200));

  // ═══ รอบแก้ 22 ธ.ค. · ห้องของแอปที่เชื่อม OAuth ดูอย่างเดียว ═══
  const sendTo = (conversationId: string) => sendOn(req(owner, "POST", { conversationId, text: "QC ลองพิมพ์ต่อ" }, "http://qc.invalid/api/mobile/chat/send"));
  const g0 = await P.aiMessage.count({ where: { conversationId: { in: [gOk.conv, gRev.conv] } } });
  const gs1 = await sendTo(gOk.conv);
  const gs1j = (await gs1.json()) as Any;
  const gs2 = await sendTo(gRev.conv);
  await gs2.text().catch(() => "");
  const g1 = await P.aiMessage.count({ where: { conversationId: { in: [gOk.conv, gRev.conv] } } });
  chk("C2a", "ส่งเข้าห้องของแอปที่เชื่อม OAuth (ยังใช้ได้ · ถูกตัดแล้ว) = 409 system_room · ไม่มีข้อความถูกเก็บ", gs1.status === 409 && gs1j.error === "system_room" && /ดูได้อย่างเดียว/.test(gs1j.message ?? "") && gs2.status === 409 && g0 === g1, "409", `${gs1.status}/${gs2.status} ${g0}->${g1}`);
  const msgOf = async (c: string) => (await (await R.messages.GET(req(owner, "GET"), p(c))).json()) as Any;
  const mg = await msgOf(gOk.conv), mk1 = await msgOf(keyConv), mo = await msgOf(ownConv);
  chk("C2b", "GET messages: ห้องแอป OAuth/ห้องคีย์ = readOnly + origin · ห้องปกติ = รูปเดิม", mg.readOnly === true && mg.origin?.kind === "external_app" && mg.origin?.name === "QC แอปภายนอก" && mk1.readOnly === true && mk1.origin?.kind === "external_key" && !("readOnly" in mo) && !("origin" in mo), "readOnly", JSON.stringify([mg, mk1, Object.keys(mo)]).slice(0, 300));

  const mst = (await (await R.messages.GET(req(staff, "GET"), p(keyConv))).json()) as Any;
  chk("C2c", "GET messages: พนักงานที่มองไม่เห็นห้องคีย์ = ว่างแบบไม่มีห้อง (ไม่มี readOnly/origin)", (mst.messages ?? [0]).length === 0 && !("readOnly" in mst) && !("origin" in mst), "ว่าง", JSON.stringify(mst).slice(0, 200));

  // ═══ รอบแก้ 22 ธ.ค. · ประตูเดิม proposals/confirm ═══
  const lcp = async (body: unknown, who = owner) => (await (await R.legacyConfirm.POST(req(who, "POST", body, "http://qc.invalid/api/mobile/proposals/confirm"))).json()) as Any;
  const liveKey = await P.apiKey.create({ data: { tenantId: tid, name: "QC คีย์ประตูเดิม", keyHash: `${TAG}-lc`, prefix: "sk_qc_lc" } });
  const liveKeyConv = `k~${liveKey.id}~${TAG}lc`;
  await P.aiConversation.create({ data: { id: liveKeyConv, tenantId: tid, title: "QC REST ประตูเดิม" } });
  const lcG = await mk(gOk.conv, "kb_create_article", longSummary, { title: "QC LC2 แอป", body: "x" });
  const lcK = await mk(liveKeyConv, "kb_create_article", longSummary, { title: "QC LC2 คีย์", body: "x" });
  const lcShort = await mk(gOk.conv, "kb_create_article", "สั้น", { title: "QC LC2 สั้น", body: "x" });
  const lcOwn = await mk(ownConv, "kb_create_article", longSummary, { title: "QC LC2 ปกติ", body: "x" });
  const rg = await lcp({ id: lcG.id }), rk = await lcp({ id: lcK.id, confirm2x: true }), rst = await lcp({ id: lcG.id }, staff);
  const stBefore = [await status(lcG.id), await status(lcK.id)];
  chk("LC2a", "ข้อเสนอยาวจากแอป OAuth/ห้องคีย์ ไม่มี seenFull = needsFullView + note ไม่ลงมือ · พนักงานที่มองไม่เห็น = ไม่พบแบบเดิม", rg.ok === false && rg.needsFullView === true && rk.ok === false && rk.needsFullView === true && /อัปเดตแอปเลขา/.test(rg.note ?? "") && !/หน้าเว็บ/.test(rg.note ?? "") && !rst.needsFullView && /ไม่พบข้อเสนอนี้/.test(rst.note ?? "") && stBefore.every((x) => x === "PENDING"), "guarded", JSON.stringify({ rg, rk, rst, stBefore }).slice(0, 400));
  const own0c = await lcp({ id: lcOwn.id });
  const own0st = await status(lcOwn.id);
  const okAll = [await lcp({ id: lcG.id, seenFull: true }), await lcp({ id: lcK.id, seenFull: true }), await lcp({ id: lcShort.id }), await lcp({ id: lcOwn.id, seenFull: true })];
  chk("LC2b", "มี seenFull = ลงมือ · ข้อเสนอสั้นจากแอป = ลงมือ · ข้อเสนอยาวในแชทปกติ: {id} = needsFullView ยัง PENDING · +seenFull = ลงมือ", own0c.ok === false && own0c.needsFullView === true && own0st === "PENDING" && okAll.every((x) => x.ok === true) && (await status(lcOwn.id)) === "EXECUTED", "EXECUTED×4", JSON.stringify(okAll).slice(0, 300));

  // ═══ รอบแก้ 22 ธ.ค. · สรุปของเครื่องมือจริงมีเนื้อหาบทความ ═══
  await resetRate();
  const { runTool } = (await import("../src/lib/ai/tools.ts" as string)) as Any;
  const { aiMemberActor } = (await import("../src/lib/ai/actor.ts" as string)) as Any;
  const actor = aiMemberActor(tid, owner.id, { role: "OWNER", unitAccess: ["*"], permissions: {} });
  const tool = async (name: string, args: unknown) => JSON.parse(await runTool({ tenantId: tid, actor, conversationId: gOk.conv }, name, args)) as Any;
  const tShort = await tool("kb_create_article", { title: "QC T1 สั้น", body: "เนื้อหาสั้น QC", category: "ทั่วไป" });
  const { cardText } = (await import("../src/lib/core/card-text.ts" as string)) as { cardText: (v: unknown) => string };
  const okBody = `${[1, 2, 3, 4, 5].map(para).join("\n\n")}\n\nQC-END-OF-TEXT`;
  const tLong = await tool("kb_create_article", { title: "QC T1 ยาว", body: okBody });
  const tOver = await tool("kb_create_article", { title: "QC T1 เกิน", body: "ก".repeat(1501) });
  const tMax = await tool("kb_create_article", { title: "QC T1 พอดี", body: "ก".repeat(1500) });
  const tTel = [await tool("kb_create_article", { title: "QC T1 เบอร์", body: "ติดต่อคุณสมชาย โทร 081-234-5678" }), await tool("kb_create_article", { title: "ส่งที่ somchai@example.com", body: "x" }), await tool("kb_create_article", { title: "QC T1 หมวด", body: "x", category: "0812345678" })];
  chk("T1c", "เพิ่มบทความ: เกิน 1,500 ตัวอักษร = ปฏิเสธบอกให้แยก · พอดี 1,500 = เสนอได้ · ข้อมูลติดต่อในหัวข้อ/เนื้อหา/หมวด = ปฏิเสธ (แบบเดียวกับแก้บทความ)", /แยกเป็นหลายบทความ/.test(tOver.error ?? "") && !tOver.proposalId && !!tMax.proposalId && tTel.every((x) => !!x.error && !x.proposalId), "ปฏิเสธ", JSON.stringify([tOver, tMax.proposalId, tTel]).slice(0, 400));
  const tLongRow = await P.aiProposal.findUnique({ where: { id: tLong.proposalId }, select: { summary: true } });
  chk("T1d", "คำตอบถึงโมเดล = หัวสั้นบรรทัดเดียว (≤200) · ข้อเสนอเก็บสรุปเต็ม", tLong.summary === 'เพิ่มบทความ "QC T1 ยาว" เข้าคลังความรู้' && tLongRow?.summary.includes(cardText(okBody)) /* ORACLE-EDIT (H2-R2 M1): เนื้อหาจากผู้เรียกครบทุกตัวอักษร แต่การขึ้นบรรทัดแสดงเป็น " ⏎ " (กันปลอมบรรทัดของเซิร์ฟเวอร์) ◂ */, "หัวสั้น", JSON.stringify(tLong).slice(0, 300), "MAJOR");
  const artT = await P.kbArticle.findFirst({ where: { tenantId: tid, title: "QC LC2 ปกติ" }, select: { id: true } });
  const tUpd = await tool("kb_update_article", { articleId: artT.id, body: `${para(1)}\n${para(2)}\nQC-UPD-END` });
  const ibT = (await (await R.inbox.GET(req(owner, "GET", undefined, `http://qc.invalid/api/mobile/secretary/inbox?tenantId=${tid}&take=100`))).json()) as Any;
  const rowT = (id: string) => (ibT.items ?? []).find((x: Any) => x.id === id) as Any;
  const fullT = async (id: string) => ((await (await R.full.GET(req(owner, "GET"), p(id))).json()) as Any).proposal?.summary as string;
  chk("T1a", "เพิ่มบทความ (สั้น): สรุปมีเนื้อหา + หมวด · เกิน 2 บรรทัด = ต้องอ่านเต็ม (กติการูปข้อความ)", /เนื้อหาสั้น QC/.test(rowT(tShort.proposalId)?.summary ?? "") && /หมวด: ทั่วไป/.test(rowT(tShort.proposalId)?.summary ?? "") && rowT(tShort.proposalId)?.requiresFullView === true, "body", JSON.stringify(rowT(tShort.proposalId)).slice(0, 300));
  chk("T1b", "เพิ่ม/แก้บทความ (ยาว): requiresFullView=true · หน้าอ่านเต็มมีเนื้อหาจนจบ · อนุมัติแบบไม่อ่าน = ปฏิเสธ", rowT(tLong.proposalId)?.requiresFullView === true && (await fullT(tLong.proposalId)).includes("QC-END-OF-TEXT") && rowT(tUpd.proposalId)?.requiresFullView === true && (await fullT(tUpd.proposalId)).includes("QC-UPD-END") && ((await (await R.approve.POST(req(owner, "POST", {}), p(tLong.proposalId))).json()) as Any).needsFullView === true, "full view", JSON.stringify([rowT(tLong.proposalId), rowT(tUpd.proposalId)]).slice(0, 300));

  await resetRate();
  // ═══ รอบแก้ 22 ธ.ค. (2) · ลบห้องของผู้ช่วยภายนอก = ปิดรายการที่รออยู่ ═══
  const gDel = await mkGrant("del");
  const delRooms = [gDel.conv, liveKeyConv];
  const delP: Any[] = [], delPl: Any[] = [];
  for (const c of delRooms) {
    delP.push(await mk(c, "kb_create_article", "QC ก่อนลบห้อง", { title: "QC ก่อนลบห้อง", body: "x" }));
    delPl.push(await mkPlan(c, "QC แผนก่อนลบห้อง", [{ kind: "kb_create_article", summary: "QC", payload: { title: "QC ก่อนลบห้อง", body: "x" } }]));
  }
  await P.aiConversation.create({ data: { id: `u~${owner.id}~${TAG}od`, tenantId: tid, title: "QC ห้องปกติที่ลบ" } });
  const pOwnDel = await mk(`u~${owner.id}~${TAG}od`, "kb_create_article", "QC", { title: "QC ลบห้องปกติ", body: "x" });
  const delRes: number[] = [];
  for (const c of [...delRooms, `u~${owner.id}~${TAG}od`]) { const r = await R.conv.DELETE(req(owner, "DELETE"), p(c)); await r.text().catch(() => ""); delRes.push(r.status); }
  const delA = [] as Any[];
  for (const x of delP) delA.push(await (await R.approve.POST(req(owner, "POST", { seenFull: true }), p(x.id))).json());
  for (const x of delPl) delA.push(await (await R.planApprove.POST(req(owner, "POST", { seenFull: true }), p(x.id))).json());
  const delSt = [...(await Promise.all(delP.map((x) => status(x.id)))), ...(await Promise.all(delPl.map((x) => planStatus(x.id))))];
  chk("DR1", "ลบห้องของแอป OAuth/ห้องคีย์: ข้อเสนอ + แผนที่รออยู่ → REJECTED · อนุมัติไม่ได้ · ไม่มีบทความเกิด · ห้องปกติไม่เปลี่ยนพฤติกรรม (ยัง PENDING)", delRes.every((x) => x === 200) && delSt.every((x) => x === "REJECTED") && delA.every((x) => x.ok === false) && (await P.kbArticle.count({ where: { tenantId: tid, title: "QC ก่อนลบห้อง" } })) === 0 && (await status(pOwnDel.id)) === "PENDING", "REJECTED×4", JSON.stringify({ delRes, delSt, delA }).slice(0, 400));

  // ═══ รอบแก้ 21 ธ.ค. (e) · แผนหมดอายุ ═══
  const planOld = await P.aiPlan.create({ data: { tenantId: tid, conversationId: ownConv, title: "QC แผนหมดอายุ", stepsJson: stepsOf([{ kind: "kb_create_article", summary: "QC", payload: { title: "QC หมดอายุ", body: "x" } }]), hasDestructive: false, expiresAt: new Date(Date.now() - 60_000) } });
  const e1 = (await (await R.planApprove.POST(req(owner, "POST", {}), p(planOld.id))).json()) as Any;
  chk("E1", "แผนหมดอายุ: อนุมัติ ({}) ไม่ตอบ needsFullView · ok:false · แผนเป็น EXPIRED", e1.ok === false && !e1.needsFullView && (await planStatus(planOld.id)) === "EXPIRED", "EXPIRED", JSON.stringify(e1).slice(0, 200), "MAJOR");
  const pOldLong = await P.aiProposal.create({ data: { tenantId: tid, conversationId: ownConv, kind: "kb_create_article", summary: longSummary, payload: { title: "QC หมดอายุ", body: "x" }, risk: "NORMAL", expiresAt: new Date(Date.now() - 60_000) } });
  const e2 = (await (await R.approve.POST(req(owner, "POST", {}), p(pOldLong.id))).json()) as Any;
  chk("E2", "ข้อเสนอยาวที่หมดอายุ: อนุมัติ ({}) ไม่ตอบ needsFullView · ok:false · เป็น EXPIRED", e2.ok === false && !e2.needsFullView && (await status(pOldLong.id)) === "EXPIRED", "EXPIRED", JSON.stringify(e2).slice(0, 200), "MAJOR");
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
