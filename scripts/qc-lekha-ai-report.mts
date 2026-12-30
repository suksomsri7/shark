// QC — ใบ W09 (ส่วนเซิร์ฟเวอร์) "แจ้งปัญหาจาก Lekha AI" บนระบบแจ้งปัญหาเดิม (รหัส LAI-9.x) — เขียนก่อนสร้าง
//   LAI-9.1  เปิดเรื่องพร้อมข้อมูลประกอบ (จอ · ระบบ · ชิ้น · รุ่นแอป · เวลา) ต่อท้ายข้อความแรก · ทีมงานเห็น
//   LAI-9.2  🔴 คำถาม/บทสนทนาไม่ถูกแนบเอง (เจ้าของร้านเห็นเรื่องของพนักงาน) — แนบเฉพาะที่ผู้แจ้งเลือกส่งเอง · ดูตัวอย่างก่อนส่งได้
//   LAI-9.3  ข้อมูลที่ผู้แจ้งไม่มีสิทธิ์เห็น/ของร้านอื่น = ตัดทิ้งเงียบ · ข้อมูลส่วนบุคคลในข้อความแนบถูกปิด · จองานบุคคลไม่แนบคำสั่ง
//   LAI-9.4  กันแจ้งซ้ำกับเรื่องที่ยังเปิดของคนเดิม (พร้อมกัน/ยิงซ้ำ/เพิ่มรายละเอียด/ปิดแล้วแจ้งใหม่)
//   LAI-9.5  ร้านอื่น/คนอื่นมองไม่เห็น · เรื่องเดียวกันของคนละคน = คนละเรื่อง
//   LAI-9.6  ของเดิมไม่เปลี่ยน: ไม่ส่งข้อมูลประกอบ = คำตอบ/พฤติกรรมเดิม
//   LAI-9.7  ร่างจาก "ทำไม่ได้": เฉพาะเหตุระบบทำไม่ได้/ล้มซ้ำ · ร่างไม่มีเนื้อคำสั่ง · ไม่เขียนฐาน
// ไม่มีเครือข่ายออก · รัน: studio-run.sh --vps qc qc-lekha-ai-report
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
delete process.env.LEKHA_OWN_AI;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const { fault, clearFault, installPgFault } = (await import("./lib/qc-pg-fault.mts" as string)) as Any;
installPgFault();
const netCalls: string[] = [];
globalThis.fetch = (async (i: Any) => { netCalls.push(String(i?.url ?? i)); return new Response("blocked by qc", { status: 503 }); }) as typeof fetch;

const cks: { id: string; ok: boolean }[] = [];
const J = (v: unknown) => JSON.stringify(v);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => { cks.push({ id, ok: !!ok }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : J(act) ?? "").slice(0, 700)}`}`); };
const group = async (id: string, title: string, run: () => Promise<void>) => { console.log(`\n── ${id} · ${title} ──`); try { await run(); } catch (e) { chk(`${id}.throw`, "กลุ่มนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e)); } };

const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const support: Any = await import("@/lib/support/service");
const platform: Any = await import("@/lib/platform/support");
const auth: Any = await import("@/lib/mobile/auth");
const report: Any = await import("@/lib/ai/lekha/report" as string).catch((e) => { console.log("  (ยังไม่มี report.ts)", String(e).slice(0, 120)); return null; });
const rCases: Any = await import("@/app/api/mobile/secretary/support/cases/route" as string);
const rCase: Any = await import("@/app/api/mobile/secretary/support/cases/[id]/route" as string);
const rPrev: Any = await import("@/app/api/mobile/secretary/support/cases/preview/route" as string).catch(() => null);

const RUN = Date.now().toString(36);
const uid = (n: string) => `qclai9-${n}-${RUN}`;
const U = { owner: uid("owner"), staff: uid("staff"), s2: uid("s2"), other: uid("other") };
const T: string[] = [];
try {
  const mkT = async (n: string) => { const t = await prisma.tenant.create({ data: { name: `QC แจ้งปัญหา ${n}`, slug: `qc-lai9-${n}-${RUN}`, status: "ACTIVE" } }); T.push(t.id); return t.id; };
  const tA = await mkT("a"), tB = await mkT("b");
  for (const id of Object.values(U)) await prisma.user.create({ data: { id, email: `${id}@example.com`, name: id } });
  const mem = (tenantId: string, userId: string, role: string) => prisma.membership.create({ data: { tenantId, userId, role: role as Any, unitAccess: role === "OWNER" ? ["*"] : [], permissions: {} as Any, acceptedAt: new Date() } });
  await mem(tA, U.owner, "OWNER"); await mem(tA, U.staff, "STAFF"); await mem(tA, U.s2, "STAFF"); await mem(tB, U.other, "OWNER");
  const sysA = await prisma.appSystem.create({ data: { tenantId: tA, type: "KANBAN", name: "บอร์ดลับของสมชาย" } as Any });
  const hrA = await prisma.appSystem.create({ data: { tenantId: tA, type: "HR", name: "บุคคล" } as Any });
  const sysB = await prisma.appSystem.create({ data: { tenantId: tB, type: "KANBAN", name: "บอร์ดร้านอื่น" } as Any });
  const board = await prisma.kanbanBoard.create({ data: { tenantId: tA, systemId: sysA.id, name: "บอร์ดปิด", visibility: "PRIVATE" } as Any });
  const col = await prisma.kanbanColumn.create({ data: { tenantId: tA, systemId: sysA.id, boardId: board.id, name: "ทำ" } as Any });
  const card = await prisma.kanbanCard.create({ data: { tenantId: tA, systemId: sysA.id, boardId: board.id, columnId: col.id, title: "คุณลับสุดยอด" } as Any });
  const hdr = async (u: string, t: string) => ({ authorization: `Bearer ${(await auth.issueMobileToken(u)).token}`, "x-tenant-id": t, "content-type": "application/json" });
  const H = { staff: await hdr(U.staff, tA), owner: await hdr(U.owner, tA), s2: await hdr(U.s2, tA), other: await hdr(U.other, tB) };
  const js = async (r: Response) => ({ status: r.status, j: (await r.json().catch(() => ({}))) as Any });
  const post = async (h: Record<string, string>, body: unknown, r: Any = rCases, path = "cases") => js(await r.POST(new Request(`http://qc.local/api/mobile/secretary/support/${path}`, { method: "POST", headers: h, body: J(body) })));
  const list = async (h: Record<string, string>) => (await js(await rCases.GET(new Request("http://qc.local/x", { headers: h })))).j.items as Any[];
  const msgs = (caseId: string) => prisma.supportMessage.findMany({ where: { caseId }, orderBy: { createdAt: "asc" } });
  const nCases = (t: string) => prisma.supportCase.count({ where: { tenantId: t } });
  await prisma.chatRateBucket.deleteMany({ where: { key: { startsWith: `sec:support:${tA}` } } }).catch(() => {});

  const APP = { version: "2.0.0", build: "60", platform: "ios", locale: "th" };
  const SCREEN = { route: "(app)/kanban/c/cmabc123def456ghi789", system: "KANBAN", systemId: sysA.id };

  let first = "";
  await group("LAI-9.1", "เปิดเรื่องพร้อมข้อมูลประกอบ", async () => {
    const r = await post(H.staff, { subject: "กดบันทึกแล้วไม่ขึ้น", body: "กดบันทึกแล้วไม่ขึ้น\nลองสองครั้ง", category: "bug", context: { screen: SCREEN, app: APP } });
    first = String(r.j.id ?? "");
    const c = first ? await prisma.supportCase.findUnique({ where: { id: first } }) : null;
    const m = first ? (await msgs(first))[0]?.body ?? "" : "";
    chk("LAI-9.1a", "ตอบ 200 เลขเรื่อง duplicate=false · source APP · หมวด bug · ผู้แจ้งถูกคน", r.status === 200 && r.j.duplicate === false && r.j.caseNo === 1 && c?.source === "APP" && c.category === "bug" && c.openedByUserId === U.staff, [r, c]);
    chk("LAI-9.1b", "ข้อความแรก = ที่ผู้ใช้พิมพ์ + จอ/ระบบ/รุ่นแอป/เวลาไทย (รหัสในที่อยู่จอถูกแทนด้วย [id])", m.startsWith("กดบันทึกแล้วไม่ขึ้น\nลองสองครั้ง\n") && m.includes("kanban/c/[id]") && m.includes("KANBAN") && m.includes("2.0.0") && m.includes("60") && m.includes("ios") && /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(m) && !m.includes("cmabc123"), m);
    chk("LAI-9.1c", "ไม่มีชื่อระบบที่ร้านตั้ง (อาจเป็นชื่อคน) ในข้อมูลประกอบ", m && !m.includes("สมชาย"), m);
    const pl = (await platform.listAllCases()).find((x: Any) => x.id === first);
    chk("LAI-9.1d", "ทีมงานเห็นเรื่องนี้ในรายการหลังบ้าน", !!pl, pl);
    const d = await js(await rCase.GET(new Request("http://qc.local/x", { headers: H.staff }), { params: Promise.resolve({ id: first }) }));
    chk("LAI-9.1e", "ผู้แจ้งเปิดเรื่องอ่านได้ทางเส้นเดิม", d.status === 200 && J(d.j).includes("2.0.0"), d);
  });

  const SECRET_Q = "เงินเดือนผมทำไมน้อยจัง";
  await group("LAI-9.2", "คำสั่งไม่ถูกแนบเอง", async () => {
    const n0 = await nCases(tA);
    const bad = await Promise.all([{ command: SECRET_Q }, { screen: { ...SCREEN, title: SECRET_Q } }, { messages: [SECRET_Q] }, { shared: { command: SECRET_Q } }, { shared: { command: SECRET_Q, chosenByUser: false } }, { roomId: "x" }].map((ctx) => post(H.staff, { subject: "ทดสอบ", body: "ทดสอบ", context: { app: APP, ...ctx } })));
    chk("LAI-9.2a", "ส่งคำสั่ง/ชื่อหน้า/บทสนทนามาในข้อมูลประกอบโดยไม่มีเครื่องหมายว่าผู้ใช้เลือก = 400 ไม่เปิดเรื่อง", bad.every((r) => r.status === 400) && (await nCases(tA)) === n0, bad.map((r) => r.status));
    const rm = await post(H.staff, { subject: "ทดสอบ", body: "ทดสอบ", roomId: "r1", context: { app: APP } });
    chk("LAI-9.2e", "ส่งข้อมูลประกอบพร้อมผูกห้องเลขาเดิม = 400 (ทางนั้นบันทึกชุดฝึก)", rm.status === 400 && (await nCases(tA)) === n0, rm);
    const c = await prisma.aiConversation.create({ data: { tenantId: tA, title: "x" } as Any });
    await prisma.aiMessage.create({ data: { tenantId: tA, conversationId: c.id, role: "USER", content: SECRET_Q, authorUserId: U.staff } });
    await post(H.staff, { subject: "ปุ่มหาย", body: "ปุ่มหาย", context: { screen: SCREEN, app: APP } });
    const all = await prisma.supportMessage.findMany({ where: { tenantId: tA } });
    chk("LAI-9.2b", "มีบทสนทนาเดิมอยู่ในร้าน: เรื่องแจ้งปัญหาไม่มีเนื้อคำถามนั้นเลย", all.length > 0 && !J(all).includes("เงินเดือนผม"), all.map((x) => x.body));
    const pv = rPrev ? await post(H.staff, { context: { screen: SCREEN, app: APP, shared: { chosenByUser: true, command: "ย้ายการ์ดของ 081-234-5678 ไปเสร็จ" } } }, rPrev, "cases/preview") : null;
    const n1 = await nCases(tA);
    chk("LAI-9.2c", "ดูตัวอย่างก่อนส่ง: ได้บรรทัดที่จะแนบ (ปิดเบอร์แล้ว) ไม่เปิดเรื่อง", pv?.status === 200 && Array.isArray(pv.j.lines) && J(pv.j.lines).includes("ย้ายการ์ดของ") && !J(pv.j.lines).includes("5678 ไป") && !J(pv.j.lines).includes("234") && (await nCases(tA)) === n1, pv);
    const r = await post(H.staff, { subject: "ย้ายการ์ดไม่ได้", body: "ย้ายการ์ดไม่ได้", context: { screen: SCREEN, app: APP, shared: { chosenByUser: true, command: "ย้ายการ์ดของ 081-234-5678 a@b.com ไปเสร็จ" } } });
    const m = r.j.id ? (await msgs(r.j.id))[0]!.body : "";
    chk("LAI-9.2d", "ตัวคุมบวก: ผู้ใช้เลือกแนบ = มีคำสั่ง (เบอร์/อีเมลถูกปิด) พร้อมป้ายว่าผู้แจ้งเลือกแนบ", m.includes("ย้ายการ์ดของ") && m.includes("ผู้แจ้งเลือกแนบ") && !/234|5678|a@b\.com/.test(m), m);
  });

  await group("LAI-9.3", "สิทธิ์ + ข้อมูลส่วนบุคคล", async () => {
    const bodyOf = async (h: Record<string, string>, context: Any, s: string) => { const r = await post(h, { subject: s, body: s, context }); return r.j.id ? (await msgs(r.j.id))[0]!.body : `ไม่สำเร็จ ${J(r)}`; };
    const x1 = await bodyOf(H.staff, { screen: { system: "KANBAN", systemId: sysB.id }, app: APP }, "ระบบร้านอื่น");
    chk("LAI-9.3a", "systemId ของร้านอื่น = ตัดทิ้ง เปิดเรื่องได้ตามปกติ", x1.startsWith("ระบบร้านอื่น") && x1.includes("2.0.0") && !x1.includes(sysB.id) && !x1.includes("KANBAN"), x1);
    const ent = { type: "KANBAN_CARD", id: card.id };
    const x2 = await bodyOf(H.staff, { screen: { ...SCREEN, entity: ent }, app: APP }, "ชิ้นที่ไม่มีสิทธิ์");
    const x3 = await bodyOf(H.owner, { screen: { ...SCREEN, entity: ent }, app: APP }, "ชิ้นที่มีสิทธิ์");
    chk("LAI-9.3b", "ชิ้นที่พนักงานไม่มีสิทธิ์เห็น (การ์ดบอร์ดปิด) = ไม่แนบ · เจ้าของ = แนบชนิด+รหัส ไม่มีชื่อการ์ด", x2.startsWith("ชิ้น") && !x2.includes(card.id) && x3.includes(card.id) && x3.includes("KANBAN_CARD") && !(x2 + x3).includes("ลับสุดยอด"), [x2, x3]);
    const x4 = await bodyOf(H.staff, { screen: { route: "(app)/customers/0812345678", system: "คุณสมหญิง 0899999999" }, app: APP }, "ที่อยู่จอมีเบอร์");
    chk("LAI-9.3c", "ที่อยู่จอ/ชื่อระบบที่มีเบอร์หรือชื่อคน = ไม่หลุดเข้าเรื่อง", !/0812345678|0899999999|สมหญิง/.test(x4), x4);
    const x5 = await bodyOf(H.staff, { screen: { system: "HR", systemId: hrA.id }, app: APP, shared: { chosenByUser: true, command: "เงินเดือนสมชาย 35000 ไม่ถูก" } }, "จองานบุคคล");
    chk("LAI-9.3d", "จองานบุคคล: ไม่แนบคำสั่งแม้เลือก (กติกาเดียวกับทางแจ้งของ AI ภายนอก) และบอกว่าไม่แนบ", !/สมชาย|35000/.test(x5) && x5.includes("งานบุคคล"), x5);
    const x5b = await bodyOf(H.staff, { screen: { system: "HR" }, app: APP, shared: { chosenByUser: true, command: "เงินเดือนสมชาย 35000 ไม่ถูก" } }, "ระบบบุคคลไม่มีรหัส");
    const x5c = await bodyOf(H.staff, { screen: { system: "KANBAN", systemId: sysB.id, entity: { type: "STAFF", id: "ไม่มีจริง" } }, app: APP, shared: { chosenByUser: true, command: "เงินเดือนสมชาย 35000 ไม่ถูก" } }, "ชิ้นพนักงานอ่านไม่ได้");
    chk("LAI-9.3h", "🔴 แอปบอกว่าเป็นงานบุคคลแต่ตรวจกับฐานไม่ได้ (ไม่มีรหัสระบบ/ชิ้นอ่านไม่ได้) = ยังไม่แนบคำสั่ง", [x5b, x5c].every((b) => b.includes("ข้อมูลประกอบ") && !/สมชาย|35000/.test(b)), [x5b, x5c]);
    const x5d = await bodyOf(H.staff, { screen: { route: "(app)/hr?tab=pay" }, app: APP, shared: { chosenByUser: true, command: "เงินเดือนสมชาย 35000 ไม่ถูก" } }, "ที่อยู่จอมีตัวกรอง");
    chk("LAI-9.3j", "ที่อยู่จองานบุคคลที่มี ? หรือ # ต่อท้าย = ยังถือเป็นงานบุคคล", x5d.includes("ข้อมูลประกอบ") && !/สมชาย|35000/.test(x5d), x5d);
    fault.absent = ["LekhaAiTask"]; const x5e = await bodyOf(H.staff, { app: APP, shared: { chosenByUser: true, taskId: "t123" } }, "แจ้งปัญหาก่อนมีตาราง"); clearFault();
    chk("LAI-9.3k", "ยังไม่มีตารางแถวงาน: แจ้งปัญหาพร้อมรหัสงานยังสำเร็จ (แค่ไม่แนบรหัส)", x5e.startsWith("แจ้งปัญหาก่อนมีตาราง") && !x5e.includes("t123"), x5e);
    const x4b = await bodyOf(H.staff, { screen: { route: "(app)/customers/somchai", system: "somying" }, app: APP }, "ชื่อเป็นอักษรอังกฤษ");
    chk("LAI-9.3i", "ชื่อคนเป็นอักษรอังกฤษในที่อยู่จอ/ชื่อระบบ = ไม่หลุด · ชื่อจอที่รู้จักยังอยู่", x4b.includes("customers/[id]") && !/somchai|somying/i.test(x4b), x4b);
    const badApp = await post(H.staff, { subject: "x", body: "x", context: { app: { version: "2.0<script>", platform: "ios" } } });
    const badPlat = await post(H.staff, { subject: "x", body: "x", context: { app: { version: "2.0", platform: "คุณเอ" } } });
    chk("LAI-9.3e", "รุ่นแอป/แพลตฟอร์มรูปผิด = 400", badApp.status === 400 && badPlat.status === 400, [badApp.status, badPlat.status]);
    // รหัสงาน: ต้องเป็นงานของผู้แจ้งเอง
    const conv = await prisma.aiConversation.create({ data: { tenantId: tA, title: "w" } as Any });
    const room = await prisma.aiRoom.create({ data: { tenantId: tA, conversationId: conv.id, startedById: U.s2, title: "ของ s2" } });
    const job = await prisma.aiRoomJob.create({ data: { tenantId: tA, roomId: room.id, messageId: `m-${RUN}`, authorUserId: U.s2 } });
    const x6 = await bodyOf(H.staff, { app: APP, shared: { chosenByUser: true, taskId: job.id } }, "รหัสงานคนอื่น");
    const x7 = await bodyOf(H.s2, { app: APP, shared: { chosenByUser: true, taskId: job.id } }, "รหัสงานตัวเอง");
    chk("LAI-9.3f", "รหัสงานของคนอื่น = ตัดทิ้ง · ของตัวเอง = แนบ", !x6.includes(job.id) && x7.includes(job.id), [x6, x7]);
    const mine = await P.lekhaAiTask.create({ data: { tenantId: tA, userId: U.staff, commandText: SECRET_Q } });
    const x8 = await bodyOf(H.staff, { app: APP, shared: { chosenByUser: true, taskId: mine.id } }, "งานเลขาตัวเอง");
    const x9 = await bodyOf(H.s2, { app: APP, shared: { chosenByUser: true, taskId: mine.id } }, "งานเลขาคนอื่น");
    chk("LAI-9.3g", "รหัสแถวงาน Lekha AI ของตัวเอง = แนบแค่รหัส ไม่มีคำสั่ง · ของคนอื่น = ตัดทิ้ง", x8.includes(mine.id) && !x8.includes(SECRET_Q) && !x9.includes(mine.id), [x8, x9]);
  });

  await group("LAI-9.4", "กันแจ้งซ้ำ", async () => {
    await prisma.chatRateBucket.deleteMany({ where: { key: { startsWith: `sec:support:${tA}` } } }).catch(() => {});
    const B = { subject: "พิมพ์ใบเสร็จไม่ออก", body: "พิมพ์ใบเสร็จไม่ออก", category: "bug", context: { screen: SCREEN, app: APP } };
    const n0 = await nCases(tA);
    const par = await Promise.all([1, 2, 3, 4].map(() => post(H.staff, B)));
    const ids = new Set(par.map((r) => r.j.id));
    chk("LAI-9.4a", "ส่งเรื่องเดียวกันพร้อมกัน 4 ครั้ง = 1 เรื่อง 1 ข้อความ · duplicate=false หนึ่งครั้ง", par.every((r) => r.status === 200) && ids.size === 1 && (await nCases(tA)) === n0 + 1 && (await msgs([...ids][0]!)).length === 1 && par.filter((r) => r.j.duplicate === false).length === 1, par.map((r) => [r.status, r.j]));
    const id = [...ids][0]!;
    const again = await post(H.staff, { ...B, subject: "  พิมพ์ใบเสร็จ   ไม่ออก " });
    chk("LAI-9.4b", "ส่งซ้ำทีหลัง = เรื่องเดิม ไม่เพิ่มข้อความ (หัวเรื่องต่างแค่ช่องว่าง)", again.j.id === id && again.j.duplicate === true && (await msgs(id)).length === 1, again);
    const more = await post(H.staff, { ...B, body: "พิมพ์ใบเสร็จไม่ออก\nลองเครื่องพิมพ์อีกตัวแล้ว" });
    chk("LAI-9.4c", "หัวเรื่องเดิม รายละเอียดใหม่ = ต่อเข้าเรื่องเดิม ไม่หาย", more.j.id === id && more.j.duplicate === true && (await msgs(id)).length === 2 && (await msgs(id))[1]!.body.includes("อีกตัวแล้ว"), more);
    await prisma.supportCase.update({ where: { id }, data: { stage: "AWAITING_CONFIRM", status: "PENDING" } });
    const still = await post(H.staff, B);
    const c2 = await prisma.supportCase.findUnique({ where: { id } });
    chk("LAI-9.4d", 'แจ้งซ้ำตอน "แก้แล้ว รอยืนยัน" = ยังไม่หาย ⇒ กลับขั้นกำลังแก้ไขในเรื่องเดิม', still.j.id === id && c2?.stage === "FIXING" && c2.status === "OPEN", [still, c2?.stage]);
    await support.setResolvedByShop({ tenantId: tA }, U.staff, "STAFF", id);
    const fresh = await post(H.staff, B);
    chk("LAI-9.4e", "เรื่องเดิมปิดแล้ว แจ้งอีก = เรื่องใหม่", fresh.status === 200 && fresh.j.id !== id && fresh.j.duplicate === false, fresh);
    const otherScreen = await post(H.staff, { ...B, context: { screen: { route: "(app)/crm" }, app: APP } });
    chk("LAI-9.4f", "หัวเรื่องเดียวกันแต่คนละจอ = คนละเรื่อง", otherScreen.j.id !== fresh.j.id && otherScreen.j.duplicate === false, otherScreen);
    const newer = await post(H.staff, { ...B, context: { screen: SCREEN, app: { ...APP, version: "2.0.1" } } });
    chk("LAI-9.4g", "ต่างแค่รุ่นแอป = ยังนับเป็นเรื่องเดิม", newer.j.id === fresh.j.id && newer.j.duplicate === true, newer);
  });

  await group("LAI-9.5", "คนอื่น/ร้านอื่นมองไม่เห็น", async () => {
    await prisma.chatRateBucket.deleteMany({ where: { key: { startsWith: "sec:support:" } } }).catch(() => {});
    const B = { subject: "จอดำ", body: "จอดำ", context: { screen: { route: "(app)/crm" }, app: APP } };
    const a = await post(H.staff, B), b = await post(H.s2, B), c = await post(H.other, B);
    chk("LAI-9.5a", "เรื่องเดียวกันของคนละคน/คนละร้าน = คนละเรื่อง ไม่บอกว่ามีคนแจ้งแล้ว", new Set([a.j.id, b.j.id, c.j.id]).size === 3 && [a, b, c].every((r) => r.j.duplicate === false), [a, b, c]);
    const [ls, l2, lo, lx] = [await list(H.staff), await list(H.s2), await list(H.owner), await list(H.other)];
    const has = (l: Any[], id: string) => l.some((x) => x.id === id);
    chk("LAI-9.5b", "พนักงานเห็นเฉพาะของตัวเอง · เจ้าของเห็นทั้งร้าน (เดิม) · ร้านอื่นไม่เห็น", has(ls, a.j.id) && !has(ls, b.j.id) && !has(l2, a.j.id) && has(lo, a.j.id) && has(lo, b.j.id) && !has(lo, c.j.id) && !has(lx, a.j.id) && has(lx, c.j.id), [ls.length, l2.length, lo.length, lx.length]);
    const peek = await js(await rCase.GET(new Request("http://qc.local/x", { headers: H.s2 }), { params: Promise.resolve({ id: a.j.id }) }));
    const peekB = await js(await rCase.GET(new Request("http://qc.local/x", { headers: H.other }), { params: Promise.resolve({ id: a.j.id }) }));
    chk("LAI-9.5c", "เปิดเรื่องของคนอื่น/ร้านอื่นด้วยรหัส = 404", peek.status === 404 && peekB.status === 404, [peek.status, peekB.status]);
  });

  await group("LAI-9.6", "ของเดิมไม่เปลี่ยน", async () => {
    await prisma.chatRateBucket.deleteMany({ where: { key: { startsWith: "sec:support:" } } }).catch(() => {});
    const B = { subject: "เรื่องแบบเดิม", body: "เรื่องแบบเดิม\nรายละเอียด 0812345678" };
    const [a, b] = [await post(H.staff, B), await post(H.staff, B)];
    const ma = await msgs(a.j.id);
    chk("LAI-9.6a", "ไม่ส่ง context: คำตอบมีแค่ id/caseNo/caseNoText · ส่งสองครั้ง = สองเรื่อง · ข้อความตรงที่พิมพ์ทุกตัว", J(Object.keys(a.j).sort()) === J(["caseNo", "caseNoText", "id"]) && a.j.id !== b.j.id && ma.length === 1 && ma[0]!.body === B.body && !a.j.id.startsWith("lkr_"), [a, b, ma]);
    const bad = await post(H.staff, { ...B, id: "ปลอม" });
    const bad2 = await post(H.staff, { ...B, appendix: "ปลอม" });
    chk("LAI-9.6b", "ส่ง id/appendix เองจากแอป = 400", bad.status === 400 && bad2.status === 400, [bad.status, bad2.status]);
  });

  await group("LAI-9.7", "ร่างจากทำไม่ได้", async () => {
    const n0 = await nCases(tA);
    const D = report?.draftFromCannotDo;
    const base = { command: "โอนเงินให้คุณสมชาย 081-234-5678", screen: SCREEN };
    const no = ["not_allowed", "system_not_enabled", "whatever", undefined].map((cause) => D?.({ ...base, cause }));
    chk("LAI-9.7a", "ไม่มีสิทธิ์/ร้านไม่ได้เปิดระบบ/เหตุไม่รู้จัก = ไม่มีร่าง", typeof D === "function" && no.every((x) => x === null), no);
    const u = D?.({ ...base, cause: "unsupported" }), f = D?.({ ...base, cause: "tool_failed", failedTool: "kanban_move_card" }), hr = D?.({ ...base, cause: "tool_failed", failedTool: "hr_payslips_get" });
    chk("LAI-9.7b", "ทำไม่ได้ = หมวดขอฟีเจอร์ · เครื่องมือล้มซ้ำ = หมวดบั๊ก พร้อมชื่อเครื่องมือ", u?.category === "feature" && f?.category === "bug" && J(f).includes("kanban_move_card") && u.subject && u.body && u.subject.length <= 120, [u, f]);
    const auto = (d: Any) => J({ s: d?.subject, b: d?.body, c: d?.context });
    chk("LAI-9.7c", "🔴 หัวเรื่อง/เนื้อ/ข้อมูลประกอบของร่างไม่มีคำสั่ง — คำสั่งอยู่ในช่องเลือกแนบแยก ปิดเบอร์แล้ว", [u, f].every((d) => d && !/โอนเงิน|สมชาย|234/.test(auto(d)) && d.optional?.command?.includes("โอนเงิน") && !/234/.test(d.optional.command)), [u, f]);
    chk("LAI-9.7d", "เครื่องมืองานบุคคลที่เป็นเรื่องส่วนตัว = ไม่เสนอแนบคำสั่ง", hr && hr.optional?.command === null, hr);
    const sent = await post(H.staff, { subject: u?.subject, body: u?.body, category: u?.category, context: { ...u?.context, app: APP } });
    const sent2 = await post(H.staff, { subject: u?.subject, body: u?.body, category: u?.category, context: { ...u?.context, app: APP, shared: { chosenByUser: true, command: u?.optional?.command } } });
    chk("LAI-9.7e", "ร่างไม่เขียนฐาน · ส่งร่างผ่านเส้นเปิดเรื่องได้ทั้งแนบและไม่แนบคำสั่ง (คนละคำสั่ง = คนละเรื่อง)", sent.status === 200 && sent2.status === 200 && sent.j.id !== sent2.j.id && (await nCases(tA)) === n0 + 2, [sent, sent2]);
  });
  chk("LAI-9.9", "ไม่มีแถวชุดฝึกเดิม (AiFeedback/AiTrainingSample) จากการแจ้งปัญหา", (await P.aiFeedback.count({ where: { tenantId: { in: T } } })) === 0 && (await P.aiTrainingSample.count({ where: { tenantId: { in: T } } })) === 0);
  chk("LAI-9.8", "ไม่มีการเรียกเครือข่าย (ไม่มีโมเดล ไม่มี push จริง)", netCalls.length === 0, netCalls);
} catch (e) {
  chk("LAI-9.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  const d = async (f: () => Promise<unknown>) => { try { await f(); } catch { /* */ } };
  for (const m of ["supportStageEvent", "supportMessage", "supportCase", "aiRoomJob", "aiRoom", "aiMessage", "aiConversation", "aiFeedback", "lekhaAiTask", "kanbanCard", "kanbanColumn", "kanbanBoard", "appSystem", "opsEvent", "membership"]) await d(() => P[m].deleteMany({ where: { tenantId: { in: T } } }));
  await d(() => prisma.user.deleteMany({ where: { id: { in: Object.values(U) } } }));
  try { await prisma.tenant.deleteMany({ where: { id: { in: T } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 200)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W09 แจ้งปัญหา =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
