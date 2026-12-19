// QC — TRIPS A2.3 รอบ b1 · พอร์ทัลเอเจนซี่จอใหญ่: หัวจอ ≥ 1024 + หน้าสรุป (KPI · การ์ดข้าง) + ตารางการจอง + ส่งออก CSV (ภาพ 05b-b1-*)
// ชุดตรวจของผู้สร้าง (ระดับเบาแต่แสดงเงิน · ≤ 25 ข้อ) · ใบ ledger/trips-briefs/A2.3-current.md §3 §3.1 · สเปก ledger/design-trips/05b-agent-desk.md
// กลุ่ม: C ซอร์ส/ข้อความ (ไม่ต้องมีเซิร์ฟเวอร์) · H หน้าจริง SSR ต่อบทบาท/วิธีจ่าย (ต้องมี --base) · B เบราว์เซอร์ (puppeteer-core · ส่งออกจริง · ไม่มีเลื่อนแนวนอน · ภาพถ่าย)
// 🔴 ตัวเลขบนจอเทียบผลบริการจริง (portalDesk/portalTable/portalExport ของบทบาทเดียวกัน) — ไม่คิดสูตรเงินในชุดนี้ (จัดรูปแบบด้วย formatBaht เดียวกับจอ)
// ฟิกซ์เจอร์ = buildPortalFixture ของ qc-trips-a2.1b (ร้าน `trips-a21b-*` · เจ้าของ/ฝ่ายขาย/ฝ่ายบัญชี) + พยายามออกใบแจ้งยอด 1 ใบ (ร้านออกจริงผ่าน generate/issue) — ลบใน finally
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.3b1.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--app-url <url>]
//   ไม่มี --base ⇒ H/B = SKIP (ส่วน C รันได้เสมอ)
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { request as httpRequest, createServer, type Server } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, setAgencyA, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.3b1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const SHOTS = argOf("--shots") ?? "/root/trips-runs/a23b1-shots";
const BASE_SHA = "0688948b4";
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
function ok(c: unknown, why: string): asserts c { if (!c) throw new AssertFail(why); }
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  try { await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${why ? ` — ${res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
};
const section = (g: string, t: string) => console.log(`\n── ${g}: ${t} ──`);
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const walk = (dir: string, out: string[] = []): string[] => {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const e of readdirSync(abs)) { const p = join(abs, e); if (statSync(p).isDirectory()) walk(relative(ROOT, p), out); else if (/\.(tsx?|css)$/.test(e)) out.push(relative(ROOT, p).split("\\").join("/")); }
  return out;
};
const DAY = 86_400_000;

// ═══════════════ ข้อความ ═══════════════
const flat = (o: unknown, pre = ""): Record<string, string> => { const out: Record<string, string> = {}; for (const [k, v] of Object.entries(R(o))) { const key = pre ? `${pre}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); } return out; };
const MSG = { th: flat(JSON.parse(read("src/messages/th/agent.json") || "{}")), en: flat(JSON.parse(read("src/messages/en/agent.json") || "{}")) };
const T = (key: string, lang: "th" | "en" = "th"): string => { const v = MSG[lang][`portal.${key}`]; ok(typeof v === "string" && v.trim(), `ไม่มีข้อความ portal.${key} (${lang})`); return v; };
/** ส่วนคงที่ที่ยาวที่สุดของข้อความ (ตัดตัวแปร/ICU) */
const lit = (s: string): string => s.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, "\u0000").split("\u0000").map((x) => x.trim()).sort((a, b) => b.length - a.length)[0] ?? "";
const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

// ═══════════════ ไฟล์ของใบ ═══════════════
const UI = "src/app/agent/_ui";
const PAGE = "src/app/agent/[shop]/page.tsx";
const NEW_UI = [`${UI}/portal-desk.tsx`, `${UI}/portal-desk-table.tsx`, `${UI}/portal-desk-tools.tsx`, `${UI}/portal-desk-href.ts`];
const TOUCHED_UI = [...NEW_UI, `${UI}/portal-nav.tsx`, `${UI}/portal-home.tsx`, PAGE];
const KEYS = [
  "nav.statements", "nav.links", "nav.team", "nav.agentOf",
  "desk.titleYear", "desk.newBooking", "desk.sales", "desk.inclLinks", "desk.salesSub", "desk.comm", "desk.commNetted", "desk.commTravelled", "desk.commAwaiting", "desk.owe", "desk.dueIn", "desk.duePast", "desk.overdue",
  "desk.openCount", "desk.incomplete", "desk.pay", "desk.statements", "desk.credit", "desk.used", "desk.term", "desk.canBook", "desk.canBookSub", "desk.payNowWait", "desk.payNowSub", "desk.payNowSeeHeld", "desk.method",
  "desk.payFirst", "desk.payFirstSub", "desk.walletDue", "desk.walletDueSub", "desk.noStatement", "desk.ledgerUnbilled", "desk.pastStatements", "desk.stCard", "desk.stCardSub1", "desk.stCardSubN", "desk.stSales",
  "desk.stCancelled", "desk.stPaid", "desk.stTotal", "desk.stMoreLines", "desk.stDueAll", "desk.viewStatement", "desk.link", "desk.linkSub", "desk.linkMine", "desk.linkGo", "desk.quota", "desk.quotaDays", "desk.quotaUsed",
  "desk.quotaLeft", "desk.quotaFull", "desk.quotaReturned", "desk.quotaFoot", "desk.quotaNone", "desk.quotaGo", "desk.overdueBar",
  "tbl.title", "tbl.export", "tbl.exporting", "tbl.truncatedTitle", "tbl.rateSub", "tbl.exportFail", "tbl.col.booking", "tbl.col.trip", "tbl.col.lead", "tbl.col.seller", "tbl.col.collect", "tbl.col.remit", "tbl.col.earn",
  "tbl.col.status", "tbl.ref", "tbl.noName", "tbl.seeShop", "tbl.noCode", "tbl.seats", "tbl.pax", "tbl.expires", "tbl.depCancelled", "tbl.pending", "tbl.whtNote", "tbl.netNote", "tbl.perPage", "tbl.allShown", "tbl.first",
  "tbl.next", "tbl.fail", "tbl.failSub", "tbl.rangeOver",
  "home.commLink", "home.commAwaiting", "home.ledgerNoSt",
];

let pool = null as pg.Pool | null;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => { if (!pool) pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 }); return (await pool.query<T>(sql, p)).rows; };

let exitCode = 1;
let fx = null as PortalFixture | null, fxErr = "", stNote = "";
let browser = null as Rec | null; let proxy = null as Server | null;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี — H/B = SKIP)"} =====`);

  // ═══════════════ C. ซอร์ส/ข้อความ ═══════════════
  section("C", "ซอร์ส · ข้อความ · ขอบเขตไฟล์");
  await st("C-1", "[code] โครง: หน้า /agent/[shop] = agentPage + metadata + requireAgentShop · เรียก portalDesk/portalTable/portalLogo ผ่าน withAgentToken(req, (t) => …) · ไม่เรียก portalHome แล้ว (มือถือป้อนจาก desk · Q-1) · ส่งออก = client component (fetch + blob + x-export-truncated + retry-after + ปิดเมื่อไม่มีแถว · Q-10 Q-11)", () => {
    eq(TOUCHED_UI.filter((f) => !existsSync(join(ROOT, f))), [], "ไฟล์ขาด");
    const p = strip(read(PAGE));
    ok(/export\s+default\s+agentPage\(/.test(p) && /export const metadata/.test(p) && /requireAgentShop\(slug\)/.test(p), "โครงหน้า");
    for (const fn of ["portalDesk", "portalTable", "portalLogo"]) ok(new RegExp(`withAgentToken\\(req, \\(t\\) => ${fn}\\(t, `).test(p), `ไม่เรียก ${fn} ผ่าน withAgentToken`);
    ok(!/\bportalHome\(/.test(p), "หน้ายังเรียก portalHome");
    const tools = read(`${UI}/portal-desk-tools.tsx`);
    ok(/^"use client";/.test(tools) && /fetch\(`\/agent\/\$\{p\.shop\}\/bookings\/export\?/.test(tools) && /\.blob\(\)/.test(tools) && /x-export-truncated/.test(tools) && /retry-after/.test(tools) && /res\.status === 429/.test(tools), "ส่งออก fetch/blob/header");
    ok(/disabled=\{exportOff\}/.test(tools) && /!p\.canExport/.test(tools) && /canExport=\{!!counts && counts\.ALL > 0\}/.test(p), "ปิดปุ่มเมื่อ counts.ALL = 0");
    ok(/lang: locale === "en" \? "en" : "th"/.test(tools) && !/cursor|[?&]c=/.test(tools.slice(tools.indexOf("runExport"), tools.indexOf("const okDates"))), "ส่งออกใช้ตัวกรองเดียวกับตาราง (ไม่มี cursor) + lang ตามจอ");
  });
  await st("C-2", "[code] จอไม่คำนวณเงิน: grep [+-*/]\\s*\\w*Satang ใน src/app/agent = 0 (+ แบบเข้ม ชื่อวัตถุนำหน้า / .reduce / += บนเงิน) · ตัวควบคุม regex", () => {
    const files = [...walk("src/app/agent"), ...walk("src/components/agent")].filter((f) => /\.tsx?$/.test(f));
    const bad: string[] = [];
    for (const f of files) {
      const s = strip(read(f));
      for (const m of s.matchAll(/[+\-*/]\s*\w*Satang\b/g)) bad.push(`${f}: ${m[0]}`);
      for (const m of s.matchAll(/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/g)) bad.push(`${f}: ${m[0]}`);
      for (const m of s.matchAll(/(?:\+=|-=)\s*[\w.]*Satang|\.reduce\([^)]*Satang/g)) bad.push(`${f}: ${m[0]}`);
    }
    eq(bad, [], "คำนวณเงินในจอ");
    let raw = 0; try { raw = execFileSync("bash", ["-c", `grep -rnE '[-+*/]\\s*\\w*Satang' src/app/agent | wc -l`], { cwd: ROOT }).toString().trim() as unknown as number; } catch { raw = -1; }
    eq(Number(raw), 0, "grep ของใบ");
    ok(/[+\-*/]\s*\w*Satang\b/.test("x = remitSatang - commissionSatang") && !/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/.test("num2(m.remitSatang)"), "ตัวควบคุม regex");
  });
  await st("C-3", "[code] ความปลอดภัยจอ: withAgentToken รูปเดียว (req, (t) => fn(t…)) ทุกจุดใต้ src/app/agent · ไม่มีลิงก์ /app · ไม่มี URL ภายนอก · ไม่มี id ภายในในไฟล์ใหม่ · ไม่มีชื่อแพลตฟอร์ม (shark/host) ในไฟล์ใหม่และข้อความ portal", async () => {
    const bad: string[] = [];
    for (const f of walk("src/app/agent").filter((x) => /\.tsx?$/.test(x))) {
      const s = strip(read(f));
      for (const m of s.matchAll(/withAgentToken\(([^\n]{0,60})/g)) if (!/^req, \(t\) => \w+\(t\b/.test(m[1] ?? "")) bad.push(`${f}: withAgentToken(${(m[1] ?? "").slice(0, 40)}`);
      if (/["'`]\/app(\/|["'`])/.test(s)) bad.push(`${f}: ลิงก์ /app`);
      if (/["'`(]\s*(https?:)?\/\/[a-z0-9]/i.test(s)) bad.push(`${f}: URL ภายนอก`);
    }
    for (const f of TOUCHED_UI) { const s = strip(read(f)); if (/agentUserId|identityId|tenantId|agentAccountId|memberId/.test(s)) bad.push(`${f}: id ภายใน`); if (/shark/i.test(s)) bad.push(`${f}: ชื่อแพลตฟอร์ม`); }
    const pk = (o: Record<string, string>) => Object.keys(o).filter((k) => k.startsWith("portal."));
    let host = "";
    try { host = new URL(String(R(R(await import("@/lib/env" as string)).env).APP_URL)).hostname; } catch { /* */ }
    for (const k of pk(MSG.th)) for (const L of ["th", "en"] as const) { const v = MSG[L][k] ?? ""; if (/shark/i.test(v) || (host && host !== "localhost" && v.includes(host))) bad.push(`${L}.${k}: ชื่อแพลตฟอร์ม`); }
    eq(bad, [], "ผิด");
  });
  await st("C-4", "[code] ไม่มีข้อความไทยตรงในโค้ดจอที่แตะ (ทุกคำผ่าน messages) — ตัดคอมเมนต์ก่อน", () => {
    const bad: string[] = [];
    for (const f of TOUCHED_UI) { const s = strip(read(f)).replace(/^\s*\/\/.*$/gm, ""); const m = s.match(/[\u0E00-\u0E7F]+/g); if (m) bad.push(`${f}: ${m.slice(0, 3).join(" ")}`); }
    eq(bad, [], "ข้อความไทยในโค้ด");
  });
  await st("C-5", `[code] ข้อความ th/en: ${KEYS.length} คีย์ของสเปก §5 (nav/desk/tbl/home) ครบไม่ว่าง · ทุกคีย์ portal.* คู่ th/en ตัวแปรตรง · home.commLink มี {amount} (Q-16) · ทุก t("…") คงที่ในไฟล์ที่แตะมีคีย์จริง · ปลายทางแปรผัน (bk.f.* bk.empty.* al.k.*) ครบ`, () => {
    const miss = KEYS.filter((k) => !MSG.th[`portal.${k}`]?.trim() || !MSG.en[`portal.${k}`]?.trim()); eq(miss, [], "คีย์ขาด");
    const pk = (o: Record<string, string>) => Object.keys(o).filter((k) => k.startsWith("portal."));
    eq([pk(MSG.th).filter((k) => !(k in MSG.en)), pk(MSG.en).filter((k) => !(k in MSG.th))], [[], []], "คีย์ไม่คู่");
    const ph = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
    eq(pk(MSG.th).filter((k) => !isDeepStrictEqual(ph(MSG.th[k]), ph(MSG.en[k]))), [], "ตัวแปรไม่ตรง");
    ok(/\{amount\}/.test(T("home.commLink")) && /ร้านยังไม่บันทึกการจ่าย/.test(T("home.commLink")), "home.commLink (Q-16)");
    const bad: string[] = [];
    for (const f of TOUCHED_UI.filter((x) => x.endsWith(".tsx"))) {
      const s = strip(read(f));
      const nss = [...s.matchAll(/(?:useTranslations|getTranslations)\(\s*"([\w.]+)"\s*\)/g)].map((m) => m[1]);
      for (const m of s.matchAll(/\b(?:t|tr)\(\s*"([\w.]+)"/g)) if (!nss.some((ns) => `${ns}.${m[1]}`.replace(/^agent\./, "") in MSG.th)) bad.push(`${f}: ${m[1]}`);
    }
    eq(bad, [], "t() ไม่มีคีย์");
    const dyn = [...["ALL", "HOLD", "NAMES_MISSING", "ACTIVE", "CANCELLED"].flatMap((f) => [`portal.bk.f.${f}`, `portal.bk.empty.${f}`]), "portal.bk.empty.q",
      ...["DEPARTURE_CANCELLED", "BOOKING_CANCELLED_BY_SHOP", "HOLD_EXPIRING", "NAMES_MISSING", "REQUEST_DECIDED", "OTHER"].map((k) => `portal.al.k.${k}`), ...["OWNER", "ADMIN", "SALES", "ACCOUNTING"].map((r) => `roles.${r}`)];
    eq(dyn.filter((k) => !MSG.th[k] || !MSG.en[k]), [], "ปลายทางคีย์แปรผัน");
  });
  await st("C-6", `[code] ขอบเขตไฟล์ (เทียบ ${BASE_SHA}): ไม่แตะ src/lib/** · prisma/** · route ส่งออก · statements/** · portal-statements*/portal-pay*/portal-booking.tsx · .env* · qc-*.mts เดิม`, () => {
    let names: string[] = [];
    try { names = execFileSync("git", ["diff", "--name-only", BASE_SHA], { cwd: ROOT }).toString().split("\n").filter(Boolean); names = names.concat(execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: ROOT }).toString().split("\n").filter(Boolean)); } catch (e) { throw new AssertFail(`git: ${errMsg(e)}`); }
    const bad = names.filter((f) => /^src\/lib\//.test(f) || /^prisma\//.test(f) || /bookings\/export\/route\.ts$/.test(f) || /\/statements\//.test(f) || /portal-(statements|pay)[^/]*$|portal-booking\.tsx$/.test(f) || /(^|\/)\.env/.test(f) || (/^scripts\/qc-.*\.mts$/.test(f) && f !== "scripts/qc-trips-a2.3b1.mts"));
    eq(bad, [], "แตะไฟล์ต้องห้าม");
  });
  await st("C-7", "[code] CSS: คลาส 05b ต่อท้าย agent.css (dtop dk4 dcols tsec xt pgr sbar…) · ซ่อน .agtop/.tabs/.mh ที่ ≥ 1024 เฉพาะหน้าที่มี .dtop (:has) — หน้าพอร์ทัลอื่นไม่เสียหัว/แถบล่าง · กฎเดิมของมือถือยังอยู่ (.tabs ยึดล่าง · เป้ากด 44 px)", () => {
    const css = read("src/components/agent/agent.css");
    for (const c of [".agp .dtop{", ".agp .dk4{", ".agp .dcols{", ".agp .tsec{", ".agp table.xt{", ".agp .pgr{", ".agp .whm{", ".agp .dk-only{display:none}", ".agp .dal{"]) ok(css.includes(c), `ไม่มี ${c}`);
    ok(/\.agp:has\(\.dtop\) \.agtop,\.agp:has\(\.dtop\) \.tabs\{display:none\}/.test(css) && !/\.agp \.agtop,\.agp \.tabs\{display:none\}/.test(css) && !/^\s*\.agp \.mh\{display:none\}/m.test(css), "ซ่อนหัว/แถบล่างแบบไม่ผูก .dtop");
    ok(/\.agp \.tabs \{ position: fixed;[^}]*bottom: 0/.test(css) && /\.agp \.mh \.bk \{ width: 44px; height: 44px/.test(css), "กฎมือถือเดิม");
    ok(!/\.paper\{/.test(css), "คลาสพรีวิวกระดาษหลุดเข้า css จริง");
  });

  // ═══════════════ ฟิกซ์เจอร์ + HTTP ═══════════════
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const MONEY = R(await import("@/lib/ui/money" as string));
  const fb = MONEY.formatBaht as (s: number, o?: { decimals?: boolean }) => string;
  /** รูปเดียวกับ baht() ของจอ (มีเศษ ⇒ 2 ตำแหน่ง) */
  const B = (v: unknown) => fb(num(v), { decimals: num(v) % 100 !== 0 });
  /** รูปเดียวกับ num2() ของตาราง */
  const N2 = (v: unknown) => fb(num(v), { decimals: true }).replace("฿", "");
  if (BASE_URL) {
    try {
      fx = await buildPortalFixture();
      // ใบแจ้งยอด 1 ใบ (ร้านสร้าง/ออกจริงผ่านบริการ · งวดครึ่งเดือนปัจจุบัน · now = หลังสิ้นงวด) — ไม่ได้ ⇒ จดไว้ (ฉากใบเปิดตรวจไม่ได้ในรอบนี้)
      try {
        const AG = R(await import("@/lib/modules/agency" as string));
        const owner = String((await q<{ u: string }>(`SELECT "userId" AS u FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [fx.tA]))[0]?.u ?? "");
        const d = new Date(Date.now() + 7 * 3_600_000); const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, half = d.getUTCDate() <= 15 ? 1 : 2;
        const periodKey = `S:${y}-${String(mo).padStart(2, "0")}:${half}`;
        const after = new Date(half === 1 ? Date.UTC(y, mo - 1, 16, 3) : Date.UTC(y, mo, 1, 3));
        const ctx = { tenantId: fx.tA, actorUserId: owner };
        const g = R(await (AG.generateAgentStatement as AnyFn)(ctx, { agentAccountId: fx.acc.A, periodKey }, { now: after }));
        if (g.ok !== true || !g.statementId) throw new Error(`generate ${fmt(g)}`);
        const ver = num((await q<Rec>(`SELECT version FROM "AgentStatement" WHERE id = $1`, [g.statementId]))[0]?.version);
        const is = R(await (AG.issueAgentStatement as AnyFn)(ctx, { statementId: String(g.statementId), expectedVersion: ver }, { now: after }));
        if (is.ok !== true) throw new Error(`issue ${fmt(is)}`);
      } catch (e) { stNote = errMsg(e); console.log(`  ⚠️ ออกใบแจ้งยอดไม่ได้ (ฉากใบเปิดข้าม): ${stNote}`); }
    } catch (e) { fxErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${fxErr}`); }
  }
  const need = (): PortalFixture => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); ok(fx && !fxErr, `ไม่มีฟิกซ์เจอร์ (${fxErr})`); return fx as PortalFixture; };
  const HTTP_ORIGIN = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).origin : fx?.appOrigin ?? "");
  const HTTP_HOST = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).host : fx?.appHost ?? "");
  const page = async (path: string, tag = "own", locale = "th"): Promise<{ status: number; body: string }> => {
    const f = need(); const b = new URL(BASE_URL);
    const headers: Record<string, string> = { host: HTTP_HOST(), "user-agent": "Mozilla/5.0 qc-a23b1", "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}`, cookie: `${f.cookieName}=${f.tok[tag]}; LOCALE=${locale}` };
    return await new Promise((resolve, reject) => {
      const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method: "GET", headers, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8") })); });
      rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout"))); rq.end();
    });
  };
  const page200 = async (path: string, tag = "own", locale = "th") => { const r = await page(path, tag, locale); ok(r.status === 200, `${path} (${tag}): HTTP ${r.status}`); return r.body; };
  const svc = async (fn: string, tag: string, input: Rec) => R(await (AU[fn] as AnyFn)(fx!.tok[tag], { shopSlug: fx!.SA, ...input }));
  const P = (rest = "") => `/agent/${fx!.SA}${rest}`;
  /** ส่วนจอใหญ่ / ส่วนมือถือ ของหน้าสรุป */
  const dkOf = (html: string) => { const i = html.indexOf('class="pg wd dk-only"'); ok(i > 0, "ไม่มีส่วน .dk-only"); const j = html.indexOf('<nav class="tabs"', i); return html.slice(i, j > i ? j : undefined); };
  const mbOf = (html: string) => { const i = html.indexOf('class="pg pp mb-only"'); ok(i > 0, "ไม่มีส่วน .mb-only"); const j = html.indexOf('class="pg wd dk-only"', i); return html.slice(i, j > i ? j : undefined); };
  const topOf = (html: string) => { const i = html.indexOf('<header class="dtop"'); ok(i >= 0, "ไม่มี .dtop"); return html.slice(i, html.indexOf("</header>", i)); };
  /** เมนูของหัวจอ = ป้ายทั้งองค์ประกอบ (">จอง</" — ไม่ใช่ substring ของ "การจอง") */
  const navHas = (top: string, key: string) => top.includes(`>${T(key)}</`);
  const kpiOf = (dk: string) => dk.slice(dk.indexOf('class="dk4'), dk.indexOf('class="dcols"'));

  section("H", "หน้าสรุปจริง (SSR) ต่อบทบาท / วิธีจ่าย / ตาราง");
  await st("H-1", "[http] OWNER เครดิต (05ก-1 · 05ง-1): KPI 4 = portalDesk (ยอดขาย · คอมฯ หักแล้ว/เดินทางแล้ว/รอเดินทาง · วงเงินเหลือ/ใช้/วงเงิน/เทอม · หลอด = usedBp) · การ์ดใบ (ถ้ามีใบเปิด) = statement · คอมฯ ลิงก์ = linkSatang · โควตา = quota · เมนู 6 (ใบแจ้งยอดเปิดแล้ว b2 → /statements · ทีมงาน /agent/me/team · ORACLE-EDIT ผู้คุม 19 ธ.ค.) · + จองใหม่", async () => {
    need(); const d = await svc("portalDesk", "own", {}); ok(d.ok === true, `portalDesk ${fmt(d)}`);
    const html = await page200(P()); const dk = dkOf(html), kpi = text(kpiOf(dk)), tx = text(dk), m = R(d.money), c = R(d.commission), s = R(d.sales);
    for (const v of [s.saleSatang, c.nettedSatang, c.travelledSatang, c.awaitingSatang, m.creditLeftSatang]) ok(kpi.includes(B(v)), `KPI ไม่มี ${B(v)}`);
    ok(kpi.includes(B(m.usedSatang)) && kpi.includes(B(m.creditLimitSatang)) && kpi.includes(lit(T("desk.used"))), "ใช้ X จาก Y");
    if (typeof m.termDays === "number") ok(kpi.includes(T("desk.term").replace("{n}", String(m.termDays))), "เทอม");
    if (typeof m.usedBp === "number") ok(new RegExp(`<meter[^>]*max="10000"[^>]*value="${m.usedBp}"`).test(dk), `หลอด value=${m.usedBp}`);
    ok(tx.includes(T("desk.linkSub")) && tx.includes(B(c.linkSatang)), "คอมฯ ลิงก์");
    for (const qr of A(d.quota)) ok(tx.includes(T("desk.quotaUsed").replace("{taken}", String(qr.taken)).replace("{qty}", String(qr.qty))), `โควตา ${fmt(qr)}`);
    if (!A(d.quota).length) ok(tx.includes(lit(T("desk.quotaNone"))), "โควตาว่าง");
    const stt = d.statement ? R(d.statement) : null;
    if (stt) {
      for (const v of [stt.outstandingTotalSatang]) ok(kpi.includes(B(v)), `ยอดต้องส่ง ${B(v)}`);
      ok(tx.includes(String(stt.code)) && tx.includes(N2(R(stt.lines).salesSatang)) && tx.includes(N2(R(stt.lines).totalSatang)), "การ์ดใบแจ้งยอด");
      ok(kpi.includes(T("desk.openCount").replace("{n}", String(stt.openCount))), "N ใบค้าง");
    } else ok(kpi.includes(T("desk.noStatement")) && kpi.includes(B(m.balanceSatang)), `ไม่มีใบเปิด (05ก-6) · ${stNote}`);
    const top = topOf(html), tt = text(top);
    eq(["home", "book", "bookings", "statements", "links", "team"].map((k) => tt.includes(T(`nav.${k}`))), [true, true, true, true, true, true], "เมนู 6");
    ok(/href="\/agent\/me\/team"/.test(top) && top.includes(`href="/agent/${fx!.SA}/statements"`) && !/aria-disabled/.test(top), "ทีมงาน/ใบแจ้งยอดเปิด (ORACLE-EDIT b2)");
    ok(tt.includes(String(R(d.head).agentName)) && tt.includes(T("nav.agentOf").replace("{shop}", String(R(d.head).shopName))), "ชื่อเอเจนซี่/ร้าน = head");
    ok(text(dk).includes(T("desk.newBooking")), "+ จองใหม่");
  });
  await st("H-2", "[http] SALES (05ก-2 · 05ง-2 · Q-4): KPI 3 (dk4 k3) ยอดของตัวเอง + 'จองต่อได้อีก' = creditLeftSatang · ไม่มีการ์ดยอดต้องส่ง/วงเงิน/ใบแจ้งยอด (desk คืน null — จอไม่เดา/ไม่แสดง 0) · เมนู 4 (ไม่มีใบแจ้งยอด/ทีมงาน) · ตารางไม่มีคอลัมน์ผู้ขาย", async () => {
    need(); const d = await svc("portalDesk", "sal", {}); ok(d.ok === true, `desk ${fmt(d)}`);
    const m = R(d.money); eq([m.creditLimitSatang, m.balanceSatang, m.usedBp, m.termDays, d.statement ?? null], [null, null, null, null, null], "บริการ SALES (M1)");
    const html = await page200(P(), "sal"); const dk = dkOf(html), kpi = text(kpiOf(dk));
    ok(/class="dk4 k3"/.test(dk) && kpi.includes(T("desk.canBook")) && kpi.includes(B(m.creditLeftSatang)) && kpi.includes(B(R(d.sales).saleSatang)) && kpi.includes(T("desk.mineOnly")), "KPI 3");
    ok(![T("desk.owe"), T("desk.credit"), T("desk.stCard")].some((x) => text(dk).includes(x)) && !/<meter/.test(dk), "การ์ดเงินระดับบัญชี");
    const top = topOf(html); eq([navHas(top, "nav.statements"), navHas(top, "nav.team"), navHas(top, "nav.book"), navHas(top, "nav.bookings")], [false, false, true, true], "เมนู SALES");
    ok(!dk.includes(`<th>${T("tbl.col.seller")}</th>`), "คอลัมน์ผู้ขาย");
  });
  await st("H-3", "[http] ACCOUNTING (05ก-3 · 05ง-3 · Q-5): ไม่มี '+ จองใหม่' · เมนูไม่มี 'จอง'/'ทีมงาน' แต่มีใบแจ้งยอด · ไม่มีแจ้งเตือน/ต้องทำ (desk null) · KPI 4 เงินครบ · ตารางมีผู้ขาย", async () => {
    need(); const d = await svc("portalDesk", "acct", {}); ok(d.ok === true && d.alerts === null && d.todo === null, `desk ${fmt(d)}`);
    const html = await page200(P(), "acct"); const dk = dkOf(html), top = topOf(html);
    eq([text(dk).includes(T("desk.newBooking")), navHas(top, "nav.book"), navHas(top, "nav.team"), navHas(top, "nav.statements"), navHas(top, "nav.bookings")], [false, false, false, true, true], "ปุ่ม/เมนู");
    ok(!/class="dal"/.test(dk) && !/id="todo"/.test(dk) && /class="dk4"/.test(dk) && text(kpiOf(dk)).includes(B(R(d.money).creditLeftSatang)), "ข้าง/KPI");
    ok(dk.includes(`<th>${T("tbl.col.seller")}</th>`), "คอลัมน์ผู้ขาย");
  });
  await st("H-4", "[http] วิธีจ่าย: PAY_NOW (05ก-4) การ์ด 3 = payNowPending.remitSatang + 'ดูรายการที่ถือ' (?s=HOLD) · การ์ด 4 'จ่ายก่อนทุกการจอง' · WALLET (05ก-5) การ์ด 4 = creditLeftSatang ไม่มีหลอด · ไม่มีการ์ดใบแจ้งยอด", async () => {
    need();
    try {
      await setAgencyA("agency.money.paymentMethod", "PAY_NOW");
      const d = await svc("portalDesk", "own", {}); const pn = R(R(d.money).payNowPending);
      const kpi = text(kpiOf(dkOf(await page200(P()))));
      ok(kpi.includes(T("desk.payNowWait")) && kpi.includes(B(pn.remitSatang)) && kpi.includes(T("desk.payFirst")) && kpi.includes(lit(T("desk.payNowSeeHeld"))), `PAY_NOW ${fmt(d.money)}`);
      await setAgencyA("agency.money.paymentMethod", "WALLET");
      const w = await svc("portalDesk", "own", {}); const dk = dkOf(await page200(P())); const k2 = text(kpiOf(dk));
      ok(k2.includes(T("desk.wallet")) && k2.includes(B(R(w.money).creditLeftSatang)) && !/<meter/.test(kpiOf(dk)) && !text(dk).includes(T("desk.stCard")) && w.statement === null, `WALLET ${fmt(w.money)}`);
    } finally { await setAgencyA("agency.money.paymentMethod", "CREDIT"); }
  });
  await st("H-5", "[http] ตาราง (05ข-1): ชิป 5 ตัว + จำนวน = portalTable.counts · แถว (ลำดับรหัส) = items · ทุกแถวมีเงิน: เก็บลูกค้า/ส่งร้าน/ฉันได้ = money (2 ตำแหน่ง ไม่มี ฿) + * เมื่อ remitIncludesWht · money null ⇒ — · แถวถือที่ 'ยังไม่มีรหัสการจอง' ไม่มีเงิน · ผู้ขาย = seller · เชิงอรรถ", async () => {
    need(); const t = await svc("portalTable", "own", {}); ok(t.ok === true, `table ${fmt(t)}`);
    const dk = dkOf(await page200(P())); const sec = dk.slice(dk.indexOf('id="tbl"'), dk.indexOf('class="dside"'));
    const chips = [...sec.matchAll(/class="chip[^"]*"[^>]*>([^<]*)<b>(\d+)<\/b>/g)].map((m) => num(m[2]));
    const c = R(t.counts); eq(chips, ["ALL", "HOLD", "NAMES_MISSING", "ACTIVE", "CANCELLED"].map((k) => num(c[k])), "ชิป/จำนวน");
    const rows = sec.split("<tr").slice(2); const items = A(t.items); eq(rows.length, items.length, "จำนวนแถว");
    items.forEach((it, i) => {
      const r = rows[i] ?? "", rt = text(`<tr${r}`), m = it.money ? R(it.money) : null;
      if (it.code === null) { ok(rt.includes(T("tbl.noCode")) && !/\d,?\d*\.\d\d/.test(rt), `แถวถือที่ ${i}`); return; }
      ok(rt.includes(String(it.code)), `แถว ${i} รหัส ${String(it.code)}`);
      if (m) {
        if (m.collectSatang !== null) ok(rt.includes(N2(m.collectSatang)), `แถว ${it.code} เก็บลูกค้า`);
        if (m.remitSatang !== null) ok(rt.includes(N2(m.remitSatang)), `แถว ${it.code} ส่งร้าน`);
        if (m.earnSatang !== null) ok(rt.includes(N2(m.earnSatang)), `แถว ${it.code} ฉันได้`); else ok(rt.includes(T("tbl.seeShop")), `แถว ${it.code} NET ดูที่ร้าน`);
        eq(/class="whm"/.test(r), m.remitIncludesWht === true, `แถว ${it.code} เครื่องหมาย *`);
      } else ok(!/\d\.\d\d/.test(rt.replace(String(it.code), "")), `แถว ${it.code} ไม่มีเงินต้องเป็น —`);
      if (it.seller) ok(rt.includes(String(it.seller)), `แถว ${it.code} ผู้ขาย`);
      if (it.depCancelled) ok(rt.includes(T("tbl.depCancelled")), `แถว ${it.code} ร้านยกเลิกรอบ`);
    });
    if (items.some((x) => R(x.money).remitIncludesWht === true)) ok(text(sec).includes(T("tbl.whtNote")), "เชิงอรรถ *");
    ok(text(sec).includes(num(c.ALL) <= 20 && !t.nextCursor ? T("tbl.allShown").replace("{n}", String(c.ALL)) : T("tbl.perPage").replace("{n}", String(c.ALL))), "ตัวแบ่งหน้า");
  });
  await st("H-6", "[http] ตาราง: ชิป ?s=HOLD และค้นหา ?q=<รหัส> = portalTable เดียวกัน (รหัสในหน้า) · counts ไม่ขึ้นกับชิป (M8) · cursor ผิดรูป ⇒ กล่อง 'โหลดรายการการจองไม่สำเร็จ' + ลองอีกครั้ง (05ข-7) ส่วนอื่นยังแสดง · ?c=<nextCursor> ถ้ามี", async () => {
    need();
    const codes = (h: string) => [...new Set([...h.matchAll(/\b(TR-\d{4}-\d{4})\b/g)].map((m) => m[1]))].sort();
    const secOf = (h: string) => { const dk = dkOf(h); return dk.slice(dk.indexOf('id="tbl"'), dk.indexOf('class="dside"')); };
    const th = await svc("portalTable", "own", { status: "HOLD" }); const all = await svc("portalTable", "own", {});
    eq(codes(secOf(await page200(P("?s=HOLD")))), A(th.items).map((x) => String(x.code ?? "")).filter(Boolean).sort(), "ชิปถือที่");
    eq(th.counts, all.counts, "counts ไม่ขึ้นกับชิป");
    const one = A(all.items).find((x) => x.code); ok(one, "ไม่มีการจองในฟิกซ์เจอร์");
    const tq = await svc("portalTable", "own", { q: String(one.code) });
    const hq = secOf(await page200(P(`?q=${encodeURIComponent(String(one.code))}`)));
    eq(codes(hq), A(tq.items).map((x) => String(x.code)).sort(), "ค้นหา"); ok(text(hq).includes(T("bk.results").replace("{q}", String(one.code))), "บรรทัดผลค้นหา");
    const bad = await page200(P("?c=zzzz")); const sb = secOf(bad);
    ok(text(sb).includes(T("tbl.fail")) && text(sb).includes(T("load.retry")) && text(kpiOf(dkOf(bad))).includes(T("desk.sales")), "ตารางล้มไม่ล้มทั้งหน้า");
    if (all.nextCursor) eq(codes(secOf(await page200(P(`?c=${encodeURIComponent(String(all.nextCursor))}`)))), A((await svc("portalTable", "own", { cursor: all.nextCursor })).items).map((x) => String(x.code ?? "")).filter(Boolean).sort(), "หน้าถัดไป");
  });
  await st("H-7", "[http] ช่วงวัน: เกิน 92 วัน ⇒ ข้อความ 'ตอนนี้ N วัน' + ใช้ช่วงค่าเริ่ม (ไม่ล้มทั้งหน้า) · ช่วงที่ไม่มีการจอง ⇒ ว่าง (bk.empty.ALL) + 'เปลี่ยนช่วง' + ปุ่มส่งออกปิด (Q-11)", async () => {
    need();
    const over = dkOf(await page200(P("?from=2026-01-01&to=2026-06-01"))); ok(text(over).includes(T("tbl.rangeOver").replace("{n}", "151")), "ข้อความเกินช่วง");
    const emp = dkOf(await page200(P("?from=2031-01-01&to=2031-01-31")));
    ok(text(emp).includes(T("bk.empty.ALL")) && text(emp).includes(T("bk.change")) && /<button[^>]*class="btn exb"[^>]*disabled/.test(emp), "ว่าง + ส่งออกปิด");
  });
  await st("H-8", "[http] มือถือยังเป็นโครงเดิม (< 1024): .agtop + แถบล่าง 4 ปุ่ม · ส่วน .mb-only มาก่อน .dk-only และมี section.mcd แรก = การ์ดเงิน · คอมฯ 'รอเดินทาง' + ลิงก์ 'ที่จะได้รับ' (Q-16) · ปุ่มจ่ายเป็นลิงก์ /statements/pay เมื่อมีใบเปิด (ORACLE-EDIT b2) · การ์ดโควตา · แถว .al ≤ 3 ทั้งหน้า (จอใหญ่ใช้ .dal)", async () => {
    need(); const d = await svc("portalDesk", "own", {});
    const html = await page200(P()); const mb = mbOf(html);
    ok(/<header class="agtop"/.test(html) && /<nav class="tabs"/.test(html) && html.indexOf("mb-only") < html.indexOf("dk-only"), "โครง");
    ok(text(mb).includes(T("home.commAwaiting")) && text(mb).includes(T("home.commLink").replace("{amount}", B(R(d.commission).linkSatang))), "คอมฯ มือถือ");
    ok((d.statement ? new RegExp(`<a class="inbtn" href="/agent/${fx!.SA}/statements/pay"`).test(mb) : !/statements\/pay/.test(mb)) && !/class="inbtn off"/.test(mb) && text(mb).includes(T("desk.quota")), "ปุ่มจ่าย (ลิงก์เมื่อมีใบเปิด)/โควตา");
    const als = (html.match(/class="[^"]*\bal\b[^"]*"/g) ?? []).length; ok(als <= 3, `.al ${als} แถว`);
  });

  // ═══════════════ B. เบราว์เซอร์ ═══════════════
  section("B", "เบราว์เซอร์ (puppeteer-core · 390/1024/1440 · ส่งออกจริง)");
  const PROXY_PORT = 3298;
  type PPage = Rec & { goto: (u: string, o?: unknown) => Promise<unknown>; evaluate: (f: string) => Promise<unknown>; waitForSelector: (s: string, o?: unknown) => Promise<unknown>; screenshot: (o: unknown) => Promise<unknown>; close: () => Promise<void>; setViewport: (v: unknown) => Promise<void>; setCookie: (...c: unknown[]) => Promise<void>; click: (s: string) => Promise<void>; setRequestInterception: (b: boolean) => Promise<void>; on: (e: string, f: (r: Rec) => void) => void; createCDPSession: () => Promise<Rec> };
  const open = async (tag: string, width: number, locale = "th"): Promise<PPage> => {
    const f = need();
    if (!browser) {
      const b = new URL(BASE_URL);
      proxy = createServer((ri, ro) => {
        const h: Record<string, unknown> = { ...ri.headers, host: HTTP_HOST(), "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}` };
        delete h["accept-encoding"]; if (h.origin) h.origin = HTTP_ORIGIN();
        const o = httpRequest({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => { ro.writeHead(rs.statusCode ?? 502, rs.headers); rs.pipe(ro); });
        o.on("error", () => { ro.writeHead(502); ro.end(); }); ri.pipe(o);
      });
      await new Promise<void>((r) => proxy!.listen(PROXY_PORT, "127.0.0.1", r));
      const pp = R(R(await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)).default);
      browser = R(await (pp.launch as AnyFn)({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-a23b1-${process.pid}`] }));
    }
    const p = (await (browser.newPage as () => Promise<unknown>)()) as PPage;
    await p.setViewport({ width, height: 900 });
    const url = `http://127.0.0.1:${PROXY_PORT}`;
    await p.setCookie({ name: "LOCALE", value: locale, url }, { name: f.cookieName, value: f.tok[tag], url });
    return p;
  };
  const go = (p: PPage, path: string) => p.goto(`http://127.0.0.1:${PROXY_PORT}${path}`, { waitUntil: "networkidle0", timeout: 120_000 });
  const disp = (p: PPage, sel: string) => p.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? getComputedStyle(e).display : "missing"; })()`);

  await st("B-1", "[browser] ส่งออก CSV จริง (1440 · เจ้าของ): กดปุ่ม ⇒ ไฟล์ที่เบราว์เซอร์ดาวน์โหลด = bookings-<from>-<to>.csv · 3 ไบต์แรก EF BB BF · parseCsv ได้ · หัว = คอลัมน์ th · จำนวนแถว = portalExport.rows (ตัวกรองเดียวกับตาราง) · ไม่มีแถบถูกตัด", async () => {
    need(); const t = await svc("portalTable", "own", {}); const range = R(t.range);
    const ex = await svc("portalExport", "own", { from: range.from, to: range.to, lang: "th" }); ok(ex.ok === true, `portalExport ${fmt(ex)}`);
    const dir = `/root/snap/chromium/common/a23b1-dl-${process.pid}`; // chromium ของเครื่องเป็น snap: /tmp ของมันแยกจากเครื่อง ⇒ ที่ดาวน์โหลดต้องอยู่ในพื้นที่ที่ snap เขียนได้ rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    const p = await open("own", 1440);
    try {
      // ตั้งที่ดาวน์โหลดระดับเบราว์เซอร์ (CDP ของเบราว์เซอร์ · ไม่ใช่ของหน้า) + จดคำตอบของ route ไว้วินิจฉัย
      const bcdp = R(await ((R(browser).target as () => Rec).call(browser).createCDPSession as () => Promise<unknown>)());
      await (bcdp.send as AnyFn)("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: dir, eventsEnabled: true });
      const seen: string[] = [];
      p.on("response", (rs) => { const u = String((rs.url as () => string)()); if (u.includes("/bookings/export")) seen.push(`${String((rs.status as () => number)())} ${u.slice(u.indexOf("/agent"))}`); });
      await go(p, P()); await p.click("button.exb");
      let file = ""; for (let i = 0; i < 60 && !file; i++) { await new Promise((r) => setTimeout(r, 500)); file = readdirSync(dir).find((x) => x.endsWith(".csv")) ?? ""; }
      ok(file, `ไม่มีไฟล์ดาวน์โหลด · route: ${seen.join(" | ") || "(ไม่ถูกเรียก)"} · ในไดเรกทอรี: ${readdirSync(dir).join(",") || "-"} · จอ: ${String(await p.evaluate("(document.querySelector('#tbl .errl, #tbl .sbar') || {}).innerText || ''")).slice(0, 120)}`);
      eq(file, String(ex.filename), "ชื่อไฟล์");
      const buf = readFileSync(join(dir, file)); eq([...buf.subarray(0, 3)], [0xef, 0xbb, 0xbf], "BOM");
      const CSV = R(await import("@/lib/core/csv" as string)); const tb = R((CSV.parseCsv as (s: string) => unknown)(buf.toString("utf8").replace(/^\uFEFF/, "")));
      const headers = (tb.headers ?? tb.header ?? A(tb.rows)[0]) as unknown; const rowsN = Array.isArray(tb.rows) ? tb.rows.length : NaN;
      ok(Array.isArray(headers) && headers.includes("รหัสการจอง"), `หัว ${fmt(headers)}`);
      eq(rowsN, num(ex.rows), "จำนวนแถว");
      ok(!(String(await p.evaluate("document.body.innerText")).includes(T("tbl.truncatedTitle"))), "แถบถูกตัดทั้งที่ไม่ถูกตัด");
    } finally { await p.close(); rmSync(dir, { recursive: true, force: true }); }
  });
  await st("B-2", "[browser] ส่งออก: header x-export-truncated: 1 ⇒ แถบ 'ถูกตัดที่ 2,000 แถว' (05ข-10) · 429 retry-after 600 ⇒ แถบ 'อีก 10 นาที' + ปุ่มปิด (05ข-11) · 403 ⇒ 'ส่งออกไม่สำเร็จ' — คำตอบของ route จำลองด้วย request interception (ไม่ต้องทำ 2,001 แถว/ถังเต็มจริง)", async () => {
    need(); const p = await open("own", 1440);
    try {
      let mode: "cut" | "429" | "403" = "cut";
      await p.setRequestInterception(true);
      p.on("request", (rq) => {
        const u = String((rq.url as () => string)());
        if (!u.includes("/bookings/export")) { void (rq.continue as () => Promise<void>)(); return; }
        const r = mode === "cut" ? { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="bookings-qc.csv"', "x-export-truncated": "1" }, body: "\uFEFFa,b\r\n" }
          : mode === "429" ? { status: 429, headers: { "retry-after": "600", "content-type": "application/json" }, body: '{"ok":false,"code":"RATE_LIMITED"}' }
          : { status: 403, headers: { "content-type": "application/json" }, body: '{"ok":false,"code":"FORBIDDEN"}' };
        void (rq.respond as (x: unknown) => Promise<void>)(r);
      });
      await go(p, P()); await p.click("button.exb"); await p.waitForSelector(".sbar.acc", { timeout: 20_000 });
      ok(String(await p.evaluate("document.querySelector('.sbar.acc').innerText")).includes(T("tbl.truncatedTitle")), "แถบถูกตัด");
      mode = "429"; await p.click("button.exb"); await p.waitForSelector(".sbar.dg", { timeout: 20_000 });
      ok(String(await p.evaluate("document.querySelector('#tbl .sbar.dg').innerText")).includes(T("tbl.rateSub").replace("{n}", "10")), "แถบ 429");
      ok(await p.evaluate("document.querySelector('button.exb').disabled") === true, "ปุ่มต้องปิดหลัง 429");
      await go(p, P()); mode = "403"; await p.click("button.exb"); await p.waitForSelector("#tbl .errl", { timeout: 20_000 });
      ok(String(await p.evaluate("document.querySelector('#tbl .errl').innerText")).includes(T("tbl.exportFail")), "403");
    } finally { await p.close(); }
  });
  await st("B-3", "[browser] ไม่มีเลื่อนแนวนอน (scrollWidth ≤ innerWidth) ที่ 390/1024/1440 × เจ้าของ/ฝ่ายขาย/ฝ่ายบัญชี (th) + เจ้าของ en + ฉากตาราง (ถือที่ · ค้นหา · ว่าง · ช่วงเกิน) — เก็บภาพลง --shots", async () => {
    need(); mkdirSync(SHOTS, { recursive: true }); const bad: string[] = [];
    const scenes: [string, string, string, string][] = [["own", "th", "desk", ""], ["sal", "th", "desk-sales", ""], ["acct", "th", "desk-acct", ""], ["own", "en", "desk-en", ""], ["own", "th", "table-hold", "?s=HOLD"], ["own", "th", "table-empty", "?from=2031-01-01&to=2031-01-31"], ["own", "th", "table-over", "?from=2026-01-01&to=2026-06-01"], ["own", "th", "year", "?period=YEAR"]];
    for (const w of [390, 1024, 1440]) {
      for (const [tag, lang, name, rest] of scenes) {
        const p = await open(tag, w, lang);
        try {
          await go(p, P(rest));
          const ov = Number(await p.evaluate("document.documentElement.scrollWidth - window.innerWidth")); if (ov > 0) bad.push(`${name}@${w}: ล้น ${ov}px`);
          await p.screenshot({ path: join(SHOTS, `${name}-${w}.png`), fullPage: true });
        } finally { await p.close(); }
      }
    }
    eq(bad, [], "เลื่อนแนวนอน");
  });
  await st("B-4", "[browser] หัวจอตามความกว้าง: 1440 ⇒ .dtop แสดง · .agtop/.tabs/.mb-only ซ่อน · .dk-only แสดง · 390 ⇒ กลับกัน · หน้า /bookings (ยังไม่มี .dtop) ที่ 1440 ยังเห็น .agtop + .tabs (ไม่เสียหัว · :has)", async () => {
    need();
    const p = await open("own", 1440);
    try {
      await go(p, P());
      eq([await disp(p, ".dtop"), await disp(p, ".agtop"), await disp(p, ".tabs"), await disp(p, ".mb-only"), await disp(p, ".dk-only")], ["flex", "none", "none", "none", "flex"], "1440 หน้าสรุป");
      await go(p, P("/bookings"));
      eq([await disp(p, ".agtop"), await disp(p, ".tabs")].map((x) => x !== "none" && x !== "missing"), [true, true], "1440 /bookings");
    } finally { await p.close(); }
    const m = await open("own", 390);
    try { await go(m, P()); eq([await disp(m, ".dtop"), await disp(m, ".dk-only"), await disp(m, ".mb-only")].map((x) => x !== "none"), [false, false, true], "390"); } finally { await m.close(); }
  });
  await st("B-5", "[browser] อังกฤษ (05b-b1-en · 1440): หัวคอลัมน์/การ์ดเป็นภาษาอังกฤษจาก messages en · ไม่มีป้ายไทยของ desk/tbl หลุด · ช่วงวันแบบ ค.ศ.", async () => {
    need(); const p = await open("own", 1440, "en");
    try {
      await go(p, P()); const tx = String(await p.evaluate("document.querySelector('.dk-only').innerText")) + String(await p.evaluate("document.querySelector('.dtop').innerText"));
      for (const k of ["tbl.col.collect", "tbl.col.remit", "tbl.col.earn", "desk.comm", "desk.credit", "nav.statements", "tbl.export"]) ok(tx.includes(T(k, "en")), `ไม่มี ${k} (en)`);
      for (const k of ["tbl.col.collect", "desk.comm", "tbl.export", "nav.statements"]) ok(!tx.includes(T(k, "th")), `ป้ายไทย ${k}`);
      ok(/\b20\d\d\b/.test(tx) && !/25\d\d/.test(tx.replace(/TR-\d{4}-\d{4}/g, "")), "ปี ค.ศ.");
    } finally { await p.close(); }
  });

  const fail = cks.filter((c) => c.res === "FAIL").length, pass = cks.filter((c) => c.res === "PASS").length, skip = cks.filter((c) => c.res === "SKIP").length;
  console.log(`\n===== ${LABEL}: ผ่าน ${pass} · พัง ${fail} · ข้าม ${skip} (รวม ${cks.length}) =====`);
  exitCode = fail ? 1 : 0;
} catch (e) {
  console.error(`🔴 ${LABEL}: ${errMsg(e)}`);
  exitCode = 1;
} finally {
  try { const b = browser as Rec | null; if (b) await (b.close as () => Promise<void>)(); } catch { /* */ }
  try { proxy?.close(); } catch { /* */ }
  if (fx) await dropPortalFixture();
  await pool?.end().catch(() => undefined);
  void DAY;
  process.exit(exitCode);
}
