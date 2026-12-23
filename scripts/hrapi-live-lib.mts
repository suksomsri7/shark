// @ts-nocheck — HRAPI-LIVE: ตัวช่วยลองจริง (เซิร์ฟเวอร์ next start + ลูกข่าย MCP จริง @modelcontextprotocol/sdk + Playwright)
//   เซิร์ฟเวอร์: /root/hr-runs/hrapi-live/serve.sh (พอร์ต 3247 · ฐานเลน) · ไลบรารี: /root/hr-runs/hrapi-live/client/node_modules (ไม่อยู่ใน package.json)
//   ร้าน = qc-hr-v2 (seed-hr-qc.mts) · บันทึกคำขอ/คำตอบ = /root/hr-runs/hrapi-live/transcript-<ชื่อ>.jsonl (ปิดคีย์/โทเคน)
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
export const RUN = process.env.LIVE_RUN ?? "/root/hr-runs/hrapi-live";
export const SHOTS = process.env.SHOTS ?? "/root/qc/hr-api-live-1223";
export const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3247";
export const NM = "/root/hr-runs/hrapi-live/client/node_modules";
mkdirSync(SHOTS, { recursive: true });
if (!/@ep-orange-dust-aotwbyc7/.test(process.env.DATABASE_URL ?? "")) { console.error("lane DB only (qc-hr.sh)"); process.exit(4); }
export const { prisma: P } = await import("@/lib/core/db" as string);
export const E = JSON.parse(readFileSync("scripts/hr-expected.json", "utf8"));
export const T = E.tenant.id, HR = E.systems.HR;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const redact = (s) => s.replace(/shark_[0-9a-f]{20,}/g, "shark_<redacted>").replace(/leka_(at|rt|ac)_[\w-]+/g, "leka_$1_<redacted>").replace(/("(?:code|code_verifier|access_token|refresh_token|rawKey)"\s*:\s*")[^"]+/g, "$1<redacted>").replace(/([?&](?:code|state|code_challenge)=)[^&"]+/g, "$1<redacted>").replace(/("contentBase64"\s*:\s*")([^"]{24})[^"]*/g, "$1$2…");
export const logTo = (name) => { const f = `${RUN}/transcript-${name}.jsonl`; writeFileSync(f, ""); return (o) => appendFileSync(f, redact(JSON.stringify({ at: new Date().toISOString(), ...o })) + "\n"); };
const res = [];
export const ck = (id, ok, detail = "") => { res.push({ id, ok: !!ok, detail }); console.log(`${ok ? "✅" : "❌"} ${id}${detail ? " · " + (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900) : ""}`); return !!ok; };
export const note = (s) => console.log(`ℹ️ ${typeof s === "string" ? s : JSON.stringify(s).slice(0, 2500)}`);
export const finish = async (name) => { const bad = res.filter((r) => !r.ok); console.log(`\n${name}: ${res.length - bad.length}/${res.length}${bad.length ? " แดง: " + bad.map((b) => b.id).join(" | ") : ""}`); writeFileSync(`${RUN}/result-${name}.json`, JSON.stringify(res, null, 1)); await P.$disconnect(); };

// ── คีย์: ทางเดียวกับหน้าจอ (issueHrApiKey) + เปิด MCP แบบ setKeyMcpGeneralAction ──
export const authOf = async (who) => { const m = await P.membership.findFirst({ where: { tenantId: T, userId: E.users[who].userId } }); return { user: { id: m.userId }, active: { tenantId: T, role: m.role, unitAccess: m.unitAccess, permissions: m.permissions } }; };
export async function issue(name, bundle, mcp = true) {
  const K = await import("@/lib/modules/hr/api/keys" as string);
  const r = await K.issueHrApiKey(await authOf("owner"), { systemId: HR, name, bundle, ttlDays: 30, payConsent: /payroll/.test(bundle) });
  if (!r.ok) throw new Error(JSON.stringify(r));
  if (mcp) await P.apiKey.update({ where: { id: r.keyId }, data: { mcpEnabledAt: new Date() } });
  return r;
}
// ── ลูกข่าย MCP ──
const { Client } = await import(`${NM}/@modelcontextprotocol/sdk/dist/esm/client/index.js`);
const { StreamableHTTPClientTransport } = await import(`${NM}/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js`);
export async function mcp(token, who, log, query = "") {
  const c = new Client({ name: "hrapi-live", version: "1.0.0" }, { capabilities: {} });
  const tr = new StreamableHTTPClientTransport(new URL(`${BASE}/api/v1/mcp${query}`), { requestInit: { headers: { authorization: `Bearer ${token}` } } });
  await c.connect(tr);
  log({ who, connect: c.getServerVersion(), instructions: (c.getInstructions() ?? "").slice(0, 200) });
  return {
    c,
    list: async () => { const out = []; let cursor; do { const r = await c.listTools(cursor ? { cursor } : {}); out.push(...r.tools); cursor = r.nextCursor; } while (cursor); log({ who, method: "tools/list", count: out.length, names: out.map((t) => t.name) }); return out; },
    call: async (name, args = {}) => {
      let r; try { r = await c.callTool({ name, arguments: args }); } catch (e) { r = { isError: true, thrown: String(e.message), code: e.code, data: e.data }; }
      log({ who, tool: name, args, result: r });
      return { ok: !r.isError, s: r.structuredContent, text: (r.content ?? []).map((x) => x.text).join("\n") || r.thrown || "", raw: r };
    },
    close: () => c.close(),
  };
}
export const rest = async (log, key, method, path, body, headers = {}) => {
  const r = await fetch(`${BASE}/api/v1/hr${path}`, { method, headers: { authorization: `Bearer ${key}`, ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(method === "GET" ? {} : { "idempotency-key": randomBytes(8).toString("hex") }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await r.text(); let j = null; try { j = JSON.parse(text); } catch {}
  log({ who: "rest", method, path, body, status: r.status, response: text.slice(0, 3000) });
  return { st: r.status, body: j, text };
};
// ── เบราว์เซอร์ ──
const pw = await import(`${NM}/playwright-core/index.mjs`);
let browser;
export const launch = async () => (browser ??= await pw.chromium.launch({ executablePath: "/usr/bin/google-chrome", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"] }));
export const closeBrowser = async () => { await browser?.close(); if (MINE.length) await P.session.deleteMany({ where: { id: { in: MINE } } }); };
const MINE = [];
export const problems = [];
export async function context(who, o = {}) {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: o.w ?? 1280, height: o.h ?? 900 }, deviceScaleFactor: 2, locale: "th-TH", timezoneId: "Asia/Bangkok" });
  if (who) {
    const token = randomBytes(32).toString("base64url"), ttl = new Date(Date.now() + 6 * 3600_000);
    const row = await P.session.create({ data: { userId: E.users[who]?.userId ?? who, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "qc-hrapi-live", idleExpiresAt: ttl, expiresAt: ttl }, select: { id: true } });
    MINE.push(row.id);
    await ctx.addCookies([{ name: "shark_session", value: token, url: BASE }, { name: "shark_tenant", value: o.tenant ?? T, url: BASE }]);
  }
  ctx.on("page", (p) => {
    p.on("console", (m) => { if (m.type() === "error") problems.push({ who, url: p.url(), type: "console", text: m.text().slice(0, 300) }); });
    p.on("pageerror", (e) => problems.push({ who, url: p.url(), type: "pageerror", text: e.message.slice(0, 300) }));
    p.on("response", (r) => { if (r.status() >= 500) problems.push({ who, url: r.url(), type: "http", text: String(r.status()) }); });
  });
  return ctx;
}
export const shot = async (page, name, full = false, el = null) => { await (el ?? page).screenshot({ path: `${SHOTS}/${name}.png`, ...(el ? {} : { fullPage: full }) }); console.log(`📸 ${name}.png`); };
/** เปิดแผงผู้ช่วยบนเว็บ (ที่ยืนยันข้อเสนอ) */
export async function openAi(page, path = "/app") {
  await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.dispatchEvent(new CustomEvent("app:ai-open")));
  await page.getByTestId("ai-scroll").waitFor({ timeout: 20000 });
  await sleep(2500);
}
/** การ์ดของข้อเสนอ: หาโดยข้อความเต็มของการ์ดในฐาน (บรรทัดแรกซ้ำได้) */
export const cardOf = async (page, id) => {
  const p = await P.aiProposal.findUnique({ where: { id } });
  const cards = page.locator("div.rounded-xl.border", { has: page.locator("p.whitespace-pre-wrap") });
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  for (let i = 0; i < await cards.count(); i++) if (norm(await cards.nth(i).locator("p.whitespace-pre-wrap").first().innerText()) === norm(p.summary)) return cards.nth(i);
  return null;
};
export const lastProposal = async (where = {}) => P.aiProposal.findFirst({ where: { tenantId: T, ...where }, orderBy: { createdAt: "desc" } });
