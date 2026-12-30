// QC — ใบ W06 "แถวงาน · ประวัติ · ความยินยอม · ลบตามคำขอ · อายุเก็บ" (รหัส LAI-6.x) — เขียนก่อนรันครั้งแรก
//   LAI-6.1 บันทึก/กันส่งซ้ำ/ไม่เก็บชื่อ · LAI-6.2 แยกคน แยกร้าน เจ้าของไม่เห็นข้อความ · LAI-6.3 หยุด/จบ/ตัดสิน ไม่เขียนทับ
//   LAI-6.4 ความยินยอมปิดเป็นค่าเริ่มต้น · LAI-6.5 ลบ (เจ้าตัว · ลูกค้า · ลบบัญชี) · LAI-6.6 อายุ 180 วัน · LAI-6.7 ไม่แตะที่เก็บชุดฝึกเดิม + ส่งออกข้อมูลร้านไม่มีข้อความพนักงาน
// ต้องมีตารางใหม่บนฐาน QC + prisma client รุ่นใหม่ · รัน: studio-run.sh qc qc-lekha-ai-tasks (ไม่ใส่ --vps)
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
process.env.SHARK_AI_COLLECT = "1"; // เปิดที่เก็บชุดฝึกเดิมไว้ เพื่อพิสูจน์ว่าทางใหม่ไม่ใช้มัน
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
globalThis.fetch = (async () => new Response("blocked by qc", { status: 503 })) as typeof fetch;
const cks: { id: string; ok: boolean }[] = [];
const J = (v: unknown) => JSON.stringify(v);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => { cks.push({ id, ok: !!ok }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : J(act) ?? "").slice(0, 700)}`}`); };
const group = async (id: string, title: string, run: () => Promise<void>) => { console.log(`\n── ${id} · ${title} ──`); try { await run(); } catch (e) { chk(`${id}.throw`, "กลุ่มนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e)); } };
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const T: Any = await import("@/lib/ai/lekha/tasks" as string);
const C: Any = await import("@/lib/ai/lekha/consent" as string);
const pdpa: Any = await import("@/lib/platform/pdpa");
const RUN = Date.now().toString(36);
const uid = (n: string) => `qclai6-${n}-${RUN}`;
const U = { owner: uid("owner"), mgr: uid("mgr"), a: uid("a"), b: uid("b"), x: uid("x") };
const tids: string[] = [];
const fails = async (f: () => Promise<unknown>) => { try { await f(); return false; } catch { return true; } };
try {
  const mkT = async (n: string) => { const t = await prisma.tenant.create({ data: { name: `QC งาน ${n}`, slug: `qc-lai6-${n}-${RUN}`, status: "ACTIVE" } }); tids.push(t.id); return t.id; };
  const t1 = await mkT("1"), t2 = await mkT("2");
  for (const id of Object.values(U)) await prisma.user.create({ data: { id, email: `${id}@example.com`, name: id } });
  const act = (tenantId: string, userId: string, role: string) => ({ kind: "member", tenantId, userId, membership: { role, unitAccess: ["*"], permissions: {} } }) as Any;
  const owner = act(t1, U.owner, "OWNER"), mgr = act(t1, U.mgr, "MANAGER"), a = act(t1, U.a, "STAFF"), b = act(t1, U.b, "STAFF"), x = act(t2, U.x, "OWNER");
  /** คนเดียวกันแต่อยู่อีกร้าน */
  const a2 = act(t2, U.a, "OWNER");
  const row = (id: string) => P.lekhaAiTask.findUnique({ where: { id } });
  const Q = "ทำไมเงินเดือนผมน้อย";

  let t = "";
  await group("LAI-6.1", "บันทึกคำสั่ง", async () => {
    const r = await T.startTask(a, { command: `  ${Q}  `, clientMessageId: "m1", source: "SUGGEST", screen: { route: "(app)/kanban/c/cmabc123xyz", system: "kanban" }, focus: [{ type: "KANBAN_CARD", id: "c1", label: "คุณสมหญิง" }, { type: "ชื่อคน", id: "x" }], app: { version: "2.0.0", platform: "ios" } });
    t = r.id;
    const w = await row(t);
    chk("LAI-6.1a", "เก็บครบ: คน ร้าน คำสั่ง ที่มา รูปแบบจอ ชิ้น (ชนิด+รหัส) รุ่นแอป · สถานะ QUEUED", r.created === true && w.tenantId === t1 && w.userId === U.a && w.commandText === Q && w.source === "SUGGEST" && J(w.screen) === J({ route: "kanban/c/[id]", system: "KANBAN" }) && J(w.focus) === J([{ id: "c1", type: "KANBAN_CARD" }]).replace('{"id":"c1","type":"KANBAN_CARD"}', J(w.focus[0])) && w.focus.length === 1 && w.focus[0].id === "c1" && w.appVersion === "2.0.0" && w.status === "QUEUED", w);
    chk("LAI-6.1b", "ชื่อที่แอปส่งติดมากับชิ้นไม่ถูกเก็บ", !J(w).includes("สมหญิง") && !J(w).includes("ชื่อคน"), w.focus);
    const again = await T.startTask(a, { command: "อีกข้อความ", clientMessageId: "m1" });
    const par = await Promise.all([1, 2, 3, 4].map(() => T.startTask(a, { command: "พร้อมกัน", clientMessageId: "m2" })));
    chk("LAI-6.1c", "ส่งซ้ำ/พร้อมกันด้วยรหัสเดิม = แถวเดิม", again.id === t && again.created === false && new Set(par.map((p) => p.id)).size === 1 && par.filter((p) => p.created).length === 1, par);
    const other = [await T.startTask(b, { command: "ของบี", clientMessageId: "m1" }), await T.startTask(a2, { command: "ร้านสอง", clientMessageId: "m1" })];
    chk("LAI-6.1d", "รหัสเดียวกันของคนอื่น/ร้านอื่น = คนละแถว ไม่เห็นแถวเดิม", other.every((o) => o.created && o.id !== t), other);
    chk("LAI-6.1e", "คำสั่งว่าง/ยาวเกิน/รหัสกันซ้ำเพี้ยน = ปฏิเสธ", (await fails(() => T.startTask(a, { command: "  " }))) && (await fails(() => T.startTask(a, { command: "ก".repeat(4001) }))) && (await fails(() => T.startTask(a, { command: "x", clientMessageId: "a b" }))));
  });

  let work = "", prop = "";
  await group("LAI-6.2", "ใครเห็นอะไร", async () => {
    await T.finishTask(a, t, { kind: "ANSWER", answer: "เงินเดือนของคุณ 9,999" });
    const conv = await prisma.aiConversation.create({ data: { tenantId: t1, title: "x" } as Any });
    const mkP = (tenantId: string, summary: string, conversationId = conv.id) => prisma.aiProposal.create({ data: { tenantId, conversationId, kind: "kanban_create_card", summary, payload: {}, expiresAt: new Date(Date.now() + 3600_000) } });
    const p = await mkP(t1, "สร้างการ์ด โทรหาลูกค้า"); prop = p.id;
    const pX = await mkP(t2, "ข้อเสนอร้านสอง");
    const s = await T.startTask(a, { command: "สร้างการ์ดให้หน่อย ความลับของเอ", screen: { route: "secret_screen", system: "KANBAN" } }); work = s.id;
    await T.finishTask(a, work, { kind: "PROPOSAL", answer: "เสนอแล้ว คำตอบลับ", proposalIds: [p.id, pX.id], systems: ["kanban"], usage: { tier: "mid", model: "claude-x", tokensIn: 10, tokensOut: 5, costMicroUsd: 120, rounds: 2 } });
    const mine = await T.myTasks(a), bs = await T.myTasks(b), ow = await T.myTasks(owner), xs = await T.myTasks(x), a2s = await T.myTasks(a2);
    chk("LAI-6.2a", "คนสั่งเห็นของตัวเองครบทั้งคำสั่งและคำตอบ", mine.length === 3 && mine.some((m: Any) => m.commandText === Q && m.answerText?.includes("9,999")), mine.length);
    chk("LAI-6.2b", "🔴 คนอื่นในร้าน · เจ้าของ · ร้านอื่น ไม่เห็นผ่านทางประวัติ (รวมคนเดียวกันที่อยู่อีกร้าน)", bs.length === 1 && ow.length === 0 && xs.length === 0 && a2s.length === 1 && !J([bs, ow, xs, a2s]).includes("เงินเดือน"), [bs.length, ow.length, xs.length, a2s.length]);
    const one = await Promise.all([b, owner, mgr, x, a2].map((z) => T.myTask(z, t)));
    chk("LAI-6.2c", "เปิดด้วยรหัสตรง = ไม่พบสำหรับทุกคนที่ไม่ใช่คนสั่ง (รวมเจ้าของ) · คนสั่งเปิดได้", one.every((o) => o === null) && (await T.myTask(a, t))?.id === t, one);
    const sw = await T.shopWork(owner);
    chk("LAI-6.2d", "เจ้าของเห็นงานที่เสนอ: ใคร เสนออะไร สถานะ", sw?.length === 1 && sw[0].id === work && sw[0].userId === U.a && sw[0].proposals[0]?.summary.includes("โทรหาลูกค้า"), sw);
    chk("LAI-6.2e", "🔴 เจ้าของไม่เห็นข้อความคำสั่ง คำตอบ จอ และไม่เห็นว่ามีคำถามเฉย ๆ", sw && !/ความลับของเอ|คำตอบลับ|secret_screen|เงินเดือน/.test(J(sw)) && !("commandText" in sw[0]) && !sw.some((r: Any) => r.id === t), sw);
    chk("LAI-6.2f", "ข้อเสนอของร้านอื่นที่อ้างมาไม่ถูกผูก", (await row(work)).proposalIds.length === 1, (await row(work)).proposalIds);
    chk("LAI-6.2g", "ผู้จัดการ/พนักงานเรียกดูงานทั้งร้าน = null · เจ้าของร้านสองไม่เห็นงานร้านหนึ่ง", (await T.shopWork(mgr)) === null && (await T.shopWork(a)) === null && (await T.shopWork(x))?.length === 0);
    const w = await row(work);
    chk("LAI-6.2h", "ต้นทุนลงแถว (รุ่น ระดับ รอบ token เงิน)", w.costMicroUsd === 120 && w.model === "claude-x" && w.tier === "mid" && w.rounds === 2 && w.tokensIn === 10, w);
    const p1 = await T.myTasks(a, { take: 1 }), p2 = await T.myTasks(a, { take: 5, before: p1[0].id });
    chk("LAI-6.2i", "แบ่งหน้าไม่ซ้ำไม่ขาด · ใช้รหัสของคนอื่นเป็นหลักหน้า = ว่าง", p1.length === 1 && p2.length === 2 && !p2.some((q: Any) => q.id === p1[0].id) && (await T.myTasks(b, { before: t })).length === 0, [p1.length, p2.length]);
  });

  await group("LAI-6.3", "สถานะไม่ถูกเขียนทับ", async () => {
    const s = await T.startTask(a, { command: "งานที่จะหยุด" });
    const st = await T.markStep(a, s.id, "กำลังค้นการ์ด", "kanban_list_cards");
    const others = [await T.cancelTask(b, s.id), await T.cancelTask(owner, s.id), await T.cancelTask(a2, s.id), await T.markStep(b, s.id, "แทรก"), await T.finishTask(b, s.id, { kind: "ANSWER", answer: "แทรก" })];
    chk("LAI-6.3a", "คนอื่น/ร้านอื่นหยุดหรือเขียนผลแทนไม่ได้", st === true && others.every((o) => o === false) && (await row(s.id)).status === "RUNNING" && J((await row(s.id)).tools) === J(["kanban_list_cards"]), others);
    const c = await T.cancelTask(a, s.id);
    const late = await T.finishTask(a, s.id, { kind: "ANSWER", answer: "มาช้า", usage: { costMicroUsd: 77 } });
    const w = await row(s.id);
    chk("LAI-6.3b", "หยุดแล้วผลที่มาช้าไม่เขียนทับ · ขั้นถัดไปรู้ว่าต้องเลิก · ต้นทุนที่จ่ายแล้วยังลง", c === true && late === false && w.status === "CANCELLED" && w.answerText === null && w.costMicroUsd === 77 && (await T.markStep(a, s.id, "ต่อ")) === false && (await T.cancelTask(a, s.id)) === false, w);
    const d = await Promise.all([T.recordDecision(owner, work, "CONFIRMED"), T.recordDecision(a, work, "CANCELLED")]);
    chk("LAI-6.3c", "ตัดสินพร้อมกัน = สำเร็จครั้งเดียว · งานที่ไม่มีข้อเสนอ/ร้านอื่น = false", d.filter(Boolean).length === 1 && (await T.recordDecision(owner, t, "CONFIRMED")) === false && (await T.recordDecision(x, work, "CONFIRMED")) === false && !!(await row(work)).decidedById, d);
  });

  await group("LAI-6.4", "ความยินยอม", async () => {
    chk("LAI-6.4a", "ค่าเริ่มต้น = ไม่ยินยอม · แถวงานจด false · ไม่มีแถวให้ใช้ฝึก", (await C.trainingConsentOf(t1)).granted === false && (await row(t)).trainingConsent === false && (await C.trainingTaskIds(t1)).length === 0);
    chk("LAI-6.4b", "พนักงาน/ผู้จัดการตั้งไม่ได้", (await fails(() => C.setTrainingConsent(a, true, "v1"))) && (await fails(() => C.setTrainingConsent(mgr, true, "v1"))) && (await P.lekhaAiConsent.count({ where: { tenantId: t1 } })) === 0);
    await C.setTrainingConsent(owner, true, "v1"); await C.setTrainingConsent(owner, true, "v1");
    const s1 = await T.startTask(a, { command: "หลังยินยอม", screen: { system: "KANBAN" } }); await T.finishTask(a, s1.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    const hr = await T.startTask(a, { command: "งานบุคคล" }); await T.finishTask(a, hr.id, { kind: "ANSWER", answer: "ok", systems: ["HR"] });
    const hr2 = await T.startTask(a, { command: "จอบุคคล", screen: { system: "HR" } }); await T.finishTask(a, hr2.id, { kind: "ANSWER", answer: "ok" });
    const cam = await T.startTask(a, { command: "จากกล้อง", source: "CAMERA", fileCount: 1 }); await T.finishTask(a, cam.id, { kind: "ANSWER", answer: "ok" });
    const got = await C.trainingTaskIds(t1);
    chk("LAI-6.4c", "ยินยอมแล้ว: ใช้ได้เฉพาะแถวหลังยินยอม ไม่รวมงานบุคคลและไฟล์ · แถวก่อนยินยอมไม่ถูกนับย้อน · ร้านอื่นยังปิด", J(got) === J([s1.id]) && (await C.trainingConsentOf(t2)).granted === false && (await row(s1.id)).consentVersion === "v1", got);
    await C.setTrainingConsent(owner, false, "v1");
    const hist = await P.lekhaAiConsent.findMany({ where: { tenantId: t1 }, orderBy: { createdAt: "asc" } });
    chk("LAI-6.4d", "ถอนแล้ว = ไม่มีแถวให้ใช้ทันที · ประวัติครบ 2 แถว (สั่งซ้ำไม่เพิ่ม) + AuditLog", (await C.trainingTaskIds(t1)).length === 0 && J(hist.map((h: Any) => h.granted)) === J([true, false]) && hist[0].byUserId === U.owner && (await prisma.auditLog.count({ where: { tenantId: t1, action: "lekha_ai.training_consent.set" } })) === 2, hist);
  });

  await group("LAI-6.5", "ลบ", async () => {
    const n0 = await T.wipeMyTasks(b, [t, work]);
    chk("LAI-6.5a", "ลบของคนอื่นไม่ได้", n0 === 0 && (await row(t)).commandText === Q, n0);
    const n1 = await T.wipeMyTasks(a, [t]); const w = await row(t);
    chk("LAI-6.5b", "ลบของตัวเอง: คำสั่ง/คำตอบ/ชิ้นหาย แถวสรุปคงอยู่", n1 === 1 && w.commandText === null && w.answerText === null && J(w.focus) === "[]" && w.wipedAt && w.resultKind === "ANSWER", w);
    const NAME = "คุณสมหญิง ใจดี", PH = "0812345678";
    const s = await T.startTask(a, { command: `โทรหา ${NAME} ${PH}` }); await T.finishTask(a, s.id, { kind: "ASK", answer: `หมายถึง ${NAME} ไหม`, askOptions: [NAME, 'อีกคน "ชื่อ"'] });
    const sx = await T.startTask(x, { command: `โทรหา ${NAME}` });
    const c = await prisma.$transaction((tx) => T.maskLekhaTaskTextInTx(tx, t1, [NAME, PH, "กข"], "[ลบแล้ว]"));
    const m = await row(s.id);
    chk("LAI-6.5c", "ลบข้อมูลลูกค้าตามคำขอ: คำถูกแทนในคำสั่ง/คำตอบ ตัวเลือกล้าง · ร้านอื่นไม่ถูกแตะ", Number(c) >= 1 && !/สมหญิง|0812345678/.test(J(m)) && m.commandText === "โทรหา [ลบแล้ว] [ลบแล้ว]" && m.askOptions === null && (await row(sx.id)).commandText.includes(NAME), [c, m]);
    const n = await T.wipeTasksOfUser(U.a);
    chk("LAI-6.5d", "ลบบัญชี: ข้อความของคนนี้ทุกร้านถูกล้าง คนอื่นไม่ถูกแตะ", n > 0 && (await P.lekhaAiTask.count({ where: { userId: U.a, OR: [{ commandText: { not: null } }, { answerText: { not: null } }] } })) === 0 && (await P.lekhaAiTask.count({ where: { userId: U.b, commandText: { not: null } } })) === 1, n);
    const del = readFileSync(join(ROOT, "src/lib/platform/account-deletion.ts"), "utf8");
    chk("LAI-6.5e", "ทางลบบัญชีจริงเรียกตัวล้างนี้", /wipeTasksOfUser\(userId\)/.test(del));
  });

  await group("LAI-6.6", "อายุเก็บ 180 วัน", async () => {
    const now = new Date();
    const mk = async (days: number) => { const s = await T.startTask(b, { command: `อายุ ${days}` }); await P.lekhaAiTask.update({ where: { id: s.id }, data: { createdAt: new Date(now.getTime() - days * 86_400_000) } }); return s.id; };
    const old = [await mk(181), await mk(200), await mk(400)], young = await mk(179);
    const n = await T.sweepTaskTexts(now, { tenantId: t1, batch: 2 });
    const again = await T.sweepTaskTexts(now, { tenantId: t1, batch: 2 });
    chk("LAI-6.6a", "เกิน 180 วันล้างครบแม้ทำทีละชุด · ยังไม่ถึงไม่แตะ · รันซ้ำ = 0", n === 3 && again === 0 && (await Promise.all(old.map(row))).every((r: Any) => r.commandText === null && r.wipedAt) && (await row(young)).commandText === "อายุ 179", [n, again]);
  });

  await group("LAI-6.7", "ไม่แตะที่เก็บชุดฝึกเดิม", async () => {
    chk("LAI-6.7a", "ใช้งานมาทั้งชุด (เปิดค่าตั้งเก็บชุดฝึกเดิมไว้): ตารางฝึก/บทเรียนเดิมไม่มีแถวของร้านนี้", (await P.aiTrainingSample.count({ where: { tenantId: { in: tids } } })) === 0 && (await P.aiLesson.count({ where: { tenantId: { in: tids } } })) === 0 && (await P.aiFeedback.count({ where: { tenantId: { in: tids } } })) === 0);
    const dir = join(ROOT, "src/lib/ai/lekha");
    const scan = (f: string, s: string) => f !== "consent.ts" && (/(from|import\()\s*["'][^"']*(\/dataset|\/learn|ai\/feedback|\.\/feedback)["']/.test(s) || /\b(recordSample|recordOutcome|recordFeedback)\b/.test(s));
    const bad = readdirSync(dir).filter((f) => f.endsWith(".ts") && scan(f, readFileSync(join(dir, f), "utf8")));
    chk("LAI-6.7b", "โค้ดใต้ lekha/ ไม่ import dataset.ts/learn.ts/feedback.ts (ยกเว้นตัวตรวจความยินยอม consent.ts)", bad.length === 0, bad);
    const probes = [`import { recordSample } from "../dataset";`, `await import("@/lib/ai/secretary/learn")`, `import { recordOutcome as r } from "x";`, `import x from "@/lib/ai/feedback";`];
    chk("LAI-6.7c", "ตัวคุมบวก: ตัวสแกนจับได้ครบ", probes.every((p) => scan("tasks.ts", p)), probes.map((p) => scan("tasks.ts", p)));
    const cons = readFileSync(join(dir, "consent.ts"), "utf8");
    chk("LAI-6.7d", "consent.ts วันนี้ก็ยังไม่เรียกที่เก็บเดิม", !/from "[^"]*(dataset|learn)"|import\(/.test(cons));
    await T.startTask(b, { command: "คำถามลับก่อนส่งออก" });
    const dump = String(await pdpa.exportTenantData(t1));
    chk("LAI-6.7e", "🔴 ส่งออกข้อมูลร้านโดยเจ้าของ: ไม่มีข้อความที่พนักงานถาม · ตัวคุมบวก: มีตารางความยินยอม", !dump.includes("คำถามลับก่อนส่งออก") && dump.includes("LekhaAiConsent"), dump.length);
  });
} catch (e) {
  chk("LAI-6.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  for (const m of ["lekhaAiTask", "lekhaAiConsent", "aiProposal", "aiConversation", "auditLog", "opsEvent"]) { try { await P[m].deleteMany({ where: { tenantId: { in: tids } } }); } catch { /* */ } }
  try { await prisma.user.deleteMany({ where: { id: { in: Object.values(U) } } }); } catch { /* */ }
  try { await prisma.tenant.deleteMany({ where: { id: { in: tids } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 200)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W06 แถวงาน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
