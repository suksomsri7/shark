// QC — ใบ W08 "เพดานค่าโมเดลทุกทาง · นับครั้ง" (รหัส LAI-8.x) — เขียนก่อนสร้าง
//   LAI-8.1 นับครั้ง · LAI-8.2 เต็มแล้วไม่เรียกโมเดล (รวมงานในห้อง/งานตั้งเวลา) · LAI-8.3 แข่งกันจอง · LAI-8.4 เรียกล้ม = คืนยอดจอง
//   LAI-8.5 ยอดจองค้างหมดอายุ · LAI-8.6 ไม่ปนข้ามร้าน/งานที่จบแล้ว · LAI-8.7 ร้านไม่ได้เปิด · LAI-8.8 รอบเดือนเวลาไทย + สิ่งที่จอเห็น
//   LAI-8.9 ยอดจริง/ยอดจอง · LAI-8.10 ฐานล้ม = ไม่เรียก · LAI-8.11 โครงสร้าง: จุดเรียกผู้ให้บริการจุดเดียวหลังการจอง · LAI-8.12 แถวจองไม่โผล่ที่ใด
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
globalThis.fetch = (async () => { net++; return new Response("blocked by qc", { status: 503 }); }) as typeof fetch;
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
/** แถวที่ไม่ใช่งานของคน (แถวจองยอด) ของร้าน */
const holds = (tenantId: string) => P.lekhaAiTask.findMany({ where: { tenantId, NOT: { userId: `${TAG}-u` } } });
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
const capped = (costMicroUsdCap: number, commands: number | null = null) => cost?.makeLekhaBudget({ capsOf: () => ({ costMicroUsd: costMicroUsdCap, commands }) });
const call = async (g: Any, tenantId: string, taskId: unknown, tier = "mid", msgs: Any = MSG, opts?: Any): Promise<Any> => {
  const m = await g({ tenantId, tier, taskId });
  if (!m.ok) return { refused: m.reason };
  let rep: Any = null; const err = await errOf(async () => { rep = await m.model.chat(msgs, opts); });
  return { rep, err };
};
const CAP = 27_777_777; // 1,000 บาท ÷ 36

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
    await task(D, { costMicroUsd: CAP, rounds: 3 });
    const f = fakeMaker(); const g = gateOf(f);
    const t = await task(D); const r = await call(g, D, t);
    chk("LAI-8.2a", "🔴 ค่าเริ่มต้น 1,000 บาท/เดือน (ประตูจริง): ใช้ครบ = ไม่เรียกโมเดล เหตุ cap_full พร้อมวันเริ่มรอบใหม่", r.err?.name === "LekhaAiBudgetError" && r.err.reason === "cap_full" && r.err.resetAt > new Date() && /[ก-๙]/.test(r.err.message) && f.calls.length === 0, [r.err?.name, r.err?.reason, f.calls.length]);
    const room = await call(g, D, await task(D, { roomId: "room1", messageId: "m1", status: "RUNNING" }));
    const job = await call(g, D, await task(D, { source: "JOB", jobId: "job1" }), "large");
    chk("LAI-8.2b", "🔴 งานในห้อง/งานตั้งเวลา/ระดับใหญ่ ไม่มีทางข้ามเพดาน (ต่างจากห้องเลขาเดิม)", room.err?.reason === "cap_full" && job.err?.reason === "cap_full" && f.calls.length === 0, [room.err?.reason, job.err?.reason, f.calls.length]);
    const w = await row(t);
    chk("LAI-8.2c", "ปฏิเสธ = ไม่นับ ไม่มียอด ไม่มีแถวจองค้าง", w.rounds === 0 && w.costMicroUsd === 0 && (await holds(D)).length === 0, w);
    const E = await mk("near"); await task(E, { costMicroUsd: CAP - 10 });
    const near = await call(g, E, await task(E));
    chk("LAI-8.2d", "เหลือน้อยกว่ายอดแย่ที่สุดของครั้งนี้ = ไม่เรียก (ไม่ปล่อยให้ทะลุ)", near.err?.reason === "cap_full" && f.calls.length === 0, near.err?.reason);
    const F = await mk("ok"); await task(F, { costMicroUsd: CAP - 1_000_000 });
    chk("LAI-8.2e", "ตัวคุมบวก: ยังเหลือพอ = เรียกได้", (await call(g, F, await task(F))).rep?.text === "ตอบ" && f.calls.length === 1);
    const G = await mk("cmd"); const gc = gateOf(f, capped(CAP, 2)); const n0 = f.calls.length;
    const g1 = await task(G); await call(gc, G, g1); await call(gc, G, await task(G)); const third = await call(gc, G, await task(G)); const again = await call(gc, G, g1);
    chk("LAI-8.2f", "เพดานจำนวนครั้ง (ถ้าตั้ง): ครั้งที่ 3 ไม่เรียก เหตุ cap_commands · งานที่นับแล้วทำต่อได้", third.err?.reason === "cap_commands" && again.rep?.text === "ตอบ" && f.calls.length === n0 + 3, [third.err?.reason, again.err?.reason, f.calls.length - n0]);
    const H = await mk("tier"); const f2 = fakeMaker((t) => (t.slot === "mid" ? new provider.AiProviderHttpError(503, "ล่ม") : { text: "ใหญ่", model: "x", ...USAGE }));
    const wm = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 0;
    const sw = await call(gateOf(f2, capped(wm + 1)), H, await task(H));
    chk("LAI-8.2g", "กลางล่มแล้วยกไประดับใหญ่ = จองใหม่ตามราคาระดับใหญ่ ไม่พอ = ไม่ยิงระดับใหญ่", sw.err?.reason === "cap_full" && f2.calls.length === 1, [sw.err?.reason, f2.calls.map((c) => c.slot)]);
  });

  await group("LAI-8.3", "แข่งกันจอง", async () => {
    const R = await mk("race"); const worst = cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000;
    const slow = fakeMaker(async () => { await new Promise((r) => setTimeout(r, 1_500)); return { text: "ตอบ", model: "x", ...USAGE }; });
    const ids = await Promise.all(Array.from({ length: 8 }, () => task(R)));
    const out = await Promise.all(ids.map((id) => call(gateOf(slow, capped(worst)), R, id)));
    chk("LAI-8.3a", "🔴 เหลือที่เดียว สั่งพร้อมกัน 8 = เรียกโมเดลครั้งเดียว ที่เหลือ cap_full", slow.calls.length === 1 && out.filter((o) => o.rep).length === 1 && out.filter((o) => o.err?.reason === "cap_full").length === 7, [slow.calls.length, out.map((o) => o.err?.reason ?? o.err?.name ?? "ok")]);
    const R2 = await mk("race2"); const slow2 = fakeMaker(async () => { await new Promise((r) => setTimeout(r, 1_500)); return { text: "ตอบ", model: "x", ...USAGE }; });
    const ids2 = await Promise.all(Array.from({ length: 6 }, () => task(R2)));
    const out2 = await Promise.all(ids2.map((id) => call(gateOf(slow2, capped(CAP, 1)), R2, id)));
    chk("LAI-8.3b", "เพดานจำนวนครั้งเหลือ 1 สั่งพร้อมกัน 6 = ผ่านหนึ่ง", slow2.calls.length === 1 && out2.filter((o) => o.err?.reason === "cap_commands").length === 5, [slow2.calls.length, out2.map((o) => o.err?.reason ?? "ok")]);
    const R3 = await mk("race3"); const same = await task(R3); const f3 = fakeMaker();
    await Promise.all([1, 2, 3, 4, 5].map(() => call(gateOf(f3), R3, same)));
    const w = await row(same);
    chk("LAI-8.3c", "งานเดียวเรียกพร้อมกัน 5 = ยอดไม่หาย นับ 1 ครั้ง ไม่มียอดจองค้าง", w.costMicroUsd === ONE * 5 && w.rounds === 5 && (await cost?.lekhaSpendOf(R3))?.commands === 1 && (await cost?.lekhaSpendOf(R3))?.heldMicroUsd === 0 && (await holds(R3)).length === 0, w);
  });

  await group("LAI-8.4", "เรียกล้ม = คืนยอดจอง", async () => {
    const F = await mk("fail"); const worst = (cost?.worstCallMicroUsd(LARGE, MSG, undefined, 1024) ?? 1000) as number;
    let seen = -1;
    const kinds: [string, () => Error][] = [["503", () => new provider.AiProviderHttpError(503, "x")], ["หมดเวลา", () => new Error("The operation was aborted due to timeout")], ["400", () => new provider.AiProviderHttpError(400, "x")], ["ปฏิเสธ", () => new Error("AI ปฏิเสธคำขอนี้ (x)")]];
    const res: Any[] = [];
    for (const [n, e] of kinds) { const f = fakeMaker(async () => { seen = (await cost?.lekhaSpendOf(F))?.heldMicroUsd ?? -1; return e(); }); const t = await task(F); const r = await call(gateOf(f, capped(worst)), F, t); const w = await row(t); res.push([n, r.err?.name, w.rounds, w.costMicroUsd, (await holds(F)).length]); }
    chk("LAI-8.4a", "ล้มทุกแบบ: คืนยอดจอง ไม่นับครั้ง ไม่มีเงินค้าง (ทำซ้ำได้แม้เพดานพอแค่ครั้งเดียว)", res.every((r) => r[1] === "LekhaAiUnavailableError" && r[2] === 0 && r[3] === 0 && r[4] === 0), res);
    chk("LAI-8.4b", "ตัวคุมบวก: ระหว่างเรียกมียอดจองอยู่จริง", seen > 0, seen);
    const okf = fakeMaker(); chk("LAI-8.4c", "หลังล้ม ครั้งถัดไปยังเรียกได้", (await call(gateOf(okf, capped(worst)), F, await task(F))).rep?.text === "ตอบ");
    const C = await mk("cancel"); const t = await task(C);
    const stop = fakeMaker(async () => { await T.cancelTask(act(C), t); return { text: "ช้า", model: "x", ...USAGE }; });
    const g = gateOf(stop); await call(g, C, t); const after = await call(g, C, t); const w = await row(t);
    chk("LAI-8.4d", "คนสั่งหยุดระหว่างเรียก: ยอดจริงยังลง ยอดจองคืน และครั้งถัดไปของงานนั้นไม่เรียก", w.status === "CANCELLED" && w.costMicroUsd === ONE && (await holds(C)).length === 0 && after.err?.reason === "bad_task" && stop.calls.length === 1, [w, after.err?.reason]);
  });

  await group("LAI-8.5", "ยอดจองค้างหมดอายุ", async () => {
    const S = await mk("stale"); const worst = (cost?.worstCallMicroUsd(MID, MSG, undefined, 1024) ?? 1000) as number; const b = capped(worst);
    const dead = await b?.reserve({ tenantId: S, taskId: await task(S), model: MID, worstMicroUsd: worst });
    const f = fakeMaker(); const g = gateOf(f, b);
    const r1 = await call(g, S, await task(S));
    chk("LAI-8.5a", "ตัวคุมบวก: ยอดจองที่ยังไม่หมดอายุกันที่ไว้", !!dead && r1.err?.reason === "cap_full" && f.calls.length === 0, r1.err?.reason);
    await P.lekhaAiTask.updateMany({ where: { tenantId: S, NOT: { userId: `${TAG}-u` } }, data: { createdAt: new Date(Date.now() - (cost?.HOLD_TTL_MS ?? 0) - 1_000) } });
    const held = (await cost?.lekhaSpendOf(S))?.heldMicroUsd;
    const r2 = await call(g, S, await task(S));
    chk("LAI-8.5b", "🔴 กระบวนการตายระหว่างเรียก: เลยอายุแล้วไม่กินเพดาน และแถวค้างถูกเก็บกวาด", held === 0 && r2.rep?.text === "ตอบ" && (await holds(S)).length === 0, [held, r2.err?.reason]);
    chk("LAI-8.5c", "อายุยอดจองยาวกว่าเวลาสูงสุดของการเรียกหนึ่งครั้ง", cost?.HOLD_TTL_MS >= provider.PROVIDER_FETCH_TIMEOUT_MS * 2, cost?.HOLD_TTL_MS);
    const t3 = await task(S); const late = await capped(CAP)?.reserve({ tenantId: S, taskId: t3, model: MID, worstMicroUsd: worst });
    await P.lekhaAiTask.deleteMany({ where: { tenantId: S, NOT: { userId: `${TAG}-u` } } });
    await b?.settle(late, { model: "x", text: "", ...USAGE }, "mid");
    chk("LAI-8.5d", "ผลมาหลังยอดจองถูกกวาด: ยอดจริงยังลงแถวงาน", (await row(t3)).costMicroUsd === ONE, await row(t3));
  });

  await group("LAI-8.6", "ไม่ปนข้ามร้าน · งานใช้ไม่ได้", async () => {
    const X = await mk("x"), Y = await mk("y"); await task(X, { costMicroUsd: CAP, rounds: 1 });
    const f = fakeMaker(); const g = gateOf(f); const ty = await task(Y);
    const [rx, ry] = await Promise.all([call(g, X, await task(X)), call(g, Y, ty)]);
    chk("LAI-8.6a", "ร้านหนึ่งเต็ม อีกร้านยังเรียกได้ ยอดแยกกัน", rx.err?.reason === "cap_full" && ry.rep?.text === "ตอบ" && (await cost?.lekhaSpendOf(Y))?.costMicroUsd === ONE && (await cost?.lekhaSpendOf(X))?.costMicroUsd === CAP, [rx.err?.reason, ry.err?.reason]);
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
    const M = await mk("month");
    await task(M, { createdAt: new Date("2031-01-31T16:59:59.999Z"), costMicroUsd: 11, rounds: 1 }); await task(M, { createdAt: new Date("2031-01-31T17:00:00Z"), costMicroUsd: Math.floor(CAP / 2), rounds: 1 }); await task(M, { createdAt: new Date("2031-02-28T17:00:00Z"), costMicroUsd: 33, rounds: 1 });
    const jan = await cost?.lekhaSpendOf(M, new Date("2031-01-31T16:59:59Z")), feb = await cost?.lekhaSpendOf(M, new Date("2031-01-31T17:00:01Z")), mar = await cost?.lekhaSpendOf(M, new Date("2031-03-15T00:00:00Z"));
    chk("LAI-8.8a", "เปลี่ยนรอบเที่ยงคืนไทยวันที่ 1 (17:00 UTC) · แต่ละเดือนเห็นเฉพาะของตัวเอง", jan?.costMicroUsd === 11 && feb?.costMicroUsd === Math.floor(CAP / 2) && mar?.costMicroUsd === 33 && feb?.resetAt.toISOString() === "2031-02-28T17:00:00.000Z" && jan?.resetAt.toISOString() === "2031-01-31T17:00:00.000Z", [jan, feb, mar]);
    const u = await cost?.lekhaUsageOf(M, new Date("2031-02-10T00:00:00Z"));
    chk("LAI-8.8b", "จอได้เฉพาะ % ระดับ และวันเริ่มรอบใหม่ ไม่มีตัวเงิน/จำนวนครั้ง/รายคน", J(Object.keys(u ?? {}).sort()) === J(["level", "percent", "resetAt"]) && u.percent === 49 && u.level === "ok", u);
    const N = await mk("lv"); const nt = await task(N, { costMicroUsd: Math.ceil(CAP * 0.8) }); const u80 = await cost?.lekhaUsageOf(N); await P.lekhaAiTask.update({ where: { id: nt }, data: { costMicroUsd: CAP * 2 } }); const uf = await cost?.lekhaUsageOf(N);
    chk("LAI-8.8c", "80% = near · ครบ/เกิน = full 100", u80?.level === "near" && u80.percent === 80 && uf?.level === "full" && uf.percent === 100, [u80, uf]);
    const O = await mk("old"); const last = new Date(Date.now() - 40 * 86_400_000); const f = fakeMaker();
    await task(O, { createdAt: last, costMicroUsd: CAP }); const ot = await task(O, { createdAt: last, status: "WAITING" });
    const r = await call(gateOf(f), O, ot); const fresh = await call(gateOf(f), O, await task(O));
    chk("LAI-8.8d", "งานค้างจากเดือนก่อนใช้เพดานของเดือนที่สั่ง (ไม่หลุดจากทั้งสองเดือน) · คำสั่งใหม่ใช้เดือนนี้", r.err?.reason === "cap_full" && fresh.rep?.text === "ตอบ" && f.calls.length === 1, [r.err?.reason, fresh.err?.reason]);
    chk("LAI-8.8e", "เพดานเริ่มต้น = 1,000 บาท ไม่จำกัดจำนวนครั้ง", J((await cost?.lekhaSpendOf(N))?.caps) === J({ costMicroUsd: CAP, commands: null }), (await cost?.lekhaSpendOf(N))?.caps);
  });

  await group("LAI-8.9", "ยอดจอง/ยอดจริง", async () => {
    const W = cost?.worstCallMicroUsd as Any;
    const thai = [{ role: "system", content: "ระบบ".repeat(500) }, { role: "user", content: "ยอดขายเดือนนี้".repeat(300) }];
    const tools = [{ name: "t", description: "ค้นหา".repeat(200), parameters: { type: "object" } }];
    const chars = 2000 + 14 * 300 + 1000;
    chk("LAI-8.9a", "ยอดแย่ที่สุด ≥ 2 token ต่ออักษรไทยทุกตัว (ระบบ+คำสั่ง+เครื่องมือ) + คำตอบเต็มเพดาน", W?.(LARGE, thai, tools, 1024) >= costMicroUsd(LARGE, 0, 1024, { write: chars * 2 }), W?.(LARGE, thai, tools, 1024));
    const img = [{ role: "user", content: "x", imageUrls: [`data:image/png;base64,${"A".repeat(4_000_000)}`, "https://x/y.png"] }];
    chk("LAI-8.9b", "รูปคิดต่อใบ ไม่ใช่ตามขนาดไฟล์ · ไฟล์ PDF คิดไม่เกินหน้าต่างของโมเดล", W?.(LARGE, img, undefined, 1) >= costMicroUsd(LARGE, 9_000, 0) && W?.(LARGE, img, undefined, 1) < 100_000 && W?.(LARGE, [{ role: "user", content: "x", documents: [{ name: "a", mediaType: "application/pdf", data: "A".repeat(9_000_000) }] }], undefined, 1) < 4_000_000, [W?.(LARGE, img, undefined, 1)]);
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
    fault.fail = /^UPDATE "public"\."LekhaAiTask"/; fault.failTimes = 1; const r = await call(g, Z, t); const hit = fault.hits; clearFault();
    chk("LAI-8.10b", "จดยอดจริงล้มครั้งแรก = ลองซ้ำ ยอดลงครั้งเดียว คำตอบไม่หาย", hit > 0 && r.rep?.text === "ตอบ" && (await row(t)).costMicroUsd === ONE && (await holds(Z)).length === 0, [hit, r.err?.name, await row(t)]);
    const t2 = await task(Z); fault.fail = /^UPDATE "public"\."LekhaAiTask"/; fault.failTimes = Infinity; const r2 = await call(g, Z, t2); clearFault();
    chk("LAI-8.10c", "จดยอดจริงไม่ได้เลย = ยอดจองยังกันที่ไว้จนหมดอายุ + มีบันทึกเหตุการณ์ · คำตอบไม่หาย", r2.rep?.text === "ตอบ" && (await holds(Z)).length === 1 && (await cost?.lekhaSpendOf(Z))?.heldMicroUsd > 0 && (await prisma.opsEvent.count({ where: { tenantId: Z, source: "lekha-ai" } })) > 0, [r2.err?.name, (await holds(Z)).length]);
  });

  await group("LAI-8.11", "โครงสร้าง", async () => {
    const dir = join(ROOT, "src/lib/ai/lekha");
    /** ข้อผิดของไฟล์หนึ่ง + จุดเรียก .chat( */
    const scan = (f: string, src: string) => {
      const bad: string[] = []; const chats: string[] = [];
      const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true);
      const line = (n: ts.Node) => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const visit = (n: ts.Node) => {
        const spec = (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier) ? n.moduleSpecifier.text : ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0]) ? n.arguments[0].text : null;
        if (spec && /(^|\/)(provider)$/.test(spec) && f !== "model-gate.ts" && !(ts.isImportDeclaration(n) && n.importClause?.isTypeOnly)) bad.push(`${line(n)} หยิบผู้ให้บริการนอกประตู`);
        if (spec && /(^\.\.\/|\/ai\/)(service|scheduled|analyst|credit|router|secretary\/(worker|rooms|inbox|quota))$/.test(spec)) bad.push(`${line(n)} ใช้ทางเรียกโมเดล/โควตาเดิม ${spec}`);
        if (ts.isPropertyAccessExpression(n) && n.name.text === "chat" && !(ts.isIdentifier(n.expression) && n.expression.text === "LekhaModel")) chats.push(line(n));
        if (ts.isElementAccessExpression(n) && ts.isStringLiteralLike(n.argumentExpression) && n.argumentExpression.text === "chat" && !ts.isIndexedAccessTypeNode(n.parent)) chats.push(line(n));
        if (ts.isIdentifier(n) && n.text === "makeLekhaBudget" && f !== "cost.ts") bad.push(`${line(n)} สร้างเพดานเอง (เสียบเพดานได้)`);
        if (ts.isPropertyAccessExpression(n) && n.name.text === "chat") {
          // ก่อนจุดเรียก ในฟังก์ชันเดียวกัน ต้องมี await budget.reserve(
          let fn: ts.Node = n; while (fn.parent && !ts.isFunctionLike(fn)) fn = fn.parent;
          const at = src.slice(fn.getStart(), n.getStart()); if (!/await budget\.reserve\(/.test(at)) bad.push(`${line(n)} เรียกก่อนจอง`);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf); return { bad, chats };
    };
    const all = readdirSync(dir).filter((f) => f.endsWith(".ts")).map((f) => scan(f, readFileSync(join(dir, f), "utf8")));
    const chats = all.flatMap((a) => a.chats), bad = all.flatMap((a) => a.bad);
    chk("LAI-8.11a", "🔴 จุดเรียกผู้ให้บริการใต้ lekha/ มีจุดเดียว อยู่ใน model-gate.ts และอยู่หลังการจอง", chats.length === 1 && chats[0]!.startsWith("model-gate.ts") && bad.length === 0, [chats, bad]);
    const probes: [string, string][] = [["x.ts", `import { AnthropicProvider } from "../provider";`], ["x.ts", `const p = await import("@/lib/ai/provider");`], ["x.ts", `async function f(p: any) { await p.chat([]); }`], ["model-gate.ts", `async function f(p: any, budget: any) { await p.chat([]); await budget.reserve({}); }`], ["x.ts", `import { sendMessage } from "../service";`], ["x.ts", `import { canRunAi } from "@/lib/ai/credit";`], ["x.ts", `import { makeLekhaBudget } from "./cost";`]];
    chk("LAI-8.11b", "ตัวคุมบวก: ตัวสแกนจับได้ครบ", probes.every(([f, s]) => scan(f, s).bad.length > 0) && scan("x.ts", `const g = m["chat"];`).chats.length === 1, probes.map(([f, s]) => scan(f, s).bad.length));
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
    if (h) await b.release(h);
    chk("LAI-8.12c", "คืนแล้วแถวหาย", (await holds(H)).length === 0);
  });
  chk("LAI-8.13", "ไม่มีการเรียกเครือข่ายเลย", net === 0, net);
} catch (e) {
  chk("LAI-8.crash", "ชุดต้องจบ", false, e instanceof Error ? (e.stack ?? e.message) : String(e));
} finally {
  clearFault();
  for (const m of ["lekhaAiTask", "lekhaAiShop", "lekhaAiConsent", "opsEvent", "auditLog"]) { try { await P[m].deleteMany({ where: { tenantId: { in: tids } } }); } catch (e) { console.log(`  ⚠️ cleanup ${m}`, String(e).slice(0, 200)); } }
  try { await prisma.tenant.deleteMany({ where: { id: { in: tids } } }); } catch (e) { console.log("  ⚠️ cleanup", String(e).slice(0, 200)); }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W08 เพดานค่าโมเดล =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
