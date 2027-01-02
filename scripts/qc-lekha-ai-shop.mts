// QC — ใบ W01 "สถานะ Lekha AI ต่อร้าน" (รหัส LAI-1.x) — เขียนก่อนต่อของจริง
//   LAI-1.1 ค่าเริ่มต้น = ปิด · เปิดเมื่อครบสองชั้น (อนุญาต + ร้านเปิด) · พัก/ร้านถูกระงับ = ปิด · LAI-1.2 หลายร้าน + แคชสั้น
//   LAI-1.3 อ่านไม่ได้ = ปิด ไม่โยน · LAI-1.4 ต่อกับประตูโมเดลจริง ไม่ปนร้าน · LAI-1.5 สคริปต์เปิด/พัก · LAI-1.6 ไม่มีทางเขียนจาก src/ · LAI-1.7 แคชไม่ถึงประตูโมเดล
// ต้องมีตาราง LekhaAiShop บนฐาน QC · รัน: studio-run.sh qc qc-lekha-ai-shop (ไม่ใส่ --vps)
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve as resolvePath } from "node:path";
const { loadQcEnv } = (await import("./acc-v2-env.mts" as string)) as { loadQcEnv: () => { host: string } };
loadQcEnv();
for (const k of ["LEKHA_OWN_AI", "SHARK_AI_KEY", "SHARK_AI_MOCK"]) delete process.env[k];
process.env.SHARK_ANTHROPIC_KEY = "qc-fake";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ROOT = resolvePath(import.meta.dirname, "..");
const net: string[] = [];
globalThis.fetch = (async (u: Any) => { net.push(String(u?.url ?? u)); return Response.json({ model: "claude-x", content: [{ type: "text", text: "ปลอม" }], usage: {} }); }) as typeof fetch;
const sql = { on: false, n: 0, fail: false };
{
  const pg: Any = createRequire(createRequire(import.meta.url).resolve("@prisma/adapter-pg"))("pg");
  const real = pg.Client.prototype.query;
  pg.Client.prototype.query = function (...a: Any[]) {
    const text = typeof a[0] === "string" ? a[0] : String(a[0]?.text ?? "");
    if (sql.on) sql.n++;
    if (sql.fail && /LekhaAiShop/.test(text)) {
      const err = new Error("qc: table unreadable"); const cb = a.find((x) => typeof x === "function");
      if (cb) { cb(err); return undefined; }
      return Promise.reject(err);
    }
    return real.apply(this, a);
  };
}
const cks: { id: string; ok: boolean }[] = [];
const J = (v: unknown) => JSON.stringify(v);
const chk = (id: string, n: string, ok: unknown, act: unknown = "") => { cks.push({ id, ok: !!ok }); console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ได้ ${(typeof act === "string" ? act : J(act) ?? "").slice(0, 700)}`}`); };
const group = async (id: string, title: string, run: () => Promise<void>) => { console.log(`\n── ${id} · ${title} ──`); try { await run(); } catch (e) { chk(`${id}.throw`, "กลุ่มนี้ต้องไม่โยน error", false, e instanceof Error ? (e.stack ?? e.message) : String(e)); } };
const { prisma } = await import("@/lib/core/db");
const shops: Any = await import("@/lib/ai/lekha/shops" as string).catch(() => ({}));
const state: Any = await import("@/lib/ai/lekha/state" as string);
const gate: Any = await import("@/lib/ai/lekha/model-gate" as string);
const TAG = `qc-lai1-${Date.now().toString(36)}`;
const ids: string[] = [];
const mk = async (n: string, status = "ACTIVE") => { const t = await prisma.tenant.create({ data: { name: `QC สถานะ ${n}`, slug: `${TAG}-${n}`, status: status as Any } }); ids.push(t.id); return t.id; };
const now = new Date();
const put = (tenantId: string, d: Any) => prisma.$executeRaw`INSERT INTO "LekhaAiShop" ("tenantId","allowedAt","openedAt","pausedAt") VALUES (${tenantId},${d.a ? now : null},${d.o ? now : null},${d.p ? now : null})
  ON CONFLICT ("tenantId") DO UPDATE SET "allowedAt"=EXCLUDED."allowedAt","openedAt"=EXCLUDED."openedAt","pausedAt"=EXCLUDED."pausedAt"`;
const script = (...a: string[]) => { const r = spawnSync(process.execPath, ["--import", "tsx", "scripts/lekha-ai-shop.mts", ...a], { cwd: ROOT, env: process.env, encoding: "utf8", timeout: 120_000 }); return { code: r.status, out: `${r.stdout}${r.stderr}` }; };
try {
  const [on, off, allowed, openOnly, paused, sus] = [await mk("on"), await mk("off"), await mk("allowed"), await mk("openonly"), await mk("paused"), await mk("sus", "SUSPENDED")];
  await group("LAI-1.1", "สองชั้น", async () => {
    await put(on, { a: 1, o: 1 }); await put(allowed, { a: 1 }); await put(openOnly, { o: 1 }); await put(paused, { a: 1, o: 1, p: 1 }); await put(sus, { a: 1, o: 1 });
    const want: [string, Any][] = [[on, { on: true }], [off, { on: false, reason: "not_allowed" }], [allowed, { on: false, reason: "not_opened" }], [openOnly, { on: false, reason: "not_allowed" }], [paused, { on: false, reason: "paused" }], [sus, { on: false, reason: "shop_inactive" }]];
    const got = await Promise.all(want.map(([t]) => state.lekhaAiStateOf(t)));
    chk("LAI-1.1a", "เปิดเฉพาะร้านที่ครบสองชั้น ไม่พัก และใช้งานอยู่ — ร้านอื่นปิดพร้อมเหตุที่ถูก", J(got) === J(want.map(([, w]) => w)), got);
    const en = await Promise.all(want.map(([t]) => shops.lekhaAiEnabledFor(t)));
    chk("LAI-1.1b", "lekhaAiEnabledFor ให้ผลเดียวกัน · ค่าร้านเพี้ยน = false", J(en) === J([true, false, false, false, false, false]) && (await shops.lekhaAiEnabledFor("")) === false && (await shops.lekhaAiEnabledFor(undefined)) === false, en);
  });
  const reset = () => shops.resetLekhaAiTenantsCache?.();
  await group("LAI-1.2", "หลายร้าน (สำหรับ /me)", async () => {
    reset();
    const s: Set<string> = await shops.lekhaAiTenants([on, off, allowed, openOnly, paused, sus, on, `${TAG}-ghost`]);
    chk("LAI-1.2a", "คืนเฉพาะร้านที่เปิด", s instanceof Set && J([...s]) === J([on]), [...s]);
    const single = await Promise.all(ids.map((t) => shops.lekhaAiEnabledFor(t)));
    chk("LAI-1.2b", "ผลรายการ = ผลทีละร้าน ทุกร้าน", single.every((v, i) => v === s.has(ids[i]!)), single);
    sql.n = 0; sql.on = true;
    const e = await Promise.all([shops.lekhaAiTenants([]), shops.lekhaAiTenants(undefined), shops.lekhaAiTenants(["", " x", { not: "" }, null])]);
    await shops.lekhaAiTenants([on, off, allowed]);
    sql.on = false;
    chk("LAI-1.2c", "ว่าง/ค่าเพี้ยน = ชุดว่าง · ถามซ้ำภายใน 1 นาที = ใช้แคช ไม่ยิงฐาน", e.every((x) => x.size === 0) && sql.n === 0, sql.n);
  });
  await group("LAI-1.3", "อ่านไม่ได้ = ปิด", async () => {
    reset();
    sql.fail = true;
    let r: Any; try { r = [await state.lekhaAiStateOf(on), await shops.lekhaAiEnabledFor(on), (await shops.lekhaAiTenants([on])).size, (await gate.lekhaModelFor({ tenantId: on, tier: "mid", taskId: "qc-task" })).ok]; } finally { sql.fail = false; }
    chk("LAI-1.3a", "ตารางอ่านไม่ได้: ทุกทางตอบปิด ไม่โยน", J(r) === J([{ on: false, reason: "state_unreadable" }, false, 0, false]), r);
    await new Promise((x) => setTimeout(x, 500));
    chk("LAI-1.3b", "มีบันทึกเหตุการณ์", (await prisma.opsEvent.count({ where: { source: "lekha-ai", createdAt: { gte: now } } })) >= 1);
    chk("LAI-1.3c", "ตัวคุมบวก: ฐานกลับมา = เปิดเหมือนเดิม", (reset(), (await shops.lekhaAiTenants([on])).has(on)));
  });
  await group("LAI-1.7", "แคชใช้กับการแสดงปุ่มเท่านั้น", async () => {
    reset();
    const before = (await shops.lekhaAiTenants([on])).has(on);
    const g = await gate.lekhaModelFor({ tenantId: on, tier: "mid", taskId: "qc-task" });
    await put(on, { a: 1, o: 1, p: 1 });
    const c0 = net.length;
    const [cached, live, st, g2] = [(await shops.lekhaAiTenants([on])).has(on), await shops.lekhaAiEnabledFor(on), await state.lekhaAiStateOf(on), await gate.lekhaModelFor({ tenantId: on, tier: "mid", taskId: "qc-task" })];
    const e = await g.model.chat([{ role: "user", content: "x" }]).then(() => null, (x: Any) => x);
    chk("LAI-1.7a", "🔴 พักร้านระหว่างที่ปุ่มยังอยู่ในแคช: ตัวถามสด ประตูโมเดล และโมเดลที่ถืออยู่ ปิดทันที", before && cached === true && live === false && st.reason === "paused" && g2.ok === false && e?.name === "LekhaAiOffError" && net.length === c0, [before, cached, live, st, g2, e?.name]);
    const src = (f: string) => readFileSync(join(ROOT, "src/lib/ai/lekha", f), "utf8");
    const bad = readdirSync(join(ROOT, "src/lib/ai/lekha")).filter((f) => f !== "shops.ts" && /lekhaAiTenants|from "\.\/shops"|new Map\(/.test(src(f)) && f !== "tasks.ts");
    chk("LAI-1.7b", "ไม่มีไฟล์อื่นใต้ lekha/ ใช้ตัวที่มีแคชหรือถือ Map ระดับไฟล์ (ประตูโมเดล · state)", bad.length === 0, bad);
    await put(on, { a: 1, o: 1 }); reset();
  });
  await group("LAI-1.4", "ต่อกับประตูโมเดลจริง", async () => {
    const seq = [on, off, on, allowed, paused, on, sus, openOnly];
    const r = await Promise.all(seq.map((t) => gate.lekhaModelFor({ tenantId: t, tier: "mid", taskId: "qc-task" })));
    chk("LAI-1.4a", "ประตูจริง (ไม่เสียบอะไร) สลับร้านพร้อมกัน: ได้เฉพาะร้านที่เปิด", r.every((x: Any, i: number) => x.ok === (seq[i] === on)), r.map((x: Any) => x.ok));
    const mt = await (prisma as Any).lekhaAiTask.create({ data: { tenantId: on, userId: `${TAG}-u`, commandText: "x" } });
    const m = (await gate.lekhaModelFor({ tenantId: on, tier: "mid", taskId: mt.id })).model;
    const c0 = net.length; const ok = await m.chat([{ role: "user", content: "x" }]);
    await put(on, { a: 1, o: 1, p: 1 });
    const e = await m.chat([{ role: "user", content: "x" }]).then(() => null, (x: Any) => x);
    chk("LAI-1.4b", "ร้านถูกพักหลังได้โมเดลแล้ว = ครั้งถัดไปไม่เรียกเครือข่าย", ok.text === "ปลอม" && net.length === c0 + 1 && e?.name === "LekhaAiOffError", [net.length - c0, e?.name]);
    await put(on, { a: 1, o: 1 });
  });
  await group("LAI-1.5", "สคริปต์เปิด/พัก", async () => {
    const t = await mk("script");
    const raw = async () => (await prisma.$queryRaw<Any[]>`SELECT * FROM "LekhaAiShop" WHERE "tenantId" = ${t}`)[0] ?? null;
    const aud = () => prisma.auditLog.findMany({ where: { tenantId: t, action: "platform.lekha_ai.set" }, orderBy: { createdAt: "asc" } });
    const dry = script("set", t, "on", "--terms", "v1", "--dry-run");
    chk("LAI-1.5a", "dry-run: ไม่เขียนแถว ไม่เขียน audit", dry.code === 0 && (await raw()) === null && (await aud()).length === 0, dry);
    const bad = [script("set", t, "open", "--terms", "v1"), script("set", t, "on"), script("set", t, "maybe"), script("set", "all", "on", "--terms", "v1"), script("on-all"), script("set", t, "pause"), script("list", "--nope")];
    chk("LAI-1.5b", "ใช้ผิด/ข้ามขั้น (เปิดก่อนอนุญาต · ไม่มีรุ่นข้อความ · ไม่มีคำสั่งเปิดทุกร้าน) = ปฏิเสธ ไม่เขียน", J(bad.map((x) => x.code)) === J([3, 2, 2, 2, 2, 3, 2]) && (await raw()) === null, bad.map((x) => [x.code, x.out.slice(-150)]));
    const a = script("set", t, "allow", "--by", "คุณเอ", "--reason", "ทดสอบ");
    const mid = await shops.lekhaAiEnabledFor(t);
    const o = script("set", `${TAG}-script`, "open", "--terms", "v1", "--by", "คุณบี");
    const row = await raw();
    chk("LAI-1.5c", "อนุญาตอย่างเดียว = ยังปิด · ร้านเปิดแล้ว = เปิด พร้อมว่าใคร/เมื่อไร/ข้อความรุ่นไหน", a.code === 0 && mid === false && o.code === 0 && (await shops.lekhaAiEnabledFor(t)) === true && row?.allowedBy === "คุณเอ" && row.openedBy === "คุณบี" && row.termsVersion === "v1" && Math.abs(row.openedAt.getTime() - Date.now()) < 120_000, [a, o, row]);
    const again = script("set", t, "on", "--terms", "v1");
    const n1 = (await aud()).length;
    const p = script("set", t, "pause", "--by", "คุณเอ", "--reason", "ค่าใช้จ่ายสูง"); const pOff = await shops.lekhaAiEnabledFor(t); const pr = await raw();
    const rs = script("set", t, "resume"); const back = await shops.lekhaAiEnabledFor(t);
    const f = script("set", t, "off"); const fin = await shops.lekhaAiEnabledFor(t);
    chk("LAI-1.5d", "สั่งซ้ำค่าเดิม = ไม่เขียน audit เพิ่ม · พัก/เลิกพัก/ปิด มีผลทันที", again.code === 0 && n1 === 2 && p.code === 0 && pOff === false && pr?.pausedBy === "คุณเอ" && pr.pauseReason === "ค่าใช้จ่ายสูง" && rs.code === 0 && back === true && f.code === 0 && fin === false, [again.out, n1, p.out, rs.out, f.out]);
    const lg = await aud();
    chk("LAI-1.5e", "AuditLog ครบทุกครั้ง (5) มีค่าก่อน/หลัง ใครสั่ง เหตุผล", lg.length === 5 && (lg[2]!.after as Any).command === "pause" && (lg[2]!.after as Any).by === "คุณเอ" && (lg[2]!.before as Any).pausedAt === null && !!(lg[2]!.after as Any).pausedAt, lg.map((x) => x.after));
    const env = { ...process.env, DATABASE_URL: "postgresql://u:p@ep-royal-night-000000.c-2.example.neon.tech:5432/db" } as Record<string, string>; delete env.DIRECT_URL;
    const prod = spawnSync(process.execPath, ["--import", "tsx", "scripts/lekha-ai-shop.mts", "set", t, "on", "--terms", "v1"], { cwd: ROOT, env: env as Any, encoding: "utf8" });
    chk("LAI-1.5f", "ชี้ host ของ production โดยไม่ตั้งอนุญาตเอง = ปฏิเสธก่อนต่อฐาน (exit 4 · host ปลอม)", prod.status === 4, `${prod.stdout}${prod.stderr}`);
    const tp = await mk("pauseoff"); const st = () => state.lekhaAiStateOf(tp);
    script("set", tp, "on", "--terms", "v1"); script("set", tp, "pause", "--by", "คุณเอ", "--reason", "เหตุฉุกเฉิน"); const o1 = script("set", tp, "off"); const o2 = script("set", tp, "on", "--terms", "v1");
    const s1 = await st(); const pr2 = (await prisma.$queryRaw<Any[]>`SELECT * FROM "LekhaAiShop" WHERE "tenantId" = ${tp}`)[0]; const o3 = script("set", tp, "resume"); const s2 = await st();
    chk("LAI-1.5i", "🔴 พัก → ปิด → เปิดใหม่ = ยังพักอยู่ (คนพักและเหตุผลไม่หาย) จนกว่าจะสั่งเลิกพัก", o1.code === 0 && o2.code === 0 && s1.on === false && s1.reason === "paused" && pr2?.pauseReason === "เหตุฉุกเฉิน" && o3.code === 0 && s2.on === true, [o1.out, o2.out, s1, o3.out, s2]);
    chk("LAI-1.5g", "ร้านที่ถูกระงับเปิดไม่ได้", script("set", sus, "resume").code === 3);
    // สั่งพร้อมกัน
    const { spawn } = await import("node:child_process");
    const run = () => new Promise<number | null>((r) => spawn(process.execPath, ["--import", "tsx", "scripts/lekha-ai-shop.mts", "set", t, "on", "--terms", "v2"], { cwd: ROOT, env: process.env, stdio: "ignore" }).on("close", r));
    const cs = await Promise.all([run(), run(), run()]);
    chk("LAI-1.5h", "สั่งเปิดพร้อมกัน 3 ครั้ง = เขียนครั้งเดียว (audit เพิ่ม 1)", cs.every((c) => c === 0) && (await aud()).length === 6, [cs, (await aud()).length]);
  });
  await group("LAI-1.6", "ไม่มีทางเขียนจาก src/", async () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx|mts|js)$/.test(f)) files.push(p); } };
    walk(join(ROOT, "src"));
    const writes = (s: string) => /lekhaAiShop\s*(\?\.|\.|\]\s*\.)\s*(create|update|upsert|delete)|["'`]lekhaAiShop["'`]|LekhaAiShop\w*(Create|Update|Upsert)\w*(Args|Input)/.test(s) || /(INSERT\s+INTO|UPDATE|DELETE\s+FROM|TRUNCATE(\s+TABLE)?)\s+"?LekhaAiShop/i.test(s);
    const bad = files.filter((p) => writes(readFileSync(p, "utf8"))).map((p) => relative(ROOT, p));
    chk("LAI-1.6a", `สแกน ${files.length} ไฟล์: ไม่มีคำสั่งเขียน LekhaAiShop ใน src/`, bad.length === 0, bad);
    const probes = [`prisma.lekhaAiShop.update({})`, `tx.lekhaAiShop.upsert(x)`, `db.$executeRaw\`INSERT INTO "LekhaAiShop" (a)\``, `UPDATE "LekhaAiShop" SET x`, `client["lekhaAiShop"].deleteMany()`, `prisma.lekhaAiShop\n  .create({})`];
    chk("LAI-1.6b", "ตัวคุมบวก: ตัวสแกนจับแบบเขียนได้ครบ และไม่จับการอ่าน", probes.every(writes) && !writes(`prisma.lekhaAiShop.findMany() SELECT * FROM "LekhaAiShop"`), probes.map(writes));
    // ชื่อตาราง/ตัวเข้าถึงโผล่ได้เฉพาะไฟล์ที่อ่านแล้วว่าไม่เขียน — กันการเขียนผ่านตัวแปร เช่น const t = "LekhaAiShop"; UPDATE ${t}
    const mentions = (s: string) => /LekhaAiShop\b/i.test(s.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, ""));
    // pdpa.ts: อ้างชื่อเพื่อตัดชื่อทีมแพลตฟอร์มออกจากการส่งออก (รอบแก้ 6) — ไม่เขียน
    const READ_ONLY = ["src/lib/ai/lekha/state.ts", "src/lib/core/scope.ts", "src/lib/platform/pdpa.ts"];
    const extra = files.filter((p) => mentions(readFileSync(p, "utf8"))).map((p) => relative(ROOT, p)).filter((f) => !READ_ONLY.includes(f));
    const rawIn = readdirSync(join(ROOT, "src/lib/ai/lekha")).filter((f) => /RawUnsafe|Prisma\.raw\(/.test(readFileSync(join(ROOT, "src/lib/ai/lekha", f), "utf8")));
    chk("LAI-1.6d", "ชื่อตารางนี้ (แม้อยู่ในตัวแปร/ข้อความ) ไม่โผล่นอกสามไฟล์ที่ไล่ดูแล้วว่าไม่เขียน · ใต้ lekha/ ไม่มี SQL ที่ต่อชื่อตารางจากตัวแปร · ตัวคุมบวก", extra.length === 0 && rawIn.length === 0 && mentions('const t = "LekhaAiShop"; tx.$executeRawUnsafe(`UPDATE "${t}"`)') && !mentions("// LekhaAiShop"), [extra, rawIn]);
    const users = files.filter((p) => /LekhaAiShop/.test(readFileSync(p, "utf8"))).map((p) => relative(ROOT, p)).sort();
    chk("LAI-1.6c", "ผู้อ้างตารางนี้มีแค่ใต้ lekha/ ทะเบียน scope และตัวส่งออกข้อมูลร้าน", users.every((u) => u.startsWith("src/lib/ai/lekha/") || u === "src/lib/core/scope.ts" || u === "src/lib/platform/pdpa.ts"), users);
  });
} finally {
  await prisma.$executeRaw`DELETE FROM "LekhaAiShop" WHERE "tenantId" = ANY(${ids}::text[])`.catch(() => {});
  await (prisma as Any).lekhaAiTask.deleteMany({ where: { tenantId: { in: ids } } }).catch(() => {});
  await prisma.auditLog.deleteMany({ where: { tenantId: { in: ids } } }).catch(() => {});
  await prisma.opsEvent.deleteMany({ where: { tenantId: { in: ids } } }).catch(() => {});
  await prisma.tenant.deleteMany({ where: { id: { in: ids } } }).catch((e: unknown) => console.log("  ⚠️ cleanup", String(e).slice(0, 200)));
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC Lekha AI W01 สถานะต่อร้าน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${J({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
