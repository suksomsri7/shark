// QC — TRIPS A1.2b รอบ a (ข้อสอบรอบ 0 · ก่อนมีโค้ด) · ชั้นเว็บของการยืนยันตัวตนพอร์ทัลเอเจนซี่: คุกกี้ · session · clientKey · ตัวห่อคำขอ · route handler/server action เปล่า · fitness
// oracle ของผู้เขียนข้อสอบ — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม)
// สัญญา: ledger/trips-briefs/A1.2b.md ทั้งไฟล์ + มติผู้คุมรอบ 1 ท้ายใบ (S1–S4 · m1–m12 = ledger/trips-briefs/reviews/A1.2b-brief-review.md) — มติชนะเนื้อใบ
//        ระดับ "เต็ม" (LEAN §3: สิทธิ์/แยกร้าน/session) · บริการที่มีแล้ว src/lib/platform/agent-auth.ts (A1.2a) ไม่ใช่ของใบนี้
//
// ═══════════════ สัญญาชื่อ (SN) — ผู้สร้างทำตามตรงตัว ═══════════════
// SN-1 «src/lib/platform/agent-web.ts» (ไม่มี "use server" / "use client" · ไม่ import core/session · ไฟล์เดียวของพื้นที่เอเจนซี่ที่ใช้ cookies()/headers())
//   export const AGENT_RESERVED_SEGMENTS: readonly string[]   // = ชื่อโฟลเดอร์คงที่ทุกตัวใต้ src/app/agent/ (ต้องมี "join" "login" "logout" "me") (m12)
//   export function agentDeviceCookieName(): string            // secureCookies ? "__Host-shark_agent_dev" : "shark_agent_dev" (m1)
//   export function agentPlatformOrigin(): string | null        // new URL(env.APP_URL).origin · APP_ENV=production + (ไม่ใช่ https: | localhost | IP | *.vercel.app) ⇒ null (S3)
//   export async function agentHostOk(): Promise<boolean>       // หัว host และค่าแรกของ x-forwarded-host (ถ้ามี) ตัวเล็ก = host ของ APP_URL (รวมพอร์ต) (S1)
//   export async function agentWebMeta(): Promise<AgentAuthMeta> // คีย์ ⊆ {clientKey, ip, userAgent} · ไม่มี now/deps (§2.4) · clientKey = "d:" + agentAuthHash("rate", deviceId) เสมอ (m1 · ไม่มีทาง "ip:")
//                                                                //   deviceId = คุกกี้เครื่อง ^[A-Za-z0-9_-]{43}$ · ไม่มี/ผิดรูป ⇒ randomBytes(32).base64url ใหม่ + ตั้งคุกกี้ใน action เดียวกัน
//                                                                //   ip = x-real-ip → x-vercel-forwarded-for → x-forwarded-for[0] (ตัดช่องว่าง) · ไม่มี ⇒ "" (บริการตอบ NO_CLIENT)
//   export function safeNext(raw: unknown): string               // m3: ≤512 · ไม่มีอักขระ <0x20 หรือ "\" · new URL(raw, APP_URL) origin = แพลตฟอร์ม · pathname ^/agent(/|$) ไม่ใช่ /agent/login · คืน pathname+search (ทิ้ง hash) · อื่น ⇒ "/agent"
//   export class AgentReq { readonly me: { displayName; role; identity: { publicCode; displayName } } }  // token อยู่ในฟิลด์ #private เท่านั้น (S2)
//   export async function requireAgent(): Promise<AgentReq>                      // ไม่มี/ไม่ผ่าน ⇒ redirect("/agent/login…") (307)
//   export async function requireAgentShop(shopSlug: string): Promise<{ req: AgentReq; shop: { slug; name }; scope: { role } }>  // agentScope อ่านสดทุกครั้ง · null ⇒ notFound() เดียวกันทุกกรณี
//   export async function withAgentToken<T>(req: AgentReq, fn: (token: string) => Promise<T>): Promise<T>
//   export function agentPage(fn: (a: { req: AgentReq | null; params: Promise<…>; searchParams: Promise<…> }) => ReactNode, opts?: { public?: boolean })
//        → (props) => Promise<ReactNode> · host ผิด ⇒ redirect(<origin แพลตฟอร์ม>/agent…, 307) ก่อนอ่านคุกกี้ · ไม่ public + ไม่มี session ⇒ redirect /agent/login · public ⇒ req = null ได้
//   export function agentAction(fn: (req: AgentReq, input: unknown) => Promise<R>) → (input?) => Promise<R | AgentWebFail>
//   export function agentPublicAction(fn: (ctx: { meta: AgentAuthMeta; req: AgentReq | null }, input: unknown) => Promise<R>) → (input?) => Promise<R | AgentWebFail>
//        ทั้งสอง: host ผิด / ไม่มี Origin / Origin ≠ origin แพลตฟอร์ม ⇒ { ok:false, code:"WRONG_HOST" } ไม่อ่าน/ตั้งคุกกี้ ไม่เรียก fn (S1)
//                 แพลตฟอร์มไม่พร้อม (S3) ⇒ { ok:false, code:"UNAVAILABLE" } · agentAction ไม่มี session ⇒ { ok:false, code:"FORBIDDEN", reason:"SESSION" } ไม่เรียก fn
//   export function agentRoute(fn: (req: Request, ctx: { agent: AgentReq | null; meta: AgentAuthMeta }) => Promise<Response>) → (req: Request, ctx?) => Promise<Response>
//        host ผิด ⇒ 403 · POST/PUT/PATCH/DELETE: ไม่มี/ผิด Origin ⇒ 403 · content-type ไม่ใช่ application/json ⇒ 415 · ไม่พร้อม (S3) ⇒ 503 ไม่มี Location · ทุกคำตอบมี Cache-Control no-store
//   export type AgentWebFail = { ok: false; code: "WRONG_HOST" | "UNAVAILABLE" | "FORBIDDEN"; reason?: string }
// SN-2 «src/app/agent/actions.ts» ("use server" · ทุก export = `export const X = agentAction(…)` หรือ `agentPublicAction(…)`)
//   agentRequestCodeAction({ email })                      → { ok:true, codeId, expiresAt, maskedTo } | ผลล้มของบริการ { ok:false, code, reason?, retryAfterSec? }
//   agentVerifyCodeAction({ email, codeId, code, next?, signup?: { agencyName, ownerName }, teammateInvite?, teammateName? })
//                                                          → { ok:true, next } (คีย์ตรงตัว · next = safeNext) | { ok:false, code, … } · สำเร็จ ⇒ ตั้งคุกกี้ session (Expires = expiresAt ของบริการ)
//                                                            มีคุกกี้ session เดิม ⇒ logoutAgentSession(เดิม) ก่อน (หมุน) · ไม่ส่งคีย์อื่นให้บริการ (now/deps/อื่น ⇒ ตัดทิ้ง)
//   agentLogoutAction()                                    → { ok:true } · revoke session ของคุกกี้ + ลบคุกกี้ (Path=/ · Secure ตาม secureCookies) · ไม่แตะคุกกี้พนักงาน
//   agentLogoutAllAction()                                 → { ok:true } · logoutAllAgentSessions + ลบคุกกี้
//   agentSelectShopAction({ shop })                        → { ok:true, role, status } (คีย์ตรงตัว) | { ok:false, code:"NOT_FOUND" } รูปเดียวทุกกรณี
//   agentAcceptInviteAction({ shop, inviteToken? })        → ผลของ agentAcceptInvite (token มาทาง body ของ POST เท่านั้น)
// SN-3 «src/app/agent/logout/route.ts»: `export const POST = agentRoute(…)` เท่านั้น (ไม่มี GET) · body JSON `{}` หรือ `{ "all": true }` → 200 { ok:true } + ลบคุกกี้ + no-store (ทางสำรอง m10)
// SN-4 «src/app/agent/login/page.tsx»: `export default agentPage(…, { public: true })` เปลือกไม่มีแบบ (รอบ b ใส่จอจริง) ที่อ้าง agentRequestCodeAction + agentVerifyCodeAction
//        (เพื่อให้ action อยู่ใน server-reference-manifest ⇒ ยิง HTTP ได้) · `export const metadata` มี robots { index:false, follow:false } + referrer "no-referrer"
// SN-5 «scripts/fitness-agent.mts»: export function agentFitnessCheck(files: { path: string; text: string }[]): { id: string; ok: boolean; detail: string }[]   // บริสุทธิ์ · id F-AG1…F-AG10
//        export function runAgentFitness(chk: (id, name, ok, detail, sev?) => void, root: string): void   // fitness.mts เรียกท้ายไฟล์ (แบบ runPosFitness) · พิมพ์ [F-AG1]…[F-AG10]
//        F-AG1 src/app/agent/** ห้าม import @/lib/core/{session,rbac,db} · @/lib/modules/** · @prisma/client
//        F-AG2 นอก scripts/** มีเพียง src/app/agent/** · src/lib/platform/agent-web.ts · src/lib/platform/minute-jobs.ts (lazy เดิม) ที่ import platform/agent-auth · agent-web import ได้จาก src/app/agent/** เท่านั้น · agent-web ห้าม import core/session (m4)
//        F-AG3 src/app/agent/** + agent-web.ts ห้าม `now:` / `deps:`        F-AG4 agency/agent-side import ได้จาก platform/agent-auth.ts เท่านั้น (นอก scripts/**)
//        F-AG5 สตริง `shark_agent` (ทุกรูป) ใน src/ มีได้เฉพาะ platform/agent-web.ts + platform/agent-auth.ts
//        F-AG6 (ก) ไฟล์ "use server" ใต้ src/app/agent/** ส่งออกได้เฉพาะ `export const x = agentAction(`/`agentPublicAction(` (ข) ห้าม "use server" ที่ไม่ใช่บรรทัดแรกของไฟล์
//              (ค) page.tsx = `export default agentPage(` · route.ts ส่งออกเฉพาะ `export const <METHOD> = agentRoute(` (ง) agent-web.ts ห้าม "use server"
//        F-AG7 src/app/agent/** ห้าม JSX attribute `token=` และ `.bind(`     F-AG8 src/app/agent/** + agent-web.ts ห้าม "use cache" · unstable_cache · cacheLife · cacheTag · export const dynamic|revalidate|fetchCache · generateStaticParams
//        F-AG9 src/app/agent/** + src/components/agent/** ห้าม dangerouslySetInnerHTML · <Script · <script src           F-AG10 โฟลเดอร์คงที่ใต้ src/app/agent/ ⊆ AGENT_RESERVED_SEGMENTS (อ่านจากข้อความ agent-web.ts)
//
// ═══════════════ ค่าที่ใบไม่ชัด — ผู้เขียนข้อสอบเลือก (OC) ═══════════════
// OC-1 agentAction ไม่มี session ⇒ { ok:false, code:"FORBIDDEN", reason:"SESSION" } (รูปเดียวกับ relogin() ของบริการ agent-auth.ts)
// OC-2 แพลตฟอร์มไม่พร้อม (S3): action ⇒ { ok:false, code:"UNAVAILABLE" } · route ⇒ 503 · หน้า ⇒ โยน error ที่ไม่ใช่ redirect (หน้า RSC ตั้งสถานะ 503 เองไม่ได้ — error boundary)
// OC-3 host ผิดบนหน้า ⇒ 307 ไป `<origin แพลตฟอร์ม>/agent…` (path เดิมถ้าตัวห่อรู้ ไม่งั้น /agent) — ข้อสอบตรวจ origin + ขึ้นต้น /agent + 307 (ไม่ใช่ 308)
// OC-4 route ของรอบ a = /agent/logout (POST JSON) ⇒ คำสงวน = login · join · me · logout (m12 ขยาย)
// OC-5 รอบ a มีหน้าเปลือก /agent/login (SN-4) เพื่อให้ action ถึงได้ทาง HTTP + ด่าน H2 ของหน้า · จอจริง/ข้อความ th/en = รอบ b
// OC-6 ไม่ใช้ `import "server-only"` (แพ็กเกจไม่ได้ติดตั้ง · ห้ามแตะ package.json) — กันด้วย F-AG2 (agent-web import ได้จาก src/app/agent/** เท่านั้น) แทน
// OC-7 ผลล้มของบริการผ่านตัวห่อตรงตัว (code · reason · retryAfterSec) — จอแปลเป็นข้อความเอง (รอบ b)
// OC-8 คุกกี้เครื่อง: ตั้งเมื่อไม่มี/ผิดรูปเท่านั้น · อายุ 1 ปี (Max-Age 31536000 หรือ Expires ±1 วัน) · logout ไม่บังคับลบคุกกี้เครื่อง
// OC-9 โหมดเซิร์ฟเวอร์ส่งหัว Host = host ของ APP_URL ในโพรเซสนี้ (หรือ --app-url) ⇒ ผู้คุมเปิดเซิร์ฟเวอร์ด้วย APP_URL เดียวกับ .env.qc-trips
//
// ป้ายระดับ: [code] อ่านซอร์ส · [scope] เรียกฟังก์ชันจริงในขอบเขตคำขอของ Next ในโพรเซส (work/workUnit async storage + ตัวจับ Set-Cookie + ตัวนับการอ่านคุกกี้) · [child] โพรเซสลูก (env ต่าง)
//            [http] ยิงเซิร์ฟเวอร์ QC (--base http://127.0.0.1:<port> หรือ QC_BASE_URL · ไม่มี ⇒ SKIP แบบ qc-trips-w3.1 — ไม่นับเป็นด่านของโหมดไม่มีเซิร์ฟเวอร์ · exit ตัดสินจาก FAIL)
// กลุ่ม: PC ตัวควบคุม · SN โครง/สัญญาชื่อ · CK คุกกี้ · HO ด่าน Host/Origin · AV APP_URL ไม่พร้อม · CL clientKey/meta · EN ไม่มี oracle อีเมล · NX ?next= · SE แยก session/ระงับ/ไม่แคช
//        XS แยกร้าน · IV คำเชิญ · TK token ไม่รั่ว · RO route handler · FT fitness · HX เซิร์ฟเวอร์จริง · G เพื่อนบ้าน
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (นับเป็นไม่ผ่าน · ไม่ throw ทั้งชุด) · ❌ พัง · ⏭️ SKIP เฉพาะ [http] ไม่มี --base และ G เมื่อ --no-regression (รับใบ: SKIP 0)
// 🔴 ฐาน QC เท่านั้น (loadTripsQcEnv) · ร้าน slug `trips-a12b-*` · ตัวตน/ผู้ใช้ป้าย "QCA12B" · อีเมล `qca12b-*@example.test` · ลบใน finally + กวาดค้างตอนเริ่ม · ไม่มีอีเมลจริง (RESEND_API_KEY="")
//    IP ทดสอบ = ช่วงเอกสาร 203.0.113.0/24 · 198.51.100.0/24 · 2001:db8::/32 (m2) · ไม่ฝังโดเมนแพลตฟอร์ม (อ่าน env.APP_URL)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.2b.mts [--base http://127.0.0.1:<port>] [--app-url <url>] [--no-regression]
//      (ห้าม timeout ครอบ · ห้ามรันพร้อมข้อสอบ TRIPS อื่นบนฐานเดียวกัน)
// ผลที่ถูกต้องก่อนมีโค้ด: PC เขียว · ที่เหลือ 🚧 "ยังไม่สร้าง…" · G เขียว
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { inspect, isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-a1.2b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const NO_REG = argv.includes("--no-regression");
const PROBE = argv.includes("--probe-s3");
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const BASE_SHA = "5e393881e"; // ปลาย wip/trips-a1.2b ตอนเขียนข้อสอบรอบ 0 (หลัง A2.1a + L1.2a1 รวมแล้ว · m7/m10)

loadTripsQcEnv(LABEL); // ด่านฐาน: ไม่ใช่ qc-trips ⇒ exit 4 ก่อนแตะฐาน
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a12b-session-${"s".repeat(40)}`;
if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a12b-${"k".repeat(40)}`;
process.env.RESEND_API_KEY = ""; // ไม่เคยส่งอีเมลจริง — ต้องตั้งก่อน import `@/lib/env`
if (PROBE) { // โพรเซสลูกของ AV: env แพลตฟอร์มต่างจากของ QC (ตั้งก่อน import `@/lib/env`)
  process.env.APP_ENV = process.env.QC_PROBE_APP_ENV ?? "production";
  process.env.APP_URL = process.env.QC_PROBE_APP_URL ?? "";
}
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
const RUN_START = new Date();

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "NOTBUILT" | "SKIP";
type Rec = Record<string, unknown>;
type F = (...a: unknown[]) => Promise<unknown>;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 260); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "SKIP" ? "SKIP: " : res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) {
    if (e instanceof Skip) record(id, name, "SKIP", e.message);
    else if (e instanceof NotBuilt) record(id, name, "NOTBUILT", e.message);
    else record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`);
  }
};
const skip = (id: string, name: string, why: string) => record(id, name, "SKIP", why);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => {
  try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; }
};
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const walk = (dir: string, out: string[] = []): string[] => {
  const abs = join(ROOT, dir);
  if (!existsSync(abs)) return out;
  for (const e of readdirSync(abs)) {
    if (e === "node_modules" || e === ".next" || e === ".git") continue;
    const p = join(abs, e);
    let isDir = false;
    try { isDir = statSync(p).isDirectory(); } catch { continue; }
    if (isDir) walk(relative(ROOT, p), out); else out.push(relative(ROOT, p));
  }
  return out;
};
const hex = (n: number) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `a12bqc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const SLUG = "trips-a12b-";
const QC_MARK = "QCA12B";
const EMAIL_PREFIX = "trips-a12b-";
const mail = (tag: string) => `qca12b-${tag}-${STAMP}@example.test`;
let ipSeq = randomBytes(2).readUInt16BE(0);
/** ที่อยู่สาธารณะสำหรับทดสอบ (m2) — IPv6 เอกสาร /64 ใหม่ทุกครั้ง ⇒ ถัง IP ไม่ชนข้ามรัน */
const pubIp = () => { ipSeq = (ipSeq + 1) & 0xffff; return `2001:db8:${hex(2)}:${ipSeq.toString(16)}::${(ipSeq % 250) + 1}`; };
const pubIp4 = () => `${randomBytes(1)[0] % 2 ? "203.0.113" : "198.51.100"}.${(randomBytes(1)[0] % 250) + 1}`;
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2 : 0; };

// ═══════════════ ขอบเขตคำขอของ Next ในโพรเซส ═══════════════
const NW = R(await import("next/dist/server/app-render/work-async-storage.external.js" as string));
const NWU = R(await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string));
const NC = R(await import("next/dist/server/web/spec-extension/cookies.js" as string));
const NRC0 = R(await import("next/dist/server/web/spec-extension/adapters/request-cookies.js" as string));
const NRC = NRC0.MutableRequestCookiesAdapter ? NRC0 : R(NRC0.default);
type Als = { run: <T>(store: unknown, fn: () => T) => T };
const WORK = NW.workAsyncStorage as Als | undefined;
const UNIT = NWU.workUnitAsyncStorage as Als | undefined;
type Ctor = new (h: Headers) => object;
const RequestCookies = (NC.RequestCookies ?? R(NC.default).RequestCookies) as Ctor | undefined;
const MutableAdapter = (NRC.MutableRequestCookiesAdapter ?? {}) as { wrap?: (c: object, cb: (s: string[]) => void) => object };
const SealAdapter = (NRC.RequestCookiesAdapter ?? {}) as { seal?: (c: object) => object };
const SCOPE_OK = !!(WORK?.run && UNIT?.run && RequestCookies && MutableAdapter.wrap && SealAdapter.seal);

type SC = { name: string; value: string; attrs: Record<string, string | true> };
const parseSC = (s: string): SC => {
  const parts = s.split(/;\s*/);
  const nv = parts.shift() ?? "";
  const i = nv.indexOf("=");
  const attrs: Record<string, string | true> = {};
  for (const a of parts) { const j = a.indexOf("="); const k = (j < 0 ? a : a.slice(0, j)).trim().toLowerCase(); if (k) attrs[k] = j < 0 ? true : a.slice(j + 1).trim(); }
  return { name: i < 0 ? nv : nv.slice(0, i), value: i < 0 ? "" : nv.slice(i + 1), attrs };
};
const isClear = (c: SC) => c.value === "" || Number(c.attrs["max-age"]) <= 0 && c.attrs["max-age"] !== undefined || (typeof c.attrs.expires === "string" && Date.parse(c.attrs.expires) < Date.now());
type ScopeOpt = { phase?: "render" | "action"; host?: string | null; xfh?: string; origin?: string | null; cookies?: Record<string, string>; ip?: Record<string, string> | null; ua?: string; extra?: Record<string, string>; path?: string };
type ScopeOut<T> = { value: T | undefined; err: unknown; digest: string; set: SC[]; reads: string[] };
let PHOST = "", PORIGIN = "";
async function inScope<T>(o: ScopeOpt, fn: () => T | Promise<T>): Promise<ScopeOut<T>> {
  if (!SCOPE_OK) throw new AssertFail("ตัวช่วยขอบเขตคำขอของ Next ใช้ไม่ได้ (next/dist ภายในเปลี่ยน)");
  const phase = o.phase ?? "action";
  const h = new Headers();
  const host = o.host === undefined ? PHOST : o.host;
  if (host) h.set("host", host);
  if (o.xfh) h.set("x-forwarded-host", o.xfh);
  const origin = o.origin === undefined ? (phase === "action" ? PORIGIN : null) : o.origin;
  if (origin) h.set("origin", origin);
  const ip = o.ip === undefined ? { "x-real-ip": pubIp() } : o.ip;
  if (ip) for (const [k, v] of Object.entries(ip)) h.set(k, v);
  h.set("user-agent", o.ua ?? "Mozilla/5.0 qc-a12b");
  const ck = Object.entries(o.cookies ?? {});
  if (ck.length) h.set("cookie", ck.map(([k, v]) => `${k}=${v}`).join("; "));
  for (const [k, v] of Object.entries(o.extra ?? {})) h.set(k, v);
  const reads: string[] = [];
  let armed = false;
  let raw: string[] = [];
  const track = (obj: object): object => new Proxy(obj, {
    get(t, p) {
      const v = Reflect.get(t, p, t) as unknown;
      if (typeof v !== "function") return v;
      return (...a: unknown[]) => {
        if (armed && (p === "get" || p === "getAll" || p === "has")) { const x = a[0]; reads.push(typeof x === "string" ? x : String(R(x).name ?? "*")); }
        return (v as (...b: unknown[]) => unknown).apply(t, a);
      };
    },
  });
  const base = new RequestCookies!(h);
  const mutable = track(MutableAdapter.wrap!(base, (s) => { raw = s; }));
  const sealed = track(SealAdapter.seal!(new RequestCookies!(h)));
  const path = o.path ?? "/agent";
  const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
  const unit = { type: "request", phase, implicitTags: [], cookies: sealed, mutableCookies: mutable, userspaceMutableCookies: mutable, headers: h, draftMode: undefined, rootParams: {}, url: { pathname: path, search: "" } };
  let value: T | undefined, err: unknown = null;
  armed = true;
  try { value = await WORK!.run(workStore, () => UNIT!.run(unit, async () => await fn())); } catch (e) { err = e; }
  armed = false;
  if (err instanceof NotBuilt) throw err; // ข้อที่ยังไม่มีโค้ด = 🚧 ไม่ใช่ผลของคำขอ
  const digest = String(R(err).digest ?? "");
  return { value, err, digest, set: raw.map(parseSC), reads };
}
const redirOf = (d: string): { url: string; status: number } | null => { const m = /^NEXT_REDIRECT;\w+;(.*);(\d{3});$/.exec(d); return m ? { url: m[1], status: Number(m[2]) } : null; };
const is404 = (d: string) => /^NEXT_HTTP_ERROR_FALLBACK;404$/.test(d);

// ═══════════════ โมดูลของใบ (ยังไม่มี ⇒ 🚧) ═══════════════
const WEB_FILE = "src/lib/platform/agent-web.ts";
const ACT_FILE = "src/app/agent/actions.ts";
const ROUTE_FILE = "src/app/agent/logout/route.ts";
const LOGIN_PAGE = "src/app/agent/login/page.tsx";
const FIT_FILE = "scripts/fitness-agent.mts";
const WEBM = await tryImport("@/lib/platform/agent-web" as string);
const ACTM = await tryImport("@/app/agent/actions" as string);
const ROUTEM = await tryImport("@/app/agent/logout/route" as string);
const need = (m: { mod: Rec | null; err: string }, file: string): Rec => {
  if (!m.mod) throw (existsSync(join(ROOT, file)) ? new AssertFail(`import ${file} ล้ม: ${m.err.slice(0, 160)}`) : new NotBuilt(`ไม่มี ${file}`));
  return m.mod;
};
const W = (n: string): F => { const f = need(WEBM, WEB_FILE)[n]; if (typeof f !== "function") throw new NotBuilt(`${WEB_FILE} ยังไม่ส่งออก ${n}`); return f as F; };
const A = (n: string): F => { const f = need(ACTM, ACT_FILE)[n]; if (typeof f !== "function") throw new NotBuilt(`${ACT_FILE} ยังไม่ส่งออก ${n}`); return f as F; };

// ═══════════════ โพรเซสลูก AV (S3) ═══════════════
if (PROBE) {
  const out: Rec = { url: process.env.APP_URL };
  try {
    out.origin = W("agentPlatformOrigin")();
    let called = 0;
    const act = W("agentAction")(async () => { called++; return { ok: true }; }) as unknown as F;
    const pub = W("agentPublicAction")(async () => { called++; return { ok: true }; }) as unknown as F;
    const host = (() => { try { return new URL(String(process.env.APP_URL)).host; } catch { return "localhost"; } })();
    const origin = (() => { try { return new URL(String(process.env.APP_URL)).origin; } catch { return "http://localhost"; } })();
    const a1 = await inScope({ host, origin }, () => act({}));
    const a2 = await inScope({ host, origin }, () => pub({}));
    const route = W("agentRoute")(async () => { called++; return new Response("{}", { headers: { "content-type": "application/json" } }); }) as unknown as (r: Request) => Promise<Response>;
    const r = await inScope({ host, origin }, () => route(new Request(`${origin}/agent/logout`, { method: "POST", headers: { host, origin, "content-type": "application/json" }, body: "{}" })));
    const pageFn = W("agentPage")(async () => "PAGE", { public: true }) as unknown as (p: Rec) => Promise<unknown>;
    const p = await inScope({ phase: "render", host }, () => pageFn({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
    Object.assign(out, {
      action: a1.value ?? { threw: errMsg(a1.err) }, publicAction: a2.value ?? { threw: errMsg(a2.err) }, called, set: [...a1.set, ...a2.set, ...r.set].map((c) => c.name),
      routeStatus: r.value instanceof Response ? r.value.status : null, routeLocation: r.value instanceof Response ? r.value.headers.get("location") : null,
      page: p.err ? (redirOf(p.digest) ? `redirect:${p.digest}` : "threw") : `value:${String(p.value)}`,
    });
  } catch (e) { out.error = `${e instanceof NotBuilt ? "NOTBUILT " : ""}${errMsg(e)}`; }
  console.log(`PROBE_S3 ${JSON.stringify(out)}`);
  process.exit(0);
}

// ═══════════════ ฐาน ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const count = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
async function ins(table: string, vals: Rec): Promise<void> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  if (!cs.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals };
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = t === "text" || t.startsWith("character") ? `qc${hex(3)}` : ["integer", "bigint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
}
const tenantIds: string[] = [];
const createdUserIds: string[] = [];
const createdIdentityIds: string[] = [];
const usedEmails: string[] = [];
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  try { const c = await pool.connect(); try { await c.query("BEGIN"); await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); } catch { await c.query("ROLLBACK").catch(() => undefined); } finally { c.release(); } } catch { /* ไม่มีตาราง */ }
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
let hashOf: ((label: string, data: string) => string) | null = null;
async function cleanupGlobal() {
  try {
    const us = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1 OR u.id = ANY($2::text[]) OR u."identityId" = ANY($3::text[])`, [`${QC_MARK}%`, createdUserIds, createdIdentityIds])).map((r) => r.id);
    if (us.length) {
      await pool.query(`DELETE FROM "AgentLogin" WHERE "agentUserId" = ANY($1::text[])`, [us]);
      await pool.query(`DELETE FROM "AgentSession" WHERE "agentUserId" = ANY($1::text[])`, [us]);
      await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [us]);
    }
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE 'qca12b-%'`);
    const targets = hashOf ? usedEmails.map((e) => { try { return hashOf!("login-target", e); } catch { return ""; } }).filter(Boolean) : [];
    await pool.query(`DELETE FROM "AgentLoginCode" WHERE target = ANY($1::text[]) OR (id LIKE 'tmj\\_%' AND "createdAt" >= $2)`, [targets, RUN_START]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1 OR id = ANY($2::text[])`, [`${QC_MARK}%`, createdIdentityIds]);
    // ถังจำกัดอัตราของรันนี้ (ถือ gate lock ของฐานนี้ ⇒ แถว agent:* ที่เกิดหลังเริ่มรัน = ของชุดนี้หรือของเซิร์ฟเวอร์ที่ชุดนี้ยิง)
    await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agent:%' AND "createdAt" >= $1`, [RUN_START]);
  } catch (e) { console.log(`  ⚠️ cleanup global: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* ignore */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}

// ═══════════════ HTTP (โหมดเซิร์ฟเวอร์) ═══════════════
type HRes = { status: number; headers: Record<string, string | string[] | undefined>; body: string; ms: number; set: SC[] };
const needBase = () => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC) — ไม่นับในโหมดไม่มีเซิร์ฟเวอร์"); };
let HTTP_ORIGIN = "", HTTP_HOST = "";
async function hreq(method: string, path: string, o: { host?: string; origin?: string | null; cookies?: Record<string, string>; headers?: Record<string, string>; body?: string; ip?: string | null } = {}): Promise<HRes> {
  const b = new URL(BASE_URL);
  const headers: Record<string, string> = { host: o.host ?? HTTP_HOST, "user-agent": "Mozilla/5.0 qc-a12b-http", ...(o.headers ?? {}) };
  const origin = o.origin === undefined ? (method === "GET" ? null : HTTP_ORIGIN) : o.origin;
  if (origin) headers.origin = origin;
  const ip = o.ip === undefined ? pubIp() : o.ip;
  if (ip) headers["x-real-ip"] = ip;
  const ck = Object.entries(o.cookies ?? {});
  if (ck.length) headers.cookie = ck.map(([k, v]) => `${k}=${v}`).join("; ");
  if (o.body !== undefined) headers["content-length"] = String(Buffer.byteLength(o.body));
  const t0 = performance.now();
  return await new Promise<HRes>((resolve, reject) => {
    const req = httpRequest({ host: b.hostname, port: b.port || 80, path, method, headers, timeout: 90_000 }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => {
        const sc = res.headers["set-cookie"];
        resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString("utf8"), ms: performance.now() - t0, set: (Array.isArray(sc) ? sc : sc ? [sc] : []).map(parseSC) });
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
  if (!id) throw new NotBuilt(`ไม่มี action ${name} ของ app/agent/** ใน .next/server/server-reference-manifest.json (ต้องมีหน้าที่อ้าง — SN-4)`);
  return id;
};
const actionBody = (body: string): Rec | null => {
  for (const line of body.split("\n")) { const m = /^1:(\{.*\})\s*$/.exec(line); if (m) { try { return JSON.parse(m[1]) as Rec; } catch { /* next */ } } }
  const m2 = /\{"ok":(true|false)[^\n]*?\}/.exec(body);
  if (m2) { try { return JSON.parse(m2[0]) as Rec; } catch { /* ignore */ } }
  return null;
};
async function haction(name: string, input: unknown, o: { host?: string; origin?: string | null; cookies?: Record<string, string>; ip?: string | null; path?: string } = {}) {
  const r = await hreq("POST", o.path ?? "/agent/login", { host: o.host, origin: o.origin, cookies: o.cookies, ip: o.ip, body: JSON.stringify(input === undefined ? [] : [input]), headers: { "next-action": actionId(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" } });
  return { ...r, json: actionBody(r.body) };
}

// ═══════════════ main ═══════════════
let exitCode = 1;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี — [http] = SKIP ไม่นับ)"} =====`);
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const ENVM = R(await import("@/lib/env" as string));
  const env = R(ENVM.env);
  const secure = ENVM.secureCookies === true;
  PORIGIN = new URL(String(env.APP_URL)).origin;
  PHOST = new URL(String(env.APP_URL)).host.toLowerCase();
  const HTTP_APP = argOf("--app-url") ?? String(env.APP_URL);
  HTTP_ORIGIN = new URL(HTTP_APP).origin; HTTP_HOST = new URL(HTTP_APP).host;
  const OTHER_HOST = `shop-${STAMP}.example`; // โดเมนร้านเอง/หลังบ้านจำลอง (ไม่ใช่ของแพลตฟอร์ม)
  const AUM = await tryImport("@/lib/platform/agent-auth");
  const AGM = await tryImport("@/lib/modules/agency");
  const TOKM = await tryImport("@/lib/modules/agency/tokens");
  const SESM = await tryImport("@/lib/core/session");
  const HASHM = await tryImport("@/lib/core/hash");
  const AU = (n: string): F => { const f = R(AUM.mod)[n]; if (typeof f !== "function") throw new AssertFail(`agent-auth ไม่มี ${n} (${AUM.err.slice(0, 80)})`); return f as F; };
  const AG = (n: string): F => { const f = R(AGM.mod)[n]; if (typeof f !== "function") throw new AssertFail(`agency facade ไม่มี ${n}`); return f as F; };
  const authHash = (label: string, data: string): string => (R(TOKM.mod).agentAuthHash as (l: string, d: string) => string)(label, data);
  hashOf = authHash;
  const AGENT_COOKIE = String((AU("agentCookieName") as unknown as () => string)());
  const STAFF_COOKIE = secure ? "__Host-shark_session" : "shark_session";
  const DEV_COOKIE_EXP = secure ? "__Host-shark_agent_dev" : "shark_agent_dev";

  // จดหมายของบริการ (ทางตรงของฟิกซ์เจอร์เท่านั้น — ชั้นเว็บไม่มี deps)
  const mails: { to: string; kind: string; code?: string; token?: string }[] = [];
  const OPEN_DEPS: Rec = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), kind: String(r.kind ?? ""), code: typeof r.code === "string" ? r.code : undefined, token: typeof r.token === "string" ? r.token : undefined }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const svcMeta = (): Rec => ({ clientKey: `qc:a12b:${hex(6)}`, ip: pubIp(), userAgent: "qc-a12b-svc", deps: OPEN_DEPS });
  const allTokens: string[] = [];
  type Who = { email: string; token: string; agentUserId: string; identityId: string; publicCode: string };
  /** ตัวตนใหม่ + session ผ่านบริการ (ทางฟิกซ์เจอร์ · ไม่ใช่ชั้นเว็บ) */
  const mkAgent = async (tag: string): Promise<Who> => {
    const email = mail(tag); usedEmails.push(email);
    const c = R(await AU("requestAgentLoginCode")({ email }, svcMeta()));
    ok(c.ok === true, `ขอรหัส ${tag}: ${fmt(c)}`);
    const code = [...mails].reverse().find((m) => m.to === email && m.kind === "LOGIN_CODE")?.code;
    const v = R(await AU("verifyAgentLoginCode")({ email, codeId: c.codeId, code, signup: { agencyName: `${QC_MARK} ${tag} ${STAMP}`, ownerName: `${QC_MARK} owner ${tag}` } }, svcMeta()));
    ok(v.ok === true, `ยืนยัน ${tag}: ${fmt(v)}`);
    const s = R(await AU("resolveAgentSession")(String(v.token)));
    const who = { email, token: String(v.token), agentUserId: String(s.agentUserId), identityId: String(R(s.identity).id), publicCode: String(R(s.identity).publicCode) };
    allTokens.push(who.token); createdUserIds.push(who.agentUserId); createdIdentityIds.push(who.identityId);
    return who;
  };
  /** session เพิ่มของผู้ใช้เดิม (ทางบริการ) */
  const moreSession = async (w: Who): Promise<string> => {
    const c = R(await AU("requestAgentLoginCode")({ email: w.email }, svcMeta()));
    const code = [...mails].reverse().find((m) => m.to === w.email && m.kind === "LOGIN_CODE")?.code;
    const v = R(await AU("verifyAgentLoginCode")({ email: w.email, codeId: c.codeId, code }, svcMeta()));
    ok(v.ok === true, `session เพิ่ม: ${fmt(v)}`);
    allTokens.push(String(v.token));
    return String(v.token);
  };
  /** แถวรหัสเข้าระบบที่ข้อสอบรู้รหัส (ชั้นเว็บไม่มีทางส่ง deps) — สูตร agent-auth.ts insertLoginCode */
  const plantCode = async (email: string): Promise<{ codeId: string; code: string }> => {
    const codeId = `alc_${hex(12)}`, code = String(100000 + (randomBytes(3).readUIntBE(0, 3) % 900000));
    usedEmails.push(email);
    await ins("AgentLoginCode", { id: codeId, target: authHash("login-target", email.toLowerCase()), codeHash: authHash("login-code", `${codeId}:${code}`), expiresAt: new Date(Date.now() + 10 * 60_000), createdAt: new Date() });
    return { codeId, code };
  };
  type Shop = { id: string; slug: string; unitId: string; ownerId: string };
  const mkShop = async (tag: string): Promise<Shop> => {
    const id = rid(`t${tag}`), unitId = rid(`u${tag}`), slug = `${SLUG}${STAMP}-${tag}`;
    await ins("Tenant", { id, name: `${QC_MARK} ร้าน ${tag}`, slug });
    tenantIds.push(id);
    await ins("BusinessUnit", { id: unitId, tenantId: id, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}` });
    const ownerId = rid(`o${tag}`);
    await ins("User", { id: ownerId, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `เจ้าของ ${tag}` });
    await ins("Membership", { id: rid(`mb${tag}`), userId: ownerId, tenantId: id, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date() });
    return { id, slug, unitId, ownerId };
  };
  const mkAccount = async (s: Shop, w: Who, status: string, member = true): Promise<string> => {
    const id = rid("acc");
    await ins("AgentAccount", { id, tenantId: s.id, identityId: w.identityId, code: `B${hex(3)}`, status, partyId: "qcparty", unitIds: [], legalName: `${QC_MARK} ${status}`, payeeType: "TH_JURISTIC", updatedAt: new Date() });
    if (member) await ins("AgentAccountMember", { id: rid("mem"), tenantId: s.id, agentAccountId: id, agentUserId: w.agentUserId, role: "OWNER", active: true, addedByAgentUserId: w.agentUserId, updatedAt: new Date() });
    return id;
  };
  const staffSession = async (tag: string): Promise<{ userId: string; token: string }> => {
    const userId = rid(`su${tag}`);
    await ins("User", { id: userId, email: `${EMAIL_PREFIX}staff-${tag}-${STAMP}@shark.local`, name: `พนักงาน ${tag}` });
    const token = `qcstaff${hex(24)}`;
    const sha = R(HASHM.mod).sha256 as (v: string) => string;
    await ins("Session", { id: rid("ss"), userId, tokenHash: sha(token), expiresAt: new Date(Date.now() + 86_400_000), idleExpiresAt: new Date(Date.now() + 86_400_000) });
    return { userId, token };
  };
  const ag = (token: string) => ({ [AGENT_COOKIE]: token });
  const sessRow = async (token: string) => (await q<{ revokedAt: Date | null; expiresAt: Date; agentUserId: string }>(`SELECT "revokedAt", "expiresAt", "agentUserId" FROM "AgentSession" WHERE "tokenHash" = $1`, [authHash("session", token)]))[0] ?? null;
  const codeRows = (email: string) => count(`SELECT count(*)::int AS n FROM "AgentLoginCode" WHERE target = $1`, [authHash("login-target", email.toLowerCase())]);
  const opsErrors = () => count(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level::text = 'ERROR' AND (source LIKE 'agency.%' OR source LIKE 'agent%')`);
  const byName = (set: SC[], name: string) => set.filter((c) => c.name === name);

  // ═══════════════ PC. ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม (ต้องเขียวก่อนมีโค้ด) ──");
  let X: Who | null = null, Y: Who | null = null;
  let SA: Shop | null = null, SB: Shop | null = null, SC_: Shop | null = null, SD: Shop | null = null, SE_: Shop | null = null;
  let fxErr = "";
  await st("PC-1", "[scope] ตัวช่วยขอบเขตคำขอ: getSessionUser (คุกกี้พนักงานจริง) เห็นผู้ใช้ · ไม่มีคุกกี้ ⇒ null · ตัวนับการอ่านคุกกี้ทำงาน", async () => {
    ok(SCOPE_OK, "next/dist ภายในเปลี่ยน");
    const s = await staffSession("pc1");
    const f = R(SESM.mod).getSessionUser as () => Promise<unknown>;
    const a = await inScope({ phase: "render", cookies: { [STAFF_COOKIE]: s.token } }, () => f());
    const b = await inScope({ phase: "render" }, () => f());
    eq([R(a.value).id, b.value, a.reads.includes(STAFF_COOKIE)], [s.userId, null, true], "ผล");
  });
  await st("PC-2", "[scope] ตัวจับ Set-Cookie (action) เห็นคุกกี้ที่ cookies().set ตั้ง · render ตั้งไม่ได้ (โยน) · redirect/notFound อ่าน digest ได้", async () => {
    const nh = R(await import("next/headers" as string));
    const nav = R(await import("next/navigation" as string));
    const a = await inScope({}, async () => { const j = await (nh.cookies as () => Promise<{ set: (n: string, v: string, o: Rec) => void }>)(); j.set("qc_probe", "v1", { path: "/", httpOnly: true }); return 1; });
    const b = await inScope({ phase: "render" }, async () => { const j = await (nh.cookies as () => Promise<{ set: (n: string, v: string) => void }>)(); j.set("qc_probe", "v1"); return 1; });
    const c = await inScope({ phase: "render" }, () => (nav.redirect as (u: string) => never)("/agent/login"));
    const d = await inScope({ phase: "render" }, () => (nav.notFound as () => never)());
    eq([a.set.map((x) => [x.name, x.value, x.attrs.httponly]), !!b.err, redirOf(c.digest), is404(d.digest)], [[["qc_probe", "v1", true]], true, { url: "/agent/login", status: 307 }, true], "ผล");
  });
  await st("PC-3", "ฟิกซ์เจอร์: เอเจนซี่ X (ACTIVE ที่ร้าน A และ E · SUSPENDED ที่ D) · Y (PENDING ที่ C) · ร้าน B ไม่มีบัญชี · บริการ agentScope(X,A) ไม่ null · (X,B/C/D) null", async () => {
    try {
      X = await mkAgent("x"); Y = await mkAgent("y");
      SA = await mkShop("a"); SB = await mkShop("b"); SC_ = await mkShop("c"); SD = await mkShop("d"); SE_ = await mkShop("e");
      await mkAccount(SA, X, "ACTIVE"); await mkAccount(SE_, X, "ACTIVE"); await mkAccount(SD, X, "SUSPENDED"); await mkAccount(SC_, Y, "PENDING");
    } catch (e) { fxErr = errMsg(e); throw e; }
    const sc = async (s: Shop) => (await AU("agentScope")(X!.token, { shopSlug: s.slug })) !== null;
    eq([await sc(SA), await sc(SE_), await sc(SB), await sc(SC_), await sc(SD)], [true, true, false, false, false], "agentScope");
  });
  await st("PC-4", "[code] คุกกี้พนักงาน/เอเจนซี่ชื่อต่าง (core/session.ts vs agentCookieName) · agent-auth ส่งออก agentCookieName/agentCookieOptions/resolveAgentSession/agentScope", () => {
    ok(AGENT_COOKIE !== STAFF_COOKIE && /shark_agent$/.test(AGENT_COOKIE) && read("src/lib/core/session.ts").includes("shark_session"), `ชื่อ ${AGENT_COOKIE}`);
    for (const n of ["agentCookieName", "agentCookieOptions", "resolveAgentSession", "agentScope", "logoutAgentSession", "logoutAllAgentSessions", "selectAgentAccount", "agentAcceptInvite"]) AU(n);
  });
  // ORACLE-EDIT r1 (ผู้เขียนข้อสอบ · ผู้คุมอนุญาต 10 ธ.ค.): ข้อที่ล็อกอินซ้ำ/ออกจากระบบใช้เอเจนซี่ L ของตัวเอง (ไม่ใช่ X ฟิกซ์เจอร์ร่วม) — กัน X.token ถูกเพิกถอน
  //   และกัน X สะสม session จนชนเพดาน 20 ใบ/ผู้ใช้ (ใบเก่าสุด = X.token ถูกปิด) · ความเข้มของข้อไม่เปลี่ยน
  let L: Who | null = null;
  const needL = async (): Promise<Who> => (L ??= await mkAgent("l"));
  const needFx = () => { if (!X || !Y || !SA || !SB || !SC_ || !SD || !SE_) throw new AssertFail(`ฟิกซ์เจอร์ไม่พร้อม (${fxErr || "PC-3"})`); return { X: X!, Y: Y!, SA: SA!, SB: SB!, SC: SC_!, SD: SD!, SE: SE_! }; };

  // ═══════════════ SN. โครง/สัญญาชื่อ ═══════════════
  console.log("\n── SN: โครง · สัญญาชื่อ ──");
  const WEB_EXPORTS = ["agentDeviceCookieName", "agentPlatformOrigin", "agentHostOk", "agentWebMeta", "safeNext", "requireAgent", "requireAgentShop", "withAgentToken", "agentPage", "agentAction", "agentPublicAction", "agentRoute", "AgentReq"];
  const ACT_EXPORTS = ["agentRequestCodeAction", "agentVerifyCodeAction", "agentLogoutAction", "agentLogoutAllAction", "agentSelectShopAction", "agentAcceptInviteAction"];
  await st("SN-1", `[code] ${WEB_FILE} ส่งออกครบ (SN-1) · AGENT_RESERVED_SEGMENTS มี join/login/logout/me`, () => {
    const m = need(WEBM, WEB_FILE);
    const miss = WEB_EXPORTS.filter((n) => typeof m[n] !== "function");
    if (miss.length) throw new NotBuilt(`ยังไม่ส่งออก ${miss.join(", ")}`);
    const rs = m.AGENT_RESERVED_SEGMENTS;
    ok(Array.isArray(rs) && ["join", "login", "logout", "me"].every((x) => (rs as string[]).includes(x)), `AGENT_RESERVED_SEGMENTS ${fmt(rs)}`);
  });
  await st("SN-2", `[code] ${ACT_FILE}: "use server" บรรทัดแรก · ส่งออกครบ 6 ตัว · ทุก export = export const X = agentAction(/agentPublicAction( (S1)`, () => {
    const t = read(ACT_FILE);
    if (!t) throw new NotBuilt(`ไม่มี ${ACT_FILE}`);
    const s = stripComments(t);
    ok(/^\s*["']use server["'];?/.test(s), "ไม่มี \"use server\" บรรทัดแรก");
    const ex = [...s.matchAll(/^export\s+(?:const|let|var|async\s+function|function|default|\{|type|interface|class)\s*([A-Za-z0-9_]*)/gm)].map((x) => x[0]);
    const bad = ex.filter((x) => !/^export\s+(const|type|interface)\s/.test(x));
    eq(bad, [], "export ที่ไม่ใช่ const");
    const consts = [...s.matchAll(/^export\s+const\s+(\w+)\s*(?::[^=]+)?=\s*(\w+)\(/gm)].map((x) => [x[1], x[2]]);
    eq(consts.filter(([, w]) => w !== "agentAction" && w !== "agentPublicAction"), [], "ตัวห่อของ export");
    const m = need(ACTM, ACT_FILE);
    const miss = ACT_EXPORTS.filter((n) => typeof m[n] !== "function");
    if (miss.length) throw new NotBuilt(`ยังไม่ส่งออก ${miss.join(", ")}`);
  });
  await st("SN-3", `[code] ${ROUTE_FILE}: ส่งออก POST = agentRoute( เท่านั้น · ไม่มี GET (ไม่มี GET logout §2.2)`, () => {
    const t = stripComments(read(ROUTE_FILE));
    if (!t) throw new NotBuilt(`ไม่มี ${ROUTE_FILE}`);
    ok(/^export\s+const\s+POST\s*=\s*agentRoute\(/m.test(t), "POST ไม่ใช่ agentRoute(");
    eq([...t.matchAll(/^export\s+(?:async\s+)?(?:const|function)\s+(\w+)/gm)].map((x) => x[1]).filter((n) => n !== "POST"), [], "export อื่น");
    const m = need(ROUTEM, ROUTE_FILE);
    eq([typeof m.POST, typeof m.GET], ["function", "undefined"], "ชนิด");
  });
  await st("SN-4", `[code] ${LOGIN_PAGE}: export default agentPage(…, { public: true }) · metadata robots noindex/nofollow + referrer no-referrer · อ้าง agentRequestCodeAction + agentVerifyCodeAction (OC-5)`, async () => {
    const t = stripComments(read(LOGIN_PAGE));
    if (!t) throw new NotBuilt(`ไม่มี ${LOGIN_PAGE}`);
    ok(/export\s+default\s+agentPage\(/.test(t) && /public\s*:\s*true/.test(t), "ไม่ใช่ agentPage public");
    const pageFiles = walk("src/app/agent").filter((f) => /\.(tsx?|mts)$/.test(f)).map((f) => stripComments(read(f))).join("\n");
    ok(/agentRequestCodeAction/.test(pageFiles) && /agentVerifyCodeAction/.test(pageFiles), "ไม่มีหน้าที่อ้าง action ขอรหัส/ยืนยัน");
    const m = R((await tryImport("@/app/agent/login/page" as string)).mod);
    const md = R(m.metadata);
    eq([R(md.robots).index, R(md.robots).follow, md.referrer], [false, false, "no-referrer"], "metadata");
  });
  await st("SN-5", "[code] ทุก page.tsx ใต้ src/app/agent = export default agentPage( · route.ts = export const <METHOD> = agentRoute( · \"use server\" มีแค่บรรทัดแรกของไฟล์ action (S1 อิสระจาก fitness)", () => {
    const files = walk("src/app/agent");
    if (!files.length) throw new NotBuilt("ไม่มี src/app/agent");
    const bad: string[] = [];
    for (const f of files) {
      const s = stripComments(read(f));
      if (/\/page\.tsx?$/.test(f) && !/export\s+default\s+agentPage\(/.test(s)) bad.push(`${f}: page`);
      if (/\/route\.ts$/.test(f) && ([...s.matchAll(/^export\s+(?:async\s+)?(?:const|function)\s+(\w+)\s*=?\s*(\w*)/gm)].some((x) => !/^(GET|POST|PUT|PATCH|DELETE)$/.test(x[1]) || x[2] !== "agentRoute") || /^export\s+(async\s+)?function/m.test(s))) bad.push(`${f}: route`);
      const us = [...s.matchAll(/["']use server["']/g)].map((x) => x.index ?? 0);
      if (us.length && (us.length > 1 || s.slice(0, us[0]).trim() !== "")) bad.push(`${f}: use server`);
    }
    eq(bad, [], "ไฟล์ผิดแบบ");
  });
  await st("SN-6", "[code] ขอบเขตไฟล์ (§6 ห้ามแตะ): proxy · core/{session,rbac,db,origin,rate-limit-db,email} · app/logout · prisma · next.config · package.json · agency/** (ยกเว้น accounts-core) · ข้อสอบใบอื่น ไม่เปลี่ยนจาก BASE · agent-auth.ts ไม่มีบรรทัดถูกลบ", () => {
    // ORACLE-EDIT(ผู้คุม 11 ธ.ค. 2569 · LEAN §2): ข้อขอบเขตไฟล์มีความหมายเฉพาะก่อนใบนี้รวมเข้าฐาน — เมื่อ merge ของใบ (a955f271a) อยู่ในประวัติแล้ว ไฟล์ต้องห้ามถูกใบอื่นแก้ได้ (แดงขอบเขต ไม่ใช่พฤติกรรม) ⇒ ผ่าน
    if (git(["merge-base", "a955f271a2747c48160597a0f579fbd1c996c12a", "HEAD"]).trim() === "a955f271a2747c48160597a0f579fbd1c996c12a") return;
    const frozen = ["src/proxy.ts", "src/lib/core/session.ts", "src/lib/core/rbac.ts", "src/lib/core/db.ts", "src/lib/core/origin.ts", "src/lib/core/rate-limit-db.ts", "src/lib/core/email.ts", "src/app/logout", "prisma", "next.config.ts", "package.json", "pnpm-lock.yaml", "src/lib/modules/agency"];
    const changed = [...git(["diff", "--name-only", BASE_SHA, "--", ...frozen]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...frozen]).split("\n")].filter(Boolean)
      .filter((f) => f !== "src/lib/modules/agency/accounts-core.ts")
      // ORACLE-EDIT(A2.2) ผู้เขียนข้อสอบ · ผู้คุมอนุญาต 11 ธ.ค.: ใบ A2.2 แก้ agency/{agent-portal,agent-side,portal-core}.ts ได้ (hunk เพิ่มอย่างเดียว · ใบ A2.2 §4) — ไฟล์ความปลอดภัยอื่นยังตรวจเต็ม
      .filter((f) => !["src/lib/modules/agency/agent-portal.ts", "src/lib/modules/agency/agent-side.ts", "src/lib/modules/agency/portal-core.ts"].includes(f));
    // ORACLE-EDIT(ผู้คุม 10 ธ.ค. 2569 · LEAN §2): หลังรวมเข้าฐาน ข้อสอบของใบอื่นขยับได้ (แดงขอบเขต ไม่ใช่พฤติกรรม) ⇒ ไม่นับส่วน "ข้อสอบใบอื่น" — ไฟล์ต้องห้ามด้านความปลอดภัย (frozen) ยังตรวจเต็ม
    const suites = ([] as string[]).concat([...git(["diff", "--name-only", BASE_SHA, "--", "scripts"]).split("\n")]).filter(() => false).filter((f) => /^scripts\/qc-[\w.-]+\.mts$/.test(f) && f !== "scripts/qc-trips-a1.2b.mts");
    const del = git(["diff", "--numstat", BASE_SHA, "--", "src/lib/platform/agent-auth.ts"]).trim().split("\t")[1] ?? "0";
    eq([changed, suites, Number(del) || 0], [[], [], 0], "ไฟล์นอกขอบเขต");
  });

  // ═══════════════ CK. คุกกี้ ═══════════════
  console.log("\n── CK: คุกกี้ session + คุกกี้เครื่อง ──");
  /** ยืนยันรหัสผ่านชั้นเว็บ (รหัสฝังเอง) */
  const webVerify = async (email: string, o: ScopeOpt = {}, extra: Rec = {}) => {
    const c = await plantCode(email);
    const r = await inScope(o, () => A("agentVerifyCodeAction")({ email, codeId: c.codeId, code: c.code, ...extra }));
    if (r.err && !r.digest) throw new AssertFail(`action โยน: ${errMsg(r.err)}`);
    return { ...r, res: R(r.value), codeId: c.codeId, code: c.code };
  };
  await st("CK-1", "verify สำเร็จ ⇒ { ok, next } คีย์ตรงตัว · Set-Cookie session: ชื่อ agentCookieName · Path=/ · HttpOnly · SameSite=Lax · Secure ⇔ secureCookies · ไม่มี Domain · Expires = expiresAt ในฐาน (±2 วิ) ≤ 30 วัน (H1)", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const r = await webVerify(x.email);
    eq(Object.keys(r.res).sort(), ["next", "ok"], `ผล ${fmt(r.res)}`);
    const c = byName(r.set, AGENT_COOKIE);
    ok(c.length === 1, `Set-Cookie ${fmt(r.set.map((s) => s.name))}`);
    const k = c[0];
    allTokens.push(k.value);
    const row = await sessRow(k.value);
    ok(row && row.agentUserId === x.agentUserId, "token ในคุกกี้ไม่ใช่ session ของ X");
    const exp = Date.parse(String(k.attrs.expires ?? ""));
    eq([k.attrs.path, k.attrs.httponly, String(k.attrs.samesite ?? "").toLowerCase(), k.attrs.secure === true, "domain" in k.attrs], ["/", true, "lax", secure, false], "แฟล็ก");
    ok(Math.abs(exp - row!.expiresAt.getTime()) <= 2000 && exp <= Date.now() + 30 * 86_400_000 + 5000, `Expires ${k.attrs.expires} vs ${row!.expiresAt.toISOString()}`);
  });
  await st("CK-2", "หมุน: มีคุกกี้ session เดิม (ใช้ได้) ⇒ verify ใหม่ ⇒ token ใหม่ ≠ เดิม · session เดิม revokedAt ไม่ว่าง · session ใหม่เป็นของผู้ใช้เดิม", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const old = await moreSession(x);
    const r = await webVerify(x.email, { cookies: ag(old) });
    const nv = byName(r.set, AGENT_COOKIE)[0]?.value ?? "";
    allTokens.push(nv);
    eq([r.res.ok, nv !== "" && nv !== old, (await sessRow(old))?.revokedAt instanceof Date, (await sessRow(nv))?.agentUserId], [true, true, true, x.agentUserId], "ผล");
  });
  await st("CK-3", "คุกกี้เครื่อง (m1): action แรกไม่มีคุกกี้เครื่อง ⇒ ตั้ง agentDeviceCookieName() = ชื่อตามกติกา · ค่า ^[A-Za-z0-9_-]{43}$ · Path=/ · HttpOnly · SameSite=Lax · Secure ⇔ secureCookies · ไม่มี Domain · อายุ ~1 ปี", async () => {
    eq(W("agentDeviceCookieName")(), DEV_COOKIE_EXP, "ชื่อ");
    const r = await inScope({}, () => A("agentRequestCodeAction")({ email: mail("ck3") }));
    usedEmails.push(mail("ck3"));
    const d = byName(r.set, DEV_COOKIE_EXP);
    ok(d.length === 1, `ไม่มีคุกกี้เครื่อง ${fmt(r.set.map((s) => s.name))} · ผล ${fmt(r.value)}`);
    const k = d[0];
    const life = k.attrs["max-age"] !== undefined ? Number(k.attrs["max-age"]) : (Date.parse(String(k.attrs.expires)) - Date.now()) / 1000;
    eq([/^[A-Za-z0-9_-]{43}$/.test(k.value), k.attrs.path, k.attrs.httponly, String(k.attrs.samesite ?? "").toLowerCase(), k.attrs.secure === true, "domain" in k.attrs, Math.abs(life - 31_536_000) <= 86_400], [true, "/", true, "lax", secure, false, true], "แฟล็ก");
  });
  await st("CK-4", "คุกกี้เครื่องผิดรูป ('x', 44 ตัว, มี '.') ⇒ ตั้งใหม่รูปถูก · คุกกี้เครื่องถูกรูป ⇒ ไม่ตั้งใหม่ด้วยค่าอื่น", async () => {
    const outs: string[] = [];
    for (const bad of ["x", "A".repeat(44), `${"A".repeat(40)}.ab`]) {
      const r = await inScope({ cookies: { [DEV_COOKIE_EXP]: bad } }, () => A("agentRequestCodeAction")({ email: mail(`ck4${outs.length}`) }));
      usedEmails.push(mail(`ck4${outs.length}`));
      outs.push(byName(r.set, DEV_COOKIE_EXP)[0]?.value ?? "(ไม่ตั้ง)");
    }
    const good = randomBytes(32).toString("base64url");
    const r2 = await inScope({ cookies: { [DEV_COOKIE_EXP]: good } }, () => A("agentRequestCodeAction")({ email: mail("ck4g") }));
    usedEmails.push(mail("ck4g"));
    const again = byName(r2.set, DEV_COOKIE_EXP)[0]?.value;
    ok(outs.every((v) => /^[A-Za-z0-9_-]{43}$/.test(v)), `ผิดรูป ⇒ ${fmt(outs)}`);
    ok(again === undefined || again === good, `ถูกรูปถูกแทน ${again}`);
  });
  await st("CK-5", "ออก (agentLogoutAction): revoke session ในฐาน · Set-Cookie ลบคุกกี้ session (ค่าว่าง/หมดอายุ · Path=/ · Secure ⇔ secureCookies — ไม่งั้นเบราว์เซอร์ทิ้งการลบ __Host-) · ไม่แตะคุกกี้พนักงาน", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const t = await moreSession(x);
    const s = await staffSession("ck5");
    const r = await inScope({ cookies: { ...ag(t), [STAFF_COOKIE]: s.token } }, () => A("agentLogoutAction")());
    const c = byName(r.set, AGENT_COOKIE)[0];
    const staffRevoked = (await q<{ r: Date | null }>(`SELECT "revokedAt" AS r FROM "Session" WHERE "userId" = $1`, [s.userId]))[0]?.r;
    eq([R(r.value).ok, (await sessRow(t))?.revokedAt instanceof Date, !!c && isClear(c), c?.attrs.path, (c?.attrs.secure === true) === secure, byName(r.set, STAFF_COOKIE).length, staffRevoked ?? null], [true, true, true, "/", true, 0, null], "ผล");
  });
  await st("CK-6", "ออกทุกเครื่อง (agentLogoutAllAction): 2 session ของผู้ใช้ ⇒ ทั้งคู่ revoke · ลบคุกกี้ · คุกกี้ของอีกเครื่องเปิด requireAgent ⇒ redirect login (H9)", async () => {
    const x = await mkAgent("ck6"); // ORACLE-EDIT r1: ออกทุกเครื่องด้วยเอเจนซี่ของข้อเอง (เดิมใช้ X ร่วม ⇒ X.token ถูกเพิกถอน)
    const t1 = await moreSession(x), t2 = await moreSession(x);
    const r = await inScope({ cookies: ag(t1) }, () => A("agentLogoutAllAction")());
    const p = await inScope({ phase: "render", cookies: ag(t2) }, () => W("requireAgent")());
    eq([R(r.value).ok, (await sessRow(t1))?.revokedAt instanceof Date, (await sessRow(t2))?.revokedAt instanceof Date, isClear(byName(r.set, AGENT_COOKIE)[0] ?? { name: "", value: "x", attrs: {} }), redirOf(p.digest)?.url.startsWith("/agent/login")], [true, true, true, true, true], "ผล");
  });
  await st("CK-7", "[scope] render (หน้า GET) ตั้ง/ลบคุกกี้ไม่ได้: requireAgent ด้วย token ใช้ไม่ได้ ⇒ redirect โดยไม่มี Set-Cookie (ไม่พยายามลบคุกกี้ใน RSC) · agentPage public ไม่มี Set-Cookie", async () => {
    const p = await inScope({ phase: "render", cookies: ag(`ag_${"A".repeat(43)}`) }, () => W("requireAgent")());
    const pageFn = W("agentPage")(async () => "ok", { public: true }) as unknown as (a: Rec) => Promise<unknown>;
    const q2 = await inScope({ phase: "render" }, () => pageFn({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
    eq([!!redirOf(p.digest), p.set.length, q2.err ? errMsg(q2.err) : "ok", q2.set.length], [true, 0, "ok", 0], "ผล");
  });

  // ORACLE-ADD r1 (ข้อสอบตรวจซ้ำหลังอ่านโค้ดผู้สร้าง 803d07705)
  await st("CK-8", "[scope] ออก (agentLogoutAction) ด้วยคุกกี้ session ที่ตายแล้ว (revoke) / ผิดรูป ⇒ { ok:true } · ยังลบคุกกี้ (ค่าว่าง/หมดอายุ · Path=/ · Secure ⇔ secureCookies) — คุกกี้ค้างต้องลบได้", async () => {
    const z = await mkAgent("ck8");
    const dead = await moreSession(z);
    await AU("logoutAgentSession")(dead);
    const outs: unknown[] = [];
    for (const t of [dead, "garbage", `ag_${"Z".repeat(43)}`]) {
      const r = await inScope({ cookies: ag(t) }, () => A("agentLogoutAction")());
      const c = byName(r.set, AGENT_COOKIE)[0];
      outs.push([R(r.value).ok, !!c && isClear(c), c?.attrs.path, (c?.attrs.secure === true) === secure]);
    }
    eq(outs, [[true, true, "/", true], [true, true, "/", true], [true, true, "/", true]], "ผล");
  });

  // ═══════════════ HO. ด่าน Host/Origin (S1 · H4 · m8) ═══════════════
  console.log("\n── HO: ด่าน Host/Origin ──");
  const BAD_GATES: [string, ScopeOpt][] = [
    ["host โดเมนร้าน", { host: OTHER_HOST, origin: `https://${OTHER_HOST}` }],
    ["x-forwarded-host ต่าง", { xfh: OTHER_HOST }],
    ["ไม่มี Origin", { origin: null }],
    ["Origin ต่างต้นทาง", { origin: "https://evil.example" }],
    ["Origin null", { origin: "null" }],
  ];
  await st("HO-1", "[scope] agentAction/agentPublicAction ตัวอย่าง: 5 แบบผิด ⇒ { ok:false, code:WRONG_HOST } · ไม่เรียก fn · ไม่อ่านคุกกี้เลย · ไม่มี Set-Cookie · แบบถูก ⇒ เรียก fn", async () => {
    const { X: x } = needFx();
    let called = 0;
    const act = W("agentAction")(async () => { called++; return { ok: true, probe: 1 }; }) as unknown as F;
    const pub = W("agentPublicAction")(async () => { called++; return { ok: true, probe: 2 }; }) as unknown as F;
    const bad: string[] = [];
    for (const [n, o] of BAD_GATES) for (const [w, f] of [["action", act], ["public", pub]] as const) {
      const r = await inScope({ ...o, cookies: ag(x.token) }, () => f({}));
      const v = R(r.value);
      if (v.ok !== false || v.code !== "WRONG_HOST" || r.reads.length || r.set.length) bad.push(`${w}/${n}: ${fmt(v)} reads=${r.reads.length} set=${r.set.length}`);
    }
    eq([bad, called], [[], 0], "ผิดแบบ");
    const g1 = await inScope({ cookies: ag(x.token) }, () => act({}));
    const g2 = await inScope({}, () => pub({}));
    eq([R(g1.value).probe, R(g2.value).probe, called], [1, 2, 2], "แบบถูก");
  });
  await st("HO-2", "[scope] action จริงทุกตัว × 5 แบบผิด ⇒ WRONG_HOST · ไม่มี Set-Cookie · ฐานไม่เปลี่ยน (นับ AgentLoginCode ของอีเมล · AgentSession ของ X · activeAgentAccountId)", async () => {
    const { X: x, SA: a } = needFx();
    const em = mail("ho2"); usedEmails.push(em);
    const c = await plantCode(x.email);
    const inputs: Record<string, unknown> = { agentRequestCodeAction: { email: em }, agentVerifyCodeAction: { email: x.email, codeId: c.codeId, code: c.code }, agentLogoutAction: undefined, agentLogoutAllAction: undefined, agentSelectShopAction: { shop: a.slug }, agentAcceptInviteAction: { shop: a.slug, inviteToken: "x".repeat(43) } };
    const before = [await codeRows(em), await count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "agentUserId" = $1 AND "revokedAt" IS NULL`, [x.agentUserId]), await count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "agentUserId" = $1 AND "activeAgentAccountId" IS NOT NULL`, [x.agentUserId]), await count(`SELECT count(*)::int AS n FROM "AgentLoginCode" WHERE id = $1 AND "usedAt" IS NULL AND attempts = 0`, [c.codeId])];
    const bad: string[] = [];
    for (const n of ACT_EXPORTS) for (const [g, o] of BAD_GATES) {
      const r = await inScope({ ...o, cookies: ag(x.token) }, () => A(n)(inputs[n]));
      const v = R(r.value);
      if (v.code !== "WRONG_HOST" || r.set.length) bad.push(`${n}/${g}: ${fmt(v)} set=${r.set.map((s) => s.name)}`);
    }
    const after = [await codeRows(em), await count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "agentUserId" = $1 AND "revokedAt" IS NULL`, [x.agentUserId]), await count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "agentUserId" = $1 AND "activeAgentAccountId" IS NOT NULL`, [x.agentUserId]), await count(`SELECT count(*)::int AS n FROM "AgentLoginCode" WHERE id = $1 AND "usedAt" IS NULL AND attempts = 0`, [c.codeId])];
    eq(bad.slice(0, 4), [], `ผิด ${bad.length}`);
    eq(after, before, "ฐาน");
  });
  await st("HO-3", "[scope] agentPage: host ผิด / x-forwarded-host ผิด ⇒ redirect 307 (ไม่ใช่ 308) ไป origin แพลตฟอร์ม + path ขึ้นต้น /agent · ไม่อ่านคุกกี้ · ไม่เรียก fn (S1 · S3 ข้อ 2 · OC-3)", async () => {
    let called = 0;
    const pageFn = W("agentPage")(async () => { called++; return "x"; }, { public: true }) as unknown as (a: Rec) => Promise<unknown>;
    const outs: unknown[] = [];
    for (const o of [{ host: OTHER_HOST }, { xfh: OTHER_HOST }] as ScopeOpt[]) {
      const r = await inScope({ ...o, phase: "render", cookies: { [AGENT_COOKIE]: `ag_${"B".repeat(43)}` } }, () => pageFn({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }));
      const rd = redirOf(r.digest);
      const u = rd ? new URL(rd.url, "http://relative.invalid") : null;
      outs.push([rd?.status, u?.origin, !!u?.pathname.startsWith("/agent"), r.reads.length]);
    }
    eq([outs, called], [[[307, PORIGIN, true, 0], [307, PORIGIN, true, 0]], 0], "ผล");
  });
  await st("HO-4", "[scope] agentHostOk: host ตรง ⇒ true · host ต่าง / xfh ต่าง / ไม่มี host ⇒ false · host ตัวใหญ่ของแพลตฟอร์ม ⇒ true (เทียบตัวเล็ก)", async () => {
    const f = W("agentHostOk");
    const v = async (o: ScopeOpt) => (await inScope(o, () => f())).value;
    eq([await v({}), await v({ host: OTHER_HOST }), await v({ xfh: OTHER_HOST }), await v({ host: null }), await v({ host: PHOST.toUpperCase() })], [true, false, false, false, true], "ผล");
  });

  // ORACLE-ADD r1
  await st("HO-5", "[scope] Origin ใกล้เคียงแต่ไม่ตรง (มี / ท้าย · สลับ http/https · พอร์ตอื่น · ต่อท้าย host · สองค่า) และ x-forwarded-host หลายค่าที่ค่าแรกเป็นร้าน ⇒ WRONG_HOST ไม่เรียก fn ไม่มี Set-Cookie", async () => {
    let called = 0;
    const pub = W("agentPublicAction")(async () => { called++; return { ok: true }; }) as unknown as F;
    const u = new URL(PORIGIN);
    const swapped = `${u.protocol === "https:" ? "http:" : "https:"}//${u.host}`;
    const port = `${u.protocol}//${u.hostname}:${Number(u.port || (u.protocol === "https:" ? 443 : 80)) + 1}`;
    const origins = [`${PORIGIN}/`, swapped, port, `${PORIGIN}.evil.example`, `${PORIGIN} ${PORIGIN}`, `${PORIGIN}, https://evil.example`];
    const bad: string[] = [];
    for (const o of origins) { const r = await inScope({ origin: o }, () => pub({})); if (R(r.value).code !== "WRONG_HOST" || r.set.length) bad.push(`origin ${o}: ${fmt(r.value)}`); }
    const x = await inScope({ xfh: `${OTHER_HOST}, ${PHOST}` }, () => pub({}));
    if (R(x.value).code !== "WRONG_HOST" || x.set.length) bad.push(`xfh: ${fmt(x.value)}`);
    eq([bad, called], [[], 0], "ผล");
  });

  // ═══════════════ AV. APP_URL ไม่พร้อม (S3 · H4b) ═══════════════
  console.log("\n── AV: APP_URL บน production ต้อง fail closed ──");
  const probe = (appUrl: string): Rec => {
    const r = spawnSync(join(ROOT, "node_modules/.bin/tsx"), ["scripts/qc-trips-a1.2b.mts", "--probe-s3"], { cwd: ROOT, env: { ...process.env, QC_PROBE_APP_ENV: "production", QC_PROBE_APP_URL: appUrl, NODE_OPTIONS: "--max-old-space-size=2048" }, encoding: "utf8", timeout: 180_000, maxBuffer: 16 * 1024 * 1024 });
    const line = `${r.stdout ?? ""}`.split("\n").find((l) => l.startsWith("PROBE_S3 "));
    if (!line) throw new AssertFail(`โพรเซสลูกไม่มีผล (exit ${r.status}) ${`${r.stderr ?? ""}`.slice(-200)}`);
    const o = JSON.parse(line.slice(9)) as Rec;
    if (typeof o.error === "string" && o.error.startsWith("NOTBUILT")) throw new NotBuilt(o.error.slice(9));
    if (o.error) throw new AssertFail(`โพรเซสลูก: ${o.error}`);
    return o;
  };
  await st("AV-1", "[child] APP_ENV=production + APP_URL = http://localhost:3000 · https://127.0.0.1 · https://<x>.vercel.app · http://<โดเมน>.example ⇒ agentPlatformOrigin null · action UNAVAILABLE · route 503 ไม่มี Location · หน้าโยน error ไม่ใช่ redirect · ไม่เรียก fn · ไม่มี Set-Cookie", async () => {
    if (!WEBM.mod) need(WEBM, WEB_FILE);
    const bad: string[] = [];
    for (const u of ["http://localhost:3000", "https://127.0.0.1", `https://a12b-${STAMP}-git-x.vercel.app`, `http://qc-${STAMP}.example`]) {
      const o = probe(u);
      const okk = o.origin === null && R(o.action).code === "UNAVAILABLE" && R(o.publicAction).code === "UNAVAILABLE" && o.called === 0 && fmt(o.set) === "[]" && o.routeStatus === 503 && o.routeLocation === null && o.page === "threw";
      if (!okk) bad.push(`${u.replace(STAMP, "*")}: ${fmt(o)}`);
    }
    eq(bad, [], "ผล");
  });
  await st("AV-2", "[child] ตัวควบคุม: APP_ENV=production + APP_URL=https://qc-<stamp>.example ⇒ agentPlatformOrigin = origin นั้น · action/route ไปถึง fn (ไม่ใช่ UNAVAILABLE/503)", async () => {
    if (!WEBM.mod) need(WEBM, WEB_FILE);
    const u = `https://qc-${STAMP}.example`;
    const o = probe(u);
    eq([o.origin, R(o.action).code === "UNAVAILABLE", o.routeStatus === 503, Number(o.called) >= 2], [u, false, false, true], "ผล");
  });

  // ORACLE-ADD r1
  await st("AV-3", "[child] APP_ENV=production + APP_URL มี user:pass (https://u:p@qc-<stamp>.example) หรือชื่อไม่มีจุด (https://qcnodot) ⇒ agentPlatformOrigin null · action UNAVAILABLE · route 503 · ไม่เรียก fn", async () => {
    if (!WEBM.mod) need(WEBM, WEB_FILE);
    const bad: string[] = [];
    for (const u of [`https://u:p@qc-${STAMP}.example`, "https://qcnodot"]) {
      const o = probe(u);
      if (!(o.origin === null && R(o.action).code === "UNAVAILABLE" && o.routeStatus === 503 && o.called === 0)) bad.push(`${u.replace(STAMP, "*")}: ${fmt(o)}`);
    }
    eq(bad, [], "ผล");
  });

  // ═══════════════ CL. clientKey · meta ═══════════════
  console.log("\n── CL: clientKey · meta ──");
  await st("CL-1", "[scope] agentWebMeta: คีย์ ⊆ {clientKey, ip, userAgent} (ไม่มี now/deps แม้มีหัว x-now) · clientKey = \"d:\" + agentAuthHash(\"rate\", ค่าคุกกี้เครื่อง) · ไม่มี 'unknown'/'ip:'", async () => {
    const dev = randomBytes(32).toString("base64url");
    const r = await inScope({ cookies: { [DEV_COOKIE_EXP]: dev }, extra: { "x-now": "2020-01-01T00:00:00Z" } }, () => W("agentWebMeta")());
    const m = R(r.value);
    ok(Object.keys(m).every((k) => ["clientKey", "ip", "userAgent"].includes(k)), `คีย์ ${fmt(Object.keys(m))}`);
    eq([m.clientKey, "now" in m, "deps" in m], [`d:${authHash("rate", dev)}`, false, false], "meta");
  });
  await st("CL-2", "[scope] IP: x-real-ip ชนะ · ไม่มี ⇒ x-vercel-forwarded-for · ไม่มี ⇒ x-forwarded-for ตัวแรก · ไม่มีเลย ⇒ ip ว่าง (\"\"/undefined) และ clientKey ยังเป็น d: (ไม่ใช่ถังร่วม)", async () => {
    const m = async (ip: Record<string, string> | null) => R((await inScope({ ip }, () => W("agentWebMeta")())).value);
    const a = pubIp4(), b = pubIp4(), c = pubIp4();
    const r1 = await m({ "x-real-ip": a, "x-vercel-forwarded-for": b, "x-forwarded-for": `${c}, 10.0.0.1` });
    const r2 = await m({ "x-vercel-forwarded-for": b, "x-forwarded-for": `${c}, 10.0.0.1` });
    const r3 = await m({ "x-forwarded-for": ` ${c} , 10.0.0.1` });
    const r4 = await m(null);
    eq([r1.ip, r2.ip, r3.ip, r4.ip ?? "", /^d:v1:[0-9a-f]{64}$/.test(String(r4.clientKey))], [a, b, c, "", true], "ip");
  });
  await st("CL-3", "[scope] ไม่มี IP ⇒ agentRequestCodeAction = { ok:false, code:RATE_LIMITED, reason:NO_CLIENT } · ไม่มีแถวรหัส (ห้ามถังร่วม)", async () => {
    const em = mail("cl3"); usedEmails.push(em);
    const r = await inScope({ ip: null }, () => A("agentRequestCodeAction")({ email: em }));
    eq([R(r.value).ok, R(r.value).code, R(r.value).reason, await codeRows(em)], [false, "RATE_LIMITED", "NO_CLIENT", 0], "ผล");
  });
  await st("CL-4", "[scope] สองเครื่อง IP เดียว (H7 · A1.2.md:21 ข้อ 5): เครื่อง 1 ขอรหัสจนถังเครื่อง (codePerClient) เต็ม ⇒ RATE_LIMITED · เครื่อง 2 IP เดิม ⇒ ok", async () => {
    const lim = R(R(R(AUM.mod).AGENT_AUTH_LIMITS).codePerClient).limit as number;
    ok(typeof lim === "number" && lim > 0 && lim <= 40, `codePerClient ${lim}`);
    const ip = pubIp(), d1 = randomBytes(32).toString("base64url"), d2 = randomBytes(32).toString("base64url");
    let last: Rec = {};
    for (let i = 0; i <= lim; i++) {
      const em = mail(`cl4-${Math.floor(i / 3)}`); if (i % 3 === 0) usedEmails.push(em);
      last = R((await inScope({ ip: { "x-real-ip": ip }, cookies: { [DEV_COOKIE_EXP]: d1 } }, () => A("agentRequestCodeAction")({ email: em }))).value);
      if (i < lim && last.ok !== true) throw new AssertFail(`ครั้งที่ ${i + 1} ล้มก่อนเพดาน: ${fmt(last)}`);
    }
    const em2 = mail("cl4-other"); usedEmails.push(em2);
    const two = R((await inScope({ ip: { "x-real-ip": ip }, cookies: { [DEV_COOKIE_EXP]: d2 } }, () => A("agentRequestCodeAction")({ email: em2 }))).value);
    eq([last.code, two.ok], ["RATE_LIMITED", true], "ผล");
  });
  await st("CL-5", "[scope] อีเมลเดียวครั้งที่ 4 ใน 15 นาที ⇒ RATE_LIMITED + retryAfterSec > 0 ผ่านชั้นเว็บ (H7 · OC-7)", async () => {
    const em = mail("cl5"); usedEmails.push(em);
    const rs: Rec[] = [];
    for (let i = 0; i < 4; i++) rs.push(R((await inScope({}, () => A("agentRequestCodeAction")({ email: em }))).value));
    eq([rs.slice(0, 3).every((r) => r.ok === true), rs[3].code, Number(rs[3].retryAfterSec) > 0], [true, "RATE_LIMITED", true], fmt(rs[3]));
  });
  await st("CL-6", "[scope] คีย์แปลกในอินพุต (now/deps/clientKey) ไม่ไปถึงบริการ: ขอรหัส { email, now:'2001-01-01', deps:{} } ⇒ ok · แถวรหัสหมดอายุ ≈ นาฬิกาจริง + codeTtl (H10)", async () => {
    const em = mail("cl6"); usedEmails.push(em);
    const r = R((await inScope({ extra: { "x-now": "2001-01-01T00:00:00Z" } }, () => A("agentRequestCodeAction")({ email: em, now: "2001-01-01T00:00:00Z", deps: {}, clientKey: "unknown" }))).value);
    const row = (await q<{ e: Date }>(`SELECT "expiresAt" AS e FROM "AgentLoginCode" WHERE target = $1 ORDER BY "createdAt" DESC LIMIT 1`, [authHash("login-target", em)]))[0];
    ok(r.ok === true && row && row.e.getTime() > Date.now() && row.e.getTime() < Date.now() + 60 * 60_000, `ผล ${fmt(r)} · ${row?.e?.toISOString()}`);
  });

  // ═══════════════ EN. ไม่มี oracle อีเมล (§2.7 · H6) ═══════════════
  console.log("\n── EN: ไม่บอกว่ามีอีเมลในระบบ ──");
  await st("EN-1", "[scope] ขอรหัส อีเมลมีบัญชี vs ไม่มี: ผลรูปเดียวกัน (คีย์ · ok · maskedTo รูปเดียวกัน) · Set-Cookie ชื่อเดียวกัน · เวลามัธยฐานต่าง < 50 ms (8 คู่สลับ)", async () => {
    const known: string[] = [];
    for (let i = 0; i < 8; i++) { const r = R(await AG("createAgentIdentity")({ displayName: `${QC_MARK} en${i} ${STAMP}`, owner: { displayName: `${QC_MARK} en${i}`, login: { kind: "EMAIL", providerId: "email", subject: mail(`en-k${i}`) } } })); ok(r.ok === true, fmt(r)); createdIdentityIds.push(String(R(r.identity).id)); createdUserIds.push(String(r.agentUserId)); known.push(mail(`en-k${i}`)); usedEmails.push(mail(`en-k${i}`)); }
    const tk: number[] = [], tu: number[] = [];
    const shapes = new Set<string>();
    for (let i = 0; i < 8; i++) for (const [em, arr] of [[known[i], tk], [mail(`en-u${i}`), tu]] as const) {
      usedEmails.push(em);
      const t0 = performance.now();
      const r = await inScope({}, () => A("agentRequestCodeAction")({ email: em }));
      arr.push(performance.now() - t0);
      const v = R(r.value);
      shapes.add(JSON.stringify([v.ok, Object.keys(v).sort(), String(v.maskedTo ?? "").replace(/[A-Za-z0-9]/g, "a").length > 0, r.set.map((s) => s.name).sort()]));
    }
    eq(shapes.size, 1, `รูปผล ${[...shapes].join(" | ")}`);
    ok(JSON.parse([...shapes][0])[0] === true, "ไม่ ok");
    ok(Math.abs(median(tk) - median(tu)) < 50, `มัธยฐาน ${median(tk).toFixed(1)} vs ${median(tu).toFixed(1)} ms`);
  });
  await st("EN-2", "[scope] verify อีเมลยังไม่มีบัญชี ไม่ส่ง signup ⇒ LOGIN_UNAVAILABLE ไม่มีคุกกี้ session · รหัสเดิม + signup ⇒ ok + คุกกี้ (§2.7 รหัสไม่ถูกใช้)", async () => {
    const em = mail("en2");
    const c = await plantCode(em);
    const a = await inScope({}, () => A("agentVerifyCodeAction")({ email: em, codeId: c.codeId, code: c.code }));
    const b = await inScope({}, () => A("agentVerifyCodeAction")({ email: em, codeId: c.codeId, code: c.code, signup: { agencyName: `${QC_MARK} en2 ${STAMP}`, ownerName: `${QC_MARK} en2` } }));
    const tok = byName(b.set, AGENT_COOKIE)[0]?.value ?? "";
    if (tok) { allTokens.push(tok); const u = (await sessRow(tok))?.agentUserId; if (u) createdUserIds.push(u); }
    eq([R(a.value).code, byName(a.set, AGENT_COOKIE).length, R(b.value).ok, !!(await sessRow(tok))], ["LOGIN_UNAVAILABLE", 0, true, true], "ผล");
  });

  // ═══════════════ NX. ?next= (m3 · H12) ═══════════════
  console.log("\n── NX: safeNext ──");
  await st("NX-1", "safeNext: ภายในผ่าน (path+query · ทิ้ง hash) · ภายนอก/แปลก ⇒ /agent (//x · https: · /\\x · /agent%2F%2Fx · /agent/../app · %0d%0a · ยาว 4 KB · /agent/login · /agentx · ไม่ใช่สตริง)", () => {
    const f = W("safeNext") as unknown as (r: unknown) => string;
    const good: [unknown, string][] = [["/agent", "/agent"], ["/agent/", "/agent/"], ["/agent/me?tab=team#x", "/agent/me?tab=team"], [`${PORIGIN}/agent/me`, "/agent/me"]];
    const bad: unknown[] = ["//evil.example/agent", "https://evil.example/agent", "/\\evil.example", "/agent%2F%2Fevil.example", "/agent/../app", "/agent/%0d%0aSet-Cookie:x", "/agent\r\nx", `/agent/${"a".repeat(4096)}`, "/agent/login", "/agent/login?next=/agent", "/agentx", "/app", "javascript:alert(1)", "", null, 5, ["/agent"]];
    const wrong = [...good.filter(([i, o]) => f(i) !== o).map(([i, o]) => `${fmt(i)}→${f(i)} (ต้อง ${o})`), ...bad.filter((i) => f(i) !== "/agent").map((i) => `${fmt(i).slice(0, 40)}→${f(i).slice(0, 40)}`)];
    eq(wrong, [], "ผิด");
  });
  await st("NX-2", "[scope] verify ส่ง next ภายนอก ⇒ ผล next = /agent · ส่ง /agent/me ⇒ /agent/me", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const a = await webVerify(x.email, {}, { next: "//evil.example/x" });
    const b = await webVerify(x.email, {}, { next: "/agent/me" });
    for (const r of [a, b]) { const t = byName(r.set, AGENT_COOKIE)[0]?.value; if (t) allTokens.push(t); }
    eq([a.res.next, b.res.next], ["/agent", "/agent/me"], "next");
  });

  // ORACLE-ADD r1
  await st("NX-3", "safeNext กับ %-encoding ซ้อน · แบ็กสแลช · // · dot-segment · ตัวพิมพ์: ผลต้องเป็น /agent หรือ path ภายในที่ resolve แล้ว origin = แพลตฟอร์ม · ขึ้นต้น /agent/ · ไม่ใช่ login/logout · ไม่มี // \\ หรืออักขระควบคุมหลังถอดรหัสหนึ่งชั้น", () => {
    const f = W("safeNext") as unknown as (r: unknown) => string;
    const inputs = ["/agent/%2F%2Fevil.example", "/agent/%252F%252Fevil.example", "/agent/%5C%5Cevil.example", "/agent/%5cevil", "/agent/%2e%2e/app", "/agent/..%2f..%2fapp", "/agent/./login", "/agent/%6cogin", "/agent/%4cOGIN" /* = ร้าน slug LOGIN (ตัวพิมพ์ต่าง) ผ่านได้ */, "/agent//evil.example", "/agent/x/..//evil.example", "\\\\evil.example", "/%61gent/me", "%2Fagent", "/agent/logout", "/agent/logout/x", "https:/agent", "/agent?next=//evil.example", "/agent/%00", "/agent/%E0%A4%A", "/AGENT/me", "/agent\t/me"];
    const bad: string[] = [];
    for (const i of inputs) {
      const o = f(i);
      if (o === "/agent") continue;
      let dec = "";
      try { dec = decodeURIComponent(o); } catch { dec = "\\"; }
      const u = new URL(o, `${PORIGIN}/`);
      let pd = "";
      try { pd = decodeURIComponent(u.pathname); } catch { pd = "/agent/login"; }
      const okk = o.startsWith("/agent/") && u.origin === PORIGIN && /^\/agent(\/|$)/.test(u.pathname) && !/^\/agent\/(login|logout)(\/|$)/.test(pd) && !dec.includes("//") && !dec.includes("\\") && !/[\u0000-\u001f]/.test(dec);
      if (!okk) bad.push(`${i} → ${o}`);
    }
    eq(bad, [], "ผลที่ไม่ปลอดภัย");
  });

  // ═══════════════ SE. แยก session · ระงับ · ไม่แคช ═══════════════
  console.log("\n── SE: แยกจากพนักงาน · ระงับตายทันที · ไม่แคช ──");
  await st("SE-1", "[scope] คุกกี้พนักงานอย่างเดียว ⇒ requireAgent redirect /agent/login · ไม่อ่าน/ไม่ลบคุกกี้พนักงาน (H8)", async () => {
    const s = await staffSession("se1");
    const r = await inScope({ phase: "render", cookies: { [STAFF_COOKIE]: s.token } }, () => W("requireAgent")());
    eq([redirOf(r.digest)?.url.startsWith("/agent/login"), r.reads.includes(STAFF_COOKIE), r.set.length], [true, false, 0], "ผล");
  });
  await st("SE-2", "[scope] คุกกี้เอเจนซี่อย่างเดียว ⇒ getSessionUser (พนักงาน) = null · มีทั้งคู่ ⇒ ต่างคนต่างเห็นตัวเอง (H8)", async () => {
    const { X: x } = needFx();
    const s = await staffSession("se2");
    const g = R(SESM.mod).getSessionUser as () => Promise<unknown>;
    const a = await inScope({ phase: "render", cookies: ag(x.token) }, () => g());
    const both = { ...ag(x.token), [STAFF_COOKIE]: s.token };
    const b = await inScope({ phase: "render", cookies: both }, () => g());
    const c = await inScope({ phase: "render", cookies: both }, () => W("requireAgent")());
    eq([a.value, R(b.value).id, R(R(c.value).me).displayName !== undefined], [null, s.userId, true], `ผล ${errMsg(c.err)}`);
  });
  await st("SE-3", "[scope] /logout ของพนักงาน (GET เดิม) ไม่ลบคุกกี้เอเจนซี่ · session เอเจนซี่ยังใช้ได้ (ควบคุม + H8)", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const t = await moreSession(x);
    const s = await staffSession("se3");
    const lo = R(await import("@/app/logout/route" as string)).GET as (r: Request) => Promise<Response>;
    const r = await inScope({ cookies: { ...ag(t), [STAFF_COOKIE]: s.token } }, () => lo(new Request(`${PORIGIN}/logout`)));
    eq([byName(r.set, AGENT_COOKIE).length, byName(r.set, STAFF_COOKIE).length, (await sessRow(t))?.revokedAt ?? null], [0, 1, null], "ผล");
  });
  await st("SE-4", "[scope] ปิดผู้ใช้ (AgentUser.status ≠ ACTIVE) ⇒ requireAgent คำขอถัดไป redirect login · ปิดตัวตน (CLOSED) เช่นกัน (H9 · §2.9)", async () => {
    const z = await mkAgent("se4"), z2 = await mkAgent("se4b");
    const before = await inScope({ phase: "render", cookies: ag(z.token) }, () => W("requireAgent")());
    await pool.query(`UPDATE "AgentUser" SET status = 'DISABLED' WHERE id = $1`, [z.agentUserId]);
    await pool.query(`UPDATE "AgentIdentity" SET status = 'CLOSED' WHERE id = $1`, [z2.identityId]);
    const a = await inScope({ phase: "render", cookies: ag(z.token) }, () => W("requireAgent")());
    const b = await inScope({ phase: "render", cookies: ag(z2.token) }, () => W("requireAgent")());
    eq([before.err ? errMsg(before.err) : "ok", !!redirOf(a.digest)?.url.startsWith("/agent/login"), !!redirOf(b.digest)?.url.startsWith("/agent/login")], ["ok", true, true], "ผล");
  });
  await st("SE-5", "[scope] ร้านระงับบัญชี ⇒ requireAgentShop(ร้านนั้น) notFound คำขอถัดไปทันที · ร้านอื่นยังใช้ได้ · ไม่แคชข้ามคำขอ (H9 · §2.9)", async () => {
    const z = await mkAgent("se5");
    const s1 = await mkShop("se5a"), s2 = await mkShop("se5b");
    const acc = await mkAccount(s1, z, "ACTIVE"); await mkAccount(s2, z, "ACTIVE");
    const a = await inScope({ phase: "render", cookies: ag(z.token) }, () => W("requireAgentShop")(s1.slug));
    await pool.query(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [acc]);
    const b = await inScope({ phase: "render", cookies: ag(z.token) }, () => W("requireAgentShop")(s1.slug));
    const c = await inScope({ phase: "render", cookies: ag(z.token) }, () => W("requireAgentShop")(s2.slug));
    eq([R(R(a.value).shop).slug, is404(b.digest), R(R(c.value).shop).slug], [s1.slug, true, s2.slug], `ผล ${errMsg(a.err)}`);
  });
  await st("SE-6", "[scope] token ผิดรูป/ยาวเกิน/ไม่มีจริง ⇒ requireAgent redirect login · agentAction FORBIDDEN SESSION (OC-1) · ไม่มี ops ERROR ใหม่ · ไม่ throw อื่น (H10)", async () => {
    const e0 = await opsErrors();
    const outs: string[] = [];
    for (const t of ["x", `ag_${"A".repeat(43)}`, `ag_${"A".repeat(5000)}`, "ag_%00%0d%0a", "cs_" + "a".repeat(43)]) {
      const p = await inScope({ phase: "render", cookies: ag(t) }, () => W("requireAgent")());
      let called = 0;
      const act = W("agentAction")(async () => { called++; return { ok: true }; }) as unknown as F;
      const a = await inScope({ cookies: ag(t) }, () => act({}));
      outs.push(`${redirOf(p.digest)?.url.startsWith("/agent/login")}|${R(a.value).code}|${R(a.value).reason}|${called}`);
    }
    eq([new Set(outs).size, outs[0], await opsErrors()], [1, "true|FORBIDDEN|SESSION|0", e0], `ผล ${fmt(outs)}`);
  });
  await st("SE-7", "[code] agent-web.ts ไม่แคชข้ามคำขอ: ไม่มี new Map(/WeakMap(/unstable_cache/\"use cache\"/globalThis ระดับโมดูล · ไม่มี portalClientKey/\"unknown\"/\"ip:\" (m1) · ไม่มี now:/deps: · ไม่ import core/session", () => {
    const t = stripComments(read(WEB_FILE));
    if (!t) throw new NotBuilt(`ไม่มี ${WEB_FILE}`);
    const pats: [string, RegExp][] = [["new Map(", /new\s+(Weak)?Map\s*\(/], ["unstable_cache", /unstable_cache/], ["use cache", /["']use cache["']/], ["globalThis", /globalThis/], ["portalClientKey", /portalClientKey/], ["\"unknown\"", /["']unknown["']/], ["\"ip:\"", /["'`]ip:/], ["now:", /\bnow\s*:/], ["deps:", /\bdeps\s*:/], ["core/session", /@\/lib\/core\/session|core\/session["']/], ["use server", /["']use server["']/], ["use client", /["']use client["']/]];
    eq(pats.filter(([, re]) => re.test(t)).map(([n]) => n), [], "พบ");
  });

  // ═══════════════ XS. แยกร้าน (H5) ═══════════════
  console.log("\n── XS: แยกร้าน ──");
  await st("XS-1", "[scope] requireAgentShop ของ X: ร้าน A ⇒ ok { req, shop{slug,name}, scope{role} } · B (ไม่มีบัญชี) · C (PENDING ของ Y) · D (SUSPENDED) · ไม่มีจริง · A ตัวพิมพ์ใหญ่ · slug แปลก ⇒ notFound digest เดียวกันทุกกรณี · ไม่อ่านอะไรเกิน", async () => {
    const { X: x, SA: a, SB: b, SC: c, SD: d } = needFx();
    const okr = await inScope({ phase: "render", cookies: ag(x.token) }, () => W("requireAgentShop")(a.slug));
    const v = R(okr.value);
    eq([R(v.shop).slug, typeof R(v.shop).name, typeof R(v.scope).role, v.req !== undefined], [a.slug, "string", "string", true], `ร้าน A ${errMsg(okr.err)}`);
    const ds: string[] = [];
    for (const s of [b.slug, c.slug, d.slug, `${SLUG}${STAMP}-nope`, a.slug.toUpperCase(), "../a", "%2e%2e", "x".repeat(200)]) ds.push((await inScope({ phase: "render", cookies: ag(x.token) }, () => W("requireAgentShop")(s))).digest);
    eq([...new Set(ds)], ["NEXT_HTTP_ERROR_FALLBACK;404"], "digest");
  });
  await st("XS-2", "[scope] ผล requireAgentShop/requireAgent ไม่มี id ภายใน (agentUserId · identityId · tenantId · tokenHash) · scope ไม่มี tenantId (§4.1 · A1.2.md:161)", async () => {
    const { X: x, SA: a } = needFx();
    const r = R((await inScope({ phase: "render", cookies: ag(x.token) }, () => W("requireAgentShop")(a.slug))).value);
    const me = (await inScope({ phase: "render", cookies: ag(x.token) }, () => W("requireAgent")())).value;
    const blob = JSON.stringify({ shop: r.shop, scope: r.scope, me: R(me).me, req: r.req }) + inspect(r, { depth: 6, showHidden: true }) + inspect(me, { depth: 6, showHidden: true });
    const leaked = [x.agentUserId, x.identityId, a.id, "agentUserId", "identityId", "tenantId", "tokenHash"].filter((n) => blob.includes(n));
    eq(leaked, [], "รั่ว");
  });
  await st("XS-3", "[scope] agentSelectShopAction: A ⇒ { ok, role, status } คีย์ตรงตัว · B/C/ไม่มีจริง/A ตัวใหญ่ ⇒ ผล JSON เดียวกันทุกไบต์ (NOT_FOUND) · ไม่มี id ของร้าน C หรือบัญชีของ Y", async () => {
    const { X: x, SA: a, SB: b, SC: c } = needFx();
    const sel = async (s: string) => R((await inScope({ cookies: ag(x.token) }, () => A("agentSelectShopAction")({ shop: s }))).value);
    const g = await sel(a.slug);
    eq([Object.keys(g).sort(), g.ok], [["ok", "role", "status"], true], `ร้าน A ${fmt(g)}`);
    const outs = [await sel(b.slug), await sel(c.slug), await sel(`${SLUG}${STAMP}-nope`), await sel(a.slug.toUpperCase())].map((v) => JSON.stringify(v));
    const yAcc = (await q<{ id: string }>(`SELECT id FROM "AgentAccount" WHERE "tenantId" = $1`, [c.id]))[0]?.id ?? "none";
    eq([new Set(outs).size, R(JSON.parse(outs[0])).code, outs.some((o) => o.includes(c.id) || o.includes(yAcc))], [1, "NOT_FOUND", false], `ผล ${outs[0]}`);
  });
  await st("XS-4", "[scope] หน้า GET ไม่เขียน: requireAgentShop/requireAgent ไม่เปลี่ยน activeAgentAccountId ของ session (m6)", async () => {
    const { X: x, SA: a } = needFx();
    const t = await moreSession(x);
    await inScope({ phase: "render", cookies: ag(t) }, () => W("requireAgentShop")(a.slug));
    await inScope({ phase: "render", cookies: ag(t) }, () => W("requireAgent")());
    eq((await q<{ v: string | null }>(`SELECT "activeAgentAccountId" AS v FROM "AgentSession" WHERE "tokenHash" = $1`, [authHash("session", t)]))[0]?.v ?? null, null, "activeAgentAccountId");
  });

  // ORACLE-ADD r1
  await st("XS-5", "[scope] agentSelectShopAction ผลล้มรูปเดียว: ร้าน D (บัญชีตัวเอง SUSPENDED) · slug ว่าง · ยาว 81 · ตัวเลข · ไม่มีคีย์ shop · อินพุตไม่ใช่อ็อบเจกต์ ⇒ JSON เดียวกับร้าน B ทุกไบต์ · activeAgentAccountId ไม่เปลี่ยน", async () => {
    const { X: x, SB: b, SD: d } = needFx();
    const sel = async (i: unknown) => JSON.stringify((await inScope({ cookies: ag(x.token) }, () => A("agentSelectShopAction")(i))).value);
    const actN = () => count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "tokenHash" = $1 AND "activeAgentAccountId" IS NOT NULL`, [authHash("session", x.token)]);
    const ref = await sel({ shop: b.slug });
    const act0 = await actN();
    const outs = [await sel({ shop: d.slug }), await sel({ shop: "" }), await sel({ shop: "a".repeat(81) }), await sel({ shop: 12345 }), await sel({}), await sel("x"), await sel(null)];
    eq([R(JSON.parse(ref)).code, outs.filter((o) => o !== ref), await actN()], ["NOT_FOUND", [], act0], "ผล");
  });

  // ═══════════════ IV. คำเชิญ (§2.8 · S4 · H11) ═══════════════
  console.log("\n── IV: คำเชิญ ──");
  let invTok: string | null = null;
  const shopInvite = async (s: Shop, email: string): Promise<string> => {
    const r = R(await AG("inviteAgent")({ tenantId: s.id, actorUserId: s.ownerId }, { mode: "EMAIL", email, legalName: `${QC_MARK} invited`, payeeType: "TH_JURISTIC", idempotencyKey: `qca12b-${STAMP}-${hex(3)}` }, { deps: OPEN_DEPS }));
    ok(r.ok === true, `inviteAgent: ${fmt(r)}`);
    const t = [...mails].reverse().find((m) => m.to === email && m.kind === "SHOP_INVITE")?.token;
    ok(t, "ไม่มี token ในจดหมายเชิญ");
    allTokens.push(t!);
    return t!;
  };
  await st("IV-1", "[scope] token เชิญของร้าน B ใช้ที่ร้าน C ⇒ INVITE_INVALID (ไม่สร้างแถวที่ C) · ใช้ที่ B ⇒ ok · ใช้ซ้ำ ⇒ ไม่ ok (H11)", async () => {
    const { X: x, SB: b, SC: c } = needFx();
    invTok = await shopInvite(b, x.email);
    const cross = R((await inScope({ cookies: ag(x.token) }, () => A("agentAcceptInviteAction")({ shop: c.slug, inviteToken: invTok }))).value);
    const atC = await count(`SELECT count(*)::int AS n FROM "AgentAccount" WHERE "tenantId" = $1 AND "identityId" = $2`, [c.id, x.identityId]);
    const good = R((await inScope({ cookies: ag(x.token) }, () => A("agentAcceptInviteAction")({ shop: b.slug, inviteToken: invTok }))).value);
    const again = R((await inScope({ cookies: ag(x.token) }, () => A("agentAcceptInviteAction")({ shop: b.slug, inviteToken: invTok }))).value);
    eq([cross.ok, cross.code, atC, good.ok, again.ok === true && again.replayed !== true], [false, "INVITE_INVALID", 0, true, false], `ผล ${fmt([cross, good, again])}`);
  });
  await st("IV-2", "[code] โทเค็นเชิญไม่ถึงเซิร์ฟเวอร์ทาง URL: src/app/agent/** ไม่อ่าน token/invite จาก searchParams/params/URL query · agent-web ไม่อ่าน · ไม่มี sessionStorage/localStorage (S4)", () => {
    const files = walk("src/app/agent").concat(existsSync(join(ROOT, WEB_FILE)) ? [WEB_FILE] : []).concat(walk("src/components/agent"));
    if (!files.length) throw new NotBuilt("ไม่มี src/app/agent");
    // ORACLE-EDIT 19 ธ.ค. (ผู้คุม · A2.3 b2): portal-pay-client.tsx ใช้ sessionStorage เฉพาะแถบกันโอนซ้ำ (คีย์ agp:pay-seen: · ไม่มี token/invite — ตรวจละเอียดใน a1.2bb B-6) ⇒ ข้อ storage ยกเว้นไฟล์นี้ ข้ออื่นคงเดิม
    const bad = files.filter((f) => { const s0 = stripComments(read(f)); const s = /_ui\/portal-pay-client\.tsx$/.test(f) && !/token|invite|localStorage/i.test(s0) ? s0.replace(/\bsessionStorage\b/g, "") : s0; return /searchParams[\s\S]{0,80}(token|invite)/i.test(s) || /(get|has)\(\s*["'](token|invite|t|inviteToken)["']\s*\)/.test(s) || /\b(sessionStorage|localStorage)\b/.test(s) || /location\.search/.test(s); });
    eq(bad, [], "ไฟล์อ่าน token จาก URL/ที่เก็บ");
  });

  // ORACLE-ADD r1
  await st("IV-3", "[scope] agentAcceptInviteAction ผลสำเร็จไม่มี id ภายใน: คีย์ ⊆ {ok, status, replayed} · ไม่มีค่า id ของบัญชี/ร้าน/ตัวตน/ผู้ใช้ในผล", async () => {
    const z = await mkAgent("iv3");
    const s = await mkShop("iv3");
    const tok = await shopInvite(s, z.email);
    const r = R((await inScope({ cookies: ag(z.token) }, () => A("agentAcceptInviteAction")({ shop: s.slug, inviteToken: tok }))).value);
    const accId = (await q<{ id: string }>(`SELECT id FROM "AgentAccount" WHERE "tenantId" = $1 AND "identityId" = $2`, [s.id, z.identityId]))[0]?.id ?? "none";
    const blob = JSON.stringify(r);
    eq([r.ok, Object.keys(r).filter((k) => !["ok", "status", "replayed"].includes(k)), [accId, s.id, z.identityId, z.agentUserId].filter((v) => blob.includes(v))], [true, [], []], `ผล ${blob}`);
  });

  // ═══════════════ TK. token ดิบไม่ออกนอก agent-web (S2 · H13) ═══════════════
  console.log("\n── TK: token ไม่รั่ว ──");
  await st("TK-1", "[scope] AgentReq: JSON.stringify / Object.keys / getOwnPropertyNames / util.inspect(showHidden) ไม่มี token · withAgentToken(req, fn) ได้ token ของคุกกี้", async () => {
    const { X: x } = needFx();
    const r = await inScope({ phase: "render", cookies: ag(x.token) }, async () => { const req = await W("requireAgent")(); const t = await W("withAgentToken")(req, async (tok: unknown) => tok); return { req, t }; });
    const v = R(r.value);
    const req = v.req as object;
    ok(req && typeof req === "object", `requireAgent ${errMsg(r.err)}`);
    const dump = [JSON.stringify(req), Object.keys(req).join(","), Object.getOwnPropertyNames(req).join(","), inspect(req, { showHidden: true, depth: 8 })].join("\n");
    eq([dump.includes(x.token), dump.includes(authHash("session", x.token)), v.t, R(R(req).me).displayName !== undefined], [false, false, x.token, true], "ผล");
  });
  await st("TK-2", "[scope] ผลของทุก action (สำเร็จ/ล้ม) ไม่มี token session/ tokenHash / token เชิญ ใด ๆ ที่เกิดในรัน (H13)", async () => {
    const { X: x, SA: a } = needFx();
    const outs: string[] = [];
    const v = await webVerify(x.email); outs.push(JSON.stringify(v.value)); const nt = byName(v.set, AGENT_COOKIE)[0]?.value; if (nt) allTokens.push(nt);
    for (const [n, i] of [["agentSelectShopAction", { shop: a.slug }], ["agentRequestCodeAction", { email: x.email }], ["agentAcceptInviteAction", { shop: a.slug, inviteToken: invTok ?? "x" }]] as const)
      outs.push(JSON.stringify((await inScope({ cookies: ag(x.token) }, () => A(n)(i))).value));
    const blob = outs.join("\n");
    const needles = allTokens.flatMap((t) => [t, authHash("session", t)]).filter((t) => t && t.length >= 20);
    eq(needles.filter((n) => blob.includes(n)).length, 0, "พบ token ในผล");
  });

  // ORACLE-ADD r1
  await st("TK-3", "[scope] withAgentToken กับ AgentReq ปลอม ({me} ธรรมดา · Object.create(AgentReq.prototype)) ⇒ ปฏิเสธ (โยน) · ไม่เรียก fn · ไม่คืน token", async () => {
    const AR: unknown = need(WEBM, WEB_FILE).AgentReq;
    if (typeof AR !== "function") throw new NotBuilt("ไม่มี AgentReq");
    let called = 0;
    const outs: string[] = [];
    for (const fake of [{ me: { displayName: "x" } }, Object.create((AR as { prototype: object }).prototype) as object]) {
      try { const v = await W("withAgentToken")(fake, async (t: unknown) => { called++; return t; }); outs.push(`คืน ${fmt(v)}`); } catch { outs.push("ปฏิเสธ"); }
    }
    eq([outs, called], [["ปฏิเสธ", "ปฏิเสธ"], 0], "ผล");
  });

  // ═══════════════ RO. route handler (H3 · m8) ═══════════════
  console.log("\n── RO: route handler /agent/logout ──");
  const routePost = async (o: { cookies?: Record<string, string>; host?: string; origin?: string | null; ct?: string | null; body?: string; method?: string; headers?: Record<string, string> }) => {
    const POST = need(ROUTEM, ROUTE_FILE).POST as (r: Request) => Promise<Response>;
    if (typeof POST !== "function") throw new NotBuilt(`${ROUTE_FILE} ไม่มี POST`);
    const h: Record<string, string> = { host: o.host ?? PHOST };
    const origin = o.origin === undefined ? PORIGIN : o.origin; if (origin) h.origin = origin;
    if (o.ct !== null) h["content-type"] = o.ct ?? "application/json";
    const ck = Object.entries(o.cookies ?? {}); if (ck.length) h.cookie = ck.map(([k, v]) => `${k}=${v}`).join("; ");
    Object.assign(h, o.headers ?? {});
    const r = await inScope({ host: h.host, origin, cookies: o.cookies }, () => POST(new Request(`${PORIGIN}/agent/logout`, { method: o.method ?? "POST", headers: h, body: o.body ?? "{}" })));
    const res = r.value instanceof Response ? r.value : null;
    if (!res) throw new AssertFail(`route โยน ${errMsg(r.err)}`);
    const set = [...r.set, ...((res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? []).map(parseSC)];
    return { status: res.status, cc: res.headers.get("cache-control") ?? "", loc: res.headers.get("location"), set, reads: r.reads };
  };
  await st("RO-1", "[scope] POST ถูก (Origin แพลตฟอร์ม · JSON) ⇒ 200 · Cache-Control มี no-store · revoke session · ลบคุกกี้เอเจนซี่ (Path=/ · Secure ⇔ secureCookies) · ไม่แตะคุกกี้พนักงาน · { all:true } ⇒ revoke ทุก session", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const t = await moreSession(x);
    const s = await staffSession("ro1");
    const r = await routePost({ cookies: { ...ag(t), [STAFF_COOKIE]: s.token } });
    const c = byName(r.set, AGENT_COOKIE)[0];
    eq([r.status, /no-store/.test(r.cc), (await sessRow(t))?.revokedAt instanceof Date, !!c && isClear(c), c?.attrs.path, (c?.attrs.secure === true) === secure, byName(r.set, STAFF_COOKIE).length], [200, true, true, true, "/", true, 0], "ผล");
    const xa = await mkAgent("ro1all"); const t1 = await moreSession(xa), t2 = await moreSession(xa); // ORACLE-EDIT r1
    const r2 = await routePost({ cookies: ag(t1), body: JSON.stringify({ all: true }) });
    eq([r2.status, (await sessRow(t2))?.revokedAt instanceof Date], [200, true], "all");
  });
  await st("RO-2", "[scope] ไม่มี Origin / Origin ต่าง / host ผิด ⇒ 403 + no-store · form/text/ไม่มี content-type ⇒ 415 · ทุกแบบ: session ยังใช้ได้ ไม่มี Set-Cookie (H3 · m8)", async () => {
    const x = await needL(); // ORACLE-EDIT r1
    const t = await moreSession(x);
    const cases: [string, Parameters<typeof routePost>[0], number][] = [
      ["ไม่มี Origin", { origin: null }, 403], ["Origin ต่าง", { origin: "https://evil.example" }, 403], ["host ผิด", { host: OTHER_HOST, origin: `https://${OTHER_HOST}` }, 403],
      ["form", { ct: "application/x-www-form-urlencoded", body: "all=1" }, 415], ["text", { ct: "text/plain" }, 415], ["ไม่มี ct", { ct: null }, 415],
    ];
    const bad: string[] = [];
    for (const [n, o, want] of cases) { const r = await routePost({ ...o, cookies: ag(t) }); if (r.status !== want || !/no-store/.test(r.cc) || r.set.length) bad.push(`${n}: ${r.status} cc=${r.cc} set=${r.set.map((s) => s.name)}`); }
    eq([bad, (await sessRow(t))?.revokedAt ?? null], [[], null], "ผล");
  });
  await st("RO-3", "[scope] agentRoute ตัวอย่าง: host ผิด ⇒ 403 ไม่เรียก fn ไม่อ่านคุกกี้ · คำตอบของ fn ได้ Cache-Control no-store เพิ่ม · GET ด้วย host ผิด ⇒ 403", async () => {
    let called = 0;
    const route = W("agentRoute")(async () => { called++; return new Response(JSON.stringify({ ok: true }), { headers: { "content-type": "application/json" } }); }) as unknown as (r: Request) => Promise<Response>;
    const mk = (host: string, method: string) => new Request(`${PORIGIN}/agent/logout`, { method, headers: { host, origin: PORIGIN, "content-type": "application/json" }, body: method === "GET" ? undefined : "{}" });
    const a = await inScope({ host: OTHER_HOST }, () => route(mk(OTHER_HOST, "POST")));
    const g = await inScope({ host: OTHER_HOST }, () => route(mk(OTHER_HOST, "GET")));
    const b = await inScope({}, () => route(mk(PHOST, "POST")));
    const s = (x: ScopeOut<Response>) => (x.value instanceof Response ? x.value.status : -1);
    eq([s(a), a.reads.length, s(g), s(b), /no-store/.test(b.value instanceof Response ? b.value.headers.get("cache-control") ?? "" : ""), called], [403, 0, 403, 200, true, 1], "ผล");
  });

  // ORACLE-ADD r1
  await st("RO-4", "[scope] body ผิด: content-length > 4 KB ⇒ 413 · body > 4 KB ไม่มี content-length · JSON ผิดรูป · JSON อาร์เรย์ · {all:true} ที่ใหญ่เกิน ⇒ ไม่ใช่ 200 · ทุกแบบ session ยังใช้ได้ · ไม่ลบคุกกี้เอเจนซี่ · no-store", async () => {
    const z = await mkAgent("ro4");
    const t = await moreSession(z);
    const big = JSON.stringify({ all: false, pad: "x".repeat(5000) });
    const a = await routePost({ cookies: ag(t), body: big, headers: { "content-length": String(big.length) } });
    const cases = [await routePost({ cookies: ag(t), body: big }), await routePost({ cookies: ag(t), body: "{" }), await routePost({ cookies: ag(t), body: "[]" }), await routePost({ cookies: ag(t), body: JSON.stringify({ all: true, pad: "y".repeat(5000) }) })];
    const bad = cases.map((r, i) => (r.status === 200 || byName(r.set, AGENT_COOKIE).length || !/no-store/.test(r.cc) ? `แบบ ${i + 1}: ${r.status} set=${r.set.map((c) => c.name)}` : "")).filter(Boolean);
    eq([a.status, byName(a.set, AGENT_COOKIE).length, bad, (await sessRow(t))?.revokedAt ?? null], [413, 0, [], null], "ผล");
  });

  // ═══════════════ FT. fitness (§4.3 + มติ S1 S2 m4 m5 m9 m12) ═══════════════
  console.log("\n── FT: fitness ──");
  const FITM = await tryImport("./fitness-agent.mjs" as string);
  type FitRow = { id: string; ok: boolean; detail: string };
  const fitCheck = (files: { path: string; text: string }[]): FitRow[] => {
    if (!FITM.mod) throw (existsSync(join(ROOT, FIT_FILE)) ? new AssertFail(`import ${FIT_FILE} ล้ม: ${FITM.err.slice(0, 120)}`) : new NotBuilt(`ไม่มี ${FIT_FILE}`));
    const f = FITM.mod.agentFitnessCheck;
    if (typeof f !== "function") throw new NotBuilt(`${FIT_FILE} ยังไม่ส่งออก agentFitnessCheck`);
    return (f as (x: unknown) => FitRow[])(files);
  };
  const BASE_FILES: { path: string; text: string }[] = [
    { path: WEB_FILE, text: `import { agentCookieName } from "@/lib/platform/agent-auth";\nexport const AGENT_RESERVED_SEGMENTS = ["join", "login", "logout", "me"] as const;\nconst DEV = "__Host-shark_agent_dev";\nexport function agentPage(f: unknown) { return f; }\n` },
    { path: "src/lib/platform/agent-auth.ts", text: `import { x } from "@/lib/modules/agency/agent-side";\nexport const agentCookieName = () => "__Host-shark_agent";\n` },
    { path: "src/lib/platform/minute-jobs.ts", text: `export const j = async () => (await import("@/lib/platform/agent-auth")).sweepAgentAuth({});\n` },
    { path: ACT_FILE, text: `"use server";\nimport { agentAction, agentPublicAction } from "@/lib/platform/agent-web";\nexport const agentLogoutAction = agentPublicAction(async () => ({ ok: true }));\nexport const agentSelectShopAction = agentAction(async (req, input) => ({ ok: true }));\n` },
    { path: LOGIN_PAGE, text: `import { agentPage } from "@/lib/platform/agent-web";\nimport { agentRequestCodeAction } from "../actions";\nexport const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };\nexport default agentPage(async () => <form action={agentRequestCodeAction} />, { public: true });\n` },
    { path: "src/app/agent/[shop]/page.tsx", text: `import { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async ({ params }) => <div />);\n` },
    { path: ROUTE_FILE, text: `import { agentRoute } from "@/lib/platform/agent-web";\nexport const POST = agentRoute(async () => new Response("{}"));\n` },
    { path: "src/app/app/page.tsx", text: `import { getSessionUser } from "@/lib/core/session";\nexport default function P() { return null; }\n` },
    { path: "src/lib/core/session.ts", text: `const COOKIE = "__Host-shark_session";\n` },
    { path: "src/lib/modules/agency/agent-book.ts", text: `import { prisma } from "@/lib/core/db";\n` },
    { path: "src/components/agent/Badge.tsx", text: `export function Badge({ t }: { t: string }) { return <span>{t}</span>; }\n` },
    { path: "scripts/qc-x.mts", text: `import { agentScope } from "@/lib/platform/agent-auth";\nimport "@/lib/modules/agency/agent-side";\nconst c = "__Host-shark_agent";\n` },
  ];
  const withFile = (path: string, text: string) => [...BASE_FILES.filter((f) => f.path !== path), { path, text }];
  const appendTo = (path: string, extra: string) => BASE_FILES.map((f) => (f.path === path ? { path, text: `${f.text}${extra}` } : f));
  const AG_IDS = Array.from({ length: 10 }, (_, i) => `F-AG${i + 1}`);
  await st("FT-1", "agentFitnessCheck(ชุดไฟล์ดีตัวอย่าง) ⇒ คืน F-AG1…F-AG10 ครบ · ทุกข้อ ok (ตัวควบคุมเขียว)", () => {
    const rows = fitCheck(BASE_FILES);
    eq(AG_IDS.filter((id) => !rows.some((r) => r.id === id)), [], "id ที่ขาด");
    eq(rows.filter((r) => !r.ok).map((r) => `${r.id}: ${r.detail}`.slice(0, 120)), [], "แดงบนชุดดี");
  });
  const MUTANTS: [string, string, { path: string; text: string }[]][] = [
    ["F-AG1", "page import @/lib/modules/agency", withFile("src/app/agent/x/page.tsx", `import { agentPage } from "@/lib/platform/agent-web";\nimport { inviteAgent } from "@/lib/modules/agency";\nexport default agentPage(async () => null);\n`)],
    ["F-AG1", "action import @/lib/core/session", appendTo(ACT_FILE, `import { getSessionUser } from "@/lib/core/session";\n`)],
    ["F-AG1", "route import @/lib/core/db", appendTo(ROUTE_FILE, `import { prisma } from "@/lib/core/db";\n`)],
    ["F-AG2", "src/app/u/** import agent-auth", withFile("src/app/u/[unitSlug]/trips/agents/page.tsx", `import { agentScope } from "@/lib/platform/agent-auth";\nexport default function P() { return null; }\n`)],
    ["F-AG2", "src/app/app/** import agent-web", withFile("src/app/app/x/page.tsx", `import { requireAgent } from "@/lib/platform/agent-web";\nexport default function P() { return null; }\n`)],
    ["F-AG2", "agent-web import core/session", appendTo(WEB_FILE, `import { getSessionUser } from "@/lib/core/session";\n`)],
    ["F-AG3", "action มี now:", appendTo(ACT_FILE, `export const agentX = agentAction(async () => f({ now: new Date() }));\n`)],
    ["F-AG3", "agent-web มี deps:", appendTo(WEB_FILE, `const m = { clientKey: "d:x", deps: {} };\n`)],
    ["F-AG4", "agent-book import ./agent-side", appendTo("src/lib/modules/agency/agent-book.ts", `import { x } from "./agent-side";\n`)],
    ["F-AG5", "route ตั้งคุกกี้ __Host-shark_agent เอง", appendTo(ROUTE_FILE, `const n = "__Host-shark_agent";\n`)],
    ["F-AG5", "core/session.ts มี shark_agent", appendTo("src/lib/core/session.ts", `const A = "shark_agent";\n`)],
    ["F-AG6", "action file export async function", appendTo(ACT_FILE, `export async function rawAction() { return 1; }\n`)],
    ["F-AG6", "inline \"use server\" ในคอมโพเนนต์", withFile("src/app/agent/me/page.tsx", `import { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async () => { async function act() { "use server"; } return <form action={act} />; });\n`)],
    ["F-AG6", "page ไม่ใช่ agentPage", withFile("src/app/agent/join/page.tsx", `export default async function Join() { return null; }\n`)],
    ["F-AG6", "route export async function POST", withFile(ROUTE_FILE, `export async function POST() { return new Response("{}"); }\n`)],
    ["F-AG6", "agent-web มี \"use server\"", withFile(WEB_FILE, `"use server";\nexport const AGENT_RESERVED_SEGMENTS = ["join", "login", "logout", "me"] as const;\n`)],
    ["F-AG7", "JSX token=", withFile("src/app/agent/me/page.tsx", `import { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async ({ req }) => <Menu token={t} />);\n`)],
    ["F-AG7", ".bind(", appendTo(ACT_FILE, `const b = agentLogoutAction.bind(null, "x");\n`)],
    ["F-AG8", "export const dynamic", appendTo(LOGIN_PAGE, `export const dynamic = "force-static";\n`)],
    ["F-AG8", "\"use cache\"", withFile("src/app/agent/me/page.tsx", `import { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async () => { "use cache"; return null; });\n`)],
    ["F-AG8", "generateStaticParams", appendTo("src/app/agent/[shop]/page.tsx", `export async function generateStaticParams() { return []; }\n`)],
    ["F-AG8", "unstable_cache ใน agent-web", appendTo(WEB_FILE, `import { unstable_cache } from "next/cache";\n`)],
    ["F-AG9", "dangerouslySetInnerHTML ใน components/agent", withFile("src/components/agent/Html.tsx", `export function H({ h }: { h: string }) { return <div dangerouslySetInnerHTML={{ __html: h }} />; }\n`)],
    ["F-AG9", "<Script src ภายนอก", appendTo("src/app/agent/[shop]/page.tsx", `import Script from "next/script";\nconst s = <Script src="https://cdn.example/x.js" />;\n`)],
    ["F-AG10", "โฟลเดอร์ใหม่ /agent/help ไม่อยู่ในคำสงวน", withFile("src/app/agent/help/page.tsx", `import { agentPage } from "@/lib/platform/agent-web";\nexport default agentPage(async () => null, { public: true });\n`)],
  ];
  await st("FT-2", `ตัวควบคุมแดง ${MUTANTS.length} แบบ: แต่ละตัวอย่างผิดทำให้ข้อเป้าหมายแดง (F-AG1…F-AG10 · S1 ข้อ F-AG6 แดง 5 แบบ)`, () => {
    const missed = MUTANTS.filter(([id, , files]) => fitCheck(files).find((r) => r.id === id)?.ok !== false).map(([id, n]) => `${id} ${n}`);
    eq(missed, [], "ตัวอย่างผิดที่ไม่ถูกจับ");
  });
  await st("FT-3", "[child] scripts/fitness.mts บนทรีจริง: ✅ [F-AG1]…[F-AG10] ครบ · ไม่มี ❌ ใด ๆ", () => {
    const r = spawnSync(join(ROOT, "node_modules/.bin/tsx"), ["scripts/fitness.mts"], { cwd: ROOT, env: process.env, encoding: "utf8", timeout: 10 * 60_000, maxBuffer: 64 * 1024 * 1024 });
    const lines = `${r.stdout ?? ""}`.split("\n");
    const miss = AG_IDS.filter((id) => !lines.some((l) => l.includes("✅") && l.includes(`[${id}]`)));
    if (miss.length === AG_IDS.length && !existsSync(join(ROOT, FIT_FILE))) throw new NotBuilt(`fitness ยังไม่มีกฎ F-AG*`);
    const bad = lines.filter((l) => l.includes("❌"));
    eq([miss, bad.map((l) => l.trim().slice(0, 100))], [[], []], "fitness");
  });

  // ═══════════════ HX. เซิร์ฟเวอร์จริง (--base) ═══════════════
  console.log("\n── HX: เซิร์ฟเวอร์ QC จริง ──");
  await st("HX-1", "[http] GET /agent/login: 200 · X-Frame-Options DENY · nosniff · HSTS · Referrer-Policy · Cache-Control มี no-store · meta robots noindex + referrer no-referrer · ไม่มี <script src> ต่างต้นทาง · ไม่มี Set-Cookie (H2)", async () => {
    needBase();
    const r = await hreq("GET", "/agent/login");
    const ext = [...r.body.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1]).filter((s) => /^(https?:)?\/\//.test(s) && !s.startsWith(HTTP_ORIGIN));
    eq([r.status, hh(r, "x-frame-options").toUpperCase(), hh(r, "x-content-type-options"), !!hh(r, "strict-transport-security"), !!hh(r, "referrer-policy"), /no-store/.test(hh(r, "cache-control")), /<meta[^>]+name="robots"[^>]+noindex/.test(r.body), /<meta[^>]+name="referrer"[^>]+no-referrer/.test(r.body), ext, r.set.length],
      [200, "DENY", "nosniff", true, true, true, true, true, [], 0], "หัว/เนื้อ");
  });
  await st("HX-2", "[http] GET /agent/login ด้วย Host โดเมนร้าน ⇒ 307 Location = origin แพลตฟอร์ม/agent… · ไม่มี Set-Cookie (H4 · S3 ข้อ 2)", async () => {
    needBase();
    const r = await hreq("GET", "/agent/login?next=/agent/me", { host: OTHER_HOST, cookies: { [AGENT_COOKIE]: `ag_${"C".repeat(43)}` } });
    const loc = hh(r, "location");
    eq([r.status, loc.startsWith(`${HTTP_ORIGIN}/agent`), r.set.length], [307, true, 0], `Location ${loc}`);
  });
  await st("HX-3", "[http] action ขอรหัส: Host โดเมนร้าน (Origin = Host) / ไม่มี Origin ⇒ เนื้อมี WRONG_HOST · Origin ต่างต้นทาง ⇒ Next ปฏิเสธ · ทุกแบบไม่มี Set-Cookie · แถวรหัสของอีเมลไม่เพิ่ม (S1 · m8)", async () => {
    needBase();
    const em = mail("hx3"); usedEmails.push(em);
    const a = await haction("agentRequestCodeAction", { email: em }, { host: OTHER_HOST, origin: `https://${OTHER_HOST}` });
    const b = await haction("agentRequestCodeAction", { email: em }, { origin: null });
    const c = await haction("agentRequestCodeAction", { email: em }, { origin: "https://evil.example" });
    eq([a.body.includes("WRONG_HOST"), b.body.includes("WRONG_HOST"), c.body.includes('"ok":true'), a.set.length + b.set.length + c.set.length, await codeRows(em)], [true, true, false, 0, 0], `ผล ${a.status}/${b.status}/${c.status}`);
  });
  await st("HX-4", "[http] action ยืนยัน (รหัสฝัง): Set-Cookie session + คุกกี้เครื่อง แฟล็กครบ (H1) · เนื้อคำตอบไม่มี token (H13) · token ใช้เปิด /agent/login ได้ · HTML ไม่มี token", async () => {
    needBase();
    const x = await needL(); // ORACLE-EDIT r1
    const c = await plantCode(x.email);
    const r = await haction("agentVerifyCodeAction", { email: x.email, codeId: c.codeId, code: c.code });
    const s = byName(r.set, AGENT_COOKIE)[0], d = byName(r.set, DEV_COOKIE_EXP)[0];
    ok(s && d, `Set-Cookie ${fmt(r.set.map((k) => k.name))} · ${r.status} ${r.body.slice(0, 160)}`);
    allTokens.push(s.value);
    const page = await hreq("GET", "/agent/login", { cookies: ag(s.value) });
    eq([s.attrs.path, s.attrs.httponly, String(s.attrs.samesite).toLowerCase(), s.attrs.secure === true, "domain" in s.attrs, d.attrs.httponly, d.attrs.path, (d.attrs.secure === true) === secure, r.body.includes(s.value), page.body.includes(s.value), !!(await sessRow(s.value))], ["/", true, "lax", secure, false, true, "/", true, false, false, true], "ผล");
  });
  await st("HX-5", "[http] ไม่บอกว่ามีอีเมล: 10 คู่สลับ (มีบัญชี/ไม่มี) ⇒ สถานะเท่ากัน · เนื้อเท่ากันหลังตัด codeId/expiresAt/maskedTo · มัธยฐานเวลาต่าง < 50 ms (H6)", async () => {
    needBase();
    const known: string[] = [];
    for (let i = 0; i < 10; i++) { const r = R(await AG("createAgentIdentity")({ displayName: `${QC_MARK} hx5-${i} ${STAMP}`, owner: { displayName: `${QC_MARK} hx5`, login: { kind: "EMAIL", providerId: "email", subject: mail(`hx5k${i}`) } } })); createdIdentityIds.push(String(R(r.identity).id)); createdUserIds.push(String(r.agentUserId)); known.push(mail(`hx5k${i}`)); usedEmails.push(mail(`hx5k${i}`)); }
    // ORACLE-EDIT r2 (ด่านเลน 4): คำตอบ action ของ Next 16 เป็น flight ทั้งต้นไม้หน้า (คุกกี้เครื่องถูกตั้ง ⇒ เรนเดอร์ใหม่) ซึ่งมีคีย์สุ่มต่อคำขอของ
    //   Viewport/Metadata boundary (`"<21 ตัว>v"` / `"<21 ตัว>m"`) — ตัดเฉพาะคีย์นั้น · เนื้อที่เหลือทั้งก้อนยังต้องเท่ากันทุกไบต์ + ผล action (แถว 1:) ต้อง ok คีย์เดียวกัน
    const norm = (b: string) => b.replace(/alc_[0-9a-f]{24}/g, "ID").replace(/"expiresAt":"[^"]*"/g, '"expiresAt":"T"').replace(/"maskedTo":"[^"]*"/g, '"maskedTo":"M"')
      .replace(/(\["\$","[^"]{1,16}",)"[A-Za-z0-9_-]{21}([vm])"/g, '$1"KEY$2"');
    const tk: number[] = [], tu: number[] = [];
    const shapes = new Set<string>();
    for (let i = 0; i < 10; i++) for (const [em, arr] of [[known[i], tk], [mail(`hx5u${i}`), tu]] as const) {
      usedEmails.push(em);
      const r = await haction("agentRequestCodeAction", { email: em });
      arr.push(r.ms);
      const j = R(r.json);
      if (j.ok !== true || Object.keys(j).sort().join(",") !== "codeId,expiresAt,maskedTo,ok") throw new AssertFail(`ผล action ${fmt(r.json)} (${r.status})`);
      shapes.add(`${r.status}|${norm(r.body)}`);
    }
    eq(shapes.size, 1, `รูปคำตอบ ${[...shapes].map((s) => s.slice(0, 80)).join(" ‖ ")}`);
    ok(Math.abs(median(tk) - median(tu)) < 50, `มัธยฐาน ${median(tk).toFixed(1)} vs ${median(tu).toFixed(1)} ms`);
  });
  await st("HX-6", "[http] ไม่มีหัว IP ⇒ RATE_LIMITED NO_CLIENT (ไม่ตกถังร่วม 127.0.0.1) · ไม่มีแถวรหัส", async () => {
    needBase();
    const em = mail("hx6"); usedEmails.push(em);
    const r = await haction("agentRequestCodeAction", { email: em }, { ip: null });
    eq([r.body.includes("NO_CLIENT"), await codeRows(em)], [true, 0], `ผล ${r.body.slice(0, 160)}`);
  });
  await st("HX-7", "[http] POST /agent/logout: ไม่มี Origin ⇒ 403 · form ⇒ 415 · GET ⇒ ไม่ใช่ 2xx และไม่ออก · POST ถูก ⇒ 200 + ลบคุกกี้ + session revoke · หัว XFO/nosniff/no-store (H3)", async () => {
    needBase();
    const x = await needL(); // ORACLE-EDIT r1
    const t = await moreSession(x);
    const a = await hreq("POST", "/agent/logout", { origin: null, cookies: ag(t), headers: { "content-type": "application/json" }, body: "{}" });
    const b = await hreq("POST", "/agent/logout", { cookies: ag(t), headers: { "content-type": "application/x-www-form-urlencoded" }, body: "all=1" });
    const g = await hreq("GET", "/agent/logout", { cookies: ag(t) });
    const alive = (await sessRow(t))?.revokedAt ?? null;
    const ok2 = await hreq("POST", "/agent/logout", { cookies: ag(t), headers: { "content-type": "application/json" }, body: "{}" });
    const c = byName(ok2.set, AGENT_COOKIE)[0];
    eq([a.status, b.status, g.status >= 200 && g.status < 300, byName(g.set, AGENT_COOKIE).length, alive, ok2.status, !!c && isClear(c), (await sessRow(t))?.revokedAt instanceof Date, hh(ok2, "x-frame-options").toUpperCase(), hh(ok2, "x-content-type-options"), /no-store/.test(hh(ok2, "cache-control"))],
      [403, 415, false, 0, null, 200, true, true, "DENY", "nosniff", true], "ผล");
  });
  await st("HX-8", "[http] ทุก action ของ app/agent/** ใน manifest (ไม่ใช่รายการมือ) × (Host ร้าน · ไม่มี Origin) ⇒ WRONG_HOST · ไม่มี Set-Cookie · AgentSession ของ X ไม่เปลี่ยน (S1)", async () => {
    needBase();
    const { X: x } = needFx();
    actionId("agentRequestCodeAction");
    const names = [...(actionIds ?? new Map()).keys()];
    ok(ACT_EXPORTS.every((n) => names.includes(n)), `manifest มี ${fmt(names)}`);
    const before = await count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "agentUserId" = $1 AND "revokedAt" IS NULL`, [x.agentUserId]);
    const bad: string[] = [];
    for (const n of names) for (const o of [{ host: OTHER_HOST, origin: `https://${OTHER_HOST}` }, { origin: null }]) {
      const r = await haction(n, {}, { ...o, cookies: ag(x.token) });
      if (!r.body.includes("WRONG_HOST") || r.set.length) bad.push(`${n} ${o.origin ?? "no-origin"}: ${r.status}`);
    }
    eq([bad, await count(`SELECT count(*)::int AS n FROM "AgentSession" WHERE "agentUserId" = $1 AND "revokedAt" IS NULL`, [x.agentUserId])], [[], before], "ผล");
  });

  // ═══════════════ G. เพื่อนบ้าน ═══════════════
  console.log("\n── G: เพื่อนบ้านไม่ถดถอย ──");
  const child = (args: string[]) => spawnSync(join(ROOT, "node_modules/.bin/tsx"), args, { cwd: ROOT, env: process.env, encoding: "utf8", timeout: 45 * 60_000, maxBuffer: 64 * 1024 * 1024 });
  const summary = (out: string): Rec | null => { const l = out.split("\n").find((x) => x.startsWith("JSON_SUMMARY ")); try { return l ? asRec(JSON.parse(l.slice(13))) : null; } catch { return null; } };
  if (NO_REG) {
    for (const [id, n] of [["G-1", "qc-trips-a1.2 --no-regression"], ["G-2", "qc-trips-w3.1 (ไม่มี --base)"]]) skip(id, n, "--no-regression");
  } else {
    await st("G-1", "qc-trips-a1.2 --no-regression: ไม่มีข้อไม่ผ่าน (ถ้าข้อขอบเขต S-* ของ a1.2 เห็นไฟล์ใหม่ของใบนี้ ⇒ ผู้คุมทำ ORACLE-EDIT ที่ a1.2 ไม่ใช่ที่นี่)", () => {
      const r = child(["scripts/qc-trips-a1.2.mts", "--no-regression"]);
      const s = summary(`${r.stdout ?? ""}`);
      ok(s, `ไม่มี JSON_SUMMARY (exit ${r.status})`);
      const failed = ((s?.failed as string[]) ?? []);
      eq(failed, [], "a1.2 ไม่ผ่าน");
    });
    await st("G-2", "qc-trips-w3.1 (ไม่มี --base · G-1 ภาพหัวตอบในโพรเซส): ไม่มี FAIL", () => {
      const r = child(["scripts/qc-trips-w3.1.mts"]);
      const s = summary(`${r.stdout ?? ""}`);
      ok(s, `ไม่มี JSON_SUMMARY (exit ${r.status})`);
      eq((s?.failed as string[]) ?? ["?"], [], "w3.1 ไม่ผ่าน");
    });
  }
  exitCode = cks.some((c) => c.res === "FAIL" || c.res === "NOTBUILT") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await cleanupGlobal(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as (...a: unknown[]) => unknown).call(p); } catch { /* ignore */ }
  await pool.end().catch(() => undefined);
}

const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A1.2b รอบ a · ชั้นเว็บยืนยันตัวตนพอร์ทัลเอเจนซี่ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — [http] ไม่นับ)"}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
