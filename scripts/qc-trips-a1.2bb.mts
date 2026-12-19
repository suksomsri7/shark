// QC — TRIPS A1.2b รอบ b (ชุดสั้นของผู้สร้าง ≤ 25 ข้อ) · จอพอร์ทัลเอเจนซี่: เข้าสู่ระบบ · สมัคร · คำเชิญ · เลือกร้าน · บัญชีของฉัน/ทีม · สถานะ
// ใบ: ledger/trips-briefs/A1.2b-b-current.md (§2 ความปลอดภัย · §3 มติจอ · §6 เกณฑ์รับ) · ภาพ ledger/design-trips/04c-agent-auth*.html (C1–C27)
// ป้าย: [code] อ่านซอร์ส/ข้อความ · [http] ยิงเซิร์ฟเวอร์ QC (--base http://127.0.0.1:<port> · ไม่มี ⇒ SKIP ไม่นับ)
// 🔴 ฐาน QC เท่านั้น (loadTripsQcEnv) · ตัวตน/ผู้ใช้ป้าย "QCA12BB" · อีเมล qca12bb-*@example.test · ลบใน finally · ไม่มีอีเมลจริง · ไม่สร้างร้าน (อ่านร้านที่มีอยู่อย่างเดียว)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.2bb.mts [--base http://127.0.0.1:<port>] [--app-url <url>]
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-a1.2bb";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");

loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a12bb-session-${"s".repeat(40)}`;
if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a12bb-${"k".repeat(40)}`;
process.env.RESEND_API_KEY = "";
const RUN_START = new Date();

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  try { await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${why ? ` — ${res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
};
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const walk = (dir: string, out: string[] = []): string[] => {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const e of readdirSync(abs)) { const p = join(abs, e); if (statSync(p).isDirectory()) walk(relative(ROOT, p), out); else if (/\.(tsx?|mts|css|json)$/.test(e)) out.push(relative(ROOT, p).split("\\").join("/")); }
  return out;
};
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const MARK = "QCA12BB";
const mail = (tag: string) => `qca12bb-${tag}-${STAMP}@example.test`;
let ipSeq = randomBytes(2).readUInt16BE(0);
const pubIp = () => { ipSeq = (ipSeq + 1) & 0xffff; return `2001:db8:${randomBytes(2).toString("hex")}:${ipSeq.toString(16)}::${(ipSeq % 250) + 1}`; };

// ═══════════════ ไฟล์ของรอบ b ═══════════════
const APP = "src/app/agent";
const PAGES = ["login/page.tsx", "join/page.tsx", "page.tsx", "me/page.tsx", "me/team/page.tsx", "[shop]/page.tsx", "[shop]/apply/page.tsx", "[shop]/invite/page.tsx"].map((p) => `${APP}/${p}`);
const SHELLS = ["layout.tsx", "not-found.tsx", "error.tsx"].map((p) => `${APP}/${p}`);
const MSG = { th: "src/messages/th/agent.json", en: "src/messages/en/agent.json" };
const NEW_ACTIONS = ["agentApplyAction", "agentWithdrawAction", "agentTeamInviteAction", "agentTeamMemberAction", "agentEraseMeAction", "agentCloseAgencyAction", "agentSetLocaleAction"];
const flat = (o: unknown, pre = ""): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(R(o))) { const key = pre ? `${pre}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); }
  return out;
};
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]).concat([...s.matchAll(/<(\w+)>/g)].map((m) => `<${m[1]}>`)))].sort();

// ═══════════════ HTTP ═══════════════
type SC = { name: string; value: string; attrs: Record<string, string | true> };
const parseSC = (s: string): SC => {
  const parts = s.split(/;\s*/);
  const nv = parts.shift() ?? "";
  const i = nv.indexOf("=");
  const attrs: Record<string, string | true> = {};
  for (const a of parts) { const j = a.indexOf("="); const k = (j < 0 ? a : a.slice(0, j)).trim().toLowerCase(); if (k) attrs[k] = j < 0 ? true : a.slice(j + 1).trim(); }
  return { name: i < 0 ? nv : nv.slice(0, i), value: i < 0 ? "" : nv.slice(i + 1), attrs };
};
type HRes = { status: number; headers: Record<string, string | string[] | undefined>; body: string; set: SC[] };
let HTTP_ORIGIN = "", HTTP_HOST = "";
const needBase = () => { if (!BASE_URL) throw new Skip("ต้องมี --base"); };
async function hreq(method: string, path: string, o: { host?: string; origin?: string | null; cookies?: Record<string, string>; headers?: Record<string, string>; body?: string } = {}): Promise<HRes> {
  const b = new URL(BASE_URL);
  const headers: Record<string, string> = { host: o.host ?? HTTP_HOST, "user-agent": "Mozilla/5.0 qc-a12bb", "x-real-ip": pubIp(), ...(o.headers ?? {}) };
  const origin = o.origin === undefined ? (method === "GET" ? null : HTTP_ORIGIN) : o.origin;
  if (origin) headers.origin = origin;
  const ck = Object.entries(o.cookies ?? {});
  if (ck.length) headers.cookie = ck.map(([k, v]) => `${k}=${v}`).join("; ");
  if (o.body !== undefined) headers["content-length"] = String(Buffer.byteLength(o.body));
  return await new Promise<HRes>((resolve, reject) => {
    const req = httpRequest({ host: b.hostname, port: b.port || 80, path, method, headers, timeout: 90_000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        const sc = res.headers["set-cookie"];
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8"), set: (Array.isArray(sc) ? sc : sc ? [sc] : []).map(parseSC) });
      });
    });
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
    if (o.body !== undefined) req.write(o.body);
    req.end();
  });
}
const hh = (r: HRes, k: string) => { const v = r.headers[k.toLowerCase()]; return Array.isArray(v) ? v.join(", ") : v ?? ""; };
let actionIds: Map<string, string> | null = null;
const actionId = (name: string): string => {
  if (!actionIds) {
    actionIds = new Map();
    try {
      const m = JSON.parse(readFileSync(join(ROOT, ".next/server/server-reference-manifest.json"), "utf8")) as { node?: Record<string, { filename?: string; exportedName?: string }> };
      for (const [id, v] of Object.entries(m.node ?? {})) if (/(^|\/)app\/agent\//.test(String(v.filename ?? ""))) actionIds.set(String(v.exportedName), id);
    } catch { /* ไม่มี build */ }
  }
  const id = actionIds.get(name);
  if (!id) throw new AssertFail(`ไม่มี action ${name} ใน server-reference-manifest (build ก่อน)`);
  return id;
};
let allIds: Map<string, string> | null = null;
const actionIdOf = (name: string): string => {
  if (!allIds) {
    allIds = new Map();
    try {
      const m = JSON.parse(readFileSync(join(ROOT, ".next/server/server-reference-manifest.json"), "utf8")) as { node?: Record<string, { filename?: string; exportedName?: string }> };
      for (const [id, v] of Object.entries(m.node ?? {})) if (/actions\/agent-accounts/.test(String(v.filename ?? ""))) allIds.set(String(v.exportedName), id);
    } catch { /* ไม่มี build */ }
  }
  const id = allIds.get(name);
  if (!id) throw new AssertFail(`ไม่มี action ${name} ใน manifest`);
  return id;
};
const actionJson = (body: string): Rec => {
  for (const line of body.split("\n")) { const m = /^1:(\{.*\})\s*$/.exec(line); if (m) { try { return JSON.parse(m[1]) as Rec; } catch { /* next */ } } }
  return {};
};
async function act(name: string, input: unknown, o: { cookies?: Record<string, string>; host?: string; origin?: string | null; path?: string } = {}) {
  const r = await hreq("POST", o.path ?? "/agent/login", { host: o.host, origin: o.origin, cookies: o.cookies, body: JSON.stringify(input === undefined ? [] : [input]), headers: { "next-action": actionId(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" } });
  return { ...r, json: actionJson(r.body) };
}
const hasExternal = (html: string) => [...html.matchAll(/<(?:script|link|img|iframe)[^>]+(?:src|href)="((?:https?:)?\/\/[^"]+)"/g)].map((m) => m[1]).filter((u) => !u.startsWith(HTTP_ORIGIN));

// ═══════════════ ฐาน ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type Col = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, Col[]>();
const rid = (p: string) => `a12bbqc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
async function ins(table: string, vals: Rec): Promise<void> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<Col>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  const v: Rec = { ...vals };
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = t === "text" || t.startsWith("character") ? `qc${randomBytes(3).toString("hex")}` : ["integer", "bigint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
}
const tenantIds: string[] = [];
const staffIds: string[] = [];
async function cleanupTenants() {
  if (!tenantIds.length) return;
  try { const c = await pool.connect(); try { await c.query("BEGIN"); await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]); await c.query("COMMIT"); } catch { await c.query("ROLLBACK").catch(() => undefined); } finally { c.release(); } } catch { /* ignore */ }
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]); } catch { next.push(t); } } pending = next; }
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tenantIds]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
  for (const t of ["Session", "Membership"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [staffIds]).catch(() => undefined);
  await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [staffIds]).catch(() => undefined);
}
const usedEmails: string[] = [];
const createdIdentityIds: string[] = [];
let hashOf: ((l: string, d: string) => string) | null = null;
async function cleanup() {
  try {
    const us = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1 OR u."identityId" = ANY($2::text[])`, [`${MARK}%`, createdIdentityIds])).map((r) => r.id);
    if (us.length) {
      await pool.query(`DELETE FROM "AgentLogin" WHERE "agentUserId" = ANY($1::text[])`, [us]);
      await pool.query(`DELETE FROM "AgentSession" WHERE "agentUserId" = ANY($1::text[])`, [us]);
      await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [us]);
    }
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE 'qca12bb-%'`);
    const targets = hashOf ? usedEmails.map((e) => hashOf!("login-target", e)) : [];
    if (targets.length) await pool.query(`DELETE FROM "AgentLoginCode" WHERE target = ANY($1::text[])`, [targets]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1 OR id = ANY($2::text[])`, [`${MARK}%`, createdIdentityIds]);
    await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agent:%' AND "createdAt" >= $1`, [RUN_START]);
  } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี — [http] = SKIP)"} =====`);
  await cleanup();
  const ENVM = R(await import("@/lib/env" as string));
  const env = R(ENVM.env);
  const secure = ENVM.secureCookies === true;
  const HTTP_APP = argOf("--app-url") ?? String(env.APP_URL);
  HTTP_ORIGIN = new URL(HTTP_APP).origin; HTTP_HOST = new URL(HTTP_APP).host;
  const OTHER_HOST = `shop-${STAMP}.example`;
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const TOK = R(await import("@/lib/modules/agency/tokens" as string));
  hashOf = TOK.agentAuthHash as (l: string, d: string) => string;
  const AGENT_COOKIE = (AU.agentCookieName as () => string)();
  const mails: { to: string; kind: string; code?: string }[] = [];
  const svcMeta = (): Rec => ({ clientKey: `qc:a12bb:${randomBytes(6).toString("hex")}`, ip: pubIp(), userAgent: "qc-a12bb", deps: { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to), kind: String(r.kind), code: typeof r.code === "string" ? r.code : undefined }); }, rateLimit: async () => ({ ok: true, count: 1 }) } });
  type Who = { email: string; token: string; agency: string; owner: string; u: string; i: string };
  const allTokens: string[] = [];
  const mkAgent = async (tag: string): Promise<Who> => {
    const email = mail(tag); usedEmails.push(email);
    const c = R(await (AU.requestAgentLoginCode as (i: unknown, m: unknown) => Promise<unknown>)({ email }, svcMeta()));
    ok(c.ok === true, `ขอรหัส ${fmt(c)}`);
    const code = [...mails].reverse().find((m) => m.to === email)?.code;
    const agency = `${MARK} ${tag} ${STAMP}`, owner = `${MARK} เจ้าของ ${tag}`;
    const v = R(await (AU.verifyAgentLoginCode as (i: unknown, m: unknown) => Promise<unknown>)({ email, codeId: c.codeId, code, signup: { agencyName: agency, ownerName: owner } }, svcMeta()));
    ok(v.ok === true, `ยืนยัน ${fmt(v)}`);
    allTokens.push(String(v.token));
    const w = { email, token: String(v.token), agency, owner, u: "none", i: "none" };
    const row = (await q<{ u: string; i: string }>(`SELECT u.id AS u, u."identityId" AS i FROM "AgentUser" u JOIN "AgentLogin" l ON l."agentUserId" = u.id WHERE l.subject = $1`, [email]))[0];
    if (row) { w.u = row.u; w.i = row.i; createdIdentityIds.push(row.i); }
    return w;
  };
  const mkTeammate = async (owner: Who, tag: string, name: string, role: string) => {
    const email = mail(tag); usedEmails.push(email);
    const inv = R(await (AU.createTeammateInvite as (t: string, i: unknown, m: unknown) => Promise<unknown>)(owner.token, { email, role }, svcMeta()));
    ok(inv.ok === true, `เชิญทีม ${fmt(inv)}`);
    const c = R(await (AU.requestAgentLoginCode as (i: unknown, m: unknown) => Promise<unknown>)({ email }, svcMeta()));
    const code = [...mails].reverse().find((m) => m.to === email && m.kind === "LOGIN_CODE")?.code;
    const v = R(await (AU.verifyAgentLoginCode as (i: unknown, m: unknown) => Promise<unknown>)({ email, codeId: c.codeId, code, teammateInvite: inv.teammateToken, teammateName: name }, svcMeta()));
    ok(v.ok === true, `เข้าร่วมทีม ${fmt(v)}`);
  };
  const ck = (w: Who) => ({ [AGENT_COOKIE]: w.token });
  const idsOf = async (w: Who) => ({ u: w.u, i: w.i });

  // ═══════════════ B. ซอร์ส · ข้อความ ═══════════════
  console.log("\n── B: ซอร์ส/ข้อความ ──");
  await st("B-1", "[code] จอครบ (8 หน้า + layout/not-found/error) · ทุกหน้า = agentPage · namespace agent ลงทะเบียนใน i18n/request.ts · หน้าเปลือก login-shell ของรอบ a ถูกแทน", () => {
    const miss = [...PAGES, ...SHELLS, MSG.th, MSG.en].filter((f) => !existsSync(join(ROOT, f)));
    eq(miss, [], "ไฟล์ขาด");
    eq(PAGES.filter((f) => !/export\s+default\s+agentPage\(/.test(strip(read(f)))), [], "หน้าไม่ใช่ agentPage");
    ok(/messages\/\$\{locale\}\/agent\.json/.test(read("src/i18n/request.ts")) && /\bagent\b\s*[,}]/.test(read("src/i18n/request.ts")), "ไม่ได้ลงทะเบียน agent"); // ORACLE-EDIT 19 ธ.ค. (ผู้คุม): K1.2 b1a เพิ่ม namespace ticket ต่อท้าย agent
    ok(!existsSync(join(ROOT, `${APP}/login/login-shell.tsx`)), "login-shell ยังอยู่");
  });
  const TH = flat(JSON.parse(read(MSG.th) || "{}")), EN = flat(JSON.parse(read(MSG.en) || "{}"));
  await st("B-2", "[code] ข้อความ th/en ครบคู่: คีย์ชุดเดียวกัน · ไม่ว่าง · ตัวแปร {x} และแท็ก <b> ตรงกันทุกคีย์", () => {
    const onlyTh = Object.keys(TH).filter((k) => !(k in EN)), onlyEn = Object.keys(EN).filter((k) => !(k in TH));
    eq([onlyTh, onlyEn], [[], []], "คีย์ไม่คู่");
    eq(Object.keys(TH).filter((k) => !TH[k].trim() || !EN[k].trim()), [], "ข้อความว่าง");
    eq(Object.keys(TH).filter((k) => !isDeepStrictEqual(placeholders(TH[k]), placeholders(EN[k]))), [], "ตัวแปรไม่ตรง");
    ok(Object.keys(TH).length > 200, `คีย์น้อยผิดปกติ ${Object.keys(TH).length}`);
  });
  await st("B-3", "[code] ทุก t(\"…\") / t.rich(\"…\") แบบคงที่ใน src/app/agent/** มีคีย์จริงใต้ namespace ที่ไฟล์ใช้", () => {
    const bad: string[] = [];
    for (const f of walk(APP).filter((x) => x.endsWith(".tsx") || x.endsWith(".ts"))) {
      const s = strip(read(f));
      const nss = [...s.matchAll(/(?:useTranslations|getTranslations)\(\s*"([\w.]+)"\s*\)/g)].map((m) => m[1]);
      if (!nss.length) continue;
      for (const m of s.matchAll(/\bt(?:\.rich)?\(\s*"([\w.]+)"/g)) {
        const key = m[1];
        if (!nss.some((ns) => `${ns}.${key}`.replace(/^agent\./, "") in TH)) bad.push(`${f}: ${key}`);
      }
    }
    eq(bad, [], "คีย์ไม่มี");
  });
  await st("B-4", "[code] ช่องรหัส 6 หลักใช้ง่ายบนมือถือ: inputMode numeric · autoComplete one-time-code · ไม่มี maxLength (วางรหัสที่มีช่องว่าง/ขีดได้ — ตัดเหลือตัวเลข 6 ตัว) · ครบ 6 หลักส่งเอง · หมดอายุตัดสินจากนาฬิกาในหน้า", () => {
    const k = strip(read(`${APP}/_ui/kit.tsx`));
    const otp = k.slice(k.indexOf("export function OtpInput"), k.indexOf("export function CopyButton"));
    ok(/inputMode="numeric"/.test(otp) && /autoComplete="one-time-code"/.test(otp), "แอตทริบิวต์ช่องรหัส");
    ok(!/maxLength/.test(otp) && /replace\(\/\\D\/g, ""\)\.slice\(0, 6\)/.test(otp), "ตัดตัวเลข/ไม่จำกัดความยาวตอนวาง");
    ok(/onComplete/.test(otp), "ไม่ส่งเองเมื่อครบ");
    const s = strip(read(`${APP}/_ui/sign-in.tsx`));
    ok(/expireAt/.test(s) && /Date\.now\(\) \+ o\.ttlMin \* 60_000/.test(s), "หมดอายุไม่ได้ใช้นาฬิกาในหน้า");
  });
  await st("B-5", "[code] token/ id ภายในไม่ออกจากเซิร์ฟเวอร์: withAgentToken รูป (t) => fn(t, …) ทุกจุด · agentTeamInviteAction ไม่คืน teammateToken · agentUserId มีแค่ใน actions.ts (ใช้เป็น targetUserId) · ไม่มี token= / .bind(", () => {
    const files = walk(APP).filter((x) => /\.tsx?$/.test(x));
    const bad: string[] = [];
    for (const f of files) {
      const s = strip(read(f));
      for (const m of s.matchAll(/withAgentToken\(([^\n]{0,60})/g)) if (!/^req, \(t\) => \w+\(t\b/.test(m[1] ?? "")) bad.push(`${f}: withAgentToken(${(m[1] ?? "").slice(0, 40)}`);
      if (f !== `${APP}/actions.ts` && /agentUserId|identityId|tenantId|agentAccountId/.test(s)) bad.push(`${f}: id ภายใน`);
      if (/\stoken\s*=|\.bind\(/.test(s)) bad.push(`${f}: token=/bind`);
    }
    const a = strip(read(`${APP}/actions.ts`));
    const inv = a.slice(a.indexOf("export const agentTeamInviteAction"), a.indexOf("export const agentTeamMemberAction"));
    ok(inv.length > 50 && !/teammateToken/.test(inv), "agentTeamInviteAction แตะ teammateToken");
    ok([...a.matchAll(/agentUserId/g)].length === [...a.matchAll(/targetUserId: \w+\.agentUserId/g)].length, "agentUserId ใช้นอก targetUserId");
    eq(bad, [], "ผิด");
  });
  await st("B-6", "[code] คำเชิญใน fragment (S4): invite/join อ่าน location.hash แล้ว history.replaceState ทันที · หน้า invite/join ไม่อ่าน searchParams · ไม่มี storage ของเบราว์เซอร์ · ไม่มี URL ภายนอก (http/https) ใน src/app/agent + components/agent", () => {
    for (const f of [`${APP}/_ui/invite.tsx`, `${APP}/_ui/join.tsx`]) {
      const s = strip(read(f));
      const h = s.indexOf("location.hash"), d = s.indexOf("dropHash()", h);
      ok(h > 0 && d > h && d - h < 260, `${f}: ไม่ลบ fragment ทันทีหลังอ่าน`);
    }
    ok(/function dropHash[\s\S]{0,200}replaceState\(null, "", window\.location\.pathname\)[\s\S]{0,80}setTimeout/.test(strip(read(`${APP}/_ui/invite.tsx`))), "dropHash ไม่ซิงก์ router ของ Next (state null + หลัง patch)");
    for (const f of [`${APP}/[shop]/invite/page.tsx`, `${APP}/join/page.tsx`]) ok(!/searchParams/.test(strip(read(f))), `${f}: searchParams`);
    const all = [...walk(APP), ...walk("src/components/agent")].filter((x) => /\.(tsx?|css)$/.test(x));
    // ORACLE-EDIT 19 ธ.ค. (ผู้คุม · A2.3 b2): ยกเว้นไฟล์เดียว portal-pay-client.tsx (แถบกันโอนซ้ำ · sessionStorage เฉพาะคีย์ agp:pay-seen: · ไม่มี token/invite) — เจตนา S4 (โทเค็นเชิญไม่ลงที่เก็บ) คงเดิม
    const PAY_SEEN = `${APP}/_ui/portal-pay-client.tsx`;
    eq(all.filter((f) => f !== PAY_SEEN && /\b(sessionStorage|localStorage|indexedDB)\b|location\.search/.test(strip(read(f)))), [], "storage/search");
    { const ps = strip(read(PAY_SEEN)); ok(!/\b(localStorage|indexedDB)\b|location\.search|token|invite/i.test(ps), "portal-pay-client: ที่เก็บ/คำต้องห้าม"); ok(/SEEN_PREFIX\s*=\s*"agp:pay-seen:/.test(ps) && (ps.match(/sessionStorage\.(getItem|setItem)\(key/g) ?? []).length === (ps.match(/sessionStorage\./g) ?? []).length, "portal-pay-client: sessionStorage นอกคีย์ agp:pay-seen"); }
    eq(all.filter((f) => /["'`(]\s*(https?:)?\/\/[a-z0-9]/i.test(strip(read(f)).replace(/url\(\s*\)/g, ""))), [], "URL ภายนอก");
  });
  await st("B-7", "[code] ไม่ฝังชื่อแบรนด์/โดเมนแพลตฟอร์ม: ข้อความ agent.json + src/app/agent + components/agent ไม่มี SHARK/shark.in.th/lekaa · จดหมายเชิญร้าน/ทีมฉบับจริง: ไทย+อังกฤษ · มีลิงก์ · ไม่มี SHARK · บอกว่าห้ามส่งต่อ", async () => {
    const files = [MSG.th, MSG.en, ...walk(APP), ...walk("src/components/agent")];
    eq(files.filter((f) => /shark\.in\.th|\bSHARK\b|lekaa/i.test(f.endsWith(".json") ? read(f) : strip(read(f)))), [], "มีชื่อแบรนด์");
    const AC = R(await import("@/lib/modules/agency/accounts-core" as string));
    const url = "https://app.example/agent/andaman-dive/invite#KEY";
    const s = R((AC.agentShopInviteMail as (a: string, b: string, c: string) => unknown)("อันดามันไดฟ์", url, "2026-12-24"));
    const tm = R((AC.agentTeammateInviteMail as (a: string) => unknown)("https://app.example/agent/join#KEY2"));
    for (const [n, m, u] of [["ร้าน", s, url], ["ทีม", tm, "https://app.example/agent/join#KEY2"]] as const) {
      const all = `${m.subject}\n${m.text}\n${m.html}`;
      ok(!/SHARK/i.test(all), `${n}: มี SHARK`);
      ok(String(m.text).includes(u) && String(m.html).includes(u), `${n}: ไม่มีลิงก์`);
      ok(/[ก-ฮ]/.test(String(m.text)) && /invit/i.test(String(m.text)), `${n}: ไม่ครบสองภาษา`);
      ok(/อย่าส่งต่อ/.test(String(m.text)) && /don't forward/.test(String(m.text)), `${n}: ไม่เตือนห้ามส่งต่อ`);
    }
    ok(String(s.text).includes("2026-12-24") && String(s.subject).includes("อันดามันไดฟ์"), "จดหมายร้าน: ชื่อร้าน/วันหมดอายุ");
  });
  await st("B-8", "[code] ประกาศความเป็นส่วนตัว: แพลตฟอร์ม + ร้าน ครบ 6 หัวข้อ + ย่อ · ป้ายร่างยังไม่ยืนยันกับทนาย · ผู้ควบคุม/ระยะเก็บ/ช่องทางติดต่อเป็นคีย์เดียวที่ f1/f4/f6 อ้าง · ข้อ 'ร้านยังเก็บสำเนา' อยู่ในประกาศร้านและกล่องลบบัญชี", () => {
    for (const L of [TH, EN]) {
      for (const k of ["platform", "shop"]) eq(["f1", "f2", "f3", "f4", "f5", "f6", "s1", "s2", "title"].filter((x) => !L[`privacy.${k}.${x}`]), [], `privacy.${k}`);
      ok(L["privacy.controller"] && L["privacy.retention"] && L["privacy.contact"], "ตัวแปรผู้ควบคุม/ระยะเก็บ");
      ok(/\{controller\}/.test(L["privacy.platform.f1"]) && /\{retention\}/.test(L["privacy.platform.f4"]) && /\{contact\}/.test(L["privacy.platform.f6"]), "f1/f4/f6 ไม่อ้างตัวแปร");
      ok(L["common.draft"] && L["dlg.erase3Strong"], "ป้ายร่าง/สำเนา");
    }
    ok(/เก็บสำเนา/.test(TH["privacy.shop.f5"]) && /สำเนา/.test(TH["dlg.erase3Strong"]), "ข้อร้านยังเก็บสำเนา");
    const s = strip(read(`${APP}/_ui/sign-in.tsx`));
    ok(/privacy\.controller/.test(s) && /privacy\.retention/.test(s), "จอไม่ส่งตัวแปรผู้ควบคุม");
  });
  await st("B-9", "[code] ลบบัญชีผู้ใช้/ปิดเอเจนซี่ยืนยัน 2 ชั้น: จอมีขั้นผล → พิมพ์ยืนยัน (ลบ: คำยืนยัน · ปิด: ชื่อเอเจนซี่) · action ลบต้อง confirm:true · action ปิดเทียบชื่อเอเจนซี่ที่เซิร์ฟเวอร์ · ออกจากระบบเป็น action เท่านั้น (ไม่มีลิงก์ GET /agent/logout)", () => {
    const m = strip(read(`${APP}/_ui/me.tsx`));
    ok(/dlg === "erase"[\s\S]*step === 1[\s\S]*eraseWord/.test(m) && /dlg === "close"[\s\S]*step === 1[\s\S]*p\.agency\.trim\(\)/.test(m), "จอไม่มีชั้นที่ 2");
    const a = strip(read(`${APP}/actions.ts`));
    ok(/agentEraseMeAction[\s\S]{0,200}confirm !== true/.test(a), "ลบไม่ตรวจ confirm");
    ok(/agentCloseAgencyAction[\s\S]{0,260}req\.me\.identity\.displayName/.test(a), "ปิดไม่เทียบชื่อ");
    eq([...walk(APP), ...walk("src/components/agent")].filter((f) => /href=\{?["'`]\/agent\/logout/.test(strip(read(f)))), [], "ลิงก์ GET logout");
  });

  // ═══════════════ H. เซิร์ฟเวอร์จริง ═══════════════
  console.log("\n── H: เซิร์ฟเวอร์ QC จริง (--base) ──");
  const fx: { owner?: Who; closer?: Who } = {};
  const needOwner = async () => (fx.owner ??= await mkAgent("own"));
  await st("H-1", "[http] GET /agent/login (ไทย): 200 · C1 หัวเรื่อง/ปุ่ม/ช่องอีเมล autocomplete=email · noindex + no-referrer · ไม่มีทรัพยากรภายนอก · ไม่มี Set-Cookie · ไม่มี SHARK", async () => {
    needBase();
    const r = await hreq("GET", "/agent/login", { cookies: { LOCALE: "th" } });
    eq([r.status, r.body.includes("เข้าสู่ระบบเอเจนซี่"), r.body.includes("ส่งรหัส"), /<input[^>]+type="email"[^>]+autoComplete="email"|<input[^>]+autocomplete="email"[^>]+type="email"|type="email"[^>]*autocomplete="email"/i.test(r.body), /name="robots"[^>]+noindex/.test(r.body), /name="referrer"[^>]+no-referrer/.test(r.body), hasExternal(r.body), r.set.length, /SHARK/.test(r.body.replace(/<script[\s\S]*?<\/script>/g, ""))],
      [200, true, true, true, true, true, [], 0, false], "หน้า");
  });
  await st("H-2", "[http] ภาษาอังกฤษครบ: คุกกี้ LOCALE=en ⇒ <html lang=\"en\"> · 'Agency sign-in' · 'Send code' · ไม่มีข้อความไทยของหน้านี้", async () => {
    needBase();
    const r = await hreq("GET", "/agent/login", { cookies: { LOCALE: "en" } });
    eq([r.status, /<html[^>]+lang="en"/.test(r.body), r.body.includes("Agency sign-in"), r.body.includes("Send code"), r.body.includes("เข้าสู่ระบบเอเจนซี่")], [200, true, true, true, false], "หน้า");
  });
  await st("H-3", "[http] เปลือกสาธารณะ /agent/join และ /agent/<ร้าน>/invite (ไม่มีเซสชัน): 200 · noindex + no-referrer · ไม่มีทรัพยากรภายนอก · ไม่มี Set-Cookie", async () => {
    needBase();
    const out: unknown[] = [];
    for (const p of ["/agent/join", "/agent/andaman-dive/invite"]) {
      const r = await hreq("GET", p);
      out.push([p, r.status, /name="robots"[^>]+noindex/.test(r.body), /name="referrer"[^>]+no-referrer/.test(r.body), hasExternal(r.body), r.set.length]);
    }
    eq(out, [["/agent/join", 200, true, true, [], 0], ["/agent/andaman-dive/invite", 200, true, true, [], 0]], "หน้า");
  });
  await st("H-4", "[http] ไม่มีเซสชัน: /agent ⇒ 307 /agent/login · /agent/me ⇒ 307 /agent/login?next=%2Fagent%2Fme · หน้า login ที่มี next แสดงถ้อยคำกลาง 'เข้าสู่ระบบเพื่อไปต่อ' (C25 · ไม่บอกว่าเคยมีเซสชัน)", async () => {
    needBase();
    const a = await hreq("GET", "/agent");
    const b = await hreq("GET", "/agent/me");
    const c = await hreq("GET", "/agent/login?next=%2Fagent%2Fme", { cookies: { LOCALE: "th" } });
    eq([a.status, hh(a, "location").replace(HTTP_ORIGIN, ""), b.status, hh(b, "location").replace(HTTP_ORIGIN, ""), c.status, c.body.includes("เข้าสู่ระบบเพื่อไปต่อ"), c.body.includes("กรุณาเข้าสู่ระบบอีกครั้ง")], [307, "/agent/login", 307, "/agent/login?next=%2Fagent%2Fme", 200, true, false], "ผล");
  });
  await st("H-5", "[http] เข้าระบบแล้ว (เจ้าของ ไม่มีร้าน): /agent 200 · ชื่อเอเจนซี่ + รหัส AG- + C24 'ยังไม่มีร้านที่คุณเป็นเอเจนซี่' · HTML ไม่มี token/ id ผู้ใช้/ตัวตน · /agent/login ⇒ 307 /agent", async () => {
    needBase();
    const w = await needOwner();
    const ids = await idsOf(w);
    const r = await hreq("GET", "/agent", { cookies: { ...ck(w), LOCALE: "th" } });
    const code = (await q<{ c: string }>(`SELECT "publicCode" AS c FROM "AgentIdentity" WHERE id = $1`, [ids.i]))[0]?.c ?? "?";
    const l = await hreq("GET", "/agent/login", { cookies: ck(w) });
    eq([r.status, r.body.includes(w.agency), r.body.includes(code), r.body.includes("ยังไม่มีร้านที่คุณเป็นเอเจนซี่"), r.body.includes(w.token), r.body.includes(ids.u), r.body.includes(ids.i), l.status, hh(l, "location").replace(HTTP_ORIGIN, "")], [200, true, true, true, false, false, false, 307, "/agent"], "หน้า");
  });
  await st("H-6", "[http] /agent/me (C12) และ /agent/me/team (C13): 200 · ชื่อ/บทบาท/รหัส · ปุ่มออกจากระบบ 2 แบบ · ทีมมีชื่อเจ้าของ · ไม่มี id ผู้ใช้/ตัวตน/token", async () => {
    needBase();
    const w = await needOwner();
    const ids = await idsOf(w);
    const me = await hreq("GET", "/agent/me", { cookies: { ...ck(w), LOCALE: "th" } });
    const tm = await hreq("GET", "/agent/me/team", { cookies: { ...ck(w), LOCALE: "th" } });
    const leak = (b: string) => [w.token, ids.u, ids.i].some((x) => b.includes(x));
    eq([me.status, me.body.includes("ออกจากระบบเครื่องนี้"), me.body.includes("ออกจากระบบทุกเครื่อง"), me.body.includes(w.owner), leak(me.body), tm.status, tm.body.includes("เชิญเพื่อนร่วมทีม"), tm.body.includes(w.owner), leak(tm.body)], [200, true, true, true, false, 200, true, true, false], "หน้า");
  });
  await st("H-7", "[http] C22 404 เดียวกัน: /agent/<ร้านที่มีจริงแต่ไม่มีบัญชี> · /agent/<ร้านเดียวกันตัวพิมพ์ใหญ่> · /agent/<ไม่มีจริง> ⇒ 404 ทุกตัว · เนื้อเท่ากันทุกไบต์ · ไม่มีชื่อร้าน", async () => {
    needBase();
    const w = await needOwner();
    const shop = (await q<{ slug: string; name: string }>(`SELECT t.slug, t.name FROM "Tenant" t WHERE t.status = 'ACTIVE' AND t.slug ~ '^[a-z0-9_-]{3,80}$' AND EXISTS (SELECT 1 FROM "BusinessUnit" b WHERE b."tenantId" = t.id AND b.type IN ('TRIPS','TICKET') AND b.status = 'ACTIVE') ORDER BY t."createdAt" LIMIT 1`))[0];
    ok(shop, "ฐาน QC ไม่มีร้านขายทริป (ต้องมีอย่างน้อย 1 ร้าน)");
    const paths = [`/agent/${shop.slug}`, `/agent/${shop.slug.toUpperCase()}`, `/agent/zz-none-${STAMP}`];
    const rs = await Promise.all(paths.map((p) => hreq("GET", p, { cookies: { ...ck(w), LOCALE: "th" } })));
    const norm = (b: string) => b.replace(/zz-none-[a-z0-9]+/g, "X").replace(new RegExp(shop.slug, "gi"), "X");
    eq([rs.map((r) => r.status), new Set(rs.map((r) => norm(r.body))).size, rs.some((r) => r.body.includes(shop.name)), rs[0].body.includes("เปิดหน้านี้ไม่ได้")], [[404, 404, 404], 1, false, true], "ผล");
  });
  await st("H-8", "[http] เชิญเพื่อนร่วมทีม (action): ok · ผลไม่มีโทเค็นเชิญ (ไม่มีคีย์ teammateToken · ไม่มีสตริงรูป P.S) · บทบาทผิด ⇒ VALIDATION · จัดการสมาชิกด้วยลายนิ้วมือที่ไม่ตรง ⇒ STALE", async () => {
    needBase();
    const w = await needOwner();
    const a = await act("agentTeamInviteAction", { email: mail("tm1"), role: "SALES" }, { cookies: ck(w), path: "/agent/me/team" });
    const b = await act("agentTeamInviteAction", { email: mail("tm2"), role: "BOSS" }, { cookies: ck(w), path: "/agent/me/team" });
    const c = await act("agentTeamMemberAction", { at: 0, name: "ไม่ใช่ชื่อนี้", role: "SALES", status: "ACTIVE", op: "disable" }, { cookies: ck(w), path: "/agent/me/team" });
    usedEmails.push(mail("tm1"), mail("tm2"));
    eq([a.json.ok, Object.keys(a.json).sort(), /teammateToken|[A-Za-z0-9_-]{60,}\.[A-Za-z0-9_-]{40,}/.test(a.body), b.json.code, c.json.code], [true, ["expiresAt", "ok"], false, "VALIDATION", "STALE"], `ผล ${a.body.slice(0, 120)}`);
  });
  await st("H-9", "[http] สมัครกับร้านไม่ติ๊กรับทราบ ⇒ VALIDATION ACK ไม่มีแถวบัญชี · ร้านไม่มีจริง ⇒ NOT_FOUND · ภาษา (action) ⇒ Set-Cookie LOCALE=en", async () => {
    needBase();
    const w = await needOwner();
    const ids = await idsOf(w);
    const app = { legalName: "บริษัท ทดสอบ จำกัด", payeeType: "TH_JURISTIC", contact: { name: "ผู้ติดต่อ" } };
    const a = await act("agentApplyAction", { shop: "andaman-dive", application: app }, { cookies: ck(w) });
    const b = await act("agentApplyAction", { shop: `zz-none-${STAMP}`, ack: true, application: app }, { cookies: ck(w) });
    const rows = Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAccount" WHERE "identityId" = $1`, [ids.i]))[0]?.n ?? -1);
    const l = await act("agentSetLocaleAction", { locale: "en" }, {});
    const lc = l.set.find((s) => s.name === "LOCALE");
    eq([a.json.code, a.json.reason, b.json.code, rows, lc?.value ?? null], ["VALIDATION", "ACK", "NOT_FOUND", 0, "en"], "ผล");
  });
  await st("H-10", "[http] ปิดเอเจนซี่ 2 ชั้น: ชื่อไม่ตรง ⇒ VALIDATION CONFIRM_NAME ตัวตนยัง ACTIVE · ลบบัญชีพิมพ์คำยืนยันผิด ⇒ VALIDATION (เซิร์ฟเวอร์เทียบคำ) · ชื่อตรง ⇒ ok + ลบคุกกี้ + ตัวตน CLOSED + /agent ถัดไป ⇒ 307 login", async () => {
    needBase();
    const w = (fx.closer ??= await mkAgent("cls"));
    const ids = await idsOf(w);
    const a = await act("agentCloseAgencyAction", { name: `${w.agency} x` }, { cookies: ck(w), path: "/agent/me" });
    const st1 = (await q<{ s: string }>(`SELECT status AS s FROM "AgentIdentity" WHERE id = $1`, [ids.i]))[0]?.s;
    const e = await act("agentEraseMeAction", { confirm: true, word: "ใช่" }, { cookies: ck(w), path: "/agent/me" });
    const b = await act("agentCloseAgencyAction", { name: w.agency }, { cookies: ck(w), path: "/agent/me" });
    const cleared = b.set.find((s) => s.name === AGENT_COOKIE);
    const st2 = (await q<{ s: string }>(`SELECT status AS s FROM "AgentIdentity" WHERE id = $1`, [ids.i]))[0]?.s;
    const after = await hreq("GET", "/agent", { cookies: ck(w) });
    eq([a.json.code, a.json.reason, st1, e.json.code, b.json.ok, cleared?.value ?? "none", st2, after.status], ["VALIDATION", "CONFIRM_NAME", "ACTIVE", "VALIDATION", true, "", "CLOSED", 307], "ผล");
  });
  await st("H-12", "[http] จัดการทีมกันผิดคน (รอบแก้ r1): สมาชิก 2 คนชื่อ/บทบาท/สถานะเหมือนกัน ⇒ agentTeamMemberAction ตอบ STALE AMBIGUOUS · ทั้งสองยัง ACTIVE · ตัวบวก: สมาชิกที่ไม่ซ้ำปิดได้ ok", async () => {
    needBase();
    const w = await mkAgent("dup");
    await mkTeammate(w, "dup1", "แนน", "SALES");
    await mkTeammate(w, "dup2", "แนน", "SALES");
    await mkTeammate(w, "uniq", "บอย", "ACCOUNTING");
    const team = await q<{ displayName: string; status: string }>(`SELECT "displayName", status FROM "AgentUser" WHERE "identityId" = $1 AND status <> 'ERASED' ORDER BY "createdAt", id`, [w.i]);
    const at = team.findIndex((x) => x.displayName === "แนน"), atU = team.findIndex((x) => x.displayName === "บอย");
    const a = await act("agentTeamMemberAction", { at, name: "แนน", role: "SALES", status: "ACTIVE", op: "disable" }, { cookies: ck(w), path: "/agent/me/team" });
    const after = await q<{ status: string }>(`SELECT status FROM "AgentUser" WHERE "identityId" = $1 AND "displayName" = 'แนน'`, [w.i]);
    const b = await act("agentTeamMemberAction", { at: atU, name: "บอย", role: "ACCOUNTING", status: "ACTIVE", op: "disable" }, { cookies: ck(w), path: "/agent/me/team" });
    eq([a.json.code, a.json.reason, after.map((x) => x.status), b.json.ok], ["STALE", "AMBIGUOUS", ["ACTIVE", "ACTIVE"], true], "ผล");
  });

  await st("H-11", "[http] action ใหม่ของรอบ b ทุกตัว × (Host โดเมนร้าน · ไม่มี Origin) ⇒ WRONG_HOST · ไม่มี Set-Cookie", async () => {
    needBase();
    const w = await needOwner();
    const bad: string[] = [];
    for (const n of NEW_ACTIONS) for (const o of [{ host: OTHER_HOST, origin: `https://${OTHER_HOST}` }, { origin: null }]) {
      const r = await act(n, {}, { ...o, cookies: ck(w) });
      if (!r.body.includes("WRONG_HOST") || r.set.length) bad.push(`${n} ${o.origin ?? "no-origin"} ${r.status}`);
    }
    eq(bad, [], "ผล");
  });

  // ═══════════════ C. รอบ c — ทะเบียนเอเจนซี่ฝั่งร้าน ═══════════════
  console.log("\n── C: ทะเบียนเอเจนซี่ฝั่งร้าน (รอบ c) ──");
  const ACT_C = "src/lib/actions/agent-accounts.ts";
  const PAGE_C = "src/app/app/u/[unitSlug]/trips/agents/accounts/page.tsx";
  await st("C-1", "[code] action ฝั่งร้าน: \"use server\" · ทุก export = async function(unitSlug, input) ที่ผ่าน ctxOf/assertCan ก่อนเรียกบริการ · ไม่อ่าน now/opts/deps/tenantId/unitId จากอินพุต · หน้าใช้ .bind(null, unitSlug)", () => {
    const a = strip(read(ACT_C));
    ok(a.startsWith('"use server"'), "ไม่ใช่ use server");
    ok(/assertCan\(/.test(a), "ไม่มี assertCan");
    const ex = [...a.matchAll(/^export\s+(async\s+function|function|const|let|class)\s+(\w+)/gm)];
    ok(ex.length >= 5 && ex.every((m) => m[1] === "async function"), `export ${ex.map((m) => m[2]).join(",")}`);
    for (const m of ex) {
      const body = a.slice(a.indexOf(`function ${m[2]}`), a.indexOf("\n}\n", a.indexOf(`function ${m[2]}`)));
      const gate = body.indexOf("ctxOf("), svc = body.search(/await (invite|lookup|approve|reject|suspend|reinstate|close|revoke|reissue|update|remove)Agent/);
      ok(gate > 0 && (svc < 0 || gate < svc), `${m[2]}: ด่านไม่มาก่อนบริการ`);
    }
    ok(!/["'](now|opts|deps|tenantId|unitId|actorUserId)["']/.test(a) && !/\.(now|deps|opts)\b/.test(a.replace(/Date\.now/g, "")), "อ่านคีย์ต้องห้ามจากอินพุต");
    const pg = strip(read(PAGE_C));
    ok((pg.match(/\.bind\(null, unitSlug\)/g) ?? []).length === 5, "หน้าไม่ได้ bind ครบ 5");
  });
  await st("C-2", "[code] ข้อความ trips.agentAccounts th/en ครบคู่ (คีย์ · ตัวแปร) · แถบย่อยลิงก์ขาย↔บัญชีและสัญญาใช้คอมโพเนนต์ร่วม · หน้า /agents เดิมยังพาไปลิงก์ขาย", () => {
    const th = flat(R(JSON.parse(read("src/messages/th/trips.json"))).agentAccounts), en = flat(R(JSON.parse(read("src/messages/en/trips.json"))).agentAccounts);
    eq([Object.keys(th).filter((k) => !(k in en)), Object.keys(en).filter((k) => !(k in th))], [[], []], "คีย์ไม่คู่");
    eq(Object.keys(th).filter((k) => !isDeepStrictEqual(placeholders(th[k]), placeholders(en[k]))), [], "ตัวแปรไม่ตรง");
    ok(/AgentsSubNav unitSlug=\{unitSlug\} active="links"/.test(read("src/components/trips/AgentLinks.tsx")), "AgentLinks ไม่ใช้แถบร่วม");
    ok(/redirect\(`\/app\/u\/\$\{encodeURIComponent\(unitSlug\)\}\/trips\/agents\/links`\)/.test(read("src/app/app/u/[unitSlug]/trips/agents/page.tsx")), "หน้า /agents เปลี่ยน");
  });
  const SECURE_C = ENVM.secureCookies === true;
  const STAFF_C = SECURE_C ? "__Host-shark_session" : "shark_session";
  const HASH = R(await import("@/lib/core/hash" as string)).sha256 as (v: string) => string;
  type ShopC = { id: string; slug: string; unitSlug: string; unitId: string; owner: string; viewer: string; ownerUserId: string };
  let shopC: ShopC | null = null;
  let lastStaffId = "";
  const staff = async (tenantId: string, tag: string, role: string, permissions: Rec, unitAccess: string[]) => {
    const userId = rid(`su${tag}`); staffIds.push(userId); lastStaffId = userId;
    await ins("User", { id: userId, email: `trips-a12bb-${tag}-${STAMP}@shark.local`, name: `พนักงาน ${tag}` });
    await ins("Membership", { id: rid(`mb${tag}`), userId, tenantId, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(permissions), acceptedAt: new Date() });
    const token = `qcstaff${randomBytes(24).toString("hex")}`;
    await ins("Session", { id: rid("ss"), userId, tokenHash: HASH(token), expiresAt: new Date(Date.now() + 86_400_000), idleExpiresAt: new Date(Date.now() + 86_400_000) });
    return token;
  };
  const needShop = async (): Promise<ShopC> => {
    if (shopC) return shopC;
    const id = rid("t"), unitId = rid("u"), slug = `trips-a12bb-${STAMP}`, unitSlug = `tour-${STAMP}`;
    await ins("Tenant", { id, name: `${MARK} ร้านทดสอบ`, slug }); tenantIds.push(id);
    await ins("BusinessUnit", { id: unitId, tenantId: id, type: "TRIPS", name: "ทัวร์ทดสอบ", slug: unitSlug });
    const owner = await staff(id, "own", "OWNER", {}, ["*"]);
    const ownerUserId = lastStaffId;
    const viewer = await staff(id, "view", "STAFF", { "agency.account.view": true, "trips.*": true }, [unitId]);
    return (shopC = { id, slug, unitSlug, unitId, owner, viewer, ownerUserId });
  };
  const staffCk = (s: ShopC, tok: string) => ({ [STAFF_C]: tok, shark_tenant: s.id, LOCALE: "th" });
  const accPath = (s: ShopC, qs = "") => `/app/u/${s.unitSlug}/trips/agents/accounts${qs}`;
  const actC = async (name: string, s: ShopC, tok: string, input: unknown) => {
    const r = await hreq("POST", accPath(s), { cookies: staffCk(s, tok), body: JSON.stringify([s.unitSlug, input]), headers: { "next-action": actionIdOf(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" } });
    return { ...r, json: actionJson(r.body) };
  };
  await st("C-3", "[http] ว่าง (C29): เจ้าของร้านเปิด /trips/agents/accounts ⇒ 200 · 'ยังไม่มีเอเจนซี่' · ลิงก์สมัครของร้าน /agent/<slug>/apply · แถบย่อยมีลิงก์ขาย · ปุ่มเชิญ", async () => {
    needBase();
    const s = await needShop();
    const r = await hreq("GET", accPath(s), { cookies: staffCk(s, s.owner) });
    eq([r.status, r.body.includes("ยังไม่มีเอเจนซี่"), r.body.includes(`/agent/${s.slug}/apply`), r.body.includes("trips/agents/links"), r.body.includes("trips-agent-account-invite")], [200, true, true, true, true], `หน้า ${r.status}`);
  });
  await st("C-4", "[http] เชิญทางอีเมล (C30): ok · ลิงก์เชิญ = <APP_URL>/agent/<slug>/invite#<กุญแจ> · ไม่มีคีย์ภายในอื่น · ผู้ดูอย่างเดียว ⇒ FORBIDDEN ไม่มีแถวใหม่ · ค้นรหัสไม่มีจริง ⇒ identity null · ตัวตน ACTIVE ⇒ พบ · ตัวตนที่ปิดแล้ว ⇒ เหมือนไม่พบ (รอบแก้ c ข้อ 5)", async () => {
    needBase();
    const s = await needShop();
    const em = mail("shopinv"); usedEmails.push(em);
    const input = { mode: "EMAIL", email: em, legalName: "บริษัท ทดสอบเชิญ จำกัด", payeeType: "TH_JURISTIC", units: "ALL", idempotencyKey: `qcbb-${STAMP}-inv1` };
    const a = await actC("inviteAgentAction", s, s.owner, input);
    const v = await actC("inviteAgentAction", s, s.viewer, { ...input, idempotencyKey: `qcbb-${STAMP}-inv2` });
    const lk = await actC("lookupAgentCodeAction", s, s.owner, { publicCode: "AG-ZZZZZZ" });
    const cl = await mkAgent("closedident");
    const clCode = (await q<{ c: string }>(`SELECT "publicCode" AS c FROM "AgentIdentity" WHERE id = $1`, [cl.i]))[0]?.c ?? "";
    const lkA = await actC("lookupAgentCodeAction", s, s.owner, { publicCode: clCode });
    await pool.query(`UPDATE "AgentIdentity" SET status = 'CLOSED' WHERE id = $1`, [cl.i]);
    const lkC = await actC("lookupAgentCodeAction", s, s.owner, { publicCode: clCode });
    const rows = Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAccount" WHERE "tenantId" = $1`, [s.id]))[0]?.n ?? -1);
    const url = String(a.json.inviteUrl ?? "");
    eq([a.json.ok, url.startsWith(`${new URL(String(env.APP_URL)).origin}/agent/${s.slug}/invite#`), url.split("#")[1]?.length >= 20, Object.keys(a.json).filter((k) => !["ok", "status", "inviteUrl", "inviteExpiresAt", "maskedTo"].includes(k)), v.json.code, lk.json.ok, lk.json.identity ?? null, R(lkA.json.identity).publicCode ?? null, lkC.json.identity ?? null, rows], [true, true, true, [], "FORBIDDEN", true, null, clCode, null, 1], `ผล ${a.body.slice(0, 160)}`);
  });
  await st("C-5", "[http] รายการ + ตรวจใบสมัคร (C28/C31): ใบสมัคร PENDING ขึ้นในตาราง · ?a=<id> มีฟอร์มอนุมัติ · HTML ไม่มีเลขภาษีเต็ม · อนุมัติด้วย expectedUpdatedAt เก่า ⇒ STALE ไม่เปลี่ยน · บล็อกด้วย expectedUpdatedAt เก่า ⇒ STALE (รอบแก้ c ข้อ 1) · บล็อกฉบับที่เปิดดู ⇒ SUSPENDED", async () => {
    needBase();
    const s = await needShop();
    const w = await mkAgent("shopapply");
    const accId = rid("acc");
    await ins("AgentAccount", { id: accId, tenantId: s.id, identityId: w.i, code: "KSR", status: "PENDING", partyId: "qcparty", unitIds: [], legalName: "บริษัท กระบี่ ซันไรส์ ทราเวล จำกัด", payeeType: "TH_JURISTIC", taxIdLast4: "4521", contact: JSON.stringify({ name: "ธนพล", consentVersion: "agency-apply-v1", consentAt: new Date().toISOString(), source: "APPLY" }), updatedAt: new Date() });
    const list = await hreq("GET", accPath(s), { cookies: staffCk(s, s.owner) });
    const det = await hreq("GET", accPath(s, `?a=${accId}`), { cookies: staffCk(s, s.owner) });
    const st0 = await actC("agentAccountTransitionAction", s, s.owner, { op: "approve", agentAccountId: accId, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" });
    const after0 = (await q<{ status: string }>(`SELECT status FROM "AgentAccount" WHERE id = $1`, [accId]))[0]?.status;
    const blStale = await actC("agentAccountTransitionAction", s, s.owner, { op: "block", agentAccountId: accId, expectedUpdatedAt: "2020-01-01T00:00:00.000Z" });
    const upd = (await q<{ u: Date }>(`SELECT "updatedAt" AS u FROM "AgentAccount" WHERE id = $1`, [accId]))[0]?.u;
    const bl = await actC("agentAccountTransitionAction", s, s.owner, { op: "block", agentAccountId: accId, expectedUpdatedAt: upd instanceof Date ? upd.toISOString() : "" });
    const after1 = (await q<{ status: string }>(`SELECT status FROM "AgentAccount" WHERE id = $1`, [accId]))[0]?.status;
    eq([list.status, list.body.includes("กระบี่ ซันไรส์"), list.body.includes("trips-agent-accounts-pending"), det.body.includes("trips-agent-account-approve"), /\d{9}4521/.test(det.body), st0.json.code, after0, blStale.json.code, bl.json.ok, after1], [200, true, true, true, false, "STALE", "PENDING", "STALE", true, "SUSPENDED"], "ผล");
  });
  await st("C-7", "[http] อนุมัติด้วย 'ทุกหน่วย' ⇒ unitIds = [] (ล้างการจำกัดหน่วยเดิม · รอบแก้ c ข้อ 4) · ตัวบวก: 'หน่วยนี้' ⇒ [unitId]", async () => {
    needBase();
    const s = await needShop();
    const mk = async (tag: string) => {
      const w = await mkAgent(tag);
      const id = rid("acc");
      await ins("AgentAccount", { id, tenantId: s.id, identityId: w.i, code: `U${randomBytes(2).toString("hex").toUpperCase()}`, status: "PENDING", partyId: "qcparty", unitIds: [s.unitId], legalName: `${MARK} ${tag}`, payeeType: "TH_JURISTIC", updatedAt: new Date() });
      const u = (await q<{ u: Date }>(`SELECT "updatedAt" AS u FROM "AgentAccount" WHERE id = $1`, [id]))[0]?.u as Date;
      return { id, u: u.toISOString() };
    };
    const a = await mk("unitall"), b = await mk("unitone");
    const ra = await actC("agentAccountTransitionAction", s, s.owner, { op: "approve", agentAccountId: a.id, expectedUpdatedAt: a.u, units: "ALL" });
    const rb = await actC("agentAccountTransitionAction", s, s.owner, { op: "approve", agentAccountId: b.id, expectedUpdatedAt: b.u, units: "UNIT" });
    const ua = (await q<{ x: string[] }>(`SELECT "unitIds" AS x FROM "AgentAccount" WHERE id = $1`, [a.id]))[0]?.x, ub = (await q<{ x: string[] }>(`SELECT "unitIds" AS x FROM "AgentAccount" WHERE id = $1`, [b.id]))[0]?.x;
    eq([ra.json.ok, rb.json.ok, ua, ub], [true, true, [], [s.unitId]], "ผล");
  });
  await st("C-8", "[http] แก้ข้อมูล: ผู้ติดต่อยาวเกิน (121 ตัว) ⇒ VALIDATION FIELD:name · ค่าเดิมไม่ถูกล้าง · ตัวบวก: ชื่อปกติบันทึกได้ (รอบแก้ c ข้อ 6)", async () => {
    needBase();
    const s = await needShop();
    const w = await mkAgent("edlong");
    const id = rid("acc");
    await ins("AgentAccount", { id, tenantId: s.id, identityId: w.i, code: "EDL", status: "ACTIVE", partyId: "qcparty", unitIds: [], legalName: `${MARK} edlong`, payeeType: "TH_JURISTIC", contact: JSON.stringify({ name: "ชื่อเดิม", phone: "0811111111" }), approvedAt: new Date(), updatedAt: new Date() });
    const u0 = ((await q<{ u: Date }>(`SELECT "updatedAt" AS u FROM "AgentAccount" WHERE id = $1`, [id]))[0]?.u as Date).toISOString();
    const bad = await actC("updateAgentProfileAction", s, s.owner, { agentAccountId: id, expectedUpdatedAt: u0, patch: { contact: { name: "ก".repeat(121), phone: "0811111111" } } });
    const c1 = R((await q<{ c: unknown }>(`SELECT contact AS c FROM "AgentAccount" WHERE id = $1`, [id]))[0]?.c);
    const good = await actC("updateAgentProfileAction", s, s.owner, { agentAccountId: id, expectedUpdatedAt: u0, patch: { contact: { name: "ชื่อใหม่", phone: "0811111111" } } });
    const c2 = R((await q<{ c: unknown }>(`SELECT contact AS c FROM "AgentAccount" WHERE id = $1`, [id]))[0]?.c);
    eq([bad.json.code, bad.json.reason, c1.name, good.json.ok, c2.name], ["VALIDATION", "FIELD:name", "ชื่อเดิม", true, "ชื่อใหม่"], `ผล ${good.body.slice(0, 120)}`);
  });
  await st("C-6", "[http] ดูได้อย่างเดียว (C34): พนักงานมีแค่ agency.account.view + จำกัดหน่วย ⇒ 200 · data-readonly=1 · ป้าย 'ดูได้อย่างเดียว' · ไม่มีปุ่มเชิญ/ฟอร์มอนุมัติ · action ระงับ ⇒ FORBIDDEN", async () => {
    needBase();
    const s = await needShop();
    const r = await hreq("GET", accPath(s), { cookies: staffCk(s, s.viewer) });
    const acc = (await q<{ id: string }>(`SELECT id FROM "AgentAccount" WHERE "tenantId" = $1 LIMIT 1`, [s.id]))[0]?.id ?? "none";
    const x = await actC("agentAccountTransitionAction", s, s.viewer, { op: "suspend", agentAccountId: acc });
    eq([r.status, r.body.includes('data-readonly="1"'), r.body.includes("ดูได้อย่างเดียว"), r.body.includes("trips-agent-account-invite"), x.json.code], [200, true, true, false, "FORBIDDEN"], `หน้า ${r.status}`);
  });
  await st("H-13", "[browser] กุญแจเชิญไม่กลับมาในแถบที่อยู่ (นักล่า H2): เปิด /agent/<ร้าน>/invite#<กุญแจ> → หลังโหลด · ส่งรหัส · ยืนยันรหัส · สมัครตัวตน · ตอบรับ ⇒ location.href ไม่มี # และไม่มีกุญแจ · ตอบรับสำเร็จ", async () => {
    needBase();
    const PW = "/root/smilewatchshop-ops/tools/node_modules/playwright-core/index.js", CHROME = "/root/.cache/ms-playwright/chromium-1140/chrome-linux/chrome";
    if (!existsSync(PW) || !existsSync(CHROME)) throw new Skip("ไม่มี playwright-core/chromium ในเครื่อง");
    const s = await needShop();
    const em = mail("h13"); usedEmails.push(em);
    const AGF = R(await import("@/lib/modules/agency" as string));
    const inv = R(await (AGF.inviteAgent as (c: unknown, i: unknown, o: unknown) => Promise<unknown>)({ tenantId: s.id, actorUserId: s.ownerUserId }, { mode: "EMAIL", email: em, legalName: `${MARK} h13`, payeeType: "TH_JURISTIC", idempotencyKey: `qcbb-${STAMP}-h13` }, { deps: R(svcMeta()).deps }));
    ok(inv.ok === true && typeof inv.inviteToken === "string", `inviteAgent ${fmt(inv)}`);
    const key = String(inv.inviteToken);
    const http = await import("node:http");
    const b = new URL(BASE_URL);
    const proxy = http.createServer((ri, ro) => {
      const h: Record<string, unknown> = { ...ri.headers, host: HTTP_HOST, "x-real-ip": pubIp() };
      delete h["accept-encoding"];
      if (h.origin) h.origin = HTTP_ORIGIN;
      const o = http.request({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => {
        const hh2 = { ...rs.headers };
        if (typeof hh2.location === "string") hh2.location = hh2.location.replace(HTTP_ORIGIN, "http://127.0.0.1:3298");
        ro.writeHead(rs.statusCode ?? 502, hh2);
        rs.pipe(ro);
      });
      o.on("error", () => { ro.writeHead(502); ro.end(); });
      ri.pipe(o);
    });
    await new Promise<void>((r) => proxy.listen(3298, "127.0.0.1", r));
    const pw = R(await import(PW));
    const chromium = R(pw.chromium ?? R(pw.default).chromium);
    const browser = R(await (chromium.launch as (o: unknown) => Promise<unknown>)({ executablePath: CHROME }));
    const seen: string[] = [];
    try {
      const page = R(await (browser.newPage as () => Promise<unknown>)());
      const P = page as unknown as { goto: (u: string, o?: unknown) => Promise<unknown>; url: () => string; fill: (sel: string, v: string) => Promise<void>; click: (sel: string) => Promise<void>; waitForSelector: (sel: string, o?: unknown) => Promise<unknown>; waitForTimeout: (n: number) => Promise<void>; locator: (s: string) => { nth: (i: number) => { fill: (v: string) => Promise<void> } }; check: (s: string) => Promise<void>; getByText: (t: string) => { waitFor: (o?: unknown) => Promise<void> }; evaluate: (f: string) => Promise<unknown> };
      const href = async (tag: string) => { await P.waitForTimeout(400); seen.push(`${tag}:${String(await P.evaluate("location.href"))}`); };
      await P.goto(`http://127.0.0.1:3298/agent/${s.slug}/invite#${key}`, { waitUntil: "networkidle" });
      await href("load");
      await P.fill('input[type="email"]', em);
      await P.click('button[type="submit"]');
      await P.waitForSelector('input[autocomplete="one-time-code"]');
      await href("sent");
      const row = (await q<{ id: string }>(`SELECT id FROM "AgentLoginCode" WHERE target = $1 ORDER BY "createdAt" DESC LIMIT 1`, [hashOf!("login-target", em)]))[0];
      ok(row, "ไม่มีแถวรหัส");
      await pool.query(`UPDATE "AgentLoginCode" SET "codeHash" = $1 WHERE id = $2`, [hashOf!("login-code", `${row.id}:481207`), row.id]);
      await P.fill('input[autocomplete="one-time-code"]', "481207");
      await P.waitForSelector('input[autocomplete="organization"]');
      await href("verified");
      await P.locator("input.inp").nth(1).fill(`${MARK} h13 agency`);
      await P.locator("input.inp").nth(2).fill(`${MARK} h13 owner`);
      await P.check('input[type="checkbox"]');
      await P.click('button[type="submit"]');
      await P.waitForSelector('button.inbtn:text-is("ตอบรับคำเชิญ")', { timeout: 30_000 });
      await href("signedup");
      await P.click('button.inbtn:text-is("ตอบรับคำเชิญ")');
      await P.waitForSelector(".okc", { timeout: 30_000 });
      await href("accepted");
    } finally {
      await (browser.close as () => Promise<void>)().catch(() => undefined);
      proxy.close();
      const ids = (await q<{ i: string }>(`SELECT u."identityId" AS i FROM "AgentUser" u JOIN "AgentLogin" l ON l."agentUserId" = u.id WHERE l.subject = $1`, [em]))[0];
      if (ids?.i) createdIdentityIds.push(ids.i);
    }
    const st2 = (await q<{ status: string }>(`SELECT status FROM "AgentAccount" WHERE "tenantId" = $1 AND legalName = $2`.replace("legalName", '"legalName"'), [s.id, `${MARK} h13`]))[0]?.status;
    eq([seen.filter((x) => x.includes("#") || x.includes(key)), seen.length, st2], [[], 5, "ACTIVE"], `URL ${seen.join(" ‖ ").slice(0, 300)}`);
  });
  void secure;
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) });
  console.log(`  ❌ [FATAL] ${errMsg(e)}`);
  exitCode = 1;
} finally {
  await cleanupTenants().catch((e) => console.log(`  ⚠️ cleanup: ${errMsg(e)}`));
  await cleanup();
  try { const dbm = R(await import("@/lib/core/db" as string)); const p = R(dbm.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as () => Promise<void>)(); } catch { /* ignore */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS A1.2b รอบ b · จอพอร์ทัลเอเจนซี่ =====\nผ่าน ${by("PASS").length}/${cks.length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — [http] ไม่นับ)"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
