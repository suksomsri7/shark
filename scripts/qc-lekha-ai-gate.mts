// QC — ใบ W02 "ประตูโมเดลของ Lekha AI ที่บังคับบอกร้าน" (รหัส LAI-2.x) — เขียนก่อนสร้าง
//   LAI-2.1  ร้านปิด (ค่าเริ่มต้นของทุกร้าน) = ไม่ได้โมเดล · ตัวคุมบวก: ร้านที่ตัวถามสถานะ (เสียบ) ตอบว่าเปิด = ได้
//   LAI-2.2  ร้าน A เปิด ร้าน B ปิด เรียกพร้อมกัน/สลับกัน = B ไม่ได้เสมอ (ไม่มีความจำข้ามร้าน) · ปิดกลางทาง = หยุดเรียกทันที
//   LAI-2.3  ไม่บอกร้าน/ค่าว่าง/ชนิดผิด/ร้านไม่มีจริง/ร้านถูกระงับ/งานประจำที่ไม่มีร้าน = ปฏิเสธ
//   LAI-2.4  อ่านสถานะล้ม/ค้าง/รูปเพี้ยน = ปิด
//   LAI-2.5  LEKHA_OWN_AI กับประตูใหม่ไม่ขึ้นต่อกันทั้งสองทาง · resolveProvider() ให้ผลเหมือนเดิมทุกค่าตั้ง
//   LAI-2.6  สองระดับของผู้รับรายเดียว: กลางตอบว่าง/ถูกปัดเฉพาะรุ่น→ใหญ่→หยุด · ผู้ให้บริการล่ม=หยุด · ไม่ตกไปผู้ให้บริการอื่น · งานระดับใหญ่ห้ามถอยไปกลาง · คำขอผิด/ถูกปฏิเสธไม่ยิงซ้ำ · คีย์ไม่หลุด
//   LAI-2.7  โครงสร้าง: สร้างผู้ให้บริการ/ที่อยู่ผู้ให้บริการ/ตัวสร้างประตู อยู่ในไฟล์ที่กำหนดเท่านั้น (ตัวสแกนมีตัวคุมบวก) + รายชื่อจุดเรียกเดิม
// 🔴 ไม่มีเครือข่ายออก: fetch ทั้งโปรเซสถูกแทนและนับ · ทุกคีย์ในชุดนี้เป็นค่าปลอม
// รัน: studio-run.sh --vps qc qc-lekha-ai-gate
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve as resolvePath } from "node:path";
import ts from "typescript";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
const AI_ENV = ["LEKHA_OWN_AI", "AI_PROVIDER", "SHARK_AI_MODEL", "SHARK_AI_MOCK", "SHARK_AI_KEY", "SHARK_ANTHROPIC_KEY", "LEKHA_AI_MODEL_MID", "LEKHA_AI_MODEL_LARGE"];
for (const k of AI_ENV) delete process.env[k];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
type NetHandler = (url: string, body: Any) => Response | Promise<Response>;
const net: { calls: { url: string; model: string }[]; on: NetHandler | null } = { calls: [], on: null };
globalThis.fetch = (async (input: Any, init?: Any) => {
  const url = String(input?.url ?? input);
  const body = JSON.parse(String(init?.body ?? "{}"));
  net.calls.push({ url, model: String(body.model ?? "") });
  return net.on ? net.on(url, body) : new Response("blocked by qc", { status: 503 });
}) as typeof fetch;

const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => {
  cks.push({ id, ok: !!ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : JSON.stringify(act) ?? "").slice(0, 700)}`}`);
};
const group = async (id: string, title: string, run: () => Promise<void>) => {
  console.log(`\n── ${id} · ${title} ──`);
  try { await run(); } catch (e) { chk(`${id}.throw`, "กลุ่มนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e)); }
};
const withEnv = async <T,>(env: Record<string, string | undefined>, fn: () => Promise<T> | T): Promise<T> => {
  const keep = Object.fromEntries(AI_ENV.map((k) => [k, process.env[k]]));
  for (const k of AI_ENV) delete process.env[k];
  for (const [k, v] of Object.entries(env)) if (v !== undefined) process.env[k] = v;
  try { return await fn(); } finally { for (const [k, v] of Object.entries(keep)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; } }
};

const { fault, releaseHung, installPgFault } = (await import("./lib/qc-pg-fault.mts" as string)) as Any;
installPgFault();
const { prisma } = await import("@/lib/core/db");
const provider: Any = await import("@/lib/ai/provider");
const gate: Any = await import("@/lib/ai/lekha/model-gate" as string).catch(() => null);
const state: Any = await import("@/lib/ai/lekha/state" as string).catch(() => null);

const TAG = `qc-lai2-${Date.now().toString(36)}`;
const ids: string[] = [];
const mk = async (n: string, status = "ACTIVE") => { const t = await prisma.tenant.create({ data: { name: `QC ประตูโมเดล ${n}`, slug: `${TAG}-${n}`, status: status as Any } }); ids.push(t.id); return t.id; };

type St = { on: true } | { on: false; reason: string };
const ON: St = { on: true };
const OFF: St = { on: false, reason: "not_opened" };
/** ผู้ให้บริการปลอมที่จำว่าถูกเรียกด้วยเป้าหมายใด */
const fakeMaker = (behave: (t: Any) => Any = () => ({ text: "ตอบ", tokensIn: 1, tokensOut: 1, model: "fake" })) => {
  const calls: Any[] = [];
  return { calls, makeProvider: (t: Any) => ({ chat: async () => { calls.push(t); const r = behave(t); if (r instanceof Error) throw r; return r; } }) };
};
const FAKE_ENV = { SHARK_AI_KEY: "qc-fake-or", SHARK_ANTHROPIC_KEY: "qc-fake-an" };
const MSG = [{ role: "user", content: "สวัสดี" }];
/** ชุดนี้สอบสถานะร้าน/ระดับโมเดล ไม่ใช่เพดาน ⇒ เสียบเพดานที่ให้เสมอ (เพดานจริง: qc-lekha-ai-cost) */
const freeBudget = { reserve: async (r: Any) => ({ id: "x", ...r }), settle: async () => {}, release: async () => {} };
const mkGate = (d: Any) => { const g = gate.createLekhaModelGate({ budget: freeBudget, ...d }); return (q: Any) => g(q && typeof q === "object" ? { taskId: "qc-task", ...q } : q); };
const errOf = async (f: () => Promise<unknown>): Promise<Any> => { try { await f(); return null; } catch (e) { return e; } };

try {
  chk("LAI-2.0", "มี src/lib/ai/lekha/model-gate.ts (lekhaModelFor · createLekhaModelGate) + state.ts (lekhaAiStateOf)", typeof gate?.lekhaModelFor === "function" && typeof gate?.createLekhaModelGate === "function" && typeof state?.lekhaAiStateOf === "function");
  if (gate && state) {
    const A = await mk("a"); const B = await mk("b"); const S = await mk("s", "SUSPENDED"); const C = await mk("c", "CLOSED");
    const only = (...open: string[]) => async (t: string): Promise<St> => (open.includes(t) ? ON : OFF);

    await group("LAI-2.1", "ร้านปิด = ไม่ได้โมเดล", async () => {
      await withEnv({ ...FAKE_ENV, SHARK_AI_MOCK: "1" }, async () => {
        const st = await state.lekhaAiStateOf(A);
        const r1 = await gate.lekhaModelFor({ tenantId: A, tier: "mid" });
        const r2 = await gate.lekhaModelFor({ tenantId: B, tier: "large" });
        chk("LAI-2.1a", "ตัวจริง: ทุกร้านปิดเป็นค่าเริ่มต้น แม้มีคีย์และ SHARK_AI_MOCK=1", st.on === false && r1.ok === false && r2.ok === false && !("model" in r1), [st, r1, r2]);
        const f = fakeMaker();
        const g = mkGate({ stateSource: only(A), makeProvider: f.makeProvider });
        const ok = await g({ tenantId: A, tier: "mid" });
        const rep = ok.ok ? await ok.model.chat(MSG) : null;
        chk("LAI-2.1b", "ตัวคุมบวก: ร้านที่สถานะ (เสียบ) เปิด = ได้โมเดลและตอบได้ คำตอบผูกร้าน A", ok.ok === true && rep?.text === "ตอบ" && rep?.served?.tenantId === A && f.calls.length === 1, [ok, rep]);
        const no = await g({ tenantId: B, tier: "mid" });
        chk("LAI-2.1c", "ร้านปิดผ่านประตูเดียวกัน = ปฏิเสธพร้อมเหตุ ไม่มีการเรียก", no.ok === false && no.reason === "not_opened" && f.calls.length === 1, no);
      });
    });

    await group("LAI-2.2", "ไม่ปนข้ามร้าน", async () => {
      await withEnv(FAKE_ENV, async () => {
        const f = fakeMaker();
        // หน่วงไม่เท่ากันเพื่อสลับลำดับจบ
        const src = async (t: string): Promise<St> => { await new Promise((r) => setTimeout(r, t === A ? 15 : 3)); return t === A ? ON : OFF; };
        const g = mkGate({ stateSource: src, makeProvider: f.makeProvider });
        const seq = [A, B, A, B, B, A, B, A, B, B];
        const par = await Promise.all(seq.map((t) => g({ tenantId: t, tier: "mid" })));
        chk("LAI-2.2a", "เรียกพร้อมกัน 10 คำขอสลับร้าน: A ได้ทุกครั้ง B ไม่ได้สักครั้ง", par.every((r: Any, i: number) => r.ok === (seq[i] === A)), par.map((r: Any) => r.ok));
        const ser: boolean[] = [];
        for (const t of seq) ser.push((await g({ tenantId: t, tier: "large" })).ok);
        chk("LAI-2.2b", "เรียกเรียงกันสลับร้าน: ผลเดียวกัน", ser.every((v, i) => v === (seq[i] === A)), ser);
        // ปิดกลางทาง
        let open = true;
        const f2 = fakeMaker();
        const g2 = mkGate({ stateSource: async () => (open ? ON : { on: false, reason: "paused" }), makeProvider: f2.makeProvider });
        const m = await g2({ tenantId: A, tier: "mid" });
        await m.model.chat(MSG);
        open = false;
        const e = await errOf(() => m.model.chat(MSG));
        chk("LAI-2.2c", "ถือโมเดลไว้แล้วร้านถูกพัก: ครั้งถัดไปไม่เรียก (ถามสถานะสดก่อนทุกครั้ง)", e?.name === "LekhaAiOffError" && e?.reason === "paused" && f2.calls.length === 1, [e?.name, e?.reason, f2.calls.length]);
        // ปิดระหว่างสลับระดับ
        open = true;
        const f3 = fakeMaker(() => { open = false; return new provider.AiProviderHttpError(429, "เต็ม"); });
        const m3 = await mkGate({ stateSource: async () => (open ? ON : OFF), makeProvider: f3.makeProvider })({ tenantId: A, tier: "mid" });
        const e3 = await errOf(() => m3.model.chat(MSG));
        chk("LAI-2.2d", "ร้านปิดระหว่างสลับระดับ: ไม่ยิงตัวถัดไป", e3?.name === "LekhaAiOffError" && f3.calls.length === 1, [e3?.name, f3.calls.length]);
      });
    });

    await group("LAI-2.3", "ไม่บอกร้าน/ร้านไม่มีจริง", async () => {
      await withEnv(FAKE_ENV, async () => {
        const f = fakeMaker();
        let asked = 0;
        const g = mkGate({ stateSource: async () => { asked++; return ON; }, makeProvider: f.makeProvider });
        const bad: Any[] = [undefined, null, "", "   ", ` ${A}`, 0, 1, true, {}, { not: "" }, [A], "x".repeat(200), `${A}\n`];
        const out = await Promise.all(bad.map((v) => g({ tenantId: v, tier: "mid" })));
        chk("LAI-2.3a", "ค่าร้านใช้ไม่ได้ทุกแบบ = bad_tenant โดยไม่ถามสถานะ", out.every((r: Any) => r.ok === false && r.reason === "bad_tenant") && asked === 0, out);
        const noArg = await Promise.all([g(undefined), g({}), g({ platform: "support" }), g({ tier: "mid" })]);
        chk("LAI-2.3b", "งานประจำ/งานแพลตฟอร์มที่ไม่มีร้าน = ปฏิเสธ (ไม่มีทางลัดแบบไม่บอกร้าน)", noArg.every((r: Any) => r.ok === false && r.reason === "bad_tenant") && asked === 0, noArg);
        const ghost = await g({ tenantId: `${TAG}-ghost`, tier: "mid" });
        const sus = await g({ tenantId: S, tier: "mid" });
        const clo = await g({ tenantId: C, tier: "mid" });
        chk("LAI-2.3c", "ร้านไม่มีจริง/ถูกระงับ/ปิดกิจการ = ปฏิเสธ แม้ตัวถามสถานะตอบเปิด", ghost.reason === "unknown_shop" && sus.reason === "shop_inactive" && clo.reason === "shop_inactive", [ghost, sus, clo]);
        chk("LAI-2.3d", "ตัวคุมบวก: ประตูเดียวกันกับร้านจริง = ได้", (await g({ tenantId: A, tier: "mid" })).ok === true);
        const badTier = await g({ tenantId: A, tier: "huge" });
        chk("LAI-2.3e", "ระดับโมเดลไม่รู้จัก = ปฏิเสธ (ไม่เดา)", badTier.ok === false && badTier.reason === "bad_tier", badTier);
        chk("LAI-2.3f", "ไม่มีการเรียกโมเดลในกลุ่มนี้", f.calls.length === 0, f.calls);
      });
    });

    await group("LAI-2.4", "อ่านสถานะไม่ได้ = ปิด", async () => {
      await withEnv(FAKE_ENV, async () => {
        const f = fakeMaker();
        const srcs: [string, Any][] = [
          ["โยน", async () => { throw new Error("db down"); }], ["โยนทันที", () => { throw new Error("sync"); }],
          ["undefined", async () => undefined], ["null", async () => null], ["true เปล่า", async () => true], ["on เป็นข้อความ", async () => ({ on: "true" })], ["on=1", async () => ({ on: 1 })], ["{}", async () => ({})],
        ];
        const res: Any[] = [];
        for (const [n, s] of srcs) res.push([n, await mkGate({ stateSource: s, makeProvider: f.makeProvider })({ tenantId: A, tier: "mid" })]);
        chk("LAI-2.4a", "สถานะโยน/รูปเพี้ยนทุกแบบ = state_unreadable", res.every(([, r]) => r.ok === false && r.reason === "state_unreadable"), res);
        const hang = await mkGate({ stateSource: () => new Promise(() => {}), stateTimeoutMs: 50, makeProvider: f.makeProvider })({ tenantId: A, tier: "mid" });
        chk("LAI-2.4b", "ตัวถามสถานะค้าง = ปิดภายในเวลาที่กำหนด", hang.ok === false && hang.reason === "state_unreadable", hang);
        fault.hang = /"OpsEvent"|"LekhaAiShop"/;
        const t0 = Date.now();
        const race = <T,>(p: Promise<T>) => Promise.race([p, new Promise<"ค้าง">((r) => setTimeout(() => r("ค้าง"), 4_000))]);
        const h1: Any = await race(mkGate({ stateSource: () => new Promise(() => {}), stateTimeoutMs: 50, makeProvider: f.makeProvider })({ tenantId: A, tier: "mid" }));
        const h2: Any = await race(state.readLekhaAiState(state.defaultStateSource, A, 50));
        const ms = Date.now() - t0;
        releaseHung();
        chk("LAI-2.4d", "🔴 ฐานค้างทั้งตัวอ่านและตัวจดเหตุการณ์ = ยังตอบปิดภายในเวลา", h1?.reason === "state_unreadable" && h2?.reason === "state_unreadable" && ms < 1_500, [h1, h2, ms]);
        const n0 = await prisma.opsEvent.count({ where: { tenantId: B, source: "lekha-ai" } });
        await mkGate({ stateSource: async () => { throw new Error("x"); }, makeProvider: f.makeProvider })({ tenantId: B, tier: "mid" });
        chk("LAI-2.4e", "ฐานปกติ: จดเหตุการณ์เสร็จก่อนตอบ (บน Vercel งานที่ลอยไว้หลังตอบอาจหาย)", (await prisma.opsEvent.count({ where: { tenantId: B, source: "lekha-ai" } })) === n0 + 1);
        chk("LAI-2.4c", "ไม่มีการเรียกโมเดล", f.calls.length === 0);
      });
    });

    await group("LAI-2.5", "ไม่ขึ้นต่อกันกับ LEKHA_OWN_AI", async () => {
      const f = fakeMaker();
      const g = mkGate({ stateSource: only(A), makeProvider: f.makeProvider });
      const seen: Any[] = [];
      for (const v of [undefined, "", "0", "1", "true"]) await withEnv({ ...FAKE_ENV, LEKHA_OWN_AI: v }, async () => {
        const [a, b, real] = [await g({ tenantId: A, tier: "mid" }), await g({ tenantId: B, tier: "mid" }), await gate.lekhaModelFor({ tenantId: A, tier: "mid" })];
        seen.push([v, a.ok, b.ok, real.ok]);
      });
      chk("LAI-2.5a", "สวิตช์เดิมเป็นค่าใดก็ตาม: A ได้ · B ไม่ได้ · ตัวจริงยังปิด", seen.every(([, a, b, r]) => a === true && b === false && r === false), seen);
      const kinds = () => [undefined, "fast", "smart"].map((t) => { const p = provider.resolveProvider(t); return p === null ? null : [p.constructor.name, p.model ?? null]; });
      const envs: Record<string, string>[] = [];
      for (const own of [undefined, "0", "1"]) for (const e of [{}, { SHARK_AI_MOCK: "1" }, { SHARK_AI_KEY: "k" }, { AI_PROVIDER: "anthropic", SHARK_ANTHROPIC_KEY: "k" }, { AI_PROVIDER: "anthropic" }, { SHARK_AI_KEY: "k", SHARK_AI_MODEL: "x/y" }]) envs.push({ ...(own ? { LEKHA_OWN_AI: own } : {}), ...e } as Record<string, string>);
      const F = provider.FAST_MODEL, M = provider.SMART_MODEL, an = provider.toAnthropicModelId;
      const expected = (e: Record<string, string>) => {
        if (e.LEKHA_OWN_AI !== "1") return [null, null, null];
        if (e.SHARK_AI_MOCK) return [1, 1, 1].map(() => ["MockProvider", null]);
        if (e.AI_PROVIDER) return e.SHARK_ANTHROPIC_KEY ? [["AnthropicProvider", an(M)], ["AnthropicProvider", an(F)], ["AnthropicProvider", an(M)]] : [null, null, null];
        if (!e.SHARK_AI_KEY) return [null, null, null];
        const m = e.SHARK_AI_MODEL; return [["OpenRouterProvider", m ?? M], ["OpenRouterProvider", m ?? F], ["OpenRouterProvider", m ?? M]];
      };
      const diff: Any[] = [];
      for (const e of envs) await withEnv({ ...e, LEKHA_AI_MODEL_MID: "claude-haiku-4-5", LEKHA_AI_MODEL_LARGE: "claude-sonnet-5" }, async () => {
        const before = JSON.stringify(kinds());
        const r = await g({ tenantId: A, tier: "large" });
        if (r.ok) await r.model.chat(MSG);
        const after = JSON.stringify(kinds());
        if (before !== JSON.stringify(expected(e)) || after !== before) diff.push([e, before, after]);
      });
      chk("LAI-2.5b", `resolveProvider() ใน ${envs.length} ชุดค่าตั้ง = ผลเดิม และไม่เปลี่ยนหลังใช้ประตูใหม่ (ปิด = null ทุกแบบ)`, diff.length === 0, diff);
    });

    await group("LAI-2.6", "สองระดับ · ผู้รับข้อมูลรายเดียว", async () => {
      const http = (s: number) => new provider.AiProviderHttpError(s, "x");
      const E = { ...FAKE_ENV, LEKHA_AI_MODEL_MID: "claude-haiku-4-5", LEKHA_AI_MODEL_LARGE: "claude-sonnet-5" };
      const run = async (env: Record<string, string>, tier: string, behave: (t: Any) => Any) => withEnv(env, async () => {
        const f = fakeMaker(behave);
        const m = await mkGate({ stateSource: only(A), makeProvider: f.makeProvider })({ tenantId: A, tier });
        if (!m.ok) return { m, path: [] as string[], calls: f.calls, rep: null as Any, err: null as Any };
        let rep: Any = null; const err = await errOf(async () => { rep = await m.model.chat(MSG); });
        return { m, path: f.calls.map((c) => c.model as string), calls: f.calls, rep, err };
      });
      const okR = { text: "ok", tokensIn: 1, tokensOut: 1, model: "m" };
      const p1 = await run(E, "mid", () => okR);
      const p2 = await run(E, "mid", (t) => (t.model === "claude-haiku-4-5" ? http(429) : okR));
      const p3 = await run(E, "mid", () => http(500));
      const p4 = await run(E, "large", () => new Error("The operation was aborted due to timeout"));
      const pe = await run(E, "mid", (t) => (t.slot === "mid" ? new Error("AI provider ตอบว่าง") : okR));
      chk("LAI-2.6i", "ระดับกลางตอบว่าง = ยกไปใหญ่ได้", J(pe.path) === J(["claude-haiku-4-5", "claude-sonnet-5"]) && pe.rep?.served?.slot === "large", pe.path);
      chk("LAI-2.6a", "ปกติ=กลาง · กลางถูกปัดเฉพาะรุ่น (429)=ใหญ่ · ผู้ให้บริการล่ม (500)=หยุดเลย ไม่ยก · ใหญ่ล่ม=หยุด ไม่ถอยไปกลาง", J(p1.path) === J(["claude-haiku-4-5"]) && J(p2.path) === J(["claude-haiku-4-5", "claude-sonnet-5"]) && p2.rep?.served?.slot === "large" && p2.rep?.served?.tier === "mid" && p2.rep?.served?.failed?.length === 1 && J(p3.path) === J(["claude-haiku-4-5"]) && J(p4.path) === J(["claude-sonnet-5"]), [p1.path, p2.path, p3.path, p4.path, p2.rep]);
      chk("LAI-2.6b", "ล่มหมด = LekhaAiUnavailableError ข้อความไทยสุภาพ ไม่มีเนื้อ error ดิบ", [p3, p4].every((p) => p.err?.name === "LekhaAiUnavailableError" && /[ก-๙]/.test(p.err.message) && !/50\d|provider|abort/i.test(p.err.message)), [p3.err?.message, p4.err?.message]);
      const p7 = await run(E, "mid", () => http(400));
      const p7b = await run(E, "mid", () => new Error("AI ปฏิเสธคำขอนี้ (นโยบายความปลอดภัยของผู้ให้บริการ)"));
      const p7c = await run(E, "mid", () => http(402));
      chk("LAI-2.6c", "คำขอผิดรูป (400) · ผู้ให้บริการปฏิเสธเนื้อหา · เครดิต/คีย์เสีย (402) = ไม่ยิงซ้ำ", [p7, p7b, p7c].every((p) => p.path.length === 1 && p.err), [p7.path, p7b.path, p7c.path]);
      const p9 = await run({ SHARK_ANTHROPIC_KEY: "k" }, "mid", () => okR);
      const p9b = await run({ SHARK_ANTHROPIC_KEY: "k", SHARK_AI_MODEL: "x/forced" }, "large", () => okR);
      chk("LAI-2.6d", "ไม่ตั้งรุ่น = ค่าเริ่มต้นกลาง/ใหญ่ของโค้ดเดิม (SHARK_AI_MODEL ของทางเดิมไม่มีผล)", J(p9.path) === J([provider.toAnthropicModelId(provider.FAST_MODEL)]) && J(p9b.path) === J([provider.toAnthropicModelId(provider.SMART_MODEL)]), [p9.path, p9b.path]);
      const p10 = await run({ SHARK_AI_KEY: "k" }, "mid", () => okR);
      const p10a = await run({ SHARK_AI_KEY: "k", AI_PROVIDER: "openrouter" }, "large", () => okR);
      const p10b = await run({ ...FAKE_ENV, LEKHA_AI_MODEL_LARGE: "openai/gpt-x" }, "large", () => okR);
      chk("LAI-2.6e", "มีแต่คีย์ OpenRouter = no_provider · ตั้งรุ่นของเจ้าอื่น = bad_model (ไม่ส่งข้อมูลร้านไปผู้รับที่ไม่อยู่ในความยินยอม)", [p10, p10a].every((p) => p.m.reason === "no_provider" && p.calls.length === 0) && p10b.m.reason === "bad_model" && p10b.calls.length === 0, [p10.m, p10a.m, p10b.m]);
      // ผู้ให้บริการจริงของโค้ดเดิม + เครือข่ายปลอม — คีย์ OpenRouter มีอยู่ครบ
      await withEnv({ ...E, SHARK_AI_KEY: "SECRET-OR", SHARK_ANTHROPIC_KEY: "SECRET-AN" }, async () => {
        net.calls.length = 0;
        net.on = (_u, body) => (body.model === "claude-haiku-4-5" ? new Response("down SECRET-ECHO", { status: 429 }) : Response.json({ model: "claude-sonnet-5", content: [{ type: "text", text: "จากระดับใหญ่" }], usage: { input_tokens: 3, output_tokens: 2 } }));
        const m = await mkGate({ stateSource: only(A) })({ tenantId: A, tier: "mid" });
        const dump = JSON.stringify(m) + String(m.model) + JSON.stringify(Object.entries(m.model ?? {}));
        const rep = await m.model.chat(MSG);
        chk("LAI-2.6f", "ใช้คลาสผู้ให้บริการเดิม: กลางถูกปัด → ใหญ่ตอบ (เครือข่ายปลอม 2 ครั้ง)", rep.text === "จากระดับใหญ่" && rep.tokensIn === 3 && J(net.calls.map((c) => c.model)) === J(["claude-haiku-4-5", "claude-sonnet-5"]), [rep, net.calls]);
        net.on = () => new Response("down SECRET-ECHO", { status: 529 });
        const e = await errOf(() => m.model.chat(MSG));
        const hosts = [...new Set(net.calls.map((c) => new URL(c.url).hostname))];
        chk("LAI-2.6g", "🔴 Anthropic ล่ม = ข้อผิดพลาดแบบปิด ไม่ตกไป OpenRouter แม้มีคีย์", e?.name === "LekhaAiUnavailableError" && net.calls.length === 3 && J(hosts) === J(["api.anthropic.com"]), [e?.name, hosts, net.calls.length]);
        await new Promise((r) => setTimeout(r, 800)); // การจดไม่ถูกรอ
        const ev = await prisma.opsEvent.findMany({ where: { tenantId: A, source: "lekha-ai" } });
        chk("LAI-2.6h", "คีย์ไม่หลุดในวัตถุที่คืน/ข้อผิดพลาด และบันทึกเหตุการณ์ไม่มีเนื้อ error ของผู้ให้บริการ", !(dump + String(e?.message) + JSON.stringify(e)).includes("SECRET") && ev.length > 0 && !JSON.stringify(ev).includes("SECRET"), [dump, ev]);
        net.on = null;
      });
    });
  }

  await group("LAI-2.7", "โครงสร้างของ src/", async () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|mts)$/.test(f)) files.push(p); } };
    walk(join(ROOT, "src"));
    const rows = files.map((p) => ({ f: relative(ROOT, p), src: readFileSync(p, "utf8") }));
    const LEKHA = "src/lib/ai/lekha/", PROV = "src/lib/ai/provider.ts";
    /** โดเมนที่ไฟล์ยิงเครือข่ายใน src/ อ้างได้ (ไล่ดู 30 ธ.ค.) — เพิ่มโดเมนใหม่ = ตรวจว่าไม่ใช่ผู้ให้บริการโมเดลแล้วค่อยเพิ่ม */
    const OUTBOUND = new Set(["access.line.me", "accounts.google.com", "api-data.line.me", "api.beamcheckout.com", "api.bunny.net", "api.line.me", "api.resend.com", "api.vercel.com", "challenges.cloudflare.com", "exp.host", "graph.facebook.com",
      "oauth2.googleapis.com", "openapi.dbd.go.th", "rest.ably.io", "sg.storage.bunnycdn.com", "shark.in.th", "static.line-scdn.net", "www.googleapis.com", "api.anthropic.com", "openrouter.ai", "lekha.plus", "localhost", "127.0.0.1"]);
    const HOSTS_LINE = readFileSync(join(ROOT, "scripts/qc-lekha-ai-gate.mts"), "utf8").split("\n").findIndex((l) => l.includes("const OUTBOUND = new Set")) + 1;
    /** ตัวสแกนเดียว: คืนข้อผิดของไฟล์หนึ่ง + จุดเรียก resolveProvider */
    const scan = (f: string, src: string): { bad: string[]; legacy: string[] } => {
      const bad: string[] = []; const legacy: string[] = [];
      const inLekha = f.startsWith(LEKHA);
      const sendsNet = /\b(fetch|fetchImpl|doFetch)\(|https?\.request\(|\baxios\b/.test(src);
      if (!inLekha && !sendsNet && !/Provider|lekha\/|openrouter\.ai|api\.anthropic\.com|LEKHA_|createLekhaModelGate|own-ai/.test(src)) return { bad, legacy };
      const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const at = (n: ts.Node) => `${f}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
      const spec = (n: ts.Node, s: string) => {
        const gateMod = /(^|\/)ai\/lekha\/model-gate$|(^|\/)lekha\/model-gate$/.test(s) || (inLekha && /^\.\/model-gate$/.test(s));
        if (gateMod && !inLekha) bad.push(`${at(n)} import ประตูโมเดลจากนอก ${LEKHA}`);
        if (f === PROV && /lekha/.test(s)) bad.push(`${at(n)} provider.ts import ประตูใหม่`);
        if (inLekha && /own-ai$/.test(s)) bad.push(`${at(n)} ประตูใหม่ผูกกับสวิตช์เดิม`);
      };
      const visit = (n: ts.Node) => {
        if (ts.isNewExpression(n) && /^(Mock|OpenRouter|Anthropic)Provider$/.test((ts.isPropertyAccessExpression(n.expression) ? n.expression.name : n.expression).getText()) && f !== PROV && f !== `${LEKHA}model-gate.ts`) bad.push(`${at(n)} สร้างผู้ให้บริการเอง`);
        if ((ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && ts.isStringLiteral(n.moduleSpecifier)) spec(n, n.moduleSpecifier.text);
        if (ts.isCallExpression(n)) {
          if ((n.expression.kind === ts.SyntaxKind.ImportKeyword || n.expression.getText() === "require") && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0])) spec(n, n.arguments[0].text);
          const callee = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : n.expression.getText();
          if (callee === "resolveProvider") { if (inLekha) bad.push(`${at(n)} ประตูใหม่เรียก resolveProvider`); else legacy.push(at(n)); }
        }
        if (ts.isIdentifier(n) && n.text === "createLekhaModelGate" && f !== `${LEKHA}model-gate.ts`) bad.push(`${at(n)} ใช้ตัวสร้างประตู (เสียบสถานะเองได้) นอกไฟล์ประตู`);
        // ตั้งชื่อใหม่/หยิบคลาสไปใช้ทางอ้อม (const X = p.AnthropicProvider · import { AnthropicProvider as X }) = ผิดเช่นกัน · type-only ผ่าน
        if (f !== PROV && f !== `${LEKHA}model-gate.ts` && (ts.isIdentifier(n) || ts.isStringLiteralLike(n)) && /^(Mock|OpenRouter|Anthropic)Provider$/.test(n.text) && !ts.isTypeReferenceNode(n.parent) && !(ts.isImportSpecifier(n.parent) && (n.parent.isTypeOnly || n.parent.parent.parent.isTypeOnly))) bad.push(`${at(n)} หยิบคลาสผู้ให้บริการ ${n.text}`);
        // โดเมนขาออกของไฟล์ที่ยิงเครือข่าย ต้องอยู่ในรายการที่ไล่ดูแล้ว · ใต้ lekha/ ห้ามมีเลย
        if ((ts.isStringLiteralLike(n) || ts.isTemplateHead(n)) && (inLekha || sendsNet)) {
          const host = /^(?:https?|wss?):\/\/([A-Za-z0-9.-]+)/.exec(n.text)?.[1];
          if (host && (inLekha || !OUTBOUND.has(host))) bad.push(`${at(n)} โดเมนขาออกใหม่ ${host}`);
        }
        if (ts.isStringLiteralLike(n) && /openrouter\.ai\/api|api\.anthropic\.com/.test(n.text) && f !== PROV) bad.push(`${at(n)} ที่อยู่ผู้ให้บริการนอก provider.ts`);
        if (inLekha && (ts.isStringLiteralLike(n) || ts.isIdentifier(n)) && n.text === "LEKHA_OWN_AI") bad.push(`${at(n)} ประตูใหม่อ่านสวิตช์เดิม`);
        // env LEKHA_AI_* ที่อนุญาต = ชื่อรุ่น 2 ตัว เท่านั้น — กันสวิตช์ที่เปิดทุกร้านพร้อมกัน
        if ((ts.isStringLiteralLike(n) || ts.isIdentifier(n)) && /^LEKHA_AI_[A-Z_]+$/.test(n.text) && inLekha && /env/.test(n.parent.getText()) && !/^LEKHA_AI_MODEL_(MID|LARGE)$/.test(n.text)) bad.push(`${at(n)} env ใหม่ ${n.text}`);
        ts.forEachChild(n, visit);
      };
      visit(sf);
      return { bad, legacy };
    };
    const all = rows.map((r) => scan(r.f, r.src));
    chk("LAI-2.7a", `สแกน ${rows.length} ไฟล์ใน src/: ไม่มีทางเรียกโมเดลนอกสองประตู และสองประตูไม่ปนกัน`, all.flatMap((x) => x.bad).length === 0, all.flatMap((x) => x.bad));
    const newHosts = all.flatMap((x) => x.bad).filter((b) => b.includes("โดเมนขาออกใหม่"));
    if (newHosts.length) console.log(`     วิธีแก้โดเมนใหม่: 1) ยืนยันว่าไม่ใช่ผู้ให้บริการโมเดล AI  2) ขอห้องฐานอนุมัติ  3) เพิ่มชื่อโดเมนใน OUTBOUND ที่ scripts/qc-lekha-ai-gate.mts บรรทัด ${HOSTS_LINE} · ถ้าเป็นผู้ให้บริการโมเดล ห้ามเพิ่ม ต้องผ่านประตู src/lib/ai/lekha/model-gate.ts`);
    chk("LAI-2.7d", "lekha.plus อยู่ในรายการโดเมนของเราเอง · โดเมนที่ไม่รู้จักยังถูกจับ", scan("src/lib/x.ts", `await fetch("https://lekha.plus/api")`).bad.length === 0 && scan("src/lib/x.ts", `await fetch("https://lekha.plus.evil.io/api")`).bad.length === 1 && HOSTS_LINE > 0);
    const probes: [string, string][] = [
      ["src/lib/x.ts", `import { MockProvider } from "@/lib/ai/provider"; new MockProvider();`], ["src/lib/x.ts", `const p = await import("@/lib/ai/provider"); new p.OpenRouterProvider("k","m");`],
      ["src/lib/ai/x.ts", `import { lekhaModelFor } from "./lekha/model-gate";`], ["src/lib/x.ts", `const g = await import("@/lib/ai/lekha/model-gate");`],
      ["src/lib/ai/lekha/y.ts", `import { createLekhaModelGate } from "./model-gate";`], ["src/lib/x.ts", `fetch("https://openrouter.ai/api/v1/chat/completions")`],
      [PROV, `import { a } from "./lekha/state";`], ["src/lib/ai/lekha/y.ts", `import { ownAiEnabled } from "@/lib/core/own-ai";`], ["src/lib/ai/lekha/y.ts", `import { resolveProvider } from "../provider"; resolveProvider();`],
      ["src/lib/ai/lekha/y.ts", `if (process.env.LEKHA_AI_ON_ALL === "1") on();`], ["src/lib/ai/lekha/y.ts", `process.env["LEKHA_OWN_AI"]`],
      ["src/lib/x.ts", `const p = await import("@/lib/ai/provider"); const X = p.AnthropicProvider; new X("k","m");`], ["src/lib/x.ts", `import { OpenRouterProvider as Q } from "@/lib/ai/provider"; new Q("k","m");`], ["src/lib/x.ts", `const K = "MockProvider"; new p[K]();`],
      ["src/lib/x.ts", `await fetch("https://api.openai.com/v1/chat/completions")`], ["src/lib/x.ts", "await fetch(`https://generativelanguage.googleapis.com/v1/${m}`)"], ["src/lib/ai/lekha/y.ts", `const u = "https://example.com/a";`],
    ];
    const missed = probes.filter(([f, s]) => scan(f, s).bad.length === 0);
    chk("LAI-2.7b", `ตัวคุมบวก: ตัวสแกนจับโค้ดผิด ${probes.length} แบบได้ครบ`, missed.length === 0, missed);
    const legacy = all.flatMap((x) => x.legacy);
    const nulls = await withEnv({ ...FAKE_ENV, SHARK_AI_MOCK: "1" }, () => [undefined, "fast", "smart"].every((t) => provider.resolveProvider(t) === null));
    chk("LAI-2.7c", `จุดเรียก resolveProvider() เดิม ${legacy.length} จุด — สวิตช์เดิมปิด = null ทุกระดับ แม้มีคีย์และโหมดจำลอง`, legacy.length >= 30 && nulls, legacy);
    console.log("  รายชื่อจุดเรียกเดิม:"); for (const l of legacy) console.log(`    ${l}`);
  });
  chk("LAI-2.8", "ไม่มีการเรียกเครือข่ายนอกจากตัวปลอมที่ตั้งใจ (3 ครั้งใน LAI-2.6f–g)", net.calls.length === (gate ? 3 : 0), net.calls);
} finally {
  await prisma.opsEvent.deleteMany({ where: { tenantId: { in: ids } } }).catch(() => {});
  await prisma.tenant.deleteMany({ where: { id: { in: ids } } }).catch((e: unknown) => console.log("  ⚠️ cleanup", String(e).slice(0, 200)));
  await prisma.$disconnect();
}
function J(v: unknown): string { return JSON.stringify(v); }
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W02 ประตูโมเดล =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
