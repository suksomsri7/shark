// QC — TRIPS A2.2 รอบ b · จอการจองของพอร์ทัลเอเจนซี่ (04จ–04ซ) บนเซิร์ฟเวอร์จริง + เบราว์เซอร์ — ข้อสอบรอบ 0 (เขียนก่อนสร้าง)
// oracle ของผู้เขียนข้อสอบ — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบ: ledger/trips-briefs/A2.2.md (มติรอบ 1–4 · รอบ 4 ชี้ขาด: Q1–Q12 · D1 D2 D3 D4 D5 D7 D12) · สเปก ledger/design-trips/04e-agent-bookings.md (ฉาก E1–E9 F1–F15 G1–G10 H1–H4 · §6 ข้อความ)
// ส่วนเสริมบริการ = scripts/qc-trips-a2.2b-svc.mts (ชุดนี้ตรวจจอ)
//
// ═══════════════ สัญญาจอ (SN-UI) — ผู้สร้างทำตาม ═══════════════
// เส้นทาง: /agent/[shop]/bookings (E · ?s=<ตัวกรอง> ?q=<คำค้น> ?from=&to=) · /agent/[shop]/bookings/[code] (F · ?p=<passengerId> ฟอร์ม · ?new=1 เพิ่งจอง)
//          /agent/[shop]/bookings/[code]/voucher (G · ?lang=th|en) · /agent/[shop]/logo (G8 G9) · /agent/[shop] (H · ?alerts=all) — ทุกหน้า agentPage + metadata + requireAgentShop
// ข้อความ: คีย์ตามสเปก §6 ใต้ `portal.` ใน src/messages/{th,en}/agent.json (bk.* bd.* px.* vc.* logo.* al.*) — ข้อสอบอ่านค่าจริงจากไฟล์ (ไม่ฝังคำ)
// โครง HTML ที่ข้อสอบใช้ (คลาสตามสเปก §4 + ชื่อช่อง): แถวการจอง `a.bk` (href ไปรายละเอียด) · ชิปตัวกรอง `.fch a` · ช่องค้นหา `.srch input` · แถวผู้เดินทาง `.px`
//   ฟอร์มผู้เดินทาง: input/select มี `name` = คีย์ช่อง (fullName nationality … pickupHotel docNumber) · ปุ่มบันทึก `button[type=submit]` · ข้อความผิดพลาด `.errl` หรือ `.note.dg` หรือ `.toast`
//   วอเชอร์: `.vch` (ตัววอเชอร์) · `.vqr` (QR · มีเฉพาะ VALID) · `.vtool` (แถบเครื่องมือ · ปุ่มพิมพ์อยู่ในนี้) · โลโก้ `.vlg img` · โลโก้: `input[type=file]` เฉพาะ OWNER/ADMIN
//   แจ้งเตือนหน้าสรุป `.al` (≤ 3 แถว + ลิงก์ `?alerts=all`) · แถบล่าง `.tabs a[href$="/bookings"]`
// OC-U1 ชื่อ `name` ของช่องฟอร์ม = คีย์ช่องของบริการ (สเปกไม่ระบุ — ข้อสอบต้องหาช่องได้แน่นอน) · OC-U2 ปุ่มพิมพ์ปิด = attribute `disabled` (หรือ aria-disabled="true")
// OC-U3 ไม่มีชื่อแพลตฟอร์ม = ไม่มีคำ "shark" (ไม่สนตัวพิมพ์) และไม่มี host ของ APP_URL ในข้อความที่มองเห็นของวอเชอร์/หน้าตั้งโลโก้
//
// ป้าย: [code] อ่านซอร์ส/ข้อความ · [http] ยิงหน้า (SSR) บนเซิร์ฟเวอร์ QC · [browser] chromium (playwright-core) ผ่านพร็อกซีของข้อสอบ
//   [http]/[browser] ต้องมี --base http://127.0.0.1:<port> (หรือ QC_BASE_URL) — ไม่มี ⇒ SKIP แบบชุด a2.1b (ไม่นับ) · ภาพถ่ายเก็บที่ /root/trips-runs/a22b-shots/
// ผล: ✅ · 🚧 ยังไม่สร้าง (ไฟล์/คีย์ข้อความยังไม่มี) · ❌ พัง · ⏭️ SKIP เฉพาะไม่มี --base
// 🔴 ฟิกซ์เจอร์ = buildPortalFixture ของ qc-trips-a2.1b (ร้าน `trips-a21b-*`) + สถานะเพิ่มของชุดนี้ · ลบใน finally
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.2b.mts --base http://127.0.0.1:3244 [--app-url <url>]
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.2b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const SHOTS = "/root/trips-runs/a22b-shots";
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
type Res = "PASS" | "FAIL" | "NOTBUILT" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
function ok(c: unknown, why: string): asserts c { if (!c) throw new AssertFail(why); }
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  try { await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : e instanceof NotBuilt ? "NOTBUILT" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ "} [${id}] ${name}${why ? ` — ${res === "SKIP" ? "SKIP: " : res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const section = (g: string, t: string) => console.log(`\n── ${g}: ${t} ──`);
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const walkFiles = (dir: string, out: string[] = []): string[] => {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const e of readdirSync(abs)) { const p = join(abs, e); if (statSync(p).isDirectory()) walkFiles(relative(ROOT, p), out); else if (/\.(tsx?|css)$/.test(e)) out.push(relative(ROOT, p).split("\\").join("/")); }
  return out;
};
const HOUR = 3_600_000, DAY = 86_400_000;

// ═══════════════ ข้อความ (ค่าจริงจาก messages) ═══════════════
const flat = (o: unknown, pre = ""): Record<string, string> => { const out: Record<string, string> = {}; for (const [k, v] of Object.entries(R(o))) { const key = pre ? `${pre}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); } return out; };
const MSG = { th: flat(JSON.parse(read("src/messages/th/agent.json") || "{}")), en: flat(JSON.parse(read("src/messages/en/agent.json") || "{}")) };
/** ค่าข้อความของคีย์ (ไม่มี ⇒ ยังไม่สร้าง) */
const T = (key: string, lang: "th" | "en" = "th"): string => { const v = MSG[lang][`portal.${key}`]; if (typeof v !== "string" || !v.trim()) throw new NotBuilt(`ไม่มีข้อความ portal.${key} (${lang})`); return v; };
/** ส่วนคงที่ที่ยาวที่สุดของข้อความ (ตัดตัวแปร/ICU) — ใช้หาบนจอ */
const lit = (s: string): string => s.replace(/\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, "\u0000").split("\u0000").map((x) => x.trim()).sort((a, b) => b.length - a.length)[0] ?? "";
const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

// ═══════════════ เส้นทาง/ไฟล์ ═══════════════
const APP = "src/app/agent/[shop]";
const ROUTES = [`${APP}/bookings/page.tsx`, `${APP}/bookings/[code]/page.tsx`, `${APP}/bookings/[code]/voucher/page.tsx`, `${APP}/logo/page.tsx`];

let pool: pg.Pool | null = null;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => { if (!pool) pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 }); return (await pool.query<T>(sql, p)).rows; };

let exitCode = 1;
let fx: PortalFixture | null = null, fxErr = "";
const X: Record<string, string> = {}; // รหัส/ไอดีของสถานะเพิ่ม
let browser: Rec | null = null; let proxy: import("node:http").Server | null = null;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี — [http]/[browser] = SKIP)"} =====`);

  // ═══════════════ C. ซอร์ส/ข้อความ (ไม่ต้องมีเซิร์ฟเวอร์) ═══════════════
  section("C", "ซอร์ส · ข้อความ th/en");
  await st("C-1", "[code] เส้นทางครบ 4 หน้า (รายการ · รายละเอียด · วอเชอร์ · โลโก้) = export default agentPage + metadata + requireAgentShop · ไม่เพิ่มเส้นทางแจ้งเตือน (Q1)", () => {
    const miss = ROUTES.filter((f) => !existsSync(join(ROOT, f))); if (miss.length) throw new NotBuilt(`ไม่มี ${miss.join(", ")}`);
    eq(ROUTES.filter((f) => { const s = strip(read(f)); return !/export\s+default\s+agentPage\(/.test(s) || !/export const metadata/.test(s) || !/requireAgentShop\(/.test(s); }), [], "หน้าไม่ผ่านโครง");
    eq(existsSync(join(ROOT, `${APP}/alerts`)), false, "เส้นทางแจ้งเตือนใหม่");
  });
  const KEYS = ["nav.bookings", "bk.title", "bk.search", "bk.f.ALL", "bk.f.HOLD", "bk.f.NAMES_MISSING", "bk.f.ACTIVE", "bk.f.CANCELLED", "bk.shopTime", "bk.noCode", "bk.namesMissing", "bk.new", "bk.payBy", "bk.more", "bk.notFound", "bk.empty.ALL", "bk.empty.CANCELLED", "bk.empty.q",
    "bd.remit", "bd.comm", "bd.onlyYou", "bd.payNowTitle", "bd.start", "bd.fs.PENDING", "bd.fs.SUBMITTED", "bd.fs.NEEDS_FIX", "bd.fs.VERIFIED", "bd.voucher", "bd.closed", "bd.cancelled", "bd.depCancelled", "bd.acctNoPax",
    "px.save", "px.saveHotel", "px.limited", "px.hotelNoClear", "px.err.CUTOFF", "px.err.CLOSED", "px.err.CONTACT_SHOP", "px.err.REV", "px.docChange",
    "vc.noPrice", "vc.print", "vc.st.NOT_YET", "vc.st.CANCELLED", "vc.st.EXPIRED", "vc.st.DEPARTURE_CANCELLED", "vc.st.TRAVELLED", "vc.k.code", "vc.k.trip", "vc.k.operator",
    "logo.err.LOGO_TYPE", "logo.err.LOGO_SIZE", "al.title", "al.all", "al.fail"];
  await st("C-2", `[code] ข้อความ th/en ครบ ${KEYS.length} คีย์หลักของสเปก §6 · ทุกคีย์ portal.* มีคู่ th/en ไม่ว่าง ตัวแปรตรงกัน · ไม่มีชื่อแพลตฟอร์ม (shark/host ของ APP_URL) ในข้อความ portal`, async () => {
    const miss = KEYS.filter((k) => !MSG.th[`portal.${k}`] || !MSG.en[`portal.${k}`]); if (miss.length) throw new NotBuilt(`ยังไม่มี ${miss.slice(0, 6).join(", ")}${miss.length > 6 ? ` …(${miss.length})` : ""}`);
    const pk = (o: Record<string, string>) => Object.keys(o).filter((k) => k.startsWith("portal."));
    eq([pk(MSG.th).filter((k) => !(k in MSG.en)), pk(MSG.en).filter((k) => !(k in MSG.th))], [[], []], "คีย์ไม่คู่");
    const ph = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
    eq(pk(MSG.th).filter((k) => !isDeepStrictEqual(ph(MSG.th[k]), ph(MSG.en[k]))), [], "ตัวแปรไม่ตรง");
    const host = new URL(String(R(R(await import("@/lib/env" as string)).env).APP_URL)).hostname;
    eq(pk(MSG.th).concat(pk(MSG.en)).filter((k) => /shark/i.test(MSG.th[k] ?? "") || /shark/i.test(MSG.en[k] ?? "") || (host !== "localhost" && ((MSG.th[k] ?? "").includes(host) || (MSG.en[k] ?? "").includes(host)))), [], "ชื่อแพลตฟอร์ม");
  });
  await st("C-3", "[code] หน้าวอเชอร์เรียกบริการ portalVoucher ตัวเดียว (ไม่มี portalBooking · ไม่มีเวลาโอน Q6) · หน้า/คอมโพเนนต์ใหม่ไม่คำนวณเงิน (ไม่มี ± * / บนช่อง *Satang · ไม่มี .reduce บนเงิน)", () => {
    const v = strip(read(`${APP}/bookings/[code]/voucher/page.tsx`)); if (!v) throw new NotBuilt("ไม่มีหน้าวอเชอร์");
    const ui = [...walkFiles(`${APP}/bookings`), ...walkFiles(`${APP}/logo`), ...walkFiles("src/app/agent/_ui"), ...walkFiles("src/components/agent")].filter((f) => /\.tsx?$/.test(f));
    const vfiles = ui.filter((f) => /voucher/i.test(f)).map((f) => strip(read(f))).join("\n") + v;
    const bad: string[] = [];
    if (!/portalVoucher\(/.test(vfiles)) bad.push("ไม่เรียก portalVoucher");
    if (/portalBooking\(/.test(vfiles)) bad.push("หน้าวอเชอร์เรียก portalBooking");
    for (const f of ui) { const s = strip(read(f)); for (const m of s.matchAll(/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/g)) bad.push(`${f}: ${m[0]}`); for (const m of s.matchAll(/\.reduce\([^)]*Satang/g)) bad.push(`${f}: ${m[0]}`); }
    ok(/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/.test("x = a.remitSatang - b.commissionSatang") && !/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/.test("baht(n.remitSatang)"), "ตัวควบคุม regex");
    eq(bad, [], "ผิด");
  });
  await st("C-4", "[code] แถบล่าง 'การจอง' เป็นลิงก์ /bookings (ไม่ปิดแล้ว) · ข้อความ home.upcomingSoon ไม่ถูกใช้ · หน้าผลจอง (portal-book.tsx) พาไป /bookings/<รหัส>?new=1 ด้วย router.replace (Q2) · หน้ารายละเอียดลบ ?new=1 ด้วย router.replace (Q12)", () => {
    const nav = strip(read("src/app/agent/_ui/portal-nav.tsx")), bk = strip(read("src/app/agent/_ui/portal-book.tsx"));
    const det = walkFiles(`${APP}/bookings`).concat(walkFiles("src/app/agent/_ui")).map((f) => strip(read(f))).join("\n");
    if (!/\/bookings/.test(nav)) throw new NotBuilt("แถบล่างยังไม่ลิงก์ /bookings");
    const ui = walkFiles("src/app/agent").map((f) => strip(read(f))).join("\n");
    eq([/router\.replace\([^)]*\/bookings\/[^)]*new=1/.test(bk), /\bupcomingSoon\b/.test(ui), /router\.replace\(/.test(det) && /new/.test(det)], [true, false, true], "ทางเพิ่งจอง");
  });

  // ═══════════════ ฟิกซ์เจอร์ (เฉพาะเมื่อมีเซิร์ฟเวอร์) ═══════════════
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const S = R(await import("@/lib/core/settings" as string));
  const PX = R(await import("@/lib/modules/trips/passengers" as string));
  const fmtB = R(await import("@/lib/ui/money" as string)).formatBaht as (s: number, o?: { decimals?: boolean }) => string;
  let ownerA = "", unitTz = "Asia/Bangkok";
  const svc = async (f: string, tag: string, input: Rec): Promise<Rec> => R(await (AU[f] as AnyFn)(fx!.tok[tag], { shopSlug: fx!.SA, ...input }));
  if (BASE_URL) {
    try {
      fx = await buildPortalFixture();
      ownerA = String((await q<{ u: string }>(`SELECT "userId" AS u FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [fx.tA]))[0]?.u ?? "");
      const setV = async (changes: Rec[]) => { const r = R(await (S.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: ownerA }, { tenantId: fx!.tA }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings ${fmt(r)}`); };
      await setV([{ key: "trips.pax.fields", scope: "UNIT", scopeId: fx.uA, value: { fullName: "REQUIRED", nationality: "REQUIRED", dob: "REQUIRED", sex: "OPTIONAL", docType: "REQUIRED", docNumber: "REQUIRED", docExpiry: "REQUIRED", phone: "OPTIONAL", birthPlace: "OFF", certLevel: "OFF", diveCount: "OFF", lastDiveAt: "OFF", finSize: "OFF", allergies: "OFF", pickupHotel: "OPTIONAL" } },
        { key: "trips.pax.passportCutoffDays", scope: "UNIT", scopeId: fx.uA, value: { domestic: 3, crossBorder: 21 } }]);
      // ผู้ใช้ ADMIN (ตั้งโลโก้ได้) — ตัวตนเดียวกับบัญชี A
      const idn = String((await q<{ i: string }>(`SELECT "identityId" AS i FROM "AgentAccount" WHERE id = $1`, [fx.acc.A]))[0]?.i ?? "");
      const userId = `a21bqcadm${hex(5)}`, email = `trips-a21b-adm-${hex(3)}@example.test`;
      await q(`INSERT INTO "AgentUser" (id, "identityId", "displayName", role, status, "updatedAt") VALUES ($1, $2, 'ผู้ดูแล ทดสอบ', 'ADMIN', 'ACTIVE', now())`, [userId, idn]);
      await q(`INSERT INTO "AgentLogin" (id, "agentUserId", kind, "providerId", subject, "verifiedAt") VALUES ($1, $2, 'EMAIL', 'email', $3, now())`, [`a21bqclg${hex(5)}`, userId, email]);
      await q(`INSERT INTO "AgentAccountMember" (id, "tenantId", "agentAccountId", "agentUserId", role, active, "addedByAgentUserId", "updatedAt") VALUES ($1, $2, $3, $4, 'ADMIN', true, $4, now())`, [`a21bqcmem${hex(5)}`, fx.tA, fx.acc.A, userId]);
      const mails: { to: string; code: string }[] = [];
      const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
      const meta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`, userAgent: "qca22b", deps });
      const r1 = R(await (AU.requestAgentLoginCode as AnyFn)({ email }, meta())); const code = mails.find((m) => m.to === email)?.code;
      const r2 = R(await (AU.verifyAgentLoginCode as AnyFn)({ email, codeId: r1.codeId, code }, meta())); ok(r2.ok === true, `ADMIN ล็อกอิน ${fmt(r2)}`); fx.tok.adm = String(r2.token);
      // การจองสถานะต่าง ๆ ผ่านตัวห่อ (portalQuote → portalBook) + ตั้งสถานะตรง
      const fk = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
      const pb = async (dep: string, qty: number, ref = "PTD-QC22"): Promise<{ id: string; code: string }> => {
        const pax = [{ paxTypeId: fx!.prod.R.pt.ADULT, qty }];
        const qv = await svc("portalQuote", "own", { departureId: dep, pax }); ok(qv.ok === true, `quote ${fmt(qv)}`);
        const b = await svc("portalBook", "own", { departureId: dep, pax, booker: { name: "Jonas Weber", phone: "+49151000221" }, agentRef: ref, expectedRemitSatang: qv.expectedRemitSatang, formKey: fk() }); ok(b.ok === true, `book ${fmt(b)}`);
        return { id: String(b.bookingId), code: String(b.code) };
      };
      const mk = async (k: string, dep: string, qty: number) => { const r = await pb(dep, qty); X[k] = r.code; X[`${k}Id`] = r.id; };
      await mk("names", fx.dep.R5, 2); await mk("can", fx.dep.R6, 1); await mk("dc", fx.dep.R7, 1); await mk("trv", fx.dep.R8, 1); await mk("pn", fx.dep.R6, 1); await mk("pax", fx.dep.R6, 3); await mk("soon", fx.dep.R2, 1); await mk("closed", fx.dep.R7, 1);
      await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'QCSECRET ภายใน' WHERE id = $1`, [X.canId]);
      await q(`INSERT INTO "TripDepartureCancelOutcome" (id, "tenantId", "unitId", "departureId", "bookingId", choice, "by", consent, at, "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, $5, 'PENDING', 'SYSTEM_DEFAULT', NULL, now(), now(), now())`, [`a21bqcoc${hex(5)}`, fx.tA, fx.uA, fx.dep.R7, X.dcId]);
      await q(`UPDATE "TripBooking" SET status = 'TRAVELLED', "travelledAt" = now() WHERE id = $1`, [X.trvId]);
      await q(`UPDATE "TripBooking" SET status = 'HOLD', "payMethod" = 'PAY_NOW' WHERE id = $1`, [X.pnId]);
      await q(`UPDATE "TripBooking" SET status = 'EXPIRED' WHERE id = $1`, [X.closedId]);
      // ผู้เดินทางของ pax: เตรียมช่องทางเอเจนซี่ · [0] เอเจนซี่กรอกเอง (FULL) · [1] พนักงานกรอก (LIMITED) · [2] เอเจนซี่กรอกครบ → ร้าน NEEDS_FIX
      const pr = await svc("portalPaxPrepare", "own", { code: X.pax }); ok(pr.ok === true, `prepare ${fmt(pr)}`);
      const ids = (pr.passengerIds as string[]) ?? []; X.p0 = ids[0]; X.p1 = ids[1]; X.p2 = ids[2];
      const save = async (pid: string, fields: Rec, tag = "own") => { const rev = num(R((await q<Rec>(`SELECT answers FROM "TripPassenger" WHERE id = $1`, [pid]))[0]?.answers).rev ?? 0) || 0; const r = await svc("portalPaxSave", tag, { code: X.pax, passengerId: pid, expectedRev: rev, idempotencyKey: `qcA22b${hex(6)}`, fields }); ok(r.ok === true, `save ${fmt(r)}`); };
      await save(X.p0, { fullName: "Agent Filled", dob: "1988-02-03", phone: "+66877001122" });
      const staff = { tenantId: fx.tA, unitId: fx.uA, channel: "COUNTER", actor: { kind: "STAFF", userId: ownerA }, now: new Date(), locale: "th" };
      const s1 = R(await (PX.updateTripPassenger as AnyFn)(staff, { passengerId: X.p1, idempotencyKey: `qcA22b${hex(6)}`, expectedRev: 0, fields: { fullName: "Staff Filled", phone: "+66877009988" } })); ok(s1.ok === true, `staff ${fmt(s1)}`);
      await save(X.p2, { fullName: "Needs Fix Person", nationality: "TH", dob: "1990-01-01", docType: "PASSPORT", docNumber: "NF1234567", docExpiry: "2033-01-01" });
      const rv2 = num(R((await q<Rec>(`SELECT answers FROM "TripPassenger" WHERE id = $1`, [X.p2]))[0]?.answers).rev ?? 0);
      const nf = R(await (PX.setPassengerFormStatus as AnyFn)(staff, { passengerId: X.p2, expectedRev: rv2, status: "NEEDS_FIX", fixReason: "NAME_MISMATCH" })); ok(nf.ok === true, `NEEDS_FIX ${fmt(nf)}`);
      // soon (เดินทางอีก 2 วัน · ปิดรับ 3 วัน): เอเจนซี่ใส่เลขเอกสารตอนปิดรับ 0 วัน แล้วคืน 3 วัน
      const ps = await svc("portalPaxPrepare", "own", { code: X.soon }); X.s0 = String(((ps.passengerIds as string[]) ?? [])[0] ?? "");
      try { await setV([{ key: "trips.pax.passportCutoffDays", scope: "UNIT", scopeId: fx.uA, value: { domestic: 0, crossBorder: 0 } }]); const r = await svc("portalPaxSave", "own", { code: X.soon, passengerId: X.s0, expectedRev: 0, idempotencyKey: `qcA22b${hex(6)}`, fields: { fullName: "Soon Person", docNumber: "SN7654321" } }); ok(r.ok === true, `soon ${fmt(r)}`); }
      finally { await setV([{ key: "trips.pax.passportCutoffDays", scope: "UNIT", scopeId: fx.uA, value: { domestic: 3, crossBorder: 21 } }]); }
      // ช่องผู้เดินทางของการจองที่ปิดแล้ว (หมดอายุ) — ร้านสร้างช่องก่อนปิด
      const ec = R(await (PX.ensurePassengerSlots as AnyFn)(staff, { bookingId: X.closedId })); void ec;
      unitTz = String(R((await q<Rec>(`SELECT settings FROM "BusinessUnit" WHERE id = $1`, [fx.uA]))[0]?.settings).timezone ?? "Asia/Bangkok");
    } catch (e) { fxErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${fxErr}`); }
  }
  const need = (): PortalFixture => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); ok(fx && !fxErr, `ไม่มีฟิกซ์เจอร์ (${fxErr})`); return fx as PortalFixture; };
  const HTTP_ORIGIN = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).origin : fx?.appOrigin ?? "");
  const HTTP_HOST = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).host : fx?.appHost ?? "");
  type HRes = { status: number; body: string; location: string };
  const page = async (path: string, tag = "own", locale = "th"): Promise<HRes> => {
    const f = need(); const b = new URL(BASE_URL);
    const headers: Record<string, string> = { host: HTTP_HOST(), "user-agent": "Mozilla/5.0 qc-a22b", "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}`, cookie: `${f.cookieName}=${f.tok[tag]}; LOCALE=${locale}` };
    return await new Promise<HRes>((resolve, reject) => {
      const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method: "GET", headers, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8"), location: String(res.headers.location ?? "") })); });
      rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout"))); rq.end();
    });
  };
  const P = (rest: string) => `/agent/${fx!.SA}${rest}`;
  const page200 = async (path: string, tag = "own", locale = "th"): Promise<string> => { const r = await page(path, tag, locale); if (r.status === 404 && !ROUTES.every((f) => existsSync(join(ROOT, f)))) throw new NotBuilt(`หน้า ${path} ยังไม่มี`); ok(r.status === 200, `${path}: HTTP ${r.status}`); return r.body; };
  const codesIn = (html: string) => [...new Set([...html.matchAll(/\b(TR-\d{4}-\d{4})\b/g)].map((m) => m[1]))];
  const bkRows = (html: string) => [...html.matchAll(/<a[^>]*class="[^"]*\bbk\b[^"]*"[^>]*href="([^"]+)"|<a[^>]*href="([^"]+)"[^>]*class="[^"]*\bbk\b[^"]*"/g)].map((m) => m[1] ?? m[2] ?? "");
  const moneyForms = async (bookingId: string): Promise<string[]> => {
    const b = (await q<Rec>(`SELECT "grossSatang", "netToShopSatang", "commissionSatang", "passThroughSatang", "paidSatang" FROM "TripBooking" WHERE id = $1`, [bookingId]))[0] ?? {};
    return [...new Set(Object.values(b).map(num).filter((n) => n >= 1000).flatMap((n) => [fmtB(n), fmtB(n, { decimals: true }), String(n / 100), (n / 100).toLocaleString("en-US")]))];
  };

  // ═══════════════ E. รายการ (SSR) ═══════════════
  section("E", "รายการการจอง (E1–E9)");
  await st("E-1", "[http] E1 รายการ (th): มีรหัสการจองของบัญชีนี้ (เจ้าของ + ฝ่ายขาย) · ไม่มีรหัสการจองผ่านลิงก์ · ชิปตัวกรอง 5 ชิปตามข้อความ · ป้ายเวลาของร้าน · แถวถือที่แสดง bk.noCode · แต่ละแถวเป็นลิงก์ไปรายละเอียด", async () => {
    const f = need(); const html = await page200(P(`/bookings?from=${f.dates.today}&to=${f.dates.d8}`)); const tx = text(html);
    const mine = (await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "agentAccountId" = $1 AND "linkId" IS NULL AND "travelDate" BETWEEN $2 AND $3`, [f.acc.A, f.dates.today, f.dates.d8])).map((r) => r.code);
    const link = (await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "tenantId" = $1 AND "linkId" IS NOT NULL`, [f.tA])).map((r) => r.code);
    const shown = codesIn(html);
    eq([mine.filter((c) => !shown.includes(c)), link.filter((c) => shown.includes(c))], [[], []], "รหัส");
    eq(["ALL", "HOLD", "NAMES_MISSING", "ACTIVE", "CANCELLED"].filter((k) => !tx.includes(lit(T(`bk.f.${k}`)))), [], "ชิป");
    ok(tx.includes(lit(T("bk.shopTime"))) && tx.includes(lit(T("bk.noCode"))), "ป้ายเวลาของร้าน/แถวถือที่");
    ok(bkRows(html).some((h) => h.includes(`/bookings/${mine[0]}`)), "แถวไม่ใช่ลิงก์ไปรายละเอียด");
  });
  await st("E-2", "[http] E2 ?s=NAMES_MISSING: มีการจองที่ยังไม่มีช่องรายชื่อ (names) · ไม่มีการจองที่ยกเลิก (can) · ชิปขาดรายชื่ออยู่บนแถว", async () => {
    const f = need(); const html = await page200(P(`/bookings?s=NAMES_MISSING&from=${f.dates.today}&to=${f.dates.d8}`)); const c = codesIn(html);
    eq([c.includes(X.names), c.includes(X.can), text(html).includes(lit(T("bk.namesMissing")))], [true, false, true], "ขาดรายชื่อ");
  });
  await st("E-3", "[http] E3 ?q=<รหัส> ⇒ แถวเดียวของรหัสนั้น · ไม่มีแถวถือที่ระหว่างค้น · ?q=ไม่มีจริง ⇒ ข้อความว่างของการค้น (bk.empty.q)", async () => {
    const f = need(); const html = await page200(P(`/bookings?q=${encodeURIComponent(X.can)}&from=${f.dates.today}&to=${f.dates.d8}`));
    eq([codesIn(html), text(html).includes(lit(T("bk.noCode")))], [[X.can], false], "ค้น");
    ok(text(await page200(P(`/bookings?q=ZZNOPE999`))).includes(lit(T("bk.empty.q"))), "ไม่มีข้อความว่างของการค้น");
  });
  await st("E-4", "[http] E4/E5 ว่าง: ตัวกรอง CANCELLED ช่วงที่ไม่มีการจองยกเลิก ⇒ bk.empty.CANCELLED · ช่วงวันที่ไม่มีอะไรเลย ⇒ bk.empty.ALL · ไม่มีแถว", async () => {
    const f = need(); const far = "2027-12-01", far2 = "2027-12-20";
    const a = await page200(P(`/bookings?s=CANCELLED&from=${f.dates.d2}&to=${f.dates.d4}`)), b = await page200(P(`/bookings?from=${far}&to=${far2}`));
    eq([text(a).includes(lit(T("bk.empty.CANCELLED"))), codesIn(a).length, text(b).includes(lit(T("bk.empty.ALL"))), bkRows(b).length], [true, 0, true, 0], "ว่าง");
  });
  await st("E-5", "[http] E7 รายละเอียดของรหัสที่ไม่ใช่ของบัญชี (การจองผ่านลิงก์) ⇒ ข้อความ bk.notFound · ไม่มีข้อมูลของการจองนั้น (ชื่อผู้จอง/ยอด)", async () => {
    const f = need(); const link = (await q<{ code: string; id: string }>(`SELECT code, id FROM "TripBooking" WHERE "tenantId" = $1 AND "linkId" IS NOT NULL LIMIT 1`, [f.tA]))[0]; ok(link, "ไม่มีการจองผ่านลิงก์ในฟิกซ์เจอร์");
    const r = await page(P(`/bookings/${link.code}`)); const tx = text(r.body);
    if (r.status === 404 && !existsSync(join(ROOT, ROUTES[1]))) throw new NotBuilt("ไม่มีหน้ารายละเอียด");
    eq([tx.includes(lit(T("bk.notFound"))), /ผู้จอง ลิงก์/.test(tx), (await moneyForms(link.id)).filter((m) => tx.includes(m))], [true, false, []], "ไม่พบ");
  });
  await st("E-6", "[http] E9 ภาษาอังกฤษ (LOCALE=en): ชิป/ป้ายเป็นอังกฤษ · ชื่อทริปอังกฤษ (D4) · ไม่มีข้อความไทยของ portal.bk.*", async () => {
    const f = need(); const html = await page200(P(`/bookings?from=${f.dates.today}&to=${f.dates.d8}`), "own", "en"); const tx = text(html);
    const thLeak = Object.entries(MSG.th).filter(([k, v]) => k.startsWith("portal.bk.") && lit(v).length >= 6 && tx.includes(lit(v))).map(([k]) => k);
    eq([tx.includes(lit(T("bk.f.ALL", "en"))), tx.includes("Racha Yai day trip"), tx.includes("เกาะราชาใหญ่ เดย์ทริป"), thLeak.slice(0, 3)], [true, true, false, []], "อังกฤษ");
  });

  // ═══════════════ F. รายละเอียด + ฟอร์ม (SSR) ═══════════════
  section("F", "รายละเอียด · ฟอร์มผู้เดินทาง (F1–F15)");
  await st("F-1", "[http] F1 ยังไม่มีช่อง (names 2 คน): ปุ่ม bd.start · ส่วนเงินมี bd.remit + ยอดส่งร้าน = netToShopSatang (จัดรูปเดียวกับ formatBaht) + bd.onlyYou · วิธีจ่าย · ปุ่มติดต่อร้าน", async () => {
    need(); const html = await page200(P(`/bookings/${X.names}`)); const tx = text(html);
    const b = (await q<Rec>(`SELECT "netToShopSatang" FROM "TripBooking" WHERE id = $1`, [X.namesId]))[0] ?? {};
    const money = [fmtB(num(b.netToShopSatang)), fmtB(num(b.netToShopSatang), { decimals: true })];
    eq([tx.includes(lit(T("bd.start"))), tx.includes(lit(T("bd.remit"))), money.some((m) => tx.includes(m)), tx.includes(lit(T("bd.onlyYou")))], [true, true, true, true], "F1");
  });
  await st("F-2", "[http] F2 รายชื่อทีละคน (pax): ชื่อ Agent Filled · Staff Filled · Needs Fix Person · ป้ายสถานะ PENDING/NEEDS_FIX · เหตุที่ร้านขอแก้ · ไม่มีเบอร์ของแถว LIMITED (+66877009988) · ไม่มีวันเกิดเต็ม 1988-02-03/03/02/1988", async () => {
    need(); const raw = await page200(P(`/bookings/${X.pax}`)); const tx = text(raw);
    // ORACLE-EDIT r1 (ตรวจซ้ำ): ตรวจ "ต้องไม่มี" บน HTML ต้นทางทั้งก้อน (รวม RSC payload ในสคริปต์) ไม่ใช่แค่ข้อความที่มองเห็น
    eq([["Agent Filled", "Staff Filled", "Needs Fix Person"].filter((n) => !tx.includes(n)), tx.includes(lit(T("bd.fs.NEEDS_FIX"))), raw.includes("877009988"), /1988-02-03|03\/02\/1988/.test(raw)], [[], true, false, false], "F2");
  });
  await st("F-3", "[http] F3 ?new=1 ของการจอง PAY_NOW (HOLD): ป้าย bk.new · แถบ bd.payNowTitle พร้อมยอดส่งร้าน · F12 การจองยกเลิก: ไม่มีแถวคอมมิชชัน (bd.comm) · ข้อความ bd.cancelled · ไม่มีเหตุภายในร้าน QCSECRET", async () => {
    need(); const a = text(await page200(P(`/bookings/${X.pn}?new=1`))); const c = text(await page200(P(`/bookings/${X.can}`)));
    const pn = (await q<Rec>(`SELECT "netToShopSatang" FROM "TripBooking" WHERE id = $1`, [X.pnId]))[0] ?? {};
    eq([a.includes(lit(T("bk.new"))), a.includes(lit(T("bd.payNowTitle"))), [fmtB(num(pn.netToShopSatang)), fmtB(num(pn.netToShopSatang), { decimals: true })].some((m) => a.includes(m)), c.includes(lit(T("bd.comm"))), c.includes(lit(T("bd.cancelled"))), c.includes("QCSECRET")],
      [true, true, true, false, true, false], "F3/F12");
  });
  await st("F-4", "[http] F11 ฝ่ายบัญชี: ไม่มีชื่อผู้เดินทาง · มี bd.acctNoPax · ไม่มีปุ่มเริ่มกรอก · F13 รอบถูกยกเลิก (dc) ⇒ bd.depCancelled · F9 หมดอายุ (closed) ⇒ bd.closed และไม่มีปุ่มบันทึก", async () => {
    need(); const acctRaw = await page200(P(`/bookings/${X.pax}`), "acct"); const acct = text(acctRaw); const dc = text(await page200(P(`/bookings/${X.dc}`)));
    eq([/Agent Filled|Staff Filled|877001122|877009988|Needs Fix Person/.test(acctRaw), /Agent Filled/.test(await page200(P(`/bookings/${X.pax}`)))], [false, true], "ฝ่ายบัญชี: HTML ต้นทาง (ตัวบวก = เจ้าของเห็น)");
    const cl = await page200(P(`/bookings/${X.closed}`));
    eq([/Agent Filled|Staff Filled/.test(acct), acct.includes(lit(T("bd.acctNoPax"))), acct.includes(lit(T("bd.start"))), dc.includes(lit(T("bd.depCancelled"))), text(cl).includes(lit(T("bd.closed"))), /type="submit"/.test(cl)],
      [false, true, false, true, true, false], "F4/F9/F11/F13");
  });
  await st("F-5", "[http] F6 ฟอร์มแถว LIMITED (?p=p1): มีช่อง name=pickupHotel เท่านั้นที่แก้ได้ · ไม่มีช่อง fullName/dob/phone/docNumber · ไม่มีเบอร์ +66877009988 · ข้อความ px.limited · F4/F5 แถว FULL (?p=p0): มีช่อง fullName/nationality/dob/docNumber · วันเกิดปิดบัง", async () => {
    need(); const l = await page200(P(`/bookings/${X.pax}?p=${X.p1}`)), fl = await page200(P(`/bookings/${X.pax}?p=${X.p0}`));
    const names = (h: string) => [...new Set([...h.matchAll(/<(?:input|select|textarea)[^>]*\bname="(\w+)"[^>]*>/g)].filter((m) => !/\bdisabled\b|\breadonly\b/.test(m[0])).map((m) => m[1]))].sort();
    eq([names(l).filter((n) => !["pickupHotel"].includes(n)), names(l).includes("pickupHotel"), l.includes("877009988"), text(l).includes(lit(T("px.limited"))), fl.includes("877001122")], [[], true, false, true, true], "LIMITED (HTML ต้นทาง · ตัวบวก: แถว FULL มีเบอร์ของตัวเอง)");
    eq([["fullName", "nationality", "dob", "docNumber"].filter((n) => !names(fl).includes(n) && !(n === "docNumber" && text(fl).includes(lit(T("px.docChange"))))), /1988-02-03/.test(fl)], [[], false], "FULL");
  });
  await st("F-6", "[http] F7 แถว NEEDS_FIX (?p=p2): ข้อความเหตุ (NAME_MISMATCH จากข้อความ) · เลขเอกสารแสดงแค่ 4 ตัวท้าย (ไม่มี NF1234567)", async () => {
    need(); const tx = text(await page200(P(`/bookings/${X.pax}?p=${X.p2}`)));
    const fixKey = Object.keys(MSG.th).find((k) => k.startsWith("portal.") && /NAME_MISMATCH/.test(k)); if (!fixKey) throw new NotBuilt("ไม่มีข้อความเหตุ NAME_MISMATCH");
    eq([tx.includes(lit(MSG.th[fixKey])), tx.includes("NF1234567"), tx.includes("4567")], [true, false, true], "NEEDS_FIX");
  });

  // ═══════════════ G. วอเชอร์ + โลโก้ (SSR) ═══════════════
  section("G", "วอเชอร์ (G1–G7 G10) · โลโก้ (G8 G9)");
  const vpath = (code: string, lang = "th") => P(`/bookings/${code}/voucher?lang=${lang}`);
  await st("G-1", "[http] G1/G2 วอเชอร์ VALID (การจองของเจ้าของ) th/en: มี .vqr · รหัส · ชื่อเอเจนซี่ · vc.noPrice · ไม่มีค่าเงินใดของการจอง (บาท/สตางค์ทุกรูป) · ไม่มีคำคอมมิชชัน · ไม่มีชื่อแพลตฟอร์ม (OC-U3) · ไม่มีชื่อผู้จอง", async () => {
    const f = need(); const code = String((await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE id = $1`, [f.bookings[0]]))[0]?.code ?? "");
    const host = new URL(f.appOrigin).hostname; const bad: string[] = [];
    for (const lang of ["th", "en"] as const) {
      const html = await page200(vpath(code, lang)); const tx = text(html);
      if (!/class="[^"]*\bvqr\b/.test(html)) bad.push(`${lang}: ไม่มี .vqr`);
      if (!tx.includes(code) || !tx.includes("ภูเก็ตทราเวลเดสก์") || !tx.includes(lit(T("vc.noPrice", lang)))) bad.push(`${lang}: เนื้อขาด`);
      const leak = (await moneyForms(f.bookings[0])).filter((m) => tx.includes(m)); if (leak.length) bad.push(`${lang}: เงิน ${leak[0]}`);
      const sat = (await q<Rec>(`SELECT "grossSatang", "netToShopSatang", "commissionSatang", "passThroughSatang" FROM "TripBooking" WHERE id = $1`, [f.bookings[0]]))[0] ?? {};
      const rawHit = Object.values(sat).map(num).filter((n) => n >= 1000).filter((n) => new RegExp(`(^|[^0-9])${n}([^0-9]|$)`).test(html)); if (rawHit.length) bad.push(`${lang}: เลขสตางค์ใน HTML ต้นทาง ${rawHit[0]}`);
      if (tx.includes(lit(T("bd.comm", lang))) || /commission|คอมมิช/i.test(tx)) bad.push(`${lang}: คอมมิชชัน`);
      if (/shark/i.test(tx) || (host !== "localhost" && tx.includes(host))) bad.push(`${lang}: ชื่อแพลตฟอร์ม`);
      if (/Jonas|Weber/.test(tx)) bad.push(`${lang}: ชื่อผู้จอง`);
    }
    // ตัวบวก (ORACLE-EDIT r1): หน้ารายละเอียดของการจองเดียวกันต้องมียอดส่งร้าน (ตัวหาเงินทำงาน)
    const det = text(await page200(P(`/bookings/${code}`))); if (!(await moneyForms(f.bookings[0])).some((m) => det.includes(m))) bad.push("ตัวบวก: รายละเอียดไม่มียอดเงิน (ตัวหาเงินไม่กัด)");
    eq(bad, [], "วอเชอร์");
  });
  await st("G-2", "[http] G3 NOT_YET (PAY_NOW · HOLD): ป้าย vc.st.NOT_YET · ไม่มี .vqr · ปุ่มพิมพ์ปิด (OC-U2) · ไม่บอกเวลาโอน (ไม่มี bd.payNowTitle · ไม่มีเวลาหมดของ hold ในรูป HH:MM)", async () => {
    need(); const html = await page200(vpath(X.pn)); const tx = text(html);
    const exp = (await q<{ e: Date | null }>(`SELECT h."expiresAt" AS e FROM "TripHold" h WHERE h."bookingId" = $1 ORDER BY h."createdAt" DESC LIMIT 1`, [X.pnId]))[0]?.e;
    const hhmm = exp ? new Intl.DateTimeFormat("en-GB", { timeZone: unitTz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(exp) : "";
    const printBtn = [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]).find((b) => text(b).includes(lit(T("vc.print"))));
    const vh = await page200(vpath(X.pax)); const vbtn = [...vh.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map((m) => m[0]).find((b) => text(b).includes(lit(T("vc.print"))));
    eq([tx.includes(lit(T("vc.st.NOT_YET"))), /class="[^"]*\bvqr\b/.test(html), !!printBtn && /\bdisabled\b|aria-disabled="true"/.test(printBtn), tx.includes(lit(T("bd.payNowTitle"))), !!hhmm && tx.includes(hhmm), !!vbtn && !/\bdisabled\b|aria-disabled="true"/.test(vbtn)], [true, false, true, false, false, true], "NOT_YET (ตัวบวก: VALID ปุ่มพิมพ์ใช้ได้)");
  });
  await st("G-3", "[http] G4–G6 ยกเลิก / รอบถูกยกเลิก / เดินทางแล้ว ⇒ ป้ายตามสถานะ · ไม่มี .vqr · ไม่มีค่าเงิน", async () => {
    need(); const bad: string[] = [];
    for (const [k, st0] of [["can", "CANCELLED"], ["dc", "DEPARTURE_CANCELLED"], ["trv", "TRAVELLED"]] as const) {
      const html = await page200(vpath(X[k])); const tx = text(html);
      if (!tx.includes(lit(T(`vc.st.${st0}`))) || /class="[^"]*\bvqr\b/.test(html)) bad.push(k);
      if ((await moneyForms(X[`${k}Id`])).some((m) => tx.includes(m))) bad.push(`${k}: เงิน`);
    }
    eq(bad, [], "สถานะ");
  });
  await st("G-4", "[http] G8/G9 หน้าโลโก้: OWNER และ ADMIN มี input[type=file] · SALES และ ACCOUNTING ไม่มี (ดูอย่างเดียว) · ไม่มีชื่อแพลตฟอร์ม", async () => {
    need(); const out: boolean[] = [];
    for (const tag of ["own", "adm", "sal", "acct"]) { const h = await page200(P("/logo"), tag); out.push(/<input[^>]*type="file"/.test(h)); ok(!/shark/i.test(text(h)), `${tag}: ชื่อแพลตฟอร์ม`); }
    eq(out, [true, true, false, false], "สิทธิ์ตั้งโลโก้");
  });

  // ═══════════════ H. แจ้งเตือนบนหน้าสรุป (SSR) ═══════════════
  section("H", "แจ้งเตือน (H1–H4)");
  await st("H-1", "[http] H1 หน้าสรุป (เจ้าของ): การ์ด al.title · แถว .al ≤ 3 · ลิงก์ ?alerts=all · แถบล่างมีลิงก์ /bookings · ไม่มีข้อความ upcomingSoon เดิม", async () => {
    need(); const html = await page200(P(""));
    const rows = (html.match(/class="[^"]*\bal\b[^"]*"/g) ?? []).length;
    eq([text(html).includes(lit(T("al.title"))), rows >= 1 && rows <= 3, /href="[^"]*\?alerts=all"/.test(html), /<a[^>]*href="[^"]*\/bookings"/.test(html), MSG.th["portal.home.upcomingSoon"] ? text(html).includes(lit(MSG.th["portal.home.upcomingSoon"])) : false], [true, true, true, true, false], "H1");
  });
  await st("H-2", "[http] H2 ?alerts=all: มีแจ้งเตือนรอบถูกยกเลิกของ dc และร้านยกเลิกการจองของ can (รหัสในหน้า) · H3 ฝ่ายบัญชี: ไม่มีการ์ดแจ้งเตือน", async () => {
    need(); const all = await page200(P("?alerts=all")); const acct = await page200(P(""), "acct");
    eq([codesIn(all).includes(X.dc), codesIn(all).includes(X.can), text(acct).includes(lit(T("al.title"))), /class="[^"]*\bal\b/.test(acct)], [true, true, false, false], "H2/H3");
  });

  // ═══════════════ R. ตรวจซ้ำ (ORACLE-ADD r1 · โค้ด 137108fbb) ═══════════════
  section("R", "ตรวจซ้ำ: เพิ่งจอง 1 ชม. · ดูเพิ่มด้วย cursor · การจองยกเลิกไม่มีกล่องรายชื่อ · BookShell");
  const rowHtml = (html: string, code: string): string => { for (const m of html.matchAll(/<a[^>]*class="[^"]*\bbk\b[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) if (m[0].includes(`/bookings/${code}`)) return m[0]; return ""; };
  await st("R-1", "[http] ป้าย 'เพิ่งจอง' ในรายการ = จองภายใน 1 ชม. (bookedAt): แถว can (createdAt ตอนนี้) มีป้าย bk.new · แถว trv ที่ตั้ง createdAt เมื่อ 2 ชม. ก่อน ไม่มีป้าย", async () => {
    const f = need(); await q(`UPDATE "TripBooking" SET "createdAt" = now() - interval '2 hours' WHERE id = $1`, [X.trvId]);
    const html = await page200(P(`/bookings?from=${f.dates.today}&to=${f.dates.d8}`)); const nl = lit(T("bk.new"));
    const a = rowHtml(html, X.can), b = rowHtml(html, X.trv); ok(a && b, "ไม่พบแถว can/trv");
    eq([text(a).includes(nl), text(b).includes(nl)], [true, false], "เพิ่งจอง");
  });
  await st("R-2", "[http] ดูเพิ่มด้วย cursor: จองเพิ่มให้เกิน 20 แถวในช่วง · หน้า 1 + หน้าที่ตามลิงก์ 'ดูเพิ่ม' ⇒ ไม่ซ้ำ ไม่ข้าม = รหัสทั้งหมดของบัญชีในช่วง (ตามฐาน)", async () => {
    const f = need(); const rng = `from=${f.dates.today}&to=${f.dates.d8}`;
    const have = async () => (await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "agentAccountId" = $1 AND "linkId" IS NULL AND "travelDate" BETWEEN $2 AND $3`, [f.acc.A, f.dates.today, f.dates.d8])).map((r) => r.code);
    const fk = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
    for (let i = 0; (await have()).length <= 22 && i < 20; i++) { const dep = f.dep[`P${2 + (i % 7)}`]; const pax = [{ paxTypeId: f.prod.P.pt.ADULT, qty: 1 }]; const qv = await svc("portalQuote", "own", { departureId: dep, pax }); const b = await svc("portalBook", "own", { departureId: dep, pax, booker: { name: "Jonas Weber" }, agentRef: `PG-${i}`, expectedRemitSatang: qv.expectedRemitSatang, formKey: fk() }); ok(b.ok === true, `จองเพิ่ม ${fmt(b)}`); }
    const want = (await have()).sort(); const seen: string[] = []; let path = P(`/bookings?${rng}`);
    for (let i = 0; i < 6 && path; i++) {
      const html = await page200(path); seen.push(...bkRows(html).map((h) => h.split("/bookings/")[1]?.split(/[?#"]/)[0] ?? "").filter((c) => /^TR-/.test(c)));
      const more = [...html.matchAll(/<a[^>]*href="([^"]*cursor=[^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].find((m) => text(m[2]).includes(lit(T("bk.more"))));
      path = more ? more[1].replace(/&amp;/g, "&").replace(/^https?:\/\/[^/]+/, "") : "";
    }
    eq([seen.length, [...new Set(seen)].length, [...new Set(seen)].sort()], [want.length, want.length, want], "หน้า");
  });
  await st("R-3", "[http] การจองที่ร้านยกเลิก: ไม่มีกล่องรายชื่อผู้เดินทาง (ไม่มี bd.pax · ไม่มี bd.start · ไม่มีแถว .px) — ผู้สร้างยอมรับว่ายังแสดง '0 จาก N' (ต้องแก้ในรอบแก้)", async () => {
    need(); const html = await page200(P(`/bookings/${X.can}`)); const tx = text(html);
    eq([tx.includes(lit(T("bd.pax"))), tx.includes(lit(T("bd.start"))), /class="[^"]*\bpx\b/.test(html)], [false, false, false], "กล่องรายชื่อของการจองที่ยกเลิก");
  });
  await st("R-4", "[code] หนี้ w1.5a S-4: src/components/book/BookShell.tsx ไม่มี text-[13px]", () => {
    const s = read("src/components/book/BookShell.tsx"); ok(s, "ไม่มีไฟล์"); eq(/text-\[13px\]/.test(s), false, "text-[13px]");
  });

  // ═══════════════ W. เบราว์เซอร์ ═══════════════
  section("W", "เบราว์เซอร์ (360 px · ?new=1 · ฟอร์ม · โลโก้ · พิมพ์ · ภาพถ่าย)");
  const PW = "/root/smilewatchshop-ops/tools/node_modules/playwright-core/index.js", CHROME = "/root/.cache/ms-playwright/chromium-1140/chrome-linux/chrome";
  const PROXY_PORT = 3297;
  type PPage = Rec & { goto: (u: string, o?: unknown) => Promise<unknown>; evaluate: (f: string) => Promise<unknown>; waitForSelector: (s: string, o?: unknown) => Promise<unknown>; waitForTimeout: (n: number) => Promise<void>;
    screenshot: (o: unknown) => Promise<unknown>; close: () => Promise<void>; reload: (o?: unknown) => Promise<unknown>; url: () => string; emulateMedia: (o: unknown) => Promise<void>; setInputFiles: (s: string, f: unknown) => Promise<void>; fill: (s: string, v: string) => Promise<void>; click: (s: string) => Promise<void> };
  const openPage = async (tag: string, locale = "th", width = 390): Promise<PPage> => {
    const f = need();
    if (!existsSync(PW) || !existsSync(CHROME)) throw new Skip("ไม่มี playwright-core/chromium ในเครื่อง");
    if (!browser) {
      const http = await import("node:http"); const b = new URL(BASE_URL);
      proxy = http.createServer((ri, ro) => {
        const h: Record<string, unknown> = { ...ri.headers, host: HTTP_HOST(), "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}` };
        delete h["accept-encoding"]; if (h.origin) h.origin = HTTP_ORIGIN();
        const o = http.request({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => {
          const hh = { ...rs.headers }; if (typeof hh.location === "string") hh.location = hh.location.replace(HTTP_ORIGIN(), `http://127.0.0.1:${PROXY_PORT}`);
          ro.writeHead(rs.statusCode ?? 502, hh); rs.pipe(ro);
        });
        o.on("error", () => { ro.writeHead(502); ro.end(); }); ri.pipe(o);
      });
      await new Promise<void>((r) => proxy!.listen(PROXY_PORT, "127.0.0.1", r));
      const pw = R(await import(PW));
      browser = R(await (R(pw.chromium ?? R(pw.default).chromium).launch as (o: unknown) => Promise<unknown>)({ executablePath: CHROME }));
    }
    const ctx = R(await (browser.newContext as (o: unknown) => Promise<unknown>)({ viewport: { width, height: 844 }, locale: locale === "en" ? "en-US" : "th-TH" }));
    const url = `http://127.0.0.1:${PROXY_PORT}`;
    await (ctx.addCookies as (c: unknown) => Promise<void>)([{ name: "LOCALE", value: locale, url }, { name: f.cookieName, value: f.tok[tag], url }]);
    return (await (ctx.newPage as () => Promise<unknown>)()) as PPage;
  };
  const go = (p: PPage, path: string) => p.goto(`http://127.0.0.1:${PROXY_PORT}${path}`, { waitUntil: "networkidle" });
  const bodyText = async (p: PPage) => String(await p.evaluate("document.body.innerText"));
  const paxRow = async (id: string) => (await q<Rec>(`SELECT "fullName", answers FROM "TripPassenger" WHERE id = $1`, [id]))[0] ?? {};
  await st("W-1", "[browser] 360 px ไม่ล้นแนวนอน (scrollWidth ≤ innerWidth) ทุกจอ th+en: รายการ · รายละเอียด · ฟอร์ม FULL/LIMITED · วอเชอร์ · โลโก้ · หน้าสรุป ?alerts=all — เก็บภาพ 360/390/1440 ไว้เทียบภาพร่าง", async () => {
    need(); mkdirSync(SHOTS, { recursive: true }); const bad: string[] = [];
    const scenes: [string, string][] = [["e1-list", "/bookings"], ["f2-detail", `/bookings/${X.pax}`], ["f5-form-full", `/bookings/${X.pax}?p=${X.p0}`], ["f6-form-limited", `/bookings/${X.pax}?p=${X.p1}`], ["f7-needsfix", `/bookings/${X.pax}?p=${X.p2}`],
      ["g1-voucher", `/bookings/${X.pax}/voucher`], ["g3-notyet", `/bookings/${X.pn}/voucher`], ["g8-logo", "/logo"], ["h2-alerts", "?alerts=all"], ["f12-cancelled", `/bookings/${X.can}`]];
    for (const lang of ["th", "en"]) for (const w of [360, 390, 1440]) {
      const p = await openPage("own", lang, w);
      try {
        for (const [name, rest] of scenes) {
          await go(p, P(rest));
          if (w === 360) { const ov = Number(await p.evaluate("document.documentElement.scrollWidth - window.innerWidth")); if (ov > 0) bad.push(`${name}/${lang}: ล้น ${ov}px`); }
          await p.screenshot({ path: join(SHOTS, `${name}-${lang}-${w}.png`), fullPage: true });
        }
      } finally { await p.close(); }
    }
    eq(bad, [], "ล้นแนวนอน");
  });
  await st("W-2", "[browser] F3/Q12 เปิด /bookings/<pn>?new=1 ⇒ เห็นป้ายเพิ่งจอง · URL ถูกลบ new ด้วย replace (ไม่มี new= ใน URL) · รีเฟรช ⇒ ยังเป็นการจองเดิม (รหัสบนจอ) และไม่มีป้ายเพิ่งจอง", async () => {
    need(); const p = await openPage("own");
    try {
      await go(p, P(`/bookings/${X.pn}?new=1`)); const first = await bodyText(p); await p.waitForTimeout(800);
      const u = p.url(); await p.reload({ waitUntil: "networkidle" }); const again = await bodyText(p);
      eq([first.includes(lit(T("bk.new"))), /[?&]new=/.test(u), again.includes(X.pn), again.includes(lit(T("bk.new")))], [true, false, true, false], "เพิ่งจอง");
    } finally { await p.close(); }
  });
  await st("W-3", "[browser] Q2 จองจากหน้าจอง A2.1 เสร็จ ⇒ ไปหน้า /bookings/<รหัสใหม่> (ไม่มี new= ค้าง) · รหัสบนจอ = แถวใหม่ในฐาน · รีเฟรชยังเห็นผลเดิม (ไม่จองซ้ำ)", async () => {
    const f = need(); const before = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [f.acc.A]))[0]?.n ?? 0;
    const p = await openPage("own");
    try {
      await go(p, `/agent/${f.SA}/book/${f.dep.R8}?p=${f.prod.R.id}&d=${f.dates.d8}`);
      await p.waitForSelector(".ln.tt", { timeout: 30_000 });
      await p.evaluate(`document.querySelectorAll(".stp")[0].querySelectorAll(".cnt button")[1].click()`); await p.waitForTimeout(1500);
      await p.fill(".fld2 input", "Jonas Weber"); await p.click(".bb .inbtn");
      for (let i = 0; i < 100 && !/\/bookings\/TR-/.test(p.url()); i++) await p.waitForTimeout(300);
      const u = new URL(p.url()); const code = u.pathname.split("/").pop() ?? "";
      await p.waitForTimeout(800);
      const after = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [f.acc.A]))[0]?.n ?? 0;
      const row = (await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "agentAccountId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [f.acc.A]))[0]?.code;
      await p.reload({ waitUntil: "networkidle" }); const again = await bodyText(p);
      const after2 = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [f.acc.A]))[0]?.n ?? 0;
      eq([/\/bookings\/TR-/.test(u.pathname), /[?&]new=/.test(p.url()), code, after - before, again.includes(code), after2], [true, false, row, 1, true, after], "หลังจอง");
    } finally { await p.close(); }
  });
  await st("W-4", "[browser] F1 ปุ่มเริ่มกรอกรายชื่อ (names 2 คน) ⇒ ช่องในฐาน = 2 · แสดงแถวผู้เดินทาง 2 แถว (.px) · กดซ้ำไม่สร้างเพิ่ม", async () => {
    need(); const p = await openPage("own");
    try {
      await go(p, P(`/bookings/${X.names}`));
      const clickStart = `[...document.querySelectorAll("button")].find((b) => b.innerText.includes(${JSON.stringify(lit(T("bd.start")))}))?.click()`;
      await p.evaluate(clickStart); await p.waitForTimeout(2500);
      const n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripPassenger" WHERE "bookingId" = $1`, [X.namesId]))[0]?.n;
      const rows = Number(await p.evaluate(`document.querySelectorAll(".px").length`));
      eq([n, rows], [2, 2], "ช่องรายชื่อ");
    } finally { await p.close(); }
  });
  await st("W-5", "[browser] F4/F5 ฟอร์ม FULL: แก้ชื่อเป็น 'Agent Renamed' แล้วบันทึก ⇒ ฐานเปลี่ยน · จอแสดงชื่อใหม่", async () => {
    need(); const p = await openPage("own");
    try {
      await go(p, P(`/bookings/${X.pax}?p=${X.p0}`)); await p.fill(`input[name="fullName"]`, "Agent Renamed"); await p.click(`button[type="submit"]`);
      for (let i = 0; i < 40 && String((await paxRow(X.p0)).fullName) !== "Agent Renamed"; i++) await p.waitForTimeout(300);
      eq([String((await paxRow(X.p0)).fullName), /Agent Renamed/.test(await bodyText(p))], ["Agent Renamed", true], "บันทึก");
    } finally { await p.close(); }
  });
  await st("W-12", "[browser] ORACLE-ADD r1 วันเกิดแบบซ่อนไม่ถูกส่งกลับ: แถว p0 มี dob 1988-02-03 · เปิดฟอร์ม แก้แค่ชื่อแล้วบันทึก ⇒ dob ในฐานยังเป็น 1988-02-03 (ไม่หาย/ไม่ถูกทับด้วยค่าซ่อน)", async () => {
    need(); const dob = async () => { const v = (await q<{ d: Date | null }>(`SELECT dob AS d FROM "TripPassenger" WHERE id = $1`, [X.p0]))[0]?.d; return v ? `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}` : null; };
    eq(await dob(), "1988-02-03", "ก่อน"); const p = await openPage("own");
    try {
      await go(p, P(`/bookings/${X.pax}?p=${X.p0}`)); await p.fill(`input[name="fullName"]`, "Dob Keeper"); await p.click(`button[type="submit"]`);
      for (let i = 0; i < 40 && String((await paxRow(X.p0)).fullName) !== "Dob Keeper"; i++) await p.waitForTimeout(300);
      eq([String((await paxRow(X.p0)).fullName), await dob()], ["Dob Keeper", "1988-02-03"], "หลังบันทึก");
    } finally { await p.close(); }
  });
  await st("W-6", "[browser] F6 ฟอร์ม LIMITED: ล้างโรงแรม (ค่าว่าง) แล้วบันทึก ⇒ ข้อความ px.hotelNoClear หรือผลพลาด · ฐานไม่เปลี่ยน · ใส่ 'QC Hotel Limited' ⇒ ฐานมีโรงแรมนี้ · ชื่อไม่เปลี่ยน", async () => {
    need(); const p = await openPage("own");
    try {
      const a0 = JSON.stringify((await paxRow(X.p1)).answers);
      await go(p, P(`/bookings/${X.pax}?p=${X.p1}`)); await p.fill(`input[name="pickupHotel"]`, ""); await p.click(`button[type="submit"]`); await p.waitForTimeout(1500);
      const t1 = await bodyText(p); const a1 = JSON.stringify((await paxRow(X.p1)).answers);
      await p.fill(`input[name="pickupHotel"]`, "QC Hotel Limited"); await p.click(`button[type="submit"]`);
      for (let i = 0; i < 40 && R(R((await paxRow(X.p1)).answers).fields).pickupHotel !== "QC Hotel Limited"; i++) await p.waitForTimeout(300);
      const r = await paxRow(X.p1);
      eq([t1.includes(lit(T("px.hotelNoClear"))), a1 === a0, R(R(r.answers).fields).pickupHotel, r.fullName], [true, true, "QC Hotel Limited", "Staff Filled"], "LIMITED");
    } finally { await p.close(); }
  });
  await st("W-7", "[browser] F10 มีคนแก้ก่อน (REV): เปิดฟอร์ม p0 → ผู้ดูแลบันทึกผ่านบริการ → บันทึกบนจอ ⇒ ข้อความ px.err.REV · ฐานเป็นค่าของผู้ดูแล", async () => {
    need(); const p = await openPage("own");
    try {
      await go(p, P(`/bookings/${X.pax}?p=${X.p0}`));
      const rev = num(R((await paxRow(X.p0)).answers).rev);
      const r = await svc("portalPaxSave", "adm", { code: X.pax, passengerId: X.p0, expectedRev: rev, idempotencyKey: `qcA22b${hex(6)}`, fields: { fullName: "Admin First" } }); ok(r.ok === true, `ผู้ดูแลบันทึก ${fmt(r)}`);
      await p.fill(`input[name="fullName"]`, "Owner Late"); await p.click(`button[type="submit"]`); await p.waitForTimeout(2000);
      eq([(await bodyText(p)).includes(lit(T("px.err.REV"))), String((await paxRow(X.p0)).fullName)], [true, "Admin First"], "REV");
    } finally { await p.close(); }
  });
  await st("W-8", "[browser] F8 หมดเขตแก้ข้อมูลเอกสาร (soon · เดินทางอีก 2 วัน): เปลี่ยนเลขเอกสารแล้วบันทึก ⇒ ข้อความ px.err.CUTOFF · ฐานไม่เปลี่ยน", async () => {
    need(); const p = await openPage("own");
    try {
      const before = String((await q<Rec>(`SELECT "docLast4" FROM "TripPassenger" WHERE id = $1`, [X.s0]))[0]?.docLast4 ?? "");
      await go(p, P(`/bookings/${X.soon}?p=${X.s0}`));
      await p.evaluate(`[...document.querySelectorAll("button")].find((b) => b.innerText.includes(${JSON.stringify(lit(T("px.docChange")))}))?.click()`); await p.waitForTimeout(300);
      await p.fill(`input[name="docNumber"]`, "NEW99887766"); await p.click(`button[type="submit"]`); await p.waitForTimeout(2000);
      eq([(await bodyText(p)).includes(lit(T("px.err.CUTOFF"))), String((await q<Rec>(`SELECT "docLast4" FROM "TripPassenger" WHERE id = $1`, [X.s0]))[0]?.docLast4 ?? ""), before], [true, before, "4321"], "CUTOFF");
    } finally { await p.close(); }
  });
  await st("W-9", "[browser] G8 ตั้งโลโก้: OWNER อัปโหลด svg ที่ตั้งชื่อ .png ⇒ logo.err.LOGO_TYPE · png 600 KB ⇒ logo.err.LOGO_SIZE · ไม่มี logoFileId · png จริง ⇒ logoFileId ตั้ง · วอเชอร์แสดง img โลโก้", async () => {
    const f = need(); const logo = async () => String((await q<{ l: string | null }>(`SELECT "logoFileId" AS l FROM "AgentAccount" WHERE id = $1`, [f.acc.A]))[0]?.l ?? "");
    const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
    const p = await openPage("own");
    try {
      await go(p, P("/logo")); const l0 = await logo();
      const up = async (name: string, mimeType: string, buffer: Buffer) => { await p.setInputFiles(`input[type="file"]`, { name, mimeType, buffer }); const sub = Number(await p.evaluate(`document.querySelectorAll('button[type="submit"]').length`)); if (sub) await p.click(`button[type="submit"]`); await p.waitForTimeout(2500); return bodyText(p); };
      const t1 = await up("x.png", "image/png", Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`));
      const t2 = await up("big.png", "image/png", Buffer.concat([PNG, Buffer.alloc(600 * 1024)]));
      const l1 = await logo();
      await up("ok.png", "image/png", Buffer.concat([PNG, Buffer.alloc(2048)]));
      const l2 = await logo();
      await go(p, P(`/bookings/${X.pax}/voucher`)); const img = Number(await p.evaluate(`document.querySelectorAll(".vlg img").length`));
      eq([t1.includes(lit(T("logo.err.LOGO_TYPE"))), t2.includes(lit(T("logo.err.LOGO_SIZE"))), l1 === l0, l2 !== "" && l2 !== l0, img], [true, true, true, true, 1], "โลโก้");
    } finally { await p.close(); }
  });
  await st("W-10", "[browser] G7 พิมพ์: emulate print บนวอเชอร์ VALID ⇒ .agtop .tabs .vtool ซ่อน (display none) · .vch แสดง · ความสูงงานพิมพ์ A5 หน้าเดียว (pdf 1 หน้า)", async () => {
    need(); const p = await openPage("own");
    try {
      await go(p, P(`/bookings/${X.pax}/voucher`)); await p.emulateMedia({ media: "print" });
      const vis = await p.evaluate(`[".agtop", ".tabs", ".vtool", ".vch"].map((s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).display !== "none" : null; })`);
      const pdf = (p.pdf as ((o: unknown) => Promise<Buffer>) | undefined); const pages = pdf ? (String(await pdf.call(p, { preferCSSPageSize: true })).match(/\/Type\s*\/Page[^s]/g) ?? []).length : 1;
      eq([vis, pages], [[false, false, false, true], 1], "พิมพ์");
    } finally { await p.close(); }
  });
  await st("W-11", "[browser] ค้นหาบนจอ: พิมพ์รหัส can ในช่องค้นหาแล้ว Enter ⇒ URL มี q= · แถว .bk เหลือ 1 · ชิป 'ขาดรายชื่อ' ⇒ URL s=NAMES_MISSING", async () => {
    need(); const p = await openPage("own");
    try {
      await go(p, P("/bookings")); await p.fill(".srch input", X.can); await p.evaluate(`document.querySelector(".srch input").form ? document.querySelector(".srch input").form.requestSubmit() : document.querySelector(".srch input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
      for (let i = 0; i < 30 && !/[?&]q=/.test(p.url()); i++) await p.waitForTimeout(200);
      const rows = Number(await p.evaluate(`document.querySelectorAll("a.bk").length`)); const u1 = p.url();
      await go(p, P("/bookings")); await p.evaluate(`[...document.querySelectorAll(".fch a, .fch button")].find((e) => e.innerText.includes(${JSON.stringify(lit(T("bk.f.NAMES_MISSING")))}))?.click()`);
      for (let i = 0; i < 30 && !/s=NAMES_MISSING/.test(p.url()); i++) await p.waitForTimeout(200);
      eq([/[?&]q=/.test(u1), rows, /s=NAMES_MISSING/.test(p.url())], [true, 1, true], "ค้น/ชิป");
    } finally { await p.close(); }
  });

  exitCode = cks.some((c) => c.res === "FAIL" || c.res === "NOTBUILT") ? 1 : 0;
} catch (e) {
  cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) }); console.log(`  ❌ FATAL ${errMsg(e)}`); exitCode = 1;
} finally {
  try { const br = browser as Rec | null; await (br?.close as (() => Promise<void>) | undefined)?.call(br); } catch { /* */ }
  try { (proxy as import("node:http").Server | null)?.close(); } catch { /* */ }
  if (fx) await dropPortalFixture().catch(() => undefined);
  await (pool as pg.Pool | null)?.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groups: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groups[g] ?? "0/0").split("/").map(Number); groups[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.2 รอบ b · จอการจองของพอร์ทัลเอเจนซี่ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — [http]/[browser] ไม่นับ)"}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groups).map(([g, v]) => `${g} ${v}`).join(" · ")} · ภาพถ่าย ${SHOTS}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: by("SKIP"), groups })}`);
void HOUR; void DAY; void A;
process.exit(exitCode);
