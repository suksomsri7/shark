// QC — TRIPS K1.2 รอบ b1a (เบา) · จอตั๋วฝั่งร้าน B1–B5 B7 แบบรอบเวลา (ภาพ ledger/design-trips/26-ticket-shop-* · ใบ K1.2-current §8.4.1–§8.4.5)
// ชุดของผู้สร้าง (≤ 25 ข้อ · แบบ qc-trips-l1.3b) — N = ไม่ใช้เบราว์เซอร์ (รันได้เสมอ) · F/B = เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย
//   ไม่มี --base ⇒ ข้อ F/B ข้ามทั้งหมด (ไม่สร้างฟิกซ์เจอร์) · --shots <dir> = ภาพ 360/1024/1440 ทุกฉาก (ไทย + อังกฤษ)
// 🔴 ร้านชั่วคราว slug `trips-k12b1a-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดบนจอมาจากตัวอ่าน a2v (loadTicketListVM · loadTicketEventVM · listSessionOrders) ที่เรียกตรงในชุดนี้ — ไม่คิดสูตรเอง
// 🔴 "ปุ่มเรียกตัวห่อที่ถูก" ตรวจจากแถว AuditLog ที่ตัวห่อเขียน (แกนไม่เขียน audit) + action ของ actions.ts แต่ละตัวส่งต่อตัวห่อที่ถูก (ตรวจโค้ด)
// เบราว์เซอร์: puppeteer-core จาก /root/dive3d (เครื่องนี้ไม่มี Playwright ในรีโป)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2b1a.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--ids N-1,B-3]
//
// ═══ สัญญา data-testid (จอ b1a) ═══
// B1: ticket-list · ticket-tabs · ticket-readonly · ticket-empty · ticket-list-hasmore · ticket-event-card [data-event data-mode data-status data-open data-sold data-held data-left data-types] · ticket-event-row · ticket-event-chip
//     ticket-create-open · ticket-create-dialog · ticket-create-{name,venue,nameEn,start,end,submit,addtype} · ticket-create-mode-{SESSION,OPEN_DATED} · ticket-create-type(-name|-price|-quota)
// B2: ticket-event · ticket-event-title · ticket-event-status · ticket-status-menu · ticket-status-{DRAFT,PUBLISHED,ENDED,CANCELLED} · ticket-event-cancelled · ticket-stats · ticket-stat-{sold,left,revenue,checkin}(-value)
//     ticket-tab-{sessions,types,sell} · ticket-range(-today|-d7|-d14|-month|-custom|-label|-footer|-prev|-next) · ticket-sessions · ticket-day [data-day] · ticket-session-row [data-session data-status data-sold data-held data-left data-orders data-pending]
//     ticket-session-{status,pending,bar,left,orders,open} · ticket-batch-open · ticket-batch-dialog · ticket-batch-{from,to,wd,time,newtime,addtime,duration,capacity,count,submit,toomany} · ticket-batch-result · ticket-batch-{created,skippedExisting,skippedCancelled} [data-n]
// B3: ticket-panel [data-session] · ticket-panel-{title,status,head,cancelled,readonly,start,end,time-locked,cutoff,cutoff-default,capacity,types,type,type-quota,caps,cap,cap-quota,close,reopen,cancel,save,saved}
// B4: ticket-types · ticket-type-row [data-type data-active data-quota data-sold] · ticket-type-{add,quota,toggle,edit,dialog,name,nameEn,price,quota-input,save} · ticket-quota-{dialog,input,apply-NONE,apply-FUTURE_OPEN,preview,fails,block,save}
// B5: ticket-sell-{sessions,today,tomorrow,day,slot [data-session data-counter data-status],slot-label,pending,form-card,form [data-request],type [data-type data-left],minus,plus,qty,count,buyer,phone,ok,error,keep,paid,cash,reserve,refund}
//     ticket-orders [data-total] · ticket-order-row [data-order data-status] · ticket-order-{no,amount,status,pay,cancel,error,done} · ticket-orders-next
// B7: ticket-error [data-code] (ช่อง data-reason ที่ span ใน) · ticket-confirm · ticket-confirm-ok
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2b1a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean; skip?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `k12b1a${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const ONLY_IDS = argOf("--ids").split(",").filter(Boolean);
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.includes(id)) { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 3).join(" | ") : ""}`}`);
  }
};
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const KEEP = process.argv.includes("--keep"); // ดีบัก: ไม่ลบฟิกซ์เจอร์ท้ายชุด (พิมพ์ slug/รหัส) — รันทางการห้ามใส่
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const TODAY = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const addD = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const TH = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const TOM = addD(TODAY, 1);
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const walk = (dir: string): string[] => { const abs = join(ROOT, dir); if (!existsSync(abs)) return []; return readdirSync(abs).flatMap((x) => { const p = join(abs, x); return statSync(p).isDirectory() ? walk(relative(ROOT, p)) : [relative(ROOT, p)]; }); };
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ── ไฟล์ของรอบ b1a ──
const SCREEN_FILES = [...walk("src/components/ticket").filter((f) => /\.(tsx?|mts)$/.test(f)), "src/app/app/u/[unitSlug]/ticket/page.tsx", "src/app/app/u/[unitSlug]/ticket/event/[id]/page.tsx"];
const ACTIONS = "src/lib/modules/ticket/actions.ts";
const GREP_SCOPE = [...walk("src/app/app/u/[unitSlug]/ticket"), ...walk("src/components/ticket"), ACTIONS].filter((f) => /\.(tsx?)$/.test(f));
const CORE_CMDS = ["createOrder", "markPaid", "cancelOrder", "checkIn", "setChannelQuota", "createEvent", "addTicketType", "updateTicketType", "setEventStatus", "archiveEvent", "deactivateTicketType"];
// รหัสของ b1a (§8.4.3 ยกเว้น OPEN_DATED/เช็กอิน) + ที่บริการส่งจริง (REQUEST_MISMATCH · VALIDATION.END_REQUIRED)
const B1A_CODES = ["FORBIDDEN", "NOT_FOUND", "EVENT_NOT_FOUND", "VALIDATION", "EVENT_CLOSED", "SLOT_CLOSED", "SESSION_DUPLICATE", "SESSION_HAS_ORDERS", "STATE_CONFLICT", "CAPACITY_BELOW_SOLD", "QUOTA_BELOW_SOLD", "BUSY", "SOLD_OUT", "INSUFFICIENT_ALLOTMENT", "CUTOFF_PASSED", "SESSION_REQUIRED", "TYPE_NOT_FOUND", "TYPE_INACTIVE", "PAYMENT_UNCERTAIN", "PAYMENT_FAILED", "REQUEST_MISMATCH", "UNKNOWN_RESULT"];
const VALIDATION_REASONS = ["INVALID", "TOO_MANY", "PAST_SLOT", "END_BEFORE_START", "CUTOFF_AFTER_START", "SESSION_CANCELLED", "MODE_OPEN_DATED", "MODE_SESSION", "TOO_MANY_SESSIONS", "TYPE_NOT_IN_EVENT", "USE_SET_TYPE_DEFAULT_QUOTA", "USE_SELL_AT_COUNTER", "RANGE", "END_REQUIRED"];
const SUBS: Record<string, string[]> = { SLOT_CLOSED: ["EVENT_CLOSED", "EVENT_NOT_PUBLISHED"], PAYMENT_FAILED: ["SHIFT_REQUIRED", "SHIFT_CLOSED"], VALIDATION: VALIDATION_REASONS };
/** action → ตัวห่อ/ตัวอ่านที่ต้องส่งต่อ (§8.4.2) */
const ACTION_MAP: Record<string, string> = {
  createEventAction: "createEventAs", updateEventAction: "updateEventAs", setEventStatusAction: "setEventStatusAs", archiveEventAction: "archiveEventAs",
  createSessionsAction: "createSessions", updateSessionAction: "updateSession", setSessionStatusAction: "setSessionStatus", setSessionCapacityAction: "setSessionCapacity",
  setTypeQuotaAction: "setTypeQuota", setChannelQuotaAction: "setChannelQuotaAs", addTypeAction: "addTicketTypeAs", updateTypeAction: "updateTicketTypeAs", removeTypeAction: "updateTicketTypeAs",
  setTypeDefaultQuotaAction: "setTypeDefaultQuota", previewTypeDefaultQuotaAction: "previewTypeDefaultQuota", sellAtCounterAction: "sellAtCounterAs", markPaidAction: "markPaidNoSlipAs",
  cancelOrderAction: "cancelOrderAs", checkInAction: "checkInAs",
  decideSlipAction: "decideTicketSlipAs", resolveUnappliedAction: "resolveTicketSlipUnapplied", slipImageAction: "ticketSlipImageAs", // ORACLE-EDIT K1.3 b2a r1 ข้อ 2 (มติผู้คุม 23 ธ.ค.)
};
/** ทางเข้า enterSlip (ไม่มีด่านหยาบ ticket.* · J-5) ยอมเฉพาะ 3 action ของสลิป — action อื่นต้องผ่าน enter()/write() */
const SLIP_ACTIONS = ["decideSlipAction", "resolveUnappliedAction", "slipImageAction"];

const flat = (o: unknown, p = ""): Record<string, string> => { const out: Record<string, string> = {}; for (const [k, v] of Object.entries(R(o))) { const key = p ? `${p}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); } return out; };
const TH_MSG = JSON.parse(read("src/messages/th/ticket.json")) as Rec, EN_MSG = JSON.parse(read("src/messages/en/ticket.json")) as Rec;
const FTH = flat(TH_MSG), FEN = flat(EN_MSG);

let BR: Any = null;
const PAGE_ERRORS: string[] = []; // pageerror ทุกหน้า (เช่น hydration #418) — B-15 ต้องว่าง
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-k12b1a-", EMAIL = "trips-k12b1a-";
const tenantIds: string[] = [];
const dropSql: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function ins(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name)); for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) { if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue; const t = c.data_type; if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : null; }
  const keys = Object.keys(v); await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanup() {
  for (const s of dropSql.splice(0)) await pool.query(s).catch(() => undefined);
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Session", "Membership"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  tenantIds.length = 0;
}

try {
  await cleanup();

  // ═══════════════ N: ไม่ใช้เบราว์เซอร์ ═══════════════
  console.log("\n── N: ไฟล์ข้อความ · grep · action → ตัวห่อ · ขอบเขตไฟล์ ──");
  await st("N-1", "ไฟล์ข้อความ th/en: คีย์ชุดเดียวกันทุกระดับ · ไม่มีค่าว่าง · ICU ถูกรูปทั้งสองภาษา (createTranslator ใส่ค่าทุกอาร์กิวเมนต์ + แท็ก <b>)", () => {
    const kt = Object.keys(FTH).sort(), ke = Object.keys(FEN).sort();
    eq(kt.filter((k) => !(k in FEN)), [], "คีย์ไทยที่อังกฤษไม่มี"); eq(ke.filter((k) => !(k in FTH)), [], "คีย์อังกฤษที่ไทยไม่มี");
    eq([...kt, ...ke].filter((k) => !(FTH[k] ?? FEN[k] ?? "").trim()), [], "ค่าว่าง");
    const ct = (createRequire(import.meta.url)("next-intl") as Rec).createTranslator as AnyFn; const errs: string[] = [];
    for (const [lang, F, M] of [["th", FTH, TH_MSG], ["en", FEN, EN_MSG]] as const) {
      const t = ct({ locale: lang, messages: { ticket: M }, namespace: "ticket", onError: (e: Any) => errs.push(`${lang}:${String(e?.message ?? e).slice(0, 80)}`) }) as Any;
      for (const k of Object.keys(F)) { const args: Rec = { b: (c: unknown) => c }; for (const m of (F[k] ?? "").matchAll(/\{\s*(\w+)\s*(,\s*(\w+))?/g)) { const nm = m[1]!; if (args[nm] === 2) continue; args[nm] = /^(plural|number|selectordinal)$/.test(m[3] ?? "") ? 2 : "X"; } try { if (/<b>/.test(F[k] ?? "")) t.rich(k, args); else t(k, args); } catch (e) { errs.push(`${lang}:${k}:${errMsg(e).slice(0, 60)}`); } }
    }
    ok(errs.length === 0, `ICU ผิด: ${errs.slice(0, 5).join(" · ")}`);
  });
  await st("N-2", "ข้อความตามรหัส B7 (§8.4.3 ส่วน b1a) ครบ th + en: err.<CODE>.{title,hint} + VALIDATION.<reason> 14 · SLOT_CLOSED.{EVENT_CLOSED,EVENT_NOT_PUBLISHED} · PAYMENT_FAILED.{SHIFT_REQUIRED,SHIFT_CLOSED} (+hintKept) · titleKept · list.hasMore · ข้อความกะ POS ตามใบ A3-M2", () => {
    const need: string[] = ["list.hasMore", "err.generic.title", "err.generic.hint", "err.PAYMENT_FAILED.titleKept", "sell.cashOnly", "sell.pending", "table.pending", "event.refundNote", "sell.readonly", "panel.readonly", "list.readonly"];
    for (const c of B1A_CODES) need.push(`err.${c}.title`, `err.${c}.hint`);
    for (const [c, subs] of Object.entries(SUBS)) for (const s of subs) need.push(`err.${c}.${s}.title`, `err.${c}.${s}.hint`);
    for (const s of SUBS.PAYMENT_FAILED) need.push(`err.PAYMENT_FAILED.${s}.hintKept`);
    eq(need.filter((k) => !FTH[k] || !FEN[k]), [], "คีย์ที่ขาด");
    ok(/ยังไม่มีกะ POS ที่เปิดอยู่ที่หน่วยขายตั๋ว/.test(FTH["err.PAYMENT_FAILED.SHIFT_REQUIRED.title"] ?? ""), "ข้อความกะ POS (A3-M2)");
    ok(/ตรวจบิล \{orderNo\} ที่ POS ก่อนทำต่อ/.test(FTH["err.PAYMENT_UNCERTAIN.title"] ?? ""), "ข้อความ PAYMENT_UNCERTAIN (§8.4.3)");
    ok(/รายการนี้เปลี่ยนสถานะไปแล้ว โหลดหน้าใหม่/.test(FTH["err.STATE_CONFLICT.title"] ?? ""), "ข้อความ STATE_CONFLICT (§8.4.3)");
    ok(FTH["sell.cashOnly"] === "รับเป็นเงินสด", "ป้ายรับเป็นเงินสด");
  });
  await st("N-3", "คีย์ที่โค้ดจอใช้มีจริงทั้ง th/en (t()/t.rich()/t.has() ตาม namespace ของแต่ละตัวแปร) + คีย์ไดนามิก status/evStatus/group/orderStatus/mode/range/batch.wd/event.setStatus ครบ", () => {
    const missing: string[] = [];
    for (const f of SCREEN_FILES) {
      const src = stripComments(read(f));
      const ns = new Map<string, string>();
      for (const m of src.matchAll(/const\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*"([^"]+)"\s*\)/g)) ns.set(m[1]!, m[2]!);
      for (const [v, n] of ns) for (const m of src.matchAll(new RegExp(`\\b${v}(?:\\.rich|\\.has)?\\(\\s*"([^"$]+)"`, "g"))) { const full = `${n}.${m[1]}`.replace(/^ticket\./, ""); if (!(full in FTH) || !(full in FEN)) missing.push(`${f.split("/").pop()}:${full}`); }
    }
    const dyn: string[] = [];
    for (const s of ["OPEN", "CLOSED", "CUTOFF", "CANCELLED"]) dyn.push(`status.${s}`);
    for (const s of ["DRAFT", "PUBLISHED", "ENDED", "CANCELLED"]) dyn.push(`evStatus.${s}`, `event.setStatus.${s}`);
    for (const g of ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"]) dyn.push(`group.${g}`);
    for (const s of ["PENDING", "PAID", "CANCELLED"]) dyn.push(`orderStatus.${s}`);
    for (const s of ["SESSION", "OPEN_DATED"]) dyn.push(`mode.${s}`);
    for (const s of ["today", "d7", "d14", "month", "custom"]) dyn.push(`range.${s}`);
    for (let d = 1; d <= 7; d++) dyn.push(`batch.wd.${d}`);
    for (const s of ["created", "skippedExisting", "skippedCancelled"]) dyn.push(`batch.${s}`);
    missing.push(...dyn.filter((k) => !(k in FTH) || !(k in FEN)));
    eq(missing, [], "คีย์ที่โค้ดใช้แต่ไฟล์ไม่มี");
    ok(SCREEN_FILES.length >= 10, `ไฟล์จอ ${SCREEN_FILES.length}`);
  });
  await st("N-4", "grep คำสั่งแกน = 0 ใน src/app/app/u/[unitSlug]/ticket/** · src/components/ticket/** · ticket/actions.ts (createOrder( markPaid( cancelOrder( checkIn( setChannelQuota( createEvent( addTicketType( updateTicketType( setEventStatus( archiveEvent( deactivateTicketType( แบบไม่มี As) · ไม่มี SellForm/createOrderAction", () => {
    const hits: string[] = [];
    const re = new RegExp(`\\b(${CORE_CMDS.join("|")})\\(`, "g");
    for (const f of GREP_SCOPE) for (const m of read(f).matchAll(re)) hits.push(`${f}:${m[1]}`);
    eq(hits, [], "คำสั่งแกน");
    ok(!existsSync(join(ROOT, "src/app/app/u/[unitSlug]/ticket/event/[id]/SellForm.tsx")), "SellForm.tsx เดิมต้องถูกแทน");
    eq(GREP_SCOPE.filter((f) => /createOrderAction|markPaid\s*:\s*true/.test(read(f))), [], "ทางเดิม createOrderAction{markPaid}");
  });
  await st("N-5", "ไม่มีข้อความไทยตรงในโค้ดจอ b1a (components/ticket/** · หน้า ticket/page.tsx · event/[id]/page.tsx · actions.ts) — นับเฉพาะนอกคอมเมนต์ (฿ ไม่นับ)", () => {
    const bad: string[] = [];
    for (const f of [...SCREEN_FILES, ACTIONS]) { const lines = stripComments(read(f)).split("\n"); lines.forEach((l, i) => { if (/[ก-ฺเ-๛]/.test(l)) bad.push(`${f.split("/").pop()}:${i + 1}`); }); }
    eq(bad, [], "บรรทัดที่มีอักษรไทย");
  });
  await st("N-6", "actions.ts: \"use server\" · ทุก action ส่งต่อตัวห่อ/ตัวอ่านที่ถูก (ตาราง §8.4.2) ผ่าน enter() = requireUnit + ctx จาก session (auth.user.id) · ลบ actorUserId/tenantId จาก input · unitId จาก slug · ด่านหยาบระดับโมดูลที่เดียว (F6) ไม่ตรวจสิทธิ์รายคำสั่งซ้ำ · ไม่มี action ส่งออกเกินตาราง", async () => {
    const src = read(ACTIONS); const code = stripComments(src);
    ok(/^"use server";/.test(src.trimStart()), "use server");
    ok(/requireUnit\(unitSlug\)/.test(code) && /actorUserId:\s*auth\.user\.id/.test(code) && /tenantId:\s*auth\.active\.tenantId/.test(code), "ctx จาก session");
    ok(/delete body\.actorUserId/.test(code) && /delete body\.tenantId/.test(code) && /body\.unitId = unit\.id/.test(code), "ลบ actorUserId/tenantId + unitId จาก slug");
    eq([(code.match(/assertCan\(/g) ?? []).length, (code.match(/evaluate\(/g) ?? []).length], [1, 1], "ด่านหยาบระดับโมดูลที่เดียว (ไม่ตรวจสิทธิ์รายคำสั่งซ้ำ)");
    ok(/TICKET_ACTIONS\.some\(/.test(code), "ด่านหยาบ = มีสิทธิ์ตั๋วข้อใดข้อหนึ่ง"); ok(!/formData\.get\("actorUserId"\)/.test(code), "รับ actorUserId จากฟอร์ม");
    const exported = [...code.matchAll(/export async function (\w+)/g)].map((m) => m[1]!);
    eq([...exported].sort(), Object.keys(ACTION_MAP).sort(), "action ที่ส่งออก");
    const bad: string[] = [];
    for (const [i, name] of exported.entries()) {
      const start = code.indexOf(`export async function ${name}`); const end = i + 1 < exported.length ? code.indexOf(`export async function ${exported[i + 1]}`) : code.length;
      const body = code.slice(start, end); const want = ACTION_MAP[name]!;
      if (!new RegExp(`\\b${want}\\b`).test(body)) bad.push(`${name}→${want}`);
      if (SLIP_ACTIONS.includes(name) ? !/\benterSlip\(/.test(body) : !/\benter\(|\bwrite\(/.test(body)) bad.push(`${name}: ไม่ผ่าน ${SLIP_ACTIONS.includes(name) ? "enterSlip" : "enter/write"}`);
      for (const other of Object.values(ACTION_MAP)) if (other !== want && new RegExp(`\\b${other}\\(`).test(body)) bad.push(`${name} เรียก ${other}`);
    }
    eq(bad, [], "action → ตัวห่อ");
    // MAJOR-3 (ผลตรวจโค้ด): ตัดช่องฝั่งเซิร์ฟเวอร์ก่อนส่งเข้า client — ผู้ใช้สิทธิ์ขายอย่างเดียว ⇒ ไม่มียอดเงิน/เบอร์/รหัสตั๋วใน props
    const RD = R(await import("@/components/ticket/redact")); const show = RD.showMoneyOf as AnyFn, rvm = RD.redactEventVM as AnyFn, rord = RD.redactOrders as AnyFn;
    const sellOnly = { canMarkPaid: false, canSettingsMoney: false };
    eq([show(sellOnly, "STAFF"), show({ canMarkPaid: true, canSettingsMoney: false }, "STAFF"), show({ canMarkPaid: false, canSettingsMoney: true }, "STAFF"), show(sellOnly, "OWNER"), show(sellOnly, "MANAGER")], [false, true, true, true, true], "ด่านเงิน (= showMoney เดิม)");
    const rawVM = { ok: true, summary: { sold: 1, held: 0, paidRevenueSatang: 77_145_000, paidOrders: 3 }, sessions: [] };
    const rawOrders = { ok: true, total: 1, page: 1, rows: [{ id: "o1", orderNo: "TO-1", code: "PUBCODE", buyerName: "ก", buyerPhone: "0812345678", qty: 2, totalSatang: 70_000, status: "PAID", paidAt: null, createdAt: "x", group: "COUNTER", canMarkPaid: false, canCancel: false }] };
    const v0 = R(rvm(rawVM, false)), o0 = R(rord(rawOrders, false)), o1 = R(rord(rawOrders, true));
    const leak = JSON.stringify([v0, o0]); ok(!/77145000|70000|0812345678|PUBCODE/.test(leak), `ข้อมูลหลุด: ${leak.slice(0, 200)}`);
    eq([R(v0.summary).paidRevenueSatang, R(A(o0.rows)[0]).totalSatang, "buyerPhone" in R(A(o0.rows)[0]), "code" in R(A(o0.rows)[0]), R(A(o1.rows)[0]).totalSatang, "buyerPhone" in R(A(o1.rows)[0])], [null, null, false, false, 70_000, false], "ตัดช่อง");
    const pg = stripComments(read("src/app/app/u/[unitSlug]/ticket/event/[id]/page.tsx"));
    ok(/const ok = redactEventVM\(raw, showMoney\)/.test(pg) && /orders = redactOrders\(r as RawOrdersVM, showMoney\)/.test(pg) && /vm=\{ok\}/.test(pg) && /showMoney = showMoneyOf\(raw\.perms, auth\.active\.role\)/.test(pg), "หน้า server ส่งเฉพาะค่าที่ตัดแล้ว");
    ok(!/listSessionOrders/.test(code), "ไม่มี action อ่านออเดอร์ (listSessionOrdersAction ถูกลบ)");
  });
  await st("N-7", "จอขายหน้าร้าน (SellPanel): เรียก sellAtCounterAction อย่างเดียว · requestId uuid สร้างครั้งเดียวต่อฟอร์ม (state) คงที่เมื่อกดซ้ำ · ตัวกันกดซ้อน (inflight) + ปุ่มปิดระหว่างส่ง · ป้าย sell.cashOnly ใต้ปุ่มรับเงิน · ค้างจ่าย = requestId ใหม่ + keepOnPayFail · PAYMENT_UNCERTAIN ไม่มีปุ่มรับซ้ำ · ปุ่มรับเงินผูก vm.canMarkPaid (Q12) · จอเงินไม่คิดยอดจากราคา×จำนวน", () => {
    const s = stripComments(read("src/components/ticket/SellPanel.tsx"));
    ok(/sellAtCounterAction\(/.test(s) && !/markPaidAction|createOrderAction/.test(s), "ตัวเรียก");
    ok(/useState\(""\)/.test(s) && /setRequestId\(\(r\) => r \|\| uuid\(\)\)/.test(s) && /requestId: id/.test(s) && /readStored\(sessionId\)/.test(s) && /sessionStorage\.setItem/.test(s), "requestId ครั้งเดียวต่อฟอร์ม + คืนจาก sessionStorage (MAJOR-1)");
    ok(/callSafe\(\(\) => sellAtCounterAction\(/.test(s) && /r\.code === "UNKNOWN_RESULT"/.test(s) && /writeStored\(sessionId, \{ requestId: id, unknown: true \}\)/.test(s), "ไม่ทราบผล ⇒ คง requestId เดิม (MAJOR-1)");
    ok(/r\.code === "PAYMENT_UNCERTAIN" \|\| \(r\.code === "PAYMENT_FAILED" && d\?\.orderCancelled === false\)/.test(s) && /setLocked\(true\)/.test(s) && /disabled=\{pending \|\| locked\}/.test(s) && /ticket-sell-new/.test(s), "UNCERTAIN/ค้างจ่าย ⇒ ปิดปุ่มจนเริ่มใหม่ (MAJOR-2)");
    eq(SCREEN_FILES.filter((f) => /await [a-zA-Z]+Action\(/.test(stripComments(read(f)))), [], "เรียก action โดยไม่ผ่าน callSafe (MAJOR-1)");
    ok(/if \(inflight\.current \|\| \(locked && !keepOnPayFail\)\) return;/.test(s) && /data-testid="ticket-sell-paid" disabled=\{pending \|\| locked\}/.test(s) && /data-testid="ticket-sell-reserve" disabled=\{pending \|\| locked\}/.test(s), "กันกดซ้อน");
    ok(/data-testid="ticket-sell-cash"[\s\S]{0,120}sell\.cashOnly/.test(s), "ป้ายรับเป็นเงินสด");
    ok(/keepOnPayFail \|\| !requestId \? uuid\(\)/.test(s) && /keepOnPayFail: true/.test(s), "ค้างจ่าย = requestId ใหม่");
    ok(/shiftFail && lastPaid/.test(s) && !/PAYMENT_UNCERTAIN[^\n]*ticket-sell-keep/.test(s), "UNCERTAIN ไม่มีปุ่มรับซ้ำ");
    ok(/const canPay = vm\.canMarkPaid;/.test(s) && /\{canPay && \(/.test(s), "Q12 ผูก vm.canMarkPaid");
    ok(!/priceSatang\s*\*|\*\s*x\.priceSatang|\*\s*\w+\.priceSatang/.test(stripComments(SCREEN_FILES.map(read).join("\n"))), "จอคิดยอดเงินเอง");
  });
  await st("N-8", "ไฟล์ต้องห้าม (§8.4.4) ไม่ถูกแตะเทียบฐาน: ticket/** ยกเว้น actions.ts · (store) · api · core · components/settings · pos/trips/agency/liveaboard · prisma · qc-*.mts เดิม · i18n นอก request.ts (2 บรรทัด) · .env*", () => {
    // ORACLE-EDIT (ผู้สร้าง b1b · 19 ธ.ค. 2569 · ผู้คุมอนุญาต): ฐานเทียบเดิม 1975603d7 (ฐานของ b1a) แดงบนฐานปัจจุบันเพราะใบอื่นรวมเข้า session/trips แล้ว (แดงขอบเขต LEAN §2 · แดงก่อน b1b แตะ)
    //   ⇒ เทียบกับ session/trips ที่แตกกิ่ง b1b (751ecdaa3) · รายการไฟล์ต้องห้ามเดิมทุกข้อ (ไม่ผ่อน) + อนุญาตชุดตรวจ b1b ของรอบเอง
    const base = execFileSync("git", ["merge-base", "HEAD", "751ecdaa3"], { cwd: ROOT }).toString().trim();
    const changed = execFileSync("git", ["diff", "--name-only", base], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const all = [...new Set([...changed, ...untracked])];
    const forbidden = all.filter((f) =>
      (f.startsWith("src/lib/modules/ticket/") && f !== ACTIONS) || f.startsWith("src/app/(store)/") || f.startsWith("src/app/api/") || f.startsWith("src/lib/core/") || f.startsWith("src/components/settings/") ||
      /^src\/lib\/modules\/(pos|trips|agency|liveaboard)\//.test(f) || /^src\/components\/(pos|trips|agent|booking|book)\//.test(f) || f.startsWith("prisma/") || (/^scripts\/qc-.*\.mts$/.test(f) && f !== "scripts/qc-trips-k1.2b1a.mts" && f !== "scripts/qc-trips-k1.2b1b.mts") ||
      (f.startsWith("src/i18n/") && f !== "src/i18n/request.ts") || /(^|\/)\.env/.test(f) || f === "scripts/fitness.mts" || f === "scripts/with-gate-lock.sh");
    eq(forbidden, [], "ไฟล์ต้องห้ามที่ถูกแตะ");
    const ns = execFileSync("git", ["diff", "--numstat", base, "--", "src/i18n/request.ts"], { cwd: ROOT }).toString().trim();
    ok(!ns || /^2\s+1\s/.test(ns), `request.ts ต้องเพิ่ม 2 บรรทัด (import + namespace) ได้ ${ns}`);
  });

  // ═══════════════ F ฟิกซ์เจอร์ (ภาพ 26) ═══════════════
  console.log("\n── F: ฟิกซ์เจอร์ ──");
  const SVC = R(await import("@/lib/modules/ticket/service")), FAC = R(await import("@/lib/modules/ticket")), SET = R(await import("@/lib/core/settings")), SYS = R(await import("@/lib/modules/system/service"));
  const svc = async (n: string, ...a: unknown[]): Promise<Rec> => { const f = SVC[n] ?? FAC[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); return R(await (f as AnyFn)(...a)); };
  type World = { tA: string; uA: string; uS: string; uP: string; slugA: string; slugS: string; slugP: string; U: Record<string, string>; E1: Ev; E2: Ev; E3: Ev; E4: Ev; ES: Ev; EP: Ev; s: Record<string, string>; o: Record<string, string> };
  type Ev = { id: string; types: string[] };
  let W: World | null = null; let worldErr = "";
  const buildWorld = async (): Promise<World> => {
    const tA = rid("tA"), uA = rid("uA"), uS = rid("uS"), uP = rid("uP");
    await ins("Tenant", { id: tA, name: "อควาเรียมอันดามัน (QC b1a)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    const slugA = `${SLUG}a-${STAMP}`, slugS = `${SLUG}s-${STAMP}`, slugP = `${SLUG}p-${STAMP}`;
    for (const [id, slug, name] of [[uA, slugA, "อควาเรียมอันดามัน"], [uS, slugS, "ตั๋วกะ POS"], [uP, slugP, "ตั๋วผูก POS"]] as const) await ins("BusinessUnit", { id, tenantId: tA, type: "TICKET", name, slug, settings: "{}", updatedAt: new Date() });
    const U: Record<string, string> = {};
    const P = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
    for (const [tag, role, perms] of [["own", "OWNER", {}], ["sell", "STAFF", P("ticket.order.create")], ["view", "STAFF", P("ticket.checkin.scan")]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await ins("User", { id, email: `${EMAIL}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await ins("Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
    const C = (unitId: string) => ({ tenantId: tA, unitId });
    const mkEvent = async (unitId: string, name: string, venue: string, startAt: Date, types: [string, number, number][], publish = true): Promise<Ev> => {
      const ev = await svc("createEvent", C(unitId), { name, venue, startAt, endAt: new Date(startAt.getTime() + 3_600_000) });
      const ids: string[] = []; for (const [i, [tn, price, quota]] of types.entries()) ids.push(String((await svc("addTicketType", C(unitId), String(ev.id), { name: tn, priceSatang: price, quota, sortOrder: i + 1 })).id));
      if (publish) await svc("publishEvent", C(unitId), String(ev.id));
      return { id: String(ev.id), types: ids };
    };
    const addSlots = async (unitId: string, ev: Ev, ats: Date[], capacity: number | null) => {
      await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", status, capacity, sold, held, reserved, version, "updatedAt")
        SELECT 'tks_' || md5($3 || x.at::text), $1, $2, $3, x.at, x.at + interval '1 hour', ((x.at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, 'OPEN', $5, 0, 0, 0, 0, now()
          FROM unnest($4::timestamp[]) AS x(at) ON CONFLICT ("eventId", "startsAt") DO NOTHING`, [tA, unitId, ev.id, ats, capacity]);
      await pool.query(`UPDATE "TicketSession" SET capacity = $2 WHERE "eventId" = $1`, [ev.id, capacity]);
      for (const t of ev.types) await pool.query(`INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held, "updatedAt")
        SELECT 'q' || md5(s.id || $3), $1, $2, s.id, $3, '*', (SELECT quota FROM "TicketType" WHERE id = $3), 0, 0, now() FROM "TicketSession" s
         WHERE s."eventId" = $4 AND NOT EXISTS (SELECT 1 FROM "TicketChannelQuota" q WHERE q."sessionId" = s.id AND q."ticketTypeId" = $3 AND q.channel = '*')`, [tA, unitId, t, ev.id]);
    };
    const groupRows = async (unitId: string, ev: Ev, grp: string, quota: number) => pool.query(`INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held, "updatedAt")
      SELECT 'g' || md5(s.id || $3), $1, $2, s.id, NULL, $3, $4, 0, 0, now() FROM "TicketSession" s WHERE s."eventId" = $5 AND NOT EXISTS (SELECT 1 FROM "TicketChannelQuota" q WHERE q."sessionId" = s.id AND q."ticketTypeId" IS NULL AND q.channel = $3)`, [tA, unitId, grp, quota, ev.id]);
    const sid = async (ev: Ev, ymd: string, hm: string) => String((await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 AND "startsAt" = $2`, [ev.id, TH(ymd, hm)]))[0]?.id ?? "");
    // E1 อควาเรียมรอบชมปกติ: 121 วัน × 10 เวลา = 1,210 รอบ · ความจุ 120 · ผู้ใหญ่ 80 · เด็ก 30 · ผู้สูงอายุ 10 · K11 หน้าร้าน 25% เอเจนซี่ 10%
    const first = addD(TODAY, -10), times = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"];
    const E1 = await mkEvent(uA, "อควาเรียมรอบชมปกติ", "ชั้น 1 อาคารหลัก", TH(first, "09:00"), [["ผู้ใหญ่", 35_000, 80], ["เด็ก", 20_000, 30], ["ผู้สูงอายุ", 25_000, 10]]);
    await addSlots(uA, E1, Array.from({ length: 121 }, (_, d) => times.map((hm) => TH(addD(first, d), hm))).flat(), 120);
    await groupRows(uA, E1, "COUNTER", 30); await groupRows(uA, E1, "AGENT_PORTAL", 12);
    const sr = R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.own }, { tenantId: tA }, [{ key: "ticket.channel.quotaPct", scope: "PRODUCT", scopeId: E1.id, value: { WEB: null, COUNTER: 25, AGENT_PORTAL: 10, OTA: null } }], { ackLegalWarn: true }));
    if (sr.ok !== true) throw new Error(`setSettings ${fmt(sr)}`);
    const s: Record<string, string> = {};
    for (const hm of ["11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"]) s[`T${hm.slice(0, 2)}`] = await sid(E1, TOM, hm);
    s.c1 = await sid(E1, addD(TODAY, 107), "09:00"); s.c2 = await sid(E1, addD(TODAY, 107), "10:00");
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = ANY($1::text[])`, [[s.T16, s.c1, s.c2]]);
    await pool.query(`UPDATE "TicketSession" SET status = 'CLOSED' WHERE id = $1`, [s.T15]);
    await pool.query(`UPDATE "TicketChannelQuota" SET quota = 2 WHERE "sessionId" = $1 AND "ticketTypeId" IS NULL AND channel = 'COUNTER'`, [s.T12]);
    const o: Record<string, string> = {};
    const order = async (unitId: string, ev: Ev, sessionId: string, lines: [number, number][], extra: Rec = {}) => { const r = await svc("createOrder", C(unitId), { eventId: ev.id, sessionId, buyerName: "คุณสมชาย ใจดี", lines: lines.map(([i, qty]) => ({ ticketTypeId: ev.types[i], qty })), channel: "STAFF", ...extra }); if (r.ok !== true) throw new Error(`createOrder ${fmt(r)}`); return String(r.orderId); };
    o.paid = await order(uA, E1, s.T14, [[0, 3]], { markPaid: true }); o.pend = await order(uA, E1, s.T14, [[1, 1]]); o.web = await order(uA, E1, s.T14, [[0, 2]], { channel: "ONLINE", markPaid: true }); o.stale = await order(uA, E1, s.T14, [[2, 1]]);
    // ถือ 1 ที่ (LIFF) บนรอบ T14 — ผ่าน ticketSellable ของจริง
    const sellable = R(FAC.ticketSellable); const sctx = { tenantId: tA, unitId: uA, channel: "LIFF", actor: { kind: "STAFF", userId: U.own }, now: new Date(), locale: "th" };
    const L = [{ productKind: "TICKET", unitId: uA, productId: E1.id, slotId: s.T14, pax: [{ paxTypeId: E1.types[1], qty: 1 }] }];
    const qq = R(await (sellable.quote as AnyFn).call(sellable, sctx, { lines: L })); const h = R(await (sellable.hold as AnyFn).call(sellable, sctx, { quote: { lines: L }, quoteId: R(qq.value).quoteId, idempotencyKey: `qck12b1a${hex(6)}` }));
    if (h.ok !== true) throw new Error(`hold ${fmt(h)}`);
    // E2 โชว์ให้อาหารฉลาม 2 รอบ/วัน 30 วัน
    const E2 = await mkEvent(uA, "โชว์ให้อาหารฉลาม", "อุโมงค์ใต้น้ำ", TH(TODAY, "11:30"), [["ผู้ใหญ่", 15_000, 30], ["เด็ก", 10_000, 10]]);
    await addSlots(uA, E2, Array.from({ length: 30 }, (_, d) => ["11:30", "15:30"].map((hm) => TH(addD(TODAY, d), hm))).flat(), 40);
    // E3 คืนส่งท้ายปีใต้ทะเล (ยกเลิกงาน · มีออเดอร์ค้างจ่ายก่อนยกเลิก ⇒ Q12)
    const E3 = await mkEvent(uA, "คืนส่งท้ายปีใต้ทะเล", "ลานโดมใหญ่", TH(addD(TODAY, 13), "20:00"), [["บัตรงาน", 50_000, 300]]);
    s.e3 = await sid(E3, addD(TODAY, 13), "20:00"); o.e3 = await order(uA, E3, s.e3, [[0, 2]]);
    await svc("setEventStatus", C(uA), E3.id, "CANCELLED");
    // E4 บัตรผ่าน (OPEN_DATED · ฉบับร่าง · สวิตช์ปิด ⇒ การ์ด "ปิดการขายแบบนี้อยู่")
    const E4 = await mkEvent(uA, "บัตรผ่านอควาเรียม 3 วัน", "อาคารหลัก", TH(addD(TODAY, 14), "09:00"), [["ผู้ใหญ่ 3 วัน", 79_000, 400]], false);
    await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED' WHERE id = $1`, [E4.id]);
    // หน่วยกะ POS (บังคับกะ ไม่มีกะ) · หน่วยผูก POS (ตัวกระตุ้นฝั่งข้อสอบ)
    const posS = String(R(await (SYS.createSystem as AnyFn)(tA, "POS", "POS บังคับกะ b1a")).id ?? ""); await pool.query(`UPDATE "AppSystem" SET settings = $2::jsonb WHERE id = $1`, [posS, JSON.stringify({ pos: { shift: { required: { otherSources: true } } } })]); await (SYS.linkUnit as AnyFn)(tA, posS, uS);
    const posP = String(R(await (SYS.createSystem as AnyFn)(tA, "POS", "POS ตั๋ว b1a")).id ?? ""); await (SYS.linkUnit as AnyFn)(tA, posP, uP);
    const ES = await mkEvent(uS, "ทัวร์หลังบ้าน", "ท่าเรือ", TH(TOM, "11:00"), [["ผู้ใหญ่", 10_000, 20]]); s.es = await sid(ES, TOM, "11:00");
    const EP = await mkEvent(uP, "ดำน้ำตื้น", "ท่าเรือ", TH(TOM, "11:00"), [["ผู้ใหญ่", 10_000, 20]]); s.ep = await sid(EP, TOM, "11:00");
    return { tA, uA, uS, uP, slugA, slugS, slugP, U, E1, E2, E3, E4, ES, EP, s, o };
  };
  if (BASE) { try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); } }
  const world = (): World => { if (!BASE) throw new SkipErr("ไม่มี --base"); if (!W) throw new AssertFail(`ฟิกซ์เจอร์ไม่สำเร็จ: ${worldErr}`); return W; };
  const ctxOf = (w: World, who = "own") => ({ tenantId: w.tA, actorUserId: w.U[who] });
  const listVM = async (w: World, who = "own") => R(await (FAC.loadTicketListVM as AnyFn)(ctxOf(w, who), { unitId: w.uA }));
  const eventVM = async (w: World, input: Rec, who = "own", unitId?: string) => R(await (FAC.loadTicketEventVM as AnyFn)(ctxOf(w, who), { unitId: unitId ?? w.uA, ...input }));
  await st("F-1", "ฟิกซ์เจอร์ภาพ 26: E1 1,210 รอบ (ยกเลิก 3 · ร้านปิด 1) ความจุ 120 · 3 ประเภท · K11 25/10 · รอบ T14 มีออเดอร์จริง 4 + ถือ 1 · E2 60 รอบ · E3 ยกเลิกงาน · E4 OPEN_DATED · หน่วยกะ POS/ผูก POS · VM อ่านได้", async () => {
    const w = world();
    eq(await n1(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [w.E1.id]), 1210, "รอบ E1");
    eq(await n1(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1 AND status = 'CANCELLED'`, [w.E1.id]), 3, "ยกเลิก");
    const vm = await eventVM(w, { eventId: w.E1.id, from: TOM, to: TOM, sessionId: w.s.T14 }); ok(vm.ok === true, fmt(vm));
    const t14 = A(vm.sessions).find((x) => x.id === w.s.T14); eq([t14?.sold, t14?.held, t14?.orderCount, t14?.pendingOrders], [7, 1, 4, 2], "T14 (ขาย 3+1+2+1 · ถือ 1 · ออเดอร์ 4 · ค้างจ่าย 2)");
    eq(R(vm.k11), { WEB: null, COUNTER: 25, AGENT_PORTAL: 10, OTA: null }, "K11");
  });

  // ═══════════════ เบราว์เซอร์ ═══════════════
  const sess = async (w: World, who: string, loc = "th") => {
    const token = `k12b1a${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: w.U[who], tokenHash: sha256hex(token), userAgent: "k12b1aqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return [{ name: "shark_session", value: token }, { name: "shark_tenant", value: w.tA }, { name: "LOCALE", value: loc }];
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { const c = readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)); if (c) return c; } catch { /* */ } return existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser"; })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/root/dive3d/node_modules/puppeteer-core") as Any).launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const page = async (w: World, o: { w?: number; who?: string; loc?: string } = {}): Promise<Any> => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width: o.w ?? 1440, height: 900, deviceScaleFactor: 1 });
    const ck = (await sess(w, o.who ?? "own", o.loc ?? "th")).map((x) => ({ ...x, domain: "127.0.0.1", path: "/" }));
    if (typeof c.setCookie === "function") await c.setCookie(...ck); else await p.setCookie(...ck);
    p.setDefaultTimeout(45_000); const logs: string[] = []; p.on("pageerror", (e: Error) => logs.push(errMsg(e))); (p as Rec).__logs = logs; (p as Rec).__ctx = c;
    return p;
  };
  const close = async (p: Any) => { const logs = (p.__logs ?? []) as string[]; PAGE_ERRORS.push(...logs); if (logs.length) console.log(`     ↳ pageerror: ${logs.slice(0, 3).join(" | ")}`); await p.__ctx.close().catch(() => undefined); };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const go = async (p: Any, url: string) => { await p.goto(`${BASE}${url}`, { waitUntil: "networkidle0" }); };
  const txt = async (p: Any, sel: string) => String(await p.$eval(sel, (e: Any) => e.innerText)).replace(/\s+/g, " ");
  const count = async (p: Any, sel: string) => Number((await p.$$(sel)).length);
  const attrs = async (p: Any, sel: string, names: string[]) => p.$$eval(sel, (es: Any[], ns: string[]) => es.map((e) => Object.fromEntries(ns.map((n) => [n, e.getAttribute(`data-${n}`)]))), names) as Promise<Rec[]>;
  const setVal = async (p: Any, sel: string, v: string, nth = 0) => { const hs = await p.$$(sel); ok(hs[nth], `ไม่มี ${sel}[${nth}]`); await hs[nth].evaluate((el: Any, val: string) => { const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; (Object.getOwnPropertyDescriptor(proto, "value") as Any).set.call(el, val); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v); };
  const click = async (p: Any, sel: string, nth = 0) => { const hs = await p.$$(sel); ok(hs[nth], `ไม่มี ${sel}[${nth}]`); await hs[nth].click(); };
  const waitIdle = async (p: Any) => { await p.waitForNetworkIdle({ idleTime: 400, timeout: 30_000 }).catch(() => undefined); };
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 25_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };
  const overflowOf = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden']") && !e.closest("details:not([open]) > :not(summary)"); }).length; }) as Promise<number>; // เนื้อใน <details> ที่ปิดไม่ถูกวาด (ไม่ทำให้เลื่อน)
  /** เวลาฐาน (ตัดปัญหานาฬิกาเครื่องกับฐานต่างกัน + แถวของข้อก่อนหน้าที่เพิ่งเขียน) */
  const dbNow = async () => (await q<{ n: Date }>(`SELECT clock_timestamp() AS n`))[0]!.n;
  const audits = async (w: World, action: string, since: Date) => q<{ actorId: string | null; targetId: string | null; after: Any }>(`SELECT "actorId", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "createdAt" >= $3 ORDER BY "createdAt"`, [w.tA, action, since]);
  const L = (w: World) => `/app/u/${w.slugA}/ticket`;
  const EVU = (w: World, ev: string, qs = "") => `/app/u/${w.slugA}/ticket/event/${ev}${qs}`;
  const nfmt = (n: number) => n.toLocaleString("en-US");
  const shotsTaken: { name: string; width: number; over: number }[] = [];
  const shoot = async (w: World, name: string, url: string, o: { who?: string; loc?: string; act?: (p: Any) => Promise<void> } = {}) => {
    for (const width of [1440, 1024, 360]) {
      const p = await page(w, { w: width, who: o.who, loc: o.loc });
      try { await go(p, url); if (o.act) { await o.act(p); await waitIdle(p); await sleep(300); } const over = await overflowOf(p); shotsTaken.push({ name, width, over }); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: true }); } }
      catch (e) { shotsTaken.push({ name, width, over: -1 }); console.log(`  ⚠️ ภาพ ${name}-${width}: ${errMsg(e)}`); } finally { await close(p); }
    }
  };

  console.log("\n── B: จอบนเบราว์เซอร์ ──");
  await st("B-1", "B1 รายการ: การ์ดทุกใบตรง loadTicketListVM (openSessions sold held stillForSale typeCount · ข้อความตัวเลขจัดหลัก) · E3 ยกเลิก = แถวยกเลิก + ป้ายแดง · E4 OPEN_DATED สวิตช์ปิด = ป้าย \"ปิดการขายแบบนี้อยู่\" + ข้อความ list.openDatedOff · OWNER เห็นปุ่มสร้าง · ไม่มีแถบดูอย่างเดียว", async () => {
    const w = world(); const vm = await listVM(w); ok(vm.ok === true, fmt(vm)); const p = await page(w);
    try {
      await go(p, L(w)); await p.waitForSelector(tid("ticket-list"));
      const cards = await attrs(p, tid("ticket-event-card"), ["event", "status", "open", "sold", "held", "left", "types", "mode"]);
      const want = A(vm.events).map((e) => ({ event: e.id, status: e.status, open: String(e.openSessions), sold: String(e.sold), held: String(e.held), left: String(e.stillForSale), types: String(e.typeCount), mode: e.saleMode }));
      eq(cards, want, "การ์ด = VM (ลำดับเดียวกัน)");
      const e1 = A(vm.events).find((e) => e.id === w.E1.id) ?? {}; const row1 = await txt(p, `${tid("ticket-event-card")}[data-event="${w.E1.id}"] ${tid("ticket-event-row")}`);
      for (const v of [Number(e1.sold), Number(e1.stillForSale)]) ok(row1.includes(nfmt(v)), `ข้อความแถว E1 ไม่มี ${nfmt(v)}: ${row1}`);
      ok(row1.includes(`${nfmt(Number(e1.openSessions))} รอบ`), `เปิดขาย n รอบ: ${row1}`);
      ok((await txt(p, `${tid("ticket-event-card")}[data-event="${w.E3.id}"] ${tid("ticket-event-row")}`)).includes("ยกเลิกงานแล้ว"), "E3 แถวยกเลิก");
      eq(await txt(p, `${tid("ticket-event-card")}[data-event="${w.E4.id}"] ${tid("ticket-event-chip")}`), FTH["list.openDatedOffChip"], "E4 ป้าย");
      ok((await txt(p, `${tid("ticket-event-card")}[data-event="${w.E4.id}"] ${tid("ticket-event-row")}`)).includes("ร้านปิด"), "E4 ข้อความสวิตช์ปิด");
      eq([await count(p, tid("ticket-create-open")), await count(p, tid("ticket-readonly"))], [1, 0], "ปุ่มสร้าง/แถบ");
    } finally { await close(p); }
  });
  await st("B-2", "B1 สร้างอีเวนต์: กล่องสร้าง (ประเภทตั้งต้น K3 3 แถว · โหมดไม่ระบุวันปิด aria-disabled) → createEventAs (audit ticket.event.create โดย OWNER · ประเภท 3 ใบ · รอบเริ่มต้น 1) → ไปหน้าอีเวนต์ใหม่", async () => {
    const w = world(); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, L(w)); await click(p, tid("ticket-create-open")); await p.waitForSelector(tid("ticket-create-dialog"));
      eq(await count(p, tid("ticket-create-type")), 3, "ประเภทตั้งต้น K3");
      eq(await p.$eval(tid("ticket-create-mode-OPEN_DATED"), (e: Any) => [e.getAttribute("aria-disabled"), e.querySelector("input")?.disabled]), ["true", true], "โหมดไม่ระบุวันปิด");
      await setVal(p, tid("ticket-create-name"), "นิทรรศการแมงกะพรุน"); await setVal(p, tid("ticket-create-venue"), "ห้องมืด"); await setVal(p, tid("ticket-create-start"), `${addD(TODAY, 40)}T10:00`); await setVal(p, tid("ticket-create-end"), `${addD(TODAY, 40)}T11:00`);
      for (const [i, [pr, qt]] of [["350", "80"], ["200", "30"], ["250", "10"]].entries()) { await setVal(p, tid("ticket-create-type-price"), pr, i); await setVal(p, tid("ticket-create-type-quota"), qt, i); }
      if (SHOTS) for (const width of [1440]) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b1-02-create-dialog-${width}.png`), fullPage: true }); }
      await click(p, tid("ticket-create-submit"));
      await p.waitForFunction(() => /\/ticket\/event\//.test(location.pathname), { timeout: 30_000 });
      const a = await until(() => audits(w, "ticket.event.create", since), (r) => r.length === 1, "audit ticket.event.create");
      eq([a[0]?.actorId, R(a[0]?.after).types], [w.U.own, 3], "audit (ตัวห่อ createEventAs)");
      const ev = String(a[0]?.targetId); eq([await n1(`SELECT count(*)::int n FROM "TicketType" WHERE "eventId" = $1`, [ev]), await n1(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [ev]), await n1(`SELECT count(*)::int n FROM "TicketType" WHERE "eventId" = $1 AND "priceSatang" = 35000 AND quota = 80`, [ev])], [3, 1, 1], "ประเภท/รอบ/ราคา");
      await p.waitForSelector(tid("ticket-event-title")); eq(await txt(p, tid("ticket-event-title")), "นิทรรศการแมงกะพรุน", "หน้าอีเวนต์ใหม่");
    } finally { await close(p); }
  });
  await st("B-3", "ดูได้อย่างเดียว + MINOR-9: STAFF ขายได้อย่างเดียว (order.create) ⇒ รายการมีแถบดูอย่างเดียว ไม่มีปุ่มสร้าง · แผงรอบแถบดูอย่างเดียว ช่องปิด ไม่มีบันทึก · ไม่มีการ์ดรายได้/ยอดออเดอร์ · ไม่มีปุ่ม \"ขาย + รับเงิน\" (ไม่มีสิทธิ์รับเงิน) มีแต่จอง · STAFF เช็กอินอย่างเดียว ⇒ แผงขายแถบดูอย่างเดียว ไม่มีฟอร์ม", async () => {
    const w = world(); const p = await page(w, { who: "sell" });
    try {
      await go(p, L(w)); await p.waitForSelector(tid("ticket-list")); eq([await count(p, tid("ticket-readonly")), await count(p, tid("ticket-create-open"))], [1, 0], "รายการ");
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(tid("ticket-panel"));
      eq([await count(p, tid("ticket-panel-readonly")), await count(p, tid("ticket-panel-save")), await p.$eval(tid("ticket-panel-capacity"), (e: Any) => e.disabled), await count(p, tid("ticket-stat-revenue"))], [1, 0, true, 0], "แผง + การ์ดรายได้");
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(tid("ticket-orders"));
      eq([await count(p, tid("ticket-order-amount")), await count(p, tid("ticket-sell-paid")), await count(p, tid("ticket-sell-reserve")), await count(p, tid("ticket-order-pay"))], [0, 0, 1, 0], "ยอดเงิน/ปุ่มรับเงิน");
    } finally { await close(p); }
    const v = await page(w, { who: "view" });
    try { await go(v, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T11}`)); await v.waitForSelector(tid("ticket-sell-sessions")); eq([await count(v, tid("ticket-readonly")), await count(v, tid("ticket-sell-form"))], [1, 0], "ผู้ดูอย่างเดียว"); } finally { await close(v); }
  });
  await st("B-4", "B2 แท็บรอบ (ค่าเริ่ม 14 วัน): ทุกแถวตรง loadTicketEventVM (สถานะ ขาย ถือ เหลือ ออเดอร์ ค้างจ่าย) · \"เหลือ\" = left หรือ \"ไม่ขายแล้ว\" (ไม่ OPEN) หรือ — (ยกเลิก) · หัววันตรง days[] · 2 วันแรกกาง · สรุป 4 ช่อง = summary · แถวท้าย = ช่วงวัน/จำนวนรอบ", async () => {
    const w = world(); const vm = await eventVM(w, { eventId: w.E1.id }); const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id)); await p.waitForSelector(tid("ticket-sessions"));
      const rows = await attrs(p, tid("ticket-session-row"), ["session", "status", "sold", "held", "left", "orders", "pending"]);
      eq(rows, A(vm.sessions).map((s) => ({ session: s.id, status: s.effectiveStatus, sold: String(s.sold), held: String(s.held), left: String(s.left), orders: String(s.orderCount), pending: String(s.pendingOrders) })), "แถว = VM");
      const lefts = (await p.$$eval(`${tid("ticket-session-row")} ${tid("ticket-session-left")}`, (es: Any[]) => es.map((e) => String(e.textContent).replace(/\s+/g, " ").trim().replace(/^เหลือ · /, "")))) as string[];
      const wantL = A(vm.sessions).map((s) => (s.status === "CANCELLED" ? "—" : s.effectiveStatus === "OPEN" ? nfmt(Number(s.left)) : "ไม่ขายแล้ว")); eq(lefts, wantL, "ข้อความเหลือ");
      eq(await attrs(p, tid("ticket-day"), ["day"]), A(vm.days).map((d) => ({ day: d.localDate })), "หัววัน");
      eq(await p.$$eval(tid("ticket-day"), (es: Any[]) => es.map((e) => e.open)), A(vm.days).map((_, i) => i < 2), "กาง 2 วันแรก");
      const sm = R(vm.summary); eq([await txt(p, tid("ticket-stat-sold-value")), await txt(p, tid("ticket-stat-left-value")), await txt(p, tid("ticket-stat-checkin-value"))], [nfmt(Number(sm.sold)), nfmt(Number(sm.stillForSale)), `${nfmt(Number(sm.checkedIn))}/${nfmt(Number(sm.admissionsTotal))}`], "สรุป");
      ok((await txt(p, tid("ticket-stat-revenue-value"))).includes((Number(sm.paidRevenueSatang) / 100).toLocaleString("en-US")), "รายได้ (OWNER เห็น)");
      const foot = await txt(p, tid("ticket-range-footer")); ok(foot.includes("14 วัน") && foot.includes(nfmt(Number(sm.totalSessions))), `แถวท้าย ${foot}`);
    } finally { await close(p); }
  });
  await st("B-5", "B2 สร้างรอบเป็นชุด: 7 วัน × 2 เวลา (09:00 10:00) ทับรอบเดิม 5 วัน + เวลาเคยยกเลิก 2 ⇒ createSessions ผล 3 กอง 4/8/2 + audit ticket.session.create · ช่วง 61 วัน × 10 เวลา = 610 ⇒ ปุ่มสร้างปิด + กล่องเกิน 500", async () => {
    const w = world(); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id)); await click(p, tid("ticket-batch-open")); await p.waitForSelector(tid("ticket-batch-dialog"));
      await setVal(p, tid("ticket-batch-from"), addD(TODAY, 50)); await setVal(p, tid("ticket-batch-to"), addD(TODAY, 110)); await sleep(200);
      eq([await p.$eval(tid("ticket-batch-count"), (e: Any) => e.getAttribute("data-n")), await count(p, tid("ticket-batch-toomany")), await p.$eval(tid("ticket-batch-submit"), (e: Any) => e.disabled)], ["610", 1, true], "เกิน 500");
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b7-03-batch-over500-1440.png`), fullPage: true }); }
      while ((await count(p, tid("ticket-batch-time"))) > 0) { const labels = (await p.$$eval(tid("ticket-batch-time"), (es: Any[]) => es.map((e) => e.innerText.trim()))) as string[]; const i = labels.findIndex((x) => x !== "09:00" && x !== "10:00"); if (i < 0) break; await click(p, tid("ticket-batch-time"), i); }
      await setVal(p, tid("ticket-batch-from"), addD(TODAY, 106)); await setVal(p, tid("ticket-batch-to"), addD(TODAY, 112)); await setVal(p, tid("ticket-batch-capacity"), "120"); await sleep(200);
      eq(await p.$eval(tid("ticket-batch-count"), (e: Any) => e.getAttribute("data-n")), "14", "จำนวนก่อนกด");
      await click(p, tid("ticket-batch-submit")); await p.waitForSelector(tid("ticket-batch-result"));
      eq([await p.$eval(tid("ticket-batch-created"), (e: Any) => e.getAttribute("data-n")), await p.$eval(tid("ticket-batch-skippedExisting"), (e: Any) => e.getAttribute("data-n")), await p.$eval(tid("ticket-batch-skippedCancelled"), (e: Any) => e.getAttribute("data-n"))], ["4", "8", "2"], "3 กอง");
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `b2-03-batch-result-1440.png`), fullPage: true });
      const a = await until(() => audits(w, "ticket.session.create", since), (r) => r.length === 1, "audit"); eq([a[0]?.actorId, R(a[0]?.after).created, R(a[0]?.after).skippedExisting, R(a[0]?.after).skippedCancelled], [w.U.own, 4, 8, 2], "audit createSessions");
    } finally { await close(p); }
  });
  await st("B-6", "B3 แผงรอบ T14 (มีคนซื้อ): ตารางประเภท/เพดาน 4 ช่องทาง ตรง vm.panel (quota sold held left · ไม่มีแถว ⇒ i1c · hasRow) · ป้าย K11 · เวลาล็อก · ยกเลิกปิด + เหตุ · หัวแผง ขาย·ถือ/ความจุ = VM", async () => {
    const w = world(); const vm = await eventVM(w, { eventId: w.E1.id, from: TOM, to: TOM, sessionId: w.s.T14 }); const pn = R(vm.panel); const s = A(vm.sessions).find((x) => x.id === w.s.T14) ?? {}; const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(tid("ticket-panel"));
      eq(await attrs(p, tid("ticket-panel-type"), ["type", "quota", "sold", "held", "left"]), A(pn.typeRows).map((r) => ({ type: r.ticketTypeId, quota: String(r.quota), sold: String(r.sold), held: String(r.held), left: String(r.left) })), "ประเภท");
      eq(await attrs(p, tid("ticket-panel-cap"), ["group", "hasrow", "quota", "sold", "held"]), A(pn.groupRows).map((r) => ({ group: r.group, hasrow: r.hasRow ? "1" : "0", quota: r.quota === null ? "" : String(r.quota), sold: String(r.sold), held: String(r.held) })), "เพดาน");
      const capsTxt = await txt(p, tid("ticket-panel-caps")); ok(capsTxt.includes("ค่าตั้งร้าน 25% = 30") && capsTxt.includes("ค่าตั้งร้าน 10% = 12"), `ป้าย K11: ${capsTxt.slice(0, 200)}`);
      eq([await count(p, tid("ticket-panel-time-locked")), await p.$eval(tid("ticket-panel-cancel"), (e: Any) => e.disabled)], [1, true], "เวลาล็อก/ยกเลิกปิด");
      eq(await txt(p, tid("ticket-panel-head")), `ขาย ${s.sold} · ถือ ${s.held} / ${s.capacity}`, "หัวแผง");
    } finally { await close(p); }
  });
  await st("B-7", "B3/B7 ผลปฏิเสธพร้อมตัวเลขจริง: ความจุ 1 ⇒ CAPACITY_BELOW_SOLD ข้อความใต้ช่อง \"ขายแล้ว {sold} + ถือ {held}\" (details) + \"ยังไม่ได้บันทึกอะไร\" (ไม่บันทึก) · ความจุ 110 + โควตาผู้ใหญ่ 1 ⇒ ความจุบันทึก + QUOTA_BELOW_SOLD กล่องแดง (ชื่อประเภท + ตัวเลข) + แถบ \"บันทึกได้บางส่วน: บันทึกแล้ว ความจุ · ยังไม่ได้บันทึก โควตา ผู้ใหญ่\"", async () => {
    const w = world(); const before = await q(`SELECT capacity FROM "TicketSession" WHERE id = $1`, [w.s.T14]); const p = await page(w);
    const vm = await eventVM(w, { eventId: w.E1.id, from: TOM, to: TOM, sessionId: w.s.T14 }); const s = A(vm.sessions).find((x) => x.id === w.s.T14) ?? {}; const adult = A(R(vm.panel).typeRows).find((r) => r.ticketTypeId === w.E1.types[0]) ?? {};
    try {
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(tid("ticket-panel"));
      await setVal(p, tid("ticket-panel-capacity"), "1"); await click(p, tid("ticket-panel-save"));
      await p.waitForFunction(() => /ตั้งความจุต่ำกว่า/.test(document.body.innerText), { timeout: 30_000 });
      const body = String(await p.evaluate(() => document.body.innerText)); ok(body.includes(`ขายแล้ว ${s.sold} + ถือระหว่างจ่าย ${s.held}`), "ตัวเลขความจุ");
      await p.waitForSelector(tid("ticket-panel-partial")); ok((await txt(p, tid("ticket-panel-partial"))).includes("ยังไม่ได้บันทึกอะไร"), "แผงบอกว่ายังไม่ได้บันทึกอะไร");
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b3-07-capacity-below-1440.png`), fullPage: true }); }
      eq(await q(`SELECT capacity FROM "TicketSession" WHERE id = $1`, [w.s.T14]), before, "ความจุ 1 ไม่บันทึก");
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(tid("ticket-panel"));
      // บันทึกบางส่วน (มติผู้คุม ขั้น 2 ข้อ 5): ความจุ 110 ผ่าน แล้วโควตาผู้ใหญ่ 1 ล้ม ⇒ จอบอกชัดว่าความจุบันทึกแล้ว โควตาผู้ใหญ่ยังไม่ได้บันทึก
      const ai = (await attrs(p, tid("ticket-panel-type"), ["type"])).map((r) => r.type).indexOf(w.E1.types[0]); await setVal(p, tid("ticket-panel-capacity"), "110"); await setVal(p, tid("ticket-panel-type-quota"), "1", ai); await click(p, tid("ticket-panel-save"));
      await p.waitForSelector(`${tid("ticket-panel")} ${tid("ticket-error")}[data-code="QUOTA_BELOW_SOLD"]`); await p.waitForSelector(tid("ticket-panel-partial"));
      const part = await txt(p, tid("ticket-panel-partial")); ok(part.includes("บันทึกได้บางส่วน") && part.includes("บันทึกแล้ว: ความจุ") && (await txt(p, tid("ticket-panel-unsaved"))).includes("โควตา ผู้ใหญ่"), `บันทึกบางส่วน ${part}`);
      eq(await n1(`SELECT capacity AS n FROM "TicketSession" WHERE id = $1`, [w.s.T14]), 110, "ความจุบันทึกแล้ว");
      const e = await txt(p, `${tid("ticket-panel")} ${tid("ticket-error")}`); ok(e.includes("ผู้ใหญ่") && e.includes(`ขาย ${adult.sold} + ถือ ${adult.held}`), `ข้อความโควตา ${e}`);
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `b3-08-quota-below-partial-1440.png`), fullPage: true });
      eq(await n1(`SELECT quota AS n FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [w.s.T14, w.E1.types[0]]), 80, "โควตาผู้ใหญ่ไม่บันทึก");
    } finally { await close(p); }
  });
  await st("B-8", "B3 บันทึกแผง T17 (ไม่มีคนซื้อ): ปิดขาย·ความจุ·โควตาผู้ใหญ่·เพดานหน้าร้าน/หน้าเว็บ ⇒ ตัวห่อ updateSession · setSessionCapacity · setTypeQuota · setChannelQuotaAs (audit 5 แถว ผู้กระทำ OWNER · ค่าในฐานตรง) · T14 ปิดขายขณะมีผู้ถือ ⇒ กล่องยืนยัน \"มีผู้ถือ 1 ที่\" → setSessionStatus CLOSED แล้วเปิดกลับ · รอบยกเลิก T16 ดูอย่างเดียว", async () => {
    const w = world(); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T17}`)); await p.waitForSelector(tid("ticket-panel"));
      await click(p, tid("ticket-panel-cutoff-default")); await p.waitForSelector(tid("ticket-panel-cutoff")); await setVal(p, tid("ticket-panel-cutoff"), `${TOM}T16:30`); await setVal(p, tid("ticket-panel-capacity"), "100"); await setVal(p, tid("ticket-panel-type-quota"), "70", (await attrs(p, tid("ticket-panel-type"), ["type"])).map((r) => r.type).indexOf(w.E1.types[0]));
      const capSet = async (g: string, v: string) => { const row = `${tid("ticket-panel-cap")}[data-group="${g}"]`; if (!(await count(p, `${row} ${tid("ticket-panel-cap-quota")}`))) { await click(p, `${row} ${tid("ticket-panel-cap-pool")}`); await p.waitForSelector(`${row} ${tid("ticket-panel-cap-quota")}`); } await setVal(p, `${row} ${tid("ticket-panel-cap-quota")}`, v); };
      eq(await count(p, `${tid("ticket-panel-cap")}[data-group="WEB"] ${tid("ticket-panel-cap-pool")}`), 1, "ไม่มีแถว = ปุ่ม \"ใช้ที่ว่างรวม\"");
      await capSet("COUNTER", "20"); await capSet("WEB", "15");
      await click(p, tid("ticket-panel-save")); await p.waitForSelector(tid("ticket-panel-saved"));
      const got = await until(async () => [(await audits(w, "ticket.session.update", since)).length, (await audits(w, "ticket.session.capacity", since)).length, (await audits(w, "ticket.quota.type", since)).length, (await audits(w, "ticket.quota.channel", since)).length], (v) => isDeepStrictEqual(v, [1, 1, 1, 2]), "audit 4 ชนิด");
      eq(got, [1, 1, 1, 2], "audit"); ok((await q(`SELECT DISTINCT "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND "createdAt" >= $2 AND action LIKE 'ticket.%'`, [w.tA, since])).every((r) => r.actorId === w.U.own), "ผู้กระทำ = OWNER");
      const sRow = R((await q(`SELECT capacity, "cutoffAt" FROM "TicketSession" WHERE id = $1`, [w.s.T17]))[0]); eq([sRow.capacity, (sRow.cutoffAt as Date).toISOString()], [100, TH(TOM, "16:30").toISOString()], "ค่ารอบ");
      const qrows = (await q<{ channel: string; quota: number }>(`SELECT channel, quota FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND ("ticketTypeId" IS NULL OR ("ticketTypeId" = $2 AND channel = '*'))`, [w.s.T17, w.E1.types[0]])).map((r) => `${r.channel}=${r.quota}`).sort();
      eq(qrows, ["*=70", "AGENT_PORTAL=12", "COUNTER=20", "WEB=15"], "แถวโควตา");
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(tid("ticket-panel")); await click(p, tid("ticket-panel-close")); await p.waitForSelector(tid("ticket-confirm"));
      ok((await txt(p, tid("ticket-confirm"))).includes("มีผู้ถือ 1 ที่"), "กล่องยืนยันผู้ถือ"); await click(p, tid("ticket-confirm-ok"));
      await until(async () => R((await q(`SELECT status FROM "TicketSession" WHERE id = $1`, [w.s.T14]))[0]).status, (v) => v === "CLOSED", "ปิดขาย T14");
      await p.waitForSelector(tid("ticket-panel-reopen")); await click(p, tid("ticket-panel-reopen")); await until(async () => R((await q(`SELECT status FROM "TicketSession" WHERE id = $1`, [w.s.T14]))[0]).status, (v) => v === "OPEN", "เปิดกลับ T14");
      eq((await audits(w, "ticket.session.status", since)).length, 2, "audit setSessionStatus");
      await go(p, EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T16}`)); await p.waitForSelector(tid("ticket-panel"));
      eq([await count(p, tid("ticket-panel-cancelled")), await count(p, tid("ticket-panel-readonly")), await count(p, tid("ticket-panel-save"))], [1, 1, 0], "รอบยกเลิกดูอย่างเดียว");
    } finally { await close(p); }
  });
  await st("B-9", "B4 ประเภท: แถว = vm.types (โควตาตั้งต้น · ขายรวมทุกรอบ · เปิด/ปิด) · เพิ่มประเภท ⇒ addTicketTypeAs (audit ticket.type.create) · โควตาตั้งต้นผู้ใหญ่ 1 + \"รอบที่ยังไม่เริ่ม\" ⇒ ตัวอย่างผล (previewTypeDefaultQuota) ไม่ผ่าน > 0 + บันทึกปิด · \"รอบใหม่เท่านั้น\" 75 ⇒ setTypeDefaultQuota (audit ticket.quota.typeDefault) · ปิดขายประเภทใหม่ ⇒ updateTicketTypeAs active false", async () => {
    const w = world(); const since = await dbNow(); const vm = await eventVM(w, { eventId: w.E1.id }); const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id, "?tab=types")); await p.waitForSelector(tid("ticket-types"));
      eq(await attrs(p, tid("ticket-type-row"), ["type", "active", "quota", "sold"]), A(vm.types).map((t) => ({ type: t.id, active: t.active ? "1" : "0", quota: String(t.quota), sold: String(t.soldAllSessions) })), "แถว = VM");
      await click(p, tid("ticket-type-add")); await p.waitForSelector(tid("ticket-type-dialog")); await setVal(p, tid("ticket-type-name"), "นักเรียนหมู่คณะ"); await setVal(p, tid("ticket-type-nameEn"), "School group"); await setVal(p, tid("ticket-type-price"), "150"); await setVal(p, tid("ticket-type-quota-input"), "0");
      await click(p, tid("ticket-type-save")); const a = await until(() => audits(w, "ticket.type.create", since), (r) => r.length === 1, "audit type.create", 120_000); // addTicketTypeAs บนอีเวนต์ 1,210 รอบใช้ ~26 วิ (แถว (type,"*") ทุกรอบ · ฝั่งบริการ) eq(a[0]?.actorId, w.U.own, "ผู้กระทำ");
      await p.waitForFunction((id: string) => !!document.querySelector(`[data-testid="ticket-type-row"][data-type="${id}"]`), { timeout: 60_000 }, String(a[0]?.targetId));
      await click(p, tid("ticket-type-quota"), 0); await p.waitForSelector(tid("ticket-quota-dialog")); await setVal(p, tid("ticket-quota-input"), "1"); await click(p, `${tid("ticket-quota-apply-FUTURE_OPEN")} input`);
      await p.waitForFunction(() => document.querySelector('[data-testid="ticket-quota-preview"]')?.getAttribute("data-fail"), { timeout: 30_000 });
      const fail = Number(await p.$eval(tid("ticket-quota-preview"), (e: Any) => e.getAttribute("data-fail"))); ok(fail > 0, `ไม่ผ่าน ${fail}`);
      eq([await count(p, tid("ticket-quota-block")), await p.$eval(tid("ticket-quota-save"), (e: Any) => e.disabled)], [1, true], "บันทึกปิดเมื่อมีรอบไม่ผ่าน");
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b4-02-quota-preview-1440.png`), fullPage: true }); }
      await setVal(p, tid("ticket-quota-input"), "75"); await click(p, `${tid("ticket-quota-apply-NONE")} input`); await sleep(200); await click(p, tid("ticket-quota-save"));
      await until(() => audits(w, "ticket.quota.typeDefault", since), (r) => r.length === 1, "audit typeDefault"); eq(await n1(`SELECT quota AS n FROM "TicketType" WHERE id = $1`, [w.E1.types[0]]), 75, "โควตาตั้งต้น");
      await p.waitForFunction((id: string) => !document.querySelector('[data-testid="ticket-quota-dialog"]') && !!document.querySelector(`[data-testid="ticket-type-row"][data-type="${id}"]`), {}, String(a[0]?.targetId));
      const rows = (await attrs(p, tid("ticket-type-row"), ["type"])).map((r) => r.type); await click(p, tid("ticket-type-toggle"), rows.indexOf(String(a[0]?.targetId))); await p.waitForSelector(tid("ticket-confirm")); await click(p, tid("ticket-confirm-ok"));
      await until(async () => R((await q(`SELECT active FROM "TicketType" WHERE id = $1`, [a[0]?.targetId]))[0]).active, (v) => v === false, "ปิดขายประเภท");
      ok((await audits(w, "ticket.type.update", since)).length >= 1, "audit type.update");
    } finally { await close(p); }
  });
  let lastReq = "";
  const sellOnce = async (p: Any, w: World, o: { session: string; qty: [number, number][]; paid: boolean; buyer?: string; unitSlug?: string; ev?: string }) => {
    await go(p, `/app/u/${o.unitSlug ?? w.slugA}/ticket/event/${o.ev ?? w.E1.id}?tab=sell&day=${TOM}&session=${o.session}`); await p.waitForSelector(tid("ticket-sell-form"));
    await p.waitForFunction(() => !!document.querySelector('[data-testid="ticket-sell-form"]')?.getAttribute("data-request"));
    lastReq = String(await p.$eval(tid("ticket-sell-form"), (e: Any) => e.getAttribute("data-request")));
    for (const [i, n] of o.qty) await setVal(p, tid("ticket-sell-qty"), String(n), i);
    await setVal(p, tid("ticket-sell-buyer"), o.buyer ?? "คุณมาลัย ทองดี"); await setVal(p, tid("ticket-sell-phone"), "081-234-5678");
    await click(p, tid(o.paid ? "ticket-sell-paid" : "ticket-sell-reserve"));
    await p.waitForSelector(`${tid("ticket-sell-ok")}, ${tid("ticket-sell-error")}`, { timeout: 45_000 });
  };
  const ordersOf = async (sessionId: string) => q<{ id: string; status: string; orderNo: string; totalSatang: number }>(`SELECT id, status::text AS status, "orderNo", "totalSatang" FROM "TicketOrder" WHERE "sessionId" = $1 ORDER BY "createdAt"`, [sessionId]);
  await st("B-10", "B5 ขาย + รับเงิน (หน่วยไม่ผูก POS) รอบ T11: ป้ายรอบ \"หน้าร้านเหลือ n\" = leftByGroup.COUNTER · \"เหลือ n\" ต่อประเภท = panel.leftForCounter · ป้าย \"รับเป็นเงินสด\" · ผ่าน sellAtCounterAs (audit ticket.order.create {requestId = requestId ของฟอร์ม, paidRequested:true}) · ออเดอร์ PAID · ข้อความสำเร็จ = เลข/จำนวน/ยอดจากผลบริการ", async () => {
    const w = world(); const since = await dbNow(); const vm = await eventVM(w, { eventId: w.E1.id, from: TOM, to: TOM, sessionId: w.s.T11 }); const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T11}`)); await p.waitForSelector(tid("ticket-sell-form"));
      eq(await attrs(p, tid("ticket-sell-slot"), ["session", "counter", "status"]), A(vm.sessions).map((s) => ({ session: s.id, counter: String(R(s.leftByGroup).COUNTER), status: s.effectiveStatus })), "ป้ายรอบ");
      const t11 = A(vm.sessions).find((s) => s.id === w.s.T11) ?? {}; ok((await txt(p, `${tid("ticket-sell-slot")}[data-session="${w.s.T11}"]`)).includes(`หน้าร้านเหลือ ${R(t11.leftByGroup).COUNTER}`), "ข้อความป้าย");
      eq(await attrs(p, tid("ticket-sell-type"), ["type", "left"]), A(vm.types).filter((t) => t.active).map((t) => ({ type: t.id, left: String(R(R(vm.panel).leftForCounter)[String(t.id)] ?? 0) })), "เหลือต่อประเภท");
      eq(await txt(p, tid("ticket-sell-cash")), "รับเป็นเงินสด", "ป้ายเงินสด");
      await sellOnce(p, w, { session: w.s.T11, qty: [[0, 2], [1, 1]], paid: true });
      const os = await ordersOf(w.s.T11); eq(os.map((o) => o.status), ["PAID"], "ออเดอร์");
      const a = await audits(w, "ticket.order.create", since); eq([a.length, R(a[0]?.after).requestId, R(a[0]?.after).paidRequested, a[0]?.actorId], [1, lastReq, true, w.U.own], "audit sellAtCounterAs");
      const okTxt = await txt(p, tid("ticket-sell-ok")); ok(okTxt.includes(os[0]!.orderNo) && okTxt.includes("ออก 3 ใบ") && okTxt.includes(`฿${(os[0]!.totalSatang / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`), `ข้อความสำเร็จ ${okTxt}`);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b5-02-sell-ok-1440.png`), fullPage: true }); }
      ok(String(await p.$eval(tid("ticket-sell-form"), (e: Any) => e.getAttribute("data-request"))) !== lastReq, "ฟอร์มถัดไปได้ requestId ใหม่");
    } finally { await close(p); }
  });
  await st("B-11", "คลิกสองครั้ง (dblclick + คลิกซ้อนจากสคริปต์ขณะส่ง) ⇒ ออเดอร์เดียว · audit create แถวเดียว · ปุ่มปิดระหว่างส่ง · คำตอบหาย (ตัดคำขอ) ⇒ \"ไม่ทราบผล\" คง requestId เดิม รอด F5 (MAJOR-1)", async () => {
    const w = world(); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T13}`)); await p.waitForSelector(tid("ticket-sell-form")); await p.waitForFunction(() => !!document.querySelector('[data-testid="ticket-sell-form"]')?.getAttribute("data-request"));
      await setVal(p, tid("ticket-sell-qty"), "1", 0); await setVal(p, tid("ticket-sell-buyer"), "คุณกดซ้ำ");
      const disabledDuring = await p.evaluate(() => { const b = document.querySelector('[data-testid="ticket-sell-reserve"]') as HTMLButtonElement; b.click(); b.click(); b.dispatchEvent(new MouseEvent("dblclick", { bubbles: true })); return new Promise<boolean>((res) => setTimeout(() => res(b.disabled), 50)); });
      await p.waitForSelector(`${tid("ticket-sell-ok")}, ${tid("ticket-sell-error")}`, { timeout: 45_000 }); await sleep(1500);
      eq([(await ordersOf(w.s.T13)).length, (await audits(w, "ticket.order.create", since)).length, disabledDuring], [1, 1, true], "ออเดอร์เดียว/ปุ่มปิดระหว่างส่ง");
      // MAJOR-1: คำตอบหาย (ตัดคำขอ server action ด้วย request interception) ⇒ ไม่ทราบผล · คง requestId เดิม · รอด F5 (sessionStorage)
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T13}`)); await p.waitForFunction(() => !!document.querySelector('[data-testid="ticket-sell-form"]')?.getAttribute("data-request"));
      const req0 = String(await p.$eval(tid("ticket-sell-form"), (e: Any) => e.getAttribute("data-request")));
      let cut = true; await p.setRequestInterception(true);
      p.on("request", (r: Any) => { if (cut && r.method() === "POST" && r.headers()["next-action"]) { cut = false; void r.abort(); } else void r.continue(); });
      await setVal(p, tid("ticket-sell-qty"), "1", 0); await setVal(p, tid("ticket-sell-buyer"), "คุณเน็ตหลุด"); await click(p, tid("ticket-sell-reserve"));
      await p.waitForSelector(`${tid("ticket-sell-error")}[data-code="UNKNOWN_RESULT"]`);
      eq([String(await p.$eval(tid("ticket-sell-form"), (e: Any) => e.getAttribute("data-request"))), JSON.parse(String(await p.evaluate((k: string) => sessionStorage.getItem(k), `ticket-sell-req:${w.s.T13}`))).requestId], [req0, req0], "คง requestId เดิม + เก็บใน sessionStorage");
      ok((await txt(p, tid("ticket-sell-error"))).includes("ไม่ทราบผล"), "ข้อความไม่ทราบผล");
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b5-05-unknown-result-1440.png`), fullPage: true }); }
      await p.reload({ waitUntil: "networkidle0" }); await p.waitForSelector(`${tid("ticket-sell-error")}[data-code="UNKNOWN_RESULT"]`);
      eq(String(await p.$eval(tid("ticket-sell-form"), (e: Any) => e.getAttribute("data-request"))), req0, "หลัง F5 ได้ requestId เดิม");
    } finally { await close(p); }
  });
  await st("B-12", "จองไว้ ⇒ RESERVED (PENDING) · ป้าย \"ค้างจ่าย n\" บนรอบ = pendingOrders · ออเดอร์ของรอบ = listSessionOrders (ลำดับ/สถานะ) · รับเงินแล้ว ⇒ markPaidAs (audit ticket.order.markPaid) · ยกเลิก ⇒ กล่องยืนยัน → cancelOrderAs (audit ticket.order.cancel · CANCELLED)", async () => {
    const w = world(); const since = await dbNow(); const p = await page(w);
    try {
      await sellOnce(p, w, { session: w.s.T11, qty: [[2, 1]], paid: false, buyer: "คุณจองไว้" }); eq(await p.$eval(tid("ticket-sell-ok"), (e: Any) => e.getAttribute("data-code")), "RESERVED", "RESERVED");
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T11}`)); await p.waitForSelector(tid("ticket-orders"));
      const vm = await eventVM(w, { eventId: w.E1.id, from: TOM, to: TOM }); const pend = Number(A(vm.sessions).find((s) => s.id === w.s.T11)?.pendingOrders);
      ok(pend >= 1 && (await txt(p, `${tid("ticket-sell-slot")}[data-session="${w.s.T11}"]`)).includes(`ค้างจ่าย ${pend}`), "ป้ายค้างจ่าย");
      const lo = R(await (FAC.listSessionOrders as AnyFn)(ctxOf(w), { unitId: w.uA, sessionId: w.s.T11, page: 1 }));
      eq(await attrs(p, tid("ticket-order-row"), ["order", "status"]), A(lo.rows).map((r) => ({ order: r.id, status: r.status })), "รายการออเดอร์ = VM");
      const pendId = String(A(lo.rows).find((r) => r.status === "PENDING")?.id); const rows = (await attrs(p, tid("ticket-order-row"), ["order"])).map((r) => r.order);
      await click(p, `${tid("ticket-order-row")}[data-order="${pendId}"] ${tid("ticket-order-pay")}`); await p.waitForSelector(`${tid("ticket-order-done")}, ${tid("ticket-order-error")}`);
      await until(() => audits(w, "ticket.order.markPaid", since), (r) => r.length === 1, "audit markPaid"); eq(R((await q(`SELECT status::text s FROM "TicketOrder" WHERE id = $1`, [pendId]))[0]).s, "PAID", "PAID");
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T11}`)); await p.waitForSelector(tid("ticket-orders")); ok(rows.length >= 2, "มีออเดอร์");
      await click(p, `${tid("ticket-order-row")}[data-order="${pendId}"] ${tid("ticket-order-cancel")}`); await p.waitForSelector(tid("ticket-confirm")); await click(p, tid("ticket-confirm-ok"));
      await until(() => audits(w, "ticket.order.cancel", since), (r) => r.length === 1, "audit cancel"); eq(R((await q(`SELECT status::text s FROM "TicketOrder" WHERE id = $1`, [pendId]))[0]).s, "CANCELLED", "CANCELLED");
    } finally { await close(p); }
  });
  await st("B-13", "B5/B7 ผลครึ่งทางของ sellAtCounterAs: INSUFFICIENT_ALLOTMENT (T12 เพดานหน้าร้าน 2 ⇒ \"เหลือ 2\") · SHIFT_REQUIRED (หน่วยบังคับกะ) ข้อความกะ + ยกเลิกชดเชย ⇒ \"บันทึกเป็นค้างจ่าย\" (requestId ใหม่ + keepOnPayFail) ⇒ PAYMENT_FAILED ค้างจ่าย (ออเดอร์ PENDING) · POS ล้มทั่วไป ⇒ PAYMENT_FAILED ยกเลิกชดเชย (CANCELLED) · PAYMENT_UNCERTAIN ⇒ ข้อความตรวจบิล + ไม่มีปุ่มรับซ้ำ + ฟอร์มล้าง/ปุ่มขายปิดจนกด \"เริ่มรายการใหม่\" (MAJOR-2) · STATE_CONFLICT (หน้าค้างแล้วรับเงินซ้ำ)", async () => {
    const w = world(); const p = await page(w); const lit = (s: string) => `'${s.replace(/'/g, "")}'`;
    const trig = async (tag: string, table: string, timing: string, when: string, body: string) => {
      const fn = `_qc_k12b1a_f${tag}_${STAMP}`, tg = `_qc_k12b1a_t${tag}_${STAMP}`;
      await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body}; RETURN NEW; END $$`);
      await pool.query(`CREATE TRIGGER "${tg}" ${timing} ON "${table}" FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION "${fn}"()`);
      const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
      return async () => { for (const s of drop) await pool.query(s).catch(() => undefined); };
    };
    const errOf = async () => ({ code: await p.$eval(tid("ticket-sell-error"), (e: Any) => e.getAttribute("data-code")), text: await txt(p, tid("ticket-sell-error")) });
    try {
      await sellOnce(p, w, { session: w.s.T12, qty: [[0, 3]], paid: true }); const e1 = await errOf(); eq(e1.code, "INSUFFICIENT_ALLOTMENT", "หน้าร้านไม่พอ"); ok(e1.text.includes("เหลือ 2"), `ตัวเลข ${e1.text}`);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `b5-03-insufficient-1440.png`), fullPage: true }); }
      await sellOnce(p, w, { session: w.s.es, qty: [[0, 1]], paid: true, unitSlug: w.slugS, ev: w.ES.id }); const e2 = await errOf(); eq(e2.code, "PAYMENT_FAILED", "กะ"); ok(e2.text.includes("ยังไม่มีกะ POS ที่เปิดอยู่ที่หน่วยขายตั๋ว"), `ข้อความกะ ${e2.text}`);
      eq((await ordersOf(w.s.es)).map((o) => o.status), ["CANCELLED"], "ยกเลิกชดเชย");
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `b7-09-shift-required-1440.png`), fullPage: true });
      const req1 = lastReq;
      // ORACLE-EDIT K1.3 b1 r1 (ผู้คุมอนุมัติ): ปุ่มปิดระหว่างรอรีเฟรชหน้าหลังขายล้ม (วัดได้ ~430 ms) ⇒ รอให้กดได้ก่อน ไม่งั้นคลิกหาย
      await p.waitForFunction((sel: string) => { const b = document.querySelector(sel) as HTMLButtonElement | null; return !!b && !b.disabled; }, {}, tid("ticket-sell-keep")); await click(p, tid("ticket-sell-keep")); await p.waitForFunction((r: string) => document.querySelector('[data-testid="ticket-sell-form"]')?.getAttribute("data-request") !== r, {}, req1);
      await until(() => ordersOf(w.s.es), (os) => os.length === 2, "ออเดอร์ค้างจ่าย"); await waitIdle(p);
      eq((await ordersOf(w.s.es)).map((o) => o.status), ["CANCELLED", "PENDING"], "ค้างจ่าย keepOnPayFail");
      ok((await txt(p, tid("ticket-sell-error"))).includes("บันทึกเป็นค้างจ่ายแล้ว"), "ข้อความค้างจ่าย");
      const d1 = await trig("pf", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(w.uP)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`);
      try { await sellOnce(p, w, { session: w.s.ep, qty: [[0, 1]], paid: true, unitSlug: w.slugP, ev: w.EP.id }); } finally { await d1(); }
      const e3 = await errOf(); eq(e3.code, "PAYMENT_FAILED", "POS ล้ม"); ok(e3.text.includes("ยกเลิกการขายและคืนที่นั่งแล้ว"), `ข้อความ ${e3.text}`); eq(await count(p, tid("ticket-sell-keep")), 0, "ไม่มีปุ่มค้างจ่าย (ไม่ใช่กะ)");
      eq((await ordersOf(w.s.ep)).map((o) => o.status), ["CANCELLED"], "ยกเลิกชดเชย P");
      const d2 = await trig("ua", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(w.uP)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`), d3 = await trig("ub", "TicketOrder", "BEFORE UPDATE", `NEW."unitId" = ${lit(w.uP)} AND OLD.status::text = 'PAID' AND NEW.status::text = 'PENDING'`, `RAISE EXCEPTION 'QC_NO_REVERT'`);
      try { await sellOnce(p, w, { session: w.s.ep, qty: [[0, 1]], paid: true, unitSlug: w.slugP, ev: w.EP.id }); } finally { await d2(); await d3(); }
      const e4 = await errOf(); eq(e4.code, "PAYMENT_UNCERTAIN", "UNCERTAIN"); const ou = (await ordersOf(w.s.ep)).at(-1); ok(ou && e4.text.includes(ou.orderNo) && e4.text.includes("ก่อนทำต่อ"), `ข้อความ ${e4.text}`);
      eq([ou?.status, await count(p, tid("ticket-sell-keep"))], ["PAID", 0], "ไม่ยกเลิก + ไม่มีปุ่มรับซ้ำ");
      // MAJOR-2: ฟอร์มถูกล้าง + ปุ่มขาย/จองปิดจนกด "เริ่มรายการใหม่" แล้วจึงได้ requestId ใหม่
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `b7-10-payment-uncertain-1440.png`), fullPage: true });
      const reqU = String(await p.$eval(tid("ticket-sell-form"), (e: Any) => e.getAttribute("data-request")));
      eq([await p.$eval(tid("ticket-sell-paid"), (e: Any) => e.disabled), await p.$eval(tid("ticket-sell-reserve"), (e: Any) => e.disabled), await p.$$eval(tid("ticket-sell-qty"), (es: Any[]) => es.map((e) => e.value).join(",")), await count(p, tid("ticket-sell-new"))], [true, true, "0", 1], "ล็อกหลัง UNCERTAIN");
      await click(p, tid("ticket-sell-new")); await p.waitForFunction((r: string) => document.querySelector('[data-testid="ticket-sell-form"]')?.getAttribute("data-request") !== r, {}, reqU);
      eq([await p.$eval(tid("ticket-sell-paid"), (e: Any) => e.disabled), await count(p, tid("ticket-sell-error"))], [false, 0], "เริ่มใหม่ ⇒ ปุ่มกลับมา");
      await go(p, EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T14}`)); await p.waitForSelector(`${tid("ticket-order-row")}[data-order="${w.o.stale}"] ${tid("ticket-order-pay")}`);
      await (SVC.markPaid as AnyFn)({ tenantId: w.tA, unitId: w.uA }, w.o.stale);
      await click(p, `${tid("ticket-order-row")}[data-order="${w.o.stale}"] ${tid("ticket-order-pay")}`); await p.waitForSelector(`${tid("ticket-order-error")}[data-code="STATE_CONFLICT"]`);
      ok((await txt(p, tid("ticket-order-error"))).includes("รายการนี้เปลี่ยนสถานะไปแล้ว โหลดหน้าใหม่"), "STATE_CONFLICT");
    } finally { await close(p); }
  });
  await st("B-14", "Q12 อีเวนต์ยกเลิก (E3): แถบ \"งานนี้ยกเลิกแล้ว\" · แท็บขาย: ข้อความ \"งานยกเลิกแล้ว ติดต่อลูกค้าเรื่องคืนเงิน\" · ออเดอร์ค้างจ่ายไม่มีปุ่มรับเงิน (vm.canMarkPaid false) · ไม่มีปุ่ม \"ขาย + รับเงิน\" · ไม่มีปุ่มสร้างรอบ/บันทึกแผง", async () => {
    const w = world(); const vm = await eventVM(w, { eventId: w.E3.id }); eq(vm.canMarkPaid, false, "VM canMarkPaid"); const p = await page(w);
    try {
      await go(p, EVU(w, w.E3.id, `?tab=sell&day=${addD(TODAY, 13)}&session=${w.s.e3}`)); await p.waitForSelector(tid("ticket-event"));
      eq([await count(p, tid("ticket-event-cancelled")), await count(p, tid("ticket-sell-refund")), await count(p, `${tid("ticket-order-row")}[data-order="${w.o.e3}"]`), await count(p, tid("ticket-order-pay")), await count(p, tid("ticket-sell-paid"))], [1, 1, 1, 0, 0], "Q12");
      ok((await txt(p, tid("ticket-sell-refund"))).includes("งานยกเลิกแล้ว ติดต่อลูกค้าเรื่องคืนเงิน"), "ข้อความคืนเงิน");
      await go(p, EVU(w, w.E3.id, `?tab=sessions&from=${addD(TODAY, 13)}&to=${addD(TODAY, 13)}&session=${w.s.e3}`)); await p.waitForSelector(tid("ticket-panel"));
      eq([await count(p, tid("ticket-batch-open")), await count(p, tid("ticket-panel-save"))], [0, 0], "ดูอย่างเดียว");
    } finally { await close(p); }
  });
  await st("B-15", "ภาพทุกฉาก 360/1024/1440 (ไทย + อังกฤษ) ไม่มีเลื่อนแนวนอน · อังกฤษไม่มีคีย์ดิบ/อักษรไทยนอกข้อมูลร้าน · ไม่มี pageerror ทั้งชุด", async () => {
    const w = world(); const wide = (n: string) => `${n}`;
    await shoot(w, "b1-01-list", L(w)); await shoot(w, "b1-06-readonly", L(w), { who: "sell" });
    await shoot(w, "b2-01-sessions", EVU(w, w.E1.id)); await shoot(w, "b2-02-batch", EVU(w, w.E1.id), { act: async (p) => { await click(p, tid("ticket-batch-open")); } });
    await shoot(w, "b3-05-panel", EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)); await shoot(w, "b3-06-panel-open", EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T18}`));
    await shoot(w, "b3-09-panel-cancelled", EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T16}`)); await shoot(w, "b7-06-panel-readonly", EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`), { who: "sell" });
    await shoot(w, "b4-01-types", EVU(w, w.E1.id, "?tab=types")); await shoot(w, "b5-01-sell", EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T14}`));
    await shoot(w, "b7-04-event-cancelled", EVU(w, w.E3.id, `?tab=sell&day=${addD(TODAY, 13)}&session=${w.s.e3}`));
    for (const [n, u] of [["en-b1-list", L(w)], ["en-b2-sessions", EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`)], ["en-b4-types", EVU(w, w.E1.id, "?tab=types")], ["en-b5-sell", EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T14}`)]] as const) await shoot(w, wide(n), u, { loc: "en" });
    const p = await page(w, { loc: "en" });
    try {
      const shopText = new Set(["อควาเรียมรอบชมปกติ", "ชั้น 1 อาคารหลัก", "ผู้ใหญ่", "เด็ก", "ผู้สูงอายุ", "คุณสมชาย ใจดี", "คุณมาลัย ทองดี", "คุณจองไว้", "คุณกดซ้ำ", "นักเรียนหมู่คณะ", "โชว์ให้อาหารฉลาม", "อุโมงค์ใต้น้ำ", "คืนส่งท้ายปีใต้ทะเล", "ลานโดมใหญ่", "บัตรผ่านอควาเรียม 3 วัน", "อาคารหลัก", "นิทรรศการแมงกะพรุน", "ห้องมืด", "อควาเรียมอันดามัน", "ผู้ใหญ่ 3 วัน", "อควาเรียมอันดามัน (QC b1a)", "ตั๋วกะ POS", "ตั๋วผูก POS", "บัตรงาน", "ทัวร์หลังบ้าน", "ดำน้ำตื้น", "ท่าเรือ", "ผู้ทดสอบ own", "ผู้ทดสอบ sell", "ผู้ทดสอบ view"]);
      for (const u of [EVU(w, w.E1.id, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T14}`), EVU(w, w.E1.id, `?tab=sell&day=${TOM}&session=${w.s.T14}`), EVU(w, w.E1.id, "?tab=types")]) {
        await go(p, u); await p.waitForSelector(tid("ticket-event"));
        const body = String(await p.$eval("main, body", (e: Any) => e.innerText));
        ok(!/\b(err|panel|sell|types|table|range|list|batch)\.[a-zA-Z]+/.test(body), `คีย์ดิบ: ${body.match(/\b(err|panel|sell|types|table|range|list|batch)\.[a-zA-Z]+/)?.[0]}`);
        // ตัดข้อมูลของร้าน (ชื่องาน/ประเภท/ผู้ซื้อ/สถานที่) แล้วต้องไม่เหลืออักษรไทยเลย (ข้อความจอมาจาก en/ticket.json)
        // ขอบเขต = จอตั๋ว [data-testid="ticket-event"] (เปลือกแอป/เมนูข้างนอกจอ b1a ไม่ใช่ของรอบนี้)
        const screen = String(await p.$eval(tid("ticket-event"), (e: Any) => e.innerText));
        let rest = screen; for (const x of [...shopText].sort((a, b) => b.length - a.length)) rest = rest.split(x).join(" ");
        const left = rest.split("\n").filter((l) => /[\u0E01-\u0E3A\u0E40-\u0E5B]/.test(l)).slice(0, 5); eq(left, [], `อักษรไทยบนจออังกฤษนอกข้อมูลร้าน (${u})`);
        ok(body.includes("Sessions") && body.includes("Sell at counter"), "แท็บอังกฤษ");
      }
    } finally { await close(p); }
    const over = shotsTaken.filter((s) => s.over !== 0); eq(over, [], "ภาพล้นแนวนอน/ถ่ายไม่ได้");
    eq([...new Set(PAGE_ERRORS)], [], "pageerror (hydration ฯลฯ) ระหว่างทั้งชุด");
    ok(shotsTaken.length >= 45, `ภาพ ${shotsTaken.length}`);
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  if (KEEP && W) { console.log(`KEEP ${JSON.stringify({ slugA: W.slugA, slugS: W.slugS, slugP: W.slugP, tA: W.tA, U: W.U, E1: W.E1.id, E3: W.E3.id, s: W.s })}`); exit = 0; throw new Error("KEEP"); }
  await st("E-1", "ลบร้านชั่วคราว + ตัวกระตุ้น ⇒ ไม่เหลือร้าน/ผู้ใช้/อีเวนต์ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = W.tA;
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0], "ค้าง");
  });
  exit = cks.some((c) => !c.ok) ? 1 : 0;
} catch (e) {
  console.log(`  💥 ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`);
  cks.push({ id: "FATAL", ok: false });
} finally {
  if (BR) await BR.close().catch(() => undefined);
  if (!KEEP) try { await cleanup(); const left = (await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length; console.log(`  🧹 ล้างข้อมูลชุดนี้แล้ว (ร้านค้าง ${left})`); } catch (e) { console.log(`  ⚠️ ล้าง: ${errMsg(e)}`); }
  try { const m = R(await import("@/lib/core/db")); const p = R(m.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
