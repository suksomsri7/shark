// QC — TRIPS A2.4 b-จอ · หน้า "นักพัฒนา" ของพอร์ทัลเอเจนซี่ /agent/[shop]/developers (คีย์ API) · ระดับเบา · ชุดของผู้สร้าง ≤ 25 ข้อ
// ใบ ledger/trips-briefs/A2.4.md §3.4 §5 §10 · A2.4-current §7 · บริการ wo-notes/trips-A2.4b.md §5 · OQ280
// กลุ่ม: C ซอร์ส/ข้อความ · H หน้าจริง (HTTP) · A server action ยิงตรง (ไม่ผ่านจอ) · B เบราว์เซอร์ (ฟอร์มจริง) · I แยกบัญชี/ร้าน · K เพดาน · S สวิตช์ · V ภาพ/ล้น/สองภาษา/คีย์ข้อความ
// ผล: ✅ · ❌ · ⏭️ SKIP (H/A/B/I/K/S/V เมื่อไม่มี --base — ไม่นับ)
// ฟิกซ์เจอร์ = buildPortalFixture ของ qc-trips-a2.1b (ร้าน A/B · บัญชี X ที่ร้าน A + บัญชีร้าน B · ผู้ใช้ own/sal/acct) + เอเจนซี่ Y ที่ร้าน A (ตัวตน a21bqc* → กวาดพร้อมฟิกซ์เจอร์)
// คีย์ทุกตัวที่ชุดนี้สร้างถูกเพิกถอนก่อนจบ (ภาพกล่องคีย์ = คีย์ที่เพิกถอนแล้วหลังถ่าย) · ร้านทดสอบถูกลบทั้งร้าน
// server action ยิงตรง: หา id จาก .next/server/server-reference-manifest.json (build เดียวกับเซิร์ฟเวอร์ที่ --base ชี้)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.4bs.mts [--base http://127.0.0.1:3242] [--shots /root/trips-runs/a24bs-shots]
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { request as httpRequest, createServer, type Server } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.4bs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const SHOTS = argOf("--shots") ?? "/root/trips-runs/a24bs-shots";

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  try { await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${why ? ` — ${why}` : ""}`);
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `a21bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
const needBase = () => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); };
const RAW_RE = /shark_ag_[A-Za-z0-9_-]{43}/g;
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E5B]/; // อักษรไทย (ไม่นับ ฿ U+0E3F = สัญลักษณ์สกุลเงินที่ใช้ทั้งสองภาษา)
const MSGKEY = /\b(?:agent\.)?portal\.[a-z][A-Za-z]+|\bdev\.(?:err|st|one|guide|revoke|ttl|new|keys)[A-Za-z.]*/;

let pool: pg.Pool | null = null;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await (pool as pg.Pool).query<T>(sql, p)).rows;
type Col = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, Col[]>();
async function ins(table: string, vals: Rec): Promise<string> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<Col>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  const v: Rec = { ...vals }; const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    const t = c.data_type;
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await (pool as pg.Pool).query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}

let fx: PortalFixture | null = null;
let exitCode = 1;
let browser = null as Rec | null; let proxy = null as Server | null;
const raws: string[] = []; // คีย์ดิบทุกตัวที่ชุดนี้เห็น (สแกนว่าไม่รั่ว + เพิกถอนก่อนจบ)
const keyIds = new Set<string>();

try {
  fx = await buildPortalFixture();
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
  const f = fx;
  const SA = f.SA, SB = f.SB, tA = f.tA, tB = f.tB;
  const accX = f.acc.A, accB = f.acc.B;
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const SET = R(await import("@/lib/core/settings" as string));
  const shopOwner = async (t: string) => String(R((await q(`SELECT "userId" FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [t]))[0]).userId ?? "");
  const owners: Record<string, string> = { [tA]: await shopOwner(tA), [tB]: await shopOwner(tB) };
  const setSwitch = async (t: string, acc: string, value: boolean) => {
    const r = R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owners[t] }, { tenantId: t }, [{ key: "agency.api.enabled", scope: "AGENT", scopeId: acc, value }], { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings agency.api.enabled ${fmt(r)}`);
  };
  // ── เอเจนซี่ Y (ตัวตนอื่น) ที่ร้าน A + เจ้าของ Y ล็อกอิน ──
  const mails: { to: string; code: string }[] = [];
  const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const b1 = () => randomBytes(1)[0];
  const lmeta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${b1()}.${b1()}.${b1()}`, userAgent: "qca24bs", deps });
  const idnY = await ins("AgentIdentity", { id: rid("idny"), displayName: `a21bqc เอเจนซี่วาย ${hex(2)}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[b % 30]).join("")}`, status: "ACTIVE" });
  const accY = await ins("AgentAccount", { id: rid("accy"), tenantId: tA, identityId: idnY, kind: "AGENT", code: `QY${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: null, partyId: rid("party"), unitIds: [f.uA], legalName: "a21bqc บจก. วาย", payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date() });
  await ins("AgentBalance", { agentAccountId: accY, tenantId: tA });
  const userY = await ins("AgentUser", { id: rid("aguy"), identityId: idnY, displayName: "qc วาย", role: "OWNER", status: "ACTIVE" });
  const emailY = `trips-a21b-a24bs-y-${STAMP}@example.test`.toLowerCase();
  await ins("AgentLogin", { id: rid("lg"), agentUserId: userY, kind: "EMAIL", providerId: "email", subject: emailY, verifiedAt: new Date() });
  await ins("AgentAccountMember", { id: rid("mem"), tenantId: tA, agentAccountId: accY, agentUserId: userY, role: "OWNER", active: true, addedByAgentUserId: userY });
  {
    const r1 = R(await (AU.requestAgentLoginCode as AnyFn)({ email: emailY }, lmeta())); if (r1.ok !== true) throw new Error(`ขอรหัส Y ${fmt(r1)}`);
    const code = [...mails].reverse().find((m) => m.to === emailY)?.code;
    const r2 = R(await (AU.verifyAgentLoginCode as AnyFn)({ email: emailY, codeId: r1.codeId, code }, lmeta())); if (r2.ok !== true) throw new Error(`ยืนยันรหัส Y ${fmt(r2)}`);
    f.tok.y = String(r2.token);
  }
  // สวิตช์: บัญชี X (ร้าน A) + Y เปิด · บัญชีร้าน B = ค่าเริ่ม (ปิด)
  await setSwitch(tA, accX, true);
  await setSwitch(tA, accY, true);
  const svcCreate = async (tag: string, shop: string, name: string): Promise<Rec> => {
    const r = R(await (AU.portalCreateApiKey as AnyFn)(f.tok[tag], { shopSlug: shop, name, formKey: randomBytes(16).toString("base64url").slice(0, 22) }));
    if (typeof r.rawKey === "string") raws.push(r.rawKey); if (typeof r.id === "string") keyIds.add(r.id);
    return r;
  };
  const keyRow = async (where: string, p: unknown[]) => R((await q(`SELECT id, "agentAccountId", "keyHash", last4, "revokedAt", name FROM "AgentApiKey" WHERE ${where}`, p))[0]);
  const activeCount = async (acc: string) => Number(R((await q(`SELECT count(*)::int AS n FROM "AgentApiKey" WHERE "agentAccountId" = $1 AND "revokedAt" IS NULL AND "expiresAt" > now()`, [acc]))[0]).n ?? -1);
  const rowCount = async (acc: string) => Number(R((await q(`SELECT count(*)::int AS n FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [acc]))[0]).n ?? -1);

  // ── HTTP ──
  const appUrl = argOf("--app-url");
  const appHost = () => (appUrl ? new URL(appUrl).host : f.appHost);
  const appOrigin = () => (appUrl ? new URL(appUrl).origin : f.appOrigin);
  const ip = () => `2001:db8:${hex(2)}::${(randomBytes(1)[0]! % 250) + 1}`;
  const http = async (method: string, path: string, headers: Record<string, string>, body?: string): Promise<{ status: number; body: string }> => {
    needBase();
    const b = new URL(BASE_URL);
    return await new Promise((resolve, reject) => {
      const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method, headers: { host: appHost(), "user-agent": "Mozilla/5.0 qc-a24bs", "x-real-ip": ip(), ...headers }, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8") })); });
      rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout"))); if (body !== undefined) rq.write(body); rq.end();
    });
  };
  const ck = (tag: string | null, loc = "th") => `${tag ? `${f.cookieName}=${f.tok[tag]}; ` : ""}LOCALE=${loc}`;
  const page = (path: string, tag: string | null, loc = "th") => http("GET", path, { cookie: ck(tag, loc) });
  const api = async (raw: string, path = "products") => (await http("GET", `/api/v1/agent/${SA}/${path}`, { authorization: `Bearer ${raw}` })).status;
  // server action ยิงตรง
  let manifest: Rec | null = null;
  const actionId = (name: string): string => {
    if (!manifest) { const p = join(ROOT, ".next/server/server-reference-manifest.json"); ok(existsSync(p), "ไม่มี server-reference-manifest (ต้อง build ก่อน)"); manifest = R(R(JSON.parse(readFileSync(p, "utf8"))).node); }
    const hit = Object.entries(manifest).find(([, v]) => String(R(v).filename ?? "").endsWith("app/agent/actions.ts") && R(v).exportedName === name);
    ok(hit, `ไม่พบ action ${name} ใน manifest`); return hit[0];
  };
  const action = async (name: string, tag: string, input: Rec, shop = SA): Promise<Rec> => {
    const r = await http("POST", `/agent/${shop}/developers`, { cookie: ck(tag), origin: appOrigin(), "next-action": actionId(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, JSON.stringify([input]));
    const line = r.body.split("\n").map((l) => l.replace(/^[0-9a-f]+:/, "")).find((l) => /^\{.*"ok":(true|false)/.test(l));
    ok(line, `ผล action ${name} อ่านไม่ได้ (${r.status}): ${r.body.slice(0, 200)}`);
    const out = R(JSON.parse(line));
    if (typeof out.rawKey === "string") raws.push(out.rawKey);
    return out;
  };
  const fk = () => randomBytes(16).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);

  const rowOfRaw = (raw: string) => keyRow(`"keyHash" = $1`, [createHash("sha256").update(raw).digest("hex")]);
  const revokeRaw = async (raw: string, tag = "own") => { const r = await rowOfRaw(raw); keyIds.add(String(r.id)); const v = R(await (AU.portalRevokeApiKey as AnyFn)(f.tok[tag], { shopSlug: SA, id: r.id })); ok(v.ok === true, `เพิกถอน ${fmt(v)}`); };
  const devMsg = (loc: string, k: string) => String(k.split(".").reduce<unknown>((o, x) => R(o)[x], R(R(JSON.parse(read(`src/messages/${loc}/agent.json`))).portal).dev) ?? "");

  // ── เบราว์เซอร์ ──
  const PROXY_PORT = 3294;
  type PPage = Rec & { goto: (u: string, o?: unknown) => Promise<unknown>; evaluate: (f: string) => Promise<unknown>; waitForSelector: (s: string, o?: unknown) => Promise<unknown>; screenshot: (o: unknown) => Promise<unknown>; close: () => Promise<void>; setViewport: (v: unknown) => Promise<void>; setCookie: (...c: unknown[]) => Promise<void>; click: (s: string) => Promise<void>; type: (s: string, t: string) => Promise<void>; select: (s: string, v: string) => Promise<unknown>; on: (e: string, fn: (r: Rec) => void) => void };
  const errs: string[] = [];
  const bad: string[] = [];
  const open = async (width: number, locale: string, tag: string): Promise<PPage> => {
    needBase();
    if (!browser) {
      const b = new URL(BASE_URL);
      proxy = createServer((ri, ro) => {
        const h: Record<string, unknown> = { ...ri.headers, host: appHost(), "x-real-ip": ip() };
        delete h["accept-encoding"]; if (h.origin) h.origin = appOrigin();
        const o = httpRequest({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => { ro.writeHead(rs.statusCode ?? 502, rs.headers); rs.pipe(ro); });
        o.on("error", () => { ro.writeHead(502); ro.end(); }); ri.pipe(o);
      });
      await new Promise<void>((r) => proxy!.listen(PROXY_PORT, "127.0.0.1", r));
      const PROFILE = `/root/snap/chromium/common/a24bs-prof-${process.pid}`; mkdirSync(PROFILE, { recursive: true });
      const pp = R(R(await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)).default);
      browser = R(await (pp.launch as AnyFn)({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${PROFILE}`] }));
    }
    const p = (await (browser.newPage as () => Promise<unknown>)()) as PPage;
    p.on("pageerror", (e) => { errs.push(`pageerror: ${errMsg(e)}`); });
    p.on("console", (c) => { const ty = String((c.type as () => string)()); const tx = String((c.text as () => string)()); if (ty === "error" && !/favicon|404 \(Not Found\)/i.test(tx)) errs.push(`console: ${tx.slice(0, 200)}`); });
    await p.setViewport({ width, height: 900 });
    const url = `http://127.0.0.1:${PROXY_PORT}`;
    await p.setCookie({ name: "LOCALE", value: locale, url }, { name: f.cookieName, value: f.tok[tag]!, url });
    return p;
  };
  const go = (p: PPage, path: string) => p.goto(`http://127.0.0.1:${PROXY_PORT}${path}`, { waitUntil: "networkidle0", timeout: 120_000 });
  const until = async (fn: () => Promise<boolean>, what: string, ms = 30_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return; await new Promise((r) => setTimeout(r, 400)); } throw new AssertFail(`รอ ${what} ไม่ทัน`); };
  // ข้อมูลผู้ใช้ (ไม่ใช่ข้อความของจอ) ตัดออกก่อนตรวจไทยในโหมดอังกฤษ
  const DATA = async () => (await q<{ n: string }>(`SELECT name AS n FROM "Tenant" WHERE id = ANY($1::text[]) UNION SELECT name FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])
      UNION SELECT "displayName" FROM "AgentIdentity" WHERE id IN (SELECT "identityId" FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))
      UNION SELECT name FROM "AgentApiKey" WHERE "tenantId" = ANY($1::text[])
      UNION SELECT u."displayName" FROM "AgentUser" u WHERE u."identityId" IN (SELECT "identityId" FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [[tA, tB]])).map((r) => r.n).sort((a, b) => b.length - a.length);
  /** ตรวจจอปัจจุบัน (ล้น · ไทยในอังกฤษ · คีย์ข้อความหลุด) แล้วถ่ายภาพ */
  const inspect = async (p: PPage, name: string, loc: string) => {
    const over = Number(await p.evaluate("document.documentElement.scrollWidth - window.innerWidth"));
    if (over > 0) bad.push(`${name}: ล้นแนวนอน ${over}px`);
    const tx = String(await p.evaluate("(document.querySelector('main') || document.body).innerText"));
    if (MSGKEY.test(tx)) bad.push(`${name}: คีย์ข้อความหลุด "${tx.match(MSGKEY)?.[0]}"`);
    if (loc === "en") { const clean = (await DATA()).reduce((acc, d) => acc.split(d).join(""), tx); if (THAI.test(clean)) bad.push(`${name}: ไทยในโหมดอังกฤษ "${clean.match(/.{0,30}[\u0E01-\u0E3A\u0E40-\u0E5B].{0,30}/)?.[0]}"`); }
    await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
  };
  const shot = async (name: string, path: string, w: number, loc: string, tag: string, check?: (p: PPage) => Promise<void>) => { const p = await open(w, loc, tag); try { await go(p, path); await new Promise((r) => setTimeout(r, 300)); await inspect(p, name, loc); if (check) await check(p); } finally { await p.close(); } };
  const RAW_SEL = '[data-testid="agent-dev-raw"]';
  const rawOn = async (p: PPage) => String(await p.evaluate(`document.querySelector('${RAW_SEL}')?.textContent ?? ""`)).trim();
  const uiMake = async (p: PPage, name: string) => { await p.type("#agent-dev-name", name); await p.click('[data-testid="agent-dev-create"]'); await p.waitForSelector(RAW_SEL, { timeout: 30_000 }); const raw = await rawOn(p); raws.push(raw); return raw; };
  // กดปิดกล่องคีย์แบบคน: เลื่อนปุ่มมากลางจอก่อน (แถบล่างติดจอบังปุ่มที่โผล่ครึ่งเดียว ⇒ คลิกไปโดนแท็บ "การจอง" แล้วออกจากหน้า) · ยืนยันว่าไม่มีอะไรบัง
  const closeBox = async (p: PPage) => {
    const sel = '[data-testid="agent-dev-fresh-close"]';
    ok(await p.evaluate(`(() => { const b = document.querySelector('${sel}'); b.scrollIntoView({ block: "center" }); const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })()`), "ปุ่มปิดกล่องถูกบัง");
    await p.click(sel);
  };
  const DEV = (s: string) => `/agent/${s}/developers`;
  const each = async (fn: (loc: string, w: number) => Promise<void>, widths = [390, 1024, 1440]) => { for (const loc of ["th", "en"]) for (const w of widths) await fn(loc, w); };
  if (BASE_URL) mkdirSync(SHOTS, { recursive: true });

  // ═══════════════ C ═══════════════
  section("C", "ซอร์ส/ข้อความ");
  await st("C-1", "ไฟล์ใหม่ครบ · action สร้าง/เพิกถอนเป็น agentAction · ข้อความ agent.portal.dev th/en คีย์ตรงกัน · อังกฤษไม่มีอักษรไทย · ทางเข้า home.dev/desk.devGo ครบสองภาษา", () => {
    const files = ["src/app/agent/[shop]/developers/page.tsx", "src/app/agent/_ui/portal-api-keys.tsx"];
    eq(files.filter((x) => !existsSync(join(ROOT, x))), [], "ไฟล์");
    const act = read("src/app/agent/actions.ts");
    ok(/export const agentPortalApiKeyCreateAction = agentAction\(/.test(act) && /export const agentPortalApiKeyRevokeAction = agentAction\(/.test(act), "action");
    const keys = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (typeof v === "object" && v !== null ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
    const J = (l: string) => R(R(JSON.parse(read(`src/messages/${l}/agent.json`))).portal);
    eq(keys(J("th").dev), keys(J("en").dev), "dev th/en");
    ok(keys(J("th").dev).length >= 40, "จำนวนคีย์ dev");
    const vals = (o: unknown): string[] => Object.values(R(o)).flatMap((v) => (typeof v === "object" && v !== null ? vals(v) : [String(v)]));
    eq(vals(J("en").dev).filter((v) => THAI.test(v)), [], "ไทยในอังกฤษ");
    for (const l of ["th", "en"]) ok(R(J(l).home).dev && R(J(l).home).devSub && R(J(l).desk).devGo, `ทางเข้า ${l}`);
  });
  await st("C-2", "จอใหม่ไม่มีที่เก็บของเบราว์เซอร์/console/HTML ดิบ · หน้าไม่ถือคีย์ดิบ (ไม่มี rawKey) · import ของหน้าจาก @/lib = agent-auth/agent-web เท่านั้น · ผลสร้างของ action = ok/name/last4/rawKey|replayed เท่านั้น", () => {
    const ui = read("src/app/agent/_ui/portal-api-keys.tsx"), pg0 = read("src/app/agent/[shop]/developers/page.tsx");
    ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|console\.|dangerouslySetInnerHTML|history\.(push|replace)State|location\.(hash|search)\s*=/.test(ui + pg0), "ที่เก็บ/console/HTML ดิบ/URL");
    ok(!/rawKey/.test(pg0), "หน้าถือคีย์ดิบ");
    eq([...pg0.matchAll(/from "(@\/lib\/[^"]+)"/g)].map((m) => m[1]).filter((s) => !/^@\/lib\/platform\/agent-(auth|web)$/.test(s)), [], "import ของหน้า");
    const blk = read("src/app/agent/actions.ts").split("agentPortalApiKeyCreateAction")[1]?.split("agentPortalApiKeyRevokeAction")[0] ?? "";
    const ret = blk.slice(blk.indexOf("return {\n"));
    eq([...ret.matchAll(/^\s{4}(\w+):/gm)].map((m) => m[1]).sort(), ["last4", "name", "ok"], "ช่องผลสร้าง");
    ok(/\{ rawKey: o\.rawKey \}/.test(ret) && /replayed: true/.test(ret) && !/\bid:|keyHash|expiresAt/.test(ret), "rawKey/replayed");
  });

  // ═══════════════ H ═══════════════
  section("H", "หน้าจริง (HTTP)");
  await st("H-1", "[http] สถานะว่าง: เจ้าของ X (สวิตช์เปิด) ⇒ 200 · กล่องว่าง · ฟอร์มสร้าง · คู่มือมี base URL /api/v1/agent/<ร้าน>/ + curl Bearer · ไม่มีคีย์ดิบ · หน้าแรกมีทางเข้า (ตัวบวก)", async () => {
    const r = await page(DEV(SA), "own"); eq(r.status, 200, "สถานะ");
    ok(r.body.includes('data-testid="agent-dev-empty"') && r.body.includes('data-testid="agent-dev-form"'), "ว่าง/ฟอร์ม");
    ok(r.body.includes(`/api/v1/agent/${SA}/`) && r.body.includes("Authorization: Bearer shark_ag_YOUR_KEY"), "คู่มือ");
    ok(!RAW_RE.test(r.body), "คีย์ดิบ");
    const h = await page(`/agent/${SA}`, "own"); ok(h.status === 200 && h.body.includes(`href="/agent/${SA}/developers"`), "ทางเข้าหน้าแรก");
  });
  await st("H-2", "[http] สวิตช์ปิด (บัญชีร้าน B ค่าเริ่ม): /agent/<B>/developers ⇒ 404 · หน้าแรกร้าน B ไม่มีทางเข้า", async () => {
    const r = await page(DEV(SB), "own"); eq(r.status, 404, "สถานะ"); ok(!r.body.includes('data-testid="agent-dev'), "เนื้อหา");
    const h = await page(`/agent/${SB}`, "own"); ok(h.status === 200 && !h.body.includes("/developers"), "ทางเข้าร้าน B");
  });
  await st("H-3", "[http] บทบาทไม่มีสิทธิ์ (SALES · ACCOUNTING) ⇒ 404 ทั้งคู่ · หน้าแรกไม่มีทางเข้า · ไม่ล็อกอิน ⇒ ไม่ใช่ 200", async () => {
    for (const tag of ["sal", "acct"]) {
      const r = await page(DEV(SA), tag); eq(r.status, 404, `${tag} สถานะ`); ok(!r.body.includes('data-testid="agent-dev'), `${tag} เนื้อหา`);
      const h = await page(`/agent/${SA}`, tag); ok(h.status === 200 && !h.body.includes("/developers"), `${tag} ทางเข้า`);
    }
    const anon = await page(DEV(SA), null); ok(anon.status !== 200 || !anon.body.includes('data-testid="agent-dev'), `ไม่ล็อกอิน ${anon.status}`);
  });
  await st("V-1", "[browser] ภาพสถานะว่าง 390/1024/1440 th+en + ต้นแบบ logo/links (build เดียวกัน) + หน้าแรกไม่มีทางเข้า (สวิตช์ปิด · ร้าน B · ตัวบวก: ร้าน A มี 1)", async () => {
    needBase();
    await each(async (loc, w) => { await shot(`empty-${loc}-${w}`, DEV(SA), w, loc, "own"); });
    for (const w of [390, 1024, 1440]) { await shot(`proto-logo-th-${w}`, `/agent/${SA}/logo`, w, "th", "own"); await shot(`proto-links-th-${w}`, `/agent/${SA}/links`, w, "th", "own"); }
    for (const loc of ["th", "en"]) for (const w of [390, 1440]) {
      // ทางเข้าที่มองเห็นจริง (หน้าแรกมีทั้งผังมือถือ/จอกว้างใน DOM — ผังที่ซ่อนไม่นับ)
      const entries = async (p: PPage) => Number(await p.evaluate(`[...document.querySelectorAll('a[href$="/developers"]')].filter((e) => e.getClientRects().length > 0).length`));
      const links = async (p: PPage) => Number(await p.evaluate(`[...document.querySelectorAll('a[href$="/media"]')].filter((e) => e.getClientRects().length > 0).length`));
      await shot(`off-home-${loc}-${w}`, `/agent/${SB}`, w, loc, "own", async (p) => { eq([await entries(p), (await links(p)) > 0], [0, true], `สวิตช์ปิด ${loc} ${w}: [ทางเข้านักพัฒนา, หน้าแรกโหลดจริง]`); });
      await shot(`on-home-${loc}-${w}`, `/agent/${SA}`, w, loc, "own", async (p) => { eq(await entries(p), 1, `ตัวบวก สวิตช์เปิด ${loc} ${w}: ทางเข้า`); });
    }
  });

  // ═══════════════ A ═══════════════
  section("A", "server action ยิงตรง (ไม่ผ่านจอ)");
  let actKey = "";
  await st("A-1", "เจ้าของสร้างผ่าน action ⇒ ok + คีย์ดิบรูปถูก (ตัวบวก) · SALES/ACCOUNTING สร้าง ⇒ FORBIDDEN ไม่มีแถวเพิ่ม · SALES/ACCOUNTING เพิกถอนคีย์จริงของบัญชี ⇒ FORBIDDEN คีย์ยังไม่ถูกเพิกถอน", async () => {
    needBase();
    const o = await action("agentPortalApiKeyCreateAction", "own", { shop: SA, name: "qc action", ttlDays: 90, formKey: fk() });
    ok(o.ok === true && typeof o.rawKey === "string" && /^shark_ag_[A-Za-z0-9_-]{43}$/.test(o.rawKey) && o.last4 === o.rawKey.slice(-4), `ตัวบวก ${fmt({ ...o, rawKey: o.rawKey ? "…" : undefined })}`);
    eq(Object.keys(o).sort(), ["last4", "name", "ok", "rawKey"], "ช่องผล");
    const row = await keyRow(`"keyHash" = $1`, [createHash("sha256").update(String(o.rawKey)).digest("hex")]); ok(row.id && row.agentAccountId === accX, "แถว"); actKey = String(row.id); keyIds.add(actKey);
    const n0 = await rowCount(accX);
    for (const tag of ["sal", "acct"]) {
      const c = await action("agentPortalApiKeyCreateAction", tag, { shop: SA, name: `qc ${tag}`, ttlDays: 365, formKey: fk() }); eq([c.ok, c.code], [false, "FORBIDDEN"], `${tag} สร้าง`); ok(!("rawKey" in c), "ไม่มีคีย์");
      const v = await action("agentPortalApiKeyRevokeAction", tag, { shop: SA, id: actKey }); eq([v.ok, v.code], [false, "FORBIDDEN"], `${tag} เพิกถอน`);
    }
    eq(await rowCount(accX), n0, "แถวไม่เพิ่ม"); eq((await keyRow(`id = $1`, [actKey])).revokedAt, null, "ยังไม่เพิกถอน");
    eq(await api(String(o.rawKey)), 200, "คีย์ใช้ได้ก่อนเพิกถอน");
  });
  await st("A-2", "ไม่เชื่อจอ: สร้างที่ร้าน B (สวิตช์ปิด) ⇒ FORBIDDEN API_DISABLED ไม่มีแถว · ใส่ agentAccountId/tenantId ปลอมในอินพุต ⇒ ถูกตัด (คีย์เป็นของ X) · Y เพิกถอนคีย์ของ X ⇒ NOT_FOUND · อินพุตผิดรูป ⇒ VALIDATION", async () => {
    needBase();
    const nb = await rowCount(accB);
    const b = await action("agentPortalApiKeyCreateAction", "own", { shop: SB, name: "qc off", ttlDays: 365, formKey: fk() }, SB);
    eq([b.ok, b.code, b.reason], [false, "FORBIDDEN", "API_DISABLED"], "ร้าน B"); eq(await rowCount(accB), nb, "แถวร้าน B");
    const t = await action("agentPortalApiKeyCreateAction", "own", { shop: SA, name: "qc tamper", ttlDays: 365, formKey: fk(), agentAccountId: accY, tenantId: tB, role: "OWNER" });
    ok(t.ok === true && typeof t.rawKey === "string", `ปลอม ${t.code}`);
    const tr = await keyRow(`"keyHash" = $1`, [createHash("sha256").update(String(t.rawKey)).digest("hex")]); eq(tr.agentAccountId, accX, "บัญชีของคีย์"); keyIds.add(String(tr.id));
    const y = await action("agentPortalApiKeyRevokeAction", "y", { shop: SA, id: actKey }); eq([y.ok, y.code], [false, "NOT_FOUND"], "Y เพิกถอน X"); eq((await keyRow(`id = $1`, [actKey])).revokedAt, null, "ยังไม่เพิกถอน");
    for (const bad0 of [{ shop: SA, name: "x", ttlDays: 30, formKey: fk() }, { shop: SA, name: "x", ttlDays: 365, formKey: "short" }, { shop: "../x", name: "x", ttlDays: 365, formKey: fk() }]) { const v = await action("agentPortalApiKeyCreateAction", "own", bad0); eq([v.ok, v.code], [false, "VALIDATION"], `ผิดรูป ${fmt(bad0)}`); }
    // คืนเพดาน: เพิกถอนสองคีย์ของ A (เจ้าของ) — ทางเดียวกับจอ
    for (const id of [actKey, String(tr.id)]) { const v = await action("agentPortalApiKeyRevokeAction", "own", { shop: SA, id }); ok(v.ok === true, `เพิกถอน ${fmt(v)}`); }
    eq(await activeCount(accX), 0, "active หลังคืน");
  });

  // ═══════════════ B ═══════════════
  section("B", "เบราว์เซอร์ · ฟอร์มจริง");
  let uiRaw = "";
  await st("B-1", "[browser] สร้างจากฟอร์ม ⇒ กล่องแสดงคีย์เต็มครั้งเดียว (รูปถูก · แฮชในฐานตรง · ฐานไม่มีคีย์ดิบ) · ใช้เรียก API ได้ 200 · ปิดกล่อง ⇒ DOM ไม่มีคีย์ · โหลดใหม่/HTTP ⇒ HTML ไม่มีคีย์ (ไม่มีแม้ 43 ตัวท้าย) · การ์ดแสดง ••••last4 · ภาพกล่อง 390/1024/1440 th", async () => {
    needBase();
    const p = await open(390, "th", "own");
    try {
      await go(p, DEV(SA)); await p.waitForSelector('[data-testid="agent-dev-form"]');
      await p.type("#agent-dev-name", "qc ระบบจอง");
      await p.select("#agent-dev-ttl", "90");
      await p.click('[data-testid="agent-dev-create"]');
      await p.waitForSelector('[data-testid="agent-dev-raw"]', { timeout: 30_000 });
      uiRaw = String(await p.evaluate(`document.querySelector('[data-testid="agent-dev-raw"]').textContent`)).trim(); raws.push(uiRaw);
      ok(/^shark_ag_[A-Za-z0-9_-]{43}$/.test(uiRaw), `รูปคีย์ ${uiRaw.slice(0, 12)}`);
      const row = await keyRow(`"keyHash" = $1`, [createHash("sha256").update(uiRaw).digest("hex")]); ok(row.id && row.agentAccountId === accX && row.last4 === uiRaw.slice(-4), "แถว"); keyIds.add(String(row.id));
      ok((await q(`SELECT 1 FROM "AgentApiKey" WHERE "keyHash" = $1 OR name = $1 OR last4 = $1`, [uiRaw])).length === 0, "ฐานมีคีย์ดิบ");
      for (const w of [390, 1024, 1440]) { await p.setViewport({ width: w, height: 900 }); await new Promise((r) => setTimeout(r, 250)); await inspect(p, `fresh-th-${w}`, "th"); }
      eq(await api(uiRaw), 200, "API ก่อนเพิกถอน");
      await closeBox(p);
      await p.waitForSelector('[data-testid="agent-dev-form"]');
      await until(async () => String(await p.evaluate(`[...document.querySelectorAll('[data-testid="agent-dev-key"]')].map((e) => e.textContent).join("|")`)).includes(`••••${uiRaw.slice(-4)}`), "การ์ดหลังปิดกล่อง");
      const html = String(await p.evaluate("document.documentElement.outerHTML"));
      ok(!html.includes(uiRaw) && !html.includes(uiRaw.slice(9)), "DOM หลังปิดกล่องยังมีคีย์");
      ok(html.includes(`shark_ag_••••${uiRaw.slice(-4)}`), "การ์ด last4");
      await go(p, DEV(SA)); const again = String(await p.evaluate("document.documentElement.outerHTML")); ok(!again.includes(uiRaw.slice(9)) && !again.includes('data-testid="agent-dev-raw"'), "โหลดใหม่");
    } finally { await p.close(); }
    const h = await page(DEV(SA), "own"); ok(h.status === 200 && !h.body.includes(uiRaw.slice(9)) && !RAW_RE.test(h.body), "HTML");
    // กล่องภาษาอังกฤษ (คีย์ที่สอง · เพิกถอนทันทีหลังถ่าย)
    const e = await open(390, "en", "own");
    try {
      await go(e, DEV(SA)); await e.type("#agent-dev-name", "qc booking site"); await e.click('[data-testid="agent-dev-create"]');
      await e.waitForSelector('[data-testid="agent-dev-raw"]', { timeout: 30_000 });
      const raw2 = String(await e.evaluate(`document.querySelector('[data-testid="agent-dev-raw"]').textContent`)).trim(); raws.push(raw2);
      for (const w of [390, 1024, 1440]) { await e.setViewport({ width: w, height: 900 }); await new Promise((r) => setTimeout(r, 250)); await inspect(e, `fresh-en-${w}`, "en"); }
      const r2 = await keyRow(`"keyHash" = $1`, [createHash("sha256").update(raw2).digest("hex")]); keyIds.add(String(r2.id));
      const v = R(await (AU.portalRevokeApiKey as AnyFn)(f.tok.own, { shopSlug: SA, id: r2.id })); ok(v.ok === true, "เพิกถอนคีย์ภาพ en");
      eq(await api(raw2), 401, "คีย์ภาพ en หลังเพิกถอน");
    } finally { await e.close(); }
  });
  await st("B-2", "[browser] เพิกถอน: กดปุ่ม ⇒ กล่องยืนยัน (ยกเลิกได้ ไม่เพิกถอน) ⇒ ยืนยัน ⇒ ฐาน revokedAt · ป้ายเพิกถอนแล้ว · ไม่มีปุ่มเพิกถอนอีก · คีย์เดิมเรียก /api/v1/agent/… ⇒ 401 (ก่อนหน้า 200 ใน B-1) · ภาพกล่องยืนยัน 390/1440 th+en", async () => {
    needBase(); ok(uiRaw, "ไม่มีคีย์จาก B-1");
    const id = String((await keyRow(`"keyHash" = $1`, [createHash("sha256").update(uiRaw).digest("hex")])).id);
    for (const loc of ["th", "en"]) for (const w of [390, 1440]) {
      const p = await open(w, loc, "own");
      try { await go(p, DEV(SA)); await p.click('[data-testid="agent-dev-revoke"]'); await p.waitForSelector('[data-testid="agent-dev-revoke-confirm"]'); await inspect(p, `revoke-dialog-${loc}-${w}`, loc); } finally { await p.close(); }
    }
    const p = await open(390, "th", "own");
    try {
      await go(p, DEV(SA));
      await p.click('[data-testid="agent-dev-revoke"]'); await p.waitForSelector('.dlg'); await p.evaluate(`[...document.querySelectorAll('.dlg button')].find((b) => !b.dataset.testid).click()`);
      await new Promise((r) => setTimeout(r, 500)); eq((await keyRow(`id = $1`, [id])).revokedAt, null, "ยกเลิกแล้วยังไม่เพิกถอน");
      await p.click('[data-testid="agent-dev-revoke"]'); await p.waitForSelector('[data-testid="agent-dev-revoke-confirm"]'); await p.click('[data-testid="agent-dev-revoke-confirm"]');
      await until(async () => (await keyRow(`id = $1`, [id])).revokedAt !== null, "revokedAt");
      await until(async () => Number(await p.evaluate(`document.querySelectorAll('[data-testid="agent-dev-revoke"]').length`)) === 0, "ปุ่มหาย");
      const label = String(R(R(R(R(JSON.parse(read("src/messages/th/agent.json"))).portal).dev).st).REVOKED ?? "");
      const tx = String(await p.evaluate("document.body.innerText")); ok(label && tx.includes(label), "ป้ายเพิกถอนแล้ว");
    } finally { await p.close(); }
    eq(await api(uiRaw), 401, "API หลังเพิกถอน");
  });

  await st("B-3", "[browser] ถังอ่านพอร์ทัลเต็มหลังเปิดหน้า แล้วสร้างคีย์ ⇒ กล่องคีย์ยังอยู่ครบ (หลัง 4 วิ) · ปุ่มเพิกถอนการ์ดอื่นปิดระหว่างกล่องเปิด · ตัวบวก: ปิดกล่องแล้วหน้าโหลดซ้ำไม่ได้จริง (ถังเต็มมีผล)", async () => {
    needBase();
    const like = `agency:portal:read:${tA}:${accX}%`;
    const other = await svcCreate("own", SA, "qc other"); ok(other.ok === true, "คีย์อื่น");
    const p = await open(390, "th", "own"); let raw = "";
    try {
      await go(p, DEV(SA)); await p.waitForSelector('[data-testid="agent-dev-revoke"]');
      ok((await q(`UPDATE "ChatRateBucket" SET count = 100000, "windowStart" = now() WHERE key LIKE $1 RETURNING key`, [like])).length >= 2, "ตั้งถังเต็ม");
      raw = await uiMake(p, "qc bucket");
      await new Promise((r) => setTimeout(r, 4000));
      ok((await rawOn(p)) === raw, "กล่องคีย์หายหลังถังเต็ม"); ok((await rowOfRaw(raw)).id, "แถว");
      eq(await p.evaluate(`[...document.querySelectorAll('[data-testid="agent-dev-revoke"]')].map((b) => b.disabled)`), [true], "ปุ่มเพิกถอนระหว่างกล่องเปิด");
      await closeBox(p);
      await until(async () => (await p.evaluate(`!document.querySelector('[data-testid="agent-dev-form"]')`)) === true, "ตัวบวก: หน้าโหลดซ้ำล้มหลังปิดกล่อง");
    } finally { await p.close(); await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [like]); if (raw) await revokeRaw(raw); await revokeRaw(String(other.rawKey)); }
  });
  await st("B-4", "[browser] คัดลอกไม่ได้ (clipboard ปฏิเสธ · ไม่มี clipboard API) ⇒ ขึ้น dev.copyFail และคีย์ยังอยู่ · ตัวบวก: คัดลอกได้ ⇒ ได้คีย์ตรงตัว ไม่มีข้อความล้ม · ไทย+อังกฤษ (ภาพ 390)", async () => {
    needBase();
    const stub = (v: string) => `Object.defineProperty(navigator, "clipboard", { configurable: true, value: ${v} })`;
    for (const loc of ["th", "en"]) {
      const p = await open(390, loc, "own"); let raw = "";
      const failTx = async () => String(await p.evaluate(`document.querySelector('[data-testid="agent-dev-fresh"] [data-testid="copy-fail"]')?.textContent ?? ""`)).trim();
      const press = async () => { await p.evaluate(`document.querySelector('[data-testid="agent-dev-fresh"] ${RAW_SEL} ~ button').click()`); await new Promise((r) => setTimeout(r, 400)); };
      try {
        await go(p, DEV(SA)); raw = await uiMake(p, `qc clip ${loc}`);
        const want = devMsg(loc, "copyFail"); ok(want, `ไม่มีข้อความ dev.copyFail (${loc})`);
        await p.evaluate(stub(`{ writeText: () => Promise.reject(new Error("x")) }`)); await press(); eq(await failTx(), want, `${loc} ปฏิเสธ`);
        await inspect(p, `copyfail-${loc}-390`, loc);
        await p.evaluate(stub(`{ writeText: (x) => { window.__clip = x; return Promise.resolve(); } }`)); await press(); eq([(await p.evaluate("window.__clip")) === raw, await failTx()], [true, ""], `${loc} ตัวบวก`);
        await p.evaluate(stub("undefined")); await press(); eq(await failTx(), want, `${loc} ไม่มี API`);
        ok((await rawOn(p)) === raw, "คีย์หายจากกล่อง");
      } finally { await p.close(); if (raw) await revokeRaw(raw); }
    }
  });
  const memSal = String(R((await q(`SELECT id FROM "AgentAccountMember" WHERE "agentAccountId" = $1 AND role = 'SALES'`, [accX]))[0]).id ?? "");
  const setRole = async (role: string) => { ok((await q(`UPDATE "AgentAccountMember" SET role = $2 WHERE id = $1 RETURNING id`, [memSal, role])).length === 1, `ตั้งบทบาท ${role}`); };
  await st("A-3", "ADMIN (ตัวบวก): เปิดหน้า 200 + มีทางเข้า + สร้างผ่าน action ได้ + คีย์เรียก API 200 ⇒ ลดเป็น SALES ⇒ คีย์เดิม 401 · หน้า 404 · จอบอกว่าคีย์ผูกกับผู้สร้าง (dev.creator)", async () => {
    needBase(); let raw = "";
    await setRole("ADMIN");
    try {
      const h = await page(DEV(SA), "sal"); ok(h.status === 200 && h.body.includes('data-testid="agent-dev-form"'), `ADMIN หน้า ${h.status}`);
      ok((await page(`/agent/${SA}`, "sal")).body.includes(`href="/agent/${SA}/developers"`), "ADMIN ทางเข้า");
      const o = await action("agentPortalApiKeyCreateAction", "sal", { shop: SA, name: "qc admin", ttlDays: 90, formKey: fk() }); ok(o.ok === true && typeof o.rawKey === "string", `ADMIN สร้าง ${o.code}`); raw = String(o.rawKey);
      eq(await api(raw), 200, "คีย์ ADMIN");
      await setRole("SALES");
      eq([await api(raw), (await page(DEV(SA), "sal")).status], [401, 404], "หลังลดบทบาท");
      for (const loc of ["th", "en"]) { const m = devMsg(loc, "creator"); ok(m && (await page(DEV(SA), "own", loc)).body.includes(m), `ประโยคผู้สร้าง ${loc}`); }
    } finally { await setRole("SALES"); if (raw) await revokeRaw(raw); }
  });
  await st("B-5", "[browser] ข้อความตรงเหตุตอนสร้าง: ถูกลดบทบาทขณะเปิดหน้า ⇒ dev.err.ROLE (ไม่พูดเรื่องผู้จอง) · บัญชีถูกระงับขณะเปิดหน้า ⇒ dev.err.ACCOUNT (ไม่ใช่ 'ไม่พบคีย์นี้') · ไม่มีแถวเพิ่ม · ไทย+อังกฤษ (ภาพ 390)", async () => {
    needBase();
    const n0 = [await rowCount(accX), await rowCount(accY)];
    const tryIt = async (loc: string, tag: string, key: string, name: string, act: () => Promise<unknown>) => {
      const p = await open(390, loc, tag);
      try {
        await go(p, DEV(SA)); await p.type("#agent-dev-name", "qc msg"); await act(); await p.click('[data-testid="agent-dev-create"]');
        await p.waitForSelector('[data-testid="agent-dev-error"]', { timeout: 30_000 });
        const want = devMsg(loc, key); eq([Boolean(want), String(await p.evaluate(`document.querySelector('[data-testid="agent-dev-error"]').textContent`)).trim()], [true, want], `${key} ${loc}`);
        await inspect(p, `${name}-${loc}-390`, loc);
      } finally { await p.close(); }
    };
    for (const loc of ["th", "en"]) {
      await setRole("ADMIN"); try { await tryIt(loc, "sal", "err.ROLE", "err-role", () => setRole("SALES")); } finally { await setRole("SALES"); }
      try { await tryIt(loc, "y", "err.ACCOUNT", "err-account", () => q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [accY])); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [accY]); }
    }
    eq([await rowCount(accX), await rowCount(accY)], n0, "แถวไม่เพิ่ม");
  });

  // ═══════════════ I ═══════════════
  section("I", "แยกบัญชี/ร้าน");
  await st("I-1", "เอเจนซี่อื่น (Y ร้าน A) เห็นแค่ของตัวเอง (ว่าง · ไม่มีชื่อ/last4 ของ X) · เจ้าของ X ที่ร้าน B (เปิดสวิตช์ชั่วคราว) ไม่เห็นคีย์ร้าน A · Y สร้างแล้ว X ไม่เห็นของ Y", async () => {
    needBase();
    const xs = await q<{ name: string; last4: string }>(`SELECT name, last4 FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [accX]); ok(xs.length >= 2, "X มีคีย์");
    const y = await page(DEV(SA), "y"); eq(y.status, 200, "Y สถานะ"); ok(y.body.includes('data-testid="agent-dev-empty"') && xs.every((k) => !y.body.includes(k.name) && !y.body.includes(`••••${k.last4}`)), "Y เห็นของ X");
    const yk = await svcCreate("y", SA, `qc yonly ${hex(2)}`); ok(yk.ok === true, "Y สร้าง");
    const x = await page(DEV(SA), "own"); ok(x.status === 200 && !x.body.includes(String(yk.name)), "X เห็นของ Y");
    await setSwitch(tB, accB, true);
    try { const b = await page(DEV(SB), "own"); ok(b.status === 200 && b.body.includes('data-testid="agent-dev-empty"') && xs.every((k) => !b.body.includes(k.name)), "ร้าน B เห็นคีย์ร้าน A"); }
    finally { await setSwitch(tB, accB, false); }
    const v = R(await (AU.portalRevokeApiKey as AnyFn)(f.tok.y, { shopSlug: SA, id: yk.id })); ok(v.ok === true, "เพิกถอนของ Y");
  });

  // ═══════════════ K ═══════════════
  section("K", "เพดาน 5 คีย์ active");
  await st("K-1", "[browser] มีข้อมูล 2 คีย์ (ภาพ 390/1024/1440 th+en) → เติมจนครบ 5 ⇒ ป้ายครบ + ปุ่มสร้างปิด (ภาพ) · action ยิงตรงตอนครบ ⇒ BAD_STATE KEY_LIMIT ไม่มีแถวเพิ่ม · คีย์ที่เพิกถอน/ใช้แล้วไม่นับ", async () => {
    needBase();
    for (const n of ["qc booking site", "qc partner feed"]) ok((await svcCreate("own", SA, n)).ok === true, "สร้าง");
    eq(await activeCount(accX), 2, "active 2");
    await each(async (loc, w) => { await shot(`items-${loc}-${w}`, DEV(SA), w, loc, "own"); });
    for (const n of ["qc key 3", "qc key 4", "qc key 5"]) ok((await svcCreate("own", SA, n)).ok === true, "สร้าง");
    eq(await activeCount(accX), 5, "active 5");
    const p = await open(390, "th", "own");
    try { await go(p, DEV(SA)); ok(Boolean(await p.evaluate(`document.querySelector('[data-testid="agent-dev-create"]').disabled`)), "ปุ่มสร้างต้องปิด"); ok(String(await p.evaluate("document.body.innerText")).includes("5 จาก 5"), "ตัวนับ"); } finally { await p.close(); }
    await each(async (loc, w) => { await shot(`full-${loc}-${w}`, DEV(SA), w, loc, "own"); });
    const n0 = await rowCount(accX);
    const o = await action("agentPortalApiKeyCreateAction", "own", { shop: SA, name: "qc over", ttlDays: 365, formKey: fk() });
    eq([o.ok, o.code, o.reason], [false, "BAD_STATE", "KEY_LIMIT"], "เกินเพดาน"); eq(await rowCount(accX), n0, "แถวไม่เพิ่ม");
  });

  await st("K-2", "แข่งสร้างพร้อมกัน (ยิง action): 12 คำขอ formKey ต่างกัน ⇒ สำเร็จ 5 · active = 5 · ที่เหลือไม่มีคีย์ดิบ · formKey เดียว 6 คำขอพร้อมกัน ⇒ คีย์ดิบออกครั้งเดียว · แถว +1", async () => {
    needBase();
    const clear = () => q(`UPDATE "AgentApiKey" SET "revokedAt" = now() WHERE "agentAccountId" = $1 AND "revokedAt" IS NULL`, [accX]);
    const make = (name: string, formKey: string) => action("agentPortalApiKeyCreateAction", "own", { shop: SA, name, ttlDays: 365, formKey });
    await clear();
    const a = await Promise.all(Array.from({ length: 12 }, (_, i) => make(`qc race ${i}`, fk())));
    eq([a.filter((o) => o.ok === true && typeof o.rawKey === "string").length, a.filter((o) => o.ok !== true && !("rawKey" in o)).length, await activeCount(accX)], [5, 7, 5], `ต่าง formKey (${a.map((o) => o.reason ?? o.code ?? "ok").join(" ")})`);
    await clear(); const n0 = await rowCount(accX), one = fk();
    const b = await Promise.all(Array.from({ length: 6 }, () => make("qc same", one)));
    eq([b.filter((o) => typeof o.rawKey === "string").length, await rowCount(accX), await activeCount(accX)], [1, n0 + 1, 1], `formKey เดียว (${b.map((o) => o.code ?? (o.rawKey ? "raw" : "replayed")).join(" ")})`);
    await clear();
  });

  // ═══════════════ S ═══════════════
  section("S", "สวิตช์ปิดหลังมีคีย์");
  await st("S-1", "ร้านปิดสวิตช์ของ X ⇒ /developers 404 · หน้าแรกไม่มีทางเข้า · คีย์ active เดิมเรียก API ⇒ 401 · เปิดกลับ ⇒ 200 + ใช้ได้อีก (ตัวบวก)", async () => {
    needBase();
    const k = await svcCreate("y", SA, "qc y switch"); ok(k.ok === true && typeof k.rawKey === "string", "คีย์ Y");
    eq(await api(String(k.rawKey)), 200, "ก่อนปิด");
    await setSwitch(tA, accY, false);
    try {
      eq((await page(DEV(SA), "y")).status, 404, "หน้า");
      const h = await page(`/agent/${SA}`, "y"); ok(h.status === 200 && !h.body.includes("/developers"), "ทางเข้า");
      eq(await api(String(k.rawKey)), 401, "คีย์เดิม");
    } finally { await setSwitch(tA, accY, true); }
    eq((await page(DEV(SA), "y")).status, 200, "เปิดกลับ"); eq(await api(String(k.rawKey)), 200, "ใช้ได้อีก");
  });

  // ═══════════════ V ═══════════════
  section("V", "ภาพ · ล้น · สองภาษา · คีย์ข้อความ · คีย์ดิบไม่รั่ว");
  await st("V-2", "ทุกภาพ: ไม่ล้นแนวนอน · อังกฤษไม่มีไทยในส่วนจอ · ไม่มีคีย์ข้อความหลุด · ไม่มี console/page error · ภาพคู่ ต้นแบบ|RENDER (pair-items-390/1440 · pair-fresh-390 · pair-empty-390)", async () => {
    needBase();
    const pair = (name: string, a: string, b: string) => execFileSync("python3", ["-c", "import sys\nfrom PIL import Image\na,b=Image.open(sys.argv[1]),Image.open(sys.argv[2])\nh=max(a.height,b.height)\nc=Image.new('RGB',(a.width+b.width+24,h),(200,200,200))\nc.paste(a,(0,0));c.paste(b,(a.width+24,0))\nc.save(sys.argv[3])", join(SHOTS, `${a}.png`), join(SHOTS, `${b}.png`), join(SHOTS, `${name}.png`)]);
    pair("pair-items-390", "proto-links-th-390", "items-th-390"); pair("pair-items-1440", "proto-links-th-1440", "items-th-1440");
    pair("pair-fresh-390", "proto-logo-th-390", "fresh-th-390"); pair("pair-empty-390", "proto-logo-th-390", "empty-th-390");
    pair("pair-full-390", "proto-logo-th-390", "full-th-390"); pair("pair-revoke-390", "proto-links-th-390", "revoke-dialog-th-390");
    eq([...bad, ...errs], [], "ปัญหาที่พบ");
  });
  await st("V-3", "คีย์ดิบทุกตัวที่ชุดนี้เห็น: ไม่อยู่ใน AuditLog/OpsEvent/OutboxEvent ของร้าน (ข้อความทั้งแถว) · หน้า /developers หลังทุกสถานะไม่มีรูปคีย์ดิบ", async () => {
    needBase(); ok(raws.length >= 4, `คีย์ที่เห็น ${raws.length}`);
    const tables = (await q<{ t: string }>(`SELECT table_name AS t FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'tenantId' AND table_name = ANY($1::text[])`, [["AuditLog", "OpsEvent", "OutboxEvent"]])).map((r) => r.t);
    ok(tables.includes("AuditLog"), "ตาราง AuditLog");
    for (const t of tables) { const n = Number(R((await q(`SELECT count(*)::int AS n FROM "${t}" x WHERE x."tenantId" = $1 AND (${raws.map((_, i) => `row_to_json(x)::text LIKE $${i + 2}`).join(" OR ")})`, [tA, ...raws.map((r) => `%${r.slice(9)}%`)]))[0]).n); eq(n, 0, `${t} มีคีย์ดิบ`); }
    for (const tag of ["own", "y"]) { const h = await page(DEV(SA), tag); ok(!RAW_RE.test(h.body), `${tag} HTML`); }
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) }); console.log(`  ❌ FATAL ${errMsg(e)}`); exitCode = 1;
} finally {
  try { await (browser?.close as (() => Promise<void>) | undefined)?.call(browser); } catch { /* */ }
  try { proxy?.close(); } catch { /* */ }
  // เพิกถอนทุกคีย์ของชุด (ก่อนลบร้าน — ถ้าลบไม่หมด คีย์ก็ใช้ไม่ได้แล้ว)
  try { if (pool && fx) await pool.query(`UPDATE "AgentApiKey" SET "revokedAt" = now() WHERE "tenantId" = ANY($1::text[]) AND "revokedAt" IS NULL`, [[fx.tA, fx.tB]]); } catch { /* */ }
  if (fx) await dropPortalFixture().catch(() => undefined);
  await pool?.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groups: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groups[g] ?? "0/0").split("/").map(Number); groups[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.4 รอบ b-จอ · หน้า นักพัฒนา (คีย์ API) =====\nผ่าน ${by("PASS").length}/${cks.length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — ส่วนจอไม่นับ)"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP"), groups })}`);
process.exit(exitCode);
