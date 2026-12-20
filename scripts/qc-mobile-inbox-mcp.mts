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
//   C1  (บันทึกข้อเท็จจริง ไม่ตัดสิน) เจ้าของส่งข้อความเข้าห้องของคีย์ผ่าน /api/mobile/chat/send ได้ไหม (SHARK_AI_MOCK)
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
  legacy: (await import("../src/app/api/mobile/proposals/route.ts" as string)) as Any,
  send: (await import("../src/app/api/mobile/chat/send/route.ts" as string)) as Any,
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
const userIds: string[] = [];
try {
  const t = await P.tenant.create({ data: { name: TAG, slug: TAG } });
  tid = t.id;
  const mkUser = async (key: string, role: string) => {
    const u = await P.user.create({ data: { email: `${TAG}-${key}@qc.invalid`, name: key } });
    userIds.push(u.id);
    await P.membership.create({ data: { userId: u.id, tenantId: tid, role, unitAccess: ["*"], permissions: role === "STAFF" ? { "ai.chat.send": true } : {}, acceptedAt: new Date() } });
    return { id: u.id, token: (await auth.issueMobileToken(u.id)).token };
  };
  const owner = await mkUser("owner", "OWNER");
  const staff = await mkUser("staff", "STAFF");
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

  const req = (who: { token: string }, method: string, body?: unknown, url = "http://qc.invalid/api/mobile/x") =>
    new Request(url, {
      method,
      headers: { authorization: `Bearer ${who.token}`, "x-tenant-id": tid, "content-type": "application/json" },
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
  chk("G1", "แอปรุ่นเก่า ({} และ {confirm2x}) + ข้อความยาว = ok:false + needsFullView + ข้อความไทยอ่านได้ · ยัง PENDING · ไม่ลงมือ", a0.ok === false && a0.needsFullView === true && /อ่านให้ครบ/.test(a0.note ?? "") && a1.ok === false && a1.needsFullView === true && st1 === "PENDING" && kb0 === 0, "refused", JSON.stringify({ a0, st1, kb0 }).slice(0, 300));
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

  // ═══ C · ส่งข้อความเข้าห้องของคีย์ (ข้อเท็จจริงสำหรับรายงาน) ═══
  const msgs0 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: keyConv } });
  let sendInfo = "";
  try {
    const sr = await R.send.POST(req(owner, "POST", { conversationId: keyConv, text: "QC ทดสอบส่งเข้าห้องของคีย์" }));
    sendInfo = `status=${sr.status} body=${(await sr.text()).replace(/\s+/g, " ").slice(0, 160)}`;
  } catch (e) {
    sendInfo = `threw ${(e as Error).message.slice(0, 120)}`;
  }
  const msgs1 = await P.aiMessage.count({ where: { tenantId: tid, conversationId: keyConv } });
  console.log(`  ℹ️ [C1] owner → /api/mobile/chat/send into key conversation: ${sendInfo} · messages in key room ${msgs0} → ${msgs1}`);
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
      await P.$executeRawUnsafe(`delete from "ChatRateBucket" where key like $1 or key like $2 or key like $3`, `%${tid}%`, `%${userIds[0] ?? "-"}%`, `%${userIds[1] ?? "-"}%`).catch(() => 0);
    }
    if (userIds.length) {
      await P.session.deleteMany({ where: { userId: { in: userIds } } });
      await P.user.deleteMany({ where: { id: { in: userIds } } });
    }
    if (tid) await P.tenant.deleteMany({ where: { id: tid } });
    const left =
      (tid ? (await P.aiProposal.count({ where: { tenantId: tid } })) + (await P.aiConversation.count({ where: { tenantId: tid } })) + (await P.membership.count({ where: { tenantId: tid } })) + (await P.tenant.count({ where: { id: tid } })) : 0) +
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
