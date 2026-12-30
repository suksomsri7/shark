// QC — ใบ W06 "แถวงาน · ประวัติ · ความยินยอม · ลบตามคำขอ · อายุเก็บ" (รหัส LAI-6.x) — เขียนก่อนรันครั้งแรก
//   LAI-6.1 บันทึก/กันส่งซ้ำ/ไม่เก็บชื่อ · LAI-6.2 แยกคน แยกร้าน เจ้าของไม่เห็นข้อความ · LAI-6.3 หยุด/จบ/ตัดสิน ไม่เขียนทับ
//   LAI-6.4 ความยินยอมปิดเป็นค่าเริ่มต้น · LAI-6.5 ลบ (เจ้าตัว · ลูกค้า · ลบบัญชี) · LAI-6.6 อายุ 180 วัน · LAI-6.7 ไม่แตะที่เก็บชุดฝึกเดิม + ส่งออกข้อมูลร้านไม่มีข้อความพนักงาน
// ต้องมีตารางใหม่บนฐาน QC + prisma client รุ่นใหม่ · รัน: studio-run.sh qc qc-lekha-ai-tasks (ไม่ใส่ --vps)
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import ts from "typescript";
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
const { fault, clearFault, installPgFault } = (await import("./lib/qc-pg-fault.mts" as string)) as Any;
installPgFault();
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const T: Any = await import("@/lib/ai/lekha/tasks" as string);
const C: Any = await import("@/lib/ai/lekha/consent" as string);
const pdpa: Any = await import("@/lib/platform/pdpa");
const del: Any = await import("@/lib/platform/account-deletion");
const crmPriv: Any = await import("@/lib/modules/crm/privacy");
const RUN = Date.now().toString(36);
const uid = (n: string) => `qclai6-${n}-${RUN}`;
const U = { owner: uid("owner"), mgr: uid("mgr"), a: uid("a"), b: uid("b"), x: uid("x"), d: uid("d"), e: uid("e"), e2: uid("e2"), f: uid("f"), f2: uid("f2"), g: uid("g"), h: uid("h") };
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
    const s1 = await T.startTask(a, { command: "หลังยินยอม", screen: { route: "kanban", system: "KANBAN" } }); await T.finishTask(a, s1.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    const hr = await T.startTask(a, { command: "งานบุคคล" }); await T.finishTask(a, hr.id, { kind: "ANSWER", answer: "ok", systems: ["HR"] });
    const hr2 = await T.startTask(a, { command: "จอบุคคล", screen: { system: "HR" } }); await T.finishTask(a, hr2.id, { kind: "ANSWER", answer: "ok" });
    const cam = await T.startTask(a, { command: "จากกล้อง", source: "CAMERA", fileCount: 1 }); await T.finishTask(a, cam.id, { kind: "ANSWER", answer: "ok" });
    const got = await C.trainingTaskIds(t1);
    chk("LAI-6.4c", "ยินยอมแล้ว: ใช้ได้เฉพาะแถวหลังยินยอม ไม่รวมงานบุคคลและไฟล์ · แถวก่อนยินยอมไม่ถูกนับย้อน · ร้านอื่นยังปิด", J(got) === J([s1.id]) && (await C.trainingConsentOf(t2)).granted === false && (await row(s1.id)).consentVersion === "v1", got);
    await C.setTrainingConsent(owner, false, "v1");
    const hist = await P.lekhaAiConsent.findMany({ where: { tenantId: t1 }, orderBy: { createdAt: "asc" } });
    chk("LAI-6.4d", "ถอนแล้ว = ไม่มีแถวให้ใช้ทันที · ประวัติครบ 2 แถว (สั่งซ้ำไม่เพิ่ม) + AuditLog", (await C.trainingTaskIds(t1)).length === 0 && J(hist.map((h: Any) => h.granted)) === J([true, false]) && hist[0].byUserId === U.owner && (await prisma.auditLog.count({ where: { tenantId: t1, action: "lekha_ai.training_consent.set" } })) === 2, hist);
  });

  await group("LAI-6.8", "ความยินยอม: ฐานสะดุด · ยินยอมใหม่", async () => {
    const grants = () => P.lekhaAiConsent.count({ where: { tenantId: t1 } });
    await C.setTrainingConsent(owner, true, "v1");
    const scr = { route: "kanban/c/[id]", system: "KANBAN" };
    const old = await T.startTask(a, { command: "งานรอบยินยอมที่สอง", screen: scr }); await T.finishTask(a, old.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    const none = await T.startTask(a, { command: "ไม่รู้ว่าแตะระบบไหน", screen: scr }); await T.finishTask(a, none.id, { kind: "ANSWER", answer: "ok" });
    const g0 = await C.trainingTaskIds(t1);
    chk("LAI-6.8a", "ถอนแล้วยินยอมใหม่ = ใช้ได้เฉพาะงานหลังยินยอมรอบใหม่ · งานที่ไม่รู้ว่าแตะระบบไหนไม่ถูกใช้", J(g0) === J([old.id]), g0);
    const n0 = await grants();
    fault.fail = /SELECT[\s\S]*"LekhaAiConsent"/;
    const threw = await fails(() => C.setTrainingConsent(owner, false, "v1"));
    clearFault();
    chk("LAI-6.8b", "🔴 ถอนตอนอ่านฐานสะดุด: ต้องไม่ตอบว่าสำเร็จโดยไม่ได้เขียน", threw || ((await grants()) === n0 + 1 && !(await C.trainingConsentOf(t1)).granted), [threw, await grants(), n0]);
    const w = await C.setTrainingConsent(owner, false, "v1"); const n1 = await grants();
    const w2 = await C.setTrainingConsent(owner, false, "v1");
    chk("LAI-6.8c", "การถอนเขียนแถวเสมอ (แม้ปิดอยู่แล้ว) · งานเก่าทั้งร้านถูกปลดจากชุดฝึก", w.granted === false && w2.granted === false && (await grants()) === n1 + 1 && (await P.lekhaAiTask.count({ where: { tenantId: t1, trainingConsent: true } })) === 0, [n1, await grants()]);
    await C.setTrainingConsent(owner, true, "v1");
    chk("LAI-6.8d", "🔴 ยินยอมใหม่ด้วยข้อความรุ่นเดิม: งานก่อนถอนไม่กลับเข้ามา", (await C.trainingTaskIds(t1)).length === 0, await C.trainingTaskIds(t1));
    const v1 = await T.startTask(a, { command: "ใต้ข้อความ v1", screen: scr }); await T.finishTask(a, v1.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    await C.setTrainingConsent(owner, true, "v2");
    chk("LAI-6.8e", "เปลี่ยนเป็นข้อความรุ่นใหม่: งานใต้รุ่นเก่าไม่ถูกใช้", (await C.trainingTaskIds(t1)).length === 0);
    // งานที่เปิดคาบเกี่ยวกับการถอน (อ่านค่ายินยอมก่อนถอน เขียนแถวหลังถอน)
    const late = await P.lekhaAiTask.create({ data: { tenantId: t1, userId: U.a, commandText: "คาบเกี่ยว", trainingConsent: true, consentVersion: "v2", status: "DONE", systems: ["KANBAN"], screen: { route: "kanban", system: "KANBAN" }, createdAt: new Date(Date.now() - 60_000) } });
    chk("LAI-6.8f", "งานที่เกิดก่อนการยินยอมปัจจุบันไม่ถูกใช้แม้แถวจดว่ายินยอม", !(await C.trainingTaskIds(t1)).includes(late.id));
    const par = await Promise.allSettled([C.setTrainingConsent(owner, false, "v2"), C.setTrainingConsent(owner, true, "v2"), C.setTrainingConsent(owner, false, "v2")]);
    const rows = await P.lekhaAiConsent.findMany({ where: { tenantId: t1 }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    chk("LAI-6.8g", "ตั้งพร้อมกัน: ค่าปัจจุบัน = แถวล่าสุดแถวเดียว เวลาไม่ซ้ำ", par.every((p) => p.status === "fulfilled") && (await C.trainingConsentOf(t1)).granted === rows[0].granted && new Set(rows.map((r: Any) => r.createdAt.getTime())).size === rows.length, rows.map((r: Any) => [r.granted, r.createdAt]));
    await C.setTrainingConsent(owner, false, "v2");
    const wv = await C.setTrainingConsent(owner, false, "").catch((e: Any) => String(e)); const wv2 = await C.setTrainingConsent(owner, false, undefined).catch((e: Any) => String(e));
    chk("LAI-6.8h", "ถอนได้เสมอแม้ไม่มี/ผิดรูปรุ่นข้อความ · การให้ยังบังคับรูปรุ่น", wv.granted === false && wv2.granted === false && (await fails(() => C.setTrainingConsent(owner, true, ""))) && (await fails(() => C.setTrainingConsent(owner, true, "a b"))), [wv, wv2]);
  });

  await group("LAI-6.10", "ชุดฝึกใช้รายการอนุญาต — บริบทรูปจริงจากแอป (routeContext ใน lekaa/core.tsx)", async () => {
    await C.setTrainingConsent(owner, true, "v3");
    const mkRow = async (label: string, c: Any, systems: string[]) => { const s = await T.startTask(a, { command: label, screen: { route: c.route, system: c.system }, focus: [...(c.entity ? [c.entity] : []), ...(c.focus ?? [])] }); await T.finishTask(a, s.id, { kind: "ANSWER", answer: "ok", systems }); return s.id as string; };
    const K = ["KANBAN"];
    const no: [string, string][] = []; const add = async (l: string, c: Any, sy = K) => { no.push([l, await mkRow(l, c, sy)]); };
    await add("แชทลูกค้า", { route: "customers/[id]", entity: { type: "CHAT", id: "c1" } });
    await add("รายการแชทลูกค้า", { route: "customers" });
    await add("พนักงาน", { route: "secretary/staff/[membershipId]", entity: { type: "STAFF", id: "s1" } });
    await add("ปฏิทิน", { route: "secretary/calendar", entity: { type: "CAL_DAY", id: "2026-12-30" } });
    await add("ห้องทีม", { route: "secretary/team/[id]" });
    await add("จอที่ไม่รู้จัก", { route: "somethingnew/[id]" });
    await add("ไม่บอกจอ", {});
    await add("ระบบที่ไม่รู้จัก", { route: "kanban", system: "WEIRD" });
    await add("จองานแต่ชี้แชทลูกค้า", { route: "kanban/c/[id]", system: "KANBAN", focus: [{ type: "KANBAN_CARD", id: "k1" }, { type: "CHAT", id: "c1" }] });
    await add("จองานแต่ชี้ชนิดไม่รู้จัก", { route: "kanban/c/[id]", system: "KANBAN", focus: [{ type: "NEW_THING", id: "n1" }] });
    await add("เว็บของงานบุคคล", { route: "index", system: "HR" });
    await add("จองานแต่เครื่องมือแตะแชท", { route: "kanban", system: "KANBAN" }, ["KANBAN", "CHAT"]);
    await add("เครื่องมือแตะระบบไม่รู้จัก", { route: "kanban", system: "KANBAN" }, ["KANBAN", "NEWSYS"]);
    const yes = [await mkRow("การ์ดงาน", { route: "kanban/c/[id]", entity: { type: "KANBAN_CARD", id: "k1" } }, K), await mkRow("ดีล", { route: "crm/n/d/[id]", system: "CRM", entity: { type: "CRM_DEAL", id: "d1" } }, ["CRM"]), await mkRow("เว็บบัญชี", { route: "index", system: "ACCOUNT", entity: { type: "ACCOUNT_DOC", id: "a1" } }, ["ACCOUNT"])];
    const got = await C.trainingTaskIds(t1);
    const leak = no.filter(([, id]) => got.includes(id)).map(([l]) => l);
    chk("LAI-6.10a", "🔴 แชทลูกค้า พนักงาน ปฏิทิน ทีม งานบุคคล และทุกอย่างที่ไม่รู้จัก = ไม่เข้าชุดฝึก", leak.length === 0, leak);
    chk("LAI-6.10b", "ตัวคุมบวก: จอการ์ดงาน ดีล เว็บบัญชี = ใช้ได้", yes.every((id) => got.includes(id)), [yes, got]);
    chk("LAI-6.10c", "ขอจำนวนน้อย: แถวที่ใช้ไม่ได้ซึ่งใหม่กว่าไม่บังแถวที่ใช้ได้", (await C.trainingTaskIds(t1, 1)).length === 1);
    const kn = await T.startTask(a, { command: "ชนิดชิ้น", focus: [{ type: "KANBAN_CHECKLIST_ITEM", id: "x1" }, { type: "somchai", id: "x2" }, { type: "CRM_COMPANY", id: "x3" }] });
    chk("LAI-6.10d", "ชนิดชิ้นเก็บเฉพาะที่รู้จัก (รวมชื่อที่ฐานจองไว้)", J((await row(kn.id)).focus.map((f: Any) => f.type)) === J(["KANBAN_CHECKLIST_ITEM", "CRM_COMPANY"]), (await row(kn.id)).focus);
    await C.setTrainingConsent(owner, false, "v3");
  });

  await group("LAI-6.5", "ลบ", async () => {
    const n0 = await T.wipeMyTasks(b, [t, work]);
    chk("LAI-6.5a", "ลบของคนอื่นไม่ได้", n0 === 0 && (await row(t)).commandText === Q, n0);
    const n1 = await T.wipeMyTasks(a, [t]); const w = await row(t);
    chk("LAI-6.5b", "ลบของตัวเอง: คำสั่ง/คำตอบ/ชิ้นหาย แถวสรุปคงอยู่", n1 === 1 && w.commandText === null && w.answerText === null && J(w.focus) === "[]" && w.wipedAt && w.resultKind === "ANSWER", w);
    const NAME = "คุณสมหญิง ใจดี", PH = "0812345678";
    const s = await T.startTask(a, { command: `โทรหา ${NAME} ${PH}`, focus: [{ type: "CRM_CONTACT", id: "k1" }, { type: "CRM_CONTACT", id: PH }, { type: "CRM_CONTACT", id: "081-234-5678" }] });
    chk("LAI-6.5f", "รหัสที่เป็นรูปเบอร์โทรไม่ถูกเก็บเป็นรหัสชิ้น", (await row(s.id)).focus.length === 1, (await row(s.id)).focus); await T.finishTask(a, s.id, { kind: "ASK", answer: `หมายถึง ${NAME} ไหม`, askOptions: [NAME, 'อีกคน "ชื่อ"'] });
    await P.lekhaAiTask.update({ where: { id: s.id }, data: { step: `กำลังหา ${NAME}` } });
    const sx = await T.startTask(x, { command: `โทรหา ${NAME}` });
    const c = await prisma.$transaction((tx) => T.maskLekhaTaskTextInTx(tx, t1, [NAME, PH, "กข"], "[ลบแล้ว]"));
    const m = await row(s.id);
    chk("LAI-6.5c", "ลบข้อมูลลูกค้าตามคำขอ: คำถูกแทนในคำสั่ง/คำตอบ ตัวเลือกล้าง · ร้านอื่นไม่ถูกแตะ", Number(c) >= 1 && !/สมหญิง|0812345678/.test(J(m)) && m.commandText === "โทรหา [ลบแล้ว] [ลบแล้ว]" && m.askOptions === null && J(m.focus) === "[]" && m.step === null && (await row(sx.id)).commandText.includes(NAME), [c, m]);
    const wt = await T.startTask(a, { command: "ถามกลับค้างไว้" }); await T.finishTask(a, wt.id, { kind: "ASK", answer: "อันไหน" });
    await T.wipeMyTasks(a, [wt.id]); const wr = await row(wt.id);
    chk("LAI-6.5g", "ล้างงานที่รอคำตอบ = ปิดเป็น CANCELLED ไม่ค้างรอ · ขั้นที่ทำถูกล้าง", wr.status === "CANCELLED" && wr.finishedAt && wr.step === null && wr.commandText === null && (await row(t)).status === "DONE", wr);
    const n = await T.wipeTasksOfUser(U.a);
    chk("LAI-6.5d", "ลบบัญชี: ข้อความของคนนี้ทุกร้านถูกล้าง คนอื่นไม่ถูกแตะ", n > 0 && (await P.lekhaAiTask.count({ where: { userId: U.a, OR: [{ commandText: { not: null } }, { answerText: { not: null } }] } })) === 0 && (await P.lekhaAiTask.count({ where: { userId: U.b, commandText: { not: null } } })) === 1, n);
  });

  await group("LAI-6.9", "ทางลบตามกฎหมายทนได้ทั้งก่อนและหลังลงตาราง", async () => {
    const TABLES = ["LekhaAiTask", "LekhaAiConsent", "LekhaAiShop"];
    const mem = (tenantId: string, userId: string, role: string) => prisma.membership.create({ data: { tenantId, userId, role: role as Any, unitAccess: ["*"], permissions: {} as Any, acceptedAt: new Date() } });
    const [tD, tE, tF] = [await mkT("d"), await mkT("e"), await mkT("f")];
    await mem(tD, U.d, "OWNER"); await mem(tE, U.e, "OWNER"); await mem(tE, U.e2, "MANAGER"); await mem(tF, U.f, "OWNER"); await mem(tF, U.f2, "MANAGER");
    const dt = await T.startTask(act(tD, U.d, "OWNER"), { command: "ความลับของดี" });
    const ft = await T.startTask(act(tF, U.f, "OWNER"), { command: "ความลับของเอฟ" });
    const r1 = await del.deleteAccount(U.d);
    chk("LAI-6.9a", "ลบบัญชีจริง (ตารางมี): บัญชีหาย ร้านเข้าช่วงพักลบ ข้อความที่สั่งถูกล้าง", r1.ok === true && !(await prisma.user.findUnique({ where: { id: U.d } })) && (await prisma.tenant.findUnique({ where: { id: tD } }))?.status === "PENDING_DELETE" && (await row(dt.id)).commandText === null, r1);
    fault.absent = TABLES; fault.hits = 0;
    const r2 = await del.deleteAccount(U.e).catch((e: Any) => ({ ok: false, err: String(e?.message ?? e) })); const h2 = fault.hits; clearFault();
    chk("LAI-6.9b", "🔴 ลบบัญชีจริงตอนยังไม่มีตาราง = สำเร็จครบ (มอบร้านให้คนถัดไป)", r2.ok === true && h2 > 0 && !(await prisma.user.findUnique({ where: { id: U.e } })) && (await prisma.membership.findFirst({ where: { tenantId: tE, userId: U.e2 } }))?.role === "OWNER", [r2, h2]);
    fault.fail = /"LekhaAiTask"/;
    const r3 = await del.deleteAccount(U.f).catch((e: Any) => ({ threw: String(e?.message ?? e) })); clearFault();
    const [uF, mF, mF2, sF] = [await prisma.user.findUnique({ where: { id: U.f } }), await prisma.membership.findFirst({ where: { tenantId: tF, userId: U.f } }), await prisma.membership.findFirst({ where: { tenantId: tF, userId: U.f2 } }), await prisma.tenant.findUnique({ where: { id: tF } })];
    chk("LAI-6.9c", "🔴 ฐานล้มด้วยเหตุอื่น = ลบบัญชีไม่สำเร็จ และยังไม่มีอะไรเปลี่ยน (ไม่ค้างครึ่งทาง)", "threw" in r3 && !!uF && mF?.role === "OWNER" && mF2?.role === "MANAGER" && sF?.status === "ACTIVE" && (await row(ft.id)).commandText === "ความลับของเอฟ", [r3, mF?.role, mF2?.role, sF?.status]);
    const r4 = await del.deleteAccount(U.f);
    chk("LAI-6.9d", "ลองใหม่หลังฐานกลับมา = สำเร็จ ข้อความถูกล้าง", r4.ok === true && (await row(ft.id)).commandText === null, r4);

    // คำสั่งที่เกิดระหว่างลบบัญชี (หลังล้างรอบแรก ก่อนลบผู้ใช้)
    const tG = await mkT("g"); await mem(tG, U.g, "OWNER"); let mid = "";
    fault.before = { re: /DELETE FROM "public"\."User"/, run: async () => { mid = (await T.startTask(act(tG, U.g, "OWNER"), { command: "แทรกกลางทาง" })).id; } };
    const r5 = await del.deleteAccount(U.g); clearFault();
    chk("LAI-6.9k", "🔴 คำสั่งที่แทรกระหว่างลบบัญชี = ถูกล้างในรอบสอง", r5.ok === true && mid !== "" && (await row(mid)).commandText === null, [r5, mid]);
    const tH = await mkT("h"); await mem(tH, U.h, "OWNER"); const since = new Date();
    fault.before = { re: /DELETE FROM "public"\."User"/, run: async () => { fault.fail = /"LekhaAiTask"/; } };
    const r6 = await del.deleteAccount(U.h).catch((e: Any) => ({ ok: false, err: String(e) })); clearFault();
    chk("LAI-6.9l", "ล้างรอบสองล้ม = บัญชีลบสำเร็จแล้ว ไม่โยน แต่มีบันทึกเตือน", r6.ok === true && !(await prisma.user.findUnique({ where: { id: U.h } })) && (await prisma.opsEvent.count({ where: { source: "account-deletion", level: "WARN", createdAt: { gte: since } } })) >= 1, r6);

    // ตัวแยก "ไม่มีตาราง" กับ error จริงของ Prisma 7 + adapter
    const { isMissingTable } = (await import("@/lib/platform/missing-table")) as Any;
    const errOf = async (f: () => Promise<unknown>) => { try { await f(); return null; } catch (e) { return e; } };
    fault.absent = TABLES;
    const eOrm = await errOf(() => P.lekhaAiTask.count()), eRaw = await errOf(() => prisma.$queryRaw`SELECT 1 FROM "LekhaAiTask"`); clearFault();
    const eCol = await errOf(() => prisma.$queryRaw`SELECT "nope" FROM "LekhaAiTask"`), eRel = await errOf(() => prisma.$queryRaw`SELECT nope_fn()`);
    chk("LAI-6.9m", "ตัวแยกเหตุ: ไม่มีตารางทั้งทาง ORM และ SQL ตรง = ใช่ · คอลัมน์/ฟังก์ชันไม่มี และ error อื่น = ไม่ใช่", !!eOrm && !!eRaw && !!eCol && !!eRel && isMissingTable(eOrm) && isMissingTable(eRaw) && !isMissingTable(eCol) && !isMissingTable(eRel) && !isMissingTable(new Error("x")) && !isMissingTable(null), [(eOrm as Any)?.code, (eRaw as Any)?.code, (eRaw as Any)?.meta, (eCol as Any)?.code]);

    // ลบผู้ติดต่อ CRM จริง
    const sys = await prisma.appSystem.create({ data: { tenantId: t2, type: "CRM", name: "CRM" } as Any });
    const mkC = async (name: string, phone: string) => { const p = await P.party.create({ data: { tenantId: t2, name, phone } }); return P.crmContact.create({ data: { tenantId: t2, systemId: sys.id, name, firstName: name, phone, partyId: p.id } }); };
    const erase = (id: string) => crmPriv.eraseContact({ tenantId: t2, systemId: sys.id, actorUserId: null }, null, { contactId: id, confirm: true, reason: "ลูกค้าขอลบข้อมูล QC" }).catch((e: Any) => ({ err: String(e?.message ?? e) }));
    const c1 = await mkC("สมศรีคิวซีหนึ่ง", "0891110001"), c2 = await mkC("สมศรีคิวซีสอง", "0891110002"), c3 = await mkC("สมศรีคิวซีสาม", "0891110003");
    const mention = async (n: string) => (await T.startTask(x, { command: `โทรหา ${n}` })).id;
    const [m1, m2, m3] = [await mention("สมศรีคิวซีหนึ่ง"), await mention("สมศรีคิวซีสอง"), await mention("สมศรีคิวซีสาม")];
    const e1 = await erase(c1.id);
    chk("LAI-6.9e", "ลบผู้ติดต่อจริง (ตารางมี): ชื่อในแถวงานถูกปิด งานที่ไม่เกี่ยวไม่ถูกแตะ", e1.erased === true && !(await row(m1)).commandText.includes("สมศรีคิวซีหนึ่ง") && (await row(m2)).commandText.includes("สมศรีคิวซีสอง"), [e1, (await row(m1)).commandText]);
    const c4 = await mkC("สมศรีคิวซีสี่", "0891110004");
    const byId = (await T.startTask(x, { command: "โทรหาเขาหน่อย เรื่องส่วนตัว", focus: [{ type: "CRM_CONTACT", id: c4.id }] })).id, other = (await T.startTask(x, { command: "โทรหาอีกคน", focus: [{ type: "CRM_CONTACT", id: c2.id }] })).id;
    await T.finishTask(x, byId, { kind: "ASK", answer: "เบอร์ไหน", askOptions: ["มือถือ"] });
    const e4 = await erase(c4.id); const rw = await row(byId);
    chk("LAI-6.9n", "🔴 แถวที่ชี้ผู้ติดต่อคนนี้ด้วยรหัสโดยไม่มีชื่อในข้อความ = ล้างทั้งแถว ปิดงานที่ค้าง · แถวที่ชี้คนอื่นไม่ถูกแตะ", e4.erased === true && rw.commandText === null && rw.answerText === null && rw.askOptions === null && J(rw.focus) === "[]" && !!rw.wipedAt && rw.status === "CANCELLED" && rw.trainingConsent === false && (await row(other)).commandText === "โทรหาอีกคน", [e4, rw]);
    fault.absent = TABLES; fault.hits = 0; const e2 = await erase(c2.id); const h = fault.hits; clearFault();
    chk("LAI-6.9f", "🔴 ลบผู้ติดต่อจริงตอนยังไม่มีตาราง = สำเร็จ (ธุรกรรมไม่ถูกยกเลิก)", e2.erased === true && h > 0 && (await P.crmContact.findUnique({ where: { id: c2.id } })).phone === null, [e2, h]);
    fault.fail = /UPDATE\s+"LekhaAiTask"/; const e3 = await erase(c3.id); clearFault();
    chk("LAI-6.9g", "ฐานล้มด้วยเหตุอื่นระหว่างปิดคำ = การลบล้มทั้งก้อน (ไม่บอกว่าสำเร็จทั้งที่ข้อความค้าง)", !!e3.err && (await P.crmContact.findUnique({ where: { id: c3.id } })).phone === "0891110003" && (await row(m3)).commandText.includes("สมศรีคิวซีสาม"), e3);

    // ลบร้านจริง — เวลาสมมุติปี 1980 ⇒ กวาดเฉพาะร้านของข้อสอบนี้ (qc-acc-v2-shop-delete ใช้วันขอลบ 1 ม.ค. 2000 บนฐานเดียวกัน — ห้ามใช้วันตัดหลังปี 1999)
    const due = (id: string) => prisma.tenant.update({ where: { id }, data: { status: "PENDING_DELETE", deleteRequestedAt: new Date("1980-01-01T00:00:00Z") } });
    const sweep = () => pdpa.sweepPendingDeletes(new Date("1980-03-01T00:00:00Z"));
    const failedLogs = (id: string) => prisma.tenantDeletionLog.count({ where: { tenantId: id, event: "PURGE_FAILED" } });
    const tP = await mkT("p"), tP2 = await mkT("p2");
    await due(tP); fault.absent = TABLES; fault.hits = 0; await sweep(); const hp = fault.hits; clearFault();
    chk("LAI-6.9h", "🔴 ลบร้านตอนยังไม่มีตาราง = ร้านหายจริง ไม่มี PURGE_FAILED", hp > 0 && !(await prisma.tenant.findUnique({ where: { id: tP } })) && (await failedLogs(tP)) === 0, [hp, await failedLogs(tP)]);
    const keep = await T.startTask(act(tP2, U.b, "STAFF"), { command: "ต้องถูกลบ" });
    await due(tP2); fault.fail = /DELETE FROM[\s\S]*"LekhaAiTask"/; await sweep(); clearFault();
    chk("LAI-6.9i", "ตัวคุมบวก: ลบแถวงานไม่ได้ด้วยเหตุอื่น = PURGE_FAILED ร้านยังอยู่", (await failedLogs(tP2)) === 1 && !!(await prisma.tenant.findUnique({ where: { id: tP2 } })) && !!(await row(keep.id)), await failedLogs(tP2));
    await sweep();
    chk("LAI-6.9j", "รอบถัดไปลบครบ รวมแถวงาน", !(await prisma.tenant.findUnique({ where: { id: tP2 } })) && !(await row(keep.id)));
  });

  await group("LAI-6.6", "อายุเก็บ 180 วัน", async () => {
    const now = new Date();
    const mk = async (days: number) => { const s = await T.startTask(b, { command: `อายุ ${days}` }); await P.lekhaAiTask.update({ where: { id: s.id }, data: { createdAt: new Date(now.getTime() - days * 86_400_000) } }); return s.id; };
    const old = [await mk(181), await mk(200), await mk(400)], young = await mk(179);
    const n = await T.sweepTaskTexts(now, { tenantId: t1, batch: 2 });
    const again = await T.sweepTaskTexts(now, { tenantId: t1, batch: 2 });
    chk("LAI-6.6a", "เกิน 180 วันล้างครบแม้ทำทีละชุด · ยังไม่ถึงไม่แตะ · รันซ้ำ = 0", n.wiped === 3 && n.capped === false && again.wiped === 0 && (await Promise.all(old.map(row))).every((r: Any) => r.commandText === null && r.wipedAt) && (await row(young)).commandText === "อายุ 179", [n, again]);
    await mk(300); await mk(301); await mk(302);
    const cap = await T.sweepTaskTexts(now, { tenantId: t1, batch: 1, maxBatches: 2 });
    chk("LAI-6.6b", "ชนเพดานรอบ = บอกว่ายังเหลือ · รอบถัดไปเก็บต่อ", cap.wiped === 2 && cap.capped === true && (await T.sweepTaskTexts(now, { tenantId: t1 })).wiped === 1, cap);
    /** runDailyCron เรียก (await) sweepTaskTexts จริงไหม — ดูจาก AST ของตัวฟังก์ชัน */
    const calls = (src: string) => {
      const sf = ts.createSourceFile("cron.ts", src, ts.ScriptTarget.Latest, true); let hit = false;
      const inner = (n: ts.Node) => { if (ts.isAwaitExpression(n) && ts.isCallExpression(n.expression) && ts.isPropertyAccessExpression(n.expression.expression) && n.expression.expression.name.text === "sweepTaskTexts") hit = true; ts.forEachChild(n, inner); };
      sf.forEachChild((n) => { if (ts.isFunctionDeclaration(n) && n.name?.text === "runDailyCron") inner(n); });
      return hit;
    };
    const cron = readFileSync(join(ROOT, "src/lib/platform/cron.ts"), "utf8");
    chk("LAI-6.6c", "runDailyCron เรียกตัวล้างจริง · ตัวคุมบวก: ตัดบรรทัดนั้นออก = ตรวจพบ", calls(cron) && !calls(cron.split("\n").filter((l) => !l.includes("sweepTaskTexts")).join("\n")));
  });

  await group("LAI-6.7", "ไม่แตะที่เก็บชุดฝึกเดิม", async () => {
    chk("LAI-6.7a", "ใช้งานมาทั้งชุด (เปิดค่าตั้งเก็บชุดฝึกเดิมไว้): ตารางฝึก/บทเรียนเดิมไม่มีแถวของร้านนี้", (await P.aiTrainingSample.count({ where: { tenantId: { in: tids } } })) === 0 && (await P.aiLesson.count({ where: { tenantId: { in: tids } } })) === 0 && (await P.aiFeedback.count({ where: { tenantId: { in: tids } } })) === 0);
    const dir = join(ROOT, "src/lib/ai/lekha");
    const scan = (f: string, s: string) => f !== "consent.ts" && (/(from|import\()\s*["'][^"']*(\/dataset|\/learn|ai\/feedback|\.\/feedback)["']/.test(s) || /\b(recordSample|recordOutcome|recordFeedback)\b/.test(s));
    const bad = readdirSync(dir).filter((f) => f.endsWith(".ts") && scan(f, readFileSync(join(dir, f), "utf8")));
    chk("LAI-6.7b", "โค้ดใต้ lekha/ ไม่ import dataset.ts/learn.ts/feedback.ts (ยกเว้นตัวตรวจความยินยอม consent.ts)", bad.length === 0, bad);
    const probes = [`import { recordSample } from "../dataset";`, `await import("@/lib/ai/secretary/learn")`, `import { recordOutcome as r } from "x";`, `import x from "@/lib/ai/feedback";`];
    chk("LAI-6.7c", "ตัวคุมบวก: ตัวสแกนจับได้ครบ", probes.every((p) => scan("tasks.ts", p)), probes.map((p) => scan("tasks.ts", p)));
    const all: [string, string][] = [];
    const walk = (d: string) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(e.name)) all.push([p.slice(ROOT.length + 1), readFileSync(p, "utf8")]); } };
    walk(join(ROOT, "src"));
    const usesLekha = (f: string, s: string) => f.startsWith("src/lib/ai/lekha/") || /(from|import\(|require\()\s*["'][^"']*\/lekha\//.test(s) || /lekhaAiTask|"LekhaAiTask"/.test(s);
    const usesSamples = (s: string) => /(from|import\(|require\()\s*["'][^"']*(ai\/dataset|\.\/dataset|secretary\/learn|\.\/learn)["']/.test(s) || /\b(recordSample|recordOutcome)\b|\b(aiTrainingSample|aiLesson)\s*\.\s*create/.test(s);
    const both = all.filter(([f, s]) => usesLekha(f, s) && usesSamples(s)).map(([f]) => f);
    chk("LAI-6.7f", `ทั้ง src/ (${all.length} ไฟล์): ไม่มีไฟล์ใดแตะทั้ง lekha/ และที่เก็บชุดฝึกเดิม · ตัวคุมบวกจับได้`, both.length === 0 && all.filter(([f, s]) => usesLekha(f, s)).length > 5 && usesLekha("x.ts", `await import("@/lib/ai/lekha/tasks")`) && usesSamples(`import { recordSample } from "@/lib/ai/dataset";`) && usesSamples(`import { x } from "./learn"`), both);
    const cons = readFileSync(join(dir, "consent.ts"), "utf8");
    chk("LAI-6.7d", "consent.ts วันนี้ก็ยังไม่เรียกที่เก็บเดิม", !/from "[^"]*(dataset|learn)"|import\(/.test(cons));
    await T.startTask(b, { command: "คำถามลับก่อนส่งออก" });
    const dump = String(await pdpa.exportTenantData(t1));
    chk("LAI-6.7e", "🔴 ส่งออกข้อมูลร้านโดยเจ้าของ: ไม่มีข้อความที่พนักงานถาม · ตัวคุมบวก: มีตารางความยินยอม", !dump.includes("คำถามลับก่อนส่งออก") && dump.includes("LekhaAiConsent"), dump.length);
  });
} catch (e) {
  chk("LAI-6.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  clearFault();
  for (const m of ["supportStageEvent", "crmContact", "party", "outboxEvent", "appSystem", "membership", "lekhaAiTask", "lekhaAiConsent", "aiProposal", "aiConversation", "auditLog", "opsEvent"]) { try { await P[m].deleteMany({ where: { tenantId: { in: tids } } }); } catch { /* */ } }
  try { await prisma.user.deleteMany({ where: { id: { in: Object.values(U) } } }); } catch { /* */ }
  try { await prisma.tenant.deleteMany({ where: { id: { in: tids } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 200)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W06 แถวงาน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
