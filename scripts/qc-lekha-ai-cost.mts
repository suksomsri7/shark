// QC — ใบ W08 "เพดานค่าโมเดลทุกทาง · นับครั้ง" (รหัส LAI-8.x) — เขียนก่อนสร้าง
//   LAI-8.1 นับครั้ง · LAI-8.2 เต็มแล้วไม่เรียกโมเดล (รวมงานในห้อง/งานตั้งเวลา) · LAI-8.3 แข่งกันจอง · LAI-8.4 เรียกล้ม: แน่ใจว่าไม่ถูกคิดเงิน = คืน · ผลไม่แน่ชัด = นับไว้
//   LAI-8.5 ยอดจองค้าง (กระบวนการตาย) กลายเป็นยอดใช้ของวันนั้น · LAI-8.6 ไม่ปนข้ามร้าน/งานที่จบแล้ว · LAI-8.7 ร้านไม่ได้เปิด · LAI-8.8 รอบเดือนเวลาไทย + สิ่งที่จอเห็น
//   LAI-8.15 สิ่งที่ยังไม่รับ · ใหญ่เกิน · คิวเต็มชั่วคราว · รุ่น · ราคา · LAI-8.16 ตัวตัดวงจร · LAI-8.17 กวาดยอดค้าง/ชนกัน · LAI-8.18 ลบร้าน/ลบบัญชี (รอบแก้ 1)
//   LAI-8.19 พ้นพักแล้วลองทีละตัว · LAI-8.20 ตัวลองล้ม = พักต่อ · LAI-8.21 ยอดจองค้างนับเป็นล้ม · LAI-8.22 จองก่อนเที่ยงคืน (รอบแก้ 2)
//   LAI-8.23 ตายพร้อมกัน/มีครั้งสำเร็จคั่น · LAI-8.24 ผลกวาดที่จบไปนานแล้ว · LAI-8.25 จองก่อนพักไม่ใช่ตัวลอง · LAI-8.26 เวลาลองใหม่ระหว่างตัวลองวิ่ง (รอบแก้ 3)
//   LAI-8.9 ยอดจริง/ยอดจอง · LAI-8.10 ฐานล้ม = ไม่เรียก · LAI-8.14 เพดานต่อวัน · LAI-8.11 โครงสร้าง: จุดเรียกผู้ให้บริการจุดเดียวหลังการจอง · LAI-8.12 แถวจองไม่โผล่ที่ใด
// 🔴 โมเดลเป็นของปลอมทั้งหมด · fetch ทั้งโปรเซสถูกแทนและนับ (ต้องเป็น 0) · รัน: studio-run.sh qc qc-lekha-ai-cost
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve as resolvePath } from "node:path";
import ts from "typescript";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
for (const k of ["LEKHA_OWN_AI", "AI_PROVIDER", "SHARK_AI_MODEL", "SHARK_AI_MOCK", "SHARK_AI_KEY", "LEKHA_AI_MODEL_MID", "LEKHA_AI_MODEL_LARGE", "SHARK_AI_PRICE_MARKUP"]) delete process.env[k];
process.env.SHARK_ANTHROPIC_KEY = "qc-fake-an";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
let net = 0;
/** ผู้ให้บริการปลอมระดับเครือข่าย (LAI-8.4e ใช้คลาสผู้ให้บริการจริง) — ไม่ตั้ง = นับเป็นการหลุดออกเครือข่าย */
let fakeNet: ((init: Any) => Response | Promise<Response>) | null = null;
globalThis.fetch = (async (_u: Any, init: Any) => { if (fakeNet) return fakeNet(init); net++; return new Response("blocked by qc", { status: 503 }); }) as typeof fetch;
const cks: { id: string; ok: boolean }[] = [];
const J = (v: unknown) => JSON.stringify(v);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => { cks.push({ id, ok: !!ok }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : J(act) ?? "").slice(0, 700)}`}`); };
const group = async (id: string, title: string, run: () => Promise<void>) => { console.log(`\n── ${id} · ${title} ──`); try { await run(); } catch (e) { chk(`${id}.throw`, "กลุ่มนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e)); } };
const { fault, clearFault, installPgFault } = (await import("./lib/qc-pg-fault.mts" as string)) as Any;
installPgFault();
const { prisma } = await import("@/lib/core/db");
const P = prisma as Any;
const gate: Any = await import("@/lib/ai/lekha/model-gate" as string);
const T: Any = await import("@/lib/ai/lekha/tasks" as string);
const provider: Any = await import("@/lib/ai/provider");
const { costMicroUsd } = (await import("@/lib/ai/pricing")) as Any;
const cost: Any = await import("@/lib/ai/lekha/cost" as string).catch(() => null);

const TAG = `qc-lai8-${Date.now().toString(36)}`;
const tids: string[] = [];
const mk = async (n: string, open = true) => {
  const t = await prisma.tenant.create({ data: { name: `QC เพดาน ${n}`, slug: `${TAG}-${n}`, status: "ACTIVE" } }); tids.push(t.id);
  if (open) await P.lekhaAiShop.create({ data: { tenantId: t.id, allowedAt: new Date(), openedAt: new Date() } });
  return t.id as string;
};
const act = (tenantId: string, role = "OWNER") => ({ kind: "member", tenantId, userId: `${TAG}-u`, membership: { role, unitAccess: ["*"], permissions: {} } }) as Any;
const task = async (tenantId: string, over: Any = {}): Promise<string> => { const r = await T.startTask(act(tenantId), { command: "ยอดขายวันนี้เท่าไร" }); if (Object.keys(over).length) await P.lekhaAiTask.update({ where: { id: r.id }, data: over }); return r.id; };
const row = (id: string) => P.lekhaAiTask.findUnique({ where: { id } });
const holds = (tenantId: string) => P.lekhaAiTask.findMany({ where: { tenantId, userId: "__hold__", status: "RUNNING" } });
/** ล้างตัวตัดวงจรระหว่างข้อที่จงใจให้ล้มหลายครั้ง */
const calm = (tenantId: string) => P.lekhaAiTask.deleteMany({ where: { tenantId, userId: "__down__" } });
const ymd = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
/** ใส่ยอดใช้ลงสมุดรายวันของร้านตรง ๆ */
const spent = async (tenantId: string, costMicroUsd: number, at = new Date(), rounds = 0) => {
  const day = ymd(at); const createdAt = new Date(`${day}T00:00:00+07:00`);
  await P.lekhaAiTask.upsert({ where: { tenantId_userId_clientMessageId: { tenantId, userId: "__day__", clientMessageId: day } }, create: { tenantId, userId: "__day__", clientMessageId: day, source: "LEDGER", status: "DONE", wipedAt: new Date(), createdAt, costMicroUsd, rounds }, update: { costMicroUsd, rounds } });
};
/** วันอื่นในเดือนไทยเดียวกับวันนี้ */
const otherDay = () => { const t = ymd(new Date()); return new Date(`${t.slice(0, 8)}${t.endsWith("-01") ? "02" : "01"}T12:00:00+07:00`); };
const errOf = async (f: () => Promise<unknown>): Promise<Any> => { try { await f(); return null; } catch (e) { return e; } };
const MSG = [{ role: "user", content: "สวัสดี" }];
const USAGE = { tokensIn: 1000, tokensOut: 100, cacheWrite: 200, cacheRead: 300 };
const MID = "claude-haiku-4-5", LARGE = "claude-sonnet-5";
const ONE = costMicroUsd(MID, 1000, 100, { write: 200, read: 300 }) as number;
const fakeMaker = (behave: (t: Any, opts: Any) => Any = () => ({ text: "ตอบ", model: "fake", ...USAGE })) => {
  const calls: Any[] = [];
  return { calls, makeProvider: (t: Any) => ({ chat: async (_m: Any, opts: Any) => { calls.push({ ...t, opts }); const r = await behave(t, opts); if (r instanceof Error) throw r; return r; } }) };
};
/** ประตูจริง (สถานะร้านจริง + เพดานจริง) เปลี่ยนเฉพาะผู้ให้บริการ · caps = เพดานที่ตั้งเอง */
const gateOf = (f: { makeProvider: Any }, budget?: Any) => gate.createLekhaModelGate({ makeProvider: f.makeProvider, ...(budget ? { budget } : {}) });
const capped = (costMicroUsdCap: number, commands: number | null = null, dayMicroUsd = 1e12, now?: () => Date) => cost?.makeLekhaBudget({ capsOf: () => ({ costMicroUsd: costMicroUsdCap, dayMicroUsd, commands }), ...(now ? { now } : {}) });
const call = async (g: Any, tenantId: string, taskId: unknown, tier = "mid", msgs: Any = MSG, opts?: Any): Promise<Any> => {
  const m = await g({ tenantId, tier, taskId });
  if (!m.ok) return { refused: m.reason, err: { reason: m.reason } };
  let rep: Any = null; const err = await errOf(async () => { rep = await m.model.chat(msgs, opts); });
  return { rep, err };
};
const CAP = 27_777_777, DAY = 2_777_777; // 1,000 · 100 บาท ÷ 36

try {
  chk("LAI-8.0", "มี src/lib/ai/lekha/cost.ts (makeLekhaBudget · lekhaSpendOf · lekhaUsageOf · worstCallMicroUsd)", ["makeLekhaBudget", "lekhaSpendOf", "lekhaUsageOf", "worstCallMicroUsd"].every((k) => typeof cost?.[k] === "function"));
  const A = await mk("a"), B = await mk("b"), OFF = await mk("off", false);

  await group("LAI-8.1", "นับครั้ง", async () => {
    const f = fakeMaker(); const g = gateOf(f);
    const t1 = await task(A);
    const before = await cost?.lekhaSpendOf(A);
    await call(g, A, t1); await call(g, A, t1); await call(g, A, t1, "large");
    const w = await row(t1); const s1 = await cost?.lekhaSpendOf(A);
    chk("LAI-8.1a", "เปิดงานเฉย ๆ = 0 · งานเดียวเรียกโมเดล 3 รอบ = 1 ครั้ง", before?.commands === 0 && s1?.commands === 1, [before, s1]);
    chk("LAI-8.1b", "ยอดจริงสะสมลงแถวงาน (เงิน · token · รอบ · ระดับล่าสุด)", w.rounds === 3 && w.tokensIn === 3000 && w.tokensOut === 300 && w.cacheWrite === 600 && w.cacheRead === 900 && w.costMicroUsd === ONE * 2 + costMicroUsd(LARGE, 1000, 100, { write: 200, read: 300 }) && w.tier === "large" && w.model === LARGE, w);
    await T.finishTask(act(A), t1, { kind: "ASK", answer: "สาขาไหน", askOptions: ["ก", "ข"] });
    await T.markStep(act(A), t1, "ต่อ"); await call(g, A, t1); await T.finishTask(act(A), t1, { kind: "ANSWER", answer: "ok" });
    chk("LAI-8.1c", "ตอบคำถามกลับในงานเดิม = ไม่นับเพิ่ม", (await cost?.lekhaSpendOf(A))?.commands === 1 && (await row(t1)).rounds === 4);
    const p = await task(A, { resultKind: "PROPOSAL", status: "DONE" }); await T.recordDecision(act(A), p, "CONFIRMED"); const c = await task(A); await T.cancelTask(act(A), c);
    chk("LAI-8.1d", "ยืนยัน/หยุดก่อนเรียกโมเดล = 0", (await cost?.lekhaSpendOf(A))?.commands === 1);
    await call(g, A, await task(A));
    chk("LAI-8.1e", "ตัวคุมบวก: คำสั่งที่สอง = 2 ครั้ง", (await cost?.lekhaSpendOf(A))?.commands === 2);
    const before2 = (await row(t1)).costMicroUsd;
    const t2 = await task(A); await call(g, A, t2); await T.finishTask(act(A), t2, { kind: "ANSWER", answer: "x", usage: { costMicroUsd: 1, tokensIn: 1, rounds: 0 } });
    const w2 = await row(t2);
    chk("LAI-8.1f", "🔴 ผู้เรียกบันทึกผลด้วยยอดต่ำกว่าจริง/ไม่บอกระดับ = ยอดที่ประตูจดไว้ไม่ลด", before2 > 0 && w2.costMicroUsd === ONE && w2.tokensIn === 1000 && w2.rounds === 1 && w2.tier === "mid" && w2.model === MID, w2);
  });

  await group("LAI-8.2", "เต็มแล้วไม่เรียกโมเดล", async () => {
    const D = await mk("full");
    await spent(D, CAP, otherDay(), 3);
    const f = fakeMaker(); const g = gateOf(f);
    const t = await task(D); const r = await call(g, D, t);
    chk("LAI-8.2a", "🔴 ค่าเริ่มต้น 1,000 บาท/เดือน (ประตูจริง): ใช้ครบ = ไม่เรียกโมเดล เหตุ cap_month พร้อมวันเริ่มรอบใหม่", r.err?.name === "LekhaAiBudgetError" && r.err.reason === "cap_month" && r.err.resetAt > new Date() && /[ก-๙]/.test(r.err.message) && f.calls.length === 0, [r.err?.name, r.err?.reason, f.calls.length]);
    const room = await call(g, D, await task(D, { roomId: "room1", messageId: "m1", status: "RUNNING" }));
    const job = await call(g, D, await task(D, { source: "JOB", jobId: "job1" }), "large");
    chk("LAI-8.2b", "🔴 งานในห้อง/งานตั้งเวลา/ระดับใหญ่ ไม่มีทางข้ามเพดาน (ต่างจากห้องเลขาเดิม)", room.err?.reason === "cap_month" && job.err?.reason === "cap_month" && f.calls.length === 0, [room.err?.reason, job.err?.reason, f.calls.length]);
    const w = await row(t);
    chk("LAI-8.2c", "ปฏิเสธ = ไม่นับ ไม่มียอด ไม่มีแถวจองค้าง", w.rounds === 0 && w.costMicroUsd === 0 && (await holds(D)).length === 0, w);
    const E = await mk("near"); await spent(E, CAP - 10, otherDay());
    const near = await call(g, E, await task(E));
    chk("LAI-8.2d", "เหลือน้อยกว่ายอดแย่ที่สุดของครั้งนี้ = ไม่เรียก (ไม่ปล่อยให้ทะลุ)", near.err?.reason === "cap_month" && f.calls.length === 0, near.err?.reason);
    const F = await mk("ok"); await spent(F, CAP - 1_000_000, otherDay());
    chk("LAI-8.2e", "ตัวคุมบวก: ยังเหลือพอ = เรียกได้", (await call(g, F, await task(F))).rep?.text === "ตอบ" && f.calls.length === 1);
    const G = await mk("cmd"); const gc = gateOf(f, capped(CAP, 2)); const n0 = f.calls.length;
    const g1 = await task(G); await call(gc, G, g1); await call(gc, G, await task(G)); const third = await call(gc, G, await task(G)); const again = await call(gc, G, g1);
    chk("LAI-8.2f", "เพดานจำนวนครั้ง (ถ้าตั้ง): ครั้งที่ 3 ไม่เรียก เหตุ cap_commands · งานที่นับแล้วทำต่อได้", third.err?.reason === "cap_commands" && again.rep?.text === "ตอบ" && f.calls.length === n0 + 3, [third.err?.reason, again.err?.reason, f.calls.length - n0]);
    const H = await mk("tier"); const f2 = fakeMaker((t) => (t.slot === "mid" ? new Error("AI provider ตอบว่าง") : { text: "ใหญ่", model: "x", ...USAGE }));
    const wm = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 0, wl = cost?.worstCallMicroUsd(LARGE, MSG, undefined, 1024) ?? 0;
    const sw = await call(gateOf(f2, capped(wm + wl - 1)), H, await task(H));
    chk("LAI-8.2g", "กลางตอบว่างแล้วยกไประดับใหญ่ = จองใหม่ตามราคาระดับใหญ่ ไม่พอ = ไม่ยิงระดับใหญ่", sw.err?.reason === "cap_month" && f2.calls.length === 1, [sw.err?.reason, f2.calls.map((c) => c.slot)]);
    const H2 = await mk("tier2"); const up = await call(gateOf(f2), H2, await task(H2));
    chk("LAI-8.2h", "ตัวคุมบวก: เพดานพอ = ยกไประดับใหญ่ได้", up.rep?.text === "ใหญ่" && up.rep.served.slot === "large", up);
  });

  await group("LAI-8.3", "แข่งกันจอง", async () => {
    const R = await mk("race"); const worst = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000;
    const slow = fakeMaker(async () => { await new Promise((r) => setTimeout(r, 4_000)); return { text: "ตอบ", model: "x", ...USAGE }; });
    const ids = await Promise.all(Array.from({ length: 8 }, () => task(R)));
    const out = await Promise.all(ids.map((id) => call(gateOf(slow, capped(worst)), R, id)));
    chk("LAI-8.3a", "🔴 เหลือที่เดียว สั่งพร้อมกัน 8 = เรียกโมเดลครั้งเดียว ที่เหลือ busy (ยังไม่ได้ใช้จริง)", slow.calls.length === 1 && out.filter((o) => o.rep).length === 1 && out.filter((o) => o.err?.reason === "busy").length === 7, [slow.calls.length, out.map((o) => o.err?.reason ?? o.err?.name ?? "ok")]);
    const R2 = await mk("race2"); const slow2 = fakeMaker(async () => { await new Promise((r) => setTimeout(r, 4_000)); return { text: "ตอบ", model: "x", ...USAGE }; });
    const ids2 = await Promise.all(Array.from({ length: 6 }, () => task(R2)));
    const out2 = await Promise.all(ids2.map((id) => call(gateOf(slow2, capped(CAP, 1)), R2, id)));
    chk("LAI-8.3b", "เพดานจำนวนครั้งเหลือ 1 สั่งพร้อมกัน 6 = ผ่านหนึ่ง", slow2.calls.length === 1 && out2.filter((o) => o.err?.reason === "busy").length === 5, [slow2.calls.length, out2.map((o) => o.err?.reason ?? "ok")]);
    const R3 = await mk("race3"); const same = await task(R3); const f3 = fakeMaker();
    await Promise.all([1, 2, 3, 4, 5].map(() => call(gateOf(f3), R3, same)));
    const w = await row(same);
    chk("LAI-8.3c", "งานเดียวเรียกพร้อมกัน 5 = ยอดไม่หาย นับ 1 ครั้ง ไม่มียอดจองค้าง", w.costMicroUsd === ONE * 5 && w.rounds === 5 && (await cost?.lekhaSpendOf(R3))?.commands === 1 && (await cost?.lekhaSpendOf(R3))?.heldMicroUsd === 0 && (await holds(R3)).length === 0, w);
  });

  await group("LAI-8.4", "เรียกล้ม: คืน หรือ นับไว้", async () => {
    const F = await mk("fail"); const worst = (cost?.worstCallMicroUsd(LARGE, MSG, undefined, 1024) ?? 1000) as number;
    const http = (n: number) => () => new provider.AiProviderHttpError(n, "x");
    const netErr = (code: string, syscall?: string) => () => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(code), { code, ...(syscall ? { syscall } : {}) }) });
    const happy = () => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new AggregateError([Object.assign(new Error("a"), { code: "ETIMEDOUT", syscall: "connect" }), Object.assign(new Error("b"), { code: "ENETUNREACH", syscall: "connect" })]), { code: "ETIMEDOUT" }) });
    let seen = -1, total = 0;
    const run = async (behave: () => Any) => { await calm(F); const f = fakeMaker(async () => { seen = (await cost?.lekhaSpendOf(F))?.heldMicroUsd ?? -1; return behave(); }); const t = await task(F); const r = await call(gateOf(f, capped(1e12)), F, t, "large"); const w = await row(t); return [r.err?.name, f.calls.length, w.rounds, w.costMicroUsd, (await holds(F)).length]; };
    const free: [string, () => Any][] = [...[400, 401, 402, 403, 404, 413, 422, 429, 500, 502, 503, 504, 529].map((n): [string, () => Any] => [String(n), http(n)]), ...["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"].map((c): [string, () => Any] => [c, netErr(c)]), ...["ETIMEDOUT", "EHOSTUNREACH", "ENETUNREACH"].map((c): [string, () => Any] => [`${c} ตอนต่อ`, netErr(c, "connect")]), ["ต่อไม่ติดทุกที่อยู่", happy]];
    const res: Any[] = []; for (const [n, b] of free) res.push([n, ...(await run(b))]);
    chk("LAI-8.4a", `แน่ใจว่าไม่ถูกคิดเงิน ${free.length} แบบ (4xx · 5xx ที่ผู้ให้บริการตอบเอง · ต่อไม่ติด): คืนยอดจอง ไม่มีเงิน ไม่นับครั้ง`, res.every((r) => r[1] === "LekhaAiUnavailableError" && r[2] === 1 && r[3] === 0 && r[4] === 0 && r[5] === 0) && (await cost?.lekhaSpendOf(F))?.costMicroUsd === 0, res);
    chk("LAI-8.4b", "ตัวคุมบวก: ระหว่างเรียกมียอดจองอยู่จริง", seen === worst, seen);
    const unsure: [string, () => Any][] = [["หมดเวลา", () => new DOMException("The operation was aborted due to timeout", "TimeoutError")], ...[408, 520, 524].map((n): [string, () => Any] => [String(n), http(n)]), ...["ECONNRESET", "UND_ERR_SOCKET", "UND_ERR_BODY_TIMEOUT"].map((c): [string, () => Any] => [c, netErr(c)]), ["ETIMEDOUT ตอนอ่าน", netErr("ETIMEDOUT", "read")], ["ETIMEDOUT ไม่บอกช่วง", netErr("ETIMEDOUT")], ["ปฏิเสธ", () => new Error("AI ปฏิเสธคำขอนี้ (x)")], ["ตอบว่าง", () => new Error("AI provider ตอบว่าง")], ["ไม่รู้จัก", () => new Error("อะไรไม่รู้")]];
    const res2: Any[] = []; for (const [n, b] of unsure) { res2.push([n, ...(await run(b))]); total += worst; }
    chk("LAI-8.4c", `🔴 ผลไม่แน่ชัด ${unsure.length} แบบ: ลงยอดจองเป็นยอดใช้ (แถวงาน + ยอดเดือน + ยอดวัน) ไม่นับครั้ง ไม่มียอดจองค้าง`, res2.every((r) => r[1] === "LekhaAiUnavailableError" && r[2] === 1 && r[3] === 0 && r[4] === worst && r[5] === 0) && (await cost?.lekhaSpendOf(F))?.costMicroUsd === total && (await cost?.lekhaSpendOf(F))?.dayMicroUsd === total && (await cost?.lekhaSpendOf(F))?.commands === 0, [res2, worst, total]);
    const B2 = await mk("build"); const bt = await task(B2); const be = await call(gate.createLekhaModelGate({ makeProvider: () => { throw new Error("สร้างไม่ได้"); } }), B2, bt);
    chk("LAI-8.4d", "ล้มก่อนส่ง (สร้างผู้ให้บริการไม่ได้) = คืน", be.err?.name === "LekhaAiUnavailableError" && (await row(bt)).costMicroUsd === 0 && (await holds(B2)).length === 0, be.err?.name);
    const N = await mk("netuse"); const out: Any[] = [];
    const usage = { input_tokens: 1000, output_tokens: 7, cache_creation_input_tokens: 200, cache_read_input_tokens: 300 };
    const real = costMicroUsd(LARGE, 1000, 7, { write: 200, read: 300 });
    for (const body of [{ stop_reason: "refusal", content: [], usage }, { content: [], usage }, { content: [{ type: "text", text: "ได้" }], usage }, { stop_reason: "refusal", content: [] }]) {
      fakeNet = () => Response.json(body); const t = await task(N); await call(gate.createLekhaModelGate({}), N, t, "large"); fakeNet = null; const w = await row(t); out.push([w.costMicroUsd, w.rounds]);
    }
    chk("LAI-8.4e", "🔴 คลาสผู้ให้บริการจริง + เครือข่ายปลอม: โมเดลปฏิเสธ/ตอบว่างแต่บอกยอดใช้ = ยอดจริง · ไม่บอก = ยอดจอง · ตอบปกติ = ยอดจริงไม่ซ้ำ", J(out) === J([[real, 0], [real, 0], [real, 1], [worst, 0]]), [out, real, worst]);
    process.env.SHARK_ANTHROPIC_KEY = "คีย์เพี้ยน"; const LK = await mk("local"); const lt = await task(LK); let hit = 0; fakeNet = () => { hit++; return new Response("x", { status: 200 }); };
    const le = await call(gate.createLekhaModelGate({}), LK, lt, "large"); fakeNet = null; process.env.SHARK_ANTHROPIC_KEY = "qc-fake-an";
    chk("LAI-8.4g", "คำขอผิดรูปตั้งแต่ในเครื่อง (ก่อนส่ง) = คืน ไม่ถึงเครือข่าย", le.err?.name === "LekhaAiUnavailableError" && hit === 0 && (await row(lt)).costMicroUsd === 0 && (await holds(LK)).length === 0, [le.err?.name, hit, (await row(lt)).costMicroUsd]);
    const C = await mk("cancel"); const t = await task(C);
    const stop = fakeMaker(async () => { await T.cancelTask(act(C), t); return { text: "ช้า", model: "x", ...USAGE }; });
    const g = gateOf(stop); await call(g, C, t); const after = await call(g, C, t); const w = await row(t);
    chk("LAI-8.4f", "คนสั่งหยุดระหว่างเรียก: ยอดจริงยังลง ยอดจองคืน และครั้งถัดไปของงานนั้นไม่เรียก", w.status === "CANCELLED" && w.costMicroUsd === ONE && (await holds(C)).length === 0 && after.err?.reason === "bad_task" && stop.calls.length === 1, [w, after.err?.reason]);
  });

  await group("LAI-8.5", "ยอดจองค้าง (กระบวนการตาย)", async () => {
    const S = await mk("stale"); const worst = (cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000) as number;
    const b = capped(worst * 2 - 1), deadTask = await task(S);
    const dead = await b?.reserve({ tenantId: S, taskId: deadTask, model: MID, worstMicroUsd: worst });
    const f = fakeMaker();
    const r1 = await call(gateOf(f, b), S, await task(S));
    chk("LAI-8.5a", "ตัวคุมบวก: ยอดจองที่ยังไม่หมดอายุกันที่ไว้ (คนอื่นได้เหตุ busy ไม่ใช่เต็มเดือน)", !!dead && r1.err?.reason === "busy" && f.calls.length === 0 && (await cost?.lekhaSpendOf(S))?.heldMicroUsd === worst && (await cost?.lekhaSpendOf(S))?.costMicroUsd === 0, r1.err?.reason);
    await P.lekhaAiTask.updateMany({ where: { tenantId: S, userId: "__hold__" }, data: { createdAt: new Date(Date.now() - (cost?.HOLD_TTL_MS ?? 0) - 1_000) } });
    const r2 = await call(gateOf(f, capped(worst * 3)), S, await task(S)); const s = await cost?.lekhaSpendOf(S); const dr = await row(deadTask);
    chk("LAI-8.5b", "🔴 ตายระหว่างเรียก (ไม่รู้ว่าถูกคิดเงินไหม): เลยอายุ = แถวจองหาย กลายเป็นยอดใช้ของงานและวันนั้น ไม่ใช่ยอดจองถาวร", r2.rep?.text === "ตอบ" && (await holds(S)).length === 0 && s?.heldMicroUsd === 0 && s?.costMicroUsd === worst + ONE && dr.costMicroUsd === worst && dr.rounds === 0, [r2.err?.reason, s, dr?.costMicroUsd]);
    chk("LAI-8.5c", "อายุยอดจองยาวกว่าเวลาสูงสุดของการเรียกหนึ่งครั้ง", cost?.HOLD_TTL_MS >= provider.PROVIDER_FETCH_TIMEOUT_MS * 2, cost?.HOLD_TTL_MS);
    await b?.settle(dead, { ...USAGE }, "mid", "answered"); const s2 = await cost?.lekhaSpendOf(S);
    chk("LAI-8.5d", "ผลจริงมาหลังถูกกวาด: แทนยอดประมาณด้วยยอดจริง ลง token และนับครั้ง ไม่บวกซ้ำ", (await row(deadTask)).costMicroUsd === ONE && (await row(deadTask)).tokensIn === 1000 && (await row(deadTask)).rounds === 1 && s2?.costMicroUsd === ONE * 2 && s2?.commands === 2, [await row(deadTask), s2]);
  });

  await group("LAI-8.6", "ไม่ปนข้ามร้าน · งานใช้ไม่ได้", async () => {
    const X = await mk("x"), Y = await mk("y"); await spent(X, CAP, otherDay(), 1);
    const f = fakeMaker(); const g = gateOf(f); const ty = await task(Y);
    const [rx, ry] = await Promise.all([call(g, X, await task(X)), call(g, Y, ty)]);
    chk("LAI-8.6a", "ร้านหนึ่งเต็ม อีกร้านยังเรียกได้ ยอดแยกกัน", rx.err?.reason === "cap_month" && ry.rep?.text === "ตอบ" && (await cost?.lekhaSpendOf(Y))?.costMicroUsd === ONE && (await cost?.lekhaSpendOf(X))?.costMicroUsd === CAP, [rx.err?.reason, ry.err?.reason]);
    const n0 = f.calls.length; const done = await task(Y, { status: "DONE" }), wiped = await task(Y, { wipedAt: new Date() });
    const bad = []; for (const v of [await task(B), undefined, null, "", { not: "" }, `${TAG}-ghost`, done, wiped]) bad.push((await call(g, Y, v)).err?.reason);
    chk("LAI-8.6b", "🔴 งานของร้านอื่น/ไม่บอกงาน/งานจบแล้ว/ถูกล้าง = bad_task ไม่เรียกโมเดล", bad.every((r) => r === "bad_task") && f.calls.length === n0, bad);
  });

  await group("LAI-8.7", "ร้านที่ไม่ได้เปิด", async () => {
    const f = fakeMaker(); const g = gateOf(f); const t = await task(OFF); const r = await call(g, OFF, t);
    chk("LAI-8.7a", "ไม่เปิด = ไม่เรียก ไม่นับ ไม่จอง", r.refused === "not_allowed" && f.calls.length === 0 && (await row(t)).rounds === 0 && (await holds(OFF)).length === 0 && (await cost?.lekhaSpendOf(OFF))?.commands === 0, r);
    const Z = await mk("pause"); const m = await g({ tenantId: Z, tier: "mid", taskId: await task(Z) });
    await P.lekhaAiShop.update({ where: { tenantId: Z }, data: { pausedAt: new Date() } });
    const e = await errOf(() => m.model.chat(MSG));
    chk("LAI-8.7b", "พักหลังได้โมเดล = ไม่จอง ไม่เรียก", e?.name === "LekhaAiOffError" && f.calls.length === 0 && (await holds(Z)).length === 0, e?.name);
  });

  await group("LAI-8.8", "รอบเดือนเวลาไทย · สิ่งที่จอเห็น", async () => {
    const M = await mk("month"); let clock = new Date("2031-01-31T16:59:59.999Z"); const g = gateOf(fakeMaker(), capped(1e12, null, 1e12, () => clock)); const mt = await task(M);
    await call(g, M, mt); clock = new Date("2031-01-31T17:00:00.000Z"); await call(g, M, mt); await call(g, M, mt); clock = new Date("2031-02-28T17:00:00.000Z"); await call(g, M, await task(M));
    const at = (x: string) => cost?.lekhaSpendOf(M, new Date(x));
    const [jan, feb, mar] = [await at("2031-01-31T16:59:59Z"), await at("2031-02-01T12:00:00Z"), await at("2031-03-15T00:00:00Z")];
    chk("LAI-8.8a", "เปลี่ยนรอบเที่ยงคืนไทยวันที่ 1 (17:00 UTC) ตามเวลาที่เรียกจริง · งานข้ามเดือนนับ 1 ครั้งในเดือนที่เริ่ม", jan?.costMicroUsd === ONE && feb?.costMicroUsd === ONE * 2 && mar?.costMicroUsd === ONE && jan.commands === 1 && feb.commands === 0 && mar.commands === 1 && feb?.resetAt.toISOString() === "2031-02-28T17:00:00.000Z" && jan?.resetAt.toISOString() === "2031-01-31T17:00:00.000Z", [jan, feb, mar]);
    chk("LAI-8.8b", "ยอดวันแยกตามวันไทย", jan?.dayMicroUsd === ONE && feb?.dayMicroUsd === ONE * 2 && mar?.dayMicroUsd === 0 && feb.dayResetAt.toISOString() === "2031-02-01T17:00:00.000Z", [jan, feb, mar]);
    const V = await mk("view"); await spent(V, Math.floor(CAP / 2), otherDay(), 1);
    const u = await cost?.lekhaUsageOf(V);
    chk("LAI-8.8c", "จอได้เฉพาะ % ระดับ วันเริ่มรอบใหม่ และวันนี้เต็มหรือยัง ไม่มีตัวเงิน/จำนวนครั้ง/รายคน", J(Object.keys(u ?? {}).sort()) === J(["dayFull", "dayResetAt", "level", "percent", "resetAt"]) && u.percent === 49 && u.level === "ok" && u.dayFull === false, u);
    await spent(V, Math.ceil(CAP * 0.8), otherDay()); const u80 = await cost?.lekhaUsageOf(V); await spent(V, CAP * 2, otherDay()); const uf = await cost?.lekhaUsageOf(V); await spent(V, 0, otherDay()); await spent(V, DAY); const ud = await cost?.lekhaUsageOf(V);
    chk("LAI-8.8d", "80% = near · ครบ/เกิน = full 100 · เต็มวันแต่ไม่เต็มเดือน = dayFull", u80?.level === "near" && u80.percent === 80 && uf?.level === "full" && uf.percent === 100 && ud?.dayFull === true && ud.level === "ok" && ud.percent === 9, [u80, uf, ud]);
    const min = cost?.MIN_ROOM_MICRO ?? 0; await spent(V, DAY - min + 1); const edge = await cost?.lekhaUsageOf(V); await spent(V, DAY - min); const under = await cost?.lekhaUsageOf(V);
    await spent(V, 0); await spent(V, CAP - min + 1, otherDay()); const medge = await cost?.lekhaUsageOf(V); await spent(V, -500, otherDay()); const neg = await cost?.lekhaUsageOf(V);
    chk("LAI-8.8g", "เหลือน้อยกว่าคำสั่งทั่วไปหนึ่งครั้ง = บอกว่าเต็ม (ทั้งวันและเดือน) ให้ตรงกับที่จะถูกปฏิเสธ · % ไม่ติดลบ", min > 0 && edge?.dayFull === true && under?.dayFull === false && medge?.level === "full" && medge.percent === 100 && neg?.percent === 0 && neg.level === "ok", [min, edge, under, medge, neg]);
    const O = await mk("old"); const last = new Date(Date.now() - 40 * 86_400_000); await spent(O, CAP, last); const ot = await task(O, { createdAt: last, status: "WAITING" });
    chk("LAI-8.8e", "งานค้างจากเดือนก่อนที่เต็มแล้ว ทำต่อเดือนนี้ได้ และยอดลงเดือนนี้", (await call(gateOf(fakeMaker()), O, ot)).rep?.text === "ตอบ" && (await cost?.lekhaSpendOf(O))?.costMicroUsd === ONE && (await cost?.lekhaSpendOf(O, last))?.costMicroUsd === CAP);
    chk("LAI-8.8f", "เพดานเริ่มต้น = 1,000 บาท/เดือน · 100 บาท/วัน · ไม่จำกัดจำนวนครั้ง", J((await cost?.lekhaSpendOf(O))?.caps) === J({ costMicroUsd: CAP, dayMicroUsd: DAY, commands: null }), (await cost?.lekhaSpendOf(O))?.caps);
  });

  await group("LAI-8.14", "เพดานต่อวัน", async () => {
    const D = await mk("day"); const f = fakeMaker(); await spent(D, DAY);
    const t = await task(D); const r = await call(gateOf(f), D, t);
    chk("LAI-8.14a", "🔴 ค่าเริ่มต้น 100 บาท/วัน (ประตูจริง): เต็มวัน = cap_day ไม่เรียก · เวลาเปิดใหม่ = เที่ยงคืนไทยถัดไป · ข้อความต่างจากเต็มเดือน", r.err?.reason === "cap_day" && /พรุ่งนี้/.test(r.err.message) && ymd(r.err.resetAt) === ymd(new Date(Date.now() + 86_400_000)) && r.err.resetAt.toISOString().endsWith("T17:00:00.000Z") && f.calls.length === 0, [r.err?.reason, r.err?.resetAt]);
    const E = await mk("day2"); let clock = new Date("2031-05-10T16:59:00Z"); const g = gateOf(f, capped(CAP, null, DAY, () => clock)); await spent(E, DAY, clock);
    const et = await task(E); const no = await call(g, E, et); clock = new Date("2031-05-10T17:00:00Z"); const yes = await call(g, E, et);
    chk("LAI-8.14b", "งานเดิมที่ติดเพดานเมื่อวาน พรุ่งนี้ทำต่อได้", no.err?.reason === "cap_day" && yes.rep?.text === "ตอบ" && f.calls.length === 1, [no.err?.reason, yes.err?.reason]);
    const B3 = await mk("both"); await spent(B3, CAP); const both = await call(gateOf(f), B3, await task(B3));
    chk("LAI-8.14c", "เต็มทั้งวันและเดือน = บอกเดือน (พรุ่งนี้ก็ยังใช้ไม่ได้)", both.err?.reason === "cap_month", both.err?.reason);
    const R = await mk("dayrace"); const worst = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000; const slow = fakeMaker(async () => { await new Promise((x) => setTimeout(x, 4_000)); return { text: "ตอบ", model: "x", ...USAGE }; });
    const ids = await Promise.all([1, 2, 3, 4, 5].map(() => task(R))); const out = await Promise.all(ids.map((id) => call(gateOf(slow, capped(CAP, null, worst)), R, id)));
    chk("LAI-8.14d", "แข่งกันจองที่สุดท้ายของวัน 5 = ผ่านหนึ่ง", slow.calls.length === 1 && out.filter((o) => o.err?.reason === "busy").length === 4, [slow.calls.length, out.map((o) => o.err?.reason ?? "ok")]);
  });

  await group("LAI-8.9", "ยอดจอง/ยอดจริง", async () => {
    const W = cost?.worstCallMicroUsd as Any;
    const thai = [{ role: "system", content: "ระบบ".repeat(500) }, { role: "user", content: "ยอดขายเดือนนี้".repeat(300) }];
    const tools = [{ name: "t", description: "ค้นหา".repeat(200), parameters: { type: "object" } }];
    const chars = 2000 + 14 * 300 + 1000;
    chk("LAI-8.9a", "ยอดแย่ที่สุด ≥ 2 token ต่ออักษรไทยทุกตัว (ระบบ+คำสั่ง+เครื่องมือ) + คำตอบเต็มเพดาน", W?.(LARGE, thai, tools, 1024) >= costMicroUsd(LARGE, 0, 1024, { write: chars * 2 }), W?.(LARGE, thai, tools, 1024));
    const img = (n: number) => [{ role: "user", content: "x", imageUrls: Array.from({ length: n }, () => `data:image/png;base64,${"A".repeat(2_000_000)}`) }];
    chk("LAI-8.9b", "รูปคิดต่อใบ ไม่ใช่ตามขนาดไฟล์ · รูปเต็มจำนวนที่รับ + คำตอบยาวปกติ ระดับใหญ่ ไม่ถึง 1 ใน 7 ของเพดานวัน", W?.(LARGE, img(5), undefined, 1024) >= costMicroUsd(LARGE, 5 * 4_800, 0) && W?.(LARGE, img(5), undefined, 1024) < DAY / 7 && W?.(LARGE, img(2), undefined, 1) < W?.(LARGE, img(5), undefined, 1), W?.(LARGE, img(5), undefined, 1024));
    const K = await mk("max"); const f = fakeMaker(); const g = gateOf(f); const got: Any[] = [];
    for (const v of [undefined, 300, NaN, -5, 1e9]) { await call(g, K, await task(K), "mid", MSG, { maxTokens: v }); got.push(f.calls.at(-1)?.opts?.maxTokens); }
    chk("LAI-8.9c", "ความยาวคำตอบที่ส่งจริง = ค่าที่ใช้คิดยอดจอง (ค่าเพี้ยนไม่หลุดไป)", got[0] === 1024 && got[1] === 300 && got.every((x) => Number.isInteger(x) && x > 0 && x <= 32_000), got);
    const Q = await mk("nousage"); const nf = fakeMaker(() => ({ text: "ตอบ", model: "x", tokensIn: 0, tokensOut: 0 })); const qt = await task(Q); await call(gateOf(nf), Q, qt);
    chk("LAI-8.9d", "ผู้ให้บริการไม่บอกยอดใช้ = คิดเท่ายอดจอง ไม่ใช่ฟรี", (await row(qt)).costMicroUsd === W?.(MID, MSG, undefined, 1024) && (await row(qt)).rounds === 1, (await row(qt)).costMicroUsd);
    const V = await mk("over"); const big = fakeMaker(() => ({ text: "ตอบ", model: "x", tokensIn: 5_000_000, tokensOut: 0 })); const vt = await task(V); await call(gateOf(big), V, vt);
    chk("LAI-8.9e", "ใช้จริงมากกว่าที่จอง = ลงยอดจริงเต็ม", (await row(vt)).costMicroUsd === 5_000_000, (await row(vt)).costMicroUsd);
  });

  await group("LAI-8.10", "ฐานล้ม", async () => {
    const Z = await mk("db"); const f = fakeMaker(); const g = gateOf(f); const t = await task(Z);
    const m = await g({ tenantId: Z, tier: "mid", taskId: t });
    fault.fail = /pg_advisory_xact_lock/; const e = await errOf(() => m.model.chat(MSG)); clearFault();
    chk("LAI-8.10a", "🔴 จองไม่ได้เพราะฐานล้ม = ไม่เรียกโมเดล (unreadable) ไม่มีเนื้อ error ดิบ", e?.name === "LekhaAiBudgetError" && e.reason === "unreadable" && f.calls.length === 0 && !/qc:|canceling/.test(e.message), [e?.name, e?.reason, f.calls.length]);
    fault.fail = /^\s*UPDATE "LekhaAiTask" SET/; fault.failTimes = 1; const r = await call(g, Z, t); const hit = fault.hits; clearFault();
    chk("LAI-8.10b", "จดยอดจริงล้มครั้งแรก = ลองซ้ำ ยอดลงครั้งเดียว คำตอบไม่หาย", hit > 0 && r.rep?.text === "ตอบ" && (await row(t)).costMicroUsd === ONE && (await holds(Z)).length === 0, [hit, r.err?.name, await row(t)]);
    const t2 = await task(Z); fault.fail = /^\s*UPDATE "LekhaAiTask" SET/; fault.failTimes = Infinity; const r2 = await call(g, Z, t2); clearFault();
    chk("LAI-8.10c", "จดยอดจริงไม่ได้เลย = ยอดจองยังกันที่ไว้จนหมดอายุ + มีบันทึกเหตุการณ์ · คำตอบไม่หาย", r2.rep?.text === "ตอบ" && (await holds(Z)).length === 1 && (await cost?.lekhaSpendOf(Z))?.heldMicroUsd > 0 && (await row(t2)).costMicroUsd === 0 && (await prisma.opsEvent.count({ where: { tenantId: Z, source: "lekha-ai" } })) > 0, [r2.err?.name, (await holds(Z)).length]);
  });

  await group("LAI-8.11", "โครงสร้าง", async () => {
    const dir = join(ROOT, "src/lib/ai/lekha");
    /** ข้อผิดของไฟล์หนึ่ง + จุดที่แตะ chat + จุดที่ยิงเครือข่าย — ตรวจจากต้นไม้ไวยากรณ์ คอมเมนต์จึงไม่นับ */
    const scan = (f: string, src: string) => {
      const bad: string[] = []; const chats: string[] = []; const nets: string[] = [];
      const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true);
      const line = (n: ts.Node) => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const isReserve = (n: ts.Node) => ts.isAwaitExpression(n) && ts.isCallExpression(n.expression) && n.expression.expression.getText() === "budget.reserve";
      const visit = (n: ts.Node) => {
        const lit = (e: ts.Node | undefined) => (e && ts.isStringLiteralLike(e) ? e.text : null);
        const spec = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier ? lit(n.moduleSpecifier) : ts.isCallExpression(n) && (n.expression.kind === ts.SyntaxKind.ImportKeyword || n.expression.getText() === "require") ? lit(n.arguments[0]) : null;
        if (spec && /(^|\/)provider$/.test(spec) && f !== "model-gate.ts" && !(ts.isImportDeclaration(n) && n.importClause?.isTypeOnly)) bad.push(`${line(n)} หยิบผู้ให้บริการนอกประตู`);
        if (spec && /(^(\.\.\/)+|\/ai\/)(service|scheduled|analyst|credit|router|secretary\/(worker|rooms|inbox|quota))$/.test(spec)) bad.push(`${line(n)} ใช้ทางเรียกโมเดล/โควตาเดิม ${spec}`);
        if (spec && /^(node:)?(https?|http2|net|tls)$|^(undici|axios|node-fetch|got)$|@anthropic-ai/.test(spec)) bad.push(`${line(n)} ใช้ตัวยิงเครือข่าย ${spec}`);
        // แตะ chat ทุกแบบ: p.chat · p["chat"] · const { chat } = p
        const chat = (ts.isPropertyAccessExpression(n) && n.name.text === "chat") || (ts.isElementAccessExpression(n) && lit(n.argumentExpression) === "chat") || (ts.isBindingElement(n) && (n.propertyName ?? n.name).getText() === "chat");
        if (chat) {
          chats.push(line(n));
          let fn: ts.Node = n; while (fn.parent && !ts.isFunctionLike(fn)) fn = fn.parent;
          let before = false; const look = (x: ts.Node) => { if (isReserve(x) && x.end <= n.getStart()) before = true; ts.forEachChild(x, look); }; look(fn);
          if (!before) bad.push(`${line(n)} เรียกก่อนจอง`);
        }
        if ((ts.isIdentifier(n) && n.text === "fetch") || (ts.isElementAccessExpression(n) && lit(n.argumentExpression) === "fetch")) { nets.push(line(n)); if (f !== "model-gate.ts") bad.push(`${line(n)} ยิงเครือข่ายนอกประตู`); }
        if (ts.isIdentifier(n) && n.text === "makeLekhaBudget" && f !== "cost.ts") bad.push(`${line(n)} สร้างเพดานเอง (เสียบเพดานได้)`);
        ts.forEachChild(n, visit);
      };
      visit(sf); return { bad, chats, nets };
    };
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.[cm]?tsx?$/.test(f));
    const all = files.map((f) => scan(f, readFileSync(join(dir, f), "utf8")));
    const chats = all.flatMap((a) => a.chats), bad = all.flatMap((a) => a.bad), nets = all.flatMap((a) => a.nets);
    chk("LAI-8.11a", `🔴 จุดเรียกผู้ให้บริการใต้ lekha/ ทุกชั้น (${files.length} ไฟล์) มีจุดเดียว อยู่ใน model-gate.ts หลังการจอง · จุดยิงเครือข่ายจุดเดียวในไฟล์เดียวกัน`, files.length >= 8 && chats.length === 1 && chats[0]!.startsWith("model-gate.ts") && nets.length === 1 && bad.length === 0, [chats, nets, bad]);
    const probes: [string, string][] = [["x.ts", `import { AnthropicProvider } from "../provider";`], ["x.ts", `const p = await import("@/lib/ai/provider");`], ["x.ts", `async function f(p: any) { await p.chat([]); }`], ["model-gate.ts", `async function f(p: any, budget: any) { await p.chat([]); await budget.reserve({}); }`], ["x.ts", `import { sendMessage } from "../service";`], ["sub/x.ts", `import { sendMessage } from "../../service";`], ["x.ts", `import { canRunAi } from "@/lib/ai/credit";`], ["x.ts", `import { makeLekhaBudget } from "./cost";`], ["x.ts", `const r = await fetch(u);`], ["x.ts", `const r = await globalThis["fetch"](u);`], ["x.ts", `import https from "node:https";`],
      ["model-gate.ts", `async function f(p: any) { /* await budget.reserve( */ const { chat } = p; await chat([]); }`], ["model-gate.ts", `async function f(p: any) { const go = p["chat"]; await go([]); }`], ["model-gate.ts", `async function f(p: any) { const { chat: go } = p; await go([]); }`]];
    chk("LAI-8.11b", "ตัวคุมบวก: ตัวสแกนจับได้ครบ · คำในคอมเมนต์ไม่นับ", probes.every(([f, s]) => scan(f, s).bad.length > 0) && scan("x.ts", `// fetch(x) p.chat(y)\nconst a = 1;`).bad.length === 0, probes.map(([f, s]) => scan(f, s).bad.length));
    const src = readFileSync(join(ROOT, "src/lib/ai/service.ts"), "utf8");
    chk("LAI-8.11c", "ของเดิมไม่ถูกแก้: ทางข้ามเพดานของห้องเลขาเดิมยังอยู่ที่เดิม และไม่เกี่ยวกับ lekha/", /roomWorker \? \(\{ ok: true \} as const\) : await canRunAi/.test(src) && !/lekha\//.test(src));
  });

  await group("LAI-8.12", "แถวจองไม่โผล่ที่ใด", async () => {
    const H = await mk("hide"); const t = await task(H); const b = capped(CAP);
    const h = await b?.reserve({ tenantId: H, taskId: t, model: MID, worstMicroUsd: 5_000 });
    const hs = await holds(H);
    const mine = await T.myTasks(act(H)), work = await T.shopWork(act(H)); const n = (await T.wipeMyTasks(act(H), "all"));
    chk("LAI-8.12a", "ระหว่างจอง: ประวัติ/งานร้าน/ลบข้อความ ไม่เห็นและไม่แตะแถวจอง · แถวจองไม่มีข้อความ ไม่ยินยอมฝึก", !!h && hs.length === 1 && hs[0].commandText === null && hs[0].trainingConsent === false && hs[0].wipedAt !== null && mine.length === 1 && mine[0].id === t && work?.length === 0 && n === 0 && (await holds(H)).length === 1, [hs.length, mine.length, work, n]);
    const s = await cost?.lekhaSpendOf(H);
    chk("LAI-8.12b", "ยอดจองแยกจากยอดจริง ไม่นับเป็นครั้ง", s?.heldMicroUsd === 5_000 && s?.costMicroUsd === 0 && s?.commands === 0, s);
    if (h) await b.release(h, "neutral");
    chk("LAI-8.12c", "คืนแล้วแถวหาย ไม่มียอด", (await holds(H)).length === 0 && (await cost?.lekhaSpendOf(H))?.costMicroUsd === 0);
    await call(gateOf(fakeMaker()), H, t); const led = await P.lekhaAiTask.findMany({ where: { tenantId: H, userId: "__day__" } });
    chk("LAI-8.12d", "สมุดรายวัน: 1 แถวต่อวัน ไม่มีข้อความ ไม่ยินยอมฝึก ไม่โผล่ในประวัติ", led.length === 1 && led[0].commandText === null && led[0].trainingConsent === false && led[0].wipedAt !== null && led[0].costMicroUsd === ONE && (await T.myTasks(act(H))).length === 1 && (await T.shopWork(act(H)))?.length === 0, led);
  });
  await group("LAI-8.15", "สิ่งที่ยังไม่รับ · ใหญ่เกิน · ชั่วคราว · รุ่น · ราคา", async () => {
    const U = await mk("input"); const f = fakeMaker(); const g = gateOf(f); const ut = await task(U);
    const doc = { name: "a", mediaType: "application/pdf", data: "QUJD" };
    const bad: Any[] = [[{ role: "user", content: "x", documents: [doc] }], [{ role: "user", content: "เก่า", documents: [doc] }, { role: "assistant", content: "y" }, { role: "user", content: "ใหม่" }], [{ role: "user", content: "x", imageUrls: ["data:application/pdf;base64,QUJD"] }], [{ role: "user", content: "x", imageUrls: [" DATA:text/html,x"] }]];
    const out: Any[] = []; for (const m of bad) out.push((await call(g, U, ut, "mid", m)).err?.reason);
    chk("LAI-8.15a", "🔴 มีเอกสาร/PDF (รวมในประวัติ และที่แฝงมาในช่องรูป) = unsupported_input ไม่จอง ไม่เรียก", out.every((x) => x === "unsupported_input") && f.calls.length === 0 && (await holds(U)).length === 0 && (await row(ut)).costMicroUsd === 0, [out, f.calls.length]);
    const pics = (n: number) => [{ role: "user", content: "x", imageUrls: Array.from({ length: n }, () => "data:image/png;base64,QUJD") }];
    const okp = await call(g, U, ut, "mid", pics(cost?.IMAGES_MAX ?? 5)), many = await call(g, U, ut, "mid", pics((cost?.IMAGES_MAX ?? 5) + 1));
    chk("LAI-8.15b", "รูปครบจำนวนที่รับ = เรียกได้ · เกินหนึ่งใบ = too_large", cost?.IMAGES_MAX > 0 && okp.rep?.text === "ตอบ" && many.err?.reason === "too_large" && f.calls.length === 1, [okp.err?.reason, many.err?.reason]);
    const big = [{ role: "user", content: "ก".repeat(900_000) }]; const n0 = f.calls.length; const tl = await call(g, U, ut, "large", big);
    const small = await call(gateOf(f, capped(CAP, null, 100)), U, ut);
    chk("LAI-8.15c", "ครั้งเดียวเกินเพดานของร้าน = too_large (รอพรุ่งนี้ก็ไม่ผ่าน) ไม่ใช่ cap_day · ไม่มีวันเริ่มใหม่", tl.err?.reason === "too_large" && small.err?.reason === "too_large" && tl.err.resetAt === null && f.calls.length === n0, [tl.err?.reason, small.err?.reason]);
    const worst = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000; const Q = await mk("busy"); const bd = capped(CAP, null, worst + 10);
    const h = await bd?.reserve({ tenantId: Q, taskId: await task(Q), model: MID, worstMicroUsd: worst }); const wait = await call(gateOf(f, bd), Q, await task(Q)); if (h) await bd.release(h, "neutral"); const go = await call(gateOf(f, bd), Q, await task(Q)); const full = await call(gateOf(f, bd), Q, await task(Q));
    chk("LAI-8.15d", "เต็มเพราะยอดที่คนอื่นจองค้าง = busy · คืนแล้วผ่าน · ใช้จริงจนเต็ม = cap_day", wait.err?.reason === "busy" && go.rep?.text === "ตอบ" && full.err?.reason === "cap_day", [wait.err?.reason, go.err?.reason, full.err?.reason]);
    const M = await mk("model"); const mt = await task(M); const n1 = f.calls.length; const seen: Any[] = [];
    for (const [k, v, tier] of [["LEKHA_AI_MODEL_MID", "claude-zz-9", "mid"], ["LEKHA_AI_MODEL_LARGE", "claude-opus-9", "large"], ["LEKHA_AI_MODEL_LARGE", "openai/gpt-x", "mid"], ["LEKHA_AI_MODEL_MID", "claude-haiku-4-5-evil", "mid"]] as const) { process.env[k] = v; seen.push((await g({ tenantId: M, tier, taskId: mt })).reason); delete process.env[k]; }
    chk("LAI-8.15e", "🔴 รุ่นนอกรายชื่อที่มีราคา = ปฏิเสธตั้งแต่ขอโมเดล (bad_model) ไม่เดาราคา ไม่ข้ามไประดับอื่น", seen.every((x) => x === "bad_model") && f.calls.length === n1 && (await g({ tenantId: M, tier: "mid", taskId: mt })).ok === true, seen);
    const nt = []; for (const v of [undefined, null, "", { not: "" }, 5]) nt.push(await g({ tenantId: M, tier: "mid", taskId: v }));
    chk("LAI-8.15f", "ขอโมเดลโดยไม่บอกงาน = ไม่ ok ทันที", nt.every((x: Any) => x.ok === false && x.reason === "bad_task"), nt);
    process.env.SHARK_AI_PRICE_MARKUP = "3"; const w3 = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024); await call(g, M, mt); delete process.env.SHARK_AI_PRICE_MARKUP;
    chk("LAI-8.15g", "กำไรที่บวกในราคาขายไม่มีผลกับเพดานต้นทุน (ทั้งยอดจองและยอดจริง)", w3 === worst && (await row(mt)).costMicroUsd === ONE, [w3, worst, (await row(mt)).costMicroUsd]);
    const h2 = await capped(CAP)?.reserve({ tenantId: M, taskId: await task(M), model: MID, worstMicroUsd: 10 }); await spent(M, 10);
    const sys = await P.lekhaAiTask.findMany({ where: { tenantId: M, userId: { in: ["__hold__", "__day__", "__down__"] } } }); await P.lekhaAiTask.updateMany({ where: { id: { in: sys.map((x: Any) => x.id) } }, data: { wipedAt: null, status: "RUNNING" } });
    const sr: Any[] = []; for (const x of sys) sr.push((await call(g, M, x.id)).err?.reason);
    chk("LAI-8.15h", "ใช้รหัสแถวของระบบเป็นงาน = bad_task", sys.length >= 2 && !!h2 && sr.every((x) => x === "bad_task"), sr);
  });

  await group("LAI-8.16", "ผู้ให้บริการล่ม · ตัวตัดวงจร", async () => {
    const X = await mk("down"); let clock = new Date("2031-05-10T03:00:00Z"); const bud = capped(CAP, null, DAY, () => clock); const N = cost?.DOWN_LIMIT ?? 3, PAUSE = cost?.DOWN_PAUSE_MS ?? 300_000, WIN = cost?.DOWN_WINDOW_MS ?? 600_000;
    let mode: () => Any = () => new provider.AiProviderHttpError(503, "x"); const f = fakeMaker(() => mode()); const g = gateOf(f, bud); const xt = await task(X);
    const one = await call(g, X, xt);
    chk("LAI-8.16a", "🔴 ระดับกลางเจอ 5xx = หยุด ไม่ยกไประดับใหญ่ คืนยอดจอง", one.err?.name === "LekhaAiUnavailableError" && J(f.calls.map((c) => c.slot)) === J(["mid"]) && (await row(xt)).costMicroUsd === 0, [one.err?.name, f.calls.map((c) => c.slot)]);
    for (let i = 1; i < N; i++) await call(g, X, xt);
    const n0 = f.calls.length; const stop = await call(g, X, xt);
    chk("LAI-8.16b", "🔴 ล้มติดกันครบ = พัก: provider_down ไม่จอง ไม่เรียก บอกเวลาลองใหม่ + มีบันทึกเหตุการณ์", n0 === N && stop.err?.reason === "provider_down" && stop.err.resetAt?.getTime() === clock.getTime() + PAUSE && f.calls.length === n0 && (await holds(X)).length === 0 && (await prisma.opsEvent.count({ where: { tenantId: X, message: { contains: "พัก" } } })) === 1, [n0, stop.err?.reason, stop.err?.resetAt]);
    const Y = await mk("down2"); const other = await call(gateOf(f, bud), Y, await task(Y));
    chk("LAI-8.16c", "ร้านอื่นไม่ถูกพักตาม", other.err?.name === "LekhaAiUnavailableError" && f.calls.length === n0 + 1, other.err?.reason);
    clock = new Date(clock.getTime() + PAUSE + 1); const again = await call(g, X, xt); const re = await call(g, X, xt);
    chk("LAI-8.16d", "พ้นเวลาพัก = ลองหนึ่งครั้ง ยังล้ม = พักต่อทันที", again.err?.name === "LekhaAiUnavailableError" && re.err?.reason === "provider_down", [again.err?.name, re.err?.reason]);
    clock = new Date(clock.getTime() + PAUSE + 1); mode = () => ({ text: "กลับมา", model: "x", ...USAGE }); const ok = await call(g, X, xt); mode = () => new provider.AiProviderHttpError(500, "x"); const f1 = await call(g, X, xt), f2 = await call(g, X, xt);
    chk("LAI-8.16e", "ตอบได้ = เริ่มนับใหม่", ok.rep?.text === "กลับมา" && [f1, f2].every((x) => x.err?.name === "LekhaAiUnavailableError"), [ok.err?.reason, f1.err?.reason, f2.err?.reason]);
    clock = new Date(clock.getTime() + WIN + 1); const far = await call(g, X, xt), far2 = await call(g, X, xt);
    chk("LAI-8.16f", "ล้มห่างกันเกินช่วงเวลา = ไม่นับรวม", [far, far2].every((x) => x.err?.name === "LekhaAiUnavailableError"), [far.err?.reason, far2.err?.reason]);
    const Z = await mk("down3"); const zt = await task(Z); const zg = gateOf(f, bud); const zr: Any[] = [];
    for (const m of [400, 429, 400, 429, 401]) { mode = () => new provider.AiProviderHttpError(m, "x"); zr.push((await call(zg, Z, zt, "large")).err?.name); } mode = () => new Error("AI ปฏิเสธคำขอนี้ (x)"); for (let i = 0; i < N + 1; i++) zr.push((await call(zg, Z, zt, "large")).err?.name);
    chk("LAI-8.16g", "คำขอถูกปัด/โมเดลปฏิเสธเนื้อหา = ไม่ใช่ล่ม ไม่ทำให้พัก", zr.every((x) => x === "LekhaAiUnavailableError"), zr);
    const Z2 = await mk("down4"); mode = () => new Error("The operation was aborted due to timeout"); const z2 = await task(Z2); const tr: Any[] = []; for (let i = 0; i < N + 1; i++) tr.push((await call(zg, Z2, z2)).err); const wm = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024);
    chk("LAI-8.16h", "หมดเวลาติดกัน = พักเช่นกัน · เสียเพดานไม่เกินจำนวนครั้งก่อนพัก และไม่ยกไประดับใหญ่", tr.at(-1)?.reason === "provider_down" && (await row(z2)).costMicroUsd === N * wm, [tr.map((x) => x?.reason ?? x?.name), (await row(z2)).costMicroUsd, wm]);
  });

  await group("LAI-8.17", "กวาดยอดค้าง · ชนกัน", async () => {
    const S = await mk("sweep"); const st = await task(S);
    // 60 แถวจองพร้อมกัน = เหตุเดียวของตัวตัดวงจร (LAI-8.23) จึงไม่พัก
    const old = new Date(Date.now() - (cost?.HOLD_TTL_MS ?? 300_000) - (cost?.DOWN_PAUSE_MS ?? 300_000) - 60_000);
    await P.lekhaAiTask.createMany({ data: Array.from({ length: 60 }, () => ({ tenantId: S, userId: "__hold__", jobId: st, source: "HOLD", status: "RUNNING", model: MID, costMicroUsd: 100, createdAt: old, wipedAt: old })) });
    const f = fakeMaker(); await call(gateOf(f), S, await task(S)); const left = (await holds(S)).length; const s1 = await cost?.lekhaSpendOf(S); await call(gateOf(f), S, await task(S)); const s2 = await cost?.lekhaSpendOf(S);
    chk("LAI-8.17a", "กวาดครั้งละ 50 · ที่เหลือยังกันที่ไว้ และถูกกวาดรอบถัดไป · ยอดรวมครบ", left === 10 && s1?.heldMicroUsd === 1_000 && s1.costMicroUsd === 5_000 + ONE && s2?.heldMicroUsd === 0 && s2.costMicroUsd === 6_000 + ONE * 2 && (await row(st)).costMicroUsd === 6_000, [left, s1, s2]);
    const C = await mk("clash"); const b = capped(1e12); const ids: string[] = []; for (let i = 0; i < 12; i++) ids.push(await task(C)); const hs: Any[] = []; for (const id of ids) hs.push(await b?.reserve({ tenantId: C, taskId: id, model: MID, worstMicroUsd: 7_000 }));
    await P.lekhaAiTask.updateMany({ where: { tenantId: C, userId: "__hold__" }, data: { createdAt: old } });
    const more = await Promise.all([1, 2, 3, 4].map(() => task(C)));
    const t0 = Date.now(); const mr: Any[] = []; await Promise.all([...hs.slice(0, 6).map((h) => b?.settle(h, { ...USAGE }, "mid", "answered")), ...more.map(async (id) => { mr.push(await call(gateOf(fakeMaker(), b), C, id)); }), ...hs.slice(6).map((h) => b?.release(h, "neutral"))]);
    const rows = await Promise.all(ids.map(row)); const sc = await cost?.lekhaSpendOf(C); const won = mr.filter((x) => x.rep).length;
    chk("LAI-8.17b", "🔴 ปิดยอดพร้อมกับตัวกวาด: ไม่ติดตาย ยอดไม่หายไม่ซ้ำ ไม่ว่าใครมาก่อน", rows.slice(0, 6).every((w: Any) => w.costMicroUsd === ONE && w.rounds === 1 && w.tokensIn === 1000) && rows.slice(6).every((w: Any) => w.costMicroUsd === 0) && won === 4 && mr.every((x) => x.rep || x.err?.reason === "provider_down") && sc?.costMicroUsd === ONE * (6 + won) && sc.commands === 6 + won && (await holds(C)).length === 0 && Date.now() - t0 < 60_000 && (await prisma.opsEvent.count({ where: { tenantId: C, message: { contains: "ไม่ได้" } } })) === 0, [rows.map((w: Any) => [w.costMicroUsd, w.rounds]), sc, mr.map((x) => x.err?.reason ?? "ok")]);
    const D = await mk("twice"); const dt = await task(D); const h = await b?.reserve({ tenantId: D, taskId: dt, model: MID, worstMicroUsd: 7_000 }); await b?.settle(h, { ...USAGE }, "mid", "answered"); await b?.settle(h, { ...USAGE }, "mid", "answered"); await b?.release(h, "neutral");
    chk("LAI-8.17c", "ปิดซ้ำ/แถวจองหาย = ไม่ลงซ้ำ ไม่ติดลบ และมีบันทึกเหตุการณ์ (ไม่เงียบ)", (await row(dt)).costMicroUsd === ONE && (await row(dt)).rounds === 1 && (await cost?.lekhaSpendOf(D))?.costMicroUsd === ONE && (await prisma.opsEvent.count({ where: { tenantId: D, source: "lekha-ai", message: { contains: "แถวจองหาย" } } })) === 2, [await row(dt), await cost?.lekhaSpendOf(D)]);
    const F = await mk("first"); const ft = await Promise.all([1, 2, 3, 4].map(() => task(F))); const fr = await Promise.all(ft.map((id) => call(gateOf(fakeMaker()), F, id))); const led = await P.lekhaAiTask.findMany({ where: { tenantId: F, userId: "__day__" } });
    chk("LAI-8.17d", "รายการแรกของวันพร้อมกัน = แถวสมุดเดียว ยอดครบ", fr.every((x) => x.rep?.text === "ตอบ") && led.length === 1 && led[0].costMicroUsd === ONE * 4 && led[0].rounds === 4, led);
  });

  await group("LAI-8.18", "ลบบัญชี · ลบร้าน", async () => {
    const L = await mk("erase"); const [u1, u2] = [`${TAG}-del1`, `${TAG}-del2`];
    for (const id of [u1, u2]) { await prisma.user.create({ data: { id, email: `${id}@example.com`, name: id } }); await prisma.membership.create({ data: { tenantId: L, userId: id, role: "OWNER" } as Any }); }
    const lt = (await P.lekhaAiTask.create({ data: { tenantId: L, userId: u1, commandText: "ความลับของคนลบ" } })).id; const b = capped(CAP); await call(gateOf(fakeMaker()), L, lt);
    await b?.reserve({ tenantId: L, taskId: lt, model: MID, worstMicroUsd: 500 }); const before = await cost?.lekhaSpendOf(L);
    const AD: Any = await import("@/lib/platform/account-deletion" as string); const del = await AD.deleteAccount(u1); const after = await cost?.lekhaSpendOf(L);
    chk("LAI-8.18a", "ลบบัญชีผู้ใช้: ข้อความหาย สมุดยอดและยอดจองของร้านคงเดิม", del.ok === true && (await row(lt)).commandText === null && before?.costMicroUsd === ONE && before.heldMicroUsd === 500 && J([after?.costMicroUsd, after?.heldMicroUsd, after?.commands]) === J([ONE, 500, 1]), [del.ok, before, after]);
    // อายุรอลบตั้งไว้ 100 ปี + ร้านนี้ขอลบปี 1900 ⇒ แตะเฉพาะร้านของข้อสอบนี้
    const PD: Any = await import("@/lib/platform/pdpa" as string); await prisma.tenant.update({ where: { id: L }, data: { status: "PENDING_DELETE", deleteRequestedAt: new Date("1900-01-01T00:00:00Z") } as Any });
    const n = await PD.sweepPendingDeletes(new Date(), 36_500);
    chk("LAI-8.18b", "ลบร้าน: แถวของระบบหายหมด", n >= 1 && (await P.lekhaAiTask.count({ where: { tenantId: L } })) === 0 && (await prisma.tenant.findUnique({ where: { id: L } })) === null, n);
  });

  // ── รอบแก้ 2: ตัวตัดวงจร ──
  const TTL = cost?.HOLD_TTL_MS ?? 300_000, REST = cost?.DOWN_PAUSE_MS ?? 300_000, MIN = 60_000, WM = (cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000) as number;
  const T0 = new Date("2031-05-10T03:00:00Z").getTime();
  const boom = () => new Error("The operation was aborted due to timeout"), fine = () => ({ text: "ตอบ", model: "x", ...USAGE });
  /** ร้านหนึ่งร้าน + นาฬิกา (ms นับจาก T0) + พฤติกรรมผู้ให้บริการที่เปลี่ยนได้ */
  const rig = async (n: string) => {
    const id = await mk(n); const st = { at: 0, behave: boom as () => Any };
    const now = () => new Date(T0 + st.at); const b = capped(CAP, null, DAY, now); const f = fakeMaker(() => st.behave()); const g = gateOf(f, b);
    return { id, st, b, f, go: async (t?: string) => call(g, id, t ?? (await task(id))), sum: () => cost?.lekhaSpendOf(id, now()), die: async (at: number) => { st.at = at; const taskId = await task(id); return b?.reserve({ tenantId: id, taskId, model: MID, worstMicroUsd: WM }); } };
  };
  const why = (x: Any) => x.err?.reason ?? x.err?.name ?? "ok";
  const left = (x: Any) => (x.err?.resetAt ? x.err.resetAt.getTime() - T0 : null);

  await group("LAI-8.19", "พ้นช่วงพัก: ลองทีละตัว", async () => {
    const a = await rig("probe"); for (let i = 0; i < 3; i++) await a.go(); const paid = (await a.sum())?.costMicroUsd;
    a.st.at = REST + 1; let heldMid = -1;
    const slow = (end: () => Any) => async () => { await new Promise((r) => setTimeout(r, 6_000)); heldMid = (await a.sum())?.heldMicroUsd ?? -1; return end(); };
    a.st.behave = slow(boom); const ids = await Promise.all(Array.from({ length: 8 }, () => task(a.id))); const out = await Promise.all(ids.map((t) => a.go(t))); const s = await a.sum();
    chk("LAI-8.19a", "🔴 พ้นพักแล้วเข้าพร้อมกัน 8 = เรียกโมเดลตัวเดียว ที่เหลือ provider_down ไม่จองยอด · ล้ม = เสียยอดจองเดียว", a.f.calls.length === 4 && out.filter((x) => why(x) === "LekhaAiUnavailableError").length === 1 && out.filter((x) => why(x) === "provider_down" && x.err.resetAt).length === 7 && heldMid === WM && paid === WM * 3 && s?.costMicroUsd === WM * 4 && s.heldMicroUsd === 0, [a.f.calls.length, out.map(why), heldMid, WM, s]);
    const n1 = a.f.calls.length; const rest = await a.go();
    chk("LAI-8.19b", "ตัวลองล้ม = พักต่อ", why(rest) === "provider_down" && left(rest) === REST * 2 + 1 && a.f.calls.length === n1, [why(rest), left(rest)]);
    a.st.at = REST * 2 + 2; a.st.behave = slow(fine); const ids2 = await Promise.all([1, 2, 3, 4].map(() => task(a.id))); const out2 = await Promise.all(ids2.map((t) => a.go(t))); const n2 = a.f.calls.length; const out3 = await Promise.all(ids2.map((t) => a.go(t)));
    chk("LAI-8.19c", "ตัวลองสำเร็จ = เปิดปกติ เรียกพร้อมกันได้ทุกตัว", out2.filter((x) => x.rep).length === 1 && out2.filter((x) => why(x) === "provider_down").length === 3 && n2 === n1 + 1 && out3.every((x) => x.rep) && a.f.calls.length === n2 + 4, [out2.map(why), out3.map(why)]);
    const d = await rig("probedie"); for (let i = 0; i < 3; i++) await d.go(); const at = REST + 1; d.st.behave = fine;
    const hold = await d.die(at).catch(() => null); const wait = await d.go(); d.st.at = at + TTL + 1; const still = await d.go(); d.st.at = at + TTL + REST + 1; const back = await d.go(), back2 = await d.go(); const ds = await d.sum();
    chk("LAI-8.19d", "🔴 ตัวลองตายกลางทาง: ระหว่างนั้นไม่ให้ตัวอื่น · เลยอายุ = นับเป็นล้ม พักต่ออีกช่วงเดียว · แล้วลองใหม่ได้ ไม่ถูกตัดถาวร", !!hold && why(wait) === "provider_down" && why(still) === "provider_down" && left(still) === at + TTL + REST && !!back.rep && !!back2.rep && ds?.costMicroUsd === WM * 4 + ONE * 2 && ds.heldMicroUsd === 0, [!!hold, why(wait), why(still), left(still), why(back), why(back2), ds]);
    const e = await rig("probeneutral"); for (let i = 0; i < 3; i++) await e.go(); e.st.at = REST + 1; e.st.behave = () => new provider.AiProviderHttpError(400, "x"); const neu = await e.go(); e.st.behave = boom; const nx = await e.go(), nx2 = await e.go();
    chk("LAI-8.19e", "ตัวลองถูกปัดคำขอ (ไม่บอกว่าดีหรือเสีย) = ตัวถัดไปได้ลองแทน ยังไม่ถือว่าเปิดปกติ", why(neu) === "LekhaAiUnavailableError" && why(nx) === "LekhaAiUnavailableError" && why(nx2) === "provider_down", [neu, nx, nx2].map(why));
  });

  await group("LAI-8.20", "ตัวลองหลังพักล้ม = พักต่อทันที", async () => {
    const a = await rig("slowfail"); for (const m of [0, 5, 9]) { a.st.at = m * MIN; await a.go(); } const p0 = await a.go(); const res: Any[] = [why(p0), left(p0)];
    for (let i = 0, at = 9 * MIN + REST + 1; i < 3; i++, at += REST + 1) { a.st.at = at; res.push(why(await a.go())); const q = await a.go(); res.push(why(q), left(q) === at + REST); }
    chk("LAI-8.20a", "🔴 ล้มนาที 0, 5, 9 → พักถึง 14 → ตัวลองล้ม = พักต่อทันที ทุกรอบ", J(res) === J(["provider_down", 14 * MIN, ...Array.from({ length: 3 }, () => ["LekhaAiUnavailableError", "provider_down", true]).flat()]) && a.f.calls.length === 6, [res, a.f.calls.length]);
    const b = await rig("slowok"); for (const m of [0, 5, 9]) { b.st.at = m * MIN; await b.go(); } b.st.at = 14 * MIN + 1; b.st.behave = fine; const ok = await b.go(); b.st.behave = boom; const r = [await b.go(), await b.go(), await b.go(), await b.go()].map(why);
    chk("LAI-8.20b", "ตัวคุมบวก: ตัวลองสำเร็จ = เริ่มนับใหม่ ล้มครั้งเดียวยังไม่พัก ครบ 3 จึงพัก", !!ok.rep && J(r) === J(["LekhaAiUnavailableError", "LekhaAiUnavailableError", "LekhaAiUnavailableError", "provider_down"]), [why(ok), r]);
  });

  await group("LAI-8.21", "ยอดจองค้างนับเป็นความล้ม", async () => {
    const a = await rig("dead"); a.st.behave = fine; const hs: Any[] = []; for (const m of [0, 3, 6]) hs.push(await a.die(m * MIN));
    a.st.at = 6 * MIN + TTL + 1; const no = await a.go(); const s = await a.sum(); const tasks = await Promise.all(hs.map((h) => row(h.taskId)));
    chk("LAI-8.21a", "🔴 กระบวนการตายซ้ำ 3 ครั้ง = กวาดแล้วพัก ไม่เรียก + มีบันทึกเหตุการณ์", why(no) === "provider_down" && left(no) === 6 * MIN + TTL + REST && a.f.calls.length === 0 && (await prisma.opsEvent.count({ where: { tenantId: a.id, message: { contains: "พัก" } } })) === 1, [why(no), left(no), a.f.calls.length]);
    chk("LAI-8.21b", "กติกาเงินเดิม: ยอดค้าง = ยอดใช้ของงานและวันที่จอง ไม่นับครั้ง ไม่ลงซ้ำ", s?.costMicroUsd === WM * 3 + (no.rep ? ONE : 0) && s.dayMicroUsd === s.costMicroUsd && s.heldMicroUsd === 0 && tasks.every((t: Any) => t.costMicroUsd === WM && t.rounds === 0), [s, tasks.map((t: Any) => t.costMicroUsd)]);
    await a.b?.settle(hs[0], { ...USAGE }, "mid", "answered"); const open = await a.go(); const s2 = await a.sum();
    chk("LAI-8.21c", "ผลจริงที่มาช้าแต่สำเร็จ = เปิดปกติ ยอดจริงแทนยอดประมาณ", !!open.rep && (await row(hs[0].taskId)).costMicroUsd === ONE && s2?.costMicroUsd === WM * 2 + ONE * 2, [why(open), s2]);
    const c = await rig("dead2"); const h1 = await c.die(0); await c.die(3 * MIN); c.st.at = 3 * MIN + TTL + 1; c.st.behave = () => new provider.AiProviderHttpError(400, "x"); const two = await c.go(); await c.b?.settle(h1, null, "mid", "down"); const same = await c.go(); c.st.behave = boom; const third = await c.go(), stop = await c.go();
    chk("LAI-8.21d", "ตัวคุมบวก: ค้าง 2 ยังไม่พัก · ผลล้มที่มาช้าของแถวที่กวาดแล้วไม่นับซ้ำ · ล้มจริงอีก 1 = พัก", [two, same, third].every((x) => why(x) === "LekhaAiUnavailableError") && why(stop) === "provider_down", [two, same, third, stop].map(why));
    const o = await rig("deadold"); for (const m of [0, 3, 6]) await o.die(m * MIN); o.st.at = 180 * MIN; o.st.behave = fine; const late = await o.go(), late2 = await o.go(); const os = await o.sum();
    chk("LAI-8.21e", "ค้างมานานแล้วเพิ่งกวาด = นับตามเวลาที่ค้าง ไม่พักร้านใหม่จากเรื่องเก่า · ยอดยังลงครบ", !!late.rep && !!late2.rep && os?.costMicroUsd === WM * 3 + ONE * 2, [why(late), why(late2), os]);
  });

  await group("LAI-8.22", "จองก่อนเที่ยงคืนไทย ลงยอดหลังเที่ยงคืน", async () => {
    const M = await mk("midnight"); const eve = new Date("2031-05-10T16:59:30Z"), morn = new Date("2031-05-10T17:00:30Z"); let clock = eve; let end: () => Any = fine;
    const f = fakeMaker(() => { clock = morn; return end(); }); const g = gateOf(f, capped(CAP, null, DAY, () => clock)); const t1 = await task(M), t2 = await task(M);
    await call(g, M, t1); clock = eve; end = boom; await call(g, M, t2); const [d1, d2] = [await cost?.lekhaSpendOf(M, eve), await cost?.lekhaSpendOf(M, morn)];
    chk("LAI-8.22a", "ยอดจริงและผลไม่แน่ชัดลงวันที่จอง วันใหม่เป็นศูนย์", f.calls.length === 2 && d1?.dayMicroUsd === ONE + WM && d2?.dayMicroUsd === 0 && d2.costMicroUsd === ONE + WM && d2.commands === 1, [d1, d2]);
  });
  // ── รอบแก้ 3: ตัวตัดวงจร ──
  const SEC = 1_000, FETCH_MAX = provider.PROVIDER_FETCH_TIMEOUT_MS as number, FAIL = "LekhaAiUnavailableError";
  const reject = () => new provider.AiProviderHttpError(400, "x"), lag = (end: () => Any) => async () => { await new Promise((r) => setTimeout(r, 4_000)); return end(); };
  const rests = (tenantId: string) => prisma.opsEvent.count({ where: { tenantId, message: { contains: "พัก" } } });
  type Rig = Awaited<ReturnType<typeof rig>>;
  /** เรียกหลายครั้งต่อกัน · เรียกพร้อมกัน */
  const seq = async (a: Rig, n: number) => { const out: Any[] = []; for (let i = 0; i < n; i++) out.push(why(await a.go())); return out; };
  const burst = async (a: Rig, n: number) => { const ids = await Promise.all(Array.from({ length: n }, () => task(a.id))); return (await Promise.all(ids.map((t) => a.go(t)))).map(why); };

  await group("LAI-8.23", "ตายพร้อมกัน · มีครั้งสำเร็จคั่น", async () => {
    const a = await rig("crashok"); a.st.behave = fine; for (const x of [0, 20, 40]) await a.die(x * SEC);
    const mid: Any[] = []; for (const m of [1, 2, 4]) { a.st.at = m * MIN; mid.push(why(await a.go())); } a.st.at = 40 * SEC + TTL + 1; const r = await burst(a, 3); const s = await a.sum();
    chk("LAI-8.23a", "🔴 ตายพร้อมกัน 3 แล้วเรียกสำเร็จหลายครั้งก่อนกวาด = ไม่พัก เรียกพร้อมกันได้ · ยอดค้างยังลงครบ", [...mid, ...r].every((x) => x === "ok") && (await rests(a.id)) === 0 && s?.costMicroUsd === WM * 3 + ONE * 6 && s.heldMicroUsd === 0, [mid, r, s]);
    const b = await rig("crashapart"); b.st.behave = fine; for (const m of [0, 3, 6]) await b.die(m * MIN); b.st.at = 6 * MIN + TTL + 1; const br = await b.go();
    chk("LAI-8.23b", "ตัวคุมบวก: ตายต่างเวลา 3 ครั้งไม่มีสำเร็จคั่น = พัก", why(br) === "provider_down" && left(br) === 6 * MIN + TTL + REST && (await rests(b.id)) === 1, [why(br), left(br)]);
    const c = await rig("crashmid"); c.st.behave = fine; for (const m of [0, 3]) await c.die(m * MIN); c.st.at = 4 * MIN; const ok = why(await c.go()); await c.die(6 * MIN); c.st.at = 6 * MIN + TTL + 1; c.st.behave = boom; const cr = await seq(c, 3);
    chk("LAI-8.23c", "🔴 ตายต่างเวลาแต่มีสำเร็จคั่น = นับเฉพาะแถวที่จองหลังครั้งสำเร็จ (1) · ล้มจริงอีก 2 = พัก", ok === "ok" && J(cr) === J([FAIL, FAIL, "provider_down"]), [ok, cr]);
    const d = await rig("crashone"); for (const x of [0, 20, 40]) await d.die(x * SEC); d.st.at = 40 * SEC + TTL + 1; const dr = await seq(d, 3);
    chk("LAI-8.23d", "🔴 ตายพร้อมกัน 3 ไม่มีสำเร็จคั่น = เหตุเดียว ไม่พัก · ล้มจริงอีก 2 = พัก (เหตุนั้นนับเป็นหนึ่ง ไม่ใช่ศูนย์)", J(dr) === J([FAIL, FAIL, "provider_down"]), dr);
    const e = await rig("crashsplit"); for (const x of [0, 20, 40]) await e.die(x * SEC); e.st.behave = reject; const er: Any[] = []; for (const x of [0, 20, 40]) { e.st.at = x * SEC + TTL + 1; er.push(why(await e.go())); } e.st.behave = boom; er.push(...(await seq(e, 3)));
    chk("LAI-8.23e", "🔴 เหตุเดียวที่ถูกกวาดคนละรอบ = ยังนับหนึ่ง", J(er) === J([FAIL, FAIL, FAIL, FAIL, FAIL, "provider_down"]), er);
    const f = await rig("crashlater"); f.st.behave = fine; for (const x of [0, 20, 40]) await f.die(x * SEC); f.st.at = MIN; const f0 = why(await f.go()); f.st.at = 4 * MIN; f.st.behave = boom; const f1 = why(await f.go()); f.st.at = 40 * SEC + TTL + 1; const fr = await seq(f, 3);
    chk("LAI-8.23f", "เวลาสำเร็จล่าสุดไม่หายเมื่อมีล้มตามหลัง: แถวค้างก่อนครั้งสำเร็จไม่ถูกนับ · ล้มจริงครบ 3 = พัก", f0 === "ok" && f1 === FAIL && J(fr) === J([FAIL, FAIL, "provider_down"]), [f0, f1, fr]);
    chk("LAI-8.23g", "ช่วงที่นับเป็นเหตุเดียวคลุมการเรียกหนึ่งครั้ง และสั้นพอที่ตายซ้ำต่อเนื่องยังครบเกณฑ์ในช่วงนับ", cost?.SAME_DEATH_MS >= FETCH_MAX && cost.SAME_DEATH_MS * (cost.DOWN_LIMIT - 1) < cost.DOWN_WINDOW_MS, cost?.SAME_DEATH_MS);
  });

  await group("LAI-8.24", "ผลกวาดที่จบไปนานแล้ว", async () => {
    const H20 = 1_200 * MIN; const a = await rig("yday"); for (const m of [0, 3, 6]) await a.die(m * MIN);
    a.st.at = H20; a.st.behave = lag(fine); const r = await burst(a, 6); const s = await a.sum(), y = await cost?.lekhaSpendOf(a.id, new Date(T0));
    chk("LAI-8.24a", "🔴 ค้างจากเมื่อวาน เช้านี้เข้าพร้อมกัน 6 = ผ่านทุกตัว ไม่มีบันทึกพัก · ยอดค้างลงเมื่อวาน", r.every((x) => x === "ok") && (await rests(a.id)) === 0 && s?.dayMicroUsd === ONE * 6 && y?.dayMicroUsd === WM * 3, [r, await rests(a.id), s, y]);
    const b = await rig("yday2"); for (const m of [0, 3, 6]) await b.die(m * MIN); b.st.at = H20; const br = await seq(b, 4);
    chk("LAI-8.24b", "🔴 ค้างจากเมื่อวาน เช้านี้ล้มครั้งเดียว = ยังไม่พัก ต้องครบ 3", J(br) === J([FAIL, FAIL, FAIL, "provider_down"]), br);
    const c = await rig("ended"); for (const m of [0, 3, 6]) await c.die(m * MIN); c.st.at = 6 * MIN + TTL + REST + MIN; c.st.behave = lag(reject); const cr = await burst(c, 4); const log0 = await rests(c.id); c.st.behave = boom; const c2 = await seq(c, 2);
    chk("LAI-8.24c", "ช่วงพักจากการกวาดเพิ่งพ้นไป = ลองทีละหนึ่ง แต่ไม่บันทึกว่าพัก · ตัวลองล้มจึงพักและบันทึก", cr.filter((x) => x === FAIL).length === 1 && cr.filter((x) => x === "provider_down").length === 3 && log0 === 0 && J(c2) === J([FAIL, "provider_down"]) && (await rests(c.id)) === 1, [cr, log0, c2]);
    const d = await rig("ydaylate"); const d1 = why(await d.go()); const old = new Date(T0 - H20); await P.lekhaAiTask.create({ data: { tenantId: d.id, userId: "__hold__", jobId: await task(d.id), source: "HOLD", status: "RUNNING", model: MID, costMicroUsd: 100, createdAt: old, wipedAt: old } }); const dr = await seq(d, 3);
    chk("LAI-8.24d", "แถวเก่าที่เพิ่งกวาดหลังมีล้มวันนี้ = ไม่ถูกนับรวมกับล้มวันนี้", d1 === FAIL && J(dr) === J([FAIL, FAIL, "provider_down"]), [d1, dr]);
  });

  await group("LAI-8.25", "จองก่อนพัก ไม่ใช่ตัวลอง", async () => {
    // ย่นเวลาพ้นพักในฐาน เพื่อให้คำขอที่จองก่อนพักยังไม่เลยอายุตอนพ้นพัก (ค่าจริงของค่าคงที่ทำให้เกิดเองไม่ได้)
    const short = async (n: string) => { const a = await rig(n); const h = await a.die(0); await seq(a, 3); await P.lekhaAiTask.updateMany({ where: { tenantId: a.id, userId: "__down__" }, data: { finishedAt: new Date(T0 + 2 * MIN) } }); a.st.at = 2 * MIN + 1; return { a, h }; };
    const { a } = await short("prehold"); a.st.behave = lag(fine); const r = await burst(a, 3); const open = (await holds(a.id)).length; const r2 = await burst(a, 3);
    chk("LAI-8.25a", "คำขอที่จองก่อนพักยังวิ่งอยู่ตอนพ้นพัก = ไม่ขวางตัวลองจริง (ผ่านหนึ่ง) · สำเร็จแล้วเปิดปกติ", open === 1 && r.filter((x) => x === "ok").length === 1 && r.filter((x) => x === "provider_down").length === 2 && r2.every((x) => x === "ok"), [open, r, r2]);
    const { a: b } = await short("predead"); b.st.behave = reject; const b1 = why(await b.go()); b.st.at = TTL + 1; b.st.behave = fine; const b2 = why(await b.go());
    chk("LAI-8.25b", "🔴 จองก่อนพักแล้วตาย เลยอายุหลังพ้นพัก = ไม่ใช่ตัวลองล้ม ไม่พักต่อ (เทียบเวลาจองกับเวลาพ้นพัก)", b1 === FAIL && b2 === "ok", [b1, b2]);
    const { a: c, h } = await short("prelate"); await c.b?.settle(h, null, "mid", "down"); c.st.behave = fine; const c1 = why(await c.go());
    chk("LAI-8.25c", "🔴 จองก่อนพักแล้วรายงานล้มหลังพ้นพัก = ไม่ใช่ตัวลองล้ม", c1 === "ok", c1);
    chk("LAI-8.25d", "อายุยอดจองไม่ยาวกว่าช่วงพัก: พ้นพักเมื่อไร คำขอที่จองก่อนพักถูกกวาดหมดแล้ว", cost?.HOLD_TTL_MS <= cost?.DOWN_PAUSE_MS && cost?.HOLD_TTL_MS > cost?.SAME_DEATH_MS, [cost?.HOLD_TTL_MS, cost?.DOWN_PAUSE_MS, cost?.SAME_DEATH_MS]);
  });

  await group("LAI-8.26", "เวลาลองใหม่ระหว่างตัวลองวิ่ง", async () => {
    const a = await rig("when"); await seq(a, 3); const at = REST + 1; await a.die(at); const w1 = await a.go(); a.st.at = at + FETCH_MAX + 1; const w2 = await a.go();
    chk("LAI-8.26a", "🔴 ตัวลองกำลังวิ่ง = บอกเวลาจอง + เวลาเรียกสูงสุดของผู้ให้บริการ · เลยแล้วยังไม่จบ = บอกเวลาที่ยอดจองเลยอายุ (ไม่บอกเวลาที่ผ่านไปแล้ว)", why(w1) === "provider_down" && left(w1) === at + FETCH_MAX && why(w2) === "provider_down" && left(w2) === at + TTL, [left(w1), left(w2), at]);
    chk("LAI-8.26b", "ค่าคงที่ใน cost.ts ตรงกับของผู้ให้บริการ", cost?.CALL_MAX_MS === FETCH_MAX, cost?.CALL_MAX_MS);
  });
  chk("LAI-8.13", "ไม่มีการเรียกเครือข่ายเลย", net === 0, net);
} catch (e) {
  chk("LAI-8.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  clearFault();
  for (const m of ["lekhaAiTask", "lekhaAiShop", "lekhaAiConsent", "opsEvent", "auditLog"]) { try { await P[m].deleteMany({ where: { tenantId: { in: tids } } }); } catch (e) { console.log(`  ⚠️ cleanup ${m}`, String(e).slice(0, 200)); } }
  try { await prisma.tenant.deleteMany({ where: { id: { in: tids } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 200)); }
  try { await prisma.membership.deleteMany({ where: { tenantId: { in: tids } } }); await prisma.user.deleteMany({ where: { id: { in: [`${TAG}-del1`, `${TAG}-del2`] } } }); } catch (e) { console.log("  ⚠️ cleanup user", String(e).slice(0, 200)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W08 เพดานค่าโมเดล =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
