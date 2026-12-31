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
const U = { owner: uid("owner"), mgr: uid("mgr"), a: uid("a"), b: uid("b"), x: uid("x"), d: uid("d"), e: uid("e"), e2: uid("e2"), f: uid("f"), f2: uid("f2"), g: uid("g"), h: uid("h"), i: uid("i") };
const tids: string[] = [];
/** รหัสที่ใช้ฝึกได้ของร้านแรก (รูปเดิมคืน array · รูปใหม่คืน {ids,next}) */
const trainIds = async (take = 100): Promise<string[]> => { const r = await C.trainingTaskIds(tids[0], take); return Array.isArray(r) ? r : r.ids; };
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
    chk("LAI-6.4a", "ค่าเริ่มต้น = ไม่ยินยอม · แถวงานจด false · ไม่มีแถวให้ใช้ฝึก", (await C.trainingConsentOf(t1)).granted === false && (await row(t)).trainingConsent === false && (await trainIds()).length === 0);
    chk("LAI-6.4b", "พนักงาน/ผู้จัดการตั้งไม่ได้", (await fails(() => C.setTrainingConsent(a, true, "v1"))) && (await fails(() => C.setTrainingConsent(mgr, true, "v1"))) && (await P.lekhaAiConsent.count({ where: { tenantId: t1 } })) === 0);
    await C.setTrainingConsent(owner, true, "v1"); await C.setTrainingConsent(owner, true, "v1");
    const s1 = await T.startTask(a, { command: "หลังยินยอม", screen: { route: "kanban", system: "KANBAN" } }); await T.markStep(a, s1.id, "ทำ", "kanban_move_card"); await T.finishTask(a, s1.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    const hr = await T.startTask(a, { command: "งานบุคคล" }); await T.finishTask(a, hr.id, { kind: "ANSWER", answer: "ok", systems: ["HR"] });
    const hr2 = await T.startTask(a, { command: "จอบุคคล", screen: { system: "HR" } }); await T.finishTask(a, hr2.id, { kind: "ANSWER", answer: "ok" });
    const cam = await T.startTask(a, { command: "จากกล้อง", source: "CAMERA", fileCount: 1 }); await T.finishTask(a, cam.id, { kind: "ANSWER", answer: "ok" });
    const got = await trainIds();
    chk("LAI-6.4c", "ยินยอมแล้ว: ใช้ได้เฉพาะแถวหลังยินยอม ไม่รวมงานบุคคลและไฟล์ · แถวก่อนยินยอมไม่ถูกนับย้อน · ร้านอื่นยังปิด", J(got) === J([s1.id]) && (await C.trainingConsentOf(t2)).granted === false && (await row(s1.id)).consentVersion === "v1", got);
    await C.setTrainingConsent(owner, false, "v1");
    const hist = await P.lekhaAiConsent.findMany({ where: { tenantId: t1 }, orderBy: { createdAt: "asc" } });
    chk("LAI-6.4d", "ถอนแล้ว = ไม่มีแถวให้ใช้ทันที · ประวัติครบ 2 แถว (สั่งซ้ำไม่เพิ่ม) + AuditLog", (await trainIds()).length === 0 && J(hist.map((h: Any) => h.granted)) === J([true, false]) && hist[0].byUserId === U.owner && (await prisma.auditLog.count({ where: { tenantId: t1, action: "lekha_ai.training_consent.set" } })) === 2, hist);
  });

  await group("LAI-6.8", "ความยินยอม: ฐานสะดุด · ยินยอมใหม่", async () => {
    const grants = () => P.lekhaAiConsent.count({ where: { tenantId: t1 } });
    await C.setTrainingConsent(owner, true, "v1");
    const scr = { route: "kanban/c/[id]", system: "KANBAN" };
    const old = await T.startTask(a, { command: "งานรอบยินยอมที่สอง", screen: scr }); await T.markStep(a, old.id, "ทำ", "kanban_move_card"); await T.finishTask(a, old.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    const none = await T.startTask(a, { command: "ไม่รู้ว่าแตะระบบไหน", screen: scr }); await T.finishTask(a, none.id, { kind: "ANSWER", answer: "ok" });
    const g0 = await trainIds();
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
    chk("LAI-6.8d", "🔴 ยินยอมใหม่ด้วยข้อความรุ่นเดิม: งานก่อนถอนไม่กลับเข้ามา", (await trainIds()).length === 0, await trainIds());
    const v1 = await T.startTask(a, { command: "ใต้ข้อความ v1", screen: scr }); await T.markStep(a, v1.id, "ทำ", "kanban_move_card"); await T.finishTask(a, v1.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    await C.setTrainingConsent(owner, true, "v2");
    chk("LAI-6.8e", "เปลี่ยนเป็นข้อความรุ่นใหม่: งานใต้รุ่นเก่าไม่ถูกใช้", (await trainIds()).length === 0);
    // งานที่เปิดคาบเกี่ยวกับการถอน (อ่านค่ายินยอมก่อนถอน เขียนแถวหลังถอน)
    const late = await P.lekhaAiTask.create({ data: { tenantId: t1, userId: U.a, commandText: "คาบเกี่ยว", trainingConsent: true, consentVersion: "v2", status: "DONE", systems: ["KANBAN"], screen: { route: "kanban", system: "KANBAN" }, createdAt: new Date(Date.now() - 60_000) } });
    chk("LAI-6.8f", "งานที่เกิดก่อนการยินยอมปัจจุบันไม่ถูกใช้แม้แถวจดว่ายินยอม", !(await trainIds()).includes(late.id));
    const par = await Promise.allSettled([C.setTrainingConsent(owner, false, "v2"), C.setTrainingConsent(owner, true, "v2"), C.setTrainingConsent(owner, false, "v2")]);
    const rows = await P.lekhaAiConsent.findMany({ where: { tenantId: t1 }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    chk("LAI-6.8g", "ตั้งพร้อมกัน: ค่าปัจจุบัน = แถวล่าสุดแถวเดียว เวลาไม่ซ้ำ", par.every((p) => p.status === "fulfilled") && (await C.trainingConsentOf(t1)).granted === rows[0].granted && new Set(rows.map((r: Any) => r.createdAt.getTime())).size === rows.length, rows.map((r: Any) => [r.granted, r.createdAt]));
    await C.setTrainingConsent(owner, false, "v2");
    const wv = await C.setTrainingConsent(owner, false, "").catch((e: Any) => String(e)); const wv2 = await C.setTrainingConsent(owner, false, undefined).catch((e: Any) => String(e));
    chk("LAI-6.8h", "ถอนได้เสมอแม้ไม่มี/ผิดรูปรุ่นข้อความ · การให้ยังบังคับรูปรุ่น", wv.granted === false && wv2.granted === false && (await fails(() => C.setTrainingConsent(owner, true, ""))) && (await fails(() => C.setTrainingConsent(owner, true, "a b"))), [wv, wv2]);
  });

  await group("LAI-6.10", "ชุดฝึกใช้รายการอนุญาต — บริบทรูปจริงจากแอป (routeContext ใน lekaa/core.tsx)", async () => {
    await C.setTrainingConsent(owner, true, "v3");
    const mkRow = async (label: string, c: Any, systems: string[]) => { const s = await T.startTask(a, { command: label, screen: { route: c.route, system: c.system }, focus: [...(c.entity ? [c.entity] : []), ...(c.focus ?? [])] }); await T.markStep(a, s.id, "ทำ", "kanban_move_card"); await T.finishTask(a, s.id, { kind: "ANSWER", answer: "ok", systems }); return s.id as string; };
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
    // หน้าเว็บของระบบในแอป (index + ระบบ) แยกเงินเดือน/ค่าคอม/จดหมายลูกค้าไม่ได้ · CRM/สมาชิก/บัญชี/จอง/ขาย ยังไม่เปิดจนกว่าจะมีตัวลบตัวตน
    await add("เว็บบัญชี", { route: "index", system: "ACCOUNT", entity: { type: "ACCOUNT_DOC", id: "a1" } }, ["ACCOUNT"]);
    await add("เว็บบอร์ดงาน", { route: "index", system: "KANBAN" });
    await add("เว็บที่ส่งพาธมา", { route: "app/sys/s1/kanban", system: "KANBAN" });
    await add("ดีล", { route: "crm/n/d/[id]", system: "CRM", entity: { type: "CRM_DEAL", id: "d1" } }, ["CRM"]);
    await add("ค่าคอม", { route: "crm/commissions", system: "CRM" }, ["CRM"]);
    await add("สมาชิก", { route: "member/[id]", system: "MEMBER", entity: { type: "MEMBER", id: "m1" } }, ["MEMBER"]);
    await add("จอง", { route: "booking", system: "BOOKING" }, ["BOOKING"]);
    await add("บอร์ดแต่เครื่องมือแตะ CRM", { route: "kanban", system: "KANBAN" }, ["KANBAN", "CRM"]);
    await add("บอร์ดแต่ชี้ผู้ติดต่อ", { route: "kanban/c/[id]", focus: [{ type: "KANBAN_CARD", id: "k1" }, { type: "CRM_CONTACT", id: "c1" }] });
    for (const w of ["customers", "chat", "staff", "hr", "payroll", "secretary", "team", "commissions", "emails", "members", "reports"]) await add(`คำต้องห้าม ${w}`, { route: `kanban/${w}/[id]`, system: "KANBAN" });
    const withTool = async (label: string, tools: string[]) => { const w = await T.startTask(a, { command: label, screen: { route: "kanban/c/[id]", system: "KANBAN" } }); for (const t of tools) await T.markStep(a, w.id, "ทำ", t); await T.finishTask(a, w.id, { kind: "ANSWER", answer: "ok", systems: K }); return w.id as string; };
    for (const [l, tl] of [["เครื่องมือ CRM", "crm_list_contacts"], ["เครื่องมือแชท", "chat_unanswered"], ["เครื่องมืองานบุคคล", "hr_payslips_get"], ["เครื่องมือไม่มีจริง", "made_up_tool"], ["เครื่องมือบอร์ดที่อ่านแชท", "kanban_card_from_chat"], ["ภาระงานรายคน", "kanban_workload_report"], ["ชื่อเครื่องมือผิดรูป", "ชื่อ แปลก"],
      ["มอบคน", "kanban_assign_card"], ["งานของฉัน", "kanban_my_tasks"], ["แก้หลายใบ", "kanban_bulk_update_cards"], ["ค้นการ์ด", "kanban_search_cards"], ["งานเลยกำหนด", "kanban_overdue_report"], ["อ่านการ์ด", "kanban_list_cards"], ["โหลดชุดเครื่องมือ", "load_skill"], ["แผน", "propose_plan"]] as const) no.push([l, await withTool(l, ["kanban_move_card", tl])]);
    no.push(["ไม่ใช้เครื่องมือเลย", await withTool("ไม่ใช้เครื่องมือเลย", [])]);
    const inv = await T.startTask(a, { command: "คลัง", screen: { route: "inventory", system: "INVENTORY" } }); await T.markStep(a, inv.id, "ทำ", "inventory_get_item"); await T.finishTask(a, inv.id, { kind: "ANSWER", answer: "ok", systems: ["INVENTORY"] });
    no.push(["คลัง (ยังไม่มีเครื่องมือในรายการอนุญาต)", inv.id]);
    // ที่อยู่จอจริงของบอร์ดงานในแอป (apps/mobile/app/(app)/kanban/**)
    const real = await Promise.all(["kanban", "kanban/b/[id]", "kanban/c/[id]", "kanban/calendar/[id]"].map((route) => mkRow(`จอจริง ${route}`, { route, system: "KANBAN" }, K)));
    const yes = [...real, await withTool("ใช้เครื่องมือบอร์ดงาน", ["kanban_create_card", "kanban_set_due", "kanban_complete_card", "kanban_set_labels", "kanban_add_checklist"]), await mkRow("การ์ดงาน", { route: "kanban/c/[id]", entity: { type: "KANBAN_CARD", id: "k1" } }, K), await mkRow("ปฏิทินบอร์ด", { route: "kanban/calendar/all", system: "KANBAN" }, K)];
    const got = await trainIds();
    const leak = no.filter(([, id]) => got.includes(id)).map(([l]) => l);
    chk("LAI-6.10a", "🔴 แชทลูกค้า พนักงาน ปฏิทิน ทีม งานบุคคล และทุกอย่างที่ไม่รู้จัก = ไม่เข้าชุดฝึก", leak.length === 0, leak);
    chk("LAI-6.10b", "ตัวคุมบวก: จอจริงของบอร์ดงาน 4 แบบ เครื่องมือบอร์ดงาน ปฏิทินบอร์ด = ใช้ได้", yes.every((id) => got.includes(id)), [yes, got]);
    chk("LAI-6.10c", "ขอจำนวนน้อย: แถวที่ใช้ไม่ได้ซึ่งใหม่กว่าไม่บังแถวที่ใช้ได้", (await trainIds(1)).length === 1);
    const kn = await T.startTask(a, { command: "ชนิดชิ้น", focus: [{ type: "KANBAN_CHECKLIST_ITEM", id: "x1" }, { type: "somchai", id: "x2" }, { type: "CRM_COMPANY", id: "x3" }] });
    chk("LAI-6.10d", "ชนิดชิ้นเก็บเฉพาะที่รู้จัก (รวมชื่อที่ฐานจองไว้)", J((await row(kn.id)).focus.map((f: Any) => f.type)) === J(["KANBAN_CHECKLIST_ITEM", "CRM_COMPANY"]), (await row(kn.id)).focus);
    // systems เพี้ยน / จบหลายครั้ง
    const card = { route: "kanban/c/[id]", system: "KANBAN" };
    const odd = async (systems: string[]) => { const x = await T.startTask(a, { command: "ระบบเพี้ยน", screen: card }); await T.markStep(a, x.id, "ทำ", "kanban_move_card"); await T.finishTask(a, x.id, { kind: "ANSWER", answer: "ok", systems }); return x.id as string; };
    const o1 = await odd(["KANBAN", "ระบบ แปลก"]), o2 = await odd(["KANBAN", "0812345678"]), o3 = await odd(Array.from({ length: 60 }, (_, i) => `SYS_${String.fromCharCode(65 + (i % 26))}${i}`));
    const at = await T.startTask(a, { command: "ผู้เรียกลืมบอกระบบ", screen: card }); await T.markStep(a, at.id, "ทำ", "kanban_move_card"); await T.markStep(a, at.id, "ทำ", "inventory_get_item"); await T.markStep(a, at.id, "ทำ", "load_skill"); await T.finishTask(a, at.id, { kind: "ANSWER", answer: "ok" });
    const mu = await T.startTask(a, { command: "เครื่องมือไม่รู้จัก", screen: card }); await T.markStep(a, mu.id, "ทำ", "made_up_tool"); await T.finishTask(a, mu.id, { kind: "ANSWER", answer: "ok", systems: K });
    chk("LAI-6.10o", "จบงานเติมระบบที่แตะจากเครื่องมือที่จดไว้เอง ไม่พึ่งผู้เรียก · เครื่องมือไม่รู้จัก = ห้ามใช้ฝึก", J([...(await row(at.id)).systems].sort()) === J(["INVENTORY", "KANBAN"]) && (await row(mu.id)).trainingConsent === false && J((await row(mu.id)).systems) === J(K), [(await row(at.id)).systems, (await row(mu.id)).systems]);
    const tw = await T.startTask(a, { command: "จบสองครั้ง", screen: card });
    await T.finishTask(a, tw.id, { kind: "ASK", answer: "คนไหน", systems: ["CHAT"] }); await T.finishTask(a, tw.id, { kind: "ANSWER", answer: "ok", systems: ["KANBAN"] });
    const g1 = await trainIds(1000); const rows3 = await Promise.all([o1, o2, o3].map(row));
    chk("LAI-6.10e", "🔴 รหัสระบบผิดรูป/เป็นเบอร์/เกินเพดาน = แถวนั้นห้ามใช้ฝึก", rows3.every((x: Any) => x.trainingConsent === false) && ![o1, o2, o3].some((id) => g1.includes(id)), rows3.map((x: Any) => [x.trainingConsent, x.systems.length]));
    chk("LAI-6.10f", "🔴 จบหลายครั้ง (ถามกลับแล้วตอบ) = ระบบที่แตะสะสม ไม่ถูกเขียนทับ", J([...(await row(tw.id)).systems].sort()) === J(["CHAT", "KANBAN"]) && !g1.includes(tw.id), (await row(tw.id)).systems);
    const mkProp = async () => (await prisma.aiProposal.create({ data: { tenantId: t1, conversationId: "c", kind: "x", summary: "s", payload: {}, expiresAt: new Date(Date.now() + 3600_000) } })).id;
    const [pa, pb] = [await mkProp(), await mkProp()];
    const mo = await T.startTask(a, { command: "งานเงินสองรอบ" });
    await T.finishTask(a, mo.id, { kind: "ASK", answer: "บิลไหน", money: true, proposalIds: [pa] }); await T.finishTask(a, mo.id, { kind: "PROPOSAL", answer: "ok", proposalIds: [pa, pb] });
    const mr = await row(mo.id); const mo2 = await T.startTask(a, { command: "งานเงินรอบสองไม่บอก" });
    await T.finishTask(a, mo2.id, { kind: "ASK", money: true, proposalIds: [pa] }); await T.finishTask(a, mo2.id, { kind: "ANSWER", answer: "ok" }); const mr2 = await row(mo2.id);
    chk("LAI-6.10r", "🔴 จบหลายรอบ: ธงเงินไม่หาย · ข้อเสนอรวมกันไม่ซ้ำ", mr.money === true && J([...mr.proposalIds].sort()) === J([pa, pb].sort()) && mr2.money === true && J(mr2.proposalIds) === J([pa]), [mr.money, mr.proposalIds, mr2.money, mr2.proposalIds]);
    // Z1: การแทนคำตามคำขอลบข้อมูลล้างชิ้นที่ชี้ — ต้องไม่ทำให้แถวต้องห้ามกลายเป็นใช้ได้
    const z1 = await T.startTask(a, { command: "ตอบคุณมานะคิวซี ให้หน่อย", screen: card, focus: [{ type: "CHAT", id: "c9" }] }); await T.finishTask(a, z1.id, { kind: "ANSWER", answer: "ok", systems: K });
    await prisma.$transaction((tx) => T.maskLekhaTaskTextInTx(tx, t1, ["คุณมานะคิวซี"], "[ลบแล้ว]"));
    chk("LAI-6.10g", "🔴 แถวที่ชี้แชทลูกค้าแล้วถูกแทนคำ = ยังห้ามใช้ฝึก", (await row(z1.id)).trainingConsent === false && !(await trainIds(1000)).includes(z1.id), (await row(z1.id)).trainingConsent);
    const z2 = await T.startTask(a, { command: "โทรหาคุณมานะคิวซี", screen: card }); await T.markStep(a, z2.id, "กำลังหา");
    const by = await T.startTask(b, { command: "ย้ายการ์ดให้หน่อย", screen: card, focus: [{ type: "KANBAN_CARD", id: "kx" }] }); await T.markStep(b, by.id, "กำลังย้าย", "kanban_move_card");
    await prisma.$transaction((tx) => T.maskLekhaTaskTextInTx(tx, t1, ["คุณมานะคิวซี"], "[ลบแล้ว]"));
    chk("LAI-6.10p", "งานค้างที่ถูกปิดเพราะการลบมีเหตุ privacy_erased", (await row(z2.id)).reason === "privacy_erased", (await row(z2.id)).reason);
    const wrote = await T.finishTask(a, z2.id, { kind: "ANSWER", answer: "คุณมานะคิวซี เบอร์ 081", systems: K }); const zr = await row(z2.id);
    chk("LAI-6.10n", "🔴 งานที่กำลังทำถูกแทนคำตามคำขอลบ = ปิดงาน ผลที่มาทีหลังเขียนชื่อกลับไม่ได้", wrote === false && zr.status === "CANCELLED" && zr.answerText === null && zr.commandText === "โทรหา[ลบแล้ว]", [wrote, zr.status, zr.answerText]);
    const byr = await row(by.id);
    chk("LAI-6.10q", "🔴 งานค้างของคนอื่นที่ไม่เอ่ยชื่อและไม่ชี้เขา = ไม่ถูกปิด ไม่ถูกแก้", byr.status === "RUNNING" && byr.commandText === "ย้ายการ์ดให้หน่อย" && byr.focus.length === 1 && byr.step === "กำลังย้าย" && byr.reason === null, byr);
    // แบ่งหน้า: แถวใช้ไม่ได้จำนวนมากที่ใหม่กว่า
    await P.lekhaAiTask.createMany({ data: Array.from({ length: 1_100 }, () => ({ tenantId: t1, userId: U.a, commandText: "แชท", trainingConsent: true, consentVersion: "v3", status: "DONE", systems: K, screen: { route: "customers/[id]", system: null }, createdAt: new Date() })) });
    const p1 = await C.trainingTaskIds(t1, 1), p2 = p1.next ? await C.trainingTaskIds(t1, 1, { after: p1.next }) : null, all = await C.trainingTaskIds(t1, 1000);
    chk("LAI-6.10h", "แบ่งหน้า: แถวใช้ไม่ได้ 1,100 แถวไม่บังแถวที่ใช้ได้ · หน้าถัดไปไม่ซ้ำ · หมดแล้ว next ว่าง", p1.ids?.length === 1 && p2?.ids.length === 1 && p1.ids[0] !== p2.ids[0] && all.next === null && all.ids.length === yes.length && new Set(all.ids).size === all.ids.length, [p1, p2, all]);
    const cap = await C.trainingTaskIds(t1, 5, { maxPages: 1 });
    chk("LAI-6.10i", "อ่านครบเพดานแล้วยังไม่จบ = บอกตำแหน่งต่อ ไม่หยุดเงียบ", cap.ids?.length === 0 && !!cap.next && (await C.trainingTaskIds(t1, 1000, { after: cap.next })).ids.length === yes.length, cap);
    const flag = () => P.lekhaAiTask.updateMany({ where: { tenantId: t1, commandText: "แชท" }, data: { trainingConsent: true, tools: ["kanban_move_card"], screen: { route: "kanban", system: "KANBAN" } } });
    await flag();
    // หน้าแรกอ่านได้ 500 รหัสแล้ว เจ้าของถอนก่อนหน้าที่สอง
    const READ = /SELECT[\s\S]*"LekhaAiTask"/;
    fault.before = { re: READ, run: async () => { fault.before = { re: READ, run: () => C.setTrainingConsent(owner, false, "v3") }; } };
    const mid = await C.trainingTaskIds(t1, 1000); clearFault();
    chk("LAI-6.10l", "🔴 ถอนความยินยอมระหว่างที่กำลังอ่าน = ไม่คืนรหัสใด (รวมที่อ่านได้แล้ว)", mid.ids.length === 0 && mid.next === null, [mid.ids.length, mid.next]);
    await C.setTrainingConsent(owner, true, "v3"); await flag();
    fault.before = { re: /UPDATE[\s\S]*"LekhaAiTask"/, run: async () => { fault.fail = /UPDATE[\s\S]*"LekhaAiTask"/; } };
    await C.setTrainingConsent(owner, false, "v3"); clearFault();
    const left = await P.lekhaAiTask.count({ where: { tenantId: t1, trainingConsent: true } });
    await C.setTrainingConsent(owner, true, "v3");
    const back = await trainIds(1000);
    chk("LAI-6.10m", "🔴 ปลดธงล้มหลังชุดแรก แล้วยินยอมใหม่ด้วยรุ่นเดิม = งานเก่าที่ธงยังค้างไม่กลับเข้ามา", left > 0 && left < 1_100 && back.length === 0, [left, back.length]);
    // ถอนในร้านที่แถวเยอะ: การถอนไม่ขึ้นกับการปลดงานเก่า
    fault.fail = /UPDATE[\s\S]*"LekhaAiTask"/; const wd = await C.setTrainingConsent(owner, false, "v3").catch((e: Any) => ({ err: String(e?.message ?? e) })); clearFault();
    chk("LAI-6.10j", "🔴 ปลดงานเก่าไม่สำเร็จ = การถอนยังมีผล (แถวถอนถูกบันทึก ไม่มีอะไรใช้ฝึกได้)", wd.granted === false && (await C.trainingConsentOf(t1)).granted === false && (await trainIds(1000)).length === 0, wd);
    await C.setTrainingConsent(owner, false, "v3");
    chk("LAI-6.10k", "ถอนซ้ำเมื่อฐานปกติ = ปลดครบทุกแถวแม้เกินหนึ่งชุด", (await P.lekhaAiTask.count({ where: { tenantId: t1, trainingConsent: true } })) === 0, await P.lekhaAiTask.count({ where: { tenantId: t1, trainingConsent: true } }));
    await P.lekhaAiTask.deleteMany({ where: { tenantId: t1, commandText: "แชท" } });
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
    chk("LAI-6.5d", "ลบบัญชี: ข้อความของคนนี้ทุกร้านถูกล้าง คนอื่นไม่ถูกแตะ", n > 0 && (await P.lekhaAiTask.count({ where: { userId: U.a, OR: [{ commandText: { not: null } }, { answerText: { not: null } }] } })) === 0 && (await P.lekhaAiTask.count({ where: { userId: U.b, commandText: { not: null } } })) === 2, n);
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
    const errs = () => prisma.opsEvent.count({ where: { source: "account-deletion", level: "ERROR", createdAt: { gte: since } } });
    const e0 = await errs(); const tI = await mkT("i"); await mem(tI, U.i, "OWNER"); let mid2 = "";
    fault.before = { re: /DELETE FROM "public"\."User"/, run: async () => { mid2 = (await T.startTask(act(tI, U.i, "OWNER"), { command: "แทรกตอนฐานสะดุด" })).id; fault.fail = /"LekhaAiTask"/; fault.failTimes = 1; } };
    await del.deleteAccount(U.i); clearFault();
    chk("LAI-6.9o", "ล้างรอบสองสะดุดครั้งเดียว = ลองซ้ำแล้วสำเร็จ ไม่แจ้งเหตุร้ายแรง", (await row(mid2)).commandText === null && (await errs()) === e0, [mid2, e0]);
    chk("LAI-6.9l", "ล้างรอบสองล้มทั้งสองครั้ง = บัญชีลบสำเร็จแล้ว ไม่โยน แต่แจ้งระดับ ERROR ให้คนตามล้าง", r6.ok === true && !(await prisma.user.findUnique({ where: { id: U.h } })) && (await prisma.opsEvent.count({ where: { source: "account-deletion", level: "ERROR", createdAt: { gte: since } } })) === 1, r6);

    // ตัวแยก "ไม่มีตาราง" กับ error จริงของ Prisma 7 + adapter
    const { isMissingTable } = (await import("@/lib/platform/missing-table")) as Any;
    const errOf = async (f: () => Promise<unknown>) => { try { await f(); return null; } catch (e) { return e; } };
    fault.absent = TABLES;
    const eOrm = await errOf(() => P.lekhaAiTask.count()), eRaw = await errOf(() => prisma.$queryRaw`SELECT 1 FROM "LekhaAiTask"`); clearFault();
    const eCol = await errOf(() => prisma.$queryRaw`SELECT "nope" FROM "LekhaAiTask"`), eRel = await errOf(() => prisma.$queryRaw`SELECT nope_fn()`);
    chk("LAI-6.9m", "ตัวแยกเหตุ: ไม่มีตารางทั้งทาง ORM และ SQL ตรง = ใช่ · คอลัมน์/ฟังก์ชันไม่มี และ error อื่น = ไม่ใช่", !!eOrm && !!eRaw && !!eCol && !!eRel && isMissingTable(eOrm, "LekhaAiTask") && isMissingTable(eRaw, "LekhaAiTask") && ![eCol, eRel, new Error("x"), null].some((e) => isMissingTable(e, "LekhaAiTask")), [(eOrm as Any)?.code, (eRaw as Any)?.code, (eRaw as Any)?.meta, (eCol as Any)?.code]);

    fault.absent = ["AiLesson"]; const oOrm = await errOf(() => P.aiLesson.count()), oRaw = await errOf(() => prisma.$queryRaw`SELECT 1 FROM "AiLesson"`); clearFault();
    chk("LAI-6.9u", "🔴 ตารางอื่นหาย = ไม่ถือว่าเป็นตารางของเรา (ทั้งทาง ORM และ SQL ตรง)", !!oOrm && !!oRaw && !isMissingTable(oOrm, "LekhaAiTask") && !isMissingTable(oRaw, "LekhaAiTask") && isMissingTable(oOrm, "AiLesson") && isMissingTable(oRaw, "AiLesson"), [(oOrm as Any)?.meta, (oRaw as Any)?.meta]);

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
    // รหัสอื่นของคนเดียวกัน: ถูกรวมสาย · สมาชิกที่ผูก · ห้องแชท · ดีลที่เป็นผู้ติดต่อหลัก — ดีลที่แค่ร่วมและร้านอื่นห้ามแตะ
    const c5 = await mkC("สมศรีคิวซีห้า", "0891110005"), c6 = await mkC("สมศรีคิวซีหก", "0891110006");
    const old = await P.crmContact.create({ data: { tenantId: t2, systemId: sys.id, name: "สายเดิมคิวซี", firstName: "สายเดิมคิวซี", mergedIntoId: c5.id } });
    await P.crmContact.update({ where: { id: c5.id }, data: { memberCustomerId: `mem-${RUN}` } });
    const chatSys = await prisma.appSystem.create({ data: { tenantId: t2, type: "CHAT", name: "แชท" } as Any });
    const cc = await P.chatContact.create({ data: { tenantId: t2, systemId: chatSys.id, channel: "WEBCHAT", externalUserId: `x-${RUN}`, partyId: c5.partyId } }), conv = await P.chatConversation.create({ data: { tenantId: t2, systemId: chatSys.id, channel: "WEBCHAT", contactId: cc.id } });
    const pipe = await P.crmPipeline.create({ data: { tenantId: t2, systemId: sys.id, name: "p" } }), stg = await P.crmStage.create({ data: { tenantId: t2, systemId: sys.id, pipelineId: pipe.id, name: "s" } });
    const mkD = (contactId: string) => P.crmDeal.create({ data: { tenantId: t2, systemId: sys.id, contactId, pipelineId: pipe.id, stageId: stg.id, title: "ดีลคิวซี" } });
    const dMain = await mkD(c5.id), dJoint = await mkD(c6.id); await P.crmDealContact.create({ data: { tenantId: t2, dealId: dJoint.id, contactId: c5.id } });
    const about = async (who: Any, type: string, id: string) => (await T.startTask(who, { command: `งานเรื่อง ${type}`, focus: [{ type, id }] })).id as string;
    const gone: [string, string][] = [["สายที่ถูกรวม", await about(x, "CRM_CONTACT", old.id)], ["ดีลหลัก", await about(x, "CRM_DEAL", dMain.id)]];
    const kept: [string, string][] = [["ดีลร่วม", await about(x, "CRM_DEAL", dJoint.id)], ["ผู้ติดต่ออื่น", await about(x, "CRM_CONTACT", c6.id)], ["รหัสเดียวกันในร้านอื่น", await about(owner, "CRM_CONTACT", c5.id)], ["ห้องแชทเดียวกันในร้านอื่น", await about(owner, "CHAT", conv.id)]];
    // คนอื่น (A) ถือ Party/สมาชิกเดียวกัน และการ์ดบอร์ดงานที่ผูกเขา: ห้ามล้างงานของ A — ปลดออกจากชุดฝึกเท่านั้น
    const cA = await P.crmContact.create({ data: { tenantId: t2, systemId: sys.id, name: "คุณเอคนละคน", firstName: "คุณเอคนละคน", partyId: c5.partyId, memberCustomerId: `mem-${RUN}` } });
    const kb = await prisma.appSystem.create({ data: { tenantId: t2, type: "KANBAN", name: "บอร์ด" } as Any }), bd = await P.kanbanBoard.create({ data: { tenantId: t2, systemId: kb.id, name: "b" } }), cl = await P.kanbanColumn.create({ data: { tenantId: t2, systemId: kb.id, boardId: bd.id, name: "c" } }), kc = await P.kanbanCard.create({ data: { tenantId: t2, systemId: kb.id, boardId: bd.id, columnId: cl.id, title: "โทรกลับ" } });
    await P.kanbanCardLink.create({ data: { tenantId: t2, systemId: kb.id, cardId: kc.id, linkType: "CRM_CONTACT", linkId: c5.id } });
    const kc2 = await P.kanbanCard.create({ data: { tenantId: t2, systemId: kb.id, boardId: bd.id, columnId: cl.id, title: "การ์ดจากแชท" } });
    await P.kanbanCardLink.create({ data: { tenantId: t2, systemId: kb.id, cardId: kc2.id, linkType: "CHAT_CONVERSATION", linkId: conv.id, role: "SOURCE" } });
    const both = (await T.startTask(x, { command: "งานที่ชี้ทั้งเขาและสมาชิกร่วม", focus: [{ type: "MEMBER", id: `mem-${RUN}` }, { type: "CRM_CONTACT", id: c5.id }] })).id;
    const shared: [string, string][] = [["สมาชิกร่วม", await about(x, "MEMBER", `mem-${RUN}`)], ["ห้องแชทร่วม", await about(x, "CHAT", conv.id)], ["ผู้ติดต่อ A", await about(x, "CRM_CONTACT", cA.id)], ["การ์ดที่ผูกเขา", await about(x, "KANBAN_CARD", kc.id)], ["การ์ดที่สร้างจากแชทของเขา", await about(x, "KANBAN_CARD", kc2.id)]];
    await P.lekhaAiTask.updateMany({ where: { id: { in: [...shared, ...kept].map(([, id]) => id) } }, data: { trainingConsent: true } });
    const e5 = await erase(c5.id);
    const br = await row(both);
    chk("LAI-6.9t", "งานที่ชี้ทั้งเขาและสมาชิกร่วม = ล้างทั้งแถว (การล้างชนะ) พร้อมเหตุ", br.commandText === null && br.focus.length === 0 && br.status === "CANCELLED" && br.reason === "privacy_erased" && br.trainingConsent === false, br);
    const sr = await Promise.all(shared.map(async ([l, id]) => [l, await row(id)] as const));
    chk("LAI-6.9r", "🔴 ผู้ติดต่อสองคนใช้ Party/สมาชิกร่วม: ลบคนหนึ่ง งานของอีกคนไม่ถูกล้างและไม่ถูกยกเลิก", e5.erased === true && sr.every(([, w]) => w.commandText?.startsWith("งานเรื่อง") && w.focus.length === 1 && w.status === "QUEUED" && !w.wipedAt), sr.map(([l, w]) => [l, w.commandText, w.status]));
    chk("LAI-6.9s", "งานที่ชี้สมาชิก/ห้องแชท/การ์ดที่ผูกเขา = ปลดออกจากชุดฝึก · ผู้ติดต่อ A และรหัสเดียวกันในร้านอื่น = ธงไม่เปลี่ยน", sr.every(([l, w]) => w.trainingConsent === (l === "ผู้ติดต่อ A")) && (await Promise.all(kept.map(([, id]) => row(id)))).every((w: Any) => w.trainingConsent === true), sr.map(([l, w]) => [l, w.trainingConsent]));
    const stay = (await Promise.all(gone.map(async ([l, id]) => ((await row(id)).commandText === null ? "" : l)))).filter(Boolean), hit = (await Promise.all(kept.map(async ([l, id]) => ((await row(id)).commandText ? "" : l)))).filter(Boolean);
    chk("LAI-6.9p", "🔴 งานที่ชี้คนเดียวกันผ่านรหัสอื่น (สายที่ถูกรวม · ดีลหลัก) = ล้างทั้งแถว", e5.erased === true && stay.length === 0, [e5, stay]);
    chk("LAI-6.9q", "ดีลที่เขาแค่ร่วม · ผู้ติดต่ออื่น · รหัสเดียวกันในร้านอื่น = ไม่ถูกแตะ", hit.length === 0, hit);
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
    chk("LAI-6.9v", "ข้ามตารางที่ยังไม่มี = มีบันทึกเตือนให้คนเห็น", (await prisma.opsEvent.count({ where: { source: "pdpa", level: "WARN", tenantId: tP } })) >= 1);
    const tP3 = await mkT("p3"); await due(tP3); fault.absent = ["AiLesson"]; await sweep(); clearFault();
    chk("LAI-6.9w", "🔴 ตารางอื่นหาย = PURGE_FAILED เหมือนเดิม ร้านยังอยู่", (await failedLogs(tP3)) === 1 && !!(await prisma.tenant.findUnique({ where: { id: tP3 } })), await failedLogs(tP3));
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
    const rc = await mk(200); const { runDailyCron } = (await import("@/lib/platform/cron")) as Any; await runDailyCron(now);
    chk("LAI-6.6d", "รัน cron รายวันจริง = ข้อความที่ครบอายุถูกล้าง", (await row(rc)).commandText === null && !!(await row(rc)).wipedAt, await row(rc));
  });

  await group("LAI-6.7", "ไม่แตะที่เก็บชุดฝึกเดิม", async () => {
    const used = await P.lekhaAiTask.count({ where: { tenantId: t1, status: "DONE" } }), lekhaConsents = await P.lekhaAiConsent.count({ where: { tenantId: t1, granted: true } });
    chk("LAI-6.7a", "ใช้งานมาทั้งชุด (เปิดค่าตั้งเก็บชุดฝึกเดิมไว้): ตารางฝึก/บทเรียนเดิมไม่มีแถวของร้านนี้", used > 20 && lekhaConsents > 0 && (await P.aiTrainingSample.count({ where: { tenantId: { in: tids } } })) === 0 && (await P.aiLesson.count({ where: { tenantId: { in: tids } } })) === 0 && (await P.aiFeedback.count({ where: { tenantId: { in: tids } } })) === 0);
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
    const callers = all.filter(([f, s]) => f !== "src/lib/ai/lekha/consent.ts" && /\btrainingTaskIds\b/.test(s)).map(([f]) => f);
    chk("LAI-6.7g", "ตัวเลือกแถวฝึกยังไม่มีผู้เรียกใน src/ — เพิ่มผู้เรียก = ต้องมีตัวลบตัวตน ผู้ตรวจ และเจ้าของตัดสินก่อน แล้วแก้ข้อนี้โดยตั้งใจ", callers.length === 0, callers);
    // ทางลบบัญชี/cron/ลบผู้ติดต่อ โหลด tasks.ts — ต้องไม่ลากทะเบียนเครื่องมือ (ทุกโมดูล) ขึ้นมาด้วย
    const src = new Map(all); const seen = new Set<string>();
    const reach = (f: string) => { if (seen.has(f)) return; seen.add(f); for (const m of (src.get(f) ?? "").matchAll(/^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+"([^"]+)"/gm)) { const spec = m[1]!; const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? join(f, "..", spec) : null; if (base) for (const c of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) if (src.has(c)) reach(c); } };
    reach("src/lib/ai/lekha/tasks.ts"); const heavy = [...seen].filter((f) => f === "src/lib/ai/tool-access.ts" || f.startsWith("src/lib/modules/"));
    chk("LAI-6.7j", `โหลด tasks.ts ไม่ลากทะเบียนเครื่องมือหรือโมดูลระบบใด (ตามไป ${seen.size} ไฟล์)`, seen.size >= 5 && heavy.length === 0, heavy.slice(0, 8));
    const { toolModuleOf } = (await import("@/lib/ai/tool-access")) as Any;
    const off = [...(C.TRAIN_TOOLS ?? ["ไม่มีรายการ"])].filter((t: Any) => toolModuleOf(t) !== "kanban");
    chk("LAI-6.7h", "ทุกชื่อในรายการเครื่องมือที่ใช้ฝึกได้ = มีจริงในทะเบียนและเป็นของบอร์ดงาน", off.length === 0, off.map((t: Any) => [t, toolModuleOf(t)]));
    const cons = readFileSync(join(dir, "consent.ts"), "utf8");
    chk("LAI-6.7d", "consent.ts วันนี้ก็ยังไม่เรียกที่เก็บเดิม", !/from "[^"]*(dataset|learn)"|import\(/.test(cons));
    await T.startTask(b, { command: "คำถามลับก่อนส่งออก" });
    await P.lekhaAiShop.create({ data: { tenantId: t1, allowedAt: new Date(), allowedBy: "ทีมคนที่หนึ่ง", openedAt: new Date(), openedBy: "ทีมคนที่สอง", termsVersion: "v-ข้อความ", pausedAt: new Date(), pausedBy: "ทีมคนที่สาม", pauseReason: "เหตุผลภายใน" } });
    await prisma.auditLog.create({ data: { tenantId: t1, actorType: "SYSTEM", action: "platform.lekha_ai.set", targetType: "LekhaAiShop", before: { pausedBy: null }, after: { allowedBy: "ทีมคนที่หนึ่ง", pausedBy: "ทีมคนที่สาม", pauseReason: "เหตุผลภายใน", by: "ทีมคนที่สาม", reason: "เหตุผลภายใน", command: "pause" } } });
    const dump = String(await pdpa.exportTenantData(t1));
    const shopRow = JSON.parse(dump).data.LekhaAiShop?.[0], logRow = (JSON.parse(dump).data.AuditLog ?? []).find((l: Any) => l.action === "platform.lekha_ai.set");
    chk("LAI-6.7i", "🔴 ส่งออกข้อมูลร้าน: ไม่มีชื่อทีมแพลตฟอร์มและเหตุผลภายใน (ทั้งแถวสถานะและบันทึกการสั่ง) · สถานะ/เวลา/รุ่นข้อความยังอยู่", !/ทีมคนที่|เหตุผลภายใน/.test(dump) && !!shopRow?.allowedAt && !!shopRow.pausedAt && shopRow.termsVersion === "v-ข้อความ" && logRow?.after?.command === "pause", [shopRow, logRow]);
    chk("LAI-6.7e", "🔴 ส่งออกข้อมูลร้านโดยเจ้าของ: ไม่มีข้อความที่พนักงานถาม · ตัวคุมบวก: มีตารางความยินยอม", !dump.includes("คำถามลับก่อนส่งออก") && dump.includes("LekhaAiConsent"), dump.length);
  });
} catch (e) {
  chk("LAI-6.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  clearFault();
  for (const m of ["lekhaAiShop", "supportStageEvent", "kanbanCardLink", "kanbanCard", "kanbanColumn", "kanbanBoard", "crmDealContact", "crmDeal", "crmStage", "crmPipeline", "chatConversation", "chatContact", "crmContact", "party", "outboxEvent", "appSystem", "membership", "lekhaAiTask", "lekhaAiConsent", "aiProposal", "aiConversation", "auditLog", "opsEvent"]) { try { await P[m].deleteMany({ where: { tenantId: { in: tids } } }); } catch { /* */ } }
  try { await prisma.user.deleteMany({ where: { id: { in: Object.values(U) } } }); } catch { /* */ }
  try { await prisma.tenant.deleteMany({ where: { id: { in: tids } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 200)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W06 แถวงาน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
