// คุมรอบทดสอบสด D-E5 ทั้งรอบในคำสั่งเดียว: ตั้งร้าน → เปิด next start (มีตัวกันคิว) → พิสูจน์ตัวกัน → ฉาก → ปิดเซิร์ฟเวอร์ด้วย PID ตัวเอง → ลบร้าน + ตรวจซ้ำ
//   bash /root/projects/shark-native-kfix/scripts/studio-run.sh --vps exec -- node scripts/qc-db-lock.mjs --shared --wait 1800 -- node ledger/native-plan/crm/tools/live-crm-e5-run.mjs [ฉาก,ฉาก]
//   ต้องมี: .next ของ commit นี้ · LIVE_TMP/drain-hold.mjs (เนื้อไฟล์อยู่ใน briefs/D-E5-live.md) · QC_DIST = สำเนาเว็บที่ส่งออก
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, existsSync, readFileSync } from "node:fs";
import { connect } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const HERE = dirname(fileURLToPath(import.meta.url)), WT = resolve(HERE, "../../../.."), TMP = process.env.LIVE_TMP ?? "/tmp/crm-e5live", PORT = Number(process.env.LIVE_PORT ?? 3287), HOLD = join(TMP, "drain-hold.mjs"), SLOG = join(TMP, "server.log");
const say = (m) => console.log(`[${new Date().toISOString()}] ${m}`), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const base = { PATH: process.env.PATH, HOME: process.env.HOME, LIVE_TMP: TMP };
const data = (...a) => execFileSync(join(WT, "node_modules/.bin/tsx"), [join(HERE, "live-crm-e5-data.mjs"), ...a], { cwd: WT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: base, maxBuffer: 1 << 26 }).trim().split("\n").filter((l) => !l.startsWith("[drain-hold]")).join("\n");
const open = () => new Promise((ok) => { const s = connect(PORT, "127.0.0.1"); s.once("connect", () => { s.destroy(); ok(true); }).once("error", () => ok(false)); });
let srv = null, code = 1, ended = false;
const stop = async () => {
  if (!srv) return; const pid = srv.pid; if (srv.exitCode === null && !srv.killed) srv.kill("SIGTERM");
  for (let i = 0; i < 40 && (await open()); i++) { if (i === 20 && srv.exitCode === null) srv.kill("SIGKILL"); await sleep(500); }
  say(`ปิดเซิร์ฟเวอร์ pid=${pid} · พอร์ต ${PORT} ${(await open()) ? "ยังเปิดอยู่ !!" : "ปิดแล้ว"}`); srv = null;
};
const end = async () => { if (ended) return; ended = true; await stop(); if (existsSync(join(TMP, "ctx.json"))) { try { say(`ลบร้าน: ${data("clean")}`); say(`ตรวจซ้ำรอบสอง: ${recheck()}`); } catch (e) { say(`ลบร้านไม่ครบ !! ${String(e.stdout ?? e.message).slice(0, 600)}`); code = 1; } } };
const recheck = () => execFileSync(join(WT, "node_modules/.bin/tsx"), ["-e", `(async()=>{process.loadEnvFile(".env.qc");const pg=(await import("pg")).default;const c=new pg.Client({connectionString:process.env.DIRECT_URL});await c.connect();const r=await c.query(\`select (select count(*) from "Tenant" where slug like 'qc-e5live-%')::int as shops,(select count(*) from "User" where email like 'qc-e5live-%')::int as users,(select count(*) from "Session" where "userAgent" like 'qc-e5live-%')::int as sessions\`);console.log(JSON.stringify(r.rows[0]));await c.end()})()`], { cwd: WT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: base }).trim();
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => void end().then(() => process.exit(143)));
try {
  if (!existsSync(HOLD)) throw new Error("ไม่มี drain-hold.mjs"); if (await open()) throw new Error(`พอร์ต ${PORT} มีคนใช้`);
  say(`ตั้งร้าน: ${data("seed")}`); say(`เครื่องรับแจ้งเตือนของผู้ใช้ทดสอบ: ${data("sql", "pushes")}`);
  data("snap", "bg"); await sleep(20_000); say(`พื้นหลังก่อนเปิดเซิร์ฟเวอร์ 20 วิ: ${data("diff", "bg")}`);
  // env ชุดย่อ: ไม่มีคีย์อีเมล SMS LINE Facebook AI ที่เก็บไฟล์ ⇒ ส่งออกจริงไม่ได้
  process.loadEnvFile(join(WT, ".env.qc")); const E = process.env; if (/ep-royal-night/.test(`${E.DATABASE_URL}${E.DIRECT_URL}`) || E.APP_ENV !== "development") throw new Error("ไม่ใช่ฐาน QC");
  const env = { ...Object.fromEntries(["PATH", "HOME", "DATABASE_URL", "DIRECT_URL", "APP_ENV", "SESSION_SECRET", "CHAT_CREDENTIALS_KEY"].map((k) => [k, E[k]])), APP_URL: `http://127.0.0.1:${PORT}`, STORAGE_PROVIDER: "local", RESEND_API_KEY: "", NODE_ENV: "production", NODE_OPTIONS: `--max-old-space-size=3072 --import=${HOLD}` };
  say(`เปิดเซิร์ฟเวอร์ · ชื่อตัวแปรที่ให้: ${Object.keys(env).join(" ")}`);
  srv = spawn(process.execPath, [join(WT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(PORT)], { cwd: WT, env, stdio: ["ignore", "pipe", "pipe"] }); const w = createWriteStream(SLOG); srv.stdout.pipe(w); srv.stderr.pipe(w); say(`pid=${srv.pid}`);
  for (let i = 0; !(await open()); i++) { if (i > 120 || srv.exitCode !== null) throw new Error(`เซิร์ฟเวอร์ไม่ขึ้น ${readFileSync(SLOG, "utf8").slice(-600)}`); await sleep(500); }
  // ── พิสูจน์ตัวกันคิว: เขียนครั้งเดียว ──
  const ctx = JSON.parse(readFileSync(join(TMP, "ctx.json"), "utf8")), held = () => (readFileSync(SLOG, "utf8").match(/\[drain-hold\] wake/g) ?? []).length;
  if (!readFileSync(SLOG, "utf8").includes(`installed pid=${srv.pid}`)) throw new Error("ตัวกันไม่ได้โหลดในเซิร์ฟเวอร์");
  data("snap", "proof");
  const r = await fetch(`http://127.0.0.1:${PORT}/api/mobile/v1/crm/contacts`, { method: "POST", headers: { authorization: `Bearer ${ctx.tokens.staff}`, "x-tenant-id": ctx.tenantId, "x-shark-system": ctx.systemId, "content-type": "application/json", "idempotency-key": `e5live-proof-${Date.now()}` }, body: JSON.stringify({ firstName: "E5พิสูจน์คิว" }) });
  say(`เขียนครั้งเดียว: POST /contacts → ${r.status}${r.ok ? "" : " " + (await r.text()).slice(0, 300)}`); await sleep(15_000);
  const d = data("diff", "proof"), p = JSON.parse(d); say(`พิสูจน์: ปลุกที่ถูกกัน ${held()} ครั้ง · ${d}`);
  const mine = p.ร้านตัวเอง.length > 0 && p.ร้านตัวเอง.every((x) => x.status === "PENDING" && x.attempts === 0 && !x.leased), clean = Object.keys(p.เปลี่ยน).length === 0;
  say(`(ก) event ร้านตัวเองยังค้าง attempts 0: ${mine ? "ผ่าน" : "ไม่ผ่าน"} · (ข) event ร้านอื่นไม่เปลี่ยน: ${clean ? "ผ่าน" : "ไม่ผ่าน"}`);
  if (r.status >= 300 || !mine || !clean || held() < 1) throw new Error("พิสูจน์ตัวกันคิวไม่ผ่าน — ปิดเซิร์ฟเวอร์ทันที");
  data("snap", "all");
  try { execFileSync(process.execPath, [join(HERE, "live-crm-e5.mjs"), process.argv[2] ?? "all"], { cwd: WT, stdio: "inherit", env: { ...base, LIVE_API: `http://127.0.0.1:${PORT}`, QC_DIST: process.env.QC_DIST ?? join(TMP, "dist") }, timeout: 1_500_000 }); code = 0; } catch (e) { say(`ชุดฉากจบด้วยรหัส ${e.status ?? e.signal ?? e.message}`); }
  await sleep(4000); say(`ตลอดรอบฉาก: ปลุกที่ถูกกัน ${held()} ครั้ง · ${data("diff", "all")}`); say(`ประกาศในแอปของร้าน (หัวข้อ): ${data("sql", "notices")}`);
  const s = readFileSync(SLOG, "utf8").split("\n").filter((l) => l && !l.startsWith("[drain-hold] wake")); say(`log เซิร์ฟเวอร์นอกจากตัวกัน ${s.length} บรรทัด · fallback drain: ${s.filter((l) => l.includes("[after-drain]")).length}\n${s.slice(0, 30).join("\n").slice(0, 3000)}`);
} catch (e) { say(`หยุด: ${String(e.stderr ?? e.message).slice(-900)}`); } finally { await end(); }
process.exit(code);
