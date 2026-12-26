#!/usr/bin/env node
// ล็อกฐาน QC ข้ามเครื่อง — advisory lock ของ Postgres บนฐาน QC ก้อนนั้นเอง (เห็นกันทั้ง VPS และ studio) ถือไว้ตลอดอายุคำสั่ง
//   --shared    ชุดที่สร้างร้านชั่วคราวเอง (รันพร้อมกันได้หลายชุด)
//   --exclusive seed และชุดที่ใช้ร้านร่วม/ไฟล์ *-expected.json (รันเดี่ยว)
// ใช้: node scripts/qc-db-lock.mjs --shared|--exclusive [--wait <วิ>] [--env-file .env.qc] -- <คำสั่ง…>
// รหัสออก = ของคำสั่ง · 75 = รอล็อกเกินเวลา (คำสั่งยังไม่ได้รัน) · 76 = ล็อกหลุดกลางทาง (หยุดคำสั่งแล้ว)
// ต่อด้วย DIRECT_URL เท่านั้น: ทาง -pooler เป็น transaction mode ล็อกระดับ session จะไม่อยู่
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { hostname } from "node:os";
import { basename } from "node:path";
import pg from "pg";

const K1 = 0x51434c4b; // "QCLK"
const K2 = 1;
const args = process.argv.slice(2);
const sep = args.indexOf("--");
const opts = sep < 0 ? args : args.slice(0, sep);
const cmd = sep < 0 ? [] : args.slice(sep + 1);
const val = (n, d) => (opts.includes(n) ? opts[opts.indexOf(n) + 1] : d);
const exclusive = opts.includes("--exclusive");
const waitS = Number(val("--wait", "900"));
const envFile = val("--env-file", process.env.QC_ENV_FILE ?? ".env.qc");
const log = (m) => console.error(`qc-db-lock: ${m}`);
if (!cmd.length || exclusive === opts.includes("--shared") || !(waitS > 0)) {
  log("ใช้: --shared|--exclusive [--wait วิ] [--env-file ไฟล์] -- คำสั่ง…");
  process.exit(2);
}

// อ่านไฟล์โดยไม่ปล่อยค่าเข้า env ของลูก (ลูกโหลดเองตามเดิม) · env ที่ export มาก่อนชนะไฟล์ เหมือนตัวโหลดของชุดข้อสอบ
const before = new Set(Object.keys(process.env));
const childEnv = { ...process.env };
if (existsSync(envFile)) process.loadEnvFile(envFile);
const raw = process.env.DIRECT_URL || process.env.DATABASE_URL || "";
for (const k of Object.keys(process.env)) if (!before.has(k)) delete process.env[k];
if (!raw || raw.includes("ep-royal-night")) {
  log(raw ? "🔴 ฐานที่ชี้คือ production — หยุด" : `ไม่พบ DIRECT_URL ใน ${envFile}`);
  process.exit(2);
}
const url = new URL(raw);
url.hostname = url.hostname.replace("-pooler.", ".");
url.searchParams.set("sslmode", "verify-full"); // เท่ากับที่ pg ทำอยู่แล้ว — ใส่ตรง ๆ เพื่อไม่ให้พิมพ์คำเตือน
const mode = exclusive ? "exclusive" : "shared";
const me = `qclk ${mode === "exclusive" ? "X" : "S"} ${hostname().slice(0, 12)}:${basename(process.cwd()).replace(/^shark-/, "")}:${process.pid}`.slice(0, 63);

const connect = async () => {
  const c = new pg.Client({ connectionString: url.href, application_name: me, connectionTimeoutMillis: 30_000, keepAlive: true });
  c.on("error", () => {});
  await c.connect();
  return c;
};
const fn = exclusive ? "" : "_shared";
let client;
try {
  client = await connect();
  const got = await client.query(`select pg_try_advisory_lock${fn}($1::int,$2::int) ok`, [K1, K2]);
  if (!got.rows[0].ok) {
    const h = await client.query(
      `select a.application_name n, l.mode m from pg_locks l join pg_stat_activity a using (pid)
       where l.locktype='advisory' and l.classid::bigint=$1 and l.objid::bigint=$2 and l.granted and l.database=(select oid from pg_database where datname=current_database())`,
      [K1, K2],
    );
    log(`รอล็อก ${mode} · ผู้ถืออยู่: ${h.rows.map((r) => r.n).join(" , ") || "-"}`);
    // คิวของ Postgres เรียงตามลำดับมาถึง ⇒ seed ที่รออยู่ไม่ถูกชุดใช้ร่วมแซงไปเรื่อย ๆ
    await client.query(`set lock_timeout = ${Math.round(waitS * 1000)}`);
    const t = Date.now();
    await client.query(`select pg_advisory_lock${fn}($1::int,$2::int)`, [K1, K2]);
    log(`ได้ล็อก ${mode} หลังรอ ${Math.round((Date.now() - t) / 1000)} วิ`);
  }
} catch (e) {
  log(e?.code === "55P03" ? `รอล็อก ${mode} เกิน ${waitS} วิ — ยังไม่ได้รันคำสั่ง` : `ต่อฐานเพื่อถือล็อกไม่ได้ (${e?.code ?? e?.message}) — ยังไม่ได้รันคำสั่ง`);
  process.exit(75);
}

const child = spawn(cmd[0], cmd.slice(1), { stdio: "inherit", env: childEnv, detached: true });
const killTree = (sig) => {
  try {
    process.kill(-child.pid, sig);
  } catch {
    /* จบไปแล้ว */
  }
};
let lost = false;
for (const s of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(s, () => killTree(s));

// ชีพจร 20 วิ: กัน Neon พักฐานเพราะไม่มี query (ล็อกจะหาย) + รู้ทันทีเมื่อการเชื่อมต่อหลุด
let busy = false;
const beat = setInterval(async () => {
  if (busy || lost) return;
  busy = true;
  try {
    await Promise.race([client.query("select 1"), new Promise((_, r) => setTimeout(() => r(new Error("timeout")), 15_000).unref())]);
  } catch {
    // หลุด: ต่อใหม่แล้วขอล็อกแบบไม่รอ — ได้ = ไปต่อ · ไม่ได้ = มีคนอื่นถือแล้ว ต้องหยุดเรา
    try {
      client.end().catch(() => {});
      client = await connect();
      const r = await client.query(`select pg_try_advisory_lock${fn}($1::int,$2::int) ok`, [K1, K2]);
      if (!r.rows[0].ok) throw new Error("held");
      log("การเชื่อมต่อล็อกหลุด — ต่อใหม่และได้ล็อกคืนแล้ว");
    } catch {
      lost = true;
      log("🔴 ล็อกฐานหลุดและขอคืนไม่ได้ — หยุดคำสั่ง (ผลรอบนี้ใช้ไม่ได้)");
      killTree("SIGTERM");
      setTimeout(() => killTree("SIGKILL"), 10_000).unref();
    }
  } finally {
    busy = false;
  }
}, 20_000);

const code = await new Promise((r) => {
  child.on("error", (e) => (log(`เรียกคำสั่งไม่ได้: ${e.message}`), r(127)));
  child.on("exit", (c, s) => r(c ?? 128 + ({ SIGHUP: 1, SIGINT: 2, SIGKILL: 9, SIGTERM: 15 }[s] ?? 0)));
});
clearInterval(beat);
await Promise.race([client.end().catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
process.exit(lost ? 76 : code);
