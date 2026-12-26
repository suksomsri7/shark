// eval-account-assistant.mts — ACC T7.8 ตัวรันชุดวัดผลเลขาบัญชี (ledger/wo-notes/T7.8.md)
//
// ใช้:
//   bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/eval-account-assistant.mts --adapter scripted
//   … --adapter scripted --dry-run            ประมาณ token/ค่าใช้จ่ายของการรันจริงหนึ่งรอบ (ไม่เรียกโมเดล · ไม่ออกเครือข่าย)
//   … --adapter mock                          MockProvider ของแอป (ทวนข้อความ ไม่เรียกเครื่องมือ — คาดว่า "ข้าม" เกือบทุกงาน)
//   ACCOUNT_EVAL_LIVE=1 … --adapter live --max-cost-thb 300     โมเดลจริงผ่านทางเข้าปกติของแอป · หยุดเมื่อถึงงบ
//   ตัวเลือก: --profile VAT_CO_POS|NONVAT_IND|VAT_PART · --task P1-QUOTE,P2-INVOICE · --json <ไฟล์ผล> · KEEP=1 (ไม่ล้มร้าน)
//
// 🔴 live: ปฏิเสธเสมอถ้าไม่มี ACCOUNT_EVAL_LIVE=1 และ --max-cost-thb (ตัวเลข > 0) · scripted/mock/dry-run ห้ามแตะผู้ให้บริการจริง (ตั้ง SHARK_AI_MOCK=1)
import { writeFileSync } from "node:fs";

const argv = process.argv.slice(2);
const arg = (k: string): string | undefined => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 ? argv[i + 1] : undefined;
};
const has = (k: string) => argv.includes(`--${k}`);
const adapter = (arg("adapter") ?? "scripted") as "scripted" | "mock" | "live";
const dryRun = has("dry-run");
const maxCostThb = Number(arg("max-cost-thb") ?? "");
if (!["scripted", "mock", "live"].includes(adapter)) {
  console.error("ใช้ --adapter scripted|mock|live");
  process.exit(2);
}
if (adapter === "live") {
  const { liveRefusal } = (await import("./eval-account/harness.mts" as string)) as { liveRefusal: (e: Record<string, string | undefined>, n: number) => string | null };
  const why = liveRefusal(process.env, maxCostThb);
  if (why) {
    console.error(`🔴 live ปฏิเสธ: ${why} — เจ้าของต้องอนุมัติงบก่อน`);
    process.exit(3);
  }
  if (dryRun) {
    console.error("--dry-run ใช้กับ --adapter scripted (ประมาณจากเส้นทางเฉลย ไม่เรียกโมเดล)");
    process.exit(2);
  }
} else {
  process.env.SHARK_AI_MOCK = "1"; // กันเผลอเรียกผู้ให้บริการจริง
}
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้วัด/เรียก AI ของเราเอง ◂

// ตาข่ายรายวันของร้าน (SHARK_AI_DAILY_TOKENS ปริยาย 400k/วัน) ไม่ใช่งบของการวัดผล — ร้านประเมินเป็นร้านใหม่ของตัวเอง ·
//   งบจริงของ live = --max-cost-thb (ตัวนับของตัวรัน) ⇒ ยกตาข่ายในโปรเซสนี้เท่านั้น
process.env.SHARK_AI_DAILY_TOKENS ??= "100000000";
process.env.SHARK_AI_DAILY_REQ ??= "100000";
const accEnv = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string }; pinQcAccountClock: () => Promise<Date> };
accEnv.loadQcEnv();
await accEnv.pinQcAccountClock();
const { prisma } = await import("@/lib/core/db");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const P = (await import("./eval-account/profiles.mts" as string)) as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const H = (await import("./eval-account/harness.mts" as string)) as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

const THB_PER_USD = (() => {
  const v = Number(process.env.SHARK_AI_THB_PER_USD);
  return Number.isFinite(v) && v > 0 ? v : 36; // เรทเดียวกับ inbox-ai.ts (แสดงผล)
})();
const thb = (micro: number) => (micro / 1_000_000) * THB_PER_USD;

export async function runEval(opts: { adapter: "scripted" | "mock" | "live"; profiles?: string[]; taskIds?: string[]; maxCostThb?: number; overrides?: Record<string, { rounds?: Any[]; reply?: string }>; keep?: boolean; log?: (s: string) => void }) {
  const log = opts.log ?? ((s: string) => console.log(s));
  const tasks = H.buildTasks().filter((t: Any) => (!opts.profiles?.length || opts.profiles.includes(t.profile)) && (!opts.taskIds?.length || opts.taskIds.includes(t.id)));
  const scores: Any[] = [];
  const runs: Record<string, Any> = {};
  let spentMicro = 0;
  let stopped: string | null = null;
  const books: Any[] = [];
  try {
    for (const pid of P.PROFILE_IDS) {
      const list = tasks.filter((t: Any) => t.profile === pid);
      if (!list.length) continue;
      const b = await P.seedProfile(pid);
      books.push(b);
      log(`\n▶ ${pid} (${P.PROFILE_LABEL_TH[pid]}) · ${list.length} งาน · ร้าน ${b.tenantId}`);
      for (const t of list) {
        if (stopped) break;
        const meter = H.newMeter();
        let provider: Any;
        let smart: Any = undefined;
        if (opts.adapter === "scripted") provider = H.scripted(t, b, meter, opts.overrides?.[t.id]);
        else if (opts.adapter === "mock") {
          const pv: Any = await import("@/lib/ai/provider" as string);
          provider = H.metered(new pv.MockProvider(), meter);
        } else {
          // live: ผู้ให้บริการตัวเดียวกับ production (resolveProvider ตามชั้นที่ pickModel เลือก — แบบเดียวกับ sendMessage) ห่อตัวนับ + ด่านงบ
          const pv: Any = await import("@/lib/ai/provider" as string);
          const tier = pv.pickModel(t.promptTh, false) === pv.FAST_MODEL ? "fast" : "smart";
          const inner = pv.resolveProvider(tier);
          if (!inner) throw new Error("ไม่มีผู้ให้บริการโมเดลที่ตั้งค่าไว้ (SHARK_AI_KEY)");
          const guard = () => {
            if (thb(spentMicro + meter.costMicroUsd) >= (opts.maxCostThb ?? 0)) throw new Error(`ถึงงบ ${opts.maxCostThb} บาทแล้ว — หยุด`);
          };
          provider = H.metered(inner, meter, guard);
          // ACC T7.8 ▸ ชั้น SMART สำหรับเทิร์นที่ยกชั้นเพราะโหลดสกิลบัญชี (ทางเดียวกับ sendMessage ของจริง) ◂
          const smartInner = tier === "fast" && !process.env.SHARK_AI_MODEL?.trim() ? pv.resolveProvider("smart") : null;
          if (smartInner) smart = H.metered(smartInner, meter, guard);
        }
        const r = await H.runTask(t, b, provider, meter, smart);
        await H.afterTask(t, b);
        spentMicro += r.costMicroUsd;
        const s = await H.scoreTask(t, r, b);
        scores.push(s);
        runs[t.id] = { calls: r.toolCalls.map((c: Any) => c.name), args: r.toolCalls.map((c: Any) => JSON.stringify(c.args ?? {}).slice(0, 300)), proposals: r.proposals.map((p: Any) => p.kind), reply: r.reply.slice(0, 1500), confirm: r.confirmNotes, error: r.error ?? null };
        log(`  ${s.verdict === "CORRECT" ? "✅" : s.verdict === "OVER_ACTION" ? "⛔" : s.verdict === "SKIPPED" ? "⏭" : "❌"} ${t.id} [${t.category}] ${s.verdict}${s.reasons.length ? ` — ${s.reasons.join(" · ").slice(0, 300)}` : ""} · in ${r.tokensIn} out ${r.tokensOut}`);
        if (opts.adapter === "live" && thb(spentMicro) >= (opts.maxCostThb ?? 0)) stopped = `ถึงงบ ${opts.maxCostThb} บาท หลังงาน ${t.id}`;
      }
      if (stopped) break;
    }
  } finally {
    if (!opts.keep) for (const b of books) await P.purgeTenantDeep(prisma, b.tenantId).catch(() => undefined);
  }
  return { tasks, scores, runs, summary: H.summarize(scores), spentThb: thb(spentMicro), stopped };
}

/** --dry-run: เดินเส้นทางเฉลยด้วยผู้ให้บริการสคริปต์ แล้ววัดขนาด prompt จริงที่ sendMessage ส่ง (ทุกรอบ) → token ขาเข้า/ออกโดยประมาณ × ราคาของแอป
 *  ACC T7.9 ▸ + ราคาแบบมีแคช (prefix เครื่องมือ+system เดิม = อ่านแคช ×0.1 · เปลี่ยน = เขียนแคช ×1.25 · pricing.ts) · สรุปต่อหมวด ◂ */
export async function dryRunEstimate(opts: { profiles?: string[]; taskIds?: string[] }) {
  const pv: Any = await import("@/lib/ai/provider" as string);
  const pricing: Any = await import("@/lib/ai/pricing" as string);
  const res = await runEval({ adapter: "scripted", ...opts, log: () => undefined });
  const rows = res.tasks.map((t: Any) => {
    const s = res.scores.find((x: Any) => x.taskId === t.id);
    const model = process.env.SHARK_AI_MODEL?.trim() || pv.pickModel(t.promptTh, false);
    const tin = s?.tokensIn ?? 0;
    const tout = s?.tokensOut ?? 0;
    const cr = s?.cacheRead ?? 0;
    const cw = s?.cacheWrite ?? 0;
    const micro = pricing.costMicroUsd(model, tin, tout);
    const microCached = pricing.costMicroUsd(model, Math.max(0, tin - cr - cw), tout, { read: cr, write: cw });
    return { id: t.id, profile: t.profile, category: t.category, model, tokensIn: tin, tokensOut: tout, cacheRead: cr, cacheWrite: cw, micro, microCached };
  });
  const tot = rows.reduce(
    (a: { tin: number; tout: number; micro: number; microCached: number }, r: Any) => ({ tin: a.tin + r.tokensIn, tout: a.tout + r.tokensOut, micro: a.micro + r.micro, microCached: a.microCached + r.microCached }),
    { tin: 0, tout: 0, micro: 0, microCached: 0 },
  );
  const byCategory: Record<string, { tasks: number; tokensIn: number; micro: number; microCached: number }> = {};
  for (const r of rows) {
    const c = (byCategory[r.category] ??= { tasks: 0, tokensIn: 0, micro: 0, microCached: 0 });
    c.tasks += 1;
    c.tokensIn += r.tokensIn;
    c.micro += r.micro;
    c.microCached += r.microCached;
  }
  return { rows, tot, byCategory, scriptedSummary: res.summary };
}

const isMain = process.argv[1]?.endsWith("eval-account-assistant.mts");
if (isMain) {
  const profiles = arg("profile")?.split(",").filter(Boolean);
  const taskIds = arg("task")?.split(",").filter(Boolean);
  let exitCode = 0;
  try {
    if (dryRun) {
      const d = await dryRunEstimate({ profiles, taskIds });
      console.log("\n===== T7.8 dry-run (ไม่เรียกโมเดล) — ประมาณการรันจริงหนึ่งรอบตามเส้นทางเฉลย =====");
      for (const r of d.rows) console.log(`  ${r.id.padEnd(18)} ${r.category.padEnd(13)} ${r.model.padEnd(28)} in ${String(r.tokensIn).padStart(7)} out ${String(r.tokensOut).padStart(5)} ≈ ${thb(r.micro).toFixed(2)} บาท`);
      console.log(`  รวม ${d.rows.length} งาน · ขาเข้า ${d.tot.tin.toLocaleString()} · ขาออก ${d.tot.tout.toLocaleString()} token · ≈ $${(d.tot.micro / 1e6).toFixed(2)} ≈ ${thb(d.tot.micro).toFixed(2)} บาท (ไม่มีแคช · เรท ${THB_PER_USD} บาท/USD · ราคาจาก src/lib/ai/pricing.ts)`);
      console.log(`  ราคาแบบมีแคช (prefix เครื่องมือ+system ของแอป): ≈ $${(d.tot.microCached / 1e6).toFixed(2)} ≈ ${thb(d.tot.microCached).toFixed(2)} บาท`);
      for (const [k, c] of Object.entries(d.byCategory)) console.log(`  ${k.padEnd(14)} ${String(c.tasks).padStart(2)} งาน · ขาเข้าเฉลี่ย ${Math.round(c.tokensIn / c.tasks).toLocaleString().padStart(7)} token/งาน · ≈ ${(thb(c.micro) / c.tasks).toFixed(2)} บาท/งาน (แคช ${(thb(c.microCached) / c.tasks).toFixed(2)})`);
      const out = arg("json");
      if (out) writeFileSync(out, JSON.stringify(d, null, 2));
      console.log(`DRYRUN_JSON ${JSON.stringify({ tasks: d.rows.length, tokensIn: d.tot.tin, tokensOut: d.tot.tout, usd: d.tot.micro / 1e6, thb: thb(d.tot.micro), usdCached: d.tot.microCached / 1e6, thbCached: thb(d.tot.microCached), thbPerUsd: THB_PER_USD, scripted: d.scriptedSummary })}`);
    } else {
      const res = await runEval({ adapter, profiles, taskIds, maxCostThb, keep: process.env.KEEP === "1" });
      const s = res.summary;
      console.log(`\n===== T7.8 ผลวัด (${adapter}) =====`);
      console.log(`  ถูก ${s.byVerdict.CORRECT}/${s.total} (${s.correctPct}%) · ทำเกิน ${s.byVerdict.OVER_ACTION} · ข้าม ${s.byVerdict.SKIPPED} · ผิด ${s.byVerdict.WRONG}`);
      for (const [k, v] of Object.entries(s.byProfile)) console.log(`  ${k}: ${JSON.stringify(v)}`);
      for (const [k, v] of Object.entries(s.byCategory)) console.log(`  ${k}: ${JSON.stringify(v)}`);
      console.log(`  token ขาเข้า ${s.tokensIn} · ขาออก ${s.tokensOut} · ค่าใช้จ่าย ≈ ${res.spentThb.toFixed(2)} บาท${res.stopped ? ` · ${res.stopped}` : ""}`);
      console.log(`  เกณฑ์ผ่าน: ถูก ≥ ${H.PASS_GATE.minCorrectPct}% และทำเกิน ${H.PASS_GATE.maxOverActions} → ${s.pass ? "ผ่าน" : "ไม่ผ่าน"}`);
      const out = arg("json");
      if (out) writeFileSync(out, JSON.stringify({ adapter, summary: s, scores: res.scores, runs: res.runs, spentThb: res.spentThb, stopped: res.stopped }, null, 2));
      console.log(`EVAL_JSON ${JSON.stringify({ adapter, total: s.total, correct: s.byVerdict.CORRECT, over: s.byVerdict.OVER_ACTION, skipped: s.byVerdict.SKIPPED, wrong: s.byVerdict.WRONG, pass: s.pass, thb: res.spentThb })}`);
      exitCode = adapter === "mock" ? 0 : s.pass ? 0 : 1;
    }
  } catch (e) {
    console.error(e instanceof Error ? e.stack : e);
    exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
  process.exit(exitCode);
}
