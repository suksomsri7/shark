// QC — TRIPS A2.3 รอบ b2 · พอร์ทัลเอเจนซี่: ใบแจ้งยอด (รายการ · รายละเอียด · พิมพ์ A4) + แผงจ่ายยอดค้าง (QR รวม) + QR PAY_NOW ในรายละเอียดการจอง (ภาพ 05b-b2-*)
// ชุดตรวจของผู้สร้าง (ระดับเบาแต่มี QR จ่ายเงิน · ≤ 25 ข้อ) · ใบ ledger/trips-briefs/A2.3-current.md §3 · สเปก ledger/design-trips/05b-agent-desk.md
// กลุ่ม: C ซอร์ส/ข้อความ (ไม่ต้องมีเซิร์ฟเวอร์) · H หน้าจริง SSR (ต้องมี --base) · B เบราว์เซอร์ (puppeteer-core · ไม่ล้นแนวนอน · ไม่มี pageerror · กันโอนซ้ำข้าม F5 · พิมพ์ A4 · ภาพ)
// 🔴 ตัวเลขบนจอเทียบผลบริการจริง (portalStatements/portalStatement/portalPay ของบทบาทเดียวกัน) — ชุดนี้ไม่คิดสูตรเงิน (จัดรูปแบบด้วย formatBaht เดียวกับจอ)
// 🔴 portalPay ไม่เขียนฐาน (QR ล้วน · ไม่มีคีย์ idempotency) ⇒ "จ่ายซ้ำ" ตรวจเป็น: เปิดแผงซ้ำไม่เพิ่มแถวในสมุด/ใบ + แถบ "เปิด QR ยอดนี้แล้ว" รอด F5 + ร้านบันทึกรับเงินจริงแล้วแผงเป็น NOTHING_DUE
// ฟิกซ์เจอร์ = buildPortalFixture (a2.1b) + สมุดย้อนหลัง พ.ย. (แถวดิบ) → ใบ S:2026-11:1 (ออกจริงผ่านบริการร้าน · เลยกำหนด) + ใบงวดปัจจุบัน + รับเงินบางส่วน (บริการร้าน) + ใบ VOID (แถวดิบ) — ลบใน finally
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.3b2.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--app-url <url>]
//   ไม่มี --base ⇒ H/B = SKIP (ส่วน C รันได้เสมอ)
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { request as httpRequest, createServer, type Server } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, setAgencyA, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.3b2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const SHOTS = argOf("--shots") ?? "/root/trips-runs/a23b2-shots";
const BASE_SHA = "56001014f"; // session/trips ตอนเริ่มใบ (รวม A2.3 a + a-r2 + c + b1 แล้ว)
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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** ถอด payload EMVCo พร้อมเพย์ → { id, amountSatang } (แบบเดียวกับ qc-trips-a2.3a) */
function decodePP(payload: string): { id: string | null; amountSatang: number | null } {
  const tlv = (s: string) => { const m: Record<string, string> = {}; let i = 0; while (i + 4 <= s.length) { const t = s.slice(i, i + 2), l = Number(s.slice(i + 2, i + 4)); if (!Number.isFinite(l)) break; m[t] = s.slice(i + 4, i + 4 + l); i += 4 + l; } return m; };
  const top = tlv(String(payload ?? "")); const sub = tlv(top["29"] ?? "");
  const raw = sub["01"] ?? sub["02"] ?? sub["03"] ?? null; const ph = raw ? /^0066(\d{9})$/.exec(raw) : null;
  return { id: ph ? `0${ph[1]}` : raw, amountSatang: top["54"] ? Math.round(Number(top["54"]) * 100) : null };
}

// ═══════════════ ข้อความ ═══════════════
const flat = (o: unknown, pre = ""): Record<string, string> => { const out: Record<string, string> = {}; for (const [k, v] of Object.entries(R(o))) { const key = pre ? `${pre}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); } return out; };
const MSG = { th: flat(JSON.parse(read("src/messages/th/agent.json") || "{}")), en: flat(JSON.parse(read("src/messages/en/agent.json") || "{}")) };
const T = (key: string, lang: "th" | "en" = "th"): string => { const v = MSG[lang][`portal.${key}`]; ok(typeof v === "string" && v.trim(), `ไม่มีข้อความ portal.${key} (${lang})`); return v; };
/** ส่วนคงที่ที่ยาวที่สุดของข้อความ (ตัดตัวแปร/ICU) */
const lit = (s: string): string => s.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, "\u0000").split("\u0000").map((x) => x.trim()).sort((a, b) => b.length - a.length)[0] ?? "";
const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

// ═══════════════ ไฟล์ของใบ ═══════════════
const UI = "src/app/agent/_ui";
const APP = "src/app/agent/[shop]";
const ROUTES = [`${APP}/statements/page.tsx`, `${APP}/statements/[code]/page.tsx`, `${APP}/statements/pay/page.tsx`];
const NEW_UI = [`${UI}/portal-statements.tsx`, `${UI}/portal-pay.tsx`, `${UI}/portal-pay-client.tsx`, `${UI}/portal-st-shell.tsx`];
const TOUCHED = [...ROUTES, ...NEW_UI, `${UI}/portal-nav.tsx`, `${UI}/portal-desk.tsx`, `${UI}/portal-home.tsx`, `${UI}/portal-booking.tsx`, `${APP}/bookings/[code]/page.tsx`];
const ST_KEYS = ["title", "sub", "payAll", "allocNote", "col.code", "col.period", "col.total", "col.out", "period", "s.ISSUED", "s.PARTIAL", "s.PAID", "s.VOID", "overdue", "more", "end", "empty", "emptySub", "forbidden", "forbiddenSub", "fail", "print", "lines",
  "l.openingSatang", "l.openingSub", "l.salesSatang", "l.passThroughSatang", "l.passThroughSub", "l.commissionSatang", "l.commissionVatSatang", "l.whtSatang", "l.cancelledSatang", "l.adjustmentSatang", "l.otherSatang", "l.paidDuringPeriodSatang", "l.totalSatang",
  "checkAccountant", "outTitle", "outNote", "oneQr", "received", "receivedNote", "entries", "e.when", "e.booking", "e.item", "e.amount", "entriesAll", "entriesMore", "voidNote", "printCopy", "printStatus", "printedAt", "printOut", "printEntries", "printFoot"].map((k) => `st.${k}`);
const KINDS = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP", "CANCELLATION", "PAYMENT", "WALLET_TOPUP", "ADJUSTMENT", "COMMISSION_CLAWBACK", "REFUND_TO_AGENT", "COMMISSION_EARNED", "COMMISSION_PAID", "WHT_WITHHELD", "OTHER"];
const BLOCKS = ["NOTHING_DUE", "INCOMPLETE", "MULTI_RECEIVER", "NO_RECEIVER", "TOO_LARGE", "NOT_PAY_NOW", "OTHER"];
const PAY_KEYS = ["title", "sub", "to", "pp", "asOf", "refresh", "noDouble", "noRef", "copy", "copied", "step1", "step2", "step3", "step3Booking", "allOpen", "seen", "contactShop", ...BLOCKS.flatMap((b) => [`b.${b}`, `b.${b}_sub`])].map((k) => `pay.${k}`);
const KEYS = [...ST_KEYS, ...PAY_KEYS, ...KINDS.map((k) => `st.k.${k}`), "home.statementsLink", "home.pastStatements", "home.stUnavailable", "desk.stUnavailable", "desk.stPeriod", "pay.seenOther", "st.voidNoPrint"];

let pool = null as pg.Pool | null;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => { if (!pool) pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 }); return (await pool.query<T>(sql, p)).rows; };

let exitCode = 1;
let fx = null as PortalFixture | null, fxErr = "";
const fxNote: string[] = [];
let browser = null as Rec | null; let proxy = null as Server | null;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี — H/B = SKIP)"} =====`);

  // ═══════════════ C. ซอร์ส/ข้อความ ═══════════════
  section("C", "ซอร์ส · ข้อความ · ขอบเขตไฟล์");
  await st("C-1", "[code] โครง: 3 หน้า (statements · [code] · pay) = agentPage + metadata + requireAgentShop · เรียก portalStatements/portalStatement/portalPay ผ่าน withAgentToken(req, (t) => …) · หน้าจ่ายส่งแค่ { shopSlug } (ไม่อ่าน searchParams · ไม่รับยอด/ผู้รับ/รหัสจาก URL) · รายละเอียดการจองเรียก portalPay({ shopSlug, code })", () => {
    eq(TOUCHED.filter((f) => !existsSync(join(ROOT, f))), [], "ไฟล์ขาด");
    for (const f of ROUTES) { const s = strip(read(f)); ok(/export\s+default\s+agentPage\(/.test(s) && /export const metadata/.test(s) && /requireAgentShop\(slug\)/.test(s), `โครงหน้า ${f}`); }
    ok(/withAgentToken\(req, \(t\) => portalStatements\(t, /.test(strip(read(ROUTES[0]))), "รายการไม่เรียก portalStatements");
    ok(/withAgentToken\(req, \(t\) => portalStatement\(t, \{ shopSlug: slug, code \}\)\)/.test(strip(read(ROUTES[1]))), "รายละเอียดไม่เรียก portalStatement");
    const pay = strip(read(ROUTES[2]));
    ok(/withAgentToken\(req, \(t\) => portalPay\(t, \{ shopSlug: slug \}\)\)/.test(pay) && !/searchParams/.test(pay) && !/amountSatang\s*:/.test(pay), "หน้าจ่ายรับค่าจากภายนอก");
    ok(/withAgentToken\(req, \(t\) => portalPay\(t, \{ shopSlug: slug, code \}\)\)/.test(strip(read(`${APP}/bookings/[code]/page.tsx`))), "QR PAY_NOW ในรายละเอียดการจอง");
    ok(/<PortalQr value=\{x\.payload\} /.test(strip(read(`${UI}/portal-pay.tsx`))) && /from "@\/components\/agent\/portal-qr"/.test(read(`${UI}/portal-pay.tsx`)), "QR วาดจาก payload ของบริการ (PortalQr เดิม)");
  });
  await st("C-2", "[code] จอไม่คำนวณเงิน: grep [+-*/]\\s*\\w*Satang ใน src/app/agent = 0 (+ แบบเข้ม · .reduce · += บนเงิน) · client component ใหม่ไม่จัดรูปวัน (ไม่มี Intl/Date/toLocale)", () => {
    const files = [...walk("src/app/agent"), ...walk("src/components/agent")].filter((f) => /\.tsx?$/.test(f));
    const bad: string[] = [];
    for (const f of files) {
      const s = strip(read(f));
      for (const m of s.matchAll(/[+\-*/]\s*\w*Satang\b/g)) bad.push(`${f}: ${m[0]}`);
      for (const m of s.matchAll(/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/g)) bad.push(`${f}: ${m[0]}`);
      for (const m of s.matchAll(/(?:\+=|-=)\s*[\w.]*Satang|\.reduce\([^)]*Satang/g)) bad.push(`${f}: ${m[0]}`);
    }
    eq(bad, [], "คำนวณเงินในจอ");
    let raw = -1; try { raw = Number(execFileSync("bash", ["-c", `grep -rnE '[-+*/]\\s*\\w*Satang' src/app/agent | wc -l`], { cwd: ROOT }).toString().trim()); } catch { raw = -1; }
    eq(raw, 0, "grep ของใบ");
    const cl = strip(read(`${UI}/portal-pay-client.tsx`));
    ok(/^"use client";/.test(read(`${UI}/portal-pay-client.tsx`)) && !/\bIntl\.|new Date\(|toLocale/.test(cl), "client จัดรูปวัน"); // Date.now/Date.parse ใช้แค่วัดอายุผล (m2) หลัง mount — ไม่จัดรูป
    ok(/[+\-*/]\s*\w*Satang\b/.test("x = remitSatang - commissionSatang") && !/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/.test("num2(m.remitSatang)"), "ตัวควบคุม regex");
  });
  await st("C-3", "[code] ความปลอดภัยจอ: withAgentToken รูปเดียวทุกจุด · ไม่มีลิงก์ /app · ไม่มี URL ภายนอก · ไม่มี id ภายใน/ชื่อแพลตฟอร์มในไฟล์ที่แตะ · ไม่มีข้อความไทยตรงในโค้ด (ทุกคำผ่าน messages)", () => {
    const bad: string[] = [];
    for (const f of walk("src/app/agent").filter((x) => /\.tsx?$/.test(x))) {
      const s = strip(read(f));
      for (const m of s.matchAll(/withAgentToken\(([^\n]{0,60})/g)) if (!/^req, \(t\) => \w+\(t\b/.test(m[1] ?? "")) bad.push(`${f}: withAgentToken(${(m[1] ?? "").slice(0, 40)}`);
      if (/["'`]\/app(\/|["'`])/.test(s)) bad.push(`${f}: ลิงก์ /app`);
      if (/["'`(]\s*(https?:)?\/\/[a-z0-9]/i.test(s)) bad.push(`${f}: URL ภายนอก`);
    }
    for (const f of TOUCHED) {
      const s = strip(read(f));
      if (/agentUserId|identityId|tenantId|agentAccountId|memberId|receiveUnitId|promptpayId\b/.test(s)) bad.push(`${f}: id ภายใน`);
      if (/shark/i.test(s)) bad.push(`${f}: ชื่อแพลตฟอร์ม`);
      const th = s.replace(/^\s*\/\/.*$/gm, "").match(/[\u0E00-\u0E3E\u0E40-\u0E7F]+/g); if (th) bad.push(`${f}: ไทยในโค้ด ${th.slice(0, 3).join(" ")}`);
    }
    eq(bad, [], "ผิด");
  });
  await st("C-4", "[code] ไม่มี server action ในรอบนี้ (QR = หน้า GET · ไม่มีปุ่มแจ้งโอน) · client component รับแค่ข้อความอ้างอิง/ชื่อร้าน/ยอดเป็นคีย์ (ไม่มีโทเค็น/ผลบริการทั้งก้อน) · ไม่ import โมดูลฝั่งเซิร์ฟเวอร์ · คีย์กันโอนซ้ำ = ร้าน+เลขอ้างอิง+ยอด (ไม่ใช้ generatedAt)", () => {
    const bad: string[] = [];
    for (const f of [...ROUTES, ...NEW_UI]) { const s = read(f); if (/["']use server["']/.test(s)) bad.push(`${f}: use server`); if (/from "[./]*actions"/.test(s)) bad.push(`${f}: import actions`); }
    const cl = read(`${UI}/portal-pay-client.tsx`);
    if (/agent-auth|agent-web|@\/lib\/(modules|platform|core)/.test(cl)) bad.push("client import ฝั่งเซิร์ฟเวอร์");
    const pay = strip(read(`${UI}/portal-pay.tsx`));
    const uses = [...pay.matchAll(/<(CopyRef|PaySeen)\b([^>]*)\/>/g)].map((m) => `${m[1]}:${[...m[2].matchAll(/(\w+)=\{/g)].map((x) => x[1]).sort().join(",")}`).sort();
    eq(uses, ["CopyRef:text", "PaySeen:amount,amountText,generatedAt,refText,shop,whenText"], "props ที่ส่งเข้า client");
    ok(/paySeenKey = \(shop: string, ref: string\): string => `\$\{SEEN_PREFIX\}\$\{shop\}:\$\{ref\}`/.test(cl) && /const key = paySeenKey\(p\.shop, p\.refText\)/.test(cl), "คีย์กันโอนซ้ำ = ร้าน + เลขอ้างอิง (m1)");
    ok(/if \(!prev\) window\.sessionStorage\.setItem\(key, JSON\.stringify\(\{ amount: p\.amount, amountText: p\.amountText, when: p\.whenText \}\)\)/.test(cl) && /first\.amount === p\.amount/.test(cl) && /seenOther/.test(cl) && /catch \{/.test(cl), "จำยอดครั้งแรก + เทียบยอด + catch (m1)");
    ok(/e\.persisted\) window\.location\.reload\(\)/.test(cl) && /router\.refresh\(\)/.test(cl), "กัน QR ค้างจากการย้อนกลับ (m2)");
    eq(bad, [], "ผิด");
  });
  await st("C-5", `[code] ข้อความ th/en: ${KEYS.length} คีย์ของสเปก §5 (st/pay + ชนิดรายการ 14+อื่น + บล็อก 6+อื่น) ครบไม่ว่าง · ทุกคีย์ portal.* คู่ th/en ตัวแปรตรง · t("…") คงที่ในไฟล์ที่แตะมีคีย์จริง · คีย์ "เร็ว ๆ นี้" (home.paySoon · desk.soon · nav.soon) ถูกลบและไม่ถูกอ้าง`, () => {
    eq(KEYS.filter((k) => !MSG.th[`portal.${k}`]?.trim() || !MSG.en[`portal.${k}`]?.trim()), [], "คีย์ขาด");
    const pk = (o: Record<string, string>) => Object.keys(o).filter((k) => k.startsWith("portal."));
    eq([pk(MSG.th).filter((k) => !(k in MSG.en)), pk(MSG.en).filter((k) => !(k in MSG.th))], [[], []], "คีย์ไม่คู่");
    const ph = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
    eq(pk(MSG.th).filter((k) => !isDeepStrictEqual(ph(MSG.th[k]), ph(MSG.en[k]))), [], "ตัวแปรไม่ตรง");
    eq(["portal.home.paySoon", "portal.desk.soon", "portal.nav.soon"].filter((k) => k in MSG.th || k in MSG.en), [], "คีย์เร็ว ๆ นี้ยังอยู่");
    const bad: string[] = [];
    for (const f of TOUCHED.filter((x) => x.endsWith(".tsx"))) {
      const s = strip(read(f));
      if (/paySoon|t\("soon"\)|nav\.soon/.test(s)) bad.push(`${f}: อ้างคีย์ที่ลบ`);
      const nss = [...s.matchAll(/(?:useTranslations|getTranslations)\(\s*"([\w.]+)"\s*\)/g)].map((m) => m[1]);
      for (const m of s.matchAll(/\b(?:t|tr|tn)\(\s*"([\w.]+)"/g)) if (!nss.some((ns) => `${ns}.${m[1]}`.replace(/^agent\./, "") in MSG.th)) bad.push(`${f}: ${m[1]}`);
    }
    eq(bad, [], "t() ไม่มีคีย์");
  });
  await st("C-6", `[code] ขอบเขตไฟล์ (เทียบ ${BASE_SHA}): ไม่แตะ src/lib/** · prisma/** · scripts/fitness.mts · core/ฟอร์มกลาง (src/components/** นอก agent.css) · route ส่งออก · actions.ts · .env* · qc-*.mts เดิม (ยกเว้น a2.3b1 H-1/H-8 · ORACLE-EDIT ผู้คุม)`, () => {
    let names: string[] = [];
    try { names = execFileSync("git", ["diff", "--name-only", BASE_SHA], { cwd: ROOT }).toString().split("\n").filter(Boolean); names = names.concat(execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: ROOT }).toString().split("\n").filter(Boolean)); } catch (e) { throw new AssertFail(`git: ${errMsg(e)}`); }
    const bad = names.filter((f) => /^src\/lib\//.test(f) || /^prisma\//.test(f) || f === "scripts/fitness.mts" || (/^src\/components\//.test(f) && f !== "src/components/agent/agent.css") || /bookings\/export\/route\.ts$/.test(f) || /src\/app\/agent\/actions\.ts$/.test(f) || /(^|\/)\.env/.test(f) || (/^scripts\/qc-.*\.mts$/.test(f) && f !== "scripts/qc-trips-a2.3b2.mts" && f !== "scripts/qc-trips-a2.3b1.mts" /* ORACLE-EDIT H-1/H-8 ที่ผู้คุมอนุญาต 19 ธ.ค. */));
    eq(bad, [], "แตะไฟล์ต้องห้าม");
  });
  await st("C-7", "[code] เปิดสิ่งที่ b1 ปิด: ไม่มี STATEMENTS_READY · เมนู 'ใบแจ้งยอด' เป็นลิงก์เสมอ (ไม่มี aria-disabled) · ปุ่ม/ลิงก์บนหน้าสรุปเป็น Link ไป /statements · /statements/pay · /statements/[code] · มือถือไม่มีปุ่มจ่ายปิด · CSS: QR รูป · ใบพิมพ์ซ่อนบนจอ/แสดงตอนพิมพ์", () => {
    const nav = strip(read(`${UI}/portal-nav.tsx`)), desk = strip(read(`${UI}/portal-desk.tsx`)), home = strip(read(`${UI}/portal-home.tsx`));
    ok(![nav, desk, home].some((s) => /STATEMENTS_READY/.test(s)) && !/aria-disabled/.test(nav), "ยังมีตัวปิด");
    ok(/href = p\.kind === "pay" \? `\$\{base\}\/pay`/.test(desk) && /<Link className=\{p\.cls\} href=\{href\}>/.test(desk) && /statementState/.test(desk), "ปุ่มหน้าสรุป");
    ok(!/inbtn off/.test(home) && /typeof m\.openCount === "number" && m\.openCount > 0 \? \(\s*<>\s*<a className="inbtn" href=\{`\$\{stBase\}\/pay`\}>/.test(home) && /statementsLink/.test(home), "มือถือ: ปุ่มจ่ายเมื่อ openCount > 0 · <a> (m5 m2)");
    const pa = [strip(read(`${UI}/portal-statements.tsx`)), strip(read(ROUTES[0])), desk].join("\n");
    ok(!/<Link[^>]*\/statements\/pay/.test(pa) && !/<Link[^>]*\/pay`/.test(pa) && /<a className="inbtn" href=\{`\$\{here\}\/pay`\}/.test(strip(read(ROUTES[0]))) && /if \(p\.kind === "pay"\)\s*return \(\s*<a /.test(desk), "ลิงก์เข้าแผงจ่ายเป็น <a> (m2)");
    const css = read("src/components/agent/agent.css");
    ok(css.includes(".agp .payq svg{") && css.includes(".agp .stprint{display:none}") && /@media print\{\s*\.agp \.noprint\{display:none!important\}\s*\.agp \.stprint\{display:block/.test(css) && /@page stA4\{size:A4/.test(css), "CSS");
  });

  await st("C-8", "[unit] เครื่องหมายบรรทัดใบ (M1): บรรทัดหัก ค่า > 0 ⇒ '−' · ค่า < 0 (ยอดบวกเพิ่ม) ⇒ '+' · 0 ⇒ ไม่มีเครื่องหมาย · บรรทัดอื่นตามค่า (ลบ ⇒ '−') · ใช้ตัวเดียวทั้งจอและใบพิมพ์ · ตัวจัดรูปจริง (formatBaht)", async () => {
    const SG = R(await import("../src/app/agent/_ui/portal-st-sign.ts" as string)); const f = SG.stSignText as (s: string, v: number | null | undefined, d: boolean) => string;
    const MONEY0 = R(await import("@/lib/ui/money" as string)); const n2 = (v: number) => (MONEY0.formatBaht as (s: number, o?: { decimals?: boolean }) => string)(v, { decimals: true }).replace("฿", "");
    const M = "\u2212";
    eq([f(n2(105_000), 105_000, true), f(n2(-50_000), -50_000, true), f(n2(0), 0, true), f(n2(-718_150), -718_150, false), f(n2(5_000), 5_000, false), f(n2(0), 0, false), f("—", undefined, true)],
      [`${M}1,050.00`, "+500.00", "0.00", `${M}7,181.50`, "50.00", "0.00", "—"], "เครื่องหมาย");
    const ps = strip(read(`${UI}/portal-statements.tsx`));
    ok(/const signed = \(v: number \| undefined, ded: boolean\): string => stSignText\(num2\(v\), v, ded\);/.test(ps) && (ps.match(/signed\(L\[x\.k\], !!x\.ded\)/g) ?? []).length === 2, "จอ + ใบพิมพ์ใช้ตัวเดียว");
  });

  // ═══════════════ ฟิกซ์เจอร์ + HTTP ═══════════════
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const MONEY = R(await import("@/lib/ui/money" as string));
  const fb = MONEY.formatBaht as (s: number, o?: { decimals?: boolean }) => string;
  /** รูปเดียวกับ baht(v, true) ของจอ */
  const B2 = (v: unknown) => fb(num(v), { decimals: true });
  /** รูปเดียวกับ num2() (ไม่มี ฿) */
  const N2 = (v: unknown) => fb(num(v), { decimals: true }).replace("฿", "");
  let ownerA = "";
  const AGM = R(await import("@/lib/modules/agency" as string));
  const stCtx = (): Rec => ({ tenantId: fx!.tA, actorUserId: ownerA });
  const receipt = async (amount: number) => R(await (AGM.recordAgentReceipt as AnyFn)(stCtx(), { agentAccountId: fx!.acc.A, kind: "PAYMENT", unitId: fx!.uA, amountSatang: amount, tender: "TRANSFER", receivedAt: new Date(Date.now() - 3_600_000), reference: `TRX-2026-${String(randomBytes(3).readUIntBE(0, 3) % 1_000_000).padStart(6, "0")}`, idempotencyKey: `qcA23b2rc${hex(6)}` }, { now: new Date() }));
  const genIssue = async (periodKey: string, now: Date): Promise<string> => {
    const g = R(await (AGM.generateAgentStatement as AnyFn)(stCtx(), { agentAccountId: fx!.acc.A, periodKey }, { now }));
    if (g.ok !== true || !g.statementId) throw new Error(`generate ${periodKey} ${fmt(g)}`);
    const ver = num((await q<Rec>(`SELECT version FROM "AgentStatement" WHERE id = $1`, [g.statementId]))[0]?.version);
    const is = R(await (AGM.issueAgentStatement as AnyFn)(stCtx(), { statementId: String(g.statementId), expectedVersion: ver }, { now }));
    if (is.ok !== true) throw new Error(`issue ${periodKey} ${fmt(is)}`);
    return String((await q<Rec>(`SELECT code FROM "AgentStatement" WHERE id = $1`, [g.statementId]))[0]?.code ?? "");
  };
  /** แถวสมุดย้อนหลัง (ชุด CHARGE ของการจองสมมติ · วันที่ในงวดเก่า) — แบบเดียวกับ seedLedger ของ a2.3a */
  const seedLedger = async (d: string) => {
    const c = await pool!.connect();
    try {
      await c.query("BEGIN");
      const h = (await c.query(`SELECT "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1 FOR UPDATE`, [fx!.acc.A])).rows[0] as Rec | undefined; ok(h, "ไม่มีหัวสมุด");
      let sq = num(h.lastSeq), sum = 0; const bk = `bkqcb2${hex(4)}`;
      for (const [kind, amt] of [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]] as [string, number][]) {
        sq++;
        await c.query(`INSERT INTO "AgentLedgerEntry" (id, "tenantId", "agentAccountId", "unitId", seq, kind, "amountSatang", "idempotencyKey", "actorId", "createdAt", "bookingKind", "bookingId", "commissionId") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'qc',$9,'TRIP',$10,$11)`,
          [`a23b2qcle${hex(6)}`, fx!.tA, fx!.acc.A, fx!.uA, sq, kind, amt, `qcseed:${hex(8)}`, new Date(`${d}T10:00:00+07:00`), bk, kind === "COMMISSION_NETTED" || kind === "WHT_GROSSUP" ? `cmqc${bk.slice(-8)}` : null]);
        sum += amt;
      }
      await c.query(`UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" + $2::bigint, "lastSeq" = $3, version = version + 1 WHERE "agentAccountId" = $1`, [fx!.acc.A, sum, sq]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  };
  const ST: Record<string, string> = {};
  const BK = { code: "", pn: "" };
  if (BASE_URL) {
    try {
      fx = await buildPortalFixture();
      ownerA = String((await q<{ u: string }>(`SELECT "userId" AS u FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [fx.tA]))[0]?.u ?? "");
      // ใบเก่า (เลยกำหนด): สมุด 5 พ.ย. → ใบ S:2026-11:1 ออกจริง 16 พ.ย.
      try { await seedLedger("2026-11-05"); ST.old = await genIssue("S:2026-11:1", new Date("2026-11-16T03:00:00Z")); } catch (e) { fxNote.push(`ใบเก่า: ${errMsg(e)}`); }
      // ใบงวดปัจจุบัน (การจองของฟิกซ์เจอร์ · now = หลังสิ้นงวด แบบ b1)
      try {
        const d = new Date(Date.now() + 7 * 3_600_000); const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, half = d.getUTCDate() <= 15 ? 1 : 2;
        const after = new Date(half === 1 ? Date.UTC(y, mo - 1, 16, 3) : Date.UTC(y, mo, 1, 3));
        ST.cur = await genIssue(`S:${y}-${String(mo).padStart(2, "0")}:${half}`, after);
      } catch (e) { fxNote.push(`ใบปัจจุบัน: ${errMsg(e)}`); }
      // รับเงินบางส่วน (ร้านบันทึกจริง · ตัดใบเก่าก่อน ⇒ ใบเก่า PARTIAL)
      try { const r = await receipt(300_000); if (r.ok !== true) throw new Error(fmt(r)); } catch (e) { fxNote.push(`รับเงินบางส่วน: ${errMsg(e)}`); }
      // ใบที่ออกแล้วถูกยกเลิก (แถวดิบ · แบบ rawSt ของ a2.3a)
      try {
        ST.void = `ST-QC-V-${hex(3)}`.toUpperCase();
        await q(`INSERT INTO "AgentStatement" (id, "tenantId", "agentAccountId", code, "periodKey", "periodFrom", "periodTo", status, "salesSatang", "passThroughSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "paidDuringPeriodSatang", "totalSatang", "openingSatang", "receiveUnitId", "dueAt", "issuedAt", "voidedAt", "updatedAt")
          VALUES ($1,$2,$3,$4,$5,'2026-10-01','2026-10-15','VOID',7000,0,0,0,0,0,0,7000,0,$6,$7,$8,$9,now())`, [`a23b2qcst${hex(5)}`, fx.tA, fx.acc.A, ST.void, `qc:v:${hex(2)}`, fx.uA, new Date("2026-10-22T17:00:00Z"), new Date("2026-10-16T02:00:00Z"), new Date("2026-10-20T02:00:00Z")]);
      } catch (e) { fxNote.push(`ใบ VOID: ${errMsg(e)}`); delete ST.void; }
      // ใบร่าง (มองไม่เห็น ⇒ NOT_FOUND)
      try {
        ST.draft = `ST-QC-D-${hex(3)}`.toUpperCase();
        // ดัชนี AgentStatement_prev_key (บัญชี · prevStatementId) ของใบที่ไม่ VOID ⇒ ใบร่างชี้ใบล่าสุด (ไม่มีใบอื่นชี้)
        const prev = String((await q<Rec>(`SELECT id FROM "AgentStatement" WHERE "agentAccountId" = $1 AND code = $2`, [fx.acc.A, ST.cur ?? ST.old ?? ""]))[0]?.id ?? "");
        await q(`INSERT INTO "AgentStatement" (id, "tenantId", "agentAccountId", code, "periodKey", "periodFrom", "periodTo", status, "salesSatang", "passThroughSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "paidDuringPeriodSatang", "totalSatang", "openingSatang", "receiveUnitId", "dueAt", "prevStatementId", "updatedAt")
          VALUES ($1,$2,$3,$4,$5,'2027-02-01','2027-02-15','DRAFT',5000,0,0,0,0,0,0,5000,0,$6,$7,$8,now())`, [`a23b2qcst${hex(5)}`, fx.tA, fx.acc.A, ST.draft, `qc:d:${hex(2)}`, fx.uA, new Date("2027-02-22T17:00:00Z"), prev || null]);
      } catch (e) { fxNote.push(`ใบร่าง: ${errMsg(e)}`); delete ST.draft; }
      BK.code = String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [fx.bookings[0] ?? ""]))[0]?.code ?? "");
      for (const n of fxNote) console.log(`  ⚠️ ฟิกซ์เจอร์: ${n}`);
      console.log(`  ℹ️ ใบ: ${fmt(ST)}`);
    } catch (e) { fxErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${fxErr}`); }
  }
  const need = (): PortalFixture => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); ok(fx && !fxErr, `ไม่มีฟิกซ์เจอร์ (${fxErr})`); return fx as PortalFixture; };
  const HTTP_ORIGIN = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).origin : fx?.appOrigin ?? "");
  const HTTP_HOST = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).host : fx?.appHost ?? "");
  const page = async (path: string, tag = "own", locale = "th"): Promise<{ status: number; body: string }> => {
    const f = need(); const b = new URL(BASE_URL);
    const headers: Record<string, string> = { host: HTTP_HOST(), "user-agent": "Mozilla/5.0 qc-a23b2", "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}`, cookie: `${f.cookieName}=${f.tok[tag]}; LOCALE=${locale}` };
    return await new Promise((resolve, reject) => {
      const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method: "GET", headers, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8") })); });
      rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout"))); rq.end();
    });
  };
  const page200 = async (path: string, tag = "own", locale = "th") => { const r = await page(path, tag, locale); ok(r.status === 200, `${path} (${tag}): HTTP ${r.status}`); return r.body; };
  const svc = async (fn: string, tag: string, input: Rec) => R(await (AU[fn] as AnyFn)(fx!.tok[tag], { shopSlug: fx!.SA, ...input }));
  const P = (rest = "") => `/agent/${fx!.SA}${rest}`;
  const mainOf = (html: string) => { const i = html.indexOf('<main class="pg wd stpg"'); ok(i > 0, "ไม่มี main ของหน้าใบ"); return html.slice(i, html.indexOf("</main>", i)); };
  const MINUS = "\u2212";
  /** เครื่องหมายแบบจอ (บรรทัดหักมีค่า > 0 ⇒ −) */
  const signed = (v: unknown, ded: boolean) => { const s = N2(v); const a = s.startsWith("-") || s.startsWith(MINUS) ? s.slice(1) : s; return num(v) === 0 ? a : ded ? (num(v) > 0 ? `${MINUS}${a}` : `+${a}`) : num(v) < 0 ? `${MINUS}${a}` : a; };
  const DED = new Set(["commissionSatang", "commissionVatSatang", "paidDuringPeriodSatang"]);
  const LINES = ["openingSatang", "salesSatang", "passThroughSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "adjustmentSatang", "otherSatang", "paidDuringPeriodSatang"];
  const ledgerCount = async () => num((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [fx!.acc.A]))[0]?.n);
  const stSnap = async () => (await q<Rec>(`SELECT code, status, version, "paidSatang"::text AS p FROM "AgentStatement" WHERE "agentAccountId" = $1 ORDER BY code`, [fx!.acc.A])).map((r) => `${String(r.code)}:${String(r.status)}:${String(r.version)}:${String(r.p)}`);
  let firstOpen = "";
  /** เมทริกซ์ QR ของ payload บริการ → path แบบเดียวกับ PortalQr (สร้างซ้ำแล้วเทียบสตริง) */
  const qrPathOf = async (payload: string): Promise<string> => {
    const QRM = R(await import("qrcode" as string)); const QRD = R(QRM.default);
    const create = (typeof QRD.create === "function" ? QRD.create : QRM.create) as unknown as (v: string, o: unknown) => { modules: { size: number; get: (r: number, c: number) => unknown } };
    const mx = create(payload, { errorCorrectionLevel: "M" }).modules; const parts: string[] = [];
    for (let r0 = 0; r0 < mx.size; r0++) for (let c0 = 0; c0 < mx.size; c0++) if (mx.get(r0, c0)) parts.push(`M${c0 + 2} ${r0 + 2}h1v1h-1z`);
    return parts.join("");
  };

  section("H", "หน้าจริง (SSR) · ใบแจ้งยอด · แผงจ่าย · บทบาท");
  await st("H-1", "[http] รายการ (05ค-1 · 05ค-1b): แถว = portalStatements.items (ลำดับรหัส) · ยอดตามใบ/คงเหลือ = totalSatang/outstandingSatang (2 ตำแหน่ง) · ชิปสถานะตามบริการ + 'ค้างเกินกำหนด' เมื่อ overdue · VOID ขีดฆ่า + คงเหลือ '—' · ปุ่ม 'จ่ายยอดค้างทั้งหมด' (ไม่มีตัวเลข) เมื่อมีใบค้าง · แถบอธิบายการกระจาย", async () => {
    need(); const r = await svc("portalStatements", "own", {}); ok(r.ok === true, `portalStatements ${fmt(r)}`);
    const items = A(r.items); ok(items.length >= 1, `ไม่มีใบในฟิกซ์เจอร์ (${fxNote.join(" | ")})`);
    const m = mainOf(await page200(P("/statements"))); const tx = text(m);
    const rows = [...m.matchAll(/<tr[^>]*data-st="([^"]+)"[^>]*>([\s\S]*?)<\/tr>/g)];
    eq(rows.map((x) => x[1]), items.map((x) => String(x.code)), "ลำดับแถว");
    items.forEach((it, i) => {
      const rt = text(rows[i][2]);
      ok(rt.includes(N2(it.totalSatang)), `${String(it.code)} ยอดตามใบ`);
      if (it.status === "VOID") ok(/class="stv"/.test(rows[i][2]) && rt.includes("—"), `${String(it.code)} VOID`);
      else ok(rt.includes(N2(it.outstandingSatang)), `${String(it.code)} คงเหลือ`);
      ok(rt.includes(T(`st.s.${["ISSUED", "PARTIAL", "PAID", "VOID"].includes(String(it.status)) ? String(it.status) : "OTHER"}`)), `${String(it.code)} ชิป ${String(it.status)}`);
      const open = (it.status === "ISSUED" || it.status === "PARTIAL") && num(it.outstandingSatang) > 0;
      eq(rt.includes(T("st.overdue")), open && it.overdue === true, `${String(it.code)} ค้างเกินกำหนด`);
    });
    const anyOpen = items.some((x) => (x.status === "ISSUED" || x.status === "PARTIAL") && num(x.outstandingSatang) > 0);
    eq(m.includes(`href="/agent/${fx!.SA}/statements/pay"`), anyOpen, "ปุ่มจ่าย");
    ok(tx.includes(lit(T("st.allocNote"))), "แถบอธิบาย");
    firstOpen = String(items.find((x) => x.status !== "VOID")?.code ?? "");
    console.log(`     ℹ️ สถานะในฟิกซ์เจอร์: ${items.map((x) => `${String(x.code)}=${String(x.status)}${x.overdue ? "/overdue" : ""}`).join(" · ")}`);
  });
  await st("H-2", "[http] รายละเอียด (05ค-2): 10 บรรทัด + ยอดตามใบ = lines.* (− คงที่ของบรรทัดหัก) · ป้าย 'ตรวจกับนักบัญชีของร้าน' · คงเหลือแยก = outstandingSatang · เงินรับ = receivedSatang + receipts · รายการผูกใบ = entries (จำนวน/รหัสการจอง) · payAccount ⇒ ลิงก์แผงจ่าย · ไม่มี QR ในหน้านี้ · ใบพิมพ์ A4 (สำเนาเอเจนซี่ + agentName)", async () => {
    need(); ok(firstOpen, "ไม่มีใบที่ไม่ใช่ VOID");
    const d = await svc("portalStatement", "own", { code: firstOpen }); ok(d.ok === true, `portalStatement ${fmt(d)}`);
    const html = await page200(P(`/statements/${encodeURIComponent(firstOpen)}`)); const m = mainOf(html); const L = R(d.lines);
    for (const k of LINES) { const mm = new RegExp(`data-line="${k}"[\\s\\S]*?<span class="v[^"]*">([^<]*)<`).exec(m); eq(mm?.[1], signed(L[k], DED.has(k)), `บรรทัด ${k}`); }
    ok(text(m).includes(B2(L.totalSatang)) && text(m).includes(T("st.checkAccountant")), "ยอดตามใบ/ป้าย WHT");
    const out = /data-out="1"[\s\S]*?<span class="bigv"[^>]*>([^<]*)</.exec(m); eq(out?.[1], B2(d.outstandingSatang), "คงเหลือ");
    ok(text(m).includes(B2(d.receivedSatang)), "เงินรับ"); for (const r of A(d.receipts)) ok(text(m).includes(N2(r.amountSatang)), "แถวเงินรับ");
    ok(text(m).includes(T("st.entries").replace("{n}", String(A(d.entries).length))), "จำนวนรายการผูกใบ");
    for (const e of A(d.entries)) if (e.bookingCode) ok(m.includes(`/bookings/${encodeURIComponent(String(e.bookingCode))}"`), `ลิงก์ ${String(e.bookingCode)}`);
    eq(m.includes(`href="/agent/${fx!.SA}/statements/pay"`), d.payAccount === true, "ปุ่มไปแผงจ่าย = payAccount");
    ok(!/data-qr=/.test(html) && !/<svg[^>]*role="img"/.test(m), "มี QR ในหน้ารายละเอียด");
    const pr = m.slice(m.indexOf('<div class="stprint"')); ok(pr.length > 20 && text(pr).includes(lit(T("st.printCopy"))) && text(pr).includes(String(d.agentName)) && text(pr).includes(T("st.printEntries").replace("{n}", String(A(d.entries).length))), "ใบพิมพ์");
  });
  await st("H-3", "[http] รหัสใบจาก URL ผ่านบริการที่กรองตามบัญชี (IDOR): ใบร่างของบัญชีเดียวกัน · รหัสที่ไม่มี · รหัสผิดรูป ⇒ กล่อง 'ไม่พบใบแจ้งยอดนี้' ไม่มีตัวเลข · ใบ VOID (05ค-2b) ⇒ ยอดเดิมขีดฆ่า + คงเหลือ '—' + ไม่มีปุ่มจ่าย/พิมพ์", async () => {
    need();
    for (const c of [ST.draft, "ST-NOPE-0000-1", "..%2F..%2Fx"].filter(Boolean)) {
      const r = await page(P(`/statements/${c}`)); ok(r.status === 200 || r.status === 404, `${c}: HTTP ${r.status}`);
      if (r.status === 200) { const m = mainOf(r.body); ok(/data-stbox="notFound"/.test(m) && !/\d,\d{3}\.\d\d|\d\.\d\d/.test(text(m)), `${c}: ไม่ใช่กล่องไม่พบ`); }
    }
    if (ST.draft) eq(R(await svc("portalStatement", "own", { code: ST.draft })).code, "NOT_FOUND", "บริการ: ใบร่าง");
    if (!ST.void) throw new Skip(`ไม่มีใบ VOID (${fxNote.join(" | ")})`);
    const v = await svc("portalStatement", "own", { code: ST.void }); ok(v.ok === true && v.status === "VOID", `VOID ${fmt(v)}`);
    const m = mainOf(await page200(P(`/statements/${ST.void}`)));
    ok(/class="v stv">/.test(m) && text(m).includes(N2(v.totalSatang)) && text(m).includes(lit(T("st.voidNote"))) && !m.includes("/statements/pay") && !text(m).includes(T("st.print")) && /data-void-print="1"/.test(m) && text(m).includes(lit(T("st.voidNoPrint"))), "ฉาก VOID (+ ข้อความไม่พิมพ์ m3)");
  });
  await st("H-4", "[http] แผงจ่าย (05ค-3): ยอด = portalPay.pay.amountSatang · ผู้รับ/ไอดีปิดบัง/เลขอ้างอิง = บริการ · รูป QR = QR ของ payload บริการ (สร้างซ้ำแล้วเทียบไบต์) · ถอด payload ได้ยอดเดียวกัน · 'อย่าโอนซ้ำ' + 'QR ไม่มีเลขอ้างอิง' · ไม่มีไอดีพร้อมเพย์เต็มในหน้า · เปิดซ้ำ 3 ครั้งไม่เขียนสมุด/ใบ", async () => {
    need(); const p = await svc("portalPay", "own", {}); ok(p.ok === true, `portalPay ${fmt(p)}`);
    if (!p.pay) throw new AssertFail(`ไม่มี QR (block ${String(p.block)}) — ฟิกซ์เจอร์ควรมีใบค้าง · ${fxNote.join(" | ")}`);
    const pay = R(p.pay); const l0 = await ledgerCount(); const s0 = await stSnap();
    let html = ""; for (let i = 0; i < 3; i++) html = await page200(P("/statements/pay"));
    eq([await ledgerCount(), await stSnap()], [l0, s0], "เปิดแผงแล้วฐานเปลี่ยน");
    const m = mainOf(html); const tx = text(m);
    eq(/data-amount="pay">([^<]*)</.exec(m)?.[1], B2(pay.amountSatang), "ยอด"); eq(/data-ref="pay">([^<]*)</.exec(m)?.[1], String(pay.refText), "เลขอ้างอิง");
    ok(tx.includes(String(pay.receiverName)) && (!pay.promptpayIdMasked || tx.includes(String(pay.promptpayIdMasked))), "ผู้รับ/ไอดีปิดบัง");
    const qrBox = m.slice(m.indexOf('data-qr="pay"')); eq(/<path d="([^"]+)"/.exec(qrBox)?.[1], await qrPathOf(String(pay.payload)), "รูป QR ≠ payload ของบริการ");
    eq(decodePP(String(pay.payload)).amountSatang, num(pay.amountSatang), "ถอด payload");
    ok(tx.includes(T("pay.noDouble")) && tx.includes(T("pay.noRef")) && tx.includes(lit(T("pay.step2"))), "ข้อความกันโอนซ้ำ/เลขอ้างอิง");
    const full = decodePP(String(pay.payload)).id ?? ""; const vis = text(html); const at = vis.indexOf(full); ok(full.length > 4 && at < 0, `ไอดีพร้อมเพย์เต็มหลุดในหน้า (ข้อความที่มองเห็น · สคริปต์ข้อความ messages มีเบอร์ตัวอย่างเดียวกัน): …${vis.slice(Math.max(0, at - 160), at + 40).replace(/\s+/g, " ")}…`);
  });
  await st("H-5", "[http] บทบาท: ฝ่ายขายเปิด /statements · /statements/<ใบ> · /statements/pay ⇒ กล่อง 'ดูได้เฉพาะเจ้าของ ผู้ดูแล และฝ่ายบัญชี' ไม่มีเลขใบ/ยอด/QR (ตัดที่บริการ ก่อนถึง client) · บริการ (ทางเดียวที่หน้าใช้) คืน FORBIDDEN · ฝ่ายบัญชีเห็นรายการ/แผงจ่ายเท่าเจ้าของ", async () => {
    need(); const own = await svc("portalStatements", "own", {}); const codes = A(own.items).map((x) => String(x.code)); const pay = R(R(await svc("portalPay", "own", {})).pay);
    for (const path of ["/statements", `/statements/${codes[0] ?? "ST-X"}`, "/statements/pay"]) {
      const html = await page200(P(path), "sal"); const m = mainOf(html);
      ok(/data-stbox="forbidden"/.test(m) && text(m).includes(T("st.forbidden")), `${path}: ไม่ใช่กล่องห้าม`);
      ok(!codes.filter((c) => !path.includes(c)).some((c) => html.includes(c)) && !(codes[0] && text(m).includes(codes[0])) && !/data-qr=/.test(html) && (!pay.amountSatang || !html.includes(N2(pay.amountSatang))), `${path}: ข้อมูลหลุดถึงฝ่ายขาย`);
    }
    eq([R(await svc("portalStatements", "sal", {})).code, R(await svc("portalStatement", "sal", { code: codes[0] ?? "ST-X" })).code, R(await svc("portalPay", "sal", {})).code], ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "บริการ SALES");
    const ac = mainOf(await page200(P("/statements"), "acct")); ok(codes.every((c) => ac.includes(c)), "ฝ่ายบัญชีเห็นรายการ");
    if (pay.amountSatang) eq(/data-amount="pay">([^<]*)</.exec(mainOf(await page200(P("/statements/pay"), "acct")))?.[1], B2(pay.amountSatang), "ฝ่ายบัญชีแผงจ่าย");
  });
  await st("H-6", "[http] สิ่งที่ b1 ปิดเปิดแล้ว: หัวจอใหญ่มีลิงก์ 'ใบแจ้งยอด' (เจ้าของ/บัญชี · ฝ่ายขายไม่มี) · การ์ดยอดต้องส่ง 'จ่ายยอดค้าง' → /statements/pay + 'ใบแจ้งยอด' · การ์ดใบ 'ดูใบแจ้งยอด' → /statements/<code> · มือถือปุ่มจ่ายเป็นลิงก์ + 'ใบแจ้งยอด · ค้าง N ใบ' · ไม่มีปุ่มปิด/'เร็ว ๆ นี้'", async () => {
    need(); const d = await svc("portalDesk", "own", {}); ok(d.ok === true, `desk ${fmt(d)}`);
    const html = await page200(P()); const top = html.slice(html.indexOf('<header class="dtop"'), html.indexOf("</header>", html.indexOf('<header class="dtop"')));
    ok(top.includes(`href="/agent/${fx!.SA}/statements"`) && !/aria-disabled/.test(top), "เมนู");
    ok(!/class="inbtn off"[^>]*disabled/.test(html) && !html.includes("จ่ายยอดค้างผ่านพอร์ทัลได้เร็ว") && !html.includes("จ่ายและดูใบแจ้งยอดผ่านพอร์ทัลได้เร็ว"), "ยังมีปุ่มปิด/ข้อความเร็ว ๆ นี้ของ b1");
    const stt = d.statement ? R(d.statement) : null;
    if (stt) {
      ok(html.includes(`href="/agent/${fx!.SA}/statements/pay"`) && html.includes(`href="/agent/${fx!.SA}/statements/${encodeURIComponent(String(stt.code))}"`), "ลิงก์จ่าย/ดูใบ");
      const mb = html.slice(html.indexOf('class="pg pp mb-only"'), html.indexOf('class="pg wd dk-only"'));
      ok(/<a class="inbtn" href="[^"]*\/statements\/pay"/.test(mb) && text(mb).includes(T("home.statementsLink").replace("{n}", String(stt.openCount))), "มือถือ");
    } else ok(String(d.statementState) !== "OPEN" && html.includes(`href="/agent/${fx!.SA}/statements"`), `ไม่มีใบเปิด state=${String(d.statementState)}`);
    const sal = await page200(P(), "sal"); const st2 = sal.slice(sal.indexOf('<header class="dtop"'), sal.indexOf("</header>", sal.indexOf('<header class="dtop"')));
    ok(!st2.includes("/statements") && !sal.includes("/statements/pay"), "ฝ่ายขายไม่มีเมนู/ปุ่มจ่าย");
  });
  await st("H-7", "[http] QR PAY_NOW ในรายละเอียดการจอง: 05ค-3d ผ่านบริการจริง (บัญชีเป็น PAY_NOW → portalQuote/portalBook ทางเดียวกับจอ ⇒ HOLD + hold ยังถือ) ⇒ แผง QR ยอด/เลขอ้างอิง/path QR = portalPay({code}) + 'การจองจะยืนยันเอง' ไม่มีบรรทัดรวมใบ/ลิงก์ใบแจ้งยอด · 05ค-3e (HOLD+PAY_NOW ตั้งด้วย SQL · hold ไม่ถือ) ⇒ 'ไม่ต้องโอนแล้ว' + โหลดหน้าใหม่ (คืนค่า)", async () => {
    const f = need();
    const fk = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
    try {
      await setAgencyA("agency.money.paymentMethod", "PAY_NOW");
      const pax = [{ paxTypeId: f.prod.R.pt.ADULT, qty: 1 }]; let last = "";
      for (const dep of [f.dep.R4, f.dep.R2, f.dep.R5].filter(Boolean)) {
        const qv = await svc("portalQuote", "own", { departureId: dep, pax }); if (qv.ok !== true) { last = `quote ${fmt(qv)}`; continue; }
        const b = await svc("portalBook", "own", { departureId: dep, pax, booker: { name: "Jonas Weber", phone: "+49151000229" }, agentRef: "PTD-QCB2", expectedRemitSatang: qv.expectedRemitSatang, formKey: fk() });
        if (b.ok === true) { BK.pn = String(b.code); break; } last = `book ${fmt(b)}`;
      }
      ok(BK.pn, `จอง PAY_NOW ผ่านบริการไม่ได้: ${last}`);
    } finally { await setAgencyA("agency.money.paymentMethod", "CREDIT"); }
    const st0 = (await q<Rec>(`SELECT status::text AS s, "payMethod"::text AS pm FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [f.tA, BK.pn]))[0] ?? {};
    const p = await svc("portalPay", "own", { code: BK.pn }); ok(p.ok === true && p.pay, `portalPay {code} ${fmt(p)} · ฐาน ${fmt(st0)}`);
    const pay = R(p.pay); const html = await page200(P(`/bookings/${encodeURIComponent(BK.pn)}`)); const tx = text(html);
    eq([/data-amount="pay">([^<]*)</.exec(html)?.[1], /data-ref="pay">([^<]*)</.exec(html)?.[1], String(pay.refText)], [B2(pay.amountSatang), BK.pn, BK.pn], "ยอด/เลขอ้างอิง");
    eq(/<path d="([^"]+)"/.exec(html.slice(html.indexOf('data-qr="pay"')))?.[1], await qrPathOf(String(pay.payload)), "path QR ≠ payload ของบริการ");
    eq(decodePP(String(pay.payload)).amountSatang, num(pay.amountSatang), "ถอด payload");
    const panel = html.slice(html.indexOf('class="payc"'), html.indexOf('class="payc"') + 6000);
    ok(tx.includes(T("pay.step3Booking")) && tx.includes(T("pay.noDouble")) && !tx.includes(lit(T("pay.allOpen"))) && !panel.includes("/statements"), "แผง QR การจอง (05ค-3d)");
    console.log(`     ℹ️ 05ค-3d ผ่านบริการจริง: ${BK.pn} ${fmt(st0)} ยอด ${B2(pay.amountSatang)}`);
    // 05ค-3e
    const code = BK.code; ok(code, "ไม่มีการจองในฟิกซ์เจอร์");
    const b0 = (await q<Rec>(`SELECT id, status::text AS s, "payMethod"::text AS pm FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [f.tA, code]))[0]; ok(b0, "หาแถวการจองไม่ได้");
    const ut = Object.fromEntries((await q<Rec>(`SELECT column_name AS c, udt_name AS u FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'TripBooking' AND column_name IN ('status', 'payMethod')`)).map((x) => [String(x.c), String(x.u)]));
    const cast = (c: string) => (ut[c] && ut[c] !== "text" && ut[c] !== "varchar" ? `::text::"${ut[c]}"` : "::text");
    try {
      await q(`UPDATE "TripBooking" SET status = 'HOLD', "payMethod" = 'PAY_NOW' WHERE id = $1`, [b0.id]);
      const pe = await svc("portalPay", "own", { code }); ok(pe.ok === true && !pe.pay, `portalPay {code} (hold ไม่ถือ) ${fmt(pe)}`);
      const m = text(await page200(P(`/bookings/${encodeURIComponent(code)}`)));
      ok(m.includes(T(`pay.b.${BLOCKS.includes(String(pe.block)) ? String(pe.block) : "OTHER"}`)) && m.includes(T("pay.reload")), `block ${String(pe.block)}`);
    } finally { await q(`UPDATE "TripBooking" SET status = $2${cast("status")}, "payMethod" = $3${cast("payMethod")} WHERE id = $1`, [b0.id, b0.s, b0.pm]); }
  });
  // ═══════════════ B. เบราว์เซอร์ ═══════════════
  section("B", "เบราว์เซอร์ (puppeteer-core · 390/1024/1440)");
  const PROXY_PORT = 3299;
  type PPage = Rec & { goto: (u: string, o?: unknown) => Promise<unknown>; reload: (o?: unknown) => Promise<unknown>; evaluate: (f: string) => Promise<unknown>; waitForSelector: (s: string, o?: unknown) => Promise<unknown>; screenshot: (o: unknown) => Promise<unknown>; close: () => Promise<void>; setViewport: (v: unknown) => Promise<void>; setCookie: (...c: unknown[]) => Promise<void>; click: (s: string) => Promise<void>; setRequestInterception: (b: boolean) => Promise<void>; on: (e: string, f: (r: Rec) => void) => void; emulateMediaType: (t: string | null) => Promise<void>; pdf: (o: unknown) => Promise<Uint8Array> };
  const errs: string[] = [];
  const PROFILE = `/root/snap/chromium/common/a23b2-prof-${process.pid}`;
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
      mkdirSync(PROFILE, { recursive: true });
      const pp = R(R(await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)).default);
      browser = R(await (pp.launch as AnyFn)({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${PROFILE}`] }));
    }
    const p = (await (browser.newPage as () => Promise<unknown>)()) as PPage;
    p.on("pageerror", (e) => { errs.push(`pageerror: ${errMsg(e)}`); });
    p.on("console", (c) => { const ty = String((c.type as () => string)()); const tx = String((c.text as () => string)()); if (ty === "error" && /hydrat|did not match|Minified React error/i.test(tx)) errs.push(`console: ${tx.slice(0, 160)}`); });
    await p.setViewport({ width, height: 900 });
    const url = `http://127.0.0.1:${PROXY_PORT}`;
    await p.setCookie({ name: "LOCALE", value: locale, url }, { name: f.cookieName, value: f.tok[tag], url });
    return p;
  };
  const go = (p: PPage, path: string) => p.goto(`http://127.0.0.1:${PROXY_PORT}${path}`, { waitUntil: "networkidle0", timeout: 120_000 });
  const disp = (p: PPage, sel: string) => p.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? getComputedStyle(e).display : "missing"; })()`);

  await st("B-1", "[browser] ทุกฉาก 390/1024/1440 ไม่ล้นแนวนอน (scrollWidth ≤ innerWidth) · ไม่มี pageerror/hydration error: รายการ (th/en · ฝ่ายบัญชี · ฝ่ายขาย=ห้าม) · รายละเอียด (th/en · VOID · ไม่พบ) · แผงจ่าย (th/en · มี QR) · หน้าสรุป · รายละเอียดการจอง — เก็บภาพลง --shots", async () => {
    need(); mkdirSync(SHOTS, { recursive: true }); const bad: string[] = []; errs.length = 0;
    const scenes: [string, string, string, string][] = [["own", "th", "st-list", "/statements"], ["own", "en", "st-list-en", "/statements"], ["acct", "th", "st-list-acct", "/statements"], ["sal", "th", "st-forbidden", "/statements"],
      ["own", "th", "st-detail", `/statements/${firstOpen}`], ["own", "en", "st-detail-en", `/statements/${firstOpen}`], ["own", "th", "st-notfound", "/statements/ST-NOPE-1"], ["own", "th", "pay", "/statements/pay"], ["own", "en", "pay-en", "/statements/pay"], ["own", "th", "desk", ""], ["own", "th", "booking", `/bookings/${BK.code}`]];
    if (BK.pn) scenes.push(["own", "th", "booking-paynow-qr", `/bookings/${BK.pn}`]);
    if (ST.void) scenes.push(["own", "th", "st-void", `/statements/${ST.void}`]);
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
    eq([...bad, ...errs], [], "ล้น/ผิดพลาด");
  });
  // B-2/B-3 ต้องมีใบค้าง (H-8 ที่ทำให้จ่ายครบย้ายไปท้ายสุด)
  const ensureOpen = async (): Promise<Rec> => {
    const p = await svc("portalPay", "own", {});
    if (!p.pay) throw new Skip(`ไม่มีใบค้างให้ทดสอบแผง (${fmt(p)} · ${fxNote.join(" | ")})`);
    return R(p.pay);
  };
  await st("B-2", "[browser] กันโอนซ้ำข้าม F5 (05ค-3): เปิดแผงครั้งแรก ⇒ ไม่มีแถบ 'เปิด QR ยอดนี้แล้ว' · F5 ⇒ แถบขึ้นพร้อมเวลาครั้งแรก · sessionStorage คีย์ = ร้าน+เลขอ้างอิง+ยอด ค่าเดิมหลัง F5 ครั้งที่ 2 · ปุ่มคัดลอก: คัดลอกแล้ว หรือข้อความให้คัดลอกเอง (หน้าไม่พัง)", async () => {
    need(); const pay = await ensureOpen(); errs.length = 0;
    const p = await open("own", 1440);
    try {
      await go(p, P("/statements/pay"));
      ok(await p.evaluate("!!document.querySelector('[data-qr=pay]')") === true && await p.evaluate("!!document.querySelector('.pseen')") === false, "ครั้งแรกต้องไม่มีแถบ");
      const key = `agp:pay-seen:v2:${fx!.SA}:${String(pay.refText)}`;
      const v1 = String(await p.evaluate(`sessionStorage.getItem(${JSON.stringify(key)})`)); ok(v1 && v1 !== "null", `ไม่มีคีย์ ${key}`);
      const s1 = R(JSON.parse(v1)); eq([s1.amount, s1.amountText], [num(pay.amountSatang), B2(pay.amountSatang)], "ค่าที่จำ (ยอดครั้งแรก)");
      await sleep(1100); await p.reload({ waitUntil: "networkidle0" }); await p.waitForSelector(".pseen", { timeout: 15_000 });
      ok(String(await p.evaluate("document.querySelector('.pseen').innerText")).includes(String(s1.when)) && await p.evaluate("document.querySelector('.pseen').dataset.seen") === "same", "แถบไม่บอกเวลาครั้งแรก");
      await p.reload({ waitUntil: "networkidle0" }); eq(String(await p.evaluate(`sessionStorage.getItem(${JSON.stringify(key)})`)), v1, "คีย์เปลี่ยนหลัง F5");
      // m1: ยอดที่จำ ≠ ยอดตอนนี้ (มีใบใหม่ก่อนร้านบันทึกรับ) ⇒ แถบแดงบอกยอดเดิม (ข้อความที่จำ ไม่คำนวณ)
      await p.evaluate(`sessionStorage.setItem(${JSON.stringify(key)}, JSON.stringify({ amount: 1, amountText: "฿0.01", when: "09:00 · QC" }))`);
      await p.reload({ waitUntil: "networkidle0" }); await p.waitForSelector(".pseen[data-seen=changed]", { timeout: 15_000 });
      const ch = String(await p.evaluate("document.querySelector('.pseen').innerText")); ok(ch.includes("฿0.01") && ch.includes("09:00 · QC") && ch.includes(lit(T("pay.seenOther"))), `แถบยอดเปลี่ยน ${ch.slice(0, 120)}`);
      mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "pay-seen-changed-1440.png"), fullPage: true });
      await p.evaluate(`sessionStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(v1)})`);
      await p.click(".refb button"); await sleep(500);
      const cp = String(await p.evaluate("document.querySelector('.refb').innerText"));
      ok(cp.includes(T("pay.copied")) || cp.includes(T("pay.copyFail")), `ผลคัดลอก ${cp.slice(0, 80)}`);
      eq(errs, [], "ผิดพลาดในหน้า");
    } finally { await p.close(); }
  });
  await st("B-3", "[browser] คำตอบหาย/ล้มตอน 'โหลดยอดใหม่' (request interception ตัดคำตอบของหน้า pay เป็น 500): ไม่มี QR เก่าค้าง (หน้าผิดพลาด) · หน้าไม่ค้าง · กลับมาโหลดปกติ ⇒ QR + แถบ 'เปิดแล้ว' (คีย์รอด) · ไม่มี pageerror", async () => {
    need(); await ensureOpen(); errs.length = 0;
    const p = await open("own", 390);
    try {
      await go(p, P("/statements/pay")); ok(await p.evaluate("!!document.querySelector('[data-qr=pay]')") === true, "ไม่มี QR");
      let cut = true; await p.setRequestInterception(true);
      p.on("request", (rq) => { const u = String((rq.url as () => string)()); const nav = (rq.isNavigationRequest as () => boolean)(); if (cut && nav && u.includes("/statements/pay")) void (rq.respond as (x: unknown) => Promise<void>)({ status: 500, headers: { "content-type": "text/html" }, body: "<html><body>upstream error</body></html>" }); else void (rq.continue as () => Promise<void>)(); });
      await p.click(".payq a.btn").catch(() => undefined); await sleep(1500);
      ok(await p.evaluate("!!document.querySelector('[data-qr=pay]')") === false, "QR เก่ายังแสดงหลังคำตอบล้ม");
      cut = false; await go(p, P("/statements/pay")); await p.waitForSelector(".pseen", { timeout: 15_000 });
      ok(await p.evaluate("!!document.querySelector('[data-qr=pay]')") === true, "โหลดใหม่ไม่ได้ QR");
      eq(errs.filter((e) => !/500|upstream/i.test(e)), [], "ผิดพลาดในหน้า");
    } finally { await p.close(); }
  });
  await st("B-4", "[browser] หัวจอ: 1440 หน้าใบแจ้งยอด/แผงจ่าย ⇒ .dtop แสดง + เมนู 'ใบแจ้งยอด' aria-current · .agtop/.tabs/.mh ซ่อน · ลิงก์ย้อน .mback แสดง · 390 ⇒ .dtop ซ่อน · .mh + แถบล่าง (สรุป = ปุ่มที่เลือก · Q-19)", async () => {
    need(); const p = await open("own", 1440);
    try {
      for (const path of ["/statements", "/statements/pay"]) {
        await go(p, P(path));
        eq([await disp(p, ".dtop"), await disp(p, ".agtop"), await disp(p, ".tabs"), await disp(p, ".mh")], ["flex", "none", "none", "none"], `1440 ${path}`);
        eq(String(await p.evaluate(`(document.querySelector('.dtop nav a[aria-current="page"]') || {}).textContent || ""`)), T("nav.statements"), "เมนูที่เลือก");
      }
      ok(await disp(p, ".mback") !== "none", "ลิงก์ย้อน");
    } finally { await p.close(); }
    const m = await open("own", 390);
    try {
      await go(m, P("/statements"));
      eq([await disp(m, ".dtop"), await disp(m, ".mh")].map((x) => x !== "none" && x !== "missing"), [false, true], "390");
      eq(String(await m.evaluate(`(document.querySelector('.tabs a[aria-current="page"]') || {}).getAttribute?.("href") || ""`)), P(), "แถบล่าง");
    } finally { await m.close(); }
  });
  await st("B-5", "[browser] พิมพ์ A4 (05ค-2c · @page stA4): สื่อ print ⇒ .stprint แสดง · ตัวใบบนจอ/หัว/เมนูซ่อน · PDF A4 = 1 หน้า · หน้าจอปกติ .stprint ซ่อน", async () => {
    need(); ok(firstOpen, "ไม่มีใบ"); const p = await open("own", 1440);
    try {
      await go(p, P(`/statements/${firstOpen}`));
      eq(await disp(p, ".stprint"), "none", "บนจอ");
      await p.emulateMediaType("print");
      eq([await disp(p, ".stprint"), await disp(p, ".stg"), await disp(p, ".dtop")], ["block", "none", "none"], "สื่อพิมพ์");
      const pdf = Buffer.from(await p.pdf({ format: "A4", preferCSSPageSize: true, printBackground: false }));
      const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page(?!s)/g) ?? []).length; eq(pages, 1, "จำนวนหน้า PDF");
      mkdirSync(SHOTS, { recursive: true }); writeFileSync(join(SHOTS, "statement-a4.pdf"), pdf); await p.screenshot({ path: join(SHOTS, "print-a4-1440.png"), fullPage: true });
      if (ST.void) { await p.emulateMediaType(null); await go(p, P(`/statements/${ST.void}`)); await p.emulateMediaType("print"); eq(await disp(p, "[data-void-print]"), "block", "ใบ VOID ตอนพิมพ์ (m3)"); }
    } finally { await p.close(); }
  });

  await st("B-6", "[browser] QR ค้างเมื่อย้อนกลับ (m2): เปิดแผงจ่าย → กดลิงก์ 'ดูใบแจ้งยอด' (Link) → ร้านบันทึกรับเงินบางส่วนผ่านบริการ → รอ > 60 วิ → กดย้อนกลับ ⇒ ยอดบนแผงเปลี่ยนเป็นยอดใหม่ของบริการเอง (router.refresh) ไม่ค้างยอดเดิม", async () => {
    need(); const pay0 = await ensureOpen(); errs.length = 0;
    const p = await open("own", 1440);
    try {
      await go(p, P("/statements/pay")); eq(String(await p.evaluate("document.querySelector('[data-amount=pay]').textContent")), B2(pay0.amountSatang), "ยอดก่อน");
      await p.click(".payx a.lnk"); await p.waitForSelector("tr[data-st]", { timeout: 20_000 });
      const r = await receipt(10_000); ok(r.ok === true, `รับเงินบางส่วน ${fmt(r)}`);
      const p1 = R(R(await svc("portalPay", "own", {})).pay); ok(p1.amountSatang && num(p1.amountSatang) !== num(pay0.amountSatang), `ยอดบริการไม่เปลี่ยน ${fmt(p1)}`);
      await sleep(62_000);
      await (p.goBack as (o?: unknown) => Promise<unknown>)({ waitUntil: "networkidle0" });
      let now = ""; for (let i = 0; i < 40; i++) { now = String(await p.evaluate("(document.querySelector('[data-amount=pay]') || {}).textContent || ''")); if (now === B2(p1.amountSatang)) break; await sleep(500); }
      eq(now, B2(p1.amountSatang), "ยอดหลังย้อนกลับ (ต้องเป็นยอดใหม่)");
      eq(errs, [], "ผิดพลาดในหน้า");
    } finally { await p.close(); }
  });
  // H-8 รันหลังกลุ่ม B (ร้านรับเงินครบ ⇒ ไม่มีใบค้างให้แผงจ่ายของ B-2/B-3 และออกใบงวดย้อนหลังใหม่ไม่ได้ · PERIOD_BEFORE_LAST)
  await st("H-8", "[http · รันท้ายสุด] จ่ายจริง (ร้านบันทึกรับเงินผ่านบริการร้านเท่ายอดใน QR): แผงจ่าย ⇒ 'ไม่มียอดค้างให้จ่ายตอนนี้' (NOTHING_DUE) + ทางไปต่อ · รายการใบไม่มีปุ่มจ่าย · สถานะ/คงเหลือ = บริการ · ฐาน: แถวรับเงิน 1 แถว · ยอดเท่า QR · บล็อก NO_RECEIVER (ถอดผู้รับชั่วคราว) ⇒ ข้อความ + 'ติดต่อร้านตามช่องทางที่ร้านแจ้ง'", async () => {
    need(); const p = await svc("portalPay", "own", {}); const pay = R(p.pay); ok(num(pay.amountSatang) > 0, `ไม่มียอดค้าง ${fmt(p)}`);
    // NO_RECEIVER ก่อน (ยังมีใบค้าง)
    const pp = await q<Rec>(`SELECT * FROM "PaymentProfile" WHERE "tenantId" = $1`, [fx!.tA]);
    try {
      await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [fx!.tA]);
      const b = await svc("portalPay", "own", {});
      const m = text(mainOf(await page200(P("/statements/pay"))));
      ok(b.ok === true && !b.pay && m.includes(T(`pay.b.${String(b.block)}`)) && m.includes(T("pay.contactShop")) && !m.includes(B2(pay.amountSatang)), `NO_RECEIVER ${fmt(b)}`);
    } finally {
      for (const r of pp) { const ks = Object.keys(r); await q(`INSERT INTO "PaymentProfile" (${ks.map((k) => `"${k}"`).join(", ")}) VALUES (${ks.map((_, i) => `$${i + 1}`).join(", ")})`, ks.map((k) => { const x = r[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; })); }
    }
    const l0 = await ledgerCount();
    const r = await receipt(num(pay.amountSatang)); ok(r.ok === true, `recordAgentReceipt ${fmt(r)}`);
    eq(await ledgerCount(), l0 + 1, "แถวรับเงิน");
    const p2 = await svc("portalPay", "own", {}); eq([p2.ok, p2.pay ?? null, p2.block], [true, null, "NOTHING_DUE"], "บริการหลังจ่าย");
    const m = mainOf(await page200(P("/statements/pay"))); ok(/data-block="NOTHING_DUE"/.test(m) && text(m).includes(T("pay.b.NOTHING_DUE")) && m.includes(`href="/agent/${fx!.SA}/statements"`) && !/data-qr=/.test(m), "ฉาก NOTHING_DUE");
    const ls = await svc("portalStatements", "own", {}); const lm = mainOf(await page200(P("/statements")));
    ok(!lm.includes(`href="/agent/${fx!.SA}/statements/pay"`), "ปุ่มจ่ายยังอยู่หลังจ่ายครบ");
    for (const it of A(ls.items)) if (it.status !== "VOID") ok(text(lm).includes(N2(it.outstandingSatang)) && text(lm).includes(T(`st.s.${String(it.status)}`)), `${String(it.code)} หลังจ่าย`);
    console.log(`     ℹ️ หลังจ่าย: ${A(ls.items).map((x) => `${String(x.code)}=${String(x.status)}`).join(" · ")}`);
    mkdirSync(SHOTS, { recursive: true });
    for (const w of [390, 1024, 1440]) { const pg2 = await open("own", w); try { await go(pg2, P("/statements/pay")); await pg2.screenshot({ path: join(SHOTS, `pay-nothing-due-${w}.png`), fullPage: true }); } finally { await pg2.close(); } }
  });

  const fail = cks.filter((c) => c.res === "FAIL").length, pass = cks.filter((c) => c.res === "PASS").length, skip = cks.filter((c) => c.res === "SKIP").length;
  console.log(`\n===== ${LABEL}: ผ่าน ${pass} · พัง ${fail} · ข้าม ${skip} (รวม ${cks.length}) =====`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: pass, failed: cks.filter((c) => c.res === "FAIL").map((c) => c.id), skipped: cks.filter((c) => c.res === "SKIP").map((c) => c.id), fixtureNotes: fxNote })}`);
  exitCode = fail ? 1 : 0;
} catch (e) {
  console.error(`🔴 ${LABEL}: ${errMsg(e)}`);
  exitCode = 1;
} finally {
  try { const b = browser as Rec | null; if (b) await (b.close as () => Promise<void>)(); } catch { /* */ }
  try { proxy?.close(); } catch { /* */ }
  try { rmSync(`/root/snap/chromium/common/a23b2-prof-${process.pid}`, { recursive: true, force: true }); } catch { /* */ }
  if (fx) await dropPortalFixture();
  await pool?.end().catch(() => undefined);
  process.exit(exitCode);
}
